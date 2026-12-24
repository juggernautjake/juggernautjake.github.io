// The furniture library, Helper C: the washroom, the kitchen, the hearth, rugs, lights and decor (tools/furniture-library.md),
// every piece from all four sides (rot "S" | "E" | "N" | "W" = the way its FRONT faces) and in all its states.
//
// How they are drawn: each piece is MODELLED once, in its own little 3D space (x across, y toward its front, z up, world px;
// its footprint x −w/2…w/2, y −d…0), out of boxes, turned shapes (lathe profiles), rods, rings and ellipsoids, each with a
// material ramp [light, base, shadow, deep], wood grain running along the board, and painted-on details (dials, pictures,
// stencilled letters). The model is turned to the asked rotation, filled into a 1-world-px voxel grid and seen through the
// game's camera (x across, floor depth straight up the screen 1:1, heights up the screen: screen y = y − z, so a top face
// shows as deep as it is, as everywhere in the cottage). Every visible pixel is shaded from its surface normal by the one
// light (upper left, a little toward us), with soft-bevelled edges (lit top/left edges, shaded right), cast shadows inside
// bowls, fireboxes and under shelves, then cleaned up and outlined the way engine/rig.js does it: a 1 px #1d1630 line round
// the piece, inner lines (the farther part's deepest tone) where one part stands in front of another. So the four views
// are four real drawings of one object, and lighting never flips. Flames are unoutlined glowing billboards.
// The 2D style (art2d/furn-home2d.js) renders the SAME models with the 2D palette and flat tones, shrinks them ×0.6 by vote
// (detail pixels weighted so knobs and flames survive) and outlines them in the 2D ink — same proportions, same anchors.
//
//   Village.Interior.register(style, name, painter, meta)    painter(state, style, rot) → { c, ax, ay, anchor, foot, solid, … }
//   meta: { cat, group, label, rots: ["S","E","N","W"], states, foot: { w, d } (rot S; E/W swap), anchor (S, sprite px),
//           against: "wall" | "free", mount: "floor" | "wall" | "table" | "overhead" | "flat" | "overlay", z (wall /
//           overhead pieces: the height of the piece's bottom above the floor, world px), surface?: { z }, seat?: { S|E|N|W:
//           { x, y, z } } (rel. the anchor, world px), interact?, mirrorEW?, anim?: { name: { frames: [states…], fps } },
//           era: "1890s" }
//   painter output: c (canvas), ax/ay (the anchor = the middle of the footprint's front edge on the floor, sprite px),
//     foot (rotated), solid { x0, y0, x1, y1 } (world px rel. the anchor; null for rugs / wall / overhead pieces), k
//   Village.FurnHome: { PIECES, names(), render(name, state, rot, look), LOOK3, PAL3, … } (the codex / sheet use it)
//
// Scale (tools/house-interior.md §2): Pip ≈ 30 px tall, a chair seat ≈ 10, a table top ≈ 16, a door 55. Period (§14): a
// proud 1890s prairie farmhouse — wood, cast iron, tin, enamel, brass, stoneware, wool, wicker; every light a flame.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---------------------------------------------------------------------------------------------- the registry
  // (the same block in every interior file: keep them alike)
  const I = (function ensureRegistry() {
    const I = V.Interior = V.Interior || {};
    I.sprites = I.sprites || {}; I.sprites["3d"] = I.sprites["3d"] || {}; I.sprites["2d"] = I.sprites["2d"] || {};
    I._cache = I._cache || new Map();
    if (!I.register) I.register = function (style, name, painter, meta) {
      (I.sprites[style] = I.sprites[style] || {})[name] = { painter, meta: meta || {} };
      const pre = style + "|" + name + "|"; for (const key of [...I._cache.keys()]) if (key.startsWith(pre)) I._cache.delete(key);
    };
    // get(style, name, state, rot): rot = the way the piece's front faces, "S" (to the camera) | "E" | "N" | "W"
    // (tools/furniture-library.md); painters are called painter(state, style, rot); pieces without rotations ignore rot
    if (!I.get || !I._rotV) { I._rotV = 1; I.get = function (style, name, state, rot) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) return null;
      const m = e.meta, states = m.states && m.states.length ? m.states : ["default"];
      const st = states.includes(state) ? state : states[0];
      const rots = m.rots && m.rots.length ? m.rots : ["S"], rt = rots.includes(rot) ? rot : rots[0];
      const key = style + "|" + name + "|" + st + "|" + rt;
      let r = I._cache.get(key);
      if (!r) {
        const out = e.painter(st, style, rt) || {};
        r = Object.assign({ solid: null, interact: null }, m, out, { states, state: st, rots, rot: rt, name, style });
        if (r.c) { r.w = r.c.width; r.h = r.c.height; }
        I._cache.set(key, r);
      }
      return r;
    }; }
    if (!I.names) I.names = (style) => Object.keys(I.sprites[style] || {});
    return I;
  })();

  const FH = V.FurnHome = V.FurnHome || {};
  const { sqrt, abs, min, max, floor, ceil, sin, cos, PI, atan2, round } = Math;
  const TAU = PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smax = (a, b, k) => (k > 0 ? (a + b + sqrt((a - b) * (a - b) + k * k)) / 2 : a > b ? a : b);
  const len3 = (x, y, z) => sqrt(x * x + y * y + z * z);
  const hash = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); };
  const sstep = (a, b, t) => { const x = clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

  // ---------------------------------------------------------------------------------------------- the palette (3D)
  // ramps [light, base, shadow, deep]; the woods, iron, brass and china are the cottage's (art3d/interior3d*.js)
  const PAL3 = {
    walnut: ["#a8704a", "#84502e", "#5e361e", "#3c2014"], oak: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"],
    pine: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"], cherry: ["#d08060", "#aa5a3e", "#7e3e2a", "#52241a"],
    wood: ["#b07a48", "#8f5f36", "#6c4527", "#4a2e1a"], beam: ["#b07a52", "#8a5a38", "#6a4228", "#45281a"],
    paintGreen: ["#a8d0c0", "#80b0a0", "#5a8a7c", "#3c6058"], paintRed: ["#d8806a", "#b05a46", "#843e32", "#55241e"],
    paintBlue: ["#a8bede", "#7e98c4", "#5a729e", "#3c4e74"], paintCream: ["#fff6e0", "#efe0bc", "#cdb68c", "#9a8462"],
    iron: ["#77737f", "#4e4a56", "#36323e", "#221e2a"], nickel: ["#f2f6fc", "#c8d0dc", "#8e98aa", "#5a6274"],
    tin: ["#eef2f6", "#c2ccd6", "#8c98a6", "#5c6674"], galv: ["#dfe6ea", "#b4bec6", "#8a96a0", "#5e6872"],
    brass: ["#fff0a8", "#f2c14a", "#b8862c", "#6e4a1c"], copper: ["#ffc08a", "#e08a4a", "#a85a2a", "#6a3418"],
    gilt: ["#fff6c0", "#ffd86a", "#d8a43a", "#9a6a24"],
    enamel: ["#ffffff", "#f2f4f8", "#cdd4e0", "#8a94a8"], china: ["#ffffff", "#eef2f8", "#c8d0e0", "#8a96b0"],
    marble: ["#ffffff", "#ecebf0", "#c8c6d0", "#8a8896"], gw: ["#b8d4f4", "#5a80c0", "#3a5a98", "#24386a"],
    crock: ["#f6ecd6", "#ddcca6", "#b49e76", "#7c6a4c"], slip: ["#b07e52", "#845634", "#5e3a22", "#3c2414"],
    cobalt: ["#8eb0e8", "#4a6ab8", "#34508e", "#22365e"], terracotta: ["#f4a476", "#d47c4c", "#a85634", "#743822"],
    stone: ["#c8c4cc", "#a29ea8", "#7c7884", "#56525e"], hearthstone: ["#bcb4b0", "#968e8c", "#746c6c", "#524a4c"],
    mortar: ["#aaa6b0", "#8e8a94", "#726e7a", "#56525e"], brick: ["#b8705a", "#965444", "#704034", "#4a2824"],
    soot: ["#5a4c50", "#3a3036", "#261e24", "#161014"], ash: ["#d8d2d0", "#aaa2a2", "#7c7476", "#544c50"],
    ember: ["#ffc860", "#ff8a3a", "#c84a2a", "#6a2a22"], char: ["#6a5250", "#463436", "#2e2226", "#1c1418"],
    fire: ["#fff6c0", "#ffd24a", "#ff9a30", "#d8542a"], flame: ["#fffbe0", "#fff2a0", "#ffb03a", "#ff8a2a"],
    water: ["#e4f6ff", "#a6d8f0", "#6aaee0", "#3a7ab0"], glass: ["#f4fcff", "#cfe6f2", "#9cc0d4", "#6a8ca2"],
    glassLit: ["#fffbe0", "#ffeaa8", "#f2c478", "#c89048"], glassDk: ["#6a6480", "#4a4460", "#3a3048", "#2a2236"],
    mirror: ["#f4fbff", "#c8dcea", "#98b4c8", "#6a8498"], milkglass: ["#ffffff", "#f4f2ec", "#d8d2c4", "#aaa290"],
    linen: ["#fffaf0", "#f2e8d4", "#d4c4a4", "#a8946e"], cream: ["#fff4dc", "#f2e2c0", "#d8c49c", "#a8946e"],
    paper: ["#fffaf0", "#f4e8cc", "#d8c49c", "#a08a64"], wax: ["#fffdf0", "#f6efd8", "#ddd0b0", "#b0a080"],
    wicker: ["#f6dd92", "#e2c070", "#c09a52", "#8f6f3c"], willow: ["#e6bc7c", "#c8985c", "#9c7240", "#6c4c28"],
    leaf: ["#b6e07a", "#86c056", "#5c9a44", "#3a6c38"], fern: ["#acdc7c", "#72b252", "#4c8c3e", "#2e5e2e"],
    geranium: ["#ff9a96", "#ea5054", "#b42e3c", "#721c2a"], soil: ["#8a6a50", "#6a4e3a", "#4c382a", "#30221a"],
    fleece: ["#fffaf2", "#f0e6d2", "#d2c2a2", "#a8946e"], flax: ["#f4e4b0", "#dcc888", "#b8a060", "#8a7440"],
    ice: ["#ffffff", "#e0f2fa", "#b0d4e6", "#7aa4be"], butter: ["#fff6b0", "#f6de78", "#d8b450", "#a07e30"],
    flour: ["#fffaf0", "#efe6d2", "#cfc2a6", "#9a8c70"], dough: ["#fff2d0", "#f2dcac", "#d4b480", "#a08456"],
    apple: ["#ff9a8a", "#e04a4a", "#a83038", "#6a1e28"], egg: ["#fff8ee", "#f2e2cc", "#d4bea0", "#a08a6c"],
    red: ["#f07a7a", "#c84a4a", "#9a3236", "#6a2026"], blue: ["#c8dcf4", "#7aa0d8", "#4a6aa8", "#2f4a78"],
    leather: ["#c08458", "#9a6038", "#704024", "#4a2816"], felt: ["#6e6680", "#4c465a", "#34303e", "#221e2a"],
    sepia: ["#efe2c4", "#c4ae86", "#86704e", "#4e3e2c"], skin: ["#ffdcc0", "#f5bc93", "#d98d74", "#9c5560"],
    ocean: ["#b4d8ee", "#7aa8d0", "#527ea8", "#34567a"], land: ["#f4e6b0", "#dcc68a", "#b09a5c", "#7a6a3a"],
    // rug wools
    rust: ["#e8946a", "#c8643e", "#9a4a32", "#6e3424"], mustard: ["#f8d47e", "#e2a854", "#b08040", "#7a5628"],
    indigo: ["#a0b4da", "#6f86ae", "#526890", "#36486a"], madder: ["#d27664", "#a84c3c", "#7c3428", "#4e2018"],
    wool: ["#fbf0d6", "#ecd9ae", "#c8b088", "#9a8460"], sage: ["#cce2a8", "#94b676", "#6e9658", "#4c6a3c"],
    rose: ["#fde0e6", "#eeaabc", "#cc7c94", "#94506a"], plum: ["#c890c0", "#a06a9a", "#7a4c78", "#523252"],
    brown: ["#b88e6c", "#8e664a", "#6a4a32", "#46301e"], night: ["#5e5870", "#423e52", "#2e2a3a", "#1e1c28"],
    navy: ["#7486b2", "#4e5e8c", "#36426a", "#232c48"], moss: ["#aac87e", "#7e9e58", "#5a7a40", "#3c562c"],
    calico: ["#a8c4ec", "#7898d0", "#5670a8", "#3c4e7c"], broom: ["#f4dc8a", "#d8b45e", "#b08c40", "#7a5e28"],
  };
  const LOOK3 = { id: "3d", k: 1, three: true, OUT: "#1d1630", pal: PAL3 };

  // ---------------------------------------------------------------------------------------------- shapes
  // a shape: { bb: [x0, y0, z0, x1, y1, z1] (local), g(x, y, z, k) → signed distance-ish (≤ 0 inside) }. k > 0 asks for
  // the soft version (rounded edges, smoothed creases) that the normals are taken from: the bevel on every edge.
  function Box(x0, x1, y0, y1, z0, z1, r = 0) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2, hm = min(hx, hy, hz);
    return { bb: [x0, y0, z0, x1, y1, z1], g(x, y, z, k) {
      const rr = min(hm * 0.95, r + k * 1.1), qx = abs(x - cx) - (hx - rr), qy = abs(y - cy) - (hy - rr), qz = abs(z - cz) - (hz - rr);
      return len3(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - rr;
    } };
  }
  // an upright turned / elliptic shape: radius rx (across), ry (deep), scaled along its height by prof(t), t 0 (z0) … 1 (z1)
  function Cyl(cx, cy, rx, ry, z0, z1, prof) {
    const big = max(rx, ry) * (prof ? 1.6 : 1);
    return { bb: [cx - big, cy - big * ry / rx, z0, cx + big, cy + big * ry / rx, z1], g(x, y, z, k) {
      const s = prof ? max(0.04, prof(clamp((z - z0) / (z1 - z0), 0, 1))) : 1, ax = rx * s, ay = ry * s;
      const e = sqrt(((x - cx) / ax) ** 2 + ((y - cy) / ay) ** 2), rad = (e - 1) * min(ax, ay);
      return smax(rad, smax(z0 - z, z - z1, k * 0.9), k * 0.9);
    } };
  }
  function Ell(cx, cy, cz, rx, ry, rz) {
    const m = min(rx, ry, rz);
    return { bb: [cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz], g(x, y, z) { return (sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2) - 1) * m; } };
  }
  // a rod (capsule) from a to b, radius r0 … r1
  function Rod(a, b, r0, r1 = r0) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L2 = dx * dx + dy * dy + dz * dz || 1e-6, R = max(r0, r1);
    return { bb: [min(a[0], b[0]) - R, min(a[1], b[1]) - R, min(a[2], b[2]) - R, max(a[0], b[0]) + R, max(a[1], b[1]) + R, max(a[2], b[2]) + R], g(x, y, z) {
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / L2, 0, 1);
      return len3(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t) - (r0 + (r1 - r0) * t);
    } };
  }
  // a ring (torus) of tube radius r round an ellipse Rx × Ry, lying in the plane across its axis ("z": flat, "y": facing
  // the front, "x": facing the side)
  function Torus(cx, cy, cz, Rx, Ry, r, axis = "z") {
    const ex = axis === "x" ? r : Rx, ey = axis === "y" ? r : axis === "x" ? Rx : Ry, ez = axis === "z" ? r : Ry;
    const bx = axis === "x" ? r : Rx + r, by = axis === "y" ? r : (axis === "x" ? Rx : Ry) + r, bz = axis === "z" ? r : Ry + r;
    return { bb: [cx - bx, cy - by, cz - bz, cx + bx, cy + by, cz + bz], g(x, y, z) {
      let a, b, c; const dx = x - cx, dy = y - cy, dz = z - cz;
      if (axis === "z") { a = dx; b = dy; c = dz; } else if (axis === "y") { a = dx; b = dz; c = dy; } else { a = dy; b = dz; c = dx; }
      const e = sqrt((a / Rx) ** 2 + (b / Ry) ** 2), d = (e - 1) * min(Rx, Ry);
      return sqrt(d * d + c * c) - r;
    } };
  }
  function Fn(bb, g) { return { bb, g }; }
  FH.shapes = { Box, Cyl, Ell, Rod, Torus, Fn };

  // ---------------------------------------------------------------------------------------------- the scene
  // o: { part (inner lines only between different parts), a (base light), grain: "x"|"y"|"z", seed, tex(x, y, z, n, P) →
  //      a light bias (number) | an exact colour ("#rrggbb") | { m: material, a } | null, cut: [shapes], clip: [shapes],
  //      d (detail weight for the 2D shrink), ink (outline colour; false: none), glow (unlit, unoutlined, casts no shadow),
  //      noShadow, flat (no normal shading: rugs, painted cloth) }
  function Scene() {
    const S = { prims: [], bills: [] };
    S.add = (shape, mat, o = {}) => {
      const cuts = o.cut || null, clips = o.clip || null;
      let g = shape.g;
      if (cuts || clips) g = (x, y, z, k) => {
        let f = shape.g(x, y, z, k);
        if (cuts) for (const c of cuts) f = smax(f, -c.g(x, y, z, k), k * 0.5);
        if (clips) for (const c of clips) f = smax(f, c.g(x, y, z, k), k * 0.5);
        return f;
      };
      const p = { bb: shape.bb, g, mat, o, id: S.prims.length };
      S.prims.push(p); return p;
    };
    S.box = (x0, x1, y0, y1, z0, z1, mat, o = {}) => S.add(Box(x0, x1, y0, y1, z0, z1, o.r || 0), mat, o);
    S.cyl = (cx, cy, r, z0, z1, mat, o = {}) => S.add(Cyl(cx, cy, r, o.ry ?? r, z0, z1, o.prof), mat, o);
    S.ell = (cx, cy, cz, rx, ry, rz, mat, o = {}) => S.add(Ell(cx, cy, cz, rx, ry, rz), mat, o);
    S.rod = (a, b, r, mat, o = {}) => S.add(Rod(a, b, r, o.r1 ?? r), mat, o);
    S.torus = (cx, cy, cz, R, r, axis, mat, o = {}) => S.add(Torus(cx, cy, cz, R, o.R2 ?? R, r, axis), mat, o);
    S.fn = (bb, g, mat, o = {}) => S.add(Fn(bb, g), mat, o);
    // a hollow turned vessel (open at the top): wall t, floor f
    S.vessel = (cx, cy, r, z0, z1, mat, o = {}) => {
      const t = o.t ?? 1, ry = o.ry ?? r, prof = o.prof;
      const inner = Cyl(cx, cy, r - t, ry - t, z0 + (o.f ?? t), z1 + 2, prof ? (u) => prof(u) - 0 : null);
      // (the inner profile follows the outer: scale it so the wall stays t thick)
      if (prof) inner.g = (x, y, z, k) => { const s = max(0.04, prof(clamp((z - z0) / (z1 - z0), 0, 1))), ax = max(0.3, r * s - t), ay = max(0.3, ry * s - t); const e = sqrt(((x - cx) / ax) ** 2 + ((y - cy) / ay) ** 2); return smax((e - 1) * min(ax, ay), z0 + (o.f ?? t) - z, k * 0.9); };
      return S.add(Cyl(cx, cy, r, ry, z0, z1, prof), mat, Object.assign({}, o, { cut: [inner].concat(o.cut || []) }));
    };
    // a turned shape along x or y (logs, rods, rolling pins, beams, pot bodies hung on a wall): radius r (and r2 for the other
    // axis), from a0 to a1 along the axis through (c1, c2) (x-axis: c1 = y, c2 = z; y-axis: c1 = x, c2 = z)
    S.cylX = (y, z, r, x0, x1, mat, o = {}) => { const r2 = o.r2 ?? r, prof = o.prof; return S.fn([x0, y - r * 1.6, z - r2 * 1.6, x1, y + r * 1.6, z + r2 * 1.6], (px, py, pz, k) => { const s = prof ? max(0.04, prof(clamp((px - x0) / (x1 - x0), 0, 1))) : 1, e = sqrt(((py - y) / (r * s)) ** 2 + ((pz - z) / (r2 * s)) ** 2); return smax((e - 1) * min(r, r2) * s, smax(x0 - px, px - x1, k * 0.9), k * 0.9); }, mat, o); };
    S.cylY = (x, z, r, y0, y1, mat, o = {}) => { const r2 = o.r2 ?? r, prof = o.prof; return S.fn([x - r * 1.6, y0, z - r2 * 1.6, x + r * 1.6, y1, z + r2 * 1.6], (px, py, pz, k) => { const s = prof ? max(0.04, prof(clamp((py - y0) / (y1 - y0), 0, 1))) : 1, e = sqrt(((px - x) / (r * s)) ** 2 + ((pz - z) / (r2 * s)) ** 2); return smax((e - 1) * min(r, r2) * s, smax(y0 - py, py - y1, k * 0.9), k * 0.9); }, mat, o); };
    // a shape turned by ang (radians) about an axis ("x" | "y" | "z") through pivot: hinged lids and doors, tilted boards
    S.turned = (shape, axis, pv, ang) => {
      const c = cos(ang), s = sin(ang);
      const inv = (x, y, z) => { let a = x - pv[0], b = y - pv[1], d = z - pv[2]; if (axis === "x") { const b2 = b * c + d * s, d2 = -b * s + d * c; b = b2; d = d2; } else if (axis === "y") { const a2 = a * c - d * s, d2 = a * s + d * c; a = a2; d = d2; } else { const a2 = a * c + b * s, b2 = -a * s + b * c; a = a2; b = b2; } return [a + pv[0], b + pv[1], d + pv[2]]; };
      const fwd = (x, y, z) => { let a = x - pv[0], b = y - pv[1], d = z - pv[2]; if (axis === "x") { const b2 = b * c - d * s, d2 = b * s + d * c; b = b2; d = d2; } else if (axis === "y") { const a2 = a * c + d * s, d2 = -a * s + d * c; a = a2; d = d2; } else { const a2 = a * c - b * s, b2 = a * s + b * c; a = a2; b = b2; } return [a + pv[0], b + pv[1], d + pv[2]]; };
      const [x0, y0, z0, x1, y1, z1] = shape.bb, pts = [];
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) pts.push(fwd(x, y, z));
      const bb = [0, 1, 2].map((q) => min(...pts.map((p) => p[q]))).concat([0, 1, 2].map((q) => max(...pts.map((p) => p[q]))));
      return { bb, g: (x, y, z, k) => { const p = inv(x, y, z); return shape.g(p[0], p[1], p[2], k); } };
    };
    // a billboard: a flat glowing picture (flames, sparks) standing at a point, fn(u, v) → colour | null (u across from
    // its middle, v up from its foot, whole px)
    S.bill = (x, y, z, w, h, fn, o = {}) => { S.bills.push({ x, y, z, w, h, fn, o }); };
    return S;
  }

  // ---------------------------------------------------------------------------------------------- the rotations
  // local (x, y) → world, about the footprint's middle, the turned footprint's front edge back on y = 0
  function rotor(rot, w, d) {
    // (the corner turn, "SE": the front faces the room diagonally — a corner fireplace in a room's back-left corner; its
    // back runs from the left wall to the back wall at 45°. The anchor is the front corner of the turned footprint)
    if (rot === "SE") {
      const s = Math.SQRT1_2, D2 = s * (w + d);
      return { toW: (x, y) => { const b = y + d / 2; return [s * (x + b), s * (b - x) - D2 / 2]; },
        toL: (X, Y) => { const b2 = Y + D2 / 2; return [s * (X - b2), s * (X + b2) - d / 2]; },
        vecW: (x, y) => [s * (x + y), s * (y - x)], fw: D2, fd: D2 };
    }
    // (P5) the other diagonals (and any yaw): the registry v2's turn about the footprint's middle, the turned footprint's
    // front edge back on y = 0 (SE above is the same turn, kept as it was)
    if (!["S", "E", "N", "W"].includes(rot) && I.turn) {
      const t = I.turn(rot), F = I.footAt({ w, d }, rot);
      return { toW: (x, y) => { const p = t.f(x, y + d / 2); return [p[0], p[1] - F.d / 2]; }, toL: (X, Y) => { const p = t.i(X, Y + F.d / 2); return [p[0], p[1] - d / 2]; }, vecW: t.f, fw: F.w, fd: F.d };
    }
    const dw = rot === "E" || rot === "W" ? w : d;
    const toW = (x, y) => { const a = x, b = y + d / 2; let X, Y; if (rot === "N") { X = -a; Y = -b; } else if (rot === "E") { X = b; Y = -a; } else if (rot === "W") { X = -b; Y = a; } else { X = a; Y = b; } return [X, Y - dw / 2]; };
    const toL = (X, Y) => { const a = X, b = Y + dw / 2; let x, y; if (rot === "N") { x = -a; y = -b; } else if (rot === "E") { x = -b; y = a; } else if (rot === "W") { x = b; y = -a; } else { x = a; y = b; } return [x, y - d / 2]; };
    const vecW = (x, y) => (rot === "N" ? [-x, -y] : rot === "E" ? [y, -x] : rot === "W" ? [-y, x] : [x, y]);
    return { toW, toL, vecW, fw: dw === d ? w : d, fd: dw };
  }

  // ---------------------------------------------------------------------------------------------- colour
  const hexCache = new Map();
  function col(c) {
    let v = hexCache.get(c);
    if (v === undefined) { const h = c.replace("#", ""); v = ((255 << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0; hexCache.set(c, v); }
    return v;
  }

  // ---------------------------------------------------------------------------------------------- the renderer
  // → the raw picture at 1 art px per world px: per pixel the colour, the prim, its part, depth (toward the camera), the
  // ramp + tone (for the clean-up), glow, detail weight; plus the screen origin (sx0, sy0) of pixel (0, 0)
  const LX = -0.55, LY = 0.42, LZ = 0.86;              // toward the light (for cast shadows): up, left, a little toward us
  // sc (P5): the scale — the voxels are 1/sc world px, so a scaled piece is re-rendered, never resampled (the flames, which
  // are pixel billboards, step up nearest-neighbour)
  function render(piece, state, rot, look, sc) {
    sc = sc || 1;
    const S = Scene(), R0 = rotor(rot, piece.w, piece.d);
    const R = sc === 1 ? R0 : { toW: (x, y) => { const p = R0.toW(x, y); return [p[0] * sc, p[1] * sc]; }, toL: (X, Y) => R0.toL(X / sc, Y / sc), vecW: R0.vecW, fw: R0.fw, fd: R0.fd };
    const zs = (z) => z / sc, ks = 1 / Math.max(1, sc), slack = 0.16 / sc;
    const ctx = { rot, state, look, three: look.three, frame: frameOf(state) };
    piece.build(S, state, ctx);
    const prims = S.prims;
    // the grid's extent (world)
    let X0 = 1e9, Y0 = 1e9, Z0 = 1e9, X1 = -1e9, Y1 = -1e9, Z1 = -1e9;
    const wbb = prims.map((p) => {
      const [a, b, c, d, e, f] = p.bb, pts = [R.toW(a, b), R.toW(d, b), R.toW(a, e), R.toW(d, e)];
      const bx0 = floor(min(...pts.map((q) => q[0]))) - 1, bx1 = ceil(max(...pts.map((q) => q[0]))) + 1, by0 = floor(min(...pts.map((q) => q[1]))) - 1, by1 = ceil(max(...pts.map((q) => q[1]))) + 1;
      const bz0 = floor(c * sc) - 1, bz1 = ceil(f * sc) + 1;
      X0 = min(X0, bx0); X1 = max(X1, bx1); Y0 = min(Y0, by0); Y1 = max(Y1, by1); Z0 = min(Z0, bz0); Z1 = max(Z1, bz1);
      return [bx0, by0, bz0, bx1, by1, bz1];
    });
    if (!prims.length) { X0 = Y0 = Z0 = 0; X1 = Y1 = Z1 = 1; }
    for (const b of S.bills) { const w = R.toW(b.x, b.y); X0 = min(X0, floor(w[0] - (b.w * sc) / 2) - 1); X1 = max(X1, ceil(w[0] + (b.w * sc) / 2) + 1); Z1 = max(Z1, ceil((b.z + b.h) * sc) + 1); Y0 = min(Y0, floor(w[1]) - 1); Y1 = max(Y1, ceil(w[1]) + 1); }
    Z0 = max(Z0, 0);
    const NX = X1 - X0, NY = Y1 - Y0, NZ = Z1 - Z0, grid = new Uint16Array(NX * NY * NZ);
    const gi = (x, y, z) => ((z - Z0) * NY + (y - Y0)) * NX + (x - X0);
    for (let n = 0; n < prims.length; n++) {
      const p = prims[n], [bx0, by0, bz0, bx1, by1, bz1] = wbb[n];
      for (let z = max(bz0, Z0); z < min(bz1, Z1); z++) for (let y = max(by0, Y0); y < min(by1, Y1); y++) for (let x = max(bx0, X0); x < min(bx1, X1); x++) {
        const l = R.toL(x + 0.5, y + 0.5);
        if (p.g(l[0], l[1], zs(z + 0.5), 0) <= slack) grid[gi(x, y, z)] = n + 1;   // (a hair of slack: thin rods between pixel centres still show)
      }
    }
    const solid = (x, y, z) => (x < X0 || y < Y0 || z < Z0 || x >= X1 || y >= Y1 || z >= Z1 ? 0 : grid[gi(x, y, z)]);
    // the screen: sx = x, sy = y − z
    const sx0 = X0, sy0 = Y0 - Z1 - 1, W = NX, H = (Y1 - Z0) - sy0 + 1;
    const N = W * H, pPrim = new Int32Array(N).fill(-1), pDep = new Float32Array(N), pCol = new Uint32Array(N), pRamp = new Int16Array(N).fill(-1), pT = new Int8Array(N), pGlow = new Uint8Array(N), pW = new Float32Array(N);
    const ramps = [], rampIx = new Map();
    const rampOf = (m) => { const key = typeof m === "string" ? m : m.join(","); let i = rampIx.get(key); if (i === undefined) { i = ramps.length; ramps.push((typeof m === "string" ? look.pal[m] || PAL3[m] : m) || PAL3.oak); rampIx.set(key, i); } return i; };
    const tone = (a, X, Y) => { if (look.three) { a += ((X + Y) & 1) ? 0.035 : -0.035; return a > 0.72 ? 0 : a > 0.4 ? 1 : a > 0.13 ? 2 : 3; } return a > 0.76 ? 0 : a > 0.36 ? 1 : a > 0.1 ? 2 : 3; };
    const LN = sqrt(LX * LX + LY * LY + LZ * LZ), lx = LX / LN, ly = LY / LN, lz = LZ / LN;
    for (let X = 0; X < W; X++) for (let Y = 0; Y < H; Y++) {
      const x = X + sx0, row = Y + sy0;
      let hit = 0, face = 0, wy = 0, wz = 0;
      for (let z = Z1 - 1; z >= Z0; z--) {
        let v = solid(x, row + 1 + z, z); if (v) { hit = v; face = 1; wy = row + 1 + z; wz = z; break; }
        v = solid(x, row + z, z); if (v) { hit = v; face = 2; wy = row + z; wz = z; break; }
      }
      if (!hit) continue;
      const p = prims[hit - 1], o = p.o, i = Y * W + X;
      // the surface point (world), its local twin, the normal (the soft field's gradient, local → world)
      const px = x + 0.5, py = face === 1 ? wy + 0.5 : wy + 1, pz = face === 1 ? wz + 1 : wz + 0.5;
      const l = R.toL(px, py), lzp = zs(pz), h = 0.6 * ks;
      let gx = p.g(l[0] + h, l[1], lzp, ks) - p.g(l[0] - h, l[1], lzp, ks), gy = p.g(l[0], l[1] + h, lzp, ks) - p.g(l[0], l[1] - h, lzp, ks), gz = p.g(l[0], l[1], lzp + h, ks) - p.g(l[0], l[1], lzp - h, ks);
      let gl = len3(gx, gy, gz);
      let nl;
      if (gl < 1e-4) { const back = invVec(rot, 0, face === 1 ? 0 : 1); nl = [back[0], back[1], face === 1 ? 1 : 0]; }
      else nl = [gx / gl, gy / gl, gz / gl];
      const nw2 = R.vecW(nl[0], nl[1]), nx = nw2[0], ny = nw2[1], nz = nl[2];
      pPrim[i] = hit - 1; pDep[i] = wy + wz + (face === 1 ? 1 : 0); pW[i] = o.d || 1;
      let mat = p.mat, a = o.a ?? 0.5, exact = null;
      if (o.glow) { a = 0.9; pGlow[i] = 1; }
      else if (!o.flat) a += -0.38 * nx + 0.33 * nz + 0.04 * ny;
      else a += face === 1 ? 0.12 : -0.05;
      // wood grain along the board
      if (o.grain) {
        const ax = o.grain, al = ax === "x" ? l[0] : ax === "y" ? l[1] : lzp;
        const an = abs(nl[0]) > 0.6 ? "x" : abs(nl[1]) > 0.6 ? "y" : "z";
        const others = ["x", "y", "z"].filter((q) => q !== ax && q !== an), ac = others.length ? (others[0] === "x" ? l[0] : others[0] === "y" ? l[1] : lzp) : 0, sd = o.seed ?? p.id * 3.7 + 1;
        if (look.three) { const wave = sin(al * 0.23 + ac * 1.7 + sd) + sin(al * 0.071 + sd * 2); if (abs(wave) < 0.18) a -= 0.24; else if (wave > 1.38) a += 0.2; }
        else if (hash(floor(al / 5) + sd * 13, floor(ac) + sd) > 0.86 && floor(al) % 5 < 3) a -= 0.26;
      }
      if (o.tex) {
        const t = o.tex(l[0], l[1], lzp, nl, ctx);
        if (typeof t === "number") a += t;
        else if (typeof t === "string") exact = t;
        else if (t) { if (t.m) mat = t.m; if (t.a != null) a += t.a; if (t.c) exact = t.c; if (t.d) pW[i] = t.d; if (t.glow) { pGlow[i] = 1; a = 0.9 + (t.a || 0); } }
      }
      // a cast shadow (bowls, fireboxes, under shelves)
      if (!o.glow && !pGlow[i] && !o.noShadow) {
        let qx = px + nx * 0.9, qy = py + ny * 0.9, qz = pz + nz * 0.9;
        for (let s = 0, sn = sc === 1 ? 18 : Math.min(60, Math.round(18 * sc)); s < sn; s++) {
          qx += lx * 0.8; qy += ly * 0.8; qz += lz * 0.8;
          const v = solid(floor(qx), floor(qy), floor(qz));
          if (v && !prims[v - 1].o.glow && !prims[v - 1].o.noCast) { a -= 0.24; break; }
        }
      }
      if (exact) { pCol[i] = col(exact); pT[i] = -1; }
      else { const ri = rampOf(mat), t = tone(a, X, Y), Rr = ramps[ri];
        // (TEX: a textured ramp, shared/texmap.js: the texel on this surface point, box-mapped by the model's own coordinates)
        if (Rr.tex && V.TexMap) { const q = V.TexMap.uv(Rr, l[0], l[1], lzp, nl[0], nl[1], nl[2], rot); pCol[i] = V.TexMap.texel(Rr, t, q[0], q[1], sc * (look.three ? 1 : 0.6), look.three); pT[i] = -1; }
        else { pRamp[i] = ri; pT[i] = t; pCol[i] = col(ramps[ri][t]); } }
    }
    // the billboards (flames), in front of whatever they stand before
    for (const b of S.bills) {
      if (b.o.rots && !b.o.rots.includes(rot)) continue;
      const w = R.toW(b.x, b.y), sx = floor(w[0]) - sx0, sy = floor(w[1] - b.z * sc) - sy0, dep = w[1] + (b.z + (b.o.bias ?? 1.5)) * sc, bw = b.w * sc, bh = b.h * sc;
      for (let v = 0; v < bh; v++) for (let u = -floor(bw / 2); u < ceil(bw / 2); u++) {
        const X = sx + u, Y = sy - v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const c = sc === 1 ? b.fn(u, v) : b.fn(floor(u / sc), floor(v / sc)); if (!c) continue;
        const i = Y * W + X; if (pPrim[i] >= 0 && pDep[i] > dep && !b.o.over) continue;
        pPrim[i] = 9999; pDep[i] = dep; pCol[i] = col(c); pT[i] = -1; pRamp[i] = -1; pGlow[i] = b.o.glow === false ? 0 : 1; pW[i] = b.o.d ?? 2.6;
      }
    }
    // the anchor: world (0, 0, 0) → screen
    return { W, H, sx0, sy0, ax: -sx0, ay: -sy0, prims, pPrim, pDep, pCol, pRamp, pT, pGlow, pW, ramps, foot: { w: R.fw, d: R.fd }, sc };
  }
  function invVec(rot, x, y) { if (rot !== "SE" && !["S", "E", "N", "W"].includes(rot) && I.turn) return I.turn(rot).i(x, y); if (rot === "SE") return [Math.SQRT1_2 * (x - y), Math.SQRT1_2 * (x + y)]; return rot === "N" ? [-x, -y] : rot === "E" ? [-y, x] : rot === "W" ? [y, -x] : [x, y]; }
  function frameOf(state) { const m = /(\d+)$/.exec(String(state)); return m ? +m[1] : 0; }

  // ---------------------------------------------------------------------------------------------- finishing (3D look)
  // tone clean-up (no lone speckles), inner lines, the outline; cropped to what's painted (+1 for the outline)
  function partOf(raw, i) { const n = raw.pPrim[i]; if (n < 0) return -1; if (n === 9999) return -2; const p = raw.prims[n]; return p.o.part ?? n; }
  function finish3(raw, look) {
    const { W, H, pPrim, pDep, pCol, pRamp, pT, pGlow, ramps } = raw;
    // tone denoise (one pass)
    const t2 = pT.slice();
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (pPrim[i] < 0 || pRamp[i] < 0) continue;
      const cnt = [0, 0, 0, 0]; let n = 0;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (pPrim[j] === pPrim[i] && pRamp[j] === pRamp[i] && pT[j] >= 0) { cnt[pT[j]]++; n++; }
      if (n >= 3 && !cnt[pT[i]]) { let k = 0; for (let q = 1; q < 4; q++) if (cnt[q] > cnt[k]) k = q; t2[i] = k; }
    }
    for (let i = 0; i < W * H; i++) if (pRamp[i] >= 0 && t2[i] !== pT[i]) { pT[i] = t2[i]; pCol[i] = col(ramps[pRamp[i]][t2[i]]); }
    return outline(raw, look, W, H, pPrim, pDep, pCol, pGlow, 1.6);
  }
  // inner lines + the outer outline on a (possibly shrunk) picture; returns the cropped canvas and the anchor
  function outline(raw, look, W, H, pPrim, pDep, pCol, pGlow, thr, partFn) {
    const N = W * H, out = pCol.slice(), part = new Int32Array(N);
    for (let i = 0; i < N; i++) part[i] = partFn ? partFn(i) : partOf(raw, i);
    const deep = (i) => { const n = pPrim[i]; if (n < 0 || n === 9999) return null; const p = raw.prims[n]; const R = typeof p.mat === "string" ? look.pal[p.mat] || PAL3[p.mat] : p.mat; return R ? R[3] : null; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (pPrim[i] < 0 || pGlow[i]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X; if (pPrim[j] < 0 || pGlow[j]) continue;
        const dd = pDep[j] - pDep[i];
        if ((part[j] !== part[i] && dd >= thr * (raw.sc || 1)) || dd >= 6 * (raw.sc || 1)) { const c = deep(i); if (c) out[i] = col(c); break; }
      }
    }
    const OUT = col(look.OUT);
    const inkOf = (j) => { const n = pPrim[j]; if (n < 0 || n === 9999) return OUT; const o = raw.prims[n].o; return o.ink === false ? 0 : o.ink ? col(o.ink) : OUT; };
    const fin = out.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (pPrim[i] >= 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X; if (pPrim[j] < 0 || pGlow[j]) continue;
        const c = inkOf(j); if (c) { fin[i] = c; break; }
      }
    }
    // crop to what's painted
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fin[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { x0 = y0 = 0; x1 = y1 = 0; }
    return { fin, W, H, x0, y0, x1, y1 };
  }
  function toCanvas(F) {
    const w = F.x1 - F.x0 + 1, h = F.y1 - F.y0 + 1, px = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px[y * w + x] = F.fin[(y + F.y0) * F.W + x + F.x0];
    const c = root.document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"), id = g.createImageData(w, h); new Uint32Array(id.data.buffer).set(px); g.putImageData(id, 0, 0);
    return c;
  }

  // ---------------------------------------------------------------------------------------------- pieces
  const PIECES = {};
  const ROTS = ["S", "E", "N", "W"];
  // def(name, meta, build(S, state, ctx)) — meta: { cat, label, w, d (footprint, even), states, against, mount, z, surface,
  //   seat, interact, mirrorEW, anim, solid: false (walk-through: rugs, wall and overhead pieces) }
  let CAPTURE = null;   // (P5: a parametric family re-run at another size hands its build back instead of registering)
  function def(name, meta, build) { if (CAPTURE) { CAPTURE.build = build; CAPTURE.meta = meta; return; } PIECES[name] = Object.assign({ name, build, states: ["default"], against: "free", mount: "floor" }, meta, { build }); }
  // a parametric piece: remake(w, d) re-runs its family's maker at that size; ranges from its own size
  function sized(name, axes, make) {
    const pc = PIECES[name]; if (!pc) return;
    const q = (def, a, b) => ({ def, min: Math.round(def * a), max: Math.round(def * b), step: 1 });
    pc.params = {}; if (axes.includes("w")) pc.params.w = q(pc.w, 0.5, 2.5); if (axes.includes("d")) pc.params.d = q(pc.d, 0.5, 2.5);
    pc.remake = (w, d) => { CAPTURE = {}; try { make(w, d); return CAPTURE.build; } finally { CAPTURE = null; } };
  }
  FH.def = def;

  // the sprite for one look → the painter's output
  // (P5) sc: the scale (re-rendered); params { w, d } for the parametric families (rugs)
  function paint(name, state, rot, look, finisher, sc, params) {
    let pc = PIECES[name]; if (!pc) return null;
    sc = sc || 1;
    if (params && pc.remake && pc.params) {
      const g = (k) => { const r = pc.params[k]; return r && params[k] != null && isFinite(+params[k]) ? Math.max(r.min, Math.min(r.max, Math.round(+params[k]))) : null; };
      let w = g("w") ?? pc.w, d = g("d") ?? (pc.params.d ? pc.d : pc.params.w && pc.w === pc.d ? w : pc.d);
      if (w !== pc.w || d !== pc.d) pc = Object.assign({}, pc, { w, d, build: pc.remake(w, d) });
    }
    let raw = render(pc, state, rot, look, sc);
    if (pc.only) raw = pc.only(raw);
    const F = (finisher || finish3)(raw, look);
    const c = toCanvas(F), k = F.k || 1;
    const ax = F.ax ?? raw.ax, ay = F.ay ?? raw.ay;
    const out = { c, ax: ax - F.x0, ay: ay - F.y0, k, foot: sc === 1 ? raw.foot : { w: raw.foot.w * sc, d: raw.foot.d * sc } };
    out.anchor = { x: out.ax, y: out.ay };
    const fw = out.foot.w, fd = out.foot.d, noSolid = pc.solid === false || pc.mount === "wall" || pc.mount === "overhead" || pc.mount === "flat" || pc.mount === "table" || pc.mount === "overlay";
    out.solid = noSolid ? null : { x0: -fw / 2, y0: -fd, x1: fw / 2, y1: 0 };
    if (!noSolid && I.turn && I.footPoly && I.turn(rot).diag && rot !== "SE") out.solidPoly = I.footPoly({ w: pc.w * sc, d: pc.d * sc }, rot);
    if (pc.seat) { const q = seatOf(pc, rot); out.seatAt = q && sc !== 1 ? { x: q.x * sc, y: q.y * sc, z: q.z * sc } : q; }
    return out;
  }
  // a seat for a rotation the piece doesn't list: its S seat turned with the piece
  function seatOf(pc, rot) {
    if (pc.seat[rot]) return pc.seat[rot];
    const s = pc.seat.S; if (!s) return null;
    const p = rotor(rot, pc.w, pc.d).toW(s.x, s.y); return { x: Math.round(p[0] * 100) / 100, y: Math.round(p[1] * 100) / 100, z: s.z };
  }
  FH.render = render; FH.finish3 = finish3; FH.outline = outline; FH.toCanvas = toCanvas; FH.paint = paint; FH.col = col; FH.partOf = partOf;
  FH.PIECES = PIECES; FH.PAL3 = PAL3; FH.LOOK3 = LOOK3; FH.ROTS = ROTS;
  FH.names = () => Object.keys(PIECES);
  // a clock's face in every view that shows it (the game draws the running hands over it: shared/village-building-run.js
  // clockHands): meta.clockFace.at[rot] = { dx, dy (the face's middle in screen px from the sprite's anchor at scale 1),
  // ax, ay (the dial's across axis on screen: a turned face is foreshortened) } for S and the views turned toward us
  function clockViews(cf, w, d) {
    if (!I.turn || !I.toAnchor || !I.ROTS8) return cf;
    const at = {}, rots = [], r2 = (v) => Math.round(v * 100) / 100 + 0;
    for (const rot of I.ROTS8) {
      const t = I.turn(rot); if (t.f(0, 1)[1] < 0.3) continue;   // (the face turned away or edge-on: no hands)
      const p = I.toAnchor({ w, d }, rot, cf.x, cf.y + d / 2, cf.z), ax = t.f(1, 0);
      at[rot] = { dx: r2(p.x), dy: r2(p.y - p.z), ax: r2(ax[0]), ay: r2(ax[1]) }; rots.push(rot);
    }
    return Object.assign(cf, { at, rots });
  }
  FH.clockViews = clockViews;
  function metaOf(name) {
    const p = PIECES[name], m = { cat: p.cat, group: "Library: " + p.cat, label: p.label, rots: (I.ROTS8 || ROTS.concat("SE")).slice(), states: p.states.slice(), foot: { w: p.w, d: p.d },
      against: p.against, mount: p.mount, era: "1890s", lib: "home" };
    for (const k of ["z", "surface", "seat", "interact", "mirrorEW", "anim", "on", "frames", "fps", "clockFace"]) if (p[k] != null) m[k] = p[k];
    if (p.seat) { m.seat = {}; for (const r of m.rots) m.seat[r] = seatOf(p, r); }
    // (registry v2) re-rendered at any scale, recoloured by region, the rugs sized
    m.caps = { scale: "model", pal: true, params: Boolean(p.params) };
    if (p.params) m.params = p.params;
    if (I.defineRegions) I.defineRegions(m, () => discover(name));
    return m;
  }
  // the colour regions: what a piece paints with (a quick half-size render of each state, front and back, through a
  // recording palette)
  function discover(name) {
    const pc = PIECES[name], rec = {}, L = Object.assign({}, LOOK3, { pal: I.recorder(Object.assign({}, PAL3), rec) });
    for (const st of pc.states.slice(0, 6)) for (const r of ["S", "N"]) render(pc, st, r, L, 0.5);
    return rec;
  }
  FH.discover = discover;
  FH.metaOf = metaOf;

  // ---------------------------------------------------------------------------------------------- texture helpers
  // a 3 × 5 pixel font (the samplers, the flour bin's stencil)
  const FONT = {
    A: [".1.", "1.1", "111", "1.1", "1.1"], B: ["11.", "1.1", "11.", "1.1", "11."], C: [".11", "1..", "1..", "1..", ".11"], D: ["11.", "1.1", "1.1", "1.1", "11."],
    E: ["111", "1..", "11.", "1..", "111"], F: ["111", "1..", "11.", "1..", "1.."], G: [".11", "1..", "1.1", "1.1", ".11"], H: ["1.1", "1.1", "111", "1.1", "1.1"],
    I: ["111", ".1.", ".1.", ".1.", "111"], J: ["..1", "..1", "..1", "1.1", ".1."], K: ["1.1", "1.1", "11.", "1.1", "1.1"], L: ["1..", "1..", "1..", "1..", "111"],
    M: ["1.1", "111", "111", "1.1", "1.1"], N: ["11.", "1.1", "1.1", "1.1", "1.1"], O: [".1.", "1.1", "1.1", "1.1", ".1."], P: ["11.", "1.1", "11.", "1..", "1.."],
    Q: [".1.", "1.1", "1.1", "11.", ".11"], R: ["11.", "1.1", "11.", "1.1", "1.1"], S: [".11", "1..", ".1.", "..1", "11."], T: ["111", ".1.", ".1.", ".1.", ".1."],
    U: ["1.1", "1.1", "1.1", "1.1", "111"], V: ["1.1", "1.1", "1.1", "1.1", ".1."], W: ["1.1", "1.1", "111", "111", "1.1"], X: ["1.1", "1.1", ".1.", "1.1", "1.1"],
    Y: ["1.1", "1.1", ".1.", ".1.", ".1."], Z: ["111", "..1", ".1.", "1..", "111"],
    0: ["111", "1.1", "1.1", "1.1", "111"], 1: [".1.", "11.", ".1.", ".1.", "111"], 2: ["11.", "..1", ".1.", "1..", "111"], 3: ["11.", "..1", ".1.", "..1", "11."],
    4: ["1.1", "1.1", "111", "..1", "..1"], 5: ["111", "1..", "11.", "..1", "11."], 6: [".11", "1..", "111", "1.1", "111"], 7: ["111", "..1", ".1.", ".1.", ".1."],
    8: ["111", "1.1", "111", "1.1", "111"], 9: ["111", "1.1", "111", "..1", "11."], "♥": ["1.1", "111", "111", ".1.", "..."],
  };
  // is pixel (u, v) (whole px from the text's top-left) inked in string s (4 px per letter)?
  function textInk(s, u, v) { u = floor(u); v = floor(v); if (v < 0 || v > 4 || u < 0) return false; const ci = floor(u / 4), cx = u % 4; if (ci >= s.length || cx > 2) return false; const g = FONT[s[ci]]; return !!(g && g[v][cx] === "1"); }
  FH.textInk = textInk;

  // ---------------------------------------------------------------------------------------------- flames
  // a candle / lamp flame, frame f (0–3): a teardrop with a white-gold heart, swaying a pixel
  function flameFn(f, big) {
    const sway = [0, 1, 0, -1][f & 3], tall = big ? [7, 8, 7, 8][f & 3] : [5, 6, 5, 6][f & 3];
    return (u, v) => {
      if (v >= tall) return null;
      const t = v / tall, cx = sway * t * t, wdt = (big ? 1.9 : 1.3) * sin(PI * min(1, (t + 0.18) / 1.0)) * (1 - t * 0.35);
      const d = abs(u + 0.5 - 0.5 - cx);
      if (d > wdt + 0.15) return null;
      if (v === 0 && abs(u) > 0) return null;
      const core = d < wdt * 0.5 && t < 0.6;
      return core ? (t < 0.25 ? "#ffffff" : "#fff2a0") : t > 0.7 ? "#ff8a2a" : d > wdt * 0.75 ? "#ffb03a" : "#ffd24a";
    };
  }
  FH.flameFn = flameFn;

  // =========================================================================================================== WASHROOM
  // the clawfoot tub: a roll-rim cast-iron tub, white enamel inside, painted out (sage) on the outside, on four brass claw
  // feet; nickel taps at the foot end (left), a scrub brush and soap on the rim. filled: bathwater with suds.
  def("tub_clawfoot", { cat: "Washroom", label: "Clawfoot tub", w: 46, d: 22, states: ["empty", "filled"], interact: { label: "Take a bath" }, mirrorEW: false }, (S, st) => {
    const cy = -11, rx = 22, ry = 10.5, z0 = 4, z1 = 19;
    const outer = (x, y, z, k) => { const t = clamp((z - z0) / (z1 - z0), 0, 1), s = 0.86 + 0.14 * sqrt(t), e = sqrt(((x) / (rx * s)) ** 4 + ((y - cy) / (ry * s)) ** 4) ** 0.5; return smax((e - 1) * ry * s, smax(z0 - z, z - z1, k * 0.9), k * 0.9); };
    const inner = (x, y, z, k) => { const t = clamp((z - z0) / (z1 - z0), 0, 1), s = 0.86 + 0.14 * sqrt(t), e = sqrt(((x) / (rx * s - 1.6)) ** 4 + ((y - cy) / (ry * s - 1.6)) ** 4) ** 0.5; return smax((e - 1) * (ry * s - 1.6), z0 + 2.5 - z, k * 0.9); };
    S.fn([-rx - 1, cy - ry - 1, z0, rx + 1, cy + ry + 1, z1 + 1], (x, y, z, k) => smax(outer(x, y, z, k), -inner(x, y, z, k), k * 0.6), "paintGreen", { part: "tub",
      tex: (x, y, z) => (inner(x, y, z, 0) < 0.9 || z > z1 - 1.2 ? { m: "enamel", a: z > z1 - 1.2 ? 0.25 : 0 } : null) });
    // the roll rim
    S.torus(0, cy, z1 - 0.2, rx - 0.6, 1.4, "z", "enamel", { R2: ry - 0.6, part: "tub", noCast: true });
    if (st === "filled") S.fn([-rx, cy - ry, z0, rx, cy + ry, z1 - 3], (x, y, z) => smax(inner(x, y, z, 0) - 0.4, z - (z1 - 3.5), 0), "water", { part: "water", flat: true, a: 0.62,
      tex: (x, y) => { const n = hash(floor(x / 2), floor(y / 1.5)); return n > 0.9 ? "#ffffff" : n > 0.84 ? { m: "water", a: 0.3 } : null; } });
    // the claw feet (brass), the taps and the waste
    for (const fx of [-15, 15]) for (const fy of [cy - 6, cy + 6]) { S.ell(fx, fy, 2.6, 2, 2, 2.4, "brass", { part: "foot" + fx + fy }); S.rod([fx, fy, 2.5], [fx * 0.93, fy + (fy - cy) * -0.2, 5.5], 1.3, "brass", { part: "foot" + fx + fy }); }
    S.rod([-rx + 1, cy - 2, z1], [-rx + 1, cy - 2, z1 + 5], 0.8, "nickel", { part: "tap", d: 2 }); S.rod([-rx + 1, cy - 2, z1 + 5], [-rx + 4, cy - 2, z1 + 4], 0.8, "nickel", { part: "tap", d: 2 });
    S.rod([-rx + 1, cy + 2.5, z1], [-rx + 1, cy + 2.5, z1 + 4], 0.8, "nickel", { part: "tap2", d: 2 }); S.ell(-rx + 1, cy - 2, z1 + 5.6, 1.4, 1.4, 0.8, "china", { part: "tap", d: 2 }); S.ell(-rx + 1, cy + 2.5, z1 + 4.6, 1.4, 1.4, 0.8, "china", { part: "tap2", d: 2 });
    // soap and a brush on the rim at the head end
    S.box(16, 20, cy - 9, cy - 6.5, z1 + 1, z1 + 2.5, "butter", { part: "soap", d: 2, r: 0.4 });
    S.box(11, 17, cy + 7, cy + 9.5, z1 + 1, z1 + 2.5, "oak", { part: "brush", d: 2 }); S.box(11.5, 16.5, cy + 7.3, cy + 9.2, z1 + 0.2, z1 + 1, "wicker", { part: "brush" });
  });

  // the hip bath: a painted tin bath with a high sloping back to lean on (cream inside, green outside, a gilt line round the rim)
  def("hip_bath", { cat: "Washroom", label: "Hip bath (tin)", w: 22, d: 24, states: ["empty", "filled"], interact: { label: "Take a bath" }, mirrorEW: true }, (S, st) => {
    const cy = -12, rx = 10, ry = 11.5;
    const top = (y) => 9 + 9 * sstep(-2, -9, y - cy);
    const outer = (x, y, z, k) => { const e = sqrt((x / rx) ** 2 + ((y - cy) / ry) ** 2); return smax((e - 1) * rx, smax(-z, z - top(y), k * 0.9), k * 0.9); };
    const inner = (x, y, z, k) => { const e = sqrt((x / (rx - 1.2)) ** 2 + ((y - cy) / (ry - 1.2)) ** 2); return smax((e - 1) * (rx - 1.2), 1.5 - z, k * 0.9); };
    S.fn([-rx - 1, cy - ry - 1, 0, rx + 1, cy + ry + 1, 19], (x, y, z, k) => smax(outer(x, y, z, k), -inner(x, y, z, k), k * 0.6), "paintGreen", { part: "bath",
      tex: (x, y, z) => { if (inner(x, y, z, 0) < 0.9) return { m: "paintCream" }; if (z > top(y) - 1.3) return { m: "gilt" }; if (abs(z - 2) < 0.6) return { m: "paintGreen", a: -0.25 }; return null; } });
    if (st === "filled") S.fn([-rx, cy - ry, 1, rx, cy + ry, 7], (x, y, z) => smax(inner(x, y, z, 0) - 0.3, z - 6.5, 0), "water", { part: "water", flat: true, a: 0.62, tex: (x, y) => (hash(floor(x / 2), floor(y / 1.5)) > 0.9 ? "#ffffff" : null) });
  });

  // the tin washtub: a round galvanised tub, two rolled bands, drop handles on either side; filled: soapy water
  def("washtub", { cat: "Washroom", label: "Tin washtub", w: 22, d: 22, states: ["empty", "filled"], interact: { label: "Wash" }, mirrorEW: true }, (S, st) => {
    S.vessel(0, -11, 10, 0, 9, "galv", { t: 1, prof: (t) => 0.86 + 0.14 * t, part: "tub", tex: (x, y, z) => (abs(z - 2.5) < 0.6 || abs(z - 6.5) < 0.6 ? 0.22 : null) });
    S.torus(0, -11, 9, 9.6, 0.8, "z", "galv", { part: "tub" });
    for (const sx of [-1, 1]) S.torus(sx * 10.4, -11, 6.5, 1.8, 0.55, "x", "galv", { part: "h" + sx, d: 2, R2: 1.5 });
    if (st === "filled") S.cyl(0, -11, 9, 1, 6.5, "water", { part: "water", flat: true, a: 0.62, tex: (x, y) => (hash(floor(x / 2), floor(y / 1.5)) > 0.86 ? "#ffffff" : null) });
  });
  // ---- shared texture bits
  // a raised / recessed panel on a face: (u, v) inside the rect [u0, u1] × [v0, v1] (v up) → a light bias for its bevel
  function panel(u, v, u0, u1, v0, v1, sunk = true) {
    if (u < u0 || u > u1 || v < v0 || v > v1) return null;
    const e = 0.9, L = u - u0 < e, Rt = u1 - u < e, T = v1 - v < e, Bt = v - v0 < e;
    if (sunk) return T || L ? -0.32 : Bt || Rt ? 0.26 : -0.04;
    return T || L ? 0.3 : Bt || Rt ? -0.3 : 0;
  }
  const front = (n) => n[1] > 0.55, topF = (n) => n[2] > 0.55;
  // a tiny calico sprig / rosebud (china decoration): is (u, v) on a dot of a sprig pattern?
  const sprig = (u, v, s = 5) => { const a = floor(u / s), b = floor(v / s), fu = u - a * s, fv = v - b * s, ox = 1 + hash(a, b) * (s - 2.5), oy = 1 + hash(b, a + 3) * (s - 2.5); return abs(fu - ox) < 0.75 && abs(fv - oy) < 0.75 ? (hash(a + 7, b) > 0.5 ? 1 : 2) : 0; };
  FH.panel = panel;

  // the pull-chain toilet (the 1890s "washdown closet"): a white china pedestal bowl with an oak seat and lid (up, against
  // the wall), the oak cistern high on the wall on iron brackets, the brass flush pipe, the chain with its turned pull.
  // flushing (3 frames): the chain pulled down, the water swirling
  def("toilet_pullchain", { cat: "Washroom", label: "Pull-chain toilet", w: 16, d: 16, states: ["idle", "flushing", "flushing1", "flushing2"], against: "wall",
    interact: { label: "Pull the chain" }, anim: { flushing: { frames: ["flushing", "flushing1", "flushing2"], fps: 6 } }, seat: { S: { x: 0, y: -7, z: 13 }, N: { x: 0, y: -9, z: 13 }, E: { x: -1, y: -8, z: 13 }, W: { x: 1, y: -8, z: 13 } } }, (S, st, C) => {
    const fl = st !== "idle", f = C.frame, cy = -8;
    S.cyl(0, cy + 0.5, 4.2, 0, 8.5, "china", { ry: 3.6, prof: (t) => (t < 0.45 ? 0.82 + 0.06 * t : 0.85 + (t - 0.45) * 0.62), part: "bowl" });
    S.vessel(0, cy, 6.2, 8, 12, "china", { ry: 7, t: 1.1, prof: (t) => 0.86 + 0.14 * t, part: "bowl" });
    S.cyl(0, cy, 4.6, 8.5, 10.2, "water", { ry: 5.4, flat: true, a: 0.6, part: "water", tex: (x, y) => {
      if (!fl) return hash(floor(x), floor(y)) > 0.92 ? 0.3 : null;
      const ang = atan2(y - cy, x) + f * 1.3, r = sqrt(x * x + (y - cy) ** 2); return sin(ang * 3 + r * 1.2) > 0.4 ? "#ffffff" : sin(ang * 3 + r * 1.2) < -0.6 ? { a: -0.25 } : null; } });
    S.torus(0, cy, 12.3, 5.6, 1.15, "z", "oak", { R2: 6.6, part: "seat", grain: "x" });
    S.ell(0, -14.8, 19, 5.8, 0.9, 6.8, "oak", { part: "lid", grain: "z" });            // the lid, up against the wall
    S.rod([0, -15, 13], [0, -14.4, 46], 0.95, "brass", { part: "pipe" });              // the flush pipe
    S.rod([0, -15, 13.2], [0, -12.6, 11.4], 0.95, "brass", { part: "pipe" });
    // the cistern on its brackets, its lid moulding, the lever
    S.box(-9, 9, -16, -10, 46, 54, "oak", { part: "tank", grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, -7, 7, 47.5, 52.5) : null) });
    S.box(-10, 10, -16.5, -9.4, 54, 55.4, "oak", { part: "tank", grain: "x" });
    for (const bx of [-7, 7]) { S.rod([bx, -16, 41], [bx, -11, 46], 0.6, "iron", { part: "br" + bx }); S.box(bx - 0.6, bx + 0.6, -16, -11, 45.4, 46, "iron", { part: "br" + bx }); }
    const pull = fl ? [6, 3, 4.5][f % 3] : 0, lz = 48 - pull * 0.35;
    S.rod([8, -10.6, 48], [12.5, -9.6, lz], 0.55, "iron", { part: "lever", d: 2 });
    const top = lz - 0.6, bot = 31 - pull;
    S.rod([12.5, -9.6, top], [12.5, -9.6, bot + 2.4], 0.45, "brass", { part: "chain", d: 3, tex: (x, y, z) => (floor(z) % 2 ? 0.25 : -0.2) });
    S.ell(12.5, -9.6, bot + 1.2, 1.1, 1.1, 1.9, "walnut", { part: "pull", d: 3 });
  });

  // the commode chair: a walnut chair with a boxed seat (the chamber pot hides inside); open: the lid lifted against the back
  def("commode_chair", { cat: "Washroom", label: "Commode chair", w: 16, d: 16, states: ["closed", "open"], interact: { label: "Lift the lid" },
    seat: { S: { x: 0, y: -7, z: 11 }, N: { x: 0, y: -9, z: 11 }, E: { x: -1, y: -8, z: 11 }, W: { x: 1, y: -8, z: 11 } }, mirrorEW: true }, (S, st) => {
    const W2 = 7.5, y0 = -15.5, y1 = -0.5, R = "walnut";
    for (const x of [-W2, W2 - 1.6]) for (const y of [y0, y1 - 1.6]) S.box(x, x + 1.6, y, y + 1.6, 0, 10.4, R, { part: "legs", grain: "z" });
    S.box(-W2 + 0.4, W2 - 0.4, y0 + 0.4, y1 - 0.4, 3, 10.2, R, { part: "box", grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, -5.2, 5.2, 4.2, 9) : null) });
    if (st === "open") {
      S.box(-W2, W2, y0, y1, 10.2, 11.4, R, { part: "seat", grain: "x", cut: [Cyl(0, -8, 4, 4.6, 9, 13)] });
      S.cyl(0, -8, 3.8, 6, 10.4, "china", { ry: 4.4, part: "pot", tex: (x, y, z, n) => (topF(n) && (x / 3) ** 2 + ((y + 8) / 3.6) ** 2 < 1 ? { m: "soot", a: 0.2 } : null) });
      S.box(-W2, W2, y0 - 0.2, y0 + 1.2, 11.4, 25, R, { part: "lid", grain: "z" });
    } else S.box(-W2, W2, y0, y1, 10.2, 11.6, R, { part: "seat", grain: "x", tex: (x, y, z, n) => (topF(n) && (abs(x) > W2 - 1 || y > y1 - 1) ? 0.18 : null) });
    // the back: two posts, a top rail with a curve, a splat; the arms
    for (const x of [-W2, W2 - 1.6]) { S.box(x, x + 1.6, y0, y0 + 1.6, 10, 26, R, { part: "post" + x, grain: "z" }); S.ell(x + 0.8, y0 + 0.8, 26.6, 1.1, 1.1, 1.1, R, { part: "post" + x, d: 2 }); }
    if (st !== "open") { S.box(-W2 + 1.6, W2 - 1.6, y0 + 0.2, y0 + 1.4, 22, 25, R, { part: "rail", grain: "x" }); S.box(-2, 2, y0 + 0.3, y0 + 1.3, 11.6, 22, R, { part: "splat", grain: "z" }); }
    for (const sx of [-1, 1]) { const x = sx < 0 ? -W2 : W2 - 1.4; S.box(x, x + 1.4, y0, y1 - 1, 16, 17.4, R, { part: "arm" + sx, grain: "y" }); S.rod([x + 0.7, y1 - 1.6, 11.4], [x + 0.7, y1 - 1.6, 16.2], 0.7, R, { part: "arm" + sx }); }
  });

  // the washstand: an oak stand with a marble top and splashback, a drawer and a cupboard, towel bars at the ends; the
  // rose-sprigged ironstone basin with its pitcher standing in it, a cake of soap
  def("washstand_pitcher", { cat: "Washroom", label: "Washstand with pitcher and basin", w: 24, d: 12, against: "wall", surface: { z: 18.5 }, interact: { label: "Wash your face" } }, (S) => {
    const R = "oak";
    S.box(-10.5, 10.5, -11, -0.6, 1.5, 17.2, R, { part: "case", grain: "x", tex: (x, y, z, n) => (front(n) ? (abs(z - 13) < 0.5 ? -0.3 : panel(x, z, -8.5, 8.5, 3, 11.4)) : null) });
    for (const x of [-10.5, 8.9]) S.box(x, x + 1.6, -11, -9.4, 0, 1.6, R, { part: "case" });
    for (const x of [-10.5, 8.9]) S.box(x, x + 1.6, -2.2, -0.6, 0, 1.6, R, { part: "case" });
    S.ell(0, -0.4, 15.2, 0.9, 0.7, 0.9, "brass", { part: "knob", d: 3 }); S.ell(6.5, -0.4, 7.4, 0.8, 0.7, 0.8, "brass", { part: "knob2", d: 3 });
    S.box(-11.5, 11.5, -12, 0.2, 17.2, 18.6, "marble", { part: "top", tex: (x, y) => (hash(floor(x * 0.7 + y), floor(y * 1.3 - x * 0.4)) > 0.93 ? -0.3 : null) });
    S.fn([-11.5, -12, 18.6, 11.5, -10.6, 25], (x, y, z) => smax(Box(-11.5, 11.5, -12, -10.6, 18.6, 25).g(x, y, z, 0), (z - 18.6) - (6.4 - 3 * (x / 11.5) ** 2), 0), "marble", { part: "splash" });
    // towel bars at the ends (on little turned brackets), a striped towel on the right one
    for (const sx of [-1, 1]) { S.rod([sx * 11.4, -9.5, 15.5], [sx * 13, -9.5, 15.5], 0.5, R, { part: "tb" + sx }); S.rod([sx * 11.4, -2, 15.5], [sx * 13, -2, 15.5], 0.5, R, { part: "tb" + sx }); S.rod([sx * 13, -9.8, 15.5], [sx * 13, -1.7, 15.5], 0.6, R, { part: "tb" + sx }); }
    S.box(12.4, 13.6, -8.5, -3, 7, 16.2, "linen", { part: "towel", flat: true, tex: (x, y, z) => (abs(z - 9) < 0.7 || abs(z - 10.6) < 0.4 ? { m: "red" } : null) });
    // the basin and pitcher (white ironstone, rose sprigs), the soap
    S.vessel(-2, -6, 6.4, 18.6, 21.4, "china", { ry: 4.8, t: 0.9, prof: (t) => 0.72 + 0.28 * t, part: "basin", tex: (x, y, z) => (z > 20.7 ? { m: "cobalt", a: 0.1 } : null) });
    S.cyl(-2, -6, 3.4, 18.6, 30.5, "china", { prof: (t) => (t < 0.55 ? 0.78 + 0.32 * sin(t / 0.55 * PI * 0.75) : t < 0.86 ? 1.0 - (t - 0.55) * 1.3 : 0.6 + (t - 0.86) * 2.6), part: "pitcher",
      tex: (x, y, z, n) => { if (abs(z - 22.2) < 0.55 || z > 29.8) return { m: "cobalt" }; if (n[1] > 0.5) { const r = sqrt((x + 2) ** 2 + (z - 25) ** 2); if (r < 1.1) return { c: "#e2707a", d: 3 }; if (r < 1.9 && abs(x + 2) > 0.9) return { c: "#78a858", d: 2 }; } return null; } });
    S.rod([-4.6, -6, 29.8], [-6.2, -5.4, 31], 0.8, "china", { part: "pitcher" });                 // the spout
    S.torus(1.6, -6, 25.5, 1.9, 0.6, "y", "china", { R2: 3, part: "handle" });                     // the handle
    S.box(5.5, 8.5, -9, -7, 18.6, 19.6, "butter", { part: "soap", r: 0.3, d: 2 });
  });

  // the towel horse: two turned oak standards on sledge feet, two rails; a white huck towel with blue bands over the top
  // rail, a red-check cloth over the lower
  def("towel_rail", { cat: "Washroom", label: "Towel rail (towel horse)", w: 22, d: 6, interact: null, mirrorEW: false }, (S) => {
    const R = "oak";
    for (const x of [-10, 10]) {
      S.box(x - 0.9, x + 0.9, -6, 0, 0, 1.4, R, { part: "foot" + x, grain: "y" });
      S.cyl(x, -3, 0.9, 1.4, 24, R, { prof: (t) => (abs(t - 0.5) < 0.05 || abs(t - 0.9) < 0.04 ? 1.5 : 1), part: "post" + x });
      S.ell(x, -3, 24.6, 1.3, 1.3, 1.3, R, { part: "post" + x, d: 2 });
    }
    S.cylX(-3, 22, 0.7, -10, 10, R, { part: "rail1", grain: "x" }); S.cylX(-3, 13, 0.7, -10, 10, R, { part: "rail2", grain: "x" });
    S.box(-7, 2, -4.4, -1.6, 9, 22.8, "linen", { part: "towel", flat: true, r: 0.5, tex: (x, y, z) => (abs(z - 11.5) < 0.6 || abs(z - 13) < 0.4 ? { m: "cobalt" } : (floor(x) + floor(z)) % 2 === 0 ? -0.08 : null) });
    S.box(3, 8, -4, -2, 5, 13.8, "linen", { part: "cloth", flat: true, r: 0.4, tex: (x, y, z) => ((floor(x / 1.5) + floor(z / 1.5)) % 2 ? { m: "red" } : null) });
  });

  // the wall mirror (washroom): an oval walnut-framed looking glass on a cord from a nail
  def("mirror_wall", { cat: "Washroom", label: "Wall mirror (oval)", w: 14, d: 4, against: "wall", mount: "wall", z: 36, solid: false, interact: { label: "Look in the mirror" }, mirrorEW: true }, (S) => {
    S.cylY(0, 9, 6, -4.6, -3.6, "wood", { r2: 9, part: "back" });
    S.ell(0, -2.8, 9, 5.2, 0.6, 8.1, "mirror", { part: "glass", flat: true, a: 0.55, tex: (x, y, z) => { const d = x + (z - 9) * 0.6; return abs(d + 1.5) < 0.7 || abs(d + 3.4) < 0.4 ? "#ffffff" : z > 12 ? 0.15 : null; } });
    S.torus(0, -2.7, 9, 5.6, 1.15, "y", "walnut", { R2: 8.6, part: "frame" });
    S.rod([-3.2, -3.6, 16.6], [0, -3.8, 21], 0.4, "linen", { part: "cord" }); S.rod([3.2, -3.6, 16.6], [0, -3.8, 21], 0.4, "linen", { part: "cord" });
    S.ell(0, -3.8, 21.2, 0.8, 0.8, 0.8, "brass", { part: "nail", d: 3 });
  });

  // the chamber pot: white ironstone with a blue band and a loop handle; lidded / open
  def("chamber_pot", { cat: "Washroom", label: "Chamber pot", w: 12, d: 10, states: ["lidded", "open"], mirrorEW: false }, (S, st) => {
    S.vessel(0, -5, 4.4, 0, 5.4, "china", { t: 0.8, prof: (t) => (t < 0.15 ? 0.78 + t * 1.4 : 1 - (t - 0.15) * 0.08 + (t > 0.85 ? (t - 0.85) * 0.9 : 0)), part: "pot", tex: (x, y, z) => (abs(z - 3.8) < 0.5 ? { m: "cobalt" } : null) });
    S.torus(0, -5, 5.4, 4.3, 0.6, "z", "china", { part: "pot" });
    S.torus(4.9, -5, 3.2, 1.4, 0.55, "y", "china", { R2: 1.7, part: "handle" });
    if (st === "lidded") { S.ell(0, -5, 5.6, 4.2, 4.2, 1.6, "china", { part: "lid", tex: (x, y, z) => (z < 6 ? { m: "cobalt", a: 0.1 } : null) }); S.ell(0, -5, 7.3, 1, 1, 0.9, "china", { part: "knob", d: 2 }); }
    else S.cyl(0, -5, 3.4, 0.8, 1.2, "china", { part: "in" });
  });

  // ============================================================================================================ KITCHEN
  // steam puffs (billboards): frame f
  function steam(S, x, y, z, f) {
    const puffs = [[0, 0, 1.4], [1, 3, 1.8], [-0.5, 6, 2.1]];
    puffs.forEach(([dx, dz, r], i) => { const ph = (f + i) % 3; S.bill(x + dx + (ph === 1 ? 1 : ph === 2 ? -1 : 0), y, z + dz + ph, 5, 5, (u, v) => ((u + 0.5) ** 2 + (v - 2) ** 2 < r * r ? (v > 2 && u < 0 ? "#ffffff" : "#e8eef4") : null), { glow: false, bias: 6, d: 1.4 }); });
  }
  // stove lids on a cooktop: (x, y) on a lid ring?
  const lidRing = (x, y, cx, cy, r) => { const d = sqrt((x - cx) ** 2 + ((y - cy) * 1.15) ** 2); return abs(d - r) < 0.55 ? 2 : d < 0.9 ? 1 : 0; };

  // the cast-iron cookstove: a black range on short cabriole legs, nickel trim and towel rail, the firebox door (left) with
  // its draft slits, the oven door with the nickel nameplate, the reservoir (right), the warming closet up on its rods, the
  // stovepipe up to the ceiling and back into the chimney; a copper kettle. lit (3 frames): the slits glowing, the lid
  // seams red, the kettle steaming
  def("cookstove_iron", { cat: "Kitchen", label: "Cast-iron cookstove", w: 38, d: 20, states: ["cold", "lit", "lit1", "lit2"], against: "wall", surface: { z: 18.5 },
    interact: { label: "Tend the stove" }, anim: { lit: { frames: ["lit", "lit1", "lit2"], fps: 6 } } }, (S, st, C) => {
    const lit = st !== "cold", f = C.frame, I = "iron";
    const hot = (k) => (lit ? { c: ["#ffd24a", "#ff9a30", "#ffb03a"][(k + f) % 3], glow: true, d: 3 } : null);
    S.box(-18, 14, -18, -2, 4, 17, I, { part: "body", tex: (x, y, z, n) => (front(n) && abs(z - 16) < 0.5 ? { m: "nickel" } : null) });
    S.box(-19, 15, -19.5, -1, 17, 18.6, I, { part: "top", tex: (x, y, z, n) => {
      if (!topF(n)) return null;
      for (const [cx, cy] of [[-13, -14], [-5, -14], [3, -14], [-13, -6], [-5, -6], [3, -6]]) { const r = lidRing(x, y, cx, cy, 3); if (r === 2) return lit ? { m: "ember", a: -0.25 } : -0.32; if (r === 1) return 0.3; }
      return null; } });
    S.box(14, 19.5, -18.5, -1.5, 4, 18.6, "nickel", { part: "res", tex: (x, y, z, n) => (topF(n) ? (abs(y + 10) < 0.5 ? -0.3 : null) : panel(front(n) ? x : y, z, front(n) ? 15 : -17, front(n) ? 18.5 : -3, 6, 15)) });
    S.cylX(-0.4, 15.4, 0.5, -18.5, 13.5, "nickel", { part: "rail", d: 2 });
    for (const x of [-17, 13]) { S.rod([x, -0.6, 15.4], [x, -2, 15.4], 0.5, "nickel", { part: "rail" }); }
    // the doors
    S.box(-16, -7, -2, -1.2, 6.5, 14, I, { part: "fdoor", tex: (x, y, z, n) => (front(n) ? (abs(z - 9) < 0.55 && floor(x) % 2 === 0 ? hot(floor(x)) || "#221e2a" : panel(x, z, -15, -8, 7.5, 13, false)) : null) });
    S.ell(-8, -1, 11, 0.8, 0.6, 0.8, "nickel", { part: "fknob", d: 3 });
    S.box(-5, 12, -2, -1.2, 5.5, 15, I, { part: "odoor", tex: (x, y, z, n) => { if (!front(n)) return null; const e = ((x - 3.5) / 3.6) ** 2 + ((z - 10.5) / 2.1) ** 2; return e < 1 ? { m: "nickel", a: e < 0.4 ? 0.25 : 0 } : panel(x, z, -4, 11, 6.5, 14, false); } });
    S.cylX(-0.6, 13.5, 0.5, -3, 10, "nickel", { part: "ohandle", d: 2 });
    S.box(-16, -7, -1.8, -1.2, 4.4, 6, I, { part: "ash", tex: (x) => (abs(x + 11.5) < 1.5 ? 0.3 : null) });
    for (const x of [-17, 12.5]) for (const y of [-17, -3]) S.rod([x, y, 4.5], [x + (x < 0 ? -0.8 : 0.8), y + (y < -10 ? -0.6 : 0.6), 0.6], 1.1, I, { part: "leg", r1: 0.8 });
    // the warming closet on its rods, the stovepipe
    for (const x of [-16, 12]) S.rod([x, -18, 18.6], [x, -18, 27], 0.6, "nickel", { part: "rod" + x });
    S.box(-18, 14, -20, -15, 27, 33, I, { part: "warm", tex: (x, y, z, n) => (front(n) ? (abs(z - 27.6) < 0.5 || abs(z - 32.4) < 0.5 ? { m: "nickel" } : panel(x, z, -16.5, 12.5, 28.5, 31.5, false)) : null) });
    S.cyl(-9, -17.5, 2.6, 33, 66, I, { part: "pipe", tex: (x, y, z) => (abs(z - 45) < 0.6 || abs(z - 57) < 0.6 ? 0.3 : null) });
    S.cylY(-9, 63.5, 2.6, -22, -17.5, I, { part: "pipe" });
    S.cylX(-17.5 + 2.8, 50, 0.6, -12.5, -5.5, I, { part: "damper", d: 2 }); S.ell(-12.8, -14.7, 50, 0.9, 0.9, 0.9, "brass", { part: "damper", d: 3 });
    // the copper kettle on the front right lid
    S.cyl(3, -6, 4, 18.6, 23.5, "copper", { prof: (t) => (t < 0.6 ? 1 : 1 - (t - 0.6) * 1.2), part: "kettle" });
    S.ell(3, -6, 23.8, 1.2, 1.2, 0.9, "copper", { part: "kettle", d: 2 });
    S.rod([-0.6, -6, 21], [-3.4, -6, 24], 0.75, "copper", { part: "spout", r1: 0.5 });
    S.torus(3, -6, 24, 3, 0.55, "x", "iron", { R2: 3.2, part: "bail", clip: [Box(-9, 15, -20, 8, 24.2, 40)] });
    if (lit) steam(S, -4, -6, 25, f);
  });

  // the dry sink: a pine cabinet with a zinc-lined well, an enamel basin, a back board with a shelf, and the red cast-iron
  // pitcher pump (handle up / pumped: 2 frames, the water running into the basin)
  def("dry_sink", { cat: "Kitchen", label: "Dry sink with hand pump", w: 30, d: 14, states: ["idle", "pumping", "pumping1"], against: "wall", surface: { z: 15 },
    interact: { label: "Pump some water" }, anim: { pumping: { frames: ["pumping", "pumping1"], fps: 4 } } }, (S, st, C) => {
    const R = "pine", up = st === "pumping1" || st === "idle", run = st !== "idle";
    S.box(-15, 15, -13, -1, 1.5, 14, R, { part: "case", grain: "z", tex: (x, y, z, n) => (front(n) ? (abs(x) < 0.5 ? -0.32 : panel(x, z, -13.5, -1.5, 3, 12.5) ?? panel(x, z, 1.5, 13.5, 3, 12.5)) : null) });
    for (const x of [-15, 13.5]) for (const y of [-13, -2.5]) S.box(x, x + 1.5, y, y + 1.5, 0, 1.5, R, { part: "case" });
    S.box(-2.6, -0.4, -0.9, -0.5, 7, 7.8, "pine", { part: "button", d: 2 }); S.box(0.4, 2.6, -0.9, -0.5, 7, 7.8, "pine", { part: "button2", d: 2 });
    S.box(-15.5, 15.5, -14, 0.5, 14, 18, R, { part: "well", grain: "x", cut: [Box(-14, 14, -12.6, -0.9, 15, 20)], tex: (x, y, z) => (abs(x) < 13.9 && y > -12.7 && y < -0.8 && z < 18.2 && z > 14.5 ? { m: "galv" } : null) });
    S.box(-15.5, 15.5, -14, -12.6, 18, 27, R, { part: "back", grain: "x" });
    S.box(-15.5, 15.5, -15, -10, 27, 28.4, R, { part: "shelf", grain: "x" });
    S.vessel(4, -6.5, 7, 15, 18.4, "enamel", { ry: 4.8, t: 0.8, prof: (t) => 0.75 + 0.25 * t, part: "basin", tex: (x, y, z) => (z > 17.6 ? { m: "cobalt" } : null) });
    S.cyl(4, -6.5, 5, 15.5, run ? 17 : 16, "water", { ry: 3.2, flat: true, a: 0.6, part: "water" });
    // two crocks and a jar on the shelf
    S.cyl(-10, -12.5, 2, 28.4, 32, "crock", { part: "c1", tex: (x, y, z) => (abs(z - 31) < 0.5 ? { m: "cobalt" } : null) });
    S.cyl(-5, -12.5, 1.6, 28.4, 31, "slip", { part: "c2" }); S.cyl(9, -12.5, 1.8, 28.4, 32.5, "glass", { part: "jar", tex: (x, y, z) => (z < 31 ? { m: "apple" } : z > 31.8 ? { m: "tin" } : null) });
    // the pump
    const P = "paintRed";
    S.box(-12, -6, -11, -6, 15, 16, P, { part: "pump" });
    S.cyl(-9, -8.5, 1.9, 16, 26, P, { part: "pump", tex: (x, y, z) => (abs(z - 18) < 0.5 || abs(z - 24) < 0.5 ? 0.3 : null) });
    S.cyl(-9, -8.5, 2.4, 26, 27.6, P, { part: "pump" });
    S.rod([-9, -7, 24.5], [-5.5, -6.5, 24], 0.9, P, { part: "spout", r1: 0.7 }); S.rod([-5.5, -6.5, 24], [-5.2, -6.5, 22.6], 0.75, P, { part: "spout" });
    const hz = up ? 34 : 24.5;
    S.rod([-9, -8.5, 28], [-15.5, -8.5, hz], 0.75, P, { part: "handle", d: 2 }); S.ell(-9, -8.5, 28.2, 1, 1, 1, P, { part: "handle", d: 2 });
    if (run) S.bill(-5.2, -6.5, 17.2, 2, 5.4, (u, v) => (u === 0 ? (v % 2 ? "#a6d8f0" : "#e4f6ff") : null), { glow: false, bias: 3, d: 2.6 });
  });

  // the butter churn: a salt-glazed stoneware dasher churn (a brushed cobalt flower, a brown slip shoulder), the wooden lid and
  // the dasher (churning: 2 frames, up and down)
  def("butter_churn", { cat: "Kitchen", label: "Butter churn", w: 12, d: 12, states: ["idle", "churn", "churn1"], interact: { label: "Churn the butter" },
    anim: { churn: { frames: ["churn", "churn1"], fps: 3 } } }, (S, st) => {
    const d = st === "churn" ? -4 : 0;
    S.cyl(0, -6, 4.8, 0, 15, "crock", { prof: (t) => 0.9 + 0.1 * sin(PI * t * 0.9) - (t > 0.92 ? (t - 0.92) * 2 : 0), part: "churn",
      tex: (x, y, z, n) => { if (z > 13.2) return { m: "slip" }; if (n[1] > 0.4 && z > 4 && z < 11) { const u = x, v = z - 7.5, r = sqrt(u * u + v * v); if (r < 1.1) return { c: "#4a6ab8", d: 2 }; if (abs(r - 2.4) < 0.6 && sin(atan2(v, u) * 5) > 0) return { c: "#34508e", d: 2 }; if (abs(u) < 0.5 && v < -2.2 && v > -4) return { c: "#34508e", d: 2 }; } return null; } });
    for (const sx of [-1, 1]) S.torus(sx * 4.6, -6, 12, 1.2, 0.5, "x", "crock", { R2: 1.1, part: "ear" + sx });
    S.cyl(0, -6, 3.4, 15, 16.2, "oak", { part: "lid", grain: "x" });
    S.rod([0, -6, 16], [0, -6, 26 + d], 0.6, "oak", { part: "dasher" }); S.ell(0, -6, 26.4 + d, 1.1, 1.1, 0.8, "oak", { part: "dasher", d: 2 });
  });

  // the flour bin: a barn-red painted pine bin, FLOUR stencilled in cream, a hinged lid; open: the lid up, the flour and scoop
  def("flour_bin", { cat: "Kitchen", label: "Flour bin", w: 22, d: 12, states: ["closed", "open"], surface: { z: 19 }, interact: { label: "Scoop some flour" } }, (S, st) => {
    S.box(-11, 11, -11.5, -0.5, 1.4, 18, "paintRed", { part: "bin", tex: (x, y, z, n) => (front(n) && textInk("FLOUR", x + 9.5, 13 - z) ? { c: "#fff2d6", d: 3 } : front(n) ? panel(x, z, -10, 10, 3, 16, false) : null) });
    for (const x of [-11, 9.5]) for (const y of [-11.5, -2]) S.box(x, x + 1.5, y, y + 1.5, 0, 1.4, "paintRed", { part: "bin" });
    if (st === "open") {
      S.box(-10, 10, -10.5, -1.5, 13, 16.5, "flour", { part: "flour", flat: true, a: 0.6, tex: (x, y) => (hash(floor(x), floor(y)) > 0.85 ? -0.15 : null) });
      S.add(S.turned(Box(-11.5, 11.5, -12, 0, 18, 19.4), "x", [0, -12, 18.7], 1.75), "pine", { part: "lid", grain: "x" });
      S.ell(4, -5, 17.4, 2, 1.4, 1, "tin", { part: "scoop", d: 2 }); S.rod([6, -5, 17.6], [8.5, -4, 18.4], 0.5, "pine", { part: "scoop" });
      S.box(-11.4, 11.4, -12, 0, 16.5, 18, "paintRed", { part: "bin", cut: [Box(-10, 10, -10.5, -1.5, 15, 19)] });
    } else S.box(-11.5, 11.5, -12, 0, 18, 19.4, "pine", { part: "lid", grain: "x", tex: (x, y, z, n) => (front(n) ? 0.1 : null) });
    if (st !== "open") S.ell(0, 0.2, 18.2, 1.2, 0.6, 0.6, "brass", { part: "pull", d: 3 });
  });

  // the water barrel: an oak barrel with iron hoops, a lid of two boards with a cleat, the tin dipper hung on its rim;
  // open: the lid off, clear water
  def("water_barrel", { cat: "Kitchen", label: "Water barrel", w: 18, d: 18, states: ["covered", "open"], interact: { label: "Dip some water" }, mirrorEW: false }, (S, st) => {
    const prof = (t) => 0.86 + 0.14 * sin(PI * t);
    const hoop = (z) => abs(z - 2.2) < 0.7 || abs(z - 6.5) < 0.7 || abs(z - 15.5) < 0.7 || abs(z - 19.8) < 0.7;
    S.vessel(0, -9, 8.4, 0, 21, "oak", { t: 1, f: 3, prof, part: "barrel", tex: (x, y, z) => (hoop(z) ? { m: "iron", a: 0.05 } : sin(atan2(y + 9, x) * 9) > 0.93 ? -0.3 : null) });
    if (st === "open") S.cyl(0, -9, 7, 3, 18.5, "water", { flat: true, a: 0.55, part: "water", tex: (x, y) => (abs(x + y + 9 + 3) < 0.6 ? "#ffffff" : null) });
    else { S.cyl(0, -9, 7.6, 20.2, 21.4, "oak", { part: "lid", grain: "x", tex: (x) => (abs(x) < 0.4 ? -0.3 : null) }); S.box(-1, 1, -15, -3, 21.4, 22.6, "oak", { part: "cleat", grain: "y" }); }
    // the dipper hung on the rim (right side, toward us)
    S.rod([6.2, -3.6, 21.4], [7.4, -2.6, 17], 0.5, "tin", { part: "dip", d: 2 }); S.cyl(7.8, -2.4, 1.8, 13.2, 17, "tin", { part: "dip", prof: (t) => 0.8 + 0.2 * t });
  });

  // the kitchen work table: a scrubbed pine top, two drawers, turned legs, a low shelf with crocks under it; baking: the bread
  // bowl, the rolling pin, a round of dough, a dusting of flour
  def("kitchen_counter", { cat: "Kitchen", label: "Kitchen work table", w: 40, d: 18, states: ["bare", "baking"], surface: { z: 17.5 } }, (S, st) => {
    const R = "pine";
    S.box(-20, 20, -18, 0, 15.6, 17.6, R, { part: "top", grain: "x", tex: (x, y, z, n) => (st === "baking" && topF(n) && hash(floor(x), floor(y)) > 0.82 && x > -6 && x < 14 ? "#fffaf0" : null) });
    S.box(-18, 18, -17, -1, 12.4, 15.6, R, { part: "apron", grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, -15, -2, 13, 15.1, false) ?? panel(x, z, 2, 15, 13, 15.1, false) : null) });
    for (const x of [-8.5, 8.5]) S.ell(x, -0.8, 14, 0.8, 0.6, 0.8, "pine", { part: "knob", d: 3 });
    for (const x of [-18, 16.4]) for (const y of [-17, -2.6]) S.cyl(x + 0.8, y + 0.8, 1, 0, 12.6, R, { prof: (t) => (t < 0.08 ? 0.7 : abs(t - 0.7) < 0.06 ? 1.35 : 1 - t * 0.15), part: "leg" + x + y });
    S.box(-17.6, 17.6, -16.6, -1.4, 3, 4.2, R, { part: "shelf", grain: "x" });
    S.cyl(-11, -9, 3.4, 4.2, 10, "crock", { part: "cr1", tex: (x, y, z) => (abs(z - 8.6) < 0.5 ? { m: "cobalt" } : null) }); S.cyl(-11, -9, 2.6, 10, 10.8, "crock", { part: "cr1" });
    S.cyl(-4.5, -9, 2.4, 4.2, 8.6, "slip", { part: "cr2" }); S.cyl(10, -9, 3.6, 4.2, 7.4, "galv", { part: "pail", prof: (t) => 0.85 + 0.15 * t });
    if (st === "baking") {
      S.vessel(-10, -10, 5.4, 17.6, 21.6, "gw", { t: 0.8, prof: (t) => 0.6 + 0.4 * t, part: "bowl", tex: (x, y, z) => (hash(floor(x * 2), floor(z * 2)) > 0.85 ? "#ffffff" : null) });
      S.ell(-10, -10, 20.6, 4, 4, 1.8, "dough", { part: "dough" });
      S.cyl(4, -7, 5, 17.6, 18.6, "dough", { ry: 4, part: "round" });
      S.cylX(-3.4, 19.2, 1.1, -2, 10, "pine", { part: "pin" }); S.cylX(-3.4, 19.2, 0.5, -4, 12, "pine", { part: "pin" });
    }
  });

  // the icebox: an oak icebox (ice above, food below), panelled doors with brass latches and hinges; open: the doors swung
  // wide, the zinc lining, the block of ice, a milk can and butter
  def("icebox", { cat: "Kitchen", label: "Icebox", w: 22, d: 14, states: ["closed", "open"], against: "wall", surface: { z: 31 }, interact: { label: "Open the icebox" } }, (S, st) => {
    const R = "oak", open = st === "open";
    const cut = open ? [Box(-8.5, 8.5, -11.5, 1, 4.5, 15.5), Box(-8.5, 8.5, -11.5, 1, 18, 27.5)] : [];
    S.box(-11, 11, -14, -1, 2, 29, R, { part: "body", grain: "z", cut, tex: (x, y, z) => (open && abs(x) < 8.6 && y > -11.6 && ((z > 4.4 && z < 15.6) || (z > 17.9 && z < 27.6)) ? { m: "galv" } : null) });
    S.box(-12, 12, -14.5, 0, 29, 31, R, { part: "cap", grain: "x" });
    for (const x of [-11, 9.6]) for (const y of [-14, -2.4]) S.box(x, x + 1.4, y, y + 1.4, 0, 2, R, { part: "body" });
    const door = (z0, z1, pn) => {
      const shape = Box(-9, 9, -1, 0.2, z0, z1);
      const d = open ? S.turned(shape, "z", [-9, -0.4, 0], -1.75) : shape;
      S.add(d, R, { part: pn, grain: "z", tex: (x, y, z, n) => (!open && front(n) ? panel(x, z, -7.5, 7.5, z0 + 1.5, z1 - 1.5, false) : null) });
      if (!open) { S.box(6.6, 8.4, 0, 0.8, (z0 + z1) / 2 - 1, (z0 + z1) / 2 + 1, "brass", { part: pn + "l", d: 3 }); for (const z of [z0 + 1.5, z1 - 2.5]) S.box(-9.6, -7.6, 0, 0.7, z, z + 1, "brass", { part: pn + "h", d: 2 }); }
    };
    door(4, 16, "d1"); door(17.5, 28, "d2");
    if (open) {
      S.box(-6, 4, -10, -4, 18.2, 24, "ice", { part: "ice", r: 0.6, tex: (x, y, z) => (abs(x - z + 18) < 0.5 ? "#ffffff" : null) });
      S.cyl(-4, -7, 2.6, 4.6, 11.5, "tin", { part: "can", prof: (t) => (t > 0.75 ? 0.6 : 1) }); S.cyl(-4, -7, 1.9, 11.5, 12.6, "tin", { part: "can" });
      S.box(1, 6, -8, -4.5, 4.6, 6.6, "butter", { part: "butter" }); S.cyl(4.5, -9, 2.2, 4.6, 8, "crock", { part: "crk" });
    }
  });

  // the spice rack: a pine wall rack (a shaped top), two shelves with a rail, tins and stoppered jars
  def("spice_rack", { cat: "Kitchen", label: "Spice rack", w: 16, d: 4, against: "wall", mount: "wall", z: 34, solid: false }, (S) => {
    const R = "pine";
    S.fn([-8, -4, 0, 8, -3, 17], (x, y, z) => smax(Box(-8, 8, -4, -3, 0, 17).g(x, y, z, 0), z - 14 - 3 * sqrt(max(0, 1 - (x / 6) ** 2)), 0), R, { part: "back", grain: "z", tex: (x, y, z) => ((x) ** 2 + (z - 14.5) ** 2 < 1.2 ? -0.4 : null) });
    for (const z of [0, 7]) { S.box(-8, 8, -4, 0, z, z + 1, R, { part: "sh" + z, grain: "x" }); S.box(-8, 8, -0.6, 0, z + 1, z + 2.4, R, { part: "rail" + z, grain: "x" }); }
    const items = [["red", 0], ["glass", 1], ["mustard", 0], ["glass", 1], ["cobalt", 0], ["moss", 0], ["glass", 1], ["paintRed", 0]];
    items.forEach(([m, jar], i) => {
      const z = i < 4 ? 1 : 8, x = -5.6 + (i % 4) * 3.7;
      if (jar) { S.cyl(x, -2, 1.2, z, z + 4, "glass", { part: "it" + i, tex: (xx, yy, zz) => (zz < z + 2.6 ? { m: ["brown", "mustard", "madder"][i % 3] } : null) }); S.cyl(x, -2, 0.7, z + 4, z + 5, "oak", { part: "it" + i, d: 2 }); }
      else { S.cyl(x, -2, 1.3, z, z + 3.4, m, { part: "it" + i, tex: (xx, yy, zz) => (abs(zz - z - 1.7) < 0.7 ? { m: "paper" } : null) }); S.cyl(x, -2, 1.4, z + 3.4, z + 4, "tin", { part: "it" + i }); }
    });
  });

  // the pots-and-pans rack: an iron rail on two wall brackets with S-hooks; the big iron skillet, a copper saucepan, a small
  // skillet, a blue graniteware dipper, the tin ladle
  def("pots_rack", { cat: "Kitchen", label: "Pots and pans rack", w: 36, d: 6, against: "wall", mount: "wall", z: 30, solid: false }, (S) => {
    S.cylX(-3, 22, 0.6, -17, 17, "iron", { part: "rail" });
    for (const x of [-15, 15]) { S.rod([x, -6, 22], [x, -3, 22], 0.6, "iron", { part: "br" + x }); S.box(x - 1, x + 1, -6, -5.4, 19, 25, "iron", { part: "br" + x }); }
    const hook = (x) => S.torus(x, -3, 20.6, 0.9, 0.3, "x", "iron", { R2: 1.2, part: "hook" + x, d: 2 });
    // big skillet (flat to the wall, its handle up)
    hook(-11); S.ell(-11, -4.6, 10, 6, 1, 6, "iron", { part: "sk1", tex: (x, y, z) => ((x + 11) ** 2 + (z - 10) ** 2 < 20 ? -0.18 : null) }); S.box(-11.8, -10.2, -4.4, -3.4, 15.5, 20.2, "iron", { part: "sk1" });
    // copper saucepan (hung by its handle, the bottom to the wall)
    hook(-1); S.box(-1.6, -0.4, -3.6, -2.6, 13, 20.2, "copper", { part: "sp" }); S.cylY(-1, 8.5, 4.4, -5.4, -3.6, "copper", { part: "sp", tex: (x, y, z, n) => (n[1] > 0.6 ? ((x + 1) ** 2 + (z - 8.5) ** 2 < 9 ? ((x + 1) + (z - 8.5) < -2 ? 0.3 : -0.12) : 0.2) : null) }); S.ell(-1, -3.2, 8.5, 2.2, 0.4, 2.2, "copper", { part: "spb", a: -0.1 });
    // small skillet
    hook(8); S.ell(8, -4.6, 12.5, 3.6, 0.9, 3.6, "iron", { part: "sk2" }); S.box(7.5, 8.5, -4.4, -3.4, 15.5, 20.2, "iron", { part: "sk2" });
    // the graniteware dipper and the ladle
    hook(13.5); S.rod([13.5, -3, 20], [13.5, -3, 13], 0.5, "gw", { part: "dip" }); S.cyl(13.5, -3, 2.4, 9.5, 13, "gw", { part: "dip", tex: (x, y, z) => (hash(floor(x * 2), floor(z * 2)) > 0.86 ? "#ffffff" : null) });
    hook(17); S.rod([17, -3, 20], [17, -3, 11], 0.45, "tin", { part: "ladle" }); S.ell(17, -3, 10, 1.8, 1.8, 1.2, "tin", { part: "ladle" });
  });

  // ============================================================================================================= HEARTH
  // fieldstone in mortar on a face: (u, v) across / up → a light bias, or the mortar
  function stoneTex(u, v, seed) {
    const course = 5, row = floor(v / course), fv = v - row * course;
    const off = hash(row, seed) * 9, k = floor((u + off) / 8 + hash(row + 3, seed) * 0.5), fu = (u + off) - (k - hash(row + 3, seed) * 0.5) * 8;
    const wdt = 6 + floor(hash(k, row + seed) * 5), cu = ((u + off) % 8 + 8) % 8;
    if (fv < 0.9 || cu < 0.9) return { m: "mortar" };
    const t = hash(k * 3 + 1, row * 7 + seed);
    return (fv > course - 1.6 ? -0.18 : fv < 1.9 ? 0.2 : 0) + (cu < 1.9 ? 0.15 : cu > 6.6 ? -0.15 : 0) + (t - 0.5) * 0.3 + (wdt && fu < -99 ? 0 : 0);
  }
  // the fireplace's insides, shared by the fireplace and its fire overlay
  function fireplaceModel(S, st, C) {
    const lit = st === "lit" || st === "fire", emb = st === "embers", warm = lit ? 1 : emb ? 0.5 : 0;
    const fx = 12, ftop = 22, back = -21.5;
    const inBox = (x, y, z) => abs(x) < fx + 0.7 && y > back - 0.7 && z < ftop + 5.8 && (z < ftop || (x / fx) ** 2 + ((z - ftop) / 5.2) ** 2 < 1.08);
    const firebox = { bb: [-fx, back, 0.8, fx, -9, ftop + 5.4], g: (x, y, z) => { const a = Box(-fx, fx, back, -8, 1.2, ftop).g(x, y, z, 0); const b = sqrt((x / fx) ** 2 + ((z - ftop) / 5.2) ** 2) - 1; return min(a, smax(b * 5, smax(back - y, y + 8, 0), 0)); } };
    // the chimney breast
    S.box(-26, 26, -24, -10, 0, 66, "stone", { part: "breast", cut: [firebox], tex: (x, y, z, n) => {
      if (inBox(x, y, z)) { const glowy = warm * max(0, 1 - z / 20); const brick = (floor(z / 2.5) + floor((abs(n[0]) > 0.5 ? y : x) / 4 + (floor(z / 2.5) % 2) * 0.5)) % 2; return floor(z * 2.5) % 6 === 0 ? { m: "soot", a: -0.3 + glowy } : { m: glowy > 0.25 ? "brick" : "soot", a: -0.1 + glowy * 0.6 + brick * 0.06 }; }
      const u = abs(n[1]) > 0.5 ? x : abs(n[0]) > 0.5 ? y : x; return abs(n[2]) > 0.5 ? stoneTex(x + 40, y + 60, 11) : stoneTex(u + 40, z, 7); } });
    // (turned into a corner, "SE": the stone fills the corner behind the breast, from the left wall to the back wall)
    if (C?.rot === "SE" || C?.rot === "SW") S.fn([-27, -53, 0, 27, -23.5, 66], (x, y, z) => Math.max(y + 24, (Math.abs(x) - 53 - y) * Math.SQRT1_2, -z, z - 66), "stone", { part: "breast", tex: (x, y, z, n) => (Math.abs(n[2]) > 0.5 ? stoneTex(x + 40, y + 60, 11) : stoneTex(x - y + 40, z, 7)) });
    S.box(-3, 3, -10.6, -9.4, ftop + 1, ftop + 6.6, "stone", { part: "key", tex: () => 0.15 });                      // the keystone
    // the mantel: an oak shelf on stone corbels, its bead
    for (const x of [-22, 16]) S.box(x, x + 6, -11.5, -9.6, 33, 37, "stone", { part: "corbel" + x, tex: (xx, y, z) => (z < 34 ? -0.2 : 0.1) });
    S.box(-29, 29, -15, -8, 37, 39.6, "oak", { part: "mantel", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - 38.3) < 0.45 ? -0.32 : null) });
    // the hearthstone (two big flags), sooty by the mouth
    S.box(-28, 28, -10.4, 0, 0, 1.4, "hearthstone", { part: "hearth", tex: (x, y, z, n) => (abs(x - 2) < 0.45 && topF(n) ? { m: "mortar" } : abs(x) < 13 && y < -6 && topF(n) ? -0.25 : hash(floor(x / 2), floor(y / 2)) > 0.88 ? 0.15 : null) });
    // the ash bed, the andirons, the logs
    S.box(-10, 10, -20, -11, 0.8, 1.8, emb || lit ? "ember" : "ash", { part: "ash", flat: true, tex: (x, y) => (warm && hash(floor(x), floor(y * 2)) > 0.55 ? { c: hash(floor(x) + 3, floor(y)) > 0.5 ? "#ffc860" : "#ff8a3a", glow: true, d: 2 } : warm ? { m: "char" } : hash(floor(x), floor(y)) > 0.7 ? 0.2 : null) });
    for (const x of [-7, 7]) { S.rod([x, -12, 1.4], [x, -12, 6.5], 0.7, "iron", { part: "dog" + x }); S.ell(x, -12, 7.2, 1.2, 1.2, 1.2, "brass", { part: "dog" + x, d: 2 }); S.rod([x, -12, 3], [x, -19, 3], 0.6, "iron", { part: "dog" + x }); }
    const logM = warm ? "char" : "wood", embTex = (x, y, z, n) => { if (!warm) return abs(n[0]) > 0.7 ? { m: "pine" } : null; return hash(floor(x * 1.3), floor(z * 2)) > (lit ? 0.5 : 0.72) ? { c: hash(floor(x), 3) > 0.5 ? "#ffc860" : "#ff8a3a", glow: true, d: 2 } : null; };
    S.cylX(-15, 3.8, 1.9, -9.5, 9.5, logM, { part: "log1", tex: embTex });
    S.cylX(-17.5, 5.4, 1.7, -8.5, 8, logM, { part: "log2", tex: embTex });
    S.add(S.turned(Rod([-7, -14.5, 7], [7, -14.5, 7], 1.6), "z", [0, -14.5, 7], 0.35), logM, { part: "log3", tex: embTex });
    // kindling (laid, not yet lit; CATALOGUE C.1): a twist of newspaper and a nest of dry grass under the logs, split pine
    // sticks leaned in a little tent over them, two more crossed on top — the fire sim's "kindling" state
    if (st === "kindling") {
      S.ell(-1.5, -12.6, 2.2, 3.2, 1.6, 1.3, "paper", { part: "tinder", tex: (x, y, z) => (hash(floor(x * 1.5), floor(z * 2 + y)) > 0.7 ? -0.3 : floor(x * 2 + z) % 3 === 0 ? 0.15 : null) });
      S.ell(2.4, -13, 1.9, 2.4, 1.4, 1.1, "flax", { part: "tinder2", tex: (x, y, z) => (hash(floor(x * 2), floor(y * 2 + z)) > 0.6 ? -0.25 : 0.1) });
      for (const [x0, x1, a] of [[-5, -1.6, 0], [5.4, 1.8, 0], [-3.2, -0.4, 1], [3.6, 0.6, 1], [-0.6, 1.4, 2]]) S.rod([x0, -11.4 - a * 0.9, 1.6], [x1, -14.6 - a * 0.5, 9.2 - a * 0.6], 0.55, "pine", { part: "stick" + a + x0, tex: (x, y, z, n) => (abs(n[2]) > 0.6 ? -0.15 : null) });
      for (const [y, s2] of [[-11.2, 1], [-12.6, -1]]) S.add(S.turned(Rod([-6, y, 10], [6, y, 10.4], 0.6), "z", [0, y, 10], s2 * 0.5), "pine", { part: "cross" + y });
    }
    return { lit, warm };
  }
  // the fieldstone fireplace: the chimney breast against the wall, a stone-arched firebox with a keystone, an oak mantel shelf
  // on corbels, the hearthstone in front; andirons and logs. cold: logs laid, grey ash; embers: charred logs, glowing coals;
  // lit: the logs burning (the flames are fireplace_fire, drawn over it at the same anchor)
  def("fireplace", { cat: "Hearth", label: "Stone fireplace with mantel", w: 58, d: 24, diag: true, states: ["cold", "embers", "lit", "kindling"], against: "wall", surface: { z: 39.6 },
    interact: { label: "Warm up by the fire" } }, (S, st, C) => { fireplaceModel(S, st, C); });
  // the fire: six frames of licking flames over the logs (a separate overlay so the base can be cached once): drawn over
  // "fireplace" (any rotation) at the same anchor; the stone hides it where it should
  const FIRE6 = ["f0", "f1", "f2", "f3", "f4", "f5"];
  function fireFn(f) {
    const ph = f / 6 * TAU, tongues = [[-8, 9, 0.0, 1], [-4, 14, 1.7, 2], [0, 17, 3.1, 1], [4, 13, 4.4, 2], [8, 9, 5.5, 1]];
    return (u, v) => {
      let I = 0; const x = u, y = v;
      for (const [cx, hh, p, sp] of tongues) {
        const h = hh * (0.8 + 0.25 * sin(ph * sp + p)), sway = sin(ph * sp + p + y * 0.35) * y * 0.08, t = y / h;
        if (t < 0 || t > 1) continue;
        const wd = 3.4 * Math.pow(1 - t, 0.75) + 0.4, d = abs(x - cx - sway) / wd;
        if (d < 1) I = max(I, (1 - d) * (1 - t * 0.55));
      }
      I = max(I, max(0, 1 - abs(x) / 11) * max(0, 1 - y / 4) * 0.9);
      if (I <= 0.06) { const sr = hash(f * 7 + u, v); return v > 10 && sr > 0.993 ? "#ffd24a" : null; }
      return I > 0.7 ? "#fff6c0" : I > 0.45 ? "#ffd24a" : I > 0.22 ? "#ff9a30" : "#d8542a";
    };
  }
  def("fireplace_fire", { cat: "Hearth", label: "Fireplace fire (overlay, 6 frames)", w: 58, d: 24, diag: true, states: FIRE6, against: "wall", mount: "overlay", on: { name: "fireplace", state: "lit", dx: 0, dy: 0 },
    anim: { f: { frames: FIRE6, fps: 8 } }, only: (raw) => { for (let i = 0; i < raw.pPrim.length; i++) if (raw.pPrim[i] !== 9999) raw.pPrim[i] = -1; return raw; } }, (S, st, C) => {
    fireplaceModel(S, "fire", C);
    S.bill(0, -15, 2.5, 26, 20, fireFn(C.frame), { bias: 2, d: 2.6, rots: ["S", "SE", "SW"] });   // (from the side and the back the stone hides it)
  });

  // the fireplace tools: a wrought-iron stand with a brass knob; poker, shovel, tongs and a hearth brush hung on its crossbar
  def("fireplace_tools", { cat: "Hearth", label: "Fireplace tools on a stand", w: 10, d: 10, mirrorEW: false }, (S) => {
    S.cyl(0, -5, 3.6, 0, 1.2, "iron", { part: "base" }); S.rod([0, -5, 1], [0, -5, 25], 0.6, "iron", { part: "post" }); S.ell(0, -5, 25.8, 1.2, 1.2, 1.2, "brass", { part: "knob", d: 3 });
    S.torus(0, -5, 22.5, 3.2, 0.45, "z", "iron", { part: "ring" });
    const tool = (ang, kind, i) => {
      const x = cos(ang) * 3.2, y = -5 + sin(ang) * 3.2, part = "t" + i;
      S.ell(x, y, 24, 0.8, 0.8, 1.2, "brass", { part, d: 2 }); S.rod([x, y, 23], [x * 1.2, y + (y + 5) * 0.2, 4.5], 0.45, "iron", { part });
      const bx = x * 1.2, by = y + (y + 5) * 0.2;
      if (kind === "shovel") S.box(bx - 1.6, bx + 1.6, by - 0.3, by + 0.3, 1.4, 5, "iron", { part });
      else if (kind === "brush") S.cyl(bx, by, 1.4, 1.4, 5.5, "broom", { part, prof: (t) => 1 - t * 0.4 });
      else if (kind === "tongs") { S.rod([bx - 0.5, by, 4.6], [bx - 1, by, 1.5], 0.4, "iron", { part }); S.rod([bx + 0.5, by, 4.6], [bx + 1, by, 1.5], 0.4, "iron", { part }); }
      else S.rod([bx, by, 4.6], [bx + 0.8, by, 1.6], 0.45, "iron", { part });
    };
    tool(PI * 0.25, "poker", 0); tool(PI * 0.75, "shovel", 1); tool(PI * 1.25, "tongs", 2); tool(PI * 1.75, "brush", 3);
  });

  // the log basket: a willow basket with end handles, split oak and birch logs; low: a couple left
  def("log_basket", { cat: "Hearth", label: "Log basket", w: 24, d: 14, states: ["full", "low"], mirrorEW: false }, (S, st) => {
    const weave = (x, y, z) => { const ang = atan2(y + 7, x); return ((floor(ang * 7) + floor(z / 1.6)) % 2 ? -0.1 : 0.12) + (floor(z) % 3 === 0 ? -0.12 : 0); };
    S.vessel(0, -7, 10.5, 0, 8.5, "willow", { ry: 6.2, t: 0.9, prof: (t) => 0.85 + 0.15 * t, part: "basket", tex: weave });
    S.torus(0, -7, 8.5, 10.4, 0.7, "z", "willow", { R2: 6.1, part: "basket" });
    for (const sx of [-1, 1]) S.torus(sx * 10.8, -7, 8.8, 2.4, 0.6, "x", "willow", { R2: 2.2, part: "h" + sx, clip: [Box(-14, 14, -12, -2, 8.6, 14)] });
    const logs = st === "full" ? [[-4, -9, 8.6, "oak"], [3, -9.5, 8.4, "birch"], [-1, -5.5, 9.6, "birch"], [5, -5, 9.2, "oak"], [-5.5, -4.5, 8.8, "oak"], [1, -7.5, 11.2, "oak"]] : [[-2, -8, 4.5, "oak"], [3, -6, 5, "birch"]];
    logs.forEach(([x, y, z, k], i) => S.add(S.turned(Rod([x - 7, y, z], [x + 7, y, z], 1.7), "z", [x, y, z], (i % 3 - 1) * 0.25), k === "birch" ? "wool" : "wood", { part: "log" + i, tex: (xx, yy, zz, n) => (abs(n[0]) > 0.7 ? { m: k === "birch" ? "pine" : "oak", a: 0.1 } : k === "birch" && hash(floor(xx * 0.8), floor(zz)) > 0.8 ? { m: "night" } : null) }));
  });

  // the firescreen: a three-panel folding screen, brass frames with finials round iron mesh, standing on little feet
  def("firescreen", { cat: "Hearth", label: "Folding firescreen", w: 32, d: 8, mirrorEW: true }, (S) => {
    const panelAt = (a, b, part) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L = sqrt(dx * dx + dy * dy), ux = dx / L, uy = dy / L;
      const bb = [min(a[0], b[0]) - 1, min(a[1], b[1]) - 1, 1, max(a[0], b[0]) + 1, max(a[1], b[1]) + 1, 20];
      S.fn(bb, (x, y, z) => { const t = (x - a[0]) * ux + (y - a[1]) * uy, d = abs((x - a[0]) * -uy + (y - a[1]) * ux); return max(d - 0.45, -t, t - L, 2.4 - z, z - 18.6); }, "iron", { part, flat: true, a: 0.45, tex: (x, y, z) => ((floor(z) + floor((x - a[0]) * ux + (y - a[1]) * uy)) % 2 ? -0.18 : 0.08) });
      for (const p of [a, b]) { S.rod([p[0], p[1], 0], [p[0], p[1], 19.4], 0.65, "brass", { part }); S.ell(p[0], p[1], 20.3, 0.9, 0.9, 0.9, "brass", { part, d: 2 }); }
      S.rod([a[0], a[1], 19], [b[0], b[1], 19], 0.55, "brass", { part }); S.rod([a[0], a[1], 2.2], [b[0], b[1], 2.2], 0.55, "brass", { part });
    };
    panelAt([-15, -7], [-7, -1.5], "p1"); panelAt([-7, -1.5], [7, -1.5], "p2"); panelAt([7, -1.5], [15, -7], "p3");
  });

  // =============================================================================================================== RUGS
  // rugs are flat (a wool cloth a px thick): their rotations are the footprint's orientation. Each is a family of sizes, its
  // colourways the states.
  const RUGC = {
    harvest: ["rust", "mustard", "brown", "wool", "madder", "mustard"], indigo: ["indigo", "wool", "navy", "madder", "wool", "indigo"],
    meadow: ["sage", "rose", "wool", "moss", "mustard", "rose"], plum: ["plum", "wool", "rose", "brown", "mustard", "plum"],
  };
  const rugInk = { harvest: "#5a2a1e", indigo: "#2a3050", meadow: "#3e5232", plum: "#3e2840" };
  function braided(name, label, w, d) {
    def(name, { cat: "Rugs", label, w, d, states: Object.keys(RUGC), mount: "flat", solid: false, mirrorEW: true }, (S, st) => {
      const C = RUGC[st] || RUGC.harvest, rings = max(6, round(min(w, d) / 3.2)), rx = w / 2, ry = d / 2;
      S.cyl(0, -ry, rx, 0, 1, C[0], { ry, part: "rug", flat: true, a: 0.5, ink: rugInk[st], tex: (x, y) => {
        const u = x / rx, v = (y + ry) / ry, r = sqrt(u * u + v * v), q = (1 - r) * rings, ring = clamp(floor(q), 0, rings - 1), fr = q - ring;
        const m = C[ring % C.length], st2 = (floor(atan2(v, u) * (6 + ring * 3) / PI + fr * 2) % 2 + 2) % 2;
        return fr < 0.16 ? { m, a: -0.32 } : { m, a: st2 ? 0.12 : -0.06 };
      } });
    });
  }
  braided("rug_braided_s", "Braided rug, small oval", 30, 18);
  braided("rug_braided_m", "Braided rug, oval", 46, 28);
  braided("rug_braided_l", "Braided rug, large oval", 66, 38);
  for (const [n, l] of [["rug_braided_s", "Braided rug, small oval"], ["rug_braided_m", "Braided rug, oval"], ["rug_braided_l", "Braided rug, large oval"]]) sized(n, "wd", (w, d) => braided(n, l, w, d));
  // the rag runner: hit-and-miss stripes of torn rags woven on a cotton warp, a darker border band near each end, warp fringes
  const RAGC = { red: ["madder", "rust", "wool", "brown", "rose"], blue: ["indigo", "navy", "wool", "calico", "sage"], earth: ["brown", "mustard", "moss", "wool", "rust"] };
  function runner(name, label, w, d) {
    def(name, { cat: "Rugs", label, w, d, states: Object.keys(RAGC), mount: "flat", solid: false, mirrorEW: true }, (S, st) => {
      const C = RAGC[st] || RAGC.red;
      S.box(-w / 2, w / 2, -d + 2, -2, 0, 1, C[0], { part: "rug", flat: true, a: 0.5, ink: "#3a2a24", tex: (x, y) => {
        const yy = -y - 2, row = floor(yy / 2.4), endBand = yy < 4 || yy > d - 8;
        if (endBand) return { m: (floor(yy) % 3 === 0) ? "wool" : C[1], a: 0 };
        const m = C[floor(hash(row, 3) * C.length)], speck = hash(floor(x / 3) + row * 5, row) > 0.88 ? C[floor(hash(row, floor(x)) * C.length)] : m;
        return { m: speck, a: (floor(x) + row) % 2 ? 0.08 : -0.06 };
      } });
      for (const y of [-1.2, -d + 1.2]) for (let x = -w / 2 + 1; x < w / 2; x += 2) S.box(x - 0.4, x + 0.4, y - 1, y + 1, 0, 0.8, "wool", { part: "fringe", flat: true, a: 0.7, ink: "#5a4a3a", d: 1.5 });
    });
  }
  runner("rug_runner_s", "Rag runner, short", 18, 40);
  runner("rug_runner_l", "Rag runner, long", 22, 70);
  for (const [n, l] of [["rug_runner_s", "Rag runner, short"], ["rug_runner_l", "Rag runner, long"]]) sized(n, "wd", (w, d) => runner(n, l, w, d));
  // the hooked rug: a dark wool ground, a rose-and-leaves centre, a scalloped border, corner blooms
  const HOOK = { night: ["night", "madder", "rose", "moss", "mustard", "wool"], oat: ["wool", "madder", "rose", "moss", "brown", "indigo"] };
  function hooked(name, label, w, d) {
    def(name, { cat: "Rugs", label, w, d, states: Object.keys(HOOK), mount: "flat", solid: false, mirrorEW: true }, (S, st) => {
      const C = HOOK[st] || HOOK.night, hw = w / 2, hd = d / 2;
      S.box(-hw, hw, -d, 0, 0, 1, C[0], { part: "rug", flat: true, a: 0.5, ink: "#2a2230", tex: (x, y) => {
        const u = x, v = y + hd, ex = hw - abs(u), ey = hd - abs(v), e = min(ex, ey);
        if (e < 2.2) return { m: C[4], a: e < 1 ? -0.2 : 0.05 };
        if (e < 3.4) return { m: C[0], a: -0.15 };
        const ang = atan2(v, u * hd / hw), r = sqrt((u / (hw * 0.42)) ** 2 + (v / (hd * 0.5)) ** 2);
        if (r < 0.32) return { m: C[1], a: (sin(ang * 5 + r * 9) > 0 ? 0.15 : -0.1) };
        if (r < 0.62) return { m: C[2], a: sin(ang * 5) > 0.3 ? 0.18 : 0 };
        if (r < 1 && abs(sin(ang * 2)) > 0.75) return { m: C[3], a: r < 0.8 ? 0.1 : -0.1 };
        for (const [cx, cy] of [[-hw + 7, -hd + 7], [hw - 7, -hd + 7], [-hw + 7, hd - 7], [hw - 7, hd - 7]]) { const rr = sqrt((u - cx) ** 2 + (v - cy) ** 2); if (rr < 1.5) return { m: C[5] }; if (rr < 3) return { m: C[1], a: 0.05 }; }
        return (floor(u) + floor(v)) % 3 === 0 ? -0.05 : 0;
      } });
    });
  }
  hooked("rug_hooked_m", "Hooked rug", 40, 26);
  hooked("rug_hooked_l", "Hooked rug, large", 54, 34);
  for (const [n, l] of [["rug_hooked_m", "Hooked rug"], ["rug_hooked_l", "Hooked rug, large"]]) sized(n, "wd", (w, d) => hooked(n, l, w, d));
  // the woven square: a coverlet-weave check of wool on a coloured ground, a border, fringe on two ends
  const WOVE = { red: ["madder", "wool"], blue: ["indigo", "wool"], green: ["moss", "wool"], gold: ["mustard", "brown"] };
  function woven(name, label, w) {
    def(name, { cat: "Rugs", label, w, d: w, states: Object.keys(WOVE), mount: "flat", solid: false, mirrorEW: true }, (S, st) => {
      const [A, Bc] = WOVE[st] || WOVE.red, h = w / 2;
      S.box(-h, h, -w + 2, -2, 0, 1, A, { part: "rug", flat: true, a: 0.5, ink: "#33242a", tex: (x, y) => {
        const u = x + h, v = -y - 2, e = min(u, w - u, v, w - 4 - v);
        if (e < 1.5) return { m: A, a: -0.15 };
        if (e < 3) return { m: Bc, a: 0 };
        const cu = floor((u - 3) / 3), cv = floor((v - 3) / 3), mid = (cu + cv) % 2 === 0, tw = (floor(u) + floor(v)) % 2;
        return mid ? { m: Bc, a: tw ? 0.06 : -0.04 } : { m: A, a: tw ? 0.08 : -0.06 };
      } });
      for (const y of [-1.2, -w + 1.2]) for (let x = -h + 1; x < h; x += 2) S.box(x - 0.4, x + 0.4, y - 1, y + 1, 0, 0.8, "wool", { part: "fringe", flat: true, a: 0.7, ink: "#5a4a3a", d: 1.5 });
    });
  }
  woven("rug_woven_s", "Woven rug, small square", 24);
  woven("rug_woven_m", "Woven rug, square", 36);
  woven("rug_woven_l", "Woven rug, large square", 48);
  for (const [n, l] of [["rug_woven_s", "Woven rug, small square"], ["rug_woven_m", "Woven rug, square"], ["rug_woven_l", "Woven rug, large square"]]) sized(n, "w", (w) => woven(n, l, w));

  // ============================================================================================================= LIGHTS
  // every light is a flame (§12, §14). States: out, then four flicker frames lit…lit3 (anim.lit)
  const LIT = ["out", "lit", "lit1", "lit2", "lit3"], LITANIM = { lit: { frames: ["lit", "lit1", "lit2", "lit3"], fps: 6 } };
  const isLit = (st) => st !== "out";
  function candle(S, x, y, z, h, st, f, part, o = {}) {
    S.cyl(x, y, o.r || 0.95, z, z + h, "wax", { part, d: 2, prof: o.drip ? (t) => (t > 0.8 ? 1.15 : 1) : null });
    S.rod([x, y, z + h], [x, y, z + h + 0.9], 0.3, "soot", { part, d: 2 });
    if (isLit(st)) S.bill(x, y, z + h + 1.2, 5, 9, flameFn(f + (o.ph || 0), o.big), { bias: 3 });
  }

  // the table lamp: a kerosene lamp — a pressed-glass font on a brass foot, the brass collar and burner with its wick key, the
  // tall glass chimney (glowing warm when lit)
  def("lamp_table", { cat: "Lights", label: "Oil lamp (table)", w: 8, d: 8, states: LIT, mount: "table", solid: false, interact: { label: "Light the lamp" }, anim: LITANIM, mirrorEW: true }, (S, st, C) => {
    const lit = isLit(st);
    S.cyl(0, -4, 3.2, 0, 1.4, "brass", { part: "foot", prof: (t) => 1 - t * 0.25 });
    S.cyl(0, -4, 1.2, 1.4, 3, "brass", { part: "foot" });
    S.ell(0, -4, 5.6, 3.4, 3.4, 2.8, "glass", { part: "font", tex: (x, y, z) => (z < 5.2 ? { m: "mustard", a: 0.15 } : null) });
    S.cyl(0, -4, 1.8, 8, 9.6, "brass", { part: "collar" }); S.cyl(0, -4, 1.5, 9.6, 10.6, "brass", { part: "burner", prof: (t) => 1 - t * 0.2 });
    S.rod([1.4, -4, 9.8], [2.8, -3.4, 9.8], 0.4, "brass", { part: "key", d: 3 });
    S.cyl(0, -4, 1.9, 10.6, 20, lit ? "glassLit" : "glass", { part: "chimney", prof: (t) => (t < 0.35 ? 0.85 + 0.25 * sin(t / 0.35 * PI) : 0.66), a: lit ? 0.62 : 0.5 });
    if (lit) S.bill(0, -4, 11, 5, 8, flameFn(C.frame, true), { bias: 4, over: true });
  });

  // the hanging lamp: a brass hall lamp on three chains from a ceiling canopy, a white milk-glass dome shade, the font in a
  // brass ring, a glass chimney and smoke bell (the anchor: the floor point under it; meta.z: the height of its bottom)
  def("lamp_hanging", { cat: "Lights", label: "Hanging oil lamp", w: 18, d: 18, states: LIT, mount: "overhead", z: 36, solid: false, against: "free", interact: { label: "Light the lamp" }, anim: LITANIM, mirrorEW: true }, (S, st, C) => {
    const lit = isLit(st), cy = -9;
    S.ell(0, cy, 2.6, 2.6, 2.6, 2.6, "brass", { part: "font" });
    S.torus(0, cy, 4, 6.2, 0.6, "z", "brass", { part: "ring" });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; S.rod([cos(a) * 6.2, cy + sin(a) * 6.2, 4], [0, cy, 4], 0.4, "brass", { part: "ring" }); }
    S.cyl(0, cy, 1.4, 4.4, 6, "brass", { part: "burner" });
    S.cyl(0, cy, 6.4, 6.5, 10.5, "milkglass", { part: "shade", prof: (t) => 1 - t * t * 0.62, a: lit ? 0.72 : 0.5, cut: [Cyl(0, cy, 1.6, 1.6, 5, 13)], tex: (x, y, z) => (lit && z < 7.6 ? { c: "#fff2c0", glow: true } : null) });
    S.cyl(0, cy, 1.3, 6, 14, lit ? "glassLit" : "glass", { part: "chimney" });
    S.cyl(0, cy, 2.2, 14.5, 15.8, "brass", { part: "bell", prof: (t) => 1 - t * 0.5 });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; S.rod([cos(a) * 6, cy + sin(a) * 6, 4.6], [0, cy, 30], 0.35, "brass", { part: "chain", d: 2, tex: (x, y, z) => (floor(z) % 2 ? 0.2 : -0.2) }); }
    S.cyl(0, cy, 1.8, 30, 31, "brass", { part: "canopy", prof: (t) => 0.6 + t * 0.4 });
    if (lit) S.bill(0, cy, 10.6, 5, 8, flameFn(C.frame, false), { bias: 4, over: true });
  });

  // a brass candlestick (a turned stem with a knop, a drip pan) with a tallow candle; and the pair (as one piece, for a mantel)
  function stick(S, x, y, st, f, part, ph) {
    S.cyl(x, y, 2.6, 0, 1.1, "brass", { part, prof: (t) => 1 - t * 0.2 });
    S.cyl(x, y, 0.9, 1.1, 8.2, "brass", { part, prof: (t) => (abs(t - 0.45) < 0.12 ? 1.7 : t < 0.1 ? 1.5 : 0.85) });
    S.cyl(x, y, 1.8, 8.2, 8.9, "brass", { part }); S.cyl(x, y, 1.15, 8.9, 10, "brass", { part });
    candle(S, x, y, 10, 6.5, st, f, part + "c", { ph });
  }
  def("candlestick_brass", { cat: "Lights", label: "Candlestick (brass)", w: 6, d: 6, states: LIT, mount: "table", solid: false, interact: { label: "Light the candle" }, anim: LITANIM, mirrorEW: true }, (S, st, C) => stick(S, 0, -3, st, C.frame, "s", 0));
  def("candlestick_pair", { cat: "Lights", label: "Candlesticks (a pair)", w: 16, d: 6, states: LIT, mount: "table", solid: false, interact: { label: "Light the candles" }, anim: LITANIM, mirrorEW: true }, (S, st, C) => { stick(S, -5, -3, st, C.frame, "a", 0); stick(S, 5, -3, st, C.frame, "b", 2); });

  // the chamberstick: a blue graniteware saucer with a finger loop, a stubby candle (the bedtime candle)
  def("chamberstick", { cat: "Lights", label: "Chamberstick", w: 12, d: 10, states: LIT, mount: "table", solid: false, interact: { label: "Light the candle" }, anim: LITANIM }, (S, st, C) => {
    const spk = (x, y, z) => (hash(floor(x * 2), floor(y * 2 + z)) > 0.86 ? "#ffffff" : null);
    S.vessel(0, -5, 4.4, 0, 1.6, "gw", { t: 0.6, part: "dish", tex: spk });
    S.torus(0, -5, 1.6, 4.3, 0.45, "z", "gw", { part: "dish" });
    S.cyl(0, -5, 1.4, 0.8, 3, "gw", { part: "socket", tex: spk });
    S.torus(5.2, -5, 1.4, 1.5, 0.5, "y", "gw", { R2: 1.3, part: "loop", d: 2 });
    candle(S, 0, -5, 3, 3.6, st, C.frame, "c", { drip: true });
  });

  // the tin lantern: a pierced-tin barn lantern (its punched pattern glows when lit), a cone top with a ring
  def("lantern_tin", { cat: "Lights", label: "Pierced tin lantern", w: 8, d: 8, states: LIT, mount: "table", solid: false, interact: { label: "Light the lantern" }, anim: LITANIM, mirrorEW: true }, (S, st, C) => {
    const lit = isLit(st), f = C.frame;
    S.cyl(0, -4, 3.4, 0, 1, "tin", { part: "body" });
    S.cyl(0, -4, 3.1, 1, 10.5, "tin", { part: "body", tex: (x, y, z) => {
      const ang = atan2(y + 4, x), u = ang * 3.1 * 2, row = floor(z * 0.9), pat = (floor(u) + row) % 2 === 0 && z > 2 && z < 9.6 && abs((u % 1 + 1) % 1 - 0.5) < 0.5;
      const hole = pat && ((floor(u) * 3 + row * 5) % 4 === 0 || abs(z - 6) < 0.5);
      if (!hole) return abs(z - 1.6) < 0.5 || abs(z - 9.8) < 0.5 ? 0.25 : null;
      return lit ? { c: (floor(u) + f + row) % 3 ? "#ffd27a" : "#fff2a0", glow: true, d: 2.6 } : { m: "soot", a: 0.3 };
    } });
    S.cyl(0, -4, 3.3, 10.5, 14, "tin", { part: "cone", prof: (t) => 1 - t * 0.82 });
    S.torus(0, -4, 15.6, 1.4, 0.45, "y", "tin", { R2: 1.6, part: "ring", d: 2 });
  });

  // the candle chandelier: a turned pine hub on a chain, six wrought-iron arms with drip cups and candles
  def("chandelier_candle", { cat: "Lights", label: "Candle chandelier", w: 28, d: 28, states: LIT, mount: "overhead", z: 36, solid: false, interact: { label: "Light the candles" }, anim: LITANIM, mirrorEW: true }, (S, st, C) => {
    const cy = -14;
    S.cyl(0, cy, 2.6, 0, 9, "pine", { part: "hub", prof: (t) => (t < 0.2 ? 0.5 + t * 2.4 : abs(t - 0.55) < 0.15 ? 1.2 : 0.75) });
    S.ell(0, cy, 0.6, 1, 1, 1, "pine", { part: "hub", d: 2 });
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + PI / 6, ex = cos(a) * 11, ey = cy + sin(a) * 11 * 0.95, part = "arm" + i;
      S.rod([0, cy, 3.5], [ex * 0.55, cy + (ey - cy) * 0.55, 2.6], 0.45, "iron", { part }); S.rod([ex * 0.55, cy + (ey - cy) * 0.55, 2.6], [ex, ey, 4.6], 0.45, "iron", { part });
      S.cyl(ex, ey, 1.7, 4.6, 5.4, "iron", { part });
      candle(S, ex, ey, 5.4, 4.5, st, C.frame, part + "c", { ph: i, r: 0.8 });
    }
    S.rod([0, cy, 9], [0, cy, 30], 0.45, "iron", { part: "chain", d: 2, tex: (x, y, z) => (floor(z) % 2 ? 0.25 : -0.2) });
    S.torus(0, cy, 9.6, 1, 0.4, "y", "iron", { part: "chain" });
  });

  // ============================================================================================================== DECOR
  // the grandfather clock: a walnut longcase (bracket-footed plinth, the trunk with its glazed door, the hood on columns, the
  // arched bonnet with three brass finials), a painted moon dial; the brass pendulum swings behind the glass (8 frames)
  const SWING = ["swing0", "swing1", "swing2", "swing3", "swing4", "swing5", "swing6", "swing7"];
  // (the hands aren't in the art: the game draws them from the game time over the face meta.clockFace names — x, y, z its
  // middle in model px, r the dial, hour / min the hands' lengths, rots the views that show it: PLAN §9.1, CATALOGUE C.3)
  def("clock_grandfather", { cat: "Decor", label: "Grandfather clock", w: 20, d: 10, states: SWING, against: "wall", interact: { label: "Look at the clock" },
    anim: { swing: { frames: SWING, fps: 4 } }, mirrorEW: true, clockFace: clockViews({ x: 0, y: -0.6, z: 48.5, r: 4.9, hour: 3.2, min: 4.2, rots: ["S"] }, 20, 10) }, (S, st, C) => {
    const R = "walnut", ang = 0.24 * sin(C.frame / 8 * TAU);
    S.box(-10, 10, -10, 0, 1.5, 13, R, { part: "plinth", grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, -7, 7, 4, 10.5) : null) });
    for (const x of [-10, 7.6]) S.box(x, x + 2.4, -10, 0.2, 0, 2, R, { part: "plinth" });
    S.box(-10.6, 10.6, -10.6, 0.4, 12.6, 14, R, { part: "mould1" });
    const win = Box(-4.5, 4.5, -5, 2, 17, 37);
    S.box(-8, 8, -9.5, -1, 14, 40, R, { part: "trunk", grain: "z", cut: [win], tex: (x, y, z, n) => (y > -5.2 && abs(x) < 4.6 && z > 16.8 && z < 37.2 ? { m: "soot", a: 0.15 } : null) });
    S.box(-6, 6, -1.4, -0.6, 15.6, 38.4, R, { part: "door", grain: "z", cut: [Box(-4.5, 4.5, -3, 1, 17, 37)] });
    S.box(-4.5, 4.5, -5.6, -4.8, 17, 37, "soot", { part: "inside", a: 0.3 });
    // the pendulum and the weights behind the glass
    const px = sin(ang) * 16, pz = 40 - cos(ang) * 16;
    S.rod([0, -3.5, 39.5], [px * 0.95, -3.5, pz + 1.2], 0.4, "brass", { part: "pend", d: 2 }); S.cylY(px, pz, 2.6, -4, -2.6, "brass", { part: "pend", d: 2 });
    for (const x of [-2.8, 2.8]) S.cyl(x, -4.4, 0.9, 30, 36, "brass", { part: "wt" + x });
    S.box(-9, 9, -10, 0, 40, 41.6, R, { part: "mould2" });
    // the hood: columns, the dial board, the bonnet
    S.box(-9, 9, -10, -0.6, 41.6, 57, R, { part: "hood", grain: "z", tex: (x, y, z, n) => {
      if (!front(n)) return null;
      const dz = z - 48.5, r = sqrt(x * x + dz * dz);
      if (r < 5.6) { if (r > 4.9) return { m: "brass", a: x < 0 ? 0.25 : -0.1 }; const a = atan2(dz, x);
        if (r < 0.6) return { c: "#2a2236", d: 3 };   // (the hub; the hands: meta.clockFace)
        if (r > 3.8 && r < 4.6 && (floor((a + PI) / (TAU / 12) + 0.5) % 1 === 0) && abs(((a + PI) / (TAU / 12)) % 1 - 0.5) > 0.38) return { c: "#2a2236", d: 2 };
        return { m: "cream", a: 0.25 }; }
      if (dz > 5 && dz < 8 && abs(x) < 5.5) { const mr = sqrt((x + 1.5) ** 2 + (dz - 6.5) ** 2); return mr < 1.4 ? { c: "#fff6c0", d: 2 } : { m: "navy", a: 0.1 }; }
      return abs(x) > 7.2 ? 0.2 : null; } });
    for (const x of [-8.4, 8.4]) S.cyl(x, -0.4, 0.9, 41.6, 57, R, { part: "col" + x, prof: (t) => (t < 0.06 || t > 0.94 ? 1.4 : 1) });
    S.fn([-10, -10.6, 57, 10, 0.4, 63], (x, y, z) => smax(Box(-10, 10, -10.6, 0.4, 57, 66).g(x, y, z, 0), (z - 57) - (3 + 3 * sqrt(max(0, 1 - (x / 10) ** 2))) , 0), R, { part: "bonnet", grain: "x" });
    for (const [x, z] of [[-8.6, 61], [0, 64], [8.6, 61]]) S.ell(x, -2, z, 1.1, 1.1, 1.5, "brass", { part: "fin" + x, d: 3 });
  });

  // the mantel clock: a walnut arched case on little feet, a brass bezel round a cream dial
  def("clock_mantel", { cat: "Decor", label: "Mantel clock", w: 14, d: 6, mount: "table", solid: false, interact: { label: "Look at the clock" }, mirrorEW: true, clockFace: clockViews({ x: 0, y: 0, z: 7, r: 2.7, hour: 1.6, min: 2.2, rots: ["S"] }, 14, 6) }, (S) => {
    S.box(-7, 7, -6, 0, 0, 1.2, "walnut", { part: "base" });
    S.box(-6, 6, -5.5, -0.5, 1.2, 8, "walnut", { part: "case", grain: "x" });
    S.cylY(0, 8, 6, -5.5, -0.5, "walnut", { r2: 4, part: "case", clip: [Box(-7, 7, -6, 0, 8, 14)] });
    S.cylY(0, 7, 3.3, -0.7, 0, "cream", { part: "dial", flat: true, a: 0.65, tex: (x, y, z) => { const dz = z - 7, r = sqrt(x * x + dz * dz); if (r > 2.7) return { m: "brass", a: x < 0 ? 0.25 : -0.05 }; return null; } });   // (the hands: meta.clockFace)
    for (const x of [-5.6, 5.6]) S.ell(x, -1, 0.4, 0.9, 0.9, 0.6, "brass", { part: "ft" + x, d: 2 });
  });

  // ---- pictures: a moulded frame (gilt / walnut / oak) round a picture, hung on a wire from a nail. Rotations = the wall
  // they hang on (S: on the back wall, facing us; E: on the west wall; N: on the front wall, seen from behind; W: east wall)
  function picture(name, label, w, h, frameM, img, o = {}) {
    def(name, { cat: "Decor", label, w: w % 2 ? w + 1 : w, d: 4, against: "wall", mount: "wall", z: o.z ?? 40, solid: false, interact: { label: o.look || "Look at the picture" }, mirrorEW: true }, (S) => {
      const hw = w / 2, t = o.t ?? 2;
      S.box(-hw, hw, -3.4, -1.2, 0, h, frameM, { part: "frame", cut: [Box(-hw + t, hw - t, -2.6, 0, t, h - t)], tex: (x, y, z, n) => { if (!front(n)) return null; const e = min(x + hw, hw - x, z, h - z); return e < 0.9 ? 0.25 : e > t - 0.9 ? -0.25 : null; } });
      S.box(-hw + t, hw - t, -3.4, -2.4, t, h - t, "paper", { part: "pic", flat: true, a: 0.55, tex: (x, y, z) => img((x + hw - t) / (w - 2 * t), (h - t - z) / (h - 2 * t), x, z) });
      S.box(-hw + 0.5, hw - 0.5, -4, -3.4, 0.5, h - 0.5, "wood", { part: "back" });
      S.rod([-hw + 2, -3.8, h - 1.5], [0, -3.9, h + 3.5], 0.35, "iron", { part: "wire" }); S.rod([hw - 2, -3.8, h - 1.5], [0, -3.9, h + 3.5], 0.35, "iron", { part: "wire" });
      S.ell(0, -3.9, h + 3.8, 0.7, 0.7, 0.7, "brass", { part: "nail", d: 3 });
    });
  }
  const sep = (a) => ({ m: "sepia", a });
  // a tintype-style portrait: an oval mat, the sitter in sepia
  const portrait = (kind) => (u, v) => {
    const ou = (u - 0.5) / 0.42, ov = (v - 0.5) / 0.46; if (ou * ou + ov * ov > 1) return { m: "cream", a: 0.15 + (ou * ou + ov * ov > 1.25 ? 0 : -0.25) };
    const hu = (u - 0.5) / 0.16, hv = (v - 0.4) / 0.21, head = hu * hu + hv * hv < 1;
    const body = ((u - 0.5) / 0.34) ** 2 + ((v - 1.0) / 0.36) ** 2 < 1;
    if (kind === "pa") { if (head) return v > 0.5 ? sep(-0.15) : hu < -0.3 ? sep(0.35) : sep(0.15); if (body) return abs(u - 0.5) < 0.05 && v < 0.85 ? sep(0.4) : sep(-0.3); }
    else { const bun = ((u - 0.5) / 0.1) ** 2 + ((v - 0.17) / 0.07) ** 2 < 1; if (bun || (head && v < 0.28)) return sep(-0.28); if (head) return hu < -0.3 ? sep(0.4) : sep(0.2); if (body) return v < 0.7 && abs(u - 0.5) < 0.08 ? sep(0.45) : sep(-0.05); }
    return sep(-0.38 + v * 0.15);
  };
  const farm = (u, v) => {
    const hz = 0.55 + 0.06 * sin(u * 7);
    if (u > 0.55 && u < 0.78 && v > 0.36 && v < 0.6) { if (v < 0.44 - abs(u - 0.665) * 0.6) return null; return v < 0.44 ? { m: "brown" } : abs(u - 0.665) < 0.04 && v > 0.5 ? { m: "brown", a: -0.2 } : { m: "paintRed" }; }   // the red barn
    if (v < 0.44 && v > 0.42 - abs(u - 0.665) * 0.6 + 0.0 && u > 0.53 && u < 0.8) return { m: "brown" };
    if (v < hz) return v < 0.2 ? { m: "blue", a: 0.1 } : { m: "blue", a: 0.35 };
    if (abs(u - 0.3 - (v - hz) * 0.8) < 0.05) return { m: "flax" };
    return { m: v < 0.75 ? "moss" : "sage", a: (floor(u * 30) + floor(v * 20)) % 5 === 0 ? -0.2 : 0 };
  };
  const sea = (u, v) => {
    const hz = 0.55;
    if (u > 0.3 && u < 0.62 && v > 0.22 && v < 0.6) { if (abs(u - 0.46) < 0.02 && v < 0.6) return { m: "brown" }; if (v > 0.5 && v < 0.62 && abs(u - 0.46) < 0.16 - (v - 0.5) * 0.6) return { m: "brown", a: -0.1 }; if (v < 0.5 && abs(u - 0.4) < 0.07 * (v - 0.2) / 0.3 + 0.01) return { m: "linen" }; if (v < 0.48 && u > 0.47 && u < 0.47 + 0.12 * (v - 0.22) / 0.26) return { m: "linen", a: -0.15 }; }
    if (v < hz) return { m: "blue", a: 0.35 - v * 0.3 };
    return { m: "navy", a: sin(u * 25 + v * 40) > 0.6 ? 0.3 : 0.05 };
  };
  const hills = (u, v) => {
    const m1 = 0.35 + 0.18 * abs(((u * 2.2) % 1) - 0.5) * 2, m2 = 0.6 + 0.08 * sin(u * 9);
    if (v < m1) return v < 0.18 ? { m: "mustard", a: 0.2 } : { m: "rose", a: 0.25 - v };
    if (v < m2) return { m: "indigo", a: v < m1 + 0.05 && abs(((u * 2.2) % 1) - 0.5) < 0.1 ? 0.45 : 0 };
    return { m: "moss", a: v > 0.85 ? -0.15 : 0.05 };
  };
  const flowers = (u, v) => {
    if (v > 0.62 && abs(u - 0.5) < 0.17 - (v - 0.62) * 0.15) return { m: "cobalt", a: u < 0.45 ? 0.2 : -0.05 };
    const blooms = [[0.38, 0.32, "red"], [0.6, 0.28, "mustard"], [0.5, 0.45, "rose"], [0.32, 0.5, "geranium"], [0.68, 0.48, "plum"]];
    for (const [bu, bv, m] of blooms) if ((u - bu) ** 2 + (v - bv) ** 2 < 0.008) return { m, a: (u - bu) + (v - bv) < 0 ? 0.25 : 0 };
    if (v > 0.3 && v < 0.65 && abs(u - 0.5) < 0.25 && hash(floor(u * 20), floor(v * 20)) > 0.55) return { m: "leaf", a: -0.1 };
    return { m: "night", a: 0.15 };
  };
  picture("picture_portrait_pa", "Portrait (Grandpa, tintype)", 14, 18, "walnut", portrait("pa"), { look: "Look at Grandpa's portrait" });
  picture("picture_portrait_ma", "Portrait (Grandma, tintype)", 14, 18, "gilt", portrait("ma"), { look: "Look at Grandma's portrait" });
  picture("picture_landscape_farm", "Picture: the farm", 26, 18, "oak", farm);
  picture("picture_landscape_sea", "Picture: a ship at sea", 26, 18, "walnut", sea);
  picture("picture_landscape_hills", "Picture: hills at sunset", 22, 16, "gilt", hills);
  picture("picture_flowers", "Picture: flowers in a vase", 16, 20, "gilt", flowers);

  // samplers: cross-stitch on linen, an oak frame
  function sampler(name, label, w, h, lines, extra) {
    picture(name, label, w, h, "oak", (u, v, x, z) => {
      const iw = w - 4, ih = h - 4, px = u * iw, py = v * ih;
      if (px < 1.2 || py < 1.2 || px > iw - 1.2 || py > ih - 1.2) return (floor(px) + floor(py)) % 2 ? { m: "madder" } : { m: "linen", a: 0.15 };
      for (let i = 0; i < lines.length; i++) {
        const s = lines[i], tw = s.length * 4 - 1, x0 = floor((iw - tw) / 2), y0 = 3 + i * 6;
        if (textInk(s, px - x0, py - y0)) return { m: ["madder", "indigo", "moss", "plum"][i % 4], d: 3 };
      }
      if (extra) { const r = extra(px, py, iw, ih); if (r) return r; }
      return (floor(px) + floor(py)) % 2 ? { m: "linen", a: 0.05 } : { m: "linen", a: 0.2 };
    }, { look: "Read the sampler", t: 2 });
  }
  sampler("sampler_alphabet", "Sampler: alphabet", 30, 36, ["ABCDEF", "GHIJKL", "MNOPQR", "STUVWX", "YZ 1890"], (px, py, iw, ih) => (py > ih - 4 && py < ih - 2 && floor(px) % 3 === 0 ? { m: "moss", d: 2 } : null));
  sampler("sampler_home", "Sampler: Home Sweet Home", 26, 32, ["HOME", "SWEET", "HOME"], (px, py, iw, ih) => {
    const hx = iw / 2, hy = ih - 9; const dx = px - hx, dy = py - hy;
    if (dy > -4 && dy < 0 && abs(dx) < (dy + 4) * 1.1) return { m: "madder", d: 2 };
    if (dy >= 0 && dy < 5 && abs(dx) < 3.6) return abs(dx) < 0.8 && dy > 2 ? { m: "brown", d: 2 } : { m: "mustard", d: 2 };
    if (dy > 5 && dy < 6.2 && abs(dx) < 8) return { m: "moss", d: 2 };
    return null;
  });

  // the pier mirror: a tall gilt-framed looking glass with a carved crest
  def("mirror_pier", { cat: "Decor", label: "Pier mirror (gilt)", w: 16, d: 4, against: "wall", mount: "wall", z: 26, solid: false, interact: { label: "Look in the mirror" }, mirrorEW: true }, (S) => {
    S.box(-8, 8, -3.2, -1, 0, 32, "gilt", { part: "frame", cut: [Box(-6, 6, -2.6, 0, 2, 30)], tex: (x, y, z, n) => (front(n) && (floor(x * 1.3) + floor(z * 1.3)) % 4 === 0 && (abs(x) > 6.6 || z < 1.4 || z > 30.6) ? -0.25 : null) });
    S.box(-6, 6, -3.2, -2.4, 2, 30, "mirror", { part: "glass", flat: true, a: 0.55, tex: (x, y, z) => { const d = x + z * 0.45; return abs(d - 9) < 0.7 || abs(d - 11.5) < 0.4 ? "#ffffff" : z > 20 ? 0.12 : null; } });
    S.cylY(0, 32, 4.5, -3.2, -1.6, "gilt", { r2: 3, part: "crest", clip: [Box(-6, 6, -4, 0, 32, 36)] });
    S.ell(0, -1.8, 33.5, 1.4, 0.8, 1.4, "gilt", { part: "crest2", d: 2 });
  });

  // potted plants (terracotta): a Boston fern, a red geranium
  function pot(S, r, h) {
    S.vessel(0, -r - 1, r, 0, h, "terracotta", { t: 0.8, prof: (t) => 0.78 + 0.22 * t, part: "pot" });
    S.torus(0, -r - 1, h - 0.6, r + 0.1, 0.8, "z", "terracotta", { part: "pot" });
    S.cyl(0, -r - 1, r - 0.6, h - 2.4, h - 1.4, "soil", { part: "soil" });
  }
  def("plant_fern", { cat: "Decor", label: "Potted fern", w: 14, d: 14, mirrorEW: false }, (S) => {
    pot(S, 4.6, 7.5); const cy = -5.6;
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + 0.3, L = 6 + (i % 3) * 1.6, up = i % 3 === 0 ? 10 : 5;
      let prev = [0, cy, 7];
      for (let k = 1; k <= 4; k++) {
        const t = k / 4, p = [cos(a) * L * t, cy + sin(a) * L * t * 0.8, 7 + up * t - (up + 4) * t * t * (i % 3 === 0 ? 0.4 : 1)];
        S.rod(prev, p, 0.95 - t * 0.3, "fern", { part: "fr" + i, tex: (x, y, z) => ((floor(x * 1.5) + floor(z * 1.5) + floor(y)) % 2 ? 0.18 : -0.12) });
        prev = p;
      }
    }
  });
  def("plant_geranium", { cat: "Decor", label: "Potted geranium", w: 10, d: 10, mirrorEW: false }, (S) => {
    pot(S, 3.6, 6); const cy = -4.6;
    const leaves = [[-2.6, 0, 8], [2.4, -0.6, 8.4], [0, 1.6, 9.2], [-1, -1.8, 10], [1.8, 1.2, 10.4], [-2, 1.4, 10.8]];
    leaves.forEach(([x, y, z], i) => S.ell(x, cy + y, z, 2.3, 2.1, 1.3, "leaf", { part: "lf" + i, tex: (xx, yy, zz) => (abs(sqrt((xx - x) ** 2 + (yy - cy - y) ** 2) - 1.2) < 0.35 ? -0.25 : null) }));
    for (const [x, y, z] of [[-1, 0, 14], [2, -1, 13.2], [0.5, 1.5, 12.8]]) { S.rod([x * 0.5, cy + y * 0.5, 9], [x, cy + y, z - 1], 0.35, "fern", { part: "stem" }); S.ell(x, cy + y, z, 1.8, 1.8, 1.4, "geranium", { part: "fl" + x, d: 2, tex: (xx, yy, zz) => (hash(floor(xx * 2), floor(zz * 2 + yy)) > 0.7 ? 0.25 : null) }); }
  });

  // the spinning wheel (a Saxony wheel): a slanted bench on three splayed legs, the big wheel between its uprights (spokes
  // turning: 4 frames), the treadle and footman, the flyer and bobbin of fresh yarn, a distaff dressed with fleece
  const TURN = ["idle", "turn1", "turn2", "turn3"];
  def("spinning_wheel", { cat: "Decor", label: "Spinning wheel", w: 26, d: 14, states: TURN, interact: { label: "Spin some wool" }, anim: { turn: { frames: TURN, fps: 8 } } }, (S, st, C) => {
    const R = "oak", cy = -7, wx = -4, wz = 20, Rw = 8.5, ph = C.frame * PI / 16;
    S.add(S.turned(Box(-12, 10, cy - 2.2, cy + 2.2, 9, 11), "y", [0, cy, 10], -0.12), R, { part: "bench", grain: "x" });
    for (const [x, y] of [[-10, cy - 4], [-10, cy + 4], [9, cy]]) S.rod([x * 0.85, cy + (y - cy) * 0.4, 9.6], [x, y, 0], 0.7, R, { part: "leg" + x + y });
    for (const y of [cy - 1.6, cy + 1.6]) S.rod([wx, y, 10], [wx, y, wz + 1], 0.75, R, { part: "up" + y });
    S.torus(wx, cy, wz, Rw, 0.9, "y", R, { part: "rim" });
    for (let i = 0; i < 8; i++) { const a = ph + i * PI / 4; S.rod([wx, cy, wz], [wx + cos(a) * Rw, cy, wz + sin(a) * Rw], 0.4, R, { part: "spokes" }); }
    S.cylY(wx, wz, 1.3, cy - 2, cy + 2, R, { part: "hub" });
    // the treadle and the footman (up and down with the crank)
    const ca = ph * 4, cz = wz + sin(ca) * 1.5;
    S.box(-8, 2, cy + 1, cy + 5, 1, 1.8, R, { part: "treadle", grain: "x" });
    S.rod([wx + cos(ca) * 1.5, cy + 2.4, cz], [-3, cy + 3, 1.8], 0.4, R, { part: "footman" });
    // the mother-of-all on its maidens, the flyer and bobbin with the yarn, the drive band
    for (const x of [6, 9.5]) S.rod([x, cy, 10.6], [x, cy, 17.5], 0.7, R, { part: "maiden" + x });
    S.box(5, 10.5, cy - 1, cy + 1, 13, 14.4, R, { part: "moa" });
    S.cylX(cy, 18.6, 1.3, 5.6, 10, "fleece", { part: "bobbin", tex: (x) => (floor(x * 2) % 2 ? 0.2 : -0.1) });
    S.torus(7.8, cy, 18.6, 2.8, 0.35, "x", "oak", { R2: 2, part: "flyer" });
    S.rod([wx + Rw, cy, wz - 0.4], [5.4, cy, 18.6], 0.3, "linen", { part: "band" });
    // the distaff with a cloud of fleece
    S.rod([-11, cy, 10], [-12, cy, 24], 0.5, R, { part: "distaff" });
    S.ell(-12, cy, 24, 2.6, 2.4, 3.4, "fleece", { part: "fleece", tex: (x, y, z) => (hash(floor(x * 2), floor(z * 2 + y)) > 0.7 ? 0.2 : null) });
  });

  // the floor loom: a big oak frame, the warp beam at the back, the shafts with their heddles, the beater with the reed
  // (weaving: 2 frames, it swings to the cloth), the breast beam and the cloth beam wound with a coverlet, four treadles
  def("loom_floor", { cat: "Decor", label: "Floor loom", w: 40, d: 30, states: ["idle", "weave1"], interact: { label: "Weave a row" }, anim: { weave: { frames: ["idle", "weave1"], fps: 3 } } }, (S, st) => {
    const R = "oak", by = st === "weave1" ? -8.6 : -12;
    for (const x of [-20, 18]) for (const y of [-30, -2]) S.box(x, x + 2, y, y + 2, 0, 33, R, { part: "post" + x + y, grain: "z" });
    for (const x of [-20, 18]) { S.box(x, x + 2, -30, 0, 31, 33, R, { part: "top" + x, grain: "y" }); S.box(x, x + 2, -30, 0, 3, 5, R, { part: "low" + x, grain: "y" }); }
    S.box(-20, 20, -30, -28, 31, 33, R, { part: "topb", grain: "x" });
    S.cylX(-27, 19, 2.2, -18, 18, R, { part: "warpbeam", tex: (x) => (abs(x) < 15 ? { m: "linen", a: (floor(x) % 2) * 0.1 } : null) });
    S.cylX(-3, 19.6, 1.3, -18, 18, R, { part: "breast", grain: "x" });
    S.cylX(-4.5, 9, 2.4, -18, 18, R, { part: "cloth", tex: (x, y, z) => (abs(x) < 15 ? { m: floor((z + y) * 1.2) % 3 ? "madder" : "wool" } : null) });
    S.box(-15, 15, -26, -12, 19.4, 19.8, "linen", { part: "warp", flat: true, a: 0.6, tex: (x) => (floor(x) % 2 ? { m: "linen", a: -0.15 } : null) });
    S.box(-15, 15, -12, -3.4, 19.6, 20.2, "wool", { part: "web", flat: true, a: 0.55, tex: (x, y) => { const k = (floor(x / 2) + floor(y / 2)) % 2, d = abs(((x + 30) % 8) - 4) + abs(((y + 30) % 8) - 4); return d < 2 ? { m: "madder" } : k ? { m: "madder", a: -0.15 } : null; } });
    for (const y of [-18, -16]) { S.box(-16, 16, y - 0.4, y + 0.4, 16, 16.8, R, { part: "shaft" + y }); S.box(-16, 16, y - 0.4, y + 0.4, 26, 26.8, R, { part: "shaft" + y }); S.box(-15, 15, y - 0.2, y + 0.2, 16.8, 26, "iron", { part: "heddle" + y, flat: true, a: 0.6, tex: (x) => (floor(x) % 2 ? null : { m: "linen", a: 0.1 }) }); }
    for (const x of [-16.5, 16.5]) S.rod([x, -12, 31], [x, by, 17], 0.7, R, { part: "beater" });
    S.box(-16.5, 16.5, by - 0.8, by + 0.8, 17, 21, R, { part: "reed", grain: "x", tex: (x, y, z) => (z > 17.8 && z < 20.2 && abs(x) < 15 ? (floor(x) % 2 ? { m: "iron", a: 0.2 } : -0.2) : null) });
    for (let i = 0; i < 4; i++) S.box(-6 + i * 3.4, -4.4 + i * 3.4, -26, -4, 1.2, 2.2, R, { part: "tr" + i, grain: "y" });
  });

  // baskets: the market basket (willow, an arched handle; empty with a checked cloth / eggs / apples) and the laundry basket
  const weaveTex = (cy) => (x, y, z) => { const ang = atan2(y - cy, x); return ((floor(ang * 8) + floor(z / 1.4)) % 2 ? -0.1 : 0.12) + (floor(z) % 3 === 0 ? -0.1 : 0); };
  def("basket_market", { cat: "Decor", label: "Market basket", w: 16, d: 12, states: ["empty", "eggs", "apples"], mount: "floor", interact: { label: "Look in the basket" } }, (S, st) => {
    const cy = -6;
    S.vessel(0, cy, 7, 0, 6.5, "willow", { ry: 5, t: 0.8, prof: (t) => 0.82 + 0.18 * t, part: "basket", tex: weaveTex(cy) });
    S.torus(0, cy, 6.5, 7, 0.6, "z", "willow", { R2: 5, part: "basket" });
    S.torus(0, cy, 6.5, 6.6, 0.7, "y", "willow", { R2: 8, part: "handle", clip: [Box(-9, 9, -12, 0, 6.6, 16)], tex: (x, y, z) => (floor((x + z) * 1.2) % 2 ? 0.15 : -0.1) });
    if (st === "eggs") [[-3, -1, 5.8], [0, 1, 5.8], [3, -0.5, 5.8], [-1.5, 0.5, 7.4], [1.5, -1, 7.4]].forEach(([x, y, z], i) => S.ell(x, cy + y, z, 1.5, 1.4, 1.9, "egg", { part: "e" + i, d: 2 }));
    else if (st === "apples") [[-3, -1, 6], [0.5, 1, 6.2], [3.2, -0.5, 6], [-1, -0.2, 7.8], [2, 0.6, 7.8]].forEach(([x, y, z], i) => { S.ell(x, cy + y, z, 1.9, 1.9, 1.8, "apple", { part: "a" + i, d: 2 }); S.rod([x, cy + y, z + 1.6], [x + 0.4, cy + y, z + 2.4], 0.3, "brown", { part: "a" + i }); });
    else S.box(-5.4, 5.4, cy - 3.4, cy + 3.4, 4.6, 5.6, "red", { part: "cloth", flat: true, r: 0.4, tex: (x, y) => ((floor(x / 1.5) + floor(y / 1.5)) % 2 ? { m: "linen" } : null) });
  });
  def("basket_laundry", { cat: "Decor", label: "Laundry basket", w: 24, d: 16, states: ["empty", "full"], interact: { label: "Fold the laundry" }, mirrorEW: true }, (S, st) => {
    const cy = -8;
    S.vessel(0, cy, 11, 0, 9, "wicker", { ry: 7.4, t: 0.9, prof: (t) => 0.88 + 0.12 * t, part: "basket", tex: weaveTex(cy) });
    S.torus(0, cy, 9, 11, 0.7, "z", "wicker", { R2: 7.4, part: "basket" });
    for (const sx of [-1, 1]) S.torus(sx * 11.4, cy, 8.2, 1.8, 0.55, "x", "wicker", { R2: 1.4, part: "h" + sx, d: 2 });
    if (st === "full") {
      S.ell(-3, cy, 9.4, 6, 4.8, 2.6, "linen", { part: "l1", tex: (x, y, z) => (sin(x * 1.3 + y) > 0.85 ? -0.25 : null) });
      S.ell(4, cy - 1, 9.8, 4.6, 4, 2.6, "calico", { part: "l2", tex: (x, y, z) => (hash(floor(x * 1.5), floor(y * 1.5 + z)) > 0.8 ? { m: "linen" } : null) });
      S.ell(1, cy + 2.4, 10.4, 4, 2.6, 1.8, "red", { part: "l3", tex: (x, y, z) => ((floor(x / 1.4) + floor(z / 1.4 + y)) % 2 ? { m: "linen" } : null) });
    }
  });

  // stoneware crocks (salt-glazed, cobalt brushwork): the five-gallon crock (lidded / open with pickles in brine), the jug
  // with its slip top and cork, the little butter crock with a wire bail
  def("crock_large", { cat: "Decor", label: "Stoneware crock (5 gallon)", w: 14, d: 14, states: ["lidded", "open"], mirrorEW: false }, (S, st) => {
    const cy = -7;
    S.vessel(0, cy, 6.4, 0, 14, "crock", { t: 1, prof: (t) => 0.92 + 0.08 * sin(PI * t * 0.8), part: "crock", tex: (x, y, z, n) => {
      if (n[1] < 0.35) return null; const u = x, v = z - 7.5;
      if (textInk("5", (u + 1.5) / 1.0 + 0, (12 - z) / 1.0) && z > 7 && z < 12.2) return { c: "#34508e", d: 3 };
      if (v < -0.5 && v > -5 && abs(u - sin(v) * 1.2) < 0.5) return { c: "#4a6ab8", d: 2 };
      if (v < -1 && v > -5 && abs(abs(u) - (v + 5) * 0.8) < 0.5 && abs(u) > 0.8) return { c: "#4a6ab8", d: 2 };
      return null; } });
    for (const sx of [-1, 1]) S.torus(sx * 6.3, cy, 11.5, 1.3, 0.55, "x", "crock", { R2: 1.1, part: "ear" + sx });
    if (st === "lidded") { S.cyl(0, cy, 6.2, 14, 15, "crock", { part: "lid" }); S.ell(0, cy, 15.3, 1.6, 1.6, 0.9, "crock", { part: "lid", d: 2 }); }
    else { S.cyl(0, cy, 5.2, 9, 11.5, "sage", { part: "brine", flat: true, a: 0.45, tex: (x, y) => (hash(floor(x / 2), floor(y / 2)) > 0.6 ? { m: "moss", a: 0.15 } : null) }); }
  });
  def("crock_jug", { cat: "Decor", label: "Stoneware jug", w: 10, d: 10, mirrorEW: false }, (S) => {
    S.cyl(0, -5, 4.5, 0, 13, "crock", { prof: (t) => (t < 0.6 ? 0.88 + 0.12 * sin(t / 0.6 * PI * 0.6) : t < 0.88 ? 1 - (t - 0.6) * 2.6 : 0.3), part: "jug", tex: (x, y, z, n) => (z > 8.4 ? { m: "slip" } : n[1] > 0.4 && abs(x - sin(z * 0.9)) < 0.5 && z > 3 && z < 7.5 ? { c: "#4a6ab8", d: 2 } : null) });
    S.cyl(0, -5, 1.1, 13, 14.6, "cherry", { part: "cork", d: 2 });
    S.torus(2.6, -5, 9.2, 1.8, 0.6, "y", "slip", { R2: 2.4, part: "handle", clip: [Box(2.2, 6, -8, -2, 5, 13)] });
  });
  def("crock_butter", { cat: "Decor", label: "Butter crock", w: 8, d: 8, mount: "table", solid: false, mirrorEW: false }, (S) => {
    S.cyl(0, -4, 3.4, 0, 4.4, "crock", { part: "crock", tex: (x, y, z) => (abs(z - 3.2) < 0.45 ? { m: "cobalt" } : null) });
    S.cyl(0, -4, 3.5, 4.4, 5.2, "crock", { part: "lid", prof: (t) => 1 - t * 0.1 }); S.ell(0, -4, 5.6, 1, 1, 0.7, "crock", { part: "lid", d: 2 });
    S.torus(0, -4, 4.2, 3.7, 0.3, "x", "iron", { R2: 2.6, part: "bail", clip: [Box(-5, 5, -9, 1, 4.2, 9)] });
  });

  // the treadle sewing machine: an oak top with a drawer each side, cast-iron openwork legs, the flywheel and the treadle (2
  // frames: rocking), the black machine head with gold scrolls, a nickel handwheel, a spool of red thread
  def("sewing_machine", { cat: "Decor", label: "Treadle sewing machine", w: 32, d: 14, states: ["idle", "sew1"], surface: { z: 17.5 }, interact: { label: "Sew" },
    anim: { sew: { frames: ["idle", "sew1"], fps: 6 } } }, (S, st) => {
    const R = "oak", s1 = st === "sew1", cy = -7;
    S.box(-16, 16, -14, 0, 16, 17.5, R, { part: "top", grain: "x" });
    for (const sx of [-1, 1]) {
      S.box(sx < 0 ? -15 : 9, sx < 0 ? -9 : 15, -13, -1, 11, 16, R, { part: "dr" + sx, grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, sx < 0 ? -14 : 10, sx < 0 ? -10 : 14, 11.8, 15.2, false) : null) });
      S.ell(sx * 12, 0.1, 13.6, 0.7, 0.5, 0.7, "brass", { part: "k" + sx, d: 3 });
      const holes = [Ell(sx * 12, -9.5, 7, 3, 2, 2.6), Ell(sx * 12, -4.5, 7, 3, 2, 2.6), Ell(sx * 12, -7, 12.8, 3, 3.6, 1.2), Ell(sx * 12, -7, 2.8, 3, 3.6, 0.9)];
      S.box(sx * 12 - 0.6, sx * 12 + 0.6, -13, -1, 0, 11, "iron", { part: "leg" + sx, cut: holes });
    }
    S.box(-12, 12, cy - 0.5, cy + 0.5, 3, 4, "iron", { part: "brace" });
    S.cylY(11, 7, 5, cy - 1, cy, "iron", { part: "fly", cut: [Cyl(11, cy - 0.5, 4, 4, 0, 1)].map(() => ({ bb: [6, cy - 2, 2, 16, cy + 1, 12], g: (x, y, z) => { const r = sqrt((x - 11) ** 2 + (z - 7) ** 2), a = atan2(z - 7, x - 11) + (s1 ? 0.5 : 0); return r < 4 && r > 1.2 && abs(sin(a * 2.5)) > 0.35 ? -1 : 1; } })) });
    S.add(S.turned(Box(-9, 9, -12, -2, 1, 1.8), "x", [0, -7, 1.4], s1 ? 0.14 : -0.14), "iron", { part: "treadle", tex: (x, y) => ((floor(x) + floor(y)) % 2 ? -0.2 : null) });
    S.rod([11, cy - 1.4, s1 ? 9.5 : 4.5], [11, cy - 1.4, 16], 0.3, "leather", { part: "belt" });
    // the machine head
    const blk = (x, y, z, n) => (front(n) && hash(floor(x * 1.2), floor(z * 1.4)) > 0.82 ? { c: "#f2c14a", d: 2 } : null);
    S.box(-10, 8, -10, -3, 17.5, 18.6, "iron", { part: "bed", tex: (x, y, z, n) => (topF(n) && abs(x + 6) < 2 && abs(y + 6) < 2 ? { m: "nickel" } : null) });
    S.box(4, 7.6, -8.6, -4.4, 18.6, 27, "iron", { part: "pillar", tex: blk });
    S.box(-8, 7.6, -8.4, -4.6, 24, 27, "iron", { part: "arm", tex: blk, r: 0.6 });
    S.box(-10, -6, -8.6, -4.4, 20, 27.4, "iron", { part: "head", tex: blk });
    S.rod([-7.6, -4.2, 20], [-7.6, -4.2, 18.8], 0.35, "nickel", { part: "needle", d: 3 });
    S.cylX(-6.5, 24.5, 3, 7.6, 9, "nickel", { part: "hw", tex: (x, y, z) => (abs(sqrt((y + 6.5) ** 2 + (z - 24.5) ** 2) - 2) < 0.5 ? -0.25 : null) });
    S.cyl(1, -6.5, 0.9, 27, 29, "red", { part: "spool", d: 3 }); S.rod([1, -6.5, 29], [1, -6.5, 29.6], 0.3, "nickel", { part: "spool" });
  });

  // the globe: a table globe on a turned walnut stand, a brass meridian; turning: 4 frames (the continents roll by)
  const GLOBE = ["still", "turn1", "turn2", "turn3"];
  def("globe", { cat: "Decor", label: "Globe", w: 12, d: 12, states: GLOBE, mount: "table", solid: false, interact: { label: "Spin the globe" }, anim: { turn: { frames: GLOBE, fps: 4 } }, mirrorEW: true }, (S, st, C) => {
    const cy = -6, cz = 11, r = 5, rot0 = C.frame * PI / 3;
    S.cyl(0, cy, 4, 0, 1.4, "walnut", { part: "base", prof: (t) => 1 - t * 0.3 });
    S.cyl(0, cy, 0.9, 1.4, 5.5, "walnut", { part: "stem", prof: (t) => (abs(t - 0.5) < 0.2 ? 1.5 : 1) });
    S.ell(0, cy, cz, r, r, r, "ocean", { part: "globe", tex: (x, y, z) => {
      const lon = atan2(y - cy, x) + rot0, lat = (z - cz) / r;
      const land = sin(lon * 2 + 1) * 0.6 + sin(lon * 5 + lat * 3) * 0.35 + cos(lat * 4 + lon) * 0.4 + (abs(lat) > 0.85 ? 0.8 : 0);
      return land > 0.55 ? { m: abs(lat) > 0.85 ? "linen" : "land", a: land > 0.9 ? -0.08 : 0.05 } : null; } });
    S.torus(0, cy, cz, r + 0.9, 0.45, "x", "brass", { part: "meridian" });
    S.ell(0, cy, cz + r + 1.4, 0.6, 0.6, 0.6, "brass", { part: "meridian", d: 2 });
  });

  // ==== (end of the pieces)

  // ---------------------------------------------------------------------------------------------- register (3D)
  // (art2d/furn-home2d.js registers the 2D style from the same models; it waits for this file if it loaded first)
  FH.registerAll = function (style, look, finisher) {
    for (const name of Object.keys(PIECES)) I.register(style, name, (st, sty, rot, po) => paint(name, st, rot || "S", po && po.ramps && Object.keys(po.ramps).length ? Object.assign({}, look, { pal: Object.assign({}, look.pal, po.ramps) }) : look, finisher, po && po.scale, po && po.params), metaOf(name));
  };
  if (root.document) FH.registerAll("3d", LOOK3, finish3);
  FH.ready = true;
  if (FH._later) { const fns = FH._later.splice(0); for (const f of fns) f(); }
})(typeof window !== "undefined" ? window : globalThis);
