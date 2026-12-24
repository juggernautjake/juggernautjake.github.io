// Asset wave W2, batch A5: LIGHTS (tools/map-editor/CATALOGUE.md B.6; the fire states of C.2): every light is a flame
// (house-interior.md §12, §14). New beside the home library's seven (lamp_table, lamp_hanging, the brass candlesticks, the
// chamberstick, the tin lantern, the candle chandelier): a banquet lamp, a student lamp, a finger lamp, a wall bracket
// lamp with its tin reflector, a cranberry-glass hall lamp, a candle sconce, a three-arm candelabra, a candle in a
// hurricane glass, pewter and tin candlesticks, a candle stub on a saucer, a bundle of tapers, the kerosene barn lantern,
// GrandPip's brass ship's lantern, a tin chandelier and an old iron Betty lamp.
// States: out, lit (+ lit1…lit3, the flicker frames: meta.anim.lit), and low (lamps: the wick turned down) or gutter
// (candles: a draught). Each has meta.light, the light-source definition of tools/map-editor/PLAN.md §8.1 (at = the flame,
// model px from the anchor: x across, y toward the front, z up; reach in world px; per-state overrides). Flames are drawn
// in the look's "flame" ramp (a region: a magic green fire is a recolour). Models on the home library's voxel engine
// through the wave kit (art3d/lib-kit3d.js): 8 rotations, free scale, recolour by region, both styles
// (art2d/lib-lights2d.js).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-lights3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box, Cyl } = K.shapes, L = "lights";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  Object.assign(P, { cranberry: ["#f4a0b0", "#d45a78", "#a43a58", "#6e2440"], greenShade: ["#a8d8a0", "#5ea86a", "#3e7e50", "#285638"], globe: ["#fffaf0", "#f6ecd8", "#dcc8a8", "#a89070"],
    globeLit: ["#fffbe6", "#fff0c4", "#f6d898", "#d8a860"], tallow: ["#fff8e0", "#f4e8c4", "#d8c69c", "#a89470"], reflector: ["#ffffff", "#e6ecf2", "#b4bec8", "#7e8894"] });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Lights", set: "lights", interact: { label: meta.lamp ? "Light the lamp" : "Light the candle" } }, meta), build);
  const LAMP = K.litStates(["low"]), CANDLE = K.litStates(["gutter"]), ANIM = K.LITANIM;
  const lit = (st) => st !== "out";
  const MAP = { wax: "wax", tallow: "wax", glass: "glass", glassLit: "glass", cranberry: "glass", greenShade: "glass", globe: "glass", globeLit: "glass", reflector: "metal2" };
  // the light-source definitions: a candle's small warm pool, a lamp's bigger steadier one, a lantern's carried pool
  const candleLight = (at, o = {}) => K.light(Object.assign({ at, reach: 30, intensity: 0.75, flicker: { amount: 0.16, speed: 1.1, jitter: 1 }, halo: { color: [255, 210, 130], r: 4, a: 0.25 },
    state: { lit: { intensity: 0.75 }, gutter: { intensity: 0.55, reach: 24, flicker: { amount: 0.35, speed: 1.6, jitter: 1.6 } } } }, o));
  const lampLight = (at, o = {}) => K.light(Object.assign({ at, reach: 52, intensity: 0.85, color: [1.25, 1.02, 0.66], flicker: { amount: 0.06, speed: 0.8, jitter: 0.4 }, halo: { color: [255, 214, 140], r: 6, a: 0.28 },
    rule: "dusk", state: { lit: { intensity: 0.85 }, low: { intensity: 0.45, reach: 34 } } }, o));
  // a taper or a stub, its wick, its flame (lit / gutter); r the radius, drip: wax runs
  function candle(S, C, st, x, y, z, h, part, o = {}) {
    const m = o.mat || "wax";
    S.cyl(x, y, o.r || 0.95, z, z + h, m, { part, d: 2, tex: o.drip ? (px, py, pz) => (pz > z + h - 1.4 && K.hash(floor(atan2(py - y, px - x) * 3), 1) > 0.5 ? 0.18 : null) : null });
    if (o.drip) S.ell(x + 0.7, y + 0.4, z + h - 1, 0.5, 0.5, 1, m, { part, d: 2 });
    S.rod([x, y, z + h], [x, y, z + h + 0.9], 0.3, "soot", { part, d: 2 });
    if (lit(st)) K.flameBill(S, C, x, y, z + h + 1.2, { gutter: st === "gutter", ph: o.ph || 0, big: o.big });
  }
  // a lamp flame inside its chimney (low: turned down)
  const lampFlame = (S, C, st, x, y, z, big) => { if (lit(st)) K.flameBill(S, C, x, y, z, { low: st === "low", big: big && st !== "low", bias: 4, over: true }); };

  // ---- oil lamps
  // the banquet lamp: a tall brass column on a square foot, the bowl font, the burner, a tall chimney through a painted
  // globe shade (roses on cream) — the parlour's best lamp
  def("lt_lamp_banquet", { label: "Banquet lamp (parlour)", lamp: true, w: 12, d: 12, states: LAMP, anim: ANIM, h: 34, tags: ["lamp", "oil lamp", "banquet", "parlour", "Rayo", "kerosene"],
    regionMap: Object.assign({ brass: "metal", rose: "detail", fern: "detail" }, MAP), light: lampLight({ x: 0, y: -6, z: 24 }, { reach: 60 }),
    palettes: { "nickel": { metal: "#c8d0dc" }, "blue globe": { glass: "#c6d6ee" }, "green glass": { glass: "#8ab878" } } }, (S, st, C) => {
    const cy = -6, on = lit(st), G = on ? "globeLit" : "globe";
    S.box(-3.4, 3.4, cy - 3.4, cy + 3.4, 0, 1.6, "brass", { part: "foot", r: 0.5 });
    S.cyl(0, cy, 1.3, 1.6, 11, "brass", { part: "column", prof: (t) => (t < 0.1 ? 1.6 : abs(t - 0.5) < 0.08 ? 1.5 : 1 - t * 0.2), tex: (x, y, z, n, c) => K.gloss(c, n, 0.25) });
    S.ell(0, cy, 13.4, 3.6, 3.6, 2.8, "brass", { part: "font", tex: (x, y, z, n, c) => (abs(z - 13.4) < 0.35 ? -0.25 : K.gloss(c, n, 0.3)) });
    S.cyl(0, cy, 1.6, 15.8, 17.4, "brass", { part: "burner" });
    S.cyl(0, cy, 4.4, 17.4, 25, G, { part: "globe", prof: (t) => 0.55 + 0.45 * sin(PI * (0.15 + 0.85 * t)), cut: [Cyl(0, cy, 1.6, 1.6, 20, 30)], a: on ? 0.72 : 0.55,
      tex: (x, y, z) => { const a = atan2(y - cy, x), k = floor((a + PI) / (TAU / 6)), ca = -PI + (k + 0.5) * TAU / 6, d = hypot(a - ca, (z - 21) * 0.28); return d < 0.32 ? { m: "rose", a: on ? 0.3 : 0, d: 2 } : d < 0.55 && z < 21 ? { m: "fern", a: on ? 0.3 : 0 } : null; } });
    S.cyl(0, cy, 1.25, 17.4, 30, on ? "glassLit" : "glass", { part: "chimney", prof: (t) => (t < 0.2 ? 0.9 + 0.3 * sin(t / 0.2 * PI) : 0.75), a: on ? 0.62 : 0.5 });
    lampFlame(S, C, st, 0, cy, 18.2, true);
  });
  // the student lamp: brass, a reservoir on an upright rod, the arm to the burner, a green glass shade
  def("lt_lamp_student", { label: "Student lamp (green shade)", lamp: true, w: 14, d: 8, states: LAMP, anim: ANIM, h: 20, tags: ["lamp", "student lamp", "desk", "reading", "brass", "green shade"],
    regionMap: Object.assign({ brass: "metal" }, MAP), light: lampLight({ x: 3.6, y: -4, z: 12 }, { reach: 46, squash: 0.55 }), palettes: { "nickel": { metal: "#c8d0dc" }, "white shade": { glass: "#f4f2ec" } } }, (S, st, C) => {
    const cy = -4, on = lit(st);
    S.cyl(-2.4, cy, 3, 0, 1.2, "brass", { part: "base", prof: (t) => 1 - t * 0.25 });
    S.rod([-2.4, cy, 1], [-2.4, cy, 19], 0.5, "brass", { part: "rod" }); S.ell(-2.4, cy, 19.4, 0.7, 0.7, 0.7, "brass", { part: "rod", d: 2 });
    S.cyl(-2.4, cy, 1.6, 13, 17.4, "brass", { part: "reservoir", prof: (t) => 0.75 + 0.25 * sin(t * PI), tex: (x, y, z, n, c) => K.gloss(c, n, 0.3) });
    S.rod([-2.4, cy, 11.4], [3.6, cy, 10.4], 0.45, "brass", { part: "arm" });
    S.cyl(3.6, cy, 1.1, 9.2, 11, "brass", { part: "burner" });
    S.cyl(3.6, cy, 0.8, 11, 16, on ? "glassLit" : "glass", { part: "chimney", a: on ? 0.62 : 0.5 });
    K.vessel(S, 3.6, cy, 3.6, 10, 14.2, on ? "greenShade" : "greenShade", { t: 0.45, f: 0, inA: on ? 0.3 : -0.3, prof: (t) => 1 - t * 0.55, part: "shade", gloss: 0.3, cut: [Cyl(3.6, cy, 1.2, 1.2, 9, 16)] });
    lampFlame(S, C, st, 3.6, cy, 11.6, false);
  });
  // the finger lamp: a little pressed-glass lamp with a finger loop, carried to bed
  def("lt_lamp_finger", { label: "Finger lamp", lamp: true, w: 8, d: 7, states: LAMP, anim: ANIM, h: 12, tags: ["lamp", "finger lamp", "glass", "carry", "bedtime"],
    regionMap: Object.assign({ brass: "metal" }, MAP), light: lampLight({ x: -0.6, y: -3.5, z: 6 }, { reach: 38, rule: "manual" }), palettes: { "amber glass": { glass: "#f2c478" }, "cobalt glass": { glass: "#5a80c0" } } }, (S, st, C) => {
    const cy = -3.5, on = lit(st);
    S.cyl(-0.6, cy, 2.6, 0, 3.6, "glass", { part: "font", prof: (t) => 0.75 + 0.25 * sin(t * PI), a: 0.55, tex: (x, y, z) => (z < 2.6 ? { m: "honey", a: 0.15 } : null) });
    S.torus(2.4, cy, 2, 1.1, 0.42, "y", "glass", { R2: 1.1, part: "loop", d: 2, clip: [Box(1.8, 5, cy - 1, cy + 1, 0, 4)] });
    S.cyl(-0.6, cy, 1.2, 3.6, 4.6, "brass", { part: "burner" });
    S.cyl(-0.6, cy, 1, 4.6, 10.6, on ? "glassLit" : "glass", { part: "chimney", prof: (t) => (t < 0.3 ? 0.95 + 0.3 * sin(t / 0.3 * PI) : 0.78), a: on ? 0.62 : 0.5 });
    lampFlame(S, C, st, -0.6, cy, 5.2, false);
  });
  // the wall bracket lamp: a cast-iron swing bracket on the wall, a glass font in its ring, a chimney, a round tin reflector
  // behind (the kitchen's lamp; mount: wall, its bottom 26 px up)
  def("lt_sconce_oil", { label: "Wall bracket lamp (reflector)", lamp: true, w: 12, d: 9, states: LAMP, anim: ANIM, mount: "wall", against: "wall", z: 26, h: 16, tags: ["lamp", "wall lamp", "bracket", "sconce", "kitchen", "reflector"],
    regionMap: Object.assign({ iron: "metal" }, MAP), light: lampLight({ x: 0, y: -4.5, z: 34 }, { reach: 50 }), palettes: { "brass bracket": { metal: "#f2c14a" }, "amber font": { glass: "#f2c478" } } }, (S, st, C) => {
    const on = lit(st), cy = -4.6;
    S.box(-1.6, 1.6, -9, -8.2, 0, 7, "iron", { part: "plate", r: 0.3 });
    S.cylY(0, 9, 5.6, -8.8, -8, "reflector", { part: "refl", tex: (x, y, z, n) => { const r = hypot(x, z - 9); return r > 5 ? -0.2 : abs(r % 1.4 - 0.7) < 0.2 ? -0.15 : on ? 0.35 : 0.12; } });
    S.rod([0, -8.2, 2], [0, cy, 2], 0.5, "iron", { part: "arm" }); S.rod([0, -8.2, 5], [0, cy + 0.6, 2.2], 0.35, "iron", { part: "arm" });
    S.torus(0, cy, 2.4, 2.3, 0.4, "z", "iron", { part: "ring" });
    S.ell(0, cy, 3, 2.4, 2.4, 2.2, "glass", { part: "font", a: 0.55, tex: (x, y, z) => (z < 2.6 ? { m: "honey", a: 0.15 } : null) });
    S.cyl(0, cy, 1.1, 5, 6, "brass", { part: "burner" });
    S.cyl(0, cy, 1, 6, 12.6, on ? "glassLit" : "glass", { part: "chimney", prof: (t) => (t < 0.3 ? 0.95 + 0.3 * sin(t / 0.3 * PI) : 0.78), a: on ? 0.62 : 0.5 });
    lampFlame(S, C, st, 0, cy, 6.6, false);
  });
  // the hall lamp: a cranberry-glass shade in a brass frame, hung on a chain from a ceiling hook (mount: overhead)
  def("lt_lamp_hall", { label: "Hall lamp (cranberry glass)", lamp: true, w: 10, d: 10, states: LAMP, anim: ANIM, mount: "overhead", z: 36, h: 26, tags: ["lamp", "hall lamp", "hanging", "cranberry", "glass"],
    regionMap: Object.assign({ brass: "metal" }, MAP), light: lampLight({ x: 0, y: -5, z: 42 }, { reach: 56 }), palettes: { "amber glass": { glass: "#f2c478" }, "blue glass": { glass: "#7a98d0" } } }, (S, st, C) => {
    const cy = -5, on = lit(st);
    S.ell(0, cy, 1.2, 1.4, 1.4, 1.2, "brass", { part: "finial" });
    S.cyl(0, cy, 3.6, 1.6, 11, "cranberry", { part: "shade", a: on ? 0.75 : 0.5, prof: (t) => 0.55 + 0.45 * sin(PI * (0.1 + 0.8 * t)), tex: (x, y, z) => { const a = atan2(y - cy, x); return floor(a * 4 + 8) % 2 ? (on ? 0.12 : 0.06) : null; } });
    for (const z of [2, 10.6]) S.torus(0, cy, z, z < 5 ? 2.4 : 2.5, 0.35, "z", "brass", { part: "band" + z });
    S.cyl(0, cy, 1.6, 11, 12.6, "brass", { part: "cap", prof: (t) => 1 - t * 0.5 });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.4; S.rod([cos(a) * 2.4, cy + sin(a) * 2.4, 11], [0, cy, 17], 0.3, "brass", { part: "frame" }); }
    S.rod([0, cy, 17], [0, cy, 30], 0.72, "brass", { part: "chain", d: 2, tex: (x, y, z) => (floor(z) % 2 ? 0.2 : -0.2) });
    S.cyl(0, cy, 1.8, 30, 31, "brass", { part: "canopy", prof: (t) => 0.6 + t * 0.4 });
    if (on) S.bill(0, cy, 4.6, 3, 4, (u, v) => (abs(u) <= (v < 3 ? 1 : 0) ? (v < 2 ? "#fff6c0" : "#ffd27a") : null), { bias: 6, over: true });
  });

  // ---- candles
  // the tin candle sconce: a crimped round reflector on a back plate, a drip pan and a taper (mount: wall)
  def("lt_sconce_candle", { label: "Candle sconce (tin)", w: 9, d: 6, states: CANDLE, anim: ANIM, mount: "wall", against: "wall", z: 28, h: 14, tags: ["sconce", "candle", "wall", "tin", "reflector"],
    regionMap: MAP, light: candleLight({ x: 0, y: -2.5, z: 39 }, { reach: 34 }), palettes: { "brass": { metal: "#f2c14a" }, "pewter": { metal: "#aeb3bd" } } }, (S, st, C) => {
    const cy = -2.6;
    S.box(-2.6, 2.6, -6, -5.4, 0, 12, "tin", { part: "back", r: 0.3 });
    S.cylY(0, 8, 4.2, -5.6, -5, "reflector", { part: "refl", tex: (x, y, z) => { const r = hypot(x, z - 8), a = atan2(z - 8, x); return r > 3.6 ? (floor(a * 6) % 2 ? 0.2 : -0.2) : lit(st) ? 0.35 : 0.1; } });
    S.box(-1, 1, -5.6, cy, 1, 1.6, "tin", { part: "shelf" });
    K.vessel(S, 0, cy, 2.4, 1.2, 2.2, "tin", { t: 0.45, f: 0.4, inA: -0.15, part: "pan" });
    candle(S, C, st, 0, cy, 1.6, 6.4, "c");
  });
  // the three-arm candelabra (brass, a turned stem, scrolled arms): one flame per candle, each on its own phase
  def("lt_candelabra", { label: "Candelabra (three arms)", w: 16, d: 6, states: CANDLE, anim: ANIM, h: 24, tags: ["candelabra", "candles", "brass", "mantel", "dining"],
    regionMap: Object.assign({ brass: "metal" }, MAP), light: candleLight({ x: 0, y: -3, z: 20 }, { reach: 42, intensity: 0.85 }), palettes: { "pewter": { metal: "#aeb3bd" }, "silver": { metal: "#ccd2dc" } } }, (S, st, C) => {
    const cy = -3;
    S.cyl(0, cy, 3, 0, 1.2, "brass", { part: "base", prof: (t) => 1 - t * 0.3 });
    S.cyl(0, cy, 0.9, 1.2, 10, "brass", { part: "stem", prof: (t) => (abs(t - 0.4) < 0.1 ? 1.7 : t < 0.08 ? 1.5 : 0.9), tex: (x, y, z, n, c) => K.gloss(c, n, 0.25) });
    for (const s of [-1, 1]) { S.rod([0, cy, 9.6], [s * 3.4, cy, 8.4], 0.45, "brass", { part: "arm" + s }); S.rod([s * 3.4, cy, 8.4], [s * 6, cy, 10.6], 0.45, "brass", { part: "arm" + s }); S.cyl(s * 6, cy, 1.3, 10.6, 11.4, "brass", { part: "cup" + s }); candle(S, C, st, s * 6, cy, 11.4, 6, "c" + s, { ph: s + 1, r: 0.85 }); }
    S.cyl(0, cy, 1.3, 10, 11, "brass", { part: "cup0" }); candle(S, C, st, 0, cy, 11, 7.4, "c0", { ph: 3, r: 0.9 });
  });
  // a candle in a hurricane glass (a tall clear chimney on a turned wooden base): the draught can't get it, so no gutter
  def("lt_candle_hurricane", { label: "Hurricane candle", w: 8, d: 8, states: K.litStates(), anim: ANIM, h: 16, tags: ["candle", "hurricane", "glass", "chimney", "porch"],
    regionMap: Object.assign({ maple: "wood", walnut: "wood" }, MAP), light: candleLight({ x: 0, y: -4, z: 9 }, { reach: 34, flicker: { amount: 0.08, speed: 0.9, jitter: 0.4 } }), palettes: { "oak base": { wood: "#b47c46" }, "green glass": { glass: "#8ab878" } } }, (S, st, C) => {
    const cy = -4, on = lit(st);
    S.cyl(0, cy, 3.4, 0, 1.6, "walnut", { part: "base", prof: (t) => 1 - t * 0.2, tex: (x, y, z, n, c) => K.gloss(c, n, 0.15) });
    candle(S, C, "out", 0, cy, 1.6, 5.2, "c", { r: 1.2 });   // (seen through the mouth; its flame is painted on the glass)
    // the glass: opaque voxels, so what's behind it is painted on (the candle and its flame seen through the front of it)
    const R = K.rampOf(C, "flame"), tn = V.Interior.turn ? V.Interior.turn(C.rot || "S") : null;
    K.vessel(S, 0, cy, 3, 1.6, 15, "glass", { t: 0.4, f: 0, inA: 0, a: on ? 0.6 : 0.5, prof: (t) => 0.7 + 0.3 * sin(PI * t * 0.9), part: "glass", tex: (x, y, z, n) => {
      const w = tn ? tn.f(x, y - cy) : [x, y - cy]; if (w[1] < 0.2) return null;
      const zz = z - w[1];                                                                                        // (down the camera's ray to the candle's axis)
      if (abs(w[0]) < 1.25 && zz > 1.6 && zz < 6.8) return { m: "wax", a: on ? 0.2 : 0, d: 2 };
      if (on && abs(w[0]) < 1.4 * (1 - (zz - 7) / 6) && zz > 7 && zz < 12) return { c: abs(w[0]) < 0.6 && zz < 9.5 ? R[1] : zz < 10.5 ? R[2] : R[3], glow: true, d: 3 };
      if (on && abs(w[0]) < 2.4 && zz > 5.5 && zz < 13) return { m: "glassLit", a: 0.1 };                         // the glass warmed round the flame
      return w[0] < -1.4 && z > 5 ? 0.3 : null; } });
  });
  // a pewter candlestick (a plain turned stem, a wide drip pan) with a dipped taper
  def("lt_candlestick_pewter", { label: "Candlestick (pewter)", w: 7, d: 7, states: CANDLE, anim: ANIM, h: 17, round: false, tags: ["candlestick", "candle", "pewter", "taper"],
    regionMap: Object.assign({ pewter: "metal" }, MAP), light: candleLight({ x: 0, y: -3.5, z: 17 }), palettes: { "brass": { metal: "#f2c14a" }, "beeswax": { wax: "#f2d27a" } } }, (S, st, C) => {
    const cy = -3.5;
    K.vessel(S, 0, cy, 3, 0, 1.4, "pewter", { t: 0.5, f: 0.5, inA: -0.12, prof: (t) => 0.8 + 0.2 * t, part: "pan" });
    S.cyl(0, cy, 0.8, 1, 8.6, "pewter", { part: "stem", prof: (t) => (t < 0.1 ? 1.8 : abs(t - 0.55) < 0.07 ? 1.6 : 1), tex: (x, y, z, n, c) => K.gloss(c, n, 0.2) });
    S.cyl(0, cy, 1.3, 8.6, 9.6, "pewter", { part: "socket" });
    candle(S, C, st, 0, cy, 9.6, 6.4, "c", { drip: true });
  });
  // a tin push-up candlestick (the "hogscraper": a sliding ejector with a thumb lip), a tallow candle
  def("lt_candlestick_tin", { label: "Candlestick (tin push-up)", w: 7, d: 7, states: CANDLE, anim: ANIM, h: 15, tags: ["candlestick", "candle", "tin", "tallow", "hogscraper"],
    regionMap: MAP, light: candleLight({ x: 0, y: -3.5, z: 15 }, { reach: 28, color: [1.22, 0.96, 0.58] }), palettes: { "iron": { metal: "#4e4a56" }, "brass": { metal: "#f2c14a" } } }, (S, st, C) => {
    const cy = -3.5;
    S.cyl(0, cy, 2.9, 0, 1.4, "tin", { part: "foot", prof: (t) => 1 - t * 0.55, tex: (x, y, z, n, c) => K.gloss(c, n, 0.2) });
    S.cyl(0, cy, 1.15, 1.4, 8.4, "tin", { part: "tube", tex: (x, y, z, n) => (n[1] > 0.6 && abs(x) < 0.35 && z > 3 && z < 7.6 ? -0.4 : null) });
    S.torus(0, cy, 8.4, 1.3, 0.4, "z", "tin", { part: "lip" });
    S.box(0.9, 2.2, cy - 0.35, cy + 0.35, 8, 8.6, "tin", { part: "thumb" });
    S.box(-0.25, 0.25, cy + 1, cy + 1.6, 4.6, 5.6, "tin", { part: "slide", d: 2 });
    candle(S, C, st, 0, cy, 8.4, 5.4, "c", { mat: "tallow", r: 1 });
  });
  // a candle stub burned down on a saucer (the late-night candle)
  def("lt_candle_stub", { label: "Candle stub (on a saucer)", w: 8, d: 8, states: CANDLE, anim: ANIM, h: 5, round: false, tags: ["candle", "stub", "saucer", "night"],
    regionMap: Object.assign({ ironstone: "ceramic" }, MAP), light: candleLight({ x: 0, y: -4, z: 5 }, { reach: 24, intensity: 0.65 }), palettes: { "blue saucer": { ceramic: "#8aa6d0" } } }, (S, st, C) => {
    const cy = -4;
    K.vessel(S, 0, cy, 3.6, 0, 0.9, "ironstone", { t: 0.5, f: 0.4, inA: -0.1, prof: (t) => 0.62 + 0.38 * t, part: "saucer" });
    S.cyl(0, cy, 1.4, 0.6, 2.8, "wax", { part: "stub", prof: (t) => 1 - t * 0.1 });
    S.cyl(0.3, cy + 0.4, 2.1, 0.6, 1.2, "wax", { part: "puddle", ry: 1.6, flat: true, a: 0.6 });
    S.rod([0, cy, 2.8], [0.2, cy, 3.5], 0.3, "soot", { part: "wick", d: 2 });
    if (lit(st)) K.flameBill(S, C, 0.2, cy, 3.8, { gutter: st === "gutter" });
  });
  // a bundle of dipped tapers, tied by their wicks (spare candles; no flame)
  def("lt_tapers_bundle", { label: "Bundle of tapers", w: 14, d: 6, h: 3, tags: ["candles", "tapers", "bundle", "spare", "beeswax", "tallow"], regionMap: Object.assign({ linen: "fabric" }, MAP),
    palettes: { "beeswax": { wax: "#f2d27a" }, "bayberry": { wax: "#a8c08a" }, "red": { wax: "#c84a4a" } } }, (S) => {
    const cy = -3;
    [[0, 0, 1], [0, -1.6, 1], [0.6, 1.6, 1], [0.3, -0.8, 2.4], [0.4, 0.8, 2.4]].forEach(([dx, dy, z], i) => S.cylX(cy + dy, z, 0.85, -5.8 + dx, 5.4 + dx - (i % 2), "wax", { part: "t" + i, prof: (t) => 1 - t * 0.35 }));
    S.box(-6.8, -5.4, cy - 2.4, cy + 2.4, 0.2, 3, "linen", { part: "tie", r: 0.4 }); S.rod([-6.6, cy, 1.6], [-8.4, cy + 1.6, 0.4], 0.25, "soot", { part: "wicks" });
  });

  // ---- lanterns
  // the kerosene barn lantern (a tubular "cold blast" lantern: the tin font, the globe in its wire guard, the side tubes, the
  // bail): out / lit / low; carried, the pool sways (meta.light.carried)
  def("lt_lantern_barn", { label: "Barn lantern (kerosene)", lamp: true, w: 10, d: 8, states: LAMP, anim: ANIM, mount: "table", h: 18, tags: ["lantern", "barn", "kerosene", "carry", "cellar", "porch"],
    interact: { label: "Light the lantern" }, regionMap: Object.assign({ paintRed: "paint", tin: "metal" }, MAP), light: lampLight({ x: 0, y: -4, z: 7 }, { reach: 48, rule: "manual", carried: { sway: 1.5 } }),
    palettes: { "tin": { paint: "#c2ccd6" }, "blue": { paint: "#5a80c0" }, "black": { paint: "#3a3036" } } }, (S, st, C) => {
    const cy = -4, on = lit(st);
    S.cyl(0, cy, 3.2, 0, 2.6, "paintRed", { part: "font", prof: (t) => 1 - t * 0.12, tex: (x, y, z, n, c) => (abs(z - 2.2) < 0.3 ? -0.2 : K.gloss(c, n, 0.2)) });
    S.cyl(0, cy, 2.2, 2.6, 10.4, on ? "glassLit" : "glass", { part: "globe", prof: (t) => 0.78 + 0.22 * sin(t * PI), a: on ? 0.7 : 0.5 });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; S.rod([cos(a) * 2.5, cy + sin(a) * 2.5, 2.8], [cos(a) * 2.5, cy + sin(a) * 2.5, 10], 0.4, "tin", { part: "guard", d: 2 }); }
    S.torus(0, cy, 6.6, 2.6, 0.22, "z", "tin", { part: "guard" });
    for (const s of [-1, 1]) S.rod([s * 3.2, cy, 2], [s * 3.2, cy, 12], 0.42, "paintRed", { part: "tube" + s });
    S.cyl(0, cy, 2.6, 10.2, 12.4, "paintRed", { part: "top", prof: (t) => 1 - t * 0.5 });
    S.cylX(cy, 12, 0.45, -3.6, 3.6, "paintRed", { part: "crossbar" });
    S.torus(0, cy, 12.6, 3.4, 0.5, "y", "tin", { R2: 4.6, part: "bail", clip: [Box(-4, 4, cy - 1, cy + 1, 12.6, 18)] });
    lampFlame(S, C, st, 0, cy, 4.4, false);
  });
  // GrandPip's ship's lantern: a brass cage with four glass panes behind heavy guards, a ring on top (from his sailing days)
  def("lt_lantern_ship", { label: "Ship's lantern (brass)", lamp: true, w: 10, d: 10, states: LAMP, anim: ANIM, h: 19, tags: ["lantern", "ship", "brass", "GrandPip", "sea", "nautical"],
    interact: { label: "Light the lantern" }, regionMap: Object.assign({ brass: "metal", copper: "metal2" }, MAP), light: lampLight({ x: 0, y: -5, z: 8 }, { reach: 50, rule: "manual" }),
    palettes: { "copper": { metal: "#e08a4a" }, "red lens": { glass: "#e88a8a" }, "green lens": { glass: "#8ae0a0" } } }, (S, st, C) => {
    const cy = -5, on = lit(st);
    S.cyl(0, cy, 3.8, 0, 2.2, "brass", { part: "base", tex: (x, y, z, n, c) => (abs(z - 1.1) < 0.3 ? -0.25 : K.gloss(c, n, 0.3)) });
    S.cyl(0, cy, 3, 2.2, 11, on ? "glassLit" : "glass", { part: "glass", a: on ? 0.72 : 0.5 });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; S.rod([cos(a) * 3.2, cy + sin(a) * 3.2, 2.2], [cos(a) * 3.2, cy + sin(a) * 3.2, 11], 0.5, "brass", { part: "post" + i }); }
    for (const z of [4.6, 8.4]) S.torus(0, cy, z, 3.4, 0.35, "z", "brass", { part: "guard" + z });
    S.cyl(0, cy, 3.8, 11, 13, "brass", { part: "hood", prof: (t) => 1 - t * 0.35, tex: (x, y, z, n, c) => K.gloss(c, n, 0.3) });
    S.cyl(0, cy, 1.6, 13, 15.4, "brass", { part: "vent", tex: (x, y, z) => (floor(z * 2) % 2 ? -0.25 : null) });
    S.torus(0, cy, 17, 1.6, 0.45, "y", "brass", { R2: 1.6, part: "ring" });
    lampFlame(S, C, st, 0, cy, 4, true);
  });

  // ---- chandeliers and old lights
  // the tin chandelier: a tin cone hub on a chain, six S-curved tin arms with crimped drip cups, six candles (overhead)
  def("lt_chandelier_tin", { label: "Tin chandelier (six candles)", w: 30, d: 30, states: CANDLE, anim: ANIM, mount: "overhead", z: 38, h: 24, tags: ["chandelier", "tin", "candles", "hanging", "dining"],
    regionMap: MAP, light: candleLight({ x: 0, y: -15, z: 44 }, { reach: 72, intensity: 0.95, inner: 0.25 }), palettes: { "iron": { metal: "#4e4a56" }, "brass": { metal: "#f2c14a" } } }, (S, st, C) => {
    const cy = -15;
    S.cyl(0, cy, 3, 0, 8, "tin", { part: "hub", prof: (t) => (t < 0.25 ? 0.4 + t * 2.4 : 1 - (t - 0.25) * 1.1), tex: (x, y, z, n, c) => (abs(z - 2.2) < 0.3 ? -0.2 : K.gloss(c, n, 0.25)) });
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + PI / 6, ex = cos(a) * 12, ey = cy + sin(a) * 12, mx = cos(a) * 7, my = cy + sin(a) * 7, part = "arm" + i;
      S.rod([cos(a) * 2.4, cy + sin(a) * 2.4, 2.4], [mx, my, 0.6], 0.42, "tin", { part }); S.rod([mx, my, 0.6], [ex, ey, 3], 0.42, "tin", { part });
      K.vessel(S, ex, ey, 1.9, 3, 4.2, "tin", { t: 0.4, f: 0.4, inA: -0.1, part, tex: (x, y, z) => (z > 3.8 && floor(atan2(y - ey, x - ex) * 3) % 2 ? 0.2 : null) });
      candle(S, C, st, ex, ey, 3.6, 4.6, part + "c", { ph: i, r: 0.8 });
    }
    S.rod([0, cy, 8], [0, cy, 32], 0.72, "iron", { part: "chain", d: 2, tex: (x, y, z) => (floor(z) % 2 ? 0.25 : -0.2) });
    S.torus(0, cy, 8.6, 1, 0.4, "y", "tin", { part: "hub" });
  });
  // the Betty lamp: an old iron grease lamp (a covered pan with a spout for the wick), hung by its hook and chain from a
  // nail or carried by the trammel (the oldest light in the house; dim)
  def("lt_betty_lamp", { label: "Betty lamp (old iron)", w: 8, d: 6, states: CANDLE, anim: ANIM, mount: "wall", against: "wall", z: 24, h: 14, tags: ["Betty lamp", "grease lamp", "iron", "old", "primitive"],
    regionMap: MAP, light: candleLight({ x: 2.6, y: -2.6, z: 27 }, { reach: 20, intensity: 0.5, color: [1.2, 0.9, 0.55] }), palettes: { "tin": { metal: "#c2ccd6" }, "brass": { metal: "#f2c14a" } } }, (S, st, C) => {
    const cy = -2.8;
    S.box(-0.6, 0.6, -6, -5.4, 9, 12, "iron", { part: "nail" }); S.rod([0, -5.6, 11.4], [0, cy - 0.6, 11], 0.45, "iron", { part: "hook" });
    S.rod([0, cy - 0.5, 11], [-0.3, cy, 2.4], 0.45, "iron", { part: "chain", tex: (x, y, z) => (floor(z) % 2 ? 0.25 : -0.2) });
    S.cyl(0, cy, 2.6, 0, 2.4, "iron", { part: "pan", ry: 2.2, prof: (t) => 0.85 + 0.15 * t });
    S.add(S.turned(Box(-2.6, 1.4, cy - 2.2, cy + 2.2, 2.4, 3), "y", [-2.6, cy, 2.4], 0.1), "iron", { part: "lid" });
    S.rod([1.8, cy, 2], [3.4, cy, 3.2], 0.55, "iron", { part: "spout", r1: 0.4 });
    S.rod([-2.4, cy, 2.6], [-3.6, cy, 4.6], 0.32, "iron", { part: "handle" });
    if (lit(st)) K.flameBill(S, C, 3.5, cy, 3.6, { gutter: st === "gutter", low: st !== "gutter" });
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
