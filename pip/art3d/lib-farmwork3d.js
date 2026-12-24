// Asset gaps, CATALOGUE B.4 "Kitchen" and "Work and craft" (2026-10-05): the farmhouse's working furniture, beside the W2/W3
// libraries: the BAKER'S RACK, a COAL SCUTTLE, the WATER BENCH with its buckets and dipper, an APPLE PEELER clamped to a board,
// the CHEESE PRESS, the WASHTUB AND WASHBOARD on a bench (wash day: suds / empty), the MANGLE (wringer), SAD IRONS on their
// trivet, the IRONING BOARD (a shirt on it, or bare), the MEAT SAFE (pierced-tin panels), the CREAM SEPARATOR (cranking: 3
// frames); the QUILTING FRAME (the quilt grows: started / half / nearly done), the YARN WINDER (swift; turning ×3), a
// NIDDY-NODDY, the CARDING PADDLES with wool, the COBBLER'S BENCH, the CARPENTER'S WORKBENCH with its vise, and the
// CANDLE-DIPPING RACK (tapers drying). Models on the home library's voxel engine through the wave kit (art3d/lib-kit3d.js):
// 8 rotations, free scale, recolour by region with presets, states, NPC work spots (meta.useAt), both styles (registered here).
// Scale (tools/house-interior.md §2): Pip ≈ 30, a table top 16, a chair seat 10. Period (§14): an 1890s prairie farmhouse.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-farmwork3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "farmwork";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  const addPal = (o) => { for (const [k, r] of Object.entries(o)) if (r && !P[k]) P[k] = r; };
  addPal({
    pineW: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"], tinPierce: ["#e4e8f0", "#b8c0cc", "#8c96a6", "#5e6676"], suds: ["#ffffff", "#f2f6fa", "#d4e0ea", "#a8b8c8"],
    greyWater: ["#c8dae4", "#9ab8c8", "#6e90a4", "#4c6a7e"], cheeseCloth: ["#fffaf0", "#f2ead4", "#d4c6a6", "#a8987a"], ironCast: ["#7a7886", "#54525e", "#3a3844", "#24222c"],
    redPaint: ["#d8806a", "#b05a46", "#843e32", "#55241e"], greenPaint: ["#a8d0c0", "#80b0a0", "#5a8a7c", "#3c6058"], shirt: ["#fffaf2", "#f2ecdc", "#d4c8b0", "#a49880"],
    quiltRed: ["#ec8c84", "#d46a64", "#a84a4a", "#743234"], quiltBlue: ["#a4bcec", "#7a9ad8", "#5470b0", "#3a4e80"], quiltGold: ["#fae09c", "#f0c878", "#c89a50", "#8e6c34"],
    quiltCream: ["#fff8e6", "#f2e4c4", "#d6c49e", "#a8946e"], wool: FH.PAL3.wool, fleece: FH.PAL3.fleece, leather: FH.PAL3.leather, tallow: ["#fffbea", "#f4ecd2", "#d8cca8", "#a89a76"],
    yarnB: ["#b4c8ec", "#7a98d0", "#56709e", "#3a4c70"], appleR: FH.PAL3.apple, peel: ["#ffd8a0", "#f0b070", "#c88848", "#8c5a28"], steelF: ["#eef2f8", "#c2c8d4", "#8e96a6", "#5c6272"],
  });
  for (const [k, r] of Object.entries(P)) if (r && !FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Kitchen", set: "farm work", mount: "floor", solid: true }, meta), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;
  const H = K.hash;
  const legs = (S, x0, x1, y0, y1, z, m, r = 0.6, part = "leg") => { for (const x of [x0, x1]) for (const y of [y0, y1]) S.box(x - r, x + r, y - r, y + r, 0, z, m, { part: part + x + y, grain: "z" }); };

  // ================================================================================================= THE KITCHEN
  // the baker's rack: a tall pine rack of four slatted shelves; loaves cooling, pie tins, a crock (full) / bare
  def("kt_bakers_rack", { label: "Baker's rack", w: 20, d: 8, states: ["full", "bare"], h: 40, surface: { z: 1 }, tags: ["baker's rack", "shelves", "bread", "pies", "cooling", "kitchen"],
    regionMap: { pineW: "wood", crust: "contents", tin: "metal", crock: "ceramic" }, palettes: { "painted green": { wood: "#80b0a0" }, "walnut": { wood: "#84502e" }, "iron rack": { wood: "#54525e" } } }, (S, st) => {
    const cy = -4;
    for (const x of [-9.4, 9.4]) for (const y of [cy - 3.4, cy + 3.4]) S.box(x - 0.6, x + 0.6, y - 0.6, y + 0.6, 0, 38, "pineW", { part: "post", grain: "z" });
    for (const z of [3, 13, 23, 33]) for (let i = 0; i < 4; i++) S.box(-9.4, 9.4, cy - 3.4 + i * 2, cy - 2.4 + i * 2, z, z + 0.7, "pineW", { part: "slat" + z + i, grain: "x" });
    if (st === "full") {
      for (const [x, z] of [[-5, 13.7], [0.6, 13.7], [5.8, 13.7]]) S.ell(x, cy, z + 1.6, 2.4, 1.8, 1.7, "crust", { part: "loaf" + x, tex: (px, py, pz, n) => (n[2] > 0.6 && abs(px - x) < 0.3 ? { m: "crumb" } : null) });
      for (const x of [-4.6, 4]) { S.cyl(x, cy, 3.2, 23.7, 24.6, "tin", { part: "tin" + x }); S.cyl(x, cy, 2.8, 24.2, 25.4, "crust", { part: "pie" + x, tex: (px, py, pz, n) => (n[2] > 0.5 && floor(atan2(py - cy, px - x) * 3) % 2 ? -0.18 : null) }); }
      K.vessel(S, -3, cy, 2.6, 3.7, 9, "crock", { t: 0.5, part: "crock", gloss: 0.12 }); K.vessel(S, 4, cy, 2.2, 33.7, 38, "crock", { t: 0.5, part: "crock2", gloss: 0.12 });
    }
  });
  for (const k of ["crust", "crumb"]) if (!FH.PAL3[k] && K.PAL[k]) FH.PAL3[k] = K.PAL[k];
  // the coal scuttle: a japanned helmet scuttle with a bail and a short shovel; full / empty
  def("kt_coal_scuttle", { label: "Coal scuttle", w: 10, d: 12, states: ["full", "empty"], h: 9, tags: ["coal", "scuttle", "stove", "fire", "fuel", "hearth"], regionMap: { ironCast: "metal", brass: "metal2", char: "contents" },
    palettes: { "copper": { metal: "#e08a4a" }, "brass": { metal: "#f2c14a" } } }, (S, st) => {
    const cy = -6;
    S.fn([-4.6, cy - 6, 0, 4.6, cy + 6, 8], (x, y, z) => { const t = (y - cy + 6) / 12, hgt = 7.6 - t * 3.8, hw = 4.2 - (z / 8) * 0.6; return max(max(abs(x) - hw, max(cy - 6 - y, y - cy - 6)), max(-z, z - hgt)); }, "ironCast", { part: "scuttle", cut: [K.shapes.Fn([-4, cy - 5.4, 1, 4, cy + 6.6, 9], (x, y, z) => { const t = (y - cy + 6) / 12, hgt = 7.6 - t * 3.8; return max(max(abs(x) - 3.6, max(cy - 5.4 - y, y - cy - 7)), max(1 - z, z - hgt - 1)); })], tex: (x, y, z, n, c) => K.gloss(c, n, 0.25) });
    S.torus(0, cy - 2, 8, 3.8, 0.3, "y", "brass", { part: "bail", clip: [Box(-5, 5, cy - 4, cy, 7.4, 13)] });
    if (st === "full") for (let i = 0; i < 12; i++) S.ell(-2.6 + (i % 4) * 1.7, cy - 3 + floor(i / 4) * 2.6, 5.4 - floor(i / 4) * 1.1, 1, 0.9, 0.8, "char", { part: "coal" + i, tex: (px, py, pz, n) => (n[0] < -0.3 && n[2] > 0.3 ? 0.35 : null) });
    S.rod([3.4, cy + 4, 4], [6.6, cy + 6, 9], 0.35, "ironCast", { part: "shovel" });
  });
  // the water bench: a low pine bench by the door with two cedar buckets of water, a gourd dipper, a wash basin
  def("kt_water_bench", { label: "Water bench (buckets and dipper)", w: 28, d: 10, states: ["full", "empty"], h: 16, surface: { z: 9 }, useAt: { x: 0, y: 6 }, tags: ["water bench", "buckets", "dipper", "wash basin", "kitchen", "chores"],
    regionMap: { pineW: "wood", cedar: "wood2", iron: "metal", waterY: "contents", gourd: "detail", enamel: "ceramic" }, palettes: { "painted blue": { wood: "#7e98c4" }, "red": { wood: "#b05a46" } } }, (S, st) => {
    const cy = -5;
    S.box(-14, 14, cy - 5, cy + 5, 8, 9.2, "pineW", { part: "top", grain: "x" }); for (const s of [-1, 1]) S.box(s * 12 - 1, s * 12 + 1, cy - 4.6, cy + 4.6, 0, 8, "pineW", { part: "end" + s, grain: "z", cut: [Box(s * 12 - 2, s * 12 + 2, cy - 2, cy + 2, -1, 2.6)] });
    for (const x of [-7, 2]) { K.vessel(S, x, cy, 3.6, 9.2, 16, "cedar", { t: 0.5, part: "bucket" + x, prof: (t) => 0.86 + 0.14 * t, tex: (px, py, pz) => (abs(pz - 10.6) < 0.4 || abs(pz - 14.6) < 0.4 ? { m: "iron" } : floor(atan2(py - cy, px - x) * 4) % 2 ? -0.1 : null) }); if (st === "full") S.cyl(x, cy, 3.1, 13, 15.2, "waterY", { part: "water" + x, flat: true, a: 0.45 }); }
    K.vessel(S, 9.6, cy, 3.6, 9.2, 11.6, "enamel", { t: 0.4, part: "basin", prof: (t) => 0.7 + 0.3 * t });
    S.rod([2, cy, 16], [5.6, cy - 2, 20], 0.45, "gourd", { part: "dipper" }); S.ell(1.4, cy + 0.2, 15.4, 1.8, 1.6, 1, "gourd", { part: "dipper" });
  });
  for (const [k, r] of Object.entries({ cedar: ["#e09a6e", "#c07650", "#94563a", "#663a28"], waterY: ["#bfe2f2", "#86c0e0", "#5a94c0", "#3a6a92"], gourd: ["#f2d690", "#d8b064", "#a8803e", "#6e5226"] })) { if (!P[k]) P[k] = r; if (!FH.PAL3[k]) FH.PAL3[k] = r; }
  // the apple peeler: a cast-iron crank peeler clamped to a pine board, an apple on its fork, the peel curling off; a bowl
  // of peeled apples beside (table piece)
  def("kt_apple_peeler", { label: "Apple peeler (on its board)", mount: "table", solid: false, w: 18, d: 9, states: ["apple", "bare"], h: 9, interact: { label: "Peel an apple" }, tags: ["apple peeler", "apples", "crank", "pie", "kitchen", "harvest"],
    regionMap: { ironCast: "metal", pineW: "wood", appleR: "contents", peel: "contents2", crock: "ceramic" }, palettes: { "red peeler": { metal: "#a8543e" }, "green apples": { contents: "#a8c84a" } } }, (S, st) => {
    const cy = -4.5;
    S.box(-9, 4, cy - 4, cy + 4, 0, 1, "pineW", { part: "board", grain: "x" });
    S.box(-5, -3, cy - 1, cy + 1, 1, 7, "ironCast", { part: "frame" }); S.cylX(cy, 6, 1, -3, 1.4, "ironCast", { part: "gear", r2: 1.6 });
    S.rod([-5, cy, 6], [-7.6, cy + 2, 6], 0.4, "ironCast", { part: "crank" }); S.rod([-7.6, cy + 2, 6], [-7.6, cy + 2, 8.2], 0.5, "pineW", { part: "knob" });
    S.rod([1.4, cy, 6], [3.6, cy, 6], 0.25, "ironCast", { part: "fork" });
    if (st === "apple") { S.ell(4.8, cy, 6, 1.8, 1.8, 1.7, "appleR", { part: "apple", tex: (x, y, z, n, c) => (x < 4.6 ? { m: "peel", a: 0.1 } : K.gloss(c, n, 0.25)) }); S.torus(4.4, cy + 1.6, 4.2, 1.2, 0.3, "x", "appleR", { part: "peel" }); S.torus(4, cy + 2.4, 2, 0.9, 0.3, "y", "appleR", { part: "peel2" }); }
    K.vessel(S, 8.4, cy, 3.2, 0, 3, "crock", { t: 0.4, part: "bowl", prof: (t) => 0.7 + 0.3 * t }); for (let i = 0; i < 3; i++) S.ell(7.6 + i * 1.2, cy - 0.6 + (i % 2) * 1.2, 2.8, 1.2, 1.2, 1, "peel", { part: "pa" + i });
  });
  // the cheese press: a heavy oak frame, a screw with a cross handle, the hoop with the cheese in cloth, whey dripping
  def("kt_cheese_press", { label: "Cheese press", w: 16, d: 12, states: ["pressing", "empty"], h: 30, interact: { label: "Turn the press" }, tags: ["cheese press", "cheese", "dairy", "whey", "screw press"],
    regionMap: { oak: "wood", ironCast: "metal", cheeseCloth: "fabric", cheese: "contents", tin: "metal2" }, palettes: { "pine": { wood: "#d4a670" } } }, (S, st) => {
    const cy = -6;
    S.box(-8, 8, cy - 6, cy + 6, 0, 3, "oak", { part: "bed", grain: "x", tex: (x, y, z, n) => (top(n) && abs(hypot(x, y - cy) - 4) < 0.4 ? -0.3 : null) });
    for (const s of [-1, 1]) S.box(s * 6.4 - 1, s * 6.4 + 1, cy - 1.2, cy + 1.2, 3, 26, "oak", { part: "upright" + s, grain: "z" });
    S.box(-8, 8, cy - 1.4, cy + 1.4, 24, 27, "oak", { part: "beam", grain: "x" });
    S.rod([0, cy, 12], [0, cy, 30], 0.7, "ironCast", { part: "screw", tex: (x, y, z) => (floor(z * 2) % 2 ? 0.2 : -0.15) }); S.rod([-4, cy, 29.4], [4, cy, 29.4], 0.5, "ironCast", { part: "handle" });
    S.box(-4, 4, cy - 2, cy + 2, 11, 12.4, "oak", { part: "follower" });
    if (st === "pressing") { S.cyl(0, cy, 3.4, 3, 11, "tin", { part: "hoop", tex: (x, y, z) => (floor(z * 1.5) % 3 === 0 ? -0.2 : null) }); S.box(-3.2, 3.2, cy + 3.4, cy + 3.8, 3, 5.6, "cheeseCloth", { part: "cloth", flat: true, a: 0.6 }); S.rod([2, cy + 6, 0.2], [5, cy + 6.4, 0.2], 0.4, "cheese", { part: "whey" }); }
  });
  if (!FH.PAL3.cheese && P.cheese) FH.PAL3.cheese = P.cheese;
  // wash day: a galvanised washtub on a bench, the washboard standing in it, a cake of soap; suds / empty
  def("kt_washtub_bench", { label: "Washtub and washboard (on a bench)", w: 26, d: 14, states: ["suds", "empty"], h: 22, useAt: { x: 0, y: 7 }, interact: { label: "Do the wash" }, tags: ["washtub", "washboard", "laundry", "wash day", "soap", "chores"],
    regionMap: { galv: "metal", pineW: "wood", zinc: "metal2", suds: "contents", butter: "detail" }, palettes: { "copper tub": { metal: "#e08a4a" }, "red bench": { wood: "#b05a46" } } }, (S, st) => {
    const cy = -7;
    S.box(-13, 13, cy - 6, cy + 6, 9, 10.4, "pineW", { part: "bench", grain: "x" }); legs(S, -11.4, 11.4, cy - 4.6, cy + 4.6, 9, "pineW", 0.7);
    K.vessel(S, 0, cy, 9.6, 10.4, 17, "galv", { ry: 5.4, t: 0.5, part: "tub", prof: (t) => 0.86 + 0.14 * t, tex: (x, y, z) => (abs(z - 11.4) < 0.35 || abs(z - 15.8) < 0.35 ? 0.2 : null) });
    for (const s of [-1, 1]) S.torus(s * 9.8, cy, 15.6, 1.1, 0.3, "x", "galv", { part: "lug" + s });
    if (st === "suds") { S.cyl(0, cy, 8.4, 14, 15.6, "greyWater", { ry: 4.6, part: "water", flat: true, a: 0.4 }); for (let i = 0; i < 9; i++) S.ell(-6 + i * 1.5, cy - 2 + (i % 3) * 1.6, 15.8, 1.3, 1, 0.8, "suds", { part: "sud" + i }); }
    S.add(S.turned(Box(-4, 4, cy + 1, cy + 2, 12, 26), "x", [0, cy + 1.5, 12], -0.25), "pineW", { part: "board", cut: [Box(-3, 3, cy, cy + 3, 13.6, 23)] });
    S.add(S.turned(Box(-3, 3, cy + 1.2, cy + 1.8, 13.6, 23), "x", [0, cy + 1.5, 12], -0.25), "zinc", { part: "zinc", tex: (x, y, z) => (floor(z * 1.4) % 2 ? 0.2 : -0.2) });
    S.box(9, 12, cy + 3, cy + 5, 10.4, 11.6, "butter", { part: "soap", r: 0.4 });
  });
  if (!FH.PAL3.zinc && P.zinc) FH.PAL3.zinc = P.zinc;
  // the mangle (wringer): two wooden rollers in a cast-iron frame on legs, the big crank wheel, a tub under it; a sheet
  // going through (wringing) / idle
  def("kt_mangle", { label: "Mangle (wringer)", w: 22, d: 12, states: ["wringing", "idle"], h: 30, interact: { label: "Turn the mangle" }, tags: ["mangle", "wringer", "laundry", "wash day", "rollers"],
    regionMap: { ironCast: "metal", maple: "wood", shirt: "fabric", galv: "metal2" }, palettes: { "green frame": { metal: "#5e8a5a" }, "red frame": { metal: "#a8543e" } } }, (S, st) => {
    const cy = -6;
    for (const s of [-1, 1]) { S.box(s * 8 - 0.8, s * 8 + 0.8, cy - 5, cy + 5, 0, 1.2, "ironCast", { part: "foot" + s }); S.fn([s * 8 - 0.7, cy - 4, 1, s * 8 + 0.7, cy + 4, 26], (x, y, z) => max(abs(x - s * 8) - 0.7, max(abs(y - cy) - (3.6 - z * 0.1), max(1 - z, z - 26))), "ironCast", { part: "side" + s, cut: [K.shapes.Fn([s * 8 - 1, cy - 2.4, 6, s * 8 + 1, cy + 2.4, 18], (x, y, z) => hypot(y - cy, z - 12) - 2.6)] }); }
    for (const z of [20.6, 23.4]) S.cylX(cy, z, 1.4, -7.4, 7.4, "maple", { part: "roller" + z });
    S.cylX(cy, 26.4, 0.6, -8, 8, "ironCast", { part: "screw" });
    S.torus(10.6, cy, 22, 4.2, 0.45, "x", "ironCast", { part: "wheel" }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.3; S.rod([10.6, cy, 22], [10.6, cy + cos(a) * 4, 22 + sin(a) * 4], 0.3, "ironCast", { part: "spoke" + i }); }
    S.rod([10.6, cy + 2.8, 25], [10.6, cy + 4.6, 25], 0.4, "maple", { part: "handle" });
    K.vessel(S, 0, cy, 6, 0, 5, "galv", { ry: 4, t: 0.5, part: "tub" });
    if (st === "wringing") { S.add(S.turned(Box(-6, 6, cy - 0.3, cy + 0.3, 22, 30), "x", [0, cy, 22], 0.6), "shirt", { part: "sheetIn" }); S.add(S.turned(Box(-6, 6, cy - 0.3, cy + 0.3, 10, 22), "x", [0, cy, 22], -0.3), "shirt", { part: "sheetOut", tex: (x, y, z) => (floor(z) % 3 === 0 ? -0.15 : null) }); }
  });
  if (!FH.PAL3.maple && P.maple) FH.PAL3.maple = P.maple;
  // sad irons: three flat irons on a cast-iron trivet, one with its detachable wooden handle (warming on the stove top: a
  // table / stove piece)
  def("kt_sad_irons", { label: "Sad irons (on a trivet)", mount: "table", solid: false, w: 14, d: 8, states: ["cold", "hot"], h: 5, tags: ["sad iron", "flat iron", "ironing", "trivet", "stove", "laundry"],
    regionMap: { ironCast: "metal", walnut: "wood", ember: "fixed" }, palettes: { "nickel plated": { metal: "#c8d0dc" } } }, (S, st) => {
    const cy = -4, hot = st === "hot";
    S.fn([-7, cy - 4, 0, 7, cy + 4, 0.8], (x, y, z) => max(max(abs(x) - 6.6 + abs(y - cy) * 0.4, abs(y - cy) - 3.6), max(-z, z - 0.7)), "ironCast", { part: "trivet", cut: [K.shapes.Fn([-6, cy - 3, -1, 6, cy + 3, 2], (x, y) => min(abs((x + 30) % 2.4 - 1.2) - 0.5, 9))] });
    for (const [x, ang, hand] of [[-3.6, 0.2, true], [0.6, -0.1, false], [4.2, 0.3, false]]) {
      const iron = K.shapes.Fn([x - 3, cy - 2, 0.7, x + 3, cy + 2, 3.6], (px, py, pz) => { const t = (px - x + 2.6) / 5.2; return max(max(abs(py - cy) - 1.8 * (0.45 + 0.55 * min(1, (1 - t) * 1.6)), abs(px - x) - 2.6), max(0.7 - pz, pz - 3)); });
      S.add(S.turned(iron, "z", [x, cy, 0], ang), "ironCast", { part: "iron" + x, tex: (px, py, pz, n) => (hot && pz < 1.4 ? { c: "#ff8a3a", glow: true, d: 2 } : n[2] > 0.5 ? 0.15 : null) });
      if (hand) { S.rod([x - 1.6, cy, 3], [x - 1.6, cy, 5.4], 0.3, "ironCast", { part: "post" + x }); S.rod([x + 1.6, cy, 3], [x + 1.6, cy, 5.4], 0.3, "ironCast", { part: "post" + x }); S.cylX(cy, 5.6, 0.7, x - 2.2, x + 2.2, "walnut", { part: "handle" + x }); }
    }
  });
  // the ironing board: a padded board on folding legs, a shirt laid on it and the iron on its stand; ironing / bare / folded
  def("kt_ironing_board", { label: "Ironing board", w: 30, d: 8, states: ["shirt", "bare", "folded"], h: 16, useAt: { x: 0, y: 6 }, tags: ["ironing board", "ironing", "laundry", "shirt", "iron"],
    regionMap: { pineW: "wood", cheeseCloth: "fabric", shirt: "fabric2", ironCast: "metal", walnut: "wood2" }, palettes: { "ticking cover": { fabric: "#c6d6ee" }, "blue shirt": { fabric2: "#7aa0d8" } } }, (S, st) => {
    const cy = -4;
    if (st === "folded") { S.add(S.turned(Box(-1, 1, cy - 3.4, cy + 3.4, 0, 30), "x", [0, cy, 0], -0.1), "pineW", { part: "board" }); return; }
    S.fn([-15, cy - 4, 14, 15, cy + 4, 15.4], (x, y, z) => { const hw = x > 8 ? 3.6 - (x - 8) * 0.4 : 3.6; return max(max(abs(x) - 15, abs(y - cy) - hw), max(14 - z, z - 15.4)); }, "cheeseCloth", { part: "board", tex: (x, y, z, n) => (n[2] < 0.5 ? { m: "pineW" } : null) });
    for (const [a, b] of [[-11, 7], [7, -11]]) S.rod([a, cy, 14], [b, cy, 0], 0.5, "pineW", { part: "leg" + a });
    if (st === "shirt") { S.box(-9, 3, cy - 3, cy + 3, 15.4, 15.9, "shirt", { part: "shirt", flat: true, a: 0.6, tex: (x, y) => (abs(y - cy) < 0.3 && x > -2 ? -0.2 : abs(x + 3) < 0.25 ? -0.15 : null) }); S.add(S.turned(Box(-3, 1, cy - 3.6, cy - 1.4, 15.8, 17.6), "z", [0, cy, 0], 0.2), "ironCast", { part: "sadiron" }); S.cylX(cy - 2.5, 18.4, 0.6, -2.4, 0.6, "walnut", { part: "handle" }); }
  });
  for (const k of ["walnut", "shirt"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the meat safe: a pine cupboard on legs with pierced-tin panels (stars and circles) to keep the flies off; shut / open (a
  // ham, a crock of butter, a plate)
  def("kt_meat_safe", { label: "Meat safe (pierced tin)", w: 20, d: 12, states: ["shut", "open"], h: 32, surface: { z: 32 }, interact: { label: "Open the safe" }, tags: ["meat safe", "pie safe", "pierced tin", "pantry", "larder", "flies"],
    regionMap: { pineW: "wood", tinPierce: "metal", hamskin: "contents", ham: "contents2", crock: "ceramic" }, palettes: { "painted red": { wood: "#b05a46" }, "painted green": { wood: "#80b0a0" } } }, (S, st) => {
    const cy = -6, open = st === "open";
    legs(S, -9, 9, cy - 5, cy + 5, 6, "pineW", 0.9);
    const pierce = (x, z) => { const u = ((x + 40) % 3) - 1.5, v = ((z + 40) % 3) - 1.5; return hypot(u, v) < 0.45 || (abs(u) + abs(v) < 1.1 && abs(abs(u) - abs(v)) < 0.25) ? -0.45 : null; };
    S.box(-10, 10, cy - 6, cy + 6, 6, 32, "pineW", { part: "case", grain: "z", cut: open ? [Box(-8.6, 8.6, cy - 4.8, cy + 7, 7.4, 30.6)] : null, tex: (x, y, z, n) => (abs(n[0]) > 0.6 && z > 9 && z < 29 && abs(y - cy) < 4 ? { m: "tinPierce", a: pierce(y, z) ?? 0 } : null) });
    if (!open) { for (const s of [-1, 1]) S.box(s < 0 ? -9 : 0.2, s < 0 ? -0.2 : 9, cy + 5.6, cy + 6.4, 7.4, 30.6, "pineW", { part: "door" + s, tex: (x, y, z, n) => (front(n) && z > 9.4 && z < 28.6 && abs(x - s * 4.6) < 3.4 ? { m: "tinPierce", a: pierce(x, z) ?? 0 } : null) }); S.ell(-0.8, cy + 6.6, 19, 0.5, 0.5, 0.5, "brass", { part: "knob", d: 3 }); }
    else { for (const s of [-1, 1]) S.add(S.turned(Box(s < 0 ? -9 : 0.2, s < 0 ? -0.2 : 9, cy + 5.6, cy + 6.4, 7.4, 30.6), "z", [s * 9.4, cy + 6, 0], s * 1.9), "pineW", { part: "door" + s, tex: (x, y, z, n) => (abs(n[0]) + abs(n[1]) > 0.5 && z > 9.4 && z < 28.6 ? { m: "tinPierce", a: pierce(x + y, z) ?? 0 } : null) }); S.box(-8.6, 8.6, cy - 4.8, cy + 5, 18.4, 19, "pineW", { part: "shelf" }); S.ell(-3.4, cy, 21.4, 3, 2.2, 2.4, "hamskin", { part: "ham", tex: (x, y, z, n) => (x > -1.2 ? { m: "ham" } : null) }); K.vessel(S, 4, cy, 2.2, 19, 23, "crock", { t: 0.5, part: "crock" }); }
  });
  for (const k of ["ham", "hamskin", "brass"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the cream separator: a cast-iron stand, the bowl and spouts, the milk can on top, the crank; cranking (3 frames) / idle
  const CRANK = ["idle", "cranking", "cranking1", "cranking2"];
  def("kt_separator", { label: "Cream separator", w: 14, d: 12, states: CRANK, anim: { cranking: { frames: ["cranking", "cranking1", "cranking2"], fps: 6 } }, h: 30, interact: { label: "Turn the crank" }, tags: ["cream separator", "cream", "milk", "dairy", "crank", "De Laval"],
    regionMap: { redPaint: "paint", tin: "metal", ironCast: "metal2", milk: "contents" }, palettes: { "blue": { paint: "#5a70a0" }, "green": { paint: "#5e8a5a" } } }, (S, st) => {
    const cy = -6, f = CRANK.indexOf(st) - 1, ang = f < 0 ? 0.6 : f * TAU / 3;
    S.cyl(0, cy, 4, 0, 1.2, "redPaint", { part: "base" }); S.cyl(0, cy, 1.8, 1.2, 14, "redPaint", { part: "column", prof: (t) => 1 - t * 0.3, tex: (x, y, z, n, c) => K.gloss(c, n, 0.2) });
    S.cyl(0, cy, 3.2, 14, 18, "redPaint", { part: "gear" }); K.vessel(S, 0, cy, 3.4, 18, 22, "tin", { t: 0.4, part: "bowl", prof: (t) => 0.8 + 0.2 * t });
    for (const [s, z] of [[-1, 19.4], [1, 20.6]]) S.rod([s * 2.6, cy + 1, z], [s * 5.6, cy + 3, z - 1.2], 0.45, "tin", { part: "spout" + s });
    K.vessel(S, 0, cy, 3, 22, 28, "tin", { t: 0.4, part: "can", prof: (t) => 0.86 + 0.14 * t }); S.cyl(0, cy, 2.6, 26.4, 27, "milk", { part: "milk", flat: true, a: 0.6 });
    S.rod([2.6, cy, 16], [4.8, cy, 16], 0.5, "ironCast", { part: "axle" }); S.rod([4.8, cy, 16], [4.8, cy + sin(ang) * 4, 16 + cos(ang) * 4], 0.45, "ironCast", { part: "crank" }); S.rod([4.8, cy + sin(ang) * 4, 16 + cos(ang) * 4], [6.4, cy + sin(ang) * 4, 16 + cos(ang) * 4], 0.55, "maple", { part: "knob" });
  });
  if (!FH.PAL3.milk && P.milk) FH.PAL3.milk = P.milk;

  // ================================================================================================= WORK AND CRAFT
  // the quilting frame: four long rails on trestles, the quilt stretched in it, the quilted part rolled on the near rail;
  // started / half / nearly done (more of the pattern quilted, the needle and thimble on it)
  const QM = ["quiltRed", "quiltBlue", "quiltGold", "quiltCream"];
  def("wk_quilting_frame", { cat: "Workshop", label: "Quilting frame (a quilt in progress)", w: 44, d: 30, states: ["started", "half", "nearly"], h: 16, useAt: { x: 0, y: 8 }, interact: { label: "Help with the quilt" }, tags: ["quilting frame", "quilt", "quilting bee", "Mom", "sewing", "craft"],
    regionMap: { pineW: "wood", quiltRed: "quilt", quiltBlue: "quilt2", quiltGold: "quilt3", quiltCream: "linen", shirt: "fabric" }, palettes: { "indigo quilt": { quilt: "#3a4e80", quilt2: "#7a9ad8", quilt3: "#f2e4c4" }, "oak frame": { wood: "#b47c46" } } }, (S, st) => {
    const cy = -15, done = st === "started" ? 0.25 : st === "half" ? 0.55 : 0.85;
    for (const x of [-18, 18]) { S.box(x - 1, x + 1, cy - 1, cy + 1, 0, 14, "pineW", { part: "trestle" + x, grain: "z" }); S.box(x - 1, x + 1, cy - 12, cy + 12, 0, 1.4, "pineW", { part: "foot" + x }); }
    for (const y of [cy - 12, cy + 12]) S.cylX(y, 14.6, 1, -22, 22, "pineW", { part: "rail" + y });
    for (const x of [-20, 20]) S.box(x - 1, x + 1, cy - 13, cy + 13, 13.6, 15, "pineW", { part: "stretcher" + x });
    S.box(-19, 19, cy - 11, cy + 11 - done * 6, 14.6, 15.1, "quiltCream", { part: "quilt", flat: true, a: 0.6, tex: (x, y) => { const u = x + 19, v = y - cy + 11, b = (floor(u / 4.75) + floor(v / 4.4)) % 4; const quilted = v > 22 * (1 - done) - 4; if ((floor(u / 4.75) + floor(v / 4.4)) % 2 === 0) return { m: QM[b], a: quilted && (floor(u * 1.5 + v * 1.5) % 3 === 0) ? -0.2 : 0 }; return quilted && abs(((u + v) % 2.4) - 1.2) < 0.25 ? -0.15 : null; } });
    S.cylX(cy + 11 - done * 6 + 1, 15.2, 1.2 + done * 1.6, -19, 19, "quiltRed", { part: "roll", tex: (x, y, z) => ({ m: QM[floor((x + 19) / 4.75) % 4], a: floor(z * 2) % 2 ? -0.1 : 0.05 }) });
    S.ell(4, cy + 2, 15.4, 0.6, 0.6, 0.5, "brass", { part: "thimble", d: 3 });
  });
  // the yarn winder (a swift): an umbrella swift clamped to a table edge, a skein on it; turning (3 frames) / still
  const SWIFT = ["still", "turning", "turning1", "turning2"];
  def("wk_yarn_swift", { cat: "Workshop", label: "Yarn swift (winder)", mount: "table", solid: false, w: 16, d: 16, states: SWIFT, anim: { turning: { frames: ["turning", "turning1", "turning2"], fps: 6 } }, h: 16, tags: ["yarn swift", "winder", "skein", "yarn", "knitting", "Mom"],
    regionMap: { maple: "wood", yarnB: "yarn", ironCast: "metal" }, palettes: { "rose yarn": { yarn: "#e08494" }, "cream yarn": { yarn: "#efe0bc" } } }, (S, st) => {
    const cy = -8, f = SWIFT.indexOf(st), a0 = f > 0 ? (f - 1) * PI / 6 : 0;
    S.box(-2, 2, cy - 2, cy + 2, 0, 1.6, "ironCast", { part: "clamp" }); S.rod([0, cy, 0], [0, cy, 15], 0.5, "maple", { part: "shaft" });
    for (let i = 0; i < 6; i++) { const a = a0 + i * PI / 3, ca = cos(a), sa = sin(a); S.rod([0, cy, 7], [ca * 7, cy + sa * 7, 9.4], 0.3, "maple", { part: "rib" + i }); S.rod([0, cy, 13], [ca * 7, cy + sa * 7, 10.6], 0.3, "maple", { part: "ribu" + i }); }
    S.torus(0, cy, 10, 6.8, 0.8, "z", "yarnB", { part: "skein", tex: (x, y, z) => (floor(atan2(y - cy, x) * 6) % 2 ? 0.1 : -0.08) });
    S.ell(0, cy, 15.4, 0.8, 0.8, 0.8, "maple", { part: "top", d: 2 });
  });
  // the niddy-noddy: a skein-winding reel (an I with its two crossbars at right angles), yarn wound on it; leaning on a wall
  def("wk_niddy_noddy", { cat: "Workshop", label: "Niddy-noddy (yarn on it)", mount: "floor", solid: false, w: 12, d: 6, states: ["wound", "bare"], h: 18, tags: ["niddy-noddy", "skein", "yarn", "spinning", "wool"], regionMap: { maple: "wood", yarnB: "yarn" },
    palettes: { "natural wool": { yarn: "#ecd9ae" } } }, (S, st) => {
    const cy = -3, lean = (sh) => S.turned(sh, "x", [0, cy, 0], -0.32);
    S.add(lean(K.shapes.Rod([0, cy, 1], [0, cy, 17], 0.6)), "maple", { part: "shaft" });
    S.add(lean(K.shapes.Rod([-5.4, cy, 2], [5.4, cy, 2], 0.5)), "maple", { part: "bar1" }); S.add(lean(K.shapes.Rod([0, cy - 5.4, 16], [0, cy + 5.4, 16], 0.5)), "maple", { part: "bar2" });
    if (st === "wound") for (let i = 0; i < 4; i++) { S.add(lean(K.shapes.Rod([-5 + i * 0.3, cy, 2.4], [0, cy - 5 + i * 0.3, 15.6], 0.35)), "yarnB", { part: "y" + i }); S.add(lean(K.shapes.Rod([5 - i * 0.3, cy, 2.4], [0, cy + 5 - i * 0.3, 15.6], 0.35)), "yarnB", { part: "z" + i }); }
  });
  // carding paddles: two wooden paddles with wire teeth, a rolag of carded wool between them (table / chair piece)
  def("wk_carding_paddles", { cat: "Workshop", label: "Carding paddles (and wool)", mount: "table", solid: false, w: 16, d: 10, h: 3, tags: ["carding", "carders", "wool", "rolag", "spinning", "fleece"], regionMap: { maple: "wood", steelF: "metal", fleece: "contents", leather: "fabric" },
    palettes: { "grey wool": { contents: "#b4b0ac" }, "brown wool": { contents: "#8e664a" } } }, (S) => {
    const cy = -5;
    for (const [x, a] of [[-3.4, 0.15], [3, -0.2]]) { S.add(S.turned(Box(x - 3, x + 3, cy - 3.4, cy + 2, 0, 0.9), "z", [x, cy, 0], a), "maple", { part: "paddle" + x }); S.add(S.turned(Box(x - 2.6, x + 2.6, cy - 3, cy + 1.6, 0.9, 1.4), "z", [x, cy, 0], a), "leather", { part: "card" + x, tex: (px, py) => ((floor(px * 2) + floor(py * 2)) % 2 ? { m: "steelF", a: -0.1 } : null) }); S.add(S.turned(K.shapes.Rod([x, cy + 2, 0.5], [x, cy + 6, 0.5], 0.6), "z", [x, cy, 0], a), "maple", { part: "grip" + x }); }
    S.cylX(cy - 1, 2, 1.1, -7.6, -3.6, "fleece", { part: "rolag", tex: (x, y, z) => (floor((x + z) * 2) % 2 ? 0.12 : -0.06) }); S.ell(0.4, cy - 1, 1.8, 1.8, 1.4, 0.9, "fleece", { part: "tuft" });
  });
  // the cobbler's bench: a low bench seat at one end, a tray of compartments (nails, pegs, thread), a last with a boot on it,
  // a hammer
  def("wk_cobbler_bench", { cat: "Workshop", label: "Cobbler's bench", w: 34, d: 14, states: ["boot", "bare"], h: 18, seat: { S: { x: -11, y: -7, z: 10 } }, tags: ["cobbler", "shoemaker", "bench", "last", "boot", "leather", "workshop"],
    regionMap: { pineW: "wood", leather: "fabric", ironCast: "metal", walnut: "wood2" }, palettes: { "oak": { wood: "#b47c46" }, "black boot": { fabric: "#3a3036" } } }, (S, st) => {
    const cy = -7;
    S.box(-17, 17, cy - 5, cy + 5, 8.4, 10, "pineW", { part: "top", grain: "x" }); legs(S, -15, 15, cy - 3.6, cy + 3.6, 8.4, "pineW", 0.8);
    S.box(-17, -6, cy - 5.4, cy + 5.4, 10, 10.8, "leather", { part: "seat", r: 0.6 });
    S.box(-4, 16, cy - 5, cy + 5, 10, 12.6, "pineW", { part: "tray", cut: [Box(-3.4, 2.2, cy - 4.4, cy + 4.4, 10.8, 14), Box(2.8, 8.4, cy - 4.4, cy + 4.4, 10.8, 14), Box(9, 15.4, cy - 4.4, cy - 0.3, 10.8, 14), Box(9, 15.4, cy + 0.3, cy + 4.4, 10.8, 14)] });
    for (let i = 0; i < 10; i++) S.box(-3 + (i % 5) * 1.1, -2.6 + (i % 5) * 1.1, cy - 3.6 + floor(i / 5) * 3.6, cy - 3.2 + floor(i / 5) * 3.6, 10.8, 11.4, "ironCast", { part: "nail" + i });
    if (st === "boot") { S.rod([-3, cy, 12.6], [-3, cy, 15], 0.7, "ironCast", { part: "last" }); S.box(-6.4, 0.6, cy - 1.6, cy + 1.6, 15, 17.4, "leather", { part: "boot", r: 0.8 }); S.box(-1.6, 0.6, cy - 1.6, cy + 1.6, 17, 22, "leather", { part: "shaft", r: 0.6 }); }
    S.rod([5, cy + 2, 12.8], [10, cy + 3, 12.8], 0.4, "walnut", { part: "hammer" }); S.box(9.4, 10.6, cy + 2, cy + 4.6, 12.6, 13.6, "ironCast", { part: "hammerhead" });
  });
  // the carpenter's workbench: a thick maple top with a dog-hole row, a leg vise with its wooden screw, a tool rack along the
  // back (chisels, a square), shavings on the floor
  def("wk_workbench", { cat: "Workshop", label: "Carpenter's workbench (with vise)", w: 48, d: 16, states: ["tools", "bare"], h: 28, surface: { z: 17 }, useAt: { x: 0, y: 9 }, tags: ["workbench", "carpenter", "vise", "tools", "workshop", "barn", "shavings"],
    regionMap: { maple: "wood", pineW: "wood2", ironCast: "metal", steelF: "metal2", walnut: "wood3", splitWood: "contents" }, palettes: { "oak": { wood: "#b47c46" }, "old pine": { wood: "#c8a06a" } } }, (S, st) => {
    const cy = -8;
    S.box(-24, 24, cy - 8, cy + 8, 14.4, 17, "maple", { part: "top", grain: "x", tex: (x, y, z, n) => (top(n) && abs(y - cy - 5.6) < 0.5 && ((x + 40) % 6) < 1 ? { c: "#2a2236" } : null) });
    for (const x of [-21, 21]) { S.box(x - 1.4, x + 1.4, cy - 6.6, cy + 6.6, 0, 14.4, "pineW", { part: "leg" + x, grain: "z", cut: [Box(x - 2, x + 2, cy - 5, cy + 5, 3, 11.4)] }); }
    S.box(-21, 21, cy - 1, cy + 1, 4, 6, "pineW", { part: "stretcher", grain: "x" });
    // the leg vise: its chop in front of the left leg, the wooden screw and handle
    S.box(-24.4, -20, cy + 8, cy + 9.6, 1, 17, "maple", { part: "chop", grain: "z" }); S.cylY(-22.2, 13, 1, cy + 9.6, cy + 13, "walnut", { part: "screw" }); S.cylX(cy + 12.6, 13, 0.4, -25.6, -18.8, "walnut", { part: "handle" });
    if (st === "tools") {
      S.box(-20, 20, cy - 9, cy - 8, 17, 23, "pineW", { part: "rack", grain: "x" });
      for (let i = 0; i < 6; i++) { const x = -16 + i * 5; S.rod([x, cy - 7.6, 21], [x, cy - 7.6, 16], 0.3, "steelF", { part: "chisel" + i }); S.cyl(x, cy - 7.6, 0.6, 21, 24, "walnut", { part: "chiselH" + i }); }
      S.box(6, 12, cy - 2, cy + 2, 17, 18.4, "maple", { part: "plane", r: 0.4 }); S.box(-10, -2, cy + 2, cy + 3, 17, 17.6, "steelF", { part: "square" }); S.box(-10, -9, cy - 4, cy + 3, 17, 17.6, "steelF", { part: "square2" });
    }
    for (let i = 0; i < 6; i++) S.torus(-6 + i * 3.2, cy + 10 + (i % 2) * 1.6, 0.6, 1, 0.22, "y", "splitWood", { part: "shaving" + i });
  });
  for (const k of ["splitWood"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the candle-dipping rack: a pine stand with a crossbar, rods of wicks hung with tapers drying (dipping: half thickness /
  // drying: full / bare wicks), the dipping can of tallow below
  def("wk_candle_rack", { cat: "Workshop", label: "Candle-dipping rack", w: 26, d: 10, states: ["drying", "dipping", "wicks"], h: 30, useAt: { x: 0, y: 6 }, tags: ["candles", "dipping", "tallow", "wicks", "tapers", "chores", "fall"],
    regionMap: { pineW: "wood", tallow: "wax", linen: "fabric", tin: "metal" }, palettes: { "beeswax": { wax: "#f2c878" }, "bayberry": { wax: "#a8c49a" } } }, (S, st) => {
    const cy = -5, th = st === "drying" ? 0.65 : st === "dipping" ? 0.4 : 0;
    for (const s of [-1, 1]) { S.box(s * 12 - 1, s * 12 + 1, cy - 1, cy + 1, 0, 28, "pineW", { part: "upright" + s, grain: "z" }); S.box(s * 12 - 1, s * 12 + 1, cy - 5, cy + 5, 0, 1.2, "pineW", { part: "foot" + s }); }
    S.box(-13, 13, cy - 1, cy + 1, 27, 29, "pineW", { part: "bar", grain: "x" });
    for (const y of [cy - 2.2, cy + 2.2]) { S.cylX(y, 25.6, 0.35, -11, 11, "pineW", { part: "rod" + y }); for (let i = 0; i < 6; i++) { const x = -8.6 + i * 3.4 + (y > cy ? 1.2 : 0); S.rod([x, y, 25.4], [x, y, 12], 0.12, "linen", { part: "wick" + y + i }); if (th) S.cyl(x, y, th, 12.4, 24.4, "tallow", { part: "taper" + y + i, prof: (t) => 0.75 + 0.25 * t }); } }
    K.vessel(S, 0, cy, 4.4, 0, 8, "tin", { t: 0.5, part: "can", prof: (t) => 0.9 + 0.1 * t }); S.cyl(0, cy, 3.8, 6, 7.2, "tallow", { part: "melt", flat: true, a: 0.5 });
  });
  for (const k of ["linen", "tin"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= REGISTER (both styles)
  // (meta.useAt: where a person stands to use the piece — model px from its footprint's front middle, turned with the piece)
  if (root.document) { K.register(L, "3d"); K.wire2d(L); }
  const I = V.Interior;
  const addUse = (style) => { for (const n of K.LIBS[L] || []) { const e = I && I.sprites[style] && I.sprites[style][n], pc = FH.PIECES[n]; if (e && pc && pc.useAt) e.meta.useAt = pc.useAt; } };
  if (root.document) { addUse("3d"); setTimeout(() => addUse("2d"), 0); }
  V.LibFarmWork = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
