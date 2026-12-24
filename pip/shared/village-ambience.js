// Pip's Homestead: AMBIENCE ZONES (creator PLAN §38.6, phase C73.2). Where Pip is on the Yard map picks what the farm
// sounds like: the meadow (the open yard, everywhere outdoors), by the water (the map's ponds and creeks, C65.2), the
// road (the country road along the far edge), indoors (inside the farmhouse). Each zone (the soundscape's
// ambience.zones, "pip-soundscape") has beds (credited CC0 loops from sounds/library, by the time of day, the season and
// the weather) and one-shots (now and then: a frog, cowbells, a carriage going by). Its weight comes from Pip's distance
// to its place on the map (full inside, fading to nothing over its reach), so the beds crossfade as he walks. The beds
// play into village-audio.js's bed buses (outdoor zones through the outdoor bed: quiet and dull from inside, by the
// hearing model; indoors straight to the beds), their levels glided with Village.Audio.ramp, which schedules only when
// a level changes (never every frame); the one-shots go through the mixer (audio.oneShot: the detail tier's cap, at most
// 7 at once). A look round four times a second; its own random numbers (never the game's Math.random).
//   Village.Ambience = { weights(L, x, y, inside, zones) → { <zone id>: 0–1 } (pure; the Yard room shows it too),
//     waterDist(land, x, y) → px to the nearest water (scale 1; Infinity with none), roadDist(L, y), install(game) → Z }
//   Z = { tick(phase, dt), state() → { w, beds, next }, log }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const BASE = (() => { try { const src = root.document?.currentScript?.src; return src ? new URL("../sounds/", src).href : "sounds/"; } catch { return "sounds/"; } })();
  const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-6, e1 - e0))); return t * t * (3 - 2 * t); };
  // ---- where the water is: the distance (scale-1 px) to the nearest pond (0 inside it) or creek (its width taken off)
  const WCACHE = new Map();
  function waterShapes(land) {
    const key = land?.key ?? JSON.stringify(land?.water ?? []); if (WCACHE.has(key)) return WCACHE.get(key);
    const sm = V.Water?.smooth ?? ((b) => (b.points ?? []).map((p) => [p.x, p.y]));
    const out = (land?.water ?? []).map((b) => ({ kind: b.kind === "creek" ? "creek" : "pond", w: Number.isFinite(b.width) ? b.width : 18, P: sm(b) })).filter((q) => q.P.length >= (q.kind === "creek" ? 2 : 3));
    if (WCACHE.size > 8) WCACHE.clear(); WCACHE.set(key, out); return out;
  }
  const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)); return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t); };
  function waterDist(land, x, y) {
    let best = Infinity;
    for (const q of waterShapes(land)) {
      const P = q.P, n = P.length; let d = Infinity, inside = false;
      for (let i = 0; i < (q.kind === "creek" ? n - 1 : n); i++) { const a = P[i], b = P[(i + 1) % n]; d = Math.min(d, segD(x, y, a, b)); if (q.kind === "pond" && ((a[1] > y) !== (b[1] > y)) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] || 1e-9) + a[0]) inside = !inside; }
      best = Math.min(best, inside ? 0 : q.kind === "creek" ? Math.max(0, d - q.w / 2) : d);
    }
    return best;
  }
  const roadDist = (L, y) => { const R = L?.road; if (!R) return Infinity; return Math.max(0, R.y0 - y, y - R.y1); };
  // each zone's weight at (x, y) (L's own scale): water and road fade over their reach; the meadow is the open yard (a
  // little quieter where the water or the road is loud); indoors only inside (and then the outdoor zones as heard from
  // the door: the hearing model muffles them)
  function weights(L, x, y, inside, zones) {
    const s = L?.s ?? 1, out = {};
    let loud = 0;
    for (const z of zones ?? []) {
      if (z.from === "water") { const d = waterDist(L?.land, x / s, y / s); out[z.id] = d === Infinity ? 0 : 1 - smooth(0, Math.max(1, z.reach ?? 140), d); }
      else if (z.from === "road") { const d = roadDist(L, y) / s; out[z.id] = d === Infinity ? 0 : 1 - smooth(0, Math.max(1, z.reach ?? 110), d); }
      if (out[z.id] != null) loud = Math.max(loud, out[z.id]);
    }
    for (const z of zones ?? []) { if (z.from === "outdoors") out[z.id] = 1 - 0.5 * loud; else if (z.from === "indoors") out[z.id] = inside ? 1 : 0; }
    for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 1000) / 1000;
    return out;
  }
  const fitsNow = (o, n) => (!o.phases?.length || o.phases.includes(n.phase)) && (!o.seasons?.length || o.seasons.includes(n.season)) && (!o.weather?.length || o.weather.includes(n.weather));

  function install(game) {
    const audio = game?.audio, vil = game?.vil; if (!audio?.buses || !vil) return null;
    const doc = () => V.Music?.data?.() ?? V.SoundscapeData ?? null;
    const log = [], note = (m) => { log.push({ t: Math.round((vil.t ?? 0) * 10) / 10, m }); if (log.length > 40) log.shift(); };
    let seed = 0x2545f491; const rnd = (a, b) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return a + ((seed >>> 0) / 4294967296) * (b - a); };
    const FILES = new Map(), BEDS = new Map(), NEXT = new Map();
    const Z = { log, w: {}, look: 0, stats: { looks: 0, schedules: 0, oneshots: 0 } };
    // a library file's buffer (fetched and decoded once; null until it's ready)
    function buffer(ctx, file) {
      const f = FILES.get(file); if (f?.buf) return f.buf; if (f) return null;
      FILES.set(file, { loading: true });
      try { root.fetch(BASE + file).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((ab) => ctx.decodeAudioData(ab)).then((buf) => FILES.set(file, { buf })).catch(() => { FILES.set(file, { failed: true }); note(`couldn't load ${file}`); }); } catch { FILES.set(file, { failed: true }); }
      return null;
    }
    // a bed: its loop starts the first time it's wanted, then stays (silent when not), its gain glided only on change
    function bed(B, key, file, to, level, fade) {
      let b = BEDS.get(key);
      if (!b) { if (level <= 0.001) return; const buf = buffer(B.ctx, file); if (!buf) return;
        const src = B.ctx.createBufferSource(), g = B.ctx.createGain(); src.buffer = buf; src.loop = true; g.gain.value = 0.0001; src.connect(g); g.connect(to); src.start(0, rnd(0, Math.max(0, buf.duration - 0.1))); b = { src, g, level: 0 }; BEDS.set(key, b); note(`a bed starts: ${file}`); }
      const v = Math.max(0.0001, level);
      if (Math.abs(v - b.level) > 0.002) { V.Audio.ramp(b.g.gain, v, Math.max(0.05, fade / 3), B.ctx); b.level = v; Z.stats.schedules++; }
    }
    function look(phase) {
      const D = doc(), zones = D?.ambience?.zones ?? []; if (!zones.length) return;
      const B = audio.buses(); if (!B) return;
      const pc = game.pc, L = vil.L, inside = Boolean(pc?.inside), Dr = L.door ?? null;
      // (inside: the outdoor zones as heard from the front door)
      const x = inside ? (Dr?.x ?? L.house?.x0 ?? 0) : pc.x, y = inside ? (L.house?.front ?? pc.y) + 4 : pc.y;
      const w = weights(L, x, y, inside, zones); Z.w = w;
      const n = { phase, season: V.Seasons?.season ?? V.Calendar?.seasonNow?.() ?? null, weather: vil.weather?.st?.kind ?? "clear" }, fade = D.ambience.fade ?? 1.5;
      const now = B.ctx.currentTime;
      zones.forEach((z) => {
        const zw = w[z.id] ?? 0, to = z.from === "indoors" ? B.amb : B.out;
        (z.beds ?? []).forEach((b, i) => bed(B, `${z.id}:${i}`, b.file, to, fitsNow(b, n) ? zw * b.level : 0, fade));
        (z.oneshots ?? []).forEach((o, i) => {
          const key = `${z.id}:${i}`; if (!NEXT.has(key)) NEXT.set(key, now + rnd(o.every[0] * 0.5, o.every[1]));
          if (now < NEXT.get(key)) return;
          NEXT.set(key, now + rnd(o.every[0], o.every[1]));
          if (zw < 0.15 || !fitsNow(o, n) || game.cutscene?.playing || audio.focused) return;
          const buf = buffer(B.ctx, o.file); if (!buf) return;
          const played = audio.oneShot(`amb.${key}`, (c, bus, kk) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = rnd(0.96, 1.04); g.gain.value = Math.min(1, kk * o.k * zw); s.connect(g); g.connect(bus); s.start(); setTimeout(() => { try { g.disconnect(); } catch { /* */ } }, (buf.duration + 1) * 1000); return { dur: buf.duration, stop: () => { try { s.stop(); } catch { /* */ } } }; }, { tier: "detail", out: z.from !== "indoors" });
          if (played) { Z.stats.oneshots++; note(`${z.label ?? z.id}: ${o.file.replace(/^library\//, "")}`); }
        });
      });
    }
    Z.tick = (phase, dt) => { Z.look -= dt; if (Z.look > 0) return; Z.look = 0.25; Z.stats.looks++; look(phase); };
    Z.state = () => ({ w: { ...Z.w }, beds: [...BEDS.entries()].map(([k, b]) => ({ key: k, level: +b.level.toFixed(4) })), stats: { ...Z.stats } });
    audio.setSoundscape({ zones: Z });
    return Z;
  }

  V.Ambience = { weights, waterDist, roadDist, install };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Ambience;
})(typeof window !== "undefined" ? window : globalThis);
