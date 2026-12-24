// Asset wave W2, batch C3 (toys: the rag doll, the wooden horse, tin soldiers, the spinning top, marbles, the cup and ball,
// the toy wagon, the wooden sword, alphabet blocks, the hoop and stick, the Noah's ark, the tin whistle) in the 2D style:
// the SAME models as art3d/lib-toys3d.js, painted with the home library's 2D look (art2d/furn-home2d.js: the old style's
// flatter palette, flat tones, shrunk x0.6 by vote, the 2D ink). Same proportions and anchors as the 3D style. Needs
// art3d/lib-kit3d.js + art3d/lib-toys3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const K = root.Village && root.Village.LibKit;
  if (!K) { console.warn("lib-toys2d: needs art3d/lib-kit3d.js"); return; }
  K.wire2d("toys");
})(typeof window !== "undefined" ? window : globalThis);
