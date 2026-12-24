// Asset wave W3, family 6 (wall art: the oak, shadow-box and ebonised frames in any size, and 12 more pictures for the gallery
// the W2c frames share)
// in the 2D style: the SAME models as art3d/lib-wallart3d.js, painted
// with the home library's 2D look (art2d/furn-home2d.js). Needs art3d/lib-famkit3d.js + art3d/lib-wallart3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const F = root.Village && root.Village.FamKit;
  if (!F) { console.warn("lib-wallart2d: needs art3d/lib-famkit3d.js"); return; }
  F.wire2d("wallart");
})(typeof window !== "undefined" ? window : globalThis);
