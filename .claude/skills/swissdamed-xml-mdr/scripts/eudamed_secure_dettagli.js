// EUDAMED area riservata - dettagli di tutti gli UDI-DI dell'elenco filtrato (es. State = Submitted)  v6 (solo TD01 non ancora in Swissdamed; pagine sfogliate a mano, 30/11)
// Pagina: https://webgate.ec.europa.eu/eudamed/secure#/devices/udiDi/management  (loggato, attore Sorin Group Italia)
// Uso (Chrome o Edge):
//   1) imposta il filtro State = Submitted e premi "Apply filters" (si vede "Showing 1 to 20 of N entries")
//   2) F12 -> Console -> incolla tutto -> Invio  (se blocca: allow pasting)
// Fase 1: TU premi Next pagina per pagina; lo script legge ogni pagina e raccoglie i link "View data" (pannello in basso a destra). Alla fine premi "Avvia dettagli".
// Fase 2: apre uno per uno i dettagli (View data), legge la pagina e le risposte dati che EUDAMED carica, passa al successivo.
//         Non serve tornare all'elenco ne rimettere il filtro: i link sono gia raccolti.
// Salva un file ogni 25 codici: eudamed_secure_dettagli_parteN_<n>.json (mandami tutte le parti).
// Se si interrompe (o ricarichi la pagina): torna all'elenco e rilancia, riparte dai codici mancanti. Per ripartire da zero: reset()
// Comandi: stop() ferma e salva | salva() salva subito | reset() cancella i progressi
// Legge soltanto: non modifica nulla in EUDAMED.
(async () => {
  if (!/webgate\.ec\.europa\.eu$/.test(location.hostname)) { alert("Apri EUDAMED area riservata e rilancia."); return; }
  // versione 5: se una versione precedente e ancora attiva in questa scheda, ricarica la pagina (F5) e rilancia
  if (window.__eudDet5) { console.log("Script v5 gia attivo: usa il pannello in basso a destra."); return; }
  if (window.__eudDet2) console.warn("Una versione precedente dello script e attiva in questa scheda: se qualcosa non va, premi F5, rimetti il filtro e rilancia.");
  window.__eudDet5 = true;
  const KEY = "eudamed_dettagli_v2", IDLE = 3000;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const N = (s) => (s || "").replace(/\s+/g, " ").trim();
  let fermo = false, parte = 0, buf = [];
  const st = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  st.links = st.links || []; st.fatti = st.fatti || {}; st.parte = st.parte || 0; parte = st.parte;
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

  // ---- intercetta le risposte JSON (dati strutturati del dettaglio) ----
  let rete = [];
  const tieni = (url, txt) => { if (!/^\s*[\[{]/.test(txt || "")) return; try { rete.push({ url: String(url), json: JSON.parse(txt) }); } catch (e) {} };
  const of = window.fetch;
  window.fetch = async (...a) => { const r = await of(...a); try { const u = a[0] && a[0].url || a[0]; r.clone().text().then((t) => tieni(u, t)); } catch (e) {} return r; };
  const oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__u = u; return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { this.addEventListener("load", () => { try { tieni(this.__u, this.responseText); } catch (e) {} }); return os.apply(this, arguments); };

  const dl = (nome, obj) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
    a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
  window.salva = () => { if (!buf.length) { console.log("Niente di nuovo da salvare."); return; }
    parte++; st.parte = parte; persist();
    dl("eudamed_secure_dettagli_parte" + parte + "_" + buf.length + ".json", { source: "EUDAMED secure - dettagli UDI-DI", exportedAt: new Date().toISOString(), devices: buf });
    console.log("Salvata parte " + parte + " (" + buf.length + " codici). Totale fatti: " + Object.keys(st.fatti).length + "/" + st.links.length);
    buf = []; };
  window.stop = () => { fermo = true; console.log("Fermo dopo il codice corrente..."); };
  window.tutti = () => { window.__eudTutti = true; console.log("Scarichero i dettagli di TUTTI i codici raccolti."); };
  window.reset = () => { localStorage.removeItem(KEY); console.log("Progressi cancellati: rilancia lo script dall'elenco."); };

  // ---- FASE 1: raccolta link dall'elenco ----
  const naviga = async (hash) => { if (location.hash !== hash) location.hash = hash; await sleep(800); };
  const leggiPagina = () => {
    const rows = [...document.querySelectorAll("tr")].filter((tr) => tr.querySelector("a[href*='/devices/udidi/management/view/']"));
    let basic = "";
    const out = [];
    for (const tr of document.querySelectorAll("tr")) {
      const t = N(tr.innerText);
      const mb = t.match(/Basic UDI-DI code\s*:\s*([A-Z0-9+\-*.\/]+)/i); if (mb) { basic = mb[1].replace(/,$/, ""); continue; }
      const a = tr.querySelector("a[href*='/udidi/management/view/'], a[href*='/udiDi/management/view/']"); if (!a) continue;
      const tds = [...tr.querySelectorAll("td")].map((td) => N(td.innerText));
      out.push({ href: a.getAttribute("href").replace(/^.*#/, "#"), udi: (t.match(/\b\d{14}\b/) || [""])[0], tradeName: tds[1] || "", ref: tds[2] || "",
        emdn: tds[3] || "", date: tds[4] || "", status: tds[5] || "", state: tds[6] || "", basic });
    }
    return out;
  };
  const firma = () => leggiPagina().map((x) => x.udi).join("|");
  const totPag = +((document.body.innerText.match(/of\s+(\d+)\s+entries/i) || [, 0])[1]);
  if (!st.links.length || (/devices\/udiDi\/management/i.test(location.hash) && totPag > st.links.length)) {
    if (!/devices\/udiDi\/management/i.test(location.hash)) { alert("Apri l'elenco (Manage your device details) con il filtro State = Submitted e rilancia."); return; }
    // raccolta MANUALE: tu passi alla pagina successiva (Next), lo script legge ogni pagina che compare
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:99999;background:#fff;border:2px solid #2e7d32;border-radius:6px;padding:8px 10px;font:13px sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25);max-width:280px";
    box.innerHTML = '<b>Raccolta codici EUDAMED</b><div id="eudCnt" style="margin:4px 0"></div><div style="color:#555">Premi <b>Next</b> nell\'elenco per ogni pagina (si legge da sola; se il numero non sale premi "Leggi questa pagina").</div><button id="eudRd" type="button" style="margin-top:6px">Leggi questa pagina</button> <button id="eudGo" type="button" style="margin-top:6px">Avvia dettagli</button>';
    document.body.appendChild(box);
    const cnt = box.querySelector("#eudCnt");
    let viste = new Set(), ultima = "";
    const aggiorna = () => { try {
      const righe = leggiPagina(); const f = righe.map((x) => x.href).join("|");
      if (f && f !== ultima) { ultima = f; for (const r of righe) if (!st.links.some((x) => x.href === r.href)) st.links.push(r); viste.add(f); persist();
        console.log("Pagina letta: " + righe.length + " codici (totale " + st.links.length + "/" + (totPag || "?") + ")"); }
      cnt.textContent = "Codici raccolti: " + st.links.length + " / " + (totPag || "?") + "  (pagine lette: " + viste.size + ", righe visibili ora: " + righe.length + ")";
    } catch (e) { cnt.textContent = "Errore lettura: " + e.message; console.error(e); } };
    aggiorna();
    await new Promise((res) => {
      const t = setInterval(aggiorna, 800);
      const mo = new MutationObserver(() => { clearTimeout(mo.__t); mo.__t = setTimeout(aggiorna, 400); });
      mo.observe(document.body, { childList: true, subtree: true });
      box.querySelector("#eudRd").onclick = () => { ultima = ""; aggiorna(); };
      box.querySelector("#eudGo").onclick = () => { clearInterval(t); mo.disconnect(); res(); };
    });
    box.remove();
    console.log("Link raccolti: " + st.links.length + (totPag ? " (attesi " + totPag + ")" : ""));
    dl("eudamed_secure_elenco_" + st.links.length + ".json", st.links);
  } else console.log("Ripresa: " + Object.keys(st.fatti).length + "/" + st.links.length + " codici gia fatti.");

  // ---- FASE 2: dettagli ----
  console.log("%cFase 2: apro i dettagli uno per uno...", "font-weight:bold");
  // solo i codici NON ancora in Swissdamed: TD01 Mirandola (5 Basic UDI-DI). TD02, EasyFlow e RCS sono gia caricati.
  // Per scaricare tutto: scrivi  tutti()  in Console prima di premere "Avvia dettagli".
  const TD01 = ["8033178CANCARTESB", "8033178CANCPLCSTX", "8033178CANCPLARTP", "8033178CANCVENOUX", "8033178CANCVENTV9"];
  const filtroBasic = window.__eudTutti ? null : TD01;
  const daFare = st.links.filter((x) => !st.fatti[x.href] && (!filtroBasic || filtroBasic.includes(x.basic)));
  console.log("Codici da scaricare: " + daFare.length + (filtroBasic ? " (solo TD01: " + TD01.join(", ") + ")" : " (tutti)"));
  let i = 0;
  for (const l of daFare) {
    if (fermo) break;
    i++;
    rete = [];
    await naviga(l.href);
    // attende che la pagina mostri il codice e smetta di cambiare
    let last = "", stabile = 0;
    for (let k = 0; k < 60; k++) {
      const t = (document.querySelector("main") || document.body).innerText;
      if (t.includes(l.udi) && !/loading|caricamento/i.test(t.slice(0, 2000))) { if (t.length === last.length) { if (++stabile >= 3) break; } else stabile = 0; last = t; }
      await sleep(500);
    }
    await sleep(IDLE);
    // eventuali schede/sezioni chiuse: apre i pulsanti "expand"
    for (const b of document.querySelectorAll("button[aria-expanded='false']")) { try { b.click(); } catch (e) {} }
    await sleep(800);
    const testo = ((document.querySelector("main") || document.body).innerText || "").split("\n").map(N).filter(Boolean);
    const dati = rete.filter((x) => JSON.stringify(x.json).includes(l.udi) || /udidi|basicudi|device/i.test(x.url)).map((x) => ({ url: x.url, json: x.json }));
    buf.push({ ...l, testo, dati });
    st.fatti[l.href] = 1; persist();
    console.log("(" + i + "/" + daFare.length + ") " + l.udi + " " + l.ref + " - righe pagina " + testo.length + ", risposte dati " + dati.length);
    if (buf.length >= 25) window.salva();
  }
  window.salva();
  window.fetch = of; XMLHttpRequest.prototype.open = oo; XMLHttpRequest.prototype.send = os;
  console.log("%cFine: " + Object.keys(st.fatti).length + "/" + st.links.length + " dettagli letti. Torno all'elenco.", "font-weight:bold;color:#2e7d32");
  location.hash = "#/devices/udiDi/management";
})();
