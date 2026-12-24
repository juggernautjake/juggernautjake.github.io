// The structure library in the 2D style (asset wave W2, batch B): the SAME definitions as art3d/lib-structure3d.js (rugs,
// quilts, windows and curtains, doors, trims, posts and beams) painted through the 2D look (the interior kit's LOOK2: flat
// snapped tones, the 2D ink #2a1c24, 0.6 art px per world px), so both styles put every board, pane and stitch in the same
// place, with the same anchors, rotations, regions and presets. The floor and wall materials register their 2D tiles
// themselves (shared/materials-lib.js). Waits for the 3D file and the 2D look if it loads first.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  function boot2() {
    const SL = V.StructLib, K = V.Interior && V.Interior.kit;
    if (!SL || !SL.ready || !K || !K.LOOK2) return false;
    SL._installRamps();
    SL.registerAll("2d", K.LOOK2);
    SL.ready2 = true;
    return true;
  }
  if (root.document && !boot2()) {
    const t0 = Date.now();
    const tick = () => { if (!boot2() && Date.now() - t0 < 20000) setTimeout(tick, 50); };
    setTimeout(tick, 0);
  }
})(typeof window !== "undefined" ? window : globalThis);
