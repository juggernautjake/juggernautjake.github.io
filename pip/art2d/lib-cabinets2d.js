// Asset wave W3, family 1 (the countertop and cabinet kit: base cabinets, drawers, the sink cabinet, corners, open bases,
// uppers, shelves, the plate rack, end panels, fillers, the stove board, the countertop and backsplash for a run, the Hoosier
// cabinet, the dry sink, the butcher block) in the 2D style: the SAME parametric models as art3d/lib-cabinets3d.js, painted
// with the home library's 2D look (art2d/furn-home2d.js). Needs art3d/lib-famkit3d.js + art3d/lib-cabinets3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const F = root.Village && root.Village.FamKit;
  if (!F) { console.warn("lib-cabinets2d: needs art3d/lib-famkit3d.js"); return; }
  F.wire2d("cabinets");
})(typeof window !== "undefined" ? window : globalThis);
