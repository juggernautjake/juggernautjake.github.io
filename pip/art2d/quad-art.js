// The four-legged family in the old (2D) style: Biscuit the hound and the two cats, drawn from a little skeleton so
// they really walk, trot and run (every leg on its own phase, the body bobbing, the head nodding, the tail swaying,
// the ears flopping behind the motion) in every direction, and take every posture their acts need (sit, lie, nap,
// belly-up, beg, play-bow, pounce…). Flat colours with one shade and a light from the upper left, a 1px dark outline.
//   Quad.frame(n) → { c: canvas, ax, ay }      (n: an npc from the shared village core; n.gait 0..1 drives the legs)
//   Quad.SPEC.dog / .patches / .soot           sizes in screen px (set from the shared scale spec)
(function () {
  "use strict";
  const KZ = 0.6;                                     // the 2D zoom (world px → screen px)
  const R = Math.round, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  const CW = 72, CH = 52, CX = 36, GY = 48;            // the cell, and where the feet touch the ground
  // ---------------------------------------------------------------------------------------------- the animals
  const SPEC = {
    // a tri-colour hound: tan, a black saddle, white chest, legs, muzzle and tail tip; long droopy ears, saggy jowls,
    // a deep chest, a long body and a long sabre tail
    dog: { legH: 6, bodyLen: 8.5, hipH: 4, chestH: 5, neck: [2, -3], headR: [3, 2.5], muzzle: [3, 2], ear: [5, 3], tail: 6, legW: 2, paw: 3, kind: "dog", strides: { walk: 16, trot: 22, run: 34, stalk: 12 },
      C: { base: "#c8884a", lt: "#e2a86a", dk: "#9a6230", sad: "#3a2c26", sadL: "#54423a", wh: "#f6efe2", whD: "#d8cfc0", ear: "#8a5426", earD: "#6a3c1a", nose: "#2a1c24", eye: "#2a1c24", tongue: "#f08aa0", collar: "#c83a3a" } },
    patches: { legH: 3, bodyLen: 5, hipH: 2.5, chestH: 3, neck: [1.5, -2], headR: [2.2, 2], muzzle: [1, 1], ear: [2, 2], tail: 6, legW: 1, paw: 2, kind: "cat", strides: { walk: 11, trot: 14, run: 24, stalk: 8 },
      C: { base: "#f8f2e6", lt: "#ffffff", dk: "#d8cfc0", sad: "#e8964a", sadL: "#f0b070", patch2: "#3a3038", wh: "#ffffff", whD: "#e8e0d4", ear: "#f0a8a8", earD: "#3a3038", nose: "#f08aa0", eye: "#3c8a3a", tongue: "#f08aa0" } },
    // Soot (as 3D's black cat): a slimmer, rangier stray than Patches (a shallower body, longer legs, a smaller head), cool
    // near-black fur with a blue-grey sheen, no warm tint; drawn with a near-black outline of his own (S.out)
    soot: { legH: 3, bodyLen: 5, hipH: 1.5, chestH: 1.9, neck: [1.5, -2], headR: [1.9, 1.7], muzzle: [1, 1], ear: [2, 2], tail: 7, legW: 1, paw: 2, kind: "cat", strides: { walk: 11, trot: 14, run: 24, stalk: 8 },
      out: "#100e16", outIn: "#1a1822",
      C: { base: "#2e2a3a", lt: "#4a4458", dk: "#1f1c28", sad: "#2e2a3a", sadL: "#3a3648", wh: "#2e2a3a", whD: "#1f1c28", ear: "#5a4a5e", earD: "#1f1c28", nose: "#4a4458", eye: "#b8e05a", lid: "#100e16", tongue: "#f08aa0" } },
  };
  // ---------------------------------------------------------------------------------------------- the gaits
  // leg order: 0 near-hind, 1 far-hind, 2 near-front, 3 far-front; offsets in the cycle; duty = share on the ground
  const GAITS = {
    walk: { off: [0.5, 0, 0.75, 0.25], duty: 0.7, lift: 1.6, bob: 0.6, nod: 0.8, bobN: 2, foreDown: [0.25, 0.75] },
    trot: { off: [0.5, 0, 0, 0.5], duty: 0.5, lift: 2.4, bob: 0.9, nod: 0.6, bobN: 2, foreDown: [0, 0.5] },
    run: { off: [0.1, 0, 0.55, 0.45], duty: 0.38, lift: 3.2, bob: 1.6, nod: 1.0, bobN: 1, flex: 1, foreDown: [0.45] },
    stalk: { off: [0.5, 0, 0.75, 0.25], duty: 0.8, lift: 1.0, bob: 0.3, nod: 0.2, bobN: 2, low: 1.6, foreDown: [0.25, 0.75] },
  };
  const easeIO = (t) => t * t * (3 - 2 * t);
  function legFoot(g, i, p, stride, swap) {
    const j = swap ? [1, 0, 3, 2][i] : i;                      // facing west (mirrored), the near side is his left
    const q = ((p - g.off[j]) % 1 + 1) % 1;
    if (q < g.duty) return { dx: stride / 2 - stride * (q / g.duty), lift: 0 };
    const u = (q - g.duty) / (1 - g.duty);
    return { dx: -stride / 2 + stride * easeIO(u), lift: Math.sin(u * Math.PI) * g.lift };
  }
  // ---------------------------------------------------------------------------------------------- drawing kit
  const G = () => new Grid(CW, CH);
  function line(g, x0, y0, x1, y1, w, c, cs) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    for (let i = 0; i <= n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      for (let j = 0; j < w; j++) g.set(R(x) + (Math.abs(x1 - x0) > Math.abs(y1 - y0) ? 0 : j), R(y) + (Math.abs(x1 - x0) > Math.abs(y1 - y0) ? j : 0), j === w - 1 && w > 1 ? cs : c); }
  }
  function ell(g, cx, cy, rx, ry, fill) { for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) { const d = (x / (rx + 0.35)) ** 2 + (y / (ry + 0.35)) ** 2; if (d <= 1) { const c = fill(x / Math.max(1, rx), y / Math.max(1, ry), d); if (c) g.set(R(cx + x), R(cy + y), c); } } }
  // ---------------------------------------------------------------------------------------------- the pose from the act
  // posture: stand | sit | lie | back (belly up) | crouch | bow (play-bow) | beg ;  plus head, tail, ears, mouth, eyes
  // the act's pose, then the voice (n.voc) and the face (n.face) on top: the act decides the body, the voice and the
  // mood only touch the head, mouth, eyes, ears and a little of the chest, so they play over any act
  function pose(n, S) { return emote(n, S, actPose(n, S)); }
  function emote(n, S, P) {
    // (as 3D, art3d/family-anim.js emote() / vocal(); tools/animal-acts.md "Moods and voices")
    const dog = S.kind === "dog", v = n.voc, t = n.actT ?? 0, act = n.act;
    const lying = ["branch", "branchNap", "nap", "curl", "loaf", "lie", "belly", "roll", "rollOver", "tumble", "gnaw", "denLie", "denNap", "denPatted"].includes(act);
    const f = n.face, plain = P.eyes === "open" || (P.eyes === "closed" && n.blink);
    switch (f) {
      case "happy":      // ears up, a bigger wag / a high tail, a soft open-mouthed smile (the hound), happy blinks
        P.ear = Math.max(P.ear ?? 0, dog ? 1 : 0);
        if (dog) { P.tailSw = (P.tailSw ?? 0) * 0.5 + 0.9 * Math.sin(t * 14); if (!P.mouth) P.mouth = 1; }
        else if (!P.wrap && !lying) P.tailUp = Math.max(P.tailUp ?? 0.8, 0.95);
        if (plain && (t % 3) < 0.5) P.eyes = "happy";
        break;
      case "love":       // eyes in happy arcs, a head tilt, ears soft, the tail slow
        if (plain) P.eyes = "happy"; P.tilt = 1; P.ear = dog ? 0 : P.ear; P.tailSw = (P.tailSw ?? 0) * 0.4 + 0.4 * Math.sin(t * 3); break;
      case "surprised":  // eyes wide, ears straight up, head back, tail up (a cat's puffs a little)
        if (P.eyes !== "closed" || n.blink) P.eyes = "wide"; P.ear = dog ? 2 : Math.max(P.ear ?? 0, 0); P.chinUp = 1;
        if (!lying) P.tailUp = Math.max(P.tailUp ?? 0.6, 1); if (!dog) P.puff = true; break;
      case "sad":        // head low, ears down, sad eyes, tail down and still
        if (plain) P.eyes = "sad"; P.headDy = (P.headDy ?? 0) + 1; P.ear = -1;
        if (!P.wrap && !lying) P.tailUp = 0; P.tailSw = (P.tailSw ?? 0) * 0.2; break;
      case "sleep": case "sleepy": case "tired":   // heavy lids (asleep: shut), ears drooping, the head nodding down
        if (plain) P.eyes = "closed"; if (f !== "sleep" && !lying) P.headDy = (P.headDy ?? 0) + 1; if (dog) P.ear = Math.min(P.ear ?? 0, 0); break;
      case "curious":    // the head tilt, ears pricked
        P.tilt = 1; P.ear = dog ? 1 : Math.max(P.ear ?? 0, 0); break;
      default: break;
    }
    if (!v) return P;
    // ---- the voice (n.voc { kind, t, dur }), always seen while it's heard; t snapped to 1/12 s like 3D
    const vt = Math.floor((v.t ?? 0) * 12) / 12, u = clamp(vt / (v.dur || 0.5), 0, 1);
    switch (v.kind) {
      case "bark": {     // the mouth snaps open for the first 40%, the head jerks up, the ears bounce
        const o = u < 0.4 ? 1 : Math.max(0, 1 - (u - 0.4) / 0.4);
        if (o > 0.5) { P.mouth = 2; P.tongue = false; P.chinUp = 1; P.headDy = (P.headDy ?? 0) - 1; } else if (o > 0) P.mouth = Math.max(P.mouth ?? 0, 1);
        P.ear = o > 0.5 ? 2 : P.ear; P.rays = u < 0.4 ? "bark" : null; if (P.eyes === "closed" && !lying) P.eyes = "open"; break;
      }
      case "meow": {     // the mouth opens (widest mid-meow) with the chin up, the eyes squeezing
        const o = Math.sin(u * Math.PI); P.mouth = o > 0.6 ? 2 : 1; P.tongue = false; if (o > 0.3) { P.chinUp = 1; P.headDy = (P.headDy ?? 0) - 1; }
        if (P.eyes === "open" && o > 0.6) P.eyes = "happy"; P.rays = o > 0.3 ? "meow" : null; break;
      }
      case "purr":       // eyes in content arcs, a tiny thrum of the body on alternate frames, the buzz at the throat
        if (P.eyes === "open" || P.eyes === "wide") P.eyes = "happy"; P.thrum = Math.floor(vt * 12) % 2; P.purr = 1; break;
      case "pant": {     // mouth open, the tongue out, the chest heaving 3 times a second
        const h = Math.abs(Math.sin(vt * TAU * 3)); P.mouth = 1; P.tongue = true; P.pant = 1; P.heave = h > 0.5 ? 1 : 0; if (P.eyes === "wide") P.eyes = "open"; break;
      }
      case "whine":      // head low, sad eyes, ears down, the mouth barely open, tail down
        P.headDy = (P.headDy ?? 0) + 2; if (P.eyes === "open") P.eyes = "sad"; P.ear = -1; P.tongue = false; P.tailUp = Math.min(P.tailUp ?? 0.5, 0.1); P.tailSw = (P.tailSw ?? 0) * 0.3; break;
      case "howl":       // head thrown back, mouth an "o", eyes shut, ears hanging back
        P.snoutUp = 1; P.headDy = Math.min(P.headDy ?? 0, -3); P.mouth = 1; P.tongue = false; P.eyes = "closed"; P.ear = -2; P.rays = Math.floor(vt * 3) % 2 ? "howl" : "howl2"; break;
      default: break;
    }
    return P;
  }
  function actPose(n, S) {
    const t = n.actT ?? 0, k = n.k ?? 0, act = n.act, dog = S.kind === "dog";
    const wag = n.wag ?? 0.4, wagRate = 3 + wag * 9;
    const P = { leaf: (n.leaf ?? 0) > 0, posture: "stand", gait: null, headDy: 0, headDx: 0, tailUp: dog ? 0.6 : 0.8, tailSw: Math.sin(t * wagRate) * (0.4 + wag * 0.8), mouth: 0, tongue: false, eyes: n.blink ? "closed" : "open", ear: 0, bone: null, yarn: false, jump: 0, paw: null, roll: 0, bodyY: 0 };
    const gaitAct = { walk: "walk", trot: "trot", run: "run", tag: "run", carryYarn: "trot", fetch: "trot", carry: "trot", stalk: "stalk", rub: "walk", chaseTail: "trot", zoomies: "run", sniffWalk: "walk", circle: "walk", climb: "walk", sneak: "stalk", strut: "walk" }[act];
    if (gaitAct) { P.gait = gaitAct; if (act === "run" || act === "tag") { P.tailUp = dog ? 0.2 : 0.4; P.mouth = dog ? 1 : 0; P.tongue = dog; } if (act === "carryYarn") P.yarn = true; if (act === "fetch" || act === "carry") P.bone = 1; if (act === "stalk") { P.tailUp = 0.1; P.headDy = 1; } if (act === "rub") { P.headDy = 1; P.eyes = "happy"; P.tailUp = 1; }
      // (as 3D: the nose down on the trail, snuffling, the tail up; circling before lying down, the head turned in; climbing)
      if (act === "sniffWalk") { P.headDy = 3 + (Math.floor(t * 7) % 2); P.tailUp = 1; P.ear = 0; }
      if (act === "circle") { P.headDx = -2; P.headDy = 1; P.tailUp = dog ? 0.5 : 0.9; }
      if (act === "climb") { P.frontUp = 2; P.headDy = -1; P.tailUp = 0.6; }
      if (act === "sneak") { P.tailUp = 0.1; P.headDy = 1; }
      // (as 3D) the proud strut home: tail straight up, chin up, eyes happy, a bounce in every step
      if (act === "strut") { P.tailUp = 1.25; P.chinUp = 1; P.headDy = -1; P.eyes = "happy"; P.tailSw = Math.sin(t * 3) * 0.25; P.jump = Math.abs(Math.sin((Math.floor((n.gait ?? 0) * 12) / 12) * TAU * 2)) > 0.6 ? 1 : 0; }
      return P; }
    const sinw = (f) => (1 - Math.cos(t * f * TAU)) / 2;
    if (act === "dance") return dance(n, S, P);
    switch (act) {
      case "sit": P.posture = "sit"; P.wrap = !dog; P.tongue = dog && n.face === "happy"; P.mouth = P.tongue ? 1 : 0; break;
      case "stand": break;
      case "sniff": P.headDy = 3 + (Math.floor(t * 6) % 2); P.headDx = 1; break;
      case "lie": P.posture = "lie"; break;
      case "nap": P.posture = "lie"; P.headDy = 2; P.eyes = "closed"; P.tailSw = Math.sin(t * 1.5) * 0.3; P.breathe = Math.sin(t * 2) > 0 ? 1 : 0; break;
      // in his dog house (as 3D, art3d/family-anim.js): lying with his front paws out, chin on them (denLie: watching, a slow
      // blink now and then); asleep (denNap: an ear twitch every 6.1 s, a sleepy tail thump at actT % 7.3 ≥ 6.9, the same
      // clock core plays the thump on); head up for a pat; the big front stretch out of the door (a yawn in the middle)
      case "denLie": P.posture = "lie"; P.paws = 1; P.headDy = 2; P.eyes = (t % 4.2) < 0.2 ? "closed" : "open"; P.tailSw = Math.sin(t * 1.2) * 0.2; break;
      case "denNap": { const th = (t % 7.3) >= 6.9; P.posture = "lie"; P.paws = 1; P.headDy = 2; P.eyes = "closed"; P.breathe = Math.sin(t * 1.9) > 0 ? 1 : 0; P.ear = (t % 6.1) < 0.25 ? 1 : 0; P.tailSw = th ? (Math.floor(t * 10) % 2 ? 1.2 : -1.2) : 0.1; P.tailUp = 0; break; }
      case "denPatted": P.posture = "lie"; P.paws = 1; P.headDy = 0; P.eyes = "happy"; P.mouth = 1; P.tongue = dog; P.ear = 1; P.tailSw = Math.sin(t * 16) * 1.2; break;
      case "denStretch": P.posture = "bow"; P.paws = 1; P.eyes = "closed"; P.mouth = k > 0.3 && k < 0.75 ? 2 : 0; P.tailUp = 1; P.ear = 0; break;
      case "patted": P.posture = "sit"; P.eyes = "happy"; P.headDy = -1; P.tongue = dog; P.mouth = dog ? 1 : 0; P.tailSw = Math.sin(t * 18) * 1.2; P.ear = 1; break;
      case "belly": P.posture = "back"; P.kick = t; P.tongue = dog; P.mouth = 1; P.eyes = "happy"; break;
      case "rollOver": P.posture = k < 0.35 ? "lie" : k < 0.65 ? "side" : "back"; P.eyes = "happy"; break;
      case "shake": P.shake = Math.floor(t * 20) % 2 ? 1 : -1; P.eyes = "closed"; P.ear = 2; break;
      case "catch": { const h = Math.sin(clamp(k, 0, 1) * Math.PI); P.jump = h * 7; P.mouth = k < 0.6 ? 1 : 0; P.bone = k >= 0.6 ? 1 : null; P.eyes = "happy"; P.headDy = -1; break; }
      case "gnaw": P.posture = "lie"; P.bone = Math.max(0.15, n.boneLeft ?? 1); P.headDy = 1 + (Math.floor(t * 6) % 2); P.eyes = Math.floor(t * 6) % 2 ? "happy" : "open"; P.tailSw = Math.sin(t * 12); break;
      case "lick": P.posture = "sit"; P.tongue = Math.floor(t * 8) % 2 === 1; P.mouth = P.tongue ? 1 : 0; P.eyes = "happy"; break;
      case "tilt": P.posture = "sit"; P.tilt = Math.sin(t * 2) > 0 ? 1 : -1; break;
      case "bark": { const up = sinw(4); P.mouth = up > 0.5 ? 1 : 0; P.headDy = -R(up * 1.5); P.jump = up * 1.2; P.frontUp = up * 2; P.ear = R(2 * up); P.tailSw = Math.sin(t * 16); break; }
      case "love": { const w = sinw(5); P.posture = "sit"; P.eyes = "happy"; P.headDx = R(2 * w - 1); P.tongue = dog; P.mouth = 1; P.tailSw = Math.sin(t * 20) * 1.3; P.ear = R(2 * w); break; }
      case "eat": P.headDy = 4 + (Math.floor(t * 6) % 2); P.headDx = 1; P.eyes = "happy"; break;
      case "dig": P.digging = Math.floor(t * 8) % 2; P.headDy = 2; P.eyes = "happy"; break;
      case "playBow": P.posture = "bow"; P.mouth = 1; P.tongue = dog; P.eyes = "happy"; P.tailSw = Math.sin(t * 16) * 1.2; break;
      case "beg": P.posture = "beg"; P.eyes = "happy"; P.frontUp = 1 + (Math.floor(t * 3) % 2); break;
      case "howl": P.posture = "sit"; P.headDy = -3; P.mouth = 1; P.eyes = "closed"; P.snoutUp = 1; break;
      case "jump": case "hop": { const h = Math.sin(clamp(k || ((t * 2) % 1), 0, 1) * Math.PI); P.jump = h * 6; P.mouth = 1; P.eyes = "happy"; P.frontUp = h * 2; break; }
      case "scratch": P.posture = "sit"; P.scratching = Math.floor(t * 10) % 2; P.headDx = -1; P.eyes = "happy"; break;
      case "chaseTail": P.gait = "trot"; P.headDx = -3; break;
      // cats
      // (Soot lying along an oak limb: his tail hangs down off it, drawn by shared/village-soot.js drawTail, as 3D)
      case "branch": P.posture = "loaf"; P.noTail = true; P.eyes = Math.sin(t * 0.5) > 0.4 ? "happy" : P.eyes; break;
      case "branchNap": P.posture = "loaf"; P.noTail = true; P.headDy = 1; P.eyes = "closed"; P.breathe = Math.sin(t * 2) > 0 ? 1 : 0; break;
      case "loaf": case "perch": P.posture = "loaf"; P.eyes = Math.sin(t * 0.5) > 0.3 ? "happy" : P.eyes; break;
      case "groom": P.posture = "sit"; P.headDy = 2 + (Math.floor(t * 5) % 2); P.paw = [3, -6]; P.eyes = "closed"; P.tongue = Math.floor(t * 5) % 2 === 0; break;
      case "groomFlank": P.posture = "sit"; P.headDx = -4; P.headDy = 3; P.eyes = "closed"; break;
      case "stretch": P.posture = "bow"; P.eyes = "closed"; P.mouth = k > 0.4 && k < 0.8 ? 1 : 0; P.tailUp = 1; break;
      case "arch": P.arch = 2; P.tailUp = 1.2; P.eyes = "open"; break;
      case "roll": P.posture = "back"; P.kick = t; P.eyes = "happy"; break;
      case "swat": case "bat": { const ph = Math.floor(t * 6) % 3; P.posture = act === "bat" ? "crouch" : "sit"; P.paw = ph === 0 ? [6, -3] : ph === 1 ? [7, -1] : [5, 0]; P.eyes = "open"; P.tailSw = Math.sin(t * 10) * 1.4; break; }
      case "pounce": { const s2 = Math.sin(clamp(k, 0, 1) * Math.PI); if (k < 0.3) { P.posture = "crouch"; P.tailSw = Math.sin(t * 20); } else { P.jump = s2 * 5; P.frontUp = 2; } break; }
      case "meow": { const m = (t % 1.2) < 0.4; P.posture = "sit"; P.mouth = m ? 1 : 0; P.headDy = m ? -1 : 0; break; }
      case "purr": P.posture = n.perch ? "loaf" : "sit"; P.eyes = "happy"; break;
      case "yawn": P.posture = "sit"; P.mouth = k > 0.2 && k < 0.8 ? 2 : 0; P.eyes = "closed"; P.headDy = -1; break;
      case "watch": P.posture = "crouch"; P.tailSw = Math.sin(t * 9) * 1.2; break;
      // staring at the other cat through the window glass (as 3D): sitting up tall, ears forward with a twitch now and
      // then, the tail out behind swishing side to side, slow, then faster (n.tail 0..1: shared/village-patches.js)
      case "stare": { const b = n.tail ?? 0.4; P.posture = "sit"; P.tailSw = Math.sin(t * (2.2 + 7 * b)) * (0.8 + 0.6 * b); P.tailUp = 0.35; P.eyes = "wide"; P.ear = (t % 2.6) < 0.18 || (t % 3.7) < 0.12 ? 2 : 1; break; }
      case "knead": P.posture = "sit"; P.eyes = "happy"; P.knead = Math.floor(t * 4) % 2; break;
      case "slowBlink": P.posture = "sit"; P.eyes = (t % 2.4) < 1.1 ? "happy" : "open"; break;
      case "tumble": { const r2 = Math.floor(t * 6) % 4; if (r2 < 2) { P.posture = "back"; P.kick = t; } else { P.posture = "crouch"; P.paw = [6, -2]; } P.eyes = "happy"; break; }
      case "sheepish": { const peek = Math.sin(t * 1.2) > 0.6; P.posture = "sit"; P.headDx = peek ? 0 : -3; P.eyes = peek ? "open" : "closed"; break; }
      // ---- the natural animal acts (names and timings from 3D's library)
      case "flop": { const a = Math.min(1, k / 0.55); P.posture = k < 0.55 ? (a < 0.5 ? "sit" : "crouch") : "lie"; if (k > 0.55) P.headDy = 2; P.eyes = k > 0.6 ? "closed" : "open"; P.tailSw *= 0.2; P.tailUp = 0.2; P.mouth = k > 0.55 && k < 0.8 ? 1 : 0; P.breathe = k > 0.8 && Math.sin(t * 2) > 0 ? 1 : 0; break; }
      case "curl": P.posture = "loaf"; P.headDx = -2; P.headDy = 2; P.eyes = "closed"; P.tailSw = 0; P.tailUp = 0; P.breathe = Math.sin(t * 1.7) > 0 ? 1 : 0; P.ear = (t % 7) < 0.2 ? 1 : 0; break;
      case "washFace": { const cy = t % 2.4, l = cy < 1.4 ? Math.abs(Math.sin(cy / 1.4 * Math.PI * 4)) : 0; P.posture = "sit"; P.eyes = "closed"; P.paw = cy < 1.4 ? [3, R(-6 - l)] : null; P.headDy = cy < 1.4 ? R(1 + l) : 0; P.tongue = cy >= 1.4 && Math.floor(t * 6) % 2 === 0; P.mouth = P.tongue ? 1 : 0; P.tailSw *= 0.3; break; }
      case "stretchBack": { const a = Math.sin((k || 0.5) * Math.PI); P.hindBack = R(a * 3); P.bodyY = 0; P.eyes = "happy"; P.tailUp = 0.7; P.headDy = -R(a); break; }
      case "leap": {
        if (k < 0.3) { P.posture = "crouch"; P.tailSw = Math.sin(t * 20) * 0.8; P.wiggle = Math.floor(t * 16) % 2; P.eyes = "open"; }
        else if (k < 0.82) { const u = (k - 0.3) / 0.52; P.frontUp = R(3 - 4 * u); P.stretch = 1; P.tailUp = 0.4; P.headDy = -1; }
        else { P.posture = "crouch"; P.tailUp = 0.7; }
        break;
      }
      case "alert": { const look = Math.sin(t * 1.3); P.posture = "sit"; P.headDy = -1; P.headDx = R(look * 2); P.ear = 2; P.eyes = "open"; P.tailSw = (t % 1.2) < 0.3 ? 0.8 : 0.1; P.tailUp = 0.3; break; }
      // the stray in the bush (as 3D): the rump-wiggle before the pounce, dazed after he jumps her, the shake-off
      case "wiggle": P.posture = "crouch"; P.wiggle = Math.floor(t * 16) % 2; P.tailSw = Math.sin(t * 20) * 0.9; P.eyes = "wide"; P.ear = 1; break;
      case "dazed": { const w = Math.sin(t * 4.2); P.posture = "sit"; P.headDx = R(w * 1.5); P.headDy = 1 + R(Math.cos(t * 4.2)); P.tilt = w > 0 ? 1 : -1; P.eyes = (t % 1.2) < 0.75 ? "closed" : "wide"; P.puff = true; P.ear = -1; P.tailUp = 0.2; P.tailSw = w * 0.4; break; }
      case "shakeOff": { const s2 = Math.floor(t * 18) % 2 ? 1 : -1; P.posture = "sit"; P.headDx = s2; P.eyes = "closed"; P.ear = 2; P.puff = t < 0.6; P.tailSw = s2 * 1.4; P.tailUp = 0.8; break; }
      case "hiss": P.arch = 2; P.puff = !dog; P.mouth = 1; P.ear = -1; P.tailUp = 1.2; P.headDy = 1; break;
      case "proud": P.posture = "sit"; P.headDy = -2; P.eyes = "happy"; P.tailUp = 1; P.tailSw = Math.sin(t * 2) * 0.3; break;
      case "startle": { const s2 = Math.sin(clamp(k, 0, 1) * Math.PI); P.jump = s2 * 6; P.arch = 2; P.tailUp = 1.3; P.puff = !dog; P.ear = -1; break; }
      default: break;
    }
    return P;
  }
  // ---- the dances (tools/dance-spec.md): pure functions of the song's beat, so both styles show the same step
  function dance(n, S, P) {
    const b = n._beat ?? window.Village?.groove?.beat ?? 0, i = Math.floor(b), f = b - i, k = ((i % 4) + 4) % 4, bar = Math.floor(b / 4);
    const sway = window.Village?.groove?.sway ?? Math.cos(Math.PI * b);
    const up = f < 0.5 ? 1 : f < 0.9 ? 1 - (f - 0.5) / 0.4 : 0;               // a paw: up for the first half of the beat, down by 0.9
    if (S.kind === "dog") {
      P.tailSw = Math.sin(TAU * b) * 1.3;                                  // the tail wags at twice the beat
      if (bar === 9) { P.posture = "sit"; if (k < 3) { P.snoutUp = 1; P.headDy = -3; P.mouth = 1; P.eyes = "closed"; P.ear = -2; } else { P.tongue = true; P.mouth = 1; P.eyes = "happy"; } return P; }
      if (bar % 4 === 3) { P.gait = "trot"; P.danceGait = (((b % 4) + 4) % 4) / 4; P.mouth = 1; P.tongue = true; P.eyes = "happy"; return P; }   // the spin: a prance (core turns n.dir)
      // (as 3D) sitting up tall on his haunches, the beg posture with both front paws up at his chest, one waving high on
      // each beat: left on beats 1 and 3, right on 2 and 4 (up for the first half of the beat, down by 0.9)
      P.posture = "beg"; P.frontUp = 1; P.eyes = "happy"; P.mouth = 1; P.tongue = false;
      const right = k === 1 || k === 3;
      P.pawLift = right ? [up * 1.2, 0] : [0, up * 1.2];                   // [near (his right), far (his left)]
      P.tilt = right ? 1 : -1; P.headDy = (right ? 1 : 0) - R((1 - f) ** 2);
      P.ear = R(1 + Math.sin(Math.PI * (b - 0.5)) * 1.5);                  // the ears flop opposite the bob, half a beat behind
      P.bodyDrop = (1 - f) ** 2;                                           // a bob down on each beat
      return P;
    }
    // Patches
    P.tailSw = sway * 1.5; P.eyes = "happy";
    // the "ta-da" (as 3D): a little hop on beat 1 up onto her haunches, both front paws flung up and out, chest out, tail
    // straight up, a happy open mouth, held to the end
    if (bar === 9) { const b9 = b - 36, up2 = Math.min(1, Math.max(0, b9) / 0.35); P.posture = "beg"; P.jump = b9 >= 0 && b9 < 0.5 ? Math.sin(b9 / 0.5 * Math.PI) * 2 : 0; P.frontUp = R(1 + up2); P.pawLift = [up2, up2]; P.chestOut = 1; P.tailUp = 1.2; P.tailSw = sway * 0.3; P.eyes = "happy"; P.mouth = 1; return P; }
    if (bar % 4 === 3) {
      if (k < 2) { P.posture = "back"; P.kick = b * 2; return P; }                                             // a roll, paws kicking each half-beat
      P.posture = k === 2 && f < 0.5 ? "side" : "sit"; P.headDy = -1; P.chestOut = 1; return P;               // back up into a proud sit
    }
    P.posture = "sit"; P.headDy = f < 0.25 ? 1 : 0;                                                            // a head bob on each beat
    const bat = Math.max(0, 1 - Math.abs(f - 0.5) / 0.25);                                                     // paws bat on the off-beat
    P.pawLift = i % 2 === 0 ? [0, bat] : [bat, 0];                                                             // left (far) on even beats, right (near) on odd
    P.earFlick = k === 0 && f < 0.2;
    return P;
  }
  // ---------------------------------------------------------------------------------------------- the side view
  // sitting up tall on the haunches, seen side-on (the beg: the dance, the ta-da, begging): an upright body over a round
  // haunch, the hind leg folded with its paw forward on the ground, both front paws up at the chest (P.pawLift waves one
  // high), the head on top; the tail on the ground behind
  function drawBegSide(S, P) {
    // (also the ordinary sit, side-on: P.posture "sit": the same upright body a little lower, the front legs straight down
    // to the ground in front of the haunch; a paw up for washing/swatting, kneading paws, as the old sit)
    const g = G(), C = S.C, dog = S.kind === "dog", lift = R(P.jump ?? 0), drop = R(P.bodyDrop ?? 0) + (P.thrum || P.heave ? 0 : 0), sit = P.posture === "sit";
    const Ht = sit ? (dog ? 10 : 4.6) : (dog ? 9 : 5.6), rx = S.chestH * (dog ? 0.55 : 0.6), hipX = CX - 1, base = GY - lift + drop;
    const tcx = hipX + 1 + (sit ? 0.7 : 0) + (P.chestOut ? 0.5 : 0), tcy = base - S.hipH * 0.4 - Ht / 2 - (P.chestOut ? 1 : 0) - (P.thrum || P.heave ? 0.5 : 0), top = tcy - Ht / 2;
    drawTail(g, S, P, hipX - S.hipH, base - 1, -1, "sit");
    // the far hind paw, then the haunch and the near hind leg folded under, paw forward
    const hl = G(); line(hl, hipX + 1, base - 1, hipX + 3, base - 1, S.legW + (dog ? 1 : 0), C.dk, C.dk); for (let x = 0; x < S.paw; x++) hl.set(R(hipX + 3 + x), R(base), C.whD); comp(g, hl, false);
    const bd = G();
    ell(bd, hipX, base - S.hipH * 0.7, S.hipH * 0.9, S.hipH * 0.75, (u, v) => (v > 0.5 ? C.dk : !dog && C.patch2 && u < 0.3 ? C.sad : C.base));
    ell(bd, tcx, tcy, rx, Ht / 2, (u, v) => (u > 0.3 && v > -0.75 ? (v > 0.75 ? C.whD : C.wh) : dog && u < -0.3 && v > -0.6 && v < 0.4 ? (u < -0.7 ? C.sadL : C.sad) : !dog && C.patch2 && u < -0.2 && v < 0 ? C.patch2 : u < -0.6 ? C.lt : C.base));
    for (let x = 0; x < S.paw; x++) bd.set(R(hipX + 2 + x), R(base), C.wh);                                         // the near hind paw, forward
    comp(g, bd, false);
    // the front legs
    const fl = G(), shx = tcx + rx * 0.45, shy = top + Ht * 0.3;
    for (const near of [false, true]) {
      let px, py;
      if (sit) {
        px = shx + (near ? 1 : 0.5); py = base - (P.knead != null ? (near ? P.knead : 1 - P.knead) : 0);
        if (near && P.paw) { px = shx + 1 + P.paw[0] * 0.5; py = shy + 2 + P.paw[1] * 0.5; }
        if (P.pawLift) { const a = P.pawLift[near ? 0 : 1]; px += a * 1.5; py -= a * (dog ? 5 : 3.5); }
        line(fl, shx, shy, px, py, S.legW + (dog ? 1 : 0), near ? (dog ? C.base : C.wh) : C.whD, C.dk);
        for (let x = 0; x < S.paw; x++) fl.set(R(px) + x, R(py), near ? C.wh : C.whD);
      } else {
        // forearms up, paws at the chest; the waving one held high
        const a = P.pawLift ? P.pawLift[near ? 0 : 1] : 0; px = shx + 2 + a * 2.5 + (near ? 0 : 1); py = shy + 2 - a * (dog ? 7 : 5) - (P.frontUp ? 1 : 0);
        const ex = shx + 1.5, ey = shy + (dog ? 3 : 2);
        line(fl, shx, shy, ex, ey, S.legW + (dog ? 1 : 0), near ? C.base : C.dk, C.dk); line(fl, ex, ey, px, py, S.legW, near ? C.wh : C.whD, C.whD);
        fl.set(R(px) + 1, R(py), near ? C.wh : C.whD);
      }
    }
    comp(g, fl, true);
    // the neck and head
    const hx = tcx + S.neck[0] + (sit ? 1 : 0.5) + (P.headDx ?? 0) + (P.tilt ? 0 : 0), hy = top - (dog ? 1 : 0) + (P.headDy ?? 0) - (P.chinUp ? 1 : 0);
    if (dog) { const col = G(); line(col, tcx + 0.5, top + 1, hx - 1, hy + 2, 1, C.collar, C.collar); comp(g, col, false); }
    drawHead(g, S, P, hx, hy, false);
    const og = outline(g);
    if (P.rays) voiceMarks(og, P.rays, hx + S.headR[0] + (dog ? S.muzzle[0] : 1), hy + (dog ? (P.snoutUp ? -1 : 2) : 1) - (P.rays.startsWith("howl") ? 1 : 0), 1);
    if (VOICE_MARKS && P.purr && P.thrum) { og.set(R(tcx + rx + 2), R(top + 1), "#fff6dc"); og.set(R(tcx + rx + 3), R(top + 2), "#fff6dc"); og.set(R(tcx + rx + 2), R(top + 3), "#fff6dc"); }
    return og;
  }
  function drawSide(S, P, phase, n) {
    if ((P.posture === "beg" || (P.posture === "sit" && P.scratching == null)) && !P.gait) return drawBegSide(S, P);
    const g = G(), C = S.C, dog = S.kind === "dog";
    const gt = P.gait ? GAITS[P.gait] : null;
    const stride = gt ? (S.strides[P.gait] ?? 14) * KZ * gt.duty : 0;
    let bob = 0, nod = 0, flex = 0;
    if (gt) {
      // the body is lowest just after a fore foot lands; the head nods with it; a gallop stretches at ~0.3, gathers at ~0.8
      const since = Math.min(...gt.foreDown.map((d) => ((phase - d) % 1 + 1) % 1)) * gt.bobN;
      bob = gt.bob * Math.max(0, 1 - since * 3) - gt.bob * 0.5;
      nod = gt.nod * Math.max(0, 1 - since * 3);
      if (gt.flex) flex = Math.cos((phase - 0.3) * TAU) * 1.8;
    }
    const low = gt?.low ?? 0;
    const lift = R(P.jump ?? 0);
    const posture = P.posture;
    // body landmarks: the hip and the shoulder (pivots of the legs), the back line and the belly
    const half = S.bodyLen / 2;
    let hipX = CX - half + flex * 0.5, shX = CX + half - flex * 0.5;
    let hipY = GY - S.legH - (posture === "stand" ? 0 : 0) + bob + low - lift, shY = hipY - (dog ? 1 : 0);
    if (posture === "sit") { hipY = GY - S.hipH * 0.6; shY = GY - S.legH - 2; hipX += 3; }
    if (posture === "lie" || posture === "loaf") { hipY = GY - S.hipH + 1; shY = GY - S.hipH + 1; }
    if (posture === "crouch") { hipY = GY - S.legH * 0.55; shY = GY - S.legH * 0.5; }
    if (posture === "bow") { hipY = GY - S.legH - 1; shY = GY - S.legH * 0.45; }
    if (posture === "beg") { hipY = GY - S.hipH * 0.6; shY = GY - S.legH - 6; hipX += 5; shX = hipX + S.bodyLen * 0.45; }
    if (P.arch) { hipY -= 1; shY -= 1; }
    if (P.bodyDrop) { hipY += R(P.bodyDrop); shY += R(P.bodyDrop); }
    if (P.chestOut) shY -= 1;
    if (P.thrum || P.heave) shY -= 1;                                                                                       // a purr's thrum, a pant's heaving chest
    if (P.wiggle != null) hipX += P.wiggle ? 1 : -1;                                                                         // the butt wiggle before a leap or pounce
    // ---- the back and belly as a filled shape: thin at the hip, deep at the chest
    const body = G();
    if (posture === "back" || posture === "side") {
      // belly-up (posture "back"): the back on the ground (its coat colours and patches underneath), the pale belly up,
      // the four legs folded up with the paws curled and pads showing, kicking; "side": lying on her side, legs out in front
      const back = posture === "back", by = GY - S.hipH * (back ? 0.9 : 0.8), bh = S.hipH * (back ? 0.85 : 0.8);
      const dog = S.kind === "dog";
      const hb = back ? half + 2 : half + 1;
      ell(body, CX, by, hb, bh, (u, v) => {
        if (back) return v < (dog ? -0.15 : -0.55) ? (Math.abs(u) < 0.6 ? C.wh : C.whD) : v < 0.1 ? C.base : (dog ? (u < 0.2 ? C.base : C.sad) : (u < -0.25 ? C.sad : u > 0.35 && C.patch2 ? C.patch2 : C.dk));
        return v < -0.2 ? (dog ? C.sad : C.base) : v > 0.45 ? C.wh : (dog ? C.base : u < -0.2 ? C.sad : u > 0.3 && C.patch2 ? C.patch2 : C.base);
      });
      comp(g, body, false);
      const legsUp = G(), pad = C.ear ?? C.nose;
      for (let i = 0; i < 4; i++) {
        const hind = i < 2, lx = CX + (hind ? -hb * 0.6 + (i % 2) : hb * 0.25 + (i % 2)) + (back ? 0 : 0);
        if (back) {
          const kk = Math.sin((P.kick ?? 0) * 12 + i * 1.7), up = (dog ? S.legH * 0.6 : S.legH) + 1 + kk;
          const kx = lx + (hind ? -1 : 1), ky = by - bh + 1 - up, px2 = kx + (hind ? 1 : -1);                 // the knee up, the paw curled back over
          line(legsUp, lx, by - bh + 1, kx, ky, S.legW, i % 2 ? C.dk : C.base, C.dk);
          legsUp.set(R(px2), R(ky), dog ? C.wh : C.base); if (dog) legsUp.set(R(px2) + 1, R(ky), C.wh); legsUp.set(R(kx), R(ky) - 1, dog ? C.wh : pad);
        } else {
          const ky = by + (i % 2 ? 1 : -1) * 0.5, fx = lx + (hind ? -2 : 3);
          line(legsUp, lx, ky, fx + S.legH * 0.6 * (hind ? -0.3 : 0.6), ky + 1, S.legW, i % 2 ? C.dk : C.wh, C.whD);
        }
      }
      comp(g, legsUp, false);
      drawHead(g, S, P, CX + half + 2, by - 1, true);
      drawTail(g, S, P, CX - half - 1, by, -1);
      return outline(g);
    }
    // the far legs first (darker), then the tail, the body, the near legs, the head
    const legs = G(), legsF = G();
    const legPts = [];
    for (let i = 0; i < 4; i++) {
      const hind = i < 2, near = i % 2 === 0, px0 = (hind ? hipX : shX) + (near ? 0 : 1), py0 = (hind ? hipY : shY) + (hind ? S.hipH * 0.5 : S.chestH * 0.55);
      let fx, fy;
      if (gt) { const f = legFoot(gt, i, phase, stride, n?._mirror); fx = px0 + f.dx; fy = GY - f.lift - lift; }
      else if (posture === "sit" && hind) { fx = px0 + 4; fy = GY; }
      else if (posture === "sit" || posture === "beg") { fx = px0 + (posture === "beg" ? 2 : 0); fy = posture === "beg" ? py0 + 3 - (P.frontUp ?? 0) : GY; }
      else if (posture === "lie" || posture === "loaf") { fx = px0 + (hind ? 3 : posture === "loaf" ? 2 : 5); fy = GY - (posture === "loaf" ? 1 : 0); }
      else if (posture === "crouch") { fx = px0 + (hind ? 2 : 3); fy = GY; }
      else if (posture === "bow") { fx = px0 + (hind ? 0 : 6); fy = GY; }
      else { fx = px0 + (near ? 0.5 : -0.5); fy = GY - lift; }
      if (!hind && P.frontUp && posture !== "beg") fy -= P.frontUp;
      if (!hind && P.pawLift) { const a = P.pawLift[near ? 0 : 1]; fy -= a * (dog ? 4 : 3); fx += a * (dog ? 2 : 2); }
      if (!hind && near && P.paw) { fx = shX + P.paw[0]; fy = shY + S.chestH * 0.55 + P.paw[1]; }
      if (!hind && P.digging != null) fy -= (near ? P.digging : 1 - P.digging) * 2;
      if (!hind && P.knead != null) fy -= (near ? P.knead : 1 - P.knead);
      if (hind && near && P.scratching != null) { fx = shX - 1; fy = shY - 1 + P.scratching; }
      if (hind && P.hindBack) { fx -= P.hindBack * (near ? 1.4 : 1); fy = GY - (near ? R(P.hindBack * 0.7) : 0); }   // the back-leg stretch, one leg lifted out behind
      if (P.stretch) { fx += hind ? -3 : 4; fy = hind ? GY - lift - 1 : fy - 1; }                                           // in flight: reaching forward, pushing back
      legPts.push({ i, hind, near, px0, py0, fx, fy });
    }
    for (const L of legPts) {
      const tgt = L.near ? legsF : legs, c = L.near ? C.wh : C.whD, cs = L.near ? C.whD : C.dk;
      const top = L.near ? C.base : C.dk;
      const midY = lerp(L.py0, L.fy, 0.5);
      if (L.hind) {
        // hip → stifle (forward) → hock (back) → paw
        const st = [lerp(L.px0, L.fx, 0.35) + (S.kind === "dog" ? 1.5 : 1), lerp(L.py0, L.fy, 0.4)], hk = [lerp(L.px0, L.fx, 0.75) - (S.kind === "dog" ? 1.5 : 1), lerp(L.py0, L.fy, 0.72)];
        line(tgt, L.px0, L.py0, st[0], st[1], S.legW + 1, top, cs); line(tgt, st[0], st[1], hk[0], hk[1], S.legW, top, cs); line(tgt, hk[0], hk[1], L.fx, L.fy, S.legW, c, cs);
      } else {
        // shoulder → elbow (a touch back) → paw
        const el = [lerp(L.px0, L.fx, 0.45) - 0.5, midY];
        line(tgt, L.px0, L.py0, el[0], el[1], S.legW + (dog ? 1 : 0), top, cs); line(tgt, el[0], el[1], L.fx, L.fy, S.legW, c, cs);
      }
      for (let x = 0; x < S.paw; x++) tgt.set(R(L.fx) + x - (S.paw > 2 ? 1 : 0), R(L.fy), L.near ? C.wh : C.whD);
    }
    comp(g, legs, false);
    drawTail(g, S, P, hipX - 1, hipY - (posture === "sit" ? 0 : S.hipH * 0.3), -1, posture);
    // the body: a smooth shape from the rump to the chest, a black saddle on the back, a white chest and belly
    for (let x = R(hipX - 2); x <= R(shX + 2); x++) {
      const u = clamp((x - (hipX - 2)) / (shX + 2 - (hipX - 2)), 0, 1);
      const hTop = lerp(S.hipH, S.chestH, u) * 0.5, ends = Math.min(u, 1 - u) < 0.12 ? (0.12 - Math.min(u, 1 - u)) * 9 : 0;
      const cy = lerp(hipY, shY, u) - (P.arch ? Math.sin(u * Math.PI) * P.arch : 0) + (P.breathe && u > 0.3 ? -P.breathe * 0.4 : 0);
      const top = cy - hTop + ends, bot = cy + lerp(S.hipH * 0.5, S.chestH * 0.65, u) - ends;
      for (let y = R(top); y <= R(bot); y++) {
        const v = (y - top) / Math.max(1, bot - top);
        let c = v < 0.18 ? C.lt : v > 0.78 ? (u > 0.55 ? C.wh : C.dk) : C.base;
        if (dog && v < 0.5 && u > 0.12 && u < 0.72) c = v < 0.15 ? C.sadL : C.sad;                         // the hound's black saddle
        if (!dog && S.C.patch2 && v < 0.62) { if (u < 0.36) c = v < 0.15 ? C.sadL : C.sad; else if (u > 0.46 && u < 0.66 && v < 0.45) c = C.patch2; }   // calico: an orange rump, a black patch
        if (u > 0.82 && v > 0.35) c = C.wh;                                                                  // the chest
        g.set(x, y, c);
      }
    }
    comp(g, legsF, true);
    // the neck and head
    const neckX = shX + 1, neckY = shY - S.chestH * 0.2;
    const hx = neckX + S.neck[0] + (P.headDx ?? 0), hy = neckY + S.neck[1] + nod + (P.headDy ?? 0) + (posture === "sit" ? -1 : 0) + (posture === "lie" || posture === "loaf" ? 3 : 0) + (posture === "beg" ? -1 : 0) - (P.chinUp ? 1 : 0);
    const nk = G(); line(nk, neckX, neckY, hx - 1, hy + 1, dog ? 4 : 3, C.base, C.dk); comp(g, nk, false);
    if (dog) { const col = G(); line(col, neckX + 1, neckY - 1, hx - 1, hy + 2, 1, C.collar, C.collar); comp(g, col, false); }
    drawHead(g, S, P, hx, hy, false, phase, gt);
    // (the voice marks and the purr's buzz go on after the outline: light strokes, no dark edge)
    const og = outline(g);
    if (P.rays) voiceMarks(og, P.rays, hx + S.headR[0] + (dog ? S.muzzle[0] : 1), hy + (dog ? (P.snoutUp ? -1 : 2) : 1) - (P.rays.startsWith("howl") ? 1 : 0), 1);
    if (VOICE_MARKS && P.purr && P.thrum) { og.set(R(neckX + 3), R(neckY + 1), "#fff6dc"); og.set(R(neckX + 4), R(neckY + 2), "#fff6dc"); og.set(R(neckX + 3), R(neckY + 3), "#fff6dc"); }   // the purr's little buzz at the throat
    return og;
  }
  // little voice marks in front of the mouth (so a bark, a meow, a howl read at game size): x, y = the mouth, dx = which way
  // 3D has no such marks, so they are off for a strict 1:1 match between the styles (flip on to try them)
  const VOICE_MARKS = false;
  function voiceMarks(g, kind, x, y, dx) {
    if (!VOICE_MARKS) return;
    if (!kind) return;
    const m = G(), c = "#fff6dc", set = (a, b) => m.set(R(x + a * dx), R(y + b), c);
    if (kind === "bark") { set(2, -2); set(3, -3); set(3, 0); set(4, 0); set(2, 2); set(3, 3); }          // three short rays: "arf!"
    else if (kind === "meow") { set(2, -1); set(3, -2); set(2, 1); set(3, 1); }                           // two small rays
    else { const o = kind === "howl" ? 0 : 1; for (let i = 0; i < 4; i++) set(1 + i, -2 - i + ((i + o) % 2)); }   // a rising wavy line
    comp(g, m, false);
  }
  function drawTail(g, S, P, x, y, dir, posture) {
    if (P.noTail) return;
    const C = S.C, tl = G(), up = P.tailUp ?? 0.6, sw = P.tailSw ?? 0, dog = S.kind === "dog";
    let px = x, py = y;
    const N = S.tail, wrapped = posture === "sit" && P.wrap;
    // (a cat sitting with her tail wrapped round her paws: just the wrap along the ground, curling round in front)
    if (wrapped) { for (let i = 0; i < N; i++) tl.set(R(x + 1 + i * 0.9), GY - (i > N - 3 ? 1 : 0), i > N - 3 && S.C.patch2 ? C.sad : C.base); comp(g, tl, false); return; }
    for (let i = 0; i < N; i++) {
      const a = i / N;
      // a hound's sabre tail curves up; a cat's goes up and over at the tip
      // the elevation above the horizontal, going back from the rump: a hound's sabre tail rises and curves gently;
      // a cat's stands up with the tip curling over; the wag shows as a little lift and dip
      const el = dog ? 0.35 + up * 0.75 + a * 0.35 + sw * 0.12 : 0.6 + up * 0.8 + a * a * 1.4 + sw * 0.15;
      const nx = px - Math.cos(el), ny = py - Math.sin(el);
      const c = i > N - 3 ? (dog ? C.wh : (S.C.patch2 ? C.sad : C.base)) : C.base;
      tl.set(R(nx), R(ny), c); if (i < N * (dog ? 0.6 : 0.3) || P.puff) tl.set(R(nx) + 1, R(ny), i < 2 ? C.base : C.dk);
      if (P.puff && i > 1) { tl.set(R(nx) - 1, R(ny), c); tl.set(R(nx), R(ny) - 1, c); }                                  // startled: the tail puffed up like a bottle brush
      px = nx; py = ny;
    }
    if (posture === "sit") { for (let i = 0; i < N; i++) tl.set(R(x + 2 + i), GY - 1, i > N - 3 && dog ? C.wh : C.base); }
    comp(g, tl, false);
  }
  function drawHead(g, S, P, hx, hy, onBack, phase = 0, gt = null) {
    const C = S.C, dog = S.kind === "dog", h = G();
    const [rx, ry] = S.headR;
    if (P.leaf) { h.set(R(hx - 1), R(hy - ry - 1), "#5a9a40"); h.set(R(hx), R(hy - ry - 2), "#6ab04a"); h.set(R(hx + 1), R(hy - ry - 2), "#4e8a38"); }   // a leaf stuck on her head after the scuffle
    ell(h, hx, hy, rx, ry, (u, v) => (v < -0.4 && u < 0.3 ? C.lt : v > 0.5 ? C.dk : C.base));
    if (dog) {
      // the long muzzle (white), saggy jowls, a black nose, a white blaze up the forehead
      const mx = hx + rx - 1, my = hy + (P.snoutUp ? -2 : 0);
      for (let x = 0; x < S.muzzle[0]; x++) for (let y = 0; y < S.muzzle[1]; y++) h.set(R(mx + x), R(my + y - (P.snoutUp ? x * 0.5 : 0)), y === S.muzzle[1] - 1 ? C.whD : C.wh);
      h.set(R(mx + S.muzzle[0]), R(my - (P.snoutUp ? S.muzzle[0] * 0.5 : 0)), C.nose); h.set(R(mx + S.muzzle[0]), R(my + 1 - (P.snoutUp ? S.muzzle[0] * 0.5 : 0)), C.nose);
      for (let x = 0; x < 3; x++) h.set(R(mx + 1 + x), R(my + S.muzzle[1]), C.whD);              // the jowl droop
      h.set(R(hx), R(hy - ry), C.wh); h.set(R(hx + 1), R(hy - ry + 1), C.wh);                       // the blaze
      if (P.mouth) { for (let x = 1; x < S.muzzle[0]; x++) h.set(R(mx + x), R(my + S.muzzle[1] + 1), C.nose); if (P.mouth > 1) { for (let x = 0; x < S.muzzle[0]; x++) h.set(R(mx + x), R(my + S.muzzle[1] + 2), x === 0 ? C.nose : C.whD); h.set(R(mx + S.muzzle[0]), R(my + S.muzzle[1] + 1), C.wh); } if (P.tongue) { h.set(R(mx + 2), R(my + S.muzzle[1] + 2), C.tongue); h.set(R(mx + 2), R(my + S.muzzle[1] + 3), C.tongue); if (P.pant) { h.set(R(mx + 3), R(my + S.muzzle[1] + 3), C.tongue); h.set(R(mx + 2), R(my + S.muzzle[1] + 4 - (P.heave ? 1 : 0)), C.tongue); } } }
      if (P.bone != null) { const L = R(2 + 3 * P.bone); for (let x = 0; x < L; x++) h.set(R(mx + 1 + x), R(my + S.muzzle[1]), "#f4ecd8"); h.set(R(mx), R(my + S.muzzle[1] - 1), "#f4ecd8"); h.set(R(mx + L + 1), R(my + S.muzzle[1] - 1), "#f4ecd8"); }
    } else {
      // a cat: a short muzzle, a pink nose, whisker dots, two pointed ears
      h.set(R(hx + rx), R(hy + 1), C.nose); h.set(R(hx + rx + 1), R(hy), C.base);
      if (P.mouth) { h.set(R(hx + rx), R(hy + 2), "#a8323a"); if (P.mouth > 1) h.set(R(hx + rx - 1), R(hy + 2), C.tongue); }
      if (P.tongue && !P.mouth) h.set(R(hx + rx), R(hy + 2), C.tongue);
      for (const [dx, dy] of [[-1, -ry - 1], [-2, -ry], [1, -ry - 1], [1, -ry]]) h.set(R(hx + dx), R(hy + dy), C.base);
      h.set(R(hx - 1), R(hy - ry), C.ear);
      if (S.C.patch2) { h.set(R(hx - 1), R(hy), C.sad); h.set(R(hx - 2), R(hy), C.sad); h.set(R(hx + 1), R(hy - 1), C.patch2); }
      if (P.yarn) for (const [dx, dy, c] of [[rx, 2, "#e9dcc0"], [rx + 1, 2, "#a88e64"], [rx, 3, "#a88e64"], [rx + 1, 3, "#e9dcc0"], [rx + 2, 2, "#fbf4e4"], [rx - 1, 4, "#e9dcc0"]]) h.set(R(hx + dx), R(hy + dy), c);
    }
    // the eye
    const ex = R(hx + rx * 0.35), ey = R(hy - (dog ? 1 : 0));
    if (P.eyes === "closed") { h.set(ex, ey, (C.lid ?? C.eye)); h.set(ex + 1, ey, (C.lid ?? C.eye)); }
    else if (P.eyes === "happy") { h.set(ex, ey, C.eye); h.set(ex + 1, ey - 1, C.eye); }
    else if (P.eyes === "wide") { h.set(ex, ey, C.eye); h.set(ex, ey - 1, C.eye); h.set(ex + 1, ey - 1, "#ffffff"); }
    else if (P.eyes === "sad") { h.set(ex, ey, C.eye); h.set(ex - 1, ey - 1, C.lid ?? C.eye); }
    else { h.set(ex, ey, C.eye); if (dog) h.set(ex, ey - 1, "#ffffff"); }
    if (P.blush) h.set(ex - 1, ey + 1, "#f08aa0");
    comp(g, h, true);
    // the ears: a hound's hang long and flop behind the motion; a cat's are already on the head
    if (dog) {
      const e = G(), flop = gt ? Math.sin((phase - 0.25) * TAU * gt.bobN) * 1.4 : 0, swing = (P.ear ?? 0) * 0.6 + flop;
      const ex0 = hx - 1, ey0 = hy - ry + 1;
      for (let j = 0; j < S.ear[0]; j++) { const x = ex0 - j * 0.25 - swing * (j / S.ear[0]), y = ey0 + j; for (let w = 0; w < S.ear[1] - (j > S.ear[0] - 2 ? 1 : 0); w++) e.set(R(x - w), R(y), w === 0 ? C.ear : C.earD); }
      comp(g, e, true);
    }
  }
  // ---------------------------------------------------------------------------------------------- front and back
  // Face-on (S) and from behind (N), as 3D's model seen from those sides: the cat a narrow white-chested figure with a
  // round head, two pointed ears and her calico patches (an orange cap over one eye, a black ear), the tail wrapped round
  // her paws when she sits or up behind her; the hound a long-legged figure with a broad head, a white blaze and muzzle,
  // long ears hanging both sides, a red collar, his black saddle and sabre tail showing behind. From behind: the rump,
  // the hind legs, the tail up over it and the back of the head (ears) above.
  const FW = { dog: { chestW: 2.1, legX: 2.2, headRx: 2.4, headRy: 2.3 }, cat: { chestW: 1.7, legX: 1.2, headRx: 2.6, headRy: 1.9 } };
  function drawFront(S, P, phase, back) {
    const g = G(), C = S.C, dog = S.kind === "dog", F = FW[S.kind], gt = P.gait ? GAITS[P.gait] : null;
    const lift = R(P.jump ?? 0), bob = gt ? -R(gt.bob * (0.5 - 0.5 * Math.cos(phase * TAU * gt.bobN))) : 0, drop = R(P.bodyDrop ?? 0);
    const post = P.posture, upright = post === "sit" || post === "beg", low = post === "lie" || post === "loaf" || post === "crouch", bow = post === "bow";
    const calico = Boolean(C.patch2), thrum = P.thrum ? 1 : 0;
    // body landmarks (the chest centre, its half-height), by posture
    const legH = S.legH, chH = S.chestH;
    let cy, chR = chH * 0.62;
    if (upright) cy = GY - legH * 0.9 - chH * 0.45 - (post === "beg" ? 2 : 0);
    else if (low) cy = GY - (post === "crouch" ? legH * 0.5 : 0) - chH * 0.45;
    else if (bow) cy = GY - legH * 0.35 - chH * 0.4;
    else cy = GY - legH * 0.8 - chH * 0.3;                                     // (the legs foreshortened a little, end-on)
    cy += bob - lift + drop - thrum + (P.breathe ? -P.breathe * 0.4 : 0);
    const W = F.chestW + (P.puff ? 0.6 : 0) + (P.heave ? P.heave * 0.4 : 0);
    // ---- legs
    const lg = G(), legC = dog ? C.base : C.wh, pawC = C.wh;
    const legLine = (x, y0, y1, c, cs, x1 = x) => { const a = R(Math.min(y0, y1)), b = R(Math.max(y0, y1)); for (let y = a; y <= b; y++) { const xx = R(lerp(x, x1, (y - R(y0)) / ((R(y1) - R(y0)) || 1))), end = y === R(y1); lg.set(xx, y, end ? pawC : c); if (dog) lg.set(xx + 1, y, end ? C.whD : cs); } };
    const begPaws = [];
    if (!low) for (const s of [-1, 1]) {
      // (front: the front legs; back: the hind legs; each from the gait's own leg)
      const i = back ? (s < 0 ? 1 : 0) : (s < 0 ? 3 : 2), f = gt ? legFoot(gt, i, phase, 1) : { lift: 0 };
      const pl = !back && P.pawLift ? P.pawLift[s < 0 ? 1 : 0] * (dog ? 4 : 3) : 0, up = !back && P.paw && s > 0 ? 3 : 0;
      const x = CX + s * F.legX - (dog && s > 0 ? 1 : 0) + (!dog && pl > 0.5 ? s : 0), y0 = cy + chR * 0.5, y1 = GY - R(f.lift) - lift - (!back && P.frontUp ? P.frontUp : 0) - pl - up - (P.knead && !back ? (s > 0 ? P.knead : 1 - P.knead) : 0);
      if (post === "beg" && !back) { { const a = pl / (dog ? 4 : 3); begPaws.push([x, y0, cy - chR * 0.4 - a * (dog ? 4 : 3), x + s * R(a * 2)]); } ell(lg, CX + s * (W + 0.8), GY - S.hipH * 0.55, dog ? 1.6 : 1.1, S.hipH * 0.6, (u, v) => (v > 0.3 ? C.dk : dog ? C.base : calico ? ((s > 0) !== back ? C.sad : C.patch2) : C.base)); lg.set(R(CX + s * (W + 1.2)), GY, pawC); if (dog) lg.set(R(CX + s * (W + 1.2)) + s, GY, pawC); continue; }      // begging / the dance: paws up at the chest, one waving high and out (drawn last, over the body)
      else if (!(upright && back)) legLine(x, y0, Math.max(y0 + 1, y1), back ? C.dk : legC, C.dk);
      if (upright) {                                                                                       // the haunches and hind paws at her sides
        ell(lg, CX + s * (W + 0.8), GY - S.hipH * 0.55, dog ? 1.6 : 1.1, S.hipH * 0.6, (u, v) => (v > 0.3 ? C.dk : dog ? C.base : calico ? ((s > 0) !== back ? C.sad : C.patch2) : C.base));
        lg.set(R(CX + s * (W + 1.2)), GY, pawC); if (dog) lg.set(R(CX + s * (W + 1.2)) + s, GY, pawC);
      }
    }
    // ---- the body
    const bd = G();
    if (back) {
      // the rump (a dog's saddle on top), seen end-on; a sitting animal's spreads at the ground
      const ry = upright ? S.hipH * 1.1 : S.hipH * 0.75, rx = W + (upright ? 1 : 0.3), ryc = upright ? GY - ry : cy - 0.5;
      ell(bd, CX, ryc, rx, ry, (u, v) => (dog && v < 0 ? (v < -0.6 ? C.sadL : C.sad) : calico && u < -0.1 && v < 0.4 ? C.sad : calico && u > 0.1 && v < 0.4 ? C.patch2 : v > 0.55 ? C.dk : C.base));
    } else if (low) {
      ell(bd, CX, cy + 0.5, W + 1.6, chH * 0.5, (u, v) => (Math.abs(u) < 0.35 && v < 0.6 ? C.wh : calico && u > 0.35 ? C.sad : calico && u < -0.35 ? C.patch2 : v > 0.5 ? C.dk : C.base));
    } else {
      // the back showing just above and behind the shoulders, then the chest (white) in front
      ell(bd, CX, cy - chR * 0.4, W + 0.5, chR * 0.8, (u, v) => (dog && v < 0.2 ? C.sad : calico && u > 0 ? C.sad : calico && u < -0.1 ? C.patch2 : C.base));
      ell(bd, CX, cy + (upright ? chR * 0.3 : 0), W, chR * (upright ? 1.25 : 1), (u, v) => (Math.abs(u) < 0.6 && v > -0.6 ? (v > 0.7 ? C.whD : C.wh) : v > 0.5 ? C.dk : C.base));
    }
    // ---- sitting or begging face-on: the seated body behind and between the front legs, down to the ground (the
    // tummy and haunches in shadow, the white blaze running on down): without it the grass showed through his middle
    const seat = G();
    if (upright && !back) {
      const top = cy + chR * 0.6, bot = GY, sry = Math.max(1, (bot - top) / 2 + 0.6), scy = (top + bot) / 2;
      ell(seat, CX, scy, W + 0.3, sry, (u, v) => (dog && Math.abs(u) < 0.32 && v < 0.35 ? (v > 0 ? C.whD : C.wh) : v > 0.55 ? C.dk : Math.abs(u) > 0.7 ? C.dk : C.base));
    }
    // ---- the tail
    const tl = G(), sw = P.tailSw ?? 0, tipC = dog ? C.wh : calico ? C.patch2 : C.base, tC = calico ? C.sad : C.base;
    if (P.noTail) { /* (hanging off a limb: shared/village-soot.js draws it) */ }
    else if (upright && !back) {
      if (P.wrap) for (let i = 0; i < S.tail; i++) { const x = CX + W + 1 - i * 0.75; tl.set(R(x), GY - (i > S.tail - 3 ? 1 : 0), i > S.tail - 3 ? tipC : tC); }   // wrapped round her front paws
      else for (let i = 0; i < 4; i++) tl.set(R(CX + W + 2 + i * 0.7), R(GY - i * 0.3 + Math.sin(sw) * (i / 4)), i > 2 ? tipC : C.base);                 // swept on the ground beside him
    } else if (!low || back) {
      // up behind: seen face-on it shows over one shoulder; from behind it rises out of the rump
      const x0 = back ? CX : CX + W - 0.5, y0 = back ? (upright ? GY - S.hipH * 1.6 : cy - S.hipH * 0.6) : cy - chR;
      const up = P.tailUp ?? 0.6, N = back ? S.tail : Math.max(2, S.tail - 3);
      for (let i = 0; i < N; i++) { const a = i / N, x = x0 + sw * 1.2 * a * (back ? 1 : 0.5) + (back ? (dog ? 0 : a * a * 2) : i * 0.5), y = y0 - i * (0.5 + up * 0.5);
        tl.set(R(x), R(y), i > N - (dog ? 3 : 2) ? tipC : tC); if (P.puff) tl.set(R(x) + 1, R(y), tC); if (dog && i < 2) tl.set(R(x) + 1, R(y), C.base); }
    }
    // ---- the head
    const hd = G(), rx = F.headRx, ry = F.headRy, tilt = P.tilt ?? 0;
    const hx = CX + R(P.headDx ?? 0) * (back ? -1 : 1);
    let hy = (back ? (upright ? GY - S.hipH * 2.2 : cy - chR * 0.9) : cy - chR * (dog ? (upright ? 1.05 : 0.8) : (upright ? 0.55 : 0.35))) - ry + Math.max(-1, R(P.headDy ?? 0)) * (back ? 0.5 : 1) - (P.chinUp ? 1 : 0);   // (face-on a raised head only lifts a pixel: the snout up shows as the open mouth)
    if (low && !back) hy = cy - chH * 0.4 - ry + 1 + R(P.headDy ?? 0);
    if (bow && !back) hy = GY - ry - 1;
    hy = R(hy);
    if (dog) {
      ell(hd, hx, hy, rx, ry, (u, v) => (back ? (v < -0.4 ? C.lt : C.base) : Math.abs(u) < 0.28 && v < 0.2 ? C.wh : v < -0.5 && u < 0 ? C.lt : C.base));
      if (!back) {
        // the white muzzle and jowls, the black nose; the mouth under it (open: dark, a tongue)
        const my = hy + R(ry * 0.45) - (P.snoutUp ? 1 : 0);
        for (let x = -1; x <= 1; x++) { hd.set(hx + x, my, C.wh); hd.set(hx + x, my + 1, x === 0 ? C.wh : C.whD); }
        hd.set(hx, my - 1, C.nose); hd.set(hx + (tilt > 0 ? 1 : -1) * 0, my - 1, C.nose);
        if (P.mouth) { hd.set(hx, my + 1, C.nose); hd.set(hx - 1, my + 1, C.nose); hd.set(hx + 1, my + 1, C.nose); if (P.mouth > 1 || P.snoutUp) hd.set(hx, my + 2, C.nose); }
        if (P.tongue) { hd.set(hx, my + 2, C.tongue); hd.set(hx, my + 3, C.tongue); if (P.pant) hd.set(hx + 1, my + 2, C.tongue); }
        if (P.bone != null) for (let x = -2; x <= 2; x++) hd.set(hx + x, my + 2, "#f4ecd8");
      }
    } else {
      ell(hd, hx, hy, rx, ry, (u, v) => (back ? (calico && u < -0.1 && v < 0.5 ? C.sad : calico && u > 0.2 && v < 0.2 ? C.patch2 : v < -0.4 ? C.lt : C.base) : calico && u > 0.15 && v < 0.1 ? C.sad : calico && u < -0.25 && v < -0.1 ? C.patch2 : v < -0.5 && u < 0 ? C.lt : C.base));
      // two pointed ears (pink inside from the front)
      const ef = P.ear === -1 ? 1 : 0;                                                                     // ears flat (hiss, startle)
      for (const s of [-1, 1]) { const ex = hx + s * (rx - 0.6 + ef), ey = hy - ry;
        const ec = calico ? ((s > 0) !== back ? C.sad : C.patch2) : C.base; hd.set(R(ex), ey, ec); hd.set(R(ex) - s, ey, ec); if (!ef) { hd.set(R(ex), ey - 1, ec); if (!back) hd.set(R(ex) - s, ey, C.ear); } }   // big pointed ears (pink inside)
      if (!back) {
        hd.set(hx, hy + 1, C.nose);
        if (P.mouth) { hd.set(hx, hy + 2, "#a8323a"); if (P.mouth > 1) { hd.set(hx, hy + 3, "#a8323a"); hd.set(hx - 1, hy + 2, C.tongue); } }
        else if (P.tongue) hd.set(hx, hy + 2, C.tongue);
        if (P.yarn) for (let dx = -1; dx <= 1; dx++) for (let dy = 2; dy <= 3; dy++) hd.set(hx + dx, hy + dy, (dx + dy) % 2 ? "#e9dcc0" : "#a88e64");
      }
    }
    if (!back) {
      // the eyes (open, closed, happy arcs, wide); a tilt drops one eye a pixel
      const ex = dog ? 2 : R(rx * 0.5), ey = hy - (dog ? 1 : 0), lid = C.lid ?? C.eye;
      for (const s of [-1, 1]) {
        const x = hx + s * ex - (s > 0 ? 0 : 0), y = ey + (tilt ? (s > 0 ? -tilt : tilt) * 0.5 : 0);
        if (P.eyes === "closed") { hd.set(x, R(y), lid); hd.set(x - s, R(y), lid); }
        else if (P.eyes === "happy") { hd.set(x, R(y) - 1, lid); hd.set(x - 1, R(y), lid); hd.set(x + 1, R(y), lid); }
        else if (P.eyes === "wide") { hd.set(x, R(y), C.eye); hd.set(x, R(y) - 1, C.eye); hd.set(x - s, R(y) - 1, "#ffffff"); }
        else if (P.eyes === "sad") { hd.set(x, R(y), C.eye); hd.set(x + s, R(y) - 1, lid); }
        else { hd.set(x, R(y), C.eye); if (dog) hd.set(x, R(y) - 1, "#ffffff"); }
      }
    }
    if (P.blush && !back) for (const s of [-1, 1]) hd.set(hx + s * (dog ? 2 : 1) + s, hy + 1, "#f08aa0");
    if (P.leaf) { hd.set(hx, hy - ry - 1, "#5a9a40"); hd.set(hx + 1, hy - ry - 2, "#6ab04a"); hd.set(hx - 1, hy - ry - 1, "#4e8a38"); }
    // the hound's ears, hanging both sides of his head (swinging with the steps and P.ear), and his collar
    const ea = G();
    if (dog) {
      const flop = gt ? Math.sin(phase * TAU * 2 - 1.2) : 0;
      for (const s of [-1, 1]) for (let j = 0; j < S.ear[0] - 1; j++) { const x = hx + s * (rx + 0.3) + s * ((P.ear ?? 0) * 0.35 + flop * 0.4) * (j / S.ear[0]), y = hy - ry + 1 + j - (P.ear < 0 ? 0 : 0); ea.set(R(x), R(y), back ? C.ear : j > 1 ? C.earD : C.ear); if (j > 0 && j < S.ear[0] - 2) ea.set(R(x) + s, R(y), C.earD); }
      if (!back) for (let x = -1; x <= 1; x++) ea.set(hx + x, hy + ry + 1, C.collar);
      // front paws out in front, his chin on them (P.paws: lying in his dog house's doorway; the dog-house stretch)
      if (P.paws && !back) { const py = Math.min(GY - 1, R(hy + ry + 1)); for (const s of [-1, 1]) { const x = hx + s * 2 + (s > 0 ? 0 : -1); ea.set(x, py, C.wh); ea.set(x + 1, py, C.wh); ea.set(x, py + 1, C.wh); ea.set(x + 1, py + 1, C.whD); } }
    }
    // the order: from behind, head first (it's beyond the rump); face-on, body then head over it
    if (back) { comp(g, hd, false); comp(g, ea, false); comp(g, lg, false); comp(g, bd, true); comp(g, tl, true); }
    else { comp(g, tl, false); comp(g, seat, false); comp(g, lg, false); comp(g, bd, true); comp(g, hd, true); comp(g, ea, true);
      if (begPaws.length) { const bp = G(); for (const [x, y0, y1, x1] of begPaws) { line(bp, x, y0, x1, y1, dog ? 2 : 1, legC, C.dk); bp.set(R(x1), R(y1), C.wh); if (dog) bp.set(R(x1) + 1, R(y1), C.whD); } comp(g, bp, true); } }
    const og = outline(g);
    if (P.rays && !back) { voiceMarks(og, P.rays, hx + rx + (dog ? 2 : 1), hy + 1, 1); voiceMarks(og, P.rays, hx - rx - (dog ? 2 : 1), hy + 1, -1); }
    if (P.purr && P.thrum && !back) for (const s2 of [-1, 1]) { og.set(R(hx + s2 * (rx + 2)), R(hy + ry + 1), "#fff6dc"); og.set(R(hx + s2 * (rx + 3)), R(hy + ry + 2), "#fff6dc"); }
    return og;
  }
  // ---------------------------------------------------------------------------------------------- frames (cached)
  const VIEW = { S: "front", N: "back", E: "side", SE: "side", NE: "side", W: "side", SW: "side", NW: "side" };
  const FRONT_OK = new Set(["dance", "sit", "patted", "tilt", "love", "beg", "howl", "meow", "yawn", "knead", "purr", "groom", "loaf", "slowBlink", "lick", "sheepish", "lie", "nap"]);
  const cache = (window.Pip?.LRU ? new window.Pip.LRU("2d.quad", 1200) : new Map());
  const keyOf = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 2) / 2 : typeof v === "boolean" ? (v ? 1 : 0) : v));
  function frame(n) {
    const S = SPEC[n.id === "biscuit" ? "dog" : n.id]; if (!S) return null;
    const P = pose(n, S);
    const dir = n.look ?? n.dir ?? "S";
    let view = VIEW[dir] ?? "side";
    // (3D shows every act from every side: the front and back views take every posture but the rolls and the few
    // poses that only read side-on, a hind leg up or out, the in-flight stretch, a paw at the face)
    if (view !== "side" && (P.posture === "back" || P.posture === "side" || P.scratching != null || P.hindBack || P.stretch || P.arch)) view = "side";
    void FRONT_OK;
    const mirror = ["W", "SW", "NW"].includes(dir) || (view === "front" && false);
    // the leg phase: the shared gait phase (by distance walked) when the core has it; else the renderer's fallback
    const raw = P.danceGait != null && typeof n.gait !== "number" ? P.danceGait : typeof n.gait === "number" ? n.gait : (n._gaitFb ?? (n.ph ?? 0) * 1.6);
    const phase = P.gait ? Math.round((((raw % 1) + 1) % 1) * 16) / 16 : 0;
    const key = n.id + "|" + view + "|" + (mirror ? 1 : 0) + "|" + phase + "|" + keyOf(P);
    let c = cache.get(key);
    if (!c) {
      const g = view === "side" ? drawSide(S, P, phase, { _mirror: mirror }) : drawFront(S, P, phase, view === "back");
      if (S.out) g.a = g.a.map((q) => (q === BODY.O ? S.out : q === BODY.o ? S.outIn : q));
      c = { c: toCanvas(g, mirror && view === "side"), ax: CX, ay: GY };
      cache.set(key, c); if (cache.size > 3000) cache.delete(cache.keys().next().value);
    }
    return c;
  }
  window.Quad = { frame, SPEC, GAITS, pose, CW, CH, CX, GY };
})();
