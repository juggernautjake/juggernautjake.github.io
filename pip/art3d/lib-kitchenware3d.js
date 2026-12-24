// KITCHENWARE (2026-10-06, the owner: "… utensils and plates and bowls and pots and pans …"): what the tableware, serving and
// workbox libraries (art3d/lib-tableware3d.js, lib-serving3d.js, lib-workbox3d.js) don't have yet, on the objects kit
// (art3d/lib-objkit3d.js; 8 rotations, free scale, recolour by region with presets, states, both styles).
// POTS AND PANS: an enamel stockpot (lidded / open / steaming ×3), a copper saucepan (empty / milk), a sheet-iron frying pan
// (empty / eggs / bacon), a cast-iron skillet (empty / cornbread), a DUTCH OVEN on its legs (shut / stew / steaming ×3), a
// cast-iron tea kettle (cold / steaming ×3). UTENSILS: a crock of spoons and ladles, wooden spoons, a carving knife and
// fork, a butcher knife, a cleaver (lying / stuck in its block), a tin sieve, an enamel colander, a box grater, a big
// stoneware mixing bowl (empty / batter). WARES OF EVERY MATERIAL (params.of: tin, pewter, china, wood, stoneware): a bowl and
// a plate (empty / full); a tin cup, a stoneware mug; a GLASS (params.kind tumbler / goblet / jelly glass; empty / water /
// milk / cider); a BOTTLE (params.kind vinegar / sarsaparilla / medicine / milk; full / empty); a stoneware JUG (corked).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-kitchenware3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2, sqrt } = Math, L = "kitchenware", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Kitchen/Pots, pans and wares" }, meta), build);
  const Fn = K.shapes.Fn, Box = K.shapes.Box;
  const num = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };
  const STEAM3 = ["steaming", "steaming1", "steaming2"], SANIM = { steaming: { frames: STEAM3, fps: 4 } };
  const KREG = { castI: "metal", tinW: "metal", copper: "metal", pewterK: "metal", ironC: "metal2", enamelB: "ceramic", enamelW: "ceramic2", stoneW: "ceramic", woodB: "wood", chinaB: "ceramic", cobalt: "detail", brass: "metal2", cork: "detail2", milk: "contents", stewB: "contents", loaf: "contents", yolk: "contents2", eggW: "contents3", bacon: "contents", bread: "contents", glass: "glass", water: "contents", tea: "contents" };
  const MAT = { tin: "tinW", pewter: "pewterK", china: "chinaB", wood: "woodB", stoneware: "stoneW" };
  const handle = (S, a, b, r, m, part) => S.rod(a, b, r, m, { part, r1: r * 0.8 });

  // ================================================================================================= POTS AND PANS
  def("kw_stockpot", { label: "Stockpot (enamel, lidded)", mount: "floor", w: 14, d: 12, h: 12, states: ["lidded", "open"].concat(STEAM3), anim: SANIM, tags: ["stockpot", "pot", "enamel", "graniteware", "soup", "stove"], regionMap: KREG, palettes: { "grey graniteware": { ceramic: "#a8b0bc" }, "red enamel": { ceramic: "#c45c4a" } } }, (S, st) => {
    const cy = -6; K.vessel(S, 0, cy, 5.6, 0, 9, "enamelB", { t: 0.5, part: "pot", gloss: true, tex: (x, y, z, n) => K.speck(x, y, z) ? { m: "enamelW" } : null });
    for (const s of [-1, 1]) S.torus(s * 6, cy, 7.6, 1, 0.3, "x", "enamelB", { part: "ear" + s });
    if (st === "lidded" || st.startsWith("steaming")) { S.cyl(0, cy, 5.8, 9, 9.8, "enamelB", { part: "lid", prof: (t) => 1 - t * 0.2 }); S.ell(0, cy, 10.2, 1, 1, 0.6, "enamelW", { part: "knob" }); }
    if (st === "open") S.cyl(0, cy, 5, 6.4, 7, "stewB", { part: "stew" });
    if (st.startsWith("steaming")) K.steam(S, 2, cy, 10, num(st));
  });
  def("kw_saucepan", { label: "Saucepan (copper, long handle)", w: 14, d: 8, h: 5, states: ["empty", "milk"], tags: ["saucepan", "copper", "pan", "milk", "sauce", "stove"], regionMap: KREG, palettes: { "tin": { metal: "#cdd5de" }, "enamel": { metal: "#7aa0d8" } } }, (S, st) => {
    const cy = -4; K.vessel(S, -2, cy, 3.4, 0, 4, "copper", { t: 0.4, part: "pan", gloss: true }); handle(S, [1.4, cy, 3.6], [7, cy, 4.4], 0.45, "ironC", "handle");
    if (st === "milk") S.cyl(-2, cy, 3, 2.4, 3, "milk", { part: "milk" });
  });
  def("kw_frying_pan", { label: "Frying pan (sheet iron)", w: 16, d: 9, h: 3, states: ["empty", "eggs", "bacon"], tags: ["frying pan", "pan", "iron", "eggs", "bacon", "breakfast", "stove"], regionMap: KREG }, (S, st) => {
    const cy = -4.5; K.vessel(S, -2.6, cy, 4.4, 0, 1.6, "ironC", { t: 0.4, part: "pan", prof: (t) => 0.86 + 0.14 * t }); handle(S, [1.8, cy, 1.4], [8, cy, 2.6], 0.4, "ironC", "handle");
    if (st === "eggs") for (const x of [-4, -1.2]) { S.ell(x, cy, 0.7, 1.6, 1.5, 0.25, "eggW", { part: "w" + x }); S.ell(x + 0.2, cy, 0.9, 0.7, 0.7, 0.35, "yolk", { part: "y" + x }); }
    if (st === "bacon") for (let i = 0; i < 3; i++) S.add(S.turned(Box(-5.6, 0.4, cy - 2 + i * 1.5, cy - 1.2 + i * 1.5, 0.5, 0.9), "x", [0, cy, 0.7], sin(i * 2) * 0.1), "bacon", { part: "b" + i, tex: (x) => (floor(x * 1.4) % 2 ? { m: "eggW" } : null) });
  });
  def("kw_skillet", { label: "Cast-iron skillet", w: 15, d: 10, h: 3, states: ["empty", "cornbread"], tags: ["skillet", "cast iron", "cornbread", "pan", "stove", "hearth"], regionMap: KREG }, (S, st) => {
    const cy = -5; K.vessel(S, -2, cy, 4.8, 0, 2, "castI", { t: 0.6, part: "skillet" }); handle(S, [2.6, cy, 1.8], [7.2, cy, 2.2], 0.6, "castI", "handle"); S.ell(-6.8, cy, 1.8, 0.8, 0.8, 0.3, "castI", { part: "lip" });
    if (st === "cornbread") S.cyl(-2, cy, 4.2, 0.6, 1.8, "loaf", { part: "cornbread", tex: (x, y, z, n) => (n[2] > 0.5 && (abs(x + 2) < 0.2 || abs(y - cy) < 0.2) ? -0.3 : n[2] > 0.5 ? { m: "yolk", a: -0.1 } : null) });
  });
  def("kw_dutch_oven", { label: "Dutch oven (legs, bail, coal lid)", mount: "floor", w: 14, d: 12, h: 11, states: ["shut", "stew"].concat(STEAM3), anim: SANIM, tags: ["dutch oven", "cast iron", "camp oven", "hearth", "stew", "bread"], regionMap: KREG }, (S, st) => {
    const cy = -6; for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; S.rod([cos(a) * 3.6, cy + sin(a) * 3.6, 2], [cos(a) * 4, cy + sin(a) * 4, 0], 0.5, "castI", { part: "leg" + i }); }
    K.vessel(S, 0, cy, 5.4, 2, 7.6, "castI", { t: 0.6, part: "oven", prof: (t) => 0.9 + 0.1 * sin(t * PI) });
    S.torus(0, cy, 8, 5.6, 0.3, "y", "ironC", { part: "bail", clip: [Box(-7, 7, cy - 2, cy + 2, 7.6, 14)] });
    if (st !== "stew") { S.cyl(0, cy, 5.8, 7.6, 8.4, "castI", { part: "lid" }); S.torus(0, cy, 8.4, 5.4, 0.4, "z", "castI", { part: "lip" }); S.torus(0, cy, 9, 1.2, 0.3, "y", "castI", { part: "loop" }); }
    else S.cyl(0, cy, 4.8, 5.6, 6.2, "stewB", { part: "stew" });
    if (st.startsWith("steaming")) K.steam(S, 1.6, cy, 8.6, num(st));
  });
  def("kw_kettle_iron", { label: "Tea kettle (cast iron)", w: 12, d: 9, h: 10, states: ["cold"].concat(STEAM3), anim: SANIM, tags: ["kettle", "cast iron", "tea", "stove", "steam"], regionMap: KREG, palettes: { "black japanned": { metal: "#403a4a" } } }, (S, st) => {
    const cy = -4.5; S.cyl(0, cy, 4, 0, 6, "castI", { part: "body", prof: (t) => 0.8 + 0.25 * sin(t * PI) }); S.cyl(0, cy, 2.4, 6, 7, "castI", { part: "lid" }); S.ell(0, cy, 7.4, 0.7, 0.7, 0.5, "brass", { part: "knob" });
    S.rod([3.2, cy, 2.4], [6, cy, 6.4], 0.6, "castI", { part: "spout", r1: 0.35 }); S.torus(0, cy, 7.4, 3.2, 0.35, "x", "castI", { part: "handle", clip: [Box(-5, 5, cy - 4, cy + 4, 7, 12)] });
    if (st.startsWith("steaming")) K.steam(S, 6.2, cy, 6.6, num(st), 2);
  });

  // ================================================================================================= UTENSILS
  const spoon = (S, a, b, bowlR, m, part) => { S.rod(a, b, 0.28, m, { part }); const [x, y, z] = b, dx = b[0] - a[0], dy = b[1] - a[1], L0 = hypot(dx, dy) || 1; S.ell(x + dx / L0 * bowlR, y + dy / L0 * bowlR, z, bowlR, bowlR * 0.7, 0.35, m, { part: part + "b" }); };
  def("kw_utensil_crock", { label: "Crock of spoons and ladles", w: 8, d: 8, h: 14, tags: ["utensils", "crock", "spoons", "ladle", "spatula", "kitchen", "counter"], regionMap: Object.assign({ crock: "ceramic" }, KREG), palettes: { "brown glaze": { ceramic: "#9a5e30" } } }, (S) => {
    const cy = -4; K.vessel(S, 0, cy, 3.2, 0, 6, "crock", { t: 0.5, part: "crock", tex: (x, y, z, n) => (n[2] < 0.6 && abs(z - 4.8) < 0.4 ? { m: "cobalt" } : null) });
    S.rod([-0.6, cy, 3], [-2.4, cy - 0.6, 12], 0.35, "woodB", { part: "spoonH" }); S.ell(-2.6, cy - 0.7, 12.8, 0.9, 0.6, 1.2, "woodB", { part: "spoonB" });
    S.rod([0.6, cy, 3], [2.6, cy + 0.4, 13], 0.3, "tinW", { part: "ladleH" }); S.vessel(2.8, cy + 0.4, 1.3, 13, 14.2, "tinW", { part: "ladleB" });
    S.rod([0, cy + 0.6, 3], [0.4, cy + 1.2, 11], 0.3, "woodB", { part: "spatH" }); S.box(-0.4, 1.2, cy + 1, cy + 1.4, 11, 13.4, "tinW", { part: "spatB" });
  });
  def("kw_spoons_wood", { label: "Wooden spoons", w: 10, d: 6, h: 1, tags: ["wooden spoons", "spoons", "utensils", "stirring", "kitchen"], regionMap: KREG, palettes: { "maple": { wood: "#e4c08a" } } }, (S) => {
    const cy = -3; spoon(S, [-4.4, cy - 1.4, 0.4], [2.6, cy - 1.4, 0.4], 1.2, "woodB", "s1"); spoon(S, [-4.6, cy + 1.2, 0.4], [1.6, cy + 1.6, 0.4], 1, "woodB", "s2");
  });
  def("kw_carving_set", { label: "Carving knife and fork", w: 12, d: 6, h: 1, tags: ["carving knife", "carving fork", "roast", "Sunday dinner", "cutlery"], regionMap: KREG }, (S) => {
    const cy = -3; S.box(-5.4, -1.4, cy - 1.8, cy - 0.9, 0.2, 0.8, "woodB", { part: "kh", r: 0.3 }); S.add(Fn([-1.4, cy - 2, 0.2, 5.6, cy - 0.6, 0.5], (x, y, z) => max(max(-1.4 - x, x - 5.4), max(abs(y - cy + 1.35) - 0.6 + max(0, x - 3.8) * 0.35, max(0.2 - z, z - 0.45)))), "tinW", { part: "blade", tex: (x, y) => (y > cy - 1.1 ? 0.25 : null) });
    S.box(-5.4, -1.8, cy + 0.8, cy + 1.6, 0.2, 0.8, "woodB", { part: "fh", r: 0.3 }); for (const dy of [-0.3, 0.3]) S.rod([-1.8, cy + 1.2, 0.5], [4.4, cy + 1.2 + dy, 0.5], 0.2, "tinW", { part: "tine" + dy });
  });
  def("kw_butcher_knife", { label: "Butcher knife", w: 10, d: 4, h: 1, tags: ["knife", "butcher knife", "kitchen", "cutlery"], regionMap: KREG }, (S) => {
    const cy = -2; S.box(-4.6, -1, cy - 0.5, cy + 0.5, 0.2, 0.9, "woodB", { part: "handle", r: 0.3, tex: (x) => (abs(x + 2) < 0.3 || abs(x + 3.6) < 0.3 ? { m: "brass" } : null) }); S.add(Fn([-1, cy - 1.2, 0.2, 5, cy + 0.6, 0.5], (x, y, z) => max(max(-1 - x, x - 4.8), max(abs(y - cy + 0.25) - 0.75 + max(0, x - 2.8) * 0.4, max(0.2 - z, z - 0.45)))), "tinW", { part: "blade" });
  });
  def("kw_cleaver", { label: "Cleaver", w: 10, d: 6, h: 6, states: ["lying", "in the block"], tags: ["cleaver", "butcher", "chopping block", "meat", "kitchen"], regionMap: KREG }, (S, st) => {
    const cy = -3, f = () => { S.box(-4.6, -0.6, cy - 0.5, cy + 0.5, 0.2, 0.9, "woodB", { part: "handle", r: 0.3 }); S.box(-0.6, 4.4, cy - 2.4, cy + 0.6, 0.2, 0.55, "tinW", { part: "blade", tex: (x, y) => (y < cy - 2 ? 0.25 : abs(x - 3.6) < 0.4 && abs(y - cy) < 0.4 ? { c: "#2a2236" } : null) }); };
    if (st === "lying") return f();
    S.cyl(0, cy, 4.4, 0, 4, "woodB", { part: "block", tex: (x, y, z, n) => (n[2] > 0.6 && abs(hypot(x, y - cy) % 1.2) < 0.25 ? -0.2 : null) });
    O.turned(S, "y", [2, cy, 4], -1.2, () => { const a0 = S.add; S.add = (sh, m, o) => a0({ bb: [sh.bb[0], sh.bb[1], sh.bb[2] + 4, sh.bb[3], sh.bb[4], sh.bb[5] + 4], g: (x, y, z, k) => sh.g(x, y, z - 4, k) }, m, o); try { f(); } finally { S.add = a0; } });
  });
  def("kw_sieve", { label: "Sieve (tin, wire mesh)", w: 12, d: 8, h: 3, tags: ["sieve", "sifter", "flour", "tin", "baking"], regionMap: KREG }, (S) => {
    const cy = -4; S.add(Fn([-6, cy - 4, 0, 6, cy + 4, 3], (x, y, z) => { const r = hypot(x + 1.2, y - cy); return max(max(abs(r - 3.6) - 0.3, max(-z, z - 2.6)), 0) * 1 + (r < 3.3 && z < 0.4 && z > 0.1 ? -9 : 0); }), "tinW", { part: "rim", tex: (x, y, z, n) => (hypot(x + 1.2, y - cy) < 3.3 ? ((floor(x * 2.4) + floor(y * 2.4)) % 2 ? -0.35 : 0.1) : null) });
    handle(S, [2.4, cy, 2], [6, cy, 2.6], 0.35, "tinW", "handle");
  });
  def("kw_colander", { label: "Colander (enamel, holes)", w: 11, d: 10, h: 5, tags: ["colander", "strainer", "enamel", "beans", "kitchen"], regionMap: KREG, palettes: { "white enamel": { ceramic: "#eef2f6" } } }, (S) => {
    const cy = -5; K.vessel(S, 0, cy, 4.6, 0.8, 4.6, "enamelB", { t: 0.5, part: "bowl", prof: (t) => 0.7 + 0.3 * sin(t * PI / 2), tex: (x, y, z, n) => (n[2] < 0.7 && (floor(atan2(y - cy, x) * 4) + floor(z * 1.2)) % 2 === 0 && ((atan2(y - cy, x) * 4) % 1 + 1) % 1 < 0.35 && (z * 1.2) % 1 < 0.4 ? { c: "#26222e" } : null) });
    S.cyl(0, cy, 2.6, 0, 0.8, "enamelB", { part: "foot" }); for (const s of [-1, 1]) S.torus(s * 4.9, cy, 4.2, 0.9, 0.3, "x", "enamelB", { part: "ear" + s });
  });
  def("kw_grater", { label: "Box grater (tin)", w: 6, d: 6, h: 9, tags: ["grater", "tin", "cheese", "nutmeg", "kitchen"], regionMap: KREG }, (S) => {
    const cy = -3; S.fn([-2.6, cy - 2.6, 0, 2.6, cy + 2.6, 8], (x, y, z) => { const t = z / 8, hw = 2.4 - t * 0.8; return max(max(abs(x) - hw, abs(y - cy) - hw), max(-z, z - 8)); }, "tinW", { part: "box", tex: (x, y, z, n) => (n[2] < 0.6 && (floor(x * 2 + y * 2) + floor(z * 1.6)) % 2 === 0 ? { c: "#4a4652" } : null), cut: [Box(-1.4, 1.4, cy - 1.4, cy + 1.4, -1, 9)] });
    S.torus(0, cy, 8.8, 1.2, 0.3, "x", "tinW", { part: "handle" });
  });
  def("kw_mixing_bowl", { label: "Mixing bowl (big, stoneware)", w: 14, d: 14, h: 7, states: ["empty", "batter", "dough"], tags: ["mixing bowl", "bowl", "stoneware", "batter", "baking"], regionMap: Object.assign({ crock: "ceramic", bread: "contents" }, KREG), palettes: { "yellowware": { ceramic: "#ecc674" }, "blue banded": { detail: "#5a78a8" } } }, (S, st) => {
    const cy = -7; K.vessel(S, 0, cy, 6.4, 0, 6, "crock", { t: 0.6, part: "bowl", prof: (t) => 0.62 + 0.38 * sin(t * PI / 2), gloss: true, tex: (x, y, z, n) => (n[2] < 0.6 && abs(z - 4.6) < 0.35 ? { m: "cobalt" } : null) });
    if (st === "batter") { S.cyl(0, cy, 5.4, 3.6, 4.2, "porridge", { part: "batter" }); spoon(S, [3.4, cy - 2, 9], [0, cy, 4.4], 1, "woodB", "spoon"); }
    if (st === "dough") S.ell(0, cy, 4.8, 3.6, 3.2, 2.2, "bread", { part: "dough", tex: (x, y, z, n) => (n[2] > 0.6 && H(floor(x), floor(y)) > 0.8 ? 0.1 : null) });
  });

  // ================================================================================================= WARES OF EVERY MATERIAL, CUPS, GLASSES, BOTTLES, JUGS
  const WARE = { of: { def: "tin", of: ["tin", "pewter", "china", "wood", "stoneware"] } };
  def("kw_bowl", { label: "Bowl (tin, pewter, china, wood or stoneware)", w: 8, d: 8, h: 4, states: ["empty", "porridge", "beans"], params: WARE, tags: ["bowl", "tin", "pewter", "china", "wooden", "stoneware", "supper"], regionMap: Object.assign({ porridge: "contents", brown: "contents2" }, KREG) }, (S, st, C, P) => {
    const cy = -4; K.vessel(S, 0, cy, 3.6, 0, 2.8, MAT[P.of], { t: 0.4, part: "bowl", prof: (t) => 0.62 + 0.38 * sin(t * PI / 2), gloss: P.of === "china" || P.of === "stoneware" || P.of === "pewter", tex: (x, y, z, n) => (P.of === "china" && n[2] < 0.6 && abs(z - 2.2) < 0.25 ? { m: "cobalt" } : P.of === "wood" && floor(z * 3 + sin(atan2(y - cy, x) * 3)) % 3 === 0 ? -0.1 : null) });
    if (st !== "empty") S.cyl(0, cy, 3, 1.6, 2.2, st === "beans" ? "brown" : "porridge", { part: "food", tex: (x, y) => (st === "beans" && H(floor(x * 3), floor(y * 3)) > 0.5 ? -0.2 : null) });
  });
  def("kw_plate", { label: "Plate (tin, pewter, china, wood or stoneware)", w: 10, d: 10, h: 2, states: ["empty", "supper", "crumbs"], params: WARE, surfaceOf: () => 1, tags: ["plate", "tin plate", "pewter", "china", "trencher", "stoneware", "supper"], regionMap: Object.assign({ potato: "contents", hamP: "contents2", greens: "contents3", bread: "contents4" }, KREG) }, (S, st, C, P) => {
    const cy = -5; K.vessel(S, 0, cy, 4.6, 0, 1, MAT[P.of], { t: 0.35, part: "plate", prof: (t) => 0.7 + 0.3 * t, gloss: P.of !== "wood" && P.of !== "tin", tex: (x, y, z, n) => (P.of === "china" && abs(hypot(x, y - cy) - 4) < 0.3 ? { m: "cobalt", in: true } : null) });
    if (st === "supper") { S.ell(-1.4, cy - 0.6, 1, 1.6, 1.4, 0.8, "potato", { part: "mash" }); S.ell(1.4, cy + 0.4, 0.8, 1.8, 1.2, 0.5, "hamP", { part: "ham" }); S.ell(0, cy + 2, 0.7, 1.4, 0.7, 0.4, "greens", { part: "beans" }); }
    if (st === "crumbs") O.crumbs(S, 0, cy, 2.4, 6, "bread", 2, 0.4);
  });
  def("kw_cup_tin", { label: "Tin cup", w: 6, d: 5, h: 4, states: ["empty", "water", "coffee"], tags: ["tin cup", "cup", "camp", "water", "coffee"], regionMap: Object.assign({ coffee: "contents" }, KREG) }, (S, st) => {
    const cy = -2.5; K.vessel(S, -0.6, cy, 1.9, 0, 3.4, "tinW", { t: 0.3, part: "cup", tex: (x, y, z, n) => (n[2] < 0.6 && abs(z - 3.2) < 0.25 ? 0.25 : null) }); S.torus(1.6, cy, 1.9, 1, 0.25, "y", "tinW", { part: "handle" });
    if (st !== "empty") S.cyl(-0.6, cy, 1.6, 2.2, 2.8, st === "coffee" ? "coffee" : "water", { part: "drink" });
  });
  def("kw_mug_stone", { label: "Stoneware mug", w: 6, d: 5, h: 5, states: ["empty", "cider", "milk"], tags: ["mug", "stoneware", "cider", "milk", "GrandPip"], regionMap: Object.assign({ crock: "ceramic", tea: "contents" }, KREG), palettes: { "brown glaze": { ceramic: "#9a5e30" } } }, (S, st) => {
    const cy = -2.5; K.vessel(S, -0.6, cy, 2, 0, 4, "crock", { t: 0.4, part: "mug", gloss: true, prof: (t) => 0.92 + 0.08 * t, tex: (x, y, z, n) => (n[2] < 0.6 && abs(z - 3.2) < 0.3 ? { m: "cobalt" } : null) }); S.torus(1.8, cy, 2, 1.1, 0.35, "y", "crock", { part: "handle" });
    if (st !== "empty") S.cyl(-0.6, cy, 1.6, 2.8, 3.4, st === "cider" ? "tea" : "milk", { part: "drink" });
  });
  const GLASS = { kind: { def: "tumbler", of: ["tumbler", "goblet", "jelly glass"] } }, DRINK = { water: "water", milk: "milk", cider: "tea" };
  def("kw_glass", { label: "Glass (tumbler, goblet or jelly glass)", w: 4, d: 4, h: 6, states: ["empty", "water", "milk", "cider"], params: GLASS, tags: ["glass", "tumbler", "goblet", "jelly glass", "pressed glass", "drink"], regionMap: KREG, palettes: { "green glass": { glass: "#a8d8b0" }, "amber": { glass: "#e8c070" } } }, (S, st, C, P) => {
    const cy = -2, k = P.kind;
    if (k === "goblet") { S.cyl(0, cy, 1.4, 0, 0.4, "glass", { part: "foot", a: 0.6 }); S.cyl(0, cy, 0.3, 0.4, 2.6, "glass", { part: "stem", a: 0.6 }); K.vessel(S, 0, cy, 1.6, 2.6, 5.4, "glass", { t: 0.25, part: "bowl", a: 0.6, prof: (t) => 0.7 + 0.3 * sin(t * PI / 2) }); if (st !== "empty") S.cyl(0, cy, 1.3, 3.4, 4.6, DRINK[st], { part: "drink" }); return; }
    const hgt = k === "jelly glass" ? 3.2 : 4.4;
    K.vessel(S, 0, cy, k === "jelly glass" ? 1.6 : 1.5, 0, hgt, "glass", { t: 0.25, part: "glass", a: 0.62, prof: (t) => (k === "jelly glass" ? 1 : 0.88 + 0.12 * t), tex: (x, y, z, n) => (n[2] < 0.6 && x < -0.6 ? "#ffffff" : k === "jelly glass" && n[2] < 0.6 && floor(atan2(y - cy, x) * 3) % 2 ? 0.15 : null) });
    if (st !== "empty") S.cyl(0, cy, 1.2, 0.4, hgt - 1, DRINK[st], { part: "drink", a: st === "water" ? 0.62 : 0.5 });
  });
  const BOT = { vinegar: { m: "glassA", h: 9, label: "#f2e8cc" }, sarsaparilla: { m: "glassB", h: 8, label: "#e88a74" }, medicine: { m: "glassB", h: 6, label: "#ffffff" }, milk: { m: "glass", h: 8, label: null } };
  def("kw_bottle", { label: "Bottle (vinegar, sarsaparilla, medicine or milk)", w: 4, d: 4, h: 10, states: ["full", "empty"], params: { kind: { def: "vinegar", of: ["vinegar", "sarsaparilla", "medicine", "milk"] } }, tags: ["bottle", "vinegar", "sarsaparilla", "medicine", "milk bottle", "glass", "pantry"], regionMap: Object.assign({ paperW: "paper" }, KREG), palettes: { "green glass": { glass: "#a8d8b0" } } }, (S, st, C, P) => {
    const cy = -2, B = BOT[P.kind], h = B.h;
    S.cyl(0, cy, 1.5, 0, h * 0.62, B.m, { part: "body", a: 0.62, tex: (x, y, z, n) => (B.label && n[2] < 0.6 && y > cy && abs(z - h * 0.32) < h * 0.13 ? { c: B.label } : n[2] < 0.6 && x < -0.7 ? 0.3 : null) });
    S.cyl(0, cy, 1.5, h * 0.62, h * 0.85, B.m, { part: "shoulder", a: 0.62, prof: (t) => 1 - t * 0.6 }); S.cyl(0, cy, 0.6, h * 0.85, h, B.m, { part: "neck", a: 0.62 });
    if (P.kind === "milk") { if (st === "full") S.cyl(0, cy, 1.25, 0.3, h * 0.8, "milk", { part: "milk" }); S.cyl(0, cy, 0.7, h, h + 0.4, "paperW", { part: "cap" }); } else if (st === "full") S.cyl(0, cy, 0.5, h, h + 1, "cork", { part: "cork" });
  });
  def("kw_jug", { label: "Stoneware jug (corked)", mount: "floor", w: 8, d: 8, h: 12, params: { glaze: { def: "salt", of: ["salt", "albany", "two-tone"] } }, tags: ["jug", "stoneware", "molasses", "cider", "vinegar", "cellar"], regionMap: Object.assign({ crock: "ceramic", rockingham: "ceramic2" }, KREG) }, (S, st, C, P) => {
    const cy = -4, top = P.glaze === "salt" ? "crock" : "rockingham", bot = P.glaze === "albany" ? "rockingham" : "crock";
    S.cyl(0, cy, 3.4, 0, 7.4, bot, { part: "body", prof: (t) => 0.86 + 0.18 * sin(t * PI * 0.8), tex: (x, y, z, n) => (z > 5.2 ? { m: top } : P.glaze === "salt" && n[2] < 0.6 && abs(z - 3.6) < 1.2 && y > cy && abs(x) < 1.2 ? { m: "cobalt" } : null) });
    S.cyl(0, cy, 3.2, 7.4, 9.6, top, { part: "shoulder", prof: (t) => 1 - t * 0.66 }); S.cyl(0, cy, 1, 9.6, 10.8, top, { part: "neck" }); S.cyl(0, cy, 0.7, 10.6, 11.8, "cork", { part: "cork" });
    S.torus(2.6, cy, 8.6, 1.4, 0.4, "y", top, { part: "handle", clip: [Box(1.6, 5, cy - 1, cy + 1, 6, 12)] });
  });

  if (root.document) O.register(L, "3d");
  V.LibKitchenware = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
