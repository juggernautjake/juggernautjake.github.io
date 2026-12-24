// The wear-and-decal library (asset wave W2, Wear/…): the marks a lived-in 1890s prairie farmhouse gathers — blemishes,
// heel scuffs, tea / wine / grease / ink stains, scorch marks, water rings, cracks, dust and dust bunnies, cobwebs, a mouse
// hole, mud tracks and footprints (bare feet, boots, paws, chicken feet), spilled flour, puddles, moss, mildew, peeling
// paint, nail holes, knots, a soot streak over a lamp, candle-wax drips, rust under a nail, a child's crayon drawing, the
// pale worn path in the boards, and a few critters (a spider, ants, a moth, a beetle). Every piece is an OVERLAY: only the
// mark's own pixels are painted, the rest of the sprite stays transparent, so it lies on any floor or wall material.
//
// It EXTENDS the structure library (art3d/lib-structure3d.js; it never edits it): each piece is one definition added with
// Village.StructLib.piece(name, def) and painted through the same machinery (SL.paint → the interior kit's buf, in either
// look: the 3D style — 4 tones lit from the upper left, the checker / ordered dither where tones meet — or the 2D style —
// flat snapped tones, ×0.6, fewer and chunkier marks), at any scale (re-rendered), with named colour regions (CATALOGUE
// "The colour-region standard": stain, earth, dust, soot, water, moss, plaster, paint, wood, metal, detail, contents, web …)
// and presets. This one file registers both styles itself (no 2D twin needed).
//
// Mounting (furniture-library.md contract v2):
//   floor decals  mount "flat", layer "floor-decal", solid false, 8 yaws where turning means something (prints, tracks,
//                 cracks, puddles, flour …): the footprint turned, the light staying upper left. Anchor: the middle of the
//                 turned footprint's front edge on the floor (as the rugs).
//   wall decals   mount "wall", against "wall", rots S, layer "wall-decal". Anchor: the sprite's bottom middle; meta.z = the
//                 height of that point above the floor (a mouse hole 0, a corner cobweb up under the ceiling).
//   hanging       mount "overhead" (a web strand): anchor bottom middle, z = its bottom above the floor.
// Decals are not outlined (they are stains on a surface); relief (a puddle's rim, a hole's lip, a crack's far wall) is lit
// from the upper left.
//
//   Village.WearLib = { NAMES, ready } · Village.Interior.get(style, name, state, rot, { pal, params, scale })
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const WL = V.WearLib = V.WearLib || {};
  const { abs, min, max, floor, round, sin, cos, hypot, atan2, sqrt, PI } = Math;
  const ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  let t0 = 0;

  function boot() {
    const SL = V.StructLib, I = V.Interior;
    if (!SL || !SL.ready || !SL.kit || !I || !I.kit || !I.kit.LOOK2 || WL.ready) return false;
    // (after the 2D structure file when it's there, so its registerAll doesn't re-register these over ours)
    if (!SL.ready2 && Date.now() - t0 < 1500) return false;
    const K = I.kit; const { flat, turn, hash, md } = SL.kit;

    // -------------------------------------------------------------------------------------------- the ramps
    // [light, base, shadow, deep]; all new keys (prefixed, so none of the kit's own are touched)
    const RAMPS = {
      wearDust: ["#f0e8da", "#dcd2c0", "#c2b6a2", "#a29682"], wearFluff: ["#e6e0d6", "#c8c0b4", "#a69c90", "#7e766c"],
      wearShade: ["#b49a7e", "#94785c", "#735a44", "#524032"], wearCobweb: ["#ffffff", "#ece8e0", "#cfc8bc", "#a8a094"],
      wearSoot: ["#d4c8b6", "#a89c94", "#7c7272", "#565052"], wearScorch: ["#a87a58", "#7e563c", "#58402e", "#3a2a22"], wearScorchWall: ["#c8a07a", "#a07450", "#6e4c34", "#3e2c22"],
      wearTea: ["#c49464", "#a87a4c", "#8a603a", "#6a4a2c"], wearWine: ["#b8727a", "#94505c", "#6e3846", "#4c2632"],
      wearGrease: ["#ae9670", "#8a7454", "#68563e", "#4a3e2e"], wearInk: ["#7484ae", "#4c5a84", "#323e62", "#202842"],
      wearRing: ["#ecd8b4", "#d6bc92", "#bc9c72", "#987a56"], wearWater: ["#eaf4f4", "#9fb2b6", "#7c9096", "#5c6e76"],
      wearDamp: ["#e2d0a8", "#ccb488", "#ae966a", "#88744e"], wearMildew: ["#a4aa8a", "#7c846a", "#5c6450", "#424a3c"],
      wearMoss: ["#a8bc70", "#7c944a", "#5c7236", "#405228"], wearFlour: ["#ffffff", "#f6f2e8", "#e0d8c6", "#bcb4a0"],
      wearMud: ["#a88462", "#826246", "#604632", "#443224"], wearRust: ["#d8a06a", "#b87a44", "#8e5832", "#603c24"],
      wearPlasterUnder: ["#e2d4b8", "#c8b694", "#a69272", "#7e6c54"], wearLath: ["#d6aa76", "#b0844e", "#8a6236", "#5e4022"],
      wearPaint: ["#fffcf4", "#f2ecdc", "#d8ceb8", "#b0a48e"], wearWax: ["#fffcee", "#f4ead0", "#d8caa6", "#ae9e7c"],
      wearNail: ["#a4a2b0", "#74727f", "#504e5c", "#302e38"], wearHole: ["#6a5656", "#463638", "#2c2226", "#1a1216"],
      wearLip: ["#fff6e2", "#f0e0bf", "#d4bf98", "#a8916c"], wearBoard: ["#dcb284", "#bc8e5c", "#966c40", "#664828"],
      wearMouse: ["#cfc4bc", "#a69a92", "#7e726c", "#564c48"], wearCrumb: ["#f6dc9e", "#dcb676", "#b48e52", "#86683a"],
      wearCrayonRed: ["#f4907e", "#de6452", "#b44638", "#802e24"], wearCrayonBlue: ["#90b8ec", "#5e8cd4", "#4066aa", "#2c467a"],
      wearCrayonYellow: ["#fbe68e", "#f4c84e", "#c89a30", "#8e6c20"], wearCrayonGreen: ["#aada84", "#7ab658", "#588c3e", "#3c6228"],
      wearScuff: ["#9a8472", "#76624f", "#56463a", "#3c322a"], wearScuffWall: ["#d8c8aa", "#b8a68a", "#94826a", "#6e5e4c"], wearScratch: ["#ead0a6", "#d6b688", "#b8966a", "#94744e"],
      wearWorn: ["#ecd0a2", "#dab686", "#bc9866", "#9a784e"], wearKnot: ["#a87446", "#82562e", "#603c1e", "#402614"],
      wearBlemish: ["#b48c62", "#9a7452", "#7c5a3e", "#5e422e"], wearSmudge: ["#e4d4b6", "#d0be9c", "#b4a080", "#8e7c62"],
      wearCrack: ["#7a6656", "#544438", "#3a2e28", "#261e1c"], wearCrackLip: ["#ecc898", "#d4ac78", "#b48a58", "#8a683e"],
      wearCrackWall: ["#b4a07e", "#94805e", "#725f46", "#4e4030"], wearSpider: ["#7e6e6a", "#56494c", "#3a3034", "#241e22"],
      wearAnt: ["#7a5244", "#54342a", "#38221c", "#221412"], wearMoth: ["#ece0c4", "#d2c2a0", "#ac9a7c", "#82735c"],
      wearBeetle: ["#6a8a78", "#42625a", "#2e463e", "#1c2c28"], wearBeetleDark: ["#5a5260", "#3a343e", "#26222a", "#16141a"],
    };
    for (const [k, r] of Object.entries(RAMPS)) { if (!(k in K.MAT)) K.MAT[k] = r; if (K.LOOK2.pal && !(k in K.LOOK2.pal)) K.LOOK2.pal[k] = r; }
    if (K.LOOK3 && K.LOOK3.pal && K.LOOK3.pal !== K.MAT) for (const [k, r] of Object.entries(RAMPS)) if (!(k in K.LOOK3.pal)) K.LOOK3.pal[k] = r;

    // -------------------------------------------------------------------------------------------- helpers
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    // a seeded generator
    const rng = (s) => { let a = (Math.imul(floor(s) + 7, 2654435761) >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
    // smooth value noise, 0…1
    const vn = (x, y, s) => { const xi = floor(x), yi = floor(y), xf = x - xi, yf = y - yi, sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf), o = (s || 0) * 17.3; const a = hash(xi + o, yi), b = hash(xi + 1 + o, yi), c = hash(xi + o, yi + 1), d = hash(xi + 1 + o, yi + 1); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
    const fbm = (x, y, s) => vn(x, y, s) * 0.65 + vn(x * 2.1 + 3.7, y * 2.1 + 1.3, (s || 0) + 5) * 0.35;
    // a field from soft spots { x, y, r, ry, s }: > 0 inside (1 at a centre), wobbled edges
    function spots(L, u, v, wob) {
      let f = -9;
      for (const s of L) { const g = 1 - hypot((u - s.x) / s.r, (v - s.y) / (s.ry || s.r)) + (wob ? (vn(u * 0.55 + s.x * 3, v * 0.55 + s.y * 3, s.s || 0) - 0.5) * wob : 0); if (g > f) f = g; }
      return f;
    }
    // coverage → is this pixel painted? 3D: an ordered dither (reads as a thin veil); 2D: snapped — solid, a few loose
    // dots, or nothing (fewer, chunkier marks)
    const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const on = (B, X, Y, c) => { if (c <= 0) return false; if (c >= 1) return true; if (B.three) return (BAY[(Y & 3) * 4 + (X & 3)] + 0.5) / 16 < c; return c >= 0.55 || (c >= 0.22 && hash(X * 7 + 1, Y * 3 + 2) < 0.2); };
    // loose specks (dust, powder): an irregular scatter for a coverage c (2D: fewer, the same places)
    const speck = (B, X, Y, c) => (B.three ? hash(X * 1.37 + 0.5, Y * 2.11 + 0.3) < c : c >= 0.6 || hash(X * 1.37 + 0.5, Y * 2.11 + 0.3) < c * 0.55);
    // solid inside, dithered only across the soft outer band (f 0…band) — the house dither "where tones meet"
    const soft = (B, X, Y, f, band) => f >= band || on(B, X, Y, f / band);
    // a floor decal at any yaw: tex(u, v, X, Y, q, B) per pixel (model u across, v −d…0) and / or draw(B, map, t) with
    // map(u, v) → the canvas world point (for screen-space marks: lines, lit drops); never outlined
    function fdecal(ctx, w, d, tex, draw) {
      const o = flat(ctx.look, w, d, ctx.rot, tex || (() => null), { out: false, extra: draw ? (B, t, FW, FD) => draw(B, (u, v) => { const f = t.f(u, v + d / 2); return [FW / 2 + f[0], FD / 2 + f[1]]; }, t) : null });
      delete o.B; o.solid = null; return o;
    }
    // the model-space vector pointing up-left on the screen (one world px), for lighting in turned decals
    const upLeft = (rot) => { const t = turn(rot), m = t.i(-0.7071, -0.7071); return m; };
    // a wall decal: w × h (world px) + `below` px under the floor line; anchor the bottom middle of w × h
    function wdecal(ctx, w, h, fn, below) {
      const B = K.buf(ctx.look, w, h + (below || 0)); fn(B);
      return { c: B.canvas(), ax: B.P(w / 2), ay: B.P(h), solid: null };
    }
    // a polyline (world points) drawn with c (colour or (i, n, X, Y) → colour)
    const poly = (B, pts, c) => { for (let i = 0; i < pts.length - 1; i++) B.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], c); };
    // a crayon / faint line: every pixel but a few (3D drops some for texture)
    const broken = (B, R, a, drop, sd) => (i, n, X, Y) => (B.three && hash(X + (sd || 0), Y * 1.3) < drop ? null : B.tone(R, a, X, Y));
    // a crack: a random walk along x from −len/2 to len/2 (y offsets), branches off it
    function crackPath(r, len, wob) {
      const pts = []; let y = 0;
      for (let x = -len / 2; x <= len / 2 + 0.01; x += 2) { pts.push([x, y]); y = clamp(y + (r() - 0.5) * wob, -wob * 1.6, wob * 1.6); }
      return pts;
    }
    function branch(r, x0, y0, ang, len) {
      const pts = [[x0, y0]]; let x = x0, y = y0, a = ang;
      for (let s = 0; s < len; s += 2) { a += (r() - 0.5) * 0.7; x += cos(a) * 2; y += sin(a) * 2; pts.push([x, y]); }
      return pts;
    }
    // a lit drop (wax, a crumb, a dust clump) at world point (cx, cy), screen-space light
    const drop = (B, R, cx, cy, rx, ry, a0) => {
      B.ell(cx + 0.4, cy + 0.5, rx, ry, (x, y, X, Y) => B.tone(R, (a0 ?? 0.56) - 0.3, X, Y));
      B.ell(cx, cy, rx, ry, (x, y, X, Y, u, v) => B.tone(R, (a0 ?? 0.56) + (-u * 0.8 - v) * 0.3 + (u * u + v * v > 0.7 && u + v > 0 ? -0.14 : 0), X, Y));
    };
    const seedP = { def: 1, min: 1, max: 99, step: 1 };
    const prm = (o) => Object.assign({}, o || {}, { seed: seedP });
    const sz = (def, lo, hi) => ({ def, min: lo, max: hi, step: 1 });

    const NAMES = [];
    const piece = (name, d) => { SL.piece(name, Object.assign({ lib: "wear", decal: true, era: "1890s", group: "Wear and decals" }, d)); NAMES.push(name); };
    const FL = (name, label, d) => piece(name, Object.assign({ label, cat: "Wear/Floor", mount: "flat", layer: "floor-decal", solid: false, against: "free", rots: ROTS8.slice() }, d));
    const WA = (name, label, d) => piece(name, Object.assign({ label, cat: "Wear/Wall", mount: "wall", layer: "wall-decal", against: "wall", rots: ["S"], z: 0 }, d));
    const FLOORPAL = (reg) => ({ oak: { [reg]: "#9a7250" }, pine: { [reg]: "#b89060" }, walnut: { [reg]: "#5c4030" }, stone: { [reg]: "#8a8690" } });

    // ============================================================================================ FLOOR
    FL("wear_blemish_floor", "Blemishes (floor)", { states: ["few", "many"], regions: { stain: "wearBlemish" }, palettes: FLOORPAL("stain"),
      params: prm({ w: sz(24, 6, 120), d: sz(16, 6, 120) }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), n = st === "many" ? 8 : 3, L = [];
        for (let i = 0; i < n; i++) L.push({ x: (r() - 0.5) * (P.w - 6), y: -P.d / 2 + (r() - 0.5) * (P.d - 6), r: 1.3 + r() * 2.2, ry: 1 + r() * 1.6, s: i });
        return fdecal(ctx, P.w, P.d, (u, v, X, Y, q, B) => { const f = spots(L, u, v, 0.7); if (f <= 0 || !on(B, X, Y, 0.2 + f * 1.3)) return null; return B.tone(R.stain, f > 0.5 ? 0.36 : 0.56, X, Y); });
      } });

    FL("wear_scuffs", "Scuffs and heel marks", { states: ["light", "heavy"], regions: { stain: "wearScuff", detail: "wearScratch" },
      palettes: { oak: { stain: "#76624f", detail: "#d6b688" }, walnut: { stain: "#3e3028", detail: "#a07c5a" }, stone: { stain: "#5a5660", detail: "#c4c0c8" } },
      params: prm({ w: sz(28, 8, 120), d: sz(18, 6, 120) }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), heavy = st === "heavy", n = heavy ? 9 : 4, ns = heavy ? 5 : 2;
        const H = []; for (let i = 0; i < n; i++) H.push({ x: (r() - 0.5) * (P.w - 6), y: -P.d / 2 + (r() - 0.5) * (P.d - 4), a: r() * PI * 2, rr: 1.6 + r() * 1.2, span: 0.9 + r() * 0.9, dark: heavy && i % 3 === 0 });
        return fdecal(ctx, P.w, P.d, (u, v, X, Y, q, B) => {   // heel marks: rubbed crescents (the curve of a heel)
          for (const h of H) { const dd = hypot(u - h.x, v - h.y), da = abs(md(atan2(v - h.y, u - h.x) - h.a + PI, PI * 2) - PI), e = abs(dd - h.rr), th = max(0.55, q * 0.5) * (1 - da / h.span * 0.6); if (da < h.span && e < th) return on(B, X, Y, da > h.span * 0.7 ? 0.5 : 0.95) ? B.tone(R.stain, h.dark ? 0.2 : 0.36, X, Y) : null; }
          return null;
        }, (B, map) => {
          for (let i = 0; i < ns; i++) {   // pale scratches (straight, faint)
            const x = (r() - 0.5) * (P.w - 8), y = -P.d / 2 + (r() - 0.5) * (P.d - 4), a = (r() - 0.5) * 1.2, L = 3 + r() * 5;
            poly(B, [map(x - cos(a) * L / 2, y - sin(a) * L / 2), map(x + cos(a) * L / 2, y + sin(a) * L / 2)], broken(B, R.detail, 0.6, 0.35, i));
          }
        });
      } });

    // a spill: tea / wine / coffee — a wet-edge rim (the dried tide line) round a thin veil
    FL("wear_stain_spill", "Spill stain (tea, wine, coffee)", { states: ["small", "large"], regions: { stain: "wearTea" },
      palettes: { tea: { stain: "#a87a4c" }, wine: { stain: "#94505c" }, coffee: { stain: "#6e4a32" }, berry: { stain: "#7a4a78" } }, params: prm(),
      foot: () => ({ w: 26, d: 18 }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), big = st === "large", w = big ? 26 : 14, d = big ? 18 : 10, L = [{ x: 0, y: -d / 2, r: w * 0.3, ry: d * 0.3, s: 1 }];
        for (let i = 0; i < (big ? 3 : 1); i++) { const a = r() * PI * 2; L.push({ x: cos(a) * w * 0.18, y: -d / 2 + sin(a) * d * 0.16, r: w * (0.14 + r() * 0.1), ry: d * (0.14 + r() * 0.1), s: i + 2 }); }
        const D = []; for (let i = 0; i < (big ? 6 : 2); i++) { const a = r() * PI * 2, rr = 0.42 + r() * 0.08; D.push({ x: cos(a) * w * rr, y: -d / 2 + sin(a) * d * rr, r: 0.6 + r() * 0.7, s: 0 }); }
        return fdecal(ctx, w, d, (u, v, X, Y, q, B) => {
          const f = spots(L, u, v, 0.45), g = spots(D, u, v, 0);
          if (g > 0) return B.tone(R.stain, 0.42, X, Y);
          if (f <= 0) return null;
          if (f < (B.three ? 0.1 : 0.16)) return on(B, X, Y, 0.85) ? B.tone(R.stain, 0.3, X, Y) : null;   // the dried tide line
          if (f < (B.three ? 0.16 : 0.2)) return null;                                                 // a hair of floor inside it
          return B.tone(R.stain, B.three && vn(u * 0.7, v * 0.7, P.seed) > 0.7 ? 0.36 : 0.56, X, Y);
        });
      } });

    FL("wear_stain_grease", "Grease stain", { states: ["small", "large"], regions: { stain: "wearGrease" },
      palettes: { lard: { stain: "#8a7454" }, "lamp oil": { stain: "#6e6450" }, "axle grease": { stain: "#4a4440" } }, params: prm(), foot: () => ({ w: 22, d: 14 }),
      paint(ctx) {
        const { R, st, P, rot } = ctx, r = rng(P.seed), big = st === "large", w = big ? 22 : 12, d = big ? 14 : 8, ul = upLeft(rot);
        const L = [{ x: 0, y: -d / 2, r: w * 0.4, ry: d * 0.38, s: 3 }]; if (big) L.push({ x: (r() - 0.5) * w * 0.4, y: -d / 2 + (r() - 0.5) * d * 0.3, r: w * 0.25, ry: d * 0.3, s: 4 });
        return fdecal(ctx, w, d, (u, v, X, Y, q, B) => {
          const f = spots(L, u, v, 0.35); if (f <= 0) return null;
          const du = u / (w * 0.4), dv = (v + d / 2) / (d * 0.38), sheen = abs(du * ul[0] + dv * ul[1] - 0.5) < 0.12 && f > 0.3 && abs(du * ul[1] - dv * ul[0]) < 0.4;
          if (sheen) return on(B, X, Y, 0.7) ? B.tone(R.stain, 0.82, X, Y) : null;
          return soft(B, X, Y, f, 0.3) ? B.tone(R.stain, f > 0.6 ? 0.34 : 0.56, X, Y) : null;
        });
      } });

    FL("wear_stain_ink", "Ink blot and splash", { states: ["small", "large"], regions: { stain: "wearInk" },
      palettes: { "iron-gall blue": { stain: "#4c5a84" }, black: { stain: "#3a343e" }, "red ink": { stain: "#a2443e" }, violet: { stain: "#5e4a7e" } }, params: prm(), foot: () => ({ w: 20, d: 14 }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), big = st === "large", w = big ? 20 : 12, d = big ? 14 : 9, cr = big ? 2.8 : 1.8;
        const L = [{ x: 0, y: -d / 2, r: cr, s: 5 }], D = [];
        if (big) L.push({ x: cr * 1.1, y: -d / 2 + cr * 0.5, r: cr * 0.6, s: 6 });
        for (let i = 0; i < (big ? 12 : 6); i++) { const a = r() * PI * 2, dd = cr * (1.5 + r() * 1.6); D.push({ x: cos(a) * dd, y: -d / 2 + sin(a) * dd * 0.8, r: 0.35 + r() * (big ? 0.7 : 0.45), ry: 0.35 + r() * 0.4, s: 0 }); }
        if (big) for (let i = 0; i < 4; i++) D.push({ x: -w * 0.42 + i * 1.6, y: -d / 2 - cr * 1.8 + i * 0.4, r: 0.4 + i * 0.12, s: 0 });
        return fdecal(ctx, w, d, (u, v, X, Y, q, B) => {
          const f = spots(L, u, v, 0.5), g = spots(D, u, v, 0), th = B.three ? 0 : -0.25;
          if (g > th) return B.tone(R.stain, 0.36, X, Y);
          if (f <= 0) return null;
          return B.tone(R.stain, f < 0.22 ? 0.26 : on(B, X, Y, 0.5) ? 0.5 : 0.44, X, Y);
        });
      } });

    FL("wear_scorch_floor", "Scorch marks (ember burns)", { states: ["light", "heavy"], regions: { stain: "wearScorch" }, palettes: { oak: { stain: "#7a5038" }, pine: { stain: "#8e5e3c" }, stone: { stain: "#5a5250" } },
      params: prm({ w: sz(24, 8, 80), d: sz(16, 6, 80) }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), heavy = st === "heavy", E = [];
        for (let i = 0; i < (heavy ? 7 : 5); i++) E.push({ x: (r() - 0.5) * (P.w - 4), y: -P.d / 2 + (r() - 0.5) * (P.d - 4), r: 0.7 + r() * 0.8, s: 0 });
        const L = heavy ? [{ x: 0, y: -P.d / 2, r: P.w * 0.28, ry: P.d * 0.3, s: 2 }] : [];
        return fdecal(ctx, P.w, P.d, (u, v, X, Y, q, B) => {
          const e = spots(E, u, v, 0.3);
          if (e > 0.6) return B.tone(R.stain, 0.3, X, Y);                                          // an ember's burn: a dark pip …
          if (e > 0.15) return on(B, X, Y, 0.85) ? B.tone(R.stain, 0.56, X, Y) : null;             // … in a brown scorch
          if (e > -0.25 && on(B, X, Y, 0.3)) return B.tone(R.stain, 0.8, X, Y);
          const f = spots(L, u, v, 0.9); if (f <= 0) return null;
          if (f > 0.62) { const cr = abs(sin(u * 1.7 + sin(v * 1.3) * 2)) < 0.16 || abs(sin(v * 2.1 + u * 0.4)) < 0.1; return B.tone(R.stain, cr ? 0.06 : 0.3, X, Y); }   // char, crazed
          if (f > 0.3) return soft(B, X, Y, f - 0.3, 0.12) ? B.tone(R.stain, 0.56, X, Y) : B.tone(R.stain, 0.8, X, Y);
          return on(B, X, Y, f * 2) ? B.tone(R.stain, 0.8, X, Y) : null;
        });
      } });

    FL("wear_water_rings", "Water rings (cups and mugs)", { states: ["single", "overlapping"], regions: { stain: "wearRing" },
      palettes: { "white haze": { stain: "#d6bc92" }, dark: { stain: "#8a6a4a" }, coffee: { stain: "#7a5a3e" } }, params: prm(), foot: () => ({ w: 16, d: 12 }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), C = [{ x: 0, y: -6, r: 3.3 }];
        if (st === "overlapping") C.push({ x: 2.6 + r(), y: -4.6 - r(), r: 2.7 }, { x: -2.4 - r(), y: -7.6 + r(), r: 3.7 });
        return fdecal(ctx, 16, 12, (u, v, X, Y, q, B) => {
          const th = max(0.42, q * 0.5);
          for (const c of C) { const dd = hypot(u - c.x, v - c.y), e = abs(dd - c.r), ang = atan2(v - c.y, u - c.x); if (e < th && vn(ang * 2.2 + c.r * 3, c.r, 1) > 0.32) { const lit = -((u - c.x) * 0.7 + (v - c.y) * 0.7) > c.r * 0.5; return B.tone(R.stain, lit ? 0.8 : 0.56, X, Y); } }
          return null;
        });
      } });

    // cracks: a groove — its dark core, its far (lower-right) wall lit
    const CRACK_ST = ["hairline", "spread", "branching"];
    function drawCrack(B, map, R, st, P, rot, vert) {
      const r = rng(P.seed), q = 1 / B.k, main = crackPath(r, P.len, (st === "hairline" ? 1.4 : 2) * (B.three ? 1 : 1.7)), toP = (p) => (vert ? map(p[1], p[0]) : map(p[0], p[1]));
      const lines = [{ pts: main.map(toP), w: st === "hairline" ? 0 : 1 }];
      if (st === "branching") for (let i = 0; i < (B.three ? 3 : 2); i++) { const k = 2 + floor(r() * (main.length - 4)), p = main[k], ang = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6) + (r() < 0.5 ? 0 : PI); lines.push({ pts: branch(r, p[0], p[1], ang, 4 + r() * 6).map(toP), w: 0 }); }
      if (st === "spread") for (let i = 0; i < 2; i++) { const k = 1 + floor(r() * (main.length - 2)), p = main[k]; lines.push({ pts: branch(r, p[0], p[1], (r() < 0.5 ? 0.6 : -0.6) + (r() < 0.5 ? 0 : PI), 3 + r() * 3).map(toP), w: 0 }); }
      for (const ln of lines) if (ln.w) poly(B, ln.pts.map((p) => [p[0] + q, p[1] + q]), (i, n, X, Y) => B.tone(R.lip, 0.8, X, Y));   // the lit far wall
      for (const ln of lines) {
        poly(B, ln.pts, (i, n, X, Y) => (ln.w === 0 && hash(X, Y + 3) < (B.three ? 0.12 : 0.1) ? null : B.tone(R.detail, ln.w ? 0.08 : 0.3, X, Y)));
        if (ln.w && B.three) poly(B, ln.pts.slice(2, -2).map((p) => [p[0] + q, p[1]]), (i, n, X, Y) => (hash(X * 3, Y) < 0.4 ? null : B.tone(R.detail, 0.3, X, Y)));
      }
    }
    FL("wear_crack_floor", "Crack (floor boards, stone, plaster floor)", { states: CRACK_ST, regions: { detail: "wearCrack", lip: "wearCrackLip" },
      palettes: { oak: { detail: "#544438", lip: "#d4ac78" }, pine: { detail: "#6a4e36", lip: "#ecc898" }, stone: { detail: "#4c4852", lip: "#c8c4cc" }, walnut: { detail: "#2e221c", lip: "#9a6a4a" } },
      params: prm({ len: sz(28, 8, 120) }), foot: (P) => ({ w: P.len, d: 10 }),
      paint(ctx) { const { R, st, P, rot } = ctx; return fdecal(ctx, P.len + 2, 12, null, (B, map) => drawCrack(B, (x, y) => map(x, -6 + y), R, st, P, rot, false)); } });

    FL("wear_dust", "Dust (spots and a film)", { states: ["light", "thick"], regions: { dust: "wearDust" }, palettes: { grey: { dust: "#dcd2c0" }, "coal dust": { dust: "#8a8284" }, "red earth": { dust: "#c49a78" } },
      params: prm({ w: sz(28, 8, 160), d: sz(18, 6, 160) }),
      paint(ctx) {
        const { R, st, P } = ctx, thick = st === "thick", s = P.seed;
        return fdecal(ctx, P.w, P.d, (u, v, X, Y, q, B) => {
          const e = 1 - hypot(u / (P.w / 2), (v + P.d / 2) / (P.d / 2)); if (e <= 0) return null;
          const f = (fbm(u * 0.22 + s * 5, v * 0.22, s) - (thick ? 0.28 : 0.4)) * 2.2 * min(1, e * 2.5);
          if (f <= 0) return null;
          const lump = vn(u * 0.8 + s, v * 0.8, s + 4);
          if (thick && f > 0.45 && lump > 0.66) return B.tone(R.dust, lump > 0.84 ? 0.8 : 0.56, X, Y);   // matted clumps
          return speck(B, X, Y, f * (thick ? 0.75 : 0.42)) ? B.tone(R.dust, 0.56, X, Y) : null;
        });
      } });

    FL("wear_dust_bunnies", "Dust bunnies", { states: ["one", "three", "many"], regions: { dust: "wearFluff", detail: "wearShade" }, palettes: { grey: { dust: "#c8c0b4" }, "lint and hair": { dust: "#c8b8a8" }, "sooty": { dust: "#a09894" } },
      params: prm({ w: sz(28, 10, 120), d: sz(16, 8, 120) }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), n = st === "one" ? 1 : st === "three" ? 3 : 8, Lp = [];
        for (let i = 0; i < n; i++) Lp.push({ x: n === 1 ? 0 : (r() - 0.5) * (P.w - 8), y: n === 1 ? -P.d / 2 : -P.d / 2 + (r() - 0.5) * (P.d - 7), rad: (n === 1 ? 2.6 : 1.4 + r() * 1.3), s: i });
        Lp.sort((a, b) => a.y - b.y);
        return fdecal(ctx, P.w, P.d, null, (B, map) => {
          for (const b of Lp) {   // a grey fluff ball: two or three soft lobes, ragged, lit up-left, a hair or two
            const [cx, cy] = map(b.x, b.y), rad = b.rad, lobes = [[0, 0, 1], [rad * 0.55, rad * 0.25, 0.7], [-rad * 0.5, rad * 0.3, 0.6]].slice(0, rad > 1.8 ? 3 : 2);
            B.line(cx - rad * 0.6, cy + rad * 0.55, cx + rad * 0.9, cy + rad * 0.55, (i, n, X, Y) => (on(B, X, Y, 0.6) ? B.tone(R.detail, 0.56, X, Y) : null));   // its shadow
            for (const [ox, oy, s] of lobes) B.ell(cx + ox, cy + oy - rad * 0.2, rad * s, rad * s * 0.8, (x, y, X, Y, u, v) => { if (u * u + v * v > 0.6 && hash(X + b.s * 9, Y) > 0.5) return null; return B.tone(R.dust, 0.5 + (-u * 0.8 - v) * 0.22 + (B.three && hash(X, Y + b.s) > 0.8 ? -0.14 : 0), X, Y); });
            if (B.three) { const a = b.s * 2.1 + 0.6; B.line(cx + cos(a) * rad, cy + sin(a) * rad * 0.7, cx + cos(a) * (rad + 1.3), cy + sin(a) * (rad * 0.7 + 0.6), B.tone(R.dust, 0.3, 0, 0)); }
          }
        });
      } });

    // footprints: a trail of steps walking toward the front edge (the S view walks toward the camera)
    function trail(ctx, len, step, side, shape, o) {
      o = o || {};
      const { R, P, st } = ctx, r = rng(P.seed), few = st === "few", steps = [];
      step *= o.sc || 1.3; side *= o.sc || 1.3;
      const n = few ? 3 : max(2, floor((len - 4) / step));
      for (let i = 0; i < n; i++) { const y = -len + 5 + (few ? (len - 10) * 0.25 : 0) + i * step + step * 0.3, sd = i % 2 ? 1 : -1; steps.push({ x: sd * side + (r() - 0.5) * 0.5, y, sd, a: (r() - 0.5) * (o.jitter || 0.15) + sd * (o.toe || 0.08), fade: 1 - (i / max(1, n - 1)) * (o.fade ?? 0.5) }); }
      const W = o.w || 10;
      return fdecal(ctx, W, len, (u, v, X, Y, q, B) => {
        for (const s of steps) {
          const du = u - s.x, dv = v - s.y, sc = o.sc || 1.3; if (abs(du) > 4 * sc || abs(dv) > 4.5 * sc) continue;
          const c = cos(s.a), sn = sin(s.a), px = (du * c - dv * sn) / sc, py = (du * sn + dv * c) / sc;   // print-local: py along the heading (+ toward the front)
          const k = shape(px * s.sd, py, q / sc, B, s, ctx.sc);
          if (!k) continue;
          if (o.cov && !on(B, X, Y, o.cov)) return null;
          const a = k > 1 ? 0.3 : (o.a ?? 0.5) + (s.fade < 0.7 ? 0.32 : 0);   // the prints wear paler as they go
          return B.tone(R.earth, a, X, Y);
        }
        if (o.extra) return o.extra(u, v, X, Y, q, B, steps);
        return null;
      });
    }
    const inE = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
    const segD = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return hypot(px - ax - dx * t, py - ay - dy * t); };
    // the prints as hand-set pixel stamps (rows run heel → toe, toward the front; '#' a mark), one cell = one canvas px at
    // scale 1 in either look (3D and 2D have their own, the 2D ones fewer and chunkier); sampled through the yaw
    const stamp = (S3, S2) => (x, y, q, B, s, sc) => { const S = B.three ? S3 : S2, kk = B.k / (sc || 1), c = floor(x * kk + S[0].length / 2), r = floor(y * kk + S.length / 2); return r >= 0 && r < S.length && c >= 0 && c < S[0].length && S[r][c] === "#" ? 1 : 0; };
    const PR = {
      // (x mirrored per foot: the big toe inside)
      bare: stamp([".##.", "####", ".##.", "..##", ".###", "####", "....", "##.#"], [".#.", ".##", "###", "#.#"]),
      boot: stamp([".##.", "####", "....", ".##.", "####", "####", "####", ".##."], [".#.", "...", "###", "###"]),
      paw: stamp([".###.", "#####", ".###.", ".....", "#...#", ".#.#."], ["###", "#.#"]),
      chicken: (x, y, q, B) => { const th = max(0.42, q * 0.45); if (segD(x, y, 0, -0.4, 0, 2.4) < th || segD(x, y, 0, -0.4, -1.5, 1.6) < th || segD(x, y, 0, -0.4, 1.5, 1.6) < th || segD(x, y, 0, -0.4, 0, -1.4) < th) return 1; return 0; },
    };
    const PRINTPAL = { mud: { earth: "#826246" }, flour: { earth: "#f6f2e8" }, dust: { earth: "#d8ccb8" }, wet: { earth: "#7a6656" }, soot: { earth: "#5c5254" } };
    for (const [name, label, shape, step, side, w] of [["wear_prints_bare", "Bare footprints", "bare", 10, 2.2, 12], ["wear_prints_boot", "Boot prints", "boot", 10.5, 2.4, 12], ["wear_prints_paw", "Paw prints (dog / cat)", "paw", 7, 2, 11], ["wear_prints_chicken", "Chicken tracks", "chicken", 4.5, 1, 11]])
      FL(name, label, { states: ["trail", "few"], regions: { earth: "wearMud" }, palettes: PRINTPAL, params: prm({ len: sz(40, 12, 160) }), foot: (P) => ({ w, d: P.len }),
        paint(ctx) { const ch = shape === "chicken"; return trail(ctx, ctx.P.len, step, side, PR[shape], { w, sc: ch ? 1.3 : 1, jitter: ch ? 0.5 : 0.08, toe: ch ? 0.08 : 0.04, fade: ch ? 0.15 : 0.4 }); } });

    // mud tracks: muddy boots, mud clods flung off, the prints wearing paler toward the front
    FL("wear_mud_tracks", "Mud tracks (muddy boots)", { states: ["fresh", "dried"], regions: { earth: "wearMud" }, palettes: { mud: { earth: "#826246" }, clay: { earth: "#a2644a" }, "black soil": { earth: "#4e4238" } },
      params: prm({ len: sz(44, 14, 200) }), foot: (P) => ({ w: 14, d: P.len }),
      paint(ctx) {
        const { P, st } = ctx, dried = st === "dried", r = rng(P.seed + 50), C = [];
        for (let i = 0; i < floor(P.len / 4); i++) C.push({ x: (r() - 0.5) * 9, y: -P.len + 2 + r() * (P.len - 4), r: 0.4 + r() * 0.6, s: 0 });
        const c2 = Object.assign({}, ctx, { st: "trail" });
        return trail(c2, P.len, 10.5, 2.4, (x, y, q, B, s, sc) => { const k = PR.boot(x, y, q, B, s, sc); if (!k) return 0; const c = sc / B.k; if (!dried && PR.boot(x - c, y, q, B, s, sc) && PR.boot(x + c, y, q, B, s, sc) && PR.boot(x, y - c, q, B, s, sc) && PR.boot(x, y + c, q, B, s, sc)) return 2; if (dried && B.three && hash(floor(x * 3), floor(y * 3)) > 0.8) return 0; return k; },
          { w: 14, sc: 1, cov: 0, a: dried ? 0.62 : 0.5, fade: 0.35, extra: (u, v, X, Y, q, B) => (spots(C, u, v, 0) > (B.three ? 0 : -0.3) ? B.tone(ctx.R.earth, dried ? 0.8 : 0.36, X, Y) : null) });
      } });

    FL("wear_flour_spill", "Spilled flour", { states: ["small", "spread", "footprints"], regions: { dust: "wearFlour" }, palettes: { flour: { dust: "#f6f2e8" }, cornmeal: { dust: "#f2d88a" }, sugar: { dust: "#fbfaf4" }, ash: { dust: "#c8c2bc" } },
      params: prm(), foot: () => ({ w: 30, d: 34 }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), small = st === "small", fp = st === "footprints", w = small ? 14 : 30, d = small ? 10 : fp ? 34 : 22, cy = small ? -5 : fp ? -24 : -14;
        const L = [{ x: 0, y: cy, r: small ? 4 : 7, ry: small ? 3 : 5, s: 1 }];
        if (!small) for (let i = 0; i < 3; i++) { const a = r() * PI * 2; L.push({ x: cos(a) * 5, y: cy + sin(a) * 3, r: 3 + r() * 3, ry: 2 + r() * 2, s: i + 2 }); }
        const S = fp ? [[-2.4, -12.5, 1], [2, -4.5, -1]] : [], ul = upLeft(ctx.rot), sc = 1;   // flour prints walking off toward the front
        return fdecal(ctx, w, d, (u, v, X, Y, q, B) => {
          for (const [sx, sy, sd] of S) if (PR.bare((u - sx) * sd, v - sy, q, B, null, ctx.sc)) return sy > -6 && !on(B, X, Y, 0.75) ? null : B.tone(R.dust, 0.56, X, Y);
          const f = spots(L, u, v, 0.8);
          if (S.length && f > 0 && PR.bare(-(u + 1.5), v - (cy - 1), q, B, null, ctx.sc)) return B.tone(R.dust, 0.3, X, Y);   // a pressed print in it
          if (f > 0.3) { const h = spots(L, u + ul[0] * 1.5, v + ul[1] * 1.5, 0.8); return B.tone(R.dust, f > 0.55 && h < f ? 0.86 : h > f + 0.04 ? 0.36 : 0.56, X, Y); }   // the heap: lit up-left
          if (f > 0) return soft(B, X, Y, f, 0.3) ? B.tone(R.dust, 0.56, X, Y) : null;
          if (f > -0.45 && speck(B, X, Y, 0.12)) return B.tone(R.dust, 0.56, X, Y);   // a dusting round it
          return null;
        });
      } });

    FL("wear_puddle", "Puddle", { states: ["small", "large", "ripple"], regions: { water: "wearWater" }, palettes: { water: { water: "#9fb2b6" }, muddy: { water: "#9a8a72" }, "rain grey": { water: "#98a4ac" } },
      params: prm(), foot: () => ({ w: 26, d: 16 }),
      paint(ctx) {
        const { R, st, P, rot } = ctx, r = rng(P.seed), small = st === "small", w = small ? 12 : 26, d = small ? 8 : 16, ul = upLeft(rot);
        const L = [{ x: 0, y: -d / 2, r: w * 0.36, ry: d * 0.34, s: 1 }];
        if (!small) for (let i = 0; i < 3; i++) { const a = r() * PI * 2; L.push({ x: cos(a) * w * 0.18, y: -d / 2 + sin(a) * d * 0.16, r: w * (0.16 + r() * 0.08), ry: d * (0.16 + r() * 0.08), s: i + 2 }); }
        const rip = st === "ripple" ? { x: w * 0.06, y: -d / 2 + 0.5 } : null;
        return fdecal(ctx, w, d, (u, v, X, Y, q, B) => {
          const f = spots(L, u, v, 0.4); if (f <= 0) return null;
          const s = q * 1.1, gUL = spots(L, u + ul[0] * s, v + ul[1] * s, 0.4), gDR = spots(L, u - ul[0] * s, v - ul[1] * s, 0.4);
          if (gUL <= 0) return B.tone(R.water, 0.86, X, Y);           // the lit rim (up-left)
          if (gDR <= 0) return B.tone(R.water, 0.3, X, Y);            // the meniscus (down-right)
          if (rip) { const dx = u - rip.x, dy = (v - rip.y) * 1.4, dd = hypot(dx, dy); for (const rr of [1.4, 3.4, 5.6]) if (abs(dd - rr) < max(0.42, q * 0.45)) return B.tone(R.water, (dx * ul[0] + dy * ul[1]) > 0 ? 0.3 : 0.86, X, Y); }
          const side = (u * ul[0] + (v + d / 2) * ul[1]) / (w * 0.3);   // + toward the upper left
          if (side > 0.05 && f > 0.2 && Y % 3 === 1 && hash(floor(X / 3), Y) > 0.45) return B.tone(R.water, 0.86, X, Y);   // the window's light on it
          return B.tone(R.water, side < -0.45 && f > 0.15 && on(B, X, Y, 0.5) ? 0.36 : 0.52, X, Y);
        });
      } });

    // moss in the joints of a stone floor (a network of grout lines), creeping over the stone edges when thick
    FL("wear_moss_floor", "Moss between stones", { states: ["sparse", "thick"], regions: { moss: "wearMoss" }, palettes: { green: { moss: "#7c944a" }, "dry moss": { moss: "#a4a060" }, lichen: { moss: "#a8b49a" } },
      params: prm({ w: sz(26, 8, 120), d: sz(18, 6, 120) }),
      paint(ctx) {
        const { R, st, P } = ctx, thick = st === "thick", g = 7, sd = P.seed;
        return fdecal(ctx, P.w, P.d, (u, v, X, Y, q, B) => {
          const e = 1 - hypot(u / (P.w / 2), (v + P.d / 2) / (P.d / 2)); if (e <= 0) return null;
          const cx = floor(u / g), cy = floor(v / g); let d1 = 1e9, d2 = 1e9;
          for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const qx = (cx + i + 0.5 + (hash(cx + i + sd, cy + j) - 0.5) * 0.8) * g, qy = (cy + j + 0.5 + (hash(cy + j + 7, cx + i + sd) - 0.5) * 0.8) * g, dd = hypot(u - qx, v - qy); if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd; }
          const gd = (d2 - d1) / 2, n = fbm(u * 0.3 + sd, v * 0.3, sd) + e * 0.5 - (thick ? 0.35 : 0.55);
          const lim = (thick ? 1.05 : 0.6) * max(1, q * 0.7);
          if (gd > lim || n <= 0) return null;
          const lump = vn(u * 0.9, v * 0.9, sd + 2), lit = lump - vn(u * 0.9 - 0.7, v * 0.9 - 0.7, sd + 2);
          return B.tone(R.moss, 0.52 + lit * 1.4 + (gd > lim * 0.7 ? -0.18 : 0), X, Y);
        });
      } });

    FL("wear_knot", "Knot and knot hole (boards)", { states: ["knot", "hole", "pair"], regions: { wood: "wearKnot", detail: "wearHole", lip: "wearBoard" },
      palettes: { oak: { wood: "#82562e", lip: "#bc8e5c" }, pine: { wood: "#a86c3a", lip: "#d8ac72" }, walnut: { wood: "#4e3020", lip: "#8a5e40" } }, params: prm(), foot: () => ({ w: 20, d: 8 }),
      paint(ctx) {
        const { R, st, rot } = ctx, ul = upLeft(rot), K2 = st === "pair" ? [[-4.5, -4.6, 1.1], [5, -3.6, 0.8]] : [[0, -4, 1.4]];
        return fdecal(ctx, 20, 8, (u, v, X, Y, q, B) => {
          for (const [kx, ky, s] of K2) {
            const du = (u - kx) / (2.6 * s), dv = (v - ky) / (1.4 * s), rr = hypot(du, dv);
            if (st === "hole" && rr < 0.75) { const lu = du * ul[0] + dv * ul[1]; if (rr > 0.5 && lu < -0.1) return B.tone(R.lip, 0.84, X, Y); return B.tone(R.detail, lu > 0.2 ? 0.02 : 0.2, X, Y); }
            if (rr < 0.4) return B.tone(R.wood, 0.1, X, Y);
            if (rr < 1.05) return B.tone(R.wood, md(rr * 3.2, 1) < 0.45 ? 0.3 : 0.56, X, Y);
            if (rr < 1.9 && abs(dv) > 0.55) { const bow = (abs(v - ky) - 1.4 * s * 0.9) - 1.1 * s * Math.exp(-((u - kx) ** 2) / (6 * s)); if (abs(md(bow, 2.4) - 1.2) < 0.36 && on(B, X, Y, 0.8)) return B.tone(R.wood, 0.56, X, Y); }
          }
          return null;
        });
      } });

    FL("wear_wax_drips", "Candle-wax drips", { states: ["few", "many", "puddle"], regions: { wax: "wearWax" }, palettes: { tallow: { wax: "#f4ead0" }, beeswax: { wax: "#ecc870" }, "red Christmas": { wax: "#c8524a" }, bayberry: { wax: "#9ab48a" } },
      params: prm(), foot: () => ({ w: 16, d: 12 }),
      paint(ctx) {
        const { R, st, P, rot } = ctx, r = rng(P.seed), n = st === "few" ? 4 : st === "many" ? 10 : 5, D = [], ul = upLeft(rot);
        for (let i = 0; i < n; i++) D.push([(r() - 0.5) * 11, -6 + (r() - 0.5) * 7, 0.7 + r() * (i === 0 ? 1.2 : 0.7)]);
        const pud = st === "puddle" ? [{ x: -1, y: -6.5, r: 4.5, ry: 3, s: 2 }, { x: 2, y: -5, r: 2.6, ry: 2, s: 3 }] : null;
        return fdecal(ctx, 16, 12, pud ? (u, v, X, Y, q, B) => { const f = spots(pud, u, v, 0.5); if (f <= 0) return null; const s = q * 1.1; if (spots(pud, u + ul[0] * s, v + ul[1] * s, 0.5) <= 0) return B.tone(R.wax, 0.86, X, Y); if (spots(pud, u - ul[0] * s, v - ul[1] * s, 0.5) <= 0) return B.tone(R.wax, 0.3, X, Y); return B.tone(R.wax, 0.56, X, Y); } : null,
          (B, map) => { for (const [x, y, rr] of D) { const [cx, cy] = map(x, y); drop(B, R.wax, cx, cy, rr, rr * 0.75, 0.6); } });
      } });

    FL("wear_worn_path", "Worn path in the boards", { states: ["light", "heavy"], regions: { wood: "wearWorn" }, palettes: { oak: { wood: "#dab686" }, pine: { wood: "#eccc94" }, walnut: { wood: "#9a7458" }, stone: { wood: "#c4c0c8" } },
      params: prm({ len: sz(56, 12, 240), w: sz(14, 4, 48) }), foot: (P) => ({ w: P.w, d: P.len }),
      paint(ctx) {
        const { R, st, P } = ctx, heavy = st === "heavy", sd = P.seed;
        return fdecal(ctx, P.w, P.len, (u, v, X, Y, q, B) => {
          const y = -v, end = min(y, P.len - y) / 8, across = abs(u + (fbm(v * 0.08 + sd, sd, sd) - 0.5) * P.w * 0.4) / (P.w / 2);
          const c = (1 - across) * min(1, end) * (heavy ? 1.1 : 0.62) + (fbm(u * 0.4, v * 0.15, sd + 1) - 0.5) * 0.5;
          if (c <= 0.05) return null;
          if (heavy && c > 0.5 && hash(floor(u * 1.5) + sd, floor(v / 5)) > 0.8) return B.tone(R.wood, 0.86, X, Y);   // scratches along the way
          if (!heavy && fbm(u * 0.5 + sd, v * 0.12, sd + 7) < 0.42) return null;   // (light: patchy)
          return soft(B, X, Y, c - 0.05, 0.3) ? B.tone(R.wood, c > 0.8 ? 0.8 : 0.56, X, Y) : null;
        });
      } });

    // ============================================================================================ WALL
    WA("wear_blemish_wall", "Smudges and grubby hand prints", { states: ["few", "many", "hands"], regions: { stain: "wearSmudge" }, palettes: { grubby: { stain: "#d0be9c" }, sooty: { stain: "#a09890" }, jam: { stain: "#c48a86" } },
      params: prm({ w: sz(24, 8, 80), h: sz(16, 6, 60) }), z: 10,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), n = st === "many" ? 8 : st === "few" ? 3 : 1, L = [];
        for (let i = 0; i < n; i++) L.push({ x: 3 + r() * (P.w - 6), y: 3 + r() * (P.h - 6), r: 1.2 + r() * 2.2, ry: 1 + r() * 1.5, s: i });
        const H = st === "hands" ? [[P.w * 0.3, P.h * 0.45, 0.1], [P.w * 0.65, P.h * 0.62, -0.25]] : [];
        return wdecal(ctx, P.w, P.h, (B) => B.rect(0, 0, P.w, P.h, (x, y, X, Y) => {
          for (const [hx, hy, a] of H) {   // a child's hand: palm, four fingers, a thumb
            const c = cos(a), s = sin(a), px = (x - hx) * c + (y - hy) * s, py = -(x - hx) * s + (y - hy) * c, th = max(0.42, 0.3 / B.k);
            if (inE(px, py, 0, 0, 1.4, 1.3) || segD(px, py, -1.6, 0.2, -2.4, -0.8) < th || [-0.9, -0.3, 0.3, 0.9].some((fx, i) => segD(px, py, fx, -0.8, fx * 1.3, -2.6 + abs(i - 1.5) * 0.4) < th)) return on(B, X, Y, 0.85) ? B.tone(R.stain, 0.5, X, Y) : null;
          }
          const f = spots(L, x, y, 0.8); if (f <= 0) return null;
          return on(B, X, Y, 0.15 + f * 1.1) ? B.tone(R.stain, f > 0.5 ? 0.36 : 0.56, X, Y) : null;
        }));
      } });

    WA("wear_scuffs_wall", "Scuffs low on the wall", { states: ["light", "heavy"], regions: { stain: "wearScuffWall", lip: "wearLip" }, palettes: { "on plaster": { stain: "#b8a68a", lip: "#f0e0bf" }, "on paper": { stain: "#a89a8a", lip: "#f6ead2" }, "on dark boards": { stain: "#5e4a3a", lip: "#c49a6a" } },
      params: prm({ w: sz(28, 8, 120) }), z: 1,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), heavy = st === "heavy", h = 8;
        return wdecal(ctx, P.w, h, (B) => {
          for (let i = 0; i < (heavy ? 10 : 5); i++) { const x = 1 + r() * (P.w - 8), y = 1 + r() * (h - 2), L = 2 + r() * 5, dy = (r() - 0.5) * 1.2; B.line(x, y, x + L, y + dy, broken(B, R.stain, r() < 0.2 ? 0.36 : 0.62, 0.35, i)); }
          if (heavy) { const x = P.w * 0.3 + r() * P.w * 0.3, y = h * 0.5; B.line(x, y, x + 6, y + 0.5, B.tone(R.stain, 0.06, 0, 0)); B.line(x + 1, y + 1, x + 6, y + 1.5, B.tone(R.lip, 0.86, 0, 0)); }   // a chair-back gouge
        });
      } });

    WA("wear_stain_wall", "Water stain (a leak's tide marks)", { states: ["small", "large"], regions: { stain: "wearDamp" }, palettes: { water: { stain: "#ccb488" }, tea: { stain: "#b08a5c" }, smoke: { stain: "#a09890" }, rust: { stain: "#c08a5a" } },
      params: prm(), z: 34,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), big = st === "large", w = big ? 24 : 14, h = big ? 22 : 11;
        const L = [{ x: w / 2, y: big ? 7 : 4.5, r: w * 0.38, ry: big ? 7 : 4, s: 1 }]; if (big) L.push({ x: w * 0.36, y: 11, r: w * 0.24, ry: 5, s: 2 }, { x: w * 0.66, y: 4, r: w * 0.2, ry: 4, s: 3 });
        const runs = big ? [[w * 0.42, 14, 6], [w * 0.58, 12.5, 8.5]] : [];
        return wdecal(ctx, w, h, (B) => {
          B.rect(0, 0, w, h, (x, y, X, Y) => {
            const f = spots(L, x, y, 0.6);
            for (const [rx, ry, rl] of runs) if (abs(x - rx) < 0.5 + (y > ry + rl - 1.2 ? 0.4 : 0) && y > ry - 2 && y < ry + rl) return on(B, X, Y, 0.8) ? B.tone(R.stain, y > ry + rl - 1.2 ? 0.3 : 0.56, X, Y) : null;
            if (f <= 0) return null;
            const band = md(f * (big ? 3.4 : 2.2), 1);
            if (band < (B.three ? 0.12 : 0.2)) return on(B, X, Y, 0.92) ? B.tone(R.stain, f < 0.15 ? 0.3 : 0.56, X, Y) : null;   // tide lines
            return speck(B, X, Y, 0.18) ? B.tone(R.stain, 0.8, X, Y) : null;
          });
        });
      } });

    // a plume rising from its bottom middle (soot over a lamp, a scorch over a candle left too near)
    function plume(B, R, w, h, o) {
      B.rect(0, 0, w, h, (x, y, X, Y) => {
        const up = (h - y) / h, wd = (o.prof ? o.prof(up) * w / 2 : o.base + (w / 2 - o.base) * Math.pow(up, o.spread || 0.7)) * (0.7 + fbm(x * 0.3, y * 0.2, o.seed) * 0.6), dx = abs(x - w / 2 + sin(y * 0.3 + o.seed) * up * 1.4) / wd;
        if (dx >= 1) return null;
        const c = (1 - dx * dx) * Math.pow(1 - up * 0.92, o.fall) * o.k + (fbm(x * 0.4, y * 0.3, o.seed + 3) - 0.5) * 0.35;
        if (o.char && up < 0.32 && dx < 0.5 - up) return B.tone(o.char, up < 0.12 && dx < 0.25 ? 0.06 : 0.3, X, Y);
        // bands of the ramp's tones, the dither only at the thin outer edge
        if (c > 0.78) return B.tone(R, 0.3, X, Y);
        if (c > 0.48) return B.tone(R, 0.56, X, Y);
        if (c > 0.24) return B.tone(R, 0.84, X, Y);
        return c > 0.08 && on(B, X, Y, (c - 0.08) / 0.16 * 0.6) ? B.tone(R, 0.84, X, Y) : null;
      });
    }
    WA("wear_soot_streak", "Soot streak above a lamp", { states: ["faint", "heavy"], regions: { soot: "wearSoot" }, palettes: { "lamp soot": { soot: "#a89c94" }, "candle smoke": { soot: "#b8aea4" }, "tallow (brown)": { soot: "#a08a72" }, "on dark paper": { soot: "#5e5654" } },
      params: prm({ h: sz(26, 8, 64), w: sz(12, 4, 32) }), z: 30,
      paint(ctx) { const { R, st, P } = ctx; return wdecal(ctx, P.w, P.h, (B) => plume(B, R.soot, P.w, P.h, { base: 1.2, fall: 0.8, spread: 0.6, k: st === "heavy" ? 1.15 : 0.72, seed: P.seed })); } });

    WA("wear_scorch_wall", "Scorch mark (wall)", { states: ["light", "heavy"], regions: { stain: "wearScorchWall", soot: "wearSoot" }, palettes: { "on plaster": { stain: "#a07450", soot: "#a89c94" }, "on boards": { stain: "#6e4630", soot: "#7c7272" } },
      params: prm(), z: 20,
      paint(ctx) {
        const { R, st, P } = ctx, heavy = st === "heavy", w = heavy ? 16 : 10, h = heavy ? 22 : 14;
        return wdecal(ctx, w, h, (B) => { plume(B, R.soot, w, h, { prof: (up) => 0.35 + up * 0.6, fall: 0.4, k: heavy ? 0.62 : 0.45, seed: P.seed + 9 });   // the smoke above it
          plume(B, R.stain, w, h, { prof: (up) => Math.pow(max(0, 1 - up * 1.25), 0.55) * 0.85, fall: 0.6, k: heavy ? 1.2 : 0.85, seed: P.seed, char: heavy ? R.stain : null });   // the scorched tongue
        });
      } });

    WA("wear_crack_wall", "Crack in the plaster", { states: CRACK_ST, regions: { detail: "wearCrackWall", lip: "wearLip" },
      palettes: { plaster: { detail: "#94805e", lip: "#f0e0bf" }, whitewash: { detail: "#8a8478", lip: "#fffaf0" }, "paper (torn)": { detail: "#8a7a68", lip: "#f6ead2" } },
      params: prm({ len: sz(28, 8, 64) }), z: 18,
      paint(ctx) {
        const { R, st, P, rot } = ctx, w = 16, h = P.len + 2;
        return wdecal(ctx, w, h, (B) => {
          drawCrack(B, (x, y) => [w / 2 + x, h / 2 + y], R, st, P, rot, true);
          if (st !== "hairline") { const r = rng(P.seed + 3); for (let i = 0; i < (st === "spread" ? 3 : 2); i++) { const x = w / 2 + (r() - 0.5) * 6, y = 3 + r() * (h - 6); B.ell(x, y, 0.9, 0.7, (xx, yy, X, Y, u, v) => B.tone(R.detail, u + v > 0.3 ? 0.56 : 0.3, X, Y)); B.set(x + 0.9, y + 0.8, R.lip[0]); } }   // chipped plaster
        });
      } });

    WA("wear_mouse_hole", "Mouse hole (in the baseboard)", { states: ["plain", "mouse", "crumbs"], regions: { wood: "wearBoard", detail: "wearHole", fur: "wearMouse", contents: "wearCrumb" },
      palettes: { pine: { wood: "#bc8e5c" }, plaster: { wood: "#f0e0bf" }, "painted board": { wood: "#86a4a8" }, walnut: { wood: "#764c34" } }, params: {}, z: 0,
      paint(ctx) {
        const { R, st } = ctx, w = 16, h = 11, cx = 8, ar = 3.6, top = 3;
        return wdecal(ctx, w, h, (B) => {
          const inside = (x, y) => (y >= top + ar ? abs(x - cx) <= ar : hypot(x - cx, y - (top + ar)) <= ar) && y <= h;
          const q = 1 / B.k;
          B.rect(0, 0, w, h, (x, y, X, Y) => {
            const isIn = inside(x, y);
            if (isIn) {   // the dark inside, the floor lip lit at the bottom right
              if (y > h - q && x > cx - ar * 0.2) return B.tone(R.wood, 0.84, X, Y);
              if (!inside(x + q, y) && y > top + ar * 0.6) return B.tone(R.wood, 0.56, X, Y);
              return B.tone(R.detail, inside(x - q * 1.5, y - q * 1.5) ? 0.06 : 0.3, X, Y);
            }
            // the chewed rim: shadowed up-left, lit down-right
            if (inside(x - q, y - q) || inside(x - q, y) || inside(x, y - q) || inside(x + q, y)) { const lit = x > cx && y > top + ar * 0.5; if (!lit && hash(X, Y) > (B.three ? 0.6 : 2)) return null; return B.tone(R.wood, lit ? 0.84 : 0.3, X, Y); }
            return null;
          });
          if (st === "mouse") {   // peeking out of the left side, nose to the left: big round ears, a bead eye, whiskers
            const hx = cx - ar + 1, hy = h - 2.3;
            B.mark();
            for (const [ex, ey, er] of [[hx + 1.5, hy - 2.1, 1.25], [hx - 0.5, hy - 2.3, 1.35]]) B.ell(ex, ey, er, er, (x, y, X, Y, u, v) => (u * u + v * v < 0.3 && B.three ? "#e8a8a8" : B.tone(R.fur, 0.6 - u * 0.25 - v * 0.3, X, Y)));
            B.ell(hx, hy, 2.3, 1.9, (x, y, X, Y, u, v) => B.tone(R.fur, 0.6 + (-u * 0.8 - v) * 0.3, X, Y));
            B.ell(hx - 2.1, hy + 0.5, 1.4, 1.05, (x, y, X, Y, u, v) => B.tone(R.fur, 0.66 + (-u * 0.6 - v) * 0.25, X, Y));
            B.ell(hx - 1.2, h - 0.5, 0.8, 0.5, B.T(R.fur, 0.8));   // a paw
            B.out(R.fur[3]);
            B.set(hx - 3.6, hy + 0.4, "#e88a96");                          // nose
            B.set(hx - 1.1, hy - 0.5, "#1d1630"); if (B.three) B.set(hx - 1.1, hy - 1.5, "#ffffff");   // eye, a glint
            if (B.three) { B.line(hx - 3.6, hy + 1.4, hx - 5.4, hy + 2, R.fur[0]); B.line(hx - 3.6, hy - 0.2, hx - 5.4, hy - 0.8, R.fur[0]); }   // whiskers
          }
          if (st === "crumbs") { const C = [[3.5, 10.4, 0.6], [5, 10.7, 0.5], [12.6, 10.5, 0.55], [14, 10.3, 0.45], [10.9, 11.2, 0.5], [7, 12, 0.45]]; for (const [x, y, rr] of C) drop(B, R.contents, x, y, rr * 1.3, rr, 0.66); B.poly([[0.6, 11.2], [3.2, 9.6], [3.2, 11.2]], (x, y, X, Y) => B.tone(R.contents, y < 10.2 ? 0.86 : 0.56, X, Y)); }   // and a bit of cheese
        }, st === "crumbs" ? 2 : 0);
      } });

    WA("wear_moss_wall", "Moss at the wall base", { states: ["sparse", "thick"], regions: { moss: "wearMoss", stain: "wearDamp" }, palettes: { green: { moss: "#7c944a", stain: "#ccb488" }, "dry moss": { moss: "#a4a060", stain: "#c8b898" }, "cellar damp": { moss: "#6e8a4c", stain: "#a8a090" } },
      params: prm({ w: sz(30, 8, 160) }), z: 0,
      paint(ctx) {
        const { R, st, P } = ctx, thick = st === "thick", h = thick ? 14 : 9, sd = P.seed;
        return wdecal(ctx, P.w, h, (B) => B.rect(0, 0, P.w, h, (x, y, X, Y) => {
          const e = min(x, P.w - x) / 5, ht = ((thick ? 5 : 2.6) + fbm(x * 0.35, sd, sd) * (thick ? 5 : 3.5)) * min(1, e), fy = h - y;
          if (fy < ht) { const lump = vn(x * 0.8, y * 0.8, sd), lit = lump - vn(x * 0.8 - 0.6, y * 0.8 - 0.6, sd); if (fy > ht - 1 && hash(X, Y + sd) > 0.6) return null; return B.tone(R.moss, 0.5 + lit * 1.4 + (fy > ht - 1.4 ? 0.22 : 0) - (fy < 1 ? 0.2 : 0), X, Y); }
          if (fy < ht + 4 && speck(B, X, Y, (1 - (fy - ht) / 4) * 0.35)) return B.tone(R.stain, 0.56, X, Y);   // the damp above it
          return null;
        }));
      } });

    WA("wear_mildew", "Mildew spots (wall corner)", { states: ["light", "heavy"], regions: { detail: "wearMildew", stain: "wearDamp" }, palettes: { "grey-green": { detail: "#7c846a" }, black: { detail: "#4e4a50" }, brown: { detail: "#7a6650" } },
      params: prm({ corner: { def: "top left", of: ["top left", "top right", "bottom left", "bottom right"] } }), z: 44,
      paint(ctx) {
        const { R, st, P } = ctx, heavy = st === "heavy", w = 20, h = 18, cx = /left/.test(P.corner) ? 0 : w, cy = /top/.test(P.corner) ? 0 : h, sd = P.seed, Rr = heavy ? 22 : 15;
        return wdecal(ctx, w, h, (B) => B.rect(0, 0, w, h, (x, y, X, Y) => {
          const dd = hypot(x - cx, (y - cy) * 1.2) / Rr + (fbm(x * 0.3, y * 0.3, sd) - 0.5) * 0.5; if (dd >= 1) return null;
          const cl = floor(x / 2.5), cr = floor(y / 2.5), cell = hash(cl + sd * 3, cr);   // spots come in little clusters
          if (cell < (1 - dd) * (heavy ? 0.9 : 0.6) && hash(X * 3 + sd, Y) < (B.three ? 0.5 : 0.62)) return B.tone(R.detail, hash(X, Y * 7) < 0.4 ? 0.3 : 0.56, X, Y);
          if (heavy && speck(B, X, Y, (1 - dd) * 0.4)) return B.tone(R.stain, 0.56, X, Y);
          return null;
        }));
      } });

    WA("wear_peel_paint", "Peeling paint", { states: ["small", "large"], regions: { paint: "wearPaint", plaster: "wearPlasterUnder", wood: "wearLath" },
      palettes: { whitewash: { paint: "#f2ecdc" }, "milk blue": { paint: "#86a4a8" }, sage: { paint: "#9cb08a" }, "barn red": { paint: "#a24e40" }, buttermilk: { paint: "#f0dca0" } },
      params: prm({ under: { def: "plaster", of: ["plaster", "wood"] } }), z: 16,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), big = st === "large", w = big ? 20 : 11, h = big ? 15 : 8, L = [{ x: w / 2, y: h / 2, r: w * 0.32, ry: h * 0.3, s: 1 }];
        if (big) for (let i = 0; i < 2; i++) L.push({ x: w * (0.3 + r() * 0.4), y: h * (0.3 + r() * 0.4), r: w * 0.2, ry: h * 0.22, s: i + 2 });
        const wood = P.under === "wood";
        return wdecal(ctx, w, h, (B) => {
          const q = 1 / B.k;
          B.rect(0, 0, w, h, (x, y, X, Y) => {
            const f = spots(L, x, y, 0.9);
            if (f > 0) {
              if (spots(L, x - q, y - q, 0.9) <= 0) return wood ? B.tone(R.wood, 0.1, X, Y) : B.tone(R.plaster, 0.3, X, Y);   // the paint's edge shades the hole
              if (wood) { const row = md(y, 3); return row < 0.7 ? B.tone(R.wood, 0.08, X, Y) : B.tone(R.wood, (row < 1.4 ? 0.78 : 0.5) + (B.three && abs(sin(x * 0.7 + floor(y / 3) * 2)) < 0.12 ? -0.24 : 0), X, Y); }   // lath strips
              return B.tone(R.plaster, B.three && hash(X, Y) > 0.88 ? 0.3 : 0.56, X, Y);
            }
            if (spots(L, x - q, y - q, 0.9) > 0) return B.tone(R.paint, 0.86, X, Y);   // the lit lip (down-right)
            if (f > -0.22 && B.three && hash(X + 5, Y) > 0.86) return B.tone(R.paint, 0.3, X, Y);   // hairline crazing round it
            return null;
          });
          for (let i = 0; i < (big ? 3 : 1); i++) { const a = r() * PI * 2, s = L[0], x = s.x + cos(a) * s.r * 1.05, y = s.y + sin(a) * s.ry * 1.05; B.rect(x, y + 0.6, x + 1.6, y + 1.4, B.T(R.paint, 0.3)); B.rect(x, y - 0.2, x + 1.6, y + 0.6, B.T(R.paint, 0.86)); }   // curled flakes
        });
      } });

    WA("wear_nail_holes", "Nail holes", { states: ["few", "many", "bent nail"], regions: { detail: "wearHole", lip: "wearLip", metal: "wearNail" },
      palettes: { plaster: { lip: "#f0e0bf" }, boards: { lip: "#d4ac78", detail: "#3a2a22" }, paper: { lip: "#fbf2dc" } }, params: prm({ w: sz(18, 6, 60) }), z: 26,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), h = 10, n = st === "many" ? 9 : st === "few" ? 3 : 2, H = [];
        for (let i = 0; i < n; i++) { const x = 1.5 + r() * (P.w - 4), y = 1.5 + r() * (h - 4); H.push([x, y]); if (st === "many" && r() < 0.3) H.push([x + 1.5 + r(), y + (r() - 0.5)]); }
        return wdecal(ctx, P.w, h, (B) => {
          const q = 1 / B.k;
          for (const [x, y] of H) { B.set(x + q, y + q, R.lip[0]); B.set(x, y, B.tone(R.detail, 0.06, 0, 0)); if (B.three && hash(x, y) > 0.5) B.set(x + q, y, R.lip[2]); }
          if (st === "bent nail") { const x = P.w * 0.6, y = 3; B.set(x + q, y + q * 2, R.lip[2]); B.line(x, y, x + 1.6, y + 0.4, B.tone(R.metal, 0.8, 0, 0)); B.line(x + 1.6, y + 0.4 + q, x + 2, y + 3, B.tone(R.metal, 0.3, 0, 0)); B.ell(x, y, 0.8, 0.8, (xx, yy, X, Y, u, v) => B.tone(R.metal, 0.6 - u * 0.3 - v * 0.3, X, Y)); }
        });
      } });

    WA("wear_rust_stain", "Rust stain under a nail", { states: ["faint", "streaked"], regions: { stain: "wearRust", metal: "wearNail" }, palettes: { rust: { stain: "#b87a44" }, "dark rust": { stain: "#8e5832" } },
      params: prm({ h: sz(14, 6, 40), nail: { def: "yes", of: ["yes", "no"] } }), z: 24,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), w = 8, h = P.h, streak = st === "streaked", cx = w / 2, runs = [[cx, h * (streak ? 0.95 : 0.6)]];
        if (streak) runs.push([cx - 1.5 + r() * 0.5, h * 0.6], [cx + 1.3, h * 0.78]);
        return wdecal(ctx, w, h, (B) => {
          B.rect(0, 1, w, h, (x, y, X, Y) => {
            const t = (y - 1.5) / h; let c = 0;
            for (const [rx, rl] of runs) { const dx = abs(x - rx - sin(y * 0.6) * 0.2), wd = max(0.45, 1.25 * (1 - (y - 1.5) / rl)); if (y < rl + 1.5 && dx < wd) c = max(c, (1 - t) * (streak ? 1.1 : 0.8)); if (abs(y - rl - 1.2) < 0.6 && dx < 0.6) c = max(c, 0.9); }
            return on(B, X, Y, c) ? B.tone(R.stain, c > 0.7 ? 0.36 : 0.56, X, Y) : null;
          });
          if (P.nail === "yes") B.ell(cx, 1.3, 1, 0.9, (x, y, X, Y, u, v) => B.tone(R.metal, 0.58 - u * 0.3 - v * 0.3, X, Y));
        });
      } });

    WA("wear_crayon", "Crayon drawing (a child's)", { states: ["sun", "house", "family", "scribble"], regions: { detail: "wearCrayonRed", detail2: "wearCrayonBlue", detail3: "wearCrayonYellow", detail4: "wearCrayonGreen" },
      palettes: { crayons: {}, "pencil only": { detail: "#6a6670", detail2: "#6a6670", detail3: "#6a6670", detail4: "#6a6670" }, chalk: { detail: "#fbf6ee", detail2: "#e8eef6", detail3: "#fbf2d8", detail4: "#eef6e6" } },
      params: prm(), z: 6,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), w = 22, h = 16;
        return wdecal(ctx, w, h, (B) => {
          const C = (reg, i) => broken(B, R[reg], 0.5, 0.2, i);
          const circ = (cx, cy, rr, reg, n) => { const pts = []; for (let i = 0; i <= (n || 10); i++) { const a = (i / (n || 10)) * PI * 2.1; pts.push([cx + cos(a) * rr * (1 + (r() - 0.5) * 0.15), cy + sin(a) * rr * (1 + (r() - 0.5) * 0.15)]); } poly(B, pts, C(reg, 1)); };
          if (st === "sun") { circ(11, 8, 3.4, "detail3", 10); for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + 0.2; poly(B, [[11 + cos(a) * 5, 8 + sin(a) * 5], [11 + cos(a) * 7.4, 8 + sin(a) * 7]], C("detail3", i)); } B.set(10, 7.4, R.detail2[1]); B.set(12.4, 7.4, R.detail2[1]); poly(B, [[9.8, 9.4], [11.2, 10.3], [12.6, 9.4]], C("detail", 3)); }
          else if (st === "house") { poly(B, [[5, 8], [5, 15], [15, 15], [15, 8], [5, 8]], C("detail", 0)); poly(B, [[3.5, 8.6], [10, 2.5], [16.5, 8.6]], C("detail2", 1)); poly(B, [[9, 15], [9, 11], [11.4, 11], [11.4, 15]], C("detail4", 2)); poly(B, [[12.4, 9.6], [14, 9.6], [14, 11.2], [12.4, 11.2], [12.4, 9.6]], C("detail3", 3)); poly(B, [[17.6, 15], [20.6, 14.6]], C("detail4", 4)); poly(B, [[1, 15], [4.4, 14.8]], C("detail4", 5)); }
          else if (st === "family") { [[4, "detail2", 1.2], [10, "detail", 1], [16, "detail4", 0.75]].forEach(([x, reg, s], i) => { const top = 15 - 12 * s; circ(x, top + 1.6 * s, 1.6 * s, reg, 7); poly(B, [[x, top + 3.2 * s], [x, top + 8 * s]], C(reg, i)); poly(B, [[x - 1.8 * s, 15], [x, top + 8 * s], [x + 1.8 * s, 15]], C(reg, i + 3)); poly(B, [[x - 3, top + 5 * s], [x + 3, top + 5 * s]], C(reg, i + 6)); }); circ(19, 3, 1.6, "detail3", 6); }
          else { let x = 3, y = 9; const pts = [[x, y]]; for (let i = 0; i < 16; i++) { x = clamp(x + (r() - 0.35) * 5, 1, w - 1); y = clamp(y + (r() - 0.5) * 7, 1, h - 1); pts.push([x, y]); } poly(B, pts.slice(0, 9), C("detail", 0)); poly(B, pts.slice(8), C("detail2", 1)); circ(15, 5, 2.4, "detail4", 8); }
        });
      } });

    // ============================================================================================ COBWEBS
    // fine pale threads: radials from an anchor and sagging rungs between them (1 px in 3D; in 2D fewer threads, each still
    // at least a canvas pixel)
    function cornerWeb(B, R, S, right, o) {
      const r = rng(o.seed), three = B.three, nR = o.nR[three ? 0 : 1], nA = o.nA[three ? 0 : 1], X = (x) => (right ? S - x : x), q = 1 / B.k;
      const rad = []; for (let i = 0; i < nR; i++) { const a = (0.06 + (i / (nR - 1)) * 0.88) * PI / 2 + (r() - 0.5) * 0.1, L = S * (0.8 + r() * 0.2); rad.push({ a, L, cut: o.torn && r() < 0.35 ? 0.35 + r() * 0.4 : 1 }); }
      const P = (i, f) => [cos(rad[i].a) * rad[i].L * f + 0.3, sin(rad[i].a) * rad[i].L * f + 0.3];
      // a thread: fine and broken (every few px a gap in 3D), shimmering light / base; dusty threads catch grey bits
      const tone = (a) => (i, n, XX, YY) => { const hh = hash(XX * 1.3, YY * 0.7); if (three && hh < (o.dusty ? 0.14 : 0.26)) return null; if (o.dusty && three && hh > 0.86) return B.tone(R.dust, 0.56, XX, YY); return B.tone(R.web, a > 0.7 && hh > 0.62 ? 0.56 : a, XX, YY); };
      // the sheet near the corner (an old web's matted silk)
      if (o.sheet) B.rect(0, 0, S, S, (x, y, XX, YY) => { const d = hypot(x, y) / S; return d < o.sheet && on(B, XX, YY, (o.sheet - d) / o.sheet * 0.7) ? B.tone(R.web, 0.56, XX, YY) : null; }, 0);
      if (o.sheet && right) {   // (mirror the sheet for a right-hand corner: repaint by reflection)
        const W = B.W, row = new Uint32Array(W); for (let Y = 0; Y < B.H; Y++) { for (let X0 = 0; X0 < W; X0++) row[X0] = B.px[Y * W + X0]; for (let X0 = 0; X0 < W; X0++) B.px[Y * W + X0] = row[W - 1 - X0]; }
      }
      for (let i = 0; i < nR; i++) { const e = P(i, rad[i].cut), s0 = i % 2 ? 0.12 : 0.04, t = tone(o.dusty ? 0.56 : 0.8); B.line(X(e[0] * s0 + 0.3), e[1] * s0 + 0.3, X(e[0]), e[1], t); }   // (the radials meet a little off the corner, not in a white knot)
      const dangles = [];
      for (let k = 1; k <= nA; k++) {
        const f = k / (nA + 0.4);
        for (let i = 0; i < nR - 1; i++) {
          if (f > rad[i].cut || f > rad[i + 1].cut) { if (o.torn && r() < 0.5) dangles.push(P(i, min(f, rad[i].cut))); continue; }
          if (o.torn && r() < 0.3) { dangles.push(P(i, f)); continue; }
          const a = P(i, f), b = P(i + 1, f), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + hypot(b[0] - a[0], b[1] - a[1]) * 0.18, pts = [];
          for (let s = 0; s <= 4; s++) { const t = s / 4, x = (1 - t) * (1 - t) * a[0] + 2 * t * (1 - t) * mx + t * t * b[0], y = (1 - t) * (1 - t) * a[1] + 2 * t * (1 - t) * my + t * t * b[1]; pts.push([X(x), y]); }
          poly(B, pts, tone(o.dusty ? 0.56 : 0.8));
          if (o.dusty && three && r() < 0.25) B.ell(X(a[0]), a[1], 0.8, 0.7, B.sh(R.dust, 0.6, 0.3));   // a dust clump
        }
      }
      for (const [x, y] of dangles.slice(0, three ? 5 : 3)) { const L = 3 + r() * (o.hang || 6), pts = []; for (let s = 0; s <= 3; s++) pts.push([X(x + sin(s * 1.3 + x) * 0.6), y + (L * s) / 3]); poly(B, pts, tone(0.66)); if (o.dusty && r() < 0.5) B.set(X(x), y + L, R.dust[1]); }
      if (o.bag) B.ell(X(S * 0.42), S * 0.5, S * 0.12, S * 0.1, (x, y, XX, YY, u, v) => (on(B, XX, YY, 0.6 - v * 0.2) ? B.tone(R.dust, 0.62 - v * 0.3 - u * 0.1, XX, YY) : null));
      if (o.fly) { const [fx, fy] = P(floor(nR / 2), 0.55); B.set(X(fx), fy, R.dust[3]); B.set(X(fx) + q, fy, R.dust[2]); }
    }
    const WEBREG = { web: "wearCobweb", dust: "wearDust" }, WEBPAL = { white: { web: "#ece8e0" }, grey: { web: "#c8c2ba", dust: "#b8ae9e" }, "sooty": { web: "#a8a098", dust: "#8a8284" } };
    const webP = (S) => prm({ size: sz(S, 8, 48), corner: { def: "left", of: ["left", "right"] } });
    const WEB = (name, label, d) => piece(name, Object.assign({ label, cat: "Wear/Cobwebs", mount: "wall", layer: "wall-decal", against: "wall", rots: ["S"], regions: WEBREG, palettes: WEBPAL }, d));
    WEB("web_corner", "Cobweb (corner)", { states: ["fresh", "dusty"], params: webP(18), z: 46,
      paint(ctx) { const { R, st, P } = ctx, S = P.size; return wdecal(ctx, S, S, (B) => cornerWeb(B, R, S, P.corner === "right", { seed: P.seed, nR: [5, 3], nA: [3, 2], dusty: st === "dusty", sheet: st === "dusty" ? 0.25 : 0 })); } });
    WEB("web_torn", "Cobweb (torn, dangling)", { states: ["torn", "tatters"], params: webP(20), z: 36,
      paint(ctx) { const { R, st, P } = ctx, S = P.size; return wdecal(ctx, S, S + 8, (B) => cornerWeb(B, R, S, P.corner === "right", { seed: P.seed + 4, nR: [6, 3], nA: [4, 2], torn: true, hang: st === "tatters" ? 9 : 5, dusty: st === "tatters" })); } });
    WEB("web_old", "Cobweb (old and dusty)", { states: ["dusty", "heavy"], params: webP(26), z: 34,
      paint(ctx) { const { R, st, P } = ctx, S = P.size, heavy = st === "heavy"; return wdecal(ctx, S, S + 4, (B) => cornerWeb(B, R, S, P.corner === "right", { seed: P.seed + 9, nR: [8, 5], nA: [5, 3], dusty: true, sheet: heavy ? 0.5 : 0.35, bag: heavy, fly: true, torn: heavy, hang: 4 })); } });

    piece("web_strand", { label: "Cobweb strand (hanging)", cat: "Wear/Cobwebs", mount: "overhead", layer: "overhead-decal", against: "free", rots: ["S"], states: ["plain", "spider", "dust ball"], regions: { web: "wearCobweb", dust: "wearFluff", detail: "wearSpider" }, palettes: WEBPAL,
      params: prm({ len: sz(18, 4, 60) }), z: 41,
      paint(ctx) {
        const { R, st, P } = ctx, w = 8, L = P.len, h = L + 4;
        return wdecal(ctx, w, h, (B) => {
          const pts = []; for (let s = 0; s <= 6; s++) { const y = (L * s) / 6; pts.push([w / 2 + sin(y * 0.3 + P.seed) * 0.6 * (y / L), y]); }
          poly(B, pts, (i, n, X, Y) => B.tone(R.web, i % 5 === 2 && B.three ? 0.56 : 0.8, X, Y));
          const [ex, ey] = pts[pts.length - 1];
          if (st === "spider") spider(B, R.detail, ex, ey + 1.8, false);
          if (st === "dust ball") { B.ell(ex, ey + 1.2, 1.4, 1.3, B.sh(R.dust, 0.6, 0.32)); B.line(ex + 1, ey + 1.8, ex + 2.2, ey + 2.8, R.dust[2]); }
        });
      } });

    // an orb web stretched between two things (a chair's legs, a shelf and the wall …): w × h
    piece("web_between", { label: "Cobweb between two things (stretched)", cat: "Wear/Cobwebs", mount: "wall", layer: "wall-decal", against: "free", rots: ["S"], states: ["fresh", "torn", "dusty"], regions: WEBREG, palettes: WEBPAL,
      params: prm({ w: sz(22, 8, 80), h: sz(16, 6, 64) }), z: 0,
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), w = P.w, h = P.h;
        return wdecal(ctx, w, h, (B) => {
          const A = [[0.3, h * 0.12], [w - 0.3, h * 0.04], [w * 0.86, h - 0.3], [w * 0.12, h * 0.92]], hub = [w * (0.45 + r() * 0.1), h * (0.42 + r() * 0.1)];
          const col = (a) => (i, n, X, Y) => { const hh = hash(X * 1.3, Y * 0.7); if (B.three && hh < 0.2) return null; if (!B.three && hh < 0.3) return null; return st === "dusty" && B.three && hh > 0.8 ? B.tone(R.dust, 0.56, X, Y) : B.tone(R.web, a > 0.7 && (hh > 0.62 || !B.three) ? 0.56 : a, X, Y); };
          const torn = st === "torn", inPoly = (x, y) => { let c = false; for (let i = 0, j = 3; i < 4; j = i++) { const a = A[i], b = A[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
          for (let i = 0; i < 4; i++) if (!(torn && i === 1)) B.line(A[i][0], A[i][1], A[(i + 1) % 4][0], A[(i + 1) % 4][1], col(0.8));   // the frame (anchored to the two things)
          const nS = B.three ? 9 : 5, ends = [];
          for (let i = 0; i < nS; i++) {   // spokes from the hub to the frame
            const a = (i / nS) * PI * 2 + 0.3; let t = 0, x = hub[0], y = hub[1];
            while (t < 400 && inPoly(x + cos(a) * 0.25, y + sin(a) * 0.25)) { x += cos(a) * 0.25; y += sin(a) * 0.25; t++; }
            const cut = torn && (i % 3 === 1) ? 0.45 : 1; ends.push([hub[0] + (x - hub[0]) * cut, hub[1] + (y - hub[1]) * cut, cut]);
            B.line(hub[0], hub[1], ends[i][0], ends[i][1], col(0.8));
          }
          const nRing = B.three ? 4 : 1;
          for (let k = 1; k <= nRing; k++) { const f = k / (nRing + 0.6); for (let i = 0; i < nS; i++) { const a = ends[i], b = ends[(i + 1) % nS]; if (f > a[2] || f > b[2] || (torn && hub[0] + (a[0] - hub[0]) * f > w * 0.55 && k > 1)) continue; B.line(hub[0] + (a[0] - hub[0]) * f, hub[1] + (a[1] - hub[1]) * f, hub[0] + (b[0] - hub[0]) * f, hub[1] + (b[1] - hub[1]) * f, col(0.66)); } }
          if (torn) for (const e of ends) if (e[2] < 1) poly(B, [[e[0], e[1]], [e[0] + 0.6, e[1] + 2.4], [e[0] + 0.2, e[1] + 4.2]], col(0.66));
          B.set(hub[0], hub[1], R.web[0]);
        });
      } });

    // ============================================================================================ CRITTERS
    // a spider: abdomen and head, lit up-left, four legs a side (knees up)
    function spider(B, R, cx, cy, walk) {
      // eight fine legs fanning out, knees raised (front pairs forward and up, back pairs back and down); a round abdomen
      // over a small head, lit up-left
      for (const s of [-1, 1]) [-55, -18, 18, 50].forEach((deg, i) => {
        const a = (deg + (walk && (i + (s > 0 ? 1 : 0)) % 2 ? 12 : 0)) * PI / 180, kx = cx + s * cos(a) * 1.9, ky = cy + sin(a) * 1.6 - 1.1, fx = cx + s * cos(a) * 3.3, fy = cy + sin(a) * 2.6 + 0.4;
        B.line(cx + s * 0.4, cy, kx, ky, R[2]); B.line(kx, ky, fx, fy, R[2]);
      });
      B.ell(cx, cy + 0.6, 0.75, 0.7, B.sh(R, 0.42, 0.25));                  // head (toward the front)
      B.ell(cx, cy - 0.9, 1.15, 1.1, B.sh(R, 0.52, 0.34));                  // abdomen
    }
    const CR = (name, label, d) => piece(name, Object.assign({ label, cat: "Wear/Critters", against: "free", rots: ["S"] }, d));
    CR("crit_spider", "Spider", { mount: "wall", layer: "wall-decal", against: "wall", states: ["still", "walking"], regions: { detail: "wearSpider" }, palettes: { house: { detail: "#56494c" }, "barn (brown)": { detail: "#7a5a3e" }, "garden (striped)": { detail: "#a08040" } }, params: {}, z: 30,
      paint(ctx) { const { R, st } = ctx; return wdecal(ctx, 9, 7, (B) => spider(B, R.detail, 4.5, 3.4, st === "walking")); } });
    CR("crit_moth", "Moth (resting on the wall)", { mount: "wall", layer: "wall-decal", against: "wall", states: ["resting", "wings open"], regions: { detail: "wearMoth" }, palettes: { miller: { detail: "#d2c2a0" }, "grey moth": { detail: "#b0aaa4" }, "rosy maple": { detail: "#f0b4b8" } }, params: {}, z: 36,
      paint(ctx) {
        const { R, st } = ctx, open = st === "wings open";
        return wdecal(ctx, 12, 8, (B) => {
          const cx = 6;
          if (open) for (const sd of [-1, 1]) { B.poly([[cx, 2.2], [cx + sd * 5.6, 0.6], [cx + sd * 5, 4.2], [cx, 4.2]], (x, y, X, Y) => B.tone(R.detail, abs(abs(x - cx) - 3.2) < 0.5 ? 0.3 : sd < 0 ? 0.8 : 0.56, X, Y)); B.poly([[cx, 4.2], [cx + sd * 3.6, 4.4], [cx + sd * 2.4, 6.8], [cx, 6]], (x, y, X, Y) => B.tone(R.detail, sd < 0 ? 0.56 : 0.4, X, Y)); }
          else B.poly([[cx, 0.8], [cx + 4.4, 7.2], [cx, 6.2], [cx - 4.4, 7.2]], (x, y, X, Y) => B.tone(R.detail, abs(y - 4.6 + abs(x - cx) * 0.25) < 0.5 ? 0.3 : x < cx ? 0.8 : 0.56, X, Y));   // folded wings, a darker band
          B.rect(cx - 0.5, 1.2, cx + 0.5, open ? 6 : 5.8, B.T(R.detail, 0.3));   // body
          B.line(cx - 0.3, 1.2, cx - 1.8, 0.1, R.detail[3]); B.line(cx + 0.3, 1.2, cx + 1.8, 0.1, R.detail[3]);   // antennae
        });
      } });
    CR("crit_ants", "Ants (a trail)", { mount: "flat", layer: "floor-decal", solid: false, rots: ROTS8.slice(), states: ["trail", "crumb"], regions: { detail: "wearAnt", contents: "wearCrumb" }, palettes: { "black ants": { detail: "#3a3036" }, "red ants": { detail: "#8a3e2c" } },
      params: prm({ len: sz(36, 8, 160) }), foot: (P) => ({ w: 8, d: P.len }),
      paint(ctx) {
        const { R, st, P } = ctx, r = rng(P.seed), L = P.len;
        return fdecal(ctx, 8, L, null, (B, map) => {
          const n = max(3, floor(L / (B.three ? 3.2 : 4.6)));
          const path = (v) => sin(v * 0.18 + P.seed) * 1.4;
          if (st === "crumb") { const [cx, cy] = map(path(-3), -3); drop(B, R.contents, cx, cy - 0.4, 1.6, 1.2, 0.66); }
          for (let i = 0; i < n; i++) {
            let v = -L + 1.5 + i * ((L - 3) / (n - 1)) + (r() - 0.5) * 1.2, u = path(v) + (r() - 0.5) * 0.8;
            if (st === "crumb" && i > n - 4) { const a = r() * PI * 2; u = path(-3) + cos(a) * 2.6; v = -3 + sin(a) * 1.6; }
            const hd = i % 4 === 1 ? -1 : 1, a = map(u, v - hd * 0.8), b = map(u, v), c = map(u, v + hd * 0.9);
            B.set(a[0], a[1], R.detail[2]); if (B.three) B.set(b[0], b[1], R.detail[1]); B.set(c[0], c[1], R.detail[3]);
            if (st === "crumb" && i === n - 5) B.set(c[0], c[1] - 1 / B.k, R.contents[0]);   // one carrying a crumb
          }
        });
      } });
    CR("crit_beetle", "Beetle", { mount: "flat", layer: "floor-decal", solid: false, rots: ROTS8.slice(), states: ["still", "walking"], regions: { shell: "wearBeetle", detail: "wearBeetleDark" },
      palettes: { "green beetle": { shell: "#42625a" }, "black beetle": { shell: "#3e3a44" }, ladybird: { shell: "#d0483e", detail: "#2a2430" }, "june bug": { shell: "#8a5a34" } }, params: { spots: { def: "no", of: ["no", "yes"] } }, foot: () => ({ w: 8, d: 8 }),
      paint(ctx) {
        const { R, st, rot, P } = ctx, ul = upLeft(rot), lady = P.spots === "yes";
        return fdecal(ctx, 8, 8, (u, v, X, Y, q, B) => {
          const cv = v + 4.2, nu = u / 1.9, nv = cv / 2.3, rr = nu * nu + nv * nv;
          if (rr <= 1) {
            if (abs(u) < q * 0.5 && cv > -1.3) return B.tone(R.shell, 0.3, X, Y);   // the wing seam
            if (lady && [[-0.8, -0.4], [0.8, -0.4], [-1, 1], [1, 1]].some(([sx, sy]) => hypot(u - sx, cv - sy) < max(0.45, q * 0.4))) return B.tone(R.detail, 0.3, X, Y);
            const l = -(nu * ul[0] + nv * ul[1]) / (hypot(ul[0], ul[1]) || 1), hl = hypot(nu + ul[0] * 0.45, nv + ul[1] * 0.45) < 0.28;
            return B.tone(R.shell, hl ? 0.95 : 0.5 - l * 0.28 - (rr > 0.75 ? 0.12 : 0), X, Y);
          }
          if (inE(u, cv, 0, 2.7, 1, 0.8)) return B.tone(R.detail, 0.5, X, Y);   // the head (toward the front)
          return null;
        }, (B, map) => {
          const k = st === "walking" ? 0.6 : 0;
          for (const s of [-1, 1]) for (const [y, dy] of [[-1.2, -1 + k * s], [0.2, 0 - k * s], [1.4, 1 + k * s]]) { const a = map(s * 1.7, -4.2 + y), b = map(s * 2.9, -4.2 + y + dy); B.line(a[0], a[1], b[0], b[1], R.detail[2]); }
        });
      } });

    // -------------------------------------------------------------------------------------------- register, both styles
    for (const [style, look] of [["3d", K.LOOK3], ["2d", K.LOOK2]]) for (const name of NAMES) I.register(style, name, (st, sty, rot, po) => SL.paint(name, st, rot || "S", look, po), Object.assign(SL.metaOf(name, look), { lib: "wear", decal: true }));
    WL.NAMES = NAMES; WL.ready = true; return true;
  }
  t0 = Date.now();
  if (!boot()) { const tick = () => { if (!boot() && Date.now() - t0 < 20000) setTimeout(tick, 50); }; setTimeout(tick, 0); }
})(typeof window !== "undefined" ? window : globalThis);
