// Asset wave W2, batch A4: the STUDY and personal things (tools/map-editor/CATALOGUE.md B.8 "Books", "Papers and writing",
// "Personal", "Vases and plants"): a closed book, an open book (its pages turn), a stack of books, a row of books between
// bookends, loose papers under a paperweight, a letter (sealed / opened), a bundle of letters, the inkwell and quill, a slate
// and chalk, spectacles, GrandPip's pipe stand, a pocket watch (open / shut), a vase of flowers (daisies, roses,
// sunflowers, wildflowers, wilted) and three potted herbs. Models on the home library's voxel engine through the wave kit
// (art3d/lib-kit3d.js): 8 rotations, free scale, recolour by region (book bindings are numbered fabric regions, pages the
// paper region), both styles (art2d/lib-study2d.js). Scale and period: tools/house-interior.md §2, §14.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-study3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "study";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  Object.assign(P, { slate: ["#7e8290", "#5a5e6c", "#424652", "#2c2e38"], ink: ["#5a5e80", "#34385a", "#22243e", "#14152a"], sealwax: ["#e86a5a", "#c03a32", "#8e2424", "#5c1418"],
    feather: ["#fffaf2", "#f0e8d8", "#cec2aa", "#9a8e76"], daisy: ["#ffffff", "#f8f6ee", "#dcd8cc", "#a8a496"], sunflower: ["#ffe27a", "#f6c040", "#d08e24", "#94601a"],
    cornflower: ["#b4c8f4", "#7a98e0", "#5470b8", "#384c86"], wilt: ["#d8c88a", "#b4a060", "#8a7642", "#5e502c"], basil: ["#9ad86a", "#62b046", "#448a36", "#2c6028"], rosemary: ["#a6c4a0", "#7a9a76", "#587658", "#3c523e"],
    bookRed: ["#d0705e", "#a84a3c", "#7c3228", "#4e1e18"], bookGreen: ["#8eb486", "#5e8a5a", "#426842", "#2a462c"], bookBlue: ["#8aa0cc", "#5a70a0", "#405280", "#2a3858"], bookBrown: ["#b48660", "#8a6040", "#64422a", "#40281a"] });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "study" }, meta), build);
  const top = (n) => n[2] > 0.5;
  const BOOK_MAP = { bookRed: "fabric", bookGreen: "fabric2", bookBlue: "fabric3", bookBrown: "fabric4", gilt: "detail", paper: "paper" };   // (each binding its own region: "all calf" makes a stack one binding)

  // a closed book lying flat: boards in the binding, page block (paper, ruled edges), a gilt title band on the spine; the
  // spine faces the front (+y) at S
  function book(S, x, y, z, w, d, h, mat, part, o = {}) {
    const ang = o.ang || 0, t = 0.45;
    const add = (shape, m, opt) => S.add(ang ? S.turned(shape, "z", [x, y, z], ang) : shape, m, Object.assign({ part }, opt));
    // (the page block first: the voxel grid keeps the LAST shape that fills a voxel, so the boards win at the seams)
    add(Box(x - w / 2 + 0.3, x + w / 2 - 0.35, y - d / 2 + 0.35, y + d / 2 - 0.45, z + t, z + h - t), "paper", { tex: (px, py, pz) => (floor(pz * 3) % 2 ? -0.08 : 0.08) });
    add(Box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, z + t), mat, { r: 0.15 });
    add(Box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z + h - t, z + h), mat, { r: 0.15, tex: (px, py, pz, n) => (top(n) && o.title && abs(py - y) < d * 0.18 && abs(px - x) < w * 0.3 ? { m: "gilt", a: 0.05 } : null) });
    add(Box(x - w / 2, x + w / 2, y + d / 2 - 0.6, y + d / 2, z, z + h), mat, { r: 0.3, tex: (px, py, pz, n) => (n[1] > 0.5 && (abs(px - x - w * 0.3) < 0.35 || abs(px - x + w * 0.3) < 0.35) ? { m: "gilt" } : null) });
  }
  const BINDINGS = { "green cloth": { fabric: "#5e8a5a" }, "blue cloth": { fabric: "#5a70a0" }, "calf leather": { fabric: "#8a6040" }, "black (a Bible)": { fabric: "#34303e" } };

  def("st_book", { label: "Book (closed)", w: 8, d: 10, h: 2, tags: ["book", "closed", "reading", "novel"], interact: { label: "Read" }, regionMap: BOOK_MAP, palettes: BINDINGS }, (S) => {
    book(S, 0, -5, 0, 7, 9.4, 1.8, "bookRed", "book", { title: true });
  });
  // the open book: two page fans on a soft spine, a ribbon marker; turning (2 frames: a page lifting over)
  const TURN = ["open", "turn1", "turn2"];
  def("st_book_open", { label: "Book (open)", w: 15, d: 10, states: TURN, anim: { turn: { frames: TURN, fps: 4 } }, h: 2, tags: ["book", "open", "reading", "pages", "Bible", "hymnal"], interact: { label: "Read" }, regionMap: BOOK_MAP, palettes: BINDINGS }, (S, st, C) => {
    const cy = -5;
    for (const s of [-1, 1]) {
      S.add(S.turned(Box(s < 0 ? -7.2 : 0, s < 0 ? 0 : 7.2, cy - 4.6, cy + 4.6, 0, 0.45), "y", [0, cy, 0], s * 0.08), "bookRed", { part: "board" + s });
      S.fn([s < 0 ? -6.8 : 0, cy - 4.2, 0.4, s < 0 ? 0 : 6.8, cy + 4.2, 2.6], (x, y, z) => { const u = abs(x) / 6.8, hgt = 0.6 + 1.5 * sin(min(1, u * 1.6) * PI / 2) - 0.6 * u * u; return max(max(abs(y - cy) - 4.2, (s < 0 ? x : -x)), max(abs(x) - 6.8, max(0.4 - z, z - hgt))); }, "paper", { part: "pages" + s, tex: (x, y, z, n) => {
        if (!top(n)) return floor(z * 3) % 2 ? -0.1 : 0.05;
        const u = abs(x); return u > 1.2 && u < 6 && abs(y - cy) < 3.4 && floor((y - cy) * 1.1 + 20) % 2 === 0 && K.hash(floor(u * 1.2) * s, floor(y * 1.1)) > 0.3 ? { m: "paper", a: -0.3 } : null; } });
    }
    S.box(-0.25, 0.25, cy + 2, cy + 6.2, 1.2, 1.4, "sealwax", { part: "ribbon", d: 2 });
    if (st !== "open") { const lift = st === "turn1" ? 0.7 : 1.9; S.add(S.turned(Box(0, 6.4, cy - 4, cy + 4, 2, 2.3), "y", [0, cy, 2], lift), "paper", { part: "leaf", tex: () => 0.15 }); }
  });
  // a stack of books (four bindings, a little askew)
  def("st_book_stack", { label: "Stack of books", w: 11, d: 10, h: 8, surface: { z: 7.8 }, tags: ["books", "stack", "reading", "study"], regionMap: BOOK_MAP, palettes: { "all calf": { fabric: "#8a6040", fabric2: "#7a5236", fabric3: "#9a6e46", fabric4: "#6a4630" } } }, (S) => {
    const cy = -5;
    book(S, 0, cy, 0, 9.6, 8.6, 2.2, "bookBrown", "b1", { title: true });
    book(S, 0.4, cy - 0.2, 2.2, 8.4, 7.6, 1.8, "bookGreen", "b2", { ang: 0.12, title: true });
    book(S, -0.4, cy + 0.2, 4, 7.6, 7, 2, "bookBlue", "b3", { ang: -0.08 });
    book(S, 0.2, cy, 6, 6.6, 6, 1.8, "bookRed", "b4", { ang: 0.2, title: true });
  });
  // a row of books standing between iron bookends (for a shelf, a desk, a mantel); spines toward the front
  def("st_books_row", { label: "Row of books (with bookends)", w: 18, d: 7, h: 10, tags: ["books", "row", "shelf", "bookends", "library"], regionMap: Object.assign({ iron: "metal" }, BOOK_MAP), palettes: { "all calf": { fabric: "#8a6040", fabric2: "#7a5236", fabric3: "#9a6e46", fabric4: "#6a4630" }, "brass bookends": { metal: "#f2c14a" } } }, (S) => {
    const cy = -3.5, mats = ["bookRed", "bookBrown", "bookGreen", "bookBlue", "bookBrown", "bookRed", "bookGreen"];
    let x = -6.8;
    mats.forEach((m, i) => {
      const w = 1.6 + (i % 3) * 0.35, h = 7.4 + ((i * 5) % 4) * 0.7, d = 5.2 + (i % 2) * 0.6, lean = i === 6 ? 0.25 : 0;
      const b = Box(x, x + w, cy - d / 2, cy + d / 2, 0, h);
      S.add(lean ? S.turned(b, "y", [x + w, cy, 0], lean) : b, m, { part: "bk" + i, r: 0.25, tex: (px, py, pz, n) => {
        if (top(n)) return abs(py - cy) < d / 2 - 0.5 ? { m: "paper", a: floor(px * 3) % 2 ? -0.1 : 0.05 } : null;
        if (n[1] > 0.5) return abs(pz - h * 0.78) < 0.4 || abs(pz - h * 0.2) < 0.35 ? { m: "gilt" } : abs(pz - h * 0.6) < 0.8 && abs(px - x - w / 2) < w * 0.3 ? { m: "gilt", a: -0.2 } : null;
        return null; } });
      x += w + 0.08;
    });
    for (const sx of [-1, 1]) { const bx = sx < 0 ? -7.6 : x + 0.5 + (sx > 0 ? 0.2 : 0); S.box(bx - 0.4, bx + 0.4, cy - 2.6, cy + 2.6, 0, 7, "iron", { part: "be" + sx, r: 0.3 }); S.box(bx - (sx < 0 ? 0.4 : 2.6), bx + (sx < 0 ? 2.6 : 0.4), cy - 2.6, cy + 2.6, 0, 0.5, "iron", { part: "be" + sx }); S.ell(bx, cy + 2.6, 5.6, 0.8, 0.4, 1, "iron", { part: "be" + sx, d: 2 }); }
  });

  // loose papers (a few sheets fanned, written on) under a glass paperweight
  const writing = (x0, y0, w, h, seed) => (x, y) => { const u = x - x0, v = y - y0; return u > 0.8 && u < w - 0.8 && v > 0.8 && v < h - 0.8 && floor(v * 1.4) % 2 === 0 && K.hash(floor(u * 1.3) + seed, floor(v * 1.4)) > 0.25 ? { m: "ink", a: 0.35 } : null; };
  def("st_papers", { label: "Papers (and a paperweight)", w: 12, d: 10, h: 3, tags: ["papers", "letters", "notes", "desk", "paperweight", "writing"], regionMap: { paper: "paper", ink: "detail" }, palettes: { "old paper": { paper: "#e8d4a8" } } }, (S) => {
    const cy = -5;
    [[-0.6, 0.1, 0], [0.4, -0.15, 0.3], [0, 0.05, 0.6]].forEach(([dx, a, z], i) => S.add(S.turned(Box(-4.2 + dx, 4.2 + dx, cy - 4.6, cy + 4.6, z, z + 0.3), "z", [dx, cy, z], a), "paper", { part: "sh" + i, flat: true, a: 0.6, tex: (x, y, z2, n) => (top(n) && i === 2 ? writing(-4.2, cy - 4.6, 8.4, 9.2, i)(x, y) : null) }));
    S.ell(1.8, cy + 1.6, 1.6, 1.9, 1.9, 1.3, "glass", { part: "weight", tex: (x, y, z) => (z < 1.4 ? { m: "cornflower", a: hypot(x - 1.8, y - cy - 1.6) < 0.8 ? 0.2 : 0 } : z > 2.4 && x < 1.6 ? 0.3 : null) });
  });
  // a letter and its envelope: sealed (the envelope, red wax seal, a stamp) / opened (the letter unfolded beside it)
  def("st_letter", { label: "Letter and envelope", w: 13, d: 9, states: ["sealed", "opened"], h: 1, tags: ["letter", "envelope", "mail", "post", "seal"], interact: { label: "Read the letter" }, regionMap: { paper: "paper", sealwax: "detail", ink: "detail2" },
    palettes: { "blue wax": { detail: "#4a6ab8" }, "old paper": { paper: "#e8d4a8" } } }, (S, st) => {
    const cy = -4.5, open = st === "opened";
    S.add(S.turned(Box(-5.6, 1.4, cy - 3.6, cy + 1.6, 0, 0.4), "z", [-2, cy, 0], -0.12), "paper", { part: "env", flat: true, a: 0.6, tex: (x, y, z, n) => {
      if (!top(n)) return null;
      const u = x + 2, v = y - cy;
      if (abs(abs(u) * 0.7 - (v + 3.4)) < 0.3 && v < -1) return -0.2;                                       // the flap's fold
      if (u > 1.6 && v > -3.2 && v < -1.8 && u < 3.1) return { m: "bookRed", a: 0.1, d: 2 };                   // the stamp
      return v > -0.6 && v < 1 && u > -2.6 && u < 1 && floor(v * 1.6) % 2 === 0 ? { m: "ink", a: 0.3 } : null; } });
    if (!open) S.cyl(-2, cy - 1.6, 0.9, 0.3, 0.8, "sealwax", { part: "seal", d: 3, tex: (x, y) => (hypot(x + 2, y - cy + 1.6) < 0.4 ? -0.25 : null) });
    else S.add(S.turned(Box(-1.4, 6.2, cy - 4.4, cy + 4.4, 0.4, 0.7), "z", [2.4, cy, 0], 0.1), "paper", { part: "sheet", flat: true, a: 0.62, tex: (x, y, z, n) => (top(n) ? (abs(y - cy) < 0.25 ? -0.15 : writing(-1.4, cy - 4.4, 7.6, 8.8, 7)(x, y)) : null) });
  });
  // a bundle of old letters tied with a faded ribbon
  def("st_letter_bundle", { label: "Bundle of letters", w: 10, d: 8, h: 3, tags: ["letters", "bundle", "ribbon", "keepsake", "mail"], regionMap: { paper: "paper", rose: "fabric" }, palettes: { "blue ribbon": { fabric: "#7a98d0" }, "old paper": { paper: "#e2c898" } } }, (S) => {
    const cy = -4;
    for (let i = 0; i < 5; i++) S.add(S.turned(Box(-4.2, 4.2, cy - 2.8, cy + 2.8, i * 0.42, i * 0.42 + 0.38), "z", [0, cy, 0], (i % 2 ? 0.07 : -0.05) * (i % 3)), "paper", { part: "l" + i, flat: true, a: 0.5 + (i % 2) * 0.08, tex: (x, y, z, n) => (top(n) && i === 4 && abs(y - cy - 0.6) < 1 && abs(x) < 2 && floor(y * 1.6) % 2 ? { m: "ink", a: 0.3 } : null) });
    S.box(-4.5, 4.5, cy - 0.45, cy + 0.45, -0.1, 2.4, "rose", { part: "ribbon", r: 0.2 }); S.box(-0.45, 0.45, cy - 3.1, cy + 3.1, -0.1, 2.4, "rose", { part: "ribbon", r: 0.2 });
    for (const s of [-1, 1]) S.ell(s * 1.1, cy + 0.6, 2.4, 1.1, 0.6, 0.45, "rose", { part: "bow" + s });
  });
  // the inkwell (a square pressed-glass well, black ink, a pewter hinged cap open) and a goose quill in it, a steel nib pen
  def("st_ink_quill", { label: "Inkwell and quill", w: 9, d: 7, h: 11, tags: ["ink", "inkwell", "quill", "pen", "writing", "desk"], regionMap: { ink: "contents", feather: "detail", glass: "glass", pewter: "metal" },
    palettes: { "brass cap": { metal: "#f2c14a" }, "blue ink": { contents: "#3a5aa8" } } }, (S) => {
    const cy = -3.5;
    S.box(-2.2, 2.2, cy - 2.2, cy + 2.2, 0, 3, "glass", { part: "well", r: 0.5, tex: (x, y, z, n) => (top(n) && hypot(x, y - cy) < 1 ? { m: "ink", a: -0.1 } : z < 2.2 ? { m: "ink", a: 0.45 } : null) });
    S.cyl(0, cy, 1.25, 3, 3.6, "pewter", { part: "neck", cut: [K.shapes.Cyl(0, cy, 0.8, 0.8, 2, 5)] });
    S.add(S.turned(K.shapes.Cyl(0, cy - 1.4, 1.3, 1.3, 3.6, 4.1), "x", [0, cy - 1.2, 3.6], -1.2), "pewter", { part: "cap" });
    // the quill (leaning back out of the well), its vane drawn as a flat feather
    S.rod([0, cy, 2.4], [2.6, cy - 2.6, 10.6], 0.22, "feather", { part: "quill", d: 2 });
    S.fn([0.2, cy - 3.6, 4, 3.8, cy - 0.2, 11.2], (x, y, z) => { const t = (z - 4.6) / 6, cxv = 0.8 + t * 1.9, cyv = cy - 0.8 - t * 1.9, wd = 1.1 * sin(min(1, max(0, t)) * PI) + 0.1; return max(abs((x - cxv) - (y - cyv)) * 0.7 - wd, max(abs((x - cxv) + (y - cyv)) * 0.7 - 0.25, max(4.6 - z, z - 10.8))); }, "feather", { part: "vane", tex: (x, y, z) => (floor(z * 2) % 2 ? 0.1 : -0.08) });
    // a steel dip pen lying beside
    S.rod([-3.6, cy + 2.6, 0.4], [3.8, cy + 3.2, 0.4], 0.35, "walnut", { part: "pen" }); S.rod([3.8, cy + 3.2, 0.4], [4.6, cy + 3.3, 0.35], 0.25, "steel", { part: "nib", d: 3 });
  });
  // a school slate in a pine frame, a slate pencil and a stick of chalk (a sum on it)
  def("st_slate", { label: "Slate and chalk", w: 12, d: 9, h: 1, tags: ["slate", "chalk", "school", "lessons", "sums"], regionMap: { slate: "stone", pine: "wood", daisy: "detail" }, palettes: { "oak frame": { wood: "#b47c46" } } }, (S) => {
    const cy = -4.5;
    S.box(-5.6, 5.6, cy - 4, cy + 4, 0, 0.7, "pine", { part: "frame", grain: "x", r: 0.2 });
    S.box(-4.8, 4.8, cy - 3.2, cy + 3.2, 0.2, 0.75, "slate", { part: "slate", flat: true, a: 0.55, tex: (x, y) => (FH.textInk("2+2=4", (x + 3.8) * 1.0, (y - cy + 2.4) * 1.0) ? { m: "daisy", a: -0.1, d: 3 } : K.hash(floor(x * 1.5), floor(y * 1.5)) > 0.94 ? 0.12 : null) });
    S.rod([-3, cy + 4.8, 0.5], [2.6, cy + 5.2, 0.5], 0.42, "daisy", { part: "chalk", d: 2 });
  });

  // spectacles: wire-rimmed (steel), folded, the lenses catching the light
  def("st_spectacles", { label: "Spectacles", w: 9, d: 5, h: 2, tags: ["spectacles", "glasses", "GrandPip", "reading"], regionMap: { steel: "metal", glass: "glass" }, palettes: { "gold rims": { metal: "#f2c14a" } } }, (S) => {
    const cy = -2.5;
    for (const s of [-1, 1]) {
      S.torus(s * 2.2, cy, 1.4, 1.65, 0.3, "y", "steel", { R2: 1.3, part: "rim" + s });
      S.cylY(s * 2.2, 1.4, 1.5, cy - 0.15, cy + 0.15, "glass", { r2: 1.15, part: "lens" + s, a: 0.6, tex: (x, y, z) => (z > 1.9 && (x - s * 2.2) < 0 ? 0.35 : null) });
      S.rod([s * 3.8, cy - 0.2, 1.6], [s * 1.2, cy - 2.2, 0.6], 0.25, "steel", { part: "arm" + s });
    }
    S.torus(0, cy, 2.1, 0.6, 0.25, "y", "steel", { part: "bridge", clip: [Box(-1, 1, cy - 1, cy + 1, 2.1, 3)] });
  });
  // GrandPip's pipe stand: a turned walnut rack holding two pipes (a briar and a corncob), a tobacco tin at its foot
  def("st_pipe_stand", { label: "Pipe stand", w: 10, d: 7, h: 9, tags: ["pipe", "stand", "tobacco", "GrandPip", "rack"], regionMap: { walnut: "wood", cherry: "wood2", flax: "contents", tin: "metal", japan: "paint" },
    palettes: { "oak stand": { wood: "#b47c46" } } }, (S) => {
    const cy = -3.5;
    S.cyl(0, cy, 3.2, 0, 1.1, "walnut", { part: "base", ry: 2.4, prof: (t) => 1 - t * 0.15 });
    S.rod([0, cy, 1], [0, cy, 7], 0.6, "walnut", { part: "post" });
    S.box(-4, 4, cy - 0.6, cy + 0.6, 6.4, 7.4, "walnut", { part: "bar", r: 0.3, cut: [K.shapes.Cyl(-2.4, cy, 0.6, 0.6, 5, 9), K.shapes.Cyl(2.4, cy, 0.6, 0.6, 5, 9)] });
    // the pipes, bowls down, stems through the bar
    S.cyl(-2.4, cy + 0.2, 1.1, 1.6, 4, "cherry", { part: "pipe1", tex: (x, y, z, n, C) => K.gloss(C, n, 0.25) }); S.rod([-2.4, cy, 4], [-2.4, cy, 8.4], 0.4, "cherry", { part: "pipe1" }); S.rod([-2.4, cy, 8.4], [-2.4, cy, 9.2], 0.3, "iron", { part: "pipe1" });
    S.cyl(2.4, cy + 0.2, 1.2, 1.6, 4, "flax", { part: "pipe2", tex: (x, y, z) => (floor(z * 2.4) % 2 ? -0.12 : 0.05) }); S.rod([2.4, cy, 4], [2.4, cy, 8.6], 0.35, "pine", { part: "pipe2" });
    S.cyl(3.4, cy + 2.4, 1.3, 0, 1.4, "japan", { part: "tin", tex: (x, y, z) => (z > 1.1 ? { m: "gilt" } : null) });
  });
  // a pocket watch (a silver hunter case, the chain coiled beside it): open (the dial, the hands) / shut
  def("st_pocket_watch", { label: "Pocket watch", w: 14, d: 9, states: ["open", "shut"], h: 2, tags: ["watch", "pocket watch", "time", "GrandPip", "chain"], interact: { label: "What time is it?" }, regionMap: { silver: "metal", brass: "metal", cream: "detail" },
    palettes: { "gold": { metal: "#ffd86a" }, "gunmetal": { metal: "#7e8694" } } }, (S, st) => {
    const cy = -4.5, open = st === "open", x0 = -2.4;
    S.cyl(x0, cy, 3, 0, 1, "silver", { part: "case", tex: (x, y, z, n, C) => (top(n) && !open ? (abs(hypot(x - x0, y - cy) - 2) < 0.3 ? -0.2 : K.gloss(C, n, 0.3)) : null) });
    if (open) {
      S.cyl(x0, cy, 2.6, 0.9, 1.7, "cream", { part: "dial", flat: true, a: 0.62, tex: (x, y) => { const u = x - x0, v = y - cy, r = hypot(u, v); if (r > 2.2) return { m: "silver" }; if ((abs(u) < 0.35 && v < 0 && r < 1.7) || (abs(v) < 0.35 && u > 0 && r < 1.2)) return { c: "#2a2236", d: 3 }; return r > 1.7 && floor((atan2(v, u) + PI) / (TAU / 12) * 2) % 2 === 0 ? { c: "#2a2236", d: 2 } : null; } });
      // the hunter lid, opened flat to the right on its hinge (its engraved outside down, the gilt inside up)
      S.cyl(x0 + 6, cy, 3, 0, 0.8, "silver", { part: "lid", tex: (x, y, z, n) => (top(n) && hypot(x - x0 - 6, y - cy) < 2.4 ? { m: "brass", a: 0.05 } : null) });
      S.box(x0 + 2.6, x0 + 3.4, cy - 0.7, cy + 0.7, 0.1, 0.9, "silver", { part: "hinge" });
    }
    S.cyl(x0, cy + 3.3, 0.65, 0, 1.2, "brass", { part: "crown", d: 3 });
    for (let i = 0; i < 14; i++) { const a = i * 0.5, r = 0.8 + i * 0.13; S.ell(x0 + 1.4 + cos(a) * r * 1.3, cy + 3.6 + sin(a) * r * 0.6, 0.4, 0.42, 0.42, 0.4, "silver", { part: "chain", d: 2 }); }
  });

  // a vase of flowers (a blue-and-white jug-vase): daisies / roses / sunflowers / wildflowers / wilted (the seasons, and
  // the forgotten vase)
  const FL = ["daisies", "roses", "sunflowers", "wildflowers", "wilted"];
  def("st_vase_flowers", { label: "Vase of flowers", w: 10, d: 10, states: FL, h: 16, tags: ["vase", "flowers", "daisies", "roses", "sunflowers", "wildflowers"], interact: { label: "Smell the flowers" },
    regionMap: { china: "ceramic", cobalt: "detail", fern: "leaf", daisy: "flower", rose: "flower", sunflower: "flower", cornflower: "flower2", wilt: "flower", butter: "flower3", geranium: "flower3" },
    palettes: { "yellowware vase": { ceramic: "#ecc674", detail: "#9a5e30" }, "green glass": { ceramic: "#8ab878", detail: "#5c9a44" } } }, (S, st) => {
    const cy = -5, wilt = st === "wilted";
    K.vessel(S, 0, cy, 2.8, 0, 7, "china", { t: 0.6, prof: (t) => (t < 0.6 ? 0.85 + 0.15 * sin(t / 0.6 * PI) : 0.78 + (t - 0.6) * 0.5), part: "vase", gloss: 0.2, tex: (x, y, z) => (abs(z - 5.2) < 0.4 || abs(z - 1) < 0.35 ? { m: "cobalt" } : z > 2 && z < 4.6 && K.hash(floor(x * 1.4), floor(z * 1.4)) > 0.75 ? { m: "cobalt", d: 2 } : null) });
    const heads = [[-2.6, -0.6, 12.6], [1.4, -1.6, 13.6], [2.8, 1, 11.6], [-0.4, 1.4, 14.2], [-3.4, 1.6, 10.6], [0.4, -0.2, 15]];
    heads.forEach(([x, y, z], i) => {
      const zz = wilt ? z - 2.4 - (i % 2) * 1.6 : z, xx = wilt ? x * 1.35 : x;
      S.rod([x * 0.2, cy + y * 0.2, 6], [xx, cy + y, zz - 0.6], 0.3, wilt ? "wilt" : "fern", { part: "st" + i });
      const m = wilt ? "wilt" : st === "daisies" ? "daisy" : st === "roses" ? "rose" : st === "sunflowers" ? "sunflower" : ["daisy", "cornflower", "butter", "geranium"][i % 4];
      const r = st === "sunflowers" ? 1.7 : st === "roses" ? 1.25 : 1.15;
      S.ell(xx, cy + y, zz, r, r, wilt ? 0.6 : 0.75, m, { part: "fl" + i, d: 2, tex: (px, py, pz, n) => {
        const dd = hypot(px - xx, py - cy - y);
        if ((st === "daisies" || st === "sunflowers" || (st === "wildflowers" && i % 4 === 0)) && dd < r * 0.4) return { m: st === "sunflowers" ? "cocoa" : "butter", d: 3 };
        if (st === "roses") return floor(atan2(py - cy - y, px - xx) * 1.6 + dd * 3) % 2 ? -0.18 : 0.1;
        return dd > r * 0.55 && floor(atan2(py - cy - y, px - xx) * 1.9) % 2 ? -0.12 : null; } });
      if (i % 2 === 0) S.ell(xx * 0.6, cy + y * 0.6, zz * 0.62 + 2, 1.1, 0.7, 0.35, wilt ? "wilt" : "fern", { part: "lf" + i });
    });
  });
  // three potted herbs on the sill (terracotta pots): basil, rosemary, chives
  def("st_herb_pots", { label: "Potted herbs (three)", w: 17, d: 6, h: 10, tags: ["herbs", "pots", "basil", "rosemary", "chives", "windowsill", "kitchen"], interact: { label: "Pick some herbs" },
    regionMap: { terracotta: "ceramic", basil: "leaf", rosemary: "leaf2", greens: "leaf3", cornflower: "flower" }, palettes: { "blue glazed pots": { ceramic: "#5a80c0" }, "cream pots": { ceramic: "#ddcca6" } } }, (S) => {
    const cy = -3;
    [-5.6, 0, 5.6].forEach((x, i) => {
      K.vessel(S, x, cy, 2.5, 0, 4, "terracotta", { t: 0.6, prof: (t) => 0.78 + 0.22 * t, part: "pot" + i, inA: -0.2 });
      S.torus(x, cy, 3.8, 2.45, 0.5, "z", "terracotta", { part: "pot" + i });
      S.cyl(x, cy, 2, 2.4, 3.3, "soil", { part: "soil" + i });
      if (i === 0) [[-1, -0.4, 5.4], [0.9, 0.2, 6], [0, 0.9, 7.2], [-0.4, -0.6, 7.8], [0.6, -0.8, 6.6]].forEach(([dx, dy, z], j) => S.ell(x + dx, cy + dy, z, 1.3, 1.1, 0.8, "basil", { part: "b" + j, tex: (px, py, pz, n, C) => (abs(px - x - dx) < 0.2 ? -0.2 : K.gloss(C, n, 0.2)) }));
      else if (i === 1) for (let j = 0; j < 6; j++) { const a = j * 1.05; S.rod([x + cos(a) * 0.5, cy + sin(a) * 0.4, 3.2], [x + cos(a) * 1.6, cy + sin(a) * 1.1, 8.5 + (j % 3)], 0.5, "rosemary", { part: "r" + j, tex: (px, py, pz) => (floor(pz * 2.5) % 2 ? 0.15 : -0.12) }); }
      else { for (let j = 0; j < 8; j++) { const a = j * 0.8; S.rod([x + cos(a) * 0.6, cy + sin(a) * 0.5, 3.2], [x + cos(a) * 1.3, cy + sin(a) * 0.9, 8 + (j % 3) * 0.8], 0.3, "greens", { part: "c" + j }); } S.ell(x + 0.9, cy + 0.6, 10.4, 0.8, 0.8, 0.7, "cornflower", { part: "cf", d: 2 }); }
    });
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
