// STORES AND LANTERNS (2026-10-06, the owner: "barrels and lanterns …"): on the objects kit (art3d/lib-objkit3d.js; 8
// rotations, free scale, recolour by region with presets, states, both styles).
// BARRELS AND BOXES: a lidded water barrel with its tin dipper (closed / open), a rain barrel (full / low, rippling ×3), a
// pickle barrel (lidded / open: brine and pickles), a nail keg (full / spilled), a cider keg on its cradle (shut / pouring
// ×2), a half-barrel tub (empty / water / apples bobbing), a stencilled pine crate (lidded / open; params.load: empty,
// apples, potatoes, straw, bottles), slatted produce crates (params.n: 1–3 stacked).
// LANTERNS (light meta per state, PLAN §8.1; lit flickers ×4, carried: swinging ×4; and their BROKEN states, meta.broken:
// cracked glass (still lit, a ragged flame), dented (out), smashed (out, the glass in shards round it)): a punched-tin
// lantern (the light comes out through its pattern), a railroad lantern (clear or red globe), a tubular cold-blast lantern,
// a peaked candle lantern, a carriage lamp on its wall bracket (lit / out, no swing).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-stores3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2 } = Math, L = "stores", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Objects/Stores" }, meta), build);
  const num = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };

  // ================================================================================================= BARRELS
  // a coopered barrel: bellied staves, iron hoops; o.open (no head: hollow, what's in it at o.level), o.r, o.h
  function barrel(S, cy, r, h, o = {}) {
    const prof = (t) => 0.84 + 0.16 * sin(t * PI), stave = (x, y, z, n) => (n[2] < 0.7 && floor((atan2(y - cy, x) / TAU) * (o.staves || 18) + 36) % 2 ? -0.1 : null);
    if (o.open) K.vessel(S, 0, cy, r, 0, h, o.mat || "staveO", { t: 0.8, part: "barrel", prof, tex: stave });
    else { S.cyl(0, cy, r, 0, h, o.mat || "staveO", { part: "barrel", prof, tex: (x, y, z, n) => (n[2] > 0.7 ? (floor((x + 30) / 2.2) % 2 ? -0.06 : 0.04) : stave(x, y, z, n)) }); }
    for (const t of o.hoops || [0.1, 0.32, 0.68, 0.9]) S.torus(0, cy, t * h, r * prof(t) + 0.1, 0.38, "z", "hoopI", { part: "hoop" + t });
  }
  const BREG = { staveO: "wood", staveD: "wood", hoopI: "metal", water: "contents", tinW: "metal2" };
  const BPAL = { "dark oak": { wood: "#8a5a30" }, "painted red": { wood: "#b05a46" }, "copper hoops": { metal: "#c07040" } };
  def("hh_barrel_water", { label: "Water barrel (lidded, a dipper)", mount: "floor", solid: true, w: 16, d: 16, h: 20, states: ["closed", "open"], tags: ["barrel", "water", "dipper", "kitchen", "porch", "rain"], regionMap: BREG, palettes: BPAL }, (S, st) => {
    const cy = -8; barrel(S, cy, 7, 18, { open: st === "open" });
    if (st === "open") S.cyl(0, cy, 6.1, 14, 15, "water", { part: "water", a: 0.65, tex: (x, y) => (abs(hypot(x - 1, y - cy) - 3) < 0.4 ? 0.3 : null) });
    else { S.box(-7.4, 7.4, cy - 1.4, cy + 1.4, 18, 18.6, "staveD", { part: "board" }); }
    S.vessel(5.6, cy + 3, 1.5, 15, 17.2, "tinW", { part: "dipper" }); S.rod([5.6, cy + 3, 17], [3, cy + 1, 23], 0.35, "tinW", { part: "dHandle" });
  });
  const RIP = ["full", "full1", "full2", "low"];
  def("hh_rain_barrel", { label: "Rain barrel (open, rippling)", mount: "floor", solid: true, w: 16, d: 16, h: 18, states: RIP, anim: { full: { frames: ["full", "full1", "full2"], fps: 3 } }, tags: ["rain barrel", "barrel", "water", "yard", "downspout", "garden"], regionMap: BREG, palettes: BPAL }, (S, st) => {
    const cy = -8, f = num(st), lvl = st === "low" ? 8 : 16; barrel(S, cy, 7, 17, { open: true, mat: "staveD" });
    S.cyl(0, cy, 6.1, lvl - 1, lvl, "water", { part: "water", a: 0.65, tex: (x, y, z, n) => (n[2] > 0.5 && abs(hypot(x + 1, y - cy + 1) - (1 + f * 1.4)) < 0.35 ? 0.35 : null) });
    S.ell(-2, cy - 1, lvl + 0.1, 1.2, 0.6, 0.2, "leaf", { part: "leaf" });
  });
  def("hh_pickle_barrel", { label: "Pickle barrel (brine)", mount: "floor", solid: true, w: 14, d: 14, h: 18, states: ["closed", "open"], tags: ["pickles", "barrel", "brine", "store", "pantry", "cellar"], regionMap: Object.assign({ pickle: "contents", soupG: "contents2" }, BREG), palettes: BPAL }, (S, st) => {
    const cy = -7; barrel(S, cy, 6, 16, { open: st === "open" });
    if (st === "open") { S.cyl(0, cy, 5.2, 13, 13.8, "soupG", { part: "brine", a: 0.6 }); for (let i = 0; i < 5; i++) { const a = i * 1.3; S.add(S.turned(K.shapes.Ell(cos(a) * 2.6, cy + sin(a) * 2.4, 14, 1.8, 0.8, 0.7), "z", [cos(a) * 2.6, cy + sin(a) * 2.4, 14], a), "pickle", { part: "pickle" + i, tex: (x, y, z) => (H(floor(x * 3), floor(y * 3)) > 0.7 ? -0.25 : null) }); }
      S.add(S.turned(K.shapes.Cyl(7.4, cy + 4, 6.4, 6.4, 0, 0.7), "y", [7.4, cy + 4, 0], -1.2), "staveD", { part: "lid" }); }
  });
  def("hh_nail_keg", { label: "Nail keg", mount: "floor", solid: true, w: 10, d: 10, h: 12, states: ["full", "spilled"], tags: ["nails", "keg", "hardware", "barn", "workshop"], regionMap: Object.assign({ ironC: "contents" }, BREG), palettes: BPAL }, (S, st) => {
    const cy = -5; barrel(S, cy, 4.4, 10, { open: true, hoops: [0.12, 0.88], staves: 12 });
    const nail = (x, y, z, a, i) => S.rod([x, y, z], [x + cos(a) * 2.4, y + sin(a) * 1.2, z + 0.4], 0.22, "ironC", { part: "nail" + i, d: 2 });
    for (let i = 0; i < 8; i++) nail(-2 + (i % 4), cy - 1 + floor(i / 4) * 1.6, 9, i * 1.9, i);
    if (st === "spilled") for (let i = 0; i < 7; i++) nail(5 + (i % 3) * 1.6, cy + 3 + floor(i / 3) * 1.4, 0.3, i * 2.3, "s" + i);
  });
  const POUR = ["shut", "pouring", "pouring1"];
  def("hh_cider_keg", { label: "Cider keg on its cradle (spigot)", mount: "floor", solid: true, w: 18, d: 12, h: 16, states: POUR, anim: { pouring: { frames: ["pouring", "pouring1"], fps: 5 } }, tags: ["cider", "keg", "spigot", "cradle", "cellar", "GrandPip"], regionMap: Object.assign({ woodB: "wood2", brass: "metal2", tea: "contents" }, BREG), palettes: BPAL }, (S, st) => {
    const cy = -6; for (const x of [-5, 5]) S.box(x - 1, x + 1, cy - 5, cy + 5, 0, 4, "woodB", { part: "cradle" + x, tex: (px, py, pz, n) => (n[2] > 0.5 ? null : null) });
    O.turned(S, "y", [0, cy, 9], PI / 2, () => barrel(S, cy, 5.4, 16, { hoops: [0.12, 0.36, 0.64, 0.88], staves: 14 }));
    // (the barrel is laid on its side: its head faces +x; the spigot in the head)
    S.rod([8, cy, 7], [10, cy, 7], 0.6, "brass", { part: "spigot" }); S.rod([10, cy, 7], [10, cy, 5.6], 0.45, "brass", { part: "spout" }); S.box(9.6, 10.4, cy - 0.3, cy + 0.3, 7.4, 8.6, "brass", { part: "tap" });
    if (st !== "shut") { const f = num(st); S.bill(10, cy, 0.2, 1, 6, (u, v) => (u === 0 && v < 5 ? ((v + f) % 2 ? "#e8a868" : "#c8803c") : null), { glow: false, bias: 6 }); S.cyl(10, cy, 1.4, 0, 2.6, "tinW", { part: "mug" }); }
  });
  def("hh_tub_half", { label: "Half-barrel tub", mount: "floor", solid: true, w: 18, d: 18, h: 10, states: ["empty", "water", "apples"], tags: ["tub", "half barrel", "wash", "apple bobbing", "harvest", "yard"], regionMap: Object.assign({ appleR: "contents2" }, BREG), palettes: BPAL }, (S, st) => {
    const cy = -9; K.vessel(S, 0, cy, 8.4, 0, 9, "staveO", { t: 0.8, part: "tub", prof: (t) => 0.9 + 0.1 * t, tex: (x, y, z, n) => (n[2] < 0.7 && floor((atan2(y - cy, x) / TAU) * 22 + 44) % 2 ? -0.1 : null) });
    for (const z of [1.4, 7.4]) S.torus(0, cy, z, 8 + z * 0.08, 0.38, "z", "hoopI", { part: "hoop" + z });
    for (const s of [-1, 1]) S.box(s * 8.6 - 0.6, s * 8.6 + 0.6, cy - 1.6, cy + 1.6, 7, 10.6, "staveO", { part: "lug" + s });
    if (st !== "empty") S.cyl(0, cy, 7.6, 6.4, 7.2, "water", { part: "water", a: 0.65 });
    if (st === "apples") for (let i = 0; i < 5; i++) { const a = i * 1.27; O.fruit(S, cos(a) * 4, cy + sin(a) * 3.6, 7.6, 1.5, 1.5, 1.4, "appleR", { part: "apple" + i }); }
  });
  const LOADS = ["empty", "apples", "potatoes", "straw", "bottles"];
  def("hh_crate", { label: "Pine crate (stencilled)", mount: "floor", solid: true, w: 16, d: 12, h: 12, states: ["open", "lidded"], params: { load: { def: "apples", of: LOADS } }, surfaceOf: () => 10.6, tags: ["crate", "box", "pine", "store", "cellar", "apples", "shipping"],
    regionMap: { crateP: "wood", redP: "detail", appleR: "contents", potato: "contents2", strawB: "contents3", glassG: "glass" }, palettes: { "weathered grey": { wood: "#a8a49a" }, "blue stencil": { detail: "#5a78a8" } } }, (S, st, C, P) => {
    const cy = -6, hw = 7.6, hd = 5.6, open = st === "open";
    S.box(-hw, hw, cy - hd, cy + hd, 0, 10, "crateP", { part: "crate", grain: "x", cut: open ? [K.shapes.Box(-hw + 0.8, hw - 0.8, cy - hd + 0.8, cy + hd - 0.8, 0.8, 12)] : null, tex: (x, y, z, n) => (abs(n[2]) < 0.5 && floor(z / 3.4) !== floor((z + 0.4) / 3.4) ? -0.3 : n[1] > 0.5 && abs(z - 5) < 1.6 && abs(x) < 4 && H(floor(x * 2), floor(z * 2)) > 0.35 ? { m: "redP" } : null) });
    for (const s of [-1, 1]) S.box(s * hw - (s > 0 ? 0.6 : 0), s * hw + (s > 0 ? 0 : 0.6), cy - hd - 0.2, cy + hd + 0.2, 0, 10, "crateP", { part: "end" + s, grain: "z" });
    if (!open) { S.box(-hw - 0.2, hw + 0.2, cy - hd - 0.2, cy + hd + 0.2, 10, 10.8, "crateP", { part: "lid", grain: "x", tex: (x) => (floor((x + 30) / 3.8) % 4 === 0 ? -0.25 : null) }); return; }
    const z = 9.2, L0 = P.load;
    if (L0 === "apples") for (let i = 0; i < 8; i++) O.fruit(S, -5 + (i % 4) * 3.3, cy - 2 + floor(i / 4) * 3.6, z, 1.6, 1.6, 1.5, "appleR", { part: "a" + i });
    else if (L0 === "potatoes") for (let i = 0; i < 8; i++) O.fruit(S, -5 + (i % 4) * 3.3, cy - 2 + floor(i / 4) * 3.6, z - 0.4, 1.7, 1.3, 1.2, "potato", { stem: false, part: "p" + i, speck: "brown" });
    else if (L0 === "straw") S.ell(0, cy, z - 1, hw - 1, hd - 1, 2.4, "strawB", { part: "straw", tex: (x, y) => (H(floor(x * 2), floor(y * 2)) > 0.6 ? -0.2 : null) });
    else if (L0 === "bottles") { S.ell(0, cy, z - 2, hw - 1, hd - 1, 1.6, "strawB", { part: "straw" }); for (let i = 0; i < 6; i++) { const x = -4.4 + (i % 3) * 4.4, y = cy - 2 + floor(i / 3) * 4; S.cyl(x, y, 1.3, z - 3, z + 2, "glassG", { part: "b" + i }); S.cyl(x, y, 0.5, z + 2, z + 4, "glassG", { part: "n" + i }); } }
  });
  def("hh_crate_slat", { label: "Slatted produce crates (stack)", mount: "floor", solid: true, w: 16, d: 12, h: 24, params: { n: { def: 2, min: 1, max: 3, step: 1 } }, surfaceOf: (P) => P.n * 7.6, tags: ["crate", "slatted", "produce", "stack", "market", "cellar"], regionMap: { crateP: "wood", appleG: "contents", carrotO: "contents2" }, palettes: { "weathered grey": { wood: "#a8a49a" } } }, (S, st, C, P) => {
    const cy = -6;
    for (let k = 0; k < P.n; k++) {
      const z0 = k * 7.6, m = k % 2 ? "carrotO" : "appleG";
      for (const zz of [0.4, 3.2, 6]) for (const y of [cy - 5.4, cy + 5]) S.box(-7.4, 7.4, y, y + 0.6, z0 + zz, z0 + zz + 1.6, "crateP", { part: "slat" + k + zz + y, grain: "x" });
      for (const s of [-1, 1]) S.box(s * 7.4 - 0.5, s * 7.4 + 0.5, cy - 5.4, cy + 5.6, z0, z0 + 7.6, "crateP", { part: "end" + k + s, grain: "z" });
      S.box(-7, 7, cy - 5, cy + 5, z0, z0 + 0.6, "crateP", { part: "floor" + k });
      if (k === P.n - 1) for (let i = 0; i < 6; i++) O.fruit(S, -4.4 + (i % 3) * 4.4, cy - 2 + floor(i / 3) * 4, z0 + 2, 1.6, 1.6, 1.5, m, { part: "f" + k + i, stem: m !== "carrotO" });
    }
  });

  // ================================================================================================= LANTERNS
  const LIT = ["out", "lit", "lit1", "lit2", "lit3"], SW = ["swinging", "swinging1", "swinging2", "swinging3"], BRK = ["cracked", "dented", "smashed"];
  const SWAY = [0, 0.18, 0, -0.18];
  const lantLight = (at, o = {}) => K.light(Object.assign({ at, reach: 40, intensity: 0.8, rule: "manual", color: [1.25, 1.0, 0.62],
    state: { lit: { intensity: 0.8 }, swinging: { carried: { sway: 3, period: 1.3 } }, cracked: { intensity: 0.65, flicker: { amount: 0.32, speed: 1.6, jitter: 1.4 } }, dented: { emits: false, intensity: 0 }, smashed: { emits: false, intensity: 0 } } }, o));
  // a lantern piece: build(S, st, C, { lit, crack, dent, smash, f }) at rest; swinging turns it about its bail top (pivot)
  function lantern(name, label, meta, pivot, build) {
    const states = LIT.concat(meta.noSwing ? [] : SW).concat(BRK);
    def(name, Object.assign({ cat: "Lights/Lanterns", label, states, anim: Object.assign({ lit: { frames: ["lit", "lit1", "lit2", "lit3"], fps: 6 } }, meta.noSwing ? {} : { swinging: { frames: SW, fps: 3 } }), broken: BRK, interact: { label: "Light it" },
      regionMap: Object.assign({ glass: "glass", glassLit: "glass", flame: "flame", shardW: "glass2" }, meta.regionMap || {}) }, meta), (S, st, C) => {
      const sw = SW.includes(st), f = sw ? num(st) : st.startsWith("lit") ? num(st) : 0, lit = st.startsWith("lit") || sw || st === "cracked";
      const o = { lit, f, crack: st === "cracked" || st === "smashed", dent: st === "dented", smash: st === "smashed" }, C2 = Object.assign({}, C, { frame: f });
      if (sw) O.turned(S, "x", pivot, SWAY[f & 3], () => build(S, st, C2, o)); else build(S, st, C2, o);
      if (o.smash) O.shards(S, 0, -2, 7, 9, "shardW", 5, { up: true });
    });
  }
  const crackTex = (on) => (x, y, z) => (on && (abs((x * 1.3 + z * 0.7) % 3.1) < 0.25 || abs((x * 0.6 - z) % 4.3) < 0.2) ? "#ffffff" : null);
  lantern("ln_tin_punched", "Punched-tin lantern", { w: 8, d: 8, h: 16, light: lantLight({ x: 0, y: -4, z: 6 }, { reach: 34, intensity: 0.65 }), tags: ["lantern", "punched tin", "pierced", "candle", "colonial", "barn"], regionMap: { pewterK: "metal" }, palettes: { "black tin": { metal: "#56525e" }, "copper": { metal: "#c07040" } } }, [0, -4, 16], (S, st, C, o) => {
    const cy = -4, holes = (x, y, z) => { const a = atan2(y - cy, x) * 2.6, v = floor(z / 1.5), u = a + (v % 2) * 0.5; return abs(u - Math.round(u)) < 0.22 && abs(z / 1.5 - v - 0.5) < 0.28; };
    S.cyl(0, cy, 3, 0, 10, "pewterK", { part: "body", prof: (t) => (o.dent && t > 0.3 && t < 0.7 ? 0.85 : 1), tex: (x, y, z, n) => (n[2] < 0.7 && z > 1 && z < 9.4 && holes(x, y, z) ? (o.lit ? { c: "#ffc24a", glow: true } : { c: "#2a2236" }) : null) });
    S.cyl(0, cy, 3.2, 10, 14, "pewterK", { part: "cone", prof: (t) => 1 - t * 0.85, tex: (x, y, z, n) => (o.lit && floor(atan2(y - cy, x) * 3 + z) % 3 === 0 ? { c: "#ffd870", glow: true } : null) });
    S.torus(0, cy, 15.4, 1.2, 0.3, "y", "pewterK", { part: "ring" }); S.torus(3.2, cy, 6, 1.6, 0.3, "x", "pewterK", { part: "handle" });
  });
  lantern("ln_railroad", "Railroad lantern (wire guard)", { w: 8, d: 8, h: 18, light: lantLight({ x: 0, y: -4, z: 7 }, { reach: 44 }), tags: ["lantern", "railroad", "railway", "signal", "red globe", "kerosene"], regionMap: { tinW: "metal", glassLit: "glass" },
    palettes: { "red globe": { glass: "#e06a5a" }, "blue globe": { glass: "#7aa8e0" }, "brass": { metal: "#e8c060" } } }, [0, -4, 18], (S, st, C, o) => {
    const cy = -4; S.cyl(0, cy, 3, 0, 2.6, "tinW", { part: "font", prof: (t) => (o.dent ? 0.8 : 1) });
    if (!o.smash) S.cyl(0, cy, 2.4, 2.6, 10, o.lit ? "glassLit" : "glass", { part: "globe", a: 0.55, prof: (t) => 0.8 + 0.25 * sin(t * PI), tex: crackTex(o.crack) });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; S.rod([cos(a) * 2.9, cy + sin(a) * 2.9, 2.6], [cos(a) * 2.9 + (o.dent && i === 0 ? 0.8 : 0), cy + sin(a) * 2.9, 10], 0.22, "tinW", { part: "guard" + i }); }
    S.torus(0, cy, 6.4, 3, 0.2, "z", "tinW", { part: "band" }); S.cyl(0, cy, 2.6, 10, 12.4, "tinW", { part: "cap", prof: (t) => 1 - t * 0.5 }); S.torus(0, cy, 14.6, 2.4, 0.3, "y", "tinW", { part: "bail" });
    if (o.lit && !o.smash) K.flameBill(S, C, 0, cy, 3.6, { over: true, gutter: o.crack });
  });
  lantern("ln_tubular", "Tubular lantern (cold blast)", { w: 10, d: 8, h: 18, light: lantLight({ x: 0, y: -4, z: 8 }, { reach: 48, intensity: 0.85 }), tags: ["lantern", "tubular", "cold blast", "Dietz", "kerosene", "barn", "porch"], regionMap: { redP: "paint", tinW: "metal" },
    palettes: { "tin": { paint: "#cdd5de" }, "green": { paint: "#7ea068" }, "black": { paint: "#403a4a" } } }, [0, -4, 19], (S, st, C, o) => {
    const cy = -4; S.cyl(0, cy, 3.6, 0, 3, "redP", { part: "tank", ry: 3, prof: (t) => (o.dent ? (t < 0.6 ? 0.82 : 1) : 1) });
    for (const s of [-1, 1]) { S.rod([s * 3.8, cy, 2], [s * 3.8, cy, 13], 0.5, "redP", { part: "tube" + s }); S.rod([s * 3.8, cy, 13], [s * 1.6, cy, 15], 0.5, "redP", { part: "elbow" + s }); }
    S.cyl(0, cy, 1.2, 3, 4, "tinW", { part: "burner" });
    if (!o.smash) S.cyl(0, cy, 2.2, 4, 11, o.lit ? "glassLit" : "glass", { part: "globe", a: 0.55, prof: (t) => 0.75 + 0.3 * sin(t * PI), tex: crackTex(o.crack) });
    S.cyl(0, cy, 2.4, 11, 13.6, "redP", { part: "top", prof: (t) => 1 - t * 0.4 }); S.torus(0, cy, 16.6, 3.6, 0.3, "y", "tinW", { part: "bail" });
    if (o.lit && !o.smash) K.flameBill(S, C, 0, cy, 4.6, { over: true, gutter: o.crack });
  });
  lantern("ln_candle_peaked", "Candle lantern (peaked, glass sides)", { w: 8, d: 8, h: 16, light: lantLight({ x: 0, y: -4, z: 6 }, { reach: 30, intensity: 0.6 }), tags: ["lantern", "candle", "peaked", "glass", "tin", "walk"], regionMap: { tinW: "metal", tallowL: "wax" },
    palettes: { "black": { metal: "#56525e" }, "brass": { metal: "#e8c060" } } }, [0, -4, 16], (S, st, C, o) => {
    const cy = -4, hw = 2.8; S.box(-hw - 0.4, hw + 0.4, cy - hw - 0.4, cy + hw + 0.4, 0, 1.2, "tinW", { part: "base" });
    for (const [x, y] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) S.box(x - 0.35, x + 0.35, cy + y - 0.35, cy + y + 0.35, 1.2, 9, "tinW", { part: "post" + x + y });
    if (!o.smash) S.box(-hw, hw, cy - hw, cy + hw, 1.2, 9, o.lit ? "glassLit" : "glass", { part: "panes", a: 0.55, tex: crackTex(o.crack), cut: [K.shapes.Box(-hw + 0.4, hw - 0.4, cy - hw + 0.4, cy + hw - 0.4, 0, 10)] });
    S.fn([-hw - 0.6, cy - hw - 0.6, 9, hw + 0.6, cy + hw + 0.6, 13], (x, y, z) => max(max(abs(x), abs(y - cy)) - (hw + 0.5) * (1 - (z - 9) / 4.2), max(9 - z, z - 13)), "tinW", { part: "roof", tex: (x, y, z, n) => (o.dent && x < 0 && z > 10 ? -0.25 : null) });
    S.torus(0, cy, 14, 1, 0.3, "y", "tinW", { part: "ring" });
    if (!FH().PAL3.tallowL) FH().PAL3.tallowL = ["#fff8e0", "#f4e8c4", "#d8c69c", "#a89470"];
    S.cyl(0, cy, 0.7, 1.2, 4.4, "tallowL", { part: "candle" }); if (o.lit && !o.smash) K.flameBill(S, C, 0, cy, 4.6, { over: true, gutter: o.crack });
  });
  const FH = () => V.FurnHome;
  lantern("ln_carriage", "Carriage lamp (wall bracket)", { mount: "wall", against: "wall", z: 28, w: 10, d: 10, h: 18, noSwing: true, light: lantLight({ x: 0, y: -6, z: 8 }, { reach: 46, rule: "dusk" }), tags: ["carriage lamp", "wall lamp", "porch", "door", "bracket", "brass"], regionMap: { ironC: "metal", drBrass: "metal2" },
    palettes: { "brass": { metal: "#e8c060" }, "verdigris": { metal: "#7aa894" } } }, [0, -6, 18], (S, st, C, o) => {
    const cy = -6, hw = 2.6; S.box(-1, 1, -1, 0, 2, 12, "ironC", { part: "plate" }); S.rod([0, -0.6, 6], [0, cy, 4], 0.4, "ironC", { part: "arm" });
    S.cyl(0, cy, 2.4, 2, 3, "ironC", { part: "foot", prof: (t) => 1 - t * 0.3 });
    if (!o.smash) S.box(-hw, hw, cy - hw, cy + hw, 3, 11, o.lit ? "glassLit" : "glass", { part: "panes", a: 0.55, tex: crackTex(o.crack) });
    for (const [x, y] of [[-hw, -hw], [hw, -hw], [-hw, hw], [hw, hw]]) S.box(x - 0.3, x + 0.3, cy + y - 0.3, cy + y + 0.3, 3, 11, "ironC", { part: "post" + x + y });
    S.fn([-hw - 0.8, cy - hw - 0.8, 11, hw + 0.8, cy + hw + 0.8, 15], (x, y, z) => max(max(abs(x), abs(y - cy)) - (hw + 0.7) * (1 - (z - 11) / 4.4), max(11 - z, z - 15)), "ironC", { part: "roof", tex: (x, y, z) => (o.dent && x > 0 && z > 12 ? -0.25 : null) });
    S.cyl(0, cy, 0.6, 15, 16.6, "ironC", { part: "finial" });
    if (o.lit && !o.smash) K.flameBill(S, C, 0, cy, 4.4, { over: true, gutter: o.crack });
  });

  if (root.document) O.register(L, "3d");
  V.LibStores = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
