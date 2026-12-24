// Asset wave W2, batch A2: the PANTRY (tools/map-editor/CATALOGUE.md B.0 "Smallwares": food, storage, baskets; B.8 "Food",
// "Jars and crocks", "Baskets"): a loaf on its board, a pie, a layer cake, a cheese wheel, a glazed ham, canning jars, a
// cookie jar, a flour sack, a tea caddy and a biscuit tin, cookies on a plate, and five baskets (eggs, berries, bread,
// kindling, the picnic hamper). Models on the home library's voxel engine through the wave kit (art3d/lib-kit3d.js): 8
// rotations (round jars: one view), free scale, recolour by region with presets, both styles (art2d/lib-pantry2d.js).
// States are physical (whole / cut / eaten, full / low / empty, open / closed); the contents' colours are presets.
// Scale and period as tools/house-interior.md §2 and §14 (the cottage's small things drawn a little big; 1890s pantry).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-pantry3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box, Cyl } = K.shapes, L = "pantry";
  const TAU = PI * 2;
  const P = K.PAL, FH = V.FurnHome;
  // (the pantry's own ramps)
  Object.assign(P, { sacking: ["#f2e6c8", "#dccaa4", "#b8a27c", "#82704f"], frosting: ["#fffaf2", "#f8eedc", "#e0ceb0", "#ac9878"], cocoa: ["#a8704e", "#7a4a30", "#56321e", "#361e12"],
    zinc: ["#e4e8ee", "#b4bcc6", "#86909c", "#5a636e"], japan: ["#d46a56", "#a8402e", "#7a2a20", "#4c1814"], splint: ["#f4d8a0", "#ddb878", "#b48e54", "#7e6236"], sky: ["#dcecfa", "#b4d2ee", "#86aad0", "#5a7ea8"] });
  for (const [k, r] of Object.entries(P)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Decor", set: "pantry" }, meta), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;
  const weave = (cx, cy) => (x, y, z, n, C) => { const a = atan2(y - cy, x - cx); return ((floor(a * 7) + floor(z / 1.3)) % 2 ? -0.12 : 0.12) + (floor(z) % 3 === 0 ? -0.08 : 0); };

  // a pine breadboard (shared)
  const board = (S, w, d, cy, part = "board") => S.box(-w / 2, w / 2, cy - d / 2, cy + d / 2, 0, 1.1, "oak", { part, grain: "x", r: 0.3 });

  // the loaf: a crusty cottage loaf on a breadboard, a bread knife; cut: the heel off and two slices fallen, the crumb showing
  def("pn_bread_loaf", { label: "Loaf of bread (on a board)", w: 16, d: 10, states: ["whole", "cut"], h: 7, surface: null, tags: ["bread", "loaf", "board", "food", "baking"], interact: { label: "Cut a slice" },
    palettes: { "rye": { contents: "#8a5a3a" }, "cornbread": { contents: "#f2c460" }, "pine board": { wood: "#d4a670" } } }, (S, st) => {
    const cy = -5, cut = st === "cut", x1 = cut ? 2.4 : 6;
    board(S, 16, 10, cy);
    S.fn([-6.2, cy - 3.6, 1, x1 + 0.2, cy + 3.6, 7], (x, y, z, k) => {
      const a = sqrt(((x / 6.2) ** 2) + ((y - cy) / 3.4) ** 2 + ((z - 1) / 5.6) ** 2) - 1;
      return max(a * 3.2, x - x1);
    }, "crust", { part: "loaf", tex: (x, y, z, n, C) => {
      if (x > x1 - 0.5) return { m: "crumb", a: K.hash(floor(y * 1.5), floor(z * 1.5)) > 0.75 ? -0.15 : 0.1 };
      if (top(n) && abs(((x + 6) % 3.2) - 1.6) < 0.45) return { m: "crumb", a: -0.05 };
      return K.gloss(C, n, 0.18);
    } });
    if (cut) for (let i = 0; i < 2; i++) S.add(S.turned(Box(3.6 + i * 2.2, 4.8 + i * 2.2, cy - 3, cy + 3, 1.1, 6), "y", [4.2 + i * 2.2, cy, 1.1], -0.9 - i * 0.25), "crumb", { part: "sl" + i, tex: (x, y, z) => (abs(y - cy) > 2.4 || z > 5.2 ? { m: "crust" } : null) });
    S.box(-7.2, -2.8, cy + 3.4, cy + 4.2, 1.1, 1.5, "silver", { part: "knife", d: 2 }); S.cylX(cy + 3.8, 1.5, 0.55, -2.8, 1.4, "walnut", { part: "knife", d: 2 });
  });

  // the pie: a lattice-topped berry pie in a tin pie plate; slice gone (a wedge out, a slice on a saucer is not part of it),
  // crumbs (just the plate, a few crumbs and juice)
  def("pn_pie", { label: "Pie (lattice top)", w: 12, d: 12, states: ["whole", "slice_gone", "crumbs"], h: 4, tags: ["pie", "berry pie", "apple pie", "food", "baking", "dessert"], interact: { label: "Have a slice" },
    regionMap: { jam: "contents2", tin: "metal" }, palettes: { "blackberry pie": { contents2: "#5a3e8a" }, "apple pie": { contents2: "#f2d27a" }, "pumpkin pie": { contents2: "#d8843a" } } }, (S, st) => {
    const cy = -6, R = 5.6;
    K.vessel(S, 0, cy, R, 0, 1.6, "tin", { t: 0.5, f: 0.4, prof: (t) => 0.82 + 0.18 * t, part: "tin", inA: -0.15 });
    if (st === "crumbs") { S.cyl(0, cy, 4.2, 0.4, 0.7, "jam", { part: "juice", flat: true, a: 0.45, tex: (x, y) => (K.hash(floor(x * 1.5), floor(y * 1.5)) > 0.7 ? { m: "crumb" } : K.hash(floor(y), floor(x)) > 0.5 ? null : { m: "tin", a: 0.1 }) }); return; }
    const gone = st === "slice_gone", wedge = (x, y) => gone && atan2(y - cy, x) > -0.35 && atan2(y - cy, x) < 0.75;
    const pie = Cyl(0, cy, R - 0.3, R - 0.3, 0.4, 3.4, (t) => (t < 0.7 ? 1 : 1 - (t - 0.7) * 0.25));
    S.fn(pie.bb, (x, y, z, k) => (wedge(x, y) ? 9 : pie.g(x, y, z, k)), "crust", { part: "pie", tex: (x, y, z, n) => {
      const r = hypot(x, y - cy);
      if (r > R - 1.4) return top(n) ? (floor(atan2(y - cy, x) * 9) % 2 ? 0.15 : -0.1) : null;                 // the crimped edge
      if (!top(n)) return wedge(x + 0.8, y) || wedge(x, y + 0.8) ? { m: "jam", a: -0.1 } : null;          // the cut face: filling
      const lat = abs(((x + 30) % 3) - 1.5) < 0.75 || abs(((y + 30) % 3) - 1.5) < 0.75;
      return lat ? { a: 0.12 } : { m: "jam", a: 0.05 };
    } });
  });

  // the layer cake on a pressed-glass cake stand (white frosting, a cherry on top); cut: a wedge out showing the layers
  def("pn_cake", { label: "Layer cake (on a stand)", w: 13, d: 13, states: ["whole", "cut"], h: 12, tags: ["cake", "stand", "birthday", "food", "dessert"], interact: { label: "Have a piece" },
    regionMap: { frosting: "contents", cocoa: "contents2", apple: "detail", jam: "detail" }, palettes: { "chocolate": { contents: "#7a4a30", contents2: "#f2dcac" }, "strawberry": { contents: "#f4b4c0" }, "lemon": { contents: "#f8e48a" } } }, (S, st) => {
    const cy = -6.5;
    S.cyl(0, cy, 2.6, 0, 0.8, "glass", { part: "stand", prof: (t) => 1 - t * 0.3 });
    S.cyl(0, cy, 0.9, 0.8, 4, "glass", { part: "stand", prof: (t) => (abs(t - 0.5) < 0.2 ? 1.5 : 1) });
    S.cyl(0, cy, 6.2, 4, 4.8, "glass", { part: "plate", tex: (x, y, z, n) => (top(n) && hypot(x, y - cy) > 5.4 ? 0.2 : null) });
    const gone = st === "cut", wedge = (x, y) => gone && atan2(y - cy, x) > -0.1 && atan2(y - cy, x) < 1.0;
    const cake = Cyl(0, cy, 5.2, 5.2, 4.8, 9.8, null);
    S.fn(cake.bb, (x, y, z, k) => (wedge(x, y) ? 9 : cake.g(x, y, z, k)), "frosting", { part: "cake", tex: (x, y, z, n) => {
      if (!top(n) && (wedge(x + 0.8, y) || wedge(x, y + 0.8))) return abs(z - 7.3) < 0.5 || z > 9.2 ? { m: "frosting" } : { m: "cocoa" };   // the cut face: two layers of sponge, frosting between
      if (top(n) && abs(hypot(x, y - cy) - 4.3) < 0.5) return floor(atan2(y - cy, x) * 6) % 2 ? 0.22 : -0.15;                 // piped rim
      if (!top(n) && z > 8.6 - 0.8 * abs(sin(atan2(y - cy, x) * 5))) return 0.15;                                           // the drips of icing
      return abs(z - 5.4) < 0.5 ? { m: "jam", a: 0.1 } : null;                                                                // a ribbon of jam at the foot
    } });
    S.ell(-0.6, cy - 0.4, 10.5, 1, 1, 0.9, "apple", { part: "cherry", d: 3 });
  });

  // the cheese wheel on a board: a waxed farmhouse cheddar; cut: a wedge out, the wedge lying beside it
  def("pn_cheese", { label: "Cheese wheel (cloth-bound, on a board)", w: 15, d: 11, states: ["whole", "cut"], h: 6, tags: ["cheese", "wheel", "cheddar", "board", "food"], interact: { label: "Cut some cheese" },
    regionMap: { rind: "contents", cheese: "contents2" }, palettes: { "red wax": { contents: "#c84a4a" }, "black wax": { contents: "#3a3036" }, "blue wheel": { contents: "#aeb3bd", contents2: "#eae6d4" }, "pine board": { wood: "#d4a670" } } }, (S, st) => {
    const cy = -5.5, cut = st === "cut", wedge = (x, y) => cut && atan2(y - cy + 0.0, x + 1) > -0.4 && atan2(y - cy, x + 1) < 0.5;
    board(S, 15, 11, cy);
    const w = Cyl(-1, cy, 4.8, 4.8, 1.1, 5.4, (t) => 1 - abs(t - 0.5) ** 2 * 0.25);
    S.fn(w.bb, (x, y, z, k) => (wedge(x, y) ? 9 : w.g(x, y, z, k)), "rind", { part: "wheel", tex: (x, y, z, n) => {
      if (cut && !top(n) && (wedge(x + 0.8, y) || wedge(x, y + 0.8))) return { m: "cheese", a: K.hash(floor(x * 2), floor(z * 2)) > 0.85 ? -0.15 : 0.05 };
      if (top(n)) return hypot(x + 1, y - cy) < 4 ? { m: "rind", a: 0.08 } : null;
      return null;
    } });
    if (cut) S.add(S.turned(Box(3.6, 7.6, cy + 1.2, cy + 4.6, 1.1, 2.6), "z", [5.6, cy + 2.9, 1.1], 0.3), "cheese", { part: "wedge", tex: (x, y, z, n) => (abs(y - (cy + 4.6)) < 0.6 && !top(n) ? { m: "rind" } : null) });
  });

  // the glazed ham on an ironstone platter (scored diamonds with cloves, a paper frill on the shank); carved: slices fanned
  def("pn_ham", { label: "Glazed ham (on a platter)", w: 16, d: 11, states: ["whole", "carved"], h: 7, tags: ["ham", "platter", "roast", "food", "supper", "christmas"],
    regionMap: { hamskin: "contents", ham: "contents2" }, palettes: { "roast beef": { contents: "#6a3a26", contents2: "#a8504a" }, "brown transfer platter": { ceramic: "#efe2c8", detail: "#8a5236" } } }, (S, st) => {
    const cy = -5.5;
    K.vessel(S, 0, cy, 7.6, 0, 1.2, "ironstone", { ry: 5.2, t: 0.6, f: 0.4, inA: -0.1, prof: (t) => 0.75 + 0.25 * t, part: "platter", tex: (x, y) => (abs(hypot(x / 7.6, (y - cy) / 5.2) - 0.88) < 0.05 ? { m: "cobalt", in: true } : null) });
    const carved = st === "carved", cutX = carved ? 1.4 : 9;
    S.fn([-5.5, cy - 3.6, 0.8, 4.8, cy + 3.6, 7], (x, y, z) => max((sqrt((x / 5) ** 2 + ((y - cy) / 3.4) ** 2 + ((z - 1) / 5.4) ** 2) - 1) * 3.2, -(z - 0.9), x - cutX), "hamskin", { part: "ham", tex: (x, y, z, n, C) => {
      if (x > cutX - 0.6) return { m: "ham", a: abs(hypot(y - cy, z - 3.4) - 1.6) < 0.4 ? -0.2 : 0.05 };
      const u = x + z * 0.4, v = y - cy;
      if (abs(((u + v + 20) % 2.4) - 1.2) < 0.3 || abs(((u - v + 20) % 2.4) - 1.2) < 0.3) return -0.22;   // the scoring
      if (K.hash(floor((u + v) / 2.4) + 20, floor((u - v) / 2.4) + 20) > 0.6 && abs(((u + v + 20) % 2.4) - 1.2) > 0.9) return { c: "#3c2014", d: 2 };   // cloves
      return K.gloss(C, n, 0.25);
    } });
    S.rod([-4.6, cy, 3], [-6.8, cy, 4.2], 0.9, "crumb", { part: "bone" });
    S.cylX(cy, 4.3, 1.2, -7.6, -6.4, "napkin", { part: "frill", tex: (x, y, z) => (floor(atan2(z - 4.3, y - cy) * 4) % 2 ? 0.2 : -0.1) });
    if (carved) for (let i = 0; i < 3; i++) S.add(S.turned(Box(2.6 + i * 1.5, 3.4 + i * 1.5, cy - 2.6, cy + 2.6, 1.1, 4.8 - i * 0.6), "y", [3 + i * 1.5, cy, 1.1], -1.1), "ham", { part: "s" + i, tex: (x, y, z) => (abs(y - cy) > 2 ? { m: "hamskin" } : null) });
  });

  // a canning jar (a Mason jar: blue-green glass, the zinc screw lid, a paper label): full / low / empty; the contents are the
  // presets (peaches by default)
  const jar = (S, x, cy, st, mat, part, h = 7.6, r = 2.2) => {
    const lvl = st === "empty" ? 0 : st === "low" ? 0.4 : 0.86;
    S.cyl(x, cy, r, 0, h - 1.2, "glass", { part, prof: (t) => (t > 0.85 ? 0.82 : 1), a: 0.55, tex: (px, py, pz, n) => {
      if (n[1] > 0.4 && pz > 1.8 && pz < 3.8 && abs(px - x) < r * 0.65) return { m: "paper", a: 0.1 };          // the label
      if (lvl && pz < (h - 1.2) * lvl) return { m: mat, a: K.hash(floor(px * 1.4), floor(pz * 1.4)) > 0.8 ? 0.2 : 0 };
      return abs(px - x + r * 0.45) < 0.5 ? { a: 0.3 } : null;
    } });
    S.cyl(x, cy, r * 0.86, h - 1.3, h, "zinc", { part: part + "lid", tex: (px, py, pz) => (floor(pz * 2) % 2 ? 0.12 : -0.1) });
  };
  def("pn_jar", { label: "Canning jar (preserves)", w: 6, d: 6, states: ["full", "low", "empty"], h: 8, tags: ["jar", "mason jar", "preserves", "peaches", "jam", "pickles", "canning"],
    regionMap: { peach: "contents", zinc: "metal" }, palettes: { "strawberry jam": { contents: "#c0405e" }, "pickles": { contents: "#90ae56" }, "green beans": { contents: "#6ea84e" }, "applesauce": { contents: "#f2d27a" } } }, (S, st) => jar(S, 0, -3, st, "peach", "jar"));
  def("pn_jars_row", { label: "Row of preserve jars", w: 16, d: 6, h: 8, tags: ["jars", "preserves", "pantry", "shelf", "canning"],
    regionMap: { peach: "contents", jam: "contents2", pickle: "contents3", zinc: "metal" }, palettes: { "all jam": { contents: "#c0405e", contents3: "#8e2844" } } }, (S) => {
    jar(S, -5, -3, "full", "jam", "j1"); jar(S, 0, -3, "full", "peach", "j2", 8.4, 2.3); jar(S, 5, -3, "low", "pickle", "j3", 7);
  });

  // the cookie jar: a salt-glazed stoneware jar with a cobalt flower and a domed lid: lidded / open (cookies inside)
  def("pn_cookie_jar", { label: "Cookie jar", w: 9, d: 9, states: ["lidded", "open"], h: 11, tags: ["cookie jar", "cookies", "crock", "stoneware"], regionMap: { crust: "contents" },
    palettes: { "brown glaze": { ceramic: "#9a5e30" }, "yellowware": { ceramic: "#ecc674" } } }, (S, st) => {
    const cy = -4.5;
    K.vessel(S, 0, cy, 3.8, 0, 8, "crock", { t: 0.7, prof: (t) => 0.86 + 0.14 * sin(t * PI), part: "jar", gloss: 0.15, tex: (x, y, z, n) => {
      if (n[1] < 0.4) return null; const dz = z - 4.4, r = hypot(x, dz);
      if (r < 0.7) return { c: "#34508e", d: 3 }; if (r < 2 && floor(atan2(dz, x) * 5 / PI + 10) % 2 === 0) return { m: "cobalt", d: 2 };
      return null; } });
    if (st === "lidded") { S.cyl(0, cy, 3.4, 8, 9.4, "crock", { part: "lid", prof: (t) => 1 - t * 0.35, tex: (x, y, z, n, C) => K.gloss(C, n, 0.15) }); S.ell(0, cy, 9.9, 1, 1, 0.8, "crock", { part: "knob", d: 2 }); }
    else for (const [x, y, z] of [[-1, -0.4, 7.4], [1.2, 0.6, 7.7], [0, 1.2, 7.2]]) S.cyl(x, cy + y, 1.3, z - 0.5, z + 0.1, "crust", { part: "c" + x, tex: (px, py) => (K.hash(floor(px * 2), floor(py * 2)) > 0.75 ? { m: "cocoa" } : null) });
  });

  // a flour sack (a printed cotton feed sack, tied at the neck): full / slumped (half empty, folded over)
  def("pn_flour_sack", { label: "Flour sack", w: 12, d: 9, states: ["full", "slumped"], mount: "floor", solid: true, h: 14, tags: ["flour", "sack", "feed sack", "pantry", "grain"],
    regionMap: { sacking: "fabric" }, palettes: { "blue print": { fabric: "#c6d6ee" }, "burlap": { fabric: "#b49a6a" }, "calico": { fabric: "#e8b4a0" } } }, (S, st) => {
    const cy = -4.5, full = st === "full", H = full ? 13 : 8.5;
    S.fn([-6, cy - 4.5, 0, 6, cy + 4.5, H + 1], (x, y, z) => {
      const t = z / H, bul = full ? 1 - 0.18 * (t - 0.45) ** 2 * 4 : 1 + 0.1 * (1 - t), rx = 5.4 * bul * (t > 0.8 ? 1 - (t - 0.8) * 2.6 : 1), ry = 4 * bul * (t > 0.8 ? 1 - (t - 0.8) * 2.6 : 1);
      return max((sqrt((x / max(0.5, rx)) ** 2 + ((y - cy) / max(0.5, ry)) ** 2) - 1) * 3, max(-z, z - H));
    }, "sacking", { part: "sack", tex: (x, y, z, n) => {
      if (front(n) && z > H * 0.3 && z < H * 0.62 && abs(x) < 3.4) { const p = abs(z - H * 0.46) < 0.6 ? 1 : 0; return p || K.hash(floor(x), floor(z)) > 0.7 ? { m: "navy", a: 0.1, d: 2 } : { a: 0.08 }; }   // the printed mill brand
      return (floor(x * 1.3) + floor(z * 1.3)) % 2 ? 0.05 : -0.05;
    } });
    S.torus(0, cy, H - 1.6, 1.5, 0.45, "z", "linen", { part: "tie", R2: 1.2 });
    if (full) S.ell(0.6, cy, H + 0.6, 1.4, 1.2, 1.2, "sacking", { part: "ear" }); else S.add(S.turned(Box(-3.2, 3.2, cy - 2, cy + 2, H - 0.6, H + 0.4), "x", [0, cy, H], 0.5), "sacking", { part: "fold" });
  });

  // a tea caddy (a japanned tin: red with gilt bands and a gilt cartouche) and a biscuit tin (square, a printed scene)
  def("pn_tin_tea", { label: "Tea caddy (tin)", w: 6, d: 6, h: 8, tags: ["tea", "caddy", "tin", "canister"], regionMap: { japan: "paint", gilt: "detail" },
    palettes: { "black japan": { paint: "#3a3036" }, "green japan": { paint: "#4c8c3e" }, "plain tin": { paint: "#c2ccd6", detail: "#8c98a6" } } }, (S) => {
    const cy = -3;
    S.box(-2.5, 2.5, cy - 2.5, cy + 2.5, 0, 6.2, "japan", { part: "tin", r: 0.3, tex: (x, y, z, n, C) => (abs(z - 0.8) < 0.4 || abs(z - 5.6) < 0.4 ? { m: "gilt" } : front(n) && hypot(x, z - 3.2) < 1.3 ? { m: "gilt", a: hypot(x, z - 3.2) < 0.6 ? -0.2 : 0 } : K.gloss(C, n, 0.2)) });
    S.cyl(0, cy, 1.6, 6.2, 7.6, "japan", { part: "lid", tex: (x, y, z) => (z > 7 ? { m: "gilt" } : null) });
  });
  def("pn_tin_biscuit", { label: "Biscuit tin", w: 10, d: 8, states: ["closed", "open"], h: 5, tags: ["biscuits", "tin", "cookies", "crackers"], regionMap: { paintBlue: "paint", gilt: "detail", crust: "contents" },
    palettes: { "red tin": { paint: "#a8402e" }, "green tin": { paint: "#4c8c3e" } } }, (S, st) => {
    const cy = -4, open = st === "open", scene = (x, z) => (z > 1.4 && z < 3.6 && abs(x) < 3.4 ? (z < 2.2 ? { m: "sage" } : hypot(x + 1, z - 2.8) < 0.7 ? { m: "cream", a: 0.2 } : { m: "sky" }) : null);
    S.box(-4.5, 4.5, cy - 3.5, cy + 3.5, 0, 4, "paintBlue", { part: "tin", r: 0.4, cut: open ? [Box(-4, 4, cy - 3, cy + 3, 0.6, 6)] : null, tex: (x, y, z, n) => (abs(z - 0.5) < 0.35 ? { m: "gilt" } : front(n) ? scene(x, z) : open && z > 0.8 && abs(x) < 4.1 && abs(y - cy) < 3.1 ? -0.4 : null) });
    if (!open) S.box(-4.7, 4.7, cy - 3.7, cy + 3.7, 4, 4.9, "paintBlue", { part: "lid", r: 0.4, tex: (x, y, z, n) => (top(n) ? (abs(x) < 3 && abs(y - cy) < 2 ? { m: "gilt", a: abs(x) < 2.4 && abs(y - cy) < 1.4 ? -0.15 : 0.05 } : null) : abs(z - 4.4) < 0.3 ? { m: "gilt" } : null) });
    else { for (let i = 0; i < 4; i++) S.cylY(-3 + i * 2, 2.6, 1.6, cy - 2.6, cy + 2.6, "crust", { part: "b" + i, r2: 1.6, tex: (x, y) => (floor(y * 1.5) % 2 ? null : { m: "crust", a: 0.15 }) }); S.add(S.turned(Box(-4.7, 4.7, cy + 3.4, cy + 4.3, 0, 7.4), "x", [0, cy + 3.8, 0], 0), "paintBlue", { part: "lid" }); }
  });

  // cookies on a plate (sugar cookies and a few with jam thumbprints): full / few
  def("pn_cookies_plate", { label: "Cookies on a plate", w: 12, d: 12, states: ["full", "few"], round: true, h: 3, tags: ["cookies", "plate", "baking", "treat"], regionMap: { crust: "contents", jam: "contents2" },
    palettes: { "gingerbread": { contents: "#a8643a" }, "brown transfer plate": { ceramic: "#efe2c8", detail: "#8a5236" } } }, (S, st) => {
    const cy = -6;
    S.cyl(0, cy, 3, 0, 0.6, "ironstone", { part: "plate" });
    K.vessel(S, 0, cy, 5.4, 0.4, 1.6, "ironstone", { t: 0.7, f: 0.5, inA: -0.12, prof: (t) => 0.6 + 0.4 * t, part: "plate", tex: (x, y) => (abs(hypot(x, y - cy) - 4.6) < 0.35 ? { m: "cobalt", in: true } : null) });
    const C = [[-2, -1, 1.4], [1.8, -1.4, 1.4], [0, 1.8, 1.4], [-0.2, -0.2, 2.4], [2.4, 1.6, 1.6], [-2.6, 1.6, 1.6]].slice(0, st === "few" ? 2 : 6);
    C.forEach(([x, y, z], i) => S.cyl(x, cy + y, 1.7, z, z + 0.8, "crust", { part: "k" + i, tex: (px, py, pz, n) => (top(n) ? (i % 2 && hypot(px - x, py - cy - y) < 0.6 ? { m: "jam", d: 2 } : K.hash(floor(px * 2), floor(py * 2)) > 0.8 ? { m: "sugar" } : null) : -0.1) }));
  });

  // ---- baskets
  // the egg basket: a split-oak basket on a hip handle, a straw nest; empty / full (brown and white eggs)
  const eggs = (S, cy, z, pts) => pts.forEach(([x, y, dz], i) => S.ell(x, cy + y, z + dz, 1.45, 1.35, 1.8, i % 3 === 1 ? "hamskin" : "egg", { part: "e" + i, d: 2, a: i % 3 === 1 ? 0.62 : 0.52 }));
  def("pn_basket_egg", { label: "Egg basket", w: 14, d: 12, states: ["empty", "full"], h: 12, tags: ["basket", "eggs", "chickens", "split oak"], regionMap: { splint: "wood" },
    palettes: { "dark oak": { wood: "#9a6e44" }, "willow": { wood: "#c8985c" } } }, (S, st) => {
    const cy = -6;
    K.vessel(S, 0, cy, 6, 0, 5.6, "splint", { ry: 5, t: 0.7, prof: (t) => 0.78 + 0.22 * sin(t * PI / 2), part: "basket", tex: weave(0, cy), inA: -0.3 });
    S.torus(0, cy, 5.6, 5.8, 0.55, "z", "splint", { R2: 4.8, part: "rim" });
    S.torus(0, cy, 5.4, 5.8, 0.6, "y", "splint", { R2: 6.6, part: "handle", clip: [Box(-8, 8, cy - 2, cy + 2, 5.8, 14)], tex: (x, y, z) => (floor((x + z) * 1.2) % 2 ? 0.15 : -0.08) });
    S.cyl(0, cy, 4.8, 1, 3.8, "flax", { ry: 3.9, part: "straw", flat: true, a: 0.5, tex: (x, y) => (K.hash(floor(x * 2), floor(y * 1.4)) > 0.6 ? 0.25 : null) });
    if (st === "full") eggs(S, cy, 4.4, [[-2.4, -1, 0], [0.4, -1.6, 0], [2.6, 0.2, 0], [-1, 1.4, 0], [1.4, 1.4, 0], [-0.6, -0.2, 1.6], [1.2, 0, 1.7]]);
  });
  // a berry basket (a small woven quart): empty / full of blackberries
  def("pn_basket_berry", { label: "Berry basket", w: 8, d: 8, states: ["full", "empty"], round: true, h: 6, tags: ["basket", "berries", "blackberries", "picking"], regionMap: { splint: "wood", berry: "contents" },
    palettes: { "strawberries": { contents: "#e04a4a" }, "raspberries": { contents: "#c0405e" }, "blueberries": { contents: "#4a5aa8" } } }, (S, st) => {
    const cy = -4;
    K.vessel(S, 0, cy, 3.6, 0, 4.4, "splint", { t: 0.6, prof: (t) => 0.8 + 0.2 * t, part: "basket", tex: weave(0, cy), inA: -0.35 });
    S.torus(0, cy, 4.4, 3.4, 0.45, "z", "splint", { part: "rim" });
    if (st === "full") for (let i = 0; i < 16; i++) { const a = i * 2.4, r = i < 10 ? 1.2 + (i % 3) * 0.75 : (i % 2) * 1.1, z = i < 10 ? 4 : 5.2; S.ell(cos(a) * r, cy + sin(a) * r, z, 0.95, 0.95, 0.9, "berry", { part: "b" + i, d: 2, tex: (px, py, pz, n, C) => K.gloss(C, n, 0.35) }); }
  });
  // the bread basket: an oval willow basket lined with a checked napkin; empty / full (rolls)
  def("pn_basket_bread", { label: "Bread basket", w: 14, d: 10, states: ["empty", "full"], h: 6, tags: ["basket", "bread", "rolls", "napkin", "supper"], regionMap: { willow: "wood", napkin: "linen", red: "linen2", crust: "contents" },
    palettes: { "blue check": { linen2: "#4a6aa8" }, "green check": { linen2: "#5c9a44" } } }, (S, st) => {
    const cy = -5;
    K.vessel(S, 0, cy, 6.4, 0, 3.8, "willow", { ry: 4.4, t: 0.7, prof: (t) => 0.8 + 0.2 * t, part: "basket", tex: weave(0, cy), inA: -0.3 });
    S.torus(0, cy, 3.8, 6.2, 0.55, "z", "willow", { R2: 4.2, part: "rim" });
    const check = (x, y) => ((floor(x / 1.2) + floor(y / 1.2)) % 2 ? { m: "red" } : null);
    S.cyl(0, cy, 5.4, 1, 3.2, "napkin", { ry: 3.6, part: "cloth", flat: true, a: 0.55, tex: (x, y) => check(x, y) });
    for (const sx of [-1, 1]) S.add(S.turned(Box(sx * 5.6 - 1.2, sx * 5.6 + 1.2, cy - 2.2, cy + 2.2, 3.4, 3.9), "y", [sx * 5.6, cy, 3.6], sx * 0.7), "napkin", { part: "flap" + sx, tex: (x, y) => check(x, y) });
    if (st === "full") [[-2.6, -0.6, 3.4], [0.2, 0.8, 3.6], [2.8, -0.4, 3.4], [-0.6, -1.4, 4.4]].forEach(([x, y, z], i) => S.ell(x, cy + y, z, 1.9, 1.6, 1.4, "crust", { part: "r" + i, tex: (px, py, pz, n, C) => (abs(px - x) < 0.3 && n[2] > 0.6 ? { m: "crumb" } : K.gloss(C, n, 0.2)) }));
  });
  // the kindling basket (a big round splint basket by the stove, two hand-holds): empty / full of split sticks
  def("pn_basket_kindling", { label: "Kindling basket", w: 16, d: 16, states: ["empty", "full"], mount: "floor", solid: true, h: 12, tags: ["basket", "kindling", "firewood", "stove", "sticks"], regionMap: { splint: "wood", pine: "contents" },
    palettes: { "dark oak": { wood: "#9a6e44" }, "willow": { wood: "#c8985c" } } }, (S, st) => {
    const cy = -8;
    K.vessel(S, 0, cy, 7.4, 0, 9, "splint", { t: 0.8, prof: (t) => 0.85 + 0.15 * t, part: "basket", tex: weave(0, cy), inA: -0.35 });
    S.torus(0, cy, 9, 7.2, 0.65, "z", "splint", { part: "rim" });
    for (const sx of [-1, 1]) S.torus(sx * 7.6, cy, 7.4, 1.5, 0.5, "x", "splint", { R2: 1.1, part: "h" + sx, d: 2 });
    if (st === "full") for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (i % 3) * 1.6 + 0.6, x = cos(a) * r, y = cy + sin(a) * r, lean = 0.35 + (i % 2) * 0.25; S.rod([x, y, 2], [x + cos(a + 1) * lean * 6, y + sin(a + 1) * lean * 5, 12 + (i % 3)], 0.75, "pine", { part: "k" + i, tex: (px, py, pz) => (pz > 11 ? { m: "pine", a: 0.25 } : (floor(pz) % 3 === 0 ? -0.15 : null)) }); }
  });
  // the picnic hamper: a willow hamper with a hinged lid, leather straps and a wooden bar handle: closed / open (a checked
  // cloth, a jar and a loaf inside)
  def("pn_hamper", { label: "Picnic hamper", w: 16, d: 10, states: ["closed", "open"], h: 10, tags: ["hamper", "picnic", "basket", "lunch"], regionMap: { willow: "wood", leather: "fabric", red: "linen" },
    palettes: { "dark willow": { wood: "#9c7240" }, "blue check": { linen: "#4a6aa8" } } }, (S, st) => {
    const cy = -5, open = st === "open", wv = (x, y, z) => ((floor(x * 0.9) + floor(z / 1.2) + floor(y * 0.9)) % 2 ? -0.1 : 0.12);
    S.box(-7.5, 7.5, cy - 4.5, cy + 4.5, 0, 7, "willow", { part: "body", r: 0.6, cut: [Box(-6.8, 6.8, cy - 3.8, cy + 3.8, 1, 9)], tex: (x, y, z, n) => (abs(x) < 6.8 && abs(y - cy) < 3.8 && z > 0.9 ? -0.4 : wv(x, y, z)) });
    if (!open) S.box(-7.7, 7.7, cy - 4.7, cy + 4.7, 7, 8.4, "willow", { part: "lid", r: 0.6, tex: wv });
    else {
      S.add(S.turned(Box(-7.7, 7.7, cy - 4.7, cy - 3.3, 7, 16.4), "x", [0, cy - 4, 7], -0.25), "willow", { part: "lid", tex: wv });
      S.box(-6.6, 6.6, cy - 3.6, cy + 3.6, 5.2, 5.8, "red", { part: "cloth", flat: true, tex: (x, y) => ((floor(x / 1.2) + floor(y / 1.2)) % 2 ? { m: "napkin" } : null) });
      jar(S, -3.2, cy, "full", "jam", "jar", 5, 1.6);
      S.ell(2.4, cy + 0.2, 6.6, 3, 1.8, 1.5, "crust", { part: "loaf" });
    }
    for (const sx of [-4.2, 4.2]) S.box(sx - 0.6, sx + 0.6, cy + 4.4, cy + 4.9, 2, open ? 7 : 8.6, "leather", { part: "strap" + sx, d: 2 });
    S.rod([-4.2, cy, open ? 7.2 : 8.4], [-4.2, cy, open ? 10.6 : 11.8], 0.4, "leather", { part: "hl" }); S.rod([4.2, cy, open ? 7.2 : 8.4], [4.2, cy, open ? 10.6 : 11.8], 0.4, "leather", { part: "hr" });
    S.cylX(cy, open ? 10.8 : 12, 0.7, -4.6, 4.6, "oak", { part: "bar", d: 2 });
  });

  if (root.document) K.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
