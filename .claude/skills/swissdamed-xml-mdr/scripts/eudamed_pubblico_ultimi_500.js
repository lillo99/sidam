// EUDAMED pubblico - ultimi 500 UDI-DI di Sorin Group Italia (IT-MF-000027510), On the market, ordinati per UDI-DI decrescente
// Pagina: https://ec.europa.eu/tools/eudamed/#/screen/search-device?srn=000027510&deviceStatusCode=refdata.device-model-status.on-the-market&...&submitted=true
// Uso (Chrome o Edge): apri la pagina della ricerca, F12 -> Console -> incolla -> Invio (se blocca: allow pasting).
// 1) legge l'elenco (10 pagine da 50 = 500 UDI-DI)  2) scarica per ognuno dettaglio UDI-DI + Basic UDI-DI
// File: eudamed_ultimi_500_elenco.json subito, poi eudamed_ultimi_500_<data>_<n>.json (salvataggio intermedio ogni 100).
// Si puo rilanciare: riparte dai mancanti (memoria nel browser). Comandi: stop() | salva() | reset()
// Se l'elenco non parte ("chiamata elenco non trovata"): passa alla pagina 2 della ricerca e torna alla 1, lo script impara la chiamata.
(async () => {
  if (location.hostname !== "ec.europa.eu") { alert("Apri https://ec.europa.eu/tools/eudamed/#/screen/search-device e rilancia."); return; }
  const QUANTI = 500, PAG = 50, KEY = "eudamed_ultimi500_v1", SRN = "IT-MF-000027510";
  const API = "https://ec.europa.eu/tools/eudamed/api/devices", Q = "languageIso2Code=en&iso2Code=en";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let fermo = false;
  const st = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  st.lista = st.lista || []; st.ok = st.ok || {}; st.err = st.err || {};
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { console.warn("Memoria del browser piena: uso salva() per scaricare."); } };
  const get = async (url) => {
    for (let k = 0; k < 6; k++) {
      try { const r = await fetch(url, { headers: { Accept: "application/json" }, credentials: "include" });
        if (r.ok) return r.json();
        if (r.status === 404) throw new Error("404");
      } catch (e) { if (e.message === "404") throw e; }
      await sleep(1500 * (k + 1));
    }
    throw new Error("HTTP errore dopo 6 tentativi");
  };
  const NOISE = new Set(["uuid", "ulid", "new", "latestVersion", "versionNumber", "parentUuid", "marketInfoLinkId", "udiDiDataId"]);
  const strip = (o) => Array.isArray(o) ? o.map(strip) : (o && typeof o === "object") ? Object.fromEntries(Object.entries(o)
    .filter(([k, v]) => !(v === null || v === "" || NOISE.has(k) || (Array.isArray(v) && !v.length))).map(([k, v]) => [k, strip(v)])) : o;
  const dl = (nome, obj) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
    a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
  window.salva = () => { const devices = Object.values(st.ok);
    dl("eudamed_ultimi_500_" + new Date().toISOString().slice(0, 10) + "_" + devices.length + ".json",
      { source: "EUDAMED pubblico - ultimi " + QUANTI + " UDI-DI " + SRN, exportedAt: new Date().toISOString(), total: st.lista.length,
        devices, errors: Object.entries(st.err).map(([udi, error]) => ({ udi, error })) });
    console.log("Salvati " + devices.length + " dettagli, " + Object.keys(st.err).length + " errori."); };
  window.stop = () => { fermo = true; console.log("Fermo..."); };
  window.reset = () => { localStorage.removeItem(KEY); console.log("Memoria azzerata: rilancia."); };

  // ---------- 1) elenco ----------
  const valida = (j) => { const a = j && (j.content || j.items || []); if (!a.length) return false;
    const srnOk = a.every((x) => !x.manufacturerSrn || x.manufacturerSrn === SRN);
    const ord = a.every((x, i) => i === 0 || String(a[i - 1].primaryDi) >= String(x.primaryDi));
    return srnOk && ord; };
  const pagUrl = (tpl, n) => tpl.replace(/([?&](?:page|pageIndex)=)\d+/g, "$1" + n);
  if (st.lista.length < QUANTI) {
    st.lista = [];
    const base = "&deviceStatusCode=refdata.device-model-status.on-the-market&pageSize=" + PAG + "&size=" + PAG + "&" + Q;
    const CAND = [
      API + "/udiDiData?srn=" + SRN + base + "&page=0&sort=primaryDi,DESC",
      API + "/udiDiData?srn=" + SRN + base + "&page=0&sortField=primaryDi&sortDirection=desc",
      API + "/udiDiData?srn=000027510" + base + "&page=0&sortField=primaryDi&sortDirection=desc",
      API + "/udiDiData?manufacturerSrn=" + SRN + base + "&page=0&sort=primaryDi,DESC",
    ];
    let tpl = null;
    for (const c of CAND) { try { const j = await get(c); if (valida(j)) { tpl = c; break; } } catch (e) {} }
    if (!tpl) {
      console.warn("Chiamata elenco non trovata: passa alla pagina 2 della ricerca e poi torna alla 1 (aspetto 2 minuti)...");
      const of = window.fetch; let preso = null;
      window.fetch = async (...a) => { const u = String(a[0] && a[0].url || a[0]); if (/udiDiData\?/.test(u) && !preso) preso = new URL(u, location.href).href; return of(...a); };
      const oo = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (m, u) { if (/udiDiData\?/.test(u) && !preso) preso = new URL(u, location.href).href; return oo.apply(this, arguments); };
      for (let k = 0; k < 240 && !preso; k++) await sleep(500);
      window.fetch = of; XMLHttpRequest.prototype.open = oo;
      if (!preso) { console.error("Nessuna chiamata catturata: mandami uno screenshot della Console."); return; }
      tpl = preso.replace(/([?&](?:pageSize|size)=)\d+/g, "$1" + PAG);
      console.log("Chiamata catturata: " + tpl);
    }
    console.log("Elenco da: " + tpl);
    for (let n = 0; n * PAG < QUANTI && !fermo; n++) {
      const j = await get(pagUrl(tpl, n));
      const a = j.content || j.items || [];
      st.lista.push(...a.map((x) => ({ uuid: x.uuid, udi: x.primaryDi, ref: x.reference, basic: x.basicUdi, tradeName: x.tradeName, search: strip(x) })));
      console.log("Elenco pagina " + (n + 1) + ": " + a.length + " (totale " + st.lista.length + (j.totalElements ? " su " + j.totalElements : "") + ")");
      if (a.length < PAG) break;
      await sleep(600);
    }
    st.lista = st.lista.slice(0, QUANTI); persist();
    dl("eudamed_ultimi_500_elenco.json", st.lista.map(({ search, ...r }) => ({ ...r, tradeName: search.tradeName, status: search.deviceStatusType && search.deviceStatusType.code, riskClass: search.riskClass && search.riskClass.code })));
  } else console.log("Ripresa: elenco gia letto (" + st.lista.length + "), dettagli fatti " + Object.keys(st.ok).length);

  // ---------- 2) dettagli ----------
  const todo = st.lista.filter((x) => !st.ok[x.udi]);
  console.log("%cDettagli da scaricare: " + todo.length, "font-weight:bold");
  let i = 0;
  for (const x of todo) {
    if (fermo) break;
    i++;
    try {
      const detail = await get(API + "/udiDiData/" + x.uuid + "?" + Q);
      let basic = null; try { basic = await get(API + "/basicUdiData/udiDiData/" + x.uuid + "?" + Q); } catch (e) {}
      st.ok[x.udi] = { udi: x.udi, ref: x.ref, search: x.search, detail: strip(detail), basic: strip(basic) }; delete st.err[x.udi];
    } catch (e) { st.err[x.udi] = e.message; }
    if (i % 10 === 0) { persist(); console.log("Dettagli " + i + "/" + todo.length + " (errori " + Object.keys(st.err).length + ")"); }
    if (i % 100 === 0) window.salva();
    await sleep(300);
  }
  persist(); window.salva();
  console.log("%cFine: " + Object.keys(st.ok).length + "/" + st.lista.length + " dettagli. Se ci sono errori rilancia: riprova solo quelli.", "font-weight:bold;color:#2e7d32");
})();
