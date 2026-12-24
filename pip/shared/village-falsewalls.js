// FALSE WALLS (2026-10-06, the owner: "sections of false wall, so that it appears as a wall, but really it isn't and the
// character can just walk through it"). A wall in the building data (buildings/*.json, the map editor's wall inspector)
// carries falseSpans: [{ id, u0, u1 (px along the wall from its a end), who: "all" | "pip" | "npc", pass: "silent" |
// "shimmer" | "reveal", hint: "none" | "board" | "dust" }]. The span DRAWS exactly as the wall round it (nothing changes in
// the art), blocks sight as a wall does (occlusion untouched), but it has no collision for the walkers it lets through:
//   who "all": no obstacle at all (Pip and the family walk and path through it)
//   who "pip": an obstacle the family's routes go round; Pip's own safety net is told to ignore it (navAllow)
//   who "npc": an obstacle Pip bumps into; the family's routes may go through it (their navAllow)
//   pass "shimmer": a faint ripple in the wall while someone's in it; "reveal": once Pip has found it, it fades to
//   see-through and stays so (saved: localStorage "pip-village-falsewalls", a list of "<building>/<floor>/<span>")
//   hint "board": one board of it a shade off; "dust": a draught of dust motes drifting out of it at the floor
// Hooks (small, in the house): village-house.js buildNav (FalseWalls.cut splits a wall's nav rect), collide / the
// followers' walks (FalseWalls.allow → navAllow), tickDoors (FalseWalls.tick), village-house-draw.js (FalseWalls.alpha /
// pieces for the runs of a wall, FalseWalls.ents for the hints). Floors without false walls cost nothing.
//   Village.FalseWalls = { spans(F), cut(F, seg, r, i), allow(F, who), tick(house, FLOORS, game), alpha(F, seg, a0, a1, t),
//     pieces(F, seg, t), ents(F, seg, WZ, style, k, o, sx, sy, game, g), reveal(key), revealed(), reset(), KEY }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-falsewalls";
  const ls = { get() { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private */ } } };
  let REV = null;   // (the revealed keys, read once)
  const revSet = () => (REV ??= new Set(ls.get()));
  const CACHE = new WeakMap();   // F._src (the source floor) → its spans

  // the spans of a compiled floor (from its source floor: F._src, set by village-building-run.js), in floor px
  function spans(F) {
    const f = F?._src; if (!f || !f.walls) return [];
    let c = CACHE.get(f); if (c && c.n === f.walls.length) return c.list;
    const list = [], bid = V.BuildingRun?.doc?.id ?? "building";
    for (const w of f.walls) {
      if (!Array.isArray(w.falseSpans) || !w.falseSpans.length) continue;
      const ax = w.a[0] === w.b[0] ? "ns" : w.a[1] === w.b[1] ? "ew" : "diag"; if (ax === "diag") continue;
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, at = (u) => [w.a[0] + (w.b[0] - w.a[0]) * u / L, w.a[1] + (w.b[1] - w.a[1]) * u / L], t = (w.t ?? 6) / 2 + 1;
      w.falseSpans.forEach((s, i) => {
        const u0 = Math.max(0, Math.min(L, Math.min(s.u0 ?? 0, s.u1 ?? L))), u1 = Math.max(0, Math.min(L, Math.max(s.u0 ?? 0, s.u1 ?? L))); if (u1 - u0 < 1) return;
        const p = at(u0), q = at(u1), id = s.id ?? w.id + "_f" + i;
        list.push({ id, key: bid + "/" + f.id + "/" + id, wall: w.id, axis: ax, line: ax === "ns" ? p[0] : p[1], a0: ax === "ns" ? Math.min(p[1], q[1]) : Math.min(p[0], q[0]), a1: ax === "ns" ? Math.max(p[1], q[1]) : Math.max(p[0], q[0]),
          t, who: ["pip", "npc"].includes(s.who) ? s.who : "all", pass: ["shimmer", "reveal"].includes(s.pass) ? s.pass : "silent", hint: ["board", "dust"].includes(s.hint) ? s.hint : "none", nav: "fw:" + id, flash: -1e9 });
      });
    }
    c = { n: f.walls.length, list, allow: { pip: list.filter((s) => s.who === "pip").map((s) => s.nav), npc: list.filter((s) => s.who === "npc").map((s) => s.nav) } };
    CACHE.set(f, c); return list;
  }
  const on = (s, seg) => (s.axis === "ns" ? seg.kind === "v" && Math.abs(seg.x0 - s.line) < 0.6 : seg.kind !== "v" && Math.abs(seg.y0 - s.line) < 0.6);
  const range = (seg) => (seg.kind === "v" ? [Math.min(seg.y0, seg.y1), Math.max(seg.y0, seg.y1)] : [Math.min(seg.x0, seg.x1), Math.max(seg.x0, seg.x1)]);
  // a wall segment's nav rect r = [x0, y0, x1, y1] split round its false spans: [{ id, r }] (the span itself kept only when
  // someone is still blocked by it), or null when the segment has none
  function cut(F, seg, r, i) {
    const S = spans(F).filter((s) => on(s, seg)); if (!S.length) return null;
    const v = seg.kind === "v", lo = v ? r[1] : r[0], hi = v ? r[3] : r[2], out = [];
    const piece = (a, b) => (v ? [r[0], a, r[2], b] : [a, r[1], b, r[3]]);
    let u = lo; let j = 0;
    for (const s of S.slice().sort((p, q) => p.a0 - q.a0)) {
      const a = Math.max(lo, s.a0), b = Math.min(hi, s.a1); if (b <= a) continue;
      if (a > u) out.push({ id: "wall" + i + "_" + j++, r: piece(u, a) });
      if (s.who !== "all") out.push({ id: s.nav, r: piece(a, b) });
      u = Math.max(u, b);
    }
    if (u < hi) out.push({ id: "wall" + i + "_" + j++, r: piece(u, hi) });
    return out;
  }
  // the false-wall nav ids a walker may pass on that floor ("pip" or "npc"), or null
  function allow(F, who) { if (!F?._src) return null; spans(F); const c = CACHE.get(F._src); const a = c?.allow?.[who]; return a && a.length ? a : null; }
  // who's in a span now (Pip, the family): shimmer, and Pip finding a "reveal" one
  function inside(s, x, y) { return s.axis === "ns" ? Math.abs(x - s.line) < s.t && y > s.a0 && y < s.a1 : Math.abs(y - s.line) < s.t && x > s.a0 && x < s.a1; }
  function tick(house, FLOORS, game) {
    const t = game?.t ?? 0;
    for (const F of FLOORS ?? []) {
      const S = spans(F); if (!S.length) continue;
      const walkers = [];
      if (house.inside && house.floor === F.id) { const q = house.pipIn(); walkers.push({ pip: true, x: q.x, y: q.y }); }
      for (const fo of Object.values(house.followers ?? {})) if (fo && fo.floor === F.id && !fo.hide) walkers.push({ pip: false, x: fo.x, y: fo.y });
      for (const s of S) for (const w of walkers) {
        if (!inside(s, w.x, w.y)) continue;
        if ((w.pip ? s.who !== "npc" : s.who !== "pip")) s.flash = t;
        if (w.pip && s.pass === "reveal" && !revSet().has(s.key)) reveal(s.key);
      }
    }
  }
  function reveal(key) { const R = revSet(); if (R.has(key)) return false; R.add(key); ls.set([...R].slice(-500)); return true; }
  // the opacity of a run [a0, a1] of a wall segment (1: as drawn; a revealed span 0.3; a shimmer ripples while passed)
  function alphaOf(s, t) {
    if (s.pass === "reveal" && revSet().has(s.key)) return 0.3;
    if (s.pass === "shimmer" && t - s.flash < 0.9) return 0.72 + 0.2 * Math.cos((t - s.flash) * 18);
    return 1;
  }
  function alpha(F, seg, a0, a1, t) { let m = 1; for (const s of spans(F)) if (on(s, seg) && a1 > s.a0 && a0 < s.a1) m = Math.min(m, alphaOf(s, t)); return m; }
  // a knee wall drawn in pieces: [[a0, a1, alpha]] along x, or null when nothing on it fades
  function pieces(F, seg, t) {
    const S = spans(F).filter((s) => on(s, seg) && alphaOf(s, t) < 1); if (!S.length) return null;
    const [lo, hi] = range(seg), cuts = new Set([lo, hi]);
    for (const s of S) { cuts.add(Math.max(lo, Math.min(hi, s.a0))); cuts.add(Math.max(lo, Math.min(hi, s.a1))); }
    const xs = [...cuts].sort((p, q) => p - q), out = [];
    for (let i = 0; i < xs.length - 1; i++) if (xs[i + 1] - xs[i] > 0.01) { const m = (xs[i] + xs[i + 1]) / 2; let a = 1; for (const s of S) if (m > s.a0 && m < s.a1) a = Math.min(a, alphaOf(s, t)); out.push([xs[i], xs[i + 1], a]); }
    return out;
  }
  // the hints (subtle, both styles): one board a shade off on the wall's cut top / face; dust motes drifting out at the floor
  function ents(F, seg, WZ, style, k, o, sx, sy, game, g) {
    const out = [], t = game?.t ?? 0;
    for (const s of spans(F)) {
      if (!on(s, seg) || s.hint === "none") continue;
      const v = s.axis === "ns", mid = (s.a0 + s.a1) / 2;
      if (s.hint === "board") out.push({ y: (v ? s.a1 : s.line + 3) - 0.35, d: () => {
        g.fillStyle = style === "2d" ? "rgba(255,236,196,0.22)" : "rgba(255,232,190,0.18)";
        if (v) { const X = Math.round(sx(o.x + s.line)), Y0 = Math.round(sy(o.y + s.a0) - WZ * k), Y1 = Math.round(sy(o.y + s.a1) - WZ * k); g.fillRect(X, Y0, 1, Math.max(1, Y1 - Y0)); }
        else { const X0 = Math.round(sx(o.x + s.a0)), X1 = Math.round(sx(o.x + s.a1)), Yf = Math.round(sy(o.y + s.line + 3)); for (let X = X0 + 3; X < X1 - 1; X += Math.max(4, Math.round(9 * k))) g.fillRect(X, Yf - Math.round(14 * k), 1, Math.round(12 * k)); }
      } });
      else if (s.hint === "dust") out.push({ y: (v ? mid : s.line) + 3, d: () => {
        g.fillStyle = style === "2d" ? "rgba(255,246,220,0.55)" : "rgba(255,248,226,0.5)";
        for (let i = 0; i < 5; i++) {
          const ph = (t * 0.35 + i * 0.37) % 1, wob = Math.sin(t * 2 + i * 1.9) * 2;
          const x = v ? s.line + (i % 2 ? 1 : -1) * (2 + ph * 9) : s.a0 + ((i + 0.5) / 5) * (s.a1 - s.a0) + wob, y = v ? s.a0 + ((i + 0.5) / 5) * (s.a1 - s.a0) + wob : s.line + 3 + ph * 8, z = 2 + ph * 10 + (i % 3);
          if (ph > 0.85) continue;
          g.fillRect(Math.round(sx(o.x + x)), Math.round(sy(o.y + y) - z * k), 1, 1);
        }
      } });
    }
    return out;
  }
  V.FalseWalls = { spans, cut, allow, tick, alpha, pieces, ents, reveal, revealed: () => [...revSet()], reset() { REV = new Set(); ls.set([]); }, KEY };
})(typeof window !== "undefined" ? window : globalThis);
