// The asset-wave kit (tools/map-editor/PLAN.md P14, wave W2): the small helpers every new library file (art3d/lib-*3d.js and
// its art2d/lib-*2d.js twin) uses to define its pieces on the home library's voxel engine (art3d/furn-home3d.js,
// Village.FurnHome: model once, any of the 8 yaws, free scale, recolour by region) and register them in both styles.
//   Village.LibKit.def(lib, name, meta, build)   a piece: FurnHome's def() + the wave's extra meta (below); build(S, state, C)
//                                               exactly as in furn-home3d.js (S.box / cyl / vessel / ell / rod / torus / bill…)
//   Village.LibKit.register(lib, style)          registers every piece of that library in a style ("3d" here, "2d" from the twin)
//   meta (beyond FurnHome's): name, set, tags, round (one view serves all 8: rots ["S"]), anchor, surface (null when nothing
//     stands on it), regionMap { materialKey: standard region } (CATALOGUE "The colour-region standard"), palettes
//     { preset: { region: "#hex" } }, light (PLAN §8.1, for flames), layer ("small-object" for table pieces), era "1890s".
//   Flames read the look's "flame" ramp (so a flame recolours like any region); steam is a fixed-colour overlay.
// Needs art3d/furn-home3d.js first (the 2D twins need art2d/furn-home2d.js).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.LibKit) return;
  const I = V.Interior, FH = V.FurnHome;
  if (!I || !FH || !FH.def) { console.warn("lib-kit3d: needs art3d/furn-home3d.js first"); return; }
  const { sin, abs, min, max, floor, PI } = Math;

  // ---- extra ramps the wave paints with (added to the home library's palette only where the name is new, so the editor's
  // named-ramp list, the recolour recorder and the 2D look all find them)
  const PAL = {
    pewter: ["#dfe2e8", "#aeb3bd", "#808692", "#565c68"], silver: ["#f6f8fc", "#ccd2dc", "#9aa2b2", "#666e80"],
    yellowware: ["#fde6a8", "#ecc674", "#c89e4e", "#8e6c32"], ironstone: ["#ffffff", "#efece2", "#c8c2b2", "#8c8676"],
    rockingham: ["#c88a52", "#9a5e30", "#6e3c1e", "#46240e"], spatter: ["#c6d6ee", "#8aa6d0", "#5a78a8", "#3a5078"],
    coffee: ["#94603e", "#64402a", "#46291a", "#2c1810"], tea: ["#dc9e5c", "#b4743c", "#88522a", "#5c341c"],
    milk: ["#ffffff", "#f8f6f0", "#e0dcd0", "#b0aa9c"], honey: ["#ffe08a", "#f2b840", "#c88a24", "#8a5a18"],
    crust: ["#e6ac62", "#c2803e", "#94582a", "#603818"], crumb: ["#fff2cc", "#f4dea6", "#d6b87e", "#a08652"],
    cheese: ["#fff2a6", "#f4d266", "#d2aa44", "#9c762a"], rind: ["#f2ead2", "#dcd0b0", "#b4a684", "#7e7258"],
    ham: ["#f8b0a6", "#e2807a", "#b65a5e", "#7c363e"], hamskin: ["#dc965c", "#b46c3c", "#864c2a", "#58321c"],
    jam: ["#ee7490", "#c0405e", "#8e2844", "#5e162c"], berry: ["#8a6ab8", "#5a3e8a", "#3e2868", "#28184a"],
    pickle: ["#c0d682", "#90ae56", "#68863e", "#465c2a"], peach: ["#ffd09a", "#f4a868", "#d07c44", "#94522c"],
    potato: ["#fbe6b8", "#e8c88a", "#c4a062", "#8e7244"], greens: ["#a6d47a", "#6ea84e", "#4c823a", "#2e5a2a"],
    porridge: ["#fff4da", "#ecdab2", "#ceb688", "#9c8662"], soup: ["#f2b674", "#d48c4c", "#aa6632", "#76441e"],
    napkin: ["#fffaf2", "#f2ead8", "#d4c6a8", "#a8967a"], pepper: ["#8a7a72", "#5e524e", "#423836", "#2a2224"],
    salt: ["#ffffff", "#f6f6f6", "#dcdce4", "#a8a8b4"], sugar: ["#ffffff", "#fbfaf6", "#e6e2d8", "#b8b2a4"],
  };
  for (const [k, r] of Object.entries(PAL)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  // material key → the standard region (keys not listed: the registry's own naming, foods fall to "contents")
  const MAP = {
    china: "ceramic", ironstone: "ceramic", yellowware: "ceramic", crock: "ceramic", slip: "ceramic", gw: "ceramic", spatter: "ceramic", enamel: "ceramic", rockingham: "ceramic", terracotta: "ceramic", milkglass: "ceramic",
    cobalt: "detail", wicker: "wood", willow: "wood", broom: "wood", paper: "paper", leaf: "leaf", fern: "leaf", geranium: "flower", wax: "wax", flame: "flame",
    glass: "glass", glassLit: "glass", glassDk: "glass", greens: "contents", brown: "contents", potato: "contents", napkin: "linen", linen: "linen", pewter: "metal", silver: "metal",
  };
  const LIBS = {};   // lib → [names]
  const ROT8 = () => (I.ROTS8 || ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]).slice();

  function def(lib, name, meta, build) {
    FH.def(name, Object.assign({ mount: "table", solid: false }, meta), build);
    const pc = FH.PIECES[name]; pc.lib = lib; pc.extra = meta;
    (LIBS[lib] = LIBS[lib] || []).push(name);
  }
  // the meta for one piece: FurnHome's (rotations, states, foot, mount, regions, caps…) + the wave's fields
  function metaOf(name) {
    const pc = FH.PIECES[name], x = pc.extra || {}, m = FH.metaOf(name);
    m.lib = pc.lib; m.name = x.name || x.label; m.era = "1890s"; m.set = x.set || pc.lib; m.tags = x.tags || [];
    m.against = x.against || (pc.mount === "wall" ? "wall" : "free");
    m.anchor = { x: 0, y: 0, z: 0, at: "the middle of the footprint's front edge, on what it stands on" };
    m.surface = x.surface || null;
    m.layer = x.layer || (pc.mount === "table" ? "small-object" : pc.mount === "wall" ? "wall-mount" : pc.mount === "overhead" ? "overhead" : "furniture");
    m.collide = [{ layer: m.layer, box: "foot", h: x.h || 6 }];
    if (x.round) { m.rots = ["S"]; m.symmetry = "round"; } else { m.rots = ROT8(); m.symmetry = "none"; }
    if (x.light) m.light = x.light;
    if (x.palettes) m.palettes = x.palettes;
    if (x.scale) m.scale = x.scale; else m.scale = { min: 0.25, max: 8 };
    if (I.defineRegions) I.defineRegions(m, () => discoverAll(name), { map: Object.assign({}, MAP, x.regionMap || {}) });
    return m;
  }
  // the colour regions: the home library's half-size pass, then a full-size pass for the parts too thin to show at half size
  // (a book's boards under its pages, a shaker's cap); those join after the others (their count scaled), so the numbering of
  // the regions found before doesn't move
  function discoverAll(name) {
    const rec = FH.discover(name), pc = FH.PIECES[name], more = {}, L = Object.assign({}, FH.LOOK3, { pal: I.recorder(Object.assign({}, FH.PAL3), more) });
    try { for (const st of pc.states.slice(0, 6)) for (const r of ["S", "N"]) FH.render(pc, st, r, L, 1); } catch (e) { return rec; }
    for (const [k, v] of Object.entries(more)) if (!rec[k]) rec[k] = { n: v.n / 4, ramp: v.ramp };
    return rec;
  }
  function register(lib, style) {
    const look = style === "2d" ? FH.LOOK2 : FH.LOOK3, fin = style === "2d" ? FH.finish2 : FH.finish3;
    if (!look || !fin) return false;
    if (style === "2d") for (const [k, r] of Object.entries(PAL)) if (!look.pal[k]) look.pal[k] = r;
    for (const name of LIBS[lib] || []) I.register(style, name, (st, sty, rot, po) => FH.paint(name, st, rot || "S", po && po.ramps && Object.keys(po.ramps).length ? Object.assign({}, look, { pal: Object.assign({}, look.pal, po.ramps) }) : look, fin, po && po.scale, po && po.params), metaOf(name));
    return true;
  }
  // the 2D twin: register now if the 2D home look is wired, else as soon as it is
  function wire2d(lib) {
    if (!root.document || register(lib, "2d")) return;
    let n = 0; const t = setInterval(() => { if (register(lib, "2d") || ++n > 400) clearInterval(t); }, 50);
  }

  // ---- shared bits
  const rampOf = (C, k) => (C.look.pal[k] || FH.PAL3[k]);
  const mix = (a, b) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return "#" + A.map((v, i) => Math.round((v + B[i]) / 2).toString(16).padStart(2, "0")).join(""); };
  // a flame (frame f 0–3) in the look's flame ramp: a teardrop with a pale heart, swaying a pixel; o.big / o.low (turned
  // down) / o.gutter (leaning, ragged)
  function flame(C, f, o = {}) {
    const R = rampOf(C, "flame"), body = mix(R[1], R[2]);
    const sway = o.gutter ? [2, 1, 2, 0][f & 3] : [0, 1, 0, -1][f & 3];
    const tall = o.low ? [3, 4, 3, 4][f & 3] : o.big ? [7, 8, 7, 8][f & 3] : o.gutter ? [4, 6, 3, 5][f & 3] : [5, 6, 5, 6][f & 3];
    const wide = o.big ? 1.9 : o.low ? 1.1 : 1.3;
    return (u, v) => {
      if (v >= tall) return null;
      const t = v / tall, cx = sway * t * t, w = wide * sin(PI * min(1, t + 0.18)) * (1 - t * 0.35), d = abs(u - cx);
      if (d > w + 0.15 || (v === 0 && abs(u) > 0)) return null;
      if (d < w * 0.5 && t < 0.6) return t < 0.25 ? R[0] : R[1];
      return t > 0.7 ? R[3] : d > w * 0.75 ? R[2] : body;
    };
  }
  function flameBill(S, C, x, y, z, o = {}) { S.bill(x, y, z, o.big ? 5 : 5, o.big ? 9 : 8, flame(C, (C.frame || 0) + (o.ph || 0), o), { bias: o.bias ?? 3, over: o.over }); }
  // steam puffs rising from (x, y, z), frame f (0–2): a fixed-colour overlay (PLAN §9.2 effect; CATALOGUE C.5)
  function steam(S, x, y, z, f, n = 3) {
    const puffs = [[0, 0, 0.9], [0.8, 2.4, 1.25], [-0.4, 4.8, 1.5], [0.6, 7, 1.2]].slice(0, n);
    puffs.forEach(([dx, dz, r], i) => { const ph = (f + i) % 3; S.bill(x + dx + (ph === 1 ? 1 : ph === 2 ? -1 : 0), y, z + dz + ph, 5, 5, (u, v) => ((u + 0.5) ** 2 + (v - 2) ** 2 < r * r ? (v > 2 && u < 0 ? "#ffffff" : "#e6ecf2") : null), { glow: false, bias: 6, d: 1.3 }); });
  }
  // flicker states for lights: out, lit (+3 frames), and an extra dim state per kind
  const litStates = (extra) => ["out", "lit", "lit1", "lit2", "lit3"].concat(extra || []);
  const LITANIM = { lit: { frames: ["lit", "lit1", "lit2", "lit3"], fps: 6 } };
  const STEAM = ["cold", "steaming", "steaming1", "steaming2"], STEAMANIM = { steaming: { frames: ["steaming", "steaming1", "steaming2"], fps: 5 } };
  // a light-source definition (PLAN §8.1) with the wave's defaults; at = the flame (model px from the anchor: x across,
  // y toward the front (negative = back from the front edge), z up)
  function light(o) {
    return Object.assign({ emits: true, at: { x: 0, y: 0, z: 10 }, flame: { colors: FH.PAL3.flame.slice(0, 3), size: 1, frames: "auto" },
      color: [1.25, 1.0, 0.62], reach: 30, inner: 0.2, intensity: 0.8, curve: "smooth", squash: 0.6, steps: 4,
      halo: { color: [255, 210, 130], r: 5, a: 0.25 }, flicker: { amount: 0.14, speed: 1, jitter: 1 }, shadows: false, rule: "manual" }, o);
  }
  // a speckle (graniteware / spatter enamel)
  const speck = (x, y, z) => { const v = sin(floor(x * 2) * 127.1 + floor(y * 2 + z * 1.7) * 311.7) * 43758.5453; return v - floor(v) > 0.93 ? "#ffffff" : null; };
  // a glaze / polish highlight where the surface faces the light (upper left, in WORLD space whatever the yaw: the light
  // never turns with the piece) → a light bias, or null
  function gloss(C, n, amt = 0.3) {
    const t = I.turn ? I.turn(C.rot || "S") : null, w = t ? t.f(n[0], n[1]) : [n[0], n[1]];
    return w[0] < -0.3 && n[2] > 0.35 && w[1] > -0.5 ? amt : null;
  }
  // a hollow turned vessel (furn-home3d's S.vessel) whose INSIDE is shaded down (o.inA, default −0.42) so its mouth reads as
  // an opening from the game's steep camera; o.tex(x, y, z, n, C) still decides first outside; o.gloss adds the glaze highlight
  function vessel(S, cx, cy, r, z0, z1, mat, o = {}) {
    const ry = o.ry ?? r, t = o.t ?? 1, f = o.f ?? t, prof = o.prof, inA = o.inA ?? -0.42, own = o.tex;
    const inside = (x, y, z) => { const u = max(0, min(1, (z - z0) / (z1 - z0))), sc = prof ? prof(u) : 1, ax = r * sc - t * 0.55, ay = ry * sc - t * 0.55; return z > z0 + f * 0.5 && ((x - cx) / ax) ** 2 + ((y - cy) / ay) ** 2 < 1; };
    return S.vessel(cx, cy, r, z0, z1, mat, Object.assign({}, o, { tex: (x, y, z, n, C) => {
      const own0 = own ? own(x, y, z, n, C) : null;
      if (inside(x, y, z)) return own0 && own0.in ? own0 : inA;   // (a tex result marked in: true paints inside too: a plate's rim band)
      if (own0 != null) return own0;
      return o.gloss ? gloss(C, n, o.gloss === true ? 0.3 : o.gloss) : null;
    } }));
  }
  const hash = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); };

  V.LibKit = { def, register, wire2d, metaOf, discoverAll, LIBS, PAL, MAP, flame, flameBill, steam, gloss, vessel, litStates, LITANIM, STEAM, STEAMANIM, light, speck, hash, mix, rampOf, shapes: FH.shapes };
})(typeof window !== "undefined" ? window : globalThis);
