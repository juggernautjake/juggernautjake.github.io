// The OBJECTS kit (2026-10-06, the owner's big batch: "doors that open and close from all directions … brooms and trashcans
// and barrels and lanterns and different cheeses … pies and baked goods … pots and pans … lighting effects … broken
// versions of stuff too"): the few things the object libraries (art3d/lib-doors3d.js, lib-household3d.js, lib-cheese3d.js,
// lib-fruit3d.js, lib-meats3d.js, lib-baked3d.js, lib-kitchenware3d.js, lib-glowfx3d.js, lib-broken3d.js and their art2d
// twins) add to the family kit (art3d/lib-famkit3d.js, Village.FamKit; every piece is one model on the home library's voxel
// engine: 8 rotations, free scale, recolour by region, presets, states, parameters, both styles):
//   Village.ObjKit.def(lib, name, meta, build)   FamKit.def with the objects' defaults (a small thing on a table: mount
//     "table", no collision) and the objects' extra meta: meta.brokenOf (this piece is the broken state of that one),
//     meta.broken (this piece's own broken states), meta.variantOf, meta.swing (a door's swing frames), meta.fx (an effect)
//     are copied into the registry meta (FamKit's `extra`).
//   turned(S, axis, pivot, ang, fn)   every shape fn adds (and its billboards) turned about the axis through the pivot, its
//     textures read back in the shape's own frame (a door leaf on its hinge, a fallen board, a tipped wagon)
//   Village.Broken: the intact ↔ broken links the game and the editor swap with: of(name) → [{ name, state }] (the broken
//     pieces and states of an intact piece), intactOf(name) → the intact piece, isBroken(name, state)
//   shards / splinters / crumbs / dither: little debris and effect painters the libraries share
// Needs art3d/lib-famkit3d.js first.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome, I = V.Interior;
  if (!F || !K || !FH || !I) { console.warn("lib-objkit3d: needs art3d/lib-famkit3d.js first"); return; }
  if (V.ObjKit) return;
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2, sqrt } = Math, TAU = PI * 2;

  // ---- the objects' ramps (only where the name is new)
  const PAL = {
    tinW: ["#f4f6fa", "#cdd5de", "#97a3b1", "#626e7e"], ironC: ["#7c7884", "#56525e", "#3c3844", "#26222c"], hoopI: ["#8e8a96", "#64606c", "#46424e", "#2c2832"],
    staveO: ["#e2b47c", "#c08e56", "#966838", "#664422"], staveD: ["#b88a5c", "#946a40", "#6e4c2c", "#48301a"], crateP: ["#f0d49a", "#d8b474", "#b08a50", "#7c5e32"],
    burlap: ["#e8d0a0", "#cdb07a", "#a68856", "#76603a"], strawB: ["#fff0a0", "#ecd070", "#c8a646", "#8e742c"], cornB: ["#f8e4a0", "#e2c676", "#bea050", "#887034"],
    bristle: ["#9a8a7a", "#76685c", "#564a42", "#382e2a"], mopW: ["#f6f0e2", "#e2d8c2", "#bcae92", "#8a7c64"], greenP: ["#a8c890", "#7ea068", "#5a7a4c", "#3c5434"],
    redP: ["#e88a74", "#c45c4a", "#943c34", "#622426"], oilCan: ["#e8706a", "#c04844", "#8e2e30", "#5c1a20"], wickerD: ["#e6c47e", "#c8a05c", "#9e7840", "#6c5028"],
    cheddar: ["#ffe6a0", "#f6c45a", "#d49a36", "#9a6a22"], cheeseW: ["#fff8dc", "#f6e8b6", "#d8c48c", "#a49060"], waxR: ["#f47a6a", "#d4443a", "#9c2a28", "#621a1c"],
    waxB: ["#3a3644", "#26222e", "#18141e", "#0c0a12"], blueV: ["#a8b8d8", "#7486b0", "#4c5a82", "#2e3858"], swissY: ["#fff6c0", "#f8e488", "#dcc05c", "#a8903c"],
    pumpkinO: ["#ffb460", "#f08a30", "#c4621c", "#843c10"], squashG: ["#a8c878", "#78a050", "#567a38", "#38522a"], butternut: ["#ffe0a6", "#f4c07a", "#d29a52", "#9c6e34"],
    stemG: ["#b0a46c", "#86784a", "#5e5232", "#3c341e"], vine: ["#9cc86a", "#6e9e48", "#4c7634", "#305024"], carved: ["#fff8c0", "#ffd860", "#f8a030", "#c06418"],
    appleR: ["#ff8a7a", "#e03a34", "#a42228", "#6a1420"], appleG: ["#d8f08a", "#a8d050", "#78a83a", "#4e7a2a"], appleY: ["#fff2a0", "#f2d454", "#c8a830", "#8e741e"],
    pearY: ["#f2f0a0", "#d8d064", "#aca440", "#7a7428"], peachF: ["#ffd0a0", "#f8a070", "#d0704a", "#943e30"], plumP: ["#c08ad0", "#8a4aa0", "#5e2e78", "#3a1a50"],
    grapeP: ["#a890d0", "#6e54a0", "#4c3878", "#2e2250"], orangeF: ["#ffcc70", "#f8a030", "#d07618", "#904c10"], lemonY: ["#fffbb0", "#fbe860", "#d8bc30", "#9c8420"],
    melonG: ["#9cd07a", "#5c9e48", "#3e7434", "#284c24"], melonR: ["#ff9a9a", "#f05a64", "#c03a48", "#84243a"], rotB: ["#a89060", "#7a6440", "#56442c", "#38281a"],
    mould: ["#e8f0d8", "#b8c8a0", "#88a070", "#5a7048"], carrotO: ["#ffb070", "#f8803a", "#c85a22", "#8a3a14"], onionY: ["#fbe2b0", "#e8b878", "#c08a4c", "#86582c"],
    beetR: ["#d86a8a", "#a8345a", "#7a1e40", "#4e1028"], turnipW: ["#fff4f4", "#f0dcdc", "#c8a8b8", "#946a86"], cornY: ["#fff4a0", "#f8d850", "#d0aa30", "#94761e"],
    husk: ["#e8e8a0", "#c8cc78", "#a0a456", "#70743a"], beanG: ["#b8e080", "#86b856", "#5e9040", "#3e642c"], cabbG: ["#e0f4c0", "#a8d880", "#78b058", "#4a8040"],
    hamP: ["#f8b0a6", "#e2807a", "#b65a5e", "#7c363e"], hamS: ["#e6a060", "#c0743c", "#8e502a", "#5c321a"], sausage: ["#d88a5c", "#b05e38", "#7e3e24", "#4e2414"],
    bacon: ["#f8c0b0", "#e88a7a", "#b65a50", "#7a3634"], fat: ["#fff8f0", "#f6e4d8", "#dcc2b4", "#a88a80"], roastB: ["#c87a4a", "#9a5230", "#6e341e", "#462010"],
    fishS: ["#dce8f0", "#a8bccc", "#7890a6", "#4e6278"], fishB: ["#a8b4a0", "#7a8a76", "#56644e", "#384232"], chickS: ["#f6c070", "#d8903c", "#a8622a", "#6e3a18"],
    jerky: ["#a86a48", "#7e4a30", "#56301e", "#341a10"], pieC: ["#f4c88a", "#dca060", "#b07438", "#7a4c22"], berryF: ["#9a6ac0", "#6a3e90", "#4a2868", "#2c1844"],
    appleF: ["#fbe2a0", "#e8bc68", "#c08a40", "#86602a"], pumpF: ["#f8b060", "#de8838", "#b06224", "#783e16"], meatF: ["#c88a5c", "#9a6038", "#6e4024", "#462614"],
    loaf: ["#f0c080", "#d0904c", "#9a6430", "#6a4020"], loafD: ["#c88a5a", "#9e6438", "#744424", "#4a2a16"], icing: ["#ffffff", "#fff4f0", "#eed8d8", "#c0a4b0"],
    choc: ["#a06c50", "#784830", "#54301e", "#341c10"], cinnamon: ["#d89a6a", "#b0703e", "#844e26", "#563016"], sugarG: ["#ffffff", "#f8f4ea", "#e0d8c8", "#b0a690"],
    bread: ["#fff2cc", "#f4dea6", "#d6b87e", "#a08652"], lettuce: ["#d0f0a0", "#98d068", "#6aa848", "#447a34"], tomato: ["#ff9a80", "#e85040", "#b0302c", "#741c20"],
    paperW: ["#fffcf0", "#f0e6cc", "#d0c09c", "#a08e6c"], stewB: ["#d49060", "#a8683a", "#7c4624", "#502a14"], soupG: ["#d8d890", "#b0b060", "#888840", "#5c5c2a"],
    soupR: ["#f4a080", "#d86a4a", "#a8462e", "#702a1c"], jamR: ["#ee7490", "#c0405e", "#8e2844", "#5e162c"], honeyC: ["#ffe68a", "#f8c040", "#d0901c", "#946214"],
    combW: ["#fff0b0", "#f8d470", "#d8aa44", "#a07a28"], eggW: ["#fffaf2", "#f4ecdc", "#d8ccb4", "#a89a80"], eggB: ["#f4d0a8", "#dcac80", "#b48458", "#7e5a38"],
    yolk: ["#fff0a0", "#ffcc30", "#e0a010", "#a87008"], castI: ["#6e6a76", "#4a4652", "#34303c", "#201c26"], enamelB: ["#c8dcf4", "#7aa0d8", "#4a6aa8", "#2f4a78"],
    enamelW: ["#ffffff", "#eef2f6", "#c8d0dc", "#8a94a8"], pewterK: ["#e2e4ea", "#b0b4be", "#828894", "#585e6a"], stoneW: ["#e8dcc4", "#c8b898", "#a08e70", "#6e604a"],
    woodB: ["#e8bc84", "#c8965c", "#9a6c3c", "#664624"], chinaB: ["#ffffff", "#f2f6fc", "#c8d4e8", "#8a9ab8"], glassG: ["#d8f4dc", "#a8d8b0", "#78a888", "#4a7a5c"],
    glassA: ["#fff0c0", "#e8c070", "#b88a3c", "#805a20"], glassB: ["#c8e0f8", "#7aa8e0", "#4a78b8", "#2a4a80"], cork: ["#e8c08a", "#c89a62", "#a07840", "#6e5228"],
    wagonR: ["#e88a6a", "#c0583e", "#8e3a2a", "#5a2418"], wagonG: ["#a8c090", "#7a9468", "#56704a", "#3a4c32"], shardW: ["#ffffff", "#e0ecf4", "#a8c0d4", "#708aa0"],
    dust: ["#f4ecd8", "#d8ccb0", "#b0a284", "#847a62"],
  };
  for (const [k, r] of Object.entries(PAL)) { if (!K.PAL[k]) K.PAL[k] = r; if (!FH.PAL3[k]) FH.PAL3[k] = r; }
  // the standard regions of the objects' materials (beyond the registry's own naming and the wave / family kits' maps)
  const MAP = {
    tinW: "metal", ironC: "metal", hoopI: "metal", castI: "metal", pewterK: "metal", enamelB: "ceramic", enamelW: "ceramic", oilCan: "paint",
    staveO: "wood", staveD: "wood", crateP: "wood", woodB: "wood", wickerD: "wood", cornB: "fabric", strawB: "fabric", bristle: "fabric", mopW: "fabric", burlap: "fabric",
    greenP: "paint", redP: "paint", wagonR: "paint", wagonG: "paint2", stoneW: "ceramic", chinaB: "ceramic", glassG: "glass", glassA: "glass", glassB: "glass", shardW: "glass", cork: "detail",
    paperW: "paper", dust: "contents",
  };
  Object.assign(F.MAP, Object.fromEntries(Object.entries(MAP).filter(([k]) => !F.MAP[k])));
  const EXTRA_KEYS = ["brokenOf", "broken", "variantOf", "swing", "fx", "debris", "kind"];

  // ---- the broken links (the game and the editor swap an intact piece for its broken state or piece)
  const LINKS = {}, BROKEN_OF = {};
  const Broken = {
    add(intact, name, state = null) { (LINKS[intact] = LINKS[intact] || []).push({ name, state }); if (name !== intact) BROKEN_OF[name] = intact; },
    of: (intact) => (LINKS[intact] || []).slice(),
    intactOf: (name) => BROKEN_OF[name] || null,
    isBroken(name, state) { if (BROKEN_OF[name]) return true; return (LINKS[name] || []).some((l) => l.name === name && l.state === state); },
    links: () => JSON.parse(JSON.stringify(LINKS)),
  };
  V.Broken = V.Broken || Broken;

  // a piece: FamKit's def with the objects' defaults, the extra meta copied through
  function def(lib, name, meta, build) {
    const m = Object.assign({ mount: "table", solid: false, cat: "Objects" }, meta), extra = Object.assign({}, m.extra || {});
    for (const k of EXTRA_KEYS) if (m[k] != null) { extra[k] = m[k]; delete m[k]; }
    if (m.light) extra.light = m.light;   // (FamKit's meta goes through LibKit's, which copies light; kept here too for the record)
    if (Object.keys(extra).length) m.extra = extra;
    // (every shape nudged a third of a pixel back and up: a thin rod laid on whole-pixel lines falls between the voxel
    // centres in the S view and vanishes; off the grid it always shows)
    const DY = -0.3, DZ = 0.15, nudged = (S, st, C, P) => {
      const a0 = S.add, b0 = S.bill;
      S.add = (sh, mt, o) => a0({ bb: [sh.bb[0], sh.bb[1] + DY, sh.bb[2] + DZ, sh.bb[3], sh.bb[4] + DY, sh.bb[5] + DZ], g: (x, y, z, k) => sh.g(x, y - DY, z - DZ, k) }, mt, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C2) => o.tex(x, y - DY, z - DZ, n, C2) }) : o);
      S.bill = (x, y, z, w, h, f2, o) => b0(x, y + DY, z + DZ, w, h, f2, o);
      try { return build(S, st, C, P); } finally { S.add = a0; S.bill = b0; }
    };
    const pc = F.def(lib, name, m, nudged);
    if (extra.brokenOf) { const b = extra.brokenOf; Broken.add(b, name); }
    if (extra.broken) for (const st of extra.broken) Broken.add(name, name, st);
    return pc;
  }
  const register = F.register, wire2d = F.wire2d;

  // every shape and billboard added inside fn turned by ang about axis ("x" | "y" | "z") through pv (the textures read back
  // in the shape's own frame, the normals too, so a panel stays on its face however the leaf is turned)
  function turned(S, axis, pv, ang, fn) {
    if (!ang) return fn();
    const add0 = S.add, bill0 = S.bill, c = cos(ang), s = sin(ang);
    const rot = (x, y, z, sg) => { let a = x, b = y, d = z; const ss = s * sg; if (axis === "x") { const b2 = b * c - d * ss, d2 = b * ss + d * c; b = b2; d = d2; } else if (axis === "y") { const a2 = a * c + d * ss, d2 = -a * ss + d * c; a = a2; d = d2; } else { const a2 = a * c - b * ss, b2 = a * ss + b * c; a = a2; b = b2; } return [a, b, d]; };
    const inv = (x, y, z) => { const p = rot(x - pv[0], y - pv[1], z - pv[2], -1); return [p[0] + pv[0], p[1] + pv[1], p[2] + pv[2]]; };
    const fwd = (x, y, z) => { const p = rot(x - pv[0], y - pv[1], z - pv[2], 1); return [p[0] + pv[0], p[1] + pv[1], p[2] + pv[2]]; };
    S.add = (sh, m, o) => add0(S.turned(sh, axis, pv, ang), m, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C) => { const p = inv(x, y, z), q = rot(n[0], n[1], n[2], -1); return o.tex(p[0], p[1], p[2], q, C); } }) : o);
    S.bill = (x, y, z, w, h, f2, o) => { const p = fwd(x, y, z); return bill0(p[0], p[1], p[2], w, h, f2, o); };
    try { return fn(); } finally { S.add = add0; S.bill = bill0; }
  }

  // ---- shared painters
  const H = K.hash;
  // flat little shards (glass, china, a pot): n thin triangles strewn round (cx, cy) within r, seeded; o.h: how thick, o.up:
  // some stand on edge
  function shards(S, cx, cy, r, n, mat, seed = 1, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = H(i + seed, 3.1) * TAU, d = sqrt(H(i * 2.3, seed + 1)) * r, x = cx + cos(a) * d, y = cy + sin(a) * d * 0.8, sz = (o.size || 1.4) * (0.6 + H(seed, i) * 0.8), rot = H(i, seed * 5) * TAU;
      const up = o.up && H(i, seed + 9) > 0.6, th = o.h || 0.4;
      S.fn([x - sz - 1, y - sz - 1, 0, x + sz + 1, y + sz + 1, up ? sz * 1.6 : th + 0.2], (px, py, pz) => {
        const u = (px - x) * cos(rot) + (py - y) * sin(rot), v = -(px - x) * sin(rot) + (py - y) * cos(rot);
        const tri = max(-v - sz * 0.5, v - sz * 0.4 + abs(u) * 0.9);   // (a little triangle)
        return up ? max(max(abs(v) - 0.25, abs(u) - sz * 0.6), max(-pz, pz - sz * 1.5 + abs(u) * 1.2)) : max(tri, max(-pz, pz - th));
      }, mat, { part: "shard" + i, d: 2, a: o.a ?? 0.62, tex: o.tex });
    }
  }
  // splinters: thin sticks lying about (wood debris), seeded
  function splinters(S, cx, cy, r, n, mat, seed = 1, o = {}) {
    for (let i = 0; i < n; i++) {
      const a = H(i + seed, 7.7) * TAU, d = sqrt(H(i * 1.7, seed + 2)) * r, x = cx + cos(a) * d, y = cy + sin(a) * d * 0.8, L = (o.len || 4) * (0.5 + H(seed, i + 3)), dir = H(i, seed * 3) * TAU, th = o.th || 0.45;
      S.rod([x - cos(dir) * L / 2, y - sin(dir) * L / 2, th], [x + cos(dir) * L / 2, y + sin(dir) * L / 2, th + (H(i, 2) > 0.7 ? 1 : 0)], th, mat, { part: "spl" + i, d: 2, r1: th * 0.4 });
    }
  }
  // crumbs: tiny lumps
  function crumbs(S, cx, cy, r, n, mat, seed = 1, sz = 0.5) { for (let i = 0; i < n; i++) { const a = H(i + seed, 1.3) * TAU, d = sqrt(H(i, seed)) * r; S.ell(cx + cos(a) * d, cy + sin(a) * d * 0.8, sz * 0.6, sz, sz, sz * 0.7, mat, { part: "crumb" + i, d: 1.5 }); } }
  // a dithered colour (effects: glow pools and shafts read as light through a checker of lit pixels): fn(u, v) → a colour
  // or null at density k (0–1) using a 4 × 4 Bayer matrix
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const dither = (u, v, k) => k > (BAYER[(((v % 4) + 4) % 4) * 4 + (((u % 4) + 4) % 4)] + 0.5) / 16;
  // a round fruit / vegetable body (centre cx, cy, cz; radii), a stem and a leaf; o.dent (an apple's dimple), o.rot
  // (rotten: soft brown patches, mould), o.ribs (a pumpkin's ribs)
  function fruit(S, cx, cy, cz, rx, ry, rz, mat, o = {}) {
    const rot = o.rot || 0, part = o.part || "fruit";
    const tex = (x, y, z, n) => {
      if (o.ribs && floor((atan2(y - cy, x - cx) / TAU) * o.ribs * 2 + 100) % 2 === 0 && n[2] < 0.9) return -0.16;
      if (rot && H(floor((x - cx) * 1.3 + 9), floor((z - cz) * 1.3 + (y - cy) * 0.7 + 9)) < rot * 0.55) return { m: rot > 0.6 && H(floor(x * 3), floor(z * 3)) > 0.6 ? "mould" : "rotB" };
      if (o.speck && H(floor(x * 2.2), floor(z * 2.2 + y)) > 0.9) return { m: o.speck };
      if (o.blush && x < cx && z > cz) return { m: o.blush, a: 0.1 };
      return null;
    };
    const shape = o.dent ? K.shapes.Fn([cx - rx - 1, cy - ry - 1, cz - rz - 1, cx + rx + 1, cy + ry + 1, cz + rz + 1], (x, y, z) => { const e = sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2) - 1, dd = hypot(x - cx, y - cy); return e * min(rx, rz) + (dd < rx * 0.35 && z > cz ? (rx * 0.35 - dd) * 0.5 : 0) + (o.squat && rot ? (z - cz) * rot * 0.15 : 0); }) : K.shapes.Ell(cx, cy, cz, rx, ry, rz * (rot > 0.5 ? 0.82 : 1));
    S.add(shape, mat, { part, tex, d: o.d || 1.6 });
    if (o.stem !== false) S.rod([cx, cy, cz + rz * 0.75], [cx + (o.stemLean ?? 0.5), cy, cz + rz + (o.stemH ?? 1.2)], o.stemR ?? 0.3, o.stemMat || "stemG", { part: part + "stem", d: 2 });
    if (o.leaf) S.ell(cx + 1.2, cy, cz + rz + 0.6, 1.2, 0.5, 0.35, "vine", { part: part + "leaf", d: 2 });
  }

  V.ObjKit = { def, register, wire2d, turned, Broken: V.Broken, PAL, MAP, shards, splinters, crumbs, dither, fruit, BAYER, hash: H };
})(typeof window !== "undefined" ? window : globalThis);
