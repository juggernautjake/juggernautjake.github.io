// The homestead's weather: the real weather where the player lives (Open-Meteo, free, no key; refreshed every 15
// minutes), or a testing override. It eases between states so nothing pops. Gentle on purpose (Dayspring's rules):
// a storm is just heavy rain and wind, no scary thunder.
//   const wx = Village.Weather.create({ location })   wx.update(dt) → state   wx.set(mode)   wx.setLocation(loc)
//   state: { kind, label, clouds, rain, snow, wind, fog, temp, source }
//   Village.Weather.draw(ctx, W, H, t, camX, state)   (screen-space rain, snow and fog; after the lighting)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KINDS = {
    clear: { label: "Clear", clouds: 0.1, rain: 0, snow: 0, wind: 0.15, fog: 0 },
    partly: { label: "Partly cloudy", clouds: 0.45, rain: 0, snow: 0, wind: 0.25, fog: 0 },
    cloudy: { label: "Cloudy", clouds: 0.85, rain: 0, snow: 0, wind: 0.3, fog: 0 },
    fog: { label: "Foggy", clouds: 0.7, rain: 0, snow: 0, wind: 0.05, fog: 0.75 },
    drizzle: { label: "Drizzle", clouds: 0.85, rain: 0.3, snow: 0, wind: 0.25, fog: 0.1 },
    rain: { label: "Rain", clouds: 0.95, rain: 0.7, snow: 0, wind: 0.45, fog: 0.1 },
    storm: { label: "Heavy rain", clouds: 1, rain: 1, snow: 0, wind: 0.85, fog: 0.15 },
    snow: { label: "Snow", clouds: 0.9, rain: 0, snow: 0.7, wind: 0.25, fog: 0.15 },
    windy: { label: "Windy", clouds: 0.4, rain: 0, snow: 0, wind: 1, fog: 0 },
  };
  // WMO weather codes → kinds
  const fromCode = (c) => c <= 1 ? "clear" : c === 2 ? "partly" : c === 3 ? "cloudy" : c === 45 || c === 48 ? "fog" : (c >= 51 && c <= 57) ? "drizzle" : (c >= 61 && c <= 67) || (c >= 80 && c <= 82) ? (c === 65 || c === 82 ? "storm" : "rain") : (c >= 71 && c <= 77) || c === 85 || c === 86 ? "snow" : c >= 95 ? "storm" : "clear";

  function create({ location = null } = {}) {
    const st = { kind: "clear", label: "Clear", clouds: 0.1, rain: 0, snow: 0, wind: 0.15, fog: 0, temp: null, source: "default", mode: "auto" };
    let loc = location, real = null, nextFetch = 0, busy = false;
    async function fetchReal() {
      if (!loc || busy || !root.fetch) return; busy = true;
      try {
        const u = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=weather_code,cloud_cover,wind_speed_10m,temperature_2m&wind_speed_unit=mph&temperature_unit=fahrenheit`;
        const j = await (await fetch(u)).json(), c = j.current ?? {};
        const kind = (c.wind_speed_10m ?? 0) > 22 && fromCode(c.weather_code ?? 0) === "clear" ? "windy" : fromCode(c.weather_code ?? 0);
        real = { kind, clouds: Math.min(1, (c.cloud_cover ?? KINDS[kind].clouds * 100) / 100), wind: Math.min(1, (c.wind_speed_10m ?? 5) / 25), temp: c.temperature_2m ?? null };
      } catch { /* offline: keep what we have */ }
      busy = false;
    }
    function update(dt) {
      if (st.mode === "auto") { nextFetch -= dt; if (nextFetch <= 0) { nextFetch = 900; fetchReal(); } }
      // (creator C66.3: st.force, the calendar's weather for a table zone or an event that forces one; the live weather otherwise)
      const kind = st.mode === "auto" ? st.force ?? real?.kind ?? "clear" : st.mode;
      const T = { ...KINDS[kind] };
      if (st.mode === "auto" && real && !st.force) { T.clouds = Math.max(T.clouds * 0.6, real.clouds); T.wind = Math.max(T.wind * 0.6, real.wind); }
      // a story's weather (letter.js: the storm that rolls in as Pip reads the letter): st.storm { k 0..1 how much it
      // has the sky, clouds, rain, wind, fog, rate }, set by the story, read here and by both styles (Weather.draw)
      const S = st.storm, story = S && S.k > 0.001;
      if (story) for (const f of ["clouds", "rain", "snow", "wind", "fog"]) if (S[f] != null) T[f] += (S[f] - T[f]) * Math.min(1, S.k);
      const k = 1 - Math.exp(-dt * (story ? S.rate ?? 1 : st.mode === "auto" ? 0.5 : 3));   // a chosen weather arrives in about a second
      for (const f of ["clouds", "rain", "snow", "wind", "fog"]) st[f] += (T[f] - st[f]) * k;
      st.kind = kind; st.label = story && S.k > 0.5 && S.label ? S.label : KINDS[kind].label; st.temp = st.mode === "auto" ? real?.temp ?? null : null; st.source = st.mode === "auto" ? (real ? "live" : "default") : "test";
      // wind gusts: a slow swell with the occasional stronger puff
      st.gustT = (st.gustT ?? 0) + dt; st.gust = Math.max(0, Math.sin(st.gustT * 0.31) * Math.sin(st.gustT * 0.13 + 1)) * (0.4 + st.wind);
      return st;
    }
    return { st, update, set(m) { st.mode = m; }, setLocation(l) { loc = l; nextFetch = 0; }, KINDS };
  }

  // ---- screen-space weather on top of the scene: rain streaks, snowflakes, a fog veil
  const drops = Array.from({ length: 220 }, () => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.8 }));
  function draw(ctx, W, H, t, camX, w) {
    // the story's storm (w.storm, letter.js): a bruised, heavy sky pressing down from the top of the picture
    const S = w.storm, gl = S ? S.gloom ?? 0 : 0;
    if (gl > 0.02) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(34,26,52,${gl * 0.42})`); g.addColorStop(0.5, `rgba(34,26,52,${gl * 0.12})`); g.addColorStop(1, `rgba(20,16,34,${gl * 0.2})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (w.fog > 0.02) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(220,226,236,${w.fog * 0.15})`); g.addColorStop(0.6, `rgba(220,226,236,${w.fog * 0.38})`); g.addColorStop(1, `rgba(220,226,236,${w.fog * 0.22})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    const slant = 0.25 + w.wind * 0.6;
    if (w.rain > 0.02) {
      const n = Math.round(drops.length * w.rain);
      ctx.fillStyle = "rgba(190,210,240,0.55)";
      for (let i = 0; i < n; i++) {
        const d = drops[i], sp = 260 * d.s;
        const y = ((d.y * H + t * sp) % (H + 20)) - 10, x = ((d.x * W + t * sp * slant - camX * 0.6 - y * slant) % W + W) % W;
        for (let k = 0; k < 4; k++) ctx.fillRect(Math.round(x - k * slant), Math.round(y - k), 1, 1);
        if (y > H * 0.55 && (i % 9 === 0) && ((t * 7 + i) % 1) < 0.12) { ctx.fillRect(Math.round(x) - 1, Math.round(y) + 2, 1, 1); ctx.fillRect(Math.round(x) + 1, Math.round(y) + 2, 1, 1); }   // a little splash
      }
    }
    if (w.snow > 0.02) {
      const n = Math.round(drops.length * 0.7 * w.snow);
      for (let i = 0; i < n; i++) {
        const d = drops[i], sp = 18 * d.s;
        const y = ((d.y * H + t * sp) % (H + 10)) - 5, x = ((d.x * W + Math.sin(t * 1.3 + i) * 6 + t * 10 * w.wind - camX * 0.6) % W + W) % W;
        ctx.fillStyle = i % 5 ? "rgba(255,255,255,.85)" : "#ffffff";
        ctx.fillRect(Math.round(x), Math.round(y), d.s > 1.1 ? 2 : 1, d.s > 1.1 ? 2 : 1);
      }
    }
    V.Seasons?.drawFx?.(ctx, W, H, t, camX);   // (creator C66.2: autumn's falling leaves, when the season's look has them)
    if (S) storm(ctx, W, H, S);
  }
  // the lightning: a jagged bolt down the sky (S.bolt { x 0..1 across the picture, age s, seed }: the same bolt in both
  // styles, from the seed) and the white flash over everything (S.flash 0..1)
  function storm(ctx, W, H, S) {
    const B = S.bolt;
    if (B && B.age < 0.62 && (B.age < 0.13 || (B.age > 0.2 && B.age < 0.33) || (B.age > 0.42 && B.age < 0.52))) {
      let sd = B.seed | 0 || 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const segs = [], branch = [];
      let x = B.x * W, y = -2; const yEnd = H * (0.42 + r() * 0.16), n = 13;
      for (let i = 0; i < n; i++) { const nx = x + (r() - 0.5) * W * 0.07, ny = y + (yEnd - y) / (n - i) * (0.7 + r() * 0.6); segs.push([x, y, nx, ny]); if (i > 2 && i < n - 3 && r() < 0.28) branch.push([nx, ny, r() < 0.5 ? -1 : 1]); x = nx; y = ny; }
      for (const [bx, by, d] of branch) { let px = bx, py = by; for (let k = 0; k < 4; k++) { const nx = px + d * W * (0.012 + r() * 0.025), ny = py + H * (0.025 + r() * 0.03); segs.push([px, py, nx, ny, 1]); px = nx; py = ny; } }
      const line = (w, col) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); for (const q of segs) if (w < 3 || !q[4]) { ctx.moveTo(Math.round(q[0]), Math.round(q[1])); ctx.lineTo(Math.round(q[2]), Math.round(q[3])); } ctx.stroke(); };
      ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
      const big = B.big ? 1.7 : 1;   // (a close strike: a fatter, brighter bolt)
      line(Math.max(5, W / 90) * big, "rgba(190,170,255,0.28)"); line(Math.max(2.5, W / 220) * big, "rgba(230,225,255,0.75)"); line(B.big ? 2 : 1, "#ffffff");
      ctx.restore();
    }
    if (S.flash > 0.01) { ctx.fillStyle = `rgba(236,240,255,${Math.min(0.9, S.flash * 0.85)})`; ctx.fillRect(0, 0, W, H); }
  }
  V.Weather = { create, draw, KINDS, fromCode };
})(typeof window !== "undefined" ? window : globalThis);
