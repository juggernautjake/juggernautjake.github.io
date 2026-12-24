// The furniture library, Helper B (pianos, beds, the chest family, the cases and shelves), in the 2D style's look: the
// SAME solid models as the 3D style (art3d/furn-big3d.js builds them; Village.FurnBig), painted through the 2D look —
// 0.6 art px per world px, flat tones that snap (no dither, no bevels), the old style's woods and quilt colours
// (art2d/interior2d.js LOOK2), the 2D ink #2a1c24 round everything — so both styles put every knob, book and quilt patch
// in the same place and the T switch swaps the art in place.
//   Village.Interior.get("2d", name, state, rot) → as the 3D style (see the top of art3d/furn-big3d.js)
// Either load order works: whichever of the two files loads second wires the 2D sprites.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---------------------------------------------------------------------------------------------- the registry
  // (the same block in every interior file: keep them alike)
  const I = (function ensureRegistry() {
    const I = V.Interior = V.Interior || {};
    I.sprites = I.sprites || {}; I.sprites["3d"] = I.sprites["3d"] || {}; I.sprites["2d"] = I.sprites["2d"] || {};
    I._cache = I._cache || new Map();
    if (!I.register) I.register = function (style, name, painter, meta) {
      (I.sprites[style] = I.sprites[style] || {})[name] = { painter, meta: meta || {} };
      const pre = style + "|" + name + "|"; for (const key of [...I._cache.keys()]) if (key.startsWith(pre)) I._cache.delete(key);
    };
    // get(style, name, state, rot): rot = the way the piece's front faces, "S" (to the camera) | "E" | "N" | "W"
    // (tools/furniture-library.md); painters are called painter(state, style, rot); pieces without rotations ignore rot
    if (!I.get || !I._rotV) { I._rotV = 1; I.get = function (style, name, state, rot) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) return null;
      const m = e.meta, states = m.states && m.states.length ? m.states : ["default"];
      const st = states.includes(state) ? state : states[0];
      const rots = m.rots && m.rots.length ? m.rots : ["S"], rt = rots.includes(rot) ? rot : rots[0];
      const key = style + "|" + name + "|" + st + "|" + rt;
      let r = I._cache.get(key);
      if (!r) {
        const out = e.painter(st, style, rt) || {};
        r = Object.assign({ solid: null, interact: null }, m, out, { states, state: st, rots, rot: rt, name, style });
        if (r.c) { r.w = r.c.width; r.h = r.c.height; }
        I._cache.set(key, r);
      }
      return r;
    }; }
    if (!I.names) I.names = (style) => Object.keys(I.sprites[style] || {});
    return I;
  })();

  const FB = V.FurnBig = V.FurnBig || {};
  // the 2D style's own woods and cloths where it has them (art2d/interior2d-props.js palette2, the old 2D chest), a touch
  // flatter and warmer than the 3D ramps; everything else as the 3D palette (the ramps snap to fewer tones here anyway)
  const TWEAK2 = {
    oak: ["#c08a56", "#a87442", "#8a5a32", "#5e3d22"],
    woodR: ["#d8905a", "#b06e40", "#8a4e2c", "#5e341e"],
    cherry: ["#d8885a", "#b06038", "#8a4428", "#5a2a1a"],
    rosewood: ["#b06048", "#8a4232", "#642c22", "#3e1816"],
    lining: ["#e86a6a", "#c25a5a", "#9a3a3a", "#6a2a2a"],
    paintRed: ["#d06a5a", "#aa4a3c", "#80342e", "#52201e"],
  };
  let L2 = null;
  FB.look2 = function () {
    if (L2) return L2;
    const base = I.kit && I.kit.LOOK2 ? I.kit.LOOK2.pal : (I.kit && I.kit.MAT) || {};
    const look = { id: "2d", k: 0.6, three: false, OUT: "#2a1c24", pal: Object.assign({}, FB.HOUSE || {}, FB.EXTRA || {}, base, TWEAK2) };
    if (I.kit && I.kit.LOOK2) L2 = look;   // (final once the 2D interior palette is in)
    return look;
  };
  FB._wire2d = function () {
    if (FB._wired2d || !FB.registerStyle || !FB.PIECES) return;
    FB._wired2d = true;
    FB.registerStyle("2d", FB.look2);
  };
  if (FB.registerStyle && FB.PIECES && FB._done3d) FB._wire2d();
})(typeof window !== "undefined" ? window : globalThis);
