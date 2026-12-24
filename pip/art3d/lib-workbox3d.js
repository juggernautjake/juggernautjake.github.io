// Asset wave W2, batch A3: the WORKBOX (tools/map-editor/CATALOGUE.md B.0 "Smallwares" cookware and B.8 "Tools",
// "Sewing and knitting"): kitchen utensils (a ladle, a rolling pin, a whisk, the coffee mill, a mortar and pestle), hand
// tools (a claw hammer, a hand saw, pliers, an oil can) and the sewing things (a tomato pincushion, spools of thread, shears,
// knitting in progress, the sewing basket, a button tin). Models on the home library's voxel engine through the wave kit
// (art3d/lib-kit3d.js): 8 rotations, free scale, recolour by region with presets, both styles (art2d/lib-workbox2d.js).
// Tools lie flat on a bench or table the way they're put down. Scale and period: tools/house-interior.md §2, §14.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-workbox3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "workbox";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome;
  Object.assign(P, { maple: ["#f6dcae", "#e2be86", "#bc965e", "#86683c"], steel: ["#e6eaf0", "#b4bac6", "#7e8694", "#525866"], hickory: ["#e8c08a", "#c89a62", "#9c7242", "#6a4c2a"],
    yarnRose: ["#f6b4bc", "#e08494", "#b45a70", "#7c3a52"], yarnBlue: ["#b4c8ec", "#7a98d0", "#56709e", "#3a4c70"], thread: ["#f08a7a", "#d2564e", "#a43a3a", "#6c2228"],
    tomato: ["#ff8a7a", "#e2504a", "#ae3238", "#741e28"], strawberry: ["#ff9a8a", "#e8584a", "#b43a34", "#76221e"], japan: P.japan || ["#d46a56", "#a8402e", "#7a2a20", "#4c1814"] });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "workbox" }, meta), build);
  const top = (n) => n[2] > 0.5;
  const MAP_TOOLS = { steel: "metal", maple: "wood", hickory: "wood" };

  // ---- kitchen utensils
  // the ladle: a graniteware (blue speckled) ladle with a hooked handle, lying on its side
  def("wb_ladle", { label: "Ladle (graniteware)", w: 15, d: 6, h: 3, tags: ["ladle", "kitchen", "utensil", "graniteware", "soup"], palettes: { "tin": { ceramic: "#c2ccd6" }, "red graniteware": { ceramic: "#c84a4a" } } }, (S) => {
    const cy = -3;
    K.vessel(S, -4.4, cy, 2.8, 0.2, 2.6, "gw", { t: 0.5, f: 0.5, prof: (t) => 0.5 + 0.5 * sin(t * PI / 2), part: "bowl", tex: K.speck, gloss: 0.25 });
    S.rod([-1.8, cy, 2.4], [6.4, cy + 0.6, 1.2], 0.5, "gw", { part: "handle", tex: K.speck }); S.rod([6.4, cy + 0.6, 1.2], [7.2, cy + 0.6, 2.2], 0.45, "gw", { part: "handle" });
  });
  // the rolling pin: turned maple, the roller dusted with flour
  def("wb_rolling_pin", { label: "Rolling pin", w: 18, d: 4, h: 3, tags: ["rolling pin", "baking", "kitchen", "pastry"], regionMap: MAP_TOOLS, palettes: { "walnut": { wood: "#84502e" }, "pine": { wood: "#d4a670" } } }, (S) => {
    const cy = -2;
    S.cylX(cy, 1.7, 1.7, -5.6, 5.6, "maple", { part: "roller", grain: "x", tex: (x, y, z, n) => (n[2] > 0.6 && K.hash(floor(x * 1.5), floor(y * 3)) > 0.6 ? { m: "flour" } : null) });
    for (const sx of [-1, 1]) { S.cylX(cy, 1.7, 0.55, sx < 0 ? -6.4 : 5.6, sx < 0 ? -5.6 : 6.4, "maple", { part: "neck" + sx }); S.cylX(cy, 1.7, 0.85, sx < 0 ? -9 : 6.4, sx < 0 ? -6.4 : 9, "maple", { part: "h" + sx, prof: (t) => 0.75 + 0.25 * sin(t * PI), grain: "x" }); }
  });
  // the balloon whisk: tinned wire loops on a turned wooden handle
  def("wb_whisk", { label: "Whisk", w: 14, d: 6, h: 4, tags: ["whisk", "kitchen", "baking", "eggs"], regionMap: MAP_TOOLS, palettes: { "walnut handle": { wood: "#84502e" } } }, (S) => {
    const cy = -3;
    for (let i = 0; i < 4; i++) S.add(S.turned(K.shapes.Torus(-2.2, cy, 2, 4.6, 2.3, 0.3, "y"), "x", [0, cy, 2], i * PI / 4), "tin", { part: "wire" + i, d: 2 });
    S.cylX(cy, 2, 0.75, 2, 6.8, "maple", { part: "handle", prof: (t) => 0.8 + 0.25 * sin(t * PI), grain: "x" });
    S.cylX(cy, 2, 0.9, 1.6, 2.4, "tin", { part: "ferrule" });
  });
  // the coffee mill: a dovetailed box grinder with a drawer, the iron hopper and the crank on top
  def("wb_coffee_mill", { label: "Coffee mill", w: 8, d: 8, h: 13, interact: { label: "Grind the coffee" }, tags: ["coffee", "grinder", "mill", "kitchen"], regionMap: { walnut: "wood", iron: "metal", brass: "metal2" },
    palettes: { "oak": { wood: "#b47c46" }, "painted red": { wood: "#b05a46" } } }, (S) => {
    const cy = -4;
    S.box(-3.4, 3.4, cy - 3.4, cy + 3.4, 0, 6.6, "walnut", { part: "box", grain: "z", tex: (x, y, z, n) => (n[1] > 0.6 ? (abs(z - 2.2) < 1.3 && abs(x) < 2.4 ? (abs(z - 2.2) > 0.9 || abs(x) > 2 ? -0.25 : null) : null) : (abs(abs(x) - 3.4) < 0.4 && floor(z) % 2 ? -0.18 : null)) });
    S.ell(0, cy + 3.5, 2.2, 0.55, 0.45, 0.55, "brass", { part: "knob", d: 3 });
    S.cyl(0, cy, 2.6, 6.6, 8.8, "iron", { part: "hopper", prof: (t) => 0.7 + 0.3 * t, tex: (x, y, z, n) => (top(n) && hypot(x, y - cy) < 1.6 ? -0.4 : null) });
    S.rod([0, cy, 8.8], [0, cy, 10.4], 0.45, "iron", { part: "shaft" });
    S.rod([0, cy, 10.2], [3.6, cy - 1.2, 10.2], 0.4, "iron", { part: "crank", d: 2 });
    S.rod([3.6, cy - 1.2, 10.2], [3.6, cy - 1.2, 12.2], 0.55, "walnut", { part: "grip", d: 2 });
  });
  // a mortar and pestle (grey stoneware mortar, a turned pestle in it)
  def("wb_mortar", { label: "Mortar and pestle", w: 8, d: 8, round: false, h: 8, tags: ["mortar", "pestle", "herbs", "kitchen", "spices"], regionMap: { stone: "stone", maple: "wood" },
    palettes: { "brass": { stone: "#f2c14a" }, "marble": { stone: "#ecebf0" } } }, (S) => {
    const cy = -4;
    K.vessel(S, 0, cy, 3.3, 0, 4.2, "stone", { t: 0.9, f: 1.2, prof: (t) => 0.82 + 0.18 * sin(t * PI * 0.6), part: "mortar", gloss: 0.12 });
    S.rod([-0.4, cy + 0.2, 1.6], [1.6, cy - 0.6, 7.6], 0.55, "maple", { part: "pestle", r1: 0.75 });
    S.ell(-0.4, cy + 0.2, 1.7, 0.95, 0.95, 0.95, "maple", { part: "pestle" });
  });

  // ---- hand tools (lying flat)
  def("wb_hammer", { label: "Claw hammer", w: 13, d: 6, h: 3, tags: ["hammer", "tool", "workshop", "nails"], regionMap: MAP_TOOLS, palettes: { "oak handle": { wood: "#b47c46" }, "black head": { metal: "#4e4a56" } } }, (S) => {
    const cy = -3;
    S.cylX(cy + 0.4, 0.9, 0.75, -2.4, 6.4, "hickory", { part: "handle", grain: "x", prof: (t) => 0.85 + 0.2 * t });
    S.box(-4.4, -2.2, cy - 2.6, cy + 1.6, 0.1, 1.9, "steel", { part: "head", r: 0.3, tex: (x, y, z, n, C) => K.gloss(C, n, 0.25) });
    S.cylY(-3.3, 1, 0.95, cy + 1.4, cy + 2.6, "steel", { part: "face" });
    for (const dx of [-0.5, 0.5]) S.rod([-3.3 + dx, cy - 2.6, 1], [-3.3 + dx * 2.2, cy - 4.4, 0.8], 0.45, "steel", { part: "claw" });
  });
  def("wb_saw", { label: "Hand saw", w: 22, d: 8, h: 2, tags: ["saw", "tool", "workshop", "carpentry"], regionMap: MAP_TOOLS, palettes: { "walnut handle": { wood: "#84502e" } } }, (S) => {
    const cy = -4;
    S.fn([-11, cy - 3.2, 0, 4, cy + 2.4, 0.6], (x, y, z) => { const w = 1.4 + (x + 11) / 15 * 2.4; return max(abs(y - cy + (w - 2.6) * 0.5) - w / 2 - ((y - cy) < 0 && floor(x * 1.4) % 2 ? -0.35 : 0), max(-11 - x, x - 4), max(-z, z - 0.6)); }, "steel", { part: "blade", tex: (x, y, z, n, C) => (abs(x + 2) < 0.4 ? -0.15 : K.gloss(C, n, 0.2)) });
    S.box(3.6, 9.6, cy - 3.2, cy + 3.4, 0, 1.4, "hickory", { part: "handle", r: 0.5, grain: "x", cut: [Box(5.4, 8.4, cy - 1.4, cy + 1.4, -1, 3)] });
    for (const yy of [cy - 1.6, cy + 1.6]) S.cyl(4.6, yy, 0.45, 1.3, 1.7, "brass", { part: "screw" + yy, d: 3 });
  });
  def("wb_pliers", { label: "Pliers", w: 10, d: 6, h: 2, tags: ["pliers", "tool", "workshop", "wire"], regionMap: MAP_TOOLS, palettes: { "blued steel": { metal: "#5a6274" } } }, (S) => {
    const cy = -3;
    for (const s of [-1, 1]) { S.rod([-4.4, cy + s * 0.35, 0.6], [-1, cy + s * 0.45, 0.6], 0.5, "steel", { part: "jaw" + s, r1: 0.7 }); S.rod([-0.6, cy, 0.6], [4.6, cy + s * 2, 0.6], 0.55, "steel", { part: "arm" + s, r1: 0.65 }); }
    S.cyl(-0.6, cy, 1.05, 0.1, 1.2, "steel", { part: "pivot", tex: (x, y) => (hypot(x + 0.6, y - cy) < 0.4 ? -0.3 : null) });
  });
  // the oil can: a tin pump oiler (a round body, the long spout)
  def("wb_oil_can", { label: "Oil can", w: 11, d: 7, h: 7, tags: ["oil can", "oiler", "tool", "workshop", "machine"], palettes: { "brass": { metal: "#f2c14a" }, "red painted": { metal: "#b05a46" } } }, (S) => {
    const cy = -3.5;
    S.cyl(-1.5, cy, 3, 0, 3.4, "tin", { part: "body", prof: (t) => 1 - t * t * 0.4, tex: (x, y, z, n, C) => (abs(z - 0.6) < 0.35 ? -0.2 : K.gloss(C, n, 0.3)) });
    S.cyl(-1.5, cy, 1, 3.3, 4.6, "brass", { part: "cap" });
    S.rod([-0.6, cy, 4.4], [7.4, cy, 7], 0.42, "brass", { part: "spout", r1: 0.22 });
    S.torus(-4.6, cy, 2.2, 0.9, 0.35, "y", "tin", { R2: 1.3, part: "thumb", d: 2, clip: [Box(-7, -4.2, cy - 1, cy + 1, 0, 5)] });
  });

  // ---- sewing and knitting
  // a tomato pincushion with its strawberry emery, a few glass-headed pins
  def("wb_pincushion", { label: "Pincushion (tomato)", w: 7, d: 6, h: 6, tags: ["pincushion", "sewing", "pins", "tomato"], regionMap: { tomato: "fabric", strawberry: "fabric2", greens: "fabric3" },
    palettes: { "blue calico": { fabric: "#7898d0" }, "mustard": { fabric: "#e2a854" } } }, (S) => {
    const cy = -3;
    S.ell(-0.6, cy, 2.2, 3, 2.7, 2.1, "tomato", { part: "tom", tex: (x, y, z, n) => { const a = atan2(y - cy, x + 0.6); return abs(sin(a * 3)) < 0.18 && z > 1 ? -0.25 : null; } });
    S.ell(-0.6, cy, 4.3, 1.2, 1.1, 0.5, "greens", { part: "cap" });
    S.ell(3.2, cy + 1.2, 1.4, 1.1, 1, 1.5, "strawberry", { part: "berry", tex: (x, y, z) => (K.hash(floor(x * 2), floor(z * 2)) > 0.75 ? { m: "flax" } : null) });
    S.rod([3.2, cy + 1.2, 2.8], [2.4, cy + 0.4, 4.4], 0.3, "linen", { part: "cord" });
    [[-1.8, -0.8, "blue"], [0.6, 0.6, "butter"], [-0.4, 1.4, "linen"], [0.4, -1.2, "red"]].forEach(([x, y, c], i) => { S.rod([x - 0.6, cy + y, 3.6], [x - 0.9, cy + y * 1.2, 5.6], 0.18, "steel", { part: "pin" + i, d: 3 }); S.ell(x - 0.9, cy + y * 1.2, 5.7, 0.45, 0.45, 0.45, c, { part: "pin" + i, d: 3 }); });
  });
  // spools of thread: three turned wooden spools (red, navy, white thread) and a thimble
  def("wb_thread_spools", { label: "Spools of thread", w: 11, d: 6, h: 4, tags: ["thread", "spools", "sewing", "cotton", "thimble"], regionMap: { maple: "wood", thread: "fabric", navy: "fabric2", linen: "fabric3", pewter: "metal" },
    palettes: { "greens and gold": { fabric: "#5c9a44", fabric2: "#e2a854" } } }, (S) => {
    const cy = -3;
    // two spools lying on their sides (the thread shows), one standing
    [[-2.6, -1.4, "thread"], [-1.8, 1.8, "navy"]].forEach(([x, y, m], i) => {
      for (const dx of [-1.9, 1.5]) S.cylX(cy + y, 1.75, 1.75, x + dx, x + dx + 0.5, "maple", { part: "s" + i });
      S.cylX(cy + y, 1.75, 1.4, x - 1.4, x + 1.5, m, { part: "t" + i, tex: (px, py, pz) => (floor(px * 3) % 2 ? 0.12 : -0.06) });
    });
    for (const z of [0, 3.4]) S.cyl(3.4, cy - 0.4, 1.7, z, z + 0.6, "maple", { part: "s2" });
    S.cyl(3.4, cy - 0.4, 1.4, 0.6, 3.4, "linen", { part: "t2", tex: (px, py, pz) => (floor(pz * 3) % 2 ? 0.1 : -0.06) });
    S.cyl(2.8, cy + 2.2, 0.95, 0, 1.6, "pewter", { part: "thimble", prof: (t) => 1 - t * t * 0.3, tex: (x, y, z) => (K.hash(floor(x * 3), floor(z * 3 + y)) > 0.5 ? -0.2 : null) });
  });
  // dressmaker's shears (steel blades, black-japanned bows)
  def("wb_scissors", { label: "Shears", w: 11, d: 6, h: 1, tags: ["scissors", "shears", "sewing", "cutting"], regionMap: { steel: "metal", iron: "metal2" }, palettes: { "brass bows": { metal2: "#f2c14a" } } }, (S) => {
    const cy = -3;
    for (const s of [-1, 1]) {
      S.add(S.turned({ bb: [-5.6, cy - 1, 0, 1, cy + 1, 0.6], g: (x, y, z) => max(abs(y - cy) - (0.25 + 0.55 * (x + 5.6) / 6.6), max(-5.6 - x, x - 1), max(-z, z - 0.6)) }, "z", [0.4, cy, 0], s * 0.18), "steel", { part: "blade" + s, d: 2 });
      S.torus(3, cy + s * 1.4, 0.5, 1.2, 0.4, "z", "iron", { part: "bow" + s, R2: s < 0 ? 0.9 : 1.1 });
      S.rod([0.4, cy, 0.5], [2, cy + s * 1.1, 0.5], 0.4, "iron", { part: "bow" + s });
    }
    S.cyl(0.4, cy, 0.55, 0.4, 1.1, "brass", { part: "rivet", d: 3 });
  });
  // knitting in progress: a piece on two needles (a scarf in rows), the ball of yarn it comes from; started / half / nearly
  const KNIT = ["cast_on", "half", "nearly"];
  def("wb_knitting", { label: "Knitting in progress", w: 16, d: 10, states: KNIT, h: 4, tags: ["knitting", "needles", "yarn", "scarf", "Mom"], interact: { label: "Look at the knitting" }, regionMap: { yarnRose: "fabric", maple: "wood" },
    palettes: { "indigo wool": { fabric: "#6f86ae" }, "mustard wool": { fabric: "#e2a854" }, "sage wool": { fabric: "#94b676" } } }, (S, st) => {
    const cy = -5, len = [1.2, 4.2, 7.4][KNIT.indexOf(st)] ?? 1.2;
    // the needles, crossed, the work hanging from them toward the front
    S.rod([-7.4, cy - 2.6, 0.9], [3.6, cy - 1.2, 0.9], 0.4, "maple", { part: "n1" }); S.ell(-7.6, cy - 2.6, 0.9, 0.7, 0.7, 0.7, "maple", { part: "n1" });
    S.rod([-6.6, cy - 0.4, 1.2], [3.2, cy - 2.8, 1.2], 0.4, "maple", { part: "n2" }); S.ell(-6.8, cy - 0.4, 1.2, 0.7, 0.7, 0.7, "maple", { part: "n2" });
    S.box(-4.6, 0.4, cy - 1.6, cy - 1.6 + len, 0, 0.9, "yarnRose", { part: "work", r: 0.3, tex: (x, y) => ((floor(x * 1.4) + (floor(y * 1.4) % 2)) % 2 ? 0.14 : -0.1) + (floor(y - cy) % 3 === 0 ? -0.08 : 0) });
    // the ball and its strand
    S.ell(5.6, cy + 1.4, 2.2, 2.4, 2.3, 2.2, "yarnRose", { part: "ball", tex: (x, y, z) => (abs(sin((x - 5.6) * 2.2 + (z - 2.2) * 1.4)) < 0.25 ? -0.2 : abs(sin((y - cy) * 2.4 - (z - 2.2) * 1.8)) < 0.2 ? 0.15 : null) });
    S.rod([0.4, cy - 1.2, 0.6], [3.4, cy + 1.4, 1.2], 0.25, "yarnRose", { part: "strand" });
  });
  // the sewing basket: a round lidded willow basket on little feet, a ribbon bow: closed / open (spools, a darning egg, a
  // roll of calico)
  def("wb_sewing_basket", { label: "Sewing basket", w: 13, d: 13, states: ["closed", "open"], h: 8, interact: { label: "Open the sewing basket" }, tags: ["sewing", "basket", "mending", "Mom"],
    regionMap: { willow: "wood", rose: "fabric", calico: "fabric2", thread: "contents", navy: "contents2", maple: "wood2" }, palettes: { "dark willow": { wood: "#9c7240" }, "blue ribbon": { fabric: "#7a98d0" } } }, (S, st) => {
    const cy = -6.5, open = st === "open", wv = (x, y, z) => { const a = atan2(y - cy, x); return (floor(a * 7) + floor(z / 1.1)) % 2 ? -0.12 : 0.12; };
    for (const a of [0.7, 2.3, 3.9, 5.5]) S.ell(cos(a) * 4.4, cy + sin(a) * 4.4, 0.5, 0.7, 0.7, 0.6, "walnut", { part: "ft" + a });
    K.vessel(S, 0, cy, 5.6, 0.6, 5.6, "willow", { t: 0.7, prof: (t) => 0.9 + 0.1 * t, part: "basket", tex: wv, inA: -0.35 });
    S.torus(0, cy, 5.6, 5.5, 0.5, "z", "willow", { part: "rim" });
    if (!open) {
      S.cyl(0, cy, 5.9, 5.6, 7.2, "willow", { part: "lid", prof: (t) => 1 - t * 0.2, tex: wv });
      S.ell(0, cy + 4.2, 7, 1.4, 0.8, 0.8, "rose", { part: "bow" }); for (const s of [-1, 1]) S.ell(s * 1.6, cy + 4.6, 6.8, 1.2, 0.6, 0.6, "rose", { part: "bow" + s });
    } else {
      S.add(S.turned({ bb: [-6.2, cy - 6.2, 5.4, 6.2, cy + 6.2, 7.2], g: (x, y, z, k) => max(hypot(x, y - cy) - 5.9, max(5.6 - z, z - 6.8)) }, "x", [0, cy - 5.6, 5.6], -1.35), "willow", { part: "lid", tex: wv });
      [[-2.4, -1, "thread"], [0, -2, "navy"], [2.2, -0.6, "linen"]].forEach(([x, y, m], i) => { S.cyl(x, cy + y, 1.1, 2, 4.6, m, { part: "sp" + i }); S.cyl(x, cy + y, 1.3, 4.6, 5, "maple", { part: "sp" + i }); });
      S.cylX(cy + 2, 3.8, 1.6, -3.6, 1.6, "calico", { part: "roll", tex: (x, y, z) => (K.hash(floor(x * 1.5), floor((y + z) * 1.5)) > 0.75 ? { m: "linen" } : null) });
      S.ell(3.2, cy + 2, 4, 1.4, 1.2, 1.8, "walnut", { part: "egg" });
    }
  });
  // a button tin: an open round tin of odd buttons
  def("wb_button_tin", { label: "Button tin", w: 8, d: 8, round: true, h: 3, tags: ["buttons", "tin", "sewing", "mending"], regionMap: { japan: "paint" }, palettes: { "blue tin": { paint: "#5a80c0" }, "plain tin": { paint: "#c2ccd6" } } }, (S) => {
    const cy = -4;
    K.vessel(S, 0, cy, 3.6, 0, 2.4, "japan", { t: 0.4, f: 0.4, part: "tin", inA: -0.1, tex: (x, y, z) => (abs(z - 1.9) < 0.3 ? { m: "gilt" } : null) });
    const cols = ["linen", "navy", "butter", "walnut", "red", "milkglass", "brass", "sage"];
    for (let i = 0; i < 14; i++) { const a = i * 2.4, r = (i % 4) * 0.8 + 0.3; S.cyl(cos(a) * r, cy + sin(a) * r, 0.65 + (i % 3) * 0.12, 1.6 + (i % 2) * 0.3, 2.1 + (i % 2) * 0.3, cols[i % cols.length], { part: "b" + i, d: 2, tex: (x, y, z, n) => (n[2] > 0.6 && hypot(x - cos(a) * r, y - cy - sin(a) * r) < 0.25 ? -0.4 : null) }); }
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
