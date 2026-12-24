// Pip's homestead: the land itself (creator C65: terrain, water, vegetation, elevation-lite). The map editor's Yard room
// paints it; this file turns the map's land into what the game uses, at any scale, in both styles:
//   · the ground's materials (Village.Maps.MATERIALS: their surface for footsteps, whether they can be tilled: C69),
//     snow drifts only in winter
//   · water (shared/village-water.js: ponds, creeks, footbridges, fish tables)
//   · edges: banks (a slope you walk over), low cliffs (a drop nobody walks), steps (a way down a cliff): the camera has
//     no heightmap, so an edge is a piece drawn on the ground and, for a cliff, a line in the nav
//   · scatter: patches of grass tufts, wildflowers and reeds (they sway with the yard's own plants) and of bushes and oaks
//     (solid: drawn and walked round like the hand-placed ones), from a seed, so the same patch grows the same plants
//     every time; the paths, routes, the farmhouse, the garden and the water are kept clear; seasonal looks
//   Village.Terrain.fromMap(map, s, L)  → makeLayout's hook (Village.Maps.apply): L.land, scatter's bushes and oaks
//   Village.Terrain.navRects(L)         → [{ id, kind: "water" | "cliff", x0, x1, y0, y1 }] at L's scale (the nav adds them)
//   Village.Terrain.groundAt(L, x, y)   → { material, surface, tillable, water?, bridge?, why } | null (plain grass: null)
//   Village.Terrain.paintOver(g, L)     → water, bridges and edges into a renderer's ground canvas (paintRoad calls it)
//   Village.Terrain.drawGround(c, sx, sy, k, style, t, L) → the live ripples (both renderers, after the ground)
//   Village.Terrain.plantsFor(L, plants) → the yard's swaying plants kept off the water, plus the scatter's
//   Village.Terrain.grow(land, kind?)   → { plants, bushes, trees } the scatter at scale 1 · placesOf(L) (ambient tags)
//   Village.Terrain.check(map, add, ctx) → the land's issues (Village.Maps.check calls it) · stats · season · SCATTER · EDGES
// With nothing painted (the shipped farm) every hook returns nothing: the yard is pixel for pixel what it was.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const fl = Math.floor, num = Number.isFinite, isObj = (o) => o != null && typeof o === "object" && !Array.isArray(o);
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const h2 = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - fl(v); };
  const SEASONS = ["spring", "summer", "autumn", "winter"];
  const EDGES = { bank: { label: "A bank (a gentle slope: walked over)", solid: false }, cliff: { label: "A low cliff (a drop: nobody walks it)", solid: true }, steps: { label: "Steps (a way down a cliff)", solid: false } };
  // the scatter's kinds: walk-through ones sway with the yard's plants; solid ones join the bushes and the oaks
  const SCATTER = {
    tufts: { label: "Grass tufts", solid: false, density: 60, spacing: 5,
      looks: { spring: ["#6aa84a", "#98d070"], summer: ["#5c9a44", "#6aa84a"], autumn: ["#b0a050", "#c8a860"], winter: ["#a89c80", "#e8eef2"] } },
    flowers: { label: "Wildflowers", solid: false, density: 30, spacing: 6,
      looks: { spring: ["#ffffff", "#ffe8f0", "#d8c8ff", "#fff0a0"], summer: ["#ffe070", "#ff9ecb", "#b49aff", "#ff9a4a", "#ffffff"], autumn: ["#e8b030", "#c87030", "#a070c0"], winter: [] } },
    reeds: { label: "Reeds and cattails (by water)", solid: false, density: 90, spacing: 4, water: true,
      looks: { spring: ["#4a8a3a", "#6aa84a"], summer: ["#3e7a32", "#5c9a44"], autumn: ["#a08848", "#b89a58"], winter: ["#9a8a6a", "#c8c0a8"] } },
    bushes: { label: "Bushes", solid: true, density: 6, spacing: 26 },
    oaks: { label: "Oaks", solid: true, density: 2, spacing: 48 },
  };
  const CAP = 400;   // (a patch's most plants: the budget)
  const T = { season: null, stats: { paintMs: 0, rects: 0, plants: 0, ripples: 0 } };
  const seasonNow = () => { const s = root.__PIP_SEASON ?? V.Calendar?.seasonNow?.() ?? T.season;   // (C66: the calendar's season shown)
    return SEASONS.includes(s) ? s : "summer"; };
  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------------------------------------------------------------------------------------------- the map's land → L
  // (scale 1 inside L.land; the solid scatter goes into L.bushes / L.trees at L's scale, after the hand-placed ones)
  function fromMap(map, s, L) {
    const water = (map.water ?? []).filter((b) => isObj(b) && Array.isArray(b.points));
    const edges = (map.terrain?.edges ?? []).filter((e) => isObj(e) && EDGES[e.kind] && Array.isArray(e.points) && e.points.length > 1);
    const scatter = (map.terrain?.scatter ?? []).filter((p) => isObj(p) && SCATTER[p.kind] && [p.x0, p.x1, p.y0, p.y1].every(num));
    const bridges = (map.objects ?? []).filter((o) => o?.kind === "footbridge" && num(o.x) && num(o.y));
    if (!water.length && !edges.length && !scatter.length && !bridges.length) return L;
    const B = map.bounds;
    L.land = { s, bounds: { x0: B.x0, x1: B.x1, y0: B.y0, y1: B.y1 }, water: clone(water), edges: clone(edges), scatter: clone(scatter), bridges: clone(bridges), key: JSON.stringify([water, edges, scatter, bridges]) };
    if (scatter.some((p) => SCATTER[p.kind].solid)) {
      const g = grow(L.land, null, layoutKeep(L, s));
      L.bushes = (L.bushes ?? []).concat(g.bushes.map((p) => ({ x: p.x * s, y: p.y * s })));
      L.trees = (L.trees ?? []).concat(g.trees.map((p) => ({ x: p.x * s, y: p.y * s })));
    }
    return L;
  }
  // what the scatter keeps clear (scale 1): the lanes (the paths, the road, routes), the farmhouse, the garden, things
  function layoutKeep(L, s) {
    const u = (v) => v / s, P = (p) => ({ x: u(p.x), y: u(p.y) }), R = (r, pad = 0) => r && { x0: u(r.x0) - pad, x1: u(r.x1) + pad, y0: u(r.y0) - pad, y1: u(r.y1) + pad };
    const lines = [L.footpath, L.backPath, L.yardWalk, ...(L.routes ?? []).map((r) => r.points)].filter((l) => Array.isArray(l) && l.length > 1).map((l) => l.map(P));
    const H = L.house, rects = [H && R({ x0: H.x0, x1: H.x1, y0: H.back, y1: H.front }, 8), R(L.porch, 8), R(L.steps, 10), R(L.garden, 6), L.road && R({ x0: L.road.x0, x1: L.road.x1, y0: L.road.y0, y1: L.road.y1 }, 3)].filter(Boolean);
    const D = L.dogHouse; if (D?.w) rects.push(R({ x0: D.x - D.w / 2, x1: D.x + D.w / 2, y0: D.back ?? D.front - 30, y1: D.front }, 8));
    const things = [...(L.trees ?? []), ...(L.bushes ?? []), ...(L.dummies ?? []), L.appleTree, L.pearTree, L.club, L.road?.sign, ...(L.bowls ?? [])].filter((p) => p && num(p.x)).map(P);
    for (const b of L.backYard ?? []) rects.push(R({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, y0: b.y - b.d, y1: b.y }, 6));
    if (L.line) rects.push(R({ x0: L.line.x0, x1: L.line.x1, y0: L.line.y - 4 * s, y1: L.line.y + 4 * s }, 4));
    const spots = [L.pipStart, L.gardenFront, L.basketSpot, L.gnawSpot, L.canSpot, L.stepBot].filter((p) => p && num(p.x)).map(P);
    return { lines, rects, things, spots };
  }
  // the scatter, grown at scale 1 (pure: the editor's preview and the game make the same plants)
  function grow(land, only = null, keep = null) {
    const out = { plants: [], bushes: [], trees: [] }, W = V.Water;
    const segD = (x, y, a, b) => { const ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(x - a.x - ex * t, y - a.y - ey * t); };
    const lineD = (x, y, l) => { let d = 1e9; for (let i = 0; i < l.length - 1; i++) d = Math.min(d, segD(x, y, l[i], l[i + 1])); return d; };
    const solidPts = [];
    for (const p of land.scatter ?? []) {
      if (only && p.id !== only) continue;
      const K = SCATTER[p.kind]; if (!K) continue;
      const x0 = Math.min(p.x0, p.x1), x1 = Math.max(p.x0, p.x1), y0 = Math.min(p.y0, p.y1), y1 = Math.max(p.y0, p.y1);
      const dens = Math.max(0, Math.min(300, num(p.density) ? p.density : K.density)), sp = Math.max(2, num(p.spacing) ? p.spacing : K.spacing);
      const want = Math.min(CAP, Math.round((x1 - x0) * (y1 - y0) / 10000 * dens)), r = rng((num(p.seed) ? p.seed : 1) * 7919 + 13), got = [];
      for (let tries = 0; tries < want * 6 && got.length < want; tries++) {
        const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), ph = r() * 6.28, hr = r(), cr = r();
        if (got.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.4) < sp)) continue;
        const w = W?.field?.(land) ? sampleW(land, x, y) : -99;
        if (K.water ? !(w > -7 && w < 2.5) : w > -2.5) continue;               // (reeds stand at the water's edge; the rest keep off it)
        if (W?.onBridge?.(land, x, y)) continue;
        if (keep) {
          const lane = K.solid ? 18 : 6;
          if (keep.lines.some((l) => lineD(x, y, l) < lane)) continue;
          if (keep.rects.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) continue;
          if (K.solid && (keep.things.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.5) < sp * 0.8) || keep.spots.some((q) => Math.hypot(q.x - x, q.y - y) < 20))) continue;
        }
        if (K.solid && solidPts.some((q) => Math.hypot(q.x - x, (q.y - y) * 1.5) < sp * 0.8)) continue;
        if ((land.edges ?? []).some((e) => lineD(x, y, e.points) < (K.solid ? 14 : 3))) continue;
        const q = { x: Math.round(x * 2) / 2, y: Math.round(y * 2) / 2, ph: Math.round(ph * 100) / 100, kind: p.kind, patch: p.id, hr, cr };
        got.push(q); if (K.solid) solidPts.push(q);
      }
      for (const q of got) (p.kind === "bushes" ? out.bushes : p.kind === "oaks" ? out.trees : out.plants).push(q);
    }
    return out;
  }
  const sampleW = (land, x, y) => { const F = V.Water.field(land); if (!F) return -99; const X = fl(x) - F.x0, Y = fl(y) - F.y0; if (X < 0 || Y < 0 || X >= F.W || Y >= F.H) return -99; return F.d[Y * F.W + X]; };
  // the yard's swaying plants: its own kept off the water and the cliffs, and the scatter's in their season's look
  function plantsFor(L, plants) {
    const land = L?.land; if (!land || !plants) return plants;
    const s = land.s ?? 1, wet = (q) => V.Water?.field?.(land) && sampleW(land, q.x / s, q.y / s) > -2.5, cliffy = (q) => cliffAt(land, q.x / s, q.y / s);
    const keep = (q) => !wet(q) && !cliffy(q);
    plants.tufts = plants.tufts.filter(keep); plants.flowers = plants.flowers.filter(keep);
    const se = seasonNow(), g = grow(land, null, layoutKeep(L, s));
    for (const q of g.plants) {
      const K = SCATTER[q.kind], look = K.looks[se] ?? K.looks.summer, X = q.x * s, Y = q.y * s;
      if (q.kind === "flowers") { if (!look.length) { plants.tufts.push({ x: X, y: Y, ph: q.ph, h: 2 + fl(q.hr * 2), c: "#a89c80", c2: "#b8ac90" }); continue; } plants.flowers.push({ x: X, y: Y, ph: q.ph, h: 3 + fl(q.hr * 3), c: look[fl(q.cr * look.length) % look.length] }); }
      else if (q.kind === "reeds") plants.tufts.push({ x: X, y: Y, ph: q.ph, h: 6 + fl(q.hr * 4), c: look[0], c2: look[1], head: q.cr < 0.35 && se !== "winter" ? "#6a4a2a" : null });
      else plants.tufts.push({ x: X, y: Y, ph: q.ph, h: 3 + fl(q.hr * 3), c: look[0], c2: look[1] });
    }
    T.stats.plants = g.plants.length;
    return plants;
  }

  // ---------------------------------------------------------------------------------------------- edges (elevation-lite)
  // a line on the ground: its face drops toward the camera (+y) by FACE px; a cliff blocks its line and face, steps open it
  const FACE = { bank: 4, cliff: 9, steps: 9 };
  const SM = new WeakMap(), smoothLine = (e) => { let P = SM.get(e); if (!P) { P = V.Water?.smooth ? V.Water.smooth({ kind: "creek", points: e.points }) : e.points.map((p) => [p.x, p.y]); SM.set(e, P); } return P; };
  function edgeHit(e, x, y, below = 0) {   // (below: rows past the face's foot, for its shadow; the nav never asks)
    const P = smoothLine(e), f = FACE[e.kind] ?? 5;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, ay] = P[i], [bx, by] = P[i + 1], lo = Math.min(ax, bx), hi = Math.max(ax, bx); if (x < lo - 1 || x > hi + 1) continue;
      const t = bx === ax ? 0.5 : (x - ax) / (bx - ax), ly = ay + (by - ay) * Math.max(0, Math.min(1, t)), dy = y - ly;
      if (dy >= -1.5 && dy <= f + 0.5 + below) return { dy, f };
    }
    return null;
  }
  const cliffAt = (land, x, y) => (land.edges ?? []).some((e) => e.kind === "cliff" && edgeHit(e, x, y)) && !(land.edges ?? []).some((e) => e.kind === "steps" && edgeHit(e, x, y));
  function paintEdges(g, L, land) {
    const k = L.s ?? 1, B = L.bounds, put = (X, Y, c) => { g.fillStyle = c; g.fillRect(X, Y, 1, 1); };
    const order = [...(land.edges ?? [])].sort((a, b) => (a.kind === "steps") - (b.kind === "steps"));   // (steps over a cliff)
    for (const e of order) {
      const xs = e.points.map((p) => p.x), ys = e.points.map((p) => p.y), f = FACE[e.kind];
      const sh = e.kind === "cliff" ? 3 : 0;
      for (let Y = fl((Math.min(...ys) - 3) * k - B.y0); Y <= Math.ceil((Math.max(...ys) + f + 2 + sh) * k - B.y0); Y++) for (let X = fl((Math.min(...xs) - 1) * k - B.x0); X <= Math.ceil((Math.max(...xs) + 1) * k - B.x0); X++) {
        const wx = (X + B.x0 + 0.5) / k, wy = (Y + B.y0 + 0.5) / k, hit = edgeHit(e, wx, wy, sh); if (!hit) continue;
        const dy = hit.dy, n = h2(fl(wx), fl(wy));
        if (e.kind === "bank") { if (dy < 0) { if (n < 0.5) put(X, Y, "#9ad070"); continue; } if (n < dy / f * 0.5) continue; put(X, Y, dy < 1.2 ? "#a89a62" : n < 0.3 ? "#8a7a4a" : "#9a8a5a"); continue; }
        // a low cliff: the grass lip lit on top (ragged over the edge), the face in bands of earth and rock with a crack or
        // two, its foot dark, a shadow on the grass below
        if (e.kind === "cliff") {
          const lip = h2(fl(wx / 2), 9) * 1.6;
          if (dy < 0) { put(X, Y, n < 0.55 ? "#a8dc7c" : "#8ac860"); continue; }
          if (dy < lip) { put(X, Y, dy < lip - 0.8 ? "#5c9a44" : "#4e8a3c"); continue; }   // (the turf hanging over)
          if (dy > f + 0.5) { if (n < (dy - f) / 3.5) continue; put(X, Y, n < 0.5 ? "#4e8a3c" : "#5a9444"); continue; }
          const band = fl((dy + h2(fl(wx / 5), 3) * 2) / 2.6) % 3, crack = h2(fl(wx / 3), fl(dy / 4) + 11) < 0.07;
          put(X, Y, dy > f - 0.8 ? "#3e3830" : crack ? "#4e463e" : band === 0 ? (n < 0.3 ? "#b0a088" : "#a09078") : band === 1 ? (n < 0.3 ? "#8a7a66" : "#7e705e") : (n < 0.3 ? "#968672" : "#8a7c68"));
          continue;
        }
        // steps: treads of stone down the face, a dark riser under each, the sides edged
        if (dy < 0) continue;
        const tread = dy % 3, P = smoothLine(e), sx0 = Math.min(P[0][0], P.at(-1)[0]), sx1 = Math.max(P[0][0], P.at(-1)[0]), side = Math.min(wx - sx0, sx1 - wx);
        put(X, Y, side < 1.2 ? "#6a655c" : tread < 1 ? "#6e695f" : tread < 1.6 ? "#d4cec0" : n < 0.25 ? "#aca698" : "#bcb6a8");
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- the hooks
  const NAV = new WeakMap();
  // the nav's extra footprints (L's scale): water as strips 2 px deep (bridges cut out), a cliff's line and face
  function navRects(L) {
    const land = L?.land; if (!land) return [];
    if (NAV.has(L)) return NAV.get(L);
    const s = land.s ?? 1, out = [], B = land.bounds, x0 = fl(B.x0), y0 = fl(B.y0), W = Math.ceil(B.x1) - x0, H = Math.ceil(B.y1) - y0;
    // one mask over the map (1 = water, 2 = a cliff), at scale 1: the water's field, the bridges cut out, the cliffs' lines
    // and faces, the steps cut out of them
    const M = new Uint8Array(W * H), F = V.Water?.field?.(land);
    if (F) for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const fx = X + x0 - F.x0, fy = Y + y0 - F.y0; if (fx >= 0 && fy >= 0 && fx < F.W && fy < F.H && F.d[fy * F.W + fx] > 1.5) M[Y * W + X] = 1; }
    for (const o of land.bridges ?? []) { const r = V.Water.bridgeRect(o); for (let Y = Math.max(0, fl(r.y0) - y0); Y < Math.min(H, Math.ceil(r.y1) - y0); Y++) for (let X = Math.max(0, fl(r.x0) - x0); X < Math.min(W, Math.ceil(r.x1) - x0); X++) if (M[Y * W + X] === 1) M[Y * W + X] = 0; }
    for (const kind of ["cliff", "steps"]) for (const e of (land.edges ?? []).filter((q) => q.kind === kind)) {
      const xs = e.points.map((p) => p.x), ys = e.points.map((p) => p.y);
      for (let Y = Math.max(0, fl(Math.min(...ys) - 3) - y0); Y < Math.min(H, Math.ceil(Math.max(...ys) + 9) - y0); Y++) for (let X = Math.max(0, fl(Math.min(...xs) - 2) - x0); X < Math.min(W, Math.ceil(Math.max(...xs) + 2) - x0); X++)
        if (edgeHit(e, X + x0 + 0.5, Y + y0 + 0.5)) { if (kind === "cliff") M[Y * W + X] = 2; else if (M[Y * W + X] === 2) M[Y * W + X] = 0; }
    }
    const wet = (x, y) => M[(fl(y) - y0) * W + fl(x) - x0] === 1, cl = (x, y) => M[(fl(y) - y0) * W + fl(x) - x0] === 2;
    for (const [kind, test] of [["water", wet], ["cliff", cl]]) {
      let prev = [], n = 0;
      const flush = (list) => { for (const r of list) out.push({ id: kind + n++, kind, x0: r.a * s, x1: r.b * s, y0: r.y0 * s, y1: r.y1 * s }); };
      for (let Y = 0; Y < H; Y += 2) {
        const runs = []; let a = -1;
        for (let X = 0; X <= W; X++) { const on = X < W && (test(x0 + X + 0.5, y0 + Y + 0.5) || (Y + 1 < H && test(x0 + X + 0.5, y0 + Y + 1.5))); if (on && a < 0) a = X; if (!on && a >= 0) { runs.push({ a: x0 + a, b: x0 + X }); a = -1; } }
        const next = [];
        for (const r of runs) { const m = prev.find((p) => p.a === r.a && p.b === r.b && p.y1 === y0 + Y); if (m) { m.y1 = y0 + Y + 2; next.push(m); prev = prev.filter((p) => p !== m); } else next.push({ ...r, y0: y0 + Y, y1: y0 + Y + 2 }); }
        flush(prev); prev = next;
      }
      flush(prev);
    }
    T.stats.rects = out.length; NAV.set(L, out); return out;
  }
  function groundAt(L, x, y) {
    if (!L) return null;
    const s = L.s ?? 1, land = L.land, wx = x / s, wy = y / s;
    if (land) {
      const br = V.Water?.onBridge?.(land, wx, wy); if (br) return { material: "bridge", surface: "wood", tillable: false, bridge: br.id, why: "the footbridge" };
      const w = V.Water?.at?.(land, wx, wy); if (w) return { material: "water", surface: "water", tillable: false, water: w.depth, body: w.body.id, why: (w.body.label ?? w.body.id) + " (" + w.depth + ")" };
      if (V.Water?.field?.(land) && sampleW(land, wx, wy) > -3) return { material: "mud", surface: "mud", tillable: false, why: "the water's bank" };
    }
    const Tc = L.terrain; if (!Tc?.cells) return null;
    const m = Tc.cells[fl(x / Tc.cell) + "," + fl(y / Tc.cell)]; if (!m) return null;
    const M = V.Maps?.MATERIALS?.[m]; if (!M || (M.onlyIn && !M.onlyIn.includes(seasonNow()))) return null;
    return { material: m, surface: M.surface ?? "grass", tillable: !!M.tillable, why: M.label.split(" (")[0].toLowerCase() };
  }
  function paintOver(g, L) {
    const land = L?.land; if (!land) return;
    const t0 = root.performance?.now?.() ?? Date.now();
    V.Water?.paint?.(g, L, land, seasonNow());
    if (land.edges?.length) paintEdges(g, L, land);
    T.stats.paintMs = Math.round(((root.performance?.now?.() ?? Date.now()) - t0) * 10) / 10;
  }
  function drawGround(c, sx, sy, k, style, t, L) {
    const land = L?.land; if (!land?.water?.length || !V.Water) return;
    T.stats.ripples = V.Water.drawFx(c, sx, sy, k, t, land, seasonNow());
  }
  // (C66.5's ambient places: the water and its edge, for the critters that will want them: frogs, dragonflies, CW1)
  function placesOf(L) {
    const land = L?.land; if (!land?.water?.length) return [];
    const s = land.s ?? 1, out = [];
    land.water.forEach((b) => {
      const P = V.Water.smooth(b); if (P.length < 2) return;
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
      out.push({ tags: ["water", b.kind], x0: Math.min(...xs) * s, x1: Math.max(...xs) * s, y0: Math.min(...ys) * s, y1: Math.max(...ys) * s, water: b.id });
      for (let i = 0; i < P.length; i += 4) out.push({ tags: ["water-edge", "bank", b.kind + "-edge"], x0: (P[i][0] - 6) * s, x1: (P[i][0] + 6) * s, y0: (P[i][1] - 4) * s, y1: (P[i][1] + 4) * s, water: b.id });
    });
    return out;
  }

  // ---------------------------------------------------------------------------------------------- the checks
  function check(map, add) {
    const B = map.bounds, inside = (p) => p.x >= B.x0 && p.x <= B.x1 && p.y >= B.y0 && p.y <= B.y1;
    const nm = (q, w) => q.label ?? w + " " + q.id;
    for (const b of map.water ?? []) {
      if (!V.Water?.KINDS?.[b?.kind]) { add("error", b?.id, `Water “${b?.id}” is neither a pond nor a creek`); continue; }
      const n = (b.points ?? []).length, need = b.kind === "pond" ? 3 : 2;
      if (n < need) { add("error", b.id, `${nm(b, "The " + b.kind)} needs ${need} points or more`); continue; }
      for (const p of b.points) if (!inside(p)) { add("error", b.id, `${nm(b, "The " + b.kind)} runs off the map`, p); break; }
      if (b.kind === "creek" && !(b.width >= 6 && b.width <= 60)) add("warn", b.id, `${nm(b, "The creek")}: its width should be 6 to 60 px`);
      if (b.fish != null && !Array.isArray(b.fish)) add("error", b.id, `${nm(b, "The " + b.kind)}: its fish table should be a list`);
    }
    const ids = new Set([...(map.objects ?? []), ...(map.water ?? [])].map((q) => q?.id));
    for (const q of [...(map.terrain?.edges ?? []), ...(map.terrain?.scatter ?? [])]) { if (!q?.id) add("error", null, "An edge or a scatter patch has no id"); else if (ids.has(q.id)) add("error", q.id, `Two things are called “${q.id}”`); else ids.add(q.id); }
    for (const e of map.terrain?.edges ?? []) { if (!EDGES[e?.kind]) add("error", e?.id, `Edge “${e?.id}” isn't a bank, a cliff or steps`); else if (!Array.isArray(e.points) || e.points.length < 2) add("error", e.id, `${nm(e, "The " + e.kind)} needs two points or more`);
      else if (e.points.some((p, i) => i && Math.abs(p.y - e.points[i - 1].y) > 2 * Math.abs(p.x - e.points[i - 1].x))) add("warn", e.id, `${nm(e, "The " + e.kind)} runs up and down the yard: an edge runs across it, its face dropping toward you`, e.points[0]); }
    for (const p of map.terrain?.scatter ?? []) {
      if (!SCATTER[p?.kind]) { add("error", p?.id, `Scatter “${p?.id}”: unknown plants “${p?.kind}”`); continue; }
      if (![p.x0, p.x1, p.y0, p.y1].every(num)) { add("error", p.id, `${nm(p, "The " + p.kind + " patch")} has no area`); continue; }
      if (!Number.isInteger(p.seed)) add("warn", p.id, `${nm(p, "The " + p.kind + " patch")} has no whole-number seed: it grows differently each time`);
      const want = Math.round(Math.abs((p.x1 - p.x0) * (p.y1 - p.y0)) / 10000 * (num(p.density) ? p.density : SCATTER[p.kind].density));
      if (want > CAP) add("warn", p.id, `${nm(p, "The " + p.kind + " patch")} asks for ${want} plants; at most ${CAP} grow (the budget)`);
    }
    // footbridges: over water, their ends on dry ground
    const land = { bounds: B, water: (map.water ?? []).filter((b) => Array.isArray(b?.points)), bridges: [] };
    for (const o of (map.objects ?? []).filter((q) => q?.kind === "footbridge")) {
      const r = V.Water.bridgeRect(o), ns = o.dir !== "ew", mid = { x: o.x, y: o.y }, ends = ns ? [{ x: o.x, y: r.y0 - 2 }, { x: o.x, y: r.y1 + 2 }] : [{ x: r.x0 - 2, y: o.y }, { x: r.x1 + 2, y: o.y }];
      if (!V.Water.at(land, mid.x, mid.y)) add("info", o.id, `${nm(o, "The footbridge")} isn't over water`, mid);
      else if (ends.some((p) => V.Water.blocked(land, p.x, p.y))) add("warn", o.id, `${nm(o, "The footbridge")} ends in the water: make it longer`, mid);
    }
    // water over the road or the paths: carts and the family need a way across
    const road = (map.paths ?? []).find((p) => p?.id === "road");
    if (road && land.water.length) for (let x = road.x0; x <= road.x1; x += 4) { const y = (road.y0 + road.y1) / 2; if (V.Water.blocked(land, x, y) && !(map.objects ?? []).some((o) => o?.kind === "footbridge" && V.Water.onBridge({ bridges: [o] }, x, y))) { add("warn", null, "Water crosses the road: put a footbridge over it", { x, y }); break; } }
  }

  // ---- the dev console: land [here | fish [bait] | stats] (C65; fishing itself is C69's)
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("land", { help: "land [here | fish [bait] | stats] — the map's water, footbridges, banks and plants (C65)", run(a) {
      const L = G?.vil?.L, pc = G?.pc; if (!L) return [err("no farm in this game")];
      const sub = (a[0] ?? "stats").toLowerCase();
      if (sub === "here") { const g = groundAt(L, pc.x, pc.y); return [ok(g ? `${g.why}: ${g.surface}${g.tillable ? ", tillable" : ""}` : "grass")]; }
      if (sub === "fish") {
        const land = L.land, s = land?.s ?? 1; if (!land?.water?.length) return [err("no water on this map")];
        let best = null; for (let r = 0; r <= 24 && !best; r += 2) for (let k = 0; k < 16 && !best; k++) { const x = pc.x / s + Math.cos(k * 0.39) * r, y = pc.y / s + Math.sin(k * 0.39) * r * 0.7, w = V.Water.at(land, x, y); if (w) best = w; }
        if (!best) return [err("Pip isn't by the water (within 24 px)")];
        const c = V.Ambient?.ctxOf?.(G.vil) ?? {}, rnd = rng(Math.floor((G.vil.t ?? 0) * 10) + 1), b = V.Water.bite(best.body, { season: seasonNow(), time: c.time, weather: c.weather, bait: a[1] ?? "worm" }, rnd);
        return [b ? ok(`${b.label} would bite (${best.body.label ?? best.body.id}, ${best.depth}, ${a[1] ?? "worm"}, ${seasonNow()})`) : dim("nothing's biting on that"), dim("fishing itself comes with farming (C69)")];
      }
      const st = T.stats; return [ok(`${L.land ? (L.land.water.length + " water, " + L.land.edges.length + " edge(s), " + L.land.scatter.length + " patch(es), " + L.land.bridges.length + " footbridge(s)") : "no land on this map"} · ${st.rects} nav strip(s) · ${st.plants} plant(s) · painted in ${st.paintMs} ms · ${st.ripples} ripple(s) · ${seasonNow()}`)];
    } });
  });

  Object.assign(T, { fromMap, grow, plantsFor, navRects, groundAt, paintOver, drawGround, placesOf, check, layoutKeep, seasonNow, cliffAt, edgeHit, SCATTER, EDGES, SEASONS, CAP, FACE });
  V.Terrain = T;
})(typeof window !== "undefined" ? window : globalThis);
