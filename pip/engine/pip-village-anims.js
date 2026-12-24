// Pip's homestead animations, added to the one shared animation library (Pip.Anims) so BOTH render styles play them
// with exactly the same frames and timing: the 3D rig draws these poses; the 2D style maps each anim's progress to
// its own drawings. Every frame is { p: pose, d: ms, ev? }.
//   pat · rub (Biscuit's belly) · eatLeg (one giant chomp) · flex · eatPie (with a fork, then a gulp) · eatFruit
//   whistle (the rare idle) · tiptoe (sneaking at night) · and the bed, redone with real covers: lieDown (climb in,
//   flop, reach for the blanket, pull it up to the chin, snuggle), lieIdle, lieSleep, getUp (stretch, throw the
//   covers back, sit up, yawn, hop out). p.cover (0..1) is how far the blanket is pulled up: renderers draw it.
(function (root) {
  "use strict";
  const Pip = root.Pip, An = Pip.Anims, R = Pip.Rig;
  const TAU = Math.PI * 2;
  const full = (p) => R.pose(p);
  const over = An.over, STAND = An.STAND;
  const ease = { in: (t) => t * t, io: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)), out: (t) => 1 - (1 - t) * (1 - t), lin: (t) => t, back: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); } };
  function tween(keys) {
    const out = [];
    for (let i = 0; i < keys.length; i++) {
      const [p, d, ev, n = 0, e = "io"] = keys[i];
      out.push({ p: full(p), d, ev });
      const nx = keys[i + 1];
      if (nx && n) for (let k = 1; k <= n; k++) { const m = An.mix(p, nx[0], ease[e](k / (n + 1))); if (p.cover != null || nx[0].cover != null) m.cover = (p.cover ?? 0) + ((nx[0].cover ?? 0) - (p.cover ?? 0)) * ease[e](k / (n + 1)); out.push({ p: m, d: Math.round(d * 0.8) }); }
    }
    return out;
  }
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
  const A = An.all;
  const def = (name, group, label, o) => { A[name] = { name, group, label, loop: false, ...o }; };
  const S = "S";

  // ---- with Biscuit and the cats: crouch and pat; kneel and rub a belly
  const CROUCH = { y: -4.6, lean: 0.42, legL: { foot: [0.8, 0, 2.6] }, legR: { foot: [0.6, 0, -1.6], toe: 0.5 }, head: [0.3, 0, 0] };
  const KNEEL = { y: -6.2, lean: 0.46, legL: { foot: [0.8, 0, 2.2] }, legR: { foot: [0.6, 1.0, -3.2], toe: 1.0 }, head: [0.4, 0, 0] };
  def("pat", "Homestead", "Pat Biscuit's head", { frames: follow(tween([
    [over(STAND, {}), 80, null, 1],
    [{ ...KNEEL, armR: { hand: [-0.4, -5.6, 5.2] }, armL: { hand: [1.6, -6.2, 1.6] }, face: "smile" }, 120, null, 1],
    ...[0, 1, 2].flatMap(() => [
      [{ ...KNEEL, armR: { hand: [-0.4, -7.6, 6.0], elbow: 0.4 }, armL: { hand: [1.6, -6.2, 1.6] }, face: "happy" }, 130, "pat"],
      [{ ...KNEEL, armR: { hand: [-0.4, -5.4, 5.8], elbow: 0.4 }, armL: { hand: [1.6, -6.2, 1.6] }, face: "happy" }, 130],
    ]),
    [over(STAND, { face: "happy" }), 160, "stand"],
  ])) });
  def("rub", "Homestead", "Belly rub", { frames: follow(tween([
    [over(STAND, {}), 80, null, 1],
    [{ ...KNEEL, armL: { hand: [-1.0, -7.0, 5.8] }, armR: { hand: [-1.0, -7.0, 5.8] }, face: "happy" }, 140, null, 1],
    ...[0, 1, 2, 3, 4, 5].map((i) => [{ ...KNEEL, armL: { hand: [-1.6 + (i % 2) * 1.6, -8.4, 6.2] }, armR: { hand: [-0.2 - (i % 2) * 1.6, -8.4, 6.2] }, face: i % 3 === 2 ? "excited" : "happy", head: [0.4, 0.1 * (i % 2 ? 1 : -1), 0.05] }, 180, i % 2 ? "rub" : null, 1]),
    [over(STAND, { face: "happy" }), 160, "stand"],
  ])) });

  // ---- food from Mom
  def("eatLeg", "Homestead", "Chicken leg: one giant chomp", { face: S, frames: follow(tween([
    [over(STAND, { armR: { hand: [-0.6, -3.0, 5.0] }, face: "excited" }), 160, null, 1],
    [over(STAND, { armR: { hand: [-2.6, 2.6, 3.4] }, head: [-0.15, 0, 0], face: "shout" }), 120, "inhale", 0],
    [over(STAND, { armR: { hand: [-2.6, 2.4, 3.0] }, head: [0.1, 0, 0], sy: 0.95, face: "happy", mouth: "closed" }), 260, "chomp", 0],
    [over(STAND, { armR: { hand: [3.6, 3.0, 1.4] }, head: [0, 0.2, 0], face: "happy", mouth: "closed", blush: true }), 160, "toss", 1],
    [over(STAND, { armR: { hand: [2.2, -6.6, -0.4] }, face: "happy", mouth: "closed", blush: true, sy: 1.02 }), 300, "gulp"],
  ])) });
  const FLEX = { y: -0.6, lean: -0.04, legL: { foot: [1.4, 0, 0.4] }, legR: { foot: [1.4, 0, -0.2] }, armL: { hand: [3.6, 2.4, 0.6], fist: 1, elbow: 1.2 }, armR: { hand: [3.6, 2.4, 0.6], fist: 1, elbow: 1.2 }, face: "excited", sy: 1.04, sx: 1.06 };
  def("flex", "Homestead", "Flex those big muscles", { face: S, frames: follow(tween([
    [over(STAND, {}), 100, null, 1],
    [{ ...FLEX, sy: 0.96 }, 120, "flex", 1, "back"],
    [FLEX, 520, "sparkle"],
    [{ ...FLEX, head: [-0.1, 0.25, 0.08], armL: { hand: [4.4, 3.4, 0.2], fist: 1, elbow: 1.4 } }, 380, "sparkle"],
    [over(STAND, { face: "happy" }), 160],
  ])) });
  // a slice of pie: a forkful, savour it, then the rest in one happy gulp
  const PLATE = { armL: { hand: [-1.4, -4.6, 4.2] } };
  def("eatPie", "Homestead", "Pie with a fork, then a gulp", { face: S, frames: follow(tween([
    [over(STAND, { ...PLATE, armR: { hand: [-1.0, -4.0, 4.6] }, face: "excited", prop: { kind: "fork" } }), 140, null, 1],
    [over(STAND, { ...PLATE, armR: { hand: [-2.6, 2.4, 3.2] }, head: [-0.08, 0, 0], face: "o", prop: { kind: "fork" } }), 120, "nom", 1],
    [over(STAND, { ...PLATE, armR: { hand: [-1.2, -1.6, 4.0] }, face: "happy", mouth: "closed", blush: true, prop: { kind: "fork" } }), 260, null, 0],
    [over(STAND, { armL: { hand: [-2.8, 2.6, 3.4] }, armR: { hand: [-2.4, 2.2, 3.6] }, head: [-0.25, 0, 0], face: "shout", prop: { kind: "fork" } }), 140, "gulp", 0],
    [over(STAND, { armL: { hand: [-1.8, -4.4, 3.6] }, armR: { hand: [2.2, -6.6, -0.4] }, face: "happy", mouth: "closed", blush: true, sy: 1.03 }), 340, "yum"],
  ])) });
  def("eatFruit", "Homestead", "Crunch a piece of fruit", { face: S, frames: follow(tween([
    [over(STAND, { armR: { hand: [-1.2, -4.0, 4.4] }, face: "excited", prop: { kind: "fruit" } }), 150, null, 1],
    ...[0, 1].flatMap(() => [
      [over(STAND, { armR: { hand: [-2.6, 2.4, 3.2] }, head: [-0.05, 0, 0], face: "grin", prop: { kind: "fruit" } }), 140, "crunch", 0],
      [over(STAND, { armR: { hand: [-1.8, -1.4, 3.8] }, face: "happy", mouth: "closed", blush: true, sy: 1.01, prop: { kind: "fruit" } }), 280, null, 1],
    ]),
    [over(STAND, { armR: { hand: [2.2, -6.6, -0.4] }, face: "happy", mouth: "smile", blush: true }), 260, "yum"],
  ])) });

  // ---- a glass from Mom (milk, water, lemonade, sweet tea: village-core "Mom's rounds"): lift it, tip it back, gulp gulp
  // gulp, lower it with a big satisfied "Ahh!" (a milk mustache, for milk), hand the empty glass back to Mom ("handBack")
  // and wipe his mouth. The glass is prop { kind: "glass", level 1..0, tilt 0..1 (up to tipped right back), stache };
  // after it's handed back, prop { kind: "stache" } (the mustache alone). The renderers colour it from pc.drink.kind
  // (no mustache unless it's milk). About 3.3 s.
  const GLASS = (level, tilt, o = {}) => ({ kind: "glass", level, tilt, ...o });
  const TIPPED = (lv, o = {}) => over(STAND, { armR: { hand: [-2.2, 3.4, 2.8] }, head: [-0.32, 0, 0], lean: -0.06, face: "happy", mouth: "closed", prop: GLASS(lv, 0.92), ...o });
  def("drink", "Homestead", "A glass from Mom: gulp gulp, Ahh!", { face: S, frames: follow(tween([
    [over(STAND, { armR: { hand: [-1.0, -4.2, 4.4] }, face: "excited", prop: GLASS(1, 0) }), 170, null, 1],
    [over(STAND, { armR: { hand: [-2.4, 2.2, 3.6] }, head: [-0.1, 0, 0], face: "o", prop: GLASS(1, 0.45) }), 140, null, 1],
    [TIPPED(0.75), 250, "gulp"],
    [TIPPED(0.5, { sy: 0.985 }), 250, "gulp"],
    [TIPPED(0.25), 250, "gulp"],
    [TIPPED(0, { head: [-0.38, 0, 0] }), 160, null, 1],
    [over(STAND, { armR: { hand: [-1.0, -3.8, 4.6] }, head: [0.04, 0, 0], sy: 1.04, face: "happy", mouth: "shout", blush: true, prop: GLASS(0, 0, { stache: 1 }) }), 560, "ahh"],
    [over(STAND, { armR: { hand: [-0.6, -2.8, 6.6], elbow: 0.2 }, lean: 0.07, face: "happy", mouth: "smile", prop: GLASS(0, 0, { stache: 1 }) }), 340, "handBack", 1],
    [over(STAND, { armR: { hand: [-2.4, 1.8, 3.8] }, head: [0.05, 0.1, 0], face: "happy", mouth: "closed", prop: { kind: "stache", wipe: 1 } }), 260, null, 1],
    [over(STAND, { armR: { hand: [2.2, -6.6, -0.4] }, face: "happy", blush: true }), 260],
  ])) });

  // ---- a worm in his apple! A bite… a little face pops out of the bite, nose to nose… he freezes, then holds it out at
  // arm's length with a shudder and watches what the worm does (events: "crunch", "worm" = it pops out, "eek" = he recoils).
  // The game then has him finish it (eatFruit) or give it back (wormGiveBack). About 3.4 s.
  const ARM_OUT = { hand: [5.5, 0.5, 2.8] };   // straight out to his side at shoulder height (the apple about 11 px out)
  def("wormBite", "Homestead", "A worm in the apple!", { face: S, frames: follow(tween([
    [over(STAND, { armR: { hand: [-1.2, -4.0, 4.4] }, face: "excited", prop: { kind: "fruit" } }), 150, null, 1],
    [over(STAND, { armR: { hand: [-2.6, 2.4, 3.2] }, head: [-0.05, 0, 0], face: "grin", prop: { kind: "fruit" } }), 140, "crunch", 0],
    [over(STAND, { armR: { hand: [-1.8, -1.4, 3.8] }, face: "happy", mouth: "closed", sy: 1.01, prop: { kind: "fruit" } }), 300, null, 1],
    // …what's that? the worm pops out of the bite: nose to nose, frozen
    [over(STAND, { armR: { hand: [-1.6, 0.6, 4.0] }, head: [0.1, 0, 0], face: "o", mouth: "o", prop: { kind: "fruit" } }), 330, "worm", 0],
    [over(STAND, { armR: { hand: [-1.6, 0.6, 4.0] }, head: [0.12, 0, 0.04], face: "o", mouth: "o", eyes: "blink", prop: { kind: "fruit" } }), 120, null, 0],
    [over(STAND, { armR: { hand: [-1.6, 0.6, 4.0] }, head: [0.12, 0, 0], face: "o", mouth: "o", prop: { kind: "fruit" } }), 200, null, 0],
    // EEK: lean back, arm straight out, a shudder
    [over(STAND, { lean: -0.16, y: 0.4, armR: ARM_OUT, armL: { hand: [3.2, 3.4, 1.0] }, head: [-0.2, 0, 0], face: "grit", prop: { kind: "fruit" } }), 150, "eek", 0, "out"],
    ...[0, 1, 2, 3].map((i) => [over(STAND, { lean: -0.14, x: i % 2 ? 0.25 : -0.25, sy: 0.98, armR: ARM_OUT, armL: { hand: [3.2, 3.4, 1.0] }, head: [-0.18, 0, i % 2 ? 0.06 : -0.06], face: "grit", prop: { kind: "fruit" } }), 110, null, 0]),
    // …watching it, eyes on the apple
    [over(STAND, { lean: -0.06, armR: ARM_OUT, head: [0.22, 0, 0.05], face: "o", look: [0.3, 0.8], prop: { kind: "fruit" } }), 650, null, 1],
    [over(STAND, { lean: -0.04, armR: ARM_OUT, head: [0.3, 0, -0.05], face: "o", look: [0.2, 1], prop: { kind: "fruit" } }), 650, null, 1],
    [over(STAND, { armR: { hand: [-1.2, -4.0, 4.4] }, head: [0.05, 0, 0.12], face: "smirk", prop: { kind: "fruit" } }), 300, "shrug"],
  ])) });
  // …or he gives it back: crouches, sets the apple down gently ("place"), stands and waves bye to the worm. About 1.7 s.
  const GIVE_KNEEL = { y: -4.4, lean: 0.4, legL: { foot: [0.8, 0, 2.4] }, legR: { foot: [0.6, 0, -1.4], toe: 0.4 }, head: [0.35, 0, 0], armL: { hand: [1.6, -6.4, 1.6] } };
  def("wormGiveBack", "Homestead", "You can keep it, little guy", { face: S, frames: follow(tween([
    [over(STAND, { armR: { hand: [-1.2, -4.0, 4.4] }, face: "smile", prop: { kind: "fruit" } }), 150, null, 1],
    [{ ...GIVE_KNEEL, armR: { hand: [-0.2, -10.4, 5.0] }, face: "smile", prop: { kind: "fruit" } }, 280, null, 1],
    [{ ...GIVE_KNEEL, armR: { hand: [-0.2, -10.4, 5.2] }, face: "happy" }, 200, "place", 1],
    [over(STAND, { face: "smile" }), 200, null, 1],
    ...[0, 1, 2].map((i) => [over(STAND, { armR: { hand: [i % 2 ? -0.4 : 1.6, 7.0, 1.2] }, head: [0.15, 0, i % 2 ? 0.06 : -0.06], face: "happy", blush: true }), 180, null, 0]),
    [over(STAND, { face: "smile" }), 200],
  ])) });

  // ---- pocketing something: crouch, grab, stuff it in his pocket, a pat (the "pocket" event is the moment it goes in)
  def("pocket", "Homestead", "Pocket it", { frames: follow(tween([
    [over(STAND, {}), 60, null, 1],
    [{ y: -4.4, lean: 0.4, legL: { foot: [0.8, 0, 2.4] }, legR: { foot: [0.6, 0, -1.4], toe: 0.4 }, head: [0.35, 0, 0], armR: { hand: [-0.2, -10.4, 5.0], fist: 0 }, armL: { hand: [1.6, -6.4, 1.6] }, face: "o" }, 110, null, 1],
    [{ y: -4.0, lean: 0.36, legL: { foot: [0.8, 0, 2.4] }, legR: { foot: [0.6, 0, -1.4], toe: 0.4 }, head: [0.3, 0, 0], armR: { hand: [-0.2, -9.8, 4.6], fist: 1 }, armL: { hand: [1.6, -6.4, 1.6] }, face: "smile" }, 90, "grab", 1],
    [over(STAND, { armR: { hand: [2.6, -7.6, -0.2], fist: 1 }, head: [0.15, -0.2, 0], face: "smile" }), 120, "pocket", 1],
    [over(STAND, { armR: { hand: [2.4, -7.2, 0.4] }, face: "happy" }), 90, "pat", 0],
    [over(STAND, { armR: { hand: [2.6, -7.6, 0.2] }, face: "happy" }), 110],
  ])) });
  // ---- throwing something out of his pockets: wind up overhead, fling it forward (event "toss": it leaves his hand), follow through
  def("throwAway", "Homestead", "Throw it away", { frames: follow(tween([
    [over(STAND, {}), 60, null, 1],
    [over(STAND, { lean: -0.12, legR: { foot: [-1.2, 0, -1.6] }, armR: { hand: [1.4, 4.6, -3.4], fist: 1 }, armL: { hand: [2.4, 1.0, 3.0] }, head: [-0.1, 0, 0], face: "grit" }), 150, null, 1, "out"],
    [over(STAND, { lean: 0.22, legR: { foot: [-0.6, 0, -1.2], toe: 0.4 }, armR: { hand: [0.4, 1.4, 6.4], fist: 0 }, armL: { hand: [2.0, -4.0, -1.0] }, face: "shout" }), 70, "toss", 1, "in"],
    [over(STAND, { lean: 0.14, armR: { hand: [0.6, -3.2, 4.6] }, armL: { hand: [2.0, -5.0, -0.6] }, head: [-0.08, 0, 0], face: "happy" }), 200, null, 1],
    [over(STAND, { face: "happy" }), 140],
  ])) });
  // ---- crafting: kneel, whittle a stick, tie it off, a test pluck (events: whittle, tie, twang)
  const KNEELW = { y: -6.0, lean: 0.36, legL: { foot: [0.8, 0, 2.0] }, legR: { foot: [0.6, 1.0, -3.0], toe: 1.0 }, head: [0.42, 0, 0], prop: { kind: "work", hand: "L" } };
  def("craft", "Homestead", "Crafting something", { face: S, frames: follow(tween([
    [over(STAND, { face: "think" }), 120, null, 1],
    [{ ...KNEELW, armL: { hand: [-2.0, -6.6, 4.0] }, armR: { hand: [-1.4, -6.4, 4.4] }, face: "think" }, 160, null, 1],
    ...[0, 1, 2].flatMap(() => [
      [{ ...KNEELW, armL: { hand: [-2.0, -6.6, 4.0] }, armR: { hand: [-0.6, -6.0, 5.6] }, face: "grit" }, 120, "whittle", 1],
      [{ ...KNEELW, armL: { hand: [-2.0, -6.6, 4.0] }, armR: { hand: [-2.6, -7.0, 3.4] }, face: "think" }, 120, null, 1],
    ]),
    ...[0, 1].flatMap(() => [
      [{ ...KNEELW, armL: { hand: [-2.4, -6.0, 4.4] }, armR: { hand: [-1.0, -5.4, 4.6] }, head: [0.5, 0.1, 0.1], face: "o" }, 130, "tie", 1],
      [{ ...KNEELW, armL: { hand: [-1.6, -6.6, 4.0] }, armR: { hand: [-2.4, -6.6, 4.8] }, head: [0.5, -0.1, -0.1], face: "think" }, 130, null, 1],
    ]),
    [{ ...KNEELW, armL: { hand: [-2.0, -5.6, 4.4] }, armR: { hand: [-1.0, -4.6, 5.0] }, head: [0.3, 0, 0], face: "o" }, 160, "twang", 1],
    [over(STAND, { face: "happy" }), 160],
  ])) });
  // ---- the first time he makes something: up in the air with it over his head, elated (events: jump, yay)
  def("celebrate", "Homestead", "Made it! (the first time)", { face: S, frames: follow(tween([
    [{ y: -3.0, lean: 0.1, legL: { foot: [0.8, 0, 0.6] }, legR: { foot: [0.8, 0, 0.2] }, armL: { hand: [0.4, -3.0, 3.4] }, armR: { hand: [0.4, -3.0, 3.4] }, face: "excited", prop: { kind: "overhead" } }, 140, null, 1, "out"],
    [{ y: 4.0, sy: 1.06, legL: { foot: [0.6, 2.4, -0.6], toe: 0.6 }, legR: { foot: [0.6, 2.0, 0.6], toe: 0.6 }, armL: { hand: [6.4, 4.6, 1.4], fist: 1 }, armR: { hand: [6.0, 5.6, 1.8], fist: 1 }, face: "excited", prop: { kind: "overhead" } }, 160, "jump", 1, "out"],
    [{ y: 5.0, sy: 1.04, legL: { foot: [0.6, 3.0, -0.8], toe: 0.6 }, legR: { foot: [0.6, 2.6, 0.8], toe: 0.6 }, armL: { hand: [6.6, 5.0, 1.2], fist: 1 }, armR: { hand: [6.0, 6.0, 1.6], fist: 1 }, face: "happy", mouth: "shout", prop: { kind: "overhead" } }, 240, "yay", 1],
    [{ y: -1.6, sy: 0.95, legL: { foot: [0.8, 0, 0.8] }, legR: { foot: [0.8, 0, -0.2] }, armL: { hand: [6.0, 3.8, 1.6], fist: 1 }, armR: { hand: [6.0, 5.4, 1.8], fist: 1 }, face: "happy", prop: { kind: "overhead" } }, 120, "land", 1],
    [{ y: 0, armL: { hand: [6.4, 4.8, 1.4], fist: 1 }, armR: { hand: [6.0, 5.6, 1.8], fist: 1 }, face: "excited", head: [-0.2, 0, 0.12], prop: { kind: "overhead" } }, 260, null, 1],
    [{ y: 0, armL: { hand: [6.0, 3.4, 1.8], fist: 1 }, armR: { hand: [6.0, 5.6, 1.8], fist: 1 }, face: "happy", head: [-0.2, 0, -0.12], prop: { kind: "overhead" } }, 260, null, 1],
    [over(STAND, { face: "happy" }), 180],
  ])) });
  // ---- the bow: an archer's stance (side-on, feet apart), the bow out in his left hand, the string to his cheek.
  // bowDraw has one frame per stage of the draw (the game picks the frame from how far he's drawn: 0 … 4 = full);
  // bowHold loops at full draw (tiny tremble, tongue out, one eye squinting); bowShoot is the release and lowering.
  const AIM = (d) => ({ lean: 0.04 + 0.04 * d, twist: -0.32 - 0.12 * d, y: -0.6, head: [0.0, 0.32 + 0.08 * d, 0.0], legL: { foot: [0.9, 0, 1.8] }, legR: { foot: [0.7, 0, -1.6] },
    armL: { hand: [-1.4, 1.4, 8.4], fist: 1, elbow: 0.1 }, armR: { hand: [-2.6 - 0.2 * d, 1.4 + 1.8 * d, 7.0 - 6.4 * d], fist: 1, elbow: 0.9 }, prop: { kind: "bowAim", draw: d } });
  def("bowDraw", "Bow", "Draw (one frame per stage)", { frames: [0, 1, 2, 3, 4].map((k) => ({ p: full({ ...AIM(k / 4), face: k < 2 ? "smirk" : k < 4 ? "grit" : "grit", eyes: k >= 3 ? "angry" : null }), d: 1000 })) });
  def("bowHold", "Bow", "Holding at full draw (sweating, tongue out, squinting)", { loop: true, frames: [0, 1, 2, 1].map((i) => ({ p: full({ ...AIM(1), x: [0, 0.15, 0, -0.15][i] * 1, y: -0.6 + (i === 2 ? -0.1 : 0), armL: { hand: [-1.4 + [0, 0.12, 0, -0.12][i], 1.4 + [0, 0.1, 0, -0.1][i], 8.4], fist: 1, elbow: 0.1 }, face: "grit", mouth: "tongue", eyes: "open", eyes2: "blink", brows: "angry" }), d: 130 })) });
  def("bowShoot", "Bow", "Release, follow-through, lower", { frames: follow(tween([
    [{ ...AIM(0), armR: { hand: [-1.0, 2.6, -1.6], fist: 0, elbow: 0.8 }, prop: { kind: "bowAim", draw: 0, snap: 1 }, face: "excited" }, 90, "release", 0],
    [{ ...AIM(0), armR: { hand: [0.6, 2.2, -2.4], fist: 0, elbow: 0.8 }, head: [0.0, 0.3, 0.0], prop: { kind: "bowAim", draw: 0 }, face: "o" }, 160, null, 1],
    [over(STAND, { armL: { hand: [0.6, -6.4, 3.4], fist: 1 }, prop: { kind: "bowLow" }, face: "smile" }), 180],
  ])) });
  def("tryOn", "Homestead", "Trying on what Mom knitted", { face: S, frames: follow(tween([
    [over(STAND, { armL: { hand: [-1.6, -4.0, 4.4] }, armR: { hand: [-1.6, -4.0, 4.4] }, face: "think", head: [0.15, 0.2, 0.1] }), 420, null, 1],
    [over(STAND, { armL: { hand: [0.6, 6.4, 1.6] }, armR: { hand: [0.6, 6.4, 1.6] }, face: "o", head: [-0.1, 0, 0] }), 260, "on", 1],
    [over(STAND, { armL: { hand: [0.4, 4.4, 0.6] }, armR: { hand: [0.4, 4.4, 0.6] }, face: "neutral", head: [-0.05, 0, 0], y: -0.4 }), 200, "wiggle", 1],
    [over(STAND, { armL: { hand: [2.0, -7.4, 1.6] }, armR: { hand: [2.0, -7.4, 1.6] }, face: "sad", head: [0.45, 0.15, 0], look: [0, 1] }), 520, null, 1],
    [over(STAND, { armL: { hand: [2.8, -5.0, 0.6] }, armR: { hand: [2.8, -5.0, 0.6] }, face: "tired", head: [0.1, -0.15, 0.12], y: -0.2 }), 600, "shrug", 1],
    [over(STAND, { armL: { hand: [-2.0, -4.6, 3.8] }, armR: { hand: [-2.0, -4.6, 3.8] }, face: "sad", head: [0.2, 0.3, 0.06] }), 1100, null, 1],
    [over(STAND, { armL: { hand: [1.4, -8.0, 0.6] }, armR: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, face: "smile", blush: true, head: [0.05, 0, 0.08] }), 1200, null, 1],
    [over(STAND, { face: "happy", blush: true }), 500],
  ])) });
  // ---- more idles (fidgets). Common ones first; the rare treats at the end. Events give them their little sounds.
  const IDLE = (name, label, keys) => def(name, "Idle fidgets", label, { face: S, fidget: true, frames: follow(tween(keys)) });
  IDLE("i_stretch", "A big stretch", [
    [over(STAND, {}), 100, null, 1],
    [over(STAND, { armL: { hand: [1.8, 8.0, -0.4], fist: 1 }, armR: { hand: [1.8, 8.0, -0.4], fist: 1 }, lean: -0.1, sy: 1.04, y: 0.4, head: [-0.3, 0, 0], legL: { foot: [0.3, 0.4, 0.4], toe: 0.6 }, legR: { foot: [0.3, 0.4, -0.2], toe: 0.6 }, face: "yawn" }), 500, "stretch", 1],
    [over(STAND, { armL: { hand: [4.0, 5.0, -0.4], fist: 1 }, armR: { hand: [4.0, 5.0, -0.4], fist: 1 }, side: 0.12, face: "tired" }), 300, null, 1],
    [over(STAND, { armL: { hand: [4.0, 5.0, -0.4], fist: 1 }, armR: { hand: [4.0, 5.0, -0.4], fist: 1 }, side: -0.12, face: "happy" }), 300, null, 1],
    [over(STAND, { face: "happy" }), 200],
  ]);
  IDLE("i_clouds", "Watching the clouds", [
    [over(STAND, {}), 100, null, 1],
    [over(STAND, { armR: { hand: [-2.4, 4.4, 3.4] }, head: [-0.45, 0.1, 0], face: "smile", look: [0, -1] }), 700, null, 1],
    [over(STAND, { armR: { hand: [-2.4, 4.4, 3.4] }, head: [-0.45, -0.25, 0.05], face: "o", look: [-0.6, -1] }), 600, "point", 1],
    [over(STAND, { armR: { hand: [-2.0, 4.6, 3.6] }, armL: { hand: [3.4, 4.0, 2.6] }, head: [-0.45, -0.25, 0.05], face: "excited", look: [-0.6, -1] }), 500, null, 1],
    [over(STAND, { face: "smile" }), 200],
  ]);
  IDLE("i_tap", "Tapping his foot", [0, 1, 2, 3, 4, 5].map((i) => [over(STAND, { legL: { foot: [0.7, i % 2 ? 1.2 : 0, 1.3], toe: i % 2 ? 0.6 : 0 }, armL: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, head: [0.05, 0.25 * (i % 2 ? 1 : -1), 0.06], face: "neutral", look: [0.5, 0] }), 180, i % 2 ? null : "tap", 0]).concat([[over(STAND, { face: "smirk" }), 160]]));
  IDLE("i_kick", "Kicking a pebble", [
    [over(STAND, { head: [0.4, 0, 0], face: "think", look: [0, 1] }), 400, null, 1],
    [over(STAND, { legL: { foot: [0.5, 1.6, -2.4] }, lean: -0.05, head: [0.3, 0, 0], face: "smirk" }), 140, null, 1, "in"],
    [over(STAND, { legL: { foot: [0.5, 2.4, 3.4], toe: 0.6 }, lean: 0.08, armR: { hand: [2.6, -4.0, -2.0] }, head: [0.1, 0, 0], face: "excited" }), 160, "kick", 1, "out"],
    [over(STAND, { armR: { hand: [-2.0, 3.6, 3.6] }, head: [-0.2, 0.3, 0], face: "o", look: [0.8, -0.4] }), 500, null, 1],
    [over(STAND, { face: "smile" }), 160],
  ]);
  IDLE("i_fly", "Swatting at a fly", [
    [over(STAND, { head: [0, 0.4, 0], face: "o", look: [1, -0.5] }), 300, "buzz", 1],
    [over(STAND, { head: [0, -0.4, 0], face: "o", look: [-1, -0.5] }), 300, null, 1],
    [over(STAND, { armL: { hand: [3.0, 6.0, 1.6] }, head: [-0.1, 0.2, 0], face: "grit" }), 120, "swat", 0],
    [over(STAND, { armL: { hand: [-1.6, 0.8, 4.6] }, head: [0.1, -0.1, 0], face: "grit" }), 140, null, 1],
    [over(STAND, { armL: { hand: [-1.0, -3.6, 4.0] }, armR: { hand: [-1.0, -3.6, 4.2] }, head: [0.4, 0, 0], face: "think", look: [0, 1] }), 500, null, 1],
    [over(STAND, { head: [-0.2, 0.4, 0], face: "sad", look: [1, -0.8] }), 400, "buzz", 1],
    [over(STAND, { face: "smirk" }), 160],
  ]);
  IDLE("i_pockets", "Checking his pockets", [
    [over(STAND, { armL: { hand: [2.0, -7.2, 1.0] }, armR: { hand: [2.0, -7.2, 1.0] }, head: [0.35, 0.2, 0], face: "think" }), 300, "pat", 1],
    [over(STAND, { armL: { hand: [2.2, -6.8, 1.4] }, armR: { hand: [2.2, -6.8, 1.4] }, head: [0.35, -0.2, 0], face: "think" }), 300, "pat", 1],
    [over(STAND, { armR: { hand: [-1.2, -1.6, 4.4] }, head: [0.25, 0, 0], face: "o", prop: { kind: "pebble", hand: "R" } }), 600, null, 1],
    [over(STAND, { armR: { hand: [2.0, -7.2, 1.0] }, face: "smile" }), 200],
  ]);
  IDLE("i_hum", "Humming and swaying", [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [over(STAND, { side: 0.08 * Math.sin(i * 0.8), head: [0, 0.12 * Math.sin(i * 0.8), 0.14 * Math.sin(i * 0.8)], armL: { hand: [1.9 + 0.4 * Math.sin(i), -7.8, 0.8] }, face: "hum", mouth: "hum" }), 260, i % 2 ? null : "note", 1]).concat([[over(STAND, { face: "happy" }), 160]]));
  IDLE("i_shoe", "Tying a shoe", [
    [over(STAND, { head: [0.4, 0, 0], face: "o", look: [0, 1] }), 300, null, 1],
    [{ ...KNEEL, armR: { hand: [-0.4, -11.0, 4.0] }, armL: { hand: [-0.6, -10.8, 4.2] }, face: "think" }, 200, null, 1],
    ...[0, 1, 2].map((i) => [{ ...KNEEL, armR: { hand: [-0.4 + (i % 2) * 0.8, -10.6, 4.2] }, armL: { hand: [-0.6 - (i % 2) * 0.8, -10.4, 4.4] }, face: "grit" }, 160, "tie", 1]),
    [over(STAND, { face: "proud" }), 200],
  ]);
  IDLE("i_count", "Counting on his fingers", [0, 1, 2, 3].map((i) => [over(STAND, { armL: { hand: [-1.4, -1.6 + i * 0.2, 4.2] }, armR: { hand: [-1.6, -1.2 + i * 0.4, 4.0], fist: i % 2 }, head: [0.2, 0.1, 0.1 * (i % 2 ? 1 : -1)], face: "think", look: [0.4, 0.6] }), 360, "tick", 1]).concat([[over(STAND, { face: "excited" }), 400, "ding"], [over(STAND, { face: "happy" }), 160]]));
  IDLE("i_shadow", "Shadow-boxing", [0, 1, 2, 3, 4].map((i) => [over(STAND, { ...(i % 2 ? { armL: { hand: [-0.6, -2.8, 6.8], fist: 1 }, armR: { hand: [-0.4, -4.4, 3.0], fist: 1 } } : { armR: { hand: [-0.6, -2.8, 6.8], fist: 1 }, armL: { hand: [-0.4, -4.4, 3.0], fist: 1 } }), lean: 0.1, twist: 0.2 * (i % 2 ? 1 : -1), y: -0.4, face: "grit" }), 140, "whoosh", 0]).concat([[over(STAND, { face: "proud" }), 300]]));
  // the rare ones
  IDLE("i_balance", "Balancing on one foot (wobble!)", [
    [over(STAND, { legL: { foot: [0.4, 3.4, 1.2] }, armL: { hand: [5.0, -2.0, 0.6] }, armR: { hand: [5.0, -2.0, 0.6] }, face: "grit" }), 300, null, 1],
    [over(STAND, { legL: { foot: [0.4, 3.4, 1.2] }, armL: { hand: [5.2, -0.4, 0.6] }, armR: { hand: [4.6, -3.4, 0.6] }, side: 0.15, face: "o" }), 260, null, 1],
    [over(STAND, { legL: { foot: [0.4, 3.4, 1.2] }, armL: { hand: [4.6, -3.4, 0.6] }, armR: { hand: [5.2, -0.4, 0.6] }, side: -0.15, face: "o" }), 260, null, 1],
    [over(STAND, { legL: { foot: [0.4, 3.4, 1.2] }, armL: { hand: [5.2, 0.4, 0.6] }, armR: { hand: [4.4, -4.0, 0.6] }, side: 0.24, face: "shout" }), 200, "wobble", 1],
    [over(STAND, { legL: { foot: [1.4, 0, 1.4] }, armL: { hand: [3.0, -4.0, 0.6] }, armR: { hand: [3.0, -4.0, 0.6] }, y: -0.6, face: "excited" }), 200, "plant", 1],
    [over(STAND, { face: "proud" }), 300],
  ]);
  IDLE("i_sneeze", "A sneeze", [
    [over(STAND, { head: [-0.2, 0, 0], face: "o", eyes: "wince" }), 300, null, 1],
    [over(STAND, { head: [-0.35, 0, 0], sy: 1.03, face: "o", eyes: "wince" }), 260, "ahh", 1, "in"],
    [over(STAND, { head: [0.4, 0, 0], lean: 0.25, sy: 0.96, armL: { hand: [-2.2, 2.0, 3.6] }, face: "shout", eyes: "wince" }), 160, "sneeze", 0],
    [over(STAND, { head: [0.1, 0.2, 0.1], face: "dizzy" }), 400, null, 1],
    [over(STAND, { face: "smile", blush: true }), 200],
  ]);
  IDLE("i_hiccup", "Hiccups", [0, 1, 2].flatMap(() => [[over(STAND, { face: "neutral" }), 380, null, 0], [over(STAND, { y: 0.8, sy: 1.04, head: [-0.1, 0, 0], face: "o", eyes: "wide" }), 120, "hic", 0]]).concat([[over(STAND, { armL: { hand: [-2.0, -2.0, 3.6] }, face: "tired" }), 300], [over(STAND, { face: "smile" }), 200]]));
  IDLE("i_cartwheel", "A cartwheel attempt… onto his bottom", [
    [over(STAND, { armL: { hand: [2.0, 7.6, 0.6], fist: 1 }, armR: { hand: [2.0, 7.6, 0.6], fist: 1 }, face: "excited" }), 300, null, 1],
    // (all on the spot: he tips up onto his hands and over… and plops down right where he started)
    [over(STAND, { x: 0, armL: { hand: [5.0, 4.0, 0.6] }, armR: { hand: [5.0, 4.0, 0.6] }, side: 0.45, legR: { foot: [1.4, 4.0, 0.4] }, face: "shout" }), 160, "whoosh", 1],
    [over(STAND, { x: 0, side: 0.9, y: 0.8, armL: { hand: [5.0, 2.0, 0.6] }, armR: { hand: [5.0, 2.0, 0.6] }, legR: { foot: [2.8, 6.0, 0.4] }, legL: { foot: [2.0, 3.0, 0.4] }, face: "o" }), 160, null, 0],
    [{ y: -9.2, lean: -0.15, legL: { foot: [1.2, 0.4, 4.6] }, legR: { foot: [1.0, 0.8, 4.0] }, armL: { hand: [2.4, -6.4, 0.4] }, armR: { hand: [2.4, -6.4, 0.4] }, face: "dizzy" }, 700, "thud", 1],
    [{ y: -9.2, lean: -0.1, legL: { foot: [1.2, 0.4, 4.6] }, legR: { foot: [1.0, 0.8, 4.0] }, armL: { hand: [-1.4, 3.6, 2.6] }, armR: { hand: [2.4, -6.4, 0.4] }, face: "happy", blush: true }, 500, null, 1],
    [over(STAND, { face: "happy" }), 220, "stand"],
  ]);
  // getting sleepy (more and more of these near the end)
  IDLE("i_eyerub", "Rubbing his eyes", [
    [over(STAND, { face: "tired" }), 200, null, 1],
    ...[0, 1, 2].map((i) => [over(STAND, { armL: { hand: [-2.6, 2.0 + (i % 2) * 0.4, 3.6], fist: 1 }, armR: { hand: [-2.4, 2.2 - (i % 2) * 0.4, 3.6], fist: 1 }, head: [0.1, 0, 0.05 * (i % 2 ? 1 : -1)], face: "sleep" }), 200, null, 1]),
    [over(STAND, { head: [0.2, 0, 0.1], y: -0.3, face: "tired" }), 400],
  ]);
  IDLE("i_droop", "Drooping, nodding off… snapping awake", [
    [over(STAND, { head: [0.2, 0, 0], face: "tired" }), 500, null, 1],
    [over(STAND, { head: [0.5, 0, 0.15], y: -0.6, lean: 0.08, face: "sleep" }), 800, null, 1],
    [over(STAND, { head: [0.6, 0, 0.2], y: -0.9, lean: 0.12, armL: { hand: [1.4, -8.8, 0.8] }, armR: { hand: [1.4, -8.8, 0.8] }, face: "sleep" }), 600, null, 0],
    [over(STAND, { head: [-0.15, 0, 0], y: 0.3, face: "o", eyes: "wide" }), 160, "snap", 1],
    [over(STAND, { face: "tired" }), 300],
  ]);
  // ---- the rare idle: Pip whistles GrandPip's tune (looped by the game while the tune plays)
  def("whistle", "Homestead", "Whistles the tune", { face: S, loop: true, frames: follow(Array.from({ length: 8 }, (_, i) => {
    const s = Math.sin(TAU * i / 8);
    return { p: full(over(STAND, { head: [-0.1, 0.12 * s, 0.1 * s], mouth: "o", eyes: i % 4 === 3 ? "happy" : "open", look: [0.4 * s, -0.6], armR: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, legL: { foot: [0.7, i % 4 === 0 ? 1.0 : 0, 1.3], toe: i % 4 === 0 ? 0.5 : 0 }, y: -0.15 * Math.abs(s) })), d: 230, ev: i % 4 === 0 ? "note" : null };
  }), 0.6, true) });
  // ---- humming along to GrandPip's other two tunes (not the theme: no Hoedown for those): the same easy sway and toe-tap
  // as the whistle, its frame picked straight from the song's beat by the game (one sway a bar), so both styles match
  def("bopAlong", "Homestead", "Sways and taps along to the banjo", { face: S, loop: true, frames: follow(Array.from({ length: 8 }, (_, i) => {
    const s = Math.sin(TAU * i / 8);
    return { p: full(over(STAND, { head: [-0.1, 0.12 * s, 0.1 * s], mouth: "o", eyes: i % 4 === 3 ? "happy" : "open", look: [0.4 * s, -0.6], armR: { hand: [2.7, -6.4, -0.7], elbow: 0.9 }, legL: { foot: [0.7, i % 4 === 0 ? 1.0 : 0, 1.3], toe: i % 4 === 0 ? 0.5 : 0 }, y: -0.15 * Math.abs(s) })), d: 230, ev: i === 0 ? "note" : null };
  }), 0.6, true) });
  // ---- the Homestead Hoedown: the theme's line dance (tools/theme-dance.md), the same routine every time. 40 beats at
  // 132 BPM, one pose per eighth note: grapevine right and left (a clap on 4 and 8), heel-toe right and left (hands on
  // hips, a stomp), a spin right and a spin left (arms out, a "ta!" V), a sway with rainbow arms, rolling hands and a point
  // to the sky, a square-dance shuffle, then stomp, stomp, clap-clap and ta-da. An.hoedown(move, t) is the pose for any
  // dancer at beat t of a move (Mom's jig is built from it too, so she and Pip are always on the same step); banjoDance is
  // the 80 frames, which the game picks straight from the song's beat (and it turns pc.dir through the spins).
  //   Keys: feet R/L = [x from the pelvis centre (+ = the dancer's right), lift, forward, toe]; px = the pelvis's shift
  //   (the travel; he never leaves his spot); hands are from the shoulder [out, up, forward]. The L moves mirror the R ones.
  const HOEDOWN = ["vineR", "vineL", "heelToeR", "heelToeL", "spinR", "spinL", "sway", "rollPoint", "shuffle", "finale"];
  const HH = {
    swing: (ph) => ({ armL: { hand: [2.3, -7.6, 0.6 + 2.6 * ph], elbow: 0.35 }, armR: { hand: [2.3, -7.6, 0.6 - 2.6 * ph], elbow: 0.35 } }),   // low, loose, opposite the feet
    both: (a, b = a) => ({ armL: { ...a }, armR: { ...b } }),
    hips: { hand: [2.6, -6.2, -0.9], elbow: 1.3, fist: 1 },          // knuckles on the waist, elbows out
    prep: { hand: [-0.2, -2.4, 4.4], elbow: 0.2 },                    // coming up for the clap
    clap: { hand: [-3.3, 0.6, 5.0], elbow: 0.1 },                    // hands together in front of the chest
    apart: { hand: [-0.4, 0.4, 4.8], elbow: 0.1 },                   // bounced apart on the "&"
    out: { hand: [7.3, 0.8, 0.8], elbow: 0.1 },                       // a twirl: straight out at shoulder height
    outHi: { hand: [7.2, 1.6, 0.8], elbow: 0.1 },
    v: { hand: [6.8, 5.4, 1.4], elbow: 0 },                         // the "ta!" V, palms open
    vHi: { hand: [6.9, 6.0, 1.0], elbow: 0 },
    point: { hand: [6.0, 6.4, 1.6], elbow: 0, fist: 1 },              // up to the sky on the diagonal
    fwd: { hand: [2.2, -2.6, 5.2], elbow: 0.3, fist: 1 },             // the promenade: elbows bent, swinging forward…
    back: { hand: [2.4, -6.8, -2.0], elbow: 0.3, fist: 1 },           // …and back
    mid: { hand: [1.8, -5.4, 1.6], elbow: 0.3, fist: 1 },
  };
  const WHISTLE = { face: "smile", mouth: "o", blush: true }, PROUD = { face: "happy" }, DELIGHT = { face: "happy" }, TA = { face: "excited", eyes: "wide", mouth: "grin" };
  const DREAMY = { face: "hum", mouth: "o" }, GRIN = { face: "excited" }, SHOUT = { face: "happy", mouth: "shout", brows: "up" };
  const HK = {
    // grapevine right: 1 R to the side · 2 L crosses behind · 3 R to the side · 4 L touches beside R, clap
    vineR: [
      { px: 0.6, R: [5.0, 0, 0.4], L: [-3.2, 0, 0.3], y: -0.8, sy: 0.97, side: -0.07, twist: 0.05, head: [0.04, -0.32, -0.06], ...HH.swing(1), ...WHISTLE, hands: "swing", ev: "note" },
      { px: 1.0, R: [3.8, 0, 0.3], L: [0.4, 1.4, -1.2, 0.3], y: -0.2, side: -0.05, twist: 0.02, head: [0, -0.3, -0.04], ...HH.swing(0.3), ...WHISTLE, hands: "swing" },
      { px: 1.4, R: [1.4, 0, 0.5], L: [3.2, 0, -2.2, 0.2], y: -1.2, sy: 0.97, side: -0.02, twist: -0.12, head: [0.06, -0.35, -0.02], ...HH.swing(-1), ...WHISTLE, hands: "swing" },
      { px: 1.7, R: [3.8, 1.4, 0.4, 0.2], L: [1.6, 0, -1.8, 0.1], y: -0.4, side: -0.04, twist: -0.05, head: [0, -0.3, -0.04], ...HH.swing(-0.3), ...WHISTLE, hands: "swing" },
      { px: 2.0, R: [5.0, 0, 0.4], L: [-3.0, 0, 0.2], y: -0.8, sy: 0.97, side: -0.07, twist: 0.05, head: [0.04, -0.32, -0.06], ...HH.swing(1), ...WHISTLE, hands: "swing" },
      { px: 2.1, R: [3.6, 0, 0.3], L: [0.4, 1.3, 0.3, 0.3], y: -0.2, side: -0.05, head: [0, -0.15, -0.04], ...HH.both(HH.prep), ...WHISTLE, hands: "prep" },
      { px: 2.2, R: [2.8, 0, 0.3], L: [-0.4, 0.3, 0.8, 0.7], y: -0.35, side: -0.04, head: [-0.06, 0, -0.08], ...HH.both(HH.clap), ...WHISTLE, eyes: "happy", hands: "clap", ev: "clap" },
      { px: 2.2, R: [2.8, 0, 0.3], L: [-1.2, 1.0, 0.4, 0.3], y: -0.1, head: [0, 0, -0.03], ...HH.both(HH.apart), ...WHISTLE, hands: "apart" },
    ],
    // heel-toe right, hands on hips: 9 R heel forward · 10 R toe back · 11 R heel forward · 12 R stomps beside L
    heelToeR: [
      { px: -0.5, R: [3.9, 0.3, 3.4, -0.7], L: [-2.6, 0, 0.3], y: -0.6, lean: -0.05, side: 0.04, twist: 0.1, head: [0.04, -0.08, 0.05], ...HH.both(HH.hips), ...PROUD, hands: "hips", ev: "tap" },
      { px: -0.4, R: [2.7, 1.2, 0.8, 0.2], L: [-2.6, 0, 0.3], y: -0.3, twist: 0.03, head: [-0.12, -0.04, 0.03], ...HH.both(HH.hips), ...PROUD, hands: "hips" },
      { px: -0.5, R: [2.0, 0.6, -3.0, 0.9], L: [-2.6, 0, 0.3], y: -0.6, lean: 0.06, side: 0.04, twist: -0.06, head: [0.04, -0.04, 0.05], ...HH.both(HH.hips), ...PROUD, hands: "hips", ev: "tap" },
      { px: -0.4, R: [2.7, 1.2, 0.8, 0.2], L: [-2.6, 0, 0.3], y: -0.3, twist: 0.03, head: [-0.12, -0.04, 0.03], ...HH.both(HH.hips), ...PROUD, hands: "hips" },
      { px: -0.5, R: [3.9, 0.3, 3.4, -0.7], L: [-2.6, 0, 0.3], y: -0.6, lean: -0.05, side: 0.04, twist: 0.1, head: [0.04, -0.08, 0.05], ...HH.both(HH.hips), ...PROUD, hands: "hips", ev: "tap" },
      { px: -0.3, R: [2.7, 2.4, 0.8, 0.1], L: [-2.6, 0, 0.3], y: -0.1, sy: 1.02, head: [-0.16, 0, 0], ...HH.both(HH.hips), ...PROUD, hands: "hips" },
      { px: 0, R: [2.7, 0, 0.4], L: [-2.7, 0, 0.3], y: -1.1, sy: 0.93, sx: 1.05, head: [0.12, 0, 0], ...HH.both(HH.hips), ...PROUD, hands: "hips", ev: "stomp" },
      { px: 0.1, R: [2.7, 0, 0.3], L: [-2.7, 0, 0.3], y: -0.3, head: [-0.08, 0, 0], ...HH.both(HH.hips), ...PROUD, hands: "hips" },
    ],
    // spin right: 17 step R and turn · 17-19 three little steps round on the balls of the feet, arms out · 20 "ta!"
    spinR: [
      { px: 0.3, R: [2.3, 0, 0.8, 0.4], L: [-2.6, 0, 0], y: -0.3, twist: 0.2, side: -0.03, head: [0, -0.12, -0.08], ...HH.both(HH.out), ...DELIGHT, hands: "out", spin: 1, ev: "spin" },
      { px: 0.1, R: [2.1, 0, 0.4, 0.5], L: [-1.7, 1.4, 0.3, 0.4], y: 0.2, twist: 0.25, head: [-0.04, -0.12, -0.08], ...HH.both(HH.outHi), ...DELIGHT, hands: "out", spin: 1 },
      { px: 0, R: [2.1, 0, 0.3, 0.5], L: [-2.0, 0, 0.3, 0.5], y: 0.1, twist: 0.25, head: [-0.04, -0.12, -0.08], ...HH.both(HH.out), ...DELIGHT, hands: "out", spin: 1 },
      { px: 0.1, R: [1.7, 1.4, 0.3, 0.4], L: [-2.0, 0, 0.3, 0.5], y: 0.3, twist: 0.25, head: [-0.04, -0.12, -0.08], ...HH.both(HH.outHi), ...DELIGHT, hands: "out", spin: 1 },
      { px: 0, R: [2.0, 0, 0.3, 0.5], L: [-2.0, 0, 0.3, 0.5], y: 0.1, twist: 0.2, head: [-0.04, -0.1, -0.08], ...HH.both(HH.out), ...DELIGHT, hands: "out", spin: 1 },
      { px: -0.1, R: [2.0, 0, 0.3, 0.5], L: [-1.7, 1.2, 0.3, 0.4], y: 0.25, twist: 0.15, head: [-0.04, -0.08, -0.06], ...HH.both(HH.outHi), ...DELIGHT, hands: "out", spin: 1 },
      { px: 0, R: [1.7, 0, 0.4], L: [-1.7, 0, 0.4], y: -0.8, sy: 0.95, sx: 1.03, head: [-0.12, 0, 0], ...HH.both(HH.v), ...TA, hands: "v", spin: 0.4, ev: "ta" },
      { px: 0, R: [1.7, 0, 0.4], L: [-1.7, 0, 0.4], y: 0.2, sy: 1.02, head: [-0.18, 0, 0], ...HH.both(HH.vHi), ...TA, hands: "v", spin: 0.15 },
    ],
  };
  // the sway, feet planted wide: the weight R on 25, L on 26, R on 27, L on 28; rainbow arms over his head, the high end
  // of the arc on the side the weight is on, his head tilting with it
  HK.sway = [1, 0, -1, 0, 1, 0, -1, 0].map((s) => {
    const arm = (sg) => { const w = s * sg; return { hand: [6.6 + (w > 0 ? 0.8 : 0.8) * w, 5.4 - (w > 0 ? 2.2 : -1.2) * Math.abs(w), 1.2], elbow: 0.15 }; };
    return { px: 1.2 * s, R: [3.8 - 1.2 * s, s < 0 ? 0.2 : 0, 0.3, s < 0 ? 0.3 : 0], L: [-3.8 - 1.2 * s, s > 0 ? 0.2 : 0, 0.3, s > 0 ? 0.3 : 0], y: s ? -0.3 : -0.8, side: -0.12 * s,
      head: [-0.05, -0.1 * s, -0.18 * s], armR: arm(1), armL: arm(-1), ...DREAMY, hands: "rainbow", sway: s, ev: s > 0 ? "note" : null };
  });
  // rolling hands (29-31: the fists circle each other in front of his chest, once a beat), knees bouncing; 32 the point
  HK.rollPoint = [0, 1, 2, 3, 4, 5].map((k) => {
    const c = k % 2 ? -1 : 1, on = k % 2 === 0;
    return { px: 0, R: [2.8, 0, 0.3], L: [-2.8, 0, 0.3], y: on ? -0.8 : -0.15, sy: on ? 0.97 : 1, twist: 0.05 * c, head: [on ? 0.1 : -0.04, 0, 0.06 * c],
      armR: { hand: [-2.6, -0.8 + 1.7 * c, 4.6 + 0.8 * c], elbow: 0.9, fist: 1 }, armL: { hand: [-2.6, -0.8 - 1.7 * c, 4.6 - 0.8 * c], elbow: 0.9, fist: 1 }, ...GRIN, hands: "roll" };
  }).concat([
    { px: 0.2, R: [2.8, 0, 0.3], L: [-2.8, 0, 0.3], y: -0.4, side: 0.06, head: [-0.32, -0.25, -0.06], armR: { ...HH.point }, armL: { ...HH.hips }, ...GRIN, hands: "point", ev: "point" },
    { px: 0.2, R: [2.8, 0, 0.3], L: [-2.8, 0, 0.3], y: 0.1, sy: 1.02, side: 0.06, head: [-0.36, -0.25, -0.06], armR: { ...HH.point }, armL: { ...HH.hips }, ...GRIN, hands: "point" },
  ]);
  // the square-dance shuffle: 33 R and 34 L shuffle forward, 35 R and 36 L back to the spot; elbows bent, arms swinging
  HK.shuffle = [
    { R: [2.6, 0, 2.4], L: [-2.6, 0, -0.4, 0.3], y: -0.6, sy: 0.97, lean: 0.08, twist: 0.12, head: [0.05, 0.06, 0.04], armR: { ...HH.back }, armL: { ...HH.fwd } },
    { R: [2.6, 0, 2.0], L: [-2.6, 0.8, 1.0, 0.2], y: -0.1, lean: 0.06, head: [-0.02, 0, 0], ...HH.both(HH.mid) },
    { R: [2.6, 0, 0.4, 0.3], L: [-2.6, 0, 2.4], y: -0.6, sy: 0.97, lean: 0.08, twist: -0.12, head: [0.05, -0.06, -0.04], armR: { ...HH.fwd }, armL: { ...HH.back } },
    { R: [2.6, 0.8, 1.2, 0.2], L: [-2.6, 0, 2.0], y: -0.1, lean: 0.06, head: [-0.02, 0, 0], ...HH.both(HH.mid) },
    { R: [2.6, 0, -1.6, 0.3], L: [-2.6, 0, 1.0], y: -0.6, sy: 0.97, lean: -0.04, twist: -0.12, head: [0.05, -0.06, -0.04], armR: { ...HH.fwd }, armL: { ...HH.back } },
    { R: [2.6, 0, -1.2], L: [-2.6, 0.8, -0.2, 0.2], y: -0.1, lean: -0.03, head: [-0.02, 0, 0], ...HH.both(HH.mid) },
    { R: [2.6, 0, 0], L: [-2.6, 0, -1.2, 0.3], y: -0.6, sy: 0.97, lean: -0.04, twist: 0.12, head: [0.05, 0.06, 0.04], armR: { ...HH.back }, armL: { ...HH.fwd } },
    { R: [2.6, 0, 0.3], L: [-2.6, 0.5, 0.2, 0.2], y: -0.1, head: [-0.02, 0, 0], ...HH.both(HH.mid) },
  ].map((k, i) => ({ px: 0, ...k, ...GRIN, hands: "elbows", ev: i % 2 ? null : "step" }));
  // the finale: 37 stomp R · 38 stomp L (hands on hips) · 39 and 39-& two quick claps up by his face (right, then left,
  // with a tiny hop) · 40 land wide, ta-da! (held to the end of the song)
  const FC = (s) => ({ armR: { hand: [s > 0 ? -3.0 : -5.4, 2.4, 6.0], elbow: 0.2 }, armL: { hand: [s > 0 ? -5.4 : -3.0, 2.4, 6.0], elbow: 0.2 } });
  HK.finale = [
    { px: 0.3, R: [2.7, 0, 0.4], L: [-2.6, 0, 0.3], y: -1.1, sy: 0.93, sx: 1.05, head: [0.14, 0, 0], ...HH.both(HH.hips), ...GRIN, hands: "hips", ev: "stomp" },
    { px: 0.4, R: [2.7, 0, 0.3], L: [-2.4, 2.4, 0.8, 0.1], y: -0.2, head: [-0.06, 0, 0], ...HH.both(HH.hips), ...GRIN, hands: "hips" },
    { px: -0.1, R: [2.7, 0, 0.3], L: [-2.7, 0, 0.4], y: -1.1, sy: 0.93, sx: 1.05, head: [0.14, 0, 0], ...HH.both(HH.hips), ...GRIN, hands: "hips", ev: "stomp" },
    { px: 0, R: [1.9, 0.9, 0.3, 0.2], L: [-1.8, 0, 0.3], y: -0.3, head: [-0.06, 0, 0], ...HH.both({ hand: [-0.6, 1.4, 5.4], elbow: 0.2 }), ...GRIN, hands: "prep" },
    { px: 0, R: [1.7, 0, 0.3], L: [-1.7, 0, 0.3], y: -0.5, head: [-0.1, -0.12, -0.06], ...FC(1), face: "happy", hands: "faceClap", ev: "clap" },
    { px: 0, R: [1.7, 0.8, 0.3, 0.4], L: [-1.7, 0.8, 0.3, 0.4], y: 0.9, sy: 1.03, head: [-0.1, 0.12, 0.06], ...FC(-1), face: "happy", hands: "faceClap", ev: "clap" },
    { px: 0, R: [3.8, 0, 0.5], L: [-3.8, 0, 0.5], y: -1.0, sy: 0.94, sx: 1.04, head: [-0.24, 0, 0], ...HH.both(HH.v), ...SHOUT, hands: "v", ev: "tada" },
    { px: 0, R: [3.8, 0, 0.5], L: [-3.8, 0, 0.5], y: -0.3, sy: 1.01, head: [-0.26, 0, 0], ...HH.both(HH.vHi), ...SHOUT, hands: "v" },
  ];
  // the left-hand moves: the right ones mirrored (the vine left travels back from where the vine right ended)
  const mirrorKey = (k) => ({ ...k, px: -(k.px ?? 0), R: [-k.L[0], ...k.L.slice(1)], L: [-k.R[0], ...k.R.slice(1)], side: -(k.side ?? 0), twist: -(k.twist ?? 0),
    head: k.head ? [k.head[0], -k.head[1], -k.head[2]] : undefined, armL: k.armR, armR: k.armL, spin: -(k.spin ?? 0), sway: -(k.sway ?? 0) });
  HK.vineL = HK.vineR.map((k) => { const m = mirrorKey(k); m.px += HK.vineR[7].px; return m; });
  HK.heelToeL = HK.heelToeR.map(mirrorKey);
  HK.spinL = HK.spinR.map(mirrorKey);
  // a key → a pose (feet from the pelvis centre: the rig's ankles sit at 0.3·x + side·(2.5 + foot[0]))
  const hFoot = (f, sgn, px) => ({ foot: [sgn * (f[0] + 0.7 * px) - 2.5, f[1] ?? 0, f[2] ?? 0.3], toe: f[3] ?? 0 });
  // An.hoedown(move, t) → { pose (partial), hands (what the hands are doing), spin (+1 turning right, −1 left), sway, ev, k }
  An.HOEDOWN = HOEDOWN;
  An.hoedown = (move, t) => {
    const keys = HK[move] ?? HK.finale, k = Math.max(0, Math.min(7, Math.floor((t ?? 0) * 2 + 1e-6))), K = keys[k], px = K.px ?? 0;
    const pose = { x: px, y: K.y ?? 0, sy: K.sy ?? 1, sx: K.sx ?? 1, lean: K.lean ?? 0, side: K.side ?? 0, twist: K.twist ?? 0, head: [...(K.head ?? [0, 0, 0])],
      legR: hFoot(K.R, 1, px), legL: hFoot(K.L, -1, px), armR: { ...K.armR }, armL: { ...K.armL }, face: K.face, blush: K.blush ?? false };
    for (const f of ["eyes", "mouth", "brows"]) if (K[f]) pose[f] = K[f];
    return { pose, hands: K.hands, spin: K.spin ?? 0, sway: K.sway ?? 0, ev: K.ev ?? null, k, move };
  };
  // the move at a song beat (the same table as the shared core's vil.dance: 4 beats a move)
  An.hoedownAt = (beat) => { const b = Math.max(0, Math.min(39.999, beat)), m = Math.floor(b / 4); return { move: HOEDOWN[m], t: b - m * 4 }; };
  def("banjoDance", "Homestead", "The Homestead Hoedown (the theme's dance)", { loop: true,   /* (no fixed facing: the game turns pc.dir for the spins) */ frames: follow(Array.from({ length: 80 }, (_, e) => {
    const h = An.hoedown(HOEDOWN[e >> 3], (e % 8) / 2);
    return { p: full(h.pose), d: 227, ev: h.ev };
  }), 0.6, false) });
  // ---- sneaking at night: big soft steps on tiptoe, hands up, a little grin (same 8-frame cycle as the walk)
  def("tiptoe", "Homestead", "Tiptoe (shh!)", { loop: true, steps: [0, 4], frames: follow(Array.from({ length: 8 }, (_, i) => {
    const ph = i / 8, sw = Math.sin(TAU * ph), up = Math.abs(sw);
    return { p: full({ lean: 0.24, y: 0.4 + up * 0.4, twist: -0.08 * sw, head: [-0.2, 0.08 * sw, 0.05],
      legL: { foot: [0.3, Math.max(0, sw) * 3.0, 2.0 * sw], toe: 0.6 }, legR: { foot: [0.3, Math.max(0, -sw) * 3.0, -2.0 * sw], toe: 0.6 },
      armL: { hand: [-0.6, -3.0, 3.6], elbow: 0.8 }, armR: { hand: [-0.6, -2.6, 3.4], elbow: 0.8 }, face: "smile", mouth: "o" }), d: 150 };
  }), 0.8, true) });

  // ---- the bed, with real covers
  const SEAT = { y: -6.2, lean: -0.04, legL: { foot: [0.6, 0.6, 4.2] }, legR: { foot: [0.6, 0.6, 3.8] }, armL: { hand: [-0.6, -6.8, 3.4] }, armR: { hand: [-0.6, -6.8, 3.4] } };
  const LIE = { rot: [-Math.PI / 2 + 0.02, 0, 0], rotY: 7.5, off: [0, 10, 9], y: -6.5, legL: { foot: [0.3, 0, 0.6] }, legR: { foot: [0.3, 0, 0.4] }, armL: { hand: [1.4, -7.6, 1.2] }, armR: { hand: [-1.6, -6.8, 3.6] }, head: [-0.1, 0.8, 0] };
  // (in bed, the body is turned: "down" is toward his feet; his hands reach down his body for the blanket, then up)
  const GRAB = { ...LIE, lean: 0.25, head: [0.25, 0.5, 0], armL: { hand: [-0.4, -10.4, 3.4] }, armR: { hand: [-0.4, -10.4, 3.4] } };
  const CHIN = { ...LIE, armL: { hand: [-1.8, -2.4, 3.6] }, armR: { hand: [-1.8, -2.6, 3.6] } };
  def("lieDown", "Make yourself at home", "Climb into bed, pull up the covers", { face: "E", frames: follow(tween([
    [over(STAND, { cover: 0 }), 70, null, 0],
    [{ ...SEAT, y: -5.0, face: "smile", cover: 0 }, 90, "sit", 1],
    [{ ...SEAT, y: -5.4, rot: [-0.7, 0, 0], rotY: 7.5, off: [0, 4, 3], legL: { foot: [0.4, 2.5, 4.8] }, legR: { foot: [0.4, 2.5, 4.4] }, face: "smile", cover: 0 }, 90, null, 1],
    [{ ...LIE, sy: 0.97, face: "smile", cover: 0 }, 140, "flop", 1],
    [{ ...GRAB, face: "smile", cover: 0 }, 160, "blanket", 1],
    [{ ...GRAB, armL: { hand: [-0.8, -7.6, 3.6] }, armR: { hand: [-0.8, -7.6, 3.6] }, face: "smile", cover: 0.35 }, 120, "rustle", 1, "lin"],
    [{ ...CHIN, head: [-0.1, 0.8, 0], face: "smile", cover: 0.85 }, 120, null, 1, "out"],
    [{ ...CHIN, face: "happy", cover: 1, rot: [-Math.PI / 2 + 0.02, 0.0, 0.06] }, 130, "snuggle", 1],
    [{ ...CHIN, face: "happy", cover: 1, rot: [-Math.PI / 2 + 0.02, 0.0, -0.06] }, 130, null, 1],
    [{ ...CHIN, face: "hum", cover: 1 }, 260, null],
  ])) });
  def("lieIdle", "Make yourself at home", "In bed · cosy, breathing", { face: "E", loop: true, frames: Array.from({ length: 4 }, (_, i) => ({ p: full({ ...CHIN, sx: 1 + (i === 1 || i === 2 ? 0.02 : 0), face: i === 3 ? "neutral" : "smile", eyes: i === 2 ? "blink" : null, cover: 1 }), d: 400 })) });
  def("lieSleep", "Make yourself at home", "In bed · asleep under the covers", { face: "E", loop: true, frames: Array.from({ length: 4 }, (_, i) => ({ p: full({ ...CHIN, sx: 1 + (i === 1 || i === 2 ? 0.025 : 0), face: "sleep", head: [-0.1, 0.7, 0.1], cover: 1, breath: i === 1 || i === 2 ? 1 : 0 }), d: 520 })) });
  def("getUp", "Make yourself at home", "Wake, throw back the covers, hop out", { face: "E", frames: follow(tween([
    [{ ...CHIN, face: "sleep", cover: 1 }, 100, null, 1],
    [{ ...LIE, armL: { hand: [1.0, 3.0, 1.0], fist: 1 }, armR: { hand: [1.0, 3.0, 1.0], fist: 1 }, face: "yawn", cover: 1 }, 300, "yawn", 1],
    [{ ...GRAB, armL: { hand: [-2.0, -4.0, 4.0] }, armR: { hand: [-0.8, -5.0, 3.8] }, face: "smile", cover: 0.9 }, 90, "covers", 0],
    [{ ...GRAB, armL: { hand: [3.0, -9.0, 3.0] }, armR: { hand: [3.4, -9.6, 2.6] }, face: "excited", cover: 0 }, 110, "whoosh", 1, "out"],
    [{ ...SEAT, y: -5.4, rot: [-0.5, 0, 0], rotY: 7.5, off: [0, 3, 2], legL: { foot: [0.4, 1.5, 4.6] }, legR: { foot: [0.4, 1.5, 4.2] }, face: "tired", cover: 0 }, 110, null, 1],
    [{ ...SEAT, y: -5.0, armL: { hand: [1.6, 8.0, -0.6], fist: 1 }, armR: { hand: [1.6, 8.0, -0.6], fist: 1 }, head: [-0.3, 0, 0], face: "yawn", cover: 0 }, 380, "yawn", 1],
    [over(STAND, { face: "smile", cover: 0 }), 100, "stand"],
  ])) });
  // the chair, redone so both styles share it (same as Dayspring's, with a happy settle)
  def("sitIdle", "Make yourself at home", "Sitting · swinging legs", { loop: true, frames: follow(Array.from({ length: 8 }, (_, i) => {
    const s = Math.sin(TAU * i / 8);
    return { p: full({ ...SEAT, legL: { foot: [0.6, 0.6 + 0.6 * Math.max(0, s), 4.2 + 1.2 * s] }, legR: { foot: [0.6, 0.6 + 0.6 * Math.max(0, -s), 3.8 - 1.2 * s] }, head: [0, [0, 0.2, 0.4, 0.3, 0, -0.2, -0.35, -0.2][i], 0.04], look: [[0, 0.4, 1, 0.6, 0, -0.4, -1, -0.5][i], 0], face: i === 2 || i === 3 ? "hum" : "smile" }), d: 220 };
  }), 0.6, true) });

  // ---- digging with the shovel (treasure.js): one scoop, looped (~1.1 s). Facing the camera (both styles). Ready, plant
  // the blade ("plant": the soft "chff"), foot up on the blade and push ("push"), step down as it sinks, pry the handle
  // back (a load of dirt on the blade), heave it off to his left ("scoop": the clods fly), and round again.
  // prop { kind: "shovel", dirt 0..1 }: the shovel runs from his right hand (the D-grip end) down through his left.
  if (R.PAL && !R.PAL.dirt) { Object.assign(R.PAL, { dirt: ["#b48a5c", "#8e6640", "#6a4a2e", "#46301e"], spade: ["#f0f2f8", "#c4c8d4", "#8c92a4", "#565c6e"] }); R.rebuildPalette?.(); }
  const SHV = (dirt = 0, dir = [0, -1, 0.12]) => ({ kind: "shovel", dirt, dir });
  const DIG_READY = over(STAND, { lean: 0.1, y: -0.4, armR: { hand: [-4.6, -3.8, 3.6], fist: 1 }, armL: { hand: [-4.6, -7.2, 3.8], fist: 1 }, head: [0.25, 0, 0], face: "smile", prop: SHV(0) });
  const DIG_PLANT = over(STAND, { lean: 0.2, y: -1.0, armR: { hand: [-4.6, -5.4, 4.0], fist: 1 }, armL: { hand: [-4.6, -8.4, 4.2], fist: 1 }, head: [0.32, 0, 0], face: "grit", prop: SHV(0, [0, -1, 0.22]) });
  const DIG_PUSH = over(STAND, { lean: 0.14, y: -0.2, legR: { foot: [-1.6, 3.4, 4.4], toe: 0 }, armR: { hand: [-4.6, -5.0, 4.0], fist: 1 }, armL: { hand: [-4.6, -8.0, 4.2], fist: 1 }, head: [0.3, 0, 0], face: "grit", prop: SHV(0, [0, -1, 0.22]) });
  const DIG_STEP = over(STAND, { lean: 0.18, y: -1.5, legR: { foot: [-1.6, 2.0, 4.4], toe: 0 }, armR: { hand: [-4.6, -5.8, 4.0], fist: 1 }, armL: { hand: [-4.6, -8.8, 4.2], fist: 1 }, head: [0.34, 0, 0], face: "oof", prop: SHV(0, [0, -1, 0.25]) });
  const DIG_PRY = over(STAND, { lean: -0.06, y: -0.9, armR: { hand: [-4.0, -7.4, 1.6], fist: 1 }, armL: { hand: [-4.6, -6.8, 4.6], fist: 1 }, head: [0.22, 0, 0], face: "grit", prop: SHV(1, [0, -0.72, 0.7]) });
  const DIG_HEAVE = over(STAND, { twist: -0.42, lean: -0.1, y: 0, armR: { hand: [-3.0, -7.4, 2.6], fist: 1 }, armL: { hand: [2.0, -2.6, 4.0], fist: 1 }, head: [0.05, -0.25, 0], face: "excited", prop: SHV(0, [-0.75, 0.55, 0.35]) });
  def("dig", "Homestead", "Dig with the shovel", { face: S, loop: true, frames: follow(tween([
    [DIG_READY, 90, null, 1],
    [DIG_PLANT, 100, "plant", 1],
    [DIG_PUSH, 130, "push", 0],
    [DIG_STEP, 100, "chff", 1],
    [DIG_PRY, 100, null, 1, "out"],
    [DIG_HEAVE, 120, "scoop", 1],
    [An.mix(DIG_HEAVE, DIG_READY, 0.6), 80],
  ]), 0.6, true) });
  // the shovel itself (both hands on it): an ash handle with a D-grip, a steel blade, dirt heaped on it while p.dirt > 0.5
  if (R.PropShapes && R.KIT) R.PropShapes.shovel = (ctx, pr, sk) => {
    const K = R.KIT, M3 = K.MAT, G = K.G, { add, sub, mulS, norm, cross, len } = K;
    // along pr.dir (the body's frame: x his right, y up, z ahead), through the middle of his two hands
    const mid = mulS(add(sk.sides.R.wr, sk.sides.L.wr), 0.5), d = norm(K.mv(sk.T.M, pr.dir ?? [0, -1, 0.12]));
    let side = cross(d, [0, 0, 1]); if (len(side) < 0.2) side = cross(d, [1, 0, 0]); side = norm(side);
    const nrm = norm(cross(side, d)), M = [side[0], d[0], nrm[0], side[1], d[1], nrm[1], side[2], d[2], nrm[2]];
    const top = sub(mid, mulS(d, 5.2)), neck = add(mid, mulS(d, 7.0)), bc = add(mid, mulS(d, 9.4));
    K.capsule(ctx.B, ctx.cam, top, neck, 0.7, 0.7, () => M3.boots ?? M3.cane, G.gear, [0, 0, 1], { hi: 0.4, dbias: 1.6 });
    K.capsule(ctx.B, ctx.cam, add(top, mulS(side, -1.1)), add(top, mulS(side, 1.1)), 0.6, 0.6, () => M3.boots ?? M3.cane, G.gear, [0, 0, 1], { dbias: 1.7 });   // the D-grip's bar
    K.blob(ctx.B, ctx.cam, bc, [2.0, 2.7, 0.42], M, () => M3.spade, G.gear, { hi: 0.55, dbias: 1.7 });
    if ((pr.dirt ?? 0) > 0.5) K.blob(ctx.B, ctx.cam, add(bc, mulS(nrm, 0.9)), [1.7, 1.9, 1.0], M, () => M3.dirt, G.gear, { hi: 0.3, dbias: 1.0 });
  };

  // the full list in order (for the viewers and the 2D style's coverage check)
  An.list = () => Object.keys(A);
  // how long an anim lasts and where a moment falls in it (the 2D style uses these so it matches 3D frame for frame)
  An.total = (name) => (A[name]?.frames ?? []).reduce((s, f) => s + f.d, 0);
  An.progress = (name, fi, at) => { const fr = A[name]?.frames ?? []; let s = 0; for (let i = 0; i < Math.min(fi, fr.length); i++) s += fr[i].d; const T = An.total(name) || 1; return Math.min(1, (s + (at ?? 0)) / T); };
})(typeof window !== "undefined" ? window : globalThis);
// ---- the juice pass: Pip's quirky moves (idles, fidgets, emotes, homestead moves) get a little anticipation squash
// before they start, a springy overshoot-and-settle when they end, and an extra eased in-between on the longer holds,
// so they bounce instead of popping. Total durations are unchanged (both styles stay frame-for-frame in sync).
(function (root) {
  "use strict";
  const Pip = root.Pip, An = Pip.Anims, A = An.all, R = Pip.Rig;
  const io = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const with_ = (p, o) => ({ ...p, ...o });
  const juicy = (a) => a && !a.loop && (a.fidget || a.emote || /^(i_|f_|e_)/.test(a.name) || ["pat", "rub", "eatLeg", "flex", "eatPie", "eatFruit", "drink", "pocket", "craft", "celebrate", "tryOn", "wave", "laugh", "hop", "shy", "proud", "scratch", "lookAround"].includes(a.name));
  for (const name of Object.keys(A)) {
    const a = A[name]; if (!juicy(a) || a.juiced || !a.frames?.length) continue;
    const fr = a.frames, total = fr.reduce((s, f) => s + f.d, 0);
    const out = [];
    // anticipation: a quick little squash on the way in (borrowed from the first frame's time)
    const f0 = fr[0], take = Math.min(70, Math.round(f0.d * 0.45));
    if (take >= 40) { out.push({ p: with_(f0.p, { sy: (f0.p.sy ?? 1) * 0.965, sx: (f0.p.sx ?? 1) * 1.025, y: (f0.p.y ?? 0) - 0.35 }), d: take }); out.push({ ...f0, d: f0.d - take }); }
    else out.push(f0);
    // eased in-betweens on the long holds between two different poses
    for (let i = 1; i < fr.length; i++) {
      const prev = fr[i - 1], f = fr[i];
      if (prev.d >= 220 && !prev.ev) {
        const last = out[out.length - 1], half = Math.round(last.d * 0.3);
        last.d -= half; const m = An.mix(prev.p, f.p, io(0.35)); if (prev.p.cover != null) m.cover = prev.p.cover; out.push({ p: m, d: half });
      }
      out.push(f);
    }
    // overshoot and settle at the end (a tiny stretch up, then a soft land), borrowed from the last frame's time
    const fl = out[out.length - 1];
    if (fl.d >= 140) {
      const a1 = Math.round(fl.d * 0.25), a2 = Math.round(fl.d * 0.2);
      fl.d -= a1 + a2;
      out.push({ p: with_(fl.p, { sy: (fl.p.sy ?? 1) * 1.025, sx: (fl.p.sx ?? 1) * 0.985, y: (fl.p.y ?? 0) + 0.25 }), d: a1 });
      out.push({ p: with_(fl.p, { sy: (fl.p.sy ?? 1) * 0.99, sx: (fl.p.sx ?? 1) * 1.008 }), d: a2 });
    }
    // keep the exact same length (rounding)
    const diff = total - out.reduce((s, f) => s + f.d, 0); out[out.length - 1].d += diff;
    a.frames = out; a.juiced = true;
  }
})(typeof window !== "undefined" ? window : globalThis);

// ---- Dawnbringer (the sword: sword.js, tools/treasure-spec.md "The sword"): the 3-hit combo, an air slash, and the
// moment he first lifts it to the sky. Both styles play these frames: the 3D rig draws the poses (the sword's weapon
// entry in engine/rig.js), the 2D style maps each anim's progress to its own drawings (art2d/pip-art.js sword1/2/3).
// p.sw (0..1) marks the frames of a swing (the shared swing trail follows the blade tip through them); p.weapon.glow is
// the enchanted blade; p.rot spins him round (the third hit's spin); p.spin (0..1) is how far round (for the 2D views).
//   swordSlash1 · a quick horizontal slash   swordSlash2 · a rising backhand   swordSlash3 · a spin and an enchanted
//   overhead strike (the finisher)   swordAir · a slash in the air   swordRaise · the first time: point it at the sky
(function (root) {
  "use strict";
  const Pip = root.Pip, An = Pip.Anims, A = An?.all, R = Pip.Rig;
  if (!An || !R) return;
  const TAU = Math.PI * 2, full = (p) => R.pose(p), over = An.over;
  const io = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)), out = (t) => 1 - (1 - t) * (1 - t);
  const EASE = { io, out, lin: (t) => t, in: (t) => t * t };
  // (the sword's kind and its glow ride along; its direction and glow blend between the keys)
  function tween(keys) {
    const res = [];
    for (let i = 0; i < keys.length; i++) {
      const [p, d, ev, n = 0, e = "io"] = keys[i];
      res.push({ p: full(p), d, ev });
      const nx = keys[i + 1];
      if (nx && n) for (let k = 1; k <= n; k++) {
        const m = An.mix(p, nx[0], EASE[e](k / (n + 1)));
        if (p.weapon && nx[0].weapon) m.weapon = { kind: "sword", at: "hand", dir: m.weapon.dir, glow: m.weapon.glow, over: m.weapon.over, scale: m.weapon.scale };
        res.push({ p: m, d: Math.round(d * 0.8) });
      }
    }
    return res;
  }
  function follow(frames, k = 1) {
    const head = (p) => [p.x + Math.sin(p.lean) * 9, p.y * p.sy + Math.cos(p.lean) * 9, Math.sin(p.lean) * 6];
    return frames.map((f, i) => {
      const prev = frames[i - 1] ?? f, a = head(prev.p), b = head(f.p), v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], p = { ...f.p };
      p.hair = [(p.hair?.[0] ?? 0) - v[0] * 0.5 * k, (p.hair?.[1] ?? 0) - v[1] * 0.45 * k, (p.hair?.[2] ?? 0) - v[2] * 0.5 * k];
      p.hem = [(p.hem?.[0] ?? 0) - v[0] * 0.5 * k, (p.hem?.[1] ?? 0) - v[2] * 0.6 * k];
      p.tail = [(p.tail?.[0] ?? 0) - v[0] * 0.6 * k, (p.tail?.[1] ?? 0) - v[1] * 0.5 * k, (p.tail?.[2] ?? 0) - v[2] * 0.6 * k];
      return { ...f, p };
    });
  }
  function smears(frames) {
    return frames.map((f, i) => {
      const p = f.p; if (!p.smearArm) return f;
      const prev = frames[i - 1]?.p ?? p, at = (q) => R._skeleton(R.pose(q)).sides[p.smearArm].wr;
      return { ...f, p: { ...p, smear: [[at(prev), at(p), 2.6]] } };
    });
  }
  const def = (name, label, o) => { A[name] = { name, group: "Dawnbringer", label, loop: false, ...o }; };
  const SW = (dir, glow = 0) => ({ kind: "sword", at: "hand", dir, glow });
  const READY = { lean: 0.1, y: -0.8, legL: { foot: [0.6, 0, 2.4] }, legR: { foot: [0.7, 0, -2.0] }, armL: { hand: [0.8, -5.6, 2.6], fist: 1 }, armR: { hand: [0.8, -4.2, 3.6], fist: 1 }, weapon: SW([0.2, 0.25, 1]), face: "grit", sw: 0 };
  const TWO = (hand, o = {}) => ({ armR: { hand, fist: 1 }, armL: { hand: [hand[0] + 0.4, hand[1] - 0.7, hand[2] + 0.2], fist: 1 }, ...o });
  // 1 · a quick horizontal slash, right to left
  def("swordSlash1", "Slash (combo 1)", { frames: follow(smears(tween([
    [over(READY, { twist: -0.62, y: -1.0, armR: { hand: [3.0, -1.2, -0.6], fist: 1, elbow: 0.4 }, armL: { hand: [-0.4, -4.6, 3.2], fist: 1 }, weapon: SW([0.9, 0.15, -0.45]), sw: 0 }), 80, "windup", 1, "out"],
    [over(READY, { twist: 0.1, lean: 0.18, armR: { hand: [1.2, -2.0, 6.8], fist: 1 }, weapon: SW([0.35, 0.05, 1]), face: "shout", sw: 1, smearArm: "R" }), 40, "active", 0],
    [over(READY, { twist: 0.55, lean: 0.22, y: -1.1, armR: { hand: [-2.8, -2.6, 5.0], fist: 1 }, weapon: SW([-0.95, 0.0, 0.35]), face: "shout", sw: 1 }), 60, null, 0],
    [over(READY, { twist: 0.7, lean: 0.2, y: -1.2, armR: { hand: [-3.6, -3.4, 3.4], fist: 1 }, weapon: SW([-0.85, -0.1, -0.5]), sw: 0.6 }), 90, null, 1],
    [READY, 110],
  ]))) });
  // 2 · a rising backhand, low left to high right
  def("swordSlash2", "Rising backhand (combo 2)", { frames: follow(smears(tween([
    [over(READY, { twist: 0.6, y: -1.3, lean: 0.2, armR: { hand: [-3.2, -4.4, 3.4], fist: 1 }, armL: { hand: [0.6, -5.0, 2.0], fist: 1 }, weapon: SW([-0.8, -0.55, -0.1]), sw: 0 }), 80, "windup", 1, "out"],
    [over(READY, { twist: 0.0, lean: 0.15, y: -0.6, armR: { hand: [0.6, -1.2, 6.8], fist: 1 }, weapon: SW([0.25, 0.35, 1]), face: "shout", sw: 1, smearArm: "R" }), 40, "active", 0],
    [over(READY, { twist: -0.5, lean: 0.05, y: -0.2, armR: { hand: [3.0, 1.6, 3.6], fist: 1 }, weapon: SW([0.75, 0.6, -0.1]), face: "shout", sw: 1 }), 60, null, 0],
    [over(READY, { twist: -0.6, y: -0.4, armR: { hand: [3.2, 2.8, 1.4], fist: 1 }, weapon: SW([0.45, 0.85, -0.45]), sw: 0.6 }), 90, null, 1],
    [READY, 110],
  ]))) });
  // 3 · the finisher: the blade lights up, he spins round with it out, leaps, and brings it down overhead (enchanted)
  const ROT = (k) => [0, k * TAU, 0];
  const SPIN = (k, o = {}) => over(READY, { rot: ROT(k), spin: k, twist: 0.05, lean: 0.12, y: -1.2, armR: { hand: [4.6, -1.4, 2.2], fist: 1 }, armL: { hand: [-1.6, -4.4, 2.4], fist: 1 }, weapon: SW([1, 0.08, 0.3], 1), face: "shout", sw: 1, ...o });
  def("swordSlash3", "Spin + enchanted overhead strike (finisher)", { frames: follow(smears(tween([
    [over(READY, { y: -1.6, sy: 0.97, twist: -0.4, armR: { hand: [2.6, -2.8, 2.4], fist: 1 }, armL: { hand: [-0.2, -4.4, 3.6], fist: 1 }, weapon: SW([1, 0.2, 0.1], 0.5), face: "grit", sw: 0 }), 110, "charge", 0],
    [SPIN(0), 50, "spin", 0], [SPIN(0.25), 50, null, 0], [SPIN(0.5), 50, null, 0], [SPIN(0.75), 50, null, 0],
    [over(READY, { rot: ROT(1), spin: 1, y: 0.6, sy: 1.04, lean: -0.2, ...TWO([-1.4, 7.4, 0.4]), weapon: SW([0.15, 0.75, -0.65], 1), face: "grit", hair: [0, 0.6, 0], sw: 0.2 }), 120, "swish", 0],
    [over(READY, { rot: ROT(1), spin: 1, lean: 0.38, y: -1.9, sy: 0.94, sx: 1.04, ...TWO([-0.6, -2.4, 7.2]), weapon: SW([0, -0.55, 1], 1), face: "shout", sw: 1, smearArm: "R" }), 45, "active", 0],
    [over(READY, { rot: ROT(1), spin: 1, lean: 0.42, y: -2.3, sy: 0.93, sx: 1.05, ...TWO([-0.6, -3.2, 7.0]), weapon: SW([0, -0.72, 0.72], 1), face: "shout", hair: [0, -1.2, 0.6], sw: 1 }), 170, "slam", 0],
    [over(READY, { rot: ROT(1), spin: 1, lean: 0.25, y: -1.4, armR: { hand: [0.8, -4.0, 4.4], fist: 1 }, armL: { hand: [1.6, -6.4, 1.0] }, weapon: SW([0.3, -0.3, 1], 0.6), face: "smirk", sw: 0 }), 150, null, 1],
    [over(READY, { rot: ROT(1), spin: 1, weapon: SW([0.2, 0.25, 1], 0.2), face: "smirk" }), 150],
  ]))) });
  // in the air: the club's air chop with the sword (a simple slash down), else the first slash
  {
    const base = A.ac_swing ?? A.swordSlash1;
    def("swordAir", "Air slash", { frames: base.frames.map((f) => ({ ...f, p: { ...f.p, weapon: f.p.weapon ? { ...f.p.weapon, kind: "sword" } : SW([0.3, 0, 1]), sw: f.ev === "active" ? 1 : f.p.sw ?? 0 } })) });
    const fr = A.swordAir.frames, ai = fr.findIndex((f) => f.ev === "active"); if (ai >= 0 && fr[ai + 1]) fr[ai + 1].p.sw = 1;
  }
  // the first time he holds it: he looks down at it in wonder, lifts it up past his side, and then, both fists on the
  // hilt, thrusts it straight up over his head, He-Man style, point to the sky, as the light comes (sword.js swordMoment).
  // (Cartoon cheats so the sword is the star: his arms stretch (reach) to get both hands up over his big head, the hands
  // and the sword are drawn over his head (over), the sword grows a little (scale) at the peak, and the cell is taller
  // (tall) so the blade stays in the picture. The 2D style's swordRaise is drawn the same way: art2d/pip-art.js.)
  const SWR = (dir, glow, over, scale) => ({ ...SW(dir, glow), over, scale });
  const RAISE = (k, o = {}) => ({ tall: 16, y: -0.2 + 0.6 * k, sy: 1 + 0.03 * k, lean: -0.06 * k, legL: { foot: [0.6, 0, 0.4] }, legR: { foot: [0.6, 0, -0.2] },
    armR: { hand: [1.8 - 6.8 * k, -3.0 + 28.5 * k, 4.0 - 4.8 * k], fist: 1, reach: 1 + 2.3 * k, elbow: 2.5 * k, over: 30 * k },
    armL: { hand: [-3.6 - 1.4 * k, -3.6 + 27.5 * k, 4.2 - 5.0 * k], fist: 1, reach: 1 + 2.3 * k, elbow: 2.5 * k, over: 30 * k },
    weapon: SWR([0.4 - 0.4 * k, 1, 0.25 - 0.2 * k], 0.25 + 0.75 * k, 30 * k, 1 + 0.25 * k), head: [-0.12 + 0.06 * k, 0, 0], face: "wonder", look: [0, -0.4 - 0.4 * k], ...o });
  // (on the way up: the sword hand comes up past his side, the other hand rising to meet it)
  const LIFT = RAISE(0.55, { armR: { hand: [4.5, 10.5, 2.5], fist: 1, reach: 1.25, over: 30 }, armL: { hand: [5.5, 4.5, 2.6], fist: 1, reach: 1.1, elbow: 1, over: 0 }, weapon: SWR([0.22, 1, 0.12], 0.6, 30, 1.1) });
  // (and back down past his side, the light fading)
  const LOWER = RAISE(0.55, { armR: { hand: [4.5, 10.5, 2.5], fist: 1, reach: 1.25, elbow: 0, over: 30 }, armL: { hand: [5.5, 4.5, 2.6], fist: 1, reach: 1.1, elbow: 1, over: 0 }, weapon: SWR([0.22, 1, 0.12], 0.8, 30, 1.1), y: 0.3, face: "happy", look: [0, -0.4] });
  const DOWN = (o) => over(An.STAND, { tall: 16, ...o, armL: { reach: 1, elbow: 0, over: 0, ...o.armL }, armR: { reach: 1, elbow: 0, over: 0, ...o.armR } });
  def("swordRaise", "Dawnbringer! (lift it to the sky)", { face: "S", frames: follow(tween([
    [RAISE(0, { head: [0.18, 0, 0], look: [0, 0.4] }), 450, "behold", 2, "io"],
    [RAISE(0.15), 300, null, 2, "in"],
    [LIFT, 380, "lift", 2, "out"],
    [RAISE(1), 260, "peak", 0],
    [RAISE(1, { y: 0.55, sy: 1.035 }), 300, null, 1],
    [RAISE(1, { y: 0.4 }), 300, null, 1],
    [RAISE(1, { y: 0.6, face: "excited" }), 300, "shine", 0],
    [LOWER, 240, null, 0],
    [DOWN({ armR: { hand: [0.6, -4.0, 4.0], fist: 1 }, weapon: SWR([0.1, 0.9, 0.4], 0.5, 0, 1), face: "happy" }), 260, null, 1],
    [DOWN({ armR: { hand: [0.8, -4.2, 3.6], fist: 1 }, weapon: SWR([0.2, 0.3, 1], 0.2, 0, 1), face: "smile" }), 260],
  ]), 0.6) });

  // ---- the swing trail, shared by both styles: where the blade's tip is in each frame (body space: x his right, y up,
  // z forward, in rig units ≈ world px), after his spin. Worked out once per frame, then kept (a fixed, small table).
  const tips = new Map();
  An.swordTip = (name, fi) => {
    const key = name + "|" + fi; if (tips.has(key)) return tips.get(key);
    const f = A[name]?.frames?.[fi]; if (!f?.p?.weapon) { tips.set(key, null); return null; }
    const p = R.pose(f.p), sk = R._skeleton(p), s = sk.sides.R, K = R.KIT;
    const fwd = K.norm(K.sub(s.wr, s.el)), grip = K.add(s.wr, K.mulS(fwd, 1.2));
    const d = f.p.weapon.dir ?? [0.25, -0.75, 0.6], ax = K.norm(K.mv(sk.T.M, d));
    const sc = f.p.weapon.scale > 0 ? f.p.weapon.scale : 1;   // (a bigger sword for the big moment: engine/rig.js w.scale)
    let tip = K.add(grip, K.mulS(ax, 15 * sc)), base = K.add(grip, K.mulS(ax, 2.2 * sc));
    const yaw = p.rot?.[1] ?? 0;
    if (yaw) { const RY = K.Ry(yaw), ry = p.rotY ?? 7, sp = (q) => K.add(K.mv(RY, [q[0], q[1] - ry, q[2]]), [0, ry, 0]); tip = sp(tip); base = sp(base); }
    const r = { tip, base, sw: f.p.sw ?? 0, glow: f.p.weapon.glow ?? 0 };
    tips.set(key, r); return r;
  };
})(typeof window !== "undefined" ? window : globalThis);
