// EUDAMED area riservata - estrazione elenco "Manage your device details" (UDI-DI del fabbricante corrente)
// Pagina: https://webgate.ec.europa.eu/eudamed/secure#/devices/udiDi/management  (loggato, attore corretto)
// Uso (Chrome o Edge): imposta prima i filtri che ti servono (es. State, Regulation) e il numero massimo di righe per pagina,
//   poi F12 -> Console -> incolla tutto -> Invio  (se blocca l'incolla: scrivi  allow pasting  e Invio)
// Lo script scorre TUTTE le pagine (pulsante "pagina successiva"), legge le righe e alla fine scarica:
//   eudamed_secure_UDI-DI_<data>_<n>.json  e  .csv (apribile in Excel; separatore ;)
// Comandi in Console: stop() ferma e scarica quanto letto; salva() scarica subito.
// Legge soltanto: non modifica nulla in EUDAMED.
(async () => {
  if (!/webgate\.ec\.europa\.eu$/.test(location.hostname) || !document.body) {
    alert("Apri https://webgate.ec.europa.eu/eudamed/secure#/devices/udiDi/management e rilancia (non in modalita lettura).");
    return;
  }
  const IDLE = 5000;               // attesa dopo il cambio pagina (aumentala se l'elenco esce incompleto)
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const N = (s) => (s || "").replace(/\s+/g, " ").trim();
  const righe = new Map();         // chiave UDI-DI
  const api = [];                  // risposte JSON intercettate (riserva)
  let fermo = false;

  // --- intercetta le risposte JSON della pagina (se l'elenco arriva da API, abbiamo i dati completi) ---
  const tieni = (url, txt) => { try { const j = JSON.parse(txt); const s = JSON.stringify(j);
    if (/primaryDi|udiDi|basicUdi/i.test(s) && s.length < 5e6) api.push({ url, j }); } catch (e) {} };
  const of = window.fetch;
  window.fetch = async (...a) => { const r = await of(...a); try { r.clone().text().then((t) => tieni(String(a[0] && a[0].url || a[0]), t)); } catch (e) {} return r; };
  const oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { this.addEventListener("load", () => { try { tieni(this.__u, this.responseText); } catch (e) {} }); return os.apply(this, arguments); };

  // --- lettura delle righe dal testo della pagina ---
  // struttura (vista nei salvataggi .mhtml): "Basic UDI-DI code: <BUDI>, Device Name: <nome>, Class .., MDR ..."
  // poi per ogni UDI-DI: UDI-DI (14 cifre) / Trade name / Reference / EMDN / data / status / state
  const leggi = () => {
    const main = document.querySelector("main, #main-content, .ecl-container, body");
    const L = main.innerText.split("\n").map(N).filter(Boolean);
    let basic = "", nome = "", classe = "", reg = "", n = 0;
    for (let i = 0; i < L.length; i++) {
      const t = L[i];
      const mb = t.match(/Basic UDI-DI(?: code)?\s*:?\s*([A-Z0-9+\-*.\/]{6,})/i) || t.match(/EUDAMED DI\s*:?\s*([A-Z0-9+\-*.\/]{6,})/i);
      if (mb) {
        basic = mb[1].replace(/[,;]$/, "");
        const ctx = L.slice(i, i + 6).join(" ");
        nome = (ctx.match(/Device Name\s*:?\s*([^,]+?)(?:,|\s+Class|\s+Risk|$)/i) || [, ""])[1].trim();
        classe = (ctx.match(/Class\s+(III|IIb|IIa|I[a-z]*|A|B|C|D)\b/i) || [, ""])[1];
        reg = (ctx.match(/\b(MDR|IVDR|MDD|AIMDD|IVDD)\b/) || [, ""])[1];
        continue;
      }
      if (/^\d{14}$/.test(t) || /^0\d{13}\b/.test(t)) {
        const udi = t.match(/\d{14}/)[0];
        const blk = L.slice(i + 1, i + 8);
        const data = blk.find((x) => /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$|^\d{4}-\d{2}-\d{2}/.test(x)) || "";
        const emdn = blk.find((x) => /^[A-Z]\d{2,12}$/.test(x)) || "";
        const status = blk.find((x) => /on the (eu )?market|not intended|no longer/i.test(x)) || "";
        const state = blk.find((x) => /^(registered|submitted|draft|discarded|rejected|cancelled|in progress)/i.test(x)) || "";
        const unica = blk.map((x) => x.match(/^(\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})\s+(On the EU market|Not intended for the EU market|No longer placed on the EU market)\s+(\w[\w ]*)$/i)).find(Boolean);
        const resto = blk.filter((x) => ![data, emdn, status, state].includes(x) && !/^\d{14}$/.test(x) && !(unica && x === unica[0]));
        if (unica) { righe.set(udi, { udiDi: udi, tradeName: resto[0] || "", reference: resto[1] || "", emdn, date: unica[1], status: unica[2], state: unica[3],
          basic, deviceName: nome, riskClass: classe, legislation: reg }); n++; continue; }
        righe.set(udi, { udiDi: udi, tradeName: resto[0] || "", reference: resto[1] || "", emdn, date: data, status, state,
          basic, deviceName: nome, riskClass: classe, legislation: reg });
        n++;
      }
    }
    return n;
  };

  // --- paginazione ---
  const pag = () => document.querySelector("#udidis-pagination, [id*=pagination], .ecl-pagination, nav[aria-label*=agination]");
  const prossima = () => {
    const p = pag(); if (!p) return null;
    const c = [...p.querySelectorAll("a, button")].filter((b) => b.offsetParent !== null);
    return c.find((b) => /next|successiv|›|»|>/i.test((b.getAttribute("aria-label") || "") + " " + b.textContent + " " + (b.title || "")) &&
      !b.disabled && b.getAttribute("aria-disabled") !== "true" && !/last|ultim/i.test(b.getAttribute("aria-label") || ""));
  };
  const firma = () => { const m = (document.querySelector("main, body").innerText.match(/\b\d{14}\b/g) || []); return m.slice(0, 3).join("|") + "#" + m.length; };

  window.stop = () => { fermo = true; console.log("Fermo dopo la pagina corrente..."); };
  window.salva = () => {
    const rows = [...righe.values()];
    const stamp = new Date().toISOString().slice(0, 10);
    const dl = (nome, txt, tipo) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: tipo }));
      a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
    const att = (document.body.innerText.match(/CURRENT ACTOR[\s\S]{0,200}?([A-Z]{2}-[A-Z]{2}-\d{9})/) || [, ""])[1];
    dl("eudamed_secure_UDI-DI_" + stamp + "_" + rows.length + ".json",
      JSON.stringify({ source: "EUDAMED secure - Manage your device details", actor: att, url: location.href, exportedAt: new Date().toISOString(), rows, api }, null, 1), "application/json");
    const col = ["udiDi", "tradeName", "reference", "emdn", "date", "status", "state", "basic", "deviceName", "riskClass", "legislation"];
    const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    dl("eudamed_secure_UDI-DI_" + stamp + "_" + rows.length + ".csv", "﻿" + col.join(";") + "\n" + rows.map((r) => col.map((c) => q(r[c])).join(";")).join("\n"), "text/csv");
    console.log("Scaricati " + rows.length + " UDI-DI (JSON + CSV). Risposte API intercettate: " + api.length);
  };

  console.log("%cEstrazione EUDAMED avviata. stop() per fermare.", "font-weight:bold;color:#2e7d32");
  await sleep(1500);
  let pagina = 1, vuote = 0;
  while (!fermo) {
    const n = leggi();
    console.log("Pagina " + pagina + ": " + n + " UDI-DI letti (totale " + righe.size + ")");
    if (!n && ++vuote >= 2) { console.warn("Nessun UDI-DI riconosciuto: salva la pagina (.mhtml) e mandamela."); break; }
    const b = prossima();
    if (!b) break;
    const prima = firma();
    b.click();
    let t = 0;
    while (firma() === prima && t < 60) { await sleep(500); t++; }
    await sleep(IDLE);
    pagina++;
  }
  window.fetch = of; XMLHttpRequest.prototype.open = oo; XMLHttpRequest.prototype.send = os;
  window.salva();
  const tot = (document.body.innerText.match(/(\d[\d.,]*)\s*(results?|records?|items?|elementi|risultati)\b/i) || [, "?"])[1];
  console.log("%cFine: " + righe.size + " UDI-DI letti su " + pagina + " pagine. Totale indicato dalla pagina: " + tot + ". Se non coincide, aumenta IDLE e rilancia.", "font-weight:bold");
})();
