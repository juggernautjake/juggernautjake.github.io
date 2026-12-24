// The surface materials library (TEX: texture mapping on assets; shared/texmap.js): materials and patterns made to be MAPPED
// onto the colour regions of furniture and objects (a chair seat in gingham, a chest's bands in rusted iron, a table top in
// burl walnut), in the structure library's recipe format (shared/materials-lib.js: { id, label, fam, surf, params, choices,
// regions: { region: rampKey }, presets, paint(B, R, p) }) and painted with its helpers (Village.Materials.kit) as world-
// anchored 80 × 80 tiles that repeat seamlessly.
//
//   Fabrics (20) fab_*        gingham, calico, ticking, plaid, buffalo check, madras, paisley, lace, eyelet, burlap, wool,
//                             twill, corduroy, velvet, chintz, polka dot, feather ticking
//   Quilt blocks (5) fab_quilt_*   nine-patch, log cabin, flying geese, sawtooth star, crazy quilt
//   Leather and fur (5)       leather (smooth, tooled, worn), sheepskin, fur pelt
//   Metals (15) met_*         wrought, rusted and cast iron, brass (polished, tarnished), copper (+ verdigris), tin (plain,
//                             punched), silver, pewter, gilt, galvanized, hammered, Moonsteel (the one magic metal)
//   Glass (7) gls_*           clear, wavy old glass, frosted, bottle green, amber, milk glass, leaded / stained
//   Glazes (8) glz_*          salt glaze, crackle, flow blue, spongeware, yellowware, redware slip, graniteware, celadon
//   Woods (18) wd_*           continuous grain (no plank joints), grain along "x" or "y": pine, oak, quarter-sawn oak,
//                             walnut, cherry, maple, birdseye and curly maple, ash, hickory, mahogany, rosewood, cedar,
//                             birch, burl, chestnut, painted-and-worn, driftwood
//
// SCALE: these go on OBJECTS (a chair seat ~10 px, a chest ~30 px, a cushion ~8 px), so the features are small: gingham
// checks 2 px, calico flowers 3–4 px on a 5 px repeat, plaid bands 1–4 px, grain lines 1 px with a figure over 10–40 px,
// rust blotches 2–8 px, hammered dents 4 px. Repeating features are laid out on the tile's own CANVAS pixels (periods that
// divide the tile at every scale texmap paints it at), so they stay crisp and seamless; the 2D look (0.6×) gets a
// simpler, flatter version (fewer grain lines, 2-px checks, smaller motifs). Every colour is a region ramp tone (base
// tone dominant, light / shadow accents, deep only for gaps and holes), so presets and picks recolour it and the texture
// mapper relights it. Light from the upper left.
// Loaded after shared/materials-lib.js (waits for it if it comes first).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  function build() {
    const MT = V.Materials; if (!MT || !MT.extend || MT.LIST3_DONE) return false;
    const { vor, pn, hash, md, each } = MT.kit;
    const TT = 80, TAU = Math.PI * 2, fl = Math.floor, ab = Math.abs, mn = Math.min, mx = Math.max;

    // ------------------------------------------------------------------------------------------------ the ramps
    // [light, base, shadow, deep]; period colours (honey woods, cream, brick and rust, sage and moss, faded indigo, mustard)
    const RAMPS = {
      // fabrics
      t3Madder: ["#d88070", "#b4544a", "#8a3a36", "#5c2428"], t3Indigo: ["#8ea6c8", "#5e78a4", "#43597e", "#2c3a56"],
      t3Cream: ["#fffaee", "#f2e8d2", "#d4c6a8", "#a49678"], t3Mustard: ["#f0d070", "#d4a840", "#a47c2c", "#6e5220"],
      t3Sage: ["#bcd0a4", "#94ac7e", "#6e865c", "#4a5c3e"], t3Moss: ["#a2ae70", "#7c8a50", "#5a6638", "#3c4426"],
      t3Rose: ["#f4c0b4", "#e0968a", "#b86c66", "#844a4a"], t3Brown: ["#b08a66", "#8a6648", "#664a34", "#443024"],
      t3Black: ["#6a6470", "#48444e", "#322e38", "#201e26"], t3Plum: ["#b48aa4", "#8c6280", "#6a465e", "#46303e"],
      t3Burlap: ["#dcc08c", "#bc9e6a", "#94784a", "#6a5434"], t3Oat: ["#ece0c4", "#d4c4a2", "#ae9c7a", "#7e6e54"],
      t3Velvet: ["#c8606a", "#9c3a48", "#742834", "#4c1822"], t3Tobacco: ["#c49a64", "#a07a46", "#7a5a32", "#503a22"],
      t3Butternut: ["#d6b884", "#b89660", "#8e7044", "#604a2e"], t3Chintz: ["#fbf2d6", "#efe0b4", "#cdb98a", "#9c8862"],
      t3Teal: ["#8cbcb4", "#5e9890", "#44746e", "#2e504c"], t3Leather: ["#c08a5a", "#9a6638", "#744828", "#4a2e1a"],
      t3LeatherDark: ["#8a6448", "#644432", "#462e22", "#2c1c16"], t3Fleece: ["#fffaf0", "#efe6d2", "#cfc2a4", "#a29476"],
      t3Fur: ["#b8946c", "#94704c", "#6e5034", "#483422"], t3Felt: ["#9cae78", "#788c56", "#58683e", "#3c482a"],
      // metals
      t3Iron: ["#7c7a84", "#55535e", "#3a3944", "#24232c"], t3Rust: ["#d48a52", "#b0643a", "#84462a", "#56301e"],
      t3CastIron: ["#6e6c72", "#4c4a52", "#35343c", "#222128"], t3Brass: ["#f6dc8a", "#d4b052", "#a4823a", "#6e5628"],
      t3BrassOld: ["#c8b072", "#a08a50", "#786638", "#4e4226"], t3Copper: ["#f0aa7a", "#c87a4c", "#985634", "#643822"],
      t3Verdigris: ["#a8dcc4", "#72b49c", "#4e8a76", "#326050"], t3Tin: ["#eef0f0", "#c8ccd0", "#9ca2aa", "#6e747e"],
      t3Silver: ["#f8f8fa", "#d4d6dc", "#a6aab4", "#727680"], t3Pewter: ["#c4c4c0", "#9c9c98", "#767672", "#50504e"],
      t3Gold: ["#fae696", "#e0bc5a", "#b08c36", "#76601e"], t3Bole: ["#c8705a", "#a0503e", "#78382e", "#4e2420"],
      t3Galv: ["#e0e4e6", "#b8bec2", "#90989e", "#646c74"], t3Moon: ["#f2f8ff", "#c8d8ec", "#9cb0cc", "#6c7e9c"],
      t3MoonGlow: ["#ffffff", "#e2eeff", "#b4cdf2", "#8aa6d8"],
      // glass
      t3Glass: ["#f4fcfc", "#cfe6e8", "#a4c4ca", "#76969e"], t3GlassGreen: ["#a8d0a0", "#6ea26a", "#4a7c4c", "#2e5434"],
      t3GlassAmber: ["#f4c070", "#d4923c", "#a4682a", "#6e421c"], t3MilkGlass: ["#ffffff", "#f2f0ea", "#d8d4ca", "#aaa59a"],
      t3Lead: ["#8c8c94", "#68686f", "#4a4a52", "#303036"], t3GlassRuby: ["#e88a8a", "#c05458", "#8e3a40", "#5e262c"],
      t3GlassBlue: ["#a8c4ec", "#6e92cc", "#4e6ea4", "#344c78"],
      // glazes
      t3SaltGlaze: ["#e8dcc0", "#ccbc98", "#a4946e", "#74664a"], t3Crackle: ["#fbf6e6", "#ece4cc", "#cbc1a4", "#9c9278"],
      t3Porcelain: ["#ffffff", "#eef0f2", "#ccd2d8", "#9ca4ae"], t3FlowBlue: ["#a0b4dc", "#5c78b8", "#3e5690", "#283a66"],
      t3Crock: ["#fbf0d4", "#ecdcb0", "#c8b488", "#988660"], t3Yellowware: ["#f8dc98", "#e4bc6c", "#bc964a", "#866a32"],
      t3Redware: ["#d48460", "#b0603e", "#86442c", "#5a2e1e"], t3Slip: ["#fbe6a6", "#ecc874", "#c49e50", "#8c6e34"],
      t3Enamel: ["#8eb0d4", "#5f86b6", "#46648e", "#2e4466"], t3Celadon: ["#d2e6cc", "#a8c8a6", "#80a282", "#58785c"],
      // woods
      t3Pine: ["#f0cc94", "#dcae72", "#b48650", "#7e5a34"], t3Oak: ["#dcb07a", "#be9058", "#966c3e", "#644626"],
      t3QsOak: ["#d6ae7c", "#b48a5a", "#8c663e", "#5e4228"], t3Walnut: ["#9e7050", "#7a523a", "#583a2a", "#3a261c"],
      t3Cherry: ["#d08a64", "#aa6444", "#7e462e", "#522c1e"], t3Maple: ["#f6deb4", "#e6c690", "#c4a068", "#8e7046"],
      t3Ash: ["#ecdcb8", "#d6c094", "#b09a6c", "#7e6c48"], t3Hickory: ["#e4c494", "#c8a26e", "#9e7a4a", "#6c5030"],
      t3HickoryHeart: ["#b48058", "#90603e", "#6a442a", "#46301e"], t3Mahogany: ["#c0705a", "#96503c", "#6e382a", "#48241c"],
      t3Rosewood: ["#8a4e3c", "#6a3628", "#4c241c", "#2e1612"], t3Cedar: ["#dc8e6a", "#b86a4a", "#8c4a34", "#5c3022"],
      t3Sapwood: ["#f6dcb0", "#e6c28c", "#bc9a66", "#866c44"], t3Birch: ["#f8e8c8", "#ead6aa", "#c6ae80", "#907c58"],
      t3Burl: ["#cc9a66", "#a87648", "#7e5432", "#523620"], t3Chestnut: ["#cc9864", "#a87444", "#7e542e", "#52361e"],
      t3Drift: ["#d4d0c8", "#aca8a0", "#86827c", "#5c5a56"], t3MilkPaint: ["#a8c4c4", "#86a4a8", "#66848a", "#4a6066"],
    };
    const LIST = [];
    const mat = (o) => { LIST.push(Object.assign({ params: {}, presets: {}, choices: {}, lib: "tex3", kind: "surface", prefix: o.fam + ": ", cat: "Materials/" + o.fam, group: "Surface materials" }, o)); };

    // ------------------------------------------------------------------------------------------------ helpers
    // canvas-pixel grids: a period near s world px that divides the tile (W canvas px) at whatever k it's painted at
    const divNear = (W, n) => { n = mx(1, n); let b = 1; for (let d = 1; d <= W; d++) if (W % d === 0 && ab(d - n) <= ab(b - n)) b = d; return b; };
    const cp = (B, s, min) => divNear(B.W, mx(min || 1, s * B.k));
    const cp2 = (B, s, min) => divNear(B.W / 2, mx(min || 1, s * B.k));      // (its double divides the tile: checks, half-drops)
    const PS = (B) => mx(1, Math.round(B.k));                                   // canvas px per motif pixel
    const ch = (X, Y, s) => hash(X * 1.37 + s * 0.71, Y * 2.11 - s * 0.37);     // a per-canvas-pixel random
    const slub = (B, X, Y, s) => (B.three && ch(X, Y, s) > 0.972 ? 0.2 : 0);    // a woven fabric's odd light slub
    // a motif (rows of characters, "." empty) on a P × Q canvas-px cell, ps canvas px per motif pixel; half: a half-drop
    function mot(X, Y, rows, P, Q, half, ps, ox, oy) {
      const r = fl(Y / Q), sx = half && (r & 1) ? fl(P / 2) : 0, lx = md(X - sx, P) - ox, ly = md(Y, Q) - oy;
      if (lx < 0 || ly < 0) return null;
      const row = rows[fl(ly / ps)], i = fl(lx / ps); if (!row || i >= row.length) return null;
      const c = row[i]; return c === "." ? null : c;
    }
    // paint a motif over a ground. o: { m3, m2 (the 2D motif), size (world px repeat), half, map: { ch: [region, a] }, ground }
    function motifs(B, R, o) {
      const rows = B.three ? o.m3 : o.m2 || o.m3, ps = PS(B), mw = rows[0].length * ps, mh = rows.length * ps, gap = o.gap ?? 1;
      const P = cp(B, o.size, mw + gap), Q = o.half ? cp2(B, o.sizeY ?? o.size, mh + gap) : cp(B, o.sizeY ?? o.size, mh + gap);
      const ox = fl((P - mw) / 2), oy = fl((Q - mh) / 2);
      each(B, (x, y, X, Y, q) => { const c = mot(X, Y, rows, P, Q, o.half, ps, ox, oy); const e = c && o.map[c]; if (e) return B.tone(R[e[0]], e[1], X, Y); return o.ground(x, y, X, Y, q); });
    }
    // stripes across one axis: list [[region, width (world px), a]] (the repeat is snapped to the canvas); dir "y" = the
    // stripes run along y (vertical), "x" = along x
    function stripes(B, R, p, list, o) {
      o = o || {}; const tot = list.reduce((s, e) => s + e[1], 0), P = cp(B, tot * (p.scale ?? 1), o.min ?? 4), vert = (p.dir ?? "y") === "y";
      const at = []; for (let j = 0; j < P; j++) { let t = ((j + 0.5) / P) * tot, k = 0; while (k < list.length - 1 && t >= list[k][1]) { t -= list[k][1]; k++; } at.push([list[k], k, t]); }
      each(B, (x, y, X, Y, q) => { const [e, k, t] = at[md(vert ? X : Y, P)]; const r = o.fn ? o.fn(e, k, t, x, y, X, Y, q) : null; return r != null ? r : B.tone(R[e[0]], (e[2] ?? 0.56) + slub(B, X, Y, k), X, Y); });
    }
    // a woven plaid: sett [[region, width, priority]] (the same both ways); 3D: a 2/2 twill mixes the crossings; 2D: the
    // stronger colour shows
    function plaid(B, R, p, sett) {
      const tot = sett.reduce((s, e) => s + e[1], 0), P = cp(B, tot * (p.scale ?? 1), 6);
      const at = []; for (let j = 0; j < P; j++) { let t = ((j + 0.5) / P) * tot, k = 0; while (k < sett.length - 1 && t >= sett[k][1]) { t -= sett[k][1]; k++; } at.push(sett[k]); }
      each(B, (x, y, X, Y) => {
        const wa = at[md(X, P)], we = at[md(Y, P)];
        if (wa[0] === we[0]) return B.tone(R[wa[0]], (wa[2] ? 0.5 : 0.57) + slub(B, X, Y, 3), X, Y);
        const e = B.three ? ((X + Y) & 1 ? wa : we) : ((wa[2] || 0) >= (we[2] || 0) ? wa : we);
        return B.tone(R[e[0]], 0.5, X, Y);
      });
    }
    // periodic warp for wood figure: long along the grain (u), shorter across (v)
    // periodic value noise (blobby, no diagonal ridges): cell g divides 80; fbm 0 … 1 (mean 0.5) with blobs of ~3–20 px
    const vn = (x, y, g, s) => { const n = Math.round(TT / g), fx = x / g, fy = y / g, ix = fl(fx), iy = fl(fy), tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), h = (i, j) => hash(md(i, n) + s * 0.37, md(j, n) * 1.7 + s); return (h(ix, iy) * (1 - sx) + h(ix + 1, iy) * sx) * (1 - sy) + (h(ix, iy + 1) * (1 - sx) + h(ix + 1, iy + 1) * sx) * sy; };
    const fbm = (x, y, s) => vn(x, y, 20, s) * 0.55 + vn(x, y, 10, s + 3) * 0.3 + vn(x, y, 5, s + 7) * 0.15;
    const blot = (x, y, X, Y, s) => vn(x, y, 10, s) * 0.5 + vn(x, y, 5, s + 3) * 0.35 + ch(X, Y, s) * 0.15;   // rust / verdigris / wear patches, 2–8 px
    const WV = (u, v, s) => (Math.sin((u + 2 * v) * TAU / TT + s) + 0.6 * Math.sin((2 * u - v) * TAU / TT + s * 1.9) + 0.35 * Math.sin((3 * u + 4 * v) * TAU / TT + s * 2.7)) / 1.95;

    // ================================================================================================ fabrics
    const FAB = "Fabrics", QUI = "Quilt blocks", LEA = "Leather and fur";
    const COLS = { red: "#b4544a", indigo: "#5e78a4", moss: "#7c8a50", mustard: "#d4a840", brown: "#8a6648", black: "#48444e", rose: "#e0968a", plum: "#8c6280", sage: "#94ac7e", teal: "#5e9890" };
    const pre = (reg, names) => Object.fromEntries(names.map((n) => [n, { [reg]: COLS[n] }]));

    // gingham: crossings the full colour, single stripes its light tone, the ground white
    const gingham = (B, R, p) => {
      const c = cp2(B, p.size ?? 2, B.three ? 1 : 2);
      each(B, (x, y, X, Y) => { const sx = fl(X / c) & 1, sy = fl(Y / c) & 1; if (sx && sy) return B.tone(R.fabric, 0.52 + slub(B, X, Y, 1), X, Y); if (sx || sy) return B.tone(R.fabric, 0.84, X, Y); return B.tone(R.linen, 0.58 + slub(B, X, Y, 2), X, Y); });
    };
    mat({ id: "fab_gingham", label: "Gingham (small)", fam: FAB, surf: "pattern", params: { size: 2 }, choices: { size: [1, 2, 3, 4] }, regions: { fabric: "t3Madder", linen: "t3Cream" }, presets: pre("fabric", ["red", "indigo", "moss", "mustard", "black"]), paint: gingham });
    mat({ id: "fab_gingham_large", label: "Gingham (large)", fam: FAB, surf: "pattern", params: { size: 4 }, choices: { size: [3, 4, 5, 8] }, regions: { fabric: "t3Indigo", linen: "t3Cream" }, presets: pre("fabric", ["indigo", "red", "sage", "brown"]), paint: gingham });

    // calico: tiny flowers on a madder or indigo ground
    mat({ id: "fab_calico_rose", label: "Calico (rosebud)", fam: FAB, surf: "pattern", params: { size: 5 }, choices: { size: [4, 5, 8] }, regions: { fabric: "t3Madder", fabric2: "t3Cream", fabric3: "t3Sage" },
      presets: { madder: { fabric: "#b4544a" }, indigo: { fabric: "#5e78a4" }, brown: { fabric: "#8a6648", fabric2: "#e0968a" }, mustard: { fabric: "#d4a840", fabric2: "#b4544a" } },
      paint: (B, R, p) => motifs(B, R, { m3: [".1..", "121.", ".1.a", "..a."], m2: [".1.", "121", ".1."], size: p.size ?? 5, half: true, map: { 1: ["fabric2", 0.56], 2: ["fabric2", 0.3], a: ["fabric3", 0.5] }, ground: (x, y, X, Y) => B.tone(R.fabric, 0.55 + slub(B, X, Y, 4), X, Y) }) });
    mat({ id: "fab_calico_sprig", label: "Calico (sprig)", fam: FAB, surf: "pattern", params: { size: 5 }, choices: { size: [4, 5, 8] }, regions: { fabric: "t3Indigo", fabric2: "t3Cream", fabric3: "t3Mustard" },
      presets: { indigo: { fabric: "#5e78a4" }, red: { fabric: "#b4544a" }, sage: { fabric: "#94ac7e", fabric2: "#fffaee", fabric3: "#b4544a" }, plum: { fabric: "#8c6280" } },
      paint: (B, R, p) => motifs(B, R, { m3: ["1..", ".a.", "..2"], m2: ["1.", ".2"], size: p.size ?? 5, half: true, map: { 1: ["fabric2", 0.6], 2: ["fabric3", 0.55], a: ["fabric2", 0.3] }, ground: (x, y, X, Y) => B.tone(R.fabric, 0.55 + slub(B, X, Y, 5), X, Y) }) });

    // ticking: a wide stripe and a narrow pair on cream twill
    mat({ id: "fab_ticking", label: "Ticking stripe", fam: FAB, surf: "pattern", params: { dir: "y", scale: 1 }, choices: { dir: ["x", "y"], scale: [1, 2] }, regions: { fabric: "t3Indigo", linen: "t3Cream" },
      presets: pre("fabric", ["indigo", "red", "black", "brown"]),
      paint: (B, R, p) => stripes(B, R, p, [["linen", 3, 0.58], ["fabric", 2, 0.52], ["linen", 1, 0.58], ["fabric", 1, 0.52], ["linen", 1, 0.58]], { min: 5 }) });
    mat({ id: "fab_feather_ticking", label: "Feather ticking", fam: FAB, surf: "pattern", params: { dir: "y", scale: 1 }, choices: { dir: ["x", "y"], scale: [1, 2] }, regions: { fabric: "t3Indigo", linen: "t3Cream" },
      presets: pre("fabric", ["indigo", "red", "brown"]),
      paint: (B, R, p) => stripes(B, R, p, [["fabric", 1, 0.5], ["linen", 1, 0.58], ["fabric", 1, 0.5], ["linen", 5, 0.58]], { min: 5, fn: (e, k, t, x, y, X, Y) => (k === 3 && B.three && ab(t - 2.5) < 0.6 && md(Y, 2) === 0 ? B.tone(R.fabric, 0.82, X, Y) : null) }) });

    // plaids
    mat({ id: "fab_plaid", label: "Plaid (tartan)", fam: FAB, surf: "pattern", params: { scale: 1 }, choices: { scale: [0.5, 1, 2] }, regions: { fabric: "t3Madder", fabric2: "t3Moss", fabric3: "t3Mustard" },
      presets: { red: { fabric: "#b4544a", fabric2: "#3c4426" }, green: { fabric: "#7c8a50", fabric2: "#2c3a56", fabric3: "#b4544a" }, blue: { fabric: "#5e78a4", fabric2: "#3c4426", fabric3: "#f2e8d2" }, brown: { fabric: "#8a6648", fabric2: "#5a6638" } },
      paint: (B, R, p) => plaid(B, R, p, [["fabric", 6], ["fabric2", 4, 2], ["fabric", 2], ["fabric3", 1, 3], ["fabric", 2], ["fabric2", 4, 2], ["fabric", 1]]) });
    mat({ id: "fab_buffalo", label: "Buffalo check", fam: FAB, surf: "pattern", params: { size: 4 }, choices: { size: [2, 3, 4, 5, 8] }, regions: { fabric: "t3Madder", fabric2: "t3Black" },
      presets: { "red and black": { fabric: "#b4544a", fabric2: "#48444e" }, "green and black": { fabric: "#7c8a50", fabric2: "#48444e" }, "blue and cream": { fabric: "#f2e8d2", fabric2: "#5e78a4" } },
      paint: (B, R, p) => { const c = cp2(B, p.size ?? 4, 2); each(B, (x, y, X, Y) => { const sx = fl(X / c) & 1, sy = fl(Y / c) & 1; if (sx && sy) return B.tone(R.fabric2, 0.52 + slub(B, X, Y, 1), X, Y); if (sx || sy) return B.tone(R.fabric, B.three && md(X + Y, 4) < 1 ? 0.2 : 0.32, X, Y); return B.tone(R.fabric, 0.55 + slub(B, X, Y, 2), X, Y); }); } });
    mat({ id: "fab_madras", label: "Madras", fam: FAB, surf: "pattern", params: { scale: 1 }, choices: { scale: [0.5, 1, 2] }, regions: { fabric: "t3Rose", fabric2: "t3Indigo", fabric3: "t3Mustard", linen: "t3Cream" },
      presets: { faded: { fabric: "#e0968a" }, summer: { fabric: "#94ac7e", fabric2: "#b4544a" }, sky: { fabric: "#8ea6c8", fabric2: "#d4a840", fabric3: "#e0968a" } },
      paint: (B, R, p) => plaid(B, R, p, [["fabric", 3], ["fabric2", 2, 2], ["linen", 1, 1], ["fabric", 2], ["fabric3", 3, 1], ["fabric", 1], ["fabric2", 1, 2], ["linen", 1, 1], ["fabric", 2]]) });

    // paisley: little teardrops, half-dropped
    mat({ id: "fab_paisley", label: "Paisley", fam: FAB, surf: "pattern", params: { size: 8 }, choices: { size: [8, 10, 16] }, regions: { fabric: "t3Madder", fabric2: "t3Mustard", fabric3: "t3Indigo" },
      presets: { red: { fabric: "#b4544a" }, indigo: { fabric: "#2c3a56", fabric2: "#f2e8d2", fabric3: "#b4544a" }, olive: { fabric: "#7c8a50", fabric2: "#d4a840", fabric3: "#8a3a36" } },
      paint: (B, R, p) => motifs(B, R, { m3: ["....1", "...1.", ".111.", "12231", "12321", ".111."], m2: ["..1", ".11", "121", ".1."], size: p.size ?? 8, half: true, gap: 2,
        map: { 1: ["fabric2", 0.5], 2: ["fabric3", 0.5], 3: ["fabric2", 0.85] }, ground: (x, y, X, Y) => B.tone(R.fabric, 0.55 + slub(B, X, Y, 6) + (B.three && md(X, 4) === 0 && md(Y, 4) === 2 ? -0.22 : 0), X, Y) }) });

    // chintz: a glazed cotton with roses on a cream ground
    mat({ id: "fab_chintz", label: "Chintz floral", fam: FAB, surf: "pattern", params: { size: 10 }, choices: { size: [8, 10, 16] }, regions: { fabric: "t3Chintz", fabric2: "t3Rose", fabric3: "t3Sage" },
      presets: { cream: { fabric: "#efe0b4" }, black: { fabric: "#48444e" }, blue: { fabric: "#8ea6c8", fabric2: "#f4c0b4" }, yellow: { fabric: "#f0d070", fabric2: "#b4544a" } },
      paint: (B, R, p) => motifs(B, R, { m3: ["..11..", ".1221.", "123321", ".1221a", "a.11aa", "aa...."], m2: [".1.", "121", "a1."], size: p.size ?? 10, half: true, gap: 2,
        map: { 1: ["fabric2", 0.55], 2: ["fabric2", 0.82], 3: ["fabric2", 0.3], a: ["fabric3", 0.5] }, ground: (x, y, X, Y) => B.tone(R.fabric, 0.56 + (B.three && pn(x, y, 3) > 0.78 && md(X + Y, 2) === 0 ? 0.2 : 0), X, Y) }) });

    // polka dot
    mat({ id: "fab_polka", label: "Polka dot", fam: FAB, surf: "pattern", params: { size: 5, dot: 2 }, choices: { size: [4, 5, 8, 10], dot: [1, 2, 3] }, regions: { fabric: "t3Indigo", linen: "t3Cream" },
      presets: pre("fabric", ["indigo", "red", "black", "sage", "mustard"]),
      paint: (B, R, p) => { const d = p.dot ?? 2, m3 = d <= 1 ? ["1"] : d === 2 ? ["11", "12"] : [".1.", "111", ".12"]; motifs(B, R, { m3, m2: d >= 3 ? ["11", "11"] : ["1"], size: p.size ?? 5, half: true, map: { 1: ["linen", 0.6], 2: ["linen", 0.3] }, ground: (x, y, X, Y) => B.tone(R.fabric, 0.55 + slub(B, X, Y, 7), X, Y) }); } });

    // lace: a white net with solid little flowers, the ground showing through the holes
    mat({ id: "fab_lace", label: "Lace", fam: FAB, surf: "pattern", params: { size: 8 }, choices: { size: [8, 10] }, regions: { linen: "t3Cream", fabric: "t3Madder" },
      presets: { "white on red": { linen: "#fffaee", fabric: "#b4544a" }, "cream on brown": { linen: "#efe0b4", fabric: "#664a34" }, "white on blue": { linen: "#fffaee", fabric: "#43597e" }, "ecru on black": { linen: "#ecd8b0", fabric: "#322e38" } },
      paint: (B, R, p) => motifs(B, R, { m3: [".121.", "12221", "22322", "12221", ".121."], m2: [".1.", "121", ".1."], size: p.size ?? 8, half: true, gap: 2,
        map: { 1: ["linen", 0.6], 2: ["linen", 0.75], 3: ["fabric", 0.4] },
        ground: (x, y, X, Y) => { const hole = (md(X, 4) === 1 && md(Y, 4) === 1) || (md(X, 4) === 3 && md(Y, 4) === 3); return hole ? B.tone(R.fabric, 0.45, X, Y) : B.tone(R.linen, md(X + Y, 2) ? 0.56 : 0.64, X, Y); } }) });
    // eyelet: white cotton with little embroidered holes
    mat({ id: "fab_eyelet", label: "Eyelet", fam: FAB, surf: "pattern", params: { size: 8 }, choices: { size: [8, 10] }, regions: { linen: "t3Cream", fabric: "t3Rose" },
      presets: { white: { linen: "#fffaee", fabric: "#a49678" }, "on pink": { linen: "#fffaee", fabric: "#e0968a" }, "on blue": { linen: "#fffaee", fabric: "#5e78a4" } },
      paint: (B, R, p) => motifs(B, R, { m3: ["..o..", ".r.r.", "o.c.o", ".r.r.", "..o.."], m2: [".o.", "o.o", ".o."], size: p.size ?? 8, half: true, gap: 2,
        map: { o: ["fabric", 0.4], c: ["fabric", 0.3], r: ["linen", 0.85] }, ground: (x, y, X, Y) => B.tone(R.linen, 0.58 + slub(B, X, Y, 8), X, Y) }) });

    // burlap: a coarse open plain weave
    mat({ id: "fab_burlap", label: "Burlap", fam: FAB, surf: "material", params: { coarse: 2 }, choices: { coarse: [1, 2, 3] }, regions: { fabric: "t3Burlap" },
      presets: { natural: { fabric: "#bc9e6a" }, "feed sack": { fabric: "#d4c4a2" }, dark: { fabric: "#94784a" } },
      paint: (B, R, p) => { const c = cp2(B, p.coarse ?? 2, 2); each(B, (x, y, X, Y) => { const i = fl(X / c), j = fl(Y / c), lx = X - i * c, ly = Y - j * c, over = (i + j) & 1; let a = 0.55 + (hash(md(j, 200), 3) - 0.5) * 0.12 + (hash(md(i, 200), 5) - 0.5) * 0.08; if (lx === c - 1 && ly === c - 1) a = 0.3; else if (B.three && (over ? lx === 0 : ly === 0)) a += 0.12; else if (B.three && (over ? lx === c - 1 : ly === c - 1)) a -= 0.12; if (B.three && ch(X, Y, 9) > 0.97) a = 0.76; return B.tone(R.fabric, a, X, Y); }); } });

    // wool: a knit (stockinette Vs) and a felted wool
    mat({ id: "fab_wool_knit", label: "Wool knit", fam: FAB, surf: "material", params: {}, regions: { fabric: "t3Oat" },
      presets: { oatmeal: { fabric: "#d4c4a2" }, cranberry: { fabric: "#9c3a48" }, moss: { fabric: "#7c8a50" }, indigo: { fabric: "#5e78a4" }, mustard: { fabric: "#d4a840" } },
      paint: (B, R) => { const K3 = ["1322", "2123", "3222"], K2 = ["123", "322"], K = B.three ? K3 : K2, P = B.three ? 4 : cp(B, 5, 3), Q = K.length, A = { 1: 0.8, 2: 0.55, 3: 0.32 };
        each(B, (x, y, X, Y) => B.tone(R.fabric, A[K[md(Y, Q)][mn(K[0].length - 1, md(X, P))]] + (hash(md(fl(X / P), 99), 3) - 0.5) * 0.06, X, Y)); } });
    mat({ id: "fab_wool_felt", label: "Felted wool", fam: FAB, surf: "material", params: {}, regions: { fabric: "t3Felt" },
      presets: { moss: { fabric: "#788c56" }, red: { fabric: "#9c3a48" }, grey: { fabric: "#8c8a88" }, mustard: { fabric: "#d4a840" }, navy: { fabric: "#43597e" } },
      paint: (B, R) => each(B, (x, y, X, Y) => { let a = 0.55 + pn(x * 2, y * 2, 4) * 0.07; const h = ch(X, Y, 11); if (h > 0.985) a = 0.78; else if (h < 0.012) a = 0.32; return B.tone(R.fabric, a, X, Y); }) });
    // homespun twill: diagonal ribs and slubs
    mat({ id: "fab_twill", label: "Homespun twill", fam: FAB, surf: "material", params: {}, regions: { fabric: "t3Butternut" },
      presets: { butternut: { fabric: "#b89660" }, indigo: { fabric: "#5e78a4" }, grey: { fabric: "#9c9c98" }, madder: { fabric: "#b4544a" } },
      paint: (B, R) => { const P = cp(B, 4, 4); each(B, (x, y, X, Y) => { const d = md(X + Y, P); let a = 0.56 + (hash(md(Y, 300), 2) - 0.5) * 0.1; if (d === 0) a = B.three ? 0.38 : 0.32; else if (d === 1 && B.three) a += 0.08; return B.tone(R.fabric, a + slub(B, X, Y, 12), X, Y); }); } });
    // corduroy: ridged wales lit along their top edge
    mat({ id: "fab_corduroy", label: "Corduroy", fam: FAB, surf: "material", params: { wale: 4, dir: "y" }, choices: { wale: [2, 4, 5], dir: ["x", "y"] }, regions: { fabric: "t3Tobacco" },
      presets: { tobacco: { fabric: "#a07a46" }, rust: { fabric: "#b0643a" }, olive: { fabric: "#7c8a50" }, navy: { fabric: "#43597e" } },
      paint: (B, R, p) => { const P = cp(B, p.wale ?? 4, B.three ? 2 : 3), vert = (p.dir ?? "y") === "y"; each(B, (x, y, X, Y) => { const j = md(vert ? X : Y, P); let a = 0.56; if (j === P - 1) a = P <= 2 ? 0.38 : 0.3; else if (j === 0 && P > 2) a = 0.8; return B.tone(R.fabric, a + (B.three ? pn(x, y, 6) * 0.04 : 0), X, Y); }); } });
    // velvet: a soft pile sheen and crush marks
    mat({ id: "fab_velvet", label: "Velvet", fam: FAB, surf: "material", params: { sheen: 0.5 }, regions: { fabric: "t3Velvet" },
      presets: { "GrandPip red": { fabric: "#9c3a48" }, green: { fabric: "#52744a" }, blue: { fabric: "#4e6088" }, plum: { fabric: "#8c6280" }, gold: { fabric: "#d2a24c" } },
      paint: (B, R, p) => { const s = p.sheen ?? 0.5; each(B, (x, y, X, Y) => { let a = 0.55 + (fbm(x, y, 7) - 0.5) * 0.9 * (0.4 + s); return B.tone(R.fabric, a, X, Y); }); } });

    // ================================================================================================ quilt blocks
    const seam = (B, lx, ly, P) => B.three && (lx === P - 1 || ly === P - 1);
    mat({ id: "fab_quilt_ninepatch", label: "Nine-patch", fam: QUI, surf: "pattern", params: { size: 10 }, choices: { size: [8, 10, 16] }, regions: { fabric: "t3Madder", fabric2: "t3Indigo", linen: "t3Cream" },
      presets: { "red and blue": { fabric: "#b4544a", fabric2: "#5e78a4" }, "pink and green": { fabric: "#e0968a", fabric2: "#7c8a50" }, "brown and mustard": { fabric: "#8a6648", fabric2: "#d4a840" } },
      paint: (B, R, p) => { const P = cp2(B, p.size ?? 10, 6); each(B, (x, y, X, Y) => { const bx = fl(X / P), by = fl(Y / P), lx = X - bx * P, ly = Y - by * P; let Rr, a = 0.55; if ((bx + by) & 1) { Rr = R.fabric; } else { const i = fl((lx * 3) / P), j = fl((ly * 3) / P); Rr = (i + j) & 1 ? R.linen : R.fabric2; } if (seam(B, lx, ly, P)) a = 0.36; return B.tone(Rr, a + slub(B, X, Y, 13), X, Y); }); } });
    mat({ id: "fab_quilt_logcabin", label: "Log cabin", fam: QUI, surf: "pattern", params: { size: 16 }, choices: { size: [10, 16, 20] }, regions: { fabric: "t3Brown", fabric2: "t3Madder", fabric3: "t3Mustard", linen: "t3Cream" },
      presets: { "barn red": { fabric: "#8a6648", fabric2: "#b4544a" }, blues: { fabric: "#43597e", fabric2: "#5e78a4", fabric3: "#b4544a" }, greens: { fabric: "#5a6638", fabric2: "#94ac7e" } },
      paint: (B, R, p) => { const P = cp2(B, p.size ?? 16, 8), rw = mx(1, P / 8); each(B, (x, y, X, Y) => { const bx = fl(X / P), by = fl(Y / P); let lx = X - bx * P, ly = Y - by * P; if ((bx + by) & 1) lx = P - 1 - lx; const c = (P - 1) / 2, ring = fl(mx(ab(lx - c), ab(ly - c)) / rw + 0.001); if (ring === 0) return B.tone(R.fabric3, 0.55, X, Y); const light = (lx - c) + (ly - c) < 0; const Rr = light ? (ring & 1 ? R.linen : R.linen) : (ring & 1 ? R.fabric : R.fabric2), a = light ? (ring & 1 ? 0.58 : 0.42) : 0.55; return B.tone(Rr, a, X, Y); }); } });
    mat({ id: "fab_quilt_geese", label: "Flying geese", fam: QUI, surf: "pattern", params: { size: 10 }, choices: { size: [8, 10, 16] }, regions: { fabric: "t3Indigo", fabric2: "t3Madder", linen: "t3Cream", fabric3: "t3Sage" },
      presets: { "indigo and red": { fabric: "#5e78a4", fabric2: "#b4544a" }, "brown and gold": { fabric: "#8a6648", fabric2: "#d4a840" }, "green and rose": { fabric: "#7c8a50", fabric2: "#e0968a" } },
      paint: (B, R, p) => { const P = cp(B, p.size ?? 10, 6), Q = cp(B, (p.size ?? 10) * 0.5, 3), gw = Math.round(P * 0.8); each(B, (x, y, X, Y) => { const lx = md(X, P), ly = md(Y, Q), row = fl(Y / Q), col = fl(X / P); if (lx >= gw) return B.tone(R.fabric3, 0.55, X, Y); const c = (gw - 1) / 2, t = (ly + 0.5) / Q; if (ab(lx - c) < t * gw / 2 + 0.01) return B.tone(hash(row, col * 3 + 1) < 0.5 ? R.fabric : R.fabric2, ly === Q - 1 && B.three ? 0.36 : 0.55, X, Y); return B.tone(R.linen, 0.58, X, Y); }); } });
    mat({ id: "fab_quilt_star", label: "Sawtooth star", fam: QUI, surf: "pattern", params: { size: 20 }, choices: { size: [10, 16, 20] }, regions: { fabric: "t3Madder", linen: "t3Cream", fabric2: "t3Mustard", fabric3: "t3Indigo" },
      presets: { "red star": { fabric: "#b4544a" }, "blue star": { fabric: "#5e78a4", fabric2: "#b4544a", fabric3: "#8a6648" }, "green star": { fabric: "#7c8a50", fabric2: "#e0968a" } },
      paint: (B, R, p) => { const P = cp(B, p.size ?? 20, 8); each(B, (x, y, X, Y) => { const lx = md(X, P), ly = md(Y, P); if (B.three && (lx === 0 || ly === 0)) return B.tone(R.fabric3, 0.5, X, Y); const a = ((lx + 0.5) / P) * 4, b = ((ly + 0.5) / P) * 4; const inA = ab(a - 2) < 1, inB = ab(b - 2) < 1; if (inA && inB) return B.tone(R.fabric2, 0.55, X, Y); if (inA || inB) { const t = inA ? (b < 2 ? b : 4 - b) : (a < 2 ? a : 4 - a), s = inA ? a - 1 : b - 1; if (ab(s - 1) < t) return B.tone(R.fabric, 0.55, X, Y); } return B.tone(R.linen, 0.58, X, Y); }); } });
    mat({ id: "fab_quilt_crazy", label: "Crazy quilt", fam: QUI, surf: "pattern", params: { size: 8 }, choices: { size: [8, 10, 16] }, regions: { fabric: "t3Velvet", fabric2: "t3Teal", fabric3: "t3Mustard", linen: "t3Plum", detail: "t3Mustard" },
      presets: { "Victorian": { fabric: "#9c3a48", fabric2: "#5e9890" }, "homespun": { fabric: "#b4544a", fabric2: "#5e78a4", fabric3: "#94ac7e", linen: "#f2e8d2" }, "dark silks": { fabric: "#2c3a56", fabric2: "#4c1822", linen: "#3c4426" } },
      paint: (B, R, p) => { const g = [8, 10, 16].includes(p.size) ? p.size : 8, RR = [R.fabric, R.fabric2, R.fabric3, R.linen, R.fabric]; each(B, (x, y, X, Y, q) => { const c = vor(x, y, g, 61, 0.95); if (c.edge < 0.45 * q) return B.tone(R.detail, B.three && (X + Y) & 1 ? 0.55 : 0.8, X, Y); const Rr = RR[fl(hash(c.id, 63) * 5)]; let a = 0.5 + hash(c.id, 64) * 0.12; if (B.three && c.edge < 1.2 * q) a += c.dx + c.dy < 0 ? 0.1 : -0.1; return B.tone(Rr, a, X, Y); }); } });

    // ================================================================================================ leather and fur
    mat({ id: "fab_leather", label: "Leather (smooth)", fam: LEA, surf: "material", params: { sheen: 0.5 }, regions: { fabric: "t3Leather" },
      presets: { saddle: { fabric: "#9a6638" }, oxblood: { fabric: "#742834" }, black: { fabric: "#48444e" }, tan: { fabric: "#c08a5a" }, "bottle green": { fabric: "#52744a" } },
      paint: (B, R, p) => each(B, (x, y, X, Y) => { let a = 0.53 + (fbm(x, y, 12) - 0.5) * 0.12; if (fbm(x, y, 13) > 0.8 - (p.sheen ?? 0.5) * 0.12) a = 0.8; const h = ch(X, Y, 14); if (B.three && h < 0.05) a -= 0.12; return B.tone(R.fabric, a, X, Y); }) });
    mat({ id: "fab_leather_tooled", label: "Leather (tooled)", fam: LEA, surf: "pattern", params: { size: 4 }, choices: { size: [4, 5, 8] }, regions: { fabric: "t3Leather" },
      presets: { saddle: { fabric: "#9a6638" }, tan: { fabric: "#c08a5a" }, dark: { fabric: "#644432" } },
      paint: (B, R, p) => { const P = cp2(B, p.size ?? 4, 3); each(B, (x, y, X, Y) => { const bx = fl(X / P), by = fl(Y / P), lx = X - bx * P, ly = Y - by * P, hz = (bx + by) & 1, j = hz ? ly : lx; let a = 0.55 + pn(x, y, 15) * 0.05; if (j === 1) a = 0.3; else if (j === 2 && B.three) a = 0.66; if (lx === 0 && ly === 0) a = 0.28; return B.tone(R.fabric, a, X, Y); }); } });
    mat({ id: "fab_leather_worn", label: "Leather (worn, cracked)", fam: LEA, surf: "material", params: { wear: 0.5 }, regions: { fabric: "t3LeatherDark" },
      presets: { "old brown": { fabric: "#644432" }, oxblood: { fabric: "#742834" }, saddle: { fabric: "#9a6638" }, black: { fabric: "#48444e" } },
      paint: (B, R, p) => { const w = p.wear ?? 0.5; each(B, (x, y, X, Y, q) => { const c = vor(x, y, 8, 71, 0.9), worn = (fbm(x, y, 72) - 0.5) * 2.2 + w - 0.55; let a = 0.54 + hash(c.id, 73) * 0.06; if (worn > 0) a += mn(0.24, worn * 0.5); if (c.edge < 0.45 * q && pn(x * 2, y * 2, 74) > 0.2 - w) a = 0.22; else if (B.three && c.edge < 1.2 && c.dx + c.dy < 0 && worn > 0.1) a += 0.1; return B.tone(R.fabric, a, X, Y); }); } });
    mat({ id: "fab_sheepskin", label: "Sheepskin", fam: LEA, surf: "material", params: { curl: 4 }, choices: { curl: [4, 5, 8] }, regions: { fabric: "t3Fleece" },
      presets: { cream: { fabric: "#efe6d2" }, "brown sheep": { fabric: "#8a6648" }, grey: { fabric: "#aca8a0" }, black: { fabric: "#48444e" } },
      paint: (B, R, p) => { const g = [4, 5, 8].includes(p.curl) ? p.curl : 4, g2 = B.three ? g : mx(5, g); each(B, (x, y, X, Y, q) => { const c = vor(x, y, g2, 81, 0.9); let a = 0.6 - ((c.dx + c.dy) / g2) * 0.3; if (c.edge < 0.42 * q) a = 0.3; if (B.three && ch(X, Y, 82) > 0.95) a += 0.12; return B.tone(R.fabric, a, X, Y); }); } });
    mat({ id: "fab_fur", label: "Fur pelt", fam: LEA, surf: "material", params: { dir: "y" }, choices: { dir: ["x", "y"] }, regions: { fabric: "t3Fur" },
      presets: { beaver: { fabric: "#94704c" }, fox: { fabric: "#c47a42" }, wolf: { fabric: "#8c8a88" }, bear: { fabric: "#4c3a2e" } },
      paint: (B, R, p) => { const vert = (p.dir ?? "y") === "y", L = cp(B, 8, 5); each(B, (x, y, X, Y) => { const a0 = vert ? X : Y, b0 = vert ? Y : X, off = fl(hash(md(a0, 999), 91) * L), t = md(b0 + off, L); let a = 0.55 + pn(x, y, 92) * 0.08; if (t === 0) a = 0.78; else if (t === L - 1) a = 0.32; if (md(a0, 2) === 1 && t === 1) a = 0.55; return B.tone(R.fabric, a, X, Y); }); } });

    // ================================================================================================ metals
    const MET = "Metals";
    mat({ id: "met_iron", label: "Wrought iron", fam: MET, surf: "material", params: {}, regions: { metal: "t3Iron" },
      presets: { black: { metal: "#55535e" }, blued: { metal: "#4e5a72" }, "forge grey": { metal: "#6e6c72" } },
      paint: (B, R) => each(B, (x, y, X, Y, q) => { const c = vor(x, y, 8, 101, 0.8); let a = 0.53 + pn(x, y, 102) * 0.05 + (B.three ? ((c.dx + c.dy) / 8) * 0.12 : 0); if (md(x + y + (fbm(x, y, 103) - 0.5) * 6, 40) < mx(1, q)) a = 0.76; const h = ch(X, Y, 105); if (B.three && h < 0.025) a = 0.3; return B.tone(R.metal, a, X, Y); }) });
    mat({ id: "met_iron_rust", label: "Rusted iron", fam: MET, surf: "material", params: { rust: 0.45 }, regions: { metal: "t3Iron", metal2: "t3Rust" },
      presets: { "iron and rust": { metal: "#55535e", metal2: "#b0643a" }, "dark rust": { metal: "#55535e", metal2: "#84462a" }, "orange rust": { metal: "#6e6c72", metal2: "#c87a4c" } },
      paint: (B, R, p) => { const th = 0.97 - (p.rust ?? 0.45) * 0.85; each(B, (x, y, X, Y) => { const r = blot(x, y, X, Y, 111); if (r > th) { const h = ch(X, Y, 114); return B.tone(R.metal2, 0.52 + (h > 0.82 ? 0.28 : h < 0.12 ? -0.26 : 0) - (r - th > 0.15 ? 0.06 : 0), X, Y); } if (r > th - 0.035) return B.tone(R.metal, 0.32, X, Y); let a = 0.54 + (fbm(x, y, 115) - 0.5) * 0.1; return B.tone(R.metal, a, X, Y); }); } });
    mat({ id: "met_iron_cast", label: "Cast iron (pitted)", fam: MET, surf: "material", params: { pits: 0.4 }, regions: { metal: "t3CastIron" },
      presets: { black: { metal: "#4c4a52" }, grey: { metal: "#6e6c72" }, "stove black": { metal: "#3a3944" } },
      paint: (B, R, p) => { const g = B.three ? 4 : 5; each(B, (x, y, X, Y, q) => { const c = vor(x, y, g, 121, 1); let a = 0.53 + pn(x, y, 122) * 0.05; if (hash(c.id, 123) < (p.pits ?? 0.4)) { if (c.d1 < 0.55 * q) a = 0.24; else if (B.three && c.d1 < 1.4 && c.dx + c.dy > 0.4) a = 0.72; } if (B.three && ch(X, Y, 124) > 0.97) a += 0.15; return B.tone(R.metal, a, X, Y); }); } });
    // a polished metal: mostly the base, one narrow diagonal highlight and a soft reflected dark band per 40 px, faint
    // brushing, the odd glint; o: { base, hi (highlight width), lo (dark band width), glint, mottle (tarnish 0…1) }
    const polished = (B, R, s, o) => each(B, (x, y, X, Y, q) => { const n = fbm(x, y, s), d = md(x + y + (n - 0.5) * 6, 40); let a = (o.base ?? 0.55) + (n - 0.5) * 0.1 + (B.three && hash(md(fl(y), TT), s) > 0.9 ? 0.06 : 0); if (d < mx(o.hi ?? 1.6, q * 1.2)) a = 0.82; else if (d >= 20 && d < 20 + mx(o.lo ?? 3, q)) a = 0.34; if (B.three && ch(X, Y, s) > (o.glint ?? 0.99)) a = 0.9; if (o.mottle && blot(x, y, X, Y, s + 5) < 0.18 + o.mottle * 0.2) a = mn(a, 0.36); return B.tone(R.metal, a, X, Y); });
    mat({ id: "met_brass", label: "Brass (polished)", fam: MET, surf: "material", params: {}, regions: { metal: "t3Brass" },
      presets: { brass: { metal: "#d4b052" }, bright: { metal: "#e0bc5a" }, "old gold": { metal: "#b08c36" } }, paint: (B, R) => polished(B, R, 131, {}) });
    mat({ id: "met_brass_tarnished", label: "Brass (tarnished)", fam: MET, surf: "material", params: { tarnish: 0.5 }, regions: { metal: "t3BrassOld" },
      presets: { tarnished: { metal: "#a08a50" }, "dark bronze": { metal: "#786638" }, "olive brass": { metal: "#9a9050" } }, paint: (B, R, p) => polished(B, R, 141, { base: 0.5, hi: 1, lo: 0, glint: 0.996, mottle: p.tarnish ?? 0.5 }) });
    mat({ id: "met_copper", label: "Copper", fam: MET, surf: "material", params: {}, regions: { metal: "t3Copper" },
      presets: { copper: { metal: "#c87a4c" }, "new penny": { metal: "#e08a5a" }, "dark copper": { metal: "#985634" } }, paint: (B, R) => polished(B, R, 151, { mottle: 0.2 }) });
    mat({ id: "met_copper_verdigris", label: "Copper with verdigris", fam: MET, surf: "material", params: { verdigris: 0.45 }, regions: { metal: "t3Copper", metal2: "t3Verdigris" },
      presets: { "copper and green": { metal: "#c87a4c", metal2: "#72b49c" }, "dark copper": { metal: "#985634", metal2: "#4e8a76" }, "bronze": { metal: "#a08a50", metal2: "#72b49c" } },
      paint: (B, R, p) => { const th = 0.97 - (p.verdigris ?? 0.45) * 0.85; each(B, (x, y, X, Y) => { const r = blot(x, y, X, Y, 161); if (r > th) { const h = ch(X, Y, 164); return B.tone(R.metal2, 0.55 + (h > 0.85 ? 0.25 : h < 0.1 ? -0.22 : 0), X, Y); } let a = 0.52 + (fbm(x, y, 165) - 0.5) * 0.1; if (r > th - 0.035) a = 0.32; else if (md(x + y, 40) < 1.6) a = 0.8; return B.tone(R.metal, a, X, Y); }); } });
    mat({ id: "met_tin", label: "Tin", fam: MET, surf: "material", params: {}, regions: { metal: "t3Tin" },
      presets: { tin: { metal: "#c8ccd0" }, "dull tin": { metal: "#aeb2b6" }, "warm tin": { metal: "#cfc8bc" } }, paint: (B, R) => polished(B, R, 171, { hi: 1.2, lo: 2 }) });
    mat({ id: "met_tin_punched", label: "Punched tin", fam: MET, surf: "pattern", params: { size: 10 }, choices: { size: [8, 10, 16] }, regions: { metal: "t3Tin" },
      presets: { tin: { metal: "#c8ccd0" }, copper: { metal: "#c87a4c" }, "painted black": { metal: "#55535e" } },
      paint: (B, R, p) => motifs(B, R, { m3: ["...o...", "..o.o..", ".o...o.", "o..x..o", ".o...o.", "..o.o..", "...o..."], m2: ["..o..", ".o.o.", "o...o", ".o.o.", "..o.."], size: p.size ?? 10, gap: 1,
        map: { o: ["metal", 0.08], x: ["metal", 0.3] }, ground: (x, y, X, Y) => B.tone(R.metal, md(x + y, 40) < 1.6 ? 0.82 : 0.56, X, Y) }) });
    mat({ id: "met_silver", label: "Silver", fam: MET, surf: "material", params: {}, regions: { metal: "t3Silver" },
      presets: { silver: { metal: "#d4d6dc" }, "warm silver": { metal: "#d8d4cc" }, "tarnished": { metal: "#a6aab4" } }, paint: (B, R) => polished(B, R, 181, { base: 0.58, hi: 2.4, lo: 4, glint: 0.98 }) });
    mat({ id: "met_pewter", label: "Pewter", fam: MET, surf: "material", params: {}, regions: { metal: "t3Pewter" },
      presets: { pewter: { metal: "#9c9c98" }, dark: { metal: "#767672" }, "bright pewter": { metal: "#b4b4b0" } },
      paint: (B, R) => each(B, (x, y, X, Y) => { let a = 0.53 + pn(x, y, 191) * 0.08; if (pn(x * 2, y * 2, 192) < -0.75) a = 0.38; else if (pn(x, y, 193) > 0.88) a = 0.76; return B.tone(R.metal, a, X, Y); }) });
    mat({ id: "met_gilt", label: "Gold / gilt", fam: MET, surf: "material", params: { wear: 0.15 }, regions: { metal: "t3Gold", metal2: "t3Bole" },
      presets: { gilt: { metal: "#e0bc5a" }, "pale gold": { metal: "#f0d070" }, "red gold": { metal: "#d4a050", metal2: "#78382e" } },
      paint: (B, R, p) => { const th = 0.97 - (p.wear ?? 0.15) * 0.85; each(B, (x, y, X, Y) => { const r = blot(x, y, X, Y, 201); if (r > th) return B.tone(R.metal2, 0.5, X, Y); const d = md(x + y + (fbm(x, y, 204) - 0.5) * 6, 40); let a = 0.56; if (d < 2) a = 0.82; else if (d >= 20 && d < 23) a = 0.34; if (B.three && ch(X, Y, 205) > 0.98) a = 0.9; return B.tone(R.metal, a, X, Y); }); } });
    mat({ id: "met_galvanized", label: "Galvanized (spangled)", fam: MET, surf: "material", params: { spangle: 10 }, choices: { spangle: [8, 10, 16] }, regions: { metal: "t3Galv" },
      presets: { zinc: { metal: "#b8bec2" }, "old zinc": { metal: "#9aa0a4" }, "bright": { metal: "#c8ced2" } },
      paint: (B, R, p) => { const g = [8, 10, 16].includes(p.spangle) ? p.spangle : 10; each(B, (x, y, X, Y, q) => { const c = vor(x, y, g, 211, 0.95); let a = 0.44 + hash(c.id, 212) * 0.32; if (B.three && md(fl(c.dx * 0.7 + c.dy * 1.3 + hash(c.id, 213) * 9), 3) === 0) a += 0.05; if (c.edge < 0.35 * q && B.three) a = 0.42; return B.tone(R.metal, a, X, Y); }); } });
    mat({ id: "met_hammered", label: "Hammered metal", fam: MET, surf: "material", params: { dent: 4 }, choices: { dent: [4, 5, 8] }, regions: { metal: "t3Pewter" },
      presets: { pewter: { metal: "#9c9c98" }, copper: { metal: "#c87a4c" }, brass: { metal: "#d4b052" }, iron: { metal: "#55535e" }, silver: { metal: "#d4d6dc" } },
      paint: (B, R, p) => { const g0 = [4, 5, 8].includes(p.dent) ? p.dent : 4, g = B.three ? g0 : mx(5, g0); each(B, (x, y, X, Y, q) => { const c = vor(x, y, g, 221, 0.9); let a = 0.55 + ((c.dx + c.dy) / g) * 0.26; if (c.edge < 0.4 * q && B.three) a = 0.6; return B.tone(R.metal, a, X, Y); }); } });
    // Moonsteel: the one magic metal, pale blue-silver with a soft starry shimmer
    mat({ id: "met_moonsteel", label: "Moonsteel", fam: MET, surf: "material", params: { shimmer: 0.5 }, regions: { metal: "t3Moon", metal2: "t3MoonGlow" },
      presets: { moonsteel: { metal: "#c8d8ec" }, "dusk": { metal: "#aab4d8", metal2: "#e4dcff" }, "frost": { metal: "#d4e4ec", metal2: "#e6fbff" } },
      paint: (B, R, p) => { const s = p.shimmer ?? 0.5; each(B, (x, y, X, Y, q) => { const c = vor(x, y, 10, 231, 0.9), hs = hash(c.id, 232); if (hs < 0.35 * (0.4 + s)) { if (c.d1 < 0.5 * q) return B.tone(R.metal2, 0.9, X, Y); if (hs < 0.14 * (0.4 + s) && ((ab(c.dx) < 0.5 * q && ab(c.dy) < 1.6 * q) || (ab(c.dy) < 0.5 * q && ab(c.dx) < 1.6 * q))) return B.tone(R.metal2, 0.55, X, Y); } const n = fbm(x, y, 233), d = md(x + y + (n - 0.5) * 10, 40); if (d < 2.5) return B.tone(R.metal2, 0.8, X, Y); if (d < 4.5 && B.three) return B.tone(R.metal2, (X + Y) & 1 ? 0.55 : 0.8, X, Y); if (n > 0.66 && B.three && (X + Y) & 1) return B.tone(R.metal2, 0.55, X, Y); let a = 0.55 + (n - 0.5) * 0.12; if (d >= 22 && d < 24) a = 0.38; return B.tone(R.metal, a, X, Y); }); } });

    // ================================================================================================ glass
    const GLS = "Glass";
    const glassy = (B, R, o) => each(B, (x, y, X, Y, q) => {
      let a = 0.55 + (o.pool && fbm(x, y, o.seed) < 0.24 ? -0.2 : 0);
      const d = md(x + y, 40);
      if (d >= 6 && d < 6 + 2 * q) a = 0.85; else if (d >= 9 && d < 9 + q && B.three) a = 0.78;
      if (o.wave) { const w = Math.sin((y + 2.2 * Math.sin((x * TAU * 2) / TT + (y * TAU) / TT)) * (TAU * 8) / TT); if (w > 0.9) a = mx(a, 0.76); else if (w < -0.94 && B.three) a = mn(a, 0.38); }
      if (o.bubbles) { const c = vor(x, y, 10, o.seed + 1, 1); if (hash(c.id, o.seed + 2) < o.bubbles && c.d1 < 0.55 * q) a = 0.85; }
      return B.tone(R.glass, a, X, Y);
    });
    mat({ id: "gls_clear", label: "Clear glass", fam: GLS, surf: "material", params: {}, regions: { glass: "t3Glass" },
      presets: { clear: { glass: "#cfe6e8" }, "aqua": { glass: "#b4dcd8" }, "smoky": { glass: "#b4b8bc" } }, paint: (B, R) => glassy(B, R, { seed: 301 }) });
    mat({ id: "gls_wavy", label: "Wavy old glass", fam: GLS, surf: "material", params: {}, regions: { glass: "t3Glass" },
      presets: { clear: { glass: "#cfe6e8" }, "lavender": { glass: "#d4cce6" }, "aqua": { glass: "#b4dcd8" } }, paint: (B, R) => glassy(B, R, { seed: 311, wave: true, bubbles: 0.3 }) });
    mat({ id: "gls_frosted", label: "Frosted glass", fam: GLS, surf: "material", params: {}, regions: { glass: "t3Glass" },
      presets: { white: { glass: "#e4eef0" }, clear: { glass: "#cfe6e8" }, "pale green": { glass: "#cfe4d0" } },
      paint: (B, R) => each(B, (x, y, X, Y) => { const h = ch(X, Y, 321); return B.tone(R.glass, h > 0.8 ? 0.78 : h < 0.03 ? 0.38 : 0.56, X, Y); }) });
    mat({ id: "gls_green", label: "Bottle green glass", fam: GLS, surf: "material", params: {}, regions: { glass: "t3GlassGreen" },
      presets: { green: { glass: "#6ea26a" }, "dark green": { glass: "#4a7c4c" }, "cobalt": { glass: "#4e6ea4" } }, paint: (B, R) => glassy(B, R, { seed: 331, pool: true, bubbles: 0.35 }) });
    mat({ id: "gls_amber", label: "Amber glass", fam: GLS, surf: "material", params: {}, regions: { glass: "t3GlassAmber" },
      presets: { amber: { glass: "#d4923c" }, "brown": { glass: "#a4682a" }, "honey": { glass: "#e4b060" } }, paint: (B, R) => glassy(B, R, { seed: 341, pool: true, bubbles: 0.25 }) });
    mat({ id: "gls_milk", label: "Milk glass", fam: GLS, surf: "material", params: {}, regions: { glass: "t3MilkGlass" },
      presets: { white: { glass: "#f2f0ea" }, jadeite: { glass: "#b4d8b8" }, "pink": { glass: "#f0d0cc" } },
      paint: (B, R) => each(B, (x, y, X, Y) => { let a = 0.56 + pn(x, y, 351) * 0.06; const d = md(x + y, 40); if (d >= 6 && d < 9) a = B.three && (X + Y) & 1 ? 0.7 : 0.8; return B.tone(R.glass, a, X, Y); }) });
    mat({ id: "gls_leaded", label: "Leaded / stained glass", fam: GLS, surf: "pattern", params: { size: 16, colour: 0.3 }, choices: { size: [10, 16, 20] }, regions: { glass: "t3Glass", glass2: "t3GlassRuby", glass3: "t3GlassBlue", metal: "t3Lead" },
      presets: { "clear diamonds": { glass: "#cfe6e8" }, "church": { glass: "#e4b060", glass2: "#c05458", glass3: "#6e92cc" }, "green and gold": { glass: "#a8d0a0", glass2: "#e4b060", glass3: "#6ea26a" } },
      paint: (B, R, p) => { const P = [10, 16, 20].includes(p.size) ? p.size : 16, cr = p.colour ?? 0.3; each(B, (x, y, X, Y, q) => { const f1 = 2 * x + y, f2 = 2 * x - y + TT * 4, m1 = md(f1, P), m2 = md(f2, P), lw = 2 * q; if (m1 < lw || m2 < lw) { const lit = m1 < lw * 0.4 || m2 < lw * 0.4; return B.tone(R.metal, lit && B.three ? 0.7 : 0.45, X, Y); } const i1 = fl(f1 / P), i2 = fl(f2 / P), h = hash(md(i1 + i2, (TT * 4) / P), md(i1 - i2, (TT * 2) / P)); const Rr = h < cr * 0.5 ? R.glass2 : h < cr ? R.glass3 : R.glass; let a = 0.55; if (m1 < lw + q * 1.5 && B.three) a = 0.78; return B.tone(Rr, a, X, Y); }); } });

    // ================================================================================================ glazes
    const GLZ = "Glazes";
    const gloss = (B, x, y, X, Y) => { const d = md(x + y, 40); return d >= 5 && d < 7 ? 0.84 : 0; };
    mat({ id: "glz_saltglaze", label: "Salt-glaze stoneware", fam: GLZ, surf: "material", params: { speckle: 0.5 }, regions: { ceramic: "t3SaltGlaze", ceramic2: "t3Brown" },
      presets: { grey: { ceramic: "#ccbc98" }, "brown dip": { ceramic: "#a88a64" }, "buff": { ceramic: "#dcc8a0" } },
      paint: (B, R, p) => each(B, (x, y, X, Y) => { const h = ch(X, Y, 401); if (h < 0.016 * (p.speckle ?? 0.5) * 2) return B.tone(R.ceramic2, 0.4, X, Y); let a = 0.55 + (fbm(x, y, 402) - 0.5) * 0.14; if (B.three) { if (h > 0.93) a += 0.2; else if (h > 0.86 && h < 0.89) a -= 0.16; } const g = gloss(B, x, y, X, Y); return B.tone(R.ceramic, g || a, X, Y); }) });
    mat({ id: "glz_crackle", label: "Crackle glaze", fam: GLZ, surf: "material", params: { crackle: 8 }, choices: { crackle: [5, 8, 10] }, regions: { ceramic: "t3Crackle" },
      presets: { cream: { ceramic: "#ece4cc" }, celadon: { ceramic: "#a8c8a6" }, "pale blue": { ceramic: "#c4d4e4" } },
      paint: (B, R, p) => { const g = [5, 8, 10].includes(p.crackle) ? p.crackle : 8, g2 = B.three ? g : mx(8, g); each(B, (x, y, X, Y, q) => { const c = vor(x, y, g2, 411, 0.95); if (c.edge < 0.32 * q) return B.tone(R.ceramic, B.three ? 0.36 : 0.32, X, Y); return B.tone(R.ceramic, gloss(B, x, y, X, Y) || 0.57 + pn(x, y, 412) * 0.05, X, Y); }); } });
    mat({ id: "glz_flowblue", label: "Flow blue transfer", fam: GLZ, surf: "pattern", params: { size: 16 }, choices: { size: [10, 16, 20] }, regions: { ceramic: "t3Porcelain", ceramic2: "t3FlowBlue" },
      presets: { "flow blue": { ceramic2: "#5c78b8" }, "red transfer": { ceramic2: "#b4544a" }, "brown transfer": { ceramic2: "#8a6648" }, "green transfer": { ceramic2: "#52744a" } },
      paint: (B, R, p) => { const P = cp2(B, p.size ?? 16, 8); each(B, (x, y, X, Y) => { const r0 = fl(Y / P), sx = r0 & 1 ? P / 2 : 0, u = (md(X - sx, P) + 0.5) / P - 0.5, v = (md(Y, P) + 0.5) / P - 0.5, r = Math.hypot(u, v), th = Math.atan2(v, u); const pet = 0.2 + 0.08 * Math.cos(th * 5); const leaf = Math.hypot(u - 0.3, v + 0.28) < 0.1 || Math.hypot(u + 0.3, v - 0.3) < 0.09; if (r < 0.06) return B.tone(R.ceramic2, 0.3, X, Y); if (r < pet || leaf) return B.tone(R.ceramic2, 0.5, X, Y); if (r < pet + 0.1 || (B.three && (X + Y) & 1 && r < pet + 0.16)) return B.tone(R.ceramic2, 0.84, X, Y); return B.tone(R.ceramic, gloss(B, x, y, X, Y) || 0.56, X, Y); }); } });
    mat({ id: "glz_spongeware", label: "Spongeware", fam: GLZ, surf: "pattern", params: { size: 5, density: 0.5 }, choices: { size: [4, 5, 8, 10] }, regions: { ceramic: "t3Crock", ceramic2: "t3FlowBlue" },
      presets: { "blue on cream": { ceramic2: "#5c78b8" }, "brown on yellow": { ceramic: "#e4bc6c", ceramic2: "#8a6648" }, "green on cream": { ceramic2: "#52744a" } },
      paint: (B, R, p) => { const g = [4, 5, 8, 10].includes(p.size) ? p.size : 5, dn = p.density ?? 0.5; each(B, (x, y, X, Y) => { const n = vn(x, y, g, 421) * 0.55 + vn(x, y, g * 2, 423) * 0.15 + ch(X, Y, 421) * 0.3; if (n > 0.7 - dn * 0.2) return B.tone(R.ceramic2, ch(X, Y, 422) > 0.8 ? 0.84 : 0.5, X, Y); return B.tone(R.ceramic, gloss(B, x, y, X, Y) || 0.56, X, Y); }); } });
    mat({ id: "glz_yellowware", label: "Yellowware with bands", fam: GLZ, surf: "pattern", params: { band: 20 }, choices: { band: [10, 16, 20, 40] }, regions: { ceramic: "t3Yellowware", ceramic2: "t3Porcelain", detail: "t3FlowBlue" },
      presets: { "white and blue": { ceramic2: "#eef0f2", detail: "#5c78b8" }, "brown bands": { ceramic2: "#8a6648", detail: "#5a2e1e" }, "white only": { ceramic2: "#eef0f2", detail: "#eef0f2" } },
      paint: (B, R, p) => { const P = cp(B, p.band ?? 20, 8); each(B, (x, y, X, Y) => { const j = md(Y, P), w = mx(3, Math.round(P * 0.3)); if (j < w) { if (j === 1 || (j === w - 2 && w >= 4)) return B.tone(R.detail, 0.5, X, Y); return B.tone(R.ceramic2, 0.56, X, Y); } return B.tone(R.ceramic, gloss(B, x, y, X, Y) || 0.56 + pn(x, y, 431) * 0.05, X, Y); }); } });
    mat({ id: "glz_redware", label: "Redware slip trail", fam: GLZ, surf: "pattern", params: { size: 10 }, choices: { size: [8, 10, 16] }, regions: { ceramic: "t3Redware", ceramic2: "t3Slip" },
      presets: { redware: { ceramic: "#b0603e" }, "dark glaze": { ceramic: "#86442c" }, "green slip": { ceramic2: "#94ac7e" } },
      paint: (B, R, p) => { const Q = cp(B, p.size ?? 10, 6), wv = cp(B, 20, 10); each(B, (x, y, X, Y) => { const j = md(Y, Q), c = Math.round((Q - 1) / 2 + Math.sin(((X + 0.5) * TAU) / wv) * (Q * 0.22)); if (j === c) return B.tone(R.ceramic2, 0.55, X, Y); if (B.three && j === c + 1) return B.tone(R.ceramic, 0.34, X, Y); if (md(X + Math.round(wv / 4), wv) === 0 && (j === 0 || j === Q - 2)) return B.tone(R.ceramic2, 0.7, X, Y); return B.tone(R.ceramic, gloss(B, x, y, X, Y) || 0.55 + pn(x, y, 441) * 0.05, X, Y); }); } });
    mat({ id: "glz_graniteware", label: "Graniteware enamel", fam: GLZ, surf: "material", params: { speckle: 0.5 }, regions: { ceramic: "t3Enamel", ceramic2: "t3Porcelain" },
      presets: { blue: { ceramic: "#5f86b6" }, grey: { ceramic: "#8a8e96" }, "black": { ceramic: "#3a3c44" }, "green": { ceramic: "#5e8a6a" } },
      paint: (B, R, p) => each(B, (x, y, X, Y) => { const s = p.speckle ?? 0.5, n = pn(x * 2, y * 2, 451); if (ch(X, Y, 452) < 0.02 + s * 0.05 + mx(0, n) * 0.12) return B.tone(R.ceramic2, 0.55, X, Y); return B.tone(R.ceramic, gloss(B, x, y, X, Y) || 0.55 + n * 0.08, X, Y); }) });
    mat({ id: "glz_celadon", label: "Celadon / glossy glaze", fam: GLZ, surf: "material", params: {}, regions: { ceramic: "t3Celadon" },
      presets: { celadon: { ceramic: "#a8c8a6" }, "cream": { ceramic: "#ece4cc" }, "cobalt": { ceramic: "#5c78b8" }, "oxblood": { ceramic: "#9c3a48" }, "mustard": { ceramic: "#d4a840" } },
      paint: (B, R) => each(B, (x, y, X, Y) => { const n = fbm(x, y, 461); let a = 0.56 + (n - 0.5) * 0.12; return B.tone(R.ceramic, gloss(B, x, y, X, Y) || a, X, Y); }) });

    // ================================================================================================ woods
    // a continuous grain: u along the grain, v across; ring lines (1 px) on a warped field, normalised by its gradient so
    // they stay one pixel wide; the 2D look keeps every other line. o: { seed, sp (ring spacing, divides 80), warp, cath
    // (cathedral arches), knots, line / faint (line tones), lw, mottle, fx (extra field), post (B, R, p, ctx) → a | colour }
    function wood(B, R, p, o) {
      const alongX = (p.dir ?? "x") !== "y", fig = mx(0, mn(1.5, p.figure ?? 0.5)), sd = o.seed, s = (o.sp ?? 4) * (B.three ? 1 : 2), nR = TT / s;
      const kd = o.knots != null ? p.knots ?? o.knots : 0;
      const knotAt = (u, v) => { if (!kd) return null; const c = vor(u, v, 40, sd + 5, 0.7); return hash(c.id, sd + 9) < kd ? c : null; };
      const f = (u, v) => {
        let w = v + (0.4 + fig) * (o.warp ?? 3) * WV(u, v, sd);
        if (o.cath) { const ph = 0.9 * Math.sin((v * TAU * 2) / TT + sd); w += (0.3 + fig) * o.cath * (1 - ab(Math.sin((u * TAU) / TT + ph))) * (0.6 + 0.4 * Math.sin((v * TAU) / TT + sd * 1.3)); }
        if (kd) { const c = knotAt(u, v); if (c) w += 4 * Math.exp(-(c.dx * c.dx * 0.25 + c.dy * c.dy) / 9); }
        if (o.fx) w += o.fx(u, v);
        return w;
      };
      each(B, (x, y, X, Y, q) => {
        const u = alongX ? x : y, v = alongX ? y : x, F = f(u, v);
        const g = mx(0.3, Math.hypot(f(u + 0.5, v) - f(u - 0.5, v), f(u, v + 0.5) - f(u, v - 0.5)));
        const m = md(F, s), d = mn(m, s - m) / g, rn = md(fl(F / s), nR);
        let a = 0.52 + 0.07 * (m / s) + pn(x, y, sd) * 0.05 * (o.mottle ?? 1);
        if (d < (o.lw ?? 0.55) * (B.three ? 1 : q)) { if (hash(rn, sd) > (o.faint ?? 0.3)) a = o.line ?? 0.3; else if (B.three && !o.nofaint) a = 0.42; }
        if (kd) { const c = knotAt(u, v); if (c) { const kr = Math.hypot(c.dx * 0.6, c.dy); if (kr < 1.1 * mx(1, q * 0.8)) return B.tone(R.wood, 0.1, X, Y); if (kr < 2.1 * mx(1, q * 0.7)) return B.tone(R.wood, kr < 1.6 ? 0.24 : 0.34, X, Y); } }
        if (o.post) { const r = o.post(B, R, p, { x, y, u, v, X, Y, q, a, d, F, m, s, rn }); if (r != null) return typeof r === "number" && r < 2 ? B.tone(R.wood, r, X, Y) : r; }
        return B.tone(R.wood, a, X, Y);
      });
    }
    const WD = "Woods", WP = { dir: "x", figure: 0.5 }, WC = { dir: ["x", "y"] };
    const wd = (id, label, regions, presets, o, xp, xc) => mat({ id, label, fam: WD, surf: "material", params: Object.assign({}, WP, xp), choices: Object.assign({}, WC, xc), regions, presets, paint: (B, R, p) => wood(B, R, p, o) });
    const pores = (dens, tone) => (B, R, p, c) => (B.three && c.d > 0.7 && c.m / c.s < 0.4 && hash(md(fl(c.u / 2), 40), fl(c.v)) > 1 - dens ? tone : null);

    wd("wd_pine", "Pine (knotty)", { wood: "t3Pine" }, { pine: { wood: "#dcae72" }, "aged pine": { wood: "#c8904e" }, "scrubbed": { wood: "#e8d0a4" }, "heart pine": { wood: "#c88444" } }, { seed: 501, sp: 4, warp: 3, cath: 5, knots: 0.5 }, { knots: 0.5 });
    wd("wd_oak", "Oak (plain sawn)", { wood: "t3Oak" }, { oak: { wood: "#be9058" }, "white oak": { wood: "#c8a878" }, "fumed oak": { wood: "#8e6438" }, "golden oak": { wood: "#c88c48" } }, { seed: 511, sp: 4, warp: 2, cath: 9, post: pores(0.12, 0.4) });
    wd("wd_oak_quarter", "Oak (quarter-sawn)", { wood: "t3QsOak" }, { oak: { wood: "#b48a5a" }, "mission": { wood: "#7a5634" }, "light": { wood: "#ccaa7c" } },
      { seed: 521, sp: 4, warp: 0.7, faint: 0.5, post: (B, R, p, c) => { const cc = vor(c.u, c.v, 10, 523, 0.9), e = (cc.dx / 3.4) ** 2 + (cc.dy / (B.three ? 1.1 : 1.6)) ** 2; return e < 1 && hash(cc.id, 524) < (p.fleck ?? 0.45) ? (e < 0.5 || !B.three ? 0.8 : 0.7) : null; } }, { fleck: 0.45 });
    wd("wd_walnut", "Walnut", { wood: "t3Walnut" }, { walnut: { wood: "#7a523a" }, "black walnut": { wood: "#5e3e2c" }, "light walnut": { wood: "#9a7050" } }, { seed: 531, sp: 4, warp: 5, cath: 3, mottle: 2, faint: 0.45 });
    wd("wd_cherry", "Cherry", { wood: "t3Cherry" }, { cherry: { wood: "#aa6444" }, "aged cherry": { wood: "#8e4a32" }, "new cherry": { wood: "#c48460" } },
      { seed: 541, sp: 4, warp: 1.5, cath: 4, faint: 0.4, post: (B, R, p, c) => (B.three && hash(md(fl(c.u / 3), 27), fl(c.v)) > 0.985 ? 0.22 : null) });
    wd("wd_maple", "Maple", { wood: "t3Maple" }, { maple: { wood: "#e6c690" }, "amber maple": { wood: "#d4a868" }, "white maple": { wood: "#f0dcb8" } }, { seed: 551, sp: 5, warp: 1.5, cath: 3, line: 0.32, faint: 0.45, nofaint: true, mottle: 0.6 });
    wd("wd_maple_birdseye", "Birdseye maple", { wood: "t3Maple" }, { maple: { wood: "#e6c690" }, "amber": { wood: "#d4a868" } },
      { seed: 561, sp: 5, warp: 1.2, line: 0.32, faint: 0.55, nofaint: true, mottle: 0.6, post: (B, R, p, c) => { const e = vor(c.u, c.v, 8, 563, 0.9); if (hash(e.id, 564) > (p.eyes ?? 0.55)) return null; if (e.d1 < 0.6 * c.q) return 0.26; if (e.d1 < 1.7 * c.q && B.three) return e.dx + e.dy > 0 ? 0.76 : 0.42; return null; } }, { eyes: 0.55 });
    wd("wd_maple_curly", "Curly maple", { wood: "t3Maple" }, { maple: { wood: "#e6c690" }, "amber": { wood: "#d4a868" }, "tiger": { wood: "#cc9a58" } },
      { seed: 571, sp: 5, warp: 1, line: 0.32, faint: 0.6, nofaint: true, mottle: 0.5, post: (B, R, p, c) => { const n = B.three ? 10 : 5, t = Math.sin((c.u * TAU * n) / TT + 1.3 * Math.sin((c.v * TAU * 2) / TT + 571) + 0.8 * WV(c.u, c.v, 572)); return t > 0.8 ? c.a + 0.24 : null; } });
    wd("wd_ash", "Ash", { wood: "t3Ash" }, { ash: { wood: "#d6c094" }, "olive ash": { wood: "#b8a070" }, "grey ash": { wood: "#c0b49a" } }, { seed: 581, sp: 5, warp: 2, cath: 10, line: 0.26, faint: 0.12, post: pores(0.1, 0.38) });
    wd("wd_hickory", "Hickory", { wood: "t3Hickory", wood2: "t3HickoryHeart" }, { hickory: { wood: "#c8a26e", wood2: "#90603e" }, "pale": { wood: "#dcc08c", wood2: "#b48058" } },
      { seed: 591, sp: 4, warp: 3, cath: 4, post: (B, R, p, c) => (Math.sin((c.v * TAU * 5) / TT + 1.6 * WV(c.u, c.v, 594)) > 0.9 - (p.heart ?? 0.4) * 0.6 ? B.tone(R.wood2, c.a, c.X, c.Y) : null) }, { heart: 0.4 });
    wd("wd_mahogany", "Mahogany", { wood: "t3Mahogany" }, { mahogany: { wood: "#96503c" }, "Cuban": { wood: "#7a3a2c" }, "honduras": { wood: "#b06a4c" } },
      { seed: 601, sp: 4, warp: 1, faint: 0.5, post: (B, R, p, c) => { const r = Math.sin((c.v * TAU * 8) / TT + 1.5 * WV(c.u, c.v, 602)); return r > 0.45 ? c.a + 0.12 : null; } });
    wd("wd_rosewood", "Rosewood", { wood: "t3Rosewood" }, { rosewood: { wood: "#6a3628" }, "dark": { wood: "#4c241c" }, "purple heart": { wood: "#6e3a4a" } }, { seed: 611, sp: 4, warp: 4, cath: 2, line: 0.24, faint: 0.3, mottle: 1.5, post: (B, R, p, c) => (c.d < 0.6 * (B.three ? 1 : c.q) && hash(c.rn, 612) > 0.82 ? 0.08 : null) });
    wd("wd_cedar", "Cedar (aromatic)", { wood: "t3Cedar", wood2: "t3Sapwood" }, { cedar: { wood: "#b86a4a", wood2: "#e6c28c" }, "deep red": { wood: "#9c5038" }, "pale": { wood: "#cc8a64" } },
      { seed: 621, sp: 4, warp: 3, cath: 6, knots: 0.3, post: (B, R, p, c) => (Math.sin((c.v * TAU * 4) / TT + 1.6 * WV(c.u, c.v, 624)) > 1 - (p.streaks ?? 0.25) * 0.6 ? B.tone(R.wood2, c.a, c.X, c.Y) : null) }, { knots: 0.3, streaks: 0.25 });
    wd("wd_birch", "Birch", { wood: "t3Birch" }, { birch: { wood: "#ead6aa" }, "yellow birch": { wood: "#e2c088" }, "white": { wood: "#f2e4c8" } },
      { seed: 631, sp: 5, warp: 1, line: 0.32, faint: 0.6, nofaint: true, mottle: 0.5, post: (B, R, p, c) => (hash(md(fl(c.u / 3), 27), fl(c.v / c.q)) > 0.975 ? 0.28 : null) });
    wd("wd_burl", "Burl", { wood: "t3Burl" }, { "walnut burl": { wood: "#7a523a" }, "maple burl": { wood: "#d4a868" }, "elm burl": { wood: "#a87648" } },
      { seed: 641, sp: 4, warp: 6, faint: 0.25, mottle: 1.5, fx: (u, v) => 7 * pn(u, v, 642) + 3 * pn(u * 2, v * 2, 643),
        post: (B, R, p, c) => { const e = vor(c.u, c.v, 8, 644, 0.9); if (hash(e.id, 645) < (p.eyes ?? 0.6) && e.d1 < 0.6 * c.q) return 0.12; return null; } }, { eyes: 0.6 });
    wd("wd_chestnut", "Chestnut (wormy)", { wood: "t3Chestnut" }, { chestnut: { wood: "#a87444" }, "grey chestnut": { wood: "#9a8670" }, "dark": { wood: "#7e542e" } },
      { seed: 651, sp: 4, warp: 2, cath: 7, post: (B, R, p, c) => { const e = vor(c.u, c.v, 10, 653, 0.9); if (hash(e.id, 654) < (p.worm ?? 0.3)) { if (e.d1 < 0.6 * c.q) return 0.08; if (B.three && e.d1 < 1.4 && e.dx + e.dy > 0) return 0.75; } return null; } }, { worm: 0.3 });
    mat({ id: "wd_painted_worn", label: "Painted and worn", fam: WD, surf: "material", params: { dir: "x", figure: 0.5, wear: 0.35 }, choices: WC, regions: { paint: "t3MilkPaint", wood: "t3Pine" },
      presets: { "milk blue": { paint: "#86a4a8" }, "barn red": { paint: "#9e5c40" }, "sage": { paint: "#94ac7e" }, "mustard": { paint: "#d4a840" }, "cream": { paint: "#efe0bc" } },
      paint: (B, R, p) => wood(B, R, p, { seed: 661, sp: 4, warp: 2, cath: 4, post: (B2, R2, p2, c) => { const w = p2.wear ?? 0.35, wm = blot(c.x, c.y, c.X, c.Y, 662) * 0.6 + fbm(c.x, c.y, 663) * 0.4; const th = 0.92 - w * 0.75; if (wm > th) return null; if (wm > th - 0.025) return B2.tone(R2.paint, 0.8, c.X, c.Y); return B2.tone(R2.paint, 0.55 + (B2.three && c.d < 0.5 && hash(c.rn, 665) > 0.6 ? -0.12 : 0), c.X, c.Y); } }) });
    wd("wd_driftwood", "Driftwood (weathered)", { wood: "t3Drift" }, { "silver grey": { wood: "#aca8a0" }, "brown grey": { wood: "#9a8e80" }, "bleached": { wood: "#c8c2b4" } },
      { seed: 671, sp: 4, warp: 2.5, cath: 3, line: 0.26, faint: 0.15, post: (B, R, p, c) => { const k = md(c.v + 3 * WV(c.u, c.v, 672), 10); if (k < 0.5 * c.q && Math.sin((c.u * TAU * 3) / TT + (c.v * TAU * 5) / TT) > 0.3) return 0.1; if (B.three && k >= 0.5 && k < 1.5 && Math.sin((c.u * TAU * 3) / TT + (c.v * TAU * 5) / TT) > 0.3) return 0.74; return null; } });

    MT.LIST3_DONE = true;
    MT.extend(LIST, RAMPS);
    return true;
  }
  if (!build()) { const t0 = Date.now(); const tick = () => { if (!build() && Date.now() - t0 < 20000) setTimeout(tick, 50); }; setTimeout(tick, 0); }
})(typeof window !== "undefined" ? window : globalThis);
