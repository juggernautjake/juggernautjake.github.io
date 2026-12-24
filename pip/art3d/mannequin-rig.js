// The display dummy in Pip's room (mannequin.js), in the 3D style: an old tailor's dress form made to Pip's own measure,
// so his clothes fit it. A linen-covered torso (seams down the front and sides) on a turned wooden pole, a round wooden
// base, a plain wooden knob for a head (no face), stubby padded arms with wooden caps. It is a rig body ("mannequin",
// a `full` body: it draws itself on Pip's skeleton in a neutral stand), and whatever is displayed on it is drawn with the
// SAME gear layers and material swaps as on Pip (hats, scarves, the tunic shapes for sweaters / cardigans / vests /
// Moonsteel mail, knitted pants, boots, mittens, capes; every colour variant and Mom's basket surprises).
//   Pip.Rig.render(Village.MannequinArt.pose(slots), { dir, outfit: { body: "mannequin" } })   (what render3d() does)
//   Village.MannequinArt.spec(slots) → { body, hat, neck, back, hands, legs, feet, swap }   (slots: slot → wardrobe kind)
//   Village.MannequinArt.render3d(slots, dir = "SW") → { c, w, h, ax, ay, key }   (browser only; cached by outfit key)
//   Village.MannequinArt.key(slots) → the outfit key ("" bare)
// Worker-safe (no DOM unless render3d is called); the rig workers don't load it (the dummy never moves: drawn here).
(function (root) {
  "use strict";
  const R = root.Pip?.Rig; if (!R?.Gear || !R.KIT) return;
  const V = root.Village = root.Village || {};
  const { blob, capsule, splat, add, sub, mulS, norm, mv, lerp, lerp3, smooth, I3, MAT, G, BODY, STEP } = R.KIT;
  // ---- the materials: pale linen (and its seams), warm turned wood (the farm cottage's honey pine and walnut)
  Object.assign(R.PAL, {
    mqLinen: ["#fbf3df", "#e9dab8", "#c4ad86", "#7f6a50"],
    mqLinenDk: ["#efe2c2", "#d5c29b", "#ab926e", "#6e5a44"],
    mqSeam: ["#d8c49c", "#b89c74", "#8e7556", "#5a4836"],
    mqWood: ["#e0a56a", "#b47640", "#83512c", "#4e2f1c"],
    mqWoodDk: ["#b47a48", "#8a5832", "#5f3a20", "#3a2214"],
  });
  R.rebuildPalette();
  const SLOTS = ["head", "neck", "body", "legs", "hands", "feet", "back", "face", "armor", "waist", "offhand"];   // (the last four: creator C12)
  const W = () => V.Wardrobe?.ITEMS ?? {};
  // ---- what the displayed things ask of the rig (the same rig entries the wardrobe gives Pip)
  function spec(slots) {
    const mq = { swap: {} };
    for (const slot of SLOTS) {
      const kind = slots?.[slot], it = kind && W()[kind]; if (!it) continue;
      const r = it.rig ?? {};
      if (it.gear && !it.rig) { (mq.gear ??= []).push(kind); continue; }   // (a piece from data with no rig entry: drawn by the gear kit, creator C9)
      for (const [k, v] of Object.entries(r)) { if (k === "swap") Object.assign(mq.swap, v); else if (k !== "hair" && v) mq[k] = v; }
      if (slot === "body") mq.body = r.body ?? "peasant";
      if (slot === "legs") mq.legs = true;
      if (slot === "feet") mq.feet = true;
    }
    return mq;
  }
  const key = (slots) => SLOTS.filter((s) => slots?.[s]).map((s) => s + "=" + slots[s]).join(",");
  // a neutral stand: arms hanging a little away from the body, feet together under the hips
  const pose = (slots) => R.pose({ face: "neutral", armL: { hand: [2.3, -8.0, 0.3] }, armR: { hand: [2.3, -8.0, 0.3] }, legL: { foot: [0.1, 0, 0.2] }, legR: { foot: [0.1, 0, 0.2] }, mq: spec(slots) });

  // ---- the dress form's torso: rings from the hip up to the shoulders [height above the pelvis, half width, half depth]
  const FORM = [[-2.7, 4.0, 3.1], [-2.0, 4.5, 3.4], [-0.6, 4.55, 3.4], [1.2, 3.95, 3.0], [2.8, 4.05, 3.1], [4.8, 4.85, 3.65], [6.6, 5.1, 3.6], [8.0, 5.05, 3.4], [8.9, 4.6, 3.1], [9.7, 3.6, 2.6], [10.4, 2.3, 2.0], [10.9, 1.1, 1.2]];
  function formTorso(ctx, T) {
    const { B, cam } = ctx;
    const h0 = FORM[0][0], h1 = FORM[FORM.length - 1][0], n = Math.ceil((h1 - h0) / STEP);
    const at = (h) => { let i = 0; while (i < FORM.length - 2 && FORM[i + 1][0] < h) i++; const a = FORM[i], b = FORM[i + 1], t = (h - a[0]) / (b[0] - a[0]), k = smooth(0, 1, t) * 0.5 + 0.5 * t; return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), (b[1] - a[1]) / (b[0] - a[0])]; };
    for (let ir = 0; ir <= n; ir++) {
      const h = h0 + ir * STEP, [rx, rz, slope] = at(h);
      const na = Math.max(10, Math.ceil(2 * Math.PI * Math.max(rx, rz) / STEP));
      for (let ia = 0; ia < na; ia++) {
        const a = 2 * Math.PI * ia / na, ca = Math.cos(a), sa = Math.sin(a);
        let mat = MAT.mqLinen;
        if (h < h0 + 0.55) mat = MAT.mqWoodDk;                                        // the wooden rim at the bottom of the form
        else if ((ca > 0.9 && Math.abs(sa) < 0.07) || Math.abs(ca) < 0.07) mat = MAT.mqSeam;   // the seams: down the front, down each side
        else if (h > 1.0 && h < 1.5) mat = MAT.mqLinenDk;                              // the waist tape
        const lp = [sa * rx, h, ca * rz], nn = norm([sa / rx, slope * 0.45 + (h > 6 ? 0.15 : 0), ca / rz]);
        splat(B, cam, add(mv(T.M, lp), T.o), mv(T.M, nn), mat, G.torso, mat === MAT.mqWoodDk ? { hi: 0.5 } : { hi: 0.55 });
      }
    }
    // the bottom closed with a wooden plate (where the pole goes in)
    blob(B, cam, add(T.o, mv(T.M, [0, h0, 0])), [3.9, 0.45, 3.0], T.M, () => MAT.mqWoodDk, G.torso, { hi: 0.5 });
  }
  // the stand: a round wooden base with a turned boss, a turned pole up into the form
  function stand(ctx, top) {
    const { B, cam } = ctx;
    blob(B, cam, [0, 0.55, 0], [5.6, 0.7, 5.3], I3, (u) => (u[1] < -0.2 ? MAT.mqWoodDk : MAT.mqWood), G.footB, { hi: 0.4 });
    blob(B, cam, [0, 1.15, 0], [2.4, 0.75, 2.3], I3, () => MAT.mqWood, G.footB, { hi: 0.45 });
    capsule(B, cam, [0, 1.2, 0], [0, top, 0], 0.85, 0.75, () => MAT.mqWood, G.legB, [0, 0, 1], { hi: 0.5 });
    for (const [y, r, m] of [[2.6, 1.35, MAT.mqWood], [3.2, 1.0, MAT.mqWoodDk], [6.8, 1.15, MAT.mqWood], [top - 0.4, 1.4, MAT.mqWoodDk]]) blob(B, cam, [0, y, 0], [r, 0.55, r], I3, () => m, G.legB, { hi: 0.5 });
  }
  // a shoe without a leg in it (boots displayed with no pants): set down on the base where his feet would be
  function shoe(ctx, P, front) {
    const { B, cam } = ctx, fM = P.footM;
    blob(B, cam, add(add(P.ankle, [0, 0.35, 0]), mv(fM, [0, -0.45, 1.05])), [1.65, 1.15, 2.35], fM, () => MAT.shoes, front ? G.footF : G.footB, { shape: (u) => (u[1] < -0.4 ? 0.92 : 1) });
  }
  // the arms: stubby padded linen with a wooden cap; with sleeves or mittens on, the full arm (in linen) to fill them
  function stubArm(ctx, side, P) {
    const { B, cam } = ctx, g = side.front ? G.armF : G.armB, end = lerp3(P.sh, P.el, 0.62);
    capsule(B, cam, P.sh, end, 1.8, 1.55, () => MAT.mqLinen, g, P.elbowFront, { hi: 0.55 });
    blob(B, cam, add(end, mulS(norm(sub(P.el, P.sh)), 0.3)), [1.25, 1.25, 1.25], I3, () => MAT.mqWood, g, { hi: 0.5 });
  }
  function fullArm(ctx, side, P) {
    const { B, cam } = ctx, g = side.front ? G.armF : G.armB;
    capsule(B, cam, P.sh, P.el, 1.75, 1.45, () => MAT.mqLinen, g, P.elbowFront, { hi: 0.55 });
    capsule(B, cam, P.el, P.wr, 1.4, 1.15, () => MAT.mqLinen, g, P.elbowFront, { hi: 0.55 });
    blob(B, cam, add(P.wr, mulS(norm(sub(P.wr, P.el)), 1.05)), [1.5, 1.42, 1.5], I3, () => MAT.mqWood, g, { hi: 0.5 });
  }

  R.Gear.register("body", "mannequin", {
    full(ctx0) {
      const { B, cam } = ctx0, p = ctx0.pose, mq = p.mq ?? {};
      const sk = R._skeleton(p), ctx = { B, cam, pose: p, K: R.KIT, skin: MAT.mqLinen, phi: ctx0.phi };
      const nearR = Math.sin(ctx0.phi ?? 0) >= -0.01, sideOf = (name) => ({ name, front: name === "R" ? nearR : !nearR });
      const peasant = R.Gear.get("body", "peasant"), bodyG = mq.body ? R.Gear.get("body", mq.body) : null;
      // knitted pants (and whatever is on the legs): his own leg shapes hanging from the form's hips; no boots: no shoes
      if (mq.legs) {
        for (const n of ["L", "R"]) peasant.legs(ctx, sideOf(n), sk.sides[n]);
        if (!mq.feet) for (let i = 0; i < B.m.length; i++) if (B.m[i] === MAT.shoes) { B.m[i] = -1; B.d[i] = -1e9; B.g[i] = -1; }
      } else if (mq.feet) for (const n of ["L", "R"]) shoe(ctx, sk.sides[n], sideOf(n).front);
      stand(ctx, BODY.pelvisY - 2.4);
      // the torso: the displayed piece's own shape (as on Pip), or the bare linen form
      if (bodyG?.torso) bodyG.torso(ctx, sk.T); else formTorso(ctx, sk.T);
      if (mq.neck) R.Gear.get("neck", mq.neck)?.draw(ctx, sk.T);
      // the turned neck and the knob head (a little finial on top)
      capsule(B, cam, add(sk.T.o, mv(sk.T.M, [0, BODY.neckY - 2, 0.2])), sk.neck, 1.55, 1.4, () => MAT.mqWood, G.neck, [0, 0, 1], { hi: 0.5 });
      blob(B, cam, sk.head.c, [8.0, 8.3, 7.7], sk.head.M, (u) => (Math.abs(u[1] + 0.62) < 0.045 ? MAT.mqWoodDk : MAT.mqWood), G.head, { hi: 0.48 });
      blob(B, cam, add(sk.head.c, mv(sk.head.M, [0, 8.6, 0])), [1.0, 0.9, 1.0], sk.head.M, () => MAT.mqWoodDk, G.head, { hi: 0.5 });
      if (mq.hat) R.Gear.get("hat", mq.hat)?.draw(ctx, sk.head);
      // a cape (or anything on the back): without Pip's satchel, which the capes draw along with them
      if (mq.back) {
        const items = R.Gear.items.back, sat = items.satchel;
        items.satchel = { draw() {} };
        try { R.Gear.get("back", mq.back)?.draw(ctx, sk.T); } finally { items.satchel = sat; }
      }
      for (const n of ["L", "R"]) {
        const s = sk.sides[n], sd = sideOf(n);
        if (bodyG?.arm) bodyG.arm(ctx, sd, s); else if (mq.hands) fullArm(ctx, sd, s); else stubArm(ctx, sd, s);
        if (mq.hands) R.Gear.get("hands", mq.hands)?.draw({ ...ctx, front: sd.front }, s);
      }
      if (mq.gear && R.hooks?.gear) R.hooks.gear(ctx, sk, { gear: mq.gear }, ctx0.phi);   // (pieces from data, creator C9)
      // the colours: the displayed pieces' own swaps; anything of Pip's own that shows through (the skin of a V neck,
      // a vest's tunic underneath) is the linen of the form
      const sw = {}, map = (a, b) => { if (MAT[a] != null && MAT[b] != null) sw[MAT[a]] = MAT[b]; };
      map("skin", "mqLinen"); map("burlap", "mqLinen"); map("burlapDk", "mqLinenDk"); map("roll", "mqLinen");
      for (const [a, b] of Object.entries(mq.swap ?? {})) map(a, b);
      for (let i = 0; i < B.m.length; i++) { const m = B.m[i]; if (m >= 0 && sw[m] != null) B.m[i] = sw[m]; }
      return { head: sk.head.c, top: add(sk.head.c, [0, 10, 0]), chest: add(sk.T.o, mv(sk.T.M, [0, 6, 3])) };
    },
  });

  // ---- drawn frames (browser): one canvas per outfit + direction, a small LRU
  const cache = root.Pip.LRU ? new root.Pip.LRU("3d.mannequin", 24) : new Map();
  function render3d(slots, dir = "SW") {
    const k = key(slots) + "|" + dir;
    let f = cache.get(k); if (f) return f;
    const fr = R.render(pose(slots), { dir, outfit: { body: "mannequin" } });
    const c = R.toCanvas(fr);
    f = { c, w: fr.w, h: fr.h, ax: fr.ax, ay: fr.ay, key: k, anchors: fr.anchors, bounds: R.bounds(fr) };
    cache.set(k, f); if (!cache.max && cache.size > 24) cache.delete(cache.keys().next().value);
    return f;
  }
  V.MannequinArt = Object.assign(V.MannequinArt || {}, { SLOTS, spec, key, pose, render3d });
})(typeof window !== "undefined" ? window : globalThis);
