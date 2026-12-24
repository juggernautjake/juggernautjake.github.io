// The structure materials library (asset wave W2, batch B; tools/map-editor/CATALOGUE.md B.1 floors, B.2 walls, B.3 trim
// bands): floor and wall PATTERN RECIPES in the editor's own format (tools/map-editor/src/patterns.js MATERIALS:
// { id, label, kind, params, regions: { region: rampKey }, paint(B, R, p) }), painted with the game's interior kit
// (Village.Interior.kit.buf: the 3D look's 4 tones with the checker dither where tones meet, wood grain lit from the upper
// left; the 2D look's flat snapped tones at 0.6×) as world-anchored 80 × 80 tiles (5 × 5 floor units of 16 px, whole pixels
// in both styles: 80 × 0.6 = 48), so planks and courses run on across cells and walls. Every colour comes from a region
// ramp, so a picked colour recolours it with its shading, grain and dither intact (PLAN §6.4).
//
//   Village.Materials = {
//     T                      the tile size (80 world px)
//     LIST, BY_ID            the recipes (+ fam, presets: { name: { region: "#hex" | rampKey } }, choices: { param: [..] })
//     RAMPS                  the ramps the recipes default to (installed into the kit's MAT and the 2D look's palette)
//     tile(style, id, p, pal, scale)   a cached tile canvas (64 entries)
//     install(target)        adds the recipes to { MATERIALS, MAT_BY_ID } (the editor's patterns.js; the game's
//                            Village.BuildingArt) without replacing any id that's there
//     sprite(id)             the Interior name the material is registered under (its own id: shown in the asset library,
//                            the sprite codex and the registry like the kit's floor_ground)
//   }
// Each material is also registered in BOTH styles with Village.Interior.register (mount "tile", registry v2 caps: scale,
// pal (regions), params), so it has a registry id and appears in the codex and the editor's Structure library.
// Loaded after the interior kit (art3d/interior3d.js, art2d/interior2d.js); it waits for them if it comes first.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const TT = 80, TAU = Math.PI * 2;
  const md = (v, m) => ((v % m) + m) % m;
  const fl = Math.floor, ab = Math.abs, mn = Math.min, mx = Math.max;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  // smooth noise, periodic in the tile (so a tile repeats seamlessly); about −1 … 1
  const pn = (x, y, s) => { const a = TAU / TT; return (Math.sin(x * a * 2 + y * a * 3 + s) + Math.sin(x * a * 5 - y * a * 2 + s * 1.7) * 0.6 + Math.sin(-x * a * 3 + y * a * 7 + s * 2.3) * 0.4) / 2; };
  // a periodic Voronoi on a g-px grid (80 / g cells): the nearest seed, the distance to the cell's border, the offset from
  // its seed (for stones lit from the upper left)
  function vor(x, y, g, seed, jit) {
    const n = Math.round(TT / g), cx = fl(x / g), cy = fl(y / g); let d1 = 1e9, d2 = 1e9, id = 0, dx = 0, dy = 0;
    jit = jit ?? 0.8;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const ci = cx + i, cj = cy + j, wi = md(ci, n), wj = md(cj, n);
      const qx = (ci + 0.5 + (hash(wi * 7 + seed, wj * 3 + 1) - 0.5) * jit) * g, qy = (cj + 0.5 + (hash(wi * 5 + 2, wj * 11 + seed) - 0.5) * jit) * g;
      const d = Math.hypot(x - qx, y - qy);
      if (d < d1) { d2 = d1; d1 = d; id = wi + wj * n; dx = x - qx; dy = y - qy; } else if (d < d2) d2 = d;
    }
    return { d1, d2, edge: (d2 - d1) / 2, id, dx, dy };
  }
  // every pixel of the tile: fn(wx, wy, X, Y, q) → a colour (q: one canvas pixel in world px, for lines that must not vanish
  // in the 2D look's 0.6 squeeze)
  const each = (B, fn) => { const q = 1 / B.k; B.rect(0, 0, TT, TT, (x, y, X, Y) => fn(x, y, X, Y, q)); };
  const snapDiv = (w) => { const D = [2, 4, 5, 8, 10, 16, 20]; let b = 4; for (const d of D) if (ab(d - w) < ab(b - w)) b = d; return b; };

  // ---------------------------------------------------------------------------------------------- the ramps
  // [light, base, shadow, deep]: period colours (house-interior.md §14: honey wood, cream plaster, brick and rust, sage and
  // moss, faded indigo, mustard, calico). Added to the kit's MAT (never replacing a key that's there)
  const RAMPS = {
    oakBoard: ["#dcac74", "#b8864e", "#8e6234", "#5e3e20"], mapleBoard: ["#f2d6a6", "#dcb680", "#b28a58", "#7c5e3c"],
    cherryBoard: ["#d48a66", "#ae6446", "#80442e", "#542a1c"], walnutBoard: ["#a2724e", "#7c5236", "#583826", "#3a2218"],
    chestnutBoard: ["#c88e5e", "#a26c40", "#7a4e2c", "#50321c"], heartPine: ["#eaa866", "#c88444", "#9c602c", "#6a3e1c"],
    pineWide: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"], scrubbedPine: ["#f6e4c0", "#e2ca98", "#bc9e6c", "#8a6e48"],
    barnBoard: ["#c0b8ae", "#968e86", "#6e6864", "#4a4446"], washBoard: ["#fdf6e8", "#ebe0ca", "#c8b89c", "#98886c"],
    floorPaint: ["#c47c5a", "#9e5c40", "#76402e", "#4e2a20"], floorPaint2: ["#d8b86a", "#b8964a", "#8c7034", "#5e4a24"],
    nailIron: ["#8a8a96", "#5c5c68", "#3e3e4a", "#26262e"],
    stoneFlag: ["#d2cabe", "#aca498", "#867e74", "#5e584e"], stoneFlag2: ["#c8c0a8", "#a49c84", "#7e7862", "#585444"],
    slateStone: ["#8e96a6", "#6c7486", "#505668", "#363a4a"], mortarS: ["#dcd4c8", "#bab2a6", "#968e82", "#6e665c"],
    cobbleStone: ["#c2bab4", "#9c948e", "#78706c", "#524c4a"], riverStone: ["#c8bca8", "#a29682", "#7c7262", "#564e44"],
    riverStone2: ["#a8b0b4", "#868e94", "#666e76", "#484e56"], hearthSlab: ["#bcb8bc", "#98949a", "#747078", "#504c54"],
    brickRed: ["#c87c62", "#a25c46", "#7a4032", "#502a22"], brickBuff: ["#ecd09c", "#cead76", "#a4844e", "#745a36"],
    brickPaint: ["#f0e2c8", "#d8c6a6", "#b09e80", "#80705a"], terracotta: ["#e2966a", "#c47448", "#985434", "#66361e"],
    tileCream: ["#fff6e4", "#efe2c4", "#cdbc98", "#9e8c6c"], tileBlue: ["#a0bade", "#7898c6", "#58749e", "#3e5072"],
    tileRed: ["#d8806a", "#b45e4a", "#884236", "#5a2a24"], tileGreen: ["#a8c89a", "#82a674", "#5e8054", "#405a3a"],
    tileOchre: ["#ecc678", "#d0a456", "#a47c3a", "#705426"], tileBlack: ["#7c7484", "#5a5462", "#423c4a", "#2c2832"],
    earthS: ["#ae8e6c", "#8e7052", "#6c523a", "#4a3828"], strawS: ["#f2d890", "#dcb866", "#b08c44", "#7a602c"],
    gravelS: ["#c6beb2", "#a29a8c", "#7e766a", "#5a544a"], sandS: ["#f0dcb0", "#dcc290", "#b49c6c", "#86704a"],
    mudS: ["#8c6e52", "#6e543e", "#503c2c", "#36281e"], sawdust: ["#fbe8c0", "#efd29c", "#ccaa74", "#9a7c50"],
    carpetRed: ["#c86c5e", "#a24e44", "#7a3632", "#502226"], carpetGreen: ["#90b482", "#6e9462", "#52744a", "#385234"],
    carpetGold: ["#eec46c", "#d2a24c", "#a67c34", "#705222"], carpetBlue: ["#8ea2cc", "#6a80b0", "#4e6088", "#36425e"],
    carpetCream: ["#fbf0d8", "#ead8b6", "#c8b290", "#98846a"], carpetBrown: ["#ae8462", "#8a6446", "#664630", "#442e20"],
    linoS: ["#d2c296", "#b2a274", "#8c7e56", "#625840"], linoGreen: ["#a6b890", "#86986e", "#667852", "#48563a"],
    clothS: ["#ecdcb4", "#d2bc8e", "#aa966a", "#7c6c4c"], oilcloth: ["#f4f0e4", "#e2dccc", "#c0b8a4", "#908878"],
    plasterRough: ["#f8eed6", "#e6d6b2", "#c8b48c", "#9c8866"], whitewashS: ["#fffcf2", "#f2ead8", "#d6cab0", "#a89c84"],
    limewashOchre: ["#f8e2b0", "#ead08c", "#c8aa66", "#9a7e46"], limewashRose: ["#f8dccc", "#e8c0aa", "#c49884", "#946e5e"],
    limewashBlue: ["#dce8ec", "#bcd0d8", "#94acb8", "#6c8492"],
    paperCream: ["#fff6e0", "#f2e4c2", "#d6c49c", "#a89470"], paperRose: ["#f6c8c4", "#e2a4a2", "#bc7c80", "#8a5660"],
    paperSage: ["#d0e0b8", "#a8c08c", "#80986a", "#5a6e4a"], paperBlue: ["#c0d0ec", "#98acd6", "#7086ae", "#4e6080"],
    paperGold: ["#f4d68a", "#deb860", "#b28c40", "#7e622c"], paperRed: ["#d87870", "#b85650", "#8c3c3c", "#5c2628"],
    paperGreen: ["#9cc08c", "#749a66", "#56784c", "#3a5434"], paperBrown: ["#c49a74", "#a07a56", "#7a5a3e", "#523c2a"],
    panelPaint: ["#c4dccc", "#9ebca8", "#789884", "#567060"], battenPaint: ["#d8c8a0", "#bca87c", "#94805a", "#665840"],
    trimPaint: ["#fff8ea", "#ece0c6", "#cab89a", "#9a8a70"], trimWood: ["#c48e5c", "#9e6c40", "#764e2c", "#4e321c"],
    logS: ["#c09468", "#9a704a", "#745034", "#4c3422"], chinking: ["#e8dcc4", "#cec09e", "#a89a7c", "#7a6e58"],
    fieldStone: ["#cac4ca", "#a49ea6", "#7e7882", "#58525c"], ashlarStone: ["#dad0bc", "#b8ae98", "#928a76", "#6a6454"],
    subwayTile: ["#ffffff", "#eef0f0", "#c8d0d4", "#9aa4ac"], majolica: ["#7ab0a4", "#568c82", "#3e6a62", "#284844"],
    stencilRed: ["#d88a74", "#b8664e", "#8c4838", "#5e2e26"], stencilGreen: ["#a2b88a", "#7e9666", "#5e744c", "#405236"],
  };
  // 2D: the same ramps (the 2D look snaps them to flat tones); a few read better a touch lighter at 0.6
  const RAMPS2 = {};

  let K = null;
  function installRamps() {
    const I = V.Interior, k = I && I.kit; if (!k || !k.MAT) return false; K = k;
    for (const [key, r] of Object.entries(RAMPS)) if (!(key in k.MAT)) k.MAT[key] = r;
    if (k.LOOK2 && k.LOOK2.pal) for (const [key, r] of Object.entries(RAMPS)) if (!(key in k.LOOK2.pal)) k.LOOK2.pal[key] = RAMPS2[key] || r;
    return true;
  }

  // ---------------------------------------------------------------------------------------------- shared painters
  // boards: run EW (along x) or NS, w px wide (snapped to a divisor of 80), lengths 40 / 80, staggered random / third /
  // half, nails by the joints, gaps, knots, a worn pale path (wear 0…1), a second wood mixed in (mix 0…1), and a paint over
  // the wood that wears through (paint: a ramp)
  function boards(B, R, p, seed, o) {
    o = o || {};
    const w = snapDiv(p.w ?? 4), ew = (p.run ?? "EW") !== "NS", L = (p.len ?? (w >= 8 ? 80 : 40)) >= 60 ? 80 : 40;
    const stag = p.stagger ?? "random", nails = p.nails ?? 1, wear = p.wear ?? 0, gaps = p.gaps ?? 1, mix = p.mix ?? 0, rows = TT / w;
    const off = (r) => (stag === "half" ? (r % 2) * L / 2 : stag === "third" ? Math.round((r % 3) * L / 3) : fl(hash(r * 3.1 + seed, 7) * L));
    const W0 = R.wood, W2 = R.wood2 || R.wood, PA = o.paint, G = o.grain ?? 1;
    each(B, (x, y, X, Y, q) => {
      const a0 = ew ? x : y, c0 = ew ? y : x, r = fl(c0 / w), rr = md(r, rows), oo = off(rr), s = md(a0 - oo, TT), bi = fl(s / L), al = s - bi * L, ac = c0 - r * w;
      const seedB = rr * 7 + bi * 3 + seed;
      let a = 0.56 + (hash(seedB, 1) - 0.5) * 0.1, grain = 0;
      if (B.three) { const wave = Math.sin(a0 * 0.23 + ac * 1.7 + seedB) + Math.sin(a0 * 0.071 + seedB * 2); if (ab(wave) < 0.16 * G) grain = -0.26; else if (wave > 1.45) grain = 0.24; }
      else if (hash(fl(a0 / 6) + rr * 7, rr + bi) > 0.86 && md(fl(a0), 6) < 4) grain = -0.26;
      a += grain;
      // a knot on some boards
      const kp = hash(seedB, 5) * (L - 10) + 5;
      if (hash(seedB, 9) < 0.35 && w >= 4) { const dk = Math.hypot(al - kp, (ac - w / 2) * 1.6); if (dk < 1.1) a = 0.08; else if (dk < 2.4 && B.three) a -= 0.2; }
      const worn = wear > 0 ? mx(0, pn(x, y, seed * 0.37) + wear - 0.55) : 0;
      if (worn > 0) a += mn(0.28, worn * 0.6) - (grain < 0 ? grain * 0.5 : 0);
      let Rb = mix > 0 && hash(seedB, 13) < mix ? W2 : W0;
      // paint over the boards, worn through where they're walked on
      if (PA && !(worn > 0.38 && hash(fl(x * 0.7), fl(y * 1.3)) < 0.6)) { Rb = PA; a = 0.52 + (hash(seedB, 1) - 0.5) * 0.1 + (grain < 0 && B.three ? -0.08 : 0) + mn(0.2, worn * 0.4); }
      // edges, gaps, butt joints, nails
      if (ac < q) a = mx(a, 0.78);
      if (ac >= w - q) a = gaps ? 0.06 : 0.24;
      if (al < q) a = 0.08;
      else if (nails && B.three && ac >= 1 && ac < w - 1 && (al >= 1.5 && al < 2.5) && (fl(ac) === 1 || fl(ac) === w - 2)) return R.metal ? R.metal[1] : Rb[3];
      return B.tone(Rb, a, X, Y);
    });
  }
  // a block of wood (parquet / herringbone): local along-grain coordinate u (0…len), across v (0…wid)
  function block(B, Rb, u, v, len, wid, X, Y, q, seed) {
    let a = 0.56 + (hash(seed, 3) - 0.5) * 0.12;
    if (B.three) { const wave = Math.sin(u * 0.5 + v * 1.9 + seed) + Math.sin(u * 0.13 + seed * 2.1); if (ab(wave) < 0.18) a -= 0.24; else if (wave > 1.5) a += 0.24; }
    else if (hash(fl(u / 4) + seed, fl(v)) > 0.88) a -= 0.22;
    if (u < q || v < q) a = mx(a, 0.8);
    if (u >= len - q || v >= wid - q) a = 0.1;
    return B.tone(Rb, a, X, Y);
  }
  // stones on a Voronoi (flagstone, cobbles, rubble): cell size g, mortar width mw, roundness (0 flat … 1 domed), moss
  function voronoiStones(B, R, p, seed, o) {
    const g = o.g, mw = o.mortar ?? 1, rnd = o.round ?? 0, moss = p.moss ?? 0, S2 = R.stone2 || R.stone;
    each(B, (x, y, X, Y, q) => {
      const c = vor(x, y, g, seed, o.jit), e = c.edge;
      if (e < mw * 0.5 + q * 0.25) return B.tone(R.mortar, 0.3 + (hash(fl(x), fl(y)) > 0.8 ? 0.15 : 0), X, Y);
      const Rs = o.mix && hash(c.id, seed) < o.mix ? S2 : R.stone;
      let a = 0.48 + hash(c.id, seed + 1) * 0.18;
      if (rnd) a += (-c.dx - c.dy) / g * 0.5 * rnd + (rnd > 0.5 && c.d1 > g * 0.32 ? -0.1 : 0);
      if (e < mw * 0.5 + q * 1.25) a += c.dx + c.dy < 0 ? 0.26 : -0.22;   // the lit upper-left lip, the shaded lower-right one
      if (B.three && hash(fl(x * 0.7) + c.id, fl(y * 0.7)) > 0.93) a -= 0.12;
      if (moss > 0 && e < mw * 0.5 + 2 && pn(x, y, seed) > 0.6 - moss * 0.6 && R.moss) return B.tone(R.moss, 0.45 + (hash(fl(x), fl(y)) > 0.6 ? 0.2 : 0), X, Y);
      return B.tone(Rs, a, X, Y);
    });
  }
  // rectangular units in courses (ashlar, bricks, tiles, slate): unit w × h, offset per course (0…1 of w), joint width
  function courses(B, R, o) {
    const w = o.w, h = o.h, jw = o.joint ?? 1, offF = o.off ?? 0.5, Rm = R.mortar, bevel = o.bevel ?? 0.26;
    each(B, (x, y, X, Y, q) => {
      const r = fl(y / h), off = (offF * w * r) % w, u = md(x - off, w), v = y - r * h, ci = fl(md(x - off, TT) / w), j2 = mx(jw, q) / 2;
      if (u < j2 || u >= w - j2 || v < j2 || v >= h - j2) return Rm ? B.tone(Rm, 0.3, X, Y) : B.tone(o.unit(ci, r), 0.08, X, Y);
      const Ru = o.unit ? o.unit(ci, r) : R.stone;
      let a = 0.56 + (hash(ci + o.seed, r) - 0.5) * (o.vary ?? 0.2) * 0.6;
      if (u < j2 + q || v < j2 + q) a += bevel;
      else if (u >= w - j2 - q || v >= h - j2 - q) a -= bevel * 0.9;
      if (o.tex) a += o.tex(x, y, u, v, ci, r);
      return B.tone(Ru, a, X, Y);
    });
  }
  // the herringbone index (2:1 blocks on an s-px cell grid, period 4 cells): which block a pixel is in, its own coordinates
  function herring(x, y, s) {
    const ix = fl(x / s), iy = fl(y / s), k = md(ix + iy, 4), fx = x - ix * s, fy = y - iy * s;
    if (k === 0) return { horiz: true, u: fx, v: fy, id: ix * 31 + iy };
    if (k === 1) return { horiz: true, u: fx + s, v: fy, id: (ix - 1) * 31 + iy };
    if (k === 2) return { horiz: false, u: fy, v: fx, id: ix * 31 + iy + 999 };
    return { horiz: false, u: fy + s, v: fx, id: ix * 31 + iy - 1 + 999 };
  }
  // a little motif drawn from a pattern of strings: "." empty, "1".."3" region tones (light → dark), "a".."c" region 2 …
  // placed at every (dx, dy) step from (x0, y0) — wallpapers and stencils (period must divide 80)
  function motif(B, rows, x0, y0, dx, dy, cols, half) {
    const h = rows.length, w = rows[0].length;
    for (let ty = 0; ty < TT; ty += dy) for (let tx = 0; tx < TT; tx += dx) {
      const ox = x0 + tx + (half && md(ty / dy, 2) === 1 ? dx / 2 : 0), oy = y0 + ty;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const ch = rows[j][i], c = cols[ch]; if (c) B.rect(ox + i, oy + j, ox + i + 1, oy + j + 1, c); }
    }
  }
  const T3 = (B, R, a) => (x, y, X, Y) => B.tone(R, a, X, Y);   // (a flat-lit fill: the dither where it meets the next tone)

  // ---------------------------------------------------------------------------------------------- the recipes
  const LIST = [];
  const mat = (o) => { LIST.push(Object.assign({ params: {}, presets: {}, choices: {} }, o)); };
  const WOOD_P = { w: 4, run: "EW", stagger: "random", nails: 1, wear: 0, gaps: 1 };
  const WOOD_C = { w: [4, 5, 8, 10], run: ["EW", "NS"], stagger: ["random", "third", "half"], nails: [0, 1], gaps: [0, 1] };
  const woodPresets = { pine: { wood: "#d4a670" }, oak: { wood: "#b8864e" }, walnut: { wood: "#7c5236" }, cherry: { wood: "#ae6446" }, grey: { wood: "#968e86" } };

  // ===== B.1 floors: planks (11)
  const PLANKS = [
    ["fl_pine_wide", "Wide pine boards", "pineWide", { w: 8, stagger: "random" }, 3],
    ["fl_oak", "Oak boards", "oakBoard", { w: 4, stagger: "third" }, 5],
    ["fl_walnut", "Walnut boards", "walnutBoard", { w: 4 }, 7],
    ["fl_maple", "Maple boards", "mapleBoard", { w: 4, nails: 0 }, 9],
    ["fl_cherry", "Cherry boards", "cherryBoard", { w: 5 }, 11],
    ["fl_chestnut", "Chestnut boards", "chestnutBoard", { w: 5 }, 13],
    ["fl_heart_pine", "Heart pine boards", "heartPine", { w: 5, stagger: "half" }, 15],
    ["fl_barn_board", "Barn boards (weathered)", "barnBoard", { w: 8, wear: 0.3, gaps: 1 }, 17],
    ["fl_scrubbed_pine", "Scrubbed pine (bleached)", "scrubbedPine", { w: 5, wear: 0.2 }, 21],
  ];
  for (const [id, label, ramp, p, seed] of PLANKS) mat({ id, label, kind: "floor", fam: "Planks", params: Object.assign({}, WOOD_P, p, { mix: 0 }), choices: WOOD_C, regions: { wood: ramp, wood2: "walnutBoard", metal: "nailIron" }, presets: woodPresets, paint: (B, R, q) => boards(B, R, q, seed, { grain: id === "fl_barn_board" ? 1.6 : 1 }) });
  mat({ id: "fl_painted", label: "Painted boards", kind: "floor", fam: "Planks", params: Object.assign({}, WOOD_P, { w: 5, wear: 0.35 }), choices: WOOD_C, regions: { paint: "floorPaint", wood: "pineWide", metal: "nailIron" },
    presets: { "barn red": { paint: "#9e5c40" }, ochre: { paint: "#b8964a" }, "milk blue": { paint: "#86a4a8" }, "porch grey": { paint: "#8c8c94" }, green: { paint: "#6e9462" } }, paint: (B, R, p) => boards(B, R, p, 25, { paint: R.paint }) });
  mat({ id: "fl_whitewashed", label: "Whitewashed boards", kind: "floor", fam: "Planks", params: Object.assign({}, WOOD_P, { w: 5, wear: 0.2 }), choices: WOOD_C, regions: { paint: "washBoard", wood: "pineWide", metal: "nailIron" },
    presets: { white: { paint: "#ebe0ca" }, cream: { paint: "#efe0bc" } }, paint: (B, R, p) => boards(B, R, p, 27, { paint: R.paint }) });

  // ===== parquet (4)
  mat({ id: "fl_herringbone", label: "Parquet: herringbone", kind: "floor", fam: "Parquet", params: { size: 4 }, choices: { size: [4, 5] }, regions: { wood: "oakBoard", wood2: "walnutBoard" },
    presets: { oak: { wood: "#b8864e", wood2: "#7c5236" }, pale: { wood: "#dcb680", wood2: "#b8864e" } },
    paint: (B, R, p) => { const s = (p.size ?? 4) === 5 ? 5 : 4; each(B, (x, y, X, Y, q) => { const h = herring(x, y, s); return block(B, (h.id & 3) === 0 ? R.wood2 : R.wood, h.u, h.v, s * 2, s, X, Y, q, h.id); }); } });
  mat({ id: "fl_chevron", label: "Parquet: chevron", kind: "floor", fam: "Parquet", params: { size: 4 }, regions: { wood: "oakBoard", wood2: "mapleBoard" }, presets: { oak: { wood: "#b8864e", wood2: "#dcb680" } },
    paint: (B, R) => { const c = 8, h = 4; each(B, (x, y, X, Y, q) => { const col = fl(x / c), side = md(col, 2), lx = x - col * c, t = y + (side ? c - lx : lx), st = fl(t / h); return block(B, md(st, 2) ? R.wood2 : R.wood, side ? lx : c - lx, t - st * h, c + 0.5, h, X, Y, q, st * 7 + col); }); } });
  mat({ id: "fl_basketweave", label: "Parquet: basket weave", kind: "floor", fam: "Parquet", params: { size: 16 }, regions: { wood: "oakBoard", wood2: "walnutBoard" }, presets: { oak: { wood: "#b8864e", wood2: "#7c5236" } },
    paint: (B, R) => { each(B, (x, y, X, Y, q) => { const bx = fl(x / 16), by = fl(y / 16), alt = (bx + by) % 2, lx = x - bx * 16, ly = y - by * 16, i = fl((alt ? lx : ly) / 4); return block(B, i % 2 ? R.wood2 : R.wood, alt ? ly : lx, (alt ? lx : ly) - i * 4, 16, 4, X, Y, q, bx * 13 + by * 7 + i); }); } });
  mat({ id: "fl_square_parquet", label: "Parquet: squares (town)", kind: "floor", fam: "Parquet", params: {}, regions: { wood: "oakBoard", wood2: "walnutBoard" }, presets: { oak: { wood: "#b8864e", wood2: "#7c5236" } },
    paint: (B, R) => { each(B, (x, y, X, Y, q) => { const sx = fl(x / 16), sy = fl(y / 16), lx = x - sx * 16, ly = y - sy * 16, id = sx * 9 + sy; if (lx < 2) return block(B, R.wood2, ly, lx, 16, 2, X, Y, q, id); if (ly < 2) return block(B, R.wood2, lx - 2, ly, 14, 2, X, Y, q, id + 3); const ix = lx - 2, iy = ly - 2, alt = md(sx + sy, 2), i = fl((alt ? ix : iy) / 4.67); return block(B, R.wood, alt ? iy : ix, (alt ? ix : iy) - i * 4.67, 14, 4.67, X, Y, q, id * 3 + i); }); } });

  // ===== stone flags (6)
  const STONE_R = { stone: "stoneFlag", stone2: "stoneFlag2", mortar: "mortarS", moss: "paperGreen" };
  const stonePresets = { grey: { stone: "#aca498" }, sandstone: { stone: "#c8aa7c" }, bluestone: { stone: "#7e8a9a" }, slate: { stone: "#6c7486" } };
  mat({ id: "fl_flagstone", label: "Flagstone (random)", kind: "floor", fam: "Stone flags", params: { size: 16, moss: 0 }, choices: { size: [10, 16, 20] }, regions: STONE_R, presets: stonePresets, paint: (B, R, p) => voronoiStones(B, R, p, 31, { g: [10, 16, 20].includes(p.size) ? p.size : 16, mortar: 1, mix: 0.3 }) });
  mat({ id: "fl_ashlar", label: "Ashlar squares", kind: "floor", fam: "Stone flags", params: { size: 16 }, choices: { size: [8, 16, 20] }, regions: STONE_R, presets: stonePresets,
    paint: (B, R, p) => { const s = [8, 16, 20].includes(p.size) ? p.size : 16; courses(B, R, { w: s, h: s, off: 0, seed: 3, unit: (c, r) => (hash(c, r * 3) < 0.3 ? R.stone2 : R.stone), tex: (x, y) => (B.three && hash(fl(x), fl(y)) > 0.94 ? -0.12 : 0) }); } });
  mat({ id: "fl_slate", label: "Slate", kind: "floor", fam: "Stone flags", params: {}, regions: { stone: "slateStone", mortar: "mortarS" }, presets: { blue: { stone: "#6c7486" }, green: { stone: "#6e7c6c" }, plum: { stone: "#7a6a7a" } },
    paint: (B, R) => courses(B, R, { w: 16, h: 10, off: 0.5, seed: 5, joint: 1, unit: () => R.stone, tex: (x, y) => (B.three ? (md(fl(y * 1.7 + Math.sin(x * 0.3) * 1.2), 3) === 0 ? -0.12 : 0) : 0) }) });
  mat({ id: "fl_cobbles", label: "Cobbles", kind: "floor", fam: "Stone flags", params: { moss: 0 }, regions: { stone: "cobbleStone", stone2: "riverStone", mortar: "earthS", moss: "paperGreen" }, presets: { grey: { stone: "#9c948e" } }, paint: (B, R, p) => voronoiStones(B, R, p, 41, { g: 8, mortar: 1.6, round: 1, mix: 0.25 }) });
  mat({ id: "fl_river_stone", label: "River stone", kind: "floor", fam: "Stone flags", params: { moss: 0 }, regions: { stone: "riverStone", stone2: "riverStone2", mortar: "mortarS", moss: "paperGreen" }, presets: { warm: { stone: "#a29682" } }, paint: (B, R, p) => voronoiStones(B, R, p, 43, { g: 10, mortar: 1.4, round: 0.8, mix: 0.45, jit: 0.9 }) });
  mat({ id: "fl_hearth_slab", label: "Hearth slab", kind: "both", fam: "Stone flags", params: {}, regions: { stone: "hearthSlab", mortar: "mortarS" }, presets: stonePresets,
    paint: (B, R) => courses(B, R, { w: 40, h: 20, off: 0.5, seed: 7, unit: () => R.stone, vary: 0.12, tex: (x, y) => (B.three && hash(fl(x / 2), fl(y / 2)) > 0.9 ? 0.1 : 0) + (pn(x, y, 3) > 0.7 ? -0.18 : 0) }) });

  // ===== brick floors (3)
  const BRICK_R = { stone: "brickRed", mortar: "mortarS" };
  const brickPresets = { red: { stone: "#a25c46" }, buff: { stone: "#cead76" }, "old rose": { stone: "#b07068" } };
  const brickTex = (B, p) => (x, y) => (B.three && hash(fl(x), fl(y)) > 0.92 ? -0.14 : 0) + ((p.wear ?? 0) > 0 ? mx(0, pn(x, y, 5) + p.wear - 0.6) * 0.5 : 0);
  mat({ id: "fl_brick_running", label: "Brick floor: running bond", kind: "floor", fam: "Brick", params: { wear: 0.2 }, regions: BRICK_R, presets: brickPresets, paint: (B, R, p) => courses(B, R, { w: 10, h: 5, off: 0.5, seed: 11, unit: () => R.stone, tex: brickTex(B, p) }) });
  mat({ id: "fl_brick_herringbone", label: "Brick floor: herringbone", kind: "floor", fam: "Brick", params: { wear: 0.2 }, regions: BRICK_R, presets: brickPresets,
    paint: (B, R, p) => { const tx = brickTex(B, p); each(B, (x, y, X, Y, q) => { const h = herring(x, y, 5); const u = h.u, v = h.v; if (u < q * 0.75 || v < q * 0.75) return B.tone(R.mortar, 0.3, X, Y); let a = 0.56 + (hash(h.id, 3) - 0.5) * 0.14 + tx(x, y); if (u < q * 1.75 || v < q * 1.75) a += 0.2; else if (u >= 10 - q || v >= 5 - q) a -= 0.2; return B.tone(R.stone, a, X, Y); }); } });
  mat({ id: "fl_brick_basket", label: "Brick floor: basket weave", kind: "floor", fam: "Brick", params: { wear: 0.2 }, regions: BRICK_R, presets: brickPresets,
    paint: (B, R, p) => { const tx = brickTex(B, p); each(B, (x, y, X, Y, q) => { const bx = fl(x / 10), by = fl(y / 10), alt = (bx + by) % 2, lx = x - bx * 10, ly = y - by * 10, i = fl((alt ? lx : ly) / 5), u = alt ? ly : lx, v = (alt ? lx : ly) - i * 5; if (u < q * 0.75 || v < q * 0.75) return B.tone(R.mortar, 0.3, X, Y); let a = 0.56 + (hash(bx * 7 + by, i) - 0.5) * 0.14 + tx(x, y); if (u < q * 1.75 || v < q * 1.75) a += 0.2; else if (u >= 10 - q || v >= 5 - q) a -= 0.2; return B.tone(R.stone, a, X, Y); }); } });

  // ===== tile (6)
  const glazed = (B, Rr, u, v, s, X, Y, q, id) => { let a = 0.56 + (hash(id, 2) - 0.5) * 0.08; if (u < q * (B.three ? 1.6 : 1) || v < q * (B.three ? 1.6 : 1)) a = 0.8; else if (u >= s - q || v >= s - q) a = 0.28; if (B.three && ab(u - v - s * 0.2) < 0.6 && u > s * 0.3 && u < s * 0.6) a = 0.95; return B.tone(Rr, a, X, Y); };
  mat({ id: "fl_tile_checker", label: "Tile: checkerboard", kind: "floor", fam: "Tile", params: { size: 8 }, choices: { size: [5, 8, 10, 16] }, regions: { ceramic: "tileCream", ceramic2: "tileBlack", mortar: "mortarS" },
    presets: { "black and white": { ceramic: "#efe2c4", ceramic2: "#5a5462" }, "red and cream": { ceramic: "#efe2c4", ceramic2: "#b45e4a" }, "blue and white": { ceramic: "#efe2c4", ceramic2: "#7898c6" } },
    paint: (B, R, p) => { const s = [5, 8, 10, 16].includes(p.size) ? p.size : 8; each(B, (x, y, X, Y, q) => { const i = fl(x / s), j = fl(y / s), u = x - i * s, v = y - j * s; if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y); return glazed(B, (i + j) % 2 ? R.ceramic2 : R.ceramic, u, v, s, X, Y, q, i * 9 + j); }); } });
  mat({ id: "fl_tile_hex", label: "Tile: hexagon", kind: "floor", fam: "Tile", params: {}, regions: { ceramic: "tileCream", ceramic2: "tileBlue", mortar: "mortarS" }, presets: { white: { ceramic: "#efe2c4" }, terracotta: { ceramic: "#c47448" } },
    paint: (B, R) => { each(B, (x, y, X, Y, q) => { let best = 1e9, sec = 1e9, bi = 0, bj = 0, bx = 0, by = 0; const j0 = fl(y / 10); for (let j = j0 - 2; j <= j0 + 2; j++) { const ox = md(j, 2) ? 8 : 0; const i0 = fl((x - ox) / 16); for (let i = i0 - 1; i <= i0 + 1; i++) { const cx = i * 16 + ox + 8, cy = j * 10 + 5, d = Math.hypot(x - cx, (y - cy) * 1.38); if (d < best) { sec = best; best = d; bi = i; bj = j; bx = x - cx; by = y - cy; } else if (d < sec) sec = d; } } const e = (sec - best) / 2; if (e < q * 0.55) return B.tone(R.mortar, 0.4, X, Y); const id = md(bi, 5) * 17 + md(bj, 8); let a = 0.52 + (hash(id, 1) - 0.5) * 0.1; if (e < q * 1.5) a += bx + by < 0 ? 0.28 : -0.24; return B.tone(md(bi * 2 + bj * 3, 5) === 0 ? R.ceramic2 : R.ceramic, a, X, Y); }); } });
  mat({ id: "fl_tile_octagon", label: "Tile: octagon and dot", kind: "floor", fam: "Tile", params: {}, regions: { ceramic: "tileCream", ceramic2: "tileBlack", mortar: "mortarS" }, presets: { classic: { ceramic: "#efe2c4", ceramic2: "#5a5462" }, "red dot": { ceramic: "#efe2c4", ceramic2: "#b45e4a" } },
    paint: (B, R) => { const s = 10, c = 3; each(B, (x, y, X, Y, q) => { const u = md(x, s), v = md(y, s), du = mn(u, s - u), dv = mn(v, s - v); if (du + dv < c) { if (du + dv < c - q * 0.8) return B.tone(R.ceramic2, 0.5 + (u < s / 2 && v < s / 2 ? 0 : 0.1), X, Y); return B.tone(R.mortar, 0.4, X, Y); } if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y); return glazed(B, R.ceramic, u, v, s, X, Y, q, fl(x / s) * 9 + fl(y / s)); }); } });
  mat({ id: "fl_terracotta", label: "Terracotta squares", kind: "floor", fam: "Tile", params: { size: 10, wear: 0.2 }, choices: { size: [8, 10, 16, 20] }, regions: { ceramic: "terracotta", mortar: "mortarS" }, presets: { terracotta: { ceramic: "#c47448" }, "pale clay": { ceramic: "#d8a070" }, "dark clay": { ceramic: "#985434" } },
    paint: (B, R, p) => { const s = [8, 10, 16, 20].includes(p.size) ? p.size : 10; courses(B, R, { w: s, h: s, off: 0, seed: 13, vary: 0.34, unit: () => R.ceramic, tex: (x, y) => (B.three && hash(fl(x), fl(y)) > 0.93 ? -0.16 : 0) + ((p.wear ?? 0) > 0 ? mx(0, pn(x, y, 9) + p.wear - 0.6) * 0.5 : 0) }); } });
  mat({ id: "fl_tile_encaustic", label: "Tile: encaustic (Victorian, town)", kind: "floor", fam: "Tile", params: {}, regions: { ceramic: "tileOchre", ceramic2: "tileRed", ceramic3: "tileBlack", mortar: "mortarS" }, presets: { classic: { ceramic: "#d0a456", ceramic2: "#b45e4a", ceramic3: "#5a5462" }, "blue": { ceramic: "#efe2c4", ceramic2: "#7898c6", ceramic3: "#58749e" } },
    paint: (B, R) => { each(B, (x, y, X, Y, q) => { const s = 16, u = md(x, s), v = md(y, s); if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.35, X, Y); const cx = u - 8, cy = v - 8, r = Math.hypot(cx, cy), ang = Math.atan2(cy, cx); let Rr = R.ceramic, a = 0.52; const petal = r < 3 + 3.2 * ab(Math.cos(ang * 2)); if (r < 2) Rr = R.ceramic3; else if (petal) { Rr = R.ceramic2; a = 0.5 + (r < 3.5 ? 0.15 : 0); } else if (mn(u, v, s - u, s - v) < 2.2) Rr = R.ceramic3; else if (ab(ab(cx) - ab(cy)) < 0.8 && r > 7) Rr = R.ceramic2; return B.tone(Rr, a + (u < q * 1.5 || v < q * 1.5 ? 0.22 : 0), X, Y); }); } });
  mat({ id: "fl_tile_glazed", label: "Tile: plain glazed", kind: "both", fam: "Tile", params: { size: 8 }, choices: { size: [5, 8, 10, 16] }, regions: { ceramic: "tileGreen", mortar: "mortarS" }, presets: { green: { ceramic: "#82a674" }, blue: { ceramic: "#7898c6" }, cream: { ceramic: "#efe2c4" }, ochre: { ceramic: "#d0a456" } },
    paint: (B, R, p) => { const s = [5, 8, 10, 16].includes(p.size) ? p.size : 8; each(B, (x, y, X, Y, q) => { const i = fl(x / s), j = fl(y / s), u = x - i * s, v = y - j * s; if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y); return glazed(B, R.ceramic, u, v, s, X, Y, q, i * 9 + j); }); } });
  mat({ id: "fl_linoleum", label: "Linoleum (printed)", kind: "floor", fam: "Tile", params: {}, regions: { paint: "linoS", paint2: "carpetRed", detail: "tileCream" }, presets: { tan: { paint: "#b2a274", paint2: "#a24e44" }, green: { paint: "#86986e", paint2: "#4e6088" } },
    paint: (B, R) => { each(B, (x, y, X, Y, q) => { const u = md(x, 10), v = md(y, 10), d = ab(u - 5) + ab(v - 5); let Rr = R.paint, a = 0.5 + (B.three && md(fl(x) + fl(y), 4) === 0 ? 0.06 : 0); if (d < mx(1.5, q * 0.9)) { Rr = R.detail; a = 0.55; } else if (ab(d - 4) < mx(0.55, q * 0.55)) { Rr = R.paint2; a = 0.5; } if (B.three && pn(x, y, 2) > 0.85) a += 0.2; return B.tone(Rr, a, X, Y); }); } });

  // ===== earth and rough (7)
  const earthy = (B, R, p, seed, o) => each(B, (x, y, X, Y) => {
    const n = Math.sin(x * 0.24 + y * 0.31 + seed) * 0.5 + pn(x, y, seed) * 0.6, rough = p.rough ?? 0.5;
    let a = 0.56 + n * 0.07 * (0.5 + rough);
    if (B.three && hash(md(fl(x), TT), md(fl(y), TT)) > 0.94 - rough * 0.04) a += 0.15;
    if ((p.pebbles ?? 0) > 0) { const c = vor(x, y, 8, seed, 0.9); if (c.d1 < 1.1 && hash(c.id, seed) < p.pebbles) return B.tone(R.detail || R.earth, c.dx + c.dy < 0 ? 0.8 : 0.45, X, Y); }
    if (o && o.speck) { const sp = o.speck(x, y, X, Y); if (sp) return sp; }
    if ((p.puddles ?? 0) > 0 && pn(x * 0.5, y * 0.5, seed + 3) > 1 - p.puddles) return B.tone(R.earth, 0.12 + (B.three && md(fl(x) - fl(y), 7) === 0 ? 0.5 : 0), X, Y);
    return B.tone(R.earth, a, X, Y);
  });
  const strands = (B, R, x, y, X, Y, dens, seed) => { const c = vor(x, y, 5, seed, 1); const ang = hash(c.id, seed) * Math.PI, l = c.dx * Math.cos(ang) + c.dy * Math.sin(ang), w = -c.dx * Math.sin(ang) + c.dy * Math.cos(ang); if (hash(c.id, seed + 1) < dens && ab(w) < 0.55 && ab(l) < 3.2) return B.tone(R.detail, l < 0 ? 0.75 : 0.5, X, Y); return null; };
  mat({ id: "fl_earth_packed", label: "Packed earth", kind: "floor", fam: "Earth", params: { rough: 0.5, pebbles: 0.3, puddles: 0 }, regions: { earth: "earthS", detail: "gravelS" }, presets: { brown: { earth: "#8e7052" }, clay: { earth: "#a0704e" }, grey: { earth: "#8a847a" } }, paint: (B, R, p) => earthy(B, R, p, 3) });
  mat({ id: "fl_earth_straw", label: "Earth with straw", kind: "floor", fam: "Earth", params: { rough: 0.5, pebbles: 0.1 }, regions: { earth: "earthS", detail: "strawS" }, presets: { brown: { earth: "#8e7052" } }, paint: (B, R, p) => earthy(B, R, p, 5, { speck: (x, y, X, Y) => strands(B, R, x, y, X, Y, 0.45, 5) }) });
  mat({ id: "fl_gravel", label: "Gravel", kind: "floor", fam: "Earth", params: {}, regions: { earth: "gravelS", detail: "cobbleStone" }, presets: { grey: { earth: "#a29a8c" }, buff: { earth: "#b8a888" } },
    paint: (B, R) => each(B, (x, y, X, Y, q) => { const c = vor(x, y, 5, 7, 0.95); if (c.edge < 0.45) return B.tone(R.earth, 0.12, X, Y); const Rr = hash(c.id, 4) < 0.35 ? R.detail : R.earth; return B.tone(Rr, 0.5 + (hash(c.id, 2) - 0.5) * 0.3 + (c.dx + c.dy < -0.8 ? 0.25 : c.dx + c.dy > 1 ? -0.2 : 0), X, Y); }) });
  mat({ id: "fl_sawdust", label: "Sawdust-strewn boards", kind: "floor", fam: "Earth", params: Object.assign({}, WOOD_P, { w: 5, wear: 0.3 }), choices: WOOD_C, regions: { wood: "pineWide", metal: "nailIron", detail: "sawdust" }, presets: { pine: { wood: "#d4a670" } },
    paint: (B, R, p) => { boards(B, R, p, 29); B.rect(0, 0, TT, TT, (x, y, X, Y) => { const n = pn(x, y, 4); return hash(fl(x * 1.1), fl(y * 1.3)) > 0.95 - mx(0, n) * 0.25 ? B.tone(R.detail, hash(fl(x), fl(y)) > 0.5 ? 0.8 : 0.5, X, Y) : B.get(X, Y); }); } });
  mat({ id: "fl_mud", label: "Mud (wet)", kind: "floor", fam: "Earth", params: { rough: 0.8, pebbles: 0.15, puddles: 0.35 }, regions: { earth: "mudS", detail: "gravelS" }, presets: { brown: { earth: "#6e543e" } }, paint: (B, R, p) => earthy(B, R, p, 9) });
  mat({ id: "fl_sand", label: "Sand", kind: "floor", fam: "Earth", params: {}, regions: { earth: "sandS" }, presets: { sand: { earth: "#dcc290" } },
    paint: (B, R) => each(B, (x, y, X, Y) => { const rip = Math.sin((x * 0.25 + y + pn(x, y, 3) * 6) * TAU / 10); let a = 0.5 + rip * 0.12 + (B.three && hash(fl(x), fl(y)) > 0.85 ? 0.12 : 0); return B.tone(R.earth, a, X, Y); }) });
  mat({ id: "fl_hay_barn", label: "Hay-strewn barn floor", kind: "floor", fam: "Earth", params: { rough: 0.6, pebbles: 0 }, regions: { earth: "earthS", detail: "strawS" }, presets: { brown: { earth: "#8e7052" } }, paint: (B, R, p) => earthy(B, R, p, 13, { speck: (x, y, X, Y) => strands(B, R, x, y, X, Y, 0.85, 13) || strands(B, R, x + 2.5, y + 1.5, X, Y, 0.6, 17) }) });

  // ===== carpet, wall to wall (4)
  const weave = (B, x, y) => (B.three ? ((fl(x) + fl(y)) % 2 ? 0.05 : -0.04) : 0);
  mat({ id: "fl_carpet_broadloom", label: "Carpet: plain broadloom", kind: "floor", fam: "Carpet", params: {}, regions: { fabric: "carpetRed" }, presets: { red: { fabric: "#a24e44" }, green: { fabric: "#6e9462" }, blue: { fabric: "#6a80b0" }, gold: { fabric: "#d2a24c" } },
    paint: (B, R) => each(B, (x, y, X, Y) => B.tone(R.fabric, 0.56 + weave(B, x, y) + pn(x, y, 1) * 0.06, X, Y)) });
  mat({ id: "fl_carpet_brussels", label: "Carpet: Brussels floral", kind: "floor", fam: "Carpet", params: {}, regions: { fabric: "carpetRed", fabric2: "carpetGreen", trim: "carpetGold" }, presets: { red: { fabric: "#a24e44" }, green: { fabric: "#52744a", fabric2: "#a24e44" }, blue: { fabric: "#4e6088" } },
    paint: (B, R) => each(B, (x, y, X, Y) => { const u = md(x, 20) - 10, v = md(y, 20) - 10, u2 = md(x + 10, 20) - 10, v2 = md(y + 10, 20) - 10, r = Math.hypot(u, v), ang = Math.atan2(v, u), r2 = Math.hypot(u2, v2);
      if (r < 1.5) return B.tone(R.trim, 0.7, X, Y); if (r < 4 + 1.4 * Math.cos(ang * 5)) return B.tone(R.trim, r < 3 ? 0.55 : 0.35, X, Y);
      if (r2 < 3.5 && ab(Math.sin(Math.atan2(v2, u2) * 2)) > 0.55) return B.tone(R.fabric2, 0.5 + (r2 < 2 ? 0.2 : 0), X, Y);
      if (r < 7 && ab(Math.sin(ang * 4 + r)) < 0.25) return B.tone(R.fabric2, 0.45, X, Y);
      return B.tone(R.fabric, 0.56 + weave(B, x, y), X, Y); }) });
  mat({ id: "fl_carpet_ingrain", label: "Carpet: ingrain stripe", kind: "floor", fam: "Carpet", params: { run: "NS" }, choices: { run: ["EW", "NS"] }, regions: { fabric: "carpetGreen", fabric2: "carpetCream", trim: "carpetRed" }, presets: { green: { fabric: "#6e9462" }, red: { fabric: "#a24e44", trim: "#52744a" } },
    paint: (B, R, p) => each(B, (x, y, X, Y) => { const a0 = p.run === "EW" ? y : x, b0 = p.run === "EW" ? x : y, s = md(a0, 20); let Rr = R.fabric, a = 0.56 + weave(B, x, y);
      if (s < 2 || (s >= 9 && s < 11)) { Rr = R.trim; } else if (s < 4 || (s >= 7 && s < 9 && md(fl(b0 / 2), 2) === 0)) Rr = R.fabric2; else if (s >= 13 && s < 18 && ab(md(b0, 6) - 3) + ab(s - 15.5) < 2) { Rr = R.fabric2; a = 0.45; }
      return B.tone(Rr, a, X, Y); }) });
  mat({ id: "fl_carpet_rag", label: "Carpet: rag strips", kind: "floor", fam: "Carpet", params: { run: "NS" }, choices: { run: ["EW", "NS"] }, regions: { fabric: "carpetRed", fabric2: "carpetBlue", fabric3: "carpetCream", trim: "carpetBrown" }, presets: { harvest: { fabric: "#a24e44", fabric2: "#d2a24c" }, blue: { fabric: "#6a80b0", fabric2: "#ead8b6" } },
    paint: (B, R, p) => each(B, (x, y, X, Y, q) => { const a0 = p.run === "EW" ? y : x, b0 = p.run === "EW" ? x : y, strip = fl(a0 / 16), s = a0 - strip * 16; if (s < q) return B.tone(R.trim, 0.2, X, Y); const row = fl(b0 / 2.2), pick = hash(row + strip * 37, 3), Rr = pick < 0.35 ? R.fabric : pick < 0.6 ? R.fabric2 : pick < 0.85 ? R.fabric3 : R.trim; return B.tone(Rr, 0.5 + ((fl(a0) + row) % 2 ? 0.08 : -0.06) + (s < q * 2 ? 0.2 : 0), X, Y); }) });

  // ===== floorcloth (2)
  mat({ id: "fl_floorcloth", label: "Painted floorcloth (diamonds)", kind: "floor", fam: "Floorcloth", params: { size: 16 }, choices: { size: [10, 16, 20] }, regions: { paint: "clothS", paint2: "tileBlack", detail: "tileRed" }, presets: { "black and cream": { paint: "#d2bc8e", paint2: "#5a5462" }, "green and ochre": { paint: "#d0a456", paint2: "#52744a" } },
    paint: (B, R, p) => { const s = [10, 16, 20].includes(p.size) ? p.size : 16; each(B, (x, y, X, Y, q) => { const u = md(x, s) - s / 2, v = md(y, s) - s / 2, d = ab(u) + ab(v); let Rr = d < s / 2 ? R.paint2 : R.paint, a = 0.5; if (d < 1.6) Rr = R.detail; else if (ab(d - s / 2) < q * 0.6) { Rr = R.paint2; a = 0.2; } if (B.three && hash(fl(x / 3), fl(y / 3)) > 0.93) a += 0.12; return B.tone(Rr, a, X, Y); }); } });
  mat({ id: "fl_oilcloth", label: "Oilcloth (sprigs)", kind: "floor", fam: "Floorcloth", params: {}, regions: { paint: "oilcloth", paint2: "tileRed", detail: "paperGreen" }, presets: { cream: { paint: "#e2dccc" } },
    paint: (B, R) => { each(B, (x, y, X, Y) => B.tone(R.paint, 0.5 + (B.three && md(fl(x) - fl(y), 9) === 0 && pn(x, y, 4) > 0.3 ? 0.3 : 0), X, Y)); motif(B, ["..a..", ".aba.", "..a..", "..c..", ".c.c."], 2, 3, 10, 10, { a: R.paint2[1], b: R.paint2[0], c: R.detail[2] }, true); } });

  // ===== B.2 walls: plaster (5)
  const plasterish = (B, R, p, seed, o) => each(B, (x, y, X, Y) => {
    const t = TAU / TT, tex = p.texture ?? 0.4, n = Math.sin(x * t * 9 + y * 1.7 + seed) + Math.sin(x * t * 3 - y * 0.53) * 1.3 + pn(x, y, seed) * tex * 0.8;
    let a = o.base ?? 0.56;
    if (B.three) { if (n > 1.85 - tex * 0.25) a += 0.26; else if (n < -1.95 + tex * 0.25) a -= 0.28; if (hash(md(fl(x), TT), fl(y)) > 0.99 - tex * 0.02) a -= 0.3; } else if (hash(fl(x / 3) % 27, fl(y / 3)) > 0.965 - tex * 0.03) a -= 0.2;
    if (o.streak && B.three && md(fl(x + Math.sin(y * 0.4) * 1.5), 7) === 0 && pn(x, y, seed + 2) > 0) a += 0.12;
    if ((p.stains ?? 0) > 0 && pn(x * 0.6, y * 0.4, seed + 5) > 1.1 - p.stains * 0.6) a -= 0.2;
    if (o.crack) { const c = o.crack(x, y); if (c) a = c; }
    return B.tone(R.plaster, a, X, Y);
  });
  const PLASTER_P = { plaster: "#e6d6b2", cream: "#f2e4c2", "pale blue": "#bcd0d8", "pale rose": "#e8c0aa", ochre: "#ead08c" };
  const presP = (key) => Object.fromEntries(Object.entries(PLASTER_P).map(([n, c]) => [n, { [key]: c }]));
  mat({ id: "wl_plaster_smooth", label: "Smooth plaster", kind: "wall", fam: "Plaster", params: { texture: 0.2, stains: 0 }, regions: { plaster: "plaster" }, presets: presP("plaster"), paint: (B, R, p) => plasterish(B, R, p, 1, {}) });
  mat({ id: "wl_plaster_rough", label: "Rough lime plaster", kind: "wall", fam: "Plaster", params: { texture: 0.8, stains: 0.1 }, regions: { plaster: "plasterRough" }, presets: presP("plaster"), paint: (B, R, p) => plasterish(B, R, p, 3, { base: 0.54 }) });
  mat({ id: "wl_whitewash", label: "Whitewash (brushed)", kind: "both", fam: "Plaster", params: { texture: 0.4, stains: 0 }, regions: { plaster: "whitewashS" }, presets: presP("plaster"), paint: (B, R, p) => plasterish(B, R, p, 5, { base: 0.62, streak: true }) });
  mat({ id: "wl_limewash", label: "Limewash, tinted", kind: "wall", fam: "Plaster", params: { texture: 0.5, stains: 0 }, regions: { plaster: "limewashOchre" }, presets: presP("plaster"), paint: (B, R, p) => plasterish(B, R, p, 7, { base: 0.55, streak: true }) });
  const CRACKS = [[[12, 6], [15, 12], [14, 18], [18, 26]], [[52, 40], [55, 47], [53, 52]], [[64, 8], [61, 15], [66, 20], [64, 27], [69, 33]], [[30, 58], [34, 62], [33, 69]]];
  const crackAt = (x, y) => { for (const c of CRACKS) for (let i = 0; i + 1 < c.length; i++) { const [ax, ay] = c[i], [bx, by] = c[i + 1], t = mx(0, mn(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))), d = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)); if (d < 0.6) return 0.08; if (d < 1.3 && x < ax + t * (bx - ax)) return 0.3; } return 0; };
  mat({ id: "wl_plaster_cracked", label: "Cracked old plaster", kind: "wall", fam: "Plaster", params: { texture: 0.6, stains: 0.35 }, regions: { plaster: "plasterRough", stone: "earthS" }, presets: presP("plaster"),
    paint: (B, R, p) => { plasterish(B, R, p, 9, { base: 0.54, crack: crackAt }); B.rect(0, 0, TT, TT, (x, y, X, Y) => { const d = Math.hypot((x - 44) / 7, (y - 20) / 4.5) + pn(x, y, 2) * 0.25; if (d < 1) return B.tone(R.stone, 0.4 + (B.three && md(fl(y), 3) === 0 ? 0.2 : 0) - (d > 0.8 ? 0.2 : 0), X, Y); if (d < 1.15) return B.tone(R.plaster, 0.2, X, Y); return B.get(X, Y); }); } });

  // ===== wallpaper (10)
  const paper = (B, R, a) => each(B, (x, y, X, Y) => B.tone(R.paper, (a ?? 0.58) + (B.three && md(fl(x) + fl(y) * 3, 11) === 0 ? 0.04 : 0), X, Y));
  const WP_P = { cream: { paper: "#f2e4c2" }, rose: { paper: "#e2a4a2", paper2: "#f2e4c2" }, sage: { paper: "#a8c08c", paper2: "#fff6e0" }, blue: { paper: "#98acd6", paper2: "#fff6e0" }, gold: { paper: "#deb860", paper2: "#7a5a3e" } };
  const wp = (id, label, regions, paint, params) => mat({ id, label, kind: "wall", fam: "Wallpaper", params: Object.assign({}, params), regions, presets: WP_P, paint });
  wp("wl_paper_stripe", "Wallpaper: stripe", { paper: "paperCream", paper2: "paperRose", paper3: "paperSage" }, (B, R, p) => { const w = [4, 5, 8, 10].includes(p.w) ? p.w : 8; paper(B, R); B.rect(0, 0, TT, TT, (x, y, X, Y) => { const s = md(x, w * 2); if (s < w * 0.45) return B.tone(R.paper2, 0.52 + (s < 1 && B.three ? 0.15 : 0), X, Y); if (ab(s - w * 1.2) < 0.5) return B.tone(R.paper3, 0.5, X, Y); return B.get(X, Y); }); }, { w: 8 });
  wp("wl_paper_sprig", "Wallpaper: floral sprig", { paper: "paperCream", paper2: "paperRose", paper3: "paperSage" }, (B, R) => { paper(B, R); motif(B, ["..1..", ".121.", "..1..", "..a..", ".a.a.", "..a.."], 3, 3, 16, 10, { 1: R.paper2[1], 2: R.paper2[0], a: R.paper3[2] }, true); });
  wp("wl_paper_damask", "Wallpaper: damask", { paper: "paperRed", paper2: "paperGold" }, (B, R) => each(B, (x, y, X, Y) => { const u = md(x, 20) - 10, v = md(y, 40) - 20, au = ab(u), shape = (au < 6 - ab(v) * 0.3 && ab(v) < 16 && Math.sin(v * 0.8 + au * 0.9) > -0.2) || (ab(v) < 2 && au < 9) || Math.hypot(au - 4, v + 12) < 2 || Math.hypot(au - 5, v - 10) < 2.2; return shape ? B.tone(R.paper2, 0.5 + (B.three && md(fl(x) + fl(y), 3) === 0 ? 0.12 : 0) - (au > 4.5 ? 0.12 : 0), X, Y) : B.tone(R.paper, 0.55 + (B.three && md(fl(x) - fl(y), 2) === 0 ? 0.04 : 0), X, Y); }));
  wp("wl_paper_trellis", "Wallpaper: trellis", { paper: "paperCream", paper2: "paperSage", paper3: "paperRose" }, (B, R) => { paper(B, R); B.rect(0, 0, TT, TT, (x, y, X, Y, u, v) => { const a = md(x + y, 10), b = md(x - y, 10); if (a < 1 || b < 1) return B.tone(R.paper2, a < 1 && b < 1 ? 0.3 : 0.5, X, Y); return B.get(X, Y); }); motif(B, [".a.", "a1a", ".a."], 4, 4, 10, 10, { a: R.paper2[1], 1: R.paper3[1] }); });
  wp("wl_paper_toile", "Wallpaper: toile", { paper: "paperCream", paper2: "paperBlue" }, (B, R) => { paper(B, R, 0.62); motif(B, ["....222.......", "...22222......", "....222....1..", ".....2....111.", ".....2...11111", "..1.......1.1.", ".111......1.1.", "11111.........", ".1.1..2.2.....", ".1.1...2......"], 2, 4, 20, 20, { 1: R.paper2[2], 2: R.paper2[1] }, true); });
  wp("wl_paper_dots", "Wallpaper: calico dots", { paper: "paperRose", paper2: "paperCream" }, (B, R) => { paper(B, R, 0.52); motif(B, ["11", "12"], 1, 1, 5, 5, { 1: R.paper2[1], 2: R.paper2[2] }, true); });
  wp("wl_paper_check", "Wallpaper: check", { paper: "paperCream", paper2: "paperBlue" }, (B, R) => each(B, (x, y, X, Y) => { const a = md(x, 8) < 3, b = md(y, 8) < 3; return a && b ? B.tone(R.paper2, 0.4, X, Y) : a || b ? B.tone(R.paper2, 0.68, X, Y) : B.tone(R.paper, 0.58, X, Y); }));
  wp("wl_paper_ivy", "Wallpaper: ivy", { paper: "paperCream", paper2: "paperGreen" }, (B, R) => { paper(B, R); B.rect(0, 0, TT, TT, (x, y, X, Y) => { const s = md(x, 20), c = 10 + Math.sin(y * TAU / 40) * 4; if (ab(s - c) < 0.6) return B.tone(R.paper2, 0.3, X, Y); const lf = md(y, 10), side = md(fl(y / 10), 2) ? 1 : -1, lx = s - c - side * 2.5, ly = lf - 5; if (Math.hypot(lx * 1.2, ly) < 2.2 && ab(lx) < 3) return B.tone(R.paper2, ly < 0 ? 0.6 : 0.45, X, Y); return B.get(X, Y); }); });
  wp("wl_paper_rosebud", "Wallpaper: rosebud", { paper: "paperCream", paper2: "paperRose", paper3: "paperSage" }, (B, R) => { paper(B, R); motif(B, [".12.", "1221", ".11.", ".a..", "a.a."], 3, 2, 10, 8, { 1: R.paper2[1], 2: R.paper2[2], a: R.paper3[1] }, true); });
  wp("wl_paper_diamond", "Wallpaper: small diamond", { paper: "paperBlue", paper2: "paperCream" }, (B, R) => each(B, (x, y, X, Y) => { const u = md(x, 8) - 4, v = md(y, 8) - 4, d = ab(u) + ab(v); return d < 1.2 ? B.tone(R.paper2, 0.55, X, Y) : ab(d - 3.8) < 0.5 ? B.tone(R.paper, 0.32, X, Y) : B.tone(R.paper, 0.56, X, Y); }));

  // ===== wood panelling (7)
  const WOODW_P = { natural: { wood: "#a87344" }, pine: { wood: "#d4a670" }, "painted sage": { wood: "#9ebca8" }, "painted cream": { wood: "#ece0c6" }, "barn red": { wood: "#9e5c40" } };
  const vboards = (B, R, w, o) => each(B, (x, y, X, Y, q) => { const i = fl(x / w), u = x - i * w; let a = 0.56 + (hash(i, o.seed) - 0.5) * 0.1; if (B.three) { const wave = Math.sin(y * 0.23 + u * 1.7 + i) + Math.sin(y * 0.071 + i * 2); if (ab(wave) < 0.16) a -= 0.24; else if (wave > 1.45) a += 0.24; } else if (hash(fl(y / 6) + i * 7, i) > 0.87 && md(fl(y), 6) < 4) a -= 0.24; if (u < q) a = mx(a, 0.8); if (u >= w - q) a = o.gap ?? 0.12; if (o.bead && ab(u - o.bead) < q * 0.6) a = 0.2; if (o.bead && ab(u - o.bead - q) < q * 0.6) a = 0.85; return B.tone(R.wood, a, X, Y); });
  mat({ id: "wl_board_batten", label: "Board and batten", kind: "wall", fam: "Wood panelling", params: { w: 16 }, choices: { w: [10, 16, 20] }, regions: { wood: "battenPaint", trim: "battenPaint" }, presets: WOODW_P,
    paint: (B, R, p) => { const w = [10, 16, 20].includes(p.w) ? p.w : 16; vboards(B, R, w, { seed: 3, gap: 0.2 }); B.rect(0, 0, TT, TT, (x, y, X, Y, u, v) => { const s = md(x + 1.5, w); if (s < 3) return B.tone(R.trim, s < 1 ? 0.85 : s < 2 ? 0.55 : 0.18, X, Y); if (s < 4) return B.tone(R.wood, 0.1, X, Y); return B.get(X, Y); }); } });
  mat({ id: "wl_shiplap", label: "Shiplap (horizontal)", kind: "wall", fam: "Wood panelling", params: { w: 8 }, choices: { w: [5, 8, 10] }, regions: { wood: "trimPaint" }, presets: WOODW_P,
    paint: (B, R, p) => { const w = [5, 8, 10].includes(p.w) ? p.w : 8; each(B, (x, y, X, Y, q) => { const r = fl(y / w), v = y - r * w; let a = 0.58 + (hash(r, 3) - 0.5) * 0.08 + (B.three && Math.sin(x * 0.2 + r * 3) > 0.96 ? -0.26 : 0); if (v < q) a = 0.06; else if (v < q * 2) a = 0.28; else if (v >= w - q) a = 0.82; return B.tone(R.wood, a, X, Y); }); } });
  mat({ id: "wl_beadboard", label: "Beadboard", kind: "wall", fam: "Wood panelling", params: { w: 5 }, choices: { w: [4, 5, 8] }, regions: { wood: "pineWide" }, presets: WOODW_P, paint: (B, R, p) => vboards(B, R, [4, 5, 8].includes(p.w) ? p.w : 5, { seed: 5, gap: 0.14, bead: ([4, 5, 8].includes(p.w) ? p.w : 5) / 2 }) });
  mat({ id: "wl_tongue_groove", label: "Tongue and groove", kind: "wall", fam: "Wood panelling", params: { w: 8, run: "NS" }, choices: { w: [5, 8, 10], run: ["EW", "NS"] }, regions: { wood: "oakBoard" }, presets: WOODW_P,
    paint: (B, R, p) => { const w = [5, 8, 10].includes(p.w) ? p.w : 8; if (p.run === "EW") each(B, (x, y, X, Y, q) => { const r = fl(y / w), v = y - r * w; let a = 0.56 + (hash(r, 5) - 0.5) * 0.1 + (B.three && ab(Math.sin(x * 0.23 + v * 1.7 + r) + Math.sin(x * 0.07 + r * 2)) < 0.15 ? -0.22 : 0); if (v < q) a = 0.82; else if (v >= w - q) a = 0.1; else if (v >= w - q * 2) a = 0.3; return B.tone(R.wood, a, X, Y); }); else vboards(B, R, w, { seed: 7, gap: 0.1 }); } });
  mat({ id: "wl_panel_flat", label: "Flat panels", kind: "wall", fam: "Wood panelling", params: {}, regions: { wood: "panelPaint", trim: "panelPaint" }, presets: WOODW_P,
    paint: (B, R) => each(B, (x, y, X, Y, q) => { const u = md(x, 20), v = md(y, 40); if (u < 3 || v < 4) { let a = 0.56; if (u < q || v < q) a = 0.84; return B.tone(R.trim, a, X, Y); } if (u < 3 + q || v < 4 + q) return B.tone(R.wood, 0.18, X, Y); if (u >= 20 - q || v >= 40 - q) return B.tone(R.wood, 0.82, X, Y); return B.tone(R.wood, 0.5 + (B.three && hash(fl(x / 3), fl(y)) > 0.95 ? 0.08 : 0), X, Y); }) });
  mat({ id: "wl_panel_raised", label: "Raised panels", kind: "wall", fam: "Wood panelling", params: {}, regions: { wood: "walnutBoard", trim: "walnutBoard" }, presets: WOODW_P,
    paint: (B, R) => each(B, (x, y, X, Y, q) => { const u = md(x, 20), v = md(y, 40); if (u < 3 || v < 4) { let a = 0.52 + (B.three && Math.sin(y * 0.3 + x) > 0.95 ? -0.15 : 0); if (u < q || v < q) a = 0.82; return B.tone(R.trim, a, X, Y); } const iu = u - 3, iv = v - 4, W = 17, H = 36, e = mn(iu, iv, W - iu, H - iv); if (e < q) return B.tone(R.wood, iu < q || iv < q ? 0.15 : 0.85, X, Y); if (e < 3) { const lit = (iu < 3 && iu <= iv && iu <= H - iv) || (iv < 3 && iv < iu && iv < W - iu); const dark = (W - iu < 3 && W - iu <= iv && W - iu <= H - iv) || (H - iv < 3); return B.tone(R.wood, lit ? 0.8 : dark ? 0.22 : 0.5, X, Y); } return B.tone(R.wood, 0.55 + (B.three && ab(Math.sin(y * 0.25 + iu) + Math.sin(y * 0.07)) < 0.14 ? -0.2 : 0), X, Y); }) });
  mat({ id: "wl_hewn_planks", label: "Hewn planks", kind: "wall", fam: "Wood panelling", params: {}, regions: { wood: "logS" }, presets: WOODW_P,
    paint: (B, R) => each(B, (x, y, X, Y, q) => { const r = fl(y / 10), v = y - r * 10, adze = Math.sin(x * 0.9 + r * 4 + Math.sin(x * 0.13) * 3); let a = 0.56 + (hash(r, 2) - 0.5) * 0.12 + (B.three ? (adze > 0.85 ? 0.16 : adze < -0.9 ? -0.14 : 0) : 0); if (v < q) a = 0.8; if (v >= 10 - q * 1.5) a = 0.1; if (md(x + r * 23, 80) < q) a = 0.08; return B.tone(R.wood, a, X, Y); }) });

  // ===== log (2), stone (4), brick (4), timber frame (2), tile wainscot (2), stencils (3), slope (1)
  mat({ id: "wl_log_round", label: "Round logs with chinking", kind: "wall", fam: "Log", params: {}, regions: { wood: "logS", mortar: "chinking" }, presets: { pine: { wood: "#9a704a" }, grey: { wood: "#8e867c" } },
    paint: (B, R) => each(B, (x, y, X, Y, q) => { const v = md(y, 10); if (v >= 8) return B.tone(R.mortar, 0.45 + (B.three && hash(fl(x), fl(y)) > 0.8 ? 0.15 : 0), X, Y); const t = v / 8, a = 0.82 - t * 0.66 + (B.three && md(fl(x * 0.5 + fl(y / 10) * 7 + Math.sin(x * 0.05) * 3), 9) === 0 && t > 0.2 && t < 0.7 ? -0.26 : 0); return B.tone(R.wood, v < q ? 0.55 : a, X, Y); }) });
  mat({ id: "wl_log_hewn", label: "Hewn logs", kind: "wall", fam: "Log", params: {}, regions: { wood: "logS", mortar: "chinking" }, presets: { pine: { wood: "#9a704a" }, grey: { wood: "#8e867c" } },
    paint: (B, R) => each(B, (x, y, X, Y, q) => { const v = md(y, 10); if (v >= 7) return B.tone(R.mortar, 0.5 + (v < 7 + q ? -0.25 : 0) + (B.three && hash(fl(x), fl(y)) > 0.8 ? 0.12 : 0), X, Y); const adze = Math.sin(x * 0.8 + fl(y / 10) * 5 + Math.sin(x * 0.11) * 2); return B.tone(R.wood, (v < q ? 0.82 : v >= 7 - q ? 0.2 : 0.5) + (B.three ? (adze > 0.88 ? 0.15 : adze < -0.9 ? -0.15 : 0) : 0), X, Y); }) });
  mat({ id: "wl_fieldstone", label: "Fieldstone", kind: "wall", fam: "Stone", params: { course: 5, damp: 0 }, regions: { stone: "fieldStone", mortar: "mortarS" }, presets: stonePresets,
    paint: (B, R, p) => { const c = mx(3, mn(10, p.course ?? 5)), rows = fl(TT / c); each(B, (x, y, X, Y, q) => { const r = md(fl(y / c), rows), v = y - fl(y / c) * c; const sw = (i) => 5 + fl(hash(r * 11 + i, 3) * 7); let xx = -fl(hash(r, 9) * 5), i = 0; while (xx + sw(i) <= x) { xx += sw(i); i++; if (i > 40) break; } const u = x - xx, w = sw(i); if (v >= c - q || u >= w - q) return B.tone(R.mortar, 0.32, X, Y); const tone = hash(r * 7 + i, 1); let a = v < c * 0.25 || u < w * 0.12 ? 0.82 : v > c * 0.7 || u > w * 0.85 ? 0.24 : 0.48 + tone * 0.18; if (B.three && (u < 1 || u > w - 2) && (v < 1 || v > c - 2)) return B.tone(R.mortar, 0.32, X, Y); if ((p.damp ?? 0) > 0 && pn(x, y * 2, 4) > 1 - p.damp) a -= 0.15; return B.tone(R.stone, a, X, Y); }); } });
  mat({ id: "wl_ashlar", label: "Ashlar (cut stone)", kind: "wall", fam: "Stone", params: {}, regions: { stone: "ashlarStone", mortar: "mortarS" }, presets: stonePresets, paint: (B, R) => courses(B, R, { w: 16, h: 8, off: 0.5, seed: 17, vary: 0.16, unit: () => R.stone, tex: (x, y) => (B.three && hash(fl(x), fl(y)) > 0.95 ? -0.1 : 0) }) });
  mat({ id: "wl_rubble", label: "Rubble stone", kind: "wall", fam: "Stone", params: { moss: 0 }, regions: { stone: "fieldStone", stone2: "stoneFlag2", mortar: "mortarS", moss: "paperGreen" }, presets: stonePresets, paint: (B, R, p) => voronoiStones(B, R, p, 51, { g: 8, mortar: 1.4, round: 0.6, mix: 0.35, jit: 0.95 }) });
  mat({ id: "wl_river_stone", label: "River stone wall", kind: "wall", fam: "Stone", params: { moss: 0 }, regions: { stone: "riverStone", stone2: "riverStone2", mortar: "mortarS", moss: "paperGreen" }, presets: stonePresets, paint: (B, R, p) => voronoiStones(B, R, p, 53, { g: 10, mortar: 1.6, round: 1, mix: 0.4 }) });
  const BOND = { running: (r, i) => (r % 2 ? 0.5 : 0), english: (r) => (r % 2 ? 0.25 : 0), flemish: (r) => (r % 2 ? 0.5 : 0) };
  const brickWall = (B, R, p, seed, o) => { const bond = BOND[p.bond] ? p.bond : "running"; each(B, (x, y, X, Y, q) => { const r = fl(y / 5), head = bond === "english" ? r % 2 === 1 : false, w = head ? 5 : 10, off = bond === "flemish" ? (r % 2 ? 7.5 : 0) : bond === "english" ? (r % 2 ? 2.5 : 0) : (r % 2 ? 5 : 0); let u = md(x - off, w), ci = fl(md(x - off, TT) / w); let ww = w; if (bond === "flemish") { const s = md(x - off, 15); ww = s < 10 ? 10 : 5; u = s < 10 ? s : s - 10; ci = fl(md(x - off, TT) / 15) * 2 + (s < 10 ? 0 : 1); } const v = y - r * 5; if (u < q * 0.75 || v < q * 0.75) return B.tone(R.mortar, 0.35, X, Y); let a = 0.56 + (hash(ci + seed, r) - 0.5) * 0.1 + (bond === "flemish" && ww === 5 ? -0.08 : 0); if (u < q * 1.75 || v < q * 1.75) a += 0.26; else if (u >= ww - q * 1.25 || v >= 5 - q * 1.25) a -= 0.26; if (B.three && hash(fl(x), fl(y)) > 0.93) a -= 0.12; if (o && o.wash && pn(x, y, seed) > 0.5 - o.wash) return B.tone(R.paint, 0.55 + (B.three && hash(fl(x), fl(y)) > 0.85 ? -0.1 : 0), X, Y); return B.tone(R.stone, a, X, Y); }); };
  const BOND_C = { bond: ["running", "english", "flemish"] };
  mat({ id: "wl_brick_red", label: "Red common brick", kind: "wall", fam: "Brick", params: { bond: "running" }, choices: BOND_C, regions: { stone: "brickRed", mortar: "mortarS" }, presets: brickPresets, paint: (B, R, p) => brickWall(B, R, p, 3) });
  mat({ id: "wl_brick_buff", label: "Buff brick", kind: "wall", fam: "Brick", params: { bond: "flemish" }, choices: BOND_C, regions: { stone: "brickBuff", mortar: "mortarS" }, presets: brickPresets, paint: (B, R, p) => brickWall(B, R, p, 5) });
  mat({ id: "wl_brick_painted", label: "Painted brick", kind: "wall", fam: "Brick", params: { bond: "running" }, choices: BOND_C, regions: { stone: "brickPaint", mortar: "brickPaint" }, presets: { cream: { stone: "#d8c6a6", mortar: "#d8c6a6" }, sage: { stone: "#a8c08c", mortar: "#a8c08c" } }, paint: (B, R, p) => brickWall(B, R, p, 7) });
  mat({ id: "wl_brick_whitewashed", label: "Whitewashed brick", kind: "wall", fam: "Brick", params: { bond: "running" }, choices: BOND_C, regions: { stone: "brickRed", mortar: "mortarS", paint: "whitewashS" }, presets: brickPresets, paint: (B, R, p) => brickWall(B, R, p, 9, { wash: 1.1 }) });
  mat({ id: "wl_timber_frame", label: "Timber frame and plaster", kind: "wall", fam: "Timber frame", params: { spacing: 40 }, choices: { spacing: [20, 40, 80] }, regions: { wood: "beam", plaster: "plasterUp" }, presets: { oak: { wood: "#8a5a38" }, "dark oak": { wood: "#5e4030" } },
    paint: (B, R, p) => { const sp = [20, 40, 80].includes(p.spacing) ? p.spacing : 40; plasterish(B, { plaster: R.plaster }, { texture: 0.3 }, 11, { base: 0.58 }); B.rect(0, 0, TT, TT, (x, y, X, Y, u0, v0) => { const u = md(x, sp); if (u < 6) return B.tone(R.wood, u < 1.5 ? 0.82 : u > 4.8 ? 0.2 : 0.5 + (B.three && Math.sin(y * 0.25 + x) > 0.9 ? -0.2 : 0), X, Y); const bx = (u - 6) / (sp - 6), by = md(y, 80) / 80, d = ab(bx - (1 - by)) * (sp - 6); if (sp >= 40 && d < 2.2) return B.tone(R.wood, d < 0.8 ? 0.6 : by < 1 - bx ? 0.8 : 0.25, X, Y); return B.get(X, Y); }); } });
  mat({ id: "wl_wattle", label: "Wattle and daub", kind: "wall", fam: "Timber frame", params: {}, regions: { plaster: "plasterRough", wood: "logS" }, presets: { lime: { plaster: "#e6d6b2" }, clay: { plaster: "#c4a07a" } },
    paint: (B, R) => { plasterish(B, R, { texture: 0.9, stains: 0.2 }, 13, { base: 0.52 }); B.rect(0, 0, TT, TT, (x, y, X, Y) => { const hole = pn(x * 1.3, y * 1.1, 7) > 0.85; if (!hole) return B.get(X, Y); const st = md(x, 8), w = Math.sin(y * TAU / 8 + fl(x / 8) * Math.PI) ; if (st < 2) return B.tone(R.wood, st < 1 ? 0.65 : 0.35, X, Y); return B.tone(R.wood, 0.5 + w * 0.25, X, Y); }); } });
  mat({ id: "wl_tile_subway", label: "Tile wainscot: white subway (town)", kind: "wall", fam: "Tile wainscot", params: {}, regions: { ceramic: "subwayTile", mortar: "mortarS" }, presets: { white: { ceramic: "#eef0f0" }, cream: { ceramic: "#efe2c4" }, green: { ceramic: "#82a674" } },
    paint: (B, R) => courses(B, R, { w: 8, h: 4, off: 0.5, seed: 19, vary: 0.05, bevel: 0.3, unit: () => R.ceramic, tex: (x, y, u, v) => (B.three && v > 1 && v < 2 && u > 2 && u < 4 ? 0.3 : 0) }) });
  mat({ id: "wl_tile_majolica", label: "Tile wainscot: majolica (Victorian)", kind: "wall", fam: "Tile wainscot", params: {}, regions: { ceramic: "majolica", ceramic2: "tileOchre", mortar: "mortarS" }, presets: { teal: { ceramic: "#568c82" }, brown: { ceramic: "#8a6446" } },
    paint: (B, R) => each(B, (x, y, X, Y, q) => { const u = md(x, 10), v = md(y, 10); if (u < q * 0.6 || v < q * 0.6) return B.tone(R.mortar, 0.4, X, Y); const cx = u - 5, cy = v - 5, r = Math.hypot(cx, cy); let Rr = R.ceramic, a = 0.6 - r * 0.012; if (r < 1.6) Rr = R.ceramic2; else if (r < 3.8 && ab(Math.cos(Math.atan2(cy, cx) * 2)) > 0.6) { Rr = R.ceramic2; a = 0.4; } if (u < q * 1.6 || v < q * 1.6) a += 0.25; if (B.three && ab(u - v) < 0.5 && u > 2 && u < 4) a = 0.95; return B.tone(Rr, a, X, Y); }) });
  mat({ id: "wl_stencil_geometric", label: "Stencil: geometric", kind: "wall", fam: "Stencil", params: {}, regions: { plaster: "plaster", paint: "stencilRed", paint2: "stencilGreen" }, presets: { red: { paint: "#b8664e" }, blue: { paint: "#58749e" } },
    paint: (B, R) => { plasterish(B, R, { texture: 0.2 }, 15, {}); motif(B, ["..1..", ".1a1.", "1aaa1", ".1a1.", "..1.."], 3, 3, 10, 10, { 1: R.paint[1], a: R.paint2[1] }); } });
  mat({ id: "wl_stencil_tulip", label: "Stencil: tulip and vine", kind: "wall", fam: "Stencil", params: {}, regions: { plaster: "plaster", paint: "stencilRed", paint2: "stencilGreen" }, presets: { red: { paint: "#b8664e" }, rose: { paint: "#e2a4a2" } },
    paint: (B, R) => { plasterish(B, R, { texture: 0.2 }, 17, {}); motif(B, ["1.1.1", "11111", ".111.", "..a..", "a.a.a", ".aaa.", "..a.."], 2, 2, 16, 16, { 1: R.paint[1], a: R.paint2[1] }, true); } });
  mat({ id: "wl_stencil_vine", label: "Stencil: running vine", kind: "wall", fam: "Stencil", params: {}, regions: { plaster: "plaster", paint: "stencilGreen", paint2: "stencilRed" }, presets: { green: { paint: "#7e9666" } },
    paint: (B, R) => { plasterish(B, R, { texture: 0.2 }, 19, {}); B.rect(0, 0, TT, TT, (x, y, X, Y) => { const yy = md(y, 20), c = 10 + Math.sin(x * TAU / 20) * 3; if (ab(yy - c) < 0.6) return B.tone(R.paint, 0.4, X, Y); const lx = md(x, 10) - 5, ly = yy - c + (md(fl(x / 10), 2) ? 2.5 : -2.5); if (Math.hypot(lx * 0.8, ly * 1.4) < 1.8) return B.tone(R.paint, 0.55, X, Y); if (Math.hypot(md(x + 5, 20) - 10, yy - 3) < 1.3) return B.tone(R.paint2, 0.5, X, Y); return B.get(X, Y); }); } });
  mat({ id: "wl_attic_slope", label: "Sloped ceiling (attic)", kind: "wall", fam: "Ceiling", params: { spacing: 20 }, choices: { spacing: [16, 20, 40] }, regions: { plaster: "plasterUp", wood: "beam" }, presets: { oak: { wood: "#8a5a38" } },
    paint: (B, R, p) => { const sp = [16, 20, 40].includes(p.spacing) ? p.spacing : 20; plasterish(B, { plaster: R.plaster }, { texture: 0.25 }, 21, { base: 0.42 }); B.rect(0, 0, TT, TT, (x, y, X, Y) => { const u = md(x, sp); if (u < 5) return B.tone(R.wood, (u < 1.2 ? 0.7 : u > 3.8 ? 0.15 : 0.4) + (B.three && Math.sin(y * 0.3 + x) > 0.92 ? -0.15 : 0), X, Y); if (u < 6) return B.tone(R.plaster, 0.14, X, Y); return B.get(X, Y); }); } });

  // ===== B.3 trim bands (period profiles: any band height reads as moulding; the exact strips are the tr_* sprites)
  const profile = (B, R, rows) => each(B, (x, y, X, Y) => { const a = rows[md(fl(y), rows.length)]; return B.tone(R.trim, a + (B.three && a > 0.5 && a < 0.7 && Math.sin(x * 0.23 + y) > 0.96 ? -0.26 : 0), X, Y); });
  const TRIM_P = { "dark wood": { trim: "#9e6c40" }, walnut: { trim: "#7c5236" }, cream: { trim: "#ece0c6" }, sage: { trim: "#9ebca8" }, "barn red": { trim: "#9e5c40" } };
  const trimBand = (id, label, rows, ramp) => mat({ id, label, kind: "wall", fam: "Trim bands", params: {}, regions: { trim: ramp || "trimWood" }, presets: TRIM_P, paint: (B, R) => profile(B, R, rows) });
  trimBand("wl_trim_baseboard", "Trim band: baseboard", [0.9, 0.6, 0.56, 0.56, 0.56, 0.55, 0.52, 0.28, 0.08, 0.06]);
  trimBand("wl_trim_chair_rail", "Trim band: chair rail", [0.92, 0.6, 0.3, 0.08]);
  trimBand("wl_trim_crown", "Trim band: crown (cove)", [0.08, 0.24, 0.3, 0.55, 0.6, 0.85, 0.55, 0.24]);
  trimBand("wl_trim_reeded", "Trim band: reeded", [0.9, 0.5, 0.2], "trimPaint");

  // ---------------------------------------------------------------------------------------------- the tile painter
  const BY_ID = new Map(LIST.map((m) => [m.id, m]));
  const CACHE = new Map();
  const LOOKS = () => ({ "3d": K.LOOK3, "2d": K.LOOK2 || K.LOOK3 });
  // ramps per region: the overrides (a picked "#hex" → a generated ramp; a ramp; a ramp name), else the recipe's own
  function rampsOf(m, pal, look) {
    const R = {}, from = (V.Ramp && V.Ramp.from) || null;
    for (const [reg, key] of Object.entries(m.regions)) {
      const v = pal && pal[reg];
      let r = null;
      if (Array.isArray(v) && v.length === 4) r = v; else if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) && from) r = from(v); else if (typeof v === "string") r = look.pal[v] || K.MAT[v] || null;
      R[reg] = r || look.pal[key] || K.MAT[key] || RAMPS[key] || ["#c8a070", "#a88050", "#806040", "#584030"];
    }
    return R;
  }
  // a tile canvas (style "3d" | "2d"); scale re-renders crisply (the look's k × scale)
  function tile(style, id, p, pal, scale) {
    if (!K && !installRamps()) return null;
    const m = BY_ID.get(id); if (!m) return null;
    const sc = scale || 1, key = style + "|" + id + "|" + JSON.stringify(p || {}) + "|" + JSON.stringify(pal || {}) + "|" + sc;
    let c = CACHE.get(key); if (c) { CACHE.delete(key); CACHE.set(key, c); return c; }
    const L0 = LOOKS()[style] || K.LOOK3, look = sc === 1 ? L0 : Object.assign({}, L0, { k: L0.k * sc }), B = K.buf(look, TT, TT, { tile: true });
    try { m.paint(B, rampsOf(m, pal, look), Object.assign({}, m.params, p || {})); } catch (e) { console.warn("material", id, e); }
    c = B.canvas(); CACHE.set(key, c); if (CACHE.size > 64) CACHE.delete(CACHE.keys().next().value);
    return c;
  }

  // ---------------------------------------------------------------------------------------------- install into a material list
  function editorEntry(m) { return { id: m.id, label: m.label, kind: m.kind, params: Object.assign({}, m.params), regions: Object.assign({}, m.regions), fam: m.fam, presets: m.presets, choices: m.choices, lib: m.lib || "w2b", surf: m.surf, overlay: m.overlay, paint: m.paint }; }
  function install(target) {
    if (!target || !target.MATERIALS || !target.MAT_BY_ID) return 0;
    installRamps();
    if (V.Materials && target !== V.BuildingArt) { const T = (V.Materials._targets = V.Materials._targets || []); if (!T.includes(target)) T.push(target); }
    let n = 0;
    for (const m of LIST) if (!target.MAT_BY_ID.has(m.id)) { const e = editorEntry(m); target.MATERIALS.push(e); target.MAT_BY_ID.set(m.id, e); n++; }
    return n;
  }

  // ---------------------------------------------------------------------------------------------- register as Interior tiles
  function regionsMeta(m, look) {
    const out = {};
    for (const [reg, key] of Object.entries(m.regions)) { const r = (look.pal && look.pal[key]) || RAMPS[key]; if (!r) continue; out[reg] = { label: reg.charAt(0).toUpperCase() + reg.slice(1).replace(/(\d)$/, " $1"), std: reg.replace(/\d+$/, ""), from: [reg], primary: reg, base: { [reg]: r }, default: r, key }; }
    return out;
  }
  // (the later libraries, materials-lib2 / lib3, may give a recipe its own cat, group and label prefix: fabrics, metals, …)
  function metaOf(m, look) {
    const pre = m.prefix ?? (m.kind === "wall" ? "Wall: " : "Floor: ");
    const meta = { cat: m.cat || "Structure/" + (m.kind === "wall" ? "Walls" : m.kind === "both" ? "Floors and walls" : "Floors"), group: m.group || (m.kind === "wall" ? "Wall materials" : "Floor materials"), label: pre + m.label, name: pre + m.label,
      mount: "tile", tile: m.kind === "wall" ? "x" : "xy", unit: 16, material: m.id, fam: m.fam, era: "1890s", lib: m.lib || "w2b", rots: ["S"], symmetry: "round", surf: m.surf, overlay: m.overlay,
      caps: { scale: "model", pal: true, params: true }, params: Object.fromEntries(Object.entries(m.params).map(([k, v]) => [k, m.choices && m.choices[k] ? { def: v, of: m.choices[k] } : typeof v === "number" ? { def: v, min: 0, max: v > 1 ? v * 4 : 1, step: v > 1 ? 1 : 0.05 } : { def: v }])),
      palettes: m.presets };
    let reg = null; Object.defineProperty(meta, "regions", { configurable: true, enumerable: false, get() { return reg || (reg = regionsMeta(m, look)); } });
    return meta;
  }
  function registerStyle(style, only) {
    const I = V.Interior; if (!I || !I.register || !installRamps()) return false;
    const look = LOOKS()[style]; if (!look) return false;
    for (const m of only || LIST) I.register(style, m.id, (st, sty, rot, po) => {
      const pal = po && po.ramps && Object.keys(po.ramps).length ? po.ramps : null;
      const c = tile(style, m.id, po && po.params, pal, po && po.scale); return c ? { c, ax: 0, ay: 0 } : null;
    }, metaOf(m, look));
    return true;
  }

  const MT = V.Materials = { T: TT, LIST, BY_ID, RAMPS, tile, install, rampsOf, registerStyle, sprite: (id) => (BY_ID.has(id) ? id : null), installRamps,
    // (the recipe helpers, for the other W2 libraries: boards, stones and courses with the same look)
    kit: { boards, voronoiStones, courses, herring, motif, vor, pn, hash, md, each, snapDiv, profile } };
  // a later library (shared/materials-lib2.js, materials-lib3.js) adds its recipes and ramps: into the list, registered in
  // whichever styles are up, and into the game's / editor's material lists already installed (never replacing an id)
  MT.extend = function (recipes, ramps) {
    if (ramps) for (const [k, r] of Object.entries(ramps)) if (!(k in RAMPS)) RAMPS[k] = r;
    const add = [];
    for (const o of recipes || []) { if (!o || !o.id || BY_ID.has(o.id)) continue; const m = Object.assign({ params: {}, presets: {}, choices: {} }, o); LIST.push(m); BY_ID.set(m.id, m); add.push(m); }
    if (K || installRamps()) { installRamps(); if (MT.ready3) registerStyle("3d", add); if (MT.ready2) registerStyle("2d", add); }
    if (MT.installedGame != null && V.BuildingArt) MT.installedGame += install(V.BuildingArt);
    for (const t of MT._targets || []) install(t);
    return add.length;
  };
  // ---- wire up: the kit and the 2D look, then the game's building painter (Village.BuildingArt) when it's there
  function whenReady(test, fn, ms) { if (test()) { fn(); return; } const t0 = Date.now(); const tick = () => { if (test()) fn(); else if (Date.now() - t0 < (ms || 20000)) setTimeout(tick, 50); }; if (root.document && root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", () => setTimeout(tick, 0)); else setTimeout(tick, 0); }
  if (root.document) {
    whenReady(() => V.Interior && V.Interior.kit && V.Interior.kit.MAT, () => { installRamps(); registerStyle("3d"); MT.ready3 = true; });
    whenReady(() => V.Interior && V.Interior.kit && V.Interior.kit.LOOK2, () => { installRamps(); registerStyle("2d"); MT.ready2 = true; });
    whenReady(() => V.BuildingArt && V.BuildingArt.MAT_BY_ID && V.Interior && V.Interior.kit, () => { MT.installedGame = install(V.BuildingArt); });
  }
})(typeof window !== "undefined" ? window : globalThis);
