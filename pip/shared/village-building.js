// Pip's Homestead: the Building document (tools/map-editor/PLAN.md §5) as code — the schema's defaults, normalise,
// validate, migrate, the git-friendly writer, the farmhouse exporter (today's hand-coded plan → Building JSON) and
// compile() (Building JSON → the exact floor objects shared/village-house.js uses today: PLAN §13.2, "shadow mode").
// NOT wired into the game yet (no index.html / boot.js entry): the map editor (tools/map-editor/) and the node tests
// load it. P1 (PLAN Part III) is the step that lets the game run on compiled data.
//
//   Village.Building = {
//     VERSION, ROTS8, nearestRot(rot, have), normalize(b), prune(b), validate(b) → [issue], migrate(b),
//     stringify(v) (stable key order, big arrays one item per line), parse(text),
//     exportLegacy(FLOORS, { name }) → building     (village-house.js GROUND / UPPER + village-cellar.js FLOOR)
//     compile(b, opts) → { floors: [legacy floor], byId: Map(floor id → legacy floor) }
//     bindingsFrom(FLOORS) → Map(name → st function)  (the state bindings: a hand-coded plan's st functions by name, §9.5)
//     BINDING_NAMES, DEFAULTS, uid(prefix, taken)
//   }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const VERSION = 1;
  const ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  // the nearest drawn rotation for an asset that doesn't have all 8 yet (PLAN §6.5: the tie-break order is S, E, W, N)
  const NEAR = { S: ["S", "E", "W", "N"], SE: ["S", "E", "W", "N"], E: ["E", "S", "N", "W"], NE: ["E", "N", "S", "W"], N: ["N", "E", "W", "S"], NW: ["W", "N", "S", "E"], W: ["W", "S", "N", "E"], SW: ["S", "W", "E", "N"] };
  function nearestRot(rot, have) {
    const h = have && have.length ? have : ["S"]; if (h.includes(rot)) return rot;
    for (const r of NEAR[rot] ?? NEAR.S) if (h.includes(r)) return r;
    return h[0];
  }
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);

  // ---------------------------------------------------------------------------------------------- defaults
  const DEFAULTS = {
    building: () => ({ format: "pip-building", version: VERSION, id: "building", name: "New building", kind: "house", era: "1890s", author: "dev", updated: null,
      units: { px: 1, grid: 8, snap: 2, tile: 16 }, size: { w: 320 }, exterior: { footprint: null, map: null, anchor: null },
      floors: [], stairs: [], palettes: {}, assets: [], keys: [], lists: [], meta: { notes: "", tags: [] } }),
    floor: () => ({ id: "ground", level: 0, name: "Ground floor", kind: "living", W: 320, D: 200, ceiling: 70, wallZ: 64, origin: null, gameIndex: null,
      cells: { base: { mat: "plank", p: {}, pal: {} }, layers: [], void: [] }, walls: [], openings: [], rooms: [], objects: [], shapes: [], paint: { layers: [] },
      lights: { ambient: { day: [0.8, 0.78, 0.76], night: [0.21, 0.2, 0.32] }, at: {} }, cutaway: { front: "stub", stub: null, capV: null, post: null, inner: "low", innerZ: 16 }, spots: [] }),
    wall: () => ({ id: "", a: [0, 0], b: [0, 0], t: 6, kind: "full", height: null, faces: {}, cap: "auto", ends: { a: "post", b: "post" }, role: null, fadeTo: null }),
    opening: () => ({ id: "", wall: "", u: 0, w: 24, z0: 0, h: 55, type: "door", asset: null, hinge: "left", swing: "in", state: "closed", flip: false, pal: null, casing: "plain", lock: null, interact: null, link: null, rooms: null, view: null, curtains: null }),
    room: () => ({ id: "", label: "", area: { rects: [] }, kind: "room", owner: null, sleep: [], ambient: null, acoustics: null, cat: true, dog: false, occlusion: { fadeFront: true, alpha: null, dim: null }, sound: [], floorMat: null }),
    object: () => ({ id: "", a: "", x: 0, y: null, z: null, rot: "S", scale: 1, stretch: null, snap: "grid", state: null, stateBind: null, pal: null, tint: null, preset: null, on: null, wall: null, place: null,
      layer: null, overlap: false, collide: "auto", occluder: null, anim: null, interactable: true, npcUse: true, pickup: true, emits: true, light: null, interact: null, effects: null, container: null,
      areas: null, tags: [], note: "", locked: false, hidden: false, label: null }),
    spot: () => ({ id: "", x: 0, y: 0, face: null, kind: "spot", attach: null, seat: false, fixed: false, who: [], tags: [], label: null }),
    stair: () => ({ id: "", kind: "straight", from: "", to: "", foot: { x: 0, y: 0 }, dir: "N", width: 18, steps: 9, rise: 6, tread: 7.5, landing: null, sides: { left: "wall", right: "banister" },
      riser: "closed", runner: null, curve: null, parts: { tread: "oak", riser: "paint", stringer: "trim", baluster: "turned", newel: "square", rail: "round" }, pal: {}, under: null,
      top: null, run: null, hole: null, hatch: null, arrive: null, align: "auto", users: null, sprites: null }),
    shape: () => ({ id: "", kind: "polyline", pts: [], closed: true, fill: { color: "#c8a070", mat: null }, stroke: null, z: 0, surface: { floor: true } }),
  };
  // every opt-in field (layer etc.) that the writer may drop when it equals its default
  function fill(o, d) { for (const k of Object.keys(d)) if (o[k] === undefined) o[k] = clone(d[k]); return o; }

  // ---------------------------------------------------------------------------------------------- stable stringify
  const ORDER = ["format", "version", "id", "name", "label", "kind", "type", "level", "gameIndex", "era", "author", "updated", "units", "size", "exterior", "W", "D", "ceiling", "wallZ", "origin",
    "a", "b", "t", "x", "y", "z", "w", "h", "u", "z0", "wall", "floor", "from", "to", "foot", "dir", "rot", "scale", "stretch", "snap", "state", "stateBind", "asset", "role", "area", "rects", "poly",
    "floors", "cells", "walls", "openings", "rooms", "objects", "shapes", "paint", "lights", "cutaway", "spots", "stairs", "palettes", "assets", "keys", "lists", "meta"];
  const RANK = new Map(ORDER.map((k, i) => [k, i]));
  const keysOf = (o) => Object.keys(o).filter((k) => o[k] !== undefined).sort((p, q) => (RANK.get(p) ?? 999) - (RANK.get(q) ?? 999) || (p < q ? -1 : p > q ? 1 : 0));
  function compact(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
    if (Array.isArray(v)) return "[" + v.map(compact).join(",") + "]";
    return "{" + keysOf(v).map((k) => JSON.stringify(k) + ":" + compact(v[k])).join(",") + "}";
  }
  // pretty to depth 3; arrays of objects deeper than the top are one item per line (git-friendly diffs)
  function pretty(v, ind, depth) {
    if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
    const in2 = ind + "  ";
    if (Array.isArray(v)) {
      if (!v.length) return "[]";
      if (v.every((x) => x === null || typeof x !== "object")) return compact(v);
      if (depth >= 2) return "[\n" + v.map((x) => in2 + compact(x)).join(",\n") + "\n" + ind + "]";
      return "[\n" + v.map((x) => in2 + pretty(x, in2, depth + 1)).join(",\n") + "\n" + ind + "]";
    }
    const ks = keysOf(v); if (!ks.length) return "{}";
    if (depth >= 4) return compact(v);
    return "{\n" + ks.map((k) => in2 + JSON.stringify(k) + ": " + pretty(v[k], in2, depth + 1)).join(",\n") + "\n" + ind + "}";
  }
  const stringify = (v) => pretty(v, "", 0) + "\n";
  const parse = (text) => JSON.parse(text);

  // ---------------------------------------------------------------------------------------------- ids
  function uid(prefix, taken) {
    const has = taken instanceof Set ? (k) => taken.has(k) : typeof taken === "function" ? taken : (k) => (taken ?? []).includes(k);
    for (let i = 1; i < 1e6; i++) { const k = prefix + i; if (!has(k)) return k; }
    return prefix + Date.now();
  }

  // ---------------------------------------------------------------------------------------------- migrate, normalise, prune
  const MIGRATE = {};   // { 1: (b) => { …; b.version = 2; } } — v → v + 1
  // removed / renamed asset names → what replaced them (a superseded sprite in an old file loads as the library piece)
  const ALIASES = {};
  function migrate(b) { let guard = 0; while (b.version < VERSION && MIGRATE[b.version] && guard++ < 50) MIGRATE[b.version](b); return b; }
  function normalize(src) {
    const b = fill(isObj(src) ? src : {}, DEFAULTS.building());
    b.format = "pip-building"; if (!Number.isFinite(b.version)) b.version = VERSION; migrate(b);
    fill(b.units, DEFAULTS.building().units);
    b.floors = (Array.isArray(b.floors) ? b.floors : []).filter(isObj).map((f) => normalizeFloor(f));   // (a null or a number in a list — a broken file — is dropped, never read: the move robustness pass)
    b.stairs = (Array.isArray(b.stairs) ? b.stairs : []).filter(isObj).map((s) => fill(s, DEFAULTS.stair()));
    for (const s of b.stairs) { fill(s.parts, DEFAULTS.stair().parts); }
    if (!Array.isArray(b.keys)) b.keys = [];
    if (!Array.isArray(b.assets)) b.assets = [];
    return b;
  }
  function normalizeFloor(src) {
    const f = fill(isObj(src) ? src : {}, DEFAULTS.floor());
    fill(f.cells, DEFAULTS.floor().cells); fill(f.lights, DEFAULTS.floor().lights); fill(f.cutaway, DEFAULTS.floor().cutaway); fill(f.paint, { layers: [] });
    f.walls = (Array.isArray(f.walls) ? f.walls : []).filter(isObj).map((w) => fill(w, DEFAULTS.wall()));
    f.openings = (Array.isArray(f.openings) ? f.openings : []).filter(isObj).map((o) => fill(o, DEFAULTS.opening()));
    f.rooms = (Array.isArray(f.rooms) ? f.rooms : []).filter(isObj).map((r) => { fill(r, DEFAULTS.room()); fill(r.occlusion, DEFAULTS.room().occlusion); if (!r.area.rects && !r.area.poly) r.area.rects = []; return r; });
    f.objects = (Array.isArray(f.objects) ? f.objects : []).filter(isObj).map((o) => { if (o.a !== undefined && ALIASES[o.a]) o.a = ALIASES[o.a].to; return fill(o, DEFAULTS.object()); });
    f.spots = (Array.isArray(f.spots) ? f.spots : []).filter(isObj).map((s) => fill(s, DEFAULTS.spot()));
    f.shapes = (Array.isArray(f.shapes) ? f.shapes : []).filter(isObj).map((s) => fill(s, DEFAULTS.shape()));
    return f;
  }
  // drop every field that equals its default (the writer: compact, readable files; normalize() puts them back)
  function pruneTo(o, d) {
    for (const k of Object.keys(o)) { if (k in d && JSON.stringify(o[k]) === JSON.stringify(d[k]) && k !== "id") delete o[k]; }
    return o;
  }
  function prune(src) {
    const b = clone(src), D0 = DEFAULTS;
    for (const f of b.floors ?? []) {
      f.walls = (f.walls ?? []).map((w) => pruneTo(w, D0.wall()));
      f.openings = (f.openings ?? []).map((o) => pruneTo(o, D0.opening()));
      f.rooms = (f.rooms ?? []).map((r) => pruneTo(r, D0.room()));
      f.objects = (f.objects ?? []).map((o) => pruneTo(o, D0.object()));
      f.spots = (f.spots ?? []).map((s) => pruneTo(s, D0.spot()));
      f.shapes = (f.shapes ?? []).map((s) => pruneTo(s, D0.shape()));
    }
    b.stairs = (b.stairs ?? []).map((s) => pruneTo(s, D0.stair()));
    return b;
  }

  // ---------------------------------------------------------------------------------------------- geometry helpers
  const axisOf = (w) => (w.a[0] === w.b[0] ? "ns" : w.a[1] === w.b[1] ? "ew" : "diag");
  const lenOf = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  // a point u px along a wall from a
  const along = (w, u) => { const L = lenOf(w) || 1; return [w.a[0] + (w.b[0] - w.a[0]) * u / L, w.a[1] + (w.b[1] - w.a[1]) * u / L]; };
  // a wall's own direction normalised so ns walls run y up → down and ew walls x left → right (openings' u from there)
  function ordered(w) {
    const ax = axisOf(w);
    if (ax === "ns" && w.a[1] > w.b[1]) return { a: w.b, b: w.a, flip: true };
    if (ax === "ew" && w.a[0] > w.b[0]) return { a: w.b, b: w.a, flip: true };
    return { a: w.a, b: w.b, flip: false };
  }
  // an opening's span along its wall, in the wall's ordered frame (u0 … u1)
  function span(w, o) { const L = lenOf(w), od = ordered(w); return od.flip ? [L - o.u - o.w, L - o.u] : [o.u, o.u + o.w]; }
  const roomAt = (rooms, x, y) => rooms.find((r) => (r.area?.rects ?? []).some((q) => x >= q[0] && x < q[2] && y >= q[1] && y < q[3]));

  // ---------------------------------------------------------------------------------------------- validate (structure)
  function validate(b) {
    const out = [], say = (level, msg, ref) => out.push({ level, msg, ...(ref ?? {}) });
    if (b?.format !== "pip-building") say("error", "not a building document (format)");
    if (!Array.isArray(b?.floors) || !b.floors.length) say("error", "no floors");
    const fids = new Set();
    for (const f of b?.floors ?? []) {
      if (fids.has(f.id)) say("error", `two floors with the id "${f.id}"`, { floor: f.id }); fids.add(f.id);
      if (!(f.W > 0 && f.D > 0)) say("error", `floor ${f.id}: size W × D missing`, { floor: f.id });
      for (const key of ["walls", "openings", "rooms", "objects", "spots", "shapes"]) {
        const seen = new Set();
        for (const e of f[key] ?? []) {
          if (!e.id) say("error", `${f.id}: a ${key.slice(0, -1)} without an id`, { floor: f.id });
          else if (seen.has(e.id)) say("error", `${f.id}: two ${key} with the id "${e.id}"`, { floor: f.id, kind: key, id: e.id });
          seen.add(e.id);
        }
      }
      const walls = new Map((f.walls ?? []).map((w) => [w.id, w])), objs = new Map((f.objects ?? []).map((o) => [o.id, o]));
      for (const w of f.walls ?? []) if (![w.a, w.b].every((p) => Array.isArray(p) && p.every(Number.isFinite))) say("error", `${f.id}: wall ${w.id} has a bad end point`, { floor: f.id, kind: "walls", id: w.id });
      for (const o of f.openings ?? []) {
        const w = walls.get(o.wall);
        if (!w) { if (o.type !== "hatch") say("error", `${f.id}: opening ${o.id} is on a wall that isn't there (${o.wall})`, { floor: f.id, kind: "openings", id: o.id }); continue; }
        if (o.u < -0.01 || o.u + o.w > lenOf(w) + 0.01) say("warn", `${f.id}: opening ${o.id} runs off its wall`, { floor: f.id, kind: "openings", id: o.id });
      }
      for (const o of f.objects ?? []) {
        if (o.on && !objs.has(o.on.id)) say("error", `${f.id}: ${o.id} sits on ${o.on.id}, which isn't on this floor`, { floor: f.id, kind: "objects", id: o.id });
        if (o.place && !objs.has(o.place.table)) say("error", `${f.id}: ${o.id} is placed at ${o.place.table}, which isn't on this floor`, { floor: f.id, kind: "objects", id: o.id });
        if (!o.a) say("error", `${f.id}: ${o.id} has no asset`, { floor: f.id, kind: "objects", id: o.id });
      }
    }
    for (const s of b?.stairs ?? []) {
      if (!fids.has(s.from) || !fids.has(s.to)) say("error", `stairs ${s.id}: from/to floor missing (${s.from} → ${s.to})`, { kind: "stairs", id: s.id });
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------- the state bindings
  // the pieces' st functions by name (PLAN §9.5); "floor.item" → binding. Since the switch-over (P13) the game holds them
  // by these names itself (Village.House.BINDINGS, Village.Cellar.BINDINGS); bindingsFrom() reads them from a hand-coded
  // plan — only the retired one's snapshot now (tools/map-editor/tests/baselines/farmhouse-plan.js, the tests). Unlisted functions get "code:floor.item"
  const BINDING_NAMES = {
    "ground.gpBed": "bed:gp", "ground.pipeRack": "pipes", "ground.banjoHook": "banjo:hook", "ground.hearth": "hearth", "ground.logs": "hearth:logs", "ground.piano": "piano",
    "ground.rocker": "rock:rocker", "ground.basket": "basket", "ground.sewTable": "needleCase", "ground.needleCase": "needleCase", "ground.clock": "clock:swing",
    "ground.cellar": "cellar:hatch", "ground.toilet": "toilet:flush", "ground.drySink": "pump", "ground.counter": "stove:baking", "ground.stove": "stove", "ground.workTable": "meal",
    "ground.kTable": "table", "upper.momBed": "bed:mom", "upper.linen": "linen", "upper.pipBed": "bed:pip", "upper.pipChest": "chest:pip",
    "cellar.lanternPost": "cellar:lantern", "cellar.shelfL": "cellar:level:jamJar", "cellar.shelfR": "cellar:level:jamJar", "cellar.binPotato": "cellar:bin:potato",
    "cellar.binCarrot": "cellar:bin:carrot", "cellar.binTurnip": "cellar:bin:turnip", "cellar.binOnion": "cellar:bin:onion", "cellar.appleBarrel": "cellar:level:apple",
    "cellar.looseStone": "cellar:stone", "cellar.ironDoor": "cellar:keyhole",
  };
  const bindName = (floor, id) => BINDING_NAMES[floor + "." + id] ?? "code:" + floor + "." + id;
  function bindingsFrom(FLOORS) {
    const m = new Map();
    for (const F of FLOORS ?? []) for (const it of F.items ?? []) if (typeof it.st === "function") { const n = bindName(F.name, it.id); if (!m.has(n)) m.set(n, it.st); }
    return m;
  }

  // ---------------------------------------------------------------------------------------------- export: hand-coded → Building
  // The farmhouse as data (PLAN step 0.4): walls with their doorway gaps merged into one wall + openings, the front
  // door and the front windows (ghosts) as openings on the front wall, the back windows (items with a view) as openings
  // on the back wall, every item as an object (ids, n, rot, x/y/z, on, place; decal/tall/solid/sortY/useAt… kept as
  // instance overrides; st functions → stateBind names), seats and spots → spots, the two stairs → stair objects
  const FLOOR_META = { ground: { level: 0, name: "Ground floor", kind: "living" }, upper: { level: 1, name: "Upstairs", kind: "upper" }, cellar: { level: -1, name: "The cellar", kind: "cellar" } };
  const LEGACY_KEYS = ["decal", "tall", "solid", "solidPoly", "sortY", "useAt", "fire", "overhead", "hang", "glow", "dressed", "wallOn", "view", "occluder", "fadeH", "fadeTo", "label"];
  function exportLegacy(FLOORS, opt = {}) {
    const b = DEFAULTS.building();
    Object.assign(b, { id: opt.id ?? "farmhouse", name: opt.name ?? "The farm cottage", kind: "house", author: "exported from village-house.js", updated: opt.updated ?? null });
    b.size = { w: Math.max(...FLOORS.map((F) => F.W ?? 320)) };
    b.meta = { notes: "Exported from the hand-coded plan (shared/village-house.js GROUND / UPPER, shared/village-cellar.js FLOOR). The game still plays the hand-coded plan until P1 (shadow mode) and P13 (switch-over).", tags: ["farmhouse"], source: "village-house.js", bindings: [] };
    const bindings = new Set();
    for (const F of FLOORS) {
      const name = F.name ?? ["ground", "upper", "cellar"][F.id] ?? "floor" + F.id, fm = FLOOR_META[name] ?? { level: F.id, name, kind: "living" };
      const f = DEFAULTS.floor();
      Object.assign(f, { id: name, level: fm.level, name: fm.name, kind: fm.kind, W: F.W ?? 320, D: F.D, wallZ: F.wallZ ?? 64, gameIndex: F.id });
      f.cells.base = { mat: "tile:" + (F.floor ?? "floor_ground"), p: {}, pal: {} };
      f.cutaway = { front: "stub", stub: F.stub ?? null, capV: F.capV ?? null, post: F.post ?? null, inner: F.fullWalls ? "full" : "low", innerZ: F.lowZ ?? 16 };
      const wallMat = "tile:" + (F.wall ?? "wall_ground");
      // rooms (two rects with the same id: one room)
      const rooms = new Map();
      for (const r of F.rooms) { let R = rooms.get(r.id); if (!R) { R = { id: r.id, label: r.label, area: { rects: [] }, kind: kindOfRoom(r.id) }; rooms.set(r.id, R); } R.area.rects.push([r.x0, r.y0, r.x1, r.y1]); }
      f.rooms = [...rooms.values()];
      // walls: the implicit back and front walls first (the back wall's tile, the cut-away front), then the drawn ones,
      // collinear segments joined across their doorway gaps
      let wn = 0; const wid = () => "w" + (++wn);
      const back = { id: "wBack", a: [0, 0], b: [f.W, 0], t: 6, kind: "full", role: "back", faces: { s: { bands: [{ z1: null, mat: wallMat }] } } };
      const front = { id: "wFront", a: [0, f.D], b: [f.W, f.D], t: 6, kind: "full", role: "front", faces: {} };
      f.walls.push(back, front);
      const ways = [...(F.doorways ?? [])], used = new Set(), openings = [];
      const groups = new Map();
      for (const w of F.walls) {
        const key = w.kind === "v" ? "v|" + w.x0 : "k|" + w.y0;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(w);
      }
      for (const [key, segs] of groups) {
        const v = key[0] === "v";
        segs.sort((p, q) => (v ? p.y0 - q.y0 : p.x0 - q.x0));
        let cur = null;
        const flush = () => { if (!cur) return; f.walls.push(cur.w); cur = null; };
        for (const s of segs) {
          const s0 = v ? s.y0 : s.x0, s1 = v ? s.y1 : s.x1;
          if (cur && s0 - cur.end <= 64) {
            // a gap between cur.end and s0: the doorway there (or an unnamed opening)
            const g0 = cur.end, g1 = s0;
            const dw = ways.find((d, i) => !used.has(i) && (v ? d.x === s.x0 && d.y0 === g0 && d.y1 === g1 : d.y === s.y0 && d.x0 === g0 && d.x1 === g1));
            if (dw) used.add(ways.indexOf(dw));
            if (g1 > g0) openings.push({ id: dw?.id ?? "gap" + (openings.length + 1), wall: cur.w.id, u: g0 - cur.start, w: g1 - g0, type: "opening", z0: 0, h: 55, rooms: dw ? [dw.a, dw.b] : null, ...(dw ? {} : { doorway: false }) });
            cur.end = s1; if (v) cur.w.b = [s.x0, s1]; else cur.w.b = [s1, s.y0];
            continue;
          }
          flush();
          const w = { id: wid(), a: v ? [s.x0, s0] : [s0, s.y0], b: v ? [s.x0, s1] : [s1, s.y0], t: v ? 8 : 6, kind: v ? "full" : "knee" };
          if (!v) w.faces = { s: { bands: [{ z1: null, mat: wallMat }] } };
          if (s.fadeTo != null) w.fadeTo = s.fadeTo;
          cur = { w, start: s0, end: s1 };
        }
        flush();
      }
      // doorways that sit in no gap (shouldn't happen): kept as openings on the nearest wall, flagged in a note
      ways.forEach((d, i) => { if (!used.has(i)) openings.push({ id: d.id, wall: null, u: 0, w: (d.y1 ?? d.x1) - (d.y0 ?? d.x0), type: "opening", rooms: [d.a, d.b], note: "not on a wall: " + JSON.stringify(d) }); });
      // the side doors with leaves (door_side) on v walls
      for (const d of F.doors ?? []) {
        const w = f.walls.find((q) => q.a[0] === d.x && q.b[0] === d.x && Math.min(q.a[1], q.b[1]) <= d.y0 && Math.max(q.a[1], q.b[1]) >= d.y1);
        openings.push({ id: d.id, wall: w?.id ?? null, u: w ? d.y0 - Math.min(w.a[1], w.b[1]) : d.y0, w: d.y1 - d.y0, type: "door", asset: "door_side" });
      }
      // the front door and the front windows (ghosts) on the front wall
      if (F.frontDoor) openings.push({ id: "frontDoor", wall: "wFront", u: F.frontDoor.x0, w: F.frontDoor.x1 - F.frontDoor.x0, type: "door", asset: "front_door", h: 55, link: { to: "outside", at: "frontDoor" }, cx: F.frontDoor.x });
      (F.ghosts ?? []).forEach((g, i) => { const w = 40; openings.push({ id: "ghost" + (i + 1), wall: "wFront", u: g.x - w / 2, w, type: "window", asset: g.n, view: "front", z0: 22, h: 30 }); });
      // the back windows (items hung on the back wall with an outside view)
      const winItems = new Set();
      for (const it of F.items) if (it.view && it.y == null) { winItems.add(it.id); const w = 40; openings.push({ id: it.id, wall: "wBack", u: it.x - w / 2, w, type: "window", asset: it.n, view: it.view, z0: it.z ?? 34, h: 30 }); }
      f.openings = openings.map((o) => { const q = { ...o }; if (q.cx != null) delete q.cx; return q; });
      // objects
      for (const it of F.items) {
        if (winItems.has(it.id)) continue;
        const o = { id: it.id, a: it.n, x: it.x ?? null };
        if (it.y != null) o.y = it.y; if (it.z != null) o.z = it.z;
        o.rot = it.rot ?? "S";
        if (typeof it.st === "string") o.state = it.st;
        else if (typeof it.st === "function") { o.stateBind = bindName(name, it.id); bindings.add(o.stateBind); }
        if (it.on) o.on = { ...it.on };
        if (it.place) { o.place = { ...it.place }; delete o.x; }
        if (it.z != null && it.y == null) o.wall = { wall: "wBack", face: "s", u: it.x };
        o.layer = it.decal ? "floor-decal" : it.on ? "small-object" : it.hang || it.overhead ? "overhead" : it.z != null && !it.wallOn ? "wall-mount" : "furniture";
        // (the hall, parlour and mantel lights are Mom's: she lights them at dusk and puts them out at bed, PLAN §8.3 "npc:mom";
        // the rest keep the house's own rules)
        if (it.lamp) o.light = { rule: NPC_LAMPS[it.lamp] ?? "game:" + it.lamp, lamp: it.lamp, flame: it.flame ?? null };
        if (it.use) o.interact = { actions: [{ id: "use", type: "game", use: it.use }] };
        for (const k of LEGACY_KEYS) if (it[k] !== undefined) o[k] = clone(it[k]);
        if (it.n === "stairs" || it.n === "stairs_top" || it.n === "cellar_steps" || it.n === "cellar_trapdoor" || it.n === "cellar_hatch_under") o.tags = ["stairs"];
        if (STORY_LOCKED[name + "." + it.id]) { o.locked = true; o.tags = [...(o.tags ?? []), "story"]; }
        f.objects.push(o);
      }
      // seats and spots
      for (const s of F.seats ?? []) {
        const sp = { id: s.id, kind: "seat", x: s.x ?? 0, y: s.y ?? 0, face: s.dir ?? null, seat: true, label: s.label ?? null, attach: s.item ? { obj: s.item, side: "seat" } : null };
        if (s.item && s.x != null) sp.fixed = true;   // (a seat with its own spot, not the chair's meta.seat: the desk chair)
        if (s.who) sp.who = [s.who]; if (s.behind) sp.tags = ["behind"]; if (s.play) sp.tags = [...(sp.tags ?? []), "play:" + s.play];
        f.spots.push(sp);
      }
      for (const [id, s] of Object.entries(F.spots ?? {})) {
        const sp = { id, kind: "spot", x: s.x, y: s.y, face: s.face ?? null, seat: Boolean(s.seat) };
        const at = SPOT_ATTACH[name + "." + id]; if (at) sp.attach = { ...at };
        f.spots.push(sp);
      }
      // lights: the floor's explicit flame spots (the rest come from the lamps)
      if (F.lightsAt && Object.keys(F.lightsAt).length && name === "upper") f.lights.at = clone(F.lightsAt);
      f._legacy = { stairs: F.stairs ? clone(F.stairs) : null, cellar: F.cellar ? clone(F.cellar) : null };
      b.floors.push(f);
    }
    // the stairs: the hall stair (ground → upper) and the cellar steps (ground → cellar)
    const G = b.floors.find((f) => f.id === "ground"), U = b.floors.find((f) => f.id === "upper"), C = b.floors.find((f) => f.id === "cellar");
    if (G?._legacy?.stairs && U?._legacy?.stairs) {
      const gs = G._legacy.stairs, us = U._legacy.stairs, n = opt.stairSteps?.n ?? 10, T = opt.stairSteps?.T ?? 8, RZ = opt.stairSteps?.RZ ?? 6.4;
      b.stairs.push({ id: "mainStairs", kind: "straight", from: "ground", to: "upper", foot: { ...gs.foot }, dir: "N", width: gs.x1 - gs.x0, steps: n, rise: RZ, tread: T,
        sides: { left: "wall", right: "banister" }, under: { cupboard: true }, top: { ...us.top }, run: { x0: gs.x0, x1: gs.x1, y0: gs.y0 }, hole: { x0: us.x0, x1: us.x1, y0: us.y0, y1: us.y1 },
        arrive: { up: { floor: "upper", x: us.top.x, y: us.y0 - 3, face: "N" }, down: { floor: "ground", x: gs.foot.x, y: gs.y0 - n * T + 4, face: "S" } },
        sprites: { from: "stairs", to: "stairsTop" }, users: ["pip", "mom", "patches"] });
    }
    if (G?._legacy?.cellar && C) {
      const c = G._legacy.cellar, cg = opt.cellarGeo ?? null;
      b.stairs.push({ id: "cellarSteps", kind: "cellarSteps", from: "ground", to: "cellar", foot: { x: cg?.footAt?.x ?? 128, y: cg?.foot ?? 91 }, dir: "N", width: 17, steps: 7, rise: cg?.RZ ?? 8, tread: cg?.T ?? 5,
        sides: { left: "open", right: "open" }, hatch: { x0: c.x - 8, x1: c.x + 8, y0: c.y, y1: cg?.hatch?.y1 ?? c.y + 18, at: { ...c.at }, object: "cellar" }, top: { x: c.at.x, y: c.at.y },
        arrive: { down: { floor: "cellar", x: cg?.footAt?.x ?? 128, y: cg?.top ?? 126, face: "N" }, up: { floor: "ground", x: c.at.x, y: c.at.y, face: "S" } },
        sprites: { from: "cellar", to: "cSteps" }, users: ["pip", "mom", "patches"] });
    }
    for (const f of b.floors) delete f._legacy;
    b.meta.bindings = [...bindings].sort();
    return b;
  }
  // the cutscene's room pieces and the chimney pieces can't be moved by accident (decision D10)
  const NPC_LAMPS = { hall: "npc:mom", parlor: "npc:mom", mantel: "npc:mom" };
  const STORY_LOCKED = { "upper.pipBed": 1, "upper.pipChest": 1, "upper.desk": 1, "upper.bedside": 1, "upper.painting": 1, "upper.capPeg": 1, "upper.dAdv": 1, "upper.pennant": 1, "ground.hearth": 1, "ground.stove": 1 };
  // spots the house works out from the furniture (village-house.js install: front(), seatOn(), bedStand())
  const SPOT_ATTACH = {
    "ground.counter": { obj: "counter", side: "front", gap: 7 }, "ground.stove": { obj: "stove", side: "front", gap: 7 }, "ground.sink": { obj: "drySink", side: "front", gap: 7 },
    "ground.pieSafe": { obj: "pieSafe", side: "front", gap: 7 }, "ground.table": { obj: "kTable", side: "front", gap: 7, dx: 8 }, "ground.armchair": { obj: "armchair", side: "seat" },
    "ground.rocker": { obj: "rocker", side: "seat" }, "ground.gpRoom": { obj: "gpChair", side: "seat" }, "ground.washroom": { obj: "toilet", side: "front", gap: 7 },
    "ground.gpBed": { obj: "gpBed", side: "bedside" }, "upper.momBed": { obj: "momBed", side: "bedside" }, "upper.pipBed": { obj: "pipBed", side: "bedside" },
    "ground.pantry": { obj: "pantryShelves", side: "front", gap: 7 }, "ground.serve": { obj: "kC2", side: "behind", gap: 5 }, "ground.serveMom": { obj: "kC3", side: "behind", gap: 5 },
  };
  function kindOfRoom(id) { const s = id.toLowerCase(); return /kitchen/.test(s) ? "kitchen" : /dining/.test(s) ? "dining" : /living/.test(s) ? "parlour" : /wash/.test(s) ? "washroom" : /hall|landing/.test(s) ? "hall" : /cellar/.test(s) ? "cellar" : /room|bed/.test(s) ? "bedroom" : "room"; }

  // ---------------------------------------------------------------------------------------------- compile: Building → today's plan
  // opts: { mode: "game" | "editor", bindings: Map (game), meta(name) → asset meta (places, surface, rots),
  //         asset(o, f) → { n, rot } (editor: a painted variant's registered name), keyOf(f) → the legacy floor's id,
  //         state(o) → the preview state (editor), include(o) → bool }
  function compile(b, opts = {}) {
    const mode = opts.mode ?? "game", out = [], byId = new Map();
    const order = [...b.floors].sort((p, q) => gi(p) - gi(q));
    function gi(f) { return f.gameIndex ?? (f.level >= 0 ? f.level : 100 - f.level); }
    for (const f of order) {
      const F = compileFloor(b, f, opts, mode, out.length);
      out.push(F); byId.set(f.id, F);
    }
    // the stairs (today's shapes: the first straight stair ground → upper, the cellar steps)
    for (const s of b.stairs ?? []) {
      const A = byId.get(s.from), Bf = byId.get(s.to); if (!A || !Bf) continue;
      if (s.kind === "cellarSteps" && s.hatch && !A.cellar) A.cellar = { x: (s.hatch.x0 + s.hatch.x1) / 2, y: s.hatch.y0, at: { ...(s.hatch.at ?? s.top ?? { x: (s.hatch.x0 + s.hatch.x1) / 2, y: s.hatch.y1 + 6 }) } };
      else if (s.run && s.hole && !A.stairs) { A.stairs = { foot: { ...s.foot }, x0: s.run.x0, x1: s.run.x1, y0: s.run.y0 }; Bf.stairs = { top: { ...(s.top ?? { x: s.foot.x, y: s.hole.y0 - 8 }) }, x0: s.hole.x0, x1: s.hole.x1, y0: s.hole.y0, y1: s.hole.y1 }; }
    }
    return { floors: out, byId };
  }
  function compileFloor(b, f, opts, mode, index) {
    const F = { id: opts.keyOf ? opts.keyOf(f, index) : f.gameIndex ?? index, name: f.id, label: f.name, W: f.W, D: f.D, rooms: [], walls: [], doors: [], doorways: [], ghosts: [], items: [], seats: [], spots: {}, lightsAt: {} };
    const tile = (m) => (typeof m === "string" && m.startsWith("tile:") ? m.slice(5) : null);
    F.floor = tile(f.cells?.base?.mat) ?? (f.kind === "cellar" ? "floor_cellar" : f.level > 0 ? "floor_upstairs" : "floor_ground");
    const backW = (f.walls ?? []).find((w) => w.role === "back");
    F.wall = tile(backW?.faces?.s?.bands?.[0]?.mat) ?? (f.kind === "cellar" ? "wall_cellar" : f.level > 0 ? "wall_upstairs" : "wall_ground");
    F.stub = f.cutaway?.stub ?? (f.kind === "cellar" ? "front_stub_cellar" : f.level > 0 ? "front_stub_up" : "front_stub");
    if (f.cutaway?.capV) F.capV = f.cutaway.capV; if (f.cutaway?.post) F.post = f.cutaway.post;
    if (f.cutaway?.inner === "full") F.fullWalls = true; if (f.cutaway?.innerZ != null && f.cutaway.innerZ !== 16) F.lowZ = f.cutaway.innerZ;
    if (f.wallZ != null && f.wallZ !== 64) F.wallZ = f.wallZ;
    // (P9: the floor's own occlusion defaults: { dim } the other rooms' dimming while Pip is in one; only when set)
    if (f.occlusion && typeof f.occlusion === "object" && Object.values(f.occlusion).some((v) => v != null)) F.occ = { ...f.occlusion };
    // rooms
    for (const r of f.rooms ?? []) {
      const rects = r.area?.rects?.length ? r.area.rects : r.area?.poly?.length ? [bbox(r.area.poly)] : [];
      for (const q of rects) { const R0 = { id: r.id, label: r.label, x0: q[0], x1: q[2], y0: q[1], y1: q[3] }; if (roomOcc(r)) R0.occ = roomOcc(r); F.rooms.push(R0); }
    }
    const roomsL = f.rooms ?? [];
    // walls and their openings
    const opsOn = new Map(); for (const o of f.openings ?? []) { if (!opsOn.has(o.wall)) opsOn.set(o.wall, []); opsOn.get(o.wall).push(o); }
    const barrier = (id, x0, y0, x1, y1) => F.items.push({ id, n: "__barrier", x: (x0 + x1) / 2, y: y1, solid: [x0, y0, x1, y1] });
    for (const w of f.walls ?? []) {
      const ax = axisOf(w), ops = (opsOn.get(w.id) ?? []).slice().sort((p, q) => p.u - q.u), od = ordered(w), L = lenOf(w);
      if (w.kind === "invisible") { const t = (w.t ?? 6) / 2; barrier("bar_" + w.id, Math.min(w.a[0], w.b[0]) - (ax === "ns" ? t : 0), Math.min(w.a[1], w.b[1]) - (ax === "ew" ? t : 0), Math.max(w.a[0], w.b[0]) + (ax === "ns" ? t : 0), Math.max(w.a[1], w.b[1]) + (ax === "ew" ? t : 0)); continue; }
      if (ax === "diag") { for (const o of ops) swingDoor(F, w, o, opts); continue; }   // (today's painter draws only E–W and N–S walls; the editor's plan view shows the rest; a swinging door model stands in any wall)
      const isBack = ax === "ew" && w.role === "back", isFront = ax === "ew" && w.role === "front";
      const spans = ops.filter((o) => o.type !== "window" && o.type !== "decor").map((o) => span(w, o)).sort((p, q) => p[0] - q[0]);
      if (!isBack && !isFront) {
        let u = 0; const segs = [];
        for (const [u0, u1] of spans) { if (u0 > u) segs.push([u, u0]); u = Math.max(u, u1); }
        if (u < L) segs.push([u, L]);
        for (const [u0, u1] of segs) {
          if (u1 - u0 < 0.01) continue;
          const p0 = [od.a[0] + (od.b[0] - od.a[0]) * u0 / L, od.a[1] + (od.b[1] - od.a[1]) * u0 / L], p1 = [od.a[0] + (od.b[0] - od.a[0]) * u1 / L, od.a[1] + (od.b[1] - od.a[1]) * u1 / L];
          const seg = ax === "ns" ? { kind: "v", x0: p0[0], y0: p0[1], x1: p1[0], y1: p1[1] } : { kind: w.kind === "full" && opts.fullEW ? "v" : "knee", x0: p0[0], y0: p0[1], x1: p1[0], y1: p1[1] };
          if (w.fadeTo != null) seg.fadeTo = w.fadeTo;
          if (opts.wallRefs) seg.ref = w.id;
          F.walls.push(seg);
        }
      }
      for (const o of ops) {
        const [u0, u1] = span(w, o), p0 = along(od.flip ? { a: od.a, b: od.b } : w, u0), p1 = along(od.flip ? { a: od.a, b: od.b } : w, u1);
        const cx = (p0[0] + p1[0]) / 2, cy = (p0[1] + p1[1]) / 2, swung = !isFront && swingDoor(F, w, o, opts);
        if (isFront) {
          if (o.type === "door") F.frontDoor = { x0: Math.min(p0[0], p1[0]), x1: Math.max(p0[0], p1[0]), x: cx };
          else if (o.type === "window" && o.asset) F.ghosts.push({ n: o.asset, x: cx });
          continue;
        }
        if (isBack) {
          if (swung) continue;
          if (o.type === "window" && o.asset) F.items.push({ id: o.id, n: o.asset, x: cx, z: o.z0 ?? 34, view: o.view ?? "back" });
          else if (o.type === "door") F.items.push({ id: o.id, n: o.asset ?? "door", x: cx, z: 0, st: mode === "editor" ? o.state : o.state, solid: false });
          continue;
        }
        if (o.type === "window" || o.type === "decor") { if (o.asset && ax === "ew") F.items.push({ id: o.id, n: o.asset, x: cx, y: cy, z: o.z0 ?? 30, solid: false }); continue; }
        if (o.doorway === false) continue;   // (a plain gap the hearing doesn't probe: the cellar's arch, as today)
        const rooms2 = o.rooms ?? probeRooms(roomsL, ax, cx, cy);
        if (ax === "ns") {
          F.doorways.push({ id: o.id, a: rooms2?.[0] ?? null, b: rooms2?.[1] ?? null, x: cx, y0: Math.min(p0[1], p1[1]), y1: Math.max(p0[1], p1[1]) });
          if (!swung && o.type === "door" && (o.asset ?? "door_side") === "door_side" && o.asset) F.doors.push({ id: o.id, x: cx, y0: Math.min(p0[1], p1[1]), y1: Math.max(p0[1], p1[1]) });
        } else F.doorways.push({ id: o.id, a: rooms2?.[0] ?? null, b: rooms2?.[1] ?? null, y: cy, x0: Math.min(p0[0], p1[0]), x1: Math.max(p0[0], p1[0]) });
      }
    }
    // objects → items
    const objs = new Map((f.objects ?? []).map((o) => [o.id, o]));
    for (const o of f.objects ?? []) {
      if (opts.include && !opts.include(o, f)) continue;
      if (o.a === "editor:barrier" || o.a === "__barrier") { const w2 = (o.stretch?.w ?? 16) / 2, d2 = o.stretch?.d ?? 8; if (o.collide !== "off") barrier(o.id, o.x - w2, o.y - d2, o.x + w2, o.y); continue; }
      const base = typeof o.a === "string" && o.a.startsWith("custom:") ? (opts.customBase?.(o.a) ?? o.a) : o.a;
      const it = { id: o.id, n: base };
      if (o.x != null && !o.place) it.x = o.x; if (o.y != null && !o.place) it.y = o.y; if (o.z != null) it.z = o.z;
      if (o.wall && o.y == null && it.x == null) it.x = o.wall.u;
      const meta = opts.meta?.(base) ?? null;
      it.rot = meta?.rots ? nearestRot(o.rot ?? "S", meta.rots) : (o.rot ?? "S");
      if (o.rot === "SE" && base === "fireplace") it.rot = "SE";   // (the corner fireplace's own 45° view)
      // state: a binding (game: today's function; editor: the preview), else the fixed state
      if (mode === "game" && o.stateBind && opts.bindings?.get(o.stateBind)) it.st = opts.bindings.get(o.stateBind);
      else if (mode === "editor") { const s = opts.state ? opts.state(o) : o.state; if (s != null) it.st = s; }
      else if (o.state != null) it.st = o.state;
      if (o.on) it.on = { id: o.on.id, dx: o.on.dx ?? 0, dy: o.on.dy ?? 0, ...(o.on.dz != null ? { dz: o.on.dz } : {}) };
      if (o.place) it.place = { ...o.place };
      if (mode === "game") { if (o.light?.lamp) { it.lamp = o.light.lamp; if (o.light.flame != null) it.flame = o.light.flame; } }
      if (mode === "game" && o.interactable !== false) { const g = o.interact?.actions?.find((x) => x.type === "game"); if (g?.use) it.use = g.use; }
      for (const k of LEGACY_KEYS) if (o[k] !== undefined && o[k] !== null) it[k] = clone(o[k]);
      if (o.layer === "floor-decal" && it.decal == null) it.decal = true;
      if (o.layer === "overhead" && it.overhead == null && it.hang == null) it.overhead = true;
      if (o.collide === "off" && it.solid === undefined) it.solid = false;
      if (o.occluder && typeof o.occluder === "object") { if (o.occluder.on != null) it.occluder = o.occluder.on; if (o.occluder.fadeTo != null) it.fadeTo = o.occluder.fadeTo; if (o.occluder.fadeH != null) it.fadeH = o.occluder.fadeH; if (Array.isArray(o.occluder.hides)) it.hides = o.occluder.hides.slice(); if (o.occluder.see) it.see = o.occluder.see; }   // (see: Pip behind it — auto | peek | fade | outline | never: shared/village-seethrough.js)
      // (P9: the sort anchor — dy: world px added to the piece's sort depth (scaled with it); split: drawn in two parts, the
      // top sorted at the footprint's back, the base at its front — and P10.1: frame sets, phase, speed; P10.2 effects)
      if (o.sort && typeof o.sort === "object") { if (o.sort.dy) it.sortDy = o.sort.dy; if (o.sort.split != null) it.split = Boolean(o.sort.split); }
      if (o.anim && typeof o.anim === "object") { if (o.anim.speed != null && o.anim.speed !== 1) it.animSpeed = o.anim.speed; if (o.anim.phase != null && o.anim.phase !== 0 && o.anim.phase !== "0") it.animPhase = o.anim.phase === "random" ? "random" : +o.anim.phase || 0; if (o.anim.frames && typeof o.anim.frames === "object") it.animFrames = clone(o.anim.frames); if (o.anim.idle === false) it.animIdle = false; }
      if (o.effects && typeof o.effects === "object" && Object.keys(o.effects).length) it.effects = clone(o.effects);
      if (opts.asset) { const v = opts.asset(o, f, it); if (v) { it.n = v.n; if (v.rot !== undefined) it.rot = v.rot; } }
      F.items.push(it);
    }
    // the editor draws chairs at their table's places and things on their host's top itself (the game's install does it)
    if (mode === "editor") resolvePlaces(F, opts);
    // seats and spots
    for (const s of f.spots ?? []) {
      if (s.kind === "seat") {
        const st = { id: s.id, item: s.attach?.obj ?? undefined, label: s.label ?? "Sit", x: s.x, y: s.y, dir: s.face ?? "S" };
        if (!st.item) delete st.item; if (s.who?.length) st.who = s.who[0];
        if (s.tags?.includes("behind")) st.behind = true; const pl = s.tags?.find((t) => t.startsWith("play:")); if (pl) st.play = pl.slice(5);
        if (st.item && !s.fixed) { delete st.x; delete st.y; delete st.dir; }
        F.seats.push(st);
      } else { const q = { x: s.x, y: s.y }; if (s.face) q.face = s.face; if (s.seat) q.seat = true; F.spots[s.id] = q; }
    }
    if (f.lights?.at) for (const [k, v] of Object.entries(f.lights.at)) F.lightsAt[k] = { ...v };
    return F;
  }
  // a door whose asset is a swinging model (meta.swing: art3d/lib-doors3d.js) in ANY wall at any angle: one F.doors entry the
  // house opens as anyone passes (shared/village-house.js tickDoors) and draws in the frame of its swing (village-house-draw.js).
  // Its way as the editor's plan draws it: the wall's left normal (a → b) is "in", the hinge at p0 unless (hinge right) ≠ flip.
  // { id, n, x, y0, y1 (the middle, for the older readers), cx, cy, ax, ay (the sprite's anchor), rot, params, pal, nx, ny }
  function swingDoor(F, w, o, opts) {
    if (o.type !== "door" || !o.asset) return false;
    const sw = (opts.meta?.(o.asset) ?? V.Interior?.sprites?.["3d"]?.[o.asset]?.meta)?.swing; if (!sw) return false;
    const p0 = along(w, o.u), p1 = along(w, o.u + o.w), dx = p1[0] - p0[0], dy = p1[1] - p0[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const i = ((Math.round(Math.atan2(nx, ny) / (Math.PI / 4)) % 8) + 8) % 8, rot = ROTS8[i], right = (o.hinge === "right") !== Boolean(o.flip);
    const P = { w: Math.max(16, Math.min(48, Math.round(o.w / 2) * 2)), h: o.h ?? 55, hinge: right ? "right" : "left", swing: o.swing === "out" ? "out" : "in" };
    const fw = P.w + 10, fd = P.w * 2 + 8, th = (i * Math.PI) / 4, D = Math.abs(Math.sin(th)) * fw + Math.abs(Math.cos(th)) * fd;
    const cx = (p0[0] + p1[0]) / 2, cy = (p0[1] + p1[1]) / 2, hp = right ? p1 : p0;
    F.doors.push({ id: o.id, n: o.asset, x: cx, y0: cy, y1: cy, cx, cy, ax: cx, ay: cy + D / 2, rot, params: P, pal: o.pal ?? null, nx, ny, hx: hp[0], hy: hp[1], lw: L, both: Boolean(sw.both), slide: sw.slide ?? null, state: o.state ?? "closed", lock: o.lock ?? null });
    return true;
  }
  function probeRooms(rooms, ax, x, y) {
    const r1 = ax === "ns" ? roomAt(rooms, x - 4, y) : roomAt(rooms, x, y - 4), r2 = ax === "ns" ? roomAt(rooms, x + 4, y) : roomAt(rooms, x, y + 4);
    return [r1?.id ?? null, r2?.id ?? null];
  }
  function resolvePlaces(F, opts) {
    const ix = new Map(F.items.map((it) => [it.id, it]));
    for (const it of F.items) if (it.place) {
      const t = ix.get(it.place.table); if (!t) continue;
      const pl = opts.meta?.(t.n)?.places?.[t.rot ?? "S"]?.[it.place.i]; if (!pl) continue;
      const fm = opts.meta?.(it.n)?.foot, d = pl.rot === "E" || pl.rot === "W" ? (fm?.w ?? 12) : (fm?.d ?? 12);
      Object.assign(it, { x: t.x + pl.x, y: t.y + pl.y + d / 2, rot: pl.rot });
    }
    for (const it of F.items) if (it.on && it.on.dz == null) { const h = ix.get(it.on.id); it.on.dz = (h ? opts.meta?.(h.n)?.surface?.z : null) ?? 16; }
  }
  // a room's own occlusion settings when they differ from the defaults (the farmhouse's rooms have none: unchanged)
  function roomOcc(r) { const o = r.occlusion; if (!o || typeof o !== "object") return null; const q = {}; if (o.fadeFront === false) q.fadeFront = false; if (o.alpha != null) q.alpha = o.alpha; if (o.dim != null) q.dim = o.dim; return Object.keys(q).length ? q : null; }
  function bbox(P) { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }

  const API = { VERSION, ROTS8, nearestRot, DEFAULTS, normalize, normalizeFloor, prune, validate, migrate, MIGRATE, ALIASES, stringify, parse, compact, uid,
    exportLegacy, compile, bindingsFrom, bindName, BINDING_NAMES, LEGACY_KEYS, axisOf, lenOf, along, ordered, span, roomAt, clone };
  V.Building = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
