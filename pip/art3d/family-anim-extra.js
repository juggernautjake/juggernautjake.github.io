// More of the family's acts in the new style (personality, love, the cheering, Mom's chores). Loaded after
// family-anim.js: it wraps Pip.FamilyAnim.pose so these acts are handled here and the rest as before.
(function (root) {
  "use strict";
  const Pip = root.Pip, F = Pip.FamilyAnim, A = Pip.Anims;
  const sin = Math.sin, abs = Math.abs, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (k, a, b) => clamp((k - a) / (b - a), 0, 1);
  const over = (base, o) => { const r = { ...base, ...o }; for (const k of ["armL", "armR", "legL", "legR"]) if (o[k]) r[k] = { ...(base[k] ?? {}), ...o[k] }; return r; };
  const GP = F.GP_STAND, SEAT = F.GP_SEAT, MOM = F.MOM_STAND;
  const props = (list) => list;
  // the shared walk phase (n.gait from the brain; see family-anim.js), quantized to 12 steps a cycle
  const gph = (n, rate) => (n.gait != null && n.gaitKind ? Math.floor(n.gait * 12) / 12 : Math.floor(((n.actT * rate) % 1) * 12) / 12);

  // the Hoedown's claps (tools/theme-dance.md: beats 4, 8, 39 and 39-&, i.e. beat 3, 7, 38 and 38.5 from 0): 0 = no clap,
  // 1 = hands together, 0.5 = apart in front (getting ready a quarter-beat before, bounced apart a quarter after)
  const gpClap = (b) => { for (const cb of [3, 7, 38, 38.5]) if (b >= cb && b < cb + 0.25) return 1; return (b >= 2.75 && b < 3.5) || (b >= 6.75 && b < 7.5) || (b >= 37.75 && b < 39) ? 0.5 : 0; };
  const GP_CLAP = { 1: [-3.2, -4.6, 5.6], 0.5: [-0.4, -4.8, 5.4] };   // just below his beard, where they show
  const GPX = {
    // the music-box theme while he sits (tools/dance-spec.md): a nod on every beat, the cane tapped on beat 1, a pat on his
    // knee on beats 2 and 4; on the last bar a big contented "Hoo!" with his hand up on beat 1. Pure functions of the beat
    sitGroove(n, c) {
      const b = c.beat >= 0 ? c.beat : n.actT * 2.2, i = Math.floor(b), f = b - i, k = i % 4, bar = Math.floor(b / 4);
      const nod = 0.2 * (1 - f) * (1 - f), pat = (k === 1 || k === 3) ? Math.max(0, 1 - f * 3) : 0, tap = k === 0 ? Math.max(0, 1 - f * 3) : 0, hoo = bar === 9 && k === 0;
      const p = over(SEAT, { lean: SEAT.lean + (c.rock ?? 0) * 0.07, head: [SEAT.head[0] + nod - (hoo ? 0.3 : 0), 0.08 * Math.cos(Math.PI * b), 0.05 * Math.cos(Math.PI * b)],
        armL: hoo ? { hand: [1.4, 8.2, 1.6] } : { hand: [-0.2, -6.4 + 1.6 * pat, 4.4], elbow: 0.5 }, armR: { hand: [1.0, -6.0 + 1.2 * tap, 3.6], elbow: 0.6 },
        legR: { foot: [0.8, 0.6 + 0.8 * tap, 3.7], toe: tap > 0.3 ? 0.5 : 0 } });
      p.face = hoo ? "laugh" : "happy"; if (hoo) p.mouth = "o"; p.eyes = f < 0.2 && k === 0 ? "happy" : p.eyes;
      p.props = [{ kind: "cane", hand: "R", out: 0.8, fwd: 2.6 }];
      // clapping along with the dancers: both hands in front of his chest, the cane still hooked in his right hand (its foot
      // stays put on the porch), a bigger nod and happy eyes on the clap
      const cl = gpClap(b);
      if (cl) { const h = GP_CLAP[cl]; p.armL = { hand: [...h], elbow: 0.5 }; p.armR = { hand: [...h], elbow: 0.5 }; p.legR = { foot: [0.8, 0.6, 3.7] };
        p.props = [{ kind: "cane", hand: "R", out: 1.8 - h[0], fwd: 2.6 - (h[2] - 3.6) }]; if (cl === 1) { p.head = [p.head[0] + 0.1, p.head[1], p.head[2]]; p.eyes = "happy"; p.mouth = "grin"; } }
      return p;
    },
    // the theme on his feet: a gentle old-man shuffle, the weight swaying side to side, the cane tapped on beats 1 and 3,
    // the free hand snapping on 2 and 4
    standGroove(n, c) {
      const b = c.beat >= 0 ? c.beat : n.actT * 2.2, i = Math.floor(b), f = b - i, k = i % 4, sw = Math.cos(Math.PI * b);
      const tap = k % 2 === 0 ? Math.max(0, 1 - f * 3) : 0, snap = k % 2 === 1 && f < 0.25;
      const p = over(GP, { side: 0.06 * sw, x: 0.6 * sw, y: GP.y - 0.3 * (1 - f) * (1 - f), head: [GP.head[0] + 0.12 * (1 - f) * (1 - f), 0.1 * sw, 0.06 * sw],
        legL: { foot: [0.5, sw > 0.6 ? 0.4 : 0, 0.9] }, legR: { foot: [0.3, sw < -0.6 ? 0.4 : 0, -0.2] },
        armR: { hand: [1.0, -6.6 + 1.0 * tap, 2.6], elbow: 0.6 }, armL: { hand: [2.0, -1.4, 2.8], fist: snap ? 1 : 0, elbow: 0.8 } });
      p.face = "happy"; p.eyes = snap ? "happy" : null; p.props = [{ kind: "cane", hand: "R" }];
      const cl = gpClap(b);
      if (cl) { const h = GP_CLAP[cl]; p.armL = { hand: [...h], elbow: 0.5 }; p.armR = { hand: [...h], elbow: 0.5 }; p.eyes = cl === 1 ? "happy" : null;
        p.props = [{ kind: "cane", hand: "R", out: 1.6 - h[0], fwd: 4.0 - h[2] }]; if (cl === 1) { p.head = [p.head[0] + 0.1, p.head[1], p.head[2]]; p.mouth = "grin"; } }
      return p;
    },
    grumbleWalk(n, c) {
      // a slow, stiff shuffle, hunched, one hand waving him off, muttering under his breath
      const t = n.actT, ph = gph(n, 0.55), w = A.walkPose(ph, { stride: n.moving === false ? 0.3 : 4.0, lift: 0.7 }), sw = sin(TAU * ph), wave = sin(t * 5);
      const p = over(w, { lean: 0.24, y: w.y * 0.6 - 0.5, head: [-0.05, 0.25 * sin(t * 0.8), 0.06 * sw], armR: { hand: [1.0, -6.4, 2.4 + 1.2 * sw], elbow: 0.6 }, armL: { hand: [2.6 + 1.2 * wave, -2.4 + 0.8 * abs(wave), 2.4], elbow: 0.8 } });
      p.eyes = "angry"; p.mouth = n.mouth ? (n.mouth === 1 ? "talk1" : "grit") : "frown"; p.brows = "angry"; p.browKnit = 1;
      p.props = [{ kind: "cane", hand: "R" }];
      return p;
    },
    love(n, c) {
      // hands clasped to his heart, a blush, a sway, eyes closed and smiling
      const t = n.actT, sw = sin(t * 3.2);
      const base = n.seated ? over(SEAT, { lean: SEAT.lean + c.rock * 0.07 }) : GP;
      const p = over(base, { side: 0.06 * sw, head: [-0.12, 0.08 * sw, 0.12 * sw], armL: { hand: [-2.8, -1.6, 2.6], elbow: 0.6 }, armR: { hand: [-2.4, -1.2, 2.8], elbow: 0.6 }, sy: 1 + 0.015 * sin(t * 6) });
      p.eyes = "happy"; p.mouth = "smile"; p.blush = true; p.stache = 1; p.browLift = 0.6;
      p.props = n.seated ? [] : [{ kind: "cane", hand: "R" }];
      return p;
    },
    startle(n, c) {
      // jolted awake: a jump in the chair, arms flung up, eyes wide; then a look around
      const k = n.k, a = seg(k, 0, 0.18), b = seg(k, 0.18, 1);
      const jolt = sin(a * Math.PI) * (1 - b);
      const p = over(SEAT, { y: SEAT.y + 1.4 * jolt + (a < 1 ? a * 0.6 : 0), lean: -0.2 * (1 - b * 0.6), armL: { hand: [3.6, lerp(-4, 4, 1 - b), 2.0], fist: 0 }, armR: { hand: [3.6, lerp(-4, 4, 1 - b), 2.0], fist: 0 },
        legL: { foot: [0.9, 0.6 + 2.0 * jolt, 4.6] }, legR: { foot: [0.8, 0.6 + 1.6 * jolt, 4.4] }, head: [-0.15, 0.5 * sin(b * TAU * 1.2), 0] });
      p.face = "o"; p.eyes = "wide"; p.browLift = 1.6;
      return p;
    },
    gaze(n, c) {
      // looking off into the distance, a soft smile, rocking slowly
      const t = n.actT;
      const p = over(SEAT, { lean: SEAT.lean + c.rock * 0.07, head: [-0.12, 0.35 + 0.05 * sin(t * 0.6), 0.05], look: [0.8, -0.3], sy: 1 + 0.01 * sin(t * 1.8) });
      p.face = "smile"; p.stache = 0.6; return p;
    },
    chuckle(n, c) {
      const t = n.actT, b = sin(t * 12);
      const p = over(SEAT, { lean: SEAT.lean + c.rock * 0.07 - 0.04, sy: 1 + 0.02 * abs(b), head: [-0.08 + 0.04 * b, 0.1, 0.06], armL: { hand: [-1.4, -5.2, 3.0] } });
      p.eyes = "happy"; p.mouth = abs(b) > 0.5 ? "grin" : "smile"; p.stache = 1; return p;
    },
    squint(n, c) {
      // a hand shading his eyes, squinting up at the sky
      const t = n.actT;
      const p = over(SEAT, { lean: SEAT.lean + c.rock * 0.07 - 0.06, head: [-0.42, 0.15 * sin(t * 0.9), 0.04], armR: { hand: [-2.4, 4.6, 3.4], elbow: 0.5 } });
      p.eyes = "tired"; p.mouth = "flat"; p.browKnit = 0.8; return p;
    },
    cheer(n, c) {
      // excited shadow-boxing: little jabs, a cane waved overhead, a hop on the good knee
      const t = n.actT, j = (t * 2.6) % 1, left = Math.floor(t * 2.6) % 2 === 0, punch = j < 0.35 ? ease(j / 0.35) : 1 - ease((j - 0.35) / 0.65);
      const wave = sin(t * 7);
      const p = over(GP, { lean: 0.08, y: -0.4 + 0.6 * abs(sin(t * 5.2)), twist: (left ? 0.15 : -0.15) * punch, head: [-0.1, 0, 0.06 * wave],
        armL: left ? { hand: [-0.4, -3.0 + punch * 1.2, 2.6 + punch * 4.4], fist: 1, elbow: 0.2 } : { hand: [0.6, -4.0, 2.0], fist: 1 },
        armR: { hand: [1.6 + 1.2 * wave, 6.2, 0.6], fist: 1, elbow: 0.2 }, legL: { foot: [0.6, 0, 1.4] }, legR: { foot: [0.5, 0, -0.8] } });
      p.face = "excited"; p.mouth = "grin"; p.stache = 1;
      p.props = [{ kind: "cane", hand: "R", out: 0.4, fwd: -0.4 }];
      return p;
    },
    totter(n, c) {
      // out of steam: wobbling, arms windmilling, leaning way back… nearly over
      const t = n.actT, k = n.k, wob = sin(t * 9), big = sin(k * Math.PI);
      const p = over(GP, { lean: -0.28 * big + 0.08 * wob, side: 0.18 * wob, x: 0.8 * wob, head: [-0.3 * big, 0.2 * wob, 0.15 * wob],
        armL: { hand: [3.4 + 1.6 * sin(t * 11), 1.0 + 3 * cos11(t), 1.0 + 2 * sin(t * 11)], elbow: 0.2 }, armR: { hand: [3.4 - 1.6 * sin(t * 11), 1.0 - 3 * cos11(t), 1.0 - 2 * sin(t * 11)], elbow: 0.2 },
        legL: { foot: [1.0 + 0.6 * wob, 0.8 * Math.max(0, wob), 1.8] }, legR: { foot: [0.8, 0.8 * Math.max(0, -wob), -1.2] } });
      p.face = "o"; p.eyes = "wide"; p.browLift = 1.4;
      p.props = [{ kind: "cane", hand: "R", out: 1.6 * wob, fwd: 0.4 }];
      return p;
    },
    catch(n, c) {
      // steadied on the cane, a hand on his knee, catching his breath, then a sheepish smile
      const t = n.actT, k = n.k, b = sin(t * 4.2);
      const p = over(GP, { lean: lerp(0.45, 0.2, ease(k)), y: -1.0 + 0.6 * k, sy: 1 + 0.025 * b, head: [lerp(0.2, -0.05, k), 0.1, 0.05], armL: { hand: [0.2, -10.6 + 1.8 * k, 3.6], elbow: 0.4 }, armR: { hand: [0.6, -5.6, 3.2], elbow: 0.5 }, legL: { foot: [0.6, 0, 2.0] } });
      p.face = k > 0.6 ? "smile" : "tired"; p.mouth = k > 0.6 ? "smile" : "o"; if (k > 0.6) p.blush = true;
      p.props = [{ kind: "cane", hand: "R", out: 0.4, fwd: 1.8 }];
      return p;
    },
  };
  function cos11(t) { return Math.cos(t * 11); }

  const MOMX = {
    watch(n) {
      // hands on hips, watching him go, a little head shake and a smile
      const t = n.actT;
      const p = over(MOM, { armL: { hand: [2.7, -6.0, -0.6], elbow: 1.0, fist: 1 }, armR: { hand: [2.7, -6.0, -0.6], elbow: 1.0, fist: 1 }, head: [0.02, 0.18 * sin(t * 3.2), -0.06], side: 0.03 * sin(t * 0.8), sy: 1 + 0.01 * sin(t * 2) });
      p.face = "smile"; return p;
    },
    hang(n) {
      // reaching up to the line: shake out the cloth, pin it up on tiptoe
      const k = n.k, a = seg(k, 0, 0.3), b = seg(k, 0.3, 0.8), sh = sin(k * 30) * (1 - a);
      const p = over(MOM, { y: 0.6 * b, lean: -0.08 * b, legL: { foot: [0.3, 0.4 * b, 0.6], toe: 0.6 * b }, legR: { foot: [0.2, 0.4 * b, -0.2], toe: 0.6 * b },
        armL: { hand: [lerp(1.6, 1.2, b), lerp(-2 + sh, 8.6, b), lerp(3.6, 2.2, b)], elbow: 0.2 }, armR: { hand: [lerp(1.6, 1.0, b), lerp(-2 - sh, 8.8, b), lerp(3.6, 2.2, b)], elbow: 0.2 }, head: [-0.35 * b, 0, 0], hem: [0.3 * sh, 0] });
      p.face = "happy"; if (!n.mouth) p.mouth = "hum"; return p;
    },
    pour(n) {
      // bending to the bowls with the scoop, a little shake
      const k = n.k, bend = sin(Math.min(1, k * 1.4) * Math.PI * 0.5), sh = sin(k * 40) * (k > 0.4 && k < 0.8 ? 1 : 0);
      const p = over(MOM, { lean: 0.36 * bend, y: -2.0 * bend, legL: { foot: [0.6, 0, 2.0] }, legR: { foot: [0.3, 0, -0.6] }, armR: { hand: [0.4 + 0.4 * sh, lerp(-6.8, -9.0, bend), lerp(2.7, 7.4, bend)], elbow: 0.2 }, armL: { hand: [2.7, -6.0, -0.6], elbow: 1.0, fist: 1 }, head: [0.15 * bend, 0, 0] });
      p.face = "happy"; return p;
    },
    tuck(n) {
      // spreading the quilt over his lap, smoothing it, a pat on the shoulder
      const k = n.k, a = seg(k, 0, 0.5), b = seg(k, 0.5, 1), smooth = sin(k * 18) * (a < 1 ? 1 : 0);
      const p = over(MOM, { lean: 0.35, y: -0.8, armL: { hand: [lerp(1, -1.2, a) + smooth * 0.6, -6.2, lerp(3, 5.6, a)] }, armR: b > 0 ? { hand: [-0.6, lerp(-6, -2.6, b), 5.4 + 0.3 * sin(k * 30)] } : { hand: [lerp(1, -0.4, a) - smooth * 0.6, -6.4, lerp(3, 5.8, a)] }, head: [0.3, 0, 0.1] });
      p.face = "happy"; p.blush = true; return p;
    },
    wipeBrow(n) {
      const k = n.k, a = sin(k * Math.PI);
      const p = over(MOM, { lean: -0.06 * a, armR: { hand: [lerp(-1, -2.4, a), lerp(-6.8, 4.0, a), lerp(2.7, 3.0, a)], elbow: 0.4 }, armL: { hand: [2.7, -6.0, -0.6], elbow: 1.0, fist: 1 }, head: [-0.15 * a, 0, 0.06 * a] });
      p.eyes = a > 0.4 ? "happy" : null; p.mouth = a > 0.4 ? "o" : "smile"; p.face = p.face ?? "smile"; return p;
    },
    dustHands(n) {
      // a brisk dust-off of the hands, then smoothing her apron
      const k = n.k, t = n.actT, clap = abs(sin(t * 14)) * (k < 0.55 ? 1 : 0), smooth = k >= 0.55 ? sin((k - 0.55) / 0.45 * Math.PI) : 0;
      const p = over(MOM, k < 0.55 ? { armL: { hand: [-1.2 - 0.8 * clap, -4.0, 4.0] }, armR: { hand: [-1.2 - 0.8 * clap, -4.0, 4.0] }, head: [0.15, 0, 0] } : { armL: { hand: [0.6, -8.0 + 2 * smooth, 2.6] }, armR: { hand: [0.6, -8.0 + 2 * smooth, 2.6] }, head: [0.2, 0, 0] });
      p.face = "smile"; return p;
    },
    tiptoe(n) {
      const t = n.actT, ph = gph(n, 1.0), sw = sin(TAU * ph);
      const p = { lean: 0.18, y: 0.5 + 0.3 * abs(sw), legL: { foot: [0.3, Math.max(0, sw) * 2.4, 1.6 * sw], toe: 0.7 }, legR: { foot: [0.3, Math.max(0, -sw) * 2.4, -1.6 * sw], toe: 0.7 },
        armL: { hand: [-1.6, -4.2, 4.0] }, armR: { hand: [-1.6, -4.2, 4.0] }, head: [0.1, 0, 0], hem: [0.3 * sw, 0] };
      p.face = "smile"; p.mouth = "o"; return p;
    },
  };
  const MSEAT = { y: -6.2, lean: 0.06, legL: { foot: [0.7, 0.6, 3.6] }, legR: { foot: [0.6, 0.6, 3.4] }, head: [0.2, 0, 0], armL: { hand: [-1.6, -5.4, 4.2] }, armR: { hand: [-1.6, -5.4, 4.2] } };
  Object.assign(MOMX, {
    knit(n, c) {
      // needles going: little alternating pokes, her head bobbing to her own hum, rocking gently
      // a stitch every beat: the right needle stabs in, wraps, pulls through; the left hand turns the work; her face up
      // and smiling, a glance down at the work now and then, a contented sway with the rocking
      const t = n.actT, st = (t * 2.4) % 1, stab = st < 0.35 ? st / 0.35 : st < 0.6 ? 1 : 1 - (st - 0.6) / 0.4, wrap = st > 0.35 && st < 0.6 ? Math.sin((st - 0.35) / 0.25 * Math.PI) : 0, stop = c.knitStop;
      const glance = (t % 5) < 1.4;
      const p = over(MSEAT, { lean: MSEAT.lean + 0.04 + (c.rock2 ?? 0) * 0.06, armL: { hand: [-2.4 + 0.3 * wrap, -3.8 + 0.2 * stab, 5.2], elbow: 0.6 }, armR: { hand: [-1.0 - 0.9 * stab, -3.6 + 0.8 * wrap, 5.4 + 0.4 * stab], elbow: 0.6 }, head: [glance ? 0.22 : 0.06, 0.08 * Math.sin(t * 0.7), 0.06 * Math.sin(t * 1.3)] });
      p.face = stop ? "o" : "smile"; if (!n.mouth && !stop) p.mouth = "hum"; p.props = [{ kind: "knitting", hand: "L", progress: c.knitProgress ?? 0, variant: c.knitVariant ?? null, ball: c.yarnInBasket !== false, click: stop ? 0 : Math.round(stab * 4) / 4 }];
      return p;
    },
    sitDown(n) { const k = n.k; const p = A.mix(MOM, MSEAT, ease(k)); p.face = "smile"; return p; },
    // Patches curled up in her lap (shared/village-patches.js): the knitting rests, her right hand strokes the cat from
    // head to tail, the left resting by her; head bent down to her, a hum; as 2D
    lapCat(n, c) {
      const t = n.actT, sw = (Math.sin(t * 2.6) + 1) / 2;
      const p = over(MSEAT, { lean: MSEAT.lean + 0.1, armR: { hand: [-2.6 + 2.4 * sw, -4.6 + 0.3 * Math.sin(t * 5.2), 4.8], elbow: 0.6 }, armL: { hand: [-1.4, -5.0, 4.0], elbow: 0.6 }, head: [0.26, 0.06 * Math.sin(t * 0.9), 0.05] });
      p.face = "smile"; p.eyes = (t % 4) < 1.2 ? "happy" : undefined; if (!n.mouth) p.mouth = "hum";
      if (n.held === "knitting") p.props = [{ kind: "knitting", hand: "L", progress: c.knitProgress ?? 0, variant: c.knitVariant ?? null, ball: c.yarnInBasket !== false, click: 0 }];
      return p;
    },
    standUp(n) { const k = n.k; const p = A.mix(MSEAT, MOM, ease(k)); p.face = "smile"; return p; },
    hold(n) {
      // holding up what she made for Pip, a happy little bounce, calling him over
      const t = n.actT, b = Math.abs(Math.sin(t * 3)), callNow = Boolean(n.mouth);
      const p = over(MOM, { y: -0.3 * b, lean: 0.06, armL: { hand: [0.2, 1.6 + 0.6 * b, 6.6] }, armR: { hand: [0.2, 1.6 + 0.6 * b, 6.6] }, head: [-0.05, 0.12 * Math.sin(t * 0.8), 0.06] });
      p.face = "happy"; if (callNow) p.mouth = "shout"; p.props = [{ kind: "garment", item: n.held, variant: n.heldVariant ?? null }];
      return p;
    },
    proud(n) {
      // hands clasped under her chin, beaming, a sway
      const t = n.actT, sw = Math.sin(t * 2.4);
      const p = over(MOM, { side: 0.05 * sw, head: [-0.1, 0.06 * sw, 0.1 * sw], armL: { hand: [-2.6, 2.4, 3.4] }, armR: { hand: [-2.6, 2.4, 3.4] }, sy: 1 + 0.015 * Math.sin(t * 5) });
      p.eyes = "happy"; p.mouth = "grin"; p.blush = true; return p;
    },
  });
  const DOGX = {
    love: (n, t) => ({ an: { sit: 1, head: [-0.3, 0.15 * sin(t * 4), 0.3 * sin(t * 3)], eyes: "happy", mouth: 0.8, tail: sin(t * 22) * 0.9, ears: 0.2, roll: 0.12 * sin(t * 6) }, sy: 1 + 0.02 * sin(t * 6) }),
    eat: (n, t) => ({ an: { crouch: 0.3, head: [0.85 + 0.08 * sin(t * 12), 0, 0.05 * sin(t * 5)], mouth: 0.2 + 0.3 * abs(sin(t * 10)), tongue: false, tail: sin(t * (n.id === "biscuit" ? 16 : 3)) * (n.id === "biscuit" ? 0.8 : 0.15), tailUp: n.id === "biscuit" ? 1 : 0.6, ears: 0.6 } }),
  };
  F.CAT_ACTS.stalk = (n, t) => ({ an: { crouch: 1, gait: (t * 0.9) % 1, stride: 0.45, pitch: -0.08, head: [-0.05, 0, 0], eyes: "wide", tail: 0.15 * sin(t * 6), tailUp: 0, ears: 1, roll: (t % 2.2) > 1.8 ? 0.12 * sin(t * 30) : 0 } });
  F.CAT_ACTS.tag = (n, t) => ({ an: { gait: (t * 4.6) % 1, stride: 1.45, crouch: 0.3, tail: 0.3 * sin(t * 8), tailUp: 0.8, ears: 0.7, head: [-0.1, 0.15 * sin(t * 3), 0], mouth: 0.3 } });
  F.CAT_ACTS.tumble = (n, t) => ({ an: { back: (t % 0.8) < 0.4 ? 1 : 0, lie: 1, kick: t * 3, head: [0, 0.4 * sin(t * 6), 0.3 * sin(t * 5)], eyes: "happy", tail: 0.5 * sin(t * 10), paw: [0.4, 1.5 + sin(t * 9), 2] }, rot: [0, 0, (t % 0.8) < 0.4 ? Math.PI * 0.92 : 0], rotY: 2.8 });
  F.CAT_ACTS.sheepish = (n, t) => ({ an: { sit: 1, head: [0.15, 0.6 * sin(t * 0.9), 0.15], eyes: (t % 1.4) < 0.5 ? "closed" : "open", tail: 0.1 * sin(t * 2), tailUp: 0.3, ears: 0.5 } });
  F.CAT_ACTS.startle = F.CAT_ACTS.startle ?? ((n, t, k) => ({ an: { jump: 3 * sin((k || 0.5) * Math.PI), eyes: "wide", tailUp: 1, ears: 0.4 } }));
  F.CAT_ACTS.carryYarn = (n, t) => ({ an: { gait: (t * 2.4) % 1, stride: 0.9, head: [-0.25, 0, 0], yarn: true, tailUp: 1, tail: 0.25 * sin(t * 4), ears: 1 } });
  F.CAT_ACTS.bat = (n, t, k) => ({ an: { crouch: 0.4, sit: 0.3, paw: [0.4, 1.0 + 2.2 * sin((k || 0.5) * Math.PI), 2.4 + 2.0 * sin((k || 0.5) * Math.PI)], head: [0.2, 0.1 * sin(t * 9), 0], eyes: "wide", tail: 0.5 * sin(t * 12), tailUp: 0.5, ears: 1 } });
  // the stray in the bush (village-core strayScene): the rump-wiggle before the pounce, the proud strut home (tail
  // straight up, chin up, a bounce in each step), dazed after he jumps her (wobbly, fur on end), and the shake-off
  F.CAT_ACTS.wiggle = (n, t) => ({ an: { crouch: 1, pitch: -0.15, roll: 0.14 * sin(t * 32), head: [-0.35, 0, 0], eyes: "wide", tail: 0.4 * sin(t * 20), tailUp: 0.2, ears: 1 }, sy: 0.94 });
  F.CAT_ACTS.strut = (n, t) => { const g = gph(n, 0.62); return { an: { tail: 0.06 * sin(TAU * g), tailUp: 1, ears: 1, pitch: 0.1, head: [-0.38, 0, 0.1 * sin(TAU * g)], eyes: "happy", jump: 0.55 * abs(sin(TAU * g * 2)) }, sy: 1.03 }; };
  F.CAT_ACTS.dazed = (n, t) => { const w = sin(t * 4.2), c2 = Math.cos(t * 4.2); return { an: { sit: 1, roll: 0.09 * w, head: [0.12 + 0.12 * c2, 0.45 * w, 0.3 * w], eyes: (t % 1.2) < 0.75 ? "closed" : "wide", tail: 0.15 * w, tailUp: 0.2, ears: 0.4, earsFlat: 0.5, puff: 0.7 } }; };
  F.CAT_ACTS.shakeOff = (n, t, k) => { const w = sin(t * 40); return { an: { sit: 1, roll: 0.22 * w, head: [0, 0.2 * w, 0.5 * w], eyes: "closed", tail: 0.6 * w, tailUp: 0.8, ears: 1, puff: Math.max(0, 0.7 - (k || 0)) } }; };
  F.DOG_ACTS.love = DOGX.love; F.DOG_ACTS.eat = DOGX.eat; F.CAT_ACTS.eat = DOGX.eat; F.CAT_ACTS.love = (n, t) => ({ an: { sit: 1, head: [-0.2, 0, 0.25], eyes: "happy", tail: 0.2 * sin(t * 2), tailUp: 1, ears: 0.9 } });
  F.ANIMAL_ACTS.dog = Object.keys(F.DOG_ACTS); F.ANIMAL_ACTS.cat = Object.keys(F.CAT_ACTS);

  // talking mouth + blink still apply on top
  function finish(n, p) {
    if (n.mouth && !p.mouthLock && n.act !== "grumbleWalk") { p.mouth = n.mouth === 1 ? "talk1" : "talk2"; }
    if (n.blink && !p.eyes && !["sleep"].includes(p.face)) p.eyes = "blink";
    return p;
  }
  const base = F.pose;
  F.pose = (n, c) => {
    const fx = n.id === "grandpip" ? GPX[n.act] : n.id === "mom" ? MOMX[n.act] : null;
    if (fx) {
      const p = finish(n, fx(n, c));
      if (n.id === "mom") {
        const h = n.held;
        p.props = h === "basket" ? [{ kind: "basketHip", hand: "L" }] : h === "scoop" ? [{ kind: "scoop", hand: "R", pour: n.act === "pour" && (n.k ?? 0) > 0.3 && (n.k ?? 0) < 0.85 }] : h === "quilt" ? [{ kind: "quiltFold" }] : p.props ?? [];
      }
      return { outfit: n.id, pose: p, dir: n.dir ?? "S" };
    }
    const r = base(n, c);
    // Mom's new held things while walking/standing
    if (n.id === "mom" && ["basket", "scoop", "quilt"].includes(n.held)) r.pose.props = n.held === "basket" ? [{ kind: "basketHip", hand: "L" }] : n.held === "scoop" ? [{ kind: "scoop", hand: "R" }] : [{ kind: "quiltFold" }];
    if (n.id === "mom" && n.held === "basket") r.pose.armL = { hand: [3.4, -4.4, 0.6], elbow: 0.8 };
    if (n.id === "mom" && n.held === "quilt") { r.pose.armL = { hand: [-2.0, -4.4, 4.4], fist: 1 }; r.pose.armR = { hand: [-2.0, -4.4, 4.4], fist: 1 }; }
    return r;
  };
  // the props for these
  const R = Pip.Rig, K = R.KIT, PS = R.PropShapes, MAT = K.MAT, G = K.G;
  const hand = (sk, h) => { const s = sk.sides[h]; const f = K.norm(K.sub(s.wr, s.el)); return K.add(s.wr, K.mulS(f, 1.2)); };
  PS.basketHip = (ctx, pr, sk) => { const at = hand(sk, "L"); K.blob(ctx.B, ctx.cam, K.add(at, [0.6, -0.6, 0]), [3.2, 2.0, 2.4], K.I3, (u) => (u[1] > 0.55 ? MAT.apron : MAT.straw), G.gear, { hi: 0.4, dbias: 1 }); };
  PS.scoop = (ctx, pr, sk) => { const at = hand(sk, "R"); K.blob(ctx.B, ctx.cam, K.add(at, [0, 0.4, 1.8]), [2.0, 1.4, 2.3], K.I3, (u) => (u[1] > 0.45 ? MAT.kibble : MAT.tin), G.gear, { dbias: 1.4, hi: 0.4 }); if (pr.pour) for (let i = 0; i < 4; i++) K.blob(ctx.B, ctx.cam, K.add(at, [((i * 5) % 3 - 1) * 0.6, -1.4 - i * 1.6, 3.0 + i * 0.2]), [0.5, 0.5, 0.5], K.I3, () => MAT.kibble, G.gear, { dbias: 1.4 }); };
  PS.quiltFold = (ctx, pr, sk) => { const at = K.mulS(K.add(sk.sides.L.wr, sk.sides.R.wr), 0.5); K.blob(ctx.B, ctx.cam, K.add(at, [0, 0.8, 1.2]), [3.4, 1.6, 2.4], K.I3, (u) => (Math.floor((u[0] + 1) * 3) + Math.floor((u[2] + 1) * 2)) % 2 ? MAT.kerchief : MAT.dress, G.gear, { dbias: 1 }); };
})(typeof window !== "undefined" ? window : globalThis);
// ---- the juice pass for the family and the animals: a soft squash on each footfall while walking, an anticipation
// squash at the start of one-shot actions and a springy overshoot-and-settle at their end (people and animals alike)
(function (root) {
  "use strict";
  const F = root.Pip.FamilyAnim, base = F.pose;
  const STEP_RATE = { walk: 0.62, grumbleWalk: 0.55, tiptoe: 0.9, trot: 2.7, run: 4.2, tag: 4.6, carryYarn: 2.4, stalk: 0.9, sniffWalk: 1, circle: 1, strut: 0.62 };
  F.pose = (n, c) => {
    const r = base(n, c), p = r.pose; if (!p) return r;
    const isPerson = n.id === "grandpip" || n.id === "mom", dir = r.dir;
    // side-on (E, W) a face sits right on the edge of the head and its eyes and mouth barely show: the people turn their
    // heads a little more toward us (on top of the rig's own cheat), so talking and every mood read from the side too
    if (isPerson && (dir === "E" || dir === "W") && p) { const h = p.head ?? [0, 0, 0]; p.head = [h[0], h[1] + 0.38, h[2]]; }
    // talking and blinking reach every act (a walk's base pose brings its own face along, which used to skip the lip-sync)
    if (isPerson && p) {
      if (n.mouth && !p.mouthLock && p.face !== "sleep" && !/talk/.test(p.mouth ?? "")) { p.mouth = n.mouth === 1 ? "talk1" : "talk2"; p.mouthOpen = n.mouth === 2 ? 1 : 0.5; }
      if (n.blink && (!p.eyes || p.eyes === "open") && !["sleep", "happy", "hum"].includes(p.face)) p.eyes = "blink";
    }

    const rate = (n.id === "mom" && n.act === "walk") ? 1.45 : STEP_RATE[n.act];
    let sy = 1, sx = 1;
    if (rate && n.moving !== false) { const ph = n.gaitKind ? (Math.floor(n.gait * 12) / 12 * 2) % 1 : (n.actT * rate * 2) % 1; const plant = Math.max(0, Math.cos(ph * Math.PI * 2)); sy -= (isPerson ? 0.022 : 0.035) * plant; sx += (isPerson ? 0.012 : 0.02) * plant; }
    else if (n.actDur && n.actDur > 0.5) {
      const k = n.k ?? 0;
      if (k < 0.12) { const a = Math.sin(k / 0.12 * Math.PI); sy -= 0.03 * a; sx += 0.018 * a; }                 // anticipation
      else if (k > 0.82) { const a = Math.sin((k - 0.82) / 0.18 * Math.PI); sy += 0.025 * a; sx -= 0.012 * a; }   // overshoot, then settle
    }
    if (sy !== 1 || sx !== 1) { p.sy = (p.sy ?? 1) * sy; p.sx = (p.sx ?? 1) * sx; }
    return r;
  };
})(typeof window !== "undefined" ? window : globalThis);
