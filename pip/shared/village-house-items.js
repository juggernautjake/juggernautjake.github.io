// Pip's Homestead: things Pip brings into the cottage and puts down (shared/village-house.js). Whatever he drops or puts
// down indoors (Q / drop from the satchel, put down from his hands, thrown) stays exactly where he left it, on that
// floor, saved across reloads; a long thing (the club, the bow, the shovel, Dawnbringer, a stick) LEANS against the
// nearest bed, chest or wall instead of lying on the floor (stood up on its end, tipped toward what it leans on). It's
// an ordinary world thing (engine/interact.js), so E picks it up again (village-house: "pickIn").
//   house.items = Village.HouseItems.install(game, house) → { tick(dt), ents(Rd, floor, push), list() }
// Save: localStorage "pip-village-house-items" [{ k, v, sp, f, x, y }] (interior px; at most 40).
// Both styles draw it here (village-house-draw.js calls ents): the 3D style the thing's own prop sprite (Pip.Props), the
// 2D style the same sprite at the 2D zoom (×0.6, nearest), cached per style and kind (bounded).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-house-items", MAX = 40;
  const LONG = new Set(["club", "bow", "shovel", "sword", "stick", "fishingRod"]);
  const LEAN_ON = /bed|chest|trunk|seaTrunk|cradle|dresser|wardrobe|armoire|bookshelf|desk|hutch|pieSafe|pie_safe|pantryShelves|pantry_shelves|drawers|linen_press|piano|icebox/;   // (the furniture library's names too)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };

  function install(game, house) {
    const { world } = game, H = V.House, W = H.W;
    if (!world || !H) return null;
    const P = root.Pip;
    const pickable = (o) => (o.actions ?? P?.Interact?.KINDS?.[o.kind]?.actions ?? []).includes?.("pickUp");
    const floorOf = (o) => { for (const F of house.FLOORS) { const oy = H.OYS[F.id]; if (o.x > H.OX - 30 && o.x < H.OX + W + 30 && o.y > oy - 40 && o.y < oy + F.D + 30) return F.id; } return -1; };

    // ---- where a long thing leans: the nearest bed / chest / big piece (its side or its front), else the nearest wall
    function leanFor(f, x, y) {
      const F = house.FLOORS[f]; let best = null;
      const consider = (d, r) => { if (d < 22 && (!best || d < best.d)) best = { d, ...r }; };
      for (const it of F.items) {
        if (!LEAN_ON.test(it.n ?? "") || it.on || it.decal || (it.z != null && !it.wallOn)) continue;
        const r = house.footOf(f, it.id); if (!r) continue;
        const dl = r.x0 - x, dr = x - r.x1, df = y - r.y1, inY = y >= r.y0 - 2 && y <= r.y1 + 4, inX = x >= r.x0 - 2 && x <= r.x1 + 2;
        // (against a side: stood at its front corner, so it's seen leaning on it, not hidden behind it)
        if (dl >= -1 && inY) consider(dl - 4, { x: r.x0 - 1.5, y: r.y1 + 0.8, tilt: 0.3 });
        if (dr >= -1 && inY) consider(dr - 4, { x: r.x1 + 1.5, y: r.y1 + 0.8, tilt: -0.3 });
        if (df >= -1 && inX) consider(df - 4, { x: clamp(x, r.x0 + 4, r.x1 - 4), y: r.y1 + 1.5, tilt: x < (r.x0 + r.x1) / 2 ? 0.2 : -0.2 });
      }
      consider(y, { x, y: 3.5, tilt: 0.16 });
      consider(x, { x: 4, y, tilt: -0.3 }); consider(W - x, { x: W - 4, y, tilt: 0.3 });
      for (const w of F.walls) if (w.kind === "v" && y > w.y0 && y < w.y1) { const d = x - w.x0; if (Math.abs(d) < 22) consider(Math.abs(d), { x: w.x0 + (d >= 0 ? 4 : -4), y, tilt: d >= 0 ? -0.3 : 0.3 }); }
      return best ? { x: best.x, y: best.y, tilt: best.tilt } : null;
    }
    // ---- a thing put down indoors: out of the furniture, on this floor's map; a long one stood up against something
    function settle(o, f) {
      const F = house.FLOORS[f], p = house.freeNear(f, clamp(o.x - H.OX, 6, W - 6), clamp(o.y - H.OYS[f], 4, F.D - 3));
      o.lean = LONG.has(o.kind) ? leanFor(f, p.x, p.y) : null;
      const q = o.lean ?? p;
      o.x = H.OX + q.x; o.y = H.OYS[f] + q.y; o.z = 0;
      o._hin = f + ":" + Math.round(o.x) + ":" + Math.round(o.y);
    }
    // ---- back where he left them (a reload)
    let loaded = false;
    function load() {
      loaded = true;
      for (const s of store.get(KEY, []) ?? []) {
        if (!s || !(s.f === 0 || s.f === 1) || !s.k) continue;
        try { const o = world.add({ kind: s.k, x: H.OX + s.x, y: H.OYS[s.f] + s.y }); if (s.v) o.variant = s.v; if (s.sp) o.species = s.sp; } catch { /* a kind that isn't in the game any more */ }
      }
    }
    let t = 0, sig = null;
    const api = {
      tick(dt) {
        if (!loaded) load();
        if ((t -= dt) > 0) return; t = 0.4;
        const out = [];
        for (const o of world.all()) {
          if (o.held || o.falling || o.thrown && (o.z ?? 0) > 0.5 || (o.z ?? 0) > 0.5 || o.kind === "indoorSeat" || !pickable(o)) continue;
          const f = floorOf(o); if (f < 0) continue;
          if (o._hin !== f + ":" + Math.round(o.x) + ":" + Math.round(o.y)) settle(o, f);
          if (out.length < MAX) out.push({ k: o.kind, v: o.variant ?? null, sp: o.species ?? null, f, x: Math.round(o.x - H.OX), y: Math.round(o.y - H.OYS[f]) });
        }
        const s = JSON.stringify(out); if (s !== sig) { sig = s; store.set(KEY, out); }
      },
      list: () => store.get(KEY, []),
      // depth-sorted draw entities for the things on this floor (village-house-draw.js)
      ents(Rd, f, push) {
        const oy = H.OYS[f];
        for (const o of world.all()) {
          if (o.held || o.kind === "indoorSeat" || !pickable(o) || floorOf(o) !== f) continue;
          push({ y: o.y - oy + (o.lean ? 0.2 : 0), d: () => drawItem(Rd, o) });
        }
      },
      leanFor,
    };
    // ---- the picture: the prop sprite (3D), shrunk to the 2D zoom for the 2D style
    const cache = new Map();
    function art(style, key) {
      const ck = style + "|" + key; if (cache.has(ck)) return cache.get(ck);
      let out = null;
      const sp = P?.Props?.sprite?.(key);
      if (sp && root.document) {
        const c3 = P.Props.toCanvas(sp);
        if (style === "2d") {
          // (each 2D pixel takes the commonest colour under it, the 3D outline left out; then the 2D ink round it)
          const k = 0.6, W2 = Math.max(1, Math.round(sp.w * k)) + 2, H2 = Math.max(1, Math.round(sp.h * k)) + 2, src = sp.px;
          const c = document.createElement("canvas"); c.width = W2; c.height = H2; const g = c.getContext("2d"), id = g.createImageData(W2, H2), d32 = new Uint32Array(id.data.buffer), on = new Uint8Array(W2 * H2);
          const s32 = new Uint32Array(src.buffer, src.byteOffset, sp.w * sp.h);
          let outC = 0; { const n = new Map(); for (let i = 0; i < s32.length; i++) { const v = s32[i]; if (v >>> 24) n.set(v, (n.get(v) ?? 0) + 1); } let edge = new Map(); for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) { const v = s32[y * sp.w + x]; if (!(v >>> 24)) continue; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const xx = x + a, yy = y + b; return xx < 0 || yy < 0 || xx >= sp.w || yy >= sp.h || !(s32[yy * sp.w + xx] >>> 24); }); if (nb) edge.set(v, (edge.get(v) ?? 0) + 1); } let bw = 0; for (const [v, m] of edge) if (m > bw) { bw = m; outC = v; } }
          for (let Y = 0; Y < H2 - 2; Y++) for (let X = 0; X < W2 - 2; X++) {
            const vote = new Map(); let tot = 0, cells = 0;
            for (let y = Math.floor(Y / k); y < Math.min(sp.h, Math.floor((Y + 1) / k)); y++) for (let x = Math.floor(X / k); x < Math.min(sp.w, Math.floor((X + 1) / k)); x++) { cells++; const v = s32[y * sp.w + x]; if (!(v >>> 24)) continue; tot++; if (v !== outC) vote.set(v, (vote.get(v) ?? 0) + 1); }
            if (!tot || tot < cells * 0.3 || !vote.size) continue;
            let best = 0, bn = -1; for (const [v, m] of vote) if (m > bn) { bn = m; best = v; }
            const i = (Y + 1) * W2 + X + 1; d32[i] = best; on[i] = 1;
          }
          const INK = 0xff241c2a;   // #2a1c24 (ABGR)
          for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = y * W2 + x; if (on[i]) continue; if ((x > 0 && on[i - 1]) || (x < W2 - 1 && on[i + 1]) || (y > 0 && on[i - W2]) || (y < H2 - 1 && on[i + W2])) d32[i] = INK; }
          g.putImageData(id, 0, 0);
          out = { c, ax: Math.round(sp.ax * k) + 1, ay: Math.round(sp.ay * k) + 1 };
        } else out = { c: c3, ax: sp.ax, ay: sp.ay };
      }
      cache.set(ck, out); if (cache.size > 32) cache.delete(cache.keys().next().value);
      return out;
    }
    function drawItem(Rd, o) {
      const a = art(Rd.style, P?.Props?.key?.(o) ?? o.kind); if (!a) return;
      const g = Rd.ctx, X = Rd.sx(o.x), Y = Rd.sy(o.y) - Math.round((o.z ?? 0) * Rd.k);
      g.save(); g.imageSmoothingEnabled = false;
      if (o.lean) {
        // stood on its end: a lying-down sprite (wider than tall: the club, the shovel) turned upright, its butt on the
        // floor; an upright one (the bow) just tipped
        const long = a.c.width >= a.c.height;
        g.fillStyle = "rgba(20,20,30,.22)"; g.fillRect(X - 3, Y - 1, 6, 2);
        g.translate(X, Y); g.rotate((long ? -Math.PI / 2 : 0) + o.lean.tilt);
        if (long) g.drawImage(a.c, -1, -Math.round(a.c.height / 2)); else g.drawImage(a.c, -Math.round(a.c.width / 2), -a.c.height + 1);
      } else {
        g.fillStyle = "rgba(20,20,30,.22)"; g.fillRect(X - 4, Y - 1, 8, 2);
        g.drawImage(a.c, X - a.ax, Y - a.ay);
      }
      g.restore();
    }
    return api;
  }
  V.HouseItems = { install, LONG };
})(typeof window !== "undefined" ? window : globalThis);
