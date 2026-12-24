// Stores and lanterns (barrels, kegs, tubs, crates; punched-tin, railroad, tubular, candle and carriage lanterns with their broken states) in the 2D style: the SAME models as art3d/lib-stores3d.js, painted with the home library's 2D look (art2d/furn-home2d.js).
// Needs art3d/lib-objkit3d.js + art3d/lib-stores3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const O = root.Village && root.Village.ObjKit;
  if (!O) { console.warn("lib-stores2d.js: needs art3d/lib-objkit3d.js"); return; }
  O.wire2d("stores");
})(typeof window !== "undefined" ? window : globalThis);
