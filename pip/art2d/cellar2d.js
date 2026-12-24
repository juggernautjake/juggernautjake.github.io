// The cellar (tools/cellar.md) in the 2D style's look: the SAME painters as the 3D style (art3d/cellar3d.js,
// Village.CellarArt) run through the interior kit's 2D look (art2d/interior2d.js: the old prototype's flatter palette,
// snapped tones with no dither, the 2D ink #2a1c24, at 0.6 art px per world px), so both styles put every stone, jar and
// hoop in the same place and the T switch swaps them in place.
//   Village.Interior.get("2d", name, state, rot) → { c, ax, ay, w, h, solid, … } (the meta as the 3D file's)
// Needs art3d/interior3d.js (the kit), art2d/interior2d.js (its 2D look) and art3d/cellar3d.js; any load order works.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  function register2d() {
    const I = V.Interior, CA = V.CellarArt;
    if (!root.document || !I || !I.kit || !CA || !CA.registerStyle) return false;
    if (CA.has2d) return true;
    const look = I.kit.LOOK2; if (!look) return false;
    CA.has2d = true; CA.registerStyle("2d", look);
    return true;
  }
  if (!register2d()) {
    const CA = V.CellarArt = V.CellarArt || {};
    (CA._later = CA._later || []).push(register2d);
    const I = V.Interior = V.Interior || {};
    (I._later = I._later || []).push(register2d);
  }
})(typeof window !== "undefined" ? window : globalThis);
