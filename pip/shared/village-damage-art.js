// Pip's Homestead: the auto damage looks (creator PLAN §24.3.5 step 4, phase C36). A breakable piece with no broken art of
// its own (no own broken states, no Village.Broken link, no structure twin) still shows its damage: painted over the
// piece's own sprite at paint time, the same way in either style, cached per source sprite and look (never per frame):
//   scuffed   a few darker scuffs and specks on the art (the wear library's marks, small)
//   chipped   a few edge pixels knocked out of the outline, the new edge re-inked (the chip of a counted-too-soft hit)
//   cracked   a seeded crack from the top following the silhouette down: dark inner lines, lit edges from the upper left
//   slumped   "broken" without a broken piece: the art tilted a few degrees on its foot, cracked, a little sunk
// plus the one-frame white flash of a counted hit (the piece's silhouette in white, cached per sprite).
//   Village.DamageArt = { look(canvas, stage, seed, style) → canvas, flash(canvas) → canvas, stats(), clear() }
// Reads pixels once when a look is first made (getImageData on the piece's own small canvas), never while drawing.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.DamageArt) return;
  const mk = (w, h) => { const c = root.document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  // (a small seeded random: the same piece cracks the same way every time it's drawn, in both styles)
  const rng = (seed) => { let s = (Math.abs(seed | 0) % 2147483646) + 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  const LRU = root.Pip?.LRU ? new root.Pip.LRU("damage.looks", 96) : new Map();
  const FLASH = new WeakMap();
  let made = 0;
  const ids = new WeakMap(); let nextId = 1;
  const idOf = (c) => { let i = ids.get(c); if (!i) { i = nextId++; ids.set(c, i); } return i; };

  function crackPath(A, W, H, r, n, from) {
    // a crack: from a point on the top of the opaque area down and across, wandering, a branch or two
    const out = [];
    for (let k = 0; k < n; k++) {
      let x = Math.floor(W * (0.25 + r() * 0.5)), y = 0;
      while (y < H && A[y * W + x] < 128) y++;
      if (y >= H) continue;
      const len = Math.floor(H * (0.45 + r() * 0.4)); let dx = r() < 0.5 ? -1 : 1;
      for (let i = 0; i < len && y < H; i++) {
        if (x < 0 || x >= W || A[y * W + x] < 128) break;
        out.push([x, y]);
        if (r() < 0.38) { x += dx; if (r() < 0.2) dx = -dx; } else y++;
        if (r() < 0.06 && k < n + 2) { const bx = x, by = y; for (let j = 0, ex = -dx; j < 5; j++) { const px = bx + ex * j, py = by + j; if (px >= 0 && px < W && py < H && A[py * W + px] >= 128) out.push([px, py]); } }
      }
    }
    return out;
  }
  function paint(src, stage, seed, style) {
    const W = src.width, H = src.height;
    if (!W || !H) return src;
    const r = rng(seed * 31 + (stage.length * 7) + (style === "2d" ? 3 : 0));
    let base = src;
    if (stage === "slumped") {
      // tilted on its foot (the bottom middle), sunk a pixel or two
      const ang = (r() < 0.5 ? -1 : 1) * (0.07 + r() * 0.06), pad = Math.ceil(H * 0.12);
      base = mk(W + pad * 2, H);
      const g = base.getContext("2d"); g.imageSmoothingEnabled = false;
      g.translate(pad + W / 2, H); g.rotate(ang); g.translate(-W / 2, -H + Math.round(H * 0.04)); g.drawImage(src, 0, 0);
      base._pad = pad;
    }
    const BW = base.width, BH = base.height, c = mk(BW, BH), g = c.getContext("2d");
    g.imageSmoothingEnabled = false; g.drawImage(base, 0, 0);
    if (base._pad) c._pad = base._pad;
    let img; try { img = g.getImageData(0, 0, BW, BH); } catch { return c; }
    const D = img.data, A = new Uint8Array(BW * BH);
    for (let i = 0; i < BW * BH; i++) A[i] = D[i * 4 + 3];
    const shade = (x, y, k) => { if (x < 0 || y < 0 || x >= BW || y >= BH) return; const i = (y * BW + x) * 4; if (D[i + 3] < 128) return; D[i] = Math.round(D[i] * k); D[i + 1] = Math.round(D[i + 1] * k); D[i + 2] = Math.round(D[i + 2] * k * 1.04); };
    const lift = (x, y, k) => { if (x < 0 || y < 0 || x >= BW || y >= BH) return; const i = (y * BW + x) * 4; if (D[i + 3] < 128) return; D[i] = Math.min(255, Math.round(D[i] + (255 - D[i]) * k)); D[i + 1] = Math.min(255, Math.round(D[i + 1] + (255 - D[i + 1]) * k)); D[i + 2] = Math.min(255, Math.round(D[i + 2] + (255 - D[i + 2]) * k)); };
    const area = BW * BH, opaque = A.reduce((s, a) => s + (a >= 128 ? 1 : 0), 0);
    if (stage === "scuffed" || stage === "chipped" || stage === "cracked" || stage === "slumped") {
      // scuffs: a few short dark marks and specks
      const n = Math.max(2, Math.round(opaque / 90));
      for (let i = 0; i < n; i++) {
        const x = Math.floor(r() * BW), y = Math.floor(r() * BH); if (A[y * BW + x] < 128) continue;
        const len = 1 + Math.floor(r() * 3), dx = r() < 0.5 ? 1 : 0;
        for (let j = 0; j < len; j++) shade(x + j * dx, y + j * (1 - dx), 0.72);
      }
    }
    if (stage === "chipped" || stage === "cracked" || stage === "slumped") {
      // chips: edge pixels knocked out, the pixel inside them re-inked
      const edge = [];
      for (let y = 1; y < BH - 1; y++) for (let x = 1; x < BW - 1; x++) { const i = y * BW + x; if (A[i] >= 128 && (A[i - 1] < 128 || A[i + 1] < 128 || A[i - BW] < 128)) edge.push([x, y]); }
      const n = Math.min(edge.length, Math.max(1, Math.round(edge.length / 40)) + (stage === "chipped" ? 1 : 2));
      for (let k = 0; k < n; k++) {
        const [x, y] = edge[Math.floor(r() * edge.length)]; const i = (y * BW + x) * 4;
        D[i + 3] = 0; A[y * BW + x] = 0;
        for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1]]) shade(x + ax, y + ay, 0.55);
      }
    }
    if (stage === "cracked" || stage === "slumped") {
      const P = crackPath(A, BW, BH, r, opaque > area * 0.3 ? 2 : 1, 0);
      for (const [x, y] of P) { shade(x, y, 0.32); lift(x - 1, y - 1, 0.28); }
    }
    g.putImageData(img, 0, 0);
    made++;
    return c;
  }
  function look(src, stage, seed = 1, style = "3d") {
    if (!src || !stage || stage === "intact") return src;
    const key = idOf(src) + "|" + stage + "|" + seed + "|" + style;
    let c = LRU.get(key);
    if (!c) { c = paint(src, stage, seed, style); if (LRU.set) LRU.set(key, c); }
    return c;
  }
  // the counted hit's flash: the piece's silhouette in white
  function flash(src) {
    if (!src) return src;
    let c = FLASH.get(src);
    if (!c) { c = mk(src.width, src.height); const g = c.getContext("2d"); g.drawImage(src, 0, 0); g.globalCompositeOperation = "source-atop"; g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height); FLASH.set(src, c); }
    return c;
  }
  V.DamageArt = { look, flash, padOf: (c) => c?._pad ?? 0, stats: () => ({ made, cached: LRU.size }), clear: () => LRU.clear?.() };
})(typeof window !== "undefined" ? window : globalThis);
