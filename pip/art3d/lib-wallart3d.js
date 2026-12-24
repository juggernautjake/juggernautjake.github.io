// Asset wave W3, family 6: WALL ART WITH PICTURE CONTENT (tools/map-editor/CATALOGUE.md B.0 "Wall art (with editable picture
// content)", B.7 paintings). W2c (art3d/lib-walldecor3d.js) made four frames (gilt, walnut, oval, rustic) whose picture is a
// choice from an 8-picture gallery (meta.params.pic, meta.picFace). This file EXTENDS that gallery to 20 period pictures
// (the same format: picture(u, v) → { m, a } in the fixed "pic*" ramps, u across and v down the picture 0…1), so W2c's
// frames offer them too (their params.pic.of grows; nothing in that file changes), and adds THREE MORE FRAME STYLES in the
// same format, each any size (small to over-mantel: params w, h) with the gallery as params.pic:
//   wa_frame_oak     an Eastlake oak frame: flat, incised lines, square corner blocks with rosettes
//   wa_frame_shadow  a deep shadow box: a moulded walnut box, the picture set back behind glass
//   wa_frame_ebony   an ebonised frame with a gilt slip (liner) round the picture
// The new pictures: the farm, rolling hills at sunset, a vase of roses, sheep in a meadow, the old mill, the country church,
// the orchard, haystacks, the mountains and a lake, moonlight on the sea, a family tintype, the old hound.
// The frame is the recolourable region (trim / trim2); the picture is "fixed". meta.picFace (and each record's picFace at its
// size) = the picture's face in model px { x0, x1, z0, z1, y } for the editor's paint layer. Wall pieces: mount "wall", the
// strip collision along the wall and wall attach (FamKit), z = the bottom's height (pictures hang at ~38).
// 8 rotations, free scale, both styles (art2d/lib-wallart2d.js). Period: house-interior.md §14.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome, WD = V.LibWallDecor;
  if (!F || !K || !WD) { console.warn("lib-wallart3d: needs art3d/lib-famkit3d.js and art3d/lib-walldecor3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, round, min, max, PI, hypot, atan2, exp } = Math, { Box } = K.shapes, L = "wallart";
  if (!K.PAL.picNight) K.PAL.picNight = ["#5a6a9a", "#34406e", "#242c50", "#161c34"];
  if (!FH.PAL3.picNight) FH.PAL3.picNight = K.PAL.picNight;
  const G = WD.GALLERY, pm = (m, a = 0) => ({ m, a }), sky = (v, hz) => (v < hz * 0.45 ? pm("picSky", 0.25) : pm("picSky", 0.05 - (v / hz) * 0.1));
  const blob = (u, v, cx, cy, rx, ry) => ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 < 1;
  const tri = (u, v, cx, base, h, w) => v < base && v > base - h && abs(u - cx) < (v - (base - h)) / h * w;

  // ================================================================================================= 12 MORE PICTURES
  const MORE = {
    // the farm: a red barn and a white farmhouse on a rise, a fence, fields of wheat and green, a big sky
    farm: (u, v) => {
      const hz = 0.48 + 0.04 * sin(u * 5);
      if (u > 0.18 && u < 0.42 && v > hz - 0.2 && v < hz + 0.04) return v < hz - 0.2 + abs(u - 0.3) * 0.7 ? (v > hz - 0.28 + abs(u - 0.3) * 0.7 ? pm("picDark") : null) || sky(v, hz) : abs(u - 0.3) < 0.03 && v > hz - 0.06 ? pm("picWhite") : pm("picRed", u < 0.3 ? 0.15 : -0.05);
      if (u > 0.55 && u < 0.74 && v > hz - 0.15 && v < hz + 0.03) return v < hz - 0.15 + abs(u - 0.645) * 0.55 ? sky(v, hz) : (floor(u * 60) % 4 === 0 && v > hz - 0.08 && v < hz - 0.02) ? pm("picDark") : pm("picWhite", u < 0.645 ? 0.1 : -0.1);
      if (abs(u - 0.7) < 0.012 && v > hz - 0.22 && v < hz - 0.12) return pm("picDark");
      if (v < hz) return sky(v, hz);
      if (abs(v - hz - 0.12) < 0.012 || (abs(((u * 8) % 1) - 0.5) < 0.05 && v > hz + 0.08 && v < hz + 0.14)) return pm("picBrown");
      return v > 0.75 ? pm("picGold", floor(u * 40) % 2 ? 0.1 : -0.05) : pm("picGrass", 0.08);
    },
    // rolling hills at sunset: bands of green hills, a road winding over them, a gold and rose sky
    hills: (u, v) => {
      if (v < 0.42) return blob(u, v, 0.72, 0.36, 0.08, 0.06) ? pm("picGold", 0.3) : v < 0.18 ? pm("picSky", 0.1) : v < 0.3 ? pm("picRed", 0.25) : pm("picGold", 0.15);
      const h1 = 0.45 + 0.06 * sin(u * 6), h2 = 0.58 + 0.07 * sin(u * 4 + 2), h3 = 0.74 + 0.05 * sin(u * 7 + 1);
      const road = abs(u - (0.5 + 0.25 * sin(v * 9))) < 0.02 + (v - 0.5) * 0.06 && v > 0.5;
      if (road) return pm("picBrown", 0.25);
      return v < h1 ? pm("picLeaf", 0.1) : v < h2 ? pm("picGrass", -0.05) : v < h3 ? pm("picLeaf", -0.05) : pm("picGrass", 0.05);
    },
    // a vase of roses (still life): a blue-and-white jug of red and pink roses with leaves, on a table, a dark ground
    flowers: (u, v) => {
      for (const [x, y, r, m] of [[0.42, 0.28, 0.08, "picRed"], [0.58, 0.25, 0.08, "picRed"], [0.5, 0.18, 0.07, "picSkin"], [0.33, 0.4, 0.07, "picSkin"], [0.66, 0.38, 0.07, "picRed"], [0.5, 0.38, 0.06, "picWhite"]]) if (hypot(u - x, (v - y) * 0.9) < r) return pm(m, hypot(u - x + 0.02, v - y + 0.02) < r * 0.45 ? 0.25 : (floor((u + v) * 60) % 3 === 0 ? -0.2 : 0));
      for (const [x, y] of [[0.28, 0.3], [0.72, 0.28], [0.4, 0.47], [0.62, 0.48]]) if (blob(u, v, x, y, 0.06, 0.03)) return pm("picLeaf");
      if (abs(u - 0.5) < 0.12 * (v > 0.55 ? 1 : 0.7) && v > 0.48 && v < 0.82) return pm(abs(v - 0.65) < 0.025 || (floor(u * 40) + floor(v * 40)) % 7 === 0 ? "picSky" : "picWhite", u < 0.46 ? 0.2 : -0.1);
      if (v > 0.8) return pm("picBrown", 0.05);
      return pm("picDark", 0.1 - v * 0.15);
    },
    // sheep in a meadow under an oak, a stone wall behind
    sheep: (u, v) => {
      const hz = 0.4; if (blob(u, v, 0.18, 0.32, 0.14, 0.15)) return pm("picLeaf", (u * 30 + v * 20) % 2 < 1 ? 0.1 : -0.1); if (abs(u - 0.2) < 0.02 && v > 0.4 && v < 0.6) return pm("picBrown");
      if (v < hz) return sky(v, hz);
      if (abs(v - 0.46) < 0.03) return pm("picGrey", floor(u * 30) % 2 ? 0.15 : -0.1);
      for (const [x, y, s] of [[0.45, 0.66, 1], [0.66, 0.72, 1.1], [0.82, 0.62, 0.8]]) {
        if (blob(u, v, x, y, 0.08 * s, 0.05 * s)) return pm("picWhite", (floor(u * 80) + floor(v * 80)) % 2 ? 0.1 : -0.05);
        if (blob(u, v, x + 0.08 * s, y - 0.015, 0.025 * s, 0.025 * s)) return pm("picDark");
        if ((abs(u - x + 0.04 * s) < 0.008 || abs(u - x - 0.04 * s) < 0.008) && v > y && v < y + 0.08 * s) return pm("picDark");
      }
      return pm("picGrass", v > 0.85 ? -0.1 : 0.05);
    },
    // the old mill: a stone mill with its wheel turning in the stream, trees behind
    mill: (u, v) => {
      const hz = 0.42;
      if (u > 0.3 && u < 0.62 && v > 0.28 && v < 0.68) { if (v < 0.36 - (0.5 - abs(u - 0.46)) * 0 && v < 0.28 + abs(u - 0.46) * 0.5) return sky(v, hz); if (v < 0.4) return pm("picRed", -0.15); return floor(v * 30) % 3 === 0 || floor(u * 25) % 4 === 0 ? pm("picGrey", -0.15) : abs(u - 0.4) < 0.03 && v > 0.48 && v < 0.58 ? pm("picDark") : pm("picGrey", 0.15); }
      const wr = hypot(u - 0.68, v - 0.58); if (wr < 0.14) return wr > 0.12 || abs(sin(atan2(v - 0.58, u - 0.68) * 4)) < 0.2 ? pm("picBrown", -0.1) : wr < 0.03 ? pm("picDark") : null;
      if (v > 0.66) return pm("picWater", sin(u * 40 + v * 30) > 0.6 ? 0.25 : 0.02);
      if (v < hz) return blob(u, v, 0.15, 0.3, 0.14, 0.14) || blob(u, v, 0.85, 0.3, 0.15, 0.14) ? pm("picLeaf", (u * 40) % 2 < 1 ? 0.1 : -0.1) : sky(v, hz);
      return pm("picGrass", 0.05);
    },
    // the country church: a white clapboard church with its steeple, a path, a tree, autumn hills
    church: (u, v) => {
      const hz = 0.55;
      if (tri(u, v, 0.48, 0.18, 0.14, 0.035)) return pm("picWhite", -0.05);
      if (u > 0.45 && u < 0.51 && v > 0.18 && v < 0.36) return abs(v - 0.27) < 0.02 && abs(u - 0.48) < 0.012 ? pm("picDark") : pm("picWhite", 0.05);
      if (u > 0.34 && u < 0.62 && v > 0.36 && v < 0.68) { if (v < 0.36 + abs(u - 0.48) * 0.7 - 0.0 && v < 0.46) return v > 0.36 + abs(u - 0.48) * 0.7 - 0.04 ? pm("picRed", -0.1) : sky(v, hz); return abs(u - 0.48) < 0.03 && v > 0.57 ? pm("picBrown", -0.2) : (abs(u - 0.4) < 0.015 || abs(u - 0.56) < 0.015) && v > 0.5 && v < 0.6 ? pm("picSky", -0.2) : pm("picWhite", u < 0.48 ? 0.15 : -0.05); }
      if (abs(u - 0.48 - (v - 0.68) * 0.6) < 0.02 + (v - 0.68) * 0.1 && v > 0.68) return pm("picBrown", 0.2);
      if (blob(u, v, 0.82, 0.45, 0.1, 0.16)) return pm("picRed", (u * 40) % 2 < 1 ? 0.1 : -0.1); if (abs(u - 0.82) < 0.015 && v > 0.55 && v < 0.72) return pm("picBrown");
      if (v < hz - 0.05) return sky(v, hz); if (v < hz) return pm("picGold", -0.1);
      return pm("picGrass", 0.05);
    },
    // the orchard: rows of round apple trees heavy with red apples, grass between
    orchard: (u, v) => {
      const hz = 0.3; if (v < hz) return sky(v, hz);
      for (let row = 0; row < 3; row++) { const y = 0.42 + row * 0.2, s = 0.6 + row * 0.25; for (let i = 0; i < 5 - row; i++) { const x = (i + 0.5 + (row % 2) * 0.3) / (5 - row); if (abs(u - x) < 0.018 * s && v > y && v < y + 0.12 * s) return pm("picBrown", -0.2); if (blob(u, v, x, y, 0.1 * s, 0.085 * s)) return K.hash(floor(u * 40), floor(v * 40)) > 0.8 ? pm("picRed", 0.2) : pm("picLeaf", (u - x) + (v - y) < 0 ? 0.15 : -0.15); } }
      return pm("picGrass", 0.05 + (floor(v * 20) % 2 ? 0.05 : 0));
    },
    // haystacks: golden stooks and two big haystacks in a stubble field, a blue sky with clouds
    haystacks: (u, v) => {
      const hz = 0.45; if (v < hz) return blob(u, v, 0.3, 0.2, 0.12, 0.05) || blob(u, v, 0.7, 0.12, 0.1, 0.04) ? pm("picCloud") : sky(v, hz);
      for (const [x, y, w, h] of [[0.32, 0.72, 0.13, 0.26], [0.66, 0.66, 0.1, 0.2]]) if (v < y && v > y - h && abs(u - x) < w * sqrt(max(0, (v - (y - h)) / h))) return pm("picGold", (u - x) < 0 ? 0.2 : -0.1);
      for (let i = 0; i < 6; i++) { const x = 0.1 + i * 0.16, y = 0.55; if (tri(u, v, x, y, 0.06, 0.025)) return pm("picGold", -0.05); }
      return pm("picGold", floor(u * 50 + v * 10) % 2 ? -0.15 : -0.3);
    },
    // the mountains: snowy peaks over a still lake that mirrors them, pines at the shore
    mountains: (u, v) => {
      const ridge = 0.14 + 0.36 * abs(((u * 2.6 + 0.3) % 1) - 0.5) + 0.03 * sin(u * 23), shore = 0.6;
      if (v < shore) { if (v > ridge) return v < ridge + 0.07 && ridge < 0.36 ? pm("picWhite", 0.1) : pm("picGrey", ((u * 2.6 + 0.3) % 1) < 0.5 ? 0.15 : -0.15); for (let i = 0; i < 8; i++) if (tri(u, v, 0.06 + i * 0.13, shore, 0.12, 0.03)) return pm("picLeaf", -0.2); return sky(v, 0.5); }
      const m = 2 * shore - v; if (m > ridge && abs(sin(v * 80)) > 0.3) return pm("picGrey", -0.15);
      return pm("picWater", sin(u * 30) > 0.8 ? 0.2 : 0.05 - (v - shore) * 0.2);
    },
    // moonlight on the sea: a full moon, its silver path on the water, a sailboat's silhouette
    moonlight: (u, v) => {
      const hz = 0.55;
      if (hypot(u - 0.62, v - 0.22) < 0.08) return pm("picWhite", 0.2);
      if (v < hz) return hypot(u - 0.62, v - 0.22) < 0.13 ? pm("picNight", 0.45) : K.hash(floor(u * 60), floor(v * 60)) > 0.97 ? pm("picWhite") : pm("picNight", 0.1 - v * 0.3);
      if (tri(u, v, 0.28, 0.52, 0.16, 0.05) || (abs(u - 0.28) < 0.09 && v > 0.52 && v < 0.56)) return pm("picDark");
      if (abs(u - 0.62) < 0.03 + (v - hz) * 0.25 && sin(v * 120 + u * 20) > 0) return pm("picWhite", -0.1);
      return pm("picNight", -0.05 + (sin(u * 40 + v * 60) > 0.7 ? 0.35 : 0));
    },
    // a family tintype: Ma, Pa and two children in their Sunday best (sepia, an oval vignette)
    family: (u, v) => {
      if (hypot((u - 0.5) / 0.47, (v - 0.5) / 0.48) > 1) return pm("picSepia", 0.3);
      const kids = [[0.4, 0.52, 0.72], [0.6, 0.54, 0.66]], grown = [[0.32, 0.24, 1], [0.68, 0.22, 1.05]];
      for (const [x, y, s] of kids) { if (blob(u, v, x, y, 0.055 * s * 1.2, 0.07 * s * 1.2)) return pm("picSepia", u < x ? 0.45 : 0.3); if (v > y + 0.05 && blob(u, v, x, y + 0.3, 0.1 * s, 0.25)) return pm("picSepia", 0.15); }
      for (const [x, y, s] of grown) { if (blob(u, v, x, y, 0.06 * s, 0.075 * s)) return pm("picSepia", u < x ? 0.45 : 0.3); if (v > y + 0.05 && blob(u, v, x, y + 0.42, 0.13 * s, 0.38)) return pm("picDark", 0.05); }
      return pm("picSepia", -0.3 - v * 0.1);
    },
    // the old hound: a brown-and-white hound's portrait, long ears, a red collar, a green ground
    hound: (u, v) => {
      if (blob(u, v, 0.5, 0.42, 0.17, 0.2)) { if (blob(u, v, 0.44, 0.38, 0.025, 0.025) || blob(u, v, 0.56, 0.38, 0.025, 0.025)) return pm("picDark"); if (blob(u, v, 0.5, 0.52, 0.05, 0.035)) return pm("picDark"); return abs(u - 0.5) < 0.04 ? pm("picWhite") : pm("picBrown", 0.15); }
      if (blob(u, v, 0.32, 0.5, 0.06, 0.16) || blob(u, v, 0.68, 0.5, 0.06, 0.16)) return pm("picBrown", -0.2);
      if (v > 0.6 && v < 0.65 && abs(u - 0.5) < 0.14) return pm("picRed");
      if (blob(u, v, 0.5, 0.9, 0.28, 0.28)) return pm("picWhite", u < 0.5 ? 0.1 : -0.1);
      return pm("picGrass", -0.1 + v * 0.1);
    },
  };
  for (const [k, fn] of Object.entries(MORE)) if (!G[k]) { G[k] = fn; WD.GALLERY_NAMES.push(k); }
  const PICS = WD.GALLERY_NAMES;
  // (W2c's frames offer the new pictures too: their params.pic.of is the list the editor shows)
  for (const n of ["wd_frame_gilt", "wd_frame_walnut", "wd_frame_oval", "wd_frame_rustic"]) { const pc = FH.PIECES[n], of = pc && pc.params && pc.params.pic && pc.params.pic.of; if (of) for (const k of Object.keys(MORE)) if (!of.includes(k)) of.push(k); }

  // ================================================================================================= THREE MORE FRAMES
  const FIXED = Object.fromEntries(Object.keys(K.PAL).filter((k) => /^pic/.test(k)).map((k) => [k, "fixed"]));
  Object.assign(K.PAL, { ebonised: ["#5e5668", "#3c3644", "#28242e", "#1a1720"] });
  if (!FH.PAL3.ebonised) FH.PAL3.ebonised = K.PAL.ebonised;
  function frameDef(name, label, kind, d0, more) {
    const t = kind === "oak" ? 2.6 : kind === "shadow" ? 2.2 : 2.4, D = kind === "shadow" ? 5 : 3.6;
    const face = (P) => ({ x0: -P.w / 2 + t, x1: P.w / 2 - t, z0: t, z1: P.h - t, y: kind === "shadow" ? -D + 0.8 : -D + 1.4 });
    F.def(L, name, Object.assign({ label, cat: "Decor", set: "wall art", wall: true, z: 38, h: d0.h + 4, params: { w: { def: d0.w, min: 10, max: 48, step: 2 }, h: { def: d0.h, min: 10, max: 36, step: 2 }, pic: { def: d0.pic, of: PICS } },
      footOf: (P) => ({ w: P.w, d: D }), states: ["default"], interact: { label: "Look at the picture" }, tags: ["picture", "painting", "frame", "wall art"].concat(more.tags || []),
      regionMap: Object.assign({ oak: "trim", walnut: "trim", ebonised: "trim", gilt: "trim2", glass: "glass", iron: "metal", brass: "metal2", linen: "fixed" }, FIXED), palettes: more.palettes,
      outOf: (P, sc) => { const f = face(P); return { picFace: sc === 1 ? f : { x0: f.x0 * sc, x1: f.x1 * sc, z0: f.z0 * sc, z1: f.z1 * sc, y: f.y * sc } }; }, extra: { picture: { gallery: "Village.LibWallDecor.GALLERY (params.pic)", paint: "meta.picFace / record.picFace: the paint layer's face" } } }), (S, st, C, P) => {
      const W = P.w, H = P.h, hw = W / 2, pic = G[P.pic] || G.river, fc = face(P);
      const img = (x, z) => { const u = (x - fc.x0) / (fc.x1 - fc.x0), v = (fc.z1 - z) / (fc.z1 - fc.z0); return pic(u, v) || pm("picDark"); };
      const front = (n) => n[1] > 0.45;
      if (kind === "oak") {
        // a flat oak frame with incised double lines and square corner blocks with a turned rosette
        S.box(-hw, hw, -D, -D + 1.6, 0, H, "oak", { part: "frame", grain: "x", cut: [Box(-hw + t, hw - t, -D + 1.2, 1, t, H - t)], tex: (x, y, z, n) => {
          if (!front(n)) return null; const cb = (hw - abs(x) < t) && (z < t || H - z < t);
          if (cb) { const cx = Math.sign(x) * (hw - t / 2), cz = z < t ? t / 2 : H - t / 2, r = hypot(x - cx, z - cz); return r < 0.5 ? -0.3 : r < 1.1 ? 0.25 : -0.12; }
          const e = min(hw - abs(x), z, H - z); return abs(e - t * 0.4) < 0.35 || abs(e - t * 0.7) < 0.3 ? -0.32 : null; } });
      } else if (kind === "shadow") {
        // a deep walnut box: a moulded front, the sides running back, the picture set at the back behind glass
        S.box(-hw, hw, -D, 0, 0, H, "walnut", { part: "box", cut: [Box(-hw + t, hw - t, -D + 0.6, 1, t, H - t)], tex: (x, y, z, n) => (front(n) ? (min(hw - abs(x), z, H - z) < 0.7 ? 0.25 : min(hw - abs(x), z, H - z) > t - 0.7 ? -0.3 : null) : null) });
        S.box(-hw + t, hw - t, -0.6, -0.2, t, H - t, "glass", { part: "glass", flat: true, a: 0.75, noCast: true, ink: false, clip: [K.shapes.Fn([-hw, -1, 0, hw, 0, H], (x, y, z) => abs((x + hw) / W * 0.8 + z / H - 0.85) * min(W, H) - 0.5)] });
      } else {
        // ebonised, with a gilt slip round the picture
        S.box(-hw, hw, -D, -D + 1.8, 0, H, "ebonised", { part: "frame", cut: [Box(-hw + t, hw - t, -D + 1.2, 1, t, H - t)], tex: (x, y, z, n) => (front(n) ? (min(hw - abs(x), z, H - z) < 0.7 ? 0.3 : null) : null) });
        S.box(-hw + t - 0.9, hw - t + 0.9, -D + 0.6, -D + 1.6, t - 0.9, H - t + 0.9, "gilt", { part: "slip", cut: [Box(-hw + t, hw - t, -D + 1, 1, t, H - t)], tex: (x, y, z, n) => (front(n) && (floor(x * 1.5) + floor(z * 1.5)) % 3 === 0 ? 0.2 : null) });
      }
      S.box(fc.x0, fc.x1, fc.y - 0.6, fc.y, fc.z0, fc.z1, "linen", { part: "pic", flat: true, a: 0.55, tex: (x, y, z) => img(x, z) });
      S.box(-hw + 0.6, hw - 0.6, -D - 0.6 + 0.2, -D + 0.2, 0.6, H - 0.6, "walnut", { part: "back" });
      S.rod([-hw + 2.4, -D + 0.2, H - 1.6], [0, -D + 0.1, H + 3], 0.3, "iron", { part: "wire" }); S.rod([hw - 2.4, -D + 0.2, H - 1.6], [0, -D + 0.1, H + 3], 0.3, "iron", { part: "wire" });
      S.ell(0, -D + 0.1, H + 3.3, 0.7, 0.7, 0.7, "brass", { part: "nail", d: 3 });
    });
  }
  frameDef("wa_frame_oak", "Picture frame (Eastlake oak, corner blocks)", "oak", { w: 22, h: 18, pic: "farm" }, { tags: ["oak", "Eastlake", "corner blocks"], palettes: { "walnut": { trim: "#84502e" }, "cherry": { trim: "#aa5a3e" }, "painted black": { trim: "#3a3036" } } });
  frameDef("wa_frame_shadow", "Shadow box frame (picture behind glass)", "shadow", { w: 16, h: 20, pic: "flowers" }, { tags: ["shadow box", "deep frame", "glass", "keepsake"], palettes: { "oak": { trim: "#b47c46" }, "gilt": { trim: "#ffd86a" } } });
  frameDef("wa_frame_ebony", "Picture frame (ebonised, gilt slip)", "ebony", { w: 28, h: 20, pic: "moonlight" }, { tags: ["ebonised", "black", "gilt", "parlour", "over-mantel"], palettes: { "rosewood": { trim: "#8a3e30" }, "silver slip": { trim2: "#ccd2dc" }, "all gilt": { trim: "#ffd86a" } } });

  if (root.document) F.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
