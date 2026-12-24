// Where the player lives: the sky, the sun, the moon and the lighting follow it. Asked for the first time the village
// opens (a small card over the game), saved on this device, and changeable any time from the sidebar.
// Three ways in: search a town (Open-Meteo's free geocoder, no key), "use my location" (the browser asks), or type a
// latitude and longitude. Nothing else is stored or sent anywhere.
//   Village.Location.get() → { lat, lon, name } | null
//   Village.Location.ask(hostEl, { onSet(loc), canCancel }) → shows the card
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-location";
  const get = () => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null"); return v && Number.isFinite(v.lat) && Number.isFinite(v.lon) ? v : null; } catch { return null; } };
  const save = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private window: this visit only */ } mem = v; };
  let mem = null;
  const current = () => get() ?? mem;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function ask(host, { onSet = () => {}, canCancel = false } = {}) {
    host.querySelector(".vloc")?.remove();
    const el = document.createElement("div");
    el.className = "vloc";
    el.innerHTML = `<form class="vloc-card" autocomplete="off">
        <h2>Where do you live?</h2>
        <p>Pip's sky follows your real sun and moon: sunrise, sunset and tonight's moon where you are. Your location stays on this device.</p>
        <label>Town or city<span class="vloc-row"><input name="q" placeholder="e.g. Austin, Texas" required><button type="submit">Search</button></span></label>
        <div class="vloc-res" role="listbox" aria-label="Places found"></div>
        <div class="vloc-or"><button type="button" data-a="geo">📍 Use my location</button></div>
        <details><summary>Type latitude and longitude</summary>
          <span class="vloc-row"><input name="lat" inputmode="decimal" placeholder="Latitude (e.g. 31.06)"><input name="lon" inputmode="decimal" placeholder="Longitude (e.g. -97.46)"><button type="button" data-a="ll">Use</button></span>
        </details>
        <p class="vloc-msg" aria-live="polite"></p>
        ${canCancel ? '<button type="button" class="vloc-x" data-a="x">Keep current</button>' : ""}
      </form>`;
    host.appendChild(el);
    const f = el.querySelector("form"), msg = el.querySelector(".vloc-msg"), res = el.querySelector(".vloc-res");
    const done = (loc) => { save(loc); el.remove(); onSet(loc); };
    f.addEventListener("keydown", (e) => e.stopPropagation());
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = f.q.value.trim(); if (!q) return;
      msg.textContent = "Searching…"; res.innerHTML = "";
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(q.split(",")[0].trim())}`);
        const j = await r.json();
        let list = j.results ?? [];
        const rest = q.split(",").slice(1).join(",").trim().toLowerCase();
        if (rest) list = list.sort((a, b) => (String(b.admin1 + b.country).toLowerCase().includes(rest) ? 1 : 0) - (String(a.admin1 + a.country).toLowerCase().includes(rest) ? 1 : 0));
        if (!list.length) { msg.textContent = "Nothing found. Try another spelling, or type your latitude and longitude."; return; }
        msg.textContent = "Pick yours:";
        res.innerHTML = list.map((p, i) => `<button type="button" data-i="${i}">${esc(p.name)}<small>${esc([p.admin1, p.country].filter(Boolean).join(", "))}</small></button>`).join("");
        res.onclick = (ev) => { const b = ev.target.closest("[data-i]"); if (!b) return; const p = list[+b.dataset.i]; done({ lat: p.latitude, lon: p.longitude, name: [p.name, p.admin1].filter(Boolean).join(", ") }); };
      } catch { msg.textContent = "Couldn't search right now (offline?). Use your location or type latitude and longitude."; }
    });
    el.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "geo") {
        if (!navigator.geolocation) { msg.textContent = "This browser can't share a location. Search or type it instead."; return; }
        msg.textContent = "Asking the browser…";
        navigator.geolocation.getCurrentPosition((p) => done({ lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), name: "My location" }),
          () => { msg.textContent = "The browser didn't share it. Search or type it instead."; }, { timeout: 10000 });
      } else if (a === "ll") {
        const lat = parseFloat(f.lat.value), lon = parseFloat(f.lon.value);
        if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { msg.textContent = "Latitude is -90 to 90, longitude -180 to 180 (west is negative)."; return; }
        done({ lat, lon, name: `${lat.toFixed(2)}, ${lon.toFixed(2)}` });
      } else if (a === "x") el.remove();
    });
    setTimeout(() => f.q.focus(), 50);
  }
  // the card's look (both pages share it; each page's own colours come through the CSS variables)
  const css = `.vloc{position:absolute;inset:0;display:grid;place-items:center;background:#0b0e1ccc;z-index:30;padding:12px;pointer-events:auto}
.vloc-card{background:var(--vloc-bg,#1b2030);color:var(--vloc-ink,#eef0ff);border:2px solid var(--vloc-line,#3a4266);border-radius:12px;padding:16px 18px;max-width:420px;width:100%;display:grid;gap:10px;font:14px/1.45 system-ui,sans-serif;max-height:100%;overflow:auto}
.vloc-card h2{margin:0;font:700 1.25rem/1.2 var(--vloc-font,inherit)}.vloc-card p{margin:0;color:var(--vloc-muted,#b9bfdc)}
.vloc-card label{display:grid;gap:4px;font-weight:600}.vloc-row{display:flex;gap:6px}.vloc-row input{flex:1;min-width:0}
.vloc-card input{font:inherit;padding:7px 9px;border-radius:8px;border:1px solid var(--vloc-line,#3a4266);background:#0f1322;color:inherit}
.vloc-card button{font:600 13px/1 system-ui,sans-serif;padding:8px 12px;border-radius:8px;border:1px solid var(--vloc-line,#3a4266);background:var(--vloc-acc,#8b7cf6);color:#fff;cursor:pointer}
.vloc-or button,.vloc-x{background:transparent!important;color:inherit!important}
.vloc-res{display:grid;gap:4px}.vloc-res button{text-align:left;background:#0f1322;color:inherit;display:grid;gap:2px}.vloc-res small{font-weight:400;color:var(--vloc-muted,#b9bfdc)}
.vloc-card summary{cursor:pointer;color:var(--vloc-muted,#b9bfdc)}.vloc-card details .vloc-row{margin-top:6px}.vloc-msg{min-height:1.2em}`;
  if (root.document && !document.getElementById("vloc-css")) { const s = document.createElement("style"); s.id = "vloc-css"; s.textContent = css; document.head.appendChild(s); }
  V.Location = { get: current, ask, save };
})(typeof window !== "undefined" ? window : globalThis);
