// Pip's animations: every move as a list of frames (a pose and how long it shows), with in-betweens between the key
// poses (eased), secondary motion (hair, the tunic's hem, the belt and bandana ends lag a frame behind the body), and a
// little squash and stretch. Poses are partial (Pip.Rig.pose fills the rest).
//
//   Pip.Anims.get(name) → { loop, frames: [{ p, d, ev? }], face?: "S" (always shown facing the camera), group, label }
//   Pip.Anims.list()    every name, in the order of the contact sheet
//   Pip.Anims.mix(a, b, t)  a pose between two poses
// Hands are [out, up, forward] from the shoulder (out: away from the body); feet are [out, up, forward] from under the hip.
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  const TAU = Math.PI * 2;
  const ease = { lin: (t) => t, in: (t) => t * t, out: (t) => 1 - (1 - t) * (1 - t), io: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)), back: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };

  // ---- mixing poses (numbers blend, words come from the nearer one)
  function mixV(a, b, t) {
    if (Array.isArray(a) || Array.isArray(b)) { const A = a ?? b, B = b ?? a; return A.map((v, i) => (typeof v === "number" ? v + ((B[i] ?? v) - v) * t : v)); }
    if (typeof a === "number" || typeof b === "number") { const A = a ?? 0, B = b ?? 0; return A + (B - A) * t; }
    if (a && typeof a === "object" || b && typeof b === "object") { const o = {}; for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) o[k] = mixV(a?.[k], b?.[k], t); return o; }
    return t < 0.5 ? (a ?? b) : (b ?? a);
  }
  const DEF = () => Pip.Rig.pose({});
  const full = (p) => Pip.Rig.pose(p);
  function mix(a, b, t) { return mixV(full(a), full(b), t); }
  const over = (base, o) => { const b = full(base), r = { ...b, ...o }; for (const k of ["armL", "armR", "legL", "legR"]) if (o[k]) r[k] = { ...b[k], ...o[k] }; return r; };
  // frames between key poses: seq([[pose, dur], ...], inbetweens) — each pair gets n eased in-betweens
  function tween(keys) {
    const out = [];
    for (let i = 0; i < keys.length; i++) {
      const [p, d, ev, n = 0, e = "io"] = keys[i];
      out.push({ p: full(p), d, ev });
      const nx = keys[i + 1];
      if (nx && n) for (let k = 1; k <= n; k++) out.push({ p: mix(p, nx[0], ease[e](k / (n + 1))), d: Math.round(d * 0.8) });
    }
    return out;
  }
  // secondary motion: hair / hem / tail follow the head's travel from the frame before (overlap and follow-through)
  function follow(frames, k = 1, loop = false) {
    const head = (p) => [p.x + Math.sin(p.lean) * 9, p.y * p.sy + Math.cos(p.lean) * 9, Math.sin(p.lean) * 6];
    return frames.map((f, i) => {
      const prev = frames[i - 1] ?? (loop ? frames[frames.length - 1] : f);
      const a = head(prev.p), b = head(f.p), v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const p = { ...f.p };
      p.hair = [(p.hair?.[0] ?? 0) - v[0] * 0.5 * k, (p.hair?.[1] ?? 0) - v[1] * 0.45 * k, (p.hair?.[2] ?? 0) - v[2] * 0.5 * k];
      p.hem = [(p.hem?.[0] ?? 0) - v[0] * 0.5 * k, (p.hem?.[1] ?? 0) - v[2] * 0.6 * k];
      p.tail = [(p.tail?.[0] ?? 0) - v[0] * 0.6 * k, (p.tail?.[1] ?? 0) - v[1] * 0.5 * k, (p.tail?.[2] ?? 0) - v[2] * 0.6 * k];
      return { ...f, p };
    });
  }

  // ---------------------------------------------------------------------------------------------- stances
  // the default stance: weight on its right leg, a little lean, right hand on the hip (a bit of attitude)
  const STAND = { x: 0.5, side: -0.04, lean: 0.03, head: [0.02, 0.05, 0.06], legL: { foot: [0.7, 0, 1.3] }, legR: { foot: [0.1, 0, -0.3] },
    armR: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, armL: { hand: [1.9, -8.1, 0.9] }, face: "smirk" };
  const GUARD = { lean: 0.08, legL: { foot: [0.4, 0, 2.2] }, legR: { foot: [0.5, 0, -2.2] }, armL: { hand: [-0.6, -3.6, 4.4], fist: 1 }, armR: { hand: [-0.4, -4.4, 3.0], fist: 1 }, face: "grit", y: -0.6 };
  const CARRY = { armL: { hand: [-2.3, -4.6, 4.6], fist: 1 }, armR: { hand: [-2.3, -4.6, 4.6], fist: 1 } };

  // ---------------------------------------------------------------------------------------------- cycles
  function walkPose(ph, o = {}) {
    const st = o.stride ?? 3.1, lift = o.lift ?? 2.0;
    const leg = (q) => { q = ((q % 1) + 1) % 1; if (q < 0.5) { const s = q / 0.5; return { foot: [0.15, 0, st - 2 * st * s], toe: 0 }; } const s = (q - 0.5) / 0.5; return { foot: [0.15, Math.sin(s * Math.PI) * lift, -st + 2 * st * ease.io(s)], toe: -0.25 * Math.sin(s * Math.PI) }; };
    const L = leg(ph), R = leg(ph + 0.5);
    const bob = -0.75 * Math.cos(TAU * ph) ** 2;
    const sw = Math.sin(TAU * ph);
    return { y: bob, lean: 0.06, twist: -0.07 * sw, legL: L, legR: R,
      armL: { hand: [1.8, -8.0 + Math.abs(sw) * 0.4, 0.4 - 2.6 * sw] }, armR: { hand: [1.8, -8.0 + Math.abs(sw) * 0.4, 0.4 + 2.6 * sw] },
      head: [0.02, 0.06 * sw, 0], face: "smirk", ...o.extra };
  }
  function runPose(ph, o = {}) {
    const leg = (q) => {
      q = ((q % 1) + 1) % 1;
      if (q < 0.36) { const s = q / 0.36; return { foot: [0.1, 0, 3.6 - 8 * s], toe: 0.1 }; }
      const s = (q - 0.36) / 0.64;   // swing: kick back and up, knee drives forward, reach out
      return { foot: [0.1, 4.6 * Math.sin(s * Math.PI) ** 0.8, -4.4 + 8 * ease.io(s) - 1.2 * Math.sin(s * Math.PI)], toe: -0.4 * Math.sin(s * Math.PI) };
    };
    const L = leg(ph), R = leg(ph + 0.5);
    const air = Math.sin(TAU * 2 * (ph - 0.2));
    const sw = Math.sin(TAU * ph);
    return { y: -1.0 + 1.3 * Math.max(0, air), lean: 0.3, twist: -0.12 * sw, legL: L, legR: R,
      armL: { hand: [1.0, -4.6 + 1.2 * sw, 1.2 - 3.6 * sw], fist: 1, elbow: 0.2 }, armR: { hand: [1.0, -4.6 - 1.2 * sw, 1.2 + 3.6 * sw], fist: 1, elbow: 0.2 },
      head: [-0.12, 0.05 * sw, 0], hair: [0, 0.4, -1.3], hem: [0, -1.1], tail: [0, 0.4, -1.8], face: "smirk", ...o.extra };
  }
  const cycle = (n, fn, d) => follow(Array.from({ length: n }, (_, i) => ({ p: full(fn(i / n)), d })), 1, true);

  // ---------------------------------------------------------------------------------------------- the library
  const A = {};
  const S = "S";
  const def = (name, group, label, o) => { A[name] = { name, group, label, loop: false, ...o }; };

  // ---- moving
  def("idle", "Moving", "Idle · breathing", { loop: true, frames: follow(Array.from({ length: 6 }, (_, i) => {
    const b = Math.sin(TAU * i / 6);
    return { p: over(STAND, { y: -0.25 + 0.25 * b, sy: 1 + 0.012 * b, armL: { hand: [1.9, -8.1 + 0.3 * b, 0.9] }, armR: { hand: [2.7, -6.4 + 0.3 * b, -0.7], elbow: 0.9 }, head: [0.02 - 0.03 * b, 0.05, 0.06] }), d: [260, 200, 260, 260, 200, 260][i] };
  }), 0.6, true) });
  def("walk", "Moving", "Walk", { loop: true, frames: cycle(8, (ph) => walkPose(ph), 105), steps: [0, 4] });
  def("run", "Moving", "Run (double-tap)", { loop: true, frames: cycle(8, (ph) => runPose(ph), 68), steps: [1, 5] });
  // the dash (locked for now: an ability for later): wind-up, the stretch with a smear, the skid to a stop
  def("dash", "Moving", "Dash (locked: later)", { frames: follow(tween([
    [over(STAND, { y: -2, lean: -0.15, armL: { hand: [1.5, -6, -3] }, armR: { hand: [1.5, -6, -3] }, legL: { foot: [0.4, 0, 1.2] }, legR: { foot: [0.4, 0, -1.2] }, face: "grit" }), 70, null, 0],
    [{ y: -0.5, sx: 1.08, sy: 0.93, lean: 0.55, legL: { foot: [0.2, 1.5, 3] }, legR: { foot: [0.2, 2.5, -5], toe: 0.5 }, armL: { hand: [1, -5, -4], fist: 1 }, armR: { hand: [1, -5, -4.5], fist: 1 }, face: "grit", hair: [0, 0, -2.5], tail: [0, 0, -2.5] }, 60, "dash", 1],
    [{ y: -1.2, lean: 0.5, legL: { foot: [0.2, 0.5, 3] }, legR: { foot: [0.2, 1.5, -4.5] }, armL: { hand: [1, -5, -4], fist: 1 }, armR: { hand: [1, -5, -4.5], fist: 1 }, face: "grit", hair: [0, 0, -2], tail: [0, 0, -2] }, 70, null, 0],
    [{ y: -2.2, lean: -0.3, legL: { foot: [0.3, 0, 4.5], toe: -0.5 }, legR: { foot: [0.3, 0, -2] }, armL: { hand: [3, -3, 3] }, armR: { hand: [3, -3, 2.5] }, face: "o", hair: [0, 0, 1.5], tail: [0, 0, 1.5] }, 90, "skid", 1],
    [over(STAND, {}), 110],
  ])) });
  // the jump, in three parts: the take-off, the air (rise, apex hang, fall: chosen by speed), the landing
  const SQUAT = { y: -2.6, lean: 0.18, sy: 0.96, legL: { foot: [0.5, 0, 0.8] }, legR: { foot: [0.5, 0, -0.6] }, armL: { hand: [1.6, -7, -3] }, armR: { hand: [1.6, -7, -3] }, face: "grit", head: [0.1, 0, 0] };
  def("jumpStart", "Jumping", "Jump · take-off", { frames: follow(tween([
    [over(STAND, { y: -0.6 }), 40, null, 0],
    [SQUAT, 60, null, 0],
    [{ y: 0.8, sx: 0.94, sy: 1.08, lean: 0, legL: { foot: [0.2, -0.6, 0.6], toe: 0.6 }, legR: { foot: [0.2, -0.6, -0.4], toe: 0.6 }, armL: { hand: [1.4, 4.0, 2.2] }, armR: { hand: [1.4, 4.0, 2.2] }, face: "excited", hair: [0, -1.2, 0] }, 60, "jump"],
  ])) });
  def("air", "Jumping", "Jump · rise, hang, fall", { frames: follow(tween([
    [{ y: 0.4, sy: 1.04, legL: { foot: [0.2, 3.6, 2.0] }, legR: { foot: [0.2, 1.4, -1.6], toe: 0.4 }, armL: { hand: [2.2, 2.4, 1.5] }, armR: { hand: [2.2, 2.4, 1.5] }, face: "excited", hair: [0, -0.8, 0] }, 90, null, 0],
    [{ y: 0.6, legL: { foot: [0.4, 3.8, 1.6] }, legR: { foot: [0.4, 3.0, -0.4] }, armL: { hand: [4.2, -2.2, 1.2] }, armR: { hand: [4.2, -2.2, 1.2] }, face: "happy", hair: [0, 0.6, 0] }, 90, null, 0],
    [{ y: 0.2, legL: { foot: [0.3, 1.0, 1.2] }, legR: { foot: [0.3, 1.6, -1.0] }, armL: { hand: [3.4, 1.6, 0.4] }, armR: { hand: [3.4, 1.6, 0.4] }, face: "o", hair: [0, 1.6, 0], hem: [0, 0], tail: [0, 1.4, 0] }, 90],
  ]), 0.5) });
  def("land", "Jumping", "Jump · land", { frames: follow(tween([
    [{ y: -3.0, sx: 1.08, sy: 0.88, lean: 0.2, legL: { foot: [0.8, 0, 1.0] }, legR: { foot: [0.8, 0, -0.8] }, armL: { hand: [3.4, -6, 1.5] }, armR: { hand: [3.4, -6, 1.5] }, face: "oof", hair: [0, -1.3, 0], tail: [0, -1, 0] }, 70, "land", 0],
    [{ y: -1.8, sy: 0.96, lean: 0.12, legL: { foot: [0.6, 0, 1.0] }, legR: { foot: [0.6, 0, -0.7] }, armL: { hand: [2.4, -7.2, 1] }, armR: { hand: [2.4, -7.2, 1] }, face: "smirk" }, 70, null, 0],
    [over(STAND, { y: -0.5 }), 70],
  ])) });

  // ---- ground attacks, standing (planted: no step)
  const jabKeys = (legs = {}) => [
    [over(GUARD, { twist: -0.12, armL: { hand: [-0.4, -3.4, 2.4], fist: 1 }, ...legs }), 50, null, 0],
    [over(GUARD, { twist: 0.3, lean: 0.12, armL: { hand: [-1.2, 0.2, 8.8], fist: 1 }, face: "shout", smearArm: "L", ...legs }), 40, "active", 0],
    [over(GUARD, { twist: 0.3, lean: 0.12, armL: { hand: [-1.2, 0.2, 8.8], fist: 1 }, face: "shout", ...legs }), 70, null, 0],
    [over(GUARD, { twist: 0.15, armL: { hand: [-0.8, -1.4, 6.4], fist: 1 }, ...legs }), 60, null, 0],
    [over(GUARD, legs), 80],
  ];
  const crossKeys = (legs = {}) => [
    [over(GUARD, { twist: 0.14, armR: { hand: [-0.2, -4.2, 1.6], fist: 1 }, ...legs }), 50, null, 0],
    [over(GUARD, { twist: -0.42, lean: 0.16, armR: { hand: [-2.4, 0.4, 9.0], fist: 1 }, armL: { hand: [0.2, -4.6, 2.2], fist: 1 }, face: "shout", smearArm: "R", ...legs }), 45, "active", 0],
    [over(GUARD, { twist: -0.42, lean: 0.16, armR: { hand: [-2.4, 0.4, 9.0], fist: 1 }, armL: { hand: [0.2, -4.6, 2.2], fist: 1 }, face: "shout", ...legs }), 80, null, 0],
    [over(GUARD, { twist: -0.2, armR: { hand: [-1.4, -1.8, 6.2], fist: 1 }, ...legs }), 60, null, 0],
    [over(GUARD, legs), 90],
  ];
  def("jab", "Ground combo", "Punch 1 · jab (standing)", { frames: follow(smears(tween(jabKeys()))) });
  def("cross", "Ground combo", "Punch 2 · cross (standing)", { frames: follow(smears(tween(crossKeys()))) });
  def("kick", "Ground combo", "Kick · finisher (standing)", { frames: follow(smears(tween([
    [over(GUARD, { lean: -0.05, legR: { foot: [0.2, 4.4, 2.4], toe: 0.2 }, armL: { hand: [1.0, -4, 3], fist: 1 }, armR: { hand: [1.6, -5, -1], fist: 1 } }), 70, null, 0],
    [over(GUARD, { lean: -0.26, y: 0.3, legR: { foot: [0, 8.2, 10.2], toe: 0.7 }, legL: { foot: [0.3, 0, -0.6] }, armL: { hand: [1.2, -3, 2], fist: 1 }, armR: { hand: [2.6, -4, -2.8], fist: 1 }, hemLift: 1, face: "shout", smearLeg: "R" }), 50, "active", 0],
    [over(GUARD, { lean: -0.28, y: 0.3, legR: { foot: [0, 8.4, 10.3], toe: 0.7 }, legL: { foot: [0.3, 0, -0.6] }, armL: { hand: [1.2, -3, 2], fist: 1 }, armR: { hand: [2.6, -4, -2.8], fist: 1 }, hemLift: 1, face: "shout" }), 100, null, 0],
    [over(GUARD, { lean: -0.12, legR: { foot: [0.2, 4.2, 2.6], toe: 0.3 }, hemLift: 0.4 }), 70, null, 0],
    [over(GUARD, { y: -1.2 }), 90, "plant", 0],
    [over(STAND, {}), 90],
  ]))) });
  // ---- attacks while walking: the jab and cross on top of the walking legs (it keeps moving; the kick plants)
  const walkLegs = (ph) => { const w = walkPose(ph); return { legL: w.legL, legR: w.legR, y: w.y }; };
  def("wjab", "Ground combo", "Walking jab", { frames: follow(smears(jabKeys().map(([p, d, ev], i) => ({ p: full(over(p, walkLegs(i / 8))), d, ev })))), steps: [0, 4] });
  def("wcross", "Ground combo", "Walking cross", { frames: follow(smears(crossKeys().map(([p, d, ev], i) => ({ p: full(over(p, walkLegs(0.5 + i / 8))), d, ev })))), steps: [0] });
  // ---- the running attack: a rush uppercut, the one ground attack that carries momentum
  def("runAtk", "Ground combo", "Running uppercut (run + attack)", { frames: follow(smears(tween([
    [{ y: -2.2, lean: 0.4, legL: { foot: [0.3, 0.4, 3.2] }, legR: { foot: [0.3, 0, -3.4] }, armR: { hand: [0.8, -8.4, 0.6], fist: 1 }, armL: { hand: [1.2, -4, 3], fist: 1 }, face: "grit", hair: [0, 0, -1.6] }, 60, null, 0],
    [{ y: 0.4, sy: 1.06, sx: 0.96, lean: 0.0, twist: -0.3, legL: { foot: [0.3, 0.8, 2.4] }, legR: { foot: [0.3, 0, -2.6], toe: 0.6 }, armR: { hand: [-1.2, 4.6, 4.0], fist: 1 }, armL: { hand: [1.6, -5, -1], fist: 1 }, face: "shout", smearArm: "R" }, 50, "active", 0],
    [{ y: 0.8, sy: 1.06, sx: 0.96, lean: -0.1, twist: -0.32, legL: { foot: [0.3, 1.2, 2.0] }, legR: { foot: [0.3, 0, -2.4], toe: 0.6 }, armR: { hand: [-1.0, 7.4, 2.2], fist: 1 }, armL: { hand: [1.6, -5, -1.4], fist: 1 }, face: "shout" }, 100, null, 0],
    [{ y: -0.6, lean: 0.06, twist: -0.1, legL: { foot: [0.3, 0, 1.6] }, legR: { foot: [0.3, 0, -1.6] }, armR: { hand: [0.6, -2, 3], fist: 1 }, armL: { hand: [1.4, -6, 1] }, face: "grit" }, 80, null, 1],
    [over(STAND, {}), 100],
  ]))) });
  // ---- too tired to swing: a floppy little "huff"
  def("huff", "Moods & rest", "Too tired: huff", { frames: follow(tween([
    [over(STAND, { y: -1, lean: 0.2, face: "tired" }), 90, null, 1],
    [{ y: -1.4, lean: 0.3, armL: { hand: [0.2, -5.2, 5.0] }, armR: { hand: [1.6, -8.6, 0.4] }, face: "tired", head: [0.25, 0, 0.1] }, 140, "huff", 1],
    [{ y: -1.8, lean: 0.35, armL: { hand: [1.0, -7.6, 2.0] }, armR: { hand: [1.6, -8.6, 0.4] }, face: "tired", head: [0.3, 0, 0.1] }, 160],
  ])) });

  // ---- air attacks
  const TUCK = { legL: { foot: [0.3, 3.4, 1.6] }, legR: { foot: [0.3, 2.6, -0.8] } };
  def("airPunch", "Air combos", "Air punch", { frames: follow(smears(tween([
    [{ ...TUCK, twist: -0.15, armL: { hand: [-0.4, -2.6, 2.4], fist: 1 }, armR: { hand: [2.5, -3, 0], fist: 1 }, face: "grit" }, 45, null, 0],
    [{ ...TUCK, twist: 0.3, lean: 0.15, armL: { hand: [-1.0, -0.6, 8.6], fist: 1 }, armR: { hand: [2.5, -4, -1], fist: 1 }, face: "shout", smearArm: "L" }, 40, "active", 0],
    [{ ...TUCK, twist: 0.3, lean: 0.15, armL: { hand: [-1.0, -0.6, 8.6], fist: 1 }, armR: { hand: [2.5, -4, -1], fist: 1 }, face: "shout" }, 80, null, 1],
    [{ ...TUCK, armL: { hand: [1.6, -4, 2], fist: 1 }, armR: { hand: [2.5, -3, 0], fist: 1 }, face: "grit" }, 70],
  ]))) });
  def("airKick", "Air combos", "Air kick", { frames: follow(smears(tween([
    [{ legL: { foot: [0.3, 3.6, 0.6] }, legR: { foot: [0.3, 4.6, 2.2] }, armL: { hand: [2, -2, -1], fist: 1 }, armR: { hand: [2, -2, -1], fist: 1 }, lean: 0.05, face: "grit" }, 50, null, 0],
    [{ legL: { foot: [0.3, 3.8, -0.4] }, legR: { foot: [0, 6.2, 10.0], toe: 0.7 }, armL: { hand: [3, -1, -2.6], fist: 1 }, armR: { hand: [3, -1, -2.6], fist: 1 }, lean: -0.25, hemLift: 1, face: "shout", smearLeg: "R" }, 45, "active", 0],
    [{ legL: { foot: [0.3, 3.8, -0.4] }, legR: { foot: [0, 6.3, 10.1], toe: 0.7 }, armL: { hand: [3, -1, -2.6], fist: 1 }, armR: { hand: [3, -1, -2.6], fist: 1 }, lean: -0.25, hemLift: 1, face: "shout" }, 90, null, 1],
    [{ ...TUCK, armL: { hand: [2.4, -3, 0] }, armR: { hand: [2.4, -3, 0] }, face: "grit" }, 70],
  ]))) });
  def("dive", "Air combos", "Dive kick (air ×3)", { loop: true, frames: follow(smears([0, 1].map((i) => ({ p: full({ lean: 0.45, y: 1, legL: { foot: [0.3, 4.2, -1.4] }, legR: { foot: [0, -2.4 - i * 0.4, 9.4], toe: 0.8 }, armL: { hand: [2.6, 1.2 + i, -3.4], fist: 1 }, armR: { hand: [2.6, 0.6 + i, -3.6], fist: 1 }, face: "shout", hemLift: 0.8, hair: [0, 1.4, -1.4], smearLeg: "R" }), d: 60 }))), 1, true) });
  def("flyKick", "Air combos", "Flying kick (run + jump + attack)", { frames: follow(smears(tween([
    [{ lean: -0.1, legL: { foot: [0.3, 3.4, 1.0] }, legR: { foot: [0.3, 4.8, 2.0] }, armL: { hand: [2, -2, -2], fist: 1 }, armR: { hand: [2, -2, -2], fist: 1 }, face: "grit" }, 60, null, 0],
    [{ lean: -0.55, sx: 1.06, legL: { foot: [0.3, 4.6, -1.8] }, legR: { foot: [0, 6.4, 10.6], toe: 0.8 }, armL: { hand: [2.4, 0, -4], fist: 1 }, armR: { hand: [3.4, 1, -3], fist: 1 }, hemLift: 1, face: "shout", hair: [0, 0.6, -2], tail: [0, 0, -2], smearLeg: "R" }, 60, "active", 0],
    [{ lean: -0.55, legL: { foot: [0.3, 4.6, -1.8] }, legR: { foot: [0, 6.5, 10.7], toe: 0.8 }, armL: { hand: [2.4, 0, -4], fist: 1 }, armR: { hand: [3.4, 1, -3], fist: 1 }, hemLift: 1, face: "shout", hair: [0, 0.6, -2], tail: [0, 0, -2] }, 90, null, 0],
    [{ lean: -0.5, y: -0.3, legL: { foot: [0.3, 4.4, -1.6] }, legR: { foot: [0, 6.2, 10.4], toe: 0.8 }, armL: { hand: [2.4, 0, -4], fist: 1 }, armR: { hand: [3.4, 1, -3], fist: 1 }, hemLift: 1, face: "shout", hair: [0, 0.8, -1.6] }, 90],
  ]))) });

  // ---- the wooden club (tier 1). Heavy: wind-ups pause, swings smear, follow-throughs carry on, recoveries are slower.
  // The club's direction is [out, up, forward] from the right hand; the poses keep it beside or in front of him (never
  // hidden behind his head when he faces the camera), and the rig draws his fist over the grip.
  const W = (dir, at = "hand") => ({ kind: "club", at, dir });
  const CLUB_REST = { hand: [1.5, -7.2, 1.3], fist: 1 }, CLUB_REST_DIR = [0.38, -1, 0.42];             // resting, head on the ground by his foot
  const CLUB_CARRY_DIR = [0.85, -0.42, 0.45];                                                          // carried: out, down and a bit forward
  const CREADY = { lean: 0.08, y: -0.8, legL: { foot: [0.6, 0, 2.2] }, legR: { foot: [0.7, 0, -1.8] }, armL: { hand: [0.6, -5.4, 3.0], fist: 1 }, armR: { hand: [0.6, -3.6, 3.4], fist: 1 }, weapon: W([0.35, 0.45, 1]), face: "grit" };
  def("c_idle", "Wooden club", "Idle with the club", { loop: true, frames: follow(Array.from({ length: 6 }, (_, i) => {
    const b = Math.sin(TAU * i / 6);
    return { p: full(over(STAND, { y: -0.25 + 0.25 * b, sy: 1 + 0.012 * b, armR: { ...CLUB_REST, hand: [1.5, -7.2 + 0.25 * b, 1.3] }, weapon: W(CLUB_REST_DIR), armL: { hand: [1.9, -8.1 + 0.3 * b, 0.9] }, head: [0.02 - 0.03 * b, 0.05, 0.06] })), d: [260, 200, 260, 260, 200, 260][i] };
  }), 0.6, true) });
  // club idles (fidgets): shoulder rest, lean on it, twirl and catch (and a fumble), inspect and blow the dust off, a practice swing, palm taps
  const SHOULDER = (k = 0) => over(STAND, { armR: { hand: [-0.2, 0.4 + k * 0.3, 3.2], fist: 1, elbow: 0.2 }, weapon: W([0.62, 0.92, 0.38]), head: [0, 0.12, 0.08], face: "smirk" });
  def("c_shoulder", "Club idles", "Rest it on the shoulder", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR) }), 80, null, 2, "out"],
    [SHOULDER(0), 500, "tap", 0], [SHOULDER(1), 300, null, 1], [SHOULDER(0), 700, null, 2, "in"],
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR) }), 120],
  ])) });
  const LEAN = (k = 0) => ({ y: -0.6 - k * 0.3, lean: 0.14 + k * 0.03, side: -0.06, legL: { foot: [0.9, 0, 0.9] }, legR: { foot: [0.2, 0, -0.4] }, armR: { hand: [-2.6, -5.4, 4.4], fist: 1 }, armL: { hand: [-2.2, -4.6, 4.6], fist: 1 }, weapon: W([-0.12, -1, 0.18]), head: [0.06, 0.15, 0.1], face: k ? "smile" : "smirk", eyes: k === 2 ? "blink" : null });
  def("c_lean", "Club idles", "Lean on the club", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR) }), 80, null, 2, "out"],
    [LEAN(0), 600, "plant", 1], [LEAN(1), 600, null, 1], [LEAN(2), 300, null, 1], [LEAN(1), 500, null, 2, "in"],
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR) }), 120],
  ])) });
  const TWIRL = (a, o = {}) => over(STAND, { armR: { hand: [-0.8, -3.0, 4.6], fist: 1 }, weapon: W([Math.sin(a), Math.cos(a), 0.45]), face: "smirk", eyes: "look", look: [0.2, -0.4], ...o });
  const twirlKeys = (fumble) => [
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR) }), 80, null, 1],
    ...Array.from({ length: 8 }, (_, i) => [TWIRL(i * TAU / 8 + 0.3), 70, i === 0 ? "swish" : null, 0]),
    ...(fumble ? [
      [TWIRL(2.6, { face: "o", armR: { hand: [0.4, -4.4, 5.2], fist: 0 }, armL: { hand: [-1.4, -4.2, 5.0] } }), 120, "fumble", 0],
      [over(STAND, { armR: { hand: [0.8, -6.4, 4.6] }, armL: { hand: [-0.8, -6.2, 4.6] }, weapon: W([0.5, -1, 0.3]), face: "oof", y: -1.2, lean: 0.3 }), 220, null, 1],
      [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR), face: "smile", blush: true }), 300, "phew"],
    ] : [
      [TWIRL(0.2, { face: "smile" }), 110, "catch", 1],
      [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR), face: "smile" }), 200],
    ]),
  ];
  def("c_twirl", "Club idles", "Twirl and catch", { face: S, fidget: true, frames: follow(tween(twirlKeys(false))) });
  def("c_fumble", "Club idles", "Twirl… and fumble", { face: S, fidget: true, frames: follow(tween(twirlKeys(true))) });
  const INSPECT = (k) => over(STAND, { armR: { hand: [-1.4, 1.6 + k * 0.4, 4.8], fist: 1 }, weapon: W([-0.7, 0.75, 0.32]), head: [-0.12, -0.12 - k * 0.05, -0.06], face: k === 2 ? "o" : "think", eyes: "up", mouth: k === 2 ? "pout" : null, look: [-0.6, -0.6] });
  def("c_inspect", "Club idles", "Inspect it, blow off the dust", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR) }), 80, null, 2, "out"],
    [INSPECT(0), 500, null, 1], [INSPECT(1), 400, null, 0], [INSPECT(2), 260, "blow", 0], [INSPECT(1), 300, null, 1],
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR), face: "smile" }), 160],
  ])) });
  const TAP = (k) => over(STAND, { armR: { hand: [-1.0, -3.8, 4.2], fist: 1 }, armL: { hand: [-1.2, -2.8 + k * 0.6, 5.2], fist: 0 }, weapon: W([-0.92, 0.18 + k * 0.25, 0.36]), face: "smirk", head: [0.08, -0.15, 0] });
  def("c_tap", "Club idles", "Palm taps", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR) }), 80, null, 2, "out"],
    ...[0, 1, 0, 1, 0, 1].map((k) => [TAP(k), k ? 140 : 110, k ? null : "tap", 0]),
    [over(STAND, { armR: CLUB_REST, weapon: W(CLUB_REST_DIR), face: "smirk" }), 160],
  ])) });

  // the attacks (each a little slower and heavier than a punch)
  const swingKeys = (slow = 1) => [
    [over(CREADY, { twist: -0.52, y: -1.0, armR: { hand: [2.4, 1.4, -1.0], fist: 1, elbow: 0.4 }, armL: { hand: [-0.2, -4.6, 3.4], fist: 1 }, weapon: W([0.55, 0.6, -0.8]) }), 140 * slow, "windup", 1, "out"],
    [over(CREADY, { twist: 0.42, lean: 0.2, armR: { hand: [-0.6, -1.6, 7.0], fist: 1 }, weapon: W([-0.92, 0.05, 0.5]), face: "shout", smearArm: "R" }), 45, "active", 0],
    [over(CREADY, { twist: 0.62, lean: 0.22, y: -1.1, armR: { hand: [-3.4, -3.2, 4.4], fist: 1 }, weapon: W([-0.8, -0.35, -0.45]), face: "shout" }), 100, null, 0],
    [over(CREADY, { twist: 0.55, lean: 0.2, y: -1.2, armR: { hand: [-3.6, -3.6, 4.0], fist: 1 }, weapon: W([-0.7, -0.5, -0.5]) }), 90 * slow, null, 1],
    [CREADY, 150 * slow],
  ];
  const backKeys = (slow = 1) => [
    [over(CREADY, { twist: 0.55, y: -1.0, armR: { hand: [-3.2, -1.6, 4.2], fist: 1 }, weapon: W([-1, 0.35, -0.15]) }), 130 * slow, "windup", 1, "out"],
    [over(CREADY, { twist: -0.4, lean: 0.18, armR: { hand: [1.8, -1.8, 6.6], fist: 1 }, weapon: W([1, 0.05, 0.5]), face: "shout", smearArm: "R" }), 45, "active", 0],
    [over(CREADY, { twist: -0.6, lean: 0.2, y: -1.1, armR: { hand: [3.2, -3.0, 3.4], fist: 1 }, weapon: W([0.75, -0.35, -0.55]), face: "shout" }), 100, null, 0],
    [over(CREADY, { twist: -0.5, y: -1.2, armR: { hand: [3.0, -3.4, 3.0], fist: 1 }, weapon: W([0.65, -0.5, -0.5]) }), 90 * slow, null, 1],
    [CREADY, 150 * slow],
  ];
  const TWO = (hand, o = {}) => ({ armR: { hand, fist: 1 }, armL: { hand: [hand[0] + 0.3, hand[1] - 0.6, hand[2] + 0.3], fist: 1 }, ...o });
  def("c_swing", "Wooden club", "Club sideswing (standing)", { frames: follow(smears(tween(swingKeys()))) });
  def("c_back", "Wooden club", "Club backswing (standing)", { frames: follow(smears(tween(backKeys()))) });
  def("c_smash", "Wooden club", "Two-handed overhead slam · finisher", { frames: follow(smears(tween([
    [over(CREADY, { ...TWO([-2.2, 3.4, 2.4]), weapon: W([0.7, 0.75, -0.1]), y: -1.4, sy: 0.97 }), 90, "windup", 1, "out"],
    [over(CREADY, { ...TWO([-1.6, 7.2, 0.6]), weapon: W([0.88, 0.5, -0.3]), lean: -0.18, y: 0.4, sy: 1.04, head: [-0.2, 0, 0], face: "grit", hair: [0, 0.6, 0] }), 220, null, 0],   // the pause at the top
    [over(CREADY, { ...TWO([-4.3, -2.8, 7.0]), weapon: W([0, -1, 0.42]), lean: 0.36, y: -1.8, sy: 0.94, sx: 1.04, face: "shout", smearArm: "R" }), 45, "active", 0],
    [over(CREADY, { ...TWO([-4.3, -3.6, 6.8]), weapon: W([0, -1, 0.36]), lean: 0.4, y: -2.2, sy: 0.93, sx: 1.05, face: "shout", hair: [0, -1.2, 0.6] }), 170, "thud", 0],
    [over(CREADY, { ...TWO([-4.0, -3.0, 6.0]), weapon: W([0, -1, 0.55]), lean: 0.3, y: -1.6 }), 140, null, 1],
    [over(CREADY, { armR: { hand: [0.6, -4.4, 3.6], fist: 1 }, weapon: W([0.3, -0.2, 1]), face: "smirk" }), 160, null, 1],
    [CREADY, 160],
  ]))) });
  def("wc_swing", "Wooden club", "Walking swing", { steps: [0, 4], frames: follow(smears(swingKeys(0.8).map(([p, d, ev], i) => ({ p: full(over(p, walkLegs(i / 8))), d, ev })))) });
  def("wc_back", "Wooden club", "Walking backswing", { steps: [0], frames: follow(smears(backKeys(0.8).map(([p, d, ev], i) => ({ p: full(over(p, walkLegs(0.5 + i / 8))), d, ev })))) });
  def("rc_swing", "Wooden club", "Running swing (the club drags him along)", { frames: follow(smears(tween([
    [{ y: -1.6, lean: 0.34, twist: -0.5, legL: { foot: [0.3, 0.4, 3.2] }, legR: { foot: [0.3, 0, -3.4] }, armR: { hand: [2.4, -4.0, -2.8], fist: 1 }, armL: { hand: [1.2, -4, 3], fist: 1 }, weapon: W([0.4, -0.6, -1]), face: "grit", hair: [0, 0, -1.6] }, 90, "windup", 1],
    [{ y: -0.8, lean: 0.24, twist: 0.45, legL: { foot: [0.3, 0.6, 2.6] }, legR: { foot: [0.3, 0, -2.8], toe: 0.5 }, armR: { hand: [-1.0, -1.8, 7.0], fist: 1 }, armL: { hand: [1.6, -5, -1], fist: 1 }, weapon: W([-0.95, 0.05, 0.45]), face: "shout", smearArm: "R" }, 50, "active", 0],
    [{ y: -1.4, lean: 0.3, twist: 0.7, legL: { foot: [0.3, 0, 3.4] }, legR: { foot: [0.3, 0, -1.6] }, armR: { hand: [-3.4, -3.6, 4.2], fist: 1 }, armL: { hand: [1.8, -5, -1.4], fist: 1 }, weapon: W([-0.7, -0.5, -0.5]), face: "shout", hair: [0, 0, 1] }, 140, "skid", 1],
    [{ y: -1.6, lean: -0.1, twist: 0.4, legL: { foot: [0.4, 0, 3.6], toe: -0.4 }, legR: { foot: [0.4, 0, -1.4] }, armR: { hand: [-2.4, -4.2, 3.6], fist: 1 }, armL: { hand: [2.4, -4.6, 1.2] }, weapon: W([-0.4, -0.8, 0.4]), face: "oof" }, 140, null, 1],
    [CREADY, 160],
  ]))) });
  def("ac_swing", "Wooden club", "Air chop (one simple swing)", { frames: follow(smears(tween([
    [{ ...TUCK, lean: -0.12, ...TWO([-1.6, 6.6, 0.6]), weapon: W([0.88, 0.5, -0.3]), face: "grit" }, 90, "windup", 1],
    [{ ...TUCK, lean: 0.25, ...TWO([-4.2, -2.4, 6.6]), weapon: W([0, -1, 0.5]), face: "shout", smearArm: "R" }, 50, "active", 0],
    [{ ...TUCK, lean: 0.25, ...TWO([-4.2, -2.8, 6.4]), weapon: W([0, -1, 0.4]), face: "shout" }, 120, null, 1],
    [{ ...TUCK, armR: { hand: [0.6, -3.0, 3.6], fist: 1 }, armL: { hand: [2.2, -3, 0] }, weapon: W(CLUB_CARRY_DIR), face: "grit" }, 90],
  ]))) });

  // ---- moods, rest (all of these face the camera)
  def("pant", "Moods & rest", "Out of breath (exhausted)", { loop: true, frames: follow(Array.from({ length: 6 }, (_, i) => {
    const b = (1 - Math.cos(TAU * i / 6)) / 2;
    return { p: full({ y: -2.2 - b * 0.4, lean: 0.48, legL: { foot: [0.9, 0, 1.4] }, legR: { foot: [0.9, 0, 0.2] }, armL: { hand: [-0.6, -8.0, 3.6] }, armR: { hand: [-0.6, -8.0, 3.6] }, head: [-0.45, 0, 0], face: "tired", mouth: b > 0.5 ? "talk2" : "talk1", sy: 1 - b * 0.025, eyes: "tired" }), d: 150, ev: i === 0 ? "huff" : i === 3 ? "puff" : null };
  }), 0.6, true) });
  const SIT_GROUND = { y: -9.2, lean: -0.12, legL: { foot: [1.2, 0, 4.6] }, legR: { foot: [1.0, 0, 4.0] }, armL: { hand: [-0.4, -6.4, 4.0] }, armR: { hand: [-0.4, -6.4, 4.0] } };
  def("sleep", "Moods & rest", "Dozing off", { loop: true, face: S, frames: Array.from({ length: 4 }, (_, i) => ({ p: full({ ...SIT_GROUND, head: [0.35 + (i > 1 ? 0.08 : 0), 0.2, 0.18], face: "sleep", sy: i > 1 ? 0.985 : 1 }), d: 420 })) });
  def("sitGround", "Moods & rest", "Sit on the ground (emote)", { loop: true, face: S, frames: follow(tween([
    [over(STAND, {}), 70, null, 1], [{ y: -5, lean: 0.25, legL: { foot: [1, 0, 2] }, legR: { foot: [1, 0, 1] }, armL: { hand: [1, -7, 2] }, armR: { hand: [1, -7, 2] }, face: "o" }, 80, null, 1],
    [{ ...SIT_GROUND, sy: 0.96, face: "smile" }, 90, "sit"],
  ])).concat(Array.from({ length: 6 }, (_, i) => ({ p: full({ ...SIT_GROUND, head: [0, [0, 0.3, 0.45, 0.3, 0, -0.2][i], 0.05], face: i === 3 ? "hum" : "smile", look: [[0, 0.5, 1, 0.5, 0, -0.5][i], 0] }), d: 260 }))), loopFrom: 4 });
  // emotes: ease in, a hold, ease out
  def("e_happy", "Moods & rest", "Happy · \"Oh yeah!\"", { face: S, emote: "happy", frames: follow(tween([
    [over(STAND, {}), 60, null, 1],
    [{ y: -1.6, sy: 0.95, lean: 0.1, armR: { hand: [1.4, -6, 1.5], fist: 1 }, armL: { hand: [2.0, -7.5, 0.8] }, face: "happy" }, 70, null, 1, "out"],
    [{ y: 0.6, sy: 1.06, armR: { hand: [0.8, 8.0, 1.0], fist: 1 }, armL: { hand: [2.4, -6.8, 0.6] }, face: "happy", head: [-0.1, 0, -0.08] }, 90, "pump", 0],
    [{ y: 0.2, armR: { hand: [0.6, 7.2, 1.4], fist: 1 }, armL: { hand: [2.4, -6.8, 0.6] }, face: "happy", head: [-0.08, 0, -0.1] }, 140, null, 0],
    [{ y: 0.6, armR: { hand: [0.8, 8.0, 1.0], fist: 1 }, armL: { hand: [2.4, -6.8, 0.6] }, face: "happy", head: [-0.1, 0, -0.06] }, 140, null, 1, "in"],
    [over(STAND, { face: "smile" }), 160],
  ])) });
  def("e_excited", "Moods & rest", "Excited · \"Yahoo!\"", { face: S, emote: "excited", frames: follow(tween([
    [over(STAND, {}), 50, null, 0],
    [{ ...SQUAT, face: "excited" }, 70, null, 0],
    [{ y: 3.5, sy: 1.08, sx: 0.94, legL: { foot: [0.3, -0.6, 0.3], toe: 0.5 }, legR: { foot: [0.3, -0.6, -0.3], toe: 0.5 }, armL: { hand: [2, 7.6, 0.4], fist: 1 }, armR: { hand: [2, 7.6, 0.4], fist: 1 }, face: "excited" }, 70, "hop", 1, "out"],
    [{ y: 6.0, legL: { foot: [0.6, 2.4, 1.0] }, legR: { foot: [0.6, 2.4, -0.6] }, armL: { hand: [3.2, 6.4, 0] }, armR: { hand: [3.2, 6.4, 0] }, face: "excited", hair: [0, 0.8, 0] }, 120, null, 1, "in"],
    [{ y: 1.0, legL: { foot: [0.4, 0.3, 0.4] }, legR: { foot: [0.4, 0.3, -0.3] }, armL: { hand: [3.6, 3, 0] }, armR: { hand: [3.6, 3, 0] }, face: "excited", hair: [0, 1.5, 0] }, 50, null, 0],
    [{ y: -2.4, sy: 0.9, sx: 1.06, legL: { foot: [0.8, 0, 0.8] }, legR: { foot: [0.8, 0, -0.6] }, armL: { hand: [3.4, -5, 1] }, armR: { hand: [3.4, -5, 1] }, face: "excited", hair: [0, -1.2, 0] }, 70, "land", 1],
    [over(STAND, { face: "happy" }), 140],
  ])) });
  const SLUMP = { y: -1.0, lean: 0.24, head: [0.42, 0, -0.06], armL: { hand: [0.6, -8.6, 2.0] }, armR: { hand: [0.6, -8.6, 2.0] }, legL: { foot: [0.2, 0, 0.6] }, legR: { foot: [0.2, 0, -0.2] } };
  def("e_sad", "Moods & rest", "Bummed · \"Aww man...\"", { face: S, emote: "sad", frames: follow(tween([
    [over(STAND, { face: "sad" }), 120, null, 2, "out"],
    [{ ...SLUMP, face: "sad" }, 260, "sigh", 1],
    [{ ...SLUMP, y: -1.3, head: [0.48, 0.12, -0.1], face: "sad" }, 300, null, 1],
    [{ ...SLUMP, face: "sad", head: [0.42, -0.08, -0.04] }, 300, null, 2, "in"],
    [over(STAND, { face: "sad" }), 200],
  ])) });
  def("e_angry", "Moods & rest", "Angry · \"Grrr!\"", { face: S, emote: "angry", frames: follow(tween([
    [over(STAND, { face: "angry" }), 60, null, 0],
    [{ y: -0.4, legR: { foot: [0.4, 3.2, 0.6] }, armL: { hand: [2.6, -6.6, 0.6], fist: 1 }, armR: { hand: [2.6, -6.6, 0.6], fist: 1 }, lean: -0.08, face: "angry" }, 100, null, 0],
    [{ y: -1.6, sy: 0.94, sx: 1.04, legR: { foot: [0.6, 0, 0.6] }, legL: { foot: [0.6, 0, -0.2] }, armL: { hand: [2.8, -7.2, 0.8], fist: 1 }, armR: { hand: [2.8, -7.2, 0.8], fist: 1 }, face: "angry", hair: [0, -1, 0] }, 70, "stomp", 0],
    ...[0, 1, 2, 3].map((i) => [{ y: -0.8, legR: { foot: [0.6, 0, 0.6] }, legL: { foot: [0.6, 0, -0.2] }, armL: { hand: [2.8, -6.8 + (i % 2) * 0.6, 0.8], fist: 1 }, armR: { hand: [2.8, -6.8 + ((i + 1) % 2) * 0.6, 0.8], fist: 1 }, head: [0.05, 0, i % 2 ? 0.1 : -0.1], face: "angry" }, 80, null, 0]),
    [over(STAND, { face: "angry" }), 140],
  ])) });
  const RUB = (k) => ({ y: -0.8, lean: 0.06, head: [0.15, 0, k ? 0.06 : -0.06], armL: { hand: [-3.0, 3.8 + k * 0.5, 4.6], fist: 1 }, armR: { hand: [-3.0, 3.8 + (1 - k) * 0.5, 4.6], fist: 1 }, face: "cry" });
  def("e_cry", "Moods & rest", "Crying · \"Waaah!\"", { face: S, emote: "cry", loop: true, frames: follow(tween([[RUB(0), 150, "sob", 1], [RUB(1), 150, null, 1], [RUB(0), 150, null, 1], [RUB(1), 150, null, 1]]), 0.8, true) });
  def("e_tired", "Moods & rest", "Tired · \"*yawn*\"", { face: S, emote: "tired", frames: follow(tween([
    [over(STAND, { face: "tired" }), 120, null, 1],
    [{ y: 0.4, sy: 1.04, lean: -0.15, armL: { hand: [1.6, 8.0, -0.6], fist: 1 }, armR: { hand: [1.6, 8.0, -0.6], fist: 1 }, head: [-0.3, 0, 0], face: "yawn" }, 220, "yawn", 1, "out"],
    [{ y: 0.6, sy: 1.05, lean: -0.18, armL: { hand: [2.2, 8.2, -0.8], fist: 1 }, armR: { hand: [2.2, 8.2, -0.8], fist: 1 }, head: [-0.34, 0, 0.05], face: "yawn" }, 360, null, 2, "in"],
    [{ ...SLUMP, face: "tired" }, 300, null, 1],
    [over(STAND, { face: "tired" }), 220],
  ])) });

  // ---- interactions: sit in a chair, lie in bed, pick something up, carry it, put it down
  const SEAT = { y: -6.2, lean: -0.04, legL: { foot: [0.6, 0.6, 4.2] }, legR: { foot: [0.6, 0.6, 3.8] }, armL: { hand: [-0.6, -6.8, 3.4] }, armR: { hand: [-0.6, -6.8, 3.4] } };
  def("sitDown", "Make yourself at home", "Sit down (chair)", { frames: follow(tween([
    [over(STAND, {}), 60, null, 1],
    [{ y: -2.6, lean: 0.25, legL: { foot: [0.5, 0, 1.6] }, legR: { foot: [0.5, 0, 1.2] }, armL: { hand: [2.4, -6.5, 1.6] }, armR: { hand: [2.4, -6.5, 1.6] }, face: "o" }, 80, null, 1],
    [{ ...SEAT, y: -6.6, sy: 0.96, face: "smile" }, 90, "sit", 1, "out"],
    [{ ...SEAT, face: "smile" }, 100],
  ])) });
  def("sitIdle", "Make yourself at home", "Sitting · swinging legs", { loop: true, frames: follow(Array.from({ length: 8 }, (_, i) => {
    const s = Math.sin(TAU * i / 8);
    return { p: full({ ...SEAT, legL: { foot: [0.6, 0.6 + 0.6 * Math.max(0, s), 4.2 + 1.2 * s] }, legR: { foot: [0.6, 0.6 + 0.6 * Math.max(0, -s), 3.8 - 1.2 * s] }, head: [0, [0, 0.2, 0.4, 0.3, 0, -0.2, -0.35, -0.2][i], 0.04], look: [[0, 0.4, 1, 0.6, 0, -0.4, -1, -0.5][i], 0], face: i === 2 || i === 3 ? "hum" : "smile" }), d: 220 };
  }), 0.6, true) });
  def("standUp", "Make yourself at home", "Stand up", { frames: follow(tween([
    [{ ...SEAT, face: "smile" }, 60, null, 1],
    [{ y: -3.2, lean: 0.35, legL: { foot: [0.5, 0, 1.4] }, legR: { foot: [0.5, 0, 1.0] }, armL: { hand: [2, -6.6, 2.4] }, armR: { hand: [2, -6.6, 2.4] }, face: "grit" }, 80, null, 1],
    [over(STAND, { y: 0.3, sy: 1.03 }), 80, "stand", 0],
    [over(STAND, {}), 80],
  ])) });
  // lying down: on its back, head on the pillow at the left of the bed (the whole body turned, then lifted onto the mattress:
  // Pip stands at the bed's anchor, just in front of it, so up 10 puts his back on the straw and along 9 puts his head on the pillow)
  const LIE = { rot: [-Math.PI / 2 + 0.02, 0, 0], rotY: 7.5, off: [0, 10, 9], y: -6.5, legL: { foot: [0.3, 0, 0.6] }, legR: { foot: [0.3, 0, 0.4] }, armL: { hand: [1.4, -7.6, 1.2] }, armR: { hand: [-1.6, -6.8, 3.6] }, head: [-0.1, 0.8, 0] };
  def("lieDown", "Make yourself at home", "Get into bed", { face: "E", frames: follow(tween([
    [over(STAND, {}), 70, null, 0],
    [{ ...SEAT, y: -5.0, face: "smile" }, 90, "sit", 1],
    [{ ...SEAT, y: -5.4, rot: [-0.7, 0, 0], rotY: 7.5, off: [0, 4, 3], legL: { foot: [0.4, 2.5, 4.8] }, legR: { foot: [0.4, 2.5, 4.4] }, face: "smile" }, 90, null, 1],
    [{ ...LIE, sy: 0.97, face: "smile" }, 120, "flop"],
  ])) });
  def("lieIdle", "Make yourself at home", "In bed · breathing", { face: "E", loop: true, frames: Array.from({ length: 4 }, (_, i) => ({ p: full({ ...LIE, sx: 1 + (i === 1 || i === 2 ? 0.02 : 0), face: i === 3 ? "neutral" : "smirk", eyes: i === 2 ? "blink" : null }), d: 400 })) });
  def("lieSleep", "Make yourself at home", "In bed · asleep", { face: "E", loop: true, frames: Array.from({ length: 4 }, (_, i) => ({ p: full({ ...LIE, sx: 1 + (i === 1 || i === 2 ? 0.025 : 0), face: "sleep", head: [-0.1, 0.7, 0.1] }), d: 520 })) });
  def("getUp", "Make yourself at home", "Get up · stretch, yawn", { face: "E", frames: follow(tween([
    [{ ...LIE, face: "sleep" }, 80, null, 1],
    [{ ...SEAT, y: -5.4, rot: [-0.5, 0, 0], rotY: 7.5, off: [0, 3, 2], legL: { foot: [0.4, 1.5, 4.6] }, legR: { foot: [0.4, 1.5, 4.2] }, face: "tired" }, 90, null, 1],
    [{ ...SEAT, y: -5.0, armL: { hand: [1.6, 8.0, -0.6], fist: 1 }, armR: { hand: [1.6, 8.0, -0.6], fist: 1 }, head: [-0.3, 0, 0], face: "yawn" }, 380, "yawn", 1],
    [over(STAND, { face: "smile" }), 100, "stand"],
  ])) });
  const BEND = { y: -5.6, lean: 0.62, legL: { foot: [0.8, 0, 1.6] }, legR: { foot: [0.8, 0, -1.2] }, armL: { hand: [-1.6, -9.2, 3.4] }, armR: { hand: [-1.6, -9.2, 3.4] }, head: [-0.1, 0, 0], face: "o" };
  def("pickUp", "Make yourself at home", "Pick up (knees bend)", { frames: follow(tween([
    [over(STAND, {}), 60, null, 1],
    [{ ...BEND, y: -2.4, lean: 0.3, face: "smirk" }, 70, null, 0],
    [BEND, 90, null, 0],
    [{ ...BEND, armL: { hand: [-1.8, -9.0, 3.6], fist: 1 }, armR: { hand: [-1.8, -9.0, 3.6], fist: 1 }, face: "happy" }, 90, "grab", 1],
    [{ y: -1.5, lean: 0.1, ...CARRY, face: "smile" }, 80, null, 0],
    [{ ...CARRY, face: "smile" }, 80],
  ])) });
  def("putDown", "Make yourself at home", "Put down", { frames: follow(tween([
    [{ ...CARRY, face: "smirk" }, 60, null, 1],
    [{ ...BEND, armL: { hand: [-1.8, -9.0, 3.6], fist: 1 }, armR: { hand: [-1.8, -9.0, 3.6], fist: 1 }, face: "smirk" }, 100, "drop", 0],
    [BEND, 70, null, 1],
    [over(STAND, {}), 80],
  ])) });
  def("carryIdle", "Make yourself at home", "Carrying · idle", { loop: true, frames: follow(Array.from({ length: 6 }, (_, i) => { const b = Math.sin(TAU * i / 6); return { p: full({ ...CARRY, y: -0.25 + 0.25 * b, sy: 1 + 0.01 * b, face: "smile", legL: { foot: [0.4, 0, 0.6] }, legR: { foot: [0.4, 0, -0.2] } }), d: 240 }; }), 0.6, true) });
  def("carryWalk", "Make yourself at home", "Carrying · walk", { loop: true, steps: [0, 4], frames: cycle(8, (ph) => ({ ...walkPose(ph), ...CARRY, face: "smile" }), 110) });
  def("carryRun", "Make yourself at home", "Carrying · run", { loop: true, steps: [1, 5], frames: cycle(8, (ph) => ({ ...runPose(ph), lean: 0.18, armL: { hand: [-2.3, -4.2, 4.8], fist: 1 }, armR: { hand: [-2.3, -4.2, 4.8], fist: 1 }, face: "grin" }), 74) });

  // ---- the avatar's resting moves (also fine in the game while idle)
  def("scratch", "Avatar", "Scratch head", { face: S, frames: follow(tween([
    [over(STAND, {}), 80, null, 1],
    ...[0, 1, 0, 1, 0].map((k) => [over(STAND, { armR: { hand: [-1.6 + k * 0.6, 8.0 - k * 0.6, 0.4], elbow: 0.6 }, head: [0.05, -0.1, -0.14], face: "think", eyes: "up" }), 120, null, 0]),
    [over(STAND, {}), 140],
  ])) });
  def("lookAround", "Avatar", "Look around", { face: S, frames: [0, 0.5, 1, 1, 0.5, 0, -0.5, -1, -1, -0.5, 0].map((k, i) => ({ p: full(over(STAND, { head: [0.02, 0.45 * k, 0.06], look: [k, 0] })), d: [200, 90, 90, 500, 90, 90, 90, 90, 500, 90, 200][i] })) });
  def("think", "Avatar", "Thinking", { face: S, loop: true, frames: [0, 1, 2, 1].map((i) => ({ p: full(over(STAND, { armL: { hand: [-3.2, 4.6, 4.4], fist: 1 }, head: [-0.12, 0.08, -0.08], face: "think", look: [0.6, -1], y: i === 2 ? -0.2 : 0 })), d: 300 })) });
  def("listen", "Avatar", "Listening", { face: S, loop: true, frames: [0, 1].map((i) => ({ p: full(over(STAND, { lean: 0.1 + i * 0.02, armL: { hand: [-0.8, 7.0, 0.6], elbow: 0.8 }, head: [0.05, -0.18, 0.14], face: "listen" })), d: 500 })) });
  def("wave", "Avatar", "Wave hello", { face: S, frames: follow(tween([
    [over(STAND, {}), 60, null, 1],
    ...[0, 1, 0, 1].map((k) => [over(STAND, { armL: { hand: [2.4 + k * 1.6, 8.0, 0.6] }, face: "smile", head: [0, 0, k ? 0.08 : 0.02] }), 140, null, 1]),
    [over(STAND, { face: "smile" }), 160],
  ])) });
  def("hum", "Avatar", "Humming", { face: S, loop: true, frames: follow(Array.from({ length: 6 }, (_, i) => ({ p: full(over(STAND, { head: [0.02, 0.05, 0.06 + 0.12 * Math.sin(TAU * i / 6)], face: "hum", y: -0.2 * Math.abs(Math.sin(TAU * i / 6)) })), d: 200 })), 0.6, true) });

  // ---- idle fidgets (facing the camera): candy, nose, a song, a jig, juggling a pebble, a yawn-stretch
  const MOUTH_R = (o = {}) => ({ hand: [-3.3, 3.2, 5.0], fist: 1, elbow: 0.3, ...o });
  def("f_candy", "Idle fidgets", "Eat a candy", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, {}), 80, null, 1],
    [over(STAND, { armR: { hand: [2.4, -7.6, 1.4], elbow: 0.4 }, head: [0.2, -0.2, 0], look: [0.4, 1] }), 140, "pocket", 1],
    [over(STAND, { armR: { hand: [-1.2, -3.0, 4.4], fist: 1 }, prop: { kind: "candy", hand: "R" }, face: "excited", head: [0.1, 0, 0] }), 200, "candy", 0],
    ...[0, 1, 0].map((k) => [over(STAND, { armR: { hand: [-2.2, -3.4 + k * 0.4, 4.4], fist: 1 }, armL: { hand: [-2.0, -3.6 - k * 0.4, 4.2], fist: 1 }, prop: { kind: "candy", hand: "R" }, face: "smile", head: [0.15, 0, 0] }), 110, k ? null : "crinkle", 0]),
    [over(STAND, { armR: MOUTH_R(), prop: { kind: "candy", hand: "R", off: [0.5, 0, -0.5] }, face: "o", head: [-0.08, 0, 0] }), 120, null, 1],
    [over(STAND, { armR: { hand: [1.6, -6.6, 1.2] }, face: "happy", mouth: "closed", blush: true }), 110, "pop", 0],
    ...[0, 1, 2, 3].map((k) => [over(STAND, { face: "happy", mouth: k % 2 ? "talk1" : "closed", y: -0.2 * (k % 2), head: [0.02, 0, k % 2 ? 0.08 : -0.04] }), 150, k % 2 ? null : "nom", 0]),
    [over(STAND, { face: "excited", mouth: "smile" }), 300, "yum"],
  ])) });
  def("f_nose", "Idle fidgets", "Blow nose", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, {}), 80, null, 1],
    [over(STAND, { armR: { hand: [2.4, -7.6, 1.4] } }), 120, "pocket", 1],
    [over(STAND, { armR: MOUTH_R({ hand: [-3.4, 2.6, 5.2] }), armL: MOUTH_R({ hand: [-3.4, 2.4, 5.2] }), prop: { kind: "hanky", hand: "R", off: [-1.6, 0.6, 0.6] }, face: "neutral" }), 140, null, 0],
    [over(STAND, { lean: -0.12, sy: 1.04, armR: MOUTH_R({ hand: [-3.4, 3.0, 5.0] }), armL: MOUTH_R({ hand: [-3.4, 2.8, 5.0] }), prop: { kind: "hanky", hand: "R", off: [-1.6, 0.6, 0.6] }, eyes: "blink", head: [-0.2, 0, 0] }), 360, "inhale", 1, "in"],
    [over(STAND, { lean: 0.22, y: -1.0, sy: 0.95, sx: 1.04, armR: MOUTH_R({ hand: [-3.4, 2.0, 5.2] }), armL: MOUTH_R({ hand: [-3.4, 1.8, 5.2] }), prop: { kind: "hanky", hand: "R", off: [-1.6, 0.6, 0.8] }, eyes: "wince", head: [0.25, 0, 0], hair: [0, 1.6, 0.8] }), 180, "honk", 0],
    [over(STAND, { armR: MOUTH_R({ hand: [-3.0, 1.2, 4.6] }), prop: { kind: "hanky", hand: "R", off: [-1.2, 0.4, 0.4] }, face: "neutral", eyes: "blink" }), 160, "sniff", 1],
    [over(STAND, { armR: { hand: [2.4, -7.6, 1.4] }, face: "smirk" }), 140, null, 1],
    [over(STAND, {}), 140],
  ])) });
  def("f_pick", "Idle fidgets", "Pick nose", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, {}), 80, null, 1],
    [over(STAND, { armR: MOUTH_R({ hand: [-3.0, 3.4, 5.4], fist: 0 }), face: "think", look: [0, -1] }), 160, null, 0],
    ...[0, 1, 0, 1].map((k) => [over(STAND, { armR: MOUTH_R({ hand: [-3.0 + k * 0.3, 3.6 + k * 0.3, 5.4], fist: 0 }), face: "think", eyes: k ? "wince" : "up", head: [-0.1, 0, k ? 0.06 : -0.02] }), 130, null, 0]),
    [over(STAND, { armR: { hand: [-0.6, -2.0, 4.6], fist: 0 }, prop: { kind: "speck", hand: "R" }, face: "o", look: [0.3, 0.6] }), 300, "look", 1],
    [over(STAND, { armR: { hand: [3.6, -3.0, 2.6], fist: 0 }, twist: -0.1, face: "smirk" }), 70, "flick", 0],
    [over(STAND, { face: "smile" }), 260],
  ])) });
  def("f_sing", "Idle fidgets", "Sing a little song", { face: S, fidget: true, frames: follow([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => ({ p: full(over(STAND, {
    armL: { hand: [-2.6, -3.0, 3.6], fist: 1 }, armR: i > 5 ? { hand: [3.4, 3 + (i % 2), 1.2] } : { hand: [2.7, -6.4, -0.7], elbow: 0.9 },
    head: [-0.12, 0, 0.12 * Math.sin(i * 0.9)], side: 0.03 * Math.sin(i * 0.9), face: "happy", mouth: ["talk2", "o", "talk1", "talk3", "o", "talk2", "talk1", "talk3", "o", "talk2", "talk1", "closed"][i], blush: true })), d: 200, ev: i === 0 ? "sing" : i % 3 === 0 ? "note" : null }))) });
  const JIG = (k, up) => ({ y: up ? 1.6 : -0.4, legL: { foot: k ? [1.6, up ? 2.6 : 0, 2.6] : [0.4, up ? 1 : 0, 0], toe: k ? 0.4 : 0 }, legR: { foot: k ? [0.4, up ? 1 : 0, 0] : [1.6, up ? 2.6 : 0, 2.6], toe: k ? 0 : 0.4 },
    armL: { hand: [3.6, k ? 3 : -5, 1] }, armR: { hand: [3.6, k ? -5 : 3, 1] }, head: [0, 0, k ? 0.1 : -0.1], face: "happy", mouth: up ? "grin" : "smile" });
  def("f_jig", "Idle fidgets", "A little jig", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, {}), 80, "jig", 1],
    ...[0, 1, 0, 1, 0, 1].flatMap((k) => [[JIG(k, true), 110, null, 1], [JIG(k, false), 90, "tap", 0]]),
    [over(STAND, { face: "happy" }), 200, "ta-da"],
  ])) });
  const TOSS = (h, k) => over(STAND, { armR: { hand: [0.2, -3.6 + (k ? 1.4 : 0), 4.2] }, prop: { kind: "pebble", hand: "R", off: [0, h, 0] }, face: "smirk", eyes: h > 3 ? "up" : null, look: [0.2, h > 3 ? -1 : 0], head: [h > 3 ? -0.25 : 0, 0, 0] });
  def("f_juggle", "Idle fidgets", "Toss a pebble", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, {}), 80, "pocket", 1],
    [TOSS(0, 0), 120, null, 0], [TOSS(0, 1), 70, "toss", 0], [TOSS(4, 0), 70, null, 0], [TOSS(7.5, 0), 90, null, 0], [TOSS(8.5, 0), 120, null, 0], [TOSS(7, 0), 80, null, 0], [TOSS(3.5, 0), 70, null, 0], [TOSS(0, 0), 90, "catch", 0],
    [TOSS(0, 1), 70, "toss", 0], [TOSS(5, 0), 80, null, 0], [TOSS(9, 0), 130, null, 0], [TOSS(5, 0), 80, null, 0], [TOSS(0, 0), 120, "catch", 1],
    [over(STAND, { face: "smile" }), 160],
  ])) });
  def("f_yawn", "Idle fidgets", "Yawn and stretch", { face: S, fidget: true, frames: follow(tween([
    [over(STAND, {}), 100, null, 1],
    [{ y: 0.5, sy: 1.05, lean: -0.18, armL: { hand: [1.8, 8.2, -0.6], fist: 1 }, armR: { hand: [1.8, 8.2, -0.6], fist: 1 }, head: [-0.32, 0, 0.04], face: "yawn" }, 420, "yawn", 1, "out"],
    [{ y: 0.3, side: 0.12, lean: -0.1, armL: { hand: [3.2, 7.4, -0.4], fist: 1 }, armR: { hand: [0.6, 8.2, -0.4], fist: 1 }, head: [-0.2, 0, 0.14], face: "sleep" }, 260, null, 1],
    [over(STAND, { face: "smile" }), 160],
  ])) });
  def("scratchQ", "Idle fidgets", "Scratch head", { face: S, fidget: true, frames: null });

  // ---- reactions when you talk to him: a happy hop, shy, proud, a belly laugh
  def("hop", "Talking", "Happy hops", { face: S, emote: "happy", frames: follow(tween([
    [over(STAND, { face: "happy" }), 50, null, 0],
    ...[0, 1, 2].flatMap(() => [
      [{ y: -1.4, sy: 0.94, sx: 1.04, armL: { hand: [2.6, -6, 1] }, armR: { hand: [2.6, -6, 1] }, face: "happy" }, 60, null, 0],
      [{ y: 3.2, sy: 1.06, legL: { foot: [0.3, 1.2, 0.4] }, legR: { foot: [0.3, 1.2, -0.2] }, armL: { hand: [3.2, 4, 0.6] }, armR: { hand: [3.2, 4, 0.6] }, face: "happy", hair: [0, -0.8, 0] }, 110, "hop", 1, "out"],
      [{ y: 4.4, legL: { foot: [0.3, 1.8, 0.4] }, legR: { foot: [0.3, 1.8, -0.2] }, armL: { hand: [3.6, 5, 0.4] }, armR: { hand: [3.6, 5, 0.4] }, face: "happy", hair: [0, 0.6, 0] }, 70, null, 1, "in"],
    ]),
    [over(STAND, { face: "smile", y: -0.6 }), 120, "land"],
  ])) });
  def("shy", "Talking", "Shy · blushing", { face: S, emote: "shy", frames: follow(tween([
    [over(STAND, {}), 70, null, 1],
    [{ y: -0.4, lean: 0.06, head: [0.22, -0.32, -0.12], armL: { hand: [-0.6, -6.8, -2.2] }, armR: { hand: [-0.6, -6.8, -2.2] }, legL: { foot: [0.2, 0.6, 0.6], toe: 0.6 }, legR: { foot: [0.2, 0, -0.2] }, face: "smile", blush: true, look: [-0.8, 0.5] }, 300, null, 1],
    [{ y: -0.4, lean: 0.06, head: [0.22, -0.34, -0.1], armL: { hand: [-0.6, -6.8, -2.2] }, armR: { hand: [-0.6, -6.8, -2.2] }, legL: { foot: [0.4, 0.4, 0.9], toe: 0.6 }, legR: { foot: [0.2, 0, -0.2] }, face: "smile", blush: true, look: [-1, 0.5] }, 400, null, 1],
    [over(STAND, { face: "smile", blush: true }), 160],
  ])) });
  def("proud", "Talking", "Proud · hands on hips", { face: S, emote: "proud", frames: follow(tween([
    [over(STAND, {}), 70, null, 1],
    [{ y: 0.3, sy: 1.03, lean: -0.08, head: [-0.2, 0, 0.04], armL: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, armR: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, legL: { foot: [1.0, 0, 0.3] }, legR: { foot: [1.0, 0, -0.1] }, face: "smile", eyes: "happy" }, 500, "ta-da", 1],
    [{ y: 0.3, sy: 1.03, lean: -0.08, head: [-0.22, 0, -0.04], armL: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, armR: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, legL: { foot: [1.0, 0, 0.3] }, legR: { foot: [1.0, 0, -0.1] }, face: "smile", eyes: "happy" }, 400, null, 1],
    [over(STAND, { face: "smile" }), 140],
  ])) });
  const LAUGH = (k) => ({ y: -0.6 - k * 0.5, lean: k ? -0.12 : 0.18, sy: k ? 1.02 : 0.98, armL: { hand: [-1.2, -5.8, 3.4], fist: 1 }, armR: { hand: [-1.2, -5.6, 3.4], fist: 1 }, head: [k ? -0.25 : 0.1, 0, k ? 0.08 : -0.06], face: "happy", mouth: k ? "talk3" : "grin" });
  def("laugh", "Talking", "Belly laugh", { face: S, emote: "laugh", frames: follow(tween([
    [over(STAND, { face: "happy" }), 60, null, 1],
    ...[0, 1, 0, 1, 0, 1].map((k) => [LAUGH(k), 110, k ? "ha" : null, 0]),
    [over(STAND, { face: "happy" }), 140],
  ])) });

  // smears: a frame marked smearArm/smearLeg gets a pale streak from where that fist/foot was one frame before
  function smears(frames) {
    return frames.map((f, i) => {
      const p = f.p; if (!p.smearArm && !p.smearLeg) return f;
      const prev = frames[i - 1]?.p ?? p, R = Pip.Rig;
      const at = (q) => { const sk = R._skeleton(R.pose(q)); return p.smearArm ? sk.sides[p.smearArm].wr : sk.sides[p.smearLeg].ankle; };
      const a = at(prev), b = at(p);
      return { ...f, p: { ...p, smear: [[a, b, p.smearLeg ? 3.0 : 2.6]] } };
    });
  }

  A.scratchQ.frames = A.scratch.frames.map((f, i) => ({ ...f, ev: i === 1 ? "huh" : f.ev }));
  const ORDER = Object.keys(A);
  Pip.Anims = { CLUB: { REST: CLUB_REST, REST_DIR: CLUB_REST_DIR, CARRY_DIR: CLUB_CARRY_DIR }, get: (n) => A[n] ?? null, list: () => ORDER.slice(), all: A, mix, over, ease, STAND, walkPose, runPose };
})(typeof window !== "undefined" ? window : globalThis);
