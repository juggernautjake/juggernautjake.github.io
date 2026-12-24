// Asset wave W3, family 5: PIANOS AND INSTRUMENTS (tools/map-editor/CATALOGUE.md B.0 "Pianos and instruments", B.4 "Music",
// C.3 mechanisms). The big library's pianos (piano_upright, piano_spinet, piano_grand, organ_pump: closed / open / music)
// stay as they are; this family adds their VARIANTS and the "being played" state the catalogue asks for, and the small
// instruments:
//   keyboards: an upright piano in three cases (Eastlake oak with incised panels, carved walnut with fretwork and candle
//   sconces, plain painted) and any width; the square grand (a rosewood box on four turned legs); the melodeon (a small reed
//   organ on a lyre stand); the parlour (cottage) organ with its high mirrored top, stops and treadles. States closed, open,
//   music (the sheet music on the desk), playing (3 frames: keys going down, the music up).
//   instruments: a fiddle (on its stand, in its open case, in the closed case), a banjo on a stand (or leaning), a parlour
//   guitar on a stand, a harmonica (in its box, out), an accordion (closed, bellows open), a rope-tension field drum
//   (still, played: the sticks, 2 frames), a music stand (no music, a sheet, an open book; any height), and an Edison
//   cylinder phonograph with its horn (closed: the lid on; playing: the cylinder turning, 4 frames — a fancy house: the owner
//   decides, CATALOGUE B.4).
// meta.play { x, y } (where the player stands or the bench goes), meta.tune (the tunes system / house.playPiano hook),
// meta.variantOf on the piano and organ variants. 8 rotations, free scale, recolour by region with presets, both styles
// (art2d/lib-music2d.js). Scale: house-interior.md §2 (the upright 48 × 42, keys at ~21; a fiddle ~15 long, Pip 30);
// period §14 (walnut, oak, rosewood, ebony and ivory, brass, gut strings, calfskin, japanned tin).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome;
  if (!F || !K) { console.warn("lib-music3d: needs art3d/lib-famkit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, round, min, max, PI, hypot, atan2 } = Math, { Box, Cyl, Fn, Rod, Ell, Torus } = K.shapes, L = "music", TAU = PI * 2;
  Object.assign(K.PAL, { ebonyKey: ["#4a4250", "#2e2834", "#221c28", "#16121a"], burl: ["#c8865a", "#a0603a", "#784428", "#4c2a18"], silk: ["#e8a0a0", "#c86a70", "#9a4a54", "#6a2e3a"], gut: ["#fff2c8", "#f2dca0", "#ccb478", "#9a8454"] });
  for (const k of ["ebonyKey", "burl", "silk", "gut"]) if (!FH.PAL3[k]) FH.PAL3[k] = K.PAL[k];
  const REG = { walnut: "wood", oak: "wood", rosewood: "wood", maple: "wood", varnish: "wood", spruce: "wood2", woodEbony: "wood3", paintCream: "paint", paintGreen: "paint", ivory: "detail", ebonyKey: "fixed", brass: "metal", iron: "metal", nickel: "metal",
    felt: "fabric", velvet: "fabric", silk: "fabric2", paper: "contents", vellum: "fabric2", gut: "contents", japanBlack: "paint", leather: "fabric", leatherDk: "fabric2", mirror: "glass", burl: "wood2", red: "fabric3", gilt: "trim" };
  const def = (name, meta, build) => F.def(L, name, Object.assign({ cat: "Music", set: "music" }, meta, { regionMap: Object.assign({}, REG, meta.regionMap || {}), tags: ["music", "instrument"].concat(meta.tags || []) }), build);
  const { front, top, panel } = F;
  const PLAY = ["playing", "playing1", "playing2"], KEYST = ["closed", "open", "music"].concat(PLAY), KEYANIM = { playing: { frames: PLAY, fps: 6 } };
  const playing = (st) => /^playing/.test(st), fr = (st) => { const m = /(\d+)$/.exec(st); return m ? +m[1] : 0; };

  // ---- keyboard bits
  // the keys: a slab x0…x1 from y0 (back) to y1 (front) at z; white keys 1.2 wide with the black ones at the back (tex);
  // playing: a few keys down (frame f)
  function keys(S, x0, x1, y0, y1, z, f) {
    S.box(x0, x1, y0, y1, z, z + 0.9, "ivory", { part: "keys", tex: (x, y, zz, n) => {
      if (!top(n)) return front(n) ? -0.15 : null;
      const u = x - x0, k = floor(u / 1.2), o = ((k % 7) + 7) % 7, fu = u - k * 1.2;
      if (f != null && K.hash(k, f) > 0.86) return fu < 0.35 ? { m: "ebonyKey", a: 0.2 } : -0.32;
      if (y < y1 - (y1 - y0) * 0.45 && [0, 1, 3, 4, 5].includes(o) && fu > 0.75) return { m: "ebonyKey", a: 0.1 };
      if (y < y1 - (y1 - y0) * 0.45 && [1, 2, 4, 5, 6].includes(o) && fu < 0.45) return { m: "ebonyKey", a: 0.1 };
      return fu < 0.3 ? -0.18 : null; } });
  }
  // sheet music on a desk: two pages leaning back from (y, z), staves of notes
  function music(S, x0, x1, y, z0, z1, part = "music") {
    S.add(S.turned(Box(x0, x1, y - 0.2, y + 0.2, z0, z1), "x", [0, y, z0], -0.22), "paper", { part, flat: true, a: 0.6, tex: (x, yy, z) => { const v = (z - z0) % 2.2; if (abs(x - (x0 + x1) / 2) < 0.25) return -0.2; if (v < 0.35) return { c: "#7a6e7e", d: 2 }; return K.hash(floor(x * 1.3), floor(z * 2)) > 0.86 && v > 0.6 && v < 1.6 ? { c: "#3a3448", d: 2 } : null; } });
  }

  // ================================================================================================= THE UPRIGHT
  const CASES = ["eastlake", "carved", "plain"];
  def("mu_upright", { label: "Upright piano (Eastlake, carved or plain case; any width)", h: 44, params: { w: { def: 48, min: 40, max: 58, step: 2 }, case: { def: "eastlake", of: CASES } }, footOf: (P) => ({ d: 20 }), states: KEYST, anim: KEYANIM, against: "wall",
    interact: { label: "Play the piano" }, tags: ["piano", "upright", "parlour", "keys"], surfaceOf: () => 43.4, palettes: { "walnut": { wood: "#84502e" }, "rosewood": { wood: "#8a3e30" }, "ebonised": { wood: "#443c4a" }, "painted cream": { wood: "#efe0bc" } },
    extra: { variantOf: "piano_upright", play: { x: 0, y: 7 }, tune: "house.playPiano / Village.Tunes" } }, (S, st, C, P) => {
    const hw = P.w / 2, d = 20, cd = 12, H = 42, kz = 21, R = P.case === "eastlake" ? "oak" : P.case === "carved" ? "walnut" : "paintCream", open = st !== "closed", play = playing(st);
    const back = -d, fy = -d + cd;   // the case's front face
    S.box(-hw, hw, back, fy + 0.4, 0, 2, R, { part: "plinth", grain: "x" });
    S.box(-hw, hw, back, fy, 2, H, R, { part: "case", grain: "z", tex: (x, y, z, n) => {
      if (!front(n)) return null;
      if (z > kz + 6.5 && z < H - 3 && abs(x) < hw - 5) {
        if (P.case === "carved") { const f = sin(x * 0.85) * cos((z - 32) * 0.9) + sin((x + z) * 0.45); return f > 0.55 ? { m: "silk", a: -0.1 } : abs(f) < 0.18 ? -0.25 : null; }
        if (P.case === "eastlake") return panel(x, z, -hw + 6, -2, kz + 7.5, H - 4, true) ?? panel(x, z, 2, hw - 6, kz + 7.5, H - 4, true) ?? (abs(x) < 1.4 && abs(z - 33) < 4 ? (abs(z - 33 - sin(x * 3) * 0.8) < 0.5 ? -0.3 : null) : null);
        return panel(x, z, -hw + 6, hw - 6, kz + 7.5, H - 4, true);
      }
      if (z > 4 && z < kz - 6) return panel(x, z, -hw + 5, -1, 5, kz - 7, true) ?? panel(x, z, 1, hw - 5, 5, kz - 7, true);
      return null; } });
    S.box(-hw - 0.4, hw + 0.4, back - 0.4, fy + 0.8, H, H + 1.4, R, { part: "lid", grain: "x" });
    if (P.case === "eastlake") S.box(-hw + 2, hw - 2, fy - 0.4, fy + 0.6, H - 2, H, R, { part: "frieze", tex: (x) => (floor(x * 0.8) % 3 === 0 ? -0.3 : 0.1) });
    // the cheeks and key bed; the keys (open) or the fallboard (closed); the music desk
    for (const s of [-1, 1]) S.box(s * hw - (s > 0 ? 2.8 : 0), s * hw + (s < 0 ? 2.8 : 0), fy, -0.6, kz - 4, kz + 2.6, R, { part: "cheek" + s, grain: "y" });
    S.box(-hw + 2.8, hw - 2.8, fy, 0, kz - 3.4, kz, R, { part: "keybed", grain: "x" });
    if (open) {
      keys(S, -hw + 3.2, hw - 3.2, fy + 0.6, -0.5, kz, play ? fr(st) : null);
      S.box(-hw + 2.8, hw - 2.8, fy - 0.2, fy + 0.7, kz + 1.2, kz + 5.4, R, { part: "fallO", grain: "x" });
      S.box(-12, 12, fy, fy + 2, kz + 5.4, kz + 6.2, R, { part: "ledge", grain: "x" });
      if (st === "music" || play) music(S, -10, 10, fy + 0.8, kz + 6.2, kz + 14);
    } else S.fn([-hw + 2.8, fy, kz, hw - 2.8, -0.3, kz + 5.4], (x, y, z) => max(abs(x) - hw + 2.8, fy - y, kz - z, z - kz - 5.4, (y - fy) - (-0.3 - fy) * (1 - (z - kz) / 5.4 * 0.7)), R, { part: "fallC", grain: "x", tex: (x, y, z, n) => (abs(x) < 1 && n[2] > 0.3 ? { m: "brass" } : null) });
    // legs (turned, carved; square, plain) and the pedals; candle sconces on the carved case
    for (const s of [-1, 1]) { if (P.case === "plain") S.box(s * hw - (s > 0 ? 2.2 : 0), s * hw + (s < 0 ? 2.2 : 0), -2.6, -0.6, 0, kz - 4, R, { part: "leg" + s, grain: "z" }); else S.cyl(s * (hw - 1.4), -1.8, 1.3, 0, kz - 4, R, { part: "leg" + s, prof: (t) => (t < 0.08 ? 0.8 : abs(t - 0.4) < 0.1 ? 1.25 : abs(t - 0.75) < 0.06 ? 1.3 : 0.9) }); }
    for (const x of [-3, 1.2]) S.box(x, x + 2, fy + 0.3, fy + 3.4, 0.8, 1.6, "brass", { part: "pedal" + x, d: 3 });
    if (P.case === "carved") for (const s of [-1, 1]) { S.rod([s * (hw - 1), fy, H - 8], [s * (hw - 1), fy + 3, H - 8], 0.4, "brass", { part: "sc" + s }); S.ell(s * (hw - 1), fy + 3, H - 7.8, 1.6, 1.6, 0.5, "brass", { part: "sc" + s }); S.cyl(s * (hw - 1), fy + 3, 0.6, H - 7.4, H - 4.4, "wax", { part: "candle" + s }); }
  });

  // ================================================================================================= THE SQUARE GRAND
  // a long rosewood box on four big turned legs, the keyboard at the left of its front, the lid hinged at the back (open:
  // propped up, the strings and soundboard), a lyre with one pedal
  def("mu_square_grand", { label: "Square grand piano (rosewood)", w: 58, d: 28, h: 25, states: KEYST, anim: KEYANIM, against: "free", interact: { label: "Play the piano" }, tags: ["piano", "square piano", "square grand", "parlour"],
    palettes: { "mahogany": { wood: "#9a4a32" }, "walnut": { wood: "#84502e" }, "ebonised": { wood: "#443c4a" } }, extra: { variantOf: "piano_grand", play: { x: -8, y: 8 }, tune: "house.playPiano / Village.Tunes" } }, (S, st, C) => {
    const hw = 29, R = "rosewood", z0 = 14, z1 = 22, open = st !== "closed" && st !== "music", play = playing(st);
    S.box(-hw, hw, -27, -1, z0, z1, R, { part: "case", grain: "x", r: 1.2, cut: [Box(-hw + 1.4, hw - 1.4, -25.6, -2.4, z1 - 1, z1 + 2), Box(-hw + 3, -hw + 33, -4, 1, z1 - 3.2, z1 + 2)], tex: (x, y, z, n) => (abs(z - z0 - 1) < 0.45 ? { m: "gilt" } : null) });
    S.box(-hw + 1.4, hw - 1.4, -25.6, -2.4, z1 - 3, z1 - 2, "spruce", { part: "board" }); for (let i = 0; i < 14; i++) S.rod([-hw + 8 + i * 1.6, -4, z1 - 1.7], [hw - 4 - i * 0.4, -24 + i * 0.6, z1 - 1.5], 0.15, "gilt", { part: "str" + i, d: 2 });
    keys(S, -hw + 3.4, -hw + 32.6, -4, -1.4, z1 - 3.1, play ? fr(st) : null);
    const lid = Box(-hw - 0.2, hw + 0.2, -27.2, -0.8, z1, z1 + 1);
    S.add(open || play ? S.turned(lid, "x", [0, -27.2, z1], 0.9) : lid, R, { part: "lid", grain: "x" });
    if (open || play) S.rod([hw - 10, -14, z1], [hw - 10, -18, z1 + 13], 0.45, R, { part: "prop" });
    if (st === "music" || play) music(S, -hw + 10, -hw + 26, -5, z1, z1 + 7);
    for (const [x, y] of [[-hw + 3, -24], [hw - 3, -24], [-hw + 3, -4], [hw - 3, -4]]) S.cyl(x, y, 2, 1, z0, R, { part: "leg" + x + y, prof: (t) => (t < 0.08 ? 0.7 : 0.75 + 0.35 * sin(t * PI * 1.2) + (abs(t - 0.85) < 0.05 ? 0.25 : 0)) }), S.ell(x, y, 0.9, 1.3, 1.3, 0.9, "brass", { part: "castor" + x + y, d: 2 });
    S.fn([-6, -5, 2, 0, -3, z0], (x, y, z) => max(abs(abs(x + 3) - 1.6 * sin((z - 2) / (z0 - 2) * PI)) - 0.45, abs(y + 4) - 0.5, 2 - z, z - z0), R, { part: "lyre" }); S.box(-4, -2, -4.6, -1, 2, 2.6, "brass", { part: "pedal", d: 3 });
  });

  // ================================================================================================= REED ORGANS
  // the melodeon: a small rosewood reed organ (a box with its keyboard and a lid) on a lyre-legged table stand, one treadle
  def("mu_melodeon", { label: "Melodeon (small reed organ)", w: 36, d: 16, h: 22, states: KEYST, anim: KEYANIM, against: "wall", interact: { label: "Play the melodeon" }, tags: ["melodeon", "reed organ", "parlour"],
    palettes: { "walnut": { wood: "#84502e" }, "mahogany": { wood: "#9a4a32" } }, extra: { variantOf: "organ_pump", play: { x: 0, y: 7 }, tune: "Village.Tunes" } }, (S, st, C) => {
    const R = "rosewood", open = st !== "closed", play = playing(st), z0 = 14;
    S.box(-17, 17, -15, -1, z0, z0 + 5.6, R, { part: "box", grain: "x", r: 0.6, cut: open ? [Box(-14, 14, -6, 0, z0 + 3, z0 + 8)] : null, tex: (x, y, z, n) => (front(n) && abs(z - z0 - 1.2) < 0.4 ? { m: "gilt" } : null) });
    if (open) keys(S, -14, 14, -6, -1.4, z0 + 3, play ? fr(st) : null);
    const lid = Box(-17.2, 17.2, -15.2, -0.8, z0 + 5.6, z0 + 6.6);
    S.add(open ? S.turned(lid, "x", [0, -15.2, z0 + 5.6], 1.7) : lid, R, { part: "lid", grain: "x" });
    if (st === "music" || play) music(S, -7, 7, -12.5, z0 + 6.6, z0 + 13);
    for (const s of [-1, 1]) S.fn([s * 13 - 2.5, -13, 1, s * 13 + 2.5, -3, z0], (x, y, z) => max(abs(abs(x - s * 13) - 1.4 * sin((z - 1) / (z0 - 1) * PI) - 0.2) - 0.55, abs(y + 8) - 4.6, 1 - z, z - z0), R, { part: "lyre" + s, grain: "z" });
    for (const s of [-1, 1]) S.box(s * 13 - 2.5, s * 13 + 2.5, -14, -2, 0, 1.2, R, { part: "foot" + s, grain: "y" });
    S.cylX(-8, 2, 0.5, -13, 13, R, { part: "stretcher" });
    S.add(S.turned(Box(-4, 4, -8, -2, 1.6, 2.4), "x", [0, -8, 1.6], play && fr(st) % 2 ? 0.25 : 0.12), "felt", { part: "treadle", tex: (x) => (abs(x) < 3 ? { m: "red" } : null) });
  });
  // the parlour (cottage) organ: a tall walnut Eastlake case on its treadles, the keyboard and a row of stops, a high top of
  // shelves and little mirrors with a pediment; the treadles go while it's played
  def("mu_organ_parlour", { label: "Parlour organ (high top, mirrors)", w: 44, d: 22, h: 62, states: KEYST, anim: KEYANIM, against: "wall", interact: { label: "Play the organ" }, tags: ["organ", "pump organ", "reed organ", "cottage organ", "Eastlake", "parlour"],
    palettes: { "oak": { wood: "#b47c46" }, "cherry": { wood: "#aa5a3e" }, "ebonised": { wood: "#443c4a" } }, extra: { variantOf: "organ_pump", play: { x: 0, y: 7 }, tune: "Village.Tunes" } }, (S, st, C) => {
    const R = "walnut", hw = 22, back = -22, fy = -9, kz = 20, open = st !== "closed", play = playing(st);
    S.box(-hw, hw, back, fy, 0, kz + 6, R, { part: "case", grain: "z", tex: (x, y, z, n) => (front(n) && z < kz - 4 ? panel(x, z, -hw + 2.5, -3, 4, kz - 5, true) ?? panel(x, z, 3, hw - 2.5, 4, kz - 5, true) : null) });
    for (const s of [-1, 1]) S.box(s * hw - (s > 0 ? 2.6 : 0), s * hw + (s < 0 ? 2.6 : 0), fy, -0.6, kz - 3, kz + 2.4, R, { part: "cheek" + s, grain: "y" });
    S.box(-hw + 2.6, hw - 2.6, fy, 0, kz - 3, kz, R, { part: "keybed" });
    if (open) keys(S, -hw + 3, hw - 3, fy + 0.6, -0.5, kz, play ? fr(st) : null);
    else S.box(-hw + 2.6, hw - 2.6, fy, -0.4, kz, kz + 2.4, R, { part: "fall", grain: "x" });
    // the stop rail: a row of ivory-faced stop knobs
    S.box(-hw + 1, hw - 1, fy - 0.4, fy + 1.4, kz + 3, kz + 5.4, R, { part: "stoprail", grain: "x" });
    for (let i = 0; i < 9; i++) { const x = -15 + i * 3.75; S.cylY(x, kz + 4.2, 0.65, fy + 1.4, fy + (open && i % 3 === 0 ? 3 : 2.2), "ivory", { part: "stop" + i, d: 3 }); }
    // the high top: a back with two little mirrors, two shelves on turned spindles, a pediment
    S.box(-hw + 2, hw - 2, back, back + 3, kz + 6, 58, R, { part: "back", grain: "z", tex: (x, y, z, n) => { if (!front(n)) return null; for (const [cx, cz] of [[-11, 40], [11, 40]]) if (abs(x - cx) < 4.4 && abs(z - cz) < 6) return { m: "mirror", a: abs(x - cx + (z - cz) * 0.5) < 0.6 ? 0.4 : 0.05 }; return null; } });
    for (const z of [kz + 15, kz + 26]) S.box(-hw + 1, hw - 1, back, back + 6.5, z, z + 1, R, { part: "shelf" + z, grain: "x" });
    for (const x of [-hw + 2.5, hw - 2.5, -4, 4]) S.cyl(x, back + 5.4, 0.6, kz + 6, kz + 26, R, { part: "sp" + x, prof: (t) => (abs(((t * 4) % 1) - 0.5) < 0.12 ? 1.6 : 1) });
    if (st === "music" || play) music(S, -9, 9, fy + 1.6, kz + 5.4, kz + 13);
    S.fn([-hw, back, 58, hw, back + 4, 63], (x, y, z) => max(abs(x) - hw + 1, back - y, y - back - 4, 58 - z, (z - 58) - 4.6 * (1 - abs(x / hw))), R, { part: "pediment", grain: "x", tex: (x, y, z, n) => (front(n) && hypot(x, z - 60) < 1.4 ? -0.3 : null) });
    for (const s of [-1, 1]) S.cyl(s * (hw - 1), back + 2, 0.9, 58, 61.5, R, { part: "fin" + s, prof: (t) => 0.6 + 0.6 * sin(t * PI) });
    // the treadles (carpeted), moving while it plays
    for (const s of [-1, 1]) S.add(S.turned(Box(s * 5 - 3.4, s * 5 + 3.4, fy - 1, fy + 6.5, 1, 1.8), "x", [0, fy - 1, 1], play ? (fr(st) % 2 === (s > 0 ? 0 : 1) ? 0.32 : 0.12) : 0.2), "felt", { part: "tr" + s, tex: (x) => (abs(x - s * 5) < 2.6 ? { m: "red" } : null) });
  });

  // ================================================================================================= STRINGS
  // a violin body (lying in the y–z plane, facing +y): the waisted outline, f-holes, the neck and scroll; at (x, y, z) rotated
  // by tilt (radians back from upright) about x
  function fiddleBody(S, x, y, z, s, tilt, part) {
    const T = (sh) => S.turned(sh, "x", [x, y, z], tilt);
    const outline = (u, v) => { const t = v / (10 * s); if (t < 0 || t > 1) return 9; const wdt = (2.6 - 0.9 * Math.exp(-((t - 0.5) ** 2) / 0.012) + 0.2 * sin(t * PI)) * s; return abs(u) - wdt; };
    S.add(T(Fn([x - 3 * s, y - 1.2 * s, z, x + 3 * s, y + 0.6 * s, z + 10 * s], (px, py, pz) => max(outline(px - x, pz - z), abs(py - y + 0.3 * s) - 0.75 * s))), "varnish", { part, tex: (px, py, pz, n) => {
      if (n[1] > 0.4) { const u = px - x, v = (pz - z) / s; if (abs(abs(u) - 1.1 * s) < 0.3 && v > 4 && v < 6.4) return { c: "#2a1c18", d: 3 }; if (abs(u) < 0.5 && v > 2.4 && v < 7.2) return { m: "woodEbony" }; return K.gloss({ rot: "S" }, n, 0.25); }
      return null; } });
    S.add(T(Box(x - 0.45 * s, x + 0.45 * s, y, y + 0.5 * s, z + 9.6 * s, z + 15 * s)), "woodEbony", { part });
    S.add(T(Ell(x, y - 0.2 * s, z + 15.6 * s, 0.7 * s, 0.6 * s, 0.9 * s)), "varnish", { part });
    for (const u of [-0.5, 0.5]) S.add(T(Rod([x + u * s, y + 0.55 * s, z + 2 * s], [x + u * 0.5 * s, y + 0.55 * s, z + 14.6 * s], 0.08)), "gut", { part, d: 2 });
  }
  def("mu_fiddle", { label: "Fiddle (on its stand, in its case)", w: 10, d: 8, h: 18, states: ["stand", "case open", "case closed"], interact: { label: "Pick up the fiddle" }, tags: ["fiddle", "violin", "bow", "strings", "GrandPip"],
    palettes: { "dark varnish": { wood: "#8e4a1e" }, "golden": { wood: "#e8a060" }, "green case": { fabric: "#4a8a52" } }, regionMap: { varnish: "wood", velvet: "fabric" }, extra: { tune: "a short phrase when picked up (later)" } }, (S, st) => {
    if (st === "stand") {
      for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3; S.rod([0, -4, 4], [cos(a) * 4, -4 + sin(a) * 3, 0.4], 0.35, "iron", { part: "leg" + i }); }
      S.rod([0, -4, 4], [0, -4.6, 8], 0.35, "iron", { part: "post" }); S.rod([-2.2, -3.2, 3.2], [2.2, -3.2, 3.2], 0.35, "iron", { part: "cradle" });
      fiddleBody(S, 0, -3.6, 2.6, 1, -0.18, "fiddle");
      S.rod([3.4, -3, 1], [4.2, -5, 15], 0.18, "woodEbony", { part: "bow" }); S.rod([3.6, -2.6, 1.2], [4.4, -4.6, 14.6], 0.08, "gut", { part: "bow", d: 2 });
      return;
    }
    // the case: a coffin-shaped wooden case lined in velvet, lying on the floor; open: the lid up, the fiddle and bow in it
    const shape = (u) => 2.4 + 1.4 * (u / 16);
    S.fn([-9, -8, 0, 9, 0, 3.4], (x, y, z) => max(abs(y + 4) - shape(x + 8) * 0.95, abs(x) - 8.6, -z, z - 3.4), "leatherDk", { part: "case", cut: st === "case open" ? [Fn([-8, -8, 1, 8, 0, 5], (x, y, z) => max(abs(y + 4) - shape(x + 8) * 0.95 + 0.7, abs(x) - 8, 1 - z))] : null, tex: (x, y, z) => (st === "case open" && z > 0.9 && abs(y + 4) < shape(x + 8) * 0.95 - 0.6 ? { m: "velvet" } : null) });
    if (st === "case open") {
      S.add(S.turned(Fn([-9, -8, 3.4, 9, 0, 4.6], (x, y, z) => max(abs(y + 4) - shape(x + 8) * 0.95, abs(x) - 8.6, 3.4 - z, z - 4.4)), "x", [0, -4 - 3.6, 3.4], 1.6), "leatherDk", { part: "lid" });
      S.add(S.turned(Fn([-8, -7, 1, 8, -1, 3], (x, y, z) => max(abs(y + 4) - (2.2 - 0.7 * Math.exp(-(((x + 1) / 10) ** 2) / 0.012)) * (abs(x + 1) < 5 ? 1 : 0.3), x - 7, -7 - x, abs(z - 1.9) - 0.7)), "z", [0, -4, 0], 0), "varnish", { part: "fiddle" });
      S.rod([-8, -6.6, 1.6], [8, -6.4, 1.6], 0.2, "woodEbony", { part: "bow" });
    } else S.fn([-9, -8, 3.4, 9, 0, 4.6], (x, y, z) => max(abs(y + 4) - shape(x + 8) * 0.95, abs(x) - 8.6, 3.4 - z, z - 4.4 - 0.6 * (1 - ((y + 4) / 3.5) ** 2)), "leatherDk", { part: "lid", tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 0.6 ? { m: "brass" } : null) });
  });
  // the banjo: a calfskin head in a nickel rim, the long maple neck, the fifth-string peg; on a stand (upright) or leaning
  function banjo(S, x, y, z, tilt, part) {
    const T = (sh) => S.turned(sh, "x", [x, y, z], tilt);
    S.add(T(Fn([x - 5, y - 1.6, z, x + 5, y + 0.6, z + 10], (px, py, pz) => max(hypot(px - x, pz - z - 5) - 4.8, abs(py - y + 0.5) - 1.1))), "vellum", { part, tex: (px, py, pz, n) => { const r = hypot(px - x, pz - z - 5); return r > 4.1 ? { m: "nickel", a: floor(atan2(pz - z - 5, px - x) * 5) % 2 ? 0.2 : -0.1 } : n[1] > 0.4 && abs(px - x) < 1.6 && abs(pz - z - 3.4) < 0.4 ? { m: "maple" } : null; } });
    S.add(T(Box(x - 0.7, x + 0.7, y - 0.2, y + 0.5, z + 9.6, z + 24)), "maple", { part, tex: (px, py, pz, n) => (n[1] > 0.4 && floor(pz * 1.2) % 3 === 0 ? { m: "nickel" } : null) });
    S.add(T(Box(x - 1, x + 1, y - 0.3, y + 0.6, z + 24, z + 27)), "rosewood", { part });
    for (const u of [-0.4, 0, 0.4]) S.add(T(Rod([x + u, y + 0.65, z + 2], [x + u * 0.8, y + 0.65, z + 24], 0.07)), "gut", { part, d: 2 });
  }
  def("mu_banjo", { label: "Banjo on a stand (GrandPip's kind)", w: 12, d: 10, h: 28, states: ["stand", "leaning"], interact: { label: "Pick up the banjo" }, tags: ["banjo", "GrandPip", "strings", "hoedown"],
    palettes: { "walnut neck": { wood: "#84502e" }, "brass rim": { metal: "#f2c14a" } }, regionMap: { maple: "wood", vellum: "fabric2" }, extra: { tune: "GrandPip's banjo tunes (village-tunes.js)" } }, (S, st) => {
    if (st === "stand") { for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3; S.rod([0, -5, 6], [cos(a) * 5, -5 + sin(a) * 4, 0.4], 0.35, "walnut", { part: "leg" + i }); } S.rod([-3, -4, 3], [3, -4, 3], 0.4, "walnut", { part: "cradle" }); S.rod([0, -6, 6], [0, -6.6, 16], 0.35, "walnut", { part: "post" }); banjo(S, 0, -4, 2, -0.15, "banjo"); }
    else { S.box(-5, 5, -9, -8, 0, 22, "pine", { part: "wall", a: 0.3 }); banjo(S, 0, -4, 0.3, -0.32, "banjo"); }
  });
  // the parlour guitar: a small-bodied guitar (spruce top, rosewood back and sides), on a stand
  def("mu_guitar", { label: "Parlour guitar on a stand", w: 14, d: 10, h: 28, states: ["stand"], interact: { label: "Pick up the guitar" }, tags: ["guitar", "parlour guitar", "strings"],
    palettes: { "mahogany": { wood: "#9a4a32" }, "sunburst": { wood2: "#e8a060" } }, regionMap: { spruce: "wood2" } }, (S) => {
    for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3; S.rod([0, -5, 6], [cos(a) * 5.4, -5 + sin(a) * 4, 0.4], 0.35, "iron", { part: "leg" + i }); }
    S.rod([-3.4, -4, 3], [3.4, -4, 3], 0.4, "iron", { part: "cradle" }); S.rod([0, -6, 6], [0, -6.4, 18], 0.35, "iron", { part: "post" });
    const T = (sh) => S.turned(sh, "x", [0, -4, 2.4], -0.14);
    const out = (u, v) => { const lo = hypot(u / 5.2, (v - 4.4) / 4.4) - 1, hi = hypot(u / 4, (v - 10.4) / 3.4) - 1; return min(lo, hi) * 3.6; };
    S.add(T(Fn([-6, -5.6, 2.4, 6, -2.4, 17], (x, y, z) => max(out(x, z - 2.4), abs(y + 4) - 1.4))), "rosewood", { part: "body", tex: (x, y, z, n) => (n[1] > 0.4 ? (hypot(x, z - 2.4 - 8.6) < 1.3 ? { c: "#2a1c18", d: 3 } : abs(hypot(x, z - 2.4 - 8.6) - 1.8) < 0.35 ? { m: "gilt" } : abs(z - 2.4 - 4.4) < 0.5 && abs(x) < 2 ? { m: "rosewood" } : { m: "spruce" }) : null) });
    S.add(T(Box(-0.7, 0.7, -3, -2.5, 16, 27)), "rosewood", { part: "neck" }); S.add(T(Box(-1.1, 1.1, -3.2, -2.3, 27, 30)), "rosewood", { part: "head" });
    for (const u of [-0.45, -0.15, 0.15, 0.45]) S.add(T(Rod([u * 2, -2.45, 6.8], [u, -2.45, 27], 0.07)), "gut", { part: "str", d: 2 });
  });
  // the harmonica: a little nickel mouth organ, in its box (the lid open, a label) or out
  def("mu_harmonica", { label: "Harmonica", w: 8, d: 6, h: 2, mount: "table", solid: false, states: ["box", "out"], tags: ["harmonica", "mouth organ", "Pip"], palettes: { "brass": { metal: "#f2c14a" }, "red box": { paint: "#b05a46" } }, regionMap: { paintGreen: "paint" } }, (S, st) => {
    const harp = (z) => { S.box(-3, 3, -3.8, -2.2, z, z + 1.1, "nickel", { part: "harp", tex: (x, y, zz, n) => (n[1] > 0.5 && floor((x + 3) * 1.6) % 2 === 0 ? "#2a2236" : K.gloss({ rot: "S" }, n, 0.3)) }); S.box(-2.8, 2.8, -3.6, -2.4, z + 0.3, z + 0.8, "oak", { part: "comb" }); };
    if (st === "box") { S.box(-3.6, 3.6, -4.6, -1.4, 0, 1.4, "paintGreen", { part: "box", cut: [Box(-3.2, 3.2, -4.2, -1.8, 0.4, 2)] }); S.add(S.turned(Box(-3.6, 3.6, -4.8, -4.4, 0, 3.2), "x", [0, -4.6, 1.4], -0.3), "paintGreen", { part: "lid", tex: (x, y, z, n) => (n[1] > 0.3 && abs(x) < 2.4 && z > 0.6 ? { m: "paper" } : null) }); harp(0.4); }
    else harp(0);
  });
  // the accordion: two painted end boxes with buttons and a pleated bellows; closed (pressed together, a strap) / open
  def("mu_accordion", { label: "Accordion (closed / bellows open)", w: 16, d: 8, h: 11, states: ["closed", "open"], interact: { label: "Squeeze the accordion" }, tags: ["accordion", "squeezebox", "concertina"],
    palettes: { "black": { paint: "#403a4a" }, "green": { paint: "#5a8a7c" }, "red bellows": { fabric: "#c84a4a" } }, regionMap: { paintRed: "paint", velvet: "fabric", ivory: "detail" } }, (S, st) => {
    const open = st === "open", gap = open ? 8 : 3, cy = -4;
    for (const s of [-1, 1]) {
      const x0 = s * gap / 2;
      S.box(min(x0, x0 + s * 3.4), max(x0, x0 + s * 3.4), cy - 3.4, cy + 3.4, 0, 10, "paintRed", { part: "end" + s, r: 0.6, tex: (x, y, z, n) => (n[1] > 0.5 ? ((floor((x + 9) * 1.2) + floor(z * 1.2)) % 2 === 0 && z > 2 && z < 9 && abs(x - x0 - s * 1.7) < 1.2 ? { m: "ivory", d: 2 } : abs(z - 1) < 0.45 || abs(z - 9.2) < 0.45 ? { m: "gilt" } : null) : null) });
    }
    S.box(-gap / 2, gap / 2, cy - 3, cy + 3, 0.4, 9.6, "velvet", { part: "bellows", tex: (x) => { const p = ((x + 20) % 1.2) / 1.2; return p < 0.25 ? -0.3 : p > 0.6 ? 0.18 : null; } });
    if (!open) S.box(-1.4, 1.4, cy + 3.2, cy + 3.7, 2, 8, "leather", { part: "strap" });
  });
  // the field drum: a rope-tension drum on its side on the floor (painted shell, two hoops, the cords zig-zag), its sticks
  // on top; played (2 frames): the sticks up and down
  def("mu_drum", { label: "Field drum (rope tension)", w: 14, d: 14, h: 12, states: ["still", "played", "played1"], anim: { played: { frames: ["played", "played1"], fps: 6 } }, interact: { label: "Bang the drum" }, tags: ["drum", "snare", "field drum", "parade", "Pip"],
    palettes: { "blue shell": { paint: "#5a729e" }, "green": { paint: "#5a8a7c" }, "brass shell": { paint: "#f2c14a" } }, regionMap: { paintRed: "paint", vellum: "fabric2", rope: "contents", flax: "contents" } }, (S, st) => {
    const cy = -7, r = 6, z0 = 0.6, z1 = 9;
    S.cyl(0, cy, r, z0 + 1.2, z1 - 1.2, "paintRed", { part: "shell", tex: (x, y, z) => { const a = atan2(y - cy, x), t = (z - z0 - 1.2) / (z1 - z0 - 2.4), zz = abs(((a / TAU * 8 + 8) % 1) - (t > 0.5 ? 1 - t : t) * 2); return zz < 0.12 ? { m: "flax" } : null; } });
    for (const z of [z0, z1 - 1.2]) S.cyl(0, cy, r + 0.4, z, z + 1.2, "oak", { part: "hoop" + z, tex: (x, y, zz) => (abs(zz - z - 0.6) < 0.3 ? { m: "paintCream" } : null) });
    S.cyl(0, cy, r - 0.2, z1 - 0.1, z1, "vellum", { part: "head" });
    const up = st === "played";
    for (const s of [-1, 1]) S.rod([s * 2, cy + 2, z1 + (st === "still" ? 0.4 : up === (s > 0) ? 4 : 0.6)], [s * 6, cy + 8, z1 + (st === "still" ? 0.2 : 2.6)], 0.4, "maple", { part: "stick" + s });
  });
  // the music stand: a turned walnut pillar on three feet, a slanted desk with a lip; none / a sheet / an open book; any height
  def("mu_music_stand", { label: "Music stand", w: 14, d: 12, h: 32, params: { h: { def: 30, min: 18, max: 40, step: 1 }, music: { def: "sheet", of: ["none", "sheet", "book"] } }, states: ["default"], tags: ["music stand", "sheet music", "parlour"],
    palettes: { "wrought iron": { wood: "#4e4a56" }, "oak": { wood: "#b47c46" } } }, (S, st, C, P) => {
    const R = "walnut", H = P.h, cy = -6;
    for (let i = 0; i < 3; i++) { const a = PI / 2 + i * TAU / 3; S.rod([0, cy, 3], [cos(a) * 5.4, cy + sin(a) * 4.6, 0.4], 0.6, R, { part: "foot" + i, r1: 0.4 }); }
    S.cyl(0, cy, 0.7, 2, H - 8, R, { part: "pillar", prof: (t) => (abs(t - 0.1) < 0.04 || abs(t - 0.95) < 0.04 ? 1.8 : 1) });
    const desk = (sh) => S.turned(sh, "x", [0, cy, H - 9], -0.5);
    S.add(desk(Box(-6, 6, cy - 0.3, cy + 0.3, H - 9, H)), R, { part: "desk", tex: (x, y, z, n) => (abs(n[1]) > 0.4 && floor((x + 6) * 0.8) % 3 === 0 && z > H - 8 ? -0.2 : null) });
    S.add(desk(Box(-6, 6, cy, cy + 1.6, H - 9, H - 8.4)), R, { part: "lip" });
    if (P.music === "sheet") S.add(desk(Box(-4, 4, cy + 0.3, cy + 0.6, H - 8.4, H - 1)), "paper", { part: "sheet", flat: true, a: 0.6, tex: (x, y, z) => ((z % 2) < 0.35 ? { c: "#7a6e7e", d: 2 } : K.hash(floor(x * 1.3), floor(z * 2)) > 0.86 ? { c: "#3a3448", d: 2 } : null) });
    if (P.music === "book") { for (const s of [-1, 1]) S.add(desk(Box(s < 0 ? -5.6 : 0.1, s < 0 ? -0.1 : 5.6, cy + 0.3, cy + 0.9 - abs(s) * 0.2, H - 8.4, H - 1.2)), "paper", { part: "page" + s, flat: true, a: 0.6, tex: (x, y, z) => ((z % 2) < 0.35 ? { c: "#7a6e7e", d: 2 } : null) }); S.add(desk(Box(-6, 6, cy + 0.1, cy + 0.3, H - 8.6, H - 0.8)), "red", { part: "cover" }); }
  });

  // ================================================================================================= THE PHONOGRAPH
  // an Edison cylinder phonograph: an oak case (the lid domed, a decal), the mandrel with a wax cylinder, the reproducer,
  // the crank on its side, a black-and-brass horn on a crane; closed: the lid on, the horn set aside; playing (4 frames):
  // the cylinder turning, the crank's handle going round, a few notes rising
  def("mu_phonograph", { label: "Cylinder phonograph (with its horn)", w: 16, d: 14, h: 22, mount: "table", solid: false, states: ["closed", "playing", "playing1", "playing2", "playing3"], anim: { playing: { frames: ["playing", "playing1", "playing2", "playing3"], fps: 6 } },
    interact: { label: "Wind it up" }, tags: ["phonograph", "gramophone", "Edison", "cylinder", "horn", "fancy"], palettes: { "brass horn": { paint: "#f2c14a" }, "red horn": { paint: "#b05a46" }, "walnut case": { wood: "#84502e" } }, regionMap: { japanBlack: "paint", wax: "contents" },
    extra: { fancy: "an 1890s Edison phonograph: the owner decides if it belongs (CATALOGUE B.4)", tune: "plays a tune while 'playing'" } }, (S, st) => {
    const R = "oak", play = st !== "closed", f = ((/(\d+)$/.exec(st) || [0, 0])[1]) | 0, cy = -7;
    S.box(-6, 6, cy - 4.4, cy + 4.4, 0, 5, R, { part: "case", grain: "x", tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 3 && abs(z - 2.5) < 1.2 ? { m: "gilt", a: K.hash(floor(x * 2), floor(z * 2)) > 0.5 ? 0.1 : -0.1 } : null) });
    S.box(-6.4, 6.4, cy - 4.8, cy + 4.8, 0, 0.8, R, { part: "base" });
    if (!play) { S.fn([-6.2, cy - 4.6, 5, 6.2, cy + 4.6, 10], (x, y, z) => max(abs(x) - 6.2, hypot((y - cy) / 4.6, (z - 5) / 4.2) - 1, 5 - z), R, { part: "lid", grain: "x", tex: (x, y, z, n) => (n[1] > 0.3 && abs(x) < 1.4 && z < 6.6 ? { m: "brass" } : null) });
      S.cylX(cy + 7.5, 1.6, 1.6, -2, 8.4, "japanBlack", { part: "horn", prof: (t) => 0.35 + t * t * 2.4 }); return; }
    // the top works: the mandrel and the turning cylinder, the reproducer on its carriage, the horn on its crane
    S.cylX(cy, 7.4, 1.6, -4.4, 3.4, "wax", { part: "cyl", tex: (x, y, z) => { const a = atan2(z - 7.4, y - cy) + f * 0.9; return floor(a * 3) % 2 ? -0.18 : floor(x * 2.5) % 2 ? 0.06 : null; } });
    S.box(-5, 5, cy - 2.6, cy - 1.8, 5, 9.6, "nickel", { part: "carriage" }); S.cylX(cy - 2.2, 9.4, 0.4, -5.4, 5.4, "nickel", { part: "rod" });
    S.cyl(0.4, cy + 1.4, 1, 9, 9.8, "nickel", { part: "repro" });
    S.rod([0.4, cy + 1.4, 9.8], [0.4, cy + 0.8, 14], 0.35, "brass", { part: "crane" });
    // the horn: a long flaring cone from the reproducer out toward the front-right, black with a brass bell rim
    const a0 = [0.4, cy + 0.6, 14.2], a1 = [6, cy + 9, 18];
    S.fn([-4, cy - 2, 9, 12, cy + 14, 26], (x, y, z) => { const dx = a1[0] - a0[0], dy = a1[1] - a0[1], dz = a1[2] - a0[2], L2 = dx * dx + dy * dy + dz * dz, t = F.clamp(((x - a0[0]) * dx + (y - a0[1]) * dy + (z - a0[2]) * dz) / L2, 0, 1), px = a0[0] + dx * t, py = a0[1] + dy * t, pz = a0[2] + dz * t, r = 0.5 + 5 * t * t * t; return hypot(x - px, y - py, z - pz) - r; }, "japanBlack", { part: "horn", tex: (x, y, z) => { const t = ((x - a0[0]) * 5.6 + (y - a0[1]) * 8.4 + (z - a0[2]) * 3.8) / (5.6 * 5.6 + 8.4 * 8.4 + 3.8 * 3.8); return t > 0.975 ? { m: "brass" } : t > 0.95 ? -0.25 : null; } });
    // the crank (its knob going round) and a few notes rising
    const ca = f * PI / 2;
    S.rod([6, cy, 2.6], [7.4, cy, 2.6], 0.4, "nickel", { part: "crank" }); S.rod([7.4, cy, 2.6], [7.4, cy + cos(ca) * 2.6, 2.6 + sin(ca) * 2.6], 0.35, "nickel", { part: "crank" }); S.ell(7.9, cy + cos(ca) * 2.6, 2.6 + sin(ca) * 2.6, 0.6, 0.6, 0.6, "woodEbony", { part: "knob", d: 3 });
    const NOTE = ["..11", "..1.", "..1.", "111.", "11.."];
    for (let i = 0; i < 2; i++) { const h = (f + i * 2) % 4; S.bill(8 + i * 3, cy + 10, 20 + h * 1.6, 4, 5, (u, v) => { const r = NOTE[4 - v], c = r && r[u + 2]; return c === "1" ? "#3a3448" : null; }, { glow: false, bias: 6, d: 2 }); }
  });

  if (root.document) F.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
