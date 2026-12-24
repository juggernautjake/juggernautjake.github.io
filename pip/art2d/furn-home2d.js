// The furniture library, Helper C (washroom, kitchen, hearth, rugs, lights, decor) in the 2D style: the SAME models as the
// 3D style (art3d/furn-home3d.js, Village.FurnHome), rendered with the 2D palette (the old style's woods, stone and inks)
// in flat tones (no dither; base, one shade, a highlight), then shrunk ×0.6 onto the 2D grid by vote — every 2D cell takes
// the colour that covers most of it, detail pixels (knobs, flames, keyholes, letters) weighted up so they survive — and
// outlined in the 2D ink #2a1c24, inner lines where one part stands in front of another. Same proportions, same anchors
// (the middle of the footprint's front edge on the floor), so a room looks the same in both styles.
//   Village.Interior.get("2d", name, state, rot) → { c, ax, ay, anchor, foot, solid, k: 0.6, … }
// Needs art3d/furn-home3d.js (either order: whichever loads second wires the 2D sprites).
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

  const FH = V.FurnHome = V.FurnHome || {};
  const K2 = 0.6, floor = Math.floor;

  // the 2D palette: the 3D ramps with the 2D style's own woods, stone and reds (art2d/interior2d.js, interior2d-props.js)
  function look2() {
    const pal = Object.assign({}, FH.PAL3, {
      oak: ["#c08a56", "#a87442", "#8a5a32", "#5e3d22"], walnut: ["#a06a42", "#7e4c2c", "#5e3a20", "#43291a"],
      pine: ["#e2b884", "#c89a62", "#9a7044", "#6a4a2a"], beam: ["#c08a56", "#8a5a32", "#5e3d22", "#43291a"],
      stone: ["#bdb8c2", "#9a96a2", "#7c7884", "#5e5a66"], red: ["#c86a6a", "#a84a4a", "#8a3a3a", "#6a2a2a"],
    });
    return { id: "2d", k: K2, three: false, OUT: "#2a1c24", pal };
  }

  // shrink the full-size render ×0.6 by vote, then the inner lines and the ink
  function finish2(raw, look) {
    const { W, H, pPrim, pDep, pCol, pGlow, pW } = raw;
    const cx = (X) => floor((X - raw.ax) * K2 + 1e-6), cy = (Y) => floor((Y - raw.ay) * K2 + 1e-6);
    const cx0 = cx(0), cy0 = cy(0), W2 = cx(W - 1) - cx0 + 3, H2 = cy(H - 1) - cy0 + 3, N2 = W2 * H2;
    const votes = new Array(N2);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const i = Y * W + X, cell = (cy(Y) - cy0 + 1) * W2 + (cx(X) - cx0 + 1), on = pPrim[i] >= 0;
      const key = on ? pCol[i] : 0, w = on ? 1.2 * (pW[i] || 1) : 1;
      let v = votes[cell]; if (!v) v = votes[cell] = new Map();
      const e = v.get(key); if (e) { e.w += w; if (on && pDep[i] > e.dep) { e.dep = pDep[i]; e.i = i; } } else v.set(key, { w, dep: on ? pDep[i] : -1e9, i });
    }
    const prim2 = new Int32Array(N2).fill(-1), dep2 = new Float32Array(N2), col2 = new Uint32Array(N2), glow2 = new Uint8Array(N2);
    for (let c = 0; c < N2; c++) {
      const v = votes[c]; if (!v) continue;
      let best = 0, bw = -1, be = null; for (const [k, e] of v) if (e.w > bw) { bw = e.w; best = k; be = e; }
      if (!best) continue;
      prim2[c] = pPrim[be.i]; dep2[c] = be.dep; col2[c] = best; glow2[c] = pGlow[be.i];
    }
    const partFn = (i) => { const n = prim2[i]; if (n < 0) return -1; if (n === 9999) return -2; const p = raw.prims[n]; return p.o.part ?? n; };
    const F = FH.outline(raw, look, W2, H2, prim2, dep2, col2, glow2, 2.2, partFn);
    F.ax = -cx0 + 1; F.ay = -cy0 + 1; F.k = K2 * (raw.sc || 1);
    return F;
  }

  function wire() {
    if (!root.document || FH._wired2d) return;
    FH._wired2d = true;
    const L2 = look2(); FH.LOOK2 = L2; FH.finish2 = finish2;
    FH.registerAll("2d", L2, finish2);
  }
  if (FH.ready) wire(); else (FH._later = FH._later || []).push(wire);
})(typeof window !== "undefined" ? window : globalThis);
