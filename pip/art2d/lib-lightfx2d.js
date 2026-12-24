// Asset wave W2, batch C5 (more light states: the W2a candles snuffed, the lamps smoking, the lanterns swinging and smoking)
// in the 2D style: the SAME variants as art3d/lib-lightfx3d.js (which reuse art3d/lib-lights3d.js's models), painted with
// the home library's 2D look (art2d/furn-home2d.js). Needs art3d/lib-kit3d.js + art3d/lib-lights3d.js +
// art3d/lib-lightfx3d.js and art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const K = root.Village && root.Village.LibKit;
  if (!K) { console.warn("lib-lightfx2d: needs art3d/lib-kit3d.js"); return; }
  K.wire2d("lightfx");
})(typeof window !== "undefined" ? window : globalThis);
