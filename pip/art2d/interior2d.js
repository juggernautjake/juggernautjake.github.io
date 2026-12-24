// The farm cottage, inside: the pixel-art kit in the 2D style's look (the old prototype's: flat colour with one shade and
// a highlight, no dither, the 2D ink #2a1c24, at the 2D zoom of 0.6 art px per world px). It paints the SAME recipes as
// the 3D style (art3d/interior3d.js: one recipe per piece, laid out in world px), through this look and palette, so both
// styles put every board, knob and patch in the same place and the T switch swaps the art in place.
//   Village.Interior.get("2d", name, state) → { c, ax, ay, w, h, solid, states, interact, ... }
// The registry contract is documented at the top of art3d/interior3d.js (the same block is repeated below: whichever
// interior file loads first creates Village.Interior, the others add to it). If this file loads before
// art3d/interior3d.js, it waits for the recipes and registers the moment they arrive.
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

  // ---------------------------------------------------------------------------------------------- the 2D look
  // The 2D palette: the old style's (art2d/env-art.js, the cutscene's 2D look): the timber, plaster and stone of the
  // 2D cottage, the 2D quilt colours; everything else as 3D (the ramps snap to base / shade / a highlight here)
  function look2d(MAT) {
    const pal = Object.assign({}, MAT, {
      beam: ["#c08a56", "#8a5a32", "#5e3d22", "#43291a"], plank: ["#d8ae7c", "#b88a58", "#93683e", "#5e3f24"],
      plaster: ["#faf2de", "#efe4c8", "#d2c09a", "#bba684"], stone: ["#bdb8c2", "#9a96a2", "#7c7884", "#5e5a66"], mortar: "#8e8a94",
      thatch: ["#f2cf80", "#deb062", "#a87c38", "#86602a"],
      quilt: [["#d8706a", "#c25a5a", "#9a4040"], ["#f2d080", "#e8c070", "#b8904a"], ["#8aa4dc", "#6a8ac8", "#4a64a0"], ["#94bc78", "#7aa860", "#567e44"], ["#e8a060", "#d88a4a", "#a8662e"], ["#b486c8", "#9a6ab0", "#724a88"]],
      ink: "#2a1c24",
    });
    return { id: "2d", k: 0.6, three: false, OUT: "#2a1c24", pal };
  }

  function registerAll() {
    const K = I.kit, LOOK2 = look2d(K.MAT);
    I.kit.LOOK2 = LOOK2;
    for (const name of Object.keys(I.recipes)) I.register("2d", name, K.recipePainter ? K.recipePainter(name, () => LOOK2) : (st) => K.paintRecipe(name, st, LOOK2), K.recipeMeta ? K.recipeMeta(name) : K.publicMeta(I.recipes[name].meta));
  }
  if (I.recipes && I.kit) registerAll();
  else (I._later = I._later || []).push(registerAll);
})(typeof window !== "undefined" ? window : globalThis);
