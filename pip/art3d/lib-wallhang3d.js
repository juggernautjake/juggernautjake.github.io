// Asset gaps, CATALOGUE B.7 (2026-10-05): more WALL DECOR, beside art3d/lib-walldecor3d.js (W2c) and lib-wallart3d.js (W3):
// photographs and tintypes (a single tintype, a hinged pair, a family cluster of 3–5 frames, a cabinet card on its easel for
// a table), two more clocks (the wall regulator with its long pendulum, an ogee shelf clock; running ×4 / stopped / broken,
// meta.clockFace per view for the game's hands), four more mirrors (rectangular gilt, the hall mirror with hooks, a shaving
// mirror on its shelf, a convex mirror with an eagle), the racks and boxes (spoon rack, pipe box, candle box, wall pocket of
// letters, knife rack), the hanging things (onion braid, gourd dipper, a broom on a nail, a washboard on a nail, a quilt hung
// on a rod in four patterns, a county map pinned up, a horse-collar mirror) and the shelves (a wall shelf of any length, a
// corner shelf, a plate shelf). Every piece is mount "wall" (back on the wall plane, model y = −d, facing out, +y; S = on the
// back wall), meta.z its bottom above the floor, the strip collision and wall attach as the W2c wall decor; the cabinet card
// and the shelf clock are table pieces. Models on the home library's voxel engine through the wave kit (art3d/lib-kit3d.js):
// 8 rotations, free scale, recolour by region with presets, both styles (the 2D twin is registered from here).
// Scale (tools/house-interior.md §2): pictures hang at ~40, a door is 55, Pip ~30. Period (§14): 1890s prairie farmhouse.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-wallhang3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "wallhang";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome, I = V.Interior;
  const addPal = (o) => { for (const [k, r] of Object.entries(o)) if (r && !P[k]) P[k] = r; };   // (never over a ramp another library named)
  addPal({
    japanBlk: ["#5e5462", "#3c3440", "#28222c", "#18141c"], sepiaT: ["#efe2c4", "#c4ae86", "#86704e", "#4e3e2c"], tinMat: ["#fff0a8", "#e8c060", "#b08a38", "#6e5220"],
    claypipe: ["#fffaf2", "#f2ecdf", "#d6ccb8", "#a89c86"], onion: ["#f6d49a", "#d8a65e", "#a8763a", "#6e4a22"], onionSkin: ["#f0b070", "#c8783c", "#985224", "#603214"],
    gourd: ["#f2d690", "#d8b064", "#a8803e", "#6e5226"], zinc: ["#e8ecf0", "#b8c0c8", "#8a949e", "#5c6670"], mapPaper: ["#f8ecc8", "#e8d4a0", "#c4ac76", "#8c784e"],
    collar: ["#b4744a", "#8a5430", "#62381e", "#3e2212"], quiltRed: ["#ec8c84", "#d46a64", "#a84a4a", "#743234"], quiltGold: ["#fae09c", "#f0c878", "#c89a50", "#8e6c34"],
    quiltBlue: ["#a4bcec", "#7a9ad8", "#5470b0", "#3a4e80"], quiltGreen: ["#b0d898", "#88b870", "#5e8c4e", "#406236"], quiltCream: ["#fff8e6", "#f2e4c4", "#d6c49e", "#a8946e"],
    steelK: ["#eef2f8", "#c2c8d4", "#8e96a6", "#5c6272"], dialW: ["#fffbf0", "#f6efdc", "#ddd2b6", "#ada084"],
  });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const defs = {};
  const def = (name, meta, build) => { defs[name] = meta; K.def(L, name, Object.assign({ cat: "Decor", set: "wall decor", mount: "wall", against: "wall", z: 40 }, meta, { tags: (meta.mount === "table" ? [] : ["wall"]).concat(meta.tags || []) }), build); };
  const front = (n) => n[1] > 0.55, top = (n) => n[2] > 0.55;
  const ink = (s, u, v) => FH.textInk && FH.textInk(s, u, v);
  const G = () => (V.LibWallDecor && V.LibWallDecor.GALLERY) || {};
  const pm = (m, a = 0) => ({ m, a });
  // a sepia child (a little girl with a bow), for the cluster
  const child = (u, v) => {
    const head = hypot((u - 0.5) / 0.17, (v - 0.42) / 0.21) < 1, bow = hypot((u - 0.66) / 0.1, (v - 0.2) / 0.06) < 1, body = hypot((u - 0.5) / 0.3, (v - 1.02) / 0.36) < 1;
    if (bow) return pm("sepiaT", 0.3);
    if (head && v < 0.3) return pm("sepiaT", -0.25);
    if (head) return pm("sepiaT", u < 0.45 ? 0.35 : 0.18);
    if (body) return v < 0.78 && abs(u - 0.5) < 0.12 ? pm("sepiaT", 0.25) : pm("sepiaT", -0.05);
    return pm("sepiaT", 0.22 - v * 0.2);
  };
  const portrait = (k) => (k === "child" ? child : G()[k] || G().portrait_gent || child);
  // a picture inside a face: oval (rx, rz) or rectangular (w, h) centred (0, cz) on the plane y → texture
  const picTex = (pic, cx, cz, rx, rz, oval) => (x, y, z) => { const u = (x - cx) / (2 * rx) + 0.5, v = (cz - z) / (2 * rz) + 0.5; if (oval && hypot((x - cx) / rx, (z - cz) / rz) > 1) return null; if (u < 0 || u > 1 || v < 0 || v > 1) return null; return pic(u, v) || pm("sepiaT", -0.3); };
  // a nail and a hanging cord (from two points on the back to the nail)
  function hangWire(S, xs, zc, zn, y = -0.5) { for (const x of xs) S.rod([x, y - 0.3, zc], [0, y - 0.4, zn], 0.28, "iron", { part: "wire" }); S.ell(0, y - 0.4, zn + 0.3, 0.6, 0.6, 0.6, "brass", { part: "nail", d: 3 }); }

  // ================================================================================================= PHOTOGRAPHS
  // a single tintype: a japanned frame, an oval gilt mat, a sepia portrait under glass
  def("wd_tintype", { label: "Tintype (oval mat, japanned frame)", w: 10, d: 2, z: 42, h: 15, interact: { label: "Look at the tintype" }, tags: ["photograph", "tintype", "portrait", "sepia", "family"],
    params: { who: { def: "portrait_gent", of: ["portrait_gent", "portrait_lady", "child"] } }, regionMap: { japanBlk: "trim", tinMat: "metal", sepiaT: "fixed", iron: "metal2", brass: "metal2" },
    palettes: { "walnut": { trim: "#84502e" }, "gilt": { trim: "#ffd86a" }, "velvet red": { trim: "#8e2844" } } }, (S, st, C) => {
    const who = CUR.who || "portrait_gent";
    S.box(-5, 5, -2, -0.8, 0, 13, "japanBlk", { part: "frame", r: 0.3, tex: (x, y, z, n) => (front(n) && min(x + 5, 5 - x, z, 13 - z) < 0.6 ? 0.25 : null) });
    S.box(-4, 4, -1.4, -0.6, 1, 12, "tinMat", { part: "mat", flat: true, a: 0.6, tex: (x, y, z) => { const e = hypot(x / 3.2, (z - 6.5) / 4.4); if (e < 1) return picTex(portrait(who), 0, 6.5, 3.2, 4.4, true)(x, y, z); return e < 1.15 ? 0.25 : floor((x + z) * 2) % 3 === 0 ? -0.15 : null; } });
    hangWire(S, [-3.4, 3.4], 12, 15.4, -1.2);
  });
  // a hinged pair: two oval tintypes in a little double frame (Grandpa and Grandma, young)
  def("wd_tintype_pair", { label: "Tintypes, a hinged pair", w: 16, d: 2, z: 42, h: 12, interact: { label: "Look at the tintypes" }, tags: ["photograph", "tintype", "pair", "portrait", "wedding", "family"],
    regionMap: { walnut: "trim", tinMat: "metal", sepiaT: "fixed", brass: "metal2", iron: "metal2" }, palettes: { "japanned": { trim: "#3c3440" }, "gilt": { trim: "#ffd86a" } } }, (S) => {
    for (const s of [-1, 1]) {
      const cx = s * 3.9, pic = portrait(s < 0 ? "portrait_gent" : "portrait_lady");
      S.add(S.turned(Box(cx - 3.6, cx + 3.6, -2, -0.8, 0, 10), "z", [s * 0.2, -2, 0], -s * 0.06), "walnut", { part: "leaf" + s, r: 0.3, tex: (x, y, z, n) => (front(n) && hypot((x - cx) / 2.3, (z - 5) / 3.4) > 1.15 && floor((x * 1.5 + z)) % 4 === 0 ? -0.2 : null) });
      S.add(S.turned(Box(cx - 2.9, cx + 2.9, -1.6, -0.4, 1, 9), "z", [s * 0.2, -2, 0], -s * 0.06), "tinMat", { part: "mat" + s, flat: true, a: 0.6, tex: (x, y, z) => { const e = hypot((x - cx) / 2.3, (z - 5) / 3.3); return e < 1 ? picTex(pic, cx, 5, 2.3, 3.3, true)(x, y, z) : e < 1.18 ? 0.25 : null; } });
    }
    S.box(-0.5, 0.5, -1.9, -0.7, 2, 8, "brass", { part: "hinge", tex: (x, y, z) => (floor(z) % 2 ? 0.2 : -0.1) });
    hangWire(S, [-6, 6], 9, 12.2, -1.2);
  });
  // the family cluster: a big oval (the family) in the middle, smaller frames round it (3, 4 or 5 pictures)
  const CL = [[0, 6, 4.8, 6, "oval", "family", "gilt"], [-9.5, 9, 3, 4, "rect", "portrait_gent", "walnut"], [9.5, 9, 3, 4, "rect", "portrait_lady", "walnut"], [-9, 0.5, 2.6, 3.2, "oval", "child", "japanBlk"], [9.5, 0.8, 3, 3, "rect", "hound", "oak"]];
  def("wd_photo_cluster", { label: "Family photographs (a cluster)", w: 28, d: 2, z: 36, h: 20, interact: { label: "Look at the photographs" }, tags: ["photographs", "family", "cluster", "portraits", "tintypes", "cabinet cards"],
    params: { n: { def: 5, of: [3, 4, 5] } }, regionMap: { gilt: "trim", walnut: "trim2", japanBlk: "trim3", oak: "trim4", sepiaT: "fixed", iron: "metal", brass: "metal" },
    palettes: { "all walnut": { trim: "#84502e", trim3: "#84502e", trim4: "#84502e" }, "all gilt": { trim2: "#ffd86a", trim3: "#ffd86a", trim4: "#ffd86a" } } }, (S) => {
    const n = +CUR.n || 5;
    CL.slice(0, n).forEach(([cx, cz, rx, rz, shape, pic, m], i) => {
      const t = 1.1, part = "f" + i, img = portrait(pic);
      if (shape === "oval") {
        S.cylY(cx, cz, rx + t, -2, -0.8, m, { r2: rz + t, part, tex: (x, y, z, n2) => (front(n2) && hypot((x - cx) / (rx + t), (z - cz) / (rz + t)) > 0.92 ? 0.22 : null) });
        S.cylY(cx, cz, rx, -1.4, -0.4, "sepiaT", { r2: rz, part: part + "p", flat: true, a: 0.6, tex: picTex(img, cx, cz, rx, rz, true) });
      } else {
        S.box(cx - rx - t, cx + rx + t, -2, -0.8, cz - rz - t, cz + rz + t, m, { part, r: 0.2, tex: (x, y, z, n2) => (front(n2) && min(x - cx + rx + t, cx + rx + t - x, z - cz + rz + t, cz + rz + t - z) < 0.5 ? 0.22 : null) });
        S.box(cx - rx, cx + rx, -1.4, -0.4, cz - rz, cz + rz, "sepiaT", { part: part + "p", flat: true, a: 0.6, tex: picTex(img, cx, cz, rx, rz, false) });
      }
      S.ell(cx, -1.6, cz + rz + t + 0.6, 0.5, 0.5, 0.5, "brass", { part: part + "n", d: 3 });
    });
  });
  // a cabinet card (a photograph on stiff card, gilt-edged) on a little brass easel, for a table, a mantel or the piano
  def("st_cabinet_card", { label: "Cabinet card on an easel", mount: "table", against: "free", w: 7, d: 5, z: 0, h: 10, interact: { label: "Look at the photograph" }, tags: ["photograph", "cabinet card", "easel", "portrait", "mantel", "piano"],
    params: { who: { def: "portrait_lady", of: ["portrait_gent", "portrait_lady", "child", "family"] } }, regionMap: { paperC: "paper", gilt: "trim", brass: "metal", sepiaT: "fixed" },
    palettes: { "black card": { paper: "#3c3440" }, "nickel easel": { metal: "#c8d0dc" } } }, (S) => {
    const who = CUR.who || "portrait_lady", cy = -2.2, lean = -0.22;
    S.add(S.turned(Box(-3, 3, cy - 0.3, cy + 0.3, 1.4, 10), "x", [0, cy, 1.4], lean), "paperC", { part: "card", flat: true, a: 0.6, tex: (x, y, z, n) => {
      if (n[1] < 0.3) return null; const zz = 1.4 + (z - 1.4) / cos(lean);
      if (zz > 8.6 || zz < 2.6 || abs(x) > 2.4) return abs(x) > 2.75 || zz > 9.7 || zz < 1.7 ? { m: "gilt" } : zz < 2.4 && abs(x) < 1.4 ? { m: "gilt", a: -0.15 } : null;
      return picTex(portrait(who), 0, 5.6, 2.4, 3, false)(x, y, zz); } });
    for (const s of [-1, 1]) S.rod([s * 2.2, cy + 0.6, 0], [s * 0.6, cy - 0.6, 9], 0.3, "brass", { part: "easel" });
    S.rod([0, cy - 3, 0], [0, cy - 0.4, 7.4], 0.3, "brass", { part: "easel" }); S.rod([-2.6, cy + 0.6, 1.4], [2.6, cy + 0.6, 1.4], 0.32, "brass", { part: "easel" });
  });
  if (!FH.PAL3.paperC) FH.PAL3.paperC = P.paperC = ["#f6ecd6", "#e8dabc", "#c8b694", "#988664"];

  // ================================================================================================= CLOCKS
  const RUN = ["running", "running1", "running2", "running3"], SWING = [0, 0.18, 0, -0.18];
  const ANIM = { running: { frames: RUN, fps: 2 } };
  // a dial (u, v from its middle, R its radius; hh null: a running clock — the game draws its hands from meta.clockFace)
  function dial(u, v, R, hh, mm, bezel) {
    const r = hypot(u, v); if (r > R) return null;
    if (r > R - 0.8) return { m: bezel || "brass", a: u < 0 ? 0.2 : -0.1 };
    const hand = (ang, len, w) => { const x = sin(ang), y = cos(ang), t = u * x + v * y, s = abs(u * y - v * x); return t > -0.3 && t < len && s < w; };
    if (hh != null && (hand((hh % 12 + mm / 60) / 12 * TAU, R * 0.5, 0.45) || hand(mm / 60 * TAU, R * 0.78, 0.4))) return { c: "#2a2236", d: 3 };
    if (r < 0.6) return { c: "#2a2236", d: 3 };
    if (r > R - 2 && abs(((atan2(u, v) / TAU) * 12 + 12.5) % 1 - 0.5) > 0.38) return { c: "#4a3e50", d: 2 };
    return { m: "dialW", a: 0.15 };
  }
  const crack = (u, v) => abs(v - u * 0.8 - 1) < 0.35 || (abs(v + u * 0.5 - 1.6) < 0.3 && u > 0);
  // the wall regulator: a tall walnut case, a turned crest and finials, a round dial in the head, the long glass door with
  // the gridiron pendulum and its big brass bob (the "Regulator" in gilt letters on the glass)
  def("wd_clock_regulator", { label: "Wall regulator clock", w: 14, d: 5, z: 20, h: 46, states: RUN.concat(["stopped", "broken"]), anim: ANIM, interact: { label: "What time is it?" },
    clockFace: FH.clockViews({ x: 0, y: -1.4, z: 34, r: 4.8, hour: 2.4, min: 3.7, rots: ["S"] }, 14, 5), tags: ["clock", "regulator", "pendulum", "wall clock", "time", "Vienna"],
    regionMap: { walnut: "wood", brass: "metal", dialW: "detail", glass: "glass", soot: "fixed", gilt: "metal2" }, palettes: { "oak": { wood: "#b47c46" }, "cherry": { wood: "#aa5a3e" }, "ebonised": { wood: "#3a3036" } } }, (S, st, C) => {
    const broken = st === "broken", stopped = st === "stopped" || broken, ang = stopped ? (broken ? 0.4 : 0) : SWING[C.frame & 3], cz = 34;
    const [hh, mm] = broken ? [6, 30] : stopped ? [10, 10] : [null, 0];
    // the head (the dial's square) and the crest
    S.box(-6.5, 6.5, -5, -1.4, 27.5, 40.5, "walnut", { part: "head", grain: "x", tex: (x, y, z, n) => { if (!front(n)) return null; const u = x, v = z - cz, r = hypot(u, v); if (r < 4.8) { if (broken && crack(u, v)) return { c: "#ffffff", d: 3 }; return dial(u, v, 4.8, hh, mm); } return r < 5.4 ? -0.28 : min(x + 6.5, 6.5 - x, z - 27.5, 40.5 - z) < 0.6 ? 0.22 : null; } });
    S.add(S.turned(Box(-5.5, 5.5, -4.6, -2, 40.5, 42.2), "y", [0, -3, 40.5], 0), "walnut", { part: "crest", tex: (x, y, z) => (floor(x * 1.2) % 2 ? 0.1 : -0.1) });
    S.ell(0, -3.2, 43.2, 1.6, 1.2, 1.6, "walnut", { part: "crest" });
    for (const s of [-1, 1]) { S.cyl(s * 6, -3.2, 0.7, 40.5, 43.4, "walnut", { part: "fin" + s, prof: (t) => 0.5 + 0.5 * sin(PI * t) }); }
    // the trunk with its glass door: the pendulum behind
    const win = Box(-4.6, 4.6, -3.2, 2, 4, 26.4);
    S.box(-6, 6, -5, -1.6, 2, 27.5, "walnut", { part: "trunk", grain: "z", cut: [win] });
    S.box(-4.6, 4.6, -4.6, -4, 4, 26.4, "soot", { part: "inside", a: 0.32 });
    // (the gridiron rod and the bob, swinging)
    const pz = 8, plen = 18, px = sin(ang) * plen;
    if (broken) { S.rod([-1.6, -3.6, 5.2], [3, -3.6, 4.6], 0.32, "brass", { part: "pend", d: 2 }); S.cylY(-2.2, 5.4, 2.4, -3.8, -3, "brass", { part: "pend", d: 2 }); }
    else { for (const dx of [-0.5, 0.5]) S.rod([dx, -3.6, 26], [px * 0.95 + dx, -3.6, pz + 1.2], 0.22, "brass", { part: "pend", d: 2 }); S.cylY(px, pz, 2.6, -3.9, -3.1, "brass", { part: "bob", d: 2, tex: (x, y, z, n, c) => K.gloss(c, n, 0.32) }); }
    // the weight (a brass cylinder on its cable, right of the rod): low when stopped
    const wz = stopped ? 6 : 15;
    S.rod([3, -3.6, 26], [3, -3.6, wz + 4], 0.18, "iron", { part: "cable" }); S.cyl(3, -3.6, 1, wz, wz + 4, "brass", { part: "weight", tex: (x, y, z, n, c) => K.gloss(c, n, 0.3) });
    // the glass door, "REGULATOR" lettered in gilt across its foot
    // (the glass door: a streak of sheen and, broken, the crack; the pendulum shows through the pane)
    S.rod([-4.2, -1.5, 22], [-1.2, -1.5, 25.6], 0.25, "glass", { part: "sheen", tex: () => 0.45 });
    if (broken) S.rod([-3.6, -1.5, 12], [2.6, -1.5, 19], 0.22, "glass", { part: "crack", tex: () => ({ c: "#ffffff", d: 3 }) });
    S.box(-4.4, 4.4, -1.4, -1.2, 5.2, 6.6, "gilt", { part: "letters", flat: true, a: 0.7, tex: (x) => (floor(x * 1.6) % 2 ? 0.1 : -0.2) });
    S.box(-6.4, 6.4, -5.2, -1.2, 0, 2, "walnut", { part: "base", r: 0.4 }); S.ell(0, -3.2, -0.6, 2.4, 1.6, 1.2, "walnut", { part: "drop" });
    if (!broken) S.ell(3.4, -1.2, 32, 1.2, 0.3, 0.3, "brass", { part: "key", d: 3 });
  });
  // the ogee shelf clock (a Connecticut clock): a rectangular case with ogee mouldings, the dial on top, a painted tablet of a
  // house below with a window for the pendulum's bob; a table / shelf / mantel piece
  def("st_clock_shelf", { label: "Shelf clock (ogee)", mount: "table", against: "wall", w: 12, d: 5, z: 0, h: 18, states: RUN.concat(["stopped"]), anim: ANIM, interact: { label: "What time is it?" },
    clockFace: FH.clockViews({ x: 0, y: 0, z: 13.4, r: 3.4, hour: 1.7, min: 2.6, rots: ["S"] }, 12, 5), tags: ["clock", "shelf clock", "ogee", "mantel", "Connecticut", "time"],
    regionMap: { walnut: "wood", dialW: "detail", glass: "glass", brass: "metal", picSky: "fixed", picRed: "fixed", picGrass: "fixed", gilt: "metal2" }, palettes: { "mahogany": { wood: "#7a3a2e" }, "rosewood": { wood: "#5e2a26" }, "oak": { wood: "#b47c46" } } }, (S, st, C) => {
    const stopped = st === "stopped", ang = stopped ? 0 : SWING[C.frame & 3], cz = 13.4;
    const ogee = (x, y, z, n) => (front(n) && min(x + 6, 6 - x, z, 18 - z) < 1.6 ? (min(x + 6, 6 - x, z, 18 - z) < 0.7 ? 0.25 : -0.22) : null);
    const win = Box(-1.6, 1.6, -3, 2, 2.6, 4.6);
    S.box(-6, 6, -5, 0, 0, 18, "walnut", { part: "case", grain: "x", cut: [win], tex: (x, y, z, n) => {
      const o = ogee(x, y, z, n); if (o != null) return o; if (!front(n)) return null;
      const r = hypot(x, z - cz); if (r < 3.6) return dial(x, z - cz, 3.6, stopped ? 4 : null, stopped ? 20 : 0, "gilt");
      if (z > 2 && z < 9.4 && abs(x) < 4.4) { const u = (x + 4.4) / 8.8, v = (9.4 - z) / 7.4; if (u > 0.3 && u < 0.7 && v > 0.15 && v < 0.55) return v < 0.32 - abs(u - 0.5) * 0.4 ? { m: "picRed" } : { m: "picRed", a: 0.25 }; return v < 0.6 ? { m: "picSky", a: 0.1 } : { m: "picGrass" }; }
      return null; } });
    S.box(-1.6, 1.6, -4.4, -3.8, 2.6, 4.6, "soot", { part: "inside", a: 0.3 });
    if (!stopped) S.cylY(sin(ang) * 6, 3.6, 0.9, -3.6, -3, "brass", { part: "bob", d: 3 }); else S.cylY(0, 3.6, 0.9, -3.6, -3, "brass", { part: "bob", d: 3 });
    S.box(-6.4, 6.4, -5.2, 0.4, 0, 0.8, "walnut", { part: "foot", r: 0.3 }); S.box(-6.3, 6.3, -5.1, 0.3, 17.4, 18.4, "walnut", { part: "cap", r: 0.3 });
  });
  for (const k of ["picSky", "picRed", "picGrass"]) if (!FH.PAL3[k] && V.LibWallDecor && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= MIRRORS
  const glassTex = (x0, x1, z0, z1) => (x, y, z) => { const d = x + (z - (z0 + z1) / 2) * 0.5; return abs(d + (x1 - x0) * 0.18) < 0.6 || abs(d + (x1 - x0) * 0.05) < 0.3 ? "#ffffff" : z > z1 - (z1 - z0) * 0.25 ? 0.1 : null; };
  // the rectangular looking glass in a gilt frame with corner rosettes
  def("wd_mirror_rect", { label: "Looking glass (rectangular, gilt)", w: 16, d: 3, z: 34, h: 24, interact: { label: "Look in the mirror" }, tags: ["mirror", "looking glass", "gilt", "parlour", "hall"],
    regionMap: { gilt: "trim", mirror: "glass" }, palettes: { "walnut": { trim: "#84502e" }, "oak": { trim: "#b47c46" }, "painted white": { trim: "#efe0bc" } } }, (S) => {
    S.box(-8, 8, -2.8, -1, 0, 22, "gilt", { part: "frame", cut: [Box(-6.4, 6.4, -2, 0, 1.6, 20.4)], tex: (x, y, z, n) => { if (!front(n)) return null; const e = min(x + 8, 8 - x, z, 22 - z); const corner = (abs(x) > 6.2 && (z < 1.8 || z > 20.2)); return corner ? (hypot(abs(x) - 7.2, (z < 11 ? z : 22 - z) - 0.9) < 0.6 ? 0.35 : -0.15) : e < 0.5 ? 0.25 : e > 1.1 ? -0.25 : null; } });
    S.box(-6.4, 6.4, -1.8, -1.2, 1.6, 20.4, "mirror", { part: "glass", flat: true, a: 0.6, tex: glassTex(-6.4, 6.4, 1.6, 20.4) });
    hangWire(S, [-5.6, 5.6], 20, 24, -2);
  });
  // the hall mirror: an oak frame, a little shelf under the glass, four brass hooks for coats and hats
  def("wd_mirror_hall", { label: "Hall mirror with hooks", w: 26, d: 5, z: 30, h: 22, interact: { label: "Look in the mirror" }, tags: ["mirror", "hall mirror", "hooks", "hat hooks", "entry", "hall"],
    surface: { z: 7.8 }, regionMap: { oak: "wood", mirror: "glass", brass: "metal" }, palettes: { "walnut": { wood: "#84502e" }, "painted green": { wood: "#80b0a0" }, "nickel hooks": { metal: "#c8d0dc" } } }, (S) => {
    S.box(-13, 13, -3, -1.2, 4, 20, "oak", { part: "frame", grain: "x", cut: [Box(-8, 8, -2.4, 0, 9, 18.6)], tex: (x, y, z, n) => (front(n) && min(x + 13, 13 - x, z - 4, 20 - z) < 0.5 ? 0.22 : null) });
    S.box(-8, 8, -2.2, -1.6, 9, 18.6, "mirror", { part: "glass", flat: true, a: 0.6, tex: glassTex(-8, 8, 9, 18.6) });
    S.add(S.turned(Box(-12, 12, -3, 1.2, 20, 21.2), "y", [0, -3, 20], 0), "oak", { part: "crest", tex: (x) => (abs(x) < 3 ? 0.2 : null) });
    S.box(-12, 12, -3, 1.6, 7, 7.8, "oak", { part: "shelf", r: 0.2 });
    for (const x of [-10.5, -6, 6, 10.5]) { S.rod([x, -1.2, 5.6], [x, 1.8, 5], 0.4, "brass", { part: "hook" + x, d: 2 }); S.ell(x, 2, 5.6, 0.6, 0.6, 0.6, "brass", { part: "hook" + x, d: 3 }); }
  });
  // a small shaving mirror over its shelf: a shaving mug and a brush on the shelf, a razor strop hanging beside
  def("wd_mirror_shaving", { label: "Shaving mirror (with its shelf)", w: 12, d: 5, z: 32, h: 16, interact: { label: "Look in the mirror" }, tags: ["mirror", "shaving", "razor", "mug", "brush", "strop", "washroom"],
    surface: { z: 1.2 }, regionMap: { oak: "wood", mirror: "glass", china: "ceramic", leather: "fabric", badger: "contents" }, palettes: { "walnut": { wood: "#84502e" }, "blue mug": { ceramic: "#8aa6d0" } } }, (S) => {
    S.box(-6, 6, -5, 0, 0, 1.2, "oak", { part: "shelf", r: 0.2 }); for (const s of [-1, 1]) S.add(S.turned(Box(s * 4.4 - 0.4, s * 4.4 + 0.4, -5, -1, -3, 0), "x", [0, -5, 0], -0.5), "oak", { part: "bracket" + s });
    S.box(-4, 4, -5, -3.6, 4, 15, "oak", { part: "frame", r: 0.3, cut: [Box(-3, 3, -4.2, 0, 5, 14)], tex: (x, y, z, n) => (front(n) && min(x + 4, 4 - x, z - 4, 15 - z) < 0.4 ? 0.22 : null) });
    S.box(-3, 3, -4.4, -3.9, 5, 14, "mirror", { part: "glass", flat: true, a: 0.6, tex: glassTex(-3, 3, 5, 14) });
    K.vessel(S, -2.6, -2.4, 1.4, 1.2, 3.6, "china", { t: 0.35, part: "mug", gloss: 0.2 }); S.torus(-1, -2.4, 2.4, 0.7, 0.25, "y", "china", { part: "mug" });
    S.cyl(2.2, -2.4, 0.6, 1.2, 2.8, "walnut", { part: "brush" }); S.ell(2.2, -2.4, 3.6, 0.9, 0.9, 1.1, "badger", { part: "brush", d: 2 });
    S.box(5.2, 6.4, -4.8, -4.2, -6, 3, "leather", { part: "strop", tex: (x, y, z) => (floor(z) % 3 === 0 ? -0.15 : null) });
  });
  if (!FH.PAL3.badger) FH.PAL3.badger = P.badger = ["#f2ead8", "#cfc2aa", "#8e8070", "#5a4e44"];
  // the convex mirror (town, a fancy parlour): a round gilt frame studded with balls, an eagle on top, the glass bulging
  def("wd_mirror_convex", { label: "Convex mirror (gilt, an eagle)", w: 18, d: 4, z: 40, h: 24, interact: { label: "Look in the mirror" }, tags: ["mirror", "convex", "bull's eye", "eagle", "gilt", "town", "parlour"],
    regionMap: { gilt: "trim", mirror: "glass" }, palettes: { "ebonised and gilt": { trim: "#3a3036" }, "pale gold": { trim: "#f2d890" } } }, (S) => {
    const cz = 9;
    S.cylY(0, cz, 8, -3.4, -1.2, "gilt", { part: "frame", cut: [K.shapes.Fn([-6, -3, cz - 6, 6, 0, cz + 6], (x, y, z) => max(hypot(x, z - cz) - 5.6, -2.4 - y))], tex: (x, y, z, n) => (front(n) ? (hypot(x, z - cz) > 7.4 ? 0.22 : null) : null) });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; S.ell(sin(a) * 6.8, -1.1, cz + cos(a) * 6.8, 0.55, 0.45, 0.55, "gilt", { part: "ball" + i, d: 2 }); }
    S.ell(0, -2.6, cz, 5.6, 1.4, 5.6, "mirror", { part: "glass", tex: (x, y, z, n) => { if (n[1] < 0.2) return null; const r = hypot(x + 1.6, z - cz - 1.8); return r < 1.2 ? "#ffffff" : r < 2 ? 0.25 : hypot(x, z - cz) > 4.8 ? -0.25 : null; } });
    S.ell(0, -2.2, cz + 9.4, 1.2, 0.8, 1.2, "gilt", { part: "eagle" }); for (const s of [-1, 1]) S.add(S.turned(Box(s * 0.6, s * 4.4, -2.6, -1.8, cz + 8.6, cz + 9.8), "y", [s * 0.6, -2.2, cz + 9.2], -s * 0.35), "gilt", { part: "wing" + s, tex: (x, y, z) => (floor((abs(x) + z) * 1.6) % 2 ? 0.15 : -0.1) });
    S.ell(0, -2.2, cz + 11, 0.6, 0.6, 0.7, "gilt", { part: "eagle", d: 2 });
  });

  // ================================================================================================= RACKS AND BOXES
  // the spoon rack: a pine board with a scalloped crest and two slotted bars, six pewter spoons hung by their bowls' necks,
  // a little box at the foot for the knives
  def("wd_spoon_rack", { label: "Spoon rack (pewter spoons)", w: 14, d: 4, z: 34, h: 20, tags: ["spoon rack", "spoons", "pewter", "kitchen", "rack"], regionMap: { pine: "wood", pewter: "metal" },
    palettes: { "painted red": { wood: "#b05a46" }, "painted blue": { wood: "#7e98c4" }, "brass spoons": { metal: "#f2c14a" } } }, (S) => {
    S.box(-7, 7, -4, -3, 0, 17, "pine", { part: "board", grain: "z", tex: (x, y, z, n) => (front(n) && z > 15 && hypot(abs(x) - 3.5, z - 17) < 1.6 ? -0.3 : null) });
    S.add(S.turned(Box(-4, 4, -4, -3, 17, 20), "y", [0, -3.5, 17], 0), "pine", { part: "crest", tex: (x, y, z, n) => (front(n) && hypot(x, z - 18.5) < 0.6 ? -0.3 : null) });
    for (const z of [9, 14.5]) S.box(-6.5, 6.5, -3, -1.4, z, z + 1, "pine", { part: "bar" + z, tex: (x, y, z2, n) => (top(n) && abs(((x + 6.5) % 2.1) - 1) < 0.35 ? -0.4 : null) });
    S.box(-6, 6, -3, -0.6, 0, 3.6, "pine", { part: "box", cut: [Box(-5.4, 5.4, -2.4, -1.2, 1, 4)] });
    for (let i = 0; i < 6; i++) { const x = -5.2 + i * 2.1, zb = i < 3 ? 15.5 : 10; S.rod([x, -2.2, zb], [x, -2.2, zb - 5.6], 0.3, "pewter", { part: "sp" + i }); S.ell(x, -2, zb + 0.6, 0.7, 0.35, 1, "pewter", { part: "sp" + i, d: 2 }); }
  });
  // the pipe box: a tall narrow box open at the top, the long clay pipes standing in it, a drawer at its foot for tobacco and
  // tapers, a heart cut through the crest to hang it by
  def("wd_pipe_box", { label: "Pipe box (clay pipes)", w: 7, d: 4, z: 36, h: 20, tags: ["pipe box", "pipes", "clay pipes", "tobacco", "GrandPip", "hearth"], regionMap: { walnut: "wood", claypipe: "contents", brass: "metal" },
    palettes: { "pine": { wood: "#d4a670" }, "cherry": { wood: "#aa5a3e" } } }, (S) => {
    S.box(-3, 3, -4, -3.2, 0, 19, "walnut", { part: "back", grain: "z", tex: (x, y, z, n) => (front(n) && z > 16 && (hypot(x + 0.6, z - 17.6) < 0.7 || hypot(x - 0.6, z - 17.6) < 0.7 || (z < 17.6 && z > 16.4 - abs(x) * 0.3 && abs(x) < 1.2)) ? { c: "#2a2236" } : null) });
    S.box(-3, 3, -3.2, 0, 4, 12, "walnut", { part: "box", grain: "z", cut: [Box(-2.4, 2.4, -2.6, -0.6, 5, 13)] });
    S.box(-3, 3, -3.2, 0, 0, 4, "walnut", { part: "drawer", tex: (x, y, z, n) => (front(n) && min(x + 3, 3 - x, z, 4 - z) < 0.4 ? -0.25 : null) }); S.ell(0, 0.2, 2, 0.5, 0.4, 0.5, "brass", { part: "knob", d: 3 });
    for (const [x, a] of [[-1.3, -0.12], [0, 0.04], [1.3, 0.16]]) { S.add(S.turned(K.shapes.Rod([x, -1.6, 6], [x, -1.6, 20], 0.3), "y", [x, -1.6, 6], a), "claypipe", { part: "stem" + x }); S.ell(x + sin(a) * 14, -1.2, 20.2, 0.8, 0.7, 0.7, "claypipe", { part: "bowl" + x, d: 2 }); }
  });
  // the candle box: a round tin tube hung level on the wall, its end lid hinged; closed / open (the tallow candles inside)
  def("wd_candle_box", { label: "Candle box (tin)", w: 15, d: 5, z: 40, h: 6, states: ["closed", "open"], tags: ["candle box", "candles", "tin", "tallow", "kitchen"], regionMap: { galv: "metal", wax: "contents", iron: "metal2" },
    palettes: { "black japanned": { metal: "#3c3440" }, "brass": { metal: "#f2c14a" }, "bright tin": { metal: "#e4e8f0" } }, interact: { label: "Take a candle" } }, (S, st) => {
    const open = st === "open";
    S.cylX(-2.6, 2.8, 2.4, -7, 6.4, "galv", { part: "tube", tex: (x, y, z, n) => (abs(x - 4) < 0.3 || abs(x + 5) < 0.3 ? -0.25 : n[2] > 0.5 && abs(y + 2.6) < 0.5 ? 0.2 : null) });
    for (const x of [-4.5, 4.5]) S.box(x - 0.5, x + 0.5, -5, -3.8, 1, 5.4, "galv", { part: "hanger" + x });
    if (open) { S.add(S.turned(K.shapes.Cyl(7.2, -2.6, 2.4, 2.4, 2.4, 2.9), "y", [6.6, -2.6, 0.4], 1.3), "galv", { part: "lid" }); for (const [dy, dz, x1] of [[-0.8, 2.4, 9.4], [0.6, 3.6, 10.6], [0.4, 1.6, 8.6]]) S.cylX(-2.6 + dy, dz, 0.75, 2, x1, "wax", { part: "candle" + dz }); }
    else S.cylX(-2.6, 2.8, 2.55, 6.2, 7, "galv", { part: "lid", tex: (x, y, z, n) => (n[0] > 0.5 && hypot(y + 2.6, z - 2.8) < 0.6 ? { m: "iron" } : null) });
  });
  // the wall pocket: a pierced-tin / wooden pocket nailed up, letters and a seed packet sticking out
  def("wd_wall_pocket", { label: "Wall pocket (letters)", w: 10, d: 4, z: 34, h: 14, tags: ["wall pocket", "letters", "mail", "bills", "seed packet", "hall"], regionMap: { oak: "wood", paper: "paper", sealwax: "detail", seedPk: "detail2" },
    palettes: { "painted blue": { wood: "#7e98c4" }, "walnut": { wood: "#84502e" } } }, (S) => {
    S.box(-5, 5, -4, -3.2, 0, 13, "oak", { part: "back", grain: "z", tex: (x, y, z, n) => (front(n) && z > 11.6 && hypot(x, z - 12) < 0.6 ? { c: "#2a2236" } : null) });
    for (const [x, z, a, m] of [[-2.2, 9.6, -0.15, "paper"], [0.6, 10.6, 0.08, "paper"], [2.6, 9, 0.2, "seedPk"]]) S.add(S.turned(Box(x - 2, x + 2, -3, -2.6, 3, z), "y", [x, -2.8, 3], a), m, { part: "l" + x, flat: true, a: 0.6, tex: (px, py, pz, n) => (m === "paper" && front(n) && pz > z - 1.6 && abs(px - x) < 0.6 ? { m: "sealwax", d: 2 } : m === "seedPk" && front(n) && pz > z - 2.6 ? { m: "leaf", a: 0.1 } : null) });
    S.fn([-5, -4, 0, 5, -1, 7.2], (x, y, z) => max(abs(x) - 4.6 + z * 0.12, max(-3.2 - y, y + 1.2 + z * 0.15), max(-z, z - 7)), "oak", { part: "pocket", grain: "x", tex: (x, y, z, n) => (front(n) && (abs(z - 5.2) < 0.4 || hypot(x, z - 3) < 1.2 && hypot(x, z - 3) > 0.7) ? -0.25 : null) });
  });
  if (!FH.PAL3.seedPk) FH.PAL3.seedPk = P.seedPk = ["#ffe0a0", "#f2b850", "#c8882a", "#8a5a1a"];
  // the knife rack: a pine block with a slot, four kitchen knives and a sharpening steel standing in it handles up
  def("wd_knife_rack", { label: "Knife rack", w: 14, d: 4, z: 28, h: 16, tags: ["knife rack", "knives", "kitchen", "butcher", "steel"], regionMap: { pine: "wood", steelK: "metal", walnut: "wood2", brass: "metal2" },
    palettes: { "maple": { wood: "#f0d6a4" }, "painted red": { wood: "#b05a46" }, "bone handles": { wood2: "#f2ead2" } } }, (S) => {
    S.box(-7, 7, -4, -1.6, 7, 10.4, "pine", { part: "block", grain: "x", tex: (x, y, z, n) => (top(n) && abs(y + 2.6) < 0.35 && abs(x) < 6.2 ? -0.45 : null) });
    for (const [x, len, wd] of [[-5, 6.4, 1.2], [-2.4, 5.4, 1], [0.2, 4.6, 0.9], [2.6, 7.2, 1.5]]) { S.box(x - wd / 2, x + wd / 2, -2.8, -2.4, 7.6 - len, 10.2, "steelK", { part: "blade" + x, a: 0.5, tex: (px, py, pz) => (abs(px - x + wd * 0.3) < 0.2 ? 0.35 : null) }); S.box(x - 0.6, x + 0.6, -3, -2.2, 10.4, 14.6, "walnut", { part: "handle" + x, r: 0.3, tex: (px, py, pz) => (abs(pz - 12) < 0.3 || abs(pz - 13.6) < 0.3 ? { m: "brass", d: 2 } : null) }); }
    S.rod([5.4, -2.6, 0.6], [5.4, -2.6, 10.6], 0.4, "steelK", { part: "steel", tex: (x, y, z) => (floor(z * 2) % 2 ? 0.2 : -0.1) }); S.cyl(5.4, -2.6, 0.7, 10.6, 15.4, "walnut", { part: "steelH" });
  });

  // ================================================================================================= HANGING THINGS
  // the onion braid: the dried tops plaited into a rope, golden onions down it, hung from a nail
  def("wd_onion_braid", { label: "Onion braid", w: 8, d: 4, z: 18, h: 26, tags: ["onions", "braid", "plait", "kitchen", "pantry", "drying", "garlic"], regionMap: { onion: "contents", onionSkin: "contents2", straw: "detail", iron: "metal" },
    palettes: { "red onions": { contents: "#b4506a", contents2: "#8a3450" }, "garlic": { contents: "#f4ecdc", contents2: "#d8c8b0" } } }, (S) => {
    for (let i = 0; i < 12; i++) { const z = 23 - i * 1.6; S.ell(sin(i * 1.7) * 0.5, -2.2, z, 0.8, 0.6, 1.1, "straw", { part: "plait" + i, tex: (x, y, zz) => (floor((x + zz) * 2) % 2 ? 0.15 : -0.12) }); }
    for (let i = 0; i < 9; i++) { const z = 20 - i * 2.1, s = i % 2 ? 1 : -1, x = s * (1.6 + (i % 3) * 0.3); S.ell(x, -1.8 + (i % 3) * 0.4, z, 1.9, 1.7, 1.8, i % 3 === 1 ? "onion" : "onionSkin", { part: "o" + i, tex: (px, py, pz, n, c) => (abs(px - x) < 0.25 && n[1] > 0.2 ? -0.25 : K.gloss(c, n, 0.15)) }); S.rod([x, -1.8, z + 1.4], [x * 0.3, -2.2, z + 2.6], 0.25, "straw", { part: "o" + i }); }
    S.rod([0, -2.6, 24.4], [0, -3.4, 26], 0.3, "straw", { part: "loop" }); S.ell(0, -3.6, 26.2, 0.6, 0.6, 0.6, "iron", { part: "nail", d: 3 });
  });
  if (!FH.PAL3.straw) FH.PAL3.straw = P.straw;
  // a gourd dipper: a dried long-handled gourd cut open into a ladle, hung by a cord through its handle's tip
  def("wd_gourd_dipper", { label: "Gourd dipper (on a nail)", w: 6, d: 4, z: 30, h: 16, tags: ["gourd", "dipper", "ladle", "water", "well", "bucket"], regionMap: { gourd: "wood", iron: "metal", linen: "fabric" },
    palettes: { "dark gourd": { wood: "#a8803e" } } }, (S) => {
    K.vessel(S, 0, -2.2, 2.8, 0, 3.2, "gourd", { ry: 2.2, t: 0.5, part: "bowl", prof: (t) => 0.75 + 0.25 * sin(t * PI * 0.5) });
    S.add(S.turned(K.shapes.Rod([0, -2.2, 2.6], [0, -2.2, 13.4], 0.8), "y", [0, -2.2, 2.6], 0.06), "gourd", { part: "neck", r1: 0.5, tex: (x, y, z) => (floor(z * 1.4) % 5 === 0 ? -0.15 : null) });
    S.rod([0.7, -2.2, 13.4], [0, -3, 15.4], 0.25, "linen", { part: "cord" }); S.ell(0, -3.2, 15.6, 0.6, 0.6, 0.6, "iron", { part: "nail", d: 3 });
  });
  // a corn broom hung bristles-down by the leather loop through its handle, on a nail
  def("wd_broom_nail", { label: "Broom on a nail", w: 10, d: 4, z: 4, h: 40, tags: ["broom", "corn broom", "sweeping", "chore", "kitchen", "porch"], regionMap: { broom: "contents", oak: "wood", red: "detail", leather: "fabric", iron: "metal" },
    palettes: { "green stitching": { detail: "#5e8a5a" }, "dark handle": { wood: "#84502e" } } }, (S) => {
    S.rod([0, -2.4, 12], [0, -2.4, 37], 0.6, "oak", { part: "handle", tex: (x, y, z) => (floor(z * 0.5) % 7 === 0 ? -0.15 : null) });
    S.cyl(0, -2.4, 3.2, 0, 13, "broom", { ry: 1.2, part: "straw", prof: (t) => (t < 0.7 ? 1.25 - t * 0.3 : 1.04 - (t - 0.7) * 2.2), tex: (x, y, z) => (abs(z - 9) < 0.5 || abs(z - 11) < 0.4 ? { m: "red", d: 2 } : floor(x * 2.4) % 2 ? 0.12 : -0.1) });
    S.torus(0, -2.4, 38.2, 1.1, 0.25, "y", "leather", { part: "loop" }); S.ell(0, -3.4, 39.2, 0.6, 0.6, 0.6, "iron", { part: "nail", d: 3 });
  });
  // the washboard: a pine frame round a corrugated zinc board, a soap shelf at the top, hung on a nail
  def("wd_washboard_nail", { label: "Washboard on a nail", w: 13, d: 3, z: 14, h: 26, tags: ["washboard", "laundry", "washing", "zinc", "wash day", "chore"], regionMap: { pine: "wood", zinc: "metal", iron: "metal2" },
    palettes: { "glass board": { metal: "#cfe6f2" }, "dark frame": { wood: "#8a5a30" } } }, (S) => {
    for (const s of [-1, 1]) S.box(s * 6.5 - 1, s * 6.5 + 1, -2.6, -1, 0, 24, "pine", { part: "leg" + s, grain: "z" });
    S.box(-5.5, 5.5, -2.4, -1.2, 18, 23, "pine", { part: "top", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - 20.5) < 1 && abs(x) < 3.2 ? -0.28 : null) });
    S.box(-5.5, 5.5, -2.4, -1, 5, 6.2, "pine", { part: "rail", grain: "x" });
    S.box(-5.5, 5.5, -2.2, -1.6, 6.2, 18, "zinc", { part: "board", tex: (x, y, z) => (floor(z * 1.4) % 2 ? 0.2 : -0.22) });
    S.ell(0, -2.8, 24.6, 0.6, 0.6, 0.6, "iron", { part: "nail", d: 3 });
  });
  // a quilt hung on the wall from a dowel through its sleeve (four patterns as params.quilt); its lower corners curling a
  // little
  const QUILTS = ["patchwork", "ninepatch", "star", "logcabin"], QM = ["quiltRed", "quiltBlue", "quiltGold", "quiltGreen", "quiltCream"];
  const quiltAt = (q, u, v) => {   // (u, v px from the quilt's top-left) → a material
    if (q === "ninepatch") { const b = floor(u / 9) + floor(v / 9), c = floor((u % 9) / 3) + floor((v % 9) / 3); return b % 2 ? (c % 2 ? QM[0] : QM[4]) : (c % 2 ? QM[1] : QM[4]); }
    if (q === "star") { const cu = (u % 12) - 6, cv = (v % 12) - 6, r = abs(cu) + abs(cv); return r < 3 ? QM[2] : abs(cu) < 1.5 || abs(cv) < 1.5 ? (r < 6 ? QM[0] : QM[4]) : QM[1]; }
    if (q === "logcabin") { const cu = abs((u % 12) - 6), cv = abs((v % 12) - 6), ring = floor(max(cu, cv) / 1.5); return ring === 0 ? QM[0] : ((u % 12) - 6 + (v % 12) - 6 > 0 ? [QM[2], QM[3], QM[2], QM[3]] : [QM[1], QM[4], QM[1], QM[4]])[ring % 4]; }
    return QM[(floor(u / 4) * 7 + floor(v / 4) * 3) % 5];
  };
  def("wd_quilt_hung", { label: "Quilt hung on the wall (on a rod)", w: 40, d: 4, z: 20, h: 34, params: { quilt: { def: "patchwork", of: QUILTS } }, tags: ["quilt", "wall hanging", "patchwork", "nine-patch", "star", "log cabin", "heirloom"],
    regionMap: { quiltRed: "quilt", quiltBlue: "quilt2", quiltGold: "quilt3", quiltGreen: "quilt4", quiltCream: "linen", oak: "wood", walnut: "wood" },
    palettes: { "indigo and cream": { quilt: "#5470b0", quilt2: "#3a4e80", quilt3: "#d6c49e", quilt4: "#7a9ad8" }, "turkey red": { quilt: "#a84a4a", quilt2: "#d46a64", quilt3: "#f2e4c4", quilt4: "#743234" } } }, (S) => {
    const q = CUR.quilt || "patchwork";
    S.fn([-18, -3.2, 0, 18, -1, 30], (x, y, z) => { const curl = (z < 3 && abs(x) > 15) ? (3 - z) * 0.25 * (abs(x) - 15) / 3 : 0; return max(max(abs(x) - 17.6, -z), max(z - 29.4, max(-3 - y + curl * 0, y + 1.6 - curl))); }, "quiltCream", { part: "quilt", tex: (x, y, z, n) => {
      if (n[1] < 0.3) return null; const u = x + 17.6, v = 29.4 - z;
      if (u < 1.4 || u > 33.8 || v > 27.9) return { m: "quiltRed", a: -0.05 };   // the binding
      const m = quiltAt(q, u - 1.4, v); return { m, a: (floor(u * 2) + floor(v * 2)) % 7 === 0 ? -0.18 : 0 };
    } });
    S.cylX(-2.4, 30.4, 0.8, -19.5, 19.5, "oak", { part: "rod" }); for (const s of [-1, 1]) S.ell(s * 20.2, -2.4, 30.4, 1, 1, 1, "walnut", { part: "finial" + s, d: 2 });
    for (const s of [-1, 1]) { S.rod([s * 16, -3, 30.4], [s * 16, -3.4, 32.6], 0.25, "iron", { part: "bracket" + s }); }
  });
  // a county map pinned up: roads, the creek, the town's square, the farm marked with a star; its corners curling
  def("wd_map_county", { label: "County map (pinned up)", w: 20, d: 2, z: 36, h: 15, interact: { label: "Look at the map" }, tags: ["map", "county", "roads", "creek", "town", "paper", "document"],
    regionMap: { mapPaper: "paper", ink: "detail", picWater: "fixed", picGrass: "fixed", picRed: "fixed", madder: "detail2", brass: "metal" }, palettes: { "fresh paper": { paper: "#fff6d8" }, "brown ink": { detail: "#6a4026" } } }, (S) => {
    S.fn([-10, -1.6, 0, 10, -0.6, 14], (x, y, z) => { const c = (abs(x) > 8.6 && (z < 1.4 || z > 12.6)) ? 0.5 : 0; return max(max(abs(x) - 9.6, max(-z + 0.2, z - 13.8)), max(-1.4 - y, y + 0.9 - c)); }, "mapPaper", { part: "map", tex: (x, y, z, n) => {
      if (n[1] < 0.3) return null; const u = x + 9.6, v = 13.8 - z;
      if (abs(v - 6 - sin(u * 0.5) * 2) < 0.5) return { m: "picWater" };                                  // the creek
      if (abs(u - 6 - v * 0.3) < 0.3 || abs(v - 3.4) < 0.25) return { m: "ink", a: -0.1, d: 2 };            // the roads
      if (u > 13 && u < 16.6 && v > 2 && v < 5) return (floor(u) + floor(v)) % 2 ? { m: "madder", d: 2 } : { m: "ink", a: 0.2 };   // the town
      if (abs(u - 4.6) + abs(v - 9.4) < 1.1) return { m: "madder", d: 3 };                                    // the farm (a star)
      if (min(u, 19.2 - u, v, 13.6 - v) < 0.7) return { m: "ink", a: 0.25 };
      return floor(u * 1.3 + v * 0.7) % 9 === 0 ? -0.1 : null;
    } });
    for (const [x, z] of [[-9, 13], [9, 13], [-9, 1], [9, 1]]) S.ell(x, -0.6, z, 0.5, 0.4, 0.5, "brass", { part: "pin", d: 3 });
  });
  if (!FH.PAL3.ink && P.ink) FH.PAL3.ink = P.ink;
  // the horse-collar mirror: an old leather horse collar, its hames brass-capped, a round looking glass set in it
  def("wd_collar_mirror", { label: "Horse-collar mirror", w: 16, d: 4, z: 30, h: 24, interact: { label: "Look in the mirror" }, tags: ["mirror", "horse collar", "harness", "rustic", "barn"], regionMap: { collar: "fabric", brass: "metal", mirror: "glass", linen: "linen" },
    palettes: { "black leather": { fabric: "#3a3036" }, "saddle tan": { fabric: "#c08458" } } }, (S) => {
    const cz = 11;
    S.torus(0, -2.2, cz, 6.2, 1.9, "y", "collar", { R2: 8.6, part: "collar", tex: (x, y, z, n) => (front(n) && abs(hypot(x / 6.2, (z - cz) / 8.6) - 1) < 0.06 ? { m: "linen", a: -0.1 } : null) });
    for (const s of [-1, 1]) { S.add(S.turned(K.shapes.Rod([s * 6.2, -1, cz - 6], [s * 5, -1, cz + 9.8], 0.6), "y", [s * 6, -1, cz], 0), "brass", { part: "hame" + s, tex: (x, y, z, n, c) => K.gloss(c, n, 0.3) }); S.ell(s * 5, -1, cz + 10.4, 0.9, 0.9, 0.9, "brass", { part: "hame" + s, d: 2 }); }
    S.cylY(0, cz, 4.4, -2.6, -1.8, "mirror", { r2: 6.4, part: "glass", flat: true, a: 0.6, tex: glassTex(-4.4, 4.4, cz - 6.4, cz + 6.4) });
  });

  // a hat on its hook (GrandPip's felt hat / Mom's sunbonnet / Pip's straw hat), a turned peg on a little board
  def("wd_hat_hook", { label: "Hat on a hook", w: 10, d: 7, z: 38, h: 9, states: ["felt", "bonnet", "straw", "empty"], tags: ["hat", "hook", "peg", "bonnet", "straw hat", "GrandPip", "hall"],
    regionMap: { oak: "wood", felt: "fabric", bonnet: "fabric2", straw: "fabric3", madder: "detail" }, palettes: { "grey felt": { fabric: "#8a8898" }, "blue bonnet": { fabric2: "#a8bede" } } }, (S, st) => {
    S.box(-2.4, 2.4, -7, -6, 0, 6, "oak", { part: "board", r: 0.3 }); S.add(S.turned(K.shapes.Rod([0, -6, 3.6], [0, -2, 4.6], 0.5), "x", [0, -6, 3.6], 0), "oak", { part: "peg" }); S.ell(0, -1.8, 4.7, 0.8, 0.6, 0.8, "oak", { part: "peg", d: 2 });
    if (st === "felt") { S.cylY(0, 3.4, 4.6, -6, -4.6, "felt", { r2: 1.4, part: "brim" }); S.cylY(0, 5, 2.8, -5.6, -2.4, "felt", { r2: 2.4, part: "crown", tex: (x, y, z) => (abs(z - 3.6) < 0.4 ? { m: "madder", a: -0.3 } : null) }); }
    else if (st === "bonnet") { S.ell(0, -4.6, 3.6, 3.6, 2.2, 3.8, "bonnet", { part: "bonnet", tex: (x, y, z, n) => (n[1] > 0.4 && abs(z - 1.8) < 0.4 ? -0.25 : null) }); for (const s2 of [-1, 1]) S.box(s2 * 1.4 - 0.4, s2 * 1.4 + 0.4, -3.4, -2.8, -4, 1, "bonnet", { part: "tie" + s2 }); }
    else if (st === "straw") { S.cylY(0, 3.2, 5.6, -6.2, -5.2, "straw", { r2: 1.2, part: "brim", tex: (x, y, z) => (floor(hypot(x, z - 3.2) * 2) % 2 ? 0.12 : -0.1) }); S.cylY(0, 4.4, 2.6, -5.8, -3.4, "straw", { r2: 2, part: "crown", tex: (x, y, z) => (abs(z - 3.6) < 0.5 ? { m: "madder" } : null) }); }
  });
  // Mom's apron hung up by its ties on a peg: a calico bib apron with a pocket (and a clothespeg in it)
  def("wd_apron_hook", { label: "Apron hung on a peg", w: 12, d: 4, z: 18, h: 26, tags: ["apron", "calico", "Mom", "kitchen", "peg", "pinafore"], regionMap: { calico: "fabric", linen: "fabric2", oak: "wood" },
    palettes: { "red check": { fabric: "#c84a4a" }, "white pinafore": { fabric: "#f2ead8" }, "green calico": { fabric: "#86a066" } } }, (S) => {
    S.add(S.turned(K.shapes.Rod([0, -4, 24], [0, -1.4, 24.6], 0.5), "x", [0, -4, 24], 0), "oak", { part: "peg" });
    S.fn([-6, -3.4, 0, 6, -1.6, 24], (x, y, z) => { const w = z > 15 ? 2.8 + (z - 15) * 0.05 : 5.4 - z * 0.04, sway = sin(x * 0.7) * 0.25; return max(max(abs(x) - w, max(-z, z - 23.6)), max(-3.2 - y + sway, y + 1.9 + sway)); }, "calico", { part: "apron", tex: (x, y, z, n) => { if (n[1] < 0.3) return null; if (abs(z - 14.6) < 0.5 || (abs(x) > 3.8 && z < 14 && abs(abs(x) - 3.9) < 0.3)) return { m: "linen" }; if (z > 4 && z < 9 && abs(x) < 2.6) return abs(z - 8.6) < 0.4 ? { m: "linen" } : -0.1; return (floor(x * 1.5) + floor(z * 1.5)) % 3 === 0 ? { m: "linen", a: 0.1 } : null; } });
    for (const s2 of [-1, 1]) S.rod([s2 * 2.6, -2.2, 23.4], [s2 * 0.4, -1.6, 24.8], 0.3, "linen", { part: "tie" + s2 });
  });

  // ================================================================================================= SHELVES
  // a plain wall shelf of any length on two (or three) shaped brackets
  def("wd_shelf_wall", { label: "Wall shelf (any length)", w: 24, d: 6, z: 30, h: 8, surface: { z: 7.4 }, params: { w: { def: 24, min: 10, max: 60, step: 2 } }, tags: ["shelf", "wall shelf", "brackets", "pine"],
    regionMap: { pine: "wood", iron: "metal" }, palettes: { "oak": { wood: "#b47c46" }, "painted white": { wood: "#efe0bc" }, "walnut": { wood: "#84502e" } } }, (S) => {
    const w = CUR.w || 24, hw = w / 2;
    S.box(-hw, hw, -6, 0, 6.4, 7.4, "pine", { part: "board", grain: "x", r: 0.2 });
    const xs = w > 40 ? [-hw + 3, 0, hw - 3] : [-hw + 3, hw - 3];
    for (const x of xs) S.box(x - 0.75, x + 0.75, -6, -1.2, 0, 6.4, "pine", { part: "bracket" + x, cut: [K.shapes.Fn([x - 1, -3.6, -1, x + 1, 1, 2.4], (px, py, pz) => hypot(py + 1.2, pz) - 2.4)] });   // (a block bracket, its lower front scalloped)
  });
  // a corner shelf: three quarter-round tiers on a shaped back, for the corner where two walls meet (it stands turned 45°,
  // its back into the corner: the diagonal views are its own)
  def("wd_shelf_corner", { label: "Corner shelf (three tiers)", w: 14, d: 8, z: 30, h: 22, surface: { z: 1 }, tags: ["shelf", "corner shelf", "what-not", "tiers", "ornaments"], regionMap: { walnut: "wood" },
    palettes: { "pine": { wood: "#d4a670" }, "painted white": { wood: "#efe0bc" } } }, (S) => {
    // (three quarter-round tiers, shrinking upward, on two turned uprights at their front corners and a narrow scalloped back)
    for (const [z, r] of [[0, 7], [8, 5.8], [15.6, 4.6]]) S.fn([-r, -8, z, r, -8 + r, z + 0.9], (x, y, zz) => max(hypot(x, y + 8) - r, max(-y - 8, max(-zz + z, zz - z - 0.9))), "walnut", { part: "tier" + z, tex: (x, y, zz, n) => (n[2] > 0.5 && hypot(x, y + 8) > r - 0.7 ? 0.15 : null) });
    for (const s2 of [-1, 1]) S.cyl(s2 * 5.2, -7.4, 0.45, 0, 16.4, "walnut", { part: "upright" + s2, prof: (t) => 0.8 + 0.3 * abs(sin(t * PI * 4)) });
    S.fn([-2.4, -8, 0, 2.4, -7.2, 21], (x, y, z) => max(abs(x) - (1.4 + 0.9 * abs(sin(z * 0.5))), max(-8 - y, max(y + 7.3, max(-z, z - 21)))), "walnut", { part: "back", grain: "z" });
  });
  // a plate shelf: a narrow shelf with a groove and a rail, three plates standing on it (blue-and-white, a lustre, a painted one)
  def("wd_plate_shelf", { label: "Plate shelf (plates on show)", w: 30, d: 4, z: 40, h: 12, tags: ["plate shelf", "plates", "china", "display", "dining", "kitchen"], regionMap: { oak: "wood", china: "ceramic", cobalt: "detail", rose: "detail2", gilt: "metal" },
    palettes: { "pine": { wood: "#d4a670" }, "flow blue": { detail: "#34508e" } } }, (S) => {
    S.box(-15, 15, -4, 0, 0, 1, "oak", { part: "shelf", grain: "x", r: 0.2, tex: (x, y, z, n) => (top(n) && abs(y + 2.6) < 0.3 ? -0.4 : null) });
    S.box(-15, 15, -0.6, 0, 1, 2.6, "oak", { part: "rail", grain: "x" }); for (const s of [-1, 1]) S.add(S.turned(Box(s * 13 - 0.5, s * 13 + 0.5, -4, -1, -3, 0), "x", [0, -4, 0], -0.6), "oak", { part: "br" + s });
    [[-9.5, "cobalt"], [0, "rose"], [9.5, "gilt"]].forEach(([x, m], i) => S.add(S.turned(K.shapes.Cyl(x, -2.6, 4.2, 4.2, -0.3, 0.3), "x", [x, -2.6, 5], -1.35), "china", { part: "plate" + i, tex: (px, py, pz, n) => { if (n[1] < 0.2) return null; const r = hypot(px - x, pz - 5.2); return r > 3.4 ? { m, a: 0.05, d: 2 } : r < 1.6 ? (i === 1 ? { m: "rose", d: 2 } : { m, a: 0.2, d: 2 }) : null; } }));
  });

  // ================================================================================================= REGISTER
  // the params (choices) read while a piece builds; the wall extras (strip collision, wall attach, surfaces) as the W2c wall decor
  let CUR = {};
  for (const [name, x] of Object.entries(defs)) if (x.params) { const pc = FH.PIECES[name]; pc.params = x.params; if (x.params.w && x.params.w.min != null) pc.remake = () => pc.build; }   // (a size: the home library re-makes the footprint; the build reads CUR.w)
  function register(style) {
    if (!K.register(L, style)) return false;
    for (const name of K.LIBS[L] || []) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) continue;
      const m = e.meta, x = defs[name] || {}, pc = FH.PIECES[name], h = x.h || 10, z0 = pc.z || 0;
      if (x.params) { m.params = x.params; m.caps = Object.assign({}, m.caps, { params: true }); }
      if (pc.mount === "wall") {
        m.layer = "wall-mount";
        m.collide = [{ layer: "wall-mount", strip: { u0: -pc.w / 2, u1: pc.w / 2 }, z0, z1: z0 + h, box: "foot" }];
        m.attach = Object.assign({}, m.attach, { wall: { back: -pc.d, z0, z1: z0 + h } });
        if (x.surface) m.attach.surfaces = [{ z: z0 + x.surface.z, rect: "foot" }];
      }
      if (x.params) {
        const p0 = e.painter, defaults = Object.fromEntries(Object.entries(x.params).map(([k, r]) => [k, r.def]));
        I.register(style, name, (st, sty, rot, po) => { const was = CUR; CUR = Object.assign({}, defaults, po && po.params); try { return p0(st, sty, rot, po); } finally { CUR = was; } }, m);
      }
    }
    return true;
  }
  V.LibWallHang = { register, LIBS: () => K.LIBS[L] };
  if (root.document) { register("3d"); if (!register("2d")) { let n = 0; const t = setInterval(() => { if (register("2d") || ++n > 400) clearInterval(t); }, 50); } }
})(typeof window !== "undefined" ? window : globalThis);
