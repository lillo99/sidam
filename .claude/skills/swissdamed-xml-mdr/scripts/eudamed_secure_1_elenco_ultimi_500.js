// EUDAMED area riservata (loggato) - PASSO 1: elenco degli ultimi 500 UDI-DI registrati
// Pagina: https://webgate.ec.europa.eu/eudamed/secure#/devices/udiDi/management (attore Sorin Group Italia)
// Uso (Chrome o Edge):
//   1) F5. Nei filtri metti State = Registered e premi "Apply filters" (l'elenco e ordinato dal piu recente).
//      Consigliato: in basso "Show 100 entries per page" (bastano 5 pagine).
//   2) F12 -> Console -> incolla -> Invio. Compare un pannello in basso a destra.
//   3) Premi Next nell'elenco pagina per pagina: il pannello conta i codici. A 500 si ferma e scarica
//      eudamed_secure_elenco_ultimi_500.json + .csv (apribile in Excel). L'elenco resta anche nel browser per il PASSO 2.
// Se il contatore non sale dopo Next premi "Leggi questa pagina". Puoi chiudere prima con "Salva elenco".
// Legge soltanto: non modifica nulla in EUDAMED.
(() => {
  if (!/webgate\.ec\.europa\.eu$/.test(location.hostname)) { alert("Apri EUDAMED area riservata e rilancia."); return; }
  if (window.__eudEl500) { console.log("Script gia attivo: usa il pannello."); return; }
  window.__eudEl500 = true;
  const LIMITE = 500, KEY = "eudamed_elenco_ultimi500";
  const N = (s) => (s || "").replace(/\s+/g, " ").trim();
  const elenco = [], visti = new Set();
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
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:99999;background:#fff;border:2px solid #2e7d32;border-radius:6px;padding:8px 10px;font:13px sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.25);max-width:290px";
  box.innerHTML = '<b>Ultimi 500 codici EUDAMED</b><div id="e5c" style="margin:4px 0"></div><div style="color:#555">Filtro State = Registered, poi premi <b>Next</b> pagina per pagina.</div>'
    + '<button id="e5r" type="button" style="margin-top:6px">Leggi questa pagina</button> <button id="e5s" type="button" style="margin-top:6px">Salva elenco</button>';
  document.body.appendChild(box);
  const cnt = box.querySelector("#e5c");
  let ultima = "", finito = false;
  const salva = () => {
    if (finito) return; finito = true;
    const rows = elenco.slice(0, LIMITE);
    try { localStorage.setItem(KEY, JSON.stringify(rows)); } catch (e) { console.warn("Memoria del browser piena: per il passo 2 userai il file."); }
    const dl = (nome, txt, tipo) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: tipo })); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
    dl("eudamed_secure_elenco_ultimi_" + rows.length + ".json", JSON.stringify(rows), "application/json");
    const col = ["udi", "ref", "tradeName", "emdn", "date", "status", "state", "basic", "deviceName", "riskClass"];
    const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    dl("eudamed_secure_elenco_ultimi_" + rows.length + ".csv", "﻿" + col.join(";") + "\n" + rows.map((r) => col.map((c) => q(r[c])).join(";")).join("\n"), "text/csv");
    cnt.textContent = "Salvati " + rows.length + " codici. Ora il PASSO 2 (dettagli).";
    console.log("%cElenco salvato: " + rows.length + " codici (dal " + (rows[rows.length - 1] || {}).date + " al " + (rows[0] || {}).date + "). Ora lancia lo script del PASSO 2 in questa pagina.", "font-weight:bold;color:#2e7d32");
    clearInterval(timer); mo.disconnect();
  };
  const aggiorna = () => { try {
    const righe = leggiPagina(); const f = righe.map((x) => x.href).join("|");
    if (f && f !== ultima) { ultima = f; let n = 0; for (const r of righe) if (!visti.has(r.href)) { visti.add(r.href); elenco.push(r); n++; }
      console.log("Pagina letta: " + righe.length + " righe, " + n + " nuove (totale " + elenco.length + ")"); }
    const stati = [...new Set(righe.map((r) => r.state))].join(", ");
    cnt.textContent = "Codici raccolti: " + Math.min(elenco.length, LIMITE) + " / " + LIMITE + "  (righe visibili: " + righe.length + (stati ? ", state: " + stati : "") + ")";
    if (elenco.length >= LIMITE) salva();
  } catch (e) { cnt.textContent = "Errore: " + e.message; } };
  const timer = setInterval(aggiorna, 800);
  const mo = new MutationObserver(() => { clearTimeout(mo.__t); mo.__t = setTimeout(aggiorna, 400); });
  mo.observe(document.body, { childList: true, subtree: true });
  box.querySelector("#e5r").onclick = () => { ultima = ""; aggiorna(); };
  box.querySelector("#e5s").onclick = salva;
  aggiorna();
  console.log("%cPasso 1 attivo: premi Next nell'elenco pagina per pagina.", "font-weight:bold;color:#2e7d32");
})();
