// Asset gaps, CATALOGUE B.4 "Tables", "Chairs", "Settees, couches, benches" and "Hall and misc." (2026-10-05): more farmhouse
// furniture beside the seating and tables library (art3d/furn-seating3d.js): a ROUND PEDESTAL table, a DROP-LEAF table
// (leaves up / down), a GATELEG table (open / folded), a TRESTLE table, the long HARVEST table, a TEA table with its tray
// top, a tilt-top CANDLE STAND, a PLANT STAND with a fern, a SAWBUCK table; the SLAT-BACK chair, a CAPTAIN'S chair, a
// three-legged MILKING STOOL, an armless SEWING ROCKER (it rocks: 4 frames), a WICKER chair; a DAYBED (made / slept on), a
// DEACON'S BENCH, the high-back SETTLE by the hearth, a WINDOW SEAT with a storage lid (shut / open), a HALL BENCH with a lift
// lid, a HAT STAND, a CANE RACK and a BOOT JACK with its scraper. Models on the home library's voxel engine through the wave
// kit (art3d/lib-kit3d.js): 8 rotations, free scale, recolour by region with presets (woods, paints, fabrics), states, seats
// (meta.seat, turned with the piece), surfaces, both styles (registered here).
// Scale (tools/house-interior.md §2): Pip ≈ 30, a chair seat 10, a table top 16. Period (§14): an 1890s prairie farmhouse.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit;
  if (!K) { console.warn("lib-parlour3d: needs art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "parlour";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome, I = V.Interior;
  const addPal = (o) => { for (const [k, r] of Object.entries(o)) if (r && !P[k]) P[k] = r; };
  addPal({
    cherryW: ["#d08060", "#aa5a3e", "#7e3e2a", "#52241a"], mapleW: ["#f6dcae", "#e2be86", "#bc965e", "#86683c"], milkPaint: ["#a8bede", "#7e98c4", "#5a729e", "#3c4e74"],
    barnPaint: ["#d8806a", "#b05a46", "#843e32", "#55241e"], rush: ["#e8d290", "#c8ae64", "#9e8442", "#6c5a2a"], wickerW: ["#f6dd92", "#e2c070", "#c09a52", "#8f6f3c"],
    cushionRed: ["#e88a8a", "#c45a5a", "#943e42", "#62262c"], cushionGreen: ["#a8c88a", "#7ea062", "#5a7a46", "#3c5430"], ticking: ["#f2eee4", "#dcd4c4", "#b4aa98", "#847a6a"],
    fernG: FH.PAL3.fern, terracottaP: FH.PAL3.terracotta, quiltRed: ["#ec8c84", "#d46a64", "#a84a4a", "#743234"], quiltBlue: ["#a4bcec", "#7a9ad8", "#5470b0", "#3a4e80"],
    quiltCream: ["#fff8e6", "#f2e4c4", "#d6c49e", "#a8946e"], ironBlk: ["#77737f", "#4e4a56", "#36323e", "#221e2a"],
  });
  for (const [k, r] of Object.entries(P)) if (r && !FH.PAL3[k]) FH.PAL3[k] = r;
  const WOOD = { "oak": { wood: "#b47c46" }, "walnut": { wood: "#84502e" }, "cherry": { wood: "#aa5a3e" }, "pine": { wood: "#d4a670" }, "painted blue": { wood: "#7e98c4" }, "painted red": { wood: "#b05a46" } };
  const def = (name, meta, build) => K.def(L, name, Object.assign({ cat: "Furniture", set: "parlour", mount: "floor", solid: true, palettes: WOOD }, meta), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;
  const H = K.hash;
  // a turned leg (a lathe: a block at the top, a vase, a ring, a taper to a small foot)
  const turnedLeg = (S, x, y, z0, z1, r, m, part) => S.cyl(x, y, r, z0, z1, m, { part, prof: (t) => (t > 0.82 ? 1.25 : t > 0.7 ? 0.9 : t > 0.55 ? 1.1 + 0.15 * sin((t - 0.55) / 0.15 * PI) : t > 0.1 ? 0.75 + 0.25 * t : 0.8), grain: "z" });
  const round = (S, cy, r, z0, z1, m, part, o = {}) => S.cyl(0, cy, r, z0, z1, m, Object.assign({ part, ry: o.ry ?? r, tex: (x, y, z, n) => (top(n) && hypot(x, (y - cy) * r / (o.ry ?? r)) > r - 0.8 ? 0.18 : null) }, o));

  // ================================================================================================= TABLES
  // a round pedestal table: a round top on a turned pillar and three splayed feet (seats four)
  def("tb_pedestal_round", { label: "Round pedestal table", w: 28, d: 28, h: 17, surface: { z: 16.4 }, tags: ["table", "round", "pedestal", "dining", "kitchen"], regionMap: { oak: "wood" } }, (S) => {
    const cy = -14;
    round(S, cy, 13.6, 15, 16.4, "oak", "top", { grain: "x" });
    S.cyl(0, cy, 1.8, 3, 15, "oak", { part: "pillar", prof: (t) => (t < 0.2 ? 1.5 - t * 2 : t > 0.85 ? 1.3 : 1 + 0.25 * sin((t - 0.2) / 0.65 * PI)) });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; S.fn([-9, cy - 9, 0, 9, cy + 9, 4.4], (x, y, z) => { const u = (x * cos(a) + (y - cy) * sin(a)), v = (-x * sin(a) + (y - cy) * cos(a)); return max(max(abs(v) - 0.9, max(-u, u - 9)), max(-z, z - (4.2 - u * 0.4))); }, "oak", { part: "foot" + i }); }
  });
  // the drop-leaf table: a narrow fixed top, two leaves hinged at its sides — down (hanging) / up (a full oval)
  def("tb_drop_leaf", { label: "Drop-leaf table", w: 34, d: 18, states: ["down", "up"], h: 17, surface: { z: 16.4 }, tags: ["table", "drop-leaf", "dining", "kitchen", "folding", "leaves"], regionMap: { cherryW: "wood" } }, (S, st) => {
    const cy = -9, up = st === "up";
    S.box(-8, 8, cy - 8.6, cy + 8.6, 15, 16.4, "cherryW", { part: "top", grain: "x" });
    S.box(-7, 7, cy - 7.6, cy + 7.6, 12.6, 15, "cherryW", { part: "apron", grain: "x" });
    for (const x of [-6.4, 6.4]) for (const y of [cy - 7, cy + 7]) turnedLeg(S, x, y, 0, 15, 0.9, "cherryW", "leg" + x + y);
    for (const s of [-1, 1]) {
      if (up) S.fn([s < 0 ? -17 : 8, cy - 8.6, 15, s < 0 ? -8 : 17, cy + 8.6, 16.4], (x, y, z) => max(max(-(s * x) + 8, hypot((s * x - 8) / 9, (y - cy) / 8.6) - 1), max(15 - z, z - 16.4)), "cherryW", { part: "leaf" + s, grain: "x" });
      else S.add(S.turned(Box(s < 0 ? -8.6 : 8, s < 0 ? -8 : 8.6, cy - 8, cy + 8, 7, 16), "y", [s * 8.3, cy, 16], 0), "cherryW", { part: "leaf" + s, grain: "z" });
    }
  });
  // a gateleg table: an oval top on turned legs, the gates swung out under the leaves (open) / folded flat (a narrow table)
  def("tb_gateleg", { label: "Gateleg table", w: 30, d: 20, states: ["open", "folded"], h: 17, surface: { z: 16.4 }, tags: ["table", "gateleg", "folding", "oval", "dining"], regionMap: { oak: "wood" } }, (S, st) => {
    const cy = -10, open = st === "open";
    if (open) S.cyl(0, cy, 15, 15, 16.4, "oak", { ry: 10, part: "top", grain: "x" }); else S.box(-5, 5, cy - 10, cy + 10, 15, 16.4, "oak", { part: "top", grain: "y" });
    for (const y of [cy - 8, cy + 8]) { turnedLeg(S, -4, y, 0, 15, 0.8, "oak", "leg" + y); turnedLeg(S, 4, y, 0, 15, 0.8, "oak", "legb" + y); S.box(-4, 4, y - 0.5, y + 0.5, 1.4, 2.4, "oak", { part: "stretch" + y }); }
    for (const s of [-1, 1]) { const gx = open ? s * 11 : s * 4.6; turnedLeg(S, gx, cy, 0, 15, 0.7, "oak", "gate" + s); S.box(min(gx, s * 4), max(gx, s * 4), cy - 0.4, cy + 0.4, 13, 14, "oak", { part: "gatebar" + s }); S.box(min(gx, s * 4), max(gx, s * 4), cy - 0.4, cy + 0.4, 1.6, 2.4, "oak", { part: "gatebar2" + s }); }
  });
  // a trestle table: a plank top on two trestles (an H of feet, posts and a stretcher with wedged tenons) and a bench's worth
  // of length
  def("tb_trestle", { label: "Trestle table", w: 44, d: 18, h: 17, surface: { z: 16.4 }, params: { w: { def: 44, min: 28, max: 80, step: 2 } }, tags: ["table", "trestle", "kitchen", "harvest", "long", "plank"], regionMap: { pineW: "wood" },
    palettes: Object.assign({ "scrubbed": { wood: "#ecc894" } }, WOOD) }, (S) => {
    const w = CUR.w || 44, hw = w / 2, cy = -9;
    S.box(-hw, hw, cy - 9, cy + 9, 15, 16.6, "pineW", { part: "top", grain: "x", tex: (x, y, z, n) => (top(n) && (abs(y - cy - 3) < 0.25 || abs(y - cy + 3) < 0.25) ? -0.25 : null) });
    for (const s of [-1, 1]) { const x = s * (hw - 6); S.box(x - 1, x + 1, cy - 7.6, cy + 7.6, 0, 1.8, "pineW", { part: "foot" + s }); S.box(x - 1, x + 1, cy - 1.4, cy + 1.4, 1.8, 15, "pineW", { part: "post" + s, grain: "z" }); S.box(x - 1, x + 1, cy - 7, cy + 7, 13.4, 15, "pineW", { part: "cleat" + s }); }
    S.box(-hw + 5, hw - 5, cy - 0.8, cy + 0.8, 6, 8.4, "pineW", { part: "stretcher", grain: "x" });
  });
  // the harvest table: extra long (ten seats), a breadboard-ended top, square tapered legs, a drawer at each end
  def("tb_harvest", { label: "Harvest table (long)", w: 64, d: 20, h: 17, surface: { z: 16.4 }, params: { w: { def: 64, min: 40, max: 120, step: 4 } }, tags: ["table", "harvest", "long", "dining", "threshers' supper", "ten seats"], regionMap: { pineW: "wood", barnPaint: "paint", brass: "metal" },
    palettes: { "painted red base": { paint: "#b05a46" }, "painted green base": { paint: "#80b0a0" }, "all pine": { paint: "#d4a670" } } }, (S) => {
    const w = CUR.w || 64, hw = w / 2, cy = -10;
    S.box(-hw, hw, cy - 10, cy + 10, 15, 16.6, "pineW", { part: "top", grain: "x", tex: (x, y, z, n) => (top(n) && (abs(abs(x) - (hw - 3)) < 0.25) ? -0.3 : null) });
    S.box(-hw + 2, hw - 2, cy - 8, cy + 8, 12.4, 15, "barnPaint", { part: "apron", tex: (x, y, z, n) => (abs(n[0]) > 0.5 && abs(z - 13.7) < 0.9 && abs(y - cy) < 4 ? (abs(y - cy) < 0.6 && abs(z - 13.7) < 0.5 ? { m: "brass", d: 3 } : -0.12) : null) });
    const n = w > 70 ? 3 : 2;
    for (let i = 0; i < n; i++) { const x = -hw + 3 + i * (w - 6) / (n - 1); for (const y of [cy - 7.4, cy + 7.4]) S.fn([x - 1.2, y - 1.2, 0, x + 1.2, y + 1.2, 12.4], (px, py, pz) => { const r = 0.6 + pz * 0.045; return max(max(abs(px - x) - r, abs(py - y) - r), max(-pz, pz - 12.4)); }, "barnPaint", { part: "leg" + i + y }); }
  });
  // the tea table: a small rectangular table with a raised tray rim, cabriole legs, a lower shelf; a tea tray on it (set)
  def("tb_tea", { label: "Tea table (with a tray rim)", w: 18, d: 12, states: ["set", "bare"], h: 15, surface: { z: 14 }, tags: ["tea table", "tea", "parlour", "tray", "cabriole"], regionMap: { cherryW: "wood", china: "ceramic", cobalt: "detail", silver: "metal" } }, (S, st) => {
    const cy = -6;
    S.box(-9, 9, cy - 6, cy + 6, 12.8, 13.6, "cherryW", { part: "top", grain: "x" }); S.box(-9, 9, cy - 6, cy + 6, 13.6, 14.6, "cherryW", { part: "rim", cut: [Box(-8.3, 8.3, cy - 5.3, cy + 5.3, 13.2, 15)] });
    for (const x of [-7.6, 7.6]) for (const y of [cy - 4.6, cy + 4.6]) S.fn([x - 1.4, y - 1.4, 0, x + 1.4, y + 1.4, 12.8], (px, py, pz) => { const t = pz / 12.8, off = sin(t * PI) * 0.8 * (x > 0 ? 1 : -1), r = 0.55 + 0.3 * (t > 0.85 ? 1 : 0); return max(hypot(px - x + off, py - y) - r, max(-pz, pz - 12.8)); }, "cherryW", { part: "leg" + x + y });
    S.box(-7.4, 7.4, cy - 4.4, cy + 4.4, 3, 3.8, "cherryW", { part: "shelf" });
    if (st === "set") { K.vessel(S, -3, cy, 2, 13.6, 17, "china", { t: 0.4, part: "pot", gloss: 0.2, tex: (x, y, z) => (abs(z - 15) < 0.35 ? { m: "cobalt", d: 2 } : null) }); S.rod([-1, cy, 15.4], [0.8, cy + 1, 16.6], 0.4, "china", { part: "spout" }); for (const x of [2.6, 5.6]) { S.cyl(x, cy + 1, 1.6, 13.6, 14, "china", { part: "saucer" + x }); K.vessel(S, x, cy + 1, 1, 14, 15.4, "china", { t: 0.3, part: "cup" + x }); } }
  });
  for (const k of ["china", "cobalt", "silver"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the candle stand: a tilt-top stand on a tripod (a small round top for a candle and a book); upright / tilted (top folded
  // vertical, stood by the wall)
  def("tb_candle_stand", { label: "Candle stand (tilt-top)", w: 12, d: 12, states: ["up", "tilted"], h: 20, surface: { z: 19.4 }, tags: ["candle stand", "tilt-top", "tripod", "small table", "bedside"], regionMap: { cherryW: "wood" } }, (S, st) => {
    const cy = -6;
    S.cyl(0, cy, 1, 3, 18.4, "cherryW", { part: "pillar", prof: (t) => (t < 0.25 ? 1.4 - t : t > 0.9 ? 1.4 : 0.9 + 0.2 * sin(t * 9)) });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - PI / 2; S.rod([0, cy, 4], [cos(a) * 5.4, cy + sin(a) * 5.4, 0.4], 0.6, "cherryW", { part: "leg" + i }); }
    if (st === "up") round(S, cy, 5.6, 18.4, 19.4, "cherryW", "top", { grain: "x" });
    else S.add(S.turned(K.shapes.Cyl(0, cy, 5.6, 5.6, 18.4, 19.4), "x", [0, cy - 1, 18.4], 1.5), "cherryW", { part: "top" });
  });
  // the plant stand: a tall slender stand (three turned legs, a ring shelf) with a Boston fern spilling over a clay pot
  def("tb_plant_stand", { label: "Plant stand (with a fern)", w: 12, d: 12, states: ["fern", "geranium", "empty"], h: 30, surface: { z: 18 }, tags: ["plant stand", "fern", "Boston fern", "geranium", "parlour", "window"],
    regionMap: { walnut: "wood", terracottaP: "ceramic", fernG: "leaf", geranium: "flower" }, palettes: Object.assign({ "wicker": { wood: "#e2c070" } }, WOOD) }, (S, st) => {
    const cy = -6;
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; S.rod([cos(a) * 3.6, cy + sin(a) * 3.6, 0], [cos(a) * 2.6, cy + sin(a) * 2.6, 17.6], 0.5, "walnut", { part: "leg" + i }); }
    S.cyl(0, cy, 3.6, 17.4, 18.2, "walnut", { part: "top" }); S.torus(0, cy, 6, 3.2, 0.35, "z", "walnut", { part: "ring" });
    if (st === "empty") return;
    K.vessel(S, 0, cy, 2.8, 18.2, 22, "terracottaP", { t: 0.4, part: "pot", prof: (t) => 0.8 + 0.2 * t });
    if (st === "fern") for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 2 + (i % 3); S.rod([0, cy, 21.6], [cos(a) * (r + 3), cy + sin(a) * (r + 3) * 0.8, 21 + (i % 4) - (r > 3 ? 4 : 0)], 0.7, "fernG", { part: "frond" + i, r1: 0.3, tex: (x, y, z) => (floor((x + y + z) * 2) % 2 ? 0.12 : -0.1) }); }
    else { for (let i = 0; i < 7; i++) S.ell(cos(i * 0.9) * 2, cy + sin(i * 0.9) * 1.6, 23 + (i % 3) * 0.8, 1.8, 1.5, 1, "fernG", { part: "lf" + i }); for (let i = 0; i < 3; i++) S.ell(-1 + i, cy - 0.6 + i * 0.4, 26 + (i % 2), 1.3, 1.2, 1.2, "geranium", { part: "bloom" + i, d: 2 }); }
  });
  for (const k of ["geranium"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the sawbuck table: an X-legged base (two crossed pairs) joined by a stretcher, a plank top
  def("tb_sawbuck", { label: "Sawbuck table", w: 36, d: 16, h: 17, surface: { z: 16.4 }, tags: ["table", "sawbuck", "X-base", "kitchen", "rustic"], regionMap: { pineW: "wood" } }, (S) => {
    const cy = -8;
    S.box(-18, 18, cy - 8, cy + 8, 15, 16.6, "pineW", { part: "top", grain: "x" });
    for (const x of [-12, 12]) for (const s of [-1, 1]) S.rod([x, cy - 6.6 * s, 0.6], [x, cy + 6.6 * s, 15], 0.9, "pineW", { part: "x" + x + s });
    S.box(-12, 12, cy - 0.8, cy + 0.8, 7.2, 8.8, "pineW", { part: "stretcher", grain: "x" });
  });

  // ================================================================================================= CHAIRS
  const seatAt = (z, y = -6) => ({ S: { x: 0, y, z } });
  // a slat-back chair: three curved slats, turned posts, a rush seat
  def("ch_slatback", { label: "Slat-back chair (rush seat)", w: 14, d: 13, h: 28, seat: seatAt(10), tags: ["chair", "slat-back", "rush seat", "kitchen", "dining"], regionMap: { mapleW: "wood", rush: "fabric" },
    palettes: Object.assign({ "black paint": { wood: "#3a3036" }, "splint seat": { fabric: "#ddb878" } }, WOOD) }, (S) => {
    const cy = -6.5;
    for (const x of [-6, 6]) { S.cyl(x, cy - 5.6, 0.8, 0, 28, "mapleW", { part: "rear" + x, grain: "z", prof: (t) => (t > 0.95 ? 1.3 : 1) }); S.cyl(x, cy + 5.6, 0.8, 0, 10.6, "mapleW", { part: "front" + x, grain: "z" }); }
    S.box(-6, 6, cy - 5.6, cy + 5.6, 9.2, 10.4, "rush", { part: "seat", tex: (x, y, z, n) => (top(n) ? ((floor(x * 1.4) + floor(y * 1.4)) % 2 ? 0.12 : -0.1) : null) });
    for (const z of [16, 20, 24]) S.fn([-6, cy - 6.6, z - 1, 6, cy - 4.6, z + 1.6], (x, y, zz) => max(max(abs(x) - 5.6, abs(y - (cy - 5.6) + cos(x / 6) * 0.6) - 0.4), max(z - 1 - zz, zz - z - 1.4)), "mapleW", { part: "slat" + z });
    for (const [z, y] of [[3, cy + 5.6], [5, cy]]) S.rod([-6, y, z], [6, y, z], 0.4, "mapleW", { part: "rung" + z });
  });
  // a captain's chair: a low curved back rail on spindles, a scooped plank seat, splayed legs
  def("ch_captain", { label: "Captain's chair", w: 18, d: 15, h: 20, seat: seatAt(10, -7), tags: ["chair", "captain's chair", "spindle", "pressed back", "office", "GrandPip"], regionMap: { oak: "wood" } }, (S) => {
    const cy = -7.5;
    S.cyl(0, cy, 8, 9, 10.6, "oak", { ry: 7, part: "seat", grain: "x", tex: (x, y, z, n) => (top(n) && hypot(x / 8, (y - cy) / 7) < 0.6 ? -0.1 : null) });
    for (const [x, y] of [[-6, cy - 4.6], [6, cy - 4.6], [-6, cy + 4.6], [6, cy + 4.6]]) S.rod([x * 0.8, y * 0.95 + cy * 0.05, 9], [x, y + (y > cy ? 0.8 : -0.8), 0], 0.7, "oak", { part: "leg" + x + y });
    S.torus(0, cy, 19, 7.6, 0.8, "z", "oak", { R2: 6.6, part: "rail", clip: [Box(-9, 9, cy - 8, cy + 1, 17, 21)] });
    for (let i = 0; i < 9; i++) { const a = PI + 0.25 + i * (PI - 0.5) / 8; S.rod([cos(a) * 6.8, cy + sin(a) * 5.8, 10.4], [cos(a) * 7.6, cy + sin(a) * 6.6, 19], 0.35, "oak", { part: "spindle" + i }); }
    for (const s of [-1, 1]) S.rod([s * 7.6, cy, 19], [s * 7.4, cy + 4, 17], 0.6, "oak", { part: "arm" + s });
  });
  // a three-legged milking stool (a round seat, three splayed legs)
  def("ch_milking_stool", { label: "Milking stool (three legs)", w: 10, d: 10, h: 8, seat: seatAt(7.6, -5), tags: ["stool", "milking stool", "three-legged", "barn", "dairy", "cow"], regionMap: { pineW: "wood" }, palettes: Object.assign({ "weathered": { wood: "#b4a490" } }, WOOD) }, (S) => {
    const cy = -5;
    round(S, cy, 4.6, 6.4, 7.6, "pineW", "seat", { grain: "x" });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - PI / 2; S.rod([cos(a) * 2.4, cy + sin(a) * 2.4, 6.6], [cos(a) * 4.4, cy + sin(a) * 4.4, 0], 0.6, "pineW", { part: "leg" + i }); }
  });
  // an armless sewing rocker: a low seat, a tall spindle back with a crest rail, rockers; it rocks (4 frames)
  const ROCK = ["still", "rock1", "rock2", "rock3"], RA = [0, 0.09, 0, -0.09];
  def("ch_sewing_rocker", { label: "Sewing rocker (armless)", w: 15, d: 22, states: ROCK, anim: { still: { frames: ROCK, fps: 3 } }, h: 30, seat: seatAt(9, -11), tags: ["rocker", "rocking chair", "sewing rocker", "nursing rocker", "Mom", "armless"], regionMap: { mapleW: "wood", cushionRed: "fabric" },
    palettes: Object.assign({ "green cushion": { fabric: "#7ea062" }, "black and gold": { wood: "#3a3036" } }, WOOD) }, (S, st) => {
    const cy = -11, a = RA[ROCK.indexOf(st)] || 0, R0 = S.add.bind(S);
    const T = (sh) => S.turned(sh, "x", [0, cy, 0], a), add = (sh, m, o) => R0(T(sh), m, o);
    for (const x of [-6, 6]) { add(K.shapes.Fn([x - 0.6, cy - 11, 0, x + 0.6, cy + 11, 2.4], (px, py, pz) => { const zc = 0.8 + ((py - cy) / 10) ** 2 * 1.4; return max(abs(px - x) - 0.6, max(abs(pz - zc) - 0.6, abs(py - cy) - 10.6)); }), "mapleW", { part: "rocker" + x }); for (const y of [cy - 4.6, cy + 4.6]) add(K.shapes.Rod([x, y, 1.4], [x, y, y < cy ? 30 : 9.4], 0.65), "mapleW", { part: "post" + x + y }); }
    add(Box(-6.4, 6.4, cy - 5, cy + 5, 8.2, 9.4), "mapleW", { part: "seat", grain: "x" }); add(Box(-5.6, 5.6, cy - 4.4, cy + 4.4, 9.4, 10.2), "cushionRed", { part: "cushion", r: 0.4 });
    add(Box(-6.6, 6.6, cy - 5.4, cy - 3.8, 27, 30), "mapleW", { part: "crest", grain: "x" });
    for (let i = 0; i < 5; i++) add(K.shapes.Rod([-4 + i * 2, cy - 4.6, 10], [-4 + i * 2, cy - 4.6, 27], 0.35), "mapleW", { part: "spindle" + i });
  });
  // a wicker chair: a woven barrel back, a round seat with a cushion, a skirt to the floor
  def("ch_wicker", { label: "Wicker chair", w: 18, d: 17, h: 26, seat: seatAt(10, -8), tags: ["chair", "wicker", "porch", "parlour", "rattan"], regionMap: { wickerW: "wood", cushionGreen: "fabric" },
    palettes: { "white painted": { wood: "#f2ecdc" }, "dark wicker": { wood: "#9c7240" }, "red cushion": { fabric: "#c45a5a" } } }, (S) => {
    const cy = -8.5, weave = (x, y, z) => ((floor(z * 1.6) + floor(atan2(y - cy, x) * 5)) % 2 ? 0.12 : -0.12);
    S.cyl(0, cy, 8, 0, 9.4, "wickerW", { ry: 7.4, part: "skirt", prof: (t) => 0.9 + 0.1 * t, tex: weave });
    S.cyl(0, cy, 7, 9.4, 10.6, "cushionGreen", { ry: 6.4, part: "cushion" });
    S.fn([-9, cy - 9, 9, 9, cy + 3, 26], (x, y, z) => { const r = hypot(x / 8.4, (y - cy) / 7.8); return max(max(abs(r - 0.96) * 8 - 0.8, (y - cy) - 1.6 + (z - 9) * 0.25), max(9 - z, z - (26 - abs(x) * 0.5))); }, "wickerW", { part: "back", tex: weave });
  });
  for (const k of ["cushionGreen", "cushionRed"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= SETTEES AND BENCHES
  // the daybed: a spool-turned frame with a bolster at each end, a mattress and a quilt; made / slept in (rumpled)
  def("se_daybed", { cat: "Furniture/Seating", label: "Daybed", w: 52, d: 22, states: ["made", "slept"], h: 22, seat: seatAt(10, -11), surface: { z: 10 }, tags: ["daybed", "sofa", "bed", "nap", "parlour", "spool"],
    regionMap: { mapleW: "wood", ticking: "linen", quiltRed: "quilt", quiltBlue: "quilt2", quiltCream: "linen2" }, palettes: Object.assign({ "blue quilt": { quilt: "#5470b0", quilt2: "#d46a64" } }, WOOD) }, (S, st) => {
    const cy = -11, slept = st === "slept";
    for (const s of [-1, 1]) { for (const y of [cy - 9.6, cy + 9.6]) S.cyl(s * 25, y, 1, 0, 20, "mapleW", { part: "post" + s + y, prof: (t) => 0.8 + 0.3 * abs(sin(t * PI * 6)) }); S.rod([s * 25, cy - 9.6, 18], [s * 25, cy + 9.6, 18], 0.8, "mapleW", { part: "top" + s }); for (let i = 0; i < 5; i++) S.rod([s * 25, cy - 7 + i * 3.5, 9], [s * 25, cy - 7 + i * 3.5, 18], 0.45, "mapleW", { part: "spool" + s + i }); }
    S.box(-25, 25, cy - 9.6, cy + 9.6, 5, 7, "mapleW", { part: "rail", grain: "x" });
    S.box(-24, 24, cy - 9, cy + 9, 7, 10, "ticking", { part: "mattress", r: 1 });
    S.fn([-24.4, cy - 9.6, 8, 24.4, cy + 9.8, 11.2], (x, y, z) => { const rum = slept ? sin(x * 0.4) * 0.5 + sin(y * 0.6) * 0.4 : 0; return max(max(abs(x) - 24.2, abs(y - cy) - 9.6), max(8 - z, z - (10.8 + rum))); }, "quiltCream", { part: "quilt", tex: (x, y, z, n) => (n[2] > 0.3 ? ((floor((x + 30) / 4.8) + floor((y - cy + 20) / 4.8)) % 2 ? { m: (floor((x + 30) / 4.8) % 2) ? "quiltRed" : "quiltBlue" } : null) : null) });
    for (const s of [-1, 1]) S.cylY(s * 21.6, 12.6, 2.4, cy - 8.6, cy + 8.6, "ticking", { part: "bolster" + s });
  });
  // the deacon's bench: a long spindle-backed bench with arms (a church's, now by the door)
  def("se_deacon_bench", { cat: "Furniture/Seating", label: "Deacon's bench", w: 44, d: 14, h: 26, seat: { S: { x: -10, y: -7, z: 10 } }, params: { w: { def: 44, min: 28, max: 72, step: 4 } }, tags: ["bench", "deacon's bench", "spindle", "hall", "porch", "church"], regionMap: { pineW: "wood" },
    palettes: Object.assign({ "black and gold": { wood: "#3a3036" } }, WOOD) }, (S) => {
    const w = CUR.w || 44, hw = w / 2, cy = -7;
    S.box(-hw, hw, cy - 6, cy + 6, 9, 10.6, "pineW", { part: "seat", grain: "x" });
    const nl = max(2, round2(w / 20) + 1);
    for (let i = 0; i < nl; i++) { const x = -hw + 2 + i * (w - 4) / (nl - 1); for (const y of [cy - 4.6, cy + 4.6]) S.rod([x, y, 9], [x + (i === 0 ? -1 : i === nl - 1 ? 1 : 0), y + (y > cy ? 1 : -1), 0], 0.7, "pineW", { part: "leg" + i + y }); }
    S.box(-hw, hw, cy - 6.4, cy - 4.6, 22, 24.6, "pineW", { part: "crest", grain: "x" });
    for (let x = -hw + 2; x <= hw - 2; x += 2.4) S.rod([x, cy - 5.4, 10.6], [x, cy - 5.4, 22], 0.3, "pineW", { part: "spindle" + x });
    for (const s of [-1, 1]) { S.rod([s * hw, cy + 5, 10.6], [s * hw, cy + 5, 16.4], 0.6, "pineW", { part: "armpost" + s }); S.box(s * hw - 0.9, s * hw + 0.9, cy - 5.6, cy + 6, 16, 17.2, "pineW", { part: "arm" + s }); for (let y = cy - 3; y <= cy + 3; y += 2.4) S.rod([s * hw, y, 10.6], [s * hw, y, 16], 0.28, "pineW", { part: "aspindle" + s + y }); }
  });
  const round2 = (v) => Math.round(v);
  // the high-back settle (by the hearth: its back blocks the draught): a box seat, tall boarded back, winged ends
  def("se_settle", { cat: "Furniture/Seating", label: "High-back settle (by the hearth)", w: 40, d: 16, h: 40, seat: { S: { x: -8, y: -8, z: 10 } }, tags: ["settle", "high-back", "bench", "hearth", "draught", "box seat"], regionMap: { pineW: "wood", cushionRed: "fabric" },
    palettes: Object.assign({ "green cushions": { fabric: "#7ea062" } }, WOOD) }, (S) => {
    const cy = -8;
    S.box(-20, 20, cy - 8, cy + 6, 0, 9.4, "pineW", { part: "box", grain: "x", tex: (x, y, z, n) => (front(n) && (abs(z - 4.7) < 3.6 && abs(abs(x) - 10) < 8.4) ? (min(abs(z - 4.7) - 3.6, abs(abs(x) - 10) - 8.4) > -0.7 ? -0.25 : null) : null) });
    S.box(-19, 19, cy - 6, cy + 5.6, 9.4, 10.6, "cushionRed", { part: "cushion", r: 0.5 });
    S.box(-20, 20, cy - 8, cy - 6.4, 9.4, 40, "pineW", { part: "back", grain: "z", tex: (x, y, z, n) => (front(n) && abs(((x + 40) % 6.6) - 3.3) < 0.25 ? -0.3 : null) });
    for (const s of [-1, 1]) S.fn([s * 20 - 1, cy - 8, 0, s * 20 + 1, cy + 6.4, 40], (x, y, z) => max(abs(x - s * 20) - 0.8, max(max(cy - 8 - y, y - (cy + 6.4) + max(0, z - 18) * 0.45), max(-z, z - 40))), "pineW", { part: "wing" + s, grain: "z" });
  });
  // the window seat: a built-in-looking chest seat with panelled front and a hinged lid, a cushion; shut / open (quilts inside)
  def("se_window_seat", { cat: "Furniture/Seating", label: "Window seat (storage)", w: 32, d: 14, states: ["shut", "open"], h: 12, seat: { S: { x: 0, y: -7, z: 11 } }, against: "wall", interact: { label: "Open the window seat" },
    tags: ["window seat", "storage", "bench", "cushion", "chest", "bay window"], regionMap: { pineW: "wood", cushionGreen: "fabric", quiltRed: "contents", quiltBlue: "contents2" }, palettes: Object.assign({ "painted white": { wood: "#efe0bc" }, "rose cushion": { fabric: "#e08494" } }, WOOD) }, (S, st) => {
    const cy = -7, open = st === "open";
    S.box(-16, 16, cy - 7, cy + 7, 0, 9.4, "pineW", { part: "chest", grain: "x", cut: open ? [Box(-15, 15, cy - 6, cy + 6, 1.4, 12)] : null, tex: (x, y, z, n) => (front(n) && abs(z - 5) < 3 && abs(((x + 32) % 10.6) - 5.3) < 4.4 ? (min(3 - abs(z - 5), 4.4 - abs(((x + 32) % 10.6) - 5.3)) < 0.7 ? -0.28 : 0.05) : null) });
    if (open) { S.add(S.turned(Box(-16, 16, cy - 7, cy + 7, 9.4, 10.6), "x", [0, cy - 7, 9.4], 1.45), "pineW", { part: "lid" }); for (let i = 0; i < 3; i++) S.box(-13 + i * 9, -5 + i * 9, cy - 5, cy + 5, 1.4, 6 + (i % 2), i % 2 ? "quiltBlue" : "quiltRed", { part: "q" + i, r: 0.8, tex: (x, y, z) => (floor(z * 1.4) % 2 ? -0.12 : 0.05) }); }
    else { S.box(-16, 16, cy - 7, cy + 7, 9.4, 10.4, "pineW", { part: "lid", grain: "x" }); S.box(-15.4, 15.4, cy - 6.4, cy + 6.4, 10.4, 12, "cushionGreen", { part: "cushion", r: 0.8, tex: (x) => (abs(((x + 30) % 7.7) - 3.85) < 0.3 ? -0.2 : null) }); }
  });
  // the hall bench: a bench with a lift-lid box seat for boots and mittens, arms, a low back
  def("se_hall_bench", { cat: "Furniture/Seating", label: "Hall bench (lift lid)", w: 30, d: 13, states: ["shut", "open"], h: 22, seat: { S: { x: 0, y: -6.5, z: 10 } }, interact: { label: "Open the bench" }, tags: ["hall bench", "bench", "storage", "boots", "mittens", "entry"],
    regionMap: { oak: "wood", leather: "fabric", wool: "contents" } }, (S, st) => {
    const cy = -6.5, open = st === "open";
    S.box(-15, 15, cy - 6.5, cy + 6.5, 0, 9, "oak", { part: "box", grain: "x", cut: open ? [Box(-14, 14, cy - 5.6, cy + 5.6, 1.4, 11)] : null });
    if (open) { S.add(S.turned(Box(-15, 15, cy - 6.5, cy + 5.5, 9, 10.2), "x", [0, cy - 5.5, 9], 1.4), "oak", { part: "lid" }); S.box(-10, -4, cy - 3, cy + 1, 1.4, 6, "leather", { part: "boot1", r: 0.6 }); S.box(-3, 3, cy - 3, cy + 1, 1.4, 6, "leather", { part: "boot2", r: 0.6 }); S.ell(7, cy, 4, 3, 2.4, 1.6, "wool", { part: "mittens" }); }
    else S.box(-15, 15, cy - 5.5, cy + 6.5, 9, 10.2, "oak", { part: "lid", grain: "x" });
    S.box(-15, 15, cy - 6.5, cy - 5.5, 9, 21, "oak", { part: "back", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - 15) < 3.6 && abs(x) < 12 ? -0.12 : null) });
    for (const s of [-1, 1]) S.box(s * 15 - 1, s * 15 + 1, cy - 6.5, cy + 6.5, 9, 16, "oak", { part: "arm" + s, grain: "z" });
  });
  for (const k of ["leather", "wool"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the hat stand: a turned pole on a cross foot, bentwood hooks round its top; a hat, a coat, a scarf (hung) / bare
  def("hl_hat_stand", { cat: "Furniture/Hall", label: "Hat stand", w: 14, d: 14, states: ["hung", "bare"], h: 40, tags: ["hat stand", "coat stand", "hall", "hats", "coats"], regionMap: { walnut: "wood", brass: "metal", felt: "fabric", navy: "fabric2", madder: "fabric3" } }, (S, st) => {
    const cy = -7;
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; S.rod([0, cy, 2], [cos(a) * 6.4, cy + sin(a) * 6.4, 0.4], 0.8, "walnut", { part: "foot" + i }); }
    S.cyl(0, cy, 0.9, 0, 38, "walnut", { part: "pole", prof: (t) => (t > 0.95 ? 1.6 : t < 0.08 ? 1.6 : 1 + 0.2 * abs(sin(t * PI * 5))) });
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6; S.rod([0, cy, 35], [cos(a) * 3.2, cy + sin(a) * 3.2, 36.6], 0.35, "walnut", { part: "hook" + i }); S.ell(cos(a) * 3.4, cy + sin(a) * 3.4, 36.8, 0.5, 0.5, 0.5, "brass", { part: "hookend" + i, d: 3 }); }
    if (st === "hung") { S.cylY(-3, 36, 3, cy - 0.4, cy + 2.6, "felt", { r2: 1.2, part: "hat" }); S.ell(-3, cy + 1, 38, 1.8, 1.4, 1.6, "felt", { part: "hatcrown" }); S.box(1, 4.6, cy - 1.6, cy + 1.6, 18, 36, "navy", { part: "coat", r: 1, tex: (x, y, z) => (abs(z - 30) < 0.4 ? -0.2 : null) }); S.box(-1.6, -0.4, cy + 0.4, cy + 1.2, 24, 35, "madder", { part: "scarf" }); }
  });
  for (const k of ["felt", "navy", "madder"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];
  // the cane rack: a small stand with GrandPip's walking canes and an umbrella
  def("hl_cane_rack", { cat: "Furniture/Hall", label: "Cane rack (canes, an umbrella)", w: 12, d: 8, h: 30, tags: ["cane rack", "canes", "walking stick", "umbrella", "hall", "GrandPip"], regionMap: { oak: "wood", ironBlk: "metal", walnut: "wood2", felt: "fabric" } }, (S) => {
    const cy = -4;
    S.box(-6, 6, cy - 4, cy + 4, 0, 1.4, "ironBlk", { part: "tray", cut: [Box(-5.4, 5.4, cy - 3.4, cy + 3.4, 0.6, 2)] });
    for (const s of [-1, 1]) S.rod([s * 5.4, cy, 0], [s * 5.4, cy, 18], 0.5, "oak", { part: "post" + s }); S.box(-6, 6, cy - 1, cy + 1, 16, 17.4, "oak", { part: "rail", cut: [K.shapes.Fn([-5, cy - 2, 15, 5, cy + 2, 18], (x, y) => abs(((x + 10) % 3) - 1.5) - 0.8)] });
    for (const [x, lean, m] of [[-3, 0.1, "walnut"], [0, -0.06, "oak"], [3, 0.12, "walnut"]]) { S.add(S.turned(K.shapes.Rod([x, cy, 0.8], [x, cy, 26], 0.45), "y", [x, cy, 0.8], lean), m, { part: "cane" + x }); S.torus(x + sin(lean) * 26 + 1, cy, 26.6, 1.2, 0.4, "y", m, { part: "crook" + x, clip: [Box(x - 1, x + 4, cy - 2, cy + 2, 26.4, 29)] }); }
    S.add(S.turned(K.shapes.Cyl(1.4, cy + 1.6, 1.2, 1.2, 1, 20, (t) => 0.3 + 0.7 * sin(t * PI * 0.9)), "y", [1.4, cy, 1], -0.08), "felt", { part: "umbrella" });
  });
  // the boot jack (a forked board) and the boot scraper (an iron blade on a stone block): by the door
  def("hl_boot_jack", { cat: "Furniture/Hall", label: "Boot jack and scraper", w: 18, d: 10, h: 6, solid: false, tags: ["boot jack", "boot scraper", "boots", "mud", "door", "porch"], regionMap: { oak: "wood", ironBlk: "metal", fieldStone: "stone" } }, (S) => {
    const cy = -5;
    S.add(S.turned(K.shapes.Fn([-9, cy - 2, 0, 2, cy + 2, 1], (x, y, z) => max(max(abs(y - cy) - 1.8, max(-9 - x, x - 1)), max(max(-z, z - 1), -(hypot(x + 8, (y - cy) * 1.3) - 1.6) * (x < -6 ? 1 : -1) * 0 - 0 + (x < -6 && abs(y - cy) < 0.7 ? 1 : -1)))), "x", [0, cy, 0], -0.12), "oak", { part: "jack" });
    S.box(-2, 0, cy - 1.6, cy + 1.6, 0, 2.6, "oak", { part: "cleat" });
    S.box(3, 9, cy - 3, cy + 3, 0, 2.6, "fieldStone", { part: "block" }); S.box(3.4, 8.6, cy - 0.3, cy + 0.3, 2.6, 5.6, "ironBlk", { part: "blade" }); for (const x of [3.4, 8.2]) S.box(x, x + 0.4, cy - 0.3, cy + 0.3, 2.6, 6, "ironBlk", { part: "upright" + x });
  });
  for (const k of ["fieldStone", "mortar"]) if (!FH.PAL3[k] && P[k]) FH.PAL3[k] = P[k];

  // ================================================================================================= REGISTER (both styles)
  let CUR = {};
  const SIZED = { tb_trestle: { w: { def: 44, min: 28, max: 80, step: 2 } }, tb_harvest: { w: { def: 64, min: 40, max: 120, step: 4 } }, se_deacon_bench: { w: { def: 44, min: 28, max: 72, step: 4 } } };
  for (const [name, prm] of Object.entries(SIZED)) { const pc = FH.PIECES[name]; if (pc) { pc.params = prm; pc.remake = () => pc.build; } }
  function register(style) {
    if (!K.register(L, style)) return false;
    for (const [name, prm] of Object.entries(SIZED)) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) continue;
      const p0 = e.painter, m = Object.assign(e.meta, { params: prm, caps: Object.assign({}, e.meta.caps, { params: true }) });
      I.register(style, name, (st, sty, rot, po) => { const was = CUR; CUR = Object.assign({ w: prm.w.def }, po && po.params); try { return p0(st, sty, rot, po); } finally { CUR = was; } }, m);
    }
    return true;
  }
  if (root.document) { register("3d"); if (!register("2d")) { let n = 0; const t = setInterval(() => { if (register("2d") || ++n > 400) clearInterval(t); }, 50); } }
  V.LibParlour = { names: () => K.LIBS[L] };
})(typeof window !== "undefined" ? window : globalThis);
