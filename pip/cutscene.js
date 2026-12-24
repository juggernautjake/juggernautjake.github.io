// Cinematic cutscenes: a little animated cartoon short that plays over the game, full frame, in letterbox. The game keeps
// running underneath with its gameplay input paused; Esc or a click skips (what comes after still happens).
//   game.cutscene = { play(id, { replay, onDone }), playing, skip(), seek(t), freeze(on), debugPlay(id), t, id }
//   (replay: true → nothing after it happens: no morning after, no story progress; onDone() instead. The Cutscenes
//   player, replays.js, uses it.)
// The one scene so far, "bedroomStorm" (letter.js plays it when Pip goes in out of the storm), laid out after the owner's
// pencil sketch: a close, eye-level shot into the corner of Pip's loft at night. Rafters overhead, plank walls, the plank
// floor; his bed along the back wall (round-knobbed headboard on the left, the footboard toward the middle), the window
// low on the wall above it (rain, a wind-bent tree, lightning); on the bedside table in the left foreground the candle,
// the sealed letter beside it and the Emberheart Pendant, glinting amber; the wooden chest at the end of the bed with his
// club leaning on it; Dawnbringer's hilt peeking from under the pillow; the desk on the right (books, maps, the inkpot
// and quill, the oil lamp) with its chair; his crayon adventurer and a little painting on the walls. The room is dark
// from the start: moonlight and the candle's warm pool. Pip is fast asleep on his back (mouth open, z z z) with Patches
// curled up in a ball under his arm, and for a good while it's just that: the rain, the candle, his breathing, a
// contented sigh and a smile, her ear twitching, a sleepy turn of his head (the calm, CALM/XT below). Lightning: the eyes and the grin in the clouds, the thunder rolls into an evil laugh, and the
// gust that comes with it fights the candle (it leans, gutters, rallies, and dies) with a big curling wisp of smoke; the
// room drops to cold blue dark, lit only by the lightning. He jolts awake, just misses the face, looks out, gulps, rolls
// over, reaches out and draws his worried cat back against him (she curls up in a ball again, slow-blinks and drifts
// off), tries to close his eyes… and keeps one open (the window-side one, glancing back at it). The camera slowly pushes in on him, a
// very faint echo of the laugh comes back, and it fades to black: game.story.afterBedroom() (the next morning).
// One shared clock and one shared state (stateAt(t)) drive both looks, so the T switch swaps the art mid-shot and every
// beat lands at the same moment: the 3D style (Pip and Patches posed on the rig, drawn by a web worker, cached by pose;
// a frame that isn't ready is drawn right here, so the bed is never empty) and the 2D style (art2d/pip-art.js bedPip,
// art2d/cat-art.js bed). The room is painted once per style and cached; only what moves is drawn each frame.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const E = {
    l: (u) => u,
    io: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
    i: (u) => u * u,
    o: (u) => 1 - (1 - u) * (1 - u),
    oc: (u) => 1 - (1 - u) ** 3,
    ob: (u) => { const c = 1.7; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; },
  };
  // a value along keyframes [[t, v, easing of the segment that arrives here], ...]
  function tr(t, keys) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) { const k = keys[i]; if (t < k[0]) { const p = keys[i - 1], u = (t - p[0]) / (k[0] - p[0]); return p[1] + (k[1] - p[1]) * E[k[2] ?? "io"](u); } }
    return keys[keys.length - 1][1];
  }
  const spike = (t, at, w) => Math.exp(-(((t - at) / w) ** 2));
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const within = (t, a, b) => t >= a && t < b;

  // ================================================================================================ the shot's layout
  // scene units = the 3D style's pixels (160 × 96: close in, Pip and Patches big in the frame); the 2D style draws the
  // same layout at 0.625 (its usual 0.6 zoom). One-point perspective: the vanishing point at eye level, a little above
  // the bed; the back wall faces us, slivers of the side walls at the edges, the rafters overhead, the floor toward us.
  const SW = 160, SH = 96;
  const VP = { x: 80, y: 40 };
  const RM = { wl: 8, wr: 152, wt: 18, fb: 64 };   // the back wall: left, right, top (under the rafters), the floor line
  const PV = { x: 60, y: 62 };                     // Pip's pelvis: everything about him (and his bed) is laid out from it
  const L = {
    pv: PV,
    bed: { x0: PV.x - 40, x1: PV.x + 44, back: PV.y - 7, front: PV.y + 1, drape: PV.y + 14 },
    pillow: { x0: PV.x - 34, x1: PV.x - 7, y0: PV.y - 17, y1: PV.y + 1 },
    cat: { x: PV.x + 7, y: PV.y + 4 }, catFoot: { x: PV.x + 29 }, catHug: { x: PV.x + 5, y: PV.y + 4 },
    table: { x0: 2, x1: 29, back: 66, front: 70, apron: 77 },
    candle: { x: 9.5, y: 57 },                     // the wick's tip: where the flame sits
    letter: { x: 14 },
    pendant: { x: 24.8, y: 63.2 },                 // the gem, hung on its little stand on the table
    win: { x0: 28, x1: 62, y0: 20, y1: 45 }, glass: { x0: 31, x1: 59, y0: 23, y1: 42 },
    desk: { x0: 116, x1: 151 }, lamp: { x: 148, y: 37 },
    chest: { x0: 90, x1: 115, lid: 60.5, top: 66.5, bot: 83 },
    head: { x: PV.x - 18, y: PV.y - 6 },           // his head on the pillow (the z z z come off it)
    face: { x: PV.x - 15, y: PV.y - 4 },           // his face, curled on his side: where the last push-in ends
    hilt: { x: PV.x - 35, y: PV.y - 4 },
  };
  // the glass: u across 0..1, v down 0..1
  const glassAt = (u, v) => ({ x: lerp(L.glass.x0, L.glass.x1, u), y: lerp(L.glass.y0, L.glass.y1, v) });

  // ================================================================================================ the beats
  // The owner: "we should be able to see how peacefully he is resting for a bit" - a calm stretch is let into the
  // opening: at CALM the story clock (every beat below) stops for XT seconds while the night goes on (his breathing, a
  // contented sigh and smile, Patches' ear twitching, a sleepy turn of his head, the candle, the rain, one faint far
  // flicker). stateAt(t) takes the real time; evT(t) is the story clock, realT(te) its inverse (the sound cues).
  const CALM = 2.4, XT = 4.4;   // (the owner, Oct 2026: "way too long to get to the lightning flash": 7.2 → 4.4)
  const evT = (t) => (t < CALM ? t : t < CALM + XT ? CALM : t - XT);
  const realT = (te) => (te < CALM ? te : te + XT);
  const DUR = 31.0 + XT;
  const BEAT = { strike: 9.2, out: 9.86, jolt: 10.1, turn: 10.9, atWin: 11.8, gulp: 12.6, glance: 13.4, roll: 14.0, rolled: 17.0, hugged: 17.45, pull: 17.45, pulled: 18.25, curled: 18.45, squeeze: 18.8, peek: 21.0, push: 21.8, reprise: 25.3, fadeOut: 28.8 };
  // the lesser lightning (dimmer, shorter, far off: before and after the big one) [time, strength]
  const FAR = [[4.6, 0.45], [4.78, 0.3], [7.1, 0.3], [23.0, 0.42], [23.14, 0.25]];
  const LOOK_WIN = -1;   // which way "toward the window" is for the rig's eyes (look x): it's up behind him, to his left

  // Pip's faces in this scene (the rig's eyes / eyes2 (the lower eye, on his side) / mouth / brows; the 2D face, mouth,
  // brows and the one open eye), each drawn on purpose in both styles
  const FACE = {
    sleep: { e: "sleep", m: "o", f2: "sleep", m2: "o" },                                   // asleep: closed curved eyes, mouth a little open
    content: { e: "sleep", m: "smile", f2: "sleep", m2: "smile" },                         // the contented smile in the calm
    wince: { e: "wince", m: "closed", b: "worried", f2: "oof", b2: 1 },                    // the thunder jolts him
    startle: { e: "startle", m: "o", b: "up", f2: "wonder" },                              // wide awake: eyes wide, small pupils, "o"
    blink: { e: "blink", m: "flat", b: "worried", f2: "blink", m2: "flat", b2: 1 },
    worry: { e: "worry", m: "wobble", b: "worried", f2: "default", m2: "wobble", b2: 1 },   // looking out at the window
    gulp: { e: "startle", m: "closed", b: "worried", f2: "gulp", b2: 1 },                  // the gulp
    sad: { e: "sad", m: "frown", b: "worried", f2: "sad" },
    uneasy: { e: "open", m: "flat", b: "worried", f2: "default", m2: "flat", b2: 1 },      // rolling over
    squeeze: { e: "wince", m: "wobble", b: "worried", f2: "oof", m2: "wobble", b2: 1 },    // cuddling Patches, eyes squeezed shut
    // rolled over, awake and scared (the owner: both eyes open, wide, the same eye as when he jolts up; glancing back
    // over his shoulder now and then): the startle eye in both styles; the lower one (on the pillow) squashed a row in
    // 3D; ey: the 2D eyes (f ahead · l to the side · ul up over his shoulder · half opening · blink)
    scared: { e: "scared", e2: "scaredLo", m: "wobble", b: "worried", f2: "default", m2: "wobble", b2: 1, ey: "f" },
    scaredL: { e: "scaredL", e2: "scaredLoL", m: "wobble", b: "worried", f2: "default", m2: "wobble", b2: 1, ey: "l" },
    scaredUL: { e: "scaredUL", e2: "scaredLoUL", m: "wobble", b: "worried", f2: "default", m2: "wobble", b2: 1, ey: "ul" },
    scaredHalf: { e: "scaredHalf", e2: "scaredLoHalf", m: "wobble", b: "worried", f2: "default", m2: "wobble", b2: 1, ey: "half" },
    scaredBlink: { e: "scaredBlink", e2: "scaredBlink", m: "wobble", b: "worried", f2: "default", m2: "wobble", b2: 1, ey: "blink" },
  };
  // where he looks while he lies there (story clock): over his shoulder [start, hold, end] - a frame to the side, up
  // over his shoulder and hold, a frame back to the side, then ahead again (at the far flicker and the laugh's echo too)
  // - and the blinks [start]; all on the 12 fps clock, a blink two frames
  const GLANCES = [[21.9, 22.0, 22.75], [23.0, 23.08, 23.75], [25.6, 25.7, 26.8], [28.0, 28.1, 28.85]];
  const BLINKS = [18.0, 24.3, 27.35, 29.0, 29.7];
  function scaredLook(tc) {
    if (BLINKS.some((a) => within(tc, a, a + 0.17))) return "scaredBlink";
    for (const [a, b, c] of GLANCES) { if (within(tc, a, b) || within(tc, c, c + 0.1)) return "scaredL"; if (within(tc, b, c)) return "scaredUL"; }
    return "scared";
  }
  // everything about the moment t (both styles read only this)
  function stateAt(t0) {
    // t: the story clock (frozen through the calm stretch); t0 / tc0: the real clock (breathing, flicker, rain, wind)
    const t = evT(t0), w = t0 - CALM, calm = w > 0 && w < XT;
    const S = { t: t0, te: t };
    const tc = Math.floor(t * 12) / 12;   // the characters move on a 12 fps cartoon clock (on twos at 24)
    const tc0 = Math.floor(t0 * 12) / 12, wc = tc0 - CALM;
    S.tc = tc; S.tc0 = tc0;
    S.fade = t < 2.2 ? 1 - E.io(t / 2.2) : t > BEAT.fadeOut ? E.io(clamp((t - BEAT.fadeOut) / 2.1)) : 0;
    // the camera: a still, close shot; it eases a touch toward the bed when the storm comes, and at the end it pushes
    // in slowly on his face (while the faint laugh comes back)
    S.zoom = tr(t, [[0, 1.0], [9.0, 1.04, "io"], [BEAT.push, 1.04], [29.8, 2.3, "io"]]);
    S.fx = tr(t, [[0, 78], [9.0, 72, "io"], [BEAT.push, 72], [29.8, L.face.x, "io"]]); S.fy = tr(t, [[0, 50], [9.0, 52, "io"], [BEAT.push, 52], [29.8, L.face.y - 1, "io"]]);
    const sh = t > 9.24 && t < 10.5 ? 1.5 * (1 - (t - 9.24) / 1.26) ** 2 : 0;
    S.shx = sh * Math.sin(t * 73.1); S.shy = sh * Math.cos(t * 61.7);
    // the lightning: three strokes and a fading afterglow; far-off flickers earlier and later
    const st = BEAT.strike;
    S.flash = clamp(Math.max(spike(t, st, 0.05), 0.7 * spike(t, st + 0.17, 0.04), 0.95 * spike(t, st + 0.3, 0.06)) + (t > st + 0.3 ? 0.3 * Math.exp(-(t - st - 0.3) * 3.2) : 0));
    S.sweep = t < st + 0.12 ? 0 : t < st + 0.25 ? 0.5 : 1;   // the window's light jumps a little between strokes
    S.far = 0; for (const [a, k] of FAR) S.far += k * spike(t, a, 0.06);
    if (calm) S.far += 0.2 * spike(w, 6.3, 0.07);   // (one faint, far-off flicker in the calm: no bolt, barely a rumble)
    S.farBolt = FAR.find(([a, k]) => k >= 0.3 && t > a - 0.03 && t < a + 0.09)?.[0] ?? -1;
    S.wind = 0.55 + 0.25 * Math.sin(t0 * 1.3) + 0.12 * Math.sin(t0 * 4.1 + 1) + 0.3 * spike(t, 9.3, 0.5);   // (the gale bending the tree out there)
    S.bolt = t > st - 0.03 && t < st + 0.42 && S.flash > 0.28 ? (t < st + 0.15 ? 0 : 1) : -1;
    // the candle: a calm flame (a breath of draught at the far flickers); the gust of the strike throws it hard over, it
    // gutters, rallies for a moment, then a second gust thins it, it flutters and it's gone: a puff, the ember on the
    // wick fades, and a big wisp of smoke curls up. The room drops to cold dark.
    let cdl = 1, lean = 0.06 * Math.sin(t0 * 1.7) + 0.25 * (spike(t, 4.7, 0.35) + spike(t, 7.2, 0.3)) + (calm ? 0.16 * spike(w, 3.0, 0.3) - 0.12 * spike(w, 5.3, 0.25) : 0);
    if (t >= st && t < BEAT.out) {
      const u = t - st;
      if (u < 0.3) { lean = E.o(clamp(u / 0.1)) * (0.95 + 0.25 * Math.sin(u * 40)); cdl = 0.5 + 0.28 * Math.sin(u * 47); }
      else if (u < 0.42) { const q = (u - 0.3) / 0.12; lean = lerp(1, 0.2, E.o(q)); cdl = lerp(0.5, 0.9, E.o(q)); }
      else { const q = (u - 0.42) / (BEAT.out - st - 0.42); lean = 0.85 + 0.35 * Math.sin(u * 55); cdl = (1 - E.i(q)) * (0.55 + 0.45 * Math.abs(Math.sin(u * 61))); }
    } else if (t >= BEAT.out) { cdl = 0; lean = 0; }
    S.candle = clamp(cdl); S.lean = lean; S.candleOut = t - BEAT.out;
    S.ember = t > BEAT.out ? Math.exp(-(t - BEAT.out) * 1.4) * (0.8 + 0.2 * Math.sin(t * 23)) : 0;
    S.dark = t < BEAT.out ? 0 : E.o(clamp((t - BEAT.out) / 0.35));
    // (a little moonlight on his face once he's rolled over toward us, so his wide eyes read in the dark; more at the end)
    S.faceLight = Math.max(0.65 * E.io(clamp((t - BEAT.rolled) / 1.5)), E.io(clamp((t - BEAT.push) / 4)));
    S.lamp = 0;   // (the oil lamp on the desk is cold tonight: the candle is the only warm light)
    // the pendant: a slow ember pulse, and now and then a glint
    S.glint = Math.max(0, 1 - Math.abs(((t0 + 1.1) % 3.7) - 0.25) / 0.25);
    // the afterglow in the clouds: the eyes and the grin, there at the flash, gone in about a second (as he jolts up)
    S.glow = t < st ? 0 : t < st + 0.35 ? E.o((t - st) / 0.35) : t < st + 1.6 ? 1 - E.io((t - st - 0.35) / 1.25) : 0;
    S.glow *= 0.86 + 0.14 * Math.sin(t * 37);

    // ---- Pip
    const p = S.pip = {};
    const sleeping = tc < 9.95;
    p.breath = sleeping ? 0.5 - 0.5 * Math.cos(TAU * tc0 / 3.4) : tc < BEAT.atWin ? 0.5 - 0.5 * Math.cos(TAU * tc / 0.62) : 0.5 - 0.5 * Math.cos(TAU * tc / 2.1);
    p.lift = tr(tc, [[0, 0], [9.95, 0], [10.08, -0.06, "o"], [10.3, 1.12, "o"], [10.55, 0.96, "io"], [10.75, 1, "io"]]);
    p.yaw = tr(tc, [[0, -1], [BEAT.turn + 0.15, -1], [BEAT.atWin, 1, "io"], [BEAT.glance, 1], [BEAT.roll, 0.35, "io"]]);
    p.side = tr(tc, [[BEAT.roll, 0], [BEAT.rolled, 1, "io"]]);
    // (the calm: a deep, contented sigh, w 0.8-2.6; a sleepy turn of his head toward us and back, w 3.6-5.7)
    const sighK = calm ? clamp((wc - 0.5) / 0.2) * clamp((2.0 - wc) / 0.2) : 0;
    if (sighK > 0) p.breath = lerp(p.breath, tr(wc, [[0.5, 0.3], [1.35, 1.3, "io"], [2.0, 0.1, "io"]]), sighK);
    const turnK = calm ? tr(wc, [[2.3, 0], [2.8, 1, "io"], [3.3, 1], [3.8, 0, "io"]]) : 0;
    S.turn = turnK;
    p.hyaw = -turnK * 0.45 + tr(tc, [[0, 0.4], [10.1, 0.4], [10.3, 0.55, "o"], [BEAT.turn, 0.55], [BEAT.turn + 0.5, 0.95, "io"], [BEAT.atWin, -0.15, "io"], [BEAT.glance, -0.15], [BEAT.roll, -0.75, "io"], [BEAT.rolled, -0.2, "io"]]);
    // (no little nervous head wobble any more: the owner wants his face steady - it changes only by expression)
    p.hp = tr(tc, [[0, -0.1], [10.3, -0.15], [BEAT.turn + 0.4, -0.1], [BEAT.atWin, -0.32, "io"], [BEAT.glance, -0.3], [BEAT.roll, 0.3, "io"], [BEAT.rolled, 0.05, "io"]]);
    p.hroll = turnK * 0.12 + tr(tc, [[0, 0.75], [10.0, 0.75], [10.3, 0, "o"], [BEAT.atWin, 0.12, "io"], [BEAT.glance, 0.12], [BEAT.roll, 0], [BEAT.rolled, 0.85, "io"]]);
    p.sy = tc < 10.75 ? tr(tc, [[9.95, 1], [10.08, 0.94, "o"], [10.25, 1.06, "o"], [10.45, 0.98], [10.75, 1]]) : within(tc, BEAT.gulp, BEAT.gulp + 0.4) ? 0.97 : 1;
    p.hair = tc > 10.2 && tc < 10.9 ? Math.sin((tc - 10.2) * 17) * Math.exp(-(tc - 10.2) * 5) : 0;
    p.hug = tr(tc, [[BEAT.rolled, 0], [BEAT.hugged, 1, "io"]]);
    p.armOver = sleeping ? 1 : 0;   // (asleep on his back, his arm over Patches curled up against him)
    p.sweat = tc > BEAT.atWin + 0.15 && tc < BEAT.glance + 0.5 ? (tc - BEAT.atWin - 0.15) / (BEAT.glance + 0.35 - BEAT.atWin) : -1;
    // the face: one expression per beat, from the scene's own small set (FACE, above), switching only when the beat
    // changes (a blink between where it's natural) - never frame by frame; where he looks is drawn into the eye shapes,
    // the eyes themselves stay put on his head (the owner: "make his face more consistent")
    const pk = tc - BEAT.peek;
    p.expr = sleeping ? (calm && wc > 1.3 && wc < 2.6 ? "content" : "sleep")
      : tc < 10.1 ? "wince" : tc < 10.85 ? "startle" : tc < 11.0 ? "blink"
      : tc < BEAT.gulp - 0.15 ? "worry" : tc < BEAT.gulp + 0.4 ? "gulp" : within(tc, BEAT.gulp + 0.5, BEAT.gulp + 0.65) ? "blink" : tc < BEAT.glance ? "worry"
      : tc < BEAT.roll ? "sad" : within(tc, 15.5, 15.65) ? "blink" : tc < BEAT.rolled ? "uneasy"
      : tc < BEAT.squeeze ? scaredLook(tc) : tc < BEAT.peek ? "squeeze"
      // (eyes shut tight... then both open again, a frame half open, and stay open, wide and scared, glancing back over
      // his shoulder now and then: at the far flicker and the laugh's echo too)
      : pk < 0.17 ? "scaredHalf" : scaredLook(tc);
    const FX = FACE[p.expr];
    Object.assign(p, { eyes: FX.e, eyes2: FX.e2 ?? null, mouth: FX.m, brows: FX.b ?? null, look: [0, 0], face2: FX.f2, mouth2: FX.m2 ?? null, brows2: Boolean(FX.b2), eyes2d: FX.ey ?? null });
    // the 2D drawing's views: the head turns ahead of the body (side · front · the other side)
    p.view2 = tc < BEAT.turn + 0.55 ? "R" : tc < BEAT.turn + 0.95 ? "F" : tc < BEAT.glance + 0.35 ? "L" : "F";
    p.head2 = tc < BEAT.turn + 0.25 ? "R" : tc < BEAT.turn + 0.7 ? "F" : tc < BEAT.glance + 0.1 ? "L" : "F";

    // ---- Patches: curled up in a ball under his arm; the strike sends her springing off to the foot of the bed, where
    // she crouches, worried; once he's rolled over she creeps back toward him in three little hops, he reaches out and
    // draws her back against him, and she settles, curls up in a ball again, slow-blinks and is asleep (the owner)
    const c = S.cat = {};
    c.x = tr(tc, [[10.15, L.cat.x], [10.6, L.catFoot.x, "o"], [15.2, L.catFoot.x], [15.6, L.catFoot.x - 6, "o"], [15.8, L.catFoot.x - 6], [16.2, L.catFoot.x - 12, "o"], [16.4, L.catFoot.x - 12], [16.8, L.catFoot.x - 18, "o"], [BEAT.pull, L.catFoot.x - 18], [BEAT.pulled, L.catHug.x, "io"]]);
    const hop = [15.2, 15.8, 16.4].find((a) => within(tc, a, a + 0.4));
    c.hopK = hop != null ? (tc - hop) / 0.4 : -1;
    c.mode = tc < 10.15 ? "curl" : tc < 10.6 ? "startle" : c.hopK >= 0 ? "hop" : tc < BEAT.curled ? "loaf" : "curl";
    c.k = clamp((tc - 10.15) / 0.45);
    c.ears = tr(tc, [[10.15, 0], [10.45, 1], [BEAT.pulled, 1], [BEAT.curled, 0.2]]);
    c.blink = (tc > 12 && tc < BEAT.pull && (tc % 3.3) < 0.17) || within(tc, BEAT.pulled - 0.25, BEAT.pulled - 0.1);
    // curled up: asleep at the start; at the end she settles, slow-blinks (eyes heavy, shut, heavy) and is asleep
    const cu = tc - BEAT.curled;
    c.eyes = tc < 10.15 ? "closed" : cu < 0 ? (c.blink ? "closed" : "wide") : cu < 0.4 ? "sleepy" : cu < 0.75 ? "closed" : cu < 1.05 ? "sleepy" : "closed";
    c.flick = tc < BEAT.curled && [12.3, 14.4].some((a) => within(tc, a, a + 0.5)) ? Math.sin((tc % 0.5) / 0.5 * TAU) : 0;
    // an ear twitch now and then while she sleeps (in the calm, and a few times at the end)
    c.twitch = (calm && (within(wc, 1.9, 2.1) || within(wc, 3.9, 4.05))) || [21.8, 24.4, 26.6].some((a) => within(tc, a, a + 0.18)) ? 1 : 0;
    c.look = tc < 10.6 ? 0 : tc < 13.4 ? tr(tc, [[10.6, 0], [11.2, -0.35]]) : tr(tc, [[13.4, -0.35], [14.0, 0.25]]);
    c.lookUp = tc < 10.6 ? 0 : tc < 13.4 ? -0.25 : -0.1;
    c.breath = 0.5 - 0.5 * Math.cos(TAU * tc0 / (c.mode === "curl" ? 2.6 : 1.1));
    // ---- words and little things
    S.zzz = tc > 1.0 && tc < 9.4 ? clamp((tc - 1.0) / 0.8) * clamp((9.4 - tc) / 0.3) : 0;
    S.thought = t > 19.0 && t < 21.4 ? clamp((t - 19.0) / 0.3) * clamp((21.4 - t) / 0.4) : 0;
    S.hint = clamp(1 - (t0 - 4) / 0.8);
    return S;
  }

  // ================================================================================================ the rig poses (3D)
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const mm = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
  function m2q(m) {
    const tr0 = m[0] + m[4] + m[8]; let s;
    if (tr0 > 0) { s = Math.sqrt(tr0 + 1) * 2; return [0.25 * s, (m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s]; }
    if (m[0] > m[4] && m[0] > m[8]) { s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; return [(m[7] - m[5]) / s, 0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s]; }
    if (m[4] > m[8]) { s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; return [(m[2] - m[6]) / s, (m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s]; }
    s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; return [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s];
  }
  const q2m = ([w, x, y, z]) => [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  function slerpM(A, B, k) {
    const a = m2q(A); let b = m2q(B), d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (d < 0) { b = b.map((v) => -v); d = -d; }
    let q;
    if (d > 0.9995) q = a.map((v, i) => v + (b[i] - v) * k);
    else { const th = Math.acos(d), s = Math.sin(th); q = a.map((v, i) => (v * Math.sin((1 - k) * th) + b[i] * Math.sin(k * th)) / s); }
    const n = Math.hypot(...q); return q2m(q.map((v) => v / n));
  }
  // the rig turns a body by rot = [pitch, yaw, roll] as Ry · Rx · Rz: any turn written that way
  const euler = (M) => [Math.asin(clamp(-M[5], -1, 1)), Math.atan2(M[2], M[8]), Math.atan2(M[3], M[4])];
  const M_LIE = mm(mm(Ry(-90 * D2R), Rx(-90 * D2R)), Ry(50 * D2R));    // on his back, head on the pillow (left), face turned up to us
  const M_SIDE = Rz(-90 * D2R);                                        // on his side, facing the camera, head left
  const M_SIT = (yaw) => Ry(yaw < 0 ? 50 * yaw * D2R : 60 * yaw * D2R); // sitting up: -1 facing his feet (right), 1 toward the window (left)
  const LEG = { lie: [0.2, 0, 0.3], sit: [0.5, 0, 9.5], side: [0.2, 2, 4] };
  const ARM = { lie: [1.4, -7.6, 1.2], sit: [-0.4, -6.6, 5.0], fling: [2.4, -2.4, 3.6], push: [0.6, -9.6, -1.2], side: [-1.2, -6.4, 3.0] };
  const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const q2 = (v) => Math.round(v * 50) / 50;
  const PIP_DX = -6;   // (his frame drawn 6px right of the cell middle: lying down, his head needs the room on the left)
  function pipPose(S) {
    const p = S.pip;
    let M, y, leg, arm, lean = 0;
    if (p.side <= 0) {
      const k = clamp(p.lift);
      M = slerpM(M_LIE, M_SIT(p.yaw), k);
      y = -11 * k; leg = lerp3(LEG.lie, LEG.sit, k);
      arm = k < 1 && S.tc < 10.6 && S.tc > 10.0 ? lerp3(ARM.push, ARM.fling, k) : lerp3(ARM.lie, ARM.sit, k);
      lean = Math.max(0, p.lift - 1) * 2.4;
    } else {
      const k = p.side;
      M = slerpM(M_SIT(0.35), M_SIDE, k);
      y = -11 * (1 - k); leg = lerp3(LEG.sit, LEG.side, k); arm = lerp3(ARM.sit, ARM.side, k);
    }
    const rot = euler(M).map(q2); if (!rot[0] && !rot[1] && !rot[2]) rot[1] = 0.02;   // (the rig only applies off with a turn)
    const pose = {
      rotY: q2(13 + y), y: q2(y), rot, off: [PIP_DX, 0, 0], lean: q2(lean), sy: q2(p.sy), sx: q2(1 + (S.tc < 9.95 || p.side >= 1 ? 0.025 * p.breath : 0.012 * p.breath)),
      head: [q2(p.hp), q2(p.hyaw), q2(p.hroll)], hair: [0, q2(p.hair * 1.4), 0],
      legL: { foot: leg.map(q2) }, legR: { foot: leg.map((v, i) => q2(i === 2 ? v - 0.4 : v)) },
      armL: { hand: arm.map(q2) }, armR: { hand: arm.map((v, i) => q2(i === 2 ? v - 0.3 : v)) },
      face: p.eyes === "sleep" && !p.eyes2 ? "sleep" : "neutral", faceLock: 1, eyes: p.eyes, mouth: p.mouth, brows: p.brows, look: p.look.map(q2), blush: S.tc < 9.95,
    };
    if (p.eyes2) pose.eyes2 = p.eyes2;
    return pose;
  }
  // (the owner: "make sure the cat is clearly a cat throughout the scene": in this close shot she's drawn a touch bigger
  // than in the yard, her ears always up where they show, her face turned a little to us so the eyes, the nose and the
  // calico patches read; curled up she's a ball seen three-quarter on, head on her paws, tail wrapped round)
  const CAT_K = 1.2;
  function catPose(S) {
    const c = S.cat, F = root.Pip?.FamilyAnim?.CAT_ACTS;
    let r, dir = "W";
    const t = S.tc;
    if (c.mode === "curl") { r = { an: { lie: 1, tuck: true, wrap: 1, tail: 1, tailUp: 0, head: [0.35, 0.6, 0.2], ears: 1, earTwitch: c.twitch, eyes: c.eyes }, sy: q2(1 + 0.035 * c.breath) }; dir = "SE"; }   // (her back to him, her face out to us)
    else if (c.mode === "hop") { r = F?.hop ? F.hop({}, t, c.hopK) : { an: {} }; r.an.jump = q2((r.an.jump ?? 0) * 0.6); r.an.earsFlat = 0.35; r.an.ears = 1; r.an.eyes = "wide"; }
    else if (c.mode === "startle") { r = F?.startle ? F.startle({}, t, c.k) : { an: {} }; r.an.jump = (r.an.jump ?? 0) * 0.55; r.an.earsFlat = q2(c.ears * 0.5); dir = "E"; }
    else r = { an: { lie: 1, tuck: true, wrap: 0.8, tail: 1, tailUp: 0, ears: 1, earsFlat: q2(c.ears * 0.25), eyes: c.blink ? "closed" : "wide", head: [q2(c.lookUp - 0.05), q2(0.8 + c.look * 0.6), 0.15], flick: q2(c.flick) }, sy: q2(1 + 0.03 * c.breath) };
    r.sx = q2((r.sx ?? 1) * CAT_K); r.sy = q2((r.sy ?? 1) * CAT_K);
    return { pose: r, dir };
  }

  // ================================================================================================ the painters
  // a tiny pixel painter into a buffer (the cached room): scene units in, the style's pixels out
  function makeBuf(w, h, k) {
    const px = new Uint32Array(w * h), cache = {};
    const col = (hex) => { let v = cache[hex]; if (v === undefined) { const s = hex.replace("#", ""); const r = parseInt(s.slice(0, 2), 16), g = parseInt(s.slice(2, 4), 16), b = parseInt(s.slice(4, 6), 16); v = cache[hex] = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; } return v; };
    const S = (v) => Math.round(v * k);
    const B = {
      w, h, k, px, S,
      set(x, y, c) { if (x < 0 || y < 0 || x >= w || y >= h || !c) return; px[y * w + x] = c === "clear" ? 0 : col(c); },
      get(x, y) { return x < 0 || y < 0 || x >= w || y >= h ? 0 : px[y * w + x]; },
      // a rectangle in scene units; fill(x, y) → colour (device px)
      rect(x0, y0, x1, y1, fill) { const X0 = S(x0), Y0 = S(y0), X1 = S(x1), Y1 = S(y1); for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) B.set(x, y, typeof fill === "function" ? fill(x, y) : fill); },
      // a polygon in scene units (scanline, crisp pixel edges)
      poly(pts, fill) {
        const P = pts.map(([x, y]) => [x * k, y * k]); let y0 = Infinity, y1 = -Infinity; for (const p of P) { y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
        for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) {
          const yc = y + 0.5, xs = [];
          for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); }
          xs.sort((a, b) => a - b);
          for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x < Math.round(xs[i + 1]); x++) B.set(x, y, typeof fill === "function" ? fill(x, y) : fill);
        }
      },
      ellipse(cx, cy, rx, ry, fill) { const X0 = Math.floor((cx - rx) * k), X1 = Math.ceil((cx + rx) * k), Y0 = Math.floor((cy - ry) * k), Y1 = Math.ceil((cy + ry) * k); for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const dx = (x + 0.5) / k - cx, dy = (y + 0.5) / k - cy; if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) B.set(x, y, typeof fill === "function" ? fill(x, y, dx / rx, dy / ry) : fill); } },
      line(x0, y0, x1, y1, c) { let X0 = S(x0), Y0 = S(y0); const X1 = S(x1), Y1 = S(y1); const dx = Math.abs(X1 - X0), sx = X0 < X1 ? 1 : -1, dy = -Math.abs(Y1 - Y0), sy = Y0 < Y1 ? 1 : -1; let err = dx + dy; for (let n = 0; n < 2000; n++) { B.set(X0, Y0, c); if (X0 === X1 && Y0 === Y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; X0 += sx; } if (e2 <= dx) { err += dx; Y0 += sy; } } },
      dot(x, y, c) { B.set(Math.floor(x * k), Math.floor(y * k), c); },
      // a 1px outline round everything drawn since mark() (only onto pixels that were empty or different-object)
      mark() { B._snap = px.slice(); },
      outlineNew(c) { const s = B._snap, add = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (px[i] !== s[i]) continue; if ((x > 0 && px[i - 1] !== s[i - 1]) || (x < w - 1 && px[i + 1] !== s[i + 1]) || (y > 0 && px[i - w] !== s[i - w]) || (y < h - 1 && px[i + w] !== s[i + w])) add.push(i); } const v = col(c); for (const i of add) px[i] = v; },
      toCanvas() { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const x = cv.getContext("2d"), id = x.createImageData(w, h); new Uint32Array(id.data.buffer).set(px); x.putImageData(id, 0, 0); return cv; },
    };
    return B;
  }
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const dith = (x, y, a) => a * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5;

  // the two looks: the 3D style (rich 4-tone wood, dithered light, grain, its outline) and the 2D style (flat colour with
  // one shade, chunky, the old prototype's outline)
  const LOOKS = {
    "3d": { k: 1, three: true, OUT: "#1d1630", W: SW, H: SH },
    "2d": { k: 0.625, three: false, OUT: "#2a1c24", W: Math.round(SW * 0.625), H: Math.round(SH * 0.625) },
  };
  const PAL = {
    wall: ["#dcb07e", "#c39566", "#9f744b", "#7a5638"], wall2: ["#d4a676", "#bb8c5e", "#977046", "#735234"],
    side: ["#b98c5c", "#a07549", "#81593a", "#62432b"], floor: ["#cd9a66", "#ad7c4c", "#8a5e38", "#634229"],
    beam: ["#9a6a42", "#7c5232", "#5c3b24", "#3e2818"], roof: ["#8d6545", "#77543a", "#5f422e", "#463022"],
    wood: ["#b07a48", "#8f5f36", "#6c4527", "#4a2e1a"], woodL: ["#c68e58", "#a87344", "#82552f", "#5c3a20"],
    woodR: ["#d08a54", "#ad6a3c", "#844c2a", "#5a321c"],   // (the chest: a warmer, redder wood)
    sheet: ["#fbf6ea", "#ece2cc", "#d2c4a6", "#a8977a"], pillow: ["#fffbf2", "#f0e8d6", "#d8ccb2", "#b4a68a"],
    curtain: ["#8eb0e0", "#6a8ac8", "#4e6aa0", "#36497a"], iron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"],
    brass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"], tunic: ["#a0c070", "#7a9a52", "#5a7a3c", "#3e5628"],
    cap: ["#f08080", "#d25a5a", "#a03e44", "#6e2a32"], shirt: ["#f6eedc", "#e2d4b8", "#c2b090", "#9a8a6c"],
    rug: ["#c8603e", "#e0a656", "#6f86ae", "#9a4a3a", "#f0d08a"], paper: ["#fbf6e4", "#efe6c8", "#d8cca6", "#b8a880"],
    parch: ["#f4e2b0", "#e2c88a", "#c4a468", "#94784a"], wax: ["#b070d0", "#8a4aa8", "#62307a"],
    book: [["#c25a5a", "#8e3a3a"], ["#5a7ac8", "#3a508e"], ["#6aa860", "#47783e"], ["#d8a84a", "#9a7430"], ["#9a6ab0", "#6a4a80"]],
  };
  // a tone of a 4-tone ramp for a light amount a (0 dark … 1 lit): the 3D look dithers between tones, the 2D look snaps
  const toneOf = (R, a, x, y, three) => { if (!three) return a > 0.5 ? R[1] : R[2]; const v = clamp(a) * 3, i = Math.floor(v), f = v - i; const lo = R[3 - Math.min(3, i)], hi = R[3 - Math.min(3, i + 1)]; return f > 0 && dith(x, y, f) ? hi : lo; };
  // a darker version of a hex colour (for the rug's braid)
  function shade(hex) { const s = hex.replace("#", ""); const f = (i) => Math.round(parseInt(s.slice(i, i + 2), 16) * 0.82).toString(16).padStart(2, "0"); return "#" + f(0) + f(2) + f(4); }

  // ---- the room, painted once per look: the background (glass left clear for the night outside) and the foreground
  // (the things in front of Pip and Patches: the bed's rail and footboard, the chest and the club, the bedside table
  // with the candle and the letter)
  function buildRoom(look) {
    const { k, three, OUT, W, H } = look;
    const B = makeBuf(W, H, k), F = makeBuf(W, H, k);
    const sx = (x) => (x + 0.5) / k, sy = (y) => (y + 0.5) / k;   // device px → scene units
    const tone = (R, a) => (x, y) => toneOf(R, a, x, y, three);
    const { wl, wr, wt, fb } = RM;
    const atY = (x0, y0, y) => VP.x + (x0 - VP.x) * (y - VP.y) / (y0 - VP.y);   // the x at height y on the line from the vanishing point through (x0, y0)
    const sideY = (yw, x) => VP.y + (yw - VP.y) * (x - VP.x) / ((x < VP.x ? wl : wr) - VP.x);   // the side walls' edges, out to the frame

    // ---- the ceiling: boards running across (wider toward us), two rafters coming out at us, the big tie beam
    B.rect(0, 0, SW, wt, (x, y) => {
      const Y = sy(y), z = 220 / Math.max(1, VP.y - Y), row = Math.floor(z), f = z - row;
      if (f < 0.1 * (VP.y - wt) / Math.max(1, VP.y - Y) * 1.6) return PAL.roof[3];
      return toneOf(PAL.roof, 0.18 + 0.12 * (row % 2) + 0.18 * clamp((Y - 4) / (wt - 4)), x, y, three);
    });
    for (const xi of [34, 126]) {
      B.mark();
      B.poly([[xi - 2, wt], [xi + 2, wt], [atY(xi + 2, wt, -2), -2], [atY(xi - 2, wt, -2), -2]], (x, y) => { const X = sx(x), Y = sy(y), m = atY(xi, wt, Y); return toneOf(PAL.beam, (X < m) === (xi < VP.x) ? 0.55 : 0.2, x, y, three); });
      B.outlineNew(OUT);
    }
    B.mark(); B.rect(0, 0, SW, 6, (x, y) => toneOf(PAL.beam, sy(y) > 5 ? 0.1 : 0.4, x, y, three)); B.outlineNew(OUT);
    // ---- the side walls (slivers, in shade), planks running back in perspective
    for (const side of [0, 1]) {
      const xe = side ? SW : 0, xw = side ? wr : wl;
      B.poly([[xe, sideY(wt, xe)], [xw, wt], [xw, fb], [xe, sideY(fb, xe)]], (x, y) => {
        const X = sx(x), Y = sy(y), top = sideY(wt, X), bot = sideY(fb, X), v = (Y - top) / (bot - top), pi = Math.floor(v * 9), f = v * 9 - pi;
        if (f < (three ? 0.1 : 0.16)) return PAL.side[3];
        return toneOf(PAL.side, 0.28 + 0.06 * (pi % 2) - 0.12 * clamp(1 - v * 3), x, y, three);
      });
    }
    // ---- the back wall: vertical planks, nail heads, knots; darker up under the roof
    B.rect(wl, wt, wr, fb, (x, y) => {
      const X = sx(x), Y = sy(y), pw = 7, pi = Math.floor((X - wl) / pw), u = (X - wl) - pi * pw, R = pi % 2 ? PAL.wall2 : PAL.wall;
      if (u < (three ? 0.9 : 1.4)) return R[3];
      let a = 0.6 + 0.08 * Math.sin(pi * 2.1) - 0.32 * clamp(1 - (Y - wt) / 14);
      if (u > pw - 1.3) a += 0.12;
      if (three && hash(pi * 31 + Math.floor(Y / 3)) > 0.94 && Math.abs(u - 3.5) < 1.5) a -= 0.25;
      if ((Math.abs(Y - (wt + 3.5)) < 0.6 || Math.abs(Y - (fb - 7)) < 0.6) && Math.abs(u - 3.5) < 0.6) return R[3];
      return toneOf(R, a, x, y, three);
    });
    B.mark(); B.rect(wl, wt - 1.5, wr, wt + 1, (x, y) => toneOf(PAL.beam, sy(y) < wt ? 0.6 : 0.25, x, y, three)); B.outlineNew(OUT);   // (the wall plate)
    B.rect(wl, fb - 3, wr, fb, (x, y) => toneOf(PAL.wood, sy(y) < fb - 2 ? 0.75 : 0.4, x, y, three));                                 // (the baseboard)
    for (const xc of [wl, wr]) { B.mark(); B.rect(xc - 1.5, wt - 1.5, xc + 1.5, fb + 1, (x, y) => toneOf(PAL.beam, sx(x) < xc ? 0.55 : 0.25, x, y, three)); B.outlineNew(OUT); }   // (the corner posts)
    // ---- the floor: boards running toward us (a seam across now and then), lighter where the window's light falls
    B.poly([[0, sideY(fb, 0)], [wl, fb], [wr, fb], [SW, sideY(fb, SW)], [SW, SH], [0, SH]], (x, y) => {
      const X = sx(x), Y = sy(y), d = Math.max(0.5, Y - VP.y), u = (X - VP.x) / d * 2.67, bi = Math.floor(u), f = u - bi, bw = 9 * d / 24;
      if (f * bw < (three ? 0.7 : 1)) return PAL.floor[3];
      const z = 300 / d + hash(bi) * 9; if (hash(bi * 7.7 + Math.floor(z / 9)) > 0.72 && (z % 9) < 0.35) return PAL.floor[3];
      let a = 0.42 + 0.06 * (hash(bi) - 0.5) - 0.1 * clamp((Y - fb) / 30);
      if (three && hash(bi * 13 + Math.floor(Y)) > 0.95) a -= 0.18;
      return toneOf(PAL.floor, a, x, y, three);
    });
    // the rag rug by the bed
    B.mark(); B.ellipse(64, 87, 30, 5.5, (x, y, u, v) => { const r = Math.hypot(u, v), ring = Math.floor(r * 5); const c = PAL.rug[ring % 5]; return three && (Math.floor(Math.atan2(v, u) * 7) + ring) % 2 ? shade(c) : c; }); B.outlineNew(OUT);

    // ---- the window, low on the back wall above the bed: frame, cross mullions, the sill, curtains tied back, the rod
    const Wn = L.win, Gl = L.glass;
    B.mark();
    B.rect(Wn.x0, Wn.y0, Wn.x1, Wn.y1, (x, y) => { const X = sx(x), Y = sy(y), edge = Math.min(X - Wn.x0, Wn.x1 - X, Y - Wn.y0, Wn.y1 - Y); return toneOf(PAL.woodL, edge < 1 ? 0.85 : 0.5, x, y, three); });
    B.rect(Gl.x0 - 0.8, Gl.y0 - 0.8, Gl.x1 + 0.8, Gl.y0, (x, y) => toneOf(PAL.wood, 0.15, x, y, three));   // (the inner reveal in shade)
    B.rect(Gl.x0 - 0.8, Gl.y0, Gl.x0, Gl.y1, (x, y) => toneOf(PAL.wood, 0.2, x, y, three));
    B.rect(Gl.x0, Gl.y0, Gl.x1, Gl.y1, "clear");
    const mx = (Gl.x0 + Gl.x1) / 2, my = (Gl.y0 + Gl.y1) / 2;
    B.rect(mx - 1, Gl.y0, mx + 1, Gl.y1, (x, y) => toneOf(PAL.woodL, sx(x) < mx ? 0.8 : 0.45, x, y, three));
    B.rect(Gl.x0, my - 0.9, Gl.x1, my + 0.9, (x, y) => toneOf(PAL.woodL, sy(y) < my ? 0.8 : 0.45, x, y, three));
    B.outlineNew(OUT);
    B.mark(); B.poly([[Wn.x0 - 3, Wn.y1], [Wn.x1 + 3, Wn.y1], [Wn.x1 + 4, Wn.y1 + 2.5], [Wn.x0 - 4, Wn.y1 + 2.5]], (x, y) => toneOf(PAL.woodL, sy(y) < Wn.y1 + 1 ? 0.95 : 0.4, x, y, three)); B.outlineNew(OUT);
    B.mark(); B.rect(Wn.x0 - 7, 19.3, Wn.x1 + 7, 20.6, (x, y) => toneOf(PAL.brass, sy(y) < 20 ? 0.9 : 0.45, x, y, three)); B.ellipse(Wn.x0 - 7.5, 20, 1.3, 1.3, PAL.brass[1]); B.ellipse(Wn.x1 + 7.5, 20, 1.3, 1.3, PAL.brass[1]); B.outlineNew(OUT);
    const cur = (x, y) => { const X = sx(x), Y = sy(y), ch = (Math.floor(X / 2.5) + Math.floor(Y / 2.5)) % 2; const fold = Math.sin(X * 1.6) * 0.5 + 0.5; return toneOf(PAL.curtain, 0.2 + 0.5 * fold + (ch ? 0.14 : 0), x, y, three); };
    for (const [x0, dir] of [[Wn.x0 - 7, 1], [Wn.x1 + 7, -1]]) {
      B.mark();
      const X = (d) => x0 + dir * d;
      B.poly([[X(0), 20.5], [X(9), 20.5], [X(7.5), 27], [X(4.5), 33], [X(5), 34.5], [X(8), 41], [X(9.5), 48], [X(-0.5), 48.5], [X(1), 41], [X(2.6), 34.5], [X(2.4), 33], [X(0.6), 27]], cur);
      B.rect(Math.min(X(2), X(5.4)), 32.6, Math.max(X(2), X(5.4)), 34.6, (x, y) => toneOf(PAL.cap, 0.7, x, y, three));   // (the tie)
      B.outlineNew(OUT);
    }
    // ---- a peg by the window with his red knitted cap
    B.mark(); B.rect(76, 27, 78.2, 29.2, (x, y) => toneOf(PAL.woodL, 0.7, x, y, three)); B.outlineNew(OUT);
    B.mark(); B.ellipse(77.2, 33.5, 3.6, 3.4, (x, y, u, v) => (Math.abs(v - 0.35) < 0.22 ? PAL.shirt[1] : toneOf(PAL.cap, 0.65 - 0.4 * u, x, y, three))); B.ellipse(77.2, 29.8, 1.2, 1.2, PAL.shirt[1]); B.outlineNew(OUT);

    // ---- art on the walls: Pip's crayon adventurer (pinned), a little painting in a gold frame over the desk
    {
      const dx0 = 86, dy0 = 24, dw = 15, dh = 13;
      B.mark(); B.rect(dx0, dy0, dx0 + dw, dy0 + dh, (x, y) => (sx(x) > dx0 + dw - 2.5 && sy(y) > dy0 + dh - 2.5 && sx(x) - (dx0 + dw - 2.5) + sy(y) - (dy0 + dh - 2.5) > 2.5 ? PAL.paper[2] : PAL.paper[three && dith(x, y, 0.2) ? 1 : 0])); B.outlineNew(OUT);
      const ink = (pts, c) => { for (let i = 0; i + 1 < pts.length; i++) B.line(dx0 + pts[i][0], dy0 + pts[i][1], dx0 + pts[i + 1][0], dy0 + pts[i + 1][1], c); };
      ink([[1, 11.5], [5, 7], [8, 9.5], [11, 5.5], [14, 11.5]], "#5a9a4a");                    // the mountains
      B.ellipse(dx0 + 12, dy0 + 3, 1.7, 1.7, "#f0c030");                                        // the sun
      B.ellipse(dx0 + 4.5, dy0 + 3.6, 1.3, 1.3, "#e8a070");                                     // the hero: a round head,
      ink([[4.5, 5], [4.5, 8.5]], "#3a5ad0"); ink([[4.5, 8.5], [3.2, 11]], "#3a5ad0"); ink([[4.5, 8.5], [5.8, 11]], "#3a5ad0");
      ink([[4.5, 6.2], [7, 4.4]], "#3a5ad0"); ink([[7, 4.4], [8.3, 1]], "#b8c0d0");             // a sword up high
      ink([[3.2, 2.4], [5.8, 2.4]], "#d84a4a");                                                 // and a red bandana
      B.rect(dx0 + dw / 2 - 0.8, dy0 - 0.5, dx0 + dw / 2 + 0.8, dy0 + 1, "#e04040");          // the pin
    }
    {
      const fx0 = 121, fy0 = 22, fw = 19, fh = 14;
      B.mark();
      B.rect(fx0, fy0, fx0 + fw, fy0 + fh, (x, y) => { const X = sx(x) - fx0, Y = sy(y) - fy0, e = Math.min(X, fw - X, Y, fh - Y); return e < 1.6 ? toneOf(PAL.brass, e < 0.7 ? 0.95 : 0.45, x, y, three) : null; });
      // a lake under the mountains at sunset, a little sailboat
      B.rect(fx0 + 1.6, fy0 + 1.6, fx0 + fw - 1.6, fy0 + fh - 1.6, (x, y) => {
        const X = sx(x) - fx0, Y = sy(y) - fy0, mtn = 7.2 - 2.6 * Math.abs(Math.sin((X - 3) * 0.42)) - (X > 9 && X < 14 ? 1.6 * (1 - Math.abs(X - 11.5) / 2.5) : 0);
        if (Y > 8.6) return three && dith(x, y, 0.3 + 0.2 * Math.sin(X * 2 + Y)) ? "#7aa0c8" : "#5a80b0";
        if (Y > mtn) return Y > 7.6 ? "#4a7048" : "#6a7a9a";
        return Y < 4 ? "#f0b070" : "#f6d090";
      });
      B.ellipse(fx0 + 13.5, fy0 + 4.4, 1.4, 1.4, "#fff0b0");
      B.poly([[fx0 + 6, fy0 + 9.6], [fx0 + 10, fy0 + 9.6], [fx0 + 9.2, fy0 + 10.6], [fx0 + 6.8, fy0 + 10.6]], "#6a4028"); B.poly([[fx0 + 8, fy0 + 5.6], [fx0 + 8, fy0 + 9.4], [fx0 + 10.2, fy0 + 9.4]], "#fffaf0");
      B.outlineNew(OUT);
    }

    // ---- the desk on the right: the top (seen a little from above), the drawer, the legs; books, maps, the inkpot and
    // quill, the oil lamp (cold); the chair pushed in at it
    {
      const x0 = L.desk.x0, x1 = L.desk.x1;
      B.mark();
      for (const [lx, y1, a] of [[x0 + 2, 66, 0.2], [x1 - 4, 66, 0.2]]) B.rect(lx, 55, lx + 2, y1, (x, y) => toneOf(PAL.wood, a, x, y, three));
      for (const [lx, a] of [[x0 - 1, 0.45], [x1 - 1, 0.35]]) B.rect(lx, 56, lx + 3, 71, (x, y) => toneOf(PAL.wood, a, x, y, three));
      B.poly([[x0 + 1, 49], [x1 - 1, 49], [x1 + 1, 53], [x0 - 1, 53]], (x, y) => toneOf(PAL.woodL, 0.85 - 0.25 * ((sy(y) - 49) / 4), x, y, three));
      B.rect(x0 - 1, 53, x1 + 1, 57, (x, y) => toneOf(PAL.wood, sy(y) < 54 ? 0.65 : 0.4, x, y, three));
      B.outlineNew(OUT);
      B.mark(); B.rect(x0 + 8, 54, x1 - 8, 56.4, (x, y) => toneOf(PAL.wood, 0.2, x, y, three)); B.outlineNew(OUT); B.rect((x0 + x1) / 2 - 0.7, 54.7, (x0 + x1) / 2 + 0.7, 55.7, PAL.brass[1]);
      // the books: three lying in a stack, one standing at the end
      B.mark();
      [[x0 + 1, 47, x0 + 11, 0], [x0 + 1.6, 45, x0 + 10.4, 1], [x0 + 1, 43.2, x0 + 9.4, 2]].forEach(([a, y0, b, i]) => B.rect(a, y0, b, y0 + 2, (x, y) => (sx(x) > b - 1.2 ? PAL.paper[1] : sy(y) - y0 < 0.8 ? PAL.book[i][0] : PAL.book[i][1])));
      B.rect(x0 + 11.6, 40, x0 + 13.8, 49, (x, y) => (sy(y) < 41 ? PAL.book[3][0] : PAL.book[3][1]));
      B.outlineNew(OUT);
      // the maps: one rolled up behind, one spread out with its corner curling over the front edge
      B.mark(); B.rect(x0 + 15, 46.6, x0 + 26, 48.8, (x, y) => toneOf(PAL.parch, sy(y) < 47.4 ? 0.95 : 0.45, x, y, three)); B.ellipse(x0 + 26, 47.7, 0.9, 1.1, PAL.parch[2]); B.outlineNew(OUT);
      B.mark();
      B.poly([[x0 + 14, 49.2], [x0 + 27, 48.8], [x0 + 28.5, 52.8], [x0 + 22, 53], [x0 + 21.5, 56.5], [x0 + 13, 56], [x0 + 13.2, 53]], (x, y) => toneOf(PAL.parch, sy(y) > 53 ? 0.5 : 0.85, x, y, three));
      B.outlineNew(OUT);
      const mp = (pts, c) => { for (let i = 0; i + 1 < pts.length; i++) B.line(x0 + pts[i][0], pts[i][1], x0 + pts[i + 1][0], pts[i + 1][1], c); };
      mp([[15, 51.5], [17, 50.2], [19, 51], [21, 50], [23, 50.6]], "#6a8ac0");                // a coastline
      mp([[17, 54.5], [19, 55.2]], "#8a6a40"); B.dot(x0 + 20.5, 51.6, "#8a6a40"); B.dot(x0 + 22, 52, "#8a6a40");   // a dotted path
      B.dot(x0 + 25, 51.3, "#d04040"); B.dot(x0 + 25.6, 51.9, "#d04040"); B.dot(x0 + 25.6, 51.3, "#d04040"); B.dot(x0 + 25, 51.9, "#d04040");   // and an X
      // the inkpot and the quill
      B.mark(); B.rect(x0 + 24.5, 45.6, x0 + 27.5, 49, "#2e2a3a"); B.rect(x0 + 25.2, 44.8, x0 + 26.8, 45.6, "#4a4458"); B.outlineNew(OUT);
      B.line(x0 + 26.2, 45.4, x0 + 29.5, 38.5, "#f4f0e8"); B.line(x0 + 26.8, 45.4, x0 + 30.2, 39, "#d8d0c4"); B.line(x0 + 27.4, 44, x0 + 30.4, 40.2, "#ece6da");
      // the oil lamp (unlit tonight): a brass foot, the glass oil bowl, the tall chimney
      const lx = L.lamp.x;
      B.mark();
      B.rect(lx - 3, 47, lx + 3, 49, (x, y) => toneOf(PAL.brass, sx(x) < lx - 1 ? 0.95 : 0.5, x, y, three));
      B.ellipse(lx, 45, 2.7, 2.1, (x, y, u, v) => (v < -0.3 ? "#e8d8b0" : toneOf(PAL.brass, 0.5 - u * 0.3, x, y, three)));
      B.outlineNew(OUT);
      B.mark(); B.poly([[lx - 1.8, 43], [lx + 1.8, 43], [lx + 1.4, 36], [lx - 1.4, 36]], (x, y) => (sx(x) < lx - 0.6 ? "#f0f4fa" : sx(x) > lx + 0.8 ? "#8a98a8" : "#b8c4d0")); B.outlineNew(OUT);
      B.rect(lx - 0.3, 41.4, lx + 0.3, 42.6, "#3a3038");   // (the wick, cold)
      // the chair, pushed in at the desk: its arched back toward us
      const c0 = 136, c1 = 149;
      B.mark();
      B.poly([[c0 + 1, 59], [c1 - 1, 59], [c1 + 0.5, 61.5], [c0 - 0.5, 61.5]], (x, y) => toneOf(PAL.woodL, 0.7, x, y, three));   // the seat's edge
      for (const lx2 of [c0 + 1.5, c1 - 3]) B.rect(lx2, 61, lx2 + 1.5, 70, (x, y) => toneOf(PAL.wood, 0.2, x, y, three));   // the far legs
      for (const [px0, a] of [[c0, 0.6], [c1 - 2, 0.35]]) B.rect(px0, 48.6, px0 + 2, 75, (x, y) => toneOf(PAL.wood, a, x, y, three));   // the back posts (to the floor)
      B.poly([[c0, 49.8], [c0 + 3, 48], [(c0 + c1) / 2, 47.3], [c1 - 3, 48], [c1, 49.8], [c1, 51.6], [c0, 51.6]], (x, y) => toneOf(PAL.woodL, sy(y) < 49 ? 0.9 : 0.55, x, y, three));   // the arched top rail
      for (const sx0 of [c0 + 3.6, (c0 + c1) / 2 - 0.8, c1 - 5.2]) B.rect(sx0, 51.6, sx0 + 1.6, 59, (x, y) => toneOf(PAL.wood, 0.45, x, y, three));   // the slats
      B.rect(c0, 54, c1, 55.4, (x, y) => toneOf(PAL.wood, 0.35, x, y, three));
      B.outlineNew(OUT);
    }

    // ---- the bed: the headboard (round knobs on its posts), the mattress and its sheet, the pillow (Pip, the quilt and
    // Patches are drawn live)
    const Bd = L.bed;
    B.rect(Bd.x0, Bd.drape - 2, Bd.x1, Bd.drape + 6, (x, y) => (three && dith(x, y, 0.5) ? PAL.floor[3] : "#3a2a24"));   // (the dark under the bed)
    B.mark();
    B.poly([[Bd.x0 + 6, 41.5], [Bd.x0 + 4, 39], [Bd.x0 + 1, 39.5], [Bd.x0 - 1, 41.5], [Bd.x0 - 1, Bd.drape + 4], [Bd.x0 + 6, Bd.back + 4]], (x, y) => { const X = sx(x), Y = sy(y), sl = Math.floor((X - Bd.x0) / 1.8); return Y > 44 && Y < Bd.back + 1 && sl % 2 ? toneOf(PAL.wood, 0.15, x, y, three) : toneOf(PAL.wood, 0.55 - 0.1 * (X - Bd.x0) / 6, x, y, three); });
    B.rect(Bd.x0 + 3.5, 37, Bd.x0 + 6.5, Bd.back + 6, (x, y) => toneOf(PAL.wood, sx(x) < Bd.x0 + 4.6 ? 0.75 : 0.35, x, y, three));   // the back post
    B.ellipse(Bd.x0 + 5, 36, 2.1, 2.1, (x, y, u, v) => toneOf(PAL.woodL, 0.8 - 0.5 * (u + v), x, y, three));
    B.rect(Bd.x0 - 4, 40, Bd.x0 - 0.5, Bd.drape + 10, (x, y) => toneOf(PAL.wood, sx(x) < Bd.x0 - 2.8 ? 0.8 : 0.4, x, y, three));   // the front post
    B.ellipse(Bd.x0 - 2.25, 38.6, 2.5, 2.5, (x, y, u, v) => toneOf(PAL.woodL, 0.85 - 0.5 * (u + v), x, y, three));
    B.outlineNew(OUT);
    B.mark();
    B.poly([[Bd.x0 + 5, Bd.back], [Bd.x1 - 4, Bd.back], [Bd.x1 - 2, Bd.front], [Bd.x0 + 4, Bd.front]], (x, y) => toneOf(PAL.sheet, 0.75 - 0.2 * ((sy(y) - Bd.back) / 8), x, y, three));
    B.rect(Bd.x0 + 4, Bd.front, Bd.x1 - 2, Bd.drape, (x, y) => toneOf(PAL.sheet, 0.35, x, y, three));
    B.outlineNew(OUT);
    const Pw = L.pillow;
    B.mark();
    B.ellipse((Pw.x0 + Pw.x1) / 2, (Pw.y0 + Pw.y1) / 2, (Pw.x1 - Pw.x0) / 2, (Pw.y1 - Pw.y0) / 2, (x, y, u, v) => toneOf(PAL.pillow, 0.85 - 0.35 * v - 0.25 * u - (Math.hypot(u - 0.1, v + 0.1) < 0.45 ? 0.2 : 0), x, y, three));
    B.outlineNew(OUT);

    // ---- the foreground: the bed's front rail and legs, the footboard
    F.mark();
    F.rect(Bd.x0 - 2, Bd.drape, Bd.x1 + 2, Bd.drape + 3, (x, y) => toneOf(PAL.wood, sy(y) < Bd.drape + 1 ? 0.85 : 0.45, x, y, three));
    for (const lx of [Bd.x0 - 2, Bd.x1 - 2]) F.rect(lx, Bd.drape + 3, lx + 3.5, Bd.drape + 9, (x, y) => toneOf(PAL.wood, 0.35, x, y, three));
    F.outlineNew(OUT);
    // the footboard: a lower twin of the headboard, seen end-on (its far post by the wall, its near post toward us)
    const fbx = Bd.x1 - 3;
    F.mark();
    F.poly([[fbx + 1, 50.6], [fbx + 3, 50.2], [fbx + 5, 51.4], [fbx + 6.2, 52.6], [fbx + 6.2, Bd.front + 4], [fbx + 1, Bd.back + 2]], (x, y) => { const X = sx(x), Y = sy(y); return Y > 52.8 && Math.floor((X - fbx) / 1.3) % 2 ? toneOf(PAL.wood, 0.15, x, y, three) : toneOf(PAL.wood, 0.62 - 0.3 * (X - fbx) / 7, x, y, three); });
    F.rect(fbx - 0.6, 48.4, fbx + 1.4, Bd.back + 3, (x, y) => toneOf(PAL.wood, sx(x) < fbx + 0.3 ? 0.75 : 0.4, x, y, three));
    F.ellipse(fbx + 0.4, 47.6, 1.6, 1.6, (x, y, u, v) => toneOf(PAL.woodL, 0.8 - 0.5 * (u + v), x, y, three));
    F.rect(fbx + 5.6, 50.6, fbx + 8.4, Bd.drape + 8, (x, y) => toneOf(PAL.wood, sx(x) < fbx + 6.6 ? 0.8 : 0.4, x, y, three));
    F.ellipse(fbx + 7, 49.6, 2.1, 2.1, (x, y, u, v) => toneOf(PAL.woodL, 0.85 - 0.5 * (u + v), x, y, three));
    F.outlineNew(OUT);

    // ---- the chest at the end of the bed: a domed lid, iron bands, a brass lock; his club leaning on it
    {
      const C0 = L.chest, cx = (C0.x0 + C0.x1) / 2, hw = (C0.x1 - C0.x0) / 2;
      F.rect(C0.x0 - 1, C0.bot - 1, C0.x1 + 3, C0.bot + 1.5, (x, y) => (three && dith(x, y, 0.5) ? PAL.floor[3] : "#3a2a24"));   // (its shadow)
      F.mark();
      F.poly([[C0.x0 - 3, C0.top - 2], [C0.x0, C0.top], [C0.x0, C0.bot], [C0.x0 - 3, C0.bot - 2]], (x, y) => toneOf(PAL.woodR, 0.22, x, y, three));   // its left side
      F.poly([[C0.x0 - 3, C0.top - 2], [C0.x0 - 1.5, C0.lid + 0.5], [C0.x0 + 2, C0.lid + 1.5], [C0.x0, C0.top]], (x, y) => toneOf(PAL.woodR, 0.4, x, y, three));
      F.rect(C0.x0, C0.top, C0.x1, C0.bot, (x, y) => { const Y = sy(y), X = sx(x), pl = Math.floor((Y - C0.top) / 4.5), f = (Y - C0.top) - pl * 4.5; if (f < 0.7) return PAL.woodR[3]; return toneOf(PAL.woodR, 0.6 - 0.1 * (pl % 2) - 0.15 * clamp((X - C0.x0) / 30), x, y, three); });
      F.ellipse(cx, C0.top, hw, C0.top - C0.lid, (x, y, u, v) => (v > 0 ? null : Math.abs(v + 0.45) < 0.08 || Math.abs(v + 0.85) < 0.07 ? PAL.woodR[3] : toneOf(PAL.woodR, 0.85 - 0.3 * (v + 1) - 0.15 * u, x, y, three)));
      F.rect(C0.x0, C0.top - 0.7, C0.x1, C0.top + 1.2, (x, y) => toneOf(PAL.iron, sy(y) < C0.top ? 0.9 : 0.4, x, y, three));   // the lid's iron rim
      for (const bx of [C0.x0 + 4, C0.x1 - 6]) { F.rect(bx, C0.top, bx + 2, C0.bot, (x, y) => toneOf(PAL.iron, sx(x) < bx + 0.8 ? 0.85 : 0.4, x, y, three)); F.ellipse(bx + 1, C0.top, 1, C0.top - C0.lid, (x, y, u, v) => (v > 0 ? null : toneOf(PAL.iron, 0.7, x, y, three))); }
      F.outlineNew(OUT);
      F.mark(); F.rect(cx - 2.2, C0.top + 0.6, cx + 2.2, C0.top + 6, (x, y) => toneOf(PAL.brass, sx(x) < cx - 0.6 ? 0.95 : 0.5, x, y, three)); F.outlineNew(OUT);
      F.rect(cx - 0.5, C0.top + 2.4, cx + 0.5, C0.top + 4.4, OUT);
      for (const bx of [C0.x0 + 5, C0.x1 - 5]) for (const by of [C0.top + 3, C0.bot - 3]) F.dot(bx, by, PAL.iron[0]);   // (rivets)
      // the club: a knobbly wooden club, its handle on the floor, its head against the chest's corner
      F.mark();
      const cb = [C0.x1 + 6.5, C0.bot + 1.5], ct = [C0.x1 + 0.5, C0.lid + 2];
      F.poly([[cb[0] - 1, cb[1]], [cb[0] + 1.2, cb[1]], [lerp(cb[0], ct[0], 0.45) + 1.6, lerp(cb[1], ct[1], 0.45)], [ct[0] + 3, ct[1] + 1], [ct[0] + 1.6, ct[1] - 1.6], [ct[0] - 1.2, ct[1] - 0.6], [ct[0] - 1.6, ct[1] + 2.4], [lerp(cb[0], ct[0], 0.45) - 1.2, lerp(cb[1], ct[1], 0.45)]], (x, y) => { const X = sx(x), Y = sy(y), m = lerp(cb[0], ct[0], (cb[1] - Y) / (cb[1] - ct[1])); return toneOf(PAL.woodL, X < m ? 0.5 : 0.22, x, y, three); });   // (low-key: it stands in the chest's shadow)
      for (const [kx, ky] of [[ct[0] + 2.4, ct[1] + 2.6], [ct[0] - 0.6, ct[1] + 4.2], [ct[0] + 1.8, ct[1] + 5.6]]) F.ellipse(kx, ky, 1, 1, (x, y, u, v) => toneOf(PAL.woodL, 0.42 - 0.3 * (u + v), x, y, three));
      F.rect(cb[0] - 1.2, cb[1] - 6, cb[0] + 1.4, cb[1] - 4.4, (x, y) => toneOf(PAL.wood, 0.25, x, y, three));   // (a leather wrap on the handle)
      F.outlineNew(OUT);
    }

    // ---- the bedside table in the left foreground: the candle in its brass dish (its flame is drawn live), the sealed
    // letter beside it (the Emberheart Pendant, glowing, is drawn live in front of the letter)
    {
      const T0 = L.table;
      F.mark();
      for (const [lx, y1, a] of [[T0.x1 - 5, 92, 0.2], [T0.x0 + 2, 100, 0.4], [T0.x1 - 3.5, 100, 0.35]]) F.rect(lx, T0.apron, lx + 3, y1, (x, y) => toneOf(PAL.wood, a, x, y, three));
      F.poly([[T0.x0, T0.back], [T0.x1 - 1.5, T0.back], [T0.x1, T0.front], [T0.x0, T0.front]], (x, y) => toneOf(PAL.woodL, 0.9 - 0.2 * ((sy(y) - T0.back) / 4), x, y, three));
      F.rect(T0.x0, T0.front, T0.x1, T0.apron, (x, y) => toneOf(PAL.wood, sy(y) < T0.front + 1 ? 0.7 : 0.45, x, y, three));
      F.outlineNew(OUT);
      F.mark(); F.rect(T0.x0 + 5, T0.front + 1.6, T0.x1 - 5, T0.apron - 1.2, (x, y) => toneOf(PAL.wood, 0.25, x, y, three)); F.outlineNew(OUT);
      F.ellipse((T0.x0 + T0.x1) / 2 + 1.5, (T0.front + T0.apron) / 2 + 0.2, 0.9, 0.9, PAL.brass[1]);
      // the letter: folded parchment, its purple wax seal
      F.mark();
      // (stood up against the pendant's stand, its face to us: the folds, a line of his name in ink, the seal)
      const lx0 = L.letter.x - 0.6;
      F.poly([[lx0 + 0.4, 60.6], [lx0 + 7.4, 60], [lx0 + 7.8, 67.6], [lx0, 67.8]], (x, y) => { const X = sx(x), Y = sy(y); if (Math.abs(Y - 62.6 - (X - lx0) * -0.06) < 0.35) return PAL.paper[3]; return toneOf(PAL.paper, 0.95 - 0.25 * clamp((X - lx0) / 8) - (Y > 62.6 ? 0.15 : 0), x, y, three); });
      F.outlineNew(OUT);
      F.line(lx0 + 1.6, 65.8, lx0 + 3.6, 65.6, "#5a4a6a"); F.line(lx0 + 4.4, 65.6, lx0 + 6, 65.4, "#5a4a6a");
      F.mark(); F.ellipse(lx0 + 3.9, 62.9, 1.6, 1.35, (x, y, u, v) => (u + v < -0.4 ? PAL.wax[0] : Math.hypot(u, v) < 0.5 ? PAL.wax[2] : PAL.wax[1])); F.outlineNew(OUT);
      // the pendant's little stand (a carved post on a block: the pendant itself is drawn live, it glows)
      F.mark(); F.rect(L.pendant.x - 0.6, 57.6, L.pendant.x + 0.8, 67.4, (x, y) => toneOf(PAL.wood, 0.3, x, y, three)); F.rect(L.pendant.x - 3, 57, L.pendant.x + 3.2, 58.2, (x, y) => toneOf(PAL.wood, 0.45, x, y, three));
      F.poly([[L.pendant.x - 3.2, 67.2], [L.pendant.x + 3, 67.2], [L.pendant.x + 3.6, 69], [L.pendant.x - 3.4, 69]], (x, y) => toneOf(PAL.wood, sy(y) < 67.8 ? 0.7 : 0.35, x, y, three)); F.outlineNew(OUT);
      // the candle in its brass dish (a ring handle), wax run down its side
      const cx = L.candle.x;
      F.mark();
      F.ellipse(cx, 67.6, 4.4, 1.5, (x, y, u, v) => toneOf(PAL.brass, v < 0 ? 0.95 : 0.5, x, y, three));
      F.ellipse(cx - 4.6, 67, 1.3, 1.1, (x, y, u, v) => (Math.hypot(u, v) < 0.5 ? null : PAL.brass[2]));
      F.outlineNew(OUT);
      F.mark();
      F.rect(cx - 1.5, 58.4, cx + 1.5, 67.4, (x, y) => { const X = sx(x); return X < cx - 0.5 ? "#fffaf0" : X > cx + 0.7 ? "#d8ccb0" : "#f2ead6"; });
      F.poly([[cx - 1.5, 58.4], [cx - 0.4, 58], [cx + 1.5, 58.6], [cx + 1.5, 61], [cx + 1.1, 61.6], [cx + 1.1, 60]], "#f8f2e4");
      F.rect(cx - 2, 59.6, cx - 1.5, 62.4, "#f2ead6");   // (a drip)
      F.outlineNew(OUT);
      F.rect(cx - 0.35, 56.8, cx + 0.45, 58.2, "#3a3038");   // (the wick)
    }
    // the hilt of Dawnbringer peeking out from under the pillow: leather grip, gold sun crossguard, the amber pommel gem
    const Hb = makeBuf(Math.ceil(16 * k) + 2, Math.ceil(10 * k) + 2, k);
    Hb.mark();
    Hb.line(2, 7, 9, 4, "#8a5a30"); Hb.line(2, 8, 9, 5, "#5e3a20"); Hb.line(3, 8, 9, 6, "#5e3a20");
    Hb.rect(9, 1.5, 11.4, 9, (x, y) => (y % 2 ? "#f2c14a" : "#fff0a8")); Hb.rect(11.2, 3.5, 13, 6.5, "#cdd6e8");
    Hb.ellipse(1.6, 7.6, 1.6, 1.5, (x, y, u, v) => (u + v < -0.3 ? "#ffe08a" : "#ff9a3c"));
    Hb.outlineNew(OUT);
    return { bg: B.toCanvas(), fg: F.toCanvas(), hilt: Hb.toCanvas() };
  }

  // ---- the night outside the window, painted once per look (a quiet sky and the same sky lit by lightning)
  function buildSky(look, lit) {
    const { k } = look, G = L.glass, x0 = Math.floor((G.x0 - 1) * k), y0 = Math.floor((G.y0 - 1) * k), w = Math.ceil((G.x1 - G.x0 + 2) * k), h = Math.ceil((G.y1 - G.y0 + 2) * k);
    const cv = document.createElement("canvas"); cv.width = w + Math.ceil(60 * k); cv.height = h;
    const g = cv.getContext("2d");
    const grd = g.createLinearGradient(0, 0, 0, h);
    if (lit) { grd.addColorStop(0, "#c8ccff"); grd.addColorStop(1, "#6a70b0"); } else { grd.addColorStop(0, "#121630"); grd.addColorStop(0.6, "#22264a"); grd.addColorStop(1, "#363c6c"); }   // (lighter low down: the tree stands out against it)
    g.fillStyle = grd; g.fillRect(0, 0, cv.width, h);
    // clouds: soft lumps in rows (crisp pixel discs)
    for (let i = 0; i < 22; i++) {
      const cx = hash(i * 3.1) * cv.width, cy = (0.1 + hash(i * 5.7) * 0.55) * h, r = (2.5 + hash(i * 9.2) * 4) * k;
      g.fillStyle = lit ? ["#9aa0e0", "#b4b8f0", "#8288cc"][i % 3] : ["#1e2244", "#282c52", "#1a1e3c"][i % 3];
      for (let yy = -r; yy <= r; yy++) { const ww = Math.round(Math.sqrt(r * r - yy * yy) * 1.6); g.fillRect(Math.round(cx - ww), Math.round(cy + yy * 0.6), ww * 2, 1); }
    }
    // far hills
    g.fillStyle = lit ? "#4a5088" : "#0e1022";
    for (let x = 0; x < cv.width; x++) { const hh = (4 + 1.6 * Math.sin(x * 0.15 / k) + 1.2 * Math.sin(x * 0.41 / k + 1)) * k; g.fillRect(x, Math.round(h - hh), 1, Math.ceil(hh)); }
    return { c: cv, x0, y0, w, h };
  }

  // ================================================================================================ the scene
  function create(game) {
    const overlay = game.overlay, stageEl = overlay?.parentElement ?? null;
    const cs = { playing: false, id: null, t: 0, replay: false };
    const LRU = root.Pip?.LRU;
    const rigFrames = LRU ? new LRU("cutscene.rig", 900) : new Map();
    const peekFrame = (key) => (rigFrames.peek ? rigFrames.peek(key) : rigFrames.get(key));
    let cv = null, ctx = null;
    const looks = {};   // per look: { room, sky, skyLit, scene canvas, light canvas, quilt pattern }

    function lookData(id) {
      if (looks[id]) return looks[id];
      const look = LOOKS[id], d = { look };
      d.room = buildRoom(look); d.sky = buildSky(look, false); d.skyLit = buildSky(look, true);
      d.scene = document.createElement("canvas"); d.scene.width = look.W; d.scene.height = look.H; d.sx = d.scene.getContext("2d"); d.sx.imageSmoothingEnabled = false;
      d.light = document.createElement("canvas"); d.light.width = look.W; d.light.height = look.H; d.lx = d.light.getContext("2d");
      d.front = document.createElement("canvas"); d.front.width = look.W; d.front.height = look.H; d.fx = d.front.getContext("2d"); d.fx.imageSmoothingEnabled = false;
      d.catM = document.createElement("canvas"); d.catM.width = look.W; d.catM.height = look.H; d.cmx = d.catM.getContext("2d");
      d.frontM = document.createElement("canvas"); d.frontM.width = look.W; d.frontM.height = look.H; d.fmx = d.frontM.getContext("2d");
      // the quilt's patchwork (a tile): patches of six colours, each with its own shade and a stitch line
      const ps = Math.max(3, Math.round(6 * look.k)), tile = document.createElement("canvas"); tile.width = ps * 6; tile.height = ps * 4; const tg = tile.getContext("2d");
      const QC = look.three ? [["#d46a64", "#a84a4a"], ["#f0c878", "#c89a50"], ["#7a9ad8", "#5470b0"], ["#88b870", "#5e8c4e"], ["#e09a58", "#b0703a"], ["#a87ac0", "#7e5698"]] : [["#c25a5a", "#9a4040"], ["#e8c070", "#b8904a"], ["#6a8ac8", "#4a64a0"], ["#7aa860", "#567e44"], ["#d88a4a", "#a8662e"], ["#9a6ab0", "#724a88"]];
      for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
        const q = QC[(i + j * 2) % 6]; tg.fillStyle = q[0]; tg.fillRect(i * ps, j * ps, ps, ps);
        tg.fillStyle = q[1]; tg.fillRect(i * ps, j * ps + ps - 1, ps, 1); tg.fillRect(i * ps + ps - 1, j * ps, 1, ps);
        if (look.three) { tg.fillStyle = "#fff4dc"; for (let s = 1; s < ps - 1; s += 2) tg.fillRect(i * ps + s, j * ps + 1, 1, 1); }
      }
      d.quilt = d.sx.createPattern(tile, "repeat");
      // the light (cutscene-light.js): its maps painted once; the front layer drawn in four pieces so each one's
      // shadows and rims know what's in front of it (Pip · the quilt, the hilt and his arm · Patches · the rest)
      d.geo = { L, RM, SW, SH };
      try { d.lm = V.CutsceneLight ? V.CutsceneLight.build(look, d.geo) : null; } catch (e) { console.warn("cutscene: the light maps", e); d.lm = null; }
      if (d.lm) {
        const mkc = () => { const c = document.createElement("canvas"); c.width = look.W; c.height = look.H; const x = c.getContext("2d"); x.imageSmoothingEnabled = false; return { c, x }; };
        d.ly = [mkc(), mkc(), mkc(), mkc()]; d.vis = [mkc(), mkc(), mkc()];
      }
      return (looks[id] = d);
    }

    // ---- the rig frames (3D): drawn by a worker, in time order, ahead of the clock. A frame that isn't back yet: the
    // nearest pose already drawn stands in; if there's none near (a slow machine, a worker that failed to start or
    // keeps failing), it's drawn right here, on the spot: Pip and Patches are never missing from the bed.
    let worker = null, busy = false, busyAt = 0, wErrors = 0, wReady = false; const queue = [], pend = new Set(), last = {};
    const tickKeys = { pip: [], cat: [] };   // (the pose key at each 1/12 s tick of the scene: the stand-ins are looked up by time)
    function startWorker() {
      if (worker || !root.Worker || !V.base3d || cs.noWorker) return;
      try { worker = new Worker(V.base3d + "art3d/rig-worker.js"); } catch (e) { console.warn("cutscene: no worker, drawing the poses here", e); worker = null; cs.noWorker = true; return; }
      wReady = false;
      worker.onmessage = (e) => {
        const d = e.data ?? {};
        if (d.fatal) { console.warn("cutscene: the pose worker failed, drawing the poses here:", d.fatal); try { V.Crash?.record?.({ message: "cutscene rig worker: " + String(d.fatal).slice(0, 300), stack: "" }, "worker"); } catch { /* */ } dropWorker(); return; }   // (art3d/rig-worker.js: a script that would not load)
        busy = false; wReady = true; pend.delete(d.key);
        if (d.error) { if (++wErrors === 1 || wErrors === 6) console.warn("cutscene: the worker couldn't draw a pose:", d.error); if (wErrors > 5) dropWorker(); }
        else if (root.Pip?.Rig) rigFrames.set(d.key, { c: root.Pip.Rig.toCanvas({ w: d.w, h: d.h, px: new Uint32Array(d.px) }), ax: d.ax, ay: d.ay, anchors: d.anchors });
        pump();
      };
      worker.onerror = (e) => { e?.preventDefault?.(); console.warn("cutscene: the pose worker failed, drawing the poses here", e?.message ?? ""); try { V.Crash?.record?.({ message: "cutscene rig worker: " + String(e?.message ?? "failed").slice(0, 300), stack: "" }, "worker"); } catch { /* */ } dropWorker(); };
    }
    function dropWorker() { if (worker) { try { worker.terminate(); } catch { /* */ } } worker = null; busy = false; queue.length = 0; pend.clear(); cs.noWorker = true; }
    function pump() { if (!worker || busy) return; while (queue.length) { const j = queue.shift(); if (rigFrames.has(j.key)) { pend.delete(j.key); continue; } busy = true; busyAt = performance.now(); worker.postMessage(j); return; } }
    const keyOf = (who, pose, dir) => who + "|" + dir + "|" + JSON.stringify(pose);
    function want(job, urgent) { if (rigFrames.has(job.key)) return; if (pend.has(job.key)) { if (urgent) { const i = queue.findIndex((j) => j.key === job.key); if (i > 0) { queue.splice(i, 1); queue.unshift(job); } } return; } pend.add(job.key); if (urgent) queue.unshift(job); else queue.push(job); pump(); }
    function drawHere(key, pose, dir, outfit) {
      const R = root.Pip?.Rig; if (!R) return null;
      const r = R.render(pose, { dir, outfit }), fr = { c: R.toCanvas(r), ax: r.ax, ay: r.ay, anchors: r.anchors };
      rigFrames.set(key, fr); return fr;
    }
    function nearest(who, t) {
      const arr = tickKeys[who], i = Math.round(t * 12);
      for (let d = 1; d <= 12; d++) for (const j of [i - d, i + d]) { const key = arr[j]; if (!key) continue; const f = peekFrame(key); if (f) return f; }
      return null;
    }
    function rigFrame(who, pose, dir, outfit, t) {
      const key = keyOf(who, pose, dir);
      let fr = rigFrames.get(key);
      if (fr) { last[who] = { fr, t }; return fr; }
      // (a worker stuck on one pose for over 2 s is given up on)
      if (worker && busy && performance.now() - busyAt > (wReady ? 4000 : 9000)) { console.warn("cutscene: the pose worker stalled, drawing the poses here"); dropWorker(); }
      if (worker) want({ key, pose, dir, outfit }, true);
      const near = nearest(who, t);
      if (near && worker) return near;
      const l = last[who];
      if (worker && l && Math.abs(l.t - t) < 0.35) return l.fr;
      // nothing close: draw it now (at most once per character per frame)
      if (!rigFrame.drew[who]) { rigFrame.drew[who] = true; try { fr = drawHere(key, pose, dir, outfit); } catch (e) { console.warn("cutscene: a pose failed", e); fr = null; } if (fr) { last[who] = { fr, t }; return fr; } }
      return near ?? l?.fr ?? null;
    }
    rigFrame.drew = {};
    // every pose of the scene, in order, so the worker draws them before they're needed
    function prefetch(from = 0) {
      const seen = new Set();
      for (let i = 0; i * (1 / 12) < DUR; i++) {
        const t = i / 12, S = stateAt(t + 0.001), pp = pipPose(S), cp = catPose(S);
        for (const [who, pose, dir, outfit] of [["pip", pp, "S", "peasant"], ["cat", cp.pose, cp.dir, "patches"]]) {
          const key = keyOf(who, pose, dir); tickKeys[who][i] = key;
          if (!worker || t < from || seen.has(key)) continue; seen.add(key); want({ key, pose, dir, outfit }, false);
        }
      }
    }

    // ---- the cutscene's own layer over the stage
    function ensureCanvas() {
      if (cv) return;
      cv = document.createElement("canvas"); cv.className = "cutscene-layer";
      cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:12;display:none;image-rendering:pixelated;cursor:pointer;pointer-events:auto;background:#000";
      cv.setAttribute("aria-label", "Cutscene (Esc or click to skip)");
      cv.addEventListener("pointerdown", (e) => { if (!cs.playing) return; e.preventDefault(); e.stopPropagation(); skip(); });
      (overlay ?? stageEl)?.appendChild(cv);
      ctx = cv.getContext("2d");
    }
    function fit() {
      // (the stage's size; a window too small to measure, or hidden for a moment, still gets a real picture)
      const r = cv.getBoundingClientRect(), p = (overlay ?? stageEl)?.getBoundingClientRect?.(), dpr = Math.min(2, root.devicePixelRatio || 1);
      const bw = r.width > 2 ? r.width : p?.width > 2 ? p.width : 640, bh = r.height > 2 ? r.height : p?.height > 2 ? p.height : 360;
      const w = Math.max(160, Math.round(bw * dpr)), h = Math.max(90, Math.round(bh * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      ctx.imageSmoothingEnabled = false;
    }

    // ---- one frame of the scene, in one look, into its low-res canvas
    function paint(id, S) {
      const d = lookData(id), { look } = d, k = look.k, three = look.three, OUT = look.OUT, W = look.W, H = look.H;
      let g = d.sx;
      const X = (v) => Math.round(v * k);
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
      // the night outside: sky and clouds drifting, lit by the lightning; the bolt; the eyes and the grin; the rain
      const sky = d.sky, drift = Math.floor((S.t * 2.4 * k) % Math.ceil(60 * k));
      g.drawImage(sky.c, drift, 0, sky.w, sky.h, sky.x0, sky.y0, sky.w, sky.h);
      const litA = clamp(S.flash * 1.1 + S.far * 0.8);
      if (litA > 0.01) { g.globalAlpha = litA; g.drawImage(d.skyLit.c, drift, 0, sky.w, sky.h, sky.x0, sky.y0, sky.w, sky.h); g.globalAlpha = 1; }
      const bolt = (pts, c) => { g.fillStyle = c; for (let i = 0; i + 1 < pts.length; i++) { const a = glassAt(pts[i][0], pts[i][1]), b = glassAt(pts[i + 1][0], pts[i + 1][1]); const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * k * 1.5); for (let j = 0; j <= n; j++) { const q = j / n; g.fillRect(X(lerp(a.x, b.x, q)), X(lerp(a.y, b.y, q)), 1, 1); } } };
      if (S.bolt >= 0) bolt(S.bolt === 0 ? [[0.2, -0.05], [0.28, 0.2], [0.18, 0.36], [0.3, 0.58], [0.22, 0.7], [0.32, 0.95]] : [[0.66, -0.05], [0.58, 0.22], [0.7, 0.38], [0.6, 0.62], [0.68, 0.8]], "#fffef0");
      if (S.farBolt >= 0) bolt([[0.86, 0.1], [0.9, 0.3], [0.84, 0.42], [0.9, 0.6]], "rgba(235,238,255,0.8)");
      tree(g, k, S, litA, three);
      if (S.glow > 0.01) drawFace(g, k, S.glow, three);
      // rain: slanting hard in the wind outside, drops running down the glass
      g.fillStyle = litA > 0.2 ? "rgba(230,236,255,0.8)" : "rgba(150,170,220,0.5)";
      const slant = 0.5 + 0.35 * S.wind;
      for (let i = 0; i < 36; i++) { const u = hash(i * 1.7) * 1.4 - 0.1, v = ((S.t * (2.2 + hash(i) * 0.9)) + hash(i * 4.3)) % 1, a = glassAt(u, v), n = three ? 3 : 2; for (let j = 0; j < n; j++) g.fillRect(X(a.x - (v * 6 + j) * slant * 0.5), X(a.y) + j, 1, 1); }
      g.fillStyle = "rgba(190,210,250,0.6)";
      for (let i = 0; i < 8; i++) { const u = hash(i * 7.9 + 2), sp = 0.05 + hash(i * 3.3) * 0.12, v = ((S.t * sp) + hash(i * 1.1)) % 1, a = glassAt(u, v); g.fillRect(X(a.x), X(a.y), 1, 1); g.fillRect(X(a.x), X(a.y) - 1, 1, 1); }
      // the room (glass left open)
      g.drawImage(d.room.bg, 0, 0);
      // ---- Pip (behind the quilt), the quilt over him, Patches, his arm round her, the foreground: on their own layer
      // (lit like the room; it can be in front of the window). Each piece on its own: one that fails never takes the
      // others with it.
      // (with the light model: in four pieces, Lg[0..3]; composed into d.fx after)
      const sceneG = g, LT = d.lm ? V.CutsceneLight : null, Lg = LT ? d.ly.map((o) => o.x) : [d.fx, d.fx, d.fx, d.fx];
      for (const x of new Set(Lg)) x.clearRect(0, 0, W, H);
      g = Lg[0];
      const P = S.pip;
      try {
        if (id === "3d") {
          const pose = pipPose(S), fr = rigFrame("pip", pose, "S", "peasant", S.t);
          if (fr) { const yy = 58 - pose.rotY * 0.9613; g.drawImage(fr.c, Math.round(L.pv.x - fr.ax + PIP_DX), Math.round(L.pv.y - yy)); }
        } else {
          const o = pip2d(S), fr = root.Art2D.bedPip(o);
          const up = P.side > 0 ? lerp(0, 10, P.side) : lerp(6.5, 0, clamp(P.lift)); g.drawImage(fr.c, X(L.pv.x) - fr.px, X(L.pv.y - up) - fr.py);
        }
      } catch (e) { if (!cs.warned) { cs.warned = true; console.warn("cutscene: Pip's drawing failed", e); } }
      g = Lg[1];
      drawQuilt(g, d, S, k, three, OUT);
      g.drawImage(d.room.hilt, X(L.hilt.x), X(L.hilt.y));
      const cx = S.cat.x, cy = L.cat.y; d.catAt = null;
      // his arm round Patches: asleep on his back (over her, curled up against him), and later cuddling her on his side
      // (his hand rests on her back, behind her head, so her face shows; on his side he reaches out to her where she's
      // crouching and draws her back against him, his hand on her all the way)
      const curled = S.cat.mode === "curl", arm = P.armOver > 0 ? { sh: { x: L.pv.x - 9, y: L.pv.y - 3 }, h: { x: cx + 1, y: cy - 4.5 }, k: 1 } : P.hug > 0.12 && P.side > 0.95 ? { sh: { x: L.pv.x - 8, y: L.pv.y - 6 }, k: P.hug } : null;
      if (arm && !arm.h) { const kk = E.io(clamp((arm.k - 0.12) / 0.88)); arm.h = { x: lerp(arm.sh.x + 4, cx + 1, kk), y: lerp(arm.sh.y + 3, curled ? cy - 4.5 : L.pv.y + 1, arm.k) }; }
      // (round her curled up, his arm goes behind her, the hand on the top of her back: her shape stays whole)
      if (arm) drawArm(g, k, three, OUT, arm, 0);
      if (arm && curled) drawArm(g, k, three, OUT, arm, 1);
      g = Lg[2];
      try {
        if (id === "3d") {
          const cp = catPose(S), fr = rigFrame("cat", cp.pose, cp.dir, "patches", S.t);
          if (fr) { g.drawImage(fr.c, Math.round(cx - fr.ax), Math.round(cy - fr.ay)); d.catAt = { c: fr.c, x: Math.round(cx - fr.ax), y: Math.round(cy - fr.ay) }; }
        } else {
          const fr = root.OldCat.bed(cat2d(S));
          g.drawImage(fr.c, X(cx) - fr.ax, X(cy) - fr.ay); d.catAt = { c: fr.c, x: X(cx) - fr.ax, y: X(cy) - fr.ay };
        }
      } catch (e) { if (!cs.warnedCat) { cs.warnedCat = true; console.warn("cutscene: Patches' drawing failed", e); } }
      g = Lg[3];
      if (arm && !curled) drawArm(g, k, three, OUT, arm, 1);
      g.drawImage(d.room.fg, 0, 0);
      // what shows of each piece (what's in front of it taken out): their shadows and rims are worked out from these
      let chars = null, rimLayers = null;
      if (LT) {
        const fx = d.fx; fx.clearRect(0, 0, W, H); for (const o of d.ly) fx.drawImage(o.c, 0, 0);
        d.vis.forEach((v, i) => { v.x.globalCompositeOperation = "source-over"; v.x.clearRect(0, 0, W, H); v.x.drawImage(d.ly[i].c, 0, 0); v.x.globalCompositeOperation = "destination-out"; for (let j = i + 1; j < 4; j++) v.x.drawImage(d.ly[j].c, 0, 0); v.x.globalCompositeOperation = "source-over"; });
        const pipAt = { x: L.head.x + 6 * clamp(P.lift), y: L.head.y - 9 * clamp(P.lift) - 1 }, catAt = { x: S.cat.x, y: L.cat.y - 3 };
        chars = [{ c: d.vis[0].c, at: pipAt, contact: true }, { c: d.vis[2].c, at: catAt, contact: true }];
        rimLayers = [{ c: d.ly[0].c, at: pipAt, over: [d.ly[1].c, d.ly[2].c, d.ly[3].c] }, { c: d.ly[1].c, at: { x: L.pv.x, y: L.pv.y - 6 }, over: [d.ly[2].c, d.ly[3].c] }, { c: d.ly[2].c, at: catAt, over: [d.ly[3].c] }];
      }
      // ---- the light: night, the candle (until it dies), the pendant's ember, the moonlight and the lightning. The
      // front layer is lit (its empty pixels kept empty), then the room under it with the glass left as it is.
      if (LT) LT.light(d, S, chars); else lightPass(d, S);
      const fm = d.fmx; fm.globalCompositeOperation = "source-over"; fm.clearRect(0, 0, W, H); fm.drawImage(d.front, 0, 0);
      fm.globalCompositeOperation = "multiply"; fm.drawImage(d.light, 0, 0);
      fm.globalCompositeOperation = "destination-in"; fm.drawImage(d.front, 0, 0); fm.globalCompositeOperation = "source-over";
      glassWhite(d);
      g = sceneG;
      g.globalCompositeOperation = "multiply"; g.drawImage(d.light, 0, 0); g.globalCompositeOperation = "source-over";
      g.drawImage(d.frontM, 0, 0);
      if (LT) LT.rims(d, S, g, rimLayers);
      // things that glow: the flame (and the ember on the wick after it), the pendant; the smoke; the lightning's glare
      flame(g, k, L.candle.x, L.candle.y, S.candle, S.lean, S.t, three);
      if (S.ember > 0.02) { g.globalAlpha = clamp(S.ember); g.fillStyle = "#ff7a3a"; g.fillRect(X(L.candle.x), X(L.candle.y + 0.2), 1, 1); if (three) { g.fillStyle = "#ffd080"; g.fillRect(X(L.candle.x), X(L.candle.y - 0.6), 1, 1); } g.globalAlpha = 1; }
      smoke(g, k, L.candle.x, L.candle.y - 0.5, S.candleOut, S, three);
      pendant(g, k, S, three, OUT);
      if (S.flash > 0.02) { g.globalCompositeOperation = "lighter"; g.fillStyle = `rgba(200,210,255,${(S.flash * (LT ? 0.12 : 0.28)).toFixed(3)})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over"; }
      // ---- z z z, the sweat drop
      if (S.zzz > 0) zzz(g, k, S, OUT);
      if (P.sweat >= 0) sweat(g, k, S, OUT);
      return d;
    }

    // the tree out there, bending hard in the gale (a dark shape; lit up by the lightning)
    function tree(g, k, S, litA, three) {
      const base = glassAt(0.8, 1.1), top = 0.12, bend = S.wind * 5 + Math.sin(S.t * 6.3) * 0.6;
      const col = litA > 0.25 ? (three ? "#3c3a66" : "#40406a") : (three ? "#0b0c1c" : "#0d0e1e"), col2 = litA > 0.25 ? "#4e4c80" : "#151832";
      const H = (base.y - glassAt(0.8, top).y);
      const at = (q) => ({ x: base.x - bend * q * q, y: base.y - H * q });
      g.fillStyle = col;
      for (let j = 0; j <= 24; j++) { const q = j / 24, p = at(q), w = Math.max(1, Math.round((1.8 - q * 1.1) * k)); g.fillRect(Math.round(p.x * k) - (w >> 1), Math.round(p.y * k), w, Math.max(1, Math.round(H * k / 24) + 1)); }
      // its crown: lumps streaming off downwind, tossing in the gusts
      for (let i = 0; i < 7; i++) {
        const q = 0.6 + (i % 3) * 0.15, p = at(q), ox = -bend * 0.35 - i * 1.2 * (0.6 + S.wind * 0.6) + Math.sin(S.t * 9 + i) * 0.6, oy = -2 + (i % 2) * 3 - (i > 4 ? 2 : 0), r = (3.2 - (i % 3) * 0.5) * k;
        g.fillStyle = i % 2 ? col : col2;
        const cx = (p.x + ox) * k, cy = (p.y + oy) * k;
        for (let yy = Math.floor(-r); yy <= Math.ceil(r); yy++) { const ww = Math.floor(Math.sqrt(Math.max(0, r * r - yy * yy)) * 1.25); g.fillRect(Math.round(cx) - ww, Math.round(cy) + yy, ww * 2 + 1, 1); }
      }
      // a few leaves torn off and flying
      g.fillStyle = col2; for (let i = 0; i < 4; i++) { const ph = (S.t * 0.9 + hash(i * 3.3)) % 1, p = glassAt(0.85 - ph * 0.9, 0.2 + hash(i) * 0.4 + Math.sin(ph * 9 + i) * 0.05); g.fillRect(Math.round(p.x * k), Math.round(p.y * k), 1, 1); }
    }
    // the face in the storm clouds, made of the lightning's light: no colours, no pupils, nothing cartoon. Two narrow
    // slanted eye-slits (empty, glowing white, their inner ends dipping down toward each other), a wide jagged grin (a
    // crescent of light with teeth cut out of it, zigzag like the bolt), and a faint blue-white halo round it all.
    // Worked out pixel by pixel from shapes in the glass (world units), so it reads the same in both styles at any scale.
    function drawFace(g, k, a, three) {
      const gx0 = L.glass.x0, gy0 = L.glass.y0, GW = L.glass.x1 - gx0, GH = L.glass.y1 - gy0, cx = GW / 2;
      // the halo: very faint, cool, behind the face
      g.globalCompositeOperation = "lighter";
      const hx = (gx0 + cx) * k, hy = (gy0 + GH * 0.45) * k, R = GW * 0.55 * k, gr = g.createRadialGradient(hx, hy, 0, hx, hy, R);
      gr.addColorStop(0, `rgba(150,180,255,${(0.26 * a).toFixed(3)})`); gr.addColorStop(0.6, `rgba(110,140,230,${(0.1 * a).toFixed(3)})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(hx - R, hy - R, R * 2, R * 2);
      g.globalCompositeOperation = "source-over";
      // how bright the light is at a point of the glass (x across, y down, world units from its top-left): 0 (none) .. 1
      const eye = (x, y, side) => {
        // along the slit from its outer end (s -1) to its inner end (s 1), slanting down toward the middle; t across it, down +
        const ex = cx + side * GW * 0.215, ey = GH * 0.25, ax = -side, ay = 0.42, n = Math.hypot(ax, ay), ux = ax / n, uy = ay / n;
        const dx = x - ex, dy = y - ey, s = (dx * ux + dy * uy) / (GW * 0.15), t = ux > 0 ? -dx * uy + dy * ux : dx * uy - dy * ux;   // (t: across, always down +)
        if (s < -1 || s > 1) return 0;
        const lo = 1.6 * Math.sqrt(1 - s * s) * (0.8 - 0.3 * s), up = -0.3 - 0.2 * (1 - s * s);   // a flat, hooded top, a curved lower lid
        if (t < up || t > lo) return 0;
        const mid = (t - up) / (lo - up + 1e-6); return 0.75 + 0.25 * (1 - Math.abs(mid - 0.45) * 2) * Math.sqrt(1 - s * s);
      };
      const grin = (x, y) => {
        const q = (x - cx) / (GW * 0.39); if (q < -1 || q > 1) return 0;
        const w = 1 - q * q, top = GH * 0.56 + GH * 0.06 * w - GH * 0.05 * q * q * q * q, bot = top + GH * (0.07 + 0.2 * w);
        if (y < top || y > bot) return 0;
        // the teeth, cut out of the light: sharp triangles down from the top and up from the bottom, offset half a tooth
        const h = bot - top, P = GW * 0.09, f1 = (((x - cx) / P) % 1 + 1) % 1, f2 = (f1 + 0.5) % 1;
        if (Math.abs(q) < 0.9) { if (y - top < h * 0.42 * (1 - Math.abs(f1 - 0.5) * 2)) return 0; if (bot - y < h * 0.34 * (1 - Math.abs(f2 - 0.5) * 2)) return 0; }
        return 0.7 + 0.3 * w;
      };
      const x0 = Math.floor(gx0 * k), x1 = Math.ceil((gx0 + GW) * k), y0 = Math.floor(gy0 * k), y1 = Math.ceil((gy0 + GH) * k), al = clamp(a);
      // (first where the light is, then: the clouds right round it a little darker, so it reads against them; then the light)
      const cw = x1 - x0, chh = y1 - y0, V = new Float32Array(cw * chh);
      for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) { const x = (px + 0.5) / k - gx0, y = (py + 0.5) / k - gy0; V[(py - y0) * cw + px - x0] = Math.max(eye(x, y, -1), eye(x, y, 1), grin(x, y)); }
      g.fillStyle = `rgba(8,10,34,${(0.55 * al).toFixed(3)})`;
      for (let j = 0; j < chh; j++) for (let i = 0; i < cw; i++) { if (V[j * cw + i] > 0) continue; let near = false; for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const ii = i + dx, jj = j + dy; if (ii >= 0 && jj >= 0 && ii < cw && jj < chh && V[jj * cw + ii] > 0) { near = true; break; } } if (near) g.fillRect(x0 + i, y0 + j, 1, 1); }
      for (let py = y0; py < y1; py++) for (let px = x0; px < x1; px++) {
        const v = V[(py - y0) * cw + px - x0]; if (v <= 0) continue;
        g.fillStyle = v > 0.9 ? `rgba(255,255,255,${al.toFixed(3)})` : v > 0.78 ? `rgba(236,244,255,${al.toFixed(3)})` : `rgba(196,216,255,${(al * 0.95).toFixed(3)})`;
        g.fillRect(px, py, 1, 1);
      }
    }

    // the patchwork quilt: its top follows his body (lying, sitting up, curled on his side), a turned-down sheet edge,
    // creases that move with him, the drape down the front of the bed with a wavy hem (the heights: from his pelvis)
    const QX = Array.from({ length: 21 }, (_, i) => L.pv.x - 36 + i * 4);
    const Q_LIE = [1, 1, 1, 1, 1, 1, 1, -4.5, -8, -9.5, -9.5, -9, -8.5, -8, -8.5, -9.5, -9, -7.5, -7, -6.5, -6];
    const Q_SIT = [1, 1, 1, 1, 1, 1, 1, 1, -2, -4, -4.5, -5, -6, -7, -7.5, -7, -6.5, -6, -6, -6, -5.5];
    const Q_SIDE = [1, 1, 1, 1, 1, 1, 1, -2, -6, -7.5, -8, -7.5, -7, -7.5, -7, -6.5, -6, -6, -6, -6, -5.5];
    function quiltTop(S) {
      const P = S.pip, out = new Array(QX.length);
      for (let i = 0; i < QX.length; i++) {
        let y = L.pv.y + (P.side > 0 ? lerp(Q_SIT[i], Q_SIDE[i], P.side) : lerp(Q_LIE[i], Q_SIT[i], clamp(P.lift)));
        const rx = QX[i] - L.pv.x, chest = P.side > 0.5 ? (rx >= -16 && rx <= 8) : (rx >= -12 && rx <= 8);
        if (chest && (S.tc < 9.95 || P.side > 0.9) && y < L.pv.y) y -= P.breath * 1.2;
        out[i] = y;
      }
      return out;
    }
    function drawQuilt(g, d, S, k, three, OUT) {
      const top = quiltTop(S), qx0 = QX[0], qx1 = QX[QX.length - 1], x0 = Math.round(qx0 * k), x1 = Math.round(qx1 * k);
      const at = (Xp) => { const xs = Xp / k; let i = Math.floor((xs - qx0) / 4); i = Math.max(0, Math.min(QX.length - 2, i)); const u = (xs - QX[i]) / 4; return lerp(top[i], top[i + 1], clamp(u)); };
      const hem = (Xp) => L.bed.drape + 0.6 * Math.sin(Xp / k * 0.55) + (three ? 0.4 * Math.sin(Xp / k * 1.7) : 0);
      const front = Math.round(L.bed.front * k);
      g.fillStyle = d.quilt;
      const tops = [];
      for (let Xp = x0; Xp < x1; Xp++) { const ty = Math.round(at(Xp) * k), by = Math.round(hem(Xp) * k); tops.push(ty); g.fillRect(Xp, Math.min(ty, front), 1, by - Math.min(ty, front)); }
      // shade: the drape (the front face) a little darker; the creases
      g.fillStyle = three ? "rgba(40,20,50,0.22)" : "rgba(40,20,50,0.28)";
      for (let Xp = x0; Xp < x1; Xp++) g.fillRect(Xp, front + 1, 1, Math.round(hem(Xp) * k) - front - 1);
      const P = S.pip, shift = P.side > 0 ? P.side * 3 : clamp(P.lift) * -2;
      g.fillStyle = three ? "rgba(60,30,60,0.35)" : "rgba(60,30,60,0.45)";
      for (let c = 0; c < 4; c++) {
        const cxq = L.pv.x - 4 + c * 9 + shift + (c % 2 ? 1 : -1) * P.breath * 0.6, Xp = Math.round(cxq * k); if (Xp <= x0 || Xp >= x1 - 2) continue;
        const ty = tops[Xp - x0], len = Math.max(2, Math.round((L.bed.front - ty / k) * k * 0.8));
        for (let j = 1; j < len; j++) g.fillRect(Xp + Math.round(j * 0.4), ty + j, 1, 1);
      }
      for (let c = 0; c < 5; c++) { const Xp = Math.round((qx0 + 10 + c * 15 + Math.sin(c * 2.1) * 3 + shift * 0.5) * k); g.fillRect(Xp, front + 2, 1, Math.round((L.bed.drape - L.bed.front - 3) * k)); }
      // the outline along the top and the hem, the turned-down sheet at the quilt's near end
      g.fillStyle = OUT;
      for (let Xp = x0; Xp < x1; Xp++) { const ty = tops[Xp - x0]; if (ty < front) g.fillRect(Xp, ty - 1, 1, 1); g.fillRect(Xp, Math.round(hem(Xp) * k), 1, 1); }
      for (let Xp = x0 + 1; Xp < x1; Xp++) { const a = tops[Xp - x0 - 1], b = tops[Xp - x0]; if (Math.abs(a - b) > 1) g.fillRect(Xp, Math.min(a, b), 1, Math.abs(a - b)); }
      g.fillStyle = three ? "#f6eedc" : "#fffaf0";
      for (let Xp = x0; Xp < x1; Xp++) { const ty = tops[Xp - x0]; if (ty < front - 1) { g.fillRect(Xp, ty, 1, 1); if (three) { g.fillStyle = "#d8ccb0"; g.fillRect(Xp, ty + 1, 1, 1); g.fillStyle = "#f6eedc"; } } }
      g.fillStyle = OUT; g.fillRect(x0 - 1, front, 1, Math.round(hem(x0) * k) - front + 1);
    }

    // his arm round Patches: the sleeve from the shoulder in an arc over her back, his hand on her far side
    // (part 0: the upper arm, behind her; 1: the forearm and the hand, over her)
    function drawArm(g, k, three, OUT, arm, part) {
      const sh = arm.sh, h = arm.h, lift = Math.sin(clamp(arm.k) * Math.PI) * 1.2;
      const pts = []; for (let i = part ? 7 : 0; i <= (part ? 10 : 7); i++) { const q = i / 10; pts.push({ x: lerp(sh.x, h.x, q), y: lerp(sh.y, h.y, q) - Math.sin(q * Math.PI) * (1.6 + lift) }); }
      const r = three ? 1.35 : 1.15, dot = (x, y, rr, c) => { g.fillStyle = c; const R = rr * k; for (let yy = Math.floor(-R); yy <= Math.ceil(R); yy++) { const ww = Math.floor(Math.sqrt(Math.max(0, R * R - yy * yy))); g.fillRect(Math.round(x * k) - ww, Math.round(y * k) + yy, ww * 2 + 1, 1); } };
      for (const p of pts) dot(p.x, p.y, r + 1 / k, OUT);
      if (part) dot(h.x + 0.6, h.y + 0.4, (three ? 1.5 : 1.3) + 1 / k, OUT);
      const sleeve = three ? ["#e8c88e", "#c69c62", "#8f6b4f"] : ["#c4a36a", "#c4a36a", "#97784a"];
      for (const p of pts) dot(p.x, p.y, r, sleeve[1]);
      for (const p of pts) { g.fillStyle = sleeve[0]; g.fillRect(Math.round(p.x * k), Math.round((p.y - r * 0.6) * k), 1, 1); g.fillStyle = sleeve[2]; g.fillRect(Math.round(p.x * k), Math.round((p.y + r * 0.7) * k), 1, 1); }
      if (!part) return;
      dot(h.x + 0.6, h.y + 0.4, three ? 1.5 : 1.3, three ? "#f5bc93" : "#f4c49c");
      g.fillStyle = three ? "#ffdcc0" : "#f4c49c"; g.fillRect(Math.round(h.x * k), Math.round((h.y - 0.6) * k), 1, 1);
      g.fillStyle = three ? "#d98d74" : "#d9966f"; g.fillRect(Math.round((h.x + 1.2) * k), Math.round((h.y + 1.2) * k), 1, 1);
    }

    // the light map (multiplied over the scene): a dark night from the start; the candle's warm pool; the moonlight
    // through the window; the pendant's ember; once the candle's out, cold blue dark; the lightning
    function lightPass(d, S) {
      const { look } = d, k = look.k, g = d.lx, W = look.W, H = look.H, three = look.three;
      g.globalCompositeOperation = "source-over";
      const lift2 = three ? 0 : 14, before = [70, 66, 104], after = [40, 44, 84];
      const amb = before.map((v, i) => lerp(v, after[i], S.dark) + lift2);
      g.fillStyle = `rgb(${amb.map(Math.round).join(",")})`; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      const pool = (x, y, r, c, a, sq = 1) => {
        if (a <= 0.01) return;
        const Xp = x * k, Yp = y * k, R = r * k;
        g.save(); g.translate(Xp, Yp); g.scale(1, sq);
        if (three) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); gr.addColorStop(0, `rgba(${c},${a.toFixed(3)})`); gr.addColorStop(0.4, `rgba(${c},${(a * 0.5).toFixed(3)})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2); }
        else for (const [f, aa] of [[1, 0.2], [0.62, 0.28], [0.32, 0.36]]) { g.fillStyle = `rgba(${c},${(a * aa).toFixed(3)})`; g.beginPath(); g.arc(0, 0, Math.round(R * f), 0, TAU); g.fill(); }
        g.restore();
      };
      const fl = 0.88 + 0.12 * Math.sin(S.t * 13) * Math.sin(S.t * 7.3 + 2);
      // the candle: its pool shifts with the flame as the gust throws it over
      pool(L.candle.x + S.lean * 3, L.candle.y + 4, 64, "255,168,88", 0.74 * S.candle * fl, 0.85);
      pool(L.candle.x + S.lean * 1.5, L.candle.y + 2, 16, "255,214,150", 0.5 * S.candle * fl);
      pool(L.candle.x, L.candle.y, 3.5, "255,110,50", 0.7 * S.ember);
      pool(L.pendant.x, L.pendant.y, 9 + 2 * Math.sin(S.t * 2.2), "255,130,50", 0.28 + 0.1 * Math.sin(S.t * 2.2) + 0.12 * S.dark);
      // the moonlight: a cool glow round the window, falling across the bed and the floor in front of it
      pool((L.glass.x0 + L.glass.x1) / 2, (L.glass.y0 + L.glass.y1) / 2, 30, "86,100,160", 0.5);
      pool(46, 66, 40, "64,76,128", 0.38 + 0.12 * S.dark, 0.55);
      pool(L.face.x + 1, L.face.y - 1, 16, "110,124,190", 0.75 * S.faceLight);   // (at the end: the moonlight on his face as we close in)
      // the lightning: everything cold and bright, the window's panes thrown down across the bed and the floor
      const fa = S.flash, wa = clamp(S.flash + S.far * 0.6);
      if (fa > 0.01) { g.fillStyle = `rgba(150,165,240,${(0.75 * fa).toFixed(3)})`; g.fillRect(0, 0, W, H); }
      if (wa > 0.01) {
        const dx = S.sweep * 4, G = L.glass;
        const A = [G.x0 - 2 + dx, 52], Bq = [G.x1 + 4 + dx, 52], Cq = [G.x1 + 24 + dx * 1.6, 96], Dq = [G.x0 - 8 + dx * 1.2, 96];
        const at = (u, v) => [lerp(lerp(A[0], Bq[0], u), lerp(Dq[0], Cq[0], u), v), lerp(lerp(A[1], Bq[1], u), lerp(Dq[1], Cq[1], u), v)];
        g.fillStyle = `rgba(215,222,255,${(0.85 * wa).toFixed(3)})`;
        for (const [u0, u1] of [[0, 0.46], [0.54, 1]]) for (const [v0, v1] of [[0, 0.46], [0.54, 1]]) {
          const q = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]; g.beginPath(); g.moveTo(q[0][0] * k, q[0][1] * k); for (const p of q.slice(1)) g.lineTo(p[0] * k, p[1] * k); g.closePath(); g.fill();
        }
        // the rain running down the glass throws moving streaks into the light
        g.globalCompositeOperation = "source-over"; g.fillStyle = `rgb(${amb.map(Math.round).join(",")})`;
        for (let i = 0; i < 7; i++) { const u = 0.08 + hash(i * 5.1) * 0.84, v = ((S.t * (0.35 + hash(i) * 0.3)) + hash(i * 2.9)) % 1, p = at(u, v); g.fillRect(Math.round(p[0] * k), Math.round(p[1] * k), 1, Math.max(2, Math.round(3 * k))); }
      }
      // (Patches is lit by the same light as everything else - no light of her own: the owner, "the cat's brightness
      // should match the rest of the scene". This old pass is only the fallback if cutscene-light.js is missing.)
      g.globalCompositeOperation = "source-over";
    }
    // the glass itself keeps the outside's own colours (only for the room layer: Pip in front of it is lit like the room)
    function glassWhite(d) {
      const k = d.look.k, g = d.lx, G = L.glass; g.globalCompositeOperation = "source-over"; g.fillStyle = "#fff";
      g.fillRect(Math.round(G.x0 * k), Math.round(G.y0 * k), Math.round((G.x1 - G.x0) * k), Math.round((G.y1 - G.y0) * k));
    }

    // the candle's flame: a teardrop that flickers; the gust throws it over sideways (stretched, thinned), it gutters,
    // then it's gone
    function flame(g, k, x, y, a, lean, t, three) {
      if (a <= 0.02) return;
      const Xp = Math.round(x * k), Yp = Math.round(y * k);
      const h = Math.max(2, Math.round((3.6 + 1.0 * Math.sin(t * 17) * Math.sin(t * 5.3)) * (0.45 + 0.55 * a) * (1 + 0.35 * Math.abs(lean)) * k * 1.3));
      const w0 = (three ? 2.4 : 1.8) * k * (0.45 + 0.55 * a) * (1 - 0.25 * Math.abs(lean));
      const tip = lean * 4.2 * k * (1 + 0.25 * Math.sin(t * 31));
      g.globalCompositeOperation = "lighter";
      if (three) { const R = 9 * k * (0.4 + 0.6 * a) + 2, gr = g.createRadialGradient(Xp + tip * 0.4, Yp - h / 2, 0, Xp + tip * 0.4, Yp - h / 2, R); gr.addColorStop(0, `rgba(255,200,120,${(0.6 * a).toFixed(3)})`); gr.addColorStop(1, "rgba(255,160,80,0)"); g.fillStyle = gr; g.fillRect(Xp - R, Yp - h / 2 - R, R * 2, R * 2); }
      g.globalCompositeOperation = "source-over";
      for (let j = 0; j < h; j++) {
        const q = j / h, bulge = q < 0.3 ? 0.55 + 1.5 * q : 1 - (q - 0.3) / 0.7, w = Math.max(1, Math.round(bulge * w0)), off = Math.round(tip * q ** 1.5);
        g.fillStyle = q > 0.72 ? "#ff8a3a" : q < 0.38 && w > 1 ? "#fff8d0" : "#ffc850";
        g.fillRect(Xp - Math.floor(w / 2) + off, Yp - j, w, 1);
      }
      if (three && a > 0.35) { g.fillStyle = "#6ab0ff"; g.fillRect(Xp, Yp, 1, 1); }
    }
    // the smoke after the flame dies: a big wisp curling up from the wick, drifting away in the draught, spreading and
    // thinning (worked out from the time: nothing kept)
    function smoke(g, k, x, y, age, S, three) {
      if (age <= 0 || age > 9.5) return;
      const lit = clamp(0.32 + S.flash * 0.9 + S.far * 0.5), base = [lerp(120, 225, lit), lerp(124, 228, lit), lerp(150, 255, lit)].map(Math.round).join(",");
      // the first puff off the wick
      if (age < 0.5) { const q = age / 0.5, r = (1 + q * 2.6) * k; g.fillStyle = `rgba(${base},${(0.55 * (1 - q)).toFixed(3)})`; g.beginPath(); g.arc(x * k + q * 1.5 * k, (y - q * 3) * k, r, 0, TAU); g.fill(); }
      const N = 96, emit = 3.0, life = 6.4;
      for (let i = 0; i < N; i++) {
        const e = (i / N) * emit, a = age - e; if (a <= 0 || a > life) continue;
        const dens = (1 - e / (emit + 0.4)) ** 1.3;
        const rise = 15 * (1 - Math.exp(-a * 1.0)) + 5 * a;
        // a lazy S-curve that keeps turning over on itself as it climbs, and the draught carrying it off to the right
        const sway = Math.sin(a * 1.7 + e * 3.6) * (0.6 + 2.0 * a) + Math.sin(a * 0.7 + e * 1.1 + 1) * 1.2 * a + Math.cos(a * 3.3 + e * 7) * 0.7 * Math.sqrt(a);
        const px = x + sway + 0.28 * a * a + a * 1.1, py = y - rise + Math.sin(a * 2.3 + e * 5) * 0.5 * a;
        const r = (0.6 + a * 1.2) * (0.85 + 0.3 * hash(i * 3.7));
        const al = dens * (1 - a / life) ** 1.2 * (a < 0.15 ? a / 0.15 : 1) * 0.36;
        if (al < 0.01) continue;
        const ml = clamp(0.12 + 0.55 * clamp((px - 14) / 20) * (0.6 + 0.4 * S.dark) + S.flash * 0.9 + S.far * 0.5);
        g.fillStyle = `rgba(${Math.round(lerp(40, 200, ml))},${Math.round(lerp(44, 212, ml))},${Math.round(lerp(64, 250, ml))},${al.toFixed(3)})`;
        if (three || r * k > 1.6) { g.beginPath(); g.arc(Math.round(px * k), Math.round(py * k), Math.max(0.8, r * k), 0, TAU); g.fill(); }
        else g.fillRect(Math.round(px * k), Math.round(py * k), 1, 1);
      }
    }
    // the Emberheart Pendant on the table, in front of the letter: an amber gem in a gold setting, its chain coiled
    // beside it, glowing like a coal; a glint runs over it now and then
    // (the gold is lit like everything else: dimmed to the light at the table)
    const dimC = new Map();
    function dimHex(hex, f) { const q = Math.round(clamp(f) * 20), key = hex + q; let v = dimC.get(key); if (v) return v; if (dimC.size > 80) dimC.clear(); const n = parseInt(hex.slice(1), 16), m = q / 20; v = `rgb(${Math.round((n >> 16) * m)},${Math.round(((n >> 8) & 255) * m)},${Math.round((n & 255) * m)})`; dimC.set(key, v); return v; }
    function pendant(g, k, S, three, OUT) {
      const lf = V.CutsceneLight ? clamp(0.3 + V.CutsceneLight.at(null, S, L.pendant.x, L.pendant.y).all, 0.3, 1) : 1, gold = (h) => dimHex(h, lf);
      const Xp = Math.round(L.pendant.x * k), Yp = Math.round(L.pendant.y * k), pulse = 0.5 + 0.5 * Math.sin(S.t * 2.2);
      g.globalCompositeOperation = "lighter";
      const R = (4.5 + 1.5 * pulse) * k; const gr = g.createRadialGradient(Xp, Yp, 0, Xp, Yp, R); gr.addColorStop(0, `rgba(255,150,60,${(0.4 + 0.2 * pulse).toFixed(3)})`); gr.addColorStop(1, "rgba(255,120,40,0)"); g.fillStyle = gr; g.fillRect(Xp - R, Yp - R, R * 2, R * 2);
      g.globalCompositeOperation = "source-over";
      // the chain: a loop of gold links from its bail, lying on the table
      const ch = three ? 22 : 12;
      for (let i = 0; i < ch; i++) { const an = -Math.PI / 2 + 0.35 + (i / (ch - 1)) * (TAU - 0.7), rx = 4.4 * k, ry = 4.6 * k; g.fillStyle = gold(i % 2 ? "#e0aa4a" : "#a8762c"); g.fillRect(Math.round(Xp + Math.cos(an) * rx), Math.round(Yp + 0.8 * k + Math.sin(an) * ry), 1, 1); }
      // the setting (an oval of gold with its bail) and the gem: amber, lit from inside, a highlight top left
      const ell = (rx, ry, fill, oy = 0) => { for (let y = Math.floor(-ry); y <= Math.ceil(ry); y++) for (let x = Math.floor(-rx); x <= Math.ceil(rx); x++) { const u = x / rx, v = y / ry; if (u * u + v * v <= 1.05) { const c = typeof fill === "function" ? fill(u, v) : fill; if (c) { g.fillStyle = c; g.fillRect(Xp + x, Yp + y + oy, 1, 1); } } } };
      const r0 = three ? [3.4, 4] : [2.2, 2.6], r1 = three ? [2.6, 3.2] : [1.6, 2], r2 = three ? [1.7, 2.2] : [1, 1.3];
      ell(r0[0], r0[1], OUT); g.fillStyle = OUT; g.fillRect(Xp - 1, Yp - Math.round(r0[1]) - 2, 3, 2);
      g.fillStyle = gold("#e0aa4a"); g.fillRect(Xp, Yp - Math.round(r0[1]) - 1, 1, 1);
      ell(r1[0], r1[1], (u, v) => gold(u + v < -0.5 ? "#ffe08a" : u + v > 0.7 ? "#a8762c" : "#e0aa4a"));
      ell(r2[0], r2[1], (u, v) => { const q = u + v; if (q < -0.9) return pulse > 0.5 ? "#fffbd0" : "#fff0b0"; if (Math.hypot(u, v) < 0.45) return pulse > 0.5 ? "#ffc060" : "#ffae48"; if (q < 0.1) return "#ff9a3c"; if (q < 0.9) return "#e8702a"; return "#b04a22"; });
      if (S.glint > 0.05) { g.globalAlpha = S.glint; g.fillStyle = "#fffbe0"; const gx = Xp - 1, gy = Yp - 2, n = three ? 2 : 1; g.fillRect(gx - n, gy, n * 2 + 1, 1); g.fillRect(gx, gy - n, 1, n * 2 + 1); g.globalAlpha = 1; }
    }
    // z z z: three letters drifting up from his head, swaying, growing, fading
    const ZG = { s: ["111", "001", "010", "100", "111"], m: ["1111", "0011", "0110", "1100", "1111"], b: ["11111", "00011", "00110", "01100", "11000", "11111"] };
    function zzz(g, k, S, OUT) {
      for (let i = 0; i < 3; i++) {
        const ph = ((S.t - 1) / 2.4 + i / 3) % 1; if (ph < 0) continue;
        const x = L.head.x + 4 + ph * 14 + Math.sin(ph * 7 + i) * 2.2, y = L.head.y - 9 - ph * 18; let glyph = ph < 0.33 ? ZG.s : ph < 0.66 ? ZG.m : ZG.b;
        const a = S.zzz * clamp(ph * 5) * clamp((1 - ph) * 4);
        const Xp = Math.round(x * k), Yp = Math.round(y * k), sc = 1; if (k < 0.8 && glyph !== ZG.s) glyph = ZG.s;
        g.globalAlpha = a;
        for (const [c, o] of [[OUT, 1], ["#f4f2ff", 0]]) { g.fillStyle = c; glyph.forEach((row, yy) => [...row].forEach((chr, xx) => { if (chr === "1") { if (o) { g.fillRect(Xp + xx * sc - 1, Yp + yy * sc, sc + 2, sc); g.fillRect(Xp + xx * sc, Yp + yy * sc - 1, sc, sc + 2); } else g.fillRect(Xp + xx * sc, Yp + yy * sc, sc, sc); } })); }
        g.globalAlpha = 1;
      }
    }
    // a sweat drop at his temple (on the side of his head away from the window), sliding down
    function sweat(g, k, S, OUT) {
      const u = S.pip.sweat, x = L.pv.x + 4, y = L.pv.y - 25 + u * 6, a = clamp(u * 6) * clamp((1 - u) * 5);
      const Xp = Math.round(x * k), Yp = Math.round(y * k);
      g.globalAlpha = a;
      g.fillStyle = OUT; g.fillRect(Xp - 1, Yp - 1, 3, 4); g.fillRect(Xp, Yp - 2, 1, 1);
      g.fillStyle = "#9fdcff"; g.fillRect(Xp, Yp - 1, 1, 3); g.fillRect(Xp, Yp, 1, 2); g.fillStyle = "#ffffff"; g.fillRect(Xp, Yp, 1, 1);
      g.globalAlpha = 1;
    }
    // what the 2D drawing needs from the shared state
    function pip2d(S) {
      const P = S.pip;
      const th = P.side > 0 ? Math.round(90 * (1 - P.side) / 7.5) * 7.5 : Math.round(clamp(P.lift, 0, 1.12) * 90 / 7.5) * 7.5;
      let hand = null;
      if (P.side <= 0 && P.lift > 0.15) { const v = P.view2, k2 = clamp((P.lift - 0.15) / 0.85); hand = k2 < 0.9 && S.tc < 10.6 ? [-3, 1] : v === "R" ? [5, -2] : v === "L" ? [-5, -2] : [2, -1]; }
      else if (P.side > 0 && P.side < 0.85) hand = [Math.round(lerp(2, -2, P.side)), -1];
      const o = { th, view: P.side > 0 ? "F" : P.view2, head: P.side > 0 || S.turn > 0.5 ? "F" : P.head2, face: P.face2 };   // (S.turn: his sleepy turn toward us in the calm)
      // (rolled over and scared: both eyes wide open, the pupils where he looks - the 3D rig's "scared" eyes match)
      if (P.eyes2d) o.eyes = P.eyes2d;
      if (P.brows2) o.brows = 1;
      if (P.mouth2) o.mouth = P.mouth2;
      if (P.hair > 0.25) o.hair = 1;
      if (P.sy < 0.97) o.hy = 1; else if (P.sy > 1.03) o.hy = -1;
      if (S.tc < 9.95 && P.breath > 0.6) o.hy = 0;
      if (hand) o.hand = hand;
      return o;
    }
    // (her ears stay up so she always reads as a cat: worried is one ear turned back, not both flat)
    function cat2d(S) {
      const c = S.cat, sw = Math.round((Math.sin(S.tc0 * 1.3) * 0.6 + c.flick * 1.4) * 2) / 2;
      if (c.mode === "curl") return { view: "side", nap: true, eyes: c.eyes === "closed" ? "closed" : "happy", earFlick: c.twitch > 0, tailSw: Math.round(Math.sin(S.tc0 * 0.8) * 2) / 4 };
      if (c.mode === "hop") return { view: "side", mirror: true, y: -Math.round(Math.sin(c.hopK * Math.PI) * 3), wide: true, eyes: "open", earFlick: true, legs: [[1, 1], [1, 1], [-1, 1], [-1, 1]], tailSw: 0.5 };
      if (c.mode === "startle") return { view: "side", y: -Math.round(Math.sin(c.k * Math.PI) * 4), wide: true, eyes: "open", earFlick: c.ears > 0.5, tailUp: true, legs: [[1, 1], [1, 1], [-1, 1], [-1, 1]], tailSw: 1 };
      return { view: "side", mirror: true, loaf: true, wide: !c.blink, eyes: c.blink ? "closed" : "open", earFlick: c.ears > 0.5, tailSw: sw, hy: c.lookUp < -0.2 ? -1 : 0 };
    }

    // ---- the frame on screen: the scene scaled up (the push-in, the shake), the letterbox, the fade, the thought, the hint
    function present(S) {
      fit();
      const id = game.style === "2d" && root.Art2D?.bedPip && root.OldCat?.bed ? "2d" : "3d";
      const d = paint(id, S), { look } = d, W = cv.width, H = cv.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
      // (the whole width of the shot always shows, the candle on the left to the desk on the right: a tall or narrow
      // window gets black bands above and below instead of losing the sides)
      const base = W / SW, s = base * S.zoom;
      const ox = W / 2 - (S.fx + S.shx) * s, oy = H / 2 - (S.fy + S.shy) * s;
      // (the frame stays filled as it closes in: the focus slides)
      const cx0 = SW * s <= W ? (W - SW * s) / 2 : Math.min(0, Math.max(W - SW * s, ox)), cy0 = SH * s <= H ? (H - SH * s) / 2 : Math.min(0, Math.max(H - SH * s, oy));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(d.scene, 0, 0, look.W, look.H, cx0, cy0, SW * s, SH * s);
      if (S.thought > 0) thought(S, s, cx0, cy0, look, H);
      // letterbox and fade
      const bar = Math.round(H * 0.09);
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
      if (S.fade > 0) { ctx.globalAlpha = S.fade; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      if (S.hint > 0) { ctx.globalAlpha = 0.6 * S.hint; ctx.fillStyle = "#c2c8c4"; ctx.font = `${Math.round(bar * 0.32)}px "Pixelify Sans", monospace`; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(cs.replay ? "Esc or click to stop" : "Esc or click to skip", W - bar * 0.4, H - bar / 2); ctx.globalAlpha = 1; }
    }
    function thought(S, s, cx0, cy0, look, H) {
      const three = look.three, text = "…just thunder. Just thunder.";
      const hx = cx0 + (L.pv.x - 13) * s, hy = cy0 + (L.pv.y - 14) * s, fs = Math.max(12, Math.round(H * 0.036));
      ctx.font = `600 ${fs}px "Pixelify Sans", monospace`; const tw = ctx.measureText(text).width;
      const bw = tw + fs * 1.4, bh = fs * 2.1, bx = Math.max(8, Math.min(cv.width - bw - 8, hx + s * 4)), by = Math.max(H * 0.11, hy - s * 14 - bh);
      ctx.globalAlpha = S.thought;
      const fill = three ? "#f4f2ff" : "#fffaf0", line = three ? "#1d1630" : "#2a1c24", lw = Math.max(2, Math.round(fs * 0.12));
      ctx.lineWidth = lw; ctx.strokeStyle = line; ctx.fillStyle = fill;
      const bub = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke(); };
      bub(hx + s * 2, hy - s * 3, fs * 0.22); bub(hx + s * 4, hy - s * 8, fs * 0.36);
      ctx.beginPath(); const r = bh / 2; ctx.moveTo(bx + r, by); ctx.lineTo(bx + bw - r, by); ctx.arc(bx + bw - r, by + r, r, -Math.PI / 2, Math.PI / 2); ctx.lineTo(bx + r, by + bh); ctx.arc(bx + r, by + r, r, Math.PI / 2, Math.PI * 1.5); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = line; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, bx + bw / 2, by + bh / 2 + 1);
      ctx.globalAlpha = 1;
    }

    // ================================================================================================ the sound
    const au = game.audio;
    let snd = null;   // { rain, drone: [...], nodes } while playing
    function raw() { try { return au?.raw?.() ?? null; } catch { return null; } }
    function startBeds() {
      const R = raw(); if (!R) return;
      const c = R.ctx, now = c.currentTime;
      snd = { nodes: [] };
      // the rain on the roof and the glass, heard from inside (muffled), with a little patter on top
      const buf = R.buffer("rain_loop") ?? R.buffer("slot_bed_rain");
      const src = c.createBufferSource(), lp = c.createBiquadFilter(), g = c.createGain();
      if (buf) src.buffer = buf; else { const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), ch = b.getChannelData(0); let last = 0; for (let i = 0; i < ch.length; i++) { last = last * 0.6 + (Math.random() * 2 - 1) * 0.4; ch[i] = last; } src.buffer = b; }
      src.loop = true; lp.type = "lowpass"; lp.frequency.value = buf ? 2400 : 1500; g.gain.value = 0.0001; g.gain.setTargetAtTime(buf ? 0.5 : 0.16, now, 0.8);
      src.connect(lp); lp.connect(g); g.connect(R.amb); src.start();
      snd.rain = g; snd.nodes.push(src);
    }
    function stopBeds(fast) {
      const R = raw(); if (!R || !snd) { snd = null; return; }
      const c = R.ctx, now = c.currentTime, s0 = snd; snd = null;
      s0.rain?.gain.setTargetAtTime(0.0001, now, fast ? 0.08 : 0.6);
      for (const n of s0.drone ?? []) try { n.g.gain.setTargetAtTime(0.0001, now, 0.2); } catch { /* */ }
      setTimeout(() => { for (const n of s0.nodes) try { n.stop(); } catch { /* */ } }, fast ? 400 : 2600);
    }
    function noiseBuf(c) { if (noiseBuf.b && noiseBuf.b.sampleRate === c.sampleRate) return noiseBuf.b; const b = c.createBuffer(1, c.sampleRate, c.sampleRate), ch = b.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; return (noiseBuf.b = b); }
    // the evil laugh rolling out of the thunder: low "ha"s (a buzzing voice through two vowel formants), pitched down as
    // it goes, roughened, with a long echo; under it a very low, ominous drone. faint: the reprise at the end, as if from
    // very far away (quiet, dark, mostly echo)
    // (the owner: "a little lower and a bit more drawn out" - the pitch down 13 %, every "ha" and the gaps 15 % longer;
    // "the faint laugh at the very end ... very quiet" - the reprise is barely there: far off, dark, mostly its echo)
    const LAUGH = { pitch: 0.87, stretch: 1.15, gain: 0.85, faintGain: 0.06, faintDry: 0.1, faintLP: 760 };
    function laugh(faint = false) {
      const R = raw(); if (!R) return;
      const c = R.ctx, t0 = c.currentTime + 0.02, PK = LAUGH.pitch, ST = LAUGH.stretch;
      const out = c.createGain(); out.gain.value = faint ? LAUGH.faintGain : LAUGH.gain; out.connect(R.front);
      const shaper = c.createWaveShaper(); { const n = 512, cu = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; cu[i] = Math.tanh(x * 2.2); } shaper.curve = cu; }
      const dry = c.createGain(), dlp = c.createBiquadFilter(); dry.gain.value = faint ? LAUGH.faintDry : 0.7; dlp.type = "lowpass"; dlp.frequency.value = faint ? LAUGH.faintLP : 6000; shaper.connect(dlp); dlp.connect(dry); dry.connect(out);
      // the echo (two taps, a dark feedback loop)
      const d1 = c.createDelay(2), d2 = c.createDelay(2), fb = c.createGain(), elp = c.createBiquadFilter(), wet = c.createGain();
      d1.delayTime.value = faint ? 0.52 : 0.4; d2.delayTime.value = faint ? 0.86 : 0.66; fb.gain.value = faint ? 0.62 : 0.48; elp.type = "lowpass"; elp.frequency.value = faint ? 560 : 820; wet.gain.value = faint ? 0.9 : 0.55;
      shaper.connect(d1); shaper.connect(d2); d1.connect(elp); d2.connect(elp); elp.connect(fb); fb.connect(d1); elp.connect(wet); wet.connect(out);
      const voice = c.createGain(); voice.gain.value = 1; voice.connect(shaper);
      const F1 = c.createBiquadFilter(), F2 = c.createBiquadFilter(); F1.type = F2.type = "bandpass"; F1.frequency.value = 520; F2.frequency.value = 910; F1.Q.value = 6; F2.Q.value = 7;
      const mix = c.createGain(); mix.gain.value = 3.2; F1.connect(mix); F2.connect(mix); mix.connect(voice);
      const HA = (faint ? [[0, 0.3, 0.9], [0.42, 0.2, 0.8], [0.66, 0.22, 0.75], [0.92, 0.5, 0.7]] : [[0, 0.32, 1], [0.5, 0.2, 0.85], [0.74, 0.2, 0.9], [0.98, 0.2, 0.95], [1.22, 0.22, 1], [1.48, 0.55, 1.05]]).map(([at, len, a]) => [at * ST, len * ST, a]);
      cs.laughLog = { faint, at: +cs.t.toFixed(2), gain: out.gain.value, pitchHz: HA.map((_, i) => Math.round((118 - i * 7) * (faint ? 0.9 : 1) * PK)), has: HA.map(([at, len]) => [+at.toFixed(2), +len.toFixed(2)]), length: +(HA[HA.length - 1][0] + HA[HA.length - 1][1]).toFixed(2), echo: [d1.delayTime.value, d2.delayTime.value, fb.gain.value] };
      HA.forEach(([at, len, a], i) => {
        const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), tt = t0 + at, f = (118 - i * 7) * (faint ? 0.9 : 1) * PK;
        o.type = "sawtooth"; o2.type = "square"; o.frequency.setValueAtTime(f * 1.1, tt); o.frequency.exponentialRampToValueAtTime(f * 0.78, tt + len); o2.frequency.setValueAtTime(f * 0.5, tt); o2.frequency.exponentialRampToValueAtTime(f * 0.4, tt + len);
        g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.32 * a, tt + 0.035); g.gain.exponentialRampToValueAtTime(0.12 * a, tt + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, tt + len + 0.06);
        o.connect(g); o2.connect(g); g.connect(F1); g.connect(F2); o.start(tt); o2.start(tt); o.stop(tt + len + 0.1); o2.stop(tt + len + 0.1);
        // the breathy "h" at the front of each
        const n = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain(); n.buffer = noiseBuf(c); nf.type = "bandpass"; nf.frequency.value = 1100; nf.Q.value = 1.2;
        ng.gain.setValueAtTime(0.0001, tt - 0.05); ng.gain.exponentialRampToValueAtTime(0.18 * a, tt - 0.01); ng.gain.exponentialRampToValueAtTime(0.0001, tt + 0.07);
        n.connect(nf); nf.connect(ng); ng.connect(voice); n.start(tt - 0.06, Math.random() * 0.5); n.stop(tt + 0.1);
      });
      // the formants sink as the laugh goes on (a voice too big and too deep)
      F1.frequency.setValueAtTime(520, t0); F1.frequency.linearRampToValueAtTime(390, t0 + 2.2 * ST); F2.frequency.setValueAtTime(910, t0); F2.frequency.linearRampToValueAtTime(700, t0 + 2.2 * ST);
      setTimeout(() => { try { out.disconnect(); } catch { /* */ } }, faint ? 10000 : 8000);
      // the drone
      if (snd) {
        snd.drone = snd.drone ?? [];
        for (const [f, v] of [[49, 0.07], [73.4, 0.035], [51.5, 0.04]]) {
          const vv = v * (faint ? 0.15 : 1), o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = f * PK; lp.type = "lowpass"; lp.frequency.value = 160;
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vv, t0 + 0.8); g.gain.setValueAtTime(vv, t0 + 2.4 * ST); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.4 * ST);
          o.connect(lp); lp.connect(g); g.connect(R.front); o.start(t0); o.stop(t0 + 4.6 * ST); snd.drone.push({ g }); snd.nodes.push(o);
        }
        if (snd.drone.length > 6) snd.drone.splice(0, snd.drone.length - 6);
      }
    }
    // little sounds of his own and the scene's: the gust that fights the candle, the snuff, his gasp, a quilt rustle
    function synth(kind) {
      const R = raw(); if (!R) return; const c = R.ctx, t0 = c.currentTime;
      const nz = (dur, vol, type, f0, f1, q = 1, delay = 0) => { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = noiseBuf(c); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t0 + delay); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + delay + dur); g.gain.setValueAtTime(0.0001, t0 + delay); g.gain.exponentialRampToValueAtTime(vol, t0 + delay + Math.min(0.05, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur); n.connect(f); f.connect(g); g.connect(R.front); n.start(t0 + delay, Math.random() * 0.4); n.stop(t0 + delay + dur + 0.05); };
      const tone = (f0, f1, dur, vol, type = "sine", delay = 0) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t0 + delay); o.frequency.exponentialRampToValueAtTime(f1, t0 + delay + dur); g.gain.setValueAtTime(0.0001, t0 + delay); g.gain.exponentialRampToValueAtTime(vol, t0 + delay + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + delay + dur); o.connect(g); g.connect(R.front); o.start(t0 + delay); o.stop(t0 + delay + dur + 0.05); };
      if (kind === "gust") { nz(1.1, 0.14, "bandpass", 420, 1500, 0.7); nz(0.6, 0.06, "highpass", 2500, 1200, 0.7, 0.1); nz(0.5, 0.08, "bandpass", 700, 1300, 0.9, 0.45); }
      else if (kind === "snuff") { nz(0.22, 0.07, "bandpass", 1800, 700, 1.2); tone(220, 90, 0.18, 0.03, "triangle"); nz(1.2, 0.012, "highpass", 4000, 2600, 0.6, 0.15); }
      else if (kind === "gasp") { nz(0.28, 0.1, "bandpass", 1600, 2600, 2.5); tone(520, 760, 0.22, 0.05, "triangle", 0.02); }
      else if (kind === "snore") { nz(0.8, 0.05, "lowpass", 260, 200, 1.4); tone(240, 200, 0.7, 0.02, "sawtooth"); tone(1200, 1500, 0.45, 0.008, "sine", 0.85); }
      else if (kind === "gulp") { tone(380, 140, 0.16, 0.12, "sine"); nz(0.08, 0.05, "bandpass", 700, 400, 3, 0.1); }
      else if (kind === "rustle") { nz(0.6, 0.06, "bandpass", 2200, 1500, 0.9); nz(0.4, 0.04, "highpass", 3000, 2400, 0.8, 0.25); }
      else if (kind === "sigh") { nz(1.5, 0.035, "bandpass", 900, 520, 1.1); tone(230, 170, 1.3, 0.012, "triangle", 0.15); }   // (a long, contented breath out)
      else if (kind === "mew") { tone(700, 520, 0.28, 0.035, "triangle"); tone(1400, 1040, 0.28, 0.01, "sine"); }
    }
    // (cut: the scene's own sounds, on the cutscene bus: the world's sounds are faded out meanwhile, village-audio focus())
    const sfx = (name, o) => { try { au?.sfx?.(name, { ...o, cut: true }); } catch { /* */ } };
    const thunder = (k, near) => { try { au?.thunder?.(k, near, { cut: true }); } catch { /* */ } };
    // the sounds on the clock (story time, turned into real time below), then the calm stretch's own (real time)
    const CUES = [
      [1.75, () => synth("snore")], [5.15, () => synth("snore")], [8.55, () => synth("snore")],
      [5.3, () => thunder(0.32, 0)], [7.9, () => thunder(0.22, 0)], [6.4, () => synth("rustle")], [23.7, () => thunder(0.3, 0)],
      [BEAT.strike + 0.02, () => synth("gust")], [BEAT.strike + 0.05, () => thunder(1.5, 1)], [BEAT.out, () => synth("snuff")], [BEAT.strike + 0.62, () => laugh()],
      [BEAT.jolt + 0.02, () => synth("gasp")], [10.3, () => { sfx("meow", { k: 0.4, rate: 1.25 }); synth("mew"); }], [10.4, () => synth("rustle")],
      [BEAT.turn + 0.3, () => synth("rustle")], [BEAT.gulp + 0.05, () => { synth("gulp"); }],
      [14.4, () => synth("rustle")], [16.0, () => synth("rustle")], [17.3, () => synth("rustle")], [18.4, () => synth("mew")], [23.2, () => synth("rustle")],
      [BEAT.reprise, () => laugh(true)],
    ].map(([te, fn]) => [realT(te), fn]).concat([
      [CALM + 0.7, () => synth("sigh")], [CALM + 2.2, () => synth("rustle")], [CALM + 3.4, () => synth("snore")], [CALM + 4.25, () => thunder(0.14, 0)],
    ]).sort((a, b) => a[0] - b[0]);
    let cueI = 0;
    function runCues(t) { while (cueI < CUES.length && CUES[cueI][0] <= t) { const fn = CUES[cueI][1]; cueI++; try { fn(); } catch (e) { console.warn("cutscene sound", e); } } }

    // ================================================================================================ playing
    let afterDone = false, onDone = null;
    function play(id, o = {}) {
      if (id !== "bedroomStorm") return false;
      if (cs.playing) return true;
      ensureCanvas();
      try { game.inv?.close?.(); } catch { /* */ }
      cs.playing = true; cs.id = id; cs.t = 0; cs.lastNow = 0; cs.both = false; cs.hold = false; cueI = 0; afterDone = false; rigFrame.drew = {};
      cs.replay = Boolean(o.replay); onDone = typeof o.onDone === "function" ? o.onDone : null;
      cv.style.display = "block";
      startWorker(); prefetch(0);
      const id0 = game.style === "2d" ? "2d" : "3d";
      lookData(id0);
      // (the first poses, drawn right now: the very first frame already has them in it)
      if (id0 === "3d") { try { const S0 = stateAt(0.001), pp = pipPose(S0), cp = catPose(S0); for (const [who, pose, dir, outfit] of [["pip", pp, "S", "peasant"], ["cat", cp.pose, cp.dir, "patches"]]) { const key = keyOf(who, pose, dir); if (!rigFrames.has(key)) last[who] = { fr: drawHere(key, pose, dir, outfit), t: 0 }; } } catch (e) { console.warn("cutscene: the first poses", e); } }
      try { au?.focus?.(true); } catch { /* */ }   // (only the cutscene is heard: before its beds start, so they go to its own bus)
      startBeds();
      try { au?.hush?.(1); } catch { /* */ }
      if (o.debug) cs.debug = true;
      return true;
    }
    function finish() {
      if (!cs.playing) return;
      cs.playing = false; cs.id = null;
      if (cv) cv.style.display = "none";
      stopBeds(false);
      try { au?.hush?.(0); au?.focus?.(false); } catch { /* */ }   // (the world's sounds come back, ~0.8 s)
      // let go of what only this scene needs (the pose frames, the worker); the painted rooms stay for a replay
      queue.length = 0; pend.clear(); busy = false; rigFrames.clear?.(); for (const k of Object.keys(last)) delete last[k];
      tickKeys.pip.length = 0; tickKeys.cat.length = 0;
      if (worker) { try { worker.terminate(); } catch { /* */ } worker = null; }
      if (cs.replay) { cs.replay = false; const f = onDone; onDone = null; try { f?.(); } catch (e) { console.warn("cutscene: onDone", e); } return; }
      if (!afterDone) { afterDone = true; try { game.story?.afterBedroom?.(); } catch (e) { console.warn("cutscene: afterBedroom", e); } }
    }
    function skip() { if (!cs.playing) return; stopBeds(true); finish(); }
    function tick(dt) {
      if (!cs.playing) return;
      rigFrame.drew = {};
      // the scene runs on the wall clock, not the game's capped frame step (that cap (1/20 s) turned a slow frame into
      // slow motion: the owner, "it takes way too long to get to the lightning"). A real hitch (> 1/4 s) is let go of.
      const now = performance.now(), wall = cs.lastNow ? Math.min(0.25, (now - cs.lastNow) / 1000) : 0; cs.lastNow = now;
      if (!cs.hold && dt > 0) cs.t += wall || dt;
      runCues(cs.t);
      // (the other look's room is painted while the scene fades in, so a T switch later is instant)
      if (cs.t > 0.5 && cs.t < 2 && !cs.both) { cs.both = true; lookData("2d"); lookData("3d"); }
      if (cs.t >= DUR) { finish(); return; }
      try { const S = stateAt(cs.t); if (cs.view) Object.assign(S, cs.view); present(S); } catch (e) { console.error("cutscene: the picture failed", e); cs.fails = (cs.fails ?? 0) + 1; if (cs.fails > 20) skip(); }
    }
    function onKey(e) {
      if (!cs.playing) return false;
      if (e.code === "KeyT" || e.code === "KeyM") return false;   // (the style switch and mute still work)
      if (e.type === "keydown" && !e.repeat && (e.code === "Escape" || e.code === "Enter" || e.code === "Space")) { e.preventDefault?.(); skip(); }
      return true;
    }
    Object.assign(cs, {
      play, skip, tick, onKey, stateAt,
      debugPlay: (id = "bedroomStorm", o = {}) => { if (cs.playing) finish(); return play(id, { debug: true, ...o }); },
      // jump to a moment (tests): the sounds before it are skipped, the poses from there on are drawn first
      seek(t) { if (!cs.playing) return false; cs.t = clamp(+t || 0, 0, DUR - 0.05); cueI = CUES.findIndex((c) => c[0] > cs.t); if (cueI < 0) cueI = CUES.length; queue.length = 0; pend.clear(); busy = false; prefetch(cs.t); return cs.t; },
      // freeze the clock (tests: a still frame at a beat)
      freeze(on = true) { cs.hold = Boolean(on); return cs.hold; },
      // tests: no worker at all (every pose drawn here, as on a machine where workers fail)
      noWorkerTest(on = true) { cs.noWorker = Boolean(on); if (on) dropWorker(); cs.noWorker = Boolean(on); return true; },
      get ready() { return queue.length === 0 && !busy; },
      // tests: what the 2D drawings are given at a moment (art2d.pip(stateAt(t)), art2d.cat(stateAt(t)))
      art2d: { pip: pip2d, cat: cat2d },
      // tests: a beat's real time on the scene clock (the beats are story time; the calm stretch comes first)
      at: (name) => realT(BEAT[name] ?? +name), LAUGH, CALM, XT,
      BEAT, DUR,
    });
    return cs;
  }

  // the scenes the Cutscenes player (replays.js) can play: [id, name, what it is]
  const SCENES = [{ id: "bedroomStorm", name: "The storm in the night", about: "Pip's bedroom, the night of the storm" }];
  V.Cutscene = { install: (game) => create(game), stateAt, pipPose, catPose, BEAT, DUR, L, SCENES, realT, CALM, XT };
})(typeof window !== "undefined" ? window : globalThis);
