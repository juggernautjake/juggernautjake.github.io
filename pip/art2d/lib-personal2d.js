// Asset wave W2, batch C2 (personal things and keepsakes: the washstand set, the soap dish, the shaving set, the hairbrush
// and comb, the hand mirror, sewing notions, the cigar box, the jewellery box, the music box, the bird cage, the fishbowl,
// the lamp-chimney brush, kid gloves, a folded shawl) in the 2D style: the SAME models as art3d/lib-personal3d.js, painted
// with the home library's 2D look (art2d/furn-home2d.js: the old style's flatter palette, flat tones, shrunk x0.6 by vote,
// the 2D ink). Same proportions and anchors as the 3D style. Needs art3d/lib-kit3d.js + art3d/lib-personal3d.js and
// art2d/furn-home2d.js.
(function (root) {
  "use strict";
  const K = root.Village && root.Village.LibKit;
  if (!K) { console.warn("lib-personal2d: needs art3d/lib-kit3d.js"); return; }
  K.wire2d("personal");
})(typeof window !== "undefined" ? window : globalThis);
