// Asset wave W1, batch 3 — the kitchen's props (art3d/interior3d-props.js), remodelled on the W1 kit (art3d/remodel3d.js):
// the herb beam, the apple barrel, the milk pail, the painted plate, Mom's mixing bowl, whisk, cutting board, skillet, stew
// pot and porridge pot, the ladle, the bread dough, the pie tin and the preserve jar. Round bodies (o.fixed) keep the old
// view's shape and light from every side, as a round thing does; handles, spouts, spoons and lids-to-one-side turn with
// the piece. 8 rotations, re-rendered free scale, recolour by region, both styles.
// Model coordinates as batch 1 (art3d/remodel-house3d.js); a prop's own pixel (x, y) sits at screen (x − ax, y − ay).
(function (root) {
  "use strict";
  const V = root.Village || {}, RM = V.Remodel;
  if (!RM) { console.warn("remodel-kitchen3d: needs art3d/remodel3d.js"); return; }
  const { sin, cos, PI } = Math;
  const B = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const F = { fixed: true };

  // ---- the herb beam: an oak beam overhead, bunches of sage and lavender, a garlic braid, a string of red peppers
  RM.def("herbBeam", { src: "props", w: 50, d: 4, lift: 17, meta: { cat: "kitchen" }, build(S, st, C, K) {
    S.box(-25, 25, -2, 0, -1, 3, "oak", { part: "beam", grain: "x" });
    for (const [x0, x1, y1, dep, m] of [[-25, -15, 16, 1.6, "sage"], [-14, -8, 16, 1.4, "plum"], [-5, 3, 17, 2.6, "linen"], [4, 10, 17, 1.6, "apple"], [12, 20, 14, 1.6, "leaf"], [19, 25, 12, 1.4, "mustard"]]) K.plate(B(x0, 1, x1, y1), -1, dep, m, { part: "bunch" + x0 });
  } });

  // ---- the apple barrel: oak staves, iron hoops, apples heaped in the top (full / low)
  RM.def("appleBarrel", { src: "props", w: 20, d: 6, solid: { x0: -9, y0: -6, x1: 9, y1: 0 }, meta: { cat: "kitchen" }, build(S) {
    S.cyl(0, -3, 10.5, 0, 18, "oak", Object.assign({ ry: 3, part: "barrel", prof: (t) => (9 + 1.5 * sin(PI * t)) / 10.5 }, F));
  } });

  // ---- the milk pail: a tin pail (full / empty) with its bail handle and wooden grip
  RM.def("milkPail", { src: "props", w: 11, d: 4, solid: { x0: -5, y0: -4, x1: 5, y1: 0 }, meta: { cat: "kitchen" }, build(S) {
    S.cyl(0, -1.6, 5.2, 0, 9.4, "tin", Object.assign({ ry: 1.6, part: "pail", prof: (t) => 0.76 + 0.24 * t }, F));
    for (let i = 0; i < 10; i++) { const a0 = PI * i / 10, a1 = PI * (i + 1) / 10; S.rod([-cos(a0) * 5.5, -1.6, 9.4 + sin(a0) * 4], [-cos(a1) * 5.5, -1.6, 9.4 + sin(a1) * 4], 0.4, "iron", { part: "bail" }); }
    S.cylX(-1.6, 13.6, 0.6, -1.5, 1.5, "oak", { part: "grip" });
  } });

  // ---- the painted plate on the kitchen wall: blue tulips on cream
  RM.def("paintedPlate", { src: "props", w: 13, d: 1, meta: { cat: "decor" }, build(S, st, C, K) { K.plate(B(-7, -13, 7, 1), 1, 1, "china", { part: "plate" }); } });

  // ---- Mom's yellowware mixing bowl (empty / batter, a wooden spoon in it)
  RM.def("mixingBowl", { src: "props", w: 14, d: 5, meta: { cat: "kitchen" }, build(S, st) {
    S.vessel(0, -2.4, 7, 0, 3.1, "mustard", Object.assign({ ry: 2.4, t: 0.8, part: "bowl", prof: (t) => 0.5 + 0.5 * t }, F));
    if (st === "batter") S.rod([2, -2.4, 4.6], [5, -2.4, 7.6], 0.45, "oak", { part: "spoon" });
  } });

  // ---- the whisk (lying on the counter): a turned handle, the wire cage
  RM.def("whisk", { src: "props", w: 5, d: 13, meta: { cat: "kitchen" }, build(S) {
    S.cylY(0, 0.8, 0.9, -4.5, 1, "oak", { part: "handle" });
    for (const dx of [-1.2, 0, 1.2]) S.rod([0, -4.2, 0.8], [dx, -7, 1.4], 0.25, "tin", { part: "wire" });
    S.ell(0, -8.5, 1.5, 2.4, 2.4, 1.4, "tin", { part: "cage" });
  } });

  // ---- the cutting board: a pine board with a handle, the knife; carrots, onion and greens (chopped / whole)
  RM.def("cuttingBoard", { src: "props", w: 24, d: 7, meta: { cat: "kitchen" }, build(S, st, C, K) {
    S.box(-12, 10, -7, 0, 0, 2, "pine", { part: "board", grain: "x" });
    S.box(10, 12, -5, -3, 0, 2, "pine", { part: "tab" });
    S.box(-10, -3, 0, 1, 2, 2.6, "tin", { part: "blade" }); S.box(-3, 1, 0, 1, 2, 2.8, "walnut", { part: "knife" });
    if (st === "whole") { S.cylX(-3.5, 3, 1, -9, 0, "rust", { part: "carrot" }); S.ell(4, -3, 3, 2.5, 2, 2, "linen", { part: "onion" }); }
  } });

  // ---- the cast-iron skillet: empty, pancakes, fried chicken or cornbread in it; the handle out to the right
  RM.def("skillet", { src: "props", w: 15, d: 5, meta: { cat: "kitchen" }, build(S) {
    S.vessel(-1, -2.5, 7.5, 0, 2, "iron", Object.assign({ ry: 2.5, t: 0.9, f: 0.7, part: "pan" }, F));
    S.box(6, 11, -3.4, -1.6, 1.2, 2, "iron", { part: "handle" });
  } });

  // ---- the stew pot and the porridge pot: a black iron pot simmering (two frames: the bubbles move), its lugs; a wisp of
  // steam; the porridge's spoon
  const pot = (name, spoon) => RM.def(name, { src: "props", w: 15, d: 5, meta: { cat: "kitchen" }, build(S, st, C, K) {
    S.cyl(0, -2.4, 7.5, 0, 7.6, "iron", Object.assign({ ry: 2.4, part: "pot" }, F));
    for (const x of [-8.6, 8.6]) S.ell(x, -2.4, 5.4, 1.1, 0.9, 0.9, "iron", { part: "lug" + x });
    K.bill(0, -2.4, 7.6, B(-6, -15, 6, -11), { glow: false, bias: 2 });
    if (spoon) S.rod([3, -2.4, 7.6], [7, -2.4, 11.6], 0.45, "oak", { part: "spoon" });
  } });
  pot("stewPot", false); pot("porridgePot", true);

  // ---- the ladle (lying on the counter): the tin handle, the bowl
  RM.def("ladle", { src: "props", w: 7, d: 17, meta: { cat: "kitchen" }, build(S) {
    S.rod([1, -16.4, 0.6], [0, -4.4, 0.6], 0.5, "tin", { part: "handle" });
    S.vessel(0, -1.6, 3.4, 0, 1.4, "tin", { ry: 2.4, t: 0.6, part: "bowl" });
  } });

  // ---- the bread dough: a ball, kneaded flat, shaped into a loaf, baked
  RM.def("breadDough", { src: "props", w: 14, d: 6, meta: { cat: "kitchen" }, build(S, st) {
    if (st === "ball") S.ell(0, -0.9, 2.6, 5, 2.8, 2.6, "dough", { part: "dough" });
    else if (st === "kneaded") S.ell(0, -1.2, 1.8, 7, 2.4, 1.8, "dough", { part: "dough" });
    else S.ell(0, -1.2, 2.3, 7, 2.6, 2.3, st === "baked" ? "crust" : "dough", { part: "dough" });
  } });

  // ---- the pie tin: the crust, filled with cherries, baked
  RM.def("pieTin", { src: "props", w: 17, d: 6, meta: { cat: "kitchen" }, build(S) {
    S.cyl(0, -2.6, 8.5, 0, 1.5, "tin", Object.assign({ ry: 3.1, part: "pie" }, F));
  } });

  // ---- the preserve jar: empty, filled with jam, sealed under a gingham cap
  RM.def("preserveJar", { src: "props", w: 6, d: 3, meta: { cat: "kitchen" }, build(S, st) {
    S.cyl(0, -1, 3, 0, 8, "glass", Object.assign({ ry: 1.1, part: "jar" }, F));
    S.cyl(0, -1, 2, 8, 9, "glass", Object.assign({ ry: 0.8, part: "neck" }, F));
    if (st === "sealed") S.cyl(0, -1, 4, 8.6, 11, "red", Object.assign({ ry: 1.2, part: "cap" }, F));
  } });

  RM.batch("kitchen", ["herbBeam", "appleBarrel", "milkPail", "paintedPlate", "mixingBowl", "whisk", "cuttingBoard", "skillet", "stewPot", "porridgePot", "ladle", "breadDough", "pieTin", "preserveJar"]);
})(typeof window !== "undefined" ? window : globalThis);
