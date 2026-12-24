// The structure library (asset wave W2, batch B; tools/map-editor/CATALOGUE.md B.0 rugs / windows and curtains / cellar
// doors, B.3 trims, openings, railings, posts and beams, B.5 quilts): every piece is ONE definition painted through the game's
// interior kit (Village.Interior.kit.buf) in either look — the 3D style (4 tones lit from the upper left, the checker dither
// where tones meet, a 1 px #1d1630 outline and inner lines) or the 2D style (flat snapped tones, the 2D ink, ×0.6, painted by
// art2d/lib-structure2d.js through the same painters) — at any scale (re-rendered, never resampled), with named colour
// regions (CATALOGUE "The colour-region standard"; the rugs use B.0's field / border / pattern / pattern2 / fringe) and presets.
//
// Rotations (PLAN §6.5, §7.1): flat things (rugs, quilt spreads, floor hatches) and free-standing parts (newels, posts,
// balusters, handrails, beams) are painted at any of the 8 yaws (the footprint turned, the light staying upper left).
// Openings follow their wall: a door is drawn face-on in a back wall (S) or from above in a side wall (E / W, as door_side);
// windows, curtains, casings and trim strips face the room (S).
//
//   Village.StructLib = { PIECES, names(), paint(name, state, rot, look, popts) → { c, ax, ay, … }, registerAll(style, look),
//                         Quilts: { LIST, at(id, u, v) → region index, colour(id, u, v, R, a, B, X, Y) }, fitCurtain(window, params) }
//   Registered with Village.Interior.register (registry v2: painter(state, style, rot, { scale, ramps, params }); meta.caps
//   { scale: "model", pal: true, params: true }, meta.regions (lazy), meta.palettes (presets), meta.params (ranges / choices)).
//   Each is also a kit recipe (Village.Interior.recipes[name], rot S at its default size) so the map editor's recipe adapter
//   recolours and scales it until the editor reads registry v2 directly.
//
// Scale (tools/house-interior.md §2): Pip ≈ 30 px tall; a door 24 × 55; walls 64 drawn; a floor tile 16. Period (§14): a
// late-1800s prairie farmhouse: pine and oak, milk paint, wrought iron, rag rugs, calico and lace, wavy old glass.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const SL = V.StructLib = V.StructLib || {};
  const { abs, min, max, floor, ceil, sin, cos, atan2, hypot, round, sqrt, PI } = Math;
  const TAU = PI * 2;
  const md = (v, m) => ((v % m) + m) % m;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hash = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); };
  const ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"], YAW = { S: 0, SE: 45, E: 90, NE: 135, N: 180, NW: 225, W: 270, SW: 315 };
  function turn(rot) { const I = V.Interior; if (I && I.turn) return I.turn(rot); const a = ((YAW[rot] ?? 0) * PI) / 180, c = round(cos(a) * 1e6) / 1e6, s = round(sin(a) * 1e6) / 1e6; return { rot, a, c, s, diag: (YAW[rot] ?? 0) % 90 !== 0, f: (x, y) => [x * c + y * s, -x * s + y * c], i: (X, Y) => [X * c - Y * s, X * s + Y * c] }; }

  // ---------------------------------------------------------------------------------------------- the ramps
  // the library's own (installed into the kit's MAT and the 2D look's palette, never replacing a key that's there); the
  // floors' and walls' ramps (shared/materials-lib.js) are there too
  const RAMPS = {
    rugRust: ["#e2876a", "#c8644a", "#9a4834", "#6a3024"], rugMustard: ["#f2cc74", "#dcaa50", "#ae8036", "#785622"],
    rugIndigo: ["#8ea4cc", "#687eac", "#4c5e86", "#34405e"], rugMoss: ["#a8c088", "#86a066", "#64804c", "#465a36"],
    rugCream: ["#fff2d8", "#eedcb6", "#ccb690", "#9c886a"], rugMadder: ["#d47466", "#b05448", "#843a34", "#582424"],
    rugBrown: ["#b48a64", "#906848", "#6c4a32", "#483222"], rugRose: ["#f2b4b4", "#dc8e94", "#b26a74", "#7e4a54"],
    rugNavy: ["#6e7ea8", "#4e5c84", "#384262", "#262c44"], coir: ["#e2be82", "#c49c60", "#9a7642", "#6a502c"],
    fleece: ["#fffaee", "#f2e8d4", "#d4c6aa", "#a29478"], fringeWool: ["#fbf0d6", "#e6d4b0", "#c2ac88", "#907c60"],
    curtainCheck: ["#fff0e8", "#e8706a", "#b84a48", "#7e2e34"], curtainCalico: ["#c4d4f0", "#98aedc", "#6e84b4", "#4c5a84"],
    curtainVelvet: ["#9cba86", "#6e925e", "#4e6e44", "#344a30"], curtainRose: ["#fbd6dc", "#eeaabc", "#cc7c94", "#94506a"],
    curtainLinen: ["#fbf3e2", "#ebdcc0", "#cbb894", "#9c8a6a"], laceWhite: ["#ffffff", "#f6f0e4", "#dcd2be", "#aca08a"],
    shadeHolland: ["#f2e2b8", "#dcc690", "#b4a06c", "#84744e"], rodBrass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"],
    rodWood: ["#c48e5c", "#9e6c40", "#764e2c", "#4e321c"], shutterGreen: ["#9cbc9e", "#76987c", "#56745e", "#3a5242"],
    shutterBlue: ["#a2b8d4", "#7a92b4", "#5a708e", "#3e4e66"], doorPine: ["#e2b47e", "#c49058", "#9a6c3c", "#6a4826"],
    doorPaint: ["#9eb6b0", "#7a948e", "#5a726e", "#3e504e"], doorRed: ["#c86c58", "#a24e40", "#783630", "#4e2222"],
    frameWhite: ["#fffaf0", "#ece2cc", "#c8baa0", "#988a72"], sashWood: ["#d8a874", "#b4844e", "#8a6034", "#5c3e22"],
    latchIron: ["#8e8c9a", "#5e5c6c", "#403e4c", "#28262e"], hingeBlack: ["#6e6c7c", "#4c4a58", "#34323e", "#211f2a"],
    screenMesh: ["#b8bcc4", "#8e929c", "#6a6e78", "#4a4e56"], glassPane: ["#eaf6fa", "#c4e0ea", "#94bccc", "#6a90a2"],
    newelOak: ["#d4a26c", "#b07c48", "#865a30", "#5a3a1e"], railWalnut: ["#a6764e", "#805436", "#5c3a26", "#3c2418"],
    balusterIron: ["#7a7888", "#565464", "#3c3a48", "#26242e"], stickBark: ["#b49a7c", "#8e765c", "#6a5642", "#463a2e"],
    beamOak: ["#b88456", "#93633c", "#6e4628", "#482c1a"], postHewn: ["#ba9068", "#966e4a", "#715034", "#4a3422"],
    quiltRed: ["#ec8c84", "#d46a64", "#a84a4a", "#743234"], quiltGold: ["#fae09c", "#f0c878", "#c89a50", "#8e6c34"],
    quiltBlue: ["#a4bcec", "#7a9ad8", "#5470b0", "#3a4e80"], quiltGreen: ["#b0d898", "#88b870", "#5e8c4e", "#406236"],
    quiltOrange: ["#f6be86", "#e09a58", "#b0703a", "#7a4c26"], quiltPurple: ["#d0aae0", "#a87ac0", "#7e5698", "#583c6c"],
    quiltCream: ["#fff8e6", "#f2e4c4", "#d6c49e", "#a8946e"], bulkheadWood: ["#b6906c", "#94704e", "#6e5038", "#4a3626"],
    hatchStone: ["#b8b4bc", "#949098", "#706c76", "#4c4852"], darkHole: ["#5a4a50", "#3a3036", "#261e24", "#161014"],
  };
  let K = null;
  function installRamps() {
    const I = V.Interior, k = I && I.kit; if (!k || !k.MAT) return false; K = k;
    if (V.Materials && V.Materials.installRamps) V.Materials.installRamps();
    for (const [key, r] of Object.entries(RAMPS)) if (!(key in k.MAT)) k.MAT[key] = r;
    if (k.LOOK2 && k.LOOK2.pal) for (const [key, r] of Object.entries(RAMPS)) if (!(key in k.LOOK2.pal)) k.LOOK2.pal[key] = r;
    return true;
  }
  SL.RAMPS = RAMPS; SL._installRamps = installRamps;

  // ---------------------------------------------------------------------------------------------- pieces
  const PIECES = SL.PIECES = SL.PIECES || {};
  // piece(name, { label, cat, group, mount, rots, states, regions: { region: rampKey }, palettes, params: { k: { def, min,
  //   max, step } | { def, of: [...] } }, z, foot(P) → { w, d }, symmetry, interact, against, paint(ctx) → sprite })
  function piece(name, d) { PIECES[name] = Object.assign({ name, rots: ["S"], states: ["default"], params: {}, palettes: {}, mount: "floor", era: "1890s" }, d); }
  function paramsOf(pc, p) {
    const out = {};
    for (const [k, r] of Object.entries(pc.params)) {
      let v = p && p[k] != null ? p[k] : r.def;
      if (r.of) v = r.of.includes(v) ? v : r.of.includes(+v) ? +v : r.def;
      else if (typeof r.def === "number") v = clamp(+v || r.def, r.min ?? -1e9, r.max ?? 1e9);
      out[k] = v;
    }
    return out;
  }
  // a look at a scale with some ramps swapped (paint time: outlines, dither and grain stay)
  function lookWith(look, po) {
    const sc = (po && po.scale) || 1, rr = po && po.ramps && Object.keys(po.ramps).length ? po.ramps : null;
    if (sc === 1 && !rr) return look;
    return Object.assign({}, look, { k: look.k * sc, pal: rr ? Object.assign({}, look.pal, rr) : look.pal });
  }
  function paint(name, state, rot, look, po) {
    const pc = PIECES[name]; if (!pc) return null;
    if (!K && !installRamps()) return null;
    const L = lookWith(look, po), M = L.pal, R = {};
    for (const [reg, key] of Object.entries(pc.regions || {})) R[reg] = M[key] || K.MAT[key] || RAMPS[key];
    const st = pc.states.includes(state) ? state : pc.states[0], rt = pc.rots.includes(rot) ? rot : (V.Interior && V.Interior.nearestRot ? V.Interior.nearestRot(rot, pc.rots) : pc.rots[0]);
    const P = paramsOf(pc, po && po.params);
    const out = pc.paint({ look: L, M, R, st, rot: rt, P, pc, sc: (po && po.scale) || 1 });
    if (out && out.c && out.anchor == null) out.anchor = { x: out.ax, y: out.ay };
    return out;
  }
  SL.paint = paint; SL.names = () => Object.keys(PIECES); SL.piece = piece; SL.paramsOf = paramsOf;
  const ink = (look) => look.OUT;

  // ---------------------------------------------------------------------------------------------- flat things at any yaw
  // a footprint w × d (model: x −w/2…w/2, y −d…0 with its front edge at y = 0) turned to rot, painted pixel by pixel:
  // tex(u, v, X, Y, q) → a colour | null (u across, v from −d at the back to 0 at the front; q = one canvas px in world px).
  // Anchor: the middle of the turned footprint's front edge (as the furniture library's), the outline in `out`.
  function flat(look, w, d, rot, tex, o) {
    o = o || {};
    const t = turn(rot), FW = abs(w * t.c) + abs(d * t.s), FD = abs(w * t.s) + abs(d * t.c), up = o.up || 0;
    const B = K.buf(look, FW, FD + up), q = 1 / B.k;
    B.mark();
    B.rect(0, up, FW, FD + up, (x, y, X, Y) => { const m = t.i(x - FW / 2, y - up - FD / 2); return tex(m[0], m[1] - d / 2, X, Y, q, B); });
    if (o.extra) o.extra(B, t, FW, FD, up);
    if (o.out !== false) B.out(o.out);
    return { c: B.canvas(), ax: B.P(FW / 2), ay: B.P(FD + up), foot: { w: FW, d: FD }, solid: null, B };
  }
  SL.flat = flat;

  // ---------------------------------------------------------------------------------------------- solids: boxes and lathes
  // the camera (house-interior.md): x across, floor depth straight up the screen 1:1, heights up the screen (sy = y − z), so
  // only tops and south-facing sides show. A box at any yaw: its visible sides (normal toward the camera) then its top,
  // shaded from the normal (the light upper left, a little toward us), grain along its length.
  // box(B, sx0, sy0, t, [x0, x1, y0, y1, z0, z1] (model, footprint centre 0,0), R, o) — (sx0, sy0): the canvas world point
  // of the model's (0, 0, 0)
  // (a flat face's light kept off the tone thresholds, so it doesn't turn to a checker all over)
  const safe = (a) => (abs(a - 0.4) < 0.05 ? (a < 0.4 ? 0.34 : 0.46) : abs(a - 0.72) < 0.05 ? (a < 0.72 ? 0.66 : 0.78) : abs(a - 0.13) < 0.04 ? (a < 0.13 ? 0.08 : 0.19) : a);
  function box(B, ox, oy, t, bx, R, o) {
    o = o || {};
    const [x0, x1, y0, y1, z0, z1] = bx, cs = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => t.f(x, y));
    const S = (p, z) => [ox + p[0], oy + p[1] - z];
    const along = abs(x1 - x0) >= abs(y1 - y0) ? [t.c, -t.s] : [t.s, t.c];
    const grain = (x, y, X, Y, a, sd) => { if (!B.three || o.grain === false) return a; const s = x * along[0] + y * along[1], w = -x * along[1] + y * along[0], wave = sin(s * 0.23 + w * 1.9 + sd) + sin(s * 0.07 + sd * 2); return abs(wave) < 0.16 ? a - 0.26 : wave > 1.5 ? a + 0.22 : a; };
    for (let i = 0; i < 4; i++) {
      const a = cs[i], b = cs[(i + 1) % 4], nx = b[1] - a[1], ny = -(b[0] - a[0]), nl = hypot(nx, ny) || 1, n = [nx / nl, ny / nl];
      // the outward normal of this side (corners go round clockwise in model space → check against the centre)
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, cx = (cs[0][0] + cs[2][0]) / 2, cy = (cs[0][1] + cs[2][1]) / 2, sg = (mx - cx) * n[0] + (my - cy) * n[1] < 0 ? -1 : 1, N = [n[0] * sg, n[1] * sg];
      if (N[1] <= 0.02) continue;
      const base = safe((o.side ?? 0.54) + (-N[0]) * 0.2 + (N[1] - 0.7) * 0.05);
      B.poly([S(a, z1), S(b, z1), S(b, z0), S(a, z0)], (x, y, X, Y) => { let aa = grain(x, y, X, Y, base, i * 3 + (o.seed || 0)); if (o.lines && md(floor((y - (oy - z1)) * 1), o.lines) === 0) aa -= 0.3; return B.tone(R, aa, X, Y); });
      // the lit lip where the top meets the side
      if (o.lip !== false) B.line(S(a, z1)[0], S(a, z1)[1], S(b, z1)[0], S(b, z1)[1], B.tone(R, 0.86, 0, 0));
    }
    if (o.top !== false) B.poly(cs.map((p) => S(p, z1)), (x, y, X, Y) => B.tone(R, grain(x, y, X, Y, safe(o.topA ?? 0.8), 7 + (o.seed || 0)), X, Y));
  }
  // a turned shape (lathe): r(z) for z in [z0, z1], centred at (cx, cy) on the canvas (world px, at floor level); discs
  // from the bottom up, each lit from the upper left; the ledges where it narrows show as lit tops
  function lathe(B, cx, cy, z0, z1, rf, R, o) {
    o = o || {};
    const q = 1 / B.k;
    for (let z = z0; z <= z1 + 1e-6; z += q * 0.5) {
      const r = max(o.min ?? 0.5, rf(z)); if (r <= 0) continue;
      B.ell(cx, cy - z, r, r * (o.flat ?? 1), (x, y, X, Y, u, v) => B.tone(R, (o.a ?? 0.54) - u * 0.3 + (v < -0.3 ? 0.24 : v > 0.55 ? -0.08 : 0) + (o.tex ? o.tex(z, u, v) : 0), X, Y));
    }
  }
  SL.box = box; SL.lathe = lathe;

  // ================================================================================================ RUGS (a parametric family)
  // CATALOGUE B.0: shape, size (any w × d), type, border (0 none, 1 band, 2 double band), fringe (0 none, 1 short, 2 long),
  // regions field / border / pattern / pattern2 / fringe, states new / worn (faded centre, frayed edges), floor decals at any
  // of the 8 yaws (flat: the footprint turned), any scale.
  const RUG_REG = { field: "rugRust", border: "rugIndigo", pattern: "rugMustard", pattern2: "rugCream", fringe: "fringeWool" };
  const RUG_PAL = {
    harvest: { field: "#c8644a", border: "#906848", pattern: "#dcaa50", pattern2: "#eedcb6" }, indigo: { field: "#687eac", border: "#384262", pattern: "#eedcb6", pattern2: "#b05448" },
    meadow: { field: "#86a066", border: "#64804c", pattern: "#dc8e94", pattern2: "#eedcb6" }, plum: { field: "#8a5a7e", border: "#5c3a54", pattern: "#dc8e94", pattern2: "#dcaa50" },
    oatmeal: { field: "#eedcb6", border: "#906848", pattern: "#b05448", pattern2: "#687eac" },
  };
  const wov = (B, X, Y) => (B.three ? ((X + Y) & 1 ? 0.04 : -0.03) : 0);
  // the shape test: is (u, v) inside, and how far from the edge (world px)
  function rugShape(shape, u, v, w, d) {
    const cu = u, cv = v + d / 2;
    if (shape === "oval" || shape === "round") { const rx = w / 2, ry = d / 2, r = hypot(cu / rx, cv / ry); return { in: r <= 1, e: (1 - r) * min(rx, ry), r, ang: atan2(cv / ry, cu / rx) }; }
    if (shape === "half") { const rx = w / 2, ry = d, r = hypot(cu / rx, (v + d) / ry); return { in: r <= 1 && v <= 0 && v >= -d, e: min((1 - r) * min(rx, ry), -v), r, ang: atan2(v + d, cu) }; }
    if (shape === "skin") { const ang = atan2(cv, cu), rr = 1 + sin(ang * 5) * 0.08 + sin(ang * 3 + 1) * 0.06, rx = w / 2, ry = d / 2, r = hypot(cu / rx, cv / ry) / rr; return { in: r <= 1, e: (1 - r) * min(rx, ry), r, ang }; }
    const e = min(w / 2 - abs(cu), d / 2 - abs(cv)), corner = o_round(shape) ? 2.5 : 0;
    if (corner && w / 2 - abs(cu) < corner && d / 2 - abs(cv) < corner) { const dd = hypot(corner - (w / 2 - abs(cu)), corner - (d / 2 - abs(cv))); return { in: dd <= corner, e: corner - dd, r: 0, ang: 0 }; }
    return { in: e >= 0, e, r: max(abs(cu) / (w / 2), abs(cv) / (d / 2)), ang: atan2(cv, cu) };
  }
  const o_round = (shape) => shape === "rounded";
  // each type: tex(u, v, s (shape info), P, R, B, X, Y, q) → { R, a } | colour
  const RUG_TYPES = {
    braided: (u, v, s, P, R, B, X, Y) => {   // concentric braids: each ring a row of slanted stitches
      const rings = max(5, round(min(P.w, P.d) / 3.4)), qq = (1 - s.r) * rings, ring = clamp(floor(qq), 0, rings - 1), fr = qq - ring;
      const order = [R.border, R.field, R.pattern, R.field, R.pattern2, R.border, R.pattern, R.field];
      const Rr = ring === 0 ? R.border : order[ring % order.length], st = (floor(s.ang * (4 + ring * 2.2) / PI + fr * 2) % 2 + 2) % 2;
      return { R: Rr, a: fr < 0.18 ? 0.24 : st ? 0.66 : 0.56 };
    },
    rag: (u, v, s, P, R, B, X, Y) => {   // hit-and-miss stripes of torn rags across the length, end bands
      const L = P.d, y = -v, row = floor(y / 2.2), end = y < 5 || y > L - 5;
      if (end) return { R: md(floor(y), 3) === 0 ? R.pattern2 : R.border, a: 0.56 };
      const pk = hash(row, 3), Rr = pk < 0.3 ? R.field : pk < 0.55 ? R.pattern : pk < 0.78 ? R.pattern2 : R.border;
      const sp = hash(floor(u / 3) + row * 5, row) > 0.88 ? R.pattern2 : Rr;
      return { R: sp, a: (floor(u) + row) % 2 ? 0.62 : 0.54 };
    },
    hooked: (u, v, s, P, R, B, X, Y) => {   // a dark wool ground, a rose and leaves in the middle, a scalloped border, corner blooms
      const hw = P.w / 2, hd = P.d / 2, cv = v + hd, e = s.e;
      if (e < 2.4) return { R: R.border, a: e < 1 ? 0.3 : 0.56 };
      if (e < 3.6 + (sin((abs(u) > abs(cv) ? cv : u) * 1.3) > 0 ? 0.8 : 0)) return { R: R.pattern2, a: 0.56 };
      const ang = atan2(cv, u * hd / hw), r = hypot(u / (hw * 0.42), cv / (hd * 0.5));
      if (P.design === "cat") { const c1 = hypot(u / (hw * 0.32), (cv + hd * 0.05) / (hd * 0.4)), hd1 = hypot(u / (hw * 0.18), (cv + hd * 0.42) / (hd * 0.22)); const ear = abs(abs(u) - hw * 0.1) < hw * 0.06 && cv < -hd * 0.5 && cv > -hd * 0.72; if (c1 < 1 || hd1 < 1 || ear) return { R: R.pattern, a: c1 < 0.6 ? 0.6 : 0.52 }; if (abs(cv - hd * 0.32) < 0.7 && u > 0 && u < hw * 0.5) return { R: R.pattern, a: 0.5 }; }
      else if (P.design === "house") { const inH = abs(u) < hw * 0.32 && cv > -hd * 0.1 && cv < hd * 0.45, roof = cv <= -hd * 0.1 && cv > -hd * 0.5 && abs(u) < hw * 0.4 * ((cv + hd * 0.5) / (hd * 0.4)); if (roof) return { R: R.pattern, a: 0.58 }; if (inH) return abs(u) < hw * 0.07 && cv > hd * 0.15 ? { R: R.border, a: 0.4 } : { R: R.pattern2, a: 0.62 }; if (cv > hd * 0.45 && cv < hd * 0.6) return { R: R.field === R.pattern ? R.border : R.pattern, a: 0.4 }; }
      else if (P.design === "geometric") { const dd = abs(u / hw) + abs(cv / hd); if (dd < 0.6 && md(floor(dd * 10), 3) !== 2) return { R: md(floor(dd * 10), 2) ? R.pattern : R.pattern2, a: 0.58 }; }
      else {
        if (r < 0.32) return { R: R.pattern, a: sin(ang * 5 + r * 9) > 0 ? 0.66 : 0.52 };
        if (r < 0.6) return { R: R.pattern2 === R.field ? R.pattern : R.pattern2, a: sin(ang * 5) > 0.3 ? 0.64 : 0.54 };
        if (r < 1 && abs(sin(ang * 2)) > 0.75) return { R: R.border, a: r < 0.8 ? 0.62 : 0.5 };
      }
      for (const [cx, cy] of [[-hw + 7, -hd + 7], [hw - 7, -hd + 7], [-hw + 7, hd - 7], [hw - 7, hd - 7]]) { const rr = hypot(u - cx, cv - cy); if (rr < 1.5) return { R: R.pattern2, a: 0.66 }; if (rr < 3) return { R: R.pattern, a: 0.56 }; }
      return { R: R.field, a: (floor(u) + floor(cv)) % 3 === 0 ? 0.52 : 0.58 };
    },
    woven: (u, v, s, P, R, B, X, Y) => {   // coverlet-weave check, border bands
      const e = s.e;
      if (e < 1.6) return { R: R.border, a: 0.5 };
      if (e < 3) return { R: R.pattern2, a: 0.58 };
      const cu = floor((u + 999) / 3), cv = floor((v + 999) / 3), mid = (cu + cv) % 2 === 0;
      return mid ? { R: R.pattern, a: (floor(u) + floor(v)) % 2 ? 0.62 : 0.54 } : { R: R.field, a: (floor(u) + floor(v)) % 2 ? 0.62 : 0.54 };
    },
    turkey: (u, v, s, P, R, B, X, Y) => {   // the period carpet (a Turkey / Oriental rug): field, a medallion, a guard border with a running motif
      const hw = P.w / 2, hd = P.d / 2, cv = v + hd, e = s.e, bw = min(7, min(hw, hd) * 0.28);
      if (e < 1.2) return { R: R.border, a: 0.4 };
      if (e < bw) { const along = abs(cv) > hd - bw - 0.01 && abs(u) < hw - bw ? u : cv, m = md(along, 6) - 3, mid = (e - 1.2) / (bw - 1.2) - 0.5; if (abs(m) + abs(mid * 6) < 2.4) return { R: R.pattern, a: 0.6 }; if (abs(mid) > 0.42) return { R: R.pattern2, a: 0.56 }; return { R: R.border, a: 0.56 }; }
      if (e < bw + 1) return { R: R.pattern2, a: 0.6 };
      const mu = u / (hw - bw), mv = cv / (hd - bw), dm = abs(mu) * 1.1 + abs(mv);
      if (dm < 0.55) { if (dm < 0.15) return { R: R.pattern2, a: 0.64 }; return { R: md(floor(dm * 14), 2) ? R.pattern : R.border, a: 0.56 }; }
      if (abs(dm - 0.62) < 0.05) return { R: R.pattern2, a: 0.6 };
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const dc = abs(mu - sx) + abs(mv - sy); if (dc < 0.45) return { R: R.border, a: dc < 0.25 ? 0.5 : 0.58 }; }
      if (B.three && md(floor(u) * 3 + floor(cv) * 5, 13) === 0) return { R: R.pattern, a: 0.5 };
      return { R: R.field, a: 0.56 };
    },
    doormat: (u, v, s, P, R, B, X, Y) => {   // coir: bristly herringbone rows, a dark band round it
      const e = s.e;
      if (e < 2) return { R: R.border, a: e < 0.8 ? 0.3 : 0.52 };
      const row = floor((v + 999) / 2), sl = md(floor(u + (row % 2 ? v : -v)), 3);
      return { R: R.field, a: sl === 0 ? 0.32 : hash(floor(u), floor(v * 2)) > 0.85 ? 0.78 : 0.56 };
    },
    sheepskin: (u, v, s, P, R, B, X, Y) => {   // fleece: curly locks
      const c = sin(u * 1.3 + sin(v * 0.9) * 2) + sin(v * 1.1 + sin(u * 0.8) * 2);
      return { R: R.field, a: s.e < 1.2 ? 0.34 : c > 1.1 ? 0.8 : c < -1.2 ? 0.32 : 0.58 };
    },
  };
  const RUGS = [
    // name, label, type, shape, w, d, palette, extra params
    ["rug_braid_oval", "Braided rug, oval", "braided", "oval", 46, 28, "harvest", {}],
    ["rug_braid_round", "Braided rug, round", "braided", "round", 32, 32, "indigo", {}],
    ["rug_rag_runner", "Rag runner", "rag", "rect", 20, 64, "harvest", { fringe: 1 }],
    ["rug_hooked", "Hooked rug (floral, cat, house, geometric)", "hooked", "rounded", 42, 28, "plum", { design: "floral" }],
    ["rug_woven_square", "Woven rug, square", "woven", "rect", 36, 36, "indigo", { fringe: 1 }],
    ["rug_turkey", "Turkey carpet (the period carpet)", "turkey", "rect", 64, 44, "harvest", { fringe: 2 }],
    ["rug_doormat", "Doormat (coir)", "doormat", "rect", 22, 12, "harvest", {}],
    ["rug_hearth_half", "Hearth rug, half-round", "braided", "half", 44, 20, "meadow", {}],
    ["rug_sheepskin", "Sheepskin", "sheepskin", "skin", 22, 30, "oatmeal", {}],
  ];
  for (const [name, label, type, shape, w0, d0, palName, extra] of RUGS) {
    const pal0 = Object.assign({}, RUG_PAL[palName]);
    const regions = type === "doormat" ? { field: "coir", border: "rugBrown" } : type === "sheepskin" ? { field: "fleece" } : Object.assign({}, RUG_REG);
    const params = { w: { def: w0, min: 6, max: 240, step: 1 }, d: { def: d0, min: 6, max: 240, step: 1 }, fringe: { def: extra.fringe ?? 0, of: [0, 1, 2] } };
    if (type === "hooked") params.design = { def: extra.design, of: ["floral", "cat", "house", "geometric"] };
    if (shape === "round") delete params.d;
    const palettes = type === "doormat" ? { coir: { field: "#c49c60", border: "#6c4a32" }, "red band": { field: "#c49c60", border: "#a24e40" } } : type === "sheepskin" ? { white: { field: "#f2e8d4" }, brown: { field: "#8a6a4e" }, grey: { field: "#a8a4a0" } } : RUG_PAL;
    // the default colours for this rug's own preset, as region ramps by key (default ramps come from palName)
    piece(name, { label, cat: "Rugs", group: "Rugs", mount: "flat", rots: ROTS8.slice(), states: ["new", "worn"], regions, palettes, params, against: "free", solid: false, layer: "floor-decal", rugType: type, shape, defaultPal: type === "doormat" || type === "sheepskin" ? null : pal0,
      paint(ctx) {
        const { look, R, st, rot, P } = ctx, w = P.w, d = shape === "round" ? P.w : P.d, worn = st === "worn", fr = P.fringe, fl = fr === 2 ? 3 : fr ? 1.8 : 0;
        const TY = RUG_TYPES[type];
        const Rx = Object.assign({}, R); for (const k of ["border", "pattern", "pattern2", "fringe"]) if (!Rx[k]) Rx[k] = R.field;
        const ends = type === "rag" || type === "woven" || type === "turkey" || shape === "rect";
        const W = w, D = d + (fl && ends ? fl * 2 : 0);
        const out = flat(look, W, D, rot, (u, v, X, Y, q, B) => {
          let vv = v + (fl && ends ? fl : 0);
          if (fl && ends && (vv > 0 || vv < -d)) { if (abs(u) > w / 2 - 1) return null; const fy = vv > 0 ? vv : -d - vv; const stx = md(floor(u * 2 * B.k / max(1, B.k)), 2) === 0; return stx && fy <= fl ? B.tone(Rx.fringe, fy > fl - q ? 0.32 : 0.62, X, Y) : null; }
          const s = rugShape(shape, u, vv, w, d); if (!s.in) return null;
          if (worn && s.e < 1.4 && hash(floor(u * 1.7), floor(vv * 1.7)) > 0.72) return null;   // frayed edges
          const r = TY(u, vv, s, { w, d, design: P.design }, Rx, B, X, Y, q); if (!r) return null;
          let a = r.a + wov(B, X, Y);
          if (worn) a += max(0, 0.6 - s.r) * 0.35 - (B.three && hash(floor(u / 2), floor(vv / 2)) > 0.9 ? 0.2 : 0);
          return B.tone(r.R, a, X, Y);
        }, { out: (Rx.border || R.field)[3] });
        return Object.assign(out, { solid: null });
      } });
  }

  // ================================================================================================ QUILTS (B.5 pattern library)
  // Each pattern: at(u, v) → { i (colour index: 0 = the ground / linen, 1…6 = quilt, quilt2 … quilt6), a (light offset) }, in
  // the quilt's own world px (6–12 px blocks, as the beds' quilts). Beds use them through the `quilt` region (FurnBig's quilt
  // choice can call Village.StructLib.Quilts.at); here each is also a flat quilt spread (on a floor, a lawn, a quilt rack).
  const Q = {
    patchwork: { label: "Patchwork squares (Pip's)", n: 6, at: (u, v) => { const i = floor(u / 6), j = floor(v / 6); if (md(u, 6) >= 5 || md(v, 6) >= 5) return { i: 1 + md(i + j * 2, 6), a: -0.3 }; return { i: 1 + md(i + j * 2, 6), a: md(floor(v), 6) === 0 && md(floor(u), 2) === 0 ? 0.35 : 0 }; } },
    logcabin: { label: "Log cabin", n: 4, at: (u, v) => { const s = 8, gx = md(u, s), gy = md(v, s), ring = floor(max(abs(gx - 3.5), abs(gy - 3.5))); if (ring === 0) return { i: 1, a: 0.05 }; const light = gx + gy < 7.5, bi = floor(u / s) + floor(v / s) * 3; return { i: light ? 2 + md(ring + bi, 2) : 4, a: gx < 1 || gy < 1 ? -0.25 : 0 }; } },
    ninepatch: { label: "Nine-patch", n: 2, at: (u, v) => { const s = 3, i = floor(u / s), j = floor(v / s), blk = (floor(i / 3) + floor(j / 3)) % 2; return { i: blk && (i + j) % 2 ? 1 : blk ? 0 : md(i + j, 2) && (md(i, 3) === 1 && md(j, 3) === 1) ? 2 : 0, a: 0 }; } },
    wedding: { label: "Double wedding ring (Mom's)", n: 5, at: (u, v) => { const c = 9, gx = md(u, c) - c / 2, gy = md(v, c) - c / 2, dd = hypot(gx, gy), n = floor(u / c) + floor(v / c); if (abs(dd - 3.6) < 1) return { i: 1 + md(n + floor(atan2(gy, gx) * 2 / PI + 4), 5), a: 0 }; return { i: 0, a: (floor(u) + floor(v)) % 4 === 0 ? -0.08 : 0 }; } },
    star: { label: "Ohio star", n: 3, at: (u, v) => { const s = 12, gx = md(u, s) - 6, gy = md(v, s) - 6, ax = abs(gx), ay = abs(gy); if (ax < 2 && ay < 2) return { i: 3, a: 0 }; if ((ax < 2 && ay < 6 && ay - 2 < 4 - ax) || (ay < 2 && ax < 6 && ax - 2 < 4 - ay)) return { i: 1, a: 0 }; if (ax > 5.4 || ay > 5.4) return { i: 2, a: -0.1 }; return { i: 0, a: 0 }; } },
    crazy: { label: "Crazy quilt", n: 6, at: (u, v) => { const g = 7, cx = floor(u / g), cy = floor(v / g); let d1 = 1e9, d2 = 1e9, id = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const qx = (cx + i + 0.5 + (hash(cx + i, cy + j) - 0.5) * 0.9) * g, qy = (cy + j + 0.5 + (hash(cy + j + 7, cx + i) - 0.5) * 0.9) * g, dd = hypot(u - qx, v - qy); if (dd < d1) { d2 = d1; d1 = dd; id = (cx + i) * 13 + (cy + j) * 7; } else if (dd < d2) d2 = dd; } if ((d2 - d1) / 2 < 0.55) return { i: 0, a: md(floor(u + v), 2) ? 0.3 : -0.1 }; return { i: 1 + md(floor(hash(id, 3) * 60), 6), a: hash(id, 5) > 0.7 ? 0.1 : 0 }; } },
    sunbonnet: { label: "Sunbonnet Sue", n: 3, at: (u, v) => { const s = 12, x = md(u, s), y = md(v, s); if (x < 1 || y < 1) return { i: 3, a: -0.1 }; const bonnet = hypot(x - 5, y - 4) < 2.6 && x < 7, dress = y > 5 && y < 10.5 && abs(x - 5.5) < (y - 5) * 0.45 + 1.2, arm = y > 6 && y < 7.2 && x > 6 && x < 8.5; if (bonnet) return { i: 2, a: 0.05 }; if (dress || arm) return { i: 1, a: 0 }; return { i: 0, a: 0 }; } },
    geese: { label: "Flying geese", n: 4, at: (u, v) => { const cw = 10, col = floor(u / cw), x = md(u, cw), y = md(v, 5); if (x < 1) return { i: 4, a: -0.05 }; const gx = abs(x - 5.5) / 4.5, inG = y > gx * 4.6; return inG ? { i: 1 + md(floor(v / 5) + col, 3), a: 0 } : { i: 0, a: 0 }; } },
    wholecloth: { label: "Whole-cloth (quilted)", n: 1, at: (u, v) => { const d1 = md(u + v, 6), d2 = md(u - v, 6), fe = hypot(md(u, 24) - 12, md(v, 24) - 12); if (d1 < 0.6 || d2 < 0.6 || abs(fe - 8) < 0.5) return { i: 1, a: -0.18 }; return { i: 1, a: 0.06 }; } },
  };
  const QUILT_REG = { linen: "quiltCream", quilt: "quiltRed", quilt2: "quiltGold", quilt3: "quiltBlue", quilt4: "quiltGreen", quilt5: "quiltOrange", quilt6: "quiltPurple" };
  const QREG_ORDER = ["linen", "quilt", "quilt2", "quilt3", "quilt4", "quilt5", "quilt6"];
  const QPAL = {
    patchwork: { calico: {}, faded: { quilt: "#d8a098", quilt2: "#f0dcae", quilt3: "#aab8d4", quilt4: "#b8cca4", quilt5: "#e8bc9a", quilt6: "#c8b0d4" } },
    logcabin: { "GrandPip's": { quilt: "#c04a3e", quilt2: "#c8784e", quilt3: "#d8b468", quilt4: "#6a422a" }, blue: { quilt: "#b05448", quilt2: "#7a9ad8", quilt3: "#eedcb6", quilt4: "#384262" } },
    ninepatch: { blue: { quilt: "#7a9ad8", quilt2: "#d46a64" }, red: { quilt: "#d46a64", quilt2: "#7a9ad8" } },
    wedding: { pastel: { quilt: "#f4a4b4", quilt2: "#9cc0ec", quilt3: "#f6dc80", quilt4: "#a8d898", quilt5: "#c8a8e8" } },
    star: { "red and blue": { quilt: "#d46a64", quilt2: "#7a9ad8", quilt3: "#f0c878" }, green: { quilt: "#88b870", quilt2: "#a84a4a", quilt3: "#f0c878" } },
    crazy: { velvet: { linen: "#f0c878", quilt: "#a84a4a", quilt2: "#5470b0", quilt3: "#5e8c4e", quilt4: "#7e5698", quilt5: "#b0703a", quilt6: "#c8a8e8" } },
    sunbonnet: { pink: { quilt: "#eeaabc", quilt2: "#7a9ad8", quilt3: "#88b870" } },
    geese: { scrappy: { quilt: "#d46a64", quilt2: "#5470b0", quilt3: "#b0703a", quilt4: "#6a4a32" } },
    wholecloth: { white: { quilt: "#f2e4c4" }, indigo: { quilt: "#4c5e86" }, turkey: { quilt: "#b05448" } },
  };
  SL.Quilts = {
    LIST: Q, REGIONS: QREG_ORDER,
    at: (id, u, v) => (Q[id] || Q.patchwork).at(u, v),
    // a quilt pixel: the pattern's colour index → its region ramp (R: { linen, quilt, quilt2, … }), lit by a
    colour(id, u, v, R, a, B, X, Y) { const r = (Q[id] || Q.patchwork).at(u, v), Rr = R[QREG_ORDER[clamp(r.i, 0, 6)]] || R.quilt || R.linen; return B.tone(Rr, a + r.a, X, Y); },
  };
  for (const [id, qd] of Object.entries(Q)) {
    const regions = { linen: QUILT_REG.linen }; for (let i = 1; i <= qd.n; i++) regions[QREG_ORDER[i]] = QUILT_REG[QREG_ORDER[i]];
    if (id === "logcabin") Object.assign(regions, { quilt: "quiltRed", quilt2: "quiltOrange", quilt3: "quiltGold", quilt4: "rugBrown" });
    piece("quilt_" + id, { label: "Quilt: " + qd.label, cat: "Soft goods/Quilts", group: "Quilts", mount: "flat", rots: ROTS8.slice(), states: ["spread", "folded"], regions, palettes: QPAL[id] || {}, quiltPattern: id,
      params: { w: { def: 30, min: 8, max: 120, step: 1 }, d: { def: 40, min: 8, max: 120, step: 1 } }, against: "free", solid: false, layer: "floor-decal",
      paint(ctx) {
        const { look, R, st, rot, P } = ctx, folded = st === "folded", w = folded ? P.w : P.w, d = folded ? max(8, round(P.d / 4)) : P.d;
        return flat(look, w, d, rot, (u, v, X, Y, q, B) => {
          const uu = u + w / 2, vv = v + d, e = min(uu, w - uu, vv, -v);
          if (e < 0) return null;
          if (e < 1.2) return B.tone(R.quilt || R.linen, e < 0.6 ? 0.36 : 0.58, X, Y);                         // the binding
          if (folded) { const layer = floor(vv / (d / 4)); if (md(vv, d / 4) < q) return B.tone(R.linen, 0.3, X, Y); return SL.Quilts.colour(id, uu, vv + layer * 9, R, 0.56 - layer * 0.04, B, X, Y); }
          return SL.Quilts.colour(id, uu, vv, R, 0.56 + (B.three && (floor(uu) + floor(vv)) % 7 === 0 ? -0.06 : 0), B, X, Y);
        }, { out: (R.quilt || R.linen)[3], up: folded ? 3 : 0, extra: folded ? (B, t, FW, FD, up) => { /* the folded stack's thickness: its front edge */ B.rect(0, FD, FW, FD + up, (x, y, X, Y) => (B.get(X, Y - round(up * B.k)) ? B.tone(R.quilt || R.linen, 0.3 + md(floor((y - FD) * 2), 2) * 0.3, X, Y) : null)); } : null });
      } });
  }

  // ================================================================================================ WINDOWS (B.0, B.3)
  // A window in a back wall, seen from the room: the casing (trim), the sash frame and muntins (wood / paint), the outside
  // through the glass (day / night / rain, as the kit's windows: the house painter cuts the glass by day-vs-night and paints
  // the live view there, shared/village-house-draw.js drawWindow, so every sprite returns `glass`), the stool (sill: an
  // attach line for small objects). States: day, night, rain, open (sash raised / casement out / hopper in). Anchor: the
  // middle of the stool's bottom edge; meta.z = the stool's height above the floor. `fit` (world px) is the box a curtain
  // fits (any curtain on any window: SL.fitCurtain).
  function view(B, M, s, x, y, u, v, X, Y, ground, seed) {
    const sky = (M.sky && M.sky[s]) || (M.sky && M.sky.day) || ["#e8f8ff", "#b8e2f8", "#8cc4e8", "#6aa4d4"], hedge = (M.hedge && M.hedge[s]) || (M.hedge && M.hedge.day) || ["#9ad06a", "#6aa84a", "#4c8a3c", "#356a34"];
    const hz = ground ? 0.34 + 0.06 * sin(x * 0.9 + seed) : 0.66 + 0.05 * sin(x * 0.5 + seed) + 0.03 * sin(x * 1.3);
    let c;
    if (v > hz + (ground ? 0 : 0.12)) c = B.tone(hedge, s === "night" ? 0.3 : (ground ? 0.62 + (abs(sin(x * 1.7 + y)) > 0.8 ? 0.2 : 0) : 0.78 - (v - hz) * 0.4) + (B.three && hash(floor(x / 2), floor(y)) > 0.82 ? 0.15 : 0), X, Y);
    else if (v > hz) c = B.tone(hedge, s === "night" ? 0.1 : 0.34 + (B.three && hash(floor(x), floor(y)) > 0.7 ? 0.2 : 0), X, Y);
    else {
      c = B.tone(sky, 0.95 - v * 0.55, X, Y);
      if (s === "day") { const cl = hypot((u - 0.3) * 2.4, (v - 0.25) * 4.5), cl2 = hypot((u - 0.78) * 3, (v - 0.4) * 6); if (cl < 0.5 || cl2 < 0.45) c = cl < 0.32 || cl2 < 0.3 ? "#ffffff" : sky[0]; }
      if (s === "night" && hash(floor(x), floor(y)) > 0.965) c = hash(x, 3) > 0.5 ? "#fff6d0" : "#ffffff";
      if (s === "rain" && (floor(x * 2 + y) % 7 === 0) && hash(floor(x), floor(y / 3)) > 0.5) c = sky[0];
    }
    return c;
  }
  // the glass: the view, a sheen in daylight, drops in the rain
  function glass(B, M, s, gx, gy, gw, gh, o) {
    o = o || {};
    B.rect(gx, gy, gx + gw, gy + gh, (x, y, X, Y, u, v) => {
      if (o.clip && !o.clip(x, y, u, v)) return null;
      let c = view(B, M, s, x, y, o.vu ? o.vu(u) : u, o.vv ? o.vv(v) : v, X, Y, o.ground, o.seed || 0);
      const bare = o.bare && o.bare(x, y, u, v);
      if (!bare && s !== "night" && abs((u - v * 0.7) - 0.28) < 0.04) c = s === "rain" ? M.sky.rain[0] : "#ffffff";
      if (!bare && s === "rain" && hash(floor(x / 2) + 9, floor(y / 3)) > 0.93) c = floor(y) % 3 === 0 ? "#ffffff" : M.sky.rain[2];
      return c;
    });
  }
  // a rail / stile of the frame (lit on its top and left)
  const rail = (B, R, x0, y0, x1, y1, a) => B.rect(x0, y0, x1, y1, (x, y, X, Y, u, v) => B.tone(R, (x1 - x0 > y1 - y0 ? (v < 0.35 ? 0.82 : v > 0.7 ? 0.3 : a ?? 0.56) : (u < 0.35 ? 0.8 : u > 0.7 ? 0.3 : a ?? 0.56)), X, Y));
  // muntins: cols × rows panes inside (x0, y0, w, h)
  function muntins(B, R, x0, y0, w, h, cols, rows) {
    for (let i = 1; i < cols; i++) { const x = x0 + (w * i) / cols; B.rect(x - 0.5, y0, x + 0.5, y0 + h, (xx, y, X, Y) => B.tone(R, 0.62, X, Y)); }
    for (let j = 1; j < rows; j++) { const y = y0 + (h * j) / rows; B.rect(x0, y - 0.5, x0 + w, y + 0.5, (x, yy, X, Y) => B.tone(R, 0.8, X, Y)); }
  }
  // the casing round the opening (trim) and the stool under it
  function casing(B, R, W, H, cw) {
    rail(B, R.trim, 2, 0, 2 + cw, H - 3); rail(B, R.trim, W - 2 - cw, 0, W - 2, H - 3);
    B.board(1, 0, W - 1, cw, R.trim, { a: 0.58, seed: 3, knots: false }); B.rect(1, 0, W - 1, 1, B.T(R.trim, 0.86));
    B.board(0, H - 3, W, H - 2, R.trim, { a: 0.84, seed: 5, bevel: false, knots: false }); B.board(0, H - 2, W, H, R.trim, { a: 0.44, seed: 7, knots: false });
  }
  const PANES = { "1/1": [1, 1], "2/2": [2, 1], "4/4": [2, 2], "6/6": [3, 2], "9/9": [3, 3] };
  // the window's box (world px) for its params: W × H, the glass and the casing width
  function winBox(type, P) {
    if (type === "round") { const D = P.w, W = D + 12, H = D + 13; return { W, H, gx: 6, gy: 5, gw: D, gh: D, cw: 3 }; }
    const cw = 3, fw = 2, gw = P.w, gh = P.h, W = gw + 2 * (cw + fw) + 4, H = gh + 2 * (cw + fw) + 3;
    return { W, H, gx: 2 + cw + fw, gy: cw + fw, gw, gh, cw };
  }
  const WIN_REG = { wood: "sashWood", trim: "frameWhite", metal: "latchIron" };
  const WIN_PAL = { "white trim": { trim: "#ece2cc", wood: "#b4844e" }, "natural pine": { trim: "#c49058", wood: "#c49058" }, "milk blue": { trim: "#7a948e", wood: "#ece2cc" }, "barn red": { trim: "#a24e40", wood: "#ece2cc" }, "dark oak": { trim: "#6e4628", wood: "#93633c" } };
  const WINS = [
    // name, label, type, glass w, h, z, extra params
    ["win_sash", "Sash window (double-hung)", "sash", 28, 34, 16, { panes: "6/6" }],
    ["win_casement", "Casement window (4-pane)", "casement", 24, 28, 18, {}],
    ["win_small4", "Small four-pane window", "small", 16, 16, 24, {}],
    ["win_cellar", "Cellar window (hopper)", "hopper", 24, 10, 42, {}],
    ["win_attic_round", "Attic round window", "round", 16, 16, 26, {}],
  ];
  for (const [name, label, type, gw0, gh0, z0, ex] of WINS) {
    const params = { w: { def: gw0, min: 8, max: 80, step: 1 } };
    if (type !== "round") params.h = { def: gh0, min: 6, max: 80, step: 1 };
    if (type === "sash") params.panes = { def: ex.panes, of: Object.keys(PANES) };
    const states = type === "round" ? ["day", "night", "rain"] : ["day", "night", "rain", "open"];
    const b0 = winBox(type, { w: gw0, h: gh0 });
    piece(name, { label, cat: "Structure/Windows", group: "Windows", mount: "wall", kind: "window", rots: ["S"], states, regions: WIN_REG, palettes: WIN_PAL, params, z: z0, against: "wall",
      fit: { w: b0.W, h: b0.H }, attach: { sill: { z: 3, w: b0.W } }, interact: type === "round" ? null : { label: "Open the window", states: ["day", "open"] },
      paint(ctx) {
        const { look, M, R, st, P } = ctx, b = winBox(type, P), { W, H, gx, gy, gw, gh, cw } = b, s = st === "open" ? "day" : st, open = st === "open";
        const B = K.buf(look, W, H);
        B.mark();
        if (type === "round") {
          const cx = W / 2, cy = gy + gh / 2, r = gw / 2;
          B.ell(cx, cy, r + 4, r + 4, (x, y, X, Y, u, v) => B.tone(R.trim, 0.56 - u * 0.2 - v * 0.25, X, Y));
          B.ell(cx, cy, r + 1.5, r + 1.5, (x, y, X, Y, u, v) => B.tone(R.wood, 0.5 + u * 0.2 + v * 0.25, X, Y));
          glass(B, M, s, gx, gy, gw, gh, { clip: (x, y) => hypot(x - cx, y - cy) <= r - 0.2 });
          B.rect(cx - 0.5, gy, cx + 0.5, gy + gh, (x, y, X, Y) => (hypot(x - cx, y - cy) < r ? B.tone(R.wood, 0.62, X, Y) : null));
          B.rect(gx, cy - 0.5, gx + gw, cy + 0.5, (x, y, X, Y) => (hypot(x - cx, y - cy) < r ? B.tone(R.wood, 0.8, X, Y) : null));
          B.board(cx - r - 3, H - 3, cx + r + 3, H - 2, R.trim, { a: 0.84, seed: 5, bevel: false, knots: false }); B.board(cx - r - 3, H - 2, cx + r + 3, H, R.trim, { a: 0.44, seed: 7, knots: false });
          B.out();
          return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), glass: { x: B.P(gx), y: B.P(gy), w: B.P(gx + gw) - B.P(gx), h: B.P(gy + gh) - B.P(gy) }, fit: { w: W, h: H } };
        }
        casing(B, R, W, H, cw);
        B.rect(gx - 2, gy - 2, gx + gw + 2, gy + gh + 2, (x, y, X, Y, u, v) => B.tone(R.wood, u < 0.06 || v < 0.06 ? 0.8 : 0.48, X, Y));   // the frame (jambs, head)
        if (type === "sash") {
          const [cols, rows] = PANES[P.panes] || [3, 2], half = gh / 2;
          glass(B, M, s, gx, gy, gw, gh, { bare: open ? (x, y) => y > gy + half + 1 : null });
          // upper sash (behind), lower sash (in front: raised over the upper one when open)
          muntins(B, R.wood, gx, gy, gw, half, cols, rows);
          const ly = open ? gy + 2 : gy + half;
          if (!open) muntins(B, R.wood, gx, gy + half, gw, half, cols, rows);
          else { muntins(B, R.wood, gx, ly, gw, half - 1, cols, rows); rail(B, R.wood, gx - 1, ly + half - 2, gx + gw + 1, ly + half); B.rect(gx, ly + half, gx + gw, ly + half + 1, B.T(R.wood, 0.2)); }
          rail(B, R.wood, gx - 1, gy + half - 1, gx + gw + 1, gy + half + 1);                              // the meeting rail
          B.rect(gx + gw / 2 - 1.5, gy + half - 2, gx + gw / 2 + 1.5, gy + half - 1, B.T(R.metal, 0.6));     // the sash lock
          if (!open) rail(B, R.wood, gx - 1, gy + gh - 2, gx + gw + 1, gy + gh);                             // the bottom rail
        } else if (type === "casement" || type === "small") {
          const leaves = type === "casement" ? 2 : 1, lw = gw / leaves;
          glass(B, M, s, gx, gy, gw, gh, { bare: open ? () => true : null });
          if (!open) {
            for (let i = 0; i < leaves; i++) { muntins(B, R.wood, gx + i * lw, gy, lw, gh, type === "small" ? 2 : 1, 2); if (i) rail(B, R.wood, gx + i * lw - 1, gy, gx + i * lw + 1, gy + gh); }
            B.rect(gx + gw / 2 + (leaves === 1 ? gw / 2 - 3 : 1), gy + gh / 2, gx + gw / 2 + (leaves === 1 ? gw / 2 - 1 : 3), gy + gh / 2 + 1, B.T(R.metal, 0.6));   // the latch
          } else {
            // the leaves swung out: seen edge-on past the jambs, narrow and in shade
            const ew = max(2, lw * 0.22);
            for (const side of leaves === 2 ? [-1, 1] : [-1]) { const x0 = side < 0 ? gx : gx + gw - ew; B.rect(x0, gy + 1, x0 + ew, gy + gh - 1, (x, y, X, Y, u) => B.tone(R.wood, 0.36 + (u > 0.5 === side < 0 ? 0.12 : 0), X, Y)); B.rect(x0 + (side < 0 ? ew - 0.5 : 0), gy + 1, x0 + (side < 0 ? ew : 0.5), gy + gh - 1, B.T(R.wood, 0.8)); }
          }
        } else if (type === "hopper") {
          glass(B, M, s, gx, gy, gw, gh, { ground: true, seed: 3, bare: open ? (x, y) => y < gy + gh * 0.55 : null });
          if (!open) muntins(B, R.wood, gx, gy, gw, gh, 3, 1);
          else { const ty = gy + gh * 0.55; B.rect(gx, ty, gx + gw, gy + gh, (x, y, X, Y, u, v) => B.tone(R.wood, 0.6 - v * 0.2, X, Y)); muntins(B, R.wood, gx, ty, gw, gy + gh - ty, 3, 1); B.rect(gx - 1, ty - 1, gx + gw + 1, ty, B.T(R.wood, 0.86)); }
        }
        B.out();
        return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), glass: { x: B.P(gx), y: B.P(gy), w: B.P(gx + gw) - B.P(gx), h: B.P(gy + gh) - B.P(gy) }, fit: { w: W, h: H }, sill: { z: 3, w: W } };
      } });
  }
  // a curtain's params for a window (and its params): the window's box
  SL.fitCurtain = (win, wp) => { const pc = PIECES[win]; if (!pc) return null; const WT = { win_sash: "sash", win_casement: "casement", win_small4: "small", win_cellar: "hopper", win_attic_round: "round" }; const P = paramsOf(pc, wp); const b = winBox(WT[win] || "sash", P); return { w: b.W, h: b.H }; };
  SL.winBox = winBox;

  // ================================================================================================ CURTAINS (B.0, B.5)
  // Curtains are their own layer: any curtain on any window. params { w, h } = the window's box (SL.fitCurtain), drawn
  // over it from the same anchor (the stool's bottom middle) and the same z; drapes fall `drop` px further, to the floor.
  // Regions: fabric, fabric2 (lining, valance, hem, ties), metal / wood (the rod).
  const CUR_PAL = { gingham: { fabric: "#e8706a", fabric2: "#fff0e8" }, calico: { fabric: "#98aedc", fabric2: "#fbf3e2" }, sage: { fabric: "#6e925e", fabric2: "#ebdcc0" }, rose: { fabric: "#eeaabc", fabric2: "#fbf3e2" }, linen: { fabric: "#ebdcc0", fabric2: "#cbb894" }, indigo: { fabric: "#4e5c84", fabric2: "#ebdcc0" } };
  const fit0 = winBox("sash", { w: 28, h: 34 });
  const CUR_PARAMS = (more) => Object.assign({ w: { def: fit0.W, min: 12, max: 120, step: 1 }, h: { def: fit0.H, min: 10, max: 120, step: 1 } }, more || {});
  // a buffer in the window's frame: x from −W/2 (−m) … W/2 (+m), y from the casing top (−top) … H (+drop)
  function cbuf(look, W, H, m, top, drop) {
    const B = K.buf(look, W + 2 * m, H + top + drop), X = (x) => x + W / 2 + m, Y = (y) => y + top;
    return { B, X, Y, out: () => ({ c: B.canvas(), ax: B.P(W / 2 + m), ay: B.P(H + top) }) };
  }
  // a gathered panel: x0…x1 (canvas world px), y0…y1, folds (more when bunched), the pattern, a hem
  function panel(B, R, x0, x1, y0, y1, o) {
    o = o || {};
    const w = x1 - x0, nf = max(2, round((o.folds ?? 1) * w / 3.2));
    B.rect(x0, y0, x1, y1, (x, y, X, Y, u, v) => {
      if (o.shape && !o.shape(x, y, u, v)) return null;
      let a = 0.58 + sin(u * PI * nf + (o.ph || 0)) * 0.12 - (o.dim || 0);
      if (o.lit != null && abs(u - o.lit) < 0.06) a += 0.18;
      if (v > 1 - (o.hem ?? 2) / (y1 - y0)) return B.tone(R.fabric2 || R.fabric, 0.5 + sin(u * PI * nf) * 0.1, X, Y);
      if (o.pattern === "check") { const ch = (floor(x / 2) + floor(y / 2)) % 2, rw = floor(y / 2) % 2; return ch && rw ? B.tone(R.fabric, a - 0.05, X, Y) : ch || rw ? B.tone(R.fabric, a + 0.04, X, Y) : B.tone(R.fabric2 || R.fabric, a + 0.04, X, Y); }
      if (o.pattern === "sprig" && md(floor(x) * 3 + floor(y) * 5, 11) === 0) return B.tone(R.fabric2 || R.fabric, 0.4, X, Y);
      if (o.pattern === "stripe" && md(floor(x - x0), 4) === 0) return B.tone(R.fabric2 || R.fabric, a, X, Y);
      if (o.lace && (md(floor(x) + floor(y), 3) === 0 && md(floor(x) - floor(y), 3) === 0)) return null;
      return B.tone(R.fabric, a, X, Y);
    });
  }
  // the rod: from x0 to x1 at y, with finials (balls) and rings
  function rod(B, R, x0, x1, y, o) {
    o = o || {};
    B.rect(x0, y - 0.5, x1, y + 0.6, (x, yy, X, Y, u, v) => B.tone(R.metal, v < 0.5 ? 0.82 : 0.4, X, Y));
    for (const x of [x0, x1]) B.ell(x, y, 1.4, 1.4, B.sh(R.metal, 0.6, 0.35));
    if (o.brackets) for (const x of o.brackets) B.rect(x - 0.5, y, x + 0.5, y + 2, B.T(R.metal, 0.3));
  }
  const ST3 = ["open", "half", "closed"];
  const CUR = {
    cur_cafe: { label: "Café curtains", states: ST3, regions: { fabric: "curtainCheck", fabric2: "curtainLinen", metal: "rodBrass" }, params: { pattern: { def: "check", of: ["plain", "check", "sprig", "stripe"] } },
      draw: (B, R, P, st, W, H, X, Y) => {
        const mid = Y(5 + (H - 13) * 0.45), sill = Y(H - 3), half = W / 2 - 2, pw = st === "closed" ? half : st === "half" ? W * 0.3 : W * 0.15, gat = half / pw;
        B.mark(); panel(B, R, X(-W / 2 + 2), X(-W / 2 + 2 + pw), mid, sill, { pattern: P.pattern, folds: gat * 0.8, lit: 0.05 }); B.out(); B.mark(); panel(B, R, X(W / 2 - 2 - pw), X(W / 2 - 2), mid, sill, { pattern: P.pattern, folds: gat * 0.8, ph: 0.6 }); B.out();
        B.mark(); rod(B, R, X(-W / 2 + 1), X(W / 2 - 1), mid - 0.5); for (let x = -W / 2 + 3; x < W / 2 - 2; x += 3) if (x < -W / 2 + 2 + pw || x > W / 2 - 2 - pw) B.set(X(x), mid, R.metal[2]); B.out();
      } },
    cur_drapes: { label: "Full drapes with a valance", states: ST3, regions: { fabric: "curtainVelvet", fabric2: "curtainLinen", metal: "rodWood" }, params: { drop: { def: 16, min: 0, max: 60, step: 1 }, pattern: { def: "plain", of: ["plain", "sprig", "stripe"] } }, margin: 6, drop: (P) => P.drop,
      draw: (B, R, P, st, W, H, X, Y) => {
        const top = Y(-2), bot = Y(H + P.drop), pw = st === "closed" ? W / 2 + 2 : st === "half" ? W * 0.33 : W * 0.2, gat = (W / 2 + 2) / pw;
        for (const side of [-1, 1]) { const x0 = side < 0 ? X(-W / 2 - 4) : X(W / 2 + 4 - pw), x1 = side < 0 ? X(-W / 2 - 4 + pw) : X(W / 2 + 4); B.mark(); panel(B, R, x0, x1, top, bot, { pattern: P.pattern, folds: gat * 0.7, hem: 2.5, ph: side > 0 ? 0.8 : 0, dim: side > 0 ? 0.04 : 0, lit: side < 0 ? 0.04 : null }); B.out(); }
        // the valance: a scalloped pelmet of the second fabric
        B.mark(); B.rect(X(-W / 2 - 5), Y(-5), X(W / 2 + 5), Y(4), (x, y, X2, Y2, u, v) => { const sc = 3.2 + 1.8 * abs(sin((x - X(-W / 2 - 5)) * PI / 6)); if (y - Y(-5) > sc + 4) return null; return B.tone(R.fabric2, v < 0.15 ? 0.82 : 0.56 + sin(u * PI * 10) * 0.1, X2, Y2); }); B.out();
        B.mark(); rod(B, R, X(-W / 2 - 6), X(W / 2 + 6), Y(-5.5)); B.out();
      } },
    cur_tieback: { label: "Tie-back curtains", states: ["open", "closed"], regions: { fabric: "curtainRose", fabric2: "curtainLinen", metal: "rodBrass" }, params: { pattern: { def: "sprig", of: ["plain", "check", "sprig", "stripe"] } }, margin: 3,
      draw: (B, R, P, st, W, H, X, Y) => {
        const top = Y(-2), sill = Y(H - 3), tie = Y((H - 3) * 0.55), cw = max(5, W * 0.27);
        for (const side of [-1, 1]) {
          B.mark();
          const edge = side < 0 ? X(-W / 2 - 1) : X(W / 2 + 1);
          if (st === "closed") panel(B, R, side < 0 ? edge : X(0), side < 0 ? X(0) : edge, top, sill, { pattern: P.pattern, folds: 0.9, ph: side > 0 ? 0.7 : 0 });
          else {
            const wAt = (y) => (y < tie ? cw + 3 - (cw - 1) * Math.pow((y - top) / (tie - top), 1.6) * 0.62 : cw * 0.42 + 3 + cw * 0.3 * ((y - tie) / (sill - tie)));
            panel(B, R, side < 0 ? edge : edge - cw - 4, side < 0 ? edge + cw + 4 : edge, top, sill, { pattern: P.pattern, folds: 1.4, ph: side > 0 ? 0.7 : 0, shape: (x, y) => (side < 0 ? x - edge <= wAt(y) : edge - x <= wAt(y)) });
            const tw = cw * 0.42 + 3; B.rect(side < 0 ? edge + 0.5 : edge - tw - 1, tie - 1, side < 0 ? edge + tw + 1 : edge - 0.5, tie + 1, B.T(R.fabric2, 0.5));
          }
          B.out();
        }
        B.mark(); rod(B, R, X(-W / 2 - 2), X(W / 2 + 2), Y(-2.5)); B.out();
      } },
    cur_lace: { label: "Lace sheers", states: ["closed", "open"], regions: { fabric: "laceWhite", metal: "rodBrass" }, params: {}, margin: 2, palettes: { white: { fabric: "#f6f0e4" }, ecru: { fabric: "#e6d4b0" }, "tea-dyed": { fabric: "#d8c08e" } },
      draw: (B, R, P, st, W, H, X, Y) => {
        const top = Y(-1), sill = Y(H - 3);
        const lace = (x, y, X2, Y2) => { const u = md(x, 6) - 3, v = md(y, 6) - 3, d = abs(u) + abs(v); if (d < 1.2) return B.tone(R.fabric, 0.66, X2, Y2); if (abs(d - 3) < 0.7) return B.tone(R.fabric, 0.56, X2, Y2); if (md(floor(x), 2) === 0 && md(floor(y), 2) === 0) return null; return B.tone(R.fabric, 0.62, X2, Y2); };
        for (const side of [-1, 1]) {
          if (st !== "closed") B.mark();
          const pw = st === "closed" ? W / 2 - 2 : W * 0.18, x0 = side < 0 ? X(-W / 2 + 2) : X(W / 2 - 2 - pw), x1 = side < 0 ? X(-W / 2 + 2 + pw) : X(W / 2 - 2);
          B.rect(x0, top, x1, sill, (x, y, X2, Y2, u, v) => { const sc = sill - y < 2 + abs(sin(x * 0.8)) * 1.5; if (v > 0.93 && !sc) return null; if (st === "open") return B.tone(R.fabric, 0.5 + sin(u * PI * 6) * 0.12, X2, Y2); return y - top < 2 || abs(x - (side < 0 ? x0 : x1)) < 1 ? B.tone(R.fabric, y - top < 1 ? 0.8 : 0.58, X2, Y2) : lace(x, y, X2, Y2); });
          if (st !== "closed") B.out();
        }
        B.mark(); rod(B, R, X(-W / 2 + 1), X(W / 2 - 1), Y(-1.5)); B.out();
      } },
    cur_roller: { label: "Roller shade (holland blind)", states: ["up", "half", "down"], regions: { fabric: "shadeHolland", fabric2: "rodWood", metal: "rodBrass" }, params: {}, margin: 1, palettes: { holland: { fabric: "#dcc690" }, green: { fabric: "#6e925e" }, white: { fabric: "#ebdcc0" }, "dark blue": { fabric: "#4e5c84" } },
      draw: (B, R, P, st, W, H, X, Y) => {
        const y0 = Y(1), depth = st === "up" ? 3 : st === "half" ? (H - 3) * 0.5 : H - 6, y1 = y0 + depth;
        B.mark();
        B.rect(X(-W / 2 + 3), y0, X(W / 2 - 3), y1, (x, y, X2, Y2, u, v) => B.tone(R.fabric, 0.58 + (B.three && md(floor(x), 7) === 0 ? 0.06 : 0) - (v > 0.9 ? 0.2 : 0), X2, Y2));
        B.rect(X(-W / 2 + 3), y1, X(W / 2 - 3), y1 + 1.2, (x, y, X2, Y2, u, v) => B.tone(R.fabric2, v < 0.5 ? 0.8 : 0.4, X2, Y2));      // the slat
        B.line(X(0), y1 + 1, X(0), y1 + 3, R.fabric2[2]); B.ell(X(0), y1 + 4, 1.2, 1.2, (x, y, X2, Y2, u, v) => (hypot(u, v) > 0.45 ? B.tone(R.metal, 0.6 - v * 0.3, X2, Y2) : null));   // the pull ring
        B.out();
        B.mark(); B.rect(X(-W / 2 + 2), Y(-2), X(W / 2 - 2), Y(1), (x, y, X2, Y2, u, v) => B.tone(R.fabric2, v < 0.35 ? 0.82 : v > 0.7 ? 0.3 : 0.56, X2, Y2)); for (const x of [-W / 2 + 2, W / 2 - 2]) B.rect(X(x) - 1, Y(-3), X(x) + 1, Y(2), B.T(R.metal, 0.5)); B.out();
      } },
  };
  // shutters (inside or out): two leaves, louvered / panel / heart cut-out; open: folded back flat beside the casing
  function shutterLeaf(B, R, x0, y0, x1, y1, style, flip) {
    const w = x1 - x0, h = y1 - y0;
    B.rect(x0, y0, x1, y1, (x, y, X, Y, u, v) => {
      const fx = flip ? 1 - u : u, ex = min(u * w, (1 - u) * w), ey = min(v * h, (1 - v) * h), mid = abs(v - 0.5) * h < 1;
      if (ex < 1.6 || ey < 1.6 || mid) return B.tone(R.paint, (u * w < 1 || v * h < 1 ? 0.82 : 0.56), X, Y);
      if (style === "louvered") { const r = md(y - y0, 2.2); return B.tone(R.paint, r < 0.8 ? 0.8 : r > 1.6 ? 0.24 : 0.52, X, Y); }
      if (style === "heart" && v < 0.5) { const hx = (fx - 0.5) * w / 2.4, hy = (v - 0.25) * h / 2.4; const ht = (hx * hx + hy * hy - 1); if (ht * ht * ht - hx * hx * hy * hy * hy < 0) return null; }
      const ix = ex < 3 || ey < 3 || abs(v - 0.5) * h < 3;
      return B.tone(R.paint, ix ? (ex < 3 && u < 0.5 || ey < 3 && v < 0.5 ? 0.78 : 0.3) : 0.56, X, Y);
    });
  }
  for (const [name, label, outside] of [["cur_shutter_in", "Shutters, inside", false], ["cur_shutter_out", "Shutters, outside", true]]) {
    CUR[name] = { label, states: ["open", "closed"], regions: { paint: outside ? "shutterGreen" : "frameWhite", metal: "hingeBlack" }, params: { style: { def: outside ? "heart" : "louvered", of: ["louvered", "panel", "heart"] } }, margin: 14, outside,
      palettes: { green: { paint: "#76987c" }, blue: { paint: "#7a92b4" }, white: { paint: "#ece2cc" }, red: { paint: "#a24e40" } },
      draw: (B, R, P, st, W, H, X, Y) => {
        const lw = W / 2 - 2, y0 = Y(0), y1 = Y(H - 3);
        for (const side of [-1, 1]) {
          B.mark();
          const x0 = st === "closed" ? (side < 0 ? X(-W / 2 + 2) : X(0)) : side < 0 ? X(-W / 2 + 2 - min(lw, 12)) : X(W / 2 - 2), x1 = st === "closed" ? (side < 0 ? X(0) : X(W / 2 - 2)) : x0 + min(lw, 12);
          shutterLeaf(B, R, x0, y0, x1, y1, P.style, side > 0);
          for (const yy of [y0 + 3, y1 - 4]) B.rect(side < 0 === (st === "closed") ? x0 : x1 - 2, yy, side < 0 === (st === "closed") ? x0 + 2 : x1, yy + 1, B.T(R.metal, 0.5));   // hinges
          B.out();
        }
      } };
  }
  for (const [name, d] of Object.entries(CUR)) {
    const regions = d.regions, palettes = d.palettes || CUR_PAL;
    piece(name, { label: d.label, cat: "Soft goods/Curtains", group: "Curtains and shutters", mount: "wall", kind: "curtain", rots: ["S"], states: d.states, regions, palettes, params: CUR_PARAMS(d.params), z: 16, against: "wall", outside: d.outside || null,
      fit: "window", interact: { label: d.states.includes("closed") ? "Draw the curtains" : "Pull the shade", states: d.states },
      paint(ctx) {
        const { look, R, st, P } = ctx, W = P.w, H = P.h, m = d.margin ?? 4, drop = d.drop ? d.drop(P) : 0;
        const cb = cbuf(look, W, H, m, 7, drop + 3);
        d.draw(cb.B, R, P, st, W, H, cb.X, cb.Y);
        return cb.out();
      } });
  }

  // ================================================================================================ DOORS (B.3, B.0 cellar doors)
  // In a back wall (S): face-on in its casing; closed, ajar (the leaf swung part way, foreshortened, the room beyond in the
  // gap), open (the room or the yard beyond, the leaf's edge by its hinges). In a side wall (E / W): from above, as the kit's
  // door_side (the jambs cut, the threshold; open: the leaf swung square to the wall so its face turns to us). params:
  // w (the opening: narrow 20, standard 24, wide 32), h (55), hinge (left / right). Anchor: the opening's bottom middle (S),
  // the doorway's front end on the wall line (E / W).
  const DOOR_REG = { wood: "doorPine", trim: "trimWood", metal: "hingeBlack" };
  const DOOR_PAL = { "scrubbed pine": { wood: "#c49058" }, "milk blue": { wood: "#7a948e" }, "barn red": { wood: "#a24e40" }, green: { wood: "#6e925e" }, oak: { wood: "#93633c" }, white: { wood: "#ece2cc" } };
  const DOOR_PARAMS = (w0) => ({ w: { def: w0 ?? 24, min: 16, max: 40, step: 1 }, h: { def: 55, min: 40, max: 64, step: 1 }, hinge: { def: "left", of: ["left", "right"] } });
  function beyond(B, M, x0, y0, w, h, outside, s) {   // the next room (warm and dim) or the yard (the porch in the sunshine)
    if (outside) B.rect(x0, y0, x0 + w, y0 + h, (x, y, X, Y, u, v) => v > 0.78 ? B.tone(M.plank, floor(y) % 4 === 3 ? 0.25 : 0.75, X, Y) : v > 0.6 ? B.tone((s === "night" ? M.hedge.night : M.hedge.day), 0.55 + (hash(floor(x / 2), floor(y / 2)) > 0.6 ? 0.2 : 0), X, Y) : B.tone(s === "night" ? M.sky.night : M.sky.day, 0.95 - v * 0.6, X, Y));
    else { B.rect(x0, y0, x0 + w, y0 + h, (x, y, X, Y, u, v) => (v > 0.84 ? B.tone(M.floorG, floor(y) % 4 === 3 ? 0.1 : 0.3, X, Y) : B.tone(M.dark, 0.25 + v * 0.35 + (B.three && v > 0.5 && v < 0.55 ? 0.2 : 0), X, Y))); B.rect(x0, y0, x0 + w, y0 + 3, B.T(M.dark, 0.05)); }
  }
  function strapHinge(B, R, x, y, len, left) { B.rect(left ? x : x - len, y, left ? x + len : x, y + 2, (xx, yy, X, Y, u, v) => B.tone(R.metal, v < 0.5 ? 0.72 : 0.3, X, Y)); B.set(left ? x + 1.5 : x - 1.5, y + 1, R.metal[0]); B.set(left ? x + len - 2 : x - len + 2, y + 1, R.metal[0]); }
  function knob(B, R, x, y) { B.ell(x, y, 1.4, 1.4, B.sh(R.metal, 0.62, 0.4)); B.rect(x - 0.5, y + 2, x + 0.5, y + 3.5, B.T(R.metal, 0.2)); }
  const LEAF = {
    plank: (B, R, x0, y0, w, h, P, o) => {
      const nb = max(3, round(w / 6));
      for (let i = 0; i < nb; i++) B.board(x0 + i * w / nb, y0, x0 + (i + 1) * w / nb, y0 + h, R.wood, { vert: true, a: 0.55, seed: i * 5 + (o.seed || 0) });
      const r1 = y0 + round(h * 0.16), r2 = y0 + round(h * 0.8);
      for (const r of [r1, r2]) B.board(x0, r, x0 + w, r + 4, R.wood, { a: 0.64, seed: r });
      const L = P.hinge !== "right";
      for (let i = 0; i <= 24; i++) { const t = i / 24, x = L ? x0 + 2 + (w - 6) * t : x0 + w - 4 - (w - 6) * t, y = r2 - 1 - (r2 - r1 - 4) * t; B.rect(x, y - 1, x + 3, y + 2, B.T(R.wood, i % 6 === 0 ? 0.86 : 0.62)); B.set(x + 1, y + 2, R.wood[2]); }
      for (const r of [r1, r2]) strapHinge(B, R, L ? x0 : x0 + w, r + 1, w * 0.5, L);
      const lx = L ? x0 + w - 7 : x0 + 1, ly = y0 + h * 0.5; B.rect(lx, ly, lx + 6, ly + 2, B.T(R.metal, 0.56)); B.rect(lx + (L ? 2 : 3), ly - 3, lx + (L ? 3 : 4), ly + 5, B.T(R.metal, 0.34)); B.ell(lx + (L ? 3.5 : 2.5), ly + 5.5, 1.3, 1.3, B.sh(R.metal, 0.7));
    },
    panel: (B, R, x0, y0, w, h, P) => {
      B.rect(x0, y0, x0 + w, y0 + h, (x, y, X, Y, u) => B.tone(R.wood, u < 0.05 ? 0.82 : 0.56 + (B.three && sin(y * 0.3 + x * 0.1) > 0.94 ? -0.26 : 0), X, Y));
      const st = 3.5, pw = (w - st * 3) / 2, ph1 = h * 0.42, ph2 = h - ph1 - st * 3 - 2;
      for (const [py, ph] of [[y0 + st, ph1], [y0 + st * 2 + ph1 + 2, ph2]]) for (let i = 0; i < 2; i++) {
        const px = x0 + st + i * (pw + st);
        B.rect(px, py, px + pw, py + ph, (x, y, X, Y, u, v) => { const e = min(u * pw, v * ph, (1 - u) * pw, (1 - v) * ph); if (e < 0.9) return B.tone(R.wood, u * pw < 1 || v * ph < 1 ? 0.14 : 0.84, X, Y); if (e < 2.4) { const lit = (u * pw < 2.4 && u * pw <= v * ph) || (v * ph < 2.4 && v * ph < u * pw); return B.tone(R.wood, lit ? 0.8 : 0.3, X, Y); } return B.tone(R.wood, 0.58, X, Y); });
      }
      const L = P.hinge !== "right", kx = L ? x0 + w - 3.5 : x0 + 3.5; knob(B, R, kx, y0 + h * 0.52);
      for (const yy of [y0 + 5, y0 + h - 8]) B.rect(L ? x0 : x0 + w - 1.5, yy, L ? x0 + 1.5 : x0 + w, yy + 3, B.T(R.metal, 0.5));
    },
    dutch: (B, R, x0, y0, w, h, P, o) => {
      const mid = y0 + round(h * 0.48);
      if (!o.topOpen) LEAF.plank(B, R, x0, y0, w, mid - y0, Object.assign({}, P), { seed: 3 });
      LEAF.plank(B, R, x0, mid, w, y0 + h - mid, P, { seed: 7 });
      B.board(x0 - 1, mid - 1, x0 + w + 1, mid + 1.5, R.trim, { a: 0.84, seed: 2, bevel: false, knots: false }); B.rect(x0 - 1, mid + 1.5, x0 + w + 1, mid + 2.5, B.T(R.trim, 0.3));   // the shelf on the bottom half
    },
    screen: (B, R, x0, y0, w, h, P, o) => {
      const M = B.M, mid = y0 + h * 0.55;
      beyond(B, M, x0, y0, w, h, true, o.s);
      B.rect(x0 + 2, y0 + 2, x0 + w - 2, y0 + h - 2, (x, y, X, Y) => ((X + Y) % 2 === 0 ? B.tone(R.metal2 || R.metal, 0.5, X, Y) : null));   // the screen wire over the view
      for (const [a, b, c, d] of [[x0, y0, x0 + 2, y0 + h], [x0 + w - 2, y0, x0 + w, y0 + h], [x0, y0, x0 + w, y0 + 2], [x0, y0 + h - 4, x0 + w, y0 + h], [x0, mid - 1, x0 + w, mid + 1]]) rail(B, R.wood, a, b, c, d);
      for (const [cx, cy, sx, sy] of [[x0 + 2, y0 + 2, 1, 1], [x0 + w - 2, y0 + 2, -1, 1]]) for (let i = 0; i < 5; i++) B.rect(cx + (sx > 0 ? 0 : -(5 - i)), cy + i, cx + (sx > 0 ? 5 - i : 0), cy + i + 1, B.T(R.wood, 0.62));   // the corner brackets
      const L = P.hinge !== "right"; B.rect(L ? x0 + w - 4 : x0 + 2, mid - 3, L ? x0 + w - 2 : x0 + 4, mid + 3, B.T(R.metal, 0.4)); B.line(L ? x0 + 3 : x0 + w - 3, y0 + 8, L ? x0 + 3 : x0 + w - 3, y0 + 18, R.metal[1]);   // the handle, the spring
    },
    glazed: (B, R, x0, y0, w, h, P, o) => {
      const M = B.M, gy = y0 + 4, gh = h * 0.36, gx = x0 + 4, gw = w - 8;
      B.rect(x0, y0, x0 + w, y0 + h, (x, y, X, Y, u) => B.tone(R.wood, u < 0.05 ? 0.82 : 0.56, X, Y));
      glass(B, M, o.s === "night" ? "night" : "day", gx, gy, gw, gh, {});
      muntins(B, R.wood, gx, gy, gw, gh, 2, 2);
      B.rect(gx - 1, gy - 1, gx + gw + 1, gy, B.T(R.wood, 0.2)); B.rect(gx - 1, gy + gh, gx + gw + 1, gy + gh + 1, B.T(R.wood, 0.86));
      const st = 4, ph = h - gh - 4 - st * 3 - 2, pw = (w - st * 3) / 2, py = gy + gh + st;
      for (let i = 0; i < 2; i++) { const px = x0 + st + i * (pw + st); B.rect(px, py, px + pw, py + ph, (x, y, X, Y, u, v) => { const e = min(u * pw, v * ph, (1 - u) * pw, (1 - v) * ph); return B.tone(R.wood, e < 0.9 ? (u * pw < 1 || v * ph < 1 ? 0.14 : 0.84) : e < 2 ? (u < 0.5 && u * pw <= v * ph || v * ph < u * pw && v < 0.5 ? 0.8 : 0.3) : 0.58, X, Y); }); }
      const L = P.hinge !== "right", kx = L ? x0 + w - 3.5 : x0 + 3.5; knob(B, R, kx, y0 + h * 0.55); B.rect(kx - 1, y0 + h * 0.55 + 4, kx + 1, y0 + h * 0.55 + 7, B.T(R.metal, 0.6));   // the knob, the lock plate
    },
  };
  // a door in a back wall, face-on (S)
  function doorFace(look, M, R, st, P, type) {
    const w = P.w, h = P.h, x0 = 5, y0 = 6, W = w + 10, H = h + 6, B = K.buf(look, W, H), L = P.hinge !== "right", outside = type === "screen" || type === "glazed";
    const s = st === "night" ? "night" : "day";
    B.mark();
    if (st === "open" || st === "ajar" || st === "topOpen") {
      beyond(B, M, x0, y0, w, st === "topOpen" ? round(h * 0.48) : h, outside, s);
      if (st === "open") { B.rect(L ? x0 : x0 + w - 4, y0, L ? x0 + 4 : x0 + w, y0 + h, (x, y, X, Y, u) => B.tone(R.wood, u < 0.5 === L ? 0.62 : 0.32, X, Y)); B.rect(L ? x0 + 4 : x0 + w - 5, y0 + 1, L ? x0 + 5 : x0 + w - 4, y0 + h, B.T(M.dark, 0.05)); }
      else if (st === "ajar") {
        // the leaf turned ~60°: half as wide, its far edge a little lower, in shade
        const lw = w * 0.5;
        B.poly(L ? [[x0, y0], [x0 + lw, y0 + 2], [x0 + lw, y0 + h - 1], [x0, y0 + h]] : [[x0 + w, y0], [x0 + w - lw, y0 + 2], [x0 + w - lw, y0 + h - 1], [x0 + w, y0 + h]], (x, y, X, Y) => { const u = L ? (x - x0) / lw : (x0 + w - x) / lw; return B.tone(R.wood, 0.32 + (md(u * 4, 1) < 0.15 ? -0.18 : 0), X, Y); });
        B.rect(L ? x0 + lw - 1 : x0 + w - lw, y0 + 2, L ? x0 + lw : x0 + w - lw + 1, y0 + h - 1, B.T(R.wood, 0.8));
      }
      else if (st === "topOpen") LEAF.dutch(B, R, x0, y0, w, h, P, { topOpen: true });
    } else LEAF[type](B, R, x0, y0, w, h, P, { s, seed: 9 });
    // the casing: posts and a head (the trim)
    post2(B, R.trim, x0 - 4, y0 - 4, x0, y0 + h); post2(B, R.trim, x0 + w, y0 - 4, x0 + w + 4, y0 + h);
    B.board(x0 - 5, y0 - 6, x0 + w + 5, y0, R.trim, { a: 0.58, seed: 17, knots: false }); B.rect(x0 - 5, y0 - 6, x0 + w + 5, y0 - 5, B.T(R.trim, 0.86));
    B.out();
    return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), opening: { w, h } };
  }
  const post2 = (B, R, x0, y0, x1, y1) => B.rect(x0, y0, x1, y1, (x, y, X, Y, u) => B.tone(R, u < 0.3 ? 0.82 : u > 0.72 ? 0.3 : 0.56, X, Y));
  // a door in a side wall, from above (E: the room is to the east of the wall; W: to the west)
  function doorSide(look, M, R, st, P, type, rot) {
    const w = P.w, h = P.h, E = rot !== "W", Wd = 8 + w, H = Wd + (st === "closed" ? 4 : h + 4), cx = E ? 3 : Wd - 3, B = K.buf(look, Wd, H), yb = H, y0 = yb - w - 8;
    B.mark();
    B.board(cx - 3, y0 + 4, cx + 3, yb - 4, M.floorG, { vert: true, a: 0.45, seed: 2, bevel: false });
    for (const y of [y0, yb - 4]) B.rect(cx - 3, y, cx + 3, y + 4, (x, yy, X, Y, u, v) => B.tone(R.trim, v < 0.4 ? 0.86 : 0.56, X, Y));
    if (st === "closed") B.rect(cx - 1, y0 + 4, cx + 1, yb - 4, (x, y, X, Y, u) => B.tone(R.wood, u < 0.5 ? 0.84 : 0.44, X, Y));
    B.out();
    if (st !== "closed") {
      B.mark();
      const lw = st === "ajar" ? w * 0.6 : w, lx = E ? cx + 1 : cx - 1 - lw, ly = y0 + 4 - h;
      const sub = K.buf(look, w, h); LEAF[type === "dutch" ? "plank" : type](sub, R, 0, 0, w, h, P, { s: "day" });
      // the leaf, face-on, swung into the room (squeezed when only ajar)
      for (let Y = 0; Y < sub.H; Y++) for (let X = 0; X < B.P(lx + lw) - B.P(lx); X++) { const sx = floor(X * sub.W / max(1, B.P(lx + lw) - B.P(lx))), v = sub.px[Y * sub.W + sx]; if (v) B.put(B.P(lx) + X, B.P(ly) + Y, st === "ajar" ? v : v); }
      B.out();
    }
    return { c: B.canvas(), ax: B.P(cx), ay: B.P(yb), opening: { w, h } };
  }
  const DOORS = [
    ["door_plank", "Ledge-and-brace plank door", "plank", ["closed", "ajar", "open"], 24, {}],
    ["door_panel", "Four-panel door", "panel", ["closed", "ajar", "open"], 24, { wood: "doorPaint" }],
    ["door_dutch", "Dutch door (top and bottom halves)", "dutch", ["closed", "topOpen", "ajar", "open"], 26, {}],
    ["door_screen", "Screen door", "screen", ["closed", "ajar", "open"], 24, { wood: "frameWhite", metal2: "screenMesh" }],
    ["door_front_glazed", "Front door with lights (glazed)", "glazed", ["closed", "night", "ajar", "open"], 26, { wood: "doorRed", metal: "rodBrass" }],
  ];
  for (const [name, label, type, states, w0, reg] of DOORS) {
    piece(name, { label, cat: "Structure/Doors", group: "Doors", mount: "wall", kind: "door", rots: ["S", "E", "W"], states, regions: Object.assign({}, DOOR_REG, reg), palettes: DOOR_PAL, params: DOOR_PARAMS(w0), z: 0, against: "wall",
      opening: { w: w0, h: 55 }, interact: { label: "Open the door", states: ["closed", "open"], lock: true },
      paint(ctx) { const { look, M, R, st, P, rot } = ctx; return rot === "E" || rot === "W" ? doorSide(look, M, R, st === "topOpen" || st === "night" ? (st === "night" ? "closed" : "ajar") : st, P, type, rot) : doorFace(look, M, R, st, P, type); } });
  }

  // ---- the cellar hatch in a floor (B.0 "interior floor trapdoors"): plank or iron-bound, one leaf or two, a ring pull; open:
  // the lid laid back flat past its hinge (one leaf: behind; two: to either side), stone steps going down into the dark.
  // Flat: any of the 8 yaws (the hinge side turns with it). params w, d (the opening), style, leaves
  piece("hatch_cellar", { label: "Cellar hatch (floor trapdoor)", cat: "Structure/Doors", group: "Floor hatches", mount: "flat", kind: "hatch", rots: ROTS8.slice(), states: ["closed", "open", "locked"],
    regions: { wood: "doorPine", trim: "beamOak", metal: "hingeBlack", stone: "hatchStone" }, palettes: { pine: { wood: "#c49058" }, oak: { wood: "#93633c" }, grey: { wood: "#968e86" } },
    params: { w: { def: 24, min: 12, max: 48, step: 1 }, d: { def: 24, min: 12, max: 48, step: 1 }, style: { def: "plank", of: ["plank", "iron"] }, leaves: { def: 1, of: [1, 2] } }, against: "free", layer: "floor-decal",
    interact: { label: "Open the hatch", states: ["closed", "open"], lock: true },
    paint(ctx) {
      const { look, M, R, st, P, rot } = ctx, w = P.w, d = P.d, two = P.leaves === 2, open = st === "open";
      const Wt = open && two ? w * 2 : w, Dt = open && !two ? d * 2 + 1 : d;
      const lidTop = (u, v, lw, ld, X, Y, B, under) => {   // a lid: boards along v, two battens (under: the underside, with a brace)
        const nb = max(3, round(lw / 5.5)), bi = floor((u / lw) * nb), bu = u - (bi * lw) / nb;
        let a = 0.58 + (hash(bi, 3) - 0.5) * 0.08; if (bu < 0.8) a = 0.82; if (bu > lw / nb - 0.8) a = 0.2;
        if (B.three && abs(sin(v * 0.25 + bi * 2) + sin(v * 0.07 + bi)) < 0.14) a -= 0.26;
        if (under) { if (abs(v - ld * 0.2) < 1.6 || abs(v - ld * 0.8) < 1.6) return B.tone(R.wood, abs(v - ld * 0.2) < 0.6 || abs(v - ld * 0.8) < 0.6 ? 0.82 : 0.6, X, Y); if (abs((v - ld * 0.2) / (ld * 0.6) - u / lw) < 1.4 / lw && v > ld * 0.2 && v < ld * 0.8) return B.tone(R.wood, 0.7, X, Y); return B.tone(R.wood, a - 0.1, X, Y); }
        if (P.style === "iron" && (abs(v - ld * 0.22) < 1 || abs(v - ld * 0.78) < 1)) return B.tone(R.metal, abs(v - ld * 0.22) < 0.4 || abs(v - ld * 0.78) < 0.4 ? 0.7 : 0.4, X, Y);
        return B.tone(R.wood, a, X, Y);
      };
      return flat(look, Wt, Dt, rot, (u, v, X, Y, q, B) => {
        // (u, v) in the whole footprint; the opening is u ∈ [−w/2, w/2] (one leaf) …, v ∈ [−d, 0]
        const ou = two && open ? u : u, inOpen = abs(ou) <= w / 2 && v >= -d;
        if (inOpen) {
          const e = min(w / 2 - abs(ou), v + d, -v);
          if (e < 2.5) return B.tone(R.trim, (v + d < 2.5 ? 0.4 : -v < 2.5 ? 0.82 : 0.56) + (e < 0.8 ? -0.2 : 0), X, Y);   // the frame
          if (!open) {
            const lu = two ? (ou < 0 ? ou + w / 2 - 2.5 : ou - 2.5) : ou + w / 2 - 2.5, lw = two ? w / 2 - 2.5 : w - 5;
            if (two && abs(ou) < 0.6) return B.tone(R.wood, 0.12, X, Y);
            const ring = hypot(ou - (two ? 0 : 0), v + 5) ; if (abs(ring - 1.8) < 0.6) return B.tone(R.metal, ring < 1.8 ? 0.4 : 0.72, X, Y);
            if (st === "locked" && abs(ou) < 1.6 && v > -d * 0.5 - 2 && v < -d * 0.5 + 1.5) return B.tone(R.metal, v < -d * 0.5 ? 0.7 : 0.4, X, Y);   // the padlocked hasp
            return lidTop(lu, v + d - 2.5, lw, d - 5, X, Y, B, false);
          }
          // open: steps down into the dark (each a stone tread, darker as it goes down / back)
          const depth = (v + d - 2.5) / (d - 5), step = floor((1 - depth) * 5);
          return B.tone(R.stone, max(0.04, 0.62 - step * 0.13 - (md((1 - depth) * 5, 1) < 0.18 ? 0.22 : 0)), X, Y);
        }
        if (!open) return null;
        if (!two && v < -d - 1 && abs(u) <= w / 2 - 1) return lidTop(u + w / 2 - 1, -v - d - 1, w - 2, d - 2, X, Y, B, true);   // the lid laid back, underside up
        if (two && abs(u) > w / 2 + 0.5 && abs(u) <= w + 0.5 - 1 && v >= -d + 1 && v <= -1) return lidTop(abs(u) - w / 2 - 0.5, v + d - 1, w / 2 - 1, d - 2, X, Y, B, true);
        return null;
      }, {});
    } });

  // ---- the bulkhead (storm-cellar) doors against a foundation wall: two sloped leaves (high at the wall, low at the front),
  // boards running down the slope, battens, strap hinges, a hasp and padlock; open: the leaves flung out flat to the sides,
  // stone steps going down. S (against a back / outside wall); params w, d (how far it stands out), rise
  piece("door_bulkhead", { label: "Bulkhead cellar doors (outside)", cat: "Structure/Doors", group: "Floor hatches", mount: "floor", kind: "hatch", rots: ["S"], states: ["closed", "open", "locked"], outside: true,
    regions: { wood: "bulkheadWood", trim: "hatchStone", metal: "hingeBlack", stone: "hatchStone" }, palettes: { weathered: { wood: "#94704e" }, red: { wood: "#a24e40" }, green: { wood: "#6e925e" }, grey: { wood: "#968e86" } },
    params: { w: { def: 32, min: 20, max: 48, step: 1 }, d: { def: 26, min: 16, max: 40, step: 1 }, rise: { def: 14, min: 6, max: 24, step: 1 } }, against: "wall",
    foot: (P) => ({ w: P.w + 4, d: P.d }), interact: { label: "Open the cellar doors", states: ["closed", "open"], lock: true },
    paint(ctx) {
      const { look, R, st, P } = ctx, w = P.w, d = P.d, zb = 4 + P.rise, zf = 4, open = st === "open", m = open ? w / 2 + 2 : 2;
      const W = w + 2 * m, H = d + zb + 2, B = K.buf(look, W, H), X0 = m, sy = (y, z) => H + y - z;   // model y −d…0 (front), z up
      const zAt = (y) => zf + (zb - zf) * (-y / d);
      B.mark();
      // the curb (stone): a low front face and the sides' tops
      B.rect(X0 - 2, sy(0, zf), X0 + w + 2, H, (x, y, X, Y, u, v) => B.tone(R.trim, v < 0.25 ? 0.84 : 0.5 + (B.three && hash(floor(x / 3), floor(y)) > 0.8 ? 0.1 : 0), X, Y));
      for (const sx of [X0 - 2, X0 + w]) B.poly([[sx, sy(-d, zb)], [sx + 2, sy(-d, zb)], [sx + 2, sy(0, zf)], [sx, sy(0, zf)]], (x, y, X, Y) => B.tone(R.trim, 0.72, X, Y));
      if (!open) {
        B.poly([[X0, sy(-d, zb)], [X0 + w, sy(-d, zb)], [X0 + w, sy(0, zf)], [X0, sy(0, zf)]], (x, y, X, Y) => {
          const u = x - X0, half = u < w / 2, lu = half ? u : u - w / 2, nb = 3, bi = floor(lu / (w / 2 / nb)), bu = lu - bi * (w / 2 / nb), t = (y - sy(-d, zb)) / (sy(0, zf) - sy(-d, zb));
          let a = 0.66 + (hash(bi + (half ? 0 : 9), 2) - 0.5) * 0.08; if (bu < 0.8) a = 0.84; if (bu > w / 2 / nb - 0.8) a = 0.3; if (abs(u - w / 2) < 0.6) a = 0.1;
          if (B.three && abs(sin(t * 9 + bi * 2) + sin(lu * 0.3)) < 0.12) a -= 0.26;
          for (const tt of [0.18, 0.78]) if (abs(t - tt) < 0.05) { const tu = half ? u : w - u; if (tu < w * 0.3) return B.tone(R.metal, abs(t - tt) < 0.02 ? 0.72 : 0.36, X, Y); }   // strap hinges at the outer edges
          return B.tone(R.wood, a, X, Y);
        });
        const hy = sy(-d * 0.45, zAt(-d * 0.45)); B.rect(X0 + w / 2 - 2, hy - 1, X0 + w / 2 + 2, hy + 1, B.T(R.metal, 0.6));   // the hasp
        if (st === "locked") { B.rect(X0 + w / 2 - 1.5, hy + 1, X0 + w / 2 + 1.5, hy + 4, (x, y, X, Y, u, v) => B.tone(R.metal, v < 0.3 ? 0.8 : 0.45, X, Y)); B.line(X0 + w / 2 - 1, hy + 1, X0 + w / 2 - 1, hy - 1, R.metal[1]); }
      } else {
        // the stairwell: stone steps going down under the slope into the dark
        B.poly([[X0, sy(-d, zb)], [X0 + w, sy(-d, zb)], [X0 + w, sy(0, zf)], [X0, sy(0, zf)]], (x, y, X, Y) => { const t = (y - sy(-d, zb)) / (sy(0, zf) - sy(-d, zb)), step = floor(t * 5); return B.tone(R.stone, max(0.05, 0.08 + step * 0.12 - (md(t * 5, 1) < 0.2 ? 0.1 : 0)), X, Y); });
        // the leaves flung out flat to either side, undersides up (battens and a brace)
        for (const side of [-1, 1]) {
          const lx0 = side < 0 ? X0 - 2 - w / 2 : X0 + w + 2, lx1 = lx0 + w / 2;
          B.poly([[lx0, sy(-d, 4)], [lx1, sy(-d, 4)], [lx1, sy(0, 1)], [lx0, sy(0, 1)]], (x, y, X, Y) => { const lu = x - lx0, t = (y - sy(-d, 4)) / (sy(0, 1) - sy(-d, 4)); if (abs(t - 0.2) < 0.05 || abs(t - 0.8) < 0.05) return B.tone(R.wood, 0.78, X, Y); if (abs((t - 0.2) / 0.6 - (side < 0 ? lu / (w / 2) : 1 - lu / (w / 2))) < 0.06 && t > 0.2 && t < 0.8) return B.tone(R.wood, 0.7, X, Y); const bu = md(lu, w / 6); return B.tone(R.wood, bu < 0.8 ? 0.6 : bu > w / 6 - 0.8 ? 0.2 : 0.46, X, Y); });
        }
      }
      B.out();
      return { c: B.canvas(), ax: B.P(X0 + w / 2), ay: B.P(H), solid: open ? null : { x0: -w / 2 - 2, y0: -d, x1: w / 2 + 2, y1: 0 } };
    } });

  // ================================================================================================ TRIMS (B.3)
  // Strips that run along a wall at a height (mount "tile", tile "x": 80 wide, repeating; meta.z: where they sit): the exact
  // moulding profile top to bottom, lit from above (the band materials wl_trim_* are the same profiles as repeating bands).
  const TRIM_REG = { trim: "trimWood" }, TRIM_PAL = { "dark wood": { trim: "#9e6c40" }, walnut: { trim: "#7c5236" }, cream: { trim: "#ece0c6" }, sage: { trim: "#9ebca8" }, "barn red": { trim: "#9e5c40" }, white: { trim: "#fff8ea" } };
  const STRIPS = [
    // name, label, z, rows (light per world px, top → bottom), feature(x, y, B, R, X, Y) → colour | undefined
    ["tr_baseboard_plain", "Baseboard, plain", 0, [0.86, 0.58, 0.56, 0.56, 0.3]],
    ["tr_baseboard_moulded", "Baseboard, moulded", 0, [0.9, 0.62, 0.28, 0.58, 0.56, 0.54, 0.24]],
    ["tr_baseboard_tall", "Baseboard, tall (Victorian)", 0, [0.9, 0.78, 0.3, 0.86, 0.58, 0.56, 0.56, 0.55, 0.54, 0.3, 0.84, 0.24]],
    ["tr_chair_rail", "Chair rail", 26, [0.9, 0.62, 0.3, 0.08]],
    ["tr_plate_rail", "Plate rail (a shelf for plates)", 40, [0.92, 0.84, 0.56, 0.08, 0.3, 0.58, 0.28], (x, y) => (y >= 4 && md(floor(x), 20) === 10 ? 0.26 : null)],
    ["tr_picture_rail", "Picture rail (with hooks)", 52, [0.9, 0.6, 0.3, 0.08, -1, -1], (x, y) => (y >= 3 && abs(md(x, 40) - 20) < 1 ? (y < 5 ? 0.3 : 0.6) : null), { hook: true }],
    ["tr_crown_cove", "Crown moulding, cove", 59, [0.3, 0.24, 0.3, 0.56, 0.6, 0.86]],
    ["tr_crown_dentil", "Crown moulding, dentil (town)", 58, [0.9, 0.56, 0.3, 0.58, 0.58, 0.86, 0.3], (x, y) => (y >= 3 && y < 6 ? (md(floor(x), 3) === 2 ? 0.24 : md(floor(x), 3) === 0 ? 0.78 : 0.58) : null)],
    ["tr_wainscot_cap_flat", "Wainscot cap, flat", 24, [0.92, 0.84, 0.3]],
    ["tr_wainscot_cap_moulded", "Wainscot cap, moulded", 24, [0.92, 0.6, 0.28, 0.86, 0.26]],
  ];
  for (const [name, label, z, rows, feat, o] of STRIPS) {
    piece(name, { label, cat: "Structure/Trims", group: "Trims", mount: "tile", tile: "x", unit: 16, kind: "trim", rots: ["S"], regions: Object.assign({}, TRIM_REG, o && o.hook ? { metal: "rodBrass" } : {}), palettes: TRIM_PAL, params: {}, z,
      paint(ctx) {
        const { look, R } = ctx, h = rows.length, B = K.buf(look, 80, h, { tile: true });
        B.rect(0, 0, 80, h, (x, y, X, Y) => {
          const f = feat ? feat(x, y) : null, ri = clamp(floor(y), 0, h - 1);
          if (f != null) return o && o.hook && y >= 3 ? B.tone(R.metal || R.trim, f, X, Y) : B.tone(R.trim, f, X, Y);
          const a = rows[ri]; if (a < 0) return null;
          return B.tone(R.trim, a + (B.three && a > 0.5 && a < 0.7 && sin(x * 0.23 + ri * 1.7) > 0.95 ? -0.26 : 0), X, Y);
        });
        return { c: B.canvas(), ax: 0, ay: 0, tile: "x" };
      } });
  }
  // casings round an opening (doors and windows): plain, the farmhouse peaked head, fluted with corner rosettes and plinths.
  // params w, h: the opening; anchor: its bottom middle; the opening itself is left clear
  for (const [name, label, style] of [["tr_casing_plain", "Casing, plain", "plain"], ["tr_casing_peaked", "Casing, farmhouse peaked head", "peaked"], ["tr_casing_fluted", "Casing, fluted with rosettes", "fluted"]]) {
    piece(name, { label, cat: "Structure/Trims", group: "Casings", mount: "wall", kind: "casing", rots: ["S"], regions: style === "fluted" ? { trim: "trimPaint", detail: "newelOak" } : { trim: "trimWood" }, palettes: TRIM_PAL, z: 0,
      params: { w: { def: 24, min: 8, max: 80, step: 1 }, h: { def: 55, min: 8, max: 80, step: 1 } }, against: "wall",
      paint(ctx) {
        const { look, R, P } = ctx, w = P.w, h = P.h, cw = style === "fluted" ? 5 : 4, top = style === "peaked" ? 11 : style === "fluted" ? 7 : 5, W = w + cw * 2 + 2, H = h + top, B = K.buf(look, W, H), x0 = cw + 1;
        B.mark();
        for (const xa of [1, x0 + w]) B.rect(xa, top, xa + cw, H, (x, y, X, Y, u, v) => { if (style === "fluted") { if (y > H - 6) return B.tone(R.trim, v > 0.96 ? 0.3 : u < 0.2 ? 0.84 : 0.56, X, Y); const fl = md((x - xa) * 1.2, 2); return B.tone(R.trim, u < 0.15 ? 0.84 : fl < 0.7 ? 0.3 : 0.6, X, Y); } return B.tone(R.trim, u < 0.3 ? 0.84 : u > 0.75 ? 0.3 : 0.58, X, Y); });
        if (style === "peaked") {
          B.board(0, top - 5, W, top, R.trim, { a: 0.58, seed: 3, knots: false });
          B.poly([[0, top - 5], [W / 2, 0], [W, top - 5]], (x, y, X, Y) => B.tone(R.trim, x < W / 2 ? 0.66 : 0.5, X, Y));
          B.line(0, top - 5, W / 2, 0, R.trim[0]); B.line(W / 2, 0, W, top - 5, R.trim[1]); B.rect(0, top - 5, W, top - 4, B.T(R.trim, 0.86));
        } else if (style === "fluted") {
          B.board(cw + 1, 1, W - cw - 1, top, R.trim, { a: 0.58, seed: 5, knots: false }); B.rect(cw + 1, top - 1, W - cw - 1, top, B.T(R.trim, 0.3));
          for (const xa of [0, W - cw - 1]) { B.rect(xa, 0, xa + cw + 1, top, (x, y, X, Y, u, v) => B.tone(R.trim, u < 0.15 || v < 0.15 ? 0.86 : u > 0.85 || v > 0.85 ? 0.3 : 0.58, X, Y)); B.ell(xa + (cw + 1) / 2, top / 2, cw * 0.32, cw * 0.32, (x, y, X, Y, u, v) => B.tone(R.detail, hypot(u, v) < 0.45 ? 0.82 : 0.4 - u * 0.15 - v * 0.15, X, Y)); }
        } else { B.board(0, 0, W, top, R.trim, { a: 0.58, seed: 7, knots: false }); B.rect(0, 0, W, 1, B.T(R.trim, 0.86)); B.rect(0, top - 1, W, top, B.T(R.trim, 0.3)); }
        B.out();
        return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), opening: { w, h } };
      } });
  }

  // ================================================================================================ NEWELS, BALUSTERS, RAILS
  // free-standing turned or square parts: round ones look the same from every side (symmetry round: one view serves all 8);
  // square and flat ones are painted at any of the 8 yaws
  function solidBuf(look, fw, fd, zt, m) { const B = K.buf(look, fw + 2 * m, fd + zt + 2 * m), ox = m + fw / 2, oy = m + zt + fd / 2; return { B, ox, oy, out: () => ({ c: B.canvas(), ax: B.P(ox), ay: B.P(oy + fd / 2), solid: { x0: -fw / 2, y0: -fd, x1: fw / 2, y1: 0 } }) }; }
  const turnedProfile = (h, kind) => (z) => {   // a turned profile: base block, vase, collar, a ball / acorn top (radius at height z)
    const t = z / h;
    if (kind === "newel") return t < 0.1 ? 3 : t < 0.14 ? 2.6 : t < 0.62 ? 2.1 + sin((t - 0.14) / 0.48 * PI) * 0.6 : t < 0.68 ? 2.8 : t < 0.74 ? 2.2 : t < 0.8 ? 3.1 : t < 0.86 ? 1.6 : t < 1 ? 2.4 * sqrt(max(0, 1 - ((t - 0.93) / 0.07) ** 2)) : 0;
    if (kind === "carved") return t < 0.08 ? 3.4 : t < 0.12 ? 2.8 : t < 0.55 ? 2.6 + (md(t * 40, 1) < 0.3 ? 0.4 : 0) : t < 0.6 ? 3.2 : t < 0.66 ? 2.3 : t < 0.78 ? 2.4 + sin((t - 0.66) / 0.12 * PI) * 0.9 : t < 0.82 ? 3.3 : t < 0.86 ? 1.4 : t <= 1 ? 1.4 + sin((t - 0.86) / 0.14 * PI) * 1.4 : 0;
    if (kind === "baluster") return t < 0.1 ? 1.4 : t < 0.14 ? 1.1 : t < 0.5 ? 0.8 + sin((t - 0.14) / 0.36 * PI) * 0.6 : t < 0.56 ? 1.3 : t < 0.9 ? 0.75 : t <= 1 ? 1.3 : 0;
    return 1;
  };
  const NEWEL_PAL = { oak: { wood: "#b07c48" }, walnut: { wood: "#805436" }, cherry: { wood: "#ae6446" }, "painted white": { wood: "#ece2cc" }, pine: { wood: "#d4a670" } };
  const POSTS = [
    // name, label, kind, h, round?, regions
    ["tr_newel_square", "Newel post, square capped", "square", 36, false, { wood: "newelOak", trim: "railWalnut" }, "Newels"],
    ["tr_newel_turned", "Newel post, turned", "newel", 36, true, { wood: "newelOak" }, "Newels"],
    ["tr_newel_carved", "Newel post, carved (Victorian, town)", "carved", 38, true, { wood: "railWalnut" }, "Newels"],
    ["tr_newel_log", "Newel post, rustic log", "log", 36, true, { wood: "stickBark", trim: "postHewn" }, "Newels"],
    ["tr_baluster_turned", "Baluster, turned", "baluster", 28, true, { wood: "newelOak" }, "Balusters"],
    ["tr_baluster_square", "Baluster, square", "sqbal", 28, false, { wood: "newelOak" }, "Balusters"],
    ["tr_baluster_flat", "Baluster, flat-sawn cut-out", "flat", 28, false, { wood: "doorPine" }, "Balusters"],
    ["tr_baluster_iron", "Baluster, wrought iron", "iron", 28, true, { metal: "balusterIron" }, "Balusters"],
    ["tr_baluster_stick", "Baluster, rustic stick", "stick", 28, true, { wood: "stickBark" }, "Balusters"],
    ["tr_post_hewn", "Post, hewn timber", "hewn", 64, false, { wood: "postHewn" }, "Posts and beams"],
    ["tr_post_turned", "Post, turned (porch)", "turnedPost", 64, true, { wood: "trimPaint" }, "Posts and beams"],
  ];
  for (const [name, label, kind, h0, round0, regions, group] of POSTS) {
    piece(name, { label, cat: "Structure/Railings and posts", group, mount: "floor", kind: "post", rots: round0 ? ["S"] : ROTS8.slice(), symmetry: round0 ? "round" : "none", regions, palettes: kind === "iron" ? { iron: { metal: "#565464" }, "painted black": { metal: "#3c3a48" } } : NEWEL_PAL,
      params: { h: { def: h0, min: round(h0 * 0.5), max: round(h0 * 2), step: 1 } }, foot: () => ({ w: kind === "hewn" ? 6 : kind.includes("bal") || kind === "flat" || kind === "iron" || kind === "stick" ? 3 : 6, d: kind === "hewn" ? 6 : kind.includes("bal") || kind === "flat" || kind === "iron" || kind === "stick" ? 3 : 6 }),
      paint(ctx) {
        const { look, R, P, rot } = ctx, h = P.h, t = turn(rot);
        if (kind === "square" || kind === "sqbal" || kind === "hewn") {
          const s = kind === "sqbal" ? 1.8 : kind === "hewn" ? 6 : 5, cap = kind === "square" ? 7 : 0, fw = abs(s * t.c) + abs(s * t.s), fwc = abs(cap * t.c) + abs(cap * t.s), m = 2 + max(0, (fwc - fw) / 2);
          const sb = solidBuf(look, fw, fw, h + 4, m), B = sb.B;
          B.mark();
          if (kind === "square") { box(B, sb.ox, sb.oy, t, [-3, 3, -3, 3, 0, 3], R.wood, { seed: 1 }); box(B, sb.ox, sb.oy, t, [-2.5, 2.5, -2.5, 2.5, 3, h - 6], R.wood, { seed: 2 }); box(B, sb.ox, sb.oy, t, [-3.5, 3.5, -3.5, 3.5, h - 6, h - 3], R.trim, { seed: 3 }); box(B, sb.ox, sb.oy, t, [-1.5, 1.5, -1.5, 1.5, h - 3, h - 1], R.trim, { seed: 4 }); B.ell(sb.ox, sb.oy - h - 0.5, 1.6, 1.6, B.sh(R.trim, 0.6)); }
          else box(B, sb.ox, sb.oy, t, [-s / 2, s / 2, -s / 2, s / 2, 0, h], R.wood, { seed: 5, lines: kind === "hewn" ? 0 : 0 });
          if (kind === "hewn" && B.three) B.rect(0, 0, 999, 999, (x, y, X, Y) => { const c = B.get(X, Y); if (!c) return null; return hash(floor(x), floor(y / 3)) > 0.93 ? B.tone(R.wood, 0.26, X, Y) : c; });
          B.out();
          return sb.out();
        }
        if (kind === "flat") {   // a board with a cut-out profile, seen square-on from S / N, edge-on from E / W
          const fwid = 5 * max(0.22, abs(t.c)), sb = solidBuf(look, max(1.5, fwid), 2, h + 2, 2), B = sb.B;
          B.mark();
          B.rect(sb.ox - fwid / 2, sb.oy - h, sb.ox + fwid / 2, sb.oy, (x, y, X, Y, u, v) => { const z = (sb.oy - y) / h, cut = 2.5 * (z > 0.2 && z < 0.8 ? 0.45 + 0.35 * abs(sin((z - 0.2) / 0.6 * PI * 2)) : 1), du = abs(u - 0.5) * 5; if (du > cut) return null; if (abs(z - 0.5) < 0.05 && du < 0.9) return null; return B.tone(R.wood, abs(t.c) < 0.3 ? 0.4 : u < 0.2 ? 0.82 : u > 0.8 ? 0.32 : 0.58, X, Y); });
          B.out();
          return sb.out();
        }
        const rmax = kind === "turnedPost" ? 3.4 : kind === "log" ? 3.2 : kind === "iron" ? 1 : kind === "stick" ? 1.4 : kind === "baluster" ? 1.4 : 3.4, sb = solidBuf(look, rmax * 2, rmax * 2, h + 2, 2), B = sb.B;
        B.mark();
        if (kind === "log") { lathe(B, sb.ox, sb.oy, 0, h, (z) => 2.8 + sin(z * 0.4) * 0.15, R.wood, { tex: (z, u) => (B.three && md(floor(z * 1.3 + u * 3), 5) === 0 ? -0.26 : 0) }); B.ell(sb.ox, sb.oy - h, 2.8, 2.8, (x, y, X, Y, u, v) => B.tone(R.trim, md(floor(hypot(u, v) * 4), 2) ? 0.8 : 0.58, X, Y)); for (const zz of [h * 0.3, h * 0.7]) B.ell(sb.ox - 1, sb.oy - zz, 0.7, 0.7, R.wood[3]); }
        else if (kind === "iron") { lathe(B, sb.ox, sb.oy, 0, h, (z) => (abs(z - h * 0.5) < 2.5 ? 1 - abs(z - h * 0.5) / 5 : 0.55), R.metal, { min: 0.5 }); for (const zz of [h * 0.35, h * 0.65]) B.ell(sb.ox, sb.oy - zz, 1.1, 0.6, B.sh(R.metal, 0.6)); }
        else if (kind === "stick") lathe(B, sb.ox, sb.oy, 0, h, (z) => 0.9 + sin(z * 0.7) * 0.15 + (abs(z - h * 0.4) < 0.8 ? 0.4 : 0), R.wood, { tex: (z, u) => (B.three && md(floor(z * 2), 7) === 0 ? -0.26 : 0) });
        else if (kind === "turnedPost") lathe(B, sb.ox, sb.oy, 0, h, (z) => { const tt = z / h; return tt < 0.06 ? 3.4 : tt < 0.09 ? 2.8 : tt < 0.85 ? 2.2 + (abs(tt - 0.3) < 0.03 || abs(tt - 0.7) < 0.03 ? 0.6 : 0) : tt < 0.9 ? 2.9 : 3.4; }, R.wood);
        else lathe(B, sb.ox, sb.oy, 0, h, turnedProfile(h, kind === "baluster" ? "baluster" : kind), R.wood);
        B.out();
        return sb.out();
      } });
  }
  // handrails: a rail of any length at any yaw (round: a lit top and a rolled underside; moulded: a flat top with a bead)
  for (const [name, label, mould] of [["tr_handrail_round", "Handrail, round", false], ["tr_handrail_moulded", "Handrail, moulded", true]]) {
    piece(name, { label, cat: "Structure/Railings and posts", group: "Handrails", mount: "floor", kind: "rail", rots: ROTS8.slice(), regions: { wood: "railWalnut" }, palettes: NEWEL_PAL,
      params: { len: { def: 40, min: 6, max: 200, step: 1 }, z: { def: 30, min: 10, max: 60, step: 1 } }, foot: (P) => ({ w: P.len, d: 3 }),
      paint(ctx) {
        const { look, R, P, rot } = ctx, t = turn(rot), L = P.len, fw = abs(L * t.c) + abs(3 * t.s), fd = abs(L * t.s) + abs(3 * t.c), sb = solidBuf(look, fw, fd, P.z + 3, 2), B = sb.B;
        B.mark();
        box(B, sb.ox, sb.oy, t, [-L / 2, L / 2, -1.5, 1.5, P.z, P.z + (mould ? 3 : 2.5)], R.wood, { seed: 3, topA: 0.8, side: mould ? 0.54 : 0.48 });
        if (mould) { const a = t.f(-L / 2, -0.3), b = t.f(L / 2, -0.3); B.line(sb.ox + a[0], sb.oy + a[1] - P.z - 3, sb.ox + b[0], sb.oy + b[1] - P.z - 3, R.wood[2]); }
        B.out();
        const o = sb.out(); o.solid = null; return o;
      } });
  }
  // beams and braces: a free beam at any yaw (overhead), the exposed-joist and summer-beam strips (the ceiling's edge, as
  // the kit's beam_overhead), a knee brace on a wall
  piece("tr_beam", { label: "Beam (any length, any way)", cat: "Structure/Ceilings and beams", group: "Posts and beams", mount: "overhead", kind: "beam", rots: ROTS8.slice(), regions: { wood: "beamOak" }, palettes: { oak: { wood: "#93633c" }, "dark oak": { wood: "#5e4030" }, pine: { wood: "#c49058" } },
    params: { len: { def: 80, min: 8, max: 320, step: 1 }, size: { def: 6, min: 3, max: 14, step: 1 } }, z: 62, foot: (P) => ({ w: P.len, d: P.size }),
    paint(ctx) {
      const { look, R, P, rot } = ctx, t = turn(rot), L = P.len, s = P.size, fw = abs(L * t.c) + abs(s * t.s), fd = abs(L * t.s) + abs(s * t.c), sb = solidBuf(look, fw, fd, s, 1), B = sb.B;
      B.mark(); box(B, sb.ox, sb.oy, t, [-L / 2, L / 2, -s / 2, s / 2, 0, s], R.wood, { seed: 4, side: 0.5, topA: 0.8 });
      if (B.three) for (let i = -L / 2 + 6; i < L / 2; i += 24) { const p = t.f(i, 0); B.set(sb.ox + p[0], sb.oy + p[1] - s, R.wood[3]); }   // the oak pegs
      B.out(); const o = sb.out(); o.solid = null; return o;
    } });
  for (const [name, label, h, draw] of [
    ["tr_beam_joists", "Exposed joists (ceiling strip)", 10, (x, y, B, R, X, Y) => { const u = md(x, 16); if (u < 6) return B.tone(R.wood, y > 8.5 ? 0.3 : u < 1 ? 0.8 : u > 5 ? 0.26 : 0.56, X, Y); return B.tone(R.wood, y < 2 ? 0.04 : y > 8 ? 0.22 : 0.07, X, Y); }],
    ["tr_beam_summer", "Summer beam (ceiling strip)", 14, (x, y, B, R, X, Y) => { if (y < 1.2 || y > 12.8) return B.tone(R.wood, y < 1.2 ? 0.82 : 0.26, X, Y); if (y < 2.4 || y > 11.6) return B.tone(R.wood, y < 2.4 ? 0.66 : 0.32, X, Y); if (B.three && md(floor(x), 40) === 20 && abs(y - 7) < 1) return R.wood[3]; return B.tone(R.wood, 0.5 + (B.three && abs(sin(x * 0.23 + y * 1.7) + sin(x * 0.07 + y)) < 0.14 ? -0.24 : 0), X, Y); }],
  ]) piece(name, { label, cat: "Structure/Ceilings and beams", group: "Posts and beams", mount: "tile", tile: "x", unit: 16, kind: "beam", rots: ["S"], regions: { wood: "beamOak" }, palettes: { oak: { wood: "#93633c" }, "dark oak": { wood: "#5e4030" }, pine: { wood: "#c49058" } }, params: {}, z: 64,
    paint(ctx) { const { look, R } = ctx, B = K.buf(look, 80, h, { tile: true }); B.rect(0, 0, 80, h, (x, y, X, Y) => draw(x, y, B, R, X, Y)); return { c: B.canvas(), ax: 0, ay: 0, tile: "x" }; } });
  piece("tr_knee_brace", { label: "Knee brace (post to beam)", cat: "Structure/Ceilings and beams", group: "Posts and beams", mount: "wall", kind: "beam", rots: ["S", "E", "W"], regions: { wood: "beamOak" }, palettes: { oak: { wood: "#93633c" }, "dark oak": { wood: "#5e4030" } },
    params: { size: { def: 16, min: 8, max: 32, step: 1 } }, z: 44, against: "wall",
    paint(ctx) {
      const { look, R, P, rot } = ctx, s = P.size, B = K.buf(look, s + 2, s + 2), flip = rot === "W";
      B.mark();
      B.poly(flip ? [[s + 1, 1], [s + 1, 5], [5, s + 1], [1, s + 1]] : [[1, 1], [5, 1], [s + 1, s - 3], [s + 1, s + 1]], (x, y, X, Y) => B.tone(R.wood, 0.56 + (B.three && abs(sin((x + y) * 0.3) + sin((x - y) * 0.11)) < 0.12 ? -0.24 : 0), X, Y));
      B.line(flip ? s + 1 : 1, 1, flip ? 1 : s + 1, s + 1, R.wood[0]);
      B.out();
      return { c: B.canvas(), ax: B.P(flip ? s + 1 : 1), ay: B.P(s + 1) };
    } });

  /*@@PARTS@@*/

  // ---------------------------------------------------------------------------------------------- register
  // meta for the registry (furniture-library.md contract + registry v2): regions as the standard names with their default
  // ramps, presets as palettes, params with their ranges, 8 rotations where the piece turns
  function regionsOf(pc, look) {
    const out = {}, LAB = { field: "Field", border: "Border", pattern: "Pattern", pattern2: "Pattern 2", fringe: "Fringe" };
    for (const [reg, key] of Object.entries(pc.regions || {})) { const r = (look.pal && look.pal[key]) || RAMPS[key] || (K && K.MAT[key]); if (!r) continue; out[reg] = { label: LAB[reg] || reg.charAt(0).toUpperCase() + reg.slice(1).replace(/(\d)$/, " $1"), std: reg.replace(/\d+$/, ""), from: [key], primary: key, base: { [key]: r }, default: r, glow: false }; }
    return out;
  }
  function metaOf(name, look) {
    const pc = PIECES[name], P0 = paramsOf(pc, null);
    // (the editor's library files structure parts under "Structure" by group: openings, trims and railings go there; curtains
    // join the windows)
    const grp = ["door", "hatch", "casing", "post", "rail", "beam"].includes(pc.kind) ? "Building" : pc.kind === "curtain" ? "Windows" : pc.group || "Library: " + pc.cat;
    const m = { cat: pc.cat, group: grp, sub: pc.group, label: pc.label, name: pc.label, rots: pc.rots.slice(), states: pc.states.slice(), mount: pc.mount, era: pc.era, lib: "w2b", against: pc.against || (pc.mount === "wall" ? "wall" : "free"),
      caps: { scale: "model", pal: true, params: Object.keys(pc.params).length > 0 }, params: pc.params, palettes: pc.palettes };
    for (const k of ["z", "symmetry", "interact", "layer", "fit", "outside", "kind", "quiltPattern", "rugType", "tile", "unit", "opening", "attach", "anim", "occluder"]) if (pc[k] != null) m[k] = pc[k];
    if (pc.foot) m.foot = pc.foot(P0); else if (P0.w != null && pc.mount === "flat") m.foot = { w: P0.w, d: P0.d ?? P0.w };
    if (pc.mount === "flat") m.solid = null;
    let reg = null; Object.defineProperty(m, "regions", { configurable: true, enumerable: false, get() { return reg || (reg = regionsOf(pc, look)); } });
    return m;
  }
  SL.metaOf = metaOf;
  // (the painters' parts, for later structure files: art3d/lib-openings3d.js draws more doors, windows and openings with them)
  SL.kit = { LEAF, doorFace, doorSide, glass, view, beyond, rail, muntins, casing, post2, knob, strapHinge, winBox, PANES, WIN_REG, WIN_PAL, DOOR_REG, DOOR_PAL, DOOR_PARAMS, box, lathe, flat, turn, hash, md, K: () => K };
  SL.registerAll = function (style, look) {
    const I = V.Interior; if (!I || !I.register || !installRamps()) return false;
    for (const name of Object.keys(PIECES)) I.register(style, name, (st, sty, rot, po) => paint(name, st, rot || "S", look, po), metaOf(name, look));
    // (the map editor's recipe adapter: rot S at the default size, recoloured / scaled through the look it hands in)
    if (I.recipes) for (const name of Object.keys(PIECES)) if (!I.recipes[name]) I.recipes[name] = { name, meta: { w: 1, h: 1, ax: 0, ay: 0, states: PIECES[name].states, group: "Library: " + PIECES[name].cat, label: PIECES[name].label, lib: "w2b" }, paint: (B, st) => paint(name, st, "S", B.look, null) || {} };
    return true;
  };
  SL.ready = false;
  function boot3() { if (!installRamps()) return false; SL.registerAll("3d", K.LOOK3); SL.ready = true; if (SL._later) for (const f of SL._later.splice(0)) f(); return true; }
  if (root.document && !boot3()) { const t0 = Date.now(); const tick = () => { if (!boot3() && Date.now() - t0 < 20000) setTimeout(tick, 50); }; setTimeout(tick, 0); }
})(typeof window !== "undefined" ? window : globalThis);
