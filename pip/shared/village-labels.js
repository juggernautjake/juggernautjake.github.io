// Pip's Homestead: words drawn on the stage keep clear of the speech bubbles (creator C39's small fix: a hit word or a
// state label over someone's head never covers what they're saying). The bubbles are the DOM's (shared/village-sky.js
// createUI: game.ui.rects(), in the stage's CSS pixels); the words are the renderers' (hit words, "+1 ARROW", "Critical!"
// in the world's particles), drawn on a canvas W × H. Each renderer calls frame() once a draw with its canvas size;
// then clear(item, x, y, w, h) gives the spot a word should be drawn at: where it wanted to be when that's clear, else
// the nearest clear spot beside, under or over the bubble, eased there (so nothing jumps), per word.
//   Village.Labels = { frame(game, W, H), rects(), clear(item, x, y, w, h) → { x, y }, place(x, y, w, h, rects) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Labels) return;
  const L = { rects: [], t: 0 };
  const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  // the bubbles in the canvas's pixels (padded by a pixel, so a word never touches one)
  function frame(game, W, H) {
    L.rects = [];
    try {
      const ov = game?.overlay, list = game?.ui?.rects?.() ?? []; if (!ov || !list.length) return L.rects;
      const kx = W / (ov.clientWidth || W), ky = H / (ov.clientHeight || H);
      for (const r of list) if (r.w > 0 && r.h > 0) L.rects.push({ x: r.x * kx - 1, y: r.y * ky - 1, w: r.w * kx + 2, h: r.h * ky + 2 });
    } catch { L.rects = []; }
    return L.rects;
  }
  // the nearest clear spot for a w × h box wanting its top-left at (x, y): as it is, else just beside, under or over
  // whatever covers it (and clear of the rest), the smallest move first
  function place(x, y, w, h, rects = L.rects) {
    const me = { x, y, w, h }, over = rects.filter((r) => hit(me, r)); if (!over.length) return { x, y };
    const cands = [];
    for (const b of over) cands.push({ x, y: b.y + b.h + 1 }, { x, y: b.y - h - 1 }, { x: b.x - w - 1, y }, { x: b.x + b.w + 1, y });
    cands.sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y));
    for (const c of cands) if (!rects.some((r) => hit({ ...c, w, h }, r))) return c;
    return cands[0];
  }
  // a word's spot, eased (its offset kept on the word itself)
  function clear(item, x, y, w, h) {
    if (!L.rects.length && !item?._lab) return { x, y };
    const p = place(x, y, w, h), ox = p.x - x, oy = p.y - y, o = item ? (item._lab ??= { x: ox, y: oy }) : { x: ox, y: oy };
    o.x += (ox - o.x) * 0.35; o.y += (oy - o.y) * 0.35; if (Math.abs(ox - o.x) < 0.5) o.x = ox; if (Math.abs(oy - o.y) < 0.5) o.y = oy;
    return { x: Math.round(x + o.x), y: Math.round(y + o.y) };
  }
  V.Labels = { frame, rects: () => L.rects, place, clear };
})(typeof window !== "undefined" ? window : globalThis);
