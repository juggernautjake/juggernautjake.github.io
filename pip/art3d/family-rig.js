// The family in the new Dayspring style: the same "3D to pixel art" rig as Pip (rounded shapes posed by a skeleton,
// splatted into a 64×64 cell with 3-tone shading, inner lines and a 1px outline), with new bodies, heads and palettes:
//   GrandPip  bald crown with white tufts, a big white beard and mustache, bushy brows, shirt, patched vest, suspenders
//   Mom       an old-days prairie dress (full skirt to the ankles, puffed sleeves, lace collar), pinafore apron, kerchief
//   Biscuit   a tri-colour hound: long droopy ears, a long body, a deep chest, a long white-tipped tail (a body of his own)
//   Patches   the calico cat · Soot the black cat (bodies of their own)
// Plus the things they hold (Pip.Rig.PropShapes): cane, banjo, pipe, chicken leg, bone, broom, watering can, pie,
// plates of pie slices, a fork, a candle.
(function (root) {
  "use strict";
  const Pip = root.Pip, R = Pip.Rig, K = R.KIT;
  const { blob, capsule, add, sub, mulS, norm, cross, mv, mm, Rx, Ry, Rz, I3, G, smooth, lerp, STEP, dot } = K;
  const MAT = K.MAT;

  // ---------------------------------------------------------------------------------------------- palette
  Object.assign(R.PAL, {
    skinOld: ["#ffdcc8", "#f0b896", "#cf8a74", "#94545e"],
    skinRed: ["#ff9c8c", "#f26a5e", "#c24a4a", "#86303e"],
    // a flush (just the cheeks, nose and brow go pink-red: never the whole head; see drawFlush)
    flushOld: ["#ffb4a4", "#f2867a", "#cc6262", "#8e3e4a"],
    flushMom: ["#ffb8a8", "#f48c80", "#d06a68", "#94444e"],
    mouthIn: ["#8a3444", "#6e2636", "#521a28", "#36101a"],
    smoke: ["#d6d6e2", "#b4b4c6", "#9494aa", "#626280"],
    skinMom: ["#ffe0c8", "#f6c19c", "#dc957a", "#a05a62"],
    beard: ["#ffffff", "#ecebf2", "#c4c3d2", "#8a88a0"],
    shirt: ["#fbf3dc", "#e9dcb8", "#bfae88", "#7d6e58"],
    vest: ["#9c7452", "#7a5638", "#583c2a", "#36241c"],
    vestPatch: ["#b9a16a", "#97804c", "#6e5a38", "#463826"],
    suspender: ["#c4524e", "#a03c3c", "#74282e", "#4a1a22"],
    oldTrousers: ["#8a8ea4", "#686c84", "#4c4e64", "#30324a"],
    boots: ["#8a5a3a", "#684028", "#48291e", "#2c1718"],
    cane: ["#b8844e", "#946234", "#6a4224", "#422816"],
    dress: ["#a8c0ec", "#7f9ad6", "#5c74b2", "#3d4f84"],
    dressDot: ["#fff2f6", "#ffd6e2", "#e8a6bc", "#b07090"],
    apron: ["#ffffff", "#f6f1e8", "#d6cfc2", "#9a9284"],
    lace: ["#ffffff", "#fbf8f2", "#e2dccf", "#aaa294"],
    kerchief: ["#ff8f8f", "#e65f5f", "#b8424a", "#7c2a36"],
    kerchiefDot: ["#ffffff", "#fff4f0", "#f0d0c8", "#c09088"],
    momHair: ["#a8673a", "#82492a", "#5e3220", "#3a1e1c"],
    stocking: ["#f4efe4", "#d8d0c0", "#aea490", "#746a5a"],
    momShoes: ["#6a4a3a", "#4c3228", "#33211c", "#1e1214"],
    // Biscuit
    furTan: ["#f4bc78", "#d6904c", "#a8642e", "#6c3e1e"],
    furSaddle: ["#5a4c50", "#3a3038", "#271f28", "#160f18"],
    furWhite: ["#ffffff", "#f3eee4", "#d4cbbd", "#9a9080"],
    furSpot: ["#b9824c", "#97653a", "#704828", "#4a2e1c"],
    nose: ["#5a4448", "#3a2a30", "#2a1c24", "#1d1630"],
    dogTongue: ["#ffb0c0", "#ff8fa3", "#d96680", "#9c3f58"],
    collar: ["#7fd0c8", "#4fb0a8", "#36847e", "#235a56"],
    // the cats
    calWhite: ["#ffffff", "#f6f2ec", "#d8d0c4", "#9e9486"],
    calOrange: ["#ffc07a", "#f09a48", "#c27030", "#80461e"],
    calBlack: ["#5a5260", "#3c3644", "#29242e", "#1a161e"],
    sootFur: ["#4a4458", "#2e2a3a", "#1f1c28", "#141018"],
    catEye: ["#e6ff8a", "#b8e05a", "#86b040", "#4e7028"],
    catNose: ["#ffb4c0", "#f48aa0", "#c86a80", "#8a4458"],
    // props
    banjoWood: ["#e0a868", "#c08048", "#8f5a30", "#5c381e"],
    banjoHead: ["#fffbea", "#f4ead0", "#d4c8a8", "#9a8e74"],
    banjoNeck: ["#8a5a3a", "#6a4028", "#4a2a1c", "#2c1812"],
    metal: ["#f2f4fa", "#c8ccd8", "#9096a8", "#5a6072"],
    tin: ["#cfe0e8", "#a2bccb", "#76909f", "#4a5e6c"],
    meat: ["#f0b45a", "#c8823a", "#985828", "#62361c"],
    boneW: ["#fffaf0", "#f0e6d0", "#c9bc9c", "#8e8268"],
    straw: ["#fbe9a0", "#e6c870", "#b8984a", "#7a6232"],
    // GrandPip's straw hat: two weaves (light and dark straw, alternating) and the dark ribbon band
    hatStraw: ["#fff2b0", "#f2d27a", "#cfa452", "#8c6a2e"], hatStrawDk: ["#f0d488", "#dcb25e", "#ad823a", "#715020"],
    hatBand: ["#8a4a3c", "#683428", "#4a221c", "#2c1210"],
    crust: ["#ffd890", "#eab460", "#c08440", "#84552a"],
    filling: ["#ff8aa0", "#e0506a", "#b03450", "#741c34"],
    plate: ["#ffffff", "#f2f4fa", "#cfd4e2", "#959cb0"],
    pipeWood: ["#9a6a46", "#764a2e", "#523220", "#321e14"],
    // the Captain's Briar Pipe (gifts.js): dark polished briar, an amber stem; and GrandPip's butterscotch
    briar: ["#c4724a", "#8a4228", "#5c2818", "#36140c"], amber: ["#ffe6a8", "#f6b448", "#c87e20", "#8a5012"], butterscotch: ["#fff0b0", "#f8c440", "#d08a1c", "#8a5810"],
    wax: ["#fffbe8", "#fbefc8", "#ddcca0", "#a49670"],
    flame: ["#fffbe0", "#fff0a0", "#ffc860", "#e08a30"],
    appleSkin: ["#ff9a9a", "#e2475a", "#b8303e", "#7a1e2c"],
    pearSkin: ["#f6f6b0", "#d6dc62", "#a4ae40", "#6a7228"],
    // wool yarn (the ball the cats run off with): the yarn ball painter's wool look (shared/yarn-ball.js, yarn-catalogue look.ball)
    wool: ["#fbf4e4", "#e9dcc0", "#c2aa82", "#8a7454"], woolLine: ["#d8c6a0", "#a88e64", "#86704c", "#5e4c32"],
    knitRed: ["#ff9a9a", "#e65f5f", "#b8424a", "#7c2a36"], knitWhite: ["#ffffff", "#f4f0ea", "#d4cec4", "#9a9286"], knitGold: ["#e2a440", "#c98a2a", "#9c661c", "#5e3c10"],
    knitBlue: ["#a8c0ec", "#7f9ad6", "#5c74b2", "#3d4f84"], knitGreen: ["#a8e8b4", "#7ec88a", "#4c9a5a", "#2e6a3a"], knitGreenDk: ["#8ed09c", "#64b072", "#3e8048", "#245830"],
    knitPurple: ["#c4b8f4", "#9a8ad8", "#6a5ab0", "#463a80"],
    knitBoots: ["#c8aa88", "#a88a6a", "#7a5e44", "#4e3a2a"], knitMitt: ["#a8e8b4", "#7ec88a", "#4c9a5a", "#2e6a3a"],
    // each knitted piece has its own materials (so a collectible's colors swap in without touching anything else)
    hatMain: ["#e2a440", "#c98a2a", "#9c661c", "#5e3c10"], hatTrim: ["#ffffff", "#f4f0ea", "#d4cec4", "#9a9286"], hatPom: ["#ffb0b0", "#e65f5f", "#b8424a", "#7c2a36"],
    scarfMain: ["#a8c0ec", "#7f9ad6", "#5c74b2", "#3d4f84"], scarfTrim: ["#ffffff", "#f4f0ea", "#d4cec4", "#9a9286"],
    mittMain: ["#a8e8b4", "#7ec88a", "#4c9a5a", "#2e6a3a"], mittTrim: ["#ffffff", "#f4f0ea", "#d4cec4", "#9a9286"],
    satchel: ["#d8a06a", "#b07a46", "#82542e", "#55331c"], satchelDk: ["#a8744a", "#8a5a30", "#643e22", "#3e2414"], buckle: ["#fff4b0", "#f2d27a", "#c8a040", "#8a6a20"],
    woodSeat: ["#d49a62", "#b07a46", "#82542e", "#55331c"],
    canGreen: ["#a8e09a", "#62b06a", "#3c8050", "#245238"], water: ["#e8f8ff", "#a8e0ff", "#6ab4e8", "#3a7ab8"], kibble: ["#d8a868", "#a8743e", "#7a5028", "#4e3218"],
  });
  // Moonsteel (the treasure yarn, tailoring's steel helm and mail): silver-blue metal with a moonlit rim; one fixed look
  // (shared/knit-colors.js Knit.FIXED), not a colour variant. mailLeather: the mail's belt and the helm's chin strap
  { const KF = root.Village?.Knit; Object.assign(R.PAL, { moonsteel: KF?.STEEL ?? ["#f4f8ff", "#bccbe4", "#8494b8", "#4e5878"], moonsteelDk: KF?.STEEL_DK ?? ["#d2def2", "#97a6c6", "#66749a", "#3c4462"], moonsteelRim: KF?.RIM ?? ["#ffffff", "#c8e2ff", "#86b0e4", "#4a6a9e"], mailLeather: ["#a8744a", "#7a5232", "#573722", "#3a2216"], mailRing: ["#8a99ba", "#67769c", "#4a5678", "#2e3450"] }); }
  // Mom's knitting in every color (shared/knit-colors.js): k_<color> and a darker k_<color>Dk for each
  const KN = root.Village?.Knit;
  if (KN) for (const [id, c] of Object.entries(KN.COLORS)) { R.PAL["k_" + id] = KN.ramp(c.hex); R.PAL["k_" + id + "Dk"] = KN.ramp(KN.mix(c.hex, "#2a1c3a", 0.16)); }
  R.rebuildPalette();

  // ---------------------------------------------------------------------------------------------- helpers
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  // a ring-swept torso (like the peasant's), with a material picker per point
  function sweep(ctx, T, rings, mat, opt = {}) {
    const { B, cam, pose: p } = ctx;
    const hemY = rings[0][0], top = rings[rings.length - 1][0];
    const at = (h) => { let i = 0; while (i < rings.length - 2 && rings[i + 1][0] < h) i++; const a = rings[i], b = rings[i + 1], t = (h - a[0]) / (b[0] - a[0]), k = smooth(0, 1, t) * 0.5 + 0.5 * t; return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), (b[1] - a[1]) / (b[0] - a[0])]; };
    const n = Math.ceil((top - hemY) / STEP), sway = p.hem ?? [0, 0];
    for (let ir = 0; ir <= n; ir++) {
      const h = hemY + ir * STEP; let [rx, rz, slope] = at(h);
      const below = Math.max(0, ((opt.swayFrom ?? 0.6) - h) / (opt.swayLen ?? 5.2));
      const ox = sway[0] * below * below * (opt.swayK ?? 1.4), oz = sway[1] * below * below * (opt.swayK ?? 1.4);
      // a twirl (p.flare 0..1, Mom's spins): the skirt below the waist swings out wide like a bell
      if (opt.flareK && p.flare) { const fk = 1 + opt.flareK * p.flare * Math.min(1, below) * Math.min(1, below); rx *= fk; rz *= fk; }
      const na = Math.max(10, Math.ceil(2 * Math.PI * Math.max(rx, rz) / STEP));
      for (let ia = 0; ia < na; ia++) {
        const a = 2 * Math.PI * ia / na, ca = Math.cos(a), sa = Math.sin(a);
        const m = mat(h, a, ca, sa, p); if (m == null) continue;
        const lp = [sa * rx + ox, h, ca * rz + oz];
        const nn = norm([sa / rx, slope * 0.45 + (h > 6 ? 0.15 : 0), ca / rz]);
        K.splat(B, cam, add(T.o, mv(T.M, lp)), mv(T.M, nn), MAT[m], G.torso, opt.hi ? { hi: opt.hi } : undefined);
      }
    }
  }
  // A red face (p.flush, 0..1: coughing, straining, embarrassed): a thin shell over the front of the face that turns only
  // the cheeks, the nose and (for a bald man) the brow pink-red. It never covers the crown, the hair or the beard, and it
  // stays clear of where the eyes and mouth get stamped (those need the plain skin under them).
  const headShape = (u) => { let k = 1; if (u[1] < 0) { const d = -u[1]; k *= 1 - 0.13 * Math.pow(d, 1.6) * (1 - 0.55 * Math.max(0, u[2])); if (u[2] > 0.3) k *= 1 + 0.035 * Math.max(0, u[2]) * d; } if (u[1] > 0.2) k *= 1 + 0.02 * u[1]; return k; };
  function drawFlush(ctx, Hd, mat, brow) {
    const { B, cam, pose: p } = ctx, r = R.BODY.head, amt = p.flush ?? 0;
    if (amt <= 0) return;
    const M = MAT[mat], ax = Math.abs;
    blob(B, cam, Hd.c, [r[0] + 0.12, r[1] + 0.12, r[2] + 0.12], Hd.M, (u) => {
      if (u[2] < 0.42) return null;
      const cheek = ax(u[0]) > 0.3 && ax(u[0]) < 0.8 && u[1] < -0.26 && u[1] > -0.62 + (amt < 0.6 ? 0.12 : 0);
      const fore = brow && amt >= 0.6 && u[1] > 0.3 && u[1] < 0.6 && ax(u[0]) < 0.55 && u[2] > 0.62;
      return cheek || fore ? M : null;
    }, G.head, { hi: 0.5, shape: headShape });
    // the nose goes red too
    blob(B, cam, add(Hd.c, mv(Hd.M, [0, -1.6, r[2] - 0.1])), [0.9, 0.85, 0.9], Hd.M, () => M, G.head, { bias: -0.05 });
  }
  // how open a mouth is, from the pose (mouthOpen if given, else from the mouth shape or the face preset's mouth)
  const OPEN = { o: 0.55, grin: 0.45, talk1: 0.4, talk2: 0.85, talk3: 1, shout: 1, yawn: 1.2, tongue: 0.6, wobble: 0.25, pout: 0.2 };
  function mouthOpen(p) { if (p.mouthOpen != null && p.mouth && /talk/.test(p.mouth)) return p.mouthOpen; const m = p.mouth ?? R.FACES[p.face]?.mouth; return OPEN[m] ?? 0; }
  // a little cough of smoke in front of his mouth (p.coughPuff 0..1: 1 right as he coughs, fading as it drifts up)
  function drawCoughPuff(ctx, Hd) {
    const { B, cam, pose: p } = ctx, a = p.coughPuff ?? 0, r = R.BODY.head;
    if (a <= 0) return;
    // it bursts out past his fist and billows off to his left and up, clear of the white beard so it reads as smoke
    const age = 1 - a, base = add(Hd.c, mv(Hd.M, [-r[0] * 0.8, -r[1] * 0.45, r[2] + 2.6]));
    for (const [dx, dy, dz, rr] of [[-0.6, 0, 0.6, 1.7], [-2.6, 1.2, 1.4, 1.5], [-4.2, 2.8, 1.0, 1.25], [-3.0, 4.4, 1.8, 1.0]]) {
      const cc = add(base, mv(Hd.M, [dx * (0.7 + age * 0.7), dy * (0.7 + age * 0.6) + age * 2.0, dz]));
      const s = rr * (0.75 + age * 0.5) * (0.6 + 0.4 * a);
      blob(B, cam, cc, [s, s, s], I3, () => MAT.smoke, G.gear, { hi: 0.2, dbias: 3 });
    }
  }
  R.Gear.register("face", "momFace", { draw(ctx, Hd) { drawFlush(ctx, Hd, "flushMom", false); } });
  const boot = (ctx, P, g, mat) => blob(ctx.B, ctx.cam, add(P.ankle, mv(P.footM, [0, -0.45, 1.05])), [1.7, 1.2, 2.4], P.footM, () => MAT[mat], g, { shape: (u) => (u[1] < -0.4 ? 0.92 : 1) });

  // ---------------------------------------------------------------------------------------------- GrandPip
  R.Gear.register("body", "elder", {
    legs(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.legF : G.legB, gf = side.front ? G.footF : G.footB;
      capsule(B, cam, P.hip, P.knee, 2.2, 1.9, () => MAT.oldTrousers, g, P.kneeFront);
      capsule(B, cam, P.knee, P.ankle, 1.9, 1.65, (t) => (t > 0.86 ? MAT.vest : MAT.oldTrousers), g, P.kneeFront);
      boot(ctx, P, gf, "boots");
    },
    torso(ctx, T) {
      const RINGS = [[-2.3, 4.9, 3.7], [-1.0, 4.85, 3.7], [0.4, 4.75, 3.65], [1.8, 5.0, 3.95], [3.8, 5.35, 4.1], [5.8, 5.4, 3.9], [7.6, 5.3, 3.6], [8.8, 4.8, 3.3], [9.7, 3.7, 2.8], [10.4, 2.5, 2.1], [10.9, 1.3, 1.4]];
      sweep(ctx, T, RINGS, (h, a, ca, sa) => {
        if (h < 0.2) return "oldTrousers";
        const front = ca > 0.25;
        const open = front && Math.abs(sa) < 0.18 + Math.max(0, h - 6) * 0.07;     // the vest hangs open: a V of shirt
        if (h > 9.1) return "shirt";                                                 // the collar
        if (open) {
          if (Math.abs(Math.abs(sa) - 0.12) < 0.045 && h < 9) return "suspender";    // the suspenders, under the open vest
          if (Math.abs(sa) < 0.03 && (Math.round(h * 1.1) % 2 === 0) && h > 1 && h < 8.5) return "metal";   // shirt buttons
          return "shirt";
        }
        if (!front && Math.abs(sa) < 0.15 && ca < -0.6 && h > 0.6 && h < 8.6) return "suspender";
        // the patch on the vest (its left, low)
        if (ca > 0.2 && sa < -0.35 && sa > -0.75 && h > 1.8 && h < 4.2) return "vestPatch";
        return "vest";
      });
    },
    arm(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.armF : G.armB;
      capsule(B, cam, P.sh, P.el, 1.75, 1.5, () => MAT.shirt, g, P.elbowFront);
      capsule(B, cam, P.el, P.wr, 1.5, 1.3, (t) => (t > 0.82 ? MAT.shirt : MAT.shirt), g, P.elbowFront);
      const r = P.fist ? 1.7 : 1.5;
      blob(B, cam, add(P.wr, mulS(norm(sub(P.wr, P.el)), r * 0.7)), [r, r * 0.95, r], I3, () => ctx.skin, g);
    },
  });
  // bald crown, white tufts over the ears and a few wisps on top
  R.Gear.register("hair", "elder", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      for (const s of [-1, 1]) {
        for (const [u, rr] of [[[s * 0.92, 0.12, -0.15], [1.9, 1.7, 2.2]], [[s * 0.82, 0.02, -0.6], [1.7, 1.6, 1.9]], [[s * 0.55, -0.05, -0.88], [1.6, 1.5, 1.6]]]) {
          const c = add(Hd.c, mv(Hd.M, [u[0] * r[0], u[1] * r[1], u[2] * r[2]]));
          blob(B, cam, add(c, mulS(p.hair, 0.25)), rr, Hd.M, () => MAT.beard, G.hair, { hi: 0.4, shape: (q) => 1 + 0.12 * Math.sin(q[0] * 7 + q[1] * 5) });
        }
        // a wispy tuft sticking out
        const base = add(Hd.c, mv(Hd.M, [s * (r[0] + 0.6), 0.9, -0.4]));
        capsule(B, cam, base, add(add(base, mv(Hd.M, [s * 1.6, 1.4, -0.3])), mulS(p.hair, 0.5)), 1.0, 0.3, () => MAT.beard, G.hair);
      }
      if (p.strawHat) return;                        // (under his straw hat: no wisp on top)
      const top = add(Hd.c, mv(Hd.M, [0.2, r[1] + 0.2, -0.3]));
      capsule(B, cam, top, add(add(top, mv(Hd.M, [0.9, 1.7, 0.6])), mulS(p.hair, 0.6)), 0.55, 0.2, () => MAT.beard, G.hair);
    },
  });
  // GrandPip's straw hat (a good farmer's hat): a wide brim, noticeably wider than his head, with a slightly frayed edge,
  // a rounded crown that covers his bald top, a dark ribbon band, the straw woven light and dark. c: the middle of the
  // brim, M: its frame (y up through the crown). On his head (gear "straw") or in his hand (prop "strawHat")
  const HAT = { brim: [13.6, 0.85, 12.6], crown: [8.7, 6.4, 8.3], crownY: 0.6, band: [0.04, 0.3] };
  const weave = (lp) => ((Math.floor(lp[0] * 0.95 + 40) + Math.floor(lp[2] * 0.95 + 40) + Math.floor(lp[1] * 0.95 + 40)) % 2 ? MAT.hatStraw : MAT.hatStrawDk);
  function strawHat(ctx, c, M, g = G.gear) {
    const { B, cam } = ctx;
    // the brim: a flat disc, the rim ragged (a few straws short, some darker ends sticking out)
    blob(B, cam, c, HAT.brim, M, (u, lp) => {
      const rr = Math.hypot(u[0], u[2]);
      if (rr > 0.9) { const a = Math.round((Math.atan2(u[0], u[2]) + Math.PI) * 9); return hash(a, 3) < 0.22 ? MAT.hatStrawDk : weave(lp); }
      return weave(lp);
    }, g, { hi: 0.35, shape: (u) => { const a = Math.round((Math.atan2(u[0], u[2]) + Math.PI) * 9); return 1 - 0.05 * hash(a, 7) * Math.hypot(u[0], u[2]); } });
    // the crown: a rounded dome over his head (only the part above the brim), the ribbon band low around it
    blob(B, cam, add(c, mv(M, [0, HAT.crownY, -0.2])), HAT.crown, M, (u, lp) => (u[1] < -0.02 ? null : u[1] < HAT.band[1] && u[1] > HAT.band[0] ? MAT.hatBand : weave(lp)), g, { hi: 0.4, shape: (u) => (u[1] > 0.75 ? 0.97 : 1) });
  }
  R.Gear.register("hat", "straw", {
    draw(ctx, Hd) {
      const r = R.BODY.head;
      // sits low and level on his head: the brim just above his bushy brows (tipped back a touch, so his eyes show)
      strawHat(ctx, add(Hd.c, mv(Hd.M, [0, r[1] * 0.4, -0.5])), mm(Hd.M, Rx(-0.08)));
    },
  });
  // the beard, the mustache and the bushy brows
  R.Gear.register("face", "beard", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      const P = (u) => add(Hd.c, mv(Hd.M, [u[0] * r[0], u[1] * r[1], u[2] * r[2]]));
      const chew = p.chew ?? 0, open = p.mouthOpen ?? 0;
      drawFlush(ctx, Hd, "flushOld", true);
      drawCoughPuff(ctx, Hd);
      // the beard: a big soft wedge from the jaw down over the chest (the chin drops when he chews or laughs)
      blob(B, cam, add(P([0, -0.78 - open * 0.08, 0.62]), mulS(p.hair, 0.15)), [5.6, 4.4 + chew * 0.3, 3.4], Hd.M, (u) => (u[1] > 0.55 && u[2] > 0.2 ? null : MAT.beard), G.hair, { hi: 0.45, shape: (u) => (u[1] < 0 ? 1 - 0.22 * (-u[1]) ** 2 * Math.abs(u[0]) : 1) + 0.05 * Math.sin(u[0] * 11 + u[1] * 7) });
      blob(B, cam, add(P([0, -1.18 - open * 0.08, 0.5]), mulS(p.hair, 0.3)), [3.6, 3.0, 2.6], Hd.M, () => MAT.beard, G.hair, { hi: 0.45 });
      for (const s of [-1, 1]) blob(B, cam, P([s * 0.86, -0.38, 0.42]), [1.6, 2.6, 2.0], Hd.M, () => MAT.beard, G.hair, { hi: 0.45 });   // the sideburns into the beard
      // the mustache: two curls under the nose, lifting when he smiles
      const lift = p.stache ?? 0;
      for (const s of [-1, 1]) {
        const a = P([s * 0.1, -0.36, 0.96]), b = add(P([s * 0.52, -0.5 + lift * 0.1, 0.82]), [0, 0, 0]);
        capsule(B, cam, a, b, 1.15, 0.65, () => MAT.beard, G.hair, [0, 0, 1], { hi: 0.4, dbias: 0.6 });
        blob(B, cam, add(b, mv(Hd.M, [s * 0.4, -0.4 + lift * 0.4, -0.1])), [0.6, 0.6, 0.6], Hd.M, () => MAT.beard, G.hair, { dbias: 0.6 });
      }
      // bushy brows (they move with the mood: up when surprised, knitted down when cross, the inner ends up when sad);
      // set high enough to leave the eyes clear
      const bro = p.browLift ?? 0, frown = p.browKnit ?? 0, sad = p.browSad ?? 0;
      for (const s of [-1, 1]) {
        const c = P([s * 0.4, 0.24 + bro * 0.08 - frown * 0.04, 0.93]);
        blob(B, cam, c, [1.5, 0.62, 0.7], mm(Hd.M, Rz(s * (frown * 0.45 - sad * 0.45 - 0.08))), () => MAT.beard, G.hair, { hi: 0.4, dbias: 0.8 });
      }
      // his mouth: hidden under the mustache unless it's open (talking, laughing, an "o", a yawn): then a dark opening
      // shows in the beard below it, bigger the wider it opens
      const mo = mouthOpen(p);
      if (mo > 0.05) blob(B, cam, P([0, -0.6 - mo * 0.1, 0.98]), [1.0 + mo * 0.5, 0.45 + mo * 0.75, 0.5], Hd.M, (u) => (u[1] > 0.55 && mo > 0.5 ? MAT.beard : MAT.mouthIn), G.gear, { dbias: 1.6, hi: -2 });
    },
  });
  // ---- the things Mom knits Pip
  R.Gear.register("hat", "beanie", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      // a mustard knit cap: a ribbed cream brim, a cream stripe round the middle, and a little knitted stem curling
      // off to one side on top (no ball on the crown)
      blob(B, cam, add(Hd.c, mv(Hd.M, [0, 1.4, -0.4])), [r[0] + 1.0, r[1] * 0.74, r[2] + 1.0], Hd.M, (u) => (u[1] < 0.05 ? null : u[1] < 0.2 ? MAT.hatTrim : u[1] > 0.38 && u[1] < 0.47 ? MAT.hatTrim : MAT.hatMain), G.gear, { hi: 0.2 });
      const top = add(add(Hd.c, mv(Hd.M, [0, 1.4 + r[1] * 0.74 - 0.2, -0.4])), mulS(p.hair, 0.25)), mid = add(top, mv(Hd.M, [0.8, 1.4, 0])), tip = add(mid, mv(Hd.M, [1.5, 0.3, 0]));
      capsule(B, cam, top, mid, 1.05, 0.9, () => MAT.hatMain, G.gear, [0, 0, 1], { dbias: 2, hi: 0.2 });
      capsule(B, cam, mid, tip, 0.9, 0.7, () => MAT.hatMain, G.gear, [0, 0, 1], { dbias: 2.2, hi: 0.2 });
    },
  });
  // the pom-pom beanie (the rarest hat style): the same cap with a big fluffy ball on the crown in a second color
  R.Gear.register("hat", "beaniePom", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      blob(B, cam, add(Hd.c, mv(Hd.M, [0, 1.4, -0.4])), [r[0] + 1.0, r[1] * 0.74, r[2] + 1.0], Hd.M, (u) => (u[1] < 0.05 ? null : u[1] < 0.2 ? MAT.hatTrim : MAT.hatMain), G.gear, { hi: 0.2 });
      const top = add(add(Hd.c, mv(Hd.M, [0, 1.4 + r[1] * 0.74 + 0.9, -0.4])), mulS(p.hair, 0.35));
      blob(B, cam, top, [2.0, 1.8, 2.0], Hd.M, (u) => ((Math.round(u[0] * 5 + u[1] * 4 + u[2] * 3) % 3) ? MAT.hatPom : MAT.hatTrim), G.gear, { dbias: 2.2, hi: 0.5 });
    },
  });
  // hair tucked under a hat (or a helmet): only what peeks out below the brim, the fringe and the sideburns
  R.Gear.register("hair", "tucked", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      blob(B, cam, Hd.c, [r[0] + 0.6, r[1] + 0.6, r[2] + 0.6], Hd.M, (u) => {
        const A = Math.abs(Math.atan2(u[0], u[2]));
        const line = A < 1.05 ? 0.58 : A < 1.75 ? 0.18 : -0.5;
        return u[1] > line && u[1] < 0.42 ? MAT.hair : null;
      }, G.hair, { hi: 0.42 });
      for (const [u0, d0, l, rb] of [[[-0.1, 0.3, 0.92], [-0.8, -0.6, 0.15], 2.6, 1.3], [[0.35, 0.3, 0.86], [-0.45, -0.85, 0.15], 1.8, 1.1]]) {
        const base = add(Hd.c, mv(Hd.M, [u0[0] * (r[0] + 0.3), u0[1] * (r[1] + 0.3), u0[2] * (r[2] + 0.3)])), dir = norm(mv(Hd.M, d0));
        capsule(B, cam, base, add(add(base, mulS(dir, l)), mulS(p.hair, 1 + l * 0.15)), rb, 0.35, () => MAT.hair, G.hair, [0, 1, 0], { hi: 0.42 });
      }
    },
  });
  R.Gear.register("hands", "mittens", {
    draw(ctx, s) {
      // a green mitten over each hand (with a white cuff), following the hand everywhere
      const f = norm(sub(s.wr, s.el)), c = add(s.wr, mulS(f, 1.25));
      blob(ctx.B, ctx.cam, c, [2.0, 1.9, 2.0], I3, () => MAT.mittMain, ctx.front ? G.armF : G.armB, { hi: 0.45, dbias: 0.3 });
      capsule(ctx.B, ctx.cam, add(s.wr, mulS(f, -0.3)), add(s.wr, mulS(f, 0.4)), 1.6, 1.6, () => MAT.mittTrim, G.armF, [0, 0, 1], { dbias: 0.3 });
    },
  });
  // Pip's leather satchel: a strap from his right shoulder across the chest (and the back) to the bag on his left hip
  R.Gear.register("back", "satchel", {
    draw(ctx, T) {
      const { B, cam, pose: p } = ctx, at = (c) => add(T.o, mv(T.M, c));
      const run = (pts) => { for (let i = 0; i < pts.length - 1; i++) capsule(B, cam, at(pts[i]), at(pts[i + 1]), 0.75, 0.75, () => MAT.satchelDk, G.gear, [0, 0, 1], { hi: 0.4 }); };
      run([[3.6, 9.9, 0.2], [2.6, 8.6, 2.6], [0.4, 6.2, 3.4], [-2.0, 3.8, 3.3], [-3.9, 2.2, 2.2]]);
      run([[3.6, 9.9, 0.2], [2.4, 8.4, -2.6], [0.0, 5.6, -3.2], [-2.4, 3.4, -2.9], [-3.9, 2.2, -1.8]]);
      // the bag (it swings a touch with his motion), its flap and a brass buckle
      const sw = mulS(p.tail ?? [0, 0, 0], 0.5), bag = add(at([-5.0, 1.0, 0.4]), sw);
      blob(B, cam, bag, [1.5, 2.5, 3.0], T.M, () => MAT.satchel, G.gear, { hi: 0.45 });
      blob(B, cam, add(bag, mv(T.M, [-0.55, 1.2, 0])), [1.2, 1.4, 3.1], T.M, () => MAT.satchelDk, G.gear, { hi: 0.4 });
      blob(B, cam, add(bag, mv(T.M, [-1.4, 0.0, 0])), [0.5, 0.6, 0.6], T.M, () => MAT.buckle, G.gear, { hi: 0.6 });
    },
  });
  R.Gear.register("neck", "knitScarf", {
    draw(ctx, T) {
      const { B, cam, pose: p } = ctx, y = 10.0, n = Math.ceil(2 * Math.PI * 4 / STEP);
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, c = [Math.sin(a) * 3.4, y - 0.3 * Math.cos(a), Math.cos(a) * 2.8]; blob(B, cam, add(T.o, mv(T.M, c)), [1.5, 1.35, 1.5], T.M, () => (Math.floor(i / (n / 8)) % 2 ? MAT.scarfMain : MAT.scarfTrim), G.neck, { hi: 0.5 }); }
      // one long tail down the front, swinging a little
      const a = add(T.o, mv(T.M, [1.6, y - 0.6, 2.8])), b = add(add(a, mv(T.M, [0.4, -6.0, 0.8])), mulS(p.tail, 1.4));
      capsule(B, cam, a, b, 1.3, 1.1, (t) => (Math.floor(t * 5) % 2 ? MAT.scarfMain : MAT.scarfTrim), G.neck);
    },
  });
  // ---- Moonsteel armor Mom knits from the treasure yarn (tailoring.js steelHelm / steelMail; armor-ready: wardrobe .armor)
  // the helm: a rounded steel cap down to the brow, a riveted brow band, a moon-blue crest ridge front to back, a nose
  // guard and two little cheek plates. hi 0.32: the metal catches a broad bright highlight (its glint)
  R.Gear.register("hat", "steelHelm", {
    draw(ctx, Hd) {
      const { B, cam } = ctx, r = R.BODY.head, P = (q) => add(Hd.c, mv(Hd.M, q)), M = { hi: 0.55 };
      blob(B, cam, P([0, 0.6, -0.3]), [r[0] + 1.3, r[1] + 0.9, r[2] + 1.3], Hd.M, (u) => {
        const A = Math.abs(Math.atan2(u[0], u[2])), low = A < 1.3 ? 0.12 : lerp(0.12, -0.32, smooth(1.3, 2.4, A));   // (lower at the back: a nape guard)
        if (u[1] < low) return null;
        if (u[1] < low + 0.15) return Math.abs(Math.sin(Math.atan2(u[0], u[2]) * 5)) > 0.93 ? MAT.moonsteel : MAT.moonsteelRim;   // the band, its rivets
        if (Math.abs(u[0]) < 0.11 && u[1] > 0.35) return MAT.moonsteelRim;   // the crest's stripe
        return MAT.moonsteel;
      }, G.gear, M);
      // the crest ridge: a raised fin over the crown
      for (let i = 0; i <= 6; i++) { const a = -0.95 + i * 0.32, q = [0, 0.6 + Math.cos(a) * (r[1] + 1.3), -0.3 + Math.sin(a) * (r[2] + 1.6)]; blob(B, cam, P(q), [0.55, 0.75, 0.75], Hd.M, () => MAT.moonsteelRim, G.gear, { hi: 0.5, dbias: 0.4 }); }
      // the nose guard, down the front of the face from the band
      capsule(B, cam, P([0, 2.2, r[2] + 0.9]), P([0, -1.5, r[2] + 0.7]), 0.7, 0.55, () => MAT.moonsteel, G.gear, [0, 0, 1], { hi: 0.5, dbias: 1.2 });
      // cheek plates, hanging from the band over the ears
      for (const sx of [-1, 1]) blob(B, cam, P([sx * (r[0] + 0.4), -0.6, -0.6]), [0.8, 2.9, 2.6], Hd.M, (u) => (u[1] < -0.8 ? MAT.moonsteelRim : MAT.moonsteelDk), G.gear, { hi: 0.55, dbias: 0.4 });
    },
  });
  // the mail shirt: a knitted hauberk of moonsteel rings over his own shape (his trousers, boots and any knitted pants
  // stay), a leather belt with a brass buckle, a moon-blue rim at the hem, collar and sleeve ends, mail sleeves to the elbow
  const mailRing = (h, a) => { const row = Math.floor((h + 9) / 1.8); return row % 2 && (Math.floor(a * 16 / (2 * Math.PI) + (row % 4 === 1 ? 0.5 : 0)) % 2) ? MAT.mailRing : MAT.moonsteel; };
  R.Gear.register("body", "steelMail", {
    legs(ctx, side, P) { R.Gear.get("body", "peasant").legs(ctx, side, P); },
    torso(ctx, T) {
      const { B, cam, pose: p } = ctx;
      const RR = [[-4.4, 5.8, 4.5], [-3.4, 5.4, 4.2], [-1.6, 4.9, 3.7], [0.2, 4.6, 3.45], [1.4, 4.65, 3.5], [3.6, 5.1, 3.7], [5.8, 5.35, 3.7], [7.6, 5.3, 3.55], [8.8, 4.75, 3.25], [9.7, 3.65, 2.75], [10.4, 2.45, 2.15], [10.9, 1.2, 1.3]];
      const hemY = RR[0][0], sway = p.hem, lift = p.hemLift;
      const nring = Math.ceil((RR[RR.length - 1][0] - hemY) / STEP);
      const at = (h) => { let i = 0; while (i < RR.length - 2 && RR[i + 1][0] < h) i++; const a = RR[i], b = RR[i + 1], k = (h - a[0]) / (b[0] - a[0]); return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), (b[1] - a[1]) / (b[0] - a[0])]; };
      for (let ir = 0; ir <= nring; ir++) {
        const h = hemY + ir * STEP, [rx, rz, slope] = at(h);
        const below = Math.max(0, (0.6 - h) / 5.2), ox = sway[0] * below * below * 1.0, oz = sway[1] * below * below * 1.0;
        const na = Math.max(10, Math.ceil(2 * Math.PI * Math.max(rx, rz) / STEP));
        for (let ia = 0; ia < na; ia++) {
          const a = 2 * Math.PI * ia / na, ca = Math.cos(a), sa = Math.sin(a);
          const hemAt = hemY + 0.45 * Math.abs(Math.sin(a * 9)) + lift * Math.max(0, ca) * 2.2;   // a scalloped hem
          if (h < hemAt) continue;
          let mat;
          if (h < hemAt + 0.8) mat = MAT.moonsteelRim;
          else if (h > 0.1 && h < 1.4) mat = Math.abs(sa + 0.05) < 0.16 && ca > 0 ? MAT.buckle : MAT.mailLeather;   // the belt, its buckle in front
          else if (h >= 9.0 && ca > 0.5 && Math.abs(sa) < (h - 8.9) * 0.5) mat = MAT.skin;   // a little round neck
          else if (h >= 8.6) mat = MAT.moonsteelRim;   // the collar
          else mat = mailRing(h, a);
          const lp = [sa * rx + ox, h, ca * rz + oz];
          const n = norm([sa / rx, slope * 0.45 + (h > 6 ? 0.15 : 0), ca / rz]);
          K.splat(B, cam, mv(T.M, lp).map((v, i) => v + T.o[i]), mv(T.M, n), mat, G.torso, mat === MAT.mailLeather || mat === MAT.skin ? undefined : { hi: 0.62 });
        }
      }
    },
    arm(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.armF : G.armB;
      capsule(B, cam, P.sh, P.el, 1.85, 1.55, (t, ang) => (t > 0.86 ? MAT.moonsteelRim : mailRing(t * 6, ang)), g, P.elbowFront, { hi: 0.62 });
      capsule(B, cam, P.el, P.wr, 1.4, 1.15, () => MAT.skin, g, P.elbowFront);
      const rr = P.fist ? 1.75 : 1.5;
      blob(B, cam, add(P.wr, mulS(norm(sub(P.wr, P.el)), rr * 0.7)), [rr, rr * 0.95, rr], I3, () => MAT.skin, g);
    },
  });
  R.OUTFITS.grandpip = { body: "elder", hair: "elder", neck: null, hat: null, back: null, hands: null, held: null, face: "beard", skin: "skinOld" };
  R.OUTFITS.grandpipStraw = { ...R.OUTFITS.grandpip, hat: "straw" };

  // ---------------------------------------------------------------------------------------------- Mom
  R.Gear.register("body", "prairie", {
    legs(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.legF : G.legB, gf = side.front ? G.footF : G.footB;
      capsule(B, cam, P.hip, P.knee, 1.6, 1.4, () => MAT.stocking, g, P.kneeFront);
      capsule(B, cam, P.knee, P.ankle, 1.4, 1.15, () => MAT.stocking, g, P.kneeFront);
      blob(B, cam, add(P.ankle, mv(P.footM, [0, -0.5, 0.95])), [1.35, 1.05, 2.1], P.footM, () => MAT.momShoes, gf);
    },
    torso(ctx, T) {
      const p = ctx.pose;
      // the full skirt to the ankles (it sways and swishes), a fitted bodice, the lace collar
      const RINGS = [[-11.6, 7.4, 6.4], [-10.6, 7.3, 6.3], [-7.5, 6.8, 5.8], [-4.2, 6.0, 5.0], [-1.6, 5.0, 4.0], [0.2, 4.1, 3.2], [1.4, 4.0, 3.1], [3.4, 4.4, 3.4], [5.4, 4.9, 3.8], [7.2, 4.9, 3.5], [8.6, 4.4, 3.2], [9.5, 3.4, 2.6], [10.3, 2.3, 2.0], [10.9, 1.3, 1.4]];
      sweep(ctx, T, RINGS, (h, a, ca, sa) => {
        // the hem: a white petticoat edge, softly scalloped
        const hem = -11.6 + 0.3 * Math.max(0, Math.sin(a * 12)) + (p.hemLift ?? 0) * Math.max(0, ca) * 2.6 + (p.flare ?? 0) * 1.8;
        if (h < hem) return null;
        if (h < hem + 0.7) return "lace";
        if (h > 9.2 && h < 10.4) return Math.sin(a * 14) > -0.2 ? "lace" : "lace";                    // the lace collar
        const apronSkirt = ca > 0.3 && Math.abs(sa) < 0.62 && h > -9.6 && h < 0.4;
        const bib = ca > 0.35 && Math.abs(sa) < 0.36 && h >= 0.4 && h < 7.0;
        if (h >= 0.2 && h < 1.0) return "apron";                                                       // the apron's waistband, all the way round
        if (apronSkirt || bib) { if (bib && h > 6.4) return "lace"; return "apron"; }
        // the calico: little flowers on the dress
        const dot = hash(Math.round(a * 9), Math.round(h * 1.4)) > 0.82;
        return dot ? "dressDot" : "dress";
      }, { swayFrom: 0.6, swayLen: 12, swayK: 2.2, flareK: 0.45 });
      // the apron strings, tied in a bow at the back
      const { B, cam } = ctx, bow = add(T.o, mv(T.M, [0, 0.6, -3.4]));
      for (const s of [-1, 1]) blob(B, cam, add(bow, mv(T.M, [s * 1.2, 0.2, -0.2])), [1.1, 0.8, 0.5], T.M, () => MAT.apron, G.tail);
      for (const s of [-1, 1]) capsule(B, cam, bow, add(add(bow, mv(T.M, [s * 0.8, -2.6, -0.3])), mulS(p.tail, 1.2)), 0.45, 0.35, () => MAT.apron, G.tail);
    },
    arm(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.armF : G.armB;
      // a puffed sleeve rolled up to the elbow, then her forearm
      blob(B, cam, add(P.sh, mulS(sub(P.el, P.sh), 0.32)), [2.2, 2.3, 2.2], I3, () => MAT.dress, g, { hi: 0.45 });
      capsule(B, cam, P.sh, P.el, 1.6, 1.35, (t) => (t > 0.78 ? MAT.dressDot : MAT.dress), g, P.elbowFront);
      capsule(B, cam, P.el, P.wr, 1.15, 1.0, () => ctx.skin, g, P.elbowFront);
      const r = P.fist ? 1.45 : 1.3;
      blob(B, cam, add(P.wr, mulS(norm(sub(P.wr, P.el)), r * 0.7)), [r, r * 0.95, r], I3, () => ctx.skin, g);
    },
  });
  // neat hair parted in the middle, a bun at the back, a red kerchief over it, tied at the nape
  R.Gear.register("hair", "bun", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      blob(B, cam, Hd.c, [r[0] + 0.55, r[1] + 0.6, r[2] + 0.55], Hd.M, (u) => {
        const az = Math.abs(Math.atan2(u[0], u[2]));
        const line = az < 1.0 ? 0.42 - 0.12 * Math.abs(u[0]) : az < 1.7 ? lerp(0.42, -0.1, smooth(1.0, 1.6, az)) : lerp(-0.1, -0.55, smooth(1.7, 2.6, az));
        return u[1] > line ? MAT.momHair : null;
      }, G.hair, { hi: 0.42 });
      // the side curls framing her face
      for (const s of [-1, 1]) blob(B, cam, add(Hd.c, mv(Hd.M, [s * (r[0] + 0.1), -1.6, 1.4])), [1.0, 2.0, 1.0], Hd.M, () => MAT.momHair, G.hair, { hi: 0.4 });
      // the bun
      blob(B, cam, add(add(Hd.c, mv(Hd.M, [0, 2.4, -r[2] - 1.0])), mulS(p.hair, 0.3)), [2.6, 2.4, 2.2], Hd.M, () => MAT.momHair, G.hair, { hi: 0.42 });
    },
  });
  R.Gear.register("hat", "kerchief", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      blob(B, cam, add(Hd.c, mv(Hd.M, [0, 0.3, -0.5])), [r[0] + 0.75, r[1] + 0.55, r[2] + 0.75], Hd.M, (u) => {
        const az = Math.abs(Math.atan2(u[0], u[2]));
        if (u[1] < (az < 1.2 ? 0.74 : az < 2.2 ? lerp(0.74, 0.32, smooth(1.2, 2.2, az)) : 0.3)) return null;
        return hash(Math.round(u[0] * 6), Math.round(u[1] * 6 + u[2] * 6)) > 0.78 ? MAT.kerchiefDot : MAT.kerchief;
      }, G.gear, { hi: 0.45 });
      // the knot at the nape and two little tails that flutter behind
      const knot = add(Hd.c, mv(Hd.M, [0, -0.8, -r[2] - 1.2]));
      blob(B, cam, knot, [1.2, 1.0, 1.0], Hd.M, () => MAT.kerchief, G.gear);
      for (const s of [-1, 1]) capsule(B, cam, knot, add(add(knot, mv(Hd.M, [s * 1.4, -2.4, -0.6])), mulS(p.tail, 1.4)), 0.7, 0.35, () => MAT.kerchief, G.gear);
    },
  });
  R.OUTFITS.mom = { body: "prairie", hair: "bun", neck: null, hat: "kerchief", back: null, hands: null, held: null, face: "momFace", skin: "skinMom" };

  // ---------------------------------------------------------------------------------------------- held things
  const PS = R.PropShapes;
  const hand = (sk, h = "R") => { const s = sk.sides[h]; const f = norm(sub(s.wr, s.el)); return { at: add(s.wr, mulS(f, 1.2)), f, s }; };
  const disc = (ctx, c, r, M, mat, g, opt) => blob(ctx.B, ctx.cam, c, r, M ?? I3, typeof mat === "function" ? mat : () => MAT[mat], g ?? G.gear, opt);
  // the straw hat in his hand (putting it on, taking it off): held by the brim, level, the crown up
  PS.strawHat = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "L");
    strawHat(ctx, add(at, [0, 1.2, 0]), mm(sk.T.M, Rx(pr.tip ?? 0)));
  };
  PS.cane = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "R");
    const foot = [at[0] + (pr.out ?? 0.6), 0.25, at[2] + (pr.fwd ?? 1.4)];
    capsule(ctx.B, ctx.cam, add(at, [0, 1.4, 0]), foot, 0.55, 0.5, () => MAT.cane, G.gear, [0, 0, 1], { hi: 0.4, dbias: 0.5 });
    // the crook
    capsule(ctx.B, ctx.cam, add(at, [0, 1.4, 0]), add(at, [0, 2.2, 1.6]), 0.55, 0.5, () => MAT.cane, G.gear);
  };
  PS.banjo = (ctx, pr, sk) => {
    const T = sk.T;
    let pot, neckEnd, M;
    if (pr.mode === "carry") {
      const { at } = hand(sk, pr.hand ?? "L");
      neckEnd = add(at, [0, 3.2, 0.4]); pot = add(at, [0, -6.2, 0.6]);
      M = mm(T.M, Rx(0.12));
    } else {
      // cradled low on his lap (where it shows below the beard): the pot by his right knee, the neck angled up to his left
      pot = add(T.o, mv(T.M, [2.4, 0.6, 6.0])); neckEnd = add(T.o, mv(T.M, [-9.4, 6.8, 6.6]));
      M = mm(T.M, mm(Rz(0.62), Rx(0.35)));
    }
    // the pot (a wooden rim, a cream drum head with a darker centre where it's played, a few brackets)
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; disc(ctx, add(pot, mv(M, [Math.cos(a) * 4.1, Math.sin(a) * 4.1, 0.2])), [0.35, 0.35, 0.5], M, "metal", G.gear, { dbias: 1.3 }); }
    disc(ctx, pot, [4.2, 4.2, 1.1], M, (u) => (u[2] > 0.45 && Math.hypot(u[0], u[1]) < 0.8 ? MAT.banjoHead : MAT.banjoWood), G.gear, { hi: 0.5, dbias: 1.2 });
    capsule(ctx.B, ctx.cam, pot, neckEnd, 0.8, 0.65, (t) => (t > 0.15 && Math.floor(t * 14) % 3 === 0 ? MAT.metal : MAT.banjoNeck), G.gear, [0, 0, 1], { dbias: 1.2 });   // frets
    disc(ctx, add(neckEnd, mv(M, [0, 0.6, 0])), [1.1, 1.7, 0.7], M, "banjoNeck", G.gear, { dbias: 1.2 });
    for (const k of [-1, 1]) disc(ctx, add(neckEnd, mv(M, [k * 1.1, 0.6, 0])), [0.35, 0.35, 0.35], M, "metal", G.gear, { dbias: 1.3 });                                           // tuning pegs
    // the strings, from the tailpiece over the drum to the head
    capsule(ctx.B, ctx.cam, add(pot, mv(M, [0, -3.2, 1.0])), add(neckEnd, mv(M, [0, -0.6, 0.5])), 0.12, 0.12, () => MAT.lace, G.gear, [0, 0, 1], { dbias: 1.5 });
  };
  PS.pipe = (ctx, pr, sk) => {
    if (pr.briar) return briarPipe(ctx, pr, sk);
    if (pr.mouth) {
      // in the corner of his mouth: the stem out past the mustache, the bowl hanging below and out beyond the beard
      const Hd = sk.head, r = R.BODY.head, Mh = Hd.M;
      const lip = add(Hd.c, mv(Mh, [r[0] * 0.42, -r[1] * 0.5, r[2] * 0.96]));
      const bend = add(Hd.c, mv(Mh, [r[0] * 0.95, -r[1] * 0.62, r[2] * 1.05]));
      const bowl = add(Hd.c, mv(Mh, [r[0] * 1.18, -r[1] * 0.42, r[2] * 1.02]));
      capsule(ctx.B, ctx.cam, lip, bend, 0.32, 0.38, () => MAT.pipeWood, G.gear, [0, 0, 1], { dbias: 2.2 });
      disc(ctx, bowl, [1.15, 1.45, 1.15], Mh, (u) => (u[1] > 0.7 ? MAT.nose : MAT.pipeWood), G.gear, { dbias: 2.2, hi: 0.5 });
      if (pr.lit) disc(ctx, add(bowl, mv(Mh, [0, 1.45, 0])), [0.75, 0.3, 0.75], Mh, "flame", G.gear, { hi: -2, dbias: 2.4 });
      return;
    }
    const { at, f } = hand(sk, pr.hand ?? "R");
    const bowl = add(at, [0, 1.0, 0.2]);
    disc(ctx, bowl, [1.05, 1.35, 1.05], I3, (u) => (u[1] > 0.7 ? MAT.nose : MAT.pipeWood), G.gear, { dbias: 0.8, hi: 0.5 });
    capsule(ctx.B, ctx.cam, bowl, add(bowl, add(mulS(f, -0.3), [pr.stem ?? -1.6, 0.8, 0.5])), 0.32, 0.28, () => MAT.pipeWood, G.gear, [0, 0, 1], { dbias: 0.8 });
    if (pr.lit) disc(ctx, add(bowl, [0, 1.0, 0]), [0.45, 0.35, 0.45], I3, "flame", G.gear, { hi: -2, dbias: 1 });
  };
  // the Captain's Briar Pipe (GrandPip's gift, gifts.js): a big polished bowl, a curved shank, a silver band, an amber
  // stem. pr.turn (radians): him turning it over in his hands
  function briarPipe(ctx, pr, sk) {
    if (pr.mouth) {
      const Hd = sk.head, r = R.BODY.head, Mh = Hd.M;
      const lip = add(Hd.c, mv(Mh, [r[0] * 0.42, -r[1] * 0.5, r[2] * 0.96]));
      const band = add(Hd.c, mv(Mh, [r[0] * 0.8, -r[1] * 0.66, r[2] * 1.06]));
      const bend = add(Hd.c, mv(Mh, [r[0] * 1.05, -r[1] * 0.8, r[2] * 1.08]));
      const bowl = add(Hd.c, mv(Mh, [r[0] * 1.28, -r[1] * 0.5, r[2] * 1.04]));
      capsule(ctx.B, ctx.cam, lip, band, 0.3, 0.34, () => MAT.amber, G.gear, [0, 0, 1], { dbias: 2.2, hi: 0.6 });
      disc(ctx, band, [0.48, 0.48, 0.48], Mh, "metal", G.gear, { dbias: 2.3, hi: 0.8 });
      capsule(ctx.B, ctx.cam, band, bend, 0.42, 0.5, () => MAT.briar, G.gear, [0, 0, 1], { dbias: 2.2 });
      disc(ctx, bowl, [1.35, 1.75, 1.35], Mh, (u) => (u[1] > 0.72 ? MAT.nose : MAT.briar), G.gear, { dbias: 2.2, hi: 0.7 });
      if (pr.lit) disc(ctx, add(bowl, mv(Mh, [0, 1.7, 0])), [0.85, 0.32, 0.85], Mh, "flame", G.gear, { hi: -2, dbias: 2.4 });
      return;
    }
    const { at, f } = hand(sk, pr.hand ?? "R");
    const a = pr.turn ?? 0, ca = Math.cos(a), sa = Math.sin(a);
    const rot = (v) => [v[0] * ca + v[2] * sa, v[1], -v[0] * sa + v[2] * ca];
    const bowl = add(at, [0, 1.4, 0.8]);
    disc(ctx, bowl, [1.7, 2.1, 1.7], I3, (u) => (u[1] > 0.75 ? MAT.nose : MAT.briar), G.gear, { dbias: 1.6, hi: 0.8 });
    const sh = add(bowl, rot(add(mulS(f, -0.2), [-1.8, -0.9, 0.4]))), band = add(sh, rot([-0.7, 0.2, 0.1])), tip = add(band, rot([-1.9, 1.5, 0.4]));
    capsule(ctx.B, ctx.cam, bowl, sh, 0.75, 0.6, () => MAT.briar, G.gear, [0, 0, 1], { dbias: 1.6 });
    disc(ctx, band, [0.65, 0.65, 0.65], I3, "metal", G.gear, { dbias: 1.7, hi: 0.9 });
    capsule(ctx.B, ctx.cam, band, tip, 0.48, 0.36, () => MAT.amber, G.gear, [0, 0, 1], { dbias: 1.7, hi: 0.7 });
    if (pr.lit) disc(ctx, add(bowl, [0, 1.65, 0]), [0.7, 0.4, 0.7], I3, "flame", G.gear, { hi: -2, dbias: 1.8 });
  }
  // a butterscotch in its twist of cellophane (GrandPip's treat for Pip, gifts.js)
  PS.butterscotch = (ctx, pr, sk) => {
    const { f, s } = hand(sk, pr.hand ?? "R"), c = add(add(s.wr, mulS(f, 1.8)), pr.off ?? [0, 0, 0]);
    disc(ctx, c, [1.3, 1.1, 1.1], I3, "butterscotch", G.gear, { hi: 0.8, dbias: 2.2 });
    for (const d of [-1, 1]) disc(ctx, add(c, [d * 1.6, 0, 0]), [0.7, 0.8, 0.6], I3, MAT.wrapper != null ? "wrapper" : "metal", G.gear, { dbias: 2.2 });
  };
  PS.leg = (ctx, pr, sk) => {
    const { at, f } = hand(sk, pr.hand ?? "R");
    const left = 1 - (pr.bite ?? 0) * 0.55;
    const up = norm(add(f, [0, 1.6, 0.3]));
    capsule(ctx.B, ctx.cam, at, add(at, mulS(up, -1.4)), 0.45, 0.6, () => MAT.boneW, G.gear, [0, 0, 1], { dbias: 0.8 });
    disc(ctx, add(at, mulS(up, -1.9)), [0.65, 0.65, 0.65], I3, "boneW", G.gear, { dbias: 0.8 });
    disc(ctx, add(at, mulS(up, 1.4 * left)), [1.5 * left + 0.3, 2.1 * left + 0.2, 1.5 * left + 0.3], I3, "meat", G.gear, { hi: 0.4, dbias: 0.8 });
  };
  PS.bone = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "R");
    const a = add(at, [-1.6, 0, 0]), b = add(at, [1.6, 0, 0]);
    capsule(ctx.B, ctx.cam, a, b, 0.45, 0.45, () => MAT.boneW, G.gear, [0, 0, 1], { dbias: 0.8 });
    for (const e of [a, b]) for (const d of [-0.5, 0.5]) disc(ctx, add(e, [0, d, 0]), [0.5, 0.5, 0.5], I3, "boneW", G.gear, { dbias: 0.8 });
  };
  PS.broom = (ctx, pr, sk) => {
    const L = sk.sides.L.wr, Rr = sk.sides.R.wr;
    if (pr.carry) {
      // carried upright in her right hand, the bristles down by her feet
      const at = hand(sk, "R").at, top = add(at, [0.2, 6.5, 0.4]), low = [at[0] + 0.4, 4.4, at[2] + 0.8];
      capsule(ctx.B, ctx.cam, top, low, 0.5, 0.5, () => MAT.cane, G.gear, [0, 0, 1], { dbias: 0.8 });
      capsule(ctx.B, ctx.cam, low, [low[0], 0.5, low[2] + 0.4], 1.3, 2.4, (t) => (t < 0.18 ? MAT.suspender : MAT.straw), G.gear, [0, 0, 1], { hi: 0.4, dbias: 0.8 });
      return;
    }
    // sweeping: the upper hand on the top of the handle, the lower hand halfway down, the bristles flat on the floor ahead
    const hi = L[1] > Rr[1] ? L : Rr, lo = hi === L ? Rr : L, sw = pr.sw ?? 0;
    const end = [lo[0] * 0.4 + sw * 3.2, 0.9, Math.max(lo[2], hi[2]) + 4.2];
    const d = norm(sub(end, hi)), top = sub(hi, mulS(d, 2.2));
    capsule(ctx.B, ctx.cam, top, end, 0.5, 0.5, () => MAT.cane, G.gear, [0, 0, 1], { dbias: 0.8 });
    const bd = norm([d[0], 0, d[2]]), side = norm(cross([0, 1, 0], bd));
    capsule(ctx.B, ctx.cam, add(end, mulS(side, -1.6)), add(end, mulS(side, 1.6)), 1.0, 1.0, () => MAT.suspender, G.gear, [0, 0, 1], { dbias: 0.8 });
    blob(ctx.B, ctx.cam, add(add(end, mulS(bd, 1.6)), [0, -0.3, 0]), [2.6, 1.0, 1.8], Ry(Math.atan2(bd[0], bd[2])), () => MAT.straw, G.gear, { hi: 0.4, dbias: 0.8 });
  };
  // Mom's kitchen things (her chores indoors): a wooden spoon, a rolling pin (in both hands, over a sheet of dough), a
  // dust cloth, the fire poker
  PS.spoon = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "R");
    const tip = add(at, [0.2, -3.4, 0.8]);
    capsule(ctx.B, ctx.cam, add(at, [0, 1.4, -0.2]), tip, 0.35, 0.35, () => MAT.cane, G.gear, [0, 0, 1], { dbias: 0.8 });
    disc(ctx, tip, [0.75, 0.55, 0.75], I3, "cane", G.gear, { dbias: 0.8, hi: 0.4 });
  };
  PS.rollingPin = (ctx, pr, sk) => {
    const a = sk.sides.L.wr, b = sk.sides.R.wr, d = norm(sub(b, a)), mid = mulS(add(a, b), 0.5);
    capsule(ctx.B, ctx.cam, sub(a, mulS(d, 1.6)), add(b, mulS(d, 1.6)), 0.8, 0.8, () => MAT.cane, G.gear, [0, 0, 1], { hi: 0.4, dbias: 0.9 });
    if (pr.dough) blob(ctx.B, ctx.cam, add(mid, [0, -1.1, 0.4]), [3.4, 0.45, 2.4], I3, () => MAT.boneW, G.gear, { hi: 0.3, dbias: 0.6 });
  };
  PS.cloth = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "R");
    blob(ctx.B, ctx.cam, add(at, [0, -0.2, 0.3]), [1.4, 0.8, 1.3], I3, (u) => (u[1] > 0.3 ? MAT.lace : MAT.knitBlue), G.gear, { hi: 0.4, dbias: 1.0 });
  };
  PS.poker = (ctx, pr, sk) => {
    const { at, f } = hand(sk, pr.hand ?? "R");
    const end = add(at, add(mulS(f, 4.6), [0, -1.4, 0]));
    capsule(ctx.B, ctx.cam, add(at, mulS(f, -1.2)), end, 0.32, 0.28, () => MAT.metal, G.gear, [0, 0, 1], { dbias: 0.9 });
    capsule(ctx.B, ctx.cam, end, add(end, [0, 0.9, 0.5]), 0.28, 0.24, () => MAT.metal, G.gear, [0, 0, 1], { dbias: 0.9 });
  };
  PS.can = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "R");
    const tilt = pr.tilt ?? 0, M = Rx(tilt * 0.75);
    const body = add(at, mv(M, [0, -2.6, 1.2]));
    disc(ctx, body, [2.5, 2.3, 2.9], M, (u) => (u[1] > 0.75 ? MAT.tin : MAT.canGreen), G.gear, { hi: 0.45, dbias: 1.0 });
    const spoutA = add(body, mv(M, [0, 0.4, 2.4])), spoutB = add(body, mv(M, [0, 2.6, 5.6]));
    capsule(ctx.B, ctx.cam, spoutA, spoutB, 0.6, 0.42, () => MAT.canGreen, G.gear, [0, 0, 1], { dbias: 1.0 });
    disc(ctx, add(body, mv(M, [0, 2.8, 5.9])), [0.95, 0.5, 0.95], M, "tin", G.gear, { dbias: 1.0 });
    capsule(ctx.B, ctx.cam, add(body, mv(M, [0, 2.4, -1.4])), add(body, mv(M, [0, 2.4, 1.2])), 0.35, 0.35, () => MAT.tin, G.gear, [0, 0, 1], { dbias: 1.0 });   // the handle
    if (tilt > 0.5) { const rose = add(body, mv(M, [0, 2.8, 6.2])); for (let i = 0; i < 4; i++) { const q = add(rose, [((i * 7) % 3 - 1) * 0.7, -1.6 - i * 2.6, 0.6 + i * 0.5]); if (q[1] > 0.4) disc(ctx, q, [0.4, 0.55, 0.4], I3, "water", G.gear, { hi: 0.2, dbias: 1.2 }); } }
  };
  // something carried in front with both hands (a pie, a plate)
  const carried = (sk) => mulS(add(sk.sides.L.wr, sk.sides.R.wr), 0.5);
  function pieDish(ctx, c, r = 3.4) {
    disc(ctx, c, [r, 0.9, r * 0.9], I3, (u) => (u[1] > 0.5 && Math.hypot(u[0], u[2]) < 0.75 ? (hash(Math.round(u[0] * 6), Math.round(u[2] * 6)) > 0.7 ? MAT.filling : MAT.crust) : MAT.crust), G.gear, { hi: 0.4, dbias: 1 });
    disc(ctx, add(c, [0, -0.6, 0]), [r + 0.4, 0.4, r * 0.9 + 0.4], I3, "plate", G.gear, { dbias: 1 });
  }
  function plate(ctx, c, r = 3.0) { disc(ctx, c, [r, 0.35, r * 0.85], I3, "plate", G.gear, { hi: 0.4, dbias: 1 }); }
  function slice(ctx, c, rot = 0) {
    const M = Ry(rot);
    disc(ctx, add(c, [0, 0.7, 0]), [1.5, 0.75, 1.1], M, (u) => (u[1] > 0.4 ? MAT.crust : u[2] > 0.3 ? MAT.filling : MAT.crust), G.gear, { hi: 0.4, dbias: 1.1 });
  }
  PS.pie = (ctx, pr, sk) => pieDish(ctx, add(carried(sk), [0, 0.6, 1.4]));
  PS.slices = (ctx, pr, sk) => { const c = add(carried(sk), [0, 0.4, 1.4]); plate(ctx, c, 3.4); slice(ctx, add(c, [-1.2, 0, 0]), 0.4); slice(ctx, add(c, [1.3, 0, 0.2]), -0.5); };
  PS.slice = (ctx, pr, sk) => {
    // one slice on a plate: in one hand (held out), or on his lap with both hands near it
    const c = pr.lap ? add(sk.T.o, mv(sk.T.M, [0, 1.2, 4.6])) : add(hand(sk, pr.hand ?? "L").at, [0, 0.3, 0.6]);
    plate(ctx, c, 2.6); if (!pr.eaten) slice(ctx, c, 0.3); else if (pr.eaten < 1) slice(ctx, add(c, [0.3, -0.25, 0]), 0.3 + pr.eaten);
  };
  PS.fork = (ctx, pr, sk) => {
    const { at, f } = hand(sk, pr.hand ?? "R");
    const d = norm(add(f, pr.dir ?? [0, 0.6, 0.4]));
    const tip = add(at, mulS(d, 3.0));
    capsule(ctx.B, ctx.cam, add(at, mulS(d, -0.6)), tip, 0.3, 0.28, () => MAT.metal, G.gear, [0, 0, 1], { hi: 0.3, dbias: 1.2 });
    const side = norm(cross(d, [0, 0, 1]));
    for (const k of [-0.45, 0, 0.45]) capsule(ctx.B, ctx.cam, add(tip, mulS(side, k)), add(add(tip, mulS(side, k)), mulS(d, 1.1)), 0.18, 0.15, () => MAT.metal, G.gear, [0, 0, 1], { dbias: 1.2 });
    if (pr.bite) disc(ctx, add(tip, mulS(d, 0.8)), [0.8, 0.6, 0.8], I3, "filling", G.gear, { dbias: 1.3 });
  };

  // ---- the bow and arrows (and crafting work)
  const BOWW = MAT.banjoWood, STR = MAT.lace;
  function stave(ctx, grip, up, back, bend, g = G.gear) {
    // a recurved stave: from the grip up and down, bending back (toward the archer) by "bend"
    const seg = 6, pts = [];
    for (let i = -seg; i <= seg; i++) { const t = i / seg; pts.push(add(add(grip, mulS(up, t * 9.6)), mulS(back, (1 - t * t) * -0.8 + t * t * (0.6 + bend * 2.8)))); }
    for (let i = 0; i < pts.length - 1; i++) capsule(ctx.B, ctx.cam, pts[i], pts[i + 1], i === seg - 1 || i === seg ? 0.85 : 0.62, 0.62, () => BOWW, g, [0, 0, 1], { hi: 0.4, dbias: 1.2 });
    return { top: pts[pts.length - 1], bot: pts[0] };
  }
  function arrowShape(ctx, tail, dir, len = 11, g = G.gear) {
    const tip = add(tail, mulS(dir, len));
    capsule(ctx.B, ctx.cam, tail, tip, 0.26, 0.26, () => MAT.cane, g, [0, 0, 1], { dbias: 1.4 });
    blob(ctx.B, ctx.cam, tip, [0.5, 0.5, 0.5], I3, () => MAT.metal, g, { dbias: 1.4 });
    const side = norm(cross(dir, [0, 1, 0.001]));
    for (const k of [-1, 1]) capsule(ctx.B, ctx.cam, add(tail, mulS(dir, 0.6)), add(add(tail, mulS(dir, -0.6)), mulS(side, k * 0.9)), 0.3, 0.2, () => MAT.kerchief, g, [0, 0, 1], { dbias: 1.4 });
  }
  PS.bowAim = (ctx, pr, sk) => {
    const L = sk.sides.L, R = sk.sides.R, T = sk.T;
    const grip = add(L.wr, mulS(norm(sub(L.wr, L.el)), 1.0));
    const fwd = norm(sub(grip, R.wr)), up = norm(mv(T.M, [0, 1, 0])), back = mulS(fwd, -1);
    const d = pr.draw ?? 0;
    const { top, bot } = stave(ctx, grip, up, back, d);
    // the string: tip to tip, pulled back to his right hand while he draws (straight and quivering after the release)
    const nock = d > 0.02 ? add(R.wr, mulS(fwd, 0.6)) : mulS(add(top, bot), 0.5);
    capsule(ctx.B, ctx.cam, top, nock, 0.16, 0.16, () => STR, G.gear, [0, 0, 1], { dbias: 1.3 });
    capsule(ctx.B, ctx.cam, nock, bot, 0.16, 0.16, () => STR, G.gear, [0, 0, 1], { dbias: 1.3 });
    if (d > 0.02) arrowShape(ctx, nock, fwd, Math.max(9, Math.hypot(...sub(grip, nock)) + 3));
  };
  PS.bowLow = (ctx, pr, sk) => { const L = sk.sides.L, grip = add(L.wr, [0, 0.4, 0.4]); const { top, bot } = stave(ctx, grip, norm([0.15, 1, 0.35]), [0, 0, -1], 0); capsule(ctx.B, ctx.cam, top, bot, 0.16, 0.16, () => STR, G.gear, [0, 0, 1], { dbias: 1.3 }); };
  // the bow out and ready while he walks about (arms.js): carried low in whichever hand is nearer the camera, so it shows
  PS.bowCarry = (ctx, pr, sk) => {
    const dz = (h) => ctx.cam.screen(ctx.cam.world(sk.sides[h].wr))[2];
    const h = dz("L") >= dz("R") ? "L" : "R", S = sk.sides[h], grip = add(S.wr, [0, 0.3, 0.5]), k = h === "L" ? 1 : -1;
    const { top, bot } = stave(ctx, grip, norm([0.12 * k, 1, 0.3]), [0, 0, -1], 0);
    capsule(ctx.B, ctx.cam, top, bot, 0.16, 0.16, () => STR, G.gear, [0, 0, 1], { dbias: 1.3 });
  };
  PS.bowBack = (ctx, pr, sk) => {
    const T = sk.T, c = add(T.o, mv(T.M, [0.4, 5.2, -4.4])), up = norm(mv(T.M, [-0.55, 1, -0.1]));
    const { top, bot } = stave(ctx, c, up, norm(mv(T.M, [0, 0, -1])), 0, G.torso);
    capsule(ctx.B, ctx.cam, top, bot, 0.16, 0.16, () => STR, G.torso, [0, 0, 1], { dbias: 0.2 });
  };
  PS.work = (ctx, pr, sk) => { const at = hand(sk, "L").at; capsule(ctx.B, ctx.cam, add(at, [-2.6, 0.3, 0.4]), add(at, [3.4, 0.6, 1.2]), 0.4, 0.35, () => MAT.cane, G.gear, [0, 0, 1], { dbias: 1 }); };
  PS.overhead = (ctx, pr, sk) => {
    const c = add(hand(sk, "R").at, [0, 2.4, 0.4]), what = pr.item ?? "bow";
    if (what === "bow") { const { top, bot } = stave(ctx, add(c, [0, 3.0, 0]), [0.15, 1, 0.1], [-1, 0, 0], 0.2); capsule(ctx.B, ctx.cam, top, bot, 0.16, 0.16, () => STR, G.gear); }
    else for (const k of [-1, 0, 1]) arrowShape(ctx, add(c, [k * 0.8, -1, 0.4]), norm([k * 0.15, 1, 0.1]), 10);
  };
  PS.yarnMouth = () => {};
  PS.knitting = (ctx, pr, sk) => {
    // Made to read at game zoom: two long dark needles, one in each hand, crossing in an X above the work and clicking
    // together on each stitch (pr.click 0..1); the piece on the needles, a red-and-cream striped panel hanging between her
    // hands that gets longer as it grows (pr.progress 0..1); the finished part over her knees; her knitting basket on the
    // floor at her right with the ball of yarn in it (pr.ball) and the strand running up to the needles
    const L = sk.sides.L.wr, Rr = sk.sides.R.wr, T = sk.T, prog = pr.progress ?? 0, click = pr.click ?? 0;
    const kv = root.Village?.Knit?.look(pr.variant), kMain = kv ? MAT[kv.mainMat] ?? MAT.knitRed : MAT.knitRed, kTrim = kv ? MAT[kv.trimMat] ?? MAT.knitWhite : MAT.knitWhite;
    const stripe = (v, n) => (Math.floor((v + 1) * n) % 2 ? kMain : kTrim);
    // the finished part, over her knees and down the front of her skirt (grows with the work)
    const g = 0.3 + 1.2 * prog, lap = add(T.o, mv(T.M, [0, -1.2, 5.4]));
    blob(ctx.B, ctx.cam, lap, [3.2 + g * 0.6, 0.8, 1.6 + g * 0.8], T.M, (u) => stripe(u[2], 2 + g * 1.5), G.gear, { dbias: 0.8, hi: 0.4 });
    if (prog > 0.15) blob(ctx.B, ctx.cam, add(lap, mv(T.M, [0, -1.0 - g, 1.6 + g * 0.6])), [3.0 + g * 0.5, 0.6 + g, 0.7], T.M, (u) => stripe(u[1], 1.5 + g), G.gear, { dbias: 0.7 });
    // the piece on the needles: hangs from the needles between her hands
    const mid = mulS(add(L, Rr), 0.5), half = Math.max(1.5, Math.hypot(L[0] - Rr[0], L[2] - Rr[2]) / 2 - 0.1), len = 1.4 + 3.0 * prog;
    const top = add(mid, [0, 1.2, 1.6]);
    blob(ctx.B, ctx.cam, add(top, [0, -len / 2, 0.3]), [half, len / 2 + 0.3, 0.55], I3, (u) => stripe(u[1], 1 + len * 0.45), G.gear, { dbias: 1.2, hi: 0.5 });
    // the two needles: from behind each hand up and in, the tips crossing above the work (they meet on the click)
    for (const [w, s] of [[L, -1], [Rr, 1]]) {
      const butt = add(w, [s * 1.8, -1.3, -0.3]), tip = add(top, [-s * (1.3 - 1.1 * click), 3.6 + 0.3 * click, 0.9]);
      capsule(ctx.B, ctx.cam, butt, tip, 0.45, 0.32, () => MAT.banjoNeck, G.gear, [0, 0, 1], { dbias: 3.6, hi: 0.3 });
      blob(ctx.B, ctx.cam, butt, [0.75, 0.75, 0.75], I3, () => MAT.knitRed, G.gear, { dbias: 3.6 });
    }
    // the basket at her right side on the floor, the ball of yarn in it, the strand looping up to the work
    const bk = add(T.o, mv(T.M, [7.6, 0, 2.6])); bk[1] = 1.7;
    blob(ctx.B, ctx.cam, bk, [3.1, 1.9, 2.5], I3, (u) => (u[1] > 0.55 ? null : u[1] > 0.3 ? MAT.cane : (Math.round(u[0] * 5 + u[1] * 4) % 2 ? MAT.straw : MAT.woodSeat)), G.gear, { dbias: 0.3, hi: 0.4 });
    blob(ctx.B, ctx.cam, add(bk, [0, -0.1, 0]), [2.6, 1.2, 2.1], I3, () => MAT.cane, G.gear, { dbias: 0.2, bias: -0.6 });   // its dark inside
    if (pr.ball) {
      const ball = add(bk, [0, 1.6, 0.4]);
      // (knitting Moonsteel: the shimmering silver-blue ball, its strand silver too)
      // (in the colour she's knitting with: the piece's own colours, shared/knit-colors.js; her red blanket otherwise; as 2D)
      const stl = kv?.style === "steel", yA = stl ? MAT.moonsteel : kv ? kMain : MAT.knitRed, yB = stl ? MAT.moonsteelRim : kv ? MAT[kv.mainDkMat] ?? kMain : MAT.kerchief;
      blob(ctx.B, ctx.cam, ball, [1.5, 1.4, 1.5], I3, (u) => ((Math.round(u[0] * 4 + u[1] * 3) % 2) ? yA : yB), G.gear, { dbias: 0.5, hi: stl ? 0.3 : 0.4 });
      const sag = add(mulS(add(ball, top), 0.5), [0, -1.6, 0.8]);
      capsule(ctx.B, ctx.cam, ball, sag, 0.3, 0.3, () => yA, G.gear, [0, 0, 1], { dbias: 1 });
      capsule(ctx.B, ctx.cam, sag, add(top, [0.6, -0.6, 0.4]), 0.3, 0.3, () => yA, G.gear, [0, 0, 1], { dbias: 1.3 });
    }
  };
  PS.garment = (ctx, pr, sk) => {
    const c = add(mulS(add(sk.sides.L.wr, sk.sides.R.wr), 0.5), [0, 1.0, 1.6]), k = pr.item;
    // (a collectible piece, pr.variant "hat~red~cream": its own color and trim; plain kinds look as they always did)
    const vr = root.Village?.Knit?.look(pr.variant ?? k), vm = vr && MAT[vr.mainMat], vt = vr && MAT[vr.trimMat];
    // Moonsteel: the helm held up by its rim (crest on top, nose guard down), or the mail shirt held up by its shoulders
    if (k === "steelHelm") {
      blob(ctx.B, ctx.cam, c, [3.0, 2.6, 2.7], I3, (u) => (u[1] < -0.35 ? null : u[1] < -0.12 ? MAT.moonsteelDk : Math.abs(u[0]) < 0.14 ? MAT.moonsteelRim : MAT.moonsteel), G.gear, { dbias: 1, hi: 0.3 });
      capsule(ctx.B, ctx.cam, add(c, [0, -0.6, 2.7]), add(c, [0, -2.6, 2.6]), 0.5, 0.45, () => MAT.moonsteel, G.gear, [0, 0, 1], { dbias: 1.4, hi: 0.3 });
      for (const s2 of [-1, 1]) blob(ctx.B, ctx.cam, add(c, [s2 * 2.8, -1.6, 0]), [0.6, 1.4, 1.3], I3, () => MAT.moonsteelDk, G.gear, { dbias: 1.1, hi: 0.3 });
      return;
    }
    if (k === "steelMail") {
      blob(ctx.B, ctx.cam, add(c, [0, -2.2, 0]), [3.8, 4.0, 0.9], I3, (u) => (u[1] < -0.82 ? MAT.moonsteelRim : u[1] > -0.2 && u[1] < 0.0 ? MAT.mailLeather : u[1] > 0.8 ? MAT.moonsteelRim : (Math.floor((u[1] + 1) * 6) % 2 && Math.floor((u[0] + 1) * 6) % 2 ? MAT.moonsteelDk : MAT.moonsteel)), G.gear, { dbias: 1, hi: 0.3 });
      for (const s2 of [-1, 1]) capsule(ctx.B, ctx.cam, add(c, [s2 * 3.1, 0.8, 0]), add(c, [s2 * 5.0, -2.0, 0.2]), 1.0, 0.9, (t) => (t > 0.8 ? MAT.moonsteelRim : MAT.moonsteel), G.gear, [0, 0, 1], { dbias: 1, hi: 0.3 });
      return;
    }
    const mat = vm ?? (k === "hat" ? MAT.knitGold : k === "scarf" ? MAT.knitBlue : k === "sweater" ? MAT.knitGreen : MAT.knitPurple);
    const trim = vt ?? MAT.knitWhite;
    if (k === "mittens") { for (const s2 of [-1, 1]) { blob(ctx.B, ctx.cam, add(c, [s2 * 1.9, 0.2, 0]), [1.6, 1.9, 1.1], I3, () => mat, G.gear, { dbias: 1, hi: 0.4 }); capsule(ctx.B, ctx.cam, add(c, [s2 * 1.9 - 0.9, -1.8, 0.2]), add(c, [s2 * 1.9 + 0.9, -1.8, 0.2]), 0.8, 0.8, () => trim, G.gear, [0, 0, 1], { dbias: 1.2 }); } return; }
    if (k === "boots") { for (const s2 of [-1, 1]) { capsule(ctx.B, ctx.cam, add(c, [s2 * 1.9, 1.2, 0]), add(c, [s2 * 1.9, -1.6, 0]), 1.2, 1.2, () => mat, G.gear, [0, 0, 1], { dbias: 1 }); blob(ctx.B, ctx.cam, add(c, [s2 * 1.9 + 0.6, -2.2, 0.4]), [1.6, 0.9, 1.3], I3, () => mat, G.gear, { dbias: 1.1, hi: 0.4 }); } return; }
    if (k === "scarf") { capsule(ctx.B, ctx.cam, add(c, [-3.4, 0, 0]), add(c, [3.4, 0, 0]), 1.0, 1.0, (t) => (Math.floor(t * 7) % 2 ? mat : trim), G.gear, [0, 0, 1], { dbias: 1 }); capsule(ctx.B, ctx.cam, add(c, [-3.0, 0, 0]), add(c, [-3.2, -5, 0.4]), 0.9, 0.8, () => mat, G.gear); return; }
    if (k === "hat" && vr?.style === "pompom") { blob(ctx.B, ctx.cam, c, [2.8, 2.2, 2.4], I3, (u) => (u[1] < -0.5 ? trim : mat), G.gear, { dbias: 1, hi: 0.4 }); blob(ctx.B, ctx.cam, add(c, [0, 2.6, 0]), [1.4, 1.3, 1.4], I3, () => MAT[vr.pomMat] ?? trim, G.gear, { dbias: 1.2, hi: 0.5 }); return; }
    if (k === "hat") { blob(ctx.B, ctx.cam, c, [2.8, 2.2, 2.4], I3, (u) => (u[1] < -0.5 ? trim : u[1] > 0.05 && u[1] < 0.3 ? trim : mat), G.gear, { dbias: 1, hi: 0.4 }); capsule(ctx.B, ctx.cam, add(c, [0, 2.0, 0]), add(c, [1.2, 2.9, 0]), 0.5, 0.4, () => mat, G.gear, [0, 0, 1], { dbias: 1 }); return; }
    blob(ctx.B, ctx.cam, add(c, [0, -1.6, 0]), [3.6, 3.4, 0.9], I3, () => mat, G.gear, { dbias: 1, hi: 0.4 });
    if (k === "sweater") for (const s2 of [-1, 1]) capsule(ctx.B, ctx.cam, add(c, [s2 * 3, 0.6, 0]), add(c, [s2 * 5.2, -2.4, 0.2]), 0.9, 0.8, () => mat, G.gear);
    if (k === "pants") { for (const s2 of [-1, 1]) capsule(ctx.B, ctx.cam, add(c, [s2 * 1.6, -3.6, 0]), add(c, [s2 * 1.8, -8, 0.2]), 1.2, 1.0, () => mat, G.gear); }
  };
  PS.fruit = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "R"), pear = pr.fruit === "pear";
    if (pear) { disc(ctx, add(at, [0, 0.4, 0.4]), [1.3, 1.2, 1.3], I3, "pearSkin", G.gear, { hi: 0.4, dbias: 1 }); disc(ctx, add(at, [0, 1.7, 0.4]), [0.85, 0.9, 0.85], I3, "pearSkin", G.gear, { hi: 0.4, dbias: 1 }); }
    else disc(ctx, add(at, [0, 0.6, 0.4]), [1.4, 1.3, 1.4], I3, "appleSkin", G.gear, { hi: 0.45, dbias: 1 });
    capsule(ctx.B, ctx.cam, add(at, [0, pear ? 2.5 : 1.9, 0.4]), add(at, [0.3, pear ? 3.2 : 2.6, 0.4]), 0.25, 0.2, () => MAT.pipeWood, G.gear, [0, 0, 1], { dbias: 1 });
  };
  PS.candle = (ctx, pr, sk) => {
    const { at } = hand(sk, pr.hand ?? "R");
    disc(ctx, add(at, [0, 0.2, 0.6]), [1.8, 0.4, 1.6], I3, "metal", G.gear, { dbias: 0.8 });
    capsule(ctx.B, ctx.cam, add(at, [0, 0.4, 0.6]), add(at, [0, 3.0, 0.6]), 0.55, 0.5, () => MAT.wax, G.gear, [0, 0, 1], { dbias: 0.8 });
    if (pr.lit !== false) disc(ctx, add(at, [0, 3.8, 0.6]), [0.45, 0.8, 0.45], I3, "flame", G.gear, { hi: -2, dbias: 1 });
  };

  // ---- Mom's rounds (village-core): a glass of milk, water, lemonade or sweet tea; two on a little tray; a plate of
  // apple slices, cookies or bread and jam; one piece in a hand; Pip's milk mustache
  //   glass { drink, level 0..1, tilt 0..1 (upright → tipped right back to drink), n (2: the tray), mid (in both hands,
  //   carried in front), hand, stache } · stache { drink, wipe } · snackPlate { what, mid } · fruit { fruit: cookie|appleSlice|jamBread }
  Object.assign(R.PAL, {
    glass: ["#ffffff", "#e6f6fc", "#bcdcea", "#7ea6bc"],
    milk: ["#ffffff", "#fbfaf2", "#e2ddcc", "#a9a291"],
    drinkWater: ["#e4f8ff", "#a6dcf8", "#64b2e4", "#3274b0"],
    lemonade: ["#fffcd0", "#f8ee8c", "#e2c950", "#a48a2a"],
    sweetTea: ["#f6c27a", "#d08a3c", "#9e5e24", "#623614"],
    trayWood: ["#e8b878", "#c48e50", "#946232", "#5e3c1e"],
    cookie: ["#f4cc8c", "#d89c58", "#ac6e34", "#6e4420"], choc: ["#8a5a3a", "#5e3a24", "#402618", "#26160e"],
    appleFlesh: ["#fffde6", "#f8eebc", "#dcc888", "#9e8a4e"], bread: ["#ffe9b4", "#f0c87a", "#c89a52", "#8a6432"],
  });
  R.rebuildPalette();
  const LIQ = { milk: "milk", water: "drinkWater", lemonade: "lemonade", tea: "sweetTea" };
  // one glass, its bottom-to-top axis tipped toward the face by tilt (the liquid fills its lower part, by level)
  function glassAt(ctx, c, pr, tilt = 0) {
    const a = tilt * 1.75, ax = [0, Math.cos(a), -Math.sin(a)], liq = MAT[LIQ[pr.drink] ?? "milk"], lv = Math.max(0, Math.min(1, pr.level ?? 1));
    const bot = add(c, mulS(ax, -2.0)), top = add(c, mulS(ax, 2.0));
    capsule(ctx.B, ctx.cam, bot, top, 1.35, 1.5, (t) => (lv > 0.02 && t < 0.12 + lv * 0.8 ? liq : MAT.glass), G.gear, [0, 0, 1], { hi: 0.5, dbias: 1.3 });
    // the rim (and the drink's surface, from above, when it's full)
    disc(ctx, add(top, mulS(ax, 0.1)), [1.55, 0.35, 1.55], mm(I3, Rx(-a)), (u) => (lv > 0.75 && tilt < 0.3 && Math.hypot(u[0], u[2]) < 0.7 ? liq : MAT.glass), G.gear, { hi: 0.4, dbias: 1.35 });
  }
  function stacheAt(ctx, sk, wipe = 0) {
    const Hd = sk.head, r = R.BODY.head, k = 1 - 0.5 * wipe;
    disc(ctx, add(Hd.c, mv(Hd.M, [0.04 * r[0], -0.4 * r[1], 0.95 * r[2]])), [0.3 * r[0] * k, 0.6, 0.45], Hd.M, "milk", G.gear, { dbias: 2.4, hi: 0.3 });
  }
  PS.glass = (ctx, pr, sk) => {
    const base = pr.mid ? add(carried(sk), [0, 0.8, 1.2]) : add(hand(sk, pr.hand ?? "R").at, [0, 0.4, 0.5]);
    if ((pr.n ?? 1) > 1) {
      // two glasses on a little wooden tray
      disc(ctx, add(base, [0, -0.6, 0.3]), [4.0, 0.35, 2.4], I3, "trayWood", G.gear, { hi: 0.3, dbias: 1.1 });
      for (const dx of [-1.8, 1.8]) glassAt(ctx, add(base, [dx, 1.5, 0.3]), pr, 0);
    } else glassAt(ctx, base, pr, pr.tilt ?? 0);
    if (pr.stache && pr.drink === "milk") stacheAt(ctx, sk);
  };
  PS.stache = (ctx, pr, sk) => { if (pr.drink === "milk") stacheAt(ctx, sk, pr.wipe ?? 0); };
  function snackPiece(ctx, c, what, M = I3) {
    if (what === "cookie") disc(ctx, c, [1.3, 0.45, 1.3], M, (u) => (hash(Math.round(u[0] * 3), Math.round(u[2] * 3)) > 0.72 ? MAT.choc : MAT.cookie), G.gear, { hi: 0.4, dbias: 1.2 });
    else if (what === "appleSlice") { disc(ctx, c, [1.4, 0.55, 0.7], M, (u) => (u[2] < -0.45 ? MAT.appleSkin : MAT.appleFlesh), G.gear, { hi: 0.4, dbias: 1.2 }); }
    else { disc(ctx, c, [1.5, 0.45, 1.3], M, (u) => (u[1] > 0.3 && Math.hypot(u[0], u[2]) < 0.75 ? MAT.filling : MAT.bread), G.gear, { hi: 0.4, dbias: 1.2 }); }
  }
  PS.snackPlate = (ctx, pr, sk) => {
    const c = pr.mid === false ? add(hand(sk, pr.hand ?? "R").at, [0, 0.3, 0.8]) : add(carried(sk), [0, 0.5, 1.4]);
    plate(ctx, c, 3.2);
    const piece = { cookies: "cookie", apples: "appleSlice", jam: "jamBread" }[pr.what] ?? "cookie";
    const spots = piece === "jamBread" ? [[-0.9, 0], [1.0, 0.2]] : [[-1.3, -0.3], [0, 0.4], [1.3, -0.2], [0.2, -0.9]];
    spots.forEach(([dx, dz], i) => snackPiece(ctx, add(c, [dx, 0.5 + (i % 2) * 0.12, dz]), piece, Ry(i * 0.9)));
  };
  const fruit0 = PS.fruit;
  PS.fruit = (ctx, pr, sk) => {
    if (["cookie", "appleSlice", "jamBread"].includes(pr.fruit)) { const { at } = hand(sk, pr.hand ?? "R"); snackPiece(ctx, add(at, [0, 0.6, 0.6]), pr.fruit, Rx(-1.1)); return; }
    return fruit0(ctx, pr, sk);
  };

  // ---------------------------------------------------------------------------------------------- animals
  // Built with the same kit, facing +z (forward), feet on y = 0. Their pose: p.an = {
  //   gait (0..1 phase), stride, sit (0..1), lie (0..1), back (on her back 0..1), head: [pitch, yaw, roll], tail: wag angle,
  //   tailUp, ears (perk 0..1), mouth (0..1 open), tongue, eyes ("open" | "closed" | "happy" | "wide"), crouch, stretch,
  //   paw: [x, y, z] (a front paw lifted: swat, knead, scratch), hind: a hind leg up (scratching), bone (in her mouth: 0..1 left)
  // }
  function legIK(ctx, hip, foot, len1, len2, r1, r2, mat, g, bendFwd) {
    const D = sub(foot, hip), d = Math.min(len1 + len2 - 0.05, Math.hypot(...D));
    const dir = norm(D), along = (len1 * len1 - len2 * len2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, len1 * len1 - along * along));
    const pole = norm(sub([0, 0, bendFwd], mulS(dir, dot([0, 0, bendFwd], dir))));
    const knee = add(add(hip, mulS(dir, along)), mulS(pole, h));
    capsule(ctx.B, ctx.cam, hip, knee, r1, r2, mat, g);
    capsule(ctx.B, ctx.cam, knee, add(hip, mulS(dir, d)), r2, r2 * 0.85, mat, g);
    return add(hip, mulS(dir, d));
  }
  // The gait (shared with the brain, tools/scale-spec.md): a.gk = "walk" | "trot" | "run" | "stalk", a.gait = n.gait (0..1).
  // Each leg has its own phase offset; a planted foot slides back at exactly the body's speed (stride S.strides[gk] world px a
  // cycle), a swinging foot arcs forward. walk: lateral 4-beat (LH 0, LF .25, RH .5, RF .75), duty .7 · trot: diagonal pairs,
  // duty .5 · run: rotary gallop (LH 0, RH .1, LF .45, RF .55), duty .38 · stalk: the walk, duty .8, low.
  const GAITS = {
    walk: { off: { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 }, duty: 0.7, lift: 1 },
    stalk: { off: { BL: 0, FL: 0.25, BR: 0.5, FR: 0.75 }, duty: 0.8, lift: 0.6 },
    trot: { off: { BL: 0, FR: 0, BR: 0.5, FL: 0.5 }, duty: 0.5, lift: 1.1 },
    run: { off: { BL: 0, BR: 0.1, FL: 0.45, FR: 0.55 }, duty: 0.38, lift: 1.35 },
  };
  R.GAITS = GAITS;
  const easeIO = (v) => (v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v));
  function animal(ctx, S0) {
    const { B, cam, pose: p } = ctx, a = p.an ?? {}, k = S0.k ?? 1;
    // Straight front and back views (S, N; partly the diagonals): a long body seen end-on reads as a column, so the
    // pixel-art cheat for those views (S0.front): the body a little shorter and wider, the legs set wider, the head
    // bigger. fv = 1 facing the camera or away, 0 side-on
    const fv = S0.front ? Math.abs(Math.cos(ctx.phi ?? 0)) ** 2 : 0, FC = S0.front ?? {};
    const S = fv > 0 ? { ...S0, bodyR: [S0.bodyR[0] * (1 + (FC.wide ?? 0.12) * fv), S0.bodyR[1], S0.bodyR[2] * (1 - (FC.short ?? 0.22) * fv)], hipX: S0.hipX * (1 + (FC.hips ?? 0.25) * fv),
      headR: S0.headR.map((v) => v * (1 + (FC.head ?? 0.14) * fv)), haunch: S0.haunch && S0.haunch.map((v, i) => v * (i === 0 ? 1 + (FC.wide ?? 0.12) * fv : 1)),
      headOff: [S0.headOff[0], S0.headOff[1] * (1 - (FC.neck ?? 0) * fv), S0.headOff[2]], fv } : { ...S0, fv: 0 };
    const sit = a.sit ?? 0, lie = a.lie ?? 0, back = a.back ?? 0, crouch = a.crouch ?? 0, stretch = a.stretch ?? 0, fly = a.fly ?? 0;
    // the gait: a.gk names it (old poses that only give a.stride get a trot of that size)
    const gk = a.gk ?? (a.stride ? "trot" : null), GT = gk ? GAITS[gk] : null, gait = a.gait ?? 0;
    const A = GT ? (S.strides[gk] ?? 14) * GT.duty / 2 * (a.gk ? 1 : clamp01(a.stride) * 0.7) * (a.mv ?? 1) : 0;
    let bob = 0, nod = 0, gpitch = 0;
    if (GT) {
      const c2 = Math.cos(gait * Math.PI * 4);
      if (gk === "walk" || gk === "stalk") { bob = -S.bob * 0.55 * (0.5 + 0.5 * c2); nod = 0.07 * Math.sin(gait * Math.PI * 4 + 0.7); }
      else if (gk === "trot") { bob = -S.bob * (0.5 + 0.5 * c2); nod = 0.05 * Math.sin(gait * Math.PI * 4 + 0.5); }
      else { const air = Math.max(0, Math.sin((gait - 0.62) * Math.PI * 2)); bob = S.bob * 1.8 * air - S.bob * 0.7; gpitch = 0.13 * Math.sin((gait - 0.05) * Math.PI * 2); nod = -0.12 * Math.sin(gait * Math.PI * 2); }
      bob *= (a.mv ?? 1);
    }
    // the body: a tilted ellipsoid; sitting lowers the rear, lying lowers it all
    const jump = (a.jump ?? 0) * k;
    const bodyY = jump + lerp(lerp(S.bodyY + bob - crouch * 2.2 * k, S.bodyY - 1.0 * k, sit), S.bodyR[1] + 0.2, lie) - stretch * 1.2 * k + fly * 0.6 * k;
    const pitch = sit * (S.sitPitch ?? 0.62) * (1 - (FC.sitFlat ?? 0) * fv) - stretch * 0.25 + (a.pitch ?? 0) + gpitch - fly * 0.08;
    const Mb = mm(Rx(-pitch), Rz(a.roll ?? 0));
    const bc = [0, bodyY + sit * 1.4 * k, -sit * 1.6 * k];
    const sm = (u, lp) => S.coat(u, lp, "body");
    blob(B, cam, bc, S.bodyR, Mb, sm, G.torso, { hi: 0.5 });
    // the chest / shoulders, a little higher at the front (the hound's is deep: it hangs low between his front legs)
    const front = add(bc, mv(Mb, [0, 0.9 * k - (S.chestDrop ?? 0), S.bodyR[2] * 0.62]));
    blob(B, cam, front, S.chestR ?? [S.bodyR[0] * 0.95, S.bodyR[1] * 0.95, S.bodyR[1] * 1.0], Mb, (u, lp) => S.coat(u, lp, "chest"), G.torso, { hi: 0.5 });
    if (S.haunch) blob(B, cam, add(bc, mv(Mb, [0, 0.2 * k, -S.bodyR[2] * 0.58])), S.haunch, Mb, (u, lp) => S.coat(u, lp, "haunch"), G.torso, { hi: 0.5 });
    // a sitting cat's haunches bulge out either side at the bottom (the pear shape that says "a cat sitting"), the hind
    // feet tucked in front of them
    const sitH = S.sitHaunch ? Math.min(1, sit) * (1 - lie) * (1 - back) : 0;
    if (sitH > 0.05) for (const sx of [-1, 1]) {
      const hc2 = [sx * S.bodyR[0] * (0.55 + 0.4 * fv) * (0.6 + 0.4 * sitH), lerp(bc[1] - S.bodyR[1] * 0.4, S.sitHaunch[1] * 0.95, sitH), bc[2] - 0.9 * k];
      blob(B, cam, hc2, S.sitHaunch.map((v) => v * (0.75 + 0.25 * sitH)), Ry(sx * 0.35), (u, lp) => S.coat([sx * 0.9, u[1], -0.5 + u[2] * 0.3], lp, "haunch" + (sx > 0 ? "R" : "L")), G.torso, { hi: 0.5 });
    }
    // ... and between them, the seated body itself: the tummy and the tops of the thighs, from the ground up under the
    // chest (seen face-on without it, the grass showed through a sitting hound's middle, under his chest)
    if (sitH > 0.05) {
      const sh = S.sitHaunch, ry = sh[1] * 1.35 * (0.7 + 0.3 * sitH);
      blob(B, cam, [0, ry * 0.95, bc[2] + S.bodyR[2] * 0.18], [S.bodyR[0] * 0.72, ry, sh[2] * 0.85], I3, (u, lp) => S.coat([u[0] * 0.4, Math.min(u[1], 0.2), 0.9], lp, "chest"), G.torso, { hi: 0.65 });
    }
    // the legs
    const legs = [["FL", -1, 1], ["FR", 1, 1], ["BL", -1, -1], ["BR", 1, -1]];
    for (const [name, sx, fz] of legs) {
      const hipLocal = [sx * S.hipX, -S.bodyR[1] * 0.45, fz * S.bodyR[2] * (S.hipZ ?? 0.62)];
      const hip = add(bc, mv(Mb, hipLocal));
      const reach = (fz > 0 ? 0.6 : -0.4) * k;
      let foot;
      if (GT) {
        const u = (((gait - GT.off[name]) % 1) + 1) % 1;
        let fzz, fy;
        if (u < GT.duty) { const v = u / GT.duty; fzz = A - 2 * A * v; fy = 0; }
        else { const v = (u - GT.duty) / (1 - GT.duty); fzz = -A + 2 * A * easeIO(v); fy = S.lift * GT.lift * Math.sin(Math.PI * v) * (a.mv ?? 1); }
        foot = [hip[0] + sx * 0.3 * k, fy, hip[2] + fzz + reach];
      } else foot = [hip[0] + sx * 0.3 * k, 0, hip[2] + reach];
      if (fz < 0 && sit > 0) foot = [lerp(foot[0], hip[0] + sx * 1.2 * k, sit), lerp(foot[1], 0, sit), lerp(foot[2], bc[2] + 1.8 * k, sit)];
      if (lie > 0) foot = [lerp(foot[0], hip[0] + sx * 1.6 * k, lie), lerp(foot[1], 0.3, lie), lerp(foot[2], hip[2] + (fz * 2.6 + (fz > 0 ? 1.8 : -0.6)) * k, lie)];
      if (fly > 0) foot = [lerp(foot[0], hip[0] + sx * 0.4 * k, fly), lerp(foot[1], Math.max(0, hip[1] - S.leg[0] * 0.95), fly), lerp(foot[2], hip[2] + fz * 4.2 * k, fly)];
      // (a front paw reaching forward along the ground, as in a stretch, hides behind the head from the front: splay it)
      const splay = (pw) => (fv > 0 && pw[1] < 1.2 && pw[2] > 2.5 ? [pw[0] + sx * 1.3 * fv, pw[1], pw[2]] : pw);
      if (name === "FR" && a.paw) foot = add(hip, mulS(splay(a.paw), k));
      if (name === "FL" && a.pawL) foot = add(hip, mulS(splay(a.pawL), k));
      if (name === "BR" && a.hind) foot = add(hip, mulS(a.hind, k));
      if (jump > 0.2 && !a.paw && !fly) foot = [foot[0], Math.max(foot[1], jump * 0.7), lerp(foot[2], hip[2] - fz * 0.8 * k, Math.min(1, jump / (3 * k)))];
      if (a.tuck && lie > 0) foot = [hip[0] + sx * 0.6 * k, 0.4, hip[2] + fz * 0.4 * k];
      if (back > 0) foot = add(hip, [sx * 1.4 * k, (-2.8 + Math.sin((a.kick ?? 0) * 6.28 + sx * 1.7 + fz) * 1.1) * k, fz * 0.9 * k]);
      const leg = legIK(ctx, hip, foot, S.leg[0], S.leg[1], S.legR[0], S.legR[1], (t) => S.coat([sx, -1, fz], null, "leg" + (fz > 0 ? "F" : "B")), fz > 0 ? (sx > 0 ? G.legF : G.legB) : (sx > 0 ? G.armF : G.armB), fz > 0 ? -1 : 1);
      blob(B, cam, add(leg, [0, -0.1, 0.5 * k]), [S.legR[1] * 1.15, S.legR[1] * 0.8, S.legR[1] * 1.35], I3, () => S.coat([sx, -1, fz], null, "paw"), fz > 0 ? (sx > 0 ? G.legF : G.legB) : (sx > 0 ? G.armF : G.armB));
    }
    // the tail
    const tailBase = add(bc, mv(Mb, [0, S.bodyR[1] * 0.3, -S.bodyR[2] * 0.92]));
    // seen from the front or back, a tail straight behind is hidden by the body: it swings out to one side (her right)
    // so it shows; a tail wrapped round the paws already does
    const tA = fv > 0 && FC.tailSide && !(a.wrap > 0.4) && !(a.back > 0) ? { ...a, tail: (a.tail ?? 0) + FC.tailSide * fv * (Math.abs(a.tail ?? 0) < 0.4 ? 1 : 0.5) } : a;
    S.tail(ctx, tailBase, Mb, tA);
    // the neck and head (a little nod with each step)
    const hp0 = a.head ?? [0, 0, 0], hp = fv > 0 && hp0[0] < 0 ? [hp0[0] * (1 - 0.5 * fv), hp0[1], hp0[2]] : hp0;   // (chin-up reads as a white blob from the front)
    const neck = add(bc, mv(Mb, [0, S.bodyR[1] * 0.75, S.bodyR[2] * 0.82]));
    const Mh = mm(Ry(hp[1]), mm(Rx(hp[0] + nod - pitch * 0.6 + lie * 0.35), Rz(hp[2])));
    const hc = add(neck, mv(Mh, S.headOff));
    capsule(B, cam, neck, hc, S.bodyR[0] * 0.7, S.headR[0] * 0.6, () => S.coat([0, 0, 1], null, "neck"), G.neck);
    S.head(ctx, hc, Mh, a);
    return { head: hc, top: add(hc, [0, S.headR[1] + 3, 0]), chest: front, handR: hc, handL: hc };
  }
  function clamp01(v) { return Math.max(0, Math.min(1.5, v ?? 0)); }
  // eyes: little dark beads (closed: a flat line; happy: an arch)
  function eyes(ctx, hc, Mh, r, a, mat = "nose", spread = 0.5, up = 0.25) {
    const e = a.eyes ?? "open";
    for (const s of [-1, 1]) {
      const c = add(hc, mv(Mh, [s * r[0] * spread, r[1] * up, r[2] * 0.86]));
      if (e === "closed" || e === "happy") blob(ctx.B, ctx.cam, add(c, mv(Mh, [0, e === "happy" ? 0.25 : -0.1, 0])), [0.75, 0.24, 0.35], Mh, () => MAT.nose, G.gear, { dbias: 0.4 });
      else if (e === "sleepy") blob(ctx.B, ctx.cam, add(c, mv(Mh, [0, -0.15, 0])), [0.7, 0.36, 0.4], Mh, () => MAT[mat], G.gear, { dbias: 0.4 });   // heavy lids: half shut
      else if (e === "sad") blob(ctx.B, ctx.cam, add(c, mv(Mh, [0, -0.15, 0])), [0.58, 0.62, 0.42], Mh, () => MAT[mat], G.gear, { dbias: 0.4, hi: 0.7 });
      else blob(ctx.B, ctx.cam, c, e === "wide" ? [0.85, 0.95, 0.5] : [0.62, 0.75, 0.45], Mh, () => MAT[mat], G.gear, { dbias: 0.4, hi: 0.7 });
      // brows (a.brows "sad" | "up", or with sad eyes): a little dark dash over the eye, the inner end lifted when sad
      const bw = a.brows ?? (e === "sad" ? "sad" : null);
      if (bw) blob(ctx.B, ctx.cam, add(c, mv(Mh, [s * 0.1, r[1] * (bw === "up" ? 0.38 : 0.3), 0.05])), [0.8, 0.24, 0.3], mm(Mh, Rz(bw === "sad" ? -s * 0.55 : 0)), () => MAT.nose, G.gear, { dbias: 0.5 });
    }
  }

  // ---- Biscuit: a tri-colour hound (Oct 2026: he was a little mutt). Long droopy ears, a long body with a deep chest,
  // long legs, a long upswept tail with a white tip, saggy jowls. A black saddle, tan head, ears and legs, a white blaze,
  // muzzle, chest, socks and belly. Shoulder ≈ 19 px (0.45 × Mom), nose to tail ≈ 44 px.
  const DOG = {
    k: 1.55, bodyY: 13.6, bodyR: [4.1, 4.2, 8.4], hipX: 2.5, hipZ: 0.66, leg: [6.1, 5.7], legR: [1.65, 1.15], lift: 2.3, bob: 0.8, sitPitch: 0.7,
    chestR: [3.9, 4.9, 4.3], chestDrop: 0.9, haunch: [3.9, 4.0, 3.6],
    headOff: [0, 3.4, 3.0], headR: [3.6, 3.4, 3.9],
    strides: { walk: 16, trot: 22, run: 34, stalk: 12 },
    // the front/back-view cheat (see animal()) and his haunches bulging either side when he sits
    front: { wide: 0.1, short: 0.3, hips: 0.25, head: 0.1, neck: 0.2, sitFlat: 0.3, tailSide: 0.3 }, sitHaunch: [3.4, 3.3, 3.9],
    coat(u, lp, part) {
      if (part === "haunchL" || part === "haunchR") return u[1] > 0.35 ? MAT.furSaddle : u[1] < -0.5 && u[2] > 0.3 ? MAT.furWhite : MAT.furTan;
      if (part === "chest") return u[2] > 0.1 || u[1] < 0.2 ? MAT.furWhite : MAT.furTan;
      if (part === "body") { if (u[1] < -0.4) return MAT.furWhite; if (u[1] > -0.05 && Math.abs(u[2]) < 0.82) return MAT.furSaddle; return MAT.furTan; }
      if (part === "haunch") return u[1] > 0.15 ? MAT.furSaddle : u[1] < -0.3 ? MAT.furWhite : MAT.furTan;
      if (part === "paw") return MAT.furWhite;
      if (part === "legF" || part === "legB") return MAT.furTan;
      if (part === "neck") return MAT.furTan;
      return MAT.furTan;
    },
    tail(ctx, base, Mb, a) {
      // a long saber tail carried up in a gentle curve, a white tip; wagging side to side (a.tail), up or down (a.tailUp)
      const wag = a.tail ?? 0, up = a.tailUp ?? 1, sitT = Math.min(1, Math.max(0, ((a.sit ?? 0) - 0.4) / 0.5)) * (1 - (a.lie ?? 0)) * (1 - (a.back ?? 0));
      if (sitT > 0.5) {
        // sitting: the tail drops from his rump to the ground and lies along the grass beside him, curling forward round his
        // hind paws (his right side), its tip swishing with a wag (carried out level behind him, it read as squatting)
        let q0 = base, d = norm([0.25, -1, -0.55]);
        for (let i = 0; i < 8; i++) {
          let q1 = add(q0, mulS(d, 1.35));
          if (q1[1] < 0.75) q1 = [q1[0], 0.75, q1[2]];                                      // (resting on the grass)
          capsule(ctx.B, ctx.cam, q0, q1, 1.0 - i * 0.07, 0.93 - i * 0.07, () => (i > 5 ? MAT.furWhite : i < 2 ? MAT.furSaddle : MAT.furTan), G.tail);
          q0 = q1;
          // (once down, it bends round toward his front, the tip lifting and swishing a little with the wag)
          if (q0[1] <= 0.8) d = norm([0.55 + wag * 0.25, i > 5 ? 0.12 + Math.abs(wag) * 0.25 : 0, 0.55 + i * 0.06]);
        }
        return;
      }
      let p0 = base, dir = norm(mv(Mb, [0, 0.35 + 0.75 * up, -1]));
      for (let i = 0; i < 8; i++) {
        const M = mm(Ry(wag * (0.45 + i * 0.1)), Rx(-(0.06 + 0.05 * up) * i * up + (1 - up) * 0.05 * i));
        const d = norm(mv(M, dir)), p1 = add(p0, mulS(d, 1.35));
        capsule(ctx.B, ctx.cam, p0, p1, 1.0 - i * 0.07, 0.93 - i * 0.07, () => (i > 5 ? MAT.furWhite : i < 2 ? MAT.furSaddle : MAT.furTan), G.tail);
        p0 = p1;
      }
    },
    head(ctx, hc, Mh, a) {
      const { B, cam } = ctx, r = DOG.headR;
      // the skull (tan, a white blaze up the middle), a long muzzle, a big dark nose, droopy flews (jowls) either side
      blob(B, cam, hc, r, Mh, (u) => (Math.abs(u[0]) < 0.2 && u[2] > 0.3 ? MAT.furWhite : MAT.furTan), G.head, { hi: 0.5, shape: (u) => 1 + 0.05 * Math.sin(u[0] * 9 + u[1] * 6) });
      const mo = a.mouth ?? 0;
      const sn = add(hc, mv(Mh, [0, -1.0, r[2] * 0.9]));
      blob(B, cam, add(sn, mv(Mh, [0, 0, 1.5])), [1.9, 1.55 - mo * 0.2, 2.6], Mh, (u) => (u[1] > 0.4 && Math.abs(u[0]) < 0.5 ? MAT.furWhite : u[0] * u[0] > 0.3 ? MAT.furTan : MAT.furWhite), G.head, { hi: 0.5 });
      blob(B, cam, add(sn, mv(Mh, [0, 0.55, 4.0])), [0.95, 0.75, 0.65], Mh, () => MAT.nose, G.gear, { hi: 0.75 });
      for (const s of [-1, 1]) blob(B, cam, add(sn, mv(Mh, [s * 1.35, -1.25 - mo * 0.3, 1.6])), [0.85, 1.25, 1.6], Mh, () => MAT.furWhite, G.head, { hi: 0.3 });   // the jowls
      if (mo > 0.1) {
        blob(B, cam, add(sn, mv(Mh, [0, -1.5 - mo * 0.7, 1.4])), [1.5, 0.6, 2.0], Mh, () => MAT.furWhite, G.head);
        if (a.tongue !== false) capsule(B, cam, add(sn, mv(Mh, [0.2, -1.2, 2.6])), add(sn, mv(Mh, [0.4, -2.6 - mo * 1.0, 3.2])), 0.8, 0.65, () => MAT.dogTongue, G.gear, [0, 0, 1], { dbias: 0.6 });
      }
      if (a.bone != null) {
        const c = add(sn, mv(Mh, [0, -1.3, 2.8])), L = 1.6 + 1.8 * a.bone;
        capsule(B, cam, add(c, mv(Mh, [-L, 0, 0])), add(c, mv(Mh, [L, 0, 0])), 0.65, 0.65, () => MAT.boneW, G.gear, [0, 0, 1], { dbias: 0.8 });
        if (a.bone > 0.2) for (const s of [-1, 1]) blob(B, cam, add(c, mv(Mh, [s * L, 0, 0])), [0.75, 0.95, 0.75], Mh, () => MAT.boneW, G.gear, { dbias: 0.8 });
      }
      eyes(ctx, hc, Mh, r, a, "nose", 0.4, 0.18);
      // the long droopy ears: from high on the sides of the head, hanging down past the jaw; they flop and swing (a.earBob),
      // lift a little when he's alert (a.ears), fly back when he runs (a.earsBack)
      const perk = a.ears ?? 0.5, bob = a.earBob ?? 0, backK = a.earsBack ?? 0;
      for (const s of [-1, 1]) {
        const base = add(hc, mv(Mh, [s * r[0] * 0.86, r[1] * 0.5, -0.6]));
        const mid = add(base, mv(Mh, [s * (1.0 + perk * 0.5), -2.8 + perk * 0.8 + bob * 0.5, 0.1 - backK * 1.8 + bob * 0.6 * s]));
        const tip = add(mid, mv(Mh, [s * (0.3 + Math.max(0, bob) * 0.6), -3.4 + perk * 0.9 + bob * 1.0, 0.6 - backK * 3.0 + bob * 0.5]));
        capsule(B, cam, base, mid, 1.5, 1.85, () => MAT.furSpot, G.hair, [s, 0, 0]);
        capsule(B, cam, mid, tip, 1.85, 1.45, () => MAT.furSpot, G.hair, [s, 0, 0]);
      }
      // the collar
      for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; blob(B, cam, add(hc, mv(Mh, [Math.sin(an) * 2.9, -r[1] * 0.98, -1.4 + Math.cos(an) * 2.3])), [0.7, 0.5, 0.7], Mh, () => MAT.collar, G.neck); }
    },
  };
  R.Gear.register("body", "dog", { full: (ctx) => animal(ctx, DOG) });
  R.OUTFITS.biscuit = { body: "dog" };

  // ---- the cats (a touch bigger: shoulder ≈ 9.3 px, 0.22 × Mom)
  function catDef(coat, eyeMat) {
    const C = {
      k: 1.1, bodyY: 5.8, bodyR: [2.7, 2.6, 5.0], hipX: 1.5, leg: [2.85, 2.7], legR: [0.9, 0.75], lift: 1.4, bob: 0.4, headOff: [0, 2.4, 1.2], headR: [2.7, 2.5, 2.5],
      strides: { walk: 11, trot: 14, run: 24, stalk: 8 },
      // the front/back-view cheat (see animal()) and the haunches that bulge out when she sits
      front: { wide: 0.1, short: 0.3, hips: 0.35, head: 0.36, neck: 0.35, sitFlat: 0.3, tailSide: 0.35 }, sitHaunch: [2.9, 2.4, 2.8],
      coat,
      tail(ctx, base, Mb, a) {
        // a long tail: up with a hook at the end when happy, low and swishing when watching, a twitching tip (a.flick),
        // puffed up when startled (a.puff), wrapped round her feet when she sits (a.wrap), curled over her nose (a.curl)
        if (a.noTail) return;   // (Soot on an oak limb: his tail hangs off it, drawn by shared/village-soot.js in both styles)
        const up = a.tailUp ?? 0.8, sw = a.tail ?? 0, wrap = a.wrap ?? 0, puff = 1 + (a.puff ?? 0) * 0.7, flick = a.flick ?? 0;
        let p0 = base, dir = norm(mv(Mb, [0, lerp(0.25 + up * 0.9, -0.9, wrap), -1]));
        for (let i = 0; i < 8; i++) {
          const curl = i > 5 ? (i - 5) * 0.55 * up * (1 - wrap) : 0;
          const M = wrap > 0 ? mm(Ry((sw > 0 ? 1 : -1) * wrap * (0.32 + i * 0.03) + sw * 0.1), Rx(wrap * (i < 2 ? 0.3 : -0.12)))
            : mm(Ry(sw * (0.3 + i * 0.1) + (i > 4 ? flick * 0.5 : 0)), Rx(-curl - (1 - up) * 0.06 * i));
          let d = norm(mv(M, dir)); if (wrap > 0.5 && i > 1) d = norm([d[0], d[1] * 0.3, d[2]]);
          const p1 = add(p0, mulS(d, 1.25 * (1 + 0.35 * wrap))); dir = d;   // (a wrapped tail reaches round past her haunches)
          capsule(ctx.B, ctx.cam, p0, [p1[0], Math.max(p1[1], 0.6), p1[2]], (0.78 - i * 0.04) * puff, (0.76 - i * 0.04) * puff, () => coat([0.3 * i, 0.5, -1], null, "tail" + i), G.tail);
          p0 = [p1[0], Math.max(p1[1], 0.6), p1[2]];
        }
      },
      head(ctx, hc, Mh, a) {
        const { B, cam } = ctx, r = this.headR ?? C.headR;
        blob(B, cam, hc, r, Mh, (u) => coat(u, null, "head"), G.head, { hi: 0.5, shape: (u) => (u[1] < -0.3 ? 0.92 : 1) });
        blob(B, cam, add(hc, mv(Mh, [0, -0.85, r[2] * 0.82])), [1.35, 0.95, 0.95], Mh, () => coat([0, -1, 1], null, "muzzle"), G.head, { hi: 0.5 });
        blob(B, cam, add(hc, mv(Mh, [0, -0.38, r[2] + 0.38])), [0.45, 0.33, 0.33], Mh, () => MAT.catNose, G.gear);
        if ((a.mouth ?? 0) > 0.2) blob(B, cam, add(hc, mv(Mh, [0, -1.45, r[2] * 0.8])), [0.65, 0.4 * a.mouth + 0.2, 0.45], Mh, () => MAT.dogTongue, G.gear, { dbias: 0.5 });
        if (a.yarn) blob(B, cam, add(hc, mv(Mh, [0, -1.7, r[2] + 1.0])), [1.9, 1.8, 1.8], Mh, (u) => ((Math.round(u[0] * 4 + u[1] * 3) % 2) ? MAT.wool : MAT.woolLine), G.gear, { dbias: 0.8, hi: 0.4 });
        eyes(ctx, hc, Mh, r, a, eyeMat, 0.42, 0.2);
        // pointy ears (they flatten a little when she's sleepy, swivel when she's watching, flatten back when she's cross)
        const perk = a.ears ?? 1, flat = a.earsFlat ?? 0;
        for (const s of [-1, 1]) {
          const b = add(hc, mv(Mh, [s * r[0] * 0.55, r[1] * 0.7, -0.2]));
          const tip = add(b, mv(Mh, [s * (0.75 + (1 - perk) * 1.0 + flat * 1.2), 1.7 + perk * 0.85 - flat * 1.4, (a.earTwitch ?? 0) * s * 0.6 - flat * 1.0]));
          const eb = 1 + 0.25 * (this.fv ?? 0);   // bigger ears from the front and back: they say "cat"
          capsule(B, cam, b, add(b, mulS(sub(tip, b), eb)), 1.1 * eb, 0.16, () => coat([s, 1, 0], null, "ear" + (s > 0 ? "R" : "L")), G.hair);
        }
      },
    };
    return C;
  }
  const CAL = catDef((u, lp, part) => {
    // the classic calico: a white bib, chest, muzzle and front paws; an orange patch over her left shoulder, haunch and
    // ear, black on the right; so a front or back view shows all three colours
    if (part === "chest") return u[2] > 0.2 && Math.abs(u[0]) < 0.5 ? MAT.calWhite : u[1] < -0.35 ? MAT.calWhite : u[0] < -0.3 ? MAT.calOrange : u[0] > 0.35 ? MAT.calBlack : MAT.calWhite;
    if (part === "haunchL") return u[1] < -0.45 ? MAT.calWhite : MAT.calOrange;
    if (part === "haunchR") return u[1] < -0.45 ? MAT.calWhite : u[2] < -0.3 && u[1] > 0.3 ? MAT.calOrange : MAT.calBlack;
    if (part === "muzzle" || part === "paw" || part === "legF") return MAT.calWhite;
    if (part === "earL" || part === "tail7" || part === "tail6") return MAT.calOrange;
    if (part === "earR" || part === "tail3" || part === "tail4") return MAT.calBlack;
    if (part === "head") return u[0] < -0.15 && u[1] > -0.2 ? MAT.calOrange : u[0] > 0.3 && u[1] > 0.2 ? MAT.calBlack : MAT.calWhite;
    if (u[1] < -0.3) return MAT.calWhite;
    const h = hash(Math.round(u[0] * 2.2 + 3), Math.round(u[2] * 2.2 + 3));
    return h > 0.62 ? MAT.calOrange : h < 0.3 ? MAT.calBlack : MAT.calWhite;
  }, "catEye");
  const SOOT = catDef((u, lp, part) => (part === "chest" && u[2] > 0.5 && u[1] < 0.2 ? MAT.calBlack : MAT.sootFur), "catEye");
  SOOT.bodyR = [2.8, 2.65, 5.2]; SOOT.headR = [2.75, 2.55, 2.55];
  R.Gear.register("body", "calico", { full: (ctx) => animal(ctx, CAL) });
  R.Gear.register("body", "blackcat", { full: (ctx) => animal(ctx, SOOT) });
  R.OUTFITS.patches = { body: "calico" }; R.OUTFITS.soot = { body: "blackcat" };
  Pip.Family = { DOG, CAL, SOOT, hash };
})(typeof window !== "undefined" ? window : globalThis);
