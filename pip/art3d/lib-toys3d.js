// Asset wave W2, batch C3: TOYS (tools/map-editor/CATALOGUE.md B.8 "Toys"; C.3 "Spinning top"): a rag doll, a wooden
// pull-along horse, three tin soldiers, a spinning top (still / spinning: 4 frames, it wobbles), a bag of marbles, a cup
// and ball, a little red wagon, Pip's wooden sword, alphabet blocks, a hoop and stick, a Noah's ark with its animals and a
// tin whistle. Pip's things: handmade, painted, a bit worn (house-interior.md §14: wood, tin, calico, yarn). Small models
// on the home library's voxel engine through the wave kit (art3d/lib-kit3d.js): 8 rotations (round pieces: one view),
// free scale, recolour by region with presets, both styles (art2d/lib-toys2d.js). Model space as in furn-home3d.js (x
// across, y toward the front, footprint y −d…0, z up, world px). Scale (§2): Pip ≈ 30 tall, so his doll is ~10 and his
// wagon reaches his knee.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-toys3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "toys";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  Object.assign(P, { muslin: ["#fff4e0", "#f2e0c2", "#d4bc98", "#a48c6a"], yarnHair: ["#e8a060", "#c87038", "#9a4e24", "#683014"], dapple: ["#fbf6ec", "#e8dcc6", "#c2b298", "#8c7c66"],
    soldierRed: ["#f07a6a", "#cc3e36", "#962628", "#5e161c"], tinPaint: ["#7486b2", "#3e4e88", "#2c3866", "#1c2444"], marbleA: ["#c8e8ff", "#6ab0e8", "#3a7ab8", "#22507e"],
    marbleB: ["#ffd8a8", "#f49a4a", "#c86a26", "#86421a"], marbleC: ["#d8f0b0", "#8ec85a", "#5a9a38", "#3a6a26"], toyRed: ["#f4806a", "#d4503c", "#a2362c", "#68201c"] });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "toys", tags: [] }, meta, { tags: ["toy", "Pip"].concat(meta.tags || []) }), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;

  // the rag doll: a muslin head with button eyes and a stitched smile, red yarn plaits, a calico dress and a white pinafore,
  // striped stockings; sat with her legs out
  def("ty_rag_doll", { label: "Rag doll", w: 9, d: 8, h: 11, interact: { label: "Hug the doll" }, tags: ["doll", "rag doll", "calico"],
    regionMap: { muslin: "linen", calico: "fabric", linen: "fabric2", yarnHair: "detail", red: "fabric3" },
    palettes: { "red calico": { fabric: "#c84a4a" }, "yellow plaits": { detail: "#f2c460" }, "brown plaits": { detail: "#6a4a32" } } }, (S) => {
    const cy = -4.6;
    for (const s of [-1, 1]) {
      S.rod([s * 1.1, cy - 0.2, 1], [s * 1.5, cy + 3.6, 0.8], 0.75, "muslin", { part: "leg" + s, tex: (x, y) => (floor((y - cy) * 1.4) % 2 ? { m: "red" } : null) });
      S.ell(s * 1.6, cy + 3.8, 1.1, 0.8, 0.9, 0.9, "felt", { part: "leg" + s, d: 2 });
    }
    S.cyl(0, cy, 2.9, 0.4, 3.4, "calico", { part: "skirt", prof: (t) => 1 - t * 0.35, tex: (x, y, z) => (K.hash(floor(x * 1.6), floor(z * 1.6 + y)) > 0.78 ? { m: "linen" } : null) });
    S.box(-1.4, 1.4, cy + 1.4, cy + 2.2, 0.6, 4.8, "linen", { part: "pinafore", r: 0.4 });
    S.ell(0, cy, 5.2, 1.7, 1.3, 2.1, "calico", { part: "body", tex: (x, y, z) => (K.hash(floor(x * 1.6), floor(z * 1.6 + y)) > 0.78 ? { m: "linen" } : null) });
    for (const s of [-1, 1]) S.rod([s * 1.6, cy, 6.2], [s * 2.8, cy + 1.6, 3.8], 0.6, "muslin", { part: "arm" + s });
    S.ell(0, cy, 8.4, 1.8, 1.6, 1.8, "muslin", { part: "head", tex: (x, y, z, n) => {
      if (n[1] < 0.4) return null;
      if (abs(abs(x) - 0.7) < 0.35 && abs(z - 8.8) < 0.35) return { c: "#2a2236", d: 3 };
      if (abs(z - 7.7 + (0.25 - abs(x) * 0.25)) < 0.25 && abs(x) < 0.7) return { m: "red", d: 3 };
      return null; } });
    S.ell(0, cy - 0.3, 9.4, 1.95, 1.6, 1.1, "yarnHair", { part: "hair", tex: (x) => (floor(x * 2) % 2 ? -0.15 : null) });
    for (const s of [-1, 1]) S.rod([s * 1.8, cy - 0.2, 9], [s * 2.2, cy + 0.4, 6.4], 0.5, "yarnHair", { part: "plait" + s, tex: (x, y, z) => (floor(z * 2) % 2 ? -0.2 : null) });
  });

  // the wooden horse: a dapple-grey horse on a wheeled board, a red saddle cloth, a string to pull it by (floor toy)
  def("ty_wooden_horse", { label: "Wooden horse (pull toy)", w: 16, d: 7, mount: "floor", h: 12, interact: { label: "Pull the horse" }, tags: ["horse", "pull toy", "wooden", "wheels"],
    regionMap: { dapple: "paint", pine: "wood", toyRed: "fabric", soot: "detail", flax: "detail2" },
    palettes: { "bay": { paint: "#9a6038" }, "black": { paint: "#423e52" }, "blue saddle": { fabric: "#4a6aa8" } } }, (S) => {
    const cy = -3.5, dots = (x, y, z) => (K.hash(floor(x * 1.2), floor(z * 1.2 + y)) > 0.75 ? -0.2 : null);
    S.box(-6, 6, cy - 2.2, cy + 2.2, 1.6, 2.4, "pine", { part: "board", grain: "x", r: 0.3 });
    for (const x of [-4.6, 4.6]) for (const s of [-1, 1]) S.cylY(x, 1.5, 1.5, cy + s * 2.2 - (s < 0 ? 0.7 : 0), cy + s * 2.2 + (s > 0 ? 0.7 : 0), "toyRed", { part: "w" + x + s, tex: (px, py, pz) => (hypot(px - x, pz - 1.5) < 0.45 ? { m: "soot" } : null) });
    for (const [x, s] of [[-3.6, -1], [-3.6, 1], [3.4, -1], [3.4, 1]]) S.rod([x, cy + s * 1, 6.4], [x + (x < 0 ? -0.4 : 0.4), cy + s * 1.1, 2.4], 0.6, "dapple", { part: "legs", tex: dots });
    S.ell(0, cy, 7.4, 4.8, 1.9, 2, "dapple", { part: "body", tex: dots });
    S.box(-1.8, 1.4, cy - 2.05, cy + 2.05, 6.6, 9.6, "toyRed", { part: "saddle", r: 0.5 });
    S.rod([3.6, cy, 8.4], [5.4, cy, 11.6], 1.1, "dapple", { part: "neck", r1: 0.9, tex: dots });
    S.ell(6.4, cy, 11.6, 1.9, 1, 1.1, "dapple", { part: "head", tex: (x, y, z, n) => (abs(n[1]) > 0.5 && abs(x - 6.2) < 0.3 && abs(z - 12) < 0.3 ? { c: "#2a2236", d: 3 } : dots(x, y, z)) });
    S.ell(5.2, cy, 12.6, 0.4, 0.4, 0.9, "dapple", { part: "ears", d: 2 });
    S.rod([3.4, cy, 11.4], [4.8, cy, 13], 0.55, "flax", { part: "mane", tex: (x, y, z) => (floor(z * 2) % 2 ? -0.2 : null) });
    S.rod([-4.6, cy, 8], [-6.4, cy, 5], 0.6, "flax", { part: "tail", r1: 0.3 });
    S.rod([6, cy, 2], [8, cy + 2.4, 0.3], 0.18, "linen", { part: "string" });
  });

  // three tin soldiers on parade on a little stand (red coats, blue trousers, black shakos with a brass plate, muskets)
  def("ty_tin_soldiers", { label: "Tin soldiers (three)", w: 12, d: 5, h: 8, tags: ["soldiers", "tin soldiers", "tin", "parade"],
    regionMap: { soldierRed: "paint", tinPaint: "paint2", tin: "metal", soot: "detail", brass: "metal2", pine: "wood" },
    palettes: { "green coats": { paint: "#4c823a" }, "blue coats": { paint: "#3e4e88", paint2: "#e8dcc6" } } }, (S) => {
    const cy = -2.5;
    S.box(-5.8, 5.8, cy - 1.6, cy + 1.6, 0, 0.7, "pine", { part: "stand", grain: "x", r: 0.2 });
    [-3.6, 0, 3.6].forEach((x, i) => {
      const p = "s" + i;
      S.box(x - 1, x + 1, cy - 1, cy + 1, 0.7, 1.1, "tin", { part: p });
      for (const s of [-1, 1]) S.rod([x + s * 0.45, cy, 1.1], [x + s * 0.45, cy, 3.6], 0.42, "tinPaint", { part: p });
      S.box(x - 0.95, x + 0.95, cy - 0.6, cy + 0.6, 3.4, 5.8, "soldierRed", { part: p, r: 0.3, tex: (px, py, pz, n) => (front(n) && abs(px - x) < 0.2 ? { m: "brass", d: 2 } : abs(pz - 3.7) < 0.25 ? { m: "linen" } : null) });
      S.rod([x + 1.1, cy, 5.4], [x + 1.1, cy, 3.6], 0.3, "soldierRed", { part: p });
      S.ell(x, cy, 6.5, 0.7, 0.7, 0.75, "skin", { part: p, d: 2, tex: (px, py, pz, n) => (n[1] > 0.5 && abs(abs(px - x) - 0.3) < 0.15 && abs(pz - 6.6) < 0.2 ? { c: "#2a2236" } : null) });
      S.cyl(x, cy, 0.75, 7, 8.6, "soot", { part: p, prof: (t) => 0.9 + t * 0.15, tex: (px, py, pz, n) => (front(n) && abs(px - x) < 0.4 && pz < 7.9 ? { m: "brass", d: 2 } : null) });
      S.rod([x - 1.2, cy + 0.2, 3.2], [x - 1.2, cy + 0.2, 8.2], 0.25, "iron", { part: p + "m", d: 2 });
    });
  });

  // the spinning top: a turned maple top with painted rings; still (lying on its side) / spinning (upright, the rings
  // turning, a little wobble: 4 frames)
  const SPIN = ["spinning", "spinning1", "spinning2", "spinning3"];
  def("ty_spinning_top", { label: "Spinning top", w: 6, d: 6, states: ["still"].concat(SPIN), anim: { spinning: { frames: SPIN, fps: 8 } }, h: 6, interact: { label: "Spin the top" }, tags: ["top", "spinning top", "wooden"],
    regionMap: { maple: "wood", toyRed: "paint", cobalt: "paint2" }, palettes: { "green and yellow": { paint: "#5c9a44", paint2: "#f2c460" }, "plain": { paint: "#e2be86", paint2: "#bc965e" } } }, (S, st, C) => {
    const cy = -3, still = st === "still", f = C.frame, ph = f * PI / 4;
    const rings = (x, y, z) => { const zz = z; if (abs(zz - 3) < 0.4) return { m: "toyRed" }; if (abs(zz - 4) < 0.3) return { m: "cobalt" }; if (!still && abs(zz - 2) < 0.3 && floor((atan2(y - cy, x) + ph) * 2) % 2) return { m: "toyRed" }; return null; };
    // the top's own shape: the point at z 0, the body widening to the shoulder at z 4.4–5, the stem to 6.4
    const shape = { bb: [-2.6, cy - 2.6, 0, 2.6, cy + 2.6, 6.6], g: (x, y, z) => { const r = z < 0.6 ? 0.25 + z * 0.4 : z < 4.4 ? 0.5 + (z - 0.6) * 0.55 : z < 5 ? 2.5 : 0.5; return max(hypot(x, y - cy) - r, max(-z, z - (z < 5 ? 5 : 6.4))); } };
    if (still) {
      // on its side: turned about y so the shoulder and the point rest on the table
      const ang = 1.2, c = cos(ang), s = sin(ang), pz = 2.5;
      S.add(S.turned(shape, "y", [0, cy, pz], ang), "maple", { part: "top", tex: (x, y, z) => rings(0, y, x * s + (z - pz) * c + pz) });
    } else {
      const lean = 0.14, a = ph * 2;
      S.add(S.turned(S.turned(shape, "x", [0, cy, 0], lean * sin(a)), "y", [0, cy, 0], lean * cos(a)), "maple", { part: "top", tex: rings });
    }
  });

  // a drawstring bag of marbles (indigo ticking), a few spilled: clay and glass swirls
  def("ty_marbles", { label: "Marbles (and their bag)", w: 12, d: 8, h: 5, tags: ["marbles", "bag", "game", "glass"], regionMap: { indigo: "fabric", red: "detail", marbleA: "contents", marbleB: "contents2", marbleC: "contents3" },
    palettes: { "brown bag": { fabric: "#8e664a" }, "red bag": { fabric: "#c84a4a" } } }, (S) => {
    const cy = -4;
    S.ell(-2.4, cy, 2, 2.8, 2.6, 2.1, "indigo", { part: "bag", tex: (x) => (floor(x * 1.6) % 3 === 0 ? { m: "linen", a: -0.1 } : null) });
    S.cyl(-2.4, cy, 1.1, 3.6, 5, "indigo", { part: "neck", prof: (t) => 0.7 + t * 0.6, tex: (x, y, z) => (z > 4.6 ? -0.15 : null) });
    S.torus(-2.4, cy, 3.9, 1, 0.3, "z", "red", { part: "string" }); S.rod([-1.6, cy + 0.8, 3.8], [0.6, cy + 2.6, 0.4], 0.2, "red", { part: "string" });
    [[1.6, 1.4, "marbleA"], [3.2, -0.6, "marbleB"], [2.4, 3.2, "marbleC"], [4.6, 1.6, "marbleA"], [0.2, -2.8, "marbleB"]].forEach(([x, y, m], i) =>
      S.ell(x, cy + y, 0.8, 0.85, 0.85, 0.85, m, { part: "m" + i, d: 3, tex: (px, py, pz, n, c) => (abs(sin((px - x) * 4 + (pz - 0.8) * 3)) > 0.8 ? { m: "milk" } : K.gloss(c, n, 0.4)) }));
  });

  // the cup and ball: a turned maple cup on a handle, the red ball on its string
  def("ty_cup_ball", { label: "Cup and ball", w: 12, d: 6, h: 3, tags: ["cup and ball", "bilboquet", "game", "wooden"], regionMap: { maple: "wood", toyRed: "paint" }, palettes: { "blue ball": { paint: "#4a6aa8" } } }, (S) => {
    const cy = -3;
    S.rod([-5, cy, 1], [1, cy, 1], 0.6, "maple", { part: "handle", tex: (x) => (abs(x + 4.4) < 0.3 ? -0.2 : null) });
    S.add(S.turned({ bb: [-2, cy - 2, -1, 2, cy + 2, 3], g: (x, y, z) => { const r = hypot(x, y - cy); return max(max(r - 1.6 - z * 0.1, max(-z, z - 1.6)), z > 0.4 ? 1.25 + z * 0.1 - r : -9); } }, "y", [1, cy, 1], PI / 2), "maple", { part: "cup" });
    S.ell(3.4, cy + 2.2, 1.1, 1.1, 1.1, 1.1, "toyRed", { part: "ball", tex: (x, y, z, n, c) => K.gloss(c, n, 0.35) });
    S.rod([-0.6, cy + 0.2, 1], [1.4, cy + 2.6, 0.2], 0.12, "linen", { part: "string" }); S.rod([1.4, cy + 2.6, 0.2], [2.6, cy + 2.4, 0.6], 0.12, "linen", { part: "string" });
  });

  // the little red wagon: a plank box painted red with a stencilled name, four spoked wheels, the pull handle (floor toy)
  def("ty_toy_wagon", { label: "Toy wagon", w: 18, d: 10, mount: "floor", h: 8, surface: { z: 4.4 }, interact: { label: "Pull the wagon" }, tags: ["wagon", "cart", "pull toy", "red"],
    regionMap: { toyRed: "paint", oak: "wood", iron: "metal", mustard: "detail" }, palettes: { "green": { paint: "#4c823a" }, "blue": { paint: "#4a6aa8" }, "natural": { paint: "#d4a670" } } }, (S) => {
    const cy = -5;
    S.box(-6.5, 6.5, cy - 3.4, cy + 3.4, 3, 6.4, "toyRed", { part: "box", grain: "x", r: 0.3, cut: [Box(-5.9, 5.9, cy - 2.8, cy + 2.8, 3.6, 8)], tex: (x, y, z, n) => (front(n) && abs(z - 5) < 0.3 ? -0.15 : front(n) && FH.textInk && FH.textInk("PIP", x + 5.5, 6 - z) ? { m: "mustard", d: 3 } : null) });
    S.box(-6, 6, cy - 0.5, cy + 0.5, 2.2, 3, "iron", { part: "axle", r: 0.2 });
    for (const x of [-4.4, 4.4]) for (const s of [-1, 1]) {
      const y0 = cy + s * 3.4, y1 = y0 + s * 0.8;
      S.cylY(x, 2.2, 2.2, min(y0, y1), max(y0, y1), "oak", { part: "w" + x + s, tex: (px, py, pz) => { const r = hypot(px - x, pz - 2.2), a = atan2(pz - 2.2, px - x); return r > 1.7 ? { m: "iron" } : r < 0.6 ? { m: "iron" } : abs(sin(a * 3)) < 0.35 ? null : -0.35; } });
    }
    S.rod([6.5, cy, 3.4], [9, cy, 1], 0.32, "iron", { part: "handle" }); S.cylY(9, 1, 0.45, cy - 1.4, cy + 1.4, "oak", { part: "handle" });
  });

  // Pip's wooden sword: a whittled pine blade, a crossguard, a grip wrapped in leather, a round pommel
  def("ty_wooden_sword", { label: "Wooden sword (Pip's)", w: 20, d: 5, h: 2, interact: { label: "Pick up the sword" }, tags: ["sword", "wooden sword", "play", "adventurer"],
    regionMap: { pine: "wood", oak: "wood2", leather: "fabric" }, palettes: { "painted silver": { wood: "#c8d0dc" }, "red grip": { fabric: "#c84a4a" } } }, (S) => {
    const cy = -2.5, z = 0.7;
    S.fn([-9.6, cy - 1.2, 0, 4, cy + 1.2, 1.4], (x, y, zz) => { const hw = x < -7 ? 0.9 * (x + 9.6) / 2.6 + 0.1 : 1; return max(max(abs(y - cy) - hw, abs(zz - z) - 0.4), max(-9.6 - x, x - 4)); }, "pine", { part: "blade", grain: "x", tex: (x, y, zz, n) => (n[2] > 0.5 && abs(y - cy) < 0.2 && x < 2 ? -0.18 : null) });
    S.box(3.6, 4.6, cy - 2.4, cy + 2.4, 0, 1.4, "oak", { part: "guard", r: 0.35 });
    S.cylX(cy, z, 0.6, 4.6, 8.4, "leather", { part: "grip", tex: (x) => (floor(x * 2) % 2 ? -0.2 : null) });
    S.ell(9, cy, z, 0.95, 0.95, 0.95, "oak", { part: "pommel", d: 2 });
  });

  // alphabet blocks: painted letter blocks, two side by side, one on top, one tumbled (letters on every face)
  const BLOCKS = [[-4.6, 0, 0, 0, "A", "toyRed"], [1.2, 0.3, 0, 0.12, "B", "cobalt"], [-1.6, 0, 5.6, -0.2, "C", "mustard"], [6.6, 1, 0, 0.7, "P", "moss"]];
  def("ty_blocks", { label: "Alphabet blocks", w: 20, d: 10, h: 12, tags: ["blocks", "alphabet", "letters", "ABC", "wooden"], regionMap: { maple: "wood", toyRed: "paint", cobalt: "paint2", mustard: "paint3", moss: "paint4" },
    palettes: { "plain wood": { paint: "#bc965e", paint2: "#bc965e", paint3: "#bc965e", paint4: "#bc965e" } } }, (S) => {
    const cy = -5, s = 5.6;
    for (const [x, y, z, a, ch, m] of BLOCKS) {
      const bx = { bb: [x - s / 2, cy + y - s / 2, z, x + s / 2, cy + y + s / 2, z + s], g: Box(x - s / 2, x + s / 2, cy + y - s / 2, cy + y + s / 2, z, z + s, 0.3).g };
      S.add(S.turned(bx, "z", [x, cy + y, 0], a), "maple", { part: "b" + ch, tex: (px, py, pz, n) => {
        // (back into the block's own frame: u across, v toward its front, w up from its bottom)
        const ca = cos(-a), sa = sin(-a), u = (px - x) * ca - (py - cy - y) * sa, v = (px - x) * sa + (py - cy - y) * ca, w = pz - z;
        const nu = n[0] * ca - n[1] * sa, onTop = n[2] > 0.6, onSide = !onTop && abs(nu) > 0.6;
        const fu = onSide ? v * Math.sign(nu) : u, fv = onTop ? v : s / 2 - w + 0;   // (face coords from its middle: across, down)
        if (max(abs(fu), abs(onTop ? v : w - s / 2)) > s / 2 - 0.4) return { m, a: 0.05 };
        if (FH.textInk && FH.textInk(ch, fu + 1.5, fv + 2.5)) return { m, d: 3 };
        return null; } });
    }
  });

  // the hoop and stick: a bentwood hoop and its driving stick, lying on the floor
  def("ty_hoop", { label: "Hoop and stick", w: 18, d: 16, mount: "floor", h: 2, tags: ["hoop", "hoop and stick", "game", "outdoor"], regionMap: { maple: "wood", walnut: "wood2", toyRed: "paint" }, palettes: { "painted red": { wood: "#d4503c" } } }, (S) => {
    const cy = -8;
    S.torus(-1, cy, 0.5, 7, 0.55, "z", "maple", { R2: 7, part: "hoop", tex: (x, y) => (floor((atan2(y - cy, x + 1) + PI) * 3) % 5 === 0 ? -0.25 : null) });
    S.rod([2, cy + 7.6, 0.5], [8.6, cy - 2, 0.5], 0.42, "walnut", { part: "stick" });
  });

  // the Noah's ark: a painted hull, the cabin with windows and a red roof, a ramp, two giraffes and two sheep going aboard
  def("ty_noahs_ark", { label: "Noah's ark", w: 18, d: 9, h: 12, tags: ["Noah's ark", "ark", "animals", "Sunday toy", "wooden"],
    regionMap: { oak: "wood", paintBlue: "paint", toyRed: "paint2", paintCream: "paint3", mustard: "contents", fleece: "contents2" },
    palettes: { "green hull": { paint: "#4c823a" }, "plain wood": { paint: "#b47c46", paint2: "#8a5a30", paint3: "#d8a066" } } }, (S) => {
    const cy = -4.8;
    S.fn([-7.6, cy - 3.4, 0, 7.6, cy + 3.4, 3.6], (x, y, z) => { const w = 3.2 * sqrt(max(0, 1 - (x / 7.8) ** 4)) * (0.7 + 0.3 * z / 3.6); return max(abs(y - cy) - w, max(-z, z - 3.6)); }, "paintBlue", { part: "hull", tex: (x, y, z) => (abs(z - 2.8) < 0.3 ? { m: "paintCream" } : null) });
    S.box(-4.4, 3.4, cy - 2.2, cy + 2.2, 3.6, 7.6, "paintCream", { part: "cabin", tex: (x, y, z, n) => (front(n) && z > 5 && z < 6.6 && (floor(x + 10) % 3 === 0) ? { m: "soot", d: 2 } : null) });
    for (const s of [-1, 1]) S.add(S.turned(Box(-5, 4, cy, cy + s * 3, 7.4, 8), "x", [0, cy, 7.4], 0), "toyRed", { part: "roof" + s, cut: [] });
    S.fn([-5, cy - 3, 7.4, 4, cy + 3, 10.4], (x, y, z) => max(max(-5 - x, x - 4), max(abs(y - cy) - (10.4 - z) * 1.05, 7.4 - z)), "toyRed", { part: "roof", tex: (x, y, z) => (floor(z * 1.5) % 2 ? -0.12 : null) });
    S.add(S.turned(Box(4.6, 9.4, cy + 1.2, cy + 3.2, 0, 0.5), "y", [4.6, cy, 3.4], 0.62), "oak", { part: "ramp", grain: "x" });
    // giraffes on deck, sheep on the ramp
    for (const [x, y] of [[-6.2, -1], [-6.4, 1]]) { S.ell(x, cy + y, 4.8, 1, 0.6, 0.7, "mustard", { part: "gir" + y, tex: (px, py, pz) => (K.hash(floor(px * 2), floor(pz * 2)) > 0.6 ? -0.25 : null) }); S.rod([x + 0.6, cy + y, 5], [x + 1, cy + y, 8], 0.35, "mustard", { part: "gir" + y }); S.ell(x + 1.3, cy + y, 8.2, 0.6, 0.35, 0.35, "mustard", { part: "gir" + y, d: 2 }); }
    for (const [x, z] of [[6.4, 2.6], [8.2, 1.4]]) { S.ell(x, cy + 2.2, z + 1, 0.9, 0.6, 0.65, "fleece", { part: "sh" + x, d: 2 }); S.ell(x + 0.9, cy + 2.2, z + 1.3, 0.35, 0.3, 0.3, "soot", { part: "sh" + x, d: 2 }); }
  });

  // the tin whistle: a tin tube with a wooden fipple and six finger holes
  def("ty_tin_whistle", { label: "Tin whistle", w: 12, d: 4, h: 2, interact: { label: "Play a tune" }, tags: ["whistle", "tin whistle", "penny whistle", "music"], regionMap: { tin: "metal", pine: "wood" }, palettes: { "brass": { metal: "#f2c14a" } } }, (S) => {
    const cy = -2;
    S.cylX(cy, 0.8, 0.75, -4.6, 3.6, "tin", { part: "tube", tex: (x, y, z, n) => (n[2] > 0.5 && [-2.4, -1.4, -0.4, 0.8, 1.8, 2.8].some((h) => abs(x - h) < 0.3) ? { m: "soot", d: 3 } : n[2] > 0.6 && abs(x + 3.6) < 0.4 ? -0.3 : null) });
    S.cylX(cy, 0.9, 0.85, 3.6, 5.6, "pine", { part: "fipple", prof: (t) => 1 - t * 0.35, tex: (x, y, z, n) => (n[2] > 0.5 && abs(x - 3.9) < 0.3 ? { m: "soot", d: 3 } : null) });
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
