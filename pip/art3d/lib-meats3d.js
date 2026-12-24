// MEATS AND PIES (2026-10-06, the owner: "… meats and pies …"): on the objects kit (art3d/lib-objkit3d.js; 8 rotations,
// free scale, recolour by region with presets, states, both styles).
// MEATS: a cured HAM hung from a hook (whole / cut into), SAUSAGE LINKS (hung in a loop / lying on a board), a BACON slab on
// its board (whole / sliced), a beef ROAST on a platter (whole / carved), a FISH (a trout: fresh / fried / just the bones),
// a CHICKEN ON A SPIT over its forked stands (raw / roasting ×3, dripping / done), JERKY strips on a cloth.
// PIES (in a tin pie plate): berry (lattice), apple (slits), pumpkin (open custard), meat (crimped, a steam vent) — whole /
// cut (a slice out) / half / crumbs (the empty plate, crumbs and a fork); a SLICE on a plate (params.kind).
// Scale: a pie 12 across, a ham 12 long, a trout 10. Period: smokehouse, spit and the farmhouse oven.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-meats3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2, sqrt } = Math, L = "meats", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Food/Meats and pies" }, meta), build);
  const Fn = K.shapes.Fn, Box = K.shapes.Box;
  const num = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };
  const MREG = { hamP: "contents", hamS: "contents2", fat: "contents3", sausage: "contents", bacon: "contents", roastB: "contents", fishS: "contents", fishB: "contents2", chickS: "contents", jerky: "contents", woodB: "wood", ironC: "metal", chinaB: "ceramic", strawB: "detail", linen: "linen", redP: "linen2" };

  // ================================================================================================= MEATS
  def("fd_ham_hanging", { label: "Cured ham (hung from a hook)", mount: "overhead", z: 30, w: 10, d: 10, h: 18, states: ["whole", "cut"], interact: { label: "Cut a slice" }, tags: ["ham", "cured", "smokehouse", "hanging", "pantry", "cellar", "meat", "food"], regionMap: MREG, palettes: { "smoked dark": { contents2: "#6e3a1e" } } }, (S, st) => {
    const cy = -5;
    S.add(Fn([-5, cy - 5, 0, 5, cy + 5, 13], (x, y, z) => { const t = z / 12, r = 4.6 * sin(min(1, t * 1.25) * PI * 0.85) + 0.4, d = hypot(x / (r * 0.95), (y - cy) / (r * 0.8)) - 1; return max(d * r * 0.8, max(-z, z - 12)) + (st === "cut" && y > cy + 1.4 && z < 8 && z > 2 ? 9 : 0); }), "hamS", { part: "ham", tex: (x, y, z, n) => (st === "cut" && n[1] > 0.6 && z < 8.4 && z > 1.6 ? (hypot(x, z - 4.6) < 0.7 ? { m: "fat" } : hypot(x, z - 4.6) > 3.4 ? { m: "fat" } : { m: "hamP" }) : H(floor(x * 2), floor(z * 2)) > 0.82 ? -0.15 : null) });
    S.rod([0, cy, 12], [0, cy, 15], 0.6, "fat", { part: "shank" }); S.rod([0, cy, 15], [0, cy, 18], 0.2, "strawB", { part: "string" }); S.torus(0, cy, 18.6, 0.8, 0.25, "y", "ironC", { part: "hook" });
  });
  def("fd_sausage_links", { label: "Sausage links", w: 14, d: 8, h: 3, states: ["lying", "hung"], tags: ["sausage", "links", "smokehouse", "breakfast", "meat", "food"], regionMap: MREG, palettes: { "blood sausage": { contents: "#5a2430" } } }, (S, st) => {
    const cy = -4;
    if (st === "hung") { for (let i = 0; i < 6; i++) { const a = PI * (i / 5), x = -cos(a) * 5.4, z = 14 - sin(a) * 6; S.ell(x, cy, z, 1.2, 0.9, 1.6, "sausage", { part: "s" + i, d: 2, tex: (px, py, pz, n) => (n[0] < -0.3 && n[2] > 0 ? 0.15 : null) }); } S.rod([-5.4, cy, 15.6], [5.4, cy, 15.6], 0.25, "woodB", { part: "rod" }); return; }
    for (let i = 0; i < 5; i++) { const x = -5.6 + i * 2.8, y = cy + sin(i * 1.4) * 1.4; S.cylX(y, 1, 1, x - 1.3, x + 1.3, "sausage", { part: "s" + i, prof: (t) => 0.55 + 0.45 * sin(t * PI) ** 0.5, d: 2 }); }
  });
  def("fd_bacon_slab", { label: "Bacon slab (on its board)", w: 14, d: 10, h: 4, states: ["whole", "sliced"], interact: { label: "Cut some bacon" }, tags: ["bacon", "slab", "smokehouse", "breakfast", "meat", "food"], regionMap: MREG }, (S, st) => {
    const cy = -5; S.box(-7, 7, cy - 5, cy + 5, 0, 1, "woodB", { part: "board", grain: "x", r: 0.4 });
    const stripes = (x, y, z, n) => (n[2] > 0.6 ? { m: "hamS" } : floor(z * 1.6) % 2 ? { m: "fat" } : { m: "bacon" });
    S.box(-5.6, st === "sliced" ? 1 : 5.6, cy - 3.4, cy + 3.4, 1, 3.6, "bacon", { part: "slab", r: 0.4, tex: stripes });
    if (st === "sliced") for (let i = 0; i < 4; i++) S.add(S.turned(Box(2 + i * 1.2, 2.6 + i * 1.2, cy - 3.4, cy + 3.4, 1, 3.6), "y", [2 + i * 1.2, cy, 1], 0.5 + i * 0.12), "bacon", { part: "rasher" + i, tex: (x, y, z, n) => (floor((z + x * 0.5) * 1.6) % 2 ? { m: "fat" } : null) });
  });
  def("fd_roast", { label: "Beef roast (on a platter)", w: 18, d: 12, h: 7, states: ["whole", "carved"], interact: { label: "Carve the roast" }, tags: ["roast", "beef", "Sunday dinner", "platter", "meat", "food"], regionMap: MREG, palettes: { "pork roast": { contents: "#c88a5a" } } }, (S, st) => {
    const cy = -6; K.vessel(S, 0, cy, 8.6, 0, 1.4, "chinaB", { ry: 5.8, t: 0.6, part: "platter", gloss: true });
    S.add(Fn([-6, cy - 4, 1, 6, cy + 4, 7], (x, y, z) => { const d = sqrt((x / 5.4) ** 2 + ((y - cy) / 3.6) ** 2 + ((z - 1.4) / 4.6) ** 2) - 1; return max(st === "carved" ? max(d, x - 2.4) : d, 1.2 - z); }), "roastB", { part: "roast", tex: (x, y, z, n) => (st === "carved" && n[0] > 0.6 ? (hypot((y - cy) / 3.6, (z - 1.4) / 4.6) > 0.82 ? { m: "roastB" } : { m: "hamP", a: -0.1 }) : H(floor(x * 1.5), floor(z * 2)) > 0.7 ? -0.2 : null) });
    if (st === "carved") for (let i = 0; i < 3; i++) S.add(S.turned(Box(4 + i * 1.4, 4.8 + i * 1.4, cy - 3, cy + 3, 1.4, 5), "y", [4 + i * 1.4, cy, 1.4], 1 + i * 0.12), "hamP", { part: "slice" + i, tex: (x, y, z, n) => (abs(n[1]) > 0.6 ? null : { m: "roastB", a: 0.1 }) });
    for (const s of [-1, 1]) O.fruit(S, s * 6.8, cy + 3, 2, 1.2, 1.2, 1, "potato", { stem: false, part: "pot" + s });
  });
  def("fd_fish", { label: "Fish (a trout)", w: 12, d: 6, h: 3, states: ["fresh", "fried", "bones"], tags: ["fish", "trout", "creek", "supper", "fried", "food"], regionMap: MREG, palettes: { "catfish": { contents: "#8a8270" }, "perch": { contents: "#c8b860" } } }, (S, st) => {
    const cy = -3, body = (x, y, z) => { const t = (x + 5) / 9, w = 1.6 * sin(min(1, max(0, t)) * PI) ** 0.7, hh = 1.4 * sin(min(1, max(0, t)) * PI) ** 0.7; return max(hypot((y - cy) / max(0.05, w * 0.8), (z - 1.2) / max(0.05, hh)) - 1, max(-5 - x, x - 4)); };
    if (st === "bones") { S.rod([-4.6, cy, 0.4], [4, cy, 0.4], 0.25, "fat", { part: "spine" }); for (let i = 0; i < 7; i++) { const x = -3.6 + i * 1.1; S.rod([x, cy - 1.2, 0.3], [x + 0.4, cy + 1.2, 0.3], 0.12, "fat", { part: "rib" + i }); } S.ell(4.4, cy, 0.8, 1.2, 1, 0.8, "fishB", { part: "head" }); S.add(Fn([-7, cy - 2, 0, -4.4, cy + 2, 1], (x, y, z) => max(abs(y - cy) - (-(x + 4.4)) * 0.8, max(-7 - x, max(-z, z - 0.5)))), "fishB", { part: "tail" }); return; }
    S.add(Fn([-5, cy - 2, 0, 4, cy + 2, 3], body), st === "fried" ? "chickS" : "fishS", { part: "fish", tex: (x, y, z, n) => (st === "fried" ? (H(floor(x * 2), floor(y * 3)) > 0.7 ? -0.2 : null) : n[2] > 0.5 ? { m: "fishB" } : abs(z - 1.4) < 0.25 ? { m: "appleR", a: -0.1 } : H(floor(x * 3), floor(z * 3)) > 0.86 ? { c: "#3a3440" } : null) });
    S.add(Fn([-7.4, cy - 2, 0, -4.6, cy + 2, 2.4], (x, y, z) => max(abs(z - 1.2) - (-(x + 4.6)) * 0.7 - 0.2, max(abs(y - cy) - 0.25, -7.2 - x))), st === "fried" ? "chickS" : "fishB", { part: "tail" });
    if (st === "fresh") S.ell(3.2, cy + 0.9, 1.6, 0.35, 0.3, 0.35, "waxB", { part: "eye", d: 3 });
  });
  const SPIT = ["raw", "roasting", "roasting1", "roasting2", "done"];
  def("fd_chicken_spit", { label: "Chicken on a spit", mount: "floor", w: 18, d: 8, h: 14, states: SPIT, anim: { roasting: { frames: ["roasting", "roasting1", "roasting2"], fps: 3 } }, tags: ["chicken", "spit", "roast", "hearth", "campfire", "meat", "food"], regionMap: MREG }, (S, st) => {
    const cy = -4, f = num(st), done = st === "done", raw = st === "raw";
    for (const s of [-1, 1]) { S.rod([s * 8, cy, 0], [s * 8, cy, 9], 0.45, "ironC", { part: "post" + s }); S.rod([s * 8, cy, 9], [s * 7.2, cy, 10.6], 0.35, "ironC", { part: "forkA" + s }); S.rod([s * 8, cy, 9], [s * 8.8, cy, 10.6], 0.35, "ironC", { part: "forkB" + s }); }
    S.cylX(cy, 9.6, 0.3, -9, 9.6, "ironC", { part: "spit" }); S.rod([9.6, cy, 9.6], [9.6, cy, 7.6], 0.3, "ironC", { part: "crank" });
    O.turned(S, "x", [0, cy, 9.6], f * 0.9, () => {
      S.ell(0, cy, 9.6, 3.6, 2.8, 2.6, raw ? "fat" : "chickS", { part: "chicken", tex: (x, y, z, n) => (!raw && n[2] > 0.4 ? (done ? -0.18 : 0.08) : null) });
      for (const s of [-1, 1]) S.ell(2.6, cy + s * 1.8, 8.8, 1.8, 1, 1.1, raw ? "fat" : "chickS", { part: "leg" + s }); S.ell(-3, cy, 10.4, 1, 1.2, 1, raw ? "fat" : "chickS", { part: "neck" });
    });
    if (!raw && !done) S.bill(0, cy, 4 + (f % 2), 1, 2, (u, v) => (u === 0 ? (v ? "#f4c070" : "#ffe0a0") : null), { glow: false, bias: 6 });
  });
  def("fd_jerky", { label: "Jerky strips (on a cloth)", w: 12, d: 8, h: 1, tags: ["jerky", "dried meat", "trail", "snack", "meat", "food"], regionMap: MREG }, (S) => {
    const cy = -4; S.box(-6, 6, cy - 4, cy + 4, 0, 0.3, "linen", { part: "cloth", flat: true, tex: (x, y) => ((floor(x / 1.6) + floor(y / 1.6)) % 2 ? null : { m: "redP" }) });
    for (let i = 0; i < 5; i++) { const yy = cy - 2.6 + i * 1.3; S.add(S.turned(Box(-4.4, 4.4, yy - 0.5, yy + 0.5, 0.3, 0.8), "z", [0, yy, 0], -0.2 + i * 0.1), "jerky", { part: "j" + i, tex: (x) => (floor(x * 1.5 + i) % 3 === 0 ? -0.2 : null) }); }
  });

  // ================================================================================================= PIES
  const PIES = {
    berry: { fill: "berryF", top: (x, y) => ((abs(((x + 30) % 2.2) - 1.1) < 0.45 || abs(((y + 30) % 2.2) - 1.1) < 0.45) ? "crust" : "fill") },
    apple: { fill: "appleF", top: (x, y, cy) => (abs(y - cy) < 0.3 && abs(x) < 2.2) || (abs(x - 1.4 * (y - cy) * 0) < 0.3 && abs(y - cy) < 2.2 && abs(x) < 0.4) || (abs(abs(x) - 1.8) < 0.25 && abs(y - cy) < 1.6) ? "fill" : "crust" },
    pumpkin: { fill: "pumpF", top: () => "fill" },
    meat: { fill: "meatF", top: (x, y, cy) => (hypot(x, y - cy) < 0.7 ? "vent" : "crust") },
  };
  const PREG = { pieC: "contents", berryF: "contents2", appleF: "contents2", pumpF: "contents2", meatF: "contents2", tinW: "metal", chinaB: "ceramic", pewterK: "metal2" };
  function pie(S, cy, k, cut, o = {}) {
    const P0 = PIES[k], R = o.r || 5.8, h = 2.4, dome = k === "meat" ? 1 : k === "pumpkin" ? -0.3 : 0.5;
    K.vessel(S, 0, cy, R + 0.6, 0, 1.6, "tinW", { t: 0.4, part: "plate", prof: (t) => 0.82 + 0.18 * t });
    const cutOut = (x, y) => { if (!cut) return false; const a = atan2(y - cy, x), a0 = (o.at ?? PI / 2) - cut / 2; return ((((a - a0) % TAU) + TAU) % TAU) < cut; };
    S.add(Fn([-R - 1, cy - R - 1, 0.4, R + 1, cy + R + 1, h + 2], (x, y, z) => { const rr = hypot(x, y - cy), top = h + dome * (1 - (rr / R) ** 2); let d = max(rr - R, max(0.6 - z, z - top)); if (cutOut(x, y)) { const a = atan2(y - cy, x), a0 = (o.at ?? PI / 2) - cut / 2, a1 = a0 + cut; d = max(d, min(abs((y - cy) * cos(a0) - x * sin(a0)), abs((y - cy) * cos(a1) - x * sin(a1)))); } return d; }), "pieC", { part: "pie",
      tex: (x, y, z, n) => { const rr = hypot(x, y - cy); if (rr > R - 0.9) return floor(atan2(y - cy, x) * 9) % 2 ? 0.14 : -0.1; if (n[2] > 0.5) { const t = P0.top(x, y, cy); return t === "fill" ? { m: P0.fill } : t === "vent" ? { c: "#5a3018" } : null; } return z > 1 && z < h - 0.3 ? { m: P0.fill } : null; } });
  }
  const PST = ["whole", "cut", "half", "crumbs"];
  for (const [k, label, tags] of [["berry", "Berry pie (lattice top)", ["blackberry", "blueberry", "lattice"]], ["apple", "Apple pie", ["apple pie", "slits"]], ["pumpkin", "Pumpkin pie", ["pumpkin pie", "custard", "Thanksgiving"]], ["meat", "Meat pie (crimped, steam vent)", ["meat pie", "pot pie", "chicken pie"]]])
    def("fd_pie_" + k, { label, w: 14, d: 14, h: 5, states: PST, interact: { label: "Have a slice" }, tags: ["pie", "baking", "dessert", "food"].concat(tags), regionMap: PREG, palettes: { "golden crust": { contents: "#f0c070" }, "pale crust": { contents: "#f8e0b0" } } }, (S, st) => {
      const cy = -7;
      if (st === "crumbs") { K.vessel(S, 0, cy, 6.4, 0, 1.6, "tinW", { t: 0.4, part: "plate", prof: (t) => 0.82 + 0.18 * t }); O.crumbs(S, 0, cy, 4, 9, "pieC", 4, 0.5); O.crumbs(S, 1.4, cy - 1, 1.4, 3, PIES[k].fill, 9, 0.4); S.rod([-4, cy + 3, 0.9], [2, cy - 2, 0.9], 0.3, "pewterK", { part: "fork" }); return; }
      pie(S, cy, k, st === "cut" ? 0.8 : st === "half" ? PI : 0);
    });
  def("fd_pie_slice", { label: "Slice of pie (on a plate)", w: 9, d: 9, h: 4, params: { kind: { def: "berry", of: ["berry", "apple", "pumpkin", "meat"] } }, tags: ["pie", "slice", "plate", "dessert", "food"], regionMap: PREG }, (S, st, C, P) => {
    const cy = -4.5; K.vessel(S, 0, cy, 4.2, 0, 0.9, "chinaB", { t: 0.4, part: "saucer", gloss: true });
    O.turned(S, "z", [0, cy, 0], 0, () => { const a0 = S.add; S.add = (sh, m, o) => (o && o.part === "plate" ? null : a0({ bb: [sh.bb[0] - 0.6, sh.bb[1] + 2.4, sh.bb[2] + 0.5, sh.bb[3] - 0.6, sh.bb[4] + 2.4, sh.bb[5] + 0.5], g: (x, y, z, k) => sh.g(x + 0.6, y - 2.4, z - 0.5, k) }, m, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C2) => o.tex(x + 0.6, y - 2.4, z - 0.5, n, C2) }) : o)); try { pie(S, cy - 2.4, P.kind, TAU - 0.8, { r: 4.4, at: -PI / 2 }); } finally { S.add = a0; } });
  });

  if (root.document) O.register(L, "3d");
  V.LibMeats = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
