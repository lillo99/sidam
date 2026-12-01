// EUDAMED area riservata (loggato) - dati completi delle Basic UDI-DI e dei loro UDI-DI, chiamando direttamente i servizi dati di EUDAMED
// Default: le 5 Basic degli accessori Arvada (per l'XML Swissdamed dei 25 accessori). Altre Basic: cambia l'elenco BASIC qui sotto.
// Uso (Chrome o Edge): apri https://webgate.ec.europa.eu/eudamed/secure#/devices/udiDi/management (attore Sorin Group Italia)
//   F12 -> Console -> incolla -> Invio (se blocca: allow pasting). Alla fine scarica eudamed_secure_basic_<data>_<n>.json.
// Se in Console compare "accesso negato": clicca nel menu "Manage your device details" (o cambia pagina dell'elenco): lo script
// copia le credenziali della pagina e riprova da solo. Legge soltanto: non modifica nulla in EUDAMED.
(async () => {
  const BASIC = ["8033178CANADAPLE", "8033178CANCDILAT2Q", "8033178CANCIRRIG7A", "8033178CANCTURNXB", "8033178CANCVENPUZ"];
  if (!/webgate\.ec\.europa\.eu$/.test(location.hostname)) { alert("Apri EUDAMED area riservata e rilancia."); return; }
  const API = location.origin + "/eudamed/secure/api/devices", L = "languageIso2Code=en";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // intestazioni usate dalla pagina (es. Authorization) copiate dalle sue chiamate
  const H = {};
  const osh = XMLHttpRequest.prototype.setRequestHeader, oop = XMLHttpRequest.prototype.open, of = window.fetch;
  XMLHttpRequest.prototype.open = function (m, u) { this.__api = /\/api\//.test(String(u)); return oop.apply(this, arguments); };
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) { if (this.__api && !/^content-type$/i.test(k)) H[k] = v; return osh.apply(this, arguments); };
  window.fetch = (u, o) => { try { if (/\/api\//.test(String(u && u.url || u)) && o && o.headers) {
    const hh = o.headers instanceof Headers ? Object.fromEntries(o.headers.entries()) : o.headers;
    for (const [k, v] of Object.entries(hh)) if (!/^content-type$/i.test(k)) H[k] = v; } } catch (e) {} return of(u, o); };

  const get = async (url) => {
    for (let k = 0; k < 6; k++) {
      const r = await of(url, { credentials: "include", headers: { Accept: "application/json", ...H } });
      if (r.ok) return r.json();
      if (r.status === 401 || r.status === 403) {
        if (k === 0) console.warn("Accesso negato (" + r.status + "): clicca nel menu 'Manage your device details' o cambia pagina dell'elenco, riprovo tra 15 s...");
        await sleep(15000); continue;
      }
      if (r.status === 404) throw new Error("404 " + url);
      await sleep(1500 * (k + 1));
    }
    throw new Error("errore dopo 6 tentativi: " + url);
  };
  const lista = (j) => Array.isArray(j) ? j : (j && (j.content || j.items)) || [];

  const out = { source: "EUDAMED secure - Basic UDI-DI e UDI-DI", exportedAt: "", devices: [], basics: [], errors: [] };
  for (const code of BASIC) {
    try {
      // 1) Basic UDI-DI: ricerca per codice (tutti gli stati)
      let cand = [];
      for (const st of ["", "registered", "submitted", "draft"]) {
        const q = st ? "versionStateCode=refdata.eudamed-entity-version-status." + st + "&" : "";
        try { cand = lista(await get(API + "/basicUdiData?" + q + "basicUdiDi=" + encodeURIComponent(code) + "&" + L)).filter((b) => JSON.stringify(b).includes(code)); } catch (e) {}
        if (cand.length) break;
      }
      if (!cand.length) { out.errors.push({ basic: code, error: "Basic non trovata" }); console.warn(code + ": non trovata"); continue; }
      const b0 = cand[0];
      const bu = b0.uuid || b0.basicUdiDataUuid;
      const basic = await get(API + "/basicUdiData/" + bu + "?" + L);
      out.basics.push({ code, uuid: bu, deviceName: basic.deviceName, riskClass: basic.riskClass && basic.riskClass.code,
        state: basic.versionState && basic.versionState.code, basic });
      console.log("%c" + code + ": " + basic.deviceName + " (" + (basic.versionState && basic.versionState.code || "") + ")", "font-weight:bold");
      // 2) UDI-DI della Basic
      const udis = lista(await get(API + "/basicUdiData/" + bu + "/udiDiData?basicUdiDataUuid=" + bu + "&size=300&" + L));
      for (const u of udis) {
        const ul = u.ulid || u.uuid;
        try {
          const vers = lista(await get(API + "/basicUdiData/" + bu + "/udiDiData/" + ul + "/versions?" + L));
          const n = vers.length ? Math.max(...vers.map((v) => +(v.versionNumber || v.version || v.number || 1))) : 1;
          const det = await get(API + "/basicUdiData/" + bu + "/udiDiData/" + ul + "/versions/" + n + "?" + L);
          const udi = det.primaryDi && det.primaryDi.code;
          out.devices.push({ udi, ref: det.reference, version: n, detail: det, basic });
          console.log("   " + udi + " " + det.reference + " (versione " + n + ")");
        } catch (e) { out.errors.push({ basic: code, udi: u.primaryDi && u.primaryDi.code, error: e.message }); }
        await sleep(300);
      }
    } catch (e) { out.errors.push({ basic: code, error: e.message }); console.error(code + ": " + e.message); }
  }
  XMLHttpRequest.prototype.setRequestHeader = osh; XMLHttpRequest.prototype.open = oop; window.fetch = of;
  out.exportedAt = new Date().toISOString();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: "application/json" }));
  a.download = "eudamed_secure_basic_" + out.exportedAt.slice(0, 10) + "_" + out.devices.length + ".json";
  document.body.appendChild(a); a.click(); a.remove();
  console.table(out.basics.map(({ basic, ...r }) => r));
  console.log("%cFine: " + out.basics.length + " Basic, " + out.devices.length + " UDI-DI, " + out.errors.length + " errori.", "font-weight:bold;color:#2e7d32");
})();
