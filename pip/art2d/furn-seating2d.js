// The furniture library, part A (tables and seating), in the 2D style's look: the SAME models as the 3D style
// (art3d/furn-seating3d.js, Village.FurnSeat), turned and painted through the interior kit's 2D look (art2d/interior2d.js:
// the old prototype's flatter palette, snapped tones with no dither, the 2D ink #2a1c24, at 0.6 art px per world px), so
// both styles put every leg, slat and cushion in the same place and the T switch swaps them in place.
//   Village.Interior.get("2d", name, state, rot) → { c, ax, ay, w, h, solid, anchor, … } (the meta as the 3D file's)
// Needs art3d/interior3d.js (the kit) and art3d/furn-seating3d.js; either load order works.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---- the shared registry: the SAME block as art3d/interior3d.js (keep them alike; whichever file loads first makes it)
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

  // the 2D look: art2d/interior2d.js's (I.kit.LOOK2) when it's loaded; otherwise the same look built here (keep in step)
  function look2d(MAT) {
    const pal = Object.assign({}, MAT, {
      beam: ["#c08a56", "#8a5a32", "#5e3d22", "#43291a"], plank: ["#d8ae7c", "#b88a58", "#93683e", "#5e3f24"],
      plaster: ["#faf2de", "#efe4c8", "#d2c09a", "#bba684"], stone: ["#bdb8c2", "#9a96a2", "#7c7884", "#5e5a66"], mortar: "#8e8a94",
      thatch: ["#f2cf80", "#deb062", "#a87c38", "#86602a"],
      ink: "#2a1c24",
    });
    return { id: "2d", k: 0.6, three: false, OUT: "#2a1c24", pal };
  }
  function register2d() {
    const FS = V.FurnSeat; if (!root.document || !FS || !FS.registerStyle || !I.kit) return;
    FS.registerStyle("2d", I.kit.LOOK2 || look2d(I.kit.MAT));
  }
  const FS = V.FurnSeat;
  if (FS && FS.ready) register2d();
  else { const F = V.FurnSeat = V.FurnSeat || {}; (F._later = F._later || []).push(register2d); }
})(typeof window !== "undefined" ? window : globalThis);
