// Pip's homestead: where the family and the animals can and can't walk. ONE obstacle map (an invisible footprint for
// every solid thing, derived from the layout L so it sits under the drawn art in both styles), a coarse grid over it
// (2 px cells, one per body size, cached until the layout changes), A* with string-pulling for every NPC walk, and a
// per-frame safety net that never lets a walking character's feet overlap a solid thing.
//   const nav = Village.Nav.create({ L, s, bowls: () => vil.bowls })
//   nav.obstacles() → [{ id, kind, x0, x1, y0, y1 }]   (world px; ids: "house", "railL", "chair", "bush3", "tree0", …)
//   nav.route(n, x, y, { allow }) → [{ x, y }, …] the waypoints from n to (x, y) round everything (string-pulled).
//     A target inside something → the nearest reachable point beside it (logged in nav.audit), unless `allow` names it
//     (a cat INTO a bush: allow "bush3" / "bush" / ["bush3", …] / true): then the last leg goes straight in.
//   nav.walk(n, x, y, { allow }) → nav.route, or (C11.4) along a route drawn on the map (L.routes) when one fits the trip:
//     its own or anyone's, starting near n and ending near (x, y); legs something blocks are walked round, else dropped
//   nav.toward(n, x, y, now) → the point to head for NOW when chasing something that moves (Pip, a butterfly, the
//     other cat): the target itself while the straight line is clear, else the next waypoint of a route round things.
//     The route is kept (n._navF) and only re-planned when the target has moved off, it bumped into something, or
//     it's 2 s old (and never more than every 0.3 s). A walker that steps toward this each frame never gets stuck on a bush.
//   nav.tick(n, dt) → the safety net, once a frame per character (after its job ran): pushes the feet back out of
//     anything it walked into (sliding along it). Never applied while n is exempt (see exempt()) or to what n.navAllow names.
//   nav.radius(n) → { rx, ry } the feet's half-size (people 4 × 2, Biscuit 6 × 3, the cats 3 × 1.5; n.navR overrides)
//   nav.free(x, y, n) · nav.overlaps(n) (what n's feet overlap now, minus the allowed) · nav.add(rect) / nav.remove(id)
//   nav.stats { pushes, byId, maxPush, routes, ms } · nav.audit [{ who, x, y, hit, to }] (targets that were inside
//   something, and where they went) · nav.log (the last 200 safety-net pushes) · nav.version (bumps on a rebuild)
//   nav.debug(n) → { obstacles, cell, ox, oy, W, H, blocked (n's body-size grid), paths (the last route per character) }
// The porch is its own level: the rail along its front (open at the steps) and its two ends close it off, so anyone
// walking (people, the dog; the cats when they don't leap the rail with their own leap) goes by the steps. Indoors is
// never walked here (n.inside: moveIn's floor line); the house's footprint only opens at the door (L.doorPt).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---- the footprints (world px), from the layout. Each { id, kind, x0, x1, y0, y1 } is the ground the thing stands on
  function footprints(L, s, bowls) {
    const S = (v) => v * s, out = [];
    const R = (id, kind, x0, x1, y0, y1) => { if ([x0, x1, y0, y1].every(Number.isFinite) && x1 > x0 && y1 > y0) out.push({ id, kind, x0, x1, y0, y1 }); };
    const box = (id, kind, p, hw, up, down) => p && R(id, kind, p.x - S(hw), p.x + S(hw), p.y - S(up), p.y + S(down));
    const H = L.house, P = L.porch, St = L.steps, B = L.bounds;
    if (H) {
      // the cottage, from its back wall to its front. Its front is the wall itself: the door (L.doorPt, on the porch boards
      // just in front of it) is the only way in or out. (The back meadow behind it used to be closed off, hidden behind the
      // roof; since Oct 2026 it's the back yard, walked round both sides and seen through the peek window:
      // shared/village-seethrough.js)
      R("house", "house", H.x0, H.x1, H.back, H.front);
    }
    // the back yard's things (L.backYard: the woodpile, the chopping block, the rain barrel; w × d footprints, y = the front)
    (L.backYard ?? []).forEach((b, i) => R("back" + i, "backYard", b.x - b.w / 2, b.x + b.w / 2, b.y - b.d, b.y));
    if (P && St) {
      // the porch: its rail along the front edge (open at the steps) and its two ends against the house's corners
      R("railL", "rail", P.x0 - S(4), St.x0, P.y1 - S(1), P.y1 + S(1));
      R("railR", "rail", St.x1, P.x1 + S(4), P.y1 - S(1), P.y1 + S(1));
      if (H) { R("porchEndL", "porchEnd", H.x0 - S(2), P.x0, P.y0, P.y1 + S(1)); R("porchEndR", "porchEnd", P.x1, H.x1 + S(2), P.y0, P.y1 + S(1)); }
      // the woodpile at the porch's left end (split logs stacked in front of it, end grain out)
      if (H) R("woodpile", "woodpile", H.x0 - S(6), H.x0 + S(23), P.y1 + S(0.5), P.y1 + S(4.5));
    }
    // the two rocking chairs (runners ±8 wide, a little deeper behind the seat than in front) and the banjo by GrandPip's
    box("chair", "chair", L.chair, 8, 5, 3);
    box("momChair", "chair", L.momChair, 8, 5, 3);
    box("banjo", "banjo", L.banjoSpot, 3, 1.5, 0.5);
    if (L.garden) R("garden", "garden", L.garden.x0, L.garden.x1, L.garden.y0, L.garden.y1);
    // Biscuit's dog house (whenever the layout has one) and his water bowl beside it
    const D = L.dogHouse;
    if (D && D.w) {
      R("dogHouse", "dogHouse", D.x - D.w / 2, D.x + D.w / 2, D.back ?? (D.front - (D.d ?? S(30))), D.front - S(1));
      if (D.bowl) box("waterBowl", "bowl", D.bowl, 5.5, 4, 0.5);
    }
    // the food bowls (the live ones if there are: they're where the art draws them)
    (bowls ?? L.bowls ?? []).forEach((b, i) => box("bowl" + i, "bowl", b, 5.5, 4, 0.5));
    // the yard fence: posts down its side and along its bottom, rails between (as both styles build it)
    if (L.fence) {
      const F = L.fence, pts = [];
      for (let y = F.y0; y <= F.y1; y += S(14)) pts.push({ x: F.x, y });
      for (let x = F.x + S(18); x <= F.x1; x += S(18)) pts.push({ x, y: F.yB });
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[i + 1];
        R("fencePost" + i, "fence", a.x - S(1.5), a.x + S(1.5), a.y - S(1.5), a.y + S(1));
        if (b && (b.x === a.x || b.y === a.y)) R("fence" + i, "fence", Math.min(a.x, b.x) - S(1), Math.max(a.x, b.x) + S(1), Math.min(a.y, b.y) - S(1), Math.max(a.y, b.y) + S(0.5));
      }
    }
    // the clothesline's two posts (the rope is overhead: walked under)
    if (L.line) { box("linePostL", "linePost", { x: L.line.x0, y: L.line.y }, 2, 1.5, 1); box("linePostR", "linePost", { x: L.line.x1, y: L.line.y }, 2, 1.5, 1); }
    // trunks (the oaks, the two fruit trees), bushes, the practice dummies
    (L.trees ?? []).forEach((t, i) => box("tree" + i, "tree", t, 5, 3, 2));
    box("appleTree", "tree", L.appleTree, 6, 5, 1);
    box("pearTree", "tree", L.pearTree, 6, 5, 1);
    (L.bushes ?? []).forEach((b, i) => box("bush" + i, "bush", b, 11, 4, 1));
    (L.dummies ?? []).forEach((d, i) => box("dummy" + i, "dummy", d, 4, 4, 0.5));
    // by the road: the signpost, the split-rail fence along the far verge, the stones
    const Rd = L.road;
    if (Rd) {
      if (Rd.sign) box("sign", "sign", Rd.sign, 2, 2, 1);
      if (Rd.fence) R("roadFence", "fence", Rd.fence.x0 - S(2), Rd.fence.x1 + S(2), Rd.fence.y - S(2), Rd.fence.y + S(1));
      (Rd.rocks ?? []).forEach((r, i) => R("rock" + i, "rock", r.x - r.r, r.x + r.r, r.y - S(2), r.y + S(0.5)));
    }
    // (C65) the map's water (bridges cut out) and low cliffs (steps cut out): strips 2 px deep, from shared/village-terrain.js
    for (const r of V.Terrain?.navRects?.(L) ?? []) R(r.id, r.kind, r.x0, r.x1, r.y0, r.y1);
    return out;
  }
  // what changes the map (a new dog house, moved bowls…): when this changes, everything is rebuilt
  function signature(L, bowls, extra) {
    const D = L.dogHouse;
    return JSON.stringify([L.house, L.porch, L.steps, L.chair, L.momChair, L.banjoSpot, L.garden, D && [D.x, D.front, D.back, D.w, D.d, D.bowl], L.fence, L.line,
      (bowls ?? L.bowls ?? []).map((b) => [b.x, b.y]), L.trees, L.bushes, L.dummies, L.appleTree, L.pearTree, L.road && [L.road.sign, L.road.fence, L.road.rocks], L.bounds, L.backYard, L.land?.key, extra]);
  }

  // does the segment a→b pass through the open rect (touching an edge or a corner doesn't count)? → the entry t, or -1
  function segHit(ax, ay, bx, by, x0, x1, y0, y1) {
    const dx = bx - ax, dy = by - ay, p = [-dx, dx, -dy, dy], q = [ax - x0, x1 - ax, ay - y0, y1 - ay];
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 4; k++) {
      if (p[k] === 0) { if (q[k] <= 0) return -1; continue; }
      const r = q[k] / p[k];
      if (p[k] < 0) { if (r > t1) return -1; if (r > t0) t0 = r; } else { if (r < t0) return -1; if (r < t1) t1 = r; }
    }
    return t1 - t0 > 1e-6 ? t0 : -1;
  }
  const allows = (allow, o) => allow === true || (allow != null && (Array.isArray(allow) ? allow.some((a) => a === o.id || a === o.kind) : allow === o.id || allow === o.kind));

  // ---- the unstick net (the owner, Oct 2026: "weird geometries that might form don't break things"). Whoever walks
  // (Pip indoors and out, the family, the dog, the cats) is watched: feet left inside a solid after the push-out, or
  // stuck (trying to move for 1.5 s with under 1 px of progress) with no way out in any direction, and they glide (never
  // jump: at most 1 px a frame) to the nearest free spot. A stuck walker with a way out gets a fresh route instead.
  // A position that turns NaN or Infinity goes back to its last good one. Each push-out is logged ONCE (the console and
  // the crash records as kind "geometry", at most a few a session, so a real crash is never pushed out of the list):
  // that's how bad geometry gets heard about. V.Nav.rescues: the list (tests read it); V.Nav.netOff = true: off (the
  // fuzz's --no-net, to see what the geometry does on its own).
  //   V.Nav.guard(o, dt, { tried, solid(x, y) → id | null, nearest(x, y) → { x, y } | null, who, where, s }) → true
  //   while it's gliding o out (the caller skips its own collision that frame)
  const rescues = [], said = new Set(); let logged = 0;
  const finite = (v) => typeof v === "number" && Number.isFinite(v);
  function report(kind, info) {
    const key = kind + "|" + info.who + "|" + info.where + "|" + Math.round(info.x / 8) + "," + Math.round(info.y / 8);
    if (rescues.length < 300) rescues.push({ kind, who: info.who, where: info.where, x: Math.round(info.x * 10) / 10, y: Math.round(info.y * 10) / 10, to: info.to ?? null, in: info.in ?? null });
    if (said.has(key)) return; said.add(key);
    const msg = `unstuck: ${info.who} ${kind === "nan" ? "had a broken position" : kind === "inSolid" ? "was inside " + (info.in || "something solid") : "was stuck with no way out"} at ${info.where} ${Math.round(info.x)}, ${Math.round(info.y)}${info.to ? ` (stepped to ${Math.round(info.to.x)}, ${Math.round(info.to.y)})` : ""}`;
    try { root.console?.warn?.("nav: " + msg); } catch { /* */ }
    if (logged < 4) { logged++; try { V.Crash?.record?.({ message: msg, stack: "" }, "geometry"); } catch { /* the net never throws */ } }
  }
  const PROBE = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071]];
  function guard(o, dt, F) {
    const k = F.s ?? 1, G = o._ug ??= { t: 0, tried: 0, x: o.x, y: o.y, gx: o.x, gy: o.y, glide: null };
    // NaN / Infinity: back to the last good spot
    if (!finite(o.x) || !finite(o.y)) {
      const bx = finite(G.gx) ? G.gx : 0, by = finite(G.gy) ? G.gy : 0;
      report("nan", { who: F.who, where: F.where, x: bx, y: by }); o.x = bx; o.y = by; if ("vx" in o) { o.vx = 0; o.vy = 0; } G.glide = null; G.t = 0; G.tried = 0;
      return false;
    }
    if (V.Nav.netOff) { G.gx = o.x; G.gy = o.y; return false; }
    // gliding out: toward the free spot, 60 px/s (a gentle slide, no flash)
    if (G.glide) {
      const g = G.glide, dx = g.x - g.cx, dy = g.y - g.cy, d = Math.hypot(dx, dy), st = 60 * k * dt;
      if (d <= st || (g.age += dt) > 3) { o.x = g.x; o.y = g.y; G.glide = null; G.x = o.x; G.y = o.y; G.t = 0; G.tried = 0; }
      else { g.cx += dx / d * st; g.cy += dy / d * st; o.x = g.cx; o.y = g.cy; }
      G.gx = o.x; G.gy = o.y; return true;
    }
    const start = (kind, what) => {
      const to = F.nearest(o.x, o.y); if (!to || !finite(to.x) || !finite(to.y)) return false;
      report(kind, { who: F.who, where: F.where, x: o.x, y: o.y, to, in: what });
      if (Math.hypot(to.x - o.x, to.y - o.y) < 0.05 * k) return false;
      G.glide = { x: to.x, y: to.y, cx: o.x, cy: o.y, age: 0 }; return true;
    };
    // feet still in something after the push-out
    const hit = F.solid(o.x, o.y);
    if (hit) { G.inT = (G.inT ?? 0) + dt; if (G.inT > 0.1 && start("inSolid", hit)) { G.inT = 0; return true; } }
    else G.inT = 0;
    // stuck: trying, and not getting anywhere
    G.tried += Math.max(0, F.tried ?? 0); G.t += dt;
    if (Math.hypot(o.x - G.x, o.y - G.y) >= 1 * k) { G.t = 0; G.tried = 0; G.x = o.x; G.y = o.y; }
    else if (G.t > 1.5) {
      const trying = G.tried > 4 * k; G.t = 0; G.tried = 0;
      if (trying) {
        o._navF = null; o.navBumped = (o.navBumped ?? 0) + 1;   // (a fresh route next time it asks)
        const way = PROBE.some(([a, b]) => !F.solid(o.x + a * 2 * k, o.y + b * 1.2 * k) && (!F.inBounds || F.inBounds(o.x + a * 2 * k, o.y + b * 1.2 * k)));
        // (no way out at all, or a way only round a pocket too small to get anywhere: a few cells walled in by pieces)
        if ((!way || F.pocket?.(o.x, o.y)) && start("trapped", null)) { G.gx = o.x; G.gy = o.y; return true; }
      }
    }
    G.gx = o.x; G.gy = o.y;
    return false;
  }

  function create({ L, s = 1, bowls = null, cell = 2 } = {}) {
    const C = cell * s, M = 0.5 * s;                  // the grid's cell; the clearance a planned path keeps
    const extra = [];
    const nav = { stats: { pushes: 0, byId: {}, maxPush: 0, routes: 0, ms: 0, astar: 0 }, audit: [], log: [], version: 0, paths: {} };
    let obs = [], sig = null, grids = new Map(), checkT = 0; const badSaid = new Set();
    const AREA = L.area ?? null, B = L.bounds, ox = B.x0, oy = B.y0, W = Math.ceil((B.x1 - B.x0) / C), Hh = Math.ceil((B.y1 - B.y0) / C), N = W * Hh;
    function refresh(force = false) {
      const bw = bowls?.(), sg = signature(L, bw, extra);
      if (!force && sg === sig) return;
      sig = sg; obs = footprints(L, s, bw).concat(extra); grids.clear(); nav.version++;
      // (a footprint with a coordinate that isn't a number — a broken piece's solid, an x of "abc" — is dropped and said
      // once: a NaN edge made the swept test hit at the start of every step, so Pip couldn't move sideways anywhere on
      // that floor (the broken-data test))
      const bad = obs.filter((o) => ![o.x0, o.x1, o.y0, o.y1].every((v) => typeof v === "number" && Number.isFinite(v)) || o.x1 < o.x0 || o.y1 < o.y0);
      if (bad.length) { obs = obs.filter((o) => !bad.includes(o)); for (const o of bad) if (!badSaid.has(o.id)) { badSaid.add(o.id); try { root.console?.warn?.(`nav: ${o.id ?? "a footprint"} skipped (its edges aren't numbers: ${[o.x0, o.y0, o.x1, o.y1].join(", ")})`); } catch { /* */ } } }
    }
    nav.obstacles = () => { refresh(); return obs; };
    nav.add = (r) => { nav.remove(r.id); extra.push({ kind: "extra", ...r }); refresh(true); };
    nav.addAll = (rs) => { for (const r of rs) { const i = extra.findIndex((q) => q.id === r.id); if (i >= 0) extra.splice(i, 1); extra.push({ kind: "extra", ...r }); } refresh(true); };
    nav.remove = (id) => { const i = extra.findIndex((r) => r.id === id); if (i >= 0) { extra.splice(i, 1); refresh(true); } };
    nav.radius = (n) => {
      if (n.navR) return n.navR;
      const k = n.id === "biscuit" ? [6, 3] : n.id === "patches" || n.id === "soot" ? [3, 1.5] : [4, 2];
      return { rx: k[0] * s, ry: k[1] * s };
    };
    // ---- the grid for one body size: a cell is blocked if any part of it is within the body's reach of a footprint
    function grid(rad) {
      refresh();
      const key = rad.rx + "," + rad.ry;
      let G = grids.get(key); if (G) return G;
      const blk = new Uint8Array(N), ex = rad.rx + M, ey = rad.ry + M;
      for (const o of obs) {
        const x0 = o.x0 - ex, x1 = o.x1 + ex, y0 = o.y0 - ey, y1 = o.y1 + ey;
        const i0 = Math.max(0, Math.floor((x0 - ox) / C)), i1 = Math.min(W - 1, Math.floor((x1 - ox) / C)), j0 = Math.max(0, Math.floor((y0 - oy) / C)), j1 = Math.min(Hh - 1, Math.floor((y1 - oy) / C));
        for (let j = j0; j <= j1; j++) { const cy0 = oy + j * C, cy1 = cy0 + C; if (!(cy1 > y0 && cy0 < y1)) continue;
          for (let i = i0; i <= i1; i++) { const cx0 = ox + i * C, cx1 = cx0 + C; if (cx1 > x0 && cx0 < x1) blk[j * W + i] = 1; } }
      }
      // connected areas (8-way, no cutting corners), so a target is only ever looked for where the walker can get to
      const comp = new Int32Array(N).fill(-1), q = new Int32Array(N); let nc = 0;
      for (let st = 0; st < N; st++) {
        if (blk[st] || comp[st] >= 0) continue;
        let h = 0, t = 0; q[t++] = st; comp[st] = nc;
        while (h < t) { const c = q[h++], i = c % W, j = (c - i) / W; eachNb(blk, i, j, (nb) => { if (comp[nb] < 0) { comp[nb] = nc; q[t++] = nb; } }); }
        nc++;
      }
      const size = new Int32Array(nc); for (let c = 0; c < N; c++) if (comp[c] >= 0) size[comp[c]]++;   // (each area's size: the unstick net never steps anyone into a pocket)
      G = { blk, comp, rad, key, size };
      grids.set(key, G); return G;
    }
    function eachNb(blk, i, j, f) {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W || b >= Hh) continue;
        const c = b * W + a; if (blk[c]) continue;
        if (di && dj && (blk[j * W + a] || blk[b * W + i])) continue;   // (no squeezing between two diagonal corners)
        f(c, di && dj ? 1.4142 : 1);
      }
    }
    const cellOf = (x, y) => { const i = Math.max(0, Math.min(W - 1, Math.floor((x - ox) / C))), j = Math.max(0, Math.min(Hh - 1, Math.floor((y - oy) / C))); return j * W + i; };
    const centre = (c) => { const i = c % W; return { x: ox + (i + 0.5) * C, y: oy + ((c - i) / W + 0.5) * C }; };
    // the free cell nearest (x, y) (in area `want`, if given): rings outward
    function nearest(G, x, y, want = -1) {
      const c0 = cellOf(x, y), i0 = c0 % W, j0 = (c0 - i0) / W;
      let best = -1, bd = Infinity;
      for (let r = 0; r < Math.max(W, Hh); r++) {
        for (let j = j0 - r; j <= j0 + r; j++) {
          if (j < 0 || j >= Hh) continue;
          const step = j === j0 - r || j === j0 + r ? 1 : 2 * r;
          for (let i = i0 - r; i <= i0 + r; i += Math.max(1, step)) {
            if (i < 0 || i >= W) continue;
            const c = j * W + i; if (G.blk[c] || (want >= 0 && G.comp[c] !== want)) continue;
            const p = centre(c), d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = c; }
          }
        }
        if (best >= 0 && r * C > bd + C) break;
      }
      return best;
    }
    // ---- A* (octile), typed arrays reused between calls
    const gS = new Float32Array(N), from = new Int32Array(N), seen = new Uint32Array(N), done = new Uint32Array(N);
    let gen = 0;
    const hp = new Int32Array(N * 4), hv = new Float32Array(N * 4);
    function astar(G, sc, gc) {
      gen++; nav.stats.astar++;
      const blk = G.blk, gi = gc % W, gj = (gc - gi) / W, D2 = Math.SQRT2;
      let hn = 0;
      const push = (c, f) => { let k = hn++; while (k > 0) { const p = (k - 1) >> 1; if (hv[p] <= f) break; hp[k] = hp[p]; hv[k] = hv[p]; k = p; } hp[k] = c; hv[k] = f; };
      const pop = () => { const top = hp[0], lc = hp[--hn], lf = hv[hn]; let k = 0; for (;;) { const a = 2 * k + 1; if (a >= hn) break; const b = a + 1, m = b < hn && hv[b] < hv[a] ? b : a; if (hv[m] >= lf) break; hp[k] = hp[m]; hv[k] = hv[m]; k = m; } hp[k] = lc; hv[k] = lf; return top; };
      const hf = (i, j) => { const dx = Math.abs(i - gi), dy = Math.abs(j - gj); return (dx + dy + (D2 - 2) * Math.min(dx, dy)) * 1.3; };   // (a little greedy: a third the search, and string-pulling evens out the path)
      seen[sc] = gen; gS[sc] = 0; from[sc] = -1; push(sc, hf(sc % W, (sc - sc % W) / W));
      while (hn > 0) {
        if (hn > hp.length - 8) return null;
        const c = pop();
        if (done[c] === gen) continue; done[c] = gen;
        if (c === gc) break;
        const i = c % W, j = (c - i) / W, gc0 = gS[c];
        for (let dj = -1; dj <= 1; dj++) {
          const b = j + dj; if (b < 0 || b >= Hh) continue;
          for (let di = -1; di <= 1; di++) {
            if (!di && !dj) continue;
            const a = i + di; if (a < 0 || a >= W) continue;
            const nb = b * W + a; if (blk[nb] || done[nb] === gen) continue;
            if (di && dj && (blk[j * W + a] || blk[b * W + i])) continue;
            const ng = gc0 + (di && dj ? D2 : 1);
            if (seen[nb] !== gen || ng < gS[nb] - 1e-6) { seen[nb] = gen; gS[nb] = ng; from[nb] = c; push(nb, ng + hf(a, b)); }
          }
        }
      }
      if (done[gc] !== gen) return null;
      const cells = []; for (let c = gc; c >= 0; c = from[c]) cells.push(c);
      return cells.reverse();
    }
    // ---- geometry: is the straight line clear for this body (ignoring `skip`)? is a point free?
    function clear(a, b, rad, skip, m = 0) {
      const ex = rad.rx + m, ey = rad.ry + m, lx = Math.min(a.x, b.x), hx = Math.max(a.x, b.x), ly = Math.min(a.y, b.y), hy = Math.max(a.y, b.y);
      for (const o of obs) {
        if (skip && skip(o)) continue;
        if (o.x1 + ex <= lx || o.x0 - ex >= hx || o.y1 + ey <= ly || o.y0 - ey >= hy) continue;
        if (segHit(a.x, a.y, b.x, b.y, o.x0 - ex, o.x1 + ex, o.y0 - ey, o.y1 + ey) >= 0) return false;
      }
      return true;
    }
    const inside = (p, o, rad, m = 0) => p.x > o.x0 - rad.rx - m && p.x < o.x1 + rad.rx + m && p.y > o.y0 - rad.ry - m && p.y < o.y1 + rad.ry + m;
    const hits = (p, rad, skip, m = 0) => obs.filter((o) => !(skip && skip(o)) && inside(p, o, rad, m));
    const anyHit = (p, rad, skip) => { for (const o of obs) if (!(skip && skip(o)) && inside(p, o, rad)) return true; return false; };
    nav.free = (x, y, n) => { refresh(); return hits({ x, y }, nav.radius(n)).length === 0; };
    nav.lineClear = (a, b, n) => { refresh(); return clear(a, b, nav.radius(n), ignoring(n)); };   // (C11.4: the map's route check)
    // a point pushed out of whatever it's in, by the shortest way (a few passes, for things side by side)
    function nudge(p, rad, skip) {
      const q = { x: p.x, y: p.y };
      for (let pass = 0; pass < 6; pass++) {
        const hs = hits(q, rad, skip, 0.01 * s); if (!hs.length) return q;
        const o = hs[0], e = 0.05 * s, x0 = o.x0 - rad.rx - e, x1 = o.x1 + rad.rx + e, y0 = o.y0 - rad.ry - e, y1 = o.y1 + rad.ry + e;
        const opts = [[q.x - x0, x0, q.y], [x1 - q.x, x1, q.y], [q.y - y0, q.x, y0], [y1 - q.y, q.x, y1]].sort((a, b) => a[0] - b[0]);
        // (the nearest side that isn't inside something else, if there is one)
        const ok = opts.find(([, x, y]) => !hits({ x, y }, rad, skip).length) ?? opts[0];
        q.x = ok[1]; q.y = ok[2];
      }
      return hits(q, rad, skip).length ? null : q;
    }
    // ---- a route for n to (x, y): waypoints (not n's own spot), round everything, string-pulled
    nav.route = (n, x, y, { allow = null } = {}) => {
      const t0 = (root.performance ?? Date).now();
      refresh(); nav.stats.routes++;
      const rad = nav.radius(n), a = { x: n.x, y: n.y }, goal = { x, y };
      // what n stands in already (getting up out of a chair, out of the dog house, out of a bush) doesn't stop it leaving
      const startIn = new Set(hits(a, rad).map((o) => o.id));
      const skipA = (o) => startIn.has(o.id) || allows(allow, o), skipG = (o) => allows(allow, o);
      const goalHits = hits(goal, rad, skipG);
      let end = goal;
      if (goalHits.length) {
        end = nudge(goal, rad, skipG);
        if (nav.audit.length < 400) nav.audit.push({ who: n.id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, hit: goalHits.map((o) => o.id).join(","), to: end && { x: Math.round(end.x * 10) / 10, y: Math.round(end.y * 10) / 10 }, t: Math.round(t0 / 100) / 10 });
      }
      let out;
      // (the straight line, if it's clear)
      if (end && clear(a, end, rad, skipA, M * 0.5)) out = [end];
      else {
        const G = grid(rad);
        let sc = cellOf(a.x, a.y); if (G.blk[sc]) sc = nearest(G, a.x, a.y);
        if (sc < 0) { out = [goal]; }
        else {
          const want = G.comp[sc], tgt = end ?? goal;
          let gc = cellOf(tgt.x, tgt.y); if (G.blk[gc] || G.comp[gc] !== want) gc = nearest(G, tgt.x, tgt.y, want);
          const cells = gc >= 0 ? astar(G, sc, gc) : null;
          if (!cells) out = end ? [end] : [goal];
          else {
            const seq = [a, ...cells.map(centre)], last = seq[seq.length - 1];
            // the very spot (or the spot pushed clear of what it was in), if it's in plain reach of the last cell
            if (end && (Math.hypot(end.x - last.x, end.y - last.y) < 0.01 || clear(last, end, rad, skipG))) seq.push(end);
            else if (allow && clear(last, goal, rad, skipG)) seq.push(goal);
            // string-pulling: from each point, straight on to the farthest one still in plain sight
            out = []; let i = 0;
            while (i < seq.length - 1) {
              let j = i + 1;
              while (j + 1 < seq.length && clear(seq[i], seq[j + 1], rad, i === 0 ? skipA : skipG, M * 0.5)) j++;
              out.push(seq[j]); i = j;
            }
          }
        }
      }
      // (into the thing it's allowed in: the last leg goes right in)
      if (allow && goalHits.length === 0 && hits(goal, rad).length && out.at(-1) !== goal) out.push(goal);
      nav.paths[n.id] = { from: a, pts: out.map((p) => ({ x: p.x, y: p.y })), t: t0 };
      nav.stats.ms += (root.performance ?? Date).now() - t0;
      return out;
    };
    // ---- (C11.4) a trip that follows a route drawn on the map (the Yard room's Draw a route, L.routes) when one fits:
    // a route given to n (who: its id) or to anyone (who: null; never Pip, who's walked by the player), starting near
    // where n stands and ending near where it's going (either way round unless oneWay). The joins at both ends and any
    // leg that something now stands across are walked round by the nav; a leg the nav can't get round drops the drawn
    // route for the plain one. No route drawn (the shipped map) → exactly nav.route. nav.stats.drawn / detours / dropped
    const FIT = 48 * s;
    nav.routeFor = (n, x, y) => {
      const R = L.routes; if (!Array.isArray(R) || !R.length || !n || n.id === "pip") return null;
      let best = null, bd = Infinity;
      for (const r of R) {
        if (!r || !Array.isArray(r.points) || r.points.length < 2 || (r.who && r.who !== n.id) || r.off || (r.when && root.Village?.Calendar?.fits && !root.Village.Calendar.fits(r.when))) continue;   // (C66: a route's when, its hours and seasons)
        const P = r.points, a = P[0], b = P[P.length - 1];
        const fw = Math.hypot(a.x - n.x, a.y - n.y) + Math.hypot(b.x - x, b.y - y), bw = r.oneWay ? Infinity : Math.hypot(b.x - n.x, b.y - n.y) + Math.hypot(a.x - x, a.y - y);
        const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) <= FIT, sc = (r.who ? 0 : 0.5) * s;   // (n's own route beats anyone's)
        if (near(a, n) && near(b, { x, y }) && fw + sc < bd) { bd = fw + sc; best = { r, pts: P }; }
        if (!r.oneWay && near(b, n) && near(a, { x, y }) && bw + sc < bd) { bd = bw + sc; best = { r, pts: P.slice().reverse() }; }
      }
      return best;
    };
    nav.walk = (n, x, y, { allow = null } = {}) => {
      const fit = nav.routeFor(n, x, y);
      if (!fit) return nav.route(n, x, y, { allow });
      refresh();
      const rad = nav.radius(n), skip = ignoring(n), st = nav.stats, out = [];
      let at = { x: n.x, y: n.y };
      const leg = (p, last) => {   // (straight if clear; else round what's there; null if the nav can't get there)
        if (clear(at, p, rad, skip, M * 0.5) && !hits(p, rad, skip).length) { out.push({ x: p.x, y: p.y }); at = p; return true; }
        const q = nav.route({ id: n.id, x: at.x, y: at.y, navR: n.navR, navGrace: n.navGrace }, p.x, p.y, { allow: last ? allow : null }), e = q[q.length - 1];
        if (!e || Math.hypot(e.x - p.x, e.y - p.y) > (last ? 14 * s : 6 * s)) return false;
        if (!last) st.detours = (st.detours ?? 0) + 1;
        out.push(...q.map((v) => ({ x: v.x, y: v.y }))); at = e; return true;
      };
      for (const p of fit.pts) if (!leg(p, false)) { st.dropped = (st.dropped ?? 0) + 1; return nav.route(n, x, y, { allow }); }
      if (!leg({ x, y }, true)) { st.dropped = (st.dropped ?? 0) + 1; return nav.route(n, x, y, { allow }); }
      st.drawn = (st.drawn ?? 0) + 1;
      nav.paths[n.id] = { from: { x: n.x, y: n.y }, pts: out.map((p) => ({ x: p.x, y: p.y })), t: (root.performance ?? Date).now(), route: fit.r.id };
      return out;
    };
    // ---- steering toward a moving target (see the header). Returns a reused point: read it, don't keep it
    const TW = { x: 0, y: 0 };
    nav.toward = (n, x, y, now = 0) => {
      refresh();
      const rad = nav.radius(n), skip = ignoring(n);
      TW.x = x; TW.y = y;
      if (clear(n, TW, rad, skip)) { if (n._navF) n._navF.pts = null; return TW; }
      let f = n._navF; if (!f) f = n._navF = { tx: 0, ty: 0, t: -1e9, b: 0, pts: null, i: 0 };
      const age = now - f.t, off = Math.hypot(x - f.tx, y - f.ty) > 6 * s, bumped = (n.navBumped ?? 0) !== f.b;
      if (!f.pts || ((off || bumped) && age > 0.3) || age > 2 || age < 0) {
        f.tx = x; f.ty = y; f.t = now; f.b = n.navBumped ?? 0; f.i = 0;
        f.pts = nav.route(n, x, y, { allow: n.navAllow ?? null });
      }
      const P = f.pts;
      while (f.i < P.length - 1 && Math.hypot(P[f.i].x - n.x, P[f.i].y - n.y) < 1.5 * s) f.i++;
      const q = P[f.i] ?? TW; TW.x = q.x; TW.y = q.y;
      return TW;
    };
    // ---- the unstick net's nearest free spot for n: the nearest grid cell clear for its body in an area of some size (not
    // a pocket a cell or two big), checked against the footprints themselves; null if there's none
    nav.nearestFree = (n, x = n.x, y = n.y) => {
      refresh();
      const rad = nav.radius(n), skip = ignoring(n), G = grid(rad);
      const q = nudge({ x, y }, rad, skip), inA = (p) => !AREA || (p.x >= AREA.x0 + rad.rx && p.x <= AREA.x1 - rad.rx && p.y >= AREA.y0 + rad.ry && p.y <= AREA.y1 - rad.ry);
      if (q && inA(q) && Math.hypot(q.x - x, q.y - y) < 3 * s) return q;   // (a small step out, by the nearest side)
      let best = null, bd = Infinity;
      const c0 = cellOf(x, y), i0 = c0 % W, j0 = (c0 - i0) / W, R = Math.ceil(48 * s / C);
      for (let j = Math.max(0, j0 - R); j <= Math.min(Hh - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(W - 1, i0 + R); i++) {
        const c = j * W + i; if (G.blk[c] || G.size[G.comp[c]] < 12) continue;
        const p = centre(c), d = Math.hypot(p.x - x, p.y - y); if (AREA && (p.x < AREA.x0 + rad.rx || p.x > AREA.x1 - rad.rx || p.y < AREA.y0 + rad.ry || p.y > AREA.y1 - rad.ry)) continue;
        if (d < bd && !anyHit(p, rad, skip)) { bd = d; best = p; }
      }
      return best ?? (q && inA(q) ? q : null);
    };
    const pocketOf = (rad) => (x, y) => { const G = grid(rad), c = cellOf(x, y); return !G.blk[c] && G.size[G.comp[c]] < 12; };
    const solidOf = (n, rad, skip) => (x, y) => { for (const o of obs) if (!skip(o) && x > o.x0 - rad.rx && x < o.x1 + rad.rx && y > o.y0 - rad.ry && y < o.y1 + rad.ry) return o.id ?? "something"; return null; };
    // the net for a walker the nav doesn't tick (the family indoors: shared/village-house.js): tried = how far its job
    // moved it this frame. → true while it glides out
    nav.watch = (n, dt, tried = 0, where = "") => {
      if (exempt(n) && !n.navWatch) return false;
      refresh(); const rad = nav.radius(n), skip = ignoring(n);
      return guard(n, dt, { s, tried, who: n.id ?? "someone", where: where || nav.where || "the yard", solid: solidOf(n, rad, skip), pocket: pocketOf(rad), nearest: (x, y) => nav.nearestFree(n, x, y), inBounds: (x, y) => x > B.x0 && x < B.x1 && y > B.y0 && y < B.y1 });
    };
    // ---- the safety net. Exempt: indoors, out of sight, sitting, in the dog house, up on the rail, in the air, or a
    // scripted placement that says so (n.navFree). n.navAllow names what it may be in (a cat hiding in a bush).
    // n.navGrace: what it was in when an exempt spell ended (the chair it got up from, the bush it came out of): it may
    // walk out of those, and they count again once it's clear of them.
    // (sitting down: the snap into the seat; core marks it with n.navAllow = "chair" too, this covers any other seat)
    const exempt = (n) => !n.visible || n.inside || n.seated || Boolean(n.den) || n.perch || n.zOver != null || Boolean(n.navFree) || n.act === "sitDown";
    nav.exempt = exempt;
    const ignoring = (n) => { const g = n.navGrace, al = n.navAllow; return (o) => (g && g.has(o.id)) || allows(al, o); };
    nav.overlaps = (n) => { refresh(); return exempt(n) ? [] : hits(n, nav.radius(n), ignoring(n)); };
    nav.ignores = (n, o) => ignoring(n)(o);   // (what n may stand in now: its allowed things, what it was in when an exempt spell ended)
    nav.tick = (n, dt) => {
      if ((checkT -= dt) <= 0) { checkT = 0.5; refresh(); }
      const rad = nav.radius(n), prev = n._navPrev ? n._navPrev : null;
      const pv = n._navPrev ??= { x: n.x, y: n.y };
      if (exempt(n)) { n._navEx = true; pv.x = n.x; pv.y = n.y; return; }
      // (just back from an exempt spell: what it's standing in now, it may walk out of)
      if (n._navEx) { n._navEx = false; const hs = hits(n, rad); n.navGrace = hs.length ? new Set(hs.map((o) => o.id)) : null; }
      if (n.navGrace) { for (const id of n.navGrace) { const o = obs.find((q) => q.id === id); if (!o || !inside(n, o, rad)) n.navGrace.delete(id); } if (!n.navGrace.size) n.navGrace = null; }
      if (!finite(n.x) || !finite(n.y) || (prev && (!finite(prev.x) || !finite(prev.y)))) { guard(n, dt, { s, who: n.id ?? "someone", where: nav.where || "the yard", solid: () => null, nearest: () => null }); n._navPrev = { x: n.x, y: n.y }; return; }
      const skip = ignoring(n), x0 = n.x, y0 = n.y;
      if (n._ug?.glide) { guard(n, dt, { s, who: n.id ?? "someone", where: nav.where || "the yard", solid: () => null, nearest: () => null }); pv.x = n.x; pv.y = n.y; return; }   // (gliding out of a bad spot)
      // a fast step straight through something (a run, a chase): stop where it went in, then slide along its face (a
      // jump of more than a stride in one frame is a scripted placement, not a step: only pushed out, below)
      const step = prev ? Math.hypot(n.x - prev.x, n.y - prev.y) : 0;
      // (n.navSlide, Pip: caught on a corner by a pixel or two — walking up past a post his feet overlap by 1.6 px, or
      // running along a wall into a sack that stands 0.4 px proud of it — he slides round it instead of stopping dead, at
      // no more than his own step, and only when he's pushing into the face, not sliding along it (a diagonal walk past
      // a corner keeps its way): the move fuzz's belltent and sheriff snags)
      const slideRound = (o, vert) => {
        const ax0 = o.x0 - rad.rx, ax1 = o.x1 + rad.rx, ay0 = o.y0 - rad.ry, ay1 = o.y1 + rad.ry;
        const lo = vert ? n.x - ax0 : n.y - ay0, hi = vert ? ax1 - n.x : ay1 - n.y, m = Math.min(lo, hi), lim = (vert ? 2.5 : 1.5) * s;
        const mv = Math.hypot(n.x - prev.x, n.y - prev.y) + Math.abs(vert ? (n.y - y0) : (n.x - x0));
        const along = Math.abs(vert ? x0 - prev.x : y0 - prev.y), into = Math.abs(vert ? y0 - prev.y : x0 - prev.x);
        if (m > 0 && m <= lim && mv > 0.05 * s && along < into * 0.5) {
          const k = Math.min(m + 0.02 * s, Math.max(0.3 * s, mv)), sx = vert ? (lo < hi ? -k : k) : 0, sy = vert ? 0 : (lo < hi ? -k : k);
          if (!anyHit({ x: n.x + sx, y: n.y + sy }, rad, (q) => q === o || skip(q))) { n.x += sx; n.y += sy; }
        }
      };
      let swept = null;
      if (prev && step > 0 && step < 16 * s) {
        let tb = 2, hit = null;
        for (const o of obs) {
          if (skip(o) || inside(prev, o, rad)) continue;
          const t = segHit(prev.x, prev.y, n.x, n.y, o.x0 - rad.rx, o.x1 + rad.rx, o.y0 - rad.ry, o.y1 + rad.ry);
          if (t >= 0 && t < tb) { tb = t; hit = o; }
        }
        if (hit) {
          const ex = prev.x + (n.x - prev.x) * tb, ey = prev.y + (n.y - prev.y) * tb;
          const side = Math.abs(ey - (hit.y0 - rad.ry)) < 1e-3 * s || Math.abs(ey - (hit.y1 + rad.ry)) < 1e-3 * s;   // (came in through its top or bottom face)
          if (side) { n.y = ey; } else { n.x = ex; }
          if (n.navSlide) slideRound(hit, side);   // (stopped at its face by the sweep: the same corner slide)
          swept = hit.id; nav.stats.byId[hit.id] = (nav.stats.byId[hit.id] ?? 0) + 1;
        }
      }
      // whatever it's still in: out by the side it came from (or the shortest way)
      for (let pass = 0; pass < 4; pass++) {
        if (!anyHit(n, rad, skip)) break;
        for (const o of obs) {
          if (skip(o)) continue;
          if (!inside(n, o, rad)) continue;
          const ax0 = o.x0 - rad.rx, ax1 = o.x1 + rad.rx, ay0 = o.y0 - rad.ry, ay1 = o.y1 + rad.ry;
          if (prev && !inside(prev, o, rad)) {
            if (prev.y <= ay0) n.y = ay0; else if (prev.y >= ay1) n.y = ay1; else if (prev.x <= ax0) n.x = ax0; else n.x = ax1;
            // (n.navSlide, Pip: caught on a corner by a pixel or two — walking up past a post his feet overlap by 1.6 px —
            // he slides round it instead of stopping dead, at no more than his own step: the move fuzz's belltent snag)
            if (n.navSlide) slideRound(o, prev.y <= ay0 || prev.y >= ay1);
          } else {
            const dl = n.x - ax0, dr = ax1 - n.x, du = n.y - ay0, dd = ay1 - n.y, m = Math.min(dl, dr, du, dd);
            if (m === dl) n.x = ax0; else if (m === dr) n.x = ax1; else if (m === du) n.y = ay0; else n.y = ay1;
          }
          nav.stats.byId[o.id] = (nav.stats.byId[o.id] ?? 0) + 1;
        }
      }
      const pushed = Math.hypot(n.x - x0, n.y - y0);
      if (pushed > 1e-6) {
        nav.stats.pushes++; nav.stats.maxPush = Math.max(nav.stats.maxPush, pushed); n.navBumped = (n.navBumped ?? 0) + 1;
        nav.log.push({ who: n.id, act: n.act, job: n.jobName, from: { x: Math.round(x0 * 10) / 10, y: Math.round(y0 * 10) / 10 }, to: { x: Math.round(n.x * 10) / 10, y: Math.round(n.y * 10) / 10 }, swept, d: Math.round(pushed * 100) / 100 });
        if (nav.log.length > 200) nav.log.shift();
      }
      // the unstick net: still in something after all that, or stuck with no way out (see guard, above)
      if (!n.navNoNet) guard(n, dt, { s, tried: step < 16 * s ? step : 0, who: n.id ?? "someone", where: nav.where || "the yard", solid: solidOf(n, rad, skip), pocket: pocketOf(rad), nearest: (x, y) => nav.nearestFree(n, x, y), inBounds: (x, y) => x > B.x0 && x < B.x1 && y > B.y0 && y < B.y1 });
      n._navPrev.x = n.x; n._navPrev.y = n.y;
    };
    // for a debug overlay: the footprints, and the body-size grid's blocked cells
    nav.debug = (n) => { refresh(); const G = n ? grid(nav.radius(n)) : null; return { obstacles: obs, cell: C, ox, oy, W, H: Hh, blocked: G?.blk ?? null, paths: nav.paths }; };
    refresh(true);
    nav.warm = () => { for (const k of [[4, 2], [6, 3], [3, 1.5]]) grid({ rx: k[0] * s, ry: k[1] * s }); };
    return nav;
  }
  // an indoor floor (shared/village-house.js): no yard at all, just its walls and furniture as rects (interior px)
  // (area: the floor itself, where the unstick net may put someone: never out past the walls, into the margin round them)
  function createIndoor({ bounds, rects = [], cell = 2, area = null } = {}) { const nav = create({ L: { bounds, area: area ?? { x0: bounds.x0 + 12, y0: bounds.y0 + 12, x1: bounds.x1 - 12, y1: bounds.y1 - 12 } }, s: 1, cell }); nav.addAll(rects); return nav; }
  // a wobble's spring (a hit dummy, a shaken fruit tree, a bumped oak: o.wobble, o.wv), stepped stably for ANY dt. The
  // renderers tick it with the time since their last picture, which a test's fast-forward (game.drawEvery 12: 0.2 s and
  // more) makes long: one explicit step of k 80, c 6 at 0.2 s multiplies the wobble by -2.5 a picture, and ~40 pictures
  // later a tree crown's edge was 10^17 px off (the 2D hang, env.canopyTop). In steps of 1/60 s at most (≤ 1 s of them);
  // a wobble that isn't a number goes back to rest.
  function spring(o, k, c, dt) {
    if (!o) return;
    let w = Number.isFinite(o.wobble) ? o.wobble : 0, v = Number.isFinite(o.wv) ? o.wv : 0;
    const T = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 0, n = Math.ceil(T * 60 - 1e-6), h = n ? T / n : 0;
    for (let i = 0; i < n; i++) { v += (-w * k - v * c) * h; w += v * h; }
    if (!(Math.abs(w) < 1e3) || !(Math.abs(v) < 1e5)) { w = 0; v = 0; }
    o.wobble = w; o.wv = v;
  }
  V.Nav = { create, createIndoor, footprints, segHit, guard, rescues, report, spring, netOff: false };
})(typeof window !== "undefined" ? window : globalThis);
