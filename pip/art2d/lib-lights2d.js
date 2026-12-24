// Asset wave W2, batch A5 (lights: lamps, candles, lanterns, a chandelier, the Betty lamp) in the 2D style: the SAME
// models as art3d/lib-lights3d.js, painted with the home library's 2D look (art2d/furn-home2d.js: the old style's flatter
// palette, flat tones, shrunk x0.6 by vote, the 2D ink; flames stay unoutlined). Needs art3d/lib-kit3d.js +
// art3d/lib-lights3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const K = root.Village && root.Village.LibKit;
  if (!K) { console.warn("lib-lights2d: needs art3d/lib-kit3d.js"); return; }
  K.wire2d("lights");
})(typeof window !== "undefined" ? window : globalThis);
