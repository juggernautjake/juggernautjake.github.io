// The 3D gear for Mom's basket-only knits (shared/basket-knits.js): earmuffs, a headband, the wizard's night cap, capes
// (plain, starry, with the hero's gold P) and the Infinite Scarf. Each is drawn with base materials (bkMain, bkTrim,
// bkCapeMain…) that every item's rig entry swaps for its own colours (BasketKnits.rig), so one gear serves many items.
// The capes are "back" gear and draw Pip's satchel too (the rig draws one back gear). Loaded on the page after
// art3d/family-rig.js and in the rig workers (art3d/rig-worker.js).
(function (root) {
  "use strict";
  const R = root.Pip?.Rig; if (!R?.Gear || !R.KIT) return;
  const { blob, capsule, add, mulS, norm, sub, mv, I3, MAT, G } = R.KIT;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const tail = (p, k) => mulS(p.tail ?? [0, 0, 0], k);
  // ---- head
  R.Gear.register("hat", "bkEarmuffs", {
    draw(ctx, Hd) {
      const { B, cam } = ctx, r = R.BODY.head;
      // a band over the top of the head and a fluffy muff on each ear
      for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + Math.PI * i / 10; blob(B, cam, add(Hd.c, mv(Hd.M, [Math.sin(a) * (r[0] + 1.2), 0.6 + Math.cos(a) * (r[1] + 1.4), -0.6])), [1.1, 1.1, 1.1], Hd.M, () => MAT.bkTrim, G.gear, { hi: 0.4, dbias: 1.2 }); }
      for (const sx of [-1, 1]) blob(B, cam, add(Hd.c, mv(Hd.M, [sx * (r[0] + 0.9), -1.2, 0])), [2.2, 3.2, 3.2], Hd.M, (u) => ((Math.round(u[1] * 4 + u[2] * 3) % 3) ? MAT.bkMain : MAT.bkTrim), G.gear, { hi: 0.5, dbias: 1.5 });
    },
  });
  R.Gear.register("hat", "bkHeadband", {
    draw(ctx, Hd) {
      const { B, cam } = ctx, r = R.BODY.head;
      // (a sweatband round the forehead, just above the brows: over the hair at the sides and back)
      blob(B, cam, add(Hd.c, mv(Hd.M, [0, 0.6, 0])), [r[0] + 1.1, r[1] + 0.9, r[2] + 1.1], Hd.M, (u) => (u[1] > 0.3 && u[1] < 0.52 ? (u[1] > 0.38 && u[1] < 0.44 ? MAT.bkTrim : MAT.bkMain) : null), G.gear, { hi: 0.3, dbias: 1.0 });
      // the knot at the back, two little ends fluttering
      const k = add(Hd.c, mv(Hd.M, [1.5, 4.0, -(r[2] + 0.6)]));
      blob(B, cam, k, [1.4, 1.4, 1.2], Hd.M, () => MAT.bkMain, G.gear, { dbias: 1.2 });
      for (const sx of [-1, 1]) capsule(B, cam, k, add(add(k, mv(Hd.M, [sx * 2.4 + 1.5, -3.6, -1.2])), tail(ctx.pose, 1.2)), 0.9, 0.7, () => MAT.bkMain, G.gear, [0, 0, 1], { dbias: 1.2 });
    },
  });
  R.Gear.register("hat", "bkStarCap", {
    draw(ctx, Hd) {
      const { B, cam, pose: p } = ctx, r = R.BODY.head;
      // a tall floppy night cap, stars dotted over it, a gold brim, the pom-pom at the droopy tip
      blob(B, cam, add(Hd.c, mv(Hd.M, [0, 1.4, -0.4])), [r[0] + 1.0, r[1] * 0.74, r[2] + 1.0], Hd.M, (u) => (u[1] < 0.05 ? null : u[1] < 0.2 ? MAT.hatTrim : hash(Math.round(u[0] * 6), Math.round(u[1] * 6 + u[2] * 6)) > 0.86 ? MAT.bkAcc : MAT.hatMain), G.gear, { hi: 0.25 });
      const a = add(add(Hd.c, mv(Hd.M, [0, 1.4 + r[1] * 0.6, -0.6])), mulS(p.hair, 0.25)), b = add(a, mv(Hd.M, [-0.6, 2.6, -0.8])), c = add(add(b, mv(Hd.M, [-2.2, 0.6, -0.6])), mulS(p.hair, 0.6));
      capsule(B, cam, a, b, 2.6, 1.6, (t) => (t > 0.5 && t < 0.62 ? MAT.bkAcc : MAT.hatMain), G.gear, [0, 0, 1], { dbias: 2, hi: 0.25 });
      capsule(B, cam, b, c, 1.6, 0.8, () => MAT.hatMain, G.gear, [0, 0, 1], { dbias: 2.2, hi: 0.25 });
      blob(B, cam, c, [1.1, 1.1, 1.1], Hd.M, () => MAT.hatPom, G.gear, { dbias: 2.4, hi: 0.5 });
    },
  });
  // ---- capes (back): from the shoulders down behind him to about the knees, swinging with his motion
  // how far his back is behind the middle at a height (the peasant tunic's ring profile; the skirt flares below the belt)
  const BACK = [[-4.6, 4.6], [-3.4, 4.2], [-1.6, 3.65], [0.2, 3.4], [1.4, 3.45], [3.6, 3.65], [5.8, 3.65], [7.6, 3.5], [8.8, 3.2], [9.7, 2.7], [11, 2.2]];
  const backZ = (h) => { let i = 0; while (i < BACK.length - 2 && BACK[i + 1][0] < h) i++; const a = BACK[i], b = BACK[i + 1], k = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * k; };
  function cape(ctx, T, pat) {
    const { B, cam, pose: p } = ctx, at = (c) => add(T.o, mv(T.M, c));
    const top = 9.6, bot = -3.4, rows = 10, cols = 7;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows, y = top + (bot - top) * t, hw = 4.2 + 2.2 * t, z = -(backZ(y) + 0.7 + 0.5 * t), sw = tail(p, 1.6 * t);
      for (let j = 0; j <= cols; j++) {
        const u = j / cols * 2 - 1, edge = j === 0 || j === cols || i === rows;
        let mat = edge ? MAT.bkCapeTrim : MAT.bkCapeMain;
        if (!edge && pat === "stars" && hash(i * 3 + 1, j * 7 + 2) > 0.8) mat = MAT.bkCapeAcc;
        // the big gold P on the back
        if (!edge && pat === "emblem" && i >= 2 && i <= 6) { const jj = j - 2, ii = i - 2; if ((jj === 1 && ii <= 4) || (ii === 0 && jj >= 1 && jj <= 3) || (ii === 2 && jj >= 1 && jj <= 3) || (jj === 3 && ii === 1)) mat = MAT.bkCapeAcc; }
        blob(B, cam, add(at([u * hw, y, z + Math.abs(u) * 1.2]), sw), [hw / cols + 0.55, (top - bot) / rows * 0.8, 0.6], T.M, () => mat, G.gear, { hi: 0.35 });
      }
    }
    // the collar round the shoulders and a clasp at the front
    for (let k = 0; k <= 6; k++) { const a = Math.PI * (0.5 + k / 6); blob(B, cam, at([Math.sin(a) * -3.4, top + 0.2, Math.cos(a) * -2.9]), [1.0, 0.75, 0.9], T.M, () => MAT.bkCapeTrim, G.neck, { hi: 0.4 }); }
    blob(B, cam, at([0, top - 0.2, 3.1]), [0.75, 0.75, 0.5], T.M, () => MAT.bkCapeAcc, G.neck, { hi: 0.7, dbias: 0.8 });
    R.Gear.get("back", "satchel")?.draw(ctx, T);
  }
  R.Gear.register("back", "bkCape", { draw: (ctx, T) => cape(ctx, T, null) });
  R.Gear.register("back", "bkCapeStars", { draw: (ctx, T) => cape(ctx, T, "stars") });
  R.Gear.register("back", "bkCapeEmblem", { draw: (ctx, T) => cape(ctx, T, "emblem") });
  // ---- the Infinite Scarf: wound round and round, one end down the front to the ground and trailing away behind him
  R.Gear.register("neck", "bkLongScarf", {
    draw(ctx, T) {
      const { B, cam, pose: p } = ctx, at = (c) => add(T.o, mv(T.M, c)), stripe = (k) => [MAT.bkLongA, MAT.bkLongB, MAT.bkLongC][((k % 3) + 3) % 3];
      for (const [y, rx] of [[10.2, 3.6], [9.0, 3.9]]) for (let i = 0; i < 14; i++) { const a = 2 * Math.PI * i / 14; blob(B, cam, at([Math.sin(a) * rx, y - 0.3 * Math.cos(a), Math.cos(a) * 3.0]), [1.5, 1.3, 1.5], T.M, () => stripe(Math.floor(i / 2) + (y > 10 ? 1 : 0)), G.neck, { hi: 0.5 }); }
      // down the front
      const pts = [[1.4, 8.8, 3.2], [1.9, 4.5, 3.6], [2.2, 0.5, 3.4], [2.6, -3.5, 3.0], [3.0, -7.4, 2.2]];
      for (let i = 0; i < pts.length - 1; i++) capsule(B, cam, add(at(pts[i]), tail(p, 0.4 * i)), add(at(pts[i + 1]), tail(p, 0.4 * (i + 1))), 1.25, 1.2, (t) => stripe(i * 2 + Math.floor(t * 2)), G.neck, [0, 0, 1], { hi: 0.4 });
      // …and along the ground, away behind him
      const g0 = add(at(pts[pts.length - 1]), tail(p, 1.6));
      let prev = g0;
      for (let i = 1; i <= 4; i++) { const nx = add(g0, mv(T.M, [1.2 * i, 0, -3.2 * i])); nx[1] = g0[1]; capsule(B, cam, prev, nx, 1.2, 1.2, (t) => stripe(10 + i * 2 + Math.floor(t * 2)), G.gear, [0, 1, 0], { hi: 0.35 }); prev = nx; }
    },
  });
})(typeof window !== "undefined" ? window : globalThis);
// ---- Mom's cardigan and vest (regular knits in every colour: shared/knit-colors.js "cardigan" / "vest"): body gear that
// is his peasant body with something knitted over it. The cardigan: the tunic swapped to the knit's colour (rig swap),
// long sleeves with a trim cuff, a trim placket down the front with buttons. The vest: his own tunic, and over the chest
// a sleeveless knitted shell with a V opening and trim round its edges.
(function (root) {
  "use strict";
  const R = root.Pip?.Rig; if (!R?.Gear || !R.KIT) return;
  const { blob, capsule, add, mulS, norm, sub, mv, I3, MAT, G } = R.KIT;
  const base = () => R.Gear.get("body", "peasant");
  // the front of the tunic, at a height above the pelvis (from the peasant's ring profile)
  const FRONT = [[-4.6, 4.6], [-3.4, 4.2], [-1.6, 3.65], [0.2, 3.4], [1.4, 3.45], [3.6, 3.65], [5.8, 3.65], [7.6, 3.5], [8.8, 3.2]];
  const frontZ = (h) => { let i = 0; while (i < FRONT.length - 2 && FRONT[i + 1][0] < h) i++; const a = FRONT[i], b = FRONT[i + 1], k = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0]))); return a[1] + (b[1] - a[1]) * k; };
  const hand = (ctx, P, g) => { const r = P.fist ? 1.75 : 1.5; blob(ctx.B, ctx.cam, add(P.wr, mulS(norm(sub(P.wr, P.el)), r * 0.7)), [r, r * 0.95, r], I3, () => ctx.skin ?? MAT.skin, g); };
  R.Gear.register("body", "knitCardigan", {
    legs: (ctx, side, P) => base().legs(ctx, side, P),
    torso(ctx, T) {
      base().torso(ctx, T);
      const { B, cam } = ctx, at = (c) => add(T.o, mv(T.M, c));
      for (let h = -4.2; h <= 8.2; h += 0.55) blob(B, cam, at([0, h, frontZ(h) + 0.1]), [0.62, 0.42, 0.3], T.M, () => MAT.cardTrim, G.torso, { dbias: 0.5, hi: 0.35 });
      for (const h of [6.6, 4.4, 2.2, -0.2, -2.4]) blob(B, cam, at([0, h, frontZ(h) + 0.4]), [0.42, 0.42, 0.3], T.M, () => MAT.cardBtn, G.torso, { dbias: 0.9, hi: 0.6 });
    },
    arm(ctx, side, P) {
      const { B, cam } = ctx, g = side.front ? G.armF : G.armB;
      capsule(B, cam, P.sh, P.el, 1.8, 1.55, () => MAT.burlapDk, g, P.elbowFront);
      capsule(B, cam, P.el, P.wr, 1.5, 1.3, (t) => (t > 0.78 ? MAT.cardTrim : MAT.burlapDk), g, P.elbowFront);
      hand(ctx, P, g);
    },
  });
  R.Gear.register("body", "knitVest", {
    legs: (ctx, side, P) => base().legs(ctx, side, P),
    torso(ctx, T) {
      base().torso(ctx, T);
      const { B, cam } = ctx;
      blob(B, cam, add(T.o, mv(T.M, [0, 3.6, 0])), [5.75, 5.2, 4.05], T.M, (u) => {
        if (u[1] > 0.78 || u[1] < -0.5) return null;                                   // up to the shoulders, down to the belt
        if (u[2] > 0.55 && Math.abs(u[0]) < 0.06 + Math.max(0, u[1] - 0.05) * 0.5) return null;   // the V opening
        if (Math.abs(u[0]) > 0.82 && u[1] > 0.25) return null;                          // the arm holes
        if (u[1] < -0.4 || u[1] > 0.7) return MAT.vestTrim;
        if (u[2] > 0.5 && Math.abs(u[0]) < 0.12 + Math.max(0, u[1] - 0.05) * 0.5) return MAT.vestTrim;   // trim round the V
        return (Math.round(u[1] * 9) % 2) ? MAT.vestMain : MAT.vestDk;                   // knitted rows
      }, G.torso, { dbias: 0.4, hi: 0.35 });
    },
    arm: (ctx, side, P) => base().arm(ctx, side, P),
  });
})(typeof window !== "undefined" ? window : globalThis);
