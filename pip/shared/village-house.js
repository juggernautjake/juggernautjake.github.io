// Pip's Homestead: the farm cottage, INSIDE (tools/house-interior.md phases 2 + 3). The walkable interior: two floors,
// every room furnished from the interior art kit (Village.Interior: art3d/interior3d*.js, art2d/interior2d*.js,
// mannequin.js), walls and doors, a nav grid per floor (Village.Nav.createIndoor), the family indoors for real, the
// doors and the stairs, the things Pip can use (E), the light, bedtime rules, the save.
//
// Where things are. Each floor is its own map in "interior px" (the same size as world px: characters keep their outdoor
// size, the rooms are generous): x 0 … 320 left → right (the same order as the cottage seen from the yard), y 0 at the
// back wall … D at the cut-away front (y grows toward the camera, as in the yard). The ground floor is 200 deep: the back
// row of rooms (back hall + stairs, washroom, kitchen) is y 0 … 115 (SPLIT), the front row (GrandPip's room is full depth,
// the front hall, the living room) y 115 … 200. Upstairs is 150 deep. Pip and the family indoors stand at WORLD coordinates
// far off the yard: (OX + x, OY[floor] + y), so nothing in the yard ever notices them, and both renderers draw the floor
// with their usual camera (house.origin(floor)).
//   Outside ↔ inside (§15): interior x = (world x − L.house.x0) × 320 / 196 (the windows look into the rooms behind them);
// an indoor family member's world position (L.indoor: x along the house, d 0 at the glass … 1 at the hearth wall) maps to
// the front row at y = SPLIT + (1 − d) × (D − SPLIT), and the named spots (hearth, armchair, counter, rocker, the stairs…) map to their
// real furniture. The sim (village-core / homelife / kitchen / patches) stays the one truth: the windows from outside keep
// showing exactly what they did; inside, each person is a FOLLOWER that walks the nav grid to where their sim self is.
//
//   game.house = Village.House.install(game)
//     .inside / .floor (Pip's) · enter() · exit() · sleep() · busy() · steer(it) · collide() · tick(dt)
//     .promptsIn() · promptsOut(out) · press(key) · wantsE() · bubbles(list) · pipProxy(p)
//     .FLOORS (the plan: the building's data, compiled) · .stairHop(from, to, who) · .origin(floor) · .itemsOn(floor) · .followers (id → { floor, x, y, … }) · .lights(floor)
//     .view(floor) → what the renderers draw (village-house-draw.js)
// Save: localStorage "pip-village-house" { inside, floor, x, y }; "pip-village-sleep" { d0, t0 } (the clock running
// ahead after Pip sleeps through a night: it catches back up with the real sky at half speed).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* */ } } };
  const OX = 4000, OYS = [4000, 4400, 4800], W = 416, SPLIT = 112;   // (W: the main floors' width; each floor has its own F.W)   // (OYS[2]: the cellar, shared/village-cellar.js)
  const MOVING = new Set(["walk", "trot", "run", "tiptoe", "grumbleWalk", "chase", "sniffWalk", "stalk", "hurry", "strut"]);
  const UPSTAIRS = new Set(["upstairs", "candle", "bed", "asleep"]);
  const PLAN_V = 3;   // (the floor plan's version, saved with Pip's spot indoors: 3 = the redesign of Oct 2026)

  // ---------------------------------------------------------------------------------------------- the plan
  // The farmhouse is the building's data (map editor P13, Oct 2026): buildings/farmhouse.json, made in the map editor,
  // bundled into shared/village-buildings.js and compiled by shared/village-building-run.js into the three floor slots
  // below as this file loads (ground = 0, upper = 1, the cellar = 2, so saves keep their floors). The hand-coded GROUND /
  // UPPER (and the cellar's FLOOR) are retired: their frozen snapshot is tools/map-editor/tests/baselines/farmhouse-plan.js, for the tests only.
  // A compiled floor: { id, name, W, D, wall, floor, stub, rooms, walls, doors, doorways, frontDoor, ghosts, items, seats,
  // spots, stairs, cellar, lightsAt } (map editor PLAN §13.2). The redesign it holds (the owner's plan, Oct 2026, bigger on
  // the inside: 416 × 264 downstairs, 460 × 192 upstairs): tools/house-interior.md §3 / §4 / §15.
  //   items: { id, n (sprite), x, y, z, rot, st (a state, or fn(ctx) → state: BINDINGS below), solid, use, on, place,
  //            decal, tall, sortY, lamp, flame, useAt, view, … }; seats: { id, item, label, who, behind, play }; spots:
  //            the family's named places (the data's spots; the ones attached to a piece worked out from it at install)
  // The state bindings (PLAN §9.5): a piece's live state from the house's context, by the name its data gives it
  // ("stateBind"); the cellar's are in shared/village-cellar.js (Village.Cellar.BINDINGS)
  const BINDINGS = {
    "bed:gp": (c) => (c.gpInBed ? "slept" : "made"), "pipes": (c) => c.pipes, "banjo:hook": (c) => (c.banjoHome ? "hung" : "empty"),
    "hearth": (c) => c.hearth, "hearth:logs": (c) => (c.hearth === "lit" ? "low" : "full"), "piano": (c) => (c.piano ? "music" : "open"),
    "rock:rocker": (c) => c.rock, "basket": (c) => c.basket, "needleCase": (c) => (c.caseOpen ? "open" : "closed"), "clock:swing": (c) => "swing" + c.swing,
    "cellar:hatch": () => V.Cellar?.hatchState?.() ?? "closed", "toilet:flush": (c) => (c.flushing ? "flushing" : "idle"), "pump": (c) => (c.pumping ? "pumping" : "idle"),
    "stove:baking": (c) => (c.stove ? "baking" : "bare"), "stove": (c) => (c.stove ? "lit" : "cold"), "meal": (c) => (c.meal ? "cloth" : "bare"), "table": (c) => c.table,
    "bed:mom": (c) => (c.momInBed ? "slept" : "made"), "linen": (c) => (c.linenOpen ? "open" : "closed"),
    "bed:pip": (c) => (c.pipInBed ? "slept" : c.pipSlept ? "unmade" : "made"), "chest:pip": (c) => (c.chestOpen ? "open" : "closed"),
  };
  // the floor slots, filled from the data (village-building-run.js useData)
  const GROUND = { id: 0, name: "ground" }, UPPER = { id: 1, name: "upper" }, CELLAR = { id: 2, name: "cellar" };
  const FLOORS = [GROUND, UPPER, CELLAR];
  V.BuildingRun?.useData?.(FLOORS, Object.assign({}, V.Cellar?.BINDINGS ?? {}, BINDINGS));
  // (a slot the building doesn't fill: dropped — the cellar is optional; a house always has its ground and upper floors)
  while (FLOORS.length > 2 && !FLOORS[FLOORS.length - 1].items) FLOORS.pop();
  const SEAT_OF = new Map();   // world object id → seat spec

  // ---- the furniture library (tools/furniture-library.md): Village.Interior.get(style, name, state, rot) and each
  // piece's meta (foot, seat / seats per rot, places, lie, play, surface, anim). Older kit pieces (no rotations) carry their
  // footprint in meta.solid; library pieces give it per rotation with the sprite
  const LIB = {
    meta: (n) => V.Interior?.sprites?.["3d"]?.[n]?.meta ?? null,
    rotated: (n) => { const m = LIB.meta(n); return Boolean(m?.rots && m.rots.length > 1); },
    spr: (it, st) => { try { return V.Interior?.get?.("3d", it.vn ?? it.n, st ?? (typeof it.st === "string" ? it.st : undefined), it.rot ?? "S") ?? null; } catch { return null; } },
    solid: (it) => { if (it.vn) return LIB.spr(it)?.solid ?? null; const m = LIB.meta(it.n); if (!m) return null; if (!LIB.rotated(it.n)) return m.solid ?? null; return LIB.spr(it)?.solid ?? null; },
    seat: (it) => LIB.meta(it?.n)?.seat?.[it.rot ?? "S"] ?? null,
    surf: (it) => LIB.meta(it?.n)?.surface?.z ?? null,
  };
  const DIRV4 = { S: [0, 1], N: [0, -1], E: [1, 0], W: [-1, 0] }, BACK4 = { S: "N", N: "S", E: "W", W: "E" };
  // once, when the art is in: chairs set at their table's places, things on a piece at its top, the flames' spots
  function resolveFloor(F) {
    if (F._resolved || !V.Interior?.sprites?.["3d"]) return; F._resolved = true;
    const ix = new Map(F.items.map((it) => [it.id, it]));
    for (const it of F.items) if (it.place) {
      const t = ix.get(it.place.table), pl = LIB.meta(t?.n)?.places?.[t.rot ?? "S"]?.[it.place.i], fm = LIB.meta(it.n)?.foot; if (!pl) continue;
      const d = pl.rot === "E" || pl.rot === "W" ? (fm?.w ?? 12) : (fm?.d ?? 12);
      Object.assign(it, { x: t.x + pl.x, y: t.y + pl.y + d / 2, rot: pl.rot });
    }
    for (const it of F.items) if (it.on && it.on.dz == null) { const h = ix.get(it.on.id); it.on.dz = LIB.surf(h) ?? 16; }
    F.lightsAt = F.lightsAt ?? {};
    for (const it of F.items) {
      if (!it.lamp || it.flame == null || F.lightsAt[it.lamp]) continue;
      const h = it.on ? ix.get(it.on.id) : null, x = h ? h.x + it.on.dx : it.x, y = h ? h.y + it.on.dy : it.y ?? 2, z = (h ? (h.z ?? 0) + it.on.dz : it.z ?? 0) + it.flame;
      F.lightsAt[it.lamp] = { x, y: y - 8, z };   // (house.lights adds 8: the pool falls just in front of the flame)
    }
  }

  // ---------------------------------------------------------------------------------------------- lore (E: Look / Read)
  const LORE = {
    chart: ["GrandPip's old sea chart… there's a little mark way up north. \"Highmere?\"", "Sea monsters drawn in the corners! Did he really see one?"],
    banjo: ["GrandPip's banjo hook.", "His banjo lives here when he's not playing."],
    trunk: ["His old sea trunk. It smells like salt and pipe smoke.", "Locked. GrandPip says it's full of \"stories\"."],
    ship: ["A whole ship in a bottle! How'd he get it in there?"], compass: ["The brass compass still points north. Always north."],
    mirror: ["Lookin' good, Pip!", "*fixes bandana* Handsome."], stove: ["Mom's cookstove. Warm!", "Something's always cooking on this."],
    plate: ["A painted plate. Blue flowers!"], counter: ["Mom's work counter. Flour everywhere!", "The rolling pin and the bread bowl. Mom makes everything right here."], hutch: ["The good china. DON'T touch the good china.", "Grandma's teacups. So fancy."],
    portrait: ["Mom, GrandPip and little me! I was so small!"], grandma: ["Grandma. Mom says I have her smile."],
    momBed: ["Mom's bed with the wedding quilt."], cedar: ["The cedar chest. Smells like… cedar."], locket: ["Grandma's locket is in here. Mom keeps it safe."],
    cradle: ["My old cradle! Now it's full of blankets."], sampler: ["\"Home Sweet Home\" — Grandma stitched it."], linen: ["Sheets and quilts. So many quilts."], icebox: ["The icebox. A big block of ice from the ice house keeps the milk cold!", "Brrr! Butter, milk… and a pie? No, just butter."],
  };
  const BOOKS = [
    { t: "The Almanac", b: (w) => "\"Fair skies, mild winds\"… or so it says. Today: " + (w ?? "who knows!") },
    { t: "A Tale of Highmere", b: () => "Far to the north, past the grey hills, the tower of Highmere stands where the snow never melts. A wizard lives there, they say, who reads the stars." },
    { t: "The Hollow King (a scary one)", b: () => "\"When the cold wind blows from the empty crown, bar the door and keep the fire lit.\" Brr. GrandPip says it's just an old story." },
    { t: "Pip's Big Book of Knights", b: () => "Sir Bramble and the Dragon of Dunmoor. Chapter one: a good knight is brave, and kind, and always eats his vegetables." },
    { t: "The Family Bible", b: () => "On the first page, in Grandma's neat writing: all our names, and the day each of us was born." },
    { t: "Moonsteel: A Smith's Notes", b: () => "\"Silver-blue and light as frost, it is forged only under a full moon.\" Wow." },
  ];

  // ---------------------------------------------------------------------------------------------- install
  function install(game) {
    const { pc, vil, world } = game, L = vil.L, host = game.host, I = L.indoor;
    if (!host || !L?.indoor) return null;
    if (!FLOORS.every((F) => Array.isArray(F.items))) { console.error("house: no floor plan (the building's data didn't compile: Village.BuildingRun.stats().why)"); return null; }
    const audio = game.audio, K = vil.kit ?? {};
    const npc = (id) => vil.npcs[id];
    const H = vil.house;
    FLOORS.forEach(resolveFloor);
    const nav = FLOORS.map((F) => buildNav(F));
    const itemIx = FLOORS.map((F) => new Map(F.items.map((it) => [it.id, it])));
    const house = { FLOORS, OX, OYS, inside: false, floor: 0, followers: {}, fade: 0, t: null, lightOver: {}, flush: 0, pump: 0, caseOpen: 0, chest: 0, pieSafe: 0, sleptAt: -1e9, debug: {} };
    const origin = (f) => ({ x: OX, y: OYS[f] });
    house.origin = origin;
    const loc = (x, y) => ({ x: x - OX, y: y - OYS[house.floor] });     // Pip's world → interior
    const pipIn = () => loc(pc.x, pc.y);
    house.pipIn = pipIn;
    const roomAt = (f, x, y) => FLOORS[f].rooms.find((r) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1) ?? FLOORS[f].rooms[0];
    house.roomAt = roomAt;

    // ---- nav: the walls and the furniture's footprints, one grid per floor
    function buildNav(F) {
      const rects = [], R = (id, x0, y0, x1, y1) => rects.push({ id, x0, y0, x1, y1 }), W = F.W ?? 320;
      R("backWall", -10, -10, W + 10, 0); R("leftWall", -10, -10, 0, F.D + 10); R("rightWall", W, -10, W + 10, F.D + 10);
      if (F.frontDoor) { R("frontL", -10, F.D, F.frontDoor.x0, F.D + 10); R("frontR", F.frontDoor.x1, F.D, W + 10, F.D + 10); R("frontOut", F.frontDoor.x0, F.D + 6, F.frontDoor.x1, F.D + 10); }
      else R("front", -10, F.D, W + 10, F.D + 10);
      F.walls.forEach((w, i) => {
        const r = w.kind === "v" ? [w.x0 - 4, w.y0, w.x0 + 4, w.y1] : [w.x0, w.y0 - 3, w.x1, w.y0 + 3], cut = V.FalseWalls?.cut(F, w, r, i);   // (a false wall: shared/village-falsewalls.js)
        if (cut) for (const q of cut) R(q.id, ...q.r); else R("wall" + i, ...r);
      });
      const I0 = V.Interior;
      for (const it of F.items) {
        if (it.solid === false || it.on || it.decal || it.z != null && !it.wallOn) continue;
        // (a turned footprint, the corner fireplace: its polygon in rows of 2 px)
        if (it.solidPoly) { polyRows(it.solidPoly, 2).forEach((q, i) => R(it.id + "p" + i, ...q)); continue; }
        if (Array.isArray(it.solid)) { if (Array.isArray(it.solid[0])) it.solid.forEach((q, i) => R(it.id + i, ...q)); else R(it.id, ...it.solid); continue; }
        const s = I0 ? LIB.solid(it) : null; if (!s) continue;
        R(it.id, it.x + s.x0, it.y + s.y0, it.x + s.x1, it.y + s.y1);
      }
      V.BuildingRun?.navRects?.(F, R);
      if (V.Nav?.createIndoor) return V.Nav.createIndoor({ bounds: { x0: -12, y0: -12, x1: W + 12, y1: F.D + 12 }, rects, cell: 2 });
      return null;
    }
    house.nav = nav;
    nav.forEach((N, i) => { if (N) Object.defineProperty(N, "where", { configurable: true, get: () => `${V.BuildingRun?.doc?.id ?? "the farmhouse"} · ${FLOORS[i]?.name ?? i}` }); });   // (where the unstick net says it stepped in: shared/village-nav.js)
    // (a convex footprint polygon → rects, one per `step` px row: its x extent along that row)
    function polyRows(P, step) {
      const ys = P.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), out = [];
      for (let y = y0; y < y1; y += step) {
        const ym = Math.min(y1, y + step / 2); let a = Infinity, b = -Infinity;
        for (let i = 0; i < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length]; if ((ay <= ym && by >= ym || by <= ym && ay >= ym) && ay !== by) { const x = ax + (bx - ax) * (ym - ay) / (by - ay); a = Math.min(a, x); b = Math.max(b, x); } }
        if (a < b) out.push([a, y, b, Math.min(y1, y + step)]);
      }
      return out;
    }
    // ---- the stairs (layout pass, Oct 2026): a straight run up the front hall's left wall, walked step by step. The two
    // floors line up along it: a point on the run (x, y) downstairs is (x + dx, y + dy) upstairs, FH lower (the step
    // heights: art3d/interior3d-rooms.js, Village.HouseStairs)
    // (the redesign, Oct 2026 — the owner: "whenever we come up the stairs we should just appear at the top of the stairs
    // on the second floor, same for going down": the whole run is walked on the ground floor; the floors change over at
    // the TOP of the staircase, both ways — up: off the top tread straight onto the landing at the stairwell's back edge;
    // down: one step into the stairwell and he's on the top tread downstairs. NPCs follow the same two paths)
    // (the steps: the building's stair object — buildings/farmhouse.json "mainStairs": steps, tread, rise — the same numbers
    // the hall stair's art is drawn with, art3d/interior3d-rooms.js Village.HouseStairs)
    const HS = V.BuildingRun?.stairOf?.("hall")?.s, STEP = HS ? { n: HS.steps, T: HS.tread, RZ: HS.rise } : V.HouseStairs ?? { n: 10, T: 8, RZ: 6.4 };
    if (HS) V.HouseStairs?.sync?.(HS);   // (the hall stair's art drawn with the same numbers)
    const STAIR = (() => {
      const G = GROUND.stairs, U = UPPER.stairs, FH = (STEP.n + 1) * STEP.RZ, top = G.y0 - STEP.n * STEP.T;
      const dx = U.top.x - G.foot.x, dy = U.y0 - top;
      const zRun = (d) => { if (d <= 0) return 0; const i = Math.floor(d / STEP.T), f = Math.min(1, (d - i * STEP.T) / 3.5); return Math.min(STEP.n * STEP.RZ, STEP.RZ * (i + f * f * (3 - 2 * f))); };
      const onRun = (x, y) => x > G.x0 - 3 && x < G.x1 + 3 && y < G.y0 + 0.5 && y > top - 2;
      const inHole = (x, y) => x > U.x0 - 1 && x < U.x1 + 1 && y > U.y0 + 1 && y < U.y1;
      const zOf = (f, x, y) => (f === 0 && onRun(x, y) ? zRun(G.y0 - y) : 0);
      // where the floors change over: up past the top tread's back half (ground y < upAt) → the landing at the stairwell's
      // back edge (upTo); down a step into the stairwell (upper y > downAt) → the top tread (downTo)
      const upAt = top + 2, upTo = U.y0 - 3, downAt = U.y0 + 1, downTo = top + 4;
      const upPath = [{ f: 0, x: G.foot.x, y: G.foot.y, k: 0 }, { f: 0, x: G.foot.x, y: upAt - 0.5, k: 0.86 }, { f: 1, x: G.foot.x + dx, y: upTo, k: 0.8605 }, { f: 1, x: U.top.x, y: U.top.y, k: 1 }];
      const downPath = [{ f: 1, x: U.top.x, y: U.top.y, k: 0 }, { f: 1, x: U.top.x, y: downAt + 0.5, k: 0.12 }, { f: 0, x: G.foot.x, y: downTo, k: 0.1205 }, { f: 0, x: G.foot.x, y: G.foot.y, k: 1 }];
      const runK = Math.max(0.5, Math.min(1.5, (G.y0 - top) / 80));   // (the run's length against the old ten steps of 8: the family's climb times)
      return { dx, dy, FH, top, zOf, onRun, inHole, upAt, upTo, downAt, downTo, upPath, downPath, runK };
    })();
    house.STAIR = STAIR;
    // the height under someone on any floor: the main stairs, the cellar's steps (shared/village-cellar.js)
    const zAt = (fl, x, y) => (fl < 2 ? STAIR.zOf(fl, x, y) : 0) + (house.cellar?.zOf?.(fl, x, y) ?? 0) + (house.stairsX?.zOf?.(fl, x, y) ?? 0);
    house.zAt = zAt;
    // ---- the building's stairs as ways between floors (map editor P3.1 / P13: every stair object in the data, the hall
    // stair and the cellar steps among them). Each link: its two floors, who may use it (the stair's users: the family
    // by name — GrandPip's "never climbs"; a cast member isn't held to it), where to stand to take it from either end,
    // and the climb (the step-by-step path, the floors changing over at the top, as Pip's do).
    //   stairHop(from, to, who, any, at) → { x, y, climb(f), stair, up }: the first stair on the way (a breadth-first walk
    //   over the floors; where several stairs reach the next floor, the nearest to at { x, y }), or null. any: a
    //   cutscene's walk, the users not asked.
    const FAMILY = new Set(["pip", "mom", "grandpip", "patches", "biscuit"]);
    let LINKS = null;
    function stairLinks() {
      if (LINKS) return LINKS;
      LINKS = [];
      for (const X of V.BuildingRun?.stairList?.() ?? []) {
        const users = Array.isArray(X.users) && X.users.length ? new Set(X.users) : null;
        if (X.legacy === "hall") LINKS.push({ id: X.id, a: X.lower, b: X.upper, users,
          from: (f) => (f === X.lower ? STAIR.upPath[0] : STAIR.downPath[0]), climb: (up) => () => ({ t: 0, dur: (up ? 3.4 : 3) * STAIR.runK, up }) });   // (the ten-step run's times, by the run's length)
        else if (X.legacy === "cellar") LINKS.push({ id: X.id, a: X.upper, b: X.lower, users,   // (the cellar's floor is the lower: its steps are down there)
          from: (f) => house.cellar?.route?.(f, f === X.upper ? X.lower : X.upper) ?? null, climb: (up) => (fl) => house.cellar?.climbFor?.(fl, up ? "cDown" : "cUp") ?? null });
        else if (X.npc) LINKS.push({ id: X.id, a: X.lower, b: X.upper, users, from: (f) => (f === X.lower ? X.npc.up[0] : X.npc.down[0]),
          climb: (up) => () => ({ t: 0, dur: X.npc.dur * (up ? 1 : 0.88), up, path: up ? X.npc.up : X.npc.down }) });
      }
      return LINKS;
    }
    function stairHop(from, to, who, any = false, at = null) {
      if (from === to) return null;
      const can = (Lk) => any || !Lk.users || !FAMILY.has(who) || Lk.users.has(who);   // (any: a cutscene walking them is never held to it)
      const seen = new Map([[from, null]]), q = [from];
      while (q.length) {
        const f = q.shift(); if (f === to) break;
        for (const Lk of stairLinks()) { if (!can(Lk)) continue; const g = Lk.a === f ? Lk.b : Lk.b === f ? Lk.a : null; if (g == null || seen.has(g)) continue; seen.set(g, { f, Lk }); q.push(g); }
      }
      if (!seen.has(to)) return null;
      let g = to, st = seen.get(g); while (st && st.f !== from) { g = st.f; st = seen.get(g); }
      if (!st) return null;
      // (several stairs to that floor: the nearest one to where they stand)
      let Lk = st.Lk, best = Infinity;
      if (at) for (const L2 of stairLinks()) { if (!can(L2) || !((L2.a === from && L2.b === g) || (L2.b === from && L2.a === g))) continue; const p2 = L2.from(from); if (!p2) continue; const d = Math.hypot(p2.x - at.x, p2.y - at.y); if (d < best) { best = d; Lk = L2; } }
      const up = Lk.a === from, p = Lk.from(from); if (!p) return null;
      return { x: p.x, y: p.y, climb: Lk.climb(up), stair: Lk.id, up };
    }
    house.stairHop = stairHop;
    // the nearest spot a body can stand on, in the same room (a spot that falls inside a piece of furniture, a step aside
    // that would put someone into the settee: just beside it instead)
    const BODY_R = { navR: { rx: 4, ry: 2 } }, CAT_R = { navR: { rx: 3, ry: 1.5 } };
    function freeNear(f, x, y, cat = false) {
      // (a spot off the floor itself — past the front wall, where the nav's margin is open ground — is brought onto it first)
      if (FLOORS[f] && Number.isFinite(x) && Number.isFinite(y)) { x = clamp(x, 5, (FLOORS[f].W ?? W) - 5); y = clamp(y, 4, FLOORS[f].D - 2); }
      const N = nav[f], r = cat ? CAT_R : BODY_R; if (!N || N.free(x, y, r)) return { x, y };
      const room = roomAt(f, x, y), D = FLOORS[f].D;
      for (let d = 2; d <= 34; d += 2) for (let a = 0; a < 16; a++) {
        const an = a / 16 * Math.PI * 2, qx = x + Math.cos(an) * d, qy = y + Math.sin(an) * d * 0.7;
        if (qx < 6 || qx > (FLOORS[f].W ?? W) - 6 || qy < 4 || qy > D - 3 || roomAt(f, qx, qy) !== room) continue;
        if (N.free(qx, qy, r)) return { x: qx, y: qy };
      }
      return { x, y };
    }
    house.freeNear = freeNear;

    // ---- where people stand and sit to use things: worked out from each piece's own footprint (in front of the counter,
    // not in it; on the seat; beside the bed), so nobody overlaps the furniture they're using
    const footOf = (f, id) => { const it = itemIx[f].get(id); if (!it) return null; if (it.solidPoly) { const P = it.solidPoly; return { x0: Math.min(...P.map((q) => q[0])), y0: Math.min(...P.map((q) => q[1])), x1: Math.max(...P.map((q) => q[0])), y1: Math.max(...P.map((q) => q[1])) }; } if (Array.isArray(it.solid)) { const q = Array.isArray(it.solid[0]) ? it.solid : [it.solid]; return { x0: Math.min(...q.map((r) => r[0])), y0: Math.min(...q.map((r) => r[1])), x1: Math.max(...q.map((r) => r[2])), y1: Math.max(...q.map((r) => r[3])) }; } const s = LIB.solid(it); return s ? { x0: it.x + s.x0, y0: it.y + s.y0, x1: it.x + s.x1, y1: it.y + s.y1 } : { x0: it.x - 6, y0: (it.y ?? 0) - 6, x1: it.x + 6, y1: it.y ?? 0 }; };
    // in front of a piece, on the side its front faces (its rot): a counter facing S, the dry sink facing W (stand to its
    // left, facing E), the tub along the right wall… dx slides along that side; face: the way you face to use it
    const front = (f, id, dx = 0, gap = 6) => {
      const it = itemIx[f].get(id), r = footOf(f, id), rot = it?.rot ?? "S", cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      return rot === "W" ? { x: r.x0 - gap, y: cy + dx, face: "E" } : rot === "E" ? { x: r.x1 + gap, y: cy + dx, face: "W" } : rot === "N" ? { x: cx + dx, y: r.y0 - gap, face: "S" } : { x: cx + dx, y: r.y1 + gap, face: "N" };
    };
    // where someone sits in a chair: its meta.seat for the way it faces (the library), else a step back from its front
    const SEAT_DY = { armchair: -5, rocker: -5, smallArmchair: -4, settee: -5, bootBench: -3, chair: -3, desk_chair: -3, bench: -3 };
    const seatOn = (f, id) => { const it = itemIx[f].get(id); if (!it) return null; const q = LIB.seat(it); if (q) { const d = q.rot ?? it.rot ?? "S"; return { x: it.x + q.x, y: it.y + q.y, z: q.z, face: d, dir: d }; } return { x: it.x, y: it.y + (SEAT_DY[it.n] ?? -4) }; };
    house.seatOn = seatOn;
    house.footOf = footOf;
    // (the beds are landscape: you stand in front of one, by its head end, clear of the chest at its foot: how far along
    // from its left end is its "bedside" spot's dx in the data, 12 if it doesn't say)
    const BED_DX = new Map();
    for (const F of FLOORS) for (const sp of F._src?.spots ?? []) if (sp.attach?.side === "bedside" && sp.attach.obj) BED_DX.set(F.id + ":" + sp.attach.obj, sp.attach.dx ?? 12);
    const bedStand = (f, id) => { const r = footOf(f, id); return { x: r.x0 + (BED_DX.get(f + ":" + id) ?? 12), y: r.y1 + 7 }; };
    {
      // the spots attached to a piece (map editor P6.5: the data's spots with attach { obj, side, gap, dx, align }), worked
      // out from the piece's own footprint as the game places it: "front" a step out from the side its front faces (the
      // counter, the stove, the dry sink, the table's near side), "seat" on the chair (its meta.seat), "bedside" beside a
      // bed by its head, "behind" behind a chair (Mom serving Pip: behind the chairs, beside his place in the middle); a
      // spot the data fixes ("fixed") or that names no piece stays where it is
      const SIDE = {
        front: (f, a) => front(f, a.obj, a.dx ?? 0, a.gap ?? 6),
        seat: (f, a) => seatOn(f, a.obj),
        bedside: (f, a) => ({ ...bedStand(f, a.obj), face: "N" }),
        behind: (f, a, sp) => { const r = footOf(f, a.obj); return { x: a.align === "end" ? r.x1 : a.align === "start" ? r.x0 : (r.x0 + r.x1) / 2 + (a.dx ?? 0), y: r.y0 - (a.gap ?? 5), face: sp.face ?? "S" }; },
      };
      for (const F of FLOORS) for (const sp of F._src?.spots ?? []) {
        const a = sp.attach; if (sp.kind === "seat" || !a?.obj || sp.fixed || !itemIx[F.id].has(a.obj) || !SIDE[a.side ?? "front"]) continue;
        const p = SIDE[a.side ?? "front"](F.id, a, sp); if (p) Object.assign(F.spots[sp.id] ??= {}, p);
      }
      // every seat: on the chair it belongs to (its place and the way it faces from the chair's own meta)
      for (const F of FLOORS) for (const S2 of F.seats) { if (!S2.item) continue; const p = seatOn(F.id, S2.item); if (p) Object.assign(S2, p.dir ? { x: p.x, y: p.y, dir: p.dir } : S2.x == null ? { x: p.x, y: p.y, dir: S2.dir ?? "S" } : {}); }
    }

    // ---- Pip's seats: world objects at the far-off floor coordinates (the controller does the sitting)
    for (const F of FLOORS) for (const st of F.seats) {
      const o = world.add({ id: "in_" + st.id, kind: "indoorSeat", x: OX + st.x, y: OYS[F.id] + st.y, anchor: { x: 0, y: 0 }, facing: st.dir, actions: ["sit"], labels: { sit: st.label }, radius: 14 });
      SEAT_OF.set(o.id, { ...st, floor: F.id, obj: o });
    }
    // (a seat someone's in, or on another floor: not offered)
    // (Pip in a chair: drawn just in front of it, like the family)
    house.pipSortY = () => { if (house.pipBed) return house.pipBed.sortY - OYS[1]; if (house.atPlace?.()) return house.atPlace().y; if (!pc.using || !SEAT_OF.has(pc.using.id) || !["sitDown", "sitting", "standUp"].includes(pc.state)) return null; const st = SEAT_OF.get(pc.using.id), it = itemIx[st.floor].get(st.item); return it ? it.y + 0.5 : null; };
    function syncSeats() {
      const gp = npc("grandpip"), mom = npc("mom");
      for (const [, st] of SEAT_OF) {
        let free = house.inside && st.floor === house.floor;
        if (free && st.who === "grandpip") free = !(gp.inside && gp.seated && house.followers.grandpip?.seat === "armchair");
        if (free && st.who === "mom") free = !(mom.inside && mom.seated && house.followers.mom?.seat === "rocker");
        if (free && st.who === "grandpipRoom") free = !(gp.inside && gp.seated && house.followers.grandpip?.seat === "gpRoom");
        if (free && st.who === "momTable") free = house.followers.mom?.seat !== "momTable";
        if (free && st.who === "gpTable") free = house.followers.grandpip?.seat !== "gpTable";
        if (free && st.play) free = house.followers.grandpip?.seat !== "piano";
        const was = st.obj.actions.length > 0;
        if (free !== was) st.obj.actions = free ? ["sit"] : [];
        if (!free && pc.using === st.obj && ["sitting", "sitDown"].includes(pc.state)) game.wake = true;
      }
    }

    // ---------------------------------------------------------------------------------------------- mapping (§15)
    // (bigger on the inside, the same order: piecewise linear, so the front door outside is the front door inside — the
    // house's left end … the door ↔ interior 0 … frontDoor.x, the door … the right end ↔ frontDoor.x … W. The same
    // mapping as village-core's L.indoor (its ix()), and village-hearing reads it from here)
    const DOOR_IX = GROUND.frontDoor.x, hx0 = L.house.x0, hx1 = L.house.x1, hd = L.door?.x ?? (hx0 + hx1) / 2;
    const toIx = (wx) => clamp(wx <= hd ? (wx - hx0) / (hd - hx0) * DOOR_IX : DOOR_IX + (wx - hd) / (hx1 - hd) * (W - DOOR_IX), 6, W - 6);
    const toWx = (ix) => (ix <= DOOR_IX ? hx0 + ix / DOOR_IX * (hd - hx0) : hd + (ix - DOOR_IX) / (W - DOOR_IX) * (hx1 - hd));
    house.toIx = toIx; house.toWx = toWx;
    const NAMED = ["door", "hall", "hearth", "mantel", "poke", "armchair", "window", "table", "counter", "rocker", "pantry", "stairs", "gpBed"].map((k) => [k, I[k]]).filter(([, v]) => Number.isFinite(v));
    NAMED.push(["stove", I.counter + 3]);
    // the interior target for a family member right now: { floor, x, y, face, seat, bed, hide }
    function targetOf(n) {
      { const sc = game.scenes?.indoorTarget?.(n); if (sc) return sc; }   // (a cutscene walking them somewhere: shared/village-scene-player.js)
      { const ct = house.cellar?.target?.(n); if (ct) return ct; }   // (down the cellar: Mom fetching, Patches hunting)
      const tag = H.inside?.[n.id], G = GROUND.spots, U = UPPER.spots;
      if (n.id === "mom") {
        if (tag === "bed" || tag === "asleep") return { floor: 1, ...U.momBed, bed: tag === "asleep" ? "mom" : null };
        if (UPSTAIRS.has(tag)) return { floor: 1, ...U.momRoom };
      }
      if (n.id === "grandpip") {
        if (tag === "asleep") return { floor: 0, ...G.gpBed, bed: "gp" };
        if (tag === "washroom") return { floor: 0, ...G.washroom, hide: true };
        if (tag === "armchair") return { floor: 0, ...G.armchair, seat: "armchair" };
      }
      if (n.id === "patches") {
        if (n.lap) { const m = house.followers.mom; if (m) return { floor: m.floor, x: m.x, y: m.y + 0.6, lap: true }; }
        if (n.inSill === "window") return { floor: 0, ...G.cushion, sill: true };
        if (n.inSill === "gpWindow") return { floor: 0, ...G.gpWin, sill: true };
        if (!(n.x >= L.house.x0 && n.x <= L.house.x1) || n.y > I.front + 1) return { floor: 0, ...(tag === "hearth" ? G.hearthRug : G.hall) };
      }
      const still = !MOVING.has(n.act);
      if (still) for (const [name, x] of NAMED) if (Math.abs(n.x - x) < 0.9) {
        if (name === "gpBed" && n.seated) return { floor: 0, ...G.gpRoom, seat: "gpRoom" };
        // (washing up: at the dry sink, not the work counter)
        if (name === "table" && n.id === "mom" && serving()) return { floor: 0, ...G.serveMom };   // (she's served Pip at the table: beside his place)
        // (at the table for a meal or his coffee: in their own place at it, at the chairs the table's meta.places set —
        // GrandPip on Pip's right whenever he's there, Mom on his left when she sits down to eat)
        if (name === "table" && (n.id === "grandpip" || n.id === "mom" && n.seated)) { const k = n.id === "mom" ? "momTable" : "gpTable"; if (!(pc.using?.id === (k === "momTable" ? "in_s_k1" : "in_s_k3") && ["sitDown", "sitting"].includes(pc.state))) return { floor: 0, ...G[k], seat: k }; }
        const sp = name === "counter" && /^(wash|rinse|dry)/.test(n.act ?? "") ? G.sink : G[name]; if (sp) return { floor: 0, ...sp, seat: sp.seat && n.seated ? name : null };
      }
      // (sitting down somewhere that isn't one of the named seats: in their own chair, never on thin air)
      if (still && n.seated && n.id !== "patches") { const k = n.id === "mom" ? "rocker" : Math.abs(n.x - I.gpRoom) < 30 ? "gpRoom" : "armchair"; return { floor: 0, ...G[k], seat: k }; }
      const d = I.dOf(n.y);
      // (kept on the floor: a building narrower than the farmhouse the routines walk in (a 256 px tavern) had Mom heading
      // for x 263, into its right-hand wall: the move fuzz's rescues)
      return { floor: 0, ...freeNear(0, clamp(toIx(n.x), 8, (GROUND.W ?? W) - 8), SPLIT + 4 + (1 - d) * (GROUND.D - SPLIT - 12), n.id === "patches") };
    }
    house.targetOf = targetOf;
    // Pip inside, as a point in the yard's world (the sim's: its sounds, who notices him): behind the front wall
    function pipProxy(p) {
      if (!house.inside) return p;
      const q = pipIn(), wx = house.floor === 2 ? toWx(clamp(q.x - (V.Cellar?.GEO?.CDX ?? 0), 0, W)) : house.floor === 1 ? toWx(q.x * W / UPPER.W) : toWx(q.x);
      const wy = house.floor === 0 && q.y >= SPLIT ? I.yAt(1 - (q.y - SPLIT) / (GROUND.D - SPLIT)) : I.yAt(1) - 2;
      return { ...p, x: wx, y: wy, z: house.floor === 1 ? 70 : house.floor === 2 ? -56 : 0, inside: true, floor: house.floor };
    }
    house.pipProxy = pipProxy;
    { const raw = host.pip; host.pipWorld = raw; host.pip = () => pipProxy(raw()); const rawPos = vil.pipPos; if (rawPos) vil.pipPos = () => pipProxy(rawPos()); }
    host.pipInside = () => house.inside;
    // (indoor attention: near enough to keep talking, on this floor; shared/village-attention.js)
    host.nearIn = (n, r = 64) => { const f = house.followers[n.id]; if (!f || !house.inside || f.floor !== house.floor) return false; const q = pipIn(); return Math.hypot(q.x - f.x, (q.y - f.y) * 1.2) < r; };
    host.pipIn = () => { const q = pipIn(); return { ...q, floor: house.floor }; };

    // ---------------------------------------------------------------------------------------------- the followers
    // Each family member indoors walks the floor's nav grid to where their sim self is (targetOf), at arm's length from
    // everyone else (personal space: they wait a moment, then step round; they step aside for Pip in a doorway), and
    // Pip always comes first: a chair he's sitting in, the pump he's using — they wait beside it until he's done.
    const PEOPLE_AND_CAT = ["mom", "grandpip", "patches"];
    const STRIDE = { mom: 26, grandpip: 22, patches: 14, biscuit: 18 };
    const BODY = { mom: 9, grandpip: 9, patches: 6, pip: 8 };      // (half the personal space, world px, across)
    function inHouse(n) { return n.inside && !n.visible; }
    const SEAT_FOR = { armchair: "in_s_armchair", rocker: "in_s_rocker", gpRoom: "in_s_gpChair", momTable: "in_s_k1", gpTable: "in_s_k3", piano: "in_s_piano" };
    const SEAT_ITEM = { armchair: "armchair", rocker: "rocker", gpRoom: "gpChair", momTable: "kC1", gpTable: "kC3", piano: "pianoBench" };
    // (the side a seat is got into and out of: its front, or its back for the chairs behind the table)
    const seatApp = (fl, itemId, gap = 9) => { const S2 = FLOORS[fl]?.seats?.find((q) => q.item === itemId), it = itemIx[fl]?.get(itemId); if (!it) return null; const p = seatOn(fl, itemId); if (!LIB.seat(it)) { const sx = S2?.x ?? p.x, sy = S2?.y ?? p.y; return S2?.behind ? { x: sx, y: sy - 11, face: "S" } : { x: sx, y: sy + gap, face: "N" }; } const d = S2?.dir ?? p.dir ?? it.rot ?? "S", v = DIRV4[d] ?? [0, 1], k = S2?.behind ? -(gap + 2) : gap; return { x: p.x + v[0] * k, y: p.y + v[1] * k, face: S2?.behind ? d : BACK4[d] ?? "N" }; };
    house.seatApp = seatApp;
    const pipSitsIn = (seat) => Boolean(seat && pc.using?.id === SEAT_FOR[seat] && ["sitDown", "sitting"].includes(pc.state));
    const said = {};
    function sayOnce(id, key, line) { if (said[id] === key) return; said[id] = key; vil.say?.(id, line, "happy", 2.2); }
    // everyone standing on this floor right now (for personal space)
    function bodies(floor, except) {
      const out = [];
      if (house.inside && house.floor === floor && except !== "pip") { const q = pipIn(); out.push({ id: "pip", x: q.x, y: q.y, r: BODY.pip, moving: Math.hypot(pc.vx, pc.vy) > 4 }); }
      for (const id of PEOPLE_AND_CAT) { if (id === except) continue; const f = house.followers[id]; if (!f || f.floor !== floor || f.hide || f.bed || f.lap || f.climb || (f.z ?? 0) > 3) continue; out.push({ id, x: f.x, y: f.y, r: BODY[id] ?? 8, moving: f.moving }); }
      return out;
    }
    const gapTo = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.6);
    // (Mom's put something at his place at the kitchen table: vil.offerIn, village-core serveAtTable)
    // (it's there once she's set it down: she's beside his place, or not in the house to see — a reload, say)
    const offerNow = () => { const o = vil.offerIn; if (!o || o.taken || (o.until ?? Infinity) <= vil.rt) return null; const f = house.followers.mom, s = GROUND.spots.serveMom; return !f || !house.inside || (f.floor === 0 && Math.hypot(f.x - s.x, f.y - s.y) < 8) ? o : null; };
    // (Mom on her way to serve him: where she's going, even before she's put it down)
    const serving = () => Boolean(vil.offerIn && !vil.offerIn.taken && (vil.offerIn.until ?? Infinity) > vil.rt) || (vil.serving ?? 0) > vil.rt;
    // (where Pip is headed to use something, or is using it: house.pipSpot { floor, x, y, until })
    const pipSpotAt = (T) => { const P = house.pipSpot; return Boolean(P && P.until > game.t && house.inside && P.floor === T.floor && !T.seat && !T.bed && !T.lap && !T.sill && !T.hide && Math.hypot(T.x - P.x, (T.y - P.y) * 1.4) < 18); };
    function tickFollowers(dt) {
      const sdt = dt * (vil.speed ?? 1) * (vil.speedBoost ?? 1);
      for (const id of PEOPLE_AND_CAT) {
        const n = npc(id); if (!n) continue;
        if (!inHouse(n)) { delete house.followers[id]; continue; }
        let T = targetOf(n);
        // (a farmhouse spot their routine names (the table, the counter: x 300+) in a narrower building (256 px): onto its
        // floor beside the wall, not into it: the move fuzz's last family rescues, Mom at x 264 in the right-hand wall)
        // (a seat or a bed out there is a marker the building hasn't got: they stand by the wall instead)
        if (T.floor === 0 && !T.hide && !T.lap && !T.sill && Number.isFinite(T.x) && (T.x > (GROUND.W ?? W) - 8 || T.x < 8)) T = { ...T, ...freeNear(0, clamp(T.x, 8, (GROUND.W ?? W) - 8), T.y, id === "patches"), seat: null, bed: null };
        let f = house.followers[id];
        // (Pip just came in, or they did while he's on the other floor: they're simply where they are)
        if (!f || !house.inside) { f = house.followers[id] = { id, floor: T.floor, x: T.x, y: T.y, z: 0, dir: n.dir ?? "S", gait: 0, moving: false, climb: null, block: 0, navR: id === "patches" ? { rx: 3, ry: 1.5 } : { rx: 4, ry: 2 }, visible: true }; }
        // Pip first: his chair, the pump while he drinks
        f.wait = null;
        if (T.seat && pipSitsIn(T.seat) && T.floor === house.floor) {
          f.wait = T.seat; const sx = T.x > (FLOORS[T.floor]?.W ?? W) / 2 ? -22 : 22; T = { ...T, ...freeNear(T.floor, T.x + sx, T.y + 8, id === "patches"), seat: null, face: sx < 0 ? "E" : "W" };
          sayOnce(id, "seat" + T.floor, id === "mom" ? pick(["Comfy, sweetie? I'll wait.", "Oh! Keeping my chair warm?"]) : pick(["Hrmph. My chair, sprout… go on, then.", "Warmin' it up for me, eh?"]));
        } else if (pipSpotAt(T)) {
          // (Pip's on his way to use something, or using it, right where they were headed: they wait an arm's length off)
          const P = house.pipSpot, sx = T.x <= P.x ? -22 : 22; f.wait = "pip"; T = { ...T, ...freeNear(T.floor, P.x + sx, P.y + 2, id === "patches"), seat: null, face: sx < 0 ? "E" : "W" };
        }
        else said[id] = null;
        // a spot someone's already standing on: one arm's length beside it
        if (!T.seat && !T.bed && !T.lap && !T.sill && !T.hide) for (const b of bodies(T.floor, id)) if (!b.moving && gapTo(b, T) < (b.r + (BODY[id] ?? 8))) { const side = T.x < b.x ? -1 : 1; T = { ...T, ...freeNear(T.floor, clamp(b.x + side * (b.r + (BODY[id] ?? 8) + 4), 8, W - 8), T.y, id === "patches"), face: side < 0 ? "E" : "W" }; break; }
        // (getting up out of a chair: a step forward out of it first, never a walk through the chair itself)
        if (f.seat && !T.seat && !f.stepOut) { const a = seatApp(f.floor, SEAT_ITEM[f.seat], 7); if (a) { const to = freeNear(f.floor, a.x, a.y, id === "patches"); f.stepOut = { ax: f.x, ay: f.y, bx: to.x, by: to.y, t: 0 }; } }
        f.T = T; f.seat = T.seat ?? null; f.bed = T.bed ?? null; f.hide = Boolean(T.hide); f.lap = Boolean(T.lap); f.sill = Boolean(T.sill);
        if (!house.inside) continue;
        if (id === "patches" && catPerch(f, n, T, sdt)) continue;
        const bx = f.x, by = f.y;
        stepFollower(f, n, T, sdt);
        // the unstick net for the family indoors (shared/village-nav.js nav.watch): walking and stuck with no way out, or
        // walked into a piece, they glide to the nearest free spot (the last steps into a chair, a bed, a hiding place: left alone)
        { const into = T.seat || T.bed || T.hide || T.lap || T.sill, N = nav[f.floor];
          const Fw = FLOORS[f.floor]?.W ?? W, Fd = FLOORS[f.floor]?.D ?? 0, edge = T.x < 8 || T.x > Fw - 8 || T.y < 6 || T.y > Fd - 12;   // (walking out of the door, or to a spot off this floor's plan: left to their routine)
          if (N && f.moving && !edge && !f.climb && !f.stepOut && f.floor === T.floor && !(into && Math.hypot(T.x - f.x, T.y - f.y) < 24)) { f.navWatch = true; N.watch(f, sdt, Math.hypot(f.x - bx, f.y - by)); }
          else if (f._ug) { f._ug.t = 0; f._ug.tried = 0; f._ug.inT = 0; f._ug.x = f.x; f._ug.y = f.y; } }
      }
      // Biscuit in the hall for a moment (he slipped in behind Pip): Mom shoos him out
      if (house.dogIn) tickDogIn(dt);
    }
    function stepFollower(f, n, T, dt) {
      const G = GROUND, U = UPPER;
      if (f.stepOut) { const so = f.stepOut; so.t += dt / 0.35; const k = Math.min(1, so.t); f.x = so.ax + (so.bx - so.ax) * k; f.y = so.ay + (so.by - so.ay) * k; f.moving = true; f.dir = "S"; f.gait = (f.gait + dt * 1.2) % 1; if (k >= 1) f.stepOut = null; return; }
      if (f.climb) {   // up or down the stairs, step by step (seen on whichever floor Pip's on: the floors swap at the top)
        const c = f.climb; c.t += dt / c.dur;
        const k = Math.min(1, c.t), P = c.path ?? (c.up ? STAIR.upPath : STAIR.downPath);   // (c.path: the cellar steps)
        let i = 0; while (i < P.length - 2 && k > P[i + 1].k) i++;
        const a = P[i], b = P[i + 1], u = Math.min(1, Math.max(0, (k - a.k) / (b.k - a.k)));
        f.floor = b.f === a.f ? a.f : (u < 1 ? a.f : b.f); f.x = a.x + (b.x - a.x) * u; f.y = a.y + (b.y - a.y) * u; f.z = zAt(f.floor, f.x, f.y);
        f.moving = true; f.dir = c.up ? "N" : "S"; f.gait = (f.gait + dt * 1.5) % 1;
        if (k >= 1) { const e = P[P.length - 1]; f.climb = null; f.z = 0; f.floor = e.f; f.x = e.x; f.y = e.y; }
        return;
      }
      f.z = 0;
      let tx = T.x, ty = T.y, wantClimb = 0;
      // (another floor: to the nearer end of the first stair on the way, then up or down it — house.stairHop)
      const hop = T.floor !== f.floor ? stairHop(f.floor, T.floor, f.id, Boolean(game.scenes?.indoorTarget?.(n)), f) : null;
      if (hop) { tx = hop.x; ty = hop.y; wantClimb = hop; }
      else if (T.floor !== f.floor && stairLinks().length) { tx = f.x; ty = f.y; }   // (no stair they may take: they stay on their floor)
      else if (T.floor !== f.floor) { if (f.floor === 0) { tx = G.stairs.foot.x; ty = G.stairs.foot.y; wantClimb = 1; } else { tx = U.stairs.top.x; ty = U.stairs.top.y; wantClimb = -1; } }
      if (T.lap) { f.x = tx; f.y = ty; f.floor = T.floor; f.moving = false; return; }
      const d = Math.hypot(tx - f.x, ty - f.y);
      const N = nav[f.floor], me = BODY[f.id] ?? 8;
      // Pip coming through (a doorway, a hall): step aside out of his way
      if (house.inside && house.floor === f.floor && !f.seat) {
        const q = pipIn(), pm = Math.hypot(pc.vx, pc.vy);
        if (pm > 6 && gapTo(q, f) < me + BODY.pip + 4 && (pc.vx * (f.x - q.x) + pc.vy * (f.y - q.y)) > 0) {
          const ux = -pc.vy / pm, uy = pc.vx / pm, s0 = (f.x - q.x) * ux + (f.y - q.y) * uy >= 0 ? 1 : -1, st = 30 * dt;
          const nx = f.x + ux * s0 * st, ny = f.y + uy * s0 * st;
          if (!N || N.free(nx, ny, f)) { f.x = nx; f.y = ny; f.moving = true; f.dir = V.dirOf(ux * s0, uy * s0); f.gait = (f.gait + st / (STRIDE[f.id] ?? 22)) % 1; return; }
        }
      }
      if (d < 1.2) {
        f.x = tx; f.y = ty; f.moving = false; f.block = 0;
        if (typeof wantClimb === "object") f.climb = wantClimb.climb(f);
        else if (wantClimb) f.climb = { t: 0, dur: wantClimb > 0 ? 3.4 : 3, up: wantClimb > 0 };
        return;
      }
      // (the last few steps go straight: into a chair, up to the stove)
      let close = d < 14 && roomAt(f.floor, f.x, f.y) === roomAt(f.floor, tx, ty);
      // (straight in only when nothing stands in the way, or it IS the chair they're sitting down in)
      if (close && N && !f.seat && !f.bed && !(N.free(tx, ty, f) && N.free((f.x + tx) / 2, (f.y + ty) / 2, f))) close = false;
      // walking pace (interior px are world px; the rooms are bigger than the window shows: a brisk catch-up when far)
      const base = (n.speed ?? 22) * 1.35, far = d > 70 || !MOVING.has(n.act) && d > 24, sp = base * (far ? 1.7 : 1);
      const fwA = V.FalseWalls?.allow(FLOORS[f.floor], "npc"); if (fwA || f._fwA) { f.navAllow = fwA; f._fwA = Boolean(fwA); }   // (the false walls the family may use)
      const p = N && !close ? N.toward(f, tx, ty, vil.rt ?? vil.t) : { x: tx, y: ty };
      const dx = p.x - f.x, dy = p.y - f.y, dd = Math.hypot(dx, dy) || 1, step = Math.min(dd, sp * dt);
      let nx = f.x + dx / dd * step, ny = f.y + dy / dd * step;
      // personal space: never walk into someone (wait a moment, then go round them: a waypoint beside them, on whichever
      // side is clear, a body's width off; a narrow spot with nobody giving way: after a few seconds they squeeze past)
      if (f.detour) {
        const D2 = f.detour, ex = D2.x - f.x, ey = D2.y - f.y, ed = Math.hypot(ex, ey);
        D2.t += dt;
        if (ed < 1.5 || D2.t > 2.5) f.detour = null;
        else { const st2 = Math.min(ed, sp * dt); f.x += ex / ed * st2; f.y += ey / ed * st2; f.dir = V.dirOf ? V.dirOf(ex, ey) : f.dir; f.gait = (f.gait + st2 / (STRIDE[f.id] ?? 22)) % 1; f.moving = true; return; }
      }
      const near = bodies(f.floor, f.id).find((b) => gapTo(b, { x: nx, y: ny }) < b.r + me && gapTo(b, { x: nx, y: ny }) < gapTo(b, f));
      if (near && f.block >= 3.5 && near.id === "pip" && f.id !== "patches") sayOnce(f.id, "scuse", f.id === "mom" ? pick(["Scuse me, sweetie!", "Pardon me, sweetie!"]) : pick(["Pardon me, sprout.", "Comin' through, sprout."]));
      if (near && !(close && f.seat) && f.block < 3.5) {
        f.block += dt;
        if (f.block < 0.45) { f.moving = false; return; }
        const ux = -dy / dd, uy = dx / dd, off = near.r + me + 5;
        for (const s0 of (near.x - f.x) * ux + (near.y - f.y) * uy > 0 ? [-1, 1] : [1, -1]) {
          const px = near.x + ux * s0 * off + dx / dd * 4, py = near.y + uy * s0 * off / 1.6 + dy / dd * 2;
          if (!N || N.free(px, py, f) && N.free((f.x + px) / 2, (f.y + py) / 2, f)) { f.detour = { x: px, y: py, t: 0 }; break; }
        }
        if (!f.detour) { f.moving = false; return; }
        return;
      } else if (!near) f.block = Math.max(0, f.block - dt * 0.5);
      f.x = nx; f.y = ny;
      if (step > 0.01) { f.dir = V.dirOf ? V.dirOf(dx, dy) : f.dir; f.gait = (f.gait + step / (STRIDE[f.id] ?? 22)) % 1; f.moving = true; }
    }

    // ---- Patches indoors: up onto the furniture (a hop with an arc), and into laps
    // perch: { id, x, y (where she sits, interior), z (the surface's height), sortY (draw just in front of the piece) }
    // (a lap: drawn just in front of whoever's sitting there, who's drawn in front of their chair)
    function lapSort(who) {
      if (who === "pip") return (house.pipSortY?.() ?? pipIn().y) + 0.3;
      const f = house.followers[who], it = f?.seat ? itemIx[f.floor].get(SEAT_ITEM[f.seat]) : null;
      return it ? it.y + 1.3 : (f?.y ?? 0) + 0.9;
    }
    function perches() {
      if (house.floor !== 0) return [];
      const gp = house.followers.grandpip, gpIn = gp && gp.seat === "armchair" && npc("grandpip").seated, gpSleeps = gp?.seat === "armchair" && /doze|readDoze/.test(npc("grandpip").act);
      const it = (id) => itemIx[0].get(id);
      const mid = (id, dx = 0) => { const r = footOf(0, id); return { x: (r.x0 + r.x1) / 2 + dx, y: (r.y0 + r.y1) / 2 }; };
      const seatEnd = (id) => { const q = it(id), m = LIB.meta(q.n)?.seats?.[q.rot ?? "S"]; const e = m?.length ? m[m.length - 1] : LIB.seat(q); return e ? { x: q.x + e.x, y: q.y + e.y } : { x: q.x, y: q.y - 6 }; };
      // (from the pieces themselves: the settee's end seat, the bed's mattress, the table's top, the hutch's top — each only
      // where the building has the piece: a test-play draft may not)
      const has = (...ids) => ids.every((id) => it(id));
      const out = [
        has("settee") && { id: "settee", ...seatEnd("settee"), z: 11, sortY: it("settee").y + 0.2, w: 3 },
        has("cushion") && { id: "cushion", x: it("cushion").x, y: it("cushion").y - 2, z: 4, sortY: it("cushion").y + 0.2, w: 3 },
        has("gpBed") && { id: "gpBed", ...mid("gpBed", 6), z: 14, sortY: it("gpBed").y + 0.2, w: 1.5 },
        has("kTable") && { id: "table", ...mid("kTable", 16), z: (LIB.surf(it("kTable")) ?? 17) + 0.5, sortY: it("kTable").y + 0.2, w: 0.8, naughty: true },
        has("hutch") && { id: "hutch", ...mid("hutch", 0), z: 62, sortY: it("hutch").y + 0.2, w: 0.6 },
      ].filter(Boolean);
      if (has("armchair") && !gpIn && !pipSitsIn("armchair")) { const p = seatOn(0, "armchair"); out.push({ id: "armchair", x: p.x, y: p.y, z: (p.z ?? 10.4) + 1, sortY: it("armchair").y + 0.2, w: 2 }); }
      if (gpIn) out.push({ id: "gpLap", lap: "grandpip", x: gp.x, y: gp.y, z: 7, sortY: lapSort("grandpip"), w: gpSleeps ? 4 : 1.5 });
      if (pc.using && SEAT_OF.has(pc.using.id) && pc.state === "sitting" && SEAT_OF.get(pc.using.id).floor === house.floor && !SEAT_OF.get(pc.using.id).behind) { const q = pipIn(); out.push({ id: "pipLap", lap: "pip", x: q.x, y: q.y, z: 5, sortY: lapSort("pip"), w: 2.5 }); }
      return out;
    }
    house.perches = perches;
    function catPerch(f, n, T, dt) {
      const P = f.cat ??= { next: rnd(4, 9), perch: null, hop: null, until: 0, at: 0 };
      // mid-hop: an arc from where she was to where she's going (0.45 s)
      if (P.hop) {
        const h = P.hop; h.t += dt / 0.45; const k = Math.min(1, h.t);
        f.x = h.ax + (h.bx - h.ax) * k; f.y = h.ay + (h.by - h.ay) * k; f.z = h.az + (h.bz - h.az) * k + Math.sin(k * Math.PI) * 10;
        f.moving = false; f.dir = h.bx >= h.ax ? "E" : "W"; f.sortY = h.down ? null : h.sortY;
        if (k >= 1) { P.hop = null; f.z = h.bz; if (h.down) { P.perch = null; f.sortY = null; } }
        return true;
      }
      const pf = P.perch;
      if (pf) {
        // follow a lap (it's a person: they may shift); down when it's over, when she's wanted, or shooed off the table
        const lapGone = pf.lap === "grandpip" ? !(house.followers.grandpip?.seat === "armchair") : pf.lap === "pip" ? !(pc.state === "sitting" && pc.using && SEAT_OF.has(pc.using.id)) : false;
        if (pf.lap === "grandpip") { const g = house.followers.grandpip; if (g) { f.x = g.x; f.y = g.y; f.sortY = lapSort("grandpip"); } }
        if (pf.lap === "pip" && !lapGone) { const q = pipIn(); f.x = q.x; f.y = q.y; f.sortY = lapSort("pip"); }
        // (her armchair perch wanted by someone to sit in: Pip first, or GrandPip coming for his chair: down she hops)
        const wanted = pf.id === "armchair" && (pipSitsIn("armchair") || (pc.state === "walk" && house.pipSpot?.until > game.t && Math.hypot(house.pipSpot.x - pf.x, house.pipSpot.y - pf.y) < 8) || house.followers.grandpip?.T?.seat === "armchair");
        let shoo = false;
        if (pf.naughty && !P.shooed && npc("mom").inside && house.followers.mom?.floor === 0 && !house.followers.mom?.bed && vil.rt - P.at > 2.5) { shoo = true; P.shooed = true; vil.say?.("mom", pick(["Patches! Off the table!", "Not on the table, missy!", "Shoo! Down you get!"]), "neutral", 2); }
        if (lapGone || shoo || wanted || !P.force && (MOVING.has(n.act) || n.lap || n.inSill) || vil.rt > P.until || house.floor !== 0) {
          const { x: lx, y: ly } = freeNear(0, clamp(pf.x + (pf.x > W / 2 ? -12 : 12), 8, W - 8), clamp(pf.y + 10, 8, GROUND.D - 6), true);
          P.hop = { ax: f.x, ay: f.y, az: f.z, bx: lx, by: ly, bz: 0, t: 0, down: true }; P.next = rnd(10, 25);
          return true;
        }
        f.moving = false; if (!pf.lap) f.sortY = pf.sortY; return true;
      }
      f.sortY = null;
      // up she goes now and then, when she's just sitting about (not on Mom's lap or a sill: the sim has those)
      if (!P.force && (T.lap || T.sill || MOVING.has(n.act)) || f.floor !== 0 || house.floor !== 0) return false;
      if ((P.next -= dt) > 0) return false;
      if (!P.goal) {
        const list = perches().filter((p) => Math.hypot(p.x - f.x, p.y - f.y) < 140); P.next = rnd(6, 14);
        if (!list.length) return false;
        let tot = list.reduce((a, p) => a + p.w, 0), r = Math.random() * tot; P.goal = list[0];
        for (const p of list) { r -= p.w; if (r <= 0) { P.goal = p; break; } }
        P.goalT = 0;
      }
      // walk to its foot first, then hop
      const g = P.goal; P.goalT += dt;
      const foot = freeNear(0, clamp(g.x + (g.x > f.x ? -10 : 10), 8, W - 8), clamp(g.y + 9, 8, GROUND.D - 6), true);
      if (Math.hypot(foot.x - f.x, foot.y - f.y) > 3 && P.goalT < 8) { P.next = 0; stepFollower(f, n, { ...T, x: foot.x, y: foot.y }, dt); return true; }
      P.goal = null; if (P.goalT >= 8) { P.next = rnd(6, 12); return false; }
      P.perch = g; P.at = vil.rt; P.until = vil.rt + rnd(18, 45); P.shooed = false;
      P.hop = { ax: f.x, ay: f.y, az: 0, bx: g.x, by: g.y, bz: g.z, t: 0, sortY: g.sortY };
      audio?.sfx("catJump", { x: pc.x, y: pc.y, k: 0.4 });
      return true;
    }

    // what the renderers draw for a family member indoors: a copy of their sim self at the follower's place, walking
    // while the follower walks, else doing just what they do (stirring, knitting, reading…); asleep: lying in bed, the
    // head on the pillow under the quilt
    // (the beds are landscape, the headboard on the left: a sleeper lies along the bed, the head on the pillow, the feet
    // toward the footboard, the quilt over them from the turned-down sheet on; the bed sprite's meta.lie says where)
    const BEDS = { mom: { floor: 1, id: "momBed", n: "bed_mom" }, gp: { floor: 0, id: "gpBed", n: "gpBed" }, pip: { floor: 1, id: "pipBed", n: "bed_pip" } };
    for (const B of Object.values(BEDS)) { const it = itemIx[B.floor].get(B.id); if (it) B.n = it.n; }   // (the bed that really stands there)
    house.BEDS = BEDS;
    const lieOf = (n) => V.Interior?.sprites?.["3d"]?.[n]?.meta?.lie ?? { headDx: -15, quiltDx: -9, z: 12, dy: -12 };
    // where someone of this height lies in a bed: their feet (the point they're drawn from, turned onto their back)
    // (a library bed, tools/furniture-library.md: meta.lieAll[rot] = { head, feet, z, dir (the way the head points) }; the
    // sleeper lies from the pillow toward the foot, drawn turned onto their back; the bed's "over" layer (the quilt over
    // them, a footboard in front) goes back over them: draw the bed, the sleeper, then over)
    house.lieAt = (key, height = 40) => {
      const B = BEDS[key], it = itemIx[B.floor].get(B.id), o = origin(B.floor), Lr = LIB.meta(it?.n)?.lieAll?.[it?.rot ?? "S"];
      if (Lr?.head && (Lr.dir === "W" || Lr.dir === "E")) {
        const sg = Lr.dir === "W" ? 1 : -1, hx = it.x + Lr.head.x, hy = it.y + Lr.head.y;
        return { x: o.x + hx + sg * Math.max(20, height * 0.92), y: o.y + hy, z: Lr.z, sortY: o.y + it.y + 0.4, inBed: { n: it.n, rot: it.rot ?? "S", st: "slept", x: o.x + it.x, y: o.y + it.y, lie: true, dir: Lr.dir }, head: { x: hx, y: hy } };
      }
      const L2 = lieOf(B.n); return { x: o.x + it.x + L2.headDx + Math.max(20, height - 6), y: o.y + it.y + L2.dy, z: L2.z, sortY: o.y + it.y + 0.4, inBed: { n: B.n, x: o.x + it.x, y: o.y + it.y, quiltDx: L2.quiltDx, lie: true }, head: { x: it.x + L2.headDx, y: it.y + L2.dy } }; };
    // (creator C30: anyone in any bed of the building — a generated building's people in theirs — the same way: a library
    // bed's meta.lieAll for a bed along the wall (W / E), else lying along it from its pillow end; null for no such bed)
    house.lieIn = (fl, itemId, height = 40) => {
      const it = itemIx[fl]?.get(itemId); if (!it) return null;
      const o = origin(fl), rot = it.rot ?? "S", M = LIB.meta(it.n), Lr = M?.lieAll?.[rot], z = Lr?.z ?? M?.lie?.z ?? 12;
      const bed = { n: it.n, rot, st: "slept", x: o.x + it.x, y: o.y + it.y, lie: true };
      if (Lr?.head && (Lr.dir === "W" || Lr.dir === "E")) {
        const sg = Lr.dir === "W" ? 1 : -1, hx = it.x + Lr.head.x, hy = it.y + Lr.head.y;
        return { x: o.x + hx + sg * Math.max(20, height * 0.92), y: o.y + hy, z: Lr.z, sortY: o.y + it.y + 0.4, inBed: { ...bed, dir: Lr.dir }, head: { x: hx, y: hy } };
      }
      // (by the bed's own footprint: a long one lying across it, the head to the west; a tall one — the head at the back
      // wall, as a rope bed or a cot along the side wall — lying back, drawn foreshortened, the head on the pillow)
      const r = footOf(fl, itemId) ?? { x0: it.x - 15, y0: it.y - 11, x1: it.x + 15, y1: it.y };
      if (r.x1 - r.x0 >= r.y1 - r.y0) { const hx = r.x0 + 5, cy = (r.y0 + r.y1) / 2 - 1; return { x: o.x + Math.min(hx + Math.max(20, height * 0.92), r.x1 + 6), y: o.y + cy, z, sortY: o.y + it.y + 0.4, inBed: { ...bed, dir: "W" }, head: { x: hx, y: cy } }; }
      const cx = (r.x0 + r.x1) / 2, hy = r.y0 + 6; return { x: o.x + cx, y: o.y + Math.min(hy + height * 0.62, r.y1 - 2), z, sortY: o.y + it.y + 0.4, inBed: { ...bed, dir: "N" }, head: { x: cx, y: hy } };
    };
    house.proxy = (id) => {
      const n = npc(id), f = house.followers[id]; if (!n || !f || f.floor !== house.floor || f.hide) return null;
      const o = origin(f.floor), q = Object.assign({}, n, { x: o.x + f.x, y: o.y + f.y, z: f.z ?? 0, visible: true, inside: true, perch: false, zOver: null, sortY: null, den: null, grooving: false, inSill: null });
      if (f.bed) {
        const at = house.lieAt(f.bed, n.head ?? 40);
        return Object.assign(q, { x: at.x, y: at.y, z: at.z, sortY: at.sortY, act: "stand", face: "sleep", dir: "S", look: "S", moving: false, gait: 0, gaitKind: null, seated: false, held: null, gesture: null, actDur: 0, inBed: at.inBed });
      }
      if (f.moving) Object.assign(q, { act: n.act === "hurry" ? "hurry" : "walk", dir: f.dir, look: f.dir, gait: f.gait, moving: true, gaitKind: "walk", seated: false, actDur: 0, k: 0 });
      else if (MOVING.has(n.act) || f.wait) Object.assign(q, { act: n.id === "patches" ? "sit" : "stand", moving: false, gait: 0, gaitKind: null, seated: false, dir: f.T?.face ?? n.dir, look: f.T?.face ?? n.dir });
      else if (f.T?.face && !n.seated && !n.attention) Object.assign(q, { dir: f.T.face, look: f.T.face });
      if (f.seat) { const ch = itemIx[0].get(SEAT_ITEM[f.seat]), d = (ch && seatOn(0, ch.id)?.dir) || "S"; Object.assign(q, { seated: true, dir: d, look: d }); if (ch) q.sortY = o.y + ch.y + 0.5; }
      if (id === "patches") {
        const P = f.cat;
        if (P?.hop) Object.assign(q, { act: "leap", actDur: 0.45, actT: P.hop.t * 0.45, k: Math.min(1, P.hop.t), dir: f.dir, look: f.dir, moving: false });
        else if (P?.perch && n.sceneBy !== "pat") Object.assign(q, { act: P.perch.lap ? "loaf" : (vil.rt - P.at) % 30 > 12 ? "nap" : "perch", moving: false, dir: "S", look: "S", face: P.perch.lap ? "happy" : q.face });
        if (f.sortY != null) q.sortY = o.y + f.sortY;
      }
      if (f.lap) { q.z = 6;   // (the same lap height as on the porch: village-patches LAP)
        q.sortY = o.y + lapSort("mom"); q.act = n.sceneBy === "pat" ? n.act : "loaf"; }
      if (f.sill) q.z = 4;
      // (the cellar: sinking through the hatch, drawn clipped at its front edge; Patches hunting mice down there)
      { const cy = house.cellar?.clipY?.(f.floor, f.x, f.y, f.z); q.clipY = cy != null ? o.y + cy : null; if (id === "patches" && !f.cat?.perch && !f.cat?.hop) { const cp = house.cellar?.catPose?.(f); if (cp) Object.assign(q, cp); } }
      // (talking to Pip: turned to him)
      if (n.attention && !n.seated && !f.moving) { const p = pipIn(), dr = V.dirOf(p.x - f.x, p.y - f.y); q.dir = q.look = dr; }
      return q;
    };
    house.drawList = () => {
      const out = [];
      for (const id of PEOPLE_AND_CAT) { const q = house.proxy(id); if (q) out.push(q); }
      if (house.dogIn && house.floor === 0) out.push(house.dogIn.q);
      return out;
    };

    // ---------------------------------------------------------------------------------------------- Biscuit stays out
    // He waits on the porch mat while Pip's indoors; if he slips in behind Pip, Mom (or Pip) shoos him out
    function dogWait() {
      const dog = npc("biscuit");
      if (!dog || !dog.visible || dog.inside || dog.den || dog.sceneBy || !dog.safe || dog.pending || vil.house.night || vil.flags.bed || !K.moveTo) return;
      dog.pending = function* () {
        dog.follow = 0;
        yield* K.moveTo(dog, L.doorPt.x + rnd(-4, 4), L.doorPt.y + 7, { act: "trot" });
        dog.dir = "N"; K.setAct(dog, "lie"); dog.face = "neutral";
        let t = 0; const dur = rnd(30, 60);
        yield (dt) => (t += dt) > dur || !house.inside;
        if (!house.inside) { dog.wag = 2; K.setAct(dog, "stand"); }
      };
    }
    function dogSlipsIn() {
      const dog = npc("biscuit");
      if (!dog?.visible || dog.den || dog.sceneBy || vil.house.night) return false;
      if (Math.hypot(dog.x - L.doorPt.x, (dog.y - L.doorPt.y) * 1.3) > 40 || Math.random() < 0.4) return false;
      const o = origin(0);
      house.dogIn = { t: 0, q: Object.assign({}, dog, { x: o.x + GROUND.frontDoor.x + 6, y: o.y + GROUND.D - 6, z: 0, visible: true, inside: true, act: "sniffWalk", dir: "N", look: "N", gait: 0, moving: true, gaitKind: "sniffWalk", den: null, perch: false, zOver: null, sortY: null, held: null }) };
      return true;
    }
    function tickDogIn(dt) {
      const D = house.dogIn, q = D.q, o = origin(0); D.t += dt;
      const mom = npc("mom"), momHere = mom.inside && house.followers.mom?.floor === 0 && !UPSTAIRS.has(H.inside?.mom);
      if (D.t < 1.6) { q.y = o.y + GROUND.D - 6 - D.t * 14; q.x = o.x + GROUND.frontDoor.x + 6 + Math.sin(D.t * 3) * 6; q.gait = (D.t * 1.4) % 1; q.dir = q.look = "N"; }
      else if (D.t < 3.6) {
        if (!D.said) { D.said = true; if (momHere) { vil.say?.("mom", pick(["Out, you! No dogs in the house!", "Biscuit! Out! Shoo, shoo!", "Not on my clean floor, mister — out!"]), "neutral", 2.2); } else pc.say(pick(["Sorry, boy — no dogs in the house!", "Out you go, Biscuit! Mom's rules!"]), "happy"); audio?.sfx("whine", { x: L.doorPt.x, y: L.doorPt.y, k: 0.5 }); }
        Object.assign(q, { act: "sit", moving: false, gaitKind: null, dir: "S", look: "S", face: "sad" });
      } else if (D.t < 5) { const k = (D.t - 3.6) / 1.4; Object.assign(q, { act: "trot", moving: true, gaitKind: "trot", dir: "S", look: "S", face: "neutral" }); q.y = o.y + GROUND.D - 29 + k * 32; q.gait = (D.t * 2) % 1; }
      else { house.dogIn = null; const dog = npc("biscuit"); if (dog?.visible) { dog.x = L.doorPt.x; dog.y = L.doorPt.y + 6; dog.dir = "S"; } dogWait(); }
    }
    // (an old routine that still sends him in — e.g. a save from before: straight back out)
    function dogKeepOut() {
      const dog = npc("biscuit");
      if (dog?.inside && !dog.pending && !dog.interrupt && K.comeOut) dog.pending = function* () { yield* K.comeOut(dog); };
    }

    // ---------------------------------------------------------------------------------------------- doors, the clock, lights
    const doorOpen = {};   // door id → 0..1 (opens as anyone passes, then swings shut)
    function tickDoors(dt) {
      const f = house.floor, q = pipIn();
      for (const F of FLOORS) for (const d of F.doors) {
        let near = false, by = null;
        const cy = (d.y0 + d.y1) / 2;
        if (house.inside && F.id === f && Math.abs(q.x - d.x) < 16 && Math.abs(q.y - cy) < 18) { near = true; by = q; }
        for (const id of PEOPLE_AND_CAT) { const fo = house.followers[id]; if (fo && fo.floor === F.id && Math.abs(fo.x - d.x) < 16 && Math.abs(fo.y - cy) < 18) { near = true; by ??= fo; } }
        if (d.lock?.locked) near = false;   // (a swinging door model that's locked stays shut)
        { const hd = house.doorHold?.[d.id]; if (hd && hd.until > game.t) near = hd.open; }   // (held open or shut by a cutscene's door step)
        const was = doorOpen[d.id] ?? 0, now = clamp(was + (near ? 6 : -2.5) * dt, 0, 1);
        if (was < 0.05 && now >= 0.05 && house.inside && F.id === f) audio?.sfx("door", { x: pc.x, y: pc.y, k: vil.house.night ? 0.35 : 0.6 });
        // (a door that swings both ways — the pantry's — swings AWAY from whoever pushes it; lib-doors3d.js)
        if (d.both && was < 0.05 && now >= 0.05 && by) d.away = ((by.x - d.cx) * d.nx + (by.y - d.cy) * d.ny) > 0 ? "out" : "in";
        // (a swinging door model's leaf, swung open, stands in the room: it blocks a strip there while it's open)
        if (d.n && !d.slide && (was > 0.5) !== (now > 0.5)) doorLeaf(F, d, now > 0.5);
        else if (d._leafWait && now > 0.5) doorLeaf(F, d, true);   // (the leaf swung open over someone: solid once they're clear of it)
        doorOpen[d.id] = now;
      }
      V.FalseWalls?.tick(house, FLOORS, game);
    }
    house.doorOpen = (id) => (doorOpen[id] ?? 0) > 0.5;
    house.doorK = (id) => doorOpen[id] ?? 0;   // (how far open, 0–1: the swinging models pick their frame from it)
    function doorLeaf(F, d, open) {
      const N = nav[F.id]; if (!N?.add) return;
      const id = "doorLeaf_" + d.id; if (!open) { d._leafWait = false; N.remove(id); return; }
      const sg = (d.both ? d.away : d.params?.swing) === "out" ? -1 : 1, ex = d.hx + d.nx * sg * d.lw, ey = d.hy + d.ny * sg * d.lw;
      const r = { id, x0: Math.min(d.hx, ex) - 1, y0: Math.min(d.hy, ey) - 1, x1: Math.max(d.hx, ex) + 1, y1: Math.max(d.hy, ey) + 1 };
      // (never solid on top of someone: a door opened by Pip walking up on its swing side put the leaf's strip right over
      // his feet — the move fuzz, in every generated building with swinging doors. It waits until they're clear of it.)
      const over = (b, rx, ry) => b.x > r.x0 - rx && b.x < r.x1 + rx && b.y > r.y0 - ry && b.y < r.y1 + ry;
      const q = house.inside && house.floor === F.id ? pipIn() : null;
      d._leafWait = Boolean((q && over(q, 4, 2)) || PEOPLE_AND_CAT.some((k) => { const fo = house.followers[k]; return fo && fo.floor === F.id && over(fo, 4, 2); }));
      if (!d._leafWait) N.add(r);
    }
    // the grandfather clock: chimes the hour while Pip's inside (a few soft bongs, bounded)
    let lastHour = null;
    function tickClock() {
      const h = Math.floor(vil.clock?.hourShown?.() ?? vil.clock?.hourNow?.() ?? 0);   // (the hour its hands show: the sky's)
      if (lastHour == null) { lastHour = h; return; }
      if (h !== lastHour) { lastHour = h; if (house.inside && audio?.tone && !house.clockStopped) { const n = ((h + 11) % 12) + 1; const cel = house.floor === 2; for (let i = 0; i < n; i++) audio.tone({ type: "sine", f0: 392, f1: 388, dur: 1.4, vol: cel ? 0.016 : 0.05, delay: i * 1.1, lp: cel ? 420 : 1800 }); } }
    }
    const hourText = () => {
      const d = new Date(Date.now() + skipMs()), sh = vil.clock?.hourShown?.(), h = sh != null ? Math.floor(sh) : d.getHours(), m = sh != null ? Math.floor((sh % 1) * 60) : d.getMinutes(), hh = ((h + 11) % 12) + 1, nx = ((h + 12) % 12) + 1;
      const q = Math.round(m / 15) % 4;
      const ap = h < 12 ? "in the morning" : h < 17 ? "in the afternoon" : h < 21 ? "in the evening" : "at night";
      if (m >= 53) return "Almost " + nx + " o'clock!";
      return (q === 0 ? hh + " o'clock" : q === 1 ? "Quarter past " + hh : q === 2 ? "Half past " + hh : "Quarter to " + nx) + " " + ap + ".";
    };
    // the flame lights (§12): who's lit what, unless Pip lit or blew it out himself (then his choice holds a while)
    function lampOn(key) {
      const st = vil.clock?.st, dark = st?.dark ?? 0, stormy = (vil.weather?.st?.rain ?? 0) > 0.5 || Boolean(st?.storm?.gloom > 0.3);
      const awake = !vil.house.night && !vil.flags.bed;
      { const fix = V.BuildingRun?.lampFix?.(key); if (fix != null) return fix; }   // (frozen lit / out in the editor)
      const ov = house.lightOver[key]; if (ov && ov.until > game.t) return ov.on;
      { const nl = V.BuildingRun?.npcLamp?.(key); if (nl != null) return nl; }   // ("npc:mom" in the data: lit on Mom's rounds)
      switch (key) {
        case "hall": case "parlor": case "mantel": return awake && (dark > 0.3 || stormy);
        case "kitchen": return awake && dark > 0.3 && (npc("mom").inside && house.followers.mom?.floor !== 1);
        case "dining": return awake && dark > 0.3 && (Boolean(vil.flags.meal) || house.inside && house.floor === 0 && roomAt(0, pipIn().x, pipIn().y).id === "dining");
        case "gpCandle": return H.inside?.grandpip === "asleep" && vil.rt - (house.gpBedAt ?? -1e9) < 150;
        case "momCandle": return (H.candle ?? 0) > 0.3;
        case "nightLight": return (H.nightLight ?? 0) > 0.5;
        case "pipCandle": case "desk": return house.inside && house.floor === 1 && dark > 0.35 && roomAt(1, pipIn().x, pipIn().y).id === "pipRoom" && !(house.lightOver[key]?.until > game.t);
      }
      if (String(key).startsWith("b:")) return Boolean(V.BuildingRun?.lampOn?.(key, house, game));   // (a lamp made in the editor)
      return false;
    }
    house.lampOn = lampOn;
    // the state of every changing piece, read by the draw (village-house-draw.js) and the prompts
    house.ctx = () => {
      const gp = npc("grandpip"), mom = npc("mom"), st = vil.clock?.st, dark = st?.dark ?? 0;
      const hearthK = H.hearth ?? 0.35;
      return {
        gpAsleep: H.inside?.grandpip === "asleep", momAsleep: H.inside?.mom === "asleep" || H.inside?.mom === "bed",
        pipes: pipesState(), banjoHome: !(gp.held === "banjo" || H.banjoIn || vil.banjo?.visible),
        flushing: house.flush > game.t, pumping: house.pump > game.t, stove: (H.stove ?? 0) > 0.1, meal: Boolean(vil.flags.meal),
        swing: Math.floor(game.t * 4) % 8, hearth: vil.house.night ? "embers" : hearthK > 0.55 || dark > 0.3 ? "lit" : "embers",
        momInRocker: mom.inside && mom.seated && house.followers.mom?.seat === "rocker", caseOpen: house.caseOpen > game.t,
        basket: basketState(), pipSlept: house.sleptAt > game.t - 20, chestOpen: house.chest > game.t, dark,
        pieSafe: house.pieSafe > game.t, table: offerNow() || vil.flags.meal ? "set" : "linen",
        // (the library pieces' states: someone in each bed (the quilt pulled up over them), the rocker rocking while
        // someone sits in it, the piano open with its music while it's played, the linen chest open a moment)
        gpInBed: house.followers.grandpip?.bed === "gp", momInBed: house.followers.mom?.bed === "mom", pipInBed: Boolean(house.pipBed),
        rock: (mom.inside && mom.seated && house.followers.mom?.seat === "rocker") || pipSitsIn("rocker") ? ROCK[Math.floor(game.t * 2.4) % 4] : "still",
        piano: (house.pianoUntil ?? 0) > game.t, linenOpen: (house.linen ?? 0) > game.t,
      };
    };
    const ROCK = ["back", "still", "forward", "still"];
    let pipesC = { t: -1, v: "old" };
    function pipesState() {
      if (game.t - pipesC.t < 5) return pipesC.v;
      const g = store.get("pip-village-gifts", null), list = g?.gp?.pipes ?? ["old"];
      pipesC = { t: game.t, v: list.length >= 3 ? "all" : list.length === 2 ? "old,briar" : list.length ? "old" : "empty" }; return pipesC.v;
    }
    function basketState() {
      const n = game.tailor?.basketTotal?.() ?? (vil.knit?.yarnInBasket === false ? 0 : 3);
      return n <= 0 ? "empty" : n > 5 ? "full" : "some";
    }

    // ---------------------------------------------------------------------------------------------- the lights (§12)
    // world-px lights for the renderer on this floor: { x, y, z, r, k, color, squash, flame }
    house.lights = (f = house.floor) => {
      const F = FLOORS[f], o = origin(f), out = [], st = vil.clock?.st, dark = st?.dark ?? 0, fl = (k) => k * (0.86 + 0.14 * Math.round((Math.sin(game.t * 11) * Math.sin(game.t * 6.3) + 1) * 1.5) / 3);
      for (const [key, at] of Object.entries(F.lightsAt ?? {})) {
        if (key === "mantel") continue;
        if (!lampOn(key)) continue;
        const small = key === "nightLight" || key === "gpCandle" || key === "momCandle" || key === "pipCandle";
        const d = F.lightOf?.[key]; if (d?.emits === false) continue;   // (the editor's settings for this lamp: shared/village-building-run.js)
        if (d) {   // (its look in its state: low, gutter, smoking…; and inner / curve / halo / shadows: PLAN §8.1)
          const q = V.BuildingRun.lookOf?.(d) ?? d; if (q.emits === false) continue;
          out.push({ x: o.x + at.x, y: o.y + at.y + 8, z: at.z, r: q.reach ?? (small || q.small ? 34 : 52), k: V.BuildingRun.flick(q, game.t, small || q.small), squash: q.squash ?? 0.6, flame: true, ...(q.color ? { color: q.color } : {}), ...(q.steps ? { steps: q.steps } : {}),
            ...(q.inner != null ? { inner: q.inner } : {}), ...(q.curve ? { curve: q.curve } : {}), ...(q.halo ? { halo: q.halo } : {}), ...(q.shadows != null ? { shadows: q.shadows } : {}) });
          continue;
        }
        out.push({ x: o.x + at.x, y: o.y + at.y + 8, z: at.z, r: small ? 34 : 52, k: fl(small ? 0.7 : 0.85), squash: 0.6, flame: true });
      }
      if (f === 0) {
        const c = house.ctx();
        // (from the hearth and the cookstove wherever they stand: the living room's back wall, the kitchen's)
        const hh = itemIx[0].get("hearth"), sv = itemIx[0].get("stove");
        // (from the firebox itself: the corner fireplace's mouth is up and back from its anchor, it.glow)
        const gx = hh.x + (hh.glow?.dx ?? 0), gy = hh.y + (hh.glow?.dy ?? -4);
        const fireOf = (it, live) => (it?.still && typeof it.st === "string" ? it.st : live);   // (frozen in the editor)
        // (a hearth with a fire sim: its light by its state, Village.Fire in shared/village-building-run.js)
        if (hh?._fire && house.fire?.lights) { /* below */ }
        else if (fireOf(hh, c.hearth) === "lit") out.push({ x: o.x + gx, y: o.y + gy, z: 14, r: 70, k: fl(0.95), squash: 0.6, color: [1.35, 0.85, 0.5], flame: true });
        else out.push({ x: o.x + gx, y: o.y + gy - 2, z: 8, r: 34, k: fl(0.6), squash: 0.6, color: [1.25, 0.6, 0.4] });
        if (lampOn("mantel")) out.push({ x: o.x + hh.x, y: o.y + (F.lightsAt?.mantel?.y ?? hh.y - 4) + 8, z: F.lightsAt?.mantel?.z ?? 56, r: 40, k: fl(0.6), squash: 0.6, flame: true });
        if (sv && !(sv._fire && house.fire?.lights) && (sv.still && typeof sv.st === "string" ? sv.st === "lit" : c.stove)) out.push({ x: o.x + sv.x + 7, y: o.y + sv.y + 4, z: 10, r: 40, k: fl(0.75), squash: 0.6, color: [1.3, 0.8, 0.5] });
      }
      if (house.fire?.lights) out.push(...house.fire.lights(f, o, game.t, fl));   // (every fire on this floor, by its state)
      // daylight through the front windows (bright patches on the floor), while the sun's up
      if (dark < 0.55) for (const g of F.ghosts) out.push({ x: o.x + g.x, y: o.y + F.D - 14, z: 0, r: g.n === "win_gable" ? 24 : 40, k: 0.55 * (1 - dark), squash: 0.45, color: [1.12, 1.08, 0.94], steps: 3 });
      // the moving candle: Mom's, carried up the stairs at bedtime
      const mf = house.followers.mom; if (mf && npc("mom").held === "candle" && mf.floor === f) out.push({ x: o.x + mf.x, y: o.y + mf.y, z: 30 + (mf.z ?? 0), r: 34, k: fl(0.75), squash: 0.6, flame: true });
      // the room Pip's in: lit a little fuller than the rest (the eye goes to him)
      if (f === 2) { if (house.cellar) out.push(...house.cellar.lights(o)); return out; }   // (the cellar: its lantern, the open hatch; no daylight)
      // (cross-faded over a quarter second when he steps through a doorway: shared/village-house-occlude.js room())
      if (house.inside && f === house.floor) {
        const glow = (r, kk) => { if (!r || kk < 0.02) return; const w = r.x1 - r.x0, h = r.y1 - r.y0 + 40; out.push({ x: o.x + (r.x0 + r.x1) / 2, y: o.y + (r.y0 + r.y1) / 2 - 20, z: 0, r: Math.max(w, h) * 0.78, k: (0.22 + 0.65 * (1 - dark)) * kk, squash: Math.min(1.2, h / Math.max(w, h) + 0.15), color: [1.02, 1.0, 0.97], steps: 4 }); };
        const rm = V.HouseOcclude?.room?.(house, game), byId = (id) => FLOORS[f].rooms.find((r) => r.id === id) ?? null;
        if (rm?.id) { const q = pipIn(), r0 = roomAt(f, q.x, q.y); glow(r0.id === rm.id ? r0 : byId(rm.id), rm.e); if (rm.prev) glow(byId(rm.prev), 1 - rm.e); }
        else { const q = pipIn(); glow(roomAt(f, q.x, q.y), 1); }
      }
      return out;
    };
    // the indoor ambient: daylight from outside (softer), deep blue at night
    house.ambient = () => {
      if (house.inside && house.floor === 2 && house.cellar) return house.cellar.ambient();   // (the cellar: dark but for the lantern)
      const a = vil.clock?.st?.amb ?? [1, 1, 1], wx = vil.weather?.st, cloud = wx ? 1 - 0.2 * wx.clouds - 0.1 * wx.rain : 1;
      const RA = V.BuildingRun?.ambientOf?.(house), day = RA?.day ?? [0.8, 0.78, 0.76], night = RA?.night ?? [0.21, 0.2, 0.32];   // (the room's own, from the data)
      return a.map((v, i) => Math.max(night[i], v * cloud * day[i]));
    };

    // ---------------------------------------------------------------------------------------------- the fade (one DOM layer)
    const fadeEl = root.document ? (() => { const e = document.createElement("div"); e.className = "vhouse-fade"; e.style.cssText = "position:absolute;inset:0;background:#0c0a14;opacity:0;pointer-events:none;z-index:6"; (game.overlay ?? document.body).appendChild(e); return e; })() : null;
    let fadeShown = -1;
    function showFade(v) { const q = Math.round(v * 40) / 40; if (q !== fadeShown && fadeEl) { fadeShown = q; fadeEl.style.opacity = String(q); } }
    // a lore page (the bookshelf): one card, reused
    const pageEl = root.document ? (() => { const e = document.createElement("div"); e.className = "vhouse-page"; e.style.cssText = "position:absolute;left:50%;top:14%;transform:translateX(-50%);max-width:min(420px,80%);background:#f6ead0;color:#3a2a1e;border:3px solid #8a6a44;border-radius:6px;padding:14px 18px;font:15px/1.45 Georgia,serif;box-shadow:0 6px 24px rgba(0,0,0,.4);display:none;z-index:7;pointer-events:auto"; e.addEventListener("click", () => closePage()); (game.overlay ?? document.body).appendChild(e); return e; })() : null;
    let pageT = 0;
    function openPage(title, body) { if (!pageEl) return; pageEl.innerHTML = ""; const h = document.createElement("div"); h.style.cssText = "font-weight:bold;font-size:17px;margin-bottom:6px"; h.textContent = title; const b = document.createElement("div"); b.textContent = body; const f = document.createElement("div"); f.style.cssText = "margin-top:8px;font-size:12px;opacity:.7"; f.textContent = "(any key or click to close)"; pageEl.append(h, b, f); pageEl.style.display = "block"; pageT = 12; house.pageOpen = true; }
    function closePage() { if (pageEl) pageEl.style.display = "none"; house.pageOpen = false; pageT = 0; }
    if (root.document) addEventListener("keydown", (e) => { if (house.pageOpen && game.focused && !e.repeat) { closePage(); e.stopPropagation(); } }, true);

    // ---------------------------------------------------------------------------------------------- transitions
    // T: { kind, t, out (s, fade to black), hold, in, mid() (the swap), walk: { from, to, z0, z1, dur } (a scripted walk
    // first: the stairs) }
    function run(T) { house.t = Object.assign({ t: 0, out: 0.35, hold: 0.12, in: 0.35, did: false }, T); pc.vx = pc.vy = 0; }
    house.busy = () => Boolean(house.t) || house.pageOpen || Boolean(house.reading);
    function tickT(dt) {
      const T = house.t; if (!T) { showFade(Math.max(0, house.fade -= dt * 3)); house.fade = Math.max(0, house.fade); return; }
      if (T.walk && !T.walked) {
        const w = T.walk; w.t = (w.t ?? 0) + dt; const k = Math.min(1, w.t / w.dur);
        // (the controller walks him: steer() points the stick; the climb lifts him)
        if (k >= 1 || Math.hypot(pc.x - (w.ox + w.to.x), pc.y - (w.oy + w.to.y)) < 2) T.walked = true;
        T.climbZ = w.z0 + (w.z1 - w.z0) * k;
        if (!T.walked) return;
      }
      T.t += dt;
      const a = T.out, b = a + T.hold, c = b + T.in;
      house.fade = T.t < a ? T.t / a : T.t < b ? 1 : Math.max(0, 1 - (T.t - b) / T.in);
      showFade(house.fade);
      if (T.t >= a && !T.did) { T.did = true; T.climbZ = 0; try { T.mid?.(); } catch (e) { console.warn(e); } }
      if (T.t >= c) { house.t = null; house.fade = 0; showFade(0); try { T.done?.(); } catch (e) { console.warn(e); } }
    }
    function place(floor, x, y, dir) { house.camCut = true; house.floor = floor; pc.x = OX + x; pc.y = OYS[floor] + y; pc.vx = pc.vy = 0; pc.dir = dir ?? pc.dir; pc.z = 0; pc.ground = 0; pc._navPrev = null; pipNavObj._navPrev = null; }
    const canGo = () => !game.cutscene?.playing && !game.story?.isOpen && !house.t && !game.busyMove?.() && !(game.bow?.state && game.bow.state !== "idle");
    house.enter = (o = {}) => {
      if (house.inside || (!o.force && !canGo())) return false;
      if (pc.carrying) { pc.say(pick(["Hands full! Let me put this down first.", "Can't bring that in — Mom'd have a fit!"]), "neutral"); return false; }
      const slip = !o.quiet && dogSlipsIn();
      audio?.sfx("door", L.doorPt); H.door = 1;
      run({ kind: "enter", mid: () => { H.door = 0; audio?.sfx("latch", L.doorPt); house.inside = true; pc.inside = true; place(0, GROUND.frontDoor.x, GROUND.D - 12, "N"); syncNow(); if (!slip) dogWait(); save(); }, done: () => { if (!o.quiet && Math.random() < 0.5 && !vil.house.night) pc.say(pick(["Home sweet home!", "Smells like supper!", "Ahh, cozy."]), "happy"); } });
      if (!slip) house.dogIn = null;
      return true;
    };
    house.exit = (o = {}) => {
      if (!house.inside || (!o.force && !canGo())) return false;
      audio?.sfx("door", pc);
      run({ kind: "exit", mid: () => { house.inside = false; pc.inside = false; house.floor = 0; house.dogIn = null; pc.x = L.doorPt.x; pc.y = L.doorPt.y + 6; pc.dir = "S"; pc.vx = pc.vy = 0; pc.ground = vil.zAt?.(pc.x, pc.y) ?? 0; H.door = 1; for (const k of Object.keys(house.followers)) delete house.followers[k]; save(); setTimeout(() => { H.door = 0; audio?.sfx("latch", L.doorPt); }, 500); } });
      return true;
    };
    // (the stairs are walked now, by the player's own stick: no scripted climb. house.climb(up) is kept for old callers:
    // it walks him to the foot or the top, and he takes the stairs himself from there)
    function climb(up) {
      if (!canGo()) return false;
      const S2 = up ? GROUND.stairs.foot : UPPER.stairs.top;
      if (house.floor !== (up ? 0 : 1)) return false;
      return house.walkTo(S2.x, S2.y, { face: up ? "N" : "S" });
    }
    house.climb = climb;
    // Pip on the stairs: his height from the step he's on; past the top tread the upper floor takes over around him (and
    // back down again past the second step below the top), no fade: the camera and the floors cross over smoothly
    // (village-house-draw.js: HouseDraw.cam, the old floor fading out over the new one)
    function swapFloor(to, x, y, ofs = null) {
      const from = house.floor;
      // (the spot he arrives at is free for his feet: the hall stair's foot clamp put him 1 px into the wall beside it
      // (wall4, 140–148: his feet need x ≥ 152, the clamp gave 151) when he came down it holding ← too: the move fuzz)
      { const p = freeNear(to, x, y); if (Math.hypot(p.x - x, p.y - y) < 8) { x = p.x; y = p.y; } }
      house.floor = to; pc.x = OX + x; pc.y = OYS[to] + y; pc._navPrev = null; pipNavObj._navPrev = null;
      pc.ground = zAt(to, x, y); house.stairT = { from, to, t0: game.t, ox: ofs?.ox, oy: ofs?.oy };
      if (walk) walk = null;
      if (to === 1 && vil.house.night && Math.random() < 0.4) pc.say("Shh… tiptoe…", "neutral");
      save();
    }
    function pipStairs() {
      if (!house.inside || house.t || house.pipBed) return;
      const q = pipIn();
      { const cs = house.cellar?.pipSwap?.(house.floor, q); if (cs) { swapFloor(cs.to, cs.x, cs.y, cs); return; } }   // (the cellar's steps)
      { const xs = house.stairsX?.pipSwap?.(house.floor, q); if (xs) { swapFloor(xs.to, xs.x, xs.y, xs); if (xs.face) pc.dir = xs.face; return; } }   // (stairs drawn in the editor)
      if (house.floor === 0 && STAIR.onRun(q.x, q.y) && q.y < STAIR.upAt) swapFloor(1, q.x + STAIR.dx, STAIR.upTo);
      else if (house.floor === 1 && STAIR.inHole(q.x, q.y) && q.y > STAIR.downAt) swapFloor(0, clamp(q.x - STAIR.dx, GROUND.stairs.x0 + 5, GROUND.stairs.x1 - 5), STAIR.downTo);
    }
    // the stick, while a scripted walk has him (the stairs), a fade (nothing), or Pip walking himself to something he
    // used (house.walkTo: round the furniture to where you stand to use it, then facing it; any push of the stick is
    // the player's again)
    let walk = null;   // { x, y (interior), face, then, into: { x, y } (a last little step into a chair), t0, floor, slide }
    house.walkTo = (x, y, o = {}) => {
      walk = { x, y, face: o.face ?? null, then: o.then ?? null, into: o.into ?? null, t0: game.t, floor: house.floor, slide: null };
      house.pipSpot = { floor: house.floor, x: o.spot?.x ?? x, y: o.spot?.y ?? y, until: game.t + 8 };
      pipNavObj._navF = null; return true;
    };
    house.walking = () => Boolean(walk);
    function arrive() {
      const w = walk; if (!w) return;
      pc.vx = pc.vy = 0;
      if (w.into && !w.slide) { const q = pipIn(); w.slide = { ax: q.x, ay: q.y, bx: w.into.x, by: w.into.y, t: 0, dur: 0.3 }; return; }
      walk = null; if (w.face) pc.dir = w.face;
      if (house.pipSpot) house.pipSpot.until = game.t + 3;
      try { w.then?.(); } catch (e) { console.warn(e); }
    }
    house.steer = (it) => {
      if (house.pageOpen || house.reading) { it.mx = it.my = 0; it.attack = it.jump = it.interact = it.run = false; it.any = false; }
      if (walk && !house.t) {
        const mine = Math.hypot(it.mx, it.my) > 0.3 || it.jump || it.attack;
        if (mine || !house.inside || walk.floor !== house.floor || !["idle", "walk", "run", "tiptoe", "fidget"].includes(pc.state)) { if (!walk.slide) { walk = null; if (house.pipSpot) house.pipSpot.until = 0; } }
        else {
          it.interact = false; it.run = false;
          const q = pipIn(), d = Math.hypot(walk.x - q.x, walk.y - q.y);
          if (walk.slide || d < 1.6 || game.t - walk.t0 > 7) { it.mx = it.my = 0; it.any = false; if (!walk.slide) arrive(); }
          else {
            const N = nav[house.floor], p = N && d > 4 ? N.toward(pipNavObj, walk.x, walk.y, game.t) : { x: walk.x, y: walk.y };
            const dx = p.x - q.x, dy = p.y - q.y, dd = Math.hypot(dx, dy) || 1, k = d < 6 ? Math.max(0.35, d / 6) : 1;
            it.mx = dx / dd * k; it.my = dy / dd * k; it.any = true;
          }
        }
      }
      const T = house.t; if (!T) return;
      it.attack = it.jump = it.interact = false; it.run = false;
      if (T.walk && !T.walked) { const w = T.walk, dx = w.ox + w.to.x - pc.x, dy = w.oy + w.to.y - pc.y, d = Math.hypot(dx, dy) || 1; it.mx = dx / d; it.my = dy / d; it.any = true; }
      else { it.mx = it.my = 0; it.any = false; }
    };
    // (the last little step into a chair, and back out of it when he gets up: smooth, through the chair's footprint)
    let outOf = null;   // { x, y (where he stepped in from), floor }
    function tickSlide(dt) {
      const o = origin(house.floor);
      if (walk?.slide) {
        const s = walk.slide; s.t += dt / s.dur; const k = Math.min(1, s.t);
        pc.x = o.x + s.ax + (s.bx - s.ax) * k; pc.y = o.y + s.ay + (s.by - s.ay) * k; pc.vx = pc.vy = 0;
        if (k >= 1) { walk.into = null; walk.slide = null; arrive(); }
        return;
      }
      if (atPlace) {
        if (game.special || game.t - (atPlace.t0 ?? game.t) < 1.2) { if (pc.state !== "sitting") pc.vx = pc.vy = 0; return; }
        if (pc.state === "sitting") { atPlace = null; return; }   // (still in his chair: he just stays sat)
        // (he was sitting at the table when she brought it: back down in his chair; else he steps back out from behind it)
        if (atPlace.resit && pc.sitOn && house.inside && house.floor === 0) { const o = atPlace.resit, back = atPlace.out; atPlace = null; pc.sitOn(o); outOf = back ? { ...back, t: 0 } : null; return; }
        outOf = atPlace.out; atPlace = null; if (outOf) outOf.t = 0;
        if (pc.using && SEAT_OF.has(pc.using.id)) pc.using = null;
      }
      if (outOf && !["sitDown", "sitting", "standUp"].includes(pc.state)) {
        if (outOf.floor !== house.floor || !house.inside) { outOf = null; return; }
        outOf.t = (outOf.t ?? 0) + dt / 0.25; const k = Math.min(1, outOf.t);
        pc.x = o.x + outOf.sx + (outOf.x - outOf.sx) * k; pc.y = o.y + outOf.sy + (outOf.y - outOf.sy) * k;
        if (k >= 1) outOf = null;
      }
    }
    // Pip sits down on one of the house's seats: walked round to the side it's open on, then in
    function sitIn(st) {
      if (!st?.obj?.actions?.includes("sit")) return false;
      const app = (st.item && seatApp(st.floor, st.item)) || (st.behind ? { x: st.x, y: st.y - 11, face: "S" } : { x: st.x, y: st.y + 9, face: "N" }), a = freeNear(st.floor, app.x, app.y);
      return house.walkTo(a.x, a.y, { face: app.face, into: { x: st.x, y: st.y }, spot: { x: st.x, y: st.y }, then: () => {
        outOf = { x: a.x, y: a.y, floor: st.floor, sx: st.x, sy: st.y };
        if (pc.sitOn) pc.sitOn(st.obj); else pc.interact();
      } });
    }
    house.sitIn = sitIn;

    // ---------------------------------------------------------------------------------------------- Pip on the floor
    const pipNavObj = { id: "pip", x: 0, y: 0, visible: true, navR: { rx: 4, ry: 2 }, navSlide: true };
    house.pipNav = pipNavObj;   // (Pip's feet on this floor, as the nav sees them: the move-fuzz test and the unstick net read it)
    house.collide = () => {
      if (!house.inside) return false;
      if (house.t?.walk && !house.t.walked) return true;   // (a scripted walk)
      if (house.pipBed) { pipNavObj._navPrev = null; return true; }   // (tucked up in bed)
      if (house.pipPerch) { pipNavObj._navPrev = null; return true; }   // (creator C40.3: hidden under or in something, up on a crate, on a ladder: shared/village-acts.js holds him there)
      const N = nav[house.floor], o = origin(house.floor), F = FLOORS[house.floor];
      pipNavObj.x = pc.x - o.x; pipNavObj.y = pc.y - o.y;
      if (pc.using && SEAT_OF.has(pc.using.id) && ["sitDown", "sitting", "standUp"].includes(pc.state)) { pipNavObj._navPrev = null; return true; }
      if (walk?.slide || outOf || atPlace) { pipNavObj._navPrev = null; return true; }   // (stepping into a chair or out of it, or at his place)
      pipNavObj.navAllow = V.FalseWalls?.allow(F, "pip") ?? null;   // (the false walls Pip may walk through)
      N?.tick(pipNavObj, 1 / 60);
      // (the family: Pip bumps gently against them, never through them)
      for (const id of ["mom", "grandpip"]) { const fo = house.followers[id]; if (!fo || fo.floor !== house.floor || fo.hide || fo.bed || fo.climb || fo.seat) continue; const dx = pipNavObj.x - fo.x, dy = (pipNavObj.y - fo.y) * 1.6, d = Math.hypot(dx, dy), m = 13; if (d < m && d > 0.01) { const bx = fo.x + dx / d * m, by = fo.y + dy / d * m / 1.6; if (!N || N.free(bx, by, pipNavObj)) { pipNavObj.x = bx; pipNavObj.y = by; } } }   // (never bumped into a wall or a piece: the move fuzz found him pushed into one, standing by Mom at a wall)
      pipNavObj.x = clamp(pipNavObj.x, 4, (F.W ?? W) - 4); pipNavObj.y = clamp(pipNavObj.y, 3, F.D - 1);
      pc.x = o.x + pipNavObj.x; pc.y = o.y + pipNavObj.y;
      return true;
    };

    // ---------------------------------------------------------------------------------------------- the things to use
    const itemPt = (it, F) => { const host2 = it.on ? itemIx[F.id].get(it.on.id) : null, x = host2 ? host2.x + it.on.dx : it.x, y = host2 ? host2.y : it.y ?? 0; return { x, y: it.z != null && !it.wallOn ? 6 : y + 6 }; };
    // where Pip stands to use a thing, facing it: in front of it (a lamp or a case on a table: in front of the table; a
    // picture on the wall: on the floor below it), beside a bed, at his place at the kitchen table
    const BEDS_AT = new Set([...BED_DX.keys()].map((k) => k.slice(k.indexOf(":") + 1)));   // (the beds the data puts a bedside spot by)
    function useSpot(it, F) {
      if (["upstairs", "downstairs", "out", "pantry"].includes(it.use)) return null;
      const f = F.id, base = it.on ? itemIx[f].get(it.on.id) ?? it : it;
      if (it.useAt) return { ...freeNear(f, it.useAt.x, it.useAt.y), face: it.useAt.face ?? "N" };   // (where you stand to use it, given)
      // (a bed whatever way it's turned: beside it by its head; a lamp hung from the ceiling: on the floor under it)
      if (BEDS_AT.has(base.id)) { const p = bedStand(f, base.id); return { ...freeNear(f, p.x, p.y), face: "N" }; }
      if (base.z != null && base.y != null && !base.wallOn && !it.on) return { ...freeNear(f, base.x, base.y + 6), face: "N" };
      if (base.rot && base.rot !== "S" && base.z == null) { const r = footOf(f, base.id); if (r) { const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2; return base.rot === "E" ? { ...freeNear(f, r.x1 + 7, cy), face: "W" } : base.rot === "W" ? { ...freeNear(f, r.x0 - 7, cy), face: "E" } : { ...freeNear(f, cx, r.y0 - 7), face: "S" }; } }
      if (it.id === "kTable") return { ...GROUND.spots.serve, face: "N" };
      if (BEDS_AT.has(base.id)) { const p = bedStand(f, base.id); return { ...freeNear(f, p.x, p.y), face: "N" }; }
      if (base.z != null && !base.wallOn) return { ...freeNear(f, base.x, 14), face: "N" };
      const r = footOf(f, base.id); if (!r) return null;
      if (base.id === "desk") return { ...freeNear(f, r.x0 + 6, r.y1 + 6), face: "N" };   // (beside his chair, not wedged behind it)
      return { ...freeNear(f, (r.x0 + r.x1) / 2 + (it.on ? it.on.dx * 0.5 : 0), r.y1 + 7), face: "N" };
    }
    house.useSpot = (id, floor = house.floor) => { const it = itemIx[floor].get(id); return it ? useSpot(it, FLOORS[floor]) : null; };
    function labelOf(it, c) {
      { const gi = V.Interact?.gate?.(it, house, game); if (gi && !gi.ok && gi.hide) return null; }   // (P10.5: the map editor's requirements: shared/village-interact.js)
      if (house.cellar?.owns?.(it)) return house.cellar.label(it, c);   // (the hatch, the cellar's things)
      if (it.use?.startsWith?.("b:") || (it.still && it.use === "clock")) return V.BuildingRun?.label?.(it, house, game) ?? null;   // (set up in the editor)
      { const fl = it._fire ? house.fire?.labelOf?.(it) : null; if (fl) return fl; }   // (a fire: add a log, stoke it, light it)
      switch (it.use) {
        case "lamp": { const k = it.lamp, on = lampOn(k), what = k === "pipCandle" || k === "gpCandle" || k === "momCandle" || k === "mantel" ? "candle" : k === "dining" ? "candles" : k === "nightLight" ? "night-light" : "lamp"; return (on ? "Blow out the " : "Light the ") + what; }
        case "sleep": return sleepy() || (vil.clock?.st?.dark ?? 0) > 0.45 ? "Go to bed" : "Take a nap";
        case "chest": return "Open your chest";
        case "mannequin": return "Dress the dummy";
        case "basket": return "Mom's yarn basket";
        case "needles": return "Mom's needle case";
        case "read": return "Read a book";
        case "pump": return "A drink of water";
        case "clock": return "What time is it?";
        case "pipes": return "GrandPip's pipes";
        case "flush": return "Pull the chain";
        case "wash": return "Wash up";
        case "hearth": return "Warm up by the fire";
        case "apple": return "Take an apple";
        case "pieSafe": return "Peek in the pie safe";
        case "table": return "Sit at the table";
        case "upstairs": return "Go upstairs";
        case "downstairs": return "Go downstairs";
        case "wardrobe": return "The wardrobe";
        case "linen": return "Open the linen chest";
        case "horse": return "Rock the horse";
        case "piano": return pianoSeat()?.obj.actions.includes("sit") ? "Play the piano" : null;
        case "gpBed": return "GrandPip's bed";
        default: return it.use?.startsWith("lore:") ? "Look" : null;
      }
    }
    // the nearest usable thing in reach, in the room he's in (never through a wall): measured to where he'd stand to
    // use it (each piece's own reach; the stairs and the front door by their footing)
    const spotCache = new Map();
    const spotOf = (it, F) => { const k = F.id + "|" + it.id; if (!spotCache.has(k)) spotCache.set(k, useSpot(it, F)); return spotCache.get(k); };
    house.forgetSpot = (floor, id) => spotCache.delete(FLOORS[floor]?.id + "|" + id);   // (a piece that moved: a crate pushed, creator C40's Village.Verbs)
    // a thing flying indoors (thrown from his hands or the satchel): it bounces off this floor's walls and furniture, not
    // the yard's edge (creator C40: game.js asks before the yard's own collide). false: not on the floor he's on
    house.collideThing = (o) => {
      if (!house.inside) return false;
      const f = house.floor, og = origin(f), F = FLOORS[f], x = o.x - og.x, y = o.y - og.y, FW = F.W ?? W;
      if (x < -24 || x > FW + 24 || y < -40 || y > F.D + 30) return false;
      const n = o._navIn ??= { id: "thrown:" + (o.id ?? "thing"), x, y, visible: true, navR: { rx: 1.5, ry: 1 } };
      n.x = x; n.y = y; nav[f]?.tick(n, 1 / 60);
      o.x = og.x + clamp(n.x, 2, FW - 2); o.y = og.y + clamp(n.y, 2, F.D - 1);
      return true;
    };
    function nearestUse() {
      if (!house.inside) return null;
      const F = FLOORS[house.floor], q = pipIn(), here = roomAt(F.id, q.x, q.y);
      let best = null;
      for (const it of F.items) {
        if (!it.use) continue;
        if (it.use === "table" && !tableSeat()) continue;
        // (the cellar hatch: from anywhere round its edge in the hall, or under it at the top of the cellar steps)
        if (it.use === "hatch" && house.cellar?.hatchReach) { const d = house.cellar.hatchReach(F.id, q); if (d < 18 && (!best || d < best.d)) best = { it, d, p: { x: q.x, y: q.y } }; continue; }
        const p = it.use === "upstairs" ? GROUND.stairs.foot : it.use === "downstairs" ? UPPER.stairs.top : it.use === "table" ? { x: it.x, y: it.y - 12 } : it.use === "piano" ? (seatApp(F.id, "pianoBench") ?? itemPt(it, F)) : spotOf(it, F) ?? itemPt(it, F);
        if (it.use !== "table" && roomAt(F.id, p.x, Math.max(2, p.y)) !== here) continue;
        const d = Math.hypot(q.x - p.x, (q.y - p.y) * 1.25);
        const r = it.use === "table" ? 36 : it.z != null && !it.wallOn ? 20 : it.tall ? 22 : 18;
        if (d < r && (!best || d < best.d)) best = { it, d, p };
      }
      // the pantry: the cupboard under the stairs
      { const p = GROUND.spots.pantry; if (house.floor === 0) { const d = Math.hypot(q.x - p.x, (q.y - p.y) * 1.25); if (d < 18 && (!best || d < best.d)) best = { it: { id: "pantry", use: "pantry" }, d, p }; } }
      // the front door, from inside
      if (house.floor === 0) { const fdx = GROUND.frontDoor.x, d = Math.hypot(q.x - fdx, (q.y - (GROUND.D - 4)) * 1.25); if (d < 18 && (!best || d < best.d + 4)) best = { it: { id: "frontDoor", use: "out" }, d, p: { x: fdx, y: GROUND.D - 4 } }; }
      return best;
    }
    // a free chair at the kitchen table (the middle one is Pip's place)
    const pianoSeat = () => [...SEAT_OF.values()].find((s) => s.play && s.floor === house.floor) ?? null;
    function tableSeat() {
      const q = pipIn(), list = [...SEAT_OF.values()].filter((s) => s.floor === 0 && /^s_k/.test(s.id) && s.obj.actions.includes("sit"));
      if (!list.length || house.floor !== 0) return null;
      return list.find((s) => s.id === "s_k2") ?? list.sort((a, b) => Math.abs(a.x - q.x) - Math.abs(b.x - q.x))[0];
    }
    // the people (and the cat) Pip can turn to: Mom and GrandPip to talk to, Patches to pet
    // (two rooms open to each other over the low cut-down wall between the front and back rows: you can talk across it)
    const OPEN = { kitchen: "dining", dining: "kitchen", gpRoom: "living", living: "gpRoom" };
    const sameSpace = (a, b) => a === b || OPEN[a] === b;
    function nearestPerson() {
      const q = pipIn(), here = roomAt(house.floor, q.x, q.y).id; let best = null;
      for (const id of ["mom", "grandpip", "patches"]) {
        const f = house.followers[id]; if (!f || f.floor !== house.floor || f.hide || f.climb || f.cat?.hop) continue;
        if (id === "patches" && ((f.z ?? 0) > 30 || npc("patches")?.sceneBy || (npc("patches")?.patCD ?? 0) > 0)) continue;
        if (!sameSpace(here, roomAt(f.floor, f.x, f.y).id)) continue;
        const d = Math.hypot(q.x - f.x, (q.y - f.y) * 1.25);
        const r = id === "patches" ? 22 : f.bed ? 38 : f.seat ? 36 : 32;
        if (d < r && (!best || d < best.d)) best = { id, d, f };
      }
      return best;
    }
    // (which way he's facing, as a vector: what's in front of him wins a tie)
    const DIRV = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0], NE: [0.71, -0.71], NW: [-0.71, -0.71], SE: [0.71, 0.71], SW: [-0.71, 0.71] };
    const ahead = (x, y) => { const q = pipIn(), v = DIRV[pc.dir] ?? [0, 1], dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy) || 1; return (v[0] * dx + v[1] * dy) / d > 0.45 ? 7 : 0; };
    // the one thing E does right now: Mom's offer at the table first, then whoever or whatever is nearest (and ahead of
    // him), a person only a little ahead of a thing he's right at
    function choice() {
      if (!house.inside) return null;
      const OI = offerNow(), q = pipIn();
      if (OI && house.floor === 0) { const t = itemIx[0].get("kTable"), d = Math.hypot(q.x - t.x, (q.y - (t.y - 12)) * 1.25); if (d < 48) return { kind: "offer", d, p: { x: t.x, y: t.y - 14 } }; }
      const P = nearestPerson(), U = nearestUse();
      const sp = P ? P.d - ahead(P.f.x, P.f.y) + (P.id === "patches" ? 2 : 0) : Infinity, su = U ? U.d - ahead(U.p.x, U.p.y) : Infinity;
      if (P && (sp <= su + 4 || !U)) return { kind: P.id === "patches" ? "pet" : "talk", id: P.id, d: P.d, f: P.f, p: { x: P.f.x, y: P.f.y } };
      if (U) return { kind: "use", it: U.it, d: U.d, p: U.p };
      return null;
    }
    const sleepy = () => vil.house.night || vil.flags.bed;
    const OFFER_LABEL = (o) => o.label ? o.label : o.kind === "drink" ? `Drink the ${vil.DRINKS?.[o.what] ?? "milk"}` : o.kind === "snack" ? `Have some ${vil.SNACKS?.[o.what]?.name ?? "snack"}` : o.kind === "leg" ? "Eat the chicken leg" : "Eat the pie";
    house.promptsIn = () => {
      const out = [], o = origin(house.floor), cpress = (key) => () => game.press?.(key);
      if (house.t || house.pageOpen || house.reading || walk || game.special && game.busyMove?.() || game.story?.isOpen || game.cutscene?.playing) return out;
      if (atTable() && offerNow() && pc.state === "sitting") { out.push({ id: "offerIn", key: "E", label: OFFER_LABEL(vil.offerIn), x: pc.x, y: pc.y, z: 40, onClick: cpress("E") }); return out; }
      if (["sitting", "lying", "sitGround"].includes(pc.state)) { out.push({ id: "standUp", key: "E", label: "Get up", x: pc.x, y: pc.y, z: 40, onClick: cpress("E") }); return out; }
      const C = choice();
      house.focus = C?.kind === "use" ? C.it.id : null;
      if (C?.kind === "offer") out.push({ id: "offerIn", key: "E", label: OFFER_LABEL(vil.offerIn), x: o.x + C.p.x, y: o.y + C.p.y - 6, z: 34, onClick: cpress("E") });
      else if (C?.kind === "talk") { const name = C.id === "mom" ? "Mom" : "GrandPip"; out.push({ id: "talkIn", key: "E", label: C.f.bed ? "Whisper to " + name : "Talk to " + name, x: o.x + C.f.x, y: o.y + C.f.y, z: 48, onClick: cpress("E") }); }
      else if (C?.kind === "pet") out.push({ id: "petIn", key: "E", label: "Pet Patches", x: o.x + C.f.x, y: o.y + C.f.y, z: 20 + (C.f.z ?? 0), onClick: cpress("E") });
      else if (C?.kind === "use") { const lab = C.it.use === "out" ? "Go outside" : C.it.use === "pantry" ? (sleepy() ? "Sneak a snack" : "Take a snack") : labelOf(C.it, house.ctx()); if (lab) out.push({ id: "use:" + C.it.id, key: "E", label: lab, x: o.x + C.p.x, y: o.y + C.p.y, z: 34, onClick: cpress("E") }); }
      if (!out.length) { const n = world.nearest(pc); if (n && SEAT_OF.has(n.obj.id) && ["idle", "walk", "run", "fidget", "tiptoe"].includes(pc.state)) out.push({ id: "sit", key: "E", label: n.label, x: n.obj.x, y: n.obj.y, z: 26, onClick: () => sitIn(SEAT_OF.get(n.obj.id)) }); }
      // (something he brought in and put down here: the club leaning on his bed, an apple on the floor… E picks it up)
      if (!out.length) { const n = world.nearest(pc); if (n && !SEAT_OF.has(n.obj.id) && n.obj.actions?.includes?.("pickUp") && ["idle", "walk", "run", "fidget", "tiptoe"].includes(pc.state)) out.push({ id: "pickIn", key: "E", label: n.label ?? "Pick it up", x: n.obj.x, y: n.obj.y, z: 22, onClick: cpress("E") }); }
      if (pc.carrying && game.inv && V.Inventory?.ITEMS?.[pc.carrying.kind]) out.push({ id: "pocketC", key: "F", label: "Pocket it", x: pc.x, y: pc.y, z: 60, onClick: cpress("F") });
      if (game.held && !pc.carrying && ["idle", "walk", "tiptoe"].includes(pc.state)) for (const q of game.held.hints?.() ?? []) if (!/dig/i.test(q.label ?? "")) out.push({ ...q, x: pc.x, y: pc.y, z: 40 });
      return out;
    };
    house.wantsE = () => house.inside ? Boolean(choice() || world.nearest(pc)) : nearDoor() && canEnterNow();
    const nearDoor = () => !house.inside && Math.hypot(pc.x - L.doorPt.x, (pc.y - L.doorPt.y) * 1.3) < 20 && (pc.ground ?? 0) > 2;
    const canEnterNow = () => canGo() && !(game.story?.prompts?.().length) && vil.flags.scene !== "storm";
    house.promptsOut = (out) => {
      for (let i = out.length - 1; i >= 0; i--) if (out[i].id === "callIn") out.splice(i, 1);
      if (nearDoor() && canEnterNow()) out.unshift({ id: "goIn", key: "E", label: "Go inside", x: L.doorPt.x, y: L.doorPt.y, z: 40, onClick: () => house.enter() });
    };

    // ---- E inside (and at the door outside)
    house.press = (key) => {
      if (!house.inside) { if (key === "E" && nearDoor() && canEnterNow()) return house.enter(); return false; }
      if (house.t || house.pageOpen || house.reading) return true;
      if (key !== "E") return false;
      if (walk) return true;
      // (Mom's put something at his place and he's sitting at the table: he has it right there)
      if (atTable() && offerNow() && pc.state === "sitting") { const st = SEAT_OF.get(pc.using.id); atPlace = { y: itemIx[0].get(st.item).y + 0.5, out: outOf, resit: st.obj }; outOf = null; takeIn(); return true; }
      if (["sitting", "lying", "sitGround", "sleep"].includes(pc.state)) return false;
      const C = choice();
      if (C?.kind === "offer") {
        // round to his place in the middle, in behind his chair, and he has it standing at his place (Mom right beside him)
        const s = GROUND.spots.serve, st = [...SEAT_OF.values()].find((q) => q.id === "s_k2");
        house.walkTo(s.x, s.y, { face: "S", into: { x: st.x, y: st.y }, spot: { x: st.x, y: st.y }, then: () => { atPlace = { y: itemIx[0].get(st.item).y + 0.5, out: { x: s.x, y: s.y, floor: 0, sx: st.x, sy: st.y } }; takeIn(); } });
        return true;
      }
      if (C?.kind === "talk") { approach(C.f, 22, () => talk(C.id)); return true; }
      if (C?.kind === "pet") { approach(C.f, 13, () => pet()); return true; }
      if (C?.kind === "use") {
        if (C.it.use === "table") return sitIn(tableSeat());
        if (C.it.use === "piano") return sitIn(pianoSeat());
        const s = C.it.use === "hatch" ? null : useSpot(C.it, FLOORS[house.floor]), q = pipIn();
        if (s && Math.hypot(s.x - q.x, s.y - q.y) > 2.5) { house.walkTo(s.x, s.y, { face: s.face, then: () => use(C.it) }); return true; }
        if (s?.face) pc.dir = s.face;
        return use(C.it);
      }
      const n = world.nearest(pc); if (n && SEAT_OF.has(n.obj.id)) return sitIn(SEAT_OF.get(n.obj.id));
      return false;
    };
    const atTable = () => Boolean(pc.using && /^s_k/.test(SEAT_OF.get(pc.using.id)?.id ?? "") && SEAT_OF.get(pc.using.id).floor === 0);
    let atPlace = null;   // { y (sort just in front of his chair), out: { x, y, sx, sy, floor } (where he steps back out to after) }
    function takeIn() { if (!offerNow()) { atPlace = null; return; } vil.offerIn.taken = true; vil.takeOffer?.(); pc.dir = "S"; atPlace.t0 = game.t; }
    house.atPlace = () => atPlace;
    // up to someone: an arm's length off, on the side he's coming from, facing them (already close: just turn to them)
    function approach(f, gap, then) {
      const q = pipIn(), dx = q.x - f.x, dy = (q.y - f.y) * 1.6, d = Math.hypot(dx, dy) || 1;
      const face = V.dirOf ? V.dirOf(f.x - q.x, f.y - q.y) : pc.dir;
      if (d <= gap + 6) { pc.dir = face; then(); return; }
      const ux = dx / d, uy = dy / d / 1.6, a = freeNear(house.floor, f.x + ux * gap, f.y + uy * gap);
      house.walkTo(a.x, a.y, { then: () => { const r = pipIn(); pc.dir = V.dirOf ? V.dirOf(f.x - r.x, f.y - r.y) : face; then(); } });
    }
    // petting Patches indoors: she purrs where she is (on the floor, on the settee, in someone's lap)
    function pet() {
      const c = npc("patches"), f = house.followers.patches; if (!c || !f || c.sceneBy) return;
      const o = origin(f.floor), q = pipIn();
      vil.petCat?.(c);
      pc.dir = V.dirOf ? V.dirOf(f.x - q.x, f.y - q.y) : pc.dir;
      for (let i = 0; i < 3; i++) setTimeout(() => vil.parts.push({ type: "heart", x: o.x + f.x, y: o.y + f.y, z: 14 + (f.z ?? 0), vx: 0, vy: 0, vz: 10, t: 0, life: 1.1, s: Math.random() * 6 }), 250 + i * 650);
      if (f.cat) f.cat.until = Math.max(f.cat.until ?? 0, vil.rt + 12);   // (a perched cat stays put for it)
    }
    function talk(id) {
      const n = npc(id), f = house.followers[id];
      if (f?.bed || sleepy()) {
        const lines = id === "mom" ? ["Mmh… go to bed, sweetie…", "Mm… sleep tight, Pip…", "…five more minutes…"] : ["zzz… back in my day… zzz", "Hrmph… zzz… stay off my lawn… zzz", "…the big one got away… zzz"];
        vil.say?.(id, pick(lines), "neutral", 2.4); setTimeout(() => pc.say(pick(["Night night…", "Shh. Sorry!", "*tiptoes away*"]), "happy"), 1200);
        return;
      }
      const A = vil.attn; if (!A) return;
      if (A.can(n) !== "ok" || n.attention?.script) { vil.say?.(id, id === "mom" ? pick(["In a moment, sweetie!", "Just a moment, sweetie!"]) : pick(["Hold your horses, sprout.", "In a minute, sprout."]), "happy", 1.8); return; }
      if (id === "mom") A.start(n, { indoor: true, hold: () => Boolean(host.knitOpen?.()), linger: 1.2, say: pick(["Yes, sweetie?", "What is it, sweetie?", "Hi, sweetie! Need something?"]), onStart: () => { if (host.knitOpen?.()) return; if (game.knitStation?.openMom) game.knitStation.openMom("ask"); else host.askMom?.(); } });
      else A.start(n, { indoor: true, script: A.gpChat ?? null, say: A.gpChat ? null : pick(["Hm? Well, hello there, sprout.", "Fine day, sprout."]) });
    }
    let snacks = { day: null, n: 0 };
    function use(it) {
      if (V.Interact?.use && !use.gated) { use.gated = true; try { return V.Interact.use(it, house, game, () => use(it)); } finally { use.gated = false; } }   // (P10.5: requirements and results)
      if (house.cellar?.owns?.(it)) return house.cellar.use(it);   // (the hatch, the cellar's things)
      if (it.use?.startsWith?.("b:") || (it.still && it.use === "clock")) return V.BuildingRun?.use?.(it, house, game) ?? false;   // (set up in the editor)
      if (it._fire && house.fire?.useOf?.(it)) return true;   // (a fire: Village.Fire)
      const say = (t, m = "happy") => pc.say(t, m);
      const at = { x: pc.x, y: pc.y };
      switch (it.use) {
        case "out": return house.exit();
        case "upstairs": return climb(true);
        case "downstairs": return climb(false);
        case "sleep": return house.sleep();
        case "chest":
          house.chest = game.t + 1.5;
          if (game.storage?.open) { audio?.sfx("latch", at); game.storage.open("pipChest"); } else say("My chest! …The lid's stuck. (Coming soon!)", "neutral");
          return true;
        case "linen": house.linen = game.t + 1.5; if (game.storage?.open) { audio?.sfx("latch", at); game.storage.open("linenChest"); } else say("Sheets and quilts. So many quilts."); return true;
        case "mannequin": if (game.mannequin?.open) game.mannequin.open(); else say("My display dummy!"); return true;
        case "basket": if (game.knitStation?.openBasket) game.knitStation.openBasket(); else say(pick(["Mom's yarn basket. So many colors!", "Better not mess up Mom's yarn… (coming soon!)"])); return true;
        case "needles": house.caseOpen = game.t + 2; if (game.knitStation?.openNeedles) game.knitStation.openNeedles(); else say("Mom's needle case. Wooden needles… for now! (coming soon)"); return true;
        case "read": { const b = BOOKS[Math.floor(Math.random() * BOOKS.length)]; openPage(b.t, b.b(vil.weather?.st?.label)); audio?.sfx("cloth", at); return true; }
        case "pump": house.pump = game.t + 1.6; audio?.sfx("trickle", { ...at, k: 0.6 }); if (host.pipDrink) host.pipDrink("water"); else say("Ahh! Cold water!"); return true;
        case "pantry": {
          const day = new Date(Date.now() + skipMs()).toDateString(); if (snacks.day !== day) snacks = { day, n: 0 };
          if (snacks.n >= (sleepy() ? 1 : 3)) { say(pick(["Better save some for supper.", "Mom'll notice if I take more…"]), "neutral"); return true; }
          snacks.n++; if (sleepy()) say("Shh…", "neutral");
          audio?.sfx("clink", { ...at, k: 0.4 }); if (host.pipSnack) setTimeout(() => host.pipSnack(pick(["cookie", "jamBread", "appleSlice"])), sleepy() ? 600 : 0); return true;
        }
        case "pieSafe": house.pieSafe = game.t + 2.4; audio?.sfx("latch", { ...at, k: 0.4 }); say(vil.house.pie ? pick(["Empty… the pie's cooling on the sill!", "No pie in here. It's on the windowsill!"]) : sleepy() ? "Shh… nothing in here but crumbs." : pick(["Mmm, it smells like pie in here.", "Just crumbs… Mom must be baking soon!", "The pie safe. Punched tin stars!"])); return true;
        case "apple": if (game.inv?.give?.("apple")) say(pick(["An apple for later!", "Pocketed one!"])); else say("Pockets are full!", "neutral"); audio?.sfx("pickup", at); return true;
        case "clock": say(hourText()); return true;
        case "pipes": { const g = store.get("pip-village-gifts", null), n = g?.gp?.pipes?.length ?? 1; say(n > 1 ? "GrandPip's pipes — " + n + " now! He keeps every one I give him." : "Just his old corncob. I should find him a new pipe!"); return true; }
        case "flush": house.flush = game.t + 3; if (audio?.noise) { audio.noise({ dur: 2.2, vol: 0.09, type: "lowpass", f0: 1400, f1: 260, q: 0.7, delay: 0.3, attack: 0.08 }); audio.tone({ type: "square", f0: 1700, dur: 0.04, vol: 0.02, lp: 3000 }); } say(pick(["Whoosh!", "*pulls the chain* Hee hee!", "Fancy!"])); return true;
        case "wash": audio?.sfx("trickle", { ...at, k: 0.5 }); game.renderer?.fx("sparkle", { n: 6 }); say(pick(["Squeaky clean!", "Scrub scrub!", "All the mud's gone!"])); return true;
        case "hearth": say(pick(["Toasty!", "Ahh, warm…", "Nothing like a fire."])); return true;
        case "wardrobe": say("Mom's wardrobe. Her Sunday dress is in here."); return true;
        case "horse": audio?.sfx("creak", { ...at, k: 0.5 }); say(pick(["Giddy-up!", "Yee-haw! …I'm too big for it now."])); return true;
        case "gpBed": say(npc("grandpip").inside && H.inside?.grandpip === "asleep" ? "Shh… GrandPip's sleeping." : "GrandPip's bed. Patchwork quilt!"); return true;
        case "lamp": { const k = it.lamp, on = lampOn(k); house.lightOver[k] = { on: !on, until: game.t + (on ? 900 : 600) }; audio?.sfx(on ? "blow" : "lantern", { ...at, k: 0.5 }); if (on) say(pick(["*fwoo*", "Out it goes."]), "neutral"); return true; }
        default:
          if (it.use?.startsWith("lore:")) { const L2 = LORE[it.use.slice(5)]; if (L2) say(pick(L2)); return true; }
      }
      return false;
    }

    // ---------------------------------------------------------------------------------------------- sleep (§13)
    // Pip's bed: fade → morning (if it's evening or night; the clock runs ahead and catches up with the real sky at half
    // speed) or a nap by day; HP and stamina back; the game saved
    const skipMs = () => { const s = store.get("pip-village-sleep", null); if (!s) return 0; const v = s.d0 - 0.5 * (Date.now() - s.t0); if (v <= 0) { store.del("pip-village-sleep"); return 0; } return v; };
    house.skipMs = skipMs;
    { const C = vil.clock; if (C?.st) C.st.offset = skipMs; }
    function nextMorningMs() {
      const S = V.Sky, la = vil.clock?.st?.lat ?? 31, lo = vil.clock?.st?.lon ?? -97, now = Date.now() + skipMs();
      for (let m = 10; m < 26 * 60; m += 10) { const d = new Date(now + m * 60000), s = S.sun(d, la, lo); if (S.phaseOf(s.el, s.ha) === "day" || S.phaseOf(s.el, s.ha) === "dawn" && s.el > 2) return m * 60000 + 20 * 60000; }
      return 0;
    }
    house.sleep = () => {
      if (!canGo()) return false;
      const night = (vil.clock?.st?.dark ?? 0) > 0.45 || vil.house.night || vil.flags.bed;
      pc.say(night ? pick(["Night night…", "Time for bed… *yawn*"]) : "Just a little nap…", "tired");
      // (into bed: lying along it, the head on the pillow, the quilt over him, as the storm scene; out again at morning)
      { const at = house.lieAt("pip", 32); place(1, at.x - OX, at.y - OYS[1], "S"); house.pipBed = at; }
      run({ kind: "sleep", out: 0.9, hold: night ? 1.6 : 0.9, in: 0.9, mid: () => {
        if (night) {
          const add = nextMorningMs();
          if (add > 0) { const cur = skipMs(); store.set("pip-village-sleep", { d0: cur + add, t0: Date.now() }); }
          vil.speedBoost = 1;
        }
        pc.heal?.(999); pc.stam = pc.stats?.staminaMax ?? pc.stam; pc.exhausted = false; pc.idleT = 0;
        house.sleptAt = game.t; save();
        if (night) setTimeout(() => { if (!vil.house.night) return; vil.trigger?.("morning"); }, 1800);
      }, done: () => { house.pipBed = null; { const sp = UPPER.spots.pipBed; place(1, sp.x, sp.y, "S"); } pc.say(night ? pick(["Good morning!", "*big stretch* Morning!", "Rise and shine!"]) : "Ahh, what a nice nap!", "happy"); game.renderer?.fx("word", { text: "Saved", small: true }); } });
      return true;
    };

    // ---------------------------------------------------------------------------------------------- night rules (§13)
    let noise = { n: 0, t: -1e9, cd: 0 };
    function tickNight(dt) {
      noise.cd -= dt;
      if (!house.inside || !vil.house.night) return;
      const momAsleep = H.inside?.mom === "asleep";
      if (!momAsleep || noise.cd > 0) return;
      const loud = pc.state === "run" || pc.state === "atk" || (game.bow?.state && game.bow.state !== "idle") || (house.pianoUntil ?? 0) > game.t;
      if (!loud) return;
      noise.cd = 6;
      if (vil.rt - noise.t > 90) noise.n = 0;
      noise.n++; noise.t = vil.rt;
      if (noise.n === 1) { vil.say?.("mom", pick(["Pip! Bed!", "Pip? Is that you? Bed, sweetie!"]), "neutral", 2.2); if (house.floor === 1) audio?.sfx("creak", { x: pc.x, y: pc.y, k: 0.4 }); }
      else {
        vil.say?.("mom", "Pip. Bed. Now, sweetie.", "neutral", 2.4);
        run({ kind: "toBed", out: 0.6, hold: 0.6, in: 0.6, mid: () => { const sp = UPPER.spots.pipBed; place(1, sp.x, sp.y + 2, "S"); }, done: () => pc.say("Okay, okay… *yawn*", "tired") });
        noise.n = 0;
      }
    }

    // ---------------------------------------------------------------------------------------------- bubbles indoors
    // (Mom and GrandPip talk from where they really are on this floor; anyone outside or on the other floor isn't seen)
    house.bubbles = (list) => {
      if (!house.inside) return list;
      for (let i = list.length - 1; i >= 0; i--) {
        const b = list[i]; if (b.id === "pip") continue;
        const n = vil.npcs[b.id];
        if (!n) { if (String(b.id).startsWith("attn-")) list.splice(i, 1); continue; }
        const f = house.followers[b.id];
        if (!f || f.floor !== house.floor) { list.splice(i, 1); continue; }
        const o = origin(f.floor); b.x = o.x + f.x; b.y = o.y + f.y; b.z = (f.z ?? 0) + (n.seated ? (n.head ?? 40) * 0.85 : f.bed ? 18 : (n.head ?? 40)) + 6;
      }
      return list;
    };

    // ---------------------------------------------------------------------------------------------- per frame
    let sinceSave = 0, zzzT = 0;
    // (the satchel header's stand-in buttons for the chest and the dummy: only in dev mode now that the room is walkable)
    let devT = 0;
    function devButtons() { const on = Boolean(game.dev?.on); for (const b of game.overlay?.querySelectorAll?.(".st-open, .mq-open") ?? []) { const v = on ? "" : "none"; if (b.style.display !== v) b.style.display = v; } }
    // walking into the door, the stairs: no E needed (pushing toward it for a moment)
    let push = { k: null, t: 0 };
    function autoGo(dt) {
      if (house.t || walk || !canGo() || pc.carrying || !["walk", "run", "tiptoe"].includes(pc.state)) { push.t = 0; return; }
      let k = null;
      if (!house.inside) { if (nearDoor() && canEnterNow() && pc.vy < -4 && Math.abs(pc.x - L.doorPt.x) < 9) k = "in"; }
      else {
        const q = pipIn(), F = FLOORS[house.floor];
        if (house.floor === 0 && F.frontDoor && q.y > F.D - 6 && q.x > F.frontDoor.x0 + 2 && q.x < F.frontDoor.x1 - 2 && pc.vy > 4) k = "out";
      }
      if (k !== push.k) push = { k, t: 0 }; if (!k) return;
      if ((push.t += dt) < 0.18) return;
      push = { k: null, t: 0 };
      if (k === "in") house.enter(); else if (k === "out") house.exit(); else climb(k === "up");
    }
    // ---- the piano (E "Play the piano", the upright's meta.play spot = the bench): Pip sits on the bench and plinks a few
    // notes of the theme, a couple of bars at a time (a beginner: a little unsteady, the odd wrong note), little notes
    // floating up, while he stays sat. house.playPiano(who, bars) is the hook for GrandPip later (from the bench: spots.piano)
    const PIANO = { who: null, next: 0, bar: 0, end: 0, nt: 0 };
    function pianoNotes(bars, o = {}) {
      const A = V.Audio, MEL = A?.MEL; if (!MEL || !audio?.tone || !audio.NOTE) return 0;
      const E = 60 / (A.BPM ?? 132) / 2 * (o.slow ?? 1.3), sure = o.sure ?? 0.9; let t = 0;
      for (let b = 0; b < bars; b++) {
        for (const [n, len] of MEL[(PIANO.bar + b) % MEL.length]) {
          if (n !== "R" && audio.NOTE[n]) {
            const f0 = audio.NOTE[n] * (Math.random() > sure ? Math.pow(2, (Math.random() < 0.5 ? -1 : 1) / 12) : 1) / 2, d = t + (sure < 1 ? rnd(-0.02, 0.04) : 0);
            audio.tone({ type: "triangle", f0, dur: 0.55, vol: 0.055, delay: Math.max(0, d), lp: 2400, attack: 0.004 });
            audio.tone({ type: "sine", f0: f0 * 2, dur: 0.22, vol: 0.018, delay: Math.max(0, d), attack: 0.003 });
          }
          t += len * E;
        }
      }
      PIANO.bar = (PIANO.bar + bars) % MEL.length; return t;
    }
    house.playPiano = (who = "pip", bars = 2) => { const d = pianoNotes(bars, who === "grandpip" ? { slow: 1.1, sure: 1 } : {}); if (d > 0) { PIANO.end = game.t + d; house.pianoUntil = Math.max(house.pianoUntil ?? 0, game.t + d + 2.5); } return d; };
    function tickPiano(dt) {
      const st = pc.using && SEAT_OF.get(pc.using.id), on = house.inside && Boolean(st?.play) && pc.state === "sitting";
      if (!on) { if (PIANO.who === "pip") PIANO.who = null; }
      else {
        if (PIANO.who !== "pip") { PIANO.who = "pip"; PIANO.next = game.t + 0.6; PIANO.bar = 0; if (Math.random() < 0.6) pc.say(pick(["Ahem…", "Here goes!", "I know this one!"]), "happy"); }
        if (game.t >= PIANO.next) { const d = house.playPiano("pip", Math.random() < 0.7 ? 2 : 1); PIANO.next = game.t + d + rnd(1.4, 3); if (PIANO.bar === 0 && Math.random() < 0.5) setTimeout(() => pc.say(pick(["Ta-da!", "GrandPip's song!", "Plink plonk!"]), "happy"), d * 1000); }
        house.pianoUntil = Math.max(house.pianoUntil ?? 0, game.t + 0.5);
      }
      // (little notes floating up off the piano while it plays)
      if (game.t < PIANO.end && (PIANO.nt -= dt) <= 0 && house.floor === 0) {
        PIANO.nt = rnd(0.3, 0.5); const p = itemIx[0].get("piano"), o = origin(0);
        if (p) vil.parts.push({ type: "note", x: o.x + p.x + rnd(-2, 10), y: o.y + p.y - 24 + rnd(-8, 8), z: 46, vx: rnd(-4, 8), vy: 0, vz: 12, t: 0, life: 1.3, s: rnd(0, 6), c: pick(["#fff1a8", "#c3b4ff", "#9fdcff", "#ffb0c8"]) });
      }
    }
    house.tick = (dt) => {
      if ((devT -= dt) <= 0) { devT = 1; devButtons(); }
      tickT(dt); autoGo(dt); if (house.inside) tickSlide(dt);
      house.items?.tick(dt); house.cellar?.tick?.(dt);
      // (GrandPip's in the washroom: Pip walks in on him — "Occupied!", and Pip backs out of it)
      { const g = house.followers.grandpip; if (house.inside && house.floor === 0 && g?.hide && roomAt(0, pipIn().x, pipIn().y).id === "washroom") { if (!house.occupiedSaid) { house.occupiedSaid = true; vil.say?.("grandpip", pick(["Occupied, sprout!", "Hey! Knock first!", "Hrmph! Occupied!"]), "neutral", 2); setTimeout(() => pc.say(pick(["Oops! Sorry, GrandPip!", "Eek! Sorry!"]), "neutral"), 900); } } else if (!g?.hide) house.occupiedSaid = false; }
      if (pageT > 0 && (pageT -= dt) <= 0) closePage();
      tickFollowers(dt);
      tickDoors(dt); tickClock(); tickNight(dt); syncSeats(); dogKeepOut(); tickPiano(dt);
      if (H.inside?.grandpip === "asleep" && house.gpBedAt == null) house.gpBedAt = vil.rt; else if (H.inside?.grandpip !== "asleep") house.gpBedAt = null;
      if (house.inside) {
        // (on the stairs: lifted step by step)
        // (on the stairs: the step he's on; in bed: the mattress)
        if (house.pipBed) pc.ground = house.pipBed.z;
        else if (house.pipPerch?.z != null) pc.ground = house.pipPerch.z;   // (creator C40.3: up on a crate or a ladder rung)
        else if (house.t?.climbZ != null) pc.ground = house.t.climbZ;
        else { const q = pipIn(); pc.ground = zAt(house.floor, q.x, q.y); pipStairs(); }
        // Z's over whoever's asleep on this floor
        if ((zzzT -= dt) <= 0) {
          zzzT = 1.6;
          for (const id of ["mom", "grandpip"]) { const f = house.followers[id]; if (f?.bed && f.floor === house.floor) { const o = origin(f.floor), hd = house.lieAt(f.bed).head; vil.parts.push({ type: "zzz", x: o.x + hd.x + 2, y: o.y + hd.y, z: 30, vx: 5, vy: 0, vz: 8, t: 0, life: 1.6 }); } }
          if (H.inside?.grandpip === "asleep" && house.floor === 0 && Math.hypot(pipIn().x - itemIx[0].get("gpBed").x, pipIn().y - itemIx[0].get("gpBed").y) < 130) audio?.sfx("snore", { x: pc.x, y: pc.y, k: 0.4 });
        }
        if ((sinceSave += dt) > 5) { sinceSave = 0; save(); }
      }
    };
    function syncNow() { tickFollowers(0); }
    // the save
    let lastSaved = "";
    function save() {
      const q = house.inside ? pipIn() : null;
      const v = house.inside ? { inside: true, floor: house.floor, x: Math.round(q.x), y: Math.round(q.y), plan: PLAN_V } : { inside: false };
      const s = JSON.stringify(v); if (s !== lastSaved) { lastSaved = s; store.set("pip-village-house", v); }
    }
    house.save = save;
    // back where he was (a reload): inside, on the right floor
    {
      const s = store.get("pip-village-house", null);
      if (s?.inside && (s.floor === 0 || s.floor === 1 || (s.floor === 2 && FLOORS[2]))) {
        // (saved under an older floor plan — the rooms have moved since: back in at a safe spot on the same floor, the
        // front door, the top of the stairs, the foot of the cellar steps)
        const F = FLOORS[s.floor], safe = s.floor === 2 ? FLOORS[2].spots.foot : s.floor ? UPPER.spots.top : { x: GROUND.frontDoor.x, y: GROUND.D - 14 };
        const old = s.floor !== 2 && s.plan !== PLAN_V, x = old ? safe.x : clamp(+s.x || safe.x, 8, (F.W ?? W) - 8), y = old ? safe.y : clamp(+s.y || safe.y, 8, F.D - 4);
        house.inside = true; pc.inside = true; place(s.floor, x, y, "S");
        if (nav[s.floor] && !nav[s.floor].free(x, y, pipNavObj)) place(s.floor, safe.x, safe.y, "S");
      }
    }
    // testing
    house.debug.go = (floor, x, y) => { const p = freeNear(floor, x, y); house.inside = true; pc.inside = true; place(floor, p.x, p.y, "S"); syncNow(); return pipIn(); };
    // (testing: Patches up onto a perch now: settee, cushion, gpBed, table, hutch, armchair, gpLap, pipLap)
    house.debug.catTo = (id) => { const f = house.followers.patches; if (!f) return "Patches isn't inside"; const P = f.cat ??= { next: 0, perch: null, hop: null, until: 0, at: 0 }; const g = perches().find((p) => p.id === id); if (!g) return "no perch " + id + " (" + perches().map((p) => p.id).join(", ") + ")"; Object.assign(P, { goal: g, goalT: 0, next: 0, perch: null, hop: null, force: true }); setTimeout(() => { P.force = false; }, 30000); return g.id; };
    house.debug.out = () => { house.inside = false; pc.inside = false; pc.x = L.doorPt.x; pc.y = L.doorPt.y + 8; return true; };
    house.itemsOn = (f) => FLOORS[f].items;
    house.itemById = (f, id) => itemIx[f].get(id);
    house.seat = (id) => SEAT_OF.get("in_" + id) ?? null;
    // things he brings in and puts down: where he left them, a long one leaning on a bed / chest / wall (village-house-items.js)
    house.items = V.HouseItems?.install?.(game, house) ?? null;
    // the cellar under the house: the hatch, the steps, the lantern, its things, Mom's trips, its sounds (shared/village-cellar.js)
    house.openPage = openPage;
    house.cellar = FLOORS[2] ? V.Cellar?.install?.(game, house) ?? null : null;
    V.BuildingRun?.install?.(game, house);   // (what the map editor made: shared/village-building-run.js)
    return house;
  }

  V.House = { install, FLOORS, BINDINGS, OX, OYS, SPLIT, W };
})(typeof window !== "undefined" ? window : globalThis);
