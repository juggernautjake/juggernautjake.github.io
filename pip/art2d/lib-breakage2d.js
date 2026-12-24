// Broken things and debris (table, chair, glass, vase, boards, window, wagon, barrel, crate, crock, shelf, bottle, plate; debris decals) in the 2D style: the SAME models as art3d/lib-breakage3d.js, painted with the home library's 2D look (art2d/furn-home2d.js).
// Needs art3d/lib-objkit3d.js + art3d/lib-breakage3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const O = root.Village && root.Village.ObjKit;
  if (!O) { console.warn("lib-breakage2d.js: needs art3d/lib-objkit3d.js"); return; }
  O.wire2d("breakage");
})(typeof window !== "undefined" ? window : globalThis);
