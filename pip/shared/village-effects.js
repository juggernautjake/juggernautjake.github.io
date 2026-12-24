// Pip's Homestead: effects placed in the map editor (tools/map-editor/PLAN.md §9.2, P10.2): smoke, steam, dust motes,
// sparks, drips, fireflies, embers, glow — emitters on any placed piece (its `effects`), free emitters ("editor:effect"
// objects) and emitters in the yard (the building's exterior.effects), played by the game's own particle system
// (game.vil.parts: ticked by village-core with Village.Sky.tickParticles, drawn by both renderers with
// Village.Sky.drawParticle, which this file extends with the effect kinds below). Both styles show the same particles
// (2D: the renderer's scaledPart). The glowing kinds (fireflies, embers, glow) also add tiny lights the way the yard's
// fireflies do (house.lights / vil.lights), so they glow at night.
//
// An emitter (an instance's effects[kind] = true | { … }, every field optional):
//   { on: true, rate: 1 (× the preset's per-second rate), color: "#rrggbb", size: 1, area: { w, h } (world px: spread
//     over the floor around the point; motes, fireflies), at: { x, y, z } (model px from the piece's anchor; turned
//     with it and scaled with it; default: the top of its art), states: ["steaming", …] (only while the piece shows one
//     of them; default: the preset's hot states when the piece has any, else always), when: "always" | "day" | "night" |
//     "dusk" | "rain" | "dry" | "storm", light: true | false (the glowing kinds), sound: "<sfx name>" }
// Bounded (the owner's lag rule): each emitter has its preset's cap of live particles, every effect particle counts
// toward one global cap (MAX 200), and nothing is emitted off-floor, outdoors-while-inside or the other way round.
// Nothing reads pixels: particles are fillRects, the glow is one cached canvas per colour and radius (an LRU of 24).
//   Village.Effects = { PRESETS, KINDS, list(), stats(), install(game, house), emitters(F, floorIndex, house),
//     sim(opts) (the editor's preview: its own particle list), drawFx(ctx, p, sx, sy) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const MAX = 200, LIGHTS = 12;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // the presets: per second, cap of live particles per emitter, life, motion; hot = the states that make it go
  const PRESETS = {
    smoke: { label: "Smoke", rate: 2.5, cap: 12, life: [1.8, 2.6], vz: [7, 11], vx: [-2, 2], size: 1.6, color: "#d4cedb", hot: ["lit", "burning", "roaring", "catching", "kindling", "smoking", "embers", "on"] },
    steam: { label: "Steam", rate: 4, cap: 8, life: [0.9, 1.4], vz: [10, 15], vx: [-1.5, 1.5], color: "#ffffff", hot: ["steaming", "boiling", "hot", "brewing", "whistling"] },
    motes: { label: "Dust motes", rate: 2, cap: 24, life: [4, 6.5], vz: [-0.6, 0.8], vx: [-1.2, 1.2], vy: [-0.6, 0.6], color: "#fff2c8", area: { w: 24, h: 16 }, z: [6, 40] },
    sparks: { label: "Sparks", rate: 5, cap: 20, life: [0.4, 0.9], vz: [18, 40], vx: [-9, 9], grav: 60, color: "#ffd070", hot: ["lit", "roaring", "burning", "on"] },
    drips: { label: "Drips", rate: 0.8, cap: 6, life: [0.8, 1.2], vz: [0, 0], vx: [0, 0], grav: 160, color: "#8fd0ff" },
    fireflies: { label: "Fireflies", rate: 1.2, cap: 14, life: [4, 7], vz: [-2, 2], vx: [-5, 5], vy: [-3, 3], color: "#d8ff70", area: { w: 80, h: 40 }, z: [3, 22], light: { r: 7, k: 0.45, color: [1.1, 1.25, 0.6] }, when: "night" },
    embers: { label: "Embers", rate: 3, cap: 16, life: [1, 1.8], vz: [9, 18], vx: [-3, 3], color: "#ff9a40", light: { r: 6, k: 0.3, color: [1.4, 0.8, 0.4] }, hot: ["lit", "roaring", "burning", "embers", "catching"] },
    glow: { label: "Glow", rate: 0, cap: 1, life: [0, 0], color: "#ffcf7a", light: { r: 20, k: 0.5, color: [1.3, 0.9, 0.55] }, size: 6 },
  };
  const KINDS = Object.keys(PRESETS);
  const ALIAS = { wickSmoke: "smoke", fire: null, tick: null, chime: null, whistle: null, dust: "motes", motes: "motes", drip: "drips", spark: "sparks", ember: "embers", firefly: "fireflies" };
  const kindOf = (k) => (PRESETS[k] ? k : ALIAS[k] ?? null);
  const DIAG = { SE: Math.PI / 4, SW: -Math.PI / 4, NE: Math.PI * 3 / 4, NW: -Math.PI * 3 / 4 };
  // a model point (x across, y toward the front, z up) → world offset for a rotation (as shared/village-building-run.js)
  function turn(rot, x, y) {
    if (rot === "E") return [y, -x]; if (rot === "W") return [-y, x]; if (rot === "N") return [-x, -y];
    if (DIAG[rot] != null) { const a = DIAG[rot], c = Math.cos(a), s = Math.sin(a); return [x * c + y * s, -x * s + y * c]; }
    return [x, y];
  }
  const hexRGB = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h ?? "")); return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null; };
  const shade = (h, f) => { const c = hexRGB(h); return c ? "rgb(" + c.map((v) => Math.round(clamp(v * f, 0, 255))).join(",") + ")" : h; };

  // ---- one emitter's settings, the preset under the instance's (or yard) overrides
  function settings(kind, raw, meta) {
    const P = PRESETS[kind], o = raw && typeof raw === "object" ? raw : {};
    if (o.on === false || raw === false) return null;
    const metaFx = meta?.effects?.[kind] ?? meta?.fx?.[kind] ?? null;   // (an asset may say where its spout or pipe is)
    const sts = meta?.states ?? [];
    const states = Array.isArray(o.states) && o.states.length ? o.states : P.hot && sts.some((s) => P.hot.includes(s)) ? sts.filter((s) => P.hot.includes(s)) : null;
    return { kind, P, rate: P.rate * (o.rate ?? 1), color: o.color ?? P.color, size: o.size ?? 1, area: o.area ?? P.area ?? null, at: o.at ?? metaFx?.at ?? null, states, when: o.when ?? P.when ?? "always", light: o.light ?? Boolean(P.light), sound: o.sound ?? null };
  }
  // the emitters of a compiled floor (F.items with effects; free emitters are items too): [{ id, kind, f, it, S }]
  function emitters(F, f) {
    const out = [];
    for (const it of F?.items ?? []) {
      if (!it.effects) continue;
      const meta = V.Interior?.sprites?.["3d"]?.[it.n]?.meta ?? null;
      for (const [k, raw] of Object.entries(it.effects)) { const kind = kindOf(k); if (!kind) continue; const S = settings(kind, raw, meta); if (S) out.push({ id: f + "/" + it.id + "/" + kind, kind, f, it, S, acc: Math.random(), live: [] }); }
    }
    return out;
  }
  // where an emitter is right now (world px on its floor, before the floor's origin): the piece's anchor, on its host, turned
  function where(e, F, ix) {
    const it = e.it, sc = it._sc ?? 1;
    let x = it.x ?? 0, y = it.y ?? 0, z = it.z ?? 0;
    if (it.on) { const h = ix.get(it.on.id); if (h) { x = (h.x ?? 0) + it.on.dx; y = (h.y ?? 0) + it.on.dy; z = (h.z ?? 0) + (it.on.dz ?? 16); } }
    const at = e.S.at;
    if (!at) {
      // (no point given: the top of its art, over the middle of its footprint — the sprite is already turned and scaled)
      if (!e.wo) { const s = it.n && it.n !== "editor:effect" ? V.Interior?.get?.("3d", it.vn ?? it.n, typeof it.st === "string" ? it.st : undefined, it.rot) : null; const dep = s?.solid ? -(s.solid.y0 ?? 0) : 0; e.wo = { x: 0, y: -dep / 2, z: s ? Math.max(2, s.ay - dep / 2 - 2) : 0 }; }
      return { x: x + e.wo.x, y: y + e.wo.y, z: z + e.wo.z };
    }
    const [dx, dy] = turn(it.rot ?? "S", (at.x ?? 0) * sc, (at.y ?? 0) * sc);
    return { x: x + dx, y: y + dy, z: z + (at.z ?? 0) * sc };
  }
  // is it going: the piece's state, the time of day, the weather
  function going(e, st, env) {
    const S = e.S;
    if (S.states && !(st != null && S.states.includes(st))) return false;
    switch (S.when) {
      case "day": return !env.night;
      case "night": return env.night;
      case "dusk": return env.dusk;
      case "rain": return env.rain > 0.3;
      case "dry": return env.rain < 0.2;
      case "storm": return env.storm;
    }
    return true;
  }
  // one particle of a kind at p (world, the floor's origin added), size and colour from the emitter
  function particle(e, p) {
    const S = e.S, P = S.P, A = S.area;
    const ax = A ? rnd(-A.w / 2, A.w / 2) : rnd(-0.6, 0.6), ay = A ? rnd(-A.h / 2, A.h / 2) : 0, az = P.z ? rnd(P.z[0], P.z[1]) : 0;
    return { type: "fx", fx: e.kind, x: p.x + ax, y: p.y + ay, z: p.z + az, vx: rnd(...(P.vx ?? [0, 0])), vy: rnd(...(P.vy ?? [0, 0])), vz: rnd(...(P.vz ?? [0, 0])), grav: P.grav, t: 0, life: rnd(...P.life), s: Math.random() * 6, c: S.color, sz: S.size, ph: Math.random() * 6.3, sp: rnd(2, 4) };
  }

  // ---- drawing the effect particles (Village.Sky.drawParticle hands every p.type "fx" here)
  const GLOW = new Map();   // colour|radius → a soft glow canvas (bounded: 24)
  function glowCv(col, r) {
    const key = col + "|" + r; let c = GLOW.get(key); if (c) return c;
    c = root.document.createElement("canvas"); c.width = c.height = r * 2 + 2; const g = c.getContext("2d"), rgb = hexRGB(col) ?? [255, 210, 130];
    // (pixel rings, not a smooth gradient: the game's look)
    for (let i = r; i > 0; i -= Math.max(1, Math.round(r / 4))) { g.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${(0.09 + 0.16 * (1 - i / r)).toFixed(3)})`; g.beginPath(); g.arc(r + 1, r + 1, i, 0, Math.PI * 2); g.fill(); }
    GLOW.set(key, c); if (GLOW.size > 24) GLOW.delete(GLOW.keys().next().value);
    return c;
  }
  function drawFx(ctx, p, sx, sy) {
    const k = 1 - p.t / p.life, X = sx(p.x), Y = sy(p.y) - Math.round(p.z), px = p.px ?? 1, sz = (p.sz ?? 1) * px;
    const R = (v) => Math.round(v), dot = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(R(x), R(y), Math.max(1, R(w)), Math.max(1, R(h))); };
    ctx.globalAlpha = 1;
    switch (p.fx) {
      case "smoke": { const r = Math.max(1, R(((PRESETS.smoke.size) + (1 - k) * 3) * sz)); ctx.globalAlpha = clamp(k * 0.55, 0, 1); dot(X - r, Y - r + 1, r * 2, r * 2 - 1, p.c); dot(X - r + 1, Y - r, r * 2 - 2, r * 2 + 1, p.c); break; }
      case "steam": { ctx.globalAlpha = clamp(k * 0.7, 0, 1); const w = R(Math.sin(p.t * 5 + p.s) * 1.5 * px); dot(X + w, Y, 1, 2 * sz, p.c); dot(X + w + (w > 0 ? -1 : 1), Y + 2 * sz, 1, 2 * sz, shade(p.c, 0.94)); break; }
      case "motes": { const tw = 0.45 + 0.55 * Math.max(0, Math.sin(p.t * p.sp + p.ph)); ctx.globalAlpha = clamp(Math.min(k * 3, (1 - k) * 4, 1) * tw * 0.85, 0, 1); dot(X, Y, sz, sz, p.c); break; }
      case "sparks": { ctx.globalAlpha = clamp(k, 0, 1); dot(X, Y, sz, sz, k > 0.5 ? p.c : shade(p.c, 0.8)); break; }
      case "drips": { dot(X, Y, sz, 2 * sz, p.c); dot(X, Y - 1, sz, 1, "#ffffff"); break; }
      case "fireflies": { const on = Math.max(0, Math.sin(p.t * p.sp + p.ph)); ctx.globalAlpha = clamp(Math.min(k * 3, (1 - k) * 4, 1) * (0.25 + 0.75 * on), 0, 1); dot(X, Y, sz, sz, p.c); if (on > 0.6) { ctx.globalAlpha *= 0.5; dot(X - 1, Y, 3 * sz, sz, p.c); dot(X, Y - 1, sz, 3 * sz, p.c); } break; }
      case "embers": { ctx.globalAlpha = clamp(k * 1.2, 0, 1); const w = R(Math.sin(p.t * 4 + p.s) * px); dot(X + w, Y, sz, sz, k > 0.4 ? p.c : shade(p.c, 0.7)); break; }
      case "glow": { const r = Math.max(2, R((p.sz ?? 6) * px * 2)), c = glowCv(p.c, r), pulse = 0.75 + 0.25 * Math.sin(p.ph + (p.at ?? 0) * 2.2); ctx.globalAlpha = clamp(pulse, 0, 1); ctx.drawImage(c, R(X - r - 1), R(Y - r - 1)); break; }
    }
    ctx.globalAlpha = 1;
  }
  // (Village.Sky.drawParticle: the effect kinds join the game's own; everything else is drawn exactly as before)
  if (V.Sky?.drawParticle && !V.Sky.drawParticle._fx) {
    const d0 = V.Sky.drawParticle;
    V.Sky.drawParticle = Object.assign(function (ctx, p, sx, sy) { if (p.type === "fx") return drawFx(ctx, p, sx, sy); return d0(ctx, p, sx, sy); }, { _fx: true });
  }

  // ---- a running set of emitters: shared by the game (particles into vil.parts) and the editor's preview (its own list)
  function sim(opts = {}) {
    const S = { list: [], parts: opts.parts ?? [], mine: [], lights: [], glows: new Map() };
    S.set = (list) => { S.list = list; S.glows.clear(); };
    S.step = (dt, env, F, ix, o, stateOf, active = true) => {
      // (the effect particles still alive: the global cap counts them; finished ones fall out of the list)
      let n = 0; for (let i = 0; i < S.mine.length; i++) { const p = S.mine[i]; if (p.t < p.life) S.mine[n++] = p; } S.mine.length = n;
      if (opts.own) { for (const p of S.parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.grav) { p.vz -= p.grav * dt; if (p.z < 0) { p.z = 0; p.vz = 0; p.t = p.life; } } } for (let i = S.parts.length - 1; i >= 0; i--) if (S.parts[i].t >= S.parts[i].life) S.parts.splice(i, 1); }
      S.lights.length = 0;
      if (!active) return;
      for (const e of S.list) {
        let live = 0; for (const p of e.live) if (p.t < p.life) live++;
        if (e.live.length > e.S.P.cap * 2) e.live = e.live.filter((p) => p.t < p.life);
        const st = stateOf ? stateOf(e.it) : null;
        if (!going(e, st, env)) continue;
        const p0 = where(e, F, ix), at = { x: o.x + p0.x, y: o.y + p0.y, z: p0.z };
        if (e.kind === "glow") {
          // (one glow particle that lives a frame: no list to grow)
          const g = { type: "fx", fx: "glow", x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, t: 0, life: Math.max(0.05, dt * 1.5), c: e.S.color, sz: 6 * e.S.size, ph: e.acc * 6, at: env.t };
          S.parts.push(g); S.mine.push(g);
        } else {
          e.acc += dt * e.S.rate;
          while (e.acc >= 1) { e.acc -= 1; if (live >= e.S.P.cap || S.mine.length >= MAX) { e.acc = 0; break; } const p = particle(e, at); S.parts.push(p); S.mine.push(p); e.live.push(p); live++; }
        }
        if (e.S.light && e.S.P.light && S.lights.length < LIGHTS) {
          const L = e.S.P.light;
          if (e.kind === "glow") S.lights.push({ x: at.x, y: at.y, z: at.z, r: L.r * e.S.size, k: L.k * (0.85 + 0.15 * Math.sin(env.t * 2.2 + e.acc * 6)), squash: 0.8, color: L.color });
          else for (const p of e.live) { if (p.t >= p.life || S.lights.length >= LIGHTS) continue; const on = e.kind === "fireflies" ? Math.max(0, Math.sin(p.t * p.sp + p.ph)) : 1 - p.t / p.life; if (on > 0.2) S.lights.push({ x: p.x, y: p.y, z: p.z, r: L.r, k: L.k * on, squash: 1, color: L.color, steps: 3 }); }
        }
        if (e.S.sound && opts.sfx && Math.random() < dt * 0.15) opts.sfx(e.S.sound, at);
      }
    };
    return S;
  }

  // ---- the game: the floor Pip's on (indoors) or the yard (outdoors), stepped with the house
  const G = { game: null, house: null, sim: null, floor: null, yard: null, list: [] };
  function env(game) {
    const st = game.vil?.clock?.st ?? {}, wx = game.vil?.weather?.st ?? {}, el = st.el ?? 30, dark = st.dark ?? (el < -4 ? 0.8 : 0);
    return { t: game.t ?? 0, night: dark > 0.4 || el < -4, dusk: el < 8 && el > -8, rain: wx.rain ?? 0, storm: (wx.rain ?? 0) > 0.6 || game.vil?.flags?.scene === "storm" };
  }
  // the yard's emitters: the building's exterior.effects ([{ id, kind, x, y, z, rel: "door" | "world", area, … }])
  function yardEmitters(game) {
    const doc = V.BuildingRun?.doc, L = game.vil?.L, out = [];
    for (const q of doc?.exterior?.effects ?? []) {
      const kind = kindOf(q.kind); if (!kind || q.on === false) continue;
      const s = L?.s ?? 1, base = q.rel === "world" || !L?.doorPt ? { x: 0, y: 0 } : L.doorPt;
      const S = settings(kind, Object.assign({}, q, q.area ? { area: { w: q.area.w * s, h: q.area.h * s } } : {}), null); if (!S) continue;
      out.push({ id: "yard/" + (q.id ?? kind), kind, f: "yard", it: { id: q.id ?? kind, x: base.x + (q.x ?? 0) * s, y: base.y + (q.y ?? 0) * s, z: (q.z ?? 0) * s, n: "editor:effect" }, S, acc: Math.random(), live: [] });
    }
    return out;
  }
  function install(game, house) {
    G.game = game; G.house = house; G.floor = null;
    G.sim = sim({ parts: game.vil.parts, sfx: (n, at) => { const pc = game.pc; if (Math.hypot(pc.x - at.x, pc.y - at.y) < 120) game.audio?.sfx?.(n, { x: at.x, y: at.y, k: 0.2 }); } });
    G.yard = yardEmitters(game);
    // (stepped with the house, every frame, in or out: house.tick is called by game.js whether Pip's inside or not)
    const tick0 = house.tick;
    house.tick = (dt) => { tick0(dt); try { step(dt); } catch (e) { if (!G.warned) { G.warned = true; console.warn("effects:", e); } } };
    // (the glowing kinds: tiny lights, as the yard's fireflies)
    const lights0 = house.lights;
    house.lights = (f = house.floor) => { const out = lights0(f); if (G.sim?.lights.length && house.inside && f === house.floor && G.floor === f) out.push(...G.sim.lights); return out; };
    const vl0 = game.vil.lights;
    if (vl0 && !vl0._fx) game.vil.lights = Object.assign(() => { const out = vl0(); if (G.sim?.lights.length && !house.inside && G.floor === "yard") out.push(...G.sim.lights); return out; }, { _fx: true });
    return G;
  }
  function step(dt) {
    const game = G.game, house = G.house; if (!game || !house) return;
    const inside = Boolean(house.inside), f = inside ? house.floor : "yard";
    if (G.floor !== f) {
      G.floor = f;
      G.list = inside ? emitters(house.FLOORS[f], f) : G.yard;
      G.sim.set(G.list); G.ix = inside ? new Map((house.FLOORS[f]?.items ?? []).map((q) => [q.id, q])) : new Map();
    }
    if (!G.list.length) { G.sim.lights.length = 0; return; }
    const c = inside ? house.ctx() : null, o = inside ? house.origin(f) : { x: 0, y: 0 };
    const stateOf = (it) => { if (!inside) return null; if (it.lamp) return V.BuildingRun?.lampState?.(it, house, game) ?? (house.lampOn(it.lamp) ? "lit" : "out"); if (it._fire && house.fire?.art) { const s = house.fire.art(it.id); if (s) return s; } return typeof it.st === "function" ? it.st(c) : it.st ?? null; };
    G.sim.step(dt, env(game), house.FLOORS[f], G.ix, o, stateOf, !game.paused);
  }
  // (installed with the building's runtime: Village.BuildingRun.install is wrapped, so village-house.js needs no new hook)
  const BR = V.BuildingRun;
  if (BR?.install && !BR.install._fx) { const i0 = BR.install; BR.install = Object.assign(function (game, house) { const r = i0.call(this, game, house); try { install(game, house); } catch (e) { console.warn("effects: not running", e); } return r; }, { _fx: true }); }

  V.Effects = { PRESETS, KINDS, kindOf, settings, emitters, where, going, sim, drawFx, install, turn,
    list: () => (G.list ?? []).map((e) => ({ id: e.id, kind: e.kind, live: e.live.filter((p) => p.t < p.life).length })),
    stats: () => ({ floor: G.floor, emitters: G.list?.length ?? 0, live: G.sim?.mine.length ?? 0, lights: G.sim?.lights.length ?? 0, glowCache: GLOW.size, max: MAX, yard: G.yard?.length ?? 0 }) };
})(typeof window !== "undefined" ? window : globalThis);
