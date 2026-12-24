// BROKEN THINGS AND DEBRIS (2026-10-06, the owner: "We need broken versions of stuff too. We need broken doors and tables
// and glasses and vases and boards … and windows and lanterns and wagons and all kinds of things."): on the objects kit
// (art3d/lib-objkit3d.js; 8 rotations, free scale, recolour by region, both styles). Each broken piece carries
// meta.brokenOf (the intact piece it stands in for) and is linked in Village.Broken (of(intact) → its broken pieces and
// states; the doors' and lanterns' own broken states are linked by their libraries), so the game and the editor can swap an
// intact piece for its broken one.
// A TABLE (a snapped leg, the top tipped to the floor / the top split down the middle), a CHAIR (legs gone, slumped / the
// back snapped off), a GLASS (cracked / shattered), a VASE (cracked / shattered, the flowers spilled), BOARDS (a snapped
// plank / splintered / a heap of broken boards), a WINDOW (cracked / shattered / boarded up), a farm WAGON (whole / a broken
// wheel, slumped / tipped on its side), a BARREL (staved in), a CRATE (smashed), a crock POT (cracked / in pieces), a SHELF
// (collapsed: one bracket gone, its things slid to the floor), a BOTTLE (broken, the neck off), a PLATE (broken in pieces).
// DEBRIS, floor decals to scatter: glass shards, wood splinters, crockery shards, straw, plaster and dust.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-breakage3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2, sqrt } = Math, L = "breakage", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Broken" }, meta), build);
  const Fn = K.shapes.Fn, Box = K.shapes.Box;
  const BREG = { oak: "wood", pine: "wood", woodB: "wood", crateP: "wood", staveO: "wood", hoopI: "metal", ironC: "metal", glass: "glass", glassG: "glass", shardW: "glass", chinaB: "ceramic", crock: "ceramic", cobalt: "detail", wagonR: "paint", wagonG: "paint2", strawB: "contents", dust: "contents", stone: "stone", geranium: "flower", leaf: "leaf", water: "contents2", drWhite: "paint", drTrim: "trim" };
  const turnedAdd = (S, shape, axis, pv, ang, m, o) => S.add(S.turned(shape, axis, pv, ang), m, o);
  // a jagged break: the tex of a broken end (lighter raw wood)
  const raw = (x, y, z) => (H(floor(x * 3), floor(z * 3 + y)) > 0.5 ? 0.2 : 0.05);

  // ================================================================================================= FURNITURE
  def("br_table", { label: "Broken table", mount: "floor", solid: true, w: 28, d: 18, h: 16, states: ["snapped leg", "split top"], brokenOf: "table_kitchen", tags: ["table", "broken", "snapped leg", "split", "ruin", "storm"], regionMap: BREG, palettes: { "painted": { wood: "#9ab8a8" }, "walnut": { wood: "#7c5236" } } }, (S, st) => {
    const cy = -9, top = 15;
    if (st === "snapped leg") {
      O.turned(S, "y", [-12, cy, 0], -0.55, () => { S.box(-13, 13, cy - 8.5, cy + 8.5, top - 1.6, top, "oak", { part: "top", grain: "x" }); for (const [x, y] of [[-11, -6.5], [-11, 6.5], [11, -6.5]]) S.box(x - 1, x + 1, cy + y - 1, cy + y + 1, x > 0 ? 9 : 0, top - 1.6, "oak", { part: "leg" + x + y, grain: "z" }); S.box(10, 12, cy + 5.5, cy + 7.5, 9, top - 1.6, "oak", { part: "stub", tex: (x, y, z) => (z < 9.8 ? raw(x, y, z) : null) }); });
      turnedAdd(S, Box(8, 18, cy + 9, cy + 11, 0, 2), "z", [13, cy + 10, 0], 0.4, "oak", { part: "brokenLeg", tex: (x, y, z) => (x > 17 ? raw(x, y, z) : null) });
      O.splinters(S, 13, cy + 7, 3, 4, "oak", 3); return;
    }
    for (const s of [-1, 1]) O.turned(S, "y", [s * 0.5, cy, top], s * 0.45, () => { S.box(s < 0 ? -13 : 0.5, s < 0 ? -0.5 : 13, cy - 8.5, cy + 8.5, top - 1.6, top, "oak", { part: "half" + s, grain: "x", tex: (x, y, z) => (abs(x) < 1.2 ? raw(x, y, z) : null) }); });
    for (const [x, y] of [[-11, -6.5], [-11, 6.5], [11, -6.5], [11, 6.5]]) S.box(x - 1, x + 1, cy + y - 1, cy + y + 1, 0, x < 0 ? 9.6 : 9.6, "oak", { part: "leg" + x + y, grain: "z" });
    O.splinters(S, 0, cy, 6, 6, "oak", 9);
  });
  def("br_chair", { label: "Broken chair", mount: "floor", solid: true, w: 12, d: 12, h: 18, states: ["legs gone", "back snapped"], brokenOf: "chair_ladderback", tags: ["chair", "broken", "ruin", "storm", "firewood"], regionMap: BREG }, (S, st) => {
    const cy = -6;
    if (st === "legs gone") { O.turned(S, "x", [0, cy + 5, 0], 0.5, () => { S.box(-5, 5, cy - 5, cy + 5, 1, 2, "oak", { part: "seat", grain: "x" }); for (const x of [-4.4, 4.4]) S.box(x - 0.6, x + 0.6, cy - 5, cy - 3.8, 2, 16, "oak", { part: "post" + x, grain: "z" }); for (const z of [8, 11.5, 15]) S.box(-4, 4, cy - 4.8, cy - 4, z, z + 1.6, "oak", { part: "slat" + z }); }); for (let i = 0; i < 3; i++) turnedAdd(S, Box(-4, 4, -0.5, 0.5, 0, 1), "z", [0, 0, 0], i * 1.1, "oak", { part: "leg" + i, tex: raw }); O.splinters(S, 0, cy + 4, 4, 4, "oak", 5); return; }
    S.box(-5, 5, cy - 5, cy + 5, 8, 9, "oak", { part: "seat", grain: "x" }); for (const [x, y] of [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4]]) S.box(x - 0.6, x + 0.6, cy + y - 0.6, cy + y + 0.6, 0, y < 0 ? 11 : 8, "oak", { part: "leg" + x + y, grain: "z", tex: (px, py, pz) => (pz > 10.2 ? raw(px, py, pz) : null) });
    O.turned(S, "x", [0, cy + 8, 0], -PI / 2 + 0.1, () => { for (const x of [-4.4, 4.4]) S.box(x - 0.6, x + 0.6, cy + 7.4, cy + 8.6, 0, 7, "oak", { part: "bpost" + x }); for (const z of [1.5, 4.5]) S.box(-4, 4, cy + 7.6, cy + 8.4, z, z + 1.6, "oak", { part: "bslat" + z }); });
  });
  def("br_shelf", { label: "Collapsed shelf (its things on the floor)", mount: "wall", against: "wall", z: 0, w: 24, d: 14, h: 30, brokenOf: "wd_shelf_wall", tags: ["shelf", "collapsed", "broken", "fallen", "ruin"], regionMap: BREG }, (S) => {
    const cy = -7; S.box(-11, -9, -1.2, 0, 22, 26, "ironC", { part: "bracket" }); S.box(-1, 1, -1.2, 0, 24.6, 25, "ironC", { part: "nail" });
    turnedAdd(S, Box(-11, 11, -5, 0, 25, 26.2), "y", [-10, -2.5, 25.6], 0.95, "pine", { part: "board", grain: "x" });
    K.vessel(S, 6, cy + 4, 1.6, 0, 3, "chinaB", { t: 0.3, part: "cup" }); O.shards(S, 2, cy + 3, 3, 6, "chinaB", 2); S.add(S.turned(K.shapes.Cyl(-2, cy + 5, 1.6, 1.6, 0, 4), "y", [-2, cy + 5, 1.6], PI / 2), "crock", { part: "jar" });
    O.turned(S, "z", [8, cy - 1, 0], 0.4, () => S.box(5, 11, cy - 3, cy + 1, 0, 1.8, "drTrim", { part: "book" }));
  });

  // ================================================================================================= GLASS, CHINA, BOTTLES
  def("br_glass", { label: "Broken glass (cracked / shattered)", w: 8, d: 8, h: 5, states: ["cracked", "shattered"], brokenOf: "kw_glass", tags: ["glass", "broken", "cracked", "shattered", "shards"], regionMap: BREG }, (S, st) => {
    const cy = -4;
    if (st === "cracked") { K.vessel(S, 0, cy, 1.5, 0, 4.4, "glass", { t: 0.25, part: "glass", a: 0.62, tex: (x, y, z, n) => (n[2] < 0.6 && (abs(x * 1.4 - (z - 2) * 0.8) < 0.2 || abs(x + (z - 3) * 0.6 - 0.4) < 0.18) ? "#ffffff" : null) }); return; }
    S.add(Fn([-2, cy - 2, 0, 2, cy + 2, 2.2], (x, y, z) => { const r = hypot(x, y - cy); return max(abs(r - 1.35) - 0.2, max(-z, z - 0.8 - 1.2 * (0.5 + 0.5 * sin(atan2(y - cy, x) * 3)))); }), "glass", { part: "base", a: 0.62 });
    O.shards(S, 0, cy, 4, 9, "shardW", 4, { up: true, size: 1.1 });
  });
  def("br_vase", { label: "Broken vase (cracked / shattered)", w: 10, d: 10, h: 10, states: ["cracked", "shattered"], brokenOf: "st_vase_flowers", tags: ["vase", "broken", "shattered", "flowers", "water"], regionMap: BREG, palettes: { "blue and white": { ceramic: "#eef2f8", detail: "#4a6ab8" }, "green glaze": { ceramic: "#76a888" } } }, (S, st) => {
    const cy = -5, prof = (t) => 0.6 + 0.5 * sin(t * PI) - (t > 0.8 ? (t - 0.8) * 1.5 : 0);
    if (st === "cracked") { K.vessel(S, 0, cy, 2.6, 0, 8, "chinaB", { t: 0.4, part: "vase", prof, gloss: true, tex: (x, y, z, n) => (n[2] < 0.6 && abs(z - 4) < 0.5 ? { m: "cobalt" } : n[2] < 0.6 && y > cy && abs(x * 1.2 + sin(z * 2) * 0.5) < 0.2 ? { c: "#3a3440" } : null) }); return; }
    S.add(Fn([-3, cy - 3, 0, 3, cy + 3, 4], (x, y, z) => { const r = hypot(x, y - cy), t = z / 8, rr = 2.6 * prof(t); return max(abs(r - rr + 0.2) - 0.25, max(-z, z - 1.2 - 2.2 * (0.5 + 0.5 * sin(atan2(y - cy, x) * 4 + 1)))); }), "chinaB", { part: "base", tex: (x, y, z, n) => (abs(z - 2.6) < 0.4 ? { m: "cobalt" } : null) });
    O.shards(S, 1, cy + 2, 5, 8, "chinaB", 6, { up: true, size: 1.5, tex: (x, y) => (H(floor(x * 2), floor(y * 2)) > 0.6 ? { m: "cobalt" } : null) });
    S.ell(0, cy + 4, 0.15, 4, 2.4, 0.15, "water", { part: "spill", a: 0.6 }); for (let i = 0; i < 3; i++) { S.rod([-3 + i * 2.6, cy + 3, 0.4], [-5 + i * 3.2, cy + 7, 0.4], 0.25, "leaf", { part: "stem" + i }); S.ell(-5 + i * 3.2, cy + 7, 0.6, 0.9, 0.9, 0.6, "geranium", { part: "bloom" + i }); }
  });
  def("br_bottle", { label: "Broken bottle (the neck off)", w: 8, d: 6, h: 4, brokenOf: "kw_bottle", tags: ["bottle", "broken", "glass", "neck", "shards"], regionMap: BREG, palettes: { "amber": { glass: "#e8c070" }, "blue": { glass: "#7aa8e0" } } }, (S) => {
    const cy = -3; O.turned(S, "x", [0, cy, 1.5], -PI / 2, () => S.add(Fn([-2, cy - 2, 0, 2, cy + 2, 6.4], (x, y, z) => max(hypot(x, y - cy) - 1.5, max(-z, z - 4.6 - 1.2 * (0.5 + 0.5 * sin(atan2(y - cy, x) * 3))))), "glassG", { part: "body", a: 0.62, tex: (x, y, z, n) => (x < -0.6 ? "#ffffff" : null) }));
    O.turned(S, "z", [3.6, cy - 1.6, 0], 0.6, () => S.cylX(cy - 1.6, 0.6, 0.6, 2.4, 5, "glassG", { part: "neck", a: 0.62 })); O.shards(S, 1, cy + 1, 2.4, 5, "glassG", 8, { size: 0.9 });
  });
  def("br_plate", { label: "Broken plate (in pieces)", w: 12, d: 10, h: 1, brokenOf: "tw_plate", tags: ["plate", "broken", "china", "pieces", "dropped"], regionMap: BREG, palettes: { "willow blue": { detail: "#4a6ab8" } } }, (S) => {
    const cy = -5; for (let i = 0; i < 4; i++) { const a0 = i * TAU / 4 + 0.3, dx = cos(a0 + PI / 4) * (1 + i * 0.4), dy = sin(a0 + PI / 4) * (1 + i * 0.3); S.add(Fn([-6, cy - 6, 0, 6, cy + 6, 1.2], (x, y, z) => { const px = x - dx, py = y - cy - dy, r = hypot(px, py), a = ((atan2(py, px) - a0) % TAU + TAU) % TAU; return max(max(r - 4.2, max(-z, z - 0.5)), a < PI / 2 - 0.05 ? -1 : 1); }), "chinaB", { part: "piece" + i, tex: (x, y) => (abs(hypot(x - dx, y - cy - dy) - 3.5) < 0.35 ? { m: "cobalt" } : null) }); }
    O.shards(S, 0, cy, 5, 5, "chinaB", 3, { size: 0.8 });
  });
  def("br_pot", { label: "Broken crock (cracked / in pieces)", mount: "floor", w: 12, d: 12, h: 12, states: ["cracked", "in pieces"], brokenOf: "crock_large", tags: ["crock", "pot", "broken", "cracked", "stoneware", "cellar"], regionMap: BREG }, (S, st) => {
    const cy = -6;
    if (st === "cracked") { K.vessel(S, 0, cy, 4.6, 0, 10, "crock", { t: 0.6, part: "crock", tex: (x, y, z, n) => (n[2] < 0.6 && abs(z - 8.6) < 0.5 ? { m: "cobalt" } : n[2] < 0.6 && y > cy && abs(x - sin(z * 0.9) * 1.4) < 0.25 && z > 2 ? { c: "#3a3440" } : null) }); return; }
    S.add(Fn([-5, cy - 5, 0, 5, cy + 5, 6], (x, y, z) => { const r = hypot(x, y - cy); return max(abs(r - 4.3) - 0.4, max(-z, z - 2 - 3 * (0.5 + 0.5 * sin(atan2(y - cy, x) * 2 + 0.6)))); }), "crock", { part: "base" });
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.4, x = cos(a) * 7, y = cy + sin(a) * 5.4; turnedAdd(S, Fn([x - 3, y - 1, 0, x + 3, y + 1, 2.4], (px, py, pz) => max(max(abs(px - x) - 2.4 + pz * 0.3, abs(py - y) - 0.4), max(-pz, pz - 2.2))), "z", [x, y, 0], a + PI / 2, "crock", { part: "sherd" + i, tex: (px, py, pz) => (abs(pz - 1.6) < 0.35 ? { m: "cobalt" } : null) }); }
  });

  // ================================================================================================= BOARDS, WINDOWS, BARREL, CRATE, WAGON
  def("br_boards", { label: "Broken boards (snapped / splintered / a heap)", mount: "floor", w: 24, d: 12, h: 6, states: ["snapped", "splintered", "heap"], tags: ["boards", "planks", "broken", "splintered", "lumber", "firewood", "ruin"], regionMap: BREG, palettes: { "weathered grey": { wood: "#a8a49a" } } }, (S, st) => {
    const cy = -6, plank = (x0, x1, y, z, ang, part, end) => turnedAdd(S, Box(x0, x1, y - 1.6, y + 1.6, z, z + 0.8), "y", [x0, y, z], ang, "pine", { part, grain: "x", tex: (x, yy, zz, n) => (end && abs(x - x1) < 1.2 ? raw(x, yy, zz) : null) });
    if (st === "snapped") { plank(-11, -0.4, cy, 0, -0.18, "a", true); plank(0.4, 11, cy + 0.6, 0, 0.2, "b", false); O.splinters(S, 0, cy, 2, 5, "pine", 2, { len: 2.4 }); return; }
    if (st === "splintered") { S.box(-11, 11, cy - 1.6, cy + 1.6, 0, 0.8, "pine", { part: "plank", grain: "x", cut: [Fn([-3, cy - 3, -1, 3, cy + 3, 2], (x, y) => abs(x) - 1.6 - 1.4 * abs(sin((y - cy) * 2.2)))] }); O.splinters(S, 0, cy + 1, 4, 8, "pine", 7, { len: 3 }); return; }
    for (let i = 0; i < 6; i++) plank(-10 + H(i, 1) * 6, -10 + H(i, 1) * 6 + 10 + H(i, 2) * 8, cy - 4 + i * 1.6, (i % 3) * 0.8, (H(i, 3) - 0.5) * 0.5, "p" + i, i % 2 === 0);
    O.splinters(S, 2, cy + 3, 6, 7, "pine", 11, { len: 2.4 });
  });
  def("br_window", { label: "Broken window (cracked / shattered / boarded up)", mount: "wall", against: "wall", z: 22, w: 26, d: 4, h: 32, states: ["cracked", "shattered", "boarded"], brokenOf: "win_sash", tags: ["window", "broken", "cracked", "shattered", "boarded up", "storm", "ruin"], regionMap: BREG, palettes: { "barn red": { paint: "#a24e40" } } }, (S, st) => {
    const cy = -2, w = 20, h = 28, x0 = -w / 2;
    for (const s of [-1, 1]) S.box(s * (w / 2 + 1.2) - 1.2, s * (w / 2 + 1.2) + 1.2, cy - 2, cy + 1.2, 0, h, "drWhite", { part: "jamb" + s }); S.box(-w / 2 - 2.4, w / 2 + 2.4, cy - 2, cy + 1.6, h, h + 2.4, "drWhite", { part: "head" }); S.box(-w / 2 - 3, w / 2 + 3, cy - 2, cy + 2.6, -1.4, 0, "drWhite", { part: "sill" });
    S.box(x0, -x0, cy - 0.8, cy + 0.4, h / 2 - 0.6, h / 2 + 0.6, "drWhite", { part: "rail" }); for (const zz of [h / 4, h * 3 / 4]) S.box(-0.4, 0.4, cy - 0.6, cy + 0.2, zz - h / 4, zz + h / 4, "drWhite", { part: "muntin" + zz });
    const crack = (x, z) => abs((x * 0.9 + z * 0.5) % 4.6) < 0.25 || abs(hypot(x - 3, z - 18) - 2.6) < 0.2 || (abs(x - 3 - (z - 18) * 0.7) < 0.2 && z > 18);
    if (st === "shattered") { S.box(x0, -x0, cy - 0.3, cy + 0.1, 0, h, "glass", { part: "glass", a: 0.6, cut: [Fn([x0 - 1, cy - 2, 0, -x0 + 1, cy + 2, h], (x, y, z) => 4.8 - hypot(x - 2, (z - 17) * 0.9) + 1.4 * sin(atan2(z - 17, x - 2) * 6))] }); O.shards(S, 0, cy + 4, 5, 9, "shardW", 12, { up: true, size: 1.2 }); return; }
    S.box(x0, -x0, cy - 0.3, cy + 0.1, 0, h, "glass", { part: "glass", a: 0.6, tex: (x, y, z) => (st === "cracked" && crack(x, z) ? "#ffffff" : null) });
    if (st === "boarded") for (const [z, a] of [[6, 0.12], [15, -0.1], [23, 0.06]]) { turnedAdd(S, Box(x0 - 3, -x0 + 3, cy + 1.2, cy + 2, z - 2, z + 2), "y", [0, cy, z], a, "pine", { part: "plank" + z, grain: "x" }); for (const s of [-1, 1]) S.ell(s * (w / 2 + 1.2), cy + 2.1, z + s * a * 10, 0.4, 0.3, 0.4, "ironC", { part: "nail" + z + s }); }
  });
  def("br_barrel", { label: "Staved-in barrel", mount: "floor", solid: true, w: 16, d: 16, h: 18, brokenOf: "hh_barrel_water", tags: ["barrel", "broken", "staved in", "hoops", "ruin", "storm"], regionMap: BREG }, (S) => {
    const cy = -8, prof = (t) => 0.84 + 0.16 * sin(t * PI);
    S.add(Fn([-8, cy - 8, 0, 8, cy + 8, 17], (x, y, z) => { const r = hypot(x, y - cy), rr = 7 * prof(z / 17), a = atan2(y - cy, x); const gone = a > 0.6 && a < 1.9 && z > 3 && z < 15 - (a - 0.6) * 4; return max(max(abs(r - rr + 0.4) - 0.45, max(-z, z - 17 + (a > 0 ? 3 * sin(a) : 0))), gone ? 1 : -1); }), "staveO", { part: "barrel", tex: (x, y, z, n) => (floor((atan2(y - cy, x) / TAU) * 18 + 36) % 2 ? -0.1 : null) });
    S.torus(0, cy, 2, 7 * prof(0.12) + 0.1, 0.38, "z", "hoopI", { part: "hoop1" }); turnedAdd(S, K.shapes.Torus(0, cy, 11, 7, 7, 0.38, "z"), "x", [0, cy, 11], 0.35, "hoopI", { part: "hoop2" }); S.torus(9, cy + 6, 0.4, 6.6, 0.38, "z", "hoopI", { part: "hoop3" });
    for (let i = 0; i < 3; i++) turnedAdd(S, Box(-1, 1, -8, 8, 0, 0.8), "z", [0, 0, 0], 0.4 + i * 0.5, "staveO", { part: "stave" + i, tex: (x, y, z) => (abs(y) > 7 ? raw(x, y, z) : null) });
  });
  def("br_crate", { label: "Smashed crate", mount: "floor", w: 18, d: 14, h: 8, brokenOf: "hh_crate", tags: ["crate", "smashed", "broken", "boards", "ruin"], regionMap: BREG }, (S) => {
    const cy = -7; S.box(-7.6, 7.6, cy - 5.6, cy + 5.6, 0, 0.8, "crateP", { part: "floor", grain: "x" });
    S.box(-7.6, -7, cy - 5.6, cy + 5.6, 0, 7, "crateP", { part: "end", grain: "z", tex: (x, y, z) => (z > 6 - abs(y - cy) * 0.3 ? raw(x, y, z) : null) });
    S.box(-7.6, 2, cy + 5, cy + 5.6, 0, 4.6, "crateP", { part: "side", grain: "x", tex: (x, y, z) => (x > 1 ? raw(x, y, z) : null) });
    for (let i = 0; i < 4; i++) turnedAdd(S, Box(-6, 6, -1.6, 1.6, 0, 0.6), "z", [0, 0, 0], i * 0.8 + 0.3, "crateP", { part: "board" + i }), S.prims[S.prims.length - 1];
    O.splinters(S, 3, cy, 5, 7, "crateP", 13, { len: 3 }); for (let i = 0; i < 3; i++) O.fruit(S, 5 + i * 2.2, cy + 4 - i * 2, 1.5, 1.5, 1.5, 1.4, "appleR", { part: "apple" + i });
  });
  const WAG = ["whole", "broken wheel", "tipped"];
  def("br_wagon", { label: "Farm wagon (whole / broken wheel / tipped)", mount: "floor", solid: true, w: 56, d: 30, h: 26, states: WAG, broken: ["broken wheel", "tipped"], tags: ["wagon", "farm wagon", "cart", "wheel", "broken", "tipped", "yard", "barn"], regionMap: BREG, palettes: { "green and red": { paint: "#7a9468", paint2: "#c0583e" }, "weathered": { paint: "#a8a49a", paint2: "#8a8478" } } }, (S, st) => {
    const cy = -15, wheel = (x, y, r, part, o = {}) => { S.torus(x, y, r, r - 0.8, 0.9, "y", "wagonR", { part, R2: r - 0.8 }); S.torus(x, y, r, r - 0.4, 0.4, "y", "ironC", { part: part + "tire", R2: r - 0.4 }); for (let i = 0; i < 10; i++) { if (o.broken && i % 3 === 0) continue; const a = i * TAU / 10; S.rod([x, y, r], [x + cos(a) * (r - 1), y, r + sin(a) * (r - 1)], 0.4, "wagonR", { part: part + "sp" + i }); } S.cylY(x, r, 1.4, y - 1.2, y + 1.2, "wagonR", { part: part + "hub" }); };
    const body = () => { S.box(-24, 22, cy - 9, cy + 9, 11, 12.4, "wagonG", { part: "bed", grain: "x" }); for (const s of [-1, 1]) S.box(-24, 22, cy + s * 9 - 0.6, cy + s * 9 + 0.6, 12.4, 19, "wagonG", { part: "side" + s, grain: "x", tex: (x, y, z) => (abs(z - 15.6) < 0.3 ? -0.3 : null) }); for (const x of [-24, 22]) S.box(x - 0.6, x + 0.6, cy - 9, cy + 9, 12.4, 19, "wagonG", { part: "end" + x, grain: "y" }); S.cylX(cy, 9, 0.8, -20, 18, "wagonR", { part: "reach" }); for (const x of [-16, 14]) S.cylY(x, 9, 0.9, cy - 11, cy + 11, "ironC", { part: "axle" + x }); S.rod([22, cy, 9], [34, cy, 4], 0.7, "oak", { part: "tongue" }); };
    if (st === "tipped") { O.turned(S, "x", [0, cy + 11, 0], -1.25, () => { body(); for (const [x, y, r] of [[-16, cy - 12, 9], [-16, cy + 12, 9], [14, cy - 12, 7.5], [14, cy + 12, 7.5]]) wheel(x, y, r, "w" + x + y); }); S.ell(0, cy + 20, 1, 8, 3, 1.2, "strawB", { part: "spill" }); return; }
    O.turned(S, "x", [0, cy - 12, 0], st === "broken wheel" ? 0.14 : 0, () => { body(); });
    for (const [x, y, r] of [[-16, cy - 12, 9], [14, cy - 12, 7.5]]) wheel(x, y, r, "w" + x + y);
    if (st === "broken wheel") { turnedAdd(S, K.shapes.Torus(14, cy + 14, 1, 6.6, 6.6, 0.9, "z"), "x", [14, cy + 14, 1], 0.06, "wagonR", { part: "fallen" }); O.splinters(S, 14, cy + 14, 4, 5, "wagonR", 17, { len: 3 }); wheel(-16, cy + 12, 9, "wB"); }
    else for (const [x, y, r] of [[-16, cy + 12, 9], [14, cy + 12, 7.5]]) wheel(x, y, r, "w" + x + y);
  });

  // ================================================================================================= DEBRIS (floor decals)
  const deb = (name, label, tags, build, regionMap) => def(name, { cat: "Broken/Debris", label, layer: "floor-decal", w: 14, d: 10, h: 1, states: ["scatter", "few"], tags: ["debris", "scatter", "decal"].concat(tags), regionMap: Object.assign({}, BREG, regionMap || {}) }, (S, st) => build(S, st === "few" ? 0.45 : 1));
  deb("db_glass_shards", "Glass shards", ["glass", "shards", "broken"], (S, k) => O.shards(S, 0, -5, 6, floor(16 * k), "shardW", 21, { size: 1 }));
  deb("db_wood_splinters", "Wood splinters", ["wood", "splinters", "broken"], (S, k) => O.splinters(S, 0, -5, 6, floor(14 * k), "pine", 23, { len: 3 }));
  deb("db_crockery_shards", "Crockery shards", ["china", "crockery", "shards", "broken"], (S, k) => O.shards(S, 0, -5, 6, floor(12 * k), "chinaB", 25, { size: 1.4, tex: (x, y) => (H(floor(x * 2), floor(y * 2)) > 0.65 ? { m: "cobalt" } : null) }));
  deb("db_straw", "Scattered straw", ["straw", "hay", "barn"], (S, k) => O.splinters(S, 0, -5, 6, floor(24 * k), "strawB", 27, { len: 3.4, th: 0.25 }));
  deb("db_plaster", "Plaster and dust", ["plaster", "dust", "rubble", "ruin", "storm"], (S, k) => { S.ell(0, -5, 0, 6, 4, 0.3, "dust", { part: "dust", flat: true }); O.crumbs(S, 0, -5, 5, floor(14 * k), "dust", 29, 0.9); O.shards(S, 1, -5, 5, floor(6 * k), "milk", 31, { size: 1.6, h: 0.6 }); });

  // (the links for intact pieces with more than one broken stand-in)
  const B = V.Broken; if (B) { B.add("sv_tumbler", "br_glass"); B.add("st_bud_vase", "br_vase"); B.add("kw_plate", "br_plate"); B.add("tw_plate_stack", "br_plate"); B.add("crock_jug", "br_pot"); B.add("win_casement", "br_window"); B.add("win_living", "br_window"); B.add("cellar_barrel", "br_barrel"); B.add("hh_rain_barrel", "br_barrel"); B.add("hh_crate_slat", "br_crate"); B.add("chair_windsor", "br_chair"); B.add("table_dining", "br_table"); }
  if (root.document) O.register(L, "3d");
  V.LibBreakage = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
