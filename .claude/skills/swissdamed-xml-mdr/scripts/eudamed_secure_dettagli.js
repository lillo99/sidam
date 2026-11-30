// EUDAMED area riservata - scarica i DETTAGLI completi degli UDI-DI (anche Submitted, non visibili nel pubblico)
// Pagina: https://webgate.ec.europa.eu/eudamed/secure#/devices/udiDi/management  (loggato, attore Sorin Group Italia)
// Uso (Chrome o Edge): F12 -> Console -> incolla -> Invio (se blocca: allow pasting). Poi segui le istruzioni in Console:
//   1) cambia pagina dell'elenco (avanti e indietro): lo script impara la chiamata dell'elenco
//   2) apri il dettaglio di UN UDI-DI qualsiasi e torna all'elenco: lo script impara la chiamata del dettaglio
//   3) parte da solo: legge l'elenco completo (con i filtri impostati) e scarica il dettaglio di ogni UDI-DI
// File finale: eudamed_secure_dettagli_<data>_<n>.json (stesso formato usato per generare gli XML Swissdamed).
// Comandi: stop() ferma e salva | salva() scarica subito | rete() scarica le chiamate registrate (se qualcosa non va, mandamelo)
// Filtro facoltativo: solo alcuni codici ->  soloCodici(["08033178016995","RA22-1BB", ...])  prima del passo 3.
// Legge soltanto: non modifica nulla in EUDAMED.
(() => {
  if (!/webgate\.ec\.europa\.eu$/.test(location.hostname)) { alert("Apri EUDAMED area riservata e rilancia."); return; }
  if (window.__eudDet) { console.log("Script gia attivo."); return; }
  window.__eudDet = true;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const log = [];                     // {url, method, body, json}
  let LIST = null, DETAIL = null, filtro = null, fermo = false;
  const out = { source: "EUDAMED secure - dettagli UDI-DI", exportedAt: "", devices: [], errors: [] };

  const isJson = (t) => /^\s*[\[{]/.test(t || "");
  const idsIn = (o) => { const s = []; JSON.stringify(o, (k, v) => { if (/^(uuid|ulid|id|udiDiDataId|udiDiUuid)$/i.test(k) && typeof v === "string" && v.length >= 20) s.push(v); return v; }); return s; };
  const lista = (j) => { // trova l'array di righe UDI-DI nella risposta
    const arr = Array.isArray(j) ? j : j && (j.content || j.items || j.data || j.results || j.elements || Object.values(j).find(Array.isArray));
    return Array.isArray(arr) && arr.length && typeof arr[0] === "object" && /primaryDi|udiDi|reference|tradeName/i.test(JSON.stringify(arr[0])) ? arr : null; };
  const isDetail = (j) => j && !Array.isArray(j) && !lista(j) && /primaryDi/.test(JSON.stringify(j).slice(0, 4000)) && /storageHandling|criticalWarnings|sterile|singleUse|cndNomenclatures|containedItem/i.test(JSON.stringify(j));

  const registra = (url, method, body, text) => {
    if (!isJson(text)) return;
    let j; try { j = JSON.parse(text); } catch (e) { return; }
    url = new URL(url, location.href).href;
    log.push({ url, method, body, json: j });
    if (!LIST && lista(j)) { LIST = { url, method, body }; console.log("%c1) Chiamata elenco trovata: " + url, "color:#2e7d32"); console.log("   Ora apri il dettaglio di UN UDI-DI e poi torna all'elenco."); }
    else if (!DETAIL && isDetail(j)) {
      const ids = idsIn(j).concat(idsIn(log.filter((x) => lista(x.json)).map((x) => x.json)));
      const id = ids.find((x) => url.includes(x));
      if (id) { DETAIL = { tpl: url.replace(id, "{ID}"), method }; console.log("%c2) Chiamata dettaglio trovata: " + DETAIL.tpl, "color:#2e7d32"); avvia(); }
    }
  };
  const of = window.fetch;
  window.fetch = async (...a) => { const r = await of(...a); try { const u = a[0] && a[0].url || a[0]; const m = (a[1] && a[1].method) || "GET"; const b = a[1] && a[1].body;
    r.clone().text().then((t) => registra(String(u), m, typeof b === "string" ? b : null, t)); } catch (e) {} return r; };
  const oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__m = m; this.__u = u; return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function (b) { this.addEventListener("load", () => { try { registra(this.__u, this.__m, typeof b === "string" ? b : null, this.responseText); } catch (e) {} }); return os.apply(this, arguments); };

  const chiama = async (url, method, body) => {
    for (let k = 0; k < 5; k++) {
      const r = await of(url, { method: method || "GET", credentials: "include", headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body || undefined });
      if (r.ok) return r.json();
      if (r.status === 401 || r.status === 403) throw new Error("HTTP " + r.status + " (sessione scaduta? rifai login)");
      await sleep(2000 * (k + 1));
    }
    throw new Error("HTTP errore dopo 5 tentativi");
  };
  // pagine dell'elenco: modifica page/size nell'URL o nel corpo
  const pagina = (n, size) => {
    let url = LIST.url, body = LIST.body;
    const u = new URL(url);
    let toccato = false;
    for (const k of ["page", "pageNumber", "pageIndex"]) if (u.searchParams.has(k)) { u.searchParams.set(k, n); toccato = true; }
    for (const k of ["size", "pageSize", "limit"]) if (u.searchParams.has(k)) u.searchParams.set(k, size);
    if (body) { try { const b = JSON.parse(body); for (const k of ["page", "pageNumber", "pageIndex"]) if (k in b) { b[k] = n; toccato = true; }
      for (const k of ["size", "pageSize", "limit"]) if (k in b) b[k] = size; body = JSON.stringify(b); } catch (e) {} }
    return { url: u.href, body, toccato };
  };
  const rigaCodice = (r) => { const s = JSON.stringify(r); return (s.match(/\b0\d{13}\b/) || [""])[0]; };
  const rigaId = (r) => r.uuid || r.ulid || r.id || r.udiDiDataId || idsIn(r)[0];

  async function avvia() {
    await sleep(1500);
    console.log("%c3) Avvio: leggo l'elenco completo...", "font-weight:bold");
    const righe = [];
    for (let n = 0, size = 100; n < 200 && !fermo; n++) {
      const p = pagina(n, size);
      let j; try { j = await chiama(p.url, LIST.method, p.body); } catch (e) { console.error("Elenco pagina " + n + ": " + e.message); break; }
      const a = lista(j) || [];
      righe.push(...a);
      console.log("Elenco pagina " + (n + 1) + ": " + a.length + " righe (totale " + righe.length + ")");
      if (!p.toccato || a.length < size || (j.totalPages && n + 1 >= j.totalPages) || (j.last === true)) break;
    }
    let target = righe.map((r) => ({ code: rigaCodice(r), id: rigaId(r), ref: r.reference || "" })).filter((x) => x.id);
    if (filtro) target = target.filter((x) => filtro.has(x.code) || filtro.has(x.ref));
    console.log("UDI-DI da scaricare: " + target.length);
    let i = 0;
    for (const t of target) {
      if (fermo) break;
      i++;
      try {
        const d = await chiama(DETAIL.tpl.replace("{ID}", t.id), DETAIL.method);
        out.devices.push({ udi: t.code, ref: t.ref, id: t.id, detail: d });
      } catch (e) { out.errors.push({ udi: t.code, ref: t.ref, error: e.message }); }
      if (i % 10 === 0) console.log("Dettagli " + i + "/" + target.length + " (errori " + out.errors.length + ")");
      if (i % 50 === 0) window.salva();
      await sleep(400);
    }
    window.salva();
    console.log("%cFine: " + out.devices.length + " dettagli, " + out.errors.length + " errori.", "font-weight:bold;color:#2e7d32");
  }
  const dl = (nome, obj) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: "application/json" }));
    a.download = nome; document.body.appendChild(a); a.click(); a.remove(); };
  window.salva = () => { out.exportedAt = new Date().toISOString(); out.list = LIST && LIST.url; out.detail = DETAIL && DETAIL.tpl;
    dl("eudamed_secure_dettagli_" + out.exportedAt.slice(0, 10) + "_" + out.devices.length + ".json", out); console.log("Salvati " + out.devices.length + " dettagli."); };
  window.stop = () => { fermo = true; console.log("Fermo..."); };
  window.rete = () => { dl("eudamed_secure_chiamate.json", log.map((x) => ({ url: x.url, method: x.method, body: x.body, esempio: JSON.stringify(x.json).slice(0, 3000) }))); };
  window.soloCodici = (a) => { filtro = new Set(a.map(String)); console.log("Filtro: " + filtro.size + " codici"); };
  console.log("%cScript dettagli attivo. Passo 1: cambia pagina dell'elenco (avanti e poi indietro).", "font-weight:bold;color:#2e7d32");
})();
