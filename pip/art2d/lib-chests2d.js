// Asset wave W3, family 3 (chests and lockable boxes: blanket, cedar, sea trunk, steamer, camelback, strongbox, document box,
// toy chest, tool chest, treasure chest, closed / opening / open / locked; the keys: key_skeleton from a seed and key_ring)
// in the 2D style: the SAME models as art3d/lib-chests3d.js, painted
// with the home library's 2D look (art2d/furn-home2d.js). Needs art3d/lib-famkit3d.js + art3d/lib-chests3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const F = root.Village && root.Village.FamKit;
  if (!F) { console.warn("lib-chests2d: needs art3d/lib-famkit3d.js"); return; }
  F.wire2d("chests");
})(typeof window !== "undefined" ? window : globalThis);
