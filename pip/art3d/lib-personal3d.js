// Asset wave W2, batch C2: PERSONAL THINGS AND KEEPSAKES (tools/map-editor/CATALOGUE.md B.8 "Personal", "Sewing and
// knitting", B.0 "Bathroom": soap dishes; C.3 "Music box", "Birdcage with a canary"): the washbasin and pitcher (empty /
// full), a soap dish, the shaving mug and razor (folded / open), a hairbrush and comb, a hand mirror (face up / down),
// sewing notions (thimble, darning egg, tape measure, embroidery hoop), a cigar box (closed / open), Mom's jewellery box
// (closed / open: Grandma's locket), the music box (closed / open with the dancer turning: 4 frames), a bird cage (a canary
// hopping: 4 frames / empty), a fishbowl (the goldfish swimming: 4 frames / empty), a lamp-chimney brush with a chimney
// (clean / sooty), kid gloves and a folded shawl. Small models on the home library's voxel engine through the wave kit
// (art3d/lib-kit3d.js): 8 rotations (round pieces: one view), free scale, recolour by region with presets, both styles
// (art2d/lib-personal2d.js). Model space as in furn-home3d.js (x across, y toward the front, footprint y −d…0, z up, world
// px). Scale (house-interior.md §2) as the tableware batch; period (§14): ironstone, walnut and cedar, brass wire, horn,
// tortoiseshell, kid leather, wool.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-personal3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box, Cyl } = K.shapes, L = "personal";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  Object.assign(P, { cedar: ["#e8a47a", "#c87c56", "#9c5a3c", "#6a3a26"], tortoise: ["#d89a5a", "#a8662e", "#743e1c", "#4a2410"], horn: ["#6e6064", "#4a3e44", "#342a30", "#221a20"],
    velvet: ["#d0607a", "#a8384e", "#7a2236", "#4e1222"], canary: ["#fff6a0", "#f6d84a", "#d8aa2a", "#9a7418"], goldfish: ["#ffc070", "#f4842a", "#c85a1c", "#8a3812"],
    water: ["#e4f6ff", "#a6d8f0", "#6aaee0", "#3a7ab0"], pebble: ["#d8d0c8", "#aaa098", "#7c746e", "#56504c"], kid: ["#f2dcc4", "#dcbc9c", "#b4927a", "#80645a"],
    soap: ["#fffcee", "#f4ecd2", "#d6c8a4", "#a89878"], bristle: ["#f6efe0", "#d8ccb2", "#a89c84", "#746a58"], shawl: ["#c2d0a0", "#94a876", "#6e8458", "#4c5c3e"], label: ["#f8e4b0", "#e8c870", "#c09a44", "#86682a"], tobacco: ["#b8805a", "#8e5a38", "#683e24", "#442616"] });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "personal" }, meta), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;
  const frames = (base, n) => [base].concat(Array.from({ length: n - 1 }, (_, i) => base + (i + 1)));
  // a rose-sprig transfer on ironstone (the washstand set): pink roses with green leaves, in a band
  const sprigs = (z0, z1, cx, cy) => (x, y, z) => {
    if (z < z0 || z > z1) return null;
    const a = atan2(y - cy, x - cx), k = floor((a + PI) / (TAU / 7)), ca = -PI + (k + 0.5) * TAU / 7, d = hypot((a - ca) * 4, z - (z0 + z1) / 2);
    return d < 0.8 ? { m: "rose", d: 2 } : d < 1.4 && (z > (z0 + z1) / 2) ? { m: "leaf", a: -0.1 } : null;
  };

  // ---- the washstand
  // the washbasin and pitcher: a big ironstone basin with the pitcher standing in it (rose sprigs, a gilt line); empty / full
  def("ps_wash_set", { label: "Washbasin and pitcher", w: 18, d: 18, states: ["empty", "full"], round: false, h: 15, interact: { label: "Wash your face" },
    tags: ["washbasin", "basin", "pitcher", "ewer", "washstand", "bedroom", "wash"], regionMap: { ironstone: "ceramic", rose: "detail", leaf: "detail2", gilt: "metal", water: "contents" },
    palettes: { "blue transfer": { detail: "#4a6ab8", detail2: "#34508e" }, "plain white": { detail: "#efece2", detail2: "#d6d2c4" }, "brown transfer": { ceramic: "#efe2c8", detail: "#8a5236" } } }, (S, st) => {
    const cy = -9, full = st === "full";
    S.cyl(0, cy, 4.6, 0, 0.8, "ironstone", { part: "basin" });
    K.vessel(S, 0, cy, 8.6, 0.6, 4.4, "ironstone", { t: 0.7, f: 0.6, inA: -0.3, prof: (t) => 0.55 + 0.45 * sin(t * PI / 2), part: "basin", gloss: 0.18, tex: (x, y, z, n) => (abs(hypot(x, y - cy) - 7.4) < 0.4 && z > 3.6 ? { m: "rose", in: true, d: 2 } : null) });
    S.torus(0, cy, 4.4, 8.3, 0.42, "z", "ironstone", { part: "basin", tex: (x, y, z, n) => (top(n) ? { m: "gilt", a: -0.1 } : null) });
    if (full) S.cyl(0, cy, 7.2, 2.8, 3.6, "water", { part: "water", flat: true, a: 0.55, tex: (x, y) => (abs(hypot(x - 2, y - cy + 1) - 4) < 0.35 ? 0.25 : null) });
    // the pitcher (ewer): a tall helmet-mouthed jug, the spout left, the handle right
    const px = -0.6, pz = 1, prof = (t) => (t < 0.45 ? 0.8 + 0.2 * sin(t / 0.45 * PI / 2) : t < 0.82 ? 1 - (t - 0.45) * 0.85 : 0.68 + (t - 0.82) * 1.6);
    K.vessel(S, px, cy, 4.2, pz, pz + 12.4, "ironstone", { t: 0.6, f: 0.6, prof, part: "jug", inA: -0.5, gloss: 0.16, tex: sprigs(pz + 4, pz + 7, px, cy) });
    S.rod([px - 3.2, cy, pz + 11.8], [px - 5.6, cy, pz + 12.8], 1, "ironstone", { part: "spout", r1: 0.55 });
    S.torus(px + 4, cy, pz + 7.6, 2.2, 0.62, "y", "ironstone", { R2: 3.6, part: "handle", d: 2, clip: [Box(px + 3.2, px + 8, cy - 2, cy + 2, pz + 2, pz + 13)] });
    if (full) S.cyl(px, cy, 2.4, pz + 1, pz + 11.4, "water", { part: "jugwater", flat: true, a: 0.55 });
  });

  // the soap dish: an ironstone dish with a drainer, a cake of soap (marked), or bare
  def("ps_soap_dish", { label: "Soap dish", w: 9, d: 7, states: ["soap", "empty"], h: 3, tags: ["soap", "soap dish", "washstand", "bath"], regionMap: { ironstone: "ceramic", rose: "detail", soap: "contents" },
    palettes: { "blue transfer": { detail: "#4a6ab8" }, "pink soap": { contents: "#eeaabc" }, "brown soap": { contents: "#b88e6c" } } }, (S, st) => {
    const cy = -3.5;
    K.vessel(S, 0, cy, 4.2, 0, 1.8, "ironstone", { ry: 3.2, t: 0.5, f: 0.6, inA: -0.2, prof: (t) => 0.75 + 0.25 * t, part: "dish", tex: (x, y, z, n) => (z > 1.3 && n[2] < 0.5 && floor(atan2(y - cy, x) * 2.2) % 3 === 0 ? { m: "rose", d: 2 } : null) });
    S.box(-2.8, 2.8, cy - 2, cy + 2, 0.6, 1, "ironstone", { part: "drainer", tex: (x, y) => (floor(x) % 2 === 0 && abs(y - cy) < 1.6 ? -0.4 : null) });
    if (st === "soap") S.box(-2.2, 2.2, cy - 1.4, cy + 1.4, 1, 2.4, "soap", { part: "soap", r: 0.7, tex: (x, y, z, n) => (top(n) && abs(y - cy) < 0.3 && abs(x) < 1.2 ? -0.25 : null) });
  });

  // the shaving set: an ironstone shaving mug with its badger brush, a straight razor beside it (folded in its horn scales /
  // open, the blade out)
  def("ps_shaving_set", { label: "Shaving mug and razor", w: 13, d: 8, states: ["folded", "open"], h: 8, tags: ["shaving", "mug", "brush", "razor", "GrandPip", "washstand"],
    regionMap: { ironstone: "ceramic", cobalt: "detail", bristle: "fabric", walnut: "wood", horn: "wood2", steel: "metal", soap: "contents" },
    palettes: { "blue mug": { ceramic: "#7aa0d8" }, "ivory scales": { wood2: "#efe0bc" }, "brass": { metal: "#f2c14a" } } }, (S, st) => {
    const cx = -2.6, cy = -4.4;
    K.vessel(S, cx, cy, 2.5, 0, 4.4, "ironstone", { t: 0.5, f: 0.6, part: "mug", gloss: 0.2, tex: (x, y, z) => (abs(z - 3.6) < 0.3 || abs(z - 0.8) < 0.25 ? { m: "cobalt" } : null) });
    S.torus(cx - 2.6, cy, 2.4, 1, 0.42, "y", "ironstone", { R2: 1.3, part: "handle", d: 2, clip: [Box(cx - 5, cx - 2.2, cy - 2, cy + 2, 0, 5)] });
    S.cyl(cx, cy, 2, 2.4, 3.6, "soap", { part: "lather", flat: true, a: 0.62 });
    S.rod([cx + 0.2, cy, 3], [cx + 0.9, cy + 0.4, 6.6], 0.8, "walnut", { part: "brush", r1: 0.7 });
    S.ell(cx + 0.2, cy - 0.1, 3.6, 1.2, 1.2, 1.6, "bristle", { part: "brush", d: 2, tex: (x, y, z) => (z < 3.2 ? { m: "soap" } : null) });
    // the razor (folded: the blade inside the scales; open: turned out on its pin)
    const rx = 2.2, ry = cy + 1;
    S.box(rx, rx + 5.8, ry - 0.55, ry + 0.55, 0, 0.9, "horn", { part: "scales", r: 0.35, tex: (x, y, z, n) => (top(n) && abs(x - rx - 0.8) < 0.3 ? { m: "steel", d: 3 } : null) });
    if (st === "open") S.add(S.turned(Box(rx - 5.4, rx + 0.4, ry - 0.9, ry + 0.2, 0.2, 0.7), "z", [rx + 0.4, ry, 0], -0.5), "steel", { part: "blade", tex: (x, y, z, n, c) => K.gloss(c, n, 0.35) });
    else S.box(rx + 0.4, rx + 5.4, ry - 0.3, ry + 0.3, 0.9, 1.1, "steel", { part: "blade", d: 2 });
  });

  // a hairbrush (an oval walnut back, a turned handle, the bristles showing) and a tortoiseshell comb
  def("ps_hairbrush_comb", { label: "Hairbrush and comb", w: 14, d: 9, h: 3, tags: ["hairbrush", "brush", "comb", "vanity", "dresser", "Mom"], regionMap: { walnut: "wood", bristle: "fabric", tortoise: "detail" },
    palettes: { "silver back": { wood: "#ccd2dc" }, "ebony": { wood: "#3a3036" }, "horn comb": { detail: "#4a3e44" } } }, (S) => {
    const cy = -4.5;
    S.ell(-2.6, cy - 0.6, 1.1, 3.4, 2.6, 0.9, "bristle", { part: "bristles", tex: (x, y) => (K.hash(floor(x * 2), floor(y * 2)) > 0.6 ? -0.2 : null) });
    S.ell(-2.6, cy - 0.6, 2, 3.5, 2.7, 0.7, "walnut", { part: "back", grain: "x", tex: (x, y, z, n, c) => K.gloss(c, n, 0.2) });
    S.rod([0.6, cy - 0.6, 1.8], [5.8, cy - 0.6, 1.6], 0.75, "walnut", { part: "handle", r1: 0.6 });
    S.box(-2.8, 4.6, cy + 2.2, cy + 3.4, 0, 0.5, "tortoise", { part: "comb", tex: (x, y, z) => (y < cy + 2.9 && floor(x * 2) % 2 ? -0.5 : K.hash(floor(x * 1.5), 2) > 0.6 ? 0.2 : null) });
  });

  // the hand mirror: an oval silver mirror with a repoussé back and a handle; face up (the glass catching the light) / face
  // down
  def("ps_hand_mirror", { label: "Hand mirror", w: 14, d: 8, states: ["up", "down"], h: 2, tags: ["mirror", "hand mirror", "vanity", "dresser", "silver"], interact: { label: "Look in the mirror" },
    regionMap: { silver: "metal", mirror: "glass" }, palettes: { "brass": { metal: "#f2c14a" }, "tortoiseshell": { metal: "#a8662e" } } }, (S, st) => {
    const cy = -4, up = st === "up";
    S.cyl(-2.4, cy, 3.6, 0, 1, "silver", { ry: 3, part: "frame", tex: (x, y, z, n) => (!up && top(n) && (floor(atan2(y - cy, x + 2.4) * 3) + floor(hypot(x + 2.4, y - cy) * 1.2)) % 3 === 0 ? -0.3 : null) });
    if (up) S.cyl(-2.4, cy, 2.9, 0.6, 1.2, "mirror", { ry: 2.3, part: "glass", flat: true, a: 0.6, tex: (x, y) => { const d = x - (y - cy) * 0.6; return abs(d + 2.6) < 0.5 || abs(d + 1.2) < 0.3 ? "#ffffff" : null; } });
    S.rod([1.2, cy, 0.6], [6.4, cy, 0.6], 0.75, "silver", { part: "handle", r1: 0.6 });
    S.ell(6.6, cy, 0.6, 0.8, 0.8, 0.6, "silver", { part: "handle", d: 2 });
  });

  // ---- sewing
  // sewing notions: a silver thimble, a walnut darning egg, the tape measure (a rolled linen ribbon), an embroidery hoop with
  // a half-stitched flower
  def("ps_sewing_notions", { label: "Sewing notions", w: 20, d: 11, h: 4, tags: ["sewing", "thimble", "darning egg", "tape measure", "embroidery", "hoop", "mending", "Mom"],
    regionMap: { silver: "metal", walnut: "wood", maple: "wood2", label: "fabric", linen: "linen", rose: "detail", leaf: "detail2" },
    palettes: { "brass thimble": { metal: "#f2c14a" }, "blue stitching": { detail: "#7aa0d8" } } }, (S) => {
    const cy = -5.5;
    // the hoop: two maple rings round a linen disc with a stitched flower, the needle and thread
    S.cyl(-5, cy, 4.4, 0, 0.6, "linen", { part: "cloth", flat: true, a: 0.6, tex: (x, y) => {
      const u = x + 5, v = y - cy, r = hypot(u, v), a = atan2(v, u);
      if (r < 0.8) return { m: "mustard", d: 2 };
      if (r < 2.2 && abs(sin(a * 2.5)) > 0.4 && a < 1.8) return { m: "rose", d: 2 };
      if (abs(u + 0.2) < 0.3 && v > 0.8 && v < 3.2) return { m: "leaf", d: 2 };
      return null; } });
    S.torus(-5, cy, 0.6, 4.4, 0.55, "z", "maple", { part: "hoop" }); S.torus(-5, cy, 1.1, 4.7, 0.45, "z", "maple", { part: "hoop2" });
    S.box(-0.6, 0.6, cy - 0.5, cy + 0.5, 0.4, 2, "maple", { part: "screw" });
    S.rod([-3.6, cy + 1.6, 0.8], [0.4, cy + 3.2, 0.8], 0.18, "silver", { part: "needle", d: 3 });
    // the darning egg on its handle
    S.ell(4.6, cy - 2, 1.9, 2.2, 1.7, 1.7, "walnut", { part: "egg", tex: (x, y, z, n, c) => K.gloss(c, n, 0.25) });
    S.rod([6.4, cy - 2, 1.6], [9, cy - 2.6, 1.2], 0.6, "walnut", { part: "egg" });
    // the thimble (dimpled)
    S.cyl(3.6, cy + 2.8, 1.1, 0, 2.2, "silver", { part: "thimble", prof: (t) => 1 - t * t * 0.25, tex: (x, y, z) => (K.hash(floor(x * 3), floor(z * 3 + y)) > 0.55 ? -0.25 : null) });
    // the tape measure, rolled, its end trailing
    S.cylY(7.6, 1.6, 1.6, cy + 1.4, cy + 2.6, "label", { part: "tape", tex: (x, y, z) => (abs(y - cy - 2) < 0.6 ? null : -0.15) });
    S.box(6, 9.6, cy + 3.2, cy + 4.2, 0, 0.25, "label", { part: "tape", tex: (x) => (floor(x * 2) % 2 ? { m: "ink", d: 2 } : null) });
  });

  // ---- boxes
  // the cigar box: cedar with a paper label inside the lid and a gilt-and-red band; closed / open (a row of cigars)
  const hingeLid = (S, x0, x1, yBack, d, z, t, mat, ang, o) => S.add(S.turned(Box(x0, x1, yBack, yBack + d, z, z + t), "x", [0, yBack, z], ang), mat, o);
  def("ps_cigar_box", { label: "Cigar box", w: 13, d: 8, states: ["closed", "open"], h: 4, tags: ["cigar box", "cigars", "box", "cedar", "GrandPip", "keepsake"],
    regionMap: { cedar: "wood", label: "paper", red: "detail", gilt: "detail2", tobacco: "contents" },
    palettes: { "green label": { detail: "#5c9a44" }, "blue label": { detail: "#4a6aa8" } } }, (S, st) => {
    const y0 = -7.6, d = 7.2, open = st === "open";
    const lbl = (x, y) => { const u = x, v = y - y0 - d / 2; if (abs(u) < 3 && abs(v) < 2) return abs(v) < 0.6 ? { m: "red", d: 2 } : (floor(u * 1.5) + floor(v * 1.5)) % 5 === 0 ? { m: "gilt", d: 2 } : { m: "label" }; return abs(abs(u) - 4.6) < 0.4 ? { m: "gilt", d: 2 } : null; };
    S.box(-6.2, 6.2, y0, y0 + d, 0, 3, "cedar", { part: "box", grain: "x", cut: open ? [Box(-5.7, 5.7, y0 + 0.5, y0 + d - 0.5, 0.5, 4)] : [], tex: (x, y, z, n) => (front(n) && abs(z - 1.6) < 0.6 && abs(x) < 4 ? { m: "red", a: -0.05 } : null) });
    if (open) {
      for (let i = 0; i < 6; i++) { const y = y0 + 1.2 + i * 1.0; S.cylX(y, 1.4, 0.5, -5.4, 5.4, "tobacco", { part: "c" + i, a: 0.35, tex: (x) => (abs(x - 3) < 0.5 ? { m: "gilt", d: 2 } : abs(x + 3.8) < 0.4 ? { m: "red", d: 2 } : null) }); }
      hingeLid(S, -6.2, 6.2, y0, d, 3, 0.5, "cedar", 1.95, { part: "lid", grain: "x", tex: (x, y, z, n) => (n[1] > 0.3 && z > 3.6 ? lbl(x, y0 + (z - 3)) : null) });
    } else S.box(-6.2, 6.2, y0, y0 + d, 3, 3.5, "cedar", { part: "lid", grain: "x", tex: (x, y, z, n) => (top(n) ? lbl(x, y) : null) });
  });

  // the jewellery box: a walnut box on brass ball feet, a brass escutcheon; open: the lid lined in velvet, a velvet tray with
  // Grandma's gold locket on its chain, a string of pearls and a ring
  def("ps_jewellery_box", { label: "Jewellery box", w: 11, d: 8, states: ["closed", "open"], h: 6, interact: { label: "Open the jewellery box" }, tags: ["jewellery box", "jewelry", "locket", "pearls", "keepsake", "Mom", "Grandma"],
    regionMap: { walnut: "wood", brass: "metal", velvet: "fabric", gilt: "detail", milk: "detail2" },
    palettes: { "blue velvet": { fabric: "#4a6aa8" }, "green velvet": { fabric: "#3e7a50" }, "rosewood": { wood: "#7a3a2e" } } }, (S, st) => {
    const y0 = -7.4, d = 6.8, open = st === "open";
    for (const [x, y] of [[-4.6, y0 + 0.8], [4.6, y0 + 0.8], [-4.6, y0 + d - 0.8], [4.6, y0 + d - 0.8]]) S.ell(x, y, 0.5, 0.65, 0.65, 0.6, "brass", { part: "feet", d: 2 });
    S.box(-5.2, 5.2, y0, y0 + d, 0.8, 3.6, "walnut", { part: "box", grain: "x", cut: open ? [Box(-4.6, 4.6, y0 + 0.6, y0 + d - 0.6, 1.4, 5)] : [] });
    S.box(-0.5, 0.5, y0 + d - 0.2, y0 + d + 0.15, 2.2, 3.4, "brass", { part: "lock", d: 3 });
    if (open) {
      S.box(-4.6, 4.6, y0 + 0.6, y0 + d - 0.6, 1.4, 2.6, "velvet", { part: "tray", tex: (x, y, z, n) => (top(n) && abs(x - 1) < 0.25 ? -0.3 : null) });
      S.ell(-2, y0 + d / 2 + 0.4, 2.8, 1.1, 1.3, 0.45, "gilt", { part: "locket", d: 3, tex: (x, y, z, n, c) => K.gloss(c, n, 0.35) });
      for (let i = 0; i < 9; i++) { const a = i / 8 * PI; S.ell(-2 + cos(a) * 1.8, y0 + d / 2 - 0.9 - sin(a) * 1.6, 2.7, 0.3, 0.3, 0.3, "gilt", { part: "chain", d: 2 }); }
      for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; S.ell(2.8 + cos(a) * 1.4, y0 + d / 2 + sin(a) * 1.4, 2.9, 0.48, 0.48, 0.48, "milk", { part: "pearls", d: 2 }); }
      S.torus(-3.8, y0 + 1.6, 2.8, 0.55, 0.22, "z", "gilt", { part: "ring", d: 3 });
      hingeLid(S, -5.2, 5.2, y0, d, 3.6, 0.9, "walnut", 1.9, { part: "lid", grain: "x", tex: (x, y, z) => (z > 4.2 && abs(x) < 4.6 && z < 3.6 + d - 0.6 ? { m: "velvet" } : null) });
    } else S.box(-5.4, 5.4, y0 - 0.2, y0 + d + 0.2, 3.6, 4.6, "walnut", { part: "lid", grain: "x", r: 0.3, tex: (x, y, z, n) => (top(n) && abs(hypot(x / 2.2, (y - y0 - d / 2) / 1.4) - 1) < 0.18 ? { m: "brass", d: 2 } : null) });
  });

  // the music box: a walnut box with an inlaid lid; open: the lid (a little mirror inside it) up, the brass comb and cylinder
  // under glass to one side, a ballerina in a muslin skirt turning on her post to the other (4 frames)
  const MB = ["closed"].concat(frames("open", 4));
  def("ps_music_box", { label: "Music box", w: 13, d: 9, states: MB, anim: { open: { frames: MB.slice(1), fps: 4 } }, h: 11, interact: { label: "Wind the music box" },
    tags: ["music box", "dancer", "ballerina", "tune", "keepsake", "box", "Mom"], regionMap: { walnut: "wood", maple: "wood2", brass: "metal", velvet: "fabric", milk: "fabric2", glass: "glass", mirror: "glass2" },
    palettes: { "rosewood": { wood: "#7a3a2e" }, "blue velvet": { fabric: "#4a6aa8" }, "pink skirt": { fabric2: "#eeaabc" } } }, (S, st, C) => {
    const y0 = -8.6, d = 7.4, open = st !== "closed", f = C.frame;
    S.box(-6.2, 6.2, y0, y0 + d, 0, 4, "walnut", { part: "box", grain: "x", cut: open ? [Box(-5.6, 5.6, y0 + 0.6, y0 + d - 0.6, 0.8, 5)] : [], tex: (x, y, z, n) => (front(n) && abs(z - 0.5) < 0.3 ? { m: "maple" } : null) });
    S.ell(6.6, y0 + d / 2, 2, 0.4, 0.4, 0.4, "brass", { part: "key", d: 3 }); S.box(6.6, 7.6, y0 + d / 2 - 0.15, y0 + d / 2 + 0.15, 1.4, 2.6, "brass", { part: "key", d: 3 });
    if (!open) { S.box(-6.4, 6.4, y0 - 0.2, y0 + d + 0.2, 4, 5.2, "walnut", { part: "lid", grain: "x", r: 0.3, tex: (x, y, z, n) => { if (!top(n)) return null; const u = x, v = y - y0 - d / 2, r = hypot(u / 1.5, v); return r < 1.6 && abs(sin(atan2(v, u) * 3)) > 0.5 ? { m: "maple", d: 2 } : abs(abs(u) - 5.2) < 0.3 || abs(abs(v) - 3) < 0.3 ? { m: "maple" } : null; } }); return; }
    S.box(-5.6, 5.6, y0 + 0.6, y0 + d - 0.6, 0.8, 1.6, "velvet", { part: "lining" });
    // the movement under glass
    S.cylX(y0 + 3, 2.6, 1.1, -5, -1, "brass", { part: "cyl", tex: (x, y, z) => (K.hash(floor(x * 3), floor(atan2(z - 2.6, y - y0 - 3) * 4 + f)) > 0.7 ? -0.4 : null) });
    S.box(-5, -1, y0 + 4.4, y0 + 5.2, 1.6, 2.8, "steel", { part: "comb", tex: (x) => (floor(x * 3) % 2 ? -0.3 : null) });
    S.box(-5.4, -0.6, y0 + 0.8, y0 + d - 0.8, 3.6, 3.9, "glass", { part: "glass", a: 0.1, tex: (x, y) => (abs(x - (y - y0) * 0.7 + 2.4) < 0.5 ? 0.45 : null) });
    // the dancer on her post: a muslin skirt (pleats turning), a bodice, arms up in a ring, her head
    const dx = 2.8, dy = y0 + d / 2, a0 = f * PI / 2;
    S.cyl(dx, dy, 1.4, 1.6, 2.2, "brass", { part: "stage" }); S.rod([dx, dy, 2.2], [dx, dy, 3.4], 0.25, "brass", { part: "stage" });
    S.cyl(dx, dy, 1.9, 3.4, 4.6, "milk", { part: "skirt", prof: (t) => 1 - t * 0.6, tex: (x, y) => (floor((atan2(y - dy, x - dx) + a0) / (TAU / 8)) % 2 ? -0.18 : 0.08) });
    S.rod([dx, dy, 4.6], [dx, dy, 6.4], 0.55, "velvet", { part: "bodice" });
    S.torus(dx, dy, 7.6, 0.9, 0.2, "x", "skin", { part: "arms", R2: 0.9, clip: [Box(dx - 2, dx + 2, dy - 2, dy + 2, 7, 9)] });
    S.ell(dx, dy, 7.2, 0.6, 0.6, 0.65, "skin", { part: "head", d: 2 });
    S.ell(dx + cos(a0) * 0.35, dy + sin(a0) * 0.35, 7.6, 0.4, 0.4, 0.3, "brown", { part: "hair", d: 2 });
    for (const s of [-1, 1]) S.rod([dx + s * 0.2, dy, 3.4], [dx + s * 0.25 + cos(a0) * 0.3, dy + sin(a0) * 0.3, 2.3], 0.2, "skin", { part: "legs" });
    // the lid, up, a little mirror inside it
    hingeLid(S, -6.4, 6.4, y0 - 0.2, d + 0.4, 4, 1, "walnut", 1.75, { part: "lid", grain: "x", tex: (x, y, z) => (z > 4.6 && abs(x) < 4 && z > 5.6 && z < 10 ? { m: "mirror", a: abs(x - z * 0.4 + 1.6) < 0.5 ? 0.5 : 0 } : null) });
  });

  // ---- living things
  // the bird cage: a japanned wire dome cage (a brass swing) on a turned base, a swing and a perch, the seed cup; the canary hops perch to swing
  // to floor and back (4 frames) / empty
  const BIRD = frames("canary", 4);
  def("ps_bird_cage", { label: "Bird cage (canary)", w: 12, d: 12, states: BIRD.concat("empty"), anim: { canary: { frames: BIRD, fps: 3 } }, round: false, h: 22, interact: { label: "Look at the canary" },
    tags: ["bird cage", "birdcage", "canary", "bird", "pet", "brass", "parlour"], regionMap: { iron: "metal", brass: "metal2", walnut: "wood", canary: "contents", flax: "contents2" },
    palettes: { "brass wire": { metal: "#f2c14a" }, "painted white": { metal: "#efece2" }, "blue bird": { contents: "#7aa0d8" } } }, (S, st, C) => {
    const cy = -6, R = 5, bird = st !== "empty", f = C.frame;
    S.cyl(0, cy, 5.6, 0, 1.6, "walnut", { part: "base", prof: (t) => 1 - t * 0.12, tex: (x, y, z, n, c) => K.gloss(c, n, 0.15) });
    S.cyl(0, cy, 5.2, 1.6, 2, "flax", { part: "floor", flat: true, a: 0.5 });
    for (let i = 0; i < 10; i++) { const a = i * TAU / 10 + 0.31, x = cos(a) * R, y = cy + sin(a) * R; S.rod([x, y, 1.6], [x, y, 12], 0.24, "iron", { part: "bars" }); S.rod([x, y, 12], [cos(a) * 1.2, cy + sin(a) * 1.2, 17.6], 0.24, "iron", { part: "bars" }); }
    for (const z of [2, 7, 12]) S.torus(0, cy, z, R, 0.3, "z", "iron", { part: "ring" + z });
    S.cyl(0, cy, 1.4, 17.4, 18.4, "iron", { part: "cap" }); S.torus(0, cy, 19.6, 1.3, 0.35, "y", "iron", { R2: 1.4, part: "hook" });
    // the perch, the swing, the seed cup
    S.cylX(cy, 6, 0.3, -R, R, "walnut", { part: "perch" });
    S.rod([-1.4, cy, 15], [-1.4, cy, 10], 0.18, "brass", { part: "swing" }); S.rod([1.4, cy, 15], [1.4, cy, 10], 0.18, "brass", { part: "swing" }); S.cylX(cy, 10, 0.25, -1.6, 1.6, "brass", { part: "swing" });
    K.vessel(S, 3.4, cy + 2.6, 1, 2, 3.2, "ironstone", { t: 0.3, f: 0.3, part: "cup" }); S.cyl(3.4, cy + 2.6, 0.75, 2.4, 3, "flax", { part: "seed", flat: true });
    if (!bird) return;
    // the canary: perched (0), on the swing (1), on the floor pecking (2), back up, wings open (3)
    const at = [[-2.6, 6.3, 1], [0, 10.3, -1], [1.8, 2.2, 1], [2.4, 6.3, -1]][f & 3], [bx, bz, fc] = at;
    S.ell(bx, cy, bz + 1.2, 1.25, 1.05, 1.1, "canary", { part: "bird", d: 2 });
    S.ell(bx + fc * 1, cy, bz + 2.4, 0.85, 0.8, 0.8, "canary", { part: "bird", d: 2, tex: (x, y, z, n) => (n[1] > 0.3 && abs(x - bx - fc * 1.3) < 0.3 && abs(z - bz - 2.6) < 0.3 ? { c: "#2a2236" } : null) });
    S.rod([bx + fc * 1.6, cy, bz + 2.3], [bx + fc * 2.2, cy, bz + 2.2], 0.2, "mustard", { part: "beak", d: 3 });
    S.rod([bx - fc * 0.8, cy, bz + 1], [bx - fc * 1.9, cy, bz + 0.4], 0.32, "canary", { part: "tail", d: 2, a: 0.3 });
    if ((f & 3) === 3) for (const s of [-1, 1]) S.add(S.turned(Box(bx - 0.6, bx + 0.6, cy - 0.2, cy + 0.2, bz + 1.1, bz + 2.6), "x", [bx, cy, bz + 1.4], s * 0.9), "canary", { part: "wing" + s, a: 0.35 });
  });

  // the fishbowl: a round glass bowl on a little walnut stand, water, pebbles, a sprig of weed; the goldfish swims round
  // (4 frames: seen through the glass, painted on it as the hurricane candle does) / empty
  const FISH = frames("swim", 4);
  def("ps_fishbowl", { label: "Fishbowl (goldfish)", w: 12, d: 12, states: FISH.concat("empty"), anim: { swim: { frames: FISH, fps: 3 } }, h: 12, interact: { label: "Feed the goldfish" },
    tags: ["fishbowl", "goldfish", "fish", "bowl", "glass", "pet"], regionMap: { glass: "glass", water: "contents", goldfish: "contents2", pebble: "stone", walnut: "wood" },
    palettes: { "green glass": { glass: "#8ab878" }, "two-tone fish": { contents2: "#efece2" } } }, (S, st, C) => {
    const cy = -6, fishOn = st !== "empty", f = C.frame, tn = V.Interior.turn ? V.Interior.turn(C.rot || "S") : null, G = K.rampOf(C, "goldfish");
    // the fish's path in the bowl's middle plane (world-turned: it is drawn in the plane facing the camera)
    const fx = [-1.8, 0.4, 2, -0.2][f & 3], fz = [5.2, 4.4, 5.6, 6.2][f & 3], fd = [1, 1, -1, -1][f & 3];
    const fishAt = (u, zz) => { const du = (u - fx) * fd, dz = zz - fz; if (du > -1.6 && du < 1.1 && abs(dz) < 0.95 - max(0, du) * 0.35 - max(0, -du - 0.8) * 0.4) return du > 0.6 && dz > 0 && dz < 0.5 ? "#2a2236" : dz > 0.3 ? G[0] : G[1]; if (du <= -1.6 && du > -2.6 && abs(dz) < (-1.6 - du) * 0.9 + 0.2) return G[2]; return null; };
    S.cyl(0, cy, 3.6, 0, 1.2, "walnut", { part: "stand", prof: (t) => 1 - t * 0.2 });
    S.ell(0, cy, 6.2, 5.6, 5.6, 5.4, "water", { part: "water", a: 0.55, clip: [Box(-6, 6, cy - 6, cy + 6, 0, 9.4)], tex: (x, y, z, n) => {
      if (z < 2.6) return { m: "pebble", a: K.hash(floor(x * 1.4), floor(y * 1.4)) > 0.5 ? 0.15 : -0.1 };
      if (top(n) && z > 9.2) { const w = tn ? tn.f(x, y - cy) : [x, y - cy]; return fishOn && abs(w[1]) < 0.9 && fishAt(w[0], 6.6) ? { m: "goldfish", a: 0 } : abs(hypot(x, y - cy) - 2.6) < 0.25 ? 0.25 : null; }
      const w = tn ? tn.f(x, y - cy) : [x, y - cy]; if (w[1] < 0) return null;
      const zz = z - w[1];
      if (fishOn) { const c = fishAt(w[0], zz); if (c) return { c, d: 3 }; }
      if (abs(w[0] + 2.4) < 0.4 + (zz < 4 ? 0.2 : 0) && zz > 2 && zz < 6.5) return { m: "leaf", a: 0.05 };
      return w[0] < -2.6 && z > 6 ? 0.25 : null; } });
    S.torus(0, cy, 9.6, 3.6, 0.45, "z", "glass", { part: "lip", a: 0.6 });
  });

  // ---- the lamp chimney brush: a twisted-wire brush with a wool head, pushed into a lamp chimney lying on its side (clean /
  // sooty: the morning chore)
  def("ps_chimney_brush", { label: "Lamp chimney and brush", w: 18, d: 6, states: ["clean", "sooty"], h: 5, tags: ["lamp chimney", "chimney brush", "chore", "lamp", "cleaning", "glass"],
    regionMap: { glass: "glass", soot: "glass2", fleece: "fabric", iron: "metal", walnut: "wood" }, palettes: { "red handle": { wood: "#b05a46" } } }, (S, st) => {
    const cy = -3, sooty = st === "sooty";
    S.cylX(cy, 2.4, 2.3, -8, 2, "glass", { part: "chimney", a: 0.55, prof: (t) => (t < 0.18 ? 0.75 + 0.4 * sin(t / 0.18 * PI / 2) : t < 0.45 ? 1.15 - (t - 0.18) * 1.3 : 0.8), tex: (x, y, z, n) => (sooty && z > 2.6 && x > -5 && K.hash(floor(x * 1.6), floor(z * 2 + y)) > 0.3 ? { m: "soot", a: 0.35 } : n[2] > 0.6 && abs(x + 3) < 0.4 ? "#ffffff" : null) });
    S.cylX(cy, 2.4, 1.3, -1, 4.6, "fleece", { part: "head", tex: (x, y, z) => (K.hash(floor(x * 2), floor(z * 2 + y * 2)) > 0.6 ? -0.15 : sooty ? null : null) });
    S.rod([4.6, cy, 2.4], [6.2, cy, 2.1], 0.3, "iron", { part: "wire", tex: (x) => (floor(x * 2) % 2 ? 0.2 : -0.2) });
    S.cylX(cy, 1.9, 0.75, 6, 9.4, "walnut", { part: "handle", prof: (t) => 0.85 + 0.15 * Math.sin(t * Math.PI) });   // (the turned handle: the "red handle" preset paints it)
    S.torus(10.2, cy, 1.6, 0.8, 0.25, "z", "iron", { part: "loop", d: 2 });
  });

  // ---- clothes laid down
  // a pair of kid gloves, laid one over the other (Sunday gloves)
  def("ps_gloves", { label: "Kid gloves", w: 12, d: 10, h: 2, tags: ["gloves", "kid gloves", "Sunday", "Mom", "clothes"], regionMap: { kid: "fabric", milk: "detail" },
    palettes: { "black": { fabric: "#3a3036" }, "grey": { fabric: "#a29ea8" }, "brown": { fabric: "#8e664a" } } }, (S) => {
    const glove = (x, y, a, z, part) => {
      const T = (px, py) => [x + px * cos(a) - py * sin(a), y + px * sin(a) + py * cos(a)];
      const c = T(0, 0); S.add(S.turned(Box(c[0] - 2, c[0] + 2, c[1] - 1.6, c[1] + 2.6, z, z + 0.8), "z", [c[0], c[1], z], a), "kid", { part, r: 0.4 });
      for (let i = 0; i < 4; i++) { const p0 = T(-1.5 + i, -1.4), p1 = T(-1.9 + i * 1.25, -4.4 + abs(i - 1.5) * 0.7); S.rod([p0[0], p0[1], z + 0.4], [p1[0], p1[1], z + 0.4], 0.4, "kid", { part }); }
      const t0 = T(2, 0.4), t1 = T(3.6, -1.4); S.rod([t0[0], t0[1], z + 0.4], [t1[0], t1[1], z + 0.4], 0.5, "kid", { part });
      const k0 = T(-2, 2.6), k1 = T(2, 2.6); S.rod([k0[0], k0[1], z + 0.5], [k1[0], k1[1], z + 0.5], 0.3, "milk", { part, d: 2 });
      for (const s of [-0.8, 0.8]) { const b0 = T(s, 1), b1 = T(s, -1.2); S.rod([b0[0], b0[1], z + 0.85], [b1[0], b1[1], z + 0.85], 0.12, "brown", { part, d: 2, a: 0.2 }); }
    };
    glove(-2, -4.6, 0.25, 0, "g1"); glove(2, -5, -0.35, 0.8, "g2");
  });
  // a knitted wool shawl, folded in a square with a fringe (Mom's, on the back of a chair or a bed's foot)
  def("ps_shawl", { label: "Shawl (folded)", w: 14, d: 12, h: 3, tags: ["shawl", "knit", "wool", "folded", "Mom", "clothes"], regionMap: { shawl: "fabric", mustard: "fabric2" },
    palettes: { "madder": { fabric: "#a84c3c" }, "indigo": { fabric: "#6f86ae" }, "cream": { fabric: "#ecd9ae" } } }, (S) => {
    const cy = -6.4, knit = (x, y, z, n) => ((floor(x * 1.2) + (top(n) ? floor(y * 0.9) : floor(z * 1.4))) % 2 ? 0.12 : -0.08) + (top(n) && abs(abs(y - cy) - 3.6) < 0.35 ? -0.3 : 0);
    S.box(-6, 6, cy - 4.6, cy + 4.6, 0, 1.2, "shawl", { part: "f1", r: 0.6, tex: knit });
    S.box(-5.6, 5.8, cy - 4.2, cy + 4.4, 1.1, 2.3, "shawl", { part: "f2", r: 0.6, tex: (x, y, z, n) => (abs(x - 4) < 0.4 && top(n) ? { m: "mustard" } : knit(x, y, z, n)) });
    for (let i = 0; i < 10; i++) S.rod([-5.4 + i * 1.2, cy + 4.6, 0.8], [-5.6 + i * 1.2, cy + 6, 0.3], 0.26, "shawl", { part: "fringe", d: 2 });
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
