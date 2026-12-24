// The furniture library, Helper B: the big pieces and the storage (tools/furniture-library.md) — pianos and the organ,
// the beds and the cradle, the chest family, the wardrobe, dressers, the vanity, the bookshelves, the china hutch, the
// pie safe, the pantry shelves, the linen press, the hall tree, the coat rack and the umbrella stand.
//
// Every piece is BUILT once as a little solid model (boxes, turned spindles, rods, domes, profiles cut from boards) in its
// own coordinates — x across its front, y from its back (0) to its front (d), z up from the floor, in world px — and then
// PAINTED from the game's fixed 3/4 view by casting a ray through every pixel: a top face shows as deep as it really is
// and a front face as tall as it is (screen y = y − z, as every interior sprite), so the four rotations are four honest
// views of the same object turned, never redrawn by hand. Light from the upper left (fixed on the screen whatever way the
// piece faces), cast shadows inside cupboards and under lids, the 3D look's 4-tone ramps with a dither where tones meet,
// wood grain that follows the boards, lit top/left bevels and dark lower/right edges, inner lines in the part's deepest
// tone where one part passes in front of another, a 1-px outline round the whole. The 2D style (art2d/furn-big2d.js) runs
// the SAME models through its own look (0.6 art px per world px, flat tones, the 2D ink), so both styles put every knob
// in the same place.
//
//   Village.Interior.get(style, name, state, rot) → { c, ax, ay, w, h, anchor {x, y}, solid, foot, over?, lie?, play?,
//     surface, ... }   rot "S" | "E" | "N" | "W" = the way the piece's FRONT faces (S: toward the camera; N: we see its back)
//     anchor (= ax, ay): the middle of the footprint's front edge on the floor, in sprite px (what the footprint's front
//       edge is depends on the rotation: the edge nearest the camera)
//     solid { x0, y0, x1, y1 }: the footprint for nav in WORLD px relative to the anchor (y negative = back), this rotation
//     over (beds): a canvas the size of c holding only what lies in FRONT of a sleeper (the quilt over him, the footboard
//       in front, the headboard when it's turned toward us) — draw c, then the sleeper at lie, then over
//     lie (beds): { x, y, z, dir, head: { x, y }, feet: { x, y }, sx, sy, hx, hy } — the sleeper's hips (x, y world px rel. the
//       anchor, z the mattress top), the head and feet, dir = the compass way the head points; sx/sy, hx/hy the same in
//       sprite px; meta.lie has all four rotations
//     play (pianos, organ): { x, y } world px rel. the anchor where the player's bench/feet go (in front of the keys)
//   meta: { cat, label, rots, states, foot { w, d } (rot S; E/W swap), against "wall" | "free", surface { z }, lie, era,
//     interact, mirrorEW: false (E and W are both painted: the light stays upper-left) }
//   Village.FurnBig.paint(style, name, state, rot, { quilt }) → the same, uncached (a bed with another quilt: cache it
//     yourself); .QUILTS the quilt patterns; .list() the names; .PIECES the specs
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

  const FB = V.FurnBig = V.FurnBig || {};
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, floor = Math.floor;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  function rng(seed) { let s = (Math.abs(Math.floor(seed)) * 9301 + 49297) % 233280 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // ---------------------------------------------------------------------------------------------- the palette (3D)
  // ramps [light, base, shadow, deep]; the house's own (art3d/interior3d.js MAT: wood, woodL, pine, walnut, cedar, iron,
  // blackIron, brass, sheet, pillow, quilt …) are used as they are; these are the library's additions
  const EXTRA = {
    woodR: ["#d08a54", "#ad6a3c", "#844c2a", "#5a321c"],          // Pip's chest (the storm scene's warm red wood)
    oak: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"],            // the everyday furniture (interior3d-props oak)
    cherry: ["#dc8e62", "#b8683f", "#8c472b", "#5c2c1c"],
    rosewood: ["#b8664e", "#8e4636", "#642c22", "#3e1816"],       // the fine Victorian pieces
    mahogany: ["#c47458", "#a0503a", "#743426", "#4a1e18"],
    ebony: ["#5e5668", "#3e3848", "#2a2634", "#18141f"],
    ivory: ["#fffdf4", "#f4ecd8", "#d6caae", "#aa9c7e"],
    gilt: ["#fff2a8", "#f0c860", "#c0903a", "#7a5622"],
    paintRed: ["#cc7462", "#a64c3e", "#7c3630", "#52201e"],       // barn-red milk paint
    paintGreen: ["#a8d0c0", "#80b0a0", "#5a8a7c", "#3c6058"],     // the pie safe's old green-blue (interior3d-props)
    seaGreen: ["#86b098", "#5e8a72", "#426852", "#2a4636"],
    canvas: ["#f2e8c8", "#dacba2", "#b6a27c", "#867456"],
    rope: ["#f0d8a0", "#cfae6c", "#a08048", "#6a5430"],
    tin: ["#f2f6fc", "#c8d0dc", "#8e98aa", "#5a6274"],
    glass: ["#f0faff", "#c4e2f0", "#8cb6cc", "#5a8098"],
    mirror: ["#eef6fa", "#bcd2dc", "#8aa6b6", "#5e7a8c"],
    china: ["#ffffff", "#eef2f8", "#c8d0e0", "#8a96b0"],
    willow: ["#c8dcf4", "#7aa0d8", "#4a6aa8", "#2f4a78"],
    crock: ["#f6ecd6", "#ddcca6", "#b49e76", "#7c6a4c"],
    gold: ["#fff6c0", "#ffd86a", "#d8a43a", "#9a6a24"],
    felt: ["#d87a6a", "#b04e48", "#843636", "#5a2226"],           // the organ's treadle carpet, the piano's key felt
    carpet: ["#c8806a", "#a45a4a", "#7a3e36", "#522424"],
    leather: ["#c08458", "#9a6038", "#704024", "#4a2816"],
    velvet: ["#7a96d8", "#5a74b8", "#40548a", "#2a3862"],
    redVel: ["#e07a7a", "#c04e56", "#8e3440", "#5e1e2c"],
    lining: ["#e8807c", "#c85a5a", "#9a3e44", "#6a2832"],
    wool: ["#a88a68", "#86684c", "#644a36", "#432f22"],
    navy: ["#6a7aa8", "#4a5a88", "#343f66", "#222a46"],
    straw: ["#f8e0a0", "#e8c470", "#c09a4a", "#8a6a30"],
    shawl: ["#d89ab8", "#b87498", "#8e5476", "#603850"],
    mustard: ["#f6d478", "#dcae4a", "#b08432", "#76561e"],
    jamR: ["#f08090", "#c84058", "#94283e", "#5e1626"],
    jamP: ["#ffc878", "#f0a048", "#c4742c", "#8a4a1a"],
    jamG: ["#d4e08a", "#a8bc54", "#7a923a", "#506626"],
    jamB: ["#a090d8", "#6e5ab0", "#4c3c86", "#2e2456"],
    flourS: ["#fffaf0", "#efe6d2", "#cfc2a6", "#9a8c70"],
    egg: ["#fff6e6", "#f2dcc0", "#d4b894", "#a88a64"],
    apple: ["#ff9a8a", "#e04a4a", "#a83038", "#6a1e28"],
    sky3: ["#e8f8ff", "#b8e2f8", "#8cc4e8", "#6aa4d4"],
    shadowDk: ["#5a4c50", "#3a3036", "#261e24", "#161014"],
    // book bindings (cloth and leather)
    bkRed: ["#e07070", "#b84848", "#8a3236", "#5a1e24"], bkBlue: ["#7a9ad8", "#5070b4", "#384e88", "#22335c"],
    bkGreen: ["#88c078", "#5e9654", "#42703e", "#2a4a2a"], bkBrown: ["#c89a6a", "#9a6c44", "#70482c", "#48301c"],
    bkOx: ["#b05a5a", "#843a40", "#5e262e", "#3a161c"], bkTan: ["#ead2a0", "#ccac74", "#a4844e", "#6e5632"],
    bkBlack: ["#6a6676", "#46424f", "#2e2b36", "#1c1a22"], bkPlum: ["#b48ac8", "#8a62a4", "#62447a", "#3e2a50"],
    bkTeal: ["#7ab8b0", "#4e8e88", "#36685f", "#22443e"],
    // clothes in the wardrobe and on the hall tree (Mom's dresses as interior3d's), the pantry's baskets
    dressBlue: ["#a8c4ec", "#7898d0", "#5670a8", "#3c4e7c"], dressRose: ["#f6b8c0", "#e08c9c", "#b86476", "#844456"],
    dressGreen: ["#c4dca0", "#98b874", "#6e9054", "#4c6a3c"], dressWhite: ["#ffffff", "#f2ecdf", "#d6cdb8", "#a8a08c"],
    wicker: ["#f6dd92", "#e2c070", "#c09a52", "#8f6f3c"], check: ["#f07a7a", "#c84a4a", "#9a3236", "#6a2026"],
    burl: ["#d09a68", "#a8744a", "#7c5232", "#52341e"], wax: ["#fffdf0", "#f6efd8", "#ddd0b0", "#b0a080"],
  };
  // the house's ramps this file uses (art3d/interior3d.js MAT), in case a page loads the library without the house
  const HOUSE = {
    wood: ["#b07a48", "#8f5f36", "#6c4527", "#4a2e1a"], woodL: ["#c68e58", "#a87344", "#82552f", "#5c3a20"],
    pine: ["#e8c48e", "#d0a46a", "#a87c48", "#7a5630"], walnut: ["#9a6a4a", "#764c34", "#563424", "#3a2018"],
    cedar: ["#e0966c", "#bd7050", "#935238", "#623424"], iron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"],
    blackIron: ["#6e6c7c", "#4c4a58", "#34323e", "#211f2a"], brass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"],
    sheet: ["#fbf6ea", "#ece2cc", "#d2c4a6", "#a8977a"], pillow: ["#fffbf2", "#f0e8d6", "#d8ccb2", "#b4a68a"],
    cream: ["#fff4dc", "#f2e2c0", "#d8c49c", "#a8946e"], paper: ["#fbf6e4", "#efe6c8", "#d8cca6", "#a89a78"],
    linen: ["#f6efdc", "#e6dcc2", "#c8ba9a", "#9a8c70"], lace: ["#ffffff", "#f6f0e4", "#dcd2be", "#aca08a"],
    sage: ["#d4e4bc", "#a8c08a", "#7e9a66", "#566e48"], rose: ["#fde0e6", "#eeaabc", "#cc7c94", "#94506a"],
    cap: ["#f08080", "#d25a5a", "#a03e44", "#6e2a32"], leaf: ["#b6e07a", "#86c056", "#5c9a44", "#3a6c38"],
    quilt: [["#e8847c", "#d46a64", "#a84a4a"], ["#f8dc96", "#f0c878", "#c89a50"], ["#9ab4e8", "#7a9ad8", "#5470b0"], ["#a4d08a", "#88b870", "#5e8c4e"], ["#f0b478", "#e09a58", "#b0703a"], ["#c49ad8", "#a87ac0", "#7e5698"]],
    ring: ["#f4a4b4", "#9cc0ec", "#f6dc80", "#a8d898", "#c8a8e8"],
  };
  // the quilts (recolourable: FB.paint(..., { quilt: "wedding" }) or any of these on any bed)
  const QUILTS = {
    patchwork: { label: "Patchwork (Pip's)", kind: "patch" },        // the storm scene's: six colours, 6 px squares, a stitch
    wedding: { label: "Double wedding ring (Mom's)", kind: "ring" },
    logcabin: { label: "Log cabin (GrandPip's)", kind: "log", cols: [["#e8a878", "#c8784e", "#9a5436"], ["#f0d898", "#d8b468", "#a88440"], ["#9ab07c", "#748e5a", "#526a40"], ["#8a9ac0", "#64749e", "#46527a"]], dark: ["#8a5a3a", "#6a422a", "#4a2c1e"], centre: ["#e86a5a", "#c04a3e", "#8a3028"] },
    ninepatch: { label: "Nine-patch (the trundle)", kind: "nine", a: ["#9ab4e8", "#7a9ad8", "#5470b0"], b: ["#fff4dc", "#f2e2c0", "#d8c49c"] },
    baby: { label: "Baby's checks (the cradle)", kind: "check", a: ["#fde0e6", "#eeaabc", "#cc7c94"], b: ["#fff8ee", "#f6ead6", "#dccaae"] },
    star: { label: "Ohio star (spare)", kind: "star", a: ["#e8847c", "#d46a64", "#a84a4a"], b: ["#fff4dc", "#f2e2c0", "#d8c49c"], c: ["#9ab4e8", "#7a9ad8", "#5470b0"] },
  };
  FB.QUILTS = QUILTS;

  // ---------------------------------------------------------------------------------------------- vectors
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function nrm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function rotM(ax, ang) {
    const c = cos(ang), s = sin(ang);
    if (ax === "x") return [1, 0, 0, 0, c, -s, 0, s, c];
    if (ax === "y") return [c, 0, s, 0, 1, 0, -s, 0, c];
    return [c, -s, 0, s, c, 0, 0, 0, 1];
  }
  const mulM = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const mulMt = (M, v) => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];
  const mulMM = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };

  // ---------------------------------------------------------------------------------------------- the solids
  // Each solid answers "where does the line o + t·d run inside me?" as spans [lo, hi, normal at hi]. The view line runs
  // toward the camera (d = (0, 1, 1) on the screen), so the nearest surface is the largest hi; a shadow line runs toward
  // the light and only asks whether anything is in the way.
  const INF = 1e9, EPS = 1e-9;
  function clipSpan(planes, o, d, lo, hi, nhi) {
    for (let k = 0; k < planes.length; k++) {
      const p = planes[k], nd = p[0] * d[0] + p[1] * d[1] + p[2] * d[2], no = p[0] * o[0] + p[1] * o[1] + p[2] * o[2];
      if (abs(nd) < EPS) { if (no > p[3] + 1e-7) return null; continue; }
      const t = (p[3] - no) / nd;
      if (nd > 0) { if (t < hi) { hi = t; nhi = p; } } else if (t > lo) lo = t;
      if (lo >= hi) return null;
    }
    return [lo, hi, nhi];
  }
  // a slab lo ≤ coordinate a ≤ hi along an axis: [tlo, thi, normal at thi]
  function slab(a, a0, a1, o, d, axisN) {
    if (abs(d[a]) < EPS) return o[a] >= a0 && o[a] <= a1 ? [-INF, INF, null] : null;
    const t0 = (a0 - o[a]) / d[a], t1 = (a1 - o[a]) / d[a];
    return d[a] > 0 ? [t0, t1, axisN[a][1]] : [t1, t0, axisN[a][0]];
  }
  const AXN = [[[-1, 0, 0, 0], [1, 0, 0, 0]], [[0, -1, 0, 0], [0, 1, 0, 0]], [[0, 0, -1, 0], [0, 0, 1, 0]]];
  const AX = { x: [0, 1, 2], y: [1, 0, 2], z: [2, 0, 1] };   // the axis, then the two across it
  function inPoly(rings, u, v) {
    let inside = false;
    for (const pts of rings) for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > v) !== (b[1] > v) && u < ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; }
    return inside;
  }
  function spans(P, o, d) {
    let out = null;
    switch (P.type) {
      case "box": { const s = clipSpan(P.planes, o, d, -INF, INF, null); out = s ? [s] : null; break; }
      case "ell": {
        const r = P.r, q = [(o[0] - P.c[0]) / r[0], (o[1] - P.c[1]) / r[1], (o[2] - P.c[2]) / r[2]], e = [d[0] / r[0], d[1] / r[1], d[2] / r[2]];
        const A = dot3(e, e), Bq = 2 * dot3(q, e), C = dot3(q, q) - 1, D = Bq * Bq - 4 * A * C;
        if (D < 0 || A < EPS) break;
        const sq = Math.sqrt(D), t0 = (-Bq - sq) / (2 * A), t1 = (-Bq + sq) / (2 * A), h = [q[0] + t1 * e[0], q[1] + t1 * e[1], q[2] + t1 * e[2]];
        out = [[t0, t1, [h[0] / r[0], h[1] / r[1], h[2] / r[2], 0]]];
        break;
      }
      case "cyl": {
        const [a, i, j] = AX[P.axis], ri = P.r[0], rj = P.r[1];
        const qi = (o[i] - P.c[0]) / ri, qj = (o[j] - P.c[1]) / rj, ei = d[i] / ri, ej = d[j] / rj;
        const A = ei * ei + ej * ej, Bq = 2 * (qi * ei + qj * ej), C = qi * qi + qj * qj - 1;
        let lo, hi, nhi = null;
        if (A < EPS) { if (C > 0) break; lo = -INF; hi = INF; }
        else {
          const D = Bq * Bq - 4 * A * C; if (D < 0) break;
          const sq = Math.sqrt(D); lo = (-Bq - sq) / (2 * A); hi = (-Bq + sq) / (2 * A);
          const n = [0, 0, 0, 0]; n[i] = (qi + hi * ei) / ri; n[j] = (qj + hi * ej) / rj; nhi = n;
        }
        const s = slab(a, P.a0, P.a1, o, d, AXN); if (!s) break;
        if (s[0] > lo) lo = s[0]; if (s[1] < hi) { hi = s[1]; nhi = s[2]; }
        if (lo < hi) out = [[lo, hi, nhi]];
        break;
      }
      case "prism": {
        const [a, i, j] = AX[P.axis], du = d[i], dv = d[j], ou = o[i], ov = o[j];
        const s = slab(a, P.a0, P.a1, o, d, AXN); if (!s) break;
        let segs = [];
        if (abs(du) < EPS && abs(dv) < EPS) { if (inPoly(P.rings, ou, ov)) segs.push([-INF, INF, null]); }
        else {
          const xs = [];
          for (const pts of P.rings) for (let k = 0, m = pts.length - 1; k < pts.length; m = k++) {
            const p = pts[m], q = pts[k], eu = q[0] - p[0], ev = q[1] - p[1], den = du * ev - dv * eu;
            if (abs(den) < EPS) continue;
            const t = ((p[0] - ou) * ev - (p[1] - ov) * eu) / den, sg = ((p[0] - ou) * dv - (p[1] - ov) * du) / den;
            if (sg >= 0 && sg < 1) { let nu = ev, nv = -eu; if (nu * du + nv * dv < 0) { nu = -nu; nv = -nv; } const n = [0, 0, 0, 0]; n[i] = nu; n[j] = nv; xs.push([t, n]); }
          }
          xs.sort((A, B) => A[0] - B[0]);
          for (let k = 0; k + 1 < xs.length; k += 2) segs.push([xs[k][0], xs[k + 1][0], xs[k + 1][1]]);
        }
        for (const g of segs) { let lo = max(g[0], s[0]), hi = g[1], n = g[2]; if (s[1] < hi) { hi = s[1]; n = s[2]; } if (lo < hi) (out = out || []).push([lo, hi, n]); }
        break;
      }
      case "lathe": {
        // a turned spindle about a vertical axis: the radius follows the profile; marched (it isn't a simple quadric)
        const s = slab(2, P.z0, P.z1, o, d, AXN); if (!s) break;
        const qx = o[0] - P.c[0], qy = o[1] - P.c[1], R = P.rmax;
        const A = d[0] * d[0] + d[1] * d[1], Bq = 2 * (qx * d[0] + qy * d[1]), C = qx * qx + qy * qy - R * R;
        let lo = s[0], hi = s[1];
        if (A > EPS) { const D = Bq * Bq - 4 * A * C; if (D < 0) break; const sq = Math.sqrt(D); lo = max(lo, (-Bq - sq) / (2 * A)); hi = min(hi, (-Bq + sq) / (2 * A)); }
        else if (C > 0) break;
        if (lo < hi) out = [[lo, hi, null, "lathe", s[1]]];
        break;
      }
    }
    if (out && P.clip) { const o2 = []; for (const sp of out) { const c = clipSpan(P.clip, o, d, sp[0], sp[1], sp[2]); if (c) { if (sp[3]) c.push(sp[3], sp[4]); o2.push(c); } } out = o2.length ? o2 : null; }
    return out;
  }
  function latheR(P, z) {
    const pr = P.prof; if (z <= pr[0][0]) return pr[0][1];
    for (let k = 1; k < pr.length; k++) if (z <= pr[k][0]) { const a = pr[k - 1], b = pr[k], f = (z - a[0]) / ((b[0] - a[0]) || 1); return a[1] + (b[1] - a[1]) * f; }
    return pr[pr.length - 1][1];
  }
  function latheIn(P, o, d, t) { const x = o[0] + t * d[0] - P.c[0], y = o[1] + t * d[1] - P.c[1], z = o[2] + t * d[2], r = latheR(P, z); return x * x + y * y <= r * r; }
  // the nearest hit along the view line: { t, n (local) } | null
  function hitMax(P, o, d) {
    const S = spans(P, o, d); if (!S) return null;
    let best = null;
    for (const sp of S) {
      if (sp[3] === "lathe") {
        const step = 0.12; let t = sp[1], found = -INF;
        for (; t >= sp[0] - 1e-6; t -= step) if (latheIn(P, o, d, t)) { found = t; break; }
        if (found === -INF) continue;
        let a = found, b = min(found + step, sp[1]);
        if (found >= sp[1] - 1e-6) b = a; else for (let k = 0; k < 7; k++) { const m = (a + b) / 2; if (latheIn(P, o, d, m)) a = m; else b = m; }
        const tt = a, z = o[2] + tt * d[2];
        let n;
        if (abs(tt - sp[1]) < 1e-5 && sp[4] !== undefined && abs(tt - sp[4]) < 1e-5) n = [0, 0, 1];
        else { const x = o[0] + tt * d[0] - P.c[0], y = o[1] + tt * d[1] - P.c[1], rr = Math.hypot(x, y) || 1, dr = (latheR(P, z + 0.3) - latheR(P, z - 0.3)) / 0.6; n = [x / rr, y / rr, -dr]; }
        if (!best || tt > best.t) best = { t: tt, n };
      } else if (!best || sp[1] > best.t) best = { t: sp[1], n: sp[2] ? [sp[2][0], sp[2][1], sp[2][2]] : [0, 0, 1] };
    }
    return best;
  }
  function hitAny(P, o, d, tmin) {
    const S = spans(P, o, d); if (!S) return false;
    for (const sp of S) {
      if (sp[1] <= tmin) continue;
      if (sp[3] === "lathe") { for (let t = max(sp[0], tmin); t <= sp[1]; t += 0.25) if (latheIn(P, o, d, t)) return true; continue; }
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------------------------- the modeller
  // Model(): add solids in the piece's own coordinates (x across, y back→front, z up). o: { g (a part id: no inner line
  // between solids of one part), paint(h) → colour | light | { mat, a } (h: p, pl, n, nl, a, M, look, X, Y), grain "x"|"y"|"z"
  // (the axis the grain runs along), seed, bevel (lit/dark edges; default on for boxes), lit (± light), shiny,
  // glass (see-through, only its sheen shows), layer "over", ghost (invisible: the sleeper's room), cast (false: casts no
  // shadow), ink (false: makes no inner line round itself), dot (keep at least one pixel), rot [[axis, angle, [px, py, pz]], …]
  // (turned about a pivot), clip [[nx, ny, nz, c], …] (keep n·p ≤ c) }
  function Model() {
    const prims = [];
    function add(P, mat, o) {
      o = o || {};
      Object.assign(P, { mat, g: o.g, paint: o.paint, grain: o.grain, seed: o.seed ?? prims.length * 3.7, bevel: o.bevel ?? P.type === "box", lit: o.lit || 0, shiny: o.shiny, glass: o.glass, layer: o.layer, ghost: o.ghost, cast: o.cast !== false && !o.ghost, ink: o.ink !== false, dot: o.dot, inkTau: o.inkTau, flat: o.flat, recv: o.recv !== false, under: o.under, og: o.og });
      if (o.clip) P.clip = o.clip.map((c) => [c[0], c[1], c[2], c[3]]);
      // its local bounds (for culling), then the turn
      let bb = P.bb;
      if (o.rot && o.rot.length) {
        let R = [1, 0, 0, 0, 1, 0, 0, 0, 1], at = o.rot[0][2] || [0, 0, 0];
        for (const [ax, ang, piv] of o.rot) { R = mulMM(rotM(ax, ang), R); at = piv || at; }
        P.R = R; P.at = at;
        const cs = [];
        for (const x of [bb[0], bb[3]]) for (const y of [bb[1], bb[4]]) for (const z of [bb[2], bb[5]]) { const v = mulM(R, [x - at[0], y - at[1], z - at[2]]); cs.push([v[0] + at[0], v[1] + at[1], v[2] + at[2]]); }
        bb = [INF, INF, INF, -INF, -INF, -INF];
        for (const c of cs) for (let k = 0; k < 3; k++) { bb[k] = min(bb[k], c[k]); bb[k + 3] = max(bb[k + 3], c[k]); }
      }
      P.obb = bb;
      prims.push(P);
      return P;
    }
    const api = {
      prims,
      box(x0, y0, z0, x1, y1, z1, mat, o) {
        if (x1 < x0) [x0, x1] = [x1, x0]; if (y1 < y0) [y0, y1] = [y1, y0]; if (z1 < z0) [z0, z1] = [z1, z0];
        return add({ type: "box", planes: [[1, 0, 0, x1], [-1, 0, 0, -x0], [0, 1, 0, y1], [0, -1, 0, -y0], [0, 0, 1, z1], [0, 0, -1, -z0]], bb: [x0, y0, z0, x1, y1, z1] }, mat, o);
      },
      ell(cx, cy, cz, rx, ry, rz, mat, o) { return add({ type: "ell", c: [cx, cy, cz], r: [rx, ry, rz], bb: [cx - rx, cy - ry, cz - rz, cx + rx, cy + ry, cz + rz] }, mat, Object.assign({ bevel: false }, o)); },
      // a rod along an axis: c = its centre across (for "x": [y, z]; "y": [x, z]; "z": [x, y]), r = [r, r] (or an ellipse)
      cyl(axis, a0, a1, c0, c1, r0, r1, mat, o) {
        const [a, i, j] = AX[axis], bb = [0, 0, 0, 0, 0, 0]; bb[a] = a0; bb[a + 3] = a1; bb[i] = c0 - r0; bb[i + 3] = c0 + r0; bb[j] = c1 - r1; bb[j + 3] = c1 + r1;
        return add({ type: "cyl", axis, a0, a1, c: [c0, c1], r: [r0, r1], bb }, mat, Object.assign({ bevel: false }, o));
      },
      // a board cut to a profile: rings of [u, v] (for "x": [y, z]; "y": [x, z]; "z": [x, y]) — more rings cut holes
      prism(axis, a0, a1, rings, mat, o) {
        if (typeof rings[0][0] === "number") rings = [rings];
        const [a, i, j] = AX[axis], bb = [0, 0, 0, 0, 0, 0]; bb[a] = a0; bb[a + 3] = a1;
        let u0 = INF, u1 = -INF, v0 = INF, v1 = -INF; for (const r of rings) for (const p of r) { u0 = min(u0, p[0]); u1 = max(u1, p[0]); v0 = min(v0, p[1]); v1 = max(v1, p[1]); }
        bb[i] = u0; bb[i + 3] = u1; bb[j] = v0; bb[j + 3] = v1;
        return add({ type: "prism", axis, a0, a1, rings, bb }, mat, Object.assign({ bevel: true }, o));
      },
      // a turned piece about a vertical axis at (cx, cy): prof [[z, r], …] from the bottom up
      lathe(cx, cy, prof, mat, o) {
        const rmax = max(...prof.map((p) => p[1]));
        return add({ type: "lathe", c: [cx, cy], prof, z0: prof[0][0], z1: prof[prof.length - 1][0], rmax, bb: [cx - rmax, cy - rmax, prof[0][0], cx + rmax, cy + rmax, prof[prof.length - 1][0]] }, mat, Object.assign({ bevel: false }, o));
      },
    };
    return api;
  }
  // handy shapes: an arch (x0..x1, from zb up to zt at the ends and zt + rise in the middle) as a [x, z] ring
  function archRing(x0, x1, zb, zt, rise, n = 14, shape) {
    const pts = [[x0, zb], [x1, zb]];
    for (let k = n; k >= 0; k--) { const u = k / n, x = x0 + (x1 - x0) * u; pts.push([x, zt + (shape ? shape(u) : rise * sin(u * PI))]); }
    return pts;
  }
  function ellRing(cx, cy, rx, ry, n = 20) { const p = []; for (let k = 0; k < n; k++) { const a = (k / n) * 2 * PI; p.push([cx + rx * cos(a), cy + ry * sin(a)]); } return p; }
  function heartRing(cx, cz, s) {   // a heart (in x, z: z up), s = its half width
    const p = [];
    for (let k = 0; k < 24; k++) { const a = (k / 24) * 2 * PI, x = 16 * Math.pow(sin(a), 3), y = 13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a); p.push([cx + x * s / 16, cz + y * s / 16]); }
    return p;
  }

  // ---------------------------------------------------------------------------------------------- the renderer
  // the four views: the piece turned so its front (+y) faces S, E, N or W; world x right, world y toward the camera
  const r2 = (v) => Math.round(v * 100) / 100;
  const ROT = {
    S: { f: (x, y) => [x, y], i: (x, y) => [x, y] },
    E: { f: (x, y) => [y, -x], i: (x, y) => [-y, x] },
    N: { f: (x, y) => [-x, -y], i: (x, y) => [-x, -y] },
    W: { f: (x, y) => [-y, x], i: (x, y) => [y, -x] },
  };
  // any of the 8 views (P5): the registry v2's turn (art3d/interior3d.js); the light stays upper left on the screen
  const rotOf = (rot) => ROT[rot] || (I.turn ? I.turn(rot) : ROT.S);
  const footAt = (w, d, rot) => (I.footAt ? I.footAt({ w, d }, rot) : rot === "E" || rot === "W" ? { w: d, d: w } : { w, d });
  // ---- parametric size (P5): every solid either stretches along an axis (the long ones: a bed's rails and mattress, a
  // shelf's boards) or moves with the edge / spot it belongs to (posts, knobs, feet), so turned parts stay round. A solid's
  // stretch is an affine map per axis (x' = s·x + t), undone on the ray before it's tested.
  function axisMap(lo, hi, half, s, zAxis) {
    if (s === 1) return null;
    const ext = hi - lo;
    if (zAxis) return lo < 0.6 || ext >= 0.25 * half ? { m: "s", s } : { m: "t", d: lo * (s - 1) };
    if (lo < -0.01 && hi > 0.01 && ext >= 0.5 * half) return { m: "s", s };
    if (hi > half - 2.6 || lo < -half + 2.6) return { m: "t", d: (hi > -lo ? hi : lo) * (s - 1) };
    return { m: "t", d: ((lo + hi) / 2) * (s - 1) };
  }
  function stretchModel(model, w0, d0, st) {
    for (const P of model.prims) {
      const b = P.obb, mx = axisMap(b[0] - w0 / 2, b[3] - w0 / 2, w0 / 2, st.sx), my = axisMap(b[1] - d0 / 2, b[4] - d0 / 2, d0 / 2, st.sy), mz = axisMap(b[2], b[5], st.H, st.sz, true);
      if (!mx && !my && !mz) continue;
      const S = [mx && mx.m === "s" ? mx.s : 1, my && my.m === "s" ? my.s : 1, mz && mz.m === "s" ? mz.s : 1];
      const Tr = [mx && mx.m === "t" ? mx.d + (w0 * st.sx - w0) / 2 : 0, my && my.m === "t" ? my.d + (d0 * st.sy - d0) / 2 : 0, mz && mz.m === "t" ? mz.d : 0];
      if (S[0] === 1 && S[1] === 1 && S[2] === 1 && !Tr[0] && !Tr[1] && !Tr[2]) continue;
      P.S = S; P.Tr = Tr; P.obb0 = b; P.obb = [b[0] * S[0] + Tr[0], b[1] * S[1] + Tr[1], b[2] * S[2] + Tr[2], b[3] * S[0] + Tr[0], b[4] * S[1] + Tr[1], b[5] * S[2] + Tr[2]];
    }
  }
  const unS = (P, v) => (P.S ? [(v[0] - P.Tr[0]) / P.S[0], (v[1] - P.Tr[1]) / P.S[1], (v[2] - P.Tr[2]) / P.S[2]] : v);
  const LW = nrm([-0.5, 0.35, 0.8]);                   // the light: from the upper left, a little toward us
  const VW = nrm([0, 1, 1]);
  const HW = nrm([LW[0] + VW[0], LW[1] + VW[1], LW[2] + VW[2]]);
  const hexCache = new Map();
  function col(c) {
    if (typeof c === "number") return c;
    let v = hexCache.get(c);
    if (v === undefined) { const h = c.replace("#", ""); v = ((255 << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0; hexCache.set(c, v); }
    return v;
  }
  function tone(R, a, X, Y, three) {
    if (three) a += ((X + Y) & 1) ? 0.035 : -0.035;
    return a > 0.72 ? R[0] : a > 0.4 ? R[1] : a > 0.13 ? R[2] : R[3];
  }

  // render a model (built for a rot-S footprint w × d) in a look { k, three, OUT, pal } from a rotation
  function render(model, w, d, rot, look) {
    const k = look.k, three = look.three, Rt = rotOf(rot), prims = model.prims, M = look.pal;
    const cx = w / 2, cy = d / 2, FT = footAt(w, d, rot);
    const D = FT.d, WW = FT.w;
    // object ↔ world
    const toObjV = (vx, vy) => Rt.i(vx, vy);
    const dObj = (() => { const v = toObjV(0, 1); return [v[0], v[1], 1]; })();
    const LO = (() => { const v = toObjV(LW[0], LW[1]); return [v[0], v[1], LW[2]]; })();
    const nWorld = (n) => { const v = Rt.f(n[0], n[1]); return [v[0], v[1], n[2]]; };
    // each solid's box on the screen
    let sx0 = -WW / 2, sx1 = WW / 2, sy0 = D / 2, sy1 = D / 2;
    const vis = [];
    for (const P of prims) {
      const b = P.obb; let a0 = INF, a1 = -INF, b0 = INF, b1 = -INF;
      for (const x of [b[0], b[3]]) for (const y of [b[1], b[4]]) for (const z of [b[2], b[5]]) { const v = Rt.f(x - cx, y - cy), sy = v[1] - z; a0 = min(a0, v[0]); a1 = max(a1, v[0]); b0 = min(b0, sy); b1 = max(b1, sy); }
      P.sb = [a0 - 0.6, b0 - 0.6, a1 + 0.6, b1 + 0.6];
      if (!P.ghost) { sx0 = min(sx0, a0); sx1 = max(sx1, a1); sy0 = min(sy0, b0); sy1 = max(sy1, b1); vis.push(P); }
    }
    const W = Math.ceil((sx1 - sx0) * k) + 3, H = Math.ceil((sy1 - sy0) * k) + 3;
    const ox = sx0 - 1 / k, oy = sy0 - 1 / k;         // world screen coords of the canvas's (0, 0) corner
    const N = W * H;
    const pid = new Int32Array(N).fill(-1), T = new Float32Array(N), A = new Float32Array(N), fixed = new Array(N), ramp = new Array(N);
    const face = new Int32Array(N), ghostT = new Float32Array(N).fill(-INF), glassy = new Uint8Array(N), TU = new Map();
    const toLocal = (P, v, isDir) => {
      if (P.S) v = isDir ? [v[0] / P.S[0], v[1] / P.S[1], v[2] / P.S[2]] : unS(P, v);
      if (!P.R) return v;
      if (isDir) return mulMt(P.R, v);
      return (() => { const q = mulMt(P.R, [v[0] - P.at[0], v[1] - P.at[1], v[2] - P.at[2]]); return [q[0] + P.at[0], q[1] + P.at[1], q[2] + P.at[2]]; })();
    };
    const shadowPrims = prims.filter((P) => P.cast);
    function inShadow(p, self) {
      for (const Q of shadowPrims) {
        const bb = Q.obb;   // a quick box test along the light
        let lo = 0.02, hi = 80;
        for (let a = 0; a < 3; a++) {
          if (abs(LO[a]) < EPS) { if (p[a] < bb[a] - 0.01 || p[a] > bb[a + 3] + 0.01) { lo = 1; hi = 0; break; } continue; }
          let t0 = (bb[a] - p[a]) / LO[a], t1 = (bb[a + 3] - p[a]) / LO[a]; if (t0 > t1) [t0, t1] = [t1, t0];
          lo = max(lo, t0); hi = min(hi, t1); if (lo > hi) break;
        }
        if (lo > hi) continue;
        if (hitAny(Q, toLocal(Q, p, false), toLocal(Q, LO, true), Q === self ? 0.35 : 0.05)) return true;
      }
      return false;
    }
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const sx = ox + (X + 0.5) / k, sy = oy + (Y + 0.5) / k;
      const ob = toObjV(sx, sy), o = [ob[0] + cx, ob[1] + cy, 0];
      let best = null, bestP = null, glassH = null, glassP = null, gT = -INF;
      for (const P of prims) {
        const sb = P.sb; if (sx < sb[0] || sx > sb[2] || sy < sb[1] || sy > sb[3]) continue;
        const h = hitMax(P, toLocal(P, o, false), toLocal(P, dObj, true)); if (!h) continue;
        if (P.ghost) { if (h.t > gT) gT = h.t; continue; }
        if (P.glass) { if (!glassH || h.t > glassH.t) { glassH = h; glassP = P; } continue; }
        if (!best || h.t > best.t) { best = h; bestP = P; }
      }
      const i = Y * W + X;
      ghostT[i] = gT;
      // see-through glass: only its sheen (diagonal streaks) and its rim show
      if (glassH && (!best || glassH.t > best.t)) {
        const p = [o[0] + glassH.t * dObj[0], o[1] + glassH.t * dObj[1], glassH.t];
        const s = (((p[0] + p[1] * 0.3 - p[2] * 0.75) % 17) + 17) % 17;
        glassy[i] = 1;
        if (s < 0.7) { pid[i] = prims.indexOf(glassP); T[i] = glassH.t; fixed[i] = M.glass[0]; continue; }
      }
      if (!best) continue;
      const P = bestP, t = best.t, p = [o[0] + t * dObj[0], o[1] + t * dObj[1], t];
      let n = best.n; if (P.R) n = mulM(P.R, n); n = nrm(n);
      const nU = n, pU = unS(P, p); if (P.S) n = nrm([n[0] / P.S[0], n[1] / P.S[1], n[2] / P.S[2]]);
      const nw = nWorld(n);
      let a = P.flat ? 0.5 : 0.25 + 0.7 * dot3(nw, LW);
      if (P.recv && dot3(n, LO) > 0 && inShadow([p[0] + n[0] * 0.05, p[1] + n[1] * 0.05, p[2] + n[2] * 0.05], P)) a -= 0.24;
      a += P.lit;
      if (P.grain) {   // the grain runs along an axis; across it the streaks wave
        const ga = { x: 0, y: 1, z: 2 }[P.grain], an = abs(nU[0]) > 0.7 ? 0 : abs(nU[1]) > 0.7 ? 1 : 2;
        const al = ga !== an ? pU[ga] : pU[(an + 1) % 3], acr = ga !== an ? pU[3 - ga - an] : pU[(an + 2) % 3], sd = P.seed;
        if (three) { const wave = sin(al * 0.21 + acr * 1.15 + sd) + sin(al * 0.067 + sd * 2); if (abs(wave) < 0.085) a -= 0.22; else if (wave > 1.7) a += 0.18; }
        else if (hash(floor(al / 5) + sd * 13, floor(acr) + sd) > 0.86 && floor(al) % 5 < 3) a -= 0.3;
      }
      if (P.shiny) { const sp = dot3(nw, HW); if (sp > 0.93) a = 1.2; }
      let R = M[P.mat] || M.wood, fx = null;
      if (P.paint) {
        const r = P.paint({ p: pU, pl: P.R ? toLocal(P, p, false) : pU, n: nU, nl: P.R ? mulMt(P.R, nU) : nU, nw, a, M, look, X, Y, three, k, bb: P.bb });
        if (typeof r === "string") fx = r;
        else if (typeof r === "number") a = r;
        else if (r && typeof r === "object") { if (r.mat) R = M[r.mat] || R; if (r.a !== undefined) a = r.a; if (r.c) fx = r.c; }
      }
      pid[i] = prims.indexOf(P); T[i] = t; A[i] = a; ramp[i] = R; fixed[i] = fx;
      if (R.tex && V.TexMap) TU.set(i, V.TexMap.uv(R, pU[0], pU[1], pU[2], nU[0], nU[1], nU[2], rot));   // (TEX: shared/texmap.js)
      face[i] = abs(nw[2]) > 0.75 ? 1 : nw[1] > 0.5 ? 2 : nw[0] < -0.5 ? 3 : nw[0] > 0.5 ? 4 : 5;
    }
    // detail solids too small to catch a pixel's centre: give them one
    prims.forEach((P, idx) => {
      if (!P.dot || P.ghost) return;
      for (let i = 0; i < N; i++) if (pid[i] === idx) return;
      const b = P.obb, c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2], v = Rt.f(c[0] - cx, c[1] - cy);
      const X = floor((v[0] - ox) * k), Y = floor((v[1] - c[2] - oy) * k); if (X < 0 || Y < 0 || X >= W || Y >= H) return;
      const i = Y * W + X, tc = c[2] + (c[1] - cy) * 0;   // (its depth, roughly: in front of what it sits on)
      if (pid[i] >= 0 && prims[pid[i]].obb && T[i] > c[2] + 4) return;
      pid[i] = idx; T[i] = tc + 50; A[i] = 0.62; ramp[i] = M[P.mat] || M.wood; fixed[i] = null; face[i] = 2;
    });
    // bevels (3D): a lit edge along the top/left of a board, a dark one along its bottom/right
    const A2 = A.slice();
    if (three) for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = Y * W + X, q = pid[i]; if (q < 0 || fixed[i] || !prims[q].bevel) continue;
      const other = (j) => j < 0 || pid[j] !== q || face[j] !== face[i];
      const up = Y > 0 ? i - W : -1, lf = X > 0 ? i - 1 : -1, dn = Y < H - 1 ? i + W : -1, rt = X < W - 1 ? i + 1 : -1;
      const diffPrim = (j) => j < 0 || pid[j] !== q;
      if (other(up) || other(lf)) A2[i] = max(A[i], A[i] + 0.26);
      else if ((diffPrim(dn) && !(dn >= 0 && pid[dn] >= 0 && T[dn] > T[i] + 0.5)) || diffPrim(rt)) A2[i] = A[i] - 0.3;
    }
    // the colours
    const px = new Uint32Array(N);
    for (let i = 0; i < N; i++) { if (pid[i] < 0) continue; const q = !fixed[i] && TU.size ? TU.get(i) : null; px[i] = col(fixed[i] || (q ? V.TexMap.texel(ramp[i], V.TexMap.idx(A2[i], i % W, (i / W) | 0, three), q[0], q[1], k, three) : tone(ramp[i], A2[i], i % W, (i / W) | 0, three))); }
    // behind glass: a cool, pale cast
    let gt = null;   // (read only where there is glass: the colour regions record what a piece reads)
    for (let i = 0; i < N; i++) if (glassy[i] && pid[i] >= 0 && !prims[pid[i]].glass) { if (gt === null) gt = col(M.glass[0]); const v = px[i], m = (sh) => ((((v >>> sh) & 255) * 0.72 + ((gt >>> sh) & 255) * 0.28) | 0) << sh; px[i] = ((255 << 24) | m(16) | m(8) | m(0)) >>> 0; }
    // inner lines: a pixel beside a nearer part takes its own deepest tone (as the rig does)
    const tau = three ? 1.0 : 1.4, line = new Uint8Array(N);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = Y * W + X, q = pid[i]; if (q < 0) continue;
      for (const j of [X > 0 ? i - 1 : -1, X < W - 1 ? i + 1 : -1, Y > 0 ? i - W : -1, Y < H - 1 ? i + W : -1]) {
        if (j < 0) continue; const r = pid[j]; if (r < 0 || r === q) continue;
        const Pq = prims[q], Pr = prims[r];
        if (Pq.g !== undefined && Pq.g === Pr.g) continue;
        if (!Pr.ink || Pr.glass) continue;
        if (T[j] - T[i] > (Pr.inkTau ?? tau)) { line[i] = 1; break; }
      }
    }
    for (let i = 0; i < N; i++) if (line[i]) px[i] = col(ramp[i] ? ramp[i][3] : look.OUT);
    // the outline
    const OUT = col(look.OUT), filled = new Uint8Array(N);
    for (let i = 0; i < N; i++) if (pid[i] >= 0) filled[i] = 1;
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = Y * W + X; if (filled[i]) continue;
      if ((X > 0 && filled[i - 1]) || (X < W - 1 && filled[i + 1]) || (Y > 0 && filled[i - W]) || (Y < H - 1 && filled[i + W])) px[i] = OUT;
    }
    // what lies in front of a sleeper (beds): the "over" layer
    let over = null;
    if (prims.some((P) => P.ghost || P.layer === "over")) {
      // a part (all solids sharing its g) is over the sleeper if it's on the over layer or if it passes in front of the
      // sleeper's room anywhere — then all of it is, so footboards and near rails come whole
      const m = new Uint8Array(N), gk = (q) => (prims[q].og !== undefined ? "g" + prims[q].og : prims[q].g !== undefined ? "g" + prims[q].g : "p" + q), cnt = new Map();
      for (let i = 0; i < N; i++) { const q = pid[i]; if (q < 0) continue; if (!prims[q].under && ghostT[i] > -INF && T[i] > ghostT[i] + 0.4) cnt.set(gk(q), (cnt.get(gk(q)) || 0) + 1); }
      for (let i = 0; i < N; i++) { const q = pid[i]; if (q < 0) continue; if (prims[q].layer === "over" || (!prims[q].under && (cnt.get(gk(q)) || 0) >= 2)) m[i] = 1; }
      over = new Uint32Array(N);
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
        const i = Y * W + X;
        if (m[i]) { over[i] = px[i]; continue; }
        if (px[i] && (pid[i] < 0 || line[i]) && ((X > 0 && m[i - 1]) || (X < W - 1 && m[i + 1]) || (Y > 0 && m[i - W]) || (Y < H - 1 && m[i + W]))) over[i] = px[i];
      }
    }
    // where world points land on this canvas
    const toPx = (wx, wy, z) => ({ x: Math.round((wx - ox) * k * 100) / 100, y: Math.round((wy - z - oy) * k * 100) / 100 });
    const anc = toPx(0, D / 2, 0);
    return { W, H, px, over, ax: anc.x, ay: anc.y, D, WW, k, toPx, objToWorld: (x, y) => Rt.f(x - cx, y - cy), dbg: FB._dbg ? { pid, A, A2, T } : null };
  }
  function toCanvas(W, H, px) {
    const c = root.document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), id = g.createImageData(W, H); new Uint32Array(id.data.buffer).set(px); g.putImageData(id, 0, 0);
    return c;
  }

  // ---------------------------------------------------------------------------------------------- surface patterns
  // where a point lies on a draped cloth (top, then down its sides): [u, v] in cloth px
  function clothUV(h, top, x0, x1, y0, y1) {
    const p = h.p, n = h.n;
    if (n[2] > 0.6) return [p[0], p[1]];
    if (abs(n[1]) >= abs(n[0])) return [p[0], (n[1] > 0 ? y1 + (top - p[2]) : y0 - (top - p[2]))];
    return [n[0] > 0 ? x1 + (top - p[2]) : x0 - (top - p[2]), p[1]];
  }
  // a quilt's colour at (u, v) for a light a (the look's own quilt colours for Pip's patchwork)
  // (P5 + W2b) the quilt pattern library (art3d/lib-structure3d.js, Village.StructLib.Quilts: 9 patterns with colour
  // regions): any of its patterns on any bed — its own name when the beds don't have one ("crazy", "sunbonnet", "geese",
  // "wholecloth"), or "lib:<id>" for its version of one they do. Its regions read the quilt ramps (quiltCream, quiltRed…)
  const LIBQ_REG = { linen: "quiltCream", quilt: "quiltRed", quilt2: "quiltGold", quilt3: "quiltBlue", quilt4: "quiltGreen", quilt5: "quiltOrange", quilt6: "quiltPurple" };
  const LIBQ_EXTRA = ["crazy", "sunbonnet", "geese", "wholecloth"];
  function libQuilt(name) {
    const L = V.StructLib && V.StructLib.Quilts, id = String(name || "").replace(/^lib:/, "");
    return L && L.LIST && L.LIST[id] ? { kind: "lib", id, label: L.LIST[id].label } : null;
  }
  function quiltAt(Q, h, u, v) {
    const a = h.a, three = h.three, M = h.M, pick = (q) => (a > 0.62 ? q[0] : a > 0.3 ? q[1] : q[2]);
    if (Q.kind === "lib") {
      const L = V.StructLib && V.StructLib.Quilts, R = {}, MAT = (I.kit && I.kit.MAT) || {};
      for (const [rk, mk] of Object.entries(LIBQ_REG)) R[rk] = M[mk] || MAT[mk];
      if (L && R.quilt && R.linen) return L.colour(Q.id, u, v, R, a, { tone: (Rr, aa, X, Y) => tone(Rr, aa, X, Y, three) }, h.X, h.Y);
      return pick(M.quilt[0]);
    }
    switch (Q.kind) {
      case "patch": {
        const i = floor(u / 6), j = floor(v / 6), q = M.quilt[(((i + j * 2) % 6) + 6) % 6];
        if (floor(u) % 6 === 5 || floor(v) % 6 === 5) return q[2];
        if (three && floor(v) % 6 === 0 && floor(u) % 2 === 0 && a > 0.3) return "#fff4dc";
        return pick(q);
      }
      case "ring": {
        const cx = 9, gx = ((u % cx) + cx) % cx, gy = ((v % cx) + cx) % cx, dd = Math.hypot(gx - cx / 2, gy - cx / 2), n = floor(u / cx) + floor(v / cx);
        if (abs(dd - 3.6) < (three ? 0.9 : 1.1)) { const c = M.ring[(((n + floor(Math.atan2(gy - cx / 2, gx - cx / 2) * 2 / PI + 4)) % M.ring.length) + M.ring.length) % M.ring.length]; return a < 0.3 ? M.cream[2] : c; }
        return tone(M.cream, a + 0.1 - (three && (floor(u) + floor(v)) % 4 === 0 ? 0.08 : 0), h.X, h.Y, three);
      }
      case "log": {   // log cabin blocks (8 px): a red centre, strips round it, light on one diagonal half, dark on the other
        const s = 8, gx = ((u % s) + s) % s, gy = ((v % s) + s) % s, ring = floor(max(abs(gx - 3.5), abs(gy - 3.5)));
        if (ring === 0) return pick(Q.centre);
        const light = gx + gy < 7.5, bi = floor(u / s) + floor(v / s) * 3;
        const L = Q.cols.length, q = light ? Q.cols[(((ring + bi) % L) + L) % L] : Q.dark;
        if ((gx === 0 || gy === 0) && three) return q[2];
        return pick(q);
      }
      case "nine": {
        const s = 3, i = floor(u / s), j = floor(v / s), blk = (floor(i / 3) + floor(j / 3)) % 2;
        const q = blk ? ((i + j) % 2 ? Q.a : Q.b) : Q.b;
        if (blk === 0 && three && (floor(u) + floor(v)) % 5 === 0) return Q.a[1];
        return pick(q);
      }
      case "check": { const q = (floor(u / 3) + floor(v / 3)) % 2 ? Q.a : Q.b; return pick(q); }
      case "star": {
        const s = 12, gx = ((u % s) + s) % s - 6, gy = ((v % s) + s) % s - 6, ax = abs(gx), ay = abs(gy);
        let q = Q.b; if (ax < 2 && ay < 2) q = Q.c; else if ((ax < 2 && ay < 6 && ay - 2 < 2 - ax + 2) || (ay < 2 && ax < 6 && ax - 2 < 2 - ay + 2)) q = Q.a;
        return pick(q);
      }
    }
    return pick(M.quilt[0]);
  }
  // how far a hit lies from the nearest edge of its face (on the solid's own bounding box)
  function edgeDist(h) {
    const b = h.bb, p = h.pl, n = h.nl; if (!b) return 9;
    const ex = min(p[0] - b[0], b[3] - p[0]), ey = min(p[1] - b[1], b[4] - p[1]), ez = min(p[2] - b[2], b[5] - p[2]);
    return abs(n[0]) > 0.6 ? min(ey, ez) : abs(n[1]) > 0.6 ? min(ex, ez) : min(ex, ey);
  }
  // little paint helpers
  const seamsZ = (step, z0 = 0) => (h) => { const f = (((h.p[2] - z0) % step) + step) % step; return f < 0.85 / h.k * 0.9 && h.n[2] < 0.5 ? h.a - 0.45 : null; };
  function keyhole(cx, cz) { return (h) => (abs(h.p[0] - cx) < 0.5 && h.p[2] > cz - 1.2 && h.p[2] < cz + 0.8 && h.n[1] > 0.5 ? "#1d1630" : null); }

  // ---------------------------------------------------------------------------------------------- the pieces
  const PIECES = {};
  function piece(name, meta, build) { PIECES[name] = { name, meta, build }; }
  FB.PIECES = PIECES;
  FB.parts = { Model, archRing, ellRing, heartRing, clothUV, quiltAt, seamsZ, keyhole, hash, rng };

  // ---- shared furniture parts -------------------------------------------------------------------------------------
  // a wooden knob (turned): pokes out of a front face at (x, yf, z)
  function knob(m, x, yf, z, r, mat = "woodL", o) { m.cyl("y", yf - 0.2, yf + r * 0.5, x, z, r * 0.55, r * 0.55, mat, Object.assign({ ink: false, dot: true }, o)); return m.ell(x, yf + r * 0.55, z, r, r * 0.8, r, mat, Object.assign({ ink: false, dot: true, shiny: mat === "brass" || mat === "gilt" }, o)); }
  // a drawer front (slightly proud) with its knobs
  function drawer(m, x0, x1, z0, z1, yf, mat, knobs, o = {}) {
    m.box(x0, yf - 0.4, z0, x1, yf + 0.35, z1, mat, { grain: "x", g: o.g, seed: x0 * 3 + z0 });
    for (const kx of knobs) { if (o.pull === "bail") { m.box(kx - 2, yf + 0.3, (z0 + z1) / 2 + 0.2, kx + 2, yf + 0.7, (z0 + z1) / 2 + 1.1, "brass", { ink: false, dot: true, shiny: true }); m.cyl("x", kx - 1.8, kx + 1.8, yf + 1, (z0 + z1) / 2 - 0.6, 0.35, 0.35, "brass", { ink: false, dot: true }); } else knob(m, kx, yf + 0.35, (z0 + z1) / 2, o.kr ?? 1.1, o.km ?? "woodL"); }
  }
  // a panelled door: a frame (stiles, rails) round sunk / raised panels
  function panelDoor(m, x0, x1, z0, z1, yf, mat, o = {}) {
    const g = o.g ?? "door" + x0 + "_" + z0, rot = o.rot;
    m.box(x0, yf - 0.6, z0, x1, yf, z1, mat, { grain: "z", g, rot, seed: x0 + z0 });
    const panels = o.panels || [[z0 + 2.5, z1 - 2.5]];
    for (const [pa, pb] of panels) m.box(x0 + 2.2, yf - 0.3, pa, x1 - 2.2, yf + 0.35, pb, mat, { grain: "z", g, rot, seed: x0 + pa + 5, lit: -0.04 });
  }
  // bracket feet / bun feet / a plinth under a case from x0..x1, y0..y1
  function feet(m, kind, x0, x1, y0, y1, zt, mat) {
    if (kind === "bun") { for (const x of [x0 + 2.2, x1 - 2.2]) for (const y of [y0 + 2.2, y1 - 2.2]) m.ell(x, y, zt * 0.55, 2.4, 2.4, zt * 0.62, mat, { g: "feet" }); return; }
    if (kind === "bracket") {
      for (const [xa, xb] of [[x0, x0 + 5], [x1 - 5, x1]]) {
        const left = xa === x0;
        m.prism("y", y1 - 1.6, y1, [[xa, 0], [xb, 0], ...(left ? [[xb, zt * 0.45], [xb - 1.4, zt * 0.55], [xa + 2.6, zt * 0.62]] : [[xa + 2.4, zt * 0.62], [xa + 1.4, zt * 0.55], [xa, zt * 0.45]]), [left ? xb : xa, zt], [left ? xa : xb, zt]].map((p) => p), mat, { g: "feet", grain: "x" });
        for (const y of [y0 + 0.2]) m.box(xa, y, 0, xb, y1 - 1.6, zt, mat, { g: "feet", grain: "y" });
      }
      m.box(x0 + 5, y1 - 1.2, zt - 1.6, x1 - 5, y1, zt, mat, { g: "feet", grain: "x" });
      return;
    }
    if (kind === "turned") { for (const x of [x0 + 2, x1 - 2]) for (const y of [y0 + 2, y1 - 2]) m.lathe(x, y, [[0, 1.1], [0.6, 1.6], [zt * 0.5, 2.0], [zt, 1.6]], mat, { g: "feet" }); return; }
    m.box(x0, y0, 0, x1, y1, zt, mat, { grain: "x", g: "feet" });
  }
  // a cornice: stepped mouldings round the top of a case (x0..x1, y0..y1) from z up
  function cornice(m, x0, x1, y0, y1, z, mat, steps = [[0.4, 1.4], [1.2, 1.2], [0.6, 1]]) {
    let zz = z;
    for (const [ov, hgt] of steps) { m.box(x0 - ov, y0, zz, x1 + ov, y1 + ov, zz + hgt, mat, { grain: "x", g: "cornice" + zz }); zz += hgt; }
    return zz;
  }
  // a row of books on a shelf from x0 to x1, standing on z, backs against y0, spines out to ≈ yf
  const BINDINGS = ["bkRed", "bkBlue", "bkGreen", "bkBrown", "bkOx", "bkTan", "bkBlack", "bkPlum", "bkTeal"];
  function books(m, x0, x1, z, yb, yf, hmax, seed, o = {}) {
    const r = rng(seed); let x = x0 + 0.3;
    const spine = (zt, zb, mat) => (h) => {
      if (h.n[2] > 0.6) return h.a > 0.6 ? "#f4ecd8" : "#d6caae";                     // the page tops
      const zz = h.p[2];
      if (abs(zz - (zt - 1.1)) < 0.35 || abs(zz - (zb + 1.1)) < 0.35) return h.three ? "#f0c860" : "#e0aa4a";   // gilt bands
      return null;
    };
    while (x < x1 - 1.2) {
      if (o.gaps && r() < o.gaps) { x += 1.5 + r() * 3; continue; }
      const bw = 1.4 + r() * 1.6, bh = hmax * (0.62 + r() * 0.36), bd = (yf - yb) * (0.75 + r() * 0.25), mat = BINDINGS[floor(r() * BINDINGS.length)];
      if (x + bw > x1) break;
      const lean = o.lean !== false && r() < 0.09 && x + bw + 3 < x1;
      if (lean) { m.box(x, yf - bd, z, x + bw, yf, z + bh, mat, { rot: [["y", 0.32, [x + bw, 0, z]]], paint: spine(z + bh, z, mat), g: "bk" + x }); x += bw + bh * 0.3; continue; }
      m.box(x, yf - bd, z, x + bw, yf, z + bh, mat, { paint: spine(z + bh, z, mat), g: "bk" + x, bevel: true });
      x += bw + 0.05;
    }
  }
  // a stack of books lying flat
  function bookStack(m, x, y, z, n, seed) {
    const r = rng(seed); let zz = z;
    for (let i = 0; i < n; i++) { const w = 6 + r() * 3, d = 4 + r() * 1.5, h = 1.1 + r() * 0.8, mat = BINDINGS[floor(r() * BINDINGS.length)], dx = (r() - 0.5) * 1.2; m.box(x + dx, y, zz, x + dx + w, y + d, zz + h, mat, { paint: (hh) => (hh.n[0] > 0.6 || hh.n[1] < -0.6 ? "#efe6c8" : null), g: "stk" + i + "_" + seed }); zz += h; }
    return zz;
  }

  FB.helpers = { knob, drawer, panelDoor, feet, cornice, books, bookStack };
  FB._render = render; FB._toCanvas = toCanvas; FB._tone = tone;

  // FB.build(name, state, opts) → { model, w, d }
  FB.build = function (name, state, opts) {
    const P = PIECES[name]; if (!P) return null;
    const m = Model(), r = P.build(m, state, opts || {}) || {};
    return { model: m, w: P.meta.foot.w, d: P.meta.foot.d, extra: r };
  };

  // ---------------------------------------------------------------------------------------------- paint + register
  // paint a piece in a look from a rotation → the sprite record
  // opts: { quilt (beds), ramps (the registry's colour regions: already in look.pal), params { w, d, h, quilt }, scale
  // (the look's k carries it; the world-px results are scaled here) }
  function paramsOf(P, p) {
    const q = P.meta.params; if (!p || !q) return null;
    const g = (k) => { const r = q[k]; if (!r || r.min == null || p[k] == null || !isFinite(+p[k])) return 1; return Math.max(r.min, Math.min(r.max, +p[k])) / r.def; };
    const sx = g("w"), sy = g("d"), sz = g("h");
    return sx === 1 && sy === 1 && sz === 1 ? null : { sx, sy, sz, H: q.h ? q.h.def : P.meta.H || 30 };
  }
  function paintPiece(name, state, rot, look, opts) {
    const P = PIECES[name]; if (!P) return null;
    opts = opts || {};
    const st = P.meta.states && P.meta.states.includes(state) ? state : (P.meta.states || ["default"])[0];
    const ST = paramsOf(P, opts.params), bo = opts.params && opts.params.quilt && !opts.quilt ? Object.assign({}, opts, { quilt: opts.params.quilt }) : opts;
    const b = FB.build(name, st, bo);
    let w = b.w, d = b.d, xo = (v) => v, yo = (v) => v, zo = (v) => v;
    if (ST) {
      stretchModel(b.model, b.w, b.d, ST); w = b.w * ST.sx; d = b.d * ST.sy;
      xo = (v) => v * ST.sx; yo = (v) => v * ST.sy;   // (spots: proportional)
      zo = (v) => { let z = -INF; for (const Q of b.model.prims) { const o = Q.obb0 || Q.obb; if (abs(o[5] - v) < 0.35) z = Math.max(z, Q.obb[5]); } return z === -INF ? v * ST.sz : z; };
    }
    const R = render(b.model, w, d, rot, look), sc = opts.scale || 1;
    const out = { c: toCanvas(R.W, R.H, R.px), ax: R.ax, ay: R.ay, anchor: { x: R.ax, y: R.ay }, k: look.k };
    if (R.over) out.over = toCanvas(R.W, R.H, R.over);
    out.solid = { x0: (-R.WW / 2) * sc, y0: -R.D * sc, x1: (R.WW / 2) * sc, y1: 0 };
    if (I.footPoly && I.turn && I.turn(rot).diag) out.solidPoly = I.footPoly({ w, d }, rot).map(([x, y]) => [r2(x * sc), r2(y * sc)]);
    if (ST || sc !== 1) { out.foot = { w: r2(w * sc), d: r2(d * sc) }; }
    const wpt = (x, y) => { const v = R.objToWorld(xo(x), yo(y)); return { x: r2(v[0] * sc), y: r2((v[1] - R.D / 2) * sc) }; };
    const L = b.extra.lie;
    if (L) {   // the sleeper: hips, head, feet (object) → world rel. the anchor and sprite px
      const hip = wpt(L.x, L.y), head = wpt(L.hx, L.hy), foot = wpt(L.fx, L.fy), lz = zo(L.z);
      const sp = R.toPx(hip.x / sc, hip.y / sc + R.D / 2, lz), hp = R.toPx(head.x / sc, head.y / sc + R.D / 2, lz);
      out.lie = { x: hip.x, y: hip.y, z: r2(lz * sc), dir: I.dirAt ? I.dirAt("N", rot) : { S: "N", E: "W", N: "S", W: "E" }[rot], head: { x: head.x, y: head.y }, feet: { x: foot.x, y: foot.y }, sx: sp.x, sy: sp.y, hx: hp.x, hy: hp.y, len: r2(L.len * (ST ? ST.sy : 1) * sc) };
    }
    if (b.extra.play) { const q = wpt(b.extra.play.x, b.extra.play.y); out.play = { x: q.x, y: q.y }; }
    if (b.extra.surface) out.surface = { z: r2(zo(b.extra.surface) * sc) };
    return out;
  }
  FB.paintPiece = paintPiece;
  FB.look3 = function () { const MAT = I.kit && I.kit.MAT; return { id: "3d", k: 1, three: true, OUT: "#1d1630", pal: Object.assign({}, HOUSE, MAT || {}, EXTRA) }; };
  FB.EXTRA = EXTRA; FB.HOUSE = HOUSE;
  let LOOK3 = null;
  const look3 = () => LOOK3 || (I.kit && I.kit.MAT ? (LOOK3 = FB.look3()) : FB.look3());
  FB.paint = function (style, name, state, rot, opts) { const look = style === "2d" ? (FB.look2 ? FB.look2() : null) : look3(); return look ? paintPiece(name, state, rot || "S", look, opts) : null; };
  FB.list = () => Object.keys(PIECES);
  // the meta every rotation shares (plus the lie / play spots for all four, in world px rel. the anchor)
  const ROTS = I.ROTS8 || ["S", "E", "N", "W"];
  function publicMeta(P) {
    const m = Object.assign({ rots: ROTS.slice(), mirrorEW: false, era: "1890s", mount: "floor", library: "B", anchor: "the middle of the footprint's front edge on the floor (get(): anchor { x, y } in sprite px, per rotation)" }, P.meta);
    m.solid = { x0: -m.foot.w / 2, y0: -m.foot.d, x1: m.foot.w / 2, y1: 0 };
    m.caps = { scale: "model", pal: true, params: Boolean(P.meta.params) };
    if (P.meta.sleeps) m.palettes = Object.fromEntries(Object.keys(QUILTS).concat(LIBQ_EXTRA).map((q) => [q, { quilt: q }]));
    if (I.defineRegions) I.defineRegions(m, () => discover(P.name));
    return m;
  }
  // the colour regions: every material a piece's solids name (all states) plus what its painted details ask for (a quick
  // low-res paint, front and back, through a recording palette)
  function discover(name) {
    const P = PIECES[name], rec = {}, L = look3(), pal = I.recorder(L.pal, rec);
    for (const st of (P.meta.states || ["default"]).slice(0, 4)) {
      const b = FB.build(name, st, {}); for (const Q of b.model.prims) if (!Q.ghost) void pal[Q.mat];
      for (const r of ["S", "N"]) render(FB.build(name, st, {}).model, b.w, b.d, r, Object.assign({}, L, { k: 0.4, pal }));
    }
    return rec;
  }
  FB.discover = discover;
  FB.metaOf = (name) => publicMeta(PIECES[name]);
  FB.registerStyle = function (style, lookFn) {
    for (const name of Object.keys(PIECES)) I.register(style, name, (st, sty, rot, po) => paintPiece(name, st, rot || "S", po && I.kit && I.kit.lookWith ? I.kit.lookWith(lookFn(), po) : lookFn(), po || {}), publicMeta(PIECES[name]));
  };
  // (P5) which pieces take a size: w / d (the footprint) and h (the height)
  const PARAMETRIC = { bed_single: "wd", bed_double: "wd", bed_iron: "wd", bed_trundle: "wd", chest_pips: "w", chest_blanket: "w", chest_cedar: "w", trunk_sea: "w",
    dresser_bureau: "w", drawers_tall: "h", bookshelf_tall: "wh", bookshelf_short: "wh", pantry_shelves: "wh", linen_press: "w", china_hutch: "w" };
  // (registered at the end of the file, once every piece is defined)
  FB._finish3d = function () {
    for (const name of Object.keys(PIECES)) {
      const P = PIECES[name], b = FB.build(name, (P.meta.states || ["default"])[0], {});
      if (b.extra.surface) P.meta.surface = { z: r2(b.extra.surface) };
      if (b.extra.play) { const all = {}; for (const rot of ROTS) { const D = footAt(b.w, b.d, rot).d, v = rotOf(rot).f(b.extra.play.x - b.w / 2, b.extra.play.y - b.d / 2); all[rot] = { x: r2(v[0]), y: r2(v[1] - D / 2) }; } P.meta.play = all.S; P.meta.playAll = all; }
      // (P5) the parametric pieces: their sizes (w, d: the footprint; h: the height) and ranges
      const PM = PARAMETRIC[name];
      if (PM) {
        let H = 0; for (const Q of b.model.prims) if (!Q.ghost) H = Math.max(H, Q.obb[5]); P.meta.H = r2(H);
        const q = (def, a, c) => ({ def: r2(def), min: r2(def * a), max: r2(def * c), step: 1 }), pm = {};
        if (PM.includes("w")) pm.w = q(b.w, 0.6, 2); if (PM.includes("d")) pm.d = q(b.d, 0.75, 1.6); if (PM.includes("h")) pm.h = q(H, 0.6, 1.6);
        if (P.meta.sleeps) pm.quilt = { def: null, of: Object.keys(QUILTS).concat(LIBQ_EXTRA) };
        P.meta.params = pm;
      }
    }
    FB.registerStyle("3d", look3);
    // the lie spots for every rotation (beds), worked out from the model without painting
    for (const name of Object.keys(PIECES)) {
      const P = PIECES[name]; if (!P.meta.sleeps) continue;
      const b = FB.build(name, (P.meta.states || ["made"])[0], {}), L = b.extra.lie; if (!L) continue;
      const all = {};
      for (const rot of ROTS) {
        const D = footAt(b.w, b.d, rot).d, f = (x, y) => { const v = rotOf(rot).f(x - b.w / 2, y - b.d / 2); return { x: r2(v[0]), y: r2(v[1] - D / 2) }; };
        const hip = f(L.x, L.y), head = f(L.hx, L.hy), foot = f(L.fx, L.fy);
        all[rot] = { x: hip.x, y: hip.y, z: L.z, dir: I.dirAt ? I.dirAt("N", rot) : { S: "N", E: "W", N: "S", W: "E" }[rot], head, feet: foot, len: L.len };
      }
      for (const st of ["3d", "2d"]) { const e = I.sprites[st] && I.sprites[st][name]; if (e) { e.meta.lieAll = all; e.meta.lie = all.S; } }
      P.meta.lieAll = all; P.meta.lie = all.S;
    }
    FB._done3d = true;
    if (FB._wire2d) FB._wire2d();
  };
  // ================================================================================================ BEDS
  // One build for every bed: posts, a headboard and a footboard (each bed its own), side rails, the mattress, the
  // pillows, and the quilt as its own layer (it's what lies over a sleeper): made (smooth, the sheet turned down over its
  // top), slept (pulled up over someone: the hump of a body under it, the pillow dented), unmade (thrown back to the foot
  // in a roll, the sheet rumpled, the pillow askew). The sleeper's room is a ghost solid: whatever is nearer the camera
  // than it (the quilt, a footboard in front, the headboard when it's turned to us) goes in the sprite's `over` layer.
  function bedLayers(m, st, B, opts) {
    const { w, d, mt } = B, qn = opts.quilt || B.quilt, Q = QUILTS[qn] || libQuilt(qn) || QUILTS.patchwork;
    const qy0 = B.qy0, qx0 = 0.5, qx1 = w - 0.5, qz0 = mt - (B.drop ?? 6), top = mt + 0.9;
    // the mattress (ticking under the sheet), the sheet rumpled when it's unmade
    m.box(B.mx0 ?? 2, B.my0 ?? 2.5, mt - (B.mth ?? 5), w - (B.mx0 ?? 2), d - (B.my0 ?? 2.5), mt, "sheet", { g: "bed", under: true, paint: st === "unmade" ? (h) => (h.n[2] > 0.6 ? h.a + (sin(h.p[0] * 0.8 + h.p[1] * 0.4) > 0.8 ? -0.35 : 0) + (sin(h.p[0] * 0.35 - h.p[1] * 0.7) > 0.9 ? 0.2 : 0) : null) : null });
    const qp = (h) => { const uv = clothUV(h, top, qx0, qx1, qy0, d - 1.2); return quiltAt(Q, h, uv[0] - qx0, uv[1] - qy0); };
    const sheetFold = (y0, y1) => m.box(qx0 - 0.15, y0, qz0 + 0.5, qx1 + 0.15, y1, top + 0.4, "sheet", { layer: "over", g: "quilt", bevel: true });
    if (st === "made") {
      m.box(qx0, qy0, qz0, qx1, d - 1.2, top, "sheet", { layer: "over", g: "quilt", paint: qp, bevel: false });
      sheetFold(qy0 - 0.4, qy0 + 2.6);
    } else if (st === "slept") {
      const hy = B.hipY ?? d * 0.55;
      m.box(qx0, qy0, qz0, qx1, d - 1.2, top, "sheet", { layer: "over", g: "quilt", paint: qp, bevel: false });
      m.ell(w / 2, hy, top - 0.6, (qx1 - qx0) * 0.3, (d - qy0) * 0.42, B.hump ?? 3.6, "sheet", { layer: "over", g: "quilt", paint: qp, clip: [[0, 0, -1, -(top - 0.6)]] });
      sheetFold(qy0 - 0.4, qy0 + 2.6);
    } else {
      const fy = qy0 + (d - qy0) * 0.45;
      m.box(qx0, fy, qz0, qx1, d - 1.2, top, "sheet", { layer: "over", g: "quilt", paint: qp, bevel: false });
      m.cyl("x", qx0 - 0.2, qx1 + 0.2, fy + 0.6, top + 0.9, 2.4, 2.1, "sheet", { layer: "over", g: "quilt", paint: (h) => quiltAt(Q, h, h.p[0] - qx0, fy + (h.p[2] - top) * 2 - qy0 + 40) });
      m.cyl("x", qx0 + 2, qx1 - 3, fy + 4.6, top + 0.5, 1.5, 1.2, "sheet", { layer: "over", g: "quilt", paint: (h) => quiltAt(Q, h, h.p[0] - qx0 + 3, h.p[1] - qy0 + h.p[2]) });
    }
    // the pillows (plump; dented where a head lay; knocked askew when it's unmade)
    B.pillows.forEach((px, i) => {
      const askew = st === "unmade" && i === B.pillows.length - 1;
      m.ell(px + (askew ? 2 : 0), B.py + (askew ? 1.5 : 0), mt + 1.9, B.pw, 3.4, 2.2, "pillow", { g: "pillow" + i, under: true, rot: askew ? [["z", 0.3, [px, B.py, mt]]] : null, paint: st === "slept" && i === 0 ? (h) => (Math.hypot((h.p[0] - px) / B.pw, (h.p[1] - B.py) / 3.4) < 0.45 && h.n[2] > 0.5 ? h.a - 0.28 : null) : null });
    });
    // the sleeper's room (never drawn)
    m.ell(w / 2, B.hipY ?? d * 0.5, mt + 3, w * 0.28, (d - B.py) * 0.48, 5, "sheet", { ghost: true });
    return { lie: { x: w / 2, y: B.hipY ?? d * 0.55, z: mt, hx: w / 2, hy: B.py + 0.5, fx: w / 2, fy: d - 5, len: d - B.py - 4 } };
  }
  const BED = { cat: "bed", against: "wall", sleeps: true, states: ["made", "slept", "unmade"], interact: { label: "Sleep" } };
  // Pip's bed (the storm scene's: round knobs on its posts, the arched headboard, a lower footboard, the patchwork quilt)
  piece("bed_single", Object.assign({ label: "Pip's bed (single, patchwork quilt)", foot: { w: 24, d: 50 }, quilt: "patchwork" }, BED), (m, st, opts) => {
    const w = 24, d = 50, R = "wood", K = "woodL";   // (a proper single: long and narrow, about 2:1 — Pip fits lying in it)
    for (const x of [0, w - 4]) {
      m.box(x, 0, 0, x + 4, 4, 26, R, { grain: "z", g: "hp" + x });
      m.box(x - 0.5, -0.5, 25.4, x + 4.5, 4.5, 26.8, R, { g: "hp" + x, grain: "x" });
      m.ell(x + 2, 2, 30, 3.2, 3.2, 3.2, K, { g: "hk" + x, og: "hp" + x });
      m.box(x, d - 4, 0, x + 4, d, 20, R, { grain: "z", g: "fp" + x });
      m.ell(x + 2, d - 2, 23, 3, 3, 3, K, { g: "fk" + x, og: "fp" + x });
    }
    // the headboard and footboard as the storm scene's: an arched top rail over a row of flat slats, a bottom rail
    m.prism("y", 1.2, 2.8, archRing(3.6, w - 3.6, 16.6, 21, 5), R, { grain: "x", g: "hb" });
    m.box(3.6, 1.2, 6, w - 3.6, 2.8, 8.4, R, { grain: "x", g: "hbl" });
    for (let k = 0; k < 4; k++) { const x = 5.2 + k * (w - 10.4 - 2.4) / 3; m.box(x, 1.5, 8.4, x + 2.4, 2.5, 16.8, R, { grain: "z", g: "hs" + k, lit: -0.04 }); }
    m.prism("y", d - 2.8, d - 1.2, archRing(3.6, w - 3.6, 12.6, 16.5, 2.5), R, { grain: "x", g: "fb" });
    m.box(3.6, d - 2.8, 4, w - 3.6, d - 1.2, 6.2, R, { grain: "x", g: "fbl", og: "fb" });
    for (let k = 0; k < 4; k++) { const x = 5.2 + k * (w - 10.4 - 2.4) / 3; m.box(x, d - 2.5, 6.2, x + 2.4, d - 1.5, 12.8, R, { grain: "z", g: "fs" + k, og: "fb", lit: -0.04 }); }
    for (const x of [0.6, w - 3.6]) m.box(x, 4, 4, x + 3, d - 4, 8, R, { grain: "y", g: "rail" });
    return bedLayers(m, st, { w, d, mt: 12, qy0: 12, py: 6.5, pw: 7.5, pillows: [w / 2], quilt: "patchwork" }, opts);
  });
  // Mom's bed (a double in walnut: the tall arched headboard with a heart cut through it, posts with balls, a panelled
  // footboard, two pillows, the double wedding ring quilt)
  piece("bed_double", Object.assign({ label: "Mom's bed (double, wedding-ring quilt)", foot: { w: 40, d: 56 }, quilt: "wedding" }, BED), (m, st, opts) => {
    const w = 40, d = 56, R = "walnut";   // (a double: long, a little wider than a single)
    for (const x of [0, w - 4]) {
      m.box(x, 0, 0, x + 4, 4, 34, R, { grain: "z", g: "hp" + x });
      m.box(x - 0.5, -0.5, 33, x + 4.5, 4.5, 34.4, R, { g: "hp" + x });
      m.ell(x + 2, 2, 36.6, 2.8, 2.8, 2.8, R, { g: "hk" + x, og: "hp" + x });
      m.box(x, d - 4, 0, x + 4, d, 24, R, { grain: "z", g: "fp" + x });
      m.ell(x + 2, d - 2, 26.2, 2.6, 2.6, 2.6, R, { g: "fk" + x, og: "fp" + x });
    }
    m.prism("y", 1, 3, [archRing(3.6, w - 3.6, 6, 28, 4), heartRing(w / 2, 22, 4.2)], R, { grain: "x", g: "hb" });
    m.box(3.6, 1.6, 13, w - 3.6, 3.4, 15, R, { grain: "x", g: "hbr" });
    m.box(3.6, d - 3, 4, w - 3.6, d - 1.2, 19, R, { grain: "x", g: "fb" });
    m.box(5.5, d - 1.3, 6, w / 2 - 1, d - 0.8, 17, R, { grain: "x", g: "fb", lit: -0.05 });
    m.box(w / 2 + 1, d - 1.3, 6, w - 5.5, d - 0.8, 17, R, { grain: "x", g: "fb", lit: -0.05 });
    m.box(3.6, d - 3.4, 19, w - 3.6, d - 0.6, 21.6, R, { grain: "x", g: "fbt" });
    for (const x of [0.6, w - 3.6]) m.box(x, 4, 4, x + 3, d - 4, 8.5, R, { grain: "y", g: "rail" });
    return bedLayers(m, st, { w, d, mt: 14, qy0: 13, py: 7, pw: 8, pillows: [11, w - 11], quilt: "wedding", mth: 6 }, opts);
  });
  // GrandPip's bed (an old black iron bedstead: brass balls on the posts, rails and spindles, a brass medallion; the log
  // cabin quilt he's had for forty years)
  piece("bed_iron", Object.assign({ label: "GrandPip's bed (iron bedstead, log-cabin quilt)", foot: { w: 26, d: 50 }, quilt: "logcabin" }, BED), (m, st, opts) => {
    const w = 26, d = 50, R = "blackIron", Bm = "brass";
    for (const [y, hgt, rails] of [[1.5, 30, [28, 13]], [d - 1.5, 22, [20, 10]]]) {
      const g = "end" + y;
      for (const x of [1.5, w - 1.5]) { m.cyl("z", 0, hgt, x, y, 1.3, 1.3, R, { g }); m.ell(x, y, hgt + 1.5, 1.9, 1.9, 1.9, Bm, { shiny: true, g: g + "b" + x }); m.cyl("z", hgt - 0.8, hgt + 0.2, x, y, 1.6, 1.6, Bm, { g: g + "c" + x }); }
      for (const z of rails) m.cyl("x", 1.5, w - 1.5, y, z, 0.8, 0.8, R, { g });
      for (let x = 5; x < w - 3; x += 3.6) m.cyl("z", rails[1], rails[0], x, y, 0.45, 0.45, R, { g });
      m.ell(w / 2, y, (rails[0] + rails[1]) / 2, 2.2, 0.8, 2.2, Bm, { shiny: true, g: g + "m" });
    }
    for (const x of [0.6, w - 2.2]) m.box(x, 2, 6.5, x + 1.6, d - 2, 8.5, R, { g: "rail" });
    m.box(1.5, 2.5, 7.5, w - 1.5, d - 2.5, 8.2, "iron", { g: "springs" });
    return bedLayers(m, st, { w, d, mt: 13, qy0: 12, py: 6.5, pw: 8, pillows: [w / 2], quilt: "logcabin", mx0: 1.8 }, opts);
  });
  // the trundle bed (a low child's bed on little wheels that rolls under a big one: a scrolled pine headboard, a low
  // footboard, the nine-patch quilt)
  piece("bed_trundle", Object.assign({ label: "Trundle bed (child's, nine-patch quilt)", foot: { w: 26, d: 40 }, quilt: "ninepatch" }, BED, { against: "free" }), (m, st, opts) => {
    const w = 26, d = 40, R = "pine";
    m.box(0, 1.5, 1.4, w, d - 1.5, 6, R, { grain: "y", g: "frame" });
    for (const x of [2.5, w - 2.5]) for (const y of [4, d - 4]) m.cyl("x", x - 0.8, x + 0.8, y, 1.1, 1.1, 1.1, "blackIron", { g: "w" + x + y, dot: true });
    m.prism("y", 0, 1.6, archRing(0, w, 0.5, 11, 3.5, 14, (u) => 3.5 * Math.pow(sin(u * PI), 0.6)), R, { grain: "x", g: "hb" });
    m.prism("y", d - 1.6, d, archRing(0, w, 0.5, 8, 1.5), R, { grain: "x", g: "fb" });
    return bedLayers(m, st, { w, d, mt: 9.5, qy0: 10, py: 5.5, pw: 7, pillows: [w / 2], quilt: "ninepatch", mx0: 1.4, my0: 1.8, mth: 4, drop: 4, hump: 2.8 }, opts);
  });
  // the cradle (pine, on rockers: spindle sides, turned corner posts, a taller head with a heart, the baby's checked quilt)
  piece("cradle_rocking", Object.assign({ label: "Rocking cradle (spindles, a heart in the head)", foot: { w: 18, d: 30 }, quilt: "baby" }, BED, { against: "free", interact: { label: "Rock the cradle" } }), (m, st, opts) => {
    const w = 18, d = 30, R = "pine";
    const rocker = []; for (let k = 16; k >= 0; k--) { const x = -2.5 + (w + 5) * k / 16; rocker.push([x, 2.8 * Math.pow((x - w / 2) / (w / 2 + 2.5), 2)]); }
    const rk = [[-2.5, 4.4], [w + 2.5, 4.4], ...rocker];
    for (const y of [3, d - 4.4]) m.prism("y", y, y + 1.4, rk, R, { grain: "x", g: "rk" + y });
    m.box(1, 1, 4.4, w - 1, d - 1, 6, R, { grain: "y", g: "floor" });
    for (const x of [1, w - 1]) for (const y of [1, d - 1]) { const tall = y < 2; m.lathe(x, y, [[3.8, 0.9], [5, 1.15], [tall ? 19 : 16, 0.85], [tall ? 19.6 : 16.6, 1.3], [tall ? 20.4 : 17.4, 0.6]], R, { g: "post" + x + y }); m.ell(x, y, tall ? 21.4 : 18.4, 1.25, 1.25, 1.25, R, { g: "pk" + x + y }); }
    for (const x of [1, w - 1]) { m.cyl("y", 1, d - 1, x, 15.6, 0.75, 0.75, R, { g: "side" + x }); for (let y = 3.6; y < d - 2; y += 2.6) m.cyl("z", 6, 15.4, x, y, 0.42, 0.42, R, { g: "side" + x }); }
    m.prism("y", 0.4, 1.6, [archRing(1, w - 1, 4.4, 17.5, 2.5), heartRing(w / 2, 12.5, 2.4)], R, { grain: "x", g: "hb" });
    m.prism("y", d - 1.6, d - 0.4, archRing(1, w - 1, 4.4, 15, 1.2), R, { grain: "x", g: "fb" });
    return bedLayers(m, st, { w, d, mt: 8.5, qy0: 9, py: 4.5, pw: 5, pillows: [w / 2], quilt: "baby", mx0: 1.6, my0: 1.8, mth: 2.5, drop: 2.5, hump: 2.2 }, opts);
  });

  // ================================================================================================ THE CHEST FAMILY
  // One build (the storm scene's chest at the foot of Pip's bed): a box of planks, a domed lid on an iron rim, two bands
  // over lid and front with rivets, a brass lock plate and hasp; the family differs in wood, trim, feet, handles and
  // what's inside. open: the lid thrown back on its hinges (its lining toward us), the inside and its contents.
  function chestBuild(m, st, C) {
    const { w, d, h, dome } = C, zb = C.feetH || 0, top = zb + h, cx = w / 2;
    const wood = C.wood, band = C.band, bandW = C.bandW || 2;
    const worn = C.worn ? (hh) => { const p = hh.p, n = hh.n, ex = min(p[0], w - p[0]), ey = min(p[1], d - p[1]), ez = min(p[2] - zb, abs(top - p[2])), e = abs(n[0]) > 0.6 ? min(ey, ez) : abs(n[1]) > 0.6 ? min(ex, ez) : min(ex, ey); return e < 1.3 && hash(floor(hh.p[0] * 2) + floor(hh.p[1]), floor(hh.p[2] * 2)) > 0.45 ? { mat: C.worn, a: hh.a + 0.1 } : null; } : null;
    const planks = (hh) => { const r = worn && worn(hh); if (r) return r; if (hh.n[2] > 0.5) return null; const f = (((hh.p[2] - zb) % 4.5) + 4.5) % 4.5; return f < 0.8 / hh.k * 0.85 ? hh.a - 0.42 : null; };
    const rivets = (hh) => { if (hh.n[2] > 0.5) return null; for (const zz of [zb + 2.5, top - 3]) if (abs(hh.p[2] - zz) < 0.5) { const bx = C.bands.find((b) => hh.p[0] >= b && hh.p[0] <= b + bandW); if (bx !== undefined && abs(hh.p[0] - (bx + bandW / 2)) < 0.55) return { a: 1 }; } return null; };
    if (C.feet) feet(m, C.feet, 0, w, 0, d, zb, C.feetMat || wood);
    const open = st === "open";
    if (!open) m.box(0, 0, zb, w, d, top, wood, { grain: "x", paint: planks, g: "body" });
    else {
      const inner = (hh) => (hh.n[2] > 0.6 || hh.n[1] > 0.6 ? { mat: C.inner || wood, a: hh.a - 0.05 } : planks(hh));
      m.box(0, 0, zb, w, d, zb + 1.2, wood, { g: "body", paint: inner });
      m.box(0, d - 1.2, zb, w, d, top, wood, { grain: "x", g: "body", paint: planks });
      m.box(0, 0, zb, w, 1.2, top, wood, { grain: "x", g: "bodyb", paint: inner });
      for (const x of [0, w - 1.2]) m.box(x, 0, zb, x + 1.2, d, top, wood, { grain: "y", g: "bodys", paint: planks });
      if (C.contents) C.contents(m, 1.2, 1.2, zb + 1.2, w - 1.2, d - 1.2, top);
    }
    // the bands (and corner caps) over the box
    for (const bx of C.bands) m.box(bx, -0.35, zb, bx + bandW, d + 0.35, top - 0.4, band, { g: "band" + bx, paint: rivets, shiny: C.shinyTrim });
    if (C.corners) for (const x of [-0.3, w - 2.2]) for (const z of [zb, top - 2.8]) m.box(x, d - 2.2, z, x + 2.5, d + 0.3, z + 2.8, band, { g: "cn" + x + z, shiny: true });
    // the lid: the rim, the dome (its staves), the bands over it, the hasp; thrown back when open (its lining to us)
    const lid = open ? { rot: [["x", C.openAng || 1.95, [0, 0, top]]] } : {};
    const lining = (hh) => (hh.nl[2] < -0.9 ? { mat: C.lining || "lining", a: 0.4 } : null);
    const domeP = (hh) => { if (hh.nl[2] < -0.9) return { mat: C.lining || "lining", a: 0.48 + (floor(hh.pl[0]) % 4 === 0 && hh.three ? -0.12 : 0) }; const rel = (hh.pl[2] - top - 0.6) / dome; if (abs(rel - 0.45) < 0.07 || abs(rel - 0.85) < 0.05) return hh.a - 0.4; return null; };
    m.box(-0.3, -0.3, top - 0.1, w + 0.3, d + 0.3, top + 0.7, band, Object.assign({ g: "rim", shiny: C.shinyTrim, paint: lining }, lid));
    m.cyl("x", 0, w, d / 2, top + 0.6, d / 2 + 0.2, dome, wood, Object.assign({ g: "dome", grain: "x", clip: [[0, 0, -1, -(top + 0.6)]], paint: domeP }, lid));
    for (const bx of C.bands) m.cyl("x", bx, bx + bandW, d / 2, top + 0.6, d / 2 + 0.55, dome + 0.45, band, Object.assign({ g: "lb" + bx, clip: [[0, 0, -1, -(top + 0.6)]], shiny: C.shinyTrim, paint: lining }, lid));
    const lk = C.lock || "brass";
    m.box(cx - 1.1, d + 0.25, top - 2.4, cx + 1.1, d + 0.85, top + 2.2, lk, Object.assign({ g: "hasp", shiny: true, ink: false }, lid));
    m.box(cx - 2.3, d + 0.15, top - 6.2, cx + 2.3, d + 0.6, top - 0.6, lk, { g: "lock", shiny: true, paint: keyhole(cx, top - 4.2) });
    if (C.padlock && !open) { m.cyl("y", d + 0.6, d + 1.6, cx, top - 3.2, 1.2, 1.2, "iron", { g: "padS", ink: false }); m.box(cx - 1.8, d + 0.6, top - 7.6, cx + 1.8, d + 2.2, top - 3.8, "blackIron", { g: "pad", shiny: true, paint: keyhole(cx, top - 6) }); }
    // the handles at the ends
    if (C.handles === "rope") for (const x of [-0.9, w + 0.9]) { m.cyl("y", d / 2 - 3.2, d / 2 + 3.2, x, top - 6.5, 0.75, 0.75, "rope", { g: "rope" + x }); for (const y of [d / 2 - 3.6, d / 2 + 3.6]) m.box(x - 0.6, y - 0.8, top - 7.5, x + 0.6, y + 0.8, top - 3.5, "wood", { g: "cleat" + x + y }); }
    else if (C.handles === "iron") for (const x of [-0.7, w + 0.1]) { m.box(x, d / 2 - 2.6, top - 5.6, x + 0.6, d / 2 + 2.6, top - 4.6, "blackIron", { g: "hd" + x }); for (const y of [d / 2 - 2.6, d / 2 + 2]) m.box(x, y, top - 6.8, x + 0.6, y + 0.6, top - 4.6, "blackIron", { g: "hd" + x }); }
    return { surface: open ? null : top + dome };
  }
  const CHEST = { cat: "storage", against: "free", states: ["closed", "open"], interact: { label: "Open the chest" } };
  // Pip's chest: exactly the storm scene's (warm red wood in 4½-px planks, the iron rim and bands with their rivets, the
  // brass lock); open: the red lining, his red scarf, a tin of treasures and his wooden sword
  piece("chest_pips", Object.assign({ label: "Pip's chest (the storm scene's)", foot: { w: 26, d: 14 } }, CHEST), (m, st) => chestBuild(m, st, {
    w: 26, d: 14, h: 16.5, dome: 6, wood: "woodR", band: "iron", bands: [4, 20], lining: "lining", inner: "wood", handles: "iron",
    contents: (mm, x0, y0, z, x1, y1) => {
      mm.box(x0 + 1, y0 + 2, z, x0 + 10, y1 - 1, z + 7, "cap", { g: "scarf", paint: (hh) => (floor(hh.p[0]) % 3 === 0 ? hh.a - 0.25 : null) });
      mm.cyl("z", z, z + 6, x0 + 15, y0 + 6, 3.2, 2.6, "iron", { g: "tin", shiny: true });
      mm.box(x1 - 4, y0 + 1, z, x1 - 1.5, y1 - 0.5, z + 12, "pine", { g: "sword", rot: [["y", -0.12, [x1 - 3, 0, z]]] });
      mm.box(x1 - 5.5, y0 + 1, z + 9, x1, y1 - 0.5, z + 10.2, "pine", { g: "guard", rot: [["y", -0.12, [x1 - 3, 0, z]]] });
    },
  }));
  // the blanket chest: barn-red milk paint worn through to the pine at the edges, black iron bands and bail handles,
  // bracket feet; open: folded quilts inside
  piece("chest_blanket", Object.assign({ label: "Blanket chest (barn-red paint)", foot: { w: 34, d: 15 } }, CHEST), (m, st) => chestBuild(m, st, {
    w: 34, d: 15, h: 16, dome: 5, wood: "paintRed", worn: "pine", band: "blackIron", bands: [5, 27], lining: "cream", inner: "pine", handles: "iron", feet: "bracket", feetH: 3, feetMat: "paintRed",
    contents: (mm, x0, y0, z, x1, y1) => {
      let zz = z;
      ["patchwork", "ninepatch", "star", "logcabin"].forEach((q, i) => { const Q = QUILTS[q]; mm.box(x0 + 1 + (i % 2), y0 + 1, zz, x1 - 1 - ((i + 1) % 2), y1 - 1, zz + 3.2, "cream", { g: "q" + i, bevel: true, paint: (hh) => quiltAt(Q, hh, hh.p[0] * 1.3, hh.p[1] + hh.p[2] * 2) }); zz += 3.2; });
    },
  }));
  // the cedar chest: warm red cedar, brass bands and corner caps, bun feet; open: smelling of cedar, the good linens
  piece("chest_cedar", Object.assign({ label: "Cedar chest (brass trim)", foot: { w: 32, d: 14 } }, CHEST), (m, st) => chestBuild(m, st, {
    w: 32, d: 14, h: 15, dome: 5, wood: "cedar", band: "brass", shinyTrim: true, bands: [6, 24], corners: true, lining: "cedar", inner: "cedar", feet: "bun", feetH: 2.6,
    contents: (mm, x0, y0, z, x1, y1) => {
      let zz = z; ["linen", "lace", "rose", "linen"].forEach((mat, i) => { mm.box(x0 + 1 + i * 0.4, y0 + 1, zz, x1 - 2 + i * 0.3, y1 - 1, zz + 2.6, mat, { g: "ln" + i, bevel: true }); zz += 2.6; });
      mm.cyl("x", x0 + 4, x0 + 13, y1 - 3, zz + 0.8, 0.6, 0.6, "sage", { g: "lav" }); mm.ell(x0 + 3.4, y1 - 3, zz + 0.8, 1.6, 1, 1, "bkPlum", { g: "lavf" });
    },
  }));
  // the sea trunk (GrandPip's, from his sailing days): painted sea-green, black iron bands, rope beckets at the ends;
  // open: a coil of rope, his brass spyglass, a folded chart
  piece("trunk_sea", Object.assign({ label: "Sea trunk (rope handles)", foot: { w: 36, d: 16 } }, CHEST), (m, st) => chestBuild(m, st, {
    w: 36, d: 16, h: 17, dome: 6.5, wood: "seaGreen", worn: "wood", band: "blackIron", bands: [6, 28], lining: "canvas", inner: "wood", handles: "rope",
    contents: (mm, x0, y0, z, x1, y1) => {
      const cx0 = x0 + 7, cy0 = y0 + 7;
      mm.cyl("z", z, z + 4, cx0, cy0, 5.5, 5.5, "rope", { g: "coil", paint: (hh) => { const r = Math.hypot(hh.p[0] - cx0, hh.p[1] - cy0); if (hh.n[2] > 0.6) return r < 2.4 ? { mat: "shadowDk", a: 0.3 } : floor(r * 1.4) % 2 ? hh.a - 0.3 : null; return floor(hh.p[2] * 1.5) % 2 ? hh.a - 0.3 : null; } });
      mm.cyl("x", x0 + 14, x1 - 3, y1 - 4, z + 1.6, 1.6, 1.6, "brass", { g: "glass1", shiny: true }); mm.cyl("x", x1 - 9, x1 - 2, y1 - 4, z + 1.6, 1.9, 1.9, "brass", { g: "glass2", shiny: true }); mm.cyl("x", x0 + 14, x0 + 18, y1 - 4, z + 1.6, 1.8, 1.8, "leather", { g: "glass3" });
      mm.box(x0 + 15, y0 + 1, z, x1 - 2, y0 + 7, z + 1.4, "paper", { g: "chart", paint: (hh) => (hh.n[2] > 0.6 && floor(hh.p[0] * 0.7 + hh.p[1]) % 5 === 0 ? "#6a9ad0" : null) });
    },
  }));
  // the strongbox: a small oak box bound in heavy black iron, studded, with a padlock; open: gold coins and a pouch
  piece("strongbox", Object.assign({ label: "Strongbox (iron-bound, padlocked)", foot: { w: 16, d: 10 } }, CHEST, { interact: { label: "Unlock the strongbox" } }), (m, st) => chestBuild(m, st, {
    w: 16, d: 10, h: 8.5, dome: 3.2, wood: "walnut", band: "blackIron", bandW: 2.4, bands: [0.4, 6.8, 13.2], lining: "redVel", inner: "redVel", padlock: true, lock: "iron", openAng: 1.85,
    contents: (mm, x0, y0, z, x1, y1) => {
      const r = rng(7); for (let i = 0; i < 14; i++) mm.cyl("z", z + (i > 8 ? 0.8 : 0), z + (i > 8 ? 1.4 : 0.6), x0 + 1.5 + r() * 7, y0 + 1.2 + r() * 5.5, 1.2, 1.2, "gold", { g: "coin" + i, shiny: true, ink: false });
      mm.ell(x1 - 3, y0 + 4, z + 2, 2.4, 2.2, 2.2, "leather", { g: "pouch" }); mm.cyl("z", z + 3.6, z + 4.4, x1 - 3, y0 + 4, 1, 1, "rope", { g: "pouchT" });
    },
  }));

  // ================================================================================================ CASES
  // raised panels on a case's two sides (so the side views aren't blank boards)
  function sidePanels(m, x0, x1, y0, y1, z0, z1, mat, rows = [[z0, z1]]) {
    for (const [za, zb] of rows) for (const [xa, xb] of [[x0 - 0.3, x0], [x1, x1 + 0.3]]) m.box(xa, y0 + 2.4, za + 2.4, xb, y1 - 2.4, zb - 2.4, mat, { grain: "z", g: "sp" + xa + za, lit: -0.03 });
  }
  // a looking-glass: the room's light in it, a sheen across (a: the light of the frame it sits in)
  const mirrorPaint = (h) => { const s = (((h.p[0] * 0.55 + h.p[2] * 0.85 + h.p[1] * 0.55) % 14) + 14) % 14; return { mat: "mirror", a: s < 1.4 || (s > 3 && s < 3.7) ? 0.95 : 0.55 - (h.p[2] % 30) * 0.004 }; };
  const laceTop = (h) => { if (h.n[2] < 0.6) return floor(h.p[0] * 1.5) % 2 ? "#f6f0e4" : "#dcd2be"; const u = h.p[0], v = h.p[1], e = min(u - h.bb[0], h.bb[3] - u, v - h.bb[1], h.bb[4] - v); if (e < 1 && h.three) return (floor(u) + floor(v)) % 2 ? "#ffffff" : "#dcd2be"; return h.three && hash(floor(u), floor(v)) > 0.86 ? "#e8e0cc" : "#fbf8f0"; };
  // a hanging garment (a dress, a coat, a shawl) as a cut-out cloth from its shoulders (x, z) down to its hem
  function garment(m, cx, y0, y1, zt, zb, mat, o = {}) {
    const sw = o.sw ?? 1.8, hw = o.hw ?? 3.6, wst = o.waist ?? zt - 6;
    m.prism("y", y0, y1, [[cx - sw, zt], [cx + sw, zt], [cx + sw + 1, wst], [cx + hw, zb], [cx - hw, zb], [cx - sw - 1, wst]], mat, { g: o.g || "gar" + cx, bevel: false, rot: o.rot, paint: o.paint || ((h) => (abs(h.p[2] - wst) < 0.5 ? h.a - 0.25 : h.a + sin(h.p[0] * 2.2) * 0.08)) });
  }

  // the armoire: a tall oak press on bracket feet, a cornice and a little crest, two panelled doors over a drawer, brass
  // knobs and an escutcheon; open: the doors swung wide, the family's Sunday clothes on the rail, linens on the shelf,
  // boots below
  piece("armoire", { cat: "storage", label: "Armoire (oak wardrobe)", foot: { w: 40, d: 18 }, against: "wall", states: ["closed", "open"], interact: { label: "Open the wardrobe" } }, (m, st) => {
    const R = "oak", yf = 17.2, open = st === "open";
    feet(m, "bracket", 0, 40, 0, 18, 4, R);
    m.box(0.5, 0, 4, 39.5, yf, 11.6, R, { grain: "x", g: "case" });
    drawer(m, 2.2, 37.8, 5.4, 10.6, yf, R, [12, 28]);
    if (!open) m.box(0.5, 0, 11.6, 39.5, yf, 60, R, { grain: "z", g: "case" });
    else {
      const inner = (h) => (h.n[1] > 0.5 || h.n[2] > 0.5 ? { a: h.a - 0.12 } : null);
      m.box(0.5, 0, 11.6, 39.5, 1.2, 60, R, { grain: "z", g: "back", paint: inner });
      for (const x of [0.5, 38.3]) m.box(x, 0, 11.6, x + 1.2, yf, 60, R, { grain: "z", g: "side" + x });
      m.box(0.5, 0, 58.8, 39.5, yf, 60, R, { grain: "x", g: "topI" });
      m.box(1.7, 1.2, 11.6, 38.3, yf - 0.4, 12.4, R, { grain: "x", g: "floorI", paint: inner });
      m.box(1.7, 1.2, 49.5, 38.3, yf - 0.6, 50.6, R, { grain: "x", g: "shelf" });
      [["linen", 3], ["dressRose", 12], ["sage", 21], ["linen", 29]].forEach(([mat, x], i) => { for (let j = 0; j < 2 + (i % 2); j++) m.box(x, 3, 50.6 + j * 2.2, x + 7, 13, 52.6 + j * 2.2, mat, { g: "fold" + i + j, bevel: true }); });
      m.cyl("x", 1.7, 38.3, 8, 47, 0.45, 0.45, "brass", { g: "rail", shiny: true });
      [["dressBlue", 7, 19], ["wool", 14.5, 16], ["dressRose", 22, 20], ["dressWhite", 29.5, 21], ["shawl", 35, 30]].forEach(([mat, cx, zb], i) => {
        m.cyl("z", 45.5, 47.2, cx, 8, 0.2, 0.2, "blackIron", { g: "hook" + i, ink: false });
        garment(m, cx, 6.5, 10, 45.6, zb, mat, { hw: mat === "wool" ? 3.2 : 3.6, sw: mat === "wool" ? 2.6 : 1.8, waist: mat === "wool" ? 33 : 39, g: "gar" + i, paint: mat === "dressBlue" ? (h) => (h.three && (floor(h.p[0]) * 2 + floor(h.p[2]) * 3) % 5 === 0 ? { a: 1 } : null) : mat === "wool" ? (h) => (abs(h.p[0] - cx) < 0.4 && h.p[2] > 26 ? h.a - 0.3 : abs(h.p[0] - cx - 1) < 0.5 && floor(h.p[2]) % 5 === 0 && h.p[2] > 26 ? "#e0aa4a" : null) : undefined });
      });
      for (const x of [14, 19]) { m.box(x, 4, 12.4, x + 3.6, 9, 18, "leather", { g: "boot" + x }); m.box(x, 4, 12.4, x + 3.6, 12, 14.2, "leather", { g: "boot" + x }); }
    }
    sidePanels(m, 0.5, 39.5, 0, yf, 12, 59, R, [[12, 34], [34, 59]]);
    // the doors (shut, or swung out on their hinges at the outer edges)
    const dl = open ? [["z", 2.25, [2, yf + 0.6, 0]]] : null, dr = open ? [["z", -2.25, [38, yf + 0.6, 0]]] : null;
    panelDoor(m, 2, 19.75, 12, 58, yf + 0.6, R, { panels: [[14.5, 33], [35, 55.5]], rot: dl, g: "doorL" });
    panelDoor(m, 20.25, 38, 12, 58, yf + 0.6, R, { panels: [[14.5, 33], [35, 55.5]], rot: dr, g: "doorR" });
    knob(m, 18.4, yf + 0.6, 34, 1.1, "brass", { rot: dl }); knob(m, 21.6, yf + 0.6, 34, 1.1, "brass", { rot: dr });
    m.box(21.1, yf + 0.55, 36, 22.7, yf + 0.9, 38.6, "brass", { rot: dr, g: "esc", shiny: true, ink: false, paint: keyhole(21.9, 37.4) });
    const zt = cornice(m, 0.5, 39.5, 0, yf, 60, R, [[0.4, 1.2], [1.3, 1.6], [0.7, 1.1]]);
    m.prism("y", yf, yf + 1.2, archRing(9, 31, zt, zt, 3.2, 16, (u) => 3.2 * Math.pow(sin(u * PI), 0.7)), R, { grain: "x", g: "crest" });
    return { surface: zt };
  });

  // the dresser (bureau): walnut, two small drawers over two long, turned wooden knobs, bracket feet, a little arched
  // gallery at the back of the top, a lace runner
  piece("dresser_bureau", { cat: "storage", label: "Dresser (walnut, lace runner)", foot: { w: 38, d: 16 }, against: "wall", interact: { label: "Open the drawers" } }, (m) => {
    const R = "walnut", yf = 15;
    feet(m, "bracket", 0, 38, 0, 16, 3, R);
    m.box(0.5, 0, 3, 37.5, yf, 29, R, { grain: "z", g: "case" });
    m.box(-0.3, -0.2, 29, 38.3, 16, 30.6, R, { grain: "x", g: "top" });
    drawer(m, 2, 18.6, 22.4, 27.6, yf, R, [10.3]); drawer(m, 19.4, 36, 22.4, 27.6, yf, R, [27.7]);
    drawer(m, 2, 36, 14.6, 21.4, yf, R, [9, 29]); drawer(m, 2, 36, 6.6, 13.8, yf, R, [9, 29]);
    sidePanels(m, 0.5, 37.5, 0, yf, 4, 28.5, R);
    m.prism("y", 0.6, 1.8, archRing(3, 35, 30.6, 32.4, 2.6), R, { grain: "x", g: "gallery" });
    m.box(9, 3.2, 30.6, 29, 13, 30.95, "lace", { g: "runner", bevel: false, paint: laceTop });
    return { surface: 30.6 };
  });

  // the vanity: a mahogany dressing table on turned legs, a drawer each side, the oval looking-glass swinging between
  // turned uprights, a scent bottle, a powder box and a hairbrush on top
  piece("vanity_mirror", { cat: "storage", label: "Vanity with oval mirror", foot: { w: 36, d: 15 }, against: "wall", interact: { label: "Look in the mirror" } }, (m) => {
    const R = "mahogany", yf = 14.2;
    for (const x of [2, 34]) for (const y of [2, 13]) m.lathe(x, y, [[0, 0.9], [0.8, 1.3], [2.5, 1.5], [3.6, 1.0], [9, 1.25], [14, 0.95], [16.4, 1.4], [18, 1.4]], R, { g: "leg" + x + y });
    m.box(0.8, 0.8, 17.6, 35.2, yf, 23, R, { grain: "x", g: "apron" });
    drawer(m, 2.2, 11.4, 18.4, 22.4, yf, R, [6.8], { km: "brass", kr: 0.9 }); drawer(m, 24.6, 33.8, 18.4, 22.4, yf, R, [29.2], { km: "brass", kr: 0.9 });
    drawer(m, 12.6, 23.4, 19.6, 22.4, yf, R, [18], { km: "brass", kr: 0.8 });
    m.box(-0.3, 0, 23, 36.3, 15.4, 24.4, R, { grain: "x", g: "top" });
    // the looking-glass
    for (const x of [4, 32]) { m.lathe(x, 3, [[24.4, 1.2], [25.6, 0.9], [44, 0.8], [45, 1.2], [46, 0.6]], R, { g: "up" + x }); m.ell(x, 3, 47.2, 1.2, 1.2, 1.4, R, { g: "fin" + x }); }
    m.prism("y", 2.3, 3.5, [ellRing(18, 37, 11.4, 11.4, 28), ellRing(18, 37, 9.6, 9.8, 28)], R, { grain: "z", g: "mframe" });
    m.prism("y", 1.9, 2.4, ellRing(18, 37, 11.4, 11.4, 28), R, { grain: "z", g: "mback" });
    m.prism("y", 2.4, 3.1, ellRing(18, 37, 9.7, 9.9, 28), "mirror", { g: "glass", bevel: false, paint: mirrorPaint });
    for (const x of [5.6, 30.4]) m.cyl("x", x - 1, x + 1, 3, 37, 0.7, 0.7, "brass", { g: "piv" + x, shiny: true, ink: false });
    // on the top: a scent bottle, the powder box, the hairbrush
    m.lathe(8, 9, [[24.4, 1.4], [26.5, 1.6], [27.5, 0.6], [28.5, 0.5], [29, 0.9], [30, 0.4]], "dressRose", { g: "scent", shiny: true });
    m.cyl("z", 24.4, 26, 13.5, 9.5, 2.1, 1.8, "china", { g: "powder" }); m.ell(13.5, 9.5, 26, 2.2, 1.9, 0.8, "dressRose", { g: "puff" });
    m.box(22, 7.6, 24.4, 28.6, 10.4, 25.2, "walnut", { g: "brush", rot: [["z", -0.25, [25, 9, 24.4]]] }); m.box(22.5, 8, 25.2, 26, 10, 25.8, "cream", { g: "bristle", rot: [["z", -0.25, [25, 9, 24.4]]], bevel: false });
    return { surface: 24.4 };
  });

  // the chest of drawers (a tall one in cherry: two small drawers over four long, graduated, wooden knobs, bracket feet)
  piece("drawers_tall", { cat: "storage", label: "Chest of drawers (tall, cherry)", foot: { w: 30, d: 15 }, against: "wall", interact: { label: "Open the drawers" } }, (m) => {
    const R = "cherry", yf = 14.4;
    feet(m, "bracket", 0, 30, 0, 15, 3.5, R);
    m.box(0.5, 0, 3.5, 29.5, yf, 44.4, R, { grain: "z", g: "case" });
    m.box(-0.3, -0.2, 44.4, 30.3, 15.2, 46, R, { grain: "x", g: "top" });
    drawer(m, 2, 14.6, 37.6, 43.2, yf, R, [8.3]); drawer(m, 15.4, 28, 37.6, 43.2, yf, R, [21.7]);
    [[29.6, 36.8], [21.8, 28.8], [13.8, 21], [5.2, 13]].forEach(([a, b]) => drawer(m, 2, 28, a, b, yf, R, [8, 22]));
    sidePanels(m, 0.5, 29.5, 0, yf, 4, 44, R, [[4, 24], [24, 44]]);
    return { surface: 46 };
  });

  // the linen press: a cherry cupboard (two tall panelled doors) on a chest of three drawers, a waist moulding, a cornice,
  // brass bail pulls
  piece("linen_press", { cat: "storage", label: "Linen press (cherry)", foot: { w: 38, d: 17 }, against: "wall", interact: { label: "Open the press" } }, (m) => {
    const R = "cherry", yf = 16.4;
    feet(m, "bracket", 0, 38, 0, 17, 4, R);
    m.box(0.5, 0, 4, 37.5, yf, 27, R, { grain: "z", g: "lower" });
    [[19.6, 26], [12.4, 19], [5, 11.8]].forEach(([a, b]) => drawer(m, 2, 36, a, b, yf, R, [9, 29], { pull: "bail" }));
    m.box(-0.2, -0.2, 27, 38.2, 17, 28.6, R, { grain: "x", g: "waist" });
    m.box(1, 0.5, 28.6, 37, 15.4, 61, R, { grain: "z", g: "upper" });
    panelDoor(m, 2.6, 18.8, 30.4, 59.6, 16, R, { panels: [[33, 45], [46.6, 57.4]], g: "dL" }); panelDoor(m, 19.2, 35.4, 30.4, 59.6, 16, R, { panels: [[33, 45], [46.6, 57.4]], g: "dR" });
    knob(m, 17.6, 16, 45.6, 1, "brass"); knob(m, 20.4, 16, 45.6, 1, "brass");
    m.box(19.6, 15.95, 47.2, 21, 16.3, 49.4, "brass", { g: "esc", shiny: true, ink: false, paint: keyhole(20.3, 48.4) });
    sidePanels(m, 0.5, 37.5, 0, yf, 5, 26.5, R); sidePanels(m, 1, 37, 0.5, 15.4, 29, 60.5, R);
    const zt = cornice(m, 1, 37, 0.5, 15.4, 61, R, [[0.4, 1.1], [1.2, 1.5], [0.6, 1]]);
    return { surface: zt };
  });

  // the pie safe: a pine cupboard in old green milk paint on tall stile legs, a drawer under two doors, every panel of
  // punched tin (a ring of holes round a star) — the sides too — so the pies breathe and the flies stay out
  const tinPunch = (cu, cv, side) => (h) => {
    if (abs(side ? h.n[0] : h.n[1]) < 0.5) return null;
    const u = (side ? h.p[1] : h.p[0]) - cu, v = h.p[2] - cv, r = Math.hypot(u, v), an = Math.atan2(v, u);
    if (r < 0.8 || (abs(r - 3) < 0.42 && floor((an + PI) * 16 / PI) % 2 === 0) || (abs(r - 1.8) < 0.35 && floor((an + PI) * 5 / PI) % 2 === 0)) return { a: 0.1 };
    if (abs(r - 3) < 0.9) return { a: h.a + 0.2 };
    return null;
  };
  piece("pie_safe", { cat: "kitchen", label: "Pie safe (punched tin, green paint)", foot: { w: 32, d: 14 }, against: "wall", interact: { label: "Open the pie safe" } }, (m) => {
    const R = "paintGreen", yf = 13.6, worn = (h) => (edgeDist(h) < 0.7 && hash(floor(h.p[0] * 2) + floor(h.p[1] * 2), floor(h.p[2] * 2)) > 0.5 ? { mat: "pine", a: h.a } : null);
    for (const x of [0, 29.8]) for (const y of [0, 11.8]) m.box(x, y, 0, x + 2.2, y + 2.2, 44, R, { g: "leg" + x + y, paint: worn });
    m.box(0.6, 0.6, 6, 31.4, yf - 0.4, 44, R, { g: "case", paint: worn });
    drawer(m, 2.4, 29.6, 7, 12, yf, R, [10, 22]);
    for (const [x0, x1] of [[2.2, 15.8], [16.2, 29.8]]) {
      m.box(x0, yf - 0.6, 13, x1, yf, 42, R, { g: "door" + x0, paint: worn });
      for (const [za, zb] of [[15, 26.6], [28.4, 40]]) m.box(x0 + 1.8, yf - 0.4, za, x1 - 1.8, yf + 0.15, zb, "tin", { g: "door" + x0, bevel: true, paint: tinPunch((x0 + x1) / 2, (za + zb) / 2) });
    }
    for (const [xa, xb, cx] of [[-0.25, 0.6, 0], [31.4, 32.25, 1]]) for (const [za, zb] of [[15, 26.6], [28.4, 40]]) m.box(xa, 3, za, xb, 11, zb, "tin", { g: "side" + xa + za, bevel: true, paint: tinPunch(7, (za + zb) / 2, true) });
    m.box(15.4, yf, 27, 16.6, yf + 0.7, 30, "wood", { g: "turn", ink: false });
    m.box(-0.3, -0.3, 44, 32.3, 14.3, 45.6, R, { grain: "x", g: "top", paint: worn, seed: 2 });
    return { surface: 45.6 };
  });

  // the china hutch (the best room's fine Victorian piece): walnut with burl panels, a lower cupboard (bail-pull drawers
  // over panelled doors) on turned feet, the serving top, a glazed upper case with two shelves of blue-and-white willow
  // plates, cups and a teapot, a cornice and a carved pediment with a finial
  const burl = (h) => ({ a: h.a + (sin(h.p[0] * 1.3 + sin(h.p[2] * 1.1) * 2.2) * sin(h.p[2] * 0.9 + h.p[0] * 0.3) > 0.45 ? 0.24 : 0) });
  const willow = (cx, cz) => (h) => { const r = Math.hypot(h.p[0] - cx, h.p[2] - cz); if (h.n[1] < 0.3) return null; if (r > 2.7 && r < 3.3) return { mat: "willow", a: h.a }; if (r < 1.9 && (floor(h.p[0] * 1.6) + floor(h.p[2] * 1.4)) % 3 === 0) return { mat: "willow", a: h.a - 0.1 }; return null; };
  piece("china_hutch", { cat: "storage", label: "China hutch (Victorian walnut, willow plates)", foot: { w: 42, d: 18 }, against: "wall", interact: { label: "Look at the china" } }, (m) => {
    const R = "walnut", yf = 17.2;
    feet(m, "turned", 0, 42, 0, 17, 3, R);
    m.box(0.5, 0, 3, 41.5, yf, 25.6, R, { grain: "z", g: "lower" });
    drawer(m, 2, 20.6, 20.2, 24.8, yf, R, [11.3], { pull: "bail" }); drawer(m, 21.4, 40, 20.2, 24.8, yf, R, [30.7], { pull: "bail" });
    for (const [x0, x1] of [[2, 20.6], [21.4, 40]]) { m.box(x0, yf - 0.4, 4.4, x1, yf + 0.3, 19.4, R, { grain: "z", g: "ld" + x0 }); m.box(x0 + 2.2, yf + 0.2, 6.6, x1 - 2.2, yf + 0.6, 17.2, "burl", { g: "ld" + x0, paint: burl }); }
    knob(m, 19.4, yf + 0.3, 12, 0.9, "brass"); knob(m, 22.6, yf + 0.3, 12, 0.9, "brass");
    sidePanels(m, 0.5, 41.5, 0, yf, 3.5, 25, R);
    m.box(-0.4, -0.3, 25.6, 42.4, 18.2, 27.2, R, { grain: "x", g: "counter" });
    // the upper case (open-backed shelves behind glass)
    const zU = 27.2, zT = 57;
    m.box(1, 0, zU, 41, 1.2, zT, R, { grain: "z", g: "back", paint: (h) => (h.n[1] > 0.5 ? { a: h.a - 0.12 } : null) });
    for (const x of [1, 39.4]) m.box(x, 0, zU, x + 1.6, 10, zT, R, { grain: "z", g: "uside" + x });
    m.box(1, 0, zT - 1.4, 41, 10, zT, R, { grain: "x", g: "utop" });
    for (const z of [37, 47]) m.box(2.6, 1.2, z, 39.4, 9.4, z + 0.8, R, { grain: "x", g: "shelf" + z });
    sidePanels(m, 1, 41, 0, 10, zU, zT, R);
    // the china: willow plates standing along the back of each shelf, cups and a teapot in front
    for (const [z, xs] of [[zU, [8, 34]], [37.8, [6, 13.5, 21, 28.5, 36]], [47.8, [6, 13.5, 21, 28.5, 36]]]) for (const x of xs) m.cyl("y", 1.4, 2.1, x, z + 3.7, 3.4, 3.4, "china", { g: "plate" + x + z, recv: false, rot: [["x", -0.12, [x, 1.4, z]]], paint: willow(x, z + 3.7) });
    for (const x of [8, 34]) { m.lathe(x + 6, 6, [[zU, 0.8], [zU + 0.4, 1.3], [zU + 2.4, 1.6]], "china", { g: "cup" + x, recv: false }); }
    m.ell(21, 5.5, zU + 3, 3.2, 2.8, 2.8, "china", { g: "teapot", recv: false, paint: (h) => (abs(h.p[2] - zU - 3) < 0.45 ? { mat: "willow", a: h.a } : null) });
    m.cyl("x", 23.6, 26.6, 5.5, zU + 3.2, 0.6, 0.6, "china", { g: "spout", rot: [["y", -0.6, [23.6, 5.5, zU + 3.2]]] }); m.ell(21, 5.5, zU + 6, 1, 1, 0.8, "china", { g: "lid" });
    for (const x of [7, 30]) m.lathe(x, 6, [[37.8, 0.8], [38.2, 1.3], [40, 1.6]], "china", { g: "cupb" + x, recv: false });
    // the glazed doors: frames, a cross of glazing bars, glass with its sheen, brass knobs
    for (const [x0, x1] of [[2.6, 21], [21, 39.4]]) {
      const g = "gd" + x0, yd = 9.4;
      m.box(x0, yd, zU + 1, x0 + 1.6, 10.2, zT - 1.4, R, { g, grain: "z" }); m.box(x1 - 1.6, yd, zU + 1, x1, 10.2, zT - 1.4, R, { g, grain: "z" });
      m.box(x0, yd, zT - 3.2, x1, 10.2, zT - 1.4, R, { g, grain: "x" }); m.box(x0, yd, zU + 1, x1, 10.2, zU + 2.6, R, { g, grain: "x" });
      m.box((x0 + x1) / 2 - 0.35, yd + 0.1, zU + 2.6, (x0 + x1) / 2 + 0.35, 10, zT - 3.2, R, { g, bevel: false }); m.box(x0 + 1.6, yd + 0.1, 42.2, x1 - 1.6, 10, 42.8, R, { g, bevel: false });
      m.box(x0 + 1.6, yd + 0.3, zU + 2.6, x1 - 1.6, yd + 0.5, zT - 3.2, "glass", { glass: true, g: g + "gl" });
    }
    knob(m, 19.8, 10.2, 42.5, 0.8, "brass"); knob(m, 22.2, 10.2, 42.5, 0.8, "brass");
    // the crown: a cornice, the pediment, a turned finial
    const zt = cornice(m, 1, 41, 0, 10, zT, R, [[0.4, 1.1], [1.1, 1.4], [0.5, 0.9]]);
    m.prism("y", 9.4, 10.8, [archRing(5, 37, zt, zt, 4.6, 2, (u) => 4.6 * (1 - abs(2 * u - 1))), archRing(16, 26, zt + 0.8, zt + 0.8, 2, 10, (u) => 2 * (1 - abs(2 * u - 1)))], R, { grain: "x", g: "ped" });
    m.lathe(21, 10, [[zt + 4, 1.1], [zt + 4.6, 1.5], [zt + 5.4, 0.8], [zt + 6, 1.3], [zt + 7.4, 0.3]], R, { g: "finial" });
    return { surface: 27.2 };
  });

  // ================================================================================================ SHELVES
  // the tall bookshelf (oak, five shelves of books in every binding — cloth and leather, gilt bands — leaning, stacked,
  // with a few gaps and a little brass clock and a fern), the short one (pine, two shelves, things can stand on top)
  function shelfCase(m, w, d, h, R, shelves, o = {}) {
    for (const x of [0, w - 2]) m.box(x, 0, 0, x + 2, d, h, R, { grain: "z", g: "side" + x });
    m.box(2, 0, 2.5, w - 2, 1, h, R, { grain: "z", g: "back", paint: (hh) => ({ a: hh.a + (hh.n[1] > 0.5 ? -0.14 : 0) + ((((hh.p[0] - 2) % 6) + 6) % 6 < 0.8 ? -0.3 : 0) }) });
    m.box(2, 1.6, 0, w - 2, d, 2.5, R, { grain: "x", g: "kick" });
    for (const z of shelves) m.box(2, 1, z, w - 2, d - 0.2, z + 1.2, R, { grain: "x", g: "shelf" + z });
    m.box(-0.5, -0.3, h, w + 0.5, d + 0.4, h + 1.4, R, { grain: "x", g: "topA" });
    if (o.crown) m.box(-1, -0.4, h + 1.4, w + 1, d + 0.8, h + 2.6, R, { grain: "x", g: "topB" });
    return h + (o.crown ? 2.6 : 1.4);
  }
  piece("bookshelf_tall", { cat: "storage", label: "Bookshelf, tall (oak)", foot: { w: 32, d: 11 }, against: "wall", interact: { label: "Look at the books" } }, (m) => {
    const R = "oak", w = 32, d = 11, sh = [2.5, 14.2, 25.9, 37.6, 49.3];
    const zt = shelfCase(m, w, d, 60, R, sh, { crown: true });
    sh.forEach((z, i) => {
      const z0 = z + 1.2, hmax = (sh[i + 1] ?? 60) - z0 - 0.6;
      if (i === 2) { books(m, 2.2, 17, z0, 1.4, d - 0.6, hmax, 11 + i * 7); bookStack(m, 18.5, 3, z0, 3, 5); m.ell(26, 5.5, z0 + 2.4, 2.4, 2, 2.4, "brass", { g: "clock", shiny: true, paint: (h) => (Math.hypot(h.p[0] - 26, h.p[2] - z0 - 2.6) < 1.5 && h.n[1] > 0.5 ? "#fff4dc" : null) }); m.box(24.2, 4, z0, 27.8, 7, z0 + 0.6, "brass", { g: "clockF" }); }
      else if (i === 4) { books(m, 2.2, 22, z0, 1.4, d - 0.6, hmax, 11 + i * 7); m.lathe(26.5, 5.5, [[z0, 1.4], [z0 + 2.8, 2], [z0 + 3.2, 1.8]], "crock", { g: "pot" }); for (let k = 0; k < 7; k++) m.ell(26.5 + cos(k * 0.9) * 1.8, 5.5 + sin(k * 0.9) * 1.2, z0 + 4.4 + (k % 3) * 0.6, 1.6, 1, 0.7, "leaf", { g: "fern", rot: [["z", k * 0.9, [26.5, 5.5, z0]]], ink: false }); }
      else books(m, 2.2, w - 2.2, z0, 1.4, d - 0.6, hmax, 11 + i * 7, { gaps: i === 0 ? 0.06 : 0 });
    });
    return { surface: zt };
  });
  piece("bookshelf_short", { cat: "storage", label: "Bookshelf, short (pine)", foot: { w: 32, d: 11 }, against: "wall", interact: { label: "Look at the books" } }, (m) => {
    const R = "pine", w = 32, d = 11, sh = [2.5, 14.8];
    const zt = shelfCase(m, w, d, 28, R, sh);
    books(m, 2.2, w - 2.2, 3.7, 1.4, d - 0.6, 10.4, 41);
    books(m, 2.2, 20, 16, 1.4, d - 0.6, 11.2, 53); bookStack(m, 21.5, 3, 16, 4, 9);
    return { surface: zt };
  });

  // the pantry shelves: rough pine boards on four posts against the wall; full: jars of jam and peaches and pickles under
  // gingham caps, crocks, tins, a flour sack, a basket of eggs, a basket of apples; sparse: what's left in March
  function jar(m, x, y, z, fill, hgt = 4.6, r = 1.6) {
    m.lathe(x, y, [[z, r], [z + hgt * 0.75, r * 1.05], [z + hgt * 0.85, r * 0.75], [z + hgt, r * 0.8]], fill, { g: "jar" + x + z, shiny: true, paint: (h) => (h.p[2] > z + hgt * 0.8 ? { mat: "glass", a: h.a } : abs(h.p[0] - x + r * 0.45) < 0.35 && h.n[1] > 0.3 ? { mat: "glass", a: 1 } : null) });
    m.ell(x, y, z + hgt + 0.2, r * 1.15, r * 1.15, 0.7, "check", { g: "cap" + x + z, paint: (h) => ((floor(h.p[0] * 1.5) + floor(h.p[1] * 1.5)) % 2 ? { mat: "cream", a: h.a } : null) });
  }
  function crock(m, x, y, z, r = 2.6, hgt = 6) {
    m.lathe(x, y, [[z, r * 0.85], [z + hgt * 0.5, r], [z + hgt * 0.9, r * 0.85], [z + hgt, r * 0.9]], "crock", { g: "crock" + x + z, paint: (h) => (abs(h.p[2] - z - hgt * 0.72) < 0.5 ? { mat: "willow", a: h.a } : h.n[2] > 0.8 ? { mat: "shadowDk", a: 0.35 } : null) });
  }
  function basket(m, x, y, z, w, d, fill) {
    m.box(x, y, z, x + w, y + d, z + 3.2, "wicker", { g: "bsk" + x + z, paint: (h) => ((floor(h.p[2] * 1.4) + floor((h.p[0] + h.p[1]) * 0.8)) % 2 ? { a: h.a - 0.22 } : null) });
    const r = rng(x * 7 + z); for (let i = 0; i < (fill === "apple" ? 5 : 6); i++) { const ex = x + 1.4 + r() * (w - 2.8), ey = y + 1.2 + r() * (d - 2.4); if (fill === "apple") m.ell(ex, ey, z + 3.4, 1.4, 1.4, 1.3, "apple", { g: "ap" + i + x, ink: false, shiny: true }); else m.ell(ex, ey, z + 3.3, 1, 1.2, 1, "egg", { g: "eg" + i + x, ink: false }); }
    m.box(x - 0.2, y - 0.2, z + 2.6, x + w + 0.2, y + d + 0.2, z + 3.3, "wicker", { g: "bskR" + x + z, bevel: false });
  }
  piece("pantry_shelves", { cat: "kitchen", label: "Pantry shelves (preserves)", foot: { w: 36, d: 11 }, against: "wall", states: ["full", "sparse"], interact: { label: "Look in the pantry" } }, (m, st) => {
    const R = "pine", w = 36, d = 11, sh = [2, 14, 26, 38, 50];
    m.box(1.6, 0, 0, w - 1.6, 0.8, 58, R, { grain: "z", g: "back", paint: (h) => ({ a: h.a + (h.n[1] > 0.5 ? -0.14 : 0) + ((((h.p[0] - 1.6) % 5.5) + 5.5) % 5.5 < 0.8 ? -0.3 : 0) }) });
    for (const x of [0, w - 1.8]) for (const y of [0, d - 1.8]) m.box(x, y, 0, x + 1.8, y + 1.8, 58, R, { grain: "z", g: "post" + x + y });
    for (const z of sh) m.box(0, 0.4, z, w, d, z + 1.1, R, { grain: "x", g: "board" + z });
    m.box(-0.3, 0, 56.8, w + 0.3, d + 0.2, 58, R, { grain: "x", g: "top" });
    const full = st === "full", J = ["jamR", "jamP", "jamG", "jamB"], z = (i) => sh[i] + 1.1;
    // bottom: the flour sack, a crock, a basket of apples
    m.ell(7, 5.5, z(0) + 4.2, 4.6, 4, 4.6, "flourS", { g: "sack", paint: (h) => (abs(h.p[2] - z(0) - 6.5) < 0.6 ? { mat: "rope", a: h.a } : (abs(h.p[0] - 7) < 2 && abs(h.p[2] - z(0) - 4) < 1.2 && h.n[1] > 0.4 ? { mat: "willow", a: 0.5 } : null)) });
    m.cyl("z", z(0) + 7.6, z(0) + 9, 7, 5.5, 1.6, 1.4, "flourS", { g: "sackT" });
    if (full) { crock(m, 17, 5.5, z(0), 3, 7.5); basket(m, 23, 2.5, z(0), 10, 7, "apple"); } else crock(m, 25, 5.5, z(0), 3, 7.5);
    // the jars
    for (const [i, n] of [[1, full ? 7 : 2], [2, full ? 7 : 3], [3, full ? 6 : 1]]) for (let k = 0; k < n; k++) { const x = 3.6 + k * (full ? 4.4 : 9) + (i % 2) * 1.2; if (x > w - 3) break; jar(m, x, 6, z(i), J[(k + i) % 4], i === 3 ? 4 : 4.6); }
    // the top shelf: tins and crocks, a basket of eggs
    if (full) { for (const x of [4, 8.5]) m.cyl("z", z(4), z(4) + 5, x, 5.5, 2, 2, "tin", { g: "tin" + x, shiny: true, paint: (h) => (abs(h.p[2] - z(4) - 2.5) < 1 ? { mat: "paintRed", a: h.a } : null) }); crock(m, 15.5, 5.5, z(4), 2.4, 5); basket(m, 21, 3, z(4), 9, 6, "egg"); }
    else m.cyl("z", z(4), z(4) + 5, 6, 5.5, 2, 2, "tin", { g: "tin", shiny: true, paint: (h) => (abs(h.p[2] - z(4) - 2.5) < 1 ? { mat: "paintRed", a: h.a } : null) });
    return { surface: 58 };
  });

  // ================================================================================================ BY THE DOOR
  // the hall tree: an oak settle-bench with a lift seat, arms, a tall back with a bevelled looking-glass, four brass coat
  // hooks and a carved crest with finials; coats: GrandPip's straw hat, Mom's shawl, Pip's red cap, Pa's old wool coat
  piece("hall_tree", { cat: "hall", label: "Hall tree (bench, mirror, hooks)", foot: { w: 30, d: 12 }, against: "wall", states: ["empty", "coats"], interact: { label: "Hang up your things" } }, (m, st) => {
    const R = "oak";
    m.box(0, 1.6, 0, 30, 11.4, 14, R, { grain: "x", g: "box" });
    for (const [a, b] of [[2, 14.4], [15.6, 28]]) m.box(a, 11.3, 2.2, b, 11.8, 12, R, { grain: "x", g: "boxp" + a, lit: -0.03 });
    m.box(-0.4, 1.4, 14, 30.4, 12.4, 15.4, R, { grain: "x", g: "seat" });
    for (const x of [0, 28]) { m.box(x, 1.6, 15.4, x + 2, 11, 21, R, { grain: "y", g: "arm" + x }); m.box(x - 0.4, 1.4, 21, x + 2.4, 12, 22.2, R, { grain: "y", g: "armT" + x }); }
    m.box(0, 0, 0, 30, 1.6, 58, R, { grain: "z", g: "back" });
    m.box(6, 1.6, 31, 24, 2.3, 51, R, { grain: "z", g: "mframe" });
    m.box(7.4, 2.3, 32.4, 22.6, 2.6, 49.6, "mirror", { g: "mglass", paint: mirrorPaint });
    m.prism("y", 0, 1.6, archRing(0, 30, 58, 58, 5, 16, (u) => 5 * Math.pow(sin(u * PI), 0.8)), R, { grain: "x", g: "crest" });
    for (const x of [1, 29]) { m.lathe(x, 1, [[58, 1.1], [59.2, 0.8], [60.4, 1.2], [61, 0.5]], R, { g: "fin" + x }); m.ell(x, 1, 61.6, 0.9, 0.9, 1, R, { g: "finb" + x }); }
    const hooks = [[3.5, 54], [26.5, 54], [3.5, 42], [26.5, 42]];
    for (const [x, z] of hooks) { m.cyl("y", 1.6, 4, x, z, 0.45, 0.45, "brass", { g: "hk" + x + z, shiny: true }); m.cyl("z", z, z + 1.4, x, 3.8, 0.45, 0.45, "brass", { g: "hku" + x + z, shiny: true }); }
    if (st === "coats") {
      m.ell(3.5, 5, 52, 5.2, 4.4, 1, "straw", { g: "brim", paint: (h) => (h.n[2] > 0.5 && (floor(Math.hypot(h.p[0] - 3.5, h.p[1] - 5) * 1.5) % 2) ? { a: h.a - 0.2 } : null) }); m.cyl("z", 52, 55.5, 3.5, 5, 2.9, 2.6, "straw", { g: "crown" }); m.cyl("z", 52.6, 53.6, 3.5, 5, 3, 2.7, "check", { g: "band" });
      m.prism("y", 3.2, 5.2, [[24, 54], [29, 54], [31, 36], [27.5, 33], [22, 36]], "shawl", { g: "shawl", paint: (h) => ((floor(h.p[0]) + floor(h.p[2])) % 4 === 0 ? { a: h.a + 0.25 } : null) });
      for (let x = 22.5; x < 31; x += 1.2) m.cyl("z", 31.5, 34, x, 4.2, 0.25, 0.25, "shawl", { g: "fringe" + x, ink: false });
      m.ell(3.5, 4.2, 39.6, 2.8, 2.4, 2.6, "cap", { g: "cap" }); m.ell(3.5, 4.2, 42.6, 1.2, 1.2, 1.2, "cream", { g: "pom" });
      garment(m, 26.5, 3.4, 6.4, 42, 16, "wool", { sw: 3.4, hw: 4.2, waist: 30, g: "coat", paint: (h) => (abs(h.p[0] - 26.5) < 0.35 ? h.a - 0.3 : abs(h.p[0] - 27.4) < 0.5 && floor(h.p[2]) % 5 === 0 ? "#e0aa4a" : null) });
    }
    return { surface: 15.4 };
  });
  // the coat rack: a turned oak pole on four splayed feet, eight pegs in two tiers, a ball on top; coats: a hat, a
  // coat, a scarf
  piece("coat_rack", { cat: "hall", label: "Coat rack (turned pole, pegs)", foot: { w: 16, d: 16 }, against: "free", states: ["empty", "coats"], interact: { label: "Hang up your things" } }, (m, st) => {
    const R = "oak", c = 8;
    for (let k = 0; k < 4; k++) m.prism("y", c - 0.8, c + 0.8, [[c, 0], [c + 7.6, 0], [c + 7.6, 0.8], [c + 2, 3.4], [c, 4.6]], R, { g: "leg" + k, rot: [["z", PI / 4 + k * PI / 2, [c, c, 0]]], grain: "x" });
    m.lathe(c, c, [[0, 1.8], [2.4, 1.6], [4.4, 1.1], [6, 1.4], [7, 0.9], [48, 0.8], [49, 1.3], [50, 1.4], [51, 0.7]], R, { g: "pole" });
    m.ell(c, c, 52.4, 1.6, 1.6, 1.8, R, { g: "ball" });
    for (let k = 0; k < 8; k++) { const z = k % 2 ? 44 : 48.6, ang = k * PI / 4; m.cyl("y", c, c + 4.4, c, z, 0.5, 0.5, R, { g: "peg" + k, rot: [["x", 0.5, [c, c, z]], ["z", ang, [c, c, z]]] }); }
    if (st === "coats") {
      m.ell(c, c, 51.2, 4.4, 4.4, 0.8, "ebony", { g: "hatB" }); m.cyl("z", 51.2, 55, c, c, 2.6, 2.6, "ebony", { g: "hatC" }); m.cyl("z", 51.6, 52.6, c, c, 2.7, 2.7, "bkOx", { g: "hatBand" });
      garment(m, c + 3.4, c - 1.2, c + 1.6, 46.5, 20, "navy", { sw: 2.4, hw: 3.8, waist: 36, g: "coat", rot: [["z", -0.5, [c, c, 0]]] });
      m.prism("x", c - 1, c + 1, [[c - 4.2, 44], [c - 2, 44.6], [c - 2.6, 33], [c - 4.4, 33.4]], "check", { g: "scarf", paint: (h) => ((floor(h.p[1] * 1.2) + floor(h.p[2] * 0.8)) % 2 ? { mat: "cream", a: h.a } : null) });
    }
  });
  // the umbrella stand: a salt-glazed stoneware crock with cobalt bands, two rolled umbrellas (black and green) and a
  // walking cane
  piece("umbrella_stand", { cat: "hall", label: "Umbrella stand (crock, umbrellas, cane)", foot: { w: 12, d: 12 }, against: "free", interact: { label: "Take an umbrella" } }, (m) => {
    const c = 6;
    m.lathe(c, c, [[0, 4.2], [0.6, 4.6], [6, 4.8], [12, 4.4], [13, 4.9], [14, 4.7]], "crock", { g: "crock", paint: (h) => { if (h.n[2] > 0.9) return { mat: "shadowDk", a: 0.25 }; const z = h.p[2]; return abs(z - 2.6) < 0.6 || abs(z - 11.2) < 0.6 ? { mat: "willow", a: h.a } : abs(z - 7) < 1.8 && abs(h.p[0] - c + 1) < 1.6 && h.n[1] > 0.4 ? { mat: "willow", a: 0.45 } : null; } });
    m.cyl("z", 13.6, 14.1, c, c, 3.9, 3.9, "shadowDk", { g: "hole", flat: true, paint: () => ({ a: 0.2 }) });
    const umb = (x, y, tilt, mat, g) => {
      const rot = [["y", tilt, [x, y, 4]]];
      m.lathe(x, y, [[4, 0.4], [6, 1.6], [12, 1.9], [20, 1.4], [23, 0.6], [24, 0.4]], mat, { g, rot, paint: (h) => (floor(Math.atan2(h.pl[1] - y, h.pl[0] - x) * 3 / PI + 3) % 2 ? { a: h.a - 0.18 } : null) });
      m.cyl("z", 23.6, 29, x, y, 0.4, 0.4, "wood", { g: g + "s", rot });
      m.cyl("x", x - 2.4, x + 0.4, y, 29.4, 0.6, 0.6, "walnut", { g: g + "h", rot });
    };
    umb(4.4, 5.4, -0.16, "ebony", "u1"); umb(7.6, 6.8, 0.14, "seaGreen", "u2");
    m.cyl("z", 3, 30, 6.4, 3.8, 0.55, 0.55, "walnut", { g: "cane", rot: [["x", 0.12, [6.4, 3.8, 3]]] }); m.cyl("y", 2, 4, 6.4, 30.4, 0.6, 0.6, "walnut", { g: "caneH", rot: [["x", 0.12, [6.4, 3.8, 3]]] });
  });

  // ================================================================================================ PIANOS AND THE ORGAN
  // a keyboard: ivory naturals (a hairline between keys where the pixels allow it) and ebony sharps in their twos and threes
  function keyboard(m, x0, x1, y0, y1, z, n) {
    const kw = (x1 - x0) / n;
    m.box(x0, y0, z, x1, y1, z + 0.6, "ivory", { g: "keys", bevel: false, paint: (h) => { if (h.k < 1) return null; const u = h.p[0] - x0, a0 = floor((u - 0.5 / h.k) / kw), a1 = floor((u + 0.5 / h.k) / kw); return a0 !== a1 ? { a: 0.3 } : h.n[2] > 0.5 ? { a: 0.82 } : null; } });
    for (let i = 0; i < n - 1; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) { const cx = x0 + (i + 1) * kw; m.box(cx - kw * 0.32, y0, z + 0.6, cx + kw * 0.32, y0 + (y1 - y0) * 0.6, z + 1.25, "ebony", { g: "sharp" + i, ink: false, dot: true, bevel: false }); }
    m.box(x0, y0 - 0.6, z, x1, y0, z + 1.2, "felt", { g: "keyfelt", bevel: false });
  }
  // sheet music: two pages open on a stand (staves of grey lines, black notes), leaning back
  function music(m, x0, x1, yb, z0, z1, tilt) {
    const rot = [["x", tilt, [x0, yb, z0]]], mid = (x0 + x1) / 2;
    m.box(x0, yb, z0, x1, yb + 0.35, z1, "paper", { g: "music", rot, bevel: false, paint: (h) => {
      if (h.nl[1] < 0.5) return null;
      if (abs(h.pl[0] - mid) < 0.3) return { a: 0.3 };
      const v = h.pl[2] - z0 - 1.2, s = ((v % 2.6) + 2.6) % 2.6;
      if (v > 0 && v < z1 - z0 - 2 && s < 0.9 && abs(h.pl[0] - mid) > 0.8 && abs(h.pl[0] - x0) > 0.8 && abs(h.pl[0] - x1) > 0.8) return hash(floor(h.pl[0] * 1.3), floor(v / 2.6)) > 0.72 ? "#3a3048" : { a: 0.35 };
      return { a: 0.85 };
    } });
  }
  // an upright piano (the parlour's tall one, or the little cottage piano): the case, the lid, fretwork with silk behind
  // it, the key bed on its cheeks and turned legs, the fallboard (closed over the keys / folded away), a music ledge,
  // the lower panels, two brass pedals, candle sconces
  function upright(m, st, P) {
    const { w, d, cd, H, kz } = P, R = P.wood, open = st !== "closed";
    m.box(0, 0, 0, w, cd + 0.4, 2, R, { grain: "x", g: "plinth" });
    m.box(0, 0, 2, w, cd, H, R, { grain: "z", g: "case" });
    m.box(-0.4, -0.4, H, w + 0.4, cd + 0.8, H + 1.4, R, { grain: "x", g: "lid" });
    for (const x of [3, w * 0.36, w * 0.64 - 3, w - 6]) m.box(x, -0.8, 2, x + 3, 0, H - 1, R, { grain: "z", g: "post" + x, lit: -0.04 });
    m.box(2, -0.6, H * 0.45, w - 2, 0, H * 0.45 + 2.4, R, { grain: "x", g: "brace" });
    m.box(-0.2, cd - 0.2, H - 1.6, w + 0.2, cd + 0.5, H, R, { grain: "x", g: "frieze" });
    if (P.fret) m.box(5, cd - 0.2, kz + 6.5, w - 5, cd + 0.3, H - 3, R, { g: "fret", paint: (h) => { if (h.n[1] < 0.5) return null; const u = h.p[0] - w / 2, v = h.p[2] - (kz + 6.5 + H - 3) / 2; const f = sin(u * 0.85) * cos(v * 0.95) + 0.5 * sin(Math.hypot(u * 0.6, v) * 1.3); return f > 0.55 ? { mat: "redVel", a: 0.42 } : null; } });
    else { m.box(6, cd, kz + 7, w - 6, cd + 0.4, H - 3.5, R, { grain: "x", g: "upPanel", lit: -0.03 }); m.ell(w / 2, cd + 0.4, (kz + 7 + H - 3.5) / 2, 4, 0.4, 2.6, "burl", { g: "oval", paint: (h) => ({ a: h.a + (sin(h.p[0] * 1.6 + h.p[2]) > 0.6 ? 0.2 : 0) }) }); }
    for (const x of [0, w - 2.8]) { m.box(x, cd, kz - 4, x + 2.8, d - 0.6, kz + 2.6, R, { grain: "y", g: "cheek" + x }); m.cyl("x", x, x + 2.8, d - 1.6, kz + 2.6, 1, 1, R, { g: "cheekR" + x }); }
    m.box(2.8, cd, kz - 3.4, w - 2.8, d, kz, R, { grain: "x", g: "keybed" });
    if (open) {
      keyboard(m, 3.2, w - 3.2, cd + 0.6, d - 0.5, kz, P.keys);
      m.box(2.8, cd - 0.2, kz + 1.2, w - 2.8, cd + 0.7, kz + 5.4, R, { grain: "x", g: "fallO" });
      m.box(w / 2 - 12, cd, kz + 5.4, w / 2 + 12, cd + 2, kz + 6.2, R, { grain: "x", g: "ledge" });
      if (st === "music") music(m, w / 2 - 10, w / 2 + 10, cd + 0.6, kz + 6.2, kz + 14, 0.2);
    } else m.prism("x", 2.8, w - 2.8, [[cd, kz], [d - 0.3, kz], [d - 0.3, kz + 1.3], [cd + 1.8, kz + 5.4], [cd, kz + 5.4]], R, { grain: "x", g: "fallC", paint: (h) => (h.n[2] > 0.3 && abs(h.p[0] - w / 2) < 4 && abs(h.p[1] - cd - 3.2) < 0.4 && floor(h.p[0] * 1.5) % 2 ? { mat: "gilt", a: 0.8 } : null) });
    if (P.legs === "turned") for (const x of [1.4, w - 1.4]) m.lathe(x, d - 1.8, [[0, 1.1], [0.8, 1.5], [2, 1.0], [kz * 0.4, 1.5], [kz * 0.62, 1.0], [kz - 5.4, 1.3], [kz - 4, 1.6]], R, { g: "leg" + x });
    else for (const x of [0.4, w - 2.4]) m.box(x, d - 2.6, 0, x + 2, d - 0.6, kz - 4, R, { grain: "z", g: "leg" + x });
    m.box(3, cd - 0.2, 2, w - 3, cd + 0.3, kz - 4, R, { grain: "z", g: "lower" });
    for (const [a, b] of [[5, w / 2 - 1], [w / 2 + 1, w - 5]]) m.box(a, cd + 0.3, 4, b, cd + 0.7, kz - 6, R, { grain: "x", g: "lp" + a, lit: -0.03 });
    for (const x of [w / 2 - 3.6, w / 2 + 1]) m.box(x, cd + 0.3, 0.8, x + 2.6, cd + 3.4, 1.6, "brass", { g: "pedal" + x, shiny: true, ink: false });
    if (P.sconces) for (const x of [1, w - 1]) { m.cyl("y", cd, cd + 3, x, H - 8, 0.4, 0.4, "brass", { g: "sc" + x, shiny: true }); m.ell(x, cd + 3, H - 7.8, 1.6, 1.6, 0.5, "brass", { g: "scd" + x, shiny: true }); m.cyl("z", H - 7.6, H - 4, x, cd + 3, 0.6, 0.6, "wax", { g: "cnd" + x }); }
    return { surface: H + 1.4, play: { x: w / 2, y: d + 7 } };
  }
  const KEYS = { cat: "music", against: "wall", states: ["closed", "open", "music"], interact: { label: "Play the piano" } };
  piece("piano_upright", Object.assign({ label: "Upright parlour piano (walnut, fretwork, sconces)", foot: { w: 48, d: 20 } }, KEYS), (m, st) => upright(m, st, { w: 48, d: 20, cd: 12, H: 42, kz: 21, wood: "walnut", legs: "turned", fret: true, sconces: true, keys: 26 }));
  piece("piano_spinet", Object.assign({ label: "Little cottage piano (spinet, cherry)", foot: { w: 38, d: 17 } }, KEYS), (m, st) => upright(m, st, { w: 38, d: 17, cd: 10.5, H: 31, kz: 19.5, wood: "cherry", legs: "square", fret: false, sconces: false, keys: 21 }));

  // the grand piano (the fine Victorian one: rosewood with a gilt line round the rim, three heavy turned legs on brass
  // castors, the lyre with its three pedals); open: the lid raised on its prop stick showing the gilt iron plate and the
  // strings, the music desk up, the fallboard folded away; music: the sheet music on the desk
  function offsetPoly(pts, dist) {   // move a polygon's edges in by dist (simple mitre; good for gentle outlines)
    let area = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) area += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]);
    const sgn = area > 0 ? 1 : -1, n = pts.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
      const n1 = nrm([-(b[1] - a[1]) * sgn, (b[0] - a[0]) * sgn, 0]), n2 = nrm([-(c[1] - b[1]) * sgn, (c[0] - b[0]) * sgn, 0]);
      const bis = nrm([n1[0] + n2[0], n1[1] + n2[1], 0]), cs = max(0.35, bis[0] * n1[0] + bis[1] * n1[1]);
      out.push([b[0] - bis[0] * dist / cs, b[1] - bis[1] * dist / cs]);
    }
    return out;
  }
  const GRAND = [[0, 51], [0, 3.4], [2.6, 1.2], [7, 0], [12.6, 0.6], [17.4, 3.4], [20.6, 8.6], [23, 15], [26, 21], [30.4, 25.2], [35.2, 29], [38.6, 34], [40, 40], [40, 51]];
  piece("piano_grand", { cat: "music", label: "Grand piano (Victorian rosewood)", foot: { w: 41, d: 59 }, against: "free", states: ["closed", "open", "music"], interact: { label: "Play the piano" } }, (m, st) => {
    const R = "rosewood", open = st !== "closed", inner = offsetPoly(GRAND, 1.4), inner2 = offsetPoly(GRAND, 3.2), rimTop = 24.6;
    const ox = 0.5;   // (the footprint is 41 wide: the cheeks stand a little proud of the case)
    const sh = (pts) => pts.map((p) => [p[0] + ox, p[1]]);
    m.prism("z", 13.2, 14.2, sh(GRAND), R, { g: "bottom", grain: "y" });
    m.prism("z", 14, rimTop, [sh(GRAND), sh(inner)], R, { g: "rim", grain: "x", paint: (h) => (h.n[2] < 0.5 && abs(h.p[2] - (rimTop - 1.6)) < 0.45 ? { mat: "gilt", a: h.a + 0.15 } : null) });
    if (open) {
      m.prism("z", 14, 15.6, sh(inner), "pine", { g: "board", lit: -0.05 });
      m.prism("z", 15.6, 17.4, sh(inner2), "gilt", { g: "plate", shiny: true, paint: (h) => { if (h.n[2] < 0.5) return null; const u = h.p[0] - ox; if (h.p[1] > 44 && h.p[1] < 47 && floor(u * 1.4) % 2 === 0) return { mat: "iron", a: 0.9 }; if (h.p[1] < 44 && ((u % 1.4) + 1.4) % 1.4 < 0.5) return { mat: "iron", a: 0.75 }; return (Math.hypot(u - 14, h.p[1] - 26) < 3.2 || Math.hypot(u - 24, h.p[1] - 36) < 2.6) ? { mat: "rosewood", a: 0.3 } : null; } });
      m.prism("z", rimTop, rimTop + 1, sh(GRAND), R, { g: "lid", grain: "y", rot: [["y", -0.72, [ox, 0, rimTop]]], paint: (h) => (h.nl[2] < -0.5 ? { a: h.a + 0.12 } : null) });
      m.cyl("z", rimTop, rimTop + 23.5, ox + 35, 31, 0.5, 0.5, R, { g: "prop", rot: [["y", -0.52, [ox + 35, 31, rimTop]]] });
      m.box(ox + 9, 46, rimTop, ox + 31, 47.2, rimTop + 7.4, R, { g: "desk", grain: "x", rot: [["x", 0.24, [ox + 9, 47.2, rimTop]]], paint: (h) => (h.nl[1] > 0.5 && (floor(h.pl[0] * 0.8) + floor(h.pl[2] * 0.8)) % 3 === 0 ? { a: h.a - 0.3 } : null) });
      if (st === "music") music(m, ox + 10.5, ox + 29.5, 47.25, rimTop + 1.4, rimTop + 8.6, 0.24);
    } else m.prism("z", rimTop, rimTop + 1, sh(GRAND), R, { g: "lid", grain: "y" });
    // the keyboard
    m.box(-0.3, 51, 17, 40.8, 58.4, 21, R, { grain: "x", g: "keybed", paint: (h) => (h.n[1] > 0.5 && abs(h.p[2] - 19) < 0.4 ? { mat: "gilt", a: 0.7 } : null) });
    for (const x of [-0.3, 39.2]) { m.box(x, 51, 21, x + 1.6, 58.4, 23.2, R, { g: "cheek" + x }); m.ell(x + 0.8, 57.4, 23.2, 0.8, 1, 0.8, R, { g: "cheekB" + x }); }
    if (open) { keyboard(m, 1.4, 39.1, 51.8, 57.8, 21, 24); m.box(1.3, 51, 21.4, 39.2, 51.9, 24.4, R, { g: "fallO", grain: "x" }); }
    else m.prism("x", 1.3, 39.2, [[51, 21], [57.9, 21], [57.9, 22.2], [52.6, 24.4], [51, 24.4]], R, { grain: "x", g: "fallC", paint: (h) => (h.n[2] > 0.3 && abs(h.p[0] - 20) < 4 && abs(h.p[1] - 54.6) < 0.45 && floor(h.p[0] * 1.5) % 2 ? { mat: "gilt", a: 0.85 } : null) });
    // the legs, the lyre and pedals
    for (const [x, y] of [[3.2, 49.5], [37.8, 49.5], [13.5, 7]]) { m.lathe(x, y, [[0.4, 1.2], [1, 1.7], [1.8, 2.3], [2.8, 2.6], [3.6, 2], [7.5, 2.4], [10.6, 1.8], [12.2, 2.6], [13.4, 2.7]], R, { g: "leg" + x }); m.ell(x, y, 0.5, 1, 1, 0.6, "brass", { g: "castor" + x, shiny: true, ink: false, dot: true }); }
    m.prism("y", 48.6, 49.4, [[[16.6, 1.8], [23.4, 1.8], [24.8, 6], [24.4, 10], [22.8, 13.4], [17.2, 13.4], [15.6, 10], [15.2, 6]], [[18, 3.2], [22, 3.2], [23.2, 6], [23, 9.6], [21.8, 12], [18.2, 12], [17, 9.6], [16.8, 6]]], R, { g: "lyre" });
    for (const x of [18.8, 20, 21.2]) m.cyl("z", 3.2, 12, x, 49, 0.3, 0.3, "gilt", { g: "lyreS", ink: false });
    m.box(16, 47.6, 0.4, 24, 50.6, 2, R, { g: "lyreB" });
    for (const x of [17.4, 19.5, 21.6]) m.box(x, 49.6, 1.4, x + 1.2, 53.2, 2.2, "brass", { g: "ped" + x, shiny: true, ink: false });
    return { surface: open ? null : rimTop + 1, play: { x: 20.5, y: 66 } };
  });

  // the pump organ (a parlour reed organ, walnut, Eastlake style): the case on its treadles (carpeted), the keyboard and
  // the row of stop knobs, a spindle gallery, the tall back with a looking-glass, little shelves and a carved crest
  piece("organ_pump", Object.assign({ label: "Pump organ (reed organ, walnut)", foot: { w: 44, d: 22 } }, KEYS, { interact: { label: "Play the organ" } }), (m, st) => {
    const R = "walnut", w = 44, d = 22, open = st !== "closed";
    m.box(0, 0, 0, w, 16, 22, R, { grain: "z", g: "case" });
    for (const [a, b] of [[4, 20], [24, 40]]) m.box(a, 16, 4, b, 16.4, 13, R, { grain: "x", g: "lp" + a, lit: -0.03 });
    m.box(18, 16, 13.6, 26, 16.4, 19.4, R, { g: "swell", paint: (h) => (h.n[1] > 0.5 && (floor(h.p[0] * 1.2) % 2) ? { mat: "redVel", a: 0.45 } : null) });
    for (const x of [9.5, 23]) m.box(x, 15.6, 0.6, x + 11.5, 21.6, 1.6, "felt", { g: "tread" + x, rot: [["x", -0.3, [x, 21.6, 0.6]]], paint: (h) => (abs(h.pl[0] - x - 5.75) > 4.6 || abs(h.pl[1] - 18.6) > 2.4 ? { mat: "mustard", a: h.a } : null) });
    for (const x of [0, w - 3]) { m.box(x, 16, 13, x + 3, d - 0.5, 26, R, { grain: "y", g: "cheek" + x }); m.lathe(x + 1.5, d - 2, [[0, 1.2], [1, 1.5], [3, 1.0], [8, 1.4], [12, 1.0], [13, 1.4]], R, { g: "pillar" + x }); m.cyl("x", x, x + 3, d - 1.5, 26, 1, 1, R, { g: "scroll" + x }); }
    m.box(3, 16, 20, w - 3, d, 23.2, R, { grain: "x", g: "keybed" });
    if (open) { keyboard(m, 3.4, w - 3.4, 16.6, d - 0.5, 23.2, 24); m.box(3, 15.6, 23.2, w - 3, 16.4, 25.5, R, { g: "fallO", grain: "x" }); }
    else m.prism("x", 3, w - 3, [[16, 23.2], [d - 0.4, 23.2], [d - 0.4, 24.2], [17.4, 25.5], [16, 25.5]], R, { grain: "x", g: "fallC" });
    m.box(0, 0, 22, w, 12, 34, R, { grain: "z", g: "upper" });
    m.box(3, 12, 25.5, w - 3, 16, 28.2, R, { grain: "x", g: "stoprail" });
    for (const x of [5.5, 8.5, 11.5, 14.5, 29.5, 32.5, 35.5, 38.5]) { m.cyl("y", 15.8, 16.6, x, 26.9, 0.45, 0.45, R, { g: "stopS" + x, ink: false, dot: true }); m.ell(x, 16.7, 26.9, 0.85, 0.4, 0.85, "ivory", { g: "stop" + x, ink: false, dot: true }); }
    if (open) { m.box(13, 11.2, 28.2, 31, 12.4, 35, R, { g: "desk", grain: "x", rot: [["x", 0.18, [13, 12.4, 28.2]]] }); if (st === "music") music(m, 14, 30, 12.45, 29.2, 35.8, 0.18); }
    m.box(-0.4, -0.4, 34, w + 0.4, 12.8, 35.4, R, { grain: "x", g: "cap" });
    for (let x = 3; x <= w - 3; x += 2.4) m.cyl("z", 35.4, 38, x, 11.6, 0.4, 0.4, R, { g: "gal", ink: false });
    m.box(1, 10.8, 38, w - 1, 12.4, 38.8, R, { grain: "x", g: "galR" });
    // the tall back: the glass, the shelves, the crest and finials
    m.box(2, 0, 35.4, w - 2, 1.8, 58, R, { grain: "z", g: "back" });
    m.box(14, 1.8, 40, 30, 2.1, 54.4, R, { g: "mframe" }); m.box(15.2, 2.1, 41.2, 28.8, 2.4, 53.2, "mirror", { g: "mglass", paint: mirrorPaint });
    for (const [x0, x1] of [[3, 12.5], [31.5, 41]]) for (const z of [43, 50.5]) { m.box(x0, 1.8, z, x1, 6.2, z + 0.9, R, { grain: "x", g: "shelf" + x0 + z }); m.prism("x", (x0 + x1) / 2 - 0.5, (x0 + x1) / 2 + 0.5, [[1.8, z], [5, z], [1.8, z - 3]], R, { g: "brk" + x0 + z }); }
    m.lathe(7.8, 4, [[50.5 + 0.9, 1], [53, 1.4], [54.2, 0.6], [55, 0.9]], "dressBlue", { g: "vase", shiny: true });
    m.lathe(36.2, 4, [[43.9, 1.2], [44.4, 0.6], [47.5, 0.5]], "wax", { g: "candle" });
    m.prism("y", 0, 1.8, archRing(2, w - 2, 58, 58, 4.4, 16, (u) => 4.4 * Math.pow(sin(u * PI), 0.75)), R, { grain: "x", g: "crest" });
    for (const x of [3, w - 3]) m.lathe(x, 1, [[58, 1.1], [59.4, 0.8], [60.4, 1.2], [61.4, 0.4]], R, { g: "fin" + x });
    m.lathe(w / 2, 1, [[62.2, 1], [63.2, 1.3], [64.4, 0.4]], R, { g: "finC" });
    return { surface: 35.4, play: { x: w / 2, y: d + 6 } };
  });

  //@@PIECES@@

  FB._finish3d();
})(typeof window !== "undefined" ? window : globalThis);
