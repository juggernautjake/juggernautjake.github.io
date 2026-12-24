// The outdoor world library, basics (2026-10-05; tools/furniture-library.md "Helper E", CATALOGUE Part A "EXTERIOR"): more of the
// homestead's yard as world sprites through the registry (Village.Interior, names "yard_<thing>", meta.cat "world/…", so the
// registry gives them WORLD ids), in both styles:
//   - the DIAGONALS of the yard fence, the split-rail road fence and the farm gate (SE, NE, NW, SW): their S / E / N / W stay
//     the world library's own pictures (art3d/world-lib3d.js: the game's fences, pixel for pixel); the four turned views are
//     painted here in the same pixels (3D: square posts, two-tone rails, no ink, as render3d draws them; 2D: the 2D style's
//     posts and rails in its ink, ×0.6), a length of 18 world px along the turned run, the anchor at the first post as theirs;
//   - new yard things as models on the home library's voxel engine through the wave kit (art3d/lib-kit3d.js): the WELL (a
//     fieldstone curb, a shingled gable roof on two posts, the windlass and crank, the bucket up or down), a WOODPILE between
//     stakes (full / half / low, any length), the CHOPPING BLOCK (the axe in it or not, split pieces about), a WHEELBARROW
//     (empty, dirt, hay, apples, firewood), a HAY BALE (one, or three stacked), a WATER TROUGH (water / empty / ice), the CHICKEN
//     COOP (a slant-roofed house on legs, its ramp, the nest box, the door open or shut, a hen at the door), a GARDEN SCARECROW
//     (it sways: 4 frames) and the YARD PUMP (a cast-iron pitcher pump on its platform: idle / pumping ×3, the bucket under it).
//     8 rotations (each has a front), free scale, recolour by region with presets, states, both styles.
// Scale (tools/house-interior.md §2): Pip ≈ 30 px; trees 2.5–3× Pip; the dog house 43. Period (§14): an 1890s prairie farm.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, I = V.Interior, K = V.LibKit, WL = V.WorldLib;
  if (!I || !K || !WL || !WL.kit) { console.warn("lib-yard3d: needs art3d/world-lib3d.js and art3d/lib-kit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, round, hypot, atan2, max, min, PI } = Math, { Box } = K.shapes, L = "yard";
  const TAU = PI * 2, P = K.PAL, FH = V.FurnHome, R = round, OUT2 = "#2a1c24";
  const DIAG = ["SE", "NE", "NW", "SW"], ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];

  // ================================================================================================= FENCE DIAGONALS
  // a raw canvas in the style's own px (as the world library's raw()), cut to what was painted
  function raw(w, h, ax, ay, draw) {
    const c = root.document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
    const px = (x, y, ww, hh, cc) => { if (ww <= 0 || hh <= 0) return; g.fillStyle = cc; g.fillRect(R(x), R(y), max(1, R(ww)), max(1, R(hh))); };
    draw(px); return WL.kit.trimmed({ c, ax, ay });
  }
  // the turned run: the second post's offset (screen px, 3D) for a length of 18 world px, and whether the rails face us
  const runOf = (rot, len = 18) => { const t = I.turn(rot), f = t.f(len, 0); return { dx: f[0], dy: f[1], front: t.f(0, 1)[1] > 0 }; };
  // the yard fence (render3d drawFence / env-art drawFencePost): square posts, two rails
  function fenceDiag(style, rot, kind) {
    const road = kind === "road", { dx, dy, front } = runOf(rot, road ? 21 : 18);
    const two = style === "2d", q = (v) => (two ? R(v * 0.6) : v);
    const W = 60, H = 60, X = 30, Y = 34, X2 = X + q(dx), Y2 = Y + q(dy);
    return raw(W, H, X, Y, (px) => {
      const ph = road ? (two ? q(16) : 16) : (two ? 13 : 22), hs = road ? [q(6), q(12)] : two ? [5, 10] : [8, 16];
      const post = (x, y) => {
        if (!two) { px(x - 2, y - ph, 4, ph, "#8a5a30"); px(x - 2, y - ph, 1, ph, "#b47c46"); px(x + 1, y - ph, 1, ph, "#6a4026"); px(x - 3, y - ph - 1, 6, 1, "#6a4026"); if (!road) px(x - 2, y - ph - 2, 4, 1, "#8a5a30"); }
        else { px(x - 2, y - ph - 1, 4, 1, OUT2); px(x - 2, y - ph, 1, ph, OUT2); px(x + 1, y - ph, 1, ph, OUT2); px(x - 1, y - ph, 2, ph, "#b47c46"); px(x, y - ph, 1, ph, "#8a5a30"); }
      };
      const rails = () => {
        const n = max(abs(X2 - X), abs(Y2 - Y)), x0 = X + (X2 > X ? 2 : -2) * (road ? 1 : 0), from = road ? 2 : 0;
        for (const hgt of hs) for (let i = from; i <= n - from; i++) {
          const t = i / n, xx = R(X + (X2 - X) * t), yy = R(Y + (Y2 - Y) * t) - hgt + (road && hgt === hs[0] ? R(sin(t * PI)) : 0), k = i;
          if (!two) { px(xx, yy, 1, 1, "#d8a066"); px(xx, yy + 1, 1, road ? 1 : 2, k % 9 === 0 ? "#8a5a30" : "#b47c46"); px(xx, yy + (road ? 2 : 3), 1, 1, "#6a4026"); }
          else { px(xx, yy - 1, 1, 1, OUT2); px(xx, yy, 1, road ? 1 : 2, k % 6 === 3 ? "#8a5e36" : road ? "#b47c46" : "#8a5e36"); px(xx, yy + (road ? 1 : 2), 1, 1, OUT2); }
        }
        void x0;
      };
      // (the farther post first; the rails in front of the posts when the fence faces us, behind them when it doesn't)
      const far = Y2 < Y ? [X2, Y2] : [X, Y], near = Y2 < Y ? [X, Y] : [X2, Y2];
      if (!front) rails();
      post(far[0], far[1]); post(near[0], near[1]);
      if (front) rails();
    });
  }
  // the farm gate (world-lib3d gate()): two posts, three boards and a Z-brace, strap hinges on the first post; open: swung
  // back on its hinges, nearly edge-on beside the hinge post
  const GATE = ["#e8b47c", "#c08a52", "#8f6136", "#5e3d22"], IRON = ["#a6a8b6", "#5a5c6a"];
  function gateDiag(style, rot, open) {
    const { dx, dy, front } = runOf(rot, 24), two = style === "2d", q = (v) => (two ? R(v * 0.6) : v);
    const W = 70, H = 70, X = 34, Y = 40, X2 = X + q(dx), Y2 = Y + q(dy), ph = q(24);
    return raw(W, H, X, Y, (px) => {
      const post = (x, y) => { if (two) { px(x - 2, y - ph - 1, 4, ph + 1, OUT2); px(x - 1, y - ph, 2, ph, "#b47c46"); px(x, y - ph, 1, ph, "#8a5a30"); } else { px(x - 2, y - ph, 4, ph, "#8a5a30"); px(x - 2, y - ph, 1, ph, "#b47c46"); px(x + 1, y - ph, 1, ph, "#6a4026"); px(x - 3, y - ph - 1, 6, 1, "#6a4026"); } };
      const leaf = () => {
        const ex = open ? X + q(dx) * 0.22 + (front ? q(5) : -q(5)) : X2, ey = open ? Y + q(dy) * 0.22 + q(6) : Y2;
        const n = max(abs(ex - X), abs(ey - Y)) || 1;
        for (let i = 2; i <= n - 2; i++) {
          const t = i / n, xx = R(X + (ex - X) * t), yy = R(Y + (ey - Y) * t);
          for (const z of [7, 13, 19]) { const zz = q(z); if (two) { px(xx, yy - zz - 2, 1, 1, OUT2); px(xx, yy - zz - 1, 1, 2, GATE[1]); px(xx, yy - zz + 1, 1, 1, OUT2); } else { px(xx, yy - zz - 2, 1, 1, GATE[0]); px(xx, yy - zz - 1, 1, 2, GATE[1]); px(xx, yy - zz + 1, 1, 1, GATE[2]); } }
          const bz = q(6 + 13 * t); px(xx, yy - bz - 1, 1, 2, two ? GATE[2] : GATE[1]);   // the Z-brace
        }
        for (const z of [8, 18]) px(X + (ex > X ? 1 : -3), Y - q(z) - 1, 3, 1, front ? IRON[0] : IRON[1]);   // the hinges
      };
      const far = Y2 < Y ? [X2, Y2] : [X, Y], near = Y2 < Y ? [X, Y] : [X2, Y2];
      if (!front) leaf();
      post(far[0], far[1]); post(near[0], near[1]);
      if (front) leaf();
    });
  }
  // install the diagonals over the world library's registrations (S / E / N / W are passed straight to its painter)
  const DIAGS = { yard_fence: (st, sty, rot) => fenceDiag(sty, rot, "yard"), yard_roadFence: (st, sty, rot) => fenceDiag(sty, rot, "road"), yard_gate: (st, sty, rot) => gateDiag(sty, rot, st === "open") };
  function wrapDiagonals() {
    let all = true;
    for (const style of ["3d", "2d"]) for (const [name, diag] of Object.entries(DIAGS)) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) { all = false; continue; }
      if (e.painter._diag) continue;
      const old = e.painter, m = Object.assign({}, e.meta, { rots: ROTS8.slice(), diagonals: "art3d/lib-yard3d.js" });
      const p = (st, sty, rot, po) => (DIAG.includes(rot) ? diag(st, sty || style, rot) : old(st, sty, rot, po));
      p._diag = true;
      I.register(style, name, p, m);
    }
    return all;
  }
  V.YardLib = { fenceDiag, gateDiag };

  // ================================================================================================= THE YARD THINGS (models)
  const addPal = (o) => { for (const [k, r] of Object.entries(o)) if (r && !P[k]) P[k] = r; };
  addPal({
    fieldStone: ["#c8c2bc", "#a49c98", "#7e7676", "#565052"], shingle: ["#a88a6c", "#86684e", "#624a38", "#423024"], hayY: ["#fbe8a2", "#e8c86e", "#c2a04a", "#8a7032"],
    twine: ["#e8d4a6", "#c8b07e", "#a08a5a", "#6e5e3c"], troughW: ["#b49a7c", "#8e765c", "#6a5642", "#463a2e"], waterY: ["#bfe2f2", "#86c0e0", "#5a94c0", "#3a6a92"],
    iceY: ["#ffffff", "#e6f4fa", "#bcdcec", "#8cb4cc"], coopRed: ["#d0785e", "#a8543e", "#7c3a2e", "#52241e"], coopWhite: ["#fffaf0", "#ece2cc", "#c8baa0", "#988a72"],
    hen: ["#fff6ea", "#eee0cc", "#cfbea4", "#9e8c74"], comb: ["#ff8a7a", "#e2443e", "#ae2a2e", "#741c22"], beak: ["#ffd88a", "#f2b040", "#c88424", "#8a5a18"],
    dirt: ["#a88a6a", "#86684e", "#644c38", "#443226"], plaid: ["#e88070", "#c4523e", "#92362c", "#5e2018"], denim: ["#9cb4dc", "#6e88b8", "#4e6492", "#344466"],
    burlap: ["#e2c890", "#c4a66a", "#9a7e4a", "#6a5430"], castIron: ["#7a7886", "#54525e", "#3a3844", "#24222c"], splitWood: ["#f2d4a2", "#d8b07a", "#ae8452", "#7a5a34"],
    bark: ["#9a7a5e", "#76583e", "#56402c", "#3a2a1c"], apple: FH.PAL3.apple, wheelIron: ["#8e8c9a", "#5e5c6c", "#403e4c", "#28262e"],
  });
  for (const [k, r] of Object.entries(P)) if (r && !FH.PAL3[k]) FH.PAL3[k] = r;
  const def = (name, meta, build) => K.def(L, name, Object.assign({ mount: "floor", solid: true }, meta, { tags: ["yard", "outdoors"].concat(meta.tags || []) }), build);
  const top = (n) => n[2] > 0.5, front = (n) => n[1] > 0.5;
  const H = K.hash;
  const stoneTex = (u, v, seed) => { const course = 3.4, row = floor(v / course), fv = v - row * course, off = H(row, seed) * 5, cu = ((u + off) % 5 + 5) % 5; if (fv < 0.6 || cu < 0.6) return { m: "mortar" }; return (fv > course - 1 ? -0.18 : fv < 1.2 ? 0.18 : 0) + (H(floor((u + off) / 5), row + seed) - 0.5) * 0.3; };
  // a split log lying along x (its end grain showing where it faces us)
  function log(S, x0, x1, y, z, r, part, o = {}) { S.cylX(y, z, r, x0, x1, o.split ? "splitWood" : "bark", { part, tex: (x, yy, zz, n) => (abs(n[0]) > 0.6 ? (hypot(yy - y, zz - z) % 0.9 < 0.3 ? { m: "splitWood", a: -0.2 } : { m: "splitWood" }) : o.split && n[2] > 0.3 ? { m: "splitWood", a: 0.1 } : H(floor(x * 1.5), floor(zz * 2)) > 0.8 ? -0.2 : null) }); }

  // the well: a fieldstone curb, two oak posts carrying a little shingled gable roof, the windlass (an oak drum with its iron
  // crank) and the rope down to the bucket: up (hung at the curb) / down (the rope paid out, no bucket in sight)
  def("yard_well", { cat: "world/yard", label: "Well (stone curb, roof, windlass)", w: 30, d: 26, states: ["up", "down"], h: 42, interact: { label: "Draw water" }, tags: ["well", "water", "windlass", "bucket", "stone"],
    regionMap: { fieldStone: "stone", mortar: "stone2", oak: "wood", shingle: "wood2", iron: "metal", linen: "fabric", galv: "metal2", waterY: "contents" },
    palettes: { "red brick curb": { stone: "#965444" }, "grey shingles": { wood2: "#968e86" }, "painted white": { wood: "#ece2cc" } } }, (S, st) => {
    const cy = -13, rr = 11, up = st === "up";
    S.cyl(0, cy, rr, 0, 9, "fieldStone", { part: "curb", ry: rr * 0.85, cut: [K.shapes.Cyl(0, cy, rr - 2.4, (rr - 2.4) * 0.85, 2, 11)], tex: (x, y, z, n) => (top(n) ? { m: "fieldStone", a: H(floor(atan2(y - cy, x) * 3), 1) * 0.3 } : stoneTex(atan2(y - cy, x) * rr, z, 3)) });
    S.cyl(0, cy, rr - 2.6, 2, 4, "waterY", { part: "water", ry: (rr - 2.6) * 0.85, flat: true, a: 0.3 });
    for (const s of [-1, 1]) { S.box(s * (rr + 0.6) - 1.2, s * (rr + 0.6) + 1.2, cy - 1.2, cy + 1.2, 0, 32, "oak", { part: "post" + s, grain: "z" }); S.add(S.turned(Box(s * rr - 1, s * rr + 1, cy - 0.8, cy + 0.8, 20, 28), "y", [s * (rr + 0.6), cy, 26], s * 0.7), "oak", { part: "brace" + s }); }
    // the roof: two planes of shingles over a ridge, the gable ends open
    S.fn([-rr - 4, cy - 11, 30, rr + 4, cy + 11, 40], (x, y, z) => { const zr = 39.2 - abs(y - cy) * 0.72; return max(abs(x) - rr - 3.6, max(abs(y - cy) - 10.6, max(zr - 1.3 - z, z - zr))); }, "shingle", { part: "roof", tex: (x, y, z, n) => (n[2] > 0.2 ? (floor(abs(y - cy) * 1.1) % 2 === 0 ? -0.22 : floor(x / 2.4 + (floor(abs(y - cy) * 1.1) % 2) * 0.5) % 2 === 0 ? 0.08 : null) : null) });
    S.box(-rr - 4, rr + 4, cy - 0.7, cy + 0.7, 38.4, 39.8, "oak", { part: "ridge" });
    // the windlass and its crank, the rope
    S.cylX(cy, 24, 1.8, -rr + 1, rr - 1, "oak", { part: "drum", tex: (x, y, z, n) => (abs(x) < 4 ? (floor(x * 2) % 2 ? { m: "linen", a: -0.1 } : { m: "linen" }) : null) });
    S.rod([rr + 1.8, cy, 24], [rr + 1.8, cy + 3.2, 21], 0.4, "iron", { part: "crank" }); S.rod([rr + 1.8, cy + 3.2, 21], [rr + 3.8, cy + 3.2, 21], 0.45, "oak", { part: "handle" });
    if (up) { S.rod([0, cy + 1.6, 23], [0, cy + 1.6, 15], 0.28, "linen", { part: "rope" }); K.vessel(S, 0, cy + 1.6, 2.4, 9.6, 14.6, "galv", { t: 0.4, part: "bucket", prof: (t) => 0.85 + 0.15 * t, tex: (x, y, z) => (abs(z - 11) < 0.3 || abs(z - 13.6) < 0.3 ? -0.2 : null) }); S.torus(0, cy + 1.6, 14.8, 2.2, 0.2, "x", "iron", { part: "bail", clip: [Box(-3, 3, cy - 2, cy + 5, 14.6, 18)] }); }
    else S.rod([0, cy + 1.6, 23], [0, cy + 1.6, 4], 0.28, "linen", { part: "rope" });
  });
  if (!FH.PAL3.mortar) FH.PAL3.mortar = P.mortar;
  // the woodpile: split stove wood stacked between two pairs of stakes, end grain to us; full / half / low; any length
  const WOOD = (n, len) => { const out = []; for (let r = 0; r < n; r++) for (let i = 0; i < len; i++) out.push([i, r]); return out; };
  def("yard_woodpile", { cat: "world/yard", label: "Woodpile (between stakes)", w: 34, d: 9, states: ["full", "half", "low"], h: 18, params: { w: { def: 34, min: 14, max: 80, step: 2 } }, tags: ["woodpile", "firewood", "logs", "stove wood", "winter"],
    regionMap: { splitWood: "wood", bark: "wood2", oak: "wood3" }, palettes: { "birch": { wood2: "#e8e4dc" }, "weathered": { wood: "#c8b49a", wood2: "#8e8070" } } }, (S, st) => {
    const w = CUR.w || 34, hw = w / 2, rows = st === "full" ? 6 : st === "half" ? 4 : 2, cy = -4.5;
    for (const s of [-1, 1]) for (const dy of [-3.4, 3.4]) S.box(s * (hw - 0.6) - 0.6, s * (hw - 0.6) + 0.6, cy + dy - 0.6, cy + dy + 0.6, 0, 17, "oak", { part: "stake" + s + dy });
    const n = floor((w - 3) / 3.1);
    for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) { const x = -hw + 2.2 + i * 3.1 + (r % 2) * 1.55, z = 1.5 + r * 2.7; S.cylY(x, z, 1.5, cy - 4, cy + 4, H(i, r) > 0.4 ? "splitWood" : "bark", { part: "w" + r + "_" + i, prof: null, tex: (px, py, pz, nn) => (abs(nn[1]) > 0.6 ? (hypot(px - x, pz - z) % 0.8 < 0.25 ? -0.25 : { m: "splitWood", a: 0.08 }) : null) }); }
  });
  // the chopping block: a big stump, the axe bitten into it (or not), split pieces and chips round it
  def("yard_chopBlock", { cat: "world/yard", label: "Chopping block (and axe)", w: 18, d: 14, states: ["axe", "bare"], h: 14, interact: { label: "Split some kindling" }, tags: ["chopping block", "stump", "axe", "kindling", "firewood", "chores"],
    regionMap: { bark: "wood", splitWood: "wood2", hickory: "wood3", steelK: "metal" }, palettes: { "oak stump": { wood: "#8a5a30" }, "red axe head": { metal: "#c4523e" } } }, (S, st) => {
    const cy = -7;
    S.cyl(0, cy, 5, 0, 7, "bark", { part: "stump", prof: (t) => (t < 0.15 ? 1.15 - t : 1), tex: (x, y, z, n) => (top(n) ? (hypot(x, y - cy) % 1.2 < 0.35 ? { m: "splitWood", a: -0.15 } : abs(x - y + cy) < 0.3 ? -0.3 : { m: "splitWood" }) : floor(atan2(y - cy, x) * 5) % 2 ? -0.12 : null) });
    if (st === "axe") { S.add(S.turned(Box(-0.4, 0.4, cy - 2.4, cy + 0.8, 6, 9.4), "y", [0, cy, 7], 0.2), "steelK", { part: "head", tex: (x, y, z) => (z < 7.6 ? 0.25 : null) }); S.rod([0.4, cy + 0.4, 9], [5.6, cy + 0.6, 17.6], 0.6, "hickory", { part: "helve" }); }
    for (const [x, y, a] of [[-8, -1, 0.3], [7.4, -2, -0.5], [-6, -11, 1.2]]) S.add(S.turned(Box(-2.6, 2.6, -0.9, 0.9, 0, 1.6), "z", [0, 0, 0], a), "splitWood", { part: "piece" + x });
    for (let i = 0; i < 8; i++) S.box(-7 + i * 2, -6.2 + i * 2, cy - 5 + (i * 3) % 7, cy - 4.4 + (i * 3) % 7, 0, 0.6, "splitWood", { part: "chip" + i });
  });
  if (!FH.PAL3.steelK) FH.PAL3.steelK = ["#eef2f8", "#c2c8d4", "#8e96a6", "#5c6272"];
  if (!FH.PAL3.hickory && P.hickory) FH.PAL3.hickory = P.hickory;
  // the wheelbarrow: a plank tray on two handles, the iron-tyred wheel in front, two legs; empty / dirt / hay / apples / firewood
  def("yard_wheelbarrow", { cat: "world/yard", label: "Wheelbarrow", w: 14, d: 30, states: ["empty", "dirt", "hay", "apples", "firewood"], h: 14, interact: { label: "Push the wheelbarrow" }, tags: ["wheelbarrow", "barrow", "garden", "chores", "hay", "apples"],
    regionMap: { coopRed: "paint", oak: "wood", wheelIron: "metal", dirt: "contents", hayY: "contents2", apple: "contents3", splitWood: "contents4" }, palettes: { "green barrow": { paint: "#6e925e" }, "plain oak": { paint: "#b47c46" } } }, (S, st) => {
    // (the wheel at the front, +y; the handles back at −y)
    const y0 = -24, y1 = -6, zt = 6, zb = 11;
    S.fn([-7, y0, zt - 1, 7, y1, zb], (x, y, z) => { const t = (y - y0) / (y1 - y0), hw = 4.2 + (z - zt) * 0.5 - t * 0.6; return max(max(abs(x) - hw, max(y0 - y, y - y1 + (z - zt) * 0.4)), max(zt - z, z - zb)); }, "coopRed", { part: "tray", cut: [K.shapes.Fn([-6, y0 + 1, zt, 6, y1 - 0.5, zb + 1], (x, y, z) => { const t = (y - y0) / (y1 - y0), hw = 3.4 + (z - zt) * 0.5 - t * 0.6; return max(max(abs(x) - hw, max(y0 + 1 - y, y - y1 + 1.2 + (z - zt) * 0.4)), zt + 0.8 - z); })], tex: (x, y, z, n) => (abs(n[0]) > 0.5 || n[1] > 0.5 ? (floor(z * 1.2) % 2 ? -0.1 : 0.05) : null) });
    for (const s of [-1, 1]) { S.rod([s * 3.4, -30, 8.6], [s * 3, -3, zt + 0.6], 0.55, "oak", { part: "handle" + s }); S.rod([s * 3.2, -18, zt], [s * 3.4, -18, 0], 0.5, "oak", { part: "leg" + s }); }
    S.cylX(-2.4, 3.4, 3.4, -1, 1, "wheelIron", { part: "wheel", cut: [K.shapes.Fn([-2, -6, 0, 2, 1, 7], (x, y, z) => { const r = hypot(y + 2.4, z - 3.4); return max(r - 2.6, -(abs(atan2(z - 3.4, y + 2.4) % (PI / 3)) - 0.3)); })] });
    S.cylX(-2.4, 3.4, 0.6, -1.4, 1.4, "oak", { part: "hub" });
    const fill = { dirt: "dirt", hay: "hayY", apples: "apple", firewood: "splitWood" }[st];
    if (fill === "apple") for (let i = 0; i < 9; i++) S.ell(-2.2 + (i % 3) * 2.2, y0 + 5 + floor(i / 3) * 4, zb - 0.6 + (i % 2) * 0.6, 1.3, 1.3, 1.2, "apple", { part: "ap" + i, d: 2 });
    else if (fill === "splitWood") for (let i = 0; i < 6; i++) S.cylY(-2 + (i % 3) * 2, zb - 1 + floor(i / 3) * 1.8, 1, y0 + 3, y1 - 4, "splitWood", { part: "fw" + i, tex: (x, y, z, n) => (abs(n[1]) > 0.6 ? -0.15 : null) });
    else if (fill) S.ell(0, (y0 + y1) / 2 - 1, zb - 0.4, 4.6, 8, fill === "hayY" ? 3 : 1.8, fill, { part: "load", tex: (x, y, z) => (fill === "hayY" ? (floor(x * 2 + y * 0.5) % 2 ? 0.15 : -0.1) : H(floor(x * 2), floor(y * 2)) > 0.7 ? -0.2 : null) });
  });
  // the hay bale (a horse-press bale tied with twine) / three stacked
  def("yard_hayBale", { cat: "world/yard", label: "Hay bale", w: 22, d: 12, states: ["one", "stacked"], h: 12, tags: ["hay", "bale", "straw", "barn", "feed", "fall"], regionMap: { hayY: "contents", twine: "fabric" },
    palettes: { "straw": { contents: "#f2dc8a" }, "old hay": { contents: "#c8b06a" } } }, (S, st) => {
    const bale = (x, y, z, ang, part) => { const sh = Box(x - 9, x + 9, y - 5, y + 5, z, z + 8, 1.2); S.add(ang ? S.turned(sh, "z", [x, y, z], ang) : sh, "hayY", { part, tex: (px, py, pz, n) => { const along = abs(n[0]) > 0.6 ? null : (abs(px - x - 4) < 0.35 || abs(px - x + 4) < 0.35) ? { m: "twine" } : null; if (along) return along; if (abs(n[0]) > 0.6) return H(floor(py * 2), floor(pz * 2)) > 0.5 ? 0.15 : -0.12; return floor(px * 1.6 + pz * 0.4) % 2 ? 0.12 : -0.1; } }); };
    if (st === "stacked") { bale(-6, -6, 0, 0, "b1"); bale(10, -6, 0, 0, "b2"); bale(2, -6, 8, 0.08, "b3"); }
    else bale(0, -6, 0, 0, "b1");
    for (let i = 0; i < 6; i++) S.rod([-11 + i * 4, 0.6, 0.1], [-10 + i * 4 + (i % 2), 1.8, 0.1], 0.25, "hayY", { part: "straw" + i });
  });
  // the water trough: plank sides and iron bands (or a hewn log), water in it / empty / skinned with ice
  def("yard_trough", { cat: "world/yard", label: "Water trough", w: 30, d: 12, states: ["water", "empty", "ice"], h: 8, interact: { label: "Splash" }, tags: ["trough", "water", "horses", "cows", "animals", "drink"],
    regionMap: { troughW: "wood", wheelIron: "metal", waterY: "contents", iceY: "contents2" }, palettes: { "galvanised": { wood: "#b4bec6" }, "red": { wood: "#a8543e" } } }, (S, st) => {
    const cy = -6;
    S.box(-15, 15, cy - 6, cy + 6, 1.2, 8, "troughW", { part: "trough", grain: "x", cut: [Box(-13.8, 13.8, cy - 4.8, cy + 4.8, 2.4, 9)], tex: (x, y, z, n) => (abs(x - 9) < 0.5 || abs(x + 9) < 0.5 ? { m: "wheelIron", a: n[1] > 0.5 ? 0.1 : 0 } : floor(z / 2.2) !== floor((z + 0.3) / 2.2) ? -0.25 : null) });
    for (const x of [-11, 11]) S.box(x - 1.6, x + 1.6, cy - 6.6, cy + 6.6, 0, 1.4, "troughW", { part: "skid" + x });
    if (st === "water") S.box(-13.8, 13.8, cy - 4.8, cy + 4.8, 2.4, 6.4, "waterY", { part: "water", flat: true, a: 0.5, tex: (x, y, z, n) => (top(n) && abs(x - y * 0.6 - 3) < 0.6 ? 0.3 : null) });
    if (st === "ice") S.box(-13.8, 13.8, cy - 4.8, cy + 4.8, 2.4, 6.6, "iceY", { part: "ice", flat: true, a: 0.6, tex: (x, y, z, n) => (top(n) && (abs(x - y * 0.8) < 0.3 || abs(x + 6 + y * 0.3) < 0.25) ? -0.3 : null) });
  });
  // the chicken coop: a little red house on legs, a slanting shingled roof, a nest box on its side with a lifting lid, a
  // pop-hole door and its ramp; door open (a hen standing at it) / shut
  def("yard_coop", { cat: "world/yard", label: "Chicken coop", w: 36, d: 28, states: ["open", "shut"], h: 34, interact: { label: "Look for eggs" }, tags: ["chicken coop", "hen house", "chickens", "eggs", "nest box"],
    regionMap: { coopRed: "paint", coopWhite: "trim", shingle: "wood2", oak: "wood", hen: "contents", comb: "detail", beak: "detail2", iron: "metal" },
    palettes: { "whitewashed": { paint: "#ece2cc", trim: "#a8543e" }, "weathered grey": { paint: "#968e86" }, "green": { paint: "#6e925e" } } }, (S, st) => {
    const cy = -14, open = st === "open", y0 = cy - 11, y1 = cy + 11;
    for (const x of [-13, 13]) for (const y of [y0 + 1.5, y1 - 1.5]) S.box(x - 1, x + 1, y - 1, y + 1, 0, 8, "oak", { part: "leg" + x + y });
    S.box(-14, 14, y0, y1, 8, 26, "coopRed", { part: "house", tex: (x, y, z, n) => { if (front(n) && abs(x + 6) < 2.6 && z > 9 && z < 15.6) return open ? { c: "#2a2236" } : { m: "coopRed", a: floor(x) % 2 ? -0.15 : 0.05 }; if (front(n) && abs(x - 6) < 3.2 && abs(z - 19) < 2.6) return abs(x - 6) < 2.8 && abs(z - 19) < 2.2 ? { m: "iron", a: (floor(x * 2) + floor(z * 2)) % 2 ? -0.2 : 0.2 } : { m: "coopWhite" }; return (abs(n[0]) > 0.5 || n[1] > 0.5) && floor(z / 2.4) !== floor((z + 0.35) / 2.4) ? -0.22 : null; } });
    for (const x of [-14, 14]) S.box(x - 0.6, x + 0.6, y1 - 0.6, y1 + 0.6, 8, 26, "coopWhite", { part: "corner" + x });
    // the roof slants from the back (high) to the front (low)
    S.fn([-16, y0 - 2, 25, 16, y1 + 3, 34], (x, y, z) => { const zr = 32.6 - (y - y0 + 2) * 0.27; return max(abs(x) - 15.6, max(max(y0 - 2 - y, y - y1 - 3), max(zr - 1.2 - z, z - zr))); }, "shingle", { part: "roof", tex: (x, y, z, n) => (n[2] > 0.3 ? (floor((y - y0) * 0.9) % 2 === 0 ? -0.2 : null) : null) });
    // the nest box on the right side with its lid
    S.box(14, 19, cy - 6, cy + 4, 12, 19, "coopRed", { part: "nest", grain: "y" }); S.add(S.turned(Box(14, 19.6, cy - 6.4, cy + 4.4, 19, 19.8), "y", [14, cy, 19], -0.25), "shingle", { part: "nestlid" });
    // the ramp to the pop hole
    S.add(S.turned(Box(-8.6, -3.4, y1, y1 + 12, 0, 0.8), "x", [-6, y1, 8.4], -0.62), "oak", { part: "ramp", tex: (x, y, z, n) => (n[2] > 0.3 && floor(y * 0.7) % 2 ? 0.25 : null) });
    if (open) {   // a hen at the door
      const hx = -6, hy = y1 + 1.4, hz = 9;
      S.ell(hx, hy, hz + 2.4, 2, 1.6, 1.8, "hen", { part: "hen", tex: (x, y, z) => (z < hz + 1.6 ? -0.1 : null) }); S.ell(hx + 0.4, hy + 1.4, hz + 4.4, 0.9, 0.9, 1, "hen", { part: "hen" });
      S.ell(hx + 0.4, hy + 1.2, hz + 5.4, 0.5, 0.3, 0.5, "comb", { part: "comb", d: 3 }); S.rod([hx + 0.4, hy + 2.2, hz + 4.4], [hx + 0.4, hy + 3, hz + 4.1], 0.25, "beak", { part: "beak", d: 3 });
    }
  });
  // the garden scarecrow: a post and crossbar, a plaid shirt stuffed with straw, overalls, a burlap-sack head with a stitched
  // smile, a battered straw hat; it sways a little in the wind (4 frames on the shared clock)
  const SWAY = ["still", "sway1", "sway2", "sway3"], SW = [0, 0.06, 0, -0.06];
  def("yard_scarecrow", { cat: "world/garden", label: "Garden scarecrow", w: 18, d: 8, states: SWAY, anim: { still: { frames: SWAY, fps: 2 } }, h: 40, interact: { label: "Say hello to the scarecrow" }, tags: ["scarecrow", "garden", "crows", "straw", "fall", "harvest"],
    regionMap: { plaid: "fabric", denim: "fabric2", burlap: "fabric3", hayY: "contents", oak: "wood", straw: "detail", ink: "detail2" },
    palettes: { "blue plaid": { fabric: "#6e88b8" }, "green plaid": { fabric: "#6e925e" }, "pumpkin head": { fabric3: "#f0902e" } } }, (S, st, C) => {
    const cy = -4, a = SW[SWAY.indexOf(st) & 3] || 0, rot = (sh) => S.turned(sh, "y", [0, cy, 0], a), add = (sh, m, o) => S.add(rot(sh), m, o);
    add(K.shapes.Rod([0, cy, 0], [0, cy, 34], 0.8), "oak", { part: "post" });
    add(K.shapes.Rod([-9, cy, 25], [9, cy, 25], 0.7), "oak", { part: "bar" });
    add(Box(-4.2, 4.2, cy - 2.4, cy + 2.4, 15, 26), "plaid", { part: "shirt", tex: (x, y, z) => ((floor(x / 1.4) + floor(z / 1.4)) % 2 ? -0.18 : abs(x % 2.8) < 0.3 ? { m: "plaid", a: 0.3 } : null) });
    for (const s of [-1, 1]) { add(Box(s * 4 - (s < 0 ? 4.6 : 0), s * 4 + (s > 0 ? 4.6 : 0), cy - 1.6, cy + 1.6, 23.2, 26.6), "plaid", { part: "sleeve" + s, tex: (x, y, z) => ((floor(x / 1.4) + floor(z / 1.4)) % 2 ? -0.18 : null) }); add(K.shapes.Ell(s * 9.6, cy, 24.6, 1.4, 1, 1.2), "hayY", { part: "cuff" + s, tex: (x, y, z) => (floor(x * 3) % 2 ? 0.2 : -0.1) }); }
    add(Box(-4, 4, cy - 2.2, cy + 2.2, 8, 17), "denim", { part: "overalls", tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - 14) < 2 && abs(x) < 2 ? -0.15 : abs(x) < 0.3 ? -0.2 : null) });
    for (const s of [-1, 1]) add(K.shapes.Rod([s * 1.8, cy, 8.4], [s * 2.2, cy, 3], 1.1), "denim", { part: "leg" + s });
    add(K.shapes.Ell(0, cy, 30, 3.2, 2.8, 3.4), "burlap", { part: "head", tex: (x, y, z, n) => { if (n[1] < 0.4) return null; if ((abs(x + 1.2) < 0.45 || abs(x - 1.2) < 0.45) && abs(z - 30.8) < 0.45) return { m: "ink", d: 3 }; if (abs(z - 28.8 - abs(x) * 0.25) < 0.3 && abs(x) < 1.8) return { m: "ink", d: 2 }; return floor(x * 2 + z * 2) % 3 === 0 ? -0.1 : null; } });
    add(K.shapes.Cyl(0, cy, 6, 6, 32.4, 33.2), "straw", { part: "brim", tex: (x, y, z) => (floor(hypot(x, y - cy) * 2) % 2 ? 0.12 : -0.1) }); add(K.shapes.Cyl(0, cy, 3, 3, 33.2, 36), "straw", { part: "crown" });
  });
  if (!FH.PAL3.straw && P.straw) FH.PAL3.straw = P.straw;
  // the yard pump: a cast-iron pitcher pump on a plank platform over the cistern, its long handle, a bucket under the spout;
  // idle / pumping (the handle down, water running: 3 frames)
  const PUMPS = ["idle", "pumping", "pumping1", "pumping2"];
  def("yard_pump", { cat: "world/yard", label: "Yard pump (cast iron)", w: 20, d: 16, states: PUMPS, anim: { pumping: { frames: ["pumping", "pumping1", "pumping2"], fps: 6 } }, h: 24, interact: { label: "Pump some water" }, tags: ["pump", "water", "cistern", "well", "bucket", "chores"],
    regionMap: { castIron: "metal", oak: "wood", galv: "metal2", waterY: "contents" }, palettes: { "green paint": { metal: "#5e8a5a" }, "red paint": { metal: "#a8543e" } } }, (S, st, C) => {
    const cy = -8, pumping = st !== "idle", f = PUMPS.indexOf(st) - 1;
    S.box(-9, 9, cy - 7, cy + 7, 0, 1.6, "oak", { part: "platform", grain: "x", tex: (x, y, z, n) => (top(n) && abs((x + 9) % 3.6) < 0.3 ? -0.3 : null) });
    S.cyl(0, cy - 2, 2.2, 1.6, 14, "castIron", { part: "barrel", prof: (t) => (t < 0.1 ? 1.3 : t > 0.85 ? 1.15 : 1), tex: (x, y, z, n, c) => K.gloss(c, n, 0.2) });
    S.cyl(0, cy - 2, 2.6, 14, 15.6, "castIron", { part: "cap" });
    S.add(S.turned(K.shapes.Rod([0, cy - 0.4, 11], [0, cy + 4.6, 9.8], 0.9), "z", [0, cy, 11], 0), "castIron", { part: "spout", r1: 0.7 });
    const ang = pumping ? [0.3, -0.35, 0][f] ?? 0 : 0.45;
    S.add(S.turned(K.shapes.Rod([0, cy - 3.6, 15], [0, cy - 13, 15 + 6], 0.6), "x", [0, cy - 3.6, 15], ang), "castIron", { part: "handle" });
    K.vessel(S, 0, cy + 4.6, 2.6, 1.6, 6.4, "galv", { t: 0.4, part: "bucket", prof: (t) => 0.85 + 0.15 * t, tex: (x, y, z) => (abs(z - 3) < 0.3 || abs(z - 5.6) < 0.3 ? -0.2 : null) });
    if (pumping) { S.bill(0, cy + 4.6, 6.6, 3, 4, (u, v) => (v > 3 || abs(u) > 0.6 + v * 0.1 ? null : (v + f) % 3 === 0 ? "#e6f6ff" : "#8cc8ea"), { bias: 3 }); S.cyl(0, cy + 4.6, 2.1, 4.8, 5.6, "waterY", { part: "water", flat: true, a: 0.5 }); }
  });

  // ================================================================================================= REGISTER
  // (the params read while a piece builds: the woodpile's length)
  let CUR = {};
  const SIZED = { yard_woodpile: { w: { def: 34, min: 14, max: 80, step: 2 } } };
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
  if (root.document) {
    register("3d"); if (!register("2d")) { let n = 0; const t = setInterval(() => { if (register("2d") || ++n > 400) clearInterval(t); }, 50); }
    if (!wrapDiagonals()) { let n = 0; const t = setInterval(() => { if (wrapDiagonals() || ++n > 400) clearInterval(t); }, 50); }
  }
  V.YardLib.names = () => K.LIBS[L];
})(typeof window !== "undefined" ? window : globalThis);
