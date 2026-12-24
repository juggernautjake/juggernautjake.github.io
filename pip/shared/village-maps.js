// Pip's homestead: the outdoors as data (map editor PLAN §5.13, §16, phase P16). The farm's yard is a "pip-map"
// document (maps/homestead.json, made by the map editor's Yard room, bundled into shared/village-maps-data.js as
// Village.MapsData). makeLayout (shared/village-core.js) asks this file for the map-owned fields of L, so everything
// that reads the layout (both renderers, the nav, the family's routines, the critters, the scenes) follows the map.
// The shipped map was exported from makeLayout's own numbers (tools/map-editor/yard-export.mjs): the game is pixel
// for pixel what it was (tools/map-editor/tests/yard-map.mjs proves it, field by field, at every scale).
//   Village.Maps.current()         → the map in use: test play's draft (window.__TEST_MAP), else the bundle's homestead,
//                                    else null (the built-in yard)
//   Village.Maps.apply(L, s)       → makeLayout's hook: the map's fields into L, scaled by s (nothing when no map)
//   Village.Maps.fromLayout(L)     → the document from a scale-1 layout (the exporter)
//   Village.Maps.toBase(map)       → { field: value } the layout fields at scale 1 (what apply scales)
//   Village.Maps.check(map, o)     → [{ level, id, msg, x, y }] the map's checks (the editor's Issues, the Doctor, tests)
//   Village.Maps.paintTerrain(g, L) → the painted ground cells into a renderer's ground canvas (paintRoad calls it)
//   Village.Maps.footprintOf(o)    → an object's ground rect { x0, x1, y0, y1 } at scale 1 (the checks, the editor)
//   Village.Maps.MATERIALS · FORMAT · VERSION · YARD_FIELDS · FARMHOUSE_FIELDS
// Owner rules kept: the place is "the farm", late-1800s prairie; Biscuit, the cats and the rabbits keep their own code
// (only the places they walk come from here); the farmhouse stays where it is and keeps its hand-painted outside.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const FORMAT = "pip-map", VERSION = 1;
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const num = Number.isFinite, isObj = (o) => o != null && typeof o === "object" && !Array.isArray(o);
  const P = (p) => ({ x: p.x, y: p.y });

  // the layout fields the map owns (scale 1). The yard's ...
  const YARD_FIELDS = ["bounds", "yardX0", "backY", "road", "footpath", "backPath", "backYard", "garden", "gardenFront", "canSpot", "dogHouse", "gnawSpot", "fence",
    "pipChair", "pipBed", "appleTree", "pearTree", "line", "bowls", "basketSpot", "trees", "bushes", "dummies", "club", "pipStart", "yard"];
  // ... and the farmhouse placement's (its outside and the porch's spots: hand-painted, so the placement is locked, P16.4)
  const FARMHOUSE_FIELDS = ["house", "porch", "steps", "door", "window", "gpWindow", "upWindow", "loftWindow", "lantern", "chimney", "stovepipe", "landingWindow",
    "chair", "banjoSpot", "sill", "porchEdge", "offer", "stepTop", "stepBot", "broomSpot", "momChair"];
  const FRAME = FARMHOUSE_FIELDS.slice(0, 12), PORCH_SPOTS = FARMHOUSE_FIELDS.slice(12);
  const WALK = [{ x: -60, y: -20 }, { x: 20, y: 20 }, { x: 100, y: 50 }, { x: 150, y: 72 }];
  const DOG = ["x", "y", "front", "back", "w", "d", "wall", "ridge", "eave", "door"];
  // the yard's ground materials (painted cells; grass is the ground itself). The colours are the yard path's and the
  // garden's, so a painted patch sits with what's there. late-1800s prairie farm: no paving
  const MATERIALS = {
    grass: { label: "Grass (rub out)", cols: null },
    dirt: { label: "Bare dirt", cols: ["#d4bc8a", "#c8ae7c", "#b49a6a"], edge: "#b49a6a", surface: "dirt", tillable: true },
    worn: { label: "Worn earth (a trodden patch)", cols: ["#bea47a", "#b49a6a", "#c8ae7c"], edge: "#a8865e", surface: "dirt" },
    soil: { label: "Garden soil (tilled)", cols: ["#7a5a3a", "#6a4a30", "#8a6a44"], edge: "#5a3e28", rows: true, surface: "dirt", tillable: true },
    gravel: { label: "Gravel", cols: ["#b8b2a4", "#9aa0ad", "#d0ccd6"], edge: "#8a8f86", surface: "gravel" },
    straw: { label: "Straw (by the barn)", cols: ["#e2c070", "#d4b060", "#f6dd92"], edge: "#c8a050", surface: "straw" },
    mud: { label: "Mud (by the trough)", cols: ["#7a6048", "#6a5040", "#8a7058"], edge: "#5a4234", surface: "mud" },
    tall: { label: "Prairie grass (tall)", cols: ["#4a8a3a", "#5c9a44", "#6aa84a"], edge: "#3e7a32", tufts: true, surface: "grass" },
    // (C65.1) sand by the water, and snow drifts that lie only in winter (grass the rest of the year)
    sand: { label: "Sand (a creek's bar, a pond's beach)", cols: ["#e4d4a4", "#d8c494", "#f0e2b8"], edge: "#c8b484", surface: "gravel" },
    snow: { label: "Snow drift (winter only)", cols: ["#f2f6fa", "#e2eaf2", "#ffffff"], edge: "#c8d4e2", surface: "snow", onlyIn: ["winter"] },
  };
  const LABEL = { oak: "Oak", bush: "Bush", stone: "Stone", fruitTree: "Fruit tree", dummy: "Straw dummy", club: "The club", signpost: "Signpost", dogHouse: "Biscuit's dog house",
    clothesline: "The clothesline", bowl: "Bowl", piece: "Yard piece", footbridge: "Footbridge" };

  // ---------------------------------------------------------------------------------------------- layout → map (the exporter)
  function fromLayout(L) {
    if (!L || (L.s ?? 1) !== 1) throw new Error("Maps.fromLayout needs the scale-1 layout (makeLayout(1, { builtin: true }))");
    const idn = (p, i) => p + (i + 1);
    const objects = [
      ...L.trees.map((t, i) => ({ id: idn("oak", i), kind: "oak", ...P(t) })),
      ...L.bushes.map((b, i) => ({ id: idn("bush", i), kind: "bush", ...P(b) })),
      ...L.road.rocks.map((r, i) => ({ id: idn("stone", i), kind: "stone", x: r.x, y: r.y, r: r.r })),
      { id: "appleTree", kind: "fruitTree", fruit: "apple", ...P(L.appleTree) },
      { id: "pearTree", kind: "fruitTree", fruit: "pear", ...P(L.pearTree) },
      ...L.dummies.map((d, i) => ({ id: idn("dummy", i), kind: "dummy", ...P(d) })),
      { id: "club", kind: "club", ...P(L.club) },
      { id: "signpost", kind: "signpost", ...P(L.road.sign) },
      Object.assign({ id: "dogHouse", kind: "dogHouse" }, Object.fromEntries(DOG.map((k) => [k, clone(L.dogHouse[k])]))),
      { id: "clothesline", kind: "clothesline", x0: L.line.x0, x1: L.line.x1, y: L.line.y, h: L.line.h },
      ...L.bowls.map((b, i) => ({ id: idn("bowl", i), kind: "bowl", who: ["biscuit", "patches"][i] ?? null, ...P(b) })),
      ...L.backYard.map((b, i) => Object.assign({ id: idn("piece", i), kind: "piece", asset: b.n, state: b.st ?? null, x: b.x, y: b.y, w: b.w, d: b.d }, b.rot ? { rot: b.rot } : {})),
    ];
    const spot = (id, label, p, tags) => ({ id, label, ...P(p), tags });
    return {
      format: FORMAT, v: VERSION, id: "homestead", name: "The farm", era: "late-1800s prairie",
      about: "The farm's yard: the ground, the paths and the road, the fences, the trees, bushes and stones, the yard's things, the farmhouse's place, the family's spots and where Pip starts. Edited in the map editor's Yard room (Alt+Y); the game reads it through shared/village-maps-data.js.",
      units: { px: 1, grid: 8 },
      bounds: clone(L.bounds), edges: { yardX0: L.yardX0, backY: L.backY },
      terrain: { base: "grass", cell: 8, cells: {}, areas: [
        { id: "yard", label: "The yard (open ground where the family work and play)", use: "yard", ...clone(L.yard) },
        { id: "garden", label: "Mom's garden bed", use: "garden", material: "soil", ...clone(L.garden) },
      ] },
      paths: [
        { id: "road", kind: "road", label: "The country road", x0: L.road.x0, x1: L.road.x1, y0: L.road.y0, y1: L.road.y1, ruts: clone(L.road.ruts) },
        { id: "footpath", kind: "footpath", label: "The footpath up to the road", points: L.footpath.map(P) },
        { id: "backPath", kind: "trail", label: "The back yard's trail", points: L.backPath.map(P) },
        // (the walk from the porch steps out into the yard and on to the dummies: its start is the steps' own; these are
        // its yard end, the numbers both renderers painted it with before P16)
        { id: "yardWalk", kind: "walk", label: "The walk from the steps to the dummies", from: "steps", points: (L.yardWalk ?? WALK).map(P) },
      ],
      fences: [
        { id: "yardFence", kind: "picket", label: "The yard fence (by the clothesline)", run: "corner", x: L.fence.x, y0: L.fence.y0, y1: L.fence.y1, x1: L.fence.x1, yB: L.fence.yB },
        { id: "roadFence", kind: "split-rail", label: "The split-rail fence across the road", run: "straight", x0: L.road.fence.x0, x1: L.road.fence.x1, y: L.road.fence.y, step: L.road.fence.step },
      ],
      objects,
      spots: [
        spot("gardenFront", "In front of the garden bed", L.gardenFront, ["mom", "garden"]), spot("canSpot", "Where the watering can sits", L.canSpot, ["garden"]),
        spot("gnawSpot", "Biscuit's gnawing spot", L.gnawSpot, ["biscuit"]), spot("basketSpot", "The laundry basket's place", L.basketSpot, ["mom", "laundry"]),
        spot("pipChair", "Pip's stool (kept for later)", L.pipChair, ["pip"]), spot("pipBed", "Pip's hay bed (kept for later)", L.pipBed, ["pip"]),
      ],
      spawns: [{ id: "pipStart", who: "pip", label: "Where Pip starts", ...P(L.pipStart) }],
      routes: [],
      buildings: [{
        id: "farmhouse", building: "farmhouse", label: "The farmhouse", x: 0, y: 0, rot: 0, locked: true,
        exterior: { kind: "hand-painted", about: "Painted by hand (art3d/scenery3d.js, art2d/env-art.js): it stays put; a generated outside is the owner's call (P16.4)",
          frame: Object.fromEntries(FRAME.map((k) => [k, clone(L[k])])), spots: Object.fromEntries(PORCH_SPOTS.map((k) => [k, clone(L[k])])) },
        doors: [{ id: "front", x: L.door.x, y: L.porch.y0 + 3, link: { building: "farmhouse", floor: "ground" } }],
      }],
    };
  }

  // ---------------------------------------------------------------------------------------------- map → the layout's fields
  const byKind = (map, k) => (map.objects ?? []).filter((o) => o && o.kind === k);
  const one = (map, k) => byKind(map, k)[0] ?? null;
  const pathOf = (map, id) => (map.paths ?? []).find((p) => p?.id === id) ?? null;
  const fenceOf = (map, id) => (map.fences ?? []).find((f) => f?.id === id) ?? null;
  const spotOf = (map, id) => [...(map.spots ?? []), ...(map.spawns ?? [])].find((s) => s?.id === id) ?? null;
  const areaOf = (map, id) => (map.terrain?.areas ?? []).find((a) => a?.id === id) ?? null;
  const pt = (o) => (o && num(o.x) && num(o.y) ? { x: o.x, y: o.y } : undefined);
  const rect = (o) => (o && [o.x0, o.x1, o.y0, o.y1].every(num) ? { x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1 } : undefined);
  // every field the map can give (undefined = keep makeLayout's own: a half-made map never breaks the yard)
  function toBase(map) {
    const out = {};
    if (!isObj(map) || map.format !== FORMAT) return out;
    const set = (k, v) => { if (v !== undefined) out[k] = v; };
    const B = map.bounds; if (B && ["x0", "x1", "y0", "y1", "sky"].every((k) => num(B[k]))) set("bounds", { x0: B.x0, x1: B.x1, y0: B.y0, y1: B.y1, sky: B.sky });
    if (num(map.edges?.yardX0)) set("yardX0", map.edges.yardX0);
    if (num(map.edges?.backY)) set("backY", map.edges.backY);
    const rd = pathOf(map, "road"), rf = fenceOf(map, "roadFence"), sign = one(map, "signpost");
    if (rd && [rd.x0, rd.x1, rd.y0, rd.y1].every(num) && rf && sign) set("road", { x0: rd.x0, x1: rd.x1, y0: rd.y0, y1: rd.y1, ruts: (rd.ruts ?? []).filter(num), sign: pt(sign),
      fence: { x0: rf.x0, x1: rf.x1, y: rf.y, step: rf.step }, rocks: byKind(map, "stone").filter((o) => pt(o)).map((o) => ({ x: o.x, y: o.y, r: num(o.r) ? o.r : 4 })) });
    for (const k of ["footpath", "backPath", "yardWalk"]) { const p = pathOf(map, k); if (p && Array.isArray(p.points) && p.points.length > 1 && p.points.every(pt)) set(k, p.points.map(P)); }
    set("backYard", byKind(map, "piece").filter((o) => pt(o) && typeof o.asset === "string").map((o) => Object.assign({ n: o.asset, st: o.state ?? undefined, x: o.x, y: o.y, w: num(o.w) ? o.w : 16, d: num(o.d) ? o.d : 10 }, o.rot ? { rot: o.rot } : {})).map((o) => { if (o.st === undefined) delete o.st; return o; }));
    set("garden", rect(areaOf(map, "garden")));
    set("yard", rect(areaOf(map, "yard")));
    for (const k of ["gardenFront", "canSpot", "gnawSpot", "basketSpot", "pipChair", "pipBed", "pipStart"]) set(k, pt(spotOf(map, k)));
    const dh = one(map, "dogHouse"); if (dh && DOG.every((k) => dh[k] != null)) set("dogHouse", Object.fromEntries(DOG.map((k) => [k, clone(dh[k])])));
    const yf = fenceOf(map, "yardFence"); if (yf && ["x", "y0", "y1", "x1", "yB"].every((k) => num(yf[k]))) set("fence", { x: yf.x, y0: yf.y0, y1: yf.y1, x1: yf.x1, yB: yf.yB });
    for (const [k, f] of [["appleTree", "apple"], ["pearTree", "pear"]]) set(k, pt(byKind(map, "fruitTree").find((o) => o.fruit === f)));
    const cl = one(map, "clothesline"); if (cl && [cl.x0, cl.x1, cl.y, cl.h].every(num)) set("line", { x0: cl.x0, x1: cl.x1, y: cl.y, h: cl.h });
    const bowls = byKind(map, "bowl").filter(pt); if (bowls.length) set("bowls", bowls.map(P));
    set("trees", byKind(map, "oak").filter(pt).map(P));
    set("bushes", byKind(map, "bush").filter(pt).map(P));
    const dm = byKind(map, "dummy").filter(pt); if (dm.length >= 2) set("dummies", dm.map(P));   // (the game's two sparring dummies)
    set("club", pt(one(map, "club")));
    const fh = (map.buildings ?? []).find((b) => b?.building === "farmhouse");
    if (fh?.exterior?.frame) for (const k of FRAME) if (fh.exterior.frame[k] != null) set(k, clone(fh.exterior.frame[k]));
    if (fh?.exterior?.spots) for (const k of PORCH_SPOTS) set(k, pt(fh.exterior.spots[k]));
    // (the game's needs: an empty list where the game indexes [0] / [1] keeps makeLayout's own)
    if (out.bowls && out.bowls.length < 2) delete out.bowls;
    return out;
  }
  const scaled = (v, s) => (typeof v === "number" ? v * s : Array.isArray(v) ? v.map((x) => scaled(x, s)) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scaled(x, s)])) : v);

  // the map in use (a draft handed in by the map editor's test play, else the shipped one)
  function current() {
    const t = root.__TEST_MAP; if (isObj(t) && t.format === FORMAT) return t;
    const m = V.MapsData?.homestead; return isObj(m) && m.format === FORMAT ? m : null;
  }
  // makeLayout's hook: before its derived spots (the chair's seat, the dog house's door…) are worked out
  function apply(L, s = 1, map = current()) {
    if (!map || (map.v ?? 0) > VERSION) return L;
    const base = toBase(map);
    for (const [k, v] of Object.entries(base)) L[k] = scaled(clone(v), s);
    const cells = map.terrain?.cells; if (isObj(cells) && Object.keys(cells).length) L.terrain = { cell: (num(map.terrain.cell) ? map.terrain.cell : 8) * s, cells: clone(cells) };
    if (Array.isArray(map.routes) && map.routes.length) L.routes = scaled(clone(map.routes), s);
    { const A = map.ambient; if (isObj(A?.cells) && Object.values(A.cells).some((c) => isObj(c) && Object.keys(c).length)) L.ambient = { cell: (num(A.cell) ? A.cell : 16) * s, cells: clone(A.cells) }; }   // (C66.5: the Life tool's painted patches)
    L.mapId = map.id ?? null;
    ext(map, s, L);
    V.Terrain?.fromMap?.(map, s, L);   // (C65: water, edges, the scatter: L.land; the scatter's bushes and oaks)
    return L;
  }
  // (P16.4) the other buildings placed on the map: their generated outsides (shared/village-exterior.js) stand in the
  // yard as solid yard pieces (L.backYard: both renderers draw them, the nav walks round them)
  function ext(map, s, L) {
    const X = V.Exterior; if (!X?.placed) return;
    for (const p of map.buildings ?? []) {
      if (!p || p.building === "farmhouse" || !num(p.x) || !num(p.y)) continue;
      const it = X.placed(p); if (!it) continue;
      (L.backYard = L.backYard ?? []).push({ n: it.name, st: it.state, x: p.x * s, y: p.y * s, w: it.w * s, d: it.d * s, ext: p.id });
    }
  }

  // ---------------------------------------------------------------------------------------------- footprints and checks
  // an object's ground rect at scale 1 (x right, y toward the camera; the same sizes the nav uses)
  function footprintOf(o) {
    if (!o) return null;
    const R = (x0, x1, y0, y1) => ({ x0, x1, y0, y1 });
    switch (o.kind) {
      case "oak": return R(o.x - 7, o.x + 7, o.y - 4, o.y + 2);
      case "fruitTree": return R(o.x - 5, o.x + 5, o.y - 3, o.y + 2);
      case "bush": return R(o.x - 11, o.x + 11, o.y - 4, o.y + 1);
      case "stone": { const r = o.r ?? 4; return R(o.x - r, o.x + r, o.y - r * 0.6, o.y + r * 0.6); }
      case "dummy": return R(o.x - 5, o.x + 5, o.y - 3, o.y + 2);
      case "signpost": return R(o.x - 2, o.x + 2, o.y - 2, o.y + 1);
      case "dogHouse": return R(o.x - o.w / 2, o.x + o.w / 2, o.back, o.front);
      case "clothesline": return R(Math.min(o.x0, o.x1) - 2, Math.max(o.x0, o.x1) + 2, o.y - 1, o.y + 1);
      case "piece": return R(o.x - (o.w ?? 16) / 2, o.x + (o.w ?? 16) / 2, o.y - (o.d ?? 10), o.y);
      case "bowl": case "club": return R(o.x - 3, o.x + 3, o.y - 2, o.y + 2);
      case "footbridge": return V.Water?.bridgeRect ? V.Water.bridgeRect(o) : R(o.x - 7, o.x + 7, o.y - 20, o.y + 20);
      default: return num(o.x) && num(o.y) ? R(o.x - 3, o.x + 3, o.y - 2, o.y + 2) : null;
    }
  }
  const SOLID = new Set(["oak", "fruitTree", "bush", "dummy", "dogHouse", "piece"]);
  const meet = (a, b, pad = 0) => a && b && a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;
  const segDist = (px, py, a, b) => { const ex = b.x - a.x, ey = b.y - a.y, t = Math.max(0, Math.min(1, ((px - a.x) * ex + (py - a.y) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(px - a.x - ex * t, py - a.y - ey * t); };
  const nameOf = (o) => o.label ?? (LABEL[o.kind] ?? o.kind) + (/\d+$/.exec(o.id ?? "")?.[0] ? " " + /\d+$/.exec(o.id)[0] : o.kind === "piece" ? " (" + o.asset + ")" : "");
  // o: { Nav } (Village.Nav: the reach checks walk the game's own nav) · returns the issues, errors first
  function check(map, o = {}) {
    const out = [], add = (level, id, msg, at) => out.push({ level, id: id ?? null, msg, x: at?.x ?? null, y: at?.y ?? null });
    if (!isObj(map)) { add("error", null, "The map isn't a document"); return out; }
    if (map.format !== FORMAT) add("error", null, `The map's format should be "${FORMAT}"`);
    if (!Number.isInteger(map.v) || map.v < 1) add("error", null, "The map has no version (v)");
    else if (map.v > VERSION) add("error", null, `The map is version ${map.v}, newer than this game reads (${VERSION})`);
    const B = map.bounds;
    if (!B || !["x0", "x1", "y0", "y1"].every((k) => num(B[k])) || B.x1 <= B.x0 || B.y1 <= B.y0) { add("error", null, "The map has no edges (bounds)"); return out; }
    const ids = new Map();
    for (const list of ["objects", "spots", "spawns", "paths", "fences", "routes", "buildings", "water"]) for (const q of map[list] ?? []) {
      if (!q?.id) { add("error", null, `Something in ${list} has no id`); continue; }
      if (ids.has(q.id)) add("error", q.id, `Two things are called “${q.id}”`); ids.set(q.id, q);
    }
    const inside = (p, pad = 0) => p.x >= B.x0 + pad && p.x <= B.x1 - pad && p.y >= B.y0 + pad && p.y <= B.y1 - pad;
    const base = toBase(map), H = base.house, Po = base.porch, St = base.steps;
    const house = H && R(H.x0, H.x1, H.back, H.front), porch = Po && R(Po.x0, Po.x1, Po.y0, Po.y1), steps = St && R(St.x0, St.x1, St.y0, St.y1);
    function R(x0, x1, y0, y1) { return { x0, x1, y0, y1 }; }
    const road = pathOf(map, "road"), roadR = road && R(road.x0, road.x1, road.y0, road.y1);
    const objs = (map.objects ?? []).filter((q) => q?.id);
    for (const q of objs) {
      const f = footprintOf(q); if (!f || ![f.x0, f.x1, f.y0, f.y1].every(num)) { add("error", q.id, nameOf(q) + " has no place (x, y)"); continue; }
      const c = { x: (f.x0 + f.x1) / 2, y: (f.y0 + f.y1) / 2 };
      if (!inside(c)) { add("error", q.id, nameOf(q) + " is off the map", c); continue; }
      if ((meet(f, house) || meet(f, porch) || meet(f, steps)) && q.kind !== "bowl") add(q.kind === "stone" ? "warn" : "error", q.id, nameOf(q) + " stands in the farmhouse or on its porch", c);
      if (roadR && SOLID.has(q.kind) && meet(f, roadR, -1)) add("warn", q.id, nameOf(q) + " stands on the road: carts and Pip go round it", c);
    }
    // solid things on top of each other
    const solid = objs.filter((q) => SOLID.has(q.kind)).map((q) => [q, footprintOf(q)]).filter(([, f]) => f);
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      const [a, fa] = solid[i], [b, fb] = solid[j];
      if (a.kind === "bush" && b.kind === "bush") continue;   // (bushes may touch: a hedge)
      if (meet(fa, fb, -1)) add("warn", b.id, `${nameOf(b)} overlaps ${nameOf(a)}`, { x: b.x ?? (fb.x0 + fb.x1) / 2, y: b.y ?? fb.y1 });
    }
    // the paths: kept clear (O52: the lanes); the trail is narrow, so only its middle must be clear
    for (const p of map.paths ?? []) {
      if (!Array.isArray(p.points)) continue;
      if (p.points.length < 2) { add("error", p.id, (p.label ?? p.id) + " needs two points or more"); continue; }
      for (const q of p.points) if (!inside(q)) add("error", p.id, (p.label ?? p.id) + " runs off the map", q);
      const half = p.kind === "trail" ? 2 : 4;
      for (const [q, f] of solid) {
        if (q.kind === "bush" && p.kind === "trail") continue;
        const ends = [p.points[0], p.points[p.points.length - 1]]; if (ends.some((e) => e.x >= f.x0 - 1 && e.x <= f.x1 + 1 && e.y >= f.y0 - 1 && e.y <= f.y1 + 1)) continue;   // (a path that leads to a thing: the walk to the dummies)
        const cx = (f.x0 + f.x1) / 2, cy = (f.y0 + f.y1) / 2, r = Math.min(f.x1 - f.x0, (f.y1 - f.y0) * 2) / 2;
        let d = 1e9; for (let i = 0; i < p.points.length - 1; i++) d = Math.min(d, segDist(cx, cy, p.points[i], p.points[i + 1]));
        if (d < r + half - 1) add("warn", q.id, `${nameOf(q)} blocks ${p.label ?? p.id}`, { x: cx, y: cy });
      }
    }
    for (const f of map.fences ?? []) {
      const pts = f.run === "corner" ? [{ x: f.x, y: f.y0 }, { x: f.x, y: f.y1 }, { x: f.x1, y: f.yB }] : [{ x: f.x0, y: f.y }, { x: f.x1, y: f.y }];
      if (!pts.every((q) => num(q.x) && num(q.y))) { add("error", f.id, (f.label ?? f.id) + " has a missing end"); continue; }
      for (const q of pts) if (!inside(q)) add("error", f.id, (f.label ?? f.id) + " runs off the map", q);
      if (f.run === "straight" && !(f.step > 4)) add("error", f.id, (f.label ?? f.id) + ": the posts need a gap (step) of more than 4");
    }
    // the ground cells
    const cells = map.terrain?.cells ?? {};
    for (const [k, m] of Object.entries(cells)) { if (!/^-?\d+,-?\d+$/.test(k)) add("error", null, `A ground cell “${k}” isn't “x,y”`); else if (!MATERIALS[m] || m === "grass") add("error", null, `The ground cell ${k} has an unknown material “${m}”`); }
    try { V.Terrain?.check?.(map, add); } catch (e) { add("warn", null, "The land's checks didn't run: " + e.message); }   // (C65: water, edges, scatter, footbridges)
    for (const p of [...(map.spots ?? []), ...(map.spawns ?? [])]) if (!pt(p)) add("error", p.id, (p.label ?? p.id) + " has no place"); else if (!inside(p, 4)) add("error", p.id, (p.label ?? p.id) + " is off the map", p);
    for (const r of map.routes ?? []) { if (!Array.isArray(r.points) || r.points.length < 2) add("error", r.id, `The route “${r.label ?? r.id}” needs two points or more`); else for (const q of r.points) if (!inside(q)) add("error", r.id, `The route “${r.label ?? r.id}” runs off the map`, q); }
    // buildings: the farmhouse stays (locked); other placements are generated outsides
    const fh = (map.buildings ?? []).find((b) => b?.building === "farmhouse");
    if (!fh) add("error", null, "The farmhouse isn't on the map");
    else if (fh.x !== 0 || fh.y !== 0) add("error", "farmhouse", "The farmhouse has moved: it stays where it is until its outside is generated (the owner's call)");
    for (const b of (map.buildings ?? []).filter((q) => q && q.building !== "farmhouse")) {
      const it = V.Exterior?.placed?.(b), f = it && R(b.x - it.w / 2, b.x + it.w / 2, b.y - it.d, b.y);
      if (!it) { add("warn", b.id, `${b.label ?? b.id}: its building (${b.building}) isn't loaded, so its outside can't be drawn`, b); continue; }
      if (!inside({ x: b.x, y: b.y - it.d })) add("error", b.id, `${b.label ?? b.id} is off the map`, b);
      if (meet(f, house, 2) || meet(f, porch, 2) || meet(f, steps, 4)) add("error", b.id, `${b.label ?? b.id} is built into the farmhouse`, b);
      if (roadR && meet(f, roadR)) add("error", b.id, `${b.label ?? b.id} stands on the road`, b);
      for (const [q, g] of solid) if (meet(f, g)) add("warn", b.id, `${b.label ?? b.id} is built over ${nameOf(q)}`, b);
      add("info", b.id, `${b.label ?? b.id}: seen from outside only. Walking in waits for several buildings in the game (the map editor's §13.3, with C64)`, b);
    }
    // reach: Pip walks the game's own nav from where he starts to everywhere the family and the story need him
    const Nav = o.Nav ?? V.Nav;
    if (Nav?.create && V.makeLayout && !out.some((i) => i.level === "error")) {
      try {
        const L = layoutFor(map), nav = Nav.create({ L, s: 1 }), who = { id: "pip", kind: "pip", x: L.pipStart.x, y: L.pipStart.y };
        if (!nav.free(who.x, who.y, who)) add("error", "pipStart", "Pip starts inside something", L.pipStart);
        else {
          const goals = [["the front door", { x: L.doorPt.x, y: L.porch.y1 + 6 }], ["the porch steps", L.stepBot], ["the garden", L.gardenFront], ["Biscuit's dog house", L.dogHouse.doorPt],
            ["the clothesline", L.basketSpot], ["the road", L.footpath[L.footpath.length - 1]], ["the back yard", L.backPath[Math.floor(L.backPath.length / 2)]],
            ...L.dummies.map((d, i) => ["dummy " + (i + 1), { x: d.x, y: d.y + 10 }])];
          for (const [label, g] of goals) {
            const path = nav.route(who, g.x, g.y) ?? [], end = path[path.length - 1] ?? who;
            if (Math.hypot(end.x - g.x, end.y - g.y) > 14) add("error", null, `Pip can't reach ${label} from where he starts`, g);
          }
        }
        // (C11.4) the drawn routes, walked by the game's nav: a leg across something solid is walked round (said once)
        for (const r of map.routes ?? []) {
          if (!Array.isArray(r.points) || r.points.length < 2) continue;
          const nm = r.label ?? r.id;
          if (r.who === "pip") { add("warn", r.id, `The route “${nm}” is for Pip, and the player walks Pip: nobody follows it`); continue; }
          const body = { id: r.who || "mom" }, P = r.points;
          for (let i = 1; i < P.length; i++) if (!nav.lineClear(P[i - 1], P[i], body)) { add("info", r.id, `The route “${nm}” runs through something solid near point ${i + 1}: they'll walk round it`, P[i]); break; }
        }
      } catch (e) { add("warn", null, "The reach check didn't run: " + e.message); }
    }
    const rank = { error: 0, warn: 1, info: 2 };
    return out.sort((a, b) => rank[a.level] - rank[b.level]);
  }
  // the whole layout this map makes (scale 1), with the derived spots: the reach check and the editor's preview
  function layoutFor(map, s = 1) {
    const was = root.__TEST_MAP; root.__TEST_MAP = map;
    try { return V.makeLayout(s); } finally { if (was === undefined) delete root.__TEST_MAP; else root.__TEST_MAP = was; }
  }

  // ---------------------------------------------------------------------------------------------- the painted ground
  // into a renderer's ground canvas (canvas px = layout − bounds origin; k = L.s): fixed by a hash (no Math.random),
  // so both styles and every repaint agree; ragged at the edges where a patch meets grass or another material
  function paintTerrain(g, L) {
    const T = L.terrain; if (!T?.cells) return;
    const k = L.s, B = L.bounds, cs = T.cell, fl = Math.floor, sin = Math.sin;
    const h = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - fl(v); };
    const mat = (cx, cy) => T.cells[cx + "," + cy] ?? null;
    for (const [key, m] of Object.entries(T.cells)) {
      const M = MATERIALS[m]; if (!M?.cols) continue;
      if (M.onlyIn && !M.onlyIn.includes(V.Terrain?.seasonNow?.() ?? "summer")) continue;   // (a snow drift lies in winter only)
      const [cx, cy] = key.split(",").map(Number), X0 = fl(cx * cs - B.x0), Y0 = fl(cy * cs - B.y0), X1 = fl((cx + 1) * cs - B.x0), Y1 = fl((cy + 1) * cs - B.y0);
      const nb = { l: mat(cx - 1, cy) === m, r: mat(cx + 1, cy) === m, t: mat(cx, cy - 1) === m, b: mat(cx, cy + 1) === m };
      for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) {
        const wx = (X + B.x0 + 0.5) / k, wy = (Y + B.y0 + 0.5) / k, n = h(fl(wx), fl(wy)), u = cs / k;
        const ex = Math.min(nb.l ? 9 : wx - cx * u, nb.r ? 9 : (cx + 1) * u - wx), ey = Math.min(nb.t ? 9 : wy - cy * u, nb.b ? 9 : (cy + 1) * u - wy), e = Math.min(ex, ey);
        if (e < 1.4 && n < 0.45) continue;                                  // (ragged where it meets the grass)
        let c = M.cols[n < 0.2 ? 1 : n > 0.9 ? 2 : 0];
        if (e < 1.8) c = M.edge;
        if (M.rows && fl(wy) % 3 === 0) c = M.edge;                          // (the garden's furrows)
        if (M.tufts && h(fl(wx / 2), fl(wy / 3)) < 0.3) c = n < 0.5 ? "#3e7a32" : "#78b052";
        g.fillStyle = c; g.fillRect(X, Y, 1, 1);
      }
    }
  }

  V.Maps = { FORMAT, VERSION, YARD_FIELDS, FARMHOUSE_FIELDS, MATERIALS, LABEL, current, apply, fromLayout, toBase, check, footprintOf, layoutFor, paintTerrain, nameOf };
})(typeof window !== "undefined" ? window : globalThis);
