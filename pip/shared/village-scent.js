// Scent trails (creator PLAN §30.2, phase C51.2): a coarse grid of decaying scent per tag (food, a creature's own scent,
// Pip's), left by things as they move and by food in the open; an agent with a nose reads the cell it stands on and
// follows the gradient to the strongest neighbour. Pure and deterministic: no DOM, no clock of its own, no randomness.
//   const S = Village.Scent.create({ cell: 16, half: 20 })   (cell: px a side; half: seconds for a trail to halve)
//   S.emit(tag, x, y, amount = 1, area = "yard")            add scent at a point (capped at 4 a cell)
//   S.trail(tag, x, y, dt, rate = 1, area)                   a moving thing's trail: rate a second, for dt seconds
//   S.tick(dt)                                               every trail fades (half-life `half`); faint cells go
//   S.at(tag, x, y, area) → 0 … 4                            how strong it is right there
//   S.sniff(tags, x, y, area, o) → { tag, k, dx, dy } | null  the strongest of these tags within o.reach cells (2), and
//       the way to go (dx, dy: a unit step toward the strongest neighbouring cell; 0, 0 when it's strongest here)
//   S.cells(tag?, area?) → [{ tag, area, x, y, k }]           for the overlay (each cell's centre)
//   S.clear() · S.size()
// Areas keep floors and the yard apart (a floor's id, or "yard"). The perception runtime (shared/village-perceive.js) owns
// one and reads it; nothing in the game loads either yet (shared/load-manifest.json "unlisted": C52 brings them in).
(function (root) {
  "use strict";
  const MAX = 4, FAINT = 0.02;
  function create({ cell = 16, half = 20 } = {}) {
    const F = new Map();   // "tag|area" → Map("cx,cy" → k)
    const layer = (tag, area, make) => { const key = tag + "|" + area; let m = F.get(key); if (!m && make) { m = new Map(); F.set(key, m); } return m; };
    const cx = (x) => Math.floor(x / cell), cy = (y) => Math.floor(y / cell);
    function emit(tag, x, y, amount = 1, area = "yard") {
      if (!tag || !Number.isFinite(x) || !Number.isFinite(y) || !(amount > 0)) return;
      const m = layer(tag, area, true), k = cx(x) + "," + cy(y);
      m.set(k, Math.min(MAX, (m.get(k) ?? 0) + amount));
    }
    const trail = (tag, x, y, dt, rate = 1, area = "yard") => emit(tag, x, y, rate * dt, area);
    function tick(dt) {
      if (!(dt > 0)) return;
      const f = Math.pow(0.5, dt / half);
      for (const [key, m] of F) { for (const [k, v] of m) { const n = v * f; if (n < FAINT) m.delete(k); else m.set(k, n); } if (!m.size) F.delete(key); }
    }
    const at = (tag, x, y, area = "yard") => layer(tag, area, false)?.get(cx(x) + "," + cy(y)) ?? 0;
    function sniff(tags, x, y, area = "yard", o = {}) {
      const reach = o.reach ?? 2, X = cx(x), Y = cy(y); let best = null;
      for (const tag of tags ?? []) {
        const m = layer(tag, area, false); if (!m) continue;
        let top = 0, tx = 0, ty = 0;
        for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
          const v = m.get((X + i) + "," + (Y + j)) ?? 0;
          // (the strongest cell; on a tie the nearer one, then the first in reading order: deterministic)
          if (v > top + 1e-9 || (Math.abs(v - top) <= 1e-9 && v > 0 && Math.hypot(i, j) < Math.hypot(tx, ty))) { top = v; tx = i; ty = j; }
        }
        if (top > 0 && (!best || top > best.k)) { const d = Math.hypot(tx, ty) || 1; best = { tag, k: Math.round(top * 1000) / 1000, here: m.get(X + "," + Y) ?? 0, dx: tx ? tx / d : 0, dy: ty ? ty / d : 0, x: (X + tx + 0.5) * cell, y: (Y + ty + 0.5) * cell }; }
      }
      return best;
    }
    function cells(tag = null, area = null) {
      const out = [];
      for (const [key, m] of F) { const [t, a] = key.split("|"); if ((tag && t !== tag) || (area && a !== area)) continue; for (const [k, v] of m) { const [i, j] = k.split(",").map(Number); out.push({ tag: t, area: a, x: (i + 0.5) * cell, y: (j + 0.5) * cell, k: v }); } }
      return out;
    }
    const clear = () => F.clear(), size = () => { let n = 0; for (const m of F.values()) n += m.size; return n; };
    return { cell, half, emit, trail, tick, at, sniff, cells, clear, size };
  }
  const Scent = { create, MAX };
  root.Village = root.Village || {};
  root.Village.Scent = Scent;
  if (typeof module !== "undefined" && module.exports) module.exports = Scent;
})(typeof window !== "undefined" ? window : globalThis);
