// LIGHTING EFFECTS (2026-10-06, the owner: "… and lighting effects …"): placeable EFFECT assets, each with light-source meta
// per state (PLAN §8.1, read by shared/village-building-run.js: meta.light, light.state, rule) and states / animation frames,
// on the objects kit (art3d/lib-objkit3d.js; 8 rotations where it has a way, free scale, recolour by region, both styles).
// The pictures are dithered billboards (a 4 × 4 Bayer screen of light pixels: what's under them shows through), unlit and
// unoutlined, so they read as light, not as things:
//   a GLOW POOL on the floor (warm / moonlight / magic presets; on ×4 breathing / off), a LIGHT SHAFT through a window (it
//   slants from the window's sill height down to a patch on the floor, turned with the piece: morning / noon / evening /
//   moonlight / off; params.w the window's width), a CANDLE-GLOW HALO (lit ×4 / out), FIREFLIES (a cloud of them blinking,
//   ×6 / gone), a MAGIC GLOW ORB (floating, bobbing ×4, ringed; off), EMBERS drifting up (×6 / out), a LANTERN'S SWAYING GLOW
//   (its pool swinging ×4 / still / off), a SUNBEAM WITH DUST MOTES (the motes glinting ×6 / off), a HEARTH GLOW on the
//   floor before a fire (flickering ×4 / banked / out). Story magic is allowed its own colours (the orb, the magic pool).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit, I = V.Interior;
  if (!O) { console.warn("lib-glowfx3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, round, min, max, PI, hypot, sqrt } = Math, L = "glowfx", TAU = PI * 2, H = O.hash;
  const num = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };
  const add = (o) => { for (const [k, r] of Object.entries(o)) { if (!K.PAL[k]) K.PAL[k] = r; if (!V.FurnHome.PAL3[k]) V.FurnHome.PAL3[k] = r; } };
  add({ fxWarm: ["#fff6d0", "#ffe6a0", "#ffd070", "#f0a848"], fxMoon: ["#f0f6ff", "#cfe0ff", "#a8c4f4", "#7a98d0"], fxMagic: ["#fbeaff", "#e8c8ff", "#c8a0f8", "#9a70e0"], fxEmber: ["#fff0b0", "#ffc860", "#ff8a3a", "#d0502a"], fxFly: ["#fbffd0", "#e8ff8a", "#b8f050", "#80c03a"], fxDust: ["#ffffff", "#fff8e0", "#f4e8c0", "#d8c8a0"] });
  let THREE = true;   // (the 2D style dithers on its own coarser grid, so its shrink keeps the screen of light pixels)
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Lights/Effects", mount: "floor", solid: false, layer: "floor-decal", fx: true }, meta), (S, st, C, P) => { THREE = !C.look || C.look.three !== false; return build(S, st, C, P); });
  const REG = { fxWarm: "glow", fxMoon: "glow", fxMagic: "glow", fxEmber: "glow", fxFly: "glow", fxDust: "glow2" };
  // (the ramp the look has for a glow region now: a recolour swaps it)
  const R = (C, k) => K.rampOf(C, k);
  // a picture made of model-space points (x, y, z) with a weight: splatted into the screen from a chosen anchor (the point
  // lowest on the screen, so every pixel sits at or above the billboard's foot), drawn as one billboard; colour(w, u, v) →
  // a colour or null (dither)
  function splat(S, C, pts, colour, o = {}) {
    if (!pts.length) return;
    const T = I.turn ? I.turn(C.rot || "S") : { f: (x, y) => [x, y] };
    let A = pts[0], best = -1e9; for (const p of pts) { const w = T.f(p[0], p[1]); const sy = w[1] - p[2]; if (sy > best) { best = sy; A = p; } }
    const map = new Map(); let umax = 1, vmax = 1;
    for (const p of pts) { const w = T.f(p[0] - A[0], p[1] - A[1]), u = round(w[0]), v = round(-(w[1] - (p[2] - A[2]))); if (v < 0) continue; const k = u + "," + v; map.set(k, (map.get(k) || 0) + (p[3] ?? 1)); umax = max(umax, abs(u)); vmax = max(vmax, v); }
    S.bill(A[0], A[1], A[2], umax * 2 + 3, vmax + 2, (u, v) => { const w = map.get(u + "," + v); return w ? colour(w, u, v) : null; }, { glow: true, bias: o.bias ?? -40, over: o.over, d: 0.85 });
    // (null billboards at the far corners, so the picture's box holds the whole splat)
    for (const p of [pts.reduce((a, b) => (b[0] < a[0] ? b : a)), pts.reduce((a, b) => (b[0] > a[0] ? b : a)), pts.reduce((a, b) => (b[1] < a[1] ? b : a))]) S.bill(p[0], p[1], p[2], 1, 1, () => null, {});
  }
  const ellipsePts = (cx, cy, rx, ry, step = 0.5, z = 0) => { const out = []; for (let x = -rx; x <= rx; x += step) for (let y = -ry; y <= ry; y += step) { const e = (x / rx) ** 2 + (y / ry) ** 2; if (e <= 1) out.push([cx + x, cy + y, z, 1 - e]); } return out; };
  // density (0–1) → a lit pixel of the ramp or null (the Bayer dither); hot near the middle
  const glowCol = (Rm, k, u, v, boost = 1) => { const d = min(1, k * boost); if (!(THREE ? O.dither(u, v, 0.08 + 0.5 * d ** 1.3) : O.dither(floor(u * 0.6 + 100), floor(v * 0.6 + 100), 0.08 + 0.5 * d ** 1.3))) return null; return d > 0.8 ? Rm[0] : d > 0.5 ? Rm[1] : d > 0.22 ? Rm[2] : Rm[3]; };
  const glowLight = (o) => K.light(Object.assign({ at: { x: 0, y: -10, z: 2 }, flame: null, reach: 44, intensity: 0.6, rule: "manual", color: [1.2, 1.0, 0.7], squash: 0.6, halo: null, flicker: { amount: 0.1, speed: 0.6, jitter: 0.2 } }, o));
  const PRESET = { "warm lamplight": { glow: "#ffe6a0" }, "moonlight": { glow: "#cfe0ff" }, "magic violet": { glow: "#e8c8ff" }, "witch green": { glow: "#b8f050" } };

  // ================================================================================================= THE EFFECTS
  const BREATH = ["on", "on1", "on2", "on3", "off"];
  def("fx_glow_pool", { label: "Glow pool (light on the floor)", w: 30, d: 20, h: 1, states: BREATH, anim: { on: { frames: ["on", "on1", "on2", "on3"], fps: 2 } }, light: glowLight({ at: { x: 0, y: -10, z: 4 }, reach: 40, state: { off: { emits: false, intensity: 0 } } }),
    tags: ["glow", "light pool", "lamplight", "floor", "effect", "lighting"], regionMap: REG, palettes: PRESET, params: { w: { def: 30, min: 10, max: 80, step: 2 }, d: { def: 20, min: 8, max: 60, step: 2 } } }, (S, st, C, P) => {
    if (st === "off") return;
    const f = num(st), k = [1, 1.08, 1.14, 1.08][f & 3], Rm = R(C, "fxWarm");
    splat(S, C, ellipsePts(0, -P.d / 2, P.w / 2, P.d / 2), (w, u, v) => glowCol(Rm, w, u, v, k));
  });
  const SHAFT = { morning: { tilt: 0.55, side: -0.5, k: 0.9, ramp: "fxWarm" }, noon: { tilt: 0.25, side: 0, k: 1, ramp: "fxDust" }, evening: { tilt: 0.85, side: 0.6, k: 0.75, ramp: "fxEmber" }, moonlight: { tilt: 0.6, side: 0.3, k: 0.6, ramp: "fxMoon" } };
  def("fx_light_shaft", { label: "Light shaft through a window", w: 24, d: 30, h: 30, states: ["morning", "noon", "evening", "moonlight", "off"], params: { w: { def: 16, min: 8, max: 40, step: 2 } },
    light: glowLight({ at: { x: 0, y: -14, z: 1 }, reach: 36, intensity: 0.5, rule: "always", color: [1.25, 1.12, 0.85], state: { evening: { color: [1.35, 0.95, 0.6] }, moonlight: { color: [0.7, 0.85, 1.3], intensity: 0.35 }, off: { emits: false, intensity: 0 } } }),
    tags: ["light shaft", "sunbeam", "window", "god rays", "moonlight", "effect", "lighting"], regionMap: REG, palettes: PRESET }, (S, st, C, P) => {
    if (st === "off") return;
    const s = SHAFT[st], Rm = R(C, s.ramp), W = P.w, zt = 30, zb = 18, pts = [];
    // (the window in the back of the footprint, the light falling forward and down; the floor patch is brighter)
    for (let x = -W / 2; x <= W / 2; x += 0.6) for (let z = zb; z <= zt; z += 0.6) for (let t = 0; t <= z; t += 0.9) {
      const px = x + s.side * t, py = -30 + 1 + t / max(0.2, s.tilt) * 0.55, pz = z - t; if (py > -0.5) continue;
      pts.push([px, py, pz, pz < 0.8 ? 0.55 : 0.07]);
    }
    splat(S, C, pts, (w, u, v) => glowCol(Rm, min(1, w * 0.45), u, v, s.k));
  });
  const LIT = ["lit", "lit1", "lit2", "lit3", "out"];
  def("fx_candle_halo", { label: "Candle-glow halo", mount: "table", layer: "overhead", w: 10, d: 10, h: 12, states: LIT, anim: { lit: { frames: ["lit", "lit1", "lit2", "lit3"], fps: 5 } }, light: glowLight({ at: { x: 0, y: -5, z: 8 }, reach: 26, intensity: 0.45, flicker: { amount: 0.2, speed: 1.2, jitter: 0.8 }, state: { out: { emits: false, intensity: 0 } } }),
    tags: ["halo", "candle glow", "glow", "candle", "effect", "lighting"], regionMap: REG, palettes: PRESET }, (S, st, C) => {
    if (st === "out") return;
    const f = num(st), r = 4.6 + [0, 0.4, 0.2, 0.5][f & 3], Rm = R(C, "fxWarm");
    S.bill(0, -5, 4, 13, 13, (u, v) => { const d = hypot(u, v - 6) / r; return d > 1 ? null : glowCol(Rm, (1 - d) * 1.2, u, v); }, { glow: true, bias: 6, over: true, d: 0.85 });
  });
  const FLY = ["blink", "blink1", "blink2", "blink3", "blink4", "blink5", "gone"];
  def("fx_fireflies", { label: "Fireflies (a cloud, blinking)", w: 30, d: 24, h: 20, states: FLY, anim: { blink: { frames: FLY.slice(0, 6), fps: 4 } }, light: glowLight({ at: { x: 0, y: -12, z: 8 }, reach: 24, intensity: 0.3, rule: "dusk", color: [1.0, 1.35, 0.55], flicker: { amount: 0.5, speed: 0.5, jitter: 1 }, state: { gone: { emits: false, intensity: 0 } } }),
    tags: ["fireflies", "lightning bugs", "summer night", "yard", "effect", "lighting"], regionMap: REG, palettes: { "pale yellow": { glow: "#fff6a0" } } }, (S, st, C) => {
    if (st === "gone") return;
    const f = num(st), Rm = R(C, "fxFly");
    for (let i = 0; i < 12; i++) {
      const ph = (i * 0.37 + f / 6) % 1; if (ph > 0.55) continue;
      const x = (H(i, 1) - 0.5) * 26 + sin(f * 0.9 + i) * 1.4, y = -12 + (H(i, 2) - 0.5) * 20, z = 3 + H(i, 3) * 15 + cos(f * 0.7 + i) * 1.2, br = ph < 0.25;
      S.bill(x, y, z, 3, 3, (u, v) => (u === 0 && v === 1 ? Rm[0] : br && (abs(u) + abs(v - 1) === 1) ? Rm[2] : null), { glow: true, bias: 6 });
    }
  });
  const BOB = ["float", "float1", "float2", "float3", "off"];
  def("fx_magic_orb", { label: "Magic glow orb (floating)", w: 12, d: 12, h: 22, states: BOB, anim: { float: { frames: BOB.slice(0, 4), fps: 3 } },
    light: glowLight({ at: { x: 0, y: -6, z: 14 }, reach: 46, intensity: 0.75, color: [1.3, 0.95, 1.6], flicker: { amount: 0.22, speed: 0.4, jitter: 0.2 }, state: { off: { emits: false, intensity: 0 } } }),
    tags: ["magic", "orb", "wisp", "glow", "wizard", "Highmere", "story", "effect", "lighting"], regionMap: REG, palettes: { "moonsteel blue": { glow: "#cfe0ff" }, "ember": { glow: "#ffc860" }, "witch green": { glow: "#b8f050" } } }, (S, st, C) => {
    if (st === "off") return;
    const f = num(st), bob = [0, 0.8, 1.2, 0.8][f & 3], Rm = R(C, "fxMagic"), cz = 13 + bob;
    S.ell(0, -6, cz, 2, 2, 2, "fxMagic", { part: "orb", glow: true, d: 3, tex: (x, y, z) => (hypot(x + 0.6, z - cz - 0.6) < 0.9 ? "#ffffff" : null) });
    S.bill(0, -6, cz - 5, 13, 11, (u, v) => { const d = hypot(u, (v - 5) * 1) / 5.6, ring = abs(hypot(u, (v - 5) * 2.4) - (4.6 + f * 0.3)) < 0.6; if (ring && O.dither(u, v, 0.6)) return Rm[1]; return d > 1 ? null : glowCol(Rm, (1 - d) * 0.9, u, v); }, { glow: true, bias: -2 });
    splat(S, C, ellipsePts(0, -6, 5, 4), (w, u, v) => glowCol(Rm, w * 0.6, u, v));
  });
  const DRIFT = ["drift", "drift1", "drift2", "drift3", "drift4", "drift5", "out"];
  def("fx_embers", { label: "Embers drifting up", w: 16, d: 10, h: 24, states: DRIFT, anim: { drift: { frames: DRIFT.slice(0, 6), fps: 5 } }, light: glowLight({ at: { x: 0, y: -5, z: 6 }, reach: 20, intensity: 0.3, color: [1.4, 0.8, 0.4], flicker: { amount: 0.4, speed: 1.5, jitter: 1 }, state: { out: { emits: false, intensity: 0 } } }),
    tags: ["embers", "sparks", "fire", "hearth", "campfire", "effect", "lighting"], regionMap: REG, palettes: { "blue sparks": { glow: "#a8c4f4" } } }, (S, st, C) => {
    if (st === "out") return;
    const f = num(st), Rm = R(C, "fxEmber");
    for (let i = 0; i < 10; i++) { const life = (i / 10 + f / 6) % 1, x = (H(i, 5) - 0.5) * 10 + sin(life * 6 + i) * 2, z = 2 + life * 20, c = life < 0.35 ? Rm[0] : life < 0.7 ? Rm[1] : Rm[3]; if (life > 0.92) continue; S.bill(x, -5 + (H(i, 6) - 0.5) * 6, z, 1, 1, () => c, { glow: true, bias: 6 }); }
  });
  const SWAYS = ["sway", "sway1", "sway2", "sway3", "still", "off"];
  def("fx_lantern_sway", { label: "A lantern's swaying glow", w: 30, d: 20, h: 1, states: SWAYS, anim: { sway: { frames: SWAYS.slice(0, 4), fps: 3 } },
    light: glowLight({ at: { x: 0, y: -10, z: 10 }, reach: 40, intensity: 0.6, rule: "manual", state: { sway: { carried: { sway: 3, period: 1.3 } }, off: { emits: false, intensity: 0 } } }),
    tags: ["lantern", "sway", "glow", "pool", "porch", "barn", "effect", "lighting"], regionMap: REG, palettes: PRESET }, (S, st, C) => {
    if (st === "off") return;
    const f = num(st), dx = st === "still" ? 0 : [0, 3, 0, -3][f & 3], Rm = R(C, "fxWarm");
    splat(S, C, ellipsePts(dx, -10, 12, 8), (w, u, v) => glowCol(Rm, w, u, v, 0.95));
  });
  const MOTE = ["motes", "motes1", "motes2", "motes3", "motes4", "motes5", "off"];
  def("fx_sunbeam_dust", { label: "Sunbeam with dust motes", w: 20, d: 30, h: 30, states: MOTE, anim: { motes: { frames: MOTE.slice(0, 6), fps: 3 } }, light: glowLight({ at: { x: 0, y: -14, z: 1 }, reach: 30, intensity: 0.45, rule: "always", color: [1.3, 1.15, 0.85], state: { off: { emits: false, intensity: 0 } } }),
    tags: ["sunbeam", "dust motes", "window", "afternoon", "attic", "effect", "lighting"], regionMap: REG, palettes: PRESET }, (S, st, C) => {
    if (st === "off") return;
    const f = num(st), Rm = R(C, "fxDust"), pts = [];
    for (let x = -5; x <= 5; x += 0.6) for (let z = 20; z <= 28; z += 0.6) for (let t = 0; t <= z; t += 0.9) { const py = -29 + t * 0.9; if (py > -0.5) continue; pts.push([x + t * 0.25, py, z - t, z - t < 0.8 ? 0.5 : 0.06]); }
    splat(S, C, pts, (w, u, v) => glowCol(Rm, min(1, w * 0.45), u, v, 0.8));
    for (let i = 0; i < 12; i++) { const ph = (i * 0.29 + f / 6) % 1, t = H(i, 8) * 22, x = (H(i, 9) - 0.5) * 9 + t * 0.25 + sin(ph * TAU) * 0.8, y = -29 + t * 0.9, z = 24 - t + sin(ph * TAU + i) * 1.4; if (y > -0.5 || ph > 0.7) continue; S.bill(x, y, z, 1, 1, () => (ph < 0.3 ? "#ffffff" : Rm[1]), { glow: true, bias: 8 }); }
  });
  const HEARTH = ["flicker", "flicker1", "flicker2", "flicker3", "banked", "out"];
  def("fx_hearth_glow", { label: "Hearth glow on the floor", w: 40, d: 24, h: 1, states: HEARTH, anim: { flicker: { frames: HEARTH.slice(0, 4), fps: 6 } },
    light: glowLight({ at: { x: 0, y: -22, z: 4 }, reach: 60, intensity: 0.7, rule: "manual", color: [1.45, 0.92, 0.5], flicker: { amount: 0.25, speed: 1.4, jitter: 1 }, state: { banked: { intensity: 0.3, reach: 34, color: [1.4, 0.6, 0.35] }, out: { emits: false, intensity: 0 } } }),
    tags: ["hearth", "fire glow", "fireplace", "warm", "floor", "effect", "lighting"], regionMap: REG, palettes: PRESET }, (S, st, C) => {
    if (st === "out") return;
    const f = num(st), banked = st === "banked", k = banked ? 0.45 : [1, 0.9, 1.1, 0.95][f & 3], Rm = R(C, "fxEmber");
    // (a fan of light spreading forward from the back edge, where the fire is)
    const pts = []; for (let x = -20; x <= 20; x += 0.5) for (let y = -24; y <= 0; y += 0.5) { const t = (y + 24) / 24, half = 6 + t * 14; if (abs(x) > half) continue; pts.push([x, y, 0, (1 - t * 0.8) * (1 - abs(x) / half * 0.6)]); }
    splat(S, C, pts, (w, u, v) => glowCol(Rm, w, u, v, k));
  });

  if (root.document) O.register(L, "3d");
  V.LibGlowFx = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
