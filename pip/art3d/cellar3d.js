// The cellar under the farmhouse (tools/cellar.md): every piece of its pixel art, in the 3D style's look here and the 2D
// style's through art2d/cellar2d.js — ONE set of painters run through the interior kit's two looks (art3d/interior3d.js,
// Village.Interior.kit: 3D 4-tone ramps with a checker dither where tones meet, 1 px ink; 2D flat snapped tones ×0.6),
// so both styles put every stone, jar and hoop in the same place and the T switch swaps them in place.
//
// The pieces are built as little models (boxes and upright cylinders in world px: x across, y depth toward the camera,
// z up; projected the way the house is drawn: screen = (x, y − z)) and turned for any rotation (tools/furniture-library.md:
// rot = the way the FRONT faces: "S" to the camera, "E" screen-right, "N" away, "W" screen-left; the four are four
// drawings — the S view shows the front, N the back, E / W the true sides), anchored at the middle of the footprint's
// front edge on the floor. Round things (barrels, crocks) are the same from every side: rots ["S"].
//   Village.Interior.get(style, name, state, rot) → { c, ax, ay, w, h, solid (this rot, world px from the anchor), … meta }
//   Village.CellarArt = { DEFS, paint(name, state, rot, look), registerStyle(style, look), ready }
// Names: floor_cellar, wall_cellar, front_stub_cellar, wall_cap_cellar, wall_end_cellar (the building); cellar_trapdoor, cellar_hatch_under (its underside, not drawn)
// (the hall floor's hatch: closed / open), cellar_steps; root_bin (potato | carrot | turnip | onion, each also _low),
// preserve_shelf (full / low), cellar_barrel (apples: full / low), pickle_crock, cider_barrel, canning_table,
// cellar_hangings, cellar_post, lantern_post (out / lit / empty), lantern_held, sea_chest_old, old_tools, crates, cobweb
// (left / right), loose_stone (still / rattle), iron_door (locked / glint).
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

  const CA = V.CellarArt = V.CellarArt || {};
  const PI = Math.PI, sin = Math.sin, cos = Math.cos, abs = Math.abs, floor = Math.floor;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  function rng(seed) { let s = (Math.abs(Math.floor(seed)) * 9301 + 49297) % 233280 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  // ---------------------------------------------------------------------------------------------- the cellar's ramps
  // [light, base, shadow, deep]; the rest come from the kit's MAT (beam, pine, wood, iron, blackIron, brass, soot…)
  const EXTRA = {
    earth: ["#9a8068", "#7a6450", "#5c4a3c", "#3e3229"], cstone: ["#b4ab98", "#8f877a", "#6c665c", "#4a4640"], cmortar: "#5a544a",
    barn: ["#b49a7c", "#8e7658", "#6a563e", "#46382a"], oakB: ["#c08a52", "#9a6a3a", "#744c28", "#4c301a"],
    straw: ["#f2dc94", "#d6b86a", "#aa8a46", "#74602e"], potato: ["#e6c690", "#c8a06a", "#9a7446", "#664c2c"],
    carrot: ["#ffb466", "#f28a32", "#c2621e", "#843c14"], greens: ["#a8dc78", "#76b44c", "#548a38", "#365e26"],
    turnip: ["#fff4f8", "#ead6e4", "#b890ae", "#7c5070"], turnipTop: ["#dc80c0", "#b05894", "#80386c", "#522244"],
    onion: ["#fae0a6", "#e2b474", "#b48044", "#785226"], apple: ["#ff8a8a", "#e2475a", "#b8303e", "#7a1e2a"], appleG: ["#d8f08a", "#a8d058", "#78a43c", "#4e7228"],
    jam: ["#ff7888", "#d83a50", "#a02436", "#68141e"], peach: ["#ffd68e", "#f2a452", "#c2762c", "#824c18"], beet: ["#e070a6", "#ac3474", "#7a2052", "#4c1032"],
    bean: ["#bce484", "#8cbc54", "#62903a", "#3e6026"], pickleG: ["#c8d880", "#98ac4e", "#6c8034", "#465620"],
    glass: ["#f0fafc", "#c6e0e8", "#92b2be", "#60808c"], zinc: ["#e4e8ee", "#b8bec8", "#8a909c", "#5c606c"],
    enamel: ["#aecdf4", "#6e9cdc", "#4c72b2", "#304c82"], ware: ["#f0e8d0", "#d6c8a6", "#ac9c7c", "#7a6c50"], wareBlue: ["#94b0e0", "#6080c0", "#425c98", "#2a3e6a"],
    tin: ["#e0e4ec", "#b0b6c4", "#828898", "#545864"], sacking: ["#ece0bc", "#cebe94", "#a4926a", "#706246"],
    ham: ["#dc9474", "#ba6c4c", "#8c4c34", "#5c2e1e"], pepper: ["#ff7058", "#da3c2c", "#a2261e", "#6a1612"],
    rope: ["#e4cc94", "#c4a86a", "#967a4c", "#60502e"], leather: ["#b47c52", "#8e5a36", "#663e24", "#402616"],
    navy: ["#7a8aa8", "#56668a", "#3c4866", "#262e44"], rust: ["#cc7c52", "#9e5436", "#743a24", "#4c2418"],
    amber: ["#fff2b8", "#ffcc58", "#e68e22", "#a05412"], frost: ["#f4f8ff", "#d4e2f4", "#a8bcd8", "#7890b0"], web: "#dfe6ee",
  };
  const PRODUCE = { potato: "potato", carrot: "carrot", turnip: "turnip", onion: "onion" };

  function start() {
    const K = I.kit; if (!K || CA.ready) return Boolean(CA.ready);
    const { buf, LOOK3 } = K;
    const POST = K.post, BALL = K.ball;

    // ---------------------------------------------------------------------------------------------- models
    // A model is a list of prims in LOCAL px (the footprint x −w/2 … w/2, y −d … 0, the front at y = 0, z up):
    //   { t: "box", x0, x1, y0, y1, z0, z1, R, wood (board grain), faceV (vertical boards on the face), topA, faceA,
    //     topFill, faceFill, deco(B, f) (paint on its faces: f.side "front" | "back" | "left" | "right" = which one we
    //     see; f.x(u) u 0 … 1 along that side as seen; f.y(z); f.top [y0, y1] the top's rows; f.X0, f.X1), ink }
    //   { t: "cyl", x, y (the centre), r, z0, z1, R, bulge, staves, hoops: [z…], hoopR, sq (top squash), top(B, cx, cy, rx, ry), ink }
    //   { t: "fn", x, y, z, draw(B, pt) } (anything; pt(lx, ly, z) → [screen x, screen y] in the buffer)
    // Painted back to front (by the centre's depth after turning, things higher up a little later), each with its own ink.
    const ROT = { S: (x, y) => [x, y], N: (x, y) => [-x, -y], E: (x, y) => [y, -x], W: (x, y) => [-y, x] };
    const SIDE = { S: "front", N: "back", E: "left", W: "right" };
    function frame(rot, w, d) {
      // (P5) the diagonals: the registry v2's turn about the footprint's middle
      if (!ROT[rot] && I.turn) { const t = I.turn(rot), FT = I.footAt({ w, d }, rot); return { hx: FT.w / 2, hy: FT.d / 2, Wp: (lx, ly) => { const p = t.f(lx, ly + d / 2); return [p[0], p[1] - FT.d / 2]; }, fw: FT.w, fd: FT.d, w, d, t, diag: true }; }
      const turned = rot === "E" || rot === "W", hx = turned ? d / 2 : w / 2, hy = turned ? w / 2 : d / 2;
      const Wp = (lx, ly) => { const [a, b] = ROT[rot](lx, ly + d / 2); return [a, b - hy]; };
      return { hx, hy, Wp, fw: hx * 2, fd: hy * 2, w, d };
    }
    // the canvas for a model: its turned footprint plus its height, the anchor at the footprint's front middle
    function modelBuf(look, rot, w, d, h, pad = 3) {
      const F = frame(rot, w, d), W = F.fw + pad * 2, H = F.fd + h + pad * 2;
      const B = buf(look, W, H), AX = W / 2, AY = H - pad;
      return { B, F, AX, AY };
    }
    function paintModel(B, F, AX, AY, rot, prims) {
      const M = B.M, side = SIDE[rot] || SIDE[I.nearestRot ? I.nearestRot(rot, ["S", "E", "N", "W"]) : "S"], flip = rot === "N" || rot === "W";
      const pt = (lx, ly, z = 0) => { const [a, b] = F.Wp(lx, ly); return [AX + a, AY + b - z]; };
      const list = prims.filter(Boolean).map((p) => {
        let cy;
        if (p.t === "box") cy = (F.Wp(p.x0, p.y0)[1] + F.Wp(p.x1, p.y1)[1]) / 2;
        else cy = F.Wp(p.x, p.y)[1] + (p.t === "cyl" ? p.r * (p.sq ?? 0.5) * 0.5 : 0);
        return { p, key: cy + (p.z0 ?? p.z ?? 0) * 0.55 + (p.k ?? 0) };
      }).sort((a, b) => a.key - b.key);
      for (const { p } of list) {
        const ink = p.ink === "3d" ? B.three : p.ink !== false;
        if (ink) B.mark();
        if (p.t === "box") (F.diag ? drawBoxDiag(B, p, F, AX, AY) : drawBox(B, M, p, pt, F, side, flip, AX, AY));
        else if (p.t === "cyl") drawCyl(B, M, p, pt);
        else p.draw(B, pt);
        if (ink) B.out(p.inkC);
      }
      return pt;
    }
    function drawBox(B, M, p, pt, F, side, flip, AX, AY) {
      const [ax, ay] = F.Wp(p.x0, p.y0), [bx, by] = F.Wp(p.x1, p.y1);
      const X0 = AX + Math.min(ax, bx), X1 = AX + Math.max(ax, bx), Y0 = AY + Math.min(ay, by), Y1 = AY + Math.max(ay, by);
      const topY0 = Y0 - p.z1, topY1 = Y1 - p.z1, fy0 = Y1 - p.z1, fy1 = Y1 - p.z0;
      const vTop = (abs(bx - ax) < abs(by - ay)) !== Boolean(p.topV);   // (the boards run the long way)
      if (p.top !== false && topY1 > topY0) {
        if (p.topFill) B.rect(X0, topY0, X1, topY1, p.topFill);
        else if (p.wood) B.board(X0, topY0, X1, topY1, p.R, { a: p.topA ?? 0.78, seed: p.seed ?? 3, bevel: false, vert: vTop, knots: false });
        else B.rect(X0, topY0, X1, topY1, B.T(p.R, p.topA ?? 0.8));
      }
      if (fy1 > fy0) {
        if (p.faceFill) B.rect(X0, fy0, X1, fy1, p.faceFill);
        else if (p.wood) B.board(X0, fy0, X1, fy1, p.R, { a: p.faceA ?? 0.5, seed: (p.seed ?? 3) + 7, bevel: false, vert: Boolean(p.faceV), knots: false });
        else B.rect(X0, fy0, X1, fy1, (x, y, X, Y, u) => B.tone(p.R, (p.faceA ?? 0.5) - u * 0.1, X, Y));
        if (p.top !== false && fy1 - fy0 > 1.2) B.rect(X0, fy0, X1, fy0 + Math.min(1, (fy1 - fy0) / 3), B.T(p.R, 0.92));   // (the lit edge where top meets face)
      }
      if (p.deco) p.deco(B, { side, flip, X0, X1, top: [topY0, topY1], face: [fy0, fy1], x: (u) => (flip ? X1 - u * (X1 - X0) : X0 + u * (X1 - X0)), y: (z) => Y1 - z, pt });
    }
    // (P5) a box at a diagonal: each face it shows (two sides and the top) is painted exactly as the axis view that faces
    // it paints it (boards, grain, the decos: chalk marks, stencils, slats), then laid onto the turned face pixel by pixel
    // (each screen pixel found on the model's face and read from that view: a texture map, nearest pixel)
    const FACES = [["front", 0, 1, "S"], ["back", 0, -1, "N"], ["left", -1, 0, "E"], ["right", 1, 0, "W"]];
    function drawBoxDiag(B, p, F, AX, AY) {
      const t = F.t, look = B.look;
      const layFace = (rA, inside) => {   // inside(sx, sy) → [lx, ly, z] on the face, or null
        const T = modelBuf(look, rA, F.w, F.d, p.z1 + 2); T.B.M = B.M;
        const ptT = paintModel(T.B, T.F, T.AX, T.AY, rA, [Object.assign({}, p, { ink: false })]);
        for (let Y = 0; Y < B.H; Y++) for (let X = 0; X < B.W; X++) {
          const q = inside(B.wc(X) - AX, B.wc(Y) - AY); if (!q) continue;
          const s = ptT(q[0], q[1], q[2]), Xt = T.B.P(s[0]), Yt = T.B.P(s[1]); if (Xt < 0 || Yt < 0 || Xt >= T.B.W || Yt >= T.B.H) continue;
          const v = T.B.px[Yt * T.B.W + Xt]; if (v) B.put(X, Y, v);
        }
      };
      for (const [, nx, ny, rA] of FACES) {
        if (t.f(nx, ny)[1] <= 0.01) continue;                                     // (turned away)
        const lyF = ny > 0 ? p.y1 : ny < 0 ? p.y0 : null, lxF = nx > 0 ? p.x1 : nx < 0 ? p.x0 : null;
        const A = lyF != null ? F.Wp(p.x0, lyF) : F.Wp(lxF, p.y0), Bq = lyF != null ? F.Wp(p.x1, lyF) : F.Wp(lxF, p.y1), da = Bq[0] - A[0];
        if (Math.abs(da) < 1e-6) continue;
        layFace(rA, (sx, sy) => {
          const u = (sx - A[0]) / da; if (u < 0 || u > 1) return null;
          const lx = lyF != null ? p.x0 + u * (p.x1 - p.x0) : lxF, ly = lyF != null ? lyF : p.y0 + u * (p.y1 - p.y0), z = A[1] + u * (Bq[1] - A[1]) - sy;
          return z >= p.z0 && z <= p.z1 ? [lx, ly, z] : null;
        });
      }
      if (p.top !== false) layFace("S", (sx, sy) => {
        const l = t.i(sx, sy + p.z1 + F.fd / 2), lx = l[0], ly = l[1] - F.d / 2;
        return lx >= p.x0 && lx <= p.x1 && ly >= p.y0 && ly <= p.y1 ? [lx, ly, p.z1] : null;
      });
    }
    function drawCyl(B, M, p, pt) {
      const [cx, cy0] = pt(p.x, p.y, 0), sq = p.sq ?? 0.5, ry = p.r * sq, H = p.z1 - p.z0, R = p.R, step = 0.5 / B.k;
      const rr = (z) => p.r * (1 + (p.bulge ?? 0) * sin(PI * Math.min(1, Math.max(0, (z - p.z0) / H))));
      const shade = (u, extra = 0) => (p.staves && B.three && abs((Math.asin(Math.max(-1, Math.min(1, u))) * (p.staves / PI) * 2) % 1) < 0.12 ? -0.28 : 0) + (p.a ?? 0.55) - u * 0.38 - u * u * 0.1 + extra;
      // the rounded bottom, then the body row by row (lit from the left), the hoops, the top
      B.ell(cx, cy0 - p.z0, rr(p.z0), ry, (x, y, X, Y, u) => B.tone(R, shade(u, -0.08), X, Y));
      for (let z = p.z0; z < p.z1; z += step) {
        const r = rr(z), hoop = (p.hoops || []).some((hz) => z >= hz && z < hz + (p.hoopW ?? 1.3));
        B.rect(cx - r, cy0 - z - step, cx + r, cy0 - z, (x, y, X, Y, u) => { const uu = (x - cx) / r; return hoop ? B.tone(p.hoopR || M.blackIron, 0.62 - uu * 0.4, X, Y) : B.tone(R, shade(uu), X, Y); });
      }
      const rt = rr(p.z1);
      if (p.top) p.top(B, cx, cy0 - p.z1, rt, rt * sq);
      else B.ell(cx, cy0 - p.z1, rt, rt * sq, (x, y, X, Y, u, v) => B.tone(R, 0.86 - v * 0.15 - u * 0.1, X, Y));
    }
    const box = (o) => Object.assign({ t: "box" }, o), cyl = (o) => Object.assign({ t: "cyl" }, o), fn = (o) => Object.assign({ t: "fn" }, o);
    // a glass jar of something (preserves), a lid of zinc or a gingham cap
    const jar = (x, y, z, R, o = {}) => cyl({ x, y, r: o.r ?? 2.2, z0: z, z1: z + (o.h ?? 5.6), R, a: 0.6, sq: 0.5, ink: "3d", k: o.k ?? 0,
      top: (B, cx, cy, rx, ry) => { const M = B.M; B.rect(cx - rx * 0.85, cy - 1, cx + rx * 0.85, cy + 0.2, B.T(o.cap ? M.gingham : M.zinc ?? EXTRA.zinc, 0.75)); B.ell(cx, cy - 1, rx * 0.85, ry, (x, yy, X, Y, u) => B.tone(o.cap ? M.gingham : EXTRA.zinc, 0.9 - u * 0.2, X, Y)); if (B.three) B.set(cx - rx * 0.5, cy + 1.2, "#ffffff"); } });

    // ---------------------------------------------------------------------------------------------- the definitions
    const DEFS = {};
    // def(name, meta, paint(look, state, rot) → { c, ax, ay, solid? })
    function def(name, meta, paint) { DEFS[name] = { name, meta: Object.assign({ group: "Cellar", era: "1890s" }, meta), paint }; }
    const out = (B, AX, AY, extra) => Object.assign({ c: B.canvas(), ax: B.P(AX), ay: B.P(AY) }, extra || {});
    // the solid footprint for this rotation (world px from the anchor), from the model's footprint
    const solidOf = (F, inset = 0) => ({ x0: -F.hx + inset, y0: -F.fd + inset, x1: F.hx - inset, y1: 0 });
    // a model piece: w × d footprint, h tall, prims(state, M) → the list
    function piece(name, meta, w, d, h, prims) {
      const rots = meta.rots ?? (I.ROTS8 ? I.ROTS8.slice() : ["S", "E", "N", "W"]);
      def(name, Object.assign({ rots, foot: { w, d }, mount: "floor", against: meta.against ?? "wall", size: { w, h: h + d }, anchor: { x: 0, y: 0 }, solid: { x0: -w / 2, y0: -d, x1: w / 2, y1: 0 } }, meta), (look, state, rot) => {
        const { B, F, AX, AY } = modelBuf(look, rot, w, d, h);
        const M = Object.assign({}, EXTRA, look.pal);
        B.M = M;
        paintModel(B, F, AX, AY, rot, prims(state, M, rot));
        return out(B, AX, AY, { solid: solidOf(F) });
      });
    }

    // ================================================================================================ the building
    // ---- the floor: packed earth, swept smooth by years of feet, pebbles, a wisp of straw, a damp patch (80 × 80 tile)
    def("floor_cellar", { label: "Floor, packed earth (cellar)", mount: "tile", tile: "xy", unit: 16, size: { w: 80, h: 80 } }, (look) => {
      const B = buf(look, 80, 80, { tile: true }), M = Object.assign({}, EXTRA, look.pal), R = M.earth, TAU = PI * 2;
      B.rect(0, 0, 80, 80, (x, y, X, Y) => {
        const n = sin(x * TAU * 3 / 80 + y * 0.31) + sin(y * TAU * 2 / 80 - x * 0.17) * 1.2 + sin((x + y) * TAU * 5 / 80) * 0.6;
        let a = 0.46 + n * 0.05;
        if (B.three) { const h2 = hash(floor(x) % 80, floor(y) % 80); if (h2 > 0.93) a += 0.16; else if (h2 < 0.06) a -= 0.16; }
        else if (hash(floor(x / 3) % 27, floor(y / 3) % 27) > 0.9) a -= 0.18;
        const damp = sin(x * TAU / 80 + 1.3) * sin(y * TAU / 80 + 0.4); if (damp > 0.72) a -= 0.16;     // (a damp patch)
        return B.tone(R, a, X, Y);
      });
      const r = rng(17);
      for (let i = 0; i < 9; i++) { const px = r() * 80, py = r() * 80, s = 0.8 + r() * 1.2; B.ell(px, py, s, s * 0.7, (x, y, X, Y, u, v) => B.tone(M.cstone, 0.75 - v * 0.3 - u * 0.15, X, Y)); }   // pebbles
      for (let i = 0; i < 4; i++) { const px = r() * 80, py = r() * 80, dx = (r() - 0.5) * 6, dy = (r() - 0.5) * 2; B.line(px, py, px + dx, py + dy, B.tone(M.straw, 0.6, 0, 0)); }      // straw wisps
      return { c: B.canvas(), ax: 0, ay: 0 };
    });
    // fieldstone in dark mortar (my own: the cellar's stone is warmer and its mortar darker than the hearth's)
    function cstones(B, M, x0, y0, x1, y1, seed, course = 6) {
      const r = rng(seed); B.rect(x0, y0, x1, y1, M.cmortar);
      for (let y = y0; y < y1; y += course) {
        let x = x0 - floor(r() * 6);
        while (x < x1) {
          const sw = 6 + floor(r() * 9), tone = r(), sx0 = Math.max(x0, x), sx1 = Math.min(x1, x + sw - 1), sy1 = Math.min(y1, y + course - 1);
          if (sx1 > sx0) B.rect(sx0, y, sx1, sy1, (wx, wy, X, Y, u, v) => {
            if (B.three && (u < 0.1 || u > 0.9) && (v < 0.2 || v > 0.8)) return M.cmortar;
            return B.tone(M.cstone, (v < 0.22 || u < 0.1 ? 0.78 : v > 0.78 || u > 0.9 ? 0.18 : 0.36 + tone * 0.24), X, Y);
          });
          x += sw;
        }
      }
    }
    // ---- the walls: fieldstone laid dry-ish in dark mortar, the sill plate under the joists along the top (their ends
    // showing), damp earth along the foot, saltpetre bloom here and there (80 × 56)
    def("wall_cellar", { label: "Wall, cellar (fieldstone, sill, joists)", mount: "tile", tile: "x", size: { w: 80, h: 56 } }, (look) => {
      const B = buf(look, 80, 56, { tile: true }), M = Object.assign({}, EXTRA, look.pal);
      cstones(B, M, 0, 5, 80, 53, 23, 6);
      B.board(0, 0, 80, 5, M.beam, { a: 0.32, seed: 3, bevel: false });
      for (const x of [4, 24, 44, 64]) B.rect(x, 0, x + 6, 3, (wx, y, X, Y, u, v) => B.tone(M.beam, 0.12 + (u < 0.3 ? 0.2 : 0), X, Y));   // the joists' ends
      B.rect(0, 5, 80, 6, B.T(M.cstone, 0.06));                                                                                      // (the shadow under the sill)
      B.rect(0, 53, 80, 56, (x, y, X, Y, u, v) => B.tone(M.earth, 0.3 - v * 0.15, X, Y));
      if (B.three) { const r = rng(5); for (let i = 0; i < 14; i++) B.set(r() * 80, 8 + r() * 40, r() < 0.5 ? "#e8e6dc" : "#cfcabb"); }   // saltpetre bloom
      return { c: B.canvas(), ax: 0, ay: 0 };
    });
    // ---- the cut-away front: the stone footing cut through, the earth outside it (80 × 16)
    def("front_stub_cellar", { label: "Front stub, cellar (the foundation cut)", mount: "tile", tile: "x", size: { w: 80, h: 16 } }, (look) => {
      const B = buf(look, 80, 16, { tile: true }), M = Object.assign({}, EXTRA, look.pal);
      B.rect(0, 0, 80, 5, (x, y, X, Y, u, v) => B.tone(M.cstone, v < 0.25 ? 0.9 : 0.55 - (B.three && hash(floor(x), 3) > 0.8 ? 0.15 : 0), X, Y));
      cstones(B, M, 0, 5, 80, 12, 31, 7);
      B.rect(0, 12, 80, 16, (x, y, X, Y, u, v) => B.tone(M.earth, 0.42 - v * 0.2 + (B.three && hash(floor(x / 2), floor(y)) > 0.85 ? 0.12 : 0), X, Y));
      return { c: B.canvas(), ax: 0, ay: 0 };
    });
    // ---- the partition: its cut stone top (running front–back) and the pier at each end of the arch
    def("wall_cap_cellar", { label: "Wall top, cellar stone (cut, running front–back)", mount: "tile", tile: "y", size: { w: 6, h: 80 } }, (look) => {
      const B = buf(look, 6, 80, { tile: true }), M = Object.assign({}, EXTRA, look.pal);
      B.rect(0, 0, 6, 80, (x, y, X, Y, u) => { const st = floor(y / 7); return B.tone(M.cstone, (u < 0.2 ? 0.85 : u > 0.8 ? 0.25 : 0.5 + (hash(st, 1) - 0.5) * 0.25) - (floor(y) % 7 === 6 ? 0.3 : 0), X, Y); });
      return { c: B.canvas(), ax: 0, ay: 0 };
    });
    def("wall_end_cellar", { label: "Wall end, cellar (stone pier)", mount: "wall", z: 0, size: { w: 6, h: 56 } }, (look) => {
      const B = buf(look, 6, 56), M = Object.assign({}, EXTRA, look.pal);
      B.mark();
      for (let y = 0; y < 56; y += 7) B.rect(0, y, 6, Math.min(56, y + 6.5), (x, yy, X, Y, u, v) => B.tone(M.cstone, (v < 0.2 || u < 0.15 ? 0.82 : u > 0.85 || v > 0.85 ? 0.22 : 0.48 + (hash(y, 2) - 0.5) * 0.2), X, Y));
      B.out();
      return { c: B.canvas(), ax: B.P(3), ay: B.P(56) };
    });

    // ================================================================================================ the way down
    // the hatch in the hall floor (the hole x 120 … 136, y 48 … 66, a frame round it to 118 … 138, 46 … 68). Anchor: the
    // middle of the frame's front edge (hall x 128, y 68). closed: four ledged boards, two iron straps, a ring to lift it;
    // open: the lid up on its hinges at the back (its underside and battens to us, the ring hanging), the steep steps
    // going down into the dark
    def("cellar_trapdoor", { label: "Cellar trapdoor (hall floor)", states: ["closed", "open"], rots: ["S"], mount: "floor", foot: { w: 20, d: 22 }, interact: { label: "Open the cellar hatch" }, solid: null }, (look, state) => {
      const W = 26, H = 46, AX = 13, AY = H - 2, B = buf(look, W, H), M = Object.assign({}, EXTRA, look.pal);
      const X = (x) => AX + (x - 128), Y = (y) => AY + (y - 68);
      B.mark();
      B.rect(X(118), Y(46), X(138), Y(68), (x, y, X2, Y2, u, v) => (u < 0.1 || u > 0.9 || v < 0.09 || v > 0.91 ? B.tone(M.beam, v < 0.09 ? 0.35 : v > 0.91 ? 0.8 : u < 0.1 ? 0.7 : 0.45, X2, Y2) : null));
      if (state === "open") {
        // the dark of the hole, and the steps going down into it (lighter near the top)
        B.rect(X(120), Y(48), X(136), Y(66), (x, y, X2, Y2, u, v) => B.tone(M.soot, 0.05 + v * 0.18, X2, Y2));
        for (let i = 0; i < 4; i++) {
          const yb = 66 - i * 4.4, a = 0.66 - i * 0.17;
          if (a < 0.08) break;
          B.board(X(121), Y(yb - 2.6), X(135), Y(yb - 0.8), M.pine, { a, seed: i + 3, bevel: false, knots: false });
          B.rect(X(121), Y(yb - 0.8), X(135), Y(yb), B.T(M.wood, Math.max(0.04, a - 0.4)));
        }
        B.rect(X(120), Y(48), X(121.4), Y(66), B.T(M.cstone, 0.12)); B.rect(X(134.6), Y(48), X(136), Y(66), B.T(M.cstone, 0.2));   // (the hole's sides)
        B.out(); B.mark();
        // the lid, standing up at the back (seen from the front: its underside, the battens, the iron hinges at its foot)
        for (let i = 0; i < 4; i++) B.board(X(120 + i * 4), Y(46) - 18, X(124 + i * 4), Y(46), M.door, { vert: true, a: 0.42, seed: i + 9, knots: false });
        for (const z of [4, 13]) B.board(X(120.5), Y(46) - z - 2.4, X(135.5), Y(46) - z, M.door, { a: 0.62, seed: z, bevel: false, knots: false });
        for (const x of [122, 132]) B.rect(X(x), Y(46) - 3, X(x + 2.2), Y(46), (xx, yy, X2, Y2, u, v) => B.tone(M.blackIron, v < 0.4 ? 0.6 : 0.3, X2, Y2));
        B.ell(X(128), Y(46) - 9, 1.8, 1.4, (x, y, X2, Y2, u, v) => (Math.hypot(u, v) > 0.45 ? B.tone(M.blackIron, 0.6 - v * 0.3, X2, Y2) : null));
      } else {
        for (let i = 0; i < 4; i++) B.board(X(120 + i * 4), Y(48), X(124 + i * 4), Y(66), M.door, { vert: true, a: 0.5, seed: i + 2, knots: false });
        for (const y of [51, 61.5]) B.rect(X(119.5), Y(y), X(136.5), Y(y + 1.8), (x, yy, X2, Y2, u, v) => B.tone(M.blackIron, v < 0.5 ? 0.62 : 0.3, X2, Y2));
        if (B.three) for (const y of [51.9, 62.4]) for (const x of [121, 125, 129, 133]) B.set(X(x), Y(y), M.blackIron[0]);
        B.ell(X(128), Y(57), 2.4, 1.7, (x, y, X2, Y2, u, v) => (Math.hypot(u, v) > 0.5 ? B.tone(M.blackIron, 0.62 - v * 0.3, X2, Y2) : null));   // the ring
      }
      B.out();
      return { c: B.canvas(), ax: B.P(AX), ay: B.P(AY) };
    });
    // the steps in the cellar (walked): from the foot (cellar y 91, the floor) up toward us to the hole's front edge (y 126,
    // 56 up): six steep pine treads 5 deep on two stringers, open risers, a rope handrail along the right through iron
    // eyes, the floor's trimmer joist across the top. Anchor: the top end's middle on the floor (x 128, y 126)
    const STEP = { n: 7, RZ: 8, T: 5, FH: 56, top: 126, foot: 91 };
    CA.STEP = STEP;
    def("cellar_steps", { label: "Cellar steps (up to the hall)", rots: ["N"], mount: "floor", foot: { w: 18, d: 35 }, interact: { label: "Go up" }, solid: { x0: -14, y0: -35, x1: 14, y1: 0 } }, (look) => {
      const W = 34, H = 84, AX = 17, AY = 80, B = buf(look, W, H), M = Object.assign({}, EXTRA, look.pal);
      const X = (x) => AX + (x - 128), Y = (y, z = 0) => AY + (y - 126) - z;
      const dim = (z) => 0.32 * (1 - z / 56);
      // the stringers (seen edge-on: two upright strips from the foot up to the top) and, under the treads, the dark
      B.mark();
      for (const x of [119.5, 135]) B.rect(X(x), Y(126, 58), X(x + 1.6), Y(91, 0), (xx, y, X2, Y2, u, v) => B.tone(M.beam, 0.62 - v * 0.42 - u * 0.2, X2, Y2));
      B.out();
      // the treads, far (low) to near (high): each its top, its bright nosing, and its front edge
      for (let j = 5; j >= 0; j--) {
        const z = 48 - 8 * j, y1 = 126 - 5 * j, y0 = y1 - 5, a = 0.82 - dim(z) - j * 0.03;
        B.mark();
        B.board(X(121), Y(y0, z), X(135), Y(y1, z), M.pine, { a, seed: j + 11, bevel: false, knots: false });
        B.rect(X(121), Y(y1, z) - 0.2, X(135), Y(y1, z) + 1.4, (x, y, X2, Y2, u) => B.tone(M.pine, a - 0.28 - u * 0.1, X2, Y2));
        B.rect(X(121), Y(y0, z), X(135), Y(y0, z) + 0.8, B.T(M.pine, a + 0.15));
        B.out();
      }
      // the trimmer joist across the top (the hall floor's edge), and the rope handrail through its eyes
      B.mark();
      B.board(X(116), Y(128, 58.5), X(140), Y(128, 52.5), M.beam, { a: 0.42, seed: 4, bevel: false, knots: false });
      B.out();
      B.mark();
      for (let i = 0; i <= 20; i++) { const t = i / 20, y = 92 + t * 33, z = 16 + t * 46 - sin(t * PI) * 3; B.rect(X(137.2), Y(y, z), X(138.6), Y(y, z) + 1.4, B.T(M.rope, 0.66 - t * 0.2)); }
      for (const [y, z] of [[92, 16], [125, 62]]) B.ell(X(138), Y(y, z), 1.1, 1.1, (x, yy, X2, Y2, u, v) => (Math.hypot(u, v) > 0.4 ? B.tone(M.blackIron, 0.6, X2, Y2) : null));
      B.out();
      return { c: B.canvas(), ax: B.P(AX), ay: B.P(AY) };
    });

    // ================================================================================================ the stores
    // ---- the root bins: slatted barnwood boxes of straw and sand, one each for the potatoes, carrots, turnips, onions (a
    // chalk mark on the top slat); full, or low after a few are taken
    const BIN_STATES = []; for (const k of Object.keys(PRODUCE)) BIN_STATES.push(k, k + "_low");
    function produce(B, M, kind, x, y, r) {
      if (kind === "potato") { B.ell(x, y, 2 * r, 1.35 * r, (wx, wy, X, Y, u, v) => B.tone(M.potato, 0.62 - u * 0.25 - v * 0.25, X, Y)); if (B.three) B.set(x + 0.6, y + 0.3, M.potato[3]); }
      else if (kind === "carrot") { B.line(x - 2 * r, y + 0.6, x + 1.6 * r, y - 0.6, M.carrot[1]); B.line(x - 2 * r, y + 1.2, x + 1.6 * r, y, M.carrot[2]); B.set(x - 2.2 * r, y + 0.4, M.greens[1]); B.set(x - 2.6 * r, y, M.greens[0]); }
      else if (kind === "turnip") { B.ell(x, y, 1.6 * r, 1.3 * r, (wx, wy, X, Y, u, v) => B.tone(v < -0.1 ? M.turnipTop : M.turnip, 0.66 - u * 0.25, X, Y)); B.set(x, y - 1.4 * r, M.greens[1]); }
      else { B.ell(x, y, 1.6 * r, 1.35 * r, (wx, wy, X, Y, u, v) => B.tone(M.onion, 0.66 - u * 0.25 - v * 0.15, X, Y)); B.set(x + 0.3, y - 1.5 * r, M.onion[2]); }
    }
    piece("root_bin", { cat: "storage", label: "Root bin (potatoes, carrots, turnips, onions)", states: BIN_STATES, interact: { label: "Take one" } }, 16, 14, 15, (state, M) => {
      const kind = state.split("_")[0], low = state.endsWith("_low"), fill = low ? 5 : 12, mark = { potato: "P", carrot: "C", turnip: "T", onion: "O" }[kind];
      return [
        box({ x0: -8, x1: 8, y0: -14, y1: -12.6, z0: 0, z1: 15, R: M.barn, wood: true, faceV: true, seed: 2 }),
        box({ x0: -6.6, x1: 6.6, y0: -12.6, y1: -1.4, z0: 0, z1: fill, R: M.straw, topFill: (x, y, X, Y) => B3(M, X, Y), faceFill: (x, y, X, Y) => (Y & 1 ? M.straw[3] : M.earth[3]), ink: false,
          deco: (B, f) => {
            const r = rng(kind.length * 7 + (low ? 3 : 0)), n = low ? 3 : 11;
            const pts = []; for (let i = 0; i < n; i++) pts.push([r(), r()]);
            pts.sort((a, b) => a[1] - b[1]);
            for (const [u, v] of pts) { const [px, py] = f.pt(-5.4 + u * 10.8, -11.6 + v * 9.6, fill + 0.6); produce(B, M, kind, px, py, 0.95); }
          } }),
        box({ x0: -8, x1: -6.6, y0: -14, y1: 0, z0: 0, z1: 15, R: M.barn, wood: true, faceV: true, seed: 5 }),
        box({ x0: 6.6, x1: 8, y0: -14, y1: 0, z0: 0, z1: 15, R: M.barn, wood: true, faceV: true, seed: 6 }),
        ...[[1, 4.2], [6, 9.2], [11, 14.2]].map(([z0, z1], i) => box({ x0: -8, x1: 8, y0: -1.4, y1: 0, z0, z1, R: M.barn, wood: true, seed: 9 + i,
          deco: i === 2 ? (B, f) => { if (f.side === "front" && B.three) { const x = f.x(0.5), y = f.y(12.6); B.rect(x - 1, y - 0.6, x + 1, y + 0.4, "#f4f0e6"); void mark; } } : null })),
      ];
    });
    function B3(M, X, Y) { return ((X * 7 + Y * 3) % 5) === 0 ? M.straw[0] : M.straw[2]; }
    // ---- the preserve shelves: plain pine, three shelves of Mom's jars (strawberry jam, peaches, pickled beets, green
    // beans, dill pickles) with zinc lids and gingham caps; on the bottom the lard crock, the sauerkraut crock, a jug
    piece("preserve_shelf", { cat: "storage", label: "Shelves of preserves", states: ["full", "low"], interact: { label: "Take a jar of preserves" } }, 40, 10, 46, (state, M) => {
      const low = state === "low", P = [];
      P.push(box({ x0: -20, x1: 20, y0: -10, y1: -9, z0: 0, z1: 46, R: M.pine, wood: true, faceV: true, faceA: 0.36, seed: 3 }));
      for (const x of [-20, 18.5]) P.push(box({ x0: x, x1: x + 1.5, y0: -10, y1: 0, z0: 0, z1: 46, R: M.pine, wood: true, faceV: true, seed: x + 40 }));
      for (const [z0, z1] of [[0, 2], [15, 16.5], [29.5, 31], [44.4, 46]]) P.push(box({ x0: -18.5, x1: 18.5, y0: -9, y1: 0, z0, z1, R: M.pine, wood: true, seed: z0 + 3 }));
      const rows = [[31, [M.jam, M.peach, M.jam, M.peach, M.jam, M.peach]], [16.5, [M.beet, M.bean, M.pickleG, M.beet, M.bean, M.pickleG]]];
      for (const [z, cols] of rows) cols.forEach((R, i) => { if (low && (i === 1 || i === 3 || i === 4)) return; P.push(jar(-14.5 + i * 5.8, -4.6, z, R, { cap: (i + z) % 3 === 0, k: 0.1 })); });
      P.push(cyl({ x: -12, y: -4.6, r: 4.2, z0: 2, z1: 10.5, R: M.ware, a: 0.62, hoops: [7.4], hoopR: M.wareBlue, hoopW: 1.1, top: (B, cx, cy, rx, ry) => { B.ell(cx, cy, rx, ry, B.T(M.ware, 0.4)); B.ell(cx, cy - 0.3, rx * 0.8, ry * 0.8, B.T(M.wood, 0.55)); } }));
      if (!low) P.push(cyl({ x: -2.5, y: -4.6, r: 4, z0: 2, z1: 10, R: M.ware, a: 0.62, hoops: [7], hoopR: M.wareBlue, hoopW: 1.1, top: (B, cx, cy, rx, ry) => { B.ell(cx, cy, rx, ry, B.T(M.ware, 0.4)); B.ell(cx, cy - 0.3, rx * 0.8, ry * 0.8, B.T(M.sacking, 0.7)); } }));
      P.push(cyl({ x: 10, y: -4.8, r: 3.4, z0: 2, z1: 11, R: M.ware, a: 0.66, bulge: 0.15, hoops: [9], hoopR: M.leather, hoopW: 0.9, top: (B, cx, cy, rx, ry) => { B.ell(cx, cy - 1.2, rx * 0.4, ry * 0.4, B.T(M.cork ?? M.oakB, 0.6)); } }));
      return P;
    });
    // ---- the apple barrel: oak staves, three iron hoops; heaped with red and green apples, or down to the last few
    def("cellar_barrel", { cat: "storage", label: "Apple barrel (cellar)", states: ["full", "low"], rots: ["S"], mount: "floor", foot: { w: 18, d: 9 }, against: "free", interact: { label: "Take an apple" }, solid: { x0: -9, y0: -9, x1: 9, y1: 0 } }, (look, state) => {
      const { B, F, AX, AY } = modelBuf(look, "S", 20, 10, 26), M = Object.assign({}, EXTRA, look.pal); B.M = M;
      paintModel(B, F, AX, AY, "S", [cyl({ x: 0, y: -5, r: 9, z0: 0, z1: 22, R: M.oakB, staves: 9, bulge: 0.07, hoops: [3, 11, 19], hoopR: M.blackIron,
        top: (B2, cx, cy, rx, ry) => {
          B2.ell(cx, cy, rx, ry, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.82 ? B2.tone(M.oakB, 0.9 - v * 0.2, X, Y) : B2.tone(M.soot, 0.2 + v * 0.1, X, Y)));
          const r = rng(state === "low" ? 4 : 9), n = state === "low" ? 3 : 13, pts = [];
          for (let i = 0; i < n; i++) { const a = r() * PI * 2, d = Math.sqrt(r()) * 0.7; pts.push([cx + cos(a) * rx * d, cy + sin(a) * ry * d - (state === "low" ? -0.5 : 1.2), r() < 0.25]); }
          pts.sort((a, b) => a[1] - b[1]);
          for (const [x, y, g] of pts) { B2.ell(x, y, 1.9, 1.7, (xx, yy, X, Y, u, v) => B2.tone(g ? M.appleG : M.apple, 0.7 - u * 0.25 - v * 0.25, X, Y)); if (B2.three) B2.set(x - 0.6, y - 0.6, "#ffd8d8"); }
        } })]);
      return out(B, AX, AY);
    });
    // ---- the pickle crock: salt-glazed stoneware, a cobalt band and a "4" (gallons), a plate weighted with a clean stone
    // on the brine, a sprig of dill
    def("pickle_crock", { cat: "storage", label: "Pickle crock", rots: ["S"], mount: "floor", foot: { w: 12, d: 6 }, against: "free", interact: { label: "Sneak a pickle" }, solid: { x0: -6, y0: -6, x1: 6, y1: 0 } }, (look) => {
      const { B, F, AX, AY } = modelBuf(look, "S", 14, 7, 16), M = Object.assign({}, EXTRA, look.pal); B.M = M;
      paintModel(B, F, AX, AY, "S", [cyl({ x: 0, y: -3.2, r: 6, z0: 0, z1: 13, R: M.ware, a: 0.64, bulge: 0.04, hoops: [9.4], hoopR: M.wareBlue, hoopW: 1.2,
        top: (B2, cx, cy, rx, ry) => {
          B2.ell(cx, cy, rx, ry, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.8 ? B2.tone(M.ware, 0.85, X, Y) : B2.tone(M.pickleG, 0.2, X, Y)));
          B2.ell(cx, cy, rx * 0.66, ry * 0.66, (x, y, X, Y, u, v) => B2.tone(M.ware, 0.75 - v * 0.2, X, Y));
          B2.ell(cx + 0.5, cy - 0.8, 1.8, 1.2, (x, y, X, Y, u, v) => B2.tone(M.cstone, 0.75 - u * 0.2 - v * 0.2, X, Y));
          B2.line(cx - 3.5, cy - 1.6, cx - 1.8, cy - 0.2, M.greens[2]); B2.set(cx - 3.8, cy - 2, M.greens[1]);
        } }),
        fn({ x: 0, y: 0, z: 20, ink: false, draw: (B2, pt) => { const [x, y] = pt(0, 0, 5); B2.line(x - 1, y - 1, x + 0.6, y - 1, M.wareBlue[1]); B2.line(x + 0.6, y - 1, x + 0.6, y + 1.2, M.wareBlue[1]); B2.line(x - 1, y - 1, x - 1, y + 0.2, M.wareBlue[1]); B2.line(x - 1, y + 0.2, x + 0.6, y + 0.2, M.wareBlue[1]); } })]);
      return out(B, AX, AY);
    });
    // ---- the cider barrel, lying on its cradle (two chocks): the end with the wooden spigot at the local front. Seen
    // end-on (S: the spigot end to us; N: the plain end) or from the side (E: the spigot to the right; W: to the left).
    // GrandPip's cider, going to vinegar
    def("cider_barrel", { cat: "storage", label: "Cider barrel on its cradle", rots: ["S", "E", "N", "W"], mount: "floor", foot: { w: 18, d: 28 }, against: "free", interact: { label: "Look" }, solid: { x0: -9, y0: -28, x1: 9, y1: 0 } }, (look, state, rot) => {
      const side = rot === "E" || rot === "W", Wd = side ? 28 : 18, Dd = side ? 18 : 28, pad = 3, H = Dd + 26 + pad * 2, Wc = Wd + pad * 2 + 4;
      const B = buf(look, Wc, H), M = Object.assign({}, EXTRA, look.pal), AX = Wc / 2, AY = H - pad;
      const R = M.oakB;
      if (!side) {
        // the cradle's chocks, the barrel's top running away from us, then its round end in front
        B.mark(); for (const y of [-24, -6]) B.rect(AX - 8, AY + y - 4, AX + 8, AY + y + 1, (x, yy, X, Y, u, v) => B.tone(M.beam, v < 0.4 ? 0.7 : 0.35, X, Y)); B.out();
        B.mark();
        B.rect(AX - 8.5, AY - 28 - 18.5, AX + 8.5, AY - 18.5, (x, y, X, Y, u, v) => { const uu = (x - AX) / 8.5, hoop = [3, 9, 19, 25].some((h) => abs((y - (AY - 28 - 18.5)) - h) < 0.7); return hoop ? B.tone(M.blackIron, 0.6 - uu * 0.3, X, Y) : B.tone(R, 0.66 - uu * 0.35 - uu * uu * 0.25 - (B.three && abs(((Math.asin(uu) * 6 / PI) % 1)) < 0.1 ? 0.25 : 0), X, Y); });
        B.ell(AX, AY - 10.5, 8.6, 8.6, (x, y, X, Y, u, v) => { const r = Math.hypot(u, v); return r > 0.86 ? B.tone(M.blackIron, 0.55 - v * 0.2, X, Y) : B.tone(R, 0.5 - u * 0.12 - v * 0.08 - (floor((x - AX + 9) / 3) % 2 && B.three ? 0.06 : 0) - (abs((x - AX) % 3) < 0.35 ? 0.18 : 0), X, Y); });
        B.out();
        if (rot === "S") { B.mark(); B.rect(AX - 1, AY - 6.5, AX + 1, AY - 4, B.T(M.wood, 0.55)); B.rect(AX - 0.6, AY - 4, AX + 0.6, AY - 2.2, B.T(M.wood, 0.4)); B.rect(AX - 1.8, AY - 7.5, AX + 1.8, AY - 6.5, B.T(M.wood, 0.75)); B.out(); B.set(AX, AY - 1.4, "#c8a050"); }
        else { B.ell(AX, AY - 10.5, 1.2, 1.2, B.T(M.wood, 0.25)); }
      } else {
        // from the side: the body (its round seen as a band from the top, lit, to the shadowed underside), hoops across,
        // the bung on top, the chocks under it, the spigot out of the end
        B.mark(); for (const x of [-9, 6]) B.rect(AX + x, AY - 5, AX + x + 3, AY, (xx, y, X, Y, u, v) => B.tone(M.beam, v < 0.3 ? 0.75 : 0.4, X, Y)); B.out();
        B.mark();
        // (the round, axis 10.5 up and 9 back: its screen rows run from the top, facing up, to the underside, facing us)
        const step = 0.5 / B.k;
        for (let x = -14; x < 14; x += step) {
          const t = (x + 14) / 28, bul = 0.86 + 0.14 * sin(PI * t), top = AY - 19.5 - 12.7 * bul, bot = AY - 19.5 + 12.7 * bul;
          const hoop = [1.6, 7.5, 20.5, 26.4].some((h) => abs((x + 14) - h) < 0.75);
          B.rect(AX + x, top, AX + x + step, bot, (xx, y, X, Y, u, v) => (hoop ? B.tone(M.blackIron, 0.7 - v * 0.5, X, Y) : B.tone(R, 0.86 - v * 0.62 - (B.three && abs(v * 9 - floor(v * 9) - 0.5) > 0.45 ? 0.12 : 0), X, Y)));
        }
        B.out();
        B.ell(AX, AY - 31, 1.3, 0.8, B.T(M.wood, 0.3));                                                     // the bung
        const sx = rot === "E" ? 1 : -1; B.mark(); B.rect(AX + sx * 14 + (sx > 0 ? 0 : -2.5), AY - 8.5, AX + sx * 14 + (sx > 0 ? 2.5 : 0), AY - 6.5, B.T(M.wood, 0.6)); B.rect(AX + sx * 15.6 - 0.6, AY - 6.5, AX + sx * 15.6 + 0.6, AY - 4.6, B.T(M.wood, 0.4)); B.out();
      }
      return { c: B.canvas(), ax: B.P(AX), ay: B.P(AY), solid: side ? { x0: -14, y0: -18, x1: 14, y1: 0 } : { x0: -9, y0: -28, x1: 9, y1: 0 } };
    });
    // ---- Mom's canning table: a scrubbed pine table, the blue speckled enamel canning kettle with its bail, clean jars
    // waiting, a stack of zinc lids, the tin funnel, the jar lifter; a crock of paraffin on the shelf under it
    piece("canning_table", { cat: "kitchen", label: "Mom's canning table", interact: { label: "Look" } }, 34, 14, 28, (state, M) => {
      const P = [];
      for (const [x, y] of [[-16.5, -13.5], [15, -13.5], [-16.5, -1.5], [15, -1.5]]) P.push(box({ x0: x, x1: x + 1.6, y0: y, y1: y + 1.5, z0: 0, z1: 15, R: M.pine, wood: true, faceV: true, seed: x + y }));
      P.push(box({ x0: -16, x1: 16, y0: -13, y1: -1, z0: 3.5, z1: 4.6, R: M.pine, wood: true, seed: 5 }));
      P.push(cyl({ x: -9, y: -7, r: 3.2, z0: 4.6, z1: 10, R: M.ware, a: 0.62, hoops: [8], hoopR: M.wareBlue, hoopW: 0.8 }));
      P.push(box({ x0: -17, x1: 17, y0: -14, y1: 0, z0: 15, z1: 16.6, R: M.pine, wood: true, topA: 0.86, seed: 8 }));
      P.push(cyl({ x: -8, y: -7.5, r: 5.6, z0: 16.6, z1: 25, R: M.enamel, a: 0.6, top: (B, cx, cy, rx, ry) => { B.ell(cx, cy, rx, ry, (x, y, X, Y, u, v) => B.tone(M.enamel, 0.5 - v * 0.2, X, Y)); BALL(B, cx, cy - 1, 0.9, M.blackIron, 0.6); if (B.three) for (let i = 0; i < 5; i++) B.set(cx - 4 + i * 2, cy + 2 + (i % 2) * 2, "#f4f8ff"); } }));
      P.push(fn({ x: -8, y: -7.5, z: 26, ink: "3d", draw: (B, pt) => { const [x, y] = pt(-8, -7.5, 25); for (let i = 0; i <= 12; i++) { const a = PI * i / 12; B.set(x - cos(a) * 5.8, y - sin(a) * 4, M.blackIron[1]); } } }));
      for (const [x, y] of [[2, -10], [6.5, -10], [4.2, -5.5]]) P.push(jar(x, y, 16.6, M.glass, { r: 2, h: 5.2, k: 0.2 }));
      P.push(cyl({ x: 12, y: -4.5, r: 2.4, z0: 16.6, z1: 18.6, R: M.zinc, a: 0.7, ink: "3d" }));
      P.push(fn({ x: 12.5, y: -10.5, z: 17, ink: "3d", draw: (B, pt) => { const [x, y] = pt(12.5, -10.5, 16.6); B.poly([[x - 2.6, y - 4], [x + 2.6, y - 4], [x + 0.5, y - 1], [x + 0.5, y], [x - 0.5, y], [x - 0.5, y - 1]], (wx, wy, X, Y) => B.tone(M.tin, 0.75 - (wx - x) * 0.08, X, Y)); } }));
      P.push(fn({ x: -2, y: -2, z: 17, ink: false, draw: (B, pt) => { const [x, y] = pt(-3, -2.5, 16.6); B.line(x - 3, y, x + 2, y - 1, M.blackIron[2]); B.line(x - 3, y + 1, x + 2, y + 1.6, M.blackIron[2]); B.rect(x - 4, y - 0.4, x - 2.6, y + 1.6, B.T(M.wood, 0.5)); } }));
      return P;
    });
    // ---- the hanging rack on the back wall: a peg rail, bundles of sage and thyme, the ham in its cloth sack, a braid of
    // onions, a string of red peppers, dried apple rings (wall: the anchor its bottom middle, z its height)
    def("cellar_hangings", { cat: "decor", label: "Hanging ham, herbs, onions, peppers", rots: ["S"], mount: "wall", z: 22, foot: { w: 44, d: 2 }, interact: { label: "Look" } }, (look) => {
      const W = 46, H = 36, B = buf(look, W, H), M = Object.assign({}, EXTRA, look.pal), X0 = 1, top = 2;
      B.mark(); B.board(X0, top, X0 + 44, top + 3, M.beam, { a: 0.45, seed: 7, bevel: false }); for (const x of [4, 11, 21, 31, 39]) B.rect(X0 + x - 0.6, top + 3, X0 + x + 0.6, top + 4.4, B.T(M.wood, 0.4)); B.out();
      const str = (x, y0, y1) => B.line(X0 + x, y0, X0 + x, y1, M.rope[2]);
      // sage
      str(4, top + 4, top + 7); B.mark(); B.poly([[X0 + 2, top + 7], [X0 + 6, top + 7], [X0 + 7, top + 19], [X0 + 1, top + 19]], (x, y, X, Y) => B.tone(M.sage, 0.6 - (x - X0 - 4) * 0.08 + (B.three && hash(floor(x), floor(y)) > 0.7 ? 0.2 : 0), X, Y)); B.rect(X0 + 2.5, top + 8, X0 + 5.5, top + 9.4, B.T(M.rope, 0.6)); B.out();
      // thyme (smaller, darker)
      str(11, top + 4, top + 8); B.mark(); B.poly([[X0 + 9.5, top + 8], [X0 + 12.5, top + 8], [X0 + 13.5, top + 17], [X0 + 8.5, top + 17]], (x, y, X, Y) => B.tone(M.greens, 0.35 - (x - X0 - 11) * 0.06 + (B.three && hash(floor(x), floor(y)) > 0.75 ? 0.25 : 0), X, Y)); B.out();
      // the ham in its sack
      str(21, top + 4, top + 7); B.mark(); B.poly([[X0 + 19, top + 7], [X0 + 23, top + 7], [X0 + 26.5, top + 20], [X0 + 25, top + 29], [X0 + 17, top + 29], [X0 + 15.5, top + 20]], (x, y, X, Y) => B.tone(M.sacking, 0.72 - (x - X0 - 21) * 0.05 - (y - top) * 0.012, X, Y)); B.rect(X0 + 18.5, top + 8.5, X0 + 23.5, top + 10, B.T(M.rope, 0.5)); B.out();
      if (B.three) { B.ell(X0 + 22, top + 24, 2.5, 2, B.T(M.ham, 0.55)); }
      // the onion braid
      str(31, top + 4, top + 6); B.mark(); for (let i = 0; i < 6; i++) B.ell(X0 + 31 + (i % 2 ? 1 : -1), top + 7.5 + i * 3.2, 1.9, 1.7, (x, y, X, Y, u, v) => B.tone(M.onion, 0.7 - u * 0.25 - v * 0.2, X, Y)); B.out();
      // the peppers
      str(39, top + 4, top + 6); B.mark(); for (let i = 0; i < 7; i++) B.ell(X0 + 39 + (i % 2 ? 0.8 : -0.8), top + 7 + i * 2.6, 1.3, 1.7, (x, y, X, Y, u, v) => B.tone(M.pepper, 0.7 - u * 0.3 - v * 0.2, X, Y)); B.out();
      return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H) };
    });
    // ---- a timber post holding up the beam: hewn, the adze marks, a bolster on top (cut off by the cut-away ceiling)
    function postArt(B, M, AX, AY, h) {
      B.mark();
      POST(B, AX - 2.5, AY - h, AX + 2.5, AY, M.beam, 0.5);
      if (B.three) for (let z = 6; z < h - 4; z += 9) B.set(AX - 1, AY - z, M.beam[3]);
      B.board(AX - 6, AY - h - 3, AX + 6, AY - h + 1, M.beam, { a: 0.55, seed: 4, bevel: false, knots: false });
      B.rect(AX - 3.5, AY - 1.2, AX + 3.5, AY, B.T(M.cstone, 0.45));
      B.out();
    }
    def("cellar_post", { cat: "building", label: "Timber post", rots: ["S"], mount: "floor", foot: { w: 5, d: 3 }, against: "free", solid: { x0: -2.5, y0: -3, x1: 2.5, y1: 0 } }, (look) => {
      const B = buf(look, 16, 66), M = Object.assign({}, EXTRA, look.pal), AX = 8, AY = 64; postArt(B, M, AX, AY, 58);
      return { c: B.canvas(), ax: B.P(AX), ay: B.P(AY) };
    });
    // ---- the barn lantern: a tin base and cap, the glass globe in its wire guard, the bail handle (lit: the flame, the
    // glass bright amber)
    function lantern(B, M, x, yb, lit) {
      B.mark();
      B.rect(x - 3, yb - 1.6, x + 3, yb, (xx, y, X, Y, u) => B.tone(M.tin, 0.75 - u * 0.4, X, Y));
      B.ell(x, yb - 4.8, 2.7, 3.4, (xx, y, X, Y, u, v) => (lit ? B.tone(M.amber, 0.95 - Math.hypot(u, v) * 0.55, X, Y) : B.tone(M.glass, 0.3 - u * 0.15 + (v < -0.4 ? 0.2 : 0), X, Y)));
      for (const dx of [-1.6, 1.6]) B.line(x + dx, yb - 8, x + dx, yb - 1.6, M.blackIron[2]);
      B.poly([[x - 3, yb - 8], [x + 3, yb - 8], [x + 1.4, yb - 10], [x - 1.4, yb - 10]], (xx, y, X, Y) => B.tone(M.tin, 0.7 - (xx - x) * 0.1, X, Y));
      B.out();
      for (let i = 0; i <= 10; i++) { const a = PI * i / 10; B.set(x - cos(a) * 3.2, yb - 10 - sin(a) * 3, M.blackIron[1]); }
      if (lit) { B.rect(x - 0.5, yb - 6.6, x + 0.5, yb - 3.6, "#fff6c0"); B.set(x, yb - 6.8, "#ffffff"); }
    }
    def("lantern_post", { cat: "light", label: "Lantern post (by the steps)", states: ["out", "lit", "empty"], rots: ["S"], mount: "floor", foot: { w: 5, d: 3 }, against: "free", interact: { label: "Light the lantern" }, solid: { x0: -2.5, y0: -3, x1: 2.5, y1: 0 } }, (look, state) => {
      const B = buf(look, 18, 66), M = Object.assign({}, EXTRA, look.pal), AX = 9, AY = 64; postArt(B, M, AX, AY, 58);
      B.mark(); B.line(AX - 0.5, AY - 37, AX - 0.5, AY - 34, M.blackIron[1]); B.line(AX - 0.5, AY - 34, AX + 1.2, AY - 33, M.blackIron[1]); B.out();   // the hook
      if (state !== "empty") lantern(B, M, AX + 0.5, AY - 20, state === "lit");
      return { c: B.canvas(), ax: B.P(AX), ay: B.P(AY) };
    });
    def("lantern_held", { cat: "light", label: "Lantern (carried)", states: ["lit", "out"], rots: ["S"], mount: "overlay" }, (look, state) => {
      const B = buf(look, 10, 15), M = Object.assign({}, EXTRA, look.pal); lantern(B, M, 5, 14, state === "lit");
      return { c: B.canvas(), ax: B.P(5), ay: B.P(14) };
    });

    // ================================================================================================ the old cellar
    // ---- GrandPip's old sea chest: a sailor's chest (navy paint worn to the wood at the edges, a compass rose painted on
    // the lid, "G.P." on the front, a brass hasp, rope beckets for handles), dusty
    piece("sea_chest_old", { cat: "storage", label: "GrandPip's old sea chest (memories)", interact: { label: "Look in the old sea chest" } }, 30, 15, 16, (state, M) => [
      box({ x0: -15, x1: 15, y0: -14.5, y1: -0.5, z0: 0, z1: 12.5, R: M.navy, wood: true, faceA: 0.46, seed: 4,
        deco: (B, f) => {
          if (B.three) for (let i = 0; i < 9; i++) B.set(f.x(hash(i, 3)), f.y(1 + hash(i, 7) * 10), M.oakB[1]);       // (worn to the wood)
          if (f.side === "front") { const x = f.x(0.5); B.rect(x - 1.2, f.y(12.5), x + 1.2, f.y(8.4), (xx, y, X, Y, u) => B.tone(M.brass, 0.8 - u * 0.4, X, Y)); B.set(x, f.y(9.6), M.ink); if (B.three) { for (const [dx, dz] of [[-6, 5], [-5, 5], [-6, 4], [-6, 3], [-5, 3], [3, 5], [4, 5], [3, 4], [4, 4], [3, 3]]) B.set(x + dx, f.y(dz + 1), "#d8d0b8"); } }
          if (f.side === "left" || f.side === "right") { const x = f.x(0.5); for (let i = 0; i <= 8; i++) { const a = PI * i / 8; B.set(x - cos(a) * 3, f.y(8) + sin(a) * 2, M.rope[1]); } }
        } }),
      box({ x0: -15.6, x1: 15.6, y0: -15, y1: 0, z0: 12.5, z1: 15, R: M.navy, wood: true, topA: 0.62, seed: 9,
        deco: (B, f) => {
          const [cx, cy] = f.pt(0, -7.5, 15);
          if (B.three) { for (let i = 0; i < 8; i++) { const a = i * PI / 4, r = i % 2 ? 2.4 : 4.6; B.line(cx, cy, cx + cos(a) * r, cy + sin(a) * r * 0.75, i % 2 ? "#c8b894" : "#e8dcc0"); } B.set(cx, cy - 4, "#d05a4a"); for (let i = 0; i < 16; i++) B.set(f.X0 + hash(i, 1) * (f.X1 - f.X0), f.top[0] + hash(i, 2) * (f.top[1] - f.top[0]), "#a8a6a0"); }
          else { B.line(cx - 3, cy, cx + 3, cy, "#e8dcc0"); B.line(cx, cy - 2.5, cx, cy + 2.5, "#e8dcc0"); }
        } }),
      ...[-13, 11].map((x) => box({ x0: x, x1: x + 2, y0: -15.2, y1: 0.2, z0: 12, z1: 15.2, R: M.brass, faceA: 0.5, topA: 0.7, k: 0.2 })),
    ]);
    // ---- old tools on a weathered rack (wall): a scythe blade, a bow saw, a horseshoe, a coil of rope, an old horse collar
    def("old_tools", { cat: "decor", label: "Old tools on a rack", rots: ["S"], mount: "wall", z: 20, foot: { w: 34, d: 3 }, interact: { label: "Look" } }, (look) => {
      const W = 38, H = 32, B = buf(look, W, H), M = Object.assign({}, EXTRA, look.pal), x0 = 2, t = 2;
      B.mark(); B.board(x0, t, x0 + 34, t + 3, M.barn, { a: 0.42, seed: 3, bevel: false }); B.out();
      // the scythe blade (a long curve of steel, its heel on a peg)
      B.mark(); for (let i = 0; i <= 24; i++) { const u = i / 24, x = x0 + 2 + u * 9, y = t + 5 + sin(u * PI * 0.9) * 2 + u * 13; B.rect(x, y, x + 1.4, y + 1.2, B.T(M.iron, 0.75 - u * 0.3)); } B.out();
      if (B.three) { B.set(x0 + 6, t + 10, M.rust[1]); B.set(x0 + 8, t + 14, M.rust[2]); }
      // the bow saw: its wooden frame, the blade along the bottom
      B.mark(); B.line(x0 + 13, t + 4, x0 + 13, t + 18, M.wood[1]); B.line(x0 + 21, t + 4, x0 + 21, t + 18, M.wood[1]); B.line(x0 + 13, t + 6, x0 + 21, t + 6, M.wood[2]); B.line(x0 + 13, t + 18, x0 + 21, t + 18, M.iron[1]); B.out();
      // the horseshoe (for luck), the rope coil, the horse collar
      B.mark(); for (let i = 0; i <= 10; i++) { const a = PI * 0.15 + PI * 1.7 * i / 10; B.rect(x0 + 24 + cos(a + PI / 2) * 2.4, t + 9 + sin(a + PI / 2) * 2.6, x0 + 25 + cos(a + PI / 2) * 2.4, t + 10 + sin(a + PI / 2) * 2.6, B.T(M.blackIron, 0.6)); } B.out();
      B.mark(); B.ell(x0 + 24.5, t + 19, 3.6, 3.2, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.45 ? B.tone(M.rope, 0.7 - u * 0.2 - v * 0.2 - (B.three && floor(Math.atan2(v, u) * 4) % 2 ? 0.12 : 0), X, Y) : null)); B.out();
      B.mark(); B.ell(x0 + 31.5, t + 15, 3.6, 7.2, (x, y, X, Y, u, v) => { const r = Math.hypot(u, v); return r > 0.55 ? B.tone(r > 0.8 ? M.leather : M.sacking, 0.68 - u * 0.25 - v * 0.15, X, Y) : null; }); B.out();
      return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H) };
    });
    // ---- old crates: two stacked and one beside, slatted, "SALT 1871" stencilled on the front of the big one
    piece("crates", { cat: "storage", label: "Old crates", interact: { label: "Look" } }, 22, 18, 20, (state, M) => {
      const slats = (B, f) => { for (const z of [3.4, 6.8]) B.rect(f.X0, f.y(z), f.X1, f.y(z) + 0.6, B.T(M.barn, 0.18)); };
      return [
        box({ x0: -11, x1: 11, y0: -17, y1: 0, z0: 0, z1: 10, R: M.barn, wood: true, seed: 3, deco: (B, f) => { slats(B, f); if (f.side === "front" && B.three) { const x = f.x(0.5) - 6; for (let i = 0; i < 4; i++) B.rect(x + i * 3.2, f.y(5.6), x + i * 3.2 + 2, f.y(3.6), "#3e3428"); } } }),
        box({ x0: -9, x1: 5, y0: -15, y1: -3, z0: 10, z1: 18.5, R: M.barn, wood: true, seed: 8, deco: slats }),
      ];
    });
    // ---- a cobweb across a corner (left: the back-left corner; right: the back-right), a little spider in it
    // the hatch seen from below, up in the cellar's ceiling at the top of the steps: nothing to draw (the hall floor above
    // hides it; the steps' art shows the opening), but a piece of its own so the building can place it and Pip can use it
    // (E at the top of the steps opens / shuts the hatch: the cellar's "hatch" use). Map editor P13: the farmhouse's data
    // named it before any library had it
    def("cellar_hatch_under", { cat: "building", label: "Cellar hatch from below (not drawn; E opens it)", states: ["closed", "open"], rots: ["N"], mount: "wall", z: 56, solid: null, interact: { label: "Open the hatch" } }, () => null);   // (no picture: the house draws nothing for it, as before it had a definition)
    def("cobweb", { cat: "decor", label: "Cobweb (corner)", states: ["left", "right"], rots: ["S"], mount: "wall", z: 34 }, (look, state) => {
      const W = 24, H = 22, B = buf(look, W, H), M = Object.assign({}, EXTRA, look.pal), right = state === "right";
      const cx = right ? W - 1 : 1, cy = 1, c = M.web, sx = right ? -1 : 1;
      for (let i = 0; i < 5; i++) { const a = (i / 4) * PI / 2; B.line(cx, cy, cx + sx * cos(a) * 21, cy + sin(a) * 19, c); }
      for (const r of [6, 11, 16]) for (let i = 0; i < 4; i++) { const a0 = (i / 4) * PI / 2, a1 = ((i + 1) / 4) * PI / 2; B.line(cx + sx * cos(a0) * r, cy + sin(a0) * r * 0.9, cx + sx * cos(a1) * r * 0.92, cy + sin(a1) * r * 0.85, c); }
      B.line(cx + sx * 9, cy + 6, cx + sx * 9, cy + 14, c); B.ell(cx + sx * 9, cy + 15, 1, 0.9, "#2a2026"); B.set(cx + sx * 9 - 1, cy + 15, "#2a2026"); B.set(cx + sx * 9 + 1, cy + 15, "#2a2026");
      return { c: B.canvas(), ax: B.P(right ? W - 6 : 6), ay: B.P(H) };
    });
    // ---- the loose stone, low in the back wall: paler than its neighbours, its mortar crumbled away round it (rattle: it
    // has shifted, grit trickling out under it)
    def("loose_stone", { cat: "secret", label: "A loose stone (in the back wall)", states: ["still", "rattle"], rots: ["S"], mount: "wall", z: 5, interact: { label: "Look" } }, (look, state) => {
      const W = 16, H = 12, B = buf(look, W, H), M = Object.assign({}, EXTRA, look.pal), r = state === "rattle", dx = r ? 0.8 : 0, dy = r ? -0.6 : 0;
      B.rect(2, 1.6, 14, 10.4, B.T(M.soot, 0.1));                                                   // the dark gap round it
      B.mark(); B.rect(3 + dx, 2.4 + dy, 13 + dx, 9.6 + dy, (x, y, X, Y, u, v) => B.tone(M.cstone, (v < 0.2 || u < 0.12 ? 0.92 : v > 0.8 || u > 0.88 ? 0.32 : 0.62), X, Y)); B.out(M.soot[3]);
      if (B.three) { B.set(5 + dx, 4 + dy, M.cstone[3]); B.set(10 + dx, 7 + dy, M.cstone[3]); }
      if (r) for (const [x, y] of [[5, 10.8], [8, 11.2], [11, 10.9]]) B.set(x, y, M.cmortar);
      return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H) };
    });
    // ---- the little iron door, set in the back wall in an arch of dressed stone: riveted plates gone to rust at the
    // edges, two straps, a heavy ring; the keyhole shaped like a gem (the Emberheart Pendant's), in a brass escutcheon;
    // rime on the stone at its foot (the cold draught). glint: the keyhole's faint amber glow
    def("iron_door", { cat: "secret", label: "The little iron door (locked)", states: ["locked", "glint"], rots: ["S"], mount: "wall", z: 0, foot: { w: 24, d: 2 }, interact: { label: "Look" } }, (look, state) => {
      const W = 28, H = 42, B = buf(look, W, H), M = Object.assign({}, EXTRA, look.pal), cx = W / 2, yb = H - 1;
      // the arch of dressed stone round it
      B.mark();
      B.rect(cx - 13, yb - 37, cx + 13, yb, (x, y, X, Y, u, v) => { const k = floor((y - (yb - 37)) / 5) + floor((x - cx + 13) / 6.5); return B.tone(M.cstone, (u < 0.06 ? 0.85 : 0.58) + (hash(k, 3) - 0.5) * 0.25 - ((floor(y) % 5 === 0 || floor(x - cx + 13) % 7 === 0) && B.three ? 0.25 : 0), X, Y); });
      B.out();
      // the door (arched top)
      B.mark();
      B.rect(cx - 9, yb - 30, cx + 9, yb, (x, y, X, Y, u, v) => {
        const dy0 = y - (yb - 30), arch = dy0 < 6 && Math.hypot((x - cx) / 9, (dy0 - 6) / 6) > 1; if (arch) return null;
        const edge = u < 0.08 || u > 0.92 || v > 0.96, rust = B.three && hash(floor(x), floor(y)) > (edge ? 0.5 : 0.92);
        return rust ? B.tone(M.rust, 0.5, X, Y) : B.tone(M.blackIron, 0.42 - u * 0.12 + (abs(x - cx) < 0.4 ? -0.2 : 0), X, Y);
      });
      for (const y of [yb - 22, yb - 8]) { B.rect(cx - 9, y, cx + 9, y + 2, (x, yy, X, Y, u, v) => B.tone(M.blackIron, v < 0.5 ? 0.6 : 0.3, X, Y)); if (B.three) for (let x = cx - 7; x <= cx + 7; x += 3.5) B.set(x, y + 1, M.iron[0]); }
      B.out();
      // the ring, the keyhole (a gem: a pointed oval, faceted) in brass
      B.ell(cx - 5, yb - 14, 2, 2, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.5 ? B.tone(M.iron, 0.65 - v * 0.3, X, Y) : null));
      B.mark(); B.ell(cx + 4.5, yb - 15, 2.4, 3.4, (x, y, X, Y, u, v) => B.tone(M.brass, 0.75 - u * 0.3 - v * 0.1, X, Y)); B.out();
      const glow = state === "glint";
      B.poly([[cx + 4.5, yb - 17.4], [cx + 5.6, yb - 15.4], [cx + 4.5, yb - 12.6], [cx + 3.4, yb - 15.4]], glow ? (x, y, X, Y) => B.tone(M.amber, 0.95 - (y - (yb - 17)) * 0.1, X, Y) : "#140e12");
      // the rime at its foot
      if (B.three) for (let i = 0; i < 9; i++) B.set(cx - 9 + hash(i, 4) * 18, yb - hash(i, 9) * 1.5, i % 2 ? M.frost[0] : M.frost[1]);
      else B.rect(cx - 8, yb - 1, cx + 8, yb, M.frost[1]);
      return { c: B.canvas(), ax: B.P(cx), ay: B.P(yb + 1) };
    });

    // ---------------------------------------------------------------------------------------------- register
    function paint(name, state, rot, look) { const d = DEFS[name]; if (!d) return null; return d.paint(look, state, rot ?? "S"); }
    // (registry v2) every cellar painter paints through the look: re-rendered at any scale (look.k), recoloured by its ramps
    // (look.pal over the cellar's own). The colour regions: the ramps its pixels use (a paint, counted)
    function metaOf(d) {
      const m = Object.assign({}, d.meta, { caps: { scale: "model", pal: true } });
      if (I.defineRegions && I.discoverByPixels) I.defineRegions(m, () => I.discoverByPixels((st, rot) => paint(d.name, st, rot, LOOK3), Object.assign({}, LOOK3.pal, EXTRA), m.states, (m.rots || ["S"]).slice(0, 1)));
      return m;
    }
    CA.DEFS = DEFS; CA.paint = paint;
    CA.registerStyle = (style, look) => { for (const [name, d] of Object.entries(DEFS)) I.register(style, name, (st, s2, rot, po) => scaled(paint(name, st, rot, po && I.kit.lookWith ? I.kit.lookWith(look, po) : look), po), metaOf(d)); };
    const scaled = (o, po) => { const s = po && po.scale; if (o && s && s !== 1 && o.solid) o.solid = { x0: o.solid.x0 * s, y0: o.solid.y0 * s, x1: o.solid.x1 * s, y1: o.solid.y1 * s }; return o; };
    if (I.addPalette) I.addPalette(EXTRA);
    CA.registerStyle("3d", LOOK3);
    CA.ready = true;
    if (CA._later) { const fns = CA._later.splice(0); for (const f of fns) f(); }
    return true;
  }
  if (!start()) (I._later = I._later || []).push(start);
})(typeof window !== "undefined" ? window : globalThis);
