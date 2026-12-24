// Asset wave W2, batch C4: WALL DECOR (tools/map-editor/CATALOGUE.md B.7; "Wall art (with editable picture content)" in B.0;
// C.3 clocks): four picture frames (gilt, walnut, oval, rustic) whose picture is a choice from a gallery, four samplers,
// the schoolhouse clock and the cuckoo clock (running: the pendulum swings, 4 frames / stopped / broken; the cuckoo pops
// out), a calendar (a state per month), an oval mirror, a coat-hook rail and a hat rack (empty / hung), an empty gun rack
// with a powder horn, a knick-knack shelf, a horseshoe, dried herb bundles, a pot-and-pan rack, a spice rack, a crank wall
// telephone (decor), an almanac on its nail, a wreath (four seasons) and shed antlers on a plaque (a hat hook: cozy, never a
// trophy). Every piece is mount "wall": modelled with its back on the wall plane (model y = −d) facing out (+y; rot S = on
// the back wall, facing the room; the other 7 views serve the side walls and, later, angled walls), meta.z the height of
// its bottom above the floor, and it collides as a strip along its wall face (meta.collide: layer "wall-mount", u0…u1
// along the wall, z0…z1) with meta.attach.wall { back, z0, z1 } (PLAN §11.1). Small models on the home library's voxel
// engine through the wave kit (art3d/lib-kit3d.js): 8 rotations, free scale, recolour by region with presets, both styles
// (art2d/lib-walldecor2d.js).
// PICTURE CONTENT (CATALOGUE B.0 "Wall art"): every frame's picture is a choice from the gallery, as the beds take a quilt:
// meta.params.pic = { def, of: [the gallery's names] }, and get(…, { params: { pic: "winter" } }) paints that picture (the
// registry caches each choice). meta.picFace = the picture's face in model px ({ x0, x1, z0, z1, y }: x across, z up, y
// the face's plane) for the paint layer the editor lays over it ("painted inside the frame", W3). The pictures paint in the
// "pic*" ramps, region "fixed" (never recoloured by the frame's colour picker); the frame is the recolourable region.
// Scale (house-interior.md §2): pictures hang at ~40, a door is 55, Pip ~30; period (§14).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-walldecor3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "walldecor";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome, I = V.Interior;
  // the picture ramps (fixed: never recoloured) and the wall pieces' own
  const PIC = { picSky: ["#e6f2fa", "#b4d2ee", "#8ab0d8", "#6a8ec0"], picCloud: ["#ffffff", "#f6f2ea", "#ddd6c8", "#bcb2a2"], picGrass: ["#bcd88a", "#8eb862", "#6a9448", "#4a6e34"],
    picLeaf: ["#7aa860", "#4e7e44", "#365e34", "#244028"], picWater: ["#bcdcf0", "#7eaed6", "#5684b4", "#3a5e8c"], picDark: ["#6e5a52", "#4c3c38", "#342a28", "#221a1a"],
    picBrown: ["#c89060", "#9c6a40", "#74492a", "#4c2e1a"], picRed: ["#f08a74", "#cc4c40", "#963030", "#621e22"], picWhite: ["#ffffff", "#f4f0e8", "#d8d0c2", "#aea494"],
    picGold: ["#fff0a0", "#f2d060", "#c8a03a", "#8a6a24"], picSepia: ["#f2e4c6", "#cdb48a", "#927652", "#5a462e"], picSkin: ["#ffe2c8", "#f2c09c", "#d29478", "#9c6458"], picGrey: ["#d8d8e0", "#aaaab8", "#7e7e90", "#56566a"] };
  Object.assign(P, PIC, { barnwood: ["#c2b4a2", "#9a8a78", "#73665a", "#4e443c"], pinecone: ["#a8764e", "#7c5234", "#563620", "#382214"], lavender: ["#c8b4e8", "#9a82c8", "#725ea0", "#4e3e74"],
    holly: ["#7ac06a", "#3e8a42", "#2a6432", "#1a4224"], wheat: ["#fbe6a2", "#e6c66e", "#c09a46", "#8a6c2c"], antler: ["#f2e6d0", "#d8c6a6", "#ac9878", "#7a6a52"],
    straw: ["#fbe8a6", "#e8cc78", "#c4a454", "#8e7638"], bonnet: ["#f4dcd0", "#e0b4a4", "#b8887a", "#866054"], dial: ["#fffbf0", "#f6efdc", "#ddd2b6", "#ada084"] });
  if (!P.canary) P.canary = ["#fff6a0", "#f6d84a", "#d8aa2a", "#9a7418"];
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const FIXED = Object.fromEntries(Object.keys(PIC).map((k) => [k, "fixed"]));
  const defs = {};   // name → the wall extras (h, picture face, gallery)
  const def = (name, meta, build) => { defs[name] = meta; K.def(L, name, Object.assign({ cat: "Decor", set: "wall decor", mount: "wall", against: "wall", z: 40 }, meta, { tags: ["wall"].concat(meta.tags || []) }), build); };
  const front = (n) => n[1] > 0.55, top = (n) => n[2] > 0.55;
  const ink = (s, u, v) => FH.textInk && FH.textInk(s, u, v);
  // a scene that builds everything dz higher (pieces whose hung things reach below their rail: the model keeps z >= 0)
  function lift(S, dz) {
    const T = Object.create(S);
    const up = (sh) => ({ bb: [sh.bb[0], sh.bb[1], sh.bb[2] + dz, sh.bb[3], sh.bb[4], sh.bb[5] + dz], g: (x, y, z, k) => sh.g(x, y, z - dz, k) });
    const o2 = (o) => (o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, c) => o.tex(x, y, z - dz, n, c) }) : o);
    T.add = (sh, m, o) => S.add(up(sh), m, o2(o));
    T.box = (x0, x1, y0, y1, z0, z1, m, o = {}) => T.add(Box(x0, x1, y0, y1, z0, z1, o.r || 0), m, o);
    T.cyl = (cx, cy, r, z0, z1, m, o = {}) => T.add(K.shapes.Cyl(cx, cy, r, o.ry ?? r, z0, z1, o.prof), m, o);
    T.ell = (cx, cy, cz, rx, ry, rz, m, o = {}) => T.add(K.shapes.Ell(cx, cy, cz, rx, ry, rz), m, o);
    T.rod = (a, b, r, m, o = {}) => T.add(K.shapes.Rod(a, b, r, o.r1 ?? r), m, o);
    T.torus = (cx, cy, cz, R, r, axis, m, o = {}) => T.add(K.shapes.Torus(cx, cy, cz, R, o.R2 ?? R, r, axis), m, o);
    T.fn = (bb, g, m, o = {}) => T.add(K.shapes.Fn(bb, g), m, o);
    T.cylX = (y, z, r, x0, x1, m, o = {}) => S.cylX(y, z + dz, r, x0, x1, m, o2(o));
    T.cylY = (x, z, r, y0, y1, m, o = {}) => S.cylY(x, z + dz, r, y0, y1, m, o2(o));
    T.bill = (x, y, z, w, h, fn, o) => S.bill(x, y, z + dz, w, h, fn, o);
    return T;
  }
  // the clock hands and dial (u, v from the dial's middle, px; R its radius) → a texture result
  function dial(u, v, R, hh, mm, o = {}) {
    const r = hypot(u, v); if (r > R) return null;
    if (r > R - 0.8) return { m: o.bezel || "brass", a: u < 0 ? 0.2 : -0.1 };
    const a = atan2(u, v), hand = (ang, len, w) => { const x = sin(ang), y = cos(ang), t = u * x + v * y, s = abs(u * y - v * x); return t > -0.3 && t < len && s < w; };
    if (hh != null && (hand((hh % 12 + mm / 60) / 12 * TAU, R * 0.5, 0.45) || hand(mm / 60 * TAU, R * 0.78, 0.4))) return { c: "#2a2236", d: 3 };   // (hh null: a running clock, its hands drawn by the game from meta.clockFace)
    if (r < 0.6) return { c: "#2a2236", d: 3 };
    if (r > R - 2 && abs(((a / TAU) * 12 + 12.5) % 1 - 0.5) > 0.38) return { c: "#4a3e50", d: 2 };
    return { m: "dial", a: 0.15 };
  }
  // a crack across glass (broken clocks)
  const crack = (u, v) => abs(v - u * 0.8 - 1) < 0.35 || abs(v + u * 0.5 - 1.6) < 0.3 && u > 0;

  // ================================================================================================= THE PICTURE GALLERY
  // each picture: (u, v) across / down the picture, 0…1 → a material ({ m, a }) in the pic ramps
  const pm = (m, a = 0) => ({ m, a });
  const sky = (v, hz) => (v < hz * 0.45 ? pm("picSky", 0.25) : pm("picSky", 0.05 - (v / hz) * 0.1));
  const GALLERY = {
    // a river winding out of the hills toward us, a tree on the near bank
    river: (u, v) => {
      if (u < 0.26 && v > 0.2 && v < 0.62 && hypot((u - 0.15) / 0.13, (v - 0.36) / 0.17) < 1) return pm("picLeaf", (u + v) % 0.2 < 0.1 ? 0.15 : -0.05);
      if (abs(u - 0.15) < 0.025 && v > 0.5 && v < 0.75) return pm("picBrown");
      const hz = 0.45 + 0.05 * sin(u * 9);
      if (v < hz) return v > hz - 0.1 && u > 0.3 ? pm("picLeaf", 0.2) : sky(v, hz);
      const rc = 0.55 + 0.18 * sin(v * 9) * (v - 0.4), rw = 0.03 + (v - hz) * 0.32;
      if (abs(u - rc) < rw) return pm("picWater", abs(u - rc) < rw * 0.3 ? 0.25 : 0);
      return pm("picGrass", v > 0.8 ? -0.15 : 0.05);
    },
    // a still life: a white pitcher, red apples and a pear on a brown cloth, a dark ground
    still_life: (u, v) => {
      const jug = abs(u - 0.38) < 0.13 * (v > 0.35 ? 1 : 0.7) && v > 0.18 && v < 0.75, apples = [[0.62, 0.66, 0.08], [0.76, 0.7, 0.08], [0.69, 0.56, 0.07]];
      if (jug) return pm("picWhite", u < 0.33 ? 0.2 : -0.15);
      if (abs(u - 0.53) < 0.04 && v > 0.3 && v < 0.5 && u > 0.5) return pm("picWhite", -0.2);
      for (const [x, y, r] of apples) if (hypot(u - x, (v - y) * 0.9) < r) return pm("picRed", u < x ? 0.2 : -0.1);
      if (hypot((u - 0.2) / 0.06, (v - 0.68) / 0.09) < 1) return pm("picGold");
      if (v > 0.74) return pm("picBrown", sin(u * 30) > 0.7 ? -0.15 : 0.05);
      return pm("picDark", 0.1 - v * 0.2);
    },
    // a gentleman in a dark coat and a beard, sepia (a cabinet portrait)
    portrait_gent: (u, v) => {
      const head = hypot((u - 0.5) / 0.15, (v - 0.36) / 0.2) < 1, beard = head && v > 0.4, body = hypot((u - 0.5) / 0.36, (v - 1) / 0.42) < 1;
      if (head && v < 0.23) return pm("picSepia", -0.3);
      if (beard) return pm("picSepia", -0.25);
      if (head) return pm("picSepia", u < 0.45 ? 0.35 : 0.15);
      if (body) return abs(u - 0.5) < 0.05 && v < 0.78 ? pm("picSepia", 0.4) : pm("picDark", 0.05);
      return pm("picSepia", 0.25 - v * 0.2);
    },
    // a lady with her hair in a bun, a high lace collar, sepia
    portrait_lady: (u, v) => {
      const head = hypot((u - 0.5) / 0.14, (v - 0.38) / 0.19) < 1, bun = hypot((u - 0.5) / 0.1, (v - 0.15) / 0.07) < 1, body = hypot((u - 0.5) / 0.34, (v - 1) / 0.4) < 1;
      if (bun || (head && v < 0.27)) return pm("picSepia", -0.3);
      if (head) return pm("picSepia", u < 0.45 ? 0.38 : 0.2);
      if (body) return v < 0.66 && abs(u - 0.5) < 0.09 ? pm("picWhite", -0.1) : pm("picSepia", -0.15);
      return pm("picSepia", 0.25 - v * 0.2);
    },
    // two Holsteins in a green pasture, a rail fence
    cows: (u, v) => {
      const hz = 0.42; if (v < hz) return sky(v, hz);
      for (const [x, y, s] of [[0.32, 0.64, 1], [0.7, 0.72, 1.15]]) {
        const bx = (u - x) / (0.13 * s), by = (v - y) / (0.07 * s);
        if (abs(bx) < 1 && abs(by) < 1) return pm(K.hash(floor(u * 18), floor(v * 18)) > 0.55 ? "picDark" : "picWhite");
        if (bx > 0.9 && bx < 1.6 && by > -1.2 && by < 0.3) return pm("picWhite", -0.1);
        if ((abs(bx + 0.75) < 0.12 || abs(bx - 0.75) < 0.12) && by > 0.9 && by < 2.2) return pm("picDark");
      }
      if (abs(v - 0.52) < 0.012 || (abs(((u * 6) % 1) - 0.5) < 0.04 && v > 0.47 && v < 0.56)) return pm("picBrown");
      return pm("picGrass", v > 0.85 ? -0.12 : 0.05);
    },
    // a bay horse in a field under a big sky
    horse: (u, v) => {
      const hz = 0.5; if (v < hz) return sky(v, hz);
      const bx = (u - 0.45) / 0.18, by = (v - 0.62) / 0.08;
      if (abs(bx) < 1 && abs(by) < 1) return pm("picBrown", by < 0 ? 0.15 : 0);
      if (bx > 0.8 && bx < 1.5 && (v - 0.62) > -0.18 + (bx - 0.8) * 0.04 && v < 0.6) return pm("picBrown", 0.1);
      if (bx > 1.2 && bx < 1.9 && v > 0.42 && v < 0.5) return pm("picBrown", -0.05);
      if (bx < -0.9 && bx > -1.3 && by > -0.6 && by < 1.4) return pm("picDark");
      for (const lx of [-0.75, -0.45, 0.55, 0.8]) if (abs(bx - lx) < 0.08 && by > 0.9 && by < 2.6) return pm("picBrown", -0.2);
      return pm("picGrass", 0.05 - (v - hz) * 0.3);
    },
    // a winter farm: snow, dark pines, a little red barn with smoke from the house chimney
    winter: (u, v) => {
      const hz = 0.55;
      if (u > 0.55 && u < 0.78 && v > 0.42 && v < 0.6) return v < 0.47 - abs(u - 0.665) * 0.4 + 0.05 ? (v > 0.42 + abs(u - 0.665) * 0.5 ? pm("picWhite") : null) || pm("picGrey", 0.3) : pm("picRed");
      if (abs(u - 0.6) < 0.015 && v > 0.25 && v < 0.42) return pm("picGrey", 0.25 + v * 0.3);
      for (const [x, s] of [[0.12, 1], [0.24, 0.8], [0.88, 0.9]]) if (v < hz + 0.05 && v > hz - 0.32 * s && abs(u - x) < (v - (hz - 0.32 * s)) * 0.3) return pm("picLeaf", -0.15);
      if (v < hz) return pm("picGrey", 0.35 - v * 0.3);
      return pm("picWhite", v > 0.8 ? -0.1 : 0.1);
    },
    // a lighthouse on its rocks, the sea and a sailing ship
    seascape: (u, v) => {
      const hz = 0.55;
      if (u > 0.68 && u < 0.78 && v > 0.18 && v < 0.62) return v < 0.26 ? pm("picDark") : abs(v - 0.4) < 0.04 ? pm("picRed") : pm("picWhite", u < 0.72 ? 0.2 : -0.1);
      if (u > 0.6 && v > 0.58 && v > 0.58 + (0.95 - u) * 0.0 && hypot((u - 0.78) / 0.24, (v - 0.72) / 0.14) < 1) return pm("picGrey", -0.1);
      if (abs(u - 0.3) < 0.08 * (v - 0.3) / 0.15 && v > 0.32 && v < 0.47) return pm("picWhite");
      if (abs(u - 0.3) < 0.12 && v > 0.47 && v < 0.52) return pm("picBrown");
      if (v < hz) return sky(v, hz);
      return pm("picWater", sin(u * 30 + v * 50) > 0.7 ? 0.25 : 0.02 - (v - hz) * 0.2);
    },
  };
  const GALLERY_NAMES = Object.keys(GALLERY);
  let CUR_PIC = null;   // (the painter wrapper sets it for the one paint)

  // ================================================================================================= PICTURE FRAMES
  // a frame family: kind gilt | walnut | oval | rustic; the picture face at y −2.6; a wire on a nail above
  function frame(name, label, W, H, kind, defPic, tags, palettes) {
    const hw = W / 2, t = kind === "rustic" ? 2.2 : kind === "gilt" ? 2.4 : 2, d = 4, oval = kind === "oval";
    const m = kind === "gilt" ? "gilt" : kind === "rustic" ? "barnwood" : "walnut";
    const face = { x0: -hw + t, x1: hw - t, z0: t, z1: H - t, y: -2.4 };
    def(name, { label, w: W % 2 ? W + 1 : W, d, z: 38, h: H + 4, tags: ["picture", "painting", "frame"].concat(tags), interact: { label: "Look at the picture" }, regionMap: Object.assign({ gilt: "trim", walnut: "trim", barnwood: "trim", iron: "metal", brass: "metal2", linen: "linen" }, FIXED), palettes, picture: { face, gallery: GALLERY_NAMES, def: defPic } }, (S) => {
      const pic = GALLERY[CUR_PIC] || GALLERY[defPic];
      const img = (x, z) => { const u = (x - face.x0) / (face.x1 - face.x0), v = (face.z1 - z) / (face.z1 - face.z0); return pic(u, v) || pm("picDark"); };
      if (oval) {
        const cz = H / 2, rx = hw, rz = H / 2;
        S.cylY(0, cz, rx, -3.4, -1.2, m, { r2: rz, part: "frame", cut: [K.shapes.Fn([-hw, -3, 0, hw, 0, H], (x, y, z) => max(hypot(x / (rx - t), (z - cz) / (rz - t)) - 1, -2.6 - y))], tex: (x, y, z, n) => { if (!front(n)) return null; const e = hypot(x / rx, (z - cz) / rz); return e > 0.95 ? 0.22 : e < (rx - t) / rx + 0.06 ? -0.25 : floor(atan2(z - cz, x) * 5) % 3 === 0 ? 0.12 : null; } });
        S.cylY(0, cz, rx - t + 0.2, -3.4, -2.4, "linen", { r2: rz - t + 0.2, part: "pic", flat: true, a: 0.55, tex: (x, y, z) => { const e = hypot(x / (rx - t), (z - cz) / (rz - t)); return e > 0.86 ? { m: "linen", a: 0.1 } : (() => { const u = 0.5 + x / ((rx - t) * 1.72), v = 0.5 - (z - cz) / ((rz - t) * 1.72); return pic(u, v) || pm("picDark"); })(); } });
      } else {
        S.box(-hw, hw, -3.4, -1.2, 0, H, m, { part: "frame", grain: kind === "rustic" ? "x" : undefined, cut: [Box(-hw + t, hw - t, -2.6, 0, t, H - t)], tex: (x, y, z, n) => {
          if (!front(n)) return null;
          const e = min(x + hw, hw - x, z, H - z);
          if (kind === "gilt") { if ((e < 1.4) && ((x + hw < 2.6 && z < 2.6) || (hw - x < 2.6 && z < 2.6) || (x + hw < 2.6 && H - z < 2.6) || (hw - x < 2.6 && H - z < 2.6))) return 0.3; return e < 0.7 ? 0.25 : e > t - 0.7 ? -0.3 : (floor(x * 1.2) + floor(z * 1.2)) % 3 === 0 ? -0.15 : null; }
          if (kind === "rustic") return (e < 1 && ((x + hw < 1.2 || hw - x < 1.2) && (z < 1.2 || H - z < 1.2))) ? { m: "iron", d: 3 } : K.hash(floor(x * 1.5), floor(z * 1.5)) > 0.85 ? -0.3 : null;
          return e < 0.6 ? 0.22 : e > t - 0.6 ? { m: "gilt", a: -0.05 } : null; } });
        S.box(face.x0, face.x1, -3.4, -2.4, face.z0, face.z1, "linen", { part: "pic", flat: true, a: 0.55, tex: (x, y, z) => img(x, z) });
      }
      S.box(-hw + 0.6, hw - 0.6, -4, -3.4, 0.6, H - 0.6, "walnut", { part: "back" });
      S.rod([-hw + 2.4, -3.8, H - 1.6], [0, -3.9, H + 3], 0.3, "iron", { part: "wire" }); S.rod([hw - 2.4, -3.8, H - 1.6], [0, -3.9, H + 3], 0.3, "iron", { part: "wire" });
      S.ell(0, -3.9, H + 3.3, 0.7, 0.7, 0.7, "brass", { part: "nail", d: 3 });
    });
  }
  frame("wd_frame_gilt", "Picture frame (gilt): a river landscape", 26, 18, "gilt", "river", ["gilt", "landscape", "river", "parlour"], { "walnut": { trim: "#84502e" }, "black and gold": { trim: "#3a3036" } });
  frame("wd_frame_walnut", "Picture frame (walnut): still life", 16, 20, "walnut", "still_life", ["walnut", "still life", "fruit"], { "oak": { trim: "#b47c46" }, "ebonised": { trim: "#3a3036" } });
  frame("wd_frame_oval", "Picture frame (oval): portrait", 14, 18, "oval", "portrait_lady", ["oval", "portrait", "tintype", "cabinet card"], { "gilt": { trim: "#ffd86a" }, "rosewood": { trim: "#7a3a2e" } });
  frame("wd_frame_rustic", "Picture frame (rustic barnwood): cows", 22, 16, "rustic", "cows", ["rustic", "barnwood", "cows", "farm"], { "weathered grey": { trim: "#a29ea8" }, "red barn": { trim: "#b05a46" } });

  // ================================================================================================= SAMPLERS
  // cross-stitch on linen in a slim oak frame: lines of text in the 3 × 5 font, a border, and a motif
  function sampler(name, label, W, H, lines, motif, tags, border) {
    const hw = W / 2, t = 1.6;
    def(name, { label, w: W, d: 3, z: 36, h: H + 3, tags: ["sampler", "cross-stitch", "embroidery", "motto"].concat(tags), interact: { label: "Read the sampler" },
      regionMap: { oak: "wood", linen: "fabric", madder: "detail", indigo: "detail2", moss: "detail3", mustard: "detail4", brown: "detail5", iron: "metal" },
      palettes: { "blue work": { detail: "#4a6aa8", detail2: "#a84c3c" }, "walnut frame": { wood: "#84502e" }, "unbleached": { fabric: "#dcc888" } } }, (S) => {
      S.box(-hw, hw, -2.6, -1, 0, H, "oak", { part: "frame", cut: [Box(-hw + t, hw - t, -2, 0, t, H - t)], tex: (x, y, z, n) => (front(n) && min(x + hw, hw - x, z, H - z) < 0.6 ? 0.2 : null) });
      const iw = W - 2 * t, ih = H - 2 * t;
      S.box(-hw + t, hw - t, -2.6, -2, t, H - t, "linen", { part: "cloth", flat: true, a: 0.55, tex: (x, y, z) => {
        const px = x + hw - t, py = H - t - z;
        const b = border ? border(px, py, iw, ih) : (px < 1.2 || py < 1.2 || px > iw - 1.2 || py > ih - 1.2) && (floor(px) + floor(py)) % 2 ? { m: "madder", d: 2 } : null;
        if (b) return b;
        for (let i = 0; i < lines.length; i++) { const s = lines[i], tw = s.length * 4 - 1, x0 = floor((iw - tw) / 2), y0 = 3 + i * 6; if (ink(s, px - x0, py - y0)) return { m: ["madder", "indigo", "moss"][i % 3], d: 3 }; }
        const r = motif ? motif(px, py, iw, ih) : null; if (r) return r;
        return (floor(px) + floor(py)) % 2 ? { m: "linen", a: 0.05 } : { m: "linen", a: 0.18 };
      } });
      S.box(-hw + 0.5, hw - 0.5, -3, -2.6, 0.5, H - 0.5, "oak", { part: "back" });
      S.ell(0, -2.6, H + 1.4, 0.6, 0.6, 0.6, "iron", { part: "nail", d: 3 });
      S.rod([-hw + 2, -2.4, H - 0.6], [0, -2.6, H + 1.4], 0.25, "iron", { part: "cord" }); S.rod([hw - 2, -2.4, H - 0.6], [0, -2.6, H + 1.4], 0.25, "iron", { part: "cord" });
    });
  }
  const heart = (px, py, cx, cy) => { const u = px - cx, v = py - cy; return (v >= -1 && v < 0 && (abs(u + 1) < 1 || abs(u - 1) < 1)) || (v >= 0 && v < 2.2 && abs(u) < 2 - v); };
  const house = (px, py, iw, ih) => {
    const dx = px - iw / 2, dy = py - (ih - 8);
    if (dy > -4 && dy < 0 && abs(dx) < (dy + 4) * 1.2) return { m: "madder", d: 2 };
    if (dy >= 0 && dy < 4.6 && abs(dx) < 4) return abs(dx) < 0.8 && dy > 1.8 ? { m: "brown", d: 2 } : abs(dx - 2.4) < 0.7 && dy > 0.8 && dy < 2.2 ? { m: "indigo", d: 2 } : { m: "mustard", d: 2 };
    if (dy >= 4.6 && dy < 5.6 && abs(dx) < 9) return { m: "moss", d: 2 };
    return null;
  };
  sampler("wd_sampler_godbless", "Sampler: God Bless Our Home", 26, 36, ["GOD", "BLESS", "OUR", "HOME"], (px, py, iw, ih) => (py > ih - 6 && (heart(px, py, iw / 2 - 6, ih - 4) || heart(px, py, iw / 2, ih - 4) || heart(px, py, iw / 2 + 6, ih - 4)) ? { m: "madder", d: 2 } : null), ["God Bless Our Home", "blessing", "hearts"]);
  sampler("wd_sampler_blessthis", "Sampler: Bless This House", 28, 30, ["BLESS", "THIS", "HOUSE"], (px, py, iw, ih) => (py > ih - 6 && (heart(px, py, iw / 2 - 5, ih - 4) || heart(px, py, iw / 2, ih - 4) || heart(px, py, iw / 2 + 5, ih - 4)) ? { m: "madder", d: 2 } : null), ["Bless This House", "blessing", "hearts"]);
  sampler("wd_sampler_tree", "Sampler: tree of life", 22, 30, ["1889"], (px, py, iw, ih) => {
    const cx = iw / 2, dx = px - cx, base = ih - 3;
    if (abs(dx) < 0.8 && py > 12 && py < base) return { m: "brown", d: 2 };
    if (hypot(dx / 7, (py - 15) / 5) < 1) { const k = K.hash(floor(px / 2), floor(py / 2)); return k > 0.82 ? { m: "madder", d: 3 } : k > 0.7 ? { m: "mustard", d: 3 } : { m: "moss", d: 2 }; }
    if (py > base - 1.2 && py < base && abs(dx) < 8) return { m: "moss", d: 2 };
    if (ink("J M", px - cx + 5, py - (base - 7))) return { m: "indigo", d: 3 };
    return null;
  }, ["tree of life", "initials"]);
  sampler("wd_sampler_homesweet", "Sampler: Home Sweet Home (hearts)", 26, 30, ["HOME", "SWEET", "HOME"], house, ["Home Sweet Home", "hearts", "Grandma"],
    (px, py, iw, ih) => { if (px > 1.6 && py > 1.6 && px < iw - 1.6 && py < ih - 1.6) return null; const k = floor((px + py) / 4); return (px < 1.6 || px > iw - 1.6 ? floor(py) % 4 < 2 : floor(px) % 4 < 2) ? { m: k % 2 ? "madder" : "moss", d: 2 } : null; });

  // ================================================================================================= CLOCKS
  // the swing: running frames 0–3 (the pendulum's angle), stopped, broken
  const RUN = ["running", "running1", "running2", "running3"], SWING = [0, 0.2, 0, -0.2];
  const clockAnim = (extra) => ({ running: { frames: RUN, fps: 2 } });
  // the schoolhouse clock: an oak octagon round a big dial (brass bezel), the drop case below with its glass door: the
  // pendulum swings behind it (4 frames); stopped (hanging still, the hands at 3:40); broken (the glass cracked, the
  // pendulum off its hook, the hands fallen to half past six)
  def("wd_clock_schoolhouse", { label: "Schoolhouse clock", w: 18, d: 5, z: 34, h: 30, states: RUN.concat(["stopped", "broken"]), anim: clockAnim(), interact: { label: "What time is it?" }, clockFace: FH.clockViews({ x: 0, y: -1.4, z: 22.5, r: 6.6, hour: 3.3, min: 5.1, rots: ["S"] }, 18, 5),
    tags: ["clock", "schoolhouse clock", "regulator", "pendulum", "time"], regionMap: { oak: "wood", brass: "metal", dial: "detail", glass: "glass", soot: "fixed" },
    palettes: { "walnut": { wood: "#84502e" }, "cherry": { wood: "#aa5a3e" }, "nickel bezel": { metal: "#c8d0dc" } } }, (S, st, C) => {
    const broken = st === "broken", stopped = st === "stopped" || broken, ang = stopped ? (broken ? 0.5 : 0) : SWING[C.frame & 3], cz = 22.5;
    const [hh, mm] = broken ? [6, 30] : stopped ? [3, 40] : [null, 0];
    // the octagon head: a slab with the corners cut (an 8-sided prism along y)
    S.fn([-9, -5, 14, 9, -1, 31], (x, y, z) => { const u = abs(x), v = abs(z - cz); return max(max(u - 8.6, v - 8.6), max((u + v) * 0.7071 - 10.4, max(-5 - y, y + 1.4))); }, "oak", { part: "head", grain: "x", tex: (x, y, z, n) => {
      if (!front(n)) return null; const u = x, v = z - cz, r = hypot(u, v);
      if (r < 6.6) { if (broken && crack(u, v)) return { c: "#ffffff", d: 3 }; return dial(u, v, 6.6, hh, mm); }
      return r < 7.2 ? -0.25 : null; } });
    // the drop case: a narrower box with a glass door, the pendulum behind it
    const win = Box(-3.4, 3.4, -3, 2, 3, 12);
    S.box(-5, 5, -5, -1.6, 0, 14.4, "oak", { part: "drop", grain: "z", cut: [win], tex: (x, y, z, n) => (front(n) && z < 1.2 ? 0.2 : null) });
    S.box(-3.4, 3.4, -4.4, -3.8, 3, 12, "soot", { part: "inside", a: 0.35 });
    S.box(-5.4, 5.4, -5.2, -1.4, 0, 0.8, "oak", { part: "drop", r: 0.3 });
    const px = sin(ang) * 8, pz = 13.6 - cos(ang) * 8;
    if (broken) { S.rod([-1, -3.4, 3.4], [2.4, -3.4, 4.4], 0.3, "brass", { part: "pend", d: 2 }); S.cylY(-1.6, 3.6, 1.6, -3.6, -2.8, "brass", { part: "pend", d: 2 }); }
    else { S.rod([0, -3.4, 13.6], [px * 0.9, -3.4, pz + 1], 0.3, "brass", { part: "pend", d: 2 }); S.cylY(px, pz, 1.7, -3.6, -2.8, "brass", { part: "pend", d: 2, tex: (x, y, z, n, c) => K.gloss(c, n, 0.3) }); }
    S.box(-3.6, 3.6, -1.7, -1.3, 2.8, 12.2, "glass", { part: "door", a: 0.12, tex: (x, y, z) => (broken && crack(x * 0.8, z - 7) ? { c: "#ffffff", d: 3 } : abs(x + z * 0.4 - 2) < 0.5 ? 0.45 : null) });
    if (!stopped || st === "stopped") S.ell(2.6, -1.3, 1.6, 0.4, 0.3, 0.4, "brass", { part: "key", d: 3 });
  });

  // the cuckoo clock: a carved Black Forest chalet (a steep roof with carved leaves and a bird on the ridge), a dial, the
  // little door above it; running (the leaf pendulum swings, 4 frames) / cuckoo (the door open, the bird out) / stopped
  // (the weights run down to the bottom) / broken (the bird hanging out on its spring, the pendulum gone)
  def("wd_clock_cuckoo", { label: "Cuckoo clock", w: 16, d: 6, z: 30, h: 34, states: RUN.concat(["cuckoo", "stopped", "broken"]), anim: clockAnim(), interact: { label: "Wind the cuckoo clock" }, clockFace: FH.clockViews({ x: 0, y: -1.4, z: 21, r: 3.6, hour: 1.8, min: 2.8, rots: ["S"] }, 16, 6),
    tags: ["clock", "cuckoo clock", "Black Forest", "pendulum", "pinecones", "time"], regionMap: { walnut: "wood", oak: "wood2", leaf: "detail", dial: "detail2", pinecone: "metal", iron: "metal2", canary: "contents", brass: "metal3" },
    palettes: { "light lime": { wood: "#d8a066", wood2: "#ecc894" }, "painted": { wood: "#7e98c4", detail: "#c84a4a" } } }, (S, st, C) => {
    const cuckoo = st === "cuckoo", broken = st === "broken", stopped = st === "stopped" || broken, ang = stopped || cuckoo ? 0 : SWING[C.frame & 3];
    const [hh, mm] = broken ? [6, 30] : stopped ? [8, 55] : [null, 0];
    const base = 14, cz = base + 7;
    // the house body
    S.box(-5.6, 5.6, -5, -1.4, base, base + 13, "walnut", { part: "house", grain: "z", tex: (x, y, z, n) => {
      if (!front(n)) return null; const u = x, v = z - cz, r = hypot(u, v);
      if (r < 3.6) return dial(u, v, 3.6, hh, mm, { bezel: "oak" });
      if (z > base + 10.4 && z < base + 12.6 && abs(x) < 1.3) return cuckoo || broken ? { c: "#2a2236", d: 2 } : { m: "oak", a: 0.1 };
      return K.hash(floor(x * 1.4), floor(z * 1.4)) > 0.86 ? -0.25 : null; } });
    // the roof: two steep planes with carved leaves and a little bird on the ridge
    for (const s of [-1, 1]) S.add(S.turned(Box(s < 0 ? -8 : 0, s < 0 ? 0 : 8, -5.6, -0.8, base + 12.6, base + 13.6), "y", [0, -3, base + 17.4], s * 0.62), "oak", { part: "roof" + s, tex: (x, y, z, n) => (n[2] > 0.3 ? (floor(abs(x) * 1.6) % 2 ? -0.18 : null) : null) });
    for (const [x, z] of [[-6, base + 11.6], [6, base + 11.6], [-4, base + 14.4], [4, base + 14.4], [0, base + 3]]) S.ell(x, -1.2, z, 1.6, 0.7, 1.1, "leaf", { part: "carving", tex: (px, py, pz) => (floor((px + pz) * 1.4) % 2 ? -0.2 : 0.1) });
    S.ell(0, -2.6, base + 18.6, 1, 0.7, 0.7, "walnut", { part: "ridgebird", d: 2 }); S.ell(0.9, -2.6, base + 19.3, 0.5, 0.5, 0.5, "walnut", { part: "ridgebird", d: 2 });
    // the cuckoo
    if (cuckoo || broken) {
      const out = cuckoo ? 2.6 : 1.4, bz = cuckoo ? base + 11.5 : base + 9.6;
      S.rod([0, -1.4, base + 11.5], [0, -1.4 + out, bz], 0.2, "iron", { part: "spring", d: 2 });
      S.ell(0, -1 + out, bz, 0.9, 1.1, 0.8, "canary", { part: "bird", d: 3, a: 0.2, tex: (x, y, z, n) => (z > bz + 0.2 && abs(abs(x) - 0.4) < 0.25 && n[1] > 0.3 ? { c: "#2a2236" } : null) });
      S.rod([0, out, bz + 0.1], [0, out + 0.9, bz + 0.2], 0.25, "mustard", { part: "beak", d: 3 });
      S.add(S.turned(Box(-1.3, 0, -1.4, -1.1, base + 10.4, base + 12.6), "z", [-1.3, -1.4, 0], -1.2), "oak", { part: "door" });
    }
    // the pendulum (a carved leaf on a rod) and the pinecone weights on their chains
    if (!broken) { const pz = base - 9, px = sin(ang) * 9; S.rod([0, -2.6, base], [px, -2.6, pz + 1.2], 0.22, "oak", { part: "pend" }); S.ell(px, -2.4, pz, 1.4, 0.4, 1.8, "leaf", { part: "pend", d: 2 }); }
    const low = stopped ? -11 : -5;
    for (const [x, z] of [[-2.6, base + low], [2.6, base - 8]]) {
      S.rod([x, -3, base], [x, -3, z + 3], 0.22, "iron", { part: "chain" + x, tex: (px, py, pz) => (floor(pz * 1.6) % 2 ? 0.25 : -0.2) });
      S.cyl(x, -3, 1.1, z - 1, z + 3, "pinecone", { part: "cone" + x, prof: (t) => 0.4 + 0.6 * sin(PI * (0.15 + 0.7 * t)), tex: (px, py, pz) => ((floor(atan2(py + 3, px - x) * 2) + floor(pz * 1.6)) % 2 ? -0.2 : 0.12) });
    }
    S.box(-1, 1, -6, -5, base + 4, base + 8, "walnut", { part: "hanger" });
  });

  // ================================================================================================= PAPER ON THE WALL
  // the calendar (a feed-store calendar: a picture at the top, the month's sheet below with its name and a grid of days);
  // one state per month (CATALOGUE B.7: the calendar shows the month from the game date)
  const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"], MSTATE = MONTHS.map((m) => m.toLowerCase());
  def("wd_calendar", { label: "Calendar (feed store)", w: 14, d: 2, z: 34, h: 24, states: MSTATE, interact: { label: "Look at the calendar" }, tags: ["calendar", "month", "date", "feed store", "paper"],
    regionMap: Object.assign({ paper: "paper", madder: "detail", iron: "metal" }, FIXED), palettes: { "blue print": { detail: "#4a6aa8" }, "old paper": { paper: "#e8d6a8" } } }, (S, st) => {
    const mi = Math.max(0, MSTATE.indexOf(st)), start = (mi * 3 + 2) % 7, days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mi];
    const pic = [GALLERY.winter, GALLERY.winter, GALLERY.horse, GALLERY.river, GALLERY.cows, GALLERY.cows, GALLERY.seascape, GALLERY.horse, GALLERY.river, GALLERY.still_life, GALLERY.cows, GALLERY.winter][mi];
    S.box(-6.5, 6.5, -1.6, -0.8, 0, 21, "paper", { part: "sheet", flat: true, a: 0.6, tex: (x, y, z, n) => {
      if (!front(n)) return null; const px = x + 6.5, py = 21 - z;
      if (py > 1 && py < 9 && px > 1 && px < 12) return pic((px - 1) / 11, (py - 1) / 8);
      if (py >= 9.6 && py < 9.9 + 5 && ink(MONTHS[mi], px - 1, py - 10)) return { m: "madder", d: 3 };
      if (py > 15.6 && py < 20.4 && px > 0.8 && px < 12.2) { const c = floor((px - 0.8) / 1.6), r = floor((py - 15.6) / 1.2), dn = r * 7 + c - start + 1; return dn >= 1 && dn <= days && ((px - 0.8) % 1.6) < 0.9 && ((py - 15.6) % 1.2) < 0.6 ? { c: c === 0 ? "#a83a3a" : "#4a3e50", d: 2 } : null; }
      return null; } });
    S.box(-6.5, 6.5, -1.4, -0.6, 19.2, 21, "paper", { part: "sheet2", flat: true, a: 0.4 });
    S.ell(0, -1.4, 22.2, 0.55, 0.55, 0.55, "iron", { part: "nail", d: 3 });
  });

  // the almanac, hung by the hole punched through its corner on a nail (a farmer's almanac: the year on its cover)
  def("wd_almanac", { label: "Almanac (on its nail)", w: 10, d: 2, z: 30, h: 15, interact: { label: "Read the almanac" }, tags: ["almanac", "farmer's almanac", "weather", "planting", "paper", "book"],
    regionMap: { flax: "paper", ink: "detail", mustard: "detail2", iron: "metal", linen: "paper2" }, palettes: { "blue cover": { paper: "#b4d2ee" }, "pink cover": { paper: "#eeaabc" } } }, (S) => {
    S.add(S.turned(Box(-4.4, 4.4, -1.8, -0.6, 0, 12), "y", [-3.4, -1.2, 11], 0.08), "flax", { part: "cover", flat: true, a: 0.55, tex: (x, y, z, n) => {
      if (!front(n)) return { m: "linen" };
      if (ink("18", x + 2.6, 11.2 - z) || ink("90", x + 2.6, 5.6 - z)) return { m: "ink", d: 3 };
      if (abs(z - 5.9) < 0.25 && abs(x) < 3.6) return { m: "mustard", d: 2 };
      if (hypot(x + 3.4, z - 11) < 0.55) return { c: "#2a2236" };
      return null; } });
    S.ell(-3.4, -0.4, 11, 0.5, 0.5, 0.5, "iron", { part: "nail", d: 3 });
  });

  // ================================================================================================= MIRROR
  // the oval looking glass: a walnut oval with a carved crest, a bevelled glass
  def("wd_mirror_oval", { label: "Oval mirror", w: 16, d: 3, z: 30, h: 24, interact: { label: "Look in the mirror" }, tags: ["mirror", "looking glass", "oval", "hall", "bedroom"],
    regionMap: { walnut: "wood", mirror: "glass" }, palettes: { "gilt": { wood: "#ffd86a" }, "oak": { wood: "#b47c46" }, "painted white": { wood: "#efe0bc" } } }, (S) => {
    const cz = 10, rx = 7.4, rz = 10;
    S.cylY(0, cz, rx, -2.8, -1, "walnut", { r2: rz, part: "frame", tex: (x, y, z, n) => (front(n) ? (hypot(x / rx, (z - cz) / rz) > 0.94 ? 0.2 : floor(atan2(z - cz, x) * 6) % 4 === 0 ? -0.18 : null) : null) });
    S.cylY(0, cz, rx - 1.6, -1.4, -0.6, "mirror", { r2: rz - 1.6, part: "glass", flat: true, a: 0.6, tex: (x, y, z) => { const e = hypot(x / (rx - 1.6), (z - cz) / (rz - 1.6)); if (e > 0.9) return 0.2; const d = x + (z - cz) * 0.5; return abs(d + 2.4) < 0.6 || abs(d + 0.6) < 0.3 ? "#ffffff" : z > cz + 4 ? 0.1 : null; } });
    S.ell(0, -1.6, rz * 2 + 1.2, 2.6, 0.9, 1.8, "walnut", { part: "crest", tex: (x, y, z) => (floor((x + z) * 1.5) % 2 ? -0.15 : 0.1) });
  });

  // ================================================================================================= RACKS AND RAILS
  // the coat-hook rail: a beaded pine board with four cast-iron double hooks; empty / hung (Pa's coat, Mom's shawl, a
  // bonnet, Pip's cap)
  def("wd_coat_rail", { label: "Coat hook rail", w: 30, d: 6, z: 26, h: 18, states: ["hung", "empty"], interact: { label: "Take a coat" }, tags: ["coat hooks", "rail", "hooks", "coats", "hall", "entry", "peg rail"],
    regionMap: { pine: "wood", iron: "metal", brown: "fabric", shawl: "fabric2", bonnet: "fabric3", indigo: "fabric4" }, palettes: { "painted red": { wood: "#b05a46" }, "brass hooks": { metal: "#f2c14a" } } }, (S0, st) => {
    const S = lift(S0, 7);
    S.box(-15, 15, -6, -4.6, 6, 10, "pine", { part: "board", grain: "x", tex: (x, y, z, n) => (front(n) && (abs(z - 6.6) < 0.3 || abs(z - 9.4) < 0.3) ? -0.25 : null) });
    for (const x of [-11, -4, 3, 10]) { S.rod([x, -4.6, 8], [x, -2.4, 8.4], 0.42, "iron", { part: "hook" + x }); S.rod([x, -2.4, 8.4], [x, -1.6, 10], 0.36, "iron", { part: "hook" + x }); S.ell(x, -4.4, 8, 0.6, 0.4, 0.6, "iron", { part: "hook" + x, d: 2 }); }
    if (st !== "hung") return;
    // Pa's work coat (a long hanging shape), Mom's shawl, a bonnet, Pip's cap
    S.fn([-15, -5, -6, -7, -1, 9], (x, y, z) => { const w = 2.4 + (9 - z) * 0.18; return max(max(abs(x + 11) - w, max(abs(y + 3) - 1.2, z - 8.6)), -6 - z); }, "brown", { part: "coat", tex: (x, y, z, n) => (front(n) && abs(x + 11) < 0.3 && z < 7 ? -0.3 : front(n) && abs(z - 2) < 0.4 && abs(x + 12.4) < 1 ? -0.25 : null) });
    S.fn([-7, -5, -2, -1, -1, 9.4], (x, y, z) => { const w = 2.6 - (9 - z) * 0.2; return max(max(abs(x + 4) - w, max(abs(y + 3) - 1, z - 9)), -1 - z); }, "shawl", { part: "shawl", tex: (x, y, z) => ((floor(x * 1.2) + floor(z * 1.2)) % 2 ? 0.1 : -0.06) });
    for (let i = 0; i < 5; i++) S.rod([-6.2 + i * 1.1, -2.2, -0.6], [-6.2 + i * 1.1, -2.2, -2], 0.2, "shawl", { part: "fringe" });
    S.ell(3, -2.6, 7, 2.2, 1.8, 2, "bonnet", { part: "bonnet", tex: (x, y, z, n) => (n[1] > 0.5 && hypot(x - 3, z - 6.6) < 1.2 ? -0.3 : null) }); S.rod([2.2, -1.4, 5.4], [2.6, -1, 2.6], 0.25, "bonnet", { part: "ribbon" }); S.rod([3.8, -1.4, 5.4], [3.6, -1, 2.8], 0.25, "bonnet", { part: "ribbon" });
    S.ell(10, -2.6, 8.2, 2, 1.6, 1.3, "indigo", { part: "cap" }); S.ell(10.4, -1.2, 7.4, 1.6, 1.1, 0.4, "indigo", { part: "cap" });
  });

  // the hat rack: a short walnut board with turned pegs; GrandPip's straw hat, Mom's Sunday hat with a ribbon, a felt
  // hat; hats / empty
  def("wd_hat_rack", { label: "Hat rack (with hats)", w: 26, d: 7, z: 37, h: 15, states: ["hats", "empty"], tags: ["hat rack", "hats", "pegs", "straw hat", "GrandPip", "hall"],
    regionMap: { walnut: "wood", straw: "fabric", red: "fabric2", felt: "fabric3", rose: "fabric4" }, palettes: { "oak": { wood: "#b47c46" }, "black felt": { fabric3: "#3a3036" } } }, (S0, st) => {
    const S = lift(S0, 3);
    S.box(-13, 13, -7, -5.8, 2, 6, "walnut", { part: "board", grain: "x", r: 0.3 });
    for (const x of [-8, 0, 8]) { S.rod([x, -5.8, 4], [x, -2.6, 4.8], 0.5, "walnut", { part: "peg" + x }); S.ell(x, -2.4, 4.9, 0.8, 0.7, 0.8, "walnut", { part: "peg" + x, d: 2 }); }
    if (st !== "hats") return;
    // the straw hat (a wide brim, a red band), hung by its crown on the left peg
    S.cylY(-8, 3.6, 5.6, -5.4, -4.4, "straw", { r2: 5.6, part: "brim", tex: (x, y, z) => (floor(hypot(x + 8, z - 3.6) * 1.6) % 2 ? -0.12 : 0.06) });
    S.cylY(-8, 3.6, 2.8, -4.6, -1.8, "straw", { part: "crown", prof: (t) => 1 - t * 0.12, tex: (x, y) => (y < -3.8 ? { m: "red", a: 0 } : null) });
    // Mom's Sunday hat: a small brim, a ribbon and a rose
    S.cylY(0, 3.4, 3.6, -5.4, -4.6, "felt", { part: "brim2" }); S.cylY(0, 3.6, 2.2, -4.6, -2.6, "felt", { part: "crown2", tex: (x, y) => (y < -3.8 ? { m: "rose" } : null) });
    S.ell(1.6, -2.8, 4.8, 0.9, 0.7, 0.9, "rose", { part: "flower", d: 3 }); S.rod([-0.8, -4.4, 1.8], [-1.4, -4, -2.4], 0.3, "rose", { part: "ribbon" });
    // a felt bowler
    S.cylY(8, 3.4, 3.2, -5.4, -4.8, "felt", { part: "brim3" }); S.ell(8, -3.4, 3.6, 2.2, 1.8, 2.2, "felt", { part: "crown3", tex: (x, y) => (y < -4.2 ? -0.3 : null) });
  });

  // the gun rack, empty (a period rack of two notched oak arms on a back board, a powder horn on its cord and a shot pouch
  // hung below it: nothing on the arms)
  def("wd_gun_rack", { label: "Gun rack (empty, powder horn)", w: 28, d: 6, z: 36, h: 18, tags: ["gun rack", "rack", "powder horn", "pouch", "empty"],
    regionMap: { oak: "wood", antler: "detail", leather: "fabric", iron: "metal", brass: "metal2" }, palettes: { "walnut": { wood: "#84502e" }, "pine": { wood: "#d4a670" } } }, (S) => {
    S.box(-12, 12, -6, -5, 6, 14, "oak", { part: "board", grain: "x", r: 0.4, tex: (x, y, z, n) => (front(n) && min(x + 12, 12 - x, z - 6, 14 - z) < 0.7 ? 0.2 : null) });
    for (const x of [-9, 9]) S.box(x - 0.8, x + 0.8, -6, -0.8, 6, 14.4, "oak", { part: "arm" + x, r: 0.4, cut: [Box(x - 1, x + 1, -3.6, -1.4, 11.4, 13), Box(x - 1, x + 1, -3.6, -1.4, 7.2, 8.8)] });
    // the powder horn (a curved antler-coloured cone with brass ends) on its cord, the leather shot pouch
    S.rod([-3, -4.6, 3.6], [3, -4.6, 2.2], 1.1, "antler", { part: "horn", r1: 0.5, tex: (x) => (abs(x + 2.6) < 0.4 || abs(x - 2.6) < 0.3 ? { m: "brass" } : floor(x * 2) % 3 === 0 ? -0.12 : null) });
    S.rod([-3.4, -4.6, 4], [0, -5.2, 9], 0.2, "leather", { part: "cord" }); S.rod([3.2, -4.6, 2.6], [0, -5.2, 9], 0.2, "leather", { part: "cord" });
    S.ell(0, -5.2, 9.2, 0.45, 0.45, 0.45, "iron", { part: "peg", d: 3 });
    S.box(5, 8.6, -5.4, -3.6, 0, 4.4, "leather", { part: "pouch", r: 0.6, tex: (x, y, z, n) => (front(n) && z > 2 ? -0.2 : null) });
  });

  // a knick-knack shelf: a scalloped pine shelf on two brackets; dressed (a painted plate on its rail, a little vase, a china
  // dog, a tin box) / bare. meta.surface: the shelf top (things can be set on it)
  def("wd_shelf_knickknacks", { label: "Knick-knack shelf", w: 24, d: 7, z: 31, h: 17, states: ["dressed", "bare"], surface: { z: 7.6 }, tags: ["shelf", "knick-knacks", "wall shelf", "plate", "ornaments"],
    regionMap: { pine: "wood", china: "ceramic", cobalt: "detail", rose: "detail2", milkglass: "ceramic2", tin: "metal", paintBlue: "paint" },
    palettes: { "painted green": { wood: "#80b0a0" }, "walnut": { wood: "#84502e" } } }, (S0, st) => {
    const S = lift(S0, 3);
    S.box(-12, 12, -7, -0.4, 3.6, 4.6, "pine", { part: "shelf", grain: "x", r: 0.3 });
    S.box(-12, 12, -7, -6.2, 4.6, 6, "pine", { part: "rail", grain: "x" });
    S.fn([-12, -7.2, 0, 12, -6, 3.8], (x, y, z) => { const sc = 2.6 + 0.8 * cos(((x + 12) / 3) * PI); return max(max(abs(x) - 12, z - 3.7), max(sc - z, max(-7.2 - y, y + 6.2))); }, "pine", { part: "apron", grain: "x" });
    for (const x of [-9, 9]) S.fn([x - 0.5, -7, -2, x + 0.5, -1, 3.6], (px, py, pz) => max(abs(px - x) - 0.5, max(max(-7 - py, pz - 3.6), (py + 5) - pz)), "pine", { part: "bracket" + x });
    if (st !== "dressed") return;
    // a painted plate standing against the rail
    S.cylY(-6.4, 8.6, 4, -5.8, -5, "china", { part: "plate", tex: (x, y, z) => { const r = hypot(x + 6.4, z - 8.6); return r > 3.2 ? { m: "cobalt", a: 0.05 } : r < 1.6 && abs(sin(atan2(z - 8.6, x + 6.4) * 3)) > 0.5 ? { m: "rose", d: 2 } : r < 2.2 && r > 1.6 ? { m: "leaf", d: 2 } : null; } });
    // a milk-glass bud vase with a sprig, a china spaniel, a tin box
    S.cyl(0, -3.6, 1.1, 4.6, 8.6, "milkglass", { part: "vase", prof: (t) => (t < 0.4 ? 1 : 0.55 + (t - 0.4) * 0.6) }); S.rod([0, -3.6, 8.6], [0.6, -3.4, 11], 0.25, "fern", { part: "sprig" }); S.ell(0.7, -3.4, 11.2, 0.7, 0.6, 0.6, "rose", { part: "sprig", d: 3 });
    S.ell(5.2, -3.6, 6.4, 1.6, 1, 1.4, "china", { part: "dog", tex: (x, y, z) => (K.hash(floor(x * 2), floor(z * 2)) > 0.7 ? { m: "brown" } : null) }); S.ell(6.2, -3, 8.2, 0.9, 0.8, 0.9, "china", { part: "dog", d: 2 });
    S.box(8.2, 11, -5, -2.2, 4.6, 6.4, "paintBlue", { part: "tin", r: 0.3, tex: (x, y, z, n) => (n[2] > 0.5 ? { m: "gilt", a: -0.1 } : null) });
  });

  // a horseshoe for luck, ends up, on two nails
  def("wd_horseshoe", { label: "Horseshoe (for luck)", w: 8, d: 2, z: 48, h: 9, interact: { label: "Touch it for luck" }, tags: ["horseshoe", "luck", "iron", "over the door"], regionMap: { iron: "metal" }, palettes: { "rusty": { metal: "#9a4a32" }, "silvered": { metal: "#ccd2dc" } } }, (S) => {
    S.fn([-4, -1.8, 0, 4, -0.2, 8.6], (x, y, z) => { const g = max(abs(hypot(x, (z - 4.6) * 0.9) - 3) - 0.85, max(-1.8 - y, y + 0.4)); return z > 6.8 && abs(x) < 1.8 ? max(g, 0.5) : g; }, "iron", { part: "shoe", tex: (x, y, z, n) => (n[1] > 0.5 && abs(hypot(x, (z - 4.6) * 0.9) - 3) < 0.3 && floor(atan2(z - 4.6, x) * 2.2) % 2 ? -0.35 : null) });
    for (const x of [-2.8, 2.8]) S.ell(x, -0.2, 5.4, 0.45, 0.45, 0.45, "iron", { part: "nail" + x, d: 3, a: 0.7 });
  });

  // dried herb bundles hanging head-down from a twine line between two nails: lavender, sage, yarrow, and a braid of onions
  def("wd_herb_bundles", { label: "Dried herb bundles", w: 24, d: 4, z: 34, h: 14, tags: ["herbs", "dried herbs", "lavender", "sage", "yarrow", "onions", "kitchen", "drying"],
    regionMap: { flax: "fabric", lavender: "contents", sage: "contents2", wheat: "contents3", hamskin: "contents4", iron: "metal" }, palettes: { "rosemary": { contents: "#6e9658" }, "red onions": { contents4: "#a0405e" } } }, (S) => {
    S.rod([-11, -1.6, 12], [11, -1.6, 12], 0.22, "flax", { part: "twine" });
    for (const x of [-11, 11]) S.ell(x, -0.6, 12, 0.5, 0.5, 0.5, "iron", { part: "nail" + x, d: 3 });
    const bundle = (x, m, len, part) => {
      S.rod([x, -1.6, 12], [x, -1.6, 10.4], 0.2, "flax", { part });
      S.cyl(x, -1.8, 0.8, 9.4, 10.6, "flax", { part, tex: (px, py, pz) => (floor(pz * 2) % 2 ? -0.2 : null) });
      S.cyl(x, -1.8, 1.9, 9.6 - len, 9.6, m, { part, prof: (t) => 0.35 + 0.65 * t, tex: (px, py, pz) => (K.hash(floor(px * 2.2), floor(pz * 2.2)) > 0.55 ? -0.22 : 0.08) });
      for (let i = 0; i < 4; i++) S.rod([x - 1.2 + i * 0.8, -1.6, 9.4 - len], [x - 1.4 + i * 0.9, -1.4, 8.6 - len], 0.3, m, { part, d: 2 });
    };
    bundle(-7.4, "lavender", 6, "lav"); bundle(-2.4, "sage", 5, "sage"); bundle(2.6, "wheat", 6.6, "yarrow");
    // an onion braid
    S.rod([7.6, -1.6, 12], [7.6, -1.6, 2], 0.45, "wheat", { part: "braid", tex: (x, y, z) => (floor(z * 1.4) % 2 ? -0.2 : null) });
    [[7.6, 9.6], [6.4, 8], [8.8, 6.6], [7.2, 5], [8.4, 3.4], [6.8, 2]].forEach(([x, z], i) => S.ell(x, -1.4, z, 1.2, 1, 1.15, "hamskin", { part: "on" + i, d: 2, tex: (px, py, pz, n, C) => K.gloss(C, n, 0.25) }));
  });

  // the pot-and-pan rack: a wrought-iron bar on two brackets with S-hooks: a cast-iron skillet, a copper saucepan, a ladle, a
  // tin colander
  def("wd_pot_rack", { label: "Pot-and-pan rack", w: 32, d: 8, z: 32, h: 16, tags: ["pot rack", "pans", "skillet", "copper", "kitchen", "hooks"],
    regionMap: { iron: "metal", copper: "metal2", tin: "metal3", walnut: "wood", gw: "ceramic" }, palettes: { "brass bar": { metal: "#f2c14a" } } }, (S) => {
    for (const x of [-15, 15]) { S.box(x - 0.8, x + 0.8, -8, -7.2, 10, 15, "iron", { part: "plate" + x }); S.rod([x, -7.2, 14], [x, -3, 14], 0.45, "iron", { part: "br" + x }); S.rod([x, -7.2, 10.6], [x, -3.4, 13.8], 0.35, "iron", { part: "br" + x }); }
    S.cylX(-3, 14, 0.5, -15.4, 15.4, "iron", { part: "bar" });
    const hook = (x) => { S.torus(x, -3, 13.2, 0.6, 0.2, "y", "iron", { part: "hk" + x, d: 2 }); S.torus(x, -3, 12, 0.6, 0.2, "y", "iron", { part: "hk" + x, d: 2 }); };
    // the skillet (hung by its handle, the pan face out)
    hook(-10); S.rod([-10, -3, 11.4], [-10, -3, 8.6], 0.55, "iron", { part: "skillet" }); S.cylY(-10, 4.4, 4.2, -4.4, -2.4, "iron", { part: "skillet", tex: (x, y, z, n) => (n[1] > 0.5 && hypot(x + 10, z - 4.4) < 3.4 ? -0.25 : null) });
    // the copper saucepan, side on
    hook(-2); S.rod([-2, -3, 11.4], [-2, -3, 8.4], 0.45, "iron", { part: "pan" }); S.cylY(-2, 5.2, 3, -5, -1.4, "copper", { part: "pan", tex: (x, y, z, n, C) => K.gloss(C, n, 0.3) });
    // a graniteware ladle
    hook(5); S.rod([5, -3, 11.6], [5, -3, 5], 0.35, "gw", { part: "ladle" }); S.ell(5, -3, 3.8, 1.6, 1.4, 1.2, "gw", { part: "ladle", tex: K.speck });
    // a tin colander (holes)
    hook(11); S.rod([10.4, -3, 11.4], [11.6, -3, 11.4], 0.2, "tin", { part: "col" }); S.cylY(11, 6.6, 3.4, -5, -1.8, "tin", { part: "col", tex: (x, y, z, n) => (n[1] > 0.5 && (floor((x - 11) * 1.4) + floor((z - 6.6) * 1.4)) % 2 === 0 && hypot(x - 11, z - 6.6) < 2.6 ? { m: "soot", d: 2 } : null) });
  });

  // the spice rack: a little pine cabinet of six drawers with porcelain labels, a shelf of three spice tins on top
  def("wd_spice_rack", { label: "Spice rack (drawers)", w: 14, d: 5, z: 36, h: 14, tags: ["spice rack", "spices", "drawers", "kitchen", "tins"],
    regionMap: { pine: "wood", china: "ceramic", tin: "metal", red: "paint", paintBlue: "paint2", mustard: "paint3", ink: "detail" }, palettes: { "walnut": { wood: "#84502e" }, "painted red": { wood: "#b05a46" } } }, (S) => {
    S.box(-6.4, 6.4, -5, -1, 0, 8.4, "pine", { part: "case", grain: "x", tex: (x, y, z, n) => {
      if (!front(n)) return null; const cx = ((x + 6.4) % 4.27), cz = z % 4.2;
      if (cx < 0.4 || cz < 0.4) return -0.3; if (abs(cx - 2.1) < 1 && abs(cz - 2.8) < 0.5) return { m: "china", d: 2 }; if (abs(cx - 2.1) < 0.4 && abs(cz - 1.6) < 0.4) return { m: "brass", d: 3 }; return null; } });
    S.box(-7, 7, -5, -0.4, 8.4, 9.2, "pine", { part: "top", grain: "x" });
    S.box(-7, 7, -5, -4.4, 9.2, 13, "pine", { part: "back", grain: "x", tex: (x, y, z, n) => (front(n) && z > 12.4 ? 0.2 : null) });
    [[-4.2, "red"], [0, "paintBlue"], [4.2, "mustard"]].forEach(([x, m]) => { S.cyl(x, -2.6, 1.3, 9.2, 12.4, m, { part: "tin" + x, tex: (px, py, pz, n) => (abs(pz - 10.8) < 0.6 && n[1] > 0.3 ? { m: "linen" } : null) }); S.cyl(x, -2.6, 1.35, 12.4, 13, "tin", { part: "tin" + x }); });
  });

  // the crank wall telephone (a country party line, kept as decor): an oak box with two nickel bells, the crank at its side,
  // the receiver on its hook, the mouthpiece horn, a sloping shelf and the battery box below
  def("wd_telephone", { label: "Wall telephone (crank)", w: 14, d: 8, z: 22, h: 30, interact: { label: "Crank the telephone" }, tags: ["telephone", "phone", "crank", "party line", "oak"],
    regionMap: { oak: "wood", nickel: "metal", soot: "detail", iron: "metal2" }, palettes: { "walnut": { wood: "#84502e" }, "brass bells": { metal: "#f2c14a" } } }, (S) => {
    // the battery box below, the shelf, the bell box above
    S.box(-4.6, 4.6, -8, -4.4, 0, 12, "oak", { part: "battery", grain: "z", tex: (x, y, z, n) => (front(n) && (min(x + 4.6, 4.6 - x, z, 12 - z) < 0.8) ? 0.2 : null) });
    S.add(S.turned(Box(-5.4, 5.4, -8, -2, 12, 12.8), "x", [0, -8, 12.4], 0.25), "oak", { part: "shelf", grain: "x" });
    S.box(-4.6, 4.6, -8, -4, 13.4, 27, "oak", { part: "box", grain: "z", tex: (x, y, z, n) => (front(n) && (min(x + 4.6, 4.6 - x, z - 13.4, 27 - z) < 0.8) ? 0.2 : null) });
    for (const x of [-1.8, 1.8]) S.cylY(x, 24.2, 1.5, -4, -2.8, "nickel", { part: "bell" + x, prof: (t) => 1 - t * 0.3, tex: (px, py, pz, n, C) => K.gloss(C, n, 0.35) });
    S.rod([0, -3.6, 23.4], [0, -3.2, 25.6], 0.25, "iron", { part: "clapper", d: 2 });
    // the mouthpiece on its arm, the receiver on the hook (left), the crank (right)
    S.rod([0, -4, 19], [0, -1.6, 18.4], 0.5, "iron", { part: "arm" }); S.cylY(0, 18.4, 1.3, -1.6, -0.2, "soot", { part: "horn", prof: (t) => 0.6 + t * 0.5 });
    S.rod([-4.6, -5, 21], [-5.8, -5, 21], 0.3, "nickel", { part: "hook" }); S.rod([-6, -5, 22], [-6, -5, 16], 0.75, "soot", { part: "receiver" }); S.cyl(-6, -5, 1.1, 14.6, 16, "soot", { part: "receiver", prof: (t) => 1 - t * 0.3 });
    S.rod([4.6, -6, 19], [6, -6, 19], 0.35, "iron", { part: "crank" }); S.rod([6, -6, 19], [6, -6, 16.6], 0.35, "iron", { part: "crank" }); S.cylX(-6, 16.6, 0.5, 6, 7.4, "walnut", { part: "crank" });
  });

  // a wreath on the door or the wall: grapevine with the season's dressing: autumn (wheat, oak leaves, bittersweet),
  // winter (evergreen, holly and a red bow), spring (blossoms), summer (lavender and daisies)
  const SEASONS = ["autumn", "winter", "spring", "summer"];
  def("wd_wreath", { label: "Wreath (seasons)", w: 16, d: 4, z: 36, h: 19, states: SEASONS, tags: ["wreath", "seasons", "Christmas", "harvest", "door", "holly", "grapevine"],
    regionMap: { willow: "wood", holly: "contents", wheat: "contents2", red: "detail", rust: "contents3", rose: "contents4", lavender: "contents5", milk: "contents6", iron: "metal" },
    palettes: { "gold bow": { detail: "#f2c460" }, "blue bow": { detail: "#4a6aa8" } } }, (S, st) => {
    const cz = 10, R = 6;
    S.torus(0, -2, cz, R, 1.6, "y", "willow", { part: "vine", tex: (x, y, z) => (floor((atan2(z - cz, x) * 6 + y * 2)) % 2 ? -0.18 : 0.06) });
    S.rod([0, -2.8, cz + R + 1.2], [0, -3.6, cz + R + 2.4], 0.25, "iron", { part: "nail", d: 2 });
    const ring = (n, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = cos(a) * R, z = cz + sin(a) * R; fn(x, z, a, i); } };
    if (st === "winter") {
      ring(14, (x, z, a, i) => S.ell(x * 1.05, -1.2, z, 2, 1, 1.6, "holly", { part: "g" + i, tex: (px, py, pz) => (K.hash(floor(px * 2), floor(pz * 2)) > 0.6 ? -0.25 : 0.05) }));
      ring(5, (x, z, a, i) => S.ell(x * 0.95, -0.4, z, 0.6, 0.6, 0.6, "red", { part: "b" + i, d: 3 }));
      S.ell(-1.6, -0.6, cz - R + 0.2, 1.6, 0.6, 1, "red", { part: "bow" }); S.ell(1.6, -0.6, cz - R + 0.2, 1.6, 0.6, 1, "red", { part: "bow" }); S.rod([-0.6, -0.6, cz - R], [-1.6, -0.6, cz - R - 3.6], 0.45, "red", { part: "bow" }); S.rod([0.6, -0.6, cz - R], [1.6, -0.6, cz - R - 3.4], 0.45, "red", { part: "bow" });
    } else if (st === "autumn") {
      ring(10, (x, z, a, i) => S.ell(x * 1.05, -1.2, z, 1.6, 0.8, 1.2, i % 2 ? "rust" : "mustard", { part: "l" + i, tex: (px, py, pz) => (floor((px + pz) * 1.4) % 3 === 0 ? -0.2 : null) }));
      ring(6, (x, z, a, i) => S.rod([x * 0.9, -0.8, z], [x * 0.9 + cos(a + 1) * 2.2, -0.6, z + sin(a + 1) * 2.2], 0.45, "wheat", { part: "w" + i, tex: (px, py, pz) => (floor((px + pz) * 2) % 2 ? -0.2 : null) }));
      ring(8, (x, z, a, i) => S.ell(x * 0.8, -0.4, z, 0.5, 0.5, 0.5, "red", { part: "bb" + i, d: 3 }));
    } else if (st === "spring") {
      ring(8, (x, z, a, i) => S.ell(x, -1.2, z, 1.2, 0.6, 0.9, "leaf", { part: "l" + i }));
      ring(9, (x, z, a, i) => S.ell(x * 1.02 + cos(a + 0.5), -0.6, z + sin(a + 0.5), 1, 0.6, 1, i % 3 ? "rose" : "milk", { part: "f" + i, d: 3, tex: (px, py, pz) => (hypot(px - x * 1.02 - cos(a + 0.5), pz - z - sin(a + 0.5)) < 0.35 ? { m: "mustard" } : null) }));
    } else {
      ring(10, (x, z, a, i) => S.rod([x * 0.95, -1, z], [x * 0.95 + cos(a + 1.3) * 2.4, -0.8, z + sin(a + 1.3) * 2.4], 0.5, "lavender", { part: "lv" + i, tex: (px, py, pz) => (floor((px + pz) * 2) % 2 ? -0.2 : 0.1) }));
      ring(5, (x, z, a, i) => { S.ell(x, -0.5, z, 1, 0.5, 1, "milk", { part: "d" + i, d: 3 }); S.ell(x, -0.1, z, 0.4, 0.3, 0.4, "mustard", { part: "d" + i, d: 3 }); });
    }
  });

  // shed antlers (picked up in the spring woods) on an oak plaque: a hat-and-coat hook, cozy, not a trophy
  def("wd_antlers", { label: "Shed antlers on a plaque (hat hook)", w: 24, d: 8, z: 42, h: 14, tags: ["antlers", "shed antlers", "plaque", "hat hook", "lodge"], regionMap: { oak: "wood", antler: "detail" },
    palettes: { "walnut plaque": { wood: "#84502e" }, "pale antler": { detail: "#f2e6d0" } } }, (S) => {
    S.fn([-4, -8, 0, 4, -6.6, 8], (x, y, z) => max(hypot(x / 4, (z - 4) / 4) - 1, max(-8 - y, y + 6.6)), "oak", { part: "plaque", tex: (x, y, z, n) => (front(n) && hypot(x / 4, (z - 4) / 4) > 0.82 ? 0.2 : null) });
    for (const s of [-1, 1]) {
      const p = "a" + s, b0 = [s * 1.6, -6.6, 4.6], b1 = [s * 6, -4.4, 7.6], b2 = [s * 10, -3, 12.4], b3 = [s * 11.4, -2.8, 13.8];
      S.ell(b0[0], -6.4, b0[2], 1.2, 0.9, 1.2, "antler", { part: p, tex: (x, y, z) => (K.hash(floor(x * 2), floor(z * 2)) > 0.6 ? -0.2 : null) });
      S.rod(b0, b1, 0.9, "antler", { part: p, r1: 0.75 }); S.rod(b1, b2, 0.75, "antler", { part: p, r1: 0.5 }); S.rod(b2, b3, 0.5, "antler", { part: p, r1: 0.25 });
      for (const [a, len] of [[0.35, 4], [0.6, 4.6], [0.85, 3.4]]) { const q = [b0[0] + (b2[0] - b0[0]) * a, b0[1] + (b2[1] - b0[1]) * a, b0[2] + (b2[2] - b0[2]) * a]; S.rod(q, [q[0] + s * 0.6, q[1] + 1.2, q[2] + len], 0.5, "antler", { part: p, r1: 0.22 }); }
    }
  });

  // ================================================================================================= REGISTER
  // (the kit's registration, then the wall extras: the strip collision and wall attach (PLAN §11.1), and the picture
  // choice (params.pic) wrapped round the painter)
  for (const [name, x] of Object.entries(defs)) if (x.picture) FH.PIECES[name].params = { pic: { def: x.picture.def, of: x.picture.gallery.slice() } };
  function register(style) {
    if (!K.register(L, style)) return false;
    for (const name of K.LIBS[L] || []) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) continue;
      const m = e.meta, x = defs[name] || {}, pc = FH.PIECES[name], h = x.h || 10, z0 = pc.z || 0;
      m.layer = "wall-mount";
      m.collide = [{ layer: "wall-mount", strip: { u0: -pc.w / 2, u1: pc.w / 2 }, z0, z1: z0 + h, box: "foot" }];
      m.attach = Object.assign({}, m.attach, { wall: { back: -pc.d, z0, z1: z0 + h } });
      if (x.surface) m.attach.surfaces = [{ z: z0 + x.surface.z, rect: "foot" }];
      if (x.picture) {
        m.picFace = Object.assign({}, x.picture.face); m.params = pc.params; m.caps = Object.assign({}, m.caps, { params: true });
        const p0 = e.painter;
        I.register(style, name, (st, sty, rot, po) => { CUR_PIC = po && po.params && GALLERY[po.params.pic] ? po.params.pic : null; try { return p0(st, sty, rot, po); } finally { CUR_PIC = null; } }, m);
      }
    }
    return true;
  }
  // the 2D twin: as the kit's wire2d, through this file's register
  function wire2d() {
    if (!root.document || register("2d")) return;
    let n = 0; const t = setInterval(() => { if (register("2d") || ++n > 400) clearInterval(t); }, 50);
  }
  V.LibWallDecor = { GALLERY, GALLERY_NAMES, register, wire2d };
  if (root.document) register("3d");
})(typeof window !== "undefined" ? window : globalThis);
