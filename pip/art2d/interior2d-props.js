// The farm cottage's furniture and props, inside, in the 2D (old prototype) style: the SAME painters as the 3D style
// (art3d/interior3d-props.js, Village.InteriorProps.SPRITES), run with the 2D style's palette, mapped ×K (0.6) onto the 2D
// grid and outlined in the 2D ink (#2a1c24), as art2d/env-art.js's spr3() does for the yard's props. So both styles put every
// board, book and yarn ball in the same place. Yarn balls are stamped with Village.YarnBall's own "small" ball.
//
// The shrink keeps the picture's details: each 2D cell takes the colour that covers most of it, with detail pixels (the
// painters' K.d / K.dline: flames, knobs, eyes, keyholes) weighted up so they survive.
//
//   Village.Interior.get("2d", name, state) → { c, ax, ay, w, h, solid (world px, as 3D), states, interact, mount, z, room, k }
// Needs art3d/interior3d-props.js too (either order: whichever loads second wires the 2D sprites).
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

  const IP = V.InteriorProps = V.InteriorProps || {};
  const OUT2 = "#2a1c24", K2 = 0.6;
  const fk = (v) => Math.floor(v * K2 + 1e-6);

  // the 2D palette: the 3D ramps, with the 2D style's own woods, reds and inks where it has them (env-art WD, the old
  // armchair through the window), a touch flatter
  function palette2() {
    const M3 = IP.M3 || {};
    return Object.assign({}, M3, {
      oak: ["#c08a56", "#a87442", "#8a5a32", "#5e3d22"],
      walnut: ["#a06a42", "#7e4c2c", "#5e3a20", "#43291a"],
      plank: ["#d8ae7c", "#b88a58", "#93683e", "#5e3f24"],
      red: ["#c86a6a", "#a84a4a", "#8a3a3a", "#6a2a2a"],
      check: ["#e86a6a", "#c25a5a", "#9a3a3a", "#6a2a2a"],
      out: OUT2,
    });
  }

  // a logical canvas at 3D resolution (colour + priority per pixel), shrunk to the 2D grid at the end
  function canvasL(w, h) {
    const col = new Array(w * h).fill(null), pri = new Float32Array(w * h), stamps = [];
    const P = { w, h, pr: 1, col, pri, stamps,
      set(x, y, c) { x |= 0; y |= 0; if (c && x >= 0 && y >= 0 && x < w && y < h) { const i = y * w + x; col[i] = c; pri[i] = P.pr; } },
      yarn(x, y, kind) { stamps.push([x, y, kind]); } };
    return P;
  }
  function shrink(P) {
    const W2 = fk(P.w) + 3, H2 = fk(P.h) + 3, votes = new Array(W2 * H2);
    for (let y = 0; y < P.h; y++) for (let x = 0; x < P.w; x++) {
      const i = y * P.w + x, cell = (fk(y) + 1) * W2 + fk(x) + 1, c = P.col[i] ?? "", wgt = c ? 1.2 * P.pri[i] : 1;
      const v = votes[cell] || (votes[cell] = new Map()); v.set(c, (v.get(c) ?? 0) + wgt);
    }
    const c = root.document.createElement("canvas"); c.width = W2; c.height = H2;
    const g = c.getContext("2d");
    const on = new Uint8Array(W2 * H2);
    for (let i = 0; i < votes.length; i++) {
      const v = votes[i]; if (!v) continue;
      let best = "", bw = -1; for (const [k, w] of v) if (w > bw) { bw = w; best = k; }
      if (best) { g.fillStyle = best; g.fillRect(i % W2, (i / W2) | 0, 1, 1); on[i] = 1; }
    }
    // the yarn balls: Village.YarnBall's small ball, ringed in the ink so heaped balls read one by one
    for (const [x, y, kind] of P.stamps) {
      const G = V.YarnBall?.grid ? V.YarnBall.grid(kind, "small") : null; if (!G) continue;
      const X = fk(x) + 1, Y = fk(y) + 1, has = (i, j) => G.rows[j]?.[i] && G.rows[j][i] !== ".";
      g.fillStyle = OUT2;
      for (let j = -1; j <= G.rows.length; j++) for (let i = -1; i <= G.rows[0].length; i++) if (!has(i, j) && (has(i - 1, j) || has(i + 1, j) || has(i, j - 1) || has(i, j + 1))) { const xx = X + i, yy = Y + j; if (xx >= 0 && yy >= 0 && xx < W2 && yy < H2) { g.fillRect(xx, yy, 1, 1); on[yy * W2 + xx] = 1; } }
      G.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== "." && G.pal[ch]) { const xx = X + i, yy = Y + j; if (xx < W2 && yy < H2) { g.fillStyle = G.pal[ch]; g.fillRect(xx, yy, 1, 1); on[yy * W2 + xx] = 1; } } }));
    }
    // the 2D ink round everything opaque
    g.fillStyle = OUT2;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = y * W2 + x; if (on[i]) continue; if ((x > 0 && on[i - 1]) || (x < W2 - 1 && on[i + 1]) || (y > 0 && on[i - W2]) || (y < H2 - 1 && on[i + W2])) g.fillRect(x, y, 1, 1); }
    return c;
  }
  let M2 = null;
  function paint2(name, state, ramps) {
    const S = IP.SPRITES, s = S?.[name]; if (!s) return null;
    M2 = M2 || palette2();
    const M = ramps && Object.keys(ramps).length ? Object.assign({}, M2, ramps) : M2;
    const st = state ?? s.states[0], P = canvasL(s.w, s.h), K = IP.kit(P, M);
    s.paint(P, M, st, K);
    const c = shrink(P);
    return { c, ax: fk(s.ax) + 1, ay: fk(s.ay) + 1, w: c.width, h: c.height, k: K2 };
  }
  IP.paint2 = paint2;
  IP.palette2 = () => (M2 = M2 || palette2());   // (the W1 models read the 2D palette: art3d/remodel3d.js)
  IP.wire2d = function () {
    if (!IP.SPRITES || !root.document || IP._wired2d) return;
    IP._wired2d = true;
    for (const name of Object.keys(IP.SPRITES)) I.register("2d", name, (state, sty, rot, po) => paint2(name, state, po && po.ramps), IP.metaV2 ? IP.metaV2(name) : IP.metaOf(name));
  };
  if (IP.SPRITES) IP.wire2d();
})(typeof window !== "undefined" ? window : globalThis);
