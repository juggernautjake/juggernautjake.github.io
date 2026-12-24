// The structure materials library, part 2 (asset wave W2 · TEX2; tools/map-editor/CATALOGUE.md B.1 floors, B.2 walls): more
// floor and wall PATTERN RECIPES in the same format and with the same painters as shared/materials-lib.js (Village.Materials
// .kit), added with Village.Materials.extend. 80 × 80 world-px tiles that repeat seamlessly (5 × 5 floor units of 16 px),
// painted with the interior kit's buffer (Village.Interior.kit.buf: the 3D look's 4 tones with the checker dither where tones
// meet, the 2D look's flat snapped tones at 0.6×), lit from the upper left. Every colour comes from a region ramp through
// B.tone, so a picked colour recolours it (and the texture-mapping system can relight it). lib: "tex2".
//
//   FLOORS (56)
//     Planks 2 (10)        ash, hickory, elm, cedar, poplar, quarter-sawn oak, random-width pine, pegged plank, narrow strip,
//                          end-grain blocks
//     Worn boards (7)      traffic path, stained (water / ink / grease), scorched, sun-bleached, oiled dark, painted and
//                          chipped, spatter-painted
//     Rug textures (6)     braided, hooked, rag weave, sisal, straw (Canton) matting, Turkey carpet
//     Stone 2 (13)         limestone, sandstone, granite setts, bluestone, marble checker, slate crazy paving, stepping
//                          stones in grass, mossy cobbles, wet cobbles, mossy flags, cracked flags, lime-concrete hearth,
//                          grass-cut pavers
//     Brick 2 (4)          worn sunk brick, mossy brick, cracked brick, brick on edge
//     Tile 2 (6)           spongeware, Delft, quarry, penny round, star and cross, three-colour geometric
//     Ground (7)           dry cracked dirt, footworn path, rutted mud, loose straw, sand with shells, puddles (on boards,
//                          flags or earth), leaf litter
//     Snow (3)             fresh, trodden (boot prints), slush
//   WALLS (52)
//     Wallpaper 2 (17)     large floral, cabbage roses, ditsy floral, wide stripe, pinstripe, ribbon stripe, medallion
//                          damask, pastoral toile, tartan, buffalo check, nursery (ducks and boats; blocks and stars), fern,
//                          rose lattice, polka dot, chinoiserie birds, scenic band
//     Plaster 2 (5)        chipped paint, peeling layers, water stains, smoke stains, damp and mould
//     Stucco (3)           trowelled, pebble-dash, cracked
//     Log 2 (2)            saddle-notched round logs (lime / clay / moss chinking), squared dovetailed logs
//     Shingles (3)         wood shingles, fish-scale, cedar shakes
//     Siding (8)           clapboard narrow / wide / weathered grey / white / red, rough board and batten, novelty drop
//                          siding, board-on-board
//     Stone walls 2 (3)    mixed cut stone, mossy foundation, flint
//     Brick walls 2 (5)    Flemish bond (burnt headers), English bond, soot-blackened, half-plastered, patched
//     Panelling 2 (4)      wainscot with dado, linenfold, plank-and-groove pine, painted panelling chipped
//     Tile walls (3)       penny round band, glazed brick tile, hand-painted tile
//   DAMAGED (6, opaque)    missing boards over joists, cracked and sagging boards, hole with broken ends; plaster off to the
//                          lath, plaster off to the brick, collapsed wall to the studs
//
// Region names follow the colour-region standard (the first listed is the main colour); ramps are new keys (m2…) or the
// first library's. Loaded after shared/materials-lib.js (it waits for it if it comes first).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  function build() {
    const MT = V.Materials; if (!MT || !MT.extend || MT.LIST2_DONE) return false;
    const { courses, pn, hash, md, each, snapDiv } = MT.kit;
    const TT = 80, TAU = Math.PI * 2, F = TAU / TT, fl = Math.floor, ab = Math.abs, mn = Math.min, mx = Math.max, hyp = Math.hypot;
    const sat = (v) => mx(0, mn(1, v)), wd = (a, b) => md(a - b + TT / 2, TT) - TT / 2;
    // a threshold on a two-octave noise mix (pn·0.6–0.7 + pn×2·0.3–0.4: median 0, 80th percentile 0.3) covering about amt of the tile
    const thrOf = (amt) => 0.62 - amt;
    const NZK = 0.45;
    // an isotropic periodic noise for masks (pn's three waves always run the same ways, so thresholding it gives diagonal
    // dashes): fourteen waves, spread over all directions, with whole-number wave vectors picked per seed; scaled like the pn mixes (median 0, 80th pct 0.3)
    const NZ = new Map();
    const nz = (x, y, s) => { let T = NZ.get(s); if (!T) { T = []; for (let k = 0; k < 14; k++) { const an = (k + hash(s * 1.37 + 0.5, k * 2 + 1) * 0.8) * Math.PI / 14, r = 1.4 + hash(s * 1.37 + 0.5, k * 2 + 2) * 2.2; let ax = Math.round(Math.cos(an) * r), ay = Math.round(Math.sin(an) * r); if (!ax && !ay) ax = 1; const am = 1 / (1 + hyp(ax, ay) * 0.35); T.push([ax, ay, hash(s + 3.3, k) * TAU, am]); } let w = 0; for (const t of T) w += t[3] * t[3]; T.k = NZK / Math.sqrt(w); NZ.set(s, T); } let v = 0; for (const [ax, ay, ph, am] of T) v += Math.sin(F * (ax * x + ay * y) + ph) * am; return v * T.k; };
    // a re-hashed hash (the plain one lines up along diagonals for consecutive cell ids)
    const h2 = (a, b) => hash(hash(a, b) * 113.7 + 0.31, b * 0.37 + 7.1);
    // the kit's periodic Voronoi (nearest seed, distance to the cell border, offset from the seed), its seeds jittered with h2
    function vor2(x, y, g, seed, jit) {
      const n = Math.round(TT / g), cx = fl(x / g), cy = fl(y / g); let d1 = 1e9, d2 = 1e9, id = 0, dx = 0, dy = 0; jit = jit ?? 0.8;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const ci = cx + i, cj = cy + j, wi = md(ci, n), wj = md(cj, n), k = wi + wj * n;
        const qx = (ci + 0.5 + (h2(k * 1.31 + seed, 3.7) - 0.5) * jit) * g, qy = (cj + 0.5 + (h2(k * 0.77 + seed, 9.1) - 0.5) * jit) * g, d = hyp(x - qx, y - qy);
        if (d < d1) { d2 = d1; d1 = d; id = k; dx = x - qx; dy = y - qy; } else if (d < d2) d2 = d;
      }
      return { d1, d2, edge: (d2 - d1) / 2, id, dx, dy };
    }

    // -------------------------------------------------------------------------------------------- the ramps (new keys only)
    const RAMPS = {
      m2Ash: ["#eedcb4", "#d6be8c", "#b09464", "#7c6444"], m2Hickory: ["#ecc894", "#cca26a", "#a07848", "#6c4e2e"], m2HickoryHeart: ["#b88a5c", "#946a42", "#6e4c2e", "#4a321e"],
      m2Elm: ["#d8a878", "#b48254", "#8a5e3a", "#5c3e26"], m2Cedar: ["#e09a76", "#c07454", "#92543a", "#623624"], m2CedarSap: ["#f2d4a8", "#dcb684", "#b08e60", "#7c6442"],
      m2Poplar: ["#e8dcae", "#ccbe88", "#a49866", "#726a48"], m2PoplarStreak: ["#c4c49a", "#a2a476", "#7e8058", "#585a3c"], m2QsOak: ["#e2b882", "#c2945c", "#986e3e", "#664824"],
      m2StripOak: ["#e6bc84", "#c89a62", "#a07444", "#6e4e2c"], m2EndGrain: ["#d8a876", "#b88654", "#90643a", "#604226"], m2Tar: ["#6a5a4c", "#4a3e34", "#322a24", "#1e1a16"],
      m2Oiled: ["#946c4c", "#6c4c32", "#4c3424", "#2e1e14"], m2Bleach: ["#ece6da", "#d2cabb", "#aca496", "#7c766c"], m2Char: ["#6a5a50", "#463a34", "#2e2622", "#1a1412"],
      m2Ink: ["#6a7090", "#4a506e", "#323650", "#20223a"], m2MilkBlue: ["#b2c8c8", "#86a4a8", "#647e84", "#44585e"], m2PorchGrey: ["#b4b4b8", "#8c8c94", "#68686f", "#46464c"],
      m2Mustard: ["#f0d070", "#d6b04c", "#a88634", "#765c22"], m2HookGround: ["#7a6a5a", "#5a4a3e", "#40342c", "#2a221e"], m2Sisal: ["#e8d4a8", "#ccb07e", "#a48858", "#72603e"],
      m2StrawMat: ["#f4e2a4", "#dcc47c", "#b49a56", "#7e6a3a"], m2TurkeyRed: ["#c4584a", "#a03c34", "#782a26", "#4e1a1a"], m2TurkeyBlue: ["#5a74a4", "#3e5684", "#2c3e62", "#1c2840"],
      m2Limestone: ["#ece4d0", "#d6ccb2", "#b2a68a", "#847a62"], m2Limestone2: ["#e0dccc", "#c6c0ae", "#a29c8a", "#767264"], m2Sandstone: ["#e8c094", "#cc9e6e", "#a47a4e", "#745434"],
      m2SandstoneRed: ["#dca088", "#bc7e66", "#945e4a", "#664032"], m2Granite: ["#c2bebe", "#9a9696", "#747072", "#4c484a"], m2GranitePink: ["#d4b4a8", "#b29084", "#8c6e64", "#624a44"],
      m2Bluestone: ["#9eaab8", "#7a889e", "#5c687e", "#3e4658"], m2BluestoneLilac: ["#aca4b8", "#898098", "#676076", "#464052"], m2MarbleW: ["#fbf8f2", "#e8e4dc", "#c4bfb6", "#948e86"],
      m2MarbleB: ["#6e6a74", "#4c4854", "#36323c", "#221e26"], m2SlateGreen: ["#8c9c8c", "#6e7c6c", "#525e52", "#384038"], m2SlatePlum: ["#9c8c9c", "#7a6a7a", "#5c4e5c", "#3e343e"],
      m2Grass: ["#acc874", "#88a656", "#66823e", "#46582a"], m2Moss: ["#a0b86c", "#7c9650", "#5c743a", "#3e5028"], m2Lichen: ["#eae6b4", "#ceca92", "#aaa66e", "#7e7c4e"],
      m2WetStone: ["#94929a", "#6e6c76", "#504e58", "#36343c"], m2Water: ["#c4dae4", "#94b0c2", "#6e889e", "#4c6076"], m2LimeConcrete: ["#e4decc", "#c8c0aa", "#a29a86", "#78725e"],
      m2Paver: ["#d8ccb8", "#b8ac96", "#928874", "#6a6252"], m2BrickOld: ["#c48468", "#a0644c", "#784636", "#502e24"], m2BrickBurnt: ["#8e6460", "#6c4846", "#4e3232", "#342020"],
      m2BrickPatch: ["#eaa47e", "#d08260", "#a26046", "#6e3e2c"], m2Cement: ["#c8c8c4", "#a8a8a4", "#86867f", "#5e5e58"], m2DelftWhite: ["#fffcf4", "#f2ecdc", "#d2c8b2", "#a49a84"],
      m2Delft: ["#7a98d0", "#4e6eb0", "#34508a", "#22345e"], m2Sponge: ["#9ab0d8", "#6e88bc", "#4e6496", "#34446c"], m2QuarryRed: ["#c87458", "#a4563e", "#7c3e2c", "#52281c"],
      m2QuarryBuff: ["#e2b886", "#c89a66", "#a07648", "#6e5030"], m2QuarryBrown: ["#a87660", "#865842", "#644030", "#42281e"], m2DryDirt: ["#d6b88e", "#ba9a70", "#947652", "#665038"],
      m2PathDirt: ["#cdb08a", "#ac8e6a", "#866a4c", "#5c4834"], m2StrawOld: ["#e0c890", "#c4a868", "#987e48", "#6a5430"], m2Shell: ["#fff4ec", "#f2dccc", "#d0b4a0", "#a08474"],
      m2Snow: ["#ffffff", "#eef2f8", "#c8d4e4", "#94a4c0"], m2Slush: ["#d8d6d0", "#b2aea6", "#8a867e", "#625e58"], m2Leaf: ["#f4cc64", "#daa840", "#aa7c2c", "#76541c"],
      m2LeafRed: ["#e48c5c", "#c4643a", "#924628", "#5e2c1a"], m2LeafBrown: ["#b88e60", "#946e44", "#6e4e2e", "#4a3420"], m2ForestFloor: ["#8e7660", "#6e5a46", "#504032", "#362a22"],
      m2PaperIndigo: ["#a2b0d2", "#7c8cb6", "#5c6a92", "#3e4868"], m2PaperMustard: ["#f4da84", "#e0c060", "#b49640", "#806a2c"], m2PaperTeal: ["#cce2dc", "#a8ccc4", "#80a69e", "#5a7c76"],
      m2PaperPink: ["#fae2dc", "#f0c6be", "#cc9e98", "#9a7470"], m2PaperSky: ["#e2eef4", "#c6dce8", "#9ab8cc", "#6e8ca4"], m2PaperPlum: ["#c4a2bc", "#a0809a", "#7a5e76", "#544052"],
      m2PaperNavy: ["#7484a8", "#55658a", "#3e4a68", "#2a3248"], m2PaperBlack: ["#6e6870", "#4e4852", "#36323a", "#242026"], m2SagePaint: ["#d4e4d4", "#b2ccb8", "#8aa894", "#627c6c"],
      m2OldGreen: ["#b4c49a", "#90a476", "#6e8058", "#4c5a3c"], m2Tide: ["#ece0b8", "#d4bc8a", "#ac9262", "#7c6844"], m2Soot: ["#7a7270", "#565050", "#3a3636", "#242222"],
      m2Mould: ["#8c9a70", "#66744e", "#485236", "#2e3424"], m2Stucco: ["#f2e6cc", "#ddcca8", "#b8a47e", "#8a785a"], m2Pebble: ["#d2c6b4", "#ac9e8a", "#867a68", "#5e5448"],
      m2Pebble2: ["#c4ae98", "#a08a74", "#7c6856", "#56483c"], m2Bark: ["#8a7058", "#6a5442", "#4c3c30", "#322820"], m2ChinkClay: ["#cca882", "#ae8c66", "#88694a", "#5e4834"],
      m2SquaredLog: ["#c0966a", "#9c744e", "#765436", "#4e3824"], m2Shingle: ["#cca878", "#aa8658", "#82643e", "#5a4428"], m2ShingleGrey: ["#bcb6ac", "#989288", "#726e68", "#504c4a"],
      m2Shake: ["#cc9068", "#a86e4a", "#7e5236", "#543624"], m2ClapCream: ["#f6ead0", "#e6d4b0", "#c2ac88", "#927e62"], m2ClapWhite: ["#fffaf0", "#eee6d6", "#cac0ae", "#9a9080"],
      m2ClapRed: ["#c06650", "#9c4a3a", "#76342a", "#4e221c"], m2RoughBoard: ["#c4a07a", "#a07c58", "#7a5c40", "#523e2a"], m2Flint: ["#9a96a2", "#5e5a6a", "#3c3848", "#22202a"],
      m2FlintCortex: ["#f0e8d8", "#d8ccb4", "#b4a68c", "#867a66"], m2KnottyPine: ["#f0cc94", "#d8aa6c", "#ae8048", "#7a5630"], m2GlazedBrick: ["#eaf2ec", "#d0ddd4", "#a8bab0", "#7a8c84"],
      m2Void: ["#4a3e38", "#2e2622", "#1c1614", "#0e0a0a"], m2Joist: ["#b48a5e", "#8e6a44", "#6a4c30", "#46301e"], m2Lath: ["#d2aa78", "#ae8656", "#86643c", "#5a4228"],
    };

    // -------------------------------------------------------------------------------------------- local helpers
    const LIST = [];
    const mat = (o) => { LIST.push(Object.assign({ params: {}, presets: {}, choices: {}, lib: "tex2" }, o)); };
    const pick = (sets, r, seed) => sets[fl(hash(r * 2.7 + seed, 9) * sets.length) % sets.length];
    // lengths that add up to 80 (lo … hi each), the same for the same row and seed
    const randLens = (r, seed, lo, hi) => { const out = []; let s = 0, k = 0; while (TT - s > hi) { const l = lo + fl(hash(r * 9.7 + seed, k++ * 1.3) * (hi - lo + 1)); out.push(l); s += l; } const rest = TT - s; if (rest < lo && out.length) out[out.length - 1] += rest; else out.push(rest); return out; };
    // seeded spots (x, y, r) and the nearest one in wrapped distance (so a stain on the tile's edge runs on into the next)
    const spots = (n, seed, r0, r1) => Array.from({ length: n }, (_, i) => ({ x: hash(i * 3.7 + seed, 1.3) * TT, y: hash(i * 5.1 + seed, 2.9) * TT, r: r0 + hash(i + seed, 7.7) * (r1 - r0), i }));
    // a field of a few big soft blobs (1 at a spot's centre, 0 at its rim, wobbled): for patches bigger than pn's
    const blobF = (x, y, S, wob) => { let f = -1; for (const o of S) { const e = 1 - hyp(wd(x, o.x), wd(y, o.y)) / o.r; if (e > f) f = e; } return f + pn(x * 2, y * 2, S.length) * (wob ?? 0.15); };
    const near = (x, y, S, sy) => { let d = 99, s = null; for (const o of S) { const e = hyp(wd(x, o.x), wd(y, o.y) / (sy || 1)) / o.r; if (e < d) { d = e; s = o; } } return { d, s }; };
    // a crack network (random walks with branches) and the distance to it, wrapped
    function crackSet(seed, n, steps, len, spread) {
      const S = [];
      for (let k = 0; k < n; k++) {
        let x = hash(k * 1.7 + seed, 11) * TT, y = hash(k * 2.3 + seed, 13) * TT, ang = hash(k + seed, 17) * TAU;
        for (let i = 0; i < steps; i++) {
          ang += (hash(k * 31 + i, seed) - 0.5) * (spread ?? 1.2);
          const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len; S.push([x, y, nx, ny, 1 - i / steps]);
          if (hash(k * 7 + i, seed + 3) < 0.28 && i < steps - 1) { const b = ang + (hash(i, k + seed) < 0.5 ? 1 : -1) * 0.9; S.push([nx, ny, nx + Math.cos(b) * len * 0.8, ny + Math.sin(b) * len * 0.8, 0.3]); }
          x = nx; y = ny;
        }
      }
      return S;
    }
    function crackD(x, y, S) { let best = 99, w = 0; for (const s of S) { const ax = s[0], ay = s[1], px = ax + wd(x, ax), py = ay + wd(y, ay), dx = s[2] - ax, dy = s[3] - ay, t = sat(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)), d = hyp(px - ax - t * dx, py - ay - t * dy); if (d < best) { best = d; w = s[4]; } } return { d: best, w }; }
    // a crack's light amount at this pixel (or null): the deep split, a shade beside it
    const crackA = (S, x, y, q, a, wide) => { const c = crackD(x, y, S), cw = mx((0.22 + c.w * 0.25) * (wide || 1), q * 0.5); if (c.d < cw) return 0.07; if (c.d < cw + q * 0.6) return a - 0.16; return null; };
    const crackDelta = (S, x, y, q) => { const c = crackD(x, y, S), cw = mx(0.22 + c.w * 0.25, q * 0.5); return c.d < cw ? -0.6 : c.d < cw + q * 0.6 ? -0.16 : 0; };
    // the nearest centre on a dx × dy lattice (half: every other row shifted dx / 2; ox, oy: the lattice's offset)
    const lat = (x, y, dx, dy, half, ox, oy) => {
      ox = ox || 0; oy = oy || 0; let best = 1e9, U = 0, W = 0, I = 0, J = 0; const j0 = fl((y - oy) / dy);
      for (let j = j0 - 1; j <= j0 + 1; j++) { const sx = ox + (half && md(j, 2) ? dx / 2 : 0), i0 = fl((x - sx) / dx); for (let i = i0 - 1; i <= i0 + 1; i++) { const u = x - (i * dx + sx + dx / 2), v = y - (j * dy + oy + dy / 2), d = u * u + v * v; if (d < best) { best = d; U = u; W = v; I = i; J = j; } } }
      const ni = Math.round(TT / dx), nj = Math.round(TT / dy);
      return { u: U, v: W, i: md(I, ni), j: md(J, nj), id: md(I, ni) * 31 + md(J, nj) };
    };
    // pieces of a tiled surface: fn(x, y, q) → { id, R, a, glint } or null (a joint): the lit lip where the piece up-left differs
    const pieced = (B, R, fn, jt) => each(B, (x, y, X, Y, q) => { const P = fn(x, y, q); if (!P) return B.tone(R.mortar, jt ?? 0.35, X, Y); let a = P.a; if (P.glint && B.three) return B.tone(P.R, 0.95, X, Y); const A = fn(x - q, y - q, q), C = fn(x + q, y + q, q); if (!A || A.id !== P.id) a += 0.24; else if (!C || C.id !== P.id) a -= 0.2; return B.tone(P.R, a, X, Y); });
    // plaster (periodic in the tile both ways): the light offset at a pixel
    const plasterA = (B, x, y, tex, seed) => { const n = Math.sin(x * F * 9 + y * F * 22 + seed) + Math.sin(x * F * 3 - y * F * 7) * 1.3 + pn(x, y, seed) * tex * 0.8; let a = 0; if (B.three) { if (n > 1.85 - tex * 0.25) a += 0.24; else if (n < -1.95 + tex * 0.25) a -= 0.26; if (hash(md(fl(x), TT), fl(y)) > 0.99 - tex * 0.02) a -= 0.28; } else if (hash(fl(x / 3) % 27, fl(y / 3)) > 0.965 - tex * 0.03) a -= 0.2; return a; };
    const paperA = (B, x, y) => (B.three && md(fl(x) + fl(y) * 3, 11) === 0 ? 0.04 : 0);
    // grass blades (3D: one-px blades with lit tips; 2D: chunkier)
    const grassA = (B, x, y) => { if (B.three) { const c = fl(x), h = hash(c, 3.3), t = md(y + h * 4, 4); return (t < 1 ? 0.22 : t > 3 ? -0.2 : 0) + (hash(c, fl((y + h * 4) / 4)) - 0.5) * 0.3; } const c = fl(x / 1.67), h = hash(c, 3.3), t = md(y + h * 5, 5); return (t < 1.67 ? 0.2 : t > 3.33 ? -0.18 : 0) + (hash(c, fl((y + h * 5) / 5)) - 0.5) * 0.24; };
    // a mask's rim, lit from the upper left: inside(x, y) → bool. +1: a pixel outside with the mask up-left of it (the lit lip
    // beyond the hole's lower-right edge), −1: inside, just below-right of the edge (the cast shadow), 0 otherwise
    const rim = (inside, x, y, q, inn) => { if (inn) return inside(x - q * 1.2, y - q * 1.2) ? 0 : -1; return inside(x - q, y - q) ? 1 : 0; };

    // boards in rows across the run: widths (or p.w), lengths per row (summing to 80), stagger, knots, nails, gaps; o.fx(C) may
    // change C.a / C.R (the light, the ramp), clear C.edge, or return a colour outright
    function planks(B, R, p, seed, o) {
      o = o || {};
      const ew = (p.run ?? "EW") !== "NS", G = o.grain ?? 1, W0 = R.wood, W2 = R.wood2 || R.wood;
      let widths = o.widths; if (!widths) { const w = snapDiv(p.w ?? 5); widths = new Array(TT / w).fill(w); }
      const st = []; let c = 0; for (const w of widths) { st.push(c); c += w; }
      const nR = widths.length, Ldef = (p.len ?? 40) >= 60 ? 80 : 40, stag = p.stagger ?? "random";
      const rows = widths.map((w, r) => {
        const ls = o.lens ? o.lens(r) : (Ldef === 80 ? [80] : [40, 40]), cs = []; let s = 0; for (const l of ls) { cs.push(s); s += l; }
        const L = ls[0], off = stag === "half" ? (r % 2) * L / 2 : stag === "third" ? Math.round((r % 3) * L / 3) : fl(hash(r * 13.7 + seed * 0.71, 41.3) * TT);
        return { ls, cs, off };
      });
      const nails = p.nails ?? 1, gaps = p.gaps ?? 1, mix = p.mix ?? 0, knots = o.knots ?? 0.35;
      each(B, (x, y, X, Y, q) => {
        const a0 = ew ? x : y, cm = md(ew ? y : x, TT);
        let r = nR - 1; for (let i = 1; i < nR; i++) if (cm < st[i]) { r = i - 1; break; }
        const w = widths[r], ac = cm - st[r], RW = rows[r], sA = md(a0 - RW.off, TT);
        let bi = RW.ls.length - 1; for (let i = 1; i < RW.ls.length; i++) if (sA < RW.cs[i]) { bi = i - 1; break; }
        const L = RW.ls[bi], al = sA - RW.cs[bi], sb = r * 7 + bi * 3 + seed;
        let a = 0.56 + (hash(sb, 1) - 0.5) * 0.1, grain = 0;
        if (B.three) { const wave = Math.sin(al * 0.23 + ac * 1.7 + sb) + Math.sin(al * 0.071 + sb * 2); if (ab(wave) < 0.16 * G) grain = -0.26; else if (wave > 1.45) grain = 0.24; }
        else if (hash(fl(al / 6) + sb * 7, fl(ac / 2.5)) > 0.86 - (G - 1) * 0.08 && md(fl(al), 6) < 4) grain = -0.26;
        a += grain;
        const kp = hash(sb, 5) * (L - 10) + 5;
        if (hash(sb, 9) < knots && w >= 4) { const dk = hyp(al - kp, (ac - w / 2) * 1.6); if (dk < mx(1.1, q * 0.7)) a = 0.08; else if (dk < 2.4 && B.three) a -= 0.2; }
        const C = { x, y, X, Y, q, a, R: mix > 0 && hash(sb, 13) < mix ? W2 : W0, r, bi, al, ac, w, L, sb, grain, ew, edge: 1, gap: gaps ? 0.06 : 0.24, lit: 0.78, butt: 0.08 };
        if (o.fx) { const out = o.fx(C); if (out != null) return out; }
        let A = C.a;
        if (C.edge) {
          if (ac < q) A = mx(A, C.lit); if (ac >= w - q) A = C.gap;
          if (al < q) A = C.butt;
          else if (nails && B.three && ac >= 1 && ac < w - 1 && al >= 1.5 && al < 2.5 && (fl(ac) === 1 || fl(ac) === w - 2)) return B.tone(R.metal || C.R, 0.3, X, Y);
        }
        return B.tone(C.R, A, X, Y);
      });
    }
    const wearFx = (p, seed) => (C) => { const wv = p.wear ?? 0; if (wv > 0) { const t = mx(0, pn(C.x, C.y, seed * 0.37) + wv - 0.55); if (t > 0) C.a += mn(0.28, t * 0.6) - (C.grain < 0 ? C.grain * 0.5 : 0); } };

    // rows of units (stones, setts): heights hs (summing to 80), lengths per row (summing to 80), a joint; o.unit(U) paints one
    function rowsUnits(B, R, o) {
      const hs = o.hs, ys = []; let y0 = 0; for (const h of hs) { ys.push(y0); y0 += h; }
      const rows = hs.map((h, r) => { const ls = o.lens(r, h), cs = []; let c = 0; for (const l of ls) { cs.push(c); c += l; } return { h, ls, cs, off: o.off ? o.off(r) : fl(hash(r * 17.3 + o.seed * 0.37, 23.9) * TT) }; });
      const jw = o.joint ?? 1;
      each(B, (x, y, X, Y, q) => {
        let r = hs.length - 1; for (let i = 1; i < hs.length; i++) if (y < ys[i]) { r = i - 1; break; }
        const RW = rows[r], v = y - ys[r], s = md(x - RW.off, TT);
        let i = RW.ls.length - 1; for (let k = 1; k < RW.ls.length; k++) if (s < RW.cs[k]) { i = k - 1; break; }
        const U = { x, y, X, Y, q, u: s - RW.cs[i], v, w: RW.ls[i], h: RW.h, r, i, id: r * 17 + i * 5 + o.seed, j2: mx(jw, q) / 2 };
        if (U.u < U.j2 || U.u >= U.w - U.j2 || U.v < U.j2 || U.v >= U.h - U.j2) return o.jointFn ? o.jointFn(U) : B.tone(R.mortar, 0.3, X, Y);
        return o.unit(U);
      });
    }
    const unitA = (U, vary, bev) => { let a = 0.54 + (hash(U.id, 1) - 0.5) * (vary ?? 0.2); bev = bev ?? 0.26; if (U.u < U.j2 + U.q || U.v < U.j2 + U.q) a += bev; else if (U.u >= U.w - U.j2 - U.q || U.v >= U.h - U.j2 - U.q) a -= bev * 0.9; return a; };

    // a brick in a bond (5-px courses): running, english, flemish, stack; null in a joint
    function brickAt(x, y, bond, q, h, w) {
      h = h || 5; w = w || 10;
      const r = fl(y / h), v = y - r * h, j = q * 0.75;
      let u, ww, ci, head = false;
      if (bond === "flemish") { const off = r % 2 ? w * 0.75 : 0, s = md(x - off, w * 1.5); head = s >= w; ww = head ? w / 2 : w; u = head ? s - w : s; ci = fl(md(x - off, TT) / (w * 1.5)) * 2 + (head ? 1 : 0); }
      else if (bond === "english") { head = r % 2 === 1; ww = head ? w / 2 : w; const off = head ? w / 4 : 0; u = md(x - off, ww); ci = fl(md(x - off, TT) / ww); }
      else { const off = bond === "stack" ? 0 : (r % 2) * w / 2; ww = w; u = md(x - off, w); ci = fl(md(x - off, TT) / w); }
      if (u < j || v < j) return null;
      return { u, v, w: ww, h, r, ci, head, id: ci * 13 + r * 7 };
    }
    // a brick's light: base, a lit top/left arris, a shaded bottom/right, the odd pit
    const brickA = (B, K, q, seed, x, y) => { let a = 0.56 + (h2(K.id + seed, 2) - 0.5) * 0.14; const sw = B.three || K.h >= 5 ? q * 1.25 : 0; if (K.u < q * 1.75 || K.v < q * 1.75) a += 0.24; else if (K.u >= K.w - sw || K.v >= K.h - sw) a -= 0.24; if (B.three && hash(fl(x), fl(y)) > 0.93) a -= 0.12; return a; };

    // ============================================================================================ FLOORS
    const WOOD_P = { w: 5, run: "EW", stagger: "random", nails: 1, wear: 0, gaps: 1, mix: 0 };
    const WOOD_C = { w: [4, 5, 8, 10], run: ["EW", "NS"], stagger: ["random", "third", "half"], nails: [0, 1], gaps: [0, 1] };

    // ===== Planks 2 (10)
    const WOODS = [
      ["fl_ash", "Ash boards", "m2Ash", "pineWide", { w: 5, mix: 0.12 }, 101, { grain: 1.35 }, null, { ash: { wood: "#d6be8c" }, "grey ash": { wood: "#bab09c" }, honey: { wood: "#d8b070" } }],
      ["fl_hickory", "Hickory boards", "m2Hickory", "m2HickoryHeart", { w: 5, mix: 0.4 }, 103, { grain: 1.1 }, null, { hickory: { wood: "#cca26a", wood2: "#946a42" }, pale: { wood: "#dcbc8c", wood2: "#b48a5c" } }],
      ["fl_elm", "Elm boards (wide)", "m2Elm", "m2Elm", { w: 8, len: 80 }, 105, { grain: 1.6, knots: 0.2 }, null, { elm: { wood: "#b48254" }, "grey elm": { wood: "#9a8a78" }, honey: { wood: "#c8965e" } }],
      ["fl_cedar", "Cedar boards", "m2Cedar", "m2CedarSap", { w: 5, mix: 0.15 }, 107, { knots: 0.6 }, null, { cedar: { wood: "#c07454", wood2: "#dcb684" }, aromatic: { wood: "#b25e4c", wood2: "#e6c494" } }],
      ["fl_poplar", "Poplar boards", "m2Poplar", "m2PoplarStreak", { w: 8 }, 109, {}, (p, B, R) => { const wf = wearFx(p, 109); return (C) => { wf(C); if (hash(C.sb, 31) < 0.55) { const c = C.w * (0.3 + hash(C.sb, 32) * 0.4) + Math.sin(C.al * 0.15 + C.sb) * C.w * 0.18; if (ab(C.ac - c) < C.w * 0.14) C.R = R.wood2; } }; }, { poplar: { wood: "#ccbe88" }, "painted-over": { wood: "#d8cca0" } }],
      ["fl_oak_quarter", "Quarter-sawn oak", "m2QsOak", "m2QsOak", { w: 5, stagger: "third" }, 111, { knots: 0.1 }, (p, B) => { const wf = wearFx(p, 111); return (C) => { wf(C); const fk = B.three ? hash(fl(C.al / 2.5) + C.sb * 3, fl(C.ac * 1.6)) : hash(fl(C.al / 4) + C.sb * 3, fl(C.ac / 1.67)); if (fk > 0.84 && C.ac > 0.8 && C.ac < C.w - 1) C.a += 0.28; else if (fk < 0.05 && B.three) C.a -= 0.12; }; }, { "golden oak": { wood: "#c2945c" }, "fumed oak": { wood: "#8e6a48" }, "pale oak": { wood: "#d8b48a" } }],
    ];
    for (const [id, label, r1, r2, pp, seed, o, fxf, pre] of WOODS) mat({ id, label, kind: "floor", fam: "Planks 2", surf: "material", params: Object.assign({}, WOOD_P, pp), choices: WOOD_C, regions: { wood: r1, wood2: r2, metal: "nailIron" }, presets: pre,
      paint: (B, R, p) => planks(B, R, p, seed, Object.assign({ fx: fxf ? fxf(p, B, R) : wearFx(p, seed) }, o)) });
    const PINE_W = [8, 5, 10, 6, 8, 4, 10, 5, 8, 6, 10];
    mat({ id: "fl_pine_random", label: "Random-width pine", kind: "floor", fam: "Planks 2", surf: "material", params: { run: "EW", nails: 1, wear: 0.1, gaps: 1, mix: 0.15 }, choices: { run: ["EW", "NS"], nails: [0, 1], gaps: [0, 1] }, regions: { wood: "pineWide", wood2: "heartPine", metal: "nailIron" },
      presets: { pine: { wood: "#d4a670", wood2: "#c88444" }, "old pine": { wood: "#c08a58", wood2: "#9c602c" }, scrubbed: { wood: "#e2ca98", wood2: "#d4a670" } },
      paint: (B, R, p) => planks(B, R, p, 113, { widths: PINE_W, knots: 0.5, lens: (r) => pick([[80], [40, 40], [30, 50], [50, 30], [80]], r, 113), fx: wearFx(p, 113) }) });
    mat({ id: "fl_pegged", label: "Pegged plank", kind: "floor", fam: "Planks 2", surf: "material", params: { w: 10, run: "EW", wear: 0.1, gaps: 1 }, choices: { w: [8, 10], run: ["EW", "NS"], gaps: [0, 1] }, regions: { wood: "chestnutBoard", wood2: "walnutBoard" },
      presets: { chestnut: { wood: "#a26c40", wood2: "#583826" }, pine: { wood: "#d4a670", wood2: "#7c5236" }, oak: { wood: "#b8864e", wood2: "#5e3e20" } },
      paint: (B, R, p) => { const wf = wearFx(p, 115); planks(B, R, Object.assign({}, p, { nails: 0 }), 115, { lens: (r) => pick([[80], [40, 40], [80], [30, 50]], r, 115), fx: (C) => { wf(C); const pr = B.three ? 0.95 : mx(0.9, C.q * 0.6); for (const pa of [2.6, C.L - 2.6]) for (const pc of [C.w * 0.3, C.w * 0.7]) { const du = C.al - pa, dv = C.ac - pc, d = hyp(du, dv); if (d < pr) return B.tone(R.wood2, du + dv < 0 ? 0.66 : 0.44, C.X, C.Y); if (d < pr + 0.7 && B.three) C.a -= 0.2; } } }); } });
    const STRIP_L = [[20, 30, 30], [16, 24, 40], [24, 24, 32], [30, 20, 30], [40, 16, 24], [18, 28, 34]];
    mat({ id: "fl_strip_narrow", label: "Narrow strip (tongue and groove)", kind: "floor", fam: "Planks 2", surf: "material", params: { w: 4, run: "EW", wear: 0, gaps: 0, mix: 0.2 }, choices: { w: [4, 5], run: ["EW", "NS"], gaps: [0, 1] }, regions: { wood: "m2StripOak", wood2: "mapleBoard" },
      presets: { oak: { wood: "#c89a62", wood2: "#dcb680" }, maple: { wood: "#dcb680", wood2: "#f2d6a6" }, "dark oak": { wood: "#8e6234", wood2: "#a26c40" } },
      paint: (B, R, p) => { const wf = wearFx(p, 117); planks(B, R, Object.assign({}, p, { nails: 0 }), 117, { lens: (r) => pick(STRIP_L, r, 117), knots: 0.08, fx: (C) => { wf(C); if (pn(C.x * 2, C.y * 2, 4) > 0.72 && C.grain >= 0) C.a += 0.16; C.butt = 0.18; } }); } });
    mat({ id: "fl_endgrain", label: "End-grain wood blocks", kind: "floor", fam: "Planks 2", surf: "material", params: { size: 10, checks: 0.3 }, choices: { size: [8, 10, 20] }, regions: { wood: "m2EndGrain", mortar: "m2Tar" },
      presets: { pine: { wood: "#b88654" }, oak: { wood: "#a0784c" }, "pale fir": { wood: "#d4ac7c" } },
      paint: (B, R, p) => { const s = [8, 10, 20].includes(p.size) ? p.size : 10; each(B, (x, y, X, Y, q) => {
        const r = fl(y / s), off = (r % 2) * s / 2, u = md(x - off, s), v = y - r * s, ci = fl(md(x - off, TT) / s), id = ci * 13 + r * 7;
        if (u < q || v < q) return B.tone(R.mortar, 0.3, X, Y);
        const cx = s / 2 + (hash(id, 1) - 0.5) * s * 0.9, cy = s / 2 + (hash(id, 2) - 0.5) * s * 0.9, dr = hyp(u - cx, v - cy), ph = hash(id, 3) * 2;
        let a = 0.6 + (hash(id, 4) - 0.5) * 0.16 - dr * 0.014;
        if (B.three ? md(dr + ph, 1.7) < 0.55 : md(dr + ph, 3) < q * 0.6) a -= 0.24;
        const ang = Math.atan2(v - cy, u - cx), da = ab(md(ang - hash(id, 5) * TAU + Math.PI, TAU) - Math.PI);
        if (hash(id, 6) < (p.checks ?? 0.3) && dr > 1.2 && da * dr < mx(0.4, q * 0.5)) a = 0.08;
        if (u < q * 2 || v < q * 2) a += 0.2; else if (u >= s - q || v >= s - q) a -= 0.22;
        return B.tone(R.wood, a, X, Y); }); } });

    // ===== Worn boards (7)
    mat({ id: "fl_boards_trodden", label: "Worn boards (traffic path)", kind: "floor", fam: "Worn boards", surf: "material", params: Object.assign({}, WOOD_P, { w: 5, path: 0.5, along: "EW", wear: 0.8 }), choices: Object.assign({ along: ["EW", "NS"] }, WOOD_C), regions: { wood: "oakBoard", wood2: "walnutBoard", metal: "nailIron" },
      presets: { oak: { wood: "#b8864e" }, pine: { wood: "#d4a670" }, chestnut: { wood: "#a26c40" } },
      paint: (B, R, p) => { const pw = 6 + (p.path ?? 0.5) * 16, along = (p.along ?? "EW") === "EW", wv = p.wear ?? 0.8; planks(B, R, p, 201, { fx: (C) => {
        const t0 = along ? C.x : C.y, c0 = along ? C.y : C.x, cl = 40 + Math.sin(t0 * F) * 6 + Math.sin(t0 * F * 3 + 1) * 2, d = ab(wd(c0, cl)) / pw, t = sat(1.15 - d) * wv;
        if (t > 0) { C.a += t * 0.3 - C.grain * t * 0.7; if (t > 0.35) { C.lit = C.a + 0.06; C.gap = 0.22; C.butt = 0.2; } if (B.three && hash(fl(C.x * 0.5), fl(C.y * 2)) > 0.94 - t * 0.04) C.a -= 0.14; }
        else if (d < 1.5) C.a -= 0.07; } }); } });
    mat({ id: "fl_boards_stained", label: "Stained boards", kind: "floor", fam: "Worn boards", surf: "material", params: Object.assign({}, WOOD_P, { w: 5, water: 0.5, ink: 0.3, grease: 0.4 }), choices: WOOD_C, regions: { wood: "scrubbedPine", stain: "m2Ink", metal: "nailIron" },
      presets: { "scrubbed pine": { wood: "#e2ca98" }, pine: { wood: "#d4a670" }, "walnut ink": { wood: "#d4a670", stain: "#5a3e30" } },
      paint: (B, R, p) => {
        const WS = spots(6, 11, 5, 9).slice(0, Math.round((p.water ?? 0.5) * 6)), IS = spots(5, 23, 1.6, 3.4).slice(0, Math.round((p.ink ?? 0.3) * 5)), GS = spots(5, 37, 6, 11).slice(0, Math.round((p.grease ?? 0.4) * 5));
        planks(B, R, p, 203, { fx: (C) => {
          const { x, y, q } = C;
          for (const s of IS) { const d = hyp(wd(x, s.x), wd(y, s.y)) / s.r + pn(x * 2, y * 2, s.i) * 0.25; if (d < 1) return B.tone(R.stain, d < 0.55 ? 0.3 : 0.48, C.X, C.Y); if (d < 2.4 && hash(fl(x * 1.5), fl(y * 1.5)) > 0.93) return B.tone(R.stain, 0.42, C.X, C.Y); }
          for (const s of GS) { const d = hyp(wd(x, s.x), wd(y, s.y) * 1.3) / s.r + pn(x, y, s.i + 3) * 0.2; if (d < 1) { C.a -= 0.22 + (d < 0.6 ? 0.08 : 0); C.lit = 0.56; break; } }
          for (const s of WS) { const d = hyp(wd(x, s.x), wd(y, s.y)) / s.r + pn(x * 2, y * 2, s.i + 7) * 0.12; if (ab(d - 1) < mx(0.09, q * 0.55 / s.r)) { C.a -= 0.3; break; } if (ab(d - 0.72) < mx(0.05, q * 0.45 / s.r)) { C.a -= 0.18; break; } if (d < 1) { C.a += 0.08; break; } }
        } });
      } });
    mat({ id: "fl_boards_scorched", label: "Scorched boards (hearthside)", kind: "floor", fam: "Worn boards", surf: "material", params: Object.assign({}, WOOD_P, { w: 5, scorch: 0.5 }), choices: WOOD_C, regions: { wood: "pineWide", stain: "m2Char", metal: "nailIron" },
      presets: { pine: { wood: "#d4a670" }, oak: { wood: "#b8864e" }, "heart pine": { wood: "#c88444" } },
      paint: (B, R, p) => { const sc = p.scorch ?? 0.5, CH = spots(4, 43, 7, 13).slice(0, 1 + Math.round(sc * 3)), EM = spots(10, 41, 0.9, 1.6).slice(0, 2 + Math.round(sc * 6)); planks(B, R, p, 205, { fx: (C) => {
        const f = blobF(C.x, C.y, CH, 0.2) + sc * 0.2 - 0.1;
        if (f > 0.42) { if (C.ac >= C.w - C.q) return B.tone(R.stain, 0.05, C.X, C.Y); const c = vor2(C.x, C.y, 4, 7, 0.9); if (c.edge < mx(0.3, C.q * 0.5)) return B.tone(R.stain, 0.06, C.X, C.Y); return B.tone(R.stain, 0.42 + (c.dx + c.dy < -0.5 ? 0.24 : 0) + (B.three && hash(fl(C.x), fl(C.y)) > 0.9 ? 0.2 : 0), C.X, C.Y); }
        if (f > 0.22) { C.a -= 0.3; C.lit = 0.45; } else if (f > 0.05) C.a -= 0.14;
        for (const s of EM) { const d = hyp(wd(C.x, s.x) / 1.4, wd(C.y, s.y)) / s.r; if (d < 1) return B.tone(R.stain, 0.2, C.X, C.Y); if (d < 1.7) { C.a -= 0.2; break; } }
      } }); } });
    mat({ id: "fl_boards_bleached", label: "Sun-bleached boards", kind: "floor", fam: "Worn boards", surf: "material", params: Object.assign({}, WOOD_P, { w: 8, bleach: 0.85, len: 80 }), choices: WOOD_C, regions: { wood: "m2Bleach", wood2: "pineWide", metal: "nailIron" },
      presets: { silver: { wood: "#d2cabb" }, "warm grey": { wood: "#ccc0a8" }, driftwood: { wood: "#b8b0a4" } },
      paint: (B, R, p) => planks(B, R, Object.assign({}, p, { mix: 0 }), 207, { grain: 1.8, fx: (C) => {
        if (hash(C.sb, 21) > (p.bleach ?? 0.85)) C.R = R.wood2; else C.a += 0.04;
        if (hash(C.sb, 22) < 0.55) { const cc = C.w * (0.25 + hash(C.sb, 23) * 0.5), a0 = C.L * hash(C.sb, 24) * 0.5; if (ab(C.ac - cc) < (B.three ? 0.45 : C.q * 0.5) && C.al > a0 && C.al < a0 + C.L * 0.4) C.a = 0.1; }
      } }) });
    mat({ id: "fl_boards_oiled", label: "Oiled dark boards", kind: "floor", fam: "Worn boards", surf: "material", params: Object.assign({}, WOOD_P, { w: 5, nails: 0, sheen: 0.6 }), choices: WOOD_C, regions: { wood: "m2Oiled", metal: "nailIron" },
      presets: { "dark oil": { wood: "#6c4c32" }, "linseed walnut": { wood: "#7c5236" }, ebonised: { wood: "#4a3a32" } },
      paint: (B, R, p) => planks(B, R, p, 209, { fx: (C) => { if (pn(C.x * 2, C.y, 9) > 0.9 - (p.sheen ?? 0.6) * 0.8 && C.grain >= 0) C.a += 0.24; C.lit = 0.74; } }) });
    const chipC = (x, y, ch, seed) => { const c = vor2(x, y, 8, seed, 0.9); return h2(c.id, 3) < ch * 0.6 && c.d1 + pn(x * 2, y * 2, c.id % 7) * 0.8 < 0.8 + hash(c.id, 2) * 2.4 * (0.4 + ch); };
    mat({ id: "fl_boards_chipped", label: "Painted boards, chipped", kind: "floor", fam: "Worn boards", surf: "material", params: Object.assign({}, WOOD_P, { w: 5, chips: 0.4, wear: 0.3 }), choices: WOOD_C, regions: { paint: "m2MilkBlue", wood: "pineWide", metal: "nailIron" },
      presets: { "milk blue": { paint: "#86a4a8" }, "barn red": { paint: "#9e5c40" }, mustard: { paint: "#d6b04c" }, "porch grey": { paint: "#8c8c94" }, sage: { paint: "#90a476" } },
      paint: (B, R, p) => { const ch = p.chips ?? 0.4, wv = p.wear ?? 0.3; planks(B, R, p, 211, { fx: (C) => {
        const t = wv > 0 ? mx(0, pn(C.x, C.y, 3) + wv - 0.55) : 0;
        const ed = mn(C.ac, C.w - C.ac - 0.6, C.al, C.L - C.al), edgeChip = ed < 0.5 + ch * 1.4 * sat(pn(C.x * 2, C.y * 2, 9)) && pn(C.x * 2, C.y * 2, 9) > 0.45 - ch * 0.5;
        if (edgeChip || chipC(C.x, C.y, ch * 0.5, 251) || (t > 0.45 && hash(fl(C.x * 0.4), fl(C.y * 0.6)) < 0.7)) { if (B.three && !edgeChip && !chipC(C.x - 1, C.y - 1, ch * 0.5, 251)) C.a = 0.3; return; }
        C.R = R.paint; C.a = 0.54 + (hash(C.sb, 1) - 0.5) * 0.06 + (C.grain < 0 && B.three ? -0.06 : 0) + mn(0.16, t * 0.4);
        if (B.three && chipC(C.x + 1, C.y + 1, ch * 0.5, 251)) C.a = 0.82;
      } }); } });
    mat({ id: "fl_spatter", label: "Spatter-painted floor", kind: "floor", fam: "Worn boards", surf: "pattern", params: Object.assign({}, WOOD_P, { w: 5, spatter: 0.5, nails: 0 }), choices: WOOD_C, regions: { paint: "m2PorchGrey", paint2: "carpetRed", paint3: "m2Mustard", detail: "tileCream", wood: "pineWide" },
      presets: { grey: { paint: "#8c8c94" }, mustard: { paint: "#d6b04c", paint2: "#5a5462" }, "barn red": { paint: "#9e5c40", paint3: "#86a4a8" }, green: { paint: "#6e9462", paint2: "#d6b04c" } },
      paint: (B, R, p) => { planks(B, R, p, 213, { fx: (C) => { C.R = R.paint; C.a = 0.52 + (hash(C.sb, 1) - 0.5) * 0.06 + (C.grain < 0 && B.three ? -0.07 : 0); C.lit = 0.7; } });
        const d = (p.spatter ?? 0.5) * (B.three ? 0.1 : 0.045), cols = [R.paint2, R.paint3, R.detail];
        each(B, (x, y, X, Y) => { const i = fl(x / 2), j = fl(y / 2); if (B.three && (md(fl(x), 2) || md(fl(y), 2))) return null; for (let k = 0; k < 3; k++) if (hash(i * 1.31 + k * 17.3, j * 2.07 + k * 5.1) > 1 - d) return B.tone(cols[k], hash(i, j + k) > 0.6 ? 0.78 : 0.5, X, Y); return null; }); } });

    // ===== Rug textures (6)
    mat({ id: "fl_rug_braided", label: "Braided rug texture", kind: "floor", fam: "Rug textures", surf: "pattern", params: { size: 8, run: "EW" }, choices: { size: [5, 8, 10], run: ["EW", "NS"] }, regions: { fabric: "carpetRed", fabric2: "carpetBlue", fabric3: "carpetCream", trim: "carpetGold" },
      presets: { harvest: { fabric: "#a24e44", fabric2: "#6e9462", fabric3: "#ead8b6", trim: "#d2a24c" }, "blue and cream": { fabric: "#6a80b0", fabric2: "#4e6088", fabric3: "#ead8b6", trim: "#a24e44" }, "brown wool": { fabric: "#8a6446", fabric2: "#a24e44", fabric3: "#d2a24c", trim: "#52744a" } },
      paint: (B, R, p) => { const h = [5, 8, 10].includes(p.size) ? p.size : 8, ew = p.run !== "NS", cols = [R.fabric, R.fabric2, R.fabric3, R.trim], n = 3 * mx(1, Math.round(TT / (3 * h))), L = TT / n;
        // each braid: three strands, lozenges leaning one way above the middle and the other way below, a colour scheme per braid
        // (neighbouring braids share a strand colour, like a coiled rug changing colour gradually)
        each(B, (x, y, X, Y, q) => {
          const a0 = ew ? x : y, c0 = ew ? y : x, band = fl(c0 / h), v = c0 - band * h, m = (v - h / 2) / (h / 2), top = m < 0;
          if (v < q * 0.9) return B.tone(R.fabric, 0.08, X, Y);
          const base = fl(band / 2) + fl(hash(fl(band / 2), 3) * 4), set = [cols[md(base, 4)], cols[md(base + 1 + (band % 2), 4)], cols[md(base + 2, 4)]];
          const s = a0 + (top ? -1 : 1) * (v - h / 2) * 0.9 + (top ? 0 : L / 2) + fl(hash(band, 7) * n) * L, k = fl(md(s, TT) / L), t = md(s, L) / L, Rr = set[md(k + (top ? 0 : 1), 3)];
          if (t < (B.three ? 0.14 : q / L) || (ab(m) < (B.three ? 0.14 : 0.2) && t > 0.5)) return B.tone(Rr, 0.14, X, Y);
          const a = 0.78 - ab(t - 0.4) * 0.55 - ab(m) * 0.22;
          return B.tone(Rr, a, X, Y); }); } });
    mat({ id: "fl_rug_hooked", label: "Hooked rug texture", kind: "floor", fam: "Rug textures", surf: "pattern", params: {}, regions: { fabric: "m2HookGround", fabric2: "carpetRed", fabric3: "carpetGreen", trim: "carpetGold" },
      presets: { "black ground": { fabric: "#5a4a3e" }, "oat ground": { fabric: "#c8b290", fabric2: "#a24e44" }, "blue ground": { fabric: "#4e6088", trim: "#ead8b6" } },
      paint: (B, R) => each(B, (x, y, X, Y, q) => {
        const loop = B.three ? ((fl(x) & 1) === 0 && (fl(y) & 1) === 0 ? 0.12 : (fl(x) & 1) && (fl(y) & 1) ? -0.1 : 0) : (hash(fl(x / 1.67), fl(y / 1.67)) > 0.8 ? 0.1 : 0);
        const A = lat(x, y, 40, 40, false), r = hyp(A.u, A.v), th = Math.atan2(A.v, A.u), rp = 5.6 + 1.6 * Math.cos(5 * th + A.id);
        if (r < 1.8) return B.tone(R.trim, 0.6 + loop, X, Y);
        if (r < rp) return B.tone(R.fabric2, 0.8 - (r / rp) * 0.42 + loop + (B.three && ab(Math.sin(5 * th + A.id)) < 0.12 ? -0.14 : 0), X, Y);
        if (r < rp + q) return B.tone(R.fabric, 0.08, X, Y);
        for (let k = 0; k < 4; k++) { const ph = k * TAU / 4 + 0.6, lx = A.u - Math.cos(ph) * 10, ly = A.v - Math.sin(ph) * 10, l = lx * Math.cos(ph) + ly * Math.sin(ph), w = -lx * Math.sin(ph) + ly * Math.cos(ph); if (ab(l) < 4.2 && ab(w) < 2.3 * (1 - (l / 4.2) ** 2)) return B.tone(R.fabric3, (ab(w) < mx(0.4, q * 0.5) ? 0.3 : w < 0 ? 0.7 : 0.5) + loop, X, Y); }
        const Bq = lat(x, y, 40, 40, false, -20, -20), r2 = hyp(Bq.u, Bq.v);
        if (r2 < 1.4) return B.tone(R.fabric2, 0.6 + loop, X, Y);
        if (r2 < 3.6 && ab(Math.sin(Math.atan2(Bq.v, Bq.u) * 2)) > 0.6) return B.tone(R.trim, 0.5 + loop, X, Y);
        return B.tone(R.fabric, 0.5 + pn(x, y * 2, 3) * 0.08 + loop, X, Y); }) });
    mat({ id: "fl_rag_weave", label: "Rag weave (hit and miss)", kind: "floor", fam: "Rug textures", surf: "pattern", params: { stripes: 1 }, choices: { stripes: [0, 1] }, regions: { fabric: "carpetBlue", fabric2: "carpetRed", fabric3: "carpetCream", trim: "carpetBrown", detail: "carpetCream" },
      presets: { "blue and red": { fabric: "#6a80b0", fabric2: "#a24e44" }, "harvest": { fabric: "#d2a24c", fabric2: "#a24e44", trim: "#52744a" }, "soft rose": { fabric: "#c49088", fabric2: "#6e9462", trim: "#6a80b0" } },
      paint: (B, R, p) => { const segs = []; for (let s = 0; s < 40; s++) { const ls = randLens(s, 301, 4, 14), cs = []; let c = 0; for (const l of ls) { cs.push(c); c += l; } segs.push({ ls, cs, off: hash(s * 1.9, 5) * TT }); }
        // weft picks 2 px tall of torn strips in runs (hit and miss), a border stripe every 40 px, the warp showing through
        each(B, (x, y, X, Y, q) => {
          const strip = fl(y / 2), v = y - strip * 2, S = segs[strip], sx = md(x - S.off, TT); let k = 0; for (let i = 1; i < S.cs.length; i++) if (sx >= S.cs[i]) k = i;
          const hc = hash(strip * 7 + k, 3); let Rr = hc < 0.42 ? R.fabric : hc < 0.66 ? R.fabric3 : hc < 0.84 ? R.fabric2 : R.trim;
          const sm = md(strip, 20); if (p.stripes && sm < 3) Rr = sm === 1 ? R.fabric3 : R.trim;
          let a = 0.54 + (hash(strip, k + 2) - 0.5) * 0.14;
          if (B.three) { const over = (fl(x / 4) + strip) % 2 === 0; if (!over && md(x, 8) < 1) return B.tone(R.detail, 0.45, X, Y); a += (over ? 0.06 : -0.08) + (v < 1 ? 0.1 : -0.04); }
          else if (md(x + (strip % 2) * 3.33, 6.67) < q) return B.tone(R.detail, 0.42, X, Y);
          return B.tone(Rr, a, X, Y); }); } });
    mat({ id: "fl_matting_sisal", label: "Sisal matting", kind: "floor", fam: "Rug textures", surf: "pattern", params: { size: 8 }, choices: { size: [8, 10, 20] }, regions: { fabric: "m2Sisal" },
      presets: { sisal: { fabric: "#ccb07e" }, coir: { fabric: "#a07a52" }, "pale jute": { fabric: "#dcc8a0" } },
      paint: (B, R, p) => { const s = [8, 10, 20].includes(p.size) ? p.size : 8; each(B, (x, y, X, Y, q) => {
        const col = fl(x / s), t = col % 2 ? x - y : x + y, m = md(t, 4);
        let a = B.three ? (m < 1 ? 0.22 : m < 2 ? 0.46 : m < 3 ? 0.62 : 0.8) : (m < 2 ? 0.38 : 0.68);
        if (md(x, s) < q) a = 0.18;
        if (B.three && hash(fl(x), fl(y)) > 0.95) a += 0.15;
        return B.tone(R.fabric, a + (hash(col, 3) - 0.5) * 0.06, X, Y); }); } });
    mat({ id: "fl_matting_straw", label: "Straw matting (Canton)", kind: "floor", fam: "Rug textures", surf: "pattern", params: { bands: 1, run: "EW" }, choices: { bands: [0, 1], run: ["EW", "NS"] }, regions: { fabric: "m2StrawMat", paint: "carpetRed", paint2: "carpetGreen", detail: "m2StrawMat" },
      presets: { natural: { fabric: "#dcc47c" }, "red check": { fabric: "#dcc47c", paint: "#a24e44", paint2: "#a24e44" }, "aged": { fabric: "#c8aa6c", paint: "#6a80b0" } },
      paint: (B, R, p) => { const ew = p.run !== "NS"; each(B, (x, y, X, Y, q) => {
        const a0 = ew ? x : y, c0 = ew ? y : x, row = fl(c0 / 2), v = c0 - row * 2, wp = md(a0, 8);
        let Rr = R.fabric, a = 0.55 + (hash(row, 3) - 0.5) * 0.18;
        if (p.bands && md(row, 20) >= 2 && md(row, 20) < 5) { Rr = md(fl(a0 / 8) + row, 2) ? R.paint : R.paint2; a = 0.5; }
        if (B.three) { if (v < 0.9) a += 0.16; if (hash(fl(a0 / 3), row) > 0.9) a -= 0.12; }
        if (wp < q && md(row, 2) === 0) return B.tone(R.detail, 0.15, X, Y);
        return B.tone(Rr, a, X, Y); }); } });
    mat({ id: "fl_carpet_turkey", label: "Turkey carpet texture", kind: "floor", fam: "Rug textures", surf: "pattern", params: {}, regions: { fabric: "m2TurkeyRed", fabric2: "m2TurkeyBlue", trim: "carpetGold", fabric3: "carpetGreen" },
      presets: { madder: { fabric: "#a03c34", fabric2: "#3e5684" }, "blue ground": { fabric: "#3e5684", fabric2: "#a03c34" }, "green ground": { fabric: "#52744a", fabric2: "#a03c34" } },
      paint: (B, R) => each(B, (x, y, X, Y) => {
        const kt = B.three ? (md(fl(x) + fl(y), 2) ? 0.04 : -0.04) : 0;
        const A = lat(x, y, 40, 40, false), u = fl(A.u / 2) * 2 + 1, v = fl(A.v / 2) * 2 + 1, o = mx(ab(u), ab(v), (ab(u) + ab(v)) / 1.414);
        if (o < 3) return B.tone(R.trim, 0.62 + kt, X, Y);
        if (o < 4.5) return B.tone(R.fabric, 0.5 + kt, X, Y);
        if (o < 8) return B.tone(ab(u) === ab(v) || u === 1 || v === 1 ? R.fabric3 : R.fabric2, 0.5 + kt, X, Y);
        if (o < 10) return B.tone(R.trim, (o < 9 ? 0.52 : 0.36) + kt, X, Y);
        if (o < 11.5) return B.tone(R.fabric2, 0.3 + kt, X, Y);
        const Bq = lat(x, y, 40, 40, false, -20, -20), u2 = fl(Bq.u / 2) * 2 + 1, v2 = fl(Bq.v / 2) * 2 + 1, o2 = ab(u2) + ab(v2);
        if (o2 < 3) return B.tone(R.trim, 0.6 + kt, X, Y);
        if (o2 < 7 && (ab(u2) < 2 || ab(v2) < 2)) return B.tone(R.fabric2, 0.45 + kt, X, Y);
        return B.tone(R.fabric, 0.52 + kt + (B.three && md(fl(x / 2) + fl(y / 2) * 3, 17) === 0 ? 0.1 : 0), X, Y); }) });

    // ===== Stone 2 (13)
    const STN = { stone: "stoneFlag", stone2: "stoneFlag2", mortar: "mortarS" };
    const LIM_L = [[24, 32, 24], [40, 40], [20, 28, 32], [32, 48], [28, 24, 28], [36, 44]];
    mat({ id: "fl_limestone", label: "Limestone flags", kind: "floor", fam: "Stone 2", surf: "material", params: { size: 16, wear: 0.2 }, choices: { size: [16, 20] }, regions: { stone: "m2Limestone", stone2: "m2Limestone2", mortar: "mortarS" },
      presets: { cream: { stone: "#d6ccb2" }, grey: { stone: "#c0bcb0" }, honey: { stone: "#dcc496" } },
      paint: (B, R, p) => { const h = p.size === 20 ? 20 : 16; rowsUnits(B, R, { hs: new Array(TT / h).fill(h), seed: 301, lens: (r) => pick(LIM_L, r, 301), unit: (U) => {
        let a = unitA(U, 0.18) + pn(U.x, U.y, 3) * 0.05 + ((p.wear ?? 0) > 0 ? mx(0, pn(U.x, U.y, 8) + p.wear - 0.6) * 0.4 : 0);
        if (B.three) { const c = vor2(U.x, U.y, 5, 9, 0.9); if (hash(c.id, 4) > 0.82 && ab(c.d1 - 1.1) < 0.35 && c.dy < 0.3) a -= 0.18; } else if (hash(fl(U.x / 2.5), fl(U.y / 2.5)) > 0.95) a -= 0.18;
        return B.tone(hash(U.id, 7) < 0.3 ? R.stone2 : R.stone, a, U.X, U.Y); } }); } });
    mat({ id: "fl_sandstone", label: "Sandstone flags", kind: "both", fam: "Stone 2", surf: "material", params: { wear: 0.1 }, regions: { stone: "m2Sandstone", stone2: "m2SandstoneRed", mortar: "mortarS" },
      presets: { buff: { stone: "#cc9e6e" }, red: { stone: "#bc7e66", stone2: "#cc9e6e" }, grey: { stone: "#b0a490" } },
      paint: (B, R, p) => rowsUnits(B, R, { hs: [10, 10, 20, 10, 10, 20], seed: 303, lens: (r, h) => pick(h === 20 ? [[40, 40], [20, 40, 20], [30, 50]] : [[20, 20, 40], [40, 20, 20], [30, 30, 20], [20, 30, 30]], r, 303), unit: (U) => {
        const sb = md(U.y + pn(U.x, U.y, U.id % 7) * 1.2 + hash(U.id, 3) * 5, B.three ? 3.2 : 5);
        let a = unitA(U, 0.16) + (sb < (B.three ? 0.5 : U.q * 0.6) ? -0.1 : 0) + pn(U.x * 2, U.y, U.id % 5) * 0.05 + ((p.wear ?? 0) > 0 ? mx(0, pn(U.x, U.y, 4) + p.wear - 0.6) * 0.4 : 0);
        if (B.three && hash(fl(U.x), fl(U.y)) > 0.95) a -= 0.12;
        return B.tone(hash(U.id, 7) < 0.35 ? R.stone2 : R.stone, a, U.X, U.Y); } }) });
    const SETT_L = [[10, 10, 10, 10, 10, 10, 10, 10], [12, 8, 10, 10, 12, 8, 10, 10], [8, 12, 10, 12, 8, 10, 10, 10]];
    mat({ id: "fl_granite_setts", label: "Granite setts", kind: "floor", fam: "Stone 2", surf: "material", params: {}, regions: { stone: "m2Granite", stone2: "m2GranitePink", mortar: "sandS" },
      presets: { grey: { stone: "#9a9696" }, pink: { stone: "#b29084", stone2: "#9a9696" }, "blue-grey": { stone: "#848c9a" } },
      paint: (B, R) => rowsUnits(B, R, { hs: new Array(10).fill(8), seed: 305, joint: 1.5, lens: (r) => pick(SETT_L, r, 305), jointFn: (U) => B.tone(R.mortar, 0.3 + (hash(fl(U.x), fl(U.y)) > 0.7 ? 0.18 : 0), U.X, U.Y), unit: (U) => {
        let a = 0.5 + (hash(U.id, 1) - 0.5) * 0.14 + (-(U.u - U.w / 2) / U.w - (U.v - U.h / 2) / U.h) * 0.38;
        if (U.u < U.j2 + U.q || U.v < U.j2 + U.q) a += 0.14; else if (U.u >= U.w - U.j2 - U.q || U.v >= U.h - U.j2 - U.q) a -= 0.16;
        const hs = B.three ? hash(fl(U.x), fl(U.y)) : hash(fl(U.x / 2), fl(U.y / 2)); if (hs > (B.three ? 0.86 : 0.93)) a += 0.24; else if (hs < (B.three ? 0.1 : 0.05)) a -= 0.24;
        return B.tone(hash(U.id, 7) < 0.25 ? R.stone2 : R.stone, a, U.X, U.Y); } }) });
    mat({ id: "fl_bluestone", label: "Bluestone pavers", kind: "floor", fam: "Stone 2", surf: "material", params: {}, regions: { stone: "m2Bluestone", stone2: "m2BluestoneLilac", mortar: "mortarS" },
      presets: { blue: { stone: "#7a889e" }, lilac: { stone: "#898098", stone2: "#7a889e" }, "slate grey": { stone: "#7c7e86" } },
      paint: (B, R) => pieced(B, R, (x, y, q) => {
        const i = fl(x / 20), j = fl(y / 20); let u = x - i * 20, v = y - j * 20, w = 20, h = 20, id = i * 7 + j;
        const sp = hash(i * 3 + 1, j * 5 + 2); if (sp < 0.25) { const k = u < 10 ? 0 : 1; u -= k * 10; w = 10; id = id * 2 + k; } else if (sp < 0.45) { const k = v < 10 ? 0 : 1; v -= k * 10; h = 10; id = id * 2 + k + 50; }
        if (u < q * 0.6 || v < q * 0.6) return null;
        const cl = Math.sin(u * 0.55 + v * 0.2 + pn(x, y, id) * 3 + id);
        return { id, R: hash(id, 5) < 0.3 ? R.stone2 : R.stone, a: 0.5 + (hash(id, 2) - 0.5) * 0.14 + (B.three ? (cl > 0.86 ? 0.14 : cl < -0.9 ? -0.14 : 0) : 0) + (B.three && hash(fl(x), fl(y)) > 0.95 ? -0.1 : 0) };
      }, 0.3) });
    mat({ id: "fl_marble_checker", label: "Marble checker", kind: "floor", fam: "Stone 2", surf: "pattern", params: { size: 20 }, choices: { size: [8, 10, 20] }, regions: { stone: "m2MarbleW", stone2: "m2MarbleB", mortar: "mortarS" },
      presets: { "black and white": { stone: "#e8e4dc", stone2: "#4c4854" }, "grey and white": { stone: "#e8e4dc", stone2: "#9a989c" }, "rose and cream": { stone: "#efe4d4", stone2: "#b88a80" } },
      paint: (B, R, p) => { const s = [8, 10, 20].includes(p.size) ? p.size : 20; each(B, (x, y, X, Y, q) => {
        const i = fl(x / s), j = fl(y / s), u = x - i * s, v = y - j * s, id = i * 9 + j, dark = (i + j) % 2 === 1;
        if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y);
        const f = Math.sin(u * 0.45 + v * 0.3 + hash(id, 1) * 6 + pn(x * 2, y * 2, id % 5) * 2.4), g = Math.sin(u * 0.2 - v * 0.6 + hash(id, 2) * 6 + pn(x, y, 3) * 2);
        let a = 0.56 + (hash(id, 3) - 0.5) * 0.06;
        if (ab(f) < (B.three ? 0.09 : 0.16)) a = dark ? 0.8 : 0.3; else if (B.three && ab(g) < 0.05) a = dark ? 0.76 : 0.38;
        if (u < q * 1.6 || v < q * 1.6) a += 0.2; else if (u >= s - q || v >= s - q) a -= 0.2;
        if (B.three && u + v > 3 && u + v < 4 && u < s * 0.45) a = 0.95;
        return B.tone(dark ? R.stone2 : R.stone, a, X, Y); }); } });
    mat({ id: "fl_slate_crazy", label: "Slate crazy paving", kind: "floor", fam: "Stone 2", surf: "material", params: { size: 16 }, choices: { size: [10, 16, 20] }, regions: { stone: "slateStone", stone2: "m2SlateGreen", stone3: "m2SlatePlum", mortar: "mortarS" },
      presets: { mixed: { stone: "#6c7486" }, "blue-grey": { stone: "#6c7486", stone2: "#6c7486", stone3: "#7c8494" }, green: { stone: "#6e7c6c", stone2: "#5e6a5c" } },
      paint: (B, R, p) => { const g = [10, 16, 20].includes(p.size) ? p.size : 16; each(B, (x, y, X, Y, q) => {
        const c = vor2(x, y, g, 61, 1), e = c.edge; if (e < mx(0.7, q * 0.5)) return B.tone(R.mortar, 0.24, X, Y);
        const hh = h2(c.id, 3), Rs = hh < 0.5 ? R.stone : hh < 0.78 ? R.stone2 : R.stone3, an = hash(c.id, 4) * Math.PI, t = c.dx * Math.cos(an) + c.dy * Math.sin(an);
        let a = 0.5 + (hash(c.id, 5) - 0.5) * 0.16;
        if (B.three) { const st = md(t + hash(c.id, 6) * 4, 4.5); if (st < 0.6) a += 0.22; else if (st < 1.3) a -= 0.12; } else if (md(t + hash(c.id, 6) * 4, 6) < q * 0.6) a += 0.22;
        if (e < mx(0.7, q * 0.5) + q * 1.1) a += c.dx + c.dy < 0 ? 0.24 : -0.2;
        return B.tone(Rs, a, X, Y); }); } });
    mat({ id: "fl_stepping_stones", label: "Stepping stones in grass", kind: "floor", fam: "Stone 2", surf: "material", params: { size: 7 }, regions: { moss: "m2Grass", stone: "riverStone", stone2: "stoneFlag" },
      presets: { "summer grass": { moss: "#88a656" }, "dry grass": { moss: "#b4a660", stone: "#a29682" }, "slate stones": { stone: "#6c7486" } },
      paint: (B, R, p) => { const rad = mn(9, mx(4, p.size ?? 7)); const inStone = (x, y) => { const c = vor2(x, y, 20, 71, 0.55); return h2(c.id, 6) < 0.6 && c.d1 < rad * (0.9 + hash(c.id, 2) * 0.25) + pn(x * 2, y * 2, 1) * 0.8 ? c : null; };
        each(B, (x, y, X, Y, q) => {
          const c = inStone(x, y);
          if (c) { const Rs = hash(c.id, 4) < 0.4 ? R.stone2 : R.stone; let a = 0.52 + (hash(c.id, 3) - 0.5) * 0.12 + (-c.dx - c.dy) / rad * 0.16; if (!inStone(x - q, y - q)) a += 0.24; else if (!inStone(x + q, y + q)) a -= 0.22; if (B.three && hash(fl(x), fl(y)) > 0.94) a -= 0.12; return B.tone(Rs, a, X, Y); }
          let a = 0.5 + grassA(B, x, y) + pn(x, y, 5) * 0.06; if (inStone(x - q * 1.5, y - q * 1.5)) a -= 0.26;
          return B.tone(R.moss, a, X, Y); }); } });
    // cobbles with moss in the joints and creeping on, or wet (darker, a glint on every stone, water in the joints)
    function cobbles(B, R, p, seed, o) {
      const g = o.g ?? 8, moss = p.moss ?? 0, wet = p.wet ?? 0, MS = spots(7, seed, 9, 17), WS = spots(6, seed + 9, 8, 14);
      each(B, (x, y, X, Y, q) => {
        const c = vor2(x, y, g, seed, o.jit ?? 0.8), e = c.edge, jw = mx((o.mortar ?? 1.6) * 0.5, q * 0.5);
        const mf = moss > 0 ? blobF(x, y, MS, 0.3) + moss * 0.9 - 0.55 : -1, mossy = mf > 0;
        if (e < jw) { if ((mossy && mf > 0.1) || (moss > 0 && h2(c.id, 4) < moss * 0.12)) return B.tone(R.moss, 0.5 + grassA(B, x, y) * 0.7, X, Y); if (wet > 0 && blobF(x, y, WS, 0.3) > 0.5 - wet * 0.6) return B.tone(R.water, 0.34 + (B.three && hash(fl(x), fl(y)) > 0.9 ? 0.4 : 0), X, Y); return B.tone(R.mortar, 0.3 + (hash(fl(x), fl(y)) > 0.8 ? 0.15 : 0), X, Y); }
        if (mossy && e < jw + 0.3 + mf * 1.6 && hash(fl(x * 1.3), fl(y * 1.3)) < 0.7) return B.tone(R.moss, 0.55 + grassA(B, x, y) * 0.6, X, Y);
        const Rs = h2(c.id, seed) < (o.mix ?? 0.25) ? R.stone2 : R.stone;
        let a = 0.54 + h2(c.id, seed + 1) * 0.12 + (-c.dx - c.dy) / g * 0.5 + (c.d1 > g * 0.32 ? -0.1 : 0) - wet * 0.08;
        if (e < jw + q * 1.2) a += c.dx + c.dy < 0 ? 0.2 : -0.22;
        if (wet > 0) { const gl = hyp(c.dx + g * 0.2, c.dy + g * 0.2); if (gl < (B.three ? 0.75 : q * 0.5) && h2(c.id, 9) < 0.7) return B.tone(R.water, 0.95, X, Y); }
        else if (B.three && hash(fl(x * 0.7) + c.id, fl(y * 0.7)) > 0.93) a -= 0.12;
        return B.tone(Rs, a, X, Y);
      });
    }
    mat({ id: "fl_cobble_mossy", label: "Mossy cobbles", kind: "floor", fam: "Stone 2", surf: "material", params: { moss: 0.6 }, regions: { stone: "cobbleStone", stone2: "riverStone", mortar: "earthS", moss: "m2Moss" },
      presets: { grey: { stone: "#9c948e" }, warm: { stone: "#a29682" }, "deep moss": { moss: "#5c743a" } }, paint: (B, R, p) => cobbles(B, R, p, 401, { g: 8, mortar: 1.6 }) });
    mat({ id: "fl_cobble_wet", label: "Wet cobbles", kind: "floor", fam: "Stone 2", surf: "material", params: { wet: 0.6 }, regions: { stone: "m2WetStone", stone2: "riverStone2", mortar: "mudS", water: "m2Water" },
      presets: { grey: { stone: "#6e6c76" }, "blue-grey": { stone: "#666e7e" }, brown: { stone: "#7a6e64" } }, paint: (B, R, p) => cobbles(B, R, p, 403, { g: 10, mortar: 1.6, mix: 0.3 }) });
    mat({ id: "fl_flags_mossy", label: "Mossy flags", kind: "floor", fam: "Stone 2", surf: "material", params: { moss: 0.6, lichen: 0.5 }, regions: { stone: "stoneFlag", stone2: "stoneFlag2", mortar: "earthS", moss: "m2Moss", detail: "m2Lichen" },
      presets: { grey: { stone: "#aca498" }, sandstone: { stone: "#c8aa7c" }, slate: { stone: "#6c7486" } },
      paint: (B, R, p) => { const moss = p.moss ?? 0.6, LS = spots(14, 77, 1.2, 2.6).slice(0, Math.round((p.lichen ?? 0.5) * 14)); each(B, (x, y, X, Y, q) => {
        const c = vor2(x, y, 16, 79, 0.85), e = c.edge, jw = mx(0.9, q * 0.5), mf = nz(x, y, 7);
        if (e < jw) return B.tone(mf > 0.5 - moss ? R.moss : R.mortar, 0.42 + grassA(B, x, y) * 0.6, X, Y);
        if (e < jw + 0.5 + moss * 3 * sat(mf + 0.6) && hash(fl(x * 1.4), fl(y * 1.4)) < 0.4 + moss * 0.5) return B.tone(R.moss, 0.55 + grassA(B, x, y) * 0.6, X, Y);
        if (mf > 0.7 - moss * 0.5) return B.tone(R.moss, 0.5 + grassA(B, x, y) * 0.5, X, Y);
        for (const s of LS) { const d = hyp(wd(x, s.x), wd(y, s.y)) / s.r; if (d < 1 && (d > 0.55 || hash(fl(x), fl(y)) > 0.5)) return B.tone(R.detail, d > 0.85 ? 0.45 : 0.62, X, Y); }
        let a = 0.5 + hash(c.id, 3) * 0.14 - (mf > 0.6 - moss ? 0.08 : 0); if (e < jw + q * 1.2) a += c.dx + c.dy < 0 ? 0.22 : -0.2; if (B.three && hash(fl(x), fl(y)) > 0.94) a -= 0.12;
        return B.tone(hash(c.id, 5) < 0.3 ? R.stone2 : R.stone, a, X, Y); }); } });
    mat({ id: "fl_flags_cracked", label: "Cracked flags", kind: "floor", fam: "Stone 2", surf: "material", params: { size: 20, damage: 0.5 }, choices: { size: [16, 20] }, regions: STN,
      presets: { grey: { stone: "#aca498" }, sandstone: { stone: "#c8aa7c" }, bluestone: { stone: "#7e8a9a" } },
      paint: (B, R, p) => { const s = p.size === 16 ? 16 : 20, dm = p.damage ?? 0.5, CR = crackSet(503, 2 + Math.round(dm * 5), 6, 4);
        courses(B, R, { w: s, h: s, off: 0, seed: 23, vary: 0.22, unit: (c, r) => (hash(c, r * 3) < 0.3 ? R.stone2 : R.stone), tex: (x, y, u, v, ci, r) => {
          const cr = crackDelta(CR, x, y, 1 / B.k); if (cr) return cr;
          const k = hash(ci * 5 + 1, r * 3 + 2); if (k < dm * 0.5) { const cu = k < dm * 0.25 ? u : s - u, cv = hash(ci, r) < 0.5 ? v : s - v; if (cu + cv < 3.2) return -0.32; }
          return (B.three && hash(fl(x), fl(y)) > 0.94 ? -0.12 : 0) + pn(x, y, 3) * 0.04; } }); } });
    mat({ id: "fl_hearth_concrete", label: "Lime-concrete hearth", kind: "both", fam: "Stone 2", surf: "material", params: { cracks: 0.4, soot: 0.4 }, regions: { stone: "m2LimeConcrete", stone2: "gravelS", stain: "m2Soot" },
      presets: { lime: { stone: "#c8c0aa" }, "warm grey": { stone: "#b8ac98" }, "pale": { stone: "#dcd6c6" } },
      paint: (B, R, p) => { const CR = crackSet(511, 1 + Math.round((p.cracks ?? 0.4) * 5), 7, 4.5, 1.4), SO = spots(4, 517, 9, 15).slice(0, Math.round((p.soot ?? 0.4) * 4)); each(B, (x, y, X, Y, q) => {
        let a = 0.55 + pn(x, y, 2) * 0.05 + (B.three && Math.sin(hyp(wd(x, 20), wd(y, 30)) * 1.1) > 0.97 ? 0.1 : 0);
        const ag = B.three ? h2(fl(x) * 0.37 + fl(y) * 7.1, 3) : h2(fl(x / 1.67) * 0.37 + fl(y / 1.67) * 7.1, 3); if (ag > 0.95) return B.tone(R.stone2, ag > 0.975 ? 0.7 : 0.42, X, Y);
        const so = blobF(x, y, SO, 0.25) - 0.25; if (so > 0.3) return B.tone(R.stain, 0.6 + (B.three && hash(fl(x), fl(y)) > 0.8 ? 0.15 : 0), X, Y); if (so > 0 && (!B.three || (X + Y) % 2 === 0)) return B.tone(R.stain, 0.8, X, Y);
        const cr = crackA(CR, x, y, q, a); if (cr != null) a = cr;
        return B.tone(R.stone, a, X, Y); }); } });
    mat({ id: "fl_pavers_grass", label: "Grass-cut pavers", kind: "floor", fam: "Stone 2", surf: "material", params: { size: 16 }, choices: { size: [10, 16, 20] }, regions: { stone: "m2Paver", moss: "m2Grass" },
      presets: { stone: { stone: "#b8ac96" }, brick: { stone: "#a25c46" }, "blue stone": { stone: "#7a889e" } },
      paint: (B, R, p) => { const s = [10, 16, 20].includes(p.size) ? p.size : 16, jw = 1.6; each(B, (x, y, X, Y, q) => {
        const u = md(x, s), v = md(y, s), id = fl(x / s) * 7 + fl(y / s), e = mn(u, v, s - u, s - v);
        const blade = hash(fl(x * 1.2), fl(y * 0.6)) < 0.35;
        if (e < jw || (e < jw + 1.2 && blade)) return B.tone(R.moss, 0.48 + grassA(B, x, y) + (e < jw * 0.5 ? -0.1 : 0), X, Y);
        let a = 0.54 + (hash(id, 2) - 0.5) * 0.14; if (u < jw + q || v < jw + q) a += 0.22; else if (u >= s - jw - q || v >= s - jw - q) a -= 0.22; if (B.three && hash(fl(x), fl(y)) > 0.93) a -= 0.12;
        return B.tone(R.stone, a, X, Y); }); } });

    // ===== Brick 2 (4)
    const BRK = { stone: "m2BrickOld", mortar: "mortarS" };
    const BRK_P = { red: { stone: "#a0644c" }, buff: { stone: "#cead76" }, "old rose": { stone: "#b07068" }, "dark red": { stone: "#7a4032" } };
    mat({ id: "fl_brick_sunk", label: "Worn sunk brick", kind: "floor", fam: "Brick 2", surf: "material", params: { wear: 0.6, bond: "running" }, choices: { bond: ["running", "stack", "english"] }, regions: Object.assign({ earth: "earthS" }, BRK, { stone: "m2BrickOld" }),
      presets: BRK_P, paint: (B, R, p) => { const wv = p.wear ?? 0.6; each(B, (x, y, X, Y, q) => {
        const K = brickAt(x, y, p.bond, q); if (!K) return B.tone(R.earth, 0.45 + (hash(fl(x), fl(y)) > 0.7 ? 0.24 : 0), X, Y);
        let a = 0.58 + (h2(K.id, 2) - 0.5) * 0.16 + ((K.u / K.w - 0.5) + (K.v / K.h - 0.5)) * 0.32 * wv;
        if (K.v < q * 1.75) a = mx(a, 0.76); else if (K.u >= K.w - q || K.v >= K.h - q) a = 0.24; if (B.three && hash(fl(x), fl(y)) > 0.93) a -= 0.12;
        return B.tone(R.stone, a, X, Y); }); } });
    mat({ id: "fl_brick_mossy", label: "Mossy brick", kind: "floor", fam: "Brick 2", surf: "material", params: { moss: 0.6, bond: "running" }, choices: { bond: ["running", "stack", "english"] }, regions: Object.assign({}, BRK, { moss: "m2Moss" }),
      presets: BRK_P, paint: (B, R, p) => { const moss = p.moss ?? 0.6, MSB = spots(6, 77, 10, 18); each(B, (x, y, X, Y, q) => {
        const mf = blobF(x, y, MSB, 0.3) + moss * 0.9 - 0.55, K = brickAt(x, y, p.bond, q);
        if (!K) return B.tone(mf > -0.15 ? R.moss : R.mortar, (mf > -0.15 ? 0.46 : 0.32) + grassA(B, x, y) * 0.5, X, Y);
        const e = mn(K.u, K.v, K.w - K.u, K.h - K.v);
        if (mf > 0 && e < 0.4 + mf * 3 && hash(fl(x * 1.4), fl(y * 1.4)) < 0.75) return B.tone(R.moss, 0.55 + grassA(B, x, y) * 0.5, X, Y);
        return B.tone(R.stone, brickA(B, K, q, 5, x, y) - (mf > -0.2 ? 0.1 : 0), X, Y); }); } });
    mat({ id: "fl_brick_cracked", label: "Cracked brick", kind: "floor", fam: "Brick 2", surf: "material", params: { damage: 0.4, bond: "running" }, choices: { bond: ["running", "stack", "english"] }, regions: Object.assign({}, BRK, { earth: "earthS" }),
      presets: BRK_P, paint: (B, R, p) => { const dm = p.damage ?? 0.4; each(B, (x, y, X, Y, q) => {
        const K = brickAt(x, y, p.bond, q); if (!K) return B.tone(R.mortar, 0.32, X, Y);
        const h1 = hash(K.id, 31), h2 = hash(K.id, 32);
        if (h1 < dm * 0.35) { const cu = h2 < 0.5 ? K.u : K.w - K.u, cv = hash(K.id, 33) < 0.5 ? K.v : K.h - K.v; if (cu * 0.6 + cv < 2.4) return B.tone(R.earth, 0.3 + (hash(fl(x), fl(y)) > 0.6 ? 0.2 : 0), X, Y); }
        let a = brickA(B, K, q, 7, x, y) + (h2 < dm * 0.3 ? -0.08 : 0);
        if (h1 > 1 - dm * 0.6) { const cx = K.w * (0.25 + hash(K.id, 34) * 0.5) + (K.v - K.h / 2) * (h2 - 0.5) * 1.6, d = ab(K.u - cx); if (d < mx(0.3, q * 0.5)) return B.tone(R.stone, 0.06, X, Y); if (d < mx(0.3, q * 0.5) + q) a += K.u > cx ? 0.2 : -0.2; }
        return B.tone(R.stone, a, X, Y); }); } });
    mat({ id: "fl_brick_on_edge", label: "Brick on edge (stretcher bond)", kind: "floor", fam: "Brick 2", surf: "material", params: { run: "EW", wear: 0.2 }, choices: { run: ["EW", "NS"] }, regions: { stone: "brickRed", mortar: "mortarS" },
      presets: { red: { stone: "#a25c46" }, buff: { stone: "#cead76" }, "old rose": { stone: "#b07068" } },
      paint: (B, R, p) => each(B, (x, y, X, Y, q) => { const ns = p.run === "NS", xx = ns ? y : x, yy = ns ? x : y, K = brickAt(xx, yy, "running", q, 4, 10); if (!K) return B.tone(R.mortar, 0.32, X, Y);
        let a = brickA(B, K, q, 9, x, y) + ((p.wear ?? 0) > 0 ? mx(0, pn(x, y, 5) + p.wear - 0.6) * 0.5 : 0);
        if (ns) { const lit = K.u < q * 1.75 || K.v < q * 1.75, sh = K.u >= K.w - q * 1.25 || K.v >= K.h - q * 1.25; a = 0.56 + (hash(K.id + 9, 2) - 0.5) * 0.12 + (lit ? 0.24 : sh ? -0.24 : 0); }
        return B.tone(R.stone, a, X, Y); }) });

    // ===== Tile 2 (6)
    const glaze = (B, u, v, s, q) => { let a = 0; if (u < q * (B.three ? 1.6 : 1) || v < q * (B.three ? 1.6 : 1)) a = 0.24; else if (u >= s - q || v >= s - q) a = -0.26; return a; };
    mat({ id: "fl_tile_spongeware", label: "Spongeware tile", kind: "both", fam: "Tile 2", surf: "pattern", params: { size: 16 }, choices: { size: [10, 16, 20] }, regions: { ceramic: "tileCream", ceramic2: "m2Sponge", mortar: "mortarS" },
      presets: { blue: { ceramic2: "#6e88bc" }, green: { ceramic2: "#82a674" }, brown: { ceramic2: "#a07a56" }, red: { ceramic2: "#b45e4a" } },
      paint: (B, R, p) => { const s = [10, 16, 20].includes(p.size) ? p.size : 16; each(B, (x, y, X, Y, q) => {
        const u = md(x, s), v = md(y, s), id = fl(x / s) * 9 + fl(y / s); if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y);
        const dc = hyp(u - s / 2, v - s / 2), dk = hyp(mn(u, s - u), mn(v, s - v)), r = s * 0.27, k = B.three ? 1 : 0.6;
        if ((dc < r || dk < r) && hash(fl(x * k), fl(y * k)) > 0.42 + mn(dc, dk) / r * 0.3) return B.tone(R.ceramic2, hash(fl(x * k) + 3, fl(y * k)) > 0.6 ? 0.3 : 0.52, X, Y);
        return B.tone(R.ceramic, 0.56 + (hash(id, 2) - 0.5) * 0.06 + glaze(B, u, v, s, q), X, Y); }); } });
    // Delft: a little picture in a ring on every tile (windmill, sailboat, tulip), "ox-head" corners
    const DELFT = [
      ["....2....", "..2.2.2..", "...222...", "2222222..", "...121...", "...111...", "..11111..", "..11211..", "111111111"],
      ["....1....", "....12...", "...112...", "..1112...", ".11112...", "....1....", "222222222", ".2222222.", "..1.1.1.."],
      ["..1...1..", "..11.11..", "...111...", "....2....", ".2..2..2.", "..2.2.2..", "...222...", "....2....", "..22222.."],
    ];
    mat({ id: "fl_tile_delft", label: "Delft tile", kind: "both", fam: "Tile 2", surf: "pattern", params: {}, regions: { ceramic: "m2DelftWhite", ceramic2: "m2Delft", mortar: "mortarS" },
      presets: { blue: { ceramic2: "#4e6eb0" }, manganese: { ceramic2: "#7a5a6a" }, green: { ceramic2: "#5e8054" } },
      paint: (B, R) => { const s = 16; each(B, (x, y, X, Y, q) => {
        const u = md(x, s), v = md(y, s); if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y);
        const cu = mn(u, s - u), cv = mn(v, s - v), cd = cu + cv, rr = hyp(u - s / 2, v - s / 2);
        if (cd < 3.2 && cd > 1.4 && (cu < q * 0.7 || cv < q * 0.7 || ab(cu - cv) < q * 0.6)) return B.tone(R.ceramic2, 0.5, X, Y);
        if (ab(rr - 6.4) < mx(0.4, q * 0.45)) return B.tone(R.ceramic2, 0.55, X, Y);
        return B.tone(R.ceramic, 0.56 + glaze(B, u, v, s, q) + (B.three && ab(u - v - 3) < 0.6 && u > 9 && u < 13 ? 0.4 : 0), X, Y); });
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const D = DELFT[fl(hash(i, j * 3) * 3) % 3]; for (let b = 0; b < 9; b++) for (let a = 0; a < 9; a++) { const ch = D[b][a]; if (ch === ".") continue; const x0 = i * s + 3.5 + a, y0 = j * s + 3.5 + b; B.rect(x0, y0, x0 + 1, y0 + 1, (x, y, X, Y) => B.tone(R.ceramic2, ch === "1" ? 0.5 : 0.25, X, Y)); } } } });
    mat({ id: "fl_tile_quarry", label: "Quarry tile", kind: "floor", fam: "Tile 2", surf: "pattern", params: { size: 10, wear: 0.2 }, choices: { size: [8, 10, 16] }, regions: { ceramic: "m2QuarryRed", ceramic2: "m2QuarryBrown", ceramic3: "m2QuarryBuff", mortar: "mortarS" },
      presets: { red: { ceramic: "#a4563e" }, "buff mix": { ceramic: "#c89a66", ceramic3: "#a4563e" }, "dark": { ceramic: "#865842", ceramic2: "#644030" } },
      paint: (B, R, p) => { const s = [8, 10, 16].includes(p.size) ? p.size : 10; courses(B, R, { w: s, h: s, off: 0, seed: 29, joint: 1.4, vary: 0.2, unit: (c, r) => { const h = hash(c * 3 + 7, r * 5 + 1); return h < 0.6 ? R.ceramic : h < 0.85 ? R.ceramic2 : R.ceramic3; },
        tex: (x, y, u, v, c, r) => { const d = hash(c, r + 9) * 4; return -((d < 1 ? u : d < 2 ? s - u : d < 3 ? v : s - v) / s) * 0.18 + (B.three && hash(fl(x), fl(y)) > 0.93 ? -0.14 : 0) + ((p.wear ?? 0) > 0 ? mx(0, pn(x, y, 6) + p.wear - 0.6) * 0.5 : 0); } }); } });
    // penny rounds: rows 4 px apart, 5 px across, every other row shifted half
    const pennyAt = (x, y, s) => { const sy = s * 0.8, j0 = fl(y / sy); let best = 1e9, bi = 0, bj = 0, du = 0, dv = 0; for (let j = j0 - 1; j <= j0 + 1; j++) { const ox = md(j, 2) ? s / 2 : 0, i0 = fl((x - ox) / s); for (let i = i0 - 1; i <= i0 + 1; i++) { const cx = i * s + ox + s / 2, cy = j * sy + sy / 2, d = hyp(x - cx, y - cy); if (d < best) { best = d; bi = md(i, TT / s); bj = md(j, TT / sy); du = x - cx; dv = y - cy; } } } return { d: best, i: bi, j: bj, du, dv }; };
    const pennyPaint = (B, R, s, pickR) => each(B, (x, y, X, Y, q) => { const P = pennyAt(x, y, s), r = s * 0.42; if (P.d > r) return B.tone(R.mortar, 0.32, X, Y); let a = 0.56 - (P.du + P.dv) / r * 0.16; if (P.d > r - q && P.du + P.dv > 0) a -= 0.18; else if (P.d > r - q) a += 0.16; if (B.three && hyp(P.du + r * 0.35, P.dv + r * 0.35) < 0.6) a = 0.95; return B.tone(pickR(P), a, X, Y); });
    mat({ id: "fl_tile_penny", label: "Penny round tile", kind: "floor", fam: "Tile 2", surf: "pattern", params: { size: 5, accent: 0.15 }, choices: { size: [5, 10] }, regions: { ceramic: "tileCream", ceramic2: "tileBlack", mortar: "mortarS" },
      presets: { "white and black": { ceramic: "#efe2c4", ceramic2: "#5a5462" }, "white and blue": { ceramic: "#efe2c4", ceramic2: "#7898c6" }, green: { ceramic: "#82a674", ceramic2: "#efe2c4" } },
      paint: (B, R, p) => { const s = p.size === 10 ? 10 : 5; pennyPaint(B, R, s, (P) => (hash(P.i * 3.3, P.j * 1.7) < (p.accent ?? 0.15) ? R.ceramic2 : R.ceramic)); } });
    const starTile = (u, v) => mn(mx(ab(u), ab(v)) - 6.4, (ab(u) + ab(v) - 10) / Math.SQRT2);
    mat({ id: "fl_tile_star", label: "Tile: star and cross", kind: "both", fam: "Tile 2", surf: "pattern", params: {}, regions: { ceramic: "tileCream", ceramic2: "tileGreen", ceramic3: "tileOchre", mortar: "mortarS" },
      presets: { "cream and green": { ceramic: "#efe2c4", ceramic2: "#82a674" }, "white and blue": { ceramic: "#efe2c4", ceramic2: "#7898c6", ceramic3: "#7898c6" }, "terracotta": { ceramic: "#c47448", ceramic2: "#efe2c4" } },
      paint: (B, R) => pieced(B, R, (x, y, q) => { const i = fl(x / 20), j = fl(y / 20), u = x - i * 20 - 10, v = y - j * 20 - 10, f = starTile(u, v), jw = mx(0.45, q * 0.5); if (ab(f) < jw) return null;
        if (f < 0) { const r = hyp(u, v); if (r < 2.4) return { id: i * 9 + j + 500, R: R.ceramic3, a: 0.56 }; return { id: i * 9 + j, R: R.ceramic, a: 0.56 + (hash(i, j) - 0.5) * 0.06, glint: ab(u - v + 3) < 0.5 && u < -1 && u > -4 }; }
        return { id: 900 + md(fl((x + 10) / 20), 4) * 9 + md(fl((y + 10) / 20), 4), R: R.ceramic2, a: 0.52 }; }, 0.38) });
    mat({ id: "fl_tile_geometric", label: "Tile: three-colour geometric", kind: "floor", fam: "Tile 2", surf: "pattern", params: { size: 16 }, choices: { size: [10, 16, 20] }, regions: { ceramic: "tileOchre", ceramic2: "tileRed", ceramic3: "tileBlack", mortar: "mortarS" },
      presets: { victorian: { ceramic: "#d0a456", ceramic2: "#b45e4a", ceramic3: "#5a5462" }, "cream and blue": { ceramic: "#efe2c4", ceramic2: "#7898c6", ceramic3: "#58749e" }, "green and buff": { ceramic: "#d0a456", ceramic2: "#82a674", ceramic3: "#5a5462" } },
      paint: (B, R, p) => { const s = [10, 16, 20].includes(p.size) ? p.size : 16, h = s / 2, dr = s * 0.22; pieced(B, R, (x, y, q) => {
        const i = fl(x / s), j = fl(y / s), u = x - i * s - h, v = y - j * s - h, jw = mx(0.4, q * 0.5), cid = i * 9 + j;
        if (h - ab(u) < jw || h - ab(v) < jw) return null;
        const dd = ab(u) + ab(v); if (ab(dd - dr) < jw) return null; if (dd < dr) return { id: cid * 5, R: R.ceramic3, a: 0.5 };
        if (ab(ab(u) - ab(v)) < jw) return null;
        const top = ab(v) > ab(u), k = top ? (v < 0 ? 1 : 2) : (u < 0 ? 3 : 4);
        return { id: cid * 5 + k, R: top ? R.ceramic2 : R.ceramic, a: 0.54 + (hash(cid, k) - 0.5) * 0.08 }; }, 0.38); } });

    // ===== Ground (10)
    mat({ id: "fl_dirt_cracked", label: "Dry cracked dirt", kind: "floor", fam: "Ground", surf: "material", params: { size: 16, crack: 0.5 }, choices: { size: [10, 16, 20] }, regions: { earth: "m2DryDirt" },
      presets: { dust: { earth: "#ba9a70" }, "red clay": { earth: "#c08a62" }, "grey silt": { earth: "#a8a090" } },
      paint: (B, R, p) => { const g = [10, 16, 20].includes(p.size) ? p.size : 16, cw = 0.4 + (p.crack ?? 0.5) * 1.2; each(B, (x, y, X, Y, q) => {
        const c = vor2(x, y, g, 81, 0.85), e = c.edge, jw = mx(cw * 0.5, q * 0.5); if (e < jw) return B.tone(R.earth, 0.07, X, Y);
        let a = 0.54 + (hash(c.id, 2) - 0.5) * 0.12 + pn(x * 2, y * 2, 3) * 0.04; if (e < jw + q * 1.3) a += c.dx + c.dy < 0 ? 0.24 : -0.2;
        if (B.three && hash(fl(x), fl(y)) > 0.93) a += hash(fl(y), fl(x)) > 0.5 ? 0.16 : -0.14; else if (!B.three && hash(fl(x / 2), fl(y / 2)) > 0.96) a -= 0.16;
        const c2 = vor2(x, y, g / 2, 83, 0.9); if (c2.edge < mx(0.25, q * 0.45) && hash(c2.id, 1) < 0.35 && c.d1 > 2) a = 0.2;
        return B.tone(R.earth, a, X, Y); }); } });
    mat({ id: "fl_dirt_path", label: "Footworn dirt path", kind: "floor", fam: "Ground", surf: "material", params: { width: 0.5, run: "EW", prints: 1 }, choices: { run: ["EW", "NS"], prints: [0, 1] }, regions: { earth: "m2PathDirt", moss: "m2Grass", detail: "gravelS" },
      presets: { "summer": { moss: "#88a656" }, "dry": { moss: "#b4a660", earth: "#c4a47c" }, "red clay": { earth: "#b07a56" } },
      paint: (B, R, p) => { const ew = p.run !== "NS", hw = 8 + (p.width ?? 0.5) * 18; each(B, (x, y, X, Y, q) => {
        const t = ew ? x : y, c = ew ? y : x, cl = 40 + Math.sin(t * F) * 5 + Math.sin(t * F * 2 + 2) * 2, dc = wd(c, cl), d = ab(dc) - hw + pn(x * 2, y * 2, 3) * 3;
        if (d > 0) { let a = 0.5 + grassA(B, x, y) + pn(x, y, 4) * 0.08; if (d < 1.4) a -= 0.16; return B.tone(R.moss, a, X, Y); }
        let a = 0.56 + pn(x, y, 7) * 0.06 + sat(-d / hw) * 0.08; if (d > -1.6) a -= 0.12;
        if (p.prints) { const k = fl(t / 10), sd = k % 2 ? 2.6 : -2.6, pu = (md(t, 10) - 5) / 2.4, pv = (dc - sd) / 1.15, pd = pu * pu + pv * pv; if (pd < 1 && ab(md(t, 10) - 5.6) > 0.45) return B.tone(R.earth, pu < -0.3 || pv < -0.4 ? 0.3 : 0.4, X, Y); }
        const pb = vor2(x, y, 8, 87, 0.9); if (pb.d1 < (B.three ? 0.9 : q * 0.6) && hash(pb.id, 2) < 0.35) return B.tone(R.detail, pb.dx + pb.dy < 0 ? 0.78 : 0.45, X, Y);
        if (B.three && hash(fl(x), fl(y)) > 0.94) a += 0.14;
        return B.tone(R.earth, a, X, Y); }); } });
    mat({ id: "fl_mud_ruts", label: "Rutted mud", kind: "floor", fam: "Ground", surf: "material", params: { run: "EW", water: 0.5, puddles: 0.3 }, choices: { run: ["EW", "NS"] }, regions: { earth: "mudS", water: "m2Water", detail: "gravelS" },
      presets: { brown: { earth: "#6e543e" }, clay: { earth: "#8a5e42" }, "grey mud": { earth: "#6c665c" } },
      paint: (B, R, p) => { const ew = p.run !== "NS", wv = p.water ?? 0.5, pu = p.puddles ?? 0.3, MP = spots(4, 93, 5, 9).slice(0, Math.round(pu * 4)); each(B, (x, y, X, Y, q) => {
        const t = ew ? x : y, c = ew ? y : x, cl = 40 + Math.sin(t * F) * 3;
        let a = 0.54 + pn(x, y, 3) * 0.06 + (B.three && hash(fl(x), fl(y)) > 0.93 ? 0.14 : 0);
        for (const off of [-10, 10]) { const dc = wd(c, cl + off), w = 3.2 + pn(x, y, off) * 0.6;
          if (ab(dc) < w) { if (pn(t * 2, off, 5) * 0.7 + pn(x * 2, y * 2, 6) * 0.3 > 0.5 - wv && ab(dc) < w - q) return B.tone(R.water, 0.4 + (B.three && md(fl(t * 0.5) + fl(dc * 2), 5) === 0 ? 0.36 : 0) + (dc < -w + 1.6 ? -0.2 : 0), X, Y); return B.tone(R.earth, dc < -w + 1.4 ? 0.12 : 0.28, X, Y); }
          if (ab(dc) < w + 1.6) a += dc > 0 ? 0.22 : -0.1; }
        if (pu > 0 && blobF(x, y, MP, 0.3) > 0.45) return B.tone(R.water, 0.45 + (B.three && md(fl(x) - fl(y), 9) === 0 ? 0.3 : 0), X, Y);
        const pb = vor2(x, y, 10, 91, 0.9); if (pb.d1 < (B.three ? 0.9 : q * 0.6) && h2(pb.id, 2) < 0.12) return B.tone(R.detail, pb.dx + pb.dy < 0 ? 0.5 : 0.3, X, Y);
        return B.tone(R.earth, a, X, Y); }); } });
    // a stalk per Voronoi cell (g = 8): mostly lying across the run, lit along its upper edge, a shade along the lower
    const strawAt = (B, R, x, y, X, Y, q, seed, len) => { const c = vor2(x, y, 8, seed, 1), an = (h2(c.id, seed) - 0.5) * 1.6 + (seed % 2 ? 0.3 : -0.3), l = c.dx * Math.cos(an) + c.dy * Math.sin(an), w = -c.dx * Math.sin(an) + c.dy * Math.cos(an), hw = B.three ? 0.75 : q * 0.55;
      if (ab(w) < hw && ab(l) < len) { const Rr = h2(c.id, seed + 2) < 0.3 ? R.detail : R.earth; let a = 0.6 - l / len * 0.12; if (w < -hw + (B.three ? 0.5 : 0)) a = 0.8; else if (w > hw - (B.three ? 0.5 : q * 0.5)) a = 0.36; if (B.three && md(fl(l + 9), 5) === 0) a -= 0.12; return B.tone(Rr, a, X, Y); } return null; };
    mat({ id: "fl_straw_deep", label: "Loose straw (deep)", kind: "floor", fam: "Ground", surf: "material", params: {}, regions: { earth: "strawS", detail: "m2StrawOld" },
      presets: { "fresh straw": { earth: "#dcb866" }, "old straw": { earth: "#c4a868" }, hay: { earth: "#c8be6c", detail: "#a0a058" } },
      paint: (B, R) => each(B, (x, y, X, Y, q) => { const S = [[0, 0, 5], [4, 2.5, 8], [1.5, 5.5, 11], [6, 4.2, 14], [2.8, 1.4, 17], [5.2, 6.6, 20]]; for (const [ox, oy, sd] of S) { const c = strawAt(B, R, x + ox, y + oy, X, Y, q, sd, 6); if (c) return c; } return B.tone(R.detail, 0.1 + (hash(fl(x), fl(y)) > 0.75 ? 0.22 : 0), X, Y); }) });
    mat({ id: "fl_sand_shells", label: "Sand with shells", kind: "floor", fam: "Ground", surf: "material", params: { shells: 0.5, pebbles: 0.4 }, regions: { earth: "sandS", detail: "m2Shell", stone: "riverStone" },
      presets: { sand: { earth: "#dcc290" }, "pale sand": { earth: "#ecdcb4" }, "grey sand": { earth: "#c4bca8" } },
      paint: (B, R, p) => { const SH = spots(8, 97, 3.6, 5).slice(0, Math.round((p.shells ?? 0.5) * 8)), pb = p.pebbles ?? 0.4; each(B, (x, y, X, Y, q) => {
        for (const s of SH) { const du = wd(x, s.x), dv = wd(y, s.y), an = hash(s.i, 4) * TAU, u = du * Math.cos(an) + dv * Math.sin(an), v = -du * Math.sin(an) + dv * Math.cos(an), r = hyp(u, v), th = Math.atan2(v, u);
          if (r < s.r && v > -s.r * 0.15 && ab(th - Math.PI / 2) < 1.3) return B.tone(R.detail, (B.three ? (Math.sin(th * 9) > 0.3 ? 0.78 : 0.5) : (Math.sin(th * 5) > 0 ? 0.75 : 0.5)) - (r > s.r - q ? 0.2 : 0), X, Y);
          if (r < s.r + 1.2 && dv > 0 && du > -1) { if (r < s.r + q * 0.9) return B.tone(R.earth, 0.3, X, Y); } }
        const c = vor2(x, y, 8, 99, 0.9); if (c.d1 < mx(1.2, q * 0.7) && h2(c.id, 2) < pb * 0.35) return B.tone(R.stone, c.dx + c.dy < 0 ? 0.75 : 0.45, X, Y);
        const rip = Math.sin(x * F * 2 + y * F * 8 + pn(x, y, 3) * 1.6);
        return B.tone(R.earth, 0.52 + rip * 0.12 + (B.three && hash(fl(x), fl(y)) > 0.85 ? 0.12 : 0), X, Y); }); } });
    // snow: drifts shaded from their slope (lit to the upper left), blue in the hollows, sparkles
    const driftF = (x, y, s) => nz(x, y, s) * 0.75 + nz(x * 2, y * 2, s + 2) * 0.25;
    const snowA = (B, x, y, s) => { const sl = driftF(x - 1.5, y - 1.5, s) - driftF(x + 1.5, y + 1.5, s); return 0.6 + sl * 1.1 + (B.three && hash(fl(x), fl(y)) > 0.992 ? 0.4 : 0) + (B.three && h2(fl(x) * 0.31 + fl(y) * 7.3, 2) > 0.985 ? -0.3 : 0); };
    mat({ id: "fl_snow_fresh", label: "Fresh snow", kind: "floor", fam: "Snow", surf: "material", params: {}, regions: { snow: "m2Snow" }, presets: { snow: { snow: "#eef2f8" }, "dusk snow": { snow: "#d8dcec" }, "warm snow": { snow: "#f6f2ea" } },
      paint: (B, R) => each(B, (x, y, X, Y) => B.tone(R.snow, snowA(B, x, y, 3), X, Y)) });
    const bootPrint = (t, c, k, sd) => { const pu = (md(t, 10) - 5) / 2.4, pv = (c - sd) / 1.15; return pu * pu + pv * pv < 1 && ab(md(t, 10) - 5.6) > 0.4 ? { pu, pv } : null; };
    mat({ id: "fl_snow_trodden", label: "Trodden snow", kind: "floor", fam: "Snow", surf: "material", params: { run: "EW", prints: 1 }, choices: { run: ["EW", "NS"], prints: [0, 1] }, regions: { snow: "m2Snow", stain: "m2Slush" },
      presets: { snow: { snow: "#eef2f8" }, dusk: { snow: "#d8dcec" }, muddy: { stain: "#9a8a76" } },
      paint: (B, R, p) => { const ew = p.run !== "NS"; each(B, (x, y, X, Y, q) => {
        const t = ew ? x : y, c = ew ? y : x, cl = 40 + Math.sin(t * F) * 4, dc = wd(c, cl), d = ab(dc) - 9 + nz(x * 2, y * 2, 4) * 3;
        if (p.prints) { const bp = bootPrint(t, dc, 0, md(fl(t / 10), 2) ? 3 : -3) || bootPrint(t + 30, wd(c, 14), 0, md(fl((t + 30) / 10), 2) ? 2.6 : -2.6); if (bp) return B.tone(R.snow, bp.pu + bp.pv < -0.4 ? 0.12 : 0.3, X, Y); }
        if (d < 0) { const a = 0.5 + nz(x * 2, y, 5) * 0.3 + (B.three && hash(fl(x * 0.5), fl(y)) > 0.85 ? -0.1 : 0); if (nz(x, y * 2, 8) > 0.45) return B.tone(R.stain, 0.62 + (B.three && hash(fl(x), fl(y)) > 0.8 ? 0.15 : 0), X, Y); return B.tone(R.snow, a, X, Y); }
        let a = snowA(B, x, y, 5); if (d < 1.5) a += dc > 0 ? 0.25 : -0.2; return B.tone(R.snow, a, X, Y); }); } });
    mat({ id: "fl_snow_slush", label: "Slush", kind: "floor", fam: "Snow", surf: "material", params: { water: 0.4, dirt: 0.5 }, regions: { snow: "m2Slush", snow2: "m2Snow", earth: "mudS", water: "m2Water" },
      presets: { grey: { snow: "#b2aea6" }, brown: { snow: "#a89c8a" }, "town slush": { snow: "#9e9a94", earth: "#5a4a3e" } },
      paint: (B, R, p) => each(B, (x, y, X, Y) => {
        const m = nz(x, y, 3);
        if (m > thrOf((p.water ?? 0.4) * 0.6)) return B.tone(R.water, 0.42 + (B.three && md(fl(x) + fl(y) * 2, 11) === 0 ? 0.35 : 0) + (pn(x * 2, y, 7) > 0.6 ? 0.2 : 0), X, Y);
        const cl = nz(x * 2, y * 2, 9); if (cl > 0.32) return B.tone(R.snow2, snowA(B, x, y, 11) - (cl < 0.38 ? 0.2 : 0.04), X, Y);
        if (nz(x, y, 12) > thrOf((p.dirt ?? 0.5) * 0.3)) return B.tone(R.earth, 0.45 + (B.three && hash(fl(x), fl(y)) > 0.7 ? 0.2 : 0), X, Y);
        return B.tone(R.snow, 0.5 + nz(x, y, 13) * 0.2 + (B.three && hash(fl(x), fl(y)) > 0.9 ? 0.14 : 0), X, Y); }) });
    mat({ id: "fl_puddles", label: "Puddles", kind: "floor", fam: "Ground", surf: "material", params: { base: "flags", puddles: 0.5 }, choices: { base: ["flags", "boards", "earth"] }, regions: { stone: "stoneFlag", wood: "barnBoard", earth: "mudS", mortar: "mortarS", water: "m2Water", metal: "nailIron" },
      presets: { grey: { stone: "#aca498", wood: "#968e86" }, "warm": { stone: "#c8aa7c", wood: "#a26c40", earth: "#8e7052" }, "evening": { water: "#7c8cb0" } },
      paint: (B, R, p) => { const pu = p.puddles ?? 0.5, PS = spots(6, 601, 7, 13).slice(0, 1 + Math.round(pu * 5)), thr = 0.3, M = (x, y) => blobF(x, y, PS, 0.3);
        const wet = (x, y) => { const m = M(x, y); return m > thr ? 2 : m > thr - 0.12 ? 1 : 0; };
        const water = (x, y, X, Y, q) => { if (M(x - q, y - q) <= thr) return B.tone(R.water, 0.2, X, Y); const rf = nz(x * 2, y, 23); return B.tone(R.water, 0.48 + (rf > 0.5 ? 0.3 : 0) + (B.three && md(fl(x) + fl(y) * 3, 13) === 0 ? 0.3 : 0), X, Y); };
        if (p.base === "boards") planks(B, R, { w: 8, run: "EW", nails: 1, gaps: 1 }, 601, { fx: (C) => { const w = wet(C.x, C.y); if (w === 2) return water(C.x, C.y, C.X, C.Y, C.q); if (w === 1) { C.a -= 0.22; C.lit = 0.5; } } });
        else if (p.base === "earth") each(B, (x, y, X, Y, q) => { const w = wet(x, y); if (w === 2) return water(x, y, X, Y, q); return B.tone(R.earth, 0.56 + pn(x * 2, y * 2, 3) * 0.06 - (w ? 0.2 : 0) + (B.three && hash(fl(x), fl(y)) > 0.93 ? 0.14 : 0), X, Y); });
        else each(B, (x, y, X, Y, q) => { const w = wet(x, y); if (w === 2) return water(x, y, X, Y, q); const c = vor2(x, y, 16, 31, 0.8), e = c.edge; if (e < mx(0.5, q * 0.5)) return B.tone(R.mortar, w ? 0.15 : 0.3, X, Y); let a = 0.5 + hash(c.id, 3) * 0.16 - (w ? 0.22 : 0); if (e < mx(0.5, q * 0.5) + q * 1.2) a += c.dx + c.dy < 0 ? 0.24 : -0.2; return B.tone(R.stone, a, X, Y); }); } });
    const LEAF_S = [[0, 0, 5], [3.3, 1.7, 7], [1.4, 4.1, 11], [4.6, 3.2, 13]];
    mat({ id: "fl_leaf_litter", label: "Leaf litter", kind: "floor", fam: "Ground", surf: "material", params: { leaves: 0.7 }, regions: { detail: "m2Leaf", detail2: "m2LeafRed", detail3: "m2LeafBrown", earth: "m2ForestFloor" },
      presets: { autumn: { detail: "#daa840", detail2: "#c4643a" }, "late autumn": { detail: "#b48a5c", detail2: "#946e44" }, "maple red": { detail: "#d4783e", detail2: "#b84a32" } },
      paint: (B, R, p) => { const dens = p.leaves ?? 0.7, cols = [R.detail, R.detail2, R.detail3, R.detail, R.detail2];
        const leafAt = (x, y, q) => { for (const [ox, oy, sd] of LEAF_S) { const c = vor2(x + ox, y + oy, 8, sd, 1); if (hash(c.id, sd) > dens) continue; const an = hash(c.id, sd + 1) * TAU, l = c.dx * Math.cos(an) + c.dy * Math.sin(an), w = -c.dx * Math.sin(an) + c.dy * Math.cos(an), L = 3.2 + hash(c.id, sd + 2) * 1.2; if (ab(l) < L && ab(w) < 1.9 * (1 - (l / L) ** 2)) return { c, l, w, sd }; } return null; };
        each(B, (x, y, X, Y, q) => { const lf = leafAt(x, y, q);
          if (lf) { const Rl = cols[fl(hash(lf.c.id, lf.sd + 3) * 5)]; let a = 0.56 + (hash(lf.c.id, lf.sd + 4) - 0.5) * 0.2 + (lf.w < 0 ? 0.12 : -0.06); if (ab(lf.w) < (B.three ? 0.35 : q * 0.4)) a -= 0.24; return B.tone(Rl, a, X, Y); }
          let a = 0.5 + pn(x * 2, y * 2, 3) * 0.08; if (leafAt(x - 1.2, y - 1.2, q)) a -= 0.24; return B.tone(R.earth, a, X, Y); }); } });

    // ============================================================================================ WALLS
    // ===== Wallpaper 2 (17)
    const wp = (id, label, regions, presets, paint, params, choices) => mat({ id, label, kind: "wall", fam: "Wallpaper 2", surf: "pattern", params: Object.assign({}, params), choices: choices || {}, regions, presets, paint });
    const bg = (B, R, x, y, X, Y, a) => B.tone(R.paper, (a ?? 0.58) + paperA(B, x, y), X, Y);
    wp("wl_paper_floral_large", "Wallpaper: large floral", { paper: "paperCream", paper2: "paperRose", paper3: "paperSage", detail: "paperGold" },
      { cream: { paper: "#f2e4c2" }, "blue ground": { paper: "#98acd6", paper2: "#f6c8c4" }, "sage ground": { paper: "#a8c08c", paper2: "#b85650" }, "dark": { paper: "#55658a", paper2: "#e2a4a2", paper3: "#a8c08c" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const A = lat(x, y, 40, 40, true), r = hyp(A.u, A.v), th = Math.atan2(A.v, A.u), rp = 6 + 1.8 * Math.cos(5 * th + A.i);
        if (r < 1.8) return B.tone(R.detail, 0.6 + (A.u + A.v < 0 ? 0.2 : 0), X, Y);
        if (r < rp) return B.tone(R.paper2, 0.82 - (r / rp) * 0.42 + (B.three && ab(Math.sin(5 * th + A.i)) < 0.1 && r > 2.5 ? -0.16 : 0), X, Y);
        for (let k = 0; k < 3; k++) { const ph = k * 2.1 + 0.5 + A.i, lx = A.u - Math.cos(ph) * 10, ly = A.v - Math.sin(ph) * 10, l = lx * Math.cos(ph) + ly * Math.sin(ph), w = -lx * Math.sin(ph) + ly * Math.cos(ph); if (ab(l) < 4.6 && ab(w) < 2.4 * (1 - (l / 4.6) ** 2)) return B.tone(R.paper3, ab(w) < mx(0.35, q * 0.4) ? 0.3 : w < 0 ? 0.68 : 0.5, X, Y); }
        const S = lat(x, y, 20, 20, false), rs = hyp(S.u, S.v); if (rs < 1.6 && r > 12) return B.tone(R.paper2, 0.5, X, Y); if (rs < 3 && rs > 1.6 && r > 12 && ab(S.u - S.v) < 0.8) return B.tone(R.paper3, 0.5, X, Y);
        return bg(B, R, x, y, X, Y); }));
    wp("wl_paper_cabbage_rose", "Wallpaper: cabbage roses", { paper: "paperCream", paper2: "paperRose", paper3: "paperGreen" },
      { cream: { paper: "#f2e4c2" }, "rose ground": { paper: "#f0c6be", paper2: "#b85650" }, "teal ground": { paper: "#a8ccc4" }, "black ground": { paper: "#4e4852", paper3: "#749a66" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const A = lat(x, y, 40, 40, true), r = hyp(A.u, A.v), th = Math.atan2(A.v, A.u);
        if (r < 8.2 + Math.cos(7 * th) * 0.7) { const f = md(r * 0.9 + Math.sin(th * 3 + r * 0.6) * 1.2, 2.4); if (r > 7.6 + Math.cos(7 * th) * 0.7 - q) return B.tone(R.paper2, 0.24, X, Y); return B.tone(R.paper2, (f < 0.6 ? 0.78 : f > 1.8 ? 0.3 : 0.52) + (A.u + A.v < 0 ? 0.06 : -0.04), X, Y); }
        for (let k = 0; k < 4; k++) { const ph = k * TAU / 4 + 0.8 + A.i * 0.4, lx = A.u - Math.cos(ph) * 12, ly = A.v - Math.sin(ph) * 12, l = lx * Math.cos(ph) + ly * Math.sin(ph), w = -lx * Math.sin(ph) + ly * Math.cos(ph); if (ab(l) < 4.4 && ab(w) < 2.6 * (1 - (l / 4.4) ** 2)) return B.tone(R.paper3, ab(w) < mx(0.35, q * 0.4) ? 0.28 : w < 0 ? 0.66 : 0.48, X, Y); }
        if (md(x, 10) < mx(0.5, q * 0.5)) return B.tone(R.paper, 0.38, X, Y);
        return bg(B, R, x, y, X, Y); }));
    wp("wl_paper_ditsy", "Wallpaper: ditsy floral", { paper: "paperBlue", paper2: "paperCream", paper3: "paperRose", detail: "paperGold" },
      { "blue calico": { paper: "#98acd6" }, "rose calico": { paper: "#e2a4a2", paper3: "#fff6e0" }, "cream calico": { paper: "#f2e4c2", paper2: "#e2a4a2", paper3: "#98acd6" }, "brown calico": { paper: "#a07a56" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const c = vor2(x, y, 8, 111, 0.9), h = hash(c.id, 3), Rf = h < 0.45 ? R.paper2 : h < 0.8 ? R.paper3 : R.detail, pr = mx(0.95, q * 0.6);
        if (c.d1 < mx(0.6, q * 0.5)) return B.tone(R.detail, 0.6, X, Y);
        for (const [ox, oy] of [[1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) if (hyp(c.dx - ox, c.dy - oy) < pr) return B.tone(Rf, ox + oy < 0 ? 0.72 : 0.55, X, Y);
        if (B.three && hyp(c.dx - 2, c.dy - 2) < 0.8 && hash(c.id, 5) < 0.6) return B.tone(R.paper, 0.25, X, Y);
        return bg(B, R, x, y, X, Y, 0.54); }));
    wp("wl_paper_wide_stripe", "Wallpaper: wide stripe (moire)", { paper: "paperCream", paper2: "paperRose", paper3: "paperGold" },
      { rose: { paper2: "#e2a4a2" }, sage: { paper2: "#a8c08c" }, blue: { paper2: "#98acd6" }, "claret": { paper: "#f2e4c2", paper2: "#8c3c3c" } },
      (B, R, p) => { const w = [8, 10, 20].includes(p.w) ? p.w : 10; each(B, (x, y, X, Y, q) => {
        const s = md(x, w * 2);
        if (ab(s - w - 1.5) < mx(0.4, q * 0.5) || ab(s - w * 2 + 1.5) < mx(0.4, q * 0.5)) return B.tone(R.paper3, 0.5, X, Y);
        if (s < w) { const mo = Math.sin(y * F * 20 + Math.sin(x * F * 8) * 2.4 + pn(x, y, 2) * 2); return B.tone(R.paper2, 0.54 + (B.three ? (mo > 0.9 ? 0.2 : mo < -0.95 ? -0.12 : 0) : (mo > 0.92 ? 0.2 : 0)), X, Y); }
        return bg(B, R, x, y, X, Y); }); }, { w: 10 }, { w: [8, 10, 20] });
    wp("wl_paper_pinstripe", "Wallpaper: pinstripe", { paper: "paperCream", paper2: "paperRed" },
      { red: { paper2: "#b85650" }, navy: { paper2: "#55658a" }, green: { paper2: "#56784c" }, "grey on white": { paper: "#fff6e0", paper2: "#8c8c94" } },
      (B, R, p) => { const w = [4, 5, 8].includes(p.w) ? p.w : 5; each(B, (x, y, X, Y, q) => { const s = md(x, w), k = fl(x / w); if (s < mx(0.6, q * 0.6) || (md(k, 4) === 0 && ab(s - 1.4) < mx(0.3, q * 0.4) && B.three)) return B.tone(R.paper2, 0.45, X, Y); return bg(B, R, x, y, X, Y); }); }, { w: 5 }, { w: [4, 5, 8] });
    wp("wl_paper_ribbon", "Wallpaper: ribbon stripe", { paper: "paperCream", paper2: "paperBlue", paper3: "paperRose", detail: "paperGreen" },
      { blue: { paper2: "#98acd6" }, rose: { paper2: "#e2a4a2", paper3: "#98acd6" }, gold: { paper2: "#deb860", paper3: "#b85650" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const s = md(x, 20), c = 10 + Math.sin(y * F * 2) * 2.2, tw = Math.cos(y * F * 2), du = s - c;
        if (ab(du) < 2.2) { if (ab(du) > 2.2 - q * 0.8) return B.tone(R.paper2, 0.28, X, Y); return B.tone(R.paper2, 0.56 + (du < 0 ? 0.14 : -0.06) * (tw > 0 ? 1 : -1) + (ab(tw) < 0.25 ? -0.14 : 0), X, Y); }
        const bu = s < 10 ? s : s - 20, bv = md(y, 20) - 10;
        if (hyp(bu, bv) < 1.8) return B.tone(R.paper3, bu + bv < 0 ? 0.72 : 0.5, X, Y);
        for (const sg of [-1, 1]) { const lx = bu - sg * 2.2, ly = bv - 1.6; if (hyp(lx * 0.8, ly * 1.4) < 1.4) return B.tone(R.detail, 0.5, X, Y); }
        return bg(B, R, x, y, X, Y); }));
    wp("wl_paper_damask2", "Wallpaper: medallion damask", { paper: "paperSage", paper2: "paperSage" },
      { sage: { paper: "#a8c08c", paper2: "#a8c08c" }, claret: { paper: "#8c3c3c", paper2: "#b85650" }, gold: { paper: "#b28c40", paper2: "#deb860" }, indigo: { paper: "#5c6a92", paper2: "#7c8cb6" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const lw = mx(0.5, q * 0.5), x1 = md(x - 10 - 9.6 * Math.sin(y * F * 2), 20), x2 = md(x - 10 + 9.6 * Math.sin(y * F * 2), 20);
        if (mn(x1, 20 - x1) < lw || mn(x2, 20 - x2) < lw) return B.tone(R.paper2, 0.82, X, Y);
        const u1 = md(x - 10, 20) - 10, v1 = md(y - 10, 20) - 10, u2 = md(x, 20) - 10, v2 = md(y, 20) - 10, A = ab(u1) + ab(v1) < ab(u2) + ab(v2), u = ab(A ? u1 : u2), v = A ? v1 : v2;
        const body = v > -6 && v < 4.5 && u < 2.3 * sat(1 - ((v + 1) / 5.5) ** 2) + 0.4, lobe = hyp(u - 3, v - 0.5) < 1.6, base = v > 4 && v < 5.5 && u < 3.2, tip = hyp(u, v + 6.6) < 0.9;
        if (body || lobe || base || tip) return B.tone(R.paper2, 0.82 - (B.three && md(fl(x) + fl(y), 3) === 0 ? 0.1 : 0), X, Y);
        return B.tone(R.paper, 0.5 + (B.three && md(fl(x) - fl(y), 2) === 0 ? 0.04 : 0), X, Y); }));
    // pastoral toile: a tree and a sheep on one lattice, a cottage on the other, drawn in two tones of one ink
    const toileShape = (u, v, sheep) => {
      if (sheep) {
        if (hyp(u + 8, v + 6) < 5 || hyp(u + 5, v + 9.5) < 4 || hyp(u + 11.5, v + 9) < 3.5) return (u + 8) + (v + 7) < -1 ? 1 : 2;
        if (ab(u + 8) < 0.8 && v > -2 && v < 8) return 2;
        if (((u - 4.5) / 4.6) ** 2 + ((v - 3.4) / 2.8) ** 2 < 1) return v < 2 || md(u * 1.3 + v, 2.6) < 0.5 ? 1 : 3;
        if (hyp(u - 9.8, v - 2.2) < 1.5) return 2;
        if ((ab(u - 2) < 0.5 || ab(u - 7) < 0.5) && v > 5.6 && v < 8.2) return 2;
        if (ab(v - 8.4 - Math.sin(u * 0.7) * 0.4) < 0.5 && ab(u) < 16) return 2;
        if (ab(v + 13 + ab(u - 6) * 0.6) < 0.45 && ab(u - 6) < 1.6) return 2;
        return 0;
      }
      if (v > -1 && v < 6 && ab(u) < 5) { if (ab(u - 1.4) < 1.1 && v > 2) return 2; if (ab(u + 2.6) < 1 && v > 0.5 && v < 2.5) return 2; return 3; }
      if (v >= -7 && v <= -1 && ab(u) < (v + 7) * 1.1 + 0.4) return v > -1.6 ? 2 : 1;
      if (u > 2 && u < 3.4 && v > -7.5 && v < -3) return 2;
      if (ab(v - 6.4) < 0.5 && ab(u) < 12) return 2;
      if ((ab(u - 8) < 0.4 || ab(u - 10.5) < 0.4) && v > 3 && v < 6.4) return 2;
      if (ab(v - 4) < 0.35 && u > 7.5 && u < 11.5) return 2;
      return 0;
    };
    wp("wl_paper_toile2", "Wallpaper: pastoral toile", { paper: "paperCream", paper2: "paperRed" },
      { red: { paper2: "#b85650" }, blue: { paper2: "#7086ae" }, sepia: { paper2: "#7a5a3e" }, green: { paper2: "#56784c" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const A = lat(x, y, 40, 40, false), Cq = lat(x, y, 40, 40, false, -20, -20), sh = (u, v) => toileShape(u, v, true) || 0, co = (u, v) => toileShape(u, v, false) || 0;
        let k = sh(A.u, A.v), u = A.u, v = A.v, f = sh; if (!k) { k = co(Cq.u, Cq.v); u = Cq.u; v = Cq.v; f = co; }
        if (k) { if (k === 3) return B.tone(R.paper, 0.68, X, Y); if (k === 1 && B.three && md(fl(x) + fl(y), 3) !== 0) return B.tone(R.paper2, 0.82, X, Y); if (k === 1) return B.tone(R.paper2, 0.5, X, Y); return B.tone(R.paper2, 0.3, X, Y); }
        if (f(u + q, v) === 3 || f(u, v + q) === 3 || f(u - q, v) === 3 || f(u, v - q) === 3) return B.tone(R.paper2, 0.3, X, Y);
        return bg(B, R, x, y, X, Y, 0.62); }));
    const TART = (t) => { t = md(t, 40); return t < 8 ? 2 : t >= 12 && t < 13.5 ? 3 : t >= 20 && t < 26 ? 4 : t >= 30 && t < 31.5 ? 3 : 0; };
    wp("wl_paper_plaid", "Wallpaper: tartan", { paper: "paperGreen", paper2: "paperRed", paper3: "paperGold", detail: "m2PaperNavy" },
      { "hunting green": { paper: "#749a66" }, "red tartan": { paper: "#b85650", paper2: "#55658a", detail: "#56784c" }, "blue tartan": { paper: "#7c8cb6", paper2: "#55658a", paper3: "#fff6e0" } },
      (B, R) => { const C = [null, null, R.paper2, R.paper3, R.detail]; each(B, (x, y, X, Y) => {
        const cx = TART(x), cy = TART(y), tw = B.three ? md(fl(x) + fl(y), 4) < 2 : true;
        if (cx && cy) return B.tone(tw ? C[cx] : C[cy], 0.3, X, Y);
        if (cx || cy) { const k = cx || cy; return B.three ? (tw ? B.tone(C[k], 0.5, X, Y) : B.tone(R.paper, 0.4, X, Y)) : B.tone(C[k], 0.45, X, Y); }
        return B.tone(R.paper, 0.56 + (B.three && md(fl(x) + fl(y), 4) < 2 ? 0.04 : 0), X, Y); }); });
    wp("wl_paper_buffalo", "Wallpaper: buffalo check", { paper: "paperRed", paper2: "m2PaperBlack" },
      { "red and black": { paper: "#b85650" }, "green and black": { paper: "#56784c" }, "blue and cream": { paper: "#f2e4c2", paper2: "#55658a" }, "mustard": { paper: "#e0c060" } },
      (B, R, p) => { const s = [8, 10, 20].includes(p.size) ? p.size : 10; each(B, (x, y, X, Y) => { const a = md(x, s * 2) < s, b = md(y, s * 2) < s, tw = B.three && md(fl(x) - fl(y), 3) === 0;
        if (a && b) return B.tone(R.paper2, 0.5 + (tw ? -0.1 : 0), X, Y); if (a || b) return B.tone(R.paper, 0.3 + (tw ? 0.12 : 0), X, Y); return B.tone(R.paper, 0.56 + (tw ? 0.06 : 0), X, Y); }); }, { size: 10 }, { size: [8, 10, 20] });
    wp("wl_paper_nursery", "Wallpaper: nursery ducks and boats", { paper: "m2PaperSky", paper2: "paperGold", paper3: "paperRed", detail: "paperCream" },
      { "sky blue": { paper: "#c6dce8" }, "mint": { paper: "#c8e0cc" }, "buttercream": { paper: "#f6eccc", paper2: "#e0c060" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const A = lat(x, y, 40, 40, false), u = A.u, v = A.v;
        if (hyp(u - 3.8, v + 3.1) < mx(0.5, q * 0.45)) return B.tone(R.paper3, 0.08, X, Y);
        if (hyp(u - 3.2, v + 2.6) < 2.2) return B.tone(R.paper2, v < -3.4 ? 0.8 : 0.56, X, Y);
        if (u > 4.8 && u < 7 && v > -3 && v < -1.6) return B.tone(R.paper3, 0.6, X, Y);
        const e = (u / 4.4) ** 2 + ((v - 1.6) / 2.6) ** 2, tl = u > -6.4 && u < -3 && v > -1.2 + (u + 6.4) * 0.3 && v < 1.6;
        if (e < 1 || tl) { if (((u + 0.6) / 2.4) ** 2 + ((v - 1.2) / 1.2) ** 2 < 1) return B.tone(R.paper2, 0.32, X, Y); return B.tone(R.paper2, v < 0.4 ? 0.74 : 0.52, X, Y); }
        if (ab(v - 4.8 - Math.sin(u * 1.2) * 0.45) < mx(0.4, q * 0.5) && ab(u) < 7) return B.tone(R.paper, 0.25, X, Y);
        const C = lat(x, y, 40, 40, false, -20, -20), bu = C.u, bv = C.v;
        if (bv > 2 && bv < 4.6 && ab(bu) < 6 - (bv - 2) * 0.8) return B.tone(R.paper3, bv < 2.8 ? 0.75 : 0.45, X, Y);
        if (ab(bu) < mx(0.35, q * 0.45) && bv > -8 && bv <= 2) return B.tone(R.paper3, 0.2, X, Y);
        if (bu > 0.6 && bv > -7.6 && bv < 1.4 && bu < (bv + 7.6) * 0.62) return B.tone(R.detail, bu < 2 ? 0.82 : 0.58, X, Y);
        if (bu < -0.6 && bv > -5 && bv < 1.4 && -bu < (bv + 5) * 0.55) return B.tone(R.detail, 0.6, X, Y);
        if (ab(bv - 5.4 - Math.sin(bu * 1.2) * 0.45) < mx(0.4, q * 0.5) && ab(bu) < 8) return B.tone(R.paper, 0.25, X, Y);
        const D = lat(x, y, 20, 20, false, -10, 0); if (hyp(D.u, D.v) < mx(0.7, q * 0.5) && ab(u) > 8 && ab(bu) > 9) return B.tone(R.detail, 0.8, X, Y);
        return bg(B, R, x, y, X, Y); }));
    const LETTERS = [[".111.", "1...1", "11111", "1...1", "1...1"], ["1111.", "1...1", "1111.", "1...1", "1111."], [".1111", "1....", "1....", "1....", ".1111"], ["1...1", "11.11", "1.1.1", "1...1", "1...1"]];
    const starR = (u, v) => { const th = Math.atan2(v, u) + Math.PI / 2; return 1.5 + 2.3 * Math.pow(ab(Math.cos(2.5 * th)), 3); };
    wp("wl_paper_blocks", "Wallpaper: nursery blocks and stars", { paper: "paperCream", paper2: "paperRed", paper3: "paperBlue", detail: "paperGold" },
      { cream: { paper: "#f2e4c2" }, "sky blue": { paper: "#c6dce8", paper3: "#56784c" }, "pink": { paper: "#f0c6be", paper2: "#7086ae" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const A = lat(x, y, 40, 40, false), cell = B.three ? 1.2 : q, hb = cell * 2.5 + 2, u = A.u, v = A.v, face = [R.paper2, R.paper3, R.detail][md(A.i + A.j * 2, 3)];
        if (ab(u) < hb && ab(v) < hb) { const li = fl((u + cell * 2.5) / cell), lj = fl((v + cell * 2.5) / cell); if (li >= 0 && li < 5 && lj >= 0 && lj < 5 && LETTERS[md(A.i * 3 + A.j, 4)][lj][li] === "1") return B.tone(R.paper, 0.85, X, Y); return B.tone(face, u < -hb + q || v < -hb + q ? 0.8 : u > hb - q || v > hb - q ? 0.24 : 0.52, X, Y); }
        if (u > -hb + 1 && u < hb + 1.6 && v > hb && v < hb + 1.6) return B.tone(R.paper, 0.3, X, Y);
        if (v > -hb + 1 && v < hb + 1.6 && u > hb && u < hb + 1.6) return B.tone(R.paper, 0.3, X, Y);
        const C = lat(x, y, 40, 40, false, -20, -20); if (hyp(C.u, C.v) < starR(C.u, C.v)) return B.tone(R.detail, C.u + C.v < 0 ? 0.78 : 0.55, X, Y);
        const D = lat(x, y, 20, 20, false, -10, 0); if (hyp(D.u, D.v) < starR(D.u, D.v) * 0.45 && ab(u) > hb + 3 && hyp(C.u, C.v) > 6) return B.tone(R.detail, 0.6, X, Y);
        return bg(B, R, x, y, X, Y); }));
    wp("wl_paper_fern", "Wallpaper: fern botanical", { paper: "paperCream", paper2: "paperGreen", paper3: "paperBrown" },
      { cream: { paper: "#f2e4c2" }, "pale green": { paper: "#d0e0b8", paper2: "#56784c" }, "dusk": { paper: "#55658a", paper2: "#a8c08c" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const A = lat(x, y, 20, 40, true), u = A.u, v = A.v, s = Math.sin(v * 0.14 + A.i) * 1.6, du = u - s;
        if (v > -17 && v < 17) {
          if (ab(du) < mx(0.4, q * 0.45)) return B.tone(R.paper3, 0.4, X, Y);
          const k = Math.round((v + 17 + ab(du) * 0.5) / 2.6), vk = k * 2.6 - 17, len = 6.2 * Math.pow(sat(Math.sin(Math.PI * (vk + 17) / 34)), 0.8), l = ab(du), dv = v - (vk - l * 0.5);
          if (l < len && ab(dv) < 1.0 * (1 - l / (len + 0.5)) + mx(0.25, q * 0.35)) return B.tone(R.paper2, dv < 0 ? 0.66 : 0.46, X, Y);
        }
        return bg(B, R, x, y, X, Y); }));
    wp("wl_paper_lattice_rose", "Wallpaper: rose lattice", { paper: "paperCream", paper2: "paperGreen", paper3: "paperRose", detail: "paperSage" },
      { "green lattice": { paper2: "#749a66" }, "white lattice": { paper: "#a8c08c", paper2: "#fff6e0" }, "brown lattice": { paper2: "#a07a56", paper3: "#b85650" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const a = md(x + y, 20), b = md(x - y, 20), C = lat(x, y, 20, 20, false, -9, -10), rr = hyp(C.u, C.v);
        if (rr < 2.8) return B.tone(R.paper3, rr < 1 ? 0.3 : (C.u + C.v < 0 ? 0.78 : 0.52) - (md(rr * 1.6 + Math.atan2(C.v, C.u), 2) < 0.4 && B.three ? 0.2 : 0), X, Y);
        for (const sg of [-1, 1]) { const lx = C.u - sg * 3.6, ly = C.v + 1.2; if (hyp(lx * 0.7, ly * 1.3) < 1.6) return B.tone(R.detail, ly < 0 ? 0.62 : 0.45, X, Y); }
        const inA = a < 2, inB = b < 2; if (inA || inB) { const top = inA && inB ? md(fl((x + y) / 20) + fl((x - y + 80) / 20), 2) === 0 : inA, t = top ? a : b; return B.tone(R.paper2, t < q ? 0.8 : t > 2 - q ? 0.24 : 0.5, X, Y); }
        if (a < 2 + q * 0.8 || b < 2 + q * 0.8) return B.tone(R.paper, 0.32, X, Y);
        return bg(B, R, x, y, X, Y); }));
    wp("wl_paper_polka", "Wallpaper: polka dot", { paper: "paperRed", paper2: "paperCream" },
      { "red and white": { paper: "#b85650" }, "navy": { paper: "#55658a" }, "cream and rose": { paper: "#f2e4c2", paper2: "#e2a4a2" }, "mustard": { paper: "#e0c060", paper2: "#fff6e0" } },
      (B, R, p) => { const s = [8, 10, 20].includes(p.size) ? p.size : 10, rd = s * 0.27; each(B, (x, y, X, Y, q) => { const A = lat(x, y, s, s, true), r = hyp(A.u, A.v); if (r < rd) return B.tone(R.paper2, (A.u + A.v < -rd * 0.6 ? 0.8 : 0.56) - (r > rd - q && A.u + A.v > 0 ? 0.2 : 0), X, Y); return bg(B, R, x, y, X, Y, 0.52); }); }, { size: 10 }, { size: [8, 10, 20] });
    wp("wl_paper_birds", "Wallpaper: chinoiserie birds", { paper: "m2PaperTeal", paper2: "m2PaperPink", paper3: "paperBrown", detail: "m2PaperIndigo" },
      { teal: { paper: "#a8ccc4" }, "pale gold": { paper: "#f4da84", detail: "#56784c" }, "rose": { paper: "#f0c6be", paper2: "#fff6e0" }, "cream": { paper: "#f2e4c2" } },
      (B, R) => { const BR = [[50, 0, 1], [12, 2.6, 0.8]], by = (k, x) => BR[k][0] + (Math.sin(x * F + BR[k][1]) * 8 + Math.sin(x * F * 3 + BR[k][1]) * 3) * BR[k][2]; each(B, (x, y, X, Y, q) => {
        // two flowering branches across the repeat, a bird perched on the lower, one in flight between
        const bu = wd(x, 30), bv = wd(y, by(0, 30) - 3.4);
        if ((bu / 3.2) ** 2 + (bv / 1.9) ** 2 < 1) return B.tone(R.detail, bv < -0.4 ? 0.74 : bu > 1 ? 0.5 : 0.36, X, Y);
        if (hyp(bu - 3, bv + 1.6) < 1.3) { if (hyp(bu - 3.3, bv + 1.9) < mx(0.35, q * 0.4)) return B.tone(R.paper3, 0.08, X, Y); return B.tone(R.detail, 0.62, X, Y); }
        if (bu > 4 && bu < 5.6 && ab(bv + 1.5) < 0.45) return B.tone(R.paper3, 0.7, X, Y);
        if (bu < -2.6 && bu > -6 && ab(bv + (bu + 2.6) * 0.3) < 0.8) return B.tone(R.detail, 0.32, X, Y);
        const fx = wd(x, 58), fy = wd(y, 31); if (ab(fy + ab(fx) * 0.5 - (ab(fx) > 1.5 ? (ab(fx) - 1.5) * 0.9 : 0)) < mx(0.4, q * 0.45) && ab(fx) < 3.4) return B.tone(R.detail, 0.4, X, Y);
        for (let b = 0; b < 2; b++) {
          const dy = wd(y, by(b, x)), th = mx(0.5, q * 0.5) + 0.6 * (0.5 + 0.5 * Math.sin(x * F + 1 + b * 2)) * BR[b][2];
          if (ab(dy) < th) return B.tone(R.paper3, dy < 0 ? 0.6 : 0.36, X, Y);
          for (let k = 0; k < 5; k++) { const tx = 8 + k * 16 + b * 6, ty = by(b, tx), du = wd(x, tx), dv = wd(y, ty), sg = (k + b) % 2 ? 1 : -1; if (du > -0.5 && du < 6 && ab(dv + sg * du * 1.1) < mx(0.4, q * 0.45)) return B.tone(R.paper3, 0.45, X, Y); const fx2 = du - 5.6, fy2 = dv + sg * 6.2, rf = hyp(fx2, fy2); if (rf < 1.9) return B.tone(R.paper2, rf < 0.7 ? 0.3 : fx2 + fy2 < 0 ? 0.78 : 0.56, X, Y); }
          for (let k = 0; k < 8; k++) { const tx = 4 + k * 10 + b * 3, ty = by(b, tx) + (k % 2 ? 2.2 : -2.2), rf = hyp(wd(x, tx), wd(y, ty)); if (rf < 1.4) return B.tone(R.paper2, rf < 0.5 ? 0.3 : 0.62, X, Y); }
        }
        return bg(B, R, x, y, X, Y); }); });
    wp("wl_paper_scenic", "Wallpaper: scenic band", { paper: "m2PaperSky", paper2: "paperSage", paper3: "paperGreen", detail: "paperCream" },
      { "summer": { paper: "#c6dce8" }, "grisaille": { paper: "#d8d8d4", paper2: "#a8a8a4", paper3: "#7c7c78" }, "sepia": { paper: "#f2e4c2", paper2: "#c49a74", paper3: "#7a5a3e" } },
      (B, R) => each(B, (x, y, X, Y, q) => {
        const far = 40 + Math.sin(x * F * 2 + 1) * 5 + Math.sin(x * F * 5) * 2, nr = 54 + Math.sin(x * F * 3 + 2) * 4 + Math.sin(x * F * 7) * 1.5;
        if (y >= 72) return B.tone(R.paper3, 0.58 + (B.three && hash(fl(x), fl(y)) > 0.9 ? 0.2 : 0) + (y < 73 ? -0.2 : 0) + (md(fl(x / 4) * 7, 5) === 0 && md(fl(y), 3) === 0 ? 0.3 : 0), X, Y);
        for (let k = 0; k < 4; k++) { const tx = 10 + k * 20 + (k % 2) * 4, ty = 54 + Math.sin(tx * F * 3 + 2) * 4 + Math.sin(tx * F * 7) * 1.5 - 5, du = wd(x, tx), r = hyp(du, (y - ty) * 1.1); if (r < 4.2) return B.tone(R.paper3, du + (y - ty) < -1 ? 0.5 : 0.3, X, Y); if (ab(du) < mx(0.5, q * 0.5) && y > ty && y < ty + 9) return B.tone(R.paper3, 0.15, X, Y); }
        if (y > nr) return B.tone(R.paper3, 0.62 - (y - nr) * 0.008 + (y < nr + q ? 0.15 : 0), X, Y);
        if (y > far) return B.tone(R.paper2, 0.6 + (y < far + q ? 0.15 : 0), X, Y);
        const cl = hyp(wd(x, 24) / 2.2, y - 16) < 3.4 || hyp(wd(x, 29) / 2, y - 14.5) < 3.4 || hyp(wd(x, 62) / 2.4, y - 24) < 2.6; if (cl) return B.tone(R.detail, 0.82, X, Y);
        return B.tone(R.paper, 0.58 + (B.three && y > 30 && md(fl(x) + fl(y), 2) === 0 ? 0.16 : 0) + (y > 34 ? 0.16 : 0), X, Y); }));

    // ===== Plaster 2 (5)
    const PL_P = (k) => ({ cream: { [k]: "#f0e0bf" }, white: { [k]: "#f2ead8" }, "pale blue": { [k]: "#bcd0d8" }, ochre: { [k]: "#ead08c" } });
    const chipW = (x, y, ch, seed) => { const c = vor2(x, y, 16, seed, 0.9); if (h2(c.id, 3) >= ch * 1.1) return false; const r = 1.5 + h2(c.id, 2) * 6 * (0.3 + ch); return c.d1 < r * (0.75 + nz(x * 4, y * 4, c.id % 9) * 1.1); };
    mat({ id: "wl_plaster_chipped", label: "Painted plaster, chipped", kind: "wall", fam: "Plaster 2", surf: "material", params: { chips: 0.4 }, regions: { paint: "m2SagePaint", plaster: "plaster" },
      presets: { sage: { paint: "#b2ccb8" }, "milk blue": { paint: "#86a4a8" }, ochre: { paint: "#ead08c" }, "rose": { paint: "#e8c0aa" }, white: { paint: "#f2ead8" } },
      paint: (B, R, p) => { const ch = p.chips ?? 0.4, k = (x, y) => chipW(x, y, ch, 701); each(B, (x, y, X, Y, q) => {
        if (k(x, y)) { let a = 0.52 + plasterA(B, x, y, 0.5, 3) * 0.6; if (!k(x - q, y - q)) a = 0.26; return B.tone(R.plaster, a, X, Y); }
        let a = 0.56 + plasterA(B, x, y, 0.2, 5) * 0.6 + (B.three && md(fl(x + Math.sin(y * F * 6) * 1.5), 6) === 0 && pn(x, y, 6) > 0.2 ? 0.08 : 0); if (k(x + q, y + q)) a = 0.84;
        return B.tone(R.paint, a, X, Y); }); } });
    mat({ id: "wl_paint_peeling", label: "Peeling paint (layers)", kind: "wall", fam: "Plaster 2", surf: "material", params: { peel: 0.5 }, regions: { paint: "m2MilkBlue", paint2: "m2OldGreen", plaster: "plaster" },
      presets: { "blue over green": { paint: "#86a4a8", paint2: "#90a476" }, "white over red": { paint: "#eee6d6", paint2: "#9c4a3a" }, "yellow over blue": { paint: "#e0c886", paint2: "#86a4a8" } },
      paint: (B, R, p) => { const pe = p.peel ?? 0.5, t1 = thrOf(pe * 0.7), t2 = t1 + 0.25, M = (x, y) => nz(x, y, 31) * 0.8 + nz(x * 2, y * 2, 32) * 0.3, L = (x, y) => { const m = M(x, y); return m < t1 ? 0 : m < t2 ? 1 : 2; }, RR = [R.paint, R.paint2, R.plaster];
        each(B, (x, y, X, Y, q) => { const l = L(x, y); let a = 0.55 + (l === 2 ? plasterA(B, x, y, 0.5, 7) * 0.6 : B.three && md(fl(x), 5) === 0 && pn(x, y, 3) > 0.3 ? 0.06 : 0);
          if (L(x - q, y - q) < l) a = 0.24; else if (L(x + q, y + q) > l) a = l === 0 && hash(fl(x), fl(y)) > 0.4 ? 0.92 : 0.84;
          return B.tone(RR[l], a, X, Y); }); } });
    mat({ id: "wl_plaster_water", label: "Water-stained plaster", kind: "wall", fam: "Plaster 2", surf: "material", params: { stains: 0.5 }, regions: { plaster: "plaster", stain: "m2Tide" },
      presets: PL_P("plaster"),
      paint: (B, R, p) => { const S = spots(5, 131, 9, 15).slice(0, 1 + Math.round((p.stains ?? 0.5) * 4)); each(B, (x, y, X, Y, q) => {
        let a = 0.56 + plasterA(B, x, y, 0.4, 9);
        for (const s of S) { const du = wd(x, s.x), dv = wd(y, s.y), d = hyp(du, dv / 1.5) / s.r + pn(x * 2, y * 2, s.i) * 0.1;
          if (d < 1.05) { for (const rg of [1, 0.78, 0.55]) if (ab(d - rg) < mx(0.035, q * 0.5 / s.r)) return B.tone(R.stain, 0.42, X, Y); return B.tone(R.stain, 0.82 - (d < 0.55 ? 0.06 : 0) + (B.three && hash(fl(x), fl(y)) > 0.97 ? -0.3 : 0), X, Y); }
          if (dv > s.r * 1.2 && dv < s.r * 1.5 + 10 && ab(du - (hash(s.i, 3) - 0.5) * s.r) < mx(0.5, q * 0.5) && hash(s.i, 5) < 0.7) return B.tone(R.stain, 0.75, X, Y); }
        return B.tone(R.plaster, a, X, Y); }); } });
    mat({ id: "wl_plaster_smoke", label: "Smoke-stained plaster", kind: "wall", fam: "Plaster 2", surf: "material", params: { soot: 0.5 }, regions: { plaster: "plaster", stain: "m2Soot" },
      presets: PL_P("plaster"),
      paint: (B, R, p) => { const so = p.soot ?? 0.5; each(B, (x, y, X, Y) => {
        const l = (nz(x, y, 41) * 0.75 + nz(x * 2, y, 42) * 0.3 + Math.sin(x * F * 8 + nz(x, y, 43) * 3) * 0.12 * sat(nz(x, y, 44) + 0.6)) * (0.6 + so * 0.8) + so * 0.3 - 0.2;
        if (l > 0.7) return B.tone(R.stain, 0.5 + (B.three && hash(fl(x), fl(y)) > 0.8 ? 0.15 : 0), X, Y);
        if (l > 0.5) return B.tone(R.stain, 0.8, X, Y); if (l > 0.42 && (!B.three || (X + Y) % 2 === 0)) return B.tone(R.stain, 0.8, X, Y);
        return B.tone(R.plaster, 0.56 + plasterA(B, x, y, 0.4, 11) - (l > 0.28 ? 0.24 : l > 0.18 ? 0.1 : 0), X, Y); }); } });
    mat({ id: "wl_plaster_damp", label: "Damp plaster with mould", kind: "wall", fam: "Plaster 2", surf: "material", params: { damp: 0.5, mould: 0.5 }, regions: { plaster: "plasterRough", mould: "m2Mould" },
      presets: { lime: { plaster: "#e6d6b2" }, white: { plaster: "#f2ead8" }, "green mould": { mould: "#66744e" }, "black mould": { mould: "#4a4a44" } },
      paint: (B, R, p) => { const dp = p.damp ?? 0.5, thr = thrOf(dp * 0.6); each(B, (x, y, X, Y) => {
        const m = nz(x, y, 51); let a = 0.55 + plasterA(B, x, y, 0.7, 13);
        if (m > thr) { const inner = m - thr; if ((B.three ? hash(fl(x), fl(y)) : hash(fl(x / 2), fl(y / 2))) > 0.86 - inner * (p.mould ?? 0.5) * 1.6) return B.tone(R.mould, inner > 0.2 ? 0.3 : 0.55, X, Y); a -= 0.24; }
        else if (m > thr - 0.07 && (B.three ? hash(fl(x), fl(y)) > 0.4 : true)) a = 0.84;
        return B.tone(R.plaster, a, X, Y); }); } });

    // ===== Stucco (3)
    mat({ id: "wl_stucco_trowel", label: "Trowelled stucco", kind: "wall", fam: "Stucco", surf: "material", params: {}, regions: { plaster: "m2Stucco" },
      presets: { cream: { plaster: "#ddcca8" }, white: { plaster: "#ece4d4" }, ochre: { plaster: "#dcb478" }, rose: { plaster: "#dcb4a0" } },
      paint: (B, R) => each(B, (x, y, X, Y, q) => { const c = vor2(x, y, 10, 141, 0.9), r = hyp(c.dx - (hash(c.id, 1) - 0.5) * 8, c.dy - 6 - hash(c.id, 2) * 3), m = md(r, B.three ? 3.2 : 4.2);
        let a = 0.55 + plasterA(B, x, y, 0.2, 15) * 0.5; if (m < (B.three ? 0.6 : q * 0.6)) a += 0.24; else if (B.three && m < 1.1) a -= 0.16; if (c.edge < 0.5 && B.three) a -= 0.08; return B.tone(R.plaster, a, X, Y); }) });
    mat({ id: "wl_pebbledash", label: "Pebble-dash", kind: "wall", fam: "Stucco", surf: "material", params: {}, regions: { plaster: "m2Stucco", stone: "m2Pebble", stone2: "m2Pebble2" },
      presets: { "grey pebble": { stone: "#ac9e8a" }, "warm pebble": { stone: "#b49478", stone2: "#a08a74" }, "painted cream": { stone: "#e6d6b2", stone2: "#ddcca8" } },
      paint: (B, R) => each(B, (x, y, X, Y, q) => { const c = vor2(x, y, 4, 151, 1), rd = mx(1.1 + hash(c.id, 2) * 0.8, q * 0.7); if (c.d1 < rd) return B.tone(hash(c.id, 3) < 0.4 ? R.stone2 : R.stone, 0.56 + (-c.dx - c.dy) / rd * 0.24 + (hash(c.id, 4) - 0.5) * 0.1, X, Y); return B.tone(R.plaster, c.dx + c.dy > 0 ? 0.22 : 0.38, X, Y); }) });
    mat({ id: "wl_stucco_cracked", label: "Cracked stucco", kind: "wall", fam: "Stucco", surf: "material", params: { cracks: 0.5, spall: 1 }, choices: { spall: [0, 1] }, regions: { plaster: "m2Stucco", stone: "brickRed" },
      presets: { cream: { plaster: "#ddcca8" }, white: { plaster: "#ece4d4" }, ochre: { plaster: "#dcb478" } },
      paint: (B, R, p) => { const CR = crackSet(161, 2 + Math.round((p.cracks ?? 0.5) * 5), 7, 4.5, 1.3), sp = (x, y) => p.spall && hyp(wd(x, 52) / 12, wd(y, 46) / 7) + pn(x * 2, y * 2, 3) * 0.3 < 1; each(B, (x, y, X, Y, q) => {
        if (sp(x, y)) { if (!sp(x - q * 1.2, y - q * 1.2)) return B.tone(R.stone, 0.15, X, Y); const v = md(y, 5), u = md(x + (fl(y / 5) % 2) * 5, 10); if (v < q * 0.8 || u < q * 0.8) return B.tone(R.plaster, 0.3, X, Y); return B.tone(R.stone, 0.5 + (v < q * 1.6 ? 0.2 : 0), X, Y); }
        let a = 0.56 + plasterA(B, x, y, 0.6, 17); if (sp(x - q, y - q)) a = 0.84;
        const cr = crackA(CR, x, y, q, a); if (cr != null) a = cr; else if (B.three) { const c = vor2(x, y, 20, 163, 0.9); if (c.edge < 0.3 && pn(x, y, 5) > 0.1) a -= 0.12; }
        return B.tone(R.plaster, a, X, Y); }); } });

    // ===== Log 2 (2)
    mat({ id: "wl_log_saddle", label: "Saddle-notched round logs", kind: "wall", fam: "Log 2", surf: "material", params: { size: 16, chinking: "lime", bark: 0.2 }, choices: { size: [8, 10, 16], chinking: ["lime", "clay", "moss"] }, regions: { wood: "logS", mortar: "chinking", mortar2: "m2ChinkClay", moss: "m2Moss", bark: "m2Bark" },
      presets: { pine: { wood: "#9a704a" }, "grey weathered": { wood: "#8e867c", bark: "#5c5650" }, "honey": { wood: "#b88a5a" } },
      paint: (B, R, p) => { const h = [8, 10, 16].includes(p.size) ? p.size : 16, Rc = p.chinking === "clay" ? R.mortar2 : p.chinking === "moss" ? R.moss : R.mortar; each(B, (x, y, X, Y, q) => {
        // a round log: lit along its upper curve, rolling into shade below; chinking (daub) between, shaded under each log
        const r = fl(y / h), v = y - r * h, ch = h * 0.24 + nz(x, r * 13, 3) * h * 0.1 + 0.3, bh = h - ch;
        if (v >= bh) { let a = 0.55 + (B.three && hash(fl(x), fl(y)) > 0.8 ? 0.15 : 0) + (p.chinking === "moss" ? grassA(B, x, y) * 0.6 : 0); if (v < bh + q * 1.2) a = 0.12; else if (v < bh + q * 2.2) a = 0.34; return B.tone(Rc, a, X, Y); }
        const t = v / bh; let a = t < 0.12 ? 0.6 : t < 0.38 ? 0.82 : t < 0.7 ? 0.54 : t < 0.88 ? 0.32 : 0.16; a += (hash(r, 4) - 0.5) * 0.06;
        if (nz(x * 2, y * 2, r + 1) > 0.55 - (p.bark ?? 0.2) * 0.5 && t > 0.2) return B.tone(R.bark, a - 0.04 + (B.three && md(fl(x * 0.7) + fl(y * 2), 3) === 0 ? -0.18 : 0), X, Y);
        if (ab(v - (bh * 0.42 + Math.sin(x * F * 3 + r) * 0.5)) < mx(0.28, q * 0.45) && nz(x, r * 5, 7) > 0.35) a = 0.1;
        else if (B.three && md(fl(x * 0.5 + r * 7 + Math.sin(x * F * 4) * 3), 11) === 0 && t > 0.3 && t < 0.7) a -= 0.2;
        if (v < q) a = 0.5;
        return B.tone(R.wood, a, X, Y); }); } });
    mat({ id: "wl_log_dovetail", label: "Squared logs (dovetailed)", kind: "wall", fam: "Log 2", surf: "material", params: { size: 10, corner: 1 }, choices: { size: [8, 10, 20], corner: [0, 1] }, regions: { wood: "m2SquaredLog", mortar: "chinking" },
      presets: { oak: { wood: "#9c744e" }, "grey weathered": { wood: "#968e84" }, chestnut: { wood: "#a26c40" } },
      paint: (B, R, p) => { const h = [8, 10, 20].includes(p.size) ? p.size : 10, cw = 2; each(B, (x, y, X, Y, q) => {
        const r = fl(y / h), v = y - r * h, bh = h - cw;
        if (p.corner && x < 12) { const u = x, ee = (r % 2) ? 1.6 : 0; if (v >= bh) return B.tone(R.mortar, 0.38, X, Y); const tp = 1.6 + (u / 12) * 2 - ee, bt = bh - 1.4 - (1 - u / 12) * 1.6 + ee; if (v < tp || v > bt) return B.tone(R.wood, v < tp ? 0.24 : 0.34, X, Y); const dr = hyp(u - 6, (v - bh / 2) * 1.2); let a = 0.64 - dr * 0.02; if (B.three ? md(dr, 1.5) < 0.45 : md(dr, 2.6) < q * 0.55) a -= 0.2; if (u >= 12 - q) a = 0.1; return B.tone(R.wood, a, X, Y); }
        if (v >= bh) return B.tone(R.mortar, (v < bh + q ? 0.18 : 0.5) + (B.three && hash(fl(x), fl(y)) > 0.8 ? 0.12 : 0), X, Y);
        let a = 0.54 + (hash(r, 3) - 0.5) * 0.1;
        if (B.three) { const sc = md(x * 0.8 + v * 0.6 + r * 7, 7); if (sc < 0.5) a -= 0.14; const ad = Math.sin(x * F * 16 + r * 3 + Math.sin(x * F * 2) * 2); if (ad > 0.9) a += 0.12; } else if (md(x * 0.8 + v * 0.6 + r * 7, 9) < q * 0.6) a -= 0.16;
        if (v < q) a = 0.82; else if (v >= bh - q) a = 0.2;
        if (B.three && md(fl(x - 20 + r * 31), 40) === 0 && v > 2 && v < bh - 2) a = 0.1;
        return B.tone(R.wood, a, X, Y); }); } });

    // ===== Shingles (3)
    const SHN = [[9, 12, 7, 14, 10, 8, 11, 9], [12, 8, 13, 7, 11, 10, 9, 10], [10, 14, 8, 11, 9, 12, 7, 9]];
    // shingle courses: the course above shades the top of each, thin keyways between, vertical grain, a few weathered grey
    const shingles = (B, R, p, seed, o) => { const h = (o.sizes || [5, 8, 10]).includes(p.size) ? p.size : o.h, wea = p.weather ?? 0; rowsUnits(B, R, { hs: new Array(TT / h).fill(h), seed, joint: 0.01, jointFn: (U) => B.tone(R.wood, U.v < U.q * 2.2 ? 0.06 : 0.24, U.X, U.Y), lens: (r) => (o.sets || SHN)[r % (o.sets || SHN).length], unit: (U) => {
      const q = U.q, sb = U.id, Rr = h2(sb, 7) < wea ? R.wood2 : R.wood; let a = 0.52 + (U.v / U.h) * 0.16 + (h2(sb, 1) - 0.5) * 0.14;
      if (o.grooves) { const g = Math.sin(U.u * 1.3 + hash(sb, 2) * 6 + Math.sin(U.v * 0.4) * 0.6); if (B.three) { if (g > 0.93) a -= 0.26; else if (g < -0.95) a += 0.2; } else if (g > 0.9) a -= 0.24; }
      else if (B.three ? md(fl(U.u + hash(sb, 2) * 3), 3) === 0 && hash(fl(U.u) + sb, 4) > 0.3 : md(fl(U.u / 1.67 + hash(sb, 2) * 3), 3) === 0 && hash(fl(U.u / 1.67) + sb, 4) > 0.5) a -= 0.16;
      if (U.v < q * 1.2) a = 0.06; else if (U.v < q * 2.2) a = 0.26; else if (U.v >= U.h - q) a += 0.14;
      return B.tone(Rr, a, U.X, U.Y); } }); };
    mat({ id: "wl_shingle_wood", label: "Wood shingles", kind: "wall", fam: "Shingles", surf: "material", params: { size: 8, weather: 0.12 }, choices: { size: [5, 8, 10] }, regions: { wood: "m2Shingle", wood2: "m2ShingleGrey" },
      presets: { "new cedar": { wood: "#aa8658" }, "silvered": { wood: "#989288" }, "barn red": { wood: "#9c4a3a", wood2: "#76342a" }, "sage paint": { wood: "#90a476", wood2: "#6e8058" } }, paint: (B, R, p) => shingles(B, R, p, 801, { h: 8 }) });
    mat({ id: "wl_shake_cedar", label: "Cedar shakes", kind: "wall", fam: "Shingles", surf: "material", params: { size: 10, weather: 0.2 }, choices: { size: [8, 10, 16] }, regions: { wood: "m2Shake", wood2: "m2ShingleGrey" },
      presets: { cedar: { wood: "#a86e4a" }, "weathered": { wood: "#989288" }, "dark": { wood: "#7e5236" } }, paint: (B, R, p) => shingles(B, R, p, 803, { h: 10, sizes: [8, 10, 16], grooves: 1, sets: [[9, 12, 8, 11, 10, 14, 7, 9], [12, 9, 10, 8, 13, 9, 11, 8]] }) });
    mat({ id: "wl_shingle_fish", label: "Fish-scale shingles", kind: "wall", fam: "Shingles", surf: "pattern", params: { two: 0 }, choices: { two: [0, 1] }, regions: { wood: "m2Shingle", wood2: "paperSage" },
      presets: { natural: { wood: "#aa8658" }, "painted sage": { wood: "#90a476", wood2: "#d4b080" }, "painted rose": { wood: "#c49884", wood2: "#9ebca8" }, "grey": { wood: "#989288" } },
      paint: (B, R, p) => { const h = 8, w = 8, rr = 4, off = (r) => (md(r, 2) ? 4 : 0); each(B, (x, y, X, Y, q) => {
        let r = fl(y / h), v = y - r * h; const up = r - 1, uu = md(x - off(up), w);
        let u; if (v < rr && hyp(uu - w / 2, v) < rr) { r = up; u = uu; v += h; } else u = md(x - off(r), w);
        const Rr = p.two && md(r, 2) ? R.wood2 : R.wood, sid = md(r, 10) * 13 + fl(md(x - off(r), TT) / w);
        let a = 0.54 + (hash(sid, 1) - 0.5) * 0.12;
        if (v < h) { if (u < q) return B.tone(Rr, 0.08, X, Y); const ru = md(x - off(r - 1), w), du = hyp(ru - w / 2, v); if (v < rr + 1.6 && du < rr + 1.6) a = du < rr + q ? 0.08 : 0.26; else a += (w / 2 - u) / w * 0.3 - v / h * 0.12; }
        else { const d = hyp(u - w / 2, v - h); if (d > rr - q) a = u > w / 2 ? 0.3 : 0.7; else a += (w / 2 - u) / w * 0.3 + 0.08; }
        if (B.three && md(fl(u + hash(sid, 2) * 3), 3) === 0 && hash(fl(u) + sid, 4) > 0.5) a -= 0.12;
        return B.tone(Rr, a, X, Y); }); } });

    // ===== Siding (8)
    function clap(B, R, p, seed, o) {
      const e = [4, 5, 8, 10].includes(p.exposure) ? p.exposure : o.e, wea = p.weather ?? 0, peel = p.peel ?? 0, PA = o.paint ? R.paint : null;
      each(B, (x, y, X, Y, q) => {
        const r = fl(y / e), v = y - r * e, off = fl(hash(r * 11.9 + seed * 0.53, 31.7) * TT), s = md(x - off, TT), bi = fl(s / 40), al = s - bi * 40, sb = r * 7 + bi * 3 + seed;
        let Rr = R.wood, a = 0.48 + (v / e) * 0.16 + (hash(sb, 1) - 0.5) * 0.08;
        const peeled = PA && peel > 0 && pn(x * 2, y * 2, seed) > 1 - peel * 0.9 && (B.three ? hash(fl(x * 0.8), fl(y)) : hash(fl(x / 2), fl(y / 1.67))) < 0.75;
        if (!PA || peeled) { if (B.three) { const wave = Math.sin(al * 0.23 + v * 1.7 + sb) + Math.sin(al * 0.071 + sb * 2); if (ab(wave) < 0.16 * (1 + wea)) a -= 0.24; else if (wave > 1.45) a += 0.2; } else if (hash(fl(al / 6) + sb * 7, 1) > 0.86 - wea * 0.1 && md(fl(al), 6) < 4) a -= 0.24;
          if (wea > 0 && (B.three ? hash(fl(al / 7) + sb, fl(v * 1.5)) : hash(fl(al / 9) + sb, fl(v / 1.67))) > 1 - wea * 0.14) a = 0.12; }
        else { Rr = PA; a += B.three && hash(fl(al / 5) + sb, fl(v)) > 0.92 ? -0.06 : 0; }
        if (v < q) a = 0.06; else if (v < q + (B.three ? 1 : 0)) a = 0.26; else if (v >= e - q) a = 0.82;
        if (al < q) a = 0.1;
        return B.tone(Rr, a, X, Y);
      });
    }
    const CLAP_C = { exposure: [4, 5, 8, 10] };
    mat({ id: "wl_clap_narrow", label: "Clapboard, narrow (painted)", kind: "wall", fam: "Siding", surf: "material", params: { exposure: 4, peel: 0.1 }, choices: CLAP_C, regions: { paint: "m2ClapCream", wood: "barnBoard" },
      presets: { cream: { paint: "#e6d4b0" }, "pale yellow": { paint: "#ecd896" }, "sage": { paint: "#b2ccb8" }, "grey-blue": { paint: "#a4b4c0" } }, paint: (B, R, p) => clap(B, R, p, 901, { e: 4, paint: 1 }) });
    mat({ id: "wl_clap_wide", label: "Clapboard, wide (natural)", kind: "wall", fam: "Siding", surf: "material", params: { exposure: 8, weather: 0.1 }, choices: CLAP_C, regions: { wood: "pineWide" },
      presets: { pine: { wood: "#d4a670" }, oak: { wood: "#b8864e" }, cedar: { wood: "#c07454" } }, paint: (B, R, p) => clap(B, R, p, 903, { e: 8 }) });
    mat({ id: "wl_clap_grey", label: "Clapboard, weathered grey", kind: "wall", fam: "Siding", surf: "material", params: { exposure: 5, weather: 0.8 }, choices: CLAP_C, regions: { wood: "barnBoard" },
      presets: { grey: { wood: "#968e86" }, "silver": { wood: "#aca69c" }, "brown-grey": { wood: "#8a7e70" } }, paint: (B, R, p) => clap(B, R, p, 905, { e: 5 }) });
    mat({ id: "wl_clap_white", label: "Clapboard, painted white", kind: "wall", fam: "Siding", surf: "material", params: { exposure: 5, peel: 0.25, weather: 0.5 }, choices: CLAP_C, regions: { paint: "m2ClapWhite", wood: "barnBoard" },
      presets: { white: { paint: "#eee6d6" }, "fresh white": { paint: "#f6f2ea" }, "old white": { paint: "#e2d8c2" } }, paint: (B, R, p) => clap(B, R, p, 907, { e: 5, paint: 1 }) });
    mat({ id: "wl_clap_red", label: "Clapboard, barn red", kind: "wall", fam: "Siding", surf: "material", params: { exposure: 5, peel: 0.15, weather: 0.5 }, choices: CLAP_C, regions: { paint: "m2ClapRed", wood: "barnBoard" },
      presets: { "barn red": { paint: "#9c4a3a" }, "oxblood": { paint: "#7a3a34" }, "red ochre": { paint: "#b0664a" } }, paint: (B, R, p) => clap(B, R, p, 909, { e: 5, paint: 1 }) });
    const BB_W = [12, 9, 14, 10, 13, 11, 11];
    mat({ id: "wl_batten_rough", label: "Board and batten, rough", kind: "wall", fam: "Siding", surf: "material", params: { weather: 0.4 }, regions: { wood: "m2RoughBoard", metal: "nailIron" },
      presets: { "rough pine": { wood: "#a07c58" }, "weathered": { wood: "#968e86" }, "barn red": { wood: "#9c4a3a" } },
      paint: (B, R, p) => { const st = []; let c = 0; for (const w of BB_W) { st.push(c); c += w; } const wea = p.weather ?? 0.4; each(B, (x, y, X, Y, q) => {
        let i = BB_W.length - 1; for (let k = 1; k < BB_W.length; k++) if (x < st[k]) { i = k - 1; break; }
        const u = x - st[i], w = BB_W[i], bd = mn(u, w - u + 0), bu = u < 1.5 ? u + 1.5 : w - u < 1.5 ? 1.5 - (w - u) : -1;
        if (bu >= 0) { const t = bu; if (B.three && md(fl(y + 7), 20) === 0 && t > 1 && t < 2) return B.tone(R.metal, 0.3, X, Y); return B.tone(R.wood, (t < q ? 0.82 : t >= 3 - q ? 0.22 : 0.58) + (B.three && Math.sin(y * F * 3 + t * 1.7 + i) > 0.96 ? -0.2 : 0), X, Y); }
        let a = 0.5 + (hash(i, 3) - 0.5) * 0.1; if (u < 1.5 + q * 1.2) a -= 0.22;
        if (B.three) { if (md(fl(y + hash(i, 4) * 3), 3) === 0 && hash(fl(x / 2), fl(y)) > 0.45) a -= 0.1; if (hash(fl(x), fl(y / 4) + i) > 1 - wea * 0.1) a -= 0.2; } else if (hash(fl(x / 1.67), fl(y / 5) + i) > 0.9 - wea * 0.05) a -= 0.2;
        return B.tone(R.wood, a, X, Y); }); } });
    mat({ id: "wl_siding_drop", label: "Novelty drop siding", kind: "wall", fam: "Siding", surf: "material", params: { exposure: 8 }, choices: { exposure: [5, 8, 10] }, regions: { paint: "m2ClapCream" },
      presets: { cream: { paint: "#e6d4b0" }, "sage": { paint: "#9ebca8" }, "barn red": { paint: "#9c4a3a" }, white: { paint: "#eee6d6" } },
      paint: (B, R, p) => { const e = [5, 8, 10].includes(p.exposure) ? p.exposure : 8; each(B, (x, y, X, Y, q) => { const r = fl(y / e), v = y - r * e, al = md(x - fl(hash(r, 911) * TT), 40);
        let a = 0.56 + (hash(r, 2) - 0.5) * 0.06; if (v < q) a = 0.06; else if (v < 2.6) a = 0.22 + (v / 2.6) * 0.4; else if (v >= e - q) a = 0.82; if (al < q) a = 0.12; return B.tone(R.paint, a, X, Y); }); } });
    mat({ id: "wl_board_on_board", label: "Board-on-board", kind: "wall", fam: "Siding", surf: "material", params: { weather: 0.2 }, regions: { wood: "pineWide", wood2: "pineWide" },
      presets: { pine: { wood: "#d4a670", wood2: "#d4a670" }, "weathered": { wood: "#968e86", wood2: "#968e86" }, "two-tone": { wood: "#9c4a3a", wood2: "#e6d4b0" } },
      paint: (B, R, p) => each(B, (x, y, X, Y, q) => { const u = md(x, 16), i = fl(x / 16), front = u < 10; const t = front ? u : u - 10, Rr = front ? R.wood : R.wood2;
        let a = (front ? 0.56 : 0.44) + (hash(i + (front ? 0 : 50), 3) - 0.5) * 0.08;
        if (B.three) { const wave = Math.sin(y * F * 3 + t * 1.7 + i * 3) + Math.sin(y * F + i * 2); if (ab(wave) < 0.16 * (1 + (p.weather ?? 0))) a -= 0.24; else if (wave > 1.45) a += 0.2; } else if (hash(fl(y / 6) + i * 7, fl(t / 2.5) + (front ? 0 : 9)) > 0.86 && md(fl(y), 6) < 4) a -= 0.24;
        if (front) { if (t < q) a = 0.82; else if (t >= 10 - q) a = 0.24; } else { if (t < 1.6) a = 0.12; else if (t >= 6 - q) a = 0.3; }
        return B.tone(Rr, a, X, Y); }) });

    // ===== Stone walls 2 (3)
    mat({ id: "wl_stone_mixed", label: "Cut stone, mixed courses", kind: "wall", fam: "Stone walls 2", surf: "material", params: {}, regions: { stone: "ashlarStone", stone2: "m2Sandstone", mortar: "mortarS" },
      presets: { limestone: { stone: "#b8ae98" }, "brownstone": { stone: "#946a54", stone2: "#7e5a48" }, granite: { stone: "#9a9696", stone2: "#b29084" } },
      paint: (B, R) => rowsUnits(B, R, { hs: [10, 6, 12, 8, 10, 6, 12, 8, 8], seed: 1001, lens: (r, h) => randLens(r, 1001, h + 6, h * 2 + 10), unit: (U) => {
        let a = unitA(U, 0.2); const e = mn(U.u, U.v, U.w - U.u, U.h - U.v);
        if (e > 2.2) { a += pn(U.x * 2, U.y * 2, U.id % 9) * 0.12; if (B.three && hash(fl(U.x), fl(U.y)) > 0.9) a -= 0.14; } else if (B.three && md(fl(U.x), 2) === 0 && e > 1) a += 0.06;
        return B.tone(hash(U.id, 7) < 0.25 ? R.stone2 : R.stone, a, U.X, U.Y); } }) });
    mat({ id: "wl_stone_mossy", label: "Mossy foundation stone", kind: "wall", fam: "Stone walls 2", surf: "material", params: { moss: 0.5, damp: 0.4 }, regions: { stone: "fieldStone", stone2: "stoneFlag2", mortar: "mortarS", moss: "m2Moss" },
      presets: { grey: { stone: "#a49ea6" }, "brown fieldstone": { stone: "#a08a74" }, "blue-grey": { stone: "#7e8a9a" } },
      paint: (B, R, p) => { const moss = p.moss ?? 0.5, dp = p.damp ?? 0.4; each(B, (x, y, X, Y, q) => {
        const c = vor2(x, y, 16, 1011, 0.9), e = c.edge, jw = mx(1, q * 0.5), mf = nz(x, y, 7);
        if (e < jw) return B.tone(mf > 0.7 - moss ? R.moss : R.mortar, 0.36 + grassA(B, x, y) * 0.5, X, Y);
        if (c.dy < -16 * 0.12 && e < jw + 1 + moss * 3 && mf > 0.5 - moss && hash(fl(x * 1.3), fl(y * 1.3)) < 0.8) return B.tone(R.moss, 0.56 + grassA(B, x, y) * 0.6, X, Y);
        let a = 0.48 + hash(c.id, 3) * 0.16 + (-c.dx - c.dy) / 16 * 0.4 - (pn(x, y * 2, 4) > 1 - dp ? 0.14 : 0); if (e < jw + q * 1.2) a += c.dx + c.dy < 0 ? 0.22 : -0.2; if (B.three && hash(fl(x * 0.7) + c.id, fl(y * 0.7)) > 0.92) a -= 0.12;
        return B.tone(hash(c.id, 5) < 0.3 ? R.stone2 : R.stone, a, X, Y); }); } });
    mat({ id: "wl_flint", label: "Flint (knapped)", kind: "wall", fam: "Stone walls 2", surf: "material", params: { knapped: 1 }, choices: { knapped: [0, 1] }, regions: { stone: "m2Flint", stone2: "m2FlintCortex", mortar: "whitewashS" },
      presets: { "blue-black": { stone: "#5e5a6a" }, "brown flint": { stone: "#6a5a4c" }, "grey": { stone: "#7a7a84" } },
      paint: (B, R, p) => each(B, (x, y, X, Y, q) => { const c = vor2(x, y, 8, 1021, 0.8), rd = 3.1 + h2(c.id, 2) * 0.6 + nz(x * 2, y * 2, 5) * 0.5;
        if (c.d1 > rd) return B.tone(R.mortar, 0.42 + (B.three && hash(fl(x), fl(y)) > 0.8 ? -0.12 : 0), X, Y);
        if (!p.knapped || c.d1 > rd - (B.three ? 0.55 : q * 0.6)) return B.tone(R.stone2, 0.5 + (-c.dx - c.dy) / rd * 0.25, X, Y);
        const f = fl((Math.atan2(c.dy, c.dx) + Math.PI + h2(c.id, 3) * 6) / 1.2) + (c.d1 < rd * 0.4 ? 3 : 0); let a = [0.3, 0.46, 0.38, 0.56, 0.34, 0.5][md(f, 6)];
        if (hyp(c.dx + rd * 0.35, c.dy + rd * 0.35) < (B.three ? 0.6 : q * 0.5)) a = 0.95;
        return B.tone(R.stone, a, X, Y); }) });

    // ===== Brick walls 2 (5)
    const BW = { stone: "brickRed", mortar: "mortarS" };
    const BW_P = { red: { stone: "#a25c46" }, "old rose": { stone: "#b07068" }, buff: { stone: "#cead76" }, "dark red": { stone: "#7a4032" } };
    mat({ id: "wl_brick_flemish", label: "Flemish bond (burnt headers)", kind: "wall", fam: "Brick walls 2", surf: "material", params: { glaze: 0.8 }, regions: { stone: "brickRed", stone2: "m2BrickBurnt", mortar: "mortarS" },
      presets: { "red, blue headers": { stone: "#a25c46", stone2: "#6c4846" }, "buff, red headers": { stone: "#cead76", stone2: "#a25c46" }, "red all over": { stone: "#a25c46", stone2: "#a25c46" } },
      paint: (B, R, p) => each(B, (x, y, X, Y, q) => { const K = brickAt(x, y, "flemish", q); if (!K) return B.tone(R.mortar, 0.35, X, Y); const hd = K.head && hash(K.id, 3) < (p.glaze ?? 0.8); let a = brickA(B, K, q, 11, x, y); if (hd && B.three && K.u > 1 && K.u < 2.2 && K.v > 1 && K.v < 2) a = 0.95; return B.tone(hd ? R.stone2 : R.stone, a, X, Y); }) });
    mat({ id: "wl_brick_english", label: "English bond", kind: "wall", fam: "Brick walls 2", surf: "material", params: {}, regions: BW, presets: BW_P,
      paint: (B, R) => each(B, (x, y, X, Y, q) => { const K = brickAt(x, y, "english", q); if (!K) return B.tone(R.mortar, 0.35, X, Y); return B.tone(R.stone, brickA(B, K, q, 13, x, y) + (K.head ? -0.06 : 0), X, Y); }) });
    mat({ id: "wl_brick_soot", label: "Soot-blackened brick", kind: "wall", fam: "Brick walls 2", surf: "material", params: { soot: 0.6, bond: "running" }, choices: { bond: ["running", "english", "flemish"] }, regions: { stone: "brickRed", mortar: "mortarS", stain: "m2Soot" }, presets: BW_P,
      paint: (B, R, p) => { const so = p.soot ?? 0.6; each(B, (x, y, X, Y, q) => { const l = (nz(x, y, 61) * 0.75 + nz(x * 2, y, 62) * 0.3 + Math.sin(x * F * 6 + nz(x, y, 63) * 3) * 0.12) + so * 0.9 - 0.45, K = brickAt(x, y, p.bond, q);
        if (!K) return l > 0.3 ? B.tone(R.stain, 0.2, X, Y) : B.tone(R.mortar, 0.3 - l * 0.3, X, Y);
        const a = brickA(B, K, q, 15, x, y); if (l > 0.45) return B.tone(R.stain, a - 0.2 + (B.three && hash(fl(x), fl(y)) > 0.85 ? 0.15 : 0), X, Y); if (l > 0.2) return B.tone(R.stain, a + 0.06, X, Y); return B.tone(R.stone, a - (l > 0.05 ? 0.14 : 0), X, Y); }); } });
    mat({ id: "wl_brick_half_plaster", label: "Half-plastered brick", kind: "wall", fam: "Brick walls 2", surf: "material", params: { plaster: 0.55, bond: "running" }, choices: { bond: ["running", "english", "flemish"] }, regions: { plaster: "plasterRough", stone: "brickRed", mortar: "mortarS" },
      presets: { lime: { plaster: "#e6d6b2" }, whitewash: { plaster: "#f2ead8" }, "ochre render": { plaster: "#ead08c" } },
      paint: (B, R, p) => { const thr = (p.plaster ?? 0.55) * 1.6 - 0.8, open = (x, y) => nz(x, y, 71) > thr; each(B, (x, y, X, Y, q) => {
        if (open(x, y)) { const K = brickAt(x, y, p.bond, q); let a = K ? brickA(B, K, q, 17, x, y) : 0.35; if (rim(open, x, y, q, true) < 0) a -= 0.26; return K ? B.tone(R.stone, a, X, Y) : B.tone(R.mortar, a, X, Y); }
        let a = 0.55 + plasterA(B, x, y, 0.7, 19); if (rim(open, x, y, q, false) > 0) a = 0.86; return B.tone(R.plaster, a, X, Y); }); } });
    mat({ id: "wl_brick_patched", label: "Patched brick", kind: "wall", fam: "Brick walls 2", surf: "material", params: { patches: 0.6, bond: "running" }, choices: { bond: ["running", "english", "flemish"] }, regions: { stone: "brickRed", stone2: "m2BrickPatch", mortar: "mortarS", mortar2: "m2Cement" }, presets: BW_P,
      paint: (B, R, p) => { const PS = spots(4, 83, 7, 12).slice(0, 1 + Math.round((p.patches ?? 0.6) * 3)); each(B, (x, y, X, Y, q) => { const K = brickAt(x, y, p.bond, q), r = fl(y / 5), cx = K ? x - K.u + K.w / 2 : x, cy = r * 5 + 2.5, inP = PS.some((o) => ab(wd(cx, o.x)) < o.r * 1.3 - ab(wd(cy, o.y)) * 0.4 && ab(wd(cy, o.y)) < o.r * 0.8);
        if (!K) return B.tone(inP ? R.mortar2 : R.mortar, 0.35, X, Y); return B.tone(inP ? R.stone2 : R.stone, brickA(B, K, q, inP ? 21 : 23, x, y) + (inP ? 0.04 : 0), X, Y); }); } });

    // ===== Panelling 2 (4)
    const WOODW = { natural: { wood: "#a87344" }, pine: { wood: "#d4a670" }, "painted sage": { wood: "#9ebca8" }, "painted cream": { wood: "#ece0c6" }, "barn red": { wood: "#9e5c40" } };
    // a raised panel's light: (iu, iv) inside a W × H field, a bevel of b
    const raised = (iu, iv, W, H, b, q) => { const e = mn(iu, iv, W - iu, H - iv); if (e < q) return iu < q || iv < q ? 0.15 : 0.85; if (e < b) { const lit = (iu < b && iu <= iv && iu <= H - iv) || (iv < b && iv < iu && iv < W - iu), dark = (W - iu < b && W - iu <= iv && W - iu <= H - iv) || H - iv < b; return lit ? 0.8 : dark ? 0.24 : 0.5; } return null; };
    mat({ id: "wl_wainscot_dado", label: "Wainscot with dado rail", kind: "wall", fam: "Panelling 2", surf: "material", params: {}, regions: { wood: "panelPaint", plaster: "plaster", trim: "trimPaint" },
      presets: WOODW,
      paint: (B, R) => each(B, (x, y, X, Y, q) => {
        if (y < 30) return B.tone(R.plaster, 0.56 + plasterA(B, x, y, 0.3, 23) + (y >= 30 - q * 2 ? -0.26 : 0), X, Y);
        if (y < 36) return B.tone(R.trim, [0.9, 0.6, 0.28, 0.56, 0.8, 0.2][mn(5, fl(y - 30))], X, Y);
        const u = md(x, 20), v = y - 36;
        if (u < 3 || v < 4 || v >= 38) { let a = 0.56; if ((u < q && v >= 4 && v < 38) || v < q || (v >= 38 && v < 38 + q)) a = 0.84; if (v >= 42 - q) a = 0.1; return B.tone(R.wood, a + (B.three && Math.sin(y * 0.3 + x) > 0.96 ? -0.18 : 0), X, Y); }
        const a = raised(u - 3, v - 4, 17, 34, 2.4, q); return B.tone(R.wood, a ?? 0.54, X, Y); }) });
    mat({ id: "wl_linenfold", label: "Linenfold panels", kind: "wall", fam: "Panelling 2", surf: "material", params: {}, regions: { wood: "oakBoard", trim: "oakBoard" },
      presets: { oak: { wood: "#b8864e", trim: "#b8864e" }, "dark oak": { wood: "#7c5236", trim: "#7c5236" }, "painted": { wood: "#ece0c6", trim: "#ece0c6" } },
      paint: (B, R) => each(B, (x, y, X, Y, q) => {
        const u = md(x, 20), v = md(y, 40);
        if (u < 3 || v < 4) { let a = 0.52 + (B.three && Math.sin(y * 0.3 + x) > 0.95 ? -0.15 : 0); if (u < q || v < q) a = 0.82; return B.tone(R.trim, a, X, Y); }
        const iu = u - 3, iv = v - 4, W = 17, H = 36, ph = (iu - 0.5) / (W - 1) * 3 * Math.PI;
        if (iu >= W - q || iv >= H - q) return B.tone(R.wood, 0.85, X, Y); if (iu < q || iv < q) return B.tone(R.wood, 0.15, X, Y);
        // three folds of 'linen': each a ridge lit on its left, shaded on its right; their ends cut in scallops top and bottom
        const top = 3 + 3 * ab(Math.sin(ph)), bot = H - 3 - 3 * ab(Math.sin(ph));
        if (iv < top - q || iv > bot + q) return B.tone(R.wood, iv < top ? 0.36 : 0.44, X, Y);
        if (iv < top) return B.tone(R.wood, 0.14, X, Y); if (iv > bot) return B.tone(R.wood, 0.82, X, Y);
        const fd = md(ph, Math.PI) / Math.PI; return B.tone(R.wood, fd < 0.12 ? 0.16 : fd < 0.45 ? 0.8 : fd < 0.75 ? 0.54 : 0.34, X, Y); }) });
    mat({ id: "wl_plank_groove", label: "Plank-and-groove knotty pine", kind: "wall", fam: "Panelling 2", surf: "material", params: { w: 10 }, choices: { w: [8, 10, 16] }, regions: { wood: "m2KnottyPine" },
      presets: { "knotty pine": { wood: "#d8aa6c" }, "honey pine": { wood: "#c8945a" }, "pale pine": { wood: "#e8cc9c" } },
      paint: (B, R, p) => { const w = [8, 10, 16].includes(p.w) ? p.w : 10; each(B, (x, y, X, Y, q) => {
        const i = fl(x / w), u = x - i * w, kx = w * (0.3 + hash(i, 1) * 0.4), ky = hash(i, 2) * TT, dk = hyp(u - kx, wd(y, ky) * 0.8), ky2 = md(ky + 40 + hash(i, 3) * 10, TT), dk2 = hyp(u - w + kx, wd(y, ky2) * 0.8), dm = mn(dk, hash(i, 4) < 0.6 ? dk2 : 99);
        let a = 0.56 + (hash(i, 5) - 0.5) * 0.1;
        if (dm < mx(1.3, q * 0.8)) a = 0.12; else if (dm < 2.4) a = 0.3;
        else if (B.three) { const wave = Math.sin(y * F * 3 + u * 1.5 + i * 2 + 4 / (dm + 0.5)) + Math.sin(y * F + i); if (ab(wave) < 0.16) a -= 0.24; else if (wave > 1.45) a += 0.2; } else if (hash(fl(y / 6) + i * 7, fl(u / 2.5)) > 0.86 && md(fl(y), 6) < 4) a -= 0.24;
        if (u < q) a = 0.86; else if (u >= w - q) a = 0.08; else if (u >= w - q * 2) a = 0.26;
        return B.tone(R.wood, a, X, Y); }); } });
    mat({ id: "wl_panel_chipped", label: "Painted panelling, chipped", kind: "wall", fam: "Panelling 2", surf: "material", params: { chips: 0.4 }, regions: { paint: "panelPaint", wood: "walnutBoard" },
      presets: { sage: { paint: "#9ebca8" }, "milk blue": { paint: "#86a4a8" }, cream: { paint: "#ece0c6" }, "barn red": { paint: "#9e5c40" } },
      paint: (B, R, p) => { const ch = p.chips ?? 0.4; each(B, (x, y, X, Y, q) => {
        const u = md(x, 20), v = md(y, 40); let a;
        if (u < 3 || v < 4) { a = 0.54; if (u < q || v < q) a = 0.82; } else { a = raised(u - 3, v - 4, 17, 36, 3, q) ?? 0.54; }
        const edge = u < 1.2 || v < 1.2 || (u >= 3 && u < 4.2) || (v >= 4 && v < 5.2) || u > 18.8 || v > 38.8;
        const chip = chipW(x, y, ch * 0.5, 1101) || (edge && nz(x * 2, y * 2, 3) > 0.55 - ch * 0.6);
        if (chip) return B.tone(R.wood, (a > 0.7 ? 0.62 : a < 0.3 ? 0.3 : 0.5) + (B.three && Math.sin(y * 0.3 + x * 0.2) > 0.9 ? -0.18 : 0), X, Y);
        if (chipW(x + q, y + q, ch * 0.5, 1101)) a = mx(a, 0.82);
        return B.tone(R.paint, a, X, Y); }); } });

    // ===== Tile walls (3)
    mat({ id: "wl_tile_penny", label: "Penny round tile (banded)", kind: "wall", fam: "Tile walls", surf: "pattern", params: { band: 1 }, choices: { band: [0, 1] }, regions: { ceramic: "subwayTile", ceramic2: "tileBlack", mortar: "mortarS" },
      presets: { "white, black band": { ceramic: "#eef0f0", ceramic2: "#5a5462" }, "white, blue band": { ceramic: "#eef0f0", ceramic2: "#7898c6" }, "cream, green band": { ceramic: "#efe2c4", ceramic2: "#82a674" } },
      paint: (B, R, p) => pennyPaint(B, R, 5, (P) => (p.band && (md(P.j, 10) === 4 || (md(P.j, 10) === 5 && md(P.i, 2) === 0)) ? R.ceramic2 : R.ceramic)) });
    mat({ id: "wl_tile_glazed_brick", label: "Glazed brick tile", kind: "wall", fam: "Tile walls", surf: "pattern", params: {}, regions: { ceramic: "m2GlazedBrick", mortar: "mortarS" },
      presets: { "celadon": { ceramic: "#d0ddd4" }, cream: { ceramic: "#efe2c4" }, "bottle green": { ceramic: "#5e8054" }, "cobalt": { ceramic: "#58749e" } },
      paint: (B, R) => courses(B, R, { w: 10, h: 5, off: 0.5, seed: 31, vary: 0.06, bevel: 0.3, unit: () => R.ceramic, tex: (x, y, u, v) => (B.three && v > 1 && v < 1.8 && u > 2 && u < 5 ? 0.4 : 0) - ((u - 5) / 5) * 0.05 - ((v - 2.5) / 2.5) * 0.06 }) });
    mat({ id: "wl_tile_painted", label: "Hand-painted tile", kind: "wall", fam: "Tile walls", surf: "pattern", params: {}, regions: { ceramic: "m2DelftWhite", ceramic2: "m2Delft", ceramic3: "tileOchre", mortar: "mortarS" },
      presets: { "blue and white": { ceramic2: "#4e6eb0" }, "green and cream": { ceramic: "#efe2c4", ceramic2: "#5e8054" }, "majolica": { ceramic: "#efe2c4", ceramic2: "#568c82", ceramic3: "#b45e4a" } },
      paint: (B, R) => each(B, (x, y, X, Y, q) => { const s = 16, u = md(x, s), v = md(y, s); if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y);
        const lw = mx(0.45, q * 0.5), dk = hyp(mn(u, s - u), mn(v, s - v)), dc = hyp(u - 8, v - 8), th = Math.atan2(v - 8, u - 8);
        if (ab(dk - 6) < lw || ab(dk - 4.4) < lw * 0.8) return B.tone(R.ceramic2, 0.48, X, Y);
        if (dk < 2.4) return B.tone(R.ceramic3, 0.55, X, Y);
        if (dc < 1.1) return B.tone(R.ceramic3, 0.6, X, Y);
        if (dc < 3.2 * ab(Math.cos(th * 2)) + 0.6 && dc > 1.1) return B.tone(R.ceramic2, dc < 2 ? 0.55 : 0.4, X, Y);
        let a = 0.56 + glaze(B, u, v, s, q); if (B.three && ab(u - v - 3) < 0.6 && u > 10 && u < 13) a = 0.95; return B.tone(R.ceramic, a, X, Y); }) });

    // ============================================================================================ DAMAGED (6, opaque)
    const DMG_J = (B, R, along, X, Y, q, a0) => { const t = md(along, 16); if (t < 4) return B.tone(R.wood2, t < q ? 0.8 : t >= 4 - q ? 0.2 : 0.5, X, Y); return B.tone(R.void, a0 + (t < 4 + q * 1.5 ? -0.08 : 0), X, Y); };
    mat({ id: "fl_dmg_missing", label: "Boards missing (joists showing)", kind: "floor", fam: "Damaged", surf: "material", params: { damage: 0.5, w: 8, run: "EW" }, choices: { w: [5, 8, 10], run: ["EW", "NS"] }, regions: { wood: "barnBoard", wood2: "m2Joist", void: "m2Void", metal: "nailIron" },
      presets: { "grey boards": { wood: "#968e86" }, pine: { wood: "#d4a670" }, oak: { wood: "#b8864e" } },
      paint: (B, R, p) => { const dm = p.damage ?? 0.5; planks(B, R, Object.assign({ nails: 1, gaps: 1 }, p, { len: 80 }), 1201, { lens: (r) => pick([[80], [40, 40], [30, 50]], r, 1201), fx: (C) => {
        if (h2(C.sb, 41) >= dm * 0.6) return;
        const part = h2(C.sb, 42) < 0.4, m0 = C.L * 0.15 + hash(C.sb, fl(C.ac * 1.5)) * 3, m1 = C.L * 0.85 - hash(C.sb + 5, fl(C.ac * 1.5)) * 3;
        if (part && (C.al < m0 || C.al > m1)) { if (C.al > m0 - 0.8 && C.al < m0 || C.al > m1 && C.al < m1 + 0.8) C.a = 0.8; return; }
        if (C.ac >= C.w - 1.2) return B.tone(C.R, 0.42, C.X, C.Y);
        if (C.ac < 1.3) return B.tone(R.void, 0.05, C.X, C.Y);
        return DMG_J(B, R, C.ew ? C.x : C.y, C.X, C.Y, C.q, 0.24); } }); } });
    mat({ id: "fl_dmg_sagging", label: "Cracked and sagging boards", kind: "floor", fam: "Damaged", surf: "material", params: { damage: 0.5, w: 5, run: "EW" }, choices: { w: [4, 5, 8], run: ["EW", "NS"] }, regions: { wood: "pineWide", metal: "nailIron" },
      presets: { pine: { wood: "#d4a670" }, "grey": { wood: "#968e86" }, oak: { wood: "#b8864e" } },
      paint: (B, R, p) => { const dm = p.damage ?? 0.5, sag = (x, y) => pn(x, y, 91) * 0.7 + pn(x * 2, y * 2, 92) * 0.3; planks(B, R, Object.assign({ nails: 1, gaps: 1, stagger: "random" }, p), 1203, { fx: (C) => {
        C.a += (sag(C.x - 2, C.y - 2) - sag(C.x + 2, C.y + 2)) * 0.9 * dm - (sag(C.x, C.y) > 0.6 ? 0.08 * dm : 0);
        if (hash(C.sb, 51) < dm * 0.6) { const cc = C.w * (0.3 + hash(C.sb, 52) * 0.4) + Math.sin(C.al * 0.3 + C.sb) * 0.4; if (C.al > C.L * 0.1 && C.al < C.L * (0.5 + hash(C.sb, 53) * 0.4) && ab(C.ac - cc) < mx(0.32, C.q * 0.5)) return B.tone(C.R, 0.06, C.X, C.Y); }
        if (hash(C.sb, 54) < dm * 0.4 && C.al < 4) { C.a += 0.2 - C.al * 0.04; C.butt = 0.04; }
        if (hash(C.r, 55) < dm * 0.3 && C.ac >= C.w - 1.4) return B.tone(C.R, 0.05, C.X, C.Y);
      } }); } });
    mat({ id: "fl_dmg_hole", label: "Hole in the floor", kind: "floor", fam: "Damaged", surf: "material", params: { size: 0.5, w: 5, run: "EW" }, choices: { w: [4, 5, 8], run: ["EW", "NS"] }, regions: { wood: "pineWide", wood2: "m2Joist", void: "m2Void", metal: "nailIron" },
      presets: { pine: { wood: "#d4a670" }, "grey": { wood: "#968e86" }, oak: { wood: "#b8864e" } },
      paint: (B, R, p) => { const Rh = 8 + (p.size ?? 0.5) * 16, w = snapDiv(p.w ?? 5), ew = (p.run ?? "EW") !== "NS";
        const H = (x, y) => { const al = ew ? x : y, cm = md(ew ? y : x, TT), r = fl(cm / w), ac = cm - r * w, dcr = (r + 0.5) * w - 40, ext = Math.sqrt(mx(0, Rh * Rh - dcr * dcr)); if (ext <= 0) return false; const e2 = ext + (hash(r * 7 + 3, fl(ac * 1.6)) - 0.5) * 3.4 + (hash(r * 7 + 3, 9) - 0.5) * 5; return ab(wd(al, 40)) < e2; };
        planks(B, R, Object.assign({ nails: 1, gaps: 1 }, p), 1205, { fx: (C) => {
          const { x, y, q } = C;
          if (!H(x, y)) { if (H(x - q, y - q) || H(x + q, y + q)) C.a = mx(C.a, 0.8); return; }
          if (!H(x + q * 1.5, y + q * 1.5)) return B.tone(R.wood, 0.4, C.X, C.Y);
          if (!H(x - q * 1.5, y - q * 1.5)) return B.tone(R.void, 0.04, C.X, C.Y);
          const along = C.ew ? x : y, cross = C.ew ? y : x, t = md(along - 32, 80);
          if (t < 5) return B.tone(R.wood2, t < q ? 0.8 : t >= 5 - q ? 0.2 : 0.5 + (B.three && Math.sin(cross * 0.4 + t * 2) > 0.9 ? -0.2 : 0), C.X, C.Y);
          const dd = hyp(wd(x, 40), wd(y, 40)) / Rh; return B.tone(R.void, 0.3 - dd * 0.2 + (t < 5 + q * 2 ? -0.1 : 0), C.X, C.Y); } }); } });
    const holeM = (dm, seed) => (x, y) => nz(x, y, seed) > thrOf(dm * 0.8);
    mat({ id: "wl_dmg_lath", label: "Plaster broken off (lath)", kind: "wall", fam: "Damaged", surf: "material", params: { damage: 0.5 }, regions: { plaster: "plaster", wood: "m2Lath", void: "m2Void" },
      presets: { cream: { plaster: "#f0e0bf" }, "pale blue": { plaster: "#bcd0d8" }, "rose": { plaster: "#e8c0aa" } },
      paint: (B, R, p) => { const open = holeM(p.damage ?? 0.5, 1301), CR = crackSet(1303, 3, 5, 4); each(B, (x, y, X, Y, q) => {
        if (open(x, y)) { const lp = md(y, 4), gap = B.three ? 1.2 : q, row = fl(y / 4), sh = rim(open, x, y, q, true) < 0 ? -0.24 : 0;
          if (lp < gap) { if (hash(fl(x / 3) + row * 7, 5) < 0.4) return B.tone(R.plaster, 0.34 + sh, X, Y); return B.tone(R.void, 0.1, X, Y); }
          const al = md(x + hash(row, 7) * TT, 32); if (al < q) return B.tone(R.void, 0.08, X, Y);
          let a = (lp < gap + q ? 0.74 : lp >= 4 - q ? 0.3 : 0.52) + (B.three && Math.sin(x * 0.4 + row * 2) > 0.92 ? -0.2 : 0) + sh; return B.tone(R.wood, a, X, Y); }
        let a = 0.56 + plasterA(B, x, y, 0.4, 25); if (rim(open, x, y, q, false) > 0) a = 0.86; else if (open(x + q * 1.2, y + q * 1.2)) a -= 0.2;
        const cr = crackA(CR, x, y, q, a); if (cr != null && (open(x + 6, y) || open(x - 6, y) || open(x, y + 6) || open(x, y - 6))) a = cr;
        return B.tone(R.plaster, a, X, Y); }); } });
    mat({ id: "wl_dmg_brick", label: "Plaster crumbled (brick showing)", kind: "wall", fam: "Damaged", surf: "material", params: { damage: 0.5, bond: "running" }, choices: { bond: ["running", "english", "flemish"] }, regions: { plaster: "plaster", stone: "brickRed", mortar: "mortarS" },
      presets: { cream: { plaster: "#f0e0bf" }, whitewash: { plaster: "#f2ead8" }, "buff brick": { stone: "#cead76" } },
      paint: (B, R, p) => { const open = holeM(p.damage ?? 0.5, 1311); each(B, (x, y, X, Y, q) => {
        if (open(x, y)) { const K = brickAt(x, y, p.bond, q), sh = rim(open, x, y, q, true) < 0 ? -0.26 : 0; if (!K) return B.tone(R.mortar, 0.32 + sh, X, Y); if (hash(fl(x / 2), fl(y / 2)) > 0.9) return B.tone(R.plaster, 0.36 + sh, X, Y); return B.tone(R.stone, brickA(B, K, q, 25, x, y) + sh, X, Y); }
        let a = 0.56 + plasterA(B, x, y, 0.5, 27); if (rim(open, x, y, q, false) > 0) a = 0.86; else if (open(x + q * 1.2, y + q * 1.2)) a -= 0.2;
        return B.tone(R.plaster, a, X, Y); }); } });
    mat({ id: "wl_dmg_studs", label: "Collapsed wall (studs showing)", kind: "wall", fam: "Damaged", surf: "material", params: { damage: 0.75 }, regions: { plaster: "plaster", wood: "m2Joist", wood2: "m2Lath", void: "m2Void" },
      presets: { cream: { plaster: "#f0e0bf" }, "papered rose": { plaster: "#e2a4a2" }, "pale blue": { plaster: "#bcd0d8" } },
      paint: (B, R, p) => { const dm = p.damage ?? 0.75, open = (x, y) => 1 - hyp(wd(x, 40) / 34, wd(y, 40) / 36) + pn(x, y, 1321) * 0.18 + pn(x * 2, y * 2, 1322) * 0.1 > 1 - dm, deep = (x, y) => 1 - hyp(wd(x, 40) / 34, wd(y, 40) / 36) + pn(x, y, 1321) * 0.18 + pn(x * 2, y * 2, 1322) * 0.1 > 1 - dm + 0.12;
        each(B, (x, y, X, Y, q) => {
          if (open(x, y)) { const sh = rim(open, x, y, q, true) < 0 ? -0.24 : 0, u = md(x - 6, 16);
            if (u < 4) return B.tone(R.wood, (u < q ? 0.82 : u >= 4 - q ? 0.18 : 0.5) + (B.three && Math.sin(y * 0.25 + x) > 0.94 ? -0.2 : 0) + sh, X, Y);
            if (!deep(x, y)) { const lp = md(y, 4), gap = B.three ? 1.2 : q; if (lp >= gap) return B.tone(R.wood2, (lp < gap + q ? 0.72 : 0.5) + sh, X, Y); }
            return B.tone(R.void, 0.12 + (u < 4 + q * 2 ? -0.06 : 0) + (u > 13 ? 0.06 : 0), X, Y); }
          let a = 0.56 + plasterA(B, x, y, 0.5, 29); if (rim(open, x, y, q, false) > 0) a = 0.86; else if (open(x + q * 1.2, y + q * 1.2)) a -= 0.2;
          return B.tone(R.plaster, a, X, Y); }); } });

    MT.LIST2_DONE = true;
    MT.LIST2_COUNT = MT.extend(LIST, RAMPS);
    return true;
  }
  if (!build()) { const t0 = Date.now(); const tick = () => { if (!build() && Date.now() - t0 < 20000) setTimeout(tick, 50); }; setTimeout(tick, 0); }
})(typeof window !== "undefined" ? window : globalThis);
