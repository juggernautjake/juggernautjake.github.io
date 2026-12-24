// Asset wave W3, family 2: the BATHROOM (tools/map-editor/CATALOGUE.md B.0 "Bathroom (the whole set)", B.4 "Washroom", C.5
// water and steam). What the home library already has (art3d/furn-home3d.js: tub_clawfoot, hip_bath, washtub, toilet_pullchain,
// commode_chair, washstand_pitcher, towel_rail, mirror_wall, chamber_pot) and the W2 batches (ps_wash_set, ps_soap_dish,
// wd_mirror_oval) stay as they are; this file adds what's MISSING and the VARIANTS the catalogue asks for:
//   tubs: a parametric clawfoot (length, claw / ball / plinth feet; empty, filled, steaming: 3 frames), the slipper tub, the
//   copper tub on its cradles; the hip bath and the tin washtub with steam (and the washtub on wash day: a washboard and
//   the laundry), reusing the home library's models (meta.variantOf);
//   toilets: the close-coupled closet (town, 1890s; idle / flushing, 3 frames), a box commode (night stool), the privy seat
//   (a two-holer for the outhouse later), an enamel chamber pot and a slop jar;
//   washstands: marble-top (any width; bare / set / full), a corner washstand; a shaving stand with its tilting mirror;
//   towels: a wall towel bar (any width; empty / one / two towels), a towel horse (any width; empty / towels);
//   a folding bath screen (2–4 panels; open / folded), a medicine cabinet (closed / open), a hot-water can (cold / steaming)
//   and an oak water bucket (empty / full).
// 8 rotations, free scale, recolour by region with presets, both styles (art2d/lib-bath2d.js). Scale: house-interior.md §2
// (a tub ~46 long, its rim ~19; a seat ~12; Pip 30); period §14 (cast iron and white enamel, brass, nickel, oak, marble,
// ironstone, graniteware, tin, copper; water by bucket, the one pull-chain closet).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome;
  if (!F || !K || !FH || !FH.PIECES.tub_clawfoot) { console.warn("lib-bath3d: needs art3d/lib-famkit3d.js and art3d/furn-home3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, round, min, max, PI, hypot, atan2 } = Math, { Box, Cyl, Fn } = K.shapes, L = "bath", TAU = PI * 2;
  const smax = (a, b, k) => (k > 0 ? (a + b + sqrt((a - b) * (a - b) + k * k)) / 2 : max(a, b));
  const sstep = (a, b, t) => { const x = F.clamp((t - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const STEAM = ["steaming", "steaming1", "steaming2"], STEAMANIM = { steaming: { frames: STEAM, fps: 5 } };
  const REG = { paintGreen: "paint", paintCream: "paint", paintBlue: "paint", enamel: "ceramic", china: "ceramic", brass: "metal", nickel: "metal", iron: "metal", copper: "metal", tin: "metal", galv: "metal", water: "contents",
    oak: "wood", walnut: "wood", pine: "wood", marble: "stone", mirror: "glass", linen: "linen", red: "fabric", cobalt: "detail", butter: "contents", gw: "ceramic", calico: "fabric", wicker: "wood2", maple: "wood" };
  const def = (name, meta, build) => F.def(L, name, Object.assign({ cat: "Washroom", set: "bathroom" }, meta, { regionMap: Object.assign({}, REG, meta.regionMap || {}), tags: ["bathroom", "washroom"].concat(meta.tags || []) }), build);
  const { front, top, panel } = F;
  const wet = (st) => st !== "empty" && st !== "idle" && st !== "closed" && st !== "bare" && st !== "cold";
  const steamy = (st) => /^steaming/.test(st);
  const fr = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };
  const suds = (x, y) => { const n = K.hash(floor(x / 2), floor(y / 1.5)); return n > 0.9 ? "#ffffff" : n > 0.84 ? { m: "water", a: 0.3 } : null; };

  // ------------------------------------------------------------------------------------------------ TUBS
  // the clawfoot (parametric): a roll-rim cast-iron tub, white enamel inside, painted out; feet claw (brass), ball or a plinth
  const TUBST = ["empty", "filled"].concat(STEAM);
  def("ba_tub_clawfoot", { label: "Clawfoot tub (any length; claw, ball or plinth feet)", h: 19, params: { w: { def: 46, min: 38, max: 58, step: 2 }, feet: { def: "claw", of: ["claw", "ball", "plinth"] }, taps: { def: "end", of: ["end", "side", "none"] } },
    footOf: () => ({ d: 22 }), states: TUBST, anim: STEAMANIM, interact: { label: "Take a bath" }, tags: ["tub", "bathtub", "clawfoot", "bath", "roll rim"],
    palettes: { "sage": { paint: "#80b0a0" }, "white": { paint: "#f2f4f8" }, "black and gold": { paint: "#3a3036", metal: "#f2c14a" }, "oxblood": { paint: "#843e32" }, "nickel feet": { metal: "#c8d0dc" } },
    extra: { variantOf: "tub_clawfoot", use: { bath: true, fill: "by bucket" } } }, (S, st, C, P) => {
    const cy = -11, rx = P.w / 2 - 1, ry = 10.5, z0 = P.feet === "plinth" ? 3 : 4, z1 = 19;
    const shp = (x, y, z, sh) => { const t = F.clamp((z - z0) / (z1 - z0), 0, 1), s = 0.86 + 0.14 * sqrt(t), e = sqrt(((x) / (rx * s - sh)) ** 4 + ((y - cy) / (ry * s - sh)) ** 4) ** 0.5; return (e - 1) * (ry * s - sh); };
    const outer = (x, y, z, k) => smax(shp(x, y, z, 0), smax(z0 - z, z - z1, k * 0.9), k * 0.9), inner = (x, y, z, k) => smax(shp(x, y, z, 1.6), z0 + 2.5 - z, k * 0.9);
    S.fn([-rx - 1, cy - ry - 1, z0, rx + 1, cy + ry + 1, z1 + 1], (x, y, z, k) => smax(outer(x, y, z, k), -inner(x, y, z, k), k * 0.6), "paintGreen", { part: "tub", tex: (x, y, z) => (inner(x, y, z, 0) < 0.9 || z > z1 - 1.2 ? { m: "enamel", a: z > z1 - 1.2 ? 0.25 : 0 } : null) });
    S.torus(0, cy, z1 - 0.2, rx - 0.6, 1.4, "z", "enamel", { R2: ry - 0.6, part: "tub", noCast: true });
    if (wet(st)) S.fn([-rx, cy - ry, z0, rx, cy + ry, z1 - 3], (x, y, z) => smax(inner(x, y, z, 0) - 0.4, z - (z1 - 3.5), 0), "water", { part: "water", flat: true, a: 0.62, tex: suds });
    const fx = rx - 7;
    if (P.feet === "plinth") S.fn([-rx, cy - ry, 0, rx, cy + ry, z0 + 1], (x, y, z) => smax(shp(x, y, z0 + 0.5, 2.2), smax(-z, z - z0 - 0.5, 0), 0), "paintGreen", { part: "plinth", a: 0.35 });
    else for (const sx of [-1, 1]) for (const fy of [cy - 6, cy + 6]) {
      const x = sx * fx;
      if (P.feet === "ball") { S.ell(x, fy, 2.2, 2.2, 2.2, 2.2, "brass", { part: "foot" + sx + fy }); S.rod([x, fy, 3], [x * 0.95, fy, 5.5], 1.2, "brass", { part: "foot" + sx + fy }); }
      else { S.ell(x, fy, 2.6, 2, 2, 2.4, "brass", { part: "foot" + sx + fy }); S.rod([x, fy, 2.5], [x * 0.93, fy + (fy - cy) * -0.2, 5.5], 1.3, "brass", { part: "foot" + sx + fy }); for (const t of [-1, 0, 1]) S.ell(x + t * 1.1, fy + 1.6 * Math.sign(fy - cy) * 0 + 1.4, 0.8, 0.5, 0.9, 0.6, "brass", { part: "foot" + sx + fy, d: 2 }); }
    }
    if (P.taps !== "none") {
      const tx = P.taps === "end" ? -rx + 1 : 0, ty = P.taps === "end" ? cy : cy - ry + 1.2;
      for (const d of [-2.2, 2.2]) { const ax = P.taps === "end" ? tx : tx + d, ay = P.taps === "end" ? ty + d : ty; S.rod([ax, ay, z1], [ax, ay, z1 + 4.4], 0.75, "nickel", { part: "tap" + d, d: 2 }); S.ell(ax, ay, z1 + 4.8, 1.3, 1.3, 0.7, "china", { part: "tap" + d, d: 2 }); }
      if (P.taps === "end") S.rod([tx, ty, z1 + 3.4], [tx + 3, ty, z1 + 2.6], 0.75, "nickel", { part: "spout", d: 2 }); else S.rod([tx, ty, z1 + 3.4], [tx, ty + 3, z1 + 2.6], 0.75, "nickel", { part: "spout", d: 2 });
    }
    if (steamy(st)) K.steam(S, -rx / 3, cy, z1 + 0.5, fr(st), 4), K.steam(S, rx / 3, cy - 2, z1 + 0.5, fr(st) + 1, 3);
  });

  // the slipper tub: one end swept up high to lean back on (the other low), enamel inside, painted out, on four brass feet
  def("ba_tub_slipper", { label: "Slipper tub", w: 44, d: 22, h: 26, states: TUBST, anim: STEAMANIM, interact: { label: "Take a bath" }, tags: ["tub", "slipper tub", "bath"],
    palettes: { "cream": { paint: "#efe0bc" }, "navy": { paint: "#4e5e8c" }, "copper": { paint: "#e08a4a" } }, extra: { use: { bath: true } } }, (S, st) => {
    const cy = -11, rx = 21, ry = 10, z0 = 4;
    const topZ = (x) => 18 + 9 * sstep(rx * 0.25, rx * 0.95, x);
    const shp = (x, y, z, sh) => { const t = F.clamp((z - z0) / 14, 0, 1), s = 0.84 + 0.16 * sqrt(t), e = sqrt((x / (rx * s - sh)) ** 4 + ((y - cy) / (ry * s - sh)) ** 4) ** 0.5; return (e - 1) * (ry * s - sh); };
    const outer = (x, y, z, k) => smax(shp(x, y, z, 0), smax(z0 - z, z - topZ(x), k * 0.9), k * 0.9), inner = (x, y, z) => smax(shp(x, y, z, 1.5), z0 + 2.4 - z, 0);
    S.fn([-rx - 1, cy - ry - 1, z0, rx + 1, cy + ry + 1, 28], (x, y, z, k) => smax(outer(x, y, z, k), -inner(x, y, z), k * 0.6), "paintCream", { part: "tub", tex: (x, y, z) => (inner(x, y, z) < 0.9 ? { m: "enamel" } : z > topZ(x) - 1.1 ? { m: "brass", a: 0.1 } : null) });
    if (wet(st)) S.fn([-rx, cy - ry, z0, rx, cy + ry, 16], (x, y, z) => smax(inner(x, y, z) - 0.4, z - 15.5, 0), "water", { part: "water", flat: true, a: 0.62, tex: suds });
    for (const sx of [-1, 1]) for (const fy of [cy - 5.5, cy + 5.5]) { S.ell(sx * 14, fy, 2.4, 1.8, 1.8, 2.2, "brass", { part: "f" + sx + fy }); S.rod([sx * 14, fy, 2.4], [sx * 13, fy, 5], 1.2, "brass", { part: "f" + sx + fy }); }
    if (steamy(st)) K.steam(S, -4, cy, 18.5, fr(st), 4);
  });

  // the copper tub: a hammered copper oval with a rolled rim, two drop handles, standing on two oak cradles
  def("ba_tub_copper", { label: "Copper tub (on cradles)", w: 40, d: 22, h: 16, states: TUBST, anim: STEAMANIM, interact: { label: "Take a bath" }, tags: ["tub", "copper", "bath", "hammered"],
    palettes: { "bright": { metal: "#ffc08a" }, "verdigris": { metal: "#7ab4a0" }, "tin": { metal: "#c2ccd6" } }, regionMap: { copper: "metal", brass: "metal2", oak: "wood" }, extra: { use: { bath: true } } }, (S, st) => {
    const cy = -11, rx = 19, ry = 10;
    K.vessel(S, 0, cy, rx, 3, 15, "copper", { ry, t: 1, f: 1, prof: (t) => 0.82 + 0.18 * sin(t * PI / 2), part: "tub", inA: -0.32, gloss: 0.22, tex: (x, y, z) => (K.hash(floor(x * 0.9), floor(z * 0.9 + y * 0.3)) > 0.86 ? -0.2 : null) });
    S.torus(0, cy, 15, rx - 0.4, 1, "z", "copper", { R2: ry - 0.4, part: "tub" });
    for (const s of [-1, 1]) S.torus(s * (rx + 0.6), cy, 12, 1.8, 0.5, "x", "brass", { part: "h" + s, d: 2, R2: 1.6 });
    for (const x of [-10, 10]) { S.box(x - 1.5, x + 1.5, cy - ry + 1, cy + ry - 1, 0, 3.4, "oak", { part: "cr" + x, grain: "y", cut: [Cyl(x, cy, 30, 9.6, -1, 10)] }); S.box(x - 1.5, x + 1.5, cy - ry + 1, cy + ry - 1, 0, 1.4, "oak", { part: "cr" + x, grain: "y" }); }
    if (wet(st)) S.cyl(0, cy, rx - 2, 4, 12, "water", { ry: ry - 2, part: "water", flat: true, a: 0.6, tex: suds });
    if (steamy(st)) K.steam(S, 0, cy, 15.5, fr(st), 4);
  });

  // the hip bath and the tin washtub with steam: the home library's models (meta.variantOf), the steam over them; the
  // washtub's wash day: the washboard standing in the suds, a shirt over the rim
  def("ba_hip_bath", { label: "Hip bath (tin) with steam", w: 22, d: 24, h: 19, states: TUBST, anim: STEAMANIM, interact: { label: "Take a bath" }, tags: ["hip bath", "sitz bath", "tin bath"],
    palettes: { "red": { paint: "#b05a46" }, "blue": { paint: "#7e98c4" } }, extra: { variantOf: "hip_bath" } }, (S, st, C) => {
    FH.PIECES.hip_bath.build(S, steamy(st) ? "filled" : st, C);
    if (steamy(st)) K.steam(S, 0, -12, 10, fr(st), 3);
  });
  def("ba_washtub", { label: "Tin washtub (steam, wash day)", w: 22, d: 22, h: 12, states: ["empty", "filled"].concat(STEAM, ["washday"]), anim: STEAMANIM, interact: { label: "Wash" }, tags: ["washtub", "laundry", "washboard", "wash day"],
    palettes: { "copper boiler": { metal: "#e08a4a" }, "zinc": { metal: "#dce2e6" } }, extra: { variantOf: "washtub" } }, (S, st, C) => {
    FH.PIECES.washtub.build(S, st === "empty" ? "empty" : "filled", C);
    if (steamy(st)) K.steam(S, 0, -11, 9.5, fr(st), 3);
    if (st === "washday") {
      S.add(S.turned(Box(-4, 4, -13, -12.2, 3, 19), "x", [0, -12.6, 3], -0.25), "pine", { part: "board", grain: "z" });
      S.add(S.turned(Box(-3.2, 3.2, -12.3, -11.8, 6, 15), "x", [0, -12.6, 3], -0.25), "tin", { part: "ribs", tex: (x, y, z) => (floor(z * 1.4) % 2 ? -0.3 : 0.2) });
      S.fn([-10, -8, 6, 10, -3, 10.5], (x, y, z) => max(abs(y + 5.5 + sin(x * 0.7) * 0.6) - 1.4, abs(x) - 9.5, abs(z - 8.5 + (abs(x) > 6 ? (abs(x) - 6) * 0.6 : 0)) - 1.6), "linen", { part: "shirt", tex: (x, y, z) => (floor(x * 0.8) % 3 === 0 ? { m: "calico", a: 0.1 } : null) });
      for (let i = 0; i < 6; i++) S.ell(-6 + i * 2.4, -9 + (i % 2) * 2, 8.8, 0.9, 0.9, 0.7, "milk", { part: "b" + i, d: 2 });
    }
  });

  // ------------------------------------------------------------------------------------------------ CLOSETS AND POTS
  // the close-coupled closet (town, 1890s): a china pedestal bowl with its low tank right behind, oak seat and lid, a nickel
  // push lever; flushing (3 frames): the lever down, the water swirling
  def("ba_toilet_close", { label: "Close-coupled closet (town)", w: 16, d: 18, h: 26, states: ["idle", "flushing", "flushing1", "flushing2"], against: "wall", anim: { flushing: { frames: ["flushing", "flushing1", "flushing2"], fps: 6 } },
    interact: { label: "Flush" }, seat: { S: { x: 0, y: -6, z: 13 } }, tags: ["toilet", "closet", "water closet", "close-coupled", "town"], palettes: { "walnut seat": { wood: "#84502e" }, "blue transfer": { ceramic: "#c8dcf4" } }, extra: { variantOf: "toilet_pullchain" } }, (S, st, C) => {
    const fl = st !== "idle", f = C.frame || 0, cy = -7;
    S.cyl(0, cy + 0.5, 4.2, 0, 8.5, "china", { ry: 3.6, prof: (t) => (t < 0.45 ? 0.82 + 0.06 * t : 0.85 + (t - 0.45) * 0.62), part: "bowl", tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - 4) < 2 && sin(x * 2.2) > 0.6 ? { m: "cobalt", d: 2 } : null) });
    S.vessel(0, cy, 6.2, 8, 12, "china", { ry: 6.8, t: 1.1, prof: (t) => 0.86 + 0.14 * t, part: "bowl" });
    S.cyl(0, cy, 4.6, 8.5, 10.2, "water", { ry: 5.2, flat: true, a: 0.6, part: "water", tex: (x, y) => { if (!fl) return null; const a = atan2(y - cy, x) + f * 1.3, r = hypot(x, y - cy); return sin(a * 3 + r * 1.2) > 0.4 ? "#ffffff" : null; } });
    S.torus(0, cy, 12.3, 5.6, 1.15, "z", "oak", { R2: 6.4, part: "seat", grain: "x" });
    S.ell(0, -14.4, 18, 5.6, 0.9, 5.8, "oak", { part: "lid", grain: "z" });
    // the tank (china), its lid, the lever
    S.box(-7, 7, -18, -13.6, 12, 22.5, "china", { part: "tank", r: 0.8, tex: (x, y, z, n) => (front(n) && abs(z - 20.5) < 0.5 ? { m: "cobalt" } : null) });
    S.box(-7.6, 7.6, -18.4, -13.2, 22.5, 23.8, "china", { part: "tank", r: 0.5 });
    const lz = fl ? 18.2 : 20;
    S.rod([5.5, -13.4, 20], [8.6, -12.6, lz], 0.45, "nickel", { part: "lever", d: 3 }); S.ell(8.8, -12.6, lz, 0.7, 0.7, 0.7, "nickel", { part: "lever", d: 3 });
  });
  // the box commode (a night stool): a lidded pine box with a hinged seat lid; open: the lid up, the pot inside
  def("ba_commode_box", { label: "Box commode (night stool)", w: 16, d: 16, h: 12, states: ["closed", "open"], interact: { label: "Lift the lid" }, seat: { S: { x: 0, y: -7, z: 11.4 } }, tags: ["commode", "night stool", "close stool", "box"],
    palettes: { "grained": { wood: "#8a5a30" }, "painted grey": { wood: "#a29ea8" } }, extra: { variantOf: "commode_chair" } }, (S, st) => {
    const R = "pine";
    S.box(-7.5, 7.5, -15.5, -0.5, 0, 10.4, R, { part: "box", grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, -6, 6, 1.6, 9) : abs(n[0]) > 0.6 ? (z < 1.2 ? -0.2 : null) : null) });
    for (const sx of [-1, 1]) S.box(sx * 7.5 - 0.6, sx * 7.5 + 0.6, -11, -5, 7, 8, "brass", { part: "h" + sx, d: 2 });
    if (st === "open") { S.box(-7.5, 7.5, -15.5, -0.5, 10.4, 11.2, R, { part: "seat", grain: "x", cut: [Cyl(0, -8, 4, 4.6, 9, 13)] }); S.cyl(0, -8, 3.8, 6, 10.4, "china", { ry: 4.4, part: "pot" }); S.box(-7.5, 7.5, -16.6, -15.4, 10.4, 25, R, { part: "lid", grain: "z" }); }
    else S.box(-7.8, 7.8, -15.8, -0.2, 10.4, 11.8, R, { part: "lid", grain: "x", tex: (x, y, z, n) => (top(n) && abs(y + 14.6) < 0.5 ? -0.3 : null) });
  });
  // the privy seat: a plank bench with two holes (a big one and a little one for Pip) and their lids; open: the lids up
  def("ba_privy_seat", { label: "Privy seat (two-holer)", w: 34, d: 16, h: 13, states: ["closed", "open"], against: "wall", interact: { label: "Use the privy" }, tags: ["privy", "outhouse", "two-holer", "bench"],
    palettes: { "weathered": { wood: "#9a8a78" }, "whitewashed": { wood: "#efe0bc" } }, extra: { outdoors: "the outhouse set (later)" } }, (S, st) => {
    const R = "pine", holes = [[-7, 4.2, 3.6], [8.5, 3.2, 2.6]];
    S.box(-17, 17, -16, -0.6, 0, 11, R, { part: "front", grain: "x", tex: (x, y, z, n) => (front(n) && abs(((z % 3.6) + 3.6) % 3.6 - 0.4) < 0.5 ? -0.3 : null) });
    S.box(-17.4, 17.4, -16, 0.4, 11, 12.4, R, { part: "seat", grain: "x", cut: holes.map(([x, rx, ry]) => Cyl(x, -8, rx, ry, 8, 14)), tex: (x, y, z, n) => (top(n) && holes.some(([hx, rx, ry]) => abs(hypot((x - hx) / rx, (y + 8) / ry) - 1) < 0.25) ? -0.32 : null) });
    for (const [x, rx, ry] of holes) S.cyl(x, -8, rx, 8, 10.4, "night", { ry, part: "pit" + x, a: 0.1 });
    for (const [x, rx, ry] of holes) {
      if (st === "open") S.box(x - rx - 0.6, x + rx + 0.6, -15.6, -14.6, 12.4, 12.4 + ry * 2 + 1.4, "oak", { part: "lid" + x, grain: "z" });
      else S.cyl(x, -8, rx + 0.8, 12.4, 13.6, "oak", { ry: ry + 0.8, part: "lid" + x, grain: "x", tex: (xx, yy, zz, n) => (hypot((xx - x) / (rx + 0.8), (yy + 8) / (ry + 0.8)) > 0.8 ? -0.35 : null) }), S.box(x - 0.6, x + 0.6, -4.6, -2.8, 13.6, 14.4, "oak", { part: "lid" + x });
    }
    S.box(-17.4, 17.4, -16.6, -15.8, 0, 22, R, { part: "back", grain: "x" });
  });
  // the chamber pot in graniteware or white enamel (the home library's is ironstone): lidded / open
  def("ba_chamber_enamel", { label: "Chamber pot (enamel)", w: 12, d: 10, h: 7, states: ["lidded", "open"], tags: ["chamber pot", "enamel", "graniteware", "potty"], palettes: { "white and blue": { ceramic: "#f2f4f8" }, "grey granite": { ceramic: "#a29ea8" } },
    params: { ware: { def: "graniteware", of: ["graniteware", "white"] } }, extra: { variantOf: "chamber_pot" } }, (S, st, C, P) => {
    const m = P.ware === "white" ? "enamel" : "gw", sp = P.ware === "white" ? null : (x, y, z) => (K.hash(floor(x * 2), floor(z * 2 + y)) > 0.86 ? "#ffffff" : null);
    S.vessel(0, -5, 4.4, 0, 5.4, m, { t: 0.8, prof: (t) => (t < 0.15 ? 0.78 + t * 1.4 : 1 - (t - 0.15) * 0.08), part: "pot", tex: P.ware === "white" ? (x, y, z) => (z > 4.8 ? { m: "cobalt" } : null) : sp });
    S.torus(0, -5, 5.4, 4.3, 0.6, "z", P.ware === "white" ? "cobalt" : m, { part: "pot" });
    S.torus(4.9, -5, 3.2, 1.4, 0.55, "y", m, { R2: 1.7, part: "handle" });
    if (st === "lidded") { S.ell(0, -5, 5.6, 4.2, 4.2, 1.4, m, { part: "lid", tex: sp }); S.ell(0, -5, 7.1, 1, 1, 0.8, m, { part: "knob", d: 2 }); }
  });
  // the slop jar: a tall white-enamel pail with a lid and a wire bail with a wooden grip (the washstand's waste water)
  def("ba_slop_jar", { label: "Slop jar (enamel, lidded)", w: 12, d: 12, h: 15, states: ["lidded", "open"], tags: ["slop jar", "slop pail", "enamel", "washstand"], palettes: { "graniteware": { ceramic: "#5a80c0" }, "cream and green": { ceramic: "#efe0bc", detail: "#5a8a7c" } }, regionMap: { cobalt: "detail" } }, (S, st) => {
    K.vessel(S, 0, -6, 4.8, 0, 11.5, "enamel", { t: 0.6, prof: (t) => (t < 0.5 ? 0.82 + t * 0.36 : 1 - (t - 0.5) * 0.25), part: "jar", gloss: 0.2, tex: (x, y, z) => (abs(z - 10.6) < 0.5 || abs(z - 1) < 0.5 ? { m: "cobalt" } : null) });
    S.torus(0, -6, 7.2, 5.4, 0.35, "y", "iron", { R2: 6, part: "bail", clip: [Box(-7, 7, -9, -3, 9, 20)] }); S.cylX(-6, 13.2, 0.7, -1.6, 1.6, "walnut", { part: "grip" });
    if (st === "lidded") { S.ell(0, -6, 11.6, 3.9, 3.9, 1.3, "enamel", { part: "lid", tex: (x, y, z) => (z < 11.9 ? { m: "cobalt" } : null) }); S.ell(0, -6, 12.9, 0.9, 0.9, 0.7, "walnut", { part: "knob", d: 2 }); }
  });

  // ------------------------------------------------------------------------------------------------ WASHSTANDS
  // a basin and pitcher (ironstone, rose sprigs) standing on a top at z
  function basinSet(S, x, y, z, full) {
    K.vessel(S, x, y, 6, z, z + 2.8, "china", { ry: 4.8, t: 0.8, prof: (t) => 0.72 + 0.28 * t, part: "basin", tex: (xx, yy, zz) => (zz > z + 2.2 ? { m: "cobalt", a: 0.1 } : null) });
    if (full) S.cyl(x, y, 4.6, z + 0.8, z + 2.1, "water", { ry: 3.6, flat: true, a: 0.6, part: "water" });
    S.cyl(x, y, 3.2, z, z + 11, "china", { prof: (t) => (t < 0.55 ? 0.78 + 0.32 * sin(t / 0.55 * PI * 0.75) : t < 0.86 ? 1 - (t - 0.55) * 1.3 : 0.6 + (t - 0.86) * 2.6), part: "pitcher", tex: (xx, yy, zz, n) => { if (abs(zz - z - 3.6) < 0.5 || zz > z + 10.4) return { m: "cobalt" }; if (n[1] > 0.5 && hypot(xx - x, zz - z - 6.4) < 1.1) return { c: "#e2707a", d: 3 }; return null; } });
    S.rod([x - 2.4, y, z + 10.4], [x - 4.2, y + 0.4, z + 11.4], 0.75, "china", { part: "pitcher" }); S.torus(x + 2.9, y, z + 6, 1.7, 0.55, "y", "china", { R2: 2.8, part: "handle" });
  }
  // the marble-top washstand (any width): an oak stand with a drawer over two doors, a marble top and shaped splash with a
  // little shelf, towel bars at the ends; set: the basin and pitcher, a soap dish; full: water in the basin
  def("ba_washstand_marble", { label: "Washstand, marble top", h: 30, params: { w: { def: 28, min: 20, max: 44, step: 2 } }, footOf: () => ({ d: 14 }), states: ["bare", "set", "full"], against: "wall", interact: { label: "Wash your face" },
    surfaceOf: () => 19.6, tags: ["washstand", "marble", "basin", "pitcher", "bedroom"], palettes: { "walnut": { wood: "#84502e" }, "cherry": { wood: "#aa5a3e" }, "grey marble": { stone: "#a29ea8" }, "pink marble": { stone: "#e6c4c0" } } }, (S, st, C, P) => {
    const hw = P.w / 2, R = "oak";
    S.box(-hw + 1, hw - 1, -13, -0.8, 1.6, 18.2, R, { part: "case", grain: "z" });
    for (const x of [-hw + 1, hw - 2.6]) for (const y of [-13, -2.4]) S.box(x, x + 1.6, y, y + 1.6, 0, 1.6, R, { part: "case" });
    const dw = (P.w - 3.4) / 2;
    for (const [i, x0] of [[0, -hw + 1.6], [1, 0.2]]) { S.box(x0, x0 + dw, -0.8, -0.2, 2.6, 12.6, R, { part: "door" + i, grain: "z", tex: (x, y, z, n) => (front(n) ? (min(x - x0, x0 + dw - x, z - 2.6, 12.6 - z) < 0.5 ? -0.5 : panel(x, z, x0 + 1.4, x0 + dw - 1.4, 4, 11.2, false)) : null) }); S.ell(i ? x0 + 1.4 : x0 + dw - 1.4, -0.1, 7.6, 0.7, 0.6, 0.7, "brass", { part: "k" + i, d: 3 }); }
    S.box(-hw + 1.6, hw - 1.6, -0.8, -0.2, 13.4, 17.4, R, { part: "drawer", grain: "x", tex: (x, y, z, n) => (front(n) && min(x + hw - 1.6, hw - 1.6 - x, z - 13.4, 17.4 - z) < 0.5 ? -0.5 : null) });
    for (const x of [-hw / 2, hw / 2]) S.box(x - 1.5, x + 1.5, -0.4, 0.2, 15, 15.9, "brass", { part: "pull" + x, d: 3 });
    const vein = (u, v) => (abs(sin(u * 0.3 + v * 0.8 + sin(v * 0.4) * 2)) < 0.16 ? -0.42 : abs(sin(u * 0.55 - v * 0.35 + 2)) < 0.07 ? -0.3 : null);
    S.box(-hw, hw, -14, 0.2, 18.2, 19.6, "marble", { part: "top", r: 0.4, tex: (x, y, z, n) => (front(n) ? -0.12 : vein(x, y)) });
    S.fn([-hw, -14, 19.6, hw, -12.6, 30], (x, y, z) => max(Box(-hw, hw, -14, -12.6, 19.6, 30).g(x, y, z, 0), (z - 19.6) - (7 + 2.6 * (1 - (x / hw) ** 2))), "marble", { part: "splash", tex: (x, y, z, n) => (n[1] > 0.4 ? (z < 20.6 ? -0.45 : vein(x, z)) : null) });
    S.box(-hw + 3, hw - 3, -14, -11.4, 25.4, 26.2, "marble", { part: "shelf" });
    for (const s of [-1, 1]) { S.rod([s * hw, -10.5, 15.5], [s * (hw + 1.6), -10.5, 15.5], 0.5, R, { part: "tb" + s }); S.rod([s * hw, -3, 15.5], [s * (hw + 1.6), -3, 15.5], 0.5, R, { part: "tb" + s }); S.rod([s * (hw + 1.6), -10.8, 15.5], [s * (hw + 1.6), -2.7, 15.5], 0.6, R, { part: "tb" + s }); }
    S.box(hw + 1, hw + 2.2, -9.6, -3.6, 7, 16.2, "linen", { part: "towel", flat: true, tex: (x, y, z) => (abs(z - 9) < 0.6 ? { m: "red" } : null) });
    if (st !== "bare") { basinSet(S, -1.5, -6.8, 19.6, st === "full"); S.box(hw - 6, hw - 2.6, -9.5, -7.5, 19.6, 20.6, "butter", { part: "soap", r: 0.3, d: 2 }); S.cyl(-hw + 5, -12.8, 1, 26.2, 28.6, "glass", { part: "bottle", tex: (x, y, z) => (z < 27.6 ? { m: "brown" } : null) }); }
  });
  // the corner washstand: a triangular stand whose right angle goes into a room's corner (turn it SE for the back-left corner,
  // SW for the back-right): the long front edge faces the room; the top cut for a basin, a shelf below, a curved splash
  // up the two back edges, three turned legs
  def("ba_washstand_corner", { label: "Corner washstand (turn SE / SW into a corner)", w: 26, d: 14, h: 24, states: ["bare", "set"], against: "wall", interact: { label: "Wash your face" }, tags: ["washstand", "corner", "basin", "bedroom"],
    palettes: { "pine": { wood: "#d4a670" }, "mahogany": { wood: "#9a4a32" } }, extra: { corner: { rots: ["SE", "SW"], note: "the right angle at the back goes into the corner" } } }, (S, st) => {
    const R = "walnut", A = 13;   // the legs run from (±A, 0) to the corner (0, −A)
    const tri = (inset) => (x, y) => max(y + inset, (-A + abs(x) + inset * 1.42) - y);
    const slab = (z0, z1, inset, cut) => S.fn([-A, -A, z0, A, 0, z1], (x, y, z) => max(tri(inset)(x, y), z0 - z, z - z1), R, { part: "slab" + z0, grain: "x", cut, tex: (x, y, z, n) => (n[1] > 0.5 && z0 > 10 ? -0.1 : null) });
    slab(17, 18.4, 0, [Cyl(0, -5.4, 4.2, 3.2, 15, 20)]); slab(5, 6, 1.2);
    for (const [x, y] of [[-A + 2.2, -0.9], [A - 2.2, -0.9], [0, -A + 1.8]]) S.cyl(x, y, 0.85, 0, 17, R, { part: "leg" + x, prof: (t) => (abs(t - 0.3) < 0.04 || abs(t - 0.75) < 0.04 ? 1.4 : 1) });
    for (const s of [-1, 1]) S.fn([s < 0 ? -A : -0.6, -A - 0.6, 18.4, s < 0 ? 0.6 : A, 0, 26], (x, y, z) => max(abs(y + A - s * x) / 1.414 - 0.6, s * x - A, -s * x - 0.4, 18.4 - z, z - 18.4 - (7 - 5 * abs(x) / A)), R, { part: "splash" + s, grain: "z" });
    if (st === "set") { K.vessel(S, 0, -5.4, 5, 15, 19.4, "china", { ry: 4, t: 0.7, prof: (t) => 0.7 + 0.3 * t, part: "basin", tex: (x, y, z) => (z > 18.8 ? { m: "cobalt" } : null) }); S.cyl(-4, -4, 2.2, 6, 13, "china", { part: "pitcher", prof: (t) => (t < 0.6 ? 0.85 + 0.15 * sin(t * 5) : 1 - (t - 0.6)), tex: (x, y, z) => (abs(z - 8) < 0.5 ? { m: "cobalt" } : null) }); }
  });
  // the shaving stand: a turned walnut column on three feet, a small box with a drawer, the round mirror on a swivel
  def("ba_shaving_stand", { label: "Shaving stand (tilting mirror)", w: 14, d: 14, h: 44, states: ["default", "tilted"], interact: { label: "Look in the mirror" }, tags: ["shaving stand", "mirror", "GrandPip", "gentleman"],
    palettes: { "oak": { wood: "#b47c46" }, "ebonised": { wood: "#443c4a" } } }, (S, st) => {
    const R = "walnut", cy = -7;
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + PI / 2; S.rod([0, cy, 4], [cos(a) * 6, cy + sin(a) * 6, 0.6], 0.8, R, { part: "foot" + i, r1: 0.6 }); }
    S.cyl(0, cy, 1, 3.5, 30, R, { part: "col", prof: (t) => (abs(t - 0.1) < 0.04 || abs(t - 0.6) < 0.03 || abs(t - 0.95) < 0.04 ? 1.6 : 1) });
    S.box(-4, 4, cy - 3, cy + 3, 30, 33.4, R, { part: "box", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - 31.7) < 1.1 && abs(x) < 3 ? (abs(x) < 0.5 ? { m: "brass" } : 0.1) : null) });
    for (const s of [-1, 1]) S.rod([s * 3.4, cy, 33.4], [s * 3.4, cy, 39], 0.45, R, { part: "yoke" + s });
    const tilt = st === "tilted" ? -0.35 : 0, mz = 39;
    S.add(S.turned(K.shapes.Torus(0, cy, mz, 3.2, 3.6, 0.6, "y"), "x", [0, cy, mz], tilt), R, { part: "frame" });
    S.add(S.turned(K.shapes.Ell(0, cy, mz, 3, 0.3, 3.4), "x", [0, cy, mz], tilt), "mirror", { part: "glass", flat: true, a: 0.6, tex: (x, y, z) => (abs(x + (z - mz) * 0.6 + 1) < 0.6 ? "#ffffff" : null) });
  });

  // ------------------------------------------------------------------------------------------------ TOWELS
  // the wall towel bar (any width): two turned brackets, a bar; one towel or two (huck towels with red bands)
  def("ba_towel_bar", { label: "Towel bar (wall)", wall: true, z: 24, h: 12, params: { w: { def: 20, min: 12, max: 40, step: 2 } }, footOf: () => ({ d: 4 }), states: ["empty", "towel", "two towels"], tags: ["towel bar", "towel", "wall"],
    palettes: { "brass": { wood: "#f2c14a" }, "walnut": { wood: "#84502e" }, "blue bands": { fabric: "#4a6aa8" } }, regionMap: { red: "fabric", linen: "linen" } }, (S, st, C, P) => {
    const hw = P.w / 2, R = "oak", z = 10;
    for (const s of [-1, 1]) { S.cyl(s * (hw - 1), -3.6, 1, z - 1.2, z + 1.2, R, { ry: 0.5, part: "plate" + s }); S.rod([s * (hw - 1), -3.6, z], [s * (hw - 1), -1.6, z], 0.5, R, { part: "br" + s }); }
    S.cylX(-1.6, z, 0.55, -hw + 0.4, hw - 0.4, R, { part: "bar" });
    const towel = (x0, x1, i) => { S.box(x0, x1, -2.6, -1.8, 0.5, z + 0.6, "linen", { part: "t" + i, flat: true, tex: (x, y, zz) => ((floor(x) + floor(zz)) % 2 === 0 ? -0.06 : null) }); for (const [b0, b1] of [[1.8, 3], [3.4, 4.2]]) S.box(x0, x1, -2.75, -2.5, b0, b1, "red", { part: "band" + i, flat: true }); S.box(x0, x1, -1.4, -0.6, 4, z + 0.6, "linen", { part: "tb" + i, flat: true, a: 0.35 }); };   // (the bands: a material of their own, so "blue bands" finds them)
    if (st === "towel") towel(-hw * 0.55, hw * 0.55, 0);
    if (st === "two towels") { towel(-hw + 1.6, -0.6, 0); towel(0.6, hw - 1.6, 1); }
  });
  // the towel horse (any width): the home library's design, sized; empty / towels
  def("ba_towel_horse", { label: "Towel horse (any width)", h: 25, params: { w: { def: 22, min: 14, max: 40, step: 2 } }, footOf: () => ({ d: 6 }), states: ["towels", "empty"], tags: ["towel horse", "towel rail", "clothes horse"],
    palettes: { "pine": { wood: "#d4a670" }, "white paint": { wood: "#efe0bc" } }, regionMap: { red: "fabric", linen: "linen" }, extra: { variantOf: "towel_rail" } }, (S, st, C, P) => {
    const R = "oak", hx = P.w / 2 - 1;
    for (const x of [-hx, hx]) { S.box(x - 0.9, x + 0.9, -6, 0, 0, 1.4, R, { part: "foot" + x, grain: "y" }); S.cyl(x, -3, 0.9, 1.4, 24, R, { prof: (t) => (abs(t - 0.5) < 0.05 || abs(t - 0.9) < 0.04 ? 1.5 : 1), part: "post" + x }); S.ell(x, -3, 24.6, 1.3, 1.3, 1.3, R, { part: "post" + x, d: 2 }); }
    S.cylX(-3, 22, 0.7, -hx, hx, R, { part: "rail1", grain: "x" }); S.cylX(-3, 13, 0.7, -hx, hx, R, { part: "rail2", grain: "x" });
    if (st === "towels") {
      S.box(-hx + 2, hx * 0.3, -4.4, -1.6, 9, 22.8, "linen", { part: "towel", flat: true, r: 0.5, tex: (x, y, z) => (abs(z - 11.5) < 0.6 || abs(z - 13) < 0.4 ? { m: "cobalt" } : (floor(x) + floor(z)) % 2 === 0 ? -0.08 : null) });
      S.box(hx * 0.35, hx - 2, -4, -2, 5, 13.8, "linen", { part: "cloth", flat: true, r: 0.4, tex: (x, y, z) => ((floor(x / 1.5) + floor(z / 1.5)) % 2 ? { m: "red" } : null) });
    }
  });

  // ------------------------------------------------------------------------------------------------ SCREEN, CABINET, CANS
  // the folding bath screen (2–4 panels of calico in walnut frames on little feet): open (zig-zag) / folded (flat, stacked)
  def("ba_bath_screen", { label: "Folding bath screen", h: 32, params: { panels: { def: 3, of: [2, 3, 4] } }, footOf: (P) => ({ w: P.panels * 11 + 2, d: 8 }), states: ["open", "folded"], tags: ["screen", "folding screen", "privacy", "bath"],
    palettes: { "toile": { fabric: "#e0b4a4" }, "green damask": { fabric: "#6e9e80" }, "plain linen": { fabric: "#f2e8d4" } }, regionMap: { calico: "fabric", walnut: "wood" } }, (S, st, C, P) => {
    const n = P.panels, pw = 12, W = n * 11 + 2, folded = st === "folded";
    const pts = [];
    if (folded) for (let i = 0; i <= n; i++) pts.push([-pw / 2 + (i % 2 ? pw : 0), -4 + i * 0.9]);
    else for (let i = 0; i <= n; i++) pts.push([-W / 2 + 1 + i * (W - 2) / n, i % 2 ? -1.2 : -6.8]);
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], Ln = hypot(dx, dy) || 1, ux = dx / Ln, uy = dy / Ln, part = "p" + i;
      S.fn([min(a[0], b[0]) - 1, min(a[1], b[1]) - 1, 2, max(a[0], b[0]) + 1, max(a[1], b[1]) + 1, 31], (x, y, z) => { const t = (x - a[0]) * ux + (y - a[1]) * uy, d = abs((x - a[0]) * -uy + (y - a[1]) * ux); return max(d - 0.4, -t + 0.5, t - Ln + 0.5, 3 - z, z - 30); }, "calico", { part, flat: true, a: 0.5,
        tex: (x, y, z) => { const t = (x - a[0]) * ux + (y - a[1]) * uy, s = ((floor(t / 2) + floor(z / 2)) % 2), sp = K.hash(floor(t / 1.5) + i * 9, floor(z / 1.5)) > 0.8; return sp ? { m: "calico", a: -0.3 } : s ? 0.06 : null; } });
      for (const p of [a, b]) { S.rod([p[0], p[1], 0], [p[0], p[1], 31.4], 0.6, "walnut", { part: part + "s" }); S.ell(p[0], p[1], 32, 0.8, 0.8, 0.8, "walnut", { part: part + "s", d: 2 }); }
      S.rod([a[0], a[1], 30.6], [b[0], b[1], 30.6], 0.5, "walnut", { part: part + "r" }); S.rod([a[0], a[1], 2.6], [b[0], b[1], 2.6], 0.5, "walnut", { part: part + "r" });
    }
  });
  // the medicine cabinet (wall): a walnut box with a mirrored door; open: brown bottles, a tin, a jar of salve
  def("ba_medicine_cabinet", { label: "Medicine cabinet (mirrored)", wall: true, z: 32, h: 17, w: 14, d: 5, states: ["closed", "open"], interact: { label: "Open the cabinet" }, tags: ["medicine cabinet", "mirror", "bottles", "wall"],
    palettes: { "oak": { wood: "#b47c46" }, "white paint": { wood: "#efe0bc" } }, extra: { container: { title: "Medicine cabinet", slots: 8, cols: 4 } } }, (S, st) => {
    const open = st === "open", R = "walnut";
    S.box(-7, 7, -5, -0.8, 0, 15, R, { part: "box", grain: "z", cut: [Box(-6, 6, -4.2, 0, 1, 14)] });
    S.box(-6, 6, -4.4, -1.4, 7, 7.6, R, { part: "shelf" });
    const items = [[-4, 1, 1.1, 4, "brown"], [-1.4, 1, 0.9, 3, "cobalt"], [1.4, 1, 1.2, 3.4, "brown"], [4, 1, 1, 2.6, "tin"], [-3.6, 7.6, 1, 3.6, "glass"], [0, 7.6, 1.4, 2, "tin"], [3.6, 7.6, 0.9, 4, "brown"]];
    items.forEach(([x, z, r, h, m], i) => { S.cyl(x, -2.8, r, z, z + h, m, { part: "it" + i, tex: (xx, yy, zz) => (m !== "tin" && abs(zz - z - h * 0.45) < 0.6 ? { m: "paper" } : null) }); if (m !== "tin") S.cyl(x, -2.8, r * 0.5, z + h, z + h + 0.8, "cream", { part: "it" + i }); });
    const door = Box(-7, 7, -0.8, -0.1, 0, 15), dz = open ? S.turned(door, "z", [-7, -0.5, 0], 1.75) : door;
    S.add(dz, R, { part: "door", grain: "z", tex: (x, y, z, n) => (!open && front(n) ? (abs(x) < 5.6 && z > 1.4 && z < 13.6 ? { m: "mirror", a: abs(x + (z - 7) * 0.5 + 1.5) < 0.6 ? 0.4 : 0.05 } : null) : null) });
    if (!open) S.ell(6, -0.1, 7.5, 0.6, 0.5, 0.6, "brass", { part: "knob", d: 3 });
    S.box(-7.6, 7.6, -5.2, 0.4, 15, 16.4, R, { part: "crown", grain: "x" });
  });
  // the hot-water can (bath can): a tapered tin can painted with a band, a spout, a hinged lid and a handle; steaming
  def("ba_water_can", { label: "Hot-water can (bath can)", w: 10, d: 10, h: 14, states: ["cold"].concat(STEAM), anim: STEAMANIM, tags: ["water can", "bath can", "hot water", "tin"],
    palettes: { "red": { paint: "#b05a46" }, "cream": { paint: "#efe0bc" }, "plain tin": { paint: "#c2ccd6" } }, regionMap: { paintBlue: "paint", mustard: "detail" } }, (S, st) => {
    S.cyl(0, -5, 3.6, 0, 11, "paintBlue", { prof: (t) => 1 - t * 0.25, part: "can", tex: (x, y, z) => (abs(z - 7) < 0.6 ? { m: "mustard" } : abs(z - 0.6) < 0.6 ? { m: "tin" } : null) });
    S.cyl(0, -5, 2.6, 11, 12.6, "tin", { part: "lid" }); S.ell(0, -5, 12.8, 0.8, 0.8, 0.6, "tin", { part: "lid", d: 2 });
    S.rod([-3, -5, 3], [-6.4, -5, 11.4], 0.75, "paintBlue", { part: "spout", r1: 0.55 });
    S.torus(1, -5, 13.6, 2.6, 0.45, "y", "iron", { R2: 2.2, part: "handle", clip: [Box(-4, 5, -7, -3, 12.8, 17)] });
    if (steamy(st)) K.steam(S, -6.4, -5, 12, fr(st), 3);
  });
  // the water bucket: an oak-staved bucket with two iron hoops and a rope bail; full: water and a tin dipper
  def("ba_bucket", { label: "Water bucket (oak, rope bail)", w: 12, d: 12, h: 11, states: ["empty", "full"], tags: ["bucket", "pail", "water", "well"], palettes: { "cedar": { wood: "#c87c56" }, "painted green": { wood: "#5a8a7c" } }, regionMap: { oak: "wood", flax: "fabric" } }, (S, st) => {
    K.vessel(S, 0, -6, 4.8, 0, 9, "oak", { t: 0.8, f: 1, prof: (t) => 0.84 + 0.16 * t, part: "pail", inA: -0.35, tex: (x, y, z) => (abs(z - 1.6) < 0.6 || abs(z - 7.4) < 0.6 ? { m: "iron" } : sin(atan2(y + 6, x) * 11) > 0.9 ? -0.3 : null) });
    for (const s of [-1, 1]) S.rod([s * 4.6, -6, 8.4], [s * 5.4, -6, 9.4], 0.6, "oak", { part: "ear" + s });
    S.torus(0, -6, 9.4, 5.3, 0.45, "y", "flax", { R2: 4.4, part: "bail", clip: [Box(-7, 7, -9, -3, 9.4, 20)], tex: (x, y, z) => (floor(z * 2 + x) % 2 ? -0.2 : null) });
    if (st === "full") { S.cyl(0, -6, 4, 6, 8.2, "water", { part: "water", flat: true, a: 0.55 }); S.rod([1, -6, 8], [5.6, -3.6, 11], 0.4, "tin", { part: "dip", d: 2 }); S.ell(0.4, -6.4, 8.6, 1.6, 1.6, 0.8, "tin", { part: "dip" }); }
  });

  if (root.document) F.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
