// DOORS THAT OPEN EVERY WAY (2026-10-06, the owner: "We need doors that can open and close from all directions"): every door
// type of the house as ONE swinging model each (dr_*), so a door turns to any of the 8 views, swings INTO or OUT OF the room
// (params.swing "in" | "out"; the pantry's swinging door goes both ways), hangs on its LEFT or RIGHT hinges (params.hinge),
// and has the frames of its swing: closed → swing1 → ajar → swing2 → open (meta.swing.frames; the game picks the frame from
// how far open it is, shared/village-house.js tickDoors). The sliding ones (pocket, barn) slide in the same five frames.
// BROKEN states (meta.broken, Village.Broken): kicked in (the leaf flat on the floor), off a hinge (hanging by its top hinge),
// splintered (a hole stove through it). Each is the swinging twin of a door the house already has (meta.variantOf: the
// structure library's face-on / from-above doors, art3d/lib-structure3d.js, lib-openings3d.js, interior3d.js door_side and
// front_door, the cellar's little iron door), so the editor offers it as "the same door, every way".
// The model: the wall's middle plane at y = −d/2 (d: twice the leaf, so the leaf stays in the footprint both ways), the
// jambs, head and casing on both faces, a threshold; the leaf on its hinge pin at the jamb's room face (in) or yard face
// (out). params: w (the opening, 16–48), h (55: the house's doors, 40–72), hinge, swing. Scale (house-interior.md §2): a door
// 24 × 55. Period (§14): pine, oak, milk paint, strap hinges, thumb latches, porcelain knobs, wavy glass.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, O = V.ObjKit, K = V.LibKit, FH = V.FurnHome;
  if (!O) { console.warn("lib-doors3d: needs art3d/lib-objkit3d.js"); return; }
  const { sin, cos, abs, floor, min, max, PI, hypot } = Math, L = "doors", Box = K.shapes.Box, H = O.hash;
  const add = (o) => { for (const [k, r] of Object.entries(o)) { if (!K.PAL[k]) K.PAL[k] = r; if (!FH.PAL3[k]) FH.PAL3[k] = r; } };
  add({
    drPine: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"], drOak: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"], drMilk: ["#b8ccc6", "#94aca6", "#6e8882", "#4c605c"],
    drRed: ["#d27a62", "#a84e40", "#7c3430", "#4e2020"], drWhite: ["#fffaf0", "#ece2cc", "#c8baa0", "#988a72"], drTrim: ["#e2b47c", "#c08e56", "#966838", "#664422"],
    drIron: ["#77737f", "#4e4a56", "#36323e", "#221e2a"], drBrass: ["#fff0a8", "#e8c060", "#b8862c", "#6e4a1c"], drKnob: ["#ffffff", "#f2eee6", "#cdc6b8", "#8e8676"],
    drGlass: ["#f4fcff", "#cfe6f2", "#9cc0d4", "#6a8ca2"], drMesh: ["#a8acb4", "#868a94", "#666a74", "#484c56"], drGreen: ["#a8c090", "#7a9468", "#56704a", "#3a4c32"],
    drDark: ["#5a4a44", "#3c302c", "#28201e", "#181212"],
  });
  const REG = { drPine: "wood", drOak: "wood", drMilk: "paint", drRed: "paint", drWhite: "paint", drGreen: "paint", drTrim: "trim", drIron: "metal", drBrass: "metal", drKnob: "detail", drGlass: "glass", drMesh: "metal2", drDark: "contents" };
  const SW = ["closed", "swing1", "ajar", "swing2", "open"], ANG = [0, 0.42, 0.78, 1.18, 1.57], SLIDE = [0, 0.25, 0.5, 0.75, 1];
  const BROKE = ["kicked", "offhinge", "splintered"];
  const PAL_DOOR = { "scrubbed pine": { wood: "#c49058", paint: "#c49058" }, "milk blue": { wood: "#7a948e", paint: "#7a948e" }, "barn red": { wood: "#a24e40", paint: "#a24e40" }, "green": { wood: "#6e925e", paint: "#6e925e" }, "white": { wood: "#ece2cc", paint: "#ece2cc" }, "walnut trim": { trim: "#7c5236" } };

  // ---- the panel texture: raised panels (bevel lit top / left, shaded bottom / right) on both faces of a leaf. rects in
  // leaf space [u0, z0, u1, z1] (u across from the leaf's left edge, z up)
  function panels(x0, rects, o = {}) {
    return (x, y, z, n) => {
      if (abs(n[1]) < 0.55) return null;
      const u = n[1] > 0 ? x - x0 : (o.w || 0) - (x - x0);
      for (const [a, b, c, d] of rects) {
        if (u < a || u > c || z < b || z > d) continue;
        const e = min(u - a, c - u, z - b, d - z);
        if (e < 0.55) return -0.3;
        if (e < 1.5) return (u - a < 1.5 || d - z < 1.5) && !(c - u < 1.5 || z - b < 1.5) ? 0.2 : -0.16;
        return o.field ?? -0.04;
      }
      return o.rest ? o.rest(u, z) : null;
    };
  }
  // the frame: jambs, head, casing on both faces, the threshold
  function frame(S, P, cy, trim, o = {}) {
    const hw = P.w / 2, h = P.h, t = o.t ?? 3;
    for (const s of [-1, 1]) S.box(s < 0 ? -hw - 2 : hw, s < 0 ? -hw : hw + 2, cy - t, cy + t, 0, h + 0.4, trim, { part: "jamb" + s, grain: "z" });
    S.box(-hw - 2, hw + 2, cy - t, cy + t, h + 0.4, h + 2.4, trim, { part: "head", grain: "x" });
    for (const f of [-1, 1]) {
      const y0 = f > 0 ? cy + t : cy - t - 0.6, y1 = f > 0 ? cy + t + 0.6 : cy - t;
      for (const s of [-1, 1]) S.box(s < 0 ? -hw - 4 : hw, s < 0 ? -hw : hw + 4, y0, y1, 0, h + 0.4, trim, { part: "casing" + f + s, grain: "z" });
      S.box(-hw - 4.6, hw + 4.6, y0, y1, h + 0.4, h + 4, trim, { part: "cap" + f, grain: "x", tex: (x, y, z) => (z > h + 3.3 ? 0.2 : null) });
    }
    if (o.sill !== false) S.box(-hw, hw, cy - t, cy + t, 0, 0.6, o.sillM || "drOak", { part: "sill", grain: "x" });
  }
  // the leaf (closed, in the wall): x from -hw to hw, y from yA to yB (thickness 1.6), z from 0.8 to h; a builder decorates it
  // through lf.box / lf.add (plain shapes in the leaf's closed frame); the whole leaf is turned to the state's angle
  function leafCtx(S, P, cy, swingIn) {
    const hw = P.w / 2, yA = swingIn ? cy + 3 - 1.6 : cy - 3, yB = yA + 1.6;
    return { hw, yA, yB, ym: (yA + yB) / 2, z0: 0.8, z1: P.h - 0.2, x0: -hw + 0.3, x1: hw - 0.3, face: (side) => (side > 0 ? yB : yA) };
  }
  // the angle a leaf turns (about z, its hinge pin) for left / right hinges swinging in / out
  const sign = (P, swingIn) => (P.hinge === "right" ? -1 : 1) * (swingIn ? 1 : -1);
  // a knob (porcelain or brass) / a thumb latch on both faces at (x, z)
  function knob(S, lf, x, z, m = "drKnob") { for (const s of [-1, 1]) { const y = lf.face(s) + s * 0.5; S.ell(x, y, z, 0.9, 0.7, 0.9, m, { part: "knob" + s, d: 3 }); S.box(x - 0.6, x + 0.6, min(y, lf.face(s)), max(y, lf.face(s)), z - 2, z + 1.4, "drBrass", { part: "rose" + s, d: 2 }); } }
  function latch(S, lf, x, z) { for (const s of [-1, 1]) { const y = lf.face(s); S.box(x - 0.5, x + 0.5, min(y, y + s * 0.5), max(y, y + s * 0.5), z - 3, z + 2, "drIron", { part: "latch" + s, d: 3 }); } S.rod([x - 3, lf.face(1) + 0.6, z + 1.6], [x + 0.6, lf.face(1) + 0.6, z + 1.6], 0.3, "drIron", { part: "bar", d: 3 }); }
  function strap(S, lf, hingeX, z, len, dir) { for (const s of [-1, 1]) { const y = lf.face(s); S.box(min(hingeX, hingeX + dir * len), max(hingeX, hingeX + dir * len), min(y, y + s * 0.4), max(y, y + s * 0.4), z - 0.7, z + 0.7, "drIron", { part: "strap" + s + z, d: 3 }); } }

  // ---- the leaf styles: (S, lf, P, o) in the closed frame. Each returns nothing; mats from o.m (the wood) and o.paint
  const LEAVES = {
    plank(S, lf, P, o) {   // ledge-and-brace: four boards, two ledges and a brace on the back, strap hinges, a thumb latch
      const w = lf.x1 - lf.x0, nb = 4;
      S.box(lf.x0, lf.x1, lf.yA, lf.yB, lf.z0, lf.z1, o.m, { part: "leaf", grain: "z", tex: (x, y, z, n) => (abs(n[1]) > 0.5 && ((x - lf.x0) % (w / nb)) < 0.45 ? -0.3 : null) });
      for (const zz of [lf.z0 + P.h * 0.18, lf.z1 - P.h * 0.18]) S.box(lf.x0 + 1, lf.x1 - 1, lf.yA - 0.8, lf.yA, zz - 1.6, zz + 1.6, o.m, { part: "ledge" + zz, grain: "x" });
      const za = lf.z0 + P.h * 0.18 + 1.6, zb = lf.z1 - P.h * 0.18 - 1.6, L0 = o.hingeL ? lf.x0 + 1.5 : lf.x1 - 1.5, L1 = o.hingeL ? lf.x1 - 1.5 : lf.x0 + 1.5;
      S.rod([L0, lf.yA - 0.4, za], [L1, lf.yA - 0.4, zb], 0.8, o.m, { part: "brace" });
      const hx = o.hingeL ? lf.x0 : lf.x1, dir = o.hingeL ? 1 : -1;
      for (const zz of [lf.z0 + P.h * 0.18, lf.z1 - P.h * 0.18]) strap(S, lf, hx, zz, w * 0.55, dir);
      latch(S, lf, o.hingeL ? lf.x1 - 2.6 : lf.x0 + 2.6, P.h * 0.5);
    },
    panel(S, lf, P, o) {   // four panels (two over two), painted, a porcelain knob
      const w = lf.x1 - lf.x0, h = lf.z1 - lf.z0, st = 2.6, pw = (w - st * 3) / 2;
      const R = []; for (let i = 0; i < 2; i++) { R.push([st + i * (pw + st), st + 2, st + i * (pw + st) + pw, h * 0.42]); R.push([st + i * (pw + st), h * 0.42 + st + 2, st + i * (pw + st) + pw, h - st]); }
      S.box(lf.x0, lf.x1, lf.yA, lf.yB, lf.z0, lf.z1, o.paint || o.m, { part: "leaf", tex: panels(lf.x0, R.map(([a, b, c, d]) => [a, b + lf.z0, c, d + lf.z0]), { w }) });
      if (!o.noKnob) knob(S, lf, o.hingeL ? lf.x1 - 2.4 : lf.x0 + 2.4, P.h * 0.5);
    },
    six(S, lf, P, o) {
      const w = lf.x1 - lf.x0, h = lf.z1 - lf.z0, st = 2.4, pw = (w - st * 3) / 2, ph = [h * 0.16, h * 0.38, h * 0.22], gap = (h - ph[0] - ph[1] - ph[2] - st * 2) / 2, R = [];
      let z = st; for (let r = 2; r >= 0; r--) { for (let i = 0; i < 2; i++) R.push([st + i * (pw + st), lf.z0 + z, st + i * (pw + st) + pw, lf.z0 + z + ph[r]]); z += ph[r] + gap; }
      S.box(lf.x0, lf.x1, lf.yA, lf.yB, lf.z0, lf.z1, o.paint || o.m, { part: "leaf", grain: "z", tex: panels(lf.x0, R, { w }) });
      knob(S, lf, o.hingeL ? lf.x1 - 2.4 : lf.x0 + 2.4, P.h * 0.48, "drBrass");
    },
    closet(S, lf, P, o) {   // three wide boards, two battens, a little wooden knob
      const w = lf.x1 - lf.x0;
      S.box(lf.x0, lf.x1, lf.yA, lf.yB, lf.z0, lf.z1, o.paint || o.m, { part: "leaf", grain: "z", tex: (x, y, z, n) => (abs(n[1]) > 0.5 && ((x - lf.x0) % (w / 3)) < 0.45 ? -0.3 : abs(n[1]) > 0.5 && (abs(z - P.h * 0.15) < 1.4 || abs(z - P.h * 0.82) < 1.4) ? 0.14 : null) });
      for (const s of [-1, 1]) S.ell(o.hingeL ? lf.x1 - 2.6 : lf.x0 + 2.6, lf.face(s) + s * 0.6, P.h * 0.5, 0.8, 0.6, 0.8, o.m, { part: "kn" + s, d: 3 });
    },
    glazed(S, lf, P, o) {   // a front door: two tall lights over two panels, brass knob and letter plate
      const w = lf.x1 - lf.x0, h = lf.z1 - lf.z0, st = 2.6, pw = (w - st * 3) / 2, gz0 = lf.z0 + h * 0.5, gz1 = lf.z1 - st;
      S.box(lf.x0, lf.x1, lf.yA, lf.yB, lf.z0, lf.z1, o.paint || o.m, { part: "leaf", cut: [0, 1].map((i) => Box(lf.x0 + st + i * (pw + st), lf.x0 + st + i * (pw + st) + pw, lf.yA - 1, lf.yB + 1, gz0, gz1)),
        tex: panels(lf.x0, [0, 1].map((i) => [st + i * (pw + st), lf.z0 + st + 1, st + i * (pw + st) + pw, gz0 - st]), { w }) });
      for (let i = 0; i < 2; i++) S.box(lf.x0 + st + i * (pw + st), lf.x0 + st + i * (pw + st) + pw, lf.ym - 0.25, lf.ym + 0.25, gz0, gz1, "drGlass", { part: "pane" + i, a: 0.7, tex: (x, y, z) => (abs((x - lf.x0) - (z - gz0) * 0.4 - 1) < 0.5 ? "#ffffff" : null) });
      knob(S, lf, o.hingeL ? lf.x1 - 2.4 : lf.x0 + 2.4, P.h * 0.46, "drBrass");
    },
    halfglass(S, lf, P, o) {   // four lights over a lock rail, one panel below
      const w = lf.x1 - lf.x0, h = lf.z1 - lf.z0, st = 2.6, gz0 = lf.z0 + h * 0.52, gz1 = lf.z1 - st;
      S.box(lf.x0, lf.x1, lf.yA, lf.yB, lf.z0, lf.z1, o.paint || o.m, { part: "leaf", grain: "z", cut: [Box(lf.x0 + st, lf.x1 - st, lf.yA - 1, lf.yB + 1, gz0, gz1)], tex: panels(lf.x0, [[st, lf.z0 + st + 1, w - st, gz0 - st - 2]], { w }) });
      S.box(lf.x0 + st, lf.x1 - st, lf.ym - 0.25, lf.ym + 0.25, gz0, gz1, "drGlass", { part: "pane", a: 0.7 });
      S.box(lf.x0 + w / 2 - 0.4, lf.x0 + w / 2 + 0.4, lf.ym - 0.5, lf.ym + 0.5, gz0, gz1, o.paint || o.m, { part: "mv" }); S.box(lf.x0 + st, lf.x1 - st, lf.ym - 0.5, lf.ym + 0.5, (gz0 + gz1) / 2 - 0.4, (gz0 + gz1) / 2 + 0.4, o.paint || o.m, { part: "mh" });
      knob(S, lf, o.hingeL ? lf.x1 - 2.4 : lf.x0 + 2.4, P.h * 0.46, "drBrass");
    },
    screen(S, lf, P, o) {   // a light frame, wire mesh top and bottom, a middle rail, a spring and a wooden pull
      const w = lf.x1 - lf.x0, st = 1.8, zm = P.h * 0.45;
      const fr = (x, z) => x - lf.x0 < st || lf.x1 - x < st || z - lf.z0 < st * 1.6 || lf.z1 - z < st || abs(z - zm) < st * 0.7;
      S.fn([lf.x0, lf.yA, lf.z0, lf.x1, lf.yB, lf.z1], (x, y, z) => { const b = max(max(lf.x0 - x, x - lf.x1), max(max(lf.yA - y, y - lf.yB), max(lf.z0 - z, z - lf.z1))); return fr(x, z) ? b : max(b, abs(y - lf.ym) - 0.15); }, o.paint || o.m, { part: "leaf", tex: (x, y, z) => (!fr(x, z) ? { m: "drMesh", a: (floor(x * 2) + floor(z * 2)) % 2 ? 0.1 : -0.2 } : null) });
      S.rod([o.hingeL ? lf.x0 + 2 : lf.x1 - 2, lf.yB + 0.5, zm + 3], [o.hingeL ? lf.x0 + 6 : lf.x1 - 6, lf.yB + 0.5, zm + 8], 0.3, "drIron", { part: "spring", d: 3 });
      for (const s of [-1, 1]) S.box(o.hingeL ? lf.x1 - 3 : lf.x0 + 1.6, o.hingeL ? lf.x1 - 1.6 : lf.x0 + 3, min(lf.face(s), lf.face(s) + s * 0.7), max(lf.face(s), lf.face(s) + s * 0.7), zm - 2, zm + 2, o.m, { part: "pull" + s, d: 3 });
    },
    iron(S, lf, P, o) {   // the cellar's little iron door: riveted plates, two bands, a keyhole and a ring
      S.box(lf.x0, lf.x1, lf.yA, lf.yB, lf.z0, lf.z1, "drIron", { part: "leaf", tex: (x, y, z, n) => (abs(n[1]) > 0.5 && (((x - lf.x0 + 1.2) % 5.4) < 0.7 && ((z + 1.4) % 5.4) < 0.7) ? 0.32 : abs(n[1]) > 0.5 && abs(((z - lf.z0) % (P.h / 3)) - 0.4) < 0.4 ? -0.3 : null) });
      for (const zz of [P.h * 0.25, P.h * 0.72]) S.box(lf.x0 - 0.2, lf.x1 + 0.2, lf.yA - 0.4, lf.yB + 0.4, zz - 1.2, zz + 1.2, "drDark", { part: "band" + zz });
      const kx = o.hingeL ? lf.x1 - 3 : lf.x0 + 3; for (const s of [-1, 1]) { S.torus(kx, lf.face(s) + s * 0.6, P.h * 0.48, 1.4, 0.3, "y", "drBrass", { part: "ring" + s, d: 3 }); S.box(kx - 0.4, kx + 0.4, min(lf.face(s), lf.face(s) + s * 0.2), max(lf.face(s), lf.face(s) + s * 0.2), P.h * 0.4 - 1, P.h * 0.4 + 1, "drDark", { part: "kh" + s, d: 3 }); }
    },
    cafe(S, lf, P, o) {   // the butler's pantry door: a panel door with a brass push plate on both faces (it swings both ways)
      LEAVES.panel(S, lf, P, Object.assign({}, o, { noKnob: true }));
      for (const s of [-1, 1]) S.box(o.hingeL ? lf.x1 - 5 : lf.x0 + 2, o.hingeL ? lf.x1 - 2 : lf.x0 + 5, min(lf.face(s), lf.face(s) + s * 0.3), max(lf.face(s), lf.face(s) + s * 0.3), P.h * 0.4, P.h * 0.62, "drBrass", { part: "plate" + s, d: 3 });
    },
  };

  // ---- one door model: the frame, then the leaf (or leaves) at the state's angle; broken states
  function door(S, st, C, P, spec) {
    const d = P.w * 2 + 8, cy = -d / 2, swingIn = spec.both ? P.swing !== "out" : P.swing !== "out", hingeL = P.hinge !== "right";
    frame(S, P, cy, spec.trim || "drTrim", { sillM: spec.sill });
    const lf = leafCtx(S, P, cy, swingIn), mats = { m: spec.m, paint: spec.paint, hingeL };
    const leafOf = spec.leaf, i = SW.indexOf(st), hx = hingeL ? -lf.hw : lf.hw, hy = swingIn ? cy + 3 : cy - 3, sg = sign(P, swingIn);
    const one = (lf2, P2, m2) => LEAVES[leafOf](S, lf2, P2, m2);
    if (st === "kicked") {   // the leaf torn off, flat on the floor in the room, a hinge leaf and splinters left at the jamb
      const yF = swingIn ? 1 : -1;
      const a0 = S.add; S.add = (sh, m, o) => a0({ bb: [sh.bb[0], sh.bb[1], sh.bb[2] + 0.4, sh.bb[3], sh.bb[4], sh.bb[5] + 0.4], g: (x, y, z, k) => sh.g(x, y, z - 0.4, k) }, m, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C2) => o.tex(x, y, z - 0.4, n, C2) }) : o);
      try { O.turned(S, "x", [0, lf.face(yF), 0], -yF * PI / 2, () => O.turned(S, "z", [0, lf.face(yF), 0], 0.18 * sg, () => one(lf, P, mats))); } finally { S.add = a0; }
      O.splinters(S, hx * 0.6, cy + yF * 6, 6, 6, spec.m, 3, { len: 3 });
      S.box(hx - 0.5, hx + 0.5, hy - 0.4, hy + 0.4, P.h * 0.2, P.h * 0.2 + 3, "drIron", { part: "hingeLeft", d: 3 });
      return;
    }
    if (st === "offhinge") {   // hanging by its top hinge, the bottom swung out and dropped to the floor
      const tz = P.h * 0.82;
      O.turned(S, "z", [hx, hy, 0], sg * 0.55, () => O.turned(S, "y", [hx, lf.ym, tz], (hingeL ? 1 : -1) * 0.16, () => one(lf, P, mats)));
      O.splinters(S, hx * 0.3, cy + (swingIn ? 5 : -5), 4, 3, spec.m, 7, { len: 2.4 });
      return;
    }
    if (st === "splintered") {   // shut, a hole stove through its middle, the splinters on the floor in front
      const add0 = S.add, hole = K.shapes.Fn([-8, cy - 6, P.h * 0.3, 8, cy + 6, P.h * 0.62], (x, y, z) => hypot(x * 1.1, (z - P.h * 0.46) * 0.8) - (4.2 + 1.3 * sin(Math.atan2(z - P.h * 0.46, x) * 7)));
      S.add = (sh, m, o) => add0(sh, m, Object.assign({}, o, { cut: [hole].concat((o && o.cut) || []) }));
      try { one(lf, P, mats); } finally { S.add = add0; }
      O.splinters(S, 0, cy + 6, 6, 7, spec.m, 11, { len: 3 });
      return;
    }
    if (spec.slide) {   // a pocket door slides into the wall (the part in the wall clipped away); a barn door rolls on its rail
      const f = SLIDE[max(0, i)] ?? 0, dx = (hingeL ? -1 : 1) * f * (P.w - 2);
      if (spec.slide === "barn") {
        const yb = cy - 3.6 - 1.8, lb = { hw: lf.hw + 1, yA: yb, yB: yb + 1.6, ym: yb + 0.8, z0: 0.4, z1: P.h + 1.2, x0: -lf.hw - 1, x1: lf.hw + 1, face: (s) => (s > 0 ? yb + 1.6 : yb) };
        S.box(-P.w * 1.1, P.w * 1.1, cy - 4.6, cy - 3.6, P.h + 3, P.h + 4, "drIron", { part: "rail" });
        O.turned(S, "z", [0, 0, 0], 0, () => { const a0 = S.add; S.add = (sh, m, o) => a0({ bb: [sh.bb[0] + dx, sh.bb[1], sh.bb[2], sh.bb[3] + dx, sh.bb[4], sh.bb[5]], g: (x, y, z, k) => sh.g(x - dx, y, z, k) }, m, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C2) => o.tex(x - dx, y, z, n, C2) }) : o); try { one(lb, P, mats); for (const s of [-1, 1]) S.torus(s * lf.hw * 0.6 + dx, yb - 0.4, P.h + 2.6, 1.3, 0.35, "y", "drIron", { part: "roller" + s }); } finally { S.add = a0; } });
        return;
      }
      const clip = Box(-lf.hw, lf.hw, cy - 6, cy + 6, -1, P.h + 2), a0 = S.add;
      S.add = (sh, m, o) => a0({ bb: [sh.bb[0] + dx, sh.bb[1], sh.bb[2], sh.bb[3] + dx, sh.bb[4], sh.bb[5]], g: (x, y, z, k) => sh.g(x - dx, y, z, k) }, m, Object.assign({}, o, { clip: [clip].concat((o && o.clip) || []), tex: o && o.tex ? (x, y, z, n, C2) => o.tex(x - dx, y, z, n, C2) : undefined }));
      try { one(Object.assign({}, lf, { yA: cy - 0.8, yB: cy + 0.8, ym: cy, face: (s) => (s > 0 ? cy + 0.8 : cy - 0.8) }), P, Object.assign({}, mats, { hingeL: !hingeL })); } finally { S.add = a0; }
      return;
    }
    const ang = (ANG[max(0, i)] ?? 0) * sg;
    if (spec.pair) {   // French doors: two leaves, each half the width, hinged at either jamb
      for (const side of [-1, 1]) {
        const hw2 = lf.hw / 2, cx = side * hw2, l2 = Object.assign({}, lf, { x0: cx - hw2 + 0.2, x1: cx + hw2 - 0.2 }), P2 = Object.assign({}, P, { w: P.w / 2 });
        const sg2 = (side < 0 ? 1 : -1) * (swingIn ? 1 : -1);
        O.turned(S, "z", [side * lf.hw, hy, 0], (ANG[max(0, i)] ?? 0) * sg2, () => { const a0 = S.add; S.add = (sh, m, o) => a0({ bb: [sh.bb[0] + cx, sh.bb[1], sh.bb[2], sh.bb[3] + cx, sh.bb[4], sh.bb[5]], g: (x, y, z, k) => sh.g(x - cx, y, z, k) }, m, o && o.tex ? Object.assign({}, o, { tex: (x, y, z, n, C2) => o.tex(x - cx, y, z, n, C2) }) : o); try { one(Object.assign({}, l2, { x0: -hw2 + 0.2, x1: hw2 - 0.2, hw: hw2 }), P2, Object.assign({}, mats, { hingeL: side < 0 })); } finally { S.add = a0; } });
      }
      return;
    }
    if (spec.dutch) {   // two halves: the top swings alone in "ajar" (topOpen), both together otherwise
      const zc = P.h * 0.5, top = Object.assign({}, lf, { z0: zc + 0.2 }), bot = Object.assign({}, lf, { z1: zc - 0.2 });
      const angB = st === "ajar" ? 0 : ang;
      O.turned(S, "z", [hx, hy, 0], ang, () => LEAVES.plank(S, top, Object.assign({}, P, { h: P.h }), mats));
      O.turned(S, "z", [hx, hy, 0], angB, () => { LEAVES.plank(S, bot, Object.assign({}, P, { h: zc * 1.3 }), mats); S.box(lf.x0, lf.x1, lf.yA - 1, lf.yB + 1, zc - 1, zc, spec.m, { part: "shelf" }); });
      return;
    }
    O.turned(S, "z", [hx, hy, 0], ang, () => one(lf, P, mats));
  }

  // ---- the doors (name, label, leaf style, materials, width, variantOf, presets, extra)
  const DOORS = [
    ["dr_plank", "Plank door (ledge and brace), swings any way", "plank", { m: "drPine" }, 24, "door_plank", {}],
    ["dr_panel", "Four-panel door, swings any way", "panel", { m: "drPine", paint: "drMilk" }, 24, "door_panel", {}],
    ["dr_six_panel", "Six-panel door, swings any way", "six", { m: "drOak", paint: "drWhite" }, 26, "door_six_panel", {}],
    ["dr_closet", "Closet door (board and batten), swings any way", "closet", { m: "drPine", paint: "drWhite" }, 20, "door_closet", {}],
    ["dr_half_glass", "Half-glass back door, swings any way", "halfglass", { m: "drOak" }, 26, "door_half_glass", {}],
    ["dr_front_glazed", "Front door with lights, swings any way", "glazed", { m: "drOak", paint: "drRed" }, 26, "door_front_glazed", {}],
    ["dr_screen", "Screen door, swings any way", "screen", { m: "drOak", paint: "drWhite" }, 24, "door_screen", {}],
    ["dr_dutch", "Dutch door (top and bottom halves), swings any way", "plank", { m: "drPine", dutch: true }, 26, "door_dutch", {}],
    ["dr_french", "French doors (a glazed pair), swing any way", "halfglass", { m: "drWhite", paint: "drWhite", pair: true }, 40, "door_french", {}],
    ["dr_side", "Inside plank door (the farmhouse's), swings any way", "plank", { m: "drPine" }, 24, "door_side", {}],
    ["dr_front", "Front door (the farmhouse's), swings any way", "plank", { m: "drOak" }, 24, "front_door", {}],
    ["dr_iron", "Little iron door (cellar), swings any way", "iron", { m: "drIron", sill: "stone" }, 24, "iron_door", { h: 40 }],
    ["dr_pantry_swing", "Pantry swinging door (swings both ways)", "cafe", { m: "drPine", paint: "drMilk", both: true }, 24, null, {}],
    ["dr_pocket", "Pocket door (slides into the wall), any way", "panel", { m: "drOak", slide: "pocket" }, 28, "door_pocket", {}],
    ["dr_barn", "Sliding barn door (on its rail), any way", "plank", { m: "drRed", slide: "barn" }, 32, "door_barn", {}],
  ];
  for (const [name, label, leaf, spec0, w0, variantOf, o] of DOORS) {
    const spec = Object.assign({ leaf }, spec0), h0 = o.h || 55;
    const params = { w: { def: w0, min: 16, max: 48, step: 2 }, h: { def: h0, min: 36, max: 72, step: 1 }, hinge: { def: "left", of: ["left", "right"] }, swing: { def: "in", of: spec.both ? ["in", "out"] : ["in", "out"] } };
    O.def(L, name, {
      cat: "Structure/Doors", label, mount: "wall", against: "wall", solid: false, h: h0 + 4, states: SW.concat(BROKE), params, footOf: (P) => ({ w: P.w + 10, d: P.w * 2 + 8 }),
      interact: { label: spec.slide ? "Slide the door" : "Open the door", states: ["closed", "open"] },
      tags: ["door", "swing", "any way", "hinge", spec.slide ? "sliding" : "swinging", leaf].concat(variantOf ? [variantOf] : []),
      regionMap: REG, palettes: PAL_DOOR, variantOf, broken: BROKE,
      swing: { frames: SW, angles: spec.slide ? null : ANG, slide: spec.slide || null, both: Boolean(spec.both), pair: Boolean(spec.pair), wallAt: "middle of the footprint", leaf: "w" },
      extra: { door: true, opening: { w: w0, h: h0 } },
    }, (S, st, C, P) => door(S, st, C, P, spec));
  }

  if (root.document) O.register(L, "3d");
  V.LibDoors = { names: () => K.LIBS[L], FRAMES: SW, ANGLES: ANG, BROKEN: BROKE };
})(typeof window !== "undefined" ? window : globalThis);
