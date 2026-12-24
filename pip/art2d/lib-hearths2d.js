// Asset wave W3, family 4 (fireplaces and stoves: stone, brick and cast-iron fireplaces with any surround, mantel and hearth, the
// cooking hearth, the parlour, pot-belly, Franklin and box stoves, the cookstove family; the C.1 fire states and frames)
// in the 2D style: the SAME models as art3d/lib-hearths3d.js, painted
// with the home library's 2D look (art2d/furn-home2d.js). Needs art3d/lib-famkit3d.js + art3d/lib-hearths3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const F = root.Village && root.Village.FamKit;
  if (!F) { console.warn("lib-hearths2d: needs art3d/lib-famkit3d.js"); return; }
  F.wire2d("hearths");
})(typeof window !== "undefined" ? window : globalThis);
