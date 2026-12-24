// Pip's homestead: water on the farm (creator C65.2). Ponds and creeks drawn in the map editor's Yard room (the map's
// "water" list: a pond is an outline, a creek a line with a width) and footbridges over them (objects of kind
// "footbridge"). Everything here works in world px at scale 1 from L.land (set by shared/village-terrain.js when the map
// is applied), and is fixed by a hash or a seed (never Math.random), so both styles and every repaint agree.
//   Village.Water.field(land)            → { x0, y0, W, H, d: Float32Array, id: Uint8Array } the signed distance to the
//                                          water's edge (+ inside, − outside, clamped to ±10) and whose water it is (1-based)
//   Village.Water.at(land, x, y)         → { body, depth: "edge" | "paddle" | "wade" | "deep", d } | null (scale-1 x, y)
//   Village.Water.onBridge(land, x, y)   → the footbridge under (x, y) | null
//   Village.Water.blocked(land, x, y)    → true where nobody walks (water, not a bridge)
//   Village.Water.paint(g, L, land)      → the water, its banks and the bridges into a renderer's ground canvas
//   Village.Water.ripples(land)          → the ripple sites (seeded, ≤ 48) · drawFx(c, sx, sy, k, t, land, season)
//   Village.Water.bite(body, ctx, rnd)   → { fish, label, bait } | null: a roll on the water's fish table (C69.5 reads it)
//   Village.Water.smooth(body) · DEFAULT_FISH · DEPTHS · KINDS
// Depth bands (from the edge in): edge (0–1.5 px: the wet rim), paddle (to 4), wade (to 8), deep (swim, later). Nobody
// walks into water yet: paddling and wading wait for their animations (C69 / A2). Reflections are off by default (the
// budget): "reflect": true bakes a pale sky sheen under the far bank, no live reflections.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const R = 10, fl = Math.floor, sin = Math.sin;
  const KINDS = { pond: "A pond", creek: "A creek" };
  const DEPTHS = [["edge", 1.5], ["paddle", 4], ["wade", 8], ["deep", Infinity]];
  // the fish tables (late-1800s prairie waters; family-friendly: a bite is caught and let go or taken home, C69)
  const DEFAULT_FISH = {
    pond: [
      { fish: "sunfish", label: "A sunfish", bait: ["worm", "cricket"], time: ["morning", "day", "evening"], w: 5 },
      { fish: "perch", label: "A yellow perch", bait: ["worm"], season: ["spring", "autumn"], w: 3 },
      { fish: "bullhead", label: "A bullhead catfish", bait: ["worm", "doughball"], time: ["evening", "night", "dusk"], w: 3 },
      { fish: "boot", label: "An old boot", bait: [], w: 0.4 },
    ],
    creek: [
      { fish: "chub", label: "A creek chub", bait: ["worm", "cricket"], w: 5 },
      { fish: "sunfish", label: "A sunfish", bait: ["worm"], season: ["spring", "summer"], w: 2 },
      { fish: "crawdad", label: "A crawdad", bait: ["bacon", "worm"], time: ["day", "evening"], w: 2 },
      { fish: "catfish", label: "A channel catfish", bait: ["doughball", "worm"], weather: ["rain", "cloudy"], w: 1.5 },
    ],
  };
  const isObj = (o) => o != null && typeof o === "object" && !Array.isArray(o), num = Number.isFinite;
  const h2 = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - fl(v); };

  // a body's outline, smoothed (Chaikin, two passes): clicked corners become a natural shore
  function smooth(b) {
    let P = (b?.points ?? []).filter((p) => num(p?.x) && num(p?.y)).map((p) => [p.x, p.y]);
    const closed = b?.kind !== "creek";
    if (P.length < (closed ? 3 : 2)) return P;
    for (let it = 0; it < 2; it++) {
      const out = [], n = P.length;
      if (!closed) out.push(P[0]);
      for (let i = 0; i < (closed ? n : n - 1); i++) { const a = P[i], c = P[(i + 1) % n]; out.push([a[0] * 0.75 + c[0] * 0.25, a[1] * 0.75 + c[1] * 0.25], [a[0] * 0.25 + c[0] * 0.75, a[1] * 0.25 + c[1] * 0.75]); }
      if (!closed) out.push(P[n - 1]);
      P = out;
    }
    return P;
  }
  const bridgeRect = (o) => { const len = num(o.len) ? o.len : 40, w = num(o.w) ? o.w : 14; return o.dir === "ew" ? { x0: o.x - len / 2, x1: o.x + len / 2, y0: o.y - w / 2, y1: o.y + w / 2 } : { x0: o.x - w / 2, x1: o.x + w / 2, y0: o.y - len / 2, y1: o.y + len / 2 }; };

  // ---------------------------------------------------------------------------------------------- the field
  const CACHE = new Map(), BY = new WeakMap();
  function field(land) {
    const W0 = land?.water ?? []; if (!W0.length || !land.bounds) return null;
    const own = BY.get(land); if (own) return own;
    const key = JSON.stringify([W0, land.bounds]);
    const hit = CACHE.get(key); if (hit) { BY.set(land, hit); return hit; }
    const B = land.bounds, x0 = fl(B.x0), y0 = fl(B.y0), W = Math.ceil(B.x1) - x0 + 1, H = Math.ceil(B.y1) - y0 + 1;
    const d = new Float32Array(W * H).fill(-R), id = new Uint8Array(W * H);
    W0.forEach((b, bi) => {
      const P = smooth(b); if (P.length < 2) return;
      const put = (X, Y, v) => { if (X < 0 || Y < 0 || X >= W || Y >= H) return; const k = Y * W + X; if (v > d[k]) { d[k] = v; id[k] = bi + 1; } };
      if (b.kind === "creek") {
        const hw0 = Math.max(3, (num(b.width) ? b.width : 18) / 2); let run = 0;
        for (let i = 0; i < P.length - 1; i++) {
          const [ax, ay] = P[i], [bx, by] = P[i + 1], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey || 1, seg = Math.sqrt(L2), pad = hw0 * 1.2 + R;
          for (let Y = fl(Math.min(ay, by) - pad); Y <= Math.max(ay, by) + pad; Y++) for (let X = fl(Math.min(ax, bx) - pad); X <= Math.max(ax, bx) + pad; X++) {
            const px = X + 0.5, py = Y + 0.5, t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / L2)), dist = Math.hypot(px - ax - ex * t, py - ay - ey * t);
            const s = run + t * seg, hw = hw0 * (1 + 0.14 * sin(s * 0.07 + bi) + 0.06 * sin(s * 0.23));
            put(X - x0, Y - y0, Math.max(-R, Math.min(R, hw - dist)));
          }
          run += seg;
        }
      } else {
        if (P.length < 3) return;
        const ys = P.map((p) => p[1]), xs = P.map((p) => p[0]), n = P.length;
        const inside = new Set();
        for (let Y = fl(Math.min(...ys)); Y <= Math.max(...ys); Y++) {
          const py = Y + 0.5, xc = [];
          for (let i = 0; i < n; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % n]; if ((ay <= py) !== (by <= py)) xc.push(ax + (py - ay) / (by - ay) * (bx - ax)); }
          xc.sort((a, b2) => a - b2);
          for (let j = 0; j + 1 < xc.length; j += 2) for (let X = Math.ceil(xc[j] - 0.5); X + 0.5 <= xc[j + 1]; X++) { inside.add(Y * 65536 + X); put(X - x0, Y - y0, R); }
        }
        for (let i = 0; i < n; i++) {
          const [ax, ay] = P[i], [bx, by] = P[(i + 1) % n], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey || 1;
          for (let Y = fl(Math.min(ay, by) - R); Y <= Math.max(ay, by) + R; Y++) for (let X = fl(Math.min(ax, bx) - R); X <= Math.max(ax, bx) + R; X++) {
            const k = (Y - y0) * W + (X - x0); if (X - x0 < 0 || Y - y0 < 0 || X - x0 >= W || Y - y0 >= H) continue;
            const px = X + 0.5, py = Y + 0.5, t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / L2)), dist = Math.min(R, Math.hypot(px - ax - ex * t, py - ay - ey * t));
            const inn = inside.has(Y * 65536 + X), v = inn ? dist : -dist;
            // (inside: the nearest edge wins, so take the smallest positive; outside: the largest negative)
            if (id[k] === bi + 1 && inn) { if (v < d[k]) d[k] = v; } else if (v > d[k]) { d[k] = v; id[k] = bi + 1; }
          }
        }
      }
    });
    const F = { x0, y0, W, H, d, id };
    CACHE.set(key, F); if (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value);
    BY.set(land, F);
    return F;
  }
  const sample = (F, x, y) => { const X = fl(x) - F.x0, Y = fl(y) - F.y0; if (X < 0 || Y < 0 || X >= F.W || Y >= F.H) return null; const k = Y * F.W + X; return { v: F.d[k], i: F.id[k] }; };
  function onBridge(land, x, y) { for (const o of land?.bridges ?? []) { const r = bridgeRect(o); if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return o; } return null; }
  function at(land, x, y) {
    const F = field(land); if (!F) return null;
    const q = sample(F, x, y); if (!q || q.v <= 0 || !q.i) return null;
    const depth = DEPTHS.find(([, m]) => q.v < m)[0];
    return { body: land.water[q.i - 1], depth, d: q.v };
  }
  const blocked = (land, x, y) => { const F = field(land); if (!F) return false; const q = sample(F, x, y); return !!q && q.v > 1.5 && !onBridge(land, x, y); };

  // ---------------------------------------------------------------------------------------------- painting
  // the ground canvas (canvas px = layout − bounds origin; k = L.s). Bank, rim, shallows, the deep; ice in winter (a
  // creek keeps flowing in its middle); a sky sheen under the far bank if the water reflects; then the footbridges
  const COL = { bank: ["#8a7a52", "#7a6a48", "#9a8a5e"], rim: "#cfeef2", shallow: ["#7cc4d4", "#86ccd8"], mid: ["#55a6c4", "#5eaecb"], deep: ["#3f86ae", "#468cb4"], deepest: "#33729c",
    ice: ["#d6e8f0", "#c4dce8", "#e8f4f8"], crack: "#a8c8d8", sheen: "#9ad8ec", plank: ["#b0824e", "#a07444", "#c0925c"], gap: "#6a4026", beam: "#5a3820", shade: "#2c5a7c" };
  function paint(g, L, land, season) {
    const F = field(land); if (!F) return;
    const k = L.s ?? 1, B = L.bounds, put = (X, Y, c) => { g.fillStyle = c; g.fillRect(X, Y, 1, 1); };
    const winter = season === "winter";
    // the water's bounding box in canvas px
    let mx0 = 1e9, my0 = 1e9, mx1 = -1e9, my1 = -1e9;
    for (let Y = 0; Y < F.H; Y++) for (let X = 0; X < F.W; X++) if (F.d[Y * F.W + X] > -4) { if (X < mx0) mx0 = X; if (X > mx1) mx1 = X; if (Y < my0) my0 = Y; if (Y > my1) my1 = Y; }
    if (mx1 < mx0) return;
    const C0 = fl((F.x0 + mx0) * k - B.x0), C1 = Math.ceil((F.x0 + mx1 + 1) * k - B.x0), R0 = fl((F.y0 + my0) * k - B.y0), R1 = Math.ceil((F.y0 + my1 + 1) * k - B.y0);
    for (let Y = R0; Y < R1; Y++) for (let X = C0; X < C1; X++) {
      const wx = (X + B.x0 + 0.5) / k, wy = (Y + B.y0 + 0.5) / k, q = sample(F, wx, wy); if (!q || q.v <= -3.5) continue;
      const b = land.water[(q.i || 1) - 1] ?? {}, n = h2(fl(wx), fl(wy)), v = q.v;
      if (v <= 0) { if (v < -2.4 && n < 0.5) continue; put(X, Y, COL.bank[n < 0.3 ? 1 : n > 0.85 ? 2 : 0]); continue; }   // (the wet bank, ragged into the grass)
      if (winter && (b.kind !== "creek" || v < 3.5)) { const c = h2(fl(wx / 3), fl(wy / 2)); put(X, Y, v < 1 ? COL.ice[2] : c < 0.06 ? COL.crack : COL.ice[n < 0.4 ? 1 : 0]); continue; }
      let c = v < 1 ? COL.rim : v < 4 ? COL.shallow[n < 0.2 ? 1 : 0] : v < 8 ? COL.mid[n < 0.15 ? 1 : 0] : n < 0.04 ? COL.mid[0] : COL.deep[n < 0.25 ? 1 : 0];
      if (v >= 9.5 && n > 0.7) c = COL.deepest;
      if (v < 1 && n < 0.35) c = COL.shallow[1];
      if (b.reflect && v > 1) { const up = sample(F, wx, wy - 6); if (up && up.v <= 0 && n < 0.6) c = COL.sheen; }   // (the sky under the far bank)
      put(X, Y, c);
    }
    for (const o of land.bridges ?? []) paintBridge(g, L, o);
  }
  // a plank footbridge: boards across the way you walk it, two beams along its sides, its shadow on the water
  function paintBridge(g, L, o) {
    const k = L.s ?? 1, B = L.bounds, r = bridgeRect(o), ns = o.dir !== "ew", put = (X, Y, c) => { g.fillStyle = c; g.fillRect(X, Y, 1, 1); };
    const X0 = fl(r.x0 * k - B.x0), X1 = Math.ceil(r.x1 * k - B.x0), Y0 = fl(r.y0 * k - B.y0), Y1 = Math.ceil(r.y1 * k - B.y0);
    for (let X = X0; X < X1; X++) put(X, Y1, COL.shade);
    if (ns) for (let Y = Y0; Y < Y1; Y++) put(X1, Y, COL.shade);
    for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) {
      const wx = (X + B.x0 + 0.5) / k, wy = (Y + B.y0 + 0.5) / k, along = ns ? wy - r.y0 : wx - r.x0, across = ns ? wx - r.x0 : wy - r.y0, wide = ns ? r.x1 - r.x0 : r.y1 - r.y0;
      const board = fl(along / 5), n = h2(board, fl(across / 3) + 7);
      let c = COL.plank[n < 0.3 ? 1 : n > 0.8 ? 2 : 0];
      if (along % 5 < Math.max(0.9, 0.9 / k)) c = COL.gap;
      if (across < 1.6 || across > wide - 1.6) c = COL.beam;
      put(X, Y, c);
    }
  }
  // ---------------------------------------------------------------------------------------------- the ripples (live, cheap)
  const RIP = new Map();
  function ripples(land) {
    const F = field(land); if (!F) return [];
    const key = JSON.stringify(land.water); if (RIP.has(key)) return RIP.get(key);
    const out = [];
    land.water.forEach((b, bi) => {
      if (b.ripples === false) return;
      const P = smooth(b); if (P.length < 2) return;
      let a = (0x9e3779b9 ^ (bi * 2654435761)) >>> 0; const rnd = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), bx0 = Math.min(...xs) - 20, bx1 = Math.max(...xs) + 20, by0 = Math.min(...ys) - 20, by1 = Math.max(...ys) + 20;
      let area = 0; for (let Y = fl(by0); Y < by1; Y += 2) for (let X = fl(bx0); X < bx1; X += 2) { const q = sample(F, X, Y); if (q && q.i === bi + 1 && q.v > 3) area += 4; }
      const want = Math.min(16, Math.max(2, Math.round(area / 900)));
      for (let tries = 0, got = 0; tries < want * 30 && got < want && out.length < 48; tries++) {
        const x = bx0 + rnd() * (bx1 - bx0), y = by0 + rnd() * (by1 - by0), q = sample(F, x, y); if (!q || q.i !== bi + 1 || q.v < 3) continue;
        let dx = 0, dy = 0;
        if (b.kind === "creek") { let best = 1e9; for (let i = 0; i < P.length - 1; i++) { const mx = (P[i][0] + P[i + 1][0]) / 2, my = (P[i][1] + P[i + 1][1]) / 2, dd = Math.hypot(mx - x, my - y); if (dd < best) { best = dd; const L0 = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) || 1; dx = (P[i + 1][0] - P[i][0]) / L0; dy = (P[i + 1][1] - P[i][1]) / L0; } } if (b.flow === "back") { dx = -dx; dy = -dy; } }
        out.push({ x, y, dx, dy, ph: rnd(), len: 2 + fl(rnd() * 3), creek: b.kind === "creek" }); got++;
      }
    });
    RIP.set(key, out); if (RIP.size > 4) RIP.delete(RIP.keys().next().value);
    return out;
  }
  // (sx, sy: world → screen; k: world px → screen px: 1 in 3D, 0.6 in 2D; t in seconds)
  function drawFx(c, sx, sy, k, t, land, season) {
    const S = ripples(land); if (!S.length) return 0;
    const u = Math.max(1, Math.round(k)); let n = 0;
    for (const r of S) {
      if (season === "winter" && !r.creek) continue;
      const p = ((t ?? 0) * (r.creek ? 0.55 : 0.32) + r.ph) % 1; if (p > 0.7) continue;
      const a = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.55, x = r.x + r.dx * p * 10, y = r.y + r.dy * p * 10;
      c.fillStyle = `rgba(216,242,246,${(0.75 * a).toFixed(3)})`;
      if (r.creek) c.fillRect(Math.round(sx(x)), Math.round(sy(y)), Math.max(u, Math.round(r.len * k)), u);
      else { const w = Math.max(u, Math.round((r.len + p * 4) * k)); c.fillRect(Math.round(sx(x)) - (w >> 1), Math.round(sy(y)), w, u); }
      n++;
    }
    return n;
  }

  // ---------------------------------------------------------------------------------------------- fish
  // ctx { season, time, weather, bait } · rnd() → [0, 1) (the caller's seeded numbers)
  function bite(body, ctx = {}, rnd = () => 0.5) {
    const T = Array.isArray(body?.fish) && body.fish.length ? body.fish : DEFAULT_FISH[body?.kind === "creek" ? "creek" : "pond"];
    const has = (list, v) => !Array.isArray(list) || !list.length || v == null || list.includes(v);
    const ok = T.filter((f) => has(f.season, ctx.season) && has(f.time, ctx.time) && has(f.weather, ctx.weather) && (ctx.bait == null || !Array.isArray(f.bait) || !f.bait.length || f.bait.includes(ctx.bait)));
    const tot = ok.reduce((s, f) => s + (num(f.w) ? f.w : 1), 0); if (!tot) return null;
    let r = rnd() * tot; for (const f of ok) { r -= num(f.w) ? f.w : 1; if (r <= 0) return { fish: f.fish, label: f.label ?? f.fish, bait: ctx.bait ?? null }; }
    const f = ok[ok.length - 1]; return { fish: f.fish, label: f.label ?? f.fish, bait: ctx.bait ?? null };
  }

  V.Water = { field, at, onBridge, blocked, paint, ripples, drawFx, bite, smooth, bridgeRect, DEFAULT_FISH, DEPTHS, KINDS, isObj };
})(typeof window !== "undefined" ? window : globalThis);
