// Asset wave W2, batch C5: MORE LIGHT STATES (tools/map-editor/CATALOGUE.md B.6 and C.2): the W2a lights
// (art3d/lib-lights3d.js) with the states the catalogue asks for that they don't draw yet: candles SNUFFED (a one-shot wick-
// smoke wisp: 3 frames, then out), oil lamps SMOKING (the wick turned too high: a tall flame and a dark wisp, 3 frames),
// lanterns SWINGING (carried: lit, the whole lantern swaying from its bail, 4 frames; its light pool sways with it) and
// smoking. W2a's file is left as it is (its candle and lamp painters treat every state but "out" as lit, so the new
// states can't be added there without changing its code): each variant here is a piece of its own (id "lx_…",
// meta.variantOf = the W2a piece) that REUSES the W2a model: its build calls the W2a build for the base state and adds the
// smoke, or turns the whole model for the swing. Same footprint, anchor, regions, presets and light (+ per-state
// overrides) as the original, so the editor can offer it as "the same light, more states". 8 rotations, free scale,
// recolour by region, both styles (art2d/lib-lightfx2d.js).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit, FH = V.FurnHome;
  if (!K || !FH || !FH.PIECES || !FH.PIECES.lt_candlestick_pewter) { console.warn("lib-lightfx3d: needs art3d/lib-kit3d.js and art3d/lib-lights3d.js"); return; }
  const { sin, cos, abs, floor, round, max, PI } = Math, L = "lightfx", TAU = PI * 2;
  const SNUFF = ["snuffed", "snuffed1", "snuffed2"], SMOKE = ["smoking", "smoking1", "smoking2"], SWING = ["swinging", "swinging1", "swinging2", "swinging3"];
  const num = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };

  // a wisp of smoke rising from (x, y, z) (model px), frame f; o.dark: lamp soot (thicker, darker); o.fade: the one-shot's
  // thinning (0 fresh … 2 nearly gone). A fixed-colour overlay billboard, unlit and unoutlined like the steam
  function wisp(S, x, y, z, f, o = {}) {
    const h = o.dark ? 11 : 9, lo = o.dark ? ["#4a4250", "#5e5664", "#77707c"] : ["#9a92a0", "#b4adb8", "#cec8d0"];
    const fade = o.fade || 0, start = o.dark ? 0 : fade * 2;
    S.bill(x, y, z, 5, h + 2, (u, v) => {
      if (v < start || v > h) return null;
      const c = round(sin(v * 0.55 + f * 1.3) * (0.4 + v * 0.13)), w = o.dark ? (v > 4 ? 1 : 0) : 0;
      if (abs(u - c) > w) return null;
      if (!o.dark && (v + f) % 3 === 0 && v > h - 3 - fade) return null;   // (breaking up as it rises)
      return lo[v < h * 0.35 ? 0 : v < h * 0.7 ? 1 : 2];
    }, { glow: false, bias: 6, d: 1.6, over: true });
  }
  // the wicks / chimney tops of the W2a lights (model px: x, y, z of the top of the wick or the chimney)
  const CANDLES = {
    lt_sconce_candle: [[0, -2.6, 8.9]], lt_candelabra: [[-6, -3, 18.3], [6, -3, 18.3], [0, -3, 19.3]], lt_candle_hurricane: [[0, -4, 15.2]],
    lt_candlestick_pewter: [[0, -3.5, 16.9]], lt_candlestick_tin: [[0, -3.5, 14.7]], lt_candle_stub: [[0.2, -4, 3.5]], lt_betty_lamp: [[3.5, -2.8, 3.6]],
    lt_chandelier_tin: Array.from({ length: 6 }, (_, i) => { const a = i * TAU / 6 + PI / 6; return [cos(a) * 12, -15 + sin(a) * 12, 9.1]; }),
  };
  const LAMPS = { lt_lamp_banquet: [0, -6, 30], lt_lamp_student: [3.6, -4, 16], lt_lamp_finger: [-0.6, -3.5, 10.6], lt_sconce_oil: [0, -4.6, 12.6], lt_lamp_hall: [0, -5, 12.6] };
  const LANTERNS = { lt_lantern_barn: { top: [0, -4, 12.4], pivot: [0, -4, 17.6] }, lt_lantern_ship: { top: [0, -5, 15.4], pivot: [0, -5, 18] } };

  // a variant of a W2a piece: its meta (the extra states and their light), the build round the W2a build
  function variant(base, label, more, anim, lightStates, build) {
    const pc = FH.PIECES[base]; if (!pc) return;
    const x = pc.extra || {}, light = x.light ? Object.assign({}, x.light, { state: Object.assign({}, x.light.state || {}, lightStates) }) : null;
    const name = "lx_" + base.slice(3);
    K.def(L, name, Object.assign({}, x, { label: (x.label || pc.label) + label, states: pc.states.concat(more), anim: Object.assign({}, pc.anim || {}, anim), light, variantOf: base,
      tags: (x.tags || []).concat(["variant"]), set: "lights" }), (S, st, C) => build(S, st, C, pc));
  }
  const pass = (S, st, C, pc) => pc.build(S, st, C);

  // ---- candles: snuffed (the flame out, a grey wisp curling up from each wick, thinning over 3 frames; then "out")
  for (const [base, wicks] of Object.entries(CANDLES)) variant(base, " (snuff)", SNUFF, { snuffed: { frames: SNUFF, fps: 4, loop: false, then: "out" } }, { snuffed: { emits: false, intensity: 0 } }, (S, st, C, pc) => {
    if (!SNUFF.includes(st)) return pass(S, st, C, pc);
    pc.build(S, "out", Object.assign({}, C, { state: "out", frame: 0 }));
    const f = num(st);
    wicks.forEach(([wx, wy, wz], i) => wisp(S, wx, wy, wz, f + i, { fade: f }));
  });

  // ---- oil lamps: smoking (the wick up too high: the flame drawn lit, a dark sooty wisp from the chimney, 3 frames)
  for (const [base, top] of Object.entries(LAMPS)) variant(base, " (smoking)", SMOKE, { smoking: { frames: SMOKE, fps: 5 } }, { smoking: { intensity: 0.9, color: [1.2, 0.86, 0.5], flicker: { amount: 0.22, speed: 1.4, jitter: 1.2 } } }, (S, st, C, pc) => {
    if (!SMOKE.includes(st)) return pass(S, st, C, pc);
    const f = num(st), lit = f ? "lit" + f : "lit";
    pc.build(S, lit, Object.assign({}, C, { state: lit, frame: f }));
    wisp(S, top[0], top[1], top[2], f, { dark: true });
  });

  // ---- lanterns: swinging (carried: lit, the whole lantern turned about its bail's top by a swaying angle, 4 frames) and
  // smoking. The model is turned by wrapping the scene's add (every shape: the turned shape; textures read back in the
  // lantern's own frame) and its billboards (the flame moves with it)
  const SWAY = [0, 0.16, 0, -0.16];
  function swung(S, ang, pv, fn) {
    const add0 = S.add, bill0 = S.bill, c = cos(ang), s = sin(ang);
    const inv = (x, y, z) => { const a = x - pv[0], d = z - pv[2]; return [a * c - d * s + pv[0], y, a * s + d * c + pv[2]]; };   // (S.turned's inverse about y)
    const fwd = (x, y, z) => { const a = x - pv[0], d = z - pv[2]; return [a * c + d * s + pv[0], y, -a * s + d * c + pv[2]]; };
    S.add = (sh, m, o) => add0(S.turned(sh, "y", pv, ang), m, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C) => { const p = inv(x, y, z); return o.tex(p[0], p[1], p[2], n, C); } }) : o);
    S.bill = (x, y, z, w, h, f2, o) => { const p = fwd(x, y, z); return bill0(p[0], p[1], p[2], w, h, f2, o); };
    try { fn(); } finally { S.add = add0; S.bill = bill0; }
  }
  for (const [base, g] of Object.entries(LANTERNS)) variant(base, " (swinging, smoking)", SWING.concat(SMOKE), { swinging: { frames: SWING, fps: 3 }, smoking: { frames: SMOKE, fps: 5 } },
    { swinging: { carried: { sway: 3, period: 1.3 } }, smoking: { intensity: 0.9, color: [1.2, 0.86, 0.5], flicker: { amount: 0.22, speed: 1.4, jitter: 1.2 } } }, (S, st, C, pc) => {
      if (SMOKE.includes(st)) { const f = num(st), lit = f ? "lit" + f : "lit"; pc.build(S, lit, Object.assign({}, C, { state: lit, frame: f })); wisp(S, g.top[0], g.top[1], g.top[2], f, { dark: true }); return; }
      if (!SWING.includes(st)) return pass(S, st, C, pc);
      const f = num(st), lit = f ? "lit" + f : "lit";
      swung(S, SWAY[f & 3], g.pivot, () => pc.build(S, lit, Object.assign({}, C, { state: lit, frame: f })));
    });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
