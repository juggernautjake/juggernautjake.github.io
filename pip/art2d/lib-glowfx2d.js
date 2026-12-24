// Lighting effects (glow pool, light shaft, candle halo, fireflies, magic orb, embers, lantern sway, sunbeam with dust, hearth glow) in the 2D style: the SAME models as art3d/lib-glowfx3d.js, painted with the home library's 2D look (art2d/furn-home2d.js).
// Needs art3d/lib-objkit3d.js + art3d/lib-glowfx3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const O = root.Village && root.Village.ObjKit;
  if (!O) { console.warn("lib-glowfx2d.js: needs art3d/lib-objkit3d.js"); return; }
  O.wire2d("glowfx");
})(typeof window !== "undefined" ? window : globalThis);
