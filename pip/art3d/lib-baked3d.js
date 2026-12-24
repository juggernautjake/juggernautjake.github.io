// BAKED GOODS, SANDWICHES AND SUPPER (2026-10-06, the owner: "… baked goods and sandwiches …"): on the objects kit
// (art3d/lib-objkit3d.js; 8 rotations, free scale, recolour by region with presets, states, both styles).
// A LOAF (params.kind white / rye / braided; whole / sliced / the heel), dinner ROLLS heaped on a plate, a pan of BISCUITS
// (full / half), SCONES on a plate, a tin of MUFFINS (full / few), a baking sheet of COOKIES (dough / baked / few), a POUND
// CAKE (whole / sliced), an ICED CAKE on its stand (plain / candles lit ×4 with light meta / candles out), a plate of
// sugared DOUGHNUTS, a pan of CINNAMON BUNS (full / few); a SANDWICH (params.kind ham / cheese / egg / jam; on a plate /
// wrapped in paper and string / half eaten), a plate of SANDWICHES cut in triangles; a BOWL of stew or soup (params.kind
// stew / tomato / pea / porridge; steaming ×3 / cold / empty), a row of JAM jars, a HONEYCOMB on a plate (dripping ×2),
// EGGS (whole / one cracked / fried on a plate).
// Scale: a loaf 10 long, a plate 10 across, a bowl 8. Period: the farmhouse oven, the dinner pail.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-baked3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2, sqrt } = Math, L = "baked", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Food/Baked and supper" }, meta), build);
  const Fn = K.shapes.Fn, Box = K.shapes.Box;
  const num = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };
  const BREG = { loaf: "contents", loafD: "contents", bread: "contents2", crust: "contents", crumb: "contents2", icing: "detail", sugarG: "detail", cinnamon: "detail2", choc: "detail2", chinaB: "ceramic", tinW: "metal", castI: "metal", woodB: "wood", paperW: "paper", strawB: "detail3", wax: "wax", flame: "flame" };
  const plate = (S, cy, r, part = "plate") => K.vessel(S, 0, cy, r, 0, 1, "chinaB", { t: 0.4, part, prof: (t) => 0.75 + 0.25 * t, gloss: true });
  const pan = (S, cy, w, d, h, m = "tinW") => S.box(-w / 2, w / 2, cy - d / 2, cy + d / 2, 0, h, m, { part: "pan", cut: [Box(-w / 2 + 0.5, w / 2 - 0.5, cy - d / 2 + 0.5, cy + d / 2 - 0.5, 0.5, h + 1)], tex: (x, y, z, n) => (n[2] > 0.5 ? -0.1 : null) });
  // a domed bun / roll / biscuit at (x, y) of radius r, height h, browned on top
  const bun = (S, x, y, z, r, h, m = "loaf", part = "bun", o = {}) => S.add(Fn([x - r - 1, y - r - 1, z, x + r + 1, y + r + 1, z + h + 1], (px, py, pz) => { const rr = hypot(px - x, (py - y) * (o.ry || 1)); return max(rr - r * (1 - 0.18 * ((pz - z) / h) ** 2), max(z - pz, pz - z - h * sqrt(max(0, 1 - (rr / (r + 0.01)) ** 2.4)))); }), m, { part, d: 2, tex: o.tex || ((px, py, pz, n) => (n[2] > 0.6 ? 0.06 : -0.12)) });

  // ================================================================================================= BREAD AND BAKING
  def("fd_loaf", { label: "Loaf of bread", w: 12, d: 7, h: 6, states: ["whole", "sliced", "heel"], params: { kind: { def: "white", of: ["white", "rye", "braided"] } }, interact: { label: "Cut a slice" }, tags: ["bread", "loaf", "rye", "braided", "baking", "food"], regionMap: BREG }, (S, st, C, P) => {
    const cy = -3.5, m = P.kind === "rye" ? "loafD" : "loaf", x1 = st === "sliced" ? 2 : st === "heel" ? -2.6 : 5;
    if (P.kind === "braided" && st === "whole") { for (let i = 0; i < 5; i++) { const x = -4.4 + i * 2.2; bun(S, x, cy + (i % 2 ? 0.8 : -0.8), 0, 1.9, 3.6, m, "plait" + i); bun(S, x + 1.1, cy + (i % 2 ? -0.8 : 0.8), 0, 1.7, 3.2, m, "plaitB" + i); } return; }
    S.add(Fn([-6, cy - 4, 0, x1 + 0.2, cy + 4, 7], (x, y, z) => { const t = (y - cy) / 3.3, top = 3.6 + 1.6 * sqrt(max(0, 1 - t * t)); return max(max(abs(y - cy) - 3.3, -5.4 - x + (z > 3 ? (z - 3) * 0.3 : 0)), max(max(-z, z - top), x - x1)); }), m, { part: "loaf",
      tex: (x, y, z, n) => (n[0] > 0.6 && x > x1 - 0.4 ? (abs(y - cy) > 2.8 || z < 0.6 ? null : { m: "bread", a: H(floor(y * 2), floor(z * 2)) > 0.8 ? -0.15 : 0 }) : n[2] > 0.5 && P.kind !== "rye" && abs(((x + 30) % 2.6) - 1.3) < 0.3 ? -0.2 : P.kind === "rye" && H(floor(x * 2), floor(y * 2)) > 0.88 ? { m: "strawB" } : null) });
    if (st === "sliced") for (let i = 0; i < 3; i++) S.add(S.turned(Box(2.6 + i * 1.3, 3.4 + i * 1.3, cy - 3.2, cy + 3.2, 0, 5), "y", [2.6 + i * 1.3, cy, 0], 0.35 + i * 0.15), "bread", { part: "slice" + i, tex: (x, y, z, n) => (abs(n[0]) < 0.6 || abs(y - cy) > 2.8 || z > 4.4 ? { m: m } : null) });
  });
  def("fd_rolls", { label: "Dinner rolls (heaped on a plate)", w: 11, d: 11, h: 5, states: ["full", "few"], tags: ["rolls", "dinner rolls", "bread", "supper", "baking", "food"], regionMap: BREG }, (S, st) => {
    const cy = -5.5; plate(S, cy, 5.2); const pts = [[-2.2, -1.2, 1], [1.8, -1.6, 1], [0, 1.8, 1], [0, -0.2, 2.6], [-2.4, 1.8, 1], [2.4, 1.4, 1]].slice(0, st === "few" ? 2 : 6);
    pts.forEach(([x, y, z], i) => bun(S, x, cy + y, z, 1.8, 2.2, "loaf", "roll" + i, { tex: (px, py, pz, n) => (n[2] > 0.6 ? (abs(px - x) < 0.25 ? -0.25 : 0.1) : -0.12) }));
  });
  def("fd_biscuits", { label: "Pan of biscuits", w: 14, d: 10, h: 4, states: ["full", "half"], tags: ["biscuits", "pan", "breakfast", "buttermilk", "baking", "food"], regionMap: BREG }, (S, st) => {
    const cy = -5; pan(S, cy, 13.6, 9.6, 1.2); for (let i = 0; i < (st === "half" ? 3 : 6); i++) bun(S, -4.2 + (i % 3) * 4.2, cy - 2 + floor(i / 3) * 4, 0.5, 1.9, 2.6, "crust", "b" + i, { tex: (x, y, z, n) => (n[2] > 0.6 ? 0.12 : z < 1.6 ? { m: "crumb" } : -0.08) });
  });
  def("fd_scones", { label: "Scones (on a plate)", w: 11, d: 11, h: 4, tags: ["scones", "tea", "currants", "baking", "food"], regionMap: BREG }, (S) => {
    const cy = -5.5; plate(S, cy, 5.2);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; S.add(S.turned(Fn([-2.2, -2.2, 0, 2.2, 2.2, 3], (x, y, z) => max(max(-y - 0.4, y - 1.8 + abs(x) * 0.9), max(1 - z, z - 3 + abs(y) * 0.15))), "z", [0, 0, 0], a), "crust", { part: "s" + i, tex: (x, y, z) => (H(floor(x * 3), floor(y * 3 + z)) > 0.85 ? { c: "#4a2a26" } : null) }); const p = S.prims[S.prims.length - 1], g0 = p.g, dx = cos(a + PI / 2) * 0.4, dy = cy + sin(a + PI / 2) * 0.4; p.g = (x, y, z, k) => g0(x - dx, y - dy, z, k); p.bb = [p.bb[0] + dx, p.bb[1] + dy, p.bb[2], p.bb[3] + dx, p.bb[4] + dy, p.bb[5]]; }
  });
  def("fd_muffins", { label: "Muffin tin (six)", w: 14, d: 10, h: 4, states: ["full", "few"], tags: ["muffins", "tin", "blueberry", "baking", "breakfast", "food"], regionMap: BREG, palettes: { "corn muffins": { contents: "#f2c650" } } }, (S, st) => {
    const cy = -5; S.box(-6.6, 6.6, cy - 4.6, cy + 4.6, 0, 1.4, "tinW", { part: "tin", tex: (x, y, z, n) => (n[2] > 0.5 && hypot(((x + 66) % 4.4) - 2.2, ((y - cy + 44) % 4.4) - 2.2) < 1.8 ? -0.35 : null) });
    for (let i = 0; i < 6; i++) { if (st === "few" && i % 2) continue; const x = -4.4 + (i % 3) * 4.4, y = cy - 2.2 + floor(i / 3) * 4.4; bun(S, x, y, 1.2, 2, 2.4, "loaf", "m" + i, { tex: (px, py, pz, n) => (H(floor(px * 3), floor(py * 3)) > 0.86 ? { m: "berry" } : n[2] > 0.6 ? 0.1 : -0.1) }); }
  });
  def("fd_cookies_tray", { label: "Baking sheet of cookies", w: 16, d: 11, h: 2, states: ["dough", "baked", "few"], tags: ["cookies", "baking sheet", "oven", "sugar cookies", "baking", "food"], regionMap: BREG }, (S, st) => {
    const cy = -5.5; S.box(-7.8, 7.8, cy - 5.2, cy + 5.2, 0, 0.5, "tinW", { part: "sheet", tex: (x, y, z, n) => (abs(abs(x) - 7.5) < 0.3 || abs(abs(y - cy) - 4.9) < 0.3 ? 0.15 : null) });
    for (let i = 0; i < 12; i++) { if (st === "few" && i % 3) continue; const x = -5.6 + (i % 4) * 3.7, y = cy - 3.4 + floor(i / 4) * 3.4; S.cyl(x, y, st === "dough" ? 1.2 : 1.45, 0.5, st === "dough" ? 1.6 : 1.1, st === "dough" ? "bread" : "crust", { part: "c" + i, d: 2, tex: (px, py, pz, n) => (n[2] > 0.5 && H(floor(px * 3), floor(py * 3)) > 0.85 ? { m: "choc" } : null) }); }
  });
  def("fd_pound_cake", { label: "Pound cake", w: 12, d: 7, h: 5, states: ["whole", "sliced"], tags: ["pound cake", "cake", "tea", "baking", "dessert", "food"], regionMap: BREG }, (S, st) => {
    const cy = -3.5, x1 = st === "sliced" ? 2.4 : 5;
    S.box(-5, x1, cy - 2.8, cy + 2.8, 0, 4, "crust", { part: "cake", r: 0.5, tex: (x, y, z, n) => (n[0] > 0.6 && x > x1 - 0.3 ? { m: "cheese", a: 0.1 } : n[2] > 0.6 && abs(y - cy) < 0.5 ? -0.25 : null) });
    if (st === "sliced") for (let i = 0; i < 2; i++) S.add(S.turned(Box(3 + i * 1.4, 3.9 + i * 1.4, cy - 2.6, cy + 2.6, 0, 3.8), "y", [3 + i * 1.4, cy, 0], 0.5 + i * 0.2), "cheese", { part: "slice" + i, tex: (x, y, z) => (z > 3.3 || abs(y - cy) > 2.3 ? { m: "crust" } : null) });
  });
  const CANDLE = ["plain", "lit", "lit1", "lit2", "lit3", "out"];
  def("fd_cake_iced", { label: "Iced cake on its stand (birthday candles)", w: 13, d: 13, h: 14, states: CANDLE, anim: { lit: { frames: ["lit", "lit1", "lit2", "lit3"], fps: 6 } }, interact: { label: "Make a wish" },
    light: K.light({ at: { x: 0, y: -6.5, z: 14 }, reach: 28, intensity: 0.55, rule: "manual", state: { lit: { intensity: 0.55 }, out: { emits: false, intensity: 0 }, plain: { emits: false, intensity: 0 } } }),
    tags: ["cake", "iced", "birthday", "candles", "stand", "dessert", "party", "food"], regionMap: Object.assign({ jamR: "detail2", glass: "ceramic2" }, BREG), palettes: { "chocolate icing": { detail: "#784830" }, "pink icing": { detail: "#f0b0c0" } } }, (S, st, C) => {
    const cy = -6.5; S.cyl(0, cy, 2, 0, 4, "glass", { part: "stand", prof: (t) => (t < 0.2 ? 1.6 : 0.6) }); S.cyl(0, cy, 6.2, 4, 4.6, "glass", { part: "top" });
    S.cyl(0, cy, 5.2, 4.6, 9.6, "icing", { part: "cake", tex: (x, y, z, n) => (n[2] < 0.6 && abs(z - 7.1) < 0.35 ? { m: "jamR", a: 0.25 } : n[2] < 0.6 && z < 5.4 && floor(atan2(y - cy, x) * 6) % 2 ? 0.15 : null) });
    S.torus(0, cy, 9.7, 4.7, 0.45, "z", "icing", { part: "piping", tex: (x, y) => (floor(atan2(y - cy, x) * 7 + 30) % 2 ? -0.2 : null) }); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + PI / 4; S.ell(cos(a) * 4.7, cy + sin(a) * 4.7, 10, 0.55, 0.55, 0.45, "jamR", { part: "rose" + i, d: 2 }); }
    if (st === "plain") return;
    const f = num(st); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.3, x = cos(a) * 2.6, y = cy + sin(a) * 2.6; S.cyl(x, y, 0.3, 9.6, 12.4, i % 2 ? "paintBlue" : "wax", { part: "candle" + i, tex: (px, py, pz) => (floor(pz * 2) % 2 ? { m: "icing" } : null) }); if (st !== "out") K.flameBill(S, Object.assign({}, C, { frame: f }), x, y, 12.6, { low: true, ph: i }); }
  });
  def("fd_donuts", { label: "Doughnuts (sugared, on a plate)", w: 11, d: 11, h: 4, states: ["full", "few"], tags: ["doughnuts", "donuts", "sugared", "fried cakes", "baking", "food"], regionMap: BREG }, (S, st) => {
    const cy = -5.5; plate(S, cy, 5.2); [[-2, -1.2, 1.4], [2, -1, 1.4], [0, 2, 1.4], [0, 0, 2.8]].slice(0, st === "few" ? 1 : 4).forEach(([x, y, z], i) => S.torus(x, cy + y, z, 1.4, 0.9, "z", "crust", { part: "d" + i, d: 2, tex: (px, py, pz, n) => (n[2] > 0.3 && H(floor(px * 4), floor(py * 4)) > 0.6 ? { m: "sugarG" } : null) }));
  });
  def("fd_cinnamon_buns", { label: "Pan of cinnamon buns", w: 14, d: 10, h: 4, states: ["full", "few"], tags: ["cinnamon buns", "sticky buns", "rolls", "breakfast", "baking", "food"], regionMap: BREG }, (S, st) => {
    const cy = -5; pan(S, cy, 13.6, 9.6, 1.4);
    for (let i = 0; i < 6; i++) { if (st === "few" && i % 3 !== 1) continue; const x = -4.3 + (i % 3) * 4.3, y = cy - 2.2 + floor(i / 3) * 4.4; bun(S, x, y, 0.5, 2.1, 2.8, "loaf", "cb" + i, { tex: (px, py, pz, n) => { if (n[2] < 0.5) return -0.1; const r = hypot(px - x, py - y), a = atan2(py - y, px - x); return abs(((r - a * 0.35 + 30) % 1.1) - 0.55) < 0.22 ? { m: "cinnamon" } : H(floor(px * 3), floor(py * 3)) > 0.8 ? { m: "icing" } : null; } }); }
  });

  // ================================================================================================= SANDWICHES, BOWLS, JAMS, HONEY, EGGS
  const FILL = { ham: ["hamP", "lettuce"], cheese: ["cheddar", "lettuce"], egg: ["yolk", "eggW"], jam: ["jamR", "jamR"] };
  function sandwich(S, x, y, z, w, d, kind, part, o = {}) {
    const [f1, f2] = FILL[kind]; const sl = (z0, m, t) => S.box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z0, z0 + t, m, { part: part + m + z0, r: 0.3, tex: (px, py, pz, n) => (m === "bread" && n[2] < 0.6 && (abs(abs(px - x) - w / 2) < 0.35 || abs(abs(py - y) - d / 2) < 0.35) ? { m: "loaf" } : null), clip: o.tri ? [Fn([x - w, y - d, z0 - 1, x + w, y + d, z0 + 3], (px, py) => (py - y) + (px - x) * (d / w))] : null });
    sl(z, "bread", 0.8); sl(z + 0.8, f1, 0.5); if (f2 !== f1) sl(z + 1.3, f2, 0.3); sl(z + 1.6, "bread", 0.8);
  }
  def("fd_sandwich", { label: "Sandwich", w: 10, d: 10, h: 4, states: ["plate", "wrapped", "half eaten"], params: { kind: { def: "ham", of: ["ham", "cheese", "egg", "jam"] } }, tags: ["sandwich", "lunch", "dinner pail", "picnic", "bread", "food"], regionMap: Object.assign({ hamP: "contents3", lettuce: "leaf", cheddar: "contents3", yolk: "contents3", jamR: "contents3", eggW: "contents4" }, BREG) }, (S, st, C, P) => {
    const cy = -5;
    if (st === "wrapped") { S.box(-3.6, 3.6, cy - 2.6, cy + 2.6, 0, 2.8, "paperW", { part: "paper", r: 0.6, tex: (x, y, z, n) => (n[2] > 0.6 && abs(x - y * 0.3 + cy * 0.3) < 0.25 ? -0.3 : null) }); S.box(-3.8, 3.8, cy - 0.2, cy + 0.2, 0, 3, "strawB", { part: "string" }); S.box(-0.2, 0.2, cy - 2.8, cy + 2.8, 0, 3, "strawB", { part: "string2" }); return; }
    plate(S, cy, 4.8); sandwich(S, 0, cy, 1, 6, 5.4, P.kind, "sw", { tri: st === "half eaten" });
    if (st === "half eaten") O.crumbs(S, 2.4, cy + 1.6, 1.4, 4, "bread", 3, 0.4);
  });
  def("fd_sandwich_plate", { label: "Plate of sandwiches (triangles)", w: 13, d: 13, h: 5, params: { kind: { def: "ham", of: ["ham", "cheese", "egg", "jam"] } }, tags: ["sandwiches", "triangles", "tea", "picnic", "party", "food"], regionMap: Object.assign({ hamP: "contents3", lettuce: "leaf", cheddar: "contents3", yolk: "contents3", jamR: "contents3", eggW: "contents4" }, BREG) }, (S, st, C, P) => {
    const cy = -6.5; plate(S, cy, 6.2);
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; O.turned(S, "z", [cos(a) * 1.8, cy + sin(a) * 1.8, 0], a + PI * 0.75, () => sandwich(S, cos(a) * 1.8, cy + sin(a) * 1.8, 1 + (i % 2) * 0.2, 4.6, 4.6, P.kind, "t" + i, { tri: true })); }
  });
  const SOUP = { stew: "stewB", tomato: "soupR", pea: "soupG", porridge: "porridge" };
  const STEAMY = ["steaming", "steaming1", "steaming2", "cold", "empty"];
  def("fd_stew_bowl", { label: "Bowl of stew or soup (with a spoon)", w: 9, d: 9, h: 5, states: STEAMY, anim: { steaming: { frames: ["steaming", "steaming1", "steaming2"], fps: 4 } }, params: { kind: { def: "stew", of: ["stew", "tomato", "pea", "porridge"] } }, tags: ["stew", "soup", "bowl", "supper", "porridge", "spoon", "food"],
    regionMap: Object.assign({ stewB: "contents", soupR: "contents", soupG: "contents", porridge: "contents", carrotO: "contents2", potato: "contents3", stoneW: "ceramic", pewterK: "metal" }, BREG), palettes: { "blue spatter bowl": { ceramic: "#8aa6d0" }, "yellowware bowl": { ceramic: "#ecc674" } } }, (S, st, C, P) => {
    const cy = -4.5; K.vessel(S, 0, cy, 4, 0, 3.4, "stoneW", { t: 0.5, part: "bowl", prof: (t) => 0.6 + 0.4 * sin(t * PI / 2), gloss: true, tex: (x, y, z, n) => (n[2] < 0.5 && abs(z - 2.6) < 0.3 ? -0.25 : null) });
    if (st !== "empty") { S.cyl(0, cy, 3.4, 2.2, 2.8, SOUP[P.kind], { part: "soup", tex: (x, y) => (P.kind === "stew" && H(floor(x * 1.4), floor(y * 1.4)) > 0.75 ? { m: H(floor(x * 3), 2) > 0.5 ? "carrotO" : "potato" } : P.kind === "porridge" && hypot(x - 0.6, y - cy) < 0.8 ? { m: "honey" } : null) }); }
    S.rod([1, cy - 0.6, 2.6], [5.2, cy - 2.4, 4.4], 0.3, "pewterK", { part: "spoon" });
    if (st.startsWith("steaming")) K.steam(S, -0.6, cy, 3.4, num(st));
  });
  def("fd_jam_jars", { label: "Jam jars (a row, gingham caps)", w: 14, d: 5, h: 6, tags: ["jam", "preserves", "jars", "strawberry", "blackberry", "pantry", "food"], regionMap: Object.assign({ jamR: "contents", berry: "contents2", peach: "contents3", glass: "glass", redP: "fabric", paperW: "paper" }, BREG) }, (S) => {
    const cy = -2.5; [["jamR", -4.4], ["berry", 0], ["peach", 4.4]].forEach(([m, x], i) => {
      S.cyl(x, cy, 1.8, 0, 4.4, m, { part: "jar" + i, tex: (px, py, pz, n) => (n[2] < 0.6 && abs(pz - 2.2) < 0.9 && py > cy ? { m: "paperW" } : n[2] < 0.6 && px < x - 0.8 ? 0.3 : null) });
      S.add(Fn([x - 2.6, cy - 2.6, 4.2, x + 2.6, cy + 2.6, 5.6], (px, py, pz) => max(hypot(px - x, py - cy) - 2.3 + (pz - 4.4) * 0.5, max(4.3 - pz, pz - 5.4))), "redP", { part: "cap" + i, tex: (px, py) => ((floor((px + 30) / 0.8) + floor((py + 30) / 0.8)) % 2 ? { m: "paperW" } : null) });
    });
  });
  const DRIP = ["still", "drip1", "drip2"];
  def("fd_honeycomb", { label: "Honeycomb (on a plate)", w: 10, d: 10, h: 4, states: DRIP, anim: { drip1: { frames: ["drip1", "drip2"], fps: 2 } }, tags: ["honeycomb", "honey", "bees", "comb", "sweet", "food"], regionMap: Object.assign({ combW: "contents", honeyC: "contents2" }, BREG) }, (S, st) => {
    const cy = -5; plate(S, cy, 4.8);
    S.box(-3.4, 3.4, cy - 2.4, cy + 2.4, 1, 3.6, "combW", { part: "comb", r: 0.4, tex: (x, y, z, n) => { const u = x * 1.2, v = (n[2] > 0.5 ? y : z) * 1.4, row = floor(v), off = row % 2 ? 0.5 : 0; return hypot(((u + off + 30) % 1) - 0.5, ((v + 30) % 1) - 0.5) < 0.32 ? { m: "honeyC", a: -0.1 } : null; } });
    S.ell(2.6, cy + 2, 1, 1.8, 1.2, 0.3, "honeyC", { part: "pool" });
    if (st !== "still") S.bill(3, cy + 2.4, 1.4, 1, 2.4, (u, v) => (u === 0 && v < (st === "drip1" ? 1 : 2) ? "#f8c040" : null), { glow: false, bias: 4 });
  });
  def("fd_eggs", { label: "Eggs", w: 9, d: 7, h: 3, states: ["whole", "cracked", "fried"], tags: ["eggs", "hens", "breakfast", "fried egg", "food"], regionMap: Object.assign({ eggW: "contents", eggB: "contents2", yolk: "contents3" }, BREG), palettes: { "white eggs": { contents2: "#fffaf2" } } }, (S, st) => {
    const cy = -3.5;
    if (st === "fried") { plate(S, cy, 4.2); for (const [x, y] of [[-1.4, 0.4], [1.6, -0.4]]) { S.add(Fn([x - 2.4, cy + y - 2.4, 0.9, x + 2.4, cy + y + 2.4, 1.6], (px, py, pz) => max(hypot(px - x, py - cy - y) - 1.9 - 0.3 * sin(atan2(py - cy - y, px - x) * 5), max(0.9 - pz, pz - 1.3))), "eggW", { part: "white" + x }); S.ell(x + 0.2, cy + y, 1.5, 0.8, 0.8, 0.4, "yolk", { part: "yolk" + x }); } return; }
    [[-2, 0, "eggB"], [0.4, -0.8, "eggW"], [2.2, 0.6, "eggB"]].forEach(([x, y, m], i) => { S.add(S.turned(K.shapes.Ell(x, cy + y, 1.1, 1.5, 1.1, 1.1), "z", [x, cy + y, 1.1], i * 0.7), m, { part: "egg" + i, tex: (px, py, pz, n) => (st === "cracked" && i === 1 && n[2] > 0.3 && abs(px - x + (py - cy - y) * 0.6) < 0.18 ? { c: "#5a4a3e" } : null) }); });
    if (st === "cracked") { S.ell(0.6, cy + 2.4, 0.2, 1.4, 1, 0.2, "eggW", { part: "spill" }); S.ell(0.8, cy + 2.4, 0.4, 0.6, 0.6, 0.3, "yolk", { part: "yolkSpill" }); }
  });

  if (root.document) O.register(L, "3d");
  V.LibBaked = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
