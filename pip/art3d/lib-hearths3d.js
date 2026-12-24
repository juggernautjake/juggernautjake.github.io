// Asset wave W3, family 4: FIREPLACES AND STOVES, a parametric family that all runs the fire of CATALOGUE C.1 (tools/map-
// editor/CATALOGUE.md B.0 "Fireplaces and stoves", B.4 "Hearths and stoves", C.1 the fireplace state machine, C.2 other fire
// and heat; PLAN §9.3 sims). The home library's stone fireplace (fireplace + its fireplace_fire overlay) and cast-iron
// cookstove (cookstove_iron) stay as they are; this family extends them:
//   FIREPLACES: one build with parameters — the width, the surround (fieldstone, cut stone, brick, river rock, marble, or a
//   cast-iron insert in brick), the mantel (none, a plain shelf on corbels, bracketed, a carved oak mantelpiece, carved with an
//   overmantel mirror) and the hearth in front (stone flags, brick, glazed tile) — as fp_stone, fp_brick and fp_iron (the
//   cast-iron surround), plus fp_cooking (a cooking hearth with its crane, kettle, trivet and Dutch oven).
//   STOVES: the parlour stove (a base burner: nickel bands, mica windows, an urn on top), the pot-belly stove, the Franklin
//   stove (an open iron fireplace on legs), the box stove, and the cookstove as a family (range: six holes, the reservoir and
//   the warming closet; small: four holes; step-top).
// Every piece has the C.1 states: cold (logs laid, grey ash), kindling (laid with paper and sticks), lit (6 flicker frames),
// roaring (6 frames: tall flames, the light reaching further, sparks), embers (4 frames: a slow glow pulse, no flame), ash
// (out, warm grey). meta.anim, meta.light (the C.1 light per state: roaring reach ×1.25, intensity 1, flicker 0.18; embers
// deep red, reach ×0.53, flicker 0.05; out: no light), meta.fire (the sim's numbers and actions, FamKit.FIRE.sim), meta.smoke
// (what the chimney outside shows per state) and meta.chimney { kind: "chimney" | "stovepipe", top } (PLAN §9.3: the
// outdoor chimney or stovepipe it feeds, L.chimney / L.stovepipe). Stoves show their fire through mica windows, slits and
// the glowing iron. The flame and glow paint in the "flame" / "micaGlow" ramps (recolour them for a magic green or blue fire).
// 8 rotations, free scale, both styles (art2d/lib-hearths2d.js). Scale: house-interior.md §2 (the fireplace 58 wide, its
// mantel at ~38, a ceiling 70: chimneys and stovepipes run to 66); period §14.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome;
  if (!F || !K || !FH) { console.warn("lib-hearths3d: needs art3d/lib-famkit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, round, min, max, PI, hypot, atan2 } = Math, { Box, Cyl, Fn, Rod } = K.shapes, L = "hearths", TAU = PI * 2, FI = F.FIRE;
  const REG = { stone: "stone", stoneCut: "stone", stoneRiver: "stone", brick: "stone", marble: "stone", mortar: "stone2", hearthstone: "stone2", tileGreen: "ceramic", oak: "wood", walnut: "wood", iron: "metal", nickel: "metal2", brass: "metal2",
    soot: "fixed", ash: "contents", ember: "flame", char: "contents", wood: "contents", pine: "contents", paper: "contents", micaGlow: "flame", mica: "glass", mirror: "glass", copper: "metal3", gilt: "trim" };
  const def = (name, meta, build) => F.def(L, name, Object.assign({ cat: "Hearth", set: "fireplaces and stoves", states: FI.states, anim: FI.anim, interact: { label: "Tend the fire" } }, meta, {
    regionMap: Object.assign({}, REG, meta.regionMap || {}), tags: ["fire", "hearth", "heat"].concat(meta.tags || []), extra: Object.assign({ fire: FI.sim, smoke: FI.smoke, stateNote: "CATALOGUE C.1: cold, kindling, lit, roaring, embers, ash" }, meta.extra || {}) }), build);
  const { front, top } = F;
  const warmOf = (st) => FI.look(st).glow;
  const sparks = (S, C, st, x, y, z, w) => { if (FI.kind(st) !== "roaring") return; const f = C.frame || 0, R = K.rampOf(C, "flame"); for (let i = 0; i < 4; i++) { const h = K.hash(i, f); S.bill(x + (h - 0.5) * w, y, z + 4 + ((f * 3 + i * 5) % 12), 1, 1, () => (K.hash(i + 3, f) > 0.4 ? R[1] : R[0]), { bias: 3, d: 2 }); } };

  // ================================================================================================= FIREPLACES
  const SURR = ["fieldstone", "cut", "brick", "river", "marble", "iron"], MANTEL = ["none", "shelf", "bracketed", "carved", "overmantel"], HEARTH = ["stone", "brick", "tile"];
  const smat = (s) => ({ fieldstone: "stone", cut: "stoneCut", brick: "brick", river: "stoneRiver", marble: "marble", iron: "brick" }[s] || "stone");
  const mkind = (s) => ({ fieldstone: "field", cut: "cut", brick: "brick", river: "river", iron: "brick" }[s]);
  function fireplace(S, st, C, P, T = {}) {
    const W = P.w, hw = W / 2, bd = 14, D = 24, back = -D + 2.5, fw = T.fw ? T.fw(W) : max(8, min(W * 0.21, 16)), ftop = T.ftop ? T.ftop(W) : min(24, 15 + fw * 0.45), CH = 66;
    const warm = warmOf(st), sm = smat(P.surround), mk = mkind(P.surround), iron = P.surround === "iron", marble = P.surround === "marble";
    const arch = !iron && !marble && P.surround !== "cut" ? 4.6 : P.surround === "cut" ? 2.2 : 0;
    const inBox = (x, y, z) => abs(x) < fw + 0.7 && y > back - 0.7 && z < ftop + arch + 0.8 && (z < ftop || (arch && (x / fw) ** 2 + ((z - ftop) / arch) ** 2 < 1.08));
    const firebox = { bb: [-fw, back, 0.8, fw, -D + bd + 1, ftop + arch + 1], g: (x, y, z) => { const a = Box(-fw, fw, back, -D + bd + 2, 1.2, ftop).g(x, y, z, 0); if (!arch) return a; const b = sqrt((x / fw) ** 2 + ((z - ftop) / arch) ** 2) - 1; return min(a, max(b * 5, back - y, y + D - bd - 2)); } };
    // the chimney breast
    S.box(-hw, hw, -D, -D + bd, 0, CH, sm, { part: "breast", cut: [firebox], tex: (x, y, z, n) => {
      if (inBox(x, y, z)) { const glowy = warm * max(0, 1 - z / (ftop * 0.9)), br = (floor(z / 2.5) + floor((abs(n[0]) > 0.5 ? y : x) / 4 + (floor(z / 2.5) % 2) * 0.5)) % 2; return floor(z * 2.5) % 6 === 0 ? { m: "soot", a: -0.3 + glowy } : { m: glowy > 0.25 ? "brick" : "soot", a: -0.1 + glowy * 0.6 + br * 0.06 }; }
      if (marble) return abs(sin(x * 0.3 + z * 0.7 + sin(z * 0.4) * 2)) < 0.12 ? -0.35 : null;
      const u = abs(n[1]) > 0.5 ? x : abs(n[0]) > 0.5 ? y : x;
      return abs(n[2]) > 0.5 ? F.masonry(mk, x + 40, y + 60, 11) : F.masonry(mk, u + 40, z, 7);
    } });
    if (arch && P.surround !== "brick" && P.surround !== "river") S.box(-2.6, 2.6, -D + bd - 0.6, -D + bd + 0.6, ftop + arch - 0.6, ftop + arch + 4.6, sm, { part: "key", tex: () => 0.15 });
    if (P.surround === "brick") S.fn([-fw - 3, -D + bd - 0.4, ftop - 1, fw + 3, -D + bd + 0.5, ftop + arch + 3], (x, y, z) => max(abs(hypot(x / (fw + 1.4), (z - ftop) / (arch + 1.4)) - 1) * 3 - 1.4, -D + bd - 0.4 - y, y - (-D + bd + 0.5), ftop - 0.5 - z), "brick", { part: "archbricks", tex: (x, y, z) => (floor(atan2(z - ftop, x) * 9) % 2 ? -0.12 : 0.1) });
    // the cast-iron insert: an iron plate with an arched opening, a beaded border and a brass trim round the opening
    if (iron) S.fn([-fw - 5, -D + bd - 0.2, 0, fw + 5, -D + bd + 0.9, ftop + 9], (x, y, z) => max(Box(-fw - 5, fw + 5, -D + bd - 0.2, -D + bd + 0.9, 1, ftop + 9).g(x, y, z, 0), -(max(abs(x) - fw, -(z - 0), z - ftop - 2.5 * sqrt(max(0, 1 - (x / fw) ** 2))))), "iron", { part: "insert",
      tex: (x, y, z, n) => { if (n[1] < 0.4) return null; const e = min(fw + 5 - abs(x), ftop + 9 - z); if (e < 0.9) return 0.25; if (abs(e - 2) < 0.5) return -0.3; const o = max(abs(x) - fw, z - ftop - 2.5 * sqrt(max(0, 1 - (x / fw) ** 2))); return o > 0 && o < 0.9 ? { m: "brass" } : (floor(x * 0.7) + floor(z * 0.7)) % 4 === 0 && e > 3 ? 0.12 : null; } });
    if (marble) S.fn([-fw - 4, -D + bd - 0.3, 0, fw + 4, -D + bd + 1, ftop + 7], (x, y, z) => max(Box(-fw - 4, fw + 4, -D + bd - 0.3, -D + bd + 1, 0, ftop + 7).g(x, y, z, 0), -Box(-fw, fw, -D, -D + bd + 2, 0, ftop).g(x, y, z, 0)), "marble", { part: "marblesurround", tex: (x, y, z) => (abs(sin(x * 0.4 - z * 0.5)) < 0.1 ? -0.3 : null) });
    // the mantel
    const mz = min(40, ftop + arch + (iron || marble ? 10 : 8));
    if (P.mantel !== "none") {
      if (P.mantel === "shelf" || P.mantel === "bracketed") {
        for (const s of [-1, 1]) {
          const x = s * (hw - 6);
          if (P.mantel === "shelf") S.box(x - 3, x + 3, -D + bd - 0.6, -D + bd + 1.4, mz - 4, mz, sm, { part: "corbel" + s, tex: (xx, y, z) => (z < mz - 3 ? -0.2 : 0.1) });
          else S.fn([x - 1, -D + bd, mz - 7, x + 1, -D + bd + 5, mz], (xx, y, z) => max(abs(xx - x) - 0.9, -D + bd - y, (y - (-D + bd)) - 5 * sqrt(max(0, (z - (mz - 7)) / 7)), mz - 7 - z, z - mz), "oak", { part: "bracket" + s, grain: "z" });
        }
        S.box(-hw - 1, hw + 1, -D + bd - 1, -D + bd + 6, mz, mz + 2.4, "oak", { part: "mantel", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - mz - 1.2) < 0.45 ? -0.32 : null) });
      } else {
        // the carved oak mantelpiece: pilasters either side of the opening, a frieze with a carved panel, the shelf
        const px = fw + 6;
        for (const s of [-1, 1]) S.box(s * px - 2.2, s * px + 2.2, -D + bd, -D + bd + 1.8, 0, mz, "oak", { part: "pil" + s, grain: "z", tex: (x, y, z, n) => (front(n) ? (abs(x - s * px) < 1 && z > 3 && z < mz - 4 ? -0.18 : z < 2 || abs(z - mz + 3) < 0.6 ? 0.2 : null) : null) });
        S.box(-px - 2.2, px + 2.2, -D + bd, -D + bd + 1.6, mz - 5.4, mz, "oak", { part: "frieze", grain: "x", tex: (x, y, z, n) => (front(n) ? (abs(x) < 5 && abs(z - mz + 2.7) < 1.6 ? (abs(hypot(x * 0.5, z - mz + 2.7) - 1.2) < 0.4 || abs(z - mz + 2.7) < 0.3 ? -0.3 : 0.12) : null) : null) });
        S.box(-px - 4, px + 4, -D + bd - 1, -D + bd + 4.6, mz, mz + 2, "oak", { part: "mantel", grain: "x", tex: (x, y, z, n) => (front(n) && abs(z - mz - 1) < 0.4 ? -0.3 : null) });
        if (P.mantel === "overmantel") {
          const oz = mz + 2, oh = min(18, CH - oz - 4);
          S.box(-px, px, -D + bd - 0.4, -D + bd + 1.2, oz, oz + oh, "oak", { part: "over", grain: "z", cut: [Box(-px + 2.4, px - 2.4, -D + bd + 0.6, -D + bd + 3, oz + 2, oz + oh - 3)] });
          S.box(-px + 2.4, px - 2.4, -D + bd - 0.2, -D + bd + 0.7, oz + 2, oz + oh - 3, "mirror", { part: "glass", flat: true, a: 0.55, tex: (x, y, z) => (abs(x + (z - oz) * 0.6 - 2) < 0.7 || abs(x + (z - oz) * 0.6 - 5) < 0.4 ? "#ffffff" : null) });
          S.fn([-px - 1, -D + bd - 0.4, oz + oh, px + 1, -D + bd + 2, oz + oh + 4], (x, y, z) => max(abs(x) - px - 1, -D + bd - 0.4 - y, y - (-D + bd + 2), oz + oh - z, (z - oz - oh) - 3.6 * (1 - (x / px) ** 2)), "oak", { part: "pediment", grain: "x" });
        }
      }
    }
    // the hearth in front
    const hk = P.hearth;
    S.box(-hw + 1, hw - 1, -D + bd, 0, 0, 1.4, hk === "brick" ? "brick" : hk === "tile" ? "tileGreen" : "hearthstone", { part: "hearth", tex: (x, y, z, n) => {
      if (!top(n)) return null;
      if (abs(x) < fw && y < -D + bd + 4) return warm ? -0.15 : -0.25;
      if (hk === "brick") { const u = floor((x + 40) / 2), v = floor((y + 40) / 4); const a = (u + v) % 2 ? ((y + 40) % 4 < 1 ? { m: "mortar" } : null) : ((x + 40) % 2 < 1 ? { m: "mortar" } : null); return a; }
      if (hk === "tile") { const fu = ((x + 40) % 4), fv = ((y + 40) % 4); return fu < 1 || fv < 1 ? { m: "mortar", a: 0.2 } : fu < 2 && fv < 2 ? 0.25 : null; }
      return abs(x - 2) < 0.5 || abs(x + hw / 2) < 0.5 ? { m: "mortar" } : K.hash(floor(x / 2), floor(y / 2)) > 0.88 ? 0.15 : null; } });
    // andirons, then the fire (logs, coals, flames)
    for (const x of [-fw * 0.55, fw * 0.55]) { S.rod([x, -D + bd - 2, 1.4], [x, -D + bd - 2, 6.5], 0.7, "iron", { part: "dog" + x }); S.ell(x, -D + bd - 2, 7.2, 1.2, 1.2, 1.2, "brass", { part: "dog" + x, d: 2 }); S.rod([x, -D + bd - 2, 3], [x, back + 1.5, 3], 0.6, "iron", { part: "dog" + x }); }
    F.fire(S, C, st, { x0: -fw * 0.8, x1: fw * 0.8, y0: back + 1, y1: -D + bd - 2.5, z: 0.8 }, { h: ftop * 0.85 });
    sparks(S, C, st, 0, -D + bd - 4, ftop * 0.5, fw);
    if (T.cooking) cooking(S, C, st, fw, ftop, back, D, bd);
  }
  // the cooking hearth's things: a swinging iron crane with a pot hook and the kettle, a trivet with a Dutch oven on the hearth
  function cooking(S, C, st, fw, ftop, back, D, bd) {
    const cx = -fw + 1.4, y = back + 2.5;
    S.rod([cx, y, 2], [cx, y, ftop - 2], 0.6, "iron", { part: "crane" }); S.rod([cx, y, ftop - 3], [fw * 0.5, y + 2, ftop - 3], 0.55, "iron", { part: "crane" }); S.rod([cx, y, ftop - 9], [fw * 0.2, y + 1.6, ftop - 3.4], 0.5, "iron", { part: "crane" });
    S.rod([fw * 0.1, y + 1.8, ftop - 3], [fw * 0.1, y + 1.8, ftop - 8], 0.3, "iron", { part: "hook", d: 2 });
    S.cyl(fw * 0.1, y + 1.8, 3.4, ftop - 14, ftop - 8.6, "iron", { part: "kettle", prof: (t) => 0.8 + 0.2 * sin(t * PI) });
    S.torus(fw * 0.1, y + 1.8, ftop - 8.4, 3, 0.35, "y", "iron", { part: "bail", clip: [Box(-30, 30, -30, 30, ftop - 8.4, ftop)] });
    if (FI.look(st).fl > 0) K.steam(S, fw * 0.1 + 2, y + 2, ftop - 8, C.frame || 0, 2);
    // the trivet and the Dutch oven at the hearth's corner
    const tx = fw + 3.5, ty = -D + bd + 4;
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3; S.rod([tx + cos(a) * 2.6, ty + sin(a) * 2.6, 1.4], [tx + cos(a) * 2.2, ty + sin(a) * 2.2, 3.6], 0.35, "iron", { part: "trivet" }); }
    S.cyl(tx, ty, 3.4, 3.6, 7, "iron", { part: "oven" }); S.ell(tx, ty, 7.2, 3.6, 3.6, 0.9, "iron", { part: "oven" }); S.ell(tx, ty, 8.2, 0.8, 0.8, 0.6, "iron", { part: "oven", d: 2 });
    if (warmOf(st) > 0) for (let i = 0; i < 5; i++) S.ell(tx + (K.hash(i, 1) - 0.5) * 5, ty + (K.hash(i, 2) - 0.5) * 4, 8.2, 0.6, 0.6, 0.3, "ember", { part: "coal" + i, tex: () => ({ c: "#ff8a3a", glow: true, d: 2 }) });
  }
  const FPP = (d) => ({ w: { def: d.w ?? 58, min: d.min ?? 40, max: d.max ?? 88, step: 2 }, surround: { def: d.surround, of: SURR }, mantel: { def: d.mantel, of: MANTEL }, hearth: { def: d.hearth, of: HEARTH } });
  const fpMeta = (label, d, more) => Object.assign({ label, h: 66, params: FPP(d), footOf: (P) => ({ w: P.w, d: 24 }), against: "wall", surfaceOf: (P) => (P.mantel === "none" ? null : 40), tags: ["fireplace", "chimney", "mantel"].concat(d.tags || []), palettes: d.palettes,
    light: FI.light({ x: 0, y: -15, z: 6 }, { reach: 66, size: 3 }), extra: { variantOf: "fireplace", chimney: { kind: "chimney", top: { x: 0, y: -17, z: 66 }, link: "L.chimney" }, poke: { x: 0, y: 4 }, warm: { x: 0, y: 6, r: 20 } } }, more || {});
  def("fp_stone", fpMeta("Fireplace (stone; any surround, mantel and hearth)", { surround: "fieldstone", mantel: "shelf", hearth: "stone", tags: ["stone", "fieldstone"], palettes: { "grey fieldstone": { stone: "#a29ea8" }, "sandstone": { stone: "#d8b88a" }, "dark slate": { stone: "#6a7080" } } }),
    (S, st, C, P) => fireplace(S, st, C, P));
  def("fp_brick", fpMeta("Fireplace (brick, bracketed shelf)", { surround: "brick", mantel: "bracketed", hearth: "brick", tags: ["brick"], palettes: { "red brick": { stone: "#965444" }, "buff brick": { stone: "#d8b880" }, "whitewashed": { stone: "#efe8dc" } } }),
    (S, st, C, P) => fireplace(S, st, C, P));
  def("fp_iron", fpMeta("Fireplace (cast-iron surround, carved mantel)", { surround: "iron", mantel: "carved", hearth: "tile", tags: ["cast iron", "insert", "parlour", "carved", "tile"], palettes: { "walnut mantel": { wood: "#84502e" }, "blue tiles": { ceramic: "#7aa0d8" }, "nickel trim": { metal2: "#c8d0dc" } } }),
    (S, st, C, P) => fireplace(S, st, C, P));
  def("fp_cooking", fpMeta("Cooking hearth (crane, kettle, Dutch oven)", { w: 72, min: 60, max: 96, surround: "fieldstone", mantel: "shelf", hearth: "stone", tags: ["cooking hearth", "crane", "kettle", "dutch oven", "kitchen"], palettes: { "brick": { stone: "#965444" } } }, { interact: { label: "Tend the fire" } }),
    (S, st, C, P) => fireplace(S, st, C, P, { cooking: true, fw: (W) => min(W * 0.3, 22), ftop: () => 26 }));

  // ================================================================================================= STOVES
  const pipe = (S, x, y, z0, z1, toWall) => {
    S.cyl(x, y, 2.2, z0, z1, "iron", { part: "pipe", tex: (xx, yy, z) => ((z - z0) % 11 < 0.8 ? 0.3 : null) });
    if (toWall != null) S.cylY(x, z1 - 2.2, 2.2, toWall, y, "iron", { part: "pipe" });
    S.cylX(y + 2.4, z0 + 7, 0.5, x - 3, x + 0.4, "iron", { part: "damper", d: 2 }); S.ell(x - 3, y + 2.4, z0 + 7, 0.8, 0.8, 0.8, "brass", { part: "damper", d: 3 });
  };
  const glowTex = (C, st, inside) => (x, y, z, n) => (inside(x, y, z, n) ? F.glowWin(C, st, x * 2, z * 2) || { m: "soot", a: -0.25 } : null);
  const stoveLight = (at, reach) => FI.light(at, { reach, size: 1 });

  // the parlour stove (a base burner): cast iron on four legs, nickel bands, three mica windows round the firepot, the
  // swing-top with an urn finial, a nickel foot rail; the pipe out of its back into the chimney
  def("st_parlour", { label: "Parlour stove (base burner, mica windows)", w: 20, d: 20, h: 40, against: "wall", tags: ["parlour stove", "base burner", "nickel", "mica", "stove"], palettes: { "black and nickel": { metal: "#4e4a56", metal2: "#c8d0dc" }, "blued": { metal: "#3c4e74" }, "brass trim": { metal2: "#f2c14a" } },
    light: stoveLight({ x: 0, y: -2, z: 11 }, 46), extra: { chimney: { kind: "stovepipe", top: { x: 0, y: -20, z: 34 }, link: "L.stovepipe" } } }, (S, st, C) => {
    const cy = -10, L0 = FI.look(st);
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; S.rod([cos(a) * 6, cy + sin(a) * 6, 5], [cos(a) * 8.4, cy + sin(a) * 8.4, 0.5], 1, "iron", { part: "leg" + i, r1: 0.7 }); }
    S.cyl(0, cy, 8.4, 4.4, 6.4, "iron", { part: "base" }); S.torus(0, cy, 6.6, 8.4, 0.5, "z", "nickel", { part: "rail" });
    // the firepot drum with three mica windows on its front half
    const winAt = (x, y, z) => { if (z < 8.5 || z > 15.5) return false; const a = atan2(y - cy, x); return [PI / 2, PI / 2 + 0.9, PI / 2 - 0.9].some((c) => abs(a - c) < 0.3); };
    S.cyl(0, cy, 7.6, 6.4, 18, "iron", { part: "pot", tex: (x, y, z, n) => { if (winAt(x, y, z)) return F.glowWin(C, st, x * 2, z * 2) || { m: "mica", a: 0.05 }; if (abs(z - 7.4) < 0.6 || abs(z - 17) < 0.6) return { m: "nickel" }; return L0.fl > 0.8 && z < 12 ? { m: "ember", a: -0.35 } : null; } });
    S.cyl(0, cy, 6.4, 18, 30, "iron", { part: "drum", prof: (t) => 1 - 0.12 * sin(t * PI), tex: (x, y, z) => (abs(z - 19) < 0.6 || abs(z - 29) < 0.6 ? { m: "nickel" } : floor(atan2(y - cy, x) * 6) % 2 && z > 21 && z < 27 ? -0.12 : null) });
    S.ell(0, cy, 30.4, 6.8, 6.8, 3, "nickel", { part: "dome" }); S.cyl(0, cy, 1.6, 32.5, 35, "nickel", { part: "urn", prof: (t) => 0.6 + 0.6 * sin(t * PI) }); S.ell(0, cy, 35.8, 0.9, 0.9, 0.9, "nickel", { part: "urn", d: 2 });
    S.cylY(0, 26, 2.2, -20, cy - 5, "iron", { part: "pipe" });
    sparks(S, C, st, 0, cy + 7, 10, 3);
  });
  // the pot-belly stove: legs on a base plate, the ash-pit door, the round belly (glowing red when it roars), the collar, the
  // feed door with its draft wheel, a stovepipe straight up to the ceiling
  def("st_potbelly", { label: "Pot-belly stove", w: 18, d: 18, h: 66, against: "free", tags: ["pot-belly", "potbelly", "stove", "schoolhouse", "store"], palettes: { "black": { metal: "#4e4a56" }, "rusty": { metal: "#8a4a2a" }, "nickel trim": { metal2: "#c8d0dc" } },
    light: stoveLight({ x: 0, y: -4, z: 14 }, 50), extra: { chimney: { kind: "stovepipe", top: { x: 0, y: -9, z: 66 }, link: "L.stovepipe" } } }, (S, st, C) => {
    const cy = -9, L0 = FI.look(st), hot = L0.fl > 0.8 ? 0.6 : L0.fl > 0 ? 0.25 : L0.glow > 0 ? 0.15 : 0;
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; S.rod([cos(a) * 5, cy + sin(a) * 5, 4], [cos(a) * 7.4, cy + sin(a) * 7.4, 0.4], 0.9, "iron", { part: "leg" + i, r1: 0.7 }); }
    S.cyl(0, cy, 6.6, 3.6, 5, "iron", { part: "plate" });
    S.cyl(0, cy, 5.4, 5, 10, "iron", { part: "ashpit", tex: glowTex(C, st, (x, y, z, n) => n[1] > 0.6 && abs(x) < 2.2 && z > 6 && z < 8 && floor(x * 1.5) % 2 === 0) });
    S.cyl(0, cy, 7.8, 10, 24, "iron", { part: "belly", prof: (t) => 0.72 + 0.28 * sin(t * PI), tex: (x, y, z) => (hot && z < 19 && z > 11 && K.hash(floor(x * 1.3), floor(z * 1.3)) < hot ? { m: "ember", a: -0.3 + hot * 0.3 } : abs(z - 17) < 0.5 ? 0.2 : null) });
    S.cyl(0, cy, 5.8, 24, 27, "iron", { part: "collar", tex: (x, y, z) => (abs(z - 25.5) < 0.6 ? { m: "nickel" } : null) });
    S.cyl(0, cy, 4.6, 27, 30, "iron", { part: "top" });
    S.box(-2.8, 2.8, cy + 6.4, cy + 7.6, 16, 21, "iron", { part: "door", tex: (x, y, z, n) => (n[1] > 0.5 ? (hypot(x, z - 18.5) < 1.4 ? F.glowWin(C, st, x * 3, z * 3) || { m: "nickel" } : abs(x) > 2.2 || abs(z - 18.5) > 2 ? 0.2 : null) : null) });
    S.rod([2.8, cy + 7.6, 18.5], [4.4, cy + 7.9, 18.5], 0.4, "nickel", { part: "latch", d: 3 });
    pipe(S, 0, cy, 30, 66, null);
    sparks(S, C, st, 0, cy + 8, 14, 3);
  });
  // the Franklin stove: an open iron fireplace on legs (the back plate, angled cheeks, a top), brass finials on the front
  // corners, a hearth plate in front, the pipe up from its back; the fire shows in it like a fireplace's
  def("st_franklin", { label: "Franklin stove (open front)", w: 30, d: 20, h: 66, against: "wall", tags: ["franklin stove", "open stove", "cast iron"], palettes: { "black": { metal: "#4e4a56" }, "brass finials": { metal2: "#f2c14a" } },
    light: stoveLight({ x: 0, y: -10, z: 8 }, 56), extra: { chimney: { kind: "stovepipe", top: { x: 0, y: -20, z: 66 }, link: "L.stovepipe" } } }, (S, st, C) => {
    const y0 = -17, y1 = -6, z0 = 6, z1 = 22, hw0 = 12, hw1 = 9;
    // the body: a trapezoid (wider at the front) open at the front
    S.fn([-hw0 - 1, y0 - 1, z0, hw0 + 1, y1 + 1, z1], (x, y, z) => { const t = (y - y0) / (y1 - y0), half = hw1 + (hw0 - hw1) * t; return max(abs(x) - half, y0 - y, y - y1, z0 - z, z - z1); }, "iron", { part: "body",
      cut: [Fn([-hw0, y0 + 1, z0 + 1, hw0, y1 + 2, z1 - 1], (x, y, z) => { const t = (y - y0) / (y1 - y0), half = hw1 + (hw0 - hw1) * t - 1; return max(abs(x) - half, y0 + 1 - y, z0 + 1 - z, z - (z1 - 3 - 2 * (1 - (x / hw0) ** 2) * 0)); })],
      tex: (x, y, z, n) => (y > y0 + 0.9 && z > z0 + 0.9 && z < z1 - 1 && n[1] > -0.2 && abs(x) < hw0 - 1 ? { m: "soot", a: -0.2 + warmOf(st) * 0.4 } : abs(z - z1 + 1.5) < 0.6 ? 0.25 : null) });
    S.box(-hw0 - 1, hw0 + 1, y0 - 1, y1 + 1.4, z1, z1 + 1.6, "iron", { part: "topplate" });
    for (const s of [-1, 1]) { S.rod([s * hw0, y1, z0], [s * (hw0 + 1.4), y1 + 1.4, 0.4], 1, "iron", { part: "leg" + s, r1: 0.7 }); S.rod([s * hw1, y0 + 1, z0], [s * hw1, y0, 0.4], 0.9, "iron", { part: "bleg" + s }); S.ell(s * (hw0 + 0.6), y1 + 0.6, z1 + 2.6, 1, 1, 1.3, "brass", { part: "fin" + s, d: 2 }); }
    S.box(-hw0 - 2, hw0 + 2, y1 - 1, 0, 0, 0.8, "iron", { part: "hearthplate", tex: (x, y, z, n) => (n[2] > 0.5 && (abs(x) > hw0 || y > -1) ? 0.15 : null) });
    F.fire(S, C, st, { x0: -hw1 + 1.5, x1: hw1 - 1.5, y0: y0 + 2, y1: y1 - 1, z: z0 + 1 }, { h: 12, small: false });
    pipe(S, 0, y0 + 3, z1 + 1.6, 66, null);
    sparks(S, C, st, 0, y1 - 2, z0 + 6, 8);
  });
  // the box stove: a long cast-iron box on four legs (wood goes in end-on), a feed door with a draft slide on the front, a
  // cooking lid on top, the pipe from the back of its top
  def("st_box", { label: "Box stove", w: 28, d: 14, h: 66, against: "wall", tags: ["box stove", "wood stove", "cast iron"], palettes: { "black": { metal: "#4e4a56" }, "rust": { metal: "#8a4a2a" } },
    light: stoveLight({ x: 0, y: -1, z: 9 }, 40), extra: { chimney: { kind: "stovepipe", top: { x: 8, y: -12, z: 66 }, link: "L.stovepipe" } } }, (S, st, C) => {
    const L0 = FI.look(st);
    for (const sx of [-1, 1]) for (const y of [-12, -2]) S.rod([sx * 11, y, 5], [sx * 12.4, y + (y < -6 ? -1 : 1), 0.4], 0.9, "iron", { part: "leg" + sx + y, r1: 0.6 });
    S.box(-13, 13, -13, -1, 5, 15, "iron", { part: "box", r: 0.5, tex: (x, y, z, n) => { if (front(n) && abs(z - 10) < 3.6 && abs(x + 4) < 4.4) return abs(z - 8) < 0.5 && floor(x * 1.5) % 2 === 0 ? F.glowWin(C, st, x * 3, z) || "#221e2a" : abs(x + 4) > 3.6 || abs(z - 10) > 2.9 ? 0.2 : null; if (front(n) && abs(x - 6) < 3 && abs(z - 10) < 2.4) return panelBoss(x - 6, z - 10); return L0.fl > 0.8 && z < 10 && K.hash(floor(x), floor(z)) > 0.6 ? { m: "ember", a: -0.35 } : null; } });
    S.ell(0, -0.6, 10, 0.7, 0.6, 0.7, "nickel", { part: "latch", d: 3 });
    S.cyl(-5, -7, 3.6, 15, 15.8, "iron", { part: "lid", tex: (x, y) => (abs(hypot(x + 5, y + 7) - 2.6) < 0.4 ? -0.3 : null) });
    pipe(S, 8, -9, 15.8, 66, null);
    sparks(S, C, st, -4, 0, 12, 2);
  });
  const panelBoss = (u, v) => (abs(hypot(u, v * 1.3) - 1.8) < 0.45 ? 0.25 : null);

  // the cookstove as a family (variantOf the home library's cookstove_iron): range — six holes, the reservoir, the warming
  // closet on its rods and the high pipe; small — four holes, no reservoir; step — a step-top (the back holes raised)
  def("st_cookstove", { label: "Cookstove (range, small, step-top)", w: 38, d: 20, h: 66, against: "wall", params: { kind: { def: "range", of: ["range", "small", "step"] } }, footOf: (P) => ({ w: P.kind === "range" ? 38 : P.kind === "step" ? 30 : 26, d: 20 }),
    surfaceOf: () => 18.6, tags: ["cookstove", "range", "kitchen", "stove", "kettle", "oven"], palettes: { "black and nickel": { metal: "#4e4a56" }, "blue enamel": { metal: "#5a729e" }, "cream enamel": { metal: "#efe0bc" } },
    light: stoveLight({ x: -8, y: -1, z: 10 }, 40), extra: { variantOf: "cookstove_iron", chimney: { kind: "stovepipe", top: { x: -9, y: -20, z: 66 }, link: "L.stovepipe" }, hob: { hotFrom: "lit", simmer: ["lit", "roaring"] } } }, (S, st, C, P) => {
    const kind = P.kind, W2 = kind === "range" ? 19 : kind === "step" ? 15 : 13, L0 = FI.look(st), Ix = "iron", lit = L0.fl > 0 || L0.glow > 0, f = C.frame || 0;
    const hot = (k) => (lit ? F.glowWin(C, st, k * 7, f) : null);
    const resv = kind === "range" ? 5.5 : 0, x1 = W2 - resv;
    S.box(-W2, x1, -18, -2, 4, 17, Ix, { part: "body", tex: (x, y, z, n) => (front(n) && abs(z - 16) < 0.5 ? { m: "nickel" } : null) });
    const lidRing = (x, y, cx, cy, r) => { const d = hypot(x - cx, (y - cy) * 1.15); return abs(d - r) < 0.55 ? 2 : d < 0.9 ? 1 : 0; };
    const holes = kind === "range" ? [[-14, -14], [-6, -14], [2, -14], [-14, -6], [-6, -6], [2, -6]] : kind === "small" ? [[-8, -14], [0, -14], [-8, -6], [0, -6]].map(([x, y]) => [x - 1, y]) : [[-9, -6], [-1, -6]];
    S.box(-W2 - 1, x1 + 1, -19.5, -1, 17, 18.6, Ix, { part: "top", tex: (x, y, z, n) => { if (!top(n)) return null; for (const [cx, cy] of holes) { const r = lidRing(x, y, cx, cy, 3); if (r === 2) return L0.fl > 0.8 ? { m: "ember", a: -0.45 } : -0.32; if (r === 1) return 0.3; } return null; } });
    if (kind === "step") { S.box(-W2 - 1, x1 + 1, -19.5, -11, 18.6, 23, Ix, { part: "step", tex: (x, y, z, n) => { if (!top(n)) return null; for (const [cx, cy] of [[-9, -15], [-1, -15]]) { const r = lidRing(x, y, cx, cy, 2.8); if (r === 2) return L0.fl > 0.8 ? { m: "ember", a: -0.45 } : -0.32; } return null; } }); }
    if (resv) S.box(x1, W2 + 0.5, -18.5, -1.5, 4, 18.6, "nickel", { part: "res", tex: (x, y, z, n) => (top(n) ? (abs(y + 10) < 0.5 ? -0.3 : null) : F.panel(front(n) ? x : y, z, front(n) ? x1 + 1 : -17, front(n) ? W2 - 0.5 : -3, 6, 15)) });
    S.cylX(-0.4, 15.4, 0.5, -W2 - 0.5, x1 - 0.5, "nickel", { part: "rail", d: 2 });
    // the firebox door (left) with its draft slits glowing, the oven door with the nameplate
    const fx0 = -W2 + 2, fx1 = -W2 + 10;
    S.box(fx0, fx1, -2, -1.2, 6.5, 14, Ix, { part: "fdoor", tex: (x, y, z, n) => (front(n) ? (abs(z - 9) < 0.6 && floor(x) % 2 === 0 ? hot(floor(x)) || "#221e2a" : F.panel(x, z, fx0 + 1, fx1 - 1, 7.5, 13, false)) : null) });
    S.ell(fx1 - 1, -1, 11, 0.8, 0.6, 0.8, "nickel", { part: "fknob", d: 3 });
    S.box(fx1 + 1.5, x1 - 1.5, -2, -1.2, 5.5, 15, Ix, { part: "odoor", tex: (x, y, z, n) => { if (!front(n)) return null; const cx = (fx1 + x1) / 2, e = ((x - cx) / 3.4) ** 2 + ((z - 10.5) / 2) ** 2; return e < 1 ? { m: "nickel", a: e < 0.4 ? 0.25 : 0 } : F.panel(x, z, fx1 + 2.5, x1 - 2.5, 6.5, 14, false); } });
    S.box(fx0, fx1, -1.8, -1.2, 4.4, 6, Ix, { part: "ash", tex: (x) => (L0.glow > 0.5 && abs(x - (fx0 + fx1) / 2) < 1.5 ? hot(2) : abs(x - (fx0 + fx1) / 2) < 1.5 ? 0.3 : null) });
    for (const x of [-W2 + 1, x1 - 1.5]) for (const y of [-17, -3]) S.rod([x, y, 4.5], [x + (x < 0 ? -0.8 : 0.8), y + (y < -10 ? -0.6 : 0.6), 0.6], 1.1, Ix, { part: "leg", r1: 0.8 });
    // the warming closet (range), the stovepipe
    if (kind === "range") { for (const x of [-16, 12]) S.rod([x, -18, 18.6], [x, -18, 27], 0.6, "nickel", { part: "rod" + x }); S.box(-18, 14, -20, -15, 27, 33, Ix, { part: "warm", tex: (x, y, z, n) => (front(n) ? (abs(z - 27.6) < 0.5 || abs(z - 32.4) < 0.5 ? { m: "nickel" } : F.panel(x, z, -16.5, 12.5, 28.5, 31.5, false)) : null) }); }
    const px = -W2 + 10, pz0 = kind === "range" ? 33 : kind === "step" ? 23 : 18.6;
    pipe(S, px, -17.5, pz0, 66, -22);
    // the kettle on the front right hole (steaming when the fire's going)
    const [kx, ky] = holes[holes.length - 1];
    S.cyl(kx, ky, 3.6, 18.6, 23, "copper", { prof: (t) => (t < 0.6 ? 1 : 1 - (t - 0.6) * 1.2), part: "kettle" }); S.ell(kx, ky, 23.3, 1.1, 1.1, 0.8, "copper", { part: "kettle", d: 2 });
    S.rod([kx - 3.4, ky, 20.4], [kx - 6, ky, 23.4], 0.7, "copper", { part: "spout", r1: 0.5 });
    S.torus(kx, ky, 23.4, 2.8, 0.5, "x", "iron", { R2: 3, part: "bail", clip: [Box(-40, 40, -30, 10, 23.6, 40)] });
    if (L0.fl > 0) K.steam(S, kx - 6.6, ky, 24, f, FI.kind(st) === "roaring" ? 4 : 3);
  });

  if (root.document) F.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
