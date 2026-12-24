// Asset wave W1, batch 2 — the props of the front hall, the living room's sewing corner and walls, the washroom cupboard
// and the back door (art3d/interior3d-props.js), remodelled on the W1 kit (art3d/remodel3d.js): the boot bench, the hat and
// coat pegs, the lucky horseshoe, the family portrait, Grandma's oval portrait, the pressed flowers, the yarn basket, the
// needle case, the needles, the tomato pincushion, the yarn shelves, Patches' window cushion, the cupboard and the back
// door. 8 rotations, re-rendered free scale (the old props scaled in whole steps), recolour by region, both styles.
// Model coordinates as batch 1 (art3d/remodel-house3d.js); a prop's own pixel (x, y) sits at screen (x − ax, y − ay).
(function (root) {
  "use strict";
  const V = root.Village || {}, RM = V.Remodel;
  if (!RM) { console.warn("remodel-props-a3d: needs art3d/remodel3d.js"); return; }
  const B = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const only = (...cs) => { const s = new Set(cs); return (c) => s.has(c); };

  // ---- the boot bench: a pine bench, GrandPip's tall boots and Mom's lace-ups on the floor, Pip's little ones on the seat
  RM.def("bootBench", { src: "props", w: 32, d: 9, solid: { x0: -15, y0: -9, x1: 15, y1: 0 }, meta: { cat: "seating" }, build(S) {
    for (const x of [-14, 12]) for (const y of [-2, -9]) S.box(x, x + 2, y, y + 2, 0, 14, "pine", { part: "leg", grain: "z" });
    S.box(-16, 16, -9, 0, 14, 17, "pine", { part: "seat", grain: "x" });
    for (const [x, w, h, m] of [[-11, 4, 10, "leather"], [-5, 4, 10, "leather"], [2, 3, 6, "felt"], [7, 3, 6, "felt"]]) { S.box(x, x + w, -3, -0.6, 0, h, m, { part: "boot" + x }); S.box(x + w, x + w + 3, -3, -0.6, 0, 1.6, m, { part: "boot" + x }); }
    for (const x of [5, 10]) S.box(x, x + 3, -4, -2, 17, 21, "mud", { part: "little" + x });
  } });

  // ---- the hat and coat pegs: GrandPip's good hat and Sunday coat, Mom's shawl and bonnet; "pip": his burlap coat, straw hat
  const SHAWL = only("#f2a0a8", "#c8606e", "#e2707a"), BURLAP = only("#e8c88e", "#c69c62", "#8f6b4f", "#5e4342", "#a8834f");
  RM.def("coatPegs", { src: "props", w: 38, d: 4, meta: { cat: "decor" }, build(S, st, C, K) {
    S.box(-19, 19, -4, -3, 30, 34, "walnut", { part: "board", grain: "x" });
    for (const x of [-15, -6, 5, 14]) S.box(x, x + 2, -3, -1, 30, 32, "walnut", { part: "peg" });
    K.plate(B(-11, -32, 1, -4), -1, 1.4, "navy", { part: "coat" });
    K.plate(B(-3, -32, 15, -14), -0.3, 0.6, "rose", { part: "shawl", keep: SHAWL });
    S.ell(6.5, -1.6, 31.4, 4.5, 2, 3, "linen", { part: "bonnet" });
    S.ell(-14, -2, 32.6, 4, 2.4, 3.2, "felt", { part: "hat" });
    S.cyl(-14, -2, 6.5, 27.4, 28.2, "felt", { ry: 3, part: "brim" });
    if (st === "pip") {
      K.plate(B(9, -31, 19, -12), -0.6, 1, "flax", { part: "pipcoat", keep: BURLAP });
      S.ell(15, -1.4, 31.4, 2.5, 1.6, 2.4, "wicker", { part: "straw" });
      S.cyl(15, -1.4, 4.6, 28.6, 29.2, "wicker", { ry: 2, part: "straw" });
    }
  } });

  // ---- the lucky horseshoe over the back door (points up, so the luck stays in)
  RM.def("horseshoe", { src: "props", w: 10, d: 1, meta: { cat: "decor" }, build(S, st, C, K) {
    K.plate(B(-5, -10, 6, 1), 1, 1, "iron", { part: "shoe" });
  } });

  // ---- the pictures on the living-room walls: the family portrait (gold frame), Grandma's oval likeness, the pressed flowers
  RM.def("familyPortrait", { src: "props", w: 30, d: 2, meta: { cat: "decor" }, build(S, st, C, K) { K.plate(B(-15, -23, 15, 1), 1, 1.6, "gold", { part: "frame" }); } });
  RM.def("grandmaPortrait", { src: "props", w: 14, d: 2, meta: { cat: "decor" }, build(S, st, C, K) { K.plate(B(-7, -16, 7, 1), 1, 1.4, "gold", { part: "frame" }); } });
  RM.def("pressedFlowers", { src: "props", w: 16, d: 2, meta: { cat: "decor" }, build(S, st, C, K) { K.plate(B(-8, -19, 8, 1), 1, 1.4, "walnut", { part: "frame" }); } });

  // ---- the yarn basket: a woven willow basket with a rolled rim and a gingham bow; some / full of balls of yarn
  const BASKET_SPOTS = [[7, 6], [15, 5], [22, 6], [11, 8], [19, 8], [25, 8], [3, 4], [9, 1], [17, 2], [24, 2], [13, -1], [20, -1]];
  RM.def("yarnBasket", { src: "props", w: 29, d: 9, solid: { x0: -13, y0: -9, x1: 13, y1: 0 }, meta: { cat: "decor" }, build(S, st, C, K) {
    S.vessel(0, -4.5, 14.5, 0, 12.5, "wicker", { ry: 4.5, t: 1.2, part: "basket", prof: (t) => 0.86 + 0.14 * t });
    for (const sx of [-15, 15]) S.ell(sx, -4.5, 12, 1.2, 1, 1.4, "wicker", { part: "handle" + sx });
    const lvl = String(st).split(":")[0], n = lvl === "full" ? 14 : lvl === "some" ? 5 : 0;
    for (let i = 0; i < Math.min(n, 12); i++) { const [x, y] = BASKET_SPOTS[i], sx = x + 5 - 17, sy = y + 4 + (n > 5 ? 0 : 3) - 29, yy = -4.5 + ((i * 7) % 5) - 2; S.ell(sx, yy, yy - sy, 4, 3.4, 3.6, K.matAt(sx, sy, "wool"), { part: "ball" + i }); }
    if (n > 12) { S.ell(8, -1, 11, 4, 3.4, 3.6, K.matAt(8, -12, "wool"), { part: "ball12" }); S.ell(12, 1, 6, 4, 3.4, 3.6, K.matAt(12, -5, "wool"), { part: "ball13" }); }
  } });

  // ---- the needle case: a hinged walnut box lined in red velvet; open: Mom's needles laid in it
  RM.def("needleCase", { src: "props", w: 16, d: 4, meta: { cat: "decor" }, build(S, st) {
    if (st === "open") { S.box(-8, 8, -4, 0, 0, 5, "walnut", { part: "box" }); S.box(-8, 8, -4.6, -3.6, 5, 11.4, "walnut", { part: "lid" }); }
    else { S.box(-8, 8, -4, 0, 0, 6, "walnut", { part: "box", r: 0.3 }); S.box(-2, 2, -0.2, 0.4, 2, 5, "brass", { part: "clasp" }); }
  } });

  // ---- the needles (a crossed pair of the tier's needles, lying on the table), one state per tier
  RM.def("needles", { src: "props", w: 12, d: 11, meta: { cat: "decor" }, build(S, st, C, K) {
    S.rod([-5, -10.3, 0.7], [4, -0.3, 0.7], 0.55, "wood", { part: "n1" }); S.rod([4, -9.5, 1.5], [-5, 0.5, 1.5], 0.55, "wood", { part: "n2" });
    S.ell(-4.5, -9.5, 1, 1.6, 1.6, 1, K.matAt(-4.5, -10.5, "red"), { part: "k1" }); S.ell(4.5, -8.7, 1.8, 1.6, 1.6, 1, K.matAt(4.5, -10.5, "red"), { part: "k2" });
  } });

  // ---- the tomato pincushion
  RM.def("pincushion", { src: "props", w: 8, d: 5, meta: { cat: "decor" }, build(S) {
    S.ell(0.5, -0.8, 2.2, 4, 2, 2.2, "apple", { part: "tomato" });
    S.ell(0.3, -1, 4.4, 1.2, 1, 0.6, "leaf", { part: "top" });
  } });

  // ---- the yarn shelves: two pine shelves on iron brackets; filling / full: balls of yarn in a row, skeins at the end
  RM.def("yarnShelves", { src: "props", w: 40, d: 6, lift: 2, meta: { cat: "storage" }, build(S, st, C, K) {
    for (const z of [2, 18]) S.box(-20, 20, -6, 0, z, z + 2, "pine", { part: "shelf" + z, grain: "x" });
    for (const [x0, y0] of [[-16, -2], [14, -2], [-16, -18], [14, -18]]) K.plate(B(x0, y0, x0 + 3, y0 + 3), -1, 0.8, "iron", { part: "bracket" });
    const lvl = String(st).split(":")[0], n = lvl === "full" ? 6 : lvl === "filling" ? 3 : 0;
    for (const [row, z] of [[0, 24], [1, 8]]) for (let i = 0; i < n; i++) { const sx = 2 + i * 5.4 + (row ? 1 : 0) + 5 - 21, sy = row ? -11 : -27; S.ell(sx, sy + z, z, 3.8, 3, 3.8, K.matAt(sx, sy, "wool"), { part: "ball" + row + i }); }
    if (lvl === "full") { K.plate(B(18, -29, 21, -21), 0.5, 0.6, "plum", { part: "skein1" }); K.plate(B(18, -13, 21, -5), 0.5, 0.6, "rose", { part: "skein2" }); }
  } });

  // ---- Patches' window cushion: a plump patchwork cushion, a dent where she sleeps, a tassel at each corner
  RM.def("windowCushion", { src: "props", w: 26, d: 8, meta: { cat: "decor" }, build(S) {
    S.box(-13, 13, -8, 0, 0, 3.2, "rose", { part: "cushion", r: 1.4 });
  } });

  // ---- the washroom cupboard: an oak cupboard with a panelled door; folded cloths and a bottle on top
  RM.def("cupboard", { src: "props", w: 18, d: 8, solid: { x0: -9, y0: -8, x1: 9, y1: 0 }, meta: { cat: "storage" }, build(S) {
    for (const x of [-8, 6]) for (const y of [-2, -8]) S.box(x, x + 2, y, y + 2, 0, 2, "oak", { part: "foot" });
    S.box(-9, 9, -8, 0, 2, 3, "oak", { part: "plinth" });
    S.box(-9, 9, -8, 0, 3, 23, "oak", { part: "body", grain: "z" });
    S.box(-6, 0, -6, -4, 23, 25, "linen", { part: "cloths" });
    S.cyl(2.5, -3, 1.5, 23, 27, "glass", { part: "bottle" });
  } });

  // ---- the back door: a ledged plank door in its oak frame, strap hinges, a wooden latch; open: the yard beyond, the leaf
  // swung in against the jamb
  RM.def("backDoor", { src: "props", w: 32, d: 3, meta: { cat: "decor" }, build(S, st) {
    for (const x of [-16, 12]) S.box(x, x + 4, -2, 0, 0, 61, "oak", { part: "jamb" + x, grain: "z" });
    S.box(-16, 16, -2, 0, 57, 61, "oak", { part: "head", grain: "x" });
    if (st === "open") { S.box(-12, 12, -2.5, -1.8, 0, 57, "plank", { part: "yard", flat: true }); S.box(-12, -7, -2, 0, 1, 57, "plank", { part: "leaf", grain: "z" }); }
    else { S.box(-12, 12, -2, -1, 1, 57, "plank", { part: "leaf", grain: "z" }); S.box(4, 11, -1, 0, 28, 30, "oak", { part: "latch" }); }
  } });

  RM.batch("props-a", ["bootBench", "coatPegs", "horseshoe", "familyPortrait", "grandmaPortrait", "pressedFlowers", "yarnBasket", "needleCase", "needles", "pincushion", "yarnShelves", "windowCushion", "cupboard", "backDoor"]);
})(typeof window !== "undefined" ? window : globalThis);
