// Asset wave W2, batch A1: TABLEWARE (tools/map-editor/CATALOGUE.md B.0 "Smallwares" and B.8 "Dishes"): plates, bowls, a
// mug, a cup and saucer, the teapot and the kettle (steaming), a pitcher and a cream jug, the butter dish, the sugar bowl,
// salt and pepper, the honey pot, a place setting and loose cutlery. Small models on the home library's voxel engine
// (art3d/furn-home3d.js) through the wave kit (art3d/lib-kit3d.js): 8 rotations (round pieces: one view), free scale,
// recolour by region, both styles (art2d/lib-tableware2d.js). Model space as in furn-home3d.js: x across, y toward the
// piece's front (its footprint y −d…0), z up, world px. Scale (house-interior.md §2): the cottage draws small things a
// little big so they read (the brass candlestick is 16 tall): a mug ~5 px, a teapot ~9, a dinner plate 11 across.
// Period (§14): ironstone, yellowware, blue graniteware, a Rockingham-glazed teapot, plated cutlery, a copper kettle.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-tableware3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, abs, sqrt, floor, hypot, max, PI } = Math, { Box } = K.shapes, L = "tableware";
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "tableware" }, meta), build);
  const top = (n) => n[2] > 0.5;
  // the ironstone plate (shared by the plate, the stack and the place setting): a foot ring, a shallow well, a cobalt band on
  // the rim
  function plate(S, x, cy, z0, part, r = 5.4) {
    S.cyl(x, cy, r * 0.55, z0, z0 + 0.6, "ironstone", { part });
    K.vessel(S, x, cy, r, z0 + 0.4, z0 + 1.7, "ironstone", { t: 0.7, f: 0.5, inA: -0.12, prof: (t) => 0.6 + 0.4 * t, part, tex: (px, py, pz, n) => { const d = hypot(px - x, py - cy); return d > r - 1.3 && d < r - 0.5 ? { m: "cobalt", a: 0.12, in: true } : null; } });
  }
  function supper(S, x, cy, z) {
    S.ell(x - 1.4, cy + 0.5, z + 0.2, 2.5, 1.8, 0.9, "ham", { part: "ham", tex: (px, py) => (abs(hypot(px - x + 1.4, (py - cy - 0.5) * 1.3) - 2) < 0.5 ? { m: "hamskin" } : null) });
    for (const [dx, dy] of [[2, -1.2], [2.6, 0.8]]) S.ell(x + dx, cy + dy, z + 0.3, 1.25, 1.15, 1, "potato", { part: "pot" + dx });
    S.ell(x + 0.4, cy + 2.4, z, 1.8, 1, 0.8, "greens", { part: "greens", tex: (px, py) => (K.hash(floor(px * 2), floor(py * 2)) > 0.6 ? 0.2 : null) });
  }
  const PLATE_PAL = { "brown transfer": { ceramic: "#efe2c8", detail: "#8a5236" }, "red transfer": { detail: "#a83a3a" }, "plain white": { detail: "#d6d2c4" } };

  def("tw_plate", { label: "Dinner plate (ironstone)", w: 12, d: 12, states: ["empty", "supper", "crumbs"], round: true, surface: { z: 1.5 }, h: 2, tags: ["plate", "dish", "china", "supper"], palettes: PLATE_PAL }, (S, st) => {
    const cy = -6; plate(S, 0, cy, 0, "plate");
    if (st === "supper") supper(S, 0, cy, 1.3);
    else if (st === "crumbs") {
      S.cyl(0, cy, 3.2, 1, 1.2, "ironstone", { part: "plate", flat: true, a: 0.55, tex: (x, y) => (K.hash(floor(x * 1.6), floor(y * 1.6)) > 0.8 ? { m: "crumb", d: 2 } : null) });
      S.rod([-3, cy + 1.8, 1.7], [2.8, cy + 3, 1.9], 0.4, "silver", { part: "fork", d: 2 });
    }
  });

  def("tw_plate_stack", { label: "Stack of plates", w: 12, d: 12, round: true, surface: { z: 6.2 }, h: 7, tags: ["plates", "stack", "dishes", "china"], palettes: PLATE_PAL }, (S) => {
    for (let i = 0; i < 6; i++) plate(S, 0, -6, i * 0.9, "p" + i);
  });

  // a yellowware bowl (a white slip band between brown lines): empty / apples / eggs / porridge
  const bowlTex = (z0, h) => (x, y, z) => (abs(z - z0 - h * 0.6) < 0.5 ? { m: "ironstone" } : abs(z - z0 - h * 0.44) < 0.3 || abs(z - z0 - h * 0.76) < 0.3 ? { m: "rockingham", a: 0.15 } : null);
  const BOWL_PAL = { "brown glaze": { ceramic: "#9a5e30", detail: "#e8d8b0" }, "blue spongeware": { ceramic: "#e6ecf4", detail: "#4a6ab8" }, "sage glaze": { ceramic: "#a8c08a" } };
  def("tw_bowl", { label: "Bowl (yellowware)", w: 13, d: 13, states: ["empty", "apples", "eggs", "porridge"], round: true, h: 6, tags: ["bowl", "fruit bowl", "apples", "eggs", "porridge", "dish"],
    regionMap: { ironstone: "ceramic", rockingham: "detail" }, palettes: BOWL_PAL }, (S, st) => {
    const cy = -6.5;
    S.cyl(0, cy, 2.8, 0, 0.6, "yellowware", { part: "bowl" });
    K.vessel(S, 0, cy, 5.6, 0.4, 5, "yellowware", { t: 0.75, f: 0.7, prof: (t) => 0.58 + 0.42 * sin(t * PI / 2), part: "bowl", tex: bowlTex(0.4, 4.6), gloss: 0.2 });
    S.torus(0, cy, 5, 5.25, 0.45, "z", "yellowware", { part: "bowl" });
    if (st === "apples") [[-2.4, -1, 3.8], [1.2, -1.8, 3.8], [2.6, 1.2, 3.8], [-1.2, 2, 3.8], [-0.4, 0, 6.1], [1.8, 0.4, 5.9]].forEach(([x, y, z], i) => {
      S.ell(x, cy + y, z, 2, 2, 1.85, "apple", { part: "a" + i, d: 2, tex: (px, py, pz, n, C) => (pz > z + 1.3 && hypot(px - x, py - cy - y) < 0.6 ? { m: "greens", a: -0.1 } : K.gloss(C, n, 0.22)) });
      S.rod([x, cy + y, z + 1.6], [x + 0.4, cy + y, z + 2.4], 0.3, "brown", { part: "a" + i });
    });
    else if (st === "eggs") [[-2.2, -1.2, 3.5], [0.6, -2, 3.5], [2.6, 0.4, 3.5], [-0.6, 1.8, 3.5], [-0.6, -0.2, 5.4], [1.5, 0.6, 5.4]].forEach(([x, y, z], i) => S.ell(x, cy + y, z, 1.45, 1.35, 1.85, i % 3 === 1 ? "hamskin" : "egg", { part: "e" + i, d: 2, a: i % 3 === 1 ? 0.62 : 0.5 }));
    else if (st === "porridge") { S.cyl(0, cy, 4.7, 1, 4, "porridge", { part: "porridge", flat: true, a: 0.55, tex: (x, y) => (hypot(x - 0.6, y - cy + 0.4) < 1.1 ? { m: "butter", a: 0.2 } : K.hash(floor(x * 1.4), floor(y * 1.4)) > 0.85 ? { m: "porridge", a: -0.15 } : null) }); S.rod([1.6, cy + 0.4, 4.2], [6.2, cy - 1.8, 7], 0.42, "pewter", { part: "spoon", d: 2 }); }
  });

  def("tw_bowl_stack", { label: "Nest of mixing bowls", w: 14, d: 14, round: true, h: 8, tags: ["bowls", "mixing bowls", "stack", "yellowware"], regionMap: { ironstone: "ceramic", rockingham: "detail" }, palettes: BOWL_PAL }, (S) => {
    const cy = -7;
    [[6.4, 0, 4.8], [5, 1.7, 4.4], [3.8, 3.3, 3.8]].forEach(([r, z0, h], i) => {
      S.cyl(0, cy, r * 0.5, z0, z0 + 0.6, "yellowware", { part: "b" + i });
      K.vessel(S, 0, cy, r, z0 + 0.4, z0 + h, "yellowware", { t: 0.7, f: 0.7, prof: (t) => 0.58 + 0.42 * sin(t * PI / 2), part: "b" + i, inA: i === 2 ? -0.42 : -0.2, tex: bowlTex(z0 + 0.4, h - 0.4), gloss: 0.2 });
      S.torus(0, cy, z0 + h, r - 0.3, 0.42, "z", "yellowware", { part: "b" + i });
    });
  });

  // the graniteware mug (blue enamel, white speckles, a navy rim): empty / coffee
  def("tw_mug", { label: "Enamel mug", w: 8, d: 5, states: ["empty", "coffee"], h: 5, tags: ["mug", "cup", "coffee", "graniteware", "enamel"],
    regionMap: { navy: "detail", coffee: "contents" }, palettes: { "red graniteware": { ceramic: "#c84a4a", detail: "#5a2026" }, "white enamel": { ceramic: "#f2f4f8", detail: "#34508e" }, "grey graniteware": { ceramic: "#a29ea8", detail: "#4e4a56" } } }, (S, st) => {
    const cx = -0.7, cy = -2.5;
    K.vessel(S, cx, cy, 2.4, 0, 5, "gw", { t: 0.6, f: 0.6, part: "mug", tex: K.speck, gloss: 0.25 });
    S.torus(cx, cy, 5, 2.15, 0.45, "z", "navy", { part: "rim" });
    S.torus(cx + 2.6, cy, 2.6, 1.4, 0.55, "y", "gw", { R2: 1.6, part: "handle", clip: [Box(cx + 2, cx + 5, cy - 2, cy + 2, 0, 6)], d: 2 });
    if (st === "coffee") S.cyl(cx, cy, 1.9, 1, 4.2, "coffee", { part: "coffee", flat: true, a: 0.6, tex: (x, y) => (hypot(x - cx + 0.6, y - cy + 0.5) < 0.6 ? { m: "coffee", a: 0.3 } : null) });
  });

  // a china cup and saucer (a cobalt band): empty / tea
  def("tw_cup_saucer", { label: "Cup and saucer", w: 10, d: 9, states: ["empty", "tea"], h: 5, tags: ["cup", "saucer", "tea", "china"], palettes: { "pink lustre": { detail: "#cc7c94" }, "gilt edge": { detail: "#d8a43a" }, "green band": { detail: "#5c9a44" } } }, (S, st) => {
    const cy = -4.5;
    K.vessel(S, 0, cy, 4, 0, 1, "china", { t: 0.6, f: 0.4, inA: -0.1, prof: (t) => 0.6 + 0.4 * t, part: "saucer", tex: (x, y, z, n) => (abs(hypot(x, y - cy) - 3.4) < 0.4 ? { m: "cobalt", in: true } : null) });
    S.cyl(0, cy, 1.4, 0.6, 1.3, "china", { part: "cup" });
    K.vessel(S, 0, cy, 2.5, 1.1, 4.4, "china", { t: 0.55, f: 0.5, prof: (t) => 0.7 + 0.3 * t, part: "cup", tex: (x, y, z) => (abs(z - 3.7) < 0.35 ? { m: "cobalt" } : null), gloss: 0.25 });
    S.torus(2.6, cy, 3, 0.95, 0.45, "y", "china", { R2: 1.05, part: "handle", d: 2, clip: [Box(2.2, 5, cy - 2, cy + 2, 0, 6)] });
    if (st === "tea") S.cyl(0, cy, 1.95, 1.8, 3.9, "tea", { part: "tea", flat: true, a: 0.62 });
  });

  // the teapot: a Brown Betty (Rockingham glaze), the spout to the right, the handle to the left at S; steaming (3 frames)
  const potProf = (t) => 0.62 + 0.38 * sin(PI * (0.12 + 0.8 * t));
  def("tw_teapot", { label: "Teapot (Brown Betty)", w: 15, d: 9, states: K.STEAM, anim: K.STEAMANIM, h: 9, interact: { label: "Pour a cup" }, tags: ["teapot", "tea", "pot", "steam"],
    palettes: { "blue and white": { ceramic: "#eef2f8" }, "cobalt glaze": { ceramic: "#4a6ab8" }, "green majolica": { ceramic: "#6e9658" } } }, (S, st, C) => {
    const cy = -4.5, hot = st !== "cold";
    S.cyl(0, cy, 4.3, 0, 6.6, "rockingham", { part: "pot", prof: potProf, tex: (x, y, z, n, c) => (z > 6.1 && abs(hypot(x, y - cy) - 2.5) < 0.4 ? -0.4 : K.gloss(c, n, 0.3)) });
    S.cyl(0, cy, 2.3, 6.4, 7.4, "rockingham", { part: "lid", prof: (t) => 1 - t * 0.4, tex: (x, y, z, n, c) => K.gloss(c, n, 0.25) });
    S.ell(0, cy, 7.9, 0.95, 0.95, 0.8, "rockingham", { part: "knob", d: 2 });
    S.rod([3.4, cy, 2.4], [5.8, cy, 5.4], 1.15, "rockingham", { part: "spout", r1: 0.7 }); S.rod([5.8, cy, 5.4], [6.8, cy, 6.8], 0.7, "rockingham", { part: "spout", r1: 0.55 });
    S.torus(-4.4, cy, 3.8, 1.6, 0.62, "y", "rockingham", { R2: 2.2, part: "handle", d: 2, clip: [Box(-8, -3.6, cy - 2, cy + 2, 0, 8)] });
    if (hot) { K.steam(S, 7, cy, 7.4, C.frame, 3); K.steam(S, 0.4, cy, 8.8, C.frame + 1, 2); }
  });

  // the copper tea kettle (a domed body, a brass knob, the bail with a walnut grip, the gooseneck spout); steaming (3 frames)
  def("tw_kettle", { label: "Tea kettle (copper)", w: 14, d: 11, states: K.STEAM, anim: K.STEAMANIM, h: 12, interact: { label: "Put the kettle on" }, tags: ["kettle", "copper", "stove", "steam"],
    palettes: { "cast iron": { metal: "#4e4a56" }, "tin": { metal: "#c2ccd6" }, "blue graniteware": { metal: "#5a80c0" } } }, (S, st, C) => {
    const cy = -5.5, hot = st !== "cold";
    S.cyl(0, cy, 4.7, 0, 7.6, "copper", { part: "body", prof: (t) => (t < 0.5 ? 1 - t * 0.06 : 0.97 * sqrt(max(0, 1 - ((t - 0.5) / 0.52) ** 2)) + 0.04), tex: (x, y, z, n, c) => (abs(z - 0.7) < 0.4 || abs(z - 4) < 0.3 ? -0.2 : K.gloss(c, n, 0.3)) });
    S.ell(0, cy, 7.8, 1.2, 1.2, 0.9, "brass", { part: "knob", d: 2 });
    S.torus(0, cy, 7.2, 3.8, 0.45, "x", "iron", { R2: 3.4, part: "bail", clip: [Box(-2, 2, cy - 6, cy + 6, 7.4, 13)] });
    S.cylY(0, 10.6, 0.75, cy - 1.7, cy + 1.7, "walnut", { part: "grip", d: 2 });
    S.rod([3.8, cy, 1.6], [5.9, cy, 3.8], 1, "copper", { part: "spout", r1: 0.75 }); S.rod([5.9, cy, 3.8], [6.9, cy, 6.4], 0.75, "copper", { part: "spout", r1: 0.55 });
    if (hot) K.steam(S, 7.1, cy, 7, C.frame, 4);
  });

  // the ironstone pitcher (an embossed band, the spout left, the handle right): empty / milk
  def("tw_pitcher", { label: "Pitcher (ironstone)", w: 12, d: 8, states: ["empty", "milk"], h: 11, tags: ["pitcher", "jug", "milk", "water", "ironstone"],
    palettes: { "blue spongeware": { ceramic: "#8aa6d0" }, "yellowware": { ceramic: "#ecc674" }, "brown stoneware": { ceramic: "#845634" } } }, (S, st) => {
    const cy = -4, prof = (t) => (t < 0.4 ? 0.8 + 0.2 * sin(t / 0.4 * PI / 2) : t < 0.8 ? 1 - (t - 0.4) * 0.6 : 0.76 + (t - 0.8) * 1.1);
    K.vessel(S, 0, cy, 3.6, 0, 10, "ironstone", { t: 0.6, f: 0.6, prof, part: "jug", inA: -0.5, gloss: 0.15, tex: (x, y, z) => (abs(z - 2.5) < 0.4 || abs(z - 7.6) < 0.3 ? -0.2 : null) });
    S.rod([-2.8, cy, 9.6], [-4.8, cy, 10.6], 0.95, "ironstone", { part: "spout", r1: 0.55 });
    S.torus(3.6, cy, 6, 1.9, 0.62, "y", "ironstone", { R2: 3, part: "handle", d: 2, clip: [Box(3, 7, cy - 2, cy + 2, 1, 11)] });
    if (st === "milk") S.cyl(0, cy, 2.6, 1, 9.3, "milk", { part: "milk", flat: true, a: 0.7 });
  });

  // the cream jug (china, cobalt sprigs and band): empty / cream
  def("tw_cream_jug", { label: "Cream jug", w: 8, d: 6, states: ["empty", "cream"], h: 6, tags: ["jug", "creamer", "cream", "milk", "china"], palettes: { "pink lustre": { detail: "#cc7c94" }, "gilt": { detail: "#d8a43a" } } }, (S, st) => {
    const cy = -3;
    K.vessel(S, -0.4, cy, 2.5, 0, 5.4, "china", { t: 0.55, f: 0.5, inA: -0.5, prof: (t) => (t < 0.5 ? 0.82 + 0.18 * sin(t / 0.5 * PI / 2) : 1 - (t - 0.5) * 0.36), part: "jug", gloss: 0.2,
      tex: (x, y, z, n) => (abs(z - 4.5) < 0.35 ? { m: "cobalt" } : n[1] > 0.3 && z > 1.2 && z < 3.8 && K.hash(floor(x * 1.2), floor(z * 1.2)) > 0.7 ? { m: "cobalt", d: 2 } : null) });
    S.rod([-2.6, cy, 5.2], [-3.8, cy, 5.9], 0.6, "china", { part: "spout", r1: 0.35 });
    S.torus(1.9, cy, 3.1, 1.05, 0.45, "y", "china", { R2: 1.5, part: "handle", d: 2, clip: [Box(1.5, 5, cy - 2, cy + 2, 0, 6)] });
    if (st === "cream") S.cyl(-0.4, cy, 1.8, 1, 4.9, "milk", { part: "cream", flat: true, a: 0.7 });
  });

  // the covered butter dish (ironstone): covered / open (a pat of butter, a butter knife)
  def("tw_butter_dish", { label: "Butter dish", w: 11, d: 8, states: ["covered", "open"], h: 5, tags: ["butter", "dish", "ironstone"], palettes: { "pressed glass": { ceramic: "#cfe6f2" }, "yellowware": { ceramic: "#ecc674" } } }, (S, st) => {
    const cy = -4;
    K.vessel(S, 0, cy, 4.8, 0, 1, "ironstone", { ry: 3.6, t: 0.6, f: 0.4, inA: -0.12, prof: (t) => 0.7 + 0.3 * t, part: "dish", tex: (x, y, z, n) => (abs(hypot(x / 4.8, (y - cy) / 3.6) - 0.82) < 0.08 ? { m: "cobalt", in: true } : null) });
    if (st === "covered") {
      S.cyl(0, cy, 3.8, 0.8, 4.2, "ironstone", { ry: 2.8, part: "cover", prof: (t) => 0.25 + 0.75 * sqrt(max(0, 1 - t * t)), tex: (x, y, z, n, c) => (abs(z - 1.5) < 0.35 ? { m: "cobalt" } : K.gloss(c, n, 0.2)) });
      S.ell(0, cy, 4.4, 1, 0.9, 0.8, "ironstone", { part: "knob", d: 2 });
    } else {
      S.box(-2.6, 1.8, cy - 1.6, cy + 1.6, 0.6, 2.8, "butter", { part: "butter", r: 0.5, tex: (x, y, z, n) => (top(n) && abs(y - cy) < 0.35 && x < 0 ? { m: "butter", a: -0.25 } : null) });
      S.rod([0.4, cy + 2.6, 1.3], [5.2, cy - 0.8, 1.3], 0.4, "silver", { part: "knife", d: 2 });
    }
  });

  // the sugar bowl (china, two loop handles, a lid): lidded / open (sugar and a spoon)
  def("tw_sugar_bowl", { label: "Sugar bowl", w: 11, d: 7, states: ["lidded", "open"], h: 7, tags: ["sugar", "bowl", "china"], palettes: { "pink lustre": { detail: "#cc7c94" }, "gilt": { detail: "#d8a43a" } } }, (S, st) => {
    const cy = -3.5;
    S.cyl(0, cy, 1.7, 0, 0.8, "china", { part: "bowl" });
    K.vessel(S, 0, cy, 2.9, 0.6, 4.4, "china", { t: 0.55, f: 0.5, prof: (t) => 0.78 + 0.22 * sin(t * PI * 0.8), part: "bowl", gloss: 0.22, tex: (x, y, z) => (abs(z - 3.8) < 0.35 ? { m: "cobalt" } : null) });
    for (const sx of [-1, 1]) S.torus(sx * 3, cy, 3, 0.95, 0.42, "y", "china", { R2: 1.1, part: "h" + sx, d: 2, clip: [Box(sx < 0 ? -6 : 2.5, sx < 0 ? -2.5 : 6, cy - 2, cy + 2, 0, 6)] });
    if (st === "lidded") { S.cyl(0, cy, 2.9, 4.4, 5.4, "china", { part: "lid", prof: (t) => 1 - t * 0.45, tex: (x, y, z, n, c) => K.gloss(c, n, 0.2) }); S.ell(0, cy, 5.9, 0.85, 0.85, 0.7, "china", { part: "knob", d: 2 }); }
    else { S.cyl(0, cy, 2.3, 1, 4, "sugar", { part: "sugar", flat: true, a: 0.62, tex: (x, y) => (K.hash(floor(x * 2), floor(y * 2)) > 0.8 ? -0.12 : null) }); S.rod([0.2, cy + 0.2, 4], [3, cy - 1.4, 6.6], 0.36, "silver", { part: "spoon", d: 2 }); S.ell(0, cy + 0.3, 4, 0.8, 0.6, 0.35, "silver", { part: "spoon", d: 2 }); }
  });

  // salt and pepper: two pressed-glass shakers with pewter tops (the salt white, the pepper dark)
  def("tw_salt_pepper", { label: "Salt and pepper shakers", w: 7, d: 4, h: 5, tags: ["salt", "pepper", "shakers", "cruet"], regionMap: { salt: "contents", pepper: "contents" }, palettes: { "brass tops": { metal: "#f2c14a" }, "tin tops": { metal: "#c2ccd6" } } }, (S) => {
    const cy = -2;
    for (const [x, m] of [[-1.6, "salt"], [1.6, "pepper"]]) {
      S.cyl(x, cy, 1.3, 0, 3.6, "glass", { part: m, prof: (t) => (t < 0.15 ? 1 : 0.86 + 0.14 * t), tex: (px, py, pz) => (pz < 2.8 ? { m, a: (floor(Math.atan2(py - cy, px - x) * 2.5) & 1) ? 0.12 : -0.05 } : null) });
      S.cyl(x, cy, 1.3, 3.6, 4.8, "pewter", { part: m + "top", prof: (t) => (t < 0.4 ? 1 : 1 - (t - 0.4) * 1.1), tex: (px, py, pz) => (pz > 4.3 && K.hash(floor(px * 3), floor(py * 3)) > 0.7 ? -0.3 : null) });
    }
  });

  // the honey pot: a ribbed beehive (skep) pot in amber glaze with a notched lid and a turned wooden dipper: lidded / open
  def("tw_honey_pot", { label: "Honey pot (beehive)", w: 9, d: 8, states: ["lidded", "open"], h: 8, tags: ["honey", "pot", "beehive", "dipper"], regionMap: { honey: "contents" },
    palettes: { "brown glaze": { ceramic: "#9a5e30" }, "cream stoneware": { ceramic: "#ddcca6" } } }, (S, st) => {
    const cy = -4, rib = (x, y, z, n, c) => (floor(z * 1.1) % 2 ? 0.14 : -0.12) + (K.gloss(c, n, 0.15) || 0);
    S.cyl(0, cy, 3.4, 0, 4.8, "yellowware", { part: "pot", prof: (t) => 0.86 + 0.14 * sin(t * PI * 0.9), tex: rib });
    if (st === "lidded") {
      S.cyl(0, cy, 3.2, 4.8, 7.6, "yellowware", { part: "lid", prof: (t) => 0.12 + 0.88 * sqrt(max(0, 1 - t * t)), tex: rib, cut: [Box(-0.7, 0.7, cy, cy + 4, 4.6, 9)] });
      S.ell(0, cy, 7.7, 0.7, 0.7, 0.6, "yellowware", { part: "lid", d: 2 });
      S.ell(1.9, cy + 1.9, 5, 0.7, 0.6, 0.9, "honey", { part: "drip", d: 2 });
    } else K.vessel(S, 0, cy, 3.3, 3.4, 4.8, "yellowware", { t: 0.6, part: "pot", tex: rib }), S.cyl(0, cy, 2.7, 1, 4.5, "honey", { part: "honey", flat: true, a: 0.66, tex: (x, y) => (hypot(x + 0.9, y - cy + 0.7) < 0.8 ? { m: "honey", a: 0.25 } : null) });
    // the dipper, leaning out of the notch (open: from the honey)
    S.rod([0, cy + 0.6, 2.6], [0.5, cy + 3.2, 9.2], 0.42, "oak", { part: "dipper" });
    S.ell(0, cy + 0.6, st === "lidded" ? 3.4 : 4.2, 0.95, 0.95, 1.2, "oak", { part: "dipper", tex: (x, y, z) => (floor(z * 2.2) % 2 ? { m: "honey", a: 0.05 } : null) });
  });

  // cutlery (a fork, a knife, a spoon: plated, the knife with a walnut handle), shared by the place setting
  function fork(S, x, y0, y1, z, part) {
    S.rod([x, y1, z], [x, y0 + 2.4, z], 0.45, "silver", { part, d: 2 });
    S.box(x - 0.9, x + 0.9, y0 + 1.7, y0 + 2.6, z - 0.3, z + 0.3, "silver", { part, d: 2 });
    for (const dx of [-0.7, 0, 0.7]) S.rod([x + dx, y0 + 1.9, z], [x + dx, y0, z], 0.28, "silver", { part, d: 3 });
  }
  function knife(S, x, y0, y1, z, part) {
    S.box(x - 0.6, x + 0.5, y0, y0 + (y1 - y0) * 0.55, z - 0.25, z + 0.25, "silver", { part, d: 2, r: 0.15 });
    S.cylY(x, z, 0.55, y0 + (y1 - y0) * 0.55, y1, "walnut", { part, d: 2 });
  }
  function spoon(S, x, y0, y1, z, part) {
    S.ell(x, y0 + 1.2, z, 1, 1.4, 0.4, "silver", { part, d: 2 });
    S.rod([x, y0 + 2.4, z], [x, y1, z], 0.45, "silver", { part, d: 2 });
  }
  def("tw_place_setting", { label: "Place setting", w: 22, d: 12, states: ["laid", "supper"], h: 2, surface: { z: 1.5 }, tags: ["place setting", "plate", "fork", "knife", "spoon", "napkin", "supper"],
    regionMap: { napkin: "linen" }, palettes: { "red check napkin": { linen: "#c84a4a" }, "brown transfer": { ceramic: "#efe2c8", detail: "#8a5236" } } }, (S, st) => {
    const cy = -6;
    S.box(-11, -6.6, cy - 4, cy + 4, 0, 0.8, "napkin", { part: "napkin", r: 0.25, tex: (x, y, z, n) => (top(n) && abs(x + 8.8) < 0.3 ? -0.22 : null) });
    fork(S, -8.8, cy - 3.8, cy + 3.8, 1.2, "fork");
    plate(S, 0, cy, 0, "plate");
    if (st === "supper") supper(S, 0, cy, 1.3);
    knife(S, 7.4, cy - 4, cy + 4, 0.4, "knife");
    spoon(S, 9.6, cy - 4, cy + 4, 0.45, "spoon");
  });

  def("tw_cutlery", { label: "Cutlery (fork, knife, spoon)", w: 8, d: 9, h: 1, tags: ["cutlery", "fork", "knife", "spoon", "silverware"], palettes: { "pewter": { metal: "#aeb3bd" }, "bone handle": { wood: "#efe0bc" } } }, (S) => {
    const y0 = -8.6, y1 = -0.4;
    fork(S, -2.6, y0, y1, 0.45, "fork"); knife(S, 0, y0, y1, 0.4, "knife"); spoon(S, 2.6, y0, y1, 0.45, "spoon");
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
