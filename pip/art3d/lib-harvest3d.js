// CHEESES, PUMPKINS AND VEGETABLES (2026-10-06, the owner: "different cheeses and cheese wheels and pumpkins …"): on the
// objects kit (art3d/lib-objkit3d.js; 8 rotations, free scale, recolour by region with presets, states, both styles).
// CHEESES: wheels of cheddar (cloth-bound), red-waxed, blue (veined) and Swiss (eyes) — whole / cut (a slice out, the paste
// showing) / half; a wedge (params.kind); a cut wheel on its board with the knife and wedges. PUMPKINS AND SQUASH: a pumpkin
// (params.size small / medium / large; whole / rotten), a JACK-O'-LANTERN (unlit / lit ×4 with light meta: its carved face
// glows), a butternut and an acorn squash, a heap of gourds. VEGETABLES: a bunch of carrots, a pile of onions, a heap of
// potatoes, a cabbage, ears of corn (husked / in the husk), beets, turnips (each fresh / rotten where it rots).
// Scale: a wheel 12 across, a pumpkin 9–16, a carrot 5. Period: farmhouse dairy and the kitchen garden.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-harvest3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2, sqrt } = Math, L = "harvest", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Food/Harvest" }, meta), build);
  const Fn = K.shapes.Fn;

  // ================================================================================================= CHEESE
  const KINDS = {
    cheddar: { paste: "cheddar", rind: "rind", tex: (x, y, z) => (H(floor(x * 3), floor(y * 3 + z)) > 0.93 ? -0.18 : null), cloth: true },
    waxed: { paste: "cheeseW", rind: "waxR" },
    blue: { paste: "cheeseW", rind: "rind", tex: (x, y, z) => (abs(sin(x * 1.7 + z * 2.3) + sin(y * 2.1 - z)) < 0.28 || H(floor(x * 2.5), floor(y * 2.5 + z * 2)) > 0.9 ? { m: "blueV" } : null) },
    swiss: { paste: "swissY", rind: "swissY", tex: (x, y, z) => { const g = (a) => ((a % 3.4) + 3.4) % 3.4; return hypot(g(x + 7) - 1.7, g(z * 1.3 + y + 3) - 1.7) < 0.75 ? -0.42 : null; } },
  };
  // a wheel (radius r, height h) centred at (0, cy); cut: the angle of the slice taken out (0: whole); the paste shows on the
  // cut faces, the rind round the outside, top and bottom
  function wheel(S, cy, r, h, k, cut = 0, o = {}) {
    const K0 = KINDS[k], shape = Fn([-r - 1, cy - r - 1, 0, r + 1, cy + r + 1, h + 0.6], (x, y, z) => {
      const rr = hypot(x, y - cy) - r * (1 - 0.06 * ((2 * z / h - 1) ** 2)), slab = max(-z, z - h);
      let d = max(rr, slab);
      if (cut) { const a = atan2(y - cy, x), a0 = (o.at ?? -PI / 2) - cut / 2, a1 = a0 + cut, inA = (((a - a0) % TAU) + TAU) % TAU < cut; if (inA) d = max(d, min(abs((y - cy) * cos(a0) - x * sin(a0)), abs((y - cy) * cos(a1) - x * sin(a1)))); }
      return d;
    });
    const tex = (x, y, z, n, C) => {
      const rr = hypot(x, y - cy), onRind = rr > r - 0.7 || z < 0.5 || z > h - 0.5;
      if (onRind) { const sh = n[2] > 0.6 ? 0.16 : -0.3; if (K0.cloth && n[2] < 0.6 && floor((atan2(y - cy, x) * 12 + z * 0.6)) % 2) return { m: K0.rind, a: sh - 0.08 }; if (K0.cloth && n[2] >= 0.6 && floor(hypot(x, y - cy) * 1.2) % 2) return { m: K0.rind, a: sh - 0.06 }; return { m: K0.rind, a: sh }; }
      return K0.tex ? K0.tex(x, y, z, n, C) : null;
    }, pt = o.part || "wheel", Bx = K.shapes.Box;
    // (the top face its own part, so the rim gets its inner line: a wheel, not an egg)
    S.add(shape, K0.paste, { part: pt, tex, clip: [Bx(-r - 2, r + 2, cy - r - 2, cy + r + 2, -1, h - 0.7)] });
    S.add(shape, K0.paste, { part: pt + "Top", tex, clip: [Bx(-r - 2, r + 2, cy - r - 2, cy + r + 2, h - 0.7, h + 1)] });
  }
  const CREG = { cheddar: "contents", cheeseW: "contents", swissY: "contents", rind: "detail", waxR: "detail", blueV: "contents2", woodB: "wood", tinW: "metal" };
  const CPAL = { "white cheddar": { contents: "#f6e8b6" }, "black wax": { detail: "#26222e" }, "smoked rind": { detail: "#9a6438" } };
  for (const [k, label] of [["cheddar", "Cheddar wheel (cloth-bound)"], ["waxed", "Waxed cheese wheel (red)"], ["blue", "Blue cheese wheel (veined)"], ["swiss", "Swiss cheese wheel (eyes)"]])
    def("fd_cheese_" + k, { label, w: 14, d: 14, h: 6, states: ["whole", "cut", "half"], interact: { label: "Cut some cheese" }, tags: ["cheese", "wheel", k, "dairy", "pantry", "food"], regionMap: CREG, palettes: CPAL }, (S, st) => {
      const cy = -7; wheel(S, cy, 6, 5.6, k, st === "cut" ? 1.05 : st === "half" ? PI : 0, { at: PI / 2 });
    });
  def("fd_cheese_wedge", { label: "Cheese wedge", w: 6, d: 6, h: 4, params: { kind: { def: "cheddar", of: ["cheddar", "waxed", "blue", "swiss"] } }, tags: ["cheese", "wedge", "slice", "dairy", "food"], regionMap: CREG, palettes: CPAL }, (S, st, C, P) => {
    const cy = -5.6; wheel(S, cy, 5.4, 3.6, P.kind, TAU - 0.85, { at: PI / 2 - PI, part: "wedge" });
  });
  def("fd_cheese_board", { label: "Cut cheese on its board (knife, wedges)", w: 18, d: 14, h: 6, params: { kind: { def: "cheddar", of: ["cheddar", "waxed", "blue", "swiss"] } }, surfaceOf: () => 1.2, tags: ["cheese", "board", "knife", "wedges", "supper", "food"], regionMap: CREG, palettes: CPAL }, (S, st, C, P) => {
    const cy = -7; S.box(-8.6, 8.6, cy - 6.4, cy + 6.4, 0, 1.2, "woodB", { part: "board", grain: "x", r: 0.6 });
    O.turned(S, "z", [0, 0, 0], 0, () => { const a0 = S.add; S.add = (sh, m, o) => a0({ bb: [sh.bb[0] - 2, sh.bb[1], sh.bb[2] + 1.2, sh.bb[3] - 2, sh.bb[4], sh.bb[5] + 1.2], g: (x, y, z, k) => sh.g(x + 2, y, z - 1.2, k) }, m, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C2) => o.tex(x + 2, y, z - 1.2, n, C2) }) : o); try { wheel(S, cy, 5, 4.4, P.kind, 1.1, { at: 0 }); } finally { S.add = a0; } });
    S.add(S.turned(Fn([4, cy + 1, 1.2, 9, cy + 5, 3.6], (x, y, z) => max(max(abs(x - 6.4) - 2.2, abs(y - cy - 3) - 1.5 + (x - 4.2) * 0.3), max(1.2 - z, z - 3.6))), "z", [6.4, cy + 3, 0], 0.4), KINDS[P.kind].paste, { part: "wedge", tex: (x, y, z) => (z > 3.2 ? { m: KINDS[P.kind].rind } : null) });
    S.box(-7, 1, cy - 5.4, cy - 4.8, 1.2, 1.6, "tinW", { part: "blade" }); S.box(1, 5, cy - 5.5, cy - 4.6, 1.2, 2, "woodB", { part: "handle" });
  });

  // ================================================================================================= PUMPKINS AND SQUASH
  const SIZE = { small: 4.6, medium: 6.2, large: 8 };
  const PREG = { pumpkinO: "contents", stemG: "detail", vine: "leaf", rotB: "contents2", mould: "contents3", carved: "flame" };
  const PPAL = { "white pumpkin": { contents: "#f2ecdc" }, "green pumpkin": { contents: "#7a9468" }, "pale orange": { contents: "#f6b878" } };
  def("fd_pumpkin", { label: "Pumpkin", mount: "floor", w: 16, d: 16, h: 12, states: ["whole", "rotten"], params: { size: { def: "medium", of: ["small", "medium", "large"] } }, tags: ["pumpkin", "harvest", "autumn", "pie", "garden", "porch"], regionMap: PREG, palettes: PPAL }, (S, st, C, P) => {
    const r = SIZE[P.size], cy = -8; O.fruit(S, 0, cy, r * 0.62, r, r * 0.92, r * 0.62, "pumpkinO", { ribs: 6, rot: st === "rotten" ? 0.7 : 0, stemH: 1.6, stemR: 0.6, stemLean: 0.6, leaf: true, part: "pumpkin" });
  });
  const JACK = ["unlit", "lit", "lit1", "lit2", "lit3"];
  def("fd_jack_o_lantern", { label: "Jack-o'-lantern", mount: "floor", w: 14, d: 14, h: 12, states: JACK.concat(["rotten"]), anim: { lit: { frames: ["lit", "lit1", "lit2", "lit3"], fps: 5 } }, interact: { label: "Light the candle" },
    light: K.light({ at: { x: 0, y: -7, z: 4 }, reach: 34, intensity: 0.7, rule: "dusk", color: [1.35, 0.9, 0.45], state: { lit: { intensity: 0.7 }, rotten: { emits: false, intensity: 0 } } }),
    tags: ["jack-o'-lantern", "pumpkin", "carved", "Halloween", "candle", "autumn", "porch"], regionMap: PREG, palettes: PPAL }, (S, st, C) => {
    const cy = -7, r = 6.4, lit = st.startsWith("lit"), f = (/(\d)$/.exec(st) || [0, 0])[1] | 0;
    // the face carved on the front (+y): two triangle eyes, a nose, a toothy grin; lit: it glows (flickering)
    const face = (x, z) => { const zc = z - r * 0.62 - 2.4; const eye = (ex) => { const u = x - ex, v = zc - 0.7; return v > -1.2 && v < 1.1 && abs(u) < (1.2 - v) * 0.7; }; const nose = abs(x) < 0.8 + (zc + 0.4) * 0.6 && zc > -0.9 && zc < -0.2; const mouth = zc < -1.3 && zc > -3.2 + 0.1 * x * x && abs(x) < 3.8 && !(abs(x - 1.3) < 0.45 && zc < -2.3) && !(abs(x + 1.3) < 0.45 && zc > -1.8); return eye(-2) || eye(2) || nose || mouth; };
    S.add(Fn([-r - 1, cy - r - 1, 0, r + 1, cy + r + 1, r * 1.5], (x, y, z) => sqrt((x / r) ** 2 + ((y - cy) / r) ** 2 + ((z - r * 0.62) / (r * 0.66)) ** 2) - 1 + (st === "rotten" ? (z - r * 0.62) * 0.03 : 0)), "pumpkinO", { part: "pumpkin",
      tex: (x, y, z, n) => { if (n[1] > 0.15 && y > cy && face(x, z)) return lit ? { c: ["#ffe28a", "#ffd060", "#ffe890", "#ffc848"][f & 3], glow: true } : { c: "#3a2016" }; if (floor((atan2(y - cy, x) / TAU) * 12 + 24) % 2 === 0 && n[2] < 0.85) return -0.15; if (st === "rotten" && H(floor(x * 1.3 + 9), floor(z * 1.3 + 9)) < 0.4) return { m: H(floor(x * 3), floor(z * 3)) > 0.6 ? "mould" : "rotB" }; return null; } });
    S.add(Fn([-2.4, cy - 2.4, r * 1.2, 2.4, cy + 2.4, r * 1.4], (x, y, z) => max(hypot(x, y - cy) - 2.2, max(r * 1.22 - z, z - r * 1.32))), "pumpkinO", { part: "lid", tex: () => -0.1 }); S.rod([0, cy, r * 1.3], [0.6, cy, r * 1.3 + 1.6], 0.55, "stemG", { part: "stem" });
  });
  def("fd_squash_butternut", { label: "Butternut squash", w: 10, d: 6, h: 5, states: ["whole", "cut", "rotten"], tags: ["squash", "butternut", "harvest", "garden", "food"], regionMap: { butternut: "contents", pumpkinO: "contents2", stemG: "detail", rotB: "contents3" } }, (S, st) => {
    const cy = -3, prof = (t) => (t < 0.45 ? 0.55 + 0.1 * t : 0.62 + 0.5 * sin(((t - 0.45) / 0.55) * PI) ** 0.7);
    S.cylX(cy, 2, 2.2, -4.6, st === "cut" ? 1 : 4.6, "butternut", { part: "squash", prof, tex: (x, y, z, n) => (st === "cut" && x > 0.6 ? { m: "pumpkinO" } : st === "rotten" && H(floor(x * 1.4 + 9), floor(z * 2)) < 0.35 ? { m: "rotB" } : null) });
    S.rod([-4.6, cy, 2], [-5.6, cy, 2.6], 0.5, "stemG", { part: "stem" });
  });
  def("fd_squash_acorn", { label: "Acorn squash", w: 7, d: 7, h: 6, states: ["whole", "rotten"], tags: ["squash", "acorn squash", "harvest", "garden", "food"], regionMap: { squashG: "contents", stemG: "detail", rotB: "contents2", pumpkinO: "contents3" } }, (S, st) => {
    const cy = -3.5; O.fruit(S, 0, cy, 2.6, 3.2, 3.2, 2.8, "squashG", { ribs: 5, rot: st === "rotten" ? 0.6 : 0, stemR: 0.5, stemH: 1, part: "squash", blush: "pumpkinO" });
  });
  def("fd_gourds", { label: "Heap of gourds", w: 14, d: 10, h: 6, tags: ["gourds", "autumn", "harvest", "decoration", "table"], regionMap: { appleY: "contents", squashG: "contents2", pumpkinO: "contents3", stemG: "detail" } }, (S) => {
    const cy = -5;
    [[-4, 0, 2.4, "appleY"], [0.4, -1.4, 2.8, "pumpkinO"], [4, 0.6, 2.2, "squashG"], [-1, 2.2, 2, "squashG"], [2.6, 2.4, 1.8, "appleY"]].forEach(([x, y, r, m], i) => O.fruit(S, x, cy + y, r * 0.9, r, r * 0.85, r * 0.85, m, { ribs: i % 2 ? 5 : 0, part: "g" + i, stemR: 0.35, speck: i === 3 ? "appleY" : null }));
  });

  // ================================================================================================= VEGETABLES
  const VPAL = { "purple": { contents: "#8a4aa0" }, "yellow": { contents: "#f2d454" } };
  def("fd_carrots", { label: "Bunch of carrots", w: 10, d: 8, h: 3, states: ["fresh", "rotten"], tags: ["carrots", "bunch", "garden", "vegetables", "root cellar", "food"], regionMap: { carrotO: "contents", vine: "leaf", rotB: "contents2" }, palettes: VPAL }, (S, st) => {
    const cy = -4, rot = st === "rotten";
    for (let i = 0; i < 4; i++) { const y = cy - 1.5 + i, x0 = -1 + (i % 2) * 0.6; S.rod([x0, y, 1.1], [x0 + 6, y + (i - 1.5) * 0.4, 0.6], 1, "carrotO", { r1: 0.25, part: "carrot" + i, tex: (x, y2, z) => (rot && H(floor(x * 2), i) > 0.6 ? { m: "rotB" } : floor(x * 2) % 3 === 0 ? -0.15 : null) }); for (let j = 0; j < 3; j++) S.rod([x0, y, 1.1], [x0 - 3 - j, y + (j - 1) * 1.2, 1.2 + j * 0.4], 0.35, rot ? "rotB" : "vine", { part: "top" + i + j }); }
  });
  def("fd_onions", { label: "Pile of onions", w: 10, d: 8, h: 4, states: ["fresh", "sprouting"], tags: ["onions", "pile", "root cellar", "vegetables", "food"], regionMap: { onionY: "contents", vine: "leaf", stemG: "detail" }, palettes: { "red onions": { contents: "#a8345a" }, "white onions": { contents: "#f4ecdc" } } }, (S, st) => {
    const cy = -4; [[-2.4, 0, 0], [1.6, -1, 0], [-0.2, 1.6, 0], [0.2, -0.2, 1.7], [3, 1.2, 0]].forEach(([x, y, z], i) => { O.fruit(S, x, cy + y, z + 1.5, 1.7, 1.7, 1.5, "onionY", { stem: false, part: "o" + i, tex: null }); S.rod([x, cy + y, z + 2.8], [x + 0.3, cy + y, z + 3.6 + (st === "sprouting" ? 2 : 0)], 0.3, st === "sprouting" ? "vine" : "stemG", { part: "neck" + i }); });
  });
  def("fd_potatoes", { label: "Heap of potatoes", w: 12, d: 10, h: 4, states: ["fresh", "sprouting", "rotten"], tags: ["potatoes", "heap", "root cellar", "harvest", "food"], regionMap: { potato: "contents", vine: "leaf", rotB: "contents2", brown: "detail" }, palettes: { "red potatoes": { contents: "#c86a50" } } }, (S, st) => {
    const cy = -5; [[-3, 0, 0], [0.4, -1.6, 0], [3.4, 0.4, 0], [-1, 2, 0], [1.6, 2.2, 0], [0, 0.2, 1.8]].forEach(([x, y, z], i) => { O.fruit(S, x, cy + y, z + 1.2, 1.9, 1.4, 1.2, "potato", { stem: false, part: "p" + i, speck: "brown", rot: st === "rotten" ? 0.6 : 0 }); if (st === "sprouting" && i % 2 === 0) S.rod([x, cy + y, z + 2.2], [x + 0.8, cy + y - 0.4, z + 3.6], 0.25, "vine", { part: "sprout" + i }); });
  });
  def("fd_cabbage", { label: "Cabbage", w: 9, d: 9, h: 7, states: ["whole", "cut", "rotten"], tags: ["cabbage", "garden", "kraut", "vegetables", "food"], regionMap: { cabbG: "contents", greens: "leaf", rotB: "contents2", cheeseW: "contents3" }, palettes: { "red cabbage": { contents: "#8a4aa0" } } }, (S, st) => {
    const cy = -4.5, cut = st === "cut";
    S.add(Fn([-4.4, cy - 4.4, 0, 4.4, cy + 4.4, 7], (x, y, z) => { const d = sqrt(x * x + (y - cy) ** 2 + (z - 3.2) ** 2) - 3.4; return cut ? max(d, y - cy) : d; }), "cabbG", { part: "head", tex: (x, y, z, n) => (cut && n[1] > 0.6 ? (abs(sin(hypot(x, z - 3.2) * 3)) < 0.35 ? { m: "cheeseW" } : null) : abs(sin(atan2(z - 3.2, x) * 3 + (y - cy) * 0.6)) < 0.18 ? { m: "cheeseW", a: -0.1 } : st === "rotten" && H(floor(x * 1.3 + 9), floor(z * 1.3)) < 0.4 ? { m: "rotB" } : null) });
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; S.ell(cos(a) * 3.3, cy + sin(a) * 3.3, 1.5, 2.6, 2.6, 1, "greens", { part: "leaf" + i, tex: (x, y, z) => (abs((x - cos(a) * 3.3) * sin(a) - (y - cy - sin(a) * 3.3) * cos(a)) < 0.3 ? { m: "cheeseW" } : null) }); }
  });
  def("fd_corn", { label: "Ears of corn", w: 10, d: 8, h: 3, states: ["husked", "husk"], tags: ["corn", "ears", "sweet corn", "harvest", "garden", "food"], regionMap: { cornY: "contents", husk: "leaf", stemG: "detail" }, palettes: { "Indian corn": { contents: "#b0503a" } } }, (S, st) => {
    const cy = -4;
    for (let i = 0; i < 3; i++) { const y = cy - 2 + i * 2; S.cylX(y, 1.2 + (i === 1 ? 1.4 : 0), 1.1, -4, 3.6, st === "husk" ? "husk" : "cornY", { part: "ear" + i, prof: (t) => 0.7 + 0.3 * sin(t * PI) ** 0.5, tex: (x, yy, z) => (st === "husk" ? (floor((z + yy) * 3) % 2 ? -0.1 : 0.05) : (floor(x * 2) + floor((z + yy) * 3)) % 2 ? -0.15 : 0.08) });
      if (st === "husked") for (const s of [-1, 1]) S.rod([-4, y, 1.2], [-6.4, y + s * 1.2, 0.5], 0.4, "husk", { part: "h" + i + s }); else S.rod([3.6, y, 1.2], [5.2, y, 1.3], 0.35, "stemG", { part: "silk" + i }); }
  });
  def("fd_beets", { label: "Beets (with their greens)", w: 10, d: 8, h: 4, states: ["fresh", "rotten"], tags: ["beets", "garden", "root cellar", "vegetables", "food"], regionMap: { beetR: "contents", greens: "leaf", rotB: "contents2" } }, (S, st) => {
    const cy = -4; [[-2, 0], [1.6, -1], [0.6, 1.8]].forEach(([x, y], i) => { O.fruit(S, x, cy + y, 1.7, 1.8, 1.8, 1.6, "beetR", { stem: false, part: "b" + i, rot: st === "rotten" ? 0.5 : 0 }); S.rod([x, cy + y, 0.4], [x + 0.6, cy + y + 1.4, 0], 0.2, "beetR", { part: "tail" + i }); for (let j = 0; j < 2; j++) S.ell(x - 1.4 - j, cy + y - 1.4 + j * 1.4, 3.2 + j * 0.4, 1.6, 0.8, 0.35, st === "rotten" ? "rotB" : "greens", { part: "lf" + i + j }); });
  });
  def("fd_turnips", { label: "Turnips", w: 10, d: 8, h: 4, states: ["fresh", "rotten"], tags: ["turnips", "garden", "root cellar", "vegetables", "food"], regionMap: { turnipW: "contents", greens: "leaf", rotB: "contents2" } }, (S, st) => {
    const cy = -4; [[-2.2, 0], [1.8, -0.6], [0, 2]].forEach(([x, y], i) => { O.fruit(S, x, cy + y, 1.8, 2, 2, 1.8, "turnipW", { stem: false, part: "t" + i, rot: st === "rotten" ? 0.5 : 0, tex: null }); S.rod([x, cy + y, 3.4], [x - 0.6, cy + y, 5], 0.4, st === "rotten" ? "rotB" : "greens", { part: "top" + i }); });
  });

  if (root.document) O.register(L, "3d");
  V.LibHarvest = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
