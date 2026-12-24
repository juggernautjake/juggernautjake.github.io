// Asset wave W3, family 5 (pianos and instruments: the upright in three cases, the square grand, the melodeon, the parlour organ,
// fiddle, banjo, guitar, harmonica, accordion, drum, music stand, phonograph; closed / open / music / playing)
// in the 2D style: the SAME models as art3d/lib-music3d.js, painted
// with the home library's 2D look (art2d/furn-home2d.js). Needs art3d/lib-famkit3d.js + art3d/lib-music3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const F = root.Village && root.Village.FamKit;
  if (!F) { console.warn("lib-music2d: needs art3d/lib-famkit3d.js"); return; }
  F.wire2d("music");
})(typeof window !== "undefined" ? window : globalThis);
