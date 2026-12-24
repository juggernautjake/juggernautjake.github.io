// Pip's Homestead: buildings at runtime (tools/map-editor/PLAN.md §13; P1 and the game side of P3, P8, P10, P11). The game
// plays a Building document (shared/village-buildings.js: buildings/*.json, made in the map editor) instead of the
// hand-coded plan, and shows and runs what the editor makes. Loaded right before shared/village-cellar.js; the house calls
// it through small anchored hooks (search "BuildingRun" in village-house.js, village-house-draw.js, storage.js,
// devconsole.js). Never changes anything when there's nothing in the data to do: the farmhouse as exported plays exactly
// as the hand-coded plan does.
//
//   The plan (P1; P13, the switch-over: the data is the only path): village-house.js calls useData(FLOORS, bindings) as it
//     loads, before anything reads the plan: buildings/farmhouse.json (shared/village-buildings.js) compiled by
//     Village.Building into the house's floor slots (ground 0, upper 1, the cellar 2), the pieces' live states by their
//     binding names (Village.House.BINDINGS, Village.Cellar.BINDINGS). The hand-coded plan and its "pip-dev-building"
//     code / shadow switch are retired (its frozen snapshot: tools/map-editor/tests/baselines/farmhouse-plan.js, for the tests). Test play (the
//     editor's F5) hands its draft in as window.__TEST_BUILDING; what the family needs and a draft hasn't got (a piece,
//     a spot, a whole floor) comes from the shipped farmhouse.
//   What the editor makes, in the game:
//     · per-instance looks: recolours (a region's 4-tone ramp from one colour, at paint time), the tint fallback, scale,
//       the 8 rotations (the nearest drawn view where the art has fewer), areas and paint drawn on the piece: each its
//       own Village.Interior name ("bv~<hash>", the item keeps its own name in it.n, its look in it.vn), painted once and
//       kept in a byte-budget LRU (Pip.Caches "building.variants")
//     · floor materials, cell layers, areas, paint layers, the back wall's bands: painted into the game's cached static
//       layer by Village.BuildingArt (the editor's own painters, generated from its modules by build-bundles.mjs)
//     · lights: a lamp's reach, intensity, colour, flicker, emits (on / off), its rule; free light sources; room ambient
//     · switches: interactable, animated (a frozen state: a cold stove, an unlit candle, a stopped clock)
//     · containers in game.storage (title, slots, contents on first open), locks (a key, picking), documents (the
//       reader), lore lines, toggles
//     · stairs drawn in the editor: their generated art, the steps' heights, the floor change at the arrival points, the
//       family's paths up and down them (house.stairHop); the hall stair and the cellar steps are stair records too
//       (stairOf("hall" | "cellarSteps" | id), stairList()): their numbers (steps, tread, rise, run, hole, hatch) from
//       the data, their walking the house's and the cellar's own
//   The house alive (P8 / P10, "the house alive" below; runs in every mode, the hand-coded plan too): lights from the
//   assets' registry meta per state, "npc:<who>" lamps on the family's rounds, lights clipped to their room; the fire sim
//   (Village.Fire: every hearth and stove, Mom's tending, the smoke outside); clock hands from the game time, the cuckoo;
//   snuffed candles, kettles and teapots, the music box, the phonograph.
//   Village.BuildingRun = { mode, doc, useData(FLOORS, bindings), stairOf(q), stairList(), install(game, house), paintStatic(…), navRects(F, R),
//     lampOn(key, house, game), lampFix(key), flick(def, t, small), ambientOf(house), label(it, house, game),
//     use(it, house, game), openDoc(id), caches(), stats(), lookOf(def), lampState(it, house, game), npcLamp(key),
//     lightMask(house, floor, room, k), setClip(on | null), clockHands(g, it, sprite, X, Y, k, style, game, a) }
//   Village.Fire = { list(), get(id), state(id), art(id), act(id, "addLog" | "stoke" | "light" | "bank" | "putOut" | "tend", who),
//     set(id, { state, fuel, banked, basket }) (testing), speed(n) (testing), need(), labelOf(it), useOf(it), lights(f, o, t, fl) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const Bld = () => V.Building, Art = () => V.BuildingArt, I = () => V.Interior;
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const ls = {
    raw(k) { try { return localStorage.getItem(k); } catch { return null; } },
    get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } },
  };
  const DIAG = new Set(["SE", "NE", "NW", "SW"]), ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  const pointIn = (x, y, P) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) k = !k; } return k; };

  const R = { mode: "none", why: null, doc: null, test: false, ms: 0, floors: [], skipped: [], kept: [],
    stairs: [], holes: new Map(), nav: new Map(), lamps: new Map(), fix: new Map(), rule: new Map(), containers: {}, labels: new Map(), lore: new Map(), toggles: new Map(), shelves: new Map(), house: null, game: null };

  // ---------------------------------------------------------------------------------------------- the data switch (P1)
  // FLOORS: the house's floor slots ({ id, name }: village-house.js), filled here; bindings: { name → fn(ctx) → state }
  const prep = (src) => { const doc = Bld().normalize(clone(src)); for (const f of doc.floors) if (f.gameIndex == null) f.gameIndex = f.level === 0 ? 0 : f.level === 1 ? 1 : f.level === -1 ? 2 : null; return doc; };
  function useData(FLOORS, bindings = {}) {
    const t0 = Date.now(), test = root.__TEST_BUILDING ?? null;
    R.test = Boolean(test); R.mode = "data"; R.why = null;
    const src = test ?? V.BuildingData?.farmhouse;
    if (!src || !Bld()?.compile || !Art()) { R.why = !src ? "no building data (shared/village-buildings.js)" : "Village.Building / Village.BuildingArt missing"; R.mode = "none"; console.error("building data: " + R.why + " — the house can't be played"); return R; }
    try {
      materials();
      const B = new Map(Object.entries(bindings ?? {}));
      const doc = prep(src);
      R.doc = doc;
      const comp = compileGame(doc, B);
      // (test play: the shipped farmhouse, compiled as it is, lends what a draft hasn't got)
      let donor = null;
      if (test && V.BuildingData?.farmhouse) {
        const dd = prep(V.BuildingData.farmhouse); donor = Bld().compile(dd, { mode: "game", bindings: B, customBase: (id) => resolveName(id) });
        for (const f of dd.floors) { const D = donor.byId.get(f.id); if (D) Object.defineProperty(D, "_src", { value: f, enumerable: false, configurable: true, writable: true }); }
      }
      swap(FLOORS, comp, donor);
    } catch (e) {
      console.error("building data: couldn't compile it — the house can't be played", e);
      R.mode = "none"; R.why = String(e?.message ?? e);
    }
    R.ms = Date.now() - t0;
    return R;
  }
  function compileGame(doc, bindings) {
    const comp = Bld().compile(doc, { mode: "game", bindings, customBase: (id) => resolveName(id) });
    V.Contents?.prepare?.(doc, comp, R);   // (P11: locked doors and hatches, placed items: shared/village-contents.js)
    for (const f of doc.floors) {
      const F = comp.byId.get(f.id); if (!F) continue;
      Object.defineProperty(F, "_src", { value: f, enumerable: false, configurable: true, writable: true });
      const ix = new Map(F.items.map((it) => [it.id, it])), lightOf = {};
      for (const o of f.objects ?? []) { const it = ix.get(o.id); if (it) augment(o, it, F, f, lightOf); }
      if (Object.keys(lightOf).length) F.lightOf = lightOf;
    }
    stairsOf(doc, comp);
    keys(doc);
    return comp;
  }
  // the compiled floors' fields into the house's own floor objects (install() and the cellar read those very objects)
  const KEYS = ["rooms", "walls", "doors", "doorways", "ghosts", "items", "seats", "spots", "lightsAt", "lightOf", "W", "D", "frontDoor", "stairs", "cellar", "floor", "wall", "stub", "capV", "post", "fullWalls", "lowZ", "wallZ"];
  const OPTIONAL = new Set(["capV", "post", "fullWalls", "lowZ", "wallZ", "lightOf"]);
  // (test play of a building made from scratch: the pieces and spots the family's routines name, kept from the
  // shipped farmhouse so the routines still run)
  const NEEDED = ["counter", "stove", "drySink", "pieSafe", "kTable", "kC1", "kC2", "kC3", "kC4", "armchair", "rocker", "gpChair", "toilet", "gpBed", "pantryShelves", "pianoBench", "hearth", "momBed", "pipBed", "deskChair", "stairs", "stairsTop", "cellar", "cSteps"];
  function swap(FLOORS, comp, donor) {
    R.floors = []; R.skipped = []; R.kept = [];
    // (creator C29: a building the Builder generated borrows the farmhouse's pieces only as invisible markers where the
    // family's routines look for them, and never its hand-drawn stairs: what's seen is the generated building alone)
    const gen = Boolean(R.test && R.doc?.meta?.gen), marker = (it) => ({ id: it.id, n: "__barrier", x: it.x, y: it.y, solid: false });
    // (the house still reads the hall stair's and the cellar hatch's numbers: kept, but far off to the west, out of reach)
    const away = (v) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, /^x(0|1)?$/.test(k) && typeof q === "number" ? q - 4000 : away(q)])) : v);
    const put =(H, F) => { for (const k of KEYS) { if (k in F) H[k] = F[k]; else if (OPTIONAL.has(k)) delete H[k]; } Object.defineProperty(H, "_src", { value: F._src, enumerable: false, configurable: true, writable: true }); };
    for (const F of comp.floors) {
      const H = typeof F.id === "number" ? FLOORS[F.id] : null;
      if (!H) { R.skipped.push(F.label ?? F.name); continue; }
      const D = donor?.floors.find((q) => q.id === F.id) ?? null;
      if (D) {
        const ids = new Set(F.items.map((it) => it.id));
        for (const it of D.items) if (NEEDED.includes(it.id) && !ids.has(it.id)) { F.items.push(gen ? marker(it) : it); R.kept.push(it.id); }
        for (const [k, v] of Object.entries(D.spots ?? {})) if (!F.spots[k]) { F.spots[k] = v; R.kept.push("spot " + k); }
        // (the family's way out is this building's own front door, never the farmhouse's: a generated building without a
        // "door" spot kept the farmhouse's (204, 254), so leaving they walked into its front wall — the move fuzz's rescues.
        // The same distance in from the front wall as the farmhouse's, at the middle of the door)
        if (F.id === 0 && F.frontDoor && D.spots?.door && F.spots.door === D.spots.door && Number.isFinite(F.frontDoor.x) && Number.isFinite(F.D)) {
          const inset = Number.isFinite(D.D) ? Math.max(2, Math.min(12, D.D - D.spots.door.y)) : 6;
          F.spots.door = { ...D.spots.door, x: F.frontDoor.x, y: F.D - inset };
        }
        if (!F.frontDoor && D.frontDoor && F.id === 0) F.frontDoor = D.frontDoor;
        if (!F.stairs && D.stairs) F.stairs = gen ? away(D.stairs) : D.stairs;
        if (!F.cellar && D.cellar) F.cellar = gen ? away(D.cellar) : D.cellar;
      }
      put(H, F);
      R.floors.push((F.label ?? F.name) + " → " + F.id);
    }
    // (a floor slot a test draft leaves empty: the shipped farmhouse's floor)
    if (donor) for (const H of FLOORS) if (!H.items) { const D = donor.floors.find((q) => q.id === H.id); if (D) { put(H, gen ? { ...D, items: D.items.filter((it) => NEEDED.includes(it.id)).map(marker), stairs: away(D.stairs), cellar: away(D.cellar), ghosts: [] } : D); R.kept.push("floor " + H.name); } }
  }
  // ---------------------------------------------------------------------------------------------- per instance
  function augment(o, it, F, f, lightOf) {
    const base = it.n, meta = I()?.sprites?.["3d"]?.[base]?.meta ?? null, rots = meta?.rots?.length ? meta.rots : ["S"];
    // a diagonal the art hasn't got yet: the nearest drawn view (PLAN §6.5), so the seat, the footprint and the art agree
    if (DIAG.has(it.rot) && !rots.includes(it.rot) && base !== "fireplace") it.rot = Bld().nearestRot(it.rot, rots);
    // the look: recolour, tint, scale, stretch, areas and paint on the piece
    const L = lookOpts(o.a, o);
    if (V.TexMap && L.pal) L.pal = V.TexMap.place(L.pal, o.x, o.y);   // (TEX: a world-anchored texture runs on from where the piece stands)
    if (isLook(L)) { const vn = variant(base, L); if (vn) it.vn = vn; }
    // animated off: the art's frames stop; a frozen state (a cold stove, an unlit candle, a stopped clock)
    const frozen = o.anim?.on === false;
    if (frozen) {
      it.still = true; const fz = o.anim?.frozen;
      if (fz) it.st = fz;
      else if (typeof it.st === "function") { const fn = it.st; let v; it.st = (c) => (v ??= fn(c)); }
    }
    if (L.scale && Math.abs(L.scale - 1) > 1e-3) it._sc = L.scale;   // (the clock face, the flame: placed at the piece's scale)
    // (a light the asset defines in its registry meta, PLAN §8.1: its own reach, colour, flicker, per-state looks, rule;
    // a fire's light is the fire's, below)
    const ml = meta?.light && meta.light.rule !== "fire" && !meta.fire ? meta.light : null;
    if (o.light || ml || (it.lamp && o.emits === false)) light(o, it, F, lightOf, frozen, ml);
    if (o.interactable === false) { it._noE = true; delete it.use; setupFx(o, it, F); delete it.use; return; }
    if (setupFx(o, it, F)) return;   // (a clock, a kettle, a teapot, the music box, the phonograph: P10's little rules)
    interact(o, it, F, f);
  }
  function light(o, it, F, lightOf, frozen, ml = null) {
    const Lt = ml ? Object.assign(clone(ml), o.light ?? {}) : o.light ?? {}, key = it.lamp ?? Lt.lamp ?? "b:" + o.id, mine = key.startsWith("b:");
    if (Lt.rule) R.rule.set(key, { rule: Lt.rule, f: F.id });
    if (!it.lamp) {
      it.lamp = key; it.flame = typeof Lt.flame === "number" ? Lt.flame : (Lt.at?.z ?? 14) * (it._sc ?? 1);
      if (o.a !== "editor:light" && !it.use) it.use = "lamp";
    }
    const d = {};
    for (const k of ["reach", "intensity", "color", "flicker", "squash", "steps", "inner", "curve", "halo", "state", "shadows"]) if (Lt[k] != null) d[k] = clone(Lt[k]);
    if (it._sc && d.reach != null) d.reach *= it._sc;
    if (o.emits === false || Lt.emits === false) d.emits = false;
    if (mine) { d.rule = Lt.rule ?? "manual"; d.start = o.state ?? null; d.small = /candle|chamber|night_light|bedside/.test(o.a); d.floor = F.id; d.x = it.x; d.y = it.y; }
    if (Object.keys(d).length) { lightOf[key] = d; R.lamps.set(key, d); }
    if (frozen && o.anim?.frozen) { R.fix.set(key, /^(lit|on|burning|low|glow)/.test(o.anim.frozen)); if (it.use === "lamp") delete it.use; }
  }
  function interact(o, it, F, f) {
    const acts = (o.interact?.actions ?? []).filter(Boolean), ref = f.id + "/" + o.id;
    let cid = null;
    if (o.container) cid = container(o, F, f);
    if (!acts.length && !cid && V.Contents?.itemOf?.(o, it, F, f, R)) return;   // (P11.1: a placed item is a pickup)
    const a = acts[0] ?? (cid ? { type: "container" } : null); if (!a || a.type === "game") return;   // (game: today's use: key, compile() set it)
    let use = null;
    if (a.type === "container" && cid) use = "b:box:" + cid;
    else if (a.type === "document" && a.docs?.length > 1) { use = "b:shelf:" + ref; R.shelves.set(ref, { docs: a.docs.slice(), title: a.title ?? o.label ?? null }); }   // (a shelf of books: the reader's shelf, pick one)
    else if (a.type === "document" && (a.doc || a.docs?.length)) use = "b:doc:" + (a.doc ?? a.docs[0]);
    else if (a.type === "lore" && a.lines?.length) { use = "b:lore:" + ref; R.lore.set(ref, { lines: a.lines, order: a.order ?? "random", i: 0 }); }
    else if (a.type === "toggle") { use = "b:toggle:" + ref; R.toggles.set(ref, { states: a.states?.length ? a.states : null, it }); }
    else if (a.type === "light" && it.lamp) use = "lamp";
    if (!use) return;
    it.use = use;
    if (a.label && use !== "lamp") R.labels.set(use, a.label);
  }
  function container(o, F, f) {
    const C = o.container, cid = String(C.id || "c_" + o.id), S = V.Storage;
    const room = (f.rooms ?? []).find((r) => (r.area?.rects ?? []).some((q) => o.x >= q[0] && o.x < q[2] && (o.y ?? 0) >= q[1] && (o.y ?? 0) < q[3]))?.id ?? null;
    const def = { name: C.title || o.label || o.id, slots: clamp(Math.round(+C.slots || 24), 1, 200), cols: clamp(Math.round(+C.cols || 8), 1, 20), quest: Boolean(C.quest), room, icon: "🧰",
      note: C.owner ? (C.owner === "pip" ? "Yours" : C.owner === "mom" ? "Mom's" : C.owner === "grandpip" ? "GrandPip's" : "") : "", fill: (C.contents?.fixed ?? []).filter((q) => q?.kind).map((q) => ({ kind: q.kind, n: Math.max(1, Math.round(+q.n || 1)) })), building: true };
    V.Contents?.containerDef?.(C, def);   // (P11.2: the filter, the loot table, the respawn, the owner)
    if (S?.CONTAINERS) {
      const old = S.CONTAINERS[cid];
      if (old && !old.building) console.warn(`building data: container ${cid} is the game's own (storage.js); the building's set-up is ignored`);
      else S.CONTAINERS[cid] = def;
    }
    R.containers[cid] = { def: S?.CONTAINERS?.[cid] ?? def, lock: C.lock ?? null, obj: o.id, floor: F.id };
    return cid;
  }
  // the building's keys (the lock panel's Generate key): satchel things, put where they start (in a container: there)
  function keys(doc) {
    const ITEMS = V.Inventory?.ITEMS;
    for (const k of doc.keys ?? []) {
      if (ITEMS && !ITEMS[k.id]) ITEMS[k.id] = { name: k.name ?? "A key", stack: 1, quest: true, key: true, lines: ["A little iron key.", "I wonder what it opens… oh wait, I know!"] };
      if (k.start?.kind === "container" && k.start.container) {
        const C = R.containers[k.start.container] ?? Object.values(R.containers).find((q) => q.obj === k.start.container);
        if (C && !C.def.fill?.some((q) => q.kind === k.id)) (C.def.fill ??= []).push({ kind: k.id, n: 1 });
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- looks: variants
  // Personal Library variants (shared/village-assets-custom.js; test play: window.__TEST_CUSTOM): base + overrides
  const customs = () => Object.assign({}, V.AssetsCustom ?? {}, root.__TEST_CUSTOM ?? {});
  function resolveName(name) { const C = customs(); let a = name, g = 0; while (typeof a === "string" && a.startsWith("custom:") && g++ < 8) a = C[a]?.base ?? null; return a ?? name; }
  function lookOpts(name, inst) {
    const C = customs(), chain = []; let a = name, g = 0;
    while (typeof a === "string" && a.startsWith("custom:") && g++ < 8) { const c = C[a]; if (!c) break; chain.unshift(c.overrides ?? {}); a = c.base; }
    const o = { scale: 1, pal: {}, tint: null, stretch: null, paint: null, areas: null };
    for (const ov of chain) { if (ov.scale) o.scale = ov.scale; if (ov.pal) Object.assign(o.pal, ov.pal); if (ov.tint) o.tint = ov.tint; if (ov.stretch) o.stretch = ov.stretch; if (ov.paint) o.paint = ov.paint; if (ov.areas) o.areas = ov.areas; if (ov.params) o.params = Object.assign({}, o.params, ov.params); }
    if (inst) { if (inst.scale && inst.scale !== 1) o.scale = (o.scale ?? 1) * inst.scale; if (inst.pal) Object.assign(o.pal, inst.pal); if (inst.tint) o.tint = inst.tint; if (inst.stretch) o.stretch = inst.stretch; if (inst.areas) o.areas = Object.assign({}, o.areas, inst.areas); if (inst.paint) o.paint = inst.paint; if (inst.params) o.params = Object.assign({}, o.params, inst.params); }
    return o;
  }
  const isLook = (o) => Boolean((o.params && Object.keys(o.params).length) || Object.keys(o.pal ?? {}).length || (o.scale && Math.abs(o.scale - 1) > 1e-3) || (o.tint && (o.tint.hue || o.tint.sat != null || o.tint.light != null)) || (o.stretch && (o.stretch.sx ?? 1) * (o.stretch.sy ?? 1) !== 1) || o.paint || Object.values(o.areas ?? {}).some((l) => l?.length));
  const VARIANTS = new Map();
  function variant(base, o) {
    const sig = JSON.stringify([base, o.params ?? null, o.pal, o.scale, o.tint, o.stretch, o.paint ? hashStr(JSON.stringify(o.paint)) : null, o.areas ? hashStr(JSON.stringify(o.areas)) : null]);
    const vn = "bv~" + hashStr(sig);
    if (VARIANTS.has(vn)) return vn;
    const Iv = I(); if (!Iv?.register || !Iv.sprites?.["3d"]?.[base]) return null;
    const meta = Object.assign({}, Iv.sprites["3d"][base].meta ?? {}, { rots: ROTS8, variantOf: base });
    for (const st of ["3d", "2d"]) if (Iv.sprites[st]?.[base]) Iv.register(st, vn, (state, sty, rot) => paintVariant(sty ?? st, base, state, rot, o), meta);
    VARIANTS.set(vn, { base, o });
    return vn;
  }
  // the painted variants: a least-recently-used cache with a byte budget (PLAN §6.6, §12.4: game 48 MB / 400 entries)
  class ByteLRU extends Map {
    constructor(max, budget) { super(); this.max = max; this.budget = budget; this.bytes = 0; this.hits = 0; this.misses = 0; this.evicted = 0; }
    static bytesOf(v) { return v?.c ? v.c.width * v.c.height * 4 : 0; }
    get(k) { const v = super.get(k); if (v === undefined) { this.misses++; return v; } this.hits++; super.delete(k); super.set(k, v); return v; }
    set(k, v) {
      if (super.has(k)) { this.bytes -= ByteLRU.bytesOf(super.get(k)); super.delete(k); }
      super.set(k, v); this.bytes += ByteLRU.bytesOf(v);
      while ((this.size > this.max || this.bytes > this.budget) && this.size > 1) { const [k0, v0] = this.entries().next().value; super.delete(k0); this.bytes -= ByteLRU.bytesOf(v0); this.evicted++; }
      return this;
    }
  }
  const PAINTED = new ByteLRU(400, 48 * 1024 * 1024);
  const CAN = { seat: { scale: "model", pal: true }, big: { scale: "model", pal: true }, recipe: { scale: "model", pal: true }, cellar: { scale: "model", pal: true }, home: { scale: "nn", pal: true }, props: { scale: "nn", pal: "3d" }, fixed: { scale: "nn", pal: false } };
  function engineOf(name) {
    if (V.FurnSeat?.DEFS?.[name]) return "seat"; if (V.FurnBig?.PIECES?.[name]) return "big"; if (V.FurnHome?.PIECES?.[name]) return "home";
    if (V.CellarArt?.DEFS?.[name]) return "cellar"; if (I()?.recipes?.[name]) return "recipe"; if (V.InteriorProps?.SPRITES?.[name]) return "props"; return "fixed";
  }
  function looks(engine, style) {
    const K = I().kit;
    switch (engine) { case "recipe": case "seat": case "cellar": return style === "2d" ? K.LOOK2 : K.LOOK3; case "big": return style === "2d" ? V.FurnBig?.look2?.() : V.FurnBig?.look3?.(); case "home": return style === "2d" ? V.FurnHome?.LOOK2 : V.FurnHome?.LOOK3; default: return null; }
  }
  function enginePaint(engine, style, name, st, rot, look, fabric) {
    switch (engine) {
      case "recipe": return I().kit.paintRecipe(name, st, look);
      case "seat": return V.FurnSeat.paint(name, st, rot, look, fabric ? { fabric } : undefined);
      case "big": return V.FurnBig.paintPiece(name, st, rot, look, {});
      case "home": return V.FurnHome.paint(name, st, rot, look, style === "2d" ? V.FurnHome.finish2 : V.FurnHome.finish3);
      case "cellar": return V.CellarArt.paint(name, st, rot, look);
      default: return null;
    }
  }
  const BUCKET = (s) => (s <= 2 ? Math.round(s * 8) / 8 : Math.round(s * 4) / 4);
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const g = c.getContext("2d"); g.imageSmoothingEnabled = false; return [c, g]; };
  // any piece, either style, with its look: { c, ax, ay, w, h, solid, … } (the editor's adapters, src/assets.js paint())
  function paintVariant(style, base, state, rot, o) {
    const Iv = I(), meta = Iv.sprites["3d"]?.[base]?.meta; if (!meta) return null;
    const rots = meta.rots?.length ? meta.rots : ["S"], rotDrawn = rots.includes(rot) ? rot : base === "fireplace" && rot === "SE" ? rot : Bld().nearestRot(rot ?? "S", rots);
    const states = meta.states?.length ? meta.states : ["default"], st = states.includes(state) ? state : states[0];
    const pal = o.pal && Object.keys(o.pal).length ? o.pal : null, scale = o.scale && Math.abs(o.scale - 1) > 1e-3 ? BUCKET(o.scale) : 1;
    const key = [style, base, st, rotDrawn, scale, o.params ? hashStr(JSON.stringify(o.params)) : "", pal ? hashStr(JSON.stringify(pal)) : "", o.tint ? hashStr(JSON.stringify(o.tint)) : "", o.stretch ? (o.stretch.sx ?? 1) + "x" + (o.stretch.sy ?? 1) : "", o.paint ? hashStr(JSON.stringify(o.paint[rotDrawn] ?? o.paint.S ?? null)) : "", o.areas?.[rotDrawn] ? hashStr(JSON.stringify(o.areas[rotDrawn])) : ""].join("|");
    const hit = PAINTED.get(key); if (hit) return hit;
    const engine = engineOf(base), cap = (meta.spriteAsset && meta.caps) || (CAN[engine] ?? CAN.fixed), k = style === "2d" ? 0.6 : 1, approx = [];   // (creator C6: a published sprite says what it can do itself)
    let out = null, nn = 1;
    const modelScale = cap.scale === "model" ? scale : 1;
    if (cap.scale !== "model" && scale !== 1) nn = Math.max(1, Math.round(scale));
    const palUse = pal && (cap.pal === true || (cap.pal === "3d" && style === "3d"));
    // (the registry's own options, once the asset pipeline has them: Interior.get(style, name, state, rot, { scale, pal }))
    const v2 = (Iv._rotV ?? 1) >= 2 || (Iv.get?.length ?? 0) >= 5;
    if (v2 && (palUse || modelScale !== 1 || o.params)) { try { const s2 = Iv.get(style, base, st, rotDrawn, { params: o.params ?? undefined, scale: modelScale, pal: palUse ? pal : null }); if (s2?.c) out = Object.assign({}, s2); } catch { out = null; } }
    const L = !out ? looks(engine, style) : null;
    if (L && (palUse || modelScale !== 1)) {
      const look = Object.assign({}, L, { k: L.k * modelScale, pal: Object.assign({}, L.pal) });
      let fabric = null;
      if (palUse) for (const [rk, val] of Object.entries(pal)) { const Rmp = Array.isArray(val) ? val : V.TexMap?.isSpec(val) ? V.TexMap.ramp(val) : Art().rampFrom(val, { glow: /fire|flame|glow|ember/i.test(rk) }); if (rk === "fabric" && engine === "seat") fabric = Rmp; else look.pal[rk] = Rmp; }
      try { out = enginePaint(engine, style, base, st, rotDrawn, look, fabric); } catch (e) { console.warn("building look:", base, e); out = null; }
      if (out) { out = Object.assign({ solid: null }, meta, out); if (modelScale !== 1 && out.solid) out.solid = { x0: out.solid.x0 * modelScale, y0: out.solid.y0 * modelScale, x1: out.solid.x1 * modelScale, y1: out.solid.y1 * modelScale }; }
    } else if (!out && engine === "props" && palUse) {
      const IP = V.InteriorProps, keep = {};
      for (const [rk, val] of Object.entries(pal)) { keep[rk] = IP.M3[rk]; IP.M3[rk] = Array.isArray(val) ? val : V.TexMap?.isSpec(val) ? V.TexMap.ramp(val) : Art().rampFrom(val); }
      try { out = Object.assign({ solid: null }, meta, IP.paint3(base, st)); } finally { for (const rk of Object.keys(keep)) { if (keep[rk] === undefined) delete IP.M3[rk]; else IP.M3[rk] = keep[rk]; } }
    }
    if (!out) { const s = Iv.get(style, base, st, rotDrawn); if (!s?.c) return null; out = Object.assign({}, s); if (pal) approx.push("colours: no palette hook (tint instead)"); }
    let c = out.c, ax = out.ax, ay = out.ay, solid = out.solid;
    // whole steps (nearest neighbour): the scale of fixed pieces, then the stretch
    const sx = nn * (o.stretch?.sx ?? 1), sy = nn * (o.stretch?.sy ?? 1);
    if (sx !== 1 || sy !== 1) { const [d, g] = mk(c.width * sx, c.height * sy); g.drawImage(c, 0, 0, d.width, d.height); c = d; ax = Math.round(ax * sx); ay = Math.round(ay * sy); if (solid) solid = { x0: solid.x0 * sx, y0: solid.y0 * sy, x1: solid.x1 * sx, y1: solid.y1 * sy }; }
    // the tint (the fallback recolour: hue / saturation / lightness on the whole sprite; a GPU filter, no pixel reads)
    if (o.tint && (o.tint.hue || o.tint.sat != null || o.tint.light != null)) { const [d, g] = mk(c.width, c.height); g.filter = `hue-rotate(${o.tint.hue ?? 0}deg) saturate(${(o.tint.sat ?? 100) / 100}) brightness(${(o.tint.light ?? 100) / 100})`; g.drawImage(c, 0, 0); g.filter = "none"; c = d; approx.push("tint"); }
    // the areas drawn on this view (only onto the piece itself), then its paint layer
    const AR = o.areas?.[rotDrawn];
    if (AR?.length) { const kk = k * modelScale * nn, [d, g] = mk(c.width, c.height); g.drawImage(c, 0, 0); Art().drawShapes(g, style, AR, kk, -ax / kk, -ay / kk, { atop: true }); c = d; }
    const P = o.paint?.[rotDrawn];
    if (P) { const [d, g] = mk(c.width, c.height); g.drawImage(c, 0, 0); Art().drawPaint(g, P, ax, ay, k * modelScale * nn); c = d; }
    const res = Object.assign({}, out, { c, ax, ay, w: c.width, h: c.height, solid, rotDrawn, approx });
    PAINTED.set(key, res);
    return res;
  }

  // ---------------------------------------------------------------------------------------------- stairs drawn in the editor (P3)
  // Every stair object of the building is a record here (R.stairs; stairOf / stairList). The farmhouse's two keep their
  // hand-drawn art (the data names it: "sprites", the stairs / stairs_top and cellar_steps pieces) and their walking:
  // the hall stair (legacy "hall": a straight run, its numbers — steps, tread, rise, run, hole — read by village-house.js
  // STAIR) and the cellar steps (kind "cellarSteps", legacy "cellar": the hatch and the steps, read by village-cellar.js
  // GEO). Every other one: the generator's geometry (Village.BuildingArt.geometry: the editor's), its art on the lower
  // floor and the railing round the hole above, the steps' heights, the floor change at its arrival points (the owner:
  // going up you appear at the top of the stairs, coming down at the bottom), and the family's paths up and down it
  function stairsOf(doc, comp) {
    R.stairs = []; R.holes.clear(); R.nav.clear();
    const Iv = I();
    for (const s of doc.stairs ?? []) {
      if (s.sprites && !s.genArt) {
        const A = comp.byId.get(s.from), Bf = comp.byId.get(s.to);
        if (!A || !Bf || typeof A.id !== "number" || typeof Bf.id !== "number") { R.skipped.push("stairs " + s.id + " (a floor without a game slot)"); continue; }
        const cellar = s.kind === "cellarSteps" && s.hatch;
        if (!cellar && !(s.run && s.hole)) { R.skipped.push("stairs " + s.id + " (hand-drawn, but no run and hole)"); continue; }
        if (R.stairs.some((x) => x.legacy === (cellar ? "cellar" : "hall"))) { R.skipped.push("stairs " + s.id + " (a second " + (cellar ? "cellar steps" : "hall stair") + " with hand-drawn art)"); continue; }
        // (the cellar steps: their treads are on the cellar floor, the floor they go down to; lower / upper by height)
        R.stairs.push({ id: s.id, s, legacy: cellar ? "cellar" : "hall", lower: cellar ? Bf.id : A.id, upper: cellar ? A.id : Bf.id, users: s.users ?? null });
        continue;
      }
      let G; try { G = Art().geometry(s, doc); } catch (e) { console.warn("stairs " + s.id + ":", e); continue; }
      const lo = comp.byId.get(G.lower), up = comp.byId.get(G.upper);
      if (!lo || !up || typeof lo.id !== "number" || typeof up.id !== "number") { R.skipped.push("stairs " + s.id + " (a floor without a game slot)"); continue; }
      const ar0 = s.arrive ?? G.arrive, slot = (q) => (q ? Object.assign({}, q, { at: comp.byId.get(q.floor)?.id }) : null);
      const ar = { up: slot(ar0.up), down: slot(ar0.down) };
      const key = Art().spriteKey(s), vn = "bstair~" + key;
      if (Iv?.register && !Iv.sprites["3d"][vn]) for (const st of ["3d", "2d"]) Iv.register(st, vn, (x, sty) => Art().paintStair(sty ?? st, s, G), { mount: "floor", label: "Stairs (generated)", solid: null });
      lo.items.push({ id: "stair:" + s.id, n: vn, x: s.foot.x, y: s.foot.y, sortY: G.box.y0 + 2, tall: true, solid: false });
      if (G.hole) {
        const h = G.hole, off = G.dirOut ?? "N", vr = "brail~" + key + "~" + h.x0 + "," + h.y0;
        if (Iv?.register && !Iv.sprites["3d"][vr]) for (const st of ["3d", "2d"]) Iv.register(st, vr, (x, sty) => Art().paintRailing(sty ?? st, h, off, s), { mount: "floor", label: "Stairwell railing (generated)" });
        up.items.push({ id: "rail:" + s.id, n: vr, x: (h.x0 + h.x1) / 2, y: h.y1, solid: false });
        if (!R.holes.has(up.id)) R.holes.set(up.id, []); R.holes.get(up.id).push(h);
        // (the railing's sides block; the side you step off on is open)
        const rails = [], t = 1.2;
        if (off !== "N") rails.push([h.x0, h.y0 - t, h.x1, h.y0 + t]); if (off !== "S") rails.push([h.x0, h.y1 - t, h.x1, h.y1 + t]);
        if (off !== "W") rails.push([h.x0 - t, h.y0, h.x0 + t, h.y1]); if (off !== "E") rails.push([h.x1 - t, h.y0, h.x1 + t, h.y1]);
        if (!R.nav.has(up.id)) R.nav.set(up.id, []); R.nav.get(up.id).push(...rails);
      }
      const H = G.fit?.H ?? (Art().floorHeight(doc, s) ?? 70);
      const X = { id: s.id, s, G, lower: lo.id, upper: up.id, ar, top: G.treads[G.treads.length - 1]?.poly ?? null, H, off: G.off ?? { dx: 0, dy: 0 }, users: s.users ?? null };
      X.npc = npcPaths(X, s);
      R.stairs.push(X);
    }
  }
  // the family's way up and down a generated stair (house.stairHop): from its foot along the treads' middles to the top
  // tread, then the floor above at its arrival point; down: from the arrival point above into the hole, the top tread
  // below, down the treads to the foot. { up: path, down: path, dur } (path points { f, x, y, k }, k 0 … 1 along the climb)
  function npcPaths(X, s) {
    const T = X.G.treads ?? [], mid = (P) => { let x = 0, y = 0; for (const p of P) { x += p[0]; y += p[1]; } return { x: x / P.length, y: y / P.length }; };
    if (!T.length || !X.ar.up || !X.ar.down || X.ar.up.at == null || X.ar.down.at == null) return null;
    const foot = s.foot ?? mid(T[0].poly), pts = [foot, ...T.map((t) => mid(t.poly))], n = pts.length - 1, h = X.G.hole;
    const up = pts.map((p, i) => ({ f: X.lower, x: p.x, y: p.y, k: (i / n) * 0.86 }));
    up.push({ f: X.upper, x: X.ar.up.x, y: X.ar.up.y, k: 0.8605 }, { f: X.upper, x: X.ar.up.x, y: X.ar.up.y, k: 1 });
    const hx = h ? Math.max(h.x0 + 3, Math.min(h.x1 - 3, X.ar.up.x)) : X.ar.up.x, hy = h ? Math.max(h.y0 + 3, Math.min(h.y1 - 3, X.ar.up.y)) : X.ar.up.y;
    const down = [{ f: X.upper, x: X.ar.up.x, y: X.ar.up.y, k: 0 }, { f: X.upper, x: hx, y: hy, k: 0.12 }];
    pts.slice().reverse().forEach((p, i) => down.push({ f: X.lower, x: p.x, y: p.y, k: 0.1205 + (i / n) * (1 - 0.1205) }));
    return { up, down, dur: Math.max(1.6, 0.34 * T.length) };
  }
  // the height under someone on a floor (the treads they stand on)
  function stairZ(fl, x, y) {
    for (const X of R.stairs) {
      if (X.legacy || X.lower !== fl) continue;
      const T = X.G.treads; for (let i = T.length - 1; i >= 0; i--) if (pointIn(x, y, T[i].poly)) return T[i].z;
    }
    return 0;
  }
  // Pip onto the top tread → the arrival point upstairs; into the hole upstairs → the arrival point down (once he's
  // stepped clear of where he arrived, so an arrival on a tread doesn't send him straight back)
  let armed = true;
  function stairSwap(fl, q) {
    let hitAny = false, res = null;
    for (const X of R.stairs) {
      if (X.legacy || (X.users && !X.users.includes("pip"))) continue;
      const onTop = X.lower === fl && X.top && pointIn(q.x, q.y, X.top), h = X.G.hole, inHole = X.upper === fl && h && q.x > h.x0 && q.x < h.x1 && q.y > h.y0 + 2 && q.y < h.y1;
      if (!onTop && !inHole) continue;
      hitAny = true; if (!armed || res) continue;
      const a = onTop ? X.ar.up : X.ar.down; if (!a || a.at == null) continue;
      const OY = V.House?.OYS ?? [4000, 4400, 4800], dy = (OY[a.at] ?? 0) - (OY[fl] ?? 0);
      res = onTop ? { to: a.at, x: a.x, y: a.y, face: a.face, ox: X.off.dx, oy: dy + X.off.dy + X.H } : { to: a.at, x: a.x, y: a.y, face: a.face, ox: -X.off.dx, oy: dy - X.off.dy - X.H };
    }
    if (res) { armed = false; return res; }
    if (!hitAny) armed = true;
    return null;
  }
  function navRects(F, add) {
    for (const [x0, y0, x1, y1] of R.nav.get(F.id) ?? []) add("bRail" + x0 + "," + y0, x0, y0, x1, y1);
  }

  // ---------------------------------------------------------------------------------------------- the static layer (P4 / P12 in the game)
  const tileMat = (m) => typeof m === "string" && m.startsWith("tile:");
  function paintStatic(g, style, k, F, P, Q, X0, Y0) {
    const f = F._src ?? null, holes = R.holes.get(F.id), A = Art(); if (!A || (!f && !holes)) return;
    const W = F.W ?? f?.W ?? 320, D = F.D ?? f?.D ?? 200;
    const backW = f?.walls?.find((w) => w.role === "back"), face = backW?.faces?.s, bands = face?.bands ?? [];
    const floorBusy = f && (!tileMat(f.cells?.base?.mat) || f.cells?.layers?.length || f.shapes?.some((s) => !s.surface?.wall) || f.paint?.layers?.some((l) => l.w && !l.hidden) || f.cells?.void?.length);
    const wallBusy = f && (bands.some((b) => !tileMat(b.mat)) || face?.runs?.length || face?.shapes?.length || face?.paint?.layers?.length);
    if (floorBusy || holes) {
      g.save(); g.beginPath(); g.rect(P(0), Q(0), P(W) - P(0), Q(D) - Q(0)); g.clip();
      if (floorBusy) A.paintFloorSurface(g, style, f, k, X0, Y0, R.doc?.units);
      for (const h of holes ?? []) { g.fillStyle = "#140e1c"; g.fillRect(P(h.x0), Q(h.y0), P(h.x1) - P(h.x0), Q(h.y1) - Q(h.y0)); }
      g.restore();
    }
    if (wallBusy) { g.save(); g.beginPath(); g.rect(P(0), 0, P(W) - P(0), Q(0)); g.clip(); g.translate(P(0), 0); A.paintBands(g, style, face, f.wallZ ?? 64, 0, W, Q(0), k, 0); g.restore(); }
  }
  // custom materials (assets/materials: "mat:<slug>") for the painters
  function materials() { try { Art()?.setCustomMaterials?.([...(V.MaterialsCustom ?? []), ...(root.__TEST_MATERIALS ?? [])]); } catch (e) { console.warn("building materials:", e); } }

  // ---------------------------------------------------------------------------------------------- lights (P8 in the game)
  // a lamp the editor made ("b:<id>"): lit by its rule (PLAN §8.3); Pip's own choice (house.lightOver) wins a while, as
  // with every lamp
  function lampOn(key, house, game) {
    const d = R.lamps.get(key); if (!d) return false;
    const vil = game.vil, st = vil.clock?.st, dark = st?.dark ?? 0, stormy = (vil.weather?.st?.rain ?? 0) > 0.5 || Boolean(st?.storm?.gloom > 0.3), awake = !vil.house?.night && !vil.flags?.bed;
    const rule = String(d.rule ?? "manual");
    if (rule === "always") return true;
    if (rule === "manual") return !/^(out|unlit|cold|off|snuffed)$/.test(d.start ?? "");
    if (rule === "dusk") return awake && dark > 0.3;
    if (rule === "storm") return awake && (dark > 0.3 || stormy);
    if (rule === "occupied") { if (!house.inside || house.floor !== d.floor || dark <= 0.3) return false; const q = house.pipIn(); return house.roomAt(d.floor, q.x, q.y)?.id === house.roomAt(d.floor, d.x ?? q.x, d.y ?? q.y)?.id; }
    if (rule.startsWith("game:")) return Boolean(house.lampOn?.(rule.slice(5)));
    return false;   // (npc:<who>: with the routines, P8.2 / P10)
  }
  const lampFix = (key) => (R.fix.has(key) ? R.fix.get(key) : null);
  // a light's brightness this frame: today's flicker (two sines on the clock, quantised to quarter steps so the pool cache
  // reuses its sprites) with the lamp's own amount and speed
  function flick(d, t, small) {
    const k0 = d?.intensity ?? (small ? 0.7 : 0.85), a = clamp(d?.flicker?.amount ?? 0.14, 0, 0.9), sp = d?.flicker?.speed ?? 1;
    return k0 * (1 - a + a * Math.round((Math.sin(t * 11 * sp) * Math.sin(t * 6.3 * sp) + 1) * 1.5) / 3);
  }
  // the ambient for the room Pip's in (a room's own day / night tints, else the floor's), or null: today's
  function ambientOf(house) {
    const F = house.FLOORS?.[house.floor], f = F?._src; if (!f) return null;
    const q = house.pipIn(), r = (f.rooms ?? []).find((rm) => (rm.area?.rects ?? []).some((z) => q.x >= z[0] && q.x < z[2] && q.y >= z[1] && q.y < z[3]) || (rm.area?.poly?.length && pointIn(q.x, q.y, rm.area.poly)));
    const fa = f.lights?.ambient, day = r?.ambient?.day ?? fa?.day, night = r?.ambient?.night ?? fa?.night;
    return day || night ? { day, night } : null;
  }

  // ---------------------------------------------------------------------------------------------- using things (P10 / P11 in the game)
  const flags = () => ls.get("pip-building-flags", {}) ?? {};
  const setFlag = (k) => { if (!k) return; const f = flags(); if (f[k]) return; f[k] = Date.now(); ls.set("pip-building-flags", f); };
  const unlocked = () => ls.get("pip-building-unlocked", {}) ?? {};
  const isLocked = (L) => Boolean(L?.locked) && !unlocked()[L.id ?? "?"] && !(L.story?.flag && flags()[L.story.flag]);
  const unlock = (L) => { const u = unlocked(); u[L.id ?? "?"] = Date.now(); ls.set("pip-building-unlocked", u); };
  const pickable = (L) => Boolean(L?.pick && L.pick !== "unpickable" && L.pick.difficulty);
  const keyIn = (L, game) => { const want = [...(L?.key?.items ?? []), ...(L?.story?.item ? [L.story.item] : [])]; return (game.inv?.slots ?? []).find((s) => s && want.includes(s.kind))?.kind ?? null; };
  const docOf = (id) => (root.__TEST_DOCS ?? {})[id] ?? V.DocsData?.[id] ?? null;
  const parse = (use) => /^b:(\w+):(.*)$/.exec(use ?? "") ?? [];
  function label(it, house, game) {
    if (it.use === "clock" && it.still) return "Look at the clock";
    const [, kind, ref] = parse(it.use), custom = R.labels.get(it.use);
    switch (kind) {
      case "box": { const C = R.containers[ref]; if (!C) return null; const L = C.lock, t = C.def.name; if (L && isLocked(L)) return V.Contents?.label?.("box", ref, it, house, game) ?? (keyIn(L, game) ? "Unlock " + t : pickable(L) ? "Pick the lock (" + t + ")" : t + ": locked"); return custom && !/^open$/i.test(custom) ? custom : "Open " + t; }
      case "item": case "door": return V.Contents?.label?.(kind, ref, it, house, game) ?? null;   // (P11: a placed item, a locked door)
      case "shelf": { const S = R.shelves.get(ref); return S ? custom ?? (S.docs.length > 1 ? "Read a book" : "Read") : null; }
      case "doc": { const d = docOf(ref); return d ? custom ?? (d.kind === "letter" || d.kind === "note" ? "Read the " + d.kind : "Read “" + (d.title ?? "the book") + "”") : null; }
      case "lore": return custom ?? "Look";
      case "toggle": return custom ?? "Use it";
      case "fx": { const c = LIVE.fx.get(ref); return c ? custom ?? fxLabel(c) : null; }
    }
    return null;
  }
  function use(it, house, game) {
    const pc = game.pc, say = (t, m = "neutral") => pc.say?.(t, m), at = { x: pc.x, y: pc.y }, sfx = (n, k = 0.5) => game.audio?.sfx?.(n, { ...at, k });
    if (it.use === "clock" && it.still) { say(pick(["The clock's stopped.", "Tick… no tock. It's stopped!", "Stopped. Somebody should wind it."])); return true; }
    const [, kind, ref] = parse(it.use);
    switch (kind) {
      case "box": {
        const C = R.containers[ref]; if (!C) return false;
        const L = C.lock;
        const openBox = () => { V.Contents?.beforeOpen?.(ref, game); if (game.storage?.open) { sfx("latch", 0.5); game.storage.open(ref); } else say("It won't open. (Coming soon!)"); };
        // (P11.6: the key, the lockpicking minigame or the quick try, the picks: shared/village-contents.js; it opens the box once it's unlocked)
        if (V.Contents?.use) { if (V.Contents.use("box", ref, it, house, game, openBox)) return true; openBox(); return true; }
        if (L && isLocked(L)) {
          const k = keyIn(L, game);
          if (k) { unlock(L); sfx("latch", 0.6); say(pick(["Unlocked!", "Click! The key fits!"]), "happy"); }
          else if (pickable(L)) {
            const d = clamp(+L.pick.difficulty || 3, 1, 10), skill = ls.get("pip-lockpicking", 0) ?? 0, p = clamp(0.92 - d * 0.09 + skill * 0.03, 0.05, 0.95);
            const roll = typeof R.roll === "function" ? R.roll() : Math.random();
            if (roll < p) { unlock(L); ls.set("pip-lockpicking", skill + 1); sfx("latch", 0.6); say(pick(["Click! Got it!", "Jiggle, jiggle… click! I'm a master burglar.", "Got it open!"]), "happy"); }
            else { sfx("creak", 0.4); say(L.fail?.line || pick(["Locked tight.", "Hmm… it won't budge.", "Almost had it!"])); return true; }
          } else { sfx("creak", 0.4); say(L.fail?.line || "Locked tight."); return true; }
        }
        if (game.storage?.open) { sfx("latch", 0.5); game.storage.open(ref); } else say("It won't open. (Coming soon!)");
        return true;
      }
      case "doc": { const d = docOf(ref); if (!d) { say("Hmm, the pages are blank."); return true; } openDoc(ref); sfx("cloth", 0.5); return true; }
      case "item": case "door": return V.Contents?.use?.(kind, ref, it, house, game) ?? false;   // (P11: take it; try the lock)
      case "shelf": { const S = R.shelves.get(ref); if (!S) return false; openShelf(S); sfx("cloth", 0.5); return true; }
      case "lore": { const Lr = R.lore.get(ref); if (!Lr) return false; const line = Lr.order === "in order" ? Lr.lines[Lr.i++ % Lr.lines.length] : pick(Lr.lines); say(line, "happy"); return true; }
      case "toggle": {
        const T = R.toggles.get(ref); if (!T) return false; const it2 = T.it, base = it2.n, sts = T.states ?? I()?.sprites?.["3d"]?.[base]?.meta?.states ?? [];
        if (sts.length > 1) { const cur = typeof it2.st === "string" ? it2.st : sts[0]; it2.st = sts[(sts.indexOf(cur) + 1) % sts.length]; sfx("latch", 0.4); }
        return true;
      }
      case "fx": { const c = LIVE.fx.get(ref); return c ? fxUse(c) : false; }
    }
    return false;
  }

  // ---------------------------------------------------------------------------------------------- the reader (P11.4: books, letters, notes, maps)
  // One DOM overlay, reused; the same in both styles. Books open as a two-page spread (← / → or A / D, the controller's
  // LB / RB or the d-pad, or click a page's edge; a short turn); letters and notes as one sheet; maps on parchment in the
  // treasure map's look (the drawing, the markers, a compass rose). A shelf of books (P11.5) opens on its spines first:
  // ← → (LB / RB) choose, E / Enter / Space (Ⓐ) or a click opens one. Esc, E or B (Ⓑ) close it, and never anything else
  // (the owner: closing a box never closes the game). Reading sets the document's flags; a document's `say` lines are
  // Pip's as it opens; {weather}, {season} and {date} in a text are filled in from the game.
  let RD = null;
  const PAPER = { cream: "#f6ead0", white: "#fbf8f0", aged: "#e8d6a8", parchment: "#e2cc9a" };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function tok(s) {
    if (!/\{(weather|season|date)\}/.test(String(s ?? ""))) return s;
    const vil = R.game?.vil, ms = vil?.clock?.now?.() ?? Date.now(), mo = new Date(ms).getMonth();
    const w = vil?.weather?.st?.label ?? "who knows!", season = V.Calendar?.seasonAt?.(ms) ?? (mo <= 1 || mo === 11 ? "winter" : mo <= 4 ? "spring" : mo <= 7 ? "summer" : "autumn");   // (C66: the calendar's)
    return String(s).replace(/\{weather\}/g, w).replace(/\{season\}/g, season).replace(/\{date\}/g, new Date(ms).toLocaleDateString([], { month: "long", day: "numeric" }));
  }
  const fmt = (s) => esc(tok(s)).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>");
  const isBook = (d) => d.kind === "book" || d.kind === "recipe" || d.kind === "music";
  const DL = () => root.Village?.DocLayout ?? null;
  // (the pages as shown: Village.DocLayout lays a document out the same as the Docs room's preview; the written pages
  // without it)
  const pagesOf = (d) => { if (RD && RD.layFor === d) return RD.lay; let p = null; try { p = DL()?.layout?.(d)?.pages ?? null; } catch (e) { console.warn("reader: layout", e); } p = p?.length ? p : d.pages?.length ? d.pages : [{ blocks: [] }]; if (RD) { RD.layFor = d; RD.lay = p; } return p; };
  function readerEl() {
    if (RD || !root.document) return RD;
    const host = R.game?.overlay ?? document.body, e = document.createElement("div");
    e.className = "vb-reader"; e.hidden = true;   // (shown: style.display, so the page's CSS can't hide or show it by mistake)
    e.style.cssText = "position:absolute;inset:0;z-index:9;display:none;align-items:center;justify-content:center;background:rgba(12,10,20,.55);pointer-events:auto";
    e.innerHTML = `<div class="vb-book" style="position:relative;display:flex;gap:0;max-width:min(680px,94%);width:100%;filter:drop-shadow(0 8px 24px rgba(0,0,0,.5))"></div><button type="button" class="vb-x" aria-label="Close" style="position:absolute;top:10px;right:14px;font:20px/1 system-ui;background:#2a1c24;color:#f6ead0;border:2px solid #8a6a44;border-radius:6px;padding:2px 9px;cursor:pointer">✕</button><div class="vb-hint" style="position:absolute;bottom:10px;left:0;right:0;text-align:center;font:12px system-ui;color:#efe6d4;opacity:.8"></div>`;
    host.appendChild(e);
    e.querySelector(".vb-x").addEventListener("click", (ev) => { ev.stopPropagation(); closeDoc(); });
    e.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); if (ev.target === e) closeDoc(); });
    // (every key goes to the reader while it's open, the keys' releases too: the one that closed it never reaches the game)
    addEventListener("keydown", (ev) => {
      if (!RD || RD.el.hidden) return;
      const k = ev.key;
      if (RD.shelf && !RD.doc) {
        if (k === "Escape" || k === "b" || k === "B") { RD.up = ev.code; closeDoc(); }
        else if ((k === "e" || k === "E" || k === "Enter" || k === " ") && !ev.repeat) { RD.up = ev.code; pickShelf(RD.sel); }
        else if (k === "ArrowRight" || k === "d" || k === "D") selShelf(1);
        else if (k === "ArrowLeft" || k === "a" || k === "A") selShelf(-1);
      } else if (k === "Escape" || k === "e" || k === "E" || k === "b" || k === "B") { if (!(ev.repeat && RD.up === ev.code)) { RD.up = ev.code; closeDoc(); } }
      else if (k === "ArrowRight" || k === "d" || k === "D") flip(1);
      else if (k === "ArrowLeft" || k === "a" || k === "A") flip(-1);
      ev.preventDefault(); ev.stopImmediatePropagation();
    }, true);
    addEventListener("keyup", (ev) => {
      if (!RD || (RD.el.hidden && RD.up !== ev.code)) return;
      if (RD.up === ev.code) RD.up = null;
      ev.preventDefault(); ev.stopImmediatePropagation();
    }, true);
    RD = { el: e, book: e.querySelector(".vb-book"), hint: e.querySelector(".vb-hint"), doc: null, at: 0, shelf: null, sel: 0, pad: {}, armed: false, raf: 0, drag: null, dragged: false };
    dragFlip(RD.book);
    return RD;
  }
  // the controller while it's open (polled; a button held when it opened does nothing until it's let go): LB / RB and the
  // d-pad turn the page (choose a book on a shelf), Ⓐ opens a book off the shelf, Ⓑ closes
  function padLoop() {
    if (!RD || RD.el.hidden) { RD && (RD.raf = 0); return; }
    let gp = null; try { gp = [...(navigator.getGamepads?.() ?? [])].find(Boolean) ?? null; } catch { gp = null; }
    if (gp) {
      const b = (i) => Boolean(gp.buttons?.[i]?.pressed);
      if (!RD.armed) { if (![0, 1, 4, 5, 14, 15].some(b)) RD.armed = true; }
      else for (const i of [0, 1, 4, 5, 14, 15]) {
        const on = b(i);
        if (on && !RD.pad[i]) {
          const dir = i === 4 || i === 14 ? -1 : i === 5 || i === 15 ? 1 : 0;
          if (i === 1) { closeDoc(); try { R.game?.input?.clear?.(); } catch { /* */ } }
          else if (RD.shelf && !RD.doc) { if (dir) selShelf(dir); else if (i === 0) pickShelf(RD.sel); }
          else if (dir) flip(dir);
        }
        RD.pad[i] = on;
      }
    }
    RD.raf = requestAnimationFrame(padLoop);
  }
  // (P11.3) drag a page sideways to turn it: it leans with the pointer, and past 40 px it turns (drag left for the next
  // page, right for the one before); a short drag springs back and is still a click
  function dragFlip(el) {
    el.style.touchAction = "pan-y";
    el.addEventListener("pointerdown", (ev) => { if (!RD?.doc || RD.doc.kind === "map" || ev.button > 0) return; RD.drag = { x: ev.clientX, id: ev.pointerId }; RD.dragged = false; });
    el.addEventListener("pointermove", (ev) => {
      const g = RD?.drag; if (!g || g.id !== ev.pointerId) return; const dx = ev.clientX - g.x;
      if (Math.abs(dx) > 6) { try { el.setPointerCapture(ev.pointerId); } catch { /* */ } }
      el.querySelectorAll(".vb-page").forEach((p) => { p.style.transition = "none"; p.style.transform = `perspective(900px) rotateY(${Math.max(-18, Math.min(18, dx / 8))}deg)`; });
    });
    const end = (ev) => {
      const g = RD?.drag; if (!g || g.id !== ev.pointerId) return; RD.drag = null; const dx = ev.clientX - g.x;
      el.querySelectorAll(".vb-page").forEach((p) => { p.style.transition = ""; p.style.transform = ""; });
      if (Math.abs(dx) > 6) { RD.dragged = true; setTimeout(() => { if (RD) RD.dragged = false; }, 0); }   // (a drag is never also a click)
      if (Math.abs(dx) >= 40 && ev.type === "pointerup") flip(dx < 0 ? 1 : -1);
    };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
  }
  function showReader() { RD.el.hidden = false; RD.el.style.display = "flex"; RD.pad = {}; RD.armed = false; if (!RD.raf && root.requestAnimationFrame) RD.raf = requestAnimationFrame(padLoop); }
  function pageHTML(d, p, n) {
    const look = d.look ?? {}, paper = PAPER[look.paper ?? "cream"] ?? PAPER.cream, ink = look.ink ?? "#2a1c24";
    const blocks = (p?.blocks ?? []).map((b) => b.t === "h1" ? `<h3 style="margin:0 0 8px;font-size:19px">${fmt(b.text)}</h3>` : b.t === "h2" ? `<h4 style="margin:0 0 6px;font-size:16px">${fmt(b.text)}</h4>` : b.t === "center" ? `<p style="text-align:center;margin:0 0 8px">${fmt(b.text)}</p>` : b.t === "img" ? `<div class="vb-img" style="text-align:center;margin:4px 0 8px"></div>` : b.t === "break" ? "" : `<p style="margin:0 0 8px;text-indent:${b.cont ? 0 : "1em"}">${fmt(b.text)}</p>`).join("");
    const box = DL()?.style?.(d.kind) ?? "min-height:340px;font:15px/1.5 Georgia,serif;padding:22px 24px 30px;position:relative;border:2px solid #8a6a44";
    return `<div class="vb-page" style="flex:0 1 auto;max-width:100%;${box};background:${paper};color:${ink};filter:sepia(${(look.age ?? 0.3) * 0.5});transition:transform .35s ease, opacity .35s ease">${blocks}<small style="position:absolute;bottom:8px;left:0;right:0;text-align:center;opacity:.6">${n ?? ""}</small></div>`;
  }
  // a map document: parchment (rolled ends tied with the purple string), its drawing ×2, the markers, a compass rose
  function mapCanvas(d) {
    const M = d.map ?? {}, W = M.paint?.w ?? 320, H = M.paint?.h ?? 220, k = 2, c = document.createElement("canvas"); c.width = W * k + 28; c.height = H * k + 20;
    const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
    const P = { p: "#e9d6a4", P: "#f4e6c0", d: "#c8b07a", D: "#a08050", ink: d.look?.ink ?? "#3a2a1e", q: "#7a3ab8" };
    const X0 = 14, Y0 = 10;
    g.fillStyle = P.p; g.fillRect(X0, Y0, W * k, H * k);
    // (foxing and a worn edge)
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.5 ? "rgba(160,128,80,.10)" : "rgba(255,255,240,.12)"; const w = 6 + r() * 30; g.fillRect(X0 + r() * (W * k - w), Y0 + r() * (H * k - 8), w, 4 + r() * 10); }
    g.fillStyle = P.d; g.fillRect(X0, Y0, W * k, 3); g.fillRect(X0, Y0 + H * k - 3, W * k, 3);
    // (the rolled ends)
    for (const x of [0, W * k + 14]) { g.fillStyle = P.D; g.fillRect(x, Y0 - 6, 14, H * k + 12); g.fillStyle = P.P; g.fillRect(x + 3, Y0 - 6, 4, H * k + 12); g.fillStyle = P.q; g.fillRect(x, Y0 + H * k / 2 - 3, 14, 6); }
    if (M.paint?.w && Art()?.drawPaint) Art().drawPaint(g, M.paint, X0, Y0, k);
    for (const m of M.markers ?? []) {
      const x = X0 + m.x * k, y = Y0 + m.y * k; g.strokeStyle = m.color ?? "#8a2a2a"; g.lineWidth = 3;
      if ((m.icon ?? "X") === "X") { g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke(); }
      else { g.fillStyle = m.color ?? "#8a2a2a"; g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
      if (m.label) { g.fillStyle = P.ink; g.font = "italic 15px Georgia,serif"; g.fillText(m.label, x + 9, y + 5); }
    }
    if (M.compass !== false) {
      const cx = X0 + W * k - 34, cy = Y0 + H * k - 36; g.fillStyle = P.ink; g.strokeStyle = P.ink; g.lineWidth = 1.5;
      g.beginPath(); g.arc(cx, cy, 16, 0, Math.PI * 2); g.stroke();
      for (const [a, L] of [[0, 20], [Math.PI / 2, 12], [Math.PI, 12], [-Math.PI / 2, 12]]) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * L, cy - Math.cos(a) * L); g.stroke(); }
      g.font = "bold 12px Georgia,serif"; g.fillText("N", cx - 4, cy - 22);
    }
    if (d.title && M.titled !== false) { g.fillStyle = P.ink; g.font = "italic bold 18px Georgia,serif"; g.fillText(tok(d.title), X0 + 14, Y0 + 26); }
    c.style.cssText = "position:static;display:block;width:auto;max-width:100%;height:auto;max-height:78vh;image-rendering:pixelated";
    return c;
  }
  function renderDoc() {
    const d = RD.doc;
    if (d.kind === "map") {
      RD.book.style.maxWidth = "min(720px,96%)"; RD.book.style.justifyContent = "center"; RD.book.innerHTML = "";
      const wrap = document.createElement("div"); wrap.className = "vb-map"; wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:4px;animation:vbunroll .32s cubic-bezier(.2,.9,.3,1.2)";
      const mc = mapCanvas(d); wrap.appendChild(mc);
      // (fitted to the game's window, whole pixels where it can)
      { const aw = Math.max(160, (RD.el.clientWidth || 900) - 40), ah = Math.max(120, (RD.el.clientHeight || 600) - 100), k = Math.min(1, aw / mc.width, ah / mc.height); mc.style.width = Math.floor(mc.width * k) + "px"; mc.style.height = Math.floor(mc.height * k) + "px"; }
      const cap = (d.pages ?? []).flatMap((p) => p.blocks ?? []).map((b) => b.text).filter(Boolean).join(" ");
      if (cap) { const p = document.createElement("p"); p.style.cssText = "margin:0;font:600 13px Georgia,serif;color:#f1ead9;text-shadow:1px 1px 0 #000;max-width:640px;text-align:center"; p.innerHTML = fmt(cap); wrap.appendChild(p); }
      RD.book.appendChild(wrap);
      if (!document.getElementById("vb-css")) { const s = document.createElement("style"); s.id = "vb-css"; s.textContent = "@keyframes vbunroll{from{transform:scaleY(.08) translateY(30px);opacity:.3}}@media (prefers-reduced-motion:reduce){.vb-map{animation:none!important}}"; document.head.appendChild(s); }
      RD.hint.textContent = `${tok(d.title ?? "A map")}  ·  Esc / E / Ⓑ closes`;
      setFlag(d.flags?.onFinish);
      return;
    }
    RD.book.style.justifyContent = "";
    const pages = pagesOf(d), book = isBook(d);
    const a = RD.at, show = book ? [pages[a], pages[a + 1]] : [pages[a]];
    RD.book.style.maxWidth = book ? "min(680px,94%)" : "min(420px,92%)"; RD.book.style.justifyContent = "center";
    RD.book.innerHTML = show.map((p, i) => (p ? pageHTML(d, p, a + i + 1) : `<div class="vb-page" style="flex:1;background:${PAPER[d.look?.paper ?? "cream"]};border:2px solid #8a6a44;opacity:.85"></div>`)).join("");
    // (pictures drawn on a page: its paint layer, ×2, crisp)
    const imgs = [...RD.book.querySelectorAll(".vb-img")], src = show.flatMap((p) => (p?.blocks ?? []).filter((b) => b.t === "img"));
    imgs.forEach((el, i) => { const P = src[i]?.paint; if (!P?.w || !Art()) return; const c = document.createElement("canvas"); c.width = P.w * 2; c.height = P.h * 2; const g = c.getContext("2d"); Art().drawPaint(g, P, 0, 0, 2); c.style.cssText = `position:static;display:inline-block;width:${c.width}px;height:${c.height}px;max-width:100%;image-rendering:pixelated`; el.appendChild(c); });
    RD.book.querySelectorAll(".vb-page").forEach((el, i) => el.addEventListener("click", (ev) => { ev.stopPropagation(); if (RD.dragged) { RD.dragged = false; return; } flip(i === 0 && book ? -1 : 1); }));
    const step = book ? 2 : 1, last = pages.length - 1;
    RD.hint.textContent = `${tok(d.title ?? "")}${pages.length > step ? `  ·  ${a + 1}${book && a + 1 <= last ? "–" + Math.min(last + 1, a + 2) : ""} / ${pages.length}  ·  ← → / LB RB or drag to turn the page` : ""}  ·  Esc / E / Ⓑ closes`;
    if (a + step > last) setFlag(d.flags?.onFinish);
  }
  function flip(dir) {
    if (!RD?.doc || RD.doc.kind === "map") return; const d = RD.doc, pages = pagesOf(d), step = isBook(d) ? 2 : 1;
    const to = RD.at + dir * step; if (to < 0 || to > pages.length - 1) return;
    RD.book.querySelectorAll(".vb-page").forEach((el) => { el.style.opacity = "0.2"; el.style.transform = `perspective(900px) rotateY(${dir > 0 ? -12 : 12}deg)`; });
    R.game?.audio?.sfx?.("cloth", { x: R.game.pc.x, y: R.game.pc.y, k: 0.3 });
    clearTimeout(RD.tm); RD.tm = setTimeout(() => { RD.at = to; renderDoc(); }, 180);
  }
  // a shelf of books: the spines, pick one
  function renderShelf() {
    const S = RD.shelf, docs = S.docs.map((id) => [id, docOf(id)]).filter(([, d]) => d);
    RD.book.style.maxWidth = "min(640px,94%)"; RD.book.style.justifyContent = "center";
    const spines = docs.map(([id, d], i) => {
      const col = d.look?.color ?? "#6a3020", on = i === RD.sel, h = d.look?.size === "pocket" ? 150 : d.look?.size === "folio" || d.look?.size === "bible" ? 200 : 176;
      return `<button type="button" class="vb-spine" data-i="${i}" aria-label="${esc(d.title ?? id)}" style="width:44px;height:${h}px;margin:0 3px;align-self:flex-end;background:${col};border:2px solid ${on ? "#ffe08a" : "#2a1c24"};border-radius:3px 3px 1px 1px;box-shadow:inset 4px 0 0 rgba(255,255,255,.14),inset -5px 0 0 rgba(0,0,0,.25)${on ? ",0 0 0 3px #ffe08a88" : ""};transform:translateY(${on ? -10 : 0}px);transition:transform .15s;cursor:pointer;padding:6px 0;color:#f2e2c0;font:bold 12px Georgia,serif;writing-mode:vertical-rl;text-orientation:mixed;overflow:hidden;white-space:nowrap">${esc(d.title ?? id)}</button>`;
    }).join("");
    RD.book.innerHTML = `<div class="vb-shelf" style="display:flex;flex-direction:column;align-items:center;width:100%"><div style="display:flex;align-items:flex-end;justify-content:center;min-height:210px;padding:10px 16px 0;background:#5a3a24;border:3px solid #2a1a10;border-bottom:10px solid #3a2414;border-radius:6px 6px 2px 2px;width:100%;box-sizing:border-box">${spines}</div><p style="margin:10px 0 0;font:600 15px Georgia,serif;color:#f6ead0;text-shadow:1px 1px 0 #000">${esc(docs[RD.sel]?.[1]?.title ?? "")}</p></div>`;
    RD.book.querySelectorAll(".vb-spine").forEach((b) => b.addEventListener("click", (ev) => { ev.stopPropagation(); pickShelf(+b.dataset.i); }));
    RD.hint.textContent = `${S.title ?? "The bookshelf"}  ·  ← → / LB RB choose  ·  E / Enter / Ⓐ read  ·  Esc / Ⓑ closes`;
  }
  function selShelf(dir) { const n = RD.shelf.docs.length; RD.sel = (RD.sel + dir + n) % n; R.game?.audio?.sfx?.("tap", { k: 0.3 }); renderShelf(); }
  function pickShelf(i) { const id = RD.shelf?.docs?.[i]; if (!id) return; RD.sel = i; openDoc(id, true); }
  function openShelf(S) {
    if (!readerEl()) return false;
    RD.shelf = S; RD.doc = null; RD.sel = Math.min(RD.sel ?? 0, S.docs.length - 1); if (RD.shelfOf !== S) { RD.sel = 0; RD.shelfOf = S; }
    showReader(); renderShelf();
    if (R.house) R.house.reading = "shelf";
    return true;
  }
  function openDoc(id, fromShelf = false) {
    const d = docOf(id); if (!d || !readerEl()) return false;
    if (!fromShelf) RD.shelf = null;
    RD.doc = d; RD.at = 0; showReader(); renderDoc();
    if (R.house) R.house.reading = id;
    setFlag(d.flags?.onOpen);
    if (d.say?.length && R.game?.pc?.say) R.game.pc.say(tok(pick(d.say)), "happy");
    return true;
  }
  function closeDoc() { if (!RD) return; RD.el.hidden = true; RD.el.style.display = "none"; RD.doc = null; RD.shelf = null; if (R.house) R.house.reading = null; try { R.game?.input?.clear?.(); } catch { /* */ } }

  // ============================================================================================== P8 / P10: the house alive
  // What the asset libraries' light, fire and clock data do in the game (tools/map-editor/PLAN.md §8, §9.2, §9.3; CATALOGUE
  // C.1–C.5). All of it rides on install(): the house's own tick, ctx and lights are wrapped, nothing is per frame that
  // needn't be, every cache is a bounded LRU listed in Pip.Caches.stats().
  //   lights   a placed asset's light from its registry meta (meta.light, PLAN §8.1), per state (lit / low / gutter /
  //            smoking…: meta.light.state), emits off when out; inner / curve / halo / shadows passed to the lighting;
  //            "npc:<who>" lamps lit and put out by that person on their rounds; lights clipped to their room
  //            (shadows: true, or the building's lights.shadows / localStorage "pip-light-clip"), spilling a little through
  //            the room's openings
  //   fire     Village.Fire: the C.1 state machine for every hearth and stove (the farmhouse's fireplace and cookstove,
  //            and any library hearth: meta.fire / meta.chimney), with fuel, the log basket, Pip's and the family's actions,
  //            Mom's tending (her "poke" chore), banking at bedtime, embers by morning; it drives the art state, the light
  //            per state, the crackle bed (vil.house.hearth), the chimney / stovepipe smoke outside (vil.fireOut), sparks
  //   clocks   hands drawn from the game time over any clock with meta.clockFace (12 × 60 cached hand sprites), the
  //            pendulum frames while running, stopped / broken, the cuckoo out on the hour, the chime (the house's own)
  //   little   a candle snuffed: its smoke wisp (the art's one-shot "snuffed" frames, or a few wisp particles), then out;
  //            kettles and teapots steam when hot (on a lit stove, or put on / brewed); the music box plays while it's
  //            open; the phonograph plays a tune while it's playing — all only through E and the states
  const LIVE = { game: null, house: null, fires: new Map(), clocks: [], fx: new Map(), snuff: new Map(), lampWas: new Map(), lampItems: [], clip: null, saidLamps: null, acc: 0, simAcc: 0 };
  const LRUc = (name, max) => (root.Pip?.LRU ? new root.Pip.LRU(name, max) : Object.assign(new Map(), { max }));
  const MASKS = LRUc("lights.masks", 32), HANDS = LRUc("clock.hands", 240);
  const mkC = (w, h) => { const c = root.document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const metaOf = (n) => I()?.sprites?.["3d"]?.[n]?.meta ?? null;
  // a model point (x across, y toward the front, z up; model px) → world px from the piece's anchor, for its rotation
  const turnPt = (rot, x, y) => (rot === "E" ? [y, -x] : rot === "W" ? [-y, x] : rot === "N" ? [-x, -y] : DIAG.has(rot) ? [0, 0] : [x, y]);

  // ---------------------------------------------------------------------------------------------- lights per state, rules
  const litKind = (s) => (s && !/^(out|unlit|cold|off|snuffed\d*|closed)$/.test(s) ? String(s).replace(/\d+$/, "") : null);
  // a lamp's look in its state (meta.light.state: { lit, low, gutter, smoking… }): the definition with that state's fields
  function lookOf(d, on = true) {
    if (!d) return d;
    const st = on ? litKind(d.start) ?? "lit" : "out", o = d.state?.[st];
    return o ? Object.assign({}, d, o) : d;
  }
  // the art state of a lamp the data set up: a lit lamp in its own lit state (low, gutter…), a candle just blown out in its
  // one-shot "snuffed" frames (then "out"); null: the house's own lit / out
  function lampState(it, house, game) {
    const key = it.lamp; if (!key) return null;
    const on = house.lampOn(key), d = R.lamps.get(key), m = metaOf(it.n);
    if (on) { const k = litKind(d?.start); return k && k !== "lit" && m?.states?.includes(k) ? k : null; }
    const sn = LIVE.snuff.get(key), A = m?.anim?.snuffed;
    if (sn != null && A?.frames?.length) { const i = Math.floor((game.t - sn) * (A.fps ?? 4)); if (i >= 0 && i < A.frames.length) return A.frames[i]; }
    return null;
  }
  // "npc:<who>" lamps (PLAN §8.3): lit by that person on their rounds — Mom lights the lamps at dusk (and in a storm) one by
  // one while she's in the house, and blows them out one by one at bedtime; still out when it's dark, GrandPip sees to them
  // after a while. null: not an npc lamp (the house's own rules). Pip's own choice (house.lightOver) is checked first.
  const NPCL = new Map();
  const npcLamp = (key) => { const s = NPCL.get(key); return s ? s.on : null; };
  function lampsWanted(vil) {
    const st = vil.clock?.st, dark = st?.dark ?? 0, stormy = (vil.weather?.st?.rain ?? 0) > 0.5 || Boolean(st?.storm?.gloom > 0.3);
    return !vil.house?.night && !vil.flags?.bed && (dark > 0.3 || stormy);
  }
  function tickNpcLamps(dt) {
    const game = LIVE.game, house = LIVE.house, vil = game.vil, want = lampsWanted(vil);
    let i = 0;
    for (const [key, s] of NPCL) {
      if (s.on === want) { s.due = null; continue; }
      const p = vil.npcs?.[s.who], awake = !/asleep|bed/.test(String(vil.house?.inside?.[s.who] ?? "")), home = Boolean(p?.inside) && awake;
      // (lighting up: one after another while she's home, else someone else after a minute; out at bedtime: one by one)
      const gap = want ? (home ? 1.6 + i * rnd(1.8, 2.8) : 60 + i * 2.5) : 0.8 + i * rnd(1.4, 2.2);
      if (s.due == null || (want && home && s.due - game.t > gap + 1)) s.due = game.t + gap;
      i++;
      if (game.t < s.due) continue;
      s.on = want; s.due = null;
      // (heard where it happens: the match and the little whoosh, or a soft breath; Mom says something once an evening)
      const at = house.FLOORS[s.f]?.lightsAt?.[key], o = house.origin(s.f);
      if (at && house.inside && house.floor === s.f) {
        const q = house.pipIn(), d = Math.hypot(q.x - at.x, q.y - at.y);
        if (d < 170) game.audio?.sfx?.(want ? "lantern" : "blow", { x: o.x + at.x, y: o.y + at.y, k: 0.45 * (1 - d / 220) });
        if (want && home && d < 140 && s.who === "mom" && LIVE.saidLamps !== dayKey(vil)) { LIVE.saidLamps = dayKey(vil); setTimeout(() => vil.say?.("mom", pick(["There. A little light for the evening.", "Lamps on, sweetie. It's getting dark.", "Let's have some light in here."]), "happy"), 400); }
      }
    }
  }
  const dayKey = (vil) => { const ms = vil.clock?.now?.() ?? Date.now(), d = new Date(ms - 6 * 3600e3); return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); };

  // ---- lights clipped to their room (PLAN §8.4): a cached mask per floor, room and scale (opaque in the room, up the back
  // wall when the room's at the back, a cut-wall's height over an inside wall, out past the front edge at the front; the
  // spill through each of the room's openings into the next room fainter and widening). Lit only by GPU blends.
  function lightMask(house, f, roomId, k) {
    const F = house.FLOORS?.[f]; if (!F || !root.document) return null;
    const key = f + "|" + roomId + "|" + k; let m = MASKS.get(key); if (m) return m;
    const r = F.rooms?.find((q) => q.id === roomId); if (!r) return null;
    const W = F.W ?? 320, D = F.D, WZ = F.wallZ ?? 64, CUT = 18, X0 = -12, Y0 = -(WZ + 40), H = D + 40 - Y0;
    const c = mkC((W + 24) * k, H * k), g = c.getContext("2d"), P = (x) => Math.round((x - X0) * k), Q = (y) => Math.round((y - Y0) * k);
    const x0 = r.x0 <= 1 ? X0 : r.x0, x1 = r.x1 >= W - 1 ? W - X0 : r.x1, y0 = r.y0 <= 1 ? Y0 : r.y0 - CUT, y1 = r.y1 >= D - 1 ? D + 40 : r.y1;
    g.fillStyle = "#ffffff"; g.fillRect(P(x0), Q(y0), P(x1) - P(x0), Q(y1) - Q(y0));
    const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(P(x), Q(y)) : g.moveTo(P(x), Q(y)))); g.closePath(); g.fill(); };
    const S = 46, Wd = 0.7;
    for (const d of F.doorways ?? []) {
      if (d.a !== roomId && d.b !== roomId) continue;
      if (d.x != null) {   // (a doorway in a front–back wall: the spill goes left or right)
        const s = r.x1 <= d.x + 1 ? 1 : -1, a = d.y0, b = d.y1;
        g.globalAlpha = 0.55; poly([[d.x, a - CUT], [d.x, b], [d.x + s * S, b + S * Wd], [d.x + s * S, a - CUT - S * Wd]]);
      } else if (d.y != null) {   // (a doorway in a left–right wall: the spill goes back or forward)
        const s = r.y0 >= d.y - 1 ? -1 : 1, a = d.x0, b = d.x1;
        g.globalAlpha = 0.55; poly([[a, d.y - (s < 0 ? CUT : 0)], [b, d.y - (s < 0 ? CUT : 0)], [b + S * Wd, d.y + s * S - CUT], [a - S * Wd, d.y + s * S - CUT]]);
      }
    }
    g.globalAlpha = 1;
    m = { c, X0, Y0 }; MASKS.set(key, m);
    return m;
  }
  const clipOn = () => Boolean(LIVE.clip ?? (R.doc?.display?.lightClip === true || R.doc?.lights?.shadows === true || ls.raw("pip-light-clip") === "1" || ls.raw("pip-light-clip") === "true"));   // (Village.Options sets LIVE.clip: Rooms & lighting)
  function setClip(on) { LIVE.clip = on == null ? null : Boolean(on); return clipOn(); }
  // (house.lights wrapped: each flame's room for the clip, when clipping is on for it)
  function clipLights(house, out, f) {
    const all = clipOn(); if (f === 2) return out;
    const F = house.FLOORS[f], o = house.origin(f);
    for (const l of out) {
      if (!(l.shadows === true || (all && l.shadows !== false && (l.flame || l.fire)))) continue;
      const x = clamp(l.x - o.x, 1, (F.W ?? 320) - 1), y = clamp(l.y - o.y - (l.flame ? 8 : 0), 1, F.D - 1);
      l.clip = house.roomAt(f, x, y)?.id ?? null;
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------- the fire (C.1, C.2)
  // A sim per hearth / stove: { fuel 0…max logs, state, banked, flare (a stoke's 6 s), basket (logs to hand) }. It runs on
  // the farm's minutes (the game clock; while a story holds the clock, at a game day's pace), a few times a second; a
  // night slept through is run in 5-minute steps. Burn: a log per 12 minutes lit, 6 roaring, 60 banked (C.1's 40 doesn't
  // reach morning over a whole night), a storm's draught ×1.4; no fuel: embers → (90 min) ash → (2 h) cold.
  const FIRE_KEY = "pip-building-sim:";
  const FSTATES = ["cold", "kindling", "catching", "lit", "roaring", "embers", "ash"];
  const BURN = { catching: 24, lit: 12, roaring: 6, banked: 60 };
  // the legacy fireplace and cookstove (the home library: no meta.light) keep today's light; the library hearths read theirs
  const LEGACY = {
    hearth: { catching: { r: 50, k: 0.75, color: [1.35, 0.85, 0.5], z: 12 }, lit: { r: 70, k: 0.95, color: [1.35, 0.85, 0.5], z: 14 }, roaring: { r: 84, k: 1.0, color: [1.4, 0.9, 0.52], z: 16, amt: 0.18 },
      embers: { r: 34, k: 0.6, color: [1.25, 0.6, 0.4], z: 8, dy: -2 }, banked: { r: 28, k: 0.5, color: [1.2, 0.5, 0.34], z: 6, dy: -2, amt: 0.06 }, ash: null, cold: null, kindling: null },
    stove: { catching: { r: 30, k: 0.6, color: [1.3, 0.8, 0.5], z: 10 }, lit: { r: 40, k: 0.75, color: [1.3, 0.8, 0.5], z: 10 }, roaring: { r: 46, k: 0.85, color: [1.35, 0.85, 0.5], z: 10, amt: 0.18 },
      embers: { r: 20, k: 0.35, color: [1.2, 0.5, 0.32], z: 8, amt: 0.05 }, banked: { r: 18, k: 0.3, color: [1.2, 0.5, 0.32], z: 8, amt: 0.05 }, ash: null, cold: null, kindling: null },
  };
  const SMOKE = { cold: 0, kindling: 0, catching: 0.6, lit: 1, roaring: 1.7, embers: 0.25, ash: 0 };
  const HEAT = { cold: 0, kindling: 0, catching: 0.45, lit: 0.6, roaring: 1, embers: 0.3, ash: 0.04 };
  const burning = (s) => s.state === "catching" || s.state === "lit" || s.state === "roaring";
  function simMinutes(vil, dt) {
    const C = vil.clock, st = C?.st, held = !C?.isGame?.() || st?.ep || typeof st?.mode === "number" || (st?.mode && st.mode !== "auto");
    const now = C?.now?.() ?? 0, last = LIVE.lastMs; LIVE.lastMs = now;
    // (a fire runs on its own unhurried pace: 2 fire-minutes per real minute, so a log lasts about 6 real minutes lit and
    //  3 roaring, and a banked hearth keeps for half an hour; the farm clock running fast (game days, or an episode's
    //  held clock) would burn a log in seconds. A real jump of the farm clock (sleeping to morning) still runs the night.)
    const FIRE_PACE = 2 / 60;
    const jump = !held && last != null ? (now - last) / 60000 : 0;
    const m = jump > 30 ? jump : dt * FIRE_PACE;
    return Math.max(0, Math.min(24 * 60, m)) * (LIVE.speed ?? 1);
  }
  function makeFire(id, f, it, kind, meta) {
    const max = kind === "stove" ? 4 : 10;
    return { id, f, it, kind, meta, max, fuel: 0, state: "cold", banked: false, flare: 0, lit: -1e9, emb: 1, tIn: 0, basket: kind === "stove" ? 12 : 8, wet: 0, tended: -1e9, gp: -1e9, outDay: false };
  }
  function fireArt(s) {
    const m = s.meta, sts = m?.states ?? [], st = s.state;
    if (s.legacy === "hearth") return st === "embers" ? "embers" : burning(s) ? "lit" : st === "kindling" ? "kindling" : "cold";   // (kindling: laid, waiting for a match)
    if (s.legacy === "stove") return burning(s) ? "lit" : "cold";
    const want = st === "catching" ? "lit" : st;
    return sts.includes(want) ? want : burning(s) ? (sts.includes("lit") ? "lit" : sts[0]) : sts.includes("cold") ? "cold" : sts[0];
  }
  function fireStep(s, dm, storm) {
    const draught = storm ? 1.4 : 1;
    s.tIn += dm;
    if (s.wet > 0) s.wet = Math.max(0, s.wet - dm);
    switch (s.state) {
      case "catching": s.fuel -= (dm / BURN.catching) * draught; if (LIVE.game.t - s.lit > 25) s.state = s.fuel >= 7.5 ? "roaring" : "lit"; break;
      case "lit": case "roaring": {
        s.fuel -= (dm / (s.state === "roaring" ? BURN.roaring : BURN.lit)) * draught;
        s.state = s.fuel >= 7.5 || LIVE.game.t < s.flare ? "roaring" : "lit";
        break;
      }
      case "embers":
        if (s.banked && s.fuel > 0) { s.fuel -= (dm / BURN.banked) * draught; s.emb = 1; }
        else { s.emb -= dm / 90; if (s.emb <= 0) { s.state = "ash"; s.tIn = 0; s.banked = false; s.outDay = !LIVE.game.vil.house?.night; } }
        break;
      case "ash": if (s.tIn > 120) { s.state = "cold"; s.tIn = 0; } break;
    }
    if (burning(s) && s.fuel <= 0) { s.fuel = 0; s.state = "embers"; s.emb = 1; s.tIn = 0; }
    s.fuel = Math.max(0, s.fuel);
  }
  // ---- the actions (Pip with E, the family on their rounds): each returns a word for what happened
  const FIRE_ACTS = {
    addLog(s, who) {
      if (s.basket <= 0) { if (who === "pip") return "empty"; s.basket = s.kind === "stove" ? 12 : 8; }
      s.basket--; s.fuel = Math.min(s.max, s.fuel + 1);
      if (s.state === "embers") { s.banked = false; s.state = "catching"; s.lit = LIVE.game.t; }
      else if (s.state === "ash" || s.state === "cold") { s.state = "kindling"; s.tIn = 0; }
      else if (burning(s)) s.flare = Math.max(s.flare, LIVE.game.t + 2);
      fireFx(s, "log"); return "log";
    },
    stoke(s) {
      if (burning(s)) { s.flare = LIVE.game.t + 6; if (s.state === "lit") s.state = "roaring"; fireFx(s, "stoke"); return "stoke"; }
      if (s.state === "embers") { s.banked = false; if (s.fuel > 0) { s.state = "catching"; s.lit = LIVE.game.t; } fireFx(s, "stoke"); return "stoke"; }
      return "nothing";
    },
    light(s, who) {
      if (burning(s)) return "nothing";
      if (s.wet > 0) return "wet";
      if (s.fuel < 1) { if (s.basket <= 0 && who !== "pip") s.basket = 8; if (s.basket <= 0) return "empty"; s.basket--; s.fuel = 1; }
      s.state = "catching"; s.lit = LIVE.game.t; s.banked = false; s.tIn = 0; fireFx(s, "light"); return "light";
    },
    bank(s, who) {
      if (!burning(s) && s.state !== "embers") return "nothing";
      while (s.fuel < s.max - 0.5 && (s.basket > 0 || who !== "pip")) { if (s.basket <= 0) s.basket = 8; s.basket--; s.fuel += 1; }
      s.state = "embers"; s.banked = true; s.emb = 1; s.tIn = 0; fireFx(s, "bank"); return "bank";
    },
    putOut(s) { if (s.state === "cold" || s.state === "ash") return "nothing"; s.state = "ash"; s.fuel = 0; s.banked = false; s.wet = 60; s.tIn = 0; fireFx(s, "hiss"); return "out"; },
    // a family member's "tend the fire" step: light it if it's out, wake the embers, keep it fed, give it a poke
    tend(s, who) {
      s.tended = LIVE.game.t;
      if (s.state === "cold" || s.state === "ash" || s.state === "kindling") { if (s.basket <= 2) s.basket = s.kind === "stove" ? 12 : 8; FIRE_ACTS.addLog(s, who); FIRE_ACTS.addLog(s, who); return FIRE_ACTS.light(s, who); }
      if (s.state === "embers") { s.banked = false; FIRE_ACTS.addLog(s, who); FIRE_ACTS.addLog(s, who); return "rekindle"; }
      let n = 0; while (s.fuel < (s.kind === "stove" ? 3 : 5) && n++ < 4) FIRE_ACTS.addLog(s, who);
      FIRE_ACTS.stoke(s); return n ? "log" : "stoke";
    },
  };
  // where the fire is (world px of its floor), for sparks, sounds and the light
  function firePos(s) {
    const it = s.it, H = LIVE.house, F = H.FLOORS[s.f];
    let x = it.x ?? 0, y = it.y ?? 0, z = 0;
    if (it.on) { const h = F.items.find((q) => q.id === it.on.id); if (h) { x = (h.x ?? 0) + it.on.dx; y = (h.y ?? 0) + it.on.dy; z = (h.z ?? 0) + (it.on.dz ?? 0); } }
    if (s.legacy === "hearth") return { x: x + (it.glow?.dx ?? 0), y: y + (it.glow?.dy ?? -4), z };
    if (s.legacy === "stove") return { x: x + 7, y: y + 4, z };
    const at = s.meta?.light?.at ?? { x: 0, y: -8, z: 8 }, sc = it._sc ?? 1, [dx, dy] = turnPt(it.rot ?? "S", at.x * sc, at.y * sc);
    return { x: x + dx, y: y + dy, z: z + (at.z ?? 8) * sc - 6 };
  }
  function fireFx(s, what) {
    const game = LIVE.game, H = LIVE.house; if (!game || !H) return;
    const p = firePos(s), o = H.origin(s.f), near = H.inside && H.floor === s.f, at = { x: o.x + p.x, y: o.y + p.y };
    const sfx = (n, k) => game.audio?.sfx?.(n, { ...at, k });
    if (what === "log") { sfx("log", 0.5); setTimeout(() => sfx("spark", 0.35), 180); }
    else if (what === "stoke") { sfx("spark", 0.5); sfx("log", 0.25); }
    else if (what === "light") sfx("match", 0.6);
    else if (what === "bank") sfx("log", 0.3);
    else if (what === "hiss") sfx("steam", 0.6);
    if (!near) return;
    const n = what === "stoke" ? 18 : what === "log" ? 10 : what === "light" ? 5 : 3;
    for (let i = 0; i < n; i++) game.vil.parts.push({ type: what === "hiss" ? "steam" : "spark", x: at.x + rnd(-6, 6), y: at.y, z: (p.z ?? 0) + rnd(6, 12), vx: rnd(-10, 10), vy: 0, vz: rnd(14, what === "stoke" ? 46 : 30), t: 0, life: rnd(0.5, 0.9), s: Math.random() * 6 });
  }
  // the fire's light this frame (world px on its floor), from its state: today's numbers for the legacy pieces, the asset's
  // meta.light.state for the library hearths
  function fireLights(f, o, t, fl) {
    const out = [];
    for (const s of LIVE.fires.values()) {
      if (s.f !== f) continue;
      const p = firePos(s), key = s.state === "embers" && s.banked ? "banked" : s.state;
      if (s.legacy) {
        const L = LEGACY[s.legacy][key]; if (!L) continue;
        const amt = L.amt ?? 0.14, k = L.k * (1 - amt + amt * Math.round((Math.sin(t * 11) * Math.sin(t * 6.3) + 1) * 1.5) / 3);
        out.push({ x: o.x + p.x, y: o.y + p.y + (L.dy ?? 0), z: L.z, r: L.r, k: amt === 0.14 ? fl(L.k) : k, squash: 0.6, color: L.color, flame: key !== "embers" && key !== "banked", fire: true });
        continue;
      }
      const ml = s.meta?.light; if (!ml) continue;
      const art = fireArt(s), kind = String(art).replace(/\d+$/, ""), q = Object.assign({}, ml, ml.state?.[kind] ?? {});
      if (q.emits === false || !(q.intensity > 0)) continue;
      const sc = s.it._sc ?? 1;
      out.push({ x: o.x + p.x, y: o.y + p.y + 6, z: p.z + 4, r: (q.reach ?? 64) * sc, k: flick(q, t, false), squash: q.squash ?? 0.6, color: q.color, flame: kind !== "embers", fire: true,
        ...(q.inner != null ? { inner: q.inner } : {}), ...(q.curve ? { curve: q.curve } : {}), ...(q.halo ? { halo: q.halo } : {}), ...(q.shadows != null ? { shadows: q.shadows } : {}) });
    }
    return out;
  }
  // Pip's E at a fire: what it offers (null: the house's own label: "Warm up by the fire", the stove's lore)
  function fireLabel(s) {
    const st = s.state, hasMatch = (LIVE.game.inv?.slots ?? []).some((q) => q?.kind === "matches");
    const what = s.kind === "stove" ? "the stove" : "the fire";
    if (st === "cold" || st === "ash") return s.wet > 0 ? null : s.fuel < 1 ? (s.kind === "stove" ? "Put wood in the stove" : "Lay a log in the fire") : hasMatch ? "Light " + what : null;
    if (st === "kindling") return hasMatch ? "Light " + what : "Light " + what + " (needs matches)";
    if (st === "embers") return s.kind === "stove" ? "Add wood to the stove" : "Add a log to the embers";
    if (s.fuel < (s.kind === "stove" ? 2 : 5)) return s.kind === "stove" ? "Add wood to the stove" : "Add a log to the fire";
    if (st === "lit" && s.kind !== "stove") return "Stoke the fire";
    return null;
  }
  function fireUse(s) {
    const game = LIVE.game, pc = game.pc, say = (t, m = "happy") => pc.say?.(t, m), lab = fireLabel(s);
    if (!lab) return false;
    const hasMatch = (game.inv?.slots ?? []).some((q) => q?.kind === "matches");
    if (/^Light/.test(lab)) {
      if (!hasMatch) { say(pick(["I need matches. Mom keeps them up high…", "No matches. I'd better ask Mom."]), "neutral"); return true; }
      FIRE_ACTS.light(s, "pip"); say(pick(["*scritch* …it caught!", "There! It's catching!"])); return true;
    }
    if (/^Stoke/.test(lab)) { FIRE_ACTS.stoke(s, "pip"); say(pick(["*poke poke* Wheee, sparks!", "Roar, little fire!", "Look at it go!"])); return true; }
    const r = FIRE_ACTS.addLog(s, "pip");
    if (r === "empty") { say(pick(["The log basket's empty!", "No more logs in here."]), "neutral"); return true; }
    say(s.state === "kindling" ? pick(["One log, laid nice. Now it needs a match.", "Laid! Mom can light it."]) : s.state === "catching" ? pick(["The embers are waking up!", "It's catching again!"]) : pick(["Another log on!", "In you go, log!", "*clunk* Nice and toasty."]));
    return true;
  }
  // the family's tending: Mom's "poke" chore (shared/village-core.js) raises vil.house.hearth: that's her at the fire with
  // the poker, so it's a tend; dawn (Mom up first: she lights it / wakes the banked embers), bedtime (she banks it), GrandPip
  // adds a log of an evening when it's low, the cookstove lit for every meal and left to die after supper
  function fireNeed() {
    const s = LIVE.fires.get("hearth") ?? [...LIVE.fires.values()].find((q) => q.kind === "hearth"); if (!s) return 0;
    const vil = LIVE.game.vil, awake = !vil.house?.night && !vil.flags?.bed; if (!awake) return 0;
    if (s.state === "cold" || s.state === "ash" || s.state === "kindling") return s.wet > 0 ? 0 : 8;
    if (s.state === "embers") return 6;
    if (s.fuel < 3) return 4;
    return (vil.clock?.st?.dark ?? 0) > 0.3 && s.state !== "roaring" ? 1.5 : 0;
  }
  function tickFire(dt) {
    const game = LIVE.game, vil = game.vil, H = vil.house ?? {}, mom = vil.npcs?.mom, gp = vil.npcs?.grandpip;
    const dm = simMinutes(vil, dt), storm = (vil.weather?.st?.rain ?? 0) > 0.6 || Boolean(vil.clock?.st?.storm?.gloom > 0.3);
    const hearth = LIVE.fires.get("hearth"), stove = LIVE.fires.get("stove");
    // (Mom at the fire with the poker: vil.house.hearth went up since we last wrote it)
    if (hearth && LIVE.wroteHearth != null && (H.hearth ?? 0) > LIVE.wroteHearth + 0.05) {
      if (H.night || vil.flags?.bed) FIRE_ACTS.bank(hearth, "mom");   // (bedtime: in to bank the fire)
      else if (game.t - hearth.tended > 5) { const was = hearth.state, r = FIRE_ACTS.tend(hearth, "mom"); if ((was === "ash" || was === "cold") && hearth.outDay && house_pipInside()) setTimeout(() => vil.say?.("mom", pick(["Who let the fire go out? Brr!", "Goodness, the fire's gone out!", "There we go. Can't have a cold hearth."]), "neutral"), 600); hearth.outDay = false; void r; }
      else FIRE_ACTS.stoke(hearth, "mom");
    }
    // (the edges: bedtime → Mom banks it; morning → she's up first and sees to it)
    const night = Boolean(H.night || vil.flags?.bed);
    if (LIVE.night != null && night !== LIVE.night) {
      if (night) { for (const s of LIVE.fires.values()) if (s.kind === "hearth" && (burning(s) || s.state === "embers")) FIRE_ACTS.bank(s, "mom"); }
      else LIVE.dawnAt = game.t + 12;
    }
    LIVE.night = night;
    if (LIVE.dawnAt != null && game.t >= LIVE.dawnAt) { LIVE.dawnAt = null; for (const s of LIVE.fires.values()) if (s.kind === "hearth") FIRE_ACTS.tend(s, "mom"); }
    // (GrandPip of an evening: a log on when it's low, if he's in and up)
    const ha = vil.clock?.st?.ha ?? 0;
    if (hearth && gp?.inside && !night && ha >= 45 && burning(hearth) && hearth.fuel < 2.5 && game.t - hearth.gp > 150 && !/asleep|bed/.test(String(H.inside?.grandpip ?? ""))) { hearth.gp = game.t; FIRE_ACTS.addLog(hearth, "grandpip"); }
    // (the cookstove: lit for every meal while Mom cooks (H.cooking, set by the core), kept fed while she does; then it dies)
    if (stove && H.cooking) { if (!burning(stove)) FIRE_ACTS.tend(stove, "mom"); else if (stove.fuel < 1.5) FIRE_ACTS.addLog(stove, "mom"); }
    // (the night slept through: in 5-minute steps)
    for (const s of LIVE.fires.values()) { let left = dm; while (left > 0) { const d = Math.min(5, left); fireStep(s, d, storm); left -= d; } }
    // ---- the outputs: the crackle bed and the window's glow (vil.house.hearth), the smoke outside (vil.fireOut)
    if (hearth) {
      const v = hearth.state === "embers" && hearth.banked ? 0.25 : HEAT[hearth.state] ?? 0, fl = game.t < hearth.flare ? 1 : v;
      H.hearth = Math.max(v, Math.min(1, fl)); LIVE.wroteHearth = H.hearth;
    }
    let chim = 0, pipe = 0;
    for (const s of LIVE.fires.values()) { const k = (SMOKE[s.state] ?? 0) * (s.state === "embers" && s.banked ? 0.8 : 1); const link = s.meta?.chimney?.kind ?? (s.kind === "stove" ? "stovepipe" : "chimney"); if (link === "stovepipe") pipe = Math.max(pipe, k); else chim = Math.max(chim, k); }
    vil.fireOut = { chimney: chim, stove: stove ? (burning(stove) ? (stove.state === "roaring" ? 1 : stove.state === "catching" ? 0.6 : 0.85) : stove.state === "embers" ? 0.08 : 0) : null, pipe };
  }
  const house_pipInside = () => Boolean(LIVE.house?.inside);
  // a roaring fire throws sparks now and then; a fire's flicker frames run quicker roaring
  function fireSparks(dt) {
    const H = LIVE.house, game = LIVE.game; if (!H?.inside) return;
    for (const s of LIVE.fires.values()) {
      if (s.f !== H.floor || s.state !== "roaring" || Math.random() > dt * 2.2) continue;
      const p = firePos(s), o = H.origin(s.f);
      game.vil.parts.push({ type: "spark", x: o.x + p.x + rnd(-5, 5), y: o.y + p.y, z: (p.z ?? 0) + rnd(8, 14), vx: rnd(-6, 6), vy: 0, vz: rnd(16, 34), t: 0, life: rnd(0.4, 0.8) });
    }
  }
  const FIRE = {
    get: (id) => LIVE.fires.get(id) ?? null,
    list: () => [...LIVE.fires.values()].map((s) => ({ id: s.id, kind: s.kind, state: s.state, art: fireArt(s), fuel: Math.round(s.fuel * 10) / 10, banked: s.banked, basket: s.basket })),
    state: (id) => LIVE.fires.get(id)?.state ?? null,
    art: (id) => { const s = LIVE.fires.get(id); return s ? fireArt(s) : null; },
    act: (id, what, who = "pip") => { const s = LIVE.fires.get(id); return s && FIRE_ACTS[what] ? FIRE_ACTS[what](s, who) : null; },
    set: (id, o) => { const s = LIVE.fires.get(id); if (!s) return null; if (o.state && FSTATES.includes(o.state)) { s.state = o.state; s.tIn = 0; if (o.state === "catching") s.lit = LIVE.game.t; } for (const k of ["fuel", "banked", "basket"]) if (o[k] != null) s[k] = o[k]; return FIRE.list().find((q) => q.id === id); },
    speed: (n) => { LIVE.speed = Math.max(0, Number(n) || 1); return LIVE.speed; },
    need: fireNeed,
    labelOf: (it) => { const s = it && LIVE.fires.get(it._fire ?? ""); return s ? fireLabel(s) : null; },
    useOf: (it) => { const s = it && LIVE.fires.get(it._fire ?? ""); return s ? fireUse(s) : false; },
    lights: fireLights,
  };
  V.Fire = FIRE;
  function fireSave() {
    const o = { ms: LIVE.game?.vil?.clock?.now?.() ?? null };
    for (const s of LIVE.fires.values()) o[s.id] = { fuel: Math.round(s.fuel * 100) / 100, state: s.state, banked: s.banked, basket: s.basket, emb: Math.round(s.emb * 100) / 100, wet: Math.round(s.wet) };
    ls.set(FIRE_KEY + (R.doc?.id ?? "farmhouse"), o);
  }
  function fireInstall(game, house) {
    LIVE.fires.clear();
    house.FLOORS.forEach((F, f) => {
      for (const it of F?.items ?? []) {
        const m = metaOf(it.n), legacy = it.n === "fireplace" ? "hearth" : it.n === "cookstove_iron" ? "stove" : null;
        const isFire = legacy || m?.fire || (m?.light?.rule === "fire");
        if (!isFire || it.still) continue;   // (frozen in the editor: no sim, the art stays as set)
        const kind = legacy ?? (m?.chimney?.kind === "stovepipe" || /stove/.test(it.n) ? "stove" : "hearth");
        const id = it.id === "hearth" || it.id === "stove" ? it.id : "f:" + f + ":" + it.id;
        const s = makeFire(id, f, it, kind, m); s.legacy = legacy; it._fire = id;
        if (!it.use && !it._noE) it.use = "hearth";   // (a library hearth with nothing else on its E: tend it, warm up)
        LIVE.fires.set(id, s);
      }
    });
    // (back as it was: the save, then the minutes since run through; a first visit: the hearth lit, the stove cold)
    const sv = ls.get(FIRE_KEY + (R.doc?.id ?? "farmhouse"), null), vil = game.vil;
    for (const s of LIVE.fires.values()) {
      const q = sv?.[s.id];
      if (q && FSTATES.includes(q.state)) Object.assign(s, { fuel: +q.fuel || 0, state: q.state === "catching" ? "lit" : q.state, banked: Boolean(q.banked), basket: Number.isFinite(q.basket) ? q.basket : s.basket, emb: +q.emb || 1, wet: +q.wet || 0 });
      else if (s.kind === "hearth") { const night = Boolean(vil.house?.night || vil.flags?.bed); Object.assign(s, night ? { state: "embers", banked: true, fuel: 8 } : { state: "lit", fuel: 6 }); }
    }
    const gone = sv?.ms != null && vil.clock?.isGame?.() ? Math.max(0, Math.min(16 * 60, ((vil.clock.now() - sv.ms) / 60000))) : 0;
    for (const s of LIVE.fires.values()) { let left = gone; while (left > 0) { const d = Math.min(5, left); fireStep(s, d, false); left -= d; } }
    LIVE.lastMs = null; LIVE.night = null; LIVE.wroteHearth = null;
    // (the art follows the sim: the pieces' state bindings, unless the editor froze them)
    for (const s of LIVE.fires.values()) if (!s.legacy) s.it.st = () => fireArt(s);   // (the legacy pieces: through ctx.hearth, ctx.stove)
    if (root.addEventListener && !LIVE.saveHooked) { LIVE.saveHooked = true; root.addEventListener("pagehide", fireSave); }
    vil.fireNeed = fireNeed;
  }

  // ---------------------------------------------------------------------------------------------- clocks (C.3)
  // the hands: hour and minute, from the game time (the hour the sky shows), drawn over the face meta.clockFace names
  // ({ x, y, z: the face's middle in model px; r; hour, min: the hands' lengths; rots: the views that show the face }).
  // Each hand is a tiny cached sprite per angle (12 × 5 hour positions, 60 minute ones) and length, both styles.
  function handSprite(len, ang, ink, w, ax = 1, ay = 0) {
    const key = len + "|" + ang + "|" + ink + "|" + w + (ax !== 1 || ay !== 0 ? "|" + ax + "," + ay : ""); let c = HANDS.get(key); if (c) return c;
    const L = Math.max(1, Math.round(len)), sz = L * 2 + 3; c = mkC(sz, sz); const g = c.getContext("2d"); g.fillStyle = ink;
    // (a turned face: the dial's across axis is (ax, ay) on screen, its up axis straight up the screen)
    const a = (ang / 60) * Math.PI * 2, dx = Math.sin(a) * ax, dy = Math.sin(a) * ay - Math.cos(a);
    for (let i = 0; i <= L * 2; i++) { const t = i / 2, x = Math.round(L + 1 + dx * t), y = Math.round(L + 1 + dy * t); g.fillRect(x, y, w, w); }
    c.o = L + 1; HANDS.set(key, c);
    return c;
  }
  function clockTime(it, game) {
    const sh = game.vil?.clock?.hourShown?.(); if (sh == null) return null;
    return { h: ((sh % 12) + 12) % 12, m: (sh % 1) * 60 };
  }
  function clockHands(g, it, s, X, Y, k, style, game, a = 1) {
    const cf = I()?.sprites?.[style]?.[it.n]?.meta?.clockFace ?? metaOf(it.n)?.clockFace; if (!cf || !s) return;
    const rot = it.rot ?? "S", at = cf.at?.[rot]; if (!at && !(cf.rots ?? ["S"]).includes(rot)) return;   // (cf.at: the face per view, art3d/furn-home3d.js clockViews)
    const st = typeof it.st === "function" ? it.st(LIVE.house?.ctx?.() ?? {}) : it.st;
    if (/^(stopped|broken)/.test(String(st ?? ""))) return;   // (those show their own frozen hands)
    const T = it.still ? { h: 10 + 10 / 60, m: 10 } : clockTime(it, game); if (!T) return;
    const sc = (it._sc ?? 1) * k, fx = at ? at.dx : rot === "N" ? -cf.x : cf.x, fy = at ? at.dy : cf.y - cf.z;
    const cx = Math.round(X + s.ax + fx * sc), cy = Math.round(Y + s.ay + fy * sc);
    const ink = cf.ink ?? "#2a2236", w = sc >= 1.6 ? 2 : 1, px = (v) => Math.max(1, sc < 1 ? Math.floor(v + 0.2) : Math.round(v)), mLen = px(cf.min * sc), hLen = Math.min(px(cf.hour * sc), mLen);
    const mA = Math.floor(T.m) % 60, hA = Math.floor((T.h + T.m / 60) * 5) % 60;
    g.globalAlpha = a;
    const mh = handSprite(mLen, mA, ink, w, at?.ax ?? 1, at?.ay ?? 0), hh = handSprite(hLen, hA, ink, w, at?.ax ?? 1, at?.ay ?? 0);
    g.drawImage(mh, cx - mh.o, cy - mh.o); g.drawImage(hh, cx - hh.o, cy - hh.o);
    g.fillStyle = cf.hub ?? ink; g.fillRect(cx, cy, w, w);
    g.globalAlpha = 1;
  }
  // a library clock's state: its pendulum frames while running (meta.anim.running, on the shared clock), the cuckoo out a few
  // seconds on the hour, stopped / broken as the editor set them (or wound back to running with E)
  function clockState(c) {
    const o = c.fixed; if (o === "stopped" || o === "broken") return o;
    if (c.cuckoo && LIVE.cuckooUntil > LIVE.game.t) return "cuckoo";
    return "running";
  }
  let lastHourShown = null;
  function tickClocks() {
    const game = LIVE.game, house = LIVE.house, sh = game.vil?.clock?.hourShown?.(); if (sh == null) return;
    const h = Math.floor(sh);
    if (lastHourShown == null) { lastHourShown = h; return; }
    if (h === lastHourShown) return;
    lastHourShown = h;
    // the cuckoo: out for a few seconds, a "cuck-oo" for each hour, heard on its floor
    const cuckoos = LIVE.clocks.filter((c) => c.cuckoo && clockState(c) === "running"); if (!cuckoos.length) return;
    LIVE.cuckooUntil = game.t + 4.5;
    const n = ((h + 11) % 12) + 1, A = game.audio;
    if (!house.inside || !A?.tone || game.muted) return;
    for (const c of cuckoos) {
      if (c.f !== house.floor) continue;
      const q = house.pipIn(), d = Math.hypot(q.x - (c.it.x ?? 0), q.y - (c.it.y ?? 0)), v = 0.05 * clamp(1.15 - d / 220, 0.15, 1);
      for (let i = 0; i < Math.min(n, 12); i++) { A.tone({ type: "sine", f0: 784, f1: 780, dur: 0.18, vol: v, delay: i * 0.62, attack: 0.01 }); A.tone({ type: "sine", f0: 622, f1: 618, dur: 0.26, vol: v, delay: i * 0.62 + 0.22, attack: 0.01 }); }
      break;
    }
  }

  // ---------------------------------------------------------------------------------------------- the little rules (C.2, C.3, C.5)
  // each library piece the game knows how to run, by what its meta says it is
  function fxKind(m, n) {
    const tags = m?.tags ?? [], sts = m?.states ?? [];
    if (m?.clockFace && sts.includes("running")) return "clock";
    if (sts.includes("steaming") && (/kettle|teapot|tw_pot/.test(n) || tags.includes("kettle") || tags.includes("teapot"))) return /teapot/.test(n) || tags.includes("teapot") ? "teapot" : "kettle";
    if (/music_box/.test(n) && sts.includes("open")) return "musicbox";
    if (/phonograph/.test(n) && sts.includes("playing")) return "phonograph";
    return null;
  }
  function setupFx(o, it, F) {
    const m = metaOf(it.n), kind = fxKind(m, it.n); if (!kind) return false;
    const ref = F.id + "/" + o.id, fixed = typeof it.st === "string" ? it.st : o.state ?? null;
    const c = { kind, it, f: F.id, ref, fixed, m, hot: 0, open: false, playing: false, label: m?.interact?.label ?? null };
    LIVE.fx.set(ref, c);
    if (kind === "clock") { c.cuckoo = (m.states ?? []).includes("cuckoo"); LIVE.clocks.push(c); if (!it.still) it.st = () => clockState(c); }
    else if (kind === "kettle" || kind === "teapot") { if (!it.still) it.st = () => (fxHot(c) ? "steaming" : "cold"); }
    else if (kind === "musicbox") { if (!it.still) it.st = () => (c.open ? "open" : "closed"); }
    else if (kind === "phonograph") { if (!it.still) it.st = () => (c.playing ? "playing" : "closed"); }
    if (!it.still && o.interactable !== false && !(o.interact?.actions ?? []).some((a) => a && a.type !== "game")) it.use = "b:fx:" + ref;
    return true;
  }
  // a kettle on a lit fire (it stands on the stove or the hearth), or put on / a pot brewed a little while ago
  function fxHot(c) {
    if ((c.hot ?? 0) > (LIVE.game?.t ?? 0)) return true;
    const host = c.it.on?.id; if (!host) return false;
    const s = [...LIVE.fires.values()].find((q) => q.it.id === host && q.f === c.f);
    return Boolean(s && burning(s));
  }
  function fxLabel(c) {
    const song = LIVE.game?.audio?.song;
    switch (c.kind) {
      case "clock": return c.fixed === "broken" ? "Look at the broken clock" : c.fixed === "stopped" ? "Wind the clock" : "What time is it?";
      case "kettle": return fxHot(c) ? "The kettle's on" : "Put the kettle on";
      case "teapot": return fxHot(c) ? "Pour a cup" : "Brew a pot of tea";
      case "musicbox": return c.open ? "Close the music box" : song?.playing && !c.open ? "Open the music box" : c.label ?? "Wind the music box";
      case "phonograph": return c.playing ? "Stop the phonograph" : c.label ?? "Wind it up";
    }
    return null;
  }
  function fxUse(c) {
    const game = LIVE.game, pc = game.pc, say = (t, m = "happy") => pc.say?.(t, m), at = { x: pc.x, y: pc.y }, sfx = (n, k = 0.5) => game.audio?.sfx?.(n, { ...at, k }), song = game.audio?.song;
    switch (c.kind) {
      case "clock": {
        if (c.fixed === "broken") { say(pick(["The glass is cracked. It's broken.", "Broken… GrandPip might fix it."]), "neutral"); return true; }
        if (c.fixed === "stopped") { c.fixed = null; sfx("latch", 0.4); say(pick(["*crank crank* Tick… tock! It's going!", "Wound up! Tick-tock!"])); return true; }
        const T = clockTime(c.it, game); if (!T) return false;
        const hh = Math.floor(T.h) || 12, mm = Math.floor(T.m), q = Math.round(mm / 15) % 4;
        say(mm >= 53 ? "Almost " + ((hh % 12) + 1) + " o'clock!" : q === 0 ? hh + " o'clock!" : q === 1 ? "Quarter past " + hh + "." : q === 2 ? "Half past " + hh + "." : "Quarter to " + ((hh % 12) + 1) + ".");
        return true;
      }
      case "kettle": {
        if (fxHot(c)) { say(pick(["Careful, it's hot!", "The kettle's steaming!"]), "neutral"); return true; }
        c.hot = game.t + 150; sfx("pour", 0.4); say(pick(["Kettle's on!", "Water in, kettle on!"]));
        setTimeout(() => { if (fxHot(c)) game.audio?.tone?.({ type: "sine", f0: 1760, f1: 2093, dur: 1.1, vol: 0.02, attack: 0.3 }); }, 2500);
        return true;
      }
      case "teapot": {
        if (fxHot(c)) { sfx("pour", 0.5); say(pick(["A nice cup of tea!", "*sip* Ahh."])); return true; }
        c.hot = game.t + 180; sfx("pour", 0.5); say(pick(["Tea's brewing!", "A pot of tea for Mom!"])); return true;
      }
      case "musicbox": {
        if (c.open) { c.open = false; if (song?.playing && song.box && c.song) song.stop(); c.song = false; sfx("latch", 0.4); return true; }
        c.open = true; sfx("latch", 0.4);
        if (song && !song.playing) { c.song = true; song.start({ box: true, onEnd: () => { c.open = false; c.song = false; } }); }
        else { say(pick(["The little dancer turns… but there's music on already.", "Ooh, a little dancer!"])); setTimeout(() => { c.open = false; }, 6000); }
        return true;
      }
      case "phonograph": {
        if (c.playing) { c.playing = false; if (song?.playing && song.phono) { song.stop(); song.phono = false; } sfx("latch", 0.4); return true; }
        if (song?.playing) { say(pick(["There's music playing already!", "Shh, GrandPip's playing."]), "neutral"); return true; }
        c.playing = true; sfx("creak", 0.4);
        const tunes = (V.Tunes?.list ?? V.Tunes ?? []).map?.((t) => t.id).filter((id) => id && id !== "theme") ?? [];
        song.phono = true; song.start({ tune: tunes.length ? pick(tunes) : "theme", onEnd: () => { c.playing = false; song.phono = false; } });
        say(pick(["*scratchy music* Ooh, fancy!", "It plays music all by itself!"])); return true;
      }
    }
    return false;
  }
  // the lamps whose flames the house shows (each lamp key's pieces on each floor, where its flame is): for the snuff wisps
  function lampItemsOf(house) {
    const out = [];
    house.FLOORS.forEach((F, f) => {
      if (!F?.items) return;
      const ix = new Map(F.items.map((q) => [q.id, q]));
      for (const it of F.items) {
        if (!it.lamp) continue;
        const h = it.on ? ix.get(it.on.id) : null, x = h ? (h.x ?? 0) + it.on.dx : it.x ?? 0, y = h ? (h.y ?? 0) + it.on.dy : it.y ?? 2, z = (h ? (h.z ?? 0) + (it.on.dz ?? 16) : it.z ?? 0) + (it.flame ?? 14);
        out.push({ key: it.lamp, f, it, x, y, z, art: Boolean(metaOf(it.n)?.anim?.snuffed) });
      }
    });
    return out;
  }
  function tickLampsOut() {
    const game = LIVE.game, house = LIVE.house;
    const keys = new Set(LIVE.lampItems.map((q) => q.key));
    for (const key of keys) {
      const on = Boolean(house.lampOn(key)), was = LIVE.lampWas.get(key);
      LIVE.lampWas.set(key, on);
      if (was !== true || on) continue;
      LIVE.snuff.set(key, game.t);
      // (a candle with no snuffed frames: a little wisp of smoke from its wick, then nothing)
      if (!house.inside) continue;
      for (const q of LIVE.lampItems) {
        if (q.key !== key || q.art || q.f !== house.floor) continue;
        const o = house.origin(q.f);
        for (let i = 0; i < 4; i++) game.vil.parts.push({ type: "smoke", x: o.x + q.x + rnd(-0.6, 0.6), y: o.y + q.y, z: q.z + 1 + i * 2, vx: rnd(-1.5, 2.5), vy: 0, vz: rnd(5, 9), t: -i * 0.25, life: rnd(1.2, 1.7), s: 0.3, c: "#b8b0c4" });
      }
    }
    if (LIVE.snuff.size > 64) for (const [k, t] of LIVE.snuff) if (game.t - t > 10) LIVE.snuff.delete(k);
  }
  // the music box and the phonograph stop showing "playing" if the song ends some other way
  function tickFx() {
    const song = LIVE.game.audio?.song;
    for (const c of LIVE.fx.values()) {
      if (c.kind === "musicbox" && c.song && !(song?.playing && song.box)) { c.open = false; c.song = false; }
      if (c.kind === "phonograph" && c.playing && !song?.playing) { c.playing = false; if (song) song.phono = false; }
    }
  }

  // ---- install: the wraps (house.tick, house.ctx, house.lights) and the first states
  function liveInstall(game, house) {
    LIVE.game = game; LIVE.house = house; LIVE.clocks = LIVE.clocks.filter((c) => house.FLOORS[c.f]?.items?.includes(c.it));
    fireInstall(game, house);
    house.fire = FIRE;
    // (the npc lamps: as they should be right now, no rounds at load)
    NPCL.clear();
    const want = lampsWanted(game.vil);
    for (const [key, r] of R.rule) { const m = /^npc:(\w+)$/.exec(String(r.rule)); if (m) NPCL.set(key, { who: m[1], f: r.f, on: want, due: null }); }
    LIVE.lampItems = lampItemsOf(house);
    for (const q of LIVE.lampItems) LIVE.lampWas.set(q.key, Boolean(house.lampOn(q.key)));
    // (house.ctx: the hearth's and the stove's states from the fire; house.lights: the fire's light, the room clip)
    const ctx0 = house.ctx;
    house.ctx = () => {
      const c = ctx0();
      const h = LIVE.fires.get("hearth"), s = LIVE.fires.get("stove");
      if (h) { c.hearth = fireArt(h); c.hearthFire = h.state; }
      if (s) c.stoveFire = s.state;
      return c;
    };
    const lights0 = house.lights;
    house.lights = (f = house.floor) => clipLights(house, lights0(f), f);
    const tick0 = house.tick;
    house.tick = (dt) => {
      tick0(dt);
      LIVE.simAcc += dt; LIVE.acc += dt;
      if (LIVE.simAcc >= 0.25) { const d = LIVE.simAcc; LIVE.simAcc = 0; try { tickFire(d); tickNpcLamps(d); tickClocks(); tickFx(); } catch (e) { if (!LIVE.warned) { LIVE.warned = true; console.warn("house life:", e); } } }
      tickLampsOut(); fireSparks(dt);
      if (LIVE.acc > 10) { LIVE.acc = 0; fireSave(); }
      // (the hall clock stops chiming and ticking when it's stopped or broken)
      const gc = house.itemById?.(0, "clock"); if (gc) house.clockStopped = Boolean(gc.still) || /^(stopped|broken)/.test(String(typeof gc.st === "function" ? "" : gc.st ?? ""));
    };
  }

  // ---------------------------------------------------------------------------------------------- install, caches
  function install(game, house) {
    R.game = game; R.house = house; house.reading = null;
    house.stairsX = R.stairs.some((x) => !x.legacy) ? { zOf: stairZ, pipSwap: stairSwap, list: R.stairs.filter((x) => !x.legacy) } : null;
    house.clockStopped = Boolean(house.itemById?.(0, "clock")?.still);
    const C = root.Pip?.Caches;
    if (C?.register) { C.register("building.variants", PAINTED); if (Art()?.TILE_CACHE) C.register("building.tiles", Art().TILE_CACHE); if (I()?._cache) C.register("interior.sprites", I()._cache); }
    try { liveInstall(game, house); } catch (e) { console.warn("house life (fire, clocks, lamps): not running", e); }
    try { V.Contents?.install?.(game, house, R); } catch (e) { console.warn("building contents (items, loot, locks): not running", e); }   // (P11: shared/village-contents.js)
    return R;
  }
  const caches = () => ({ variants: { n: PAINTED.size, mb: Math.round(PAINTED.bytes / 1048576 * 10) / 10, hit: PAINTED.hits, miss: PAINTED.misses, out: PAINTED.evicted, names: VARIANTS.size }, tiles: Art()?.TILE_CACHE?.size ?? 0, masks: MASKS.size, hands: HANDS.size });
  const stats = () => ({ mode: R.mode, why: R.why, test: R.test, ms: R.ms, floors: R.floors, skipped: R.skipped, kept: R.kept.length, keptWhat: R.kept.slice(0, 40),
    stairs: R.stairs.map((x) => x.id), containers: Object.keys(R.containers), lamps: [...R.lamps.keys()], caches: caches(),
    fires: FIRE.list(), npcLamps: Object.fromEntries([...NPCL].map(([k, s]) => [k, s.on])), clocks: LIVE.clocks.map((c) => c.ref), fx: [...LIVE.fx.keys()], clip: clipOn() });

  const stairList = () => R.stairs.slice(), stairOf = (q) => R.stairs.find((x) => x.id === q || x.legacy === q || (q === "cellarSteps" && x.legacy === "cellar")) ?? null;
  Object.assign(R, { useData, stairList, stairOf, install, paintStatic, navRects, lampOn, lampFix, flick, ambientOf, label, use, openDoc, closeDoc, openShelf, _readerAt: (a) => { if (!RD?.doc) return null; if (a != null) { clearTimeout(RD.tm); RD.at = a; renderDoc(); } return RD.at; }, caches, stats, _variant: variant, _paintVariant: paintVariant, _lookOpts: lookOpts,
    lookOf, lampState, npcLamp, lightMask, setClip, clockHands, live: LIVE });
  V.BuildingRun = R;
})(typeof window !== "undefined" ? window : globalThis);
