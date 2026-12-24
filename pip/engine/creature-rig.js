// The creature rig (creator PLAN §29.2, phase C48): any body plan as a PART GRAPH with moving parts, drawn in the game's
// own 3D look. Parts hang on joints in a tree from a root; each part is a primitive (the Workshop's set: sphere, box,
// plank, cylinder, cone, wedge, torus, capsule, plus a gear, an eye and a drawn sprite piece), so a quadruped, a flyer,
// a serpent, a slime or a clockwork construct come from data, not code. Joints have limits (hinge, ball, slide);
// constraints pin legs to the ground by two-bone IK, turn a head to look, and wave chains (tails, tentacles, a serpent's
// body); secondary motion adds springs, flaps, pistons, turning gears, jiggle and rustle. Rendered EXACTLY as the
// humanoid rig (engine/rig.js) renders Pip: samples splatted into a pixel cell with a z-buffer, 3 tones from the same
// upper-left light, the same clean-up and tone denoise, inner lines where one part passes in front of another, and the
// 1-px outline in the same ink, so a creature stands beside Pip with nothing out of place. Bigger creatures get bigger
// cells (the size class). 8 directions: 5 drawn, 3 mirrored (the rig's own PHI and MIRROR).
//
//   Pip.CreatureRig.compile(doc)            a "pip-creature-rig" document → the compiled rig (cached by the doc's key)
//   Pip.CreatureRig.forget(doc)             after changing a document in place (compile() remembers each object it saw)
//   Pip.CreatureRig.pose(rig, over)         a full pose from a partial one: { root: { x, y, z, pitch, yaw, roll, sx, sy },
//                                           j: { part: [rx, ry, rz]° }, o: { part: [x, y, z] }, look: [yaw°, pitch°],
//                                           feet: { leg: [x, y, z] } (IK targets), t (s: secondary motion), speed (px/s) }
//   Pip.CreatureRig.gait(rig, { t, speed, kind?, style?, air? })   (CW1: gait.perch, a flyer that lands: that kind on the ground with its flaps folded to motion.fold, its own kind when air; gait.fold: its flaps fold unless air, whatever its kind: a hen)
//     the procedural locomotion: a pose (feet planted, wave,
//                                           bob, flap, hop, roll, skitter, drift); speed 0 is the idle (breathing)
//   Pip.CreatureRig.render(rig, pose, { dir, face? })  → { w, h, px (Uint32 ABGR), ax, ay, mirror, anchors, eyes, mouth,
//                                           blush, cls } (face: false finds the face but doesn't draw it)
//   Pip.CreatureRig.frame(rig, pose, dir)   render() through the byte-budget cache (Pip.Caches "creatures")
//   Pip.CreatureRig.world(rig, pose)        the solved part frames (FK + IK) in body space: [{ id, o, M }], feet
//   Pip.CreatureRig.clampPose(rig, pose)    joint rotations held inside their limits → { pose, clamped: [part] }
//   Pip.CreatureRig.speedOf(v)              px/s from a number or a speed tier ("walk", "brisk"…: the scales, C34)
//   Pip.CreatureRig.sizeOf(rig)             { class, h, cell } from the scales' size classes
//   Pip.CreatureRig.drawAsync(doc, pose, dir)   the same frame from a worker (this very file, started as a worker)
//   Pip.CreatureRig.match(frA, frB)        how alike two silhouettes are (0–1), lined up by their ground anchors
//   Pip.CreatureRig.toCanvas(fr) · bounds(fr) · opaque(fr) · DIRS · GAITS · SHAPES · cacheStats()
// Works in the browser, in a worker and in Node (no DOM): the pixels are plain numbers. Nothing in the game loads it
// yet (shared/load-manifest.json "unlisted"): creatures arrive in the game with their behaviours (C52, C58).
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  if (Pip.CreatureRig) return;
  const { sin, cos, abs, min, max, sqrt, PI, floor, ceil, round, hypot } = Math, D2R = PI / 180, TAU = PI * 2;

  // ---------------------------------------------------------------------------------------------- the rig's look (engine/rig.js: the same numbers)
  const PITCH = 16 * D2R, CP = cos(PITCH), SP = sin(PITCH);     // the camera looks down a little
  const STEP = 0.34;                                           // sample spacing in pixels (dense enough: no holes)
  const PHI = { S: 0, SE: 45, E: 90, NE: 135, N: 180 }, MIRROR = { SW: "SE", W: "E", NW: "NE" };
  const DIRS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  const OUTLINE = "#1d1630";
  const hexN = (h) => { h = String(h).replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const pack = (c, a = 255) => ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  const C = (h) => pack(hexN(h));
  // vectors and rotations (row-major 3 × 3)
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mulS = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const Rx = (a) => { const c = cos(a), s = sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const Ry = (a) => { const c = cos(a), s = sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const Rz = (a) => { const c = cos(a), s = sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const mm = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
  const mv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  // [rx, ry, rz] degrees → R = Ry · Rx · Rz (the rig's order: turn, then pitch, then roll)
  const rot3 = (r) => (!r || (!r[0] && !r[1] && !r[2]) ? I3 : mm(Ry((r[1] || 0) * D2R), mm(Rx((r[0] || 0) * D2R), Rz((r[2] || 0) * D2R))));
  // the rotation taking unit a onto unit b (Rodrigues)
  function align(a, b) {
    a = norm(a); b = norm(b); const v = cross(a, b), c = dot(a, b);
    if (c > 0.99999) return I3;
    if (c < -0.99999) { const p = abs(a[0]) < 0.9 ? norm(cross(a, [1, 0, 0])) : norm(cross(a, [0, 1, 0])); return [2 * p[0] * p[0] - 1, 2 * p[0] * p[1], 2 * p[0] * p[2], 2 * p[1] * p[0], 2 * p[1] * p[1] - 1, 2 * p[1] * p[2], 2 * p[2] * p[0], 2 * p[2] * p[1], 2 * p[2] * p[2] - 1]; }
    const k = 1 / (1 + c), [x, y, z] = v;
    return [1 - k * (y * y + z * z), k * x * y - z, k * x * z + y, k * x * y + z, 1 - k * (x * x + z * z), k * y * z - x, k * x * z - y, k * y * z + x, 1 - k * (x * x + y * y)];
  }
  const L = norm([-0.5, 0.78, 0.55]);          // the light: up, left, toward the camera (rig.js)
  const VIEW = [0, SP, CP];
  // deterministic noise (rustle, the swarm's members)
  const hash1 = (n) => { let h = (n * 374761393) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---------------------------------------------------------------------------------------------- the scales (C34)
  // the speed tiers (px/s) and the size classes (height px, the 3D look): Village.Scales when it is loaded, else the
  // default preset's own numbers (shared/village-scales-data.js) so Node and the worker agree with the game
  const SPEED_T = { still: 0, crawl: 25, slow: 47, walk: 50, brisk: 72, run: 100, sprint: 150, blur: 220 };
  const SIZE_B = [11, 27, 56, 112, 225], SIZE_C = ["tiny", "small", "medium", "large", "huge", "colossal"];
  const CELL = { tiny: 64, small: 64, medium: 64, large: 96, huge: 160, colossal: 256 };
  function speedOf(v) {
    if (typeof v === "number" && Number.isFinite(v)) return max(0, v);
    if (typeof v !== "string") return 0;
    const S = root.Village?.Scales; if (S?.range) { try { const r = S.range("speed", v); if (r && Number.isFinite(r[0])) return v === "walk" ? 50 : v === "run" ? 100 : round((r[0] + r[1]) / 2); } catch { /* not a tier */ } }
    return SPEED_T[v] ?? 0;
  }
  const sizeClassOf = (h) => { let i = 0; while (i < SIZE_B.length && h > SIZE_B[i]) i++; return SIZE_C[i]; };

  // ---------------------------------------------------------------------------------------------- materials
  // a material is 4 tones [light, base, shadow, deep (inner lines)]; a rig names its own, or borrows the humanoid rig's
  // palette by name (Pip.Rig.PAL: "rope", "shoes"…) so a creature can wear the family's colours exactly
  const STOCK = {
    fur: ["#e0b98a", "#b98a5c", "#87603f", "#55392c"], hide: ["#b9a38a", "#8f7b66", "#665647", "#3f3430"], belly: ["#f6ead2", "#e0cfb0", "#b5a083", "#7a6a58"],
    slime: ["#c9f5a8", "#8fd870", "#5aa84e", "#2f6a3a"], scale: ["#a9d48a", "#76a85e", "#4f7a45", "#2e4a30"], chitin: ["#8e8ab8", "#66628f", "#47446a", "#2c2a45"],
    feather: ["#f1e2c4", "#d2b98d", "#a08562", "#665140"], brass: ["#ffe4a0", "#e0b45a", "#a87a34", "#664722"], iron: ["#c7ccd8", "#959cad", "#666d80", "#3f4352"],
    wood: ["#d4a46c", "#a8774a", "#7a5434", "#4c3324"], leaf: ["#b8e08a", "#80b85a", "#56883f", "#33552c"], bark: ["#a9876a", "#7f624c", "#5a4537", "#382a24"],
    wisp: ["#ffffff", "#d8f2ff", "#9fd2f2", "#6a9ac8"], ember: ["#ffe2a0", "#ffb04a", "#ff8a3c", "#d0541e"], horn: ["#fbf3dc", "#e2d4b0", "#b3a27e", "#786a52"],
    nose: ["#6a5260", "#4a3646", "#33232f", "#1d1630"], tongue: ["#ffb3c2", "#ff8fa3", "#d9677f", "#9c4058"], membrane: ["#e8c4d8", "#c99ab8", "#9a6f8f", "#664a60"],
  };
  const EYE_C = { dark: "#1d1630", glint: "#ffffff" };

  // ---------------------------------------------------------------------------------------------- compile
  const COMPILED = new Map(), BY_OBJ = new WeakMap();
  const SHAPES = ["sphere", "ellipsoid", "box", "plank", "cylinder", "cone", "wedge", "torus", "capsule", "gear", "eye", "disc", "sprite"];
  const GAITS = ["legs", "slither", "hover", "flap", "hop", "roll", "skitter", "drift", "still"];
  const keyOf = (doc) => { const s = JSON.stringify(doc); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return (doc.id || "cr") + ":" + h.toString(36); };
  const v3 = (a, d = [0, 0, 0]) => (Array.isArray(a) ? [+a[0] || 0, +a[1] || 0, +a[2] || 0] : d.slice());
  function compile(doc) {
    if (doc && doc.__compiled) return doc;
    const same = BY_OBJ.get(doc); if (same) return same;   // (the same object: no hashing; an editor that changes a doc in place calls forget(doc))
    const key = keyOf(doc); const hit = COMPILED.get(key); if (hit) { BY_OBJ.set(doc, hit); return hit; }
    const mats = [], matIx = {};
    const RP = root.Pip?.Rig?.PAL ?? {};
    const matOf = (name) => {
      name = name || "fur"; if (matIx[name] != null) return matIx[name];
      const tones = doc.mats?.[name] ?? STOCK[name] ?? (Array.isArray(RP[name]) ? RP[name] : null) ?? STOCK.fur;
      matIx[name] = mats.length; mats.push({ name, hex: tones.slice(0, 4), tones: tones.slice(0, 4).map(C) }); return matIx[name];
    };
    const parts = [], ix = {};
    for (const p of doc.parts ?? []) { ix[p.id] = parts.length; parts.push(p); }
    const out = parts.map((p, i) => {
      const sh = p.shape ?? { kind: "sphere", size: [4, 4, 4] };
      return {
        i, id: p.id, parent: p.parent != null && ix[p.parent] != null ? ix[p.parent] : -1, at: v3(p.at), rest: v3(p.rest),
        joint: { kind: p.joint?.kind ?? "ball", min: v3(p.joint?.min, [-180, -180, -180]), max: v3(p.joint?.max, [180, 180, 180]), axis: p.joint?.axis ?? "y", slide: +p.joint?.slide || 0 },
        shape: { ...sh, kind: SHAPES.includes(sh.kind) ? sh.kind : "sphere", size: v3(sh.size, [4, 4, 4]), off: v3(sh.off), rot: sh.rot ? v3(sh.rot) : null, to: sh.to ? v3(sh.to) : null },
        mat: matOf(sh.mat ?? p.mat), mat2: sh.mat2 ? matOf(sh.mat2) : -1, tags: p.tags ?? [], motion: p.motion ?? null, blend: Boolean(p.blend), group: i,
        hidden: Boolean(p.hidden),
      };
    });
    // a blended part shares its parent's group (no inner line where they meet: a neck into a body, a slime's lumps)
    for (const p of out) { let q = p; while (q.blend && q.parent >= 0) q = out[q.parent]; p.group = q.i; }
    // children lists (in order) and the depth-first order
    const kids = out.map(() => []); for (const p of out) if (p.parent >= 0) kids[p.parent].push(p.i);
    const order = []; (function walk(list) { for (const i of list) { order.push(i); walk(kids[i]); } })(out.filter((p) => p.parent < 0).map((p) => p.i));
    const legs = (doc.legs ?? []).filter((l) => ix[l.upper] != null && ix[l.lower] != null).map((l, k) => ({ id: l.id ?? "leg" + k, upper: ix[l.upper], lower: ix[l.lower], foot: l.foot != null && ix[l.foot] != null ? ix[l.foot] : -1, bend: l.bend ?? "front", phase: +l.phase || 0, side: l.side ?? (k % 2 ? "R" : "L"), lift: l.lift }));
    const chains = (doc.chains ?? []).map((c) => ({ ...c, parts: (c.parts ?? []).map((id) => ix[id]).filter((i) => i != null) })).filter((c) => c.parts.length);
    const gait = { kind: GAITS.includes(doc.gait?.kind) ? doc.gait.kind : legs.length ? "legs" : "still", style: doc.gait?.style ?? "walk", stride: +doc.gait?.stride || 0, lift: doc.gait?.lift ?? 2.2, bob: doc.gait?.bob ?? 0.6, duty: doc.gait?.duty, hover: +doc.gait?.hover || 0, hz: doc.gait?.hz, amp: doc.gait?.amp, wave: doc.gait?.wave, glide: doc.gait?.glide, perch: GAITS.includes(doc.gait?.perch) && doc.gait.perch !== doc.gait?.kind ? doc.gait.perch : null, fold: Boolean(doc.gait?.fold),
      speed: { walk: speedOf(doc.gait?.speed?.walk ?? "walk"), run: speedOf(doc.gait?.speed?.run ?? "run") } };
    const rig = { __compiled: true, key, id: doc.id, name: doc.name, plan: doc.plan, doc, parts: out, order, kids, ix, mats, legs, chains, gait, look: doc.look && ix[doc.look.part] != null ? { part: ix[doc.look.part], yaw: doc.look.yaw ?? 40, pitch: doc.look.pitch ?? 20 } : null, scale: +doc.scale || 1, swarm: doc.swarm ?? null };
    // the rest pose solved once: leg lengths, rest feet, the size, the cell
    const w0 = solve(rig, basePose(rig), { noIK: true });
    for (const lg of legs) {
      const hip = w0.P[lg.upper].o, knee = w0.P[lg.lower].o, footP = lg.foot >= 0 ? w0.P[lg.foot].o : tipOf(rig, w0, lg.lower);
      lg.a = max(0.5, len(sub(knee, hip))); lg.b = max(0.5, len(sub(footP, knee))); lg.rest = footP.slice(); lg.rest[1] = 0;
      lg.restUp = norm(sub(knee, hip)); lg.restLo = norm(sub(footP, knee));
    }
    const ext = extents(rig, w0);
    rig.height = ext.top; rig.length = ext.r * 2;
    const h = doc.size?.h ?? ext.top * rig.scale, cls = doc.size?.class ?? sizeClassOf(h);
    const need = (v) => ceil(v / 16) * 16;
    const hov = gait.kind === "hover" || gait.kind === "flap" || gait.kind === "drift" ? (gait.hover || 6) + 4 : 0;
    const R0 = (ext.r + 4) * rig.scale, top = (ext.top + hov + 6) * rig.scale;
    const W = max(CELL[cls] ?? 64, need(2 * R0 + 8)), H = max(CELL[cls] ?? 64, need(top * CP + R0 * SP + 12));
    rig.size = { class: cls, h: round(h) }; rig.cell = { w: W, h: H, ax: W >> 1, ay: H - 4 - ceil(R0 * SP) };
    // the stance: the body lowered so every hip stands at most 88 % of its leg's length above the ground (the knees bend,
    // and a foot a half-stride ahead or behind is still in reach); the stride defaults to what that reach allows
    if (legs.length) {
      gait.crouch = round(max(0, ...legs.map((l) => w0.P[l.upper].o[1] - 0.88 * (l.a + l.b))) * 100) / 100;
      if (!gait.stride) gait.stride = round(min(...legs.map((l) => 2 * sqrt(max(0, (0.97 * (l.a + l.b)) ** 2 - (0.88 * (l.a + l.b)) ** 2)))) * 10) / 10;
    }
    COMPILED.set(key, rig); BY_OBJ.set(doc, rig); if (COMPILED.size > 64) COMPILED.delete(COMPILED.keys().next().value);
    return rig;
  }
  function tipOf(rig, w, i) { const p = rig.parts[i], s = p.shape, F = w.P[i]; const end = s.to ? s.to : [s.off[0], s.off[1] - s.size[1] / 2, s.off[2]]; return add(F.o, mv(F.M, end)); }
  function extents(rig, w) {
    let r = 4, top = 4;
    rig.parts.forEach((p, i) => { const F = w.P[i], s = p.shape, rad = max(s.size[0], s.size[1], s.size[2]) / 2; for (const q of [s.off, s.to].filter(Boolean)) { const c = add(F.o, mv(F.M, q)); r = max(r, hypot(c[0], c[2]) + rad); top = max(top, c[1] + rad); } });
    if (rig.swarm) r += rig.swarm.spread ?? 10;
    return { r, top };
  }

  // ---------------------------------------------------------------------------------------------- poses
  function basePose() { return { root: { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, sx: 1, sy: 1 }, j: {}, o: {}, look: [0, 0], feet: {}, t: 0, speed: 0 }; }
  function pose(rig, over = {}) {
    const d = basePose(rig);
    return { ...d, ...over, root: { ...d.root, ...(over.root ?? {}) }, j: { ...(over.j ?? {}) }, o: { ...(over.o ?? {}) }, feet: { ...(over.feet ?? {}) }, look: over.look ? [+over.look[0] || 0, +over.look[1] || 0] : [0, 0] };
  }
  // joint rotations held inside their limits (a hinge turns on its axis only, fixed never turns, a slide moves along it)
  function clampPose(rig0, p0) {
    const rig = compile(rig0), p = pose(rig, p0), clamped = [];
    for (const [id, r] of Object.entries(p.j)) {
      const k = rig.ix[id]; if (k == null) { delete p.j[id]; continue; }
      const J = rig.parts[k].joint, ax = "xyz".indexOf(J.axis); let v = v3(r);
      if (J.kind === "fixed" || J.kind === "slide") v = [0, 0, 0];
      else if (J.kind === "hinge") v = v.map((x, a) => (a === ax ? x : 0));
      const c = v.map((x, a) => clamp(x, J.min[a], J.max[a]));
      if (c.some((x, a) => abs(x - (+r[a] || 0)) > 1e-6)) clamped.push(id);
      p.j[id] = c;
    }
    return { pose: p, clamped };
  }

  // ---------------------------------------------------------------------------------------------- solve: FK, the constraints, IK
  // every part's frame in body space ({ o: origin, M: rotation }), the root's turn and lift applied, the legs' feet on
  // their targets by two-bone IK (the knee bends to the leg's side), the head turned to look, the motion added
  function solve(rig, p, o = {}) {
    const P = new Array(rig.parts.length), t = p.t || 0, spd = p.speed || 0;
    const rootM = rot3([p.root.pitch, p.root.yaw, p.root.roll]), rootO = [p.root.x || 0, p.root.y || 0, p.root.z || 0];
    const sec = secondary(rig, t, spd, p.perched);
    const look = rig.look;
    const fk = (i, over) => {
      const q = rig.parts[i], par = q.parent >= 0 ? P[q.parent] : { o: rootO, M: rootM };
      const jr = p.j[q.id], so = sec.r[i];
      let r = [q.rest[0] + (jr?.[0] || 0) + (so?.[0] || 0), q.rest[1] + (jr?.[1] || 0) + (so?.[1] || 0), q.rest[2] + (jr?.[2] || 0) + (so?.[2] || 0)];
      if (look && i === look.part) r = [r[0] - clamp(p.look[1], -look.pitch, look.pitch), r[1] + clamp(p.look[0], -look.yaw, look.yaw), r[2]];
      const off = add(q.at, add(v3(p.o[q.id]), v3(sec.o[i])));
      if (q.joint.kind === "slide" && jr) { const a = "xyz".indexOf(q.joint.axis); off[a] += clamp(jr[a] || 0, q.joint.min[a], q.joint.max[a]); }
      const O = add(par.o, mv(par.M, off));
      P[i] = { o: O, M: over?.[i] ?? mm(par.M, rot3(r)), s: sec.s[i] ?? null };
    };
    for (const i of rig.order) fk(i);
    const feet = {};
    if (!o.noIK && rig.legs.length) {
      const over = {};
      for (const lg of rig.legs) {
        const T0 = p.feet[lg.id]; if (!T0) continue;
        const T = [T0[0] + rootO[0], T0[1], T0[2] + rootO[2]];   // (the ground's: a planted foot stays put while the body bobs and pitches)
        const hip = P[lg.upper].o, D = sub(T, hip); let d = len(D); const reach = lg.a + lg.b - 0.05;
        const dir = norm(D); if (d > reach) d = reach; if (d < 0.4) d = 0.4;
        const along = (lg.a * lg.a - lg.b * lg.b + d * d) / (2 * d), hh = sqrt(max(0, lg.a * lg.a - along * along));
        const fwd = mv(rootM, POLE[lg.bend]?.(lg) ?? [0, 0, 1]);   // (where the knee points: front, back, out to its side, up)
        let pole = sub(fwd, mulS(dir, dot(fwd, dir))); if (len(pole) < 1e-4) pole = mv(rootM, [0, 0, 1]); pole = norm(pole);
        const J = add(add(hip, mulS(dir, along)), mulS(pole, hh)), E = add(hip, mulS(dir, d));
        // the upper part turned so its bone points at the knee, the lower so its bone points at the foot
        const Mu = P[lg.upper].M, upW = mv(Mu, rigRestBone(rig, lg, "up")); over[lg.upper] = mm(align(upW, sub(J, hip)), Mu);
        P[lg.upper] = { ...P[lg.upper], M: over[lg.upper] };
        const Ml0 = P[lg.lower].M, Ml = mm(over[lg.upper], mm(transpose(Mu), Ml0)), loW = mv(Ml, rigRestBone(rig, lg, "lo"));
        over[lg.lower] = mm(align(loW, sub(E, J)), Ml);
        feet[lg.id] = { at: E, knee: J, target: T, reached: len(sub(E, T)) < 0.35 };
      }
      // the subtrees again, with the legs' new frames (a foot stays level with the body: it's the ground's)
      const done = new Set();
      for (const i of rig.order) {
        const q = rig.parts[i];
        if (over[i] || (q.parent >= 0 && done.has(q.parent))) {
          fk(i, over);
          const lg = rig.legs.find((l) => l.foot === i); if (lg) P[i].M = mm(rootM, rot3(q.rest));
          done.add(i);
        }
      }
    }
    return { P, feet, rootM, rootO };
  }
  const POLE = { front: () => [0, 0, 1], back: () => [0, 0, -1], up: () => [0, 1, 0], out: (lg) => [lg.side === "R" ? -1 : 1, 0.6, 0] };
  const transpose = (M) => [M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]];
  // a leg bone's direction in its own part's frame (from the rest solve: the knee below the hip, the foot below the knee)
  function rigRestBone(rig, lg, which) {
    const k = which === "up" ? "_bu" : "_bl"; if (lg[k]) return lg[k];
    const p = rig.parts[which === "up" ? lg.lower : lg.foot >= 0 ? lg.foot : -1];
    let b;
    if (which === "up") b = norm(p.at);
    else if (p) b = norm(p.at);
    else { const s = rig.parts[lg.lower].shape; b = norm(s.to ?? [s.off[0], s.off[1] - s.size[1] / 2, s.off[2]]); }
    lg[k] = b; return b;
  }

  // ---------------------------------------------------------------------------------------------- secondary motion
  // per part: an extra rotation (degrees) or offset, from time and speed. Springs and chains lag the motion; flaps beat;
  // pistons slide; gears turn; jiggle squashes; rustle shivers. Deterministic in t: the same t, the same picture.
  function secondary(rig, t, spd, perched = 0) {
    const r = {}, o = {}, s = {}, moving = clamp(spd / 60, 0, 1.6);
    const AX = { x: 0, y: 1, z: 2 };
    for (const p of rig.parts) {
      const m = p.motion; if (!m) continue;
      const a = AX[m.axis ?? "x"] ?? 0, hz = m.hz ?? 1, amp = m.amp ?? 10, ph = (m.phase ?? 0) * TAU;
      const drive = m.drive === "speed" ? moving : m.drive === "idle" ? 1 - min(1, moving) * 0.7 : 1;
      const v = [0, 0, 0];
      switch (m.kind) {
        case "spring": v[a] = amp * drive * sin(TAU * hz * t * (1 + moving * 0.6) + ph) + (m.drag ?? 0) * moving; break;   // a tail, ears, antennae: sway, and trail behind when it runs
        case "flap": { if (perched) { if (Array.isArray(m.fold)) { v[0] = +m.fold[0] || 0; v[1] = +m.fold[1] || 0; v[2] = +m.fold[2] || 0; } else v[a] = +m.fold || 0; break; }   /* (CW1: folded: a number on its axis, or [rx, ry, rz]) */ const beat = sin(TAU * hz * t + ph), glide = m.glide ? max(0, sin(TAU * t / m.glide)) : 0; v[a] = amp * (beat * (1 - glide * 0.85)) + (m.bias ?? 0) - glide * (m.bias ?? 0) * 0.5; break; }
        case "piston": o[p.i] = o[p.i] ?? [0, 0, 0]; o[p.i][a] += amp * 0.1 * sin(TAU * hz * t + ph); break;   // amp: tenths of a px
        case "gear": v[a] = (m.dir ?? 1) * 360 * hz * t * (m.drive === "speed" ? max(0.15, moving) : 1); break;
        case "jiggle": { const k = sin(TAU * hz * t + ph) * (amp / 100) * (0.5 + moving); s[p.i] = [1 + k * 0.5, 1 - k, 1 + k * 0.5]; break; }
        case "rustle": v[a] = amp * (hash1(floor(t * hz * 4) + p.i * 31) - 0.5) * 2 * 0.5 + amp * 0.5 * sin(TAU * hz * t + ph); break;
        case "sway": v[a] = amp * sin(TAU * hz * t + ph) * drive; break;
        default: break;
      }
      r[p.i] = v;
    }
    // chains: a travelling wave down the segments (a tail's swish, a tentacle's curl, a serpent's slither)
    for (const c of rig.chains) {
      const a = AX[c.axis ?? "y"] ?? 1, n = c.parts.length, hz = c.hz ?? 0.8, amp = c.amp ?? 12, wl = c.wave ?? n, kind = c.kind ?? "tail";
      const speedK = kind === "body" ? (spd > 0.5 ? 1 : 0.25) : 1;
      const hzEff = kind === "body" && spd > 0.5 ? spd / max(8, c.wavePx ?? 40) : hz * (1 + moving * 0.5);
      c.parts.forEach((pi, k) => {
        const v = r[pi] ?? (r[pi] = [0, 0, 0]);
        const env = kind === "tentacle" ? 0.4 + 0.6 * (k / max(1, n - 1)) : kind === "body" ? (k === 0 ? 0.5 : 1) : 0.6 + 0.4 * (k / max(1, n - 1));
        v[a] += amp * speedK * env * sin(TAU * (hzEff * t - k / wl) + (c.phase ?? 0) * TAU) / max(1, n / 4);
        if (kind === "tentacle") v[0] += (c.curl ?? 6) * (0.5 + 0.5 * sin(TAU * hzEff * 0.5 * t - k * 0.6));
      });
    }
    return { r, o, s };
  }

  // ---------------------------------------------------------------------------------------------- gaits (C48.4)
  const STYLE = { walk: { duty: 0.62, lift: 1, bob: 1 }, trot: { duty: 0.5, lift: 1.2, bob: 0.8 }, gallop: { duty: 0.38, lift: 1.5, bob: 1.6 } };
  const ease = (x) => x * x * (3 - 2 * x);
  function gait(rig0, o = {}) {
    const rig = compile(rig0), G = rig.gait, perched = !o.air && Boolean(G.perch || G.fold), kind = o.kind ?? (perched && G.perch ? G.perch : G.kind), t = o.t ?? 0;   // (CW1: a bird that lands: gait.perch on the ground, its own kind in the air (o.air))
    const spd = o.speed != null ? speedOf(o.speed) : 0;
    const style = o.style ?? (spd > (G.speed.walk + G.speed.run) / 2 ? (kind === "legs" && rig.legs.length >= 4 ? (spd > G.speed.run * 1.1 ? "gallop" : "trot") : "trot") : G.style);
    const p = pose(rig, { t, speed: spd });
    if (perched) p.perched = 1;   // (its flapping parts fold: motion.fold)
    const moving = spd > 0.5;
    const breathe = sin(TAU * 0.5 * t);
    if ((kind === "legs" || kind === "skitter") && rig.legs.length) {
      const st = STYLE[style] ?? STYLE.walk, duty = G.duty ?? (kind === "skitter" ? 0.5 : st.duty);
      const stride = (G.stride || 6) * (style === "gallop" ? 1.25 : style === "trot" ? 1.1 : 1) * (kind === "skitter" ? 0.7 : 1);
      // cadence: the feet planted move back at exactly the body's speed (stance = stride / speed)
      const f = moving ? (spd * duty) / stride : 0;
      const lift = (G.lift ?? 2.2) * (kind === "skitter" ? 0.6 : st.lift);
      let lowest = 0;
      rig.legs.forEach((lg) => {
        const phase = style === "gallop" ? (lg.phase * 0.5 + (lg.side === "R" ? 0.1 : 0)) % 1 : style === "trot" && rig.legs.length >= 4 ? trotPhase(rig, lg) : lg.phase;
        const u = ((f * t + phase) % 1 + 1) % 1, R = lg.rest;
        let z = R[2], y = 0;
        if (moving) {
          if (u < duty) z = R[2] + stride / 2 - stride * (u / duty);                       // stance: planted, the body passes over it
          else { const s2 = (u - duty) / (1 - duty); z = R[2] - stride / 2 + stride * ease(s2); y = (lg.lift ?? lift) * sin(PI * s2); }   // swing: lift and reach forward
        }
        p.feet[lg.id] = [R[0], y, z];
        lowest = min(lowest, y);
      });
      p.root.y = -(G.crouch || 0) + (moving ? -(G.bob ?? 0.6) * st.bob * (0.5 + 0.5 * cos(TAU * 2 * f * t)) : 0.25 * breathe);
      if (style === "gallop" && moving) p.root.pitch = 4 * sin(TAU * f * t);
      if (kind === "skitter" && moving) p.root.roll = 1.5 * sin(TAU * 2 * f * t);
      p.cycle = moving ? 1 / f : 2;
      p.style = style;
      return p;
    }
    if (kind === "slither") { p.root.y = 0; p.cycle = moving ? max(8, rig.chains[0]?.wavePx ?? 40) / spd : 1 / 0.8; return p; }
    if (kind === "hover" || kind === "drift") {
      const hz = G.hz ?? 0.6; p.root.y = (G.hover || 6) + (G.bob ?? 1.2) * sin(TAU * hz * t); p.root.pitch = moving ? min(10, spd / 12) : 0; p.root.roll = 2 * sin(TAU * hz * 0.5 * t);
      p.cycle = 1 / hz; return p;
    }
    if (kind === "flap") {
      const hz = G.hz ?? 3; p.root.y = (G.hover || 10) + (G.bob ?? 1.4) * sin(TAU * hz * t + PI / 2); p.root.pitch = moving ? min(14, spd / 8) : 0;
      p.cycle = 1 / hz; return p;
    }
    if (kind === "hop") {
      const hz = moving ? max(1, spd / max(6, G.stride || 10)) : 0.5, u = (t * hz) % 1;
      const air = moving ? max(0, sin(PI * min(1, u / 0.7))) : 0;
      p.root.y = (G.lift ?? 6) * air;
      const land = moving ? (u > 0.7 ? sin(PI * (u - 0.7) / 0.3) : 0) : 0.5 + 0.5 * breathe;
      p.root.sy = 1 - 0.18 * land + 0.08 * air; p.root.sx = 1 + 0.12 * land - 0.04 * air;
      p.cycle = 1 / hz; return p;
    }
    if (kind === "roll") {
      const r0 = max(3, rig.height / 2), hz = moving ? spd / (TAU * r0) : 0.4;
      const roller = rig.parts.find((q) => q.tags.includes("roll"));
      if (roller) p.j[roller.id] = [((t * spd) / r0) / D2R % 360, 0, 0];
      const k = sin(TAU * (moving ? hz * 2 : 0.6) * t);
      p.root.sy = 1 - 0.07 * k; p.root.sx = 1 + 0.05 * k;
      p.cycle = moving ? 1 / hz : 1 / 0.6; return p;
    }
    p.root.y = 0.25 * breathe; p.cycle = 2;
    return p;
  }
  // the trot: diagonal pairs together (the front left with the back right)
  function trotPhase(rig, lg) {
    const k = rig.legs.indexOf(lg), front = rig.legs.length >= 4 ? k < rig.legs.length / 2 : true;
    return ((front ? 0 : 0.5) + (lg.side === "R" ? 0.5 : 0)) % 1;
  }

  // ---------------------------------------------------------------------------------------------- the rasterizer
  function render(rig0, p0, o = {}) {
    const rig = compile(rig0), dir = o.dir ?? "S", mirror = Boolean(MIRROR[dir]), d0 = MIRROR[dir] ?? dir;
    const p = clampPose(rig, p0).pose;
    const phi = (PHI[d0] ?? 0) * D2R, cf = cos(phi), sf = sin(phi);
    const { w: W, h: H, ax: AX, ay: AY } = rig.cell, S = rig.scale, sx = p.root.sx ?? 1, sy = p.root.sy ?? 1;
    const B = { d: new Float32Array(W * H).fill(-1e9), m: new Int16Array(W * H).fill(-1), t: new Uint8Array(W * H), g: new Int16Array(W * H).fill(-1), c: new Uint32Array(W * H) };
    const world = (q) => { const x = q[0] * S * sx, y = q[1] * S * sy, z = q[2] * S * sx; return [-x * cf + z * sf, y, x * sf + z * cf]; };
    const wn = (n) => [-n[0] * cf + n[2] * sf, n[1], n[0] * sf + n[2] * cf];
    const screen = (w) => [w[0], -w[1] * CP + w[2] * SP, w[2] * CP + w[1] * SP];
    const proj = (q) => { const s = screen(world(q)); return { x: s[0] + AX, y: s[1] + AY, d: s[2] }; };
    function splat(q, n, mat, grp, bias = 0, col = 0) {
      const s = screen(world(q)), x = floor(s[0] + AX), y = floor(s[1] + AY);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x; if (s[2] <= B.d[i]) return;
      B.d[i] = s[2]; B.m[i] = mat; B.g[i] = grp; B.c[i] = col;
      const k = dot(norm(wn(n)), L) + bias;
      B.t[i] = k > 0.6 ? 0 : k > -0.12 ? 1 : 2;
    }
    const W0 = solve(rig, p);
    const swarm = rig.swarm ? swarmOffsets(rig, p.t || 0) : [[0, 0, 0]];
    const step = STEP / S;
    for (const off of swarm) {
      for (const pt of rig.parts) {
        if (pt.hidden || pt.shape.kind === "eye") continue;
        const F = W0.P[pt.i], sh = pt.shape;
        let M = F.M; if (sh.rot) M = mm(M, rot3(sh.rot));
        if (F.s) M = mm(M, [F.s[0], 0, 0, 0, F.s[1], 0, 0, 0, F.s[2]]);
        const c = add(add(F.o, mv(F.M, sh.off)), off), mat = pt.mat, grp = pt.group, m2 = pt.mat2;
        drawShape(sh, c, M, F, mat, m2, grp, splat, step, p);
      }
    }
    // shading, clean-up, inner lines and the outline: engine/rig.js finish() exactly (minus the face)
    const px = finish(B, W, H, rig.mats);
    // the face: the eyes (and the doc's mouth and blush), stamped like Pip's own face where they face the camera
    const eyes = face(rig, W0, swarm, px, B, W, H, S, wn, proj, mirror, o.face !== false);   // (face: false: where, not drawn: the 2D twin draws its own)
    const out = mirror ? flip(px, W, H) : px;
    const sp = (q) => { const s = proj(q); return { x: mirror ? W - s.x : s.x, y: s.y, d: s.d }; };
    const anchors = {};
    for (const pt of rig.parts) for (const tg of pt.tags) if (ANCHOR_TAGS.includes(tg) && !anchors[tg]) anchors[tg] = sp(add(W0.P[pt.i].o, mv(W0.P[pt.i].M, pt.shape.off)));
    anchors.ground = { x: AX, y: AY, d: 0 };
    anchors.top = sp([0, rig.height + (p.root.y || 0), 0]);
    anchors.feet = Object.fromEntries(Object.entries(W0.feet).map(([k, f]) => [k, sp(f.at)]));
    return { w: W, h: H, px: out, ax: AX, ay: AY, mirror, anchors, eyes: eyes.list, mouth: eyes.mouth, blush: eyes.blush, cls: rig.size.class, feet: W0.feet };
  }
  // ---------------------------------------------------------------------------------------------- the face stamps
  // The eyes are pixel stamps the size of the eye part (Pip's are 2 × 3 with a glint top-left; a big-eyed critter gets
  // the rig's "wonder" eye), squeezed to a column when it's seen from the side; each eye faces out from its head (the
  // way from the head's middle to the eye), so the near eye still shows in profile. A doc's face: { mouth, blush }
  // adds a mouth under the eyes and a blush under each, in Pip's own face colours. Stamps keep to the head they're
  // on (the group under the eye), never over the outline. d dark (the eye's colour) · w glint · m mouth · t tongue ·
  // T teeth · k blush
  const EYE_ST = [   // [up to this size in px, the stamp, the stamp seen from the side]
    [1.5, ["d"], ["d"]],
    [2.3, ["wd", "dd"], ["d", "d"]],
    [3.1, ["wd", "dd", "dd"], ["w", "d", "d"]],
    [3.9, ["wdd", "ddd", ".d."], ["wd", "dd", "d."]],
    [4.8, [".dd.", "dwdd", "dddd", ".dd."], [".d", "wd", "dd", ".d"]],
    [99, [".dd.", "dwwd", "dwdd", "dddw", ".dd."], [".d", "wd", "dd", "dd", ".d"]],
  ];
  const MOUTH_ST = {   // [wide, small, side]
    smile: [["m..m", ".mm."], ["m.m", ".m."], ["m.", ".m"]],
    grin: [["mmmm", "mttm", ".mm."], ["mmm", ".m."], ["mm", "m."]],
    fang: [["mmmmm", ".T.T."], ["mmmm", "T..T"], ["mm", "T."]],
    o: [[".m.", "m.m", ".m."], [".m.", "m.m"], ["m", "m"]],
    flat: [["mmm"], ["mm"], ["m"]],
    cat: [["m.m.m", ".m.m."], ["m.m", ".m."], ["m.", ".m"]],
  };
  const FACE_C = { mouth: "#7c2d3c", tongue: "#ff8fa3", teeth: "#fffaf0", blush: "#ffa2ad" };   // (Pip.Rig.PAL's)
  const eyeStamp = (r) => EYE_ST.find((e) => r < e[0]) ?? EYE_ST[EYE_ST.length - 1];
  const lum = (h) => { const c = hexN(h); return (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255; };
  function face(rig, W0, swarm, px, B, W, H, S, wn, proj, mirror, draw = true) {
    const list = [], OUT = C(OUTLINE), F0 = rig.doc.face ?? null, mouthOn = F0?.mouth && F0.mouth !== "none" && MOUTH_ST[F0.mouth];
    const stamp = (rows, x0, y0, grp, col) => {
      if (!draw) return;
      for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x]; if (ch === "." || !col[ch]) continue;
        const X = x0 + x, Y = y0 + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const i = Y * W + X; if (!px[i] || px[i] === OUT || B.g[i] !== grp) continue;
        px[i] = col[ch];
      }
    };
    const seen = [];
    for (const off of swarm) for (const pt of rig.parts) {
      if (pt.shape.kind !== "eye" || pt.hidden) continue;
      const F = W0.P[pt.i], c = add(add(F.o, mv(F.M, pt.shape.off)), off);
      // which way the eye looks out: from its head's middle through the eye, leaning forward
      const par = pt.parent >= 0 ? W0.P[pt.parent] : null, mid = par ? add(par.o, mv(par.M, rig.parts[pt.parent].shape.off)) : F.o;
      const out = par ? norm(add(norm(sub(c, mid)), mv(F.M, [0, 0, 0.6]))) : mv(F.M, [0, 0, 1]);
      const vis = dot(norm(wn(out)), VIEW), q = proj(c), y = round(q.y - 0.5); let x = round(q.x - 0.5);
      if (vis < 0.12 || x < 0 || y < 0 || x >= W || y >= H) continue;
      let i0 = y * W + x; if (B.m[i0] < 0) continue;
      if (B.d[i0] > q.d + 1.6) {
        // hidden behind its own head (a flat face seen from the side): the eye goes to the face's front edge, as a
        // pixel artist draws a profile; hidden behind anything else (a paw, a wing), it isn't drawn
        const pg = pt.parent >= 0 ? rig.parts[pt.parent].group : -1, fxs = Math.sign(norm(wn(mv(F.M, [0, 0, 1])))[0]);
        if (vis > 0.62 || B.g[i0] !== pg || !fxs) continue;
        let k = x; while (k + fxs >= 0 && k + fxs < W && B.g[y * W + k + fxs] === pg && px[y * W + k + fxs] !== OUT) k += fxs;
        if (Math.abs(k - x) > 8) continue;
        x = k - fxs; i0 = y * W + x; if (B.g[i0] !== pg) continue;
      }
      const r = pt.shape.size[0] * S, st = eyeStamp(r), side = vis < 0.62, rows = side ? st[2] : st[1];
      // an eye in its own colour (a robot's blue lamps, a gremlin's yellow) when it stands out from the face; one too
      // close to the face's own tone and colourfulness (a pale eye on a pale slime) is drawn dark with its colour as the glint, so the
      // face always reads; a pale eye that does stand out gets a dark pupil for a glint
      const hx = pt.shape.color ?? EYE_C.dark, under = px[i0], ul = (0.3 * (under & 255) + 0.59 * ((under >> 8) & 255) + 0.11 * ((under >> 16) & 255)) / 255;
      const sat = (c) => { const m = Math.max(...c), n = Math.min(...c); return m ? (m - n) / m : 0; }, us = sat([under & 255, (under >> 8) & 255, (under >> 16) & 255]);
      const lost = Math.max(Math.abs(lum(hx) - ul), 0.6 * Math.abs(sat(hexN(hx)) - us)) < 0.28, light = lum(hx) > 0.72;   // (lightness or colourfulness apart)
      const col = lost ? { d: C(EYE_C.dark), w: C(hx === EYE_C.dark ? EYE_C.glint : hx) } : { d: C(hx), w: C(light ? EYE_C.dark : EYE_C.glint) };
      // in profile the stamp's glint side faces the way the head looks
      const fx = norm(wn(mv(F.M, [0, 0, 1])))[0], flipS = side && fx < 0;
      const R = flipS ? rows.map((s) => [...s].reverse().join("")) : rows, sw = R[0].length, sh = R.length;
      const X0 = x - ((sw - 1) >> 1), Y0 = y - ((sh - 1) >> 1);
      stamp(R, X0, Y0, B.g[i0], col);
      list.push({ x: mirror ? W - 1 - x : x, y, r, vis, side, w: sw, h: sh, grp: B.g[i0], fx: mirror ? -fx : fx, d: col.d, g: col.w });
      seen.push({ x, y, sw, sh, grp: B.g[i0], fx, side, r, X0, Y0 });
      if (swarm.length > 1 && seen.length > 24) break;
    }
    // the mouth and blush: under the eyes of the first head (the first two eyes on one group)
    let mouth = null; const blush = [];
    if (F0 && seen.length) {
      const g = seen[0].grp, two = seen.filter((e) => e.grp === g).slice(0, 2), bottom = Math.max(...two.map((e) => e.Y0 + e.sh));
      const cx = two.length === 2 ? Math.round((two[0].x + two[1].x) / 2) : two[0].x + (two[0].fx >= 0 ? 2 : -2);
      const gap = two.length === 2 ? Math.abs(two[0].x - two[1].x) : 0;
      if (mouthOn) {
        const M3 = MOUTH_ST[F0.mouth], rows0 = two.length === 2 ? (gap >= 5 ? M3[0] : M3[1]) : M3[2];
        const rows = two.length === 1 && two[0].fx < 0 ? rows0.map((s) => [...s].reverse().join("")) : rows0;
        const mx = cx - ((rows[0].length - 1) >> 1), my = bottom + (F0.drop ?? 0);
        stamp(rows, mx, my, g, { m: C(FACE_C.mouth), t: C(FACE_C.tongue), T: C(FACE_C.teeth) });
        mouth = { x: mirror ? W - 1 - cx : cx, y: my, kind: F0.mouth, side: two.length === 1, fx: mirror ? -two[0].fx : two[0].fx };
      }
      if (F0.blush) for (const e of two) {
        const out = two.length === 2 ? (e.x < cx ? -1 : 1) : -Math.sign(e.fx || 1), bx = out < 0 ? e.X0 - 1 : e.X0 + e.sw - 1, by = e.Y0 + e.sh;
        const rows = two.length === 2 ? ["kk"] : ["k"];
        stamp(rows, out < 0 ? bx : bx, by, g, { k: C(FACE_C.blush) });
        blush.push({ x: mirror ? W - 1 - bx : bx, y: by, n: rows[0].length });
      }
    }
    return { list, mouth, blush };
  }
  const ANCHOR_TAGS = ["head", "mouth", "tail", "back", "body"];
  function swarmOffsets(rig, t) {
    const n = clamp(rig.swarm.count ?? 5, 1, 24), sp = rig.swarm.spread ?? 10, out = [];
    for (let k = 0; k < n; k++) { const a = hash1(k + 1) * TAU, r = sp * (0.3 + 0.7 * hash1(k + 17)), w = 0.6 + hash1(k + 5); out.push([r * cos(a + t * w * 0.8), 2 * sin(TAU * (t * w + hash1(k + 9))) + hash1(k + 3) * sp * 0.5, r * sin(a + t * w * 0.8)]); }
    return out;
  }
  // one primitive's samples (the Workshop's shapes, in the rig's splat; sizes are full widths)
  function drawShape(sh, c, M, F, mat, m2, grp, splat, step, p) {
    const [sx, sy, sz] = sh.size, kind = sh.kind;
    const put = (lp, ln, m = mat, b = 0) => splat(add(c, mv(M, lp)), mv(M, ln), m, grp, b);
    if (kind === "sphere" || kind === "ellipsoid" || kind === "disc") {
      const r = [sx / 2, (kind === "disc" ? max(0.4, sy) : sy) / 2, sz / 2], rmax = max(r[0], r[1], r[2]);
      const nv = max(6, ceil(PI * rmax / step));
      for (let iv = 0; iv <= nv; iv++) {
        const v = -PI / 2 + PI * iv / nv, cv = cos(v), sv = sin(v), nu = max(6, ceil(TAU * rmax * cv / step));
        for (let iu = 0; iu < nu; iu++) { const u = TAU * iu / nu, un = [cv * sin(u), sv, cv * cos(u)]; const m = m2 >= 0 && un[1] < (sh.split ?? -0.25) ? m2 : mat; put([un[0] * r[0], un[1] * r[1], un[2] * r[2]], [un[0] / r[0], un[1] / r[1], un[2] / r[2]], m); }
      }
      return;
    }
    if (kind === "capsule") {
      const a = [0, 0, 0], b = sh.to ? sub(sh.to, sh.off) : [0, -sy, 0], ra = sx / 2, rb = (sh.r2 ?? sx) / 2;
      const D = sub(b, a), Lg = len(D); if (Lg < 0.01) return;
      const ax = mulS(D, 1 / Lg); let f = abs(ax[1]) < 0.9 ? norm(cross(ax, [0, 1, 0])) : norm(cross(ax, [1, 0, 0])); const sd = cross(ax, f);
      const nt = max(2, ceil(Lg / step)), slope = (ra - rb) / Lg;
      for (let it = 0; it <= nt; it++) {
        const tt = it / nt, r = lerp(ra, rb, tt), cp = add(a, mulS(D, tt)), na = max(8, ceil(TAU * r / step));
        for (let ia = 0; ia < na; ia++) { const an = TAU * ia / na, dv = add(mulS(f, cos(an)), mulS(sd, sin(an))); put(add(cp, mulS(dv, r)), add(dv, mulS(ax, slope)), m2 >= 0 && tt > 0.5 ? m2 : mat); }
      }
      for (const [q, r, m] of [[a, ra, mat], [b, rb, m2 >= 0 ? m2 : mat]]) {
        const nv = max(4, ceil(PI * r / step));
        for (let iv = 0; iv <= nv; iv++) { const v = -PI / 2 + PI * iv / nv, cv = cos(v), sv = sin(v), nu = max(6, ceil(TAU * r * cv / step)); for (let iu = 0; iu < nu; iu++) { const u = TAU * iu / nu, un = [cv * sin(u), sv, cv * cos(u)]; put(add(q, mulS(un, r)), un, m); } }
      }
      return;
    }
    if (kind === "box" || kind === "plank" || kind === "wedge") {
      const hx = sx / 2, hy = sy / 2, hz = sz / 2;
      const top = (z) => (kind === "wedge" ? -hy + sy * (0.5 - z / (2 * hz)) * 1 : hy);   // a wedge: full height at the back, nothing at the front
      const nx = max(1, ceil(sx / step)), ny = max(1, ceil(sy / step)), nz = max(1, ceil(sz / step));
      for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { const x = -hx + sx * i / nx, z = -hz + sz * k / nz; put([x, top(z), z], kind === "wedge" ? [0, 2 * hz, sy] : [0, 1, 0], mat, 0); put([x, -hy, z], [0, -1, 0], m2 >= 0 ? m2 : mat); }
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { const x = -hx + sx * i / nx, y = -hy + sy * j / ny; if (y <= top(hz) + 1e-6) put([x, y, hz], [0, 0, 1]); if (y <= top(-hz) + 1e-6) put([x, y, -hz], [0, 0, -1]); }
      for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) { const y = -hy + sy * j / ny, z = -hz + sz * k / nz; if (y > top(z) + 1e-6) continue; put([hx, y, z], [1, 0, 0]); put([-hx, y, z], [-1, 0, 0]); }
      return;
    }
    if (kind === "cylinder" || kind === "cone" || kind === "gear") {
      const rx = sx / 2, rz = sz / 2, hy = sy / 2, nt = max(2, ceil(sy / step)), rmax = max(rx, rz), teeth = kind === "gear" ? (sh.teeth ?? 8) : 0;
      for (let it = 0; it <= nt; it++) {
        const tt = it / nt, y = -hy + sy * tt, k = kind === "cone" ? 1 - tt : 1, na = max(8, ceil(TAU * rmax * k / step));
        for (let ia = 0; ia < na; ia++) {
          const an = TAU * ia / na; let rr = 1; if (teeth) { const tooth = ((an / TAU) * teeth) % 1; rr = tooth < 0.5 ? 1.18 : 1; }
          put([sin(an) * rx * k * rr, y, cos(an) * rz * k * rr], kind === "cone" ? [sin(an) * sy, rmax, cos(an) * sy] : [sin(an), 0, cos(an)]);
        }
      }
      // the caps (a cone only its base): rings to the centre
      for (const [y, ny, on] of [[hy, 1, kind !== "cone"], [-hy, -1, true]]) {
        if (!on) continue; const nr = max(1, ceil(rmax / step));
        for (let ir = 0; ir <= nr; ir++) { const f = ir / nr, na = max(6, ceil(TAU * rmax * f / step)); for (let ia = 0; ia < na; ia++) { const an = TAU * ia / na; let rr = 1; if (teeth && f > 0.85) { const tooth = ((an / TAU) * teeth) % 1; rr = tooth < 0.5 ? 1.18 : 1; } put([sin(an) * rx * f * rr, y, cos(an) * rz * f * rr], [0, ny, 0], teeth && f < 0.3 ? (m2 >= 0 ? m2 : mat) : mat); } }
      }
      return;
    }
    if (kind === "torus") {
      const R = sx / 2 - sy / 2, r = sy / 2, nu = max(12, ceil(TAU * (R + r) / step)), nv = max(8, ceil(TAU * r / step));
      for (let iu = 0; iu < nu; iu++) { const u = TAU * iu / nu; for (let iv = 0; iv < nv; iv++) { const v = TAU * iv / nv, n = [cos(v) * sin(u), sin(v), cos(v) * cos(u)]; put([(R + r * cos(v)) * sin(u), r * sin(v), (R + r * cos(v)) * cos(u)], n); } }
      return;
    }
    if (kind === "sprite" && Array.isArray(sh.rows)) {
      // a drawn piece: its pixels stand up facing the camera at the part (a billboard), each pixel its own colour
      const rows = sh.rows, pal = sh.pal ?? {}, h0 = rows.length, w0 = Math.max(...rows.map((r) => r.length)), k = sh.px ?? 1;
      for (let y = 0; y < h0; y++) for (let x = 0; x < rows[y].length; x++) { const ch = rows[y][x], hex = pal[ch]; if (ch === "." || !hex) continue; splat(add(c, [(x - w0 / 2) * k, (h0 / 2 - y) * k, 0]), [0, 0.5, 1], mat, grp, 0, C(hex)); }
    }
  }
  function finish(B, W, H, mats) {
    const px = new Uint32Array(W * H);
    const filled = (x, y) => x >= 0 && y >= 0 && x < W && y < H && B.m[y * W + x] >= 0;
    for (let pass = 0; pass < 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, n = (filled(x - 1, y) ? 1 : 0) + (filled(x + 1, y) ? 1 : 0) + (filled(x, y - 1) ? 1 : 0) + (filled(x, y + 1) ? 1 : 0);
      if (B.m[i] >= 0 && n <= 1) B.m[i] = -1;
      else if (B.m[i] < 0 && n >= 3) { const j = filled(x - 1, y) ? i - 1 : filled(x + 1, y) ? i + 1 : filled(x, y - 1) ? i - W : i + W; B.m[i] = B.m[j]; B.t[i] = B.t[j]; B.g[i] = B.g[j]; B.d[i] = B.d[j]; B.c[i] = B.c[j]; }
    }
    for (let pass = 0; pass < 2; pass++) { const t2 = B.t.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (B.m[i] < 0) continue; const cnt = [0, 0, 0]; let n = 0;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (B.m[j] === B.m[i]) { cnt[B.t[j]]++; n++; }
      if (n >= 3 && !cnt[B.t[i]]) t2[i] = cnt.indexOf(max(...cnt));
      else if (n === 4 && cnt[B.t[i]] === 1) { const k = cnt.indexOf(max(...cnt)); if (cnt[k] >= 3) t2[i] = k; }
    } B.t.set(t2); }
    for (let i = 0; i < W * H; i++) if (B.m[i] >= 0) px[i] = B.c[i] || mats[B.m[i]].tones[B.t[i]];
    const line = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (B.m[i] < 0 || B.c[i]) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X; if (B.m[j] < 0 || B.g[j] === B.g[i]) continue;
        if (B.d[j] - B.d[i] > 0.9) { line[i] = 1; break; }
      }
    }
    for (let i = 0; i < W * H; i++) if (line[i]) px[i] = mats[B.m[i]].tones[3];
    const OUT = C(OUTLINE), o2 = px.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (px[i]) continue;
      if ((x > 0 && px[i - 1]) || (x < W - 1 && px[i + 1]) || (y > 0 && px[i - W]) || (y < H - 1 && px[i + W])) o2[i] = OUT;
    }
    return o2;
  }
  const flip = (px, W, H) => { const o = new Uint32Array(px.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = px[y * W + (W - 1 - x)]; return o; };

  // ---------------------------------------------------------------------------------------------- the cache (a byte budget, Pip.Caches)
  class ByteLRU extends Map {
    constructor(maxBytes) { super(); this.maxBytes = maxBytes; this.bytes = 0; this.hits = 0; this.misses = 0; this.evicted = 0; }
    get(k) { const v = super.get(k); if (v === undefined) { this.misses++; return v; } this.hits++; super.delete(k); super.set(k, v); return v; }
    set(k, v) { if (super.has(k)) { this.bytes -= super.get(k).px.byteLength; super.delete(k); } super.set(k, v); this.bytes += v.px.byteLength; while (this.bytes > this.maxBytes && this.size > 1) { const k0 = this.keys().next().value; this.bytes -= super.get(k0).px.byteLength; super.delete(k0); this.evicted++; } return this; }
    clear() { super.clear(); this.bytes = 0; }
    get max() { return this.maxBytes; }
  }
  const cache = new ByteLRU(24 * 1024 * 1024);
  if (Pip.Caches?.register) Pip.Caches.register("creatures", cache);
  const pkey = (p) => JSON.stringify([p.root, p.j, p.o, p.look, p.feet, round((p.t || 0) * 1000), round(p.speed || 0), p.perched ? 1 : 0]);
  function frame(rig0, p, dir = "S") {
    const rig = compile(rig0), k = rig.key + "|" + dir + "|" + pkey(pose(rig, p));
    let fr = cache.get(k); if (!fr) { fr = render(rig, p, { dir }); cache.set(k, fr); }
    return fr;
  }
  const cacheStats = () => ({ n: cache.size, bytes: cache.bytes, max: cache.maxBytes, hit: cache.hits, miss: cache.misses, out: cache.evicted });

  // ---------------------------------------------------------------------------------------------- helpers
  function toCanvas(fr, doc = root.document) {
    const c = doc.createElement("canvas"); c.width = fr.w; c.height = fr.h;
    const x = c.getContext("2d"), id = x.createImageData(fr.w, fr.h);
    new Uint32Array(id.data.buffer).set(fr.px); x.putImageData(id, 0, 0); return c;
  }
  function bounds(fr) {
    let x0 = fr.w, y0 = fr.h, x1 = -1, y1 = -1;
    for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) if (fr.px[y * fr.w + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  }
  const opaque = (fr) => { let n = 0; for (const v of fr.px) if (v >>> 24) n++; return n; };
  // how alike two frames' silhouettes are, lined up by their ground anchors (the share of pixels they have in common, 0–1):
  // a port is compared with the animal's own frames this way
  function match(a, b) {
    const m = new Set(); let n = 0, both = 0;
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (a.px[y * a.w + x] >>> 24) { m.add((x - a.ax) + "," + (y - a.ay)); n++; }
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.px[y * b.w + x] >>> 24) { n++; if (m.has((x - b.ax) + "," + (y - b.ay))) both++; }
    return n - both ? both / (n - both) : 1;
  }
  const world = (rig0, p) => { const rig = compile(rig0), w = solve(rig, pose(rig, p)); return { parts: rig.parts.map((q) => ({ id: q.id, o: w.P[q.i].o, M: w.P[q.i].M })), feet: w.feet }; };

  // ---------------------------------------------------------------------------------------------- the worker (this file, started as one)
  let WK = null, wkSeq = 0; const wkWait = new Map();
  function drawAsync(doc, p, dir = "S") {
    const k = compile(doc).key + "|" + dir + "|" + pkey(pose(compile(doc), p)), hit = cache.get(k);
    if (hit) return Promise.resolve(hit);
    if (typeof root.Worker !== "function" || !SELF_URL) return Promise.resolve(frame(doc, p, dir));
    if (!WK) { try { WK = new root.Worker(SELF_URL + "#worker"); WK.onmessage = (e) => { const w = wkWait.get(e.data.seq); if (!w) return; wkWait.delete(e.data.seq); if (e.data.error) { w.no(new Error(e.data.error)); return; } const fr = { ...e.data.fr, px: new Uint32Array(e.data.px) }; cache.set(w.k, fr); w.ok(fr); }; } catch { WK = null; return Promise.resolve(frame(doc, p, dir)); } }
    return new Promise((ok, no) => { const seq = ++wkSeq; wkWait.set(seq, { ok, no, k }); WK.postMessage({ seq, doc: doc.__compiled ? doc.doc : doc, pose: p, dir }); });
  }
  const SELF_URL = (() => { try { return root.document?.currentScript?.src ?? null; } catch { return null; } })();
  if (typeof root.WorkerGlobalScope !== "undefined" && root.location && String(root.location.hash) === "#worker") {
    root.onmessage = (e) => {
      const { seq, doc, pose: p, dir } = e.data;
      try { const fr = render(doc, p, { dir }); const px = fr.px.slice(); root.postMessage({ seq, fr: { ...fr, px: null }, px: px.buffer }, [px.buffer]); }
      catch (err) { root.postMessage({ seq, error: String(err) }); }
    };
  }

  Pip.CreatureRig = { compile, forget: (doc) => BY_OBJ.delete(doc), pose, gait, render, frame, world, clampPose, speedOf, sizeOf: (r) => { const c = compile(r); return { ...c.size, cell: c.cell }; }, drawAsync, toCanvas, bounds, opaque, match, cacheStats, clearCache: () => cache.clear(),
    DIRS, PHI, MIRROR, GAITS, SHAPES, STOCK, CELL, FACE_COLOURS: FACE_C, MOUTHS: Object.keys(MOUTH_ST), SIZE_CLASSES: SIZE_C, SPEED_TIERS: SPEED_T, _solve: (r, p) => solve(compile(r), pose(compile(r), p)), _finish: finish };
})(typeof window !== "undefined" ? window : globalThis);
