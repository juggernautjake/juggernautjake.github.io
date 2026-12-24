// The farm cottage's furniture and props, inside (tools/house-interior.md §3, §6, §8, §9, §10): pixel art painted in code,
// in the 3D style's look (shaded in 3 tones lit from the upper left, a 1 px dark outline, the rig's palette), at the 3D
// style's scale (1 world px = 1 art px; Pip ≈ 30, Mom ≈ 42, a door 24 × 55, a chair 12 × 22, a table 40 × 24).
//
// One painter per sprite, written once in world px against a small kit (set / rect / ell / line / grain / box / yarn…) and
// a palette of material ramps [light, base, shadow, deep]. This file paints them for the 3D style; art2d/interior2d-props.js
// runs the SAME painters with the 2D style's palette, maps them ×K onto the 2D grid and outlines them in the 2D ink, so the
// two styles put every board, book and yarn ball in the same place. (Both files must be loaded for the 2D sprites.)
//
// The view is the yard's: x across, the floor's depth y straight up the screen 1:1 (render3d sy(y) = y), heights z up the
// screen. So a floor piece shows its top face (as deep as it really is, for the low pieces; tall pieces against the wall
// show only a sliver of top) above its front face. Every sprite is anchored at the middle of its front edge on the floor
// (wall pieces: the middle of their bottom edge; meta.z says how high to hang it).
//
//   Village.Interior.get("3d", name, state) → the registry's contract (art3d/interior3d.js): { c, ax, ay, w, h, solid
//     {x0,y0,x1,y1} (world px rel. the anchor; y negative = back) | null, states, state, interact { label } | null, mount
//     ("floor" | "wall" | "overhead" | "held"), on { name } (sits on another piece), z (wall pieces), group (the room),
//     label, size, frames/fps (the clock's pendulum, the simmering pots), k (art px per world px) }
//   Unknown states fall back to the first. The yarn basket / yarn shelves also take "full:kind,kind,…" (the balls shown,
//   in order) through Village.InteriorProps.paint3 / paint2 directly (not cached: cache it per content yourself).
//   Period (§14): late-1800s prairie farmhouse; every light is a flame; no plumbing but the hand pump and the pull-chain
//   toilet; earthy calico colours.
//   Village.InteriorProps.SPRITES[name] → the spec { w, h, ax, ay, solid, states, label, room, mount, z, paint(P, M, state, K) }
//   Village.InteriorProps.list() → the names; .M3 the 3D palette; .kit(P, M) the drawing kit (2D uses it too)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---- the shared registry: the SAME block as art3d/interior3d.js (keep them alike; whichever file loads first makes it)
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

  const sin = Math.sin, cos = Math.cos, R = Math.round, PI = Math.PI;
  const hh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

  // ---------------------------------------------------------------------------------------------- the palette (3D)
  // material ramps: [light, base, shadow, deep]; the outline is the rig's (#1d1630)
  const M3 = {
    oak: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"],          // the everyday furniture (scenery3d C.wood)
    plank: ["#caa070", "#a87e52", "#80603c", "#563e26"],        // rough shelving boards (scenery3d C.plank)
    walnut: ["#a8704a", "#84502e", "#5e361e", "#3c2014"],       // the heirlooms: the clock, the hutch, the bookshelf
    pine: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"],         // scrubbed kitchen pine
    painted: ["#a8d0c0", "#80b0a0", "#5a8a7c", "#3c6058"],      // the pie safe's old green-blue paint
    iron: ["#77737f", "#4e4a56", "#36323e", "#221e2a"],
    brass: ["#fff0a8", "#f2c14a", "#b8862c", "#6e4a1c"],
    tin: ["#f2f6fc", "#c8d0dc", "#8e98aa", "#5a6274"],
    red: ["#c86a7a", "#a84a5a", "#8a3a4a", "#5e2434"],          // GrandPip's armchair (as through the window)
    leather: ["#c08458", "#9a6038", "#704024", "#4a2816"],
    linen: ["#fffaf0", "#f2e8d4", "#d4c4a4", "#a8946e"],
    paper: ["#fffaf0", "#f4e8cc", "#d8c49c", "#a08a64"],
    stone: ["#c8c4cc", "#a29ea8", "#7c7884", "#56525e"],
    china: ["#ffffff", "#eef2f8", "#c8d0e0", "#8a96b0"],
    blue: ["#c8dcf4", "#7aa0d8", "#4a6aa8", "#2f4a78"],         // the china's pattern, Mom's blue
    crock: ["#f6ecd6", "#ddcca6", "#b49e76", "#7c6a4c"],
    glass: ["#f0faff", "#c4e2f0", "#8cb6cc", "#5a8098"],
    wicker: ["#f6dd92", "#e2c070", "#c09a52", "#8f6f3c"],
    leaf: ["#b6e07a", "#86c056", "#5c9a44", "#3a6c38"],
    sage: ["#c8d8a0", "#a0b878", "#78905a", "#50643e"],
    check: ["#f07a7a", "#c84a4a", "#9a3236", "#6a2026"],
    green: ["#a8d890", "#78b064", "#548a4a", "#36603a"],
    plum: ["#c890c0", "#a06a9a", "#7a4c78", "#523252"],
    mustard: ["#f6d478", "#dcae4a", "#b08432", "#76561e"],
    felt: ["#6e6680", "#4c465a", "#34303e", "#221e2a"],         // GrandPip's good hat
    wool: ["#a88a68", "#86684c", "#644a36", "#432f22"],         // work coats
    navy: ["#6a7aa8", "#4a5a88", "#343f66", "#222a46"],
    mud: ["#9a7a56", "#7a5a3c", "#5a4030", "#3c2a20"],
    wax: ["#fffdf0", "#f6efd8", "#ddd0b0", "#b0a080"],
    apple: ["#ff9a8a", "#e04a4a", "#a83038", "#6a1e28"],
    flour: ["#fffaf0", "#efe6d2", "#cfc2a6", "#9a8c70"],
    water: ["#e4f6ff", "#a6d8f0", "#6aaee0", "#3a7ab0"],
    skin: ["#ffdcc0", "#f5bc93", "#d98d74", "#9c5560"],
    flame: ["#fffbe0", "#fff2a0", "#ffb03a", "#ff8a2a"],
    gold: ["#fff6c0", "#ffd86a", "#d8a43a", "#9a6a24"],
    out: "#1d1630", dark: "#2a1820", glassDk: "#3a3048", soot: "#2a2630",
  };

  // ---------------------------------------------------------------------------------------------- the kit
  // P: { w, h, set(x, y, c), pr (detail priority: a pixel painted with pr > 1 survives the 2D style's shrink), yarn?(x, y, kind) }
  function kit(P, M) {
    const K = {};
    const set = (x, y, c) => P.set(R(x), R(y), c);
    K.set = set;
    K.d = (x, y, c) => { const p = P.pr; P.pr = 3; set(x, y, c); P.pr = p; };   // a detail pixel (kept in 2D)
    K.rect = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
    K.ell = (cx, cy, rx, ry, c) => { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy; if (d <= 1) { const col = typeof c === "function" ? c(dx, dy, d, x, y) : c; if (col && col !== -1) set(x, y, col); } } };
    K.line = (x0, y0, x1, y1, c) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, typeof c === "function" ? c(i / n) : c); };
    K.dline = (x0, y0, x1, y1, c) => { const p = P.pr; P.pr = 3; K.line(x0, y0, x1, y1, c); P.pr = p; };
    // light from the upper left: an ellipse in 3 tones (+ a deep rim at the lower right)
    K.sh = (r) => (dx, dy) => (dx < -0.3 && dy < -0.15 ? r[0] : dx > 0.45 || dy > 0.5 ? r[2] : r[1]);
    K.sh4 = (r) => (dx, dy, d) => (d > 0.72 && dx * 0.6 + dy * 0.8 > 0.55 ? r[3] : dx < -0.3 && dy < -0.15 ? r[0] : dx > 0.4 || dy > 0.45 ? r[2] : r[1]);
    // wood with real grain (as the cottage's beams): wavy streaks, now and then a knot; bevel: lit top/left, dark bottom/right
    K.grain = (x0, y0, w, h, r, vertical = false, seed = 0, bevel = true) => {
      const sd = seed * 7.31 + 1.7;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = vertical ? x : y, b = vertical ? y : x, A = vertical ? w : h;
        const wave = sin(b * 0.23 + a * 1.7 + sd) + sin(b * 0.071 + sd * 2);
        let c = Math.abs(wave) < 0.18 ? r[2] : wave > 1.35 ? r[0] : r[1];
        if (bevel) { if (a === 0) c = r[0]; if (a === A - 1 && A > 2) c = r[3]; }
        set(x0 + x, y0 + y, c);
      }
    };
    // a front face (a panel of boards) with bevelled edges: light top/left, dark bottom/right
    K.slab = (x, y, w, h, r, o = {}) => {
      if (o.grain !== false) K.grain(x, y, w, h, r, !!o.vertical, o.seed ?? x + y, false); else K.rect(x, y, w, h, r[1]);
      for (let i = 0; i < w; i++) { set(x + i, y, r[0]); set(x + i, y + h - 1, r[o.deep ? 3 : 2]); }
      for (let j = 0; j < h; j++) { set(x, y + j, r[0]); set(x + w - 1, y + j, r[2]); }
      if (h > 1) set(x + w - 1, y + h - 1, r[3]);
    };
    // a recessed panel (the light falls on its bottom/right inner edge)
    K.inset = (x, y, w, h, r) => {
      K.rect(x, y, w, h, r[1]);
      for (let i = 0; i < w; i++) { set(x + i, y, r[3]); set(x + i, y + h - 1, r[0]); }
      for (let j = 0; j < h; j++) { set(x, y + j, r[2]); set(x + w - 1, y + j, r[0]); }
      set(x, y, r[3]);
    };
    // a top face (seen from above, lit): light, grain running across, the back edge in the wall's shade
    K.top = (x, y, w, d, r, o = {}) => {
      if (o.grain !== false) K.grain(x, y, w, d, [r[0], r[0], r[1], r[2]], false, o.seed ?? 3 + x, false); else K.rect(x, y, w, d, r[0]);
      for (let i = 0; i < w; i++) set(x + i, y, r[1]);
      for (let j = 0; j < d; j++) set(x + w - 1, y + j, r[1]);
      if (o.lip !== false) for (let i = 0; i < w; i++) set(x + i, y + d - 1, r[0]);
    };
    // a box: the top face (rows y .. y+d-1) over the front face (rows y+d .. y+d+hgt-1)
    K.box = (x, y, w, d, hgt, r, o = {}) => { if (d > 0) K.top(x, y, w, d, r, o); K.slab(x, y + d, w, hgt, r, o); if (d > 0 && hgt > 0) for (let i = 1; i < w - 1; i++) set(x + i, y + d, r[o.edge ?? 1]); };
    // a turned leg (2 px: lit left, shaded right) from y0 down to y1, with a darker foot
    K.leg = (x, y0, y1, r, wide = 2) => { for (let y = y0; y <= y1; y++) { set(x, y, r[y === y1 ? 2 : 1]); if (wide > 1) set(x + 1, y, r[y === y1 ? 3 : 2]); if (wide > 2) set(x + 2, y, r[3]); } };
    // a picture frame (moulding w/ bevel), returns the inner rect
    K.frame = (x, y, w, h, r, t = 2) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        if (i >= t && i < w - t && j >= t && j < h - t) continue;
        const outer = i === 0 || j === 0 || i === w - 1 || j === h - 1;
        const lit = i < t || j < t; const inner = i === t - 1 || j === t - 1 || i === w - t || j === h - t;
        set(x + i, y + j, outer ? (lit && !(i === w - 1 || j === h - 1) ? r[0] : r[2]) : inner ? (i === w - t || j === h - t ? r[0] : r[3]) : lit ? r[1] : r[2]);
      }
      return { x: x + t, y: y + t, w: w - 2 * t, h: h - 2 * t };
    };
    // a candle flame (3 wide, 5 tall; its foot at x, y)
    K.flame = (x, y, big = false) => { const F = M.flame; K.d(x, y - 1, F[2]); K.d(x - 1, y - 2, F[3]); K.d(x, y - 2, F[1]); K.d(x + 1, y - 2, F[2]); K.d(x, y - 3, F[1]); K.d(x - 1, y - 3, F[2]); K.d(x + 1, y - 3, F[3]); K.d(x, y - 4, F[2]); if (big) { K.d(x, y - 5, F[3]); K.d(x - 1, y - 4, F[3]); K.d(x, y - 3, F[0]); } };
    // a yarn ball (Village.YarnBall's own painter; 10 × 8 here, top-left at x, y), ringed in the outline so heaped balls
    // read one by one; the 2D style stamps its "small" ball at the same spot instead
    K.yarn = (x, y, kind) => {
      if (P.yarn) return P.yarn(R(x), R(y), kind);
      const Y = V.YarnBall, g = Y?.grid ? Y.grid(kind, "big") : null;
      if (!g) { K.ell(x + 4, y + 4, 4, 4, K.sh4(["#fbf4e4", "#e9dcc0", "#c2aa82", "#a88e64"])); return; }
      const on = (i, j) => g.rows[j]?.[i] && g.rows[j][i] !== ".";
      for (let j = -1; j <= g.rows.length; j++) for (let i = -1; i <= g.rows[0].length; i++) if (!on(i, j) && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1))) set(x + i, y + j, M.out);
      g.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== "." && g.pal[ch]) set(x + i, y + j, g.pal[ch]); }));
    };
    // a book on a shelf (spine facing out): colour ramp, height, with a band or two
    K.book = (x, yb, w, h, r, o = {}) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, yb - h + 1 + j, i === 0 ? r[0] : i === w - 1 ? r[2] : r[1]);
      if (o.band !== false && h > 5) { for (let i = 0; i < w; i++) { set(x + i, yb - h + 2, o.bandC ?? M.gold[2]); set(x + i, yb - 2, o.bandC ?? M.gold[2]); } }
      if (o.label) for (let i = 1; i < w - 1; i++) set(x + i, yb - Math.floor(h / 2), o.label);
    };
    // checked cloth colour at (x, y)
    K.checker = (x, y, a, b, s = 3) => ((Math.floor(x / s) + Math.floor(y / s)) % 2 ? a : b);
    return K;
  }

  // ---------------------------------------------------------------------------------------------- the sprites
  // spec: { w, h, ax, ay, solid: [x0, y0, x1, y1] (rel. the anchor, world px) | null, states, label (interact) | null,
  //         room, mount ("floor" | "wall" | "table" | "mantel" | "shelf" | "beam" | "icon"), z (wall pieces: hang height), paint }
  const S = {};
  const ST = (n) => Array.from({ length: n }, (_, i) => "swing" + i);

  // ======================================================================================= FRONT HALL
  // the grandfather clock (GrandPip's father's): a walnut longcase, an arched hood with brass finials, a painted moon
  // dial, the brass pendulum swinging behind the trunk's glass door, two brass weights on their chains
  S.grandfatherClock = { w: 22, h: 68, ax: 11, ay: 67, solid: [-9, -9, 9, 0], states: ST(8), label: "Look at the clock", room: "frontHall", mount: "floor",
    paint(P, M, st, K) {
      const r = M.walnut, b = M.brass, ph = +(String(st).replace("swing", "")) || 0, ang = 0.22 * sin(ph / 8 * 2 * PI);
      // the plinth (feet, a raised panel)
      K.slab(1, 57, 20, 9, r, { seed: 2 }); K.inset(4, 59, 14, 5, r); K.rect(2, 66, 3, 1, r[3]); K.rect(17, 66, 3, 1, r[3]);
      for (let i = 1; i < 21; i++) K.set(i, 56, r[0]);
      // the trunk and its long glass door
      K.slab(3, 30, 16, 27, r, { vertical: true, seed: 5 });
      const gx = 6, gy = 33, gw = 10, gh = 21;
      K.rect(gx - 1, gy - 1, gw + 2, gh + 2, r[3]);
      K.rect(gx, gy, gw, gh, M.glassDk);
      for (let j = 0; j < gh; j++) if ((j + 3) % 9 < 1) K.set(gx + 1, gy + j, "#4a4058");
      // the weights on their chains and the pendulum (its rod from the hood, its bob low in the door)
      for (const wx of [gx, gx + 8]) { for (let j = 0; j < 3; j++) K.set(wx + 1, gy + j, j % 2 ? b[2] : b[3]); K.rect(wx, gy + 3, 2, 6, M.tin[1]); K.set(wx, gy + 3, M.tin[0]); K.set(wx + 1, gy + 8, M.tin[3]); K.set(wx + 1, gy + 4, M.tin[2]); }
      const px0 = gx + gw / 2 - 0.5, py0 = gy - 8, L = 24, bx = px0 + sin(ang) * L, by = py0 + cos(ang) * L;
      K.dline(px0 + sin(ang) * 8, py0 + cos(ang) * 8, bx, by - 2, b[2]);
      K.ell(bx + 0.5, by + 0.5, 3.3, 3.3, K.sh4(b)); K.d(bx - 1, by - 1, b[0]); K.d(bx, by - 1, b[0]);
      // the door's reflection streak, the keyhole
      for (let j = 0; j < 6; j++) K.set(gx + 7 - (j >> 1), gy + 2 + j, "#5a5070");
      K.d(18, 44, b[1]);
      // the waist moulding
      K.rect(2, 28, 18, 2, r[0]); K.rect(2, 30, 18, 1, r[3]);
      // the hood: columns with brass capitals, the dial
      K.slab(1, 11, 20, 17, r, { seed: 9 });
      for (const cx of [2, 18]) { for (let j = 13; j < 27; j++) { K.set(cx, j, r[0]); K.set(cx + 1, j, r[2]); } K.set(cx, 12, b[1]); K.set(cx + 1, 12, b[2]); K.set(cx, 27, b[1]); K.set(cx + 1, 27, b[2]); }
      K.rect(5, 13, 12, 13, r[3]);
      // the dial: a cream face, a brass ring, the moon arch above (blue sky, a smiling moon)
      K.ell(11, 20.5, 5.6, 5.6, (dx, dy, d) => (d > 0.72 ? (dx < 0 && dy < 0 ? b[0] : dx > 0.3 || dy > 0.3 ? b[2] : b[1]) : dx < -0.3 && dy < -0.3 ? "#fffdf4" : "#f6ecd2"));
      K.rect(6, 13, 10, 3, M.blue[2]); K.rect(7, 13, 8, 2, M.blue[1]); K.d(8, 14, "#fff6c0"); K.d(9, 13, "#fff6c0"); K.d(13, 14, "#ffffff");
      for (let a = 0; a < 12; a++) { const x = 11 + cos(a / 12 * 2 * PI) * 4.2, y = 20.5 + sin(a / 12 * 2 * PI) * 4.2; if (a % 3 === 0) K.d(x, y, M.out); }
      K.dline(11, 20, 11, 17, M.out); K.dline(11, 20, 13, 21, M.out); K.d(11, 20, b[2]);
      // the arched pediment, finials
      for (let i = 0; i < 22; i++) { const top = 9 - R(4 * Math.sqrt(Math.max(0, 1 - ((i - 10.5) / 11) ** 2))); for (let y = top; y < 11; y++) K.set(i, y, y === top ? r[0] : i > 15 ? r[2] : r[1]); }
      K.rect(0, 10, 22, 1, r[3]);
      for (const [fx, fy] of [[1, 6], [11, 1], [20, 6]]) { K.ell(fx + 0.5, fy + 1.5, 1.5, 1.6, K.sh(b)); K.d(fx, fy + 1, b[0]); }
      K.rect(10, 3, 2, 2, b[2]);
    } };

  // the boot bench by the door: a pine bench, the rag mat, muddy work boots and Pip's little boots (and a crust of mud)
  S.bootBench = { w: 34, h: 28, ax: 17, ay: 27, solid: [-15, -10, 15, 0], states: ["muddy", "clean"], label: "Sit", room: "frontHall", mount: "floor",
    paint(P, M, st, K) {
      const r = M.pine, mud = M.mud, muddy = st !== "clean";
      // the bench: the seat (from above), the apron, splayed legs, a stretcher
      K.box(1, 2, 32, 9, 3, r, { seed: 4 });
      K.leg(3, 14, 26, r); K.leg(29, 14, 26, r);
      // a boot side on: the shaft (lit left), the foot running out to the right, a heel; mud caked low down
      const boot = (x, yb, h, c, toe = 3, w = 4) => {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) K.set(x + i, yb - h + j, i === 0 ? c[0] : i === w - 1 ? c[2] : c[1]);
        K.rect(x, yb - h, w, 1, c[3]); K.set(x + 1, yb - h + 1, c[3]);
        for (let i = 0; i < w + toe; i++) { K.set(x + i, yb - 1, i >= w ? (i === w + toe - 1 ? c[2] : c[1]) : c[1]); K.set(x + i, yb, c[3]); }
        K.set(x + w, yb - 2, c[2]); K.set(x + w + 1, yb - 2, c[2]);
        if (muddy) for (let i = 0; i < w + toe; i++) { K.set(x + i, yb, mud[2]); if (hh(x + i, yb) > 0.3) K.set(x + i, yb - 1, mud[1]); if (i < w && hh(i, x) > 0.5) K.set(x + i, yb - 2, mud[0]); }
      };
      // GrandPip's tall boots and Mom's lace-ups on the floor in front; Pip's little ones up on the seat
      const BT = M.leather;
      boot(6, 26, 10, BT, 4); boot(12, 26, 10, BT, 4); for (const x of [6, 12]) { K.d(x + 1, 15, BT[0]); K.d(x + 2, 15, BT[0]); K.d(x + 1, 14, BT[2]); }
      boot(19, 26, 6, ["#6e6680", "#4c465a", "#34303e", "#221e2a"], 3, 3); boot(24, 26, 6, ["#6e6680", "#4c465a", "#34303e", "#221e2a"], 3, 3); for (const x of [20, 25]) for (let j = 0; j < 2; j++) K.d(x, 22 + j * 2, M.linen[1]);
      boot(22, 9, 4, M.mud, 2, 3); boot(27, 9, 4, M.mud, 2, 3);
      // a sock draped on the seat, crumbs of mud on the floor
      K.rect(6, 5, 5, 2, M.check[0]); K.rect(10, 6, 2, 3, M.check[1]); K.set(6, 5, "#ffffff");
      if (muddy) for (const [x, y] of [[14, 27], [15, 27], [27, 27], [1, 27], [31, 26], [16, 26]]) K.set(x, y, mud[1]);
    } };

  // the hat and coat pegs: a pegged board on the wall; GrandPip's good black felt hat, his Sunday coat, Mom's shawl and
  // bonnet; "pip": Pip's own little hat and coat hung on the low peg too
  S.coatPegs = { w: 40, h: 40, ax: 20, ay: 39, solid: null, states: ["full", "pip"], label: "Hang up your things", room: "frontHall", mount: "wall", z: 14,
    paint(P, M, st, K) {
      const r = M.walnut;
      K.slab(1, 2, 38, 4, r, { seed: 1 });
      for (const x of [5, 14, 25, 34]) { K.rect(x, 5, 2, 2, r[1]); K.set(x, 4, r[0]); K.set(x + 1, 6, r[3]); }
      // his Sunday coat (dark navy wool, hanging from the second peg): shoulders, lapels, brass buttons
      const coat = (x, top, w, h, c) => {
        for (let j = 0; j < h; j++) { const sp = Math.min(w, 4 + j * 1.2); for (let i = 0; i < sp; i++) { const xx = x + (w - sp) / 2 + i; K.set(xx, top + j, i === 0 ? c[0] : i >= sp - 1 ? c[3] : i >= sp - 3 ? c[2] : (j > 4 && i === Math.floor(sp / 2)) ? c[3] : c[1]); } }
        for (let j = 0; j < 7; j++) { K.set(x + w / 2 - 1 - j * 0.4, top + 1 + j, c[0]); K.set(x + w / 2 + j * 0.4, top + 1 + j, c[2]); }
      };
      coat(9, 7, 12, 28, M.navy); for (let j = 0; j < 4; j++) K.d(15, 18 + j * 4, M.brass[1]);
      // Mom's shawl (a crocheted rose-pink triangle with a fringe) on the third peg, her bonnet over it
      for (let j = 0; j < 16; j++) for (let i = -8 + (j >> 1); i <= 8 - (j >> 1); i++) K.set(26 + i, 8 + j, (i + j) % 3 === 0 ? "#f2a0a8" : (j > 10 ? "#c8606e" : "#e2707a"));
      for (let i = -6; i <= 6; i += 2) K.set(26 + i, 24 - (Math.abs(i) >> 1), "#c8606e");
      K.ell(26.5, 6, 4.5, 3, K.sh(["#fff2e8", "#f2e2d0", "#d4c0a8"])); K.rect(24, 8, 6, 1, "#e2707a");
      // GrandPip's good hat on the first peg (a wide black felt brim, a ribbon)
      K.ell(6, 4.5, 4, 4, K.sh(M.felt)); K.rect(2, 6, 9, 2, "#8a3a3a"); K.rect(2, 7, 9, 1, "#5e2434");
      K.ell(6, 9, 6.5, 1.8, (dx, dy) => (dy < 0 ? M.felt[0] : M.felt[2])); K.d(3, 2, M.felt[0]);
      if (st === "pip") {
        // Pip's own little burlap coat and his straw hat on the last peg
        coat(29, 8, 10, 18, ["#e8c88e", "#c69c62", "#8f6b4f", "#5e4342"]); K.rect(31, 20, 2, 2, "#a8834f");
        K.ell(35, 6.5, 4.6, 1.4, (dx) => (dx < -0.4 ? "#fff2b0" : "#cfa452")); K.ell(35, 4.5, 2.5, 2.4, K.sh(["#fff2b0", "#f2d27a", "#cfa452"])); K.rect(33, 5, 5, 1, "#9886ec");
      }
    } };

  // the umbrella crock: a salt-glazed stoneware crock with a blue flower, a black umbrella and GrandPip's walking stick
  S.umbrellaCrock = { w: 16, h: 34, ax: 8, ay: 33, solid: [-6, -7, 6, 0], states: ["default"], label: null, room: "frontHall", mount: "floor",
    paint(P, M, st, K) {
      const c = M.crock;
      // the stick (a crook handle) and the umbrella (furled, a hooked wooden handle)
      for (let y = 2; y < 20; y++) { K.set(11, y, M.walnut[1]); K.set(12, y, M.walnut[2]); }
      K.d(10, 1, M.walnut[1]); K.d(9, 1, M.walnut[1]); K.d(8, 2, M.walnut[2]); K.d(12, 1, M.walnut[0]); K.d(11, 0, M.walnut[1]); K.d(10, 0, M.walnut[1]);
      for (let y = 6; y < 22; y++) { const w = y < 10 ? 1 : y < 14 ? 2 : 3; for (let i = 0; i < w; i++) K.set(4 + i - (w >> 1) + 1, y, i === 0 ? "#4a4456" : "#2e2a38"); }
      K.d(5, 5, M.brass[1]); for (let y = 0; y < 5; y++) K.set(5, y, M.walnut[1]); K.d(4, 0, M.walnut[1]); K.d(3, 1, M.walnut[1]);
      // the crock
      K.ell(8, 19.5, 6.5, 2, (dx) => (dx < 0 ? c[3] : M.dark));
      for (let y = 19; y < 32; y++) { const bulge = 6.5 + sin((y - 19) / 13 * PI) * 0.8; for (let x = -bulge; x <= bulge; x++) { const k = x / bulge; K.set(8 + x, y, k < -0.55 ? c[0] : k > 0.6 ? c[2] : c[1]); } }
      K.ell(8, 19, 6.8, 1.6, (dx, dy) => (dy < 0 ? c[0] : c[1])); K.ell(8, 19.4, 5.2, 1, M.dark);
      for (let x = 2; x < 15; x++) { K.set(x, 23, M.blue[2]); K.set(x, 29, M.blue[2]); }
      K.d(7, 26, M.blue[1]); K.d(9, 26, M.blue[1]); K.d(8, 25, M.blue[1]); K.d(8, 27, M.blue[1]); K.d(8, 26, "#ffffff");
      for (let x = 3; x < 14; x++) K.set(x, 32, c[3]);
    } };

  // the hall table: a little walnut table, an oil lamp (lit / out) with its glass chimney, a dish for the keys
  S.hallTable = { w: 28, h: 46, ax: 14, ay: 45, solid: [-12, -10, 12, 0], states: ["lit", "out"], label: "Light the lamp", room: "frontHall", mount: "floor",
    paint(P, M, st, K) {
      const r = M.walnut, lit = st === "lit";
      K.box(1, 22, 26, 9, 3, r, { seed: 6 });
      K.slab(3, 34, 22, 4, r); K.d(14, 36, M.brass[1]);                          // the drawer and its knob
      for (const x of [3, 23]) K.leg(x, 38, 44, r);
      // a lace runner on top
      for (let i = 4; i < 24; i++) { K.set(i, 26, "#fffaf0"); K.set(i, 27, i % 2 ? "#f2e8d4" : "#fffaf0"); if (i % 3 === 0) K.set(i, 28, "#f2e8d4"); }
      // the key dish (blue china) with two iron keys
      K.ell(20, 26, 4, 1.8, K.sh(M.blue)); K.ell(20, 25.6, 2.6, 0.9, M.china[1]); K.dline(18, 25, 21, 26, M.iron[1]); K.d(18, 25, M.brass[1]); K.d(21, 25, M.iron[0]);
      // the oil lamp: a brass foot, a glass font with the oil, the burner, the chimney (and its flame)
      const lx = 9;
      K.ell(lx, 27, 3.5, 1.2, K.sh(M.brass)); K.rect(lx - 1, 23, 2, 4, M.brass[1]); K.set(lx - 1, 23, M.brass[0]);
      K.ell(lx, 19.5, 4, 3.5, (dx, dy) => (dy > 0.15 ? (dx < -0.3 ? "#f2c46a" : "#d89a3a") : dx < -0.3 && dy < -0.3 ? "#ffffff" : dx > 0.4 ? "#9ab8c8" : "#cfe6f2"));
      K.rect(lx - 2, 15, 5, 2, M.brass[1]); K.set(lx - 2, 15, M.brass[0]); K.set(lx + 2, 16, M.brass[2]);
      for (let y = 4; y < 15; y++) { const bul = y > 7 && y < 13 ? 2.5 : 1.5; for (let x = -bul; x <= bul; x++) K.set(lx + x, y, lit ? (x < -0.5 ? "#fffbe8" : x > 1 ? "#ffd27a" : "#fff2c0") : (x < -0.5 ? "#f0f6fa" : x > 1 ? "#a8b8c8" : "#d8e4ee")); }
      K.rect(lx - 1, 3, 3, 1, lit ? "#ffe8a0" : "#c8d4de");
      if (lit) K.flame(lx, 13, true); else { K.d(lx, 12, M.soot); K.d(lx, 11, "#5a5660"); }
    } };

  // a horseshoe over the back door, for luck (points up so the luck stays in)
  S.horseshoe = { w: 11, h: 11, ax: 5, ay: 10, solid: null, states: ["default"], label: null, room: "backHall", mount: "wall", z: 58,
    paint(P, M, st, K) {
      const r = M.iron;
      for (const [dx, dy] of [[-4, 0], [-4, 1], [-4, 2], [-4, 3], [-3, 4], [-3, 5], [-2, 6], [-1, 7], [0, 7], [1, 7], [2, 6], [3, 5], [3, 4], [4, 3], [4, 2], [4, 1], [4, 0]]) { K.set(5 + dx, 2 + dy, dx < 0 ? r[0] : r[1]); K.set(5 + dx + (dx < 0 ? 1 : dx > 0 ? -1 : 0), 2 + dy + (dx === 0 ? -1 : 0), dx < 0 ? r[1] : r[2]); }
      for (const [x, y] of [[1, 4], [2, 7], [8, 4], [7, 7]]) K.d(x, y, M.out);
      K.d(5, 0, M.walnut[2]); K.d(5, 1, M.walnut[3]);
    } };

  // ======================================================================================= LIVING ROOM
  // GrandPip's armchair: a high wingback in old red velvet, worn pale on the arms and the seat, brass nail heads, a
  // patched cushion, short turned feet; his footstool goes in front of it
  S.armchair = { w: 30, h: 42, ax: 15, ay: 41, solid: [-13, -20, 13, 0], states: ["default"], label: "Sit", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const r = M.red, wood = M.walnut;
      // the back (tall, a rounded top) and the wings
      for (let y = 1; y < 22; y++) for (let x = 5; x < 25; x++) {
        const top = 1 + R(2.5 - 2.5 * Math.sqrt(Math.max(0, 1 - ((x - 14.5) / 10) ** 2))); if (y < top) continue;
        const tuft = (x % 5 === 2 && y % 6 === 4);
        K.set(x, y, y === top ? r[0] : tuft ? r[3] : x < 8 ? r[0] : x > 21 ? r[2] : (x + y) % 9 === 0 ? r[2] : r[1]);
      }
      for (const [x0, lit] of [[1, true], [24, false]]) for (let y = 6; y < 26; y++) for (let i = 0; i < 5; i++) {
        const curl = y < 9 ? (lit ? i > 4 - (y - 5) : i < y - 5) : true; if (!curl) continue;
        K.set(x0 + i, y, lit ? (i < 2 ? r[0] : r[1]) : (i > 2 ? r[3] : r[2]));
      }
      // the seat cushion (seen from above), worn paler in the middle, a patch
      for (let y = 20; y < 27; y++) for (let x = 6; x < 24; x++) K.set(x, y, y === 20 ? r[2] : (x - 15) ** 2 / 50 + (y - 23.5) ** 2 / 9 < 0.9 ? "#d48a96" : r[0]);
      K.rect(16, 22, 4, 3, "#d8b06a"); K.rect(16, 22, 4, 1, "#e8c88a"); for (const [x, y] of [[16, 22], [19, 22], [16, 24], [19, 24]]) K.d(x, y, "#8a6a3a");
      // the arms (rolled), worn at the fronts
      for (const [x0, lit] of [[1, true], [24, false]]) {
        for (let y = 22; y < 36; y++) for (let i = 0; i < 5; i++) K.set(x0 + i, y, lit ? (i === 0 ? r[0] : i < 3 ? r[1] : r[2]) : (i > 3 ? r[3] : r[2]));
        K.ell(x0 + 2.5, 22.5, 2.8, 2, (dx, dy) => (dy < -0.1 && dx < 0.3 ? "#e09aa6" : lit ? r[0] : r[2]));
        for (let y = 25; y < 35; y += 3) K.d(x0 + 2, y, M.brass[2]);
      }
      // the seat front (the apron), the skirt line, brass nails, the turned feet
      for (let y = 27; y < 36; y++) for (let x = 6; x < 24; x++) K.set(x, y, y === 27 ? r[0] : y > 33 ? r[2] : r[1]);
      for (let x = 7; x < 24; x += 3) K.d(x, 34, M.brass[1]);
      for (let x = 1; x < 29; x++) K.set(x, 36, r[3]);
      for (const x of [2, 26]) { K.rect(x, 37, 2, 4, wood[1]); K.set(x + 1, 37, wood[2]); K.set(x, 40, wood[3]); K.set(x + 1, 40, wood[3]); }
      // an antimacassar (a crocheted doily) on the headrest
      for (let x = 10; x < 20; x++) for (let y = 3; y < 7 - (Math.abs(x - 14.5) > 3 ? 1 : 0); y++) K.set(x, y, (x + y) % 2 ? "#fffaf0" : "#efe4d0");
      for (let x = 10; x < 20; x += 2) K.set(x, 7 - (Math.abs(x - 14.5) > 3 ? 1 : 0), "#efe4d0");
    } };

  S.footstool = { w: 18, h: 14, ax: 9, ay: 13, solid: [-7, -8, 7, 0], states: ["default"], label: "Put your feet up", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const r = M.red, w = M.walnut;
      K.ell(9, 5, 7.5, 4, (dx, dy) => (dy < -0.3 && dx < 0.3 ? r[0] : dx > 0.6 || dy > 0.5 ? r[2] : r[1]));
      K.d(9, 5, r[3]); K.d(7, 4, "#e09aa6");
      for (let x = 2; x < 16; x++) { K.set(x, 9, r[1]); K.set(x, 10, r[2]); }
      for (const x of [3, 13]) { K.rect(x, 11, 2, 2, w[1]); K.set(x + 1, 12, w[3]); K.set(x, 12, w[2]); }
    } };

  // the settee: a camel-back settee in faded green, a crocheted granny-square throw over its back, two cushions
  S.settee = { w: 50, h: 34, ax: 25, ay: 33, solid: [-24, -16, 24, 0], states: ["default"], label: "Sit", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const r = M.green, w = M.walnut;
      // the back: a carved walnut rail along the camel hump, the upholstery
      for (let x = 5; x < 45; x++) { const top = 3 + R(3 - 3 * Math.sin((x - 5) / 40 * PI)); for (let y = top; y < 18; y++) K.set(x, y, y === top ? w[1] : y === top + 1 ? r[0] : x > 41 ? r[2] : (x % 8 === 4 && y > top + 3 && y < 15) ? r[2] : r[1]); }
      // the throw: granny squares in cream, rose, sky and buttercup over the left of the back, hanging down
      const GR = ["#c0604e", "#6a7aa8", "#dcae4a", "#8aa070"];
      for (let y = 4; y < 22; y++) for (let x = 8; x < 26; x++) {
        if (y < 3 + R(3 - 3 * Math.sin((x - 5) / 40 * PI)) + 1) continue;
        if (y > 18 && (x + y) % 3 === 0) continue;
        const sx = Math.floor((x - 8) / 6), sy = Math.floor((y - 4) / 6), ix = (x - 8) % 6, iy = (y - 4) % 6, ring = Math.max(Math.abs(ix - 2.5), Math.abs(iy - 2.5));
        K.set(x, y, ring > 2 ? "#fff6e6" : ring > 1 ? GR[(sx + sy) % 4] : GR[(sx + sy + 2) % 4]);
      }
      for (let x = 8; x < 26; x += 2) K.set(x, 22, "#f2e2c8");
      // the seat (from above)
      for (let y = 18; y < 24; y++) for (let x = 6; x < 44; x++) K.set(x, y, (x === 25 ? r[2] : y === 18 ? r[2] : r[0]));
      for (let x = 8; x < 26; x++) if (hh(x, 1) > 0.3) K.set(x, 18 + (x % 2), "#fff6e6");
      // two cushions (a rose one and a plaid one)
      K.ell(36, 15, 5, 4, (dx, dy) => (dx < -0.2 && dy < -0.2 ? "#f2a0a8" : dx > 0.5 || dy > 0.4 ? "#b8505e" : "#e2707a")); K.d(36, 15, "#9a3a4a");
      // the rolled arms
      for (const [x0, lit] of [[1, true], [44, false]]) {
        for (let y = 14; y < 29; y++) for (let i = 0; i < 5; i++) K.set(x0 + i, y, lit ? (i < 2 ? r[0] : r[1]) : (i > 3 ? r[3] : r[2]));
        K.ell(x0 + 2.5, 14, 2.8, 2.2, (dx, dy) => (dy < 0 && dx < 0.3 ? r[0] : lit ? r[1] : r[2]));
      }
      // the front, a walnut seat rail, cabriole feet
      for (let y = 24; y < 29; y++) for (let x = 6; x < 44; x++) K.set(x, y, y === 24 ? r[0] : r[1]);
      K.grain(1, 29, 48, 2, w, false, 5);
      for (const x of [3, 23, 45]) { K.rect(x, 31, 2, 2, w[1]); K.set(x + 1, 31, w[2]); K.set(x - (x < 25 ? 1 : -2), 32, w[2]); }
    } };

  // the little side table by his armchair: his old pipe resting on a saucer, the tobacco tin, a match box, his specs case
  S.sideTable = { w: 16, h: 26, ax: 8, ay: 25, solid: [-6, -8, 6, 0], states: ["default"], label: null, room: "living", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak;
      K.ell(8, 9, 7.5, 4, (dx, dy) => (dy > 0.6 ? r[1] : dx < -0.3 && dy < 0 ? r[0] : r[0]));
      for (let x = 1; x < 16; x++) K.set(x, 12 + (Math.abs(x - 8) < 5 ? 1 : 0), r[2]);
      K.rect(7, 13, 2, 9, r[1]); K.set(8, 13, r[2]); K.rect(6, 15, 4, 1, r[0]); K.rect(6, 18, 4, 1, r[2]);
      for (const [x, y] of [[3, 24], [4, 23], [5, 22], [11, 22], [12, 23], [13, 24]]) { K.set(x, y, r[1]); K.set(x, y + 1, r[3]); }
      K.rect(7, 22, 2, 1, r[2]);
      // the tobacco tin (a red-and-gold tin), the pipe on its saucer
      K.rect(9, 5, 5, 4, "#b8404a"); K.rect(9, 5, 5, 1, "#e06a6a"); K.rect(9, 7, 5, 1, M.gold[2]); K.set(13, 6, "#7a2830"); K.set(13, 8, "#7a2830");
      K.ell(5, 9, 3, 1.2, K.sh(M.china)); K.ell(5, 8.5, 1.8, 1.2, (dx) => (dx < 0 ? M.walnut[1] : M.walnut[2])); K.d(5, 8, M.soot);
      K.dline(6, 9, 9, 10, M.walnut[3]); K.d(4, 7, M.leather[0]);
    } };

  // the bookshelf: a tall walnut case; the family Bible (big, dark leather, a gold cross), a row of almanacs (thin,
  // yellow-paper), Pip's adventure books (bright), a few leaning, a little pot plant and a candle on top
  S.bookshelf = { w: 34, h: 52, ax: 17, ay: 51, solid: [-16, -10, 16, 0], states: ["default"], label: "Read", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const r = M.walnut;
      K.top(1, 5, 32, 3, r);
      K.slab(1, 8, 32, 43, r, { vertical: true, seed: 3 });
      const shelves = [19, 31, 43];
      K.rect(4, 10, 26, 39, r[3]);
      for (let y = 11; y < 49; y++) for (let x = 4; x < 30; x++) K.set(x, y, x < 6 || y < 13 ? M.dark : "#4a2e26");
      for (const y of shelves) { K.rect(3, y, 28, 2, r[0]); K.rect(3, y + 2, 28, 1, r[2]); }
      K.rect(3, 48, 28, 2, r[1]);
      // top shelf: the family Bible lying flat + standing books
      const BK = [M.check, M.navy, M.green, M.plum, M.mustard, M.leather, ["#8ac0c8", "#5a9aa8", "#3a7484", "#24505c"]];
      let x = 5;
      K.rect(5, 15, 12, 4, "#3a2418"); K.rect(5, 15, 12, 1, "#5a3a26"); K.rect(16, 15, 1, 4, "#f4e8cc"); K.d(10, 16, M.gold[1]); K.d(10, 17, M.gold[1]); K.d(9, 16, M.gold[1]); K.d(11, 16, M.gold[1]);
      K.rect(6, 13, 10, 2, "#5a3a26"); K.rect(15, 13, 1, 2, "#f4e8cc");                            // a hymnal on it
      x = 18; for (const [w2, h2, c] of [[2, 7, 0], [3, 8, 1], [2, 6, 2], [3, 7, 3]]) { K.book(x, 18, w2, h2, BK[c]); x += w2; }
      K.rect(28, 15, 1, 4, M.oak[1]);                                                               // a bookend
      // middle shelf: the almanacs (thin, yellow) and a leaner
      x = 5; for (let i = 0; i < 9; i++) { K.book(x, 30, 1 + (i % 3 === 0 ? 1 : 0), 7 + (i % 2), i % 4 === 3 ? ["#fff0b0", "#f2d27a", "#c8a050", "#8a6a2a"] : ["#fff6d0", "#ecd890", "#c0a860", "#8a7440"], { band: false, label: i % 2 ? "#a08040" : null }); x += 1 + (i % 3 === 0 ? 1 : 0); }
      for (let j = 0; j < 7; j++) for (let i = 0; i < 3; i++) K.set(x + 1 + i + R(j * 0.5), 30 - j, i === 0 ? M.check[0] : M.check[1]);
      x = 22; for (const [w2, h2, c] of [[3, 8, 6], [2, 6, 4], [2, 7, 0]]) { K.book(x, 30, w2, h2, BK[c]); x += w2; }
      // bottom-middle shelf: Pip's adventure books (bright) and a stack lying flat
      x = 5; for (const [w2, h2, c] of [[3, 9, 1], [2, 8, 4], [3, 9, 3], [2, 7, 2], [2, 9, 6]]) { K.book(x, 42, w2, h2, BK[c]); x += w2; }
      for (const [y, c] of [[40, 0], [38, 2], [36, 5]]) { K.rect(19, y, 9, 2, BK[c][1]); K.rect(19, y, 9, 1, BK[c][0]); K.set(27, y + 1, "#f4e8cc"); }
      // bottom shelf: a sewing box? no: the photo album and baskets of papers
      K.rect(5, 44, 12, 4, M.wicker[1]); for (let i = 5; i < 17; i += 2) K.set(i, 45, M.wicker[3]); K.rect(5, 44, 12, 1, M.wicker[0]);
      for (let i = 0; i < 3; i++) K.rect(7 + i * 3, 43, 2, 1, "#fffaf0");
      K.book(19, 47, 9, 4, ["#a8604a", "#8a3a3a", "#6a2a2a", "#4a1c1c"]);
      // on top: a pot of trailing ivy and a candle in a brass stick
      K.rect(5, 3, 5, 3, "#c8704a"); K.rect(5, 3, 5, 1, "#e08a5a");
      for (const [px2, py2] of [[5, 2], [6, 1], [8, 1], [9, 2], [4, 4], [3, 6], [3, 8], [10, 4], [11, 6], [7, 0]]) K.set(px2, py2, (px2 + py2) % 2 ? M.leaf[1] : M.leaf[2]);
      K.rect(25, 1, 2, 5, M.wax[1]); K.set(25, 1, M.wax[0]); K.ell(26, 6, 2.5, 1, K.sh(M.brass));
    } };

  // ---- the mantel set (on the hearth's mantel shelf)
  S.mantelClock = { w: 14, h: 14, ax: 7, ay: 13, solid: null, states: ["default"], label: "Look at the clock", room: "living", mount: "mantel",
    paint(P, M, st, K) {
      const r = M.walnut;
      for (let x = 1; x < 13; x++) { const top = 2 + R(3 - 3 * Math.sin((x - 1) / 11 * PI)); for (let y = top; y < 12; y++) K.set(x, y, y === top ? r[0] : x < 3 ? r[0] : x > 10 ? r[2] : r[1]); }
      K.rect(0, 12, 14, 2, r[2]); K.rect(0, 12, 14, 1, r[0]);
      K.ell(7, 7.5, 3.3, 3.3, (dx, dy, d) => (d > 0.6 ? M.brass[dx < 0 ? 0 : 2] : "#fffaf0"));
      K.d(7, 7, M.out); K.d(7, 6, M.out); K.d(8, 7, M.out); K.d(7, 0, M.brass[1]); K.d(7, 1, M.brass[2]);
    } };
  S.candlestick = { w: 7, h: 18, ax: 3, ay: 17, solid: null, states: ["lit", "out"], label: "Light the candle", room: "living", mount: "mantel",
    paint(P, M, st, K) {
      const b = M.brass;
      K.ell(3.5, 16, 3.2, 1.3, K.sh(b)); K.rect(3, 9, 1, 7, b[1]); K.set(2, 12, b[0]); K.set(4, 12, b[2]); K.ell(3.5, 9, 2.2, 0.8, K.sh(b));
      K.rect(2, 4, 3, 5, M.wax[1]); K.set(2, 4, M.wax[0]); K.set(4, 6, M.wax[2]); K.set(4, 5, M.wax[0]);
      if (st === "lit") K.flame(3, 4, false); else { K.d(3, 3, M.soot); }
    } };
  // the family portrait (an oil painting in a gilt frame): Mom in her blue dress and pink kerchief, GrandPip with his white
  // beard and red braces, little Pip in front with his ginger hair and lavender bandana; a soft sky behind them
  S.familyPortrait = { w: 30, h: 24, ax: 15, ay: 23, solid: null, states: ["default"], label: "Look", room: "living", mount: "wall", z: 52,
    paint(P, M, st, K) {
      const f = K.frame(0, 0, 30, 24, M.gold, 2);
      for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) K.set(x, y, y < 8 ? "#b8cce0" : y < 13 ? "#c8d4c0" : "#a8b890");
      for (let x = f.x; x < f.x + f.w; x++) if ((x * 7) % 5 < 2) K.set(x, f.y + 1 + (x % 3), "#d8e4f0");
      // GrandPip (right, back)
      K.ell(20, 9, 3, 3, (dx, dy) => (dy < -0.4 ? "#f2c3a0" : "#f2c3a0")); K.ell(20, 12, 3, 2.6, "#f4f1ea"); K.d(19, 8, M.out); K.d(21, 8, M.out); K.rect(17, 8, 1, 3, "#f4f1ea"); K.rect(23, 8, 1, 3, "#f4f1ea");
      K.rect(16, 14, 9, 8, "#7a5236"); K.rect(18, 14, 1, 8, "#9a3a3a"); K.rect(22, 14, 1, 8, "#9a3a3a"); K.rect(19, 14, 3, 3, "#ece0c4");
      // Mom (left, back)
      K.ell(10, 8.5, 3, 3.2, "#f6c8a4"); K.rect(7, 5, 7, 2, "#e2707a"); K.set(8, 5, "#fff2e8"); K.rect(7, 7, 1, 3, "#8a4a2a"); K.rect(13, 7, 1, 3, "#8a4a2a");
      K.d(9, 9, M.out); K.d(11, 9, M.out); K.d(10, 11, "#c8606e");
      K.rect(6, 12, 9, 10, "#7d8fcf"); K.rect(8, 13, 5, 9, "#fbf6ea"); K.rect(6, 12, 9, 1, "#5d6db0");
      // little Pip (front, middle)
      K.ell(15, 14, 2.6, 2.6, "#ffdcc0"); K.rect(13, 11, 5, 2, "#c27a43"); K.d(13, 13, "#c27a43"); K.d(16, 11, "#8f532c");
      K.d(14, 14, M.out); K.d(16, 14, M.out); K.rect(12, 17, 7, 5, "#c69c62"); K.rect(12, 17, 7, 1, "#9886ec");
    } };
  // Grandma's small oval portrait (gone some years; a soft sepia likeness, a sprig of lavender tucked in the frame)
  S.grandmaPortrait = { w: 14, h: 17, ax: 7, ay: 16, solid: null, states: ["default"], label: "Look", room: "living", mount: "wall", z: 50,
    paint(P, M, st, K) {
      K.ell(7, 8, 6.6, 7.8, (dx, dy, d) => (d > 0.62 ? (dx < -0.2 && dy < 0 ? M.gold[0] : dx > 0.3 || dy > 0.4 ? M.gold[2] : M.gold[1]) : d > 0.52 ? M.gold[3] : dy < -0.2 ? "#e8dcc0" : "#dccca8"));
      K.ell(7, 7, 2.4, 2.7, "#e8c8a4"); K.ell(7, 5, 2.8, 1.6, "#c8c0b4"); K.d(7, 3, "#b0a898"); K.d(6, 7, "#5a4038"); K.d(8, 7, "#5a4038"); K.d(7, 9, "#b07070");
      K.rect(4, 10, 7, 3, "#8a6a5a"); K.rect(6, 10, 3, 1, "#f4ead8"); K.d(7, 11, M.brass[1]);
      K.d(12, 2, "#9a7ad0"); K.d(11, 1, "#b49aff"); K.d(12, 0, "#9a7ad0"); K.d(13, 3, M.leaf[2]);
    } };
  // the pressed-flower frame: a little walnut frame, a sampler of pressed wildflowers on cream paper
  S.pressedFlowers = { w: 16, h: 20, ax: 8, ay: 19, solid: null, states: ["default"], label: "Look", room: "living", mount: "wall", z: 36,
    paint(P, M, st, K) {
      const f = K.frame(0, 0, 16, 20, M.walnut, 2);
      K.rect(f.x, f.y, f.w, f.h, "#f8f0dc");
      for (const [x, y, c, s] of [[5, 6, "#e2707a", 1], [10, 5, "#9a7ad0", 1], [7, 11, "#f2d27a", 1], [11, 13, "#9ac0f2", 0], [5, 14, "#ffffff", 0]]) {
        K.dline(x, y + 1, x + (x > 8 ? -1 : 1), f.y + f.h - 2, M.sage[2]);
        K.d(x, y, c); K.d(x - 1, y, c); K.d(x + 1, y, c); K.d(x, y - 1, c); if (s) K.d(x, y + 1, c); K.d(x, y, "#fff2a0");
      }
      K.d(9, 9, M.sage[1]); K.d(10, 10, M.sage[1]); K.d(4, 10, M.sage[1]);
    } };

  // ---- the oil lamps (§12: flame only). A glass chimney over the burner; lit: the flame and a warm glass, out: a cold
  // grey glass and a blackened wick
  function chimney(K, M, x, y0, y1, lit, bulge = 2.5) {   // a glass chimney centred on x from row y0 (top) to y1
    for (let y = y0; y <= y1; y++) { const t = (y - y0) / Math.max(1, y1 - y0), b = t > 0.45 && t < 0.9 ? bulge : 1.5; for (let i = -b; i <= b; i++) K.set(x + i, y, lit ? (i < -0.5 ? "#fffbe8" : i > 1 ? "#ffd27a" : "#fff2c0") : (i < -0.5 ? "#f0f6fa" : i > 1 ? "#a8b8c8" : "#d8e4ee")); }
    K.rect(x - 1, y0 - 1, 3, 1, lit ? "#ffe8a0" : "#c8d4de");
  }
  // the parlour lamp (the best room's little bit of Victorian): a brass foot on a crocheted doily, a font of painted
  // milk glass with roses, a matching painted globe over the chimney; lit, the globe glows like a peach
  S.parlorLamp = { w: 18, h: 36, ax: 9, ay: 35, solid: null, states: ["lit", "out"], label: "Light the lamp", room: "living", mount: "table",
    paint(P, M, st, K) {
      const lit = st === "lit", b = M.brass;
      for (let x = 1; x < 17; x++) { K.set(x, 34, (x % 2) ? "#fffaf0" : "#efe4d0"); if (x > 2 && x < 15) K.set(x, 35, (x % 3) ? "#efe4d0" : "#fffaf0"); }
      K.ell(9, 32.5, 5, 1.5, K.sh(b)); K.rect(8, 28, 3, 4, b[1]); K.set(8, 28, b[0]); K.set(10, 30, b[2]);
      // the font: painted milk glass (cream, a rose band)
      K.ell(9, 24, 6, 4.5, (dx, dy, d) => (d > 0.7 && dx > 0.2 ? "#d8ccb4" : dx < -0.3 && dy < -0.2 ? "#fffcf2" : "#f4ead6"));
      for (const [x, y, c] of [[6, 24, "#c8606e"], [7, 23, "#e2808a"], [11, 24, "#c8606e"], [12, 25, "#e2808a"], [9, 25, M.sage[1]], [8, 25, M.sage[2]], [10, 23, M.sage[1]]]) K.d(x, y, c);
      K.rect(6, 19, 7, 2, b[1]); K.rect(6, 19, 7, 1, b[0]); K.d(12, 20, b[2]);
      // the globe (the same painted glass): lit glowing, out cream
      K.ell(9, 11, 7, 6.5, (dx, dy, d) => (lit ? (d < 0.35 ? "#fffbe0" : d < 0.7 ? "#ffe0a8" : "#f0b880") : d > 0.7 && dx > 0.2 ? "#d8ccb4" : dx < -0.3 && dy < -0.2 ? "#fffcf2" : "#f4ead6"));
      for (const [x, y, c] of [[5, 12, "#c8606e"], [6, 11, "#e2808a"], [12, 10, "#c8606e"], [13, 11, "#e2808a"], [9, 13, M.sage[1]], [8, 14, M.sage[2]], [10, 9, M.sage[1]]]) K.d(x, y, c);
      K.rect(7, 17, 5, 1, b[2]);
      chimney(K, M, 9, 1, 5, lit, 1.5);
      if (lit) { K.d(9, 7, "#fffbe8"); K.d(8, 8, "#fff6c0"); }
    } };
  // the reading lamp (by GrandPip's chair): a plain glass font lamp with a finger loop, its tall chimney
  S.readingLamp = { w: 14, h: 30, ax: 7, ay: 29, solid: null, states: ["lit", "out"], label: "Light the lamp", room: "living", mount: "table",
    paint(P, M, st, K) {
      const lit = st === "lit", b = M.brass;
      K.ell(7, 27.5, 5, 1.6, K.sh(b)); K.rect(6, 24, 3, 3, b[1]); K.set(6, 24, b[0]);
      K.ell(12, 25, 1.8, 1.8, (dx, dy, d) => (d > 0.4 ? b[1] : -1));                              // the finger loop
      K.ell(7, 20, 4.5, 3.6, (dx, dy) => (dy > 0.1 ? (dx < -0.3 ? "#f2c46a" : "#d89a3a") : dx < -0.3 && dy < -0.3 ? "#ffffff" : dx > 0.4 ? "#9ab8c8" : "#cfe6f2"));
      K.rect(4, 15, 7, 2, b[1]); K.set(4, 15, b[0]); K.set(10, 16, b[2]);
      chimney(K, M, 7, 2, 14, lit);
      if (lit) K.flame(7, 13, true); else { K.d(7, 13, M.soot); K.d(7, 12, "#5a5660"); }
    } };

  // ---- Mom's sewing corner
  // her indoor rocker: a slat-back rocker with a blue gingham cushion; "project": her knitting on the arm (red and cream
  // rows on the needles, the ball of yarn trailing to the floor)
  S.momRocker = { w: 26, h: 46, ax: 13, ay: 45, solid: [-11, -14, 11, 0], states: ["project", "empty"], label: "Sit", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak, cu = M.blue;
      // the back: two posts with finials, a curved top rail, spindles
      for (const x of [4, 20]) { K.leg(x, 3, 30, r); K.ell(x + 1, 2, 1.6, 1.6, K.sh(r)); }
      K.grain(6, 4, 14, 3, r, false, 2); K.grain(6, 15, 14, 2, r, false, 4);
      for (const x of [8, 11, 14, 17]) for (let y = 7; y < 15; y++) { K.set(x, y, r[1]); K.set(x + 1, y, r[2]); }
      // the cushion (blue gingham) on the seat, and a little tie-on back pad
      for (let y = 22; y < 29; y++) for (let x = 4; x < 22; x++) K.set(x, y, y === 22 ? cu[0] : y === 28 ? cu[3] : ((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? cu[1] : "#e8f0fa"));
      K.slab(3, 29, 20, 2, r, { grain: false });
      // the arms, the front legs, the rockers (long curved runners)
      for (const x of [2, 21]) { K.rect(x, 19, 3, 2, r[0]); K.set(x + 2, 20, r[2]); K.leg(x + 1, 21, 38, r); }
      K.leg(5, 31, 38, r); K.leg(19, 31, 38, r);
      for (let x = 0; x < 26; x++) { const y = 40 + R(((x - 12.5) / 12.5) ** 2 * 3); K.set(x, y, r[1]); K.set(x, y + 1, r[3]); }
      if (st === "project") {
        // the knitting over the right arm: red and cream rows, two needles with red knobs, the ball below
        for (let y = 18; y < 28; y++) for (let x = 17; x < 24; x++) if (x - 17 < 7 - (y > 24 ? y - 24 : 0)) K.set(x, y, Math.floor(y / 2) % 2 ? "#c84a4a" : "#f2e2c8");
        K.dline(15, 16, 25, 20, "#d8dce8"); K.dline(16, 19, 25, 17, "#d8dce8"); K.d(15, 16, "#c83a3a"); K.d(16, 19, "#c83a3a");
        K.yarn(13, 36, "yarn");
        K.dline(20, 28, 18, 36, "#e9dcc0");
      }
    } };

  // the yarn basket: a round willow basket with handles; "empty", "some" (a few balls), "full" (heaped up, spilling over:
  // a ball rolled out on the floor). Optional ":kind,kind,…" after the state picks the balls shown (the basket's real
  // yarn, in order); otherwise a cheerful mix of looks
  const MIX = ["yarn", "bubblegum", "steelYarn", "mossYarn", "emberthread", "cottonCandy", "sapphireYarn", "honeyYarn", "silk", "rubyYarn", "alpaca", "emeraldYarn", "glitterYarn", "kelpYarn"];
  S.yarnBasket = { w: 36, h: 31, ax: 17, ay: 29, solid: [-13, -10, 13, 0], states: ["empty", "some", "full"], label: "Yarn basket", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const [lvl, ks] = String(st).split(":"), kinds = ks ? ks.split(",").filter(Boolean) : MIX, w = M.wicker;
      const n = lvl === "full" ? 14 : lvl === "some" ? 5 : 0;
      // the opening (seen from above): the far inner wall, the dark inside; the balls sit in it, the near wall hides
      // their bottoms; the near wall's top follows the rim's curve
      const cx = 17, cy = 12, rx = 14, ry = 4.5, rimY = (x) => cy + ry * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - cx) / rx) ** 2));
      K.ell(cx, cy, rx, ry, (dx, dy) => (dy < -0.35 ? (dx < -0.3 ? w[1] : w[2]) : "#5a3a22"));
      for (let x = 5; x < 30; x++) if (x % 3 === 0) K.set(x, Math.round(cy - ry * Math.sqrt(Math.max(0, 1 - ((x + 0.5 - cx) / rx) ** 2))) + 1, w[3]);
      const spots = [[7, 6], [15, 5], [22, 6], [11, 8], [19, 8], [25, 8], [3, 4], [9, 1], [17, 2], [24, 2], [13, -1], [20, -1], [5, 0], [28, 3]];
      for (let i = 0; i < Math.min(n, 12); i++) K.yarn(spots[i][0], spots[i][1] + (n > 5 ? 0 : 3), kinds[i % kinds.length]);
      // the near wall: woven willow (over-under), a little tapered, shaded round
      for (let x = 3; x < 32; x++) { const yt = Math.round(rimY(x)); for (let y = yt; y < 28; y++) { const half = 14.5 - (y - 12) * 0.12; const k = (x + 0.5 - cx) / half; if (Math.abs(k) > 1) continue; const row = Math.floor((y - 12) / 2), weave = (Math.floor((x + row * 2) / 3) + row) % 2; K.set(x, y, k < -0.72 ? w[0] : k > 0.66 ? w[2] : weave ? w[1] : (y % 2 ? w[2] : w[1])); } }
      for (let x = 4; x < 31; x++) K.set(x, 28, w[3]);
      // the rolled rim: a lit twist along the near edge, the far edge
      for (let x = 3; x < 32; x++) { const yt = Math.round(rimY(x)); K.set(x, yt, x % 3 ? w[0] : w[1]); K.set(x, yt + 1, x % 3 ? w[1] : w[2]); }
      for (const hx of [2, 32]) { K.set(hx, 11, w[1]); K.set(hx, 10, w[0]); K.set(hx + (hx < 10 ? -1 : 1), 11, w[2]); K.set(hx + (hx < 10 ? -1 : 1), 12, w[2]); }
      // a little gingham bow on the rim
      K.d(9, 16, "#c84a4a"); K.d(8, 15, "#e06a6a"); K.d(10, 15, "#e06a6a"); K.d(9, 17, "#9a3236"); K.d(8, 17, "#9a3236");
      if (n > 12) { K.yarn(20, 13, kinds[12 % kinds.length]); K.yarn(24, 20, kinds[13 % kinds.length]); K.dline(27, 22, 32, 28, V.YarnBall?.lookOf?.(kinds[13 % kinds.length])?.base ?? "#e9dcc0"); }
    } };

  // the small sewing table: a drop-leaf with a drawer; the needle case (closed / open) and a tomato pincushion on top,
  // a spool or two, her scissors
  S.sewingTable = { w: 22, h: 30, ax: 11, ay: 29, solid: [-10, -9, 10, 0], states: ["closed", "open"], label: "Needle case", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak;
      K.box(1, 6, 20, 9, 4, r, { seed: 8 }); K.d(11, 17, M.brass[1]);
      for (const x of [2, 18]) K.leg(x, 19, 28, r);
      K.rect(4, 24, 14, 1, r[2]);
      drawNeedleCase(K, M, 3, 6, st === "open", true);
      // the pincushion (a red tomato with a green top, pins in it) and a strawberry
      K.ell(16, 11, 3, 2.4, K.sh4(M.apple)); K.d(16, 9, M.leaf[1]); K.d(15, 9, M.leaf[2]); K.d(17, 9, M.leaf[2]);
      for (const [x, y, c] of [[15, 10, "#ffffff"], [17, 10, "#ffd24a"], [16, 11, "#9ac0f2"]]) { K.d(x, y - 1, c); }
      // a wooden spool of thread, her scissors
      K.rect(19, 9, 2, 3, "#f2a0a8"); K.set(19, 8, r[1]); K.set(20, 8, r[1]); K.set(19, 12, r[2]); K.set(20, 12, r[2]);
      K.dline(13, 13, 16, 14, M.tin[1]); K.d(12, 13, M.iron[1]); K.d(12, 14, M.iron[1]);
    } };
  // the needle case on its own (bigger, for the panel): a little hinged walnut box lined in red velvet; open: Mom's needles
  // laid in it, the current tier's pair in front
  function drawNeedleCase(K, M, x, y, open, small) {
    const r = M.walnut, w = 11, h = small ? 5 : 8;
    if (!open) {
      K.rect(x, y, w, h, r[1]); K.rect(x, y, w, 1, r[0]); K.rect(x, y + h - 1, w, 1, r[3]); K.rect(x + w - 1, y, 1, h, r[2]);
      K.rect(x, y + 2, w, 1, r[2]); K.d(x + 5, y + 2, M.brass[1]); K.d(x + 2, y + 1, r[0]);
    } else {
      K.rect(x, y - h + 1, w, h - 1, r[1]); K.rect(x + 1, y - h + 2, w - 2, h - 3, "#a83a4a"); K.rect(x, y - h + 1, w, 1, r[0]);   // the lid, up
      K.rect(x, y, w, h, r[1]); K.rect(x + 1, y + 1, w - 2, h - 2, "#c84a5a"); K.rect(x + 1, y + 1, w - 2, 1, "#8a2a3a"); K.rect(x, y + h - 1, w, 1, r[3]);
      const cols = ["#c89a5a", "#e8d4a8", "#f4ecd8", "#c8d0dc", "#a8c8f8", "#e8b0ff"];
      for (let i = 0; i < (small ? 3 : 6); i++) K.dline(x + 1, y + 2 + i * (small ? 1 : 1), x + w - 2, y + 2 + i * (small ? 1 : 1), cols[i]);
    }
  }
  S.needleCase = { w: 18, h: 16, ax: 9, ay: 15, solid: null, states: ["closed", "open"], label: "Needle case", room: "living", mount: "table",
    paint(P, M, st, K) {
      const r = M.walnut, open = st === "open";
      if (!open) {
        K.box(1, 5, 16, 4, 6, r, { seed: 2 }); K.rect(1, 10, 16, 1, r[3]);
        K.rect(7, 9, 4, 3, M.brass[1]); K.d(8, 10, M.brass[3]); K.set(7, 9, M.brass[0]);
        for (let i = 3; i < 15; i += 4) K.d(i, 7, r[2]);
        K.d(3, 6, M.brass[1]); K.d(14, 6, M.brass[1]);
      } else {
        K.slab(1, 0, 16, 6, r); K.rect(2, 1, 14, 4, "#a83a4a"); K.rect(2, 1, 14, 1, "#7a2a36");
        K.box(1, 6, 16, 4, 5, r, { seed: 2 }); K.rect(2, 7, 14, 3, "#c84a5a");
        const cols = [["#d8a066", "#8a5a30"], ["#f0d8a8", "#b8986a"], ["#fffaf0", "#cfc2a6"], ["#e8eef4", "#8e98aa"], ["#c8dcff", "#6a8ac8"], ["#f6d0ff", "#a070d0"]];
        for (let i = 0; i < 3; i++) { K.dline(3, 7 + i, 14, 7 + i, cols[i * 2][0]); K.d(14, 7 + i, cols[i * 2][1]); }
      }
    } };
  // the needles, one icon per tier (a crossed pair, each tier's own material and knobs): wooden, fine, bone, steel,
  // moonsteel, enchanted
  const NEEDLES = {
    wooden: { shaft: ["#e0a868", "#b47c46", "#7a4c26"], knob: ["#e06a6a", "#a83a3a"] },
    fine: { shaft: ["#f6dcaa", "#d4ac70", "#9a7444"], knob: ["#7ac0a0", "#3a8068"] },
    bone: { shaft: ["#fffcf0", "#ece2c8", "#b8a684"], knob: ["#d8ccb0", "#8e7c68"] },
    steel: { shaft: ["#ffffff", "#c8d0dc", "#7a8498"], knob: ["#f2c14a", "#9a6a24"] },
    moonsteel: { shaft: ["#f4f8ff", "#a8c0e8", "#5a6ea8"], knob: ["#e8f0ff", "#7a8ac8"], glint: "#ffffff" },
    enchanted: { shaft: ["#fff2ff", "#e0a8f8", "#9a58d0"], knob: ["#ffd27a", "#ff8a3c"], glint: "#fff6c0" },
  };
  S.needles = { w: 14, h: 14, ax: 7, ay: 13, solid: null, states: Object.keys(NEEDLES), label: null, room: "living", mount: "icon",
    paint(P, M, st, K) {
      const N = NEEDLES[st] ?? NEEDLES.wooden;
      const needle = (x0, y0, x1, y1) => {
        const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
        for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; K.d(x, y, i > n - 2 ? N.shaft[2] : N.shaft[1]); if (i > 1 && i < n - 2) K.set(x + 1, y, N.shaft[0]); }
        K.ell(x0 + 0.5, y0 + 0.5, 1.6, 1.6, (dx, dy) => (dx < 0 && dy < 0 ? N.knob[0] : N.knob[1]));
      };
      needle(2, 2, 11, 12); needle(11, 2, 2, 12);
      if (N.glint) { K.d(6, 5, N.glint); K.d(12, 9, N.glint); K.d(1, 8, N.glint); if (st === "enchanted") { K.d(3, 10, "#ffb0e0"); K.d(10, 0, "#ffd27a"); } }
      // a few loops of yarn on the needles
      for (const [x, y] of [[5, 8], [8, 8], [6, 9], [7, 9]]) K.set(x, y, "#e2707a");
    } };
  S.pincushion = { w: 9, h: 9, ax: 4, ay: 8, solid: null, states: ["default"], label: null, room: "living", mount: "table",
    paint(P, M, st, K) {
      K.ell(4.5, 5, 4, 3.2, K.sh4(M.apple)); K.d(4, 2, M.leaf[1]); K.d(3, 2, M.leaf[2]); K.d(5, 2, M.leaf[2]); K.d(4, 1, M.leaf[2]);
      for (const [x, y, c] of [[2, 3, "#ffffff"], [6, 3, "#ffd24a"], [7, 5, "#9ac0f2"], [3, 4, "#7ac0a0"]]) K.d(x, y, c);
      K.dline(2, 6, 7, 6, M.apple[2]);
    } };

  // the wall shelves of yarn: two pine shelves on iron brackets; "empty", "filling", "full" (balls in a row, a few skeins)
  S.yarnShelves = { w: 42, h: 34, ax: 21, ay: 33, solid: null, states: ["empty", "filling", "full"], label: "Yarn shelves", room: "living", mount: "wall", z: 20,
    paint(P, M, st, K) {
      const [lvl, ks] = String(st).split(":"), kinds = ks ? ks.split(",").filter(Boolean) : MIX.slice(2).concat(MIX.slice(0, 2));
      const n = lvl === "full" ? 6 : lvl === "filling" ? 3 : 0;
      for (const y of [13, 29]) {
        K.box(1, y - 3, 40, 3, 2, M.pine, { seed: y });
        for (const bx of [5, 35]) { K.rect(bx, y + 2, 1, 3, M.iron[1]); K.dline(bx, y + 4, bx + 2, y + 2, M.iron[1]); }
      }
      const rowY = [2, 18];
      let k = 0;
      for (const ry of rowY) for (let i = 0; i < n; i++) { const kind = kinds[k++ % kinds.length]; K.yarn(2 + i * 5.4 + (ry > 10 ? 1 : 0), ry, kind); }
      if (lvl === "full") { // a few skeins draped at the ends (twisted hanks)
        for (const [x, y, c] of [[39, 4, "#9a7ad0"], [39, 20, "#e2707a"]]) for (let j = 0; j < 8; j++) { K.set(x + (j % 2), y + j, c); K.set(x + 1 - (j % 2), y + j, "#ffffff"); }
      }
      if (lvl === "empty") { K.d(8, 9, "#e9dcc0"); K.dline(8, 9, 14, 10, "#e9dcc0"); }   // a stray end of yarn
    } };

  // Patches' window-seat cushion: a plump patchwork cushion (a dent where she sleeps), a tassel at each corner
  S.windowCushion = { w: 30, h: 14, ax: 15, ay: 13, solid: null, states: ["default"], label: "Pet Patches", room: "living", mount: "floor",
    paint(P, M, st, K) {
      const Q = ["#d07a68", "#8a9ac0", "#e8c870", "#a0b888", "#c09ab8"], QD = ["#a85a4a", "#64749c", "#c0a050", "#7a9068", "#9a7894"];
      for (let y = 2; y < 12; y++) for (let x = 2; x < 28; x++) {
        const dx = (x - 15) / 13, dy = (y - 6.5) / 5, d = dx * dx * 0.3 + dy * dy; if (Math.abs(dx) > 0.98 && Math.abs(dy) > 0.8) continue;
        const pi = (Math.floor(x / 5) + Math.floor(y / 4) * 2) % 5, shade = y > 9 || x > 25 || (Math.hypot(x - 15, (y - 6) * 2) < 6 && y > 6);
        K.set(x, y, shade ? QD[pi] : Q[pi]); void d;
      }
      for (let x = 3; x < 27; x++) { K.set(x, 2, "#ffffff"); if (x % 5 === 0) for (let y = 3; y < 11; y++) K.set(x, y, "#fffaf0"); }
      K.ell(15, 6, 5, 2, (dx, dy) => (dy < 0 ? QD[1] : QD[3]));
      for (const [x, y] of [[1, 2], [28, 2], [1, 11], [28, 11]]) { K.d(x, y, "#e2707a"); K.d(x + (x < 10 ? -1 : 1), y + 1, "#c8606e"); }
    } };

  // ======================================================================================= KITCHEN
  // the cast-iron cookstove: a black range on legs, a nickel rail, the firebox door with its vent (glowing when lit), the
  // oven door, the warming shelf, the stovepipe collar; the stew pot, the kettle and the skillet on the cooktop
  S.cookstove = { w: 40, h: 50, ax: 20, ay: 49, solid: [-18, -16, 18, 0], states: ["cold", "lit"], label: "The stove", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.iron, lit = st === "lit", t = M.tin;
      // the stovepipe collar and the warming shelf up on its rods
      K.rect(28, 0, 6, 10, r[1]); K.rect(28, 0, 1, 10, r[0]); K.rect(33, 0, 1, 10, r[3]); K.rect(27, 3, 8, 1, r[2]);
      K.box(2, 9, 36, 3, 3, r, { grain: false }); for (let x = 3; x < 37; x += 4) K.set(x, 14, t[1]);
      for (const x of [3, 36]) K.rect(x, 15, 1, 6, t[2]);
      // the cooktop (from above): six lids, the reservoir at the right
      K.rect(1, 20, 38, 10, r[1]); K.rect(1, 20, 38, 1, r[2]); K.rect(1, 29, 38, 1, r[0]);
      for (const [cx, cy] of [[7, 24], [15, 24], [23, 24]]) { K.ell(cx, cy + 0.5, 3.6, 2.4, (dx, dy, d) => (d > 0.6 ? r[3] : dx < 0 && dy < 0 ? r[0] : r[2])); K.d(cx, cy, t[1]); }
      K.rect(30, 21, 8, 8, t[1]); K.rect(30, 21, 8, 1, t[0]); K.rect(37, 21, 1, 8, t[2]); K.rect(31, 22, 6, 1, t[3]);
      // the front: the firebox door (left), the oven door (right), a nickel rail and trim, the ash drawer, legs
      K.slab(1, 30, 38, 13, r, { grain: false, deep: true });
      for (let x = 1; x < 39; x++) K.set(x, 30, t[1]);
      K.rect(3, 32, 11, 9, r[2]); K.rect(4, 33, 9, 7, r[1]); K.rect(4, 33, 9, 1, r[0]);
      for (let i = 0; i < 4; i++) { K.d(5 + i * 2, 37, lit ? (i % 2 ? "#ff8a2a" : "#ffd27a") : r[3]); K.d(5 + i * 2, 38, lit ? "#ffb03a" : r[3]); }
      if (lit) { K.d(6, 36, "#fff2a0"); K.d(10, 36, "#fff2a0"); }
      K.d(12, 35, t[0]); K.d(12, 36, t[1]);
      K.rect(16, 32, 21, 9, r[2]); K.rect(17, 33, 19, 7, r[1]); K.rect(17, 33, 19, 1, r[0]);
      K.ell(26.5, 36.5, 4, 2, (dx, dy) => (dy < 0 ? t[0] : t[2])); K.d(26, 36, r[2]); K.d(27, 36, r[2]);   // the nickel nameplate
      K.rect(16, 39, 21, 1, t[1]); K.d(35, 36, t[0]); K.d(35, 37, t[1]);
      for (let x = 1; x < 39; x++) K.set(x, 42, t[2]);
      K.rect(3, 43, 34, 2, r[2]); K.rect(14, 43, 8, 1, r[1]);
      for (const x of [2, 35]) { K.rect(x, 45, 3, 4, r[1]); K.set(x, 45, r[0]); K.set(x + 2, 48, r[3]); K.set(x - (x < 10 ? 0 : -2), 48, r[2]); }
      // on top: the stew pot (back left), the kettle (middle), the skillet (front right, its handle out)
      const GW = ["#b8d4f4", "#5a80c0", "#3a5a98", "#24386a"], CU = ["#ffc08a", "#e08a4a", "#a85a2a", "#6a3418"];
      for (let y = 15; y < 21; y++) for (let x = 3; x < 14; x++) K.set(x, y, x < 5 ? GW[0] : x > 11 ? GW[2] : (x * 7 + y * 3) % 11 === 0 ? "#ffffff" : GW[1]);   // the stew pot (blue graniteware)
      K.ell(8.5, 15, 5.6, 1.8, (dx, dy, d) => (d > 0.5 ? (dy < 0 ? GW[0] : GW[1]) : GW[3])); K.d(2, 16, GW[2]); K.d(14, 16, GW[2]); K.rect(3, 20, 11, 1, GW[3]);
      K.ell(20, 17.5, 4.5, 3.5, K.sh4(CU)); K.rect(18, 13, 4, 2, CU[1]); K.d(18, 13, CU[0]); K.d(20, 12, CU[2]); K.dline(24, 17, 27, 14, CU[2]); K.dline(16, 14, 17, 11, CU[3]); K.dline(17, 11, 23, 11, CU[3]); K.dline(23, 11, 24, 14, CU[3]); K.d(18, 16, "#ffe0b0");   // the copper kettle
      K.ell(31, 26, 5, 2.4, (dx, dy, d) => (d > 0.6 ? r[0] : r[3])); K.ell(31, 26, 3.6, 1.4, r[2]); K.rect(35, 25, 4, 2, r[1]); K.set(38, 25, r[0]);
      if (lit) {   // steam from the kettle and the pot; the cooktop's heat glows round the lids
        for (const [x, y] of [[26, 11], [27, 9], [26, 7], [8, 12], [9, 10], [8, 8]]) K.d(x, y, "#ffffff");
        K.d(7, 25, "#ff8a2a"); K.d(15, 25, "#ff8a2a");
      }
    } };

  // the work counter: a pine counter with a flour-dusted top; the rolling pin, a crock of utensils, the stoneware crocks, the
  // bread bowl with a rising loaf under a cloth, a pie cooling, a drawer and a cupboard below with a gingham curtain
  S.workCounter = { w: 44, h: 42, ax: 22, ay: 41, solid: [-21, -14, 21, 0], states: ["default", "pie"], label: null, room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.pine, c = M.crock;
      K.box(1, 12, 42, 13, 3, r, { seed: 11 });
      for (let i = 0; i < 20; i++) K.set(22 + (hh(i, 3) * 14 | 0), 15 + (hh(i, 9) * 8 | 0), "#fffaf0");        // a dusting of flour
      // the cupboard: a gingham curtain on a rod, the drawer
      K.slab(1, 28, 42, 4, r); K.d(11, 30, M.iron[1]); K.d(32, 30, M.iron[1]);
      for (let y = 32; y < 40; y++) for (let x = 2; x < 42; x++) { const gather = (x % 4 === 0); K.set(x, y, gather ? M.check[2] : K.checker(x, y, M.check[1], "#fff2ea", 2)); }
      K.rect(1, 32, 42, 1, M.iron[2]); K.rect(1, 40, 42, 1, r[3]);
      // a crock of spoons and the stoneware crocks (back left)
      const crock = (x, y, w, h, band) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) K.set(x + i, y + j, i === 0 ? c[0] : i >= w - 1 ? c[2] : c[1]); K.ell(x + w / 2, y, w / 2, 1.2, (dx, dy) => (dy < 0 ? c[0] : c[3])); if (band) K.rect(x, y + 2, w, 1, M.blue[2]); };
      crock(2, 8, 6, 8, true); for (const [x, c2] of [[3, M.oak[1]], [5, M.oak[2]], [6, M.tin[1]]]) K.rect(x, 2 + (x % 2), 1, 6, c2); K.ell(3.5, 2, 1.4, 1, M.oak[1]); K.rect(6, 2, 2, 1, M.tin[0]);
      crock(9, 10, 5, 6, false); K.rect(9, 9, 5, 1, "#9a7a4a");
      // the bread bowl with a cloth over the rising dough
      K.ell(19, 17, 6, 3, (dx, dy) => (dy > 0 ? M.crock[2] : M.crock[1])); K.ell(19, 14.5, 5, 2.4, (dx, dy) => (dy < -0.2 ? "#fffaf0" : "#efe6d2")); K.rect(14, 15, 11, 1, M.blue[1]); K.d(15, 14, M.blue[2]);
      // the rolling pin (front), a dough round
      K.ell(27, 21, 4, 1.6, "#f6e8c4"); K.rect(21, 21, 10, 2, r[0]); K.rect(21, 22, 10, 1, r[2]); K.rect(19, 21, 2, 1, r[1]); K.rect(31, 21, 2, 1, r[1]);
      // the pie (cooling) or a cloth-covered plate
      if (st === "pie") { K.ell(36, 17, 5.5, 2.6, (dx, dy) => (Math.hypot(dx, dy) < 0.68 ? ((R(dx * 11) + R(dy * 6)) % 3 === 0 ? "#e0506a" : "#eab460") : "#c08440")); K.rect(31, 19, 11, 1, "#cfd4e2"); for (const x of [34, 37]) K.d(x, 13, "#ffffff"); }
      else { K.ell(36, 17, 5, 2, K.sh(M.china)); K.rect(33, 16, 6, 1, M.apple[1]); K.rect(34, 15, 3, 1, M.apple[0]); }
      K.rect(37, 6, 4, 6, c[1]); K.rect(37, 6, 1, 6, c[0]); K.rect(37, 5, 4, 1, "#f2e8d4"); K.d(39, 4, "#c84a4a");   // the salt crock
    } };

  // the dry sink with the hand pump: a pine cabinet with a zinc-lined well, an enamel basin, the red-iron pitcher pump with
  // its long handle (a drip at the spout), a bar of soap, a dish rag; a towel on a peg at the side
  S.drySink = { w: 34, h: 50, ax: 17, ay: 49, solid: [-16, -14, 16, 0], states: ["default", "pumping"], label: "A drink of water", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.pine, pump = ["#e06a5a", "#b8443a", "#8a2e2a", "#5a1c1c"], z = M.tin, up = st === "pumping";
      K.top(1, 20, 32, 13, r); K.rect(3, 22, 28, 9, z[2]); K.rect(3, 22, 28, 1, z[3]); K.rect(4, 23, 26, 7, z[1]);
      for (let x = 1; x < 33; x++) { K.set(x, 20, r[0]); K.set(x, 21, r[1]); }
      K.ell(19, 27, 7, 2.6, K.sh4(["#ffffff", "#f4f6fa", "#c8d0dc", "#7a8498"])); K.ell(19, 26.6, 5.4, 1.6, M.water[1]); K.d(17, 26, M.water[0]); K.rect(12, 27, 2, 1, "#e8e0c8");
      // the cabinet front: two doors with wooden turn-buttons
      K.slab(1, 33, 32, 14, r, { vertical: true, seed: 2 }); K.inset(3, 35, 13, 10, r); K.inset(18, 35, 13, 10, r);
      K.d(16, 39, r[3]); K.d(17, 39, r[3]); K.rect(15, 38, 4, 1, r[1]);
      for (const x of [2, 30]) { K.rect(x, 47, 2, 2, r[2]); K.set(x + 1, 48, r[3]); }
      // the pump: the cylinder on its base, the spout over the basin, the handle up (or pumped down)
      K.rect(7, 11, 5, 12, pump[1]); K.rect(7, 11, 1, 12, pump[0]); K.rect(11, 11, 1, 12, pump[2]); K.rect(6, 21, 7, 2, pump[2]); K.rect(6, 10, 7, 2, pump[1]); K.rect(6, 10, 7, 1, pump[0]);
      K.rect(12, 13, 5, 2, pump[1]); K.rect(12, 13, 5, 1, pump[0]); K.rect(16, 15, 2, 2, pump[2]);
      K.d(17, 18, M.water[2]); if (up) { for (let y = 17; y < 25; y++) K.d(17, y, y % 2 ? M.water[1] : M.water[0]); }
      if (up) K.dline(8, 9, 1, 13, pump[1]); else K.dline(8, 9, 2, 1, pump[1]);
      K.d(9, 9, pump[3]); K.rect(8, 8, 2, 2, pump[2]);
      // the soap dish and a rag; a towel on a peg at the right
      K.rect(26, 24, 4, 2, "#f6e8c8"); K.rect(25, 26, 6, 1, z[2]);
      for (let y = 30; y < 42; y++) for (let x = 27; x < 32; x++) K.set(x, y, y === 30 ? "#ffffff" : y > 38 ? (x % 2 ? "#c84a4a" : "#e06a6a") : x === 27 ? "#ffffff" : x === 31 ? "#d8cfc0" : "#f2e8d4");   // a dish towel over the edge
    } };

  // the hutch: a tall walnut dresser; open plate racks above (the everyday plates on edge, cups on hooks), the GOOD CHINA
  // behind glass doors in the middle (blue-and-white with gold rims, an heirloom), drawers and a cupboard below
  S.hutch = { w: 38, h: 62, ax: 19, ay: 61, solid: [-18, -12, 18, 0], states: ["default"], label: "Look at the china", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.walnut, ch = M.china, bl = M.blue;
      // the cornice
      K.rect(0, 0, 38, 3, r[1]); K.rect(0, 0, 38, 1, r[0]); K.rect(0, 2, 38, 1, r[3]); for (let x = 2; x < 36; x += 3) K.set(x, 1, r[2]);
      // the upper case: plate racks (two shelves), cup hooks
      K.slab(1, 3, 36, 26, r, { vertical: true, seed: 6 }); K.rect(3, 4, 32, 24, "#4a2e26"); K.rect(3, 4, 32, 1, M.dark);
      for (const y of [14, 27]) { K.rect(3, y, 32, 1, r[0]); K.rect(3, y - 3, 32, 1, r[2]); }
      for (let i = 0; i < 6; i++) { const x = 4 + i * 5.2; K.ell(x + 2.5, 8.5, 2.5, 3.5, (dx, dy, d) => (d > 0.55 ? (i % 2 ? M.check[1] : bl[2]) : dx < 0 && dy < 0 ? "#ffffff" : ch[1])); K.d(x + 2.5, 8.5, i % 2 ? M.check[0] : bl[1]); }
      for (let i = 0; i < 5; i++) { const x = 5 + i * 6.4; K.rect(x, 16, 1, 1, M.brass[2]); K.rect(x - 1, 17, 4, 3, i % 2 ? "#fffaf0" : bl[1]); K.set(x + 3, 18, i % 2 ? "#e8e0d0" : bl[2]); K.rect(x - 1, 17, 4, 1, i % 2 ? "#ffffff" : bl[0]); }
      for (let i = 0; i < 4; i++) { const x = 5 + i * 8; K.rect(x, 22, 5, 4, ["#e8b060", "#f2e8d4", "#9ac0f2", "#a8d890"][i]); K.rect(x, 22, 5, 1, "#ffffff"); }   // bowls stacked
      // the counter ledge
      K.box(0, 29, 38, 4, 2, r, { seed: 5 });
      // the good china cupboard (glass doors) and drawers, then the base cupboard
      K.slab(1, 35, 36, 25, r, { vertical: true, seed: 8 });
      for (const dx of [3, 20]) {
        K.rect(dx, 37, 15, 10, r[3]); K.rect(dx + 1, 38, 13, 8, "#3a3048");
        K.ell(dx + 4, 42, 2.8, 2.8, (a, b, d) => (d > 0.5 ? M.gold[1] : d > 0.3 ? bl[1] : "#ffffff"));
        K.rect(dx + 8, 40, 4, 4, "#ffffff"); K.rect(dx + 8, 41, 4, 1, bl[1]); K.d(dx + 12, 41, "#ffffff"); K.d(dx + 12, 42, "#ffffff"); K.rect(dx + 8, 44, 4, 1, M.gold[1]);
        K.rect(dx + 1, 46, 13, 1, r[2]);
        for (let j = 0; j < 3; j++) K.d(dx + 11 - j, 38 + j, "#6a6080");
      }
      K.d(18, 42, M.brass[1]); K.d(19, 42, M.brass[1]);
      for (const dx of [3, 20]) { K.inset(dx, 48, 15, 3, r); K.d(dx + 7, 49, M.brass[1]); }
      for (const dx of [3, 20]) K.inset(dx, 52, 15, 7, r);
      K.d(17, 55, M.iron[1]); K.d(21, 55, M.iron[1]);
      K.rect(0, 60, 38, 2, r[2]); K.rect(0, 60, 38, 1, r[1]);
    } };

  // herbs and garlic hanging from the beam: a strip of the beam, bundles of sage, lavender, thyme, dried peppers, a
  // garlic braid, tied with twine
  S.herbBeam = { w: 50, h: 22, ax: 25, ay: 3, solid: null, states: ["default"], label: null, room: "kitchen", mount: "beam", z: 62,
    paint(P, M, st, K) {
      K.grain(0, 0, 50, 4, M.oak, false, 3);
      const bunch = (x, len, cols, wide = 4) => {
        K.d(x, 4, M.wicker[2]); K.d(x, 5, M.wicker[2]); K.rect(x - 1, 6, 3, 1, M.wicker[1]);
        for (let j = 0; j < len; j++) { const sp = Math.min(wide, 1 + j * 0.7); for (let i = -sp; i <= sp; i++) if (hh(x + i, j) > 0.25 || Math.abs(i) < 1) K.set(x + i, 7 + j, cols[(R(i + j) & 7) % cols.length]); }
      };
      bunch(5, 10, [M.sage[0], M.sage[1], M.sage[2]]);
      bunch(14, 11, ["#b49aff", "#9a7ad0", M.sage[2], "#c8b0ff"], 2.5);
      // the garlic braid
      for (let j = 0; j < 14; j++) { K.set(23 + (j % 2), 5 + j, M.wicker[1]); if (j > 2 && j % 3 === 0) { K.ell(23.5 + (j % 2 ? 1.5 : -1.5), 6 + j, 2.2, 2, K.sh(["#ffffff", "#f2ead8", "#d0c4a8"])); K.d(23.5 + (j % 2 ? 1.5 : -1.5), 4 + j, "#c8a0b0"); } }
      // a string of red peppers
      for (let j = 0; j < 13; j++) { K.d(32, 5 + j, M.wicker[2]); if (j > 1 && j % 2 === 0) { K.d(31, 5 + j, M.apple[1]); K.d(30, 6 + j, M.apple[2]); K.d(33, 5 + j, M.apple[1]); K.d(34, 6 + j, M.apple[2]); } }
      bunch(41, 9, [M.leaf[2], M.leaf[1], M.leaf[3]], 3);
      bunch(47, 7, [M.mustard[0], M.mustard[1], M.leaf[2]], 2);
    } };

  // the kitchen table: scrubbed pine with turned legs, a red-checked cloth, a stoneware jug of wildflowers in the middle
  S.kitchenTable = { w: 44, h: 46, ax: 22, ay: 45, solid: [-20, -24, 20, 0], states: ["default", "set"], label: "Sit", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.pine, ck = M.check;
      // the cloth over the top (from above) and hanging over the front edge
      for (let y = 12; y < 36; y++) for (let x = 2; x < 42; x++) K.set(x, y, y === 12 ? ck[2] : x === 41 ? ck[2] : K.checker(x, y, ck[1], "#fff2ea", 3));
      for (let y = 36; y < 40; y++) for (let x = 2; x < 42; x++) K.set(x, y, y === 39 ? ck[3] : K.checker(x, y, ck[2], "#e8d8d0", 3));
      for (let x = 3; x < 42; x += 3) K.set(x, 40, ck[2]);
      // the legs below the cloth
      for (const x of [4, 38]) { K.leg(x, 40, 44, r); K.set(x, 42, r[0]); }
      // the jug of wildflowers
      const jx = 22, jy = 22;
      for (let y = jy; y < jy + 8; y++) { const bw = y < jy + 2 ? 2 : 3; for (let x = -bw; x <= bw; x++) K.set(jx + x, y, x < 0 ? M.crock[0] : x > 1 ? M.crock[2] : M.crock[1]); }
      K.rect(jx - 3, jy + 3, 7, 1, M.blue[2]); K.dline(jx + 3, jy + 2, jx + 5, jy + 4, M.crock[2]); K.d(jx + 4, jy + 5, M.crock[2]);
      const fl = [[-4, -7, "#ff7a9a"], [-1, -10, "#ffd24a"], [2, -8, "#ffffff"], [4, -11, "#b49aff"], [-3, -12, "#ff9a4a"], [1, -13, "#7ac8ff"], [6, -6, "#ffd24a"], [-6, -4, "#ffffff"]];
      for (const [dx, dy, c] of fl) { K.dline(jx, jy, jx + dx, jy + dy + 1, M.leaf[2]); K.d(jx + dx, jy + dy, c); K.d(jx + dx - 1, jy + dy, c); K.d(jx + dx + 1, jy + dy, c); K.d(jx + dx, jy + dy - 1, c); K.d(jx + dx, jy + dy + 1, c); K.d(jx + dx, jy + dy, "#fff6a0"); }
      for (const [x, y] of [[17, 18], [27, 19], [20, 14]]) K.d(x, y, M.leaf[1]);
      if (st === "set") {   // four places laid: plates, cups, the bread board
        for (const [x, y] of [[8, 16], [36, 16], [8, 30], [36, 30]]) { K.ell(x, y, 3.6, 2, (dx, dy, d) => (d > 0.6 ? M.blue[1] : "#ffffff")); K.rect(x + 4, y - 2, 2, 2, "#ffffff"); }
        K.rect(13, 31, 9, 4, M.oak[1]); K.ell(17.5, 32, 3.5, 1.6, "#d8a060");
      }
    } };
  // the family's long kitchen table (the walkable kitchen, shared/village-house.js): the same scrubbed pine and red-checked
  // cloth, long enough for three ladder-back chairs along its far side (everyone faces the room at meals); "set": three
  // places laid and the bread board; "cup" / "plate": Mom's put a glass (or a plate of something) at Pip's place, the middle
  S.longTable = { w: 70, h: 46, ax: 35, ay: 45, solid: [-32, -24, 32, 0], states: ["default", "set", "cup", "plate"], label: null, room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.pine, ck = M.check, W2 = 68;
      for (let y = 12; y < 36; y++) for (let x = 2; x < W2; x++) K.set(x, y, y === 12 ? ck[2] : x === W2 - 1 ? ck[2] : K.checker(x, y, ck[1], "#fff2ea", 3));
      for (let y = 36; y < 40; y++) for (let x = 2; x < W2; x++) K.set(x, y, y === 39 ? ck[3] : K.checker(x, y, ck[2], "#e8d8d0", 3));
      for (let x = 3; x < W2; x += 3) K.set(x, 40, ck[2]);
      for (const x of [4, 64]) { K.leg(x, 40, 44, r); K.set(x, 42, r[0]); }
      // the jug of wildflowers, off to one end (the middle is Pip's place)
      const jx = 55, jy = 24;
      for (let y = jy; y < jy + 8; y++) { const bw = y < jy + 2 ? 2 : 3; for (let x = -bw; x <= bw; x++) K.set(jx + x, y, x < 0 ? M.crock[0] : x > 1 ? M.crock[2] : M.crock[1]); }
      K.rect(jx - 3, jy + 3, 7, 1, M.blue[2]); K.dline(jx + 3, jy + 2, jx + 5, jy + 4, M.crock[2]); K.d(jx + 4, jy + 5, M.crock[2]);
      const fl = [[-4, -7, "#ff7a9a"], [-1, -10, "#ffd24a"], [2, -8, "#ffffff"], [4, -11, "#b49aff"], [-3, -12, "#ff9a4a"], [1, -13, "#7ac8ff"], [6, -6, "#ffd24a"], [-6, -4, "#ffffff"]];
      for (const [dx, dy, c] of fl) { K.dline(jx, jy, jx + dx, jy + dy + 1, M.leaf[2]); K.d(jx + dx, jy + dy, c); K.d(jx + dx - 1, jy + dy, c); K.d(jx + dx + 1, jy + dy, c); K.d(jx + dx, jy + dy - 1, c); K.d(jx + dx, jy + dy + 1, c); K.d(jx + dx, jy + dy, "#fff6a0"); }
      // a candlestick at the other end
      K.rect(13, 22, 3, 1, M.brass[2]); K.rect(14, 16, 1, 6, M.wax[1]); K.d(14, 15, M.flame[1]);
      const plate = (x, y) => { K.ell(x, y, 4, 2, (dx, dy, d) => (d > 0.6 ? M.blue[1] : "#ffffff")); };
      if (st === "set") { for (const x of [15, 35, 55]) { plate(x, 17); K.rect(x + 5, 15, 2, 2, "#ffffff"); } K.rect(26, 29, 9, 4, M.oak[1]); K.ell(30.5, 30, 3.5, 1.6, "#d8a060"); }
      if (st === "cup") { K.rect(34, 15, 3, 5, "#f4f8ff"); K.rect(34, 15, 3, 1, "#c8d8ec"); K.d(36, 17, "#c8d8ec"); }
      if (st === "plate") { plate(35, 18); K.rect(33, 16, 4, 2, "#e8b870"); K.d(34, 16, "#c9853e"); K.d(36, 17, "#ff7a7a"); }
    } };

  // a kitchen chair (ladder-back, a rush seat): "front" (seen from the front: its back behind the seat), "back" (its back
  // toward us, at the near side of the table), "left" / "right" (side on)
  S.chair = { w: 16, h: 30, ax: 8, ay: 29, solid: [-6, -10, 6, 0], states: ["front", "back", "left", "right"], label: "Sit", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.pine, rush = M.wicker;
      const seat = (x, y, w, d) => { for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) K.set(x + i, y + j, (i + j) % 3 === 0 ? rush[2] : (i - j + 30) % 3 === 0 ? rush[0] : rush[1]); for (let i = 0; i < w; i++) K.set(x + i, y + d, r[2]); };
      if (st === "front" || st === "back") {
        const back = () => { K.leg(2, 2, 22, r); K.leg(12, 2, 22, r); for (const y of [4, 9, 14]) { K.grain(3, y, 10, 2, r, false, y); } K.d(2, 1, r[0]); K.d(13, 1, r[2]); };
        if (st === "front") back();
        if (st === "front") { seat(2, 17, 12, 6); K.rect(2, 23, 12, 1, r[1]); } else seat(3, 11, 10, 6);
        for (const x of [2, 12]) K.leg(x, 24, 28, r);
        K.rect(3, 26, 9, 1, r[2]);
        if (st === "back") { K.leg(2, 4, 28, r); K.leg(12, 4, 28, r); for (const y of [6, 11, 16, 21]) K.grain(3, y, 10, 2, r, false, y + 1); K.d(2, 3, r[0]); K.d(13, 3, r[2]); }
      } else {
        const L = st === "left";
        const X = (x) => (L ? x : 15 - x);
        for (let y = 2; y < 29; y++) { K.set(X(2), y, r[1]); K.set(X(3), y, r[2]); }                 // the back post (rising)
        for (const y of [5, 10, 15]) { K.set(X(1), y, r[0]); K.set(X(4), y, r[2]); }
        for (let i = 0; i < 11; i++) for (let j = 0; j < 3; j++) K.set(X(3 + i), 19 + j, j === 0 ? rush[0] : j === 2 ? r[2] : rush[1]);
        K.leg(L ? 12 : 2, 22, 28, r); K.rect(L ? 4 : 4, 25, 8, 1, r[2]);
        K.d(X(2), 1, r[0]);
      }
    } };

  // the pantry shelves: deep plank shelves; jars of preserves (jam, pickles, peaches) with gingham caps, a cheese wheel,
  // eggs in a wire basket, crocks, a string of onions
  S.pantryShelves = { w: 40, h: 56, ax: 20, ay: 55, solid: [-19, -12, 19, 0], states: ["default", "sparse"], label: "Take a snack", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.plank, sparse = st === "sparse";
      for (const x of [1, 37]) K.slab(x, 0, 2, 55, r, { vertical: true });
      K.rect(3, 0, 34, 55, "#4a3428"); for (let x = 3; x < 37; x += 6) K.rect(x, 0, 1, 55, "#3e2c22");
      const shelves = [15, 30, 45];
      for (const y of shelves) { K.box(1, y - 3, 38, 3, 2, r, { seed: y }); }
      const jar = (x, yb, c, cap) => {
        for (let j = 0; j < 6; j++) for (let i = 0; i < 4; i++) K.set(x + i, yb - 6 + j, i === 0 ? M.glass[0] : j < 1 ? M.glass[1] : i === 3 ? c[2] : c[1]);
        K.d(x + 1, yb - 4, "#ffffff"); K.rect(x, yb - 8, 4, 2, cap); K.d(x, yb - 8, "#ffffff"); K.d(x + 2, yb - 7, "#ffffff");
      };
      const JAM = [[M.check[0], "#d84a6a", "#a02a4a"], ["#f2b860", "#e89a3a", "#b86a2a"], ["#c8e088", "#9ac05a", "#6a9040"], ["#b46ab0", "#8a3a90", "#5a2a6a"], ["#ff8a6a", "#e0503a", "#a83028"]];
      const capC = [M.check[1], "#7a9ac8", "#78b064", M.check[1], "#e8b060"];
      // top shelf: jars in a row (sparse: a gap or two)
      for (let i = 0; i < 7; i++) if (!sparse || i % 3 !== 1) jar(4 + i * 5, 12, JAM[i % 5], capC[(i + 1) % 5]);
      // second shelf: the cheese wheel (a wedge cut out), crocks
      K.ell(10, 24, 6, 3, (dx, dy) => (dy < -0.2 ? "#ffe8a0" : "#f2c860")); for (let x = 4; x < 17; x++) { K.set(x, 25, "#e0b050"); K.set(x, 26, "#d4a040"); K.set(x, 27, "#b88a30"); }
      if (!sparse) { K.rect(10, 22, 6, 2, "#fff0b0"); } else { K.rect(10, 21, 6, 3, "#4a3428"); }
      for (const [x, h] of [[20, 9], [27, 7]]) { for (let j = 0; j < h; j++) for (let i = 0; i < 6; i++) K.set(x + i, 27 - h + j, i === 0 ? M.crock[0] : i === 5 ? M.crock[2] : M.crock[1]); K.rect(x, 27 - h, 6, 1, "#9a7a4a"); K.rect(x, 27 - h + 2, 6, 1, M.blue[2]); }
      K.ell(35, 25, 2.5, 2, K.sh(["#fff6c0", "#f2d27a", "#c8a050"])); K.ell(35, 22.5, 1.5, 1, M.crock[1]);   // a honey pot
      // third shelf: eggs in a wire basket, bread under a cloth, a pickle jar
      K.ell(10, 39, 6, 3, (dx, dy) => (dy < 0 ? "#3e2c22" : M.iron[1]));
      for (const [x, y] of [[6, 37], [9, 36], [12, 37], [8, 39], [11, 39], [14, 38]]) if (!sparse || x < 10) K.ell(x, y, 1.6, 2, (dx, dy) => (dx < 0 && dy < 0 ? "#ffffff" : (x % 2 ? "#f6e8d0" : "#e8c8a0")));
      for (let x = 4; x < 17; x += 2) K.set(x, 41, M.iron[0]); K.dline(4, 35, 10, 32, M.iron[1]); K.dline(10, 32, 16, 35, M.iron[1]);
      K.ell(25, 39, 6, 3, (dx, dy) => (dy < -0.2 ? "#e8b06a" : "#c88a4a")); K.rect(19, 38, 12, 3, M.linen[1]); K.rect(19, 38, 12, 1, M.linen[0]); for (let x = 20; x < 31; x += 3) K.set(x, 40, M.check[1]);
      jar(33, 42, JAM[2], capC[0]);
      // the floor shelf: a string of onions, two jugs
      for (let i = 0; i < 4; i++) K.ell(6 + i * 4, 51, 2, 2, (dx, dy) => (dx < 0 && dy < 0 ? "#f2c890" : dy > 0.4 ? "#a86a3a" : "#d89a5a"));
      for (const x of [24, 31]) { K.ell(x + 2.5, 51, 3, 3.5, K.sh4(M.crock)); K.rect(x + 2, 46, 2, 2, M.crock[2]); K.d(x + 2, 46, M.oak[2]); }
    } };
  S.flourSacks = { w: 30, h: 24, ax: 15, ay: 23, solid: [-14, -8, 14, 0], states: ["default"], label: null, room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const sack = (x, y, w, h, c, label) => {
        for (let j = 0; j < h; j++) { const sp = w / 2 - (j < 3 ? (3 - j) * 1.2 : 0) + (j > h - 3 ? 0.5 : 0); for (let i = -sp; i <= sp; i++) { const k = i / sp; K.set(x + w / 2 + i, y + j, k < -0.55 ? c[0] : k > 0.6 ? c[2] : (j + R(i)) % 7 === 0 ? c[2] : c[1]); } }
        K.rect(x + w / 2 - 1, y - 2, 3, 2, c[1]); K.d(x + w / 2, y - 3, c[0]); K.rect(x + w / 2 - 2, y, 5, 1, M.wicker[2]);
        K.rect(x + 2, y + 6, w - 4, 4, label[0]); K.rect(x + 3, y + 7, w - 6, 1, label[1]); K.rect(x + 4, y + 9, w - 8, 1, label[1]);
      };
      sack(1, 6, 15, 17, M.flour, ["#f2e2c0", "#c84a4a"]);
      sack(15, 9, 13, 14, ["#fffaf6", "#f2eef0", "#d4ccd4", "#a89aa8"], ["#e8eef8", "#4a6aa8"]);
      for (const [x, y] of [[4, 23], [6, 23], [9, 22]]) K.set(x, y, "#fffaf0");
    } };
  S.appleBarrel = { w: 22, h: 28, ax: 11, ay: 27, solid: [-9, -9, 9, 0], states: ["full", "low"], label: "Take an apple", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak, low = st === "low";
      for (let y = 6; y < 27; y++) { const bul = 9 + sin((y - 6) / 21 * PI) * 1.5; for (let x = -bul; x <= bul; x++) { const k = x / bul, stave = Math.floor((x + 12) / 3); K.set(11 + x, y, (11 + R(x)) % 3 === 0 ? r[2] : k < -0.55 ? r[0] : k > 0.55 ? r[2] : stave % 2 ? r[1] : r[0]); } }
      for (const y of [8, 14, 20, 25]) for (let x = -10; x <= 10; x++) if (Math.abs(x) < 9 + sin((y - 6) / 21 * PI) * 1.5) { K.set(11 + x, y, x < -5 ? M.iron[0] : M.iron[1]); }
      K.ell(11, 6, 9, 3, (dx, dy, d) => (d > 0.65 ? (dy < 0 ? r[1] : r[0]) : low ? "#3a2418" : "#6a3a2a"));
      const apples = low ? [[8, 6], [13, 6]] : [[6, 4], [10, 3], [14, 4], [8, 6], [12, 6], [16, 6], [5, 7], [11, 1]];
      for (const [x, y] of apples) { K.ell(x + 0.5, y + 0.5, 2, 1.8, K.sh(M.apple)); K.d(x, y - 1, M.walnut[2]); K.d(x - 1, y - 1, M.leaf[1]); }
    } };
  S.milkPail = { w: 14, h: 16, ax: 7, ay: 15, solid: [-5, -5, 5, 0], states: ["full", "empty"], label: null, room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const t = M.tin;
      for (let y = 4; y < 15; y++) { const w = 5 - (y - 4) * 0.12; for (let x = -w; x <= w; x++) { const k = x / w; K.set(7 + x, y, k < -0.5 ? t[0] : k > 0.55 ? t[2] : t[1]); } }
      K.ell(7, 4, 5.2, 1.6, (dx, dy, d) => (d > 0.5 ? t[0] : st === "full" ? "#fffcf4" : t[3]));
      for (const y of [6, 13]) for (let x = 2; x < 12; x++) K.set(x, y, t[2]);
      for (let i = 0; i <= 10; i++) { const a = PI * (i / 10); K.d(7 - cos(a) * 5.5, 4 - sin(a) * 4, M.iron[1]); }
      K.rect(6, -0, 3, 1, M.oak[1]);
    } };
  // the pie safe: a cupboard with punched-tin panels (a star-and-heart pattern), painted an old sea green; "open": its doors
  // swung open on two pies cooling on the shelves
  S.pieSafe = { w: 26, h: 46, ax: 13, ay: 45, solid: [-12, -10, 12, 0], states: ["closed", "open"], label: "Pie safe", room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const r = M.painted, t = M.tin;
      K.top(1, 0, 24, 4, r, { grain: false });
      K.slab(1, 4, 24, 38, r, { vertical: true, seed: 4 });
      const panel = (x, y, w, h) => { K.rect(x, y, w, h, t[1]); K.rect(x, y, w, 1, t[2]); K.rect(x, y, 1, h, t[2]); K.rect(x + w - 1, y, 1, h, t[0]);
        for (let j = 2; j < h - 1; j += 2) for (let i = 2; i < w - 1; i += 2) { const dx = i - w / 2, dy = j - h / 2; const star = Math.abs(dx) + Math.abs(dy) < 4 || (Math.abs(dx) < 1 || Math.abs(dy) < 1) && Math.abs(dx) + Math.abs(dy) < 6; if (star || (i + j) % 6 === 0) K.d(x + i, y + j, t[3]); } };
      if (st !== "open") {
        for (const dx of [3, 14]) { panel(dx, 6, 9, 14); panel(dx, 22, 9, 14); }
        K.rect(12, 6, 2, 30, r[2]); K.d(12, 21, M.oak[1]); K.d(13, 21, M.oak[2]);
      } else {
        K.rect(3, 6, 20, 30, "#3e3028"); for (const y of [15, 25]) { K.rect(3, y, 20, 1, r[0]); K.rect(3, y + 1, 20, 1, r[2]); }
        for (const y of [13, 23]) { K.ell(13, y, 7, 2.2, (dx, dy) => (Math.hypot(dx, dy) < 0.7 ? ((R(dx * 11) + R(dy * 6)) % 3 === 0 ? (y < 20 ? "#e0506a" : "#6a3a90") : "#eab460") : "#c08440")); K.rect(6, y + 2, 14, 1, "#cfd4e2"); }
        K.rect(4, 31, 6, 4, M.crock[1]); K.rect(15, 32, 7, 3, M.linen[1]);
        for (const x of [0, 23]) { K.rect(x, 6, 3, 30, r[1]); K.rect(x + (x ? 2 : 0), 6, 1, 30, r[x ? 2 : 0]); }
      }
      K.rect(1, 40, 24, 2, r[2]);
      for (const x of [2, 22]) { K.rect(x, 42, 2, 3, r[1]); K.set(x + 1, 44, r[3]); }
    } };
  // a painted plate on the kitchen wall (blue tulips on cream, a hanging wire)
  S.paintedPlate = { w: 14, h: 14, ax: 7, ay: 13, solid: null, states: ["default"], label: "Look", room: "kitchen", mount: "wall", z: 44,
    paint(P, M, st, K) {
      K.ell(7, 7, 6.4, 6.4, (dx, dy, d) => (d > 0.8 ? (dx < 0 && dy < 0 ? "#ffffff" : M.china[2]) : d > 0.62 ? M.blue[1] : dx < -0.4 && dy < -0.4 ? "#ffffff" : "#fbf4e2"));
      for (const [x, y, c] of [[7, 5, M.apple[1]], [6, 5, M.apple[1]], [8, 5, M.apple[1]], [7, 4, M.apple[0]], [5, 7, M.blue[2]], [9, 7, M.blue[2]], [4, 6, M.blue[1]], [10, 6, M.blue[1]]]) K.d(x, y, c);
      K.dline(7, 6, 7, 10, M.leaf[2]); K.d(6, 9, M.leaf[1]); K.d(8, 8, M.leaf[1]);
    } };

  // the kitchen lamp: a tin wall-bracket lamp (an iron arm, a ring holding the glass font, a round tin reflector behind
  // the chimney to throw the light on her counter)
  S.kitchenLamp = { w: 20, h: 32, ax: 10, ay: 31, solid: null, states: ["lit", "out"], label: "Light the lamp", room: "kitchen", mount: "wall", z: 36,
    paint(P, M, st, K) {
      const lit = st === "lit", t = M.tin, r = M.iron;
      // the reflector: a crimped oval of old tin behind the chimney (fluted rays; lit, it catches the flame in warm streaks)
      K.ell(10, 11, 6.5, 10, (dx, dy, d) => {
        if (d > 0.84) return (Math.round(Math.atan2(dy, dx) * 6) % 2) ? t[1] : t[3];       // the crimped rim
        const ray = Math.round(Math.atan2(dy, dx) * 5) % 2 === 0;
        if (lit && d < 0.6 && ray) return d < 0.35 ? "#e8c070" : "#b89a6a";
        return dx < -0.4 && dy < 0 ? (ray ? t[2] : t[1]) : ray ? t[3] : t[2];
      });
      // the bracket: a plate on the wall, the arm, the ring
      K.rect(8, 26, 4, 5, r[1]); K.set(8, 26, r[0]); K.d(9, 28, r[3]); K.dline(10, 26, 10, 22, r[1]); K.rect(5, 22, 11, 1, r[1]);
      // the font in the ring, the burner, the chimney
      K.ell(10, 19.5, 4, 2.8, (dx, dy) => (dy > 0.1 ? (dx < -0.3 ? "#f2c46a" : "#d89a3a") : dx < -0.3 ? "#ffffff" : "#cfe6f2"));
      K.rect(8, 15, 5, 2, M.brass[1]); K.set(8, 15, M.brass[0]);
      chimney(K, M, 10, 4, 14, lit);
      if (lit) K.flame(10, 13, true); else { K.d(10, 13, M.soot); K.d(10, 12, "#5a5660"); }
    } };

  // ======================================================================================= WASHROOM
  // the clawfoot tub: white enamel, a rolled rim, four brass lion's claw feet, no taps (it's filled by bucket from the
  // stove's kettles: §14), a scrub brush and a cake of soap on the rim;
  // "filled": warm water with a bit of steam and a few soap bubbles
  S.tub = { w: 48, h: 34, ax: 24, ay: 33, solid: [-23, -18, 23, 0], states: ["empty", "filled"], label: "Wash up", room: "washroom", mount: "floor",
    paint(P, M, st, K) {
      const E = ["#ffffff", "#f2f4f8", "#cdd4e0", "#8a94a8"], full = st === "filled";
      // the inside (from above): an oval bowl, the rim
      K.ell(24, 12, 22, 9, (dx, dy, d) => (d > 0.78 ? (dy < 0 ? E[1] : E[0]) : full ? (dx < -0.3 && dy < 0 ? M.water[0] : dy > 0.3 ? M.water[2] : M.water[1]) : dy < -0.2 ? E[3] : E[2]));
      if (full) { for (const [x, y] of [[14, 10], [16, 12], [31, 9], [33, 11], [29, 14]]) { K.d(x, y, "#ffffff"); K.d(x + 1, y, "#ffffff"); } for (const [x, y] of [[20, 6], [21, 4], [26, 3], [27, 1], [31, 5]]) K.d(x, y, "#ffffff"); }
      // the body: a rounded slipper side (higher at the back end)
      for (let y = 12; y < 28; y++) for (let x = 2; x < 46; x++) {
        const dx = (x - 24) / 22, top = 12 + R(9 * Math.sqrt(Math.max(0, 1 - dx * dx))); if (y < top) continue;
        const bottom = 27 - R(3 * dx * dx); if (y > bottom) continue;
        const k = dx; K.set(x, y, y === top ? E[0] : k < -0.7 ? E[1] : k > 0.65 ? E[3] : y > bottom - 2 ? E[2] : E[1]);
      }
      // a scrub brush and a cake of soap on the rim at the left end
      K.rect(4, 7, 5, 2, M.oak[1]); K.rect(4, 7, 5, 1, M.oak[0]); for (let x = 4; x < 9; x++) K.d(x, 9, M.wicker[2]);
      K.rect(40, 6, 3, 2, "#f6dca8"); K.d(40, 6, "#fff0c8");
      // the claw feet
      for (const x of [7, 38]) { K.rect(x, 27, 4, 3, M.brass[1]); K.rect(x - 1, 30, 6, 2, M.brass[2]); for (let i = 0; i < 3; i++) K.d(x - 1 + i * 2, 31, M.brass[3]); K.set(x, 27, M.brass[0]); }
    } };
  // the washstand: a marble-topped stand with a towel bar; the pitcher in its basin (rose-patterned ironstone)
  S.washstand = { w: 24, h: 40, ax: 12, ay: 39, solid: [-10, -10, 10, 0], states: ["default"], label: "Wash up", room: "washroom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak, mar = ["#ffffff", "#ecebf0", "#c8c6d0", "#8a8896"];
      K.box(2, 16, 20, 9, 2, mar, { grain: false }); for (const [x, y] of [[5, 18], [6, 19], [15, 21], [16, 21]]) K.set(x, y, mar[2]);
      K.slab(3, 27, 18, 6, r); K.d(12, 30, M.brass[1]);
      for (const x of [3, 19]) K.leg(x, 33, 38, r);
      K.rect(3, 35, 18, 1, r[2]);
      for (let x = 0; x < 24; x++) K.set(x, 11, r[1]); K.rect(0, 11, 1, 6, r[1]); K.rect(23, 11, 1, 6, r[2]);   // the towel bar
      for (let y = 12; y < 22; y++) for (let x = 18; x < 23; x++) K.set(x, y, x % 2 ? "#fffaf0" : "#e8e0d0");
      // the basin and the pitcher in it
      K.ell(10, 20, 7, 2.6, (dx, dy, d) => (d > 0.55 ? (dy < 0 ? "#ffffff" : "#d8d0c8") : "#c8d8e4"));
      for (let y = 4; y < 19; y++) { const bul = y < 7 ? 2 : 3 + sin((y - 7) / 12 * PI) * 1.5; for (let x = -bul; x <= bul; x++) K.set(10 + x, y, x < -bul * 0.5 ? "#ffffff" : x > bul * 0.5 ? "#d4ccc4" : "#f4f0ea"); }
      K.d(6, 4, "#ffffff"); K.d(7, 4, "#f4f0ea"); K.rect(8, 3, 5, 1, "#ffffff");
      for (let j = 0; j < 7; j++) K.set(14 + (j > 1 && j < 5 ? 2 : 1), 6 + j, "#d4ccc4");
      for (const [x, y] of [[9, 11], [11, 12], [10, 14], [8, 13]]) K.d(x, y, (x + y) % 2 ? "#e2707a" : M.leaf[1]);
    } };
  S.mirror = { w: 14, h: 20, ax: 7, ay: 19, solid: null, states: ["default"], label: "Look", room: "washroom", mount: "wall", z: 38,
    paint(P, M, st, K) {
      K.ell(7, 9.5, 6.5, 9.4, (dx, dy, d) => (d > 0.74 ? (dx < 0 && dy < 0 ? M.walnut[0] : M.walnut[2]) : d > 0.62 ? M.walnut[3] : dx < -0.2 && dy < -0.3 ? "#e8f2fa" : "#b8ccdc"));
      for (let j = 0; j < 7; j++) K.d(4 + (j >> 1), 5 + j, "#ffffff");
      K.d(7, 0, M.brass[1]);
    } };
  S.towelRail = { w: 22, h: 30, ax: 11, ay: 29, solid: [-10, -5, 10, 0], states: ["default"], label: null, room: "washroom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak;
      for (const x of [1, 19]) { K.leg(x, 2, 26, r); K.rect(x - 1, 27, 4, 2, r[2]); K.set(x - 1, 27, r[1]); }
      for (const y of [4, 14]) K.grain(1, y, 20, 2, r, false, y);
      for (let y = 5; y < 24; y++) for (let x = 4; x < 12; x++) K.set(x, y, y > 20 ? (x % 2 ? "#9ac0f2" : "#ffffff") : x === 4 ? "#ffffff" : x === 11 ? "#c8d4e4" : "#eef4fc");
      for (let x = 4; x < 12; x++) K.set(x, 21, "#6a90c8");
      for (let y = 15; y < 22; y++) for (let x = 12; x < 18; x++) K.set(x, y, y > 19 ? "#c84a4a" : x === 12 ? "#fffaf0" : "#f2e8d4");
    } };
  S.soapDish = { w: 9, h: 6, ax: 4, ay: 5, solid: null, states: ["default"], label: null, room: "washroom", mount: "table",
    paint(P, M, st, K) { K.ell(4.5, 3.5, 4, 1.8, K.sh(M.china)); K.rect(2, 1, 5, 2, "#f6dca8"); K.rect(2, 1, 5, 1, "#fff0c8"); K.d(3, 0, "#ffffff"); K.d(5, -0, "#ffffff"); } };
  S.cupboard = { w: 20, h: 32, ax: 10, ay: 31, solid: [-9, -9, 9, 0], states: ["default"], label: null, room: "washroom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak;
      K.box(1, 1, 18, 8, 20, r, { seed: 3 }); K.inset(3, 11, 14, 16, r); K.d(15, 18, M.brass[1]);
      K.rect(1, 29, 18, 1, r[3]); for (const x of [2, 16]) { K.rect(x, 30, 2, 2, r[2]); }
      K.rect(4, 3, 6, 3, "#fffaf0"); K.rect(4, 3, 6, 1, "#ffffff"); K.rect(11, 2, 3, 4, "#c8e0f0"); K.d(12, 1, "#e2707a");   // folded cloths, a bottle
    } };

  // the pull-chain flush toilet (period): a high oak cistern on iron brackets, the brass down-pipe, the chain with its
  // turned wooden pull, a white china bowl with an oak seat; "flushing": the chain pulled down, water swirling in the bowl
  S.toilet = { w: 24, h: 68, ax: 12, ay: 67, solid: [-8, -12, 8, 0], states: ["idle", "flushing"], label: "Pull the chain", room: "washroom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak, b = M.brass, E = ["#ffffff", "#f2f4f8", "#cdd4e0", "#8a94a8"], fl = st === "flushing";
      // the cistern (a box high on the wall), its brackets and lid
      K.rect(2, 0, 20, 2, r[0]); K.rect(2, 1, 20, 1, r[2]);
      K.slab(3, 2, 18, 9, r, { seed: 5 }); K.inset(5, 4, 14, 5, r);
      for (const x of [4, 18]) { K.rect(x, 11, 2, 1, M.iron[1]); K.dline(x + 1, 11, x + 1, 14, M.iron[1]); }
      // the lever and chain (pulled: longer, the handle lower), the pull handle
      const cl = fl ? 24 : 19, cx = 20;
      K.dline(17, 9, 22, 8 + (fl ? 2 : 0), M.iron[1]);
      for (let j = 0; j < cl; j++) K.d(cx + (j % 2 ? 1 : 0) * 0, 10 + j, j % 2 ? b[2] : b[1]);
      const hy = 10 + cl; K.ell(cx + 0.5, hy + 2, 1.5, 2.6, K.sh(r)); K.d(cx, hy, r[0]);
      // the brass down-pipe
      for (let y = 11; y < 50; y++) { K.set(9, y, b[0]); K.set(10, y, b[1]); K.set(11, y, b[2]); }
      K.rect(8, 12, 5, 2, b[1]); K.rect(8, 12, 5, 1, b[0]);
      // the bowl (seen a little from above) and the oak seat
      K.ell(12, 52, 8, 4, (dx, dy, d) => (d > 0.6 ? r[dy < 0 ? 1 : 0] : fl ? (dx * dy > 0 ? M.water[0] : M.water[1]) : dy < 0 ? E[3] : M.water[1]));
      if (fl) for (let i = 0; i < 7; i++) { const a = i * 0.9; K.d(12 + cos(a) * (1 + i * 0.5), 52 + sin(a) * (0.6 + i * 0.25), "#ffffff"); }
      K.ell(12, 52, 8.6, 4.6, (dx, dy, d) => (d > 0.75 ? (dx < -0.2 && dy < 0 ? r[0] : r[2]) : -1));
      for (let y = 56; y < 66; y++) { const wv = 6 - (y - 56) * 0.35; for (let x = -wv; x <= wv; x++) K.set(12 + x, y, x < -wv * 0.5 ? E[0] : x > wv * 0.55 ? E[2] : E[1]); }
      K.rect(7, 66, 11, 1, E[3]);
      K.rect(4, 55, 16, 1, r[2]); K.d(4, 54, r[1]); K.d(19, 54, r[2]);
    } };
  // ---- Mom's small kitchen things (she holds them or uses them on the counter and the stove)
  S.mixingBowl = { w: 16, h: 10, ax: 8, ay: 9, solid: null, states: ["empty", "batter"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) {
      const c = ["#fff2c0", "#f2d27a", "#c8a050", "#8a6a2a"];
      K.ell(8, 3.5, 7, 2.4, (dx, dy, d) => (d > 0.6 ? c[dy < 0 ? 2 : 0] : st === "batter" ? (dx < -0.2 && dy < 0 ? "#fff6d8" : "#f2dca0") : c[3]));
      if (st === "batter") { K.d(6, 3, "#e8c880"); K.d(9, 4, "#e8c880"); K.dline(10, 2, 13, -1, M.oak[1]); }
      for (let y = 4; y < 9; y++) { const w = 7 - (y - 4) * 0.9; for (let x = -w; x <= w; x++) K.set(8 + x, y, x < -w * 0.5 ? c[0] : x > w * 0.5 ? c[2] : c[1]); }
      for (let x = 2; x < 15; x++) K.set(x, 5, M.blue[2]); K.rect(5, 9, 6, 1, c[3]);
    } };
  S.whisk = { w: 6, h: 14, ax: 3, ay: 13, solid: null, states: ["default"], label: null, room: "kitchen", mount: "icon",
    paint(P, M, st, K) { K.rect(2, 8, 2, 6, M.oak[1]); K.set(3, 13, M.oak[2]); for (const dx of [-2, 0, 2]) K.dline(3, 8, 3 + dx, 1, M.tin[1]); K.ell(3, 3, 2.5, 3, (dx, dy, d) => (d > 0.6 ? M.tin[0] : -1)); } };
  S.cuttingBoard = { w: 26, h: 12, ax: 13, ay: 11, solid: null, states: ["chopped", "whole"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) {
      K.box(1, 2, 22, 7, 2, M.pine, { seed: 2 }); K.rect(23, 4, 2, 3, M.pine[2]); K.d(24, 5, M.dark);
      // the knife
      K.rect(3, 9, 7, 1, M.tin[1]); K.rect(3, 9, 7, 1, M.tin[0]); K.rect(10, 9, 4, 1, M.walnut[1]); K.d(4, 9, "#ffffff");
      if (st === "chopped") { for (const [x, y] of [[4, 4], [6, 5], [5, 6], [8, 4]]) { K.d(x, y, "#ff9a3a"); K.d(x + 1, y, "#e07020"); } for (const [x, y] of [[12, 4], [13, 6], [15, 5]]) { K.d(x, y, "#f6f0e0"); K.d(x + 1, y, "#e8dcc0"); } for (const [x, y] of [[18, 4], [19, 6], [17, 6]]) K.d(x, y, M.leaf[1]); }
      else { K.rect(4, 4, 9, 2, "#ff9a3a"); K.rect(4, 5, 9, 1, "#e07020"); K.d(13, 4, M.leaf[1]); K.ell(17, 5, 2.5, 2, K.sh(["#fffaf0", "#f2e8d0", "#d0c0a0"])); }
    } };
  S.skillet = { w: 20, h: 10, ax: 9, ay: 9, solid: null, states: ["empty", "pancakes", "chicken", "cornbread"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) {
      const r = M.iron;
      K.ell(8, 4.5, 7.5, 3.5, (dx, dy, d) => (d > 0.65 ? (dy < 0 ? r[0] : r[2]) : r[3]));
      K.rect(1, 6, 15, 2, r[2]); K.rect(15, 3, 5, 2, r[1]); K.set(19, 3, r[0]); K.rect(4, 8, 9, 1, r[3]);
      if (st === "pancakes") { K.ell(8, 3.4, 4.6, 2, (dx, dy) => (dy < -0.2 ? "#f6cf80" : "#d8a050")); K.ell(8, 2.6, 3.6, 1.4, (dx, dy) => (dy < 0 ? "#fadc98" : "#e0aa58")); K.d(8, 2, "#fff6c0"); K.d(9, 1, "#f2c14a"); }
      else if (st === "chicken") { for (const [x, y] of [[5, 4], [10, 4], [8, 3]]) K.ell(x, y, 2.4, 1.4, (dx, dy) => (dx < 0 && dy < 0 ? "#f2b860" : "#c07a30")); for (const [x, y] of [[4, 0], [9, -0], [12, 1], [6, 1]]) K.d(x, y + 1, "#ffffff"); K.d(3, 3, "#fff2a0"); K.d(13, 5, "#fff2a0"); }
      else if (st === "cornbread") { K.ell(8, 4, 5.8, 2.6, (dx, dy) => (dx < -0.2 && dy < 0 ? "#fff0a0" : dy > 0.4 ? "#d8a040" : "#f2c860")); K.dline(4, 4, 12, 4, "#c89a3a"); K.dline(8, 2, 8, 6, "#c89a3a"); }
    } };
  const potArt = (K, M, st, contents) => {
    const r = M.iron, f = st.endsWith("2") ? 1 : 0;
    K.ell(9, 4, 7.5, 2.4, (dx, dy, d) => (d > 0.6 ? (dy < 0 ? r[0] : r[1]) : contents[dx < -0.2 && dy < 0 ? 0 : 1]));
    for (const [x, y] of f ? [[6, 4], [11, 3]] : [[8, 3], [12, 5], [5, 4]]) { K.d(x, y, contents[2]); K.d(x + 1, y - 1, "#ffffff"); }
    for (let y = 5; y < 14; y++) for (let x = 2; x < 17; x++) K.set(x, y, x < 4 ? r[0] : x > 14 ? r[3] : y === 13 ? r[3] : r[2]);
    K.rect(0, 6, 2, 2, r[1]); K.rect(17, 6, 2, 2, r[2]);
    for (const [x, y] of f ? [[7, 0], [8, -1], [12, 1]] : [[6, 1], [11, 0], [12, -1]]) K.d(x, y + 1, "#ffffff");
  };
  S.stewPot = { w: 19, h: 15, ax: 9, ay: 14, solid: null, states: ["simmering", "simmering2"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) { potArt(K, M, st, ["#c88a4a", "#9a5a2a", "#ff9a3a"]); K.d(7, 4, "#78b064"); K.d(12, 3, "#ffb03a"); } };
  S.porridgePot = { w: 19, h: 15, ax: 9, ay: 14, solid: null, states: ["cooking", "cooking2"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) { potArt(K, M, st, ["#fff6e0", "#e8dcc0", "#d8c8a0"]); K.dline(12, 4, 16, -0, M.oak[1]); } };
  S.ladle = { w: 8, h: 18, ax: 4, ay: 17, solid: null, states: ["default"], label: null, room: "kitchen", mount: "icon",
    paint(P, M, st, K) { K.dline(5, 0, 4, 12, M.tin[1]); K.d(5, 0, M.tin[2]); K.ell(4, 14, 3.4, 2.6, K.sh4(M.tin)); K.ell(4, 13.4, 2.2, 1, M.tin[3]); } };
  S.breadDough = { w: 16, h: 10, ax: 8, ay: 9, solid: null, states: ["ball", "kneaded", "loaf", "baked"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) {
      const D = ["#fffaf0", "#f6e8c8", "#dcc8a0", "#a8946e"], B = ["#f2c070", "#d08a40", "#a05a24", "#6a3a18"];
      if (st === "ball") K.ell(8, 5.5, 5, 3.8, K.sh4(D));
      else if (st === "kneaded") { K.ell(8, 6, 7, 3, K.sh4(D)); K.dline(4, 5, 11, 7, D[2]); K.d(6, 4, "#ffffff"); }
      else { K.ell(8, 5.5, 7, 3.5, K.sh4(st === "baked" ? B : D)); for (const x of [5, 8, 11]) K.dline(x, 4, x + 1, 6, st === "baked" ? "#f6dca0" : D[2]); if (st === "baked") K.d(5, 3, "#ffe8b0"); }
    } };
  S.pieTin = { w: 18, h: 9, ax: 9, ay: 8, solid: null, states: ["crust", "filled", "baked"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) {
      K.ell(9, 4.5, 8.5, 3.8, (dx, dy, d) => (d > 0.7 ? (st === "baked" ? "#c08440" : "#f2dca8") : st === "crust" ? (dy < 0 ? "#e8d0a0" : "#f6e4b8") : st === "filled" ? (dx < -0.2 && dy < 0 ? "#f06a8a" : "#c8304e") : ((R(dx * 11) + R(dy * 6)) % 3 === 0 ? "#e0506a" : "#eab460")));
      if (st === "filled") for (const [x, y] of [[6, 3], [11, 4], [8, 5]]) K.d(x, y, "#ff9ab0");
      K.rect(1, 7, 16, 1, "#cfd4e2"); K.rect(2, 8, 14, 1, "#9aa0b4");
    } };
  S.preserveJar = { w: 8, h: 12, ax: 4, ay: 11, solid: null, states: ["empty", "filled", "sealed"], label: null, room: "kitchen", mount: "table",
    paint(P, M, st, K) {
      const g = M.glass, jam = ["#f07a9a", "#d84a6a", "#a02a4a"];
      for (let y = 3; y < 11; y++) for (let x = 1; x < 7; x++) { const fill = st !== "empty" && y > 4; K.set(x, y, x === 1 ? g[0] : x === 6 ? (fill ? jam[2] : g[2]) : fill ? jam[1] : g[1]); }
      K.d(2, 5, "#ffffff"); K.d(2, 6, "#ffffff"); K.rect(1, 11, 6, 1, g[3]);
      K.rect(2, 2, 4, 1, g[2]);
      if (st === "sealed") { K.rect(0, 0, 8, 3, M.check[1]); K.d(1, 0, "#ffffff"); K.d(4, 1, "#ffffff"); K.d(6, 0, "#ffffff"); K.rect(1, 3, 6, 1, M.wicker[2]); K.rect(2, 7, 4, 2, "#fffaf0"); }
    } };
  S.flourSack = { w: 16, h: 18, ax: 8, ay: 17, solid: [-6, -5, 6, 0], states: ["default"], label: null, room: "kitchen", mount: "floor",
    paint(P, M, st, K) {
      const c = M.flour;
      for (let y = 4; y < 17; y++) { const sp = 6 + (y > 12 ? 0.5 : 0) - (y < 6 ? 1 : 0); for (let x = -sp; x <= sp; x++) K.set(8 + x, y, x < -sp * 0.55 ? c[0] : x > sp * 0.6 ? c[2] : (y * 3 + R(x)) % 9 === 0 ? c[2] : c[1]); }
      K.ell(8, 4, 6, 2, (dx, dy, d) => (d > 0.6 ? c[dy < 0 ? 2 : 0] : "#ffffff"));     // rolled open, the flour showing
      K.rect(3, 9, 10, 3, "#f2e2c0"); K.rect(4, 10, 8, 1, "#c84a4a");
      K.dline(11, 3, 14, 0, M.tin[1]);   // the scoop stuck in it
    } };
  S.scoop = { w: 12, h: 8, ax: 6, ay: 7, solid: null, states: ["empty", "flour"], label: null, room: "kitchen", mount: "icon",
    paint(P, M, st, K) {
      K.ell(4, 3.5, 3.6, 3, (dx, dy, d) => (d > 0.6 ? M.tin[dx < 0 ? 0 : 2] : st === "flour" ? "#ffffff" : M.tin[3])); K.rect(1, 4, 7, 2, M.tin[1]); K.rect(1, 5, 7, 1, M.tin[2]);
      K.rect(8, 3, 4, 2, M.oak[1]); K.set(11, 4, M.oak[3]);
    } };

  // ======================================================================================= GRANDPIP'S ROOM
  // his bed: a plain walnut bed, head at the wall, a patchwork quilt (Grandma made it); "made" / "unmade" (the quilt thrown
  // back, the sheet rumpled, the pillow dented)
  S.gpBed = { w: 32, h: 60, ax: 16, ay: 59, solid: [-14, -46, 14, 0], states: ["made", "unmade"], label: "His bed", room: "gpRoom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.walnut, made = st !== "unmade";
      const Q = ["#c0604e", "#7a8ab8", "#e0bc60", "#90a878", "#b88aa8", "#d08a50"];   // calico: brick, faded indigo, mustard, sage, plum, rust
      // the headboard (back), posts with knobs
      K.slab(2, 0, 28, 10, r, { vertical: true, seed: 1 }); K.inset(5, 2, 22, 6, r);
      for (const x of [0, 29]) { K.leg(x, 0, 12, r, 3); K.ell(x + 1.5, 0, 1.6, 1.4, K.sh(r)); }
      // the mattress (from above), the pillow
      K.rect(2, 10, 28, 42, "#f6f0e2");
      K.ell(16, 14.5, 10, 3.5, (dx, dy) => (dy < -0.2 && dx < 0.3 ? "#ffffff" : dy > 0.5 ? "#d8d0c0" : "#f6f2ea"));
      if (!made) { K.ell(14, 14, 4, 1.4, "#e0d8c8"); }
      // the quilt: squares in the old colours, a white border
      const qTop = made ? 19 : 34;
      for (let y = qTop; y < 52; y++) for (let x = 2; x < 30; x++) {
        const qx = Math.floor((x - 3) / 5), qy = Math.floor((y - qTop - 1) / 5), seam = (x - 3) % 5 === 4 || (y - qTop - 1) % 5 === 4;
        K.set(x, y, x === 2 || x === 29 || y === qTop ? "#fffaf0" : seam ? "#fffaf0" : Q[(qx + qy * 2 + 6) % 6]);
      }
      if (!made) { // the turned-back fold, the rumpled sheet
        for (let x = 2; x < 30; x++) { K.set(x, qTop, "#ffffff"); K.set(x, qTop - 1, "#e8e0d0"); K.set(x, qTop + 1, "#e0d0c8"); }
        for (const [x, y] of [[8, 24], [9, 25], [18, 22], [19, 23], [22, 28], [12, 29]]) K.set(x, y, "#ddd4c4");
      } else { for (let x = 2; x < 30; x++) K.set(x, qTop, "#ffffff"); for (let x = 3; x < 29; x++) K.set(x, qTop + 1, "#e8e0d0"); }
      // the quilt falling over the foot, the footboard
      for (let y = 52; y < 56; y++) for (let x = 2; x < 30; x++) K.set(x, y, (y === 55 ? "#8a5a4a" : Q[(Math.floor((x - 3) / 5) + 3) % 6]));
      for (let x = 3; x < 30; x += 5) K.set(x, 55, "#fffaf0");
      K.slab(1, 52, 30, 2, r, { grain: false });
      for (const x of [0, 29]) { K.leg(x, 46, 58, r, 3); }
      K.rect(3, 56, 26, 1, r[3]);
    } };
  S.nightstand = { w: 16, h: 34, ax: 8, ay: 33, solid: [-7, -8, 7, 0], states: ["lit", "out"], label: "Light the candle", room: "gpRoom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.walnut;
      K.box(1, 14, 14, 8, 2, r, { seed: 4 }); K.slab(2, 24, 12, 5, r); K.d(8, 26, M.brass[1]);
      for (const x of [2, 12]) K.leg(x, 29, 32, r);
      // the candle in an enamel chamberstick, his spectacles, a little Bible
      K.ell(5, 19, 3, 1.4, K.sh(["#ffffff", "#e8eef4", "#9ab0c8"])); K.dline(8, 19, 9, 18, "#e8eef4");
      K.rect(4, 12, 2, 7, M.wax[1]); K.set(4, 12, M.wax[0]); K.set(5, 17, M.wax[2]); K.d(6, 14, M.wax[0]); K.d(6, 15, M.wax[1]);   // (a drip)
      if (st === "lit") K.flame(5, 12, false); else K.d(5, 11, M.soot);
      K.d(9, 18, M.brass[2]); K.d(10, 19, M.glass[1]); K.d(11, 19, M.brass[2]); K.d(12, 19, M.glass[1]); K.d(13, 18, M.brass[2]); K.d(11, 18, M.brass[2]);
      K.rect(9, 20, 5, 2, "#3a2418"); K.rect(9, 20, 5, 1, "#5a3a26"); K.d(13, 21, "#f4e8cc");
    } };
  // his old sea trunk: a dome-topped trunk in faded blue-green, brass corners and lock, rope handles, a painted anchor
  S.seaTrunk = { w: 32, h: 26, ax: 16, ay: 25, solid: [-15, -12, 15, 0], states: ["closed", "open"], label: "His sea trunk", room: "gpRoom", mount: "floor",
    paint(P, M, st, K) {
      const r = ["#7aa8a8", "#5a8a8c", "#406a6e", "#284a50"], b = M.brass, open = st === "open";
      if (!open) {
        for (let x = 1; x < 31; x++) { const top = 1 + R(4 - 4 * Math.sqrt(Math.max(0, 1 - ((x - 15.5) / 15) ** 2))); for (let y = top; y < 12; y++) K.set(x, y, y === top ? r[0] : y < 6 ? r[0] : x > 27 ? r[2] : r[1]); }
        for (const x of [8, 22]) for (let y = 1; y < 24; y++) K.set(x, y, M.leather[y < 12 ? 1 : 2]);
      } else {
        K.rect(1, 0, 30, 8, r[2]); K.rect(3, 1, 26, 6, "#a8946e"); for (let i = 0; i < 4; i++) K.rect(5 + i * 6, 2, 5, 4, ["#e8dcc0", "#d8c8a4"][i % 2]);   // the lid up, a chart pasted inside
        K.rect(1, 8, 30, 4, "#3a2a24"); K.ell(9, 9, 3, 1.5, b[1]); K.rect(15, 8, 8, 3, "#e8dcc0"); K.d(25, 9, "#c84a4a"); K.rect(24, 10, 4, 1, "#5a8a8c");
      }
      K.slab(1, 12, 30, 12, r, { vertical: true, seed: 7 });
      for (let x = 1; x < 31; x++) K.set(x, 12, b[2]);
      for (const x of [8, 22]) for (let y = 12; y < 24; y++) K.set(x, y, M.leather[2]);
      // the anchor
      K.dline(15, 15, 15, 21, "#fffaf0"); K.dline(13, 16, 17, 16, "#fffaf0"); K.dline(12, 20, 15, 22, "#fffaf0"); K.dline(18, 20, 15, 22, "#fffaf0"); K.d(15, 14, "#fffaf0");
      // the brass corners and the lock, the rope handles
      for (const [x, y] of [[1, 12], [28, 12], [1, 21], [28, 21]]) { K.rect(x, y, 3, 3, b[1]); K.d(x, y, b[0]); }
      K.rect(14, 11, 4, 4, b[1]); K.d(15, 13, b[3]); K.d(14, 11, b[0]);
      for (const x of [0, 31]) for (let y = 15; y < 19; y++) K.set(x, y, M.wicker[(y % 2) + 1]);
      K.rect(2, 24, 28, 1, r[3]);
    } };
  S.smallArmchair = { w: 22, h: 32, ax: 11, ay: 31, solid: [-10, -14, 10, 0], states: ["default"], label: "Sit", room: "gpRoom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.leather, w = M.walnut;
      for (let y = 1; y < 18; y++) for (let x = 3; x < 19; x++) { const top = 1 + R(1.5 - 1.5 * Math.sqrt(Math.max(0, 1 - ((x - 10.5) / 8) ** 2))); if (y < top) continue; K.set(x, y, y === top ? r[0] : x < 5 ? r[0] : x > 16 ? r[2] : (x % 4 === 2 && y % 4 === 1) ? r[3] : (hh(x, y) > 0.92 ? "#b88a62" : r[1])); }
      for (let y = 16; y < 21; y++) for (let x = 4; x < 18; x++) K.set(x, y, y === 16 ? r[2] : "#c89468");
      for (const [x0, lit] of [[1, true], [17, false]]) { for (let y = 14; y < 26; y++) for (let i = 0; i < 4; i++) K.set(x0 + i, y, lit ? (i < 2 ? r[0] : r[1]) : i > 2 ? r[3] : r[2]); K.ell(x0 + 2, 14, 2.2, 1.6, lit ? r[0] : r[1]); }
      for (let y = 21; y < 26; y++) for (let x = 5; x < 17; x++) K.set(x, y, y === 21 ? r[0] : r[1]);
      for (let x = 5; x < 17; x += 2) K.d(x, 24, M.brass[2]);
      K.rect(1, 26, 20, 1, r[3]);
      for (const x of [2, 18]) { K.rect(x, 27, 2, 4, w[1]); K.set(x + 1, 30, w[3]); }
      // his reading blanket folded over the arm
      for (let y = 12; y < 20; y++) for (let x = 15; x < 21; x++) K.set(x, y, K.checker(x, y, "#5a7a5a", "#a8946e", 2));
    } };
  // the pipe rack: a walnut rack with six cradles; state "empty", "all", or the pipes there as a list ("old,briar,…");
  // order: corncob, old (his old pipe), briar (the Captain's Briar), meerschaum, churchwarden, dragon
  const PIPES = ["corncob", "old", "briar", "meerschaum", "churchwarden", "dragon"];
  function drawPipe(K, M, kind, x, yb, top = yb - 14) {   // the bowl sits with its foot at (x .., yb), the stem rises up-right to row top
    const bowl = (c, w = 3, h = 4) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) K.set(x + i, yb - h + 1 + j, i === 0 ? c[0] : i === w - 1 ? c[2] : j === h - 1 ? c[2] : c[1]); K.d(x + 1, yb - h + 1, "#2a1418"); if (w > 3) K.d(x + 2, yb - h + 1, "#2a1418"); return h; };
    const stem = (x0, y0, c, c2) => { K.dline(x0, y0, x0 + 1, top, c); if (c2) K.d(x0 + 1, top, c2); };
    if (kind === "corncob") { const h = bowl(["#f6dc8a", "#e2bc5a", "#b08a3a"], 3, 5); for (let j = 1; j < h; j += 2) K.d(x + 1, yb - j, "#c89a4a"); stem(x + 3, yb - 2, "#c8a060"); }
    else if (kind === "old") { bowl(M.walnut); stem(x + 3, yb - 2, "#2a1c18"); }
    else if (kind === "briar") { bowl(["#d08a5a", "#8a4228", "#5c2818"], 4, 5); K.d(x + 4, yb - 2, "#f2f4fa"); stem(x + 4, yb - 3, "#f6b448", "#c87e20"); }
    else if (kind === "meerschaum") { bowl(["#ffffff", "#f4ecd8", "#cfc2a6"], 4, 5); K.d(x + 1, yb - 2, "#e8d8b8"); stem(x + 4, yb - 2, "#c87e20"); }
    else if (kind === "churchwarden") { bowl(["#e8b884", "#c08a56", "#8a5a30"], 3, 3); stem(x + 3, yb - 1, "#5e3a1e"); }
    else if (kind === "dragon") { bowl(["#a8d890", "#548a4a", "#36603a"], 4, 5); K.d(x - 1, yb - 4, "#36603a"); K.d(x, yb - 3, "#ffd24a"); K.d(x + 3, yb - 1, "#ff8a3c"); K.d(x + 1, yb - 5, "#548a4a"); stem(x + 4, yb - 2, "#2a1c18"); }
  }
  S.pipeRack = { w: 36, h: 26, ax: 18, ay: 25, solid: null, states: ["empty", "old", "old,briar", "all"], label: "His pipes", room: "gpRoom", mount: "wall", z: 26,
    paint(P, M, st, K) {
      const r = M.walnut, have = st === "all" ? PIPES : st === "empty" ? [] : String(st).split(",");
      K.grain(2, 4, 32, 17, [M.pine[0], M.pine[1], "#c49464", M.pine[3]], false, 6, false); for (let x = 2; x < 34; x += 8) K.rect(x, 4, 1, 17, M.pine[2]);   // the back board
      K.slab(0, 20, 36, 5, r, { seed: 2 });            // the base shelf (the bowls rest on it)
      K.slab(0, 2, 36, 4, r, { seed: 4 });             // the top rail with the stem holes
      for (const x of [0, 34]) K.slab(x, 2, 2, 23, r, { vertical: true, grain: false });
      for (let i = 0; i < 6; i++) { const x = 3 + i * 5; K.d(x + 4, 4, r[3]); K.d(x + 5, 4, r[3]); }
      for (let i = 0; i < 6; i++) if (have.includes(PIPES[i])) drawPipe(K, M, PIPES[i], 3 + i * 5, 19, 5);
      // a carved anchor on the base
      K.d(18, 22, r[3]); K.d(17, 23, r[3]); K.d(19, 23, r[3]); K.d(18, 21, r[3]);
    } };
  // the pipes alone (icons): one state per pipe
  S.pipe = { w: 10, h: 20, ax: 5, ay: 19, solid: null, states: PIPES.slice(), label: null, room: "gpRoom", mount: "icon",
    paint(P, M, st, K) { drawPipe(K, M, PIPES.includes(st) ? st : "old", 2, 18, st === "churchwarden" ? 3 : 8); } };
  // the ship in a bottle: a three-master under full sail on a blue putty sea, a cork, a little stand
  S.shipInBottle = { w: 26, h: 14, ax: 13, ay: 13, solid: null, states: ["default"], label: "The ship in a bottle", room: "gpRoom", mount: "table",
    paint(P, M, st, K) {
      const g = M.glass;
      K.rect(4, 11, 18, 2, M.walnut[1]); K.rect(4, 11, 18, 1, M.walnut[0]); K.rect(6, 13, 2, 1, M.walnut[2]); K.rect(18, 13, 2, 1, M.walnut[2]);
      K.ell(11, 6, 10, 5, (dx, dy, d) => (d > 0.75 ? (dy < 0 ? g[0] : g[2]) : "#c8e4f0"));
      K.rect(20, 4, 3, 4, g[1]); K.rect(23, 4, 2, 4, "#c8a070"); K.d(23, 4, "#e8c890");
      K.rect(4, 8, 14, 2, "#4a7ab8"); K.d(6, 8, "#ffffff"); K.d(12, 8, "#ffffff");
      K.rect(6, 7, 10, 1, M.walnut[2]); K.d(5, 6, M.walnut[2]); K.d(16, 6, M.walnut[2]);
      for (const [x, h] of [[8, 5], [11, 6], [14, 4]]) { K.dline(x, 7, x, 7 - h, M.walnut[3]); for (let j = 1; j < h; j++) K.set(x + 1, 7 - j, "#ffffff"); K.set(x - 1, 6 - (h >> 1), "#f4ead8"); }
      K.d(11, 0, "#c84a4a"); for (let j = 0; j < 4; j++) K.d(4 + j, 4 - j, g[0]);
    } };
  S.compass = { w: 10, h: 9, ax: 5, ay: 8, solid: null, states: ["default"], label: "The brass compass", room: "gpRoom", mount: "table",
    paint(P, M, st, K) {
      K.ell(5, 5, 4.5, 3.4, (dx, dy, d) => (d > 0.62 ? (dx < 0 && dy < 0 ? M.brass[0] : dx > 0.3 || dy > 0.3 ? M.brass[2] : M.brass[1]) : "#fffaf0"));
      K.d(4, 4, "#c84a4a"); K.d(5, 5, M.out); K.d(6, 6, M.navy[1]); K.d(5, 3, M.out);
      K.rect(4, 0, 2, 2, M.brass[1]); K.d(4, 0, M.brass[0]);
    } };
  // the framed sea chart: an old chart of the coast on yellowed paper (rhumb lines, a compass rose, a coastline, a dotted
  // course) and, far to the north at the top, a faint mark: Highmere?
  S.seaChart = { w: 34, h: 24, ax: 17, ay: 23, solid: null, states: ["default"], label: "The sea chart", room: "gpRoom", mount: "wall", z: 30,
    paint(P, M, st, K) {
      const f = K.frame(0, 0, 34, 24, M.walnut, 2);
      for (let y = f.y; y < f.y + f.h; y++) for (let x = f.x; x < f.x + f.w; x++) { const n = hh(x, y); K.set(x, y, n > 0.92 ? "#e0cc9c" : (x + y) % 11 === 0 ? "#ecdcb0" : "#f4e8c4"); }
      for (let i = 0; i < 20; i++) K.set(f.x + 2 + i, f.y + f.h - 3 - R(i * 0.6), "#c8b48c");   // a rhumb line
      // the coastline (land: green-tan on the left, a bay), the sea's tint
      for (let y = f.y; y < f.y + f.h; y++) { const cx = f.x + 7 + R(3 * sin(y * 0.7) + 2 * sin(y * 1.9)); for (let x = f.x; x < cx; x++) K.set(x, y, "#d8d0a0"); K.d(cx, y, "#8a7a52"); }
      for (let x = f.x + 9; x < f.x + f.w; x += 3) for (let y = f.y + 4; y < f.y + f.h; y += 4) K.set(x + (y % 2), y, "#a8c0c8");
      // the compass rose
      const rx = f.x + 22, ry = f.y + 13; for (let i = -3; i <= 3; i++) { K.d(rx + i, ry, "#8a6a4a"); K.d(rx, ry + i, "#8a6a4a"); } K.d(rx, ry - 4, "#c84a4a"); K.d(rx, ry, "#c84a4a");
      // the dotted course north, the faint mark (Highmere?)
      for (let i = 0; i < 7; i++) K.d(f.x + 12 + i, f.y + f.h - 3 - i * 2, i % 2 ? "#c84a4a" : "#f4e8c4");
      K.d(f.x + 20, f.y + 2, "#b89ac0"); K.d(f.x + 19, f.y + 3, "#b89ac0"); K.d(f.x + 21, f.y + 3, "#b89ac0"); K.d(f.x + 20, f.y + 3, "#9a7ab0");
      // a sea serpent doodle
      for (let i = 0; i < 5; i++) K.d(f.x + 24 + i, f.y + 5 + (i % 2), "#6a8a8a"); K.d(f.x + 29, f.y + 4, "#6a8a8a");
    } };
  // his banjo on its wall hook (the same banjo he plays on the porch: a cream head in a wooden rim, a long dark neck)
  S.banjoHook = { w: 14, h: 32, ax: 7, ay: 31, solid: null, states: ["hung", "empty"], label: "His banjo", room: "gpRoom", mount: "wall", z: 24,
    paint(P, M, st, K) {
      K.rect(6, 0, 2, 3, M.iron[1]); K.d(5, 3, M.iron[1]); K.d(8, 3, M.iron[1]);
      if (st === "empty") return;
      K.ell(7, 24, 6, 6, (dx, dy) => (Math.hypot(dx, dy) < 0.72 ? (dx < -0.2 && dy < -0.2 ? "#fffbea" : "#f0e4c4") : dx < 0 ? "#d8945a" : "#a86a38"));
      for (let y = 2; y < 19; y++) { K.set(7, y, "#6a4028"); K.set(6, y, "#8a5a3a"); }
      K.rect(5, 1, 4, 3, "#6a4028"); K.d(5, 1, "#8a5a3a");
      for (const y of [1, 3]) { K.d(4, y, "#e8dcc0"); K.d(9, y, "#e8dcc0"); }
      K.dline(6, 3, 6, 27, "#c8c0b0"); K.dline(8, 3, 8, 27, "#c8c0b0"); K.rect(5, 26, 4, 1, M.walnut[2]); K.rect(5, 22, 4, 1, M.oak[1]);
    } };
  S.fishingRod = { w: 16, h: 60, ax: 4, ay: 59, solid: null, states: ["default"], label: null, room: "gpRoom", mount: "floor",
    paint(P, M, st, K) {
      for (let i = 0; i < 56; i++) { const x = 3 + i * 0.16; K.set(x, 58 - i, i < 14 ? "#8a5a30" : i % 9 === 0 ? "#c84a4a" : "#c8a060"); if (i < 10) K.set(x + 1, 58 - i, "#5e3a1e"); }
      K.ell(4.5, 50, 1.8, 1.8, K.sh(M.tin));
      K.dline(12, 2, 13, 26, "#d8dce8"); K.d(13, 27, M.check[1]); K.d(13, 28, "#ffffff"); K.d(12, 30, M.iron[0]); K.d(13, 31, M.iron[0]);
      // his wicker creel at the foot
      K.rect(6, 50, 9, 8, M.wicker[1]); K.rect(6, 50, 9, 1, M.wicker[0]); for (let x = 7; x < 15; x += 2) for (let y = 51; y < 58; y += 2) K.set(x, y, M.wicker[2]); K.rect(6, 58, 9, 1, M.wicker[3]); K.dline(6, 50, 3, 45, M.leather[1]);
    } };
  S.washbasin = { w: 18, h: 30, ax: 9, ay: 29, solid: [-7, -7, 7, 0], states: ["default"], label: "Wash up", room: "gpRoom", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak;
      K.ell(9, 6, 7.5, 2.6, (dx, dy, d) => (d > 0.6 ? (dy < 0 ? "#ffffff" : "#d0d8e4") : "#a8cce4"));
      for (let x = 2; x < 17; x++) K.set(x, 8, "#9aa8bc");
      K.rect(2, 9, 14, 2, r[1]); K.rect(2, 9, 14, 1, r[0]);
      for (const [x0, x1] of [[3, 6], [14, 11]]) K.dline(x0, 11, x1, 28, r[1]);
      for (const [x0, x1] of [[4, 7], [15, 12]]) K.dline(x0, 11, x1, 28, r[2]);
      K.rect(5, 20, 8, 1, r[2]);
      K.rect(1, 12, 3, 9, "#fffaf0"); K.rect(1, 12, 1, 9, "#ffffff"); for (let y = 12; y < 21; y += 3) K.set(2, y, "#c84a4a");   // a towel
      K.d(13, 4, "#f6dca8"); K.d(14, 4, "#f6dca8");
    } };

  // ======================================================================================= BACK HALL
  S.workCoats = { w: 40, h: 40, ax: 20, ay: 39, solid: null, states: ["default"], label: null, room: "backHall", mount: "wall", z: 14,
    paint(P, M, st, K) {
      K.slab(1, 2, 38, 4, M.plank, { seed: 6 });
      for (const x of [5, 15, 25, 34]) { K.rect(x, 5, 2, 2, M.oak[1]); K.set(x + 1, 6, M.oak[3]); }
      const coat = (x, top, w, h, c) => {
        for (let j = 0; j < h; j++) { const sp = Math.min(w, 4 + j * 1.3); for (let i = 0; i < sp; i++) { const xx = x + (w - sp) / 2 + i; K.set(xx, top + j, i === 0 ? c[0] : i >= sp - 1 ? c[3] : i >= sp - 3 ? c[2] : c[1]); } }
        for (let j = 0; j < 6; j++) { K.set(x + w / 2 - 1 - j * 0.4, top + 1 + j, c[0]); K.set(x + w / 2 + j * 0.4, top + 1 + j, c[2]); }
      };
      // GrandPip's yellow oilskin (the sea days), the brown barn coat, Mom's work apron (blue ticking), a feed sack
      coat(1, 7, 11, 28, ["#fff09a", "#f2d24a", "#c8a030", "#8a6a1c"]); for (let j = 0; j < 3; j++) K.d(6, 14 + j * 5, "#5a4a1c");
      coat(10, 7, 12, 25, M.wool); K.rect(12, 22, 3, 3, M.wool[2]); K.rect(19, 22, 3, 3, M.wool[2]); K.d(13, 16, M.check[1]);   // pockets, a red hanky
      for (let y = 7; y < 30; y++) for (let x = 22; x < 30; x++) K.set(x, y, x % 2 ? "#e8eef8" : "#6a8ac8");
      K.rect(21, 7, 10, 2, "#4a6aa8"); K.rect(22, 18, 8, 1, "#4a6aa8");
      for (let y = 7; y < 22; y++) for (let x = 31; x < 39; x++) { const sp = (y - 7) * 0.2; if (x - 31 > sp && 38 - x > -1) K.set(x, y, x === 31 ? "#e8c88e" : (x + y) % 3 ? "#c69c62" : "#ad864f"); }
      K.ell(9, 7, 6, 1.6, (dx) => (dx < -0.4 ? "#fff2b0" : "#cfa452"));                          // a straw work hat over the oilskin
      K.ell(9, 5, 3.2, 2.6, K.sh(["#fff2b0", "#f2d27a", "#cfa452"]));
    } };
  // the back door from inside: a plank door in its frame; "closed" (a wooden latch, the bar), "open" (swung in against the
  // wall, the bright back yard showing through)
  S.backDoor = { w: 32, h: 62, ax: 16, ay: 61, solid: null, states: ["closed", "open"], label: "The back door", room: "backHall", mount: "wall", z: 0,
    paint(P, M, st, K) {
      const r = M.plank, f = M.oak, open = st === "open";
      // the frame
      K.grain(0, 0, 32, 4, f, false, 2); K.grain(0, 4, 4, 57, f, true, 3); K.grain(28, 4, 4, 57, f, true, 5);
      if (!open) {
        for (let x = 4; x < 28; x += 4) K.grain(x, 4, 4, 56, ["#c8945e", "#a2703e", "#7a5028", "#4e3218"], true, x);
        for (const y of [12, 48]) { K.rect(4, y, 24, 3, "#b88a58"); K.rect(4, y, 24, 1, "#d8ae7c"); K.rect(4, y + 2, 24, 1, "#7a5028"); }
        for (let i = 0; i < 33; i++) { const x = 5 + R(i * 22 / 33), y = 47 - i; K.set(x, y, "#b88a58"); K.set(x + 1, y, "#93683e"); }
        // the wooden latch and the string, iron strap hinges
        K.rect(20, 30, 7, 2, M.oak[1]); K.rect(20, 30, 7, 1, M.oak[0]); K.rect(25, 28, 2, 6, M.oak[2]); K.d(19, 29, M.oak[3]); K.dline(21, 32, 21, 36, M.wicker[1]);
        for (const y of [13, 49]) { K.rect(4, y, 12, 1, M.iron[2]); K.d(15, y, M.iron[0]); }
        K.rect(4, 59, 24, 1, "#3a2a20");
      } else {
        // the yard outside: sky, a fence, the green, sunlight on the threshold
        for (let y = 4; y < 60; y++) for (let x = 4; x < 28; x++) K.set(x, y, y < 30 ? (y < 18 ? "#a8d8f0" : "#c8e8f4") : y < 36 ? "#86c056" : "#7cbf5a");
        for (let x = 6; x < 28; x += 5) K.rect(x, 26, 2, 8, "#d8b07a"); K.rect(4, 28, 24, 1, "#c09a62");
        for (const [x, y] of [[9, 40], [18, 46], [24, 38], [12, 52]]) { K.d(x, y, "#ffffff"); K.d(x + 1, y, "#ffd24a"); }
        K.ell(14, 10, 4, 2, "#ffffff"); K.ell(17, 9, 3, 2, "#ffffff");
        // the door, swung in against the wall on the left (edge on: squeezed)
        for (let x = 4; x < 9; x++) for (let y = 4; y < 60; y++) K.set(x, y, x === 4 ? "#d8ae7c" : x === 8 ? "#5e3f24" : "#a87e52");
        for (const y of [12, 48]) K.rect(4, y, 5, 2, "#7a5028");
        K.rect(9, 57, 19, 3, "#fff2c0");
      }
    } };
  S.broom = { w: 12, h: 40, ax: 6, ay: 39, solid: null, states: ["default"], label: null, room: "backHall", mount: "floor",
    paint(P, M, st, K) {
      for (let y = 0; y < 27; y++) { K.set(5, y, "#b47c46"); K.set(6, y, "#8a5a30"); }
      K.d(5, 0, "#d8a066"); K.rect(3, 26, 6, 2, "#a03c3c"); K.rect(3, 26, 6, 1, "#c85a5a");
      for (let y = 28; y < 39; y++) for (let x = 1; x < 11; x++) if (x > (38 - y) * 0.22 && x < 11 - (38 - y) * 0.22) K.set(x, y, (x + y) % 3 ? "#e6c870" : "#b8984a");
      for (let x = 2; x < 10; x++) K.set(x, 31, "#a03c3c");
    } };
  S.bucket = { w: 16, h: 18, ax: 8, ay: 17, solid: [-6, -6, 6, 0], states: ["empty", "water"], label: null, room: "backHall", mount: "floor",
    paint(P, M, st, K) {
      const r = M.oak;
      for (let y = 6; y < 17; y++) { const w = 6 - (y - 6) * 0.12; for (let x = -w; x <= w; x++) { const k = x / w, stave = Math.floor((x + 8) / 2.5); K.set(8 + x, y, k < -0.55 ? r[0] : k > 0.55 ? r[2] : stave % 2 ? r[1] : r[0]); } }
      for (const y of [8, 15]) for (let x = 3; x < 14; x++) K.set(x, y, M.iron[x < 6 ? 0 : 1]);
      K.ell(8, 6, 6.2, 1.8, (dx, dy, d) => (d > 0.55 ? r[0] : st === "water" ? M.water[1] : r[3]));
      if (st === "water") K.d(6, 6, "#ffffff");
      for (let i = 0; i <= 10; i++) { const a = PI * (i / 10); K.d(8 - cos(a) * 6.5, 6 - sin(a) * 5, M.iron[1]); }
    } };

  // ---------------------------------------------------------------------------------------------- painting (3D)
  const hexN = (h) => { h = h.replace("#", ""); return (255 << 24 | parseInt(h.slice(4, 6), 16) << 16 | parseInt(h.slice(2, 4), 16) << 8 | parseInt(h.slice(0, 2), 16)) >>> 0; };
  const hexC = new Map();
  const hex = (h) => { let v = hexC.get(h); if (v === undefined) { v = hexN(h); if (hexC.size < 4096) hexC.set(h, v); } return v; };
  // a 3D-style canvas (as Pip.Props.canvas: a 1 px margin round the art for the outline)
  function canvas3(w, h) {
    const W = w + 2, H = h + 2, px = new Uint32Array(W * H);
    const P = { w, h, pr: 1, px, W, H, set(x, y, c) { x = (x | 0) + 1; y = (y | 0) + 1; if (c && x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = typeof c === "string" ? hex(c) : c; } };
    return P;
  }
  function finish3(P) {
    const { W, H, px } = P, OUT = hex(M3.out), o = px.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (px[i]) continue; if ((x > 0 && px[i - 1]) || (x < W - 1 && px[i + 1]) || (y > 0 && px[i - W]) || (y < H - 1 && px[i + W])) o[i] = OUT; }
    const c = root.document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), id = g.createImageData(W, H); new Uint32Array(id.data.buffer).set(o); g.putImageData(id, 0, 0);
    return c;
  }
  const solidOf = (s) => (s.solid ? { x0: s.solid[0], y0: s.solid[1], x1: s.solid[2], y1: s.solid[3] } : null);
  // the registry's meta (art3d/interior3d.js's contract): mounts "floor" | "wall" | "overhead" as the kit's, plus
  //   "floor" + on: { name } for things that sit on another piece (the needle case on the sewing table), "wall" + on
  //   { name: "hearth" } for the mantel set, and "held" for Mom's small kitchen things and the icons (not placed in a room:
  //   she holds them or sets them down on the counter / stove; the needles and pipes are panel icons)
  const ROOMS = { frontHall: "Front hall", living: "Living room", kitchen: "Kitchen", washroom: "Washroom", gpRoom: "GrandPip's room", backHall: "Back hall" };
  const HOSTS = { needleCase: "sewingTable", pincushion: "sewingTable", soapDish: "washstand", shipInBottle: "seaTrunk", compass: "seaTrunk", parlorLamp: "sideTable", readingLamp: "sideTable" };
  const words = (n) => n.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
  function metaOf(name) {
    const s = S[name], m = { states: s.states.slice(), solid: solidOf(s), interact: s.label ? { label: s.label } : null, group: ROOMS[s.room] ?? s.room, label: words(name), size: { w: s.w, h: s.h }, room: s.room };
    if (s.mount === "floor" || s.mount === "wall") m.mount = s.mount;
    else if (s.mount === "beam") m.mount = "overhead";
    else if (s.mount === "mantel") { m.mount = "wall"; m.on = { name: "hearth", dx: 0, dy: 0 }; }
    else if (s.mount === "table" && HOSTS[name]) { m.mount = "floor"; m.on = { name: HOSTS[name], dx: 0, dy: 0 }; }
    else m.mount = "held";
    if (s.z != null) m.z = s.z;
    if (name === "grandfatherClock") { m.frames = s.states.length; m.fps = 4; }   // the pendulum: one swing in 2 s
    if (/^(stewPot|porridgePot)$/.test(name)) { m.frames = 2; m.fps = 3; }
    return m;
  }
  // ramps (P5, the registry's colour regions): { materialKey: ramp } over M3 (hex literals in a painter stay as they are);
  // these are hand-placed pixels: one view (S), whole-step scales (the registry's nearest-neighbour) until remodelled
  function paint3(name, state, ramps) {
    const s = S[name]; if (!s) return null;
    const M = ramps && Object.keys(ramps).length ? Object.assign({}, M3, ramps) : M3;
    const st = state ?? s.states[0], P = canvas3(s.w, s.h), K = kit(P, M);
    s.paint(P, M, st, K);
    const c = finish3(P);
    return { c, ax: s.ax + 1, ay: s.ay + 1, w: c.width, h: c.height, k: 1 };
  }

  const IP = V.InteriorProps = V.InteriorProps || {};
  Object.assign(IP, { SPRITES: S, M3, kit, PIPES, NEEDLE_TIERS: Object.keys(NEEDLES), YARN_MIX: MIX, solidOf, metaOf, paint3, list: () => Object.keys(S) });
  // (registry v2) caps and the colour regions (the materials a painter reads, recorded over every state)
  IP.metaV2 = function (name) {
    const m = Object.assign(metaOf(name), { caps: { scale: "nn", pal: true }, remodel: true });
    if (I.defineRegions && I.recorder) I.defineRegions(m, () => { const rec = {}, s = S[name], M = I.recorder(M3, rec); for (const st of s.states.slice(0, 6)) { const P = canvas3(s.w, s.h); s.paint(P, M, st, kit(P, M)); } return rec; });
    return m;
  };
  if (I.addPalette) I.addPalette(M3);
  if (root.document) for (const name of Object.keys(S)) I.register("3d", name, (state, sty, rot, po) => paint3(name, state, po && po.ramps), IP.metaV2(name));
  // (the 2D file registers its own once both are here, whichever loads first)
  if (typeof IP.wire2d === "function") IP.wire2d();
})(typeof window !== "undefined" ? window : globalThis);
