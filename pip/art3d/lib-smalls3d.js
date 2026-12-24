// Asset gaps, CATALOGUE B.8 (2026-10-05): more SMALL OBJECTS for tables, desks, counters, shelves and mantels, beside the W2
// libraries (lib-tableware / pantry / workbox / study / serving / personal / toys): the desk and its papers (the farm ledger,
// a hymnal, a school primer, a book with its ribbon, a book on a reading stand, sheet music, a pen box, an ink blotter, a
// seed catalogue, a picture postcard), the pantry (a cracker barrel, the flour / sugar / coffee / tea canister set, a salt
// crock, a jug of milk, a butter pat on its dish, a cake stand), the window sill and the parlour (a bud vase, an African
// violet, a Christmas cactus in bloom, a bunch of dried flowers), the sewing things (a thread box, a darning egg, a thimble,
// an embroidery hoop, a tape measure, pattern pages), the bench (a smoothing plane, a whetstone, a mallet) and GrandPip's
// tobacco tin. Models on the home library's voxel engine through the wave kit (art3d/lib-kit3d.js): 8 rotations (round
// things too: a label, a handle or a spout turns), free scale, recolour by region with presets, states, both styles (the 2D
// twin is registered from here). Scale (tools/house-interior.md §2): a table top 16, Pip ~30. Period (§14): the 1890s.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-smalls3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "smalls";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  const addPal = (o) => { for (const [k, r] of Object.entries(o)) if (r && !P[k]) P[k] = r; };   // (never over a ramp another library named)
  addPal({
    ledgerCloth: ["#c48a6a", "#9a5e44", "#704030", "#48261c"], ledgerSpine: ["#6a5250", "#463436", "#2e2226", "#1c1418"], hymnBlack: ["#5a5262", "#3a3242", "#26202e", "#16121c"],
    primerRed: ["#e88a74", "#c45e4a", "#923e34", "#5e2422"], ribbonRed: ["#f07a7a", "#c84a4a", "#9a3236", "#6a2026"], musicPaper: ["#fffbf0", "#f6efd8", "#dad0b2", "#aaa084"],
    inkBlue: ["#7a8ad8", "#4a5aa8", "#34407e", "#222a54"], blotGreen: ["#a8c08a", "#86a066", "#64804c", "#465a36"], catalogue: ["#ffd88a", "#f4b04a", "#c8842e", "#8a5a1a"],
    cardBlue: ["#b4d2ee", "#8ab0d8", "#6a8ec0", "#4a6a98"], barrelOak: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"], hoop: ["#9a9ca8", "#6e7080", "#4e5060", "#34343e"],
    cracker: ["#fff0c8", "#f2d896", "#d4b46a", "#9e8044"], canTin: ["#e6ecf2", "#b8c2cc", "#8a96a2", "#5c6672"], canRed: ["#e88070", "#c4523e", "#92362c", "#5e2018"],
    saltCrock: ["#fbf4e4", "#e8dcc0", "#c4b48e", "#8e7e5c"], milkJug: ["#fdfaf2", "#f0e8d6", "#d0c4a8", "#9e927a"], cakeIcing: ["#ffffff", "#fbf2ea", "#e8d4c8", "#b4a096"],
    cakeCrumb: ["#f6d49a", "#e0b06a", "#b88444", "#80582a"], violet: ["#d4a8f0", "#a070d0", "#7448a4", "#4a2c70"], cactusPink: ["#ffb0c8", "#f0708e", "#c04466", "#842c48"],
    succulent: ["#a6d884", "#6eae56", "#4c8442", "#305c2e"], terracotta: FH.PAL3.terracotta, driedRose: ["#e8b0a0", "#c08070", "#946052", "#643e36"],
    lavender: ["#c8b4e8", "#9a82c8", "#725ea0", "#4e3e74"], wheatG: ["#fbe6a2", "#e6c66e", "#c09a46", "#8a6c2c"], tape: ["#fff4c8", "#f2dc8a", "#cbb05a", "#93783a"],
    pattern: ["#fbf3e2", "#ecdcbc", "#cab890", "#9a8862"], whet: ["#9aa0aa", "#767c88", "#585e6a", "#3c4048"], tobaccoTin: ["#e8c060", "#c89a30", "#987020", "#644814"],
  });
  for (const [k, r] of Object.entries(P)) if (r && !FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "small objects" }, meta), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.55;
  const ink = (s, u, v) => FH.textInk && FH.textInk(s, u, v);
  const h = K.hash;
  // a book lying flat (as the study's: the page block, the boards, the spine toward the front); o.ribbon: a ribbon marker
  function book(S, x, y, z, w, d, hh, mat, part, o = {}) {
    const t = 0.45, add = (shape, m, opt) => S.add(o.ang ? S.turned(shape, "z", [x, y, z], o.ang) : shape, m, Object.assign({ part }, opt));
    add(Box(x - w / 2 + 0.3, x + w / 2 - 0.35, y - d / 2 + 0.35, y + d / 2 - 0.45, z + t, z + hh - t), "paper", { tex: (px, py, pz) => (floor(pz * 3) % 2 ? -0.08 : 0.08) });
    add(Box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, z + t), mat, { r: 0.15 });
    add(Box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z + hh - t, z + hh), mat, { r: 0.15, tex: o.cover ? (px, py, pz, n) => (top(n) ? o.cover(px - x, py - y) : null) : null });
    add(Box(x - w / 2, x + w / 2, y + d / 2 - 0.6, y + d / 2, z, z + hh), o.spine || mat, { r: 0.3, tex: (px, py, pz, n) => (n[1] > 0.5 && (abs(px - x - w * 0.3) < 0.35 || abs(px - x + w * 0.3) < 0.35) ? { m: "gilt" } : null) });
    if (o.ribbon) add(Box(x + w * 0.1, x + w * 0.1 + 1, y + d / 2 - 0.4, y + d / 2 + 2.6, z - 0.1, z + 0.7), "ribbonRed", { d: 2 });
  }
  // an open book's two leaves (pages curving up from the gutter), lines of print / columns on them
  function openBook(S, cy, w, d, mat, lines, o = {}) {
    for (const s of [-1, 1]) {
      S.add(S.turned(Box(s < 0 ? -w / 2 - 0.3 : 0, s < 0 ? 0 : w / 2 + 0.3, cy - d / 2 - 0.3, cy + d / 2 + 0.3, 0, 0.45), "y", [0, cy, 0], s * 0.08), mat, { part: "board" + s });
      S.fn([s < 0 ? -w / 2 : 0, cy - d / 2, 0.4, s < 0 ? 0 : w / 2, cy + d / 2, 2.4], (x, y, z) => { const u = abs(x) / (w / 2), hg = 0.6 + 1.4 * sin(min(1, u * 1.6) * PI / 2) - 0.5 * u * u; return max(max(abs(y - cy) - d / 2, s < 0 ? x : -x), max(abs(x) - w / 2, max(0.4 - z, z - hg))); }, o.paper || "paper", { part: "leaf" + s, tex: (x, y, z, n) => (top(n) ? lines(abs(x), y - cy, s) : floor(z * 3) % 2 ? -0.1 : 0.05) });
    }
  }

  // ================================================================================================= THE DESK
  // the farm ledger: a tall, narrow account book in brick-red cloth with a black leather spine and corners; closed / open
  // (ruled columns, Mom's figures in brown ink)
  def("st_ledger", { label: "Farm ledger (account book)", w: 12, d: 15, states: ["closed", "open"], h: 3, interact: { label: "Read the ledger" }, tags: ["ledger", "accounts", "book", "farm", "Mom", "figures", "desk"],
    regionMap: { ledgerCloth: "fabric", ledgerSpine: "fabric2", paper: "paper", ink: "detail", madder: "detail2" }, palettes: { "green cloth": { fabric: "#6e925e" }, "marbled": { fabric: "#8a6a9a" }, "brown calf": { fabric2: "#8a6040" } } }, (S, st) => {
    const cy = -7.5;
    if (st === "open") { openBook(S, cy, 22, 14, "ledgerCloth", (u, v, s) => (abs(v) > 6 || u < 0.8 || u > 10.2 ? null : (floor((v + 7) * 1.25) % 2 === 0 ? { m: "paper", a: -0.12 } : null) || (abs(u - 7.4) < 0.25 || abs(u - 8.8) < 0.25 ? { m: "madder", a: 0.1, d: 2 } : (u > 1.4 && u < 6.6 && h(floor(u * 1.4) * s, floor(v * 1.25)) > 0.45 && floor((v + 7) * 1.25) % 2 === 1 ? { m: "ink", a: 0.2 } : u > 7.6 && u < 10 && floor((v + 7) * 1.25) % 2 === 1 && h(floor(u * 2), floor(v * 1.25) + s) > 0.35 ? { m: "ink", a: 0.25 } : null)))); return; }
    book(S, 0, cy, 0, 10, 14, 2.6, "ledgerCloth", "ledger", { spine: "ledgerSpine", cover: (u, v) => (abs(u) > 4.2 && abs(v) > 6 ? { m: "ledgerSpine" } : abs(u) < 2.6 && abs(v + 1.6) < 1.2 ? { m: "paper", a: -0.05 } : null) });
  });
  if (!FH.PAL3.ink && K.PAL.ink) FH.PAL3.ink = K.PAL.ink;
  // the hymnal: a small black book, a gilt cross on its cover, gilt edges; closed / open (two columns of verses, a tune)
  def("st_hymnal", { label: "Hymnal", w: 7, d: 9, states: ["closed", "open"], h: 2, interact: { label: "Read the hymnal" }, tags: ["hymnal", "hymns", "church", "Sunday", "book", "songs"],
    regionMap: { hymnBlack: "fabric", gilt: "detail", paper: "paper", ink: "detail2" }, palettes: { "maroon": { fabric: "#7a3a3e" }, "navy": { fabric: "#3a4a78" } } }, (S, st) => {
    const cy = -4.5;
    if (st === "open") { openBook(S, cy, 13, 9, "hymnBlack", (u, v, s) => (abs(v) > 3.6 || u < 0.6 || u > 5.6 ? null : abs(v + 3) < 0.5 && s < 0 ? { m: "ink", a: 0.1, d: 2 } : floor((v + 4) * 1.4) % 2 === 0 && h(floor(u * 1.5), floor(v * 1.4) + s) > 0.3 ? { m: "paper", a: -0.38 } : null)); return; }
    book(S, 0, cy, 0, 6.4, 8.6, 1.8, "hymnBlack", "hymnal", { cover: (u, v) => ((abs(u) < 0.3 && abs(v + 0.6) < 2.2) || (abs(v + 1.4) < 0.3 && abs(u) < 1.3) ? { m: "gilt", d: 2 } : null) });
  });
  // the school primer (McGuffey's): buff boards, a red spine, a picture panel on the cover
  def("st_primer", { label: "School primer (reader)", w: 8, d: 10, states: ["closed", "open"], h: 2, interact: { label: "Read the primer" }, tags: ["primer", "reader", "school", "lessons", "McGuffey", "ABC", "book"],
    regionMap: { flax: "fabric", primerRed: "fabric2", paper: "paper", ink: "detail", picSky: "fixed" }, palettes: { "green spine": { fabric2: "#5e8a5a" }, "grey boards": { fabric: "#b4b0a8" } } }, (S, st) => {
    const cy = -5;
    if (st === "open") { openBook(S, cy, 14, 10, "flax", (u, v, s) => (abs(v) > 4 || u < 0.8 || u > 6 ? null : s < 0 && v < 0 && v > -3.6 && u > 1.6 && u < 5.2 ? (v < -1.8 ? { m: "cardBlue", a: 0.1 } : { m: "succulent", a: 0 }) : floor((v + 4) * 1.4) % 2 === 0 && h(floor(u * 1.3), floor(v * 1.4) + s) > 0.35 ? { m: "paper", a: -0.38 } : null)); return; }
    book(S, 0, cy, 0, 7.4, 9.6, 1.8, "flax", "primer", { spine: "primerRed", cover: (u, v) => (abs(u) < 2.4 && v > -3.6 && v < 0 ? (v < -2 ? { m: "cardBlue" } : { m: "succulent", a: -0.05 }) : abs(v - 1.8) < 0.3 && abs(u) < 2.6 ? { m: "ink", d: 2 } : null) });
  });
  // a book with a ribbon marker trailing from its pages (a novel left half-read)
  def("st_book_ribbon", { label: "Book with a ribbon marker", w: 8, d: 10, h: 2, tags: ["book", "ribbon", "bookmark", "novel", "reading"], regionMap: { bookGreen: "fabric", ribbonRed: "fabric2", paper: "paper", gilt: "detail" },
    palettes: { "red cloth": { fabric: "#a84a3c" }, "blue cloth": { fabric: "#5a70a0" }, "gold ribbon": { fabric2: "#e0aa4a" } } }, (S) => { book(S, 0, -5.4, 0, 7.4, 9.4, 2, "bookGreen", "book", { ribbon: true, ang: 0.08 }); });
  // a book open on a little oak reading stand (a lectern for the table: the Bible's, or a big dictionary)
  def("st_book_stand", { label: "Book on a reading stand", w: 13, d: 10, states: ["open", "closed"], h: 9, interact: { label: "Read" }, tags: ["book stand", "lectern", "Bible", "dictionary", "reading", "parlour"],
    regionMap: { oak: "wood", hymnBlack: "fabric", paper: "paper", ink: "detail", ribbonRed: "fabric2" }, palettes: { "walnut": { wood: "#84502e" }, "red book": { fabric: "#a84a3c" } } }, (S, st) => {
    const cy = -5, ang = -0.62;
    S.box(-5, 5, cy - 4, cy + 4, 0, 1, "oak", { part: "base", r: 0.3 }); S.box(-0.8, 0.8, cy - 1, cy + 1, 1, 4.6, "oak", { part: "post" });
    const desk = (shape, m, o) => S.add(S.turned(shape, "x", [0, cy, 5], ang), m, o);
    desk(Box(-6, 6, cy - 4, cy + 4, 4.4, 5), "oak", { part: "desk" }); desk(Box(-6, 6, cy + 3.6, cy + 4.4, 5, 6), "oak", { part: "lip" });
    if (st === "open") for (const s of [-1, 1]) desk(K.shapes.Fn([s < 0 ? -5.6 : 0, cy - 3.6, 5, s < 0 ? 0 : 5.6, cy + 3.4, 7], (x, y, z) => { const u = abs(x) / 5.6, hg = 5.4 + 1.2 * sin(min(1, u * 1.6) * PI / 2); return max(max(abs(y - cy + 0.1) - 3.5, s < 0 ? x : -x), max(abs(x) - 5.6, max(5 - z, z - hg))); }), "paper", { part: "leaf" + s, tex: (x, y, z, n) => (n[2] > 0.3 && abs(x) > 0.8 && abs(x) < 5 && floor((y - cy) * 1.3 + 9) % 2 === 0 && h(floor(x * 1.4), floor(y * 1.3)) > 0.3 ? { m: "paper", a: -0.38 } : null) });
    else desk(Box(-4.4, 4.4, cy - 3.4, cy + 3.4, 5, 7), "hymnBlack", { part: "book", tex: (x, y, z, n) => (n[2] > 0.3 && abs(x) < 0.3 ? { m: "gilt" } : null) });
    desk(Box(-0.3, 0.3, cy + 3.4, cy + 6, 5, 5.3), "ribbonRed", { part: "ribbon", d: 2 });
  });
  // sheet music: a few loose sheets of a tune (staves and notes), the top one curling; or rolled and tied
  def("st_sheet_music", { label: "Sheet music", w: 12, d: 10, states: ["loose", "rolled"], h: 2, interact: { label: "Read the music" }, tags: ["sheet music", "music", "tune", "song", "piano", "fiddle", "Homestead Hoedown"],
    regionMap: { musicPaper: "paper", ink: "detail", ribbonRed: "fabric" }, palettes: { "old paper": { paper: "#ecdcb4" }, "blue ribbon": { fabric: "#5a70a0" } } }, (S, st) => {
    const cy = -5;
    if (st === "rolled") { S.cylX(cy, 1.6, 1.6, -5.5, 5.5, "musicPaper", { part: "roll", tex: (x, y, z, n) => (n[0] > 0.6 ? (hypot(y - cy, z - 1.6) % 0.8 < 0.3 ? -0.2 : null) : null) }); S.cylX(cy, 1.6, 1.8, -0.6, 0.6, "ribbonRed", { part: "ribbon" }); return; }
    const staff = (x0, y0) => (x, y) => { const u = x - x0, v = y - y0; if (u < 0.6 || u > 8.4 || v < 0.8 || v > 10.2) return null; const r = (v - 0.8) % 2.4; if (r < 1.5 && floor(r * 3.4) % 1 === 0 && (r * 3.4) % 1 < 0.35) return { m: "ink", a: 0.4 }; if (r < 1.5 && h(floor(u * 1.2), floor(v / 2.4)) > 0.6 && abs(((u * 1.2) % 1) - 0.5) < 0.35 && abs(r - (h(floor(u), 2) * 1.4)) < 0.4) return { m: "ink", a: -0.1, d: 2 }; return null; };
    [[-1.2, -0.12, 0], [0.8, 0.1, 0.3], [0, 0.02, 0.6]].forEach(([dx, a, z], i) => S.add(S.turned(Box(-4.5 + dx, 4.5 + dx, cy - 5.6, cy + 5.6, z, z + 0.3), "z", [dx, cy, z], a), "musicPaper", { part: "sh" + i, flat: true, a: 0.6, tex: (x, y, zz, n) => (top(n) && i === 2 ? staff(-4.5, cy - 5.6)(x, y) : null) }));
  });
  // the pen box: a little walnut box with a sliding lid half open, two dip pens, a pencil and spare nibs inside
  def("st_pen_box", { label: "Pen box", w: 12, d: 5, states: ["open", "closed"], h: 3, tags: ["pen box", "pens", "nibs", "pencil", "desk", "writing"], regionMap: { walnut: "wood", steel: "metal", maple: "contents", ink: "detail" },
    palettes: { "papier-mache": { wood: "#3a3036" }, "pine": { wood: "#d4a670" } } }, (S, st) => {
    const cy = -2.5, open = st === "open";
    S.box(-6, 6, cy - 2.5, cy + 2.5, 0, 2.4, "walnut", { part: "box", cut: [Box(-5.4, 5.4, cy - 1.9, cy + 1.9, 0.6, 3)], tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - 1.6) < 0.25 ? -0.25 : null) });
    S.box(open ? -1.6 : -5.9, open ? 9.4 : 5.9, cy - 2.3, cy + 2.3, 2.4, 2.9, "walnut", { part: "lid", grain: "x", tex: (x, y, z, n) => (top(n) && abs(x - (open ? 8 : 4.6)) < 0.4 ? -0.3 : null) });
    if (open) { S.rod([-5, cy - 0.9, 1.4], [3.6, cy - 0.5, 1.4], 0.4, "walnut", { part: "pen1" }); S.rod([3.6, cy - 0.5, 1.4], [4.8, cy - 0.45, 1.3], 0.3, "steel", { part: "nib1", d: 3 }); S.rod([-5, cy + 0.8, 1.3], [4.2, cy + 1, 1.3], 0.4, "maple", { part: "pencil", tex: (x) => (x > 3.6 ? { m: "ink" } : null) }); for (let i = 0; i < 3; i++) S.box(-5 + i * 0.9, -4.6 + i * 0.9, cy + 1.6, cy + 1.8, 0.7, 0.9, "steel", { part: "nib" + i, d: 2 }); }
  });
  // the ink blotter: a desk pad of green blotting paper in leather corners (inky blots on it) and a rocker blotter with a
  // brass knob
  def("st_ink_blotter", { label: "Ink blotter (pad and rocker)", w: 18, d: 12, h: 4, tags: ["blotter", "ink", "desk", "writing", "rocker blotter"], regionMap: { blotGreen: "fabric", leather: "fabric2", walnut: "wood", brass: "metal", ink: "detail" },
    palettes: { "pink blotting paper": { fabric: "#eeaabc" }, "white": { fabric: "#f2ead2" } } }, (S) => {
    const cy = -6;
    S.box(-8.5, 8.5, cy - 6, cy + 6, 0, 0.5, "blotGreen", { part: "pad", flat: true, a: 0.55, tex: (x, y) => (h(floor(x), floor(y)) > 0.97 || hypot(x + 3, y - cy - 1) < 0.8 || hypot(x - 4, y - cy + 2.6) < 0.6 ? { m: "ink", a: 0.2 } : floor((x + y) * 0.8) % 7 === 0 ? -0.12 : null) });
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) S.fn([sx * 8.6 - 3, cy + sy * 6 - 3, 0, sx * 8.6 + 3, cy + sy * 6 + 3, 0.8], (x, y, z) => max(max(abs(x - sx * 8.6) - 2.6, abs(y - cy - sy * 6) - 2.6), max(-sx * (x - sx * 8.6) - sy * (y - cy - sy * 6) - 1.4 + 1.4, max(-z, z - 0.75))), "leather", { part: "corner" + sx + sy });
    const rx = 3.4, ry = cy + 1;
    S.fn([rx - 3.6, ry - 1.8, 0.5, rx + 3.6, ry + 1.8, 2.8], (x, y, z) => max(hypot(x - rx, z - 4.6) - 4 * 1.05 + 0, max(abs(y - ry) - 1.6, max(abs(x - rx) - 3.4, z - 2.4))), "blotGreen", { part: "rocker", tex: (x, y, z, n) => (n[2] < 0.4 ? -0.1 : null) });
    S.box(rx - 3, rx + 3, ry - 1.4, ry + 1.4, 2.2, 3, "walnut", { part: "rockertop", r: 0.4 }); S.ell(rx, ry, 3.6, 0.7, 0.7, 0.8, "brass", { part: "knob", d: 3 });
  });
  // the seed catalogue: a fat booklet with a bright cover (a giant pumpkin and a cabbage), dog-eared; closed / open (rows of
  // pictured vegetables and prices)
  def("st_seed_catalogue", { label: "Seed catalogue", w: 9, d: 11, states: ["closed", "open"], h: 1, interact: { label: "Read the seed catalogue" }, tags: ["seed catalogue", "seeds", "garden", "Burpee", "pumpkins", "booklet", "mail order"],
    regionMap: { catalogue: "paper", paper: "paper2", picGrass: "fixed", picRed: "fixed", greens: "contents", ink: "detail" }, palettes: { "green cover": { paper: "#a8d07a" }, "rose cover": { paper: "#eeaabc" } } }, (S, st) => {
    const cy = -5.5;
    const cover = (x, y) => { const u = x, v = y - cy; if (hypot(u + 0.8, v + 0.4) < 2.6) return { m: "pumpkinOr", a: hypot(u + 1.6, v + 1.2) < 1 ? 0.25 : 0 }; if (hypot(u - 2.2, v - 1.6) < 1.7) return { m: "greens", a: 0.1 }; if (abs(v + 4) < 0.5 && abs(u) < 3.4) return { m: "ink", a: 0.2, d: 2 }; return null; };
    if (st === "open") { openBook(S, cy, 16, 11, "catalogue", (u, v, s) => { if (abs(v) > 4.6 || u < 0.6 || u > 7.4) return null; const cell = floor((v + 4.6) / 3), r = (v + 4.6) % 3; if (r < 2.2 && u > 0.8 && u < 3.2) return { m: ["pumpkinOr", "greens", "apple", "carrotOr"][(cell + (s > 0 ? 2 : 0)) % 4], a: 0.1 }; return r < 2.2 && u > 3.6 && floor(r * 2) % 2 === 0 && h(floor(u * 1.4), cell + s) > 0.3 ? { m: "ink", a: 0.3 } : null; }); return; }
    S.add(S.turned(Box(-4.4, 4.4, cy - 5.4, cy + 5.4, 0, 0.8), "z", [0, cy, 0], 0.06), "paper", { part: "pages", tex: (x, y, z, n) => (floor(z * 3) % 2 ? -0.08 : 0.06) });
    S.add(S.turned(Box(-4.5, 4.5, cy - 5.5, cy + 5.5, 0.8, 1.6), "z", [0, cy, 0], 0.06), "catalogue", { part: "cover", flat: true, a: 0.6, tex: (x, y, z, n) => (top(n) ? cover(x, y) : null) });
  });
  for (const [k, r] of Object.entries({ pumpkinOr: ["#ffc070", "#f0902e", "#c0661c", "#844012"], carrotOr: ["#ffb070", "#f08030", "#c05a1e", "#843a12"] })) { if (!P[k]) P[k] = r; if (!FH.PAL3[k]) FH.PAL3[k] = r; }
  // a picture postcard (a view of the Kansas wheat; on the back, Aunt Hattie's hand and a stamp); lying / propped against
  // something on a shelf or the mantel
  def("st_postcard", { label: "Picture postcard", w: 7, d: 5, states: ["lying", "propped", "back"], h: 1, interact: { label: "Read the postcard" }, tags: ["postcard", "card", "mail", "Aunt Hattie", "Kansas", "picture"],
    regionMap: { musicPaper: "paper", picSky: "fixed", wheatG: "fixed", ink: "detail", ribbonRed: "detail2" }, palettes: { "old paper": { paper: "#ecdcb4" } } }, (S, st) => {
    const cy = -2.5, pic = (u, v) => (v < 0.5 ? { m: "picSky", a: 0.2 - v * 0.3 } : { m: "wheatG", a: floor(u * 12 + v * 4) % 2 ? 0.1 : -0.08 });
    const back = (u, v) => (u > 0.72 && u < 0.92 && v > 0.08 && v < 0.32 ? { m: "ribbonRed", d: 2 } : abs(u - 0.5) < 0.02 ? { m: "ink", a: 0.4 } : u < 0.46 && v > 0.15 && floor(v * 8) % 2 === 0 && h(floor(u * 20), floor(v * 8)) > 0.3 ? { m: "ink", a: 0.3 } : null);
    if (st === "propped") { S.add(S.turned(Box(-3.4, 3.4, cy - 0.15, cy + 0.15, 0, 5), "x", [0, cy, 0], -0.3), "musicPaper", { part: "card", tex: (x, y, z, n) => (n[1] > 0.3 ? pic((x + 3.4) / 6.8, 1 - z / 4.8) || null : null) }); return; }
    S.box(-3.4, 3.4, cy - 2.4, cy + 2.4, 0, 0.7, "musicPaper", { part: "card", flat: true, a: 0.6, tex: (x, y, z, n) => (top(n) ? (st === "back" ? back((x + 3.4) / 6.8, (y - cy + 2.4) / 4.8) : abs(x) > 3 || abs(y - cy) > 2 ? null : pic((x + 3) / 6, (y - cy + 2) / 4)) : null) });
  });
  for (const k of ["picSky", "picRed", "picGrass"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= THE PANTRY
  // the cracker barrel (the small store kind for the counter): oak staves, iron hoops, a lid; closed / open (crackers heaped)
  def("pn_cracker_barrel", { label: "Cracker barrel (small)", w: 10, d: 10, states: ["closed", "open"], h: 12, tags: ["cracker barrel", "crackers", "barrel", "store", "pantry", "counter"], regionMap: { barrelOak: "wood", iron: "metal", cracker: "contents", madder: "detail" },
    palettes: { "dark oak": { wood: "#8a5a30" }, "painted red": { wood: "#b05a46" } } }, (S, st) => {
    const cy = -5, open = st === "open", prof = (t) => 0.88 + 0.12 * sin(t * PI);
    S.cyl(0, cy, 4.4, 0, 10, "barrelOak", { part: "barrel", prof, cut: open ? [K.shapes.Cyl(0, cy, 3.6, 3.6, 9, 12)] : null, tex: (x, y, z, n) => {
      if (abs(z - 1.6) < 0.5 || abs(z - 8.4) < 0.5) return { m: "iron", a: n[2] > 0.5 ? 0.2 : 0 };
      if (n[1] > 0.4 && abs(z - 5) < 1.4 && abs(x) < 2.6) return abs(z - 5) < 0.9 && ink("CRACKERS", (x + 2.6) * 3.2, (5.8 - z) * 2.4) ? { m: "madder", d: 2 } : { m: "musicPaper", a: 0.05 };
      return floor((atan2(y - cy, x) / TAU) * 18) % 2 ? null : -0.15; } });
    if (open) { for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (i % 3) * 1.1; S.cyl(cos(a) * r, cy + sin(a) * r, 1.3, 8.6 + (i % 2) * 0.6, 9.2 + (i % 2) * 0.6, "cracker", { part: "c" + i, tex: (x, y, z, n) => (top(n) && h(floor(x * 3), floor(y * 3)) > 0.82 ? -0.3 : null) }); } S.add(S.turned(K.shapes.Cyl(5.6, cy, 4.2, 4.2, 0, 0.6), "y", [4.4, cy, 0], 0.15), "barrelOak", { part: "lid" }); }
    else { S.cyl(0, cy, 4.3, 10, 10.7, "barrelOak", { part: "lid", tex: (x, y, z, n) => (top(n) && abs(x) % 2.2 < 0.3 ? -0.2 : null) }); S.box(-1.6, 1.6, cy - 0.5, cy + 0.5, 10.7, 11.6, "barrelOak", { part: "handle", r: 0.3 }); }
  });
  if (!FH.PAL3.musicPaper) FH.PAL3.musicPaper = P.musicPaper;
  // the canister set: four lacquered tins graded by size, FLOUR / SUGAR / COFFEE / TEA in gilt on red bands, lids with knobs
  const CANS = [["FLOUR", 3.4, 9], ["SUGAR", 3, 7.6], ["COFFEE", 2.6, 6.6], ["TEA", 2.2, 5.6]];
  def("pn_canisters", { label: "Canister set (flour, sugar, coffee, tea)", w: 24, d: 8, h: 10, tags: ["canisters", "flour", "sugar", "coffee", "tea", "tins", "kitchen", "counter"], regionMap: { canTin: "metal", canRed: "paint", gilt: "detail" },
    palettes: { "black japanned": { metal: "#3c3440", paint: "#a8402e" }, "green bands": { paint: "#5e8a5a" }, "blue bands": { paint: "#4a6aa8" } } }, (S) => {
    let x = -11;
    for (const [word, r, hh] of CANS) {
      const cx = x + r, cy = -4;
      S.cyl(cx, cy, r, 0, hh, "canTin", { part: word, tex: (px, py, pz, n, C1) => {
        if (n[1] > 0.35 && pz > hh * 0.3 && pz < hh * 0.72) { const tw = word.length * 4 - 1, u = (px - cx + tw / 6) * 3, v = (hh * 0.62 - pz) * 2.2; return ink(word, u, v) && n[1] > 0.6 ? { m: "gilt", d: 3 } : { m: "canRed", a: 0.05 }; }
        return K.gloss(C1, n, 0.25); } });
      S.cyl(cx, cy, r + 0.2, hh, hh + 0.8, "canTin", { part: word + "lid" }); S.ell(cx, cy, hh + 1.2, 0.7, 0.7, 0.5, "canRed", { part: word + "knob", d: 2 });
      x += 2 * r + 0.5;
    }
  });
  // a salt crock (a stoneware crock with a wooden lid, SALT in cobalt) for by the stove
  def("pn_salt_crock", { label: "Salt crock", w: 8, d: 8, states: ["lidded", "open"], h: 8, tags: ["salt", "crock", "stoneware", "kitchen", "stove"], regionMap: { saltCrock: "ceramic", cobalt: "detail", oak: "wood", salt: "contents" },
    palettes: { "brown glaze": { ceramic: "#9a5e30" }, "yellowware": { ceramic: "#ecc674" } } }, (S, st) => {
    const cy = -4;
    K.vessel(S, 0, cy, 3.4, 0, 6, "saltCrock", { t: 0.6, part: "crock", gloss: 0.15, prof: (t) => 0.9 + 0.1 * sin(t * PI), tex: (x, y, z, n) => (n[1] > 0.5 && z > 2 && z < 4.6 && ink("SALT", (x + 3.6) * 1.3, (4.4 - z) * 2) ? { m: "cobalt", d: 3 } : null) });
    if (st === "lidded") { S.cyl(0, cy, 3.3, 6, 6.6, "oak", { part: "lid" }); S.ell(0, cy, 7, 0.8, 0.8, 0.5, "oak", { part: "knob", d: 2 }); }
    else S.cyl(0, cy, 2.8, 4, 5.2, "salt", { part: "salt", tex: (x, y, z, n) => (top(n) && h(floor(x * 3), floor(y * 3)) > 0.8 ? -0.2 : null) });
  });
  // a jug of milk (a stoneware jug, a beaded cloth over its mouth against the flies) / uncovered (the milk showing)
  def("pn_milk_jug", { label: "Jug of milk", w: 7, d: 7, states: ["covered", "open"], h: 10, tags: ["milk", "jug", "dairy", "pantry", "breakfast"], regionMap: { milkJug: "ceramic", cobalt: "detail", milk: "contents", linen: "linen", beads: "linen2" },
    palettes: { "blue band": { ceramic: "#c6d6ee" }, "brown jug": { ceramic: "#b07e52" } } }, (S, st) => {
    const cy = -3.5;
    K.vessel(S, 0, cy, 2.9, 0, 8, "milkJug", { t: 0.5, part: "jug", gloss: 0.2, prof: (t) => (t < 0.7 ? 0.85 + 0.15 * sin(t / 0.7 * PI) : 0.85 - (t - 0.7) * 0.6), tex: (x, y, z) => (abs(z - 6) < 0.35 ? { m: "cobalt", d: 2 } : null) });
    S.torus(2.6, cy, 5, 1.7, 0.4, "y", "milkJug", { part: "handle", clip: [Box(2.6, 6, cy - 2, cy + 2, 0, 10)] });
    S.add(S.turned(Box(-0.6, 0.6, cy - 3.2, cy - 2.2, 7.2, 8.2), "x", [0, cy - 2.6, 7.6], 0.4), "milkJug", { part: "lip" });
    if (st === "covered") { S.cyl(0, cy, 2.6, 8, 8.5, "linen", { part: "cloth", prof: (t) => 1 + t * 0.2 }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; S.ell(cos(a) * 3.1, cy + sin(a) * 3.1, 7.1, 0.4, 0.4, 0.4, "beads", { part: "bead" + i, d: 3 }); } }
    else S.cyl(0, cy, 2.1, 7.2, 7.6, "milk", { part: "milk", flat: true, a: 0.6 });
  });
  if (!FH.PAL3.beads) FH.PAL3.beads = P.beads = ["#a8c4f4", "#6a8ed8", "#4a66a8", "#2e4274"];
  // a butter pat on a dish: a molded print of butter (a wheat sheaf pressed in it) on a little ironstone plate, a knife
  def("pn_butter_pat", { label: "Butter pat (on its dish)", w: 9, d: 7, h: 3, tags: ["butter", "pat", "butter print", "dish", "table", "dairy"], regionMap: { ironstone: "ceramic", butter: "contents", steel: "metal" },
    palettes: { "pale butter": { contents: "#fff6c0" } } }, (S) => {
    const cy = -3.5;
    S.cyl(0, cy, 4, 0, 1.1, "ironstone", { part: "dish", ry: 3.2, tex: (x, y, z, n) => (n[2] > 0.5 && hypot(x / 4, (y - cy) / 3.2) > 0.8 ? 0.2 : null) });
    S.cyl(-0.4, cy, 2.2, 0.7, 2.4, "butter", { part: "pat", tex: (x, y, z, n) => (top(n) && (abs(x + 0.4) < 0.25 || abs((x + 0.4) - (y - cy) * 0.6) < 0.25 && abs(y - cy) < 1.2) ? -0.25 : null) });
    S.rod([1.4, cy + 2, 0.9], [4.8, cy + 0.6, 0.9], 0.3, "steel", { part: "knife", d: 2 });
  });
  // a cake stand: a footed pressed-glass stand with a layer cake on it (whole / cut: a slice gone)
  def("tw_cake_stand", { label: "Cake stand (with a cake)", w: 12, d: 12, states: ["whole", "cut", "empty"], h: 12, tags: ["cake", "cake stand", "layer cake", "birthday", "pressed glass", "dessert"],
    regionMap: { glass: "glass", cakeIcing: "contents", cakeCrumb: "contents2", jam: "contents3" }, palettes: { "chocolate": { contents: "#7a4a32" }, "milk glass stand": { glass: "#f4f2ec" }, "strawberry": { contents: "#f6b4bc", contents3: "#e04a4a" } } }, (S, st) => {
    const cy = -6;
    S.cyl(0, cy, 2.6, 0, 0.8, "glass", { part: "foot", a: 0.55 }); S.cyl(0, cy, 0.9, 0.8, 4, "glass", { part: "stem", a: 0.55, prof: (t) => (abs(t - 0.5) < 0.2 ? 1.5 : 1) });
    S.cyl(0, cy, 5.6, 4, 4.8, "glass", { part: "plate", a: 0.55, tex: (x, y, z, n) => (abs(hypot(x, y - cy) - 5) < 0.4 ? 0.25 : null) });
    if (st === "empty") return;
    const cutAway = st === "cut" ? [K.shapes.Fn([0, cy - 5, 4, 5, cy, 12], (x, y, z) => max(-x, max(y - cy, -(x * 0.45) - (y - cy))))] : null;
    S.cyl(0, cy, 4.2, 4.8, 9.8, "cakeIcing", { part: "cake", cut: cutAway, tex: (x, y, z, n) => { if (top(n)) return hypot(x, y - cy) > 3.6 && floor(atan2(y - cy, x) * 3) % 2 ? 0.2 : null; if (n[2] < 0.3 && abs(z - 7.3) < 0.5) return { m: "jam", d: 2 }; if (n[2] < 0.3 && st === "cut" && (abs(n[0]) > 0.6 || n[1] < -0.3)) return { m: "cakeCrumb" }; return null; } });
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; if (st === "cut" && cos(a) > 0 && sin(a) < 0) continue; S.ell(cos(a) * 3, cy + sin(a) * 3, 10.2, 0.6, 0.6, 0.6, "jam", { part: "cherry" + i, d: 3 }); }
  });
  if (!FH.PAL3.jam && P.jam) FH.PAL3.jam = P.jam;

  // ================================================================================================= THE SILL AND THE PARLOUR
  // a bud vase (a slender glass) with one rose / a daisy / a sprig of lavender
  def("st_bud_vase", { label: "Bud vase", w: 4, d: 4, states: ["rose", "daisy", "lavender"], h: 12, tags: ["vase", "bud vase", "flower", "rose", "daisy", "lavender", "windowsill"], regionMap: { glass: "glass", rose: "flower", daisy: "flower", lavender: "flower", leaf: "leaf", water: "contents" },
    palettes: { "cranberry glass": { glass: "#d45a78" }, "blue glass": { glass: "#7a98d0" }, "yellow rose": { flower: "#f6d84a" } } }, (S, st) => {
    const cy = -2;
    S.cyl(0, cy, 1.4, 0, 6, "glass", { part: "vase", a: 0.55, prof: (t) => (t < 0.25 ? 1 : t < 0.8 ? 0.5 : 0.5 + (t - 0.8) * 1.6) });
    S.rod([0, cy, 3], [0.4, cy, 10], 0.25, "leaf", { part: "stem" }); S.ell(-0.8, cy, 8, 1, 0.4, 0.5, "leaf", { part: "leaf", d: 2 });
    if (st === "rose") S.ell(0.4, cy, 10.6, 1.2, 1.1, 1.2, "rose", { part: "bloom", tex: (x, y, z, n) => (floor(atan2(z - 10.6, x - 0.4) * 2 + hypot(x - 0.4, z - 10.6) * 2) % 2 ? -0.2 : 0.1) });
    else if (st === "daisy") { for (let i = 0; i < 8; i++) { const a = i * TAU / 8; S.ell(0.4 + cos(a) * 1.1, cy + 0.3, 10.4 + sin(a) * 1.1, 0.5, 0.3, 0.5, "daisy", { part: "petal" + i, d: 2 }); } S.ell(0.4, cy + 0.5, 10.4, 0.6, 0.4, 0.6, "butter", { part: "eye", d: 3 }); }
    else for (let i = 0; i < 5; i++) S.ell(0.4 + i * 0.12, cy, 9 + i * 0.7, 0.5, 0.45, 0.45, "lavender", { part: "bud" + i, d: 2 });
  });
  for (const k of ["rose", "daisy", "butter"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // an African violet in a clay pot on its saucer (the velvet leaves in a rosette, purple flowers in the middle)
  def("st_violet", { label: "African violet (potted)", w: 8, d: 8, states: ["blooming", "leaves"], h: 7, tags: ["African violet", "plant", "flowers", "windowsill", "pot", "parlour"], regionMap: { terracotta: "ceramic", succulent: "leaf", violet: "flower", soil: "contents" },
    palettes: { "pink flowers": { flower: "#f0708e" }, "white flowers": { flower: "#f6f0e8" }, "glazed pot": { ceramic: "#7a98d0" } } }, (S, st) => {
    const cy = -4;
    S.cyl(0, cy, 3.4, 0, 0.6, "terracotta", { part: "saucer" }); K.vessel(S, 0, cy, 2.6, 0.6, 3.8, "terracotta", { t: 0.4, part: "pot", prof: (t) => 0.8 + 0.2 * t });
    for (let i = 0; i < 9; i++) { const a = i * TAU / 9, r = 2.4; S.ell(cos(a) * r, cy + sin(a) * r, 4.2, 1.5, 1.2, 0.6, "succulent", { part: "leaf" + i, tex: (x, y, z, n, c) => K.gloss(c, n, 0.15) }); }
    if (st === "blooming") for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.4, r = 0.9; S.ell(cos(a) * r, cy + sin(a) * r, 5.4 + (i % 2) * 0.4, 0.8, 0.8, 0.6, "violet", { part: "fl" + i, d: 2, tex: (x, y, z) => (hypot(x - cos(a) * r, y - cy - sin(a) * r) < 0.3 ? { m: "butter" } : null) }); }
  });
  // a Christmas cactus in a clay pot: its segmented stems arching over the rim, pink flowers at the tips (in bloom / green)
  def("st_cactus", { label: "Christmas cactus", w: 10, d: 9, states: ["blooming", "green"], h: 9, tags: ["Christmas cactus", "cactus", "plant", "pink flowers", "windowsill", "winter"], regionMap: { terracotta: "ceramic", succulent: "leaf", cactusPink: "flower" },
    palettes: { "red flowers": { flower: "#d4584c" }, "white flowers": { flower: "#fbf2ea" } } }, (S, st) => {
    const cy = -4.5;
    K.vessel(S, 0, cy, 2.8, 0, 4, "terracotta", { t: 0.4, part: "pot", prof: (t) => 0.8 + 0.2 * t, tex: (x, y, z) => (abs(z - 3.4) < 0.4 ? 0.15 : null) });
    for (let k = 0; k < 6; k++) {
      const a = k * TAU / 6 + 0.2; let px = 0, py = cy, pz = 4;
      for (let j = 0; j < 4; j++) { const r = 1.2 + j * 0.9, nx = cos(a) * r, ny = cy + sin(a) * r * 0.8, nz = 4.6 + j * 0.9 - j * j * 0.35; S.add(S.turned(Box(-0.9, 0.9, -0.3, 0.3, -0.5, 0.5), "z", [0, 0, 0], a), "succulent", { part: "seg" + k + j }); S.ell(nx, ny, nz, 0.9, 0.9, 0.5, "succulent", { part: "seg" + k + j, tex: (x, y, z, n, c) => K.gloss(c, n, 0.12) }); px = nx; py = ny; pz = nz; }
      if (st === "blooming" && k % 2 === 0) { S.ell(px * 1.15, cy + (py - cy) * 1.15, pz - 0.3, 0.7, 0.7, 1, "cactusPink", { part: "fl" + k, d: 2 }); S.rod([px * 1.15, cy + (py - cy) * 1.15, pz - 1], [px * 1.3, cy + (py - cy) * 1.3, pz - 2], 0.3, "cactusPink", { part: "fl" + k }); }
    }
  });
  // a bunch of dried flowers (roses, lavender, wheat) in a stoneware crock / tied and lying
  def("st_dried_flowers", { label: "Dried flowers", w: 8, d: 7, states: ["crock", "tied"], h: 12, tags: ["dried flowers", "lavender", "roses", "wheat", "everlasting", "crock", "keepsake"], regionMap: { crock: "ceramic", driedRose: "flower", lavender: "flower2", wheatG: "flower3", wilt: "leaf", linen: "linen" },
    palettes: { "blue crock": { ceramic: "#8aa6d0" }, "bright": { flower: "#d4584c", flower2: "#9a82c8" } } }, (S, st) => {
    const cy = -3.5, lying = st === "tied";
    const stem = (x, y, z, x2, y2, z2, m, kind, i) => { S.rod([x, y, z], [x2, y2, z2], 0.22, "wilt", { part: "st" + i }); if (kind === "rose") S.ell(x2, y2, z2, 0.8, 0.8, 0.8, m, { part: "fl" + i, d: 2 }); else for (let j = 0; j < 4; j++) { const t = 1 - j * 0.12; S.ell(x + (x2 - x) * t, y + (y2 - y) * t, z + (z2 - z) * t, 0.4, 0.4, 0.5, m, { part: "fl" + i, d: 2 }); } };
    const kinds = [["driedRose", "rose"], ["lavender", "spike"], ["wheatG", "spike"], ["driedRose", "rose"], ["lavender", "spike"], ["wheatG", "spike"], ["driedRose", "rose"]];
    if (!lying) { K.vessel(S, 0, cy, 2.4, 0, 4.4, "crock", { t: 0.5, part: "crock", gloss: 0.12 }); kinds.forEach(([m, k], i) => { const a = (i / kinds.length) * TAU, sp = 0.6 + (i % 3) * 0.5; stem(cos(a) * 0.4, cy + sin(a) * 0.4, 2, cos(a) * sp * 2.2, cy + sin(a) * sp * 1.2, 9 + (i % 3) * 1.4, m, k, i); }); }
    else { kinds.forEach(([m, k], i) => { const dy = (i - 3) * 0.5; stem(-4, cy + dy * 0.3, 0.5, 3.6, cy + dy, 0.6 + (i % 2) * 0.5, m, k, i); }); S.box(-1.6, -0.6, cy - 1.4, cy + 1.4, 0, 1.4, "linen", { part: "tie", r: 0.3 }); }
  });
  for (const k of ["crock", "wilt", "linen"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= SEWING
  // the thread box: a walnut box with a lid propped open, rows of spools, a velvet pincushion lid
  def("wb_thread_box", { label: "Thread box", w: 10, d: 7, states: ["open", "closed"], h: 6, tags: ["thread", "spools", "sewing", "box", "mending"], regionMap: { walnut: "wood", thread: "fabric", yarnBlue: "fabric2", linen: "fabric3", plum: "fabric4", maple: "contents" },
    palettes: { "papier-mache": { wood: "#3a3036" }, "pine": { wood: "#d4a670" } } }, (S, st) => {
    const cy = -3.5, open = st === "open";
    S.box(-5, 5, cy - 3.5, cy + 3.5, 0, 3, "walnut", { part: "box", cut: open ? [Box(-4.4, 4.4, cy - 2.9, cy + 2.9, 0.6, 4)] : null });
    if (open) { const cols = ["thread", "yarnBlue", "linen", "plum", "thread", "yarnBlue"]; for (let i = 0; i < 6; i++) { const x = -3.3 + (i % 3) * 3.3, y = cy - 1.3 + floor(i / 3) * 2.6; S.cyl(x, y, 1, 0.6, 2.8, cols[i], { part: "sp" + i, tex: (px, py, pz) => (pz < 0.9 || pz > 2.5 ? { m: "maple" } : floor(pz * 4) % 2 ? 0.1 : -0.05) }); } S.add(S.turned(Box(-5, 5, cy - 3.5, cy - 2.9, 3, 9.6), "x", [0, cy - 3.2, 3], 0.25), "walnut", { part: "lid", tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 3.6 && z > 4 && z < 8.6 ? { m: "plum", a: 0.1 } : null) }); }
    else S.box(-5.1, 5.1, cy - 3.6, cy + 3.6, 3, 3.6, "walnut", { part: "lid", tex: (x, y, z, n) => (top(n) && abs(x) < 3.6 && abs(y - cy) < 2.4 ? { m: "plum", a: 0.05 } : null) });
  });
  for (const k of ["thread", "yarnBlue", "plum", "maple"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the darning egg (a turned wooden egg on a handle) with a sock stretched over it, a darning needle stuck in
  def("wb_darning_egg", { label: "Darning egg (a sock on it)", w: 9, d: 5, states: ["sock", "bare"], h: 4, tags: ["darning egg", "darning", "mending", "sock", "needle", "sewing"], regionMap: { maple: "wood", yarnRose: "fabric", steel: "metal" },
    palettes: { "walnut egg": { wood: "#84502e" }, "grey sock": { fabric: "#a29ea8" } } }, (S, st) => {
    const cy = -2.5;
    S.ell(-1.6, cy, 2, 2.6, 2, 2, st === "sock" ? "yarnRose" : "maple", { part: "egg", tex: (x, y, z, n) => (st === "sock" ? (floor((x + z) * 2) % 2 ? 0.1 : -0.08) : null) });
    S.rod([0.8, cy, 1.6], [4.4, cy, 1], 0.6, "maple", { part: "handle" }); S.ell(4.6, cy, 1, 0.8, 0.8, 0.8, "maple", { part: "handle" });
    if (st === "sock") { S.cyl(1.4, cy, 1.4, 0.5, 2.6, "yarnRose", { part: "cuff", tex: (x, y, z) => (floor(z * 3) % 2 ? 0.12 : -0.1) }); S.rod([-2.6, cy + 1.6, 3.4], [-0.4, cy + 2.4, 4.4], 0.18, "steel", { part: "needle", d: 3 }); }
  });
  // a thimble (brass, dimpled) on its side by a needle and a bit of thread
  def("wb_thimble", { label: "Thimble (and a needle)", w: 6, d: 4, h: 3, tags: ["thimble", "sewing", "needle", "brass", "mending"], regionMap: { brass: "metal", steel: "metal2", thread: "fabric" },
    palettes: { "silver": { metal: "#ccd2dc" }, "pewter": { metal: "#aeb3bd" } } }, (S) => {
    const cy = -2;
    S.cyl(-1, cy, 1.1, 0, 2.6, "brass", { part: "thimble", prof: (t) => (t > 0.75 ? 1 - (t - 0.75) * 1.6 : 1), tex: (x, y, z, n) => ((floor(z * 4) + floor(atan2(y - cy, x + 1) * 4)) % 2 && z > 0.6 ? -0.25 : n[1] > 0.4 && x < -1.4 ? 0.2 : null) });
    S.rod([0.6, cy + 1, 0.3], [3.6, cy - 0.6, 0.3], 0.15, "steel", { part: "needle", d: 3 }); S.rod([3.6, cy - 0.6, 0.3], [2.2, cy + 1.4, 0.25], 0.15, "thread", { part: "thread", d: 2 });
  });
  // an embroidery hoop: two bentwood rings holding linen, a half-stitched flower, the needle and a skein of floss beside
  def("wb_hoop", { label: "Embroidery hoop (in progress)", w: 12, d: 10, states: ["started", "done"], h: 2, tags: ["embroidery", "hoop", "stitching", "floss", "needlework", "Mom"], regionMap: { maple: "wood", linen: "fabric", thread: "detail", leaf: "detail2", yarnBlue: "detail3", steel: "metal" },
    palettes: { "blue work": { detail: "#4a6aa8" }, "oak hoop": { wood: "#b47c46" } } }, (S, st) => {
    const cy = -5, done = st === "done";
    S.cyl(0, cy, 4.8, 0, 0.5, "linen", { part: "cloth", flat: true, a: 0.6, ry: 4, tex: (x, y) => { const u = x, v = (y - cy) * 1.2, r = hypot(u, v), a = atan2(v, u); if (r < 0.8) return { m: "butter", d: 2 }; if (r < 2.6 && abs(sin(a * 2.5)) > 0.4 && (done || a < 1.2)) return { m: "thread", d: 2 }; if (abs(u) < 0.25 && v > 2.4 && v < 4.4) return { m: "leaf", d: 2 }; return null; } });
    S.torus(0, cy, 0.4, 4.9, 0.45, "z", "maple", { R2: 4.1, part: "hoop" }); S.torus(0, cy, 0.9, 5.1, 0.35, "z", "maple", { R2: 4.3, part: "hoop2" });
    S.box(4.6, 5.8, cy + 2.6, cy + 3.4, 0.7, 1.4, "maple", { part: "screw" });
    S.ell(-6, cy + 3, 0.7, 1.2, 0.8, 0.7, "yarnBlue", { part: "floss", d: 2 }); S.rod([-1, cy - 1, 0.7], [3, cy - 3.6, 0.7], 0.15, "steel", { part: "needle", d: 3 });
  });
  // a tape measure: a cloth tape coiled in its little brass case, the end pulled out across the table
  def("wb_tape_measure", { label: "Tape measure", w: 12, d: 5, h: 2, tags: ["tape measure", "measure", "sewing", "dressmaking", "inches"], regionMap: { brass: "metal", tape: "fabric", ink: "detail" },
    palettes: { "red tape": { fabric: "#e88070" }, "nickel case": { metal: "#c8d0dc" } } }, (S) => {
    const cy = -2.5;
    S.cyl(-3.4, cy, 2, 0, 1.6, "brass", { part: "case", tex: (x, y, z, n) => (top(n) && hypot(x + 3.4, y - cy) < 0.6 ? -0.25 : null) });
    S.box(-1.4, 6, cy - 0.7, cy + 0.7, 0, 0.7, "tape", { part: "tape", flat: true, a: 0.6, tex: (x) => (abs(((x + 1.4) % 1.25)) < 0.2 ? { m: "ink", a: 0.3 } : null) }); S.box(5.6, 6.2, cy - 0.7, cy + 0.7, 0, 0.5, "brass", { part: "tip" });
  });
  // pattern pages: a dress pattern's tissue sheets unfolded, cut lines and a pinned piece of calico on them
  def("wb_pattern_pages", { label: "Pattern pages (dressmaking)", w: 16, d: 12, h: 1, tags: ["pattern", "dressmaking", "sewing", "tissue", "calico", "pins", "blueprint"], regionMap: { pattern: "paper", ink: "detail", calico: "fabric", steel: "metal" },
    palettes: { "blue calico": { fabric: "#7898d0" }, "rose calico": { fabric: "#eeaabc" } } }, (S) => {
    const cy = -6;
    [[-1, 0.1, 0], [1.4, -0.08, 0.15]].forEach(([dx, a, z], i) => S.add(S.turned(Box(-6 + dx, 6 + dx, cy - 5, cy + 5, z, z + 0.2), "z", [dx, cy, z], a), "pattern", { part: "sh" + i, flat: true, a: 0.65, tex: (x, y, zz, n) => (top(n) && i === 1 ? (abs(abs(x - 1.4) * 0.6 + abs(y - cy) - 3.4) < 0.18 ? { m: "ink", a: 0.3 } : floor((x + y) * 0.6) % 5 === 0 ? -0.08 : null) : null) }));
    S.add(S.turned(Box(-2, 2.6, cy - 2.2, cy + 1.6, 0.4, 0.6), "z", [0, cy, 0], 0.2), "calico", { part: "piece", flat: true, a: 0.6, tex: (x, y) => (h(floor(x * 2), floor(y * 2)) > 0.7 ? { m: "linen" } : null) });
    for (const [x, y] of [[-1.4, -1.6], [2, 1], [-1.6, 1.2]]) S.ell(x, cy + y, 0.8, 0.3, 0.3, 0.3, "steel", { part: "pin", d: 3 });
  });

  // ================================================================================================= THE BENCH
  // a smoothing plane (a beech body, the iron's wedge, the tote and knob), lying on its side the way a plane is put down
  def("wb_plane", { label: "Smoothing plane", w: 11, d: 5, h: 4, tags: ["plane", "carpentry", "tool", "workshop", "bench", "shavings"], regionMap: { maple: "wood", walnut: "wood2", steel: "metal" },
    palettes: { "iron plane": { wood: "#6e6c7c" }, "dark beech": { wood: "#b48a5a" } } }, (S) => {
    const cy = -2.5;
    S.box(-5, 5, cy - 1.6, cy + 1.6, 0, 3, "maple", { part: "body", grain: "x", r: 0.4 });
    S.add(S.turned(Box(-0.6, 0.6, cy - 1.2, cy + 1.2, 1.6, 5), "y", [0, cy, 2.4], -0.6), "steel", { part: "iron" }); S.add(S.turned(Box(-1.4, -0.4, cy - 0.9, cy + 0.9, 2.4, 5.2), "y", [-0.6, cy, 2.4], -0.6), "walnut", { part: "wedge" });
    S.ell(3.4, cy, 3.6, 0.9, 0.9, 0.9, "walnut", { part: "knob" }); S.ell(-3.4, cy, 3.8, 1.4, 0.7, 1.4, "walnut", { part: "tote" });
    for (const [x, a] of [[6.6, 0.4], [7.4, -0.3]]) S.torus(x, cy + 0.6, 0.6, 0.9, 0.18, "y", "maple", { part: "shaving" + x, R2: 0.6 });
  });
  // a whetstone in its wooden box, an oil can beside it, wet with oil
  def("wb_whetstone", { label: "Whetstone (in its box)", w: 10, d: 5, h: 2, tags: ["whetstone", "sharpening", "stone", "oil", "tool", "knives"], regionMap: { whet: "stone", walnut: "wood" },
    palettes: { "Arkansas white": { stone: "#e8e4dc" }, "pine box": { wood: "#d4a670" } } }, (S) => {
    const cy = -2.5;
    S.box(-4.8, 4.8, cy - 2, cy + 2, 0, 1.2, "walnut", { part: "box", cut: [Box(-4, 4, cy - 1.2, cy + 1.2, 0.6, 2)] });
    S.box(-4, 4, cy - 1.2, cy + 1.2, 0.6, 1.8, "whet", { part: "stone", tex: (x, y, z, n) => (top(n) && hypot(x - 1, y - cy) < 0.9 ? 0.25 : top(n) && h(floor(x * 2), floor(y * 2)) > 0.85 ? -0.2 : null) });
  });
  // a wooden mallet (a carver's round mallet / a joiner's square head)
  def("wb_mallet", { label: "Mallet", w: 11, d: 5, states: ["joiner", "round"], h: 4, tags: ["mallet", "carpentry", "tool", "workshop", "chisel"], regionMap: { maple: "wood", walnut: "wood2" }, palettes: { "lignum vitae": { wood: "#8a6040" } } }, (S, st) => {
    const cy = -2.5;
    if (st === "round") { S.cylX(cy, 2, 2, -5.4, -1.6, "maple", { part: "head", prof: (t) => 0.85 + 0.15 * sin(t * PI) }); S.cylX(cy, 2, 0.6, -1.6, 5.4, "walnut", { part: "handle" }); }
    else { S.box(-5.4, -1.6, cy - 2, cy + 2, 0, 3.6, "maple", { part: "head", grain: "z", r: 0.4 }); S.rod([-1.6, cy, 1.8], [5.4, cy, 1.4], 0.6, "walnut", { part: "handle" }); }
  });
  // GrandPip's tobacco tin: a flat oval tin, a little Scotch terrier on its lid; shut / open (the cut tobacco)
  def("ps_tobacco_tin", { label: "Tobacco tin", w: 7, d: 5, states: ["shut", "open"], h: 2, tags: ["tobacco", "tin", "pipe", "GrandPip", "pocket"], regionMap: { tobaccoTin: "metal", ink: "detail", brown: "contents" },
    palettes: { "red tin": { metal: "#c4523e" }, "green tin": { metal: "#5e8a5a" } } }, (S, st) => {
    const cy = -2.5;
    S.cyl(0, cy, 3.2, 0, 1.2, "tobaccoTin", { ry: 2.2, part: "tin", cut: st === "open" ? [K.shapes.Cyl(0, cy, 2.8, 1.8, 0.4, 2)] : null, tex: (x, y, z, n) => (top(n) && st === "shut" && ((abs(x) < 1.2 && abs(y - cy) < 0.6) || (abs(x - 1) < 0.3 && abs(y - cy + 0.8) < 0.4)) ? { m: "ink", d: 2 } : null) });
    if (st === "open") { S.cyl(0, cy, 2.7, 0.4, 0.9, "brown", { ry: 1.7, part: "tobacco", tex: (x, y) => (h(floor(x * 3), floor(y * 3)) > 0.6 ? -0.2 : 0.05) }); S.add(S.turned(K.shapes.Cyl(0, cy - 2.4, 3.2, 2.2, 0, 0.4), "x", [0, cy - 2.2, 0.8], -1.3), "tobaccoTin", { part: "lid" }); }
  });

  // ================================================================================================= REGISTER (both styles)
  if (root.document) { K.register(L, "3d"); K.wire2d(L); }
  V.LibSmalls = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
