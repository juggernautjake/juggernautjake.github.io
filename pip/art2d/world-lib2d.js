// The world library (tools/furniture-library.md, Helper E) in the 2D style: the SAME definitions as the 3D style
// (art3d/world-lib3d.js, Village.WorldLib), painted in the 2D look: the outdoors through the 2D style's own painters (the
// cluster trees, the hand-placed fence and grass pixels, the 2D items' little sprites), anything new from the one drawing
// landed on the 0.6 grid with the 2D ink #2a1c24. Same names, states, rotations and anchors, so the T switch swaps them in
// place.
//   Village.Interior.get("2d", "yard_oak", "swayL") · get("2d", "item_bread", "ground") …
// It also gives the game's 2D renderer the new items' little ground sprites (Village.Small2D, the { rows, pal } format
// render2d outlines in its own ink) — made from the very same 2D drawing.
// Needs art3d/world-lib3d.js; either load order works.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  function wire() {
    const WL = V.WorldLib; if (!WL?.registerStyle || !root.document) return;
    WL.registerStyle("2d");
    // ---- the new items on the ground in the 2D style: { rows, pal } from the 2D drawing, without its outer ink (render2d
    // puts its own round it), made when render2d first asks (a getter, cached)
    V.Small2D = V.Small2D || {};
    const INK = 0xff241c2a >>> 0;   // #2a1c24 as the canvas reads it (ABGR)
    const CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&*+-/:;<=>?@^_~";
    function rowsOf(kind) {
      const s = WL.newItem(kind)?.paint("ground", "2d"); if (!s?.c) return null;
      const c = s.c, W = c.width, H = c.height, d = new Uint32Array(c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data.buffer);
      const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]);
      // the outer ink: ink pixels that touch the transparent outside (or the edge)
      const outer = (x, y) => at(x, y) === INK && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !(at(x + a, y + b) >>> 24));
      const pal = {}, idx = new Map(), rows = [];
      let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = at(x, y); if (!(v >>> 24) || outer(x, y)) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 < 0) return null;
      for (let y = y0; y <= y1; y++) {
        let r = "";
        for (let x = x0; x <= x1; x++) {
          const v = at(x, y); if (!(v >>> 24) || outer(x, y)) { r += "."; continue; }
          let ch = idx.get(v);
          if (!ch) { ch = CH[idx.size % CH.length]; idx.set(v, ch); pal[ch] = "#" + [v & 255, (v >>> 8) & 255, (v >>> 16) & 255].map((n) => n.toString(16).padStart(2, "0")).join(""); }
          r += ch;
        }
        rows.push(r);
      }
      return { rows, pal };
    }
    for (const kind of WL.NEW ?? []) {
      if (Object.getOwnPropertyDescriptor(V.Small2D, kind)) continue;
      let v = null;
      Object.defineProperty(V.Small2D, kind, { configurable: true, enumerable: true, get: () => (v ??= rowsOf(kind)), set: () => {} });
    }
  }
  if (V.WorldLib?.registerStyle) wire();
  else { const W = V.WorldLib = V.WorldLib || {}; (W._later = W._later || []).push(wire); }
})(typeof window !== "undefined" ? window : globalThis);
