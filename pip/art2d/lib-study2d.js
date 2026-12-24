// Asset wave W2, batch A4 (the study: books, papers, writing, personal things, flowers and herbs) in the 2D style: the SAME
// models as art3d/lib-study3d.js, painted with the home library's 2D look (art2d/furn-home2d.js: the old style's flatter
// palette, flat tones, shrunk x0.6 by vote, the 2D ink). Needs art3d/lib-kit3d.js + art3d/lib-study3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const K = root.Village && root.Village.LibKit;
  if (!K) { console.warn("lib-study2d: needs art3d/lib-kit3d.js"); return; }
  K.wire2d("study");
})(typeof window !== "undefined" ? window : globalThis);
