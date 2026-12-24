// The homestead's sky and light, shared by both art styles: the real sun (from the clock and the location; Belton,
// TX by default), the real moon phase, a sky that blends from night through dawn to day and back, drifting clouds,
// twinkling stars, and the lighting: a darkness layer with pixel-dithered pools of warm light (the porch lantern,
// the hearth through the window, the upstairs candle, fireflies). Also the little shared things every scene draws
// the same way: particles (notes, hearts, Z's, smoke, steam…), critters (butterflies, fireflies, birds) and the DOM
// speech bubbles and prompts.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const D2R = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

  // ---------------------------------------------------------------------------------------------- the real sun & moon
  const HOME = { lat: 39.5, lon: -98.35, name: "" };   // only a fallback: the player sets where they live (Village.Location)
  // solar elevation (degrees) and hour angle (degrees; negative = morning) for a Date (NOAA's approximation)
  function sun(date = new Date(), lat = HOME.lat, lon = HOME.lon) {
    const start = Date.UTC(date.getUTCFullYear(), 0, 1), doy = Math.floor((date.getTime() - start) / 864e5) + 1;
    const hr = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
    const g = 2 * Math.PI / 365 * (doy - 1 + (hr - 12) / 24);
    const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    const tst = hr * 60 + eqt + 4 * lon, ha = tst / 4 - 180;
    const cz = Math.sin(lat * D2R) * Math.sin(decl) + Math.cos(lat * D2R) * Math.cos(decl) * Math.cos(ha * D2R);
    return { el: 90 - Math.acos(clamp(cz, -1, 1)) / D2R, ha: ((ha + 540) % 360) - 180 };
  }
  // the moon's phase: 0 new · 0.25 first quarter · 0.5 full · 0.75 last quarter
  function moon(date = new Date()) {
    const syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14) / 864e5;
    const ph = (((date.getTime() / 864e5 - ref) / syn) % 1 + 1) % 1;
    return { phase: ph, illum: (1 - Math.cos(2 * Math.PI * ph)) / 2, name: ph < 0.03 || ph > 0.97 ? "new moon" : ph < 0.22 ? "waxing crescent" : ph < 0.28 ? "first quarter" : ph < 0.47 ? "waxing gibbous" : ph < 0.53 ? "full moon" : ph < 0.72 ? "waning gibbous" : ph < 0.78 ? "last quarter" : "waning crescent" };
  }
  const phaseOf = (el, ha) => (el < -6 ? "night" : el < 6 ? (ha < 0 ? "dawn" : "dusk") : "day");
  // the testing overrides: a sun height and a side of the day
  const OVERRIDE = { dawn: { el: 0.5, ha: -95 }, day: { el: 42, ha: -15 }, dusk: { el: 0.5, ha: 95 }, night: { el: -24, ha: 170 } };

  // ---------------------------------------------------------------------------------------------- sky colours
  // keyframes by sun height: [el, top, middle, horizon]
  const SKY = [
    [-14, "#070a24", "#141a48", "#2b2766"],
    [-7, "#121650", "#3a2f78", "#7a4a8a"],
    [-2, "#2a3478", "#8a5a96", "#ff9a78"],
    [2, "#4a62a8", "#e7a0a0", "#ffc48a"],
    [8, "#5f8fd6", "#a9c9ec", "#ffe2b8"],
    [22, "#4f95e6", "#8ec6f2", "#d4efff"],
  ].map(([e, a, b, c]) => [e, hex(a), hex(b), hex(c)]);
  function skyColors(el) {
    if (el <= SKY[0][0]) return SKY[0].slice(1);
    for (let i = 0; i < SKY.length - 1; i++) { const a = SKY[i], b = SKY[i + 1]; if (el <= b[0]) { const t = smooth(a[0], b[0], el); return [mixC(a[1], b[1], t), mixC(a[2], b[2], t), mixC(a[3], b[3], t)]; } }
    return SKY[SKY.length - 1].slice(1);
  }
  // how the world is lit: an ambient multiplier per channel (night: dim and blue; dusk: warm), 1 = full day
  function ambient(el) {
    const day = [1, 1, 1], gold = [1.0, 0.8, 0.68], twi = [0.6, 0.55, 0.78], night = [0.32, 0.36, 0.6];
    if (el >= 10) return day;
    if (el >= 2) return mixC(gold, day, smooth(2, 10, el));
    if (el >= -4) return mixC(twi, gold, smooth(-4, 2, el));
    return mixC(night, twi, smooth(-12, -4, el));
  }

  // ---------------------------------------------------------------------------------------------- the sky painter
  function createSky(seed = 3) {
    let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const stars = Array.from({ length: 110 }, () => ({ x: r(), y: r() * 0.95, p: r() * 6, s: r() < 0.12 ? 2 : 1, b: 0.5 + r() * 0.5 }));
    const clouds = Array.from({ length: 7 }, () => ({ x: r() * 900, y: 0.12 + r() * 0.45, w: 26 + r() * 40, h: 5 + r() * 5, sp: 2 + r() * 3 }));
    const hills = Array.from({ length: 3 }, (_, k) => ({ a: 6 + k * 3 + r() * 3, f: 0.008 + r() * 0.01, ph: r() * 6, f2: 0.023 + r() * 0.02 }));
    // draw: horizon (screen y of the far edge of the ground), camX (for parallax), state from Village.Sky.state()
    // a story's storm (st.storm.gloom): the sky bruises grey-violet and heavy clouds roll in, faster as it builds
    const STORMSKY = [hex("#2a2536"), hex("#433a52"), hex("#5c5066")];
    const heavy = Array.from({ length: 9 }, (_, i) => ({ x: i * 110 + r() * 60, y: 0.04 + r() * 0.5, w: 60 + r() * 70, h: 9 + r() * 8, sp: 0.8 + r() * 0.6 }));
    function draw(ctx, W, H, horizon, t, camX, st) {
      const top = Math.max(10, horizon);
      const gl = st.storm?.gloom ?? 0;
      let [ca, cb, cc] = skyColors(st.el);
      if (gl > 0.001) { const k = Math.min(1, gl * 1.05); ca = mixC(ca, STORMSKY[0], k); cb = mixC(cb, STORMSKY[1], k); cc = mixC(cc, STORMSKY[2], k); }
      const roll = st.storm?.roll ?? 0;   // (how far they've rolled: the story keeps it, so both styles agree)
      const g = ctx.createLinearGradient(0, 0, 0, top);
      g.addColorStop(0, css(ca)); g.addColorStop(0.6, css(cb)); g.addColorStop(1, css(cc));
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, top + 2);
      // stars: fade in as the sun goes down
      const sa = smooth(-3, -10, st.el) * (1 - Math.min(1, gl * 1.6));
      if (sa > 0) for (const p of stars) { const tw = 0.55 + 0.45 * Math.sin(t * (1 + p.b) + p.p); const y = Math.round(p.y * top); if (y > top - 5) continue; ctx.globalAlpha = sa * tw * p.b; ctx.fillStyle = "#f2f2ff"; ctx.fillRect(Math.round(((p.x * W * 1.6 - camX * 0.05) % W + W) % W), y, p.s, p.s); }
      ctx.globalAlpha = 1;
      // the sun: across the sky from left (morning) to right (evening), low at the edges
      const sunX = W * (0.5 + st.ha / 200) - camX * 0.04, sunY = top - (st.el + 4) / 70 * top * 1.4;
      if (st.el > -4 && gl < 0.9) {
        const k = smooth(-4, 1, st.el) * (1 - gl / 0.9);
        const warm = st.el < 8;
        const sg = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, warm ? 60 : 36);   // (not "gl": that is the storm gloom above)
        sg.addColorStop(0, `rgba(255,${warm ? 210 : 245},${warm ? 140 : 200},${0.55 * k})`); sg.addColorStop(1, "rgba(255,220,160,0)");
        ctx.fillStyle = sg; ctx.fillRect(0, 0, W, top);
        disc(ctx, sunX, sunY, 6, warm ? "#ffd48a" : "#fff6d8", warm ? "#ffb060" : "#ffe9a8", k);
      }
      // the moon: its real phase, high in the night
      const ma = smooth(-1, -8, st.el);
      if (ma > 0 && gl < 0.6) drawMoon(ctx, W * 0.72 - camX * 0.03, top * 0.26, 6, st.moon.phase, ma);
      // clouds: soft pixel puffs drifting by; tinted by the time of day
      const ck = smooth(-8, 4, st.el);
      const cl = mixC(hex("#3a3a78"), mixC(hex("#ffc0a0"), hex("#ffffff"), smooth(4, 14, st.el)), ck);
      for (const c of clouds) {
        const x = Math.round(((c.x + t * c.sp - camX * 0.1) % (W + 140) + W + 140) % (W + 140) - 70), y = Math.round(c.y * top);
        if (y > top - 4) continue;
        ctx.globalAlpha = 0.25 + 0.55 * ck;
        puff(ctx, x, y, c.w, c.h, css(cl), css(mixC(cl, cb, 0.35)));
      }
      ctx.globalAlpha = 1;
      // the storm's heavy clouds: low, dark, rolling in across the whole sky
      if (gl > 0.02) {
        const dk = mixC(hex("#3a3448"), cl, 0.12), sh = hex("#221d2e"), span = W + 300;
        for (const c of heavy) {
          const x = Math.round(((c.x + roll * c.sp - camX * 0.12) % span + span) % span - 150), y = Math.round(c.y * top);
          if (y > top - 3) continue;
          ctx.globalAlpha = Math.min(0.92, gl * 1.2);
          puff(ctx, x, y, c.w, c.h, css(dk), css(sh));
        }
        ctx.globalAlpha = 1;
      }
      // far hills and a treeline, tinted by the sky
      const amb = ambient(st.el);
      hills.forEach((h, k) => {
        const col = mixC(mixC(hex(["#7fa6c8", "#5b8a8a", "#3f6e58"][k]), cc, 0.45 - k * 0.12), [0, 0, 0], 0);
        ctx.fillStyle = css(col.map((v, i) => v * (0.55 + 0.45 * amb[i])));
        for (let x = 0; x < W; x++) { const wx = x + camX * (0.15 + k * 0.12); const hh = h.a + (k * 4) + h.a * 0.6 * Math.sin(wx * h.f + h.ph) + 3 * Math.sin(wx * h.f2); ctx.fillRect(x, Math.round(top - hh + 2), 1, Math.round(hh) + 2); }
      });
    }
    function disc(ctx, x, y, r, c, rim, a) {
      ctx.globalAlpha = a;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = i * i + j * j; if (d <= r * r) { ctx.fillStyle = d > (r - 1.2) ** 2 ? rim : c; ctx.fillRect(Math.round(x + i), Math.round(y + j), 1, 1); } }
      ctx.globalAlpha = 1;
    }
    function drawMoon(ctx, x, y, r, ph, a) {
      // lit part: the terminator is an ellipse; waxing lights the right side
      ctx.globalAlpha = a * 0.25; const gl = ctx.createRadialGradient(x, y, 1, x, y, 26); gl.addColorStop(0, "rgba(220,225,255,.9)"); gl.addColorStop(1, "rgba(220,225,255,0)"); ctx.fillStyle = gl; ctx.fillRect(x - 26, y - 26, 52, 52);
      ctx.globalAlpha = a;
      const k = Math.cos(2 * Math.PI * ph);   // 1 new … -1 full
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        if (i * i + j * j > r * r) continue;
        const w = Math.sqrt(Math.max(0, r * r - j * j)) || 1, u = i / w;     // -1 left … 1 right across this row
        const lit = ph < 0.5 ? u > k : u < -k;
        ctx.fillStyle = lit ? ((i * 3 + j * 5) % 7 === 0 ? "#cfd2e6" : "#f1f1fa") : "#2a2f58";
        if (!lit && ph > 0.03 && ph < 0.97) ctx.globalAlpha = a * 0.55; else ctx.globalAlpha = a;
        ctx.fillRect(Math.round(x + i), Math.round(y + j), 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    function puff(ctx, x, y, w, h, c, sh) {
      ctx.fillStyle = sh; ctx.fillRect(x + 2, y + h - 2, w - 4, 2);
      ctx.fillStyle = c;
      ctx.fillRect(x, y + 2, w, h - 3); ctx.fillRect(x + 3, y, w * 0.4, h); ctx.fillRect(x + w * 0.35, y - 2, w * 0.4, h); ctx.fillRect(x + w * 0.6, y, w * 0.3, h - 1);
    }
    return { draw, drawMoon };
  }

  // ---------------------------------------------------------------------------------------------- the time of day
  // Two ways the farm keeps time (st.time.kind, chosen in the settings; village-time.js saves it):
  //   "real": the real clock and the real sun where the player lives (the default)
  //   "game": game days, a full 24 h in st.time.len real minutes (15/18/20); st.time.ms is the farm's own date, moved on
  //           only while the game runs (paused or closed, it waits), with a storybook sun: dawn 5–7, day 7–19 (the sun
  //           highest at 13:00), dusk 19–21, night 21–5 (≈ 8 % · 50 % · 8 % · 33 %)
  // On top: a story episode can hold the time (st.ep = { hour, noScenes }: village-episodes.js), and a test override
  // (st.mode: a preset or an hour, the sky buttons / the dev console) holds it still. Priority: st.mode > st.ep > the time.
  const GAME_NOON = 13;
  function gameSun(h) {
    const c = Math.cos(Math.PI * (h - GAME_NOON) / 12);
    return { el: c > 0 ? 6 + 45 * c : 6 + 23.2 * c, ha: ((((h - GAME_NOON) * 15) % 360) + 540) % 360 - 180 };
  }
  const hourOf = (ms) => { const d = new Date(ms); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
  function createClock({ lat = HOME.lat, lon = HOME.lon } = {}) {
    const st = { mode: "auto", el: 30, ha: 0, target: null, phase: "day", moon: moon(), changed: null, lat, lon, time: { kind: "real", len: 18, ms: null, speed: 1 }, ep: null, noScenes: false };
    let first = true, snap = false;
    const isGame = () => st.time.kind === "game" && Number.isFinite(st.time.ms);
    // the farm's "now" (ms): the game date, or the real clock (plus the night Pip slept through: st.offset, village-house.js)
    const now = () => (isGame() ? st.time.ms : Date.now() + (typeof st.offset === "function" ? st.offset() : 0));
    const rate = () => 1440 / Math.max(1, st.time.len) * (st.time.speed || 1);   // (game seconds per real second)
    // where the sun is by the chosen time (no holds): the real sun, or the game day's
    const sunNow = () => (isGame() ? gameSun(hourOf(st.time.ms)) : sun(new Date(now()), st.lat, st.lon));
    function update(dt) {
      // the game day moves on (not while a story episode holds the time)
      if (isGame() && !st.ep) st.time.ms += dt * 1000 * rate();
      // a chosen hour (0–24, local time today at the player's place) or a preset, or an episode's hour, or the time
      let tg;
      if (typeof st.mode === "number") { if (isGame()) tg = gameSun(st.mode); else { const d = new Date(); d.setHours(Math.floor(st.mode), Math.round((st.mode % 1) * 60), 0, 0); tg = sun(d, st.lat, st.lon); } }
      else if (st.mode !== "auto" && OVERRIDE[st.mode]) tg = OVERRIDE[st.mode];
      else if (st.ep && Number.isFinite(st.ep.hour)) tg = gameSun(st.ep.hour);
      else tg = sunNow();
      if (first || snap) { st.el = tg.el; st.ha = tg.ha; first = false; snap = false; }
      // glide to a new setting over a few seconds (so switching never pops); the hour angle the short way round
      const k = 1 - Math.exp(-dt * 1.4);
      st.el += (tg.el - st.el) * k;
      if (Math.abs(tg.ha - st.ha) > 180) st.ha = tg.ha; else st.ha += (tg.ha - st.ha) * k;
      st.moon = moon(isGame() ? new Date(st.time.ms) : new Date());
      st.noScenes = Boolean(st.ep?.noScenes);
      const ph = phaseOf(tg.el, tg.ha);
      st.changed = ph !== st.phase ? { from: st.phase, to: ph } : null;
      st.phase = ph;
      st.amb = ambient(st.el);
      // (creator C66.4: a zone's light curve, when the calendar sets one: null, the light as it always was; never in an episode)
      if (!st.ep) { const lc = root.Village?.Calendar?.lightNow?.(hourShown()); if (lc) st.amb = [st.amb[0] * lc[0], st.amb[1] * lc[1], st.amb[2] * lc[2]]; }
      // a story's storm (st.storm.gloom 0..1, letter.js): the light drops, cooler and greyer (just the ambient numbers:
      // the lighting stays on the GPU)
      const gl = st.storm?.gloom ?? 0;
      if (gl > 0.001) st.amb = [st.amb[0] * (1 - 0.52 * gl), st.amb[1] * (1 - 0.52 * gl), st.amb[2] * (1 - 0.4 * gl)];
      st.dark = 1 - Math.min(...st.amb);
      return st;
    }
    // the hour the sky shows right now (a hold, an episode, or the time)
    function hourShown() {
      if (typeof st.mode === "number") return st.mode;
      if (st.mode !== "auto" && OVERRIDE[st.mode]) return { dawn: 6, day: 12, dusk: 19.5, night: 23 }[st.mode] ?? 12;
      if (st.ep && Number.isFinite(st.ep.hour)) return st.ep.hour;
      return hourOf(now());
    }
    // game days: move the farm's date to an hour (forward: the next time it's that hour; else today's)
    function setHour(h, forward = false) {
      if (!isGame()) return false;
      const d = new Date(st.time.ms), cur = hourOf(st.time.ms);
      d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0);
      if (forward && h <= cur) d.setDate(d.getDate() + 1);
      st.time.ms = d.getTime(); return true;
    }
    function setTime({ kind, len, speed } = {}) {
      if (len != null && [15, 18, 20].includes(Number(len))) st.time.len = Number(len);
      if (speed != null && Number(speed) > 0) st.time.speed = Number(speed);
      if (kind === "real" || kind === "game") {
        if (kind === "game" && !Number.isFinite(st.time.ms)) st.time.ms = Date.now();   // (the first game day starts at the time it is now)
        st.time.kind = kind;
      }
      return st.time;
    }
    return { st, update, set(mode) { st.mode = mode; }, hourNow() { return hourOf(now()); }, now, sunNow, hourShown, isGame, setHour, setTime, rate, snap() { snap = true; },
      episode(e) { st.ep = e ? { hour: Number(e.hour), noScenes: Boolean(e.noScenes) } : null; }, setLocation(la, lo) { st.lat = la; st.lon = lo; }, sun, moon, gameSun };
  }

  // ---------------------------------------------------------------------------------------------- lighting
  // Multiplies the world layer by the ambient light, with warm pools of light added where lights are. Pools are
  // quantized into a few steps with an ordered (Bayer) dither: the soft-edged pixel-art glow.
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
  let NLIT = 0;   // (one pool cache per lighting: the 3D and the 2D renderer, the editor's view)
  function createLighting() {
    // All on the GPU with canvas blend modes, never a pixel read-back (a getImageData of the whole world every frame was
    // most of the game's work at dusk and night, and froze it on slower machines). A light map (the ambient colour, each
    // pool's dithered steps "lightened" in) multiplies the world; the part of a pool brighter than white is added on top;
    // then the world's own alpha is put back (so the sky layer behind stays untouched).
    const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
    let map = null, keep = null, addC = null, cw = 0, ch = 0, clipC = null;
    // pool sprites by shape, colour, strength, falloff, ambient and dither phase: an LRU of at most 256 (Pip.LRU, listed in
    // Pip.Caches.stats() as "lights.pools…"); a pool is only painted when a light's look changes (its flicker is
    // quantised to the k step, so a flickering flame reuses a handful of sprites)
    const LRU = root.Pip?.LRU, pools = LRU ? new LRU("lights.pools" + (NLIT++ ? "." + NLIT : ""), 256) : new Map();
    // the falloff from the fully bright core (inner, a fraction of the reach) to the edge (tools/map-editor/PLAN.md §8.2):
    // "pow:1.4" with no core is today's look and stays the default
    const FALL = { linear: (t) => 1 - t, smooth: (t) => 1 - t * t * (3 - 2 * t), quad: (t) => (1 - t) * (1 - t) };
    const falloff = (curve, inner, d) => {
      const t = inner > 0 ? (d <= inner ? 0 : (d - inner) / (1 - inner)) : d, c = String(curve ?? "pow:1.4");
      if (FALL[c]) return FALL[c](t);
      const e = /^pow:([\d.]+)$/.exec(c); return Math.pow(1 - t, e ? +e[1] || 1.4 : 1.4);
    };
    function pool(L, amb, ox, oy, hw, hh) {
      const k0 = Math.round(L.k * 20) / 20, col = L.color ?? [1.25, 1.0, 0.62], steps = L.steps ?? 4, sq = L.squash;
      const q = amb.map((v) => Math.round(v * 48) / 48), inner = clamp(+L.inner || 0, 0, 0.95), curve = L.curve ?? null, fancy = inner > 0 || (curve != null && curve !== "pow:1.4");
      const key = hw + "|" + hh + "|" + k0 + "|" + col.join() + "|" + steps + "|" + q.join() + "|" + (ox & 3) + "|" + (oy & 3) + (fancy ? "|" + inner + "|" + curve : "");
      let p = pools.get(key);
      if (p) { if (!LRU) { pools.delete(key); pools.set(key, p); } return p; }
      const w = hw * 2 + 1, h = hh * 2 + 1, r = hw;
      const m = mk(w, h), a = mk(w, h), mg = m.getContext("2d"), ag = a.getContext("2d"), mi = mg.createImageData(w, h), ai = ag.createImageData(w, h);
      let bright = false;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (x - hw) / r, dy = (y - hh) / (r * sq), d = Math.sqrt(dx * dx + dy * dy); if (d >= 1) continue;
        let k = (fancy ? falloff(curve, inner, d) : Math.pow(1 - d, 1.4)) * k0;
        k = Math.floor(k * steps + BAYER[((oy + y) & 3) * 4 + ((ox + x) & 3)]) / steps;   // dithered steps (same pattern as the world grid)
        if (k <= 0) continue;
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = Math.max(q[c], lerp(q[c], col[c], k));
          mi.data[i + c] = Math.round(Math.min(1, v) * 255);
          if (v > 1) { ai.data[i + c] = Math.round(Math.min(1, (v - 1) * 0.6) * 255); bright = true; }
        }
        mi.data[i + 3] = 255; ai.data[i + 3] = 255;
      }
      mg.putImageData(mi, 0, 0); ag.putImageData(ai, 0, 0);
      p = { m, a: bright ? a : null };
      pools.set(key, p); if (!LRU && pools.size > 256) pools.delete(pools.keys().next().value);
      return p;
    }
    // a light clipped to its room (PLAN §8.4, "shadows": true): the pool drawn through the room's mask (L.clip = { c, x, y }:
    // a cached canvas in screen px; opaque = the room, fainter = the spill through its openings) before it's composed, so
    // the light stays inside the walls; one reused scratch canvas, never a pixel read
    function clipped(src, L, ox, oy) {
      const w = src.width, h = src.height;
      if (!clipC || clipC.width < w || clipC.height < h) clipC = mk(Math.max(w, clipC?.width ?? 0), Math.max(h, clipC?.height ?? 0));
      const g = clipC.getContext("2d");
      g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, w, h); g.drawImage(src, 0, 0);
      g.globalCompositeOperation = "destination-in"; g.drawImage(L.clip.c, L.clip.x - ox, L.clip.y - oy);
      g.globalCompositeOperation = "source-over";
      return [clipC, w, h];
    }
    function apply(ctx, W, H, amb, lights) {
      if (amb[0] > 0.995 && amb[1] > 0.995 && amb[2] > 0.995) return;      // full day: nothing to do
      if (cw !== W || ch !== H) { cw = W; ch = H; map = mk(W, H); keep = mk(W, H); addC = mk(W, H); }
      const mx = map.getContext("2d"), ax = addC.getContext("2d"), kx = keep.getContext("2d");
      mx.globalCompositeOperation = "source-over"; mx.fillStyle = css(amb.map((v) => Math.min(1, v) * 255)); mx.fillRect(0, 0, W, H);
      mx.globalCompositeOperation = "lighten"; ax.clearRect(0, 0, W, H); ax.globalCompositeOperation = "lighter";
      let anyAdd = false;
      for (const L of lights) {
        const hw = Math.max(1, Math.round(L.r)), hh = Math.max(1, Math.ceil(L.r * L.squash)), ox = Math.floor(L.x) - hw, oy = Math.floor(L.y) - hh;
        if (ox > W || oy > H || ox + hw * 2 < 0 || oy + hh * 2 < 0) continue;
        const p = pool(L, amb, ox, oy, hw, hh);
        if (L.clip?.c) {
          let [c, w, h] = clipped(p.m, L, ox, oy); mx.drawImage(c, 0, 0, w, h, ox, oy, w, h);
          if (p.a) { [c, w, h] = clipped(p.a, L, ox, oy); ax.drawImage(c, 0, 0, w, h, ox, oy, w, h); anyAdd = true; }
          continue;
        }
        mx.drawImage(p.m, ox, oy); if (p.a) { ax.drawImage(p.a, ox, oy); anyAdd = true; }
      }
      mx.globalCompositeOperation = "source-over";
      kx.clearRect(0, 0, W, H); kx.drawImage(ctx.canvas, 0, 0);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = "multiply"; ctx.drawImage(map, 0, 0);
      if (anyAdd) { ctx.globalCompositeOperation = "lighter"; ctx.drawImage(addC, 0, 0); }
      ctx.globalCompositeOperation = "destination-in"; ctx.drawImage(keep, 0, 0);
      ctx.restore();
    }
    // a small bright halo drawn after the lighting (flames, the glowing window): additive, pixel-stepped
    function halo(ctx, x, y, r, col = [255, 200, 120], a = 0.35) {
      ctx.globalCompositeOperation = "lighter";
      for (let k = 3; k >= 1; k--) { ctx.fillStyle = css(col, a / k * 0.6); const rr = Math.round(r * k / 3); ctx.beginPath(); ctx.arc(Math.round(x), Math.round(y), rr, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalCompositeOperation = "source-over";
    }
    return { apply, halo };
  }

  // ---------------------------------------------------------------------------------------------- particles
  // world-space particles: { type, x, y, z, vx, vy, vz, life, t, c, s }
  function drawParticle(ctx, p, sx, sy) {
    const k = 1 - p.t / p.life, x = sx(p.x), y = sy(p.y) - Math.round(p.z);
    const px = (X, Y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X), Math.round(Y), w, h); };
    switch (p.type) {
      case "note": { ctx.globalAlpha = Math.min(1, k * 2); const wob = Math.round(Math.sin(p.t * 6 + p.s) * 1.5); px(x + wob, y, 1, 4, p.c); px(x - 2 + wob, y + 3, 2, 2, p.c); px(x + 1 + wob, y, 2, 1, p.c); if (p.s > 3) px(x + 3 + wob, y + 1, 1, 3, p.c); ctx.globalAlpha = 1; break; }
      case "heart": { ctx.globalAlpha = Math.min(1, k * 2.5); const c = p.c ?? "#ff6f91", hi = "#ffd0dc"; const s = p.s ?? 1; if (s > 1.4) { px(x - 3, y, 2, 2, c); px(x + 1, y, 2, 2, c); px(x - 3, y + 1, 6, 2, c); px(x - 2, y + 3, 4, 1, c); px(x - 1, y + 4, 2, 1, c); px(x - 2, y, 1, 1, hi); } else { px(x - 2, y, 1, 1, c); px(x, y, 1, 1, c); px(x - 2, y + 1, 3, 1, c); px(x - 1, y + 2, 1, 1, c); } ctx.globalAlpha = 1; break; }
      case "zzz": { ctx.globalAlpha = Math.min(1, k * 2); const s = p.t > p.life * 0.5 ? 2 : 1; ctx.fillStyle = p.c ?? "#e8f0ff"; ctx.fillRect(x, y, 3 * s, 1); ctx.fillRect(x + 2 * s, y + 1, 1, s); ctx.fillRect(x + s, y + s + 1, 1, 1); ctx.fillRect(x, y + 2 * s + 1, 3 * s, 1); ctx.globalAlpha = 1; break; }
      case "smoke": { const r = Math.round((p.s ?? 1.5) + (1 - k) * 3); ctx.globalAlpha = k * 0.55; px(x - r, y - r + 1, r * 2, r * 2 - 1, p.c ?? "#d8d4dc"); px(x - r + 1, y - r, r * 2 - 2, r * 2 + 1, p.c ?? "#d8d4dc"); ctx.globalAlpha = 1; break; }
      // GrandPip's Captain's Briar (gifts.js): bigger, rounder rings that widen and wobble as they drift up
      case "bigRing": { const r = ((p.r0 ?? 3) + (1 - k) * (p.grow ?? 7)) * (p.px ?? 1), n = Math.max(12, Math.round(r * 3.2)), wob = Math.sin((p.t + (p.s ?? 0)) * 5) * 0.08, th = Math.max(1, Math.round(2 * (p.px ?? 1))); ctx.globalAlpha = Math.min(1, k * 1.6) * 0.95; for (let a = 0; a < n; a++) { const an = a / n * Math.PI * 2, X = Math.round(x + Math.cos(an) * r * (1 + wob)), Y = Math.round(y + Math.sin(an) * r * (0.62 - wob)); ctx.fillStyle = Math.sin(an) < -0.2 ? "#ffffff" : "#e4e0ee"; ctx.fillRect(X, Y, th, th); if (Math.sin(an) > 0.3) { ctx.fillStyle = "#a8a4bc"; ctx.fillRect(X, Y + th, th, 1); } } ctx.globalAlpha = 1; break; }
      case "ring": { const r = Math.round(2 + (1 - k) * 4); ctx.globalAlpha = k * 0.8; ctx.fillStyle = "#eeeaf2"; for (let a = 0; a < 10; a++) { const an = a / 10 * Math.PI * 2; ctx.fillRect(Math.round(x + Math.cos(an) * r), Math.round(y + Math.sin(an) * r * 0.6), 1, 1); } ctx.globalAlpha = 1; break; }
      case "steam": { ctx.globalAlpha = k * 0.7; const w = Math.round(Math.sin(p.t * 5 + p.s) * 1.5); px(x + w, y, 1, 2, "#ffffff"); px(x + w + (w > 0 ? -1 : 1), y + 2, 1, 2, "#f0f0f0"); ctx.globalAlpha = 1; break; }
      case "smell": { ctx.globalAlpha = Math.min(1, k * 1.6) * 0.8; ctx.fillStyle = p.c ?? "#f5e2a8"; for (let i = 0; i < 7; i++) ctx.fillRect(Math.round(x + i), Math.round(y + Math.sin(i * 0.9 + p.t * 6) * 1.5), 1, 1); ctx.globalAlpha = 1; break; }
      case "drop": px(x, y, 1, 2, p.c ?? "#8fd0ff"); px(x, y - 1, 1, 1, "#ffffff"); break;
      case "sparkle": { ctx.globalAlpha = k; px(x, y - 2, 1, 5, p.c ?? "#fff1a8"); px(x - 2, y, 5, 1, p.c ?? "#fff1a8"); px(x, y, 1, 1, "#ffffff"); ctx.globalAlpha = 1; break; }
      case "dust": { const r = Math.round(Math.min(2.4, p.s ?? 1) + (1 - k) * 2); ctx.globalAlpha = k * 0.7; px(x - r, y - r + 1, r * 2, r * 2 - 1, p.c ?? "#d8cfb8"); ctx.globalAlpha = 1; break; }
      case "crumb": px(x, y, 1, 1, p.c ?? "#e8b870"); break;
      case "spark": { ctx.globalAlpha = k; px(x, y, 1, 1, k > 0.5 ? "#fff1a8" : "#ffb060"); ctx.globalAlpha = 1; break; }
      case "flame": { ctx.globalAlpha = k; px(x, y - 1, 1, 2, "#ffd060"); px(x, y - 2, 1, 1, "#fff6c0"); ctx.globalAlpha = 1; break; }
      case "cloud": { ctx.globalAlpha = Math.min(1, k * 2) * 0.9; px(x - 4, y, 9, 3, "#4a4658"); px(x - 2, y - 2, 5, 2, "#4a4658"); px(x - 3, y + 1, 7, 1, "#38344a"); if (Math.sin(p.t * 20) > 0.6) px(x, y + 3, 1, 2, "#ffe070"); ctx.globalAlpha = 1; break; }
      // (creator C39: a word keeps clear of the speech bubbles, shared/village-labels.js)
      case "plus": case "word": { const s1 = p.s ?? 1, tw = V.textW(p.text, s1), q = V.Labels ? V.Labels.clear(p, Math.round(x - tw / 2), Math.round(y), tw, 6 * s1) : { x: x - tw / 2, y }; ctx.globalAlpha = Math.min(1, k * (p.type === "plus" ? 2 : 2.5)); V.pixelText(ctx, p.text, q.x, q.y, p.c ?? (p.type === "plus" ? "#7ee38b" : "#ffffff"), s1); ctx.globalAlpha = 1; break; }
      case "leaf": { const w = Math.sin(p.t * 5 + p.s) * 2; ctx.globalAlpha = Math.min(1, k * 3); px(x + w, y, 2, 1, p.c); px(x + w + (w > 0 ? 1 : -1), y - 1, 1, 1, p.c); ctx.globalAlpha = 1; break; }
      case "bone": { px(x - 2, y, 5, 1, "#f4ecd8"); px(x - 3, y - 1, 1, 1, "#f4ecd8"); px(x - 3, y + 1, 1, 1, "#f4ecd8"); px(x + 3, y - 1, 1, 1, "#f4ecd8"); px(x + 3, y + 1, 1, 1, "#f4ecd8"); break; }
      default: break;
    }
  }
  function tickParticles(parts, dt) {
    for (const p of parts) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.grav) { p.vz -= p.grav * dt; if (p.z < 0) { p.z = 0; p.vz = 0; p.vx *= 0.3; p.vy *= 0.3; } }
      if (p.drag) { p.vx *= 1 - p.drag * dt; p.vz *= 1 - p.drag * dt; }
    }
    for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
    if (parts.length > 500) parts.splice(0, parts.length - 500);
  }

  // ---------------------------------------------------------------------------------------------- critters
  function drawCritter(ctx, c, sx, sy, t) {
    const x = sx(c.x), y = sy(c.y) - Math.round(c.z);
    const px = (X, Y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(X), Math.round(Y), w, h); };
    if (c.kind === "butterfly") {
      const flap = Math.sin(t * 18 + c.ph) > 0;
      px(x, y, 1, 2, "#3a2a2a");
      if (flap) { px(x - 2, y - 1, 2, 2, c.col); px(x + 1, y - 1, 2, 2, c.col); px(x - 1, y + 1, 1, 1, c.col2); px(x + 1, y + 1, 1, 1, c.col2); }
      else { px(x - 1, y - 2, 1, 3, c.col); px(x + 1, y - 2, 1, 3, c.col); }
    } else if (c.kind === "firefly") {
      const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * c.sp + c.ph));
      ctx.globalAlpha = a; px(x, y, 1, 1, "#fbff9a"); ctx.globalAlpha = a * 0.35; px(x - 1, y, 3, 1, "#e8ff70"); px(x, y - 1, 1, 3, "#e8ff70"); ctx.globalAlpha = 1;
    } else if (c.kind === "bird" && c.v2) {
      // a little songbird: body, breast, wing, head, beak, an eye; poses: sit, peck, hop, look, preen, chirp; flying flaps
      const d = c.face < 0 ? -1 : 1, P = (X, Y, w, h, col) => px(x + (d > 0 ? X : -X - w + 1), y + Y, w, h, col);
      if (c.state === "fly") {
        const up = Math.sin(c.flap * 24 + c.ph) > 0;
        P(-2, -2, 4, 2, c.col); P(-1, -1, 3, 1, c.col2); P(2, -3, 2, 2, c.col); P(4, -2, 1, 1, "#e8a040"); P(-3, -2, 1, 1, c.wing);
        if (up) { P(-1, -5, 2, 3, c.wing); P(0, -6, 1, 1, c.wing); } else { P(-1, 0, 2, 2, c.wing); }
        P(3, -3, 1, 1, "#1d1630");
        return;
      }
      if (c.pose === "tug" || c.pose === "tumble") {
        // leaning way back, wings out, feet braced (tug); or bowled over, feet in the air (tumble)
        if (c.pose === "tumble") { P(-2, -3, 4, 3, c.col); P(-1, -2, 3, 1, c.col2); P(-4, -2, 2, 1, c.col); P(0, -5, 1, 2, "#6a4a3a"); P(2, -5, 1, 2, "#6a4a3a"); P(-3, -4, 1, 1, "#1d1630"); return; }
        const lean = Math.round((c.tug ?? 0) * 1);
        P(-3 - lean, -3, 4, 3, c.col); P(-2 - lean, -2, 3, 2, c.col2); P(-5 - lean, -2, 1, 1, c.wing); P(-3 - lean, -5, 2, 2, c.wing);
        P(0 - lean, -5, 2, 2, c.col); P(2 - lean, -4, 1, 1, "#e8a040"); P(1 - lean, -5, 1, 1, "#1d1630"); P(-1, 0, 1, 1, "#6a4a3a"); P(1, 0, 1, 1, "#6a4a3a");
        return;
      }
      const hop = c.pose === "hop" && (c.hopT ?? 0) > 0 ? 1 : 0, peck = c.pose === "peck", pre = c.pose === "preen", chirp = c.pose === "chirp", look = c.pose === "look";
      const yy = -hop;
      P(-2, yy - 3, 4, 3, c.col); P(-1, yy - 2, 3, 2, c.col2); P(-3, yy - 3, 1, 1, c.wing); P(-4, yy - 3 + (pre ? -1 : 0), 1, 1, c.wing);   // body, breast, tail
      P(-1, yy - 3, 2, 1, c.wing);                                                                                                       // the folded wing
      const hx = peck ? 2 : 1, hy = peck ? yy - 2 : yy - 5;
      if (pre) { P(-1, yy - 5, 2, 2, c.col); P(-2, yy - 4, 1, 1, "#e8a040"); }
      else { P(hx, hy, 2, 2, c.col); P(hx + 2, hy + (chirp ? 0 : 1), 1, 1, "#e8a040"); if (chirp) P(hx + 2, hy + 1, 1, 1, "#c88030"); P(hx + (look ? 0 : 1), hy, 1, 1, "#1d1630"); }
      if (c.species === "cardinal" && !pre) P(hx, hy - 1, 1, 1, c.col);
      P(0, yy, 1, 1, "#6a4a3a"); if (!hop) P(1, yy, 1, 1, "#6a4a3a");
    } else if (c.kind === "bird") {
      if (c.flying) { const f = Math.sin(t * 22 + c.ph) > 0; px(x - 1, y, 3, 1, c.col); if (f) { px(x - 3, y - 1, 2, 1, c.col); px(x + 2, y - 1, 2, 1, c.col); } else { px(x - 3, y + 1, 2, 1, c.col); px(x + 2, y + 1, 2, 1, c.col); } }
      else { const peck = c.peck > 0; const d = c.face < 0 ? -1 : 1; px(x - 1, y - 2, 3, 2, c.col); px(x + d * 2, y - (peck ? 1 : 3), 1, 2, c.col); px(x + d * 3, y - (peck ? 0 : 2), 1, 1, "#e8a040"); px(x - d * 2, y - 2, 1, 1, c.col2); px(x, y, 1, 1, "#6a4a3a"); }
    }
  }

  // ---------------------------------------------------------------------------------------------- a 3×5 pixel font
  const FONT = {};
  ("A010101111101101B110101110101110C011100100100011D110101101101110E111100110100111F111100110100100G011100101101011H101101111101101I111010010010111J001001001101010K101101110101101L100100100100111M101111111101101N110101101101101O010101101101010P110101110100100Q010101101110011R110101110101101S011100010001110T111010010010010U101101101101111V101101101101010W101101111111101X101101010101101Y101101010010010Z111001010100111"
    + "0111101101101111101011001001011121100010101001113110001010001110410110111100100151111001100011106011100111101111711100101001001081111011111011119111101111001110 000000000000000-000000111000000+000010111010000/001001010100100!010010010000010?110001010000010.000000000000010:000010000010000'010010000000000").replace(/(.)([01]{15})/g, (_, c, b) => { FONT[c] = b; return ""; });
  V.pixelText = function (ctx, str, x, y, color, s = 1, shadow = "#1d1630") {
    x = Math.round(x); y = Math.round(y);
    const draw = (ox, oy, c) => { ctx.fillStyle = c; let cx = x + ox; for (const ch of String(str).toUpperCase()) { const g = FONT[ch] ?? FONT["?"]; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === "1") ctx.fillRect(cx + i * s, y + oy + j * s, s, s); cx += 4 * s; } };
    if (shadow) { draw(s, 0, shadow); draw(-s, 0, shadow); draw(0, s, shadow); draw(0, -s, shadow); draw(s, s, shadow); }
    draw(0, 0, color);
  };
  V.textW = (str, s = 1) => String(str).length * 4 * s - s;

  // ---------------------------------------------------------------------------------------------- DOM: bubbles, prompts, the off-screen arrow
  // ui.sync(bubbles, prompts, arrow): bubbles [{ id, text, x, y, z }], prompts [{ id, key, label, x, y, z, onClick }]
  // The prompts (what a key does right now) never float in the world: they stack in one dock in the stage's bottom-right
  // corner (the owner's rule: they must never cover what anyone is saying), and the speech bubbles steer around it.
  // ui.dockRect() → { x, y, w, h } in stage pixels (or null): for other bubbles (Pip's own, in Dayspring) to avoid too.
  // ui.setAvoid(fn): more boxes the bubbles steer around the same way (fn() → { x, y, w, h }, a list of them, or null:
  // Dayspring's tutorial card and Pip's own bubble). No two bubbles ever overlap either (the layout pass in createUI).
  // ui.rects() → [{ id, text, x, y, w, h, ax, ay }]: where each bubble is right now (tests).
  function createUI(ov, { toScreen, cls = "v", avoid = null } = {}) {
    const els = new Map(), pels = new Map(); let arrowEl = null, dockEl = null, dock = null, dockDirty = true, extra = null, born = 0, lastT = 0;
    // the stage's size: read once, then again only when it changes (a ResizeObserver), never per bubble per frame. A
    // bubble's own size is read once when it appears and again only when its words (or its size: a font loading, the
    // stage resizing its max-width) change.
    const size = { w: 0, h: 0, dirty: true };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver((es) => {
      for (const x of es) { if (x.target === ov) { size.dirty = true; dockDirty = true; for (const e of els.values()) e._w = 0; } else if (x.target === dockEl) dockDirty = true; else x.target._w = 0; }
    }) : null;
    ro?.observe(ov);
    // (from the stage's edges; between two bubbles side by side, and one above the other: room for the tail)
    const M = 4, GAP = 4, GAPY = 10;
    const hit = (x, y, w, h, b) => x < b.x + b.w + GAP && x + w + GAP > b.x && y < b.y + b.h + GAPY && y + h + GAPY > b.y;
    // ---- the layout: no two bubbles (or a bubble and the prompt dock / an avoid box) ever overlap. Oldest first: a
    // bubble that's already up keeps its place, and a newer one finds the nearest clear spot, stacking away from its
    // speaker first (upward over a head, downward under the feet), then beside, then toward. Each keeps its slot while
    // it's free (hysteresis), and it moves to a new one by an eased offset from its speaker, so nothing jitters; the
    // tail always points at whoever is talking.
    function layout(list, fixed, W, H, dt) {
      const placed = fixed.slice(), shown = [], k = 1 - Math.exp(-dt * 14);
      for (const it of list) {
        const e = it.e, w = Math.min(e._w, W - 2 * M), h = Math.min(e._h, H - 2 * M), ax = e._x, ay = e._y;
        // its natural spot: just above the speaker's head (below the feet when there's no room up there, with a little
        // hysteresis at the line)
        const upY = ay - h - 8, dnY = ay + 14;
        let below = Boolean(e._below);
        if (below ? upY >= M + 8 : upY < M) below = !below;
        e._below = below;
        const nx = clamp(ax - w / 2, M, W - w - M), ny = clamp(below ? dnY : upY, M, H - h - M), away = below ? 1 : -1;
        const inside = (x, y) => x >= M - 0.5 && y >= M - 0.5 && x + w <= W - M + 0.5 && y + h <= H - M + 0.5;
        const blocker = (x, y) => placed.find((b) => hit(x, y, w, h, b));
        const cost = (x, y) => { const dy = y - ny; return Math.abs(x - nx) * 1.5 + Math.abs(dy) * (Math.sign(dy) === away ? 1 : 3); };
        let best = null;
        const consider = (x, y, bonus = 0) => {
          if (!inside(x, y) || blocker(x, y)) return;
          const c = cost(x, y) - bonus;
          if (!best || c < best.c) best = { x, y, c };
        };
        // walk from a spot past whatever's in the way, up (dir -1) or down (+1)
        const slide = (x, y, dir, bonus = 0) => {
          x = clamp(x, M, W - w - M);
          for (let i = 0; i < 10; i++) {
            const b = blocker(x, y);
            if (!b) return consider(x, y, bonus);
            y = dir < 0 ? b.y - h - GAPY - 1 : b.y + b.h + GAPY + 1;
            if (y < M - 0.5 || y + h > H - M + 0.5) return;
          }
        };
        // (its slot from last frame, if it's still clear: a bonus, so it only moves for a clearly better spot)
        if (e._slot) consider(clamp(nx + e._slot.x, M, W - w - M), clamp(ny + e._slot.y, M, H - h - M), 18);
        slide(nx, ny, away); slide(nx, ny, -away);
        // beside whatever covers the natural spot
        for (const b of placed) if (hit(nx, ny, w, h, b)) {
          for (const sx of [b.x - w - GAP - 1, b.x + b.w + GAP + 1]) { slide(sx, ny, away); slide(sx, ny, -away); }
        }
        const tx = best ? best.x : nx, ty = best ? best.y : ny;
        e._slot = { x: tx - nx, y: ty - ny };
        placed.push({ x: tx, y: ty, w, h });
        // eased toward that spot, as an offset from the speaker (so it still follows them without lag)
        const ox = tx - ax, oy = ty - ay;
        if (e._ox == null) { e._ox = ox; e._oy = oy; } else { e._ox += (ox - e._ox) * k; e._oy += (oy - e._oy) * k; if (Math.abs(ox - e._ox) < 0.5) e._ox = ox; if (Math.abs(oy - e._oy) < 0.5) e._oy = oy; }
        let x = Math.round(clamp(ax + e._ox, M, W - w - M)), y = Math.round(clamp(ay + e._oy, M, H - h - M));
        // (on its way, it would cross one already drawn: straight to its spot instead, so two never overlap even mid-glide)
        if (shown.some((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y)) { e._ox = ox; e._oy = oy; x = Math.round(clamp(tx, M, W - w - M)); y = Math.round(clamp(ty, M, H - h - M)); }
        shown.push({ x, y, w, h });
        // writes: only what changed
        const bl = y > ay - h * 0.5;
        if (bl !== e._bl) { e._bl = bl; e.classList.toggle(`${cls}-below`, bl); }
        const tail = Math.round(clamp(ax - x, 10, Math.max(10, w - 10)));
        if (tail !== e._tail) { e._tail = tail; e.style.setProperty("--tail", tail + "px"); }
        const tr = `translate3d(${x}px,${y}px,0)`;
        if (tr !== e._tr) { e._tr = tr; e.style.transform = tr; }
      }
    }
    function sync(bubbles, prompts, arrow) {
      const now = typeof performance !== "undefined" ? performance.now() : Date.now(), dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0.016; lastT = now;
      // ---- writes first: the prompt dock's buttons, the bubbles' words
      const pseen = new Set();
      if (prompts.length && !dockEl) { dockEl = document.createElement("div"); dockEl.className = `${cls}-dock`; dockEl.setAttribute("aria-live", "polite"); ov.appendChild(dockEl); ro?.observe(dockEl); dockDirty = true; }
      prompts.forEach((q, i) => {
        pseen.add(q.id);
        let e = pels.get(q.id);
        if (!e) { e = document.createElement("button"); e.type = "button"; e.className = `${cls}-prompt`; e.addEventListener("pointerdown", (ev) => { ev.preventDefault(); ev.stopPropagation(); e._go?.(); }); pels.set(q.id, e); }
        e._go = q.onClick; const html = `<kbd>${q.key}</kbd> ${q.label}`; if (e.innerHTML !== html) { e.innerHTML = html; dockDirty = true; }
        if (dockEl.children[i] !== e) { dockEl.insertBefore(e, dockEl.children[i] ?? null); dockDirty = true; }
      });
      for (const [id, e] of pels) if (!pseen.has(id)) { e.remove(); pels.delete(id); dockDirty = true; }
      if (dockEl && dockEl.hidden !== !prompts.length) { dockEl.hidden = !prompts.length; dockDirty = true; }
      const seen = new Set(), list = [];
      for (const b of bubbles) {
        seen.add(b.id);
        let e = els.get(b.id);
        if (!e) { e = document.createElement("div"); e.className = `${cls}-bubble`; e._born = born++; ov.appendChild(e); els.set(b.id, e); ro?.observe(e); }
        if (e._text !== b.text) { e.textContent = b.text; e._text = b.text; e._w = 0; }
        const think = Boolean(b.think); if (think !== e._think) { e._think = think; e.classList.toggle(`${cls}-think`, think); }
        list.push({ e, b });
      }
      for (const [id, e] of els) if (!seen.has(id)) { ro?.unobserve(e); e.remove(); els.delete(id); }
      // ---- then the reads (one layout at most, and only when something changed)
      if (size.dirty || !size.w) { size.w = ov.clientWidth; size.h = ov.clientHeight; size.dirty = false; }
      if (dockDirty) { dockDirty = false; dock = dockEl && prompts.length ? { x: dockEl.offsetLeft, y: dockEl.offsetTop, w: dockEl.offsetWidth, h: dockEl.offsetHeight } : null; }
      for (const { e } of list) if (!e._w || !e._h) { e._w = e.offsetWidth; e._h = e.offsetHeight; }
      // ---- where each one is said from (eased a little: the camera steps in whole game pixels, heads bob)
      const W = size.w, H = size.h, sz = { w: W, h: H };
      for (const it of list) {
        const p = toScreen(it.b.x, it.b.y, it.b.z, sz), e = it.e;
        if (e._x == null) { e._x = p.x; e._y = p.y; } else { e._x += (p.x - e._x) * 0.35; e._y += (p.y - e._y) * 0.35; }
      }
      list.sort((a, c) => a.e._born - c.e._born);
      const fixed = [];
      if (dock) fixed.push(dock);
      // (the boxes to keep clear of: the window's own (setAvoid) and the game's (the avoid option: the tip banner))
      for (const ex of [extra?.(), avoid?.()]) for (const r of Array.isArray(ex) ? ex : [ex]) if (r && r.w > 0 && r.h > 0) fixed.push(r);
      if (W && H) layout(list, fixed, W, H, dt);
      if (arrow) {
        if (!arrowEl) { arrowEl = document.createElement("div"); arrowEl.className = `${cls}-arrow`; ov.appendChild(arrowEl); }
        const p = toScreen(arrow.x, arrow.y, arrow.z, sz);
        const cx = W / 2, cy = H / 2, dx = p.x - cx, dy = p.y - cy;
        const inside = p.x > 10 && p.y > 10 && p.x < W - 10 && p.y < H - 10;
        if (inside) { if (!arrowEl.hidden) arrowEl.hidden = true; }
        else {
          const k = Math.min((W / 2 - 26) / Math.abs(dx || 1), (H / 2 - 26) / Math.abs(dy || 1));
          arrowEl.hidden = false; arrowEl.style.left = cx + dx * k + "px"; arrowEl.style.top = cy + dy * k + "px";
          arrowEl.style.setProperty("--a", Math.atan2(dy, dx) + "rad"); const lb = arrow.label ?? ""; if (arrowEl.textContent !== lb) arrowEl.textContent = lb;
        }
      } else if (arrowEl && !arrowEl.hidden) arrowEl.hidden = true;
    }
    // (for tests and tools: where each bubble is right now, in stage pixels)
    const rects = () => [...els.entries()].map(([id, e]) => { const m = /translate3d\((-?[\d.]+)px,(-?[\d.]+)px/.exec(e._tr ?? ""); return { id, text: e._text, x: m ? +m[1] : 0, y: m ? +m[2] : 0, w: e._w, h: e._h, ax: e._x, ay: e._y }; });
    return { sync, rects, dockRect: () => dock, setAvoid: (fn) => { extra = typeof fn === "function" ? fn : null; }, clear() { for (const e of els.values()) { ro?.unobserve(e); e.remove(); } for (const e of pels.values()) e.remove(); els.clear(); pels.clear(); arrowEl?.remove(); arrowEl = null; if (dockEl) ro?.unobserve(dockEl); dockEl?.remove(); dockEl = null; dock = null; } };
  }

  V.Sky = { sun, moon, gameSun, phaseOf, skyColors, ambient, createSky, createClock, createLighting, drawParticle, tickParticles, drawCritter, createUI, HOME, OVERRIDE, smooth, lerp, clamp, hex, mixC, css };
})(typeof window !== "undefined" ? window : globalThis);
