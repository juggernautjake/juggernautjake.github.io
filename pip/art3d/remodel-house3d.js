// Asset wave W1, batch 1 — the house kit's one-view recipes (art3d/interior3d.js, interior3d-rooms.js), remodelled on the
// W1 kit (art3d/remodel3d.js: a model on the home library's voxel engine wearing the old S view as its skin): Pip's rug,
// Grandma's jewellery box, the vase of flowers, the landing's night-light, Pip's bedside table, desk and desk chair, the
// clothes pegs, the trophy shelf, his three crayon drawings, the rocking horse, the pennant, the lake painting and his cap
// on its peg. 8 rotations, re-rendered free scale, recolour by region, both styles; S at scale 1 is the old sprite.
// Model coordinates: x across from the anchor, y toward the front (the front edge on y = 0), z up; a recipe's row r and
// column c (its own world px) sit at screen (c − ax, r − ay), and a surface point shows at screen (x, y − z).
(function (root) {
  "use strict";
  const V = root.Village || {}, RM = V.Remodel;
  if (!RM) { console.warn("remodel-house3d: needs art3d/remodel3d.js"); return; }
  const { sin, PI, abs, sqrt, max } = Math;
  const B = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });

  // ---- Pip's rug: the storm scene's braided rag rug (rings of rust, mustard and blue), flat on the floor
  RM.def("rug_pip", { src: "recipe", w: 46, d: 24, meta: { cat: "rugs" }, build(S) {
    S.cyl(0, -12.5, 23, 0, 0.6, "rust", { ry: 12, part: "rug", flat: true });
  } });

  // ---- Grandma's jewellery box: red lacquer, brass corners and clasp; open: the lid up, blue velvet, the locket
  RM.def("jewellery_box", { src: "recipe", w: 12, d: 5, meta: { cat: "decor" }, build(S, st) {
    if (st === "open") {
      S.box(-6, 6, -4, 0, 0, 6, "lacquer", { part: "box" });
      S.box(-6, 6, -4.6, -3.6, 5, 14, "lacquer", { part: "lid" });
    } else {
      S.box(-6, 6, -5, 0, 0, 7, "lacquer", { part: "box", r: 0.4 });
      for (const x of [-6, 4.5]) S.box(x, x + 1.5, -0.3, 0.2, 0, 7, "brass", { part: "corner" });
    }
  } });

  // ---- the vase of flowers: a blue-glazed jug, wildflowers on their stems
  const FLOWERS = [[4, 3, -1], [9, 1, -2.5], [14, 4, 0.5], [6, 6, 1], [12, 7, -1.5], [2, 8, 0], [16, 9, -0.5]];
  RM.def("vase_flowers", { src: "recipe", w: 11, d: 10, meta: { cat: "decor" }, build(S, st, C, K) {
    const cy = -5;
    S.cyl(0, cy, 5.2, 0, 10.5, "blue", { part: "vase", prof: (t) => (t < 0.45 ? 0.85 + 0.15 * sin(PI * (t / 0.45) * 0.9) : t < 0.8 ? 1 - (t - 0.45) * 1.3 : 0.55 + (t - 0.8) * 0.9) });
    for (const [fx, fy, dy] of FLOWERS) {
      const x = fx - 9, y = cy + dy, z = y - (fy - 24);
      S.rod([0, cy, 9], [x, y, z - 1], 0.35, "leaf", { part: "stem" });
      S.ell(x, y, z, 1.9, 0.9, 1.6, K.matAt(fx - 9, fy - 24, "linen"), { part: "bloom" + fx });
    }
  } });

  // ---- the night-light: a stub of candle in a glass chimney on a pierced tin sconce (lit / out)
  RM.def("night_light", { src: "recipe", w: 10, d: 5, lift: 2, meta: { cat: "lights" }, build(S, st, C, K) {
    K.plate(B(-4, -23, 4, -2), -4, 1, "iron", { part: "plate" });
    S.box(-5, 5, -2.5, 0, 2, 3, "iron", { part: "tray" });
    S.cyl(0, -2.4, 2.4, 3, 13, "glass", { part: "glass" });
  } });

  // ---- Pip's bedside table (rooms.js): a drawer with a brass knob, slim legs; the candle in its brass dish, the sealed letter
  // stood up, the Emberheart Pendant on its little stand
  RM.def("bedside_table", { src: "recipe", w: 18, d: 12, solid: { x0: -9, y0: -12, x1: 9, y1: 0 }, meta: { cat: "table" }, build(S, st, C, K) {
    for (const x of [-8, 6]) for (const y of [-2, -12]) S.box(x, x + 2, y, y + 2, 0, 14, "wood", { part: "leg", grain: "z" });
    S.box(-9, 9, -12, 0, 13, 20, "woodL", { part: "top", grain: "x" });
    S.ell(1, 0.2, 16.5, 1.1, 0.8, 1.1, "brass", { part: "knob" });
    S.box(-1.5, 3.5, -5.6, -5, 20, 26, "paper", { part: "letter" });
    S.box(3.5, 8.8, -5, -3, 20, 21.6, "wood", { part: "stand" });
    S.box(5.5, 6.7, -4.5, -3.5, 21.6, 30.5, "wood", { part: "stand" });
    S.box(3.5, 8.5, -4.5, -3.5, 30.5, 31.5, "wood", { part: "stand" });
    S.ell(6, -2.9, 26.3, 1.7, 0.6, 2, "brass", { part: "pendant" });
    S.cyl(-4.5, -4.4, 3.8, 20, 20.8, "brass", { ry: 1.8, part: "dish" });
    S.cyl(-4.5, -4.4, 1.5, 20.8, 31.8, "cream", { part: "candle" });
    K.bill(-4.5, -4.4, 31.8, B(-8, -44, -1, -35));
  } });

  // ---- Pip's desk (rooms.js, the storm scene's): books lying in a stack and one standing, the rolled and the spread maps,
  // the inkpot and quill, the tall oil lamp (lit / out); its drawer and legs
  RM.def("desk", { src: "recipe", w: 44, d: 16, solid: { x0: -22, y0: -16, x1: 22, y1: 0 }, meta: { cat: "table" }, build(S) {
    for (const x of [-22, 18]) for (const y of [-3, -16]) S.box(x, x + 4, y, y + 3, 0, 16, "wood", { part: "leg", grain: "z" });
    S.box(-22, 22, -16, 0, 15, 22, "woodL", { part: "top", grain: "x" });
    S.ell(0, 0.2, 18.5, 1.1, 0.8, 1.1, "brass", { part: "knob" });
    S.box(-18, 18, -1, 0, 4.5, 6, "wood", { part: "rail", grain: "x" });
    S.box(-20, -10, -10, -3.6, 22, 24.4, "red", { part: "book1" });
    S.box(-20, -11, -10, -3.6, 24.4, 26.8, "blue", { part: "book2" });
    S.box(-20, -11.5, -10, -3.6, 26.8, 29.2, "sage", { part: "book3" });
    S.box(-9.5, -7.2, -8, -4, 22, 33, "mustard", { part: "book4" });
    S.cylX(-12.6, 23.2, 1.2, -6, 6, "paper", { part: "map" });
    S.box(10, 13, -8, -6, 22, 26, "glassDk", { part: "ink" });
    S.box(10.6, 12.4, -7.6, -6.4, 26, 27, "glassDk", { part: "ink" });
    S.rod([11.6, -7, 25.4], [15, -7, 34], 0.5, "china", { part: "quill" });
    S.box(15, 21, -9, -6, 22, 24, "brass", { part: "lamp" });
    S.ell(18, -7.5, 24.5, 2.8, 2.2, 2.2, "brass", { part: "lamp" });
    S.cyl(18, -7.5, 1.6, 26.5, 34.5, "glass", { part: "chimney" });
  } });

  // ---- the desk chair, from behind (he sits facing the desk): the arched top rail, three spindles, the seat, the legs
  RM.def("desk_chair", { src: "recipe", w: 14, d: 12, solid: { x0: -7, y0: -12, x1: 7, y1: 0 }, meta: { cat: "seating" }, build(S, st, C, K) {
    const { Box } = K.shapes;
    for (const x of [-7, 5]) for (const y of [-2, -12]) S.box(x, x + 2, y, y + 2, 0, 12, "pine", { part: "leg", grain: "z" });
    S.box(-7, 7, -12, 0, 12, 14, "pine", { part: "seat", grain: "x" });
    for (const x of [-7, 5]) S.box(x, x + 2, -1.6, 0, 14, 32, "pine", { part: "post", grain: "z" });
    const rail = Box(-7, 7, -1.6, 0, 28, 33.5);
    S.fn(rail.bb, (x, y, z, k) => max(rail.g(x, y, z, k), z - (31 + 2.2 * sin(PI * Math.min(1, Math.max(0, (x + 7) / 14))))), "pine", { part: "rail", grain: "x" });
    for (const x of [-2.4, 0.1, 2.6]) S.box(x - 0.6, x + 0.6, -1.2, -0.2, 14, 28.5, "pine", { part: "spindle" });
  } });

  // ---- the clothes pegs: a pegged board, his spare green tunic (belted), his lavender bandana, the red knitted cap
  RM.def("clothes_pegs", { src: "recipe", w: 42, d: 4, meta: { cat: "decor" }, build(S, st, C, K) {
    S.box(-21, 21, -3, -2, 32, 36, "wood", { part: "board", grain: "x" });
    for (const x of [-13, 0, 13]) S.ell(x, -1.2, 32, 1.6, 1.4, 1.6, "woodL", { part: "peg" });
    K.plate(B(-21, -32, -5, -7), -0.5, 1.4, "tunic", { part: "tunic" });
    K.plate(B(-4, -32, 4, -20), -0.8, 0.8, "bandana", { part: "bandana" });
    S.ell(13, -2.4, 24.6, 5.2, 2.2, 4.2, "cap", { part: "cap" });
    S.ell(13, -1.4, 31.2, 2, 1.6, 1.8, "cream", { part: "pom" });
  } });

  // ---- the trophy shelf: a board on two brackets; some: a pinecone, a feather in a jar, a blue pebble, a snail shell, the
  // blue prize ribbon hanging off the edge
  RM.def("trophy_shelf", { src: "recipe", w: 44, d: 3, lift: 6, meta: { cat: "decor" }, build(S, st, C, K) {
    S.box(-22, 22, -3, 0, 4, 7.5, "wood", { part: "shelf", grain: "x" });
    K.plate(B(-17, -4, -14, 0), -1.2, 1.2, "wood", { part: "bracket" });
    K.plate(B(15, -4, 18, 0), -1.2, 1.2, "wood", { part: "bracket2" });
    if (st === "some") {
      S.ell(-16.5, -1.8, 9.7, 2.8, 1.6, 3.6, "walnut", { part: "cone" });
      S.box(-10, -4, -2.4, -0.8, 7.5, 13.5, "glass", { part: "jar" });
      K.plate(B(-12, -24, -5, -14), -1.8, 0.6, "cap", { part: "feather" });
      S.ell(1, -1.6, 7.9, 2.6, 1.3, 1.2, "blue", { part: "pebble" });
      S.ell(15, -1.6, 9.4, 3.2, 1.4, 2.6, "cream", { part: "shell" });
      K.plate(B(5, -6, 11, 6), 0.6, 0.6, "blue", { part: "ribbon" });
    }
  } });

  // ---- his crayon drawings pinned to the wall: a sheet of paper (the dog-eared corner), the crayon picture, the red pin
  for (const nm of ["drawing_adventurer", "drawing_biscuit", "drawing_dragon"]) RM.def(nm, { src: "recipe", w: 22, d: 1, meta: { cat: "decor" }, build(S, st, C, K) {
    K.plate(B(-12, -24, 12, -1), 0, 0.8, "paper", { part: "paper" });
    S.ell(0, 0.3, 23.5, 1.3, 0.9, 1.3, "cap", { part: "pin" });
  } });

  // ---- the rocking horse: dappled, a red saddle, a yarn mane, on red rockers
  RM.def("wooden_horse", { src: "recipe", w: 24, d: 6, lift: 2.5, solid: { x0: -10, y0: -6, x1: 10, y1: 0 }, meta: { cat: "decor" }, build(S, st, C, K) {
    // (slim, as the old picture: thin rockers, one-pixel legs, a long low body; the head and mane cut from the old picture)
    for (const ry of [-3.4, -1.9]) for (let x = -12.5; x < 12.5; x += 0.5) { const t = (x + 0.25) / 12.5, zc = 1.2 - 2.2 * t * t; S.box(x, x + 0.6, ry - 0.35, ry + 0.35, zc - 0.45, zc + 0.45, "cap", { part: "rocker" + ry }); }
    for (const [x0, x1, y] of [[-6.4, -7, -1.9], [-4.2, -3.8, -3.4], [3.4, 3, -1.9], [5.6, 6.2, -3.4]]) S.rod([x0, y, 8.6], [x1, y, 1.6], 0.4, "linen", { part: "leg" });
    S.ell(-1, -2.65, 9.8, 8.2, 1.3, 2.3, "linen", { part: "body" });
    K.plate(B(5, -20, 12.5, -10), -1.8, 1.8, "linen", { part: "head" });
    S.box(-3.6, 1.6, -3.8, -1.6, 11.4, 12.6, "cap", { part: "saddle" });
    S.rod([-8.8, -2.7, 10.2], [-10.8, -2.7, 8], 0.55, "walnut", { part: "tail" });
  } });

  // ---- the pennant: red felt with a cream band and a star, on a dowel, hung from a nail by a string
  RM.def("pennant", { src: "recipe", w: 30, d: 2, meta: { cat: "decor" }, build(S, st, C, K) {
    // (as the old picture: the dowel x −15…−13, the felt from it to the point at +13, the string from the dowel's top up to the
    // nail over x −1.5 and down to the felt's far end)
    K.plate(B(-12, -15, 15, -2), -0.2, 0.6, "cap", { part: "felt" });
    S.cyl(-14, -0.7, 0.75, 0.4, 16.6, "wood", { part: "dowel" });
    S.rod([-13.6, -1, 16.2], [-1.5, -1, 19.4], 0.42, "cream", { part: "string" });
    S.rod([-1.5, -1, 19.4], [9.5, -1, 14.2], 0.42, "cream", { part: "string" });
    S.ell(-1.5, -1, 19.6, 0.9, 0.9, 0.9, "brass", { part: "nail" });
  } });

  // ---- the lake painting in its gold frame
  RM.def("painting_lake", { src: "recipe", w: 20, d: 2, meta: { cat: "decor" }, build(S, st, C, K) {
    K.plate(B(-11, -16, 11, 0), 0, 1.4, "brass", { part: "frame" });
  } });

  // ---- his red knitted cap on its peg
  RM.def("cap_peg", { src: "recipe", w: 8, d: 4, meta: { cat: "decor" }, build(S) {
    S.box(-1.2, 1.2, -2.8, -2, 8.8, 11, "woodL", { part: "peg" });
    S.ell(0, -2, 4, 4, 2, 3.3, "cap", { part: "cap" });
    S.ell(0, -1.6, 8.4, 1.3, 1.2, 1.3, "cream", { part: "pom" });
  } });

  RM.batch("house", ["rug_pip", "jewellery_box", "vase_flowers", "night_light", "bedside_table", "desk", "desk_chair", "clothes_pegs", "trophy_shelf", "drawing_adventurer", "drawing_biscuit", "drawing_dragon", "wooden_horse", "pennant", "painting_lake", "cap_peg"]);
})(typeof window !== "undefined" ? window : globalThis);
