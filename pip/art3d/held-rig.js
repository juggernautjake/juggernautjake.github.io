// The shovel in Pip's hand while he goes about (held.js decides when): his right fist round the handle just above the
// D-grip, the shaft up past his shoulder and the steel blade up behind it. A rig prop, so it's drawn with him (lit and
// outlined, and the worker draws it too), following his hand frame by frame as he walks, runs and jumps.
//   pose.props: [{ kind: "shovelHeld", dir? }]   dir: along the shaft in the body's frame (x his right, y up, z ahead)
(function (root) {
  "use strict";
  const R = root.Pip?.Rig; if (!R?.PropShapes || !R.KIT) return;
  R.PropShapes.shovelHeld = (ctx, pr, sk) => {
    const K = R.KIT, M3 = K.MAT, G = K.G, { add, sub, mulS, norm, cross, len } = K;
    const s = sk.sides.R, fwd = norm(sub(s.wr, s.el)), grip = add(s.wr, mulS(fwd, 0.9));
    const d = norm(K.mv(sk.T.M, pr.dir ?? [0.42, 0.86, -0.28]));
    let side = cross(d, [0, 0, 1]); if (len(side) < 0.2) side = cross(d, [1, 0, 0]); side = norm(side);
    const nrm = norm(cross(side, d)), M = [side[0], d[0], nrm[0], side[1], d[1], nrm[1], side[2], d[2], nrm[2]];
    const top = sub(grip, mulS(d, 2.4)), neck = add(grip, mulS(d, 13.2)), bc = add(grip, mulS(d, 15.6));
    const wood = () => M3.boots ?? M3.cane;
    K.capsule(ctx.B, ctx.cam, top, neck, 0.7, 0.7, wood, G.gear, [0, 0, 1], { hi: 0.4, dbias: 1.2 });
    K.capsule(ctx.B, ctx.cam, add(top, mulS(side, -1.1)), add(top, mulS(side, 1.1)), 0.6, 0.6, wood, G.gear, [0, 0, 1], { dbias: 1.3 });   // the D-grip's bar
    K.blob(ctx.B, ctx.cam, bc, [2.0, 2.7, 0.42], M, () => M3.spade ?? M3.cane, G.gear, { hi: 0.55, dbias: 1.2 });
  };
})(typeof window !== "undefined" ? window : globalThis);
