// The locks library (cells, the cell door and the jail-cell set, the stocks, shackles, cages, gates, the safe, the letter
// box, the tool shed: art3d/lib-prison3d.js) in the 2D style: the SAME models, painted with the home library's 2D look
// (art2d/furn-home2d.js). Needs art3d/lib-famkit3d.js + art3d/lib-prison3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const F = root.Village && root.Village.FamKit;
  if (!F) { console.warn("lib-prison2d: needs art3d/lib-famkit3d.js"); return; }
  F.wire2d("prison");
})(typeof window !== "undefined" ? window : globalThis);
