// HOUSEHOLD (2026-10-06, the owner: "brooms and trashcans …"): the cleaning things and the bins of a late-1800s farmhouse,
// on the objects kit (art3d/lib-objkit3d.js; 8 rotations, free scale, recolour by region with presets, states, both
// styles): a CORN BROOM (standing / leaning / sweeping ×2), a WHISK BROOM, a PUSH BROOM, a tin DUSTPAN (empty / full), a
// MOP in its bucket (dry / wet, dripping), TRASH: a galvanised can with its lid (closed / open / full / tipped over, its
// rubbish spilled), a wicker wastebasket (empty / full of crumpled paper), a barrel bin; an enamel SLOP PAIL (lidded /
// open); SACKS: a tied grain sack, an open potato sack, a pile of three; a LAMP-OIL can (kerosene, red, a spout).
// Scale (house-interior.md §2): Pip ≈ 47 px on screen, a broom handle 34 px, a pail 9 px. Period (§14): corn straw, tin,
// galvanised iron, wicker, burlap, enamel.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit;
  if (!O) { console.warn("lib-household3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot, atan2 } = Math, L = "household", TAU = PI * 2, H = O.hash;
  const def = (name, meta, build) => O.def(L, name, Object.assign({ cat: "Objects/Household" }, meta), build);
  const top = (n) => n[2] > 0.5;
  const stripe = (n2, a = 0.1) => (x, y, z, n) => (n[2] < 0.8 && floor(atan2(y + 0, x) * n2 / PI + 50) % 2 ? -a : null);

  // ================================================================================================= BROOMS
  // the broom head: a flat fan of corn straw, stitched with bands of red twine, the tips ragged; at (cx, cy) on the floor
  function cornHead(S, cx, cy, z0, w, h, th, mat = "cornB", o = {}) {
    S.fn([cx - w / 2 - 1, cy - th - 1, z0 - 1, cx + w / 2 + 1, cy + th + 1, z0 + h + 1], (x, y, z) => {
      const t = (z - z0) / h, hw = (w / 2) * (0.38 + 0.62 * (1 - t) ** 0.7), ht = th * (0.5 + 0.5 * (1 - t));
      return max(max(abs(x - cx) - hw, abs(y - cy) - ht), max(z0 - z + (H(floor(x * 2), 3) * 0.8), z - z0 - h));
    }, mat, { part: o.part || "head", tex: (x, y, z) => { const t = (z - z0) / h; if (t > 0.55 && (abs(t - 0.68) < 0.04 || abs(t - 0.82) < 0.04)) return { m: "redP" }; return floor(x * 2.5) % 2 ? -0.1 : 0.05; } });
  }
  const SWEEP = ["standing", "leaning", "sweeping1", "sweeping2"];
  def("hh_broom_corn", { label: "Corn broom", mount: "floor", w: 12, d: 6, h: 34, states: SWEEP, anim: { sweeping1: { frames: ["sweeping1", "sweeping2"], fps: 4 } }, tags: ["broom", "corn broom", "sweep", "chores", "kitchen", "porch"],
    regionMap: { cornB: "fabric", woodB: "wood", redP: "detail" }, palettes: { "green handle": { wood: "#6e925e" }, "red handle": { wood: "#b05a46" }, "blue twine": { detail: "#5a78a8" } } }, (S, st) => {
    const cy = -3, ang = st === "leaning" ? -0.28 : st === "sweeping1" ? 0.22 : st === "sweeping2" ? -0.1 : 0;
    O.turned(S, "y", [0, cy, 0], ang, () => { cornHead(S, 0, cy, 0, 11, 13, 1.6); S.cyl(0, cy, 0.7, 11, 36, "woodB", { part: "handle", grain: "z" }); S.torus(0, cy, 36.4, 0.6, 0.2, "y", "redP", { part: "loop" }); });
  });
  def("hh_whisk_broom", { label: "Whisk broom (hand)", w: 4, d: 10, h: 3, states: ["lying", "hung"], tags: ["whisk", "broom", "brush", "hand broom", "hearth"], regionMap: { cornB: "fabric", redP: "detail" }, palettes: { "blue twine": { detail: "#5a78a8" } } }, (S, st) => {
    if (st === "hung") { cornHead(S, 0, -1, 2, 4, 8, 0.7); S.torus(0, -1, 11, 0.8, 0.2, "y", "redP", { part: "loop" }); return; }
    O.turned(S, "x", [0, -5, 0.8], -PI / 2, () => { cornHead(S, 0, -5, 0.8 - 4, 4, 9, 0.7); });
  });
  def("hh_push_broom", { label: "Push broom (stiff bristles)", mount: "floor", w: 18, d: 8, h: 32, states: ["standing", "leaning", "lying"], tags: ["push broom", "broom", "barn", "porch", "bristles"], regionMap: { woodB: "wood", bristle: "fabric" }, palettes: { "red block": { wood: "#b05a46" } } }, (S, st) => {
    const cy = -4, f = () => { S.box(-8, 8, cy - 1.4, cy + 1.4, 3, 5.2, "woodB", { part: "block", grain: "x" }); S.box(-7.6, 7.6, cy - 1.1, cy + 1.1, 0, 3, "bristle", { part: "bristles", tex: (x) => (floor(x * 2) % 2 ? -0.12 : 0.04) }); S.rod([0, cy, 5], [0, cy - 3, 32], 0.6, "woodB", { part: "handle", grain: "z" }); S.rod([-4, cy, 5], [0, cy - 0.6, 11], 0.4, "ironC", { part: "brace" }); };
    if (st === "lying") O.turned(S, "x", [0, cy + 1.4, 0], -PI / 2 + 0.12, f); else O.turned(S, "y", [0, cy, 0], st === "leaning" ? -0.3 : 0, f);
  });
  def("hh_dustpan", { label: "Dustpan (tin)", w: 9, d: 12, h: 3, states: ["empty", "full"], tags: ["dustpan", "tin", "sweep", "dust", "chores"], regionMap: { tinW: "metal", dust: "contents" }, palettes: { "japanned black": { metal: "#403a4a" }, "red": { metal: "#c04844" } } }, (S, st) => {
    const cy = -7;
    S.fn([-4.6, cy - 4, 0, 4.6, cy + 5, 3.4], (x, y, z) => { const back = cy - 4 + 0.6; const inner = max(max(abs(x) - 4, back - y), 0.6 - z); const outer = max(max(abs(x) - 4.6, cy - 4 - y), max(-z, z - (3.2 - (y - cy + 4) * 0.33))); return max(outer, -inner) + (y > cy + 4.6 ? 9 : 0); }, "tinW", { part: "pan", tex: (x, y, z, n) => (n[2] > 0.7 ? -0.12 : null) });
    S.rod([0, cy - 4, 2], [0, cy - 9, 3.4], 0.5, "tinW", { part: "handle" });
    if (st === "full") { S.ell(0, cy - 1, 0.9, 3, 2.4, 0.9, "dust", { part: "dust" }); O.crumbs(S, 0, cy + 1, 2, 4, "woodB", 3, 0.5); }
  });
  def("hh_mop_bucket", { label: "Mop and bucket", mount: "floor", solid: true, w: 12, d: 12, h: 30, states: ["dry", "wet", "wet1", "wet2"], anim: { wet: { frames: ["wet", "wet1", "wet2"], fps: 3 } }, tags: ["mop", "bucket", "scrub", "floor", "wash day", "chores"],
    regionMap: { staveO: "wood", hoopI: "metal", mopW: "fabric", woodB: "wood2", water: "contents" }, palettes: { "galvanised": { wood: "#b0b8be" } } }, (S, st) => {
    const cy = -6, wet = st !== "dry", f = (/(\d)$/.exec(st) || [0, 0])[1] | 0;
    K.vessel(S, 0, cy, 5, 0, 9, "staveO", { t: 0.7, part: "bucket", prof: (t) => 0.86 + 0.14 * t, tex: (x, y, z, n) => (n[2] < 0.7 && floor((atan2(y - cy, x) / TAU) * 16 + 32) % 2 ? -0.08 : null) });
    for (const z of [1.6, 7.2]) S.torus(0, cy, z, 4.5 + z * 0.08, 0.35, "z", "hoopI", { part: "hoop" + z });
    S.torus(0, cy, 9.8, 5, 0.25, "y", "hoopI", { part: "bail", tex: null });
    if (wet) S.cyl(0, cy, 4.4, 6, 7.2, "water", { part: "water", a: 0.6 });
    S.rod([1, cy, 5], [3.6, cy - 1, 31], 0.55, "woodB", { part: "handle", grain: "z" });
    for (let i = 0; i < 7; i++) { const a = i * TAU / 7; S.rod([1 + cos(a) * 0.6, cy + sin(a) * 0.6, 6], [1 + cos(a) * 3, cy + sin(a) * 2.2, wet ? 3 : 2], wet ? 0.5 : 0.6, "mopW", { part: "rag" + i, d: 2 }); }
    if (wet) for (let i = 0; i < 2; i++) { const z = 9 - ((f + i * 1.5) % 3) * 3; S.bill(5.2 - i * 10.4, cy + 2, z, 1, 2, (u, v) => (u === 0 ? (v ? "#cfe6f2" : "#ffffff") : null), { glow: false, bias: 4 }); }
  });

  // ================================================================================================= BINS
  function can(S, cy, r, h, mat, o = {}) {
    K.vessel(S, 0, cy, r, 0, h, mat, { t: 0.6, part: "can", prof: (t) => 0.92 + 0.08 * t, tex: (x, y, z, n) => (n[2] < 0.7 && (abs(z - h * 0.25) < 0.5 || abs(z - h * 0.72) < 0.5) ? 0.22 : n[2] < 0.7 && floor(z * 1.2) % 2 ? -0.05 : null), gloss: 0.2 });
  }
  def("hh_trash_tin", { label: "Trash can (galvanised, lidded)", mount: "floor", solid: true, w: 12, d: 12, h: 16, states: ["closed", "open", "full", "tipped"], tags: ["trash can", "rubbish", "bin", "galvanised", "ash can", "yard", "kitchen"],
    regionMap: { galv: "metal", paper: "contents", appleR: "contents2", dust: "contents3" }, palettes: { "painted green": { metal: "#7a9468" }, "black": { metal: "#403a4a" } } }, (S, st) => {
    const cy = -6, rub = () => { S.ell(0, cy, 13.2, 4.4, 4.4, 1.6, "paper", { part: "paper", tex: (x, y) => (H(floor(x * 1.5), floor(y * 1.5)) > 0.6 ? -0.25 : null) }); S.ell(-2, cy + 1, 14.2, 1.1, 1.1, 1, "appleR", { part: "core" }); S.ell(2, cy - 1.4, 14, 1.4, 0.5, 0.6, "dust", { part: "peel" }); };
    if (st === "tipped") {
      O.turned(S, "x", [0, cy + 5, 0], -PI / 2, () => can(S, cy, 5, 14, "galv"));
      S.ell(0, cy + 17, 0.8, 4.4, 3.6, 0.8, "paper", { part: "spill", tex: (x, y) => (H(floor(x * 1.5), floor(y * 1.5)) > 0.55 ? -0.25 : null) }); S.ell(3, cy + 19, 0.8, 1.1, 1.1, 0.9, "appleR", { part: "core" });
      S.cyl(-9, cy + 6, 5.6, 0, 0.7, "galv", { part: "lid" }); return;
    }
    can(S, cy, 5, 14, "galv");
    for (const s of [-1, 1]) S.torus(s * 5.2, cy, 11, 1.2, 0.3, "x", "galv", { part: "handle" + s });
    if (st === "full" || st === "open") { if (st === "full") rub(); S.cyl(-8, cy + 6, 5.6, 0, 0.7, "galv", { part: "lid" }); S.cyl(-8, cy + 6, 2.4, 0.7, 1.4, "galv", { part: "dome" }); return; }
    S.cyl(0, cy, 5.6, 14, 14.8, "galv", { part: "lid", prof: (t) => 1 - t * 0.1 }); S.cyl(0, cy, 2.4, 14.8, 15.6, "galv", { part: "dome" }); S.torus(0, cy, 16, 1.4, 0.3, "y", "galv", { part: "grip" });
  });
  def("hh_trash_wicker", { label: "Wastebasket (wicker)", w: 9, d: 9, h: 9, mount: "floor", states: ["empty", "full"], tags: ["wastebasket", "wicker", "trash", "paper", "study", "bedroom"], regionMap: { wickerD: "wood", paper: "contents" }, palettes: { "dark willow": { wood: "#8a6040" } } }, (S, st) => {
    const cy = -4.5;
    K.vessel(S, 0, cy, 4.2, 0, 8, "wickerD", { t: 0.5, part: "basket", prof: (t) => 0.78 + 0.22 * t, tex: (x, y, z) => ((floor(z * 1.6) + floor(atan2(y - cy, x) * 5)) % 2 ? 0.12 : -0.12) }); S.torus(0, cy, 8, 4.1, 0.35, "z", "wickerD", { part: "rim" });
    if (st === "full") for (let i = 0; i < 4; i++) S.ell(-1.6 + (i % 2) * 3, cy - 1 + (i > 1 ? 2 : 0), 7 + (i % 3) * 0.8, 1.6, 1.4, 1.3, "paper", { part: "ball" + i, tex: (x, y, z) => (H(floor(x * 3), floor(z * 3 + y)) > 0.55 ? -0.3 : null) });
  });
  def("hh_trash_barrel", { label: "Barrel trash bin", mount: "floor", solid: true, w: 14, d: 14, h: 18, states: ["empty", "full"], tags: ["trash", "barrel", "bin", "yard", "barn", "rubbish"], regionMap: { staveD: "wood", hoopI: "metal", paper: "contents", strawB: "contents2" } }, (S, st) => {
    const cy = -7; K.vessel(S, 0, cy, 6.4, 0, 16, "staveD", { t: 0.8, part: "barrel", prof: (t) => 0.86 + 0.14 * sin(t * PI), tex: (x, y, z, n) => (n[2] < 0.7 && floor((atan2(y - cy, x) / TAU) * 18 + 36) % 2 ? -0.1 : null) });
    for (const z of [2, 6, 10, 14]) S.torus(0, cy, z, 6.4 * (0.86 + 0.14 * sin((z / 16) * PI)) + 0.1, 0.35, "z", "hoopI", { part: "hoop" + z });
    if (st === "full") { S.ell(0, cy, 15, 5, 5, 1.6, "strawB", { part: "straw", tex: (x, y) => (H(floor(x * 2), floor(y * 2)) > 0.6 ? -0.2 : null) }); S.ell(1.4, cy - 1, 16.2, 1.6, 1.2, 1, "paper", { part: "paper" }); }
  });
  def("hh_slop_pail", { label: "Slop pail (enamel, lidded)", mount: "floor", w: 10, d: 10, h: 12, states: ["lidded", "open"], tags: ["slop pail", "slops", "pail", "enamel", "pigs", "kitchen"], regionMap: { enamelW: "ceramic", enamelB: "detail", soupG: "contents", ironC: "metal" }, palettes: { "blue enamel": { ceramic: "#7aa0d8" }, "grey graniteware": { ceramic: "#a8b0bc" } } }, (S, st) => {
    const cy = -5;
    K.vessel(S, 0, cy, 4.4, 0, 9, "enamelW", { t: 0.5, part: "pail", prof: (t) => 0.82 + 0.18 * t, tex: (x, y, z, n) => (n[2] < 0.7 && abs(z - 8.4) < 0.6 ? { m: "enamelB" } : null), gloss: true });
    S.torus(0, cy, 11.4, 4.2, 0.22, "y", "ironC", { part: "bail" });
    if (st === "open") S.cyl(0, cy, 4, 6, 7, "soupG", { part: "slops", tex: (x, y) => (H(floor(x * 2), floor(y * 2)) > 0.7 ? -0.25 : null) });
    else { S.cyl(0, cy, 4.8, 9, 9.8, "enamelW", { part: "lid", prof: (t) => 1 - t * 0.2 }); S.ell(0, cy, 10.2, 1, 1, 0.6, "enamelB", { part: "knob" }); }
  });

  // ================================================================================================= SACKS AND OIL
  function sack(S, cx, cy, w, d, h, mat, o = {}) {
    S.fn([cx - w / 2 - 1, cy - d / 2 - 1, 0, cx + w / 2 + 1, cy + d / 2 + 1, h + 3], (x, y, z) => {
      const t = z / h, bul = 1 + 0.18 * sin(min(1, t) * PI) - (t > 0.82 ? (t - 0.82) * 3 : 0), hw = (w / 2) * bul, hd = (d / 2) * bul;
      return max(hypot((x - cx) / hw, (y - cy) / hd) - 1, max(-z, z - h - (o.open ? 0 : 0)));
    }, mat, { part: o.part || "sack", tex: (x, y, z, n) => (n[2] < 0.6 && floor((x + y) * 1.4 + z * 0.2) % 3 === 0 ? -0.1 : n[2] < 0.6 && o.stamp && abs(z - h * 0.5) < 1.6 && abs(x - cx) < w * 0.25 ? { m: "redP" } : null) });
    if (!o.open) { S.cyl(cx, cy, w * 0.16, h, h + 1.6, mat, { part: "neck" }); S.torus(cx, cy, h + 0.4, w * 0.17, 0.25, "z", "strawB", { part: "tie" }); S.ell(cx, cy, h + 2.4, w * 0.22, d * 0.22, 1, mat, { part: "ear" }); }
  }
  def("hh_sack_grain", { label: "Grain sack (tied, stencilled)", mount: "floor", solid: true, w: 12, d: 9, h: 14, states: ["full", "slumped"], tags: ["sack", "grain", "feed", "burlap", "barn", "pantry"], regionMap: { burlap: "fabric", redP: "detail", strawB: "detail2" }, palettes: { "flour sack white": { fabric: "#f2ead8" }, "blue stamp": { detail: "#5a78a8" } } }, (S, st) => {
    if (st === "slumped") O.turned(S, "y", [0, -4.5, 0], 0.35, () => sack(S, 0, -4.5, 11, 8, 10, "burlap", { stamp: true })); else sack(S, 0, -4.5, 11, 8, 13, "burlap", { stamp: true });
  });
  def("hh_sack_potato", { label: "Potato sack (open, rolled down)", mount: "floor", solid: true, w: 12, d: 10, h: 11, states: ["full", "half"], tags: ["sack", "potatoes", "burlap", "cellar", "harvest"], regionMap: { burlap: "fabric", potato: "contents" } }, (S, st) => {
    const cy = -5, hh = st === "half" ? 7 : 10; sack(S, 0, cy, 11, 9, hh, "burlap", { open: true }); S.torus(0, cy, hh, 5.6, 0.8, "z", "burlap", { R2: 4.6, part: "roll" });
    for (let i = 0; i < 6; i++) { const a = i * 1.1; O.fruit(S, cos(a) * 2.4 * (i % 2), cy + sin(a) * 1.8 * (i % 2), hh + 1 + (i % 3) * 0.5, 1.6, 1.3, 1.1, "potato", { stem: false, part: "pot" + i, speck: "brown" }); }
  });
  def("hh_sacks_pile", { label: "Pile of sacks", mount: "floor", solid: true, w: 24, d: 14, h: 14, tags: ["sacks", "pile", "grain", "barn", "store", "burlap"], regionMap: { burlap: "fabric", redP: "detail", strawB: "detail2" }, palettes: { "flour sacks": { fabric: "#f2ead8" } } }, (S) => {
    O.turned(S, "y", [-6, -7, 0], 1.45, () => sack(S, -6, -7, 9, 7, 12, "burlap", { stamp: true, part: "s1" }));
    O.turned(S, "y", [6, -7, 0], -1.45, () => sack(S, 6, -7, 9, 7, 12, "burlap", { part: "s2" }));
    sack(S, 0, -8, 9, 7, 13, "burlap", { stamp: true, part: "s3" });
  });
  def("hh_oil_can", { label: "Lamp-oil can (kerosene)", mount: "floor", w: 8, d: 8, h: 12, states: ["closed", "pouring"], tags: ["kerosene", "lamp oil", "coal oil", "can", "spout", "lamps"], regionMap: { oilCan: "paint", tinW: "metal", woodB: "wood" }, palettes: { "green": { paint: "#5a7a4c" }, "plain tin": { paint: "#cdd5de" } } }, (S, st) => {
    const cy = -4, f = () => {
      S.cyl(0, cy, 3.4, 0, 8.6, "oilCan", { part: "can", tex: (x, y, z, n) => (n[2] < 0.7 && abs(z - 4.4) < 0.9 && abs(x) < 2.4 ? { m: "paperW" } : n[2] < 0.7 && (abs(z - 0.6) < 0.4 || abs(z - 8.2) < 0.4) ? { m: "tinW" } : null) }); S.cyl(0, cy, 3.4, 8.6, 9.6, "tinW", { part: "top", prof: (t) => 1 - t * 0.3 });
      S.rod([1.6, cy, 9], [4.6, cy, 12.2], 0.45, "tinW", { part: "spout", r1: 0.3 }); S.torus(0, cy, 11, 2.2, 0.3, "x", "tinW", { part: "handle" }); S.cyl(-1.6, cy, 0.7, 9.4, 10.4, "woodB", { part: "cap" });
    };
    if (st === "pouring") { O.turned(S, "y", [3, cy, 0], 0.7, f); S.bill(7, cy, 2, 1, 6, (u, v) => (u === 0 ? (v % 2 ? "#e8d8a0" : "#d0b870") : null), { glow: false, bias: 4 }); } else f();
  });

  if (root.document) O.register(L, "3d");
  V.LibHousehold = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
