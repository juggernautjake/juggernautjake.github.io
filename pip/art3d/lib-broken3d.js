// Broken building parts (TEX batch, 2026-10-06; the owner: "We need broken versions of stuff too … broken boards and walls and
// floors and windows"): damage for the STRUCTURE — openings, floors, walls, stairs, roofs and fences — in both styles, as
// states / params of pieces that plug into the structure system the way the sound ones do:
//   - every window and door of the structure library (art3d/lib-structure3d.js, lib-openings3d.js) gets a broken twin,
//     `<name>_broken`: the same piece (same params, states, regions, presets, fit, z) painted with a damage layer over it —
//     windows: cracked / broken / shattered / boarded / boarded_broken (cracks from an impact, holes with lit shard edges,
//     broken muntins, glass on the sill, planks nailed across); doors: split_frame / kicked_in / rotten / boarded. They are
//     kind window / door, so the editor's openings tool lists them and the building compiler places them like any other.
//   - op_collapsed: a walk-through hole broken in a wall (an opening like the cased ones): ragged plaster, snapped lath and
//     studs round it, the next room beyond, rubble on the floor (S face-on; E / W from above).
//   - floor damage, flat floor decals at any of the 8 yaws: dmg_floor_boards (cracked / broken / missing / hole: broken
//     boards along the board grid, splintered ends, the joists and the dark beneath), dmg_floor_sag (sagging boards),
//     dmg_rubble (plaster chunks, lath sticks, dust).
//   - wall damage, wall decals: dmg_wall_lath (plaster broken away revealing the lath: small / large / through),
//     dmg_wall_hole (a hole through the wall: small / large / collapsed, with rubble at its foot).
//   - stairs: dmg_stair_step (a step: sound / cracked / broken / missing), dmg_stair_railing (sound / loose / broken /
//     collapsed: missing balusters, a snapped, sagging handrail, a baluster on the floor); 8 yaws.
//   - roofs: dmg_roof (a roof slope: sound / sagging / holed / collapsed: missing shingles, holes onto the rafters).
//   - fences: dmg_fence_rail (the yard's post-and-two-rail) and dmg_fence_picket: sound / leaning / broken / collapsed; 8 yaws.
//   - damage LAYERS for floors (transparent overlay materials for a floor's paint layers, shared/materials-lib.js format, so they
//     sit over any floor material): ov_floor_cracks, ov_missing_boards (matches the boards' width and run), ov_floor_holes;
//     roof materials with damage: rf_shingle, rf_thatch.
// Everything is painted with the interior kit (Village.Interior.kit.buf) through the structure library's machinery
// (Village.StructLib.piece / paint / metaOf / kit), registered in BOTH styles here (the 3D look and the 2D look at 0.6),
// recolourable by region (wood, trim, metal, boards, shard, void, joist, plaster, lath, roof …) with presets.
//   Village.BrokenLib = { NAMES, ready, WIN, DOOR }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const BL = V.BrokenLib = V.BrokenLib || {};
  const { abs, min, max, floor, ceil, sin, cos, hypot, round, sqrt, PI, atan2 } = Math;
  const TAU = PI * 2;

  function boot() {
    const SL = V.StructLib, I = V.Interior;
    if (BL.ready || !SL || !SL.ready || !SL.kit || !SL.box || !I || !I.register || !I.kit || !I.kit.LOOK2) return false;
    const K = I.kit, X = SL.kit, { flat, turn, hash, md } = X, box = SL.box;
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
    const ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];

    // ---------------------------------------------------------------------------------------------- ramps
    const RAMPS = {
      shardGlass: ["#ffffff", "#e2f2f6", "#a8c8d4", "#6c8e9c"], voidDark: ["#4a3e46", "#30282e", "#201a20", "#140f14"],
      joistWood: ["#9c7a58", "#7a5c40", "#5a422e", "#3c2c20"], lathWood: ["#e8cc98", "#ccac76", "#a68452", "#76593a"],
      studWood: ["#c49a6a", "#a07a4e", "#7a5a38", "#523c26"], boardsWeathered: ["#c4bab0", "#9c928a", "#746c66", "#4e4846"],
      nailRust: ["#b07a5a", "#8a5a40", "#64402e", "#42291e"], rubblePlaster: ["#f2e6cc", "#dccaa6", "#b8a27e", "#8a785c"],
      shingleWood: ["#c0a07a", "#9c7c5a", "#765c42", "#4e3e2e"], thatchStraw: ["#e8c87e", "#cca45a", "#a07c3e", "#6e5428"],
      rafterWood: ["#a8825c", "#86643e", "#62482c", "#40301e"], fenceWood: ["#cab8a2", "#a4927c", "#7c6c5c", "#544a40"],
      picketWhite: ["#fffaf0", "#ece2cc", "#c8baa0", "#988a72"], floorOak: ["#dcac74", "#b8864e", "#8e6234", "#5e3e20"],
      plasterWall: ["#f8eed6", "#e6d6b2", "#c8b48c", "#9c8866"], brickBack: ["#c87c62", "#a25c46", "#7a4032", "#502a22"],
    };
    for (const [k, r] of Object.entries(RAMPS)) { if (!(k in K.MAT)) K.MAT[k] = r; if (K.LOOK2.pal && !(k in K.LOOK2.pal)) K.LOOK2.pal[k] = r; }

    const NAMES = [], WIN = [], DOOR = [];
    const piece = (name, d) => { SL.piece(name, Object.assign({ lib: "broken", era: "1890s" }, d)); NAMES.push(name); };

    // ---------------------------------------------------------------------------------------------- shapes
    // a ragged outline round (cx, cy): n points, radius rx × ry, each pulled in by up to `rough`
    function jag(cx, cy, rx, ry, n, seed, rough) {
      const P = []; rough = rough ?? 0.45;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU + hash(seed, i) * 0.3, r = 1 - rough * hash(i * 7.31 + seed, seed * 1.7 + i * 0.37) * (i % 2 ? 1 : 0.45); P.push([cx + cos(a) * rx * r, cy + sin(a) * ry * r]); }
      return P;
    }
    function inPoly(x, y, P) { let inside = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; } return inside; }
    function edgeDist(x, y, P) { let d = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L, 0, 1); d = min(d, hypot(x - a[0] - t * dx, y - a[1] - t * dy)); } return d; }
    // where an edge faces (for the light from the upper left): the outward normal of the nearest edge, dotted with the light
    function edgeFacing(x, y, P) { let d = 1e9, n = [0, 0]; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i], dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / L, 0, 1), e = hypot(x - a[0] - t * dx, y - a[1] - t * dy); if (e < d) { d = e; const l = sqrt(L); n = [dy / l, -dx / l]; } } return n; }
    // a crack: a jittered polyline from (x, y) heading a for len, drawn as pixels (light, with its dark lower side in 3D)
    function crackPts(x, y, a, len, seed, step) {
      const P = [[x, y]]; step = step || 2.5;
      for (let s = step, i = 0; s <= len; s += step, i++) { a += (hash(seed, i) - 0.5) * 0.9; x += cos(a) * step; y += sin(a) * step; P.push([x, y]); }
      return P;
    }
    function drawCrack(B, P, light, dark, clip) {
      for (let i = 1; i < P.length; i++) {
        const [x0, y0] = P[i - 1], [x1, y1] = P[i];
        if (clip && (!clip(x0, y0) || !clip(x1, y1))) break;
        if (dark && B.three) B.line(x0 + 0.5 / B.k, y0 + 0.5 / B.k, x1 + 0.5 / B.k, y1 + 0.5 / B.k, dark);
        B.line(x0, y0, x1, y1, light);
      }
    }
    // a plank across (x0, y0) → (x1, y1), wid thick: grain along it, a lit upper edge, nails near its ends
    function plank(B, R, nail, x0, y0, x1, y1, wid, seed) {
      const L = hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L, nx = -uy, ny = ux, hw = wid / 2;
      const pts = [[x0 + nx * hw, y0 + ny * hw], [x1 + nx * hw, y1 + ny * hw], [x1 - nx * hw, y1 - ny * hw], [x0 - nx * hw, y0 - ny * hw]];
      B.poly(pts, (x, y, XX, Y) => {
        const s = (x - x0) * ux + (y - y0) * uy, w = (x - x0) * nx + (y - y0) * ny, up = ny > 0 ? -w : w;   // (up: toward the top of the screen)
        let a = 0.52 + (hash(floor(s / 9) + seed, seed) - 0.5) * 0.1;
        if (B.three) { const wave = sin(s * 0.23 + w * 1.6 + seed) + sin(s * 0.07 + seed * 2); if (abs(wave) < 0.18) a -= 0.22; else if (wave > 1.45) a += 0.2; }
        else if (hash(floor(s / 5) + seed * 13, floor(w + hw)) > 0.86 && md(floor(s), 5) < 3) a -= 0.24;
        if (up > hw - 1 / B.k * 1.1) a = 0.84; else if (up < -hw + 1 / B.k * 1.1) a = 0.24;
        return B.tone(R, a, XX, Y);
      });
      for (const t of [2.2, L - 2.2]) { const px = x0 + ux * t, py = y0 + uy * t; for (const o of [-hw * 0.45, hw * 0.45]) B.set(px + nx * o, py + ny * o, nail[2]); }
    }

    // ================================================================================================ WINDOWS, broken
    // the base window painted as it is, then the damage on a second buffer of the same world size laid over it
    const WIN_DMG = ["cracked", "broken", "shattered", "boarded", "boarded_broken"];
    function overlay(base, look, W, H, draw) {
      const B = K.buf(look, W, H);
      draw(B);
      const ov = B.canvas(), c = root.document.createElement("canvas"); c.width = base.c.width; c.height = base.c.height;
      const g = c.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(base.c, 0, 0); g.drawImage(ov, 0, 0);
      return Object.assign({}, base, { c });
    }
    function glassDamage(B, M, R, s, g, dmg, seed) {
      const { x: gx, y: gy, w: gw, h: gh } = g, q = 1 / B.k, inG = (x, y) => x >= gx && x <= gx + gw && y >= gy && y <= gy + gh;
      const hits = dmg === "cracked" ? 1 : dmg === "broken" || dmg === "boarded_broken" ? 1 : 3, holes = [];
      for (let i = 0; i < hits; i++) {
        const ix = gx + gw * (0.25 + 0.5 * hash(seed + i, 3)), iy = gy + gh * (0.2 + 0.55 * hash(seed + i, 7));
        if (dmg !== "cracked") { const r = min(gw, gh) * (dmg === "shattered" ? 0.2 + 0.1 * hash(i, seed) : 0.22); holes.push(jag(ix, iy, r * 1.1, r, 11, seed + i * 5, 0.5)); }
        // the cracks running out from the hit (a ring round it for a break)
        // (the 2D look at 0.6: fewer, shorter cracks, or they read as a white blot)
        const rays = (dmg === "cracked" ? 6 : 5) - (B.three ? 0 : 2);
        for (let k = 0; k < rays; k++) {
          const a = (k / rays) * TAU + hash(seed + i, k) * 0.8, len = min(gw, gh) * (0.35 + 0.45 * hash(k + i * 3, seed)) * (B.three ? 1 : 0.7);
          drawCrack(B, crackPts(ix, iy, a, len, seed * 3 + k + i * 11, 2.2), R.shard[0], R.shard[2], inG);
        }
        if (dmg === "cracked" && B.three) { const ring = jag(ix, iy, 3.2, 2.8, 8, seed + 9, 0.3); for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; if (inG(a[0], a[1]) && inG(b[0], b[1])) B.line(a[0], a[1], b[0], b[1], R.shard[0]); } }
      }
      // the holes: the view through (the muntins stay), a lit shard edge, splinters of glass still in the putty pointing in
      for (const P of holes) {
        B.rect(gx, gy, gx + gw, gy + gh, (x, y, XX, Y) => {
          if (!inG(x, y)) return null;
          const d = edgeDist(x, y, P), inside = inPoly(x, y, P);
          if (!inside && d < q * 1.05) { const n = edgeFacing(x, y, P); return n[0] + n[1] > 0 ? R.shard[0] : R.shard[1]; }   // the broken edge: lit where it faces the light
          if (inside && d < q * 1.4 && hash(floor(x * 1.7), floor(y * 1.9)) > 0.62) return R.shard[1];                          // a shard still in the putty
          return null;
        });
      }
      return holes.length;
    }
    function sillShards(B, R, x0, x1, y, seed) {
      for (let i = 0; i < 5; i++) { const x = x0 + (x1 - x0) * hash(seed + i, 11), w = 1 + hash(i, seed) * 1.6; B.poly([[x, y], [x + w, y], [x + w * 0.4, y - 1.2 - hash(i, 3)]], (xx, yy, XX, Y) => B.tone(R.shard, 0.85 - (xx - x) / w * 0.5, XX, Y)); }
    }
    function boards(B, R, W, H, kind, seed) {
      B.mark();
      const wd = 4.5;
      if (kind === "boarded_broken") { plank(B, R.boards, R.nail, 1, H * 0.22, W - 1, H * 0.78, wd, seed + 1); plank(B, R.boards, R.nail, 0, H * 0.55, W, H * 0.5, wd, seed + 2); }
      else { plank(B, R.boards, R.nail, 1, H * 0.2, W - 1, H * 0.3, wd, seed + 1); plank(B, R.boards, R.nail, 0, H * 0.52, W, H * 0.46, wd, seed + 2); plank(B, R.boards, R.nail, 1, H * 0.74, W - 1, H * 0.8, wd, seed + 3); }
      B.out();
    }
    function windowBroken(baseName, base) {
      const name = baseName + "_broken";
      const params = Object.assign({}, base.params, { damage: { def: "broken", of: WIN_DMG.slice() }, seed: { def: 1, min: 1, max: 9, step: 1 } });
      piece(name, { label: base.label.replace(/\s*\(.*\)$/, "") + " (broken)", cat: "Structure/Windows", group: "Windows", sub: "Broken", mount: "wall", kind: "window", rots: base.rots.slice(), states: base.states.slice(),
        regions: Object.assign({}, base.regions, { shard: "shardGlass", boards: "boardsWeathered", nail: "nailRust" }), palettes: Object.assign({}, base.palettes, { "grey boards": { boards: "#9c928a" }, "new pine boards": { boards: "#d4a670" } }),
        params, z: base.z, against: "wall", fit: base.fit, attach: base.attach, interact: null, brokenOf: baseName, tags: ["window", "broken", "damage"],
        paint(ctx) {
          const { look, M, R, st, P, rot } = ctx, bp = {}; for (const k of Object.keys(base.params)) if (P[k] != null) bp[k] = P[k];
          const out = SL.paint(baseName, st, rot, look, { params: bp }); if (!out || !out.c) return out;
          const k = look.k, W = out.fit ? out.fit.w : (out.c.width - 2) / k, H = out.fit ? out.fit.h : (out.c.height - 2) / k, dmg = P.damage, seed = (P.seed || 1) * 7;
          const g = out.glass ? { x: (out.glass.x - 1) / k, y: (out.glass.y - 1) / k, w: out.glass.w / k, h: out.glass.h / k } : { x: W * 0.2, y: H * 0.15, w: W * 0.6, h: H * 0.6 };
          const s = st === "night" ? "night" : st === "rain" ? "rain" : "day";
          return overlay(out, look, W, H, (B) => {
            if (dmg !== "boarded") { const n = glassDamage(B, M, R, s, g, dmg, seed); if (n) sillShards(B, R, g.x + 1, g.x + g.w - 2, H - 3, seed); }
            if (dmg === "boarded" || dmg === "boarded_broken") boards(B, R, W, H, dmg, seed);
          });
        } });
      WIN.push(name);
    }

    // ================================================================================================ DOORS, broken
    const DOOR_DMG = ["split_frame", "kicked_in", "rotten", "boarded"];
    function doorDamage(B, M, R, st, w, h, dmg, seed, hingeL) {
      const x0 = 5, y0 = 6, q = 1 / B.k, latchX = hingeL ? x0 + w : x0 - 4, closed = st === "closed" || st === "night" || st === "locked";
      if (dmg === "split_frame" || dmg === "kicked_in") {
        // the latch-side post split open, a splintered chunk gone at the latch, the head trim cracked
        const py = y0 + h * 0.48;
        const chunk = [[latchX + 0.5, py - 3], [latchX + 3.5, py - 5], [latchX + 4, py + 2], [latchX + 1, py + 4.5]];
        B.poly(chunk, (x, y, XX, Y) => B.tone(R.void, 0.2 + (x - latchX) * 0.04, XX, Y));
        B.rect(latchX, py - 6, latchX + 4, py + 6, (x, y, XX, Y) => { if (inPoly(x, y, chunk)) return null; const d = edgeDist(x, y, chunk); return d < q * 1.1 && y > py - 5.5 && y < py + 5 ? B.tone(R.trim, edgeFacing(x, y, chunk)[0] < 0 ? 0.88 : 0.3, XX, Y) : null; });
        drawCrack(B, crackPts(latchX + 2, py + 4, PI / 2 - 0.1, h * 0.35, seed, 2.2), R.trim[3], null, (x, y) => y < y0 + h);
        drawCrack(B, crackPts(latchX + 2, py - 5, -PI / 2 + 0.15, h * 0.3, seed + 3, 2.2), R.trim[3], null, (x, y) => y > y0 - 5);
        drawCrack(B, crackPts(x0 + w * (hingeL ? 0.7 : 0.3), y0 - 5.5, PI / 2 + 0.3, 5, seed + 5, 1.5), R.trim[3]);
        B.rect(latchX + 1, py - 1, latchX + 3, py, B.T(R.metal, 0.6));   // the strike plate, hanging
      }
      if (dmg === "kicked_in" && closed) {
        const P = jag(x0 + w * 0.5, y0 + h * 0.7, w * 0.26, h * 0.13, 12, seed + 1, 0.55);
        B.rect(x0, y0, x0 + w, y0 + h, (x, y, XX, Y) => {
          const d = edgeDist(x, y, P), n = edgeFacing(x, y, P);
          if (inPoly(x, y, P)) { if (d < 2.2 && hash(floor(x * 1.5), floor(y * 0.7)) > 0.55) return B.tone(R.wood, 0.7, XX, Y); return B.tone(R.void, (n[0] + n[1] < 0 ? 0.2 : 0.45) + (y - (y0 + h * 0.62)) / h * 0.6, XX, Y); }   // the dim hall beyond, splinters bent in
          if (d < q * 1.2) return B.tone(R.wood, n[0] + n[1] < 0 ? 0.22 : 0.88, XX, Y);
          if (d < 2.4 && hash(floor(x * 2), floor(y)) > 0.75) return B.tone(R.wood, 0.3, XX, Y);   // split grain round it
          return null;
        });
        for (let i = 0; i < 4; i++) { const x = x0 + w * (0.25 + 0.5 * hash(seed, i)); B.rect(x, y0 + h - 1.2, x + 1.6, y0 + h - 0.4, B.T(R.wood, 0.7)); }   // chips on the sill
      }
      if (dmg === "rotten") {
        // the bottom corner on the latch side rotted away, splits along the boards, damp at the foot
        const cx = hingeL ? x0 + w - 3 : x0 + 3, P = jag(cx, y0 + h - 1, 5, 4.5, 10, seed + 2, 0.4);
        if (closed) B.rect(x0, y0 + h - 9, x0 + w, y0 + h, (x, y, XX, Y) => { if (inPoly(x, y, P) && y > y0 + h - 6) return B.tone(R.void, 0.15, XX, Y); const d = edgeDist(x, y, P); return d < q * 1.1 && y > y0 + h - 6.5 ? B.tone(R.wood, 0.2, XX, Y) : y > y0 + h - 4 && hash(floor(x), floor(y * 2)) > 0.8 ? B.tone(R.wood, 0.28, XX, Y) : null; });
        if (closed) for (let i = 0; i < 3; i++) drawCrack(B, crackPts(x0 + w * (0.2 + 0.3 * i), y0 + h - 2, -PI / 2 + (hash(i, seed) - 0.5) * 0.2, h * (0.25 + 0.3 * hash(seed, i)), seed + i * 4, 3), R.wood[3]);
        B.rect(x0 - 4, y0 + h - 3, x0 + w + 4, y0 + h, (x, y, XX, Y) => (hash(floor(x), floor(y)) > 0.6 ? B.tone(R.trim, 0.22, XX, Y) : null));
      }
      if (dmg === "boarded") { B.mark(); const W = w + 10; plank(B, R.boards, R.nail, 2, y0 + h * 0.15, W - 2, y0 + h * 0.85, 5, seed + 1); plank(B, R.boards, R.nail, 2, y0 + h * 0.85, W - 2, y0 + h * 0.15, 5, seed + 2); plank(B, R.boards, R.nail, 1, y0 + h * 0.5, W - 1, y0 + h * 0.48, 5, seed + 3); B.out(); }
    }
    function doorBroken(baseName, base) {
      const name = baseName + "_broken";
      const params = Object.assign({}, base.params, { damage: { def: "split_frame", of: DOOR_DMG.slice() }, seed: { def: 1, min: 1, max: 9, step: 1 } });
      piece(name, { label: base.label.replace(/\s*\(.*\)$/, "") + " (broken)", cat: "Structure/Doors", group: "Doors", sub: "Broken", mount: "wall", kind: "door", rots: base.rots.slice(), states: base.states.slice(),
        regions: Object.assign({}, base.regions, { boards: "boardsWeathered", nail: "nailRust", void: "voidDark" }), palettes: Object.assign({}, base.palettes, { "grey boards": { boards: "#9c928a" } }),
        params, z: 0, against: "wall", interact: base.interact, outside: base.outside, opening: base.opening, brokenOf: baseName, tags: ["door", "broken", "damage"],
        paint(ctx) {
          const { look, M, R, st, P, rot } = ctx, bp = {}; for (const k of Object.keys(base.params)) if (P[k] != null) bp[k] = P[k];
          const out = SL.paint(baseName, st, rot, look, { params: bp }); if (!out || !out.c || rot === "E" || rot === "W") return out;
          const w = P.w ?? (out.opening && out.opening.w) ?? 24, h = P.h ?? (out.opening && out.opening.h) ?? 55, k = look.k;
          if (abs((out.c.width - 2) / k - (w + 10)) > 1.5) return out;   // (a door drawn some other way: left as it is)
          return overlay(out, look, w + 10, h + 6, (B) => doorDamage(B, M, R, st, w, h, P.damage, (P.seed || 1) * 5, P.hinge !== "right"));
        } });
      DOOR.push(name);
    }
    for (const [n, pc] of Object.entries(SL.PIECES)) {
      if (pc.lib === "broken" || /_broken$/.test(n)) continue;
      if (pc.kind === "window" && pc.mount === "wall" && pc.rots.length === 1) windowBroken(n, pc);
      else if (pc.kind === "door" && pc.mount === "wall" && /^door_(plank|panel|dutch|front_glazed|closet|six_panel|half_glass)$/.test(n)) doorBroken(n, pc);
    }

    // ================================================================================================ the collapsed opening
    // a hole broken through a wall you can walk through (kind "opening", like the cased openings): ragged plaster and lath
    // round it, a snapped stud, the room beyond, rubble on the floor. S face-on; E / W from above.
    piece("op_collapsed", { label: "Collapsed wall (a walk-through hole)", cat: "Structure/Doors", group: "Cased openings", sub: "Broken", mount: "wall", kind: "opening", rots: ["S", "E", "W"], states: ["default"],
      regions: { plaster: "plasterWall", lath: "lathWood", stud: "studWood", void: "voidDark", rubble: "rubblePlaster" },
      palettes: { cream: { plaster: "#e6d6b2" }, whitewash: { plaster: "#f2ead8" }, "pale blue": { plaster: "#bcd0d8" }, "brick wall": { plaster: "#a25c46", lath: "#7a4032", rubble: "#a25c46" } },
      params: { w: { def: 30, min: 18, max: 60, step: 1 }, h: { def: 50, min: 34, max: 64, step: 1 }, seed: { def: 1, min: 1, max: 9, step: 1 } }, z: 0, against: "wall", opening: { w: 30, h: 50 }, tags: ["opening", "broken", "collapsed", "hole", "damage"],
      paint(ctx) {
        const { look, M, R, P, rot } = ctx, w = P.w, h = P.h, sd = P.seed * 13;
        if (rot === "E" || rot === "W") {
          // from above: the wall's broken ends (plaster both faces, lath and a stud between) and rubble across the gap
          const E = rot !== "W", Wd = 12, H = w + 10, B = K.buf(look, Wd, H), cx = E ? 4 : Wd - 4;
          B.mark();
          for (const [y0, sgn] of [[0, 1], [H - 5, -1]]) B.poly([[cx - 3, y0], [cx + 3, y0], [cx + 3, y0 + 4 + hash(sd, sgn) * 2], [cx, y0 + 3], [cx - 3, y0 + 5]], (x, y, XX, Y) => B.tone(abs(x - cx) < 1 ? R.lath : R.plaster, 0.6 + (x < cx ? 0.2 : -0.1), XX, Y));
          for (let i = 0; i < 14; i++) { const x = cx - 4 + hash(sd, i) * 8, y = 5 + hash(i, sd) * (H - 10), r = 0.7 + hash(i * 3, sd) * 1.3; B.ell(x, y, r, r * 0.8, B.sh(i % 4 === 0 ? R.lath : R.rubble, 0.6)); }
          B.out();
          return { c: B.canvas(), ax: B.P(Wd / 2), ay: B.P(H), opening: { w, h } };
        }
        const W = w + 14, H = h + 6, x0 = 7, y0 = 6, B = K.buf(look, W, H), cx = x0 + w / 2;
        // the hole: ragged at the top, straight down to the floor
        const top = jag(cx, y0 + h * 0.35, w / 2 + 1, h * 0.36, 16, sd, 0.32).filter((p) => p[1] < y0 + h * 0.5);
        const hole = top.concat([[x0 + w + 1, y0 + h * 0.5], [x0 + w - 1 + hash(sd, 2) * 2, H], [x0 + 1 - hash(sd, 3) * 2, H], [x0 - 1, y0 + h * 0.5]]);
        const inH = (x, y) => inPoly(x, y, hole);
        B.mark();
        // the room beyond, then the dark of the wall's inside at the edges
        const sub = K.buf(look, w + 4, h + 4); X.beyond(sub, M, 0, 0, w + 4, h + 4, false, "day");
        for (let Y = 0; Y < sub.H; Y++) for (let XX = 0; XX < sub.W; XX++) { const v = sub.px[Y * sub.W + XX], x = x0 - 2 + (XX + 0.5) / B.k, y = y0 - 2 + (Y + 0.5) / B.k; if (v && inH(x, y)) B.put(B.P(x0 - 2) + XX, B.P(y0 - 2) + Y - 1, v); }
        // the wall round it: plaster, broken back to a band of lath, a snapped stud on one side
        const studX = hash(sd, 9) < 0.5 ? x0 + 2 : x0 + w - 5;
        B.rect(0, 0, W, H, (x, y, XX, Y) => {
          const d = edgeDist(x, y, hole), inside = inH(x, y);
          if (inside) {
            if (x > studX && x < studX + 3 && y > y0 + h * 0.55) return B.tone(R.stud, x < studX + 1 ? 0.82 : 0.45, XX, Y);   // the stud, snapped
            if (x > studX - 0.5 && x < studX + 3.5 && abs(y - (y0 + h * 0.55)) < 1.2) return B.tone(R.stud, 0.9, XX, Y);
            return null;
          }
          const band = 2 + hash(floor(x / 4), sd) * 1.6;
          if (d < band) { // the lath, in rows, darker gaps between; shadow along the upper-left of the break
            const n = edgeFacing(x, y, hole), row = md(y, 3) < 1.6;
            if (d < 1 / B.k * 1.1) return B.tone(R.void, 0.2, XX, Y);
            return row ? B.tone(R.lath, 0.55 + (n[0] + n[1] < 0 ? 0.2 : -0.15), XX, Y) : B.tone(R.void, 0.25, XX, Y);
          }
          if (d < band + 1.3) { const n = edgeFacing(x, y, hole); return B.tone(R.plaster, n[0] + n[1] < 0 ? 0.88 : 0.28, XX, Y); }   // the plaster's broken edge
          if (d < band + 4 && B.three && hash(floor(x * 1.3), floor(y * 1.3)) > 0.93) return B.tone(R.plaster, 0.34, XX, Y);           // a few chips near it
          return null;
        });
        // rubble at its foot
        for (let i = 0; i < 16; i++) { const x = x0 - 3 + hash(sd, i + 20) * (w + 6), y = H - 1 - hash(i, sd + 4) * 3, r = 0.8 + hash(i * 5, sd) * 1.6; B.ell(x, y, r * 1.2, r * 0.8, B.sh(i % 5 === 0 ? R.lath : R.rubble, 0.62)); }
        B.out();
        return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), opening: { w, h } };
      } });

    // ================================================================================================ FLOOR damage (flat decals)
    // broken boards along the board grid: rows of bw-px boards running across the footprint (u), a gap [a, b] per row with
    // splintered ends; in the gaps the dark beneath and the joists (every 16 px, across the boards). The 4 square-on views
    // only: the boards run along the world grid.
    const FLOOR_REG = { wood: "floorOak", void: "voidDark", joist: "joistWood" };
    const FLOOR_PAL = { oak: { wood: "#b8864e" }, pine: { wood: "#d4a670" }, walnut: { wood: "#7c5236" }, "barn grey": { wood: "#968e86" }, painted: { wood: "#9e5c40" } };
    function boardGaps(st, n, len, seed) {
      const rows = [];
      for (let j = 0; j < n; j++) {
        const mid = len / 2 + (hash(j, seed) - 0.5) * len * 0.2, far = abs(j - (n - 1) / 2) / max(1, n / 2);
        let half = st === "broken" ? (j === floor(n / 2) ? len * 0.22 : 0) : st === "missing" ? (far < 0.75 ? len * (0.3 + 0.12 * hash(seed, j)) : 0) : st === "hole" ? len * 0.36 * sqrt(max(0, 1 - far * far)) * (0.8 + 0.3 * hash(j, seed + 1)) : 0;
        rows.push(half > 1 ? [mid - half, mid + half] : null);
      }
      return rows;
    }
    piece("dmg_floor_boards", { label: "Broken floorboards", cat: "Wear/Broken", group: "Broken building parts", mount: "flat", layer: "floor-decal", solid: false, rots: ["S", "E", "N", "W"], states: ["cracked", "broken", "missing", "hole"], against: "free",
      regions: FLOOR_REG, palettes: FLOOR_PAL, params: { w: { def: 4, of: [4, 5, 8, 10] }, n: { def: 5, min: 2, max: 9, step: 1 }, len: { def: 32, min: 12, max: 80, step: 1 }, seed: { def: 1, min: 1, max: 9, step: 1 } },
      foot: (P) => ({ w: P.len, d: P.w * P.n }), tags: ["floor", "broken", "boards", "hole", "damage"],
      paint(ctx) {
        const { look, R, st, P, rot } = ctx, bw = P.w, n = P.n, len = P.len, d = bw * n, sd = P.seed * 17, rows = boardGaps(st, n, len, sd);
        const tooth = (j, acr) => (hash(floor(acr * 1.4) + j * 5, sd) - 0.5) * min(3.2, bw * 0.8);
        const out = flat(look, len, d, rot, (u, v, XX, Y, q, B) => {
          const al = u + len / 2, ac = v + d, j = clamp(floor(ac / bw), 0, n - 1), acr = ac - j * bw, g = rows[j];
          if (st === "cracked") {   // one board split along its length, its ends sunk a hair
            if (j !== floor(n / 2)) return null;
            const cy = bw * 0.5 + sin(al * 0.35 + sd) * bw * 0.2, gap = q * (0.6 + 0.6 * max(0, 1 - abs(al - len / 2) / (len * 0.3)));
            if (al > len * 0.08 && al < len * 0.92 && abs(acr - cy) < gap) return B.tone(R.void, 0.12, XX, Y);
            if (al > len * 0.08 && al < len * 0.92 && acr - cy >= gap && acr - cy < gap + q) return B.tone(R.wood, 0.84, XX, Y);
            if (al > len * 0.08 && al < len * 0.92 && cy - acr >= gap && cy - acr < gap + q && B.three) return B.tone(R.wood, 0.2, XX, Y);
            if ((al < q * 1.2 || al > len - q * 1.2) && hash(floor(acr), j) > 0.3) return B.tone(R.wood, 0.1, XX, Y);
            return null;
          }
          if (!g) return null;
          const a = g[0] + tooth(j, acr), b = g[1] - tooth(j + 9, acr);
          if (al > a && al < b) {
            // the dark beneath; a joist across; the upper-left inner edge in shadow, the lower-right one catching light
            const jx = md(al, 16);
            if (jx < 3.2) return B.tone(R.joist, (jx < 1 ? 0.62 : 0.4) - (acr < bw * 0.5 && ac < bw ? 0.15 : 0), XX, Y);
            const nearB = b - al < q * 1.2, nearTop = ac - j * bw < q * 1.1 && (j === 0 || !rows[j - 1] || al < rows[j - 1][0] || al > rows[j - 1][1]);
            if (nearB) return B.tone(R.wood, 0.86, XX, Y);   // the lit end of the board on the far side of the gap
            if (nearTop) return B.tone(R.wood, 0.3, XX, Y);  // the edge of the board above, its side in shade
            return B.tone(R.void, 0.08 + (al - a) / (b - a) * 0.14, XX, Y);
          }
          if (al > a - q * 1.1 && al <= a) return B.tone(R.wood, 0.14, XX, Y);   // the near end's shadow
          if (al >= b && al < b + q * 1.6 && hash(floor(acr * 2), j) > 0.4) return B.tone(R.wood, 0.8, XX, Y);   // splinters, lit
          return null;
        }, { out: false });
        delete out.B; return out;
      } });
    piece("dmg_floor_sag", { label: "Sagging floorboards", cat: "Wear/Broken", group: "Broken building parts", mount: "flat", layer: "floor-decal", solid: false, rots: ROTS8.slice(), states: ["slight", "deep"], against: "free",
      regions: { wood: "floorOak" }, palettes: FLOOR_PAL, params: { w: { def: 4, of: [4, 5, 8, 10] }, size: { def: 28, min: 12, max: 64, step: 1 } }, foot: (P) => ({ w: P.size, d: P.size * 0.7 }), tags: ["floor", "sag", "damage"],
      paint(ctx) {
        const { look, R, st, P, rot } = ctx, s = P.size, d = s * 0.7, deep = st === "deep" ? 1 : 0.55, bw = P.w;
        const out = flat(look, s, d, rot, (u, v, XX, Y, q, B) => {
          const r = hypot(u / (s / 2), (v + d / 2) / (d / 2)); if (r >= 1) return null;
          const fall = (1 - r * r) * deep, ac = v + d, onSeam = md(ac, bw) < q;
          if (onSeam && fall > 0.25) return B.tone(R.wood, 0.06, XX, Y);
          // shade where the boards dip away from the light (the upper-left side of the dip), lit on its far rim
          const slope = (u / (s / 2) + (v + d / 2) / (d / 2));
          if (slope < -0.25 && fall > 0.3 && md(XX + Y, 2) === 0) return B.tone(R.wood, 0.2, XX, Y);
          if (slope > 0.9 && fall > 0.15 && fall < 0.45 && md(XX + Y, 3) === 0 && B.three) return B.tone(R.wood, 0.85, XX, Y);
          return null;
        }, { out: false });
        delete out.B; return out;
      } });
    piece("dmg_rubble", { label: "Rubble (plaster and lath)", cat: "Wear/Broken", group: "Broken building parts", mount: "flat", layer: "floor-decal", solid: false, rots: ROTS8.slice(), states: ["scatter", "heap"], against: "free",
      regions: { rubble: "rubblePlaster", lath: "lathWood", stone: "brickBack" }, palettes: { plaster: { rubble: "#dccaa6" }, "brick wall": { rubble: "#a25c46", stone: "#7a4032" }, whitewash: { rubble: "#f2ead8" } },
      params: { size: { def: 24, min: 10, max: 60, step: 1 }, seed: { def: 1, min: 1, max: 9, step: 1 } }, foot: (P) => ({ w: P.size, d: P.size * 0.6 }), tags: ["rubble", "debris", "damage"],
      paint(ctx) {
        const { look, R, st, P, rot } = ctx, s = P.size, d = s * 0.6, sd = P.seed * 31, n = st === "heap" ? 26 : 14, t = turn(rot);
        const FW = abs(s * t.c) + abs(d * t.s), FD = abs(s * t.s) + abs(d * t.c), up = st === "heap" ? 5 : 2, B = K.buf(look, FW + 2, FD + up + 2), ox = FW / 2 + 1, oy = FD / 2 + up + 1;
        // dust under it, then the chunks (farther first), sticks of lath
        B.ell(ox, oy, FW / 2, FD / 2, (x, y, XX, Y) => (hash(floor(x * 1.5), floor(y * 1.5)) > (st === "heap" ? 0.45 : 0.7) ? B.tone(R.rubble, 0.5, XX, Y) : null));
        const pcs = []; for (let i = 0; i < n; i++) { const r = sqrt(hash(sd, i)), a = hash(i, sd) * TAU, p = t.f(cos(a) * r * s / 2 * 0.85, sin(a) * r * d / 2 * 0.85); pcs.push({ x: ox + p[0], y: oy + p[1], z: st === "heap" ? (1 - r) * 4 : 0, r: 0.7 + hash(i * 3, sd) * 1.5, k: i % 6 === 0 ? "lath" : i % 9 === 4 ? "stone" : "rubble", i }); }
        pcs.sort((a, b) => a.y - b.y);
        B.mark();
        for (const p of pcs) {
          if (p.k === "lath") { const a = hash(p.i, 5) * PI, L = 3 + hash(p.i, 7) * 4; const x1 = p.x + cos(a) * L, y1 = p.y - p.z + sin(a) * L * 0.6; B.line(p.x, p.y - p.z, x1, y1, R.lath[1]); B.line(p.x, p.y - p.z - 1 / B.k, x1, y1 - 1 / B.k, R.lath[0]); continue; }
          B.ell(p.x, p.y - p.z, p.r * 1.2, p.r * 0.85, B.sh(p.k === "stone" ? R.stone : R.rubble, 0.6, 0.35));
        }
        B.out();
        return { c: B.canvas(), ax: B.P(ox), ay: B.P(oy + FD / 2), foot: { w: FW, d: FD }, solid: null };
      } });

    // ================================================================================================ WALL damage (wall decals)
    // plaster broken away: the lath in rows behind it (dark gaps between, the plaster's keys squeezed through), the plaster's
    // broken edge lit where it faces the light and casting a shadow on the lath along the upper left; "through": the lath broken
    // too, the dark inside the wall and a stud
    const WALL_REG = { plaster: "plasterWall", lath: "lathWood", void: "voidDark", stud: "studWood" };
    const WALL_PAL = { cream: { plaster: "#e6d6b2" }, whitewash: { plaster: "#f2ead8" }, "pale blue": { plaster: "#bcd0d8" }, "pale rose": { plaster: "#e8c0aa" }, "old paper": { plaster: "#e2a4a2" } };
    function wallBreak(B, R, cx, cy, rx, ry, sd, through, rubble) {
      const P = jag(cx, cy, rx, ry, 14, sd, 0.35), Q = through ? jag(cx + rx * 0.08, cy + ry * 0.1, rx * 0.55, ry * 0.55, 11, sd + 3, 0.5) : null;
      B.rect(cx - rx - 3, cy - ry - 3, cx + rx + 3, cy + ry + 3, (x, y, XX, Y) => {
        const inside = inPoly(x, y, P), d = edgeDist(x, y, P);
        if (inside) {
          const n = edgeFacing(x, y, P), shadowSide = n[0] + n[1] < 0;   // the upper-left inside edge
          if (Q && inPoly(x, y, Q)) { const sx = cx - rx * 0.2; if (x > sx && x < sx + 3) return B.tone(R.stud, x < sx + 1 ? 0.75 : 0.42, XX, Y); return B.tone(R.void, 0.1 + (y - cy) / ry * 0.05, XX, Y); }
          if (Q && edgeDist(x, y, Q) < 1 / B.k * 1.2) return B.tone(R.lath, 0.85, XX, Y);   // the snapped lath ends
          const row = md(y, 3), gap = row >= 1.8;
          if (gap) return hash(floor(x / 2.5), floor(y / 3)) > 0.78 ? B.tone(R.plaster, 0.42, XX, Y) : B.tone(R.void, 0.18, XX, Y);   // a key of plaster in the gap
          let a = 0.56 + (row < 0.6 ? 0.22 : 0) + (B.three && hash(floor(x / 4), floor(y / 3)) > 0.8 ? -0.12 : 0);
          if (shadowSide && d < 1.8) a -= 0.3;
          return B.tone(R.lath, a, XX, Y);
        }
        if (d < 1 / B.k * 1.15) { const n = edgeFacing(x, y, P); return B.tone(R.plaster, n[0] + n[1] < 0 ? 0.3 : 0.88, XX, Y); }   // (outside the hole the normal points out: lit edge on the lower right)
        if (d < 3 && B.three && hash(floor(x * 1.2), floor(y * 1.2)) > 0.9) return B.tone(R.plaster, 0.36, XX, Y);
        return null;
      });
      if (rubble) for (let i = 0; i < 9; i++) { const x = cx - rx + hash(sd, i) * rx * 2, r = 0.6 + hash(i, sd) * 1.2; B.ell(x, rubble - r * 0.6, r * 1.2, r * 0.8, B.sh(i % 4 ? R.plaster : R.lath, 0.62)); }
    }
    piece("dmg_wall_lath", { label: "Broken plaster (the lath showing)", cat: "Wear/Broken", group: "Broken building parts", mount: "wall", against: "wall", rots: ["S"], states: ["small", "large", "through"], z: 20,
      regions: WALL_REG, palettes: WALL_PAL, params: { w: { def: 0, min: 0, max: 60, step: 1 }, seed: { def: 1, min: 1, max: 9, step: 1 } }, solid: false, decal: true, tags: ["wall", "plaster", "lath", "broken", "damage"],
      paint(ctx) {
        const { look, R, st, P } = ctx, w = P.w || (st === "small" ? 14 : 26), h = round(w * 0.68), W = w + 8, H = h + 8, B = K.buf(look, W, H);
        wallBreak(B, R, W / 2, H / 2, w / 2, h / 2, P.seed * 19, st === "through", 0);
        return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), solid: null };
      } });
    piece("dmg_wall_hole", { label: "Hole in the wall", cat: "Wear/Broken", group: "Broken building parts", mount: "wall", against: "wall", rots: ["S"], states: ["small", "large", "collapsed"], z: 0,
      regions: WALL_REG, palettes: WALL_PAL, params: { w: { def: 0, min: 0, max: 60, step: 1 }, seed: { def: 1, min: 1, max: 9, step: 1 } }, solid: false, decal: true, tags: ["wall", "hole", "broken", "damage"],
      paint(ctx) {
        const { look, R, st, P } = ctx, w = P.w || (st === "small" ? 12 : st === "large" ? 22 : 34), h = round(w * (st === "collapsed" ? 0.9 : 0.75)), W = w + 8, H = h + (st === "collapsed" ? 6 : 14), B = K.buf(look, W, H);
        const cy = st === "collapsed" ? H - h / 2 - 3 : h / 2 + 4;
        wallBreak(B, R, W / 2, cy, w / 2, h / 2, P.seed * 23, true, st === "collapsed" ? H - 0.5 : 0);
        return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), solid: null };
      } });

    // ================================================================================================ STAIRS
    // a step (w across, tread d deep, its top at z): sound / cracked / broken (the tread snapped, the front half dropped) /
    // missing (only the stringers and the riser behind, the dark under the stair)
    function solidBuf(look, fw, fd, zt, m) { const B = K.buf(look, fw + 2 * m, fd + zt + 2 * m), ox = m + fw / 2, oy = m + zt + fd / 2; return { B, ox, oy, out: () => ({ c: B.canvas(), ax: B.P(ox), ay: B.P(oy + fd / 2), solid: { x0: -fw / 2, y0: -fd, x1: fw / 2, y1: 0 } }) }; }
    const STAIR_PAL = { oak: { wood: "#b07c48", riser: "#93633c" }, pine: { wood: "#d4a670", riser: "#c49058" }, "painted risers": { wood: "#b07c48", riser: "#ece2cc" }, "grey and worn": { wood: "#968e86", riser: "#746c66" } };
    piece("dmg_stair_step", { label: "Stair step (broken)", cat: "Structure/Stairs", group: "Broken building parts", mount: "floor", rots: ROTS8.slice(), states: ["sound", "cracked", "broken", "missing"],
      regions: { wood: "newelOak", riser: "beamOak", void: "voidDark" }, palettes: STAIR_PAL, params: { w: { def: 24, min: 12, max: 48, step: 1 }, d: { def: 9, min: 6, max: 14, step: 1 }, z: { def: 7, min: 3, max: 64, step: 1 } },
      foot: (P) => ({ w: P.w, d: P.d }), tags: ["stairs", "step", "broken", "damage"],
      paint(ctx) {
        const { look, R, st, P, rot } = ctx, t = turn(rot), w = P.w, d = P.d, z = P.z, fw = abs(w * t.c) + abs(d * t.s), fd = abs(w * t.s) + abs(d * t.c), sb = solidBuf(look, fw, fd, z + 2, 2), B = sb.B;
        const hw = w / 2, hd = d / 2, th = 1.5;
        B.mark();
        // the stringers (the step's two sides) and the riser at the back of the next step down
        box(B, sb.ox, sb.oy, t, [-hw, -hw + 1.5, -hd, hd, 0, z - th], R.riser, { seed: 2 });
        box(B, sb.ox, sb.oy, t, [hw - 1.5, hw, -hd, hd, 0, z - th], R.riser, { seed: 3 });
        if (st === "missing") {
          box(B, sb.ox, sb.oy, t, [-hw + 1.5, hw - 1.5, -hd, -hd + 1, 0, z + 0.5], R.void, { side: 0.2, topA: 0.15, grain: false, lip: false });
          box(B, sb.ox, sb.oy, t, [-hw + 1.5, hw - 1.5, hd - 1, hd, 0, z - th - 1], R.riser, { seed: 4 });
          box(B, sb.ox, sb.oy, t, [-hw, -hw + 3, -hd, hd, z - th, z], R.wood, { seed: 5 });   // a stub of the tread left on its cleat
        } else {
          box(B, sb.ox, sb.oy, t, [-hw + 1.5, hw - 1.5, hd - 1, hd, 0, z - th], R.riser, { seed: 4 });
          if (st === "broken") {
            const sx = (hash(w, d) - 0.5) * w * 0.3;
            box(B, sb.ox, sb.oy, t, [-hw, sx - 0.5, -hd, hd, z - th, z], R.wood, { seed: 6 });
            box(B, sb.ox, sb.oy, t, [sx + 0.5, hw, -hd, hd, z - th - 1.6, z - 1.6], R.wood, { seed: 7, topA: 0.62 });   // the snapped half, dropped
          } else box(B, sb.ox, sb.oy, t, [-hw, hw, -hd, hd, z - th, z], R.wood, { seed: 6 });
        }
        if (st === "cracked") { const P0 = t.f(-hw * 0.6, 0), P1 = t.f(hw * 0.5, hd * 0.3); drawCrack(B, crackPts(sb.ox + P0[0], sb.oy + P0[1] - z, atan2(P1[1] - P0[1], P1[0] - P0[0]), hypot(P1[0] - P0[0], P1[1] - P0[1]), w, 2), R.wood[3]); }
        B.out();
        return sb.out();
      } });
    // a railing section (len along x): a post at each end, the handrail on top, balusters every 4 px
    piece("dmg_stair_railing", { label: "Railing (broken)", cat: "Structure/Railings and posts", group: "Broken building parts", mount: "floor", rots: ROTS8.slice(), states: ["sound", "loose", "broken", "collapsed"],
      regions: { wood: "railWalnut", trim: "newelOak" }, palettes: { walnut: { wood: "#805436", trim: "#b07c48" }, oak: { wood: "#b07c48", trim: "#93633c" }, "painted white": { wood: "#ece2cc", trim: "#ece2cc" }, pine: { wood: "#d4a670", trim: "#c49058" } },
      params: { len: { def: 40, min: 16, max: 96, step: 1 }, h: { def: 28, min: 18, max: 40, step: 1 }, seed: { def: 1, min: 1, max: 9, step: 1 } }, foot: (P) => ({ w: P.len, d: 3 }), tags: ["railing", "balusters", "broken", "damage"],
      paint(ctx) {
        const { look, R, st, P, rot } = ctx, t = turn(rot), L = P.len, h = P.h, hl = L / 2, fw = abs(L * t.c) + abs(4 * t.s), fd = abs(L * t.s) + abs(4 * t.c), sb = solidBuf(look, fw + 6, fd + 6, h + 6, 2), B = sb.B, sd = P.seed * 7;
        const gone = new Set(); const nb = floor((L - 6) / 4);
        if (st === "loose") { gone.add(1 + floor(hash(sd, 1) * (nb - 2))); }
        if (st === "broken") for (let i = 0; i < 3; i++) gone.add(floor(nb * 0.55) + i);
        if (st === "collapsed") for (let i = floor(nb * 0.3); i < nb; i++) if (hash(i, sd) < 0.8) gone.add(i);
        // what's drawn, farthest first: sort the parts by their depth for this view (y toward the camera)
        const parts = [];
        const add = (bx, Rr, o, depthY) => parts.push({ bx, R: Rr, o, y: depthY });
        const yOf = (x, y) => t.f(x, y)[1];
        add([-hl, -hl + 3, -1.5, 1.5, 0, h + 2], R.trim, { seed: 1 }, yOf(-hl + 1.5, 0));
        if (st !== "collapsed") add([hl - 3, hl, -1.5, 1.5, 0, h + 2], R.trim, { seed: 2 }, yOf(hl - 1.5, 0));
        else add([hl - 3, hl, -1.5, 1.5, 0, h * 0.45], R.trim, { seed: 2 }, yOf(hl - 1.5, 0));   // the far post snapped off
        for (let i = 0; i < nb; i++) { const x = -hl + 4.5 + i * 4; if (!gone.has(i)) add([x - 0.3, x + 1.5, -0.8, 0.8, 0, h - 1.5], R.trim, { seed: 10 + i, lip: false }, yOf(x, 0)); }
        // the handrail: whole, or snapped with its far end sagging to the floor in short steps
        if (st === "sound" || st === "loose") add([-hl + 1, hl - 1, -1.2, 1.2, h - 1.5, h + 0.5], R.wood, { seed: 30 }, yOf(0, 0) + 0.1);
        else {
          const brk = st === "broken" ? L * 0.55 : L * 0.3, x0 = -hl + 1;
          add([x0, x0 + brk - 1, -1.2, 1.2, h - 1.5, h + 0.5], R.wood, { seed: 30 }, yOf(x0, 0) + 0.1);
          const rest = L - 2 - brk, steps = max(2, ceil(rest / 2.5));
          for (let s = 0; s < steps; s++) { const xa = x0 + brk + 0.6 + s * rest / steps, f = (s + 1) / steps, drop = st === "collapsed" ? f * (h - 1) : f * f * h * 0.55; add([xa, xa + rest / steps + 0.2, -1.2, 1.2, h - 1.5 - drop, h + 0.5 - drop], R.wood, { seed: 31 + s, lip: s === 0 }, yOf(xa, 0) + 0.1); }
        }
        if (st !== "sound") { const fx = (hash(sd, 4) - 0.5) * L * 0.4; add([fx - (h - 3) / 2, fx + (h - 3) / 2, 3, 4, 0, 1], R.wood, { seed: 40 }, yOf(fx, 3.5) + 1); }   // a baluster on the floor
        parts.sort((a, b) => a.y - b.y);
        B.mark();
        for (const p of parts) box(B, sb.ox, sb.oy, t, p.bx, p.R, p.o);
        B.out();
        return sb.out();
      } });

    // ================================================================================================ ROOFS
    // a roof slope seen from the yard (shingle courses down the slope): sound / sagging (the courses dip in the middle) /
    // holed (shingles gone, holes onto the rafters and the dark of the attic) / collapsed (a big hole, the ridge sagging)
    piece("dmg_roof", { label: "Roof slope (damaged)", cat: "Structure/Roofs", group: "Broken building parts", mount: "roof", rots: ["S"], states: ["sound", "sagging", "holed", "collapsed"], outside: true,
      regions: { roof: "shingleWood", rafter: "rafterWood", void: "voidDark", trim: "trimWood" },
      palettes: { "cedar shingles": { roof: "#9c7c5a" }, "grey shingles": { roof: "#8a8680" }, "red tin": { roof: "#a24e40" }, "green paint": { roof: "#5e8054" } },
      params: { w: { def: 64, min: 24, max: 160, step: 1 }, h: { def: 36, min: 16, max: 80, step: 1 }, kind: { def: "shingle", of: ["shingle", "thatch"] }, seed: { def: 1, min: 1, max: 9, step: 1 } }, z: 64, tags: ["roof", "shingles", "thatch", "broken", "damage", "outside"],
      paint(ctx) {
        const { look, R, st, P } = ctx, w = P.w, h = P.h, W = w + 4, H = h + 10, B = K.buf(look, W, H), sd = P.seed * 11, thatch = P.kind === "thatch";
        const sag = (x) => (st === "sagging" ? 4 : st === "collapsed" ? 7 : 0) * sin(clamp((x - 2) / w, 0, 1) * PI);
        const holes = st === "holed" ? [jag(2 + w * (0.3 + 0.2 * hash(sd, 1)), 6 + h * 0.45, w * 0.1, h * 0.16, 11, sd, 0.45), jag(2 + w * 0.72, 6 + h * 0.62, w * 0.07, h * 0.11, 9, sd + 4, 0.45)] : st === "collapsed" ? [jag(2 + w * 0.5, 6 + h * 0.5, w * 0.24, h * 0.32, 15, sd, 0.4)] : [];
        const missing = (x, y) => st !== "sound" && st !== "sagging" ? hash(floor((x + (floor(y / 4) % 2) * 3) / 6), floor(y / 4) + sd) > 0.86 : st === "sagging" && hash(floor(x / 6), floor(y / 4) + sd) > 0.95;
        B.mark();
        B.rect(2, 2, 2 + w, 6 + h, (x, y, XX, Y) => {
          const yy = y - sag(x), top = 6;
          if (yy < top) return null;
          for (const Hh of holes) if (inPoly(x, yy, Hh)) { const rx = md(x - 2, 12); if (rx < 2.4) return B.tone(R.rafter, (rx < 0.8 ? 0.7 : 0.42) - (edgeDist(x, yy, Hh) < 2.5 ? 0.15 : 0), XX, Y); return B.tone(R.void, 0.08 + (yy - top) / h * 0.1, XX, Y); }
          let near = 1e9; for (const Hh of holes) near = min(near, edgeDist(x, yy, Hh));
          if (thatch) {
            const hs = hash(floor(x * (B.three ? 1 : 0.6)), floor(yy / 5) + sd); let a = 0.54 + (hs > 0.7 ? 0.16 : hs < 0.22 ? -0.16 : 0) + (md(yy, 5) > 4 ? -0.24 : 0);
            if (near < 1.2) a = 0.82; else if (near < 3 && hash(floor(x * 2), floor(yy)) > 0.6) return B.tone(R.roof, 0.3, XX, Y);
            return B.tone(R.roof, a - (yy - top) / h * 0.08, XX, Y);
          }
          const row = floor((yy - top) / 4), off = (row % 2) * 3, sx = md(x - 2 + off, 6), sy = md(yy - top, 4);
          if (missing(x, yy)) return sy < 1.4 ? B.tone(R.roof, 0.2, XX, Y) : B.tone(R.rafter, 0.36 + (md(x, 3) < 1 ? -0.12 : 0), XX, Y);   // the sheathing under a lost shingle
          let a = 0.56 + (hash(floor((x - 2 + off) / 6), row + sd) - 0.5) * 0.16;
          if (sy > 3) a = 0.12; else if (sx < 1 / B.k) a = 0.22; else if (sy < 1) a += 0.2;   // the shadow under the next course, the joints, the lit butt
          if (near < 1.2) a = 0.86;
          return B.tone(R.roof, a, XX, Y);
        });
        // the barge board along the top edge (it sags with the roof)
        for (let x = 1; x < w + 3; x += 0.5 / B.k) { const y = 4 + sag(x); B.rect(x, y, x + 1 / B.k, y + 2, (xx, yy, XX, Y, u, v) => B.tone(R.trim, v < 0.5 ? 0.82 : 0.38, XX, Y)); }
        B.out();
        return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), solid: null };
      } });

    // ================================================================================================ FENCES
    // sections len long at any yaw: posts (box), rails (two) or pickets; leaning: the posts tip along the run (stacked slices
    // stepping over), broken: a rail snapped and hanging, pickets gone; collapsed: the section down on the ground
    function leanPost(B, ox, oy, t, x, s, h, lean, R, seed) {
      const n = max(2, ceil(h / 2));
      for (let i = 0; i < n; i++) { const z0 = (i / n) * h, z1 = ((i + 1) / n) * h, dx = lean * (z0 / h); box(B, ox, oy, t, [x - s / 2 + dx, x + s / 2 + dx, -s / 2, s / 2, z0, z1], R, { seed: seed + i, lip: i === n - 1, top: i === n - 1 }); }
    }
    for (const [name, label, picket] of [["dmg_fence_rail", "Yard fence section (damaged)", false], ["dmg_fence_picket", "Picket fence section (damaged)", true]]) {
      piece(name, { label, cat: "Outdoors/Fences", group: "Broken building parts", mount: "floor", rots: ROTS8.slice(), states: ["sound", "leaning", "broken", "collapsed"], outside: true,
        regions: { wood: picket ? "picketWhite" : "fenceWood", trim: picket ? "picketWhite" : "fenceWood" }, palettes: picket ? { white: { wood: "#ece2cc", trim: "#ece2cc" }, "peeling white": { wood: "#d8cfbf", trim: "#a4927c" }, "barn red": { wood: "#a24e40", trim: "#a24e40" } } : { weathered: { wood: "#a4927c" }, "new pine": { wood: "#d4a670" }, "dark": { wood: "#6e5c4a" } },
        params: { len: { def: 32, min: 12, max: 64, step: 1 }, h: { def: picket ? 18 : 20, min: 10, max: 32, step: 1 }, seed: { def: 1, min: 1, max: 9, step: 1 } }, foot: (P) => ({ w: P.len, d: 3 }), tags: ["fence", "broken", "damage", "outside"],
        paint(ctx) {
          const { look, R, st, P, rot } = ctx, t = turn(rot), L = P.len, h = P.h, hl = L / 2, sd = P.seed * 5, fw = abs(L * t.c) + abs(4 * t.s), fd = abs(L * t.s) + abs(4 * t.c);
          const sb = solidBuf(look, fw + 8, fd + 8, h + 3, 2), B = sb.B, parts = [], yOf = (x, y) => t.f(x, y)[1];
          const lean = st === "leaning" ? 5 : 0;
          B.mark();
          if (st === "collapsed") {
            // flat on the ground: the posts and rails lying along the run
            parts.push({ y: yOf(0, -1), f: () => box(B, sb.ox, sb.oy, t, [-hl, hl, -2.5, -0.5, 0, 1.6], R.wood, { seed: 3 }) });
            parts.push({ y: yOf(0, 1.5), f: () => box(B, sb.ox, sb.oy, t, [-hl + 2, hl - 3, 0.5, 2.5, 0, 1.4], R.wood, { seed: 4 }) });
            if (picket) for (let x = -hl + 2; x < hl - 2; x += 4) if (hash(x, sd) < 0.7) parts.push({ y: yOf(x, 3), f: () => box(B, sb.ox, sb.oy, t, [x, x + 2, 2.5, 2.5 + h * 0.7, 0, 0.9], R.wood, { seed: 9 + x, lip: false }) });
            parts.push({ y: yOf(-hl + 1.5, 0), f: () => box(B, sb.ox, sb.oy, t, [-hl, -hl + 3, -1.5, 1.5, 0, 4], R.trim, { seed: 1 }) });   // a stump of a post
          } else {
            const posts = [-hl + 1.5, hl - 1.5];
            posts.forEach((x, i) => parts.push({ y: yOf(x, 0), f: () => leanPost(B, sb.ox, sb.oy, t, x, 3, h + 1, i === 1 ? lean : lean * 0.6, R.trim, 1 + i * 7) }));
            const railZ = picket ? [h * 0.25, h * 0.7] : [h * 0.35, h * 0.78];
            railZ.forEach((z, k) => {
              const snapped = st === "broken" && k === (picket ? 1 : 0);
              if (!snapped) parts.push({ y: yOf(0, picket ? -1.5 : 0) - 0.2, f: () => box(B, sb.ox, sb.oy, t, [-hl + 1.5 + lean * (z / h) * 0.6, hl - 1.5 + lean * (z / h), picket ? -2 : -0.8, picket ? -1 : 0.8, z - 1, z + 0.6], R.wood, { seed: 20 + k }) });
              else {
                const brk = L * 0.45; parts.push({ y: yOf(0, 0) - 0.2, f: () => box(B, sb.ox, sb.oy, t, [-hl + 1.5, -hl + brk, -0.8, 0.8, z - 1, z + 0.6], R.wood, { seed: 22 }) });
                const n = 6, rest = L - 3 - brk; for (let s = 0; s < n; s++) { const xa = -hl + brk + 0.6 + s * rest / n, drop = ((s + 1) / n) * (z - 1); parts.push({ y: yOf(xa, 0) - 0.2, f: () => box(B, sb.ox, sb.oy, t, [xa, xa + rest / n + 0.2, -0.8, 0.8, z - 1 - drop, z + 0.6 - drop], R.wood, { seed: 23 + s, lip: s === 0 }) }); }
              }
            });
            if (picket) for (let x = -hl + 4, i = 0; x < hl - 3; x += 4, i++) {
              if (st === "broken" && hash(i, sd) < 0.35) continue;   // pickets gone
              const tall = st === "broken" && hash(i, sd + 1) < 0.25 ? h * 0.55 : h, lx = lean * 0.8 * ((x + hl) / L);
              parts.push({ y: yOf(x, 0.5), f: () => { box(B, sb.ox, sb.oy, t, [x - 1 + lx * 0.3, x + 1 + lx * 0.3, -0.5, 0.5, 0, tall - 2], R.wood, { seed: 40 + i, lip: false }); if (tall === h) box(B, sb.ox, sb.oy, t, [x - 0.5 + lx * 0.3, x + 0.5 + lx * 0.3, -0.5, 0.5, tall - 2, tall], R.wood, { seed: 41 + i }); } });
            }
            if (st === "broken" && !picket) parts.push({ y: yOf(0, 4), f: () => box(B, sb.ox, sb.oy, t, [-hl * 0.6, hl * 0.2, 2.5, 4, 0, 1.4], R.wood, { seed: 60 }) });   // a fallen rail piece
          }
          parts.sort((a, b) => a.y - b.y); for (const p of parts) p.f();
          B.out();
          return sb.out();
        } });
    }

    // ================================================================================================ register (both styles)
    for (const [style, look] of [["3d", K.LOOK3], ["2d", K.LOOK2]]) for (const name of NAMES) {
      const meta = Object.assign(SL.metaOf(name, look), { lib: "broken" });
      const pc = SL.PIECES[name]; if (pc.sub) meta.sub = pc.sub; if (pc.brokenOf) meta.brokenOf = pc.brokenOf; if (pc.decal || pc.layer === "floor-decal") meta.decal = true; if (pc.tags) meta.tags = pc.tags;
      I.register(style, name, (st, sty, rot, po) => SL.paint(name, st, rot || "S", look, po), meta);
    }
    if (I.recipes) for (const name of NAMES) if (!I.recipes[name]) I.recipes[name] = { name, meta: { w: 1, h: 1, ax: 0, ay: 0, states: SL.PIECES[name].states, group: "Library: " + SL.PIECES[name].cat, label: SL.PIECES[name].label, lib: "broken" }, paint: (B, st) => SL.paint(name, st, "S", B.look, null) || {} };

    // ================================================================================================ damage layers (materials)
    const MT = V.Materials;
    if (MT && MT.extend && MT.kit) {
      const { pn, vor, each, snapDiv } = MT.kit, TT = 80, fl = floor;
      const LIST = [], mat = (o) => LIST.push(Object.assign({ params: {}, presets: {}, choices: {}, lib: "broken" }, o));
      function md2(v, m) { return ((v % m) + m) % m; }
      // floor overlays: transparent tiles for a floor's paint layers (over any floor material)
      mat({ id: "ov_floor_cracks", label: "Damage: cracks", kind: "floor", fam: "Damage overlays", overlay: true, surf: "material", params: { amount: 0.35 }, regions: { crack: "voidDark" },
        presets: { dark: { crack: "#30282e" }, soft: { crack: "#6e665c" } },
        paint: (B, R, p) => { const amt = p.amount ?? 0.5; each(B, (x, y, X, Y, q) => { const c = vor(x, y, 20, 7, 0.9), e = c.edge; if (e < q * 0.55 && pn(x, y, 3) > 0.6 - amt * 1.2 && hash(c.id, 4) < 0.4 + amt * 0.6) return B.tone(R.crack, 0.15, X, Y); return null; }); } });
      mat({ id: "ov_missing_boards", label: "Damage: missing boards", kind: "floor", fam: "Damage overlays", overlay: true, surf: "material", params: { w: 4, run: "EW", amount: 0.4 }, choices: { w: [4, 5, 8, 10], run: ["EW", "NS"] }, regions: { void: "voidDark", joist: "joistWood", wood: "floorOak" },
        presets: { oak: { wood: "#b8864e" }, pine: { wood: "#d4a670" }, grey: { wood: "#968e86" } },
        paint: (B, R, p) => { const w = snapDiv(p.w ?? 4), ew = (p.run ?? "EW") !== "NS", amt = p.amount ?? 0.4, L = 40; each(B, (x, y, X, Y, q) => { const a0 = ew ? x : y, c0 = ew ? y : x, r = fl(c0 / w), acr = c0 - r * w, seg = fl(md2(a0 + hash(r, 3) * L, TT) / L), gone = hash(r * 7 + seg, 11) < amt * 0.5; if (!gone) return null; const al = md2(a0 + hash(r, 3) * L, L); if (al < q * 1.2) return B.tone(R.wood, 0.12, X, Y); if (al > L - q * 1.5) return B.tone(R.wood, 0.85, X, Y); if (acr < q * 1.1) return B.tone(R.wood, 0.3, X, Y); const jx = md2(a0, 16); if (jx < 3) return B.tone(R.joist, jx < 1 ? 0.6 : 0.38, X, Y); return B.tone(R.void, 0.1, X, Y); }); } });
      mat({ id: "ov_floor_holes", label: "Damage: holes", kind: "floor", fam: "Damage overlays", overlay: true, surf: "material", params: { amount: 0.3, size: 10 }, choices: { size: [8, 10, 20] }, regions: { void: "voidDark", wood: "floorOak" },
        presets: { oak: { wood: "#b8864e" }, stone: { wood: "#aca498" } },
        paint: (B, R, p) => { const g = p.size === 8 ? 16 : p.size === 20 ? 40 : 20, amt = p.amount ?? 0.3; each(B, (x, y, X, Y, q) => { const c = vor(x, y, g, 13, 0.8); if (hash(c.id, 2) > amt) return null; const r = g * 0.24 * (0.7 + 0.4 * hash(c.id, 5)) * (1 + 0.35 * Math.sin(Math.atan2(c.dy, c.dx) * 5 + c.id) + 0.2 * Math.sin(Math.atan2(c.dy, c.dx) * 9 + c.id * 3)); if (c.d1 < r - q * 1.2) return B.tone(R.void, 0.08 + (c.dy > 0 ? 0.08 : 0), X, Y); if (c.d1 < r) return B.tone(R.wood, c.dx + c.dy > 0 ? 0.86 : 0.2, X, Y); return null; }); } });
      // roofs (opaque): shingles and thatch with damage
      mat({ id: "rf_shingle", label: "Wood shingles", kind: "both", fam: "Roofs", cat: "Structure/Roofs", group: "Roof materials", prefix: "Roof: ", surf: "material", params: { damage: 0 }, regions: { roof: "shingleWood", rafter: "rafterWood", void: "voidDark" },
        presets: { cedar: { roof: "#9c7c5a" }, grey: { roof: "#8a8680" }, "red stain": { roof: "#8e4a3a" } },
        paint: (B, R, p) => { const dmg = p.damage ?? 0; each(B, (x, y, X, Y, q) => { const row = fl(y / 4), off = (row % 2) * 4, sx = md2(x + off, 8), sy = md2(y, 4), id = fl(md2(x + off, TT) / 8); if (dmg > 0 && hash(id, row) < dmg * 0.4) { if (hash(id + 3, row) < dmg * 0.4 && pn(x, y, 5) > 0.2) return B.tone(R.void, 0.1, X, Y); return sy < 1.2 ? B.tone(R.roof, 0.2, X, Y) : B.tone(R.rafter, 0.4, X, Y); } let a = 0.56 + (hash(id, row) - 0.5) * 0.16; if (sy > 3) a = 0.12; else if (sx < q) a = 0.22; else if (sy < 1) a += 0.2; if (B.three && md2(fl(y * 2 + hash(id, row) * 3), 3) === 0 && sy > 1) a -= 0.08; return B.tone(R.roof, a, X, Y); }); } });
      mat({ id: "rf_thatch", label: "Thatch", kind: "both", fam: "Roofs", cat: "Structure/Roofs", group: "Roof materials", prefix: "Roof: ", surf: "material", params: { damage: 0 }, regions: { roof: "thatchStraw", void: "voidDark" },
        presets: { straw: { roof: "#cca45a" }, "old grey": { roof: "#a09682" }, reed: { roof: "#b49a64" } },
        paint: (B, R, p) => { const dmg = p.damage ?? 0; each(B, (x, y, X, Y) => { if (dmg > 0 && pn(x * 0.7, y * 0.7, 9) > 1.25 - dmg * 0.8) return B.tone(R.void, 0.1 + (pn(x, y, 2) > 0.5 ? 0.1 : 0), X, Y); const a = 0.52 + Math.sin(x * Math.PI * 2 * 17 / TT + fl(y / 5) * 2.1) * 0.12 + (md2(y, 5) < 1 ? -0.22 : 0) + (B.three && hash(fl(x), fl(y / 2)) > 0.82 ? 0.16 : 0) + pn(x, y, 4) * 0.05; return B.tone(R.roof, a, X, Y); }); } });
      MT.extend(LIST, RAMPS);
      BL.MATERIALS = LIST.map((m) => m.id);
    }

    Object.assign(BL, { NAMES, WIN, DOOR, ready: true });
    return true;
  }
  if (!boot()) { const t0 = Date.now(); const tick = () => { if (!boot() && Date.now() - t0 < 20000) setTimeout(tick, 50); }; setTimeout(tick, 0); }
})(typeof window !== "undefined" ? window : globalThis);
