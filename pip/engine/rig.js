// Pip's rig: a tiny "3D to pixel art" renderer. Pip is built from simple rounded shapes (a head with a jaw, hair tufts,
// an A-line tunic, tapered arms and legs, shoes, a bandana) posed by a skeleton, then splatted into a small pixel grid
// with a z-buffer, shaded in 3 tones by a fixed light, outlined (1px dark outer line, darker inner lines where one part
// passes in front of another), and stamped with a hand-drawn pixel face. Because every frame comes from the same shapes,
// the pixels stay consistent across all 8 directions and every in-between frame.
//
//   Pip.Rig.render(pose, { dir, outfit, mood }) → { w, h, px: Uint32Array (ABGR), ax, ay }   (ax, ay: the feet on the ground)
//   Pip.Rig.DIRS        ["S","SE","E","NE","N","NW","W","SW"]   (NW, W, SW are mirrors of NE, E, SE)
//   Pip.Rig.pose(over)  a full pose from a partial one (every field has a default)
//   Pip.Rig.Gear        the outfit slots: body, hair, neck, hat, back, hands, held (swappable layers; peasant only for now)
//   Pip.Rig.PAL         the palette (outline, skin, hair, burlap, rope, trousers, patch, shoes, bandana, face)
// Works in the browser and in Node (no DOM): the pixels are plain numbers; Pip.Rig.toCanvas() is the browser helper.
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  const W = 64, AX = 32;
  let H = 64, AY = 58;          // the cell, and where the feet touch the ground in it (a pose can ask for p.tall more rows on top: render)
  const PITCH = 16 * Math.PI / 180, CP = Math.cos(PITCH), SP = Math.sin(PITCH);   // the camera looks down a little
  const STEP = 0.34;                                 // sample spacing in pixels (dense enough: no holes)

  // ---------------------------------------------------------------------------------------------- the palette
  const hexN = (h) => { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const PAL = {
    outline: "#1d1630",
    // material: [light, base, shadow, deep (inner lines)]
    skin: ["#ffdcc0", "#f5bc93", "#d98d74", "#9c5560"],
    hair: ["#c27a43", "#8f532c", "#603522", "#3a1f22"],
    burlap: ["#e8c88e", "#c69c62", "#8f6b4f", "#5e4342"],
    burlapDk: ["#d2ad72", "#ad864f", "#7c5d44", "#523a3a"],
    roll: ["#f3dcac", "#dcbd84", "#ad8b62", "#6e5148"],
    rope: ["#fbe9b4", "#e6c983", "#b3935e", "#6b5242"],
    ropeDk: ["#d9b06a", "#b08549", "#7d5d3b", "#4f3a33"],
    trousers: ["#8c7461", "#6a5446", "#4a3a3e", "#2e2330"],
    patch: ["#c9a46a", "#a8834f", "#7d6043", "#4d3a35"],
    cuff: ["#9c836d", "#7c6553", "#55444a", "#33283a"],
    shoes: ["#9a6844", "#74482f", "#4f2e26", "#2f1b1f"],
    bandana: ["#c3b4ff", "#9886ec", "#6857bd", "#433685"],
    candy: ["#ffc2dd", "#ff7fb6", "#d9508e", "#9c2f63"], wrapper: ["#ffffff", "#e9f3ff", "#b8c8e8", "#7d8db0"], hanky: ["#ffffff", "#f1f4ff", "#c9d0ec", "#8890b8"], pebble: ["#c9cdd6", "#9aa0ad", "#6d7280", "#474b57"], booger: ["#c8f09a", "#9ad46a", "#6aa84a", "#3f6e30"],
    club: ["#bd8250", "#8f5a33", "#663d24", "#43261a"], clubGrip: ["#e2c48e", "#c09a64", "#8a6a42", "#55402a"], clubKnot: ["#7a4a2a", "#5e3820", "#45281a", "#2e1a10"], rag: ["#f3ead4", "#d8caa8", "#a8987a", "#6e624f"],
    // Dawnbringer (the sword): bright steel with a fuller, a gold sun crossguard, a leather grip, an amber pommel gem, its
    // scabbard; and the enchanted blade (a gold-to-white core, an ember-orange edge)
    swSteel: ["#f6f9ff", "#cdd6e8", "#8f9cb8", "#4e5874"], swFuller: ["#dbe4f4", "#a6b2cc", "#6f7c9a", "#3c4560"], swGold: ["#fff0a8", "#f2c14a", "#b8862c", "#6e4a1c"],
    swGrip: ["#b98454", "#8a5a30", "#5e3a20", "#3a2414"], swGem: ["#ffe08a", "#ff9a3c", "#c8582a", "#7a2c14"], swSheath: ["#9a6440", "#6e4028", "#4c2a1c", "#2e1810"],
    swGlow: ["#ffffff", "#fffbe6", "#fff0b0", "#ffd27a"], swEmber: ["#ffe2a0", "#ffb04a", "#ff8a3c", "#d0541e"],
    eye: "#1d1630", white: "#ffffff", mouth: "#7c2d3c", tongue: "#ff8fa3", teeth: "#fffaf0", blush: "#ffa2ad", tear: "#9fdcff", brow: "#5a3122", lid: "#d98d74",
    smear: "#fff6dc",
  };
  const pack = (c, a = 255) => ((a << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  const MAT = {}; let MATN = [];
  function buildMats() {
    MATN = []; for (const k of Object.keys(MAT)) delete MAT[k];
    for (const [k, v] of Object.entries(PAL)) if (Array.isArray(v)) { MAT[k] = MATN.length; MATN.push({ name: k, tones: v.map((h) => pack(hexN(h))) }); }
  }
  buildMats();
  const C = (h) => pack(hexN(h));

  // ---------------------------------------------------------------------------------------------- vectors
  const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mulS = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerp3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  // rotation matrices (row major, 9 numbers)
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const mm = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
  const mv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---------------------------------------------------------------------------------------------- the body's measures
  const BODY = {
    pelvisY: 13, hipX: 2.5, thigh: 6.3, shin: 5.6, ankleH: 1.5,
    shoulderY: 9.0, shoulderX: 5.0, upperArm: 4.7, foreArm: 4.2,
    neckY: 11.6, headUp: 8.2, head: [9.2, 8.8, 8.4],
  };
  // a full pose from a partial one
  function pose(o = {}) {
    const d = {
      y: 0, sx: 1, sy: 1, x: 0,                                  // pelvis drop/raise, squash & stretch, shift sideways
      rot: [0, 0, 0], rotY: 7, off: [0, 0, 0],                   // the whole body turned (lying down: pitch -PI/2) about a point rotY up, then moved
      lean: 0, twist: 0, side: 0,                                // the upper body: forward, turn, tilt
      head: [0, 0, 0],                                           // pitch (down +), yaw (to its left +), roll
      armL: { hand: [1.9, -8.2, 0.6], fist: 0, elbow: 0 }, armR: { hand: [1.9, -8.2, 0.6], fist: 0, elbow: 0 },
      legL: { foot: [0.2, 0, 0.3], toe: 0, knee: 0 }, legR: { foot: [0.2, 0, 0.3], toe: 0, knee: 0 },
      hair: [0, 0, 0], hem: [0, 0], hemLift: 0, tail: [0, 0, 0],   // secondary motion: hair, the tunic's hem, the belt and bandana ends
      face: "smirk", eyes: null, mouth: null, brows: null, blush: false, tears: false,
      smear: null, look: [0, 0],
    };
    const out = { ...d, ...o };
    for (const k of ["armL", "armR", "legL", "legR"]) out[k] = { ...d[k], ...(o[k] ?? {}) };
    return out;
  }

  // ---------------------------------------------------------------------------------------------- two-bone IK
  function ik(S, T, a, b, pole) {
    let D = sub(T, S); let d = len(D);
    const maxd = a + b - 0.05; if (d > maxd) { D = mulS(norm(D), maxd); d = maxd; }
    if (d < 0.5) d = 0.5;
    const dir = norm(D), along = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - along * along));
    let p = sub(pole, mulS(dir, dot(pole, dir))); if (len(p) < 1e-4) p = [0, 0, 1]; p = norm(p);
    const J = add(add(S, mulS(dir, along)), mulS(p, h));
    return { J, E: add(S, mulS(dir, d)) };
  }

  // ---------------------------------------------------------------------------------------------- the rasterizer
  function makeBuf() { return { d: new Float32Array(W * H).fill(-1e9), m: new Int16Array(W * H).fill(-1), t: new Uint8Array(W * H), g: new Int16Array(W * H).fill(-1), c: new Uint32Array(W * H) }; }
  const L = norm([-0.5, 0.78, 0.55]);          // the light: up, left, toward the camera (world: X right, H up, T toward camera)
  const VIEW = [0, SP, CP];
  // the camera transform: body point → world (X, H, T) for a facing angle
  function camera(phi, sx, sy, rot = [0, 0, 0], rotY = 7, off = [0, 0, 0]) {
    const cf = Math.cos(phi), sf = Math.sin(phi);
    const any = rot[0] || rot[1] || rot[2], RM = any ? mm(Ry(rot[1]), mm(Rx(rot[0]), Rz(rot[2]))) : I3;
    const body = (p) => (any ? add(mv(RM, [p[0], p[1] - rotY, p[2]]), [off[0], rotY + off[1], off[2]]) : p);
    return {
      world(p) { p = body(p); const x = p[0] * sx, y = p[1] * sy, z = p[2] * sx; return [-x * cf + z * sf, y, x * sf + z * cf]; },
      wn(n) { if (any) n = mv(RM, n); return [-n[0] * cf + n[2] * sf, n[1], n[0] * sf + n[2] * cf]; },
      screen(w) { return [w[0], -w[1] * CP + w[2] * SP, w[2] * CP + w[1] * SP]; },
    };
  }
  // one sample: body-space point p and normal n, material, group, highlight allowed, tone bias
  function splat(B, cam, p, n, mat, grp, opt) {
    const w = cam.world(p), s = cam.screen(w);
    const x = Math.floor(s[0] + AX), y = Math.floor(s[1] + AY);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x, dep = s[2] + (opt?.dbias ?? 0) + (HANDOVER && dist2(p, HANDOVER.c) < HANDOVER.r2 ? HANDOVER.b : 0);
    if (dep <= B.d[i]) return;
    B.d[i] = dep; B.m[i] = mat; B.g[i] = grp;
    if (PICK) { PICK.p[i * 3] = p[0]; PICK.p[i * 3 + 1] = p[1]; PICK.p[i * 3 + 2] = p[2]; }   // (the pick buffer, C7.6: only when asked)
    const wn = cam.wn(n);
    let k = dot(norm(wn), L) + (opt?.bias ?? 0);
    B.t[i] = k > (opt?.hi ?? 0.6) ? 0 : k > -0.12 ? 1 : 2;
  }
  // (a hand drawn over everything round it, e.g. over his head, gripping a sword raised overhead: armX.over, render)
  let HANDOVER = null;
  // (per-character data for this render, creator C7: OF the outfit being drawn; PICK the pick buffer when asked)
  let OF = null, PICK = null;
  const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  // an ellipsoid-ish blob: centre c, radii r, a frame M (to body space), material fn(u: [-1..1]^3 unit point) → mat|null
  function blob(B, cam, c, r, M, matFn, grp, opt) {
    const rmax = Math.max(r[0], r[1], r[2]);
    const nv = Math.max(6, Math.ceil(Math.PI * rmax / STEP));
    for (let iv = 0; iv <= nv; iv++) {
      const v = -Math.PI / 2 + Math.PI * iv / nv, cv = Math.cos(v), sv = Math.sin(v);
      const nu = Math.max(6, Math.ceil(2 * Math.PI * rmax * cv / STEP));
      for (let iu = 0; iu < nu; iu++) {
        const u = 2 * Math.PI * iu / nu, unit = [cv * Math.sin(u), sv, cv * Math.cos(u)];
        const sh = opt?.shape ? opt.shape(unit) : 1;
        const lp = [unit[0] * r[0] * sh, unit[1] * r[1] * sh, unit[2] * r[2] * sh];
        const mat = matFn(unit, lp); if (mat == null) continue;
        const ln = norm([unit[0] / r[0], unit[1] / r[1], unit[2] / r[2]]);
        splat(B, cam, add(c, mv(M, lp)), mv(M, ln), mat, grp, opt);
      }
    }
  }
  // a tapered capsule from a (radius ra) to b (radius rb); matFn(t 0..1 along, ang around (0 = toward 'front')) → mat
  function capsule(B, cam, a, b, ra, rb, matFn, grp, front = [0, 0, 1], opt) {
    const D = sub(b, a), Lg = len(D); if (Lg < 0.01) return;
    const ax = mulS(D, 1 / Lg);
    let f = sub(front, mulS(ax, dot(front, ax))); if (len(f) < 1e-3) f = Math.abs(ax[1]) < 0.9 ? sub([0, 1, 0], mulS(ax, ax[1])) : [1, 0, 0]; f = norm(f);
    const sd = cross(ax, f);
    const nt = Math.max(2, Math.ceil(Lg / STEP));
    for (let it = 0; it <= nt; it++) {
      const t = it / nt, r = lerp(ra, rb, t), cpt = add(a, mulS(D, t));
      const na = Math.max(8, Math.ceil(2 * Math.PI * r / STEP));
      const slope = (ra - rb) / Lg;
      for (let ia = 0; ia < na; ia++) {
        const ang = 2 * Math.PI * ia / na, dirv = add(mulS(f, Math.cos(ang)), mulS(sd, Math.sin(ang)));
        const mat = matFn(t, ang); if (mat == null) continue;
        splat(B, cam, add(cpt, mulS(dirv, r)), norm(add(dirv, mulS(ax, slope))), mat, grp, opt);
      }
    }
    // round ends
    for (const [c, r, t] of [[a, ra, 0], [b, rb, 1]]) {
      const mat = matFn(t, 0); if (mat == null || r < 0.3) continue;
      blob(B, cam, c, [r, r, r], I3, () => matFn(t, 0), grp, opt);
    }
  }

  // ---------------------------------------------------------------------------------------------- the face stamps
  // d dark · w white · m mouth · t tongue · T teeth · k blush · q tear · b brow · s lid (skin shadow)
  const EYES = {
    open: ["wd", "dd", "dd"], openN: ["d", "d", "d"],
    look: ["dw", "dd", "dd"],
    excited: ["wd", "dw", "dd"], excitedN: ["d", "w", "d"],
    blink: ["..", "..", "dd"], blinkN: [".", ".", "d"],
    happy: [".d.", "d.d", "..."], happyN: ["d.", ".d", ".."],
    sleep: ["...", "d.d", ".d."], sleepN: ["..", "d.", ".d"],
    tired: ["ss", "dd", "wd"], tiredN: ["s", "d", "d"],
    angry: ["dd", "wd"], angryN: ["d", "d"],
    sad: ["wd", "dd", "dd"], sadN: ["d", "d", "d"],
    cry: ["...", "ddd", ".q."], cryN: ["..", "dd", "q."],
    wince: ["d..", ".dd", "d.."], winceN: ["d.", ".d", "d."],
    wide: [".d.", "dwd", ".d."], wideN: ["d", "d", "d"],
    // wonder: big round shiny eyes (a sparkle top-left, a small one bottom-right)
    wonder: [".dd.", "dwwd", "dwdd", "dddw", ".dd."], wonderN: ["d", "w", "d", "d"],
    up: ["dw", "dd", ".."], upN: ["d", "d", "."],
    // peek: one eye cracked open under a heavy lid, the pupil glancing up and to the side, back over his shoulder (the
    // bedroom cutscene; the owner: the pupil one pixel to the right, so he reads as looking to the side)
    peek: ["dd", "wd", "ww"], peekN: ["d", "d", "w"],
    // (the bedroom cutscene's set) startle: wide white eyes, a small pupil in the middle · worry: a heavy lid, the pupil
    // glancing to the screen's left (out of the window behind him)
    startle: ["www", "wdw", "www"], startleN: ["d", "d", "d"],
    worry: ["dd", "dw", "dw"], worryN: ["d", "d", "d"],
    // scared (the bedroom cutscene, rolled over and awake): the startle eye, both open, the pupil glancing L (screen
    // left) and UL (up over his shoulder, toward the window); Lo: the lower eye, squashed a row by the pillow; never
    // mirrored, so both pupils look the same way
    scared: ["www", "wdw", "www"], scaredL: ["www", "dww", "www"], scaredUL: ["dww", "www", "www"],
    scaredHalf: ["sss", "wdw", "www"], scaredBlink: ["...", "ddd", "..."],
    scaredLo: ["www", "wdw", "..."], scaredLoL: ["www", "dww", "..."], scaredLoUL: ["dww", "www", "..."], scaredLoHalf: ["sss", "wdw", "..."],
  };
  const MOUTHS = {
    smirk: ["...m", "mmm."], smirkN: [".m", "m."],
    smile: ["m..m", ".mm."], smileN: ["m.", ".m"],
    grin: ["mmmm", "mttm", ".mm."], grinN: ["mm", "tm", "m."],
    closed: [".mm."], closedN: ["m"],
    talk1: [".mm.", ".mm."], talk1N: ["m", "m"],
    talk2: ["mmmm", "mttm", ".mm."], talk2N: ["mm", "tm", "m."],
    talk3: [".mm.", "mttm", "mttm", ".mm."], talk3N: ["m.", "tm", "tm", "m."],
    o: [".m.", "m.m", ".m."], oN: ["m", "m"],
    frown: [".mm.", "m..m"], frownN: [".m", "m."],
    wobble: ["m.m.", ".m.m"], wobbleN: ["m.", ".m"],
    yawn: [".mm.", "mttm", "mttm", "mttm", ".mm."], yawnN: ["m.", "tm", "tm", "m."],
    grit: ["mmmm", "mTTm", "mmmm"], gritN: ["mm", "Tm", "mm"],
    shout: ["mmmm", "mttm", "mttm", ".mm."], shoutN: ["mm", "tm", "tm", "m."],
    flat: ["mmm"], flatN: ["mm"],
    pout: [".m.", "m.m"], poutN: ["m", "m"],
    hum: [".m.", ".m."], humN: ["m", "m"],
    tongue: [".mm.", "mttm", ".tt."], tongueN: ["m.", "tt"],
    // bubblegum (gum.js): the jaw working side to side, lips round on the gum, a pink splat after a pop (g/G = gum pinks)
    chew1: ["mmm.", ".mm."], chew1N: ["m.", "m."], chew2: [".mmm", ".gm."], chew2N: ["mg"],
    gumBlow: [".mm.", "mggm", ".mm."], gumBlowN: ["mg", "m."],
    gumSplat: [".gg.gg.", "gGggGgg", "ggmmmgG", ".gGg.g."], gumSplatN: [".g.", "gGg", "gmg", ".g."],
  };
  const BROWS = {   // for the eye on the screen's left; mirrored for the other
    angry: ["bb.", "..b"], sad: ["..b", "bb."], up: ["bbb", "..."], flat: ["bbb"], worried: [".bb", "b.."],
  };
  // expression presets: eyes, mouth, brows, blush, tears
  const FACES = {
    smirk: { eyes: "open", mouth: "smirk" },
    neutral: { eyes: "open", mouth: "closed" },
    happy: { eyes: "happy", mouth: "grin", blush: true },
    smile: { eyes: "open", mouth: "smile", blush: true },
    excited: { eyes: "excited", mouth: "grin", blush: true, brows: "up" },
    sad: { eyes: "sad", mouth: "frown", brows: "sad" },
    angry: { eyes: "angry", mouth: "grit", brows: "angry", blushRed: true },
    cry: { eyes: "cry", mouth: "wobble", brows: "sad", tears: true },
    tired: { eyes: "tired", mouth: "flat", brows: "worried" },
    yawn: { eyes: "sleep", mouth: "yawn", brows: "up" },
    sleep: { eyes: "sleep", mouth: "closed", blush: true },
    grit: { eyes: "angry", mouth: "flat", brows: "angry" },
    shout: { eyes: "angry", mouth: "shout", brows: "angry" },
    oof: { eyes: "wince", mouth: "o", brows: "worried" },
    o: { eyes: "wide", mouth: "o", brows: "up" },
    listen: { eyes: "open", mouth: "o", brows: "up" },
    think: { eyes: "up", mouth: "pout", brows: "worried" },
    hum: { eyes: "happy", mouth: "hum", blush: true },
    wonder: { eyes: "wonder", mouth: "o", brows: "up", blush: true },
    dizzy: { eyes: "wince", mouth: "wobble", brows: "worried" },
  };

  // ---------------------------------------------------------------------------------------------- gear: swappable layers
  // Each slot holds a builder: (ctx) → draws its shapes. ctx: { B, cam, frames, pose, mat, grp }. New outfits, hats,
  // backpacks, gloves and held things register here later; the peasant is the only outfit for now.
  const PropShapes = {};
  const Gear = {
    slots: ["body", "hair", "neck", "hat", "back", "hands", "held", "face"],
    items: {},
    register(slot, id, def) { (this.items[slot] ??= {})[id] = def; return def; },
    get(slot, id) { return this.items[slot]?.[id] ?? null; },
  };
  let SKIN = 0;   // the skin material for this render (an outfit can swap it: a red face, an older complexion)
  const OUTFITS = { peasant: { body: "peasant", hair: "messy", neck: "bandana", hat: null, back: null, hands: null, held: null } };

  // groups (for inner lines): which shapes count as one piece
  const G = { legB: 1, legF: 2, torso: 3, armB: 4, armF: 5, head: 6, hair: 7, neck: 8, gear: 9, tail: 10, smear: 11, footB: 12, footF: 13 };

  // ---- the peasant: trousers, shoes, the burlap tunic with a rope belt, rolled sleeves
  Gear.register("body", "peasant", {
    legs(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.legF : G.legB, gf = side.front ? G.footF : G.footB;
      const patchKnee = side.name === "R";
      capsule(B, cam, P.hip, P.knee, 2.15, 1.85, (t, ang) => {
        const front = Math.cos(ang);
        if (patchKnee && t > 0.72 && front > 0.25) return MAT.patch;
        return MAT.trousers;
      }, g, P.kneeFront);
      capsule(B, cam, P.knee, P.ankle, 1.85, 1.5, (t, ang) => {
        if (t > 0.78) return MAT.cuff;
        if (patchKnee && t < 0.22 && Math.cos(ang) > 0.25) return MAT.patch;
        return MAT.trousers;
      }, g, P.kneeFront);
      // the shoe: a little rounded wedge pointing where the foot points
      const fM = P.footM;
      blob(B, cam, add(P.ankle, mv(fM, [0, -0.45, 1.05])), [1.65, 1.15, 2.35], fM, (u) => (u[2] > 0.55 && u[1] > 0.1 ? MAT.shoes : MAT.shoes), gf, { shape: (u) => (u[1] < -0.4 ? 0.92 : 1) });
    },
    torso(ctx, T) {
      const { B, cam, pose: p } = ctx;
      // rings from the hem up to the shoulders: [height above the pelvis, half width, half depth]
      const R = [[-4.6, 6.0, 4.6], [-3.4, 5.4, 4.2], [-1.6, 4.85, 3.65], [0.2, 4.55, 3.4], [1.4, 4.6, 3.45], [3.6, 5.05, 3.65], [5.8, 5.3, 3.65], [7.6, 5.25, 3.5], [8.8, 4.7, 3.2], [9.7, 3.6, 2.7], [10.4, 2.4, 2.1], [10.9, 1.2, 1.3]];
      const hemY = R[0][0], sway = p.hem, lift = p.hemLift;
      const nring = Math.ceil((R[R.length - 1][0] - hemY) / STEP);
      const at = (h) => { let i = 0; while (i < R.length - 2 && R[i + 1][0] < h) i++; const a = R[i], b = R[i + 1], k = smooth(0, 1, (h - a[0]) / (b[0] - a[0])) * 0.5 + 0.5 * ((h - a[0]) / (b[0] - a[0])); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), (b[1] - a[1]) / (b[0] - a[0])]; };
      for (let ir = 0; ir <= nring; ir++) {
        const h = hemY + ir * STEP;
        const [rx, rz, slope] = at(h);
        const below = Math.max(0, (0.6 - h) / 5.2);              // the skirt below the belt sways
        const ox = sway[0] * below * below * 1.4, oz = sway[1] * below * below * 1.4;
        const na = Math.max(10, Math.ceil(2 * Math.PI * Math.max(rx, rz) / STEP));
        for (let ia = 0; ia < na; ia++) {
          const a = 2 * Math.PI * ia / na, ca = Math.cos(a), sa = Math.sin(a);
          // the hem: frayed, a notch on its left, lifted at the front when kicking
          const hemAt = hemY + 0.35 * Math.max(0, Math.sin(a * 7 + 1)) + (Math.abs(Math.sin(a * 0.5 - 1.9)) < 0.08 ? 0.9 : 0) + lift * Math.max(0, ca) * 2.6;
          if (h < hemAt) continue;
          let mat = MAT.burlap;
          if (h > 0.0 && h < 1.5) mat = (Math.floor(a * 7 + (h > 0.75 ? 0.5 : 0)) % 2) ? MAT.rope : MAT.ropeDk;   // the rope belt, twisted
          else if (h >= 8.4 && ca > 0.55 && Math.abs(sa) < (h - 8.2) * 0.55) mat = MAT.skin;   // the V neck
          const lp = [sa * rx + ox, h, ca * rz + oz];
          const n = norm([sa / rx, slope * 0.45 + (h > 6 ? 0.15 : 0), ca / rz]);   // (the flared skirt faces down a little: darker; the chest catches the light)
          splat(B, cam, mv(T.M, lp).map((v, i) => v + T.o[i]), mv(T.M, n), mat, G.torso, mat === MAT.rope ? { hi: 0.45 } : undefined);
        }
      }
      // the belt's knot and its two dangling ends (they swing behind the motion)
      const knot = [-2.6, 0.7, 3.3];
      blob(B, cam, add(T.o, mv(T.M, knot)), [1.1, 1.0, 0.9], T.M, () => MAT.rope, G.tail, { hi: 0.4 });
      for (const [dx, l] of [[-0.5, 3.2], [0.6, 2.6]]) {
        const a = add(T.o, mv(T.M, [knot[0] + dx, knot[1] - 0.4, knot[2] + 0.2]));
        const b = add(a, [p.tail[0] * 1.5 + dx * 0.3, -l + Math.abs(p.tail[1]) * 0.5, p.tail[2] * 1.5 + 0.2]);
        capsule(B, cam, a, b, 0.55, 0.45, (t) => (t > 0.85 ? MAT.roll : MAT.rope), G.tail);
      }
    },
    arm(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.armF : G.armB;
      capsule(B, cam, P.sh, P.el, 1.75, 1.45, (t) => (t < 0.48 ? MAT.burlapDk : t < 0.7 ? MAT.roll : MAT.skin), g, P.elbowFront);
      capsule(B, cam, P.el, P.wr, 1.4, 1.15, () => MAT.skin, g, P.elbowFront);
      const r = P.fist ? 1.75 : 1.5;
      blob(B, cam, add(P.wr, mulS(norm(sub(P.wr, P.el)), r * 0.7)), [r, r * 0.95, r], I3, () => MAT.skin, g);
    },
  });

  // ---- messy, side-swept hair with a cowlick
  const TUFTS = [   // [unit point on the head, direction, length, base radius]
    [[0.1, 0.98, -0.15], [0.25, 1, -0.55], 4.4, 1.7],     // the cowlick at the crown
    [[-0.45, 0.85, 0.25], [-0.6, 0.75, 0.25], 3.3, 1.8],
    [[0.62, 0.75, 0.1], [0.85, 0.55, -0.05], 3.1, 1.75],
    [[-0.2, 0.7, -0.68], [-0.25, 0.25, -1], 3.2, 1.8],
    [[0.45, 0.55, -0.7], [0.45, 0.05, -1], 3.0, 1.7],
    [[-0.78, 0.3, -0.45], [-0.9, -0.25, -0.5], 2.8, 1.6],
    [[0.82, 0.2, -0.4], [0.9, -0.35, -0.45], 2.6, 1.5],
    [[0.0, 0.25, -0.95], [0.0, -0.55, -0.8], 2.8, 1.7],
    [[-0.05, 0.66, 0.74], [-0.85, -0.5, 0.12], 3.2, 1.6],   // the side-swept fringe, over its left brow
    [[0.38, 0.66, 0.62], [-0.45, -0.85, 0.1], 2.2, 1.35],
  ];
  Gear.register("hair", "messy", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx;
      const r = BODY.head;
      // the cap: a shell a little bigger than the skull, down to a hairline (high at the forehead, low at the nape)
      blob(B, cam, Hd.c, [r[0] + 0.7, r[1] + 0.8, r[2] + 0.7], Hd.M, (u) => {
        const az = Math.atan2(u[0], u[2]);                  // 0 = the face
        const A = Math.abs(az);                              // 0 front … PI back
        let line = A < 1.05 ? 0.58 : A < 1.75 ? lerp(0.58, 0.18, smooth(1.05, 1.5, A)) : lerp(0.18, -0.62, smooth(1.75, 2.6, A));
        if (A > 1.2 && A < 1.75 && u[2] > -0.1 && Math.abs(u[0]) > 0.86) line = Math.min(line, -0.05);   // sideburns, in front of the ears
        if (Math.cos(az) > 0.3) line -= 0.16 * smooth(0.1, -0.7, u[0]);                          // the fringe sweeps to its left
        line += 0.07 * Math.sin(az * 9 + 0.6);                                                   // ragged
        return u[1] > line ? MAT.hair : null;
      }, G.hair, { hi: 0.42, shape: (u) => 1 + 0.05 * Math.sin(u[0] * 9) * Math.max(0, u[1]) });
      // the tufts: their tips lag behind the head's motion
      for (const [u0, d0, l, rb] of TUFTS) {
        const base = add(Hd.c, mv(Hd.M, [u0[0] * (r[0] + 0.3), u0[1] * (r[1] + 0.3), u0[2] * (r[2] + 0.3)]));
        const dir = norm(mv(Hd.M, d0));
        const tip = add(add(base, mulS(dir, l)), mulS(p.hair, 1 + l * 0.15));
        capsule(B, cam, base, tip, rb, 0.35, () => MAT.hair, G.hair, [0, 1, 0], { hi: 0.42 });
      }
    },
  });

  // ---- the bandana: a soft roll round the neck, knotted at its right with two short ends
  Gear.register("neck", "bandana", {
    draw(ctx, T) {
      const { B, cam, pose: p } = ctx;
      const y = 10.0, n = Math.ceil(2 * Math.PI * 4 / STEP);
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * i / n, c = [Math.sin(a) * 3.2, y - 0.35 * Math.cos(a), Math.cos(a) * 2.6];
        blob(B, cam, add(T.o, mv(T.M, c)), [1.25, 1.1, 1.25], T.M, () => MAT.bandana, G.neck, { hi: 0.5 });
      }
      // a small point hanging at the front, and the knot's two ends at its right shoulder, fluttering behind
      const tip = add(T.o, mv(T.M, [0.6, y - 2.8, 2.9]));
      capsule(B, cam, add(T.o, mv(T.M, [0.3, y - 0.5, 2.7])), tip, 1.5, 0.45, () => MAT.bandana, G.neck, [0, 0, 1], { hi: 0.5 });
      const k = add(T.o, mv(T.M, [3.0, y + 0.2, -1.4]));
      blob(B, cam, k, [1.0, 1.0, 1.0], I3, () => MAT.bandana, G.neck);
      for (const [d, l] of [[[0.9, -0.3, -0.9], 2.6], [[0.4, -0.9, -0.7], 2.2]]) {
        const e = add(add(k, mulS(norm(mv(T.M, d)), l)), mulS(p.tail, 1.3));
        capsule(B, cam, k, e, 0.75, 0.4, () => MAT.bandana, G.neck);
      }
    },
  });

  // ---------------------------------------------------------------------------------------------- weapons and tools
  // Data-driven: each one says how it's built (a handle and a head) so a shovel or a pitchfork is a few lines later.
  const Weapons = {
    shapes: {
      // a cartoon caveman club: a knob at the butt, a twine-wrapped grip with dark bands, a shaft that flares into a big
      // round knobbly head (about 2.5× the grip's width). Distances run along the club from the hand (the grip point).
      club: { butt: -1.6, gripTo: 2.3, rGrip: 0.95, bands: [0.2, 0.55, 0.9], flareTo: 5.8, rFlare: 1.6, head: 8.6, rHead: [2.8, 3.3], tip: 11.9,
        knobs: [[0.25, 1, 0.2, 1.05], [-0.3, -1, 0.35, 0.95], [0.5, 0.15, -1, 0.9], [-0.05, -0.2, 1, 0.85]],          // [along, side, up, radius] on the head
        knots: [[0.1, 0.55, 0.85], [-0.45, -0.75, -0.5]],                                                                   // dark knot spots on the head
        mat: "club", grip: "clubGrip", knot: "clubKnot" },
      // Dawnbringer: a short hero's sword sized for him. The grip point is his fist; the blade runs along `dir` from it.
      // On his back: in its scabbard, from behind his right shoulder down to his left hip, the hilt showing over the
      // shoulder. w.glow (0..1): the enchanted blade (a gold-white core, ember-orange edges).
      sword: {
        draw(ctx, w, sk) {
          const { B, cam } = ctx, T = sk.T, back = w.at === "back";
          let grip, axis;
          if (back) { grip = add(T.o, mv(T.M, [7.2, 12.2, -3.0])); axis = norm(mv(T.M, [-0.72, -1, 0.04])); }   // (out over the shoulder: from the front, the hilt peeks up beside his neck, so he visibly still has it)
          else { const s = sk.sides.R, fwd = norm(sub(s.wr, s.el)); grip = add(s.wr, mulS(fwd, 1.2)); const d = w.dir ?? [0.25, -0.75, 0.6]; axis = norm(mv(T.M, [d[0], d[1], d[2]])); }
          // (w.over: drawn over everything round it, e.g. raised over his head; w.scale: a bigger sword for a big moment)
          const ob = back ? 0 : w.over > 0 ? w.over : 0, S = back ? 1 : w.scale > 0 ? w.scale : 1;
          const at = (d) => add(grip, mulS(axis, d * S));
          let side = cross(axis, [0, 1, 0]); if (len(side) < 0.25) side = cross(axis, [0, 0, -1]); side = norm(side);   // (straight up: the flat of the blade and the crossguard face front)
          const nrm = norm(cross(side, axis)), M = [side[0], axis[0], nrm[0], side[1], axis[1], nrm[1], side[2], axis[2], nrm[2]];
          const g = back ? G.torso : G.gear, held = back ? 0 : -1.2 + ob, glow = w.glow ?? 0;
          const steel = MAT[glow > 0.5 ? "swGlow" : "swSteel"], fuller = MAT[glow > 0.5 ? "swGlow" : glow > 0.15 ? "swEmber" : "swFuller"], edge = MAT[glow > 0.5 ? "swEmber" : "swSteel"];
          // pommel (gold cap, the amber gem), the leather grip with its bands, the sun crossguard
          blob(B, cam, at(-2.5), [0.95, 0.95, 0.95], I3, () => MAT.swGem, g, { hi: 0.6, dbias: held });
          blob(B, cam, at(-1.95), [0.8, 0.45, 0.8], M, () => MAT.swGold, g, { hi: 0.5, dbias: held });
          capsule(B, cam, at(-1.7), at(1.0), 0.62, 0.62, (t) => (Math.abs(t - 0.33) < 0.1 || Math.abs(t - 0.7) < 0.1 ? MAT.swGold : MAT.swGrip), g, nrm, { hi: 0.4, dbias: held });
          capsule(B, cam, add(at(1.45), mulS(side, -2.7 * S)), add(at(1.45), mulS(side, 2.7 * S)), 0.6 * S, 0.6 * S, () => MAT.swGold, g, nrm, { hi: 0.5, dbias: ob });
          for (const k of [-1, 1]) blob(B, cam, add(at(1.6), mulS(side, k * 2.9 * S)), [0.62 * S, 0.75 * S, 0.62 * S], M, () => MAT.swGold, g, { hi: 0.5, dbias: ob });
          blob(B, cam, at(1.55), [1.15 * S, 0.8 * S, 0.75], M, (u) => (Math.abs(u[0]) < 0.4 && Math.abs(u[1]) < 0.5 ? MAT.swGem : MAT.swGold), g, { hi: 0.55, dbias: ob });
          if (back) {
            // the scabbard: leather, a gold throat and a gold chape at the tip
            for (let i = 0; i <= 8; i++) { const d = 2.3 + i * 1.5, wdt = 1.25 - i * 0.04; blob(B, cam, at(d), [wdt, 0.95, 0.55], M, () => (i === 0 || i === 8 ? MAT.swGold : MAT.swSheath), g, { hi: 0.35 }); }
            return { tip: at(14.4), grip };
          }
          // the blade: flat, a fuller down its middle, tapering to the point
          const L0 = 2.0, L1 = 14.6, n = 11;
          for (let i = 0; i <= n; i++) {
            const k = i / n, d = L0 + (L1 - L0) * k, wdt = 1.05 * (k < 0.8 ? 1 - 0.12 * k : (1 - k) * 4.4) + 0.12;
            blob(B, cam, at(d), [wdt * S, 0.85 * S, 0.32], M, (u) => (Math.abs(u[0]) < 0.32 && k < 0.78 ? fuller : Math.abs(u[0]) > 0.82 ? edge : steel), g, { hi: glow > 0.5 ? 0.1 : 0.55, dbias: ob });
          }
          return { tip: at(L1 + 0.4), grip };
        },
      },
    },
    draw(ctx, w, sk) {
      const sh = this.shapes[w.kind]; if (!sh) return;
      if (sh.draw) return sh.draw(ctx, w, sk);
      const { B, cam } = ctx, T = sk.T;
      let grip, axis;
      if (w.at === "back") {
        grip = add(T.o, mv(T.M, [-2.6, 3.6, -3.9])); axis = norm(mv(T.M, [0.55, 1, -0.12]));
      } else {
        const s = sk.sides.R, fwd = norm(sub(s.wr, s.el));
        grip = add(s.wr, mulS(fwd, 1.5));
        const d = w.dir ?? [0.15, -0.55, 1];
        axis = norm(mv(T.M, [d[0], d[1], d[2]]));
      }
      const at = (d) => add(grip, mulS(axis, d));
      const g = w.at === "back" ? G.torso : G.gear, held = w.at === "back" ? 0 : -1.2;
      const wood = MAT[sh.mat], wrap = MAT[sh.grip], dark = MAT[sh.knot];
      // the butt knob, the wrapped grip (its dark bands) and the shaft flaring out toward the head
      blob(B, cam, at(sh.butt), [sh.rGrip + 0.3, sh.rGrip + 0.3, sh.rGrip + 0.3], I3, () => wood, g, { hi: 0.4, dbias: held });
      capsule(B, cam, at(sh.butt + 0.3), at(sh.gripTo), sh.rGrip, sh.rGrip, (t) => (sh.bands.some((b) => Math.abs(t - b) < 0.11) ? dark : wrap), g, [0, 0, 1], { hi: 0.4, dbias: held });
      capsule(B, cam, at(sh.gripTo), at(sh.flareTo), sh.rGrip + 0.05, sh.rFlare, () => wood, g, [0, 0, 1], { hi: 0.4, dbias: held * 0.5 });
      // the head: an egg along the club, in a frame (side, axis, up) so it turns with the swing
      let side = cross(axis, [0, 0, 1]); if (len(side) < 0.2) side = cross(axis, [1, 0, 0]); side = norm(side);
      const up2 = norm(cross(side, axis)), M = [side[0], axis[0], up2[0], side[1], axis[1], up2[1], side[2], axis[2], up2[2]];
      const hc = at(sh.head), [rw, rl] = sh.rHead;
      const knots = sh.knots.map(([y, x, z]) => norm([x, y, z]));
      blob(B, cam, hc, [rw, rl, rw], M, (u) => (knots.some((k) => dot(u, k) > 0.94) ? dark : wood), g, { hi: 0.45 });
      for (const [y, x, z, r] of sh.knobs) { const u = norm([x, y, z]); blob(B, cam, add(hc, mv(M, [u[0] * rw * 0.95, u[1] * rl * 0.95, u[2] * rw * 0.95])), [r, r, r], I3, () => wood, g, { hi: 0.4 }); }
      return { tip: at(sh.tip), grip };
    },
  };

  // ---------------------------------------------------------------------------------------------- the skeleton
  function skeleton(p, phi = 0) {
    const pel = [p.x, BODY.pelvisY + p.y, 0];
    const Mt = mm(Ry(p.twist), mm(Rx(p.lean), Rz(p.side)));
    const Mp = Ry(p.twist * 0.35);
    const T = { o: pel, M: Mt };
    const sides = {};
    for (const [name, sgn] of [["L", -1], ["R", 1]]) {
      // the leg: hip → knee → ankle, the knee pointing forward (and a little out)
      const lg = p["leg" + name];
      const hip = add(pel, mv(Mp, [sgn * BODY.hipX, -0.8, 0]));
      const ft = lg.foot;
      const ankle = [p.x * 0.3 + sgn * (BODY.hipX + ft[0]), ft[1] + BODY.ankleH, ft[2]];
      const kp = norm([sgn * (0.18 + (lg.knee || 0)), 0.1, 1]);
      const { J: knee, E: ank } = ik(hip, ankle, BODY.thigh, BODY.shin, mv(Mp, kp));
      const footM = mm(Ry(sgn * 0.12 + p.twist * 0.25), Rx(-(lg.toe || 0)));
      // the arm: shoulder → elbow → wrist, the elbow pointing back and out
      const am = p["arm" + name];
      const sh = add(pel, mv(Mt, [sgn * BODY.shoulderX, BODY.shoulderY, -0.2]));
      const hand = add(sh, mv(Mt, [sgn * am.hand[0], am.hand[1], am.hand[2]]));
      const ep = norm(mv(Mt, [sgn * (0.55 + (am.elbow || 0)), -0.35, -1]));
      // (am.reach > 1: a cartoon cheat, the arm stretched to reach, e.g. both hands up over his big head)
      const rch = am.reach > 1 ? am.reach : 1;
      const { J: el, E: wr } = ik(sh, hand, BODY.upperArm * rch, BODY.foreArm * rch, ep);
      sides[name] = { hip, knee, ankle: ank, footM, kneeFront: mv(Mp, [0, 0, 1]), sh, el, wr, elbowFront: mv(Mt, [0, 0, -1]), fist: am.fist, sgn, over: am.over > 0 ? am.over : 0 };
    }
    // the head: from the top of the neck, its own pitch/yaw/roll on top of the body's
    const neck = add(pel, mv(Mt, [0, BODY.neckY, 0.3]));
    // (a pixel-art cheat: in side views the head turns a little toward the camera, so the face reads)
    const cheat = 0.55 * Math.sin(phi) ** 2 * Math.max(0, Math.cos(phi) + 0.5) * (p.rot[0] ? 0 : 1);
    const Mh = mm(Mt, mm(Ry(p.head[1] + cheat), mm(Rx(p.head[0]), Rz(p.head[2]))));
    const hc = add(neck, mv(Mh, [0, BODY.headUp, 0.4]));
    return { T, sides, neck, head: { c: hc, M: Mh } };
  }

  // the head: a skull with a softly squared jaw and a little chin, ears, a nose button
  function drawHead(B, cam, Hd) {
    const r = BODY.head;
    blob(B, cam, Hd.c, r, Hd.M, () => SKIN, G.head, {
      hi: 0.5,
      shape: (u) => {
        let k = 1;
        if (u[1] < 0) {                                 // the jaw narrows to a soft chin
          const d = -u[1];
          k *= 1 - 0.13 * Math.pow(d, 1.6) * (1 - 0.55 * Math.max(0, u[2]));
          if (u[2] > 0.3) k *= 1 + 0.035 * Math.max(0, u[2]) * d;
        }
        if (u[1] > 0.2) k *= 1 + 0.02 * u[1];
        return k;
      },
    });
    for (const s of [-1, 1]) blob(B, cam, add(Hd.c, mv(Hd.M, [s * (r[0] - 0.4), -0.9, -0.3])), [1.2, 1.9, 1.2], Hd.M, () => SKIN, G.head, { bias: -0.15 });
    blob(B, cam, add(Hd.c, mv(Hd.M, [0, -1.6, r[2] - 0.2])), [0.8, 0.75, 0.8], Hd.M, () => SKIN, G.head, { bias: -0.05 });
  }

  // ---------------------------------------------------------------------------------------------- render one frame
  const cache = new Map();
  const DIRS = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  const PHI = { S: 0, SE: 45, E: 90, NE: 135, N: 180 };
  const MIRROR = { SW: "SE", W: "E", NW: "NE" };

  // Per-character body measures (creator C7.1): an outfit may carry `measures` (any of BODY's fields), `ramps` (its own
  // 4-tone materials, registered on first use), `posture` ({ lean, head: [pitch, yaw, roll] } added to every pose) and
  // face-kit data (`head`, `eyeSet`, `mouthSet`, `browSet`, `brows`, `eyeColour`, `browColour`, `eyeAt`, `mouthAt`,
  // `marks`). For the length of one render the shared BODY holds that character's measures, so the skeleton, the head,
  // the face and every gear layer that reads Pip.Rig.BODY follow it; without them nothing changes (today's frames stay
  // byte-identical: tools/creator/tests/humanoid-hash.mjs).
  const BODY0 = JSON.parse(JSON.stringify(BODY));
  const HOOKS = { head: null, gear: null };
  function addMat(name, tones) {
    if (MAT[name] != null) return MAT[name];
    PAL[name] = tones.slice(); MAT[name] = MATN.length; MATN.push({ name, tones: tones.map((h) => pack(hexN(h))) }); return MAT[name];
  }
  // p.tall: that many more rows on top of the cell (a sword raised high overhead stays in the picture); ay moves down with it
  function render(p, o) {
    const of0 = typeof o?.outfit === "string" ? OUTFITS[o.outfit] : o?.outfit;
    if (!of0 || !(of0.measures || of0.ramps || of0.posture || of0.kit || o.pick)) return render0(p, o);
    if (of0.ramps) for (const [k, v] of Object.entries(of0.ramps)) addMat(k, v);
    const save = { ...BODY, head: BODY.head };
    if (of0.measures) for (const [k, v] of Object.entries(of0.measures)) if (k in BODY) BODY[k] = Array.isArray(v) ? v.slice() : v;
    OF = of0; PICK = o.pick ? {} : null;
    try { return render0(p, o); } finally { Object.assign(BODY, save); OF = null; PICK = null; }
  }
  function render0(p, o) {
    const t = Math.max(0, Math.min(48, Math.round(p?.tall || 0)));
    if (!t) return render1(p, o);
    const h0 = H, a0 = AY; H = 64 + t; AY = 58 + t;
    try { return render1(p, o); } finally { H = h0; AY = a0; HANDOVER = null; }
  }
  function render1(p, { dir = "S", outfit = "peasant", key = null } = {}) {
    if (key && cache.has(key + "|" + dir)) return cache.get(key + "|" + dir);
    const mirror = Boolean(MIRROR[dir]), d0 = MIRROR[dir] ?? dir;
    p = pose(p);
    // (a character's posture: an elder's stoop, a proud chest; creator C7)
    if (OF?.posture) { const ps = OF.posture, h = ps.head; p.lean += ps.lean ?? 0; if (h) p.head = [p.head[0] + (h[0] ?? 0), p.head[1] + (h[1] ?? 0), p.head[2] + (h[2] ?? 0)]; }
    const phi = PHI[d0] * Math.PI / 180;
    const cam = camera(phi, p.sx, p.sy, p.rot, p.rotY, p.off ?? [0, 0, 0]);
    const B = makeBuf();
    if (PICK) PICK.p = new Float32Array(W * H * 3);
    const sk = skeleton(p, phi);
    const of = typeof outfit === "string" ? OUTFITS[outfit] ?? OUTFITS.peasant : outfit;
    const body = Gear.get("body", of.body);
    SKIN = MAT[p.skin ?? of.skin ?? "skin"] ?? MAT.skin;
    if (body.full) {
      // a whole different shape (an animal): it draws itself with the kit; no human skeleton, no stamped face
      const ctx0 = { B, cam, pose: p, K: KIT, phi };
      const anchors0 = body.full(ctx0) ?? {};
      const out0 = finish(B, p, null, cam, phi);
      const sp0 = (q) => { const s = cam.screen(cam.world(q)); const x = s[0] + AX; return { x: mirror ? W - x : x, y: s[1] + AY, d: s[2] }; };
      const anchors = {}; for (const [k, q] of Object.entries(anchors0)) anchors[k] = sp0(q);
      const fr0 = { w: W, h: H, px: mirror ? flip(out0) : out0, ax: AX, ay: AY, mirror, anchors };
      if (key) { cache.set(key + "|" + dir, fr0); if (cache.size > 4000) cache.delete(cache.keys().next().value); }
      return fr0;
    }
    // which side is nearer the camera (for groups: the near arm and leg get their own inner lines)
    const nearR = Math.sin(phi) >= -0.01 ? true : false;
    const ctx = { B, cam, pose: p, K: KIT, skin: SKIN, of };
    for (const name of ["L", "R"]) {
      const s = sk.sides[name], front = name === "R" ? nearR : !nearR;
      body.legs(ctx, { name, front }, s);
    }
    body.torso(ctx, sk.T);
    if (of.neck) Gear.get("neck", of.neck)?.draw(ctx, sk.T);
    // the neck itself
    capsule(B, cam, add(sk.T.o, mv(sk.T.M, [0, BODY.neckY - 2, 0.2])), sk.neck, 1.9, 1.8, () => SKIN, G.neck);
    if (OF?.head && HOOKS.head) HOOKS.head(ctx, sk.head, OF.head); else drawHead(B, cam, sk.head);   // (a face kit's head shape, ears and nose: art3d/face-kit.js)
    if (of.hair) Gear.get("hair", of.hair)?.draw(ctx, sk.head);
    if (of.hat) Gear.get("hat", of.hat)?.draw(ctx, sk.head);
    if (of.back) Gear.get("back", of.back)?.draw(ctx, sk.T);
    for (const name of ["L", "R"]) {
      const s = sk.sides[name], front = name === "R" ? nearR : !nearR;
      HANDOVER = s.over ? { c: add(s.wr, mulS(norm(sub(s.wr, s.el)), 1.2)), r2: 2.3 * 2.3, b: s.over } : null;
      try { body.arm(ctx, { name, front }, s); if (of.hands) Gear.get("hands", of.hands)?.draw(ctx, s); } finally { HANDOVER = null; }
    }
    if (of.held) Gear.get("held", of.held)?.draw(ctx, sk.sides.R);
    // (worn gear from data, creator C9: shared/village-gear.js draws each piece's fitted parts on the skeleton)
    if (of.gear && HOOKS.gear) HOOKS.gear(ctx, sk, of, phi);
    // knitted clothes: whole materials swapped (a sweater for the tunic, knitted pants for the trousers)
    if (of.swap) { const sw = {}; for (const [a, b] of Object.entries(of.swap)) if (MAT[a] != null && MAT[b] != null) sw[MAT[a]] = MAT[b]; for (let i = 0; i < B.m.length; i++) if (B.m[i] >= 0 && sw[B.m[i]] != null) B.m[i] = sw[B.m[i]]; }
    if (of.face) Gear.get("face", of.face)?.draw(ctx, sk.head);
    // things in the hands (a banjo, a pipe, a broom…): drawn by registered shapes, each told the skeleton
    for (const pr of p.props ?? []) PropShapes[pr.kind]?.(ctx, pr, sk);
    // a weapon or tool: in the right hand (following it, frame by frame) or holstered across the back
    if (p.weapon) Weapons.draw(ctx, p.weapon, sk);
    // a little thing in a hand (a candy, a hanky, a pebble): the hand slot's props for the fidgets
    if (p.prop) {
      const s = sk.sides[p.prop.hand ?? "R"], fwd = norm(sub(s.wr, s.el));
      const at = add(add(s.wr, mulS(fwd, 1.8)), p.prop.off ?? [0, 0, 0]);
      const k = p.prop.kind;
      if (k === "candy") { blob(B, cam, at, [1.3, 1.1, 1.1], I3, () => MAT.candy, G.gear); for (const d of [-1, 1]) blob(B, cam, add(at, [d * 1.6, 0, 0]), [0.7, 0.8, 0.6], I3, () => MAT.wrapper, G.gear); }
      else if (k === "hanky") blob(B, cam, at, [2.4, 2.0, 1.2], I3, () => MAT.hanky, G.gear, { hi: 0.3 });
      else if (k === "pebble") blob(B, cam, at, [1.0, 0.9, 1.0], I3, () => MAT.pebble, G.gear);
      else if (k === "speck") blob(B, cam, at, [0.6, 0.6, 0.6], I3, () => MAT.booger, G.gear);
      else if (PropShapes[k]) PropShapes[k](ctx, p.prop, sk);
    }
    const out = finish(B, p, sk, cam, phi);
    // where the hands, the head and the feet are in the cell (for a carried thing, hit sparks, a speech bubble)
    const sp = (q) => { const s = cam.screen(cam.world(q)); const x = s[0] + AX; return { x: mirror ? W - x : x, y: s[1] + AY, d: s[2] }; };
    const anchors = { handL: sp(sk.sides.L.wr), handR: sp(sk.sides.R.wr), head: sp(sk.head.c), top: sp(add(sk.head.c, [0, BODY.head[1] + 2, 0])), footL: sp(sk.sides.L.ankle), footR: sp(sk.sides.R.ankle), chest: sp(add(sk.T.o, mv(sk.T.M, [0, 6, 3]))), mouth: sp(add(sk.head.c, mv(sk.head.M, [0.04 * BODY.head[0], -0.52 * BODY.head[1], 0.86 * BODY.head[2]]))) };
    const fr = { w: W, h: H, px: mirror ? flip(out) : out, ax: AX, ay: AY, mirror, anchors };
    // (the pick buffer: per pixel, unmirrored, the body-space point, the group and the material it came from)
    if (PICK) fr.pick = { pos: PICK.p, grp: B.g.slice(), mat: B.m.slice(), sk, mirror, w: W, h: H };
    if (key) { cache.set(key + "|" + dir, fr); if (cache.size > 4000) cache.delete(cache.keys().next().value); }
    return fr;
  }
  const flip = (px) => { const o = new Uint32Array(px.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = px[y * W + (W - 1 - x)]; return o; };

  // shading, cleanup, inner lines, outline, the face
  function finish(B, p, sk, cam, phi) {
    const px = new Uint32Array(W * H);
    const filled = (x, y) => x >= 0 && y >= 0 && x < W && y < H && B.m[y * W + x] >= 0;
    // cleanup: lone pixels sticking out go; one-pixel notches fill (cleaner silhouettes)
    for (let pass = 0; pass < 2; pass++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x, n = (filled(x - 1, y) ? 1 : 0) + (filled(x + 1, y) ? 1 : 0) + (filled(x, y - 1) ? 1 : 0) + (filled(x, y + 1) ? 1 : 0);
      if (B.m[i] >= 0 && n <= 1) B.m[i] = -1;
      else if (B.m[i] < 0 && n >= 3) { const j = filled(x - 1, y) ? i - 1 : filled(x + 1, y) ? i + 1 : filled(x, y - 1) ? i - W : i + W; B.m[i] = B.m[j]; B.t[i] = B.t[j]; B.g[i] = B.g[j]; B.d[i] = B.d[j]; }
    }
    // tone denoise: a pixel whose tone differs from its matching neighbours takes theirs (calmer shading, no speckles)
    for (let pass = 0; pass < 2; pass++) { const t2 = B.t.slice(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (B.m[i] < 0) continue; const cnt = [0, 0, 0]; let n = 0;
      for (const j of [i - 1, i + 1, i - W, i + W]) if (B.m[j] === B.m[i]) { cnt[B.t[j]]++; n++; }
      if (n >= 3 && !cnt[B.t[i]]) t2[i] = cnt.indexOf(Math.max(...cnt));
      else if (n === 4 && cnt[B.t[i]] === 1) { const k = cnt.indexOf(Math.max(...cnt)); if (cnt[k] >= 3) t2[i] = k; }
    } B.t.set(t2); }
    for (let i = 0; i < W * H; i++) if (B.m[i] >= 0) px[i] = MATN[B.m[i]].tones[B.t[i]];
    // inner lines: a pixel next to a different piece that's in front of it gets that pixel's darkest tone
    const line = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (B.m[i] < 0) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
        const j = Y * W + X; if (B.m[j] < 0 || B.g[j] === B.g[i]) continue;
        const same = (B.g[i] === G.hair && B.g[j] === G.head) || (B.g[i] === G.neck && B.g[j] === G.head && B.d[j] - B.d[i] < 2) || (B.g[i] === G.tail);
        const armOver = (B.g[j] === G.armF || B.g[j] === G.armB) && B.g[i] === G.torso;
        if ((B.d[j] - B.d[i] > 0.9 || (armOver && B.d[j] > B.d[i])) && !same) { line[i] = 1; break; }
      }
    }
    for (let i = 0; i < W * H; i++) if (line[i]) px[i] = MATN[B.m[i]].tones[3];
    // the face
    if (sk) face(px, B, p, sk, cam);
    // the outer outline
    const OUT = C(PAL.outline);
    const o2 = px.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (px[i]) continue;
      if ((x > 0 && px[i - 1]) || (x < W - 1 && px[i + 1]) || (y > 0 && px[i - W]) || (y < H - 1 && px[i + W])) o2[i] = OUT;
    }
    // smears (a pale streak behind a fast fist or foot) go under the outline, in empty space only
    if (p.smear) for (const [a, b, r] of p.smear) {
      const sa = cam.screen(cam.world(a)), sb = cam.screen(cam.world(b));
      const n = Math.ceil(Math.hypot(sb[0] - sa[0], sb[1] - sa[1]) * 2) + 1;
      for (let k = 0; k <= n; k++) {
        const t = k / n, x0 = lerp(sa[0], sb[0], t) + AX, y0 = lerp(sa[1], sb[1], t) + AY, rr = (r ?? 1.6) * (0.35 + 0.65 * t);
        for (let yy = Math.floor(y0 - rr); yy <= Math.ceil(y0 + rr); yy++) for (let xx = Math.floor(x0 - rr); xx <= Math.ceil(x0 + rr); xx++) {
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          if ((xx + 0.5 - x0) ** 2 + (yy + 0.5 - y0) ** 2 > rr * rr) continue;
          const i = yy * W + xx; if (!o2[i]) o2[i] = pack(hexN(PAL.smear), 200);
        }
      }
    }
    return o2;
  }

  // the face: projected anchors on the head, stamped with pixel parts
  function face(px, B, p, sk, cam) {
    const f = FACES[p.face] ?? FACES.smirk;
    // (a face kit, creator C7.4: its own eye / mouth / brow stamps over the stock ones, standing brows, eye and brow colours)
    const EY = OF?.eyeSet ? { ...EYES, ...OF.eyeSet } : EYES, MO = OF?.mouthSet ? { ...MOUTHS, ...OF.mouthSet } : MOUTHS, BR = OF?.browSet ? { ...BROWS, ...OF.browSet } : BROWS;
    const eyesBase = p.eyes ?? f.eyes, mouth = p.mouth ?? f.mouth, brows = p.brows ?? f.brows ?? OF?.brows ?? null;
    const Hd = sk.head, r = BODY.head;
    const proj = (u) => {
      const lp = [u[0] * r[0], u[1] * r[1], u[2] * r[2]];
      const bp = add(Hd.c, mv(Hd.M, lp)), w = cam.world(bp), s = cam.screen(w);
      const n = norm(cam.wn(mv(Hd.M, [u[0] / r[0], u[1] / r[1], u[2] / r[2]])));
      const q = { x: Math.round(s[0] + AX - 0.5), y: Math.round(s[1] + AY - 0.5), d: s[2], vis: dot(n, VIEW), nx: n[0] };
      // faceLock (the bedroom cutscene): every feature at a whole-pixel offset from ONE rounded anchor on the face (the
      // offsets taken without the breathing's stretch), so the eyes, brows and mouth never drift against each other or
      // the head from frame to frame; and the eyes don't slide with look (where he looks is in the eye shapes)
      if (lock) { const fx = s[0] + AX - 0.5, fy = s[1] + AY - 0.5; if (!lock.a) lock.a = { fx, fy, x: Math.round(fx), y: Math.round(fy) }; else { q.x = lock.a.x + Math.round((fx - lock.a.fx) / (p.sx || 1)); q.y = lock.a.y + Math.round((fy - lock.a.fy) / (p.sy || 1)); } }
      return q;
    };
    const lock = p.faceLock ? {} : null;
    if (lock) proj([0, -0.3, 0.95]);   // (the anchor)
    const lx = lock ? 0 : p.look?.[0] ?? 0, ly = lock ? 0 : p.look?.[1] ?? 0;
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? y * W + x : -1);
    const onHead = (i) => i >= 0 && (B.g[i] === G.head || B.g[i] === G.hair);
    const COL = { d: C(PAL.eye), w: C(PAL.white), m: C(PAL.mouth), t: C(PAL.tongue), T: C(PAL.teeth), k: C(PAL.blush), q: C(PAL.tear), b: C(PAL.brow), s: MATN[SKIN].tones[2], g: C("#ff8ac8"), G: C("#e2609e"), i: C(OF?.eyeColour ?? PAL.eye) };
    if (OF?.browColour) COL.b = C(OF.browColour);
    function stamp(rows, cx, cy, mirror, onlySkin = true, d = null) {
      const h = rows.length, w = rows[0].length, x0 = cx - Math.floor((w - 1) / 2), y0 = cy - Math.floor((h - 1) / 2);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const ch = rows[y][mirror ? w - 1 - x : x]; if (ch === ".") continue;
        const i = at(x0 + x, y0 + y); if (i < 0) continue;
        if (onlySkin && !(B.m[i] === SKIN && B.g[i] === G.head)) continue;
        if (d != null && B.d[i] > d + 2.2) continue;     // something (a hand) is in front of the face
        px[i] = COL[ch];
      }
    }
    // eyes (the far one squeezes to a single column when the head is turned)
    const ea = OF?.eyeAt ?? [0.37, -0.1, 0.93];
    const eyeU = [[-ea[0] + lx * 0.08, ea[1] + ly * 0.06, ea[2]], [ea[0] + lx * 0.08, ea[1] + ly * 0.06, ea[2]]];
    const pts = eyeU.map(proj);
    const visible = pts.filter((q) => q.vis > 0.18);
    for (const [qi, q] of visible.entries()) {
      const eyes = qi === visible.length - 1 && visible.length > 1 && p.eyes2 ? p.eyes2 : eyesBase;
      const narrow = q.vis < 0.62 || visible.length === 1;
      const key = narrow && EY[eyes + "N"] ? eyes + "N" : eyes;
      const mir = narrow ? q.nx < 0 : q.x > (pts[0].x + pts[1].x) / 2;
      const rows = EY[key] ?? EY.open;
      stamp(rows, q.x, q.y, mir && /wince|happy|sleep|cry/.test(key) ? true : mir && (key === "open" || key === "peek" || key === "peekN" || key === "worry" || key === "look" || key === "excited" || key === "sad" || key === "tired" || key === "up" || key.startsWith("scared")) ? false : mir, true, q.d);
      if (brows && BR[brows]) stamp(narrow ? BR[brows].map((s) => s.slice(narrow && q.nx > 0 ? 1 : 0, narrow && q.nx > 0 ? 3 : 2)) : BR[brows], q.x, q.y - (OF?.browUp ?? 3), mir, true, q.d);
      if (f.tears || p.tears) for (let k = 1; k <= 3; k++) { const i = at(q.x + (mir ? 1 : -1) * 0, q.y + 1 + k); if (i >= 0 && B.g[i] === G.head) px[i] = COL.q; }
      if (f.blush || p.blush || f.blushRed) {
        const bx = q.x + (mir ? 1 : -1) * (narrow ? 0 : 1), by = q.y + 3;
        for (const dx of narrow ? [0] : [0, mir ? 1 : -1]) { const i = at(bx + dx, by); if (i >= 0 && B.m[i] === SKIN && B.g[i] === G.head) px[i] = f.blushRed ? C("#ff7a7a") : COL.k; }
      }
    }
    // the mouth
    const mq = proj(OF?.mouthAt ?? [0.04, -0.52, 0.86]);
    if (mq.vis > 0.12 && mouth) {
      const narrow = mq.vis < 0.55;
      const rows = MO[narrow && MO[mouth + "N"] ? mouth + "N" : mouth] ?? MO.closed;
      stamp(rows, mq.x + (narrow ? (mq.nx > 0 ? 0 : 0) : 0), mq.y + Math.floor((rows.length - 1) / 2), narrow && mq.nx < 0, true, mq.d);
    }
    // marks (freckles, scars, moles, a beauty spot): small stamps at points on the head (u: a unit point on the skull,
    // c: their colour), on visible skin only, mirrored with the head's side; creator C7.4
    if (OF?.marks) for (const mk of OF.marks) {
      const q = proj(mk.u); if (q.vis < (mk.vis ?? 0.35)) continue;
      const c = C(mk.c), rows = mk.rows, h = rows.length, w = rows[0].length, mir = mk.u[0] > 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const ch = rows[y][mir ? w - 1 - x : x]; if (ch === ".") continue;
        const i = at(q.x - Math.floor((w - 1) / 2) + x, q.y - Math.floor((h - 1) / 2) + y);
        if (i >= 0 && B.m[i] === SKIN && B.g[i] === G.head && px[i] === MATN[SKIN].tones[B.t[i]]) px[i] = ch === "x" ? c : C(mk.c2 ?? mk.c);
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- helpers
  function toCanvas(fr, doc = root.document) {
    const c = doc.createElement("canvas"); c.width = fr.w; c.height = fr.h;
    const x = c.getContext("2d"), id = x.createImageData(fr.w, fr.h);
    new Uint32Array(id.data.buffer).set(fr.px); x.putImageData(id, 0, 0); return c;
  }
  // the box the pixels really use (for cropping the avatar and the sheets)
  function bounds(fr) {
    let x0 = fr.w, y0 = fr.h, x1 = -1, y1 = -1;
    for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) if (fr.px[y * fr.w + x] >>> 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x0, y0, x1, y1 };
  }
  const opaque = (fr) => { let n = 0; for (const v of fr.px) if (v >>> 24) n++; return n; };

  // ---------------------------------------------------------------------------------------------- sprite caches
  // Drawn frames are kept in LRU caches with a hard size limit (a Map that refreshes an entry on each use and drops the
  // least recently used past max), all registered by name so the game can report how big they are (Pip.Caches.stats()).
  // Nothing that caches canvases may grow without limit: hours of play must cost the same as the first minute.
  class LRU extends Map {
    constructor(name, max) { super(); this.max = max; this.hits = 0; this.misses = 0; this.evicted = 0; if (name) CACHES[name] = this; }
    get(k) { const v = super.get(k); if (v === undefined) { this.misses++; return v; } this.hits++; super.delete(k); super.set(k, v); return v; }
    peek(k) { return super.get(k); }
    set(k, v) { if (super.has(k)) super.delete(k); super.set(k, v); while (this.size > this.max) { super.delete(this.keys().next().value); this.evicted++; } return this; }
  }
  const CACHES = {};
  Pip.LRU = LRU;
  Pip.Caches = { all: CACHES, register(name, m) { CACHES[name] = m; return m; },
    stats() { const o = {}; for (const [k, m] of Object.entries(CACHES)) o[k] = m.max ? { n: m.size, max: m.max, hit: m.hits, miss: m.misses, out: m.evicted } : { n: m.size ?? Object.keys(m).length }; return o; } };

  const KIT = { drawHead, blob, capsule, splat, add, sub, mulS, dot, cross, len, norm, lerp, lerp3, mv, mm, Rx, Ry, Rz, I3, MAT, G, BODY, STEP, smooth };
  Pip.Rig = { KIT, PropShapes, Weapons, _skeleton: (p) => skeleton(p, 0), render, pose, toCanvas, bounds, opaque, DIRS, MIRROR, PHI, PAL, Gear, OUTFITS, FACES, EYES, MOUTHS, BODY, W, H, AX, AY, clearCache: () => cache.clear(), hooks: HOOKS, addMat, BODY0, rebuildPalette: () => { buildMats(); cache.clear(); } };
})(typeof window !== "undefined" ? window : globalThis);
