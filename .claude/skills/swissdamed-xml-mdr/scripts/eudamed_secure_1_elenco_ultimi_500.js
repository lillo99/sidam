// EUDAMED area riservata (loggato) - PASSO 1: elenco degli ultimi 500 UDI-DI registrati - TUTTO AUTOMATICO
// Pagina: https://webgate.ec.europa.eu/eudamed/secure#/devices/udiDi/management (attore Sorin Group Italia)
// Uso (Chrome o Edge):
//   1) F5. Nei filtri metti State = Registered e premi "Apply filters" (l'elenco e ordinato dal piu recente).
//   2) F12 -> Console -> incolla -> Invio. Non toccare la pagina: lo script passa da solo alle pagine successive.
// Come va avanti: preme Next e controlla con timer crescenti (1, 2, 3, 5, 8, 12 s) se la pagina e cambiata; se no riprova
// con altri modi di clic (pulsante Next, numero di pagina). Se riesce a vedere la chiamata dati della pagina, legge le pagine
// restanti direttamente (molto piu veloce).
// Alla fine scarica eudamed_secure_elenco_ultimi_500.json + .csv e lascia l'elenco nel browser per il PASSO 2.
// Comandi: stop() ferma e salva quanto letto. Legge soltanto: non modifica nulla in EUDAMED.
(async () => {
  if (!/webgate\.ec\.europa\.eu$/.test(location.hostname)) { alert("Apri EUDAMED area riservata e rilancia."); return; }
  if (window.__eudEl500a) { console.log("Script gia attivo."); return; }
  window.__eudEl500a = true;
  const LIMITE = 500, KEY = "eudamed_elenco_ultimi500";
  const TIMER = [1000, 2000, 3000, 5000, 8000, 12000];   // attese crescenti (totale 31 s per tentativo)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const N = (s) => (s || "").replace(/\s+/g, " ").trim();
  const elenco = [], visti = new Set();
  let fermo = false;
  window.stop = () => { fermo = true; console.log("Fermo..."); };

  // ---- cattura della chiamata dati dell'elenco (se la pagina la usa) ----
  let listaApi = null;
  const isLista = (j) => j && Array.isArray(j.content) && j.content.length && j.content[0] && (j.content[0].primaryDi || j.content[0].ulid) && "totalElements" in j;
  const of = window.fetch, oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  const tieni = (u, t) => { try { if (!listaApi && /\/api\//.test(u) && /udiDi/i.test(u)) { const j = JSON.parse(t); if (isLista(j)) { listaApi = new URL(u, location.href).href; console.log("Chiamata elenco trovata: " + listaApi); } } } catch (e) {} };
  window.fetch = async (...a) => { const r = await of(...a); try { const u = String(a[0] && a[0].url || a[0]); r.clone().text().then((t) => tieni(u, t)); } catch (e) {} return r; };
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = String(u); return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { this.addEventListener("load", () => tieni(this.__u, this.responseText)); return os.apply(this, arguments); };

  // ---- lettura righe della pagina ----
  const leggiPagina = () => {
    let basic = "", nome = "", classe = "";
    const out = [];
    for (const tr of document.querySelectorAll("tr")) {
      const t = N(tr.innerText);
      const mb = t.match(/Basic UDI-DI code\s*:\s*([A-Z0-9+\-*.\/]+)/i);
      if (mb) { basic = mb[1].replace(/,$/, ""); nome = (t.match(/Device Name:\s*(.+?)\s*,\s*Class/i) || [, ""])[1]; classe = (t.match(/Class\s+(III|IIb|IIa|I\w*)/i) || [, ""])[1]; continue; }
      const a = tr.querySelector("a[href*='/udidi/management/view/'], a[href*='/udiDi/management/view/']"); if (!a) continue;
      const tds = [...tr.querySelectorAll("td")].map((td) => N(td.innerText));
      const href = a.getAttribute("href").replace(/^.*#/, "#");
      const m = href.match(/view\/([^/]+)\/versions\/(\d+)\/basicUdiUuid\/([^/?]+)/) || [];
      out.push({ udi: (t.match(/\b\d{14}\b/) || [tds[0]])[0], tradeName: tds[1] || "", ref: tds[2] || "", emdn: tds[3] || "", date: tds[4] || "",
        status: tds[5] || "", state: tds[6] || "", basic, deviceName: nome, riskClass: classe, ulid: m[1] || "", version: +(m[2] || 1), basicUuid: m[3] || "", href });
    }
    return out;
  };
  const aggiungi = (righe) => { let n = 0; for (const r of righe) { const k = r.href || r.udi; if (!visti.has(k)) { visti.add(k); elenco.push(r); n++; } } return n; };
  const firma = () => leggiPagina().map((x) => x.href).join("|");
  const nav = () => document.querySelector("nav[aria-label='udidis-pagination']") || document.querySelector("ul.pagination");
  const paginaAttiva = () => { const b = nav() && nav().querySelector("li.active button, button.active"); return b ? +N(b.textContent) : NaN; };
  const clicca = (el, modo) => {
    if (!el) return false;
    el.scrollIntoView({ block: "center" });
    if (modo === 0) el.click();
    else { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window, buttons: 1 })); }
    return true;
  };
  const prossima = async () => {
    const prima = firma(), pa = paginaAttiva();
    for (let tentativo = 0; tentativo < 4; tentativo++) {
      const next = nav() && nav().querySelector("li.next button");
      const num = nav() && [...nav().querySelectorAll("li.pg-nb button")].find((b) => +N(b.textContent) === pa + 1);
      if (next && (next.disabled || next.closest("li.disabled")) && !num) return false;          // ultima pagina
      const bersaglio = tentativo < 2 ? next || num : num || next;
      clicca(bersaglio, tentativo % 2);
      for (const t of TIMER) {                                                                    // timer crescenti
        await sleep(t);
        if (firma() !== prima && firma()) { await sleep(800); return true; }
      }
      console.warn("Pagina non cambiata, riprovo con un altro clic (tentativo " + (tentativo + 2) + ")...");
    }
    return null;
  };

  // ---- lettura via chiamata dati (se catturata) ----
  const viaApi = async () => {
    const u = new URL(listaApi);
    const sizeKey = ["size", "pageSize"].find((k) => u.searchParams.has(k)) || "size";
    const pageKey = ["page", "pageNumber", "pageIndex"].find((k) => u.searchParams.has(k)) || "page";
    u.searchParams.set(sizeKey, "100");
    for (let p = 0; elenco.length < LIMITE && !fermo; p++) {
      u.searchParams.set(pageKey, String(p));
      const r = await of(u.href, { credentials: "include", headers: { Accept: "application/json" } });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      const n = aggiungi(j.content.map((x) => ({ udi: x.primaryDi && (x.primaryDi.code || x.primaryDi) || "", tradeName: (x.tradeName && (x.tradeName.texts ? x.tradeName.texts[0].text : x.tradeName)) || "",
        ref: x.reference || "", emdn: (x.cndNomenclatures && x.cndNomenclatures[0] && x.cndNomenclatures[0].code) || x.nomenclatureCode || "",
        date: (x.lastUpdateDate || x.versionDate || "").slice(0, 10), status: (x.deviceStatusType && x.deviceStatusType.code || x.deviceStatus && x.deviceStatus.type && x.deviceStatus.type.code || "").split(".").pop(),
        state: (x.versionState && x.versionState.code || "").split(".").pop(), basic: x.basicUdi || "", ulid: x.ulid || "", version: x.versionNumber || 1,
        basicUuid: x.basicUdiDataUuid || "", href: x.ulid ? "#/devices/udidi/management/view/" + x.ulid + "/versions/" + (x.versionNumber || 1) + "/basicUdiUuid/" + x.basicUdiDataUuid : "" })));
      console.log("Lettura diretta pagina " + (p + 1) + ": " + j.content.length + " righe, " + n + " nuove (totale " + elenco.length + ")");
      if (j.last || j.content.length === 0) break;
      await sleep(500);
    }
  };

  // ---- avvio ----
  const tot = +((document.body.innerText.match(/of\s+([\d.,]+)\s+entries/i) || [, "0"])[1].replace(/[.,]/g, ""));
  console.log("%cPasso 1 automatico: elenco con " + (tot || "?") + " voci, ne raccolgo " + LIMITE + ".", "font-weight:bold;color:#2e7d32");
  aggiungi(leggiPagina());
  console.log("Pagina 1: totale " + elenco.length);
  let pagina = 1;
  while (elenco.length < Math.min(LIMITE, tot || LIMITE) && !fermo) {
    if (listaApi) { try { await viaApi(); break; } catch (e) { console.warn("Lettura diretta non riuscita (" + e.message + "): continuo con i clic."); listaApi = null; } }
    const ok = await prossima();
    if (ok === false) { console.log("Ultima pagina raggiunta."); break; }
    if (ok === null) { console.error("La pagina non cambia dopo 4 tentativi: premi tu Next una volta, lo script continua da solo.");
      const prima = firma(); for (let k = 0; k < 240 && firma() === prima && !fermo; k++) await sleep(500); await sleep(1500); }
    pagina++;
    const n = aggiungi(leggiPagina());
    console.log("Pagina " + pagina + ": " + n + " nuove (totale " + elenco.length + ")");
  }
  window.fetch = of; XMLHttpRequest.prototype.open = oo; XMLHttpRequest.prototype.send = os;

  // ---- salvataggio ----
  const rows = elenco.slice(0, LIMITE);
  try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch (e) { console.warn("Memoria del browser piena: per il passo 2 userai il file."); }
  const dl = (nome, txt, tipo) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
  dl("eudamed_secure_elenco_ultimi_" + rows.length + ".json", JSON.stringify(rows), "application/json");
  const col = ["udi", "ref", "tradeName", "emdn", "date", "status", "state", "basic", "deviceName", "riskClass"];
  const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
  dl("eudamed_secure_elenco_ultimi_" + rows.length + ".csv", "﻿" + col.join(";") + "\n" + rows.map((r) => col.map((c) => q(r[c])).join(";")).join("\n"), "text/csv");
  const stati = [...new Set(rows.map((r) => r.state))].join(", ");
  console.log("%cFine: " + rows.length + " codici (state: " + stati + "; date dal " + (rows[rows.length - 1] || {}).date + " al " + (rows[0] || {}).date + "). Ora il PASSO 2 in questa pagina.", "font-weight:bold;color:#2e7d32");
})();
