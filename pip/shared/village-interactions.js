// Character + object interactions in the game (creator PLAN §17.5, phase C19). Made in the creator suite's Action Studio
// (Alt+0 → Objects…), saved as "pip-interaction" files (assets/interactions/<id>.json), their compiled `game` blocks
// bundled into shared/village-interactions-data.js as Village.InteractionsData. A set is bound to ONE object (an item
// kind: the yo-yo, the corn broom…) and holds named uses, each for a context: idle (a fidget while he holds it), play /
// trick, work, use (the item's use animation) and combat (an attack, its hit frame wired into the controller's own hit
// path). A use is the character's frames (the rig's pose format) with an OBJECT TRACK on the same frames: where the
// object is (in a hand, or free in the air), which way its main axis points, its state (a yo-yo spinning, a lamp lit)
// and a string from a hand to it (a tether: the yo-yo's), plus events (hit, release, catch, sound, fx).
//
// One geometry for the studio and the game (isomorphic, plain script; needs shared/village-group-scenes.js):
//   a body's own frame: x = the character's RIGHT, y up, z forward (the rig's skeleton space). World: X east, H up, Z south
//   (toward the camera), relative to the feet; the rig's camera puts a point on the screen at (X, Z·sin16 − H·cos16), its
//   depth Z·cos16 + H·sin16 (bigger = nearer). The mirrored facings (W, SW, NW) are drawn from the mirrored pose, as the
//   group runtime does, so the right hand stays the right hand and the object stays in it from every direction.
//   An object cell: { at: handR | handL | free | hidden, off: [x, y, z] (body frame: from the wrist, or from the feet when
//     free, to the object's grip point), axis: [x, y, z] (body frame: the main axis, grip → tip), state, z: auto | front |
//     back, tether: "" | handR | handL (a string from that hand to the object's string point), grip2: "" | handL | handR
//     (the other hand on the second grip: the solver puts it there), hold: true (a free object caught: the tether hand, or
//     `at`'s hand, is moved to the grip) }
//   Village.Interactions.{ profile(kind, bind) · geo(outfit, pose, dir, cell, prof) → { grip, tip, string, axis, hand: {…},
//     depth, body } · solveFrame / solveUse (the contact solver: the hands kept on the attach points; GroupScenes.reach) ·
//     compose({ outfit, pose, dir, cell, prof, style }) → { c, ax, ay, front } (the character and the object, one picture,
//     the object at its depth, the string drawn) · objPicture(prof, style, state, view, ang, k) }
// The game side:
//   register(block) · list() · get(setId) · use(useId) · has(useId) · dur(useId) · frameAt(useId, t) · usesFor(kind, ctx)
//   install(game) → game.interactions { attack(aim), play(useId, who), held(), tick(dt) }: the item's use animation (X /
//   the satchel's use: held.js and inventory), idle fidgets while it's held, combat moves (J / click: stamina from the item's
//   stats, a combo through the combat uses, the hit frame through pc.strike → the controller's hitTargets → pip.hit), the
//   scene steps "act" / "use" (Pip through doSpecial, the family through their act) and the dev console ("interact …")
//   hides(id) · ents(o) (the renderers' hook: the character drawn from the interaction's own picture, in either style)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const P = () => root.Pip, GS = () => V.GroupScenes;
  const D8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  const FACE = { S: 0, SE: 45, E: 90, NE: 135, N: 180, NW: 225, W: 270, SW: 315 };
  const VIEW4 = { S: "S", N: "N", E: "E", SE: "E", NE: "E", W: "W", SW: "W", NW: "W" };   // (the 2D style's four views, as render2d's VIEW8)
  const PITCH = 16 * Math.PI / 180, CP = Math.cos(PITCH), SP = Math.sin(PITCH), K2 = 0.6;
  const CONTEXTS = ["idle", "play", "trick", "work", "use", "combat"];
  const AT = ["handR", "handL", "free", "hidden"];
  const STRING3 = "#f2e8d2", STRING2 = "#e6dac0", STRING_DARK = "#4a3438";
  const cp = (v) => (v == null || typeof v !== "object" ? v : JSON.parse(JSON.stringify(v)));
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  // body frame → world (the facing turn only: the same as the rig's toWorld for the skeleton)
  const toWorld = (q, face) => { const f = FACE[face] * Math.PI / 180, c = Math.cos(f), s = Math.sin(f); return [-q[0] * c + q[2] * s, q[1], q[0] * s + q[2] * c]; };
  const screen = (W) => [W[0], W[2] * SP - W[1] * CP];
  const depth = (W) => W[2] * CP + W[1] * SP;
  const CAM = [0, SP, CP];   // (toward the camera, in world)

  // ---------------------------------------------------------------------------------------------- objects
  // A profile: how an object is held and drawn. bind (the set's own binding, from the studio) overrides the defaults:
  //   { kind, shape: "rod" (a long thing: its picture turned to follow the axis) | "disc" (a round thing: a face / half /
  //     edge view by how its axis meets the camera), len (grip → tip, world px), points: { grip, grip2, tip, string }
  //     ([u, v] in the base picture's 3D px), grip2At (px along the axis from the grip to the second grip), stringLen,
  //     states, pic(style, state, view) → { c, ax, ay } (the object's own pictures; else the registry's: item_<kind>) }
  const OBJ = V.InteractionObjects = V.InteractionObjects || {};
  const PROF = new Map();
  // (an item kind → its registry piece item_<kind>; any other registry name → that piece: a prop from the library, the
  // corn broom standing in the yard, with its states and its 8 rotations: rot is the way its front faces)
  const regName = (kind, style = "3d") => { const I = V.Interior; return I?.sprites?.[style]?.[kind] && !I.sprites[style]["item_" + kind] ? kind : "item_" + kind; };
  function regPic(kind, style, state, rot = "S") {
    const I = V.Interior; if (!I?.get) return null;
    const name = regName(kind, style), meta = I.sprites?.[style]?.[name]?.meta, first = meta?.states?.[0];
    for (const st of [state, "held", first, "ground"]) { if (!st) continue; try { const r = I.get(style, name, st, rot); if (r?.c && (r.state === st || st === first || st === "ground")) return { c: r.c, ax: r.ax ?? 0, ay: r.ay ?? 0, state: r.state }; } catch { /* none */ } }
    return null;
  }
  function propPic(kind) {
    const Pr = P()?.Props; if (!Pr?.sprite || !root.document) return null;
    try { const s = Pr.sprite(kind); if (!s?.px) return null; const c = root.document.createElement("canvas"); c.width = s.w; c.height = s.h; const g = c.getContext("2d"), id = g.createImageData(s.w, s.h); new Uint32Array(id.data.buffer).set(s.px); g.putImageData(id, 0, 0); return { c, ax: s.ax ?? 0, ay: s.ay ?? 0 }; } catch { return null; }
  }
  // the opaque box of a picture (the default grip and tip: the two ends of its long side, half way up)
  function boxOf(c) {
    const g = c.getContext("2d", { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? { x0: 0, y0: 0, x1: c.width - 1, y1: c.height - 1 } : { x0, y0, x1, y1 };
  }
  // the middle of a picture's opaque run on row y (the handle's middle near its top)
  function midRow(c, y) { const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, Math.max(0, Math.min(c.height - 1, Math.round(y))), c.width, 1).data; let a = -1, b = -1; for (let x = 0; x < c.width; x++) if (d[x * 4 + 3] > 40) { if (a < 0) a = x; b = x; } return a < 0 ? null : (a + b + 1) / 2; }
  function profile(kind, bind = null) {
    const key = kind + "|" + (bind ? JSON.stringify(bind) : "");
    let p = PROF.get(key); if (p) return p;
    const own = OBJ[kind] ?? {}, b = bind ?? {};
    p = { kind, name: b.name ?? own.name ?? V.Inventory?.ITEMS?.[kind]?.name ?? kind, shape: b.shape ?? own.shape ?? "rod", states: (b.states ?? own.states ?? ["default"]).slice(),
      stringLen: b.stringLen ?? own.stringLen ?? 22, grip2At: b.grip2At ?? own.grip2At ?? null, points: { ...(own.points ?? {}), ...(b.points ?? {}) }, len: b.len ?? own.len ?? null, own };
    // the base picture (3D, the default state): where its points are
    p.prop = regName(kind) === kind;   // (a library prop, not an item: its own rotations follow the character's facing)
    if (p.prop && !b.states && !own.states) p.states = (V.Interior?.sprites?.["3d"]?.[kind]?.meta?.states ?? ["default"]).slice();
    p.base = (style = "3d", state, rot = "S") => (own.pic ? own.pic(style, state ?? p.states[0], "side") : null) ?? regPic(kind, style, state === "default" ? null : state, rot) ?? (style === "3d" ? propPic(kind) : null);
    const b3 = root.document ? p.base("3d") : null;
    if (b3?.grip) { p.points.grip ??= b3.grip.slice(); p.points.string ??= p.points.grip; p.points.tip ??= [b3.grip[0] + (p.len ?? 3), b3.grip[1]]; p.w3 = b3.c.width; p.h3 = b3.c.height; }
    else if (b3?.c) {
      p.baseAnchor = [b3.ax ?? 0, b3.ay ?? 0];
      const bx = boxOf(b3.c), mid = (bx.y0 + bx.y1 + 1) / 2;
      if (p.shape === "disc") { const cx = (bx.x0 + bx.x1 + 1) / 2; p.points.grip ??= [cx, mid]; p.points.string ??= p.points.grip; p.points.tip ??= [bx.x1 + 1, mid]; }
      else if (bx.y1 - bx.y0 > (bx.x1 - bx.x0) * 1.5) { const mx = (y) => midRow(b3.c, y) ?? (bx.x0 + bx.x1 + 1) / 2; p.points.grip ??= [mx(bx.y0 + 2), bx.y0 + 1.5]; p.points.tip ??= [mx(bx.y1 - 1), bx.y1 + 0.5]; }   // (an upright prop: held at the top of its handle)
      else { p.points.grip ??= [bx.x0 + 1.5, mid]; p.points.tip ??= [bx.x1 + 0.5, mid]; }
      p.w3 = b3.c.width; p.h3 = b3.c.height;
    } else { p.points.grip ??= [0, 0]; p.points.tip ??= [p.len ?? 8, 0]; }
    p.points.string ??= p.points.grip;
    const g = p.points.grip, t = p.points.tip;
    p.len ??= Math.max(1, Math.hypot(t[0] - g[0], t[1] - g[1]));
    if (p.grip2At == null && p.points.grip2) p.grip2At = Math.hypot(p.points.grip2[0] - g[0], p.points.grip2[1] - g[1]);
    p.grip2At ??= p.len * 0.4;
    PROF.set(key, p); if (PROF.size > 200) PROF.delete(PROF.keys().next().value);
    return p;
  }

  // ---------------------------------------------------------------------------------------------- geometry
  const cellOf = (c) => ({ at: AT.includes(c?.at) ? c.at : "handR", off: Array.isArray(c?.off) ? [c.off[0] ?? 0, c.off[1] ?? 0, c.off[2] ?? 0] : [0, 0, 0], axis: Array.isArray(c?.axis) && len(c.axis) > 1e-6 ? c.axis.slice(0, 3) : [0, -1, 0.35], state: c?.state ?? "", z: c?.z ?? "auto", tether: c?.tether ?? "", grip2: c?.grip2 ?? "", hold: Boolean(c?.hold), slide: Math.max(0, +c?.slide || 0) });
  // where everything is on one frame (world, relative to the feet): the body's points, the object's grip / tip / string
  // point / second grip, its axis, and its depth against the body's
  function geo(outfit, pose, dir, cell, prof) {
    const G = GS(), o = cellOf(cell), A = G.attach(outfit, pose ?? {}, dir), ax = norm(toWorld(o.axis, dir));
    // (slide: the hand holds a long thing that far down from its grip point: the handle's end sticks up past the hand)
    let hold;
    if (o.at === "free" || o.at === "hidden") hold = toWorld(o.off, dir);
    else hold = add(A[o.at], toWorld(o.off, dir));
    const grip = o.slide && o.at !== "free" ? add(hold, mul(ax, -o.slide)) : hold;
    const L = prof?.len ?? 8, tip = add(grip, mul(ax, L)), g2 = (prof?.grip2At ?? L * 0.4) + (o.at !== "free" ? o.slide : 0);
    // (the second hand takes the handle where it's nearest its shoulder, within reason of the second grip: a hand slides on a broom's handle)
    let t2 = g2; if (o.grip2 && A[o.grip2 === "handL" ? "shoulderL" : "shoulderR"]) { const sh = A[o.grip2 === "handL" ? "shoulderL" : "shoulderR"], d = [sh[0] - grip[0], sh[1] - grip[1], sh[2] - grip[2]], lo = (o.at !== "free" ? o.slide : 0) + 3; t2 = Math.max(Math.max(lo, g2 * 0.6), Math.min(Math.min(L * 0.92, g2 * 1.6), d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2])); }
    const grip2 = add(grip, mul(ax, t2));
    const sp = prof?.points?.string, gp = prof?.points?.grip;
    const string = sp && gp && (sp[0] !== gp[0] || sp[1] !== gp[1]) ? add(grip, mul(ax, sp[0] - gp[0])) : grip;
    const mid = add(grip, mul(ax, L * 0.5)), body = depth(A.chest);
    return { o, A, grip, hold, tip, grip2, string, axis: ax, mid, depth: depth(prof?.shape === "disc" ? grip : mid), body, front: o.z === "front" ? true : o.z === "back" ? false : depth(prof?.shape === "disc" ? grip : mid) > body - 0.6 };
  }
  // the contact solver for one frame: the second hand on the second grip; a caught free object in its hand. → { pose,
  // report: [{ what, gap (before), err (after), short }] }. A hand that holds the object (at) is the object's own anchor:
  // nothing to fit. Frames without either are returned exactly as they were.
  function solveFrame(outfit, pose0, dir, cell, prof, o2 = {}) {
    const G = GS(), o = cellOf(cell); let pose = cp(pose0) ?? {};
    const report = [];
    const fitHand = (hand, target, what) => {
      const A0 = G.attach(outfit, pose, dir)[hand], gap = Math.hypot(A0[0] - target[0], A0[1] - target[1], A0[2] - target[2]);
      let short = 0;
      for (let pass = 0; pass < 3; pass++) { const r = G.reach(outfit, pose, dir, hand, target, o2.stretch ?? 1.25); pose = r.pose; short = r.short; }
      const A1 = G.attach(outfit, pose, dir)[hand];
      report.push({ what, hand, gap: r3(gap), err: r3(Math.hypot(A1[0] - target[0], A1[1] - target[1], A1[2] - target[2])), short: r3(short) });
    };
    if (o.at === "hidden") return { pose, report };
    if (o.grip2 && o.grip2 !== o.at && (o.at === "handR" || o.at === "handL" || o.at === "free")) {
      const g0 = geo(outfit, pose, dir, o, prof); fitHand(o.grip2, g0.grip2, "second grip");
      // (still short: the shoulders turn a little toward the handle, the way a body leans into a broom, and the best is kept)
      const last = report[report.length - 1];
      if (last.err > 0.5 && o.at !== "free") {
        const base = cp(pose0) ?? {}; let best = { err: last.err, pose, short: last.short };
        for (const dt of [-0.12, 0.12, -0.24, 0.24, -0.36, 0.36]) {
          let q = { ...base, twist: r3((base.twist ?? 0) + dt) }; const g1 = geo(outfit, q, dir, o, prof);
          for (let pass = 0; pass < 3; pass++) q = G.reach(outfit, q, dir, o.grip2, g1.grip2, o2.stretch ?? 1.25).pose;
          const A1 = G.attach(outfit, q, dir)[o.grip2], e = Math.hypot(A1[0] - g1.grip2[0], A1[1] - g1.grip2[1], A1[2] - g1.grip2[2]);
          if (e < best.err - 0.05) best = { err: e, pose: q };
          if (e < 0.3) break;
        }
        if (best.pose !== pose) { pose = best.pose; last.err = r3(best.err); last.short = r3(best.err); last.twist = true; }
        // (and still short: the top hand comes in toward the other shoulder, bringing the object with it, until the second reaches)
        for (let k = 0; k < 4 && last.err > 0.5; k++) {
          const A0 = G.attach(outfit, pose, dir), sh = A0[o.grip2 === "handL" ? "shoulderL" : "shoulderR"], h0 = A0[o.at], d0 = [sh[0] - h0[0], sh[1] - h0[1], sh[2] - h0[2]], dl = Math.hypot(...d0) || 1, step = Math.min(dl * 0.5, last.err + 0.6);
          let q = G.reach(outfit, pose, dir, o.at, [h0[0] + (d0[0] / dl) * step, h0[1], h0[2] + (d0[2] / dl) * step], o2.stretch ?? 1.25).pose; const g1 = geo(outfit, q, dir, o, prof);
          for (let pass = 0; pass < 3; pass++) q = G.reach(outfit, q, dir, o.grip2, g1.grip2, o2.stretch ?? 1.25).pose;
          const A1 = G.attach(outfit, q, dir)[o.grip2], e = Math.hypot(A1[0] - g1.grip2[0], A1[1] - g1.grip2[1], A1[2] - g1.grip2[2]);
          if (e >= last.err - 0.05) break;
          pose = q; last.err = r3(e); last.short = r3(e); last.moved = true;
        }
      }
    }
    if (o.at === "free" && o.hold) { const h = o.tether || "handR", g0 = geo(outfit, pose, dir, o, prof); fitHand(h, g0.grip, "catch"); }
    // (a string can't stretch: a thing further out than its string pulls the hand toward it until the string is taut)
    else if (o.at === "free" && o.tether) {
      const g0 = geo(outfit, pose, dir, o, prof), H = g0.A[o.tether], S = g0.string, L = prof?.stringLen ?? 22, d = Math.hypot(H[0] - S[0], H[1] - S[1], H[2] - S[2]);
      if (d > L + 0.5) fitHand(o.tether, [S[0] + (H[0] - S[0]) * (L / d), S[1] + (H[1] - S[1]) * (L / d), S[2] + (H[2] - S[2]) * (L / d)], "string");
    }
    return { pose, report };
  }
  // the ground: nothing goes through it. A long thing whose tip would sink is tipped up about its grip until the tip rests
  // on the ground (its heading kept: a broom's bristles on the boards); a free thing is lifted to sit on it. → the
  // corrected cell, or null when it was fine
  function groundFix(outfit, pose, dir, cell, prof) {
    const o = cellOf(cell); if (o.at === "hidden") return null;
    const g0 = geo(outfit, pose, dir, o, prof), L = prof?.len ?? 8;
    if (prof?.shape !== "disc" && g0.tip[1] < -0.5) {
      // (first the hand slides down the handle, as far as a third of it; then, if the tip still sinks, it's tipped up)
      const out = { ...o }, down = -g0.axis[1];
      if (o.at !== "free" && down > 0.2) { const need = -g0.tip[1] / down, max = L * 0.34; out.slide = r3(Math.min(max, (o.slide || 0) + need)); }
      const g1 = geo(outfit, pose, dir, out, prof);
      if (g1.tip[1] < -0.5) {
        const gy = Math.max(0, g1.grip[1] + 0), Lr = L, ay = -Math.min(0.999, Math.max(0, g1.hold[1]) / Math.max(1, Lr - (out.slide || 0))), hx = o.axis[0], hz = o.axis[2], hl = Math.hypot(hx, hz), k = Math.sqrt(1 - ay * ay);
        out.axis = hl > 1e-3 ? [r3((hx / hl) * k), r3(ay), r3((hz / hl) * k)] : [0, r3(ay), r3(k)]; void gy;
      }
      return out;
    }
    if (o.at === "free" && g0.grip[1] < (prof?.shape === "disc" ? 2.5 : 0)) return { ...o, off: [o.off[0], r3(o.off[1] + ((prof?.shape === "disc" ? 2.5 : 0) - g0.grip[1])), o.off[2]] };
    return null;
  }
  // every frame of a use: { poses, report: [{ i, what, gap, err, short }] } (o.only: a Set of frame indices that may move)
  function solveUse(use, outfit, dir, prof, o = {}) {
    const poses = [], report = [];
    (use.frames ?? []).forEach((f, i) => {
      if (f.lock || (o.only && !o.only.has(i))) { poses.push(cp(f.p) ?? {}); return; }
      const r = solveFrame(outfit, f.p, dir, f.o, prof, o); poses.push(r.pose); for (const q of r.report) report.push({ i, ...q });
    });
    return { poses, report };
  }
  // how far off the object's attach points are on a frame (world px): the second grip, the catch (0 when not used)
  function slip(outfit, pose, dir, cell, prof) {
    const o = cellOf(cell), G = GS(), A = G.attach(outfit, pose ?? {}, dir), g0 = geo(outfit, pose, dir, o, prof), out = [];
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (o.grip2 && o.grip2 !== o.at && o.at !== "hidden") out.push({ what: "second grip", hand: o.grip2, gap: r3(d(A[o.grip2], g0.grip2)) });
    if (o.at === "free" && o.hold) { const h = o.tether || "handR"; out.push({ what: "catch", hand: h, gap: r3(d(A[h], g0.grip)) }); }
    if (o.tether && o.at !== "hidden") { const dd = d(A[o.tether], g0.string); if (dd > (prof?.stringLen ?? 22) + 1.5) out.push({ what: "string too short", hand: o.tether, gap: r3(dd - (prof?.stringLen ?? 22)) }); }
    return out;
  }

  // ---------------------------------------------------------------------------------------------- pictures
  const LRU = (n) => { const m = new Map(); return { get: (k) => { const v = m.get(k); if (v !== undefined) { m.delete(k); m.set(k, v); } return v; }, set: (k, v) => { m.set(k, v); if (m.size > n) m.delete(m.keys().next().value); }, clear: () => m.clear(), get size() { return m.size; } }; };
  const OPIC = LRU(900), COMP = LRU(1400);
  const canvas = (w, h) => { const c = root.document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  // the object's picture for a style, state and view, turned so its axis runs at screen angle `ang` (radians), its length
  // foreshortened by k (0.3…1): { c, gx, gy (the grip in it), sx, sy (the string point) }
  function objPicture(prof, style, state, view, ang, k, rot = "S") {
    const qa = Math.round(ang / (Math.PI / 36)) * (Math.PI / 36), qk = Math.max(0.3, Math.round(Math.min(1, k) * 10) / 10);
    const key = prof.kind + "|" + JSON.stringify(prof.points) + "|" + style + "|" + state + "|" + view + "|" + rot + "|" + (prof.shape === "disc" && view === "face" ? 0 : qa.toFixed(3)) + "|" + (prof.shape === "disc" ? 1 : qk);
    let hit = OPIC.get(key); if (hit) return hit;
    const src = (prof.own.pic ? prof.own.pic(style, state || prof.states[0], view) : null) ?? prof.base(style, state || undefined, rot);
    if (!src?.c) return null;
    const kSrc = style === "2d" ? K2 : 1;   // (the picture's own px per world px: the 2D pictures are 0.6×)
    const gp = prof.points.grip, tp = prof.points.tip, sp = prof.points.string ?? gp;
    // (the points are in the 3D base picture's px; the pen's 2D picture of the same thing is it at 0.6× inside a 1-px
    // margin; an object's own pictures say where their grip is: src.grip)
    const conv = (q) => (kSrc === 1 ? q.slice() : [(q[0] - 1) * kSrc + 1, (q[1] - 1) * kSrc + 1]);
    // (another rotation or style of the same piece: its canvas differs, so the points follow the picture's own anchor)
    const ba = prof.baseAnchor, sh = !src.grip && ba && src.ax != null ? [src.ax - conv(ba)[0], src.ay - conv(ba)[1]] : [0, 0];
    const G0 = src.grip ? src.grip.slice() : ((q) => [q[0] + sh[0], q[1] + sh[1]])(conv(gp)), T0 = [G0[0] + (tp[0] - gp[0]) * kSrc, G0[1] + (tp[1] - gp[1]) * kSrc], S0 = [G0[0] + (sp[0] - gp[0]) * kSrc, G0[1] + (sp[1] - gp[1]) * kSrc];
    if (prof.shape === "disc" && view === "face") { hit = { c: src.c, gx: G0[0], gy: G0[1], sx: S0[0], sy: S0[1] }; OPIC.set(key, hit); return hit; }
    const a0 = Math.atan2(T0[1] - G0[1], T0[0] - G0[0]), kx = prof.shape === "disc" ? 1 : qk;
    const W0 = src.c.width, H0 = src.c.height, sd = src.c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W0, H0).data;
    const ca = Math.cos(a0), sa = Math.sin(a0), cq = Math.cos(qa), sq = Math.sin(qa);
    // forward: a source point → output (relative to the grip): along the source axis scaled by kx, then turned to qa
    const fwd = (x, y) => { const dx = x - G0[0], dy = y - G0[1], u = (dx * ca + dy * sa) * kx, w = -dx * sa + dy * ca; return [u * cq - w * sq, u * sq + w * cq]; };
    const corners = [[0, 0], [W0, 0], [0, H0], [W0, H0]].map(([x, y]) => fwd(x, y));
    const x0 = Math.floor(Math.min(...corners.map((q) => q[0]))) - 1, y0 = Math.floor(Math.min(...corners.map((q) => q[1]))) - 1, x1 = Math.ceil(Math.max(...corners.map((q) => q[0]))) + 1, y1 = Math.ceil(Math.max(...corners.map((q) => q[1]))) + 1;
    const c = canvas(x1 - x0, y1 - y0), g = c.getContext("2d"), id = g.createImageData(c.width, c.height), d = id.data;
    for (let Y = 0; Y < c.height; Y++) for (let X = 0; X < c.width; X++) {
      const ox = X + x0 + 0.5, oy = Y + y0 + 0.5, u = (ox * cq + oy * sq) / kx, w = -ox * sq + oy * cq;
      const sx = Math.floor(G0[0] + u * ca - w * sa), sy = Math.floor(G0[1] + u * sa + w * ca);
      if (sx < 0 || sy < 0 || sx >= W0 || sy >= H0) continue;
      const j = (sy * W0 + sx) * 4; if (sd[j + 3] < 40) continue;
      const q = (Y * c.width + X) * 4; d[q] = sd[j]; d[q + 1] = sd[j + 1]; d[q + 2] = sd[j + 2]; d[q + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    const Sp = fwd(S0[0], S0[1]);
    hit = { c, gx: -x0, gy: -y0, sx: Sp[0] - x0, sy: Sp[1] - y0 };
    OPIC.set(key, hit); return hit;
  }
  // a disc's view: how squarely its spin axis meets the camera
  const discView = (axW) => { const f = Math.abs(axW[0] * CAM[0] + axW[1] * CAM[1] + axW[2] * CAM[2]); return f > 0.72 ? "face" : f > 0.34 ? "half" : "edge"; };
  // a 1-px string from a to b (canvas px), sagging when it's slack (L: its length in canvas px)
  // (over the body it's drawn darker, so it reads against his clothes: under(x, y) says whether the body is there)
  function string(g, a, b, L, col, under, dark) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), sag = d < L ? Math.min(10, Math.sqrt(Math.max(0, L * L - d * d)) * 0.42) : 0;
    const n = Math.max(2, Math.ceil(d + sag)), pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t); pts.push([Math.round(x), Math.round(y)]); }
    let last = null; for (const p of pts) { if (last && last[0] === p[0] && last[1] === p[1]) continue; g.fillStyle = under?.(p[0], p[1]) ? dark : col; g.fillRect(p[0], p[1], 1, 1); last = p; }
  }
  // the character and the object as one picture (the object in front of or behind the body, the string with it)
  //   o: { outfit, outfitKey, pose, dir, cell, prof, style, key } → { c, ax, ay, front, geo, body }
  function compose(o) {
    const style = o.style === "2d" ? "2d" : "3d", dir = style === "2d" ? VIEW4[o.dir] ?? "S" : o.dir, G = GS(), R = P().Rig;
    const ck = o.key ? o.key + "|" + style + "|" + dir : null; if (ck) { const hit = COMP.get(ck); if (hit) return hit; }
    const pose = o.pose ?? {}, fr = R.render(R.pose(G.isMirrored(dir) ? G.mirrorPose(pose) : pose), { dir, outfit: o.outfit });
    const body = style === "2d" ? G.flat2d(fr) : { c: R.toCanvas(fr), ax: fr.ax, ay: fr.ay };
    const cell = cellOf(o.cell), prof = o.prof, gg = prof && cell.at !== "hidden" ? geo(o.outfit, pose, dir, cell, prof) : null, k = style === "2d" ? K2 : 1;
    let pic = null, gx = 0, gy = 0, sx = 0, sy = 0, hand = null;
    if (gg) {
      const g2 = screen(gg.grip), t2 = screen(gg.tip), ang = Math.atan2(t2[1] - g2[1], t2[0] - g2[0]), kk = Math.hypot(t2[0] - g2[0], t2[1] - g2[1]) / Math.max(1e-6, prof.len);
      const view = prof.shape === "disc" ? discView(gg.axis) : "side";
      pic = objPicture(prof, style, cell.state || prof.states[0], view, ang, kk, prof.prop ? dir : "S");
      gx = Math.round(body.ax + g2[0] * k); gy = Math.round(body.ay + g2[1] * k);
      if (pic) { const s2 = screen(gg.string); sx = Math.round(body.ax + s2[0] * k); sy = Math.round(body.ay + s2[1] * k); }
      if (cell.tether) { const h2 = screen(gg.A[cell.tether]); hand = [Math.round(body.ax + h2[0] * k), Math.round(body.ay + h2[1] * k)]; }
    }
    // the picture's box: the body, the object, the string
    let x0 = 0, y0 = 0, x1 = body.c.width, y1 = body.c.height;
    const ox = pic ? gx - Math.round(pic.gx) : 0, oy = pic ? gy - Math.round(pic.gy) : 0;
    if (pic) { x0 = Math.min(x0, ox); y0 = Math.min(y0, oy); x1 = Math.max(x1, ox + pic.c.width); y1 = Math.max(y1, oy + pic.c.height); }
    if (hand) { x0 = Math.min(x0, hand[0], sx) - 1; y0 = Math.min(y0, hand[1], sy) - 1; x1 = Math.max(x1, hand[0] + 1, sx + 1) + 1; y1 = Math.max(y1, hand[1] + 1, sy + 12) + 1; }
    const c = canvas(x1 - x0, y1 - y0), g = c.getContext("2d"); g.imageSmoothingEnabled = false;
    const front = gg ? gg.front : true;
    const drawObj = () => {
      if (!pic) return;
      if (hand) {
        const bd = front ? body.c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, body.c.width, body.c.height).data : null, bw = body.c.width, bh = body.c.height;
        const under = bd ? (x, y) => { const X0 = x + x0, Y0 = y + y0; return X0 >= 0 && Y0 >= 0 && X0 < bw && Y0 < bh && bd[(Y0 * bw + X0) * 4 + 3] > 100; } : null;
        string(g, [hand[0] - x0, hand[1] - y0], [ox - x0 + Math.round(pic.sx), oy - y0 + Math.round(pic.sy)], (prof.stringLen ?? 22) * k, style === "2d" ? STRING2 : STRING3, under, STRING_DARK);
      }
      g.drawImage(pic.c, ox - x0, oy - y0);
    };
    if (!front) drawObj();
    g.drawImage(body.c, -x0, -y0);
    if (front) drawObj();
    const out = { c, ax: body.ax - x0, ay: body.ay - y0, front, geo: gg, body: { x: -x0, y: -y0, w: body.c.width, h: body.c.height }, grip: gg ? [gx - x0, gy - y0] : null, hand: hand ? [hand[0] - x0, hand[1] - y0] : null };
    if (ck) COMP.set(ck, out);
    return out;
  }

  // ---------------------------------------------------------------------------------------------- the sets the game knows
  const REG = new Map(), USES = new Map();
  const total = (u) => (u.frames ?? []).reduce((s, f) => s + f.d, 0) || 1;
  function register(block) {
    if (!block?.id || !block.object || !Array.isArray(block.uses)) return false;
    const old = REG.get(block.id); if (old) for (const u of old.uses) USES.delete(u.id);
    REG.set(block.id, block);
    for (const u of block.uses) {
      if (!u?.id || !u.frames?.length) continue;
      USES.set(u.id, { set: block, use: u });
      const An = P()?.Anims, R = P()?.Rig;
      if (An?.all && R?.pose) An.all[u.id] = { name: u.id, group: "Interactions", label: u.name, loop: Boolean(u.loop), custom: true, interaction: block.id, frames: u.frames.map((f) => ({ p: R.pose(f.p ?? {}), d: f.d })), map2d: "" };
    }
    return true;
  }
  function frameAt(id, t) {
    const x = USES.get(id); if (!x) return null; const u = x.use;
    const T = total(u); let ms = Math.max(0, t * 1000); ms = u.loop ? ms % T : Math.min(ms, T - 1);
    let s = 0; for (let i = 0; i < u.frames.length; i++) { s += u.frames[i].d; if (ms < s) return i; }
    return u.frames.length - 1;
  }
  const usesFor = (kind, ctx) => { const out = []; for (const b of REG.values()) if (b.object === kind) for (const u of b.uses) if (!ctx || (Array.isArray(ctx) ? ctx.includes(u.context) : u.context === ctx)) out.push(u); return out; };
  const setFor = (kind) => [...REG.values()].find((b) => b.object === kind) ?? null;
  for (const b of Object.values(V.InteractionsData ?? {})) register(b);

  // ---------------------------------------------------------------------------------------------- the game
  let GAME = null, H = null;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // the controller's attack for a combat use: its reach, power and cost from the item's own stats ("good, not crazy":
  // the yo-yo hits about as hard as the club, a little further, for a little less puff)
  function combatOf(kind, u) {
    const st = V.ItemStats?.of?.(kind)?.stats ?? V.Inventory?.ITEMS?.[kind]?.stats ?? {}, w = [1, 1.15, 1.4][Math.max(0, Math.min(2, (u.combat?.power ?? 1) - 1))];
    const dmg = st.damage ?? 1, rch = st.reach ?? 1;
    return { reach: Math.max(12, Math.min(24, 10 + rch * 5)), rad: 9 + (u.combat?.power === 3 ? 2 : 0), pow: r3(Math.max(0.8, Math.min(2.4, 0.9 * dmg * w))), fin: u.combat?.power === 3, cost: Math.max(3, Math.min(14, (st.staminaCost ?? 6) + (u.combat?.power === 3 ? 3 : 0))), words: u.combat?.words?.length ? u.combat.words : ["Zip!", "Whap!", "Thwip!"] };
  }
  function wireCombat() {
    const C = P()?.Controller; if (!C?.ATK) return;
    for (const { set, use } of USES.values()) {
      if (use.context !== "combat") continue;
      const k = combatOf(set.object, use);
      C.ATK[use.id] = { reach: k.reach, rad: k.rad, pow: k.pow, fin: k.fin, sfx: "hitM", words: k.words, voice: ["hup!", "hya!"], weapon: set.object, interaction: true };
      C.STATS.attackCost[use.id] = k.cost;
    }
  }
  // the satchel's use (X, a right-click): a use / trick / play move, else an idle one
  function wireItems() {
    const INV = V.Inventory; if (!INV?.ITEMS) return;
    for (const b of REG.values()) {
      const d = INV.ITEMS[b.object]; if (!d || d._ixUse) continue;
      const any = usesFor(b.object, ["use", "trick", "play", "work", "idle"]); if (!any.length) continue;
      const orig = d.use; d._ixUse = true;
      d.use = (game) => { const L = usesFor(b.object, ["use"]).concat(usesFor(b.object, ["trick", "play", "work"])); const u = L.length ? pick(L) : pick(any); return playPip(u.id) || (orig ? orig(game) : false); };
    }
  }
  // what LEFT-click / J does with it in hand (held.js asks): a combat move when it has one
  function primary(kind) {
    if (!kind || !setFor(kind)) return null;
    const c = usesFor(kind, "combat"); if (c.length) return { id: "interact", label: c.length > 1 ? `Attack (${c.map((u) => u.name.toLowerCase()).join(" → ")})` : c[0].name, combat: true };
    const L = usesFor(kind, ["use", "trick", "play", "work"]); if (L.length) return { id: "interact", label: L[0].name };
    return null;
  }
  const heldKind = (game) => { const s = game.inv?.slots?.[game.inv.hot]; return s && !game.pc.carrying ? V.Inventory?.baseOf?.(s.kind) ?? String(s.kind).split("~")[0] : null; };
  function playPip(id, o = {}) {
    const g = GAME; if (!g || !USES.has(id)) return false;
    if (g.busyMove?.() && !o.force) return false;
    const n = g.doSpecial(id, { force: true, ...(o.until ? { until: o.until } : {}), onDone: o.onDone ?? null });
    if (n === 0 && !g.special) return false;
    st.last = { id, fi: -1 }; return true;
  }
  const st = { last: { id: null, fi: -1 }, combo: 0, lastEnd: -9, queued: false, idleAt: 0 };
  // J / click with a combat-ready thing in hand: the next move of the combo (within half a second of the last), its cost
  // paid from his stamina first (too puffed: a wheeze, no move)
  function attack(aim) {
    const g = GAME; if (!g) return false; const pc = g.pc, kind = heldKind(g); if (!kind) return false;
    const L = usesFor(kind, "combat"); if (!L.length) { const u = usesFor(kind, ["use", "trick", "play", "work"])[0]; return u ? playPip(u.id) : false; }
    const cur = g.special && USES.has(g.special.anim) && USES.get(g.special.anim).use.context === "combat";
    if (cur) { st.queued = true; return true; }
    if (g.special && !["banjoDance", "bopAlong", "whistle"].includes(g.special.anim) && !USES.has(g.special.anim)) return false;
    if (!g.special && !["idle", "walk", "run", "tiptoe", "fidget", "chat"].includes(pc.state)) return false;
    st.combo = g.t - st.lastEnd < 0.55 ? (st.combo + 1) % L.length : 0;
    const u = L[st.combo], k = combatOf(kind, u);
    if (pc.exhausted || pc.stam < k.cost * 0.6) { pc.say?.(pick(["*wheeze*", "Too… pooped…", "Need a breather!"]), "tired"); g.renderer?.fx?.("sweat", { n: 2 }); return false; }
    pc.stam = Math.max(0, pc.stam - k.cost); pc.spentT = 0;
    if (aim) { const dx = aim.x - pc.x, dy = aim.y - pc.y; if (Math.hypot(dx, dy) > 4) pc.dir = P().Controller.dirOf(dx, dy); }
    pc.hitDone = false;
    return playPip(u.id, { force: true, onDone: () => { st.lastEnd = g.t; if (st.queued) { st.queued = false; setTimeout(() => attack(null), 0); } } });
  }
  // a frame's events (Pip's or a family member's): the hit through the controller's own path, sounds, effects
  function fire(u, i, who, at) {
    const g = GAME, f = u.frames[i]; if (!f?.ev?.length || !g) return;
    const sfx = (n, k) => { try { g.audio?.sfx?.(n, { ...at, k }); } catch { /* none */ } };
    for (const e0 of f.ev) {
      const e = typeof e0 === "string" ? e0 : e0.ev ?? "";
      if (e === "hit") { if (who === "pip" && u.context === "combat" && g.pc.strike) { const n = g.pc.strike(u.id); if (!n) sfx("whoosh", 0.7); } else sfx("whack", 0.6); }
      else if (e === "release") sfx("whoosh", 0.8);
      else if (e === "catch") sfx("pat", 0.9);
      else if (e === "step") sfx(g.house?.inside ? "stepWood" : "stepGrass");
      else if (e === "contact") sfx("pat", 0.6);
      else if (e.startsWith("sfx:")) sfx(e.slice(4));
      else if (e.startsWith("fx:")) { try { g.renderer?.fx?.(e.slice(3), { n: 3, x: at.x, y: at.y }); } catch { /* none */ } }
    }
  }
  // every frame: idle fidgets with the thing in hand, the events of the frames that just came up (Pip's and the family's)
  function tick() {
    const g = GAME; if (!g) return; const pc = g.pc;
    // Pip: his interaction's frame changed → its events
    if (USES.has(pc.anim)) {
      const x = USES.get(pc.anim);
      if (st.last.id !== pc.anim) st.last = { id: pc.anim, fi: -1 };
      if (pc.fi !== st.last.fi) { const from = pc.fi > st.last.fi ? st.last.fi + 1 : 0; for (let i = from; i <= pc.fi; i++) fire(x.use, i, "pip", { x: pc.x, y: pc.y }); st.last.fi = pc.fi; }
    } else st.last = { id: null, fi: -1 };
    // an idle fidget comes up while he holds a thing with idle moves: now and then it's one of them instead
    const kind = heldKind(g);
    if (kind && pc.state === "fidget" && pc.stateT < 0.08 && !g.special && !USES.has(pc.anim)) {
      const L = usesFor(kind, ["idle", "play", "trick"]);
      if (L.length && Math.random() < 0.7) { const u = pick(L); playPip(u.id, { until: u.loop ? 3 + Math.random() * 3 : null }); }
    }
    // the family: an interaction as their act
    for (const n of Object.values(g.vil?.npcs ?? {})) {
      if (!USES.has(n.act)) { if (n._ixF != null) n._ixF = null; continue; }
      const x = USES.get(n.act), i = frameAt(n.act, n.actT ?? 0);
      if (n._ixA !== n.act) { n._ixA = n.act; n._ixF = -1; }
      if (i !== n._ixF) { const from = i > n._ixF ? n._ixF + 1 : 0; for (let k = from; k <= i; k++) fire(x.use, k, n.id, { x: n.x, y: n.y }); n._ixF = i; }
    }
  }
  // the dev console's "interact play <use> [pip|mom|grandpip]" and the scene steps: Pip through doSpecial, the family
  // through their act (n.act = the use's id; the puppet draws them)
  function play(id, who = "pip", game = GAME ?? root.pipGame, o = {}) {
    const x = USES.get(id); if (!x) return { ok: false, msg: `no interaction "${id}"` };
    if (who === "pip") { const okk = playPip(id, { force: true, until: o.until }); return { ok: okk, msg: okk ? `Pip plays “${x.use.name}” with the ${x.set.name ?? x.set.object} (${(total(x.use) / 1000).toFixed(2)} s)` : "Pip can't right now" }; }
    const n = game?.vil?.npcs?.[who]; if (!n) return { ok: false, msg: `nobody called "${who}" here` };
    const K = game.vil.kit; const d = x.use.loop ? (o.until ?? 0) : total(x.use) / 1000;
    if (K?.setAct) K.setAct(n, id, d); else { n.act = id; n.actT = 0; n.actDur = d; n.k = 0; }
    if (!x.use.loop && !o.keep) setTimeout(() => { if (n.act === id) { if (K?.setAct) K.setAct(n, "stand"); else n.act = "stand"; } }, total(x.use) + 40);
    return { ok: true, msg: `${who} plays “${x.use.name}” with the ${x.set.name ?? x.set.object}` };
  }
  function install(game) {
    GAME = game;
    wireCombat(); wireItems();
    // held.js's per-frame steer carries our tick (no game.js loop of our own)
    if (game.held && !game.held._ix) { const s0 = game.held.steer; game.held.steer = (it) => { try { tick(); } catch (e) { console.warn("interactions", e); } return s0?.(it); }; game.held._ix = true; }
    H = { attack, play: (id, who) => play(id, who, game), held: () => heldKind(game), tick, primary, usesFor, list };
    return H;
  }

  // ---------------------------------------------------------------------------------------------- puppets
  const outKey = (o) => (typeof o === "string" ? o : (o?.id ?? "") + ":" + JSON.stringify(o ?? {}).length);
  const whoPlaying = (id) => { const g = GAME ?? root.pipGame; if (!g) return null; if (id === "pip") return USES.has(g.pc?.anim) ? g.pc.anim : null; const n = g.vil?.npcs?.[id]; return n && USES.has(n.act) ? n.act : null; };
  const hides = (id) => Boolean(whoPlaying(id)) && !(GAME ?? root.pipGame)?.pc?.inside;
  function picFor(useId, i, who, dir, style, outfit) {
    const x = USES.get(useId), u = x.use, f = u.frames[Math.max(0, Math.min(u.frames.length - 1, i))], prof = profile(x.set.object, x.set.bind);
    return compose({ outfit, pose: f.p, dir, cell: f.o, prof, style, key: [useId, i, who, outKey(outfit)].join("|") });
  }
  // the renderers' hook (both styles): one entity per character playing an interaction, sorted with everything by its feet
  function ents(o) {
    const g = GAME ?? root.pipGame; if (!g || g.pc?.inside) return;
    const style = o.style === "2d" ? "2d" : "3d", Kz = style === "2d" ? K2 : 1, R = o.R ?? Math.round, G = GS();
    const one = (who, useId, x, y, z, dir, i, outfit) => {
      o.ents.push({ y, d: () => {
        let pic; try { pic = picFor(useId, i, who, dir, style, outfit); } catch (e) { console.warn("interaction picture", e); return; }
        const c = o.ctx, X = o.sx(x), Yg = o.sy(y), lift = R(z * Kz);
        c.save(); c.globalAlpha = Math.max(0.12, 0.3 - z * 0.004); c.fillStyle = "#000"; c.beginPath(); c.ellipse(X, Yg, Math.max(2, 7 * Kz - z * 0.03), Math.max(1, 2.6 * Kz), 0, 0, Math.PI * 2); c.fill(); c.restore();
        c.drawImage(pic.c, X - pic.ax, Yg - lift - pic.ay);
      } });
    };
    const pc = g.pc;
    if (USES.has(pc.anim)) one("pip", pc.anim, pc.x, pc.y, (pc.z ?? 0) + (pc.ground ?? 0), pc.dir ?? "S", pc.fi ?? 0, G.outfitOf("pip", g));
    for (const n of Object.values(g.vil?.npcs ?? {})) if (n.visible && USES.has(n.act)) one(n.id, n.act, n.x, n.y, n.z ?? 0, n.look ?? n.dir ?? "S", frameAt(n.act, n.actT ?? 0), G.outfitOf(n.id, g));
  }
  function list() { const out = []; for (const b of REG.values()) for (const u of b.uses) out.push({ id: u.id, set: b.id, object: b.object, name: u.name, context: u.context, frames: u.frames.length, ms: total(u), loop: Boolean(u.loop), who: b.who }); return out; }

  V.Interactions = {
    D8, VIEW4, CONTEXTS, AT, K2, CP, SP, toWorld, screen, depth, profile, geo, cellOf, solveFrame, solveUse, slip, groundFix, objPicture, compose, discView,
    register, frameAt, usesFor, setFor, list, get: (id) => REG.get(id) ?? null, use: (id) => USES.get(id) ?? null, has: (id) => USES.has(id), dur: (id) => (USES.has(id) ? total(USES.get(id).use) / 1000 : null),
    install, primary, attack: (aim) => attack(aim), play, hides, ents, combatOf, picFor,
    clear: () => { OPIC.clear(); COMP.clear(); PROF.clear(); },
  };
})(typeof window !== "undefined" ? window : globalThis);
