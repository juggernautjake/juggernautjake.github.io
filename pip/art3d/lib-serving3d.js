// Asset wave W2, batch C1: SERVING (tools/map-editor/CATALOGUE.md B.0 "Smallwares: Tableware" and B.8 "Dishes"): the rest of
// the table: a soup tureen (lidded / soup / steaming), a gravy boat, the graniteware coffee pot (steaming), an oval
// platter (empty / roast chicken / roast beef), a tole serving tray (empty / tea / lemonade), a footed fruit compote (full /
// low / empty), an open salt cellar, a caster cruet set, a pewter tankard (shut / open), a pressed-glass tumbler (empty /
// water / milk) and a cut-glass decanter (empty / cider). Small models on the home library's voxel engine through the wave
// kit (art3d/lib-kit3d.js): 8 rotations (round pieces: one view), free scale, recolour by region with presets, both styles
// (art2d/lib-serving2d.js). Model space as in furn-home3d.js: x across, y toward the piece's front (its footprint y −d…0),
// z up, world px. Scale (house-interior.md §2): drawn a little big so they read, beside tableware's plate (11 across) and
// teapot (9 tall). Period (§14): ironstone, pressed glass, graniteware, pewter, japanned tin with gilt.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-serving3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "serving";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  // (serving's own ramps)
  Object.assign(P, { gravy: ["#b8845a", "#8a5a36", "#643e24", "#422814"], tole: ["#6a6474", "#423e4c", "#2e2a36", "#1e1a24"], lemon: ["#fff6b8", "#f6e27a", "#dcbc4a", "#a88a2c"],
    cider: ["#f6c27a", "#d8923e", "#a8662a", "#74421c"], pear: ["#e6eea0", "#c8d26a", "#9cac44", "#6a7a2c"], orange: ["#ffc878", "#f49a3a", "#c86e24", "#8a4618"],
    roast: ["#c87a5a", "#a2523a", "#783828", "#4e2218"], parsley: ["#9ad46a", "#5ea43e", "#3e7a2e", "#28521e"] });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "serving" }, meta), build);
  const top = (n) => n[2] > 0.5;
  const steamy = (st) => /^steaming/.test(st);
  const STEAMS = ["steaming", "steaming1", "steaming2"], STEAMANIM = { steaming: { frames: STEAMS, fps: 5 } };
  // a cobalt band on ironstone at height zb (the tableware set's look)
  const band = (zb, w = 0.38) => (x, y, z) => (abs(z - zb) < w ? { m: "cobalt" } : null);

  // the soup tureen: an oval ironstone tureen on a foot ring, loop handles at the ends, a domed lid with a knob and a notch
  // for the ladle; soup (the lid off, set by); steaming (lidded, the ladle in, steam from the notch and the knob)
  def("sv_tureen", { label: "Soup tureen", w: 18, d: 12, states: ["lidded", "soup"].concat(STEAMS), anim: STEAMANIM, h: 11, interact: { label: "Ladle some soup" },
    tags: ["tureen", "soup", "ironstone", "ladle", "supper", "steam"], regionMap: { soup: "contents" },
    palettes: { "blue transfer": { ceramic: "#e6ecf4", detail: "#34508e" }, "brown transfer": { ceramic: "#efe2c8", detail: "#8a5236" }, "white graniteware": { ceramic: "#f2f4f8", detail: "#5a80c0" } } }, (S, st, C) => {
    const cy = -6, rx = 6.2, ry = 4.6, lid = st !== "soup";
    S.cyl(0, cy, 3.6, 0, 1, "ironstone", { ry: 2.7, part: "foot", prof: (t) => 1 - t * 0.2 });
    K.vessel(S, 0, cy, rx, 0.8, 6.8, "ironstone", { ry, t: 0.7, f: 0.7, part: "bowl", prof: (t) => 0.72 + 0.28 * sin(PI * (0.25 + 0.65 * t)), gloss: 0.22, tex: band(5.7) });
    S.torus(0, cy, 6.8, rx * 0.93, 0.42, "z", "ironstone", { R2: ry * 0.93, part: "bowl" });
    for (const s of [-1, 1]) S.torus(s * 6.4, cy, 5.4, 1.2, 0.48, "y", "ironstone", { R2: 1, part: "h" + s, d: 2, clip: [Box(s < 0 ? -9 : 5.8, s < 0 ? -5.8 : 9, cy - 2, cy + 2, 4, 8.4)] });
    if (lid) {
      const notch = Box(2.4, 4.4, cy + 2.4, cy + 6, 6.2, 10);
      S.cyl(0, cy, rx * 0.93, 6.8, 9.2, "ironstone", { ry: ry * 0.93, part: "lid", prof: (t) => 0.3 + 0.7 * sqrt(max(0, 1 - t * t)), cut: [notch], tex: (x, y, z, n, c) => (abs(z - 7.5) < 0.32 ? { m: "cobalt" } : K.gloss(c, n, 0.25)) });
      S.ell(0, cy, 9.6, 1.1, 0.9, 0.9, "ironstone", { part: "knob", d: 2 });
      S.rod([3, cy + 2.4, 8.4], [7.4, cy + 3.8, 11.2], 0.42, "silver", { part: "ladle", d: 2 });
    } else {
      S.cyl(0, cy, rx - 1.1, 1.6, 5.6, "soup", { ry: ry - 1.1, part: "soup", flat: true, a: 0.6, tex: (x, y) => (K.hash(floor(x * 1.2), floor(y * 1.2)) > 0.86 ? { m: "greens", a: 0.05 } : K.hash(floor(x * 1.3) + 5, floor(y * 1.3)) > 0.9 ? { m: "potato" } : null) });
      S.rod([2.4, cy + 0.6, 5.4], [7, cy + 3.6, 10.4], 0.42, "silver", { part: "ladle", d: 2 });
      S.ell(2.2, cy + 0.4, 5.6, 1.6, 1.4, 0.7, "silver", { part: "ladle", d: 2 });
    }
    if (steamy(st)) { K.steam(S, 3.4, cy + 3.4, 9.4, C.frame, 3); K.steam(S, -1, cy, 10.2, C.frame + 1, 2); }
  });

  // the gravy boat: a low ironstone boat on its own fixed saucer, the spout to the left, a loop handle to the right
  def("sv_gravy_boat", { label: "Gravy boat", w: 14, d: 8, states: ["empty", "gravy"], h: 6, tags: ["gravy", "sauce", "boat", "ironstone", "supper"], regionMap: { gravy: "contents" },
    palettes: { "blue transfer": { ceramic: "#e6ecf4", detail: "#34508e" }, "gilt edge": { detail: "#d8a43a" } } }, (S, st) => {
    const cy = -4;
    K.vessel(S, 0, cy, 6, 0, 0.9, "ironstone", { ry: 3.6, t: 0.5, f: 0.4, inA: -0.12, prof: (t) => 0.7 + 0.3 * t, part: "saucer", tex: (x, y) => (abs(hypot(x / 6, (y - cy) / 3.6) - 0.86) < 0.07 ? { m: "cobalt", in: true } : null) });
    K.vessel(S, 0.4, cy, 3.8, 0.7, 4.4, "ironstone", { ry: 2.4, t: 0.5, f: 0.5, part: "boat", inA: -0.48, prof: (t) => 0.7 + 0.3 * t, gloss: 0.22, tex: band(3.7, 0.3) });
    S.add(S.turned(Box(-6.2, -2.8, cy - 1.1, cy + 1.1, 3.6, 4.2), "y", [-3, cy, 3.9], -0.32), "ironstone", { part: "spout", r: 0.3 });
    S.torus(4.4, cy, 3.8, 1.2, 0.42, "y", "ironstone", { R2: 1.5, part: "handle", d: 2, clip: [Box(4, 7, cy - 2, cy + 2, 1, 6.4)] });
    if (st === "gravy") S.cyl(0.4, cy, 3, 1.2, 3.8, "gravy", { ry: 1.7, part: "gravy", flat: true, a: 0.6, tex: (x, y) => (hypot(x - 0.6, (y - cy + 0.4) * 1.4) < 0.6 ? { m: "gravy", a: 0.3 } : null) });
  });

  // the coffee pot (graniteware "coffee boiler"): a tapered blue-and-white speckled body, a hinged domed lid with a knob, the
  // straight spout to the left, the strap handle to the right; cold / steaming
  def("sv_coffee_pot", { label: "Coffee pot (graniteware)", w: 14, d: 9, states: ["cold"].concat(STEAMS), anim: STEAMANIM, h: 14, interact: { label: "Pour a cup of coffee" },
    tags: ["coffee", "pot", "coffee pot", "graniteware", "enamel", "steam"], regionMap: { navy: "detail" },
    palettes: { "red graniteware": { ceramic: "#c84a4a", detail: "#5a2026" }, "grey graniteware": { ceramic: "#a29ea8", detail: "#4e4a56" }, "white enamel": { ceramic: "#f2f4f8", detail: "#34508e" } } }, (S, st, C) => {
    const cy = -4.5;
    S.cyl(0, cy, 4, 0, 10.4, "gw", { part: "pot", prof: (t) => 1 - t * 0.3, tex: (x, y, z, n, c) => (z < 0.8 || abs(z - 10) < 0.4 ? { m: "navy" } : K.speck(x, y, z) || K.gloss(c, n, 0.25)) });
    S.cyl(0, cy, 2.9, 10.2, 12, "gw", { part: "lid", prof: (t) => 0.35 + 0.65 * sqrt(max(0, 1 - t * t)), tex: (x, y, z, n, c) => K.speck(x, y, z) || K.gloss(c, n, 0.25) });
    S.ell(0, cy, 12.3, 0.9, 0.9, 0.8, "navy", { part: "knob", d: 2 });
    S.rod([-3.4, cy, 3], [-6.4, cy, 9.6], 0.95, "gw", { part: "spout", r1: 0.55, tex: K.speck });
    S.torus(3.6, cy, 6.4, 1.8, 0.52, "y", "gw", { R2: 3.2, part: "handle", d: 2, clip: [Box(3.2, 7, cy - 2, cy + 2, 2.4, 10.6)], tex: K.speck });
    if (steamy(st)) { K.steam(S, -6.6, cy, 10, C.frame, 3); K.steam(S, 0.6, cy, 12.8, C.frame + 1, 2); }
  });

  // the platter: a big oval ironstone platter (a cobalt rim band); empty / a roast chicken / a beef roast with potatoes
  function chicken(S, cy) {
    S.ell(0, cy, 2.8, 3.8, 2.8, 2.4, "crust", { part: "bird", tex: (x, y, z, n, c) => (top(n) && K.hash(floor(x * 1.5), floor(y * 1.5)) > 0.8 ? { m: "hamskin", a: 0.1 } : K.gloss(c, n, 0.28)) });
    for (const s of [-1, 1]) { S.ell(2.6, cy + s * 2.2, 2.4, 2, 1.2, 1.2, "crust", { part: "leg" + s, d: 2 }); S.rod([4.2, cy + s * 2.4, 2.4], [5.6, cy + s * 2.6, 2.8], 0.42, "egg", { part: "leg" + s, d: 2 }); }
    S.ell(-3.4, cy, 3, 0.9, 1.2, 0.8, "crust", { part: "bird", d: 2 });
  }
  def("sv_platter", { label: "Platter (oval)", w: 20, d: 14, states: ["empty", "chicken", "roast"], h: 6, surface: { z: 1.2 }, tags: ["platter", "serving", "ironstone", "roast", "chicken", "supper", "sunday dinner"],
    regionMap: { crust: "contents", roast: "contents", ham: "contents", egg: "contents", hamskin: "contents", parsley: "contents2", potato: "contents3" },
    palettes: { "brown transfer": { ceramic: "#efe2c8", detail: "#8a5236" }, "red transfer": { detail: "#a83a3a" }, "plain white": { detail: "#d6d2c4" } } }, (S, st) => {
    const cy = -7;
    S.cyl(0, cy, 5.4, 0, 0.5, "ironstone", { ry: 3.6, part: "platter" });
    K.vessel(S, 0, cy, 9.4, 0.3, 1.5, "ironstone", { ry: 6.4, t: 0.7, f: 0.5, inA: -0.12, prof: (t) => 0.66 + 0.34 * t, part: "platter", tex: (x, y) => (abs(hypot(x / 9.4, (y - cy) / 6.4) - 0.86) < 0.05 ? { m: "cobalt", in: true } : null) });
    if (st === "chicken") { chicken(S, cy); for (const [x, y] of [[-6, -2.6], [-6.4, 2], [5.8, 3.6], [6, -3.6]]) S.ell(x, cy + y, 1.6, 1.1, 0.9, 0.6, "parsley", { part: "garnish", d: 2 }); }
    else if (st === "roast") {
      S.ell(-0.8, cy, 2.8, 4.4, 3, 2.2, "roast", { part: "roast", tex: (x, y, z, n, c) => (abs(x + 2.6) < 0.35 || abs(x - 0.6) < 0.35 ? { m: "crust", a: -0.2 } : K.gloss(c, n, 0.2)) });
      S.add(S.turned(Box(3.4, 4.4, cy - 2.4, cy + 2.4, 1.2, 4.6), "y", [3.8, cy, 1.2], 0.9), "ham", { part: "slice", tex: (x, y) => (abs(y - cy) > 1.8 ? { m: "roast" } : null) });
      for (const [x, y] of [[-6.4, -2], [-6.2, 2.2], [6, 3.4], [5.4, -3.6], [-3.4, 4.4]]) S.ell(x, cy + y, 1.8, 1.4, 1.2, 1.1, "potato", { part: "p" + x, d: 2 });
      S.ell(2.4, cy + 4.4, 1.6, 1.2, 0.8, 0.5, "parsley", { part: "garnish", d: 2 });
    }
  });

  // the serving tray: japanned tin (tole) with a gilt border and cut-out handles; empty / tea for two / lemonade
  def("sv_tray", { label: "Serving tray (tole)", w: 22, d: 14, states: ["empty", "tea", "lemonade"], h: 8, surface: { z: 1 }, tags: ["tray", "serving tray", "tole", "tea", "lemonade", "porch"],
    regionMap: { tole: "paint", gilt: "detail", lemon: "contents", tea: "contents2", china: "ceramic", glass: "glass", cobalt: "detail2" },
    palettes: { "red tole": { paint: "#a8402e" }, "green tole": { paint: "#3e6a4a" }, "pewter": { paint: "#aeb3bd", detail: "#808692" } } }, (S, st) => {
    const cy = -7, hole = (s) => Box(s * 9.4 - 0.8, s * 9.4 + 0.8, cy - 2, cy + 2, 1, 3);
    S.box(-10.6, 10.6, cy - 6.6, cy + 6.6, 0, 0.6, "tole", { part: "tray", r: 0.3, tex: (x, y, z, n) => (top(n) && (abs(abs(x) - 9) < 0.35 || abs(abs(y - cy) - 5) < 0.35) && abs(x) < 9.4 && abs(y - cy) < 5.4 ? { m: "gilt", d: 2 } : top(n) && hypot(x, (y - cy) * 1.5) < 2 && hypot(x, (y - cy) * 1.5) > 1.4 ? { m: "gilt", d: 2 } : null) });
    S.box(-11, 11, cy - 7, cy + 7, 0.4, 2, "tole", { part: "rim", r: 0.3, cut: [Box(-10.2, 10.2, cy - 6.2, cy + 6.2, 0.6, 3), hole(-1), hole(1)], tex: (x, y, z, n) => (top(n) && z > 1.8 && (floor(x * 1.4) + floor(y * 1.4)) % 3 === 0 ? { m: "gilt", a: -0.15, d: 2 } : null) });
    if (st === "tea") {
      // a china teapot (cobalt band) and two cups on saucers
      S.cyl(-4.6, cy - 1.6, 2.8, 0.6, 5, "china", { part: "pot", prof: (t) => 0.7 + 0.3 * sin(PI * (0.15 + 0.8 * t)), tex: (x, y, z, n, c) => (abs(z - 3.6) < 0.3 ? { m: "cobalt" } : K.gloss(c, n, 0.25)) });
      S.cyl(-4.6, cy - 1.6, 1.6, 5, 5.8, "china", { part: "pot", prof: (t) => 1 - t * 0.5 }); S.ell(-4.6, cy - 1.6, 6.1, 0.6, 0.6, 0.5, "china", { part: "pot", d: 2 });
      S.rod([-2.2, cy - 1.6, 2], [-0.8, cy - 1.6, 4.6], 0.6, "china", { part: "spout", r1: 0.4 });
      S.torus(-7.6, cy - 1.6, 3.2, 1, 0.4, "y", "china", { R2: 1.3, part: "pot", d: 2, clip: [Box(-10, -7.2, cy - 3, cy, 1, 6)] });
      for (const [x, y] of [[3.4, -2.4], [5.6, 2.4]]) {
        K.vessel(S, x, cy + y, 2.4, 0.6, 1.3, "china", { t: 0.4, f: 0.3, inA: -0.1, part: "saucer" + x });
        K.vessel(S, x, cy + y, 1.6, 1.1, 3.2, "china", { t: 0.4, f: 0.4, prof: (t) => 0.7 + 0.3 * t, part: "cup" + x, tex: band(2.7, 0.25) });
        S.cyl(x, cy + y, 1.2, 1.6, 2.9, "tea", { part: "tea" + x, flat: true, a: 0.62 });
        S.torus(x + 1.7, cy + y, 2.2, 0.6, 0.3, "y", "china", { part: "cup" + x, d: 2, clip: [Box(x + 1.4, x + 3, cy + y - 1, cy + y + 1, 1, 4)] });
      }
    } else if (st === "lemonade") {
      S.cyl(-4, cy - 1, 2.6, 0.6, 9, "glass", { part: "pitcher", a: 0.55, prof: (t) => (t < 0.7 ? 1 : 1 - (t - 0.7) * 0.6), tex: (x, y, z) => (z < 7 ? { m: "lemon", a: (floor(atan2(y - cy + 1, x + 4) * 3) & 1) ? 0.12 : -0.02 } : null) });
      S.rod([-6.2, cy - 1, 8.4], [-7.6, cy - 1, 9.4], 0.6, "glass", { part: "pitcher", r1: 0.35, a: 0.55 });
      S.torus(-1.2, cy - 1, 5, 1.4, 0.42, "y", "glass", { R2: 2.2, part: "pitcher", d: 2, a: 0.55, clip: [Box(-1.6, 1, cy - 2, cy, 1, 9)] });
      for (const [x, y] of [[3.4, -2.6], [6.2, 1.6], [2, 2.6]]) S.cyl(x, cy + y, 1.3, 0.6, 4.6, "glass", { part: "gl" + x, a: 0.55, prof: (t) => 0.85 + 0.15 * t, tex: (px, py, pz) => (pz < 3.6 ? { m: "lemon", a: 0.05 } : null) });
      S.ell(3.6, cy - 2.4, 4.8, 0.7, 0.4, 0.7, "lemon", { part: "slice", d: 2 });
    }
  });

  // the fruit compote: a footed pressed-glass bowl (diamond-cut), heaped with apples, pears, an orange and a bunch of grapes
  // spilling over the rim; full / low / empty
  const FRUIT = [[-2.4, -1.2, 7.6, "apple"], [1.6, -1.8, 7.6, "orange"], [2.6, 1.4, 7.6, "apple"], [-1.4, 2, 7.6, "pear"], [-0.2, 0, 9.6, "apple"], [1.8, 0.2, 9.4, "pear"]];
  def("sv_fruit_bowl", { label: "Fruit bowl (footed compote)", w: 14, d: 14, states: ["full", "low", "empty"], round: true, h: 12, tags: ["fruit", "fruit bowl", "compote", "apples", "pears", "grapes", "orange", "pressed glass"],
    regionMap: { apple: "contents", pear: "contents2", orange: "contents3", berry: "contents4", glass: "glass" },
    palettes: { "milk glass": { glass: "#f4f2ec" }, "amber glass": { glass: "#f2c478" }, "ironstone": { glass: "#efece2" }, "green apples": { contents: "#a8c84a" } } }, (S, st) => {
    const cy = -7, n = st === "full" ? 6 : st === "low" ? 2 : 0;
    const cut = (x, y, z) => ((floor((atan2(y - cy, x) / TAU) * 16 + z * 0.7) + floor(z * 0.7)) % 2 ? 0.14 : -0.06);
    S.cyl(0, cy, 3.2, 0, 0.9, "glass", { part: "foot", a: 0.55, prof: (t) => 1 - t * 0.3 });
    S.cyl(0, cy, 0.95, 0.9, 3.6, "glass", { part: "stem", a: 0.55, prof: (t) => (abs(t - 0.5) < 0.2 ? 1.5 : 1) });
    K.vessel(S, 0, cy, 6.2, 3.4, 7.2, "glass", { t: 0.6, f: 0.6, inA: -0.25, a: 0.55, prof: (t) => 0.45 + 0.55 * sin(t * PI / 2), part: "bowl", tex: cut });
    S.torus(0, cy, 7.2, 6, 0.4, "z", "glass", { part: "bowl", a: 0.6, tex: (x, y) => (floor((atan2(y - cy, x) / TAU) * 24) % 2 ? 0.2 : -0.05) });
    FRUIT.slice(0, n).forEach(([x, y, z, m], i) => {
      if (m === "pear") { S.ell(x, cy + y, z - 0.2, 1.7, 1.7, 1.6, m, { part: "f" + i, d: 2 }); S.ell(x + 0.3, cy + y, z + 1.4, 1.1, 1.1, 1.3, m, { part: "f" + i, d: 2 }); S.rod([x + 0.4, cy + y, z + 2.4], [x + 0.8, cy + y, z + 3.1], 0.3, "brown", { part: "f" + i }); }
      else S.ell(x, cy + y, z, 2, 2, 1.85, m, { part: "f" + i, d: 2, tex: (px, py, pz, nn, C) => (m === "orange" && K.hash(floor(px * 2), floor(pz * 2 + py)) > 0.75 ? -0.12 : K.gloss(C, nn, 0.22)) });
      if (m === "apple") S.rod([x, cy + y, z + 1.6], [x + 0.4, cy + y, z + 2.4], 0.3, "brown", { part: "f" + i });
    });
    if (n === 6) for (let k = 0; k < 9; k++) { const gx = 3.8 + (k % 3) * 0.9 + floor(k / 3) * 0.3, gz = 7.6 - floor(k / 3) * 1.1 - (k % 3) * 0.15; S.ell(gx, cy + 2.6 + (k % 2) * 0.5, gz, 0.75, 0.75, 0.75, "berry", { part: "grapes", d: 2 }); }
    if (n === 6) S.ell(4.2, cy + 2.4, 8.6, 1.2, 0.5, 0.4, "greens", { part: "grapes", d: 2 });
  });

  // the open salt cellar: a little pressed-glass dish on four ball feet, salt and a tiny spoon
  def("sv_salt_cellar", { label: "Salt cellar (open)", w: 7, d: 6, h: 3, tags: ["salt", "salt cellar", "salt dip", "pressed glass", "table"], regionMap: { salt: "contents", glass: "glass", silver: "metal" },
    palettes: { "cobalt glass": { glass: "#5a80c0" }, "pewter": { glass: "#aeb3bd" } } }, (S) => {
    const cy = -3;
    for (const [x, y] of [[-1.8, -1.4], [1.8, -1.4], [-1.8, 1.4], [1.8, 1.4]]) S.ell(x, cy + y, 0.5, 0.55, 0.55, 0.55, "glass", { part: "feet", a: 0.55, d: 2 });
    K.vessel(S, 0, cy, 2.8, 0.6, 2.4, "glass", { ry: 2.4, t: 0.5, f: 0.5, inA: -0.2, a: 0.55, part: "dish", tex: (x, y, z) => (floor((atan2(y - cy, x) / TAU) * 12) % 2 ? 0.16 : -0.05) });
    S.cyl(0, cy, 2, 1.1, 2, "salt", { ry: 1.6, part: "salt", flat: true, a: 0.62 });
    S.rod([0.4, cy, 2.1], [3.4, cy - 1.6, 2.6], 0.25, "silver", { part: "spoon", d: 3 }); S.ell(0.2, cy + 0.1, 2.1, 0.6, 0.45, 0.25, "silver", { part: "spoon", d: 3 });
  });

  // the caster (cruet) set: a silver-plate stand with a ring handle holding oil and vinegar bottles, a mustard pot and a
  // pepper caster
  def("sv_cruet", { label: "Cruet set (caster)", w: 10, d: 10, h: 15, tags: ["cruet", "caster", "oil", "vinegar", "mustard", "pepper", "condiments", "table"],
    regionMap: { silver: "metal", glass: "glass", cider: "contents", mustard: "contents2", pickle: "contents3" }, palettes: { "pewter": { metal: "#aeb3bd" }, "brass": { metal: "#f2c14a" } } }, (S) => {
    const cy = -5;
    S.cyl(0, cy, 4.6, 0, 0.8, "silver", { part: "base", prof: (t) => 1 - t * 0.15 });
    for (const [x, y] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]].map(([a, b]) => [a * 0.7, b * 0.7])) S.ell(x * 1.15, cy + y * 1.15, 0.2, 0.6, 0.6, 0.5, "silver", { part: "base", d: 2 });
    S.torus(0, cy, 4.6, 4.4, 0.32, "z", "silver", { part: "ring" });
    S.rod([0, cy, 0.8], [0, cy, 12.4], 0.45, "silver", { part: "post" });
    S.torus(0, cy, 13.6, 1.3, 0.4, "y", "silver", { R2: 1.4, part: "loop", d: 2 });
    const bottle = (x, y, m, part) => {
      S.cyl(x, cy + y, 1.45, 0.8, 6.4, "glass", { part, a: 0.55, prof: (t) => (t < 0.6 ? 1 : 1 - (t - 0.6) * 1.6), tex: (px, py, pz) => (pz < 4.2 ? { m, a: 0.08 } : null) });
      S.cyl(x, cy + y, 0.5, 6.4, 8.4, "glass", { part, a: 0.55 }); S.ell(x, cy + y, 8.8, 0.7, 0.7, 0.7, "glass", { part, a: 0.62, d: 2 });
    };
    bottle(-2, -1.4, "cider", "oil"); bottle(2, 1.4, "pickle", "vinegar");
    S.cyl(2, cy - 1.6, 1.3, 0.8, 4.2, "glass", { part: "mustard", a: 0.55, tex: (x, y, z) => (z < 3.4 ? { m: "mustard" } : null) }); S.cyl(2, cy - 1.6, 1.35, 4.2, 5, "silver", { part: "mustard", prof: (t) => 1 - t * 0.4 });
    S.cyl(-2, cy + 1.6, 1.2, 0.8, 5.2, "glass", { part: "pepper", a: 0.55, tex: (x, y, z) => (z < 4 ? { m: "pepper" } : null) }); S.cyl(-2, cy + 1.6, 1.2, 5.2, 6.6, "silver", { part: "pepper", prof: (t) => 1 - t * 0.6, tex: (x, y, z) => (K.hash(floor(x * 3), floor(z * 3)) > 0.7 ? -0.3 : null) });
  });

  // the pewter tankard: a straight drum with a hinged lid and thumb-piece, a strap handle; shut / open (cider in it)
  def("sv_tankard", { label: "Tankard (pewter)", w: 10, d: 7, states: ["shut", "open"], h: 10, tags: ["tankard", "mug", "pewter", "cider", "GrandPip"], regionMap: { pewter: "metal", cider: "contents" },
    palettes: { "silver plate": { metal: "#ccd2dc" }, "copper": { metal: "#e08a4a" } } }, (S, st) => {
    const cx = -0.8, cy = -3.5;
    K.vessel(S, cx, cy, 2.9, 0, 7, "pewter", { t: 0.5, f: 0.6, part: "drum", prof: (t) => 1 - t * 0.12, gloss: 0.25, tex: (x, y, z) => (abs(z - 0.8) < 0.3 || abs(z - 6.2) < 0.3 ? -0.22 : null) });
    S.torus(cx + 3, cy, 3.6, 2, 0.55, "y", "pewter", { R2: 2.8, part: "handle", d: 2, clip: [Box(cx + 2.4, cx + 6, cy - 2, cy + 2, 0, 7.4)] });
    if (st === "shut") {
      S.cyl(cx, cy, 2.75, 7, 8, "pewter", { part: "lid", prof: (t) => 1 - t * 0.35, tex: (x, y, z, n, c) => K.gloss(c, n, 0.25) });
      S.ell(cx + 3, cy, 8.2, 0.8, 0.6, 0.8, "pewter", { part: "thumb", d: 2 });
    } else {
      S.add(S.turned(Box(cx - 2.75, cx + 2.75, cy - 2.6, cy + 2.6, 7, 7.7), "y", [cx + 2.8, cy, 7.4], -1.35), "pewter", { part: "lid" });
      S.ell(cx + 3.4, cy, 8, 0.8, 0.6, 0.8, "pewter", { part: "thumb", d: 2 });
      S.cyl(cx, cy, 2.3, 1, 6.4, "cider", { part: "cider", flat: true, a: 0.62, tex: (x, y) => (K.hash(floor(x * 2), floor(y * 2)) > 0.8 ? { m: "milk", a: -0.1 } : null) });
    }
  });

  // a pressed-glass tumbler (a fluted lower half): empty / water / milk
  def("sv_tumbler", { label: "Tumbler (pressed glass)", w: 4, d: 4, states: ["empty", "water", "milk"], round: true, h: 5, tags: ["glass", "tumbler", "water", "milk", "drink", "pressed glass"],
    regionMap: { glass: "glass", water: "contents", milk: "contents" }, palettes: { "amber glass": { glass: "#f2c478" }, "blue glass": { glass: "#7a98d0" }, "green glass": { glass: "#8ab878" } } }, (S, st) => {
    const cy = -2;
    const flute = (x, y, z) => (z < 2.4 ? (floor((atan2(y - cy, x) / TAU) * 10) % 2 ? 0.18 : -0.05) : null);
    if (st !== "empty") S.cyl(0, cy, 1.45, 0.6, 3.8, st === "milk" ? "milk" : "water", { part: "drink", a: st === "milk" ? 0.6 : 0.4 });
    K.vessel(S, 0, cy, 1.9, 0, 5, "glass", { t: 0.35, f: 0.7, inA: st === "empty" ? -0.2 : 0, a: 0.55, part: "glass", prof: (t) => 0.86 + 0.14 * t, tex: (x, y, z, n) => {
      const f = flute(x, y, z); if (st !== "empty" && n[1] > 0.2 && z > 0.8 && z < 3.8) return { m: st === "milk" ? "milk" : "water", a: (f || 0) + (st === "milk" ? 0 : 0.1) };
      return f; } });
  });

  // the cut-glass decanter: a squat faceted body, a tall neck with rings, a ball stopper; empty / cider
  def("sv_decanter", { label: "Decanter (cut glass)", w: 7, d: 7, states: ["empty", "cider"], round: true, h: 13, tags: ["decanter", "glass", "cut glass", "cider", "parlour", "sideboard"],
    regionMap: { glass: "glass", cider: "contents" }, palettes: { "cranberry glass": { glass: "#d45a78" }, "cobalt glass": { glass: "#5a80c0" }, "elderberry": { contents: "#6e2a4a" } } }, (S, st) => {
    const cy = -3.5, full = st === "cider";
    const facet = (x, y, z) => (floor((atan2(y - cy, x) / TAU) * 12 + (floor(z * 0.8) % 2) * 0.5) % 2 ? 0.2 : -0.06);
    S.cyl(0, cy, 3.2, 0, 6, "glass", { part: "body", a: 0.55, prof: (t) => (t < 0.7 ? 0.9 + 0.1 * sin(t / 0.7 * PI) : 1 - (t - 0.7) * 2.3), tex: (x, y, z, n) => (full && z < 4.6 && n[1] > -0.2 ? { m: "cider", a: facet(x, y, z) } : facet(x, y, z)) });
    S.cyl(0, cy, 0.95, 5.8, 9.6, "glass", { part: "neck", a: 0.55, tex: (x, y, z) => (abs(z - 7) < 0.3 || abs(z - 8) < 0.3 ? 0.2 : null) });
    S.torus(0, cy, 9.6, 1.1, 0.35, "z", "glass", { part: "neck", a: 0.6 });
    S.cyl(0, cy, 0.5, 9.6, 10.6, "glass", { part: "stopper", a: 0.55 }); S.ell(0, cy, 11.6, 1.3, 1.3, 1.3, "glass", { part: "stopper", a: 0.6, d: 2, tex: (x, y, z) => facet(x, y, z) * 1.2 });
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
