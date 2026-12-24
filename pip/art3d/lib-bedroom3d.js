// Asset gaps, CATALOGUE B.4 "Beds", "Storage" and "Desks" (2026-10-05): beside the big pieces library (art3d/furn-big3d.js):
// beds — the ROPE bed, the SPOOL (Jenny Lind) bed, a SLEIGH bed, the FOUR-POSTER with its canopy (curtains open / drawn), a
// BRASS bed, a COT (camp bed), the HIRED HAND'S narrow bed, a child's IRON CRIB and a DOLL'S BED; each made / slept / unmade,
// with meta.lie for the sleeper; storage — the JELLY CUPBOARD, the STEP-BACK cupboard, a CORNER cupboard (glazed top), a
// hanging WALL CUPBOARD, the SIDEBOARD, the SECRETARY (slant front open / shut), a GLASS-DOOR BOOKCASE, the BLANKET RACK, a
// QUILT RACK, the BOOT BOX, the WOOD BOX, a HATBOX STACK and the DOUGH BOX; desks — the ROLLTOP (open / shut), a SLANT-FRONT
// desk, a SCHOOLHOUSE desk, a standing CLERK'S desk and a LAP DESK. Models on the home library's voxel engine through the
// wave kit (art3d/lib-kit3d.js): 8 rotations, free scale, recolour by region with presets (woods, paints, quilts), states,
// surfaces, both styles (registered here). Scale (tools/house-interior.md §2): Pip ≈ 30, a bed's top 14. Period: the 1890s.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-bedroom3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "bedroom";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome, I = V.Interior;
  const addPal = (o) => { for (const [k, r] of Object.entries(o)) if (r && !P[k]) P[k] = r; };
  addPal({
    cherryW: ["#d08060", "#aa5a3e", "#7e3e2a", "#52241a"], mapleW: ["#f6dcae", "#e2be86", "#bc965e", "#86683c"], pineW: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"],
    milkPaint: ["#a8bede", "#7e98c4", "#5a729e", "#3c4e74"], barnPaint: ["#d8806a", "#b05a46", "#843e32", "#55241e"], greenPaint: ["#a8d0c0", "#80b0a0", "#5a8a7c", "#3c6058"],
    quiltRed: ["#ec8c84", "#d46a64", "#a84a4a", "#743234"], quiltBlue: ["#a4bcec", "#7a9ad8", "#5470b0", "#3a4e80"], quiltGold: ["#fae09c", "#f0c878", "#c89a50", "#8e6c34"],
    quiltCream: ["#fff8e6", "#f2e4c4", "#d6c49e", "#a8946e"], ticking: ["#f2eee4", "#dcd4c4", "#b4aa98", "#847a6a"], rope: ["#efdcae", "#d4bc86", "#a8905e", "#76643e"],
    canvasC: ["#ece2c8", "#d4c6a2", "#ac9c78", "#7a6c50"], ironBlk: ["#77737f", "#4e4a56", "#36323e", "#221e2a"], canopy: ["#fffaf2", "#f2ead8", "#d4c6a8", "#a8967a"],
    hatbox: ["#f4c6c8", "#e09ca2", "#b47078", "#7e4a54"], hatbox2: ["#c8dcf0", "#98b4d8", "#6c88b0", "#4a5e80"], hatbox3: ["#f2e2a8", "#dcc478", "#b09a50", "#7a6a34"],
  });
  for (const [k, r] of Object.entries(P)) if (r && !FH.PAL3[k]) FH.PAL3[k] = r;
  const WOOD = { "oak": { wood: "#b47c46" }, "walnut": { wood: "#84502e" }, "cherry": { wood: "#aa5a3e" }, "pine": { wood: "#d4a670" }, "painted blue": { wood: "#7e98c4" }, "painted green": { wood: "#80b0a0" } };
  const QUILTS = { "red and blue": { quilt: "#d46a64", quilt2: "#7a9ad8" }, "indigo": { quilt: "#3a4e80", quilt2: "#a4bcec" }, "gold and green": { quilt: "#f0c878", quilt2: "#88b870" }, "all cream": { quilt: "#f2e4c4", quilt2: "#d6c49e" } };
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Furniture", set: "bedroom", mount: "floor", solid: true, palettes: WOOD }, meta), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;
  const H = K.hash;
  // a panelled face (raised panels in a grid) on a box's front
  const panels = (cols, rows, x0, x1, z0, z1, o = {}) => (x, y, z, n) => {
    if (!front(n) || x < x0 || x > x1 || z < z0 || z > z1) return null;
    const cw = (x1 - x0) / cols, rh = (z1 - z0) / rows, u = (x - x0) % cw, v = (z - z0) % rh, e = min(u, cw - u, v, rh - v);
    if (o.glass && floor((z - z0) / rh) >= rows - (o.glassRows || 1)) return e < 0.9 ? 0.15 : { m: "glass", a: (floor(x * 2 + z) % 5 === 0) ? 0.3 : 0 };
    return e < 0.6 ? -0.28 : e < 1.3 ? (u < v ? 0.18 : -0.12) : null;
  };
  // a quilt top (patchwork in the quilt / quilt2 / linen regions), rumpled for slept / unmade
  const quiltTex = (x0, y0) => (x, y, z, n) => (n[2] > 0.3 ? { m: ((floor((x - x0) / 4.4) + floor((y - y0) / 4.4)) % 3 === 0 ? "quiltBlue" : (floor((x - x0) / 4.4) + floor((y - y0) / 4.4)) % 3 === 1 ? "quiltRed" : "quiltCream"), a: (floor(x * 1.5 + y * 1.5) % 4 === 0) ? -0.12 : 0 } : { m: "quiltRed", a: -0.05 });
  // a bed's bedding: mattress, the quilt (made: square; slept: rumpled with a hump; unmade: turned back), pillows at the head
  function bedding(S, x0, x1, y0, y1, zb, st, o = {}) {
    const zt = zb + (o.thick ?? 3.6), lie = st === "slept", un = st === "unmade";
    S.box(x0, x1, y0, y1, zb, zt, "ticking", { part: "mattress", r: 1 });
    const qy0 = un ? y0 + (y1 - y0) * 0.45 : y0 + 4;
    S.fn([x0 - 0.6, qy0, zt - 1.2, x1 + 0.6, y1 + 0.8, zt + 2.4], (x, y, z) => { const hump = lie ? max(0, 1.6 - hypot((x - (x0 + x1) / 2) / 3.4, (y - (y0 + y1) / 2) / 8)) : 0, rum = lie || un ? sin(x * 0.5 + y * 0.3) * 0.25 : 0; return max(max(max(x0 - 0.6 - x, x - x1 - 0.6), max(qy0 - y, y - y1 - 0.8)), max(zt - 1.2 - z, z - (zt + 0.6 + hump + rum))); }, "quiltCream", { part: "quilt", tex: quiltTex(x0, qy0) });
    if (un) S.box(x0 - 0.4, x1 + 0.4, qy0 - 3, qy0, zt, zt + 1.4, "quiltCream", { part: "fold", r: 0.6, tex: quiltTex(x0, qy0) });
    const pw = (x1 - x0) > 22 ? 2 : 1;
    for (let i = 0; i < pw; i++) { const px = pw === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * (0.27 + i * 0.46); S.ell(px, y0 + 2.8, zt + 1, pw === 1 ? (x1 - x0) * 0.36 : (x1 - x0) * 0.2, 2.2, 1.3, "canopy", { part: "pillow" + i, tex: (x, y, z) => (lie && i === 0 && abs(x - px) < 2 && abs(y - y0 - 2.8) < 1 ? -0.2 : null) }); }
  }
  const LIE = (zt, len) => ({ x: 0, y: -len / 2, z: zt, dir: "S" });

  // ================================================================================================= BEDS
  const BEDSTATES = ["made", "slept", "unmade"];
  // the rope bed: a simple pine bedstead with turned posts, rope laced through the rails (seen at its sides), a tick on it
  def("bd_rope", { label: "Rope bed", w: 30, d: 44, states: BEDSTATES, h: 26, surface: { z: 15 }, lie: LIE(15, 44), tags: ["bed", "rope bed", "pine", "hired hand", "spare room"], regionMap: { pineW: "wood", rope: "detail", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", canopy: "linen3" },
    palettes: Object.assign({}, WOOD, QUILTS) }, (S, st) => {
    const y0 = -44, y1 = 0;
    for (const [x, y, h] of [[-14, y0 + 1, 26], [14, y0 + 1, 26], [-14, y1 - 1, 16], [14, y1 - 1, 16]]) S.cyl(x, y, 1.1, 0, h, "pineW", { part: "post" + x + y, prof: (t) => (t > 0.9 ? 1.3 : 1 + 0.12 * sin(t * 18)) });
    for (const s of [-1, 1]) S.box(s * 14 - 0.8, s * 14 + 0.8, y0 + 1, y1 - 1, 8, 11, "pineW", { part: "rail" + s, grain: "y", tex: (x, y, z, n) => (abs(n[0]) > 0.6 && abs(((y + 100) % 4) - 2) < 0.4 && abs(z - 9.5) < 0.6 ? { m: "rope" } : null) });
    S.box(-14, 14, y0 + 0.4, y0 + 1.6, 16, 24, "pineW", { part: "headboard", grain: "x" }); S.box(-14, 14, y1 - 1.6, y1 - 0.4, 8, 14, "pineW", { part: "footboard", grain: "x" });
    bedding(S, -13, 13, y0 + 2, y1 - 2, 11, st);
  });
  // the spool (Jenny Lind) bed: spool-turned head and foot boards, rails
  def("bd_spool", { label: "Spool bed (Jenny Lind)", w: 30, d: 44, states: BEDSTATES, h: 26, surface: { z: 15 }, lie: LIE(15, 44), tags: ["bed", "spool bed", "Jenny Lind", "maple", "turned"], regionMap: { mapleW: "wood", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", canopy: "linen3" },
    palettes: Object.assign({}, WOOD, QUILTS) }, (S, st) => {
    const y0 = -44, y1 = 0, spool = (t) => 0.75 + 0.35 * abs(sin(t * PI * 9));
    for (const [y, h] of [[y0 + 1, 26], [y1 - 1, 18]]) { for (const x of [-14, 14]) S.cyl(x, y, 1.2, 0, h, "mapleW", { part: "post" + x + y, prof: spool }); S.cylX(y, h - 1, 1, -14, 14, "mapleW", { part: "top" + y, prof: spool }); for (let i = 1; i < 7; i++) S.cyl(-14 + i * 4, y, 0.55, 12, h - 1.6, "mapleW", { part: "sp" + y + i, prof: spool }); }
    for (const s of [-1, 1]) S.box(s * 14 - 0.8, s * 14 + 0.8, y0 + 1, y1 - 1, 8, 11, "mapleW", { part: "rail" + s, grain: "y" });
    bedding(S, -13, 13, y0 + 2, y1 - 2, 11, st);
  });
  // the sleigh bed: scrolled head and foot boards curving out like a sleigh's, in mahogany-dark walnut
  def("bd_sleigh", { label: "Sleigh bed", w: 32, d: 46, states: BEDSTATES, h: 26, surface: { z: 15 }, lie: LIE(15, 46), tags: ["bed", "sleigh bed", "walnut", "scroll", "Empire"], regionMap: { walnut: "wood", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", canopy: "linen3" },
    palettes: Object.assign({}, WOOD, QUILTS) }, (S, st) => {
    const y0 = -46, y1 = 0;
    for (const [yc, hgt, sgn] of [[y0 + 2, 26, -1], [y1 - 2, 18, 1]]) S.fn([-15, yc - 4, 0, 15, yc + 4, hgt + 1], (x, y, z) => { const curl = sgn * (y - yc) - 1.6 * sin((z / hgt) * PI) - (z > hgt - 3 ? (z - hgt + 3) * 0.8 : 0); return max(max(abs(x) - 15, abs(curl) - 1.2), max(-z, z - hgt)); }, "walnut", { part: "board" + sgn, grain: "z", tex: (x, y, z, n) => (abs(n[1]) > 0.4 && abs(x) < 12 && z > 6 && z < hgt - 4 && abs(abs(x) - 6) > 5.4 ? -0.15 : null) });
    for (const s of [-1, 1]) S.box(s * 15 - 1, s * 15 + 1, y0 + 2, y1 - 2, 5, 11.4, "walnut", { part: "rail" + s, grain: "y", r: 0.6 });
    bedding(S, -14, 14, y0 + 3, y1 - 3, 11, st);
  });
  // the four-poster: tall turned posts, a tester frame with a canopy, curtains tied back (open) or drawn round (closed)
  def("bd_four_poster", { label: "Four-poster bed (canopy)", w: 34, d: 46, states: ["made", "slept", "unmade", "curtained"], h: 52, surface: { z: 15 }, lie: LIE(15, 46), tags: ["bed", "four-poster", "canopy", "curtains", "tester", "grand"],
    regionMap: { cherryW: "wood", canopy: "fabric", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2" }, palettes: Object.assign({ "rose canopy": { fabric: "#eeaabc" }, "green canopy": { fabric: "#a8c08a" } }, WOOD, QUILTS) }, (S, st) => {
    const y0 = -46, y1 = 0, closed = st === "curtained";
    for (const x of [-16, 16]) for (const y of [y0 + 1, y1 - 1]) S.cyl(x, y, 1.2, 0, 46, "cherryW", { part: "post" + x + y, prof: (t) => (t < 0.3 ? 1.3 : t < 0.36 ? 1.5 : 0.85 + 0.15 * sin(t * 30)) });
    S.box(-16, 16, y0 + 0.4, y0 + 1.6, 14, 30, "cherryW", { part: "headboard", grain: "x" });
    for (const s of [-1, 1]) S.box(s * 16 - 0.8, s * 16 + 0.8, y0 + 1, y1 - 1, 8, 11, "cherryW", { part: "rail" + s, grain: "y" });
    S.box(-16.6, 16.6, y0 + 0.4, y1 - 0.4, 45, 47, "canopy", { part: "tester", tex: (x, y, z, n) => (n[2] < 0.3 && floor(x * 0.8) % 2 === 0 ? -0.12 : null) });
    S.fn([-17, y0, 42, 17, y1, 45], (x, y, z) => max(max(abs(x) - 16.8, max(y0 + 0.2 - y, y - y1 + 0.2)), max(42 + 0.6 * abs(sin(x * 0.7 + y * 0.7)) - z, z - 45)), "canopy", { part: "valance" });
    if (!closed) bedding(S, -15, 15, y0 + 2, y1 - 2, 11, st);
    for (const x of [-16, 16]) for (const y of [y0 + 1, y1 - 1]) {
      if (closed) S.fn([x - 2, y - 2, 6, x + 2, y + 2, 44], (px, py, pz) => max(hypot(px - x, py - y) - 1.6 - 0.3 * sin(pz * 0.8), max(6 - pz, pz - 44)), "canopy", { part: "curtain" + x + y });
      else S.fn([x - 1.6, y - 1.6, 14, x + 1.6, y + 1.6, 44], (px, py, pz) => { const tie = abs(pz - 26) < 1 ? 0.6 : 1; return max(hypot(px - x, py - y) - (1.1 + 0.4 * (pz > 26 ? (pz - 26) / 18 : (26 - pz) / 12)) * tie, max(14 - pz, pz - 44)); }, "canopy", { part: "curtain" + x + y });
    }
    if (closed) for (const s of [-1, 1]) S.box(s * 16 - 0.4, s * 16 + 0.4, y0 + 2, y1 - 2, 8, 44, "canopy", { part: "side" + s, tex: (x, y) => (floor(y * 0.5) % 2 ? -0.12 : 0.05) });
  });
  // the brass bed: tubular brass head and foot with finials and rosettes, an iron-rail frame
  def("bd_brass", { label: "Brass bed", w: 32, d: 44, states: BEDSTATES, h: 28, surface: { z: 15 }, lie: LIE(15, 44), tags: ["bed", "brass bed", "brass", "Victorian", "town"], regionMap: { brass: "metal", ironBlk: "metal2", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", canopy: "linen3" },
    palettes: Object.assign({ "white iron": { metal: "#f2ecdc" }, "nickel": { metal: "#c8d0dc" } }, QUILTS) }, (S, st) => {
    const y0 = -44, y1 = 0;
    for (const [y, h] of [[y0 + 1, 28], [y1 - 1, 19]]) {
      for (const x of [-15, 15]) { S.rod([x, y, 0], [x, y, h], 0.8, "brass", { part: "post" + x + y }); S.ell(x, y, h + 1, 1.3, 1.3, 1.3, "brass", { part: "finial" + x + y, d: 2 }); }
      S.rod([-15, y, h - 1], [15, y, h - 1], 0.6, "brass", { part: "toprail" + y }); S.rod([-15, y, 12], [15, y, 12], 0.5, "brass", { part: "lowrail" + y });
      for (let i = 1; i < 6; i++) S.rod([-15 + i * 5, y, 12], [-15 + i * 5, y, h - 1], 0.35, "brass", { part: "bar" + y + i });
      S.torus(0, y, (12 + h - 1) / 2, 2.2, 0.35, "y", "brass", { part: "rosette" + y });
    }
    for (const s of [-1, 1]) S.box(s * 15 - 0.5, s * 15 + 0.5, y0 + 1, y1 - 1, 9, 10.4, "ironBlk", { part: "rail" + s });
    bedding(S, -14, 14, y0 + 2, y1 - 2, 10.4, st);
  });
  // the cot (camp bed): canvas stretched on folding X-legs; a grey blanket
  def("bd_cot", { label: "Cot (camp bed)", w: 18, d: 40, states: BEDSTATES, h: 10, surface: { z: 9 }, lie: LIE(9, 40), tags: ["cot", "camp bed", "folding", "canvas", "guest", "army"], regionMap: { oak: "wood", canvasC: "fabric", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", ticking: "linen", canopy: "linen3" },
    palettes: Object.assign({ "khaki": { fabric: "#b4a87a" } }, QUILTS) }, (S, st) => {
    const y0 = -40, y1 = 0;
    for (const s of [-1, 1]) S.cylY(s * 8, 8, 0.6, y0 + 1, y1 - 1, "oak", { part: "pole" + s });
    for (const y of [y0 + 4, y1 - 4, -20]) for (const s of [-1, 1]) S.rod([s * 8, y, 8], [-s * 8, y, 0], 0.5, "oak", { part: "leg" + y + s });
    S.fn([-8.6, y0 + 1, 7, 8.6, y1 - 1, 9.4], (x, y, z) => max(max(abs(x) - 8.4, max(y0 + 1 - y, y - y1 + 1)), max(7.4 + 0.6 * (1 - (x / 8.4) ** 2) - z - 0.6, z - 9 + 0.6 * (1 - (x / 8.4) ** 2))), "canvasC", { part: "canvas" });
    if (st !== "unmade") S.box(-7.6, 7.6, y0 + 9, y1 - 2, 8.6, 9.8, "quiltRed", { part: "blanket", r: 0.6 }); S.box(-7.8, 7.8, y0 + 11.4, y0 + 12.8, 8.6, 10, "quiltBlue", { part: "stripe" });
    S.ell(0, y0 + 4, 9.6, 5, 2.2, 1.2, "canopy", { part: "pillow" });
  });
  // the hired hand's bed: narrow, plain, a straw tick and a patched blanket
  def("bd_hired", { label: "Hired hand's bed (narrow)", w: 20, d: 42, states: BEDSTATES, h: 20, surface: { z: 14 }, lie: LIE(14, 42), tags: ["bed", "narrow", "hired hand", "plain", "attic", "bunkhouse"], regionMap: { pineW: "wood", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", canopy: "linen3" },
    palettes: Object.assign({}, WOOD, QUILTS) }, (S, st) => {
    const y0 = -42, y1 = 0;
    for (const [y, h] of [[y0 + 1, 20], [y1 - 1, 13]]) { for (const x of [-9.4, 9.4]) S.box(x - 1, x + 1, y - 1, y + 1, 0, h, "pineW", { part: "post" + x + y, grain: "z" }); S.box(-9.4, 9.4, y - 0.6, y + 0.6, h - 6, h - 1, "pineW", { part: "board" + y, grain: "x" }); }
    for (const s of [-1, 1]) S.box(s * 9.4 - 0.6, s * 9.4 + 0.6, y0 + 1, y1 - 1, 7, 10, "pineW", { part: "rail" + s, grain: "y" });
    bedding(S, -8.6, 8.6, y0 + 2, y1 - 2, 10, st, { thick: 3 });
  });
  // a child's iron crib: high railed sides (one let down when the baby's being lifted), a little quilt
  def("bd_crib_iron", { label: "Child's iron crib", w: 18, d: 30, states: ["made", "slept", "side down"], h: 24, surface: { z: 12 }, lie: LIE(12, 30), tags: ["crib", "cot", "baby", "iron", "nursery", "child"], regionMap: { coopWhite: "metal", brass: "metal2", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", canopy: "linen3" },
    palettes: Object.assign({ "black iron": { metal: "#4e4a56" }, "pink": { metal: "#e8b4c0" } }, QUILTS) }, (S, st) => {
    const y0 = -30, y1 = 0, down = st === "side down";
    if (!FH.PAL3.coopWhite) FH.PAL3.coopWhite = ["#fffaf0", "#ece2cc", "#c8baa0", "#988a72"];
    for (const x of [-8.4, 8.4]) for (const y of [y0 + 1, y1 - 1]) { S.rod([x, y, 0], [x, y, 24], 0.6, "coopWhite", { part: "post" + x + y }); S.ell(x, y, 24.6, 0.9, 0.9, 0.9, "brass", { part: "knob" + x + y, d: 2 }); }
    const side = (x0, x1, ya, yb, zlo, zhi, part) => { S.rod([x0, ya, zhi], [x1, yb, zhi], 0.4, "coopWhite", { part: part + "t" }); S.rod([x0, ya, zlo], [x1, yb, zlo], 0.4, "coopWhite", { part: part + "b" }); const n = 8; for (let i = 1; i < n; i++) { const t = i / n; S.rod([x0 + (x1 - x0) * t, ya + (yb - ya) * t, zlo], [x0 + (x1 - x0) * t, ya + (yb - ya) * t, zhi], 0.25, "coopWhite", { part: part + i }); } };
    side(-8.4, 8.4, y0 + 1, y0 + 1, 8, 22, "head"); side(-8.4, 8.4, y1 - 1, y1 - 1, 8, 20, "foot"); side(-8.4, -8.4, y0 + 1, y1 - 1, 8, 20, "left"); side(8.4, 8.4, y0 + 1, y1 - 1, down ? 2 : 8, down ? 10 : 20, "right");
    bedding(S, -7.6, 7.6, y0 + 2, y1 - 2, 9, st === "slept" ? "slept" : "made", { thick: 2.4 });
  });
  // a doll's bed (a toy: a little spool bed with a doll tucked in)
  def("bd_doll", { cat: "Toys", label: "Doll's bed (a doll tucked in)", mount: "floor", w: 10, d: 16, states: ["doll", "empty"], h: 8, solid: false, tags: ["doll's bed", "toy", "doll", "nursery", "Pip"], regionMap: { mapleW: "wood", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2", ticking: "linen", canopy: "linen3", skin: "contents" },
    palettes: Object.assign({}, WOOD, QUILTS) }, (S, st) => {
    const y0 = -16, y1 = 0;
    for (const [y, h] of [[y0 + 0.6, 8], [y1 - 0.6, 6]]) { for (const x of [-4.6, 4.6]) S.cyl(x, y, 0.6, 0, h, "mapleW", { part: "post" + x + y }); S.box(-4.6, 4.6, y - 0.4, y + 0.4, h - 3, h - 0.6, "mapleW", { part: "board" + y }); }
    for (const s of [-1, 1]) S.box(s * 4.6 - 0.4, s * 4.6 + 0.4, y0 + 0.6, y1 - 0.6, 2.4, 3.6, "mapleW", { part: "rail" + s });
    S.box(-4.2, 4.2, y0 + 1, y1 - 1, 3, 4.4, "ticking", { part: "mattress", r: 0.4 });
    S.box(-4.4, 4.4, y0 + 5, y1 - 1, 4.4, 5.2, "quiltCream", { part: "quilt", tex: quiltTex(-4.4, y0 + 5) });
    if (st === "doll") { S.ell(0, y0 + 3, 5.4, 1.4, 1.2, 1.2, "skin", { part: "head" }); S.ell(0, y0 + 2.6, 6.2, 1.5, 1, 0.7, "brown", { part: "hair" }); }
    S.ell(0, y0 + 2.4, 4.8, 2.6, 1.4, 0.8, "canopy", { part: "pillow" });
  });
  for (const k of ["skin", "brown"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= STORAGE
  // the jelly cupboard: a short cupboard with two panelled doors, a gallery rail on top, jars inside when open
  def("sg_jelly_cupboard", { label: "Jelly cupboard", w: 24, d: 12, states: ["shut", "open"], h: 34, surface: { z: 30 }, interact: { label: "Open the cupboard" }, tags: ["jelly cupboard", "cupboard", "preserves", "jars", "pantry", "kitchen"],
    regionMap: { pineW: "wood", brass: "metal", jam: "contents", peach: "contents2", glass: "glass" }, palettes: Object.assign({ "red milk paint": { wood: "#b05a46" } }, WOOD) }, (S, st) => {
    const cy = -6, open = st === "open";
    S.box(-12, 12, cy - 6, cy + 6, 0, 30, "pineW", { part: "case", grain: "z", cut: open ? [Box(-11, 11, cy - 5, cy + 7, 2, 28)] : null, tex: open ? null : panels(2, 2, -11, 11, 2.4, 28) });
    S.box(-12, 12, cy - 6, cy - 4.8, 30, 33.4, "pineW", { part: "gallery", grain: "x" }); for (const s of [-1, 1]) S.box(s * 12 - 1, s * 12, cy - 6, cy + 6, 30, 32, "pineW", { part: "galside" + s });
    if (open) { for (const z of [10, 19]) S.box(-11, 11, cy - 5, cy + 5, z, z + 0.8, "pineW", { part: "shelf" + z }); for (let i = 0; i < 8; i++) { const x = -8.6 + (i % 4) * 5.6, z = i < 4 ? 2.6 : 10.8; S.cyl(x, cy, 1.8, z, z + 5, "glass", { part: "jar" + i, tex: (px, py, pz) => (pz < z + 3.8 ? { m: i % 2 ? "jam" : "peach", a: 0.05 } : null) }); } for (const s of [-1, 1]) S.add(S.turned(Box(s < 0 ? -11 : 0, s < 0 ? 0 : 11, cy + 6, cy + 7, 2.4, 28), "z", [s * 11, cy + 6.5, 0], s * 1.9), "pineW", { part: "door" + s, tex: panels(1, 2, -12, 12, 2.4, 28) }); }
    else S.ell(0, cy + 6.2, 15, 0.5, 0.4, 0.5, "brass", { part: "knob", d: 3 });
  });
  for (const k of ["jam", "peach", "glass"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the step-back cupboard: a deep base with doors and drawers, the open plate shelves above set back, a cornice
  def("sg_stepback", { label: "Step-back cupboard", w: 30, d: 16, states: ["dressed", "bare"], h: 58, surface: { z: 22 }, tags: ["cupboard", "step-back", "hutch", "plates", "kitchen", "dresser"],
    regionMap: { pineW: "wood", milkPaint: "paint", china: "ceramic", cobalt: "detail", brass: "metal" }, palettes: Object.assign({ "red inside": { paint: "#b05a46" }, "green inside": { paint: "#80b0a0" } }, WOOD) }, (S, st) => {
    const cy = -8;
    S.box(-15, 15, cy - 8, cy + 8, 0, 21, "pineW", { part: "base", grain: "z", tex: (x, y, z, n) => (front(n) && z > 16 ? (abs(x) < 0.4 || abs(z - 16) < 0.3 ? -0.28 : abs(z - 18.5) < 0.4 && abs(abs(x) - 7.5) < 1 ? { m: "brass", d: 2 } : null) : panels(2, 1, -14, 14, 1.6, 15.4)(x, y, z, n)) });
    S.box(-15.4, 15.4, cy - 8.2, cy + 8.4, 21, 22.4, "pineW", { part: "counter", grain: "x" });
    S.box(-14, 14, cy - 8, cy - 1, 22.4, 54, "milkPaint", { part: "upper", cut: [Box(-12.6, 12.6, cy - 6.6, cy + 1, 23, 52.6)], tex: (x, y, z, n) => (abs(n[0]) > 0.5 || n[1] < -0.5 ? { m: "pineW" } : null) });
    for (const z of [32, 42]) S.box(-12.6, 12.6, cy - 6.6, cy - 1.2, z, z + 0.8, "pineW", { part: "shelf" + z, tex: (x, y, z2, n) => (top(n) && abs(y - cy + 2.4) < 0.3 ? -0.35 : null) });
    S.box(-15.6, 15.6, cy - 8.4, cy - 0.2, 54, 57, "pineW", { part: "cornice", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - 55.4) < 0.4 ? 0.25 : null) });
    if (st === "dressed") for (const [z, n] of [[23.2, 4], [32.8, 4], [42.8, 3]]) for (let i = 0; i < n; i++) { const x = -9 + i * (18 / (n - 1)); S.add(S.turned(K.shapes.Cyl(x, cy - 2.6, 3.4, 3.4, z + 3.35, z + 3.85), "x", [x, cy - 2.6, z + 3.6], -1.3), "china", { part: "plate" + z + i, tex: (px, py, pz, nn) => (nn[1] > 0.2 && hypot(px - x, pz - z - 3.8) > 2.6 ? { m: "cobalt", d: 2 } : null) }); }
  });
  // a corner cupboard: a three-sided cupboard for a corner (it stands turned 45°), glazed doors above with china, panelled below
  def("sg_corner_cupboard", { label: "Corner cupboard (glazed top)", w: 28, d: 14, h: 56, tags: ["corner cupboard", "cupboard", "china", "glazed", "dining", "corner"], regionMap: { cherryW: "wood", glass: "glass", china: "ceramic", cobalt: "detail" } }, (S) => {
    const cy = -7, body = (y, z0, z1) => K.shapes.Fn([-14, cy - 7, z0, 14, cy + 7, z1], (x, yy, z) => max(max(abs(x) - 14 + max(0, yy - (cy + 2)) * 1.2, max(cy - 7 - yy, yy - (cy + 7))), max(z0 - z, z - z1)));
    S.add(body(0, 0, 24), "cherryW", { part: "base", tex: (x, y, z, n) => (n[1] > 0.6 ? panels(2, 1, -7, 7, 2, 22)(x, y, z, n) : null) });
    S.add(body(0, 24, 52), "cherryW", { part: "top", tex: (x, y, z, n) => (n[1] > 0.6 && abs(x) < 7 && z > 26 && z < 50 ? (abs(x) < 0.4 || abs(((z - 26) % 8)) < 0.4 || abs(abs(x) - 6.6) < 0.4 ? 0.1 : { m: "glass", a: (floor((x + z) * 0.7) % 5 === 0) ? 0.3 : -0.1 }) : null) });
    S.add(body(0, 52, 55), "cherryW", { part: "cornice", tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - 53.4) < 0.4 ? 0.25 : null) });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) S.add(S.turned(K.shapes.Cyl(-3.4 + j * 6.8, cy + 3, 2.4, 2.4, 28.8 + i * 8, 29.2 + i * 8), "x", [-3.4 + j * 6.8, cy + 3, 29 + i * 8], -1.35), "china", { part: "plate" + i + j, tex: (x, y, z, n) => (n[1] > 0.2 && hypot(x + 3.4 - j * 6.8, z - 29.3 - i * 8) > 1.8 ? { m: "cobalt", d: 2 } : null) });
  });
  // a hanging wall cupboard: a small cupboard on the wall, one panelled door and a little shelf under
  def("sg_wall_cupboard", { label: "Wall cupboard (hanging)", mount: "wall", against: "wall", solid: false, z: 30, w: 16, d: 8, states: ["shut", "open"], h: 20, interact: { label: "Open the cupboard" }, tags: ["wall cupboard", "cupboard", "hanging", "medicine", "spices", "kitchen"],
    regionMap: { pineW: "wood", brass: "metal", glass: "glass", crock: "ceramic" }, palettes: Object.assign({ "painted red": { wood: "#b05a46" } }, WOOD) }, (S, st) => {
    const open = st === "open";
    S.box(-8, 8, -8, -1, 3, 20, "pineW", { part: "case", grain: "z", cut: open ? [Box(-7, 7, -7, 0, 4, 19)] : null });
    if (open) { S.add(S.turned(Box(-7, 7, -1, 0, 4, 19), "z", [7, -0.5, 0], 1.9), "pineW", { part: "door", tex: panels(1, 1, -7, 7, 5, 18) }); S.box(-7, 7, -7, -1, 11, 11.6, "pineW", { part: "shelf" }); for (let i = 0; i < 3; i++) S.cyl(-4 + i * 4, -4, 1.2, 4, 7.6 + i, i === 1 ? "crock" : "glass", { part: "bottle" + i }); }
    else { S.box(-7, 7, -1, 0, 4, 19, "pineW", { part: "door", tex: panels(1, 1, -7, 7, 5, 18) }); S.ell(5.6, 0.2, 11.6, 0.4, 0.4, 0.4, "brass", { part: "knob", d: 3 }); }
    S.box(-8, 8, -8, 0, 0, 1, "pineW", { part: "shelf2" }); for (const s of [-1, 1]) S.add(S.turned(Box(s * 6.6 - 0.4, s * 6.6 + 0.4, -8, -2, 1, 3), "x", [0, -8, 3], 0), "pineW", { part: "bracket" + s });
  });
  for (const k of ["crock"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the sideboard: a long low cabinet on turned legs, drawers over doors, a backsplash with a little shelf; a tureen and
  // candlesticks on it (dressed)
  def("sg_sideboard", { label: "Sideboard (buffet)", w: 40, d: 14, states: ["dressed", "bare"], h: 30, surface: { z: 20 }, tags: ["sideboard", "buffet", "dining", "drawers", "silver"], regionMap: { cherryW: "wood", brass: "metal", china: "ceramic", pewter: "metal2" }, palettes: WOOD }, (S, st) => {
    const cy = -7;
    for (const x of [-18.6, 18.6]) for (const y of [cy - 5.6, cy + 5.6]) S.cyl(x, y, 0.9, 0, 6, "cherryW", { part: "leg" + x + y, prof: (t) => 0.8 + 0.3 * sin(t * PI) });
    S.box(-20, 20, cy - 7, cy + 7, 6, 19, "cherryW", { part: "case", grain: "x", tex: (x, y, z, n) => (front(n) && z > 15 ? (abs(z - 15) < 0.3 || abs(((x + 40) % 13.3)) < 0.35 ? -0.28 : abs(z - 17) < 0.4 && abs(((x + 40) % 13.3) - 6.65) < 0.8 ? { m: "brass", d: 2 } : null) : panels(3, 1, -19, 19, 7, 14.6)(x, y, z, n)) });
    S.box(-20.6, 20.6, cy - 7.2, cy + 7.6, 19, 20.2, "cherryW", { part: "top", grain: "x" }); S.box(-20, 20, cy - 7, cy - 6, 20.2, 28, "cherryW", { part: "splash", grain: "x" }); S.box(-20, 20, cy - 7, cy - 4, 25, 25.8, "cherryW", { part: "shelf" });
    if (st === "dressed") { K.vessel(S, 0, cy, 4, 20.2, 24, "china", { t: 0.4, part: "tureen", gloss: 0.2 }); S.ell(0, cy, 24.6, 3.4, 3.4, 1.4, "china", { part: "lid" }); for (const s of [-1, 1]) { S.cyl(s * 13, cy, 1.4, 20.2, 21, "pewter", { part: "cs" + s }); S.cyl(s * 13, cy, 0.5, 21, 26, "pewter", { part: "csstem" + s }); S.cyl(s * 13, cy, 0.5, 26, 30, "wax", { part: "candle" + s }); } }
  });
  for (const k of ["pewter", "wax"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the secretary: a slant-front desk below (pigeonholes and a writing surface when open), a glazed bookcase above
  def("sg_secretary", { label: "Secretary (desk and bookcase)", w: 30, d: 16, states: ["shut", "open"], h: 64, interact: { label: "Open the secretary" }, tags: ["secretary", "desk", "bookcase", "slant front", "pigeonholes", "parlour"],
    regionMap: { walnut: "wood", glass: "glass", paper: "paper", bookRed: "contents", bookGreen: "contents2", brass: "metal" }, palettes: WOOD }, (S, st) => {
    const cy = -8, open = st === "open";
    S.box(-15, 15, cy - 8, cy + 8, 0, 20, "walnut", { part: "base", grain: "x", tex: (x, y, z, n) => (front(n) ? ((z < 18 && abs(((z + 100) % 6)) < 0.3) ? -0.3 : abs(((z + 100) % 6) - 3) < 0.4 && abs(abs(x) - 8) < 1 ? { m: "brass", d: 2 } : null) : null) });
    if (open) { S.box(-15, 15, cy - 8, cy + 4, 20, 30, "walnut", { part: "desk", cut: [Box(-14, 14, cy - 7, cy + 5, 21, 29)] }); for (let i = 0; i < 6; i++) S.box(-13 + i * 4.6, -12.4 + i * 4.6, cy - 7, cy - 1, 23, 29, "walnut", { part: "ph" + i }); S.box(-14, 14, cy - 7, cy - 1, 25.6, 26.2, "walnut", { part: "phshelf" }); S.box(-15, 15, cy + 4, cy + 12, 19.4, 20.4, "walnut", { part: "lid", tex: (x, y, z, n) => (top(n) && abs(x) < 10 && abs(y - cy - 8) < 2.6 ? { m: "leather" } : null) }); S.box(-4, 4, cy + 6, cy + 10, 20.4, 20.8, "paper", { part: "letter" }); }
    else S.fn([-15, cy - 8, 20, 15, cy + 8, 30], (x, y, z) => max(max(abs(x) - 15, max(cy - 8 - y, y - cy - 8 + (z - 20) * 1.2)), max(20 - z, z - 30)), "walnut", { part: "slant", grain: "x", tex: (x, y, z, n) => (n[2] > 0.3 && n[1] > 0.3 && abs(x) < 1.2 && abs(z - 26) < 1 ? { m: "brass", d: 2 } : null) });
    S.box(-14, 14, cy - 8, cy - 1, 30, 60, "walnut", { part: "case", grain: "z", tex: (x, y, z, n) => (front(n) && abs(x) < 13 && z > 31 && z < 59 ? (abs(x) < 0.5 || abs(abs(x) - 12.6) < 0.5 ? 0.1 : { m: "glass", a: floor((x + z) * 0.6) % 6 === 0 ? 0.3 : -0.15 }) : null) });
    for (const z of [38, 46, 53]) for (let i = 0; i < 9; i++) S.box(-12 + i * 2.7, -10 + i * 2.7, cy - 7, cy - 3, z - 6.4 + (i % 3) * 0.6, z, i % 3 === 1 ? "bookGreen" : "bookRed", { part: "bk" + z + i });
    S.box(-15, 15, cy - 8.4, cy + 0.2, 60, 63, "walnut", { part: "cornice", grain: "x" });
  });
  for (const k of ["paper", "bookRed", "bookGreen", "leather"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // a glass-door bookcase: two glazed doors over rows of books
  def("sg_bookcase_glass", { label: "Glass-door bookcase", w: 28, d: 12, h: 48, tags: ["bookcase", "books", "glass doors", "library", "parlour"], regionMap: { oak: "wood", glass: "glass", bookRed: "contents", bookGreen: "contents2", bookBlue: "contents3", brass: "metal" }, palettes: WOOD }, (S) => {
    const cy = -6;
    S.box(-14, 14, cy - 6, cy + 6, 0, 46, "oak", { part: "case", grain: "z", tex: (x, y, z, n) => (front(n) && z > 4 && z < 44 && abs(x) < 13 ? (abs(x) < 0.5 || abs(abs(x) - 12.6) < 0.5 || abs(z - 4.4) < 0.4 || abs(z - 43.6) < 0.4 ? 0.1 : { m: "glass", a: floor((x + z) * 0.6) % 6 === 0 ? 0.35 : -0.2 }) : null) });
    for (const [z, h] of [[5, 8], [15, 9], [26, 8], [36, 7]]) for (let i = 0; i < 10; i++) S.box(-12.4 + i * 2.5, -10.4 + i * 2.5, cy + 2, cy + 5.6, z, z + h - (i % 3) * 0.8, ["bookRed", "bookGreen", "bookBlue"][i % 3], { part: "b" + z + i });
    S.box(-14.6, 14.6, cy - 6.4, cy + 6.6, 46, 48.6, "oak", { part: "cornice", grain: "x" }); S.ell(0, cy + 6.4, 24, 0.5, 0.4, 0.6, "brass", { part: "key", d: 3 });
  });
  for (const k of ["bookBlue"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the blanket rack: a free-standing rack of three rails, blankets and a quilt folded over them
  def("sg_blanket_rack", { label: "Blanket rack", w: 26, d: 8, states: ["blankets", "empty"], h: 26, tags: ["blanket rack", "quilt rack", "blankets", "bedroom", "linen"], regionMap: { pineW: "wood", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen" }, palettes: Object.assign({}, WOOD, QUILTS) }, (S, st) => {
    const cy = -4;
    for (const s of [-1, 1]) { S.box(s * 12 - 0.8, s * 12 + 0.8, cy - 0.8, cy + 0.8, 0, 24, "pineW", { part: "end" + s, grain: "z" }); S.box(s * 12 - 0.8, s * 12 + 0.8, cy - 4, cy + 4, 0, 1.2, "pineW", { part: "foot" + s }); }
    for (const z of [8, 15, 22]) S.cylX(cy, z, 0.6, -12, 12, "pineW", { part: "rail" + z });
    if (st === "blankets") for (const [z, m, w] of [[22, "quiltCream", 10], [15, "quiltBlue", 9], [8, "quiltRed", 8]]) S.fn([-10, cy - 2, z - w, 10, cy + 2, z + 1.2], (x, y, zz) => max(max(abs(x) - 9.6, abs(abs(y - cy) - 0.9) - 0.5), max(z - w - zz + (abs(y - cy) < 0.9 ? 99 : 0) * 0, zz - z - 0.9)), m, { part: "blanket" + z, tex: m === "quiltCream" ? quiltTex(-10, cy) : (x, y, zz) => (abs(zz - z + w * 0.5) < 0.6 ? { m: "quiltCream" } : null) });
  });
  // a quilt rack: a smaller two-rail rack with one quilt spread over it, by the bed
  def("sg_quilt_rack", { label: "Quilt rack", w: 20, d: 7, h: 22, tags: ["quilt rack", "quilt", "bedroom", "display"], regionMap: { mapleW: "wood", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen" }, palettes: Object.assign({}, WOOD, QUILTS) }, (S) => {
    const cy = -3.5;
    for (const s of [-1, 1]) { S.cyl(s * 9, cy, 0.7, 0, 20, "mapleW", { part: "post" + s, prof: (t) => 0.9 + 0.2 * abs(sin(t * PI * 4)) }); S.box(s * 9 - 0.6, s * 9 + 0.6, cy - 3.4, cy + 3.4, 0, 1, "mapleW", { part: "foot" + s }); }
    S.cylX(cy, 19, 0.5, -9, 9, "mapleW", { part: "rail" }); S.cylX(cy, 6, 0.5, -9, 9, "mapleW", { part: "rail2" });
    S.fn([-8.4, cy - 2.4, 4, 8.4, cy + 2.4, 20], (x, y, z) => max(max(abs(x) - 8.2, abs(abs(y - cy) - (20 - z) * 0.08) - 0.5), max(4 - z, z - 19.8)), "quiltCream", { part: "quilt", tex: (x, y, z) => ({ m: ((floor((x + 9) / 3.4) + floor(z / 3.4)) % 3 === 0 ? "quiltRed" : (floor((x + 9) / 3.4) + floor(z / 3.4)) % 3 === 1 ? "quiltBlue" : "quiltCream") }) });
  });
  // the boot box: a low lidded pine box by the back door, boots on top
  def("sg_boot_box", { label: "Boot box", w: 22, d: 12, states: ["boots", "bare"], h: 14, surface: { z: 9 }, tags: ["boot box", "boots", "back door", "mud room", "box"], regionMap: { pineW: "wood", leather: "fabric", brown: "fabric2" }, palettes: WOOD }, (S, st) => {
    const cy = -6;
    S.box(-11, 11, cy - 6, cy + 6, 0, 8, "pineW", { part: "box", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - 4) < 0.3 ? -0.2 : null) }); S.box(-11.4, 11.4, cy - 6.4, cy + 6.4, 8, 9, "pineW", { part: "lid", grain: "x" });
    if (st === "boots") for (const [x, m] of [[-6, "leather"], [-2.4, "leather"], [3.6, "brown"], [7.2, "brown"]]) { S.box(x - 1.4, x + 1.4, cy - 3, cy + 3, 9, 11, m, { part: "boot" + x, r: 0.6 }); S.box(x - 1.3, x + 1.3, cy - 3, cy - 0.4, 11, 15, m, { part: "shaft" + x, r: 0.5 }); }
  });
  // the wood box: a big box by the stove, a slanted lid; full of split stove wood (lid up) / shut
  def("sg_wood_box", { label: "Wood box (by the stove)", w: 24, d: 14, states: ["full", "shut", "low"], h: 18, tags: ["wood box", "firewood", "stove", "kindling", "kitchen"], regionMap: { pineW: "wood", barnPaint: "paint", splitWood: "contents", bark: "contents2" },
    palettes: { "painted red": { paint: "#b05a46" }, "painted green": { paint: "#80b0a0" }, "plain pine": { paint: "#d4a670" } } }, (S, st) => {
    const cy = -7, shut = st === "shut";
    S.box(-12, 12, cy - 7, cy + 7, 0, 14, "barnPaint", { part: "box", grain: "x", cut: shut ? null : [Box(-11, 11, cy - 6, cy + 6, 1.4, 16)], tex: (x, y, z, n) => (abs(n[1]) > 0.5 && abs(z - 7) < 0.3 ? -0.2 : null) });
    S.box(-12, 12, cy - 7, cy - 5.6, 14, 18, "barnPaint", { part: "back" });
    if (shut) S.add(S.turned(Box(-12, 12, cy - 5.6, cy + 7.4, 14, 15), "x", [0, cy - 5.6, 14], 0.1), "pineW", { part: "lid" });
    else { S.add(S.turned(Box(-12, 12, cy - 6.6, cy - 5.6, 14, 27), "x", [0, cy - 5.6, 14], -0.2), "pineW", { part: "lid" }); const rows = st === "full" ? 4 : 2; for (let r = 0; r < rows; r++) for (let i = 0; i < 7; i++) S.cylX(cy - 4 + (i % 3) * 3.6, 2.6 + r * 2.8, 1.3, -10.6 + (i % 2) * 0.8, 10.4 - (i % 2) * 0.8, H(i, r) > 0.4 ? "splitWood" : "bark", { part: "w" + r + i, tex: (x, y, z, n) => (abs(n[0]) > 0.6 ? -0.15 : null) }); }
  });
  for (const k of ["splitWood", "bark"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k] || ["#f2d4a2", "#d8b07a", "#ae8452", "#7a5a34"];
  // a hatbox stack: three round band-boxes of wallpapered pasteboard, graded, one with a ribbon
  def("sg_hatboxes", { label: "Hatbox stack", w: 16, d: 14, h: 18, solid: false, tags: ["hatbox", "band box", "hats", "bonnets", "wardrobe", "attic"], regionMap: { hatbox: "fabric", hatbox2: "fabric2", hatbox3: "fabric3", ribbonRed: "detail" },
    palettes: { "all rose": { fabric2: "#e09ca2", fabric3: "#e09ca2" }, "faded": { fabric: "#e8d4c8", fabric2: "#c8d4dc" } } }, (S) => {
    const cy = -7, sprig = (m) => (x, y, z, n) => (n[2] > 0.5 ? null : (floor(atan2(y - cy, x) * 6 + z) % 3 === 0 ? { m, a: -0.25 } : null));
    S.cyl(0, cy, 7.4, 0, 7, "hatbox", { ry: 6.4, part: "b1", tex: sprig("hatbox") }); S.cyl(0, cy, 7.8, 6, 7.6, "hatbox", { ry: 6.8, part: "lid1" });
    S.cyl(0.6, cy, 6, 7.6, 12.6, "hatbox2", { ry: 5.2, part: "b2", tex: sprig("hatbox2") }); S.cyl(0.6, cy, 6.3, 11.8, 13.2, "hatbox2", { ry: 5.5, part: "lid2" });
    S.cyl(-0.4, cy, 4.4, 13.2, 16.6, "hatbox3", { ry: 3.8, part: "b3" }); S.cyl(-0.4, cy, 4.6, 16, 17.4, "hatbox3", { ry: 4, part: "lid3", tex: (x, y, z, n) => (abs(x + 0.4) < 0.5 ? { m: "ribbonRed" } : null) });
  });
  if (!FH.PAL3.ribbonRed) FH.PAL3.ribbonRed = P.ribbonRed = ["#f07a7a", "#c84a4a", "#9a3236", "#6a2026"];
  // the dough box: a dovetailed trough with a lid on splayed legs (bread rising under the lid; open: the dough)
  def("sg_dough_box", { label: "Dough box (on legs)", w: 26, d: 14, states: ["shut", "open"], h: 20, surface: { z: 19 }, interact: { label: "Look at the dough" }, tags: ["dough box", "bread", "rising", "trough", "kitchen", "baking"], regionMap: { pineW: "wood", dough: "contents", linen: "fabric" }, palettes: WOOD }, (S, st) => {
    const cy = -7;
    for (const x of [-10, 10]) for (const y of [cy - 4.6, cy + 4.6]) S.rod([x * 0.9, y * 0.95 + cy * 0.05, 12], [x, y + (y > cy ? 1 : -1), 0], 0.8, "pineW", { part: "leg" + x + y });
    S.fn([-13, cy - 7, 12, 13, cy + 7, 19], (x, y, z) => { const sp = (z - 12) * 0.35; return max(max(abs(x) - 11.4 - sp, abs(y - cy) - 5.6 - sp), max(12 - z, z - 19)); }, "pineW", { part: "trough", grain: "x", cut: st === "open" ? [K.shapes.Fn([-12, cy - 6, 13, 12, cy + 6, 20], (x, y, z) => { const sp = (z - 12) * 0.35; return max(max(abs(x) - 10.6 - sp, abs(y - cy) - 4.8 - sp), 13 - z); })] : null });
    if (st === "open") { S.ell(0, cy, 15.4, 9, 4.4, 2.4, "dough", { part: "dough", tex: (x, y, z, n) => (n[2] > 0.6 && H(floor(x * 2), floor(y * 2)) > 0.85 ? -0.15 : null) }); S.add(S.turned(Box(-13.6, 13.6, cy - 8, cy - 7, 19, 31), "x", [0, cy - 7, 19], -0.25), "pineW", { part: "lid" }); }
    else S.box(-13.6, 13.6, cy - 8, cy + 8, 19, 20.2, "pineW", { part: "lid", grain: "x" });
  });
  for (const k of ["dough", "linen"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= DESKS
  // the rolltop desk: a pedestal desk (drawers each side), the tambour rolled up over pigeonholes (open) / down (shut)
  def("dk_rolltop", { label: "Rolltop desk", w: 34, d: 18, states: ["open", "shut"], h: 32, seat: null, surface: { z: 17 }, useAt: { x: 0, y: 8 }, interact: { label: "Sit at the desk" }, tags: ["rolltop", "desk", "tambour", "pigeonholes", "study", "accounts"],
    regionMap: { oak: "wood", brass: "metal", paper: "paper", leather: "fabric" }, palettes: WOOD }, (S, st) => {
    const cy = -9, open = st === "open";
    for (const s of [-1, 1]) S.box(s * 17 - 5 * s - 5, s * 17 - 5 * s + 5, cy - 9, cy + 9, 0, 16, "oak", { part: "ped" + s, tex: (x, y, z, n) => (front(n) ? (abs(((z + 100) % 4)) < 0.3 ? -0.3 : abs(((z + 100) % 4) - 2) < 0.4 && abs(x - s * 12) < 0.8 ? { m: "brass", d: 2 } : null) : null) });
    S.box(-17, 17, cy - 9, cy + 9.4, 16, 17.4, "oak", { part: "top", grain: "x", tex: (x, y, z, n) => (top(n) && abs(x) < 10 && y > cy - 2 ? { m: "leather", a: -0.05 } : null) });
    S.box(-17, 17, cy - 9, cy - 3, 17.4, 30, "oak", { part: "back", cut: open ? [Box(-15.6, 15.6, cy - 7.6, cy - 2, 18, 29)] : null });
    for (const s of [-1, 1]) S.fn([s * 17 - 1, cy - 9, 17.4, s * 17 + 1, cy + 6, 31], (x, y, z) => max(abs(x - s * 17) - 0.9, max(max(cy - 9 - y, hypot(y - (cy - 9), z - 17.4) - 13.4 + 0.0), 17.4 - z)), "oak", { part: "side" + s });
    if (open) { for (let i = 0; i < 8; i++) S.box(-15 + i * 4.1, -14.4 + i * 4.1, cy - 7.6, cy - 3.4, 18, 28, "oak", { part: "ph" + i }); S.box(-15.6, 15.6, cy - 7.6, cy - 3.4, 22.6, 23.2, "oak", { part: "phs" }); for (let i = 0; i < 5; i++) S.box(-12 + i * 5.2, -10 + i * 5.2, cy - 7, cy - 4, 18, 21, "paper", { part: "paper" + i }); S.fn([-16, cy - 9.4, 28, 16, cy - 2, 32.4], (x, y, z) => max(abs(x) - 15.8, abs(hypot(y - (cy - 9), z - 17.4) - 12.8) - 0.6) + max(0, (cy - 3) - y > 0 ? 0 : (y - (cy - 3))), "oak", { part: "tambour", tex: (x, y, z) => (floor(atan2(z - 17.4, y - cy + 9) * 12) % 2 ? -0.15 : null) }); }
    else S.fn([-16, cy - 9, 17.4, 16, cy + 5, 31], (x, y, z) => max(abs(x) - 15.8, max(abs(hypot(y - (cy - 9), z - 17.4) - 12.8) - 0.6, 17.4 - z)), "oak", { part: "tambour", tex: (x, y, z, n) => (floor(atan2(z - 17.4, y - cy + 9) * 12) % 2 ? -0.18 : null) });
  });
  // the slant-front desk: a chest of drawers with a hinged slant lid that drops open onto lopers; pigeonholes inside
  def("dk_slant_front", { label: "Slant-front desk", w: 28, d: 14, states: ["shut", "open"], h: 30, interact: { label: "Open the desk" }, tags: ["desk", "slant-front", "drawers", "pigeonholes", "writing"], regionMap: { cherryW: "wood", brass: "metal", paper: "paper", leather: "fabric" }, palettes: WOOD }, (S, st) => {
    const cy = -7, open = st === "open";
    for (const x of [-12.6, 12.6]) for (const y of [cy - 5.6, cy + 5.6]) S.box(x - 1, x + 1, y - 1, y + 1, 0, 2, "cherryW", { part: "foot" + x + y });
    S.box(-14, 14, cy - 7, cy + 7, 2, 18, "cherryW", { part: "case", grain: "x", tex: (x, y, z, n) => (front(n) ? (abs(((z - 2) % 4)) < 0.3 ? -0.3 : abs(((z - 2) % 4) - 2) < 0.4 && abs(abs(x) - 7) < 0.8 ? { m: "brass", d: 2 } : null) : null) });
    if (open) { S.box(-14, 14, cy - 7, cy - 1, 18, 28, "cherryW", { part: "top", cut: [Box(-13, 13, cy - 6, cy, 18.6, 27)] }); for (let i = 0; i < 6; i++) S.box(-12 + i * 4.6, -11.4 + i * 4.6, cy - 6, cy - 1.4, 19, 26.6, "cherryW", { part: "ph" + i }); S.box(-14, 14, cy - 1, cy + 9, 17.4, 18.4, "cherryW", { part: "lid", tex: (x, y, z, n) => (top(n) && abs(x) < 10 && y > cy + 1 ? { m: "leather" } : null) }); S.box(-4, 2, cy + 3, cy + 7, 18.4, 18.8, "paper", { part: "letter" }); }
    else S.fn([-14, cy - 7, 18, 14, cy + 7, 28], (x, y, z) => max(max(abs(x) - 14, max(cy - 7 - y, y - cy - 7 + (z - 18) * 1.3)), max(18 - z, z - 28)), "cherryW", { part: "slant", grain: "x", tex: (x, y, z, n) => (n[2] > 0.3 && n[1] > 0.3 && abs(x) < 1.2 && abs(z - 24) < 1 ? { m: "brass", d: 2 } : null) });
  });
  // the schoolhouse desk: a cast-iron framed desk (a slanted lid, an inkwell hole) with its fold-up seat in front
  def("dk_school", { label: "Schoolhouse desk", w: 18, d: 22, states: ["seat down", "seat up"], h: 18, seat: { S: { x: 0, y: -4, z: 9 } }, tags: ["school desk", "schoolhouse", "lessons", "cast iron", "inkwell", "slate"],
    regionMap: { ironBlk: "metal", oak: "wood", ink: "detail", ironCast: "metal" }, palettes: WOOD }, (S, st) => {
    const yd = -16, ys = -4, up = st === "seat up";
    for (const s of [-1, 1]) { S.fn([s * 8 - 0.6, yd - 4, 0, s * 8 + 0.6, ys + 3, 16], (x, y, z) => max(abs(x - s * 8) - 0.5, max(max(yd - 4 - y, y - ys - 3), max(-z, z - 16)) + (abs(y - yd) < 3.4 || abs(y - ys) < 2.8 || z < 1.2 ? 0 : 1)), "ironBlk", { part: "frame" + s, tex: (x, y, z) => (abs(((y + z) % 3)) < 0.5 ? -0.2 : null) }); }
    S.add(S.turned(Box(-8, 8, yd - 4, yd + 3.6, 15, 16.2), "x", [0, yd, 15], 0.12), "oak", { part: "lid", grain: "x", tex: (x, y, z, n) => (n[2] > 0.5 && hypot(x - 5.6, y - yd + 2.6) < 0.8 ? { m: "ink" } : n[2] > 0.5 && abs(y - yd + 2.4) < 0.3 && x < 3 ? -0.3 : null) });
    S.box(-7.6, 7.6, yd - 4, yd + 3, 10, 11, "oak", { part: "shelf" });
    if (up) S.box(-7, 7, ys - 0.6, ys + 0.6, 9, 17, "oak", { part: "seat", grain: "z" }); else S.box(-7, 7, ys - 3, ys + 3, 8.4, 9.4, "oak", { part: "seat", grain: "x" });
    S.box(-7, 7, ys + 2.4, ys + 3.4, 9.4, 15, "oak", { part: "seatback", grain: "x" });
  });
  for (const k of ["ink"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the standing clerk's desk: a tall slant-top desk on long legs (the store's, the farm's accounts), a ledger on it
  def("dk_clerk", { label: "Standing clerk's desk", w: 24, d: 14, h: 32, useAt: { x: 0, y: 8 }, tags: ["clerk's desk", "standing desk", "ledger", "store", "accounts"], regionMap: { pineW: "wood", ledgerCloth: "contents", paper: "paper" }, palettes: WOOD }, (S) => {
    const cy = -7;
    for (const x of [-11, 11]) for (const y of [cy - 6, cy + 6]) S.box(x - 0.8, x + 0.8, y - 0.8, y + 0.8, 0, 24, "pineW", { part: "leg" + x + y, grain: "z" });
    S.box(-11, 11, cy - 6, cy + 6, 5, 6, "pineW", { part: "shelf" });
    S.fn([-12, cy - 7, 23, 12, cy + 7, 31], (x, y, z) => max(max(abs(x) - 12, abs(y - cy) - 7), max(23 - z, z - (30.4 - (y - cy + 7) * 0.4))), "pineW", { part: "box", grain: "x" });
    S.add(S.turned(Box(-6, 4, cy - 2, cy + 5, 29.4, 30.8), "x", [0, cy, 29], -0.38), "ledgerCloth", { part: "ledger" });
  });
  if (!FH.PAL3.ledgerCloth) FH.PAL3.ledgerCloth = P.ledgerCloth = ["#c48a6a", "#9a5e44", "#704030", "#48261c"];
  // a lap desk: a portable writing box with a slanted lid (a table / lap piece); shut / open (paper and pens inside)
  def("dk_lap", { label: "Lap desk (writing box)", mount: "table", solid: false, w: 14, d: 10, states: ["shut", "open"], h: 6, tags: ["lap desk", "writing box", "portable desk", "letters", "pens"], regionMap: { walnut: "wood", leather: "fabric", brass: "metal", paper: "paper" }, palettes: WOOD }, (S, st) => {
    const cy = -5;
    S.fn([-7, cy - 5, 0, 7, cy + 5, 5], (x, y, z) => max(max(abs(x) - 7, abs(y - cy) - 5), max(-z, z - (4.6 - (y - cy + 5) * 0.3))), "walnut", { part: "box", grain: "x", tex: (x, y, z, n) => (n[2] > 0.5 && st === "shut" && abs(x) < 5.6 && abs(y - cy) < 3.6 ? { m: "leather" } : n[1] > 0.5 && abs(x) < 0.8 && z > 1 && z < 2.2 ? { m: "brass", d: 2 } : null) });
    if (st === "open") { S.add(S.turned(Box(-7, 7, cy - 5.6, cy - 4.6, 4.4, 14), "x", [0, cy - 5, 4.4], -0.3), "walnut", { part: "lid", tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 5.6 && z > 6 && z < 12.6 ? { m: "leather" } : null) }); S.box(-5, 4, cy - 2, cy + 4, 3.8, 4.4, "paper", { part: "paper" }); }
  });

  // ================================================================================================= REGISTER (both styles)
  if (root.document) { K.register(L, "3d"); K.wire2d(L); }
  const addMeta = (style) => { for (const n of K.LIBS[L] || []) { const e = I && I.sprites[style] && I.sprites[style][n], pc = FH.PIECES[n]; if (!e || !pc) continue; if (pc.lie) e.meta.lie = pc.lie; if (pc.useAt) e.meta.useAt = pc.useAt; } };
  if (root.document) { addMeta("3d"); let n = 0; const t = setInterval(() => { addMeta("2d"); if (++n > 40) clearInterval(t); }, 100); }
  V.LibBedroom = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
