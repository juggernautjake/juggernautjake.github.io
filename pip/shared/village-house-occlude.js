// Pip's Homestead: what gets out of the way indoors (room-aware occlusion for shared/village-house-draw.js, both styles).
// The owner: "Whenever Pip goes into a room, if there is anything in front of it that would block the view, that
// disappears so that we have full view of the room Pip is currently in."
//
// How it works (data-driven, so the map editor can reuse it):
//  - Every floor gets an OCCLUDER TABLE once (world px, from the 3D sprites so both styles agree 1:1): each tall piece,
//    each wall run (the knee walls between a back and a front room, the full-height walls' cut tops), the front windows'
//    ghosts. A record says where it stands (its room), the screen area it covers (x0 … x1, and v0 … v1 = the screen rows
//    in floor-y units: v = y − z − height) and how it fades (lo: its faded opacity, stub: the solid cut-away base, world px).
//  - Pip's ROOM (with a little hysteresis so a doorway never flickers): when it changes, every record that stands IN FRONT
//    of that room (south of its back edge, not in it) and covers its floor or back wall on screen gets the target `lo`
//    (looked up once per room, cached); everything else is 1. The current room stays fully opaque.
//  - Opacities ease to their targets over FADE_S (0.25 s) on the shared clock (game.t), so crossing a doorway is a smooth
//    swap, never a pop; the room glow (house.lights) cross-fades the same way (room()).
//  - Per asset (Village.Interior meta) or per placed item (it.*), all optional:
//      occluder: true | false   can it hide a room (default: it.tall, or the piece stands ≥ 40 px above the floor, or it
//                               hangs from the ceiling)
//      fadeH:    world px       the solid base that stays when it fades — the cut-away stub (default: hung pieces 0, floor
//                               pieces min(14, 30 % of their height))
//      fadeTo:   0 … 1          its opacity while it's out of the way (default 0.2; walls 0.35)
//      hides:    [roomIds]      (P9, map editor: the piece's "hides" list) exactly the rooms it gets out of the way for
//  Per ROOM (the map editor's room "Getting out of the way": compiled as the room rect's occ, only when set):
//      fadeFront: false          nothing fades for this room;  alpha: 0 … 1  the faded opacity for this room (pieces with
//      their own fadeTo keep theirs);  dim: 0 … 0.6  how much the OTHER rooms dim while Pip's in this one (the floor's
//      occ.dim is the default; 0, the farmhouse's, draws nothing). The dim slides: each room's dim eases over FADE_S, so
//      the old room darkens while the new one clears (never two rooms fully dimmed at once).
//  Village.HouseOcclude = { begin(Rd, floor, ghost) → O, room(house, game), table(house, floor), FADE_S }
//    O.a(id, extraTarget?) → this frame's opacity of a record (eased once per frame), O.stub(id), O.rec(id)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const WALL_Z = 64, KNEE = 14, FADE_S = 0.25, BACK_UP = 34;   // (BACK_UP: how far a front room's contents rise above its back edge)
  const tables = new Map();    // floor id → { recs: Map(id → rec), byRoom: Map(roomId → Map(id → target)) }
  const alpha = new Map();     // floor|id → eased opacity (bounded: one per record, ≤ a few hundred)
  let cur = null;              // { f, id, prev, t0 } Pip's room
  let lastT = null, dtNow = 0, frameT = null;
  const stamp = new Map();     // floor|id → the frame it was last eased (once per frame)

  function sprite3(it) {
    const st = typeof it.st === "function" ? undefined : it.st;
    try { return V.Interior?.get?.("3d", it.vn ?? it.n, st, it.rot) ?? null; } catch { return null; }
  }
  // how tall a wall stands: the outside walls (x 0 and x W) full height, the inside walls cut low (the dollhouse view:
  // they read as walls — a cap and a cut end — without hiding the room behind them). Shared with village-house-draw.js
  function wallH(F, w) { const W = F.W ?? 320; return w.kind === "v" && w.x0 > 0 && w.x0 < W && !F.fullWalls ? (F.lowZ ?? 16) : w.kind === "knee" ? KNEE : (F.wallZ ?? WALL_Z); }
  function roomOf(F, x, y) { return F.rooms.find((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1) ?? null; }
  // the occluder table of one floor (built once; the 3D sprites are in world px)
  function table(house, f) {
    let T = tables.get(f); if (T) return T;
    const F = house.FLOORS[f]; if (!F || !V.Interior?.sprites?.["3d"]) return null;
    const recs = new Map(), WZ = F.wallZ ?? WALL_Z;
    for (const it of F.items) {
      if (it.decal || it.on) continue;
      const s = sprite3(it); if (!s?.c) continue;
      const hung = it.z != null && !it.wallOn, x = it.x, y = hung ? it.y ?? 0 : it.y, z = hung ? it.z : 0;
      const depth = s.solid && typeof s.solid.y0 === "number" ? -s.solid.y0 : 0, standH = hung ? s.c.height : s.ay - depth;
      const overhead = s.mount === "overhead" || it.overhead;
      const occ = it.occluder ?? s.occluder ?? (Boolean(it.tall) || (hung ? overhead && it.y != null : standH >= 40));
      if (!occ) continue;
      const v0 = y - z - s.ay, r = roomOf(F, x, Math.max(0.5, y - 2));
      recs.set(it.id, { id: it.id, kind: "piece", room: r?.id ?? null, x0: x - s.ax, x1: x - s.ax + s.c.width, v0, v1: v0 + s.c.height, yb: y,
        lo: it.fadeTo ?? s.fadeTo ?? 0.2, own: it.fadeTo != null, only: Array.isArray(it.hides) ? it.hides : null, stub: it.fadeH ?? s.fadeH ?? (hung ? 0 : Math.min(KNEE, Math.round(standH * 0.3))) });
    }
    F.walls.forEach((w, i) => {
      if (w.kind === "knee") { const r = roomOf(F, (w.x0 + w.x1) / 2, w.y0 + 3); recs.set("wall:" + i, { id: "wall:" + i, kind: "wall", room: r?.id ?? null, x0: w.x0, x1: w.x1, v0: w.y0 - KNEE - 4, v1: w.y0 + 4, yb: w.y0 + 3, lo: w.fadeTo ?? 0.35, stub: 0 }); }
      else if (w.kind === "v") recs.set("wall:" + i, { id: "wall:" + i, kind: "wall", room: null, x0: w.x0 - 3, x1: w.x0 + 3, v0: w.y0 - wallH(F, w), v1: w.y1, yb: w.y1, lo: w.fadeTo ?? 0.35, stub: 0 });
    });
    (F.ghosts ?? []).forEach((g, i) => {
      const s = V.Interior?.get?.("3d", g.n, "day"); const w = s?.c?.width ?? 48, h = s?.c?.height ?? 38, ay = s?.ay ?? h;
      recs.set("ghost:" + i, { id: "ghost:" + i, kind: "ghost", room: null, x0: g.x - w / 2, x1: g.x + w / 2, v0: F.D - 22 - ay, v1: F.D - 22 - ay + h, yb: F.D + 1, lo: 0.3, stub: 0 });
    });
    T = { recs, byRoom: new Map() }; tables.set(f, T);
    return T;
  }
  // does a record hide room `id` (any of its rects): it stands in front of the room's back edge, isn't in it, and covers
  // its floor or (back row) its back wall on screen
  function hides(rec, F, id) {
    if (rec.room === id) return false;
    if (rec.only) return rec.only.includes(id);
    for (const r of F.rooms) {
      if (r.id !== id) continue;
      const ox = Math.min(rec.x1, r.x1 - 3) - Math.max(rec.x0, r.x0 + 3);
      const top = r.y0 - (r.y0 <= 0 ? (F.wallZ ?? WALL_Z) : BACK_UP), ov = Math.min(rec.v1, r.y1) - Math.max(rec.v0, top);
      if (ox >= 6 && ov >= 4 && rec.yb > r.y0 + 2) return true;
    }
    return false;
  }
  function targets(house, f, id) {
    const T = table(house, f); if (!T) return null;
    let m = T.byRoom.get(id);
    if (!m) {
      m = new Map(); const F = house.FLOORS[f], ro = roomOcc(F, id);
      if (ro.fadeFront !== false) for (const rec of T.recs.values()) if (hides(rec, F, id)) m.set(rec.id, ro.alpha != null && !rec.own && rec.kind !== "wall" ? ro.alpha : rec.lo);
      T.byRoom.set(id, m);
    }
    return m;
  }
  // a room's own settings (any of its rects), the floor's as the default for dim
  function roomOcc(F, id) { const q = {}; for (const r of F.rooms) if (r.id === id && r.occ) Object.assign(q, r.occ); return q; }
  // the other rooms' dim while Pip's in room `id` (0: none, the default)
  // (Rooms & lighting, 2026-10-07: HouseOcclude.dimMode = { on, strength } from Village.Options: off → none; on → the
  // room's or floor's own dim, else the house's strength; null (no options loaded) → the data as it is)
  const dimOf = (F, id) => { const m = V.HouseOcclude?.dimMode, d0 = +(roomOcc(F, id).dim ?? F.occ?.dim ?? 0) || 0, d = m == null ? d0 : !m.on ? 0 : d0 > 0 ? d0 : +m.strength || 0; return Math.max(0, Math.min(0.6, d)); };
  const dimA = new Map(), dimTop = new Map();      // floor|room → eased dim (bounded by the rooms); floor → the slide's rate
  // Pip's room on this floor, with hysteresis: a new room counts once he's 3 px into it (a doorway never flickers)
  function track(house, game, f, pin) {
    const F = house.FLOORS[f], here = roomOf(F, pin.x, pin.y);
    if (!cur || cur.f !== f) { cur = { f, id: here?.id ?? null, prev: null, t0: -1e9, snap: true }; return; }
    if (!here || here.id === cur.id) return;
    const deep = [[3, 0], [-3, 0], [0, 3], [0, -3]].every(([dx, dy]) => roomOf(F, pin.x + dx, pin.y + dy)?.id === here.id);
    const lost = !F.rooms.some((r) => r.id === cur.id && pin.x >= r.x0 - 6 && pin.x < r.x1 + 6 && pin.y >= r.y0 - 6 && pin.y < r.y1 + 6);
    if (deep || lost) { cur = { f, id: here.id, prev: cur.id, t0: game.t ?? 0, snap: false }; }
  }
  function begin(Rd, f, ghost) {
    const house = Rd.game.house, game = Rd.game, T = table(house, f);
    if (!ghost) V.Options?.sync?.(game);   // (the player's and the house's Rooms & lighting choices: shared/village-options.js)
    if (!ghost) {
      const t = game.t ?? 0;
      if (frameT !== t) { dtNow = lastT == null ? 0 : Math.max(0, Math.min(0.1, t - lastT)); lastT = t; frameT = t; }
      track(house, game, f, house.pipIn());
    }
    const live = !ghost && cur?.f === f, tg = live && cur.id != null ? targets(house, f, cur.id) : null, snap = live && cur.snap;
    if (live) cur.snap = false;
    const O = {
      rec: (id) => T?.recs.get(id) ?? null,
      stub: (id) => T?.recs.get(id)?.stub ?? 0,
      // this frame's opacity (target: the room's, or lower: `extra`, e.g. Pip right behind it)
      a(id, extra = 1) {
        const key = f + "|" + id;
        if (!live) return alpha.get(key) ?? 1;
        const want = Math.min(tg?.get(id) ?? 1, extra);
        if (stamp.get(key) === frameT) return alpha.get(key) ?? want;
        stamp.set(key, frameT);
        let a = alpha.get(key);
        if (a == null || snap) a = want;
        else { const step = dtNow / FADE_S; a = a < want ? Math.min(want, a + step) : Math.max(want, a - step); }
        alpha.set(key, a);
        return a;
      },
    };
    // (P9.3: each room's dim this frame, eased like the fades: [{ id, a, rects }] for the rooms with a > 0)
    O.dims = () => {
      const F = house.FLOORS[f]; if (!F?.rooms?.length) return [];
      const D = live && cur.id != null ? dimOf(F, cur.id) : 0, out = [], seen = new Set();
      if (!D && !F.rooms.some((r) => (dimA.get(f + "|" + r.id) ?? 0) > 0)) { dimTop.delete(f); return out; }
      if (D > (dimTop.get(f) ?? 0)) dimTop.set(f, D);   // (the strongest dim in play: the rate both ways, so a slide always takes FADE_S)
      for (const r of F.rooms) {
        if (seen.has(r.id)) continue; seen.add(r.id);
        const key = f + "|" + r.id, want = r.id === cur?.id ? 0 : D;
        let a = dimA.get(key);
        if (!live) a = a ?? 0;
        else if (stamp.get("dim|" + key) !== frameT) { stamp.set("dim|" + key, frameT); const top = Math.max(D, dimTop.get(f) ?? 0); a = snap ? want : (a ?? 0); a = a < want ? Math.min(want, a + dtNow * top / FADE_S) : Math.max(want, a - dtNow * top / FADE_S); dimA.set(key, a); }
        if (a > 0.003) out.push({ id: r.id, a, rects: F.rooms.filter((q) => q.id === r.id) });
      }
      return out;
    };
    return O;
  }
  // Pip's room and the cross-fade from the last one (for the room glow): { id, prev, e } (e 0 → 1 over FADE_S)
  function room(house, game) {
    if (!cur || !house?.inside || cur.f !== house.floor) return null;
    const e = Math.max(0, Math.min(1, ((game?.t ?? lastT ?? 0) - cur.t0) / FADE_S));
    return { id: cur.id, prev: e < 1 ? cur.prev : null, e };
  }
  V.HouseOcclude = { begin, room, table, hides, wallH, FADE_S, peek: (f) => { const o = {}; for (const [k2, v] of alpha) if (k2.startsWith(f + "|") && v < 0.999) o[k2.slice(String(f).length + 1)] = Math.round(v * 100) / 100; const dm = {}; for (const [k2, v] of dimA) if (k2.startsWith(f + "|") && v > 0.003) dm[k2.slice(String(f).length + 1)] = Math.round(v * 100) / 100; return { room: cur?.id, prev: cur?.prev, faded: o, dim: dm }; }, _reset: () => { tables.clear(); alpha.clear(); stamp.clear(); dimA.clear(); dimTop.clear(); cur = null; } };
})(typeof window !== "undefined" ? window : globalThis);
