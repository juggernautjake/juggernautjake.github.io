// FRUIT (2026-10-06, the owner: "… fruit …"): on the objects kit (art3d/lib-objkit3d.js; 8 rotations, free scale, recolour by
// region with presets, states, both styles). Singles that are eaten and go off: an APPLE (red / green / yellow presets),
// a PEAR, a PEACH, a PLUM, an ORANGE (a Christmas orange), a LEMON — fresh / bitten / a core (or a pit) / rotten (soft brown
// patches, mould); a bunch of GRAPES (full / picked / rotten), CHERRIES, STRAWBERRIES in a heap, a WATERMELON (whole / cut /
// a slice); a heap of apples on the floor (fresh / windfalls going off); a turned wooden FRUIT BOWL (apples / pears /
// mixed / going off / empty) and a split-oak FRUIT BASKET (full / half / rotten / empty).
// Scale: an apple 3 px across (Pip's fist), a watermelon 14. Period: the orchard and the general store.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-fruit3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2, sqrt } = Math, L = "fruit", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Food/Fruit" }, meta), build);
  const Fn = K.shapes.Fn, Box = K.shapes.Box;
  const EAT = ["fresh", "bitten", "core", "rotten"];
  const FREG = { appleR: "contents", appleG: "contents", appleY: "contents", pearY: "contents", peachF: "contents", plumP: "contents", orangeF: "contents", lemonY: "contents", stemG: "detail", vine: "leaf", rotB: "contents2", mould: "contents3", cheeseW: "contents4" };
  // a round fruit at (0, cy) of radius r on the table: fresh, bitten (a bite out of its front-right, the flesh showing), a core
  // (the middle left, its top and bottom), rotten (slumped, brown patches and mould)
  function single(S, st, cy, r, mat, o = {}) {
    const flesh = o.flesh || "cheeseW", z = r * 0.92;
    if (st === "core") {
      S.add(Fn([-r, cy - r, 0, r, cy + r, 2 * r + 1], (x, y, zz) => { const t = (zz - 0.2) / (2 * r - 0.4), w = r * (0.3 + 0.75 * abs(t - 0.5) ** 1.4 * 2); return max(hypot(x, y - cy) - w, max(0.2 - zz, zz - 2 * r + 0.2)); }), flesh, { part: "core", tex: (x, y, zz) => (zz < 0.9 || zz > 2 * r - 0.9 ? { m: mat } : H(floor(x * 3), floor(zz * 3)) > 0.85 ? { m: "brown" } : -0.05) });
      S.rod([0, cy, 2 * r], [0.4, cy, 2 * r + 1.2], 0.25, "stemG", { part: "stem" }); return;
    }
    const bite = st === "bitten" ? K.shapes.Ell(r * 0.85, cy + r * 0.5, z + r * 0.2, r * 0.6, r * 0.6, r * 0.55) : null;
    O.fruit(S, 0, cy, z, r * (o.sx || 1), r * (o.sy || 1), r * (o.sz || 0.92), mat, { rot: st === "rotten" ? 0.75 : 0, dent: o.dent !== false, leaf: o.leaf, stemH: o.stemH, stem: o.stem, speck: o.speck, blush: o.blush, part: "fruit" });
    if (bite) { const p = S.prims[S.prims.length - (o.stem === false ? 1 : 2) - (o.leaf ? 1 : 0)]; p.o = Object.assign({}, p.o, { cut: [bite], tex: ((t0) => (x, y, zz, n, C) => (hypot(x - r * 0.85, y - cy - r * 0.5, zz - z - r * 0.2) < r * 0.66 ? { m: flesh } : t0 ? t0(x, y, zz, n, C) : null))(p.o.tex) }); const g0 = p.g; p.g = (x, y, zz, k) => max(g0(x, y, zz, k), -bite.g(x, y, zz, k)); }
  }
  const singles = [
    ["fd_apple", "Apple", "appleR", 1.9, { leaf: true, speck: "appleY" }, { "green apple": { contents: "#a8d050" }, "yellow apple": { contents: "#f2d454" }, "russet": { contents: "#b07838" } }, ["apple", "orchard", "snack"]],
    ["fd_pear", "Pear", "pearY", 1.8, { sz: 1.25, dent: false, stemH: 1.4, blush: "peachF" }, { "green pear": { contents: "#a8c870" }, "red pear": { contents: "#c45c4a" } }, ["pear", "orchard", "snack"]],
    ["fd_peach", "Peach", "peachF", 1.8, { leaf: true, blush: "appleR" }, { "white peach": { contents: "#f8dcc8" } }, ["peach", "orchard", "summer"]],
    ["fd_plum", "Plum", "plumP", 1.5, { sy: 0.9, dent: false }, { "greengage": { contents: "#a8c870" }, "yellow plum": { contents: "#f2d454" } }, ["plum", "orchard", "summer"]],
    ["fd_orange", "Orange (a Christmas orange)", "orangeF", 1.9, { dent: false, stem: false, speck: "appleY" }, { "tangerine": { contents: "#f88a30" } }, ["orange", "Christmas", "stocking", "store"]],
    ["fd_lemon", "Lemon", "lemonY", 1.6, { sx: 1.3, dent: false, stem: false }, { "lime": { contents: "#86c056" } }, ["lemon", "store", "lemonade"]],
  ];
  for (const [name, label, mat, r, o, pal, tags] of singles)
    def(name, { label, w: 6, d: 6, h: 4, states: EAT, interact: { label: "Eat it" }, tags: tags.concat(["fruit", "food"]), regionMap: FREG, palettes: pal }, (S, st) => single(S, st, -3, r, mat, Object.assign({ flesh: name === "fd_orange" ? "orangeF" : name === "fd_lemon" ? "lemonY" : name === "fd_plum" ? "appleY" : "cheeseW" }, o)));
  def("fd_grapes", { label: "Bunch of grapes", w: 8, d: 6, h: 4, states: ["full", "picked", "rotten"], tags: ["grapes", "bunch", "vine", "arbor", "fruit", "food"], regionMap: Object.assign({ grapeP: "contents" }, FREG), palettes: { "green grapes": { contents: "#b8d870" }, "red grapes": { contents: "#b04a5a" } } }, (S, st) => {
    const cy = -3, n = st === "picked" ? 7 : 14;
    for (let i = 0; i < n; i++) { const row = floor(sqrt(i * 1.6)), a = i * 2.4; const x = -3 + row * 1.1, y = cy + sin(a) * (2.2 - row * 0.3), z = 1 + abs(cos(a)) * (1.6 - row * 0.25); S.ell(x, y, z, 0.85, 0.85, 0.8, st === "rotten" && i % 3 === 0 ? "rotB" : "grapeP", { part: "g" + i, d: 2, tex: (px, py, pz, nn) => (nn[2] > 0.6 && nn[0] < 0 ? 0.15 : null) }); }
    S.rod([-4, cy, 2.2], [-5.4, cy - 0.6, 2.8], 0.3, "stemG", { part: "stem" }); S.ell(-4.4, cy + 1.2, 3, 1.6, 1.2, 0.3, "vine", { part: "leaf" });
  });
  def("fd_cherries", { label: "Cherries", w: 6, d: 6, h: 4, states: ["pair", "heap"], tags: ["cherries", "orchard", "summer", "pie", "fruit", "food"], regionMap: Object.assign({ cherry: "contents" }, FREG), palettes: { "yellow cherries": { contents: "#f6d070" } } }, (S, st) => {
    if (!V.FurnHome.PAL3.cherry) V.FurnHome.PAL3.cherry = ["#ff7a7a", "#d02838", "#9a1828", "#600e1a"];
    const cy = -3, pts = st === "pair" ? [[-1, 0, 0], [1, 0.4, 0]] : [[-1.6, 0, 0], [0.4, -0.8, 0], [1.8, 0.6, 0], [-0.4, 1.4, 0], [0, 0.2, 1.3]];
    pts.forEach(([x, y, z], i) => { S.ell(x, cy + y, z + 1, 0.95, 0.95, 0.9, "cherry", { part: "c" + i, d: 2 }); S.rod([x, cy + y, z + 1.8], [0, cy - 0.4, 4 + (i % 2) * 0.4], 0.15, "stemG", { part: "s" + i }); });
  });
  def("fd_strawberries", { label: "Heap of strawberries", w: 8, d: 6, h: 3, states: ["fresh", "rotten"], tags: ["strawberries", "berries", "summer", "garden", "fruit", "food"], regionMap: Object.assign({ tomato: "contents", greens: "leaf" }, FREG) }, (S, st) => {
    const cy = -3; for (let i = 0; i < 8; i++) { const a = i * 2.1, d = i < 6 ? 2 : 0.4, x = cos(a) * d, y = cy + sin(a) * d * 0.8, z = i < 6 ? 0.9 : 2.1; S.add(Fn([x - 1.2, y - 1.2, z - 1, x + 1.2, y + 1.2, z + 1.2], (px, py, pz) => hypot((px - x), (py - y)) - 0.95 * min(1, (pz - z + 1.1) * 0.7)), st === "rotten" && i % 2 ? "rotB" : "tomato", { part: "s" + i, d: 2, tex: (px, py, pz) => (H(floor(px * 4), floor(pz * 4 + py)) > 0.8 ? { m: "appleY" } : null), clip: [K.shapes.Ell(x, y, z, 1.1, 1.1, 1.2)] }); S.ell(x, y, z + 1, 0.8, 0.8, 0.25, "greens", { part: "cap" + i }); }
  });
  def("fd_watermelon", { label: "Watermelon", mount: "floor", w: 16, d: 12, h: 9, states: ["whole", "cut", "slice"], tags: ["watermelon", "melon", "summer", "picnic", "fruit", "food"], regionMap: Object.assign({ melonG: "contents", melonR: "contents2", squashG: "detail" }, FREG) }, (S, st) => {
    const cy = -6, stripe = (x, y, z) => (floor(atan2(z - 4.4, y - cy) * 2.6 + sin(x * 0.6) * 0.4 + 10) % 2 ? { m: "melonG", a: -0.28 } : null);
    if (st === "slice") { S.add(Fn([-5, cy - 2, 0, 5, cy + 2, 5], (x, y, z) => max(max(hypot(x, z) - 4.6, -z), abs(y - cy) - 1)), "melonR", { part: "slice", tex: (x, y, z) => (hypot(x, z) > 3.9 ? { m: "melonG" } : hypot(x, z) > 3.4 ? { m: "cheeseW" } : H(floor(x * 2), floor(z * 2)) > 0.86 ? { c: "#2a2026" } : null) }); return; }
    S.add(Fn([-8, cy - 6, 0, 8, cy + 6, 9], (x, y, z) => { const d = sqrt((x / 7.4) ** 2 + ((y - cy) / 5.4) ** 2 + ((z - 4.4) / 4.4) ** 2) - 1; return st === "cut" ? max(d, y - cy) : d; }), "melonG", { part: "melon", tex: (x, y, z, n) => { if (st === "cut" && n[1] > 0.6) { const e = sqrt((x / 7.4) ** 2 + ((z - 4.4) / 4.4) ** 2); return e > 0.88 ? { m: e > 0.95 ? "melonG" : "cheeseW" } : H(floor(x * 2), floor(z * 2)) > 0.88 ? { c: "#2a2026" } : { m: "melonR" }; } return stripe(x, y, z); } });
  });
  def("fd_apple_heap", { label: "Heap of apples (windfalls)", mount: "floor", w: 16, d: 12, h: 6, states: ["fresh", "going off"], tags: ["apples", "heap", "windfalls", "orchard", "cider", "fruit", "food"], regionMap: FREG, palettes: { "green apples": { contents: "#a8d050" } } }, (S, st) => {
    const cy = -6; for (let i = 0; i < 12; i++) { const ring = i < 7 ? 0 : i < 11 ? 1 : 2, a = i * 2.3, d = [5, 2.6, 0][ring], x = cos(a) * d * 1.2, y = cy + sin(a) * d * 0.8, z = 1.6 + ring * 1.8; O.fruit(S, x, y, z, 1.8, 1.8, 1.6, i % 4 === 1 ? "appleY" : "appleR", { part: "a" + i, rot: st !== "fresh" && i % 3 === 0 ? 0.7 : 0, stemLean: (i % 3) - 1 }); }
  });
  // the wooden bowl (turned maple) and the split-oak basket
  const MIX = { apples: ["appleR", "appleR", "appleY", "appleR", "appleG"], pears: ["pearY", "pearY", "pearY", "pearY", "pearY"], mixed: ["appleR", "pearY", "orangeF", "plumP", "appleG"] };
  function heap(S, cy, z0, R, list, rot, part) { list.forEach((m, i) => { const a = i * TAU / max(1, list.length - 1), d = i === list.length - 1 ? 0 : R; O.fruit(S, cos(a) * d, cy + sin(a) * d * 0.8, z0 + (i === list.length - 1 ? 1.4 : 0), 1.8, 1.8, m === "pearY" ? 2.2 : 1.7, m, { part: part + i, rot: rot && i % 2 === 0 ? 0.7 : 0, dent: m !== "pearY" && m !== "orangeF" }); }); }
  def("fd_fruit_bowl_wood", { label: "Fruit bowl (turned wood)", w: 13, d: 13, h: 7, states: ["apples", "pears", "mixed", "going off", "empty"], tags: ["fruit bowl", "wooden bowl", "apples", "pears", "table", "fruit", "food"], regionMap: Object.assign({ woodB: "wood" }, FREG), palettes: { "maple": { wood: "#e4c08a" }, "walnut": { wood: "#7c5236" } } }, (S, st) => {
    const cy = -6.5; K.vessel(S, 0, cy, 6, 0, 3.6, "woodB", { t: 0.8, part: "bowl", prof: (t) => 0.62 + 0.38 * sin(t * PI / 2), grain: "x" }); S.cyl(0, cy, 2.6, 0, 0.6, "woodB", { part: "foot" });
    if (st !== "empty") heap(S, cy, 3.2, 3, MIX[st === "going off" ? "apples" : st], st === "going off", "f");
  });
  def("fd_fruit_basket", { label: "Fruit basket (split oak)", w: 14, d: 11, h: 12, states: ["full", "half", "rotten", "empty"], tags: ["fruit basket", "basket", "apples", "picking", "orchard", "fruit", "food"], regionMap: Object.assign({ wickerD: "wood" }, FREG) }, (S, st) => {
    const cy = -5.5; K.vessel(S, 0, cy, 6.4, 0, 6, "wickerD", { ry: 5, t: 0.6, part: "basket", prof: (t) => 0.82 + 0.18 * t, tex: (x, y, z) => ((floor(z * 1.4) + floor(atan2(y - cy, x) * 5)) % 2 ? 0.12 : -0.12) });
    S.torus(0, cy, 6, 6.6, 0.8, "y", "wickerD", { R2: 6.4, part: "handle", clip: [Box(-8, 8, cy - 2, cy + 2, 6, 14)] });
    if (st === "empty") return;
    heap(S, cy, st === "half" ? 3.4 : 5.4, 3.2, MIX.apples, st === "rotten", "a"); if (st === "full") heap(S, cy, 6.6, 1.6, ["appleR", "appleY", "appleR"], false, "b");
  });

  if (root.document) O.register(L, "3d");
  V.LibFruit = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
