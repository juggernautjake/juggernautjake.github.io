// The furniture library, part A: TABLES AND SEATING (tools/furniture-library.md), every piece from all four sides.
//
// Each piece is built ONCE as a little 3D model (boxes, turned cylinders, rods, bent tubes, cushions) in world px, and
// painted for any rotation by turning the model and projecting it the way the house is drawn: the yard's 3/4 view, x across,
// the floor's depth y straight up the screen 1:1, heights z up the screen 1:1 (screen = (x, y − z)); nearer = larger y + z.
// So the N view is the very same chair seen from behind, and E / W are its true sides (lit from the upper left in every
// rotation: W is painted, not mirrored). The pixels go through the interior kit (art3d/interior3d.js, Village.Interior.kit):
// its look (3D: 4-tone ramps, a checker dither where tones meet, wood grain streaks; 2D: flat snapped tones, ×0.6), its
// palette (MAT: pine, walnut, the cottage's woods, brass, lace…), its ink (a 1 px outline round every piece, and inner lines
// wherever a nearer part stands in front of a farther one).
//
//   Village.Interior.get(style, name, state, rot) → { c, ax, ay, w, h, solid (this rot), anchor { x, y } (= ax, ay), … meta }
//   meta (per piece, the contract): { cat: "table" | "seating", label, group, rots: ["S","E","N","W"], states, era: "1890s",
//     foot: { w, d } (world px at rot S; E/W swap them), against: "wall" | "free", mount: "floor", interact,
//     seat:    { S: { x, y, z }, E, N, W }   the sitter's hips, world px from the anchor (x right, y toward the camera so
//              negative = back, z up) — per rotation; multi-seat pieces also have seats: { S: [{x,y,z}, …], … }
//     surface: { z, S: { x0, y0, x1, y1 }, E, N, W }   the top (things / the cat sit there), per rotation
//     places:  { S: [{ x, y, rot }], … }   (tables) where the chairs go: the CENTRE of the chair's footprint (world px
//              from the table's anchor; the chair's own anchor is that + (0, its rotated depth / 2)) and the rot it faces
//     size: { w, h } (world px of the S sprite) }
//   Anchor (every rot): the middle of the footprint's front edge on the floor (as every interior sprite).
//   Village.FurnSeat = { DEFS, FABRICS, paint(name, state, rot, look, opt) → { c, ax, ay, … } (uncached; opt.fabric: a
//     ramp [light, base, shadow, deep] to recolour the upholstery with any colour), names() }
//
// Families: the KITCHEN set in scrubbed pine with turned legs and rush seats (square table, work table on a barn-red
// base, ladder-backs, stool, bench, high chair); the DINING set in oak (long table, cushioned dining chairs, the Windsor);
// the PARLOUR in walnut (side tables, low table, hall table, card table, writing desk, piano bench, the upholstered pieces'
// feet and frames); the sewing table in cherry; the child's table and chair in milk-blue paint with pine tops.
// Scale (tools/house-interior.md §2): a chair seat ≈ 10 up, backs ≈ 22–24, table tops ≈ 16, Pip ≈ 30.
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

  const FS = V.FurnSeat = V.FurnSeat || {};
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, floor = Math.floor, sqrt = Math.sqrt;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

  // ---------------------------------------------------------------------------------------------- extra ramps
  // (the kit's MAT has pine, walnut, the cottage woods, brass, lace, linen, blue, rose…; these fill in the rest. In the 2D
  //  look the look's own palette wins where it has the same name)
  const EXTRA = {
    oak: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"],          // the dining set (as the props' everyday furniture)
    cherry: ["#e0966c", "#bd7050", "#935238", "#623424"],       // the sewing table
    barnRed: ["#cc7c62", "#a85a46", "#7e4034", "#552a24"],      // the work table's painted base
    rush: ["#f2d890", "#d8b468", "#a88848", "#76602e"],         // rush seats
    baize: ["#86b886", "#55905e", "#3c6c4a", "#26483a"],        // the card table's cloth
    check: ["#f07a7a", "#c84a4a", "#9a3236", "#6a2026"],        // the red-checked cloth
    china: ["#ffffff", "#eef2f8", "#c8d0e0", "#8a96b0"],
    card: ["#fffdf6", "#f4ecd8", "#d8ccb0", "#a89a7a"],
    spool: [["#f08a8a", "#d05a5a", "#a03c40", "#6a2830"], ["#9ac0f0", "#6a92d0", "#4a6aa8", "#2f4a78"], ["#f8dc80", "#e0b450", "#b08432", "#76561e"], ["#a8d890", "#78b064", "#548a4a", "#36603a"]],
  };
  // upholstery: GrandPip's old red velvet first; the rest for recolouring (Village.FurnSeat.FABRICS)
  const FABRICS = {
    red: ["#d07888", "#a84a5a", "#8a3a4a", "#5e2434"],
    green: ["#a8d890", "#78b064", "#548a4a", "#36603a"],
    blue: ["#9ab8e8", "#6a8ac8", "#4e6aa0", "#36497a"],
    mustard: ["#f6d478", "#dcae4a", "#b08432", "#76561e"],
    plum: ["#c890c0", "#a06a9a", "#7a4c78", "#523252"],
    rose: ["#fde0e6", "#eeaabc", "#cc7c94", "#94506a"],
    brown: ["#c08458", "#9a6038", "#704024", "#4a2816"],         // horsehair leather
  };
  FS.FABRICS = FABRICS;
  function palette(look) { return Object.assign({}, EXTRA, look.pal); }

  // ---------------------------------------------------------------------------------------------- the rotations
  // rot = where the piece's FRONT faces, any of the 8 (S, SE, E, NE, N, NW, W, SW; the registry v2's turn in
  // art3d/interior3d.js). Models are built facing S (front = +y); turning maps model (x, y) → world (x, y). A diagonal is the
  // same model turned 45° (a real view: the light stays upper left, never a mirror). The footprint of a turned piece is the
  // box round the turned footprint (meta / out: solid = that box, solidPoly = the true turned corners).
  const ROT4 = { S: (x, y) => [x, y], E: (x, y) => [y, -x], N: (x, y) => [-x, -y], W: (x, y) => [-y, x] };
  const ROTS = I.ROTS8 || ["S", "E", "N", "W"];
  const turnOf = (rot) => (I.turn ? I.turn(rot) : { f: ROT4[rot] || ROT4.S, diag: false });
  const DIRV = { S: [0, 1], E: [1, 0], N: [0, -1], W: [-1, 0] };
  const dirName = (x, y) => (abs(x) > abs(y) ? (x > 0 ? "E" : "W") : (y > 0 ? "S" : "N"));
  const turnDir = (d, rot) => { if (I.dirAt) return I.dirAt(d, rot); const v = (ROT4[rot] || ROT4.S)(DIRV[d][0], DIRV[d][1]); return dirName(v[0], v[1]); };
  const footOf = (D, rot, F) => { const f = F || D.foot; return I.footAt ? I.footAt(f, rot) : rot === "E" || rot === "W" ? { w: f.d, d: f.w } : { w: f.w, d: f.d }; };
  // a model point → world px from the anchor (the middle of the rotated footprint's front edge)
  function toAnchor(D, rot, x, y, z, F) { const f = footOf(D, rot, F), p = turnOf(rot).f(x, y); return { x: r2(p[0]), y: r2(p[1] - f.d / 2), z: r2(z) }; }
  const r2 = (v) => Math.round(v * 100) / 100 + 0;

  // ---------------------------------------------------------------------------------------------- parametric size
  // params { w, d, h } (tables and benches: D.params gives each one's default and range). Every part either STRETCHES
  // along an axis (tops, aprons, rails, stretchers, legs standing on the floor) or MOVES with the edge / the spot it
  // belongs to (legs, feet, knobs, plates), so turned legs stay round and a long table is a long table, not a stretched one.
  function paramsOf(D, p) {
    if (!p || !D.params) return null;
    const g = (k) => { const q = D.params[k]; if (!q || p[k] == null || !isFinite(+p[k])) return 1; return Math.max(q.min, Math.min(q.max, +p[k])) / q.def; };
    const sx = g("w"), sy = g("d"), sz = g("h");
    if (sx === 1 && sy === 1 && sz === 1) return null;
    return { sx, sy, sz, foot: { w: r2(D.foot.w * sx), d: r2(D.foot.d * sy) }, H: D.params.h ? D.params.h.def : 20 };
  }
  function partBox(p) {
    if (p.k === "box") return [p.x0, p.y0, p.z0, p.x1, p.y1, p.z1];
    if (p.k === "ell") return [p.cx - p.rx, p.cy - p.ry, p.cz - p.rz, p.cx + p.rx, p.cy + p.ry, p.cz + p.rz];
    if (p.k === "cyl") { const o0 = p.off ? p.off(0) : [0, 0], o1 = p.off ? p.off(1) : [0, 0]; return [p.cx - p.r + Math.min(o0[0], o1[0]), p.cy - p.r + Math.min(o0[1], o1[1]), p.z0, p.cx + p.r + Math.max(o0[0], o1[0]), p.cy + p.r + Math.max(o0[1], o1[1]), p.z1]; }
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], r = Math.max(p.rl, p.rn);
    for (let i = 0; i <= 16; i++) { const q = p.f(i / 16); for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], q[a] - r); b[a + 3] = Math.max(b[a + 3], q[a] + r); } }
    return b;
  }
  // one axis of one part: "s" (stretch ×s) or a move by d
  function axisMap(lo, hi, half, s, zAxis) {
    if (s === 1) return null;
    const ext = hi - lo;
    if (zAxis) return lo < 0.6 || ext >= 0.25 * half ? { m: "s", s } : { m: "t", d: lo * (s - 1) };
    if (lo < -0.01 && hi > 0.01 && ext >= 0.5 * half) return { m: "s", s };
    if (hi > half - 2.6 || lo < -half + 2.6) return { m: "t", d: (hi > -lo ? hi : lo) * (s - 1) };
    return { m: "t", d: ((lo + hi) / 2) * (s - 1) };
  }
  function partMaps(parts, D, P) {
    for (const p of parts) {
      const b = partBox(p), mx = axisMap(b[0], b[3], D.foot.w / 2, P.sx), my = axisMap(b[1], b[4], D.foot.d / 2, P.sy), mz = axisMap(b[2], b[5], P.H, P.sz, true);
      p.T = { mx, my, mz, f: Math.max(mx && mx.m === "s" ? mx.s : 1, my && my.m === "s" ? my.s : 1, mz && mz.m === "s" ? mz.s : 1) };
    }
  }
  const mapV = (m, v) => (!m ? v : m.m === "s" ? v * m.s : v + m.d);
  const mapN = (m, n) => (m && m.m === "s" ? n / m.s : n);

  // ---------------------------------------------------------------------------------------------- the model kit
  // parts: box (axis-aligned), cyl (vertical, turned: prof(t) radius × along its height, off(t) a splay), tube (any bent
  // path with an elliptical section: rails, bows, rockers, sticks), ell (an ellipsoid / rounded cushion: pw 2 = egg, 4–8 =
  // a plump box). Every part: R (a ramp), a (its base light, 0.5), grain ("x" | "y" | "z" | "t" along a tube), seed,
  // tex(face, x, y, z) → a light delta | "#colour" | [ramp, delta] | false (cut the surface away there: shaped splats,
  // scallops, cut-outs), pop (gets an ink line round it even lying flat on a surface: cards, dishes), hinge { ang, py, pz }
  // (turned about the x axis at (py, pz): lids).
  function kitFor(parts) {
    const add = (q, o) => { Object.assign(q, o || {}); if (q.a == null) q.a = 0.5; q.id = parts.length; parts.push(q); return q; };
    const A = {
      box(x0, y0, z0, x1, y1, z1, R, o) { return add({ k: "box", x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1), R }, o); },
      cyl(cx, cy, z0, z1, r, R, o) { return add({ k: "cyl", cx, cy, z0, z1, r, R }, o); },
      ell(cx, cy, cz, rx, ry, rz, R, o) { return add({ k: "ell", cx, cy, cz, rx, ry, rz, pw: 2, R }, o); },
      tube(f, rl, rn, R, o) { return add({ k: "tube", f, rl, rn, R }, o); },
      stick(p0, p1, r, R, o) { return A.tube((t) => [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t], r, r, R, o); },
      rodX(x0, x1, y, z, r, R, o) { return A.stick([x0, y, z], [x1, y, z], r, R, Object.assign({ grain: "t" }, o)); },
      rodY(y0, y1, x, z, r, R, o) { return A.stick([x, y0, z], [x, y1, z], r, R, Object.assign({ grain: "t" }, o)); },
      tilt: null,
    };
    return A;
  }
  const cnt = (len, s) => Math.max(1, Math.ceil(len / s));
  function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  // samplers: emit(x, y, z, nx, ny, nz, face, al, ac) on the part's surface every ≤ s world px (al / ac: along / across
  // the grain-ish surface coords)
  function sampleBox(p, s, E) {
    const { x0, y0, z0, x1, y1, z1 } = p, nx = cnt(x1 - x0, s), ny = cnt(y1 - y0, s), nz = cnt(z1 - z0, s);
    const X = (i) => x0 + (x1 - x0) * (i + 0.5) / nx, Y = (j) => y0 + (y1 - y0) * (j + 0.5) / ny, Z = (l) => z0 + (z1 - z0) * (l + 0.5) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) E(X(i), Y(j), z1, 0, 0, 1, "top");
    if (p.bottom) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) E(X(i), Y(j), z0, 0, 0, -1, "bottom");
    for (let i = 0; i < nx; i++) for (let l = 0; l < nz; l++) { E(X(i), y1, Z(l), 0, 1, 0, "front"); E(X(i), y0, Z(l), 0, -1, 0, "back"); }
    for (let j = 0; j < ny; j++) for (let l = 0; l < nz; l++) { E(x0, Y(j), Z(l), -1, 0, 0, "left"); E(x1, Y(j), Z(l), 1, 0, 0, "right"); }
  }
  function sampleCyl(p, s, E) {
    const { cx, cy, z0, z1, r } = p, H = z1 - z0, nz = cnt(H, s), prof = p.prof || (() => 1), off = p.off || (() => [0, 0]);
    for (let l = 0; l < nz; l++) {
      const t = (l + 0.5) / nz, z = z0 + H * t, rr = r * prof(t), o = off(t), e = 0.02;
      const slope = (r * prof(Math.min(1, t + e)) - r * prof(Math.max(0, t - e))) / (2 * e * H || 1);
      const na = Math.max(8, Math.ceil(2 * PI * rr / s)), nl = sqrt(1 + slope * slope);
      for (let m = 0; m < na; m++) { const th = 2 * PI * (m + 0.5) / na, c = cos(th), sn = sin(th); E(cx + o[0] + rr * c, cy + o[1] + rr * sn, z, c / nl, sn / nl, -slope / nl, "side", z, th * rr); }
    }
    if (p.cap !== false) {
      const rt = r * prof(1), o = off(1), n = cnt(2 * rt, s);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const u = -rt + 2 * rt * (i + 0.5) / n, v = -rt + 2 * rt * (j + 0.5) / n; if (u * u + v * v <= rt * rt) E(cx + o[0] + u, cy + o[1] + v, z1, 0, 0, 1, "top", u, v); }
      if (n === 1) E(cx + o[0], cy + o[1], z1, 0, 0, 1, "top", 0, 0);
    }
  }
  function sampleTube(p, s, E) {
    const f = p.f, N = 48, pts = [], len = [0];
    for (let i = 0; i <= N; i++) pts.push(f(i / N));
    for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    const L = len[N], n = cnt(L, s), prof = p.prof || (() => 1);
    const tAt = (d) => { let i = 1; while (i < N && len[i] < d) i++; const a = len[i - 1], b = len[i]; return (i - 1 + (b > a ? (d - a) / (b - a) : 0)) / N; };
    const frame = (t) => {
      const e = 0.5 / N, A0 = f(Math.max(0, t - e)), A1 = f(Math.min(1, t + e)), T = norm3([A1[0] - A0[0], A1[1] - A0[1], A1[2] - A0[2]]);
      let Lv = p.lat || (abs(T[2]) > 0.9 ? [1, 0, 0] : norm3(cross(T, [0, 0, 1])));
      const d = Lv[0] * T[0] + Lv[1] * T[1] + Lv[2] * T[2]; Lv = norm3([Lv[0] - d * T[0], Lv[1] - d * T[1], Lv[2] - d * T[2]]);
      return { T, Lv, Nv: cross(T, Lv) };
    };
    for (let i = 0; i < n; i++) {
      const dd = L * (i + 0.5) / n, t = tAt(dd), c = f(t), { Lv, Nv } = frame(t), rl = p.rl * prof(t), rn = p.rn * prof(t);
      const na = Math.max(6, Math.ceil(2 * PI * Math.max(rl, rn) / s));
      for (let m = 0; m < na; m++) {
        const ph = 2 * PI * (m + 0.5) / na, cp = cos(ph), sp = sin(ph);
        const nn = norm3([Lv[0] * cp / rl + Nv[0] * sp / rn, Lv[1] * cp / rl + Nv[1] * sp / rn, Lv[2] * cp / rl + Nv[2] * sp / rn]);
        E(c[0] + Lv[0] * rl * cp + Nv[0] * rn * sp, c[1] + Lv[1] * rl * cp + Nv[1] * rn * sp, c[2] + Lv[2] * rl * cp + Nv[2] * rn * sp, nn[0], nn[1], nn[2], "side", dd, ph * Math.max(rl, rn));
      }
    }
    if (p.caps !== false) for (const t of [0, 1]) {
      const c = f(t), { T, Lv, Nv } = frame(t), sg = t ? 1 : -1, rl = p.rl * prof(t), rn = p.rn * prof(t), nu = cnt(2 * rl, s), nv = cnt(2 * rn, s);
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const u = -1 + 2 * (i + 0.5) / nu, v = -1 + 2 * (j + 0.5) / nv; if (u * u + v * v > 1 && nu * nv > 1) continue;
        E(c[0] + Lv[0] * rl * u + Nv[0] * rn * v, c[1] + Lv[1] * rl * u + Nv[1] * rn * v, c[2] + Lv[2] * rl * u + Nv[2] * rn * v, T[0] * sg, T[1] * sg, T[2] * sg, "end", u, v);
      }
    }
  }
  function sampleEll(p, s, E) {
    const { cx, cy, cz, rx, ry, rz } = p, pw = p.pw || 2, R3 = [rx, ry, rz];
    const sp = (v, e) => Math.sign(v) * Math.pow(abs(v), e);
    for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
      if (ax === 2 && sg < 0 && !p.bottom) continue;
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3, n1 = Math.ceil(2.6 * R3[a1] / s) + 1, n2 = Math.ceil(2.6 * R3[a2] / s) + 1;
      for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) {
        const q = [0, 0, 0]; q[ax] = sg; q[a1] = -1 + 2 * (i + 0.5) / n1; q[a2] = -1 + 2 * (j + 0.5) / n2;
        const F = Math.pow(abs(q[0]), pw) + Math.pow(abs(q[1]), pw) + Math.pow(abs(q[2]), pw), t = Math.pow(F, -1 / pw);
        const u = [q[0] * t, q[1] * t, q[2] * t];
        const g = norm3([sp(u[0], pw - 1) / rx, sp(u[1], pw - 1) / ry, sp(u[2], pw - 1) / rz]);
        E(cx + u[0] * rx, cy + u[1] * ry, cz + u[2] * rz, g[0], g[1], g[2], g[2] > 0.6 ? "top" : g[1] > 0.6 ? "front" : g[1] < -0.6 ? "back" : "side", 0, 0);
      }
    }
  }
  const SAMPLE = { box: sampleBox, cyl: sampleCyl, tube: sampleTube, ell: sampleEll };
  function rotX(v, ang, py, pz) { const c = cos(ang), s = sin(ang), dy = v[1] - py, dz = v[2] - pz; return [v[0], py + dy * c - dz * s, pz + dy * s + dz * c]; }

  // the wood grain (the kit's board(): 3D wavy streaks; 2D a few dashes); al along the grain, ac its pixel row across
  function grainA(look, al, ac, sd) {
    if (look.three) { const wave = sin(al * 0.23 + ac * 1.7 + sd) + sin(al * 0.071 + sd * 2); return abs(wave) < 0.18 ? -0.3 : wave > 1.35 ? 0.24 : 0; }
    return hash(floor(al / 5) + sd * 13, ac + sd) > 0.84 && floor(al) % 5 < 3 ? -0.3 : 0;
  }
  const AXI = { x: 0, y: 1, z: 2 };

  // ---------------------------------------------------------------------------------------------- the painter
  // opt: { fabric (a ramp: the upholstery), ramps { materialKey: ramp } (the registry's colour regions; "fab" = the
  // upholstery), params { w, d, h }, scale (the look's k already carries it; here it scales solid) }
  function paint(name, st, rot, look, opt) {
    const D = DEFS[name]; if (!D) return null;
    const K = I.kit, M0 = palette(look), M = opt && opt._rec && I.recorder ? I.recorder(M0, opt._rec) : M0, k = look.k, s = 0.42 / k, T0 = turnOf(rot), yaw = T0.f, P = paramsOf(D, opt && opt.params);
    if (opt && opt.ramps) for (const q of Object.keys(opt.ramps)) if (q !== "fab") M0[q] = opt.ramps[q];
    const parts = [], A = kitFor(parts);
    D.build(A, st, M, Object.assign({ fab: (opt && opt.ramps && opt.ramps.fab) || (opt && opt.fabric) || FABRICS[st] || FABRICS[D.fabric0 || "red"], look }, opt));
    if (P) partMaps(parts, D, P);
    const tilt = A.tilt;
    // splat every part's surface: project, keep what faces the camera
    const SX = [], SY = [], DP = [], AA = [], PP = [], RR = [], CC = [], UV = [];
    for (const p of parts) {
      const sd = p.seed ?? p.id * 3.7 + 1, gi = p.grain ? AXI[p.grain] : -1;
      const emit = (x, y, z, nx, ny, nz, face, al, ac) => {
        let a = p.a, R = p.R, C = null;
        if (p.tex) { const t = p.tex(face, x, y, z, nx, ny, nz); if (t === false) return; if (typeof t === "number") a += t; else if (typeof t === "string") C = t; else if (t && t[0]) { R = t[0]; a += t[1] || 0; } }
        if (p.grain && !C) {
          let g, c;
          if (p.grain === "t") { g = al; c = ac; }
          else { const v = [x, y, z], fa = face === "top" || face === "bottom" ? [0, 1] : face === "front" || face === "back" ? [0, 2] : face === "side" && p.k === "cyl" ? [-1, 2] : [1, 2]; g = gi >= 0 ? v[gi] : al; const o = fa[0] === gi ? fa[1] : fa[0]; c = o < 0 ? ac : v[o]; if (gi === 2 && p.k === "cyl") c = ac; }
          a += grainA(look, g * (p.gs || 1), floor(c * k * (p.gw || 1)), sd);
        }
        let P3 = [x, y, z], N3 = [nx, ny, nz];
        if (p.T) { const t = p.T; P3 = [mapV(t.mx, x), mapV(t.my, y), mapV(t.mz, z)]; N3 = norm3([mapN(t.mx, nx), mapN(t.my, ny), mapN(t.mz, nz)]); }
        if (p.hinge) { const h = p.hinge; P3 = rotX(P3, h.ang, h.py, h.pz); N3 = rotX(N3, h.ang, 0, 0); }
        if (tilt) { P3 = rotX(P3, tilt.ang, tilt.py, tilt.pz); N3 = rotX(N3, tilt.ang, 0, 0); }
        const w = yaw(P3[0], P3[1]), wn = yaw(N3[0], N3[1]);
        if (wn[1] + N3[2] <= 0.002) return;                                   // facing away (or edge-on)
        a += 0.32 * N3[2] - 0.3 * wn[0];
        if (P3[2] < 1.2 && p.ao !== false) a -= 0.1;                           // the foot in its own shadow
        SX.push(w[0]); SY.push(w[1] - P3[2]); DP.push(P3[2]); AA.push(a); PP.push(p.id); RR.push(R); CC.push(C);
        UV.push(R && R.tex && !C && V.TexMap ? V.TexMap.uv(R, x, y, z, nx, ny, nz, rot) : null);   // (TEX: shared/texmap.js)
      };
      SAMPLE[p.k](p, p.T ? s / p.T.f : s, emit);
    }
    // the canvas: the projected bounds (and the footprint, so the anchor is on it)
    const f = footOf(D, rot, P && P.foot);
    let x0 = -f.w / 2, x1 = f.w / 2, y0 = -f.d / 2, y1 = f.d / 2;
    for (let i = 0; i < SX.length; i++) { if (SX[i] < x0) x0 = SX[i]; if (SX[i] > x1) x1 = SX[i]; if (SY[i] < y0) y0 = SY[i]; if (SY[i] > y1) y1 = SY[i]; }
    const ox = floor(x0), oy = floor(y0);
    const B = K.buf(look, Math.ceil(x1) - ox + 1, Math.ceil(y1) - oy + 1), W = B.W, H = B.H, n = W * H;
    const Z = new Float32Array(n).fill(-1e9), PID = new Int16Array(n).fill(-1), AV = new Float32Array(n), RV = new Array(n), CV = new Array(n), UVp = new Array(n);
    for (let i = 0; i < SX.length; i++) {
      const X = B.P(SX[i] - ox), Y = B.P(SY[i] - oy); if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const j = Y * W + X, dq = B.wc(Y) + oy + 2 * DP[i]; if (dq > Z[j]) { Z[j] = dq; PID[j] = PP[i]; AV[j] = AA[i]; RV[j] = RR[i]; CV[j] = CC[i]; UVp[j] = UV[i]; }
    }
    // shade, ink the inner lines (a farther part next to a nearer one), then the outline round everything
    const ink = new Uint8Array(n), T = 1.1, Tb = 0.1 + 1 / k;   // (a row down on the same top is 1/k nearer)
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = Y * W + X, pi = PID[i]; if (pi < 0) continue;
      const me = parts[pi];
      if (Y > 0) { const u = i - W, pu = PID[u]; if (pu >= 0 && pu !== pi && Z[u] > Z[i] + 1.4 && !(me.grp != null && me.grp === parts[pu].grp)) AV[i] -= 0.16; }   // under an overhang
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if ((j === i - 1 && X === 0) || (j === i + 1 && X === W - 1) || j < 0 || j >= n) continue;
        const pj = PID[j]; if (pj < 0 || pj === pi) continue;
        const q = parts[pj]; if (me.grp != null && me.grp === q.grp) continue;
        if (Z[j] > Z[i] + (j === i + W ? Tb : T) || (q.pop && !me.pop && Z[j] > Z[i] - 0.6)) { ink[i] = 1; break; }
      }
    }
    for (let i = 0; i < n; i++) { if (PID[i] < 0) continue; const X = i % W, Y = (i / W) | 0; B.put(X, Y, ink[i] ? look.OUT : CV[i] || (UVp[i] ? V.TexMap.texel(RV[i], V.TexMap.idx(AV[i], X, Y, look.three), UVp[i][0], UVp[i][1], k, look.three) : B.tone(RV[i], AV[i], X, Y))); }
    for (let i = 0; i < n; i++) {
      if (PID[i] >= 0) continue; const X = i % W;
      if ((X > 0 && PID[i - 1] >= 0) || (X < W - 1 && PID[i + 1] >= 0) || (i >= W && PID[i - W] >= 0) || (i + W < n && PID[i + W] >= 0)) B.put(X, (i / W) | 0, look.OUT);
    }
    const ax = B.P(0 - ox), ay = B.P(f.d / 2 - oy);
    const sc = opt && opt.scale ? opt.scale : 1, sol = { x0: (-f.w / 2) * sc, y0: -f.d * sc, x1: (f.w / 2) * sc, y1: 0 };
    const out = { c: B.canvas(), ax, ay, anchor: { x: ax, y: ay }, solid: sol, k };
    if (T0.diag && I.footPoly) out.solidPoly = I.footPoly(P ? P.foot : D.foot, rot).map(([x, y]) => [x * sc, y * sc]);
    if (P) {   // the meta of this size (the registry hands these back instead of the default size's)
      let zTop = 0; if (D.surface) for (const p of parts) { const b = partBox(p); if (abs(b[5] - D.surface.z) < 0.35) zTop = Math.max(zTop, mapV(p.T.mz, b[5])); }
      const m = metaOf(D, P, zTop || null), sg = (v) => (sc === 1 ? v : scaleDeep(v, sc));
      for (const q of ["foot", "seat", "seats", "surface", "places", "size"]) if (m[q]) out[q] = sg(m[q]);
    }
    return out;
  }
  const scaleDeep = (v, s) => (Array.isArray(v) ? v.map((q) => scaleDeep(q, s)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([q, w]) => [q, typeof w === "number" && q !== "rot" ? r2(w * s) : scaleDeep(w, s)])) : v);
  FS.paint = paint;

  // ---------------------------------------------------------------------------------------------- shared shapes
  // a turned leg: a square block at the top (where the apron joins), turned below (foot, ring, a long taper, a ring)
  const PROF = {
    leg: (t) => (t < 0.06 ? 0.85 : t < 0.13 ? 1.15 : t < 0.19 ? 0.8 : t < 0.66 ? 0.98 - (t - 0.19) * 0.4 : t < 0.74 ? 0.74 : t < 0.82 ? 1.15 : 0.9),
    spindle: (t) => 0.75 + 0.4 * sin(PI * Math.min(1, t * 1.25)),
    vase: (t) => (t < 0.12 ? 1.5 : t < 0.5 ? 1.0 + 0.55 * sin(PI * (t - 0.12) / 0.38) : t < 0.82 ? 0.72 : t < 0.9 ? 1.25 : 0.95),
    taper: (t) => 0.65 + 0.35 * t,
    bun: (t) => 0.75 + 0.45 * sin(PI * t),
  };
  function turnedLeg(A, x, y, z0, z1, r, R, o) {
    o = o || {}; const blk = o.block ?? Math.min(4, (z1 - z0) * 0.3);
    if (blk > 0) A.box(x - r, y - r, z1 - blk, x + r, y + r, z1, R, { grain: "z", seed: x * 3 + y, grp: o.grp });
    A.cyl(x, y, z0, z1 - blk, r * 0.92, R, { grain: "z", prof: o.prof || PROF.leg, cap: blk <= 0, grp: o.grp, off: o.off });
  }
  // a plain apron (four rails under a top) inset by `ins`, from z0 to z1; frontTex: the front rail's face (drawers)
  function apron(A, w, d, ins, z0, z1, R, o) {
    o = o || {}; const t = o.t ?? 0.8, x = w / 2 - ins, y = d / 2 - ins;
    A.box(-x, y - t, z0, x, y, z1, R, { grain: "x", tex: o.front, seed: 11 });
    A.box(-x, -y, z0, x, -y + t, z1, R, { grain: "x", tex: o.back, seed: 12 });
    A.box(-x, -y, z0, -x + t, y, z1, R, { grain: "y", tex: o.left, seed: 13 });
    A.box(x - t, -y, z0, x, y, z1, R, { grain: "y", tex: o.right, seed: 14 });
  }
  // a drawer drawn on a face: an inset outline and a brass knob part (cx, z: the drawer's centre on the face at y = yf)
  function drawerTex(cx, cz, hw, hh, base) { return (f, x, y, z) => { if (f !== "front") return base ? base(f, x, y, z) : 0; const dx = abs(x - cx), dz = abs(z - cz); if (dx < hw && dz < hh) { if (dx > hw - 0.6 || dz > hh - 0.6) return -0.42; return 0.04; } return base ? base(f, x, y, z) : 0; }; }
  function knob(A, x, y, z, M, r) { A.ell(x, y + (r || 0.8) * 0.6, z, r || 0.8, r || 0.8, r || 0.8, M.brass, { a: 0.55, pop: true }); }
  // tufted upholstery: buttons sunk in a diamond grid (on a face spanned by u, v)
  function tuft(u, v, sp) { const iu = Math.round(u / sp), off = (iu & 1) ? sp / 2 : 0, iv = Math.round((v - off) / sp); const du = u - iu * sp, dv = v - off - iv * sp; return du * du + dv * dv < 0.55 ? -0.36 : du * du + dv * dv < 1.6 ? -0.06 : 0; }
  // a rush seat: four woven triangles, the strands running along each edge; the edge rolls round the rails
  function rushTex(w, d) { return (f, x, y, z) => { if (f === "top") { const ux = abs(x) / (w / 2), uy = abs(y) / (d / 2), v = ux > uy ? abs(x) : abs(y); return abs(ux - uy) < 0.07 ? -0.32 : floor(v * 1.4) % 2 ? -0.13 : 0.05; } return floor((f === "front" || f === "back" ? x : y) * 1.4 + z * 0.7) % 2 ? -0.12 : 0.04; }; }
  // gingham / check cloth
  const checkAt = (u, v, sz) => ((floor(u / sz) + floor(v / sz)) & 1);
  function gingham(R) { return (f, x, y, z) => { const u = f === "top" || f === "front" || f === "back" ? x : y, v = f === "top" ? y : z, c = (floor(u / 2 + 40) & 1) + (floor(v / 2 + 40) & 1); return c === 0 ? "#fff4ee" : [R, c === 2 ? -0.14 : 0.14]; }; }

  // ---------------------------------------------------------------------------------------------- the catalogue
  const DEFS = {};
  FS.DEFS = DEFS;
  function def(name, meta, build) { DEFS[name] = Object.assign({ name, build, states: ["default"] }, meta); }
  FS.names = () => Object.keys(DEFS);

  // =========================================================================================== TABLES
  // ---- the parlour (walnut) --------------------------------------------------------------------
  // a little round tilt-top on a turned pedestal and three cabriole feet (by an armchair, under a lamp)
  def("table_side_round", { cat: "table", label: "Round side table (walnut tripod)", foot: { w: 14, d: 14 }, states: ["bare", "doily"], against: "free", surface: { z: 16.4, x0: -6.8, y0: -6.8, x1: 6.8, y1: 6.8 } }, (A, st, M) => {
    const R = M.walnut;
    A.cyl(0, 0, 15, 16.4, 6.8, R, { grain: "x", a: 0.52, seed: 4 });
    A.cyl(0, 0, 13.6, 15, 2.4, R, { a: 0.42 });                                                        // the block under the top
    A.cyl(0, 0, 3, 13.6, 1.25, R, { prof: PROF.vase, grain: "z" });
    for (const an of [PI / 2, PI / 2 + 2 * PI / 3, PI / 2 + 4 * PI / 3]) {                             // three feet, one to the front
      const c = cos(an), s = sin(an);
      A.tube((t) => { const r = 1 + t * 5.6, z = 3.6 - 3.0 * sin(Math.min(1, t * 1.15) * PI / 2) + (t > 0.85 ? (t - 0.85) * 2 : 0); return [c * r, s * r, z]; }, 0.75, 0.9, R, { lat: [0, 0, 1], grain: "t", prof: (t) => 1.1 - t * 0.35 });
    }
    if (st === "doily") A.cyl(0, 0, 16.4, 16.6, 4.6, M.lace, { a: 0.38, tex: (f, x, y) => { const r = Math.hypot(x, y), an = Math.atan2(y, x); if (r > 3.9 + 0.6 * cos(an * 10)) return false; return (floor(r * 1.5) % 2 ? -0.18 : 0); } });
  });
  // a square lamp table: a drawer in its apron (the front only), turned legs, a shelf low down
  def("table_side_square", { cat: "table", label: "Square side table (walnut, a drawer)", foot: { w: 13, d: 13 }, states: ["bare", "doily"], against: "free", surface: { z: 16.4, x0: -6.5, y0: -6.5, x1: 6.5, y1: 6.5 } }, (A, st, M) => {
    const R = M.walnut;
    A.box(-6.5, -6.5, 15, 6.5, 6.5, 16.4, R, { grain: "x", seed: 2 });
    apron(A, 13, 13, 1, 12, 15, R, { front: drawerTex(0, 13.5, 3.6, 1.1) });
    knob(A, 0, 5.5, 13.5, M, 0.6);
    for (const [x, y] of [[-4.8, -4.8], [4.8, -4.8], [-4.8, 4.8], [4.8, 4.8]]) turnedLeg(A, x, y, 0, 15, 0.95, R, { block: 3 });
    A.box(-4.6, -4.6, 3.6, 4.6, 4.6, 4.4, R, { grain: "x", seed: 7 });                                 // the shelf
    if (st === "doily") A.box(-3.6, -3.6, 16.4, 3.6, 3.6, 16.55, M.lace, { a: 0.38, tex: (f, x, y) => (abs(x) > 3 + 0.5 * cos(y * 3) || abs(y) > 3 + 0.5 * cos(x * 3) ? false : floor((abs(x) + abs(y)) * 1.4) % 2 ? -0.18 : 0) });
  });
  // the nightstand: a drawer (pulled open: the inside, a candle stub, a letter), an open shelf below, a gallery rail
  def("table_nightstand", { cat: "table", label: "Nightstand (walnut, drawer and shelf)", foot: { w: 14, d: 12 }, states: ["closed", "open"], against: "wall", surface: { z: 19.2, x0: -7, y0: -6, x1: 7, y1: 6 } }, (A, st, M) => {
    const R = M.walnut;
    A.box(-7, -6, 18, 7, 6, 19.2, R, { grain: "x", seed: 6 });
    A.box(-6.4, -5.8, 19.2, 6.4, -5, 21.5, R, { grain: "x", seed: 8, tex: (f, x, y, z) => (z > 20.6 && abs(x) > 5.2 ? false : 0) });  // the back gallery
    A.box(-6, -5, 6, 6, 5, 18, R, { grain: "z", seed: 9, tex: (f, x, y, z) => (f === "front" && z > 13.5 ? (abs(z - 15.7) > 1.6 || abs(x) > 4.9 ? (abs(z - 15.7) < 2.2 && abs(x) < 5.5 ? -0.42 : 0) : 0.04) : f === "front" && z < 12.8 ? (z > 7 && abs(x) < 5 ? "#3a2420" : 0) : 0) });
    if (st === "open") {
      A.box(-4.8, 5, 13.8, 4.8, 9, 17.6, R, { grain: "x", seed: 10, tex: (f, x, y, z) => (f === "top" && abs(x) < 4.1 && y < 8.3 ? "#3a2420" : 0) });
      A.box(-3, 5.6, 17.6, 0.5, 7.6, 17.7, M.paper, { a: 0.38, pop: true });
      A.cyl(2.4, 6.6, 17.6, 18.8, 0.6, M.cream, { a: 0.6 });
      knob(A, 0, 9, 15.7, M, 0.6);
    } else knob(A, 0, 5, 15.7, M, 0.6);
    for (const [x, y] of [[-6, -5], [6, -5], [-6, 5], [6, 5]]) A.box(x - 1, y - 1, 0, x + 1, y + 1, 18, R, { grain: "z", seed: x + y * 2, grp: 1 });
    A.box(-6, -5, 1.5, 6, 5, 2.4, R, { grain: "x", seed: 15 });
  });
  // the low table (in front of the settee): long, low, turned legs, a stretcher; "runner": a crocheted runner
  def("table_low", { cat: "table", label: "Low table (walnut)", foot: { w: 30, d: 14 }, states: ["bare", "runner"], against: "free", surface: { z: 9.4, x0: -15, y0: -7, x1: 15, y1: 7 } }, (A, st, M) => {
    const R = M.walnut;
    A.box(-15, -7, 8, 15, 7, 9.4, R, { grain: "x", seed: 3 });
    apron(A, 30, 14, 1.5, 6.2, 8, R);
    for (const [x, y] of [[-12.6, -4.6], [12.6, -4.6], [-12.6, 4.6], [12.6, 4.6]]) turnedLeg(A, x, y, 0, 8, 1.05, R, { block: 1.8, prof: PROF.bun });
    A.rodX(-12.6, 12.6, 0, 2.4, 0.6, R);
    A.rodY(-4.6, 4.6, -12.6, 2.4, 0.55, R); A.rodY(-4.6, 4.6, 12.6, 2.4, 0.55, R);
    if (st === "runner") A.box(-11, -3.5, 9.4, 11, 3.5, 9.55, M.lace, { a: 0.38, tex: (f, x, y) => (abs(x) > 10.2 && (floor(y * 1.2) & 1) ? false : (floor(x * 1.2) + floor(y * 1.2)) % 3 === 0 ? -0.2 : 0) });
  });
  // the hall table (console): narrow, against the wall, a scalloped apron, slender turned legs, a low shelf
  def("table_console", { cat: "table", label: "Hall table (walnut console)", foot: { w: 34, d: 10 }, states: ["bare", "runner"], against: "wall", surface: { z: 19.2, x0: -17, y0: -5, x1: 17, y1: 5 } }, (A, st, M) => {
    const R = M.walnut;
    A.box(-17, -5, 18, 17, 5, 19.2, R, { grain: "x", seed: 21 });
    const scal = (f, x, y, z) => (f === "front" || f === "back" ? (z < 15.2 + 1.2 * abs(sin(x * PI / 7.5)) ? false : 0) : 0);
    apron(A, 34, 10, 1.2, 14, 18, R, { front: (f, x, y, z) => { if (scal(f, x, y, z) === false) return false; return abs(x) < 4 && z > 15.4 && z < 17.4 ? (abs(x) > 3.4 || abs(z - 16.4) > 0.65 ? -0.4 : 0.05) : 0; } });
    knob(A, 0, 4, 16.4, M, 0.55);
    for (const [x, y] of [[-15, -3], [15, -3], [-15, 3], [15, 3]]) turnedLeg(A, x, y, 0, 18, 0.85, R, { block: 4 });
    A.box(-14.6, -2.8, 4, 14.6, 2.8, 4.8, R, { grain: "x", seed: 23 });
    if (st === "runner") A.box(-12, -3.8, 19.2, 12, 3.8, 19.35, M.lace, { a: 0.38, tex: (f, x, y) => (abs(x) > 11 && (floor(y * 1.3) & 1) ? false : (floor(x * 1.2) + floor(y * 1.2)) % 3 === 0 ? -0.2 : 0) });
  });
  // the card table: square, a green baize top in a walnut border, turned legs; "cards": a hand dealt, the cribbage board
  def("table_card", { cat: "table", label: "Card table (walnut, green baize)", foot: { w: 22, d: 22 }, states: ["bare", "cards"], against: "free", surface: { z: 16.2, x0: -11, y0: -11, x1: 11, y1: 11 }, places: [[0, 1, "N"], [0, -1, "S"], [-1, 0, "E"], [1, 0, "W"]] }, (A, st, M) => {
    const R = M.walnut;
    A.box(-11, -11, 15, 11, 11, 16.2, R, { grain: "x", seed: 31, tex: (f, x, y) => (f === "top" && abs(x) < 9.4 && abs(y) < 9.4 ? [M.baize, -0.05 + (abs(x) > 8.8 || abs(y) > 8.8 ? -0.25 : 0)] : 0) });
    apron(A, 22, 22, 1.4, 12.6, 15, R);
    for (const [x, y] of [[-8.8, -8.8], [8.8, -8.8], [-8.8, 8.8], [8.8, 8.8]]) turnedLeg(A, x, y, 0, 15, 1, R, { block: 2.6 });
    if (st === "cards") {
      for (const [cx, cy, rot] of [[0, 6.4, 0], [0, -6.4, 0], [-6.4, 0, 1], [6.4, 0, 1]]) for (let i = -1; i <= 1; i++) {
        const x = cx + (rot ? 0 : i * 1.8), y = cy + (rot ? i * 1.8 : 0), hw = rot ? 1.3 : 0.8, hd = rot ? 0.8 : 1.3;
        A.box(x - hw, y - hd, 16.2, x + hw, y + hd, 16.35, M.card, { a: 0.38, pop: true, tex: (f, xx, yy) => (abs(xx - x) < 0.3 && abs(yy - y) < 0.3 ? (i ? "#c84a4a" : "#2a2236") : 0) });
      }
      A.box(-3, -1, 16.2, 3, 1, 16.9, M.oak, { a: 0.55, pop: true, tex: (f, x) => (f === "top" && floor(x * 2) % 2 === 0 ? -0.35 : 0) });   // the cribbage board
      A.cyl(-1.2, 2.6, 16.2, 16.5, 1.1, M.card, { a: 0.38, pop: true });                                 // the deck
    }
  });
  // the writing desk: drawers in the apron, a gallery of pigeonholes along the back (letters in them); "writing": the
  // ledger open, an inkwell and a quill, a letter half written
  def("table_writing_desk", { cat: "table", label: "Writing desk (walnut, pigeonholes)", foot: { w: 36, d: 16 }, states: ["tidy", "writing"], against: "wall", interact: { label: "Write" }, surface: { z: 16.4, x0: -18, y0: -3, x1: 18, y1: 8 }, seat: { x: 0, y: 14, z: 10, rot: "N" } }, (A, st, M) => {
    const R = M.walnut;
    A.box(-18, -8, 15, 18, 8, 16.4, R, { grain: "x", seed: 41 });
    const dr = (f, x, y, z) => { if (f !== "front") return 0; for (const [cx, hw] of [[-11.5, 4], [0, 5.5], [11.5, 4]]) if (abs(x - cx) < hw && abs(z - 13.4) < 1.3) return abs(x - cx) > hw - 0.6 || abs(z - 13.4) > 0.75 ? -0.42 : 0.04; return 0; };
    apron(A, 36, 16, 1, 11.6, 15, R, { front: dr });
    for (const x of [-11.5, 0, 11.5]) knob(A, x, 7, 13.4, M, 0.55);
    for (const [x, y] of [[-16, -6], [16, -6], [-16, 6], [16, 6]]) turnedLeg(A, x, y, 0, 15, 1, R, { block: 3.4 });
    // the gallery: a case of pigeonholes, open to the front
    A.box(-16, -8, 16.4, 16, -3.4, 25.4, R, { grain: "x", seed: 43, tex: (f, x, y, z) => {
      if (f !== "front") return 0;
      const cx = ((x + 16) % 5.33), cz = z - 16.4;
      const shelf = cz < 0.8 || (cz > 4.1 && cz < 4.9) || cz > 8.2, wall = cx < 0.7;
      if (shelf || wall) return 0;
      const letter = (floor((x + 16) / 5.33) * 3 + (cz > 4.5 ? 1 : 0)) % 4 === 1;
      return letter && cz % 4.1 > 1.2 && cx > 1.4 && cx < 4.4 ? [M.paper, 0.12] : "#2e1c18";
    } });
    A.box(-16.6, -8.4, 25.4, 16.6, -3, 26.4, R, { grain: "x", seed: 44 });                           // its cornice
    if (st === "writing") {
      A.box(-6, -1.5, 16.4, 4, 4.5, 16.8, M.paper, { a: 0.38, pop: true, tex: (f, x, y) => (f === "top" && abs(x + 1) < 0.25 ? -0.3 : f === "top" && floor(y * 1.6) % 2 === 0 && abs(x + 1) > 1 ? -0.14 : 0) });   // the ledger, open
      A.box(6, 0, 16.4, 10, 5.4, 16.5, M.paper, { a: 0.38, pop: true, tex: (f, x, y) => (f === "top" && floor(y * 1.5) % 2 === 0 && x < 9.4 ? -0.18 : 0) });      // a letter
      A.cyl(12.6, 1, 16.4, 18, 1.1, M.soot, { a: 0.55, pop: true });                                    // the inkwell
      A.stick([12.4, 1, 18], [15.5, -1.2, 22.5], 0.35, M.lace, { a: 0.38, pop: true });                // the quill
    }
  });
  // the sewing table (cherry): a lift lid over little compartments, a drawer, and the pleated bag hung below for work in
  // hand; "open": the lid up, the spools and the pincushion inside
  def("table_sewing", { cat: "table", label: "Sewing table (cherry, a work bag)", foot: { w: 18, d: 12 }, states: ["closed", "open"], against: "wall", interact: { label: "Sew" }, surface: { z: 16.6, x0: -9, y0: -6, x1: 9, y1: 6 } }, (A, st, M) => {
    const R = M.cherry;
    A.box(-8.4, -5.4, 12, 8.4, 5.4, 15.2, R, { grain: "x", seed: 51, tex: drawerTex(0, 13.4, 5, 1.1) });   // the box
    knob(A, 0, 5.4, 13.4, M, 0.55);
    const lid = { grain: "x", seed: 52, bottom: true };
    if (st === "open") {
      lid.hinge = { ang: 1.75, py: -6, pz: 16.6 };
      A.box(-7.6, -4.8, 15.2, 7.6, 4.8, 15.4, R, { a: 0.3, tex: (f, x, y) => (f === "top" && (abs(x) < 0.4 || abs(x - 4) < 0.3 || abs(x + 4) < 0.3) ? 0.4 : f === "top" ? -0.1 : 0) });   // compartments
      M.spool.forEach((S, i) => A.cyl(-5.8 + i * 2.2, -1.5 + (i & 1) * 2.4, 15.4, 17, 0.85, S, { a: 0.55, pop: true }));
      A.ell(5.6, 0.5, 15.9, 1.6, 1.6, 1, FABRICS.red, { a: 0.55, pop: true, tex: (f, x, y) => (hash(floor(x * 2), floor(y * 2)) > 0.8 ? "#d8dce8" : 0) });   // the pincushion
    }
    A.box(-9, -6, 15.2, 9, 6, 16.6, R, lid);
    for (const [x, y] of [[-7.6, -4.6], [7.6, -4.6], [-7.6, 4.6], [7.6, 4.6]]) turnedLeg(A, x, y, 0, 12, 0.85, R, { block: 0, prof: PROF.taper });
    A.ell(0, 0, 9.4, 6.6, 4, 3.4, FABRICS.green, { a: 0.5, tex: (f, x) => (floor(x * 1.5 + 50) % 3 === 0 ? -0.18 : 0) });   // the bag
    A.box(-7.2, -4.2, 11.4, 7.2, 4.2, 12, R, { grain: "x" });
  });

  // ---- the kitchen (scrubbed pine) -------------------------------------------------------------
  // the square kitchen table (four places): a scrubbed pine top with breadboard ends, turned legs; "cloth": the
  // red-checked cloth
  def("table_kitchen", { cat: "table", label: "Square kitchen table (pine, 4 places)", foot: { w: 28, d: 28 }, states: ["bare", "cloth"], against: "free", surface: { z: 16.6, x0: -14, y0: -14, x1: 14, y1: 14 }, places: [[0, 1, "N"], [0, -1, "S"], [-1, 0, "E"], [1, 0, "W"]] }, (A, st, M) => {
    const R = M.pine;
    A.box(-14, -14, 15, 14, 14, 16.6, R, { grain: "x", seed: 61, tex: (f, x, y) => (f === "top" && (abs(abs(x) - 11.6) < 0.3 || floor(y + 14) % 7 === 6 && abs(x) < 11.4) ? -0.32 : 0) });
    apron(A, 28, 28, 1.6, 11.6, 15, R);
    for (const [x, y] of [[-11.4, -11.4], [11.4, -11.4], [-11.4, 11.4], [11.4, 11.4]]) turnedLeg(A, x, y, 0, 15, 1.3, R, { block: 3.6 });
    if (st === "cloth") clothOver(A, M, 28, 28, 16.6, 4.6);
  });
  // a cloth laid over a top (w × d at z), hanging `drop` down the sides
  function clothOver(A, M, w, d, z, drop, R, white) {
    R = R || M.check;
    const tex = white ? (f, x, y, zz) => (f !== "top" && zz < z - drop + 1.1 ? (floor((f === "front" || f === "back" ? x : y) * 1.3) % 2 ? false : -0.12) : f !== "top" && zz < z - drop + 1.6 ? -0.15 : 0) : gingham(R);
    A.box(-w / 2 - 0.6, -d / 2 - 0.6, z - drop, w / 2 + 0.6, d / 2 + 0.6, z + 0.15, white ? M.linen : R, { a: white ? 0.6 : 0.5, tex, pop: true, ao: false });
  }
  // the long dining table (oak): six turned legs, a heavy apron; "linen": the good white cloth with a lace edge; "set":
  // laid for eight, the candlesticks
  def("table_dining", { cat: "table", label: "Long dining table (oak, 6–8 places)", foot: { w: 64, d: 24 }, states: ["bare", "linen", "set"], against: "free", surface: { z: 16.8, x0: -32, y0: -12, x1: 32, y1: 12 }, places: [[-20, 1, "N"], [0, 1, "N"], [20, 1, "N"], [-20, -1, "S"], [0, -1, "S"], [20, -1, "S"], [-1, 0, "E"], [1, 0, "W"]] }, (A, st, M) => {
    const R = M.oak;
    A.box(-32, -12, 15.2, 32, 12, 16.8, R, { grain: "x", seed: 71, tex: (f, x, y) => (f === "top" && floor(y + 12) % 6 === 5 ? -0.3 : 0) });
    apron(A, 64, 24, 1.8, 11.4, 15.2, R);
    for (const [x, y] of [[-29.4, -9.4], [29.4, -9.4], [-29.4, 9.4], [29.4, 9.4], [0, -9.4], [0, 9.4]]) turnedLeg(A, x, y, 0, 15.2, 1.35, R, { block: 3.8 });
    if (st !== "bare") clothOver(A, M, 64, 24, 16.8, 4.2, M.linen, true);
    if (st === "set") {
      const z = 16.95;
      for (const [x, y] of [[-20, 7.5], [0, 7.5], [20, 7.5], [-20, -7.5], [0, -7.5], [20, -7.5], [-27, 0], [27, 0]]) {
        A.cyl(x, y, z, z + 0.3, 2.3, M.china, { a: 0.38, pop: true, tex: (f, xx, yy) => (Math.hypot(xx - x, yy - y) > 1.7 ? [M.blue, 0.05] : 0) });
        const sx = x + (abs(y) > 1 ? 3.2 : 0), sy = y + (abs(y) > 1 ? 0 : 3.2) * Math.sign(x);
        A.box(sx - 0.3, sy - 1.6, z, sx + 0.3, sy + 1.6, z + 0.2, M.iron || M.lace, { a: 0.38, pop: true });   // a fork
      }
      for (const x of [-9, 9]) { A.cyl(x, 0, z, z + 0.7, 1.4, M.brass, { a: 0.6, pop: true }); A.cyl(x, 0, z + 0.7, z + 3.4, 0.5, M.brass, { a: 0.6 }); A.cyl(x, 0, z + 3.4, z + 8, 0.55, M.cream, { a: 0.6 }); }
      A.ell(0, 0, z + 1.2, 3.4, 2.2, 1.4, M.china, { a: 0.38, pop: true, tex: (f, x, y, zz) => (zz > z + 1.6 ? "#e8a050" : 0) });   // a dish of something good
    }
  });
  // the big farmhouse work table: a thick three-board pine top worn by years of kneading, on a stout base painted barn
  // red; a drawer, a shelf below for crocks; "baking": flour, the dough, the rolling pin, a bowl
  def("table_work", { cat: "table", label: "Farmhouse work table (pine on barn red)", foot: { w: 56, d: 22 }, states: ["bare", "baking"], against: "free", surface: { z: 19, x0: -28, y0: -11, x1: 28, y1: 11 } }, (A, st, M) => {
    const R = M.pine, P = M.barnRed;
    A.box(-28, -11, 16.8, 28, 11, 19, R, { grain: "x", seed: 81, a: 0.52, tex: (f, x, y, z) => (f === "top" && (abs(y - 3.7) < 0.3 || abs(y + 3.7) < 0.3) ? -0.36 : f === "top" && hash(floor(x), floor(y)) > 0.93 ? -0.16 : 0) });
    const dr = (f, x, y, z) => (f === "front" && abs(x - 12) < 6 && abs(z - 14.4) < 1.5 ? (abs(x - 12) > 5.4 || abs(z - 14.4) > 0.9 ? -0.42 : 0.04) : (hash(floor(x * 1.3), floor(z * 1.3)) > 0.95 ? [R, -0.05] : 0));
    apron(A, 56, 22, 2.2, 12.6, 16.8, P, { front: dr, back: dr });
    knob(A, 12, 9.1, 14.4, M, 0.7);
    for (const [x, y] of [[-25, -8.4], [25, -8.4], [-25, 8.4], [25, 8.4]]) A.box(x - 1.6, y - 1.6, 0, x + 1.6, y + 1.6, 16.8, P, { grain: "z", seed: x + y, grp: 2, tex: (f, xx, yy, z) => (z < 1 && hash(floor(xx * 2), floor(yy * 2)) > 0.5 ? [R, -0.1] : 0) });
    A.box(-24, -8, 3.4, 24, 8, 4.8, R, { grain: "x", seed: 83 });                                      // the shelf
    for (const x of [-16, 10]) { A.cyl(x, -2, 4.8, 9.8, 2.6, M.cream || M.linen, { a: 0.38, tex: (f, xx, yy, z) => (z > 8.8 && z < 9.3 ? [M.blue, 0] : 0) }); }   // crocks
    if (st === "baking") {
      A.box(-18, -6, 19, 6, 7, 19.08, M.cream || M.linen, { a: 0.38, tex: (f, x, y) => (hash(floor(x * 1.5), floor(y * 1.5)) > 0.55 ? false : 0) });   // the flour
      A.ell(-8, 0.5, 19.9, 4.2, 3.2, 1.4, M.cream || M.linen, { a: 0.38, pop: true });                   // the dough
      A.rodX(-3, 6, 3.5, 19.8, 0.8, M.pine, { a: 0.55, pop: true }); A.rodX(-4.6, -3, 3.5, 19.8, 0.35, M.pine, { pop: true }); A.rodX(6, 7.6, 3.5, 19.8, 0.35, M.pine, { pop: true });
      A.cyl(17, -2, 19, 22.2, 3.6, M.cream || M.linen, { a: 0.38, pop: true, prof: (t) => 0.7 + 0.3 * t, tex: (f, x, y, z) => (f === "top" ? [M.walnut, -0.2] : z > 21.2 ? [M.blue, 0] : 0) });   // the mixing bowl
    }
  });
  // the child's table: little and sturdy, painted milk blue, a scrubbed pine top; "tea": a doll's tea set
  def("table_child", { cat: "table", label: "Child's table (painted, pine top)", foot: { w: 22, d: 16 }, states: ["bare", "tea"], against: "free", surface: { z: 10.6, x0: -11, y0: -8, x1: 11, y1: 8 }, places: [[0, 1, "N"], [0, -1, "S"], [-1, 0, "E"], [1, 0, "W"]] }, (A, st, M) => {
    const R = M.pine, P = M.milkBlue;
    A.box(-11, -8, 9.4, 11, 8, 10.6, R, { grain: "x", seed: 91 });
    apron(A, 22, 16, 1.4, 7.4, 9.4, P, { front: (f, x, y, z) => (abs(x) < 2.2 && abs(z - 8.4) < 0.7 ? [M.rose, 0.1] : 0) });   // a painted heart
    for (const [x, y] of [[-9, -6], [9, -6], [-9, 6], [9, 6]]) turnedLeg(A, x, y, 0, 9.4, 1.15, P, { block: 2, prof: PROF.bun });
    if (st === "tea") {
      A.ell(0, -1, 11.8, 1.8, 1.6, 1.3, M.china, { a: 0.38, pop: true, tex: (f, x, y, z) => (z > 12.4 ? [M.blue, 0] : 0) });   // the teapot
      A.stick([1.6, -1, 11.6], [3, -1, 12.6], 0.3, M.china, { pop: true });
      for (const [x, y] of [[-5, 4], [5, 4], [-5, -4], [5, -4]]) { A.cyl(x, y, 10.6, 10.8, 1.3, M.china, { a: 0.38, pop: true }); A.cyl(x, y, 10.8, 11.6, 0.7, M.china, { a: 0.5, pop: true, tex: (f) => (f === "top" ? [M.blue, -0.1] : 0) }); }
    }
  });

  // =========================================================================================== SEATING
  // ---- the kitchen set (pine, rush seats) ---------------------------------------------------------
  // the ladder-back chair: two tall back posts with turned finials, three arched slats, a rush seat, turned stretchers
  def("chair_ladderback", { cat: "seating", label: "Ladder-back chair (pine, rush seat)", foot: { w: 12, d: 11 }, against: "free", seat: { x: 0, y: 0.5, z: 10.2 } }, (A, st, M) => {
    const R = M.pine;
    for (const x of [-5, 5]) {
      A.cyl(x, 4.5, 0, 9.4, 0.85, R, { grain: "z", prof: (t) => (t > 0.86 ? 1.05 : 0.95) });           // the front legs
      A.cyl(x, -4.5, 0, 23.2, 0.95, R, { grain: "z", prof: (t) => (t > 0.97 ? 0.8 : 1) });              // the back posts
      A.ell(x, -4.5, 24, 0.95, 0.95, 1.05, R, { a: 0.58, grp: 10 + x });                                // finials
      A.rodY(-4.5, 4.5, x, 3.2, 0.45, R); A.rodY(-4.5, 4.5, x, 5.8, 0.45, R);
    }
    for (const z of [13.6, 17.2, 20.8]) A.tube((t) => [-4.6 + 9.2 * t, -4.3 - 0.6 * sin(PI * t), z + 0.4 * sin(PI * t)], 0.35, 1.05, R, { lat: [0, 1, 0], grain: "t" });   // the slats (bowed back)
    A.rodX(-5, 5, 4.5, 3.6, 0.5, R); A.rodX(-5, 5, -4.5, 4.6, 0.45, R);
    A.box(-5.6, -4.6, 9, 5.6, 5.2, 10.2, M.rush, { tex: rushTex(11.2, 9.8) });
  });
  // the stool: a tall kitchen stool, a round dished seat, four splayed legs, rungs
  def("seat_stool", { cat: "seating", label: "Kitchen stool (pine)", foot: { w: 11, d: 11 }, against: "free", seat: { x: 0, y: 0, z: 16 } }, (A, st, M) => {
    const R = M.pine;
    A.cyl(0, 0, 14.6, 16, 4.6, R, { grain: "x", seed: 5, tex: (f, x, y) => (f === "top" && Math.hypot(x, y) < 3.4 ? -0.08 : 0) });
    const leg = (cx, cy) => A.cyl(cx * 2.6, cy * 2.6, 0, 14.6, 0.75, R, { grain: "z", off: (t) => [cx * 2.6 * (1 - t), cy * 2.6 * (1 - t)], cap: false });
    leg(-1, -1); leg(1, -1); leg(-1, 1); leg(1, 1);
    const at = (c, z) => c * (2.6 + 2.6 * (1 - z / 14.6));
    for (const [z, ax] of [[5, "x"], [8, "y"]]) for (const sg of [-1, 1]) {
      if (ax === "x") A.rodX(at(-1, z), at(1, z), at(sg, z), z, 0.4, R); else A.rodY(at(-1, z), at(1, z), at(sg, z), z, 0.4, R);
    }
  });
  // the backless bench: a thick plank on two splayed board ends with a V-notch foot, an apron rail front and back
  def("seat_bench", { cat: "seating", label: "Bench (pine, backless)", foot: { w: 32, d: 8 }, against: "free", seat: { x: 0, y: 0, z: 10.5 }, seats: [[-9, 0, 10.5], [0, 0, 10.5], [9, 0, 10.5]] }, (A, st, M) => {
    const R = M.pine;
    A.box(-16, -4, 9, 16, 4, 10.5, R, { grain: "x", seed: 7 });
    for (const x of [-12, 12]) A.box(x - 0.8, -3.6, 0, x + 0.8, 3.6, 9, R, { grain: "z", seed: x, tex: (f, xx, y, z) => (z < 3.2 - abs(y) * 0.9 ? false : 0) });
    A.box(-13.4, 3, 7.4, 13.4, 3.6, 9, R, { grain: "x", seed: 9 }); A.box(-13.4, -3.6, 7.4, 13.4, -3, 9, R, { grain: "x", seed: 10 });
  });
  // the high chair: tall splayed legs, a footrest, little arms and a tray on the front (or the tray off)
  def("chair_high", { cat: "seating", label: "High chair (pine)", foot: { w: 13, d: 13 }, states: ["tray", "no_tray"], against: "free", seat: { x: 0, y: -0.5, z: 16.4 } }, (A, st, M) => {
    const R = M.pine;
    for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) A.cyl(cx * 4.2, cy * 4, 0, 15.6, 0.8, R, { grain: "z", off: (t) => [cx * 2.2 * (1 - t), cy * 2.3 * (1 - t)], cap: cy > 0 });
    for (const x of [-4.2, 4.2]) { A.cyl(x, -4, 15.6, 27, 0.85, R, { grain: "z" }); A.ell(x, -4, 27.6, 0.9, 0.9, 1, R, { a: 0.58 }); A.cyl(x, 4, 15.6, 20.4, 0.7, R, { grain: "z" }); A.rodY(-4, 4.6, x, 20.6, 0.55, R); }
    A.box(-4.6, -4.4, 15.6, 4.6, 4.4, 16.6, R, { grain: "x", seed: 3 });
    for (const z of [21.6, 25]) A.tube((t) => [-4.2 + 8.4 * t, -4.2 - 0.5 * sin(PI * t), z], 0.35, 1.1, R, { lat: [0, 1, 0], grain: "t" });
    A.box(-5.2, 4.4, 8.4, 5.2, 6.2, 9.2, R, { grain: "x", seed: 4 });                                    // the footrest
    for (const x of [-5.2, 5.2]) A.rodY(-5.4, 5.6, x, 4.6, 0.45, R);
    if (st === "tray") A.box(-6, 4.4, 20.6, 6, 9, 21.6, R, { grain: "x", seed: 6, tex: (f, x, y) => (f === "top" && (abs(x) > 5.2 || y > 8.2) ? 0.1 : f === "top" ? -0.06 : 0) });
  });
  // ---- the dining set (oak) --------------------------------------------------------------------
  // the dining chair: turned front legs, back posts, a shaped crest rail over a vase splat, a tie-on cushion (colours)
  def("chair_dining", { cat: "seating", label: "Dining chair (oak, tie-on cushion)", foot: { w: 12, d: 12 }, states: ["blue", "red", "green", "mustard"], fabric0: "blue", against: "free", seat: { x: 0, y: 0.5, z: 11 } }, (A, st, M, o) => {
    const R = M.oak;
    for (const x of [-5, 5]) { turnedLeg(A, x, 4.8, 0, 9.6, 0.95, R, { block: 1.6 }); A.cyl(x, -4.8, 0, 22.4, 0.95, R, { grain: "z" }); A.ell(x, -4.8, 22.8, 0.9, 0.9, 0.7, R, { a: 0.6, grp: 20 + x }); }
    A.box(-5.8, -5.6, 8.2, 5.8, 5.6, 9.6, R, { grain: "x", seed: 2 });                                     // the seat
    A.rodX(-5, 5, 4.8, 3, 0.45, R); for (const x of [-5, 5]) A.rodY(-4.8, 4.8, x, 2.4, 0.42, R);
    A.tube((t) => [-5 + 10 * t, -4.9, 20.2 + 1.2 * sin(PI * t)], 0.55, 1.15, R, { lat: [0, 1, 0], grain: "t" });   // the crest rail
    A.box(-2.2, -5.1, 9.6, 2.2, -4.5, 19.4, R, { grain: "z", seed: 3, tex: (f, x, y, z) => { const t = (z - 9.6) / 9.8, hw = 0.9 + 1.25 * sin(PI * Math.min(1, t * 1.15)) * (t < 0.9 ? 1 : 0.6); return abs(x) > hw ? false : 0; } });   // the vase splat
    A.ell(0, 0.4, 10.3, 5.6, 5.3, 0.95, o.fab, { pw: 5, tex: (f, x, y) => (abs(x) < 0.4 && abs(y - 0.4) < 0.4 ? -0.36 : f === "top" && (abs(abs(x) - 5.1) < 0.35 || abs(abs(y - 0.4) - 4.8) < 0.35) ? -0.1 : 0) });
    for (const x of [-4.6, 4.6]) A.stick([x, -4.4, 10.3], [x * 1.05, -4.9, 8.6], 0.35, o.fab, { a: 0.45 });   // the ties
  });
  // the Windsor: a saddled seat, splayed legs with an H-stretcher, a bent bow back with five spindles
  def("chair_windsor", { cat: "seating", label: "Windsor chair (oak, bow back)", foot: { w: 13, d: 12 }, against: "free", seat: { x: 0, y: 0.5, z: 10.6 } }, (A, st, M) => {
    const R = M.oak;
    A.ell(0, 0.2, 9.7, 6.3, 5.6, 0.95, R, { pw: 6, grain: "x", a: 0.5, tex: (f, x, y) => (f === "top" && Math.hypot(x / 4, (y - 0.6) / 3.2) < 1 ? -0.1 : 0) });
    for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) A.cyl(cx * 4.2, cy * 3.4, 0, 9, 0.75, R, { grain: "z", prof: PROF.spindle, off: (t) => [cx * 1.4 * (1 - t), cy * 1.4 * (1 - t)], cap: false });
    A.rodX(-5.2, 5.2, 0, 3.4, 0.45, R); for (const x of [-5.2, 5.2]) A.rodY(-4.4, 4.4, x, 3.4, 0.45, R);
    const bow = (t) => [-5.4 * cos(PI * t), -4.6 - 0.4 * sin(PI * t), 10.2 + 14 * Math.pow(sin(PI * t), 0.7)];
    A.tube(bow, 0.6, 0.7, R, { grain: "t" });
    for (const x of [-4, -2, 0, 2, 4]) { const t = Math.acos(-x / 5.4) / PI, b = bow(t); A.stick([x, -4.3, 10.4], [x, b[1], b[2] - 0.4], 0.32, R, { caps: false }); }   // five spindles, a pixel apart
  });
  // ---- the rocking chair (oak): spindle back with a shaped crest, arms, a gingham cushion, long rockers; "back" /
  // "forward": the rocking frames (the whole chair rolls on its rockers)
  def("chair_rocking", { cat: "seating", label: "Rocking chair (oak, rockers)", foot: { w: 14, d: 20 }, states: ["still", "back", "forward"], frames: 3, against: "free", seat: { x: 0, y: -0.5, z: 11.4 } }, (A, st, M) => {
    const R = M.oak;
    const rz = (y) => 0.9 + 0.032 * (y + 0.5) * (y + 0.5);
    for (const x of [-5.6, 5.6]) {
      A.tube((t) => { const y = -10 + 19.6 * t; return [x, y, rz(y)]; }, 0.6, 0.9, R, { lat: [1, 0, 0], grain: "t" });   // the rocker
      A.cyl(x, 4.4, rz(4.4), 16.2, 0.85, R, { grain: "z", prof: (t) => (t > 0.6 && t < 0.66 ? 1.2 : 0.95) });   // front post (up to the arm)
      A.stick([x, -4.6, rz(-4.6)], [x, -7.2, 28], 0.95, R, { grain: "t" });                                // back post, raked
      A.ell(x, -7.3, 28.6, 0.9, 0.9, 0.9, R, { a: 0.58 });
      A.tube((t) => [x * (1.06 + 0.04 * sin(PI * t)), -5.9 + 11.6 * t, 17.2 - 0.8 * t], 0.9, 0.5, R, { lat: [1, 0, 0], grain: "t" });   // the arm
      A.rodY(-4.6, 4.4, x, 5.2, 0.45, R);
    }
    A.box(-5.8, -5, 9.4, 5.8, 5.2, 10.4, R, { grain: "x", seed: 2 });
    A.rodX(-5.6, 5.6, 4.4, 5.6, 0.45, R);
    const back = (z) => -4.9 - (z - 10.4) * (2.6 / 17.6);
    A.tube((t) => [-5.6 + 11.2 * t, back(25.6) - 0.5 * sin(PI * t), 24.8 + 1.4 * sin(PI * t)], 0.55, 1.25, R, { lat: [0, 1, 0], grain: "t" });   // crest
    for (const x of [-3.3, -1.1, 1.1, 3.3]) A.stick([x, back(10.4), 10.4], [x, back(24.4), 24.4], 0.3, R, { caps: false });   // four spindles, a pixel apart
    A.ell(0, 0.2, 11, 5.6, 5.2, 0.9, M.blue, { pw: 5, tex: gingham(M.blue) });
    if (st === "back") A.tilt = { ang: 0.13, py: -0.5, pz: 16.5 };
    if (st === "forward") A.tilt = { ang: -0.1, py: -0.5, pz: 16.5 };
  });
  // ---- the upholstered parlour pieces (walnut feet, a fabric of your choice) ------------------------
  // GrandPip's armchair: a deep easy chair, rolled arms, a tufted back with a crocheted antimacassar, the seat worn soft,
  // brass nail heads, short turned walnut feet. States = the fabric (his old red velvet first); any colour: paint(…, { fabric })
  const FAB_STATES = ["red", "green", "blue", "mustard", "plum", "brown"];
  def("chair_armchair", { cat: "seating", label: "Armchair (GrandPip's, recolourable)", foot: { w: 20, d: 18 }, states: FAB_STATES, fabric0: "red", against: "free", seat: { x: 0, y: 1, z: 10.4 } }, (A, st, M, o) => {
    const F = o.fab, W = M.walnut;
    for (const [x, y] of [[-8.2, -7.2], [8.2, -7.2], [-8.2, 7.6], [8.2, 7.6]]) A.cyl(x, y, 0, 2.6, 0.9, W, { prof: PROF.bun });
    A.ell(0, 0.6, 5.6, 9.6, 8.6, 3.1, F, { pw: 6, tex: (f, x, y, z) => (f === "front" && abs(z - 3.4) < 0.4 && floor(x * 1.2) % 2 === 0 ? [M.brass, 0.15] : 0) });   // the seat box
    A.ell(0, 1.4, 9.5, 7, 6.6, 1.3, F, { pw: 5, a: 0.54, tex: (f, x, y) => (f === "top" && Math.hypot(x / 4, (y - 1) / 3) < 1 ? 0.1 : 0) });   // the cushion, worn paler
    A.ell(0, -6.3, 14.5, 8.4, 2.4, 9.6, F, { pw: 4.5, tex: (f, x, y, z) => (z > 19.5 && abs(x) < 4.2 && y > -6.6 && z < 23.8 - abs(x) * 0.3 ? (floor(x * 1.6) + floor(z * 1.6)) % 2 ? "#fffaf0" : "#efe4d0" : f === "front" ? tuft(x, z, 3.2) : 0) });
    for (const x of [-8.3, 8.3]) {
      A.ell(x, 0.4, 9.2, 1.8, 8.4, 4.6, F, { pw: 5, a: 0.48 });
      A.tube((t) => [x, -6 + 14.6 * t, 14.2], 2, 1.7, F, { lat: [1, 0, 0], tex: (f, xx, y, z) => (y > 7.4 && abs(z - 14.2) < 0.5 ? [M.brass, 0.1] : 0) });   // the rolled arm
    }
  });
  // the wing chair: a tall back with wings to keep off the draughts, scrolled arms, cabriole front legs
  def("chair_wing", { cat: "seating", label: "Wing chair (recolourable)", foot: { w: 20, d: 18 }, states: ["blue", "red", "green", "mustard", "plum", "brown"], fabric0: "blue", against: "free", seat: { x: 0, y: 1, z: 10.4 } }, (A, st, M, o) => {
    const F = o.fab, W = M.walnut;
    for (const x of [-7.6, 7.6]) { A.cyl(x, 7, 0, 4, 0.85, W, { grain: "z", off: (t) => [0, 0.9 * sin(PI * t * 0.8)], prof: (t) => (t < 0.12 ? 1.3 : 0.85 + 0.3 * t) }); A.cyl(x, -7, 0, 4, 0.8, W, { off: (t) => [0, -0.6 * (1 - t)] }); }
    A.ell(0, 0.4, 6.6, 9.2, 8.2, 2.8, F, { pw: 6, tex: (f, x, y, z) => (f === "front" && z < 4.6 ? -0.08 : 0) });
    A.ell(0, 1.4, 10, 6.8, 6.4, 1.2, F, { pw: 5, a: 0.54 });
    A.ell(0, -6.6, 17, 7.6, 2.2, 11.8, F, { pw: 5, tex: (f, x, y, z) => (z > 27.8 - abs(x) * 0.25 ? false : f === "front" && z > 11 ? tuft(x, z, 3.4) * 0.5 : 0) });
    for (const sg of [-1, 1]) {
      A.box(sg * 8.4 - 0.9, -6.8, 13, sg * 8.4 + 0.9, 1.2, 26, F, { tex: (f, x, y, z) => { const top = 26 - (y + 6.8) * 0.45 - Math.pow(Math.max(0, y + 0.5) * 0.8, 2); return z > top ? false : z < 13 + (y + 6.8) * 0.05 ? false : 0; } });   // the wing
      A.ell(sg * 8.2, 0.6, 9.6, 1.6, 7.6, 3.8, F, { pw: 5, a: 0.48 });
      A.tube((t) => [sg * 8.2, -5.8 + 13.8 * t, 13.4 + (t > 0.85 ? -1.5 * (t - 0.85) / 0.15 : 0)], 1.6, 1.4, F, { lat: [1, 0, 0] });
    }
  });
  // the settee (camel back): the parlour's best seat, a hump-backed back with a walnut crest, rolled arms, a long cushion,
  // a little rose pillow at one end, turned walnut feet
  def("seat_settee", { cat: "seating", label: "Settee (camel back, recolourable)", foot: { w: 44, d: 18 }, states: ["green", "red", "blue", "mustard", "plum", "rose"], fabric0: "green", against: "wall", seat: { x: 0, y: 1, z: 10.2 }, seats: [[-12, 1, 10.2], [0, 1, 10.2], [12, 1, 10.2]] }, (A, st, M, o) => {
    const F = o.fab, W = M.walnut, hump = (x) => 18.5 + 4 * Math.pow(cos(x / 19 * PI / 2), 2);
    for (const x of [-19.5, 0, 19.5]) for (const y of [-7, 7.4]) A.cyl(x, y, 0, 2.6, 0.9, W, { prof: PROF.bun });
    A.ell(0, 0.6, 5.6, 21.6, 8.6, 3, F, { pw: 7, tex: (f, x, y, z) => (f === "front" && abs(z - 3.3) < 0.45 && floor(x * 1.2) % 2 === 0 ? [M.brass, 0.15] : 0) });
    A.box(-19, -8.4, 6, 19, -5, 23, F, { tex: (f, x, y, z) => (z > hump(x) ? false : f === "front" ? tuft(x, z, 3.6) : 0) });
    A.tube((t) => { const x = -19 + 38 * t; return [x, -6.7, hump(x)]; }, 1.7, 1.1, F, { lat: [0, 1, 0], caps: false });
    A.tube((t) => { const x = -5 + 10 * t; return [x, -6.4, hump(x) + 1.2]; }, 0.7, 0.6, W, { lat: [0, 1, 0], grain: "t" });   // the carved crest
    A.ell(0, -5.9, hump(0) + 2, 1.3, 0.8, 1.1, W, { a: 0.6 });
    A.ell(0, 1.2, 9.3, 18.6, 6.6, 1.3, F, { pw: 6, a: 0.54, tex: (f, x) => (abs(x) < 0.35 ? -0.3 : 0) });
    for (const sg of [-1, 1]) { A.ell(sg * 20.4, 0.4, 9.2, 2, 8.4, 4.4, F, { pw: 5, a: 0.48 }); A.tube((t) => [sg * 20.4, -6.4 + 15 * t, 13.6], 2.1, 1.8, F, { lat: [1, 0, 0] }); }
    A.ell(-15.2, -3.4, 13.4, 2.8, 1.4, 2.8, M.rose, { pw: 3, a: 0.55, tex: (f, x, y, z) => (abs(x + 15.2) < 0.4 && abs(z - 13.4) < 0.4 ? -0.35 : 0) });   // the little pillow
  });
  // the footstool: a plump tufted cushion on a walnut frame with bun feet
  def("seat_footstool", { cat: "seating", label: "Footstool (recolourable)", foot: { w: 14, d: 10 }, states: FAB_STATES, fabric0: "red", against: "free", seat: { x: 0, y: 0, z: 7 } }, (A, st, M, o) => {
    const W = M.walnut;
    for (const [x, y] of [[-5.6, -3.6], [5.6, -3.6], [-5.6, 3.6], [5.6, 3.6]]) A.cyl(x, y, 0, 2.4, 0.95, W, { prof: PROF.bun });
    A.box(-6.8, -4.8, 2.4, 6.8, 4.8, 4, W, { grain: "x", seed: 3 });
    A.ell(0, 0, 5, 6.6, 4.6, 2, o.fab, { pw: 4, tex: (f, x, y) => (f === "top" && abs(x) < 0.5 && abs(y) < 0.5 ? -0.36 : 0) });
  });
  // the piano bench (walnut): a hinged lid over the music box; "open": the lid up, the sheet music inside
  def("seat_piano_bench", { cat: "seating", label: "Piano bench (walnut, music inside)", foot: { w: 22, d: 10 }, states: ["closed", "open"], against: "free", seat: { x: 0, y: 0, z: 10.6 }, seats: [[-5, 0, 10.6], [5, 0, 10.6]] }, (A, st, M) => {
    const R = M.walnut;
    A.box(-10.2, -4.4, 6.4, 10.2, 4.4, 9.2, R, { grain: "x", seed: 4 });
    for (const [x, y] of [[-9.4, -3.6], [9.4, -3.6], [-9.4, 3.6], [9.4, 3.6]]) turnedLeg(A, x, y, 0, 9.2, 0.95, R, { block: 2.8, prof: PROF.leg });
    if (st === "open") {
      A.box(-9.4, -3.6, 9, 9.4, 3.6, 9.25, R, { a: 0.18 });
      A.box(-8, -2.8, 9.25, -1, 2.6, 9.7, M.paper, { a: 0.38, pop: true, tex: (f, x, y) => (f === "top" && floor(y * 1.5) % 2 === 0 && abs(x + 4.5) < 3 ? -0.3 : 0) });
      A.box(0.5, -2.4, 9.25, 7.6, 2.8, 9.55, M.paper, { a: 0.38, pop: true, tex: (f, x, y) => (f === "top" && y < -1.2 ? [FABRICS.rose, 0] : 0) });
    }
    A.box(-11, -5, 9.2, 11, 5, 10.6, R, { grain: "x", seed: 5, hinge: st === "open" ? { ang: 1.7, py: -5, pz: 10.6 } : null, bottom: st === "open" });
  });
  // ---- the bench with a back (a deacon's bench, as a church pew): shaped ends that sweep into arms, a boarded back
  def("seat_pew", { cat: "seating", label: "Bench with a back (pew-style)", foot: { w: 36, d: 12 }, against: "wall", seat: { x: 0, y: 0.5, z: 10.4 }, seats: [[-11, 0.5, 10.4], [0, 0.5, 10.4], [11, 0.5, 10.4]] }, (A, st, M) => {
    const R = M.wood;
    A.box(-17, -4.6, 9, 17, 5.6, 10.4, R, { grain: "x", seed: 6 });
    const prof = (y) => (y > 3 ? 15.4 - Math.pow(Math.max(0, y - 4.8), 2) * 1.3 : 15.4 + Math.pow((3 - y) / 9, 1.6) * 8.4);
    for (const x of [-17.4, 17.4]) A.box(x - 0.8, -6, 0, x + 0.8, 6, 24, R, { grain: "z", seed: x, tex: (f, xx, y, z) => (z > prof(y) ? false : z < 2.8 && abs(y) < 3.4 - z * 0.3 ? false : 0) });
    A.box(-16.6, -6, 10.4, 16.6, -4.8, 22.4, R, { grain: "z", seed: 8, tex: (f, x, y, z) => (f === "front" || f === "back" ? (floor(x + 16.6) % 4 === 3 ? -0.3 : 0) : 0) });
    A.box(-16.8, -6.4, 22, 16.8, -4.4, 23.2, R, { grain: "x", seed: 9 });                              // the top rail
    A.box(-16.6, 4.8, 6.6, 16.6, 5.6, 9, R, { grain: "x", seed: 10, tex: (f, x, y, z) => (f === "front" && z < 7.4 + 0.9 * abs(sin(x * PI / 11)) ? false : 0) });
  });
  // ---- the child's set ----------------------------------------------------------------------------
  // the child's chair: painted milk blue (to match the child's table), a heart cut in its back panel, a pine seat
  def("chair_child", { cat: "seating", label: "Child's chair (painted, heart back)", foot: { w: 9, d: 8 }, against: "free", seat: { x: 0, y: 0.3, z: 6.6 } }, (A, st, M) => {
    const P = M.milkBlue, R = M.pine;
    for (const x of [-3.6, 3.6]) { A.cyl(x, 3.2, 0, 5.6, 0.75, P, { prof: PROF.bun }); A.cyl(x, -3.2, 0, 14.4, 0.8, P); A.ell(x, -3.2, 14.9, 0.8, 0.8, 0.8, P, { a: 0.6 }); A.rodY(-3.2, 3.2, x, 2.4, 0.4, P); }
    A.box(-4.4, -4, 5.6, 4.4, 4, 6.6, R, { grain: "x", seed: 2 });
    A.box(-3.4, -3.5, 8.6, 3.4, -2.9, 13.6, P, { tex: (f, x, y, z) => { const u = abs(x) / 1.5, v = (z - 11.4) / 1.5; const heart = (u * u + v * v - 1) ** 3 - u * u * v * v * v < 0; if (heart) return false; return 0; } });   // the heart back
  });

  // ---------------------------------------------------------------------------------------------- meta + register
  // the parametric pieces (P5): which of w / d / h each takes (ranges from its default size; h = the top's height)
  const PARAMETRIC = { table_side_square: "wdh", table_nightstand: "wdh", table_low: "wdh", table_console: "wdh", table_writing_desk: "wd", table_sewing: "wd", table_card: "wdh",
    table_kitchen: "wdh", table_dining: "wdh", table_work: "wdh", table_child: "wdh", seat_bench: "wd", seat_pew: "w", seat_settee: "w", seat_piano_bench: "w" };
  for (const [name, ax] of Object.entries(PARAMETRIC)) {
    const D = DEFS[name]; if (!D) continue; const q = (def, a, b) => ({ def, min: r2(def * a), max: r2(def * b), step: 1 });
    D.params = {}; if (ax.includes("w")) D.params.w = q(D.foot.w, 0.6, 2.2); if (ax.includes("d")) D.params.d = q(D.foot.d, 0.7, 1.7);
    if (ax.includes("h") && D.surface) D.params.h = Object.assign(q(D.surface.z, 0.75, 1.35), { step: 0.5 });
  }
  // the meta (all 8 rotations); P / zTop: a parametric size (paramsOf) and its top's height
  function metaOf(D, P, zTop) {
    const rots = ROTS.slice(), F = P ? P.foot : D.foot, sx = P ? P.sx : 1, sy = P ? P.sy : 1, m = {
      cat: D.cat, label: D.label, group: D.cat === "table" ? "Tables" : "Seating", rots, states: D.states.slice(), era: "1890s",
      foot: { w: F.w, d: F.d }, against: D.against || "free", mount: "floor", mirrorEW: false,
      interact: D.interact || (D.cat === "seating" ? { label: "Sit" } : null), library: "A",
    };
    const at = (r, x, y, z) => toAnchor(D, r, x, y, z, F);
    if (D.frames) m.frames = D.frames;
    if (D.seat) { m.seat = {}; for (const r of rots) { const q = at(r, D.seat.x * sx, D.seat.y, D.seat.z); q.rot = D.seat.rot ? turnDir(D.seat.rot, r) : r; m.seat[r] = q; } }
    if (D.seats) { m.seats = {}; for (const r of rots) m.seats[r] = D.seats.map(([x, y, z]) => Object.assign(at(r, x * sx, y, z), { rot: r })); }
    if (D.surface) {
      const s = D.surface; m.surface = { z: zTop != null ? r2(zTop) : s.z };
      for (const r of rots) {
        const cs = [[s.x0, s.y0], [s.x1, s.y0], [s.x1, s.y1], [s.x0, s.y1]].map(([x, y]) => at(r, x * sx, y * sy, 0));
        m.surface[r] = { x0: Math.min(...cs.map((c) => c.x)), y0: Math.min(...cs.map((c) => c.y)), x1: Math.max(...cs.map((c) => c.x)), y1: Math.max(...cs.map((c) => c.y)) };
        if (turnOf(r).diag) m.surface[r].poly = cs.map((c) => [c.x, c.y]);
      }
    }
    if (D.places) {   // [sx, sy, face]: sx/sy = −1..1 which side (a number beyond ±1 = an x offset along a long side), the chair's centre 5 px off the edge
      m.places = {};
      for (const r of rots) m.places[r] = D.places.map(([px, py, face]) => {
        const x = abs(px) > 1 ? px * sx : px * (F.w / 2 + 5), y = py * (F.d / 2 + 5);
        return Object.assign(at(r, x, y, 0), { rot: turnDir(face, r) });
      });
    }
    // (registry v2) what the painter can do, the size parameters, the fabric presets
    m.caps = { scale: "model", pal: true, params: Boolean(D.params) };
    if (D.params) m.params = D.params;
    if (D.fabric0) { m.palettes = {}; for (const st of D.states) if (FABRICS[st]) m.palettes[st] = { fabric: FABRICS[st] }; }
    return m;
  }
  // the colour regions: the material keys a piece really paints with (a quick low-res paint of every state, front and back)
  function discover(name) {
    const rec = {}, D = DEFS[name], L = Object.assign({}, I.kit.LOOK3, { k: 0.35 });
    for (const st of D.states.slice(0, 6)) for (const r of ["S", "N"]) paint(name, st, r, L, { _rec: rec });
    return rec;
  }
  FS.metaOf = (name) => (DEFS[name] ? metaOf(DEFS[name]) : null);
  FS.discover = discover;
  function registerStyle(style, look) {
    for (const name of Object.keys(DEFS)) {
      const D = DEFS[name], m = metaOf(D);
      if (I.defineRegions) I.defineRegions(m, () => discover(name), D.fabric0 ? { extra: { fabric: { label: "Fabric (upholstery)", std: "fabric", from: ["fab"], primary: "fab", base: { fab: FABRICS[D.fabric0] }, default: FABRICS[D.fabric0] } } } : null);
      I.register(style, name, (st, sty, rot, po) => paint(name, st, rot || "S", po && I.kit.lookWith ? I.kit.lookWith(look, po) : look, po), m);
    }
  }
  if (I.addPalette) { I.addPalette(EXTRA); I.addPalette(FABRICS); }
  FS.registerStyle = registerStyle;
  function register3d() { if (!root.document) return; registerStyle("3d", I.kit.LOOK3); FS.ready = true; if (FS._later) for (const f of FS._later.splice(0)) f(); }
  if (I.kit && I.kit.LOOK3) register3d(); else (I._later = I._later || []).push(register3d);
})(typeof window !== "undefined" ? window : globalThis);
