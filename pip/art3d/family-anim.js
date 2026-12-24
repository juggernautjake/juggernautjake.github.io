// The family's animations in the new style: every act the shared village brain asks for (village-core.js), as rig
// poses computed from the act, its time (npc.actT), its progress (npc.k), the direction, what's held, the mood, the
// talking mouth, blinks, gestures and the rocking chair. Smooth, eased and bouncy on purpose: idle breathing,
// overlapping hair/skirt/tail motion, little head turns, happy hops.
//   Pip.FamilyAnim.pose(npc, ctx) → { outfit, pose, dir }      ctx: { rock, beat, wind, t, toward(x, y) }
//   Pip.FamilyAnim.ANIMAL_ACTS  the whole animal library (more than the village uses yet), for the viewer
(function (root) {
  "use strict";
  const Pip = root.Pip, A = Pip.Anims;
  const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (k, a, b) => clamp((k - a) / (b - a), 0, 1);           // progress through one part of a one-shot
  const mixP = (a, b, t) => A.mix(a, b, ease(clamp(t, 0, 1)));
  const over = (base, o) => { const r = { ...base, ...o }; for (const k of ["armL", "armR", "legL", "legR"]) if (o[k]) r[k] = { ...(base[k] ?? {}), ...o[k] }; return r; };
  const q = (v, n = 20) => Math.round(v * n) / n;                    // quantize (fewer unique frames to draw)

  // ---------------------------------------------------------------------------------------------- faces
  function face(n, p, o = {}) {
    const f = o.force ?? n.face;
    const F = {
      neutral: { face: n.id === "mom" ? "smile" : "neutral" }, smile: { face: "smile" }, happy: { face: "happy" },
      laugh: { face: "happy", mouth: "grin", stache: 1 }, angry: { face: "angry", browKnit: 1 }, red: { face: "oof", flush: 1, browKnit: 0.6 },
      grumpy: { eyes: "angry", mouth: "frown", brows: "angry", browKnit: 1 }, dreamy: { eyes: "happy", mouth: "o", blush: true, browLift: 1 },
      sleep: { face: "sleep" }, surprised: { face: "o", browLift: 1.4 }, proud: { eyes: "happy", mouth: "smirk", blush: true, stache: 0.6 }, tired: { face: "tired" },
      // (more moods: every one reads differently, front and side)
      sad: { face: "sad", browSad: 1, stache: -0.6 }, cry: { face: "cry", browSad: 1, stache: -0.6 }, love: { eyes: "happy", mouth: "smile", blush: true, browLift: 0.8, stache: 1 },
      scold: { face: "angry", browKnit: 1 }, sleepy: { face: "tired", browLift: -0.3 }, excited: { face: "excited", browLift: 1.2, stache: 1 }, curious: { face: "listen", browLift: 1 },
    }[f] ?? { face: "smile" };
    Object.assign(p, F);
    // talking: the mouth follows the syllables (unless the face already has its own big mouth)
    if (n.mouth && !["sleep"].includes(f) && !o.keepMouth) { p.mouth = n.mouth === 1 ? "talk1" : "talk2"; p.mouthOpen = n.mouth === 2 ? 1 : 0.5; }
    if (n.blink && !["sleep", "dreamy", "happy", "laugh", "proud"].includes(f) && !p.eyes) p.eyes = "blink";
    if (f === "happy" || f === "laugh" || f === "smile") p.stache = Math.max(p.stache ?? 0, 0.5);
    return p;
  }

  // ---------------------------------------------------------------------------------------------- people: base stances
  const breathe = (t, k = 1) => ({ sy: 1 + 0.012 * k * sin(t * 2.1), y: -0.15 * k * (1 + sin(t * 2.1)) * 0.5 });
  // GrandPip stands a little hunched, knees soft, his right hand on the cane
  const PET = { lean: 0.18, y: -0.6, head: 0.05, hand: [0.4, -1.6, 8.4], stroke: 0.6, lift: 1.4 };   // GrandPip petting Biscuit (see "pet")
  const GP_STAND = { x: 0.2, lean: 0.13, side: -0.02, y: -0.35, head: [-0.12, 0.04, 0.03], legL: { foot: [0.5, 0, 0.9] }, legR: { foot: [0.3, 0, -0.2] },
    armR: { hand: [1.0, -6.6, 2.6], elbow: 0.6 }, armL: { hand: [1.6, -7.8, 0.6] } };
  const GP_SEAT = { y: -6.2, lean: 0.02, legL: { foot: [0.9, 0.6, 4.0] }, legR: { foot: [0.8, 0.6, 3.7] }, armL: { hand: [1.9, -5.4, 2.4] }, armR: { hand: [1.9, -5.4, 2.4] }, head: [-0.05, 0, 0] };
  // Mom stands tall and easy, hands folded on her apron
  const MOM_STAND = { x: 0.3, lean: 0.0, side: 0.02, head: [0.02, 0.05, -0.04], legL: { foot: [0.3, 0, 0.6] }, legR: { foot: [0.2, 0, -0.2] },
    armL: { hand: [-1.0, -6.6, 2.5], elbow: 0.4 }, armR: { hand: [-1.0, -6.8, 2.7], elbow: 0.4 } };
  const CARRY2 = { armL: { hand: [-2.0, -4.4, 4.4], fist: 1 }, armR: { hand: [-2.0, -4.4, 4.4], fist: 1 } };
  const HIPS = { armL: { hand: [2.7, -6.0, -0.6], elbow: 1.0, fist: 1 }, armR: { hand: [2.7, -6.0, -0.6], elbow: 1.0, fist: 1 } };

  function heldProps(n, p, mode) {
    const props = [];
    const h = n.held;
    if (n.id === "grandpip" && !n.seated && !["admire", "yawn", "toss", "pet", "cough", "sniff", "reach", "flinch", "tiptoe", "giftTake", "pipeTurn", "pipeSniff", "giftHand"].includes(n.act) && h !== "slice" && h !== "leg") props.push({ kind: "cane", hand: "R" });
    if (h === "banjo") props.push({ kind: "banjo", mode: mode === "play" ? "play" : "carry", hand: "L" });
    else if (h === "pipe") props.push({ kind: "pipe", hand: "R", mouth: Boolean(p.pipeMouth), lit: (["puff", "pipeLight"].includes(n.act) && n.actT > 0.5) || n.act === "giftHand", briar: n.pipeKind === "briar" || undefined, turn: p.pipeTurn });
    else if (h === "leg") props.push({ kind: "leg", hand: "R", bite: n.act === "eat" ? clamp(n.actT / 2.8, 0, 1) : 0 });
    else if (h === "bone") props.push({ kind: "bone", hand: "R" });
    else if (h === "broom") props.push({ kind: "broom", carry: n.act !== "sweep", sw: n.act === "sweep" ? Math.round(sin(n.actT * 2.2 * Math.PI) * 4) / 4 : 0 });
    else if (h === "can") props.push({ kind: "can", hand: "R", tilt: n.act === "water" ? 1 : 0 });
    else if (h === "pie") props.push({ kind: "pie" });
    else if (h === "slices") props.push({ kind: "slices" });
    else if (h === "slice") { if (n.act === "eatPie") { props.push({ kind: "slice", lap: true, eaten: clamp(n.actT / 2.6, 0, 1) }); props.push({ kind: "fork", hand: "R", bite: sin(n.actT * TAU / 1.1) > 0.2 }); } else if (n.act === "overjoyed") props.push({ kind: "slice", lap: true }); else props.push({ kind: "slice", hand: n.id === "mom" ? "R" : "L" }); }
    // Mom's rounds: a glass (two on a tray: n 2; tipped to drink: GrandPip's "sip" sets p.sipTilt), a plate of a snack, a piece of it
    else if (h === "glass") props.push({ kind: "glass", drink: n.glass?.kind ?? "milk", level: q(n.glass?.level ?? 1, 4), n: n.glass?.n ?? 1, tilt: q(p.sipTilt ?? 0, 4), mid: n.id === "mom" && n.act !== "call", hand: n.id === "mom" && n.act === "call" ? "L" : "R" });
    else if (h === "snack") props.push({ kind: "snackPlate", what: n.snack ?? "cookies", mid: n.id === "mom" && n.act !== "call", hand: n.id === "mom" && n.act === "call" ? "L" : "R" });
    else if (h === "cookie" || h === "appleSlice" || h === "jamBread") props.push({ kind: "fruit", fruit: h, hand: "R" });
    else if (h === "candle") props.push({ kind: "candle", hand: "R" });
    else if (h === "spoon" || h === "cloth" || h === "poker") props.push({ kind: h, hand: "R" });
    else if (h === "rollingPin") props.push({ kind: "rollingPin", dough: n.act === "roll" });
    else if (h === "knitting") props.push({ kind: "knitting", hand: "L", progress: 0.5, ball: false });
    else if (["hat", "scarf", "sweater", "pants", "mittens", "boots", "steelHelm", "steelMail"].includes(h)) props.push({ kind: "garment", item: h, variant: n.heldVariant ?? null });
    p.props = props;
    return p;
  }
  const walkLegs = (ph, stride, lift) => { const w = A.walkPose(ph, { stride, lift }); return { legL: w.legL, legR: w.legR, y: w.y, twist: w.twist }; };
  // the walk phase: the SHARED gait (n.gait: 0 = left heel strike, 0.5 = right), quantized to 12 steps a cycle; a fallback
  // clock for the viewer. Stride (world px a full cycle) = 4 × walkPose's stride, so a planted foot never slides.
  const gaitPh = (n, rate) => (n.gait != null && n.gaitKind ? Math.floor(n.gait * 12) / 12 : Math.floor(((n.actT * rate) % 1) * 12) / 12);
  const STRIDE_PX = { mom: 22, grandpip: 16 };
  // a natural walk for the people: legs from the gait, a bob on each step, the weight shifting over the planted foot (hip
  // sway), arms swinging against the legs, a head bob, a lean into the walk
  function personWalk(n, o) {
    const ph = gaitPh(n, o.rate), st = (o.stride ?? STRIDE_PX[n.id] ?? 20) / 4, still = n.moving === false;
    const w = A.walkPose(ph, { stride: still ? 0.4 : st, lift: o.lift });
    const sw = sin(TAU * ph), dbl = cos(TAU * 2 * ph);                       // sw: which leg leads; dbl: −1 mid-stance, +1 at heel strikes
    const bob = -(o.bob ?? 0.6) * (0.5 + 0.5 * dbl);                           // lowest at each heel strike, up over the planted leg
    return { w, ph, sw, p: over(w, { y: bob + (o.y ?? 0), lean: o.lean ?? 0.08, side: (o.sway ?? 0.05) * sw, x: (o.shift ?? 0.35) * sw, twist: -(o.twist ?? 0.09) * sw,
      head: [(o.headPitch ?? 0.02) + 0.04 * (0.5 + 0.5 * dbl), 0.04 * sw, -0.03 * sw],
      armL: { hand: [1.8, -8.0 + abs(sw) * 0.5, 0.4 - (o.arm ?? 2.6) * sw], elbow: 0.25 }, armR: { hand: [1.8, -8.0 + abs(sw) * 0.5, 0.4 + (o.arm ?? 2.6) * sw], elbow: 0.25 } }) };
  }

  // ---------------------------------------------------------------------------------------------- GrandPip
  function grandpip(n, c) {
    const t = n.actT, k = n.k, T = c.t;
    let p, mode = null;
    const seat = (o = {}) => over({ ...GP_SEAT, lean: GP_SEAT.lean + c.rock * 0.07, head: [GP_SEAT.head[0] - c.rock * 0.04, 0, 0] }, o);
    switch (n.act) {
      case "walk": {
        // slower and older: short careful steps, stooped, the cane planted with his left foot (it swings forward with it)
        const W = personWalk(n, { rate: 0.62, lift: 0.9, bob: 0.45, y: -0.45, lean: 0.17, sway: 0.06, shift: 0.45, twist: 0.06, headPitch: -0.14, arm: 1.4 });
        const caneZ = 2.2 + 0.55 * (W.w.legL.foot[2] ?? 0);
        p = over(W.p, { armR: { hand: [1.0, -6.4 + 0.3 * Math.max(0, W.w.legL.foot[1] ?? 0), caneZ], elbow: 0.6 }, armL: { hand: [1.7, -7.8, 0.3 - 1.4 * W.sw] } });
        break;
      }
      case "tiptoe": {
        // big sneaky steps on tiptoe: knees up, leaning in, hands up by his chest, a guilty grin
        const ph = gaitPh(n, 0.9), sw = sin(TAU * ph), up = abs(sin(TAU * ph));
        p = { lean: 0.28, y: 0.4 + up * 0.5, twist: -0.1 * sw, head: [-0.25, 0.1 * sw, 0.06],
          legL: { foot: [0.3, Math.max(0, sw) * 3.2, 2.0 * sw], toe: 0.6 }, legR: { foot: [0.3, Math.max(0, -sw) * 3.2, -2.0 * sw], toe: 0.6 },
          armL: { hand: [-0.6, -3.0, 3.6], fist: 0, elbow: 0.8 }, armR: { hand: [-0.6, -2.6, 3.4], fist: 0, elbow: 0.8 } };
        face(n, p, { force: "proud" }); p.mouth = "grin";
        return hold(n, p, mode);
      }
      case "getUp": {
        const a = seg(k, 0, 0.3), b = seg(k, 0.3, 0.7), d = seg(k, 0.7, 0.88), e = seg(k, 0.88, 1);
        const hunchy = { y: -3.0, lean: 0.48, legL: { foot: [0.6, 0, 1.6] }, legR: { foot: [0.6, 0, 1.2] }, armL: { hand: [-0.2, -6.0, 3.0] }, armR: { hand: [-0.2, -6.0, 3.0] }, head: [-0.3, 0, 0] };
        const crack = over(GP_STAND, { lean: -0.12, armL: { hand: [-0.6, -6.2, -2.8] }, armR: { hand: [-0.6, -6.2, -2.8] }, head: [-0.35, 0, 0] });
        p = e > 0 ? mixP(crack, GP_STAND, e) : d > 0 ? mixP(hunchy, crack, d) : b > 0 ? mixP(seat({ lean: 0.4, armL: { hand: [-0.4, -6.4, 3.4] }, armR: { hand: [-0.4, -6.4, 3.4] } }), hunchy, b) : mixP(seat(), seat({ lean: 0.4, armL: { hand: [-0.4, -6.4, 3.4] }, armR: { hand: [-0.4, -6.4, 3.4] } }), a);
        face(n, p, { force: k < 0.7 ? "red" : k < 0.88 ? "surprised" : "happy" }); if (k < 0.7) p.flush = 0.5;
        return hold(n, p, mode);
      }
      case "sitDown": {
        const a = seg(k, 0, 0.55), b = seg(k, 0.55, 1);
        const lower = { y: -3.4, lean: 0.38, legL: { foot: [0.6, 0, 1.8] }, legR: { foot: [0.6, 0, 1.5] }, armL: { hand: [2.0, -6.0, 1.6] }, armR: { hand: [2.0, -6.0, 1.6] }, head: [-0.2, 0, 0] };
        p = a < 1 ? mixP(GP_STAND, lower, a) : mixP(lower, seat({ sy: 0.97 }), b);
        face(n, p, { force: k < 0.8 ? "tired" : "smile" });
        return hold(n, p, mode);
      }
      case "sit": case "talk": case "laugh": case "doze": case "snort": case "overjoyed": case "banjo": case "pickBanjo": case "setBanjo": case "eatPie":
      case "sigh": case "eat": case "breathe": case "yawn": case "foldQuilt": case "sip":
        if (n.seated) { p = seatedAct(n, c, seat); mode = n.act === "banjo" || (n.held === "banjo" && n.act !== "pickBanjo") ? "play" : null; break; }
      // falls through for standing versions
      case "pipePat": case "pipeLight": case "puff": case "cough": case "pipeAway": case "giftTake": case "pipeTurn": case "pipeSniff": case "giftHand":
        // the pipe in his rocking chair stays in the chair (these used to stand him up out of it)
        if (n.seated && ["pipePat", "pipeLight", "puff", "cough", "pipeAway", "giftTake", "pipeTurn", "pipeSniff", "giftHand"].includes(n.act)) { p = pipeActs(n, c, true, seat()); break; }
      // falls through
      default:
        p = standingAct(n, c);
    }
    if (!p) p = over(GP_STAND, breathe(T));
    return hold(n, p, mode);
  }
  function hold(n, p, mode) { if (!p.face && !p.eyes) face(n, p); return heldProps(n, p, mode); }
  function seatedAct(n, c, seat) {
    const t = n.actT, k = n.k; let p;
    switch (n.act) {
      case "banjo": {
        // strumming hand on the pot, fretting hand up the neck; the head bobs and a foot taps on the beat
        // strumming over the drum (a down-up on each beat), the left hand walking up and down the neck, the head
        // bobbing on the beat and tilting with the tune, a foot tapping, eyes closed on the long notes
        const b = c.beat >= 0 ? c.beat : t * 2.2, bp = b % 1, strum = sin(b * Math.PI * 2), fret = Math.floor(b / 2) % 3;
        p = seat({ lean: 0.1 + 0.03 * abs(sin(b * Math.PI)), armR: { hand: [-0.6 + 0.5 * strum, -6.4 + 1.1 * strum, 5.8], elbow: 0.7 }, armL: { hand: [5.4 - fret * 0.5, -1.6 + fret * 0.6, 5.8], elbow: 0.2 },
          legR: { foot: [0.8, 0.6 + (bp < 0.25 ? 1.4 : 0), 3.7], toe: bp < 0.25 ? 0.6 : 0 }, head: [0.12 + 0.08 * abs(sin(b * Math.PI)), 0.12 + 0.06 * sin(b * Math.PI / 4), 0.08 * sin(b * Math.PI / 2)] });
        face(n, p, { force: "happy" }); p.eyes = (Math.floor(b / 4) % 2) ? "happy" : "open"; if (!n.mouth) p.mouth = (Math.floor(b) % 4 === 0) ? "o" : "hum"; p.stache = 1;
        return p;
      }
      case "pickBanjo": case "setBanjo": {
        const reach = n.act === "pickBanjo" ? sin(k * Math.PI) : sin(k * Math.PI);
        p = seat({ side: 0.18 * reach, lean: 0.15 * reach, armR: { hand: [3.4, -9.0 * reach - 4 * (1 - reach), 1.4], elbow: 0.2 }, head: [0.2 * reach, -0.3 * reach, 0] });
        face(n, p, { force: "smile" }); return p;
      }
      case "foldQuilt": {
        // folding up Mom's quilt on his lap: hands out to its corners and back together, twice, lifting it a little as it
        // squares up; looking down at it, smiling
        const a = ease(k), sp = abs(sin(k * Math.PI * 2));
        p = seat({ head: [0.3, 0, 0], lean: 0.12, armL: { hand: [0.4 + 1.8 * sp, -6.4 + 1.6 * a, 2.6 + 1.4 * a] }, armR: { hand: [0.4 + 1.8 * sp, -6.4 + 1.6 * a, 2.6 + 1.4 * a] } });
        face(n, p, { force: "smile" }); return p;
      }
      case "doze": {
        // the head nods, the chin drops, the mouth falls open on the snore
        const nod = 0.42 + 0.06 * sin(t * 1.4), snore = (t % 2.6) < 1.0;
        p = seat({ head: [nod, 0.12, 0.12], lean: 0.08, sy: 1 + 0.02 * sin(t * 2.4), armL: { hand: [0.4, -6.4, 2.6] }, armR: { hand: [0.4, -6.4, 2.6] } });
        p.face = "sleep"; if (snore) { p.mouth = "o"; p.mouthOpen = 0.6; }
        return p;
      }
      case "snort": {
        const j = sin(k * Math.PI);
        p = seat({ head: [lerp(0.4, -0.2, seg(k, 0, 0.25)), 0, 0], y: GP_SEAT.y + j * 0.6, armL: { hand: [2, -4, 2.4] }, armR: { hand: [2, -4, 2.4] } });
        p.face = "o"; p.browLift = 1.4; return p;
      }
      case "overjoyed": {
        // kicking his feet, fists up, a big grin
        const f = t * 9;
        p = seat({ lean: -0.08, y: GP_SEAT.y + 0.3 * abs(sin(f)), legL: { foot: [0.9, 1.6 + 1.2 * sin(f), 4.6 + 1.0 * sin(f)] }, legR: { foot: [0.8, 1.6 - 1.2 * sin(f), 4.4 - 1.0 * sin(f)] },
          armL: { hand: [-0.8, -3.5 + 0.6 * sin(f * 0.5), 4.4], fist: 1 }, armR: { hand: [1.0, 7.5 + 0.8 * sin(f * 0.5), 1.0], fist: 1 }, head: [-0.15, 0.1 * sin(f * 0.5), 0.1 * sin(f * 0.5)] });
        face(n, p, { force: "laugh" }); p.blush = true; return p;
      }
      case "eatPie": {
        // the plate on his lap; fork from the plate to his mouth, a happy chew, a little wiggle
        const cyc = (t % 1.1) / 1.1, up = cyc < 0.45 ? ease(cyc / 0.45) : cyc < 0.6 ? 1 : 1 - ease((cyc - 0.6) / 0.4);
        p = seat({ lean: 0.12 - up * 0.06, armL: { hand: [-1.2, -5.4, 3.8], elbow: 0.5 }, armR: { hand: [lerp(-1.2, -2.8, up), lerp(-5.0, 3.0, up), lerp(4.0, 3.6, up)], elbow: 0.7 },
          head: [lerp(0.25, -0.05, up), 0, 0.06 * sin(t * 5)], side: 0.04 * sin(t * 4) });
        face(n, p, { force: up > 0.8 ? "happy" : "smile" }); if (up > 0.7 || cyc > 0.6 && cyc < 0.85) { p.mouth = cyc > 0.6 ? (Math.floor(t * 8) % 2 ? "talk1" : "closed") : "o"; }
        return p;
      }
      case "sip": {
        // a glass from Mom: up to his mouth (k 0–0.3), tipped back for a slow sip, eyes shut (to 0.75), then down to his lap
        const up = ease(seg(k, 0, 0.3)) * (1 - ease(seg(k, 0.78, 1))), tip = up * ease(seg(k, 0.22, 0.42)) * (1 - ease(seg(k, 0.7, 0.8)));
        p = seat({ lean: 0.04 - 0.08 * up, armR: { hand: [lerp(1.4, 0.7, up), lerp(-5.2, 3.4, up), lerp(2.8, 4.6, up)], elbow: 0.7 }, head: [-0.26 * tip, 0, 0.03] });   // (the glass a little to his right of the beard, as in 2D, so it shows)
        face(n, p, { force: "happy" }); p.eyes = tip > 0.5 ? "happy" : null; p.mouth = up > 0.5 ? "closed" : "smile";
        p.sipTilt = 0.15 * up + 0.6 * tip;
        return p;
      }
      case "eat": {
        const cyc = (t % 0.9) / 0.9, up = cyc < 0.4 ? ease(cyc / 0.4) : 1 - ease((cyc - 0.4) / 0.6);
        p = seat({ armR: { hand: [lerp(0.4, -2.6, up), lerp(-5, 3.0, up), lerp(3, 3.8, up)], elbow: 0.7 }, head: [-0.05 * up, 0.04, 0.05 * sin(t * 6)], side: 0.05 * sin(t * 3) });
        face(n, p, { force: "happy" }); p.mouth = up > 0.75 ? "grin" : Math.floor(t * 8) % 2 ? "talk1" : "closed"; p.chew = Math.floor(t * 8) % 2;
        return p;
      }
      case "laugh": {
        const b = t * 11;
        p = seat({ lean: -0.12 + 0.05 * sin(b), sy: 1 + 0.03 * sin(b), head: [-0.25 + 0.06 * sin(b), 0, 0.05 * sin(b * 0.5)], armL: { hand: [-1.6, -5.2, 3.2] }, armR: { hand: [-1.6, -5.4, 3.2] } });
        face(n, p, { force: "laugh", keepMouth: true }); p.mouth = Math.floor(b / 1.6) % 2 ? "grin" : "talk2"; return p;
      }
      case "talk": {
        const g = sin(t * 2.6);
        p = seat({ armL: { hand: [2.4 + g, -3.2 + 1.5 * Math.max(0, g), 3.2] }, head: [0, -0.25, 0.08 * g] });
        face(n, p); return p;
      }
      case "sigh": return sighPose(n, seat(), true);
      case "yawn": {
        const a = sin(k * Math.PI);
        p = seat({ lean: -0.1 * a, armL: { hand: [1.6, lerp(-5, 8, a), lerp(2.4, -0.6, a)], fist: 1 }, armR: { hand: [1.6, lerp(-5, 8, a), lerp(2.4, -0.6, a)], fist: 1 }, head: [-0.3 * a, 0, 0] });
        p.face = a > 0.3 ? "yawn" : "tired"; return p;
      }
      case "breathe": { const a = sin(k * Math.PI); p = seat({ sy: 1 + 0.04 * a, head: [-0.15 * a, 0, 0], armL: { hand: [-1.2, -4.0 + a, 3.0] } }); face(n, p, { force: "tired" }); return p; }
      default: {
        // just sitting and rocking: breathing, the odd glance around; a foot taps along if Pip whistles; a nod to Pip
        const look = sin(t * 0.37) > 0.7 ? 0.35 * sin(t * 0.37 * 3) : 0;
        p = seat({ sy: 1 + 0.012 * sin(t * 2), head: [GP_SEAT.head[0], look, 0.03] });
        if (n.gesture?.name === "nod") p.head = [0.25 * sin(n.gesture.k * Math.PI), 0, 0.05];
        if (n.tapping || n.gesture?.name === "tap") { const bp = (t * 2.2) % 1; p.legR = { foot: [0.8, 0.6 + (bp < 0.3 ? 1.1 : 0), 3.7], toe: bp < 0.3 ? 0.5 : 0 }; p.head = [0.06 * abs(sin(t * 2.2 * Math.PI)), 0.05, 0]; }
        face(n, p); return p;
      }
    }
  }
  function sighPose(n, base, seated) {
    // breathe in (shoulders up, chest out, eyes closing), a long slow breath out (shoulders drop, head lolls a touch)
    const k = n.k, inh = seg(k, 0, 0.32), exh = seg(k, 0.32, 1);
    const up = ease(inh) * (1 - ease(exh));
    const p = over(base, { sy: 1 + 0.045 * up - 0.015 * exh * (1 - exh) * 4, lean: (base.lean ?? 0) - 0.06 * up + 0.05 * exh * (1 - exh) * 3, head: [-0.22 * up + 0.1 * exh * (1 - exh) * 3, 0, 0.04 * exh],
      armL: { hand: [(base.armL?.hand?.[0] ?? 1.6), (base.armL?.hand?.[1] ?? -7) + 0.9 * up, (base.armL?.hand?.[2] ?? 1)] }, armR: { hand: [(base.armR?.hand?.[0] ?? 1.6), (base.armR?.hand?.[1] ?? -7) + 0.9 * up, (base.armR?.hand?.[2] ?? 1)] } });
    face(n, p, { force: exh > 0.15 ? "happy" : "smile" }); p.eyes = up > 0.4 || exh > 0.1 ? "happy" : null; if (exh > 0.05 && exh < 0.7) { p.mouth = "o"; }
    return p;
  }
  function standingAct(n, c) {
    const t = n.actT, k = n.k; let p;
    const st = over(GP_STAND, breathe(t));
    switch (n.act) {
      case "pet": {
        // beside Biscuit, facing her: he bends a little at the hips and knees (k 0..0.18), reaches out with the hand on the
        // camera's side (armR in the rig, both ways: W is drawn as a mirrored E) and strokes her head and back, front to back, then
        // straightens up (k 0.86..1); the other hand rests on his knee. (Without a length, a steady stroke.)
        const b = n.actDur ? ease(seg(k, 0, 0.18)) * (1 - ease(seg(k, 0.86, 1))) : 1, st = sin(t * 5.4), lift = Math.max(0, -cos(t * 5.4));
        p = over(GP_STAND, { lean: lerp(GP_STAND.lean, PET.lean, b), y: lerp(GP_STAND.y, PET.y, b), head: [lerp(-0.12, PET.head, b), 0, 0.05], legL: { foot: [0.6, 0, lerp(0.9, 1.8, b)] }, legR: { foot: [0.4, 0, lerp(-0.2, -0.8, b)] },
          armR: { hand: [lerp(1.0, PET.hand[0], b), lerp(-6.6, PET.hand[1] + PET.lift * lift, b), lerp(2.6, PET.hand[2] + PET.stroke * st, b)], elbow: lerp(0.6, 0.2, b) },
          armL: { hand: [lerp(1.6, 0.4, b), lerp(-7.8, -7.0, b), lerp(0.6, 3.4, b)] } });
        face(n, p, { force: "happy" }); if (b > 0.5) p.eyes = "happy"; return p;
      }
      case "admire": {
        // hands on the small of his back, a stretch, looking up at the sky with his eyes closed, a long breath
        const b = sin(t * 1.4);
        p = over(GP_STAND, { lean: -0.16, sy: 1 + 0.025 * b, head: [-0.45, 0.06 * sin(t * 0.5), 0.04], armL: { hand: [-0.6, -6.0, -2.8], elbow: 1.2 }, armR: { hand: [-0.6, -6.0, -2.8], elbow: 1.2 } });
        face(n, p, { force: "happy" }); p.eyes = "happy"; return p;
      }
      case "pipePat": case "pipeLight": case "puff": case "cough": case "pipeAway": case "breathe": case "giftTake": case "pipeTurn": case "pipeSniff": case "giftHand":
        return pipeActs(n, c, false, st);
      case "sniff": {
        // up on his toes, leaning in toward the pie, nose up and twitching, eyes closed, floating on the smell
        const sn = (t % 0.8) / 0.8, twitch = sn < 0.25 ? sin(sn / 0.25 * Math.PI) : 0;
        p = { lean: 0.22 + 0.04 * twitch, y: 0.6 + 0.2 * sin(t * 2), sy: 1 + 0.03 * twitch, head: [-0.38 - 0.08 * twitch, 0, 0.12 * sin(t * 1.3)],
          legL: { foot: [0.4, 0.6, 0.6], toe: 0.7 }, legR: { foot: [0.3, 0.4, -0.6], toe: 0.7 }, armL: { hand: [2.2, -6.0, -2.6], elbow: 0.8 }, armR: { hand: [2.2, -6.0, -2.6], elbow: 0.8 } };
        face(n, p, { force: "dreamy" }); p.mouth = twitch > 0.3 ? "o" : "smile"; return p;
      }
      case "reach": {
        const a = ease(k);
        p = over(GP_STAND, { lean: 0.25, y: 0.4, head: [-0.2, 0, 0], legL: { foot: [0.4, 0.4, 0.8], toe: 0.6 }, armR: { hand: [lerp(1.0, -0.6, a), lerp(-6.6, 3.4, a), lerp(2.6, 7.4, a)], elbow: 0.3 }, armL: { hand: [-0.4, -4.4, 3.0] } });
        face(n, p, { force: "proud" }); p.mouth = "grin"; return p;
      }
      case "flinch": {
        const a = seg(k, 0, 0.4);
        p = over(GP_STAND, { lean: lerp(0.25, -0.15, a), y: 0.3, head: [-0.1, 0.2, -0.1], armR: { hand: [-1.6, -2.0, 2.2], fist: 1 }, armL: { hand: [-1.0, -3.0, 2.4] } });
        p.face = "o"; p.browLift = 1.5; return p;
      }
      case "eat": {
        const cyc = (t % 0.9) / 0.9, up = cyc < 0.4 ? ease(cyc / 0.4) : 1 - ease((cyc - 0.4) / 0.6);
        p = over(st, { armR: { hand: [lerp(1.0, -2.6, up), lerp(-6, 3.0, up), lerp(2.6, 3.8, up)], elbow: 0.7 }, head: [-0.05 * up, 0.04, 0.05 * sin(t * 6)] });
        face(n, p, { force: "happy" }); p.mouth = up > 0.75 ? "grin" : Math.floor(t * 8) % 2 ? "talk1" : "closed"; return p;
      }
      case "toss": {
        // wind back, then an underhand lob toward Biscuit
        const a = seg(k, 0, 0.45), b = seg(k, 0.45, 0.75), d = seg(k, 0.75, 1);
        const back = over(GP_STAND, { lean: -0.05, twist: 0.25, armR: { hand: [1.8, -4.0, -4.0] } });
        const thr = over(GP_STAND, { lean: 0.2, twist: -0.2, armR: { hand: [0.6, 2.4, 6.0], elbow: 0.2 } });
        p = d > 0 ? mixP(thr, GP_STAND, d) : b > 0 ? mixP(back, thr, b) : mixP(GP_STAND, back, a);
        face(n, p, { force: "happy" }); return p;
      }
      case "laugh": { const b = t * 11; p = over(GP_STAND, { lean: -0.1 + 0.05 * sin(b), sy: 1 + 0.03 * sin(b), head: [-0.3, 0, 0.06 * sin(b * 0.5)], armL: { hand: [-1.6, -5.6, 3.0] }, armR: { hand: [-1.6, -5.8, 3.0] } }); face(n, p, { force: "laugh", keepMouth: true }); return p; }
      case "yawn": {
        const a = sin(k * Math.PI);
        p = over(GP_STAND, { lean: -0.12 * a, sy: 1 + 0.03 * a, armL: { hand: [1.6, lerp(-7, 8.2, a), lerp(0.6, -0.8, a)], fist: 1 }, armR: { hand: [1.6, lerp(-7, 8.2, a), lerp(2.6, -0.8, a)], fist: 1 }, head: [-0.35 * a, 0, 0] });
        p.face = a > 0.3 ? "yawn" : "tired"; return p;
      }
      case "sigh": return sighPose(n, GP_STAND, false);
      case "talk": { const g = sin(t * 2.6); p = over(st, { armL: { hand: [2.6 + g, -3.6 + 1.5 * Math.max(0, g), 3.0] }, head: [-0.05, -0.2, 0.08 * g] }); face(n, p); return p; }
      case "hatOn": case "hatOff": {
        // his straw hat (village-core gpHatOn / gpHatOff), the left hand doing it, the cane in his right:
        // on: reach out to the peg (or the rocker's back post), take it, lift it up over his head and set it on, a pat on the crown
        // off: the hand up to the brim, lift it off, over to the peg (or the post), hang it, the hand back down
        const REST = [1.6, -7.8, 0.6], PEG = [1.2, 4.6, 5.6], TOP = [-0.6, 9.4, 1.2], PAT = [-0.4, 10.4, 0.6];
        const L3 = (a, b, x) => [lerp(a[0], b[0], x), lerp(a[1], b[1], x), lerp(a[2], b[2], x)];
        let h;
        if (n.act === "hatOn") h = k < 0.3 ? L3(REST, PEG, ease(seg(k, 0, 0.3))) : k < 0.72 ? L3(PEG, TOP, ease(seg(k, 0.3, 0.72))) : k < 0.84 ? L3(TOP, PAT, sin(seg(k, 0.72, 0.84) * Math.PI)) : L3(TOP, REST, ease(seg(k, 0.84, 1)));
        else h = k < 0.25 ? L3(REST, TOP, ease(seg(k, 0, 0.25))) : k < 0.7 ? L3(TOP, PEG, ease(seg(k, 0.25, 0.7))) : L3(PEG, REST, ease(seg(k, 0.7, 1)));
        const up = Math.max(0, h[1]) / 10;
        p = over(st, { lean: GP_STAND.lean - 0.1 * up, head: [-0.12 - 0.12 * up, 0, 0.03], armL: { hand: h, elbow: 0.5 } });
        face(n, p, { force: n.act === "hatOn" && k > 0.72 ? "proud" : "smile" }); return p;
      }
      default: {
        // standing: breathing, leaning on the cane, an occasional look around; a nod for Pip
        const look = sin(t * 0.4) > 0.75 ? 0.3 * sin(t * 1.2) : 0, shift = Math.max(-1, Math.min(1, sin(t * 0.3) * 2));
        p = over(st, { head: [GP_STAND.head[0], look, 0.03], x: (st.x ?? 0) + 0.35 * shift, side: (st.side ?? 0) + 0.03 * shift });
        if (n.gesture?.name === "nod") p.head = [0.25 * sin(n.gesture.k * Math.PI), 0, 0.05];
        face(n, p); return p;
      }
    }
  }
  function pipeActs(n, c, seated, base) {
    // the pipe, sitting or standing: pat the pockets, strike a match, puff smoke rings (proud), choke, put it away
    const t = n.actT, k = n.k; let p;
    const mouth = [-2.4, 2.6, 3.6];
    switch (n.act) {
      case "pipePat": {
        const pat = abs(sin(t * 9)), find = seg(k, 0.6, 1);
        p = over(base, { armL: { hand: [2.0, -7.0 + pat, 0.8 + pat * 0.6] }, armR: { hand: [lerp(2.0, -1.0, find), lerp(-7.0 + pat, -3.0, find), lerp(0.8, 3.2, find)] }, head: [0.25 - 0.25 * find, 0.15 * sin(t * 4), 0] });
        face(n, p, { force: find > 0.5 ? "proud" : "neutral" }); p.browKnit = find > 0.5 ? 0 : 0.5; return p;
      }
      case "pipeLight": {
        // the pipe goes in his teeth; strike the match on his boot, hold it to the bowl, little sucks till it catches
        const strike = seg(k, 0.1, 0.3), hold = seg(k, 0.3, 1), suck = hold > 0 ? abs(sin(t * 12)) : 0;
        p = over(base, { armR: { hand: [1.8, 1.8, 3.8], elbow: 0.4 }, armL: { hand: [lerp(2.0, 3.4, hold), lerp(-8.0 + strike * 2, 2.4, hold), lerp(2.0, 4.0, hold)] }, head: [-0.05, -0.12, 0.05], sy: 1 + 0.015 * suck });
        face(n, p, { force: "proud" }); p.eyes = hold > 0.3 ? "happy" : null; p.mouth = "pout"; p.pipeMouth = true; return p;
      }
      case "puff": {
        // pipe in his teeth, a hand cupping the bowl; a slow draw (chest up, cheeks puffed, eyes closed), then he takes it
        // out a moment and lets a smoke ring go with a proud little look
        const cyc = (t % 1.8) / 1.8, draw = cyc < 0.45 ? ease(cyc / 0.45) : cyc < 0.6 ? 1 : 1 - ease((cyc - 0.6) / 0.4), out = cyc > 0.62 && cyc < 0.92;
        p = over(base, { sy: 1 + 0.025 * draw, armR: out ? { hand: [0.8, -1.8, 4.2], elbow: 0.6 } : { hand: [1.8, 1.4, 3.8], elbow: 0.4 }, head: [-0.08 - 0.06 * draw, out ? 0.25 : -0.12, 0.05], lean: (base.lean ?? 0) - 0.04 * draw });
        face(n, p, { force: "proud" }); p.eyes = draw > 0.5 ? "happy" : null; p.mouth = out ? "o" : "smirk"; p.stache = out ? 0 : 0.6; p.pipeMouth = !out;
        return p;
      }
      case "cough": {
        // two or three coughs (the brain's): on each one he jerks forward, a fist up at his mouth, eyes squeezed shut, a
        // puff of smoke out past the fist; his cheeks and nose go a little red; the pipe held well away in the other hand.
        // n.coughAge = seconds since the last cough (render3d reads it off the cough's smoke puff, so it lands on the sound);
        // without it (the viewer) the coughs fall at 0, 0.55 and 1.1 s
        const age = n.coughAge != null ? n.coughAge : t < 1.4 ? t % 0.55 : 9;
        const jerk = age < 0.08 ? age / 0.08 : Math.max(0, 1 - (age - 0.08) / 0.32), after = Math.min(1, age / 0.6);
        const hk = n.coughHard ? 1.6 : 1;   // (the choking fit: harder jerks)
        p = over(base, { lean: (base.lean ?? 0) + 0.04 + 0.16 * jerk * hk, y: (base.y ?? 0) - 0.5 * jerk * hk, sy: 1 - 0.04 * jerk * hk, head: [-0.06 - 0.08 * jerk * hk, 0.06, 0.06 * jerk * hk],
          armL: { hand: [-2.8, 2.6 - 0.6 * jerk, 8.6], fist: 1, elbow: 0.6 }, armR: { hand: [4.4, -3.6, 1.8], elbow: 0.1 } });
        p.face = "oof"; p.eyes = "wince"; p.flush = 1; p.mouth = "o"; p.browKnit = 1; p.pipeAway = true;
        p.coughPuff = age < 0.6 ? q(1 - after, 6) : 0;
        return p;
      }
      // a gift from Pip (gifts.js): reach out and take it; turn it over in his hands; a long sniff of the bowl; and a
      // butterscotch held out to Pip with the left hand, the new pipe lit in his teeth
      case "giftTake": {
        const a = ease(seg(k, 0, 0.6));
        p = over(base, { lean: (base.lean ?? 0) + 0.08 * a, armR: { hand: [lerp(base.armR?.hand?.[0] ?? 1.0, -0.2, a), lerp(base.armR?.hand?.[1] ?? -6.6, -2.4, a), lerp(base.armR?.hand?.[2] ?? 2.6, 6.4, a)], elbow: 0.3 }, head: [0.1 * a, 0, 0.05] });
        face(n, p, { force: n.held ? "proud" : "curious" }); return p;
      }
      case "pipeTurn": {
        const tw = Math.round(sin(t * 2.4) * 4) / 4;
        p = over(base, { armR: { hand: [-0.8, -0.8 + 0.3 * tw, 5.8], elbow: 0.5 }, armL: { hand: [-0.6, -1.4, 5.4], elbow: 0.5 }, head: [0.28, 0.08 * tw, 0.06 * tw] });
        face(n, p, { force: "curious" }); p.mouth = k > 0.6 ? "smirk" : "o"; p.pipeTurn = tw * 1.3; return p;
      }
      case "pipeSniff": {
        const sn = (t % 0.9) / 0.9, tw = sn < 0.3 ? sin(sn / 0.3 * Math.PI) : 0;
        p = over(base, { sy: 1 + 0.03 * tw, armR: { hand: [-1.6, 0.6, 4.6], elbow: 0.5 }, armL: { hand: [-0.8, -3.4, 3.4] }, head: [-0.12 - 0.06 * tw, 0, 0.05] });
        face(n, p, { force: "dreamy" }); p.eyes = "happy"; p.mouth = tw > 0.3 ? "o" : "smile"; return p;
      }
      case "giftHand": {
        const a = ease(seg(k, 0, 0.4));
        p = over(base, { armL: { hand: [lerp(1.6, -0.2, a), lerp(-7.0, -2.4, a), lerp(1.0, 6.2, a)], elbow: 0.3 }, head: [0.08, 0, 0.04] });
        face(n, p, { force: "proud" }); p.eyes = "happy"; p.pipeMouth = true; if (a > 0.3) p.prop = { kind: "butterscotch", hand: "L" }; return p;
      }
      case "pipeAway": { const a = ease(k); p = over(base, { armR: { hand: [lerp(4.6, 2.0, a), lerp(-3.0, -7.0, a), lerp(2.0, 0.8, a)] }, armL: { hand: [-1.2, -3.8, 2.8] }, head: [0.2, 0, -0.08] }); face(n, p, { force: "tired" }); return p; }
      case "breathe": { const a = sin(k * Math.PI); p = over(base, { sy: 1 + 0.05 * a, lean: (base.lean ?? 0) - 0.06 * a, head: [-0.25 * a, 0, 0], armL: { hand: [-1.6, -4.4 + a * 1.4, 2.8] } }); face(n, p, { force: "tired" }); p.eyes = "happy"; return p; }
    }
    return base;
  }

  // ---------------------------------------------------------------------------------------------- Mom
  function mom(n, c) {
    const t = n.actT, k = n.k; let p;
    const carrying = ["pie", "slices", "leg", "slice", "candle", "glass", "snack"].includes(n.held) && n.act !== "call" && n.act !== "give" && n.act !== "clap";
    switch (n.act) {
      case "walk": {
        // a quick, light bustle: skirt swishing, a little bounce
        // a quick, light bustle: hips swaying, her skirt swishing after them (follow-through), the kerchief ends trailing
        const W = personWalk(n, { rate: 1.2, lift: 1.4, bob: 0.7, lean: 0.06, sway: 0.06, shift: 0.4, twist: 0.1, arm: 2.4 }), sw = W.sw, lag = sin(TAU * W.ph - 0.9);
        p = over(W.p, { hem: [0.9 * lag, -0.5 - 0.2 * abs(lag)], hemLift: 0.15 * abs(sw), tail: [0.5 * lag, 0.1, -0.8], hair: [0.3 * lag, 0, -0.3] });
        if (n.held === "broom") Object.assign(p, { armL: { hand: [-1.2, -1.6, 3.4] }, armR: { hand: [-0.6, -6.4, 3.0] } });
        else if (n.held === "can") Object.assign(p, { armR: { hand: [1.8, -7.6, 0.8] }, armL: { hand: [1.8, -8.0, 0.4 - 2 * sw] } });
        else if (carrying) Object.assign(p, CARRY2);
        break;
      }
      case "sweep": {
        // broom strokes side to side, her body twisting with them, a hum
        const s = sin(t * 2.2 * Math.PI);
        p = over(MOM_STAND, { lean: 0.22, twist: 0.25 * s, y: -0.6, side: 0.05 * s, hem: [-0.8 * s, 0], legL: { foot: [0.8, 0, 1.6] }, legR: { foot: [0.6, 0, -1.0] },
          armL: { hand: [-1.0 + 1.0 * s, -2.6, 3.2], elbow: 0.5 }, armR: { hand: [0.4 + 1.6 * s, -7.4, 4.6], elbow: 0.5 }, head: [0.3, -0.12 * s, 0.05 * s] });
        face(n, p, { force: "happy" }); if (!n.mouth) p.mouth = "hum";
        break;
      }
      case "water": {
        const s = sin(t * 1.1);
        p = over(MOM_STAND, { lean: 0.14, side: -0.04, armR: { hand: [0.6, -2.4 + 0.4 * s, 6.2], elbow: 0.2 }, armL: { hand: [2.7, -6.0, -0.6], elbow: 1.0, fist: 1 }, head: [0.35, 0.1 * s, 0.05], hem: [0.2 * s, 0] });
        face(n, p, { force: "smile" }); if (!n.mouth) p.mouth = "hum";
        break;
      }
      case "scold": {
        // hands on hips, then a wagging finger, leaning in
        const w = sin(t * 9);
        p = over(MOM_STAND, { lean: 0.12, ...HIPS, armR: { hand: [-0.8 + 1.0 * w, 3.0, 3.6], elbow: 0.4 }, head: [0.05, 0, 0.08 * w], legL: { foot: [0.5, 0, 1.2] } });
        face(n, p, { force: "angry" }); break;
      }
      case "jig": {
        // the Homestead Hoedown (tools/theme-dance.md): the very same routine as Pip's banjoDance, step for step, from the
        // shared beat (the renderer passes c.dance = vil.dance(beat), on the eighth notes), so they dance in perfect sync
        const d = c.dance ?? A.hoedownAt(c.beat >= 0 ? c.beat : t * 2.2), hd = A.hoedown(d.move, d.t);
        p = hd.pose;
        // her skirt: it trails the travel and the sway, and flares right out on the spins
        const fl = abs(hd.spin);
        p.flare = fl; p.hemLift = 0.6 * fl;
        p.hem = fl ? [-1.3 * Math.sign(hd.spin), -0.3] : hd.sway ? [0.9 * hd.sway, 0] : [6 * (p.side ?? 0), 0.15 * (p.lean ?? 0)];
        // her faces: Pip whistles the grapevines; Mom grins through them instead
        if (p.mouth === "o" && d.move !== "sway") { p.mouth = "grin"; p.eyes = "happy"; }
        // dancing with something in her hands: it never leaves them. A one-handed thing stays in her right hand (it goes
        // out with her on a spin) and the left arm does the moves, slapping her skirt where a clap would be; a two-handed
        // thing is held in front and she dances with her feet and hips (the basket rides her left hip, the right hand on her hip)
        const h = n.held, one = { can: "side", scoop: "side", leg: "front", slice: "front", candle: "front", broom: "partner" }[h];
        if (one) {
          const out = hd.hands === "out", up = ["v", "point", "rainbow", "faceClap"].includes(hd.hands);
          p.armR = one === "side" ? { hand: out ? [4.6, -4.4, 1.0] : [1.8, -7.6, 0.8], elbow: 0.3 }
            : one === "front" ? { hand: out ? [4.0, -2.6, 2.4] : up ? [-0.6, -1.4, 4.4] : [-1.0, -4.4, 4.0], elbow: 0.4 }
            : { hand: out ? [5.0, -3.4, 2.0] : [-0.2, -4.4, 4.4], elbow: 0.4 };
          if (["prep", "clap", "apart", "faceClap"].includes(hd.hands)) p.armL = hd.k % 2 === 0 && hd.hands !== "prep" ? { hand: [1.0, -8.6, 1.6], elbow: 0.3 } : { hand: [2.2, -6.0, 2.4], elbow: 0.5 };
          else if (hd.hands === "roll") p.armL = { hand: [-1.6, -2.4 + 1.4 * (hd.k % 2 ? -1 : 1), 4.4], elbow: 0.8, fist: 1 };
        } else if (["pie", "slices", "knitting", "hat", "scarf", "sweater", "pants", "mittens", "boots", "steelHelm", "steelMail", "quilt"].includes(h)) Object.assign(p, { armL: { ...CARRY2.armL }, armR: { ...CARRY2.armR } });
        else if (h === "basket") p.armR = { ...HIPS.armR };
        break;
      }
      case "laugh": {
        const b = t * 10;
        p = over(MOM_STAND, { lean: 0.15 + 0.06 * sin(b), sy: 1 + 0.025 * sin(b), armL: { hand: [-2.4, 1.6, 3.6] }, armR: { hand: [-1.4, -5.2, 3.0] }, head: [-0.05, 0.1, 0.05 * sin(b * 0.5)] });
        face(n, p, { force: "laugh", keepMouth: true }); break;
      }
      case "wave": {
        const w = sin(t * 9);
        p = over(MOM_STAND, breathe(t)); Object.assign(p, { armR: { hand: [2.4 + 1.0 * w, 6.0, 1.2] }, head: [0, 0, 0.08], side: -0.04 });
        face(n, p, { force: "happy" }); break;
      }
      case "call": {
        // a hand cupped by her mouth, the food held up high, leaning toward the yard, a little bounce
        const b = abs(sin(t * 3.2)), callNow = Boolean(n.mouth) || (t % 5.5) < 1.4;
        p = over(MOM_STAND, { lean: callNow ? 0.18 : 0.08, y: -0.3 * b, sy: 1 + 0.015 * b, armL: { hand: callNow ? [-2.8, 3.2, 3.8] : [2.7, -6.0, -0.6], elbow: callNow ? 0.6 : 1, fist: callNow ? 0 : 1 }, armR: { hand: [2.0, 4.8 + 0.6 * b, 3.0] }, head: [callNow ? -0.12 : 0, 0.15 * sin(t * 0.7), 0.04] });
        // (a glass or a little plate from Mom's rounds: held up out to her left, clear of her head, as the 2D style has it;
        // the other hand cupped by her mouth)
        if (n.held === "glass" || n.held === "snack") { p.armL = { hand: [4.6, 3.6 + 0.6 * b, 2.6], elbow: 1, fist: 1 }; p.armR = callNow ? { hand: [-2.8, 3.2, 3.8], elbow: 0.6, fist: 0 } : { hand: [2.7, -6.0, -0.6], elbow: 1, fist: 1 }; }
        face(n, p, { force: "happy" }); if (callNow && !n.mouth) p.mouth = "shout"; break;
      }
      case "clap": {
        const cl = abs(sin(t * 6 * Math.PI / 1.0)), b = abs(sin(t * 6));
        p = over(MOM_STAND, { y: -0.3 * b + 0.4, lean: -0.04, armL: { hand: [-0.6 - 1.2 * cl, 1.0, 4.2] }, armR: { hand: [-0.6 - 1.2 * cl, 1.0, 4.2] }, head: [-0.12, 0, 0.06 * sin(t * 3)] });
        face(n, p, { force: "happy" }); p.mouth = "o"; p.blush = true; break;
      }
      case "give": {
        const a = sin(k * Math.PI * 0.5);
        p = over(MOM_STAND, { lean: 0.15 * a, armL: { hand: [lerp(-2, -0.8, a), lerp(-4.4, -1.8, a), lerp(4.4, 7.4, a)] }, armR: { hand: [lerp(-2, -0.8, a), lerp(-4.4, -1.8, a), lerp(4.4, 7.4, a)] }, head: [0.1, 0, 0.06] });
        face(n, p, { force: "happy" }); break;
      }
      case "talk": { const g = sin(t * 2.8); p = over(MOM_STAND, { ...breathe(t), armR: { hand: [2.0 + g, -3.0 + 1.6 * Math.max(0, g), 3.4] }, head: [0, 0.2, 0.08 * g] }); face(n, p); break; }
      // ---- her chores indoors (seen through the kitchen window; the near hand is armR, both ways round)
      case "stir": {
        // stirring the stew pot: the spoon round and round, the other hand on her hip, looking into the pot
        const a = t * 5.5;
        p = over(MOM_STAND, { lean: 0.14, armR: { hand: [0.6 + 1.1 * cos(a), -5.0 + 0.3 * sin(a), 5.2 + 1.1 * sin(a)], elbow: 0.4 }, armL: { ...HIPS.armL }, head: [0.3, 0, 0.04 * sin(a)], side: 0.02 * cos(a), hem: [0.2 * cos(a), 0] });
        face(n, p, { force: "smile" }); if (!n.mouth) p.mouth = "hum"; break;
      }
      case "taste": {
        // the spoon up to her lips, a blow, a sip, a happy little nod
        const e = sin(clamp(k, 0, 1) * Math.PI);
        p = over(MOM_STAND, { lean: 0.06, armR: { hand: [lerp(0.6, -1.4, e), lerp(-5.0, 1.6, e), lerp(5.2, 3.2, e)], elbow: 0.5 }, armL: { hand: [-1.0, -5.6, 3.2] }, head: [lerp(0.3, -0.06, e), 0, 0.06 * e] });
        face(n, p, { force: e > 0.6 ? "happy" : "smile" }); if (e > 0.75) p.mouth = "o"; break;
      }
      case "pinch": {
        // a pinch of salt over the pot: fingers rubbing, the spoon resting in the other hand
        const r = 0.25 * sin(t * 22);
        p = over(MOM_STAND, { lean: 0.12, armL: { hand: [0.2, -2.6 + r, 5.8], elbow: 0.3 }, armR: { hand: [0.4, -5.4, 4.6], elbow: 0.4 }, head: [0.3, 0, 0] });
        face(n, p, { force: "smile" }); break;
      }
      case "roll": {
        // rolling the dough on the counter: both hands on the pin, pushing it away and back, leaning into it
        const r = sin(t * 4.2);
        p = over(MOM_STAND, { lean: 0.12 + 0.05 * r, y: -0.3, armL: { hand: [-1.2, -6.4, 4.4 + 1.5 * r], elbow: 0.5 }, armR: { hand: [-1.2, -6.4, 4.4 + 1.5 * r], elbow: 0.5 }, head: [0.15, 0, 0.03 * r], hem: [0, 0.1 * r] });
        face(n, p, { force: "smile" }); if (!n.mouth) p.mouth = "hum"; break;
      }
      case "dust": {
        // dusting the mantel: the cloth up high, flicking side to side, her head tipped back to see
        const w = sin(t * 7);
        p = over(MOM_STAND, { lean: -0.04, y: 0.2, legL: { foot: [0.3, 0.3, 0.6], toe: 0.4 }, armR: { hand: [1.0 + 1.6 * w, 2.4, 3.8], elbow: 0.3 }, armL: { ...HIPS.armL }, head: [-0.25, 0.1 * w, 0] });
        face(n, p, { force: "smile" }); break;
      }
      case "wipe": {
        // wiping the table: the cloth in circles, the other hand flat on the table, bent over it
        const a = t * 4;
        p = over(MOM_STAND, { lean: 0.3, y: -0.3, armR: { hand: [0.4 + 1.6 * cos(a), -5.6, 5.2 + 1.0 * sin(a)], elbow: 0.4 }, armL: { hand: [-0.6, -5.8, 4.2], elbow: 0.4 }, head: [0.35, 0, 0], side: 0.03 * cos(a) });
        face(n, p, { force: "smile" }); break;
      }
      case "poke": {
        // the poker into the fire: a jab and back, both hands on it
        const th = sin(clamp(k, 0, 1) * Math.PI);
        p = over(MOM_STAND, { lean: 0.15 + 0.15 * th, legL: { foot: [0.4, 0, 1.4] }, armR: { hand: [0.4, -4.4 - 1.4 * th, 3.6 + 2.6 * th], elbow: 0.3 }, armL: { hand: [-0.6, -4.6, 3.0 + 1.6 * th], elbow: 0.5 }, head: [0.3, 0, 0] });
        face(n, p, { force: "neutral" }); break;
      }
      case "wash": {
        // the dishes in the basin: both hands down in the water, scrubbing
        const w = sin(t * 6);
        p = over(MOM_STAND, { lean: 0.26, y: -0.2, armL: { hand: [-0.6 + 0.6 * w, -6.0, 4.4], elbow: 0.4 }, armR: { hand: [-0.6 - 0.6 * w, -6.0, 4.4], elbow: 0.4 }, head: [0.38, 0, 0.03 * w] });
        face(n, p, { force: "smile" }); if (!n.mouth) p.mouth = "hum"; break;
      }
      case "sill": {
        // at the window, hands on the sill, looking out (a pie held, if she has one)
        const sw = sin(t * 0.9);
        p = over(MOM_STAND, { ...breathe(t), lean: 0.1, armL: { hand: [-0.2, -5.0, 4.8], elbow: 0.6 }, armR: { hand: [-0.2, -5.0, 4.8], elbow: 0.6 }, head: [0.02, 0.15 * sin(t * 0.4), 0.04 * sw] });
        if (carrying) Object.assign(p, CARRY2);
        face(n, p, { force: "smile" }); break;
      }
      case "lightLantern": {
        const a = ease(seg(k, 0, 0.5)), b = seg(k, 0.6, 1);
        p = over(MOM_STAND, { y: 0.6 * a, lean: -0.06, legL: { foot: [0.3, 0.5 * a, 0.6], toe: 0.7 * a }, legR: { foot: [0.2, 0.5 * a, -0.2], toe: 0.7 * a }, armR: { hand: [lerp(-1, -0.4, a), lerp(-6.8, 9.6, a) - b * 3, lerp(2.7, 2.6, a)], elbow: 0.2 }, head: [-0.4 * a, 0, 0] });
        face(n, p, { force: "smile" }); p.mouth = "o"; break;
      }
      case "yawn": { const a = sin(k * Math.PI); p = over(MOM_STAND, { armL: { hand: [-2.4, 2.0 * a - 3, 3.6] }, armR: { hand: [1.6, lerp(-7, 8, a), lerp(0.6, -0.6, a)], fist: 1 }, head: [-0.2 * a, 0, 0] }); p.face = a > 0.3 ? "yawn" : "tired"; break; }
      case "sigh": p = sighPose(n, over(MOM_STAND, HIPS), false); break;
      default: {
        // standing: breathing, a gentle sway of the skirt, hands folded; a wave for Pip; bending to pet a cat
        const sw = sin(t * 0.9);
        // a little life standing still: the weight shifting from foot to foot every few seconds (one knee softening), a glance
        const ws = sin(t * 0.42), shift = Math.max(-1, Math.min(1, ws * 2.2));
        p = over(MOM_STAND, { ...breathe(t), hem: [0.25 * sw + 0.2 * shift, 0], side: 0.02 * sw + 0.035 * shift, x: 0.5 * shift, head: [0.02, 0.1 * sin(t * 0.35), -0.04 - 0.04 * shift], legL: { foot: [0.2 + 0.2 * Math.max(0, shift), 0.3 * Math.max(0, shift), 0.3] }, legR: { foot: [0.2 + 0.2 * Math.max(0, -shift), 0.3 * Math.max(0, -shift), 0.3] } });
        if (carrying) Object.assign(p, CARRY2);
        face(n, p);
      }
    }
    if (n.gesture?.name === "wave" && ["walk", "stand", "sweep", "water"].includes(n.act)) { const w = sin(n.gesture.t * 9); p.armL = { hand: [2.4 + 0.8 * w, 6.0, 1.2] }; p.face = "happy"; }
    if (n.gesture?.name === "petCat" && n.act === "stand") { const s = sin(n.gesture.k * Math.PI); p = over(p, { lean: 0.55 * s, y: -2.0 * s, legL: { foot: [0.6, 0, 1.8] }, armR: { hand: [0.4, lerp(-6.8, -11.5, s), lerp(2.7, 5.6, s)] }, head: [0.4 * s, 0, 0] }); p.face = "happy"; }
    if (!p.face && !p.eyes) face(n, p);
    return heldProps(n, p, null);
  }

  // ---------------------------------------------------------------------------------------------- animals
  // an animal pose: p.an (see family-rig.js) + sy for breathing. Each act takes t (seconds) and k (0..1 one-shots).
  // Moving acts (walk, trot, run, stalk, sniffWalk, circle, carryYarn, tag…) get their legs from the SHARED gait (n.gait,
  // n.gaitKind: the brain advances it by the distance moved), so the feet never slide and both styles match.
  const wagOf = (n, t, speed) => sin(t * (6 + (n.wag ?? 0.5) * (speed ?? 9))) * (0.35 + 0.45 * Math.min(1.5, n.wag ?? 0.5));
  const DK = 1.55;     // the hound's size against the old dog (paw/hind offsets are in old-dog units; the rig scales them)
  const beatOf = (c) => (c.beat >= 0 ? c.beat : -1);
  // ---- the dances (tools/dance-spec.md): pure functions of the song's beat
  function dogDance(n, t, c) {
    const b = beatOf(c) >= 0 ? c.beat : t * 2.2, i = Math.floor(b), f = b - i, kk = i % 4, bar = Math.floor(b / 4);
    if (bar === 9) {
      if (kk < 3) return { an: { sit: 1, head: [-1.0, 0, 0], mouth: 0.7, tongue: false, eyes: "closed", tail: 0.15 * sin(b * TAU), tailUp: 0.6, ears: 0.1, earsBack: 0.8, pitch: 0.1 } };
      return { an: { sit: 1, head: [-0.2, 0, 0.15], mouth: 0.8, eyes: "happy", tail: sin(b * TAU * 2), tailUp: 1, ears: 0.4 } };
    }
    if (bar % 4 === 3) return { an: { gk: "trot", gait: Math.floor(((b % 4) / 4) * 16) / 16, mv: 1, head: [-0.2, 0, 0], mouth: 0.8, eyes: "happy", tail: sin(b * TAU), tailUp: 1, ears: 0.4, earBob: sin((b + 0.5) * TAU) } };
    // sitting up tall on his haunches (the beg posture: both front paws up at his chest), one paw waving high on each beat
    // (left on beats 1 and 3, right on 2 and 4: up for the first half of the beat, down by 0.9), the body bobbing down on
    // the beat, the head tipping toward the waving paw
    const lift = f < 0.5 ? 1 : f < 0.9 ? 1 - ease((f - 0.5) / 0.4) : 0, left = kk % 2 === 0, bob = Math.pow(1 - f, 3);
    const rest = [0.6, 3.2, 2.0], wave = [1.0, 3.2 + 2.8 * lift, 2.0 + 0.8 * lift];
    return { an: { sit: 1, pitch: 0.36 - 0.06 * bob, jump: -0.5 * bob, pawL: left ? [-wave[0], wave[1], wave[2]] : [-rest[0], rest[1], rest[2]], paw: left ? rest : wave,
      head: [-0.3, 0, (left ? -0.3 : 0.3) * lift], mouth: 0.7, eyes: "happy", tail: sin(b * TAU), tailUp: 1, ears: 0.4, earBob: -sin((b - 0.5) * TAU) * 0.9 }, sy: 1 - 0.03 * bob };
  }
  function catDance(n, t, c) {
    const b = beatOf(c) >= 0 ? c.beat : t * 2.2, i = Math.floor(b), f = b - i, kk = i % 4, bar = Math.floor(b / 4), sway = cos(Math.PI * b);
    // the ta-da (bar 9): a little hop on beat 1 up onto her haunches, both front paws flung up and out, chest out, tail
    // straight up, a happy open mouth, held to the end (a stretch read badly from the front: see dance-spec.md)
    if (bar === 9) { const b9 = b - 36, hop = b9 < 0.5 ? sin(b9 / 0.5 * Math.PI) : 0, up = Math.min(1, b9 / 0.35);
      return { an: { sit: 1, pitch: 0.2 + 0.28 * up, jump: 1.6 * hop, pawL: [-0.5 - 1.7 * up, 1.6 + 2.8 * up, 2.0], paw: [0.5 + 1.7 * up, 1.6 + 2.8 * up, 2.0], head: [-0.25, 0, 0.12], eyes: "happy", mouth: 0.6, tail: 0.15 * sway, tailUp: 1, ears: 1 }, sy: 1 + 0.03 * up }; }
    if (bar % 4 === 3 && bar < 9) {
      if (kk < 2) { const kick = (b * 2) % 1; return { an: { back: 1, lie: 1, kick: kick * 0.5, head: [-0.1, 0.3 * sway, 0], eyes: "happy", tail: 0.4 * sway, paw: [0.4, 1.5 + 1.2 * abs(sin(kick * Math.PI)), 1.8] }, rot: [0, 0, Math.PI * 0.92], rotY: 2.9 }; }
      if (kk === 2) { const u = ease(f); return { an: { lie: 1 - u, sit: u, head: [0, 0, 0], eyes: "happy", tail: 0.3 * sway, tailUp: 0.6 }, rot: [0, 0, Math.PI * 0.92 * (1 - u)], rotY: 2.9 }; }
      return { an: { sit: 1, pitch: 0.2, head: [-0.35, 0, 0.1], eyes: "happy", tail: 0.2 * sway, tailUp: 1, ears: 1 } };
    }
    const bat = f > 0.25 && f < 0.75 ? sin((f - 0.25) / 0.5 * Math.PI) : 0, even = i % 2 === 0;
    return { an: { sit: 1, head: [0.2 * Math.pow(1 - f, 2) - 0.05, 0.15 * sway, 0.1 * sway], eyes: "happy", pawL: even && bat > 0.05 ? [-0.3 - 0.7 * bat, 1.6 + 3.0 * bat, 2.2 + 1.4 * bat] : null, paw: !even && bat > 0.05 ? [0.3 + 0.7 * bat, 1.6 + 3.0 * bat, 2.2 + 1.4 * bat] : null,
      tail: 0.45 * sway, tailUp: 0.9, ears: 1, earTwitch: kk === 0 && f < 0.2 ? 1 : 0 }, sy: 1 - 0.02 * Math.pow(1 - f, 3) };
  }
  const DOG_ACTS = {
    stand: (n, t) => ({ an: { tail: wagOf(n, t), ears: 0.5, head: [0, 0.2 * sin(t * 0.4), 0], mouth: n.face === "happy" ? 0.5 + 0.3 * sin(t * 7) : 0, earBob: 0.15 * sin(t * 1.3) }, sy: 1 + 0.015 * sin(t * 3) }),
    sit: (n, t) => ({ an: { sit: 1, tail: wagOf(n, t) * 0.8, tailUp: 0.3, ears: 0.6, head: [-0.1, 0.25 * sin(t * 0.35), 0], mouth: n.face === "happy" ? 0.6 + 0.4 * sin(t * 8) : 0 }, sy: 1 + 0.018 * sin(t * 3.4) }),
    // the moving acts: legs from the shared gait (the wrapper adds gk/gait), here only the head, ears, tail, mouth
    walk: (n, t) => ({ an: { tailUp: 0.8, ears: 0.5, head: [0.1, 0, 0] } }),
    trot: (n, t) => ({ an: { tailUp: 0.9, ears: 0.6, head: [-0.02, 0, 0], mouth: 0.5 } }),
    run: (n, t) => ({ an: { tailUp: 0.5, ears: 0.2, earsBack: 0.8, head: [-0.2, 0, 0], mouth: 1 } }),
    sniffWalk: (n, t) => ({ an: { head: [0.85, 0.3 * sin(TAU * (n.gait ?? 0)), 0.08 * sin(TAU * (n.gait ?? 0))], mouth: 0, tailUp: 1, ears: 0.3 } }),
    circle: (n, t) => ({ an: { head: [0.45, 0.4, 0], tail: wagOf(n, t) * 0.3, tailUp: 0.5, ears: 0.4 } }),
    sniff: (n, t) => ({ an: { head: [0.85 + 0.08 * sin(t * 14), 0.25 * sin(t * 1.3), 0], tail: wagOf(n, t) * 0.5, ears: 0.4, crouch: 0.15 } }),
    hop: (n, t) => { const h = abs(sin(t * 6)); return { an: { jump: h * 3.2, tail: wagOf(n, t, 14), head: [-0.3, 0, 0], mouth: 1, ears: 0.6, earBob: h, paw: h > 0.3 ? [0.8, 1.5, 2.6] : null, pawL: h > 0.3 ? [-0.8, 1.5, 2.6] : null } }; },
    // scratching behind his ear with a hind leg (sitting, head tipped down to meet it)
    scratch: (n, t) => ({ an: { sit: 1, hind: [0.9, 3.4 + 0.6 * sin(t * 30), 3.6], head: [0.3, 0.45, 0.55], eyes: "closed", tail: 0.2 * sin(t * 6), mouth: 0.4, ears: 0.3, earBob: 0.4 * sin(t * 30) } }),
    nap: (n, t) => ({ an: { lie: 1, head: [0.55, 0.3, 0.12], eyes: "closed", tail: 0.1 * sin(t * 0.8), tailUp: 0, ears: 0.15 + ((t % 6) < 0.25 ? 0.6 : 0) }, sy: 1 + 0.03 * sin(t * 1.9) }),
    // in his dog house (as 2D, art2d/quad-art.js): lying with his front paws out, chin on them (denLie: watching, a slow blink
    // now and then); asleep (denNap: an ear twitch every 6.1 s, a sleepy tail thump at actT % 7.3 >= 6.9, the clock core
    // plays the thump on); head up for a pat; the big front stretch out of the door (chest down, paws reaching, a yawn)
    denLie: (n, t) => ({ an: { lie: 1, head: [0.18, 0, 0], eyes: (t % 4.2) < 0.2 ? "closed" : "open", tail: 0.15 * sin(t * 1.2), tailUp: 0, ears: 0.2, mouth: 0 }, sy: 1 + 0.02 * sin(t * 2.2) }),
    denNap: (n, t) => { const tw = (t % 6.1) < 0.25 ? 1 : 0, th = (t % 7.3) >= 6.9; return { an: { lie: 1, head: [0.3, 0, 0.06], eyes: "closed", tail: th ? 0.7 * sin(t * 30) : 0.05, tailUp: 0, ears: 0.15 + 0.6 * tw, earTwitch: tw, mouth: 0 }, sy: 1 + 0.035 * sin(t * 1.9) }; },
    denPatted: (n, t) => ({ an: { lie: 1, head: [-0.2, 0.1 * sin(t * 2), 0.15 * sin(t * 1.4)], eyes: "happy", mouth: 0.8, tail: wagOf(n, t, 16), ears: 0.3 }, sy: 1 + 0.02 * sin(t * 5) }),
    denStretch: (n, t, k) => { const a = sin((k || 0.5) * Math.PI); return { an: { pitch: -0.45 * a, crouch: 0.2 * a, stretch: a, pawL: [-0.6, 0.3, 2.0 + 1.6 * a], paw: [0.6, 0.3, 2.0 + 1.6 * a], head: [-0.3 * a, 0, 0], eyes: "closed", mouth: k > 0.3 && k < 0.75 ? 0.9 : 0, tongue: false, tail: 0.1, tailUp: 1, ears: 0.4 } }; },
    lie: (n, t) => ({ an: { lie: 1, head: [-0.05, 0.3 * sin(t * 0.3), 0], tail: wagOf(n, t) * 0.4, tailUp: 0.1, ears: 0.5, mouth: 0.4 + 0.3 * sin(t * 6) }, sy: 1 + 0.02 * sin(t * 2.6) }),
    // the flop: front end down, then the back, a big sigh as he settles onto his side
    flop: (n, t, k) => { const a = ease(seg(k, 0, 0.55)), b = ease(seg(k, 0.55, 1)); return { an: { sit: a * (1 - b), lie: b, crouch: 0.4 * a * (1 - b), roll: 0.2 * b, head: [0.2 + 0.3 * b, 0.3 * b, 0], eyes: b > 0.6 ? "closed" : "open", tail: 0.1, tailUp: 0.2, ears: 0.3, mouth: b > 0.5 ? 0.3 : 0 }, sy: 1 - 0.05 * sin(b * Math.PI) }; },
    patted: (n, t) => ({ an: { sit: 1, head: [-0.35, 0.1 * sin(t * 2), 0.2 * sin(t * 1.4)], eyes: "happy", tail: wagOf(n, t, 16) * 1.2, mouth: 0.8, ears: 0.2 }, sy: 1 + 0.02 * sin(t * 5) }),
    belly: (n, t) => ({ an: { back: 1, lie: 1, kick: t * 2.2, head: [-0.2, 0.3 * sin(t * 3), 0], eyes: "happy", mouth: 1, tail: wagOf(n, t, 16) }, rot: [0, 0, Math.PI * 0.92], rotY: 4.6 }),
    rollOver: (n, t, k) => ({ an: { lie: 1, back: k > 0.5 ? 1 : 0, kick: t, head: [0, 0, 0], eyes: "happy", mouth: 0.6, tail: 0.5 }, rot: [0, 0, Math.PI * 0.92 * (n.dirBack ? 1 - k : k)], rotY: 4.6 }),
    // the shake: it starts at his head (ears flapping) and rolls down his body to the tip of his tail
    shake: (n, t, k) => { const kk = n.actDur ? k : (t % 1); const w = sin(t * 42), head = Math.max(0, 1 - kk * 2.2), body = sin(Math.min(1, kk * 1.6) * Math.PI), tail = seg(kk, 0.45, 0.9) > 0 && kk < 0.95 ? 1 : 0;
      return { an: { roll: 0.32 * w * body, head: [0, 0, 0.6 * w * Math.max(head, body * 0.5)], ears: 0.5, earBob: w * Math.max(head, body), tail: 0.7 * sin(t * 42 + 2) * tail, tailUp: 0.7, eyes: "closed", mouth: 0.3 }, sy: 1 - 0.02 * body }; },
    catch: (n, t, k) => ({ an: { jump: 3.6 * sin(k * Math.PI), head: [-0.5, 0, 0], mouth: k < 0.6 ? 1 : 0.3, bone: k > 0.5 ? 1 : null, tail: wagOf(n, t, 16), ears: 0.6, earBob: 1, paw: [0.8, 2.6, 2.4] } }),
    gnaw: (n, t) => ({ an: { lie: 1, head: [0.45, 0.25, 0.3 * sin(t * 7)], bone: n.boneLeft ?? 1, mouth: 0.25 + 0.25 * abs(sin(t * 9)), tongue: false, eyes: (t % 3) < 2 ? "happy" : "open", tail: wagOf(n, t) * 0.8, ears: 0.4 } }),
    lick: (n, t) => ({ an: { sit: 1, head: [-0.15, 0, 0.1], mouth: 1, eyes: "happy", tail: wagOf(n, t), ears: 0.4 } }),
    tilt: (n, t) => ({ an: { sit: 1, head: [-0.1, 0.1, 0.5], ears: 1, tail: wagOf(n, t) * 0.4 } }),
    bark: (n, t) => { const b = (t % 0.3) / 0.3; return { an: { jump: b < 0.3 ? 0.8 : 0, head: [-0.25 - 0.15 * (b < 0.4 ? 1 : 0), 0, 0], mouth: b < 0.4 ? 1 : 0.2, tongue: false, tail: wagOf(n, t, 14), ears: 0.9, earBob: b < 0.3 ? 0.6 : 0, paw: b < 0.3 ? [0.8, 0.8, 2.6] : null } }; },
    dig: (n, t) => ({ an: { crouch: 0.6, pitch: -0.2, paw: [0.6, 0.8 + 0.8 * sin(t * 18), 2.4 - 1.4 * sin(t * 18)], head: [0.55, 0, 0], tail: wagOf(n, t, 14), ears: 0.6 } }),
    playBow: (n, t) => ({ an: { pitch: -0.42, crouch: 0.2, head: [-0.35, 0.15 * sin(t * 3), 0.1], mouth: 1, tail: wagOf(n, t, 16), tailUp: 1, ears: 0.8, earBob: 0.3 * sin(t * 6), pawL: [-0.6, 0.2, 3.4], paw: [0.6, 0.2, 3.4] } }),
    beg: (n, t) => ({ an: { sit: 1, pitch: 0.35, paw: [0.6, 3.6 + 0.4 * sin(t * 6), 2.0], head: [-0.4, 0, 0.12 * sin(t * 2)], eyes: "wide", tail: wagOf(n, t), ears: 0.9 } }),
    // a hound's howl: sits, head thrown right back, mouth an "o", ears hanging back
    howl: (n, t) => ({ an: { sit: 1, pitch: 0.1, head: [-1.0 - 0.06 * sin(t * 5), 0, 0], mouth: 0.7 + 0.15 * sin(t * 4), tongue: false, eyes: "closed", tail: 0.15, tailUp: 0.5, ears: 0.1, earsBack: 0.9 } }),
    carry: (n, t) => ({ an: { bone: 1, head: [-0.15, 0, 0], tail: wagOf(n, t, 14), tailUp: 1, ears: 0.6 } }),
    chaseTail: (n, t) => ({ an: { gait: (t * 4) % 1, stride: 1.1, head: [0.1, 0.9, 0.2], tail: 0.8 * sin(t * 10), mouth: 1, ears: 0.3, earBob: 1 } }),
    jump: (n, t, k) => ({ an: { jump: 5 * sin((k || (t % 0.8) / 0.8) * Math.PI), head: [-0.3, 0, 0], mouth: 1, tail: wagOf(n, t, 14), ears: 0.4, earBob: 1 } }),
    dance: (n, t, k, c) => dogDance(n, t, c),
  };
  const catTail = (n, t, busy = n.tail ?? 0.3) => 0.25 * sin(t * (1.6 + busy * 3)) + (busy > 0.7 ? 0.18 * sin(t * 13) : 0);
  const CAT_ACTS = {
    stand: (n, t) => ({ an: { tail: catTail(n, t), tailUp: 0.9, ears: 1, head: [0, 0.3 * sin(t * 0.4), 0] }, sy: 1 + 0.012 * sin(t * 3) }),
    // sitting: her tail wrapped neatly round her front paws, the tip twitching now and then
    sit: (n, t) => ({ an: { sit: 1, wrap: 1, tail: 1, flick: (t % 3.4) < 0.4 ? sin(t * 20) : 0, ears: 1, earTwitch: (t % 4) < 0.15 ? 1 : 0, head: [-0.05, 0.35 * sin(t * 0.3), 0], eyes: (t % 5) < 0.18 ? "closed" : "open" }, sy: 1 + 0.015 * sin(t * 3) }),
    // walking: tail up with a curled tip that sways with each step, a little head bob (the legs: the shared gait)
    walk: (n, t) => ({ an: { tail: 0.25 * sin(TAU * (n.gait ?? 0)), tailUp: 1, ears: 1, head: [0.06, 0, 0] } }),
    trot: (n, t) => ({ an: { tail: 0.2 * sin(TAU * (n.gait ?? 0)), tailUp: 0.9, ears: 1, head: [0, 0, 0] } }),
    run: (n, t) => ({ an: { tail: 0.15 * sin(t * 9), tailUp: 0.45, ears: 0.6, earsFlat: 0.3, crouch: 0.3, head: [-0.1, 0, 0] } }),
    circle: (n, t) => ({ an: { tail: 0.4 * sin(t * 3), tailUp: 0.9, ears: 1, head: [0.35, 0.5, 0] } }),
    // (Soot lying along an oak limb: as the loaf, his tail left off here: it hangs down off the limb, drawn by
    // shared/village-soot.js drawTail in both styles)
    branch: (n, t) => ({ an: { lie: 1, tuck: true, noTail: true, ears: 1, eyes: (t % 4) < 1.2 ? "happy" : "open", head: [0.05, 0.2 * sin(t * 0.25), 0] }, sy: 1 + 0.018 * sin(t * 2.4) }),
    branchNap: (n, t) => ({ an: { lie: 1, tuck: true, noTail: true, head: [0.45, 0.15, 0.1], eyes: "closed", ears: 0.6 + ((t % 7) < 0.2 ? 0.4 : 0), earTwitch: (t % 7) < 0.2 ? 1 : 0 }, sy: 1 + 0.03 * sin(t * 2.2) }),
    loaf: (n, t) => ({ an: { lie: 1, tuck: true, wrap: 0.8, tail: 1, tailUp: 0, ears: 1, eyes: (t % 4) < 1.4 ? "happy" : "open", head: [0.05, 0.2 * sin(t * 0.25), 0] }, sy: 1 + 0.018 * sin(t * 2.4) }),
    // the donut: curled up, head tucked round to her tail, the tail over her nose; slow breathing, an ear twitch now and then
    curl: (n, t) => ({ an: { lie: 1, tuck: true, curl: 1, head: [0.75, 1.25, 0.45], eyes: "closed", wrap: 1, tail: 1, tailUp: 0, ears: 0.6 + ((t % 7) < 0.2 ? 0.4 : 0), earTwitch: (t % 7) < 0.2 ? 1 : 0 }, sy: 1 + 0.035 * sin(t * 1.7) }),
    groom: (n, t) => { const lick = sin(t * 9); return (Math.floor(t / 2.2) % 2) ? { an: { sit: 1, head: [0.65, 1.0, 0.1], eyes: "closed", mouth: 0.4 + 0.3 * lick, tail: catTail(n, t) * 0.3, ears: 0.8 } } : { an: { sit: 1, paw: [0.2, 3.0 + 0.6 * lick, 1.8], head: [0.3, 0.2, 0.3], eyes: "closed", mouth: 0.5, tail: catTail(n, t) * 0.3, ears: 0.8 } }; },
    // washing her face: lift a paw, lick it 3–4 times, wipe it up over her ear and face; again (a 2.4 s cycle)
    washFace: (n, t) => { const cy = t % 2.4; if (cy < 1.4) { const l = abs(sin(cy / 1.4 * Math.PI * 4)); return { an: { sit: 1, wrap: 0.6, tail: 1, paw: [0.3, 3.2 + 0.4 * l, 2.1], head: [0.45 + 0.1 * l, 0.15, 0.1], mouth: 0.3 + 0.5 * l, eyes: "closed", ears: 0.9 } }; }
      const w = ease((cy - 1.4) / 1.0); return { an: { sit: 1, wrap: 0.6, tail: 1, paw: [0.6 + 0.4 * w, 3.4 + 1.8 * sin(w * Math.PI), 2.2 - 1.0 * w], head: [0.3, 0.3 - 0.4 * w, 0.45 * sin(w * Math.PI)], eyes: "closed", ears: 0.5 + 0.5 * (1 - sin(w * Math.PI)) } }; },
    // the stretch, front first: chest down, rear up, front paws reaching out with the toes spread; then the back legs, one at a time
    stretch: (n, t, k) => { const a = sin((k || 0.5) * Math.PI); return { an: { pitch: -0.48 * a, crouch: 0.15 * a, stretch: a, pawL: [-0.4, 0.3, 1.5 + 2.2 * a], paw: [0.4, 0.3, 1.5 + 2.2 * a], head: [-0.25 * a, 0, 0], eyes: "closed", mouth: a > 0.7 ? 0.5 : 0, tail: 0.1, tailUp: 1, ears: 0.8 } }; },
    stretchBack: (n, t, k) => { const a = sin((k || 0.5) * Math.PI); return { an: { pitch: 0.12 * a, hind: [0.4, 0.8 * a, -1.2 - 2.8 * a], head: [0.1, 0, 0], eyes: "happy", tail: 0.2 * a, tailUp: 0.7, ears: 0.9 } }; },
    rub: (n, t) => ({ an: { gait: (t * 0.9) % 1, stride: 0.4, roll: 0.25 * sin(t * 3), head: [0.1, -0.4, 0.3 * sin(t * 3)], eyes: "happy", tail: 0.15 * sin(t * 2), tailUp: 1, ears: 0.9 } }),
    nap: (n, t) => ({ an: { lie: 1, tuck: true, head: [0.55, 0.6, 0.3], eyes: "closed", wrap: 0.9, tail: 1, tailUp: 0, ears: 0.6 + ((t % 7) < 0.2 ? 0.4 : 0), earTwitch: (t % 7) < 0.2 ? 1 : 0 }, sy: 1 + 0.03 * sin(t * 2.2) }),
    roll: (n, t) => ({ an: { back: 1, lie: 1, kick: t * 1.2, head: [-0.1, 0.4 * sin(t * 2), 0], eyes: "happy", tail: 0.4 * sin(t * 3) }, rot: [0, 0, Math.PI * 0.92 * (0.75 + 0.25 * sin(t * 1.6))], rotY: 2.9 }),
    swat: (n, t, k) => ({ an: { sit: 0.4, crouch: 0.3, paw: [0.4, 2.6 + 1.8 * sin(k * Math.PI * 3), 2.6 + 1.6 * sin(k * Math.PI * 3)], head: [-0.25, 0, 0], eyes: "wide", tail: catTail(n, t, 1), ears: 1 } }),
    pounce: (n, t, k) => k < 0.45 ? { an: { crouch: 1, pitch: -0.1, roll: 0.12 * sin(t * 30), head: [-0.1, 0, 0], eyes: "wide", tail: 0.4 * sin(t * 20), tailUp: 0.1, ears: 1 } } : { an: { jump: 3.2 * sin((k - 0.45) / 0.55 * Math.PI), fly: sin((k - 0.45) / 0.55 * Math.PI), stretch: 0.6, head: [-0.2, 0, 0], eyes: "wide", tail: 0.2, tailUp: 0.6, paw: [0.4, 2.6, 3.6], pawL: [-0.4, 2.6, 3.6] } },
    hop: (n, t, k) => ({ an: { jump: 4.2 * sin((k || 0.5) * Math.PI), stretch: 0.5, head: [-0.3, 0, 0], tailUp: 0.7, tail: 0.2 } }),
    // the leap (onto the porch, the rail, or down): crouch and butt-wiggle, the body stretched out in flight, a landing squash
    leap: (n, t, k) => {
      if (k < 0.3) return { an: { crouch: 1, pitch: -0.15, roll: 0.14 * sin(t * 32), head: [-0.35, 0, 0], eyes: "wide", tail: 0.35 * sin(t * 20), tailUp: 0.2, ears: 1 }, sy: 0.94 };
      if (k < 0.82) { const u = (k - 0.3) / 0.52; return { an: { fly: sin(Math.min(1, u * 1.4) * Math.PI * 0.5) * (1 - Math.max(0, u - 0.75) * 2), stretch: 0.4, pitch: -0.25 + 0.5 * u, head: [-0.2 + 0.3 * u, 0, 0], tail: 0.1, tailUp: 0.4, ears: 1 }, sy: 1.04 }; }
      const l = (k - 0.82) / 0.18; return { an: { crouch: 0.7 * (1 - l), head: [0.1, 0, 0], tail: 0.2, tailUp: 0.7, ears: 1 }, sy: 1 - 0.07 * (1 - l), sx: 1 + 0.04 * (1 - l) };
    },
    perch: (n, t) => ({ an: { sit: 1, wrap: 0.7, tail: 1, tailUp: 0, ears: 1, head: [0.1, 0.4 * sin(t * 0.33), 0], eyes: (t % 6) < 0.2 ? "closed" : "open" }, sy: 1 + 0.015 * sin(t * 3) }),
    // staring at the other cat through the window glass: sitting up tall, ears forward (a twitch now and then), the tail
    // out behind swishing side to side, slow, then faster (n.tail 0..1: shared/village-patches.js winds it up); as 2D
    stare: (n, t) => { const b = n.tail ?? 0.4, sw = sin(t * (2.2 + 7 * b)); return { an: { sit: 1, pitch: 0.06, head: [-0.12, 0.06 * sin(t * 0.7), 0], eyes: "wide", ears: 1, earTwitch: (t % 2.6) < 0.18 ? 1 : (t % 3.7) < 0.12 ? -1 : 0, tail: (0.3 + 0.35 * b) * sw, tailUp: 0.3, flick: b > 0.7 ? sin(t * 16) * 0.5 : 0 }, sy: 1 + 0.01 * sin(t * 3) }; },
    // watching (a bird): low, the tail tip flicking, ears swivelling
    watch: (n, t) => ({ an: { crouch: 0.5, sit: 0.4, head: [-0.1, 0.15 * sin(t * 0.8), 0.06 * sin(t * 2.5)], eyes: "wide", tail: 0.15, tailUp: 0.1, flick: sin(t * 14) * ((t % 1.6) < 0.8 ? 1 : 0.2), ears: 1, earTwitch: sin(t * 3) } }),
    // alert at a sound: sitting up tall, ears turning one way then the other, head following
    alert: (n, t) => { const look = sin(t * 1.3); return { an: { sit: 1, pitch: 0.12, head: [-0.2, 0.7 * look, 0.05], eyes: "wide", ears: 1, earTwitch: look, tail: 0.1, tailUp: 0.3, flick: (t % 1.2) < 0.3 ? 1 : 0 } }; },
    proud: (n, t) => ({ an: { sit: 1, pitch: 0.2, head: [-0.38, 0.1 * sin(t * 0.8), 0.1], eyes: "happy", tail: 0.15 * sin(t * 2), tailUp: 1, ears: 1 }, sy: 1.02 }),
    meow: (n, t, k) => ({ an: { sit: 1, wrap: 0.5, tail: 1, head: [-0.35, 0, 0.1], mouth: sin((k || 0.5) * Math.PI), tailUp: 0.6, ears: 1 } }),
    purr: (n, t) => ({ an: { lie: 0.6, tuck: true, head: [-0.3, 0.2, 0.3 + 0.1 * sin(t * 2)], eyes: "happy", tail: 0.08 * sin(t * 2), tailUp: 0.4, ears: 0.8, paw: [0.4, 0.4 + 0.5 * abs(sin(t * 3)), 2.2] }, sy: 1 + 0.02 * sin(t * 18) }),
    knead: (n, t) => ({ an: { lie: 0.3, crouch: 0.3, paw: [0.4, 0.3 + 0.9 * Math.max(0, sin(t * 7)), 2.2], pawL: [-0.4, 0.3 + 0.9 * Math.max(0, -sin(t * 7)), 2.2], head: [0.1, 0, 0.1], eyes: "happy", tail: 0.1 * sin(t * 2), tailUp: 0.8, ears: 0.8 } }),
    yawn: (n, t, k) => ({ an: { sit: 1, head: [-0.5 * sin((k || 0.5) * Math.PI), 0, 0], mouth: 1.2 * sin((k || 0.5) * Math.PI), eyes: "closed", tail: 0.1, ears: 0.5 } }),
    arch: (n, t, k) => { const a = sin((k || 0.5) * Math.PI); return { an: { pitch: 0.05, crouch: -0.6 * a, roll: 0, head: [0.3 * a, 0, 0], tailUp: 1, tail: 0.3 * sin(t * 3), eyes: "happy", ears: 0.7, puff: a } }; },
    climb: (n, t) => ({ an: { pitch: 0.7, gait: (t * 2) % 1, stride: 0.8, head: [-0.5, 0, 0], tailUp: 0.6, tail: 0.2 * sin(t * 4), ears: 1 } }),
    chaseTail: (n, t) => ({ an: { gait: (t * 4) % 1, stride: 1.1, head: [0.15, 1.0, 0.2], tail: 0.9 * sin(t * 10), tailUp: 0.5, eyes: "wide", ears: 1 } }),
    slowBlink: (n, t) => ({ an: { sit: 1, wrap: 1, tail: 1, head: [-0.05, 0, 0.1], eyes: (t % 2.4) < 1.1 ? "happy" : "open", tailUp: 0.2, ears: 0.9 } }),
    startle: (n, t, k) => ({ an: { jump: 3.4 * sin((k || 0.5) * Math.PI), crouch: -0.6, head: [-0.2, 0, 0], eyes: "wide", tailUp: 1, tail: 0, ears: 0.4, earsFlat: 0.6, puff: 1 } }),
    dance: (n, t, k, c) => catDance(n, t, c),
  };
  // sensible stand-ins (the brain may ask for an act an animal doesn't have)
  const DOG_ALIAS = { patted: "patted", walk: "walk", stalk: "sniffWalk", sneak: "sniffWalk", tag: "run", chase: "run" }, CAT_ALIAS = { lick: "groom", bark: "meow", trot: "trot", lie: "loaf", patted: "purr", hop: "hop", flop: "loaf", sniffWalk: "walk", sneak: "stalk" };
  // which acts move on the shared gait (and which gait their legs use when the brain hasn't said)
  const GAIT_ACT = { walk: "walk", trot: "trot", run: "run", stalk: "stalk", tag: "run", carryYarn: "trot", carry: "trot", chase: "run", sniffWalk: "walk", circle: "walk", sneak: "stalk", strut: "walk" };
  function animal(n, c) {
    const isDog = n.id === "biscuit", lib = isDog ? DOG_ACTS : CAT_ACTS;
    const name = lib[n.act] ? n.act : (isDog ? DOG_ALIAS : CAT_ALIAS)[n.act] ?? (n.act === "nap" ? "nap" : "stand");
    const fn = lib[name] ?? lib.stand;
    const t = n.actT, k = n.k;
    const p = fn(n, q(t, 12), q(k, 12), c) ?? {};
    p.an = p.an ?? {};
    const gk = GAIT_ACT[n.act] ?? GAIT_ACT[name];
    if (gk) {
      // the legs walk on the shared gait: phase n.gait, the kind the brain chose (n.gaitKind) or the act's own
      delete p.an.stride;
      const kind = GAIT_ACT[n.act] ? (n.gaitKind && n.gaitKind !== "walk" && gk === "walk" && n.act !== "walk" ? gk : n.gaitKind ?? gk) : gk;
      const gph = Math.floor((n.gait ?? 0) * 12) / 12, mv = n.moving === false ? 0 : 1;
      p.an.gk = kind === "stalk" || kind === "walk" || kind === "trot" || kind === "run" ? kind : gk; p.an.gait = gph; p.an.mv = mv;
      // the secondary motion that goes with the steps: the hound's ears flop (lagging), the tail swings
      if (isDog && mv) { const amp = p.an.gk === "run" ? 0.7 : p.an.gk === "trot" ? 0.9 : 0.55; p.an.earBob = (p.an.earBob ?? 0) + amp * sin(TAU * 2 * gph - Math.PI / 2); p.an.tail = (p.an.gk === "run" ? 0.2 : 0.45) * sin(TAU * gph) * (1 + 0.5 * Math.min(1, (n.wag ?? 0.5) - 0.4)); }
      if (!isDog && p.an.gk === "stalk") { p.an.crouch = Math.max(p.an.crouch ?? 0, 0.9); p.an.tailUp = 0; p.an.flick = sin(t * 9) * 0.6; }
    }
    if (n.face === "sleep" && !p.an.eyes) p.an.eyes = "closed";
    if (n.face === "happy" && !p.an.eyes && isDog && name !== "bark") p.an.eyes = (t % 3) < 0.4 ? "happy" : "open";
    if (n.blink && (!p.an.eyes || p.an.eyes === "open")) p.an.eyes = "closed";
    if (isDog && n.held === "bone" && p.an.bone == null) p.an.bone = n.boneLeft ?? 1;
    if (!isDog && n.leaf > 0) p.an.leaf = true;
    emote(n, p, isDog, t, name);
    vocal(n, p, isDog);
    p.an.tail = (p.an.tail ?? 0) * (1 + 0.25 * (c.wind ?? 0));
    return p;
  }

  // ---- the animals' moods (n.face, set by the brain) on top of whatever act: tools/animal-acts.md "Moods and voices".
  // Only the head, ears, eyes, brows, tail and breath change, so they never fight the act's body pose; an act that has
  // its own eyes (asleep, eyes shut while washing) keeps them
  const RESTING = ["branch", "branchNap", "nap", "curl", "loaf", "lie", "belly", "roll", "rollOver", "tumble", "gnaw", "denLie", "denNap", "denPatted"];
  function emote(n, p, isDog, t, name) {
    const a = p.an, f = n.face, plainEyes = !a.eyes || a.eyes === "open", lying = RESTING.includes(name);
    const H = (dp, dy = 0, dr = 0) => { const h = a.head ?? [0, 0, 0]; a.head = [h[0] + dp, h[1] + dy, h[2] + dr]; };
    switch (f) {
      case "happy":     // ears up, a bigger wag (the hound) or a high tail (the cats), a soft open-mouthed smile, happy blinks
        a.ears = Math.max(a.ears ?? 0.5, isDog ? 0.7 : 1); a.earsFlat = 0;
        if (isDog) { a.tail = (a.tail ?? 0) * 0.5 + 0.7 * sin(t * 14); if (a.mouth == null) a.mouth = 0.45; }
        else if (!a.wrap && !lying) a.tailUp = Math.max(a.tailUp ?? 0.8, 0.95);
        if (plainEyes && (t % 3) < 0.5) a.eyes = "happy";
        break;
      case "love":      // eyes closed in happy arcs, ears soft, a head tilt, a slow swell (the brain sends the hearts)
        if (plainEyes) a.eyes = "happy";
        a.ears = isDog ? Math.min(a.ears ?? 0.5, 0.25) : 0.8; H(-0.08, 0, 0.22);
        a.tail = (a.tail ?? 0) * 0.4 + 0.3 * sin(t * 3); p.sy = (p.sy ?? 1) * (1 + 0.02 * sin(t * 3));
        break;
      case "surprised": // eyes wide, ears straight up, head back, tail up (a cat's puffs a little)
        a.eyes = a.eyes === "closed" ? "closed" : "wide"; a.ears = 1; a.earsFlat = 0; H(-0.15);
        if (!lying) a.tailUp = 1;
        if (!isDog) a.puff = Math.max(a.puff ?? 0, 0.35);
        break;
      case "sad":       // head low, ears down, sad eyes with the brows' inner ends up, tail down and still
        if (plainEyes) a.eyes = "sad";
        a.brows = "sad"; H(0.3);
        if (isDog) { a.ears = 0; a.earBob = 0; a.earsBack = Math.max(a.earsBack ?? 0, 0.3); } else { a.ears = 0.5; a.earsFlat = Math.max(a.earsFlat ?? 0, 0.5); }
        if (!a.wrap && !lying) a.tailUp = 0;
        a.tail = (a.tail ?? 0) * 0.2;
        break;
      case "sleep": case "sleepy": case "tired":   // heavy lids (asleep: shut), ears drooping, head nodding down
        if (plainEyes) a.eyes = f === "sleep" || lying ? "closed" : "sleepy";
        a.ears = Math.min(a.ears ?? 0.5, isDog ? 0.2 : 0.6); H(0.15);
        break;
      case "curious":   // the head tilt, ears pricked (a cat's swivel), eyes open
        H(-0.05, 0, 0.45); a.ears = 1; a.earsFlat = 0;
        if (!isDog) a.earTwitch = sin(t * 3);
        break;
    }
  }
  // ---- the voice overlay (n.voc = { kind, t, dur } from the brain's voice()): the sound is always SEEN. t is snapped to
  // 1/12 s (12 drawn steps a second, like the rest)
  function vocal(n, p, isDog) {
    const v = n.voc; if (!v) return;
    const a = p.an, vt = Math.floor((v.t ?? 0) * 12) / 12, u = clamp(vt / (v.dur || 0.5), 0, 1);
    const H = (dp, dy = 0, dr = 0) => { const h = a.head ?? [0, 0, 0]; a.head = [h[0] + dp, h[1] + dy, h[2] + dr]; };
    switch (v.kind) {
      case "bark": {    // the mouth snaps open for the first 40%, the head jerks up, the ears bounce, the chest puffs
        const o = u < 0.4 ? 1 : Math.max(0, 1 - (u - 0.4) / 0.4);
        a.mouth = Math.max(a.mouth ?? 0, o); a.tongue = false; H(-0.25 * o); a.earBob = (a.earBob ?? 0) + 0.9 * o; a.ears = Math.max(a.ears ?? 0.5, 0.8);
        p.sy = (p.sy ?? 1) * (1 + 0.03 * o); break;
      }
      case "meow": {    // the mouth opens (widest in the middle of it) with the chin up, the eyes squeezing
        const o = sin(u * Math.PI); a.mouth = Math.max(a.mouth ?? 0, 0.15 + 0.85 * o); H(-0.3 * o);
        if ((!a.eyes || a.eyes === "open") && o > 0.6) a.eyes = "happy";
        break;
      }
      case "purr":      // eyes shut in content arcs, a tiny thrum of the body (alternate frames), ears relaxed forward
        if (!a.eyes || a.eyes === "open" || a.eyes === "wide") a.eyes = "happy";
        p.sy = (p.sy ?? 1) * (Math.floor(vt * 12) % 2 ? 1.022 : 0.996); a.ears = Math.max(a.ears ?? 0.5, 0.85); break;
      case "pant": {    // mouth open, the tongue out, the chest heaving 3 times a second
        const h = abs(sin(vt * TAU * 3)); a.mouth = 0.65 + 0.3 * h; a.tongue = true;
        p.sy = (p.sy ?? 1) * (1 + 0.045 * h); p.sx = (p.sx ?? 1) * (1 + 0.015 * h);
        if (a.eyes === "wide") a.eyes = "open";
        break;
      }
      case "whine":     // head low, sad eyes with the brows up, ears down, a mouth barely open, tail down
        H(0.3); if (!a.eyes || a.eyes === "open") a.eyes = "sad";
        a.brows = "sad"; a.mouth = Math.max(a.mouth ?? 0, 0.15); a.tongue = false;
        if (isDog) { a.ears = 0; a.earsBack = Math.max(a.earsBack ?? 0, 0.4); } else a.earsFlat = Math.max(a.earsFlat ?? 0, 0.5);
        a.tailUp = Math.min(a.tailUp ?? 0.5, 0.1); break;
      case "howl": {    // head thrown back, mouth an "o", eyes shut, ears hanging back
        const h = a.head ?? [0, 0, 0]; a.head = [Math.min(h[0], -1.0), h[1] * 0.3, h[2]]; a.mouth = Math.max(a.mouth ?? 0, 0.75); a.tongue = false; a.eyes = "closed";
        a.ears = Math.min(a.ears ?? 0.5, 0.1); a.earsBack = Math.max(a.earsBack ?? 0, 0.9); break;
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- directions
  // people: all 8. Animals: all 8 too; straight front/back views get a slight turn toward their last side so their
  // bodies read (they can still face any way and move in any direction)
  const lastSide = {};
  function dirFor(n) {
    const d = n.dir ?? "S";
    if (d.includes("E")) lastSide[n.id] = "E"; else if (d.includes("W")) lastSide[n.id] = "W";
    return d;
  }

  function pose(n, c) {
    const dir = dirFor(n);
    let p;
    if (n.id === "grandpip") p = grandpip(n, c);
    else if (n.id === "mom") p = mom(n, c);
    else p = animal(n, c);
    let outfit = n.id;
    // GrandPip's straw hat: on his head (the outfit with the hat; p.strawHat also keys the frame) or in his left hand
    if (n.id === "grandpip" && n.hat === "straw") { p.strawHat = 1; outfit = "grandpipStraw"; }
    if (n.id === "grandpip" && n.hat === "hand") p.props = [...(p.props ?? []), { kind: "strawHat", hand: "L", tip: -0.8 }];
    // in a rocking chair (the same step the chair is drawn at, both styles: Village.rockStep / Village.Rocker): the body
    // goes with the seat (render3d moves the frame), the upper body with the back (the seats' lean + rock), and the feet
    // come up off the boards as it tips back, pressing down again as it comes forward
    if ((n.id === "grandpip" || n.id === "mom") && n.seated && !n.inside) {
      const st = Math.max(-4, Math.min(4, Math.round((n.id === "mom" ? c.rock2 : c.rock) * 4 || 0)));
      if (st) {
        const push = Math.max(0, -st) / 4;
        p.head = [(p.head?.[0] ?? 0) + 0.03 * st, p.head?.[1] ?? 0, p.head?.[2] ?? 0];
        for (const lg of ["legL", "legR"]) if (p[lg]?.foot) p[lg] = { ...p[lg], foot: [p[lg].foot[0], p[lg].foot[1] + 0.8 * push, p[lg].foot[2]], toe: Math.max(p[lg].toe ?? 0, 0.4 * push) };
        p.rockStep = st;
      }
    }
    return { outfit, pose: p, dir };
  }
  Pip.FamilyAnim = { pose, DOG_ACTS, CAT_ACTS, ANIMAL_ACTS: { dog: Object.keys(DOG_ACTS), cat: Object.keys(CAT_ACTS) }, GP_STAND, GP_SEAT, MOM_STAND, lastSide };
})(typeof window !== "undefined" ? window : globalThis);
