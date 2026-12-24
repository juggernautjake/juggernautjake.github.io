// Asset wave W3, family 2 (the bathroom: the clawfoot, slipper and copper tubs, the hip bath and washtub with steam, the
// close-coupled closet, the box commode, the privy seat, the enamel chamber pot and slop jar, the washstands, the shaving
// stand, towel bar and horse, the bath screen, the medicine cabinet, the water can, the bucket) in the 2D style: the SAME models as art3d/lib-bath3d.js, painted
// with the home library's 2D look (art2d/furn-home2d.js). Needs art3d/lib-famkit3d.js + art3d/lib-bath3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const F = root.Village && root.Village.FamKit;
  if (!F) { console.warn("lib-bath2d: needs art3d/lib-famkit3d.js"); return; }
  F.wire2d("bath");
})(typeof window !== "undefined" ? window : globalThis);
