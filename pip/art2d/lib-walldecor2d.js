// Asset wave W2, batch C4 (wall decor: the picture frames and their gallery, samplers, the schoolhouse and cuckoo clocks,
// the calendar, the oval mirror, the coat rail and hat rack, the gun rack, the knick-knack shelf, the horseshoe, herb
// bundles, the pot rack, the spice rack, the wall telephone, the almanac, the wreath, the antlers) in the 2D style: the SAME
// models as art3d/lib-walldecor3d.js, painted with the home library's 2D look (art2d/furn-home2d.js: the old style's
// flatter palette, flat tones, shrunk x0.6 by vote, the 2D ink), with the same wall extras (strip collision, wall attach,
// the picture choice). Needs art3d/lib-kit3d.js + art3d/lib-walldecor3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const W = root.Village && root.Village.LibWallDecor;
  if (!W) { console.warn("lib-walldecor2d: needs art3d/lib-walldecor3d.js"); return; }
  W.wire2d();
})(typeof window !== "undefined" ? window : globalThis);
