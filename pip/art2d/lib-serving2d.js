// Asset wave W2, batch C1 (serving: the tureen, the gravy boat, the coffee pot, the platter, the tray, the fruit compote,
// the salt cellar, the cruet, the tankard, the tumbler, the decanter) in the 2D style: the SAME models as
// art3d/lib-serving3d.js, painted with the home library's 2D look (art2d/furn-home2d.js: the old style's flatter palette,
// flat tones, shrunk x0.6 by vote, the 2D ink). Same proportions and anchors as the 3D style. Needs art3d/lib-kit3d.js +
// art3d/lib-serving3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const K = root.Village && root.Village.LibKit;
  if (!K) { console.warn("lib-serving2d: needs art3d/lib-kit3d.js"); return; }
  K.wire2d("serving");
})(typeof window !== "undefined" ? window : globalThis);
