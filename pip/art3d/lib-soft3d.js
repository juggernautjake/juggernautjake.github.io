// Asset gaps, CATALOGUE B.5 soft goods, the rest of B.6 lighting and B.4 "Children and pets" (2026-10-05): CUSHIONS (a square
// and a round throw pillow, a bolster, a floor cushion, a tie-on chair pad; plumped / squashed), TABLE LINENS (a checked cloth
// and a lace cloth of any size, a runner, a doily, a placemat, a folded napkin in its ring), BEDDING AND TOWELS (a stack of
// folded quilts, a folded blanket, a towel folded / hung, a pillow sham), LAUNDRY (a basket of washing, a drying rack of
// clothes wet / dry, stockings hung at the hearth on Christmas Eve); the LIGHTS still missing (a kitchen wall lamp with its tin
// reflector, a skater's lantern, a brass oil chandelier, a rush-light holder, a tallow dip; and the MAGIC lights, story items
// only: the moonsteel lamp, an ember lantern, a firefly jar, a glow stand and a witch-fire candle, each pulsing in its own
// colour); CHILDREN AND PETS (a doll's house, a child's rocking chair, a pet bed, a cat basket, a cat's dish, a canary in its
// cage on a stand). Models on the home library's voxel engine through the wave kit (art3d/lib-kit3d.js): 8 rotations, free
// scale, recolour by region with presets, states, light-source meta (PLAN §8.1), both styles (registered here).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-soft3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "soft";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome, I = V.Interior;
  const addPal = (o) => { for (const [k, r] of Object.entries(o)) if (r && !P[k]) P[k] = r; };
  addPal({
    calicoR: ["#f4b0a8", "#e07a70", "#b0524c", "#7a3434"], calicoB: ["#b4c8ec", "#7a98d0", "#56709e", "#3a4c70"], velvetG: ["#9cba86", "#6e925e", "#4e6e44", "#344a30"],
    checkR: ["#fff0e8", "#e8706a", "#b84a48", "#7e2e34"], lace: ["#ffffff", "#f6f0e4", "#dcd2be", "#aca08a"], linenW: ["#fffaf0", "#f2e8d4", "#d4c4a4", "#a8946e"],
    blanketG: ["#a8b4a0", "#86947e", "#64725e", "#465242"], towelW: ["#fffaf2", "#f0e8d8", "#d2c6ae", "#a4967c"], wickerL: ["#f6dd92", "#e2c070", "#c09a52", "#8f6f3c"],
    stocking: ["#f08a8a", "#cc4c4c", "#963030", "#621e22"], tinRefl: ["#ffffff", "#e6ecf2", "#b4bec8", "#7e8894"], brassL: ["#fff0a8", "#f2c14a", "#b8862c", "#6e4a1c"],
    rushL: ["#e8d290", "#c8ae64", "#9e8442", "#6c5a2a"], tallowL: ["#fff8e0", "#f4e8c4", "#d8c69c", "#a89470"], moonsteel: ["#eef4ff", "#c4d4f2", "#8ea4cc", "#5a6e98"],
    moonGlow: ["#ffffff", "#d8ecff", "#9cc8ff", "#5a8ae0"], emberGlow: ["#fff2c0", "#ffc860", "#ff8a3a", "#c84a2a"], fireflyG: ["#f8ffc8", "#e2ff7a", "#a8e04a", "#6aa83a"],
    witchG: ["#e8ffe0", "#9cf08a", "#4cc85a", "#2a8a3e"], glowStand: ["#f6e8ff", "#d8b8f8", "#a882e0", "#7454b0"], dollRoof: ["#d8806a", "#b05a46", "#843e32", "#55241e"],
    dollWall: ["#fff6e0", "#efe0bc", "#cdb68c", "#9a8462"], canaryY: ["#fff6a0", "#f6d84a", "#d8aa2a", "#9a7418"], petBed: ["#e88a8a", "#c45a5a", "#943e42", "#62262c"],
  });
  for (const [k, r] of Object.entries(P)) if (r && !FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Soft goods", set: "soft goods", mount: "table", solid: false }, meta), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;
  const H = K.hash;
  let CUR = {};
  const check = (a, b, s = 1.6) => (x, y) => ((floor(x / s) + floor(y / s)) % 2 ? { m: a } : (floor(x / s) % 2 ? { m: b, a: 0.1 } : null));

  // ================================================================================================= CUSHIONS
  const SQ = (S, cy, w, d, h, m, sq, tex, part = "cushion") => S.fn([-w / 2 - 1, cy - d / 2 - 1, 0, w / 2 + 1, cy + d / 2 + 1, h + 1], (x, y, z) => { const u = abs(x) / (w / 2), v = abs(y - cy) / (d / 2), hz = h * (sq ? 0.55 : 1) * (1 - 0.55 * max(u, v) ** 3); return max(max(abs(x) - w / 2, abs(y - cy) - d / 2), max(-z, z - hz)); }, m, { part, tex });
  def("sf_pillow_square", { label: "Throw pillow (square)", w: 10, d: 10, states: ["plumped", "squashed"], h: 5, tags: ["pillow", "cushion", "throw pillow", "sofa", "calico"], regionMap: { calicoR: "fabric", linenW: "fabric2" },
    palettes: { "blue calico": { fabric: "#7a98d0" }, "green velvet": { fabric: "#6e925e" }, "rose": { fabric: "#eeaabc" } } }, (S, st) => SQ(S, -5, 9.6, 9.6, 5, "calicoR", st === "squashed", (x, y) => (H(floor(x * 1.5), floor(y * 1.5)) > 0.72 ? { m: "linenW" } : null)));
  def("sf_pillow_round", { label: "Throw pillow (round, piped)", w: 10, d: 10, states: ["plumped", "squashed"], h: 4, tags: ["pillow", "cushion", "round", "velvet", "parlour"], regionMap: { velvetG: "fabric", brassL: "metal" }, palettes: { "red velvet": { fabric: "#c45a5a" }, "gold": { fabric: "#e2a854" } } }, (S, st) => {
    const cy = -5; S.cyl(0, cy, 4.8, 0, st === "squashed" ? 2.2 : 3.6, "velvetG", { part: "cushion", prof: (t) => 1 - t * t * 0.4, tex: (x, y, z, n) => (top(n) && hypot(x, y - cy) < 0.7 ? { m: "brassL", d: 2 } : top(n) && floor(atan2(y - cy, x) * 4) % 2 ? -0.08 : null) }); S.torus(0, cy, 1.4, 4.8, 0.35, "z", "velvetG", { part: "piping" });
  });
  def("sf_bolster", { label: "Bolster", w: 16, d: 6, h: 6, tags: ["bolster", "cushion", "daybed", "sofa", "pillow"], regionMap: { linenW: "fabric", calicoB: "fabric2" }, palettes: { "ticking": { fabric: "#dcd4c4" }, "red ends": { fabric2: "#e07a70" } } }, (S) => {
    S.cylX(-3, 2.8, 2.8, -7.4, 7.4, "linenW", { part: "bolster", tex: (x) => (abs(abs(x) - 5.6) < 0.5 ? { m: "calicoB" } : null) }); for (const s of [-1, 1]) S.ell(s * 7.6, -3, 2.8, 0.7, 1.4, 1.4, "calicoB", { part: "tassel" + s, d: 2 });
  });
  def("sf_floor_cushion", { label: "Floor cushion (tufted)", mount: "floor", w: 18, d: 18, states: ["plumped", "squashed"], h: 5, tags: ["floor cushion", "cushion", "tufted", "children", "hearth"], regionMap: { calicoB: "fabric", linenW: "fabric2" }, palettes: { "red": { fabric: "#e07a70" }, "patchwork": { fabric: "#e2a854" } } }, (S, st) => SQ(S, -9, 17, 17, 4.6, "calicoB", st === "squashed", (x, y, z, n) => (top(n) && ((floor((x + 30) / 5.6) + floor((y + 30) / 5.6)) % 2 === 0) ? -0.1 : top(n) && hypot(((x + 30) % 5.6) - 2.8, ((y + 30) % 5.6) - 2.8) < 0.6 ? { m: "linenW", d: 2 } : null)));
  def("sf_chair_pad", { label: "Chair pad (tie-on)", w: 11, d: 11, h: 2, tags: ["chair pad", "cushion", "kitchen chair", "ties", "calico"], regionMap: { checkR: "fabric" }, palettes: { "blue check": { fabric: "#7aa0d8" }, "green check": { fabric: "#88b870" } } }, (S) => {
    SQ(S, -5.5, 10.6, 10.6, 1.6, "checkR", false, (x, y) => ((floor(x / 1.4) + floor(y / 1.4)) % 2 ? null : { m: "checkR", a: -0.22 })); for (const s of [-1, 1]) S.rod([s * 4.4, -10.6, 0.6], [s * 5, -12.6, 0.3], 0.3, "checkR", { part: "tie" + s });
  });

  // ================================================================================================= TABLE LINENS (lie on a surface: params w, d fit the top)
  const drape = (S, w, d, m, tex, drop = 2.4, part = "cloth") => { const hw = w / 2, cy = -d / 2; S.box(-hw, hw, cy - d / 2, cy + d / 2, drop, drop + 0.5, m, { part, flat: true, a: 0.6, tex }); for (const s of [-1, 1]) S.box(-hw, hw, cy + s * d / 2 - 0.25, cy + s * d / 2 + 0.25, 0, drop + 0.5, m, { part: part + "y" + s, tex }); for (const s of [-1, 1]) S.box(s * hw - 0.25, s * hw + 0.25, cy - d / 2, cy + d / 2, 0, drop + 0.5, m, { part: part + "x" + s, tex }); };
  def("sf_cloth_check", { label: "Tablecloth (checked, any size)", w: 30, d: 20, h: 3, params: { w: { def: 30, min: 10, max: 80, step: 2 }, d: { def: 20, min: 10, max: 40, step: 2 } }, tags: ["tablecloth", "checked", "gingham", "kitchen", "picnic"], regionMap: { checkR: "linen" },
    palettes: { "blue check": { linen: "#7aa0d8" }, "green check": { linen: "#88b870" } } }, (S) => drape(S, CUR.w || 30, CUR.d || 20, "checkR", (x, y, z) => { const i = floor((x + 99) / 2) % 2, j = floor((y + z + 99) / 2) % 2; return i && j ? { m: "checkR", a: -0.25 } : i || j ? null : { m: "linenW" }; }));
  def("sf_cloth_lace", { label: "Tablecloth (lace, any size)", w: 30, d: 20, h: 3, params: { w: { def: 30, min: 10, max: 80, step: 2 }, d: { def: 20, min: 10, max: 40, step: 2 } }, tags: ["tablecloth", "lace", "parlour", "Sunday", "white"], regionMap: { lace: "linen" },
    palettes: { "ecru": { linen: "#ecdcbc" } } }, (S) => drape(S, CUR.w || 30, CUR.d || 20, "lace", (x, y, z) => (hypot(((x + 99) % 3) - 1.5, ((y + z + 99) % 3) - 1.5) < 0.7 ? -0.45 : null), 3));
  def("sf_runner", { label: "Table runner (embroidered)", w: 30, d: 6, h: 1, params: { w: { def: 30, min: 10, max: 80, step: 2 } }, tags: ["runner", "table runner", "embroidered", "dresser", "sideboard"], regionMap: { linenW: "linen", calicoR: "detail", velvetG: "detail2" } }, (S) => {
    const w = CUR.w || 30, hw = w / 2; S.box(-hw, hw, -6, 0, 0, 0.5, "linenW", { part: "runner", flat: true, a: 0.6, tex: (x, y) => (abs(abs(x) - (hw - 2)) < 0.5 ? { m: "calicoR" } : abs(abs(x) - (hw - 3.4)) < 1 && abs(y + 3) < 1.2 ? { m: "velvetG" } : abs(abs(x) - hw) < 0.6 && floor(y * 2) % 2 ? { m: "linenW", a: -0.3 } : null) });
  });
  def("sf_doily", { label: "Doily (crocheted)", w: 8, d: 8, states: ["round", "square"], h: 1, tags: ["doily", "crochet", "lace", "parlour", "under a lamp"], regionMap: { lace: "linen" }, palettes: { "ecru": { linen: "#ecdcbc" } } }, (S, st) => {
    const cy = -4, tex = (x, y) => { const r = hypot(x, y - cy), a = atan2(y - cy, x); return (r % 1.4 < 0.4) || (abs(sin(a * 8)) < 0.2 && r > 1) ? -0.28 : null; };
    if (st === "square") S.box(-3.8, 3.8, cy - 3.8, cy + 3.8, 0, 0.4, "lace", { part: "doily", flat: true, a: 0.62, tex }); else S.fn([-4.2, cy - 4.2, 0, 4.2, cy + 4.2, 0.4], (x, y, z) => max(hypot(x, y - cy) - (3.6 + 0.4 * abs(sin(atan2(y - cy, x) * 8))), max(-z, z - 0.4)), "lace", { part: "doily", flat: true, a: 0.62, tex });
  });
  def("sf_placemat", { label: "Placemat (woven)", w: 12, d: 8, h: 1, tags: ["placemat", "woven", "table", "setting"], regionMap: { rushL: "fabric" }, palettes: { "red woven": { fabric: "#e07a70" }, "blue woven": { fabric: "#7a98d0" } } }, (S) => S.box(-6, 6, -8, 0, 0, 0.5, "rushL", { part: "mat", flat: true, a: 0.6, tex: (x, y) => ((floor(x * 1.2) + floor(y * 1.2)) % 2 ? 0.12 : -0.12) }));
  def("sf_napkin", { label: "Napkin (in its ring)", w: 6, d: 4, states: ["ring", "folded"], h: 2, tags: ["napkin", "napkin ring", "table", "setting", "linen"], regionMap: { linenW: "linen", brassL: "metal" }, palettes: { "red napkin": { linen: "#e07a70" }, "silver ring": { metal: "#ccd2dc" } } }, (S, st) => {
    if (st === "ring") { S.cylX(-2, 1.2, 1, -3, 3, "linenW", { part: "napkin", prof: (t) => 0.8 + 0.4 * abs(t - 0.5) * 2 }); S.cylX(-2, 1.2, 1.35, -0.6, 0.6, "brassL", { part: "ring" }); }
    else S.fn([-3, -4, 0, 3, 0, 1.4], (x, y, z) => max(max(abs(x) - 2.8, abs(y + 2) - 1.8), max(-z, z - 1.2 + (x + 3) * 0.1)), "linenW", { part: "napkin", tex: (x, y) => (abs(x - y * 0.4) < 0.25 ? -0.25 : null) });
  });

  // ================================================================================================= BEDDING, TOWELS, LAUNDRY
  def("sf_quilt_stack", { label: "Stack of folded quilts", mount: "floor", solid: true, w: 16, d: 12, h: 10, tags: ["quilts", "folded", "stack", "linen press", "chest"], regionMap: { calicoR: "quilt", calicoB: "quilt2", velvetG: "quilt3", linenW: "linen" },
    palettes: { "indigo": { quilt: "#3a4e80", quilt2: "#a4bcec", quilt3: "#f2e4c4" } } }, (S) => {
    const cy = -6; ["calicoR", "linenW", "calicoB", "velvetG"].forEach((m, i) => S.box(-7.4 + (i % 2) * 0.6, 7.4 - (i % 2) * 0.4, cy - 5.4, cy + 5.4, i * 2.4, i * 2.4 + 2.3, m, { part: "q" + i, r: 0.8, tex: (x, y, z, n) => (n[1] > 0.5 ? (floor(z * 2) % 2 ? -0.12 : null) : top(n) ? ((floor((x + 30) / 3.6) + floor((y + 30) / 3.6)) % 2 ? { m: "linenW" } : null) : null) }));
  });
  def("sf_blanket_folded", { label: "Folded blanket (wool, striped)", w: 14, d: 10, h: 4, tags: ["blanket", "wool", "folded", "striped", "bedroom"], regionMap: { blanketG: "fabric", calicoR: "fabric2" }, palettes: { "red": { fabric: "#b0524c" }, "cream": { fabric: "#efe0bc" } } }, (S) => S.box(-7, 7, -10, 0, 0, 3.6, "blanketG", { part: "blanket", r: 1, tex: (x, y, z) => (abs(abs(x) - 4.6) < 0.6 ? { m: "calicoR" } : floor(z * 2) % 2 ? -0.08 : null) }));
  def("sf_towel", { label: "Towel (folded / hung)", w: 10, d: 6, states: ["folded", "hung"], h: 4, tags: ["towel", "linen", "washstand", "huck towel", "bath"], regionMap: { towelW: "linen", calicoR: "detail" }, palettes: { "blue stripe": { detail: "#7a98d0" } } }, (S, st) => {
    const tex = (x, y, z) => (abs(z - 1.6) < 0.4 || abs(x - 2.6) < 0.4 ? { m: "calicoR" } : floor((x + z) * 1.5) % 2 ? -0.06 : null);
    if (st === "hung") { S.cylX(-3, 12, 0.5, -5, 5, "towelW", { part: "fold" }); S.box(-4.6, 4.6, -3.4, -2.6, 2, 12, "towelW", { part: "towel", tex: (x, y, z) => (abs(z - 3.6) < 0.5 ? { m: "calicoR" } : null) }); }
    else S.box(-4.6, 4.6, -6, 0, 0, 2.4, "towelW", { part: "towel", r: 0.5, tex });
  });
  def("sf_pillow_sham", { label: "Pillow sham (embroidered)", w: 16, d: 8, h: 4, tags: ["pillow sham", "embroidered", "bed", "linen", "Sunday best"], regionMap: { linenW: "linen", calicoR: "detail" }, palettes: { "blue work": { detail: "#7a98d0" } } }, (S) => {
    S.ell(0, -4, 2, 7.6, 3.6, 2, "linenW", { part: "pillow", tex: (x, y, z, n) => (top(n) && (abs(hypot(x, (y + 4) * 2) - 3) < 0.35 || abs(x) > 6.6) ? { m: "calicoR", d: 2 } : null) });
  });
  def("sf_laundry_basket", { label: "Laundry basket (washing in it)", mount: "floor", solid: true, w: 20, d: 14, states: ["wet", "dry", "empty"], h: 10, tags: ["laundry", "basket", "washing", "wash day", "clothes"], regionMap: { wickerL: "wood", linenW: "fabric", calicoB: "fabric2", checkR: "fabric3" } }, (S, st) => {
    const cy = -7;
    K.vessel(S, 0, cy, 10, 0, 8, "wickerL", { ry: 7, t: 0.6, part: "basket", prof: (t) => 0.86 + 0.14 * t, tex: (x, y, z) => ((floor(z * 1.6) + floor(atan2(y - cy, x) * 6)) % 2 ? 0.12 : -0.12) });
    for (const s of [-1, 1]) S.torus(s * 10.2, cy, 7, 1.4, 0.4, "x", "wickerL", { part: "handle" + s });
    if (st !== "empty") ["linenW", "calicoB", "checkR", "linenW", "calicoB"].forEach((m, i) => S.ell(-5 + i * 2.6, cy - 2 + (i % 2) * 3, 7 + (i % 3) * 0.6, 3.4, 2.6, st === "wet" ? 1.2 : 1.8, m, { part: "c" + i, tex: (x, y, z) => (floor((x + y) * 1.2) % 3 === 0 ? -0.15 : null) }));
  });
  def("sf_drying_rack", { label: "Clothes drying rack", mount: "floor", solid: true, w: 24, d: 12, states: ["wet", "dry", "empty"], h: 24, tags: ["drying rack", "clothes horse", "laundry", "washing", "hearth"], regionMap: { mapleW: "wood", linenW: "fabric", calicoB: "fabric2", checkR: "fabric3", stocking: "fabric4" } }, (S, st) => {
    const cy = -6, wet = st === "wet";
    if (!FH.PAL3.mapleW) FH.PAL3.mapleW = ["#f6dcae", "#e2be86", "#bc965e", "#86683c"];
    for (const s of [-1, 1]) for (const y of [cy - 4, cy + 4]) S.rod([s * 11, y, 0], [s * 11, cy, 22], 0.5, "mapleW", { part: "leg" + s + y });
    for (const z of [10, 16, 22]) S.cylX(cy, z, 0.4, -11, 11, "mapleW", { part: "rail" + z });
    if (st !== "empty") [[-7, 22, "linenW", 7], [1, 22, "checkR", 6], [-3, 16, "calicoB", 5], [6, 16, "stocking", 6]].forEach(([x, z, m, h], i) => S.fn([x - 3.4, cy - 1.4, z - h, x + 3.4, cy + 1.4, z + 0.6], (px, py, pz) => max(max(abs(px - x) - 3, abs(py - cy) - (wet ? 0.4 : 0.9) - (z - pz) * 0.02), max(z - h - pz, pz - z - 0.5)), m, { part: "item" + i, tex: (px, py, pz) => (wet && pz < z - h + 1 ? -0.25 : floor(pz) % 3 === 0 ? -0.08 : null) }));
    if (wet) for (let i = 0; i < 4; i++) S.box(-7 + i * 4.4, -6.6 + i * 4.4, cy - 0.2, cy + 0.2, 0, 0.3, "calicoB", { part: "drip" + i });
  });
  def("sf_stockings", { label: "Stockings hung at the hearth", mount: "wall", against: "wall", z: 36, w: 30, d: 3, states: ["empty", "full"], h: 12, tags: ["stockings", "Christmas", "mantel", "hearth", "Christmas Eve"], regionMap: { stocking: "fabric", linenW: "fabric2", calicoB: "fabric3", canaryY: "contents" },
    palettes: { "green": { fabric: "#6e925e" }, "knitted cream": { fabric: "#efe0bc" } } }, (S, st) => {
    const full = st === "full";
    for (const [x, m] of [[-10, "stocking"], [0, "calicoB"], [10, "stocking"]]) {
      S.box(x - 2, x + 2, -2.4, -0.8, 3, 11, m, { part: "leg" + x, r: 0.8, tex: (px, py, pz) => (pz > 9.6 ? { m: "linenW" } : null) }); S.box(x - 2, x + 3.6, -2.4, -0.8, 0, 4, m, { part: "foot" + x, r: 1 });
      S.rod([x, -1.6, 11], [x, -1.6, 12.4], 0.3, "linenW", { part: "loop" + x });
      if (full) { S.ell(x - 0.6, -1.6, 11.6, 0.9, 0.9, 0.9, "canaryY", { part: "orange" + x, d: 2 }); S.rod([x + 0.8, -1.6, 10.4], [x + 1.4, -1.6, 13], 0.3, "calicoR", { part: "candy" + x, tex: (px, py, pz) => (floor(pz * 2) % 2 ? { m: "linenW" } : null) }); }
    }
  });

  // ================================================================================================= LIGHTS
  const lit = (st) => st !== "out";
  const LAMP = K.litStates(["low"]), ANIM = K.LITANIM, PULSE = ["out", "lit", "lit1", "lit2", "lit3"];
  // a flame in a given ramp (the magic lights burn their own colours; the plain ones read the look's "flame" ramp)
  function coloured(S, C, x, y, z, R, o = {}) {
    const f = C.frame || 0, sway = [0, 1, 0, -1][f & 3], tall = (o.tall || 5) + (f & 1), wide = o.wide || 1.3;
    S.bill(x, y, z, 5, tall + 1, (u, v) => { if (v >= tall) return null; const t = v / tall, cx = sway * t * t * 0.6, w = wide * sin(PI * min(1, t + 0.18)) * (1 - t * 0.35), d = abs(u - cx); if (d > w + 0.15) return null; return d < w * 0.5 && t < 0.6 ? (t < 0.25 ? R[0] : R[1]) : t > 0.7 ? R[3] : R[2]; }, { bias: 3 });
  }
  const lightAt = (at, o = {}) => K.light(Object.assign({ at, reach: 46, intensity: 0.85, color: [1.25, 1.02, 0.66], rule: "dusk", state: { lit: { intensity: 0.85 }, low: { intensity: 0.45, reach: 30 } } }, o));
  const magicLight = (at, col, o = {}) => K.light(Object.assign({ at, reach: 40, intensity: 0.8, color: col, rule: "manual", flicker: { amount: 0.25, speed: 0.4, jitter: 0.2 }, halo: { color: col.map((v) => Math.round(min(255, v * 170))), r: 6, a: 0.32 } }, o));
  const ldef = (name, meta, build) => def(name, Object.assign({ cat: "Lights", set: "lights", interact: { label: "Light it" }, regionMap: Object.assign({ glass: "glass", glassLit: "glass", flame: "flame" }, meta.regionMap || {}) }, meta), build);
  // the kitchen wall lamp: a tin bracket with a fluted tin reflector behind a glass-chimneyed lamp
  ldef("lt_kitchen_wall", { label: "Kitchen wall lamp (tin reflector)", mount: "wall", against: "wall", z: 30, w: 12, d: 10, states: LAMP, anim: ANIM, h: 20, light: lightAt({ x: 0, y: -4, z: 12 }), tags: ["lamp", "oil lamp", "wall lamp", "kitchen", "reflector", "tin"], regionMap: { tinRefl: "metal", glass: "glass" } }, (S, st, C) => {
    S.fn([-6, -10, 2, 6, -8, 20], (x, y, z) => max(hypot(x, (z - 11) * 0.7) - 6, max(-10 - y, y + 8.6 + (abs(x) * 0.12))), "tinRefl", { part: "reflector", tex: (x, y, z) => (floor(atan2(z - 11, x) * 6) % 2 ? 0.2 : -0.05) });
    S.box(-1, 1, -9, -3, 2, 3, "tinRefl", { part: "bracket" }); S.cyl(0, -4, 2.2, 3, 7, "glass", { part: "font", a: 0.55 }); S.cyl(0, -4, 1, 7, 8.2, "brassL", { part: "burner" });
    S.cyl(0, -4, 1.1, 8.2, 15, lit(st) ? "glassLit" : "glass", { part: "chimney", a: 0.55, prof: (t) => (t < 0.25 ? 1.2 : 0.85) });
    if (lit(st)) K.flameBill(S, C, 0, -4, 9, { low: st === "low", bias: 4, over: true });
  });
  // the skater's lantern: a little brass-topped lantern with a glass globe and a bail, for carrying on the ice (a candle in it)
  ldef("lt_skaters_lantern", { label: "Skater's lantern", w: 6, d: 6, states: K.litStates(), anim: ANIM, h: 12, light: lightAt({ x: 0, y: -3, z: 6 }, { reach: 30, rule: "manual" }), tags: ["lantern", "skater's lantern", "brass", "winter", "ice", "carry"], regionMap: { brassL: "metal" } }, (S, st, C) => {
    S.cyl(0, -3, 1.8, 0, 1.4, "brassL", { part: "base" }); S.cyl(0, -3, 1.8, 1.4, 7.6, lit(st) ? "glassLit" : "glass", { part: "globe", a: 0.55, prof: (t) => 0.75 + 0.25 * sin(t * PI) });
    S.cyl(0, -3, 1.6, 7.6, 9.4, "brassL", { part: "cap", prof: (t) => 1 - t * 0.6 }); S.torus(0, -3, 10.6, 1.4, 0.25, "y", "brassL", { part: "bail" });
    S.cyl(0, -3, 0.5, 1.4, 4, "tallowL", { part: "candle" }); if (lit(st)) K.flameBill(S, C, 0, -3, 4.2, { over: true });
  });
  // the brass oil chandelier (a fancy parlour's): four arms of oil lamps with glass shades on a brass stem, hung on a chain
  ldef("lt_chandelier_brass", { label: "Brass oil chandelier (four lamps)", mount: "overhead", z: 44, w: 28, d: 28, states: LAMP, anim: ANIM, h: 22, light: lightAt({ x: 0, y: -14, z: 6 }, { reach: 74, intensity: 1 }), tags: ["chandelier", "brass", "oil lamps", "parlour", "fancy", "town"], regionMap: { brassL: "metal", milkglass: "glass2" } }, (S, st, C) => {
    const cy = -14;
    S.rod([0, cy, 10], [0, cy, 22], 0.4, "brassL", { part: "chain", tex: (x, y, z) => (floor(z) % 2 ? 0.25 : -0.2) }); S.ell(0, cy, 8, 2.4, 2.4, 2.8, "brassL", { part: "body" });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, x = cos(a) * 10, y = cy + sin(a) * 10; S.rod([0, cy, 8], [x, y, 5], 0.45, "brassL", { part: "arm" + i }); S.cyl(x, y, 1.6, 3.6, 6, "brassL", { part: "font" + i }); S.cyl(x, y, 2.4, 6.6, 9.4, "milkglass", { part: "shade" + i, prof: (t) => 1 - t * 0.4, a: lit(st) ? 0.7 : 0.5 }); if (lit(st)) K.flameBill(S, C, x, y, 6.4, { low: st === "low", ph: i, bias: 4 }); }
  });
  if (!FH.PAL3.milkglass && P.milkglass) FH.PAL3.milkglass = P.milkglass;
  // the rush-light holder: an iron nip on a wooden block holding a peeled rush dipped in fat, burning at a slant
  ldef("lt_rushlight", { label: "Rush-light holder", w: 6, d: 6, states: K.litStates(), anim: ANIM, h: 12, light: lightAt({ x: 2, y: -3, z: 10 }, { reach: 20, intensity: 0.5, rule: "manual" }), tags: ["rush light", "rushlight", "iron", "old light", "cheap light"], regionMap: { rushL: "contents", ironBlk: "metal", oak: "wood" } }, (S, st, C) => {
    S.cyl(0, -3, 2.4, 0, 2, "oak", { part: "block" }); S.rod([0, -3, 2], [0, -3, 7], 0.35, "ironBlk", { part: "stem" }); S.rod([0, -3, 7], [-1.4, -3, 9], 0.3, "ironBlk", { part: "nip" });
    S.rod([-2.4, -3, 6.6], [2.4, -3, 10], 0.22, "rushL", { part: "rush" }); if (lit(st)) K.flameBill(S, C, 2.4, -3, 10, { low: true });
  });
  if (!FH.PAL3.ironBlk) FH.PAL3.ironBlk = P.ironBlk = ["#77737f", "#4e4a56", "#36323e", "#221e2a"];
  // the tallow dip: a lumpy home-dipped tallow candle in a plain tin saucer stick
  ldef("lt_tallow_dip", { label: "Tallow dip (in a tin saucer)", w: 7, d: 7, states: K.litStates(["gutter"]), anim: ANIM, h: 9, light: lightAt({ x: 0, y: -3.5, z: 8 }, { reach: 24, intensity: 0.6, rule: "manual", color: [1.2, 0.95, 0.58] }), tags: ["tallow", "dip", "candle", "tin", "smoky"], regionMap: { tallowL: "wax", tin: "metal" } }, (S, st, C) => {
    S.cyl(0, -3.5, 3, 0, 0.8, "tin", { part: "saucer" }); S.torus(3.2, -3.5, 0.6, 1, 0.25, "y", "tin", { part: "loop" }); S.cyl(0, -3.5, 1.1, 0.8, 2, "tin", { part: "socket" });
    S.cyl(0, -3.5, 0.9, 2, 7.4, "tallowL", { part: "dip", prof: (t) => 1 + 0.12 * sin(t * 13) }); S.rod([0, -3.5, 7.4], [0, -3.5, 8.2], 0.25, "soot", { part: "wick" }); if (lit(st)) K.flameBill(S, C, 0, -3.5, 8.4, { gutter: st === "gutter" });
  });
  // the magic lights (story items): their own coloured flames and light, pulsing slowly (PLAN §12: the only saturated colours)
  const MAGIC = (name, label, R, col, tags, build) => ldef(name, { cat: "Lights/Magic", label, states: PULSE, anim: { lit: { frames: ["lit", "lit1", "lit2", "lit3"], fps: 3 } }, h: 14, w: 8, d: 8, light: magicLight({ x: 0, y: -4, z: 8 }, col), tags: ["magic", "story"].concat(tags), regionMap: { [R]: "glow" } }, (S, st, C) => build(S, st, C, FH.PAL3[R], R));
  MAGIC("lt_moonsteel_lamp", "Moonsteel lamp (silver-blue)", "moonGlow", [0.7, 0.95, 1.5], ["moonsteel", "lamp", "Highmere", "wizard"], (S, st, C, R, k) => {
    S.cyl(0, -4, 3, 0, 1.2, "moonsteel", { part: "foot" }); S.cyl(0, -4, 0.8, 1.2, 6, "moonsteel", { part: "stem", prof: (t) => 1 + 0.5 * abs(sin(t * PI * 3)) });
    for (let i = 0; i < 5; i++) { const a = i * TAU / 5; S.rod([0, -4, 6], [cos(a) * 2.4, -4 + sin(a) * 2.4, 11], 0.25, "moonsteel", { part: "claw" + i }); }
    if (lit(st)) { S.ell(0, -4, 9.4, 1.8, 1.8, 2, k, { part: "orb", glow: true, d: 3 }); coloured(S, C, 0, -4, 11, R, { tall: 4 }); } else S.ell(0, -4, 9.4, 1.8, 1.8, 2, "moonsteel", { part: "orb" });
  });
  MAGIC("lt_ember_lantern", "Ember lantern (orange)", "emberGlow", [1.6, 0.8, 0.35], ["ember", "lantern", "fire", "warm"], (S, st, C, R, k) => {
    S.cyl(0, -4, 2.6, 0, 1.2, "ironBlk", { part: "base" }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; S.rod([cos(a) * 2.4, -4 + sin(a) * 2.4, 1.2], [cos(a) * 2.4, -4 + sin(a) * 2.4, 9], 0.3, "ironBlk", { part: "bar" + i }); }
    S.cyl(0, -4, 2.8, 9, 10.4, "ironBlk", { part: "cap", prof: (t) => 1 - t * 0.5 }); S.torus(0, -4, 11.6, 1.2, 0.3, "y", "ironBlk", { part: "ring" });
    for (let i = 0; i < 5; i++) S.ell(-1 + (i % 3), -4 + (i % 2) - 0.5, 2 + floor(i / 3) * 1.2, 0.9, 0.9, 0.7, lit(st) ? k : "char", { part: "ember" + i, glow: lit(st), d: 2 });
    if (lit(st)) coloured(S, C, 0, -4, 3.4, R, { tall: 4, wide: 1.1 });
  });
  MAGIC("lt_firefly_jar", "Firefly jar", "fireflyG", [1.1, 1.4, 0.5], ["fireflies", "jar", "summer night", "glow"], (S, st, C, R, k) => {
    S.cyl(0, -4, 2.6, 0, 8, "glass", { part: "jar", a: 0.5, prof: (t) => (t > 0.85 ? 0.8 : 1) }); S.cyl(0, -4, 2.2, 8, 9, "tin", { part: "lid", tex: (x, y) => (H(floor(x * 2), floor(y * 2)) > 0.7 ? -0.3 : null) });
    if (lit(st)) { const f = C.frame || 0; for (let i = 0; i < 6; i++) { const ph = (i * 1.7 + f * 0.9) % 6; if (ph > 4) continue; S.ell(cos(i * 2.1 + f * 0.4) * 2.3, -4 + abs(sin(i * 2.1 + f * 0.4)) * 2.3, 2 + (i * 1.3) % 5, 0.7, 0.7, 0.7, k, { part: "fly" + i, glow: true, d: 3 }); } }
  });
  MAGIC("lt_glow_stand", "Glow stand (a floating light)", "glowStand", [1.3, 1.0, 1.6], ["glow", "pendant", "wizard", "violet", "floating"], (S, st, C, R, k) => {
    S.cyl(0, -4, 2.8, 0, 1, "moonsteel", { part: "foot" }); S.rod([0, -4, 1], [0, -4, 8], 0.4, "moonsteel", { part: "rod" }); S.torus(0, -4, 10, 2.2, 0.3, "y", "moonsteel", { part: "hoop" });
    if (lit(st)) { const bob = [0, 0.4, 0.6, 0.4][(C.frame || 0) & 3]; S.ell(0, -4, 10 + bob, 1.2, 1.2, 1.2, k, { part: "glow", glow: true, d: 3 }); }
  });
  MAGIC("lt_witchfire_candle", "Witch-fire candle (green)", "witchG", [0.6, 1.5, 0.7], ["witch-fire", "candle", "green flame", "spooky", "story"], (S, st, C, R, k) => {
    S.cyl(0, -4, 2.4, 0, 1, "ironBlk", { part: "dish" }); S.cyl(0, -4, 1, 1, 8, "tallowL", { part: "candle", tex: (x, y, z) => (z > 6 && H(floor(atan2(y + 4, x) * 3), 1) > 0.5 ? { m: "witchG", a: -0.2 } : null) });
    S.rod([0, -4, 8], [0, -4, 8.8], 0.25, "soot", { part: "wick" }); if (lit(st)) coloured(S, C, 0, -4, 9, R, { tall: 6 });
  });

  // ================================================================================================= CHILDREN AND PETS
  // a doll's house: a little two-storey house with a gabled roof, its front swung open (open) on four furnished rooms / shut
  def("ty_dolls_house", { cat: "Toys", label: "Doll's house", mount: "floor", solid: true, w: 22, d: 12, states: ["shut", "open"], h: 26, interact: { label: "Play with the doll's house" }, tags: ["doll's house", "toy", "Pip", "nursery", "miniature"],
    regionMap: { dollWall: "paint", dollRoof: "paint2", pineW: "wood", calicoR: "contents", calicoB: "contents2" }, palettes: { "blue house": { paint: "#a8bede" }, "green roof": { paint2: "#6e925e" } } }, (S, st) => {
    const cy = -6, open = st === "open";
    if (!FH.PAL3.pineW) FH.PAL3.pineW = ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"];
    S.box(-10, 10, cy - 6, cy + 6, 0, 18, "dollWall", { part: "house", cut: open ? [Box(-9.2, 9.2, cy - 5, cy + 7, 0.8, 17.2)] : null, tex: (x, y, z, n) => (front(n) && !open && ((abs(x - 5) < 2 && abs(z - 13) < 2.2) || (abs(x + 5) < 2 && abs(z - 13) < 2.2) || (abs(x + 5) < 2 && abs(z - 5) < 2.2)) ? { m: "calicoB", a: 0.2 } : front(n) && !open && abs(x - 5) < 1.6 && z < 7 ? { m: "dollRoof" } : null) });
    S.fn([-11.2, cy - 6.8, 17, 11.2, cy + 6.8, 26.4], (x, y, z) => { const zr = 26 - abs(x) * 0.78; return max(max(abs(x) - 11, abs(y - cy) - 6.6), max(zr - 1 - z, z - zr)); }, "dollRoof", { part: "roof", tex: (x, y, z, n) => (n[2] > 0.3 && floor(z * 1.4) % 2 ? -0.15 : null) });
    if (open) { S.box(-9.2, 9.2, cy - 5, cy + 5, 8.6, 9.4, "pineW", { part: "floor" }); S.box(-0.4, 0.4, cy - 5, cy + 5, 0.8, 17.2, "pineW", { part: "wall" }); S.box(-7, -3, cy - 3, cy + 1, 0.8, 3, "calicoR", { part: "bed" }); S.box(3, 7, cy - 2, cy + 2, 9.4, 11.4, "pineW", { part: "table" }); S.box(-7, -4, cy - 4, cy - 2, 9.4, 13, "calicoB", { part: "dresser" }); S.add(S.turned(Box(-10, 10, cy + 6, cy + 6.8, 0, 18), "z", [-10, cy + 6.4, 0], -1.9), "dollWall", { part: "front" }); }
  });
  // a child's rocking chair: Pip's own little rocker, a heart cut in its back; it rocks (4 frames)
  const ROCK = ["still", "rock1", "rock2", "rock3"], RA = [0, 0.09, 0, -0.09];
  def("ty_child_rocker", { cat: "Furniture/Seating", label: "Child's rocking chair", mount: "floor", solid: true, w: 11, d: 16, states: ROCK, anim: { still: { frames: ROCK, fps: 3 } }, h: 18, seat: { S: { x: 0, y: -8, z: 6 } }, tags: ["rocking chair", "child's chair", "Pip", "rocker", "nursery"],
    regionMap: { pineW: "wood", calicoR: "fabric" }, palettes: { "painted blue": { wood: "#7e98c4" }, "painted red": { wood: "#b05a46" }, "oak": { wood: "#b47c46" } } }, (S, st) => {
    const cy = -8, a = RA[ROCK.indexOf(st)] || 0, add = (sh, m, o) => S.add(S.turned(sh, "x", [0, cy, 0], a), m, o);
    for (const x of [-4.4, 4.4]) { add(K.shapes.Fn([x - 0.5, cy - 8, 0, x + 0.5, cy + 8, 2], (px, py, pz) => { const zc = 0.6 + ((py - cy) / 7.4) ** 2 * 1; return max(abs(px - x) - 0.5, max(abs(pz - zc) - 0.5, abs(py - cy) - 7.6)); }), "pineW", { part: "rocker" + x }); for (const y of [cy - 3.4, cy + 3.4]) add(K.shapes.Rod([x, y, 1], [x, y, y < cy ? 17 : 6.4], 0.5), "pineW", { part: "post" + x + y }); }
    add(Box(-4.8, 4.8, cy - 3.8, cy + 3.8, 5.4, 6.4), "pineW", { part: "seat" }); add(Box(-4, 4, cy - 3, cy + 3, 6.4, 7), "calicoR", { part: "pad" });
    add(Box(-4.4, 4.4, cy - 4, cy - 3.2, 9, 17), "pineW", { part: "back", tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - 13.4) < 2 && (abs(x) < 2 - (z - 13.4) * 0.5) ? { c: "#2a2236" } : null) });
  });
  // a pet bed: a round cushion in a low wicker ring (Patches' favourite; occupied: a little curled sleeper shape)
  def("pt_pet_bed", { cat: "Pets", label: "Pet bed (cushion in wicker)", mount: "floor", w: 16, d: 14, h: 5, tags: ["pet bed", "cat bed", "dog bed", "cushion", "Patches", "wicker"], regionMap: { wickerL: "wood", petBed: "fabric" }, palettes: { "blue cushion": { fabric: "#7a98d0" }, "green": { fabric: "#7ea062" } } }, (S) => {
    const cy = -7; S.torus(0, cy, 2, 7, 1.6, "z", "wickerL", { R2: 6, part: "ring", tex: (x, y, z) => ((floor(atan2(y - cy, x) * 8) + floor(z * 2)) % 2 ? 0.12 : -0.12) }); S.cyl(0, cy, 6.4, 0, 2.6, "petBed", { ry: 5.4, part: "cushion", prof: (t) => 1 - t * t * 0.2, tex: (x, y, z, n) => (top(n) && hypot(x, (y - cy) * 1.2) < 2 ? -0.12 : null) });
  });
  // the cat basket: a lidded wicker carrying basket (lid open / shut)
  def("pt_cat_basket", { cat: "Pets", label: "Cat basket (wicker)", mount: "floor", w: 14, d: 10, states: ["shut", "open"], h: 10, tags: ["cat basket", "carrier", "wicker", "Patches", "Soot"], regionMap: { wickerL: "wood", linenW: "fabric", brassL: "metal" } }, (S, st) => {
    const cy = -5, open = st === "open";
    K.vessel(S, 0, cy, 7, 0, 7, "wickerL", { ry: 5, t: 0.6, part: "basket", tex: (x, y, z) => ((floor(z * 1.6) + floor(atan2(y - cy, x) * 6)) % 2 ? 0.12 : -0.12) });
    if (open) { S.add(S.turned(K.shapes.Ell(0, cy, 7, 7, 5, 2), "x", [0, cy - 5, 7], 1.3), "wickerL", { part: "lid" }); S.cyl(0, cy, 6, 2, 3, "linenW", { ry: 4, part: "blanket" }); }
    else S.ell(0, cy, 7, 7, 5, 2.4, "wickerL", { part: "lid", tex: (x, y, z) => ((floor(x * 1.4) + floor(y * 1.4)) % 2 ? 0.12 : -0.1) });
    S.torus(0, cy, 9.6, 3, 0.4, "y", "wickerL", { part: "handle", clip: [Box(-4, 4, cy - 1, cy + 1, 9, 14)] }); S.ell(0, cy + 5, 5, 0.6, 0.4, 0.6, "brassL", { part: "catch", d: 3 });
  });
  // the cat's dish: a little ironstone dish, milk or a sardine in it (never human eating sounds: the owner's rule is sound-side)
  def("pt_cat_dish", { cat: "Pets", label: "Cat's dish", mount: "floor", w: 7, d: 6, states: ["milk", "fish", "empty"], h: 2, tags: ["cat dish", "saucer", "milk", "Patches", "pets"], regionMap: { ironstone: "ceramic", milk: "contents", tin: "contents2", cobalt: "detail" } }, (S, st) => {
    const cy = -3; K.vessel(S, 0, cy, 3, 0, 1.6, "ironstone", { t: 0.4, part: "dish", prof: (t) => 0.75 + 0.25 * t, tex: (x, y, z) => (abs(z - 1.2) < 0.3 ? { m: "cobalt", in: true } : null) });
    if (st === "milk") S.cyl(0, cy, 2.3, 0.6, 1.2, "milk", { part: "milk", flat: true, a: 0.6 }); else if (st === "fish") S.ell(0, cy, 1.2, 2.2, 0.8, 0.5, "tin", { part: "fish", tex: (x) => (x > 1.6 ? -0.2 : null) });
  });
  for (const k of ["ironstone", "milk", "tin", "cobalt", "soot", "char"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the canary's cage on its stand: a domed brass cage on a turned stand, the canary on its perch (hopping: 4 frames) / covered
  // for the night (a cloth over it)
  const HOP = ["perched", "hop1", "hop2", "hop3"];
  def("pt_birdcage_stand", { cat: "Pets", label: "Canary in a cage (on a stand)", mount: "floor", solid: true, w: 12, d: 12, states: HOP.concat(["covered"]), anim: { perched: { frames: HOP, fps: 3 } }, h: 40, interact: { label: "Whistle to the canary" }, tags: ["canary", "birdcage", "cage", "stand", "bird", "parlour", "song"],
    regionMap: { brassL: "metal", walnut: "wood", canaryY: "contents", calicoB: "fabric" }, palettes: { "white wire": { metal: "#f2ecdc" }, "red cover": { fabric: "#e07a70" } } }, (S, st, C) => {
    const cy = -6, cz = 26;
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; S.rod([0, cy, 2], [cos(a) * 5, cy + sin(a) * 5, 0], 0.5, "walnut", { part: "foot" + i }); }
    S.cyl(0, cy, 0.7, 0, 24, "walnut", { part: "stand", prof: (t) => (t > 0.9 ? 1.6 : 1 + 0.2 * abs(sin(t * PI * 5))) }); S.cyl(0, cy, 4.6, 24, 25, "brassL", { part: "tray" });
    if (st === "covered") { S.cyl(0, cy, 5, 25, 34, "calicoB", { part: "cover", prof: (t) => (t > 0.7 ? 1 - (t - 0.7) * 2.6 : 1 + 0.06 * sin(t * 20)), tex: (x, y, z) => (H(floor(x * 1.4), floor(z * 1.4)) > 0.75 ? { m: "linenW" } : null) }); return; }
    for (let i = 0; i < 12; i++) { const a = i * TAU / 12, x = cos(a) * 4.2, y = cy + sin(a) * 4.2; S.rod([x, y, 25], [x, y, 31], 0.18, "brassL", { part: "wire" + i }); S.rod([x, y, 31], [x * 0.2, cy + (y - cy) * 0.2, 35], 0.18, "brassL", { part: "dome" + i }); }
    S.torus(0, cy, 28, 4.2, 0.2, "z", "brassL", { part: "band" }); S.torus(0, cy, 36, 0.8, 0.25, "y", "brassL", { part: "ring" });
    const f = HOP.indexOf(st), bz = 28.6 + (f === 2 ? 0.8 : 0), bx = [0, -0.6, 0, 0.6][f] || 0;
    S.rod([-3, cy, 28], [3, cy, 28], 0.2, "walnut", { part: "perch" });
    S.ell(bx, cy, bz + 0.8, 1, 0.8, 0.9, "canaryY", { part: "bird", d: 3 }); S.ell(bx + 0.8, cy, bz + 1.6, 0.6, 0.6, 0.6, "canaryY", { part: "head", d: 3 }); S.rod([bx - 0.8, cy, bz + 0.6], [bx - 1.8, cy, bz + 0.2], 0.3, "canaryY", { part: "tail" });
  });
  if (!FH.PAL3.linenW) FH.PAL3.linenW = P.linenW;

  // ================================================================================================= REGISTER (both styles)
  const SIZED = { sf_cloth_check: { w: { def: 30, min: 10, max: 80, step: 2 }, d: { def: 20, min: 10, max: 40, step: 2 } }, sf_cloth_lace: { w: { def: 30, min: 10, max: 80, step: 2 }, d: { def: 20, min: 10, max: 40, step: 2 } }, sf_runner: { w: { def: 30, min: 10, max: 80, step: 2 } } };
  for (const [name, prm] of Object.entries(SIZED)) { const pc = FH.PIECES[name]; if (pc) { pc.params = prm; pc.remake = () => pc.build; } }
  function register(style) {
    if (!K.register(L, style)) return false;
    for (const [name, prm] of Object.entries(SIZED)) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) continue;
      const p0 = e.painter, defaults = Object.fromEntries(Object.entries(prm).map(([k, r]) => [k, r.def])), m = Object.assign(e.meta, { params: prm, caps: Object.assign({}, e.meta.caps, { params: true }) });
      I.register(style, name, (st, sty, rot, po) => { const was = CUR; CUR = Object.assign({}, defaults, po && po.params); try { return p0(st, sty, rot, po); } finally { CUR = was; } }, m);
    }
    return true;
  }
  if (root.document) { register("3d"); if (!register("2d")) { let n = 0; const t = setInterval(() => { if (register("2d") || ++n > 400) clearInterval(t); }, 50); } }
  V.LibSoft = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
