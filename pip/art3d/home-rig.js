// GrandPip indoors in the new style (shared/village-homelife.js): his book and his round wire-rim spectacles as rig props
// (drawn in the worker too), and his reading acts as seated poses (main thread: wraps Pip.FamilyAnim.pose).
//   props: { kind: "book", mode: "read" | "lap" | "sag" | "hand", turn: 0..1 | -1 }   (sag: open, sunk onto his lap)
//          { kind: "specs", low?: true }  on his face (low: slid down his nose) · { kind: "specs", hand: "R" } in his hand
//   acts:  takeBook setBook specsOn specsOff specsPush read readDoze (seated; see village-homelife.js for the timings)
(function (root) {
  "use strict";
  const Pip = root.Pip, R = Pip?.Rig; if (!R?.KIT) return;
  const K = R.KIT, MAT = K.MAT, G = K.G, { add, sub, mulS, norm, mv, mm, Rx, Ry, Rz } = K;
  Object.assign(R.PAL, {
    bookCover: ["#c86a5a", "#a24a42", "#7a3232", "#4e1e24"],
    bookPage: ["#fffdf4", "#f4ecd6", "#d8ccac", "#a49878"],
    specWire: ["#fff6c8", "#e8cc78", "#b89a48", "#7a6228"],
    stoneware: ["#c8dcf4", "#9cc0e8", "#6a8ac8", "#3d5488"], batter: ["#fff4c8", "#f2dca0", "#d8b870", "#9a7a44"],
    iron: ["#6a6670", "#4a4652", "#33303a", "#1e1c24"], golden: ["#ffe08a", "#f2c46a", "#c88a3a", "#80542a"],
    jarGlass: ["#f4fbff", "#cfe0e8", "#9ab4c4", "#5e7a8a"], jam: ["#ff8aa0", "#d04060", "#9c2a48", "#601a30"], veg: ["#ffc080", "#f0903a", "#c0682a", "#7a3e1a"],
  });
  R.rebuildPalette();
  const PS = R.PropShapes;
  const hand = (sk, h = "R") => { const s = sk.sides[h]; const f = norm(sub(s.wr, s.el)); return add(s.wr, mulS(f, 1.0)); };

  // ---- the book: a red cloth cover, cream pages; open in his hands, a page turning over the spine
  PS.book = (ctx, pr, sk) => {
    const TM = sk.T.M, mode = pr.mode ?? "lap";
    const B = ctx.B, cam = ctx.cam, cover = () => MAT.bookCover, page = () => MAT.bookPage;
    if (mode === "hand") {
      const at = hand(sk, "R"), M = mm(TM, mm(Ry(0.4), Rx(-1.3)));
      K.blob(B, cam, add(at, mv(TM, [0, 0.4, 0.6])), [1.9, 2.6, 0.7], M, (u) => (Math.abs(u[2]) < 0.55 && u[0] > 0.6 ? MAT.bookPage : MAT.bookCover), G.gear, { hi: 0.35, dbias: 1.2 });
      return;
    }
    const mid = mulS(add(sk.sides.L.wr, sk.sides.R.wr), 0.5);
    if (mode === "lap") {
      // closed, lying on his lap under his hand
      const M = mm(TM, Rx(-Math.PI / 2 - 0.2));
      K.blob(B, cam, add(mid, mv(TM, [0, -0.6, 0.6])), [2.2, 2.8, 0.75], M, (u) => (Math.abs(u[2]) < 0.5 && Math.abs(u[1]) < 0.85 && u[0] > 0.7 ? MAT.bookPage : MAT.bookCover), G.gear, { hi: 0.3, dbias: 0.9 });
      return;
    }
    // open: held up toward his face ("read"), or sunk flat onto his lap as he dozes ("sag")
    const tilt = mode === "sag" ? -Math.PI / 2 - 0.15 : -1.8, M = mm(TM, Rx(tilt));
    const c = add(mid, mv(TM, mode === "sag" ? [0, -0.8, 0.6] : [0, 0.6, 1.8]));
    const P = (u) => add(c, mv(M, u));
    K.blob(B, cam, P([0, 0, -0.35]), [5.6, 3.6, 0.3], M, cover, G.gear, { hi: 0.2, dbias: 1.0 });
    for (const sd of [-1, 1]) K.blob(B, cam, P([sd * 2.65, 0, 0.05]), [2.65, 3.3, 0.28], mm(M, Ry(sd * -0.22)), page, G.gear, { hi: 0.45, dbias: 1.1 });
    // the page turning over: lifted off the right-hand page, up over the spine, down onto the left
    if (pr.turn != null && pr.turn >= 0 && mode === "read") {
      const th = Math.PI * Math.min(1, Math.max(0, pr.turn));
      K.blob(B, cam, P([Math.cos(th) * 2.6, 0, Math.sin(th) * 2.6 + 0.1]), [2.6, 3.2, 0.2], mm(M, Ry(-th)), page, G.gear, { hi: 0.5, dbias: 1.3 });
    }
  };
  // ---- the spectacles: two round wire rims, a bridge, the arms back to his ears, a glint on the glass
  function ring(ctx, c, M, rad, mat, opt) {
    const N = 10;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
      K.capsule(ctx.B, ctx.cam, add(c, mv(M, [Math.cos(a0) * rad, Math.sin(a0) * rad * 0.92, 0])), add(c, mv(M, [Math.cos(a1) * rad, Math.sin(a1) * rad * 0.92, 0])), 0.28, 0.28, mat, G.gear, [0, 0, 1], opt);
    }
  }
  PS.specs = (ctx, pr, sk) => {
    const wire = () => MAT.specWire, glint = () => MAT.lace;
    if (pr.hand) {
      // folded small in his hand
      const at = hand(sk, pr.hand), M = sk.T.M;
      for (const sd of [-1, 1]) ring(ctx, add(at, mv(M, [sd * 1.1, 0.5, 0.9])), M, 0.9, wire, { dbias: 1.6 });
      return;
    }
    const Hd = sk.head, r = R.BODY.head, Mh = Hd.M, low = pr.low ? 1 : 0;
    const L = (x, y, z) => add(Hd.c, mv(Mh, [x, y, z]));
    const ey = -0.1 * r[1] - low * 1.6, ez = r[2] * 0.93 + 0.9 + low * 0.25, ex = 0.37 * r[0];
    const M = low ? mm(Mh, Rx(0.18)) : Mh;
    for (const sd of [-1, 1]) {
      const c = L(sd * ex, ey, ez);
      ring(ctx, c, M, 2.0, wire, { dbias: 2.2 });
      K.blob(ctx.B, ctx.cam, add(c, mv(M, [-0.9, 0.9, 0.2])), [0.35, 0.35, 0.2], M, glint, G.gear, { dbias: 2.4, hi: -2 });   // the glint
      // the arm back over the cheek to the ear
      K.capsule(ctx.B, ctx.cam, L(sd * (ex + 2.0), ey + 0.3, ez - 0.4), L(sd * r[0] * 0.95, ey + 0.8 + low * 1.2, r[2] * 0.15), 0.24, 0.24, wire, G.gear, [0, 0, 1], { dbias: 1.4 });
    }
    K.capsule(ctx.B, ctx.cam, L(-ex + 2.0, ey + 0.4, ez + 0.1), L(ex - 2.0, ey + 0.4, ez + 0.1), 0.26, 0.26, wire, G.gear, [0, 0, 1], { dbias: 2.2 });   // the bridge
  };

  // ---- Mom's kitchen things (shared/village-kitchen.js)
  const mat = (k) => () => MAT[k];
  const mid2 = (sk) => mulS(add(sk.sides.L.wr, sk.sides.R.wr), 0.5);
  function bowlAt(ctx, c, M, fill, big = 1) {
    K.blob(ctx.B, ctx.cam, c, [2.4 * big, 1.3 * big, 2.4 * big], M, (u) => (u[1] > 0.55 ? MAT[fill] : MAT.stoneware), G.gear, { hi: 0.45, dbias: 1.1 });
  }
  PS.mixBowl = (ctx, pr, sk) => {
    const c = add(hand(sk, "L"), mv(sk.T.M, [1.2, 0.4, 0.6])); bowlAt(ctx, c, sk.T.M, "batter");
    const h = hand(sk, "R"); K.capsule(ctx.B, ctx.cam, h, add(c, [0, 0.8, 0]), 0.3, 0.3, mat("metal"), G.gear, [0, 0, 1], { dbias: 1.3 });
    K.blob(ctx.B, ctx.cam, add(c, [0, 1.0, 0]), [0.8, 1.0, 0.8], sk.T.M, mat("metal"), G.gear, { dbias: 1.3 });
  };
  PS.bowl = (ctx, pr, sk) => {
    const tip = pr.tip ?? 0, M = mm(sk.T.M, Rz(-1.1 * tip)), c = add(mid2(sk), mv(sk.T.M, [0, 0.8, 1.2]));
    bowlAt(ctx, c, M, pr.fill ?? "batter");
    if (tip > 0.45) for (let i = 0; i < 3; i++) K.blob(ctx.B, ctx.cam, add(c, mv(sk.T.M, [-2.6, -1.2 - i * 1.4, 0.4])), [0.5, 0.7, 0.5], K.I3, mat(pr.fill ?? "batter"), G.gear, { dbias: 1.2 });
  };
  PS.skillet = (ctx, pr, sk) => {
    const h = hand(sk, "R"), M = sk.T.M, c = add(h, mv(M, [-3.8, 0.2, 1.4]));
    K.capsule(ctx.B, ctx.cam, h, c, 0.45, 0.45, mat("iron"), G.gear, [0, 0, 1], { dbias: 1.1 });
    K.blob(ctx.B, ctx.cam, c, [2.6, 0.6, 2.6], M, mat("iron"), G.gear, { hi: 0.3, dbias: 1.1 });
    // in it: a pancake / cornbread (golden) or a chicken leg; flipped up into the air (pr.flip 0..1)
    const f = pr.flip ?? -1, up = f >= 0 ? Math.sin(f * Math.PI) * 4.5 : 0, Mf = f >= 0 ? mm(M, Rx(f * Math.PI * 2)) : M;
    K.blob(ctx.B, ctx.cam, add(c, [0, 0.7 + up, 0]), pr.food === "leg" ? [1.6, 0.9, 1.2] : [1.8, 0.4, 1.8], Mf, mat(pr.food === "leg" ? "meat" : "golden"), G.gear, { hi: 0.4, dbias: 1.3 });
  };
  PS.dough = (ctx, pr, sk) => K.blob(ctx.B, ctx.cam, add(mid2(sk), mv(sk.T.M, [0, -0.6, 0.6])), [2.8, 1.2, 2.2], sk.T.M, mat("boneW"), G.gear, { hi: 0.35, dbias: 1.0 });
  PS.loaf = (ctx, pr, sk) => K.blob(ctx.B, ctx.cam, add(mid2(sk), mv(sk.T.M, [0, 0.6, 0.8])), [2.6, 1.5, 1.6], sk.T.M, (u) => (u[1] > 0.4 ? MAT.crust : MAT.golden), G.gear, { hi: 0.4, dbias: 1.1 });
  PS.tray = (ctx, pr, sk) => {
    const c = add(mid2(sk), mv(sk.T.M, [0, 0.4, 0.8]));
    K.blob(ctx.B, ctx.cam, c, [3.6, 0.3, 2.4], sk.T.M, mat("metal"), G.gear, { dbias: 1.0 });
    for (const [x, z] of [[-2, -0.8], [0, 0.8], [2, -0.8]]) K.blob(ctx.B, ctx.cam, add(c, mv(sk.T.M, [x, 0.5, z])), [0.9, 0.4, 0.9], sk.T.M, mat("golden"), G.gear, { dbias: 1.2 });
  };
  PS.stack = (ctx, pr, sk) => {
    const c = add(mid2(sk), mv(sk.T.M, [0, 0.4, 0.8]));
    K.blob(ctx.B, ctx.cam, c, [3.0, 0.3, 3.0], sk.T.M, mat("plate"), G.gear, { dbias: 1.0 });
    for (let i = 0; i < 3; i++) K.blob(ctx.B, ctx.cam, add(c, [0, 0.5 + i * 0.55, 0]), [2.0, 0.3, 2.0], sk.T.M, mat("golden"), G.gear, { dbias: 1.1 });
  };
  PS.knife = (ctx, pr, sk) => {
    const h = hand(sk, "R"), M = sk.T.M;
    K.capsule(ctx.B, ctx.cam, h, add(h, mv(M, [-2.6, -0.6, 0.8])), 0.25, 0.2, mat("metal"), G.gear, [0, 0, 1], { dbias: 1.3 });
    if (pr.board) {   // the board on the counter under her hands, chopped carrots and greens on it
      const b = add(mid2(sk), mv(M, [0, -1.6, 0.4]));
      K.blob(ctx.B, ctx.cam, b, [3.6, 0.4, 2.0], M, mat("cane"), G.gear, { dbias: 0.9 });
      for (const [x, m] of [[-1.6, "veg"], [-0.4, "veg"], [1.2, "knitGreen"]]) K.blob(ctx.B, ctx.cam, add(b, mv(M, [x, 0.5, 0])), [0.6, 0.4, 0.6], M, mat(m), G.gear, { dbias: 1.1 });
    }
  };
  PS.ladle = (ctx, pr, sk) => {
    const h = hand(sk, pr.hand ?? "R"), M = sk.T.M, end = add(h, mv(M, [-1.4, -2.6, 1.0]));
    K.capsule(ctx.B, ctx.cam, add(h, mv(M, [0.4, 0.8, -0.2])), end, 0.25, 0.25, mat("metal"), G.gear, [0, 0, 1], { dbias: 1.2 });
    K.blob(ctx.B, ctx.cam, end, [1.0, 0.7, 1.0], M, (u) => (u[1] > 0.4 ? MAT[pr.fill ?? "meat"] : MAT.metal), G.gear, { hi: 0.4, dbias: 1.3 });
  };
  PS.jar = (ctx, pr, sk) => {
    const c = add(hand(sk, "L"), mv(sk.T.M, [0.4, 0.8, 0.4]));
    K.blob(ctx.B, ctx.cam, c, [1.2, 1.6, 1.2], sk.T.M, (u) => (u[1] > 0.75 ? MAT.specWire : u[1] < 0.35 ? MAT.jam : MAT.jarGlass), G.gear, { hi: 0.6, dbias: 1.2 });
  };

  // ---------------------------------------------------------------------------------------------- the poses (main thread)
  const F = Pip.FamilyAnim; if (!F?.pose) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (k, a, b) => clamp((k - a) / (b - a), 0, 1);
  const L3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
  const over = (base, o) => { const r = { ...base, ...o }; for (const k of ["armL", "armR", "legL", "legR"]) if (o[k]) r[k] = { ...(base[k] ?? {}), ...o[k] }; return r; };
  const SEAT = F.GP_SEAT;
  const FACE = { neutral: { face: "neutral" }, smile: { face: "smile" }, happy: { face: "happy", stache: 1 }, sleep: { face: "sleep" }, surprised: { face: "o", browLift: 1.4 },
    curious: { face: "listen", browLift: 1 }, grumpy: { eyes: "angry", mouth: "frown", brows: "angry", browKnit: 1 }, tired: { face: "tired" } };
  // hand spots (from the shoulder: out, up, forward)
  const LAP = [1.9, -5.4, 2.4], BOOK = [-0.4, -5.8, 6.6], POCKET = [-2.6, -1.6, 2.4], FACEH = [-2.4, 3.2, 4.4], NOSE = [-4.2, 3.6, 4.8], TABLE = [3.6, -6.8, 1.6];
  const READ_ACTS = new Set(["takeBook", "setBook", "specsOn", "specsOff", "specsPush", "read", "readDoze"]);
  function readPose(n) {
    const t = n.actT ?? 0, k = n.k ?? 0, br = 0.012 * Math.sin(t * 2.1);
    let p, bookMode = n.held === "book" ? "lap" : null, specsHand = false;
    switch (n.act) {
      case "takeBook": case "setBook": {
        // a lean and a reach to the side table (his right), the book coming to (or going from) his lap
        const reach = Math.sin(k * Math.PI);
        p = over(SEAT, { side: -0.14 * reach, lean: 0.12 * reach, armR: { hand: L3(LAP, TABLE, reach), elbow: 0.3 }, head: [0.15 * reach, 0.25 * reach, 0] });
        if (n.held === "book") bookMode = reach > 0.5 ? "hand" : "lap";
        break;
      }
      case "specsOn": case "specsOff": {
        // on: to the shirt pocket, up to his face, on, a push up the nose · off: the reverse
        const on = n.act === "specsOn", kk = on ? k : 1 - k;
        const a = seg(kk, 0, 0.35), b = seg(kk, 0.35, 0.7), c = seg(kk, 0.7, 1);
        const h = kk < 0.35 ? L3(LAP, POCKET, ease(a)) : kk < 0.7 ? L3(POCKET, FACEH, ease(b)) : L3(FACEH, NOSE, Math.sin(c * Math.PI));
        p = over(SEAT, { armR: { hand: h, elbow: 0.8 }, head: [kk < 0.35 ? 0.25 * a : 0.25 - 0.3 * ease(b), 0, 0] });
        specsHand = on ? k >= 0.35 && k < 0.7 : k >= 0.3 && k < 0.65;
        break;
      }
      case "specsPush": { const u = Math.sin(clamp(k, 0, 1) * Math.PI); p = over(SEAT, { armL: { hand: BOOK, elbow: 0.5 }, armR: { hand: L3(BOOK, NOSE, u), elbow: 0.8 }, head: [0.25 - 0.2 * u, 0, 0] }); bookMode = "read"; break; }
      case "read": {
        // the open book held up in both hands below his beard, head bowed over it; a page turned by his right hand
        const u = n.pageTurn != null && n.pageTurn >= 0 ? clamp(n.pageTurn, 0, 1) : -1, sw = u >= 0 ? Math.sin(u * Math.PI) : 0;
        const hr = u >= 0 ? [lerp(BOOK[0], -3.8, ease(u)), BOOK[1] + 1.4 * sw, BOOK[2] + 0.6 * sw] : BOOK;
        p = over(SEAT, { lean: 0.1, sy: 1 + br, armL: { hand: [BOOK[0] + 0.3, BOOK[1], BOOK[2]], elbow: 0.5 }, armR: { hand: hr, elbow: 0.5 }, head: [0.2 + 0.02 * Math.sin(t * 0.7), 0.06 * Math.sin(t * 0.4), 0] });
        p.look = [0.4 * Math.sin(t * 1.3), -1];   // (the eyes going along the lines)
        bookMode = "read";
        break;
      }
      case "readDoze": {
        const nod = 0.46 + 0.05 * Math.sin(t * 1.4), snore = (t % 2.6) < 1.0;
        p = over(SEAT, { head: [nod, 0.1, 0.14], lean: 0.06, sy: 1 + 0.02 * Math.sin(t * 2.4), armL: { hand: [0.2, -6.2, 3.4] }, armR: { hand: [0.2, -6.2, 3.4] } });
        Object.assign(p, FACE.sleep); if (snore) { p.mouth = "o"; p.mouthOpen = 0.6; }
        bookMode = "sag";
        break;
      }
    }
    if (!p.face && !p.eyes) Object.assign(p, FACE[n.face] ?? FACE.neutral);
    if (n.mouth && p.face !== "sleep") { p.mouth = n.mouth === 1 ? "talk1" : "talk2"; p.mouthOpen = n.mouth === 2 ? 1 : 0.5; }
    if (n.blink && !p.eyes && !["sleep", "happy"].includes(p.face)) p.eyes = "blink";
    p.props = [];
    if (bookMode) p.props.push({ kind: "book", mode: bookMode, turn: n.act === "read" && n.pageTurn != null ? Math.round(n.pageTurn * 8) / 8 : -1 });
    if (specsHand) p.props.push({ kind: "specs", hand: "R" });
    return p;
  }
  // ---- GrandPip's tummy (shared/village-homelife.js): clutching his belly, the hurried shuffle, the relief
  const GPST = F.GP_STAND, MOMST = F.MOM_STAND, BELLY = { armL: { hand: [-1.8, -6.0, 3.8], elbow: 0.7 }, armR: { hand: [-1.8, -6.0, 3.8], elbow: 0.7 } };
  function tummyPose(n, c) {
    const t = n.actT ?? 0, k = clamp(n.k ?? 0, 0, 1);
    if (n.act === "tummy") {
      const w = Math.sin(t * 9);
      const p = n.seated ? over(SEAT, { ...BELLY, lean: 0.32, side: 0.05 * w, head: [0.25, 0.1 * w, 0.06 * w] }) : over(GPST, { ...BELLY, lean: 0.36, y: -0.9, side: 0.05 * w, head: [0.2, 0.1 * w, 0.06 * w], legL: { foot: [0.6, 0, 0.6] }, legR: { foot: [0.4, 0, 0.2] } });
      Object.assign(p, { face: "sad", browSad: 1 }); if (t % 1.4 < 0.5) p.mouth = "o";
      p.props = []; return p;
    }
    if (n.act === "hurry") {
      const r = base({ ...n, act: "walk" }, c), p = r.pose;
      Object.assign(p, BELLY, { lean: (p.lean ?? 0.17) + 0.18, face: "sad", browSad: 1 }); p.props = (p.props ?? []).filter((q) => q.kind !== "cane");
      return p;
    }
    // relief: up tall, chest out, eyes shut, a long exhale; then a pat or two on the belly
    const e = k < 0.55 ? Math.sin(k / 0.55 * Math.PI) : 0, pat = k >= 0.55 ? Math.abs(Math.sin(t * 9)) : 0;
    const p = over(GPST, { lean: 0.13 - 0.25 * e, sy: 1 + 0.03 * e, head: [-0.3 * e, 0, 0], armL: { hand: [2.2 + 1.2 * e, -7.2, 0.6] }, armR: k >= 0.55 ? { hand: [-1.6, -5.6 + 0.8 * pat, 3.8], elbow: 0.7 } : { hand: [2.2 + 1.2 * e, -7.2, 0.6] } });
    Object.assign(p, { face: "happy", stache: 1 }); if (e > 0.4) p.mouth = "o";
    p.props = []; return p;
  }
  // ---- Mom's cooking acts (shared/village-kitchen.js)
  function cookPose(n) {
    const t = n.actT ?? 0, k = clamp(n.k ?? 0, 0, 1); let p; const props = [];
    switch (n.act) {
      case "whisk": { const a = t * 14; p = over(MOMST, { lean: 0.1, armL: { hand: [-1.6, -4.8, 4.4], elbow: 0.6 }, armR: { hand: [-0.6 + 0.7 * Math.cos(a), -3.6 + 0.3 * Math.sin(a), 5.2 + 0.7 * Math.sin(a)], elbow: 0.5 }, head: [0.3, 0, 0.03 * Math.sin(a)] }); props.push({ kind: "mixBowl" }); break; }
      case "pour": { const e = Math.sin(k * Math.PI); p = over(MOMST, { lean: 0.18, armL: { hand: [-1.6, -4.2 + 1.4 * e, 5.0], elbow: 0.5 }, armR: { hand: [-1.6, -4.2 + 1.4 * e, 5.0], elbow: 0.5 }, head: [0.3, 0, 0] }); props.push(n.held === "skillet" ? { kind: "skillet", flip: -1 } : { kind: "bowl", tip: Math.round(e * 4) / 4 }); break; }
      case "flip": { const j = Math.sin(k * Math.PI); p = over(MOMST, { lean: 0.08, armR: { hand: [1.2, -4.6 + 2.6 * j, 4.6], elbow: 0.4 }, armL: { hand: [-1.0, -6.0, 3.0] }, head: [0.1 - 0.35 * j, 0, 0] }); props.push({ kind: "skillet", flip: Math.round(k * 8) / 8, food: n.dishFood }); break; }
      case "fry": { const w = Math.sin(t * 6); p = over(MOMST, { lean: 0.14, armR: { hand: [1.2, -4.8, 4.6], elbow: 0.4 }, armL: { hand: [-0.6, -4.4 + 0.4 * w, 5.6], elbow: 0.5 }, head: [0.3, 0, 0] }); props.push({ kind: "skillet", flip: -1, food: n.dishFood }, { kind: "fork", hand: "L", dir: [0, -0.6, 0.6] }); break; }
      case "knead": { const a = Math.sin(t * 5); p = over(MOMST, { lean: 0.3, y: -0.3, armL: { hand: [-1.4, -6.4 + 0.7 * Math.max(0, a), 4.8 + 0.6 * a], elbow: 0.5 }, armR: { hand: [-1.4, -6.4 + 0.7 * Math.max(0, -a), 4.8 - 0.6 * a], elbow: 0.5 }, head: [0.35, 0, 0.03 * a] }); props.push({ kind: "dough" }); break; }
      case "chop": { const c2 = Math.abs(Math.sin(t * 9)); p = over(MOMST, { lean: 0.26, armR: { hand: [0.4, -5.6 + 1.6 * c2, 5.0], elbow: 0.5 }, armL: { hand: [-1.6, -6.2, 4.6], elbow: 0.5 }, head: [0.38, 0, 0] }); props.push({ kind: "knife", board: true }); break; }
      case "ladle": { const u = Math.sin(k * Math.PI); p = over(MOMST, { lean: 0.15, armR: { hand: [lerp(1.4, -1.2, k), -5.6 + 2.2 * u, 5.0], elbow: 0.5 }, armL: { hand: [-1.6, -5.4, 4.0], elbow: 0.5 }, head: [0.3, 0, 0] }); props.push({ kind: "ladle", hand: "R", fill: "meat" }); break; }
      default: { const u = Math.sin(t * 3); p = over(MOMST, { lean: 0.15, armL: { hand: [-1.8, -4.6, 4.4], elbow: 0.6 }, armR: { hand: [-0.6, -2.8 + 0.3 * u, 5.2], elbow: 0.5 }, head: [0.3, 0, 0] }); props.push({ kind: "jar" }, { kind: "ladle", hand: "R", fill: "jam" }); break; }   // fill
    }
    Object.assign(p, { face: n.face === "happy" ? "happy" : "smile" });
    if (n.mouth) { p.mouth = n.mouth === 1 ? "talk1" : "talk2"; p.mouthOpen = n.mouth === 2 ? 1 : 0.5; } else if (n.act === "whisk" || n.act === "knead") p.mouth = "hum";
    if (n.blink && !p.eyes) p.eyes = "blink";
    p.props = props; return p;
  }
  const COOK = new Set(["whisk", "pour", "flip", "fry", "knead", "chop", "ladle", "fill"]);
  // Mom holding one of these about (carried, given, set down)
  const CARRY_PROP = { mixBowl: () => ({ kind: "mixBowl" }), bowl: () => ({ kind: "bowl", tip: 0 }), skillet: (n) => ({ kind: "skillet", flip: -1, food: n.dishFood }), dough: () => ({ kind: "dough" }), loaf: () => ({ kind: "loaf" }),
    tray: () => ({ kind: "tray" }), stack: () => ({ kind: "stack" }), knife: () => ({ kind: "knife" }), ladle: () => ({ kind: "ladle", hand: "R", fill: "meat" }), jar: () => ({ kind: "jar" }) };
  const base = F.pose;
  F.pose = (n, c) => {
    if (n.id === "mom") {
      if (COOK.has(n.act)) return { outfit: n.id, pose: cookPose(n), dir: n.dir ?? "S" };
      const r = base(n, c);
      if (r.pose && CARRY_PROP[n.held] && !(r.pose.props ?? []).some((q) => q.kind === n.held)) r.pose.props = [...(r.pose.props ?? []), CARRY_PROP[n.held](n)];
      return r;
    }
    if (n.id !== "grandpip") return base(n, c);
    if (n.act === "tummy" || n.act === "hurry" || n.act === "relief") return { outfit: n.id, pose: tummyPose(n, c), dir: n.dir ?? "S" };
    if (READ_ACTS.has(n.act) && n.seated) { const p = readPose(n); if (n.specs) p.props.push({ kind: "specs", low: n.specs === "low" || undefined }); return { outfit: n.id, pose: p, dir: n.dir ?? "S" }; }
    const r = base(n, c);
    // his spectacles stay on whatever else he does (a snort, a chat), and the book stays in his lap
    if (r.pose && (n.specs || n.held === "book")) {
      r.pose.props = [...(r.pose.props ?? [])];
      if (n.held === "book" && !r.pose.props.some((q) => q.kind === "book")) r.pose.props.push({ kind: "book", mode: n.act === "snort" ? "sag" : "lap" });
      if (n.specs) r.pose.props.push({ kind: "specs", low: n.specs === "low" || undefined });
    }
    return r;
  };
})(typeof window !== "undefined" ? window : globalThis);
