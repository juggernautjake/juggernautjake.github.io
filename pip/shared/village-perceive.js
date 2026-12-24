// Perception (creator PLAN §30.2, phase C51): what each agent (a creature, a villager, the family) can sense, cheap and
// deterministic. The behaviour rules (C52) read it; until then the Test Arena draws it and the dev console shows it.
//   SIGHT    a cone (its angle and range from the profile's senses), shortened in the dark (the light at the target: the
//            room's light, its lamps; night eyes barely mind), with line of sight through the walls and doors (a wall
//            or a closed door stops it, an open door or a gap doesn't, a window lets sight through but not much sound);
//            anything within a body's length is felt in any direction
//   HEARING  every sound knows where it is: its dB at the source, −6 dB a doubling of distance past 32 px (the scales'
//            rule, Village.Scales.dbAt), a wall −20 dB, a closed door or a window −12 dB, against the agent's ears
//   SMELL    scent trails (shared/village-scent.js): Pip leaves one as he goes, food in the open smells; a nose reads
//            its cell and the way to the strongest neighbour
//   MEMORY   each agent remembers what it sensed (what, its tags, where, when, how sure, by which sense), fading over
//            its memory span (seconds for a bird, minutes for a dog, a day for a guard); its ATTENTION holds the few it
//            tracks at once, by salience (how sure, and what it's interested in)
//   REVEALS  events an agent notices: a door opening or closing, a light coming on, a box opened, something dropped,
//            something breaking (a crash), Pip holding something up
//   BUDGETS  each agent thinks at most 4 times a second, staggered by a seeded phase; at most 24 awake per area (the
//            nearest to Pip; the rest asleep until a sound reaches them or Pip comes close); the things in a 64-px
//            grid and the walls in a 32-px one, rebuilt only when they change
//
//   Village.Perceive.sensesOf(profile) → { sight, cone, hearing, smell, night, memory, attention, auto: [keys derived] }
//       (the profile's own `senses` win; the rest from its perception stat, nature, mind and temperament;
//        tools/creator/shared/formats/profile.mjs has the same function: a test keeps them equal)
//   Village.Perceive.world({ area, segs, ambient, lights, doorOpen }) · floorWorld(F, o) · yardWorld(obstacles, o)
//   Village.Perceive.trace(world, ax, ay, bx, by) → { sight, muffle (dB), through: [{ kind, id }] }
//   Village.Perceive.lightAt(world, x, y) → 0 … 1 · sightRange(senses, light) → px · hearRadius(senses, db) → px
//   Village.Perceive.create({ seed, hz, perArea, scent, worldOf(area) }) → the runtime:
//       add(id, spec) · remove(id) · setThings(fn) · sound(ev) · reveal(ev) · tick(dt) · on("notice", fn) ·
//       agent(id) · memoryOf(id) · snapshot() · things() (this tick's, each with its tag key: C52 reads them) · stats · log · t
//   Village.Perceive.install(game, o) → game.perceive: the bridge to a running game (its walls, doors, lights, things,
//       sounds and the reveals it watches for); o.drive false: the caller ticks it (the Test Arena does, on its clock)
// The game loads it for its wildlife (shared/village-wildlife.js: the meadow's rabbits, Biscuit's chase); the plan: the actor runtime (C52) brings it in.
// The Test Arena's game loads it (the dev server puts it in ?arena=1 pages), and so does the creator suite.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r2 = (v) => Math.round(v * 100) / 100;
  const YS = 1.3;   // (depth is foreshortened in the yard and on every floor: village-hearing measures dy × 1.3 too)
  const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, (by - ay) * YS);
  const angTo = (ax, ay, bx, by) => Math.atan2((by - ay) * YS, bx - ax);
  const angDiff = (a, b) => { let d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };
  const DIRS = { E: 0, SE: Math.PI / 4, S: Math.PI / 2, SW: 3 * Math.PI / 4, W: Math.PI, NW: -3 * Math.PI / 4, N: -Math.PI / 2, NE: -Math.PI / 4 };
  const faceOf = (v) => (typeof v === "number" ? v : DIRS[String(v ?? "S").toUpperCase()] ?? DIRS.S);
  const nowMs = () => { const A = root.__ARENA; return A?.nativeNow ? A.nativeNow() : typeof performance !== "undefined" ? performance.now() : Date.now(); };   // (the arena's clock runs on frames: the budget is measured on the real one)
  const dbAt = (db, px) => (V.Scales?.dbAt ? V.Scales.dbAt(db, px) : db + (px > 32 ? -6 * Math.log2(px / 32) : 0));
  function hash(seed, s) { let h = (seed >>> 0) ^ 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }

  // ============================================================================================== the senses
  const SENT = ["mindless", "instinct", "animal", "clever", "sapient", "wise"];
  const CONE = { person: 120, beast: 160, bird: 300, bug: 180, fish: 200, plant: 0, construct: 100, spirit: 240, slime: 360, elemental: 200 };
  const EARS = { person: -22, beast: -30, bird: -26, bug: -18, fish: -14, plant: 0, construct: -16, spirit: -26, slime: -12, elemental: -20 };
  const NOSE = { person: 1, beast: 8, bird: 1, bug: 5, fish: 3, plant: 0, construct: 0, spirit: 2, slime: 4, elemental: 0 };
  const MEMORY = [3, 8, 120, 300, 600, 900], ATTENTION = [1, 2, 3, 4, 5, 6];
  const SENSE_KEYS = ["sight", "cone", "hearing", "smell", "night", "memory", "attention"];
  function sensesOf(p) {
    const P = p && typeof p === "object" ? p : {}, own = P.senses && typeof P.senses === "object" ? P.senses : {};
    const nat = CONE[P.nature] != null ? P.nature : "beast", per = Number.isFinite(P.core?.perception) ? P.core.perception : 10;
    const si = Math.max(0, SENT.indexOf(P.sentience ?? "animal")), T = P.temperament ?? {}, times = P.spawn?.time ?? [];
    let memory = MEMORY[si];
    if (nat === "bird") memory = Math.min(memory, 8);
    if ((T.territoriality ?? 0) >= 75 && si >= 2) memory = 86400;   // (a guard remembers a stranger all day)
    const auto = {
      sight: nat === "plant" ? 0 : clamp(Math.round(40 + per * 10), 0, 400),
      cone: CONE[nat],
      hearing: nat === "plant" ? 0 : clamp(Math.round((EARS[nat] - (per - 10) * 0.4) * 10) / 10, -40, 0),
      smell: NOSE[nat] ? clamp(Math.round(NOSE[nat] + (per - 10) / 4), 0, 10) : 0,
      night: times.includes("night") && !times.includes("day"),
      memory, attention: ATTENTION[si],
    };
    const out = { auto: [] };
    for (const k of SENSE_KEYS) { const v = own[k]; if (k === "night" ? typeof v === "boolean" : Number.isFinite(v)) out[k] = v; else { out[k] = auto[k]; out.auto.push(k); } }
    return out;
  }
  // how far it sees with this much light at the target (0 dark … 1 bright): night eyes barely mind the dark
  const sightRange = (S, light = 1) => Math.round(S.sight * (S.night ? 0.55 + 0.45 * Math.max(light, 0.6) : 0.2 + 0.8 * clamp(light, 0, 1)));
  // how far a sound of `db` carries to these ears in the open (px): dbAt(db, r) = hearing
  const hearRadius = (S, db = -20) => (S.hearing >= 0 ? 0 : db >= S.hearing ? Math.round(32 * Math.pow(2, (db - S.hearing) / 6)) : 0);

  // ============================================================================================== the world
  // A world is one area (a floor of a building, or the yard): its segments (walls, doors, windows, solid things), the
  // light (an ambient level and the lamps) and which doors are open. Coordinates are the game's world px.
  const CELL = 32;
  function world({ area = "yard", segs = [], ambient = 1, lights = [], doorOpen = null } = {}) {
    const W = { area, segs: [], ambient, lights, doorOpen, grid: new Map(), stamp: 0 };
    for (const s of segs) addSeg(W, s);
    return W;
  }
  function addSeg(W, s) {
    if (![s.x0, s.y0, s.x1, s.y1].every(Number.isFinite)) return;
    const i = W.segs.length; W.segs.push({ kind: "wall", ...s, _m: 0 });
    const c0 = Math.floor(Math.min(s.x0, s.x1) / CELL), c1 = Math.floor(Math.max(s.x0, s.x1) / CELL), r0 = Math.floor(Math.min(s.y0, s.y1) / CELL), r1 = Math.floor(Math.max(s.y0, s.y1) / CELL);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const k = c + "," + r; (W.grid.get(k) ?? W.grid.set(k, []).get(k)).push(i); }
  }
  // the light at a point: the area's own light and each lamp's pool (its reach, its strength)
  function lightAt(W, x, y) {
    let v = W?.ambient ?? 1;
    for (const l of W?.lights ?? []) { const d = dist(l.x, l.y, x, y); if (d < (l.r ?? 50)) v += (l.k ?? 0.8) * (1 - d / (l.r ?? 50)); }
    return clamp(v, 0, 1);
  }
  // a segment crossing: the ray a → b against s (strictly between a and b; anywhere along s)
  function cross(ax, ay, bx, by, s) {
    const rx = bx - ax, ry = by - ay, sx = s.x1 - s.x0, sy = s.y1 - s.y0, den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-9) return false;
    const t = ((s.x0 - ax) * sy - (s.y0 - ay) * sx) / den, u = ((s.x0 - ax) * ry - (s.y0 - ay) * rx) / den;
    return t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6;
  }
  const MUFFLE = { wall: -20, door: -12, window: -12, solid: 0 };
  function trace(W, ax, ay, bx, by) {
    const out = { sight: true, muffle: 0, through: [] };
    if (!W || !W.segs.length) return out;
    const st = ++W.stamp, len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / (CELL / 2)));
    const seen = new Set();
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, y = ay + (by - ay) * i / n, c = Math.floor(x / CELL), r = Math.floor(y / CELL);
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) { const k = (c + dc) + "," + (r + dr); if (seen.has(k)) continue; seen.add(k);
        for (const j of W.grid.get(k) ?? []) {
          const s = W.segs[j]; if (s._m === st) continue; s._m = st;
          if (!cross(ax, ay, bx, by, s)) continue;
          if (s.kind === "door" && (s.open ?? W.doorOpen?.(s.id))) { out.through.push({ kind: "open door", id: s.id }); continue; }
          out.through.push({ kind: s.kind, id: s.id ?? null });
          if (s.kind !== "window") out.sight = false;
          out.muffle += MUFFLE[s.kind] ?? -20;
        }
      }
    }
    out.muffle = Math.max(-40, out.muffle);
    return out;
  }
  // a compiled building floor (shared/village-building.js: { W, D, walls, doors, doorways, ghosts, items, frontDoor })
  // as a world, at its origin (o.ox, o.oy: house.origin(floor)); o.doorOpen(id) → bool; the front door: o.frontOpen()
  function floorWorld(F, o = {}) {
    const ox = o.ox ?? 0, oy = o.oy ?? 0, W = F.W ?? 320, D = F.D ?? 200, segs = [];
    const S = (x0, y0, x1, y1, kind = "wall", id = null) => segs.push({ x0: ox + x0, y0: oy + y0, x1: ox + x1, y1: oy + y1, kind, id });
    // (a wall with openings cut out: [u0, u1, kind, id] along it, the rest wall)
    const cutH = (y, x0, x1, holes) => { let x = x0; for (const [a, b, kind, id] of holes.filter((q) => q[1] > x0 && q[0] < x1).sort((p, q) => p[0] - q[0])) { if (a > x) S(x, y, a, y); S(Math.max(a, x0), y, Math.min(b, x1), y, kind, id); x = Math.max(x, b); } if (x < x1) S(x, y, x1, y); };
    const backWins = (F.items ?? []).filter((it) => it.view === "back" && /win/i.test(String(it.n ?? "")) && it.y == null).map((it) => [it.x - 14, it.x + 14, "window", it.id]);
    cutH(0, 0, W, backWins);
    S(0, 0, 0, D); S(W, 0, W, D);
    const front = (F.ghosts ?? []).map((g, i) => [g.x - 20, g.x + 20, "window", "ghost" + (i + 1)]);
    if (F.frontDoor) front.push([F.frontDoor.x0, F.frontDoor.x1, "door", "front"]);
    cutH(D, 0, W, front);
    const inWins = (F.items ?? []).filter((it) => /win/i.test(String(it.n ?? "")) && it.y != null);
    for (const w of F.walls ?? []) {
      if (w.kind === "v" || (Math.abs(w.x1 - w.x0) < 0.5 && Math.abs(w.y1 - w.y0) > 0.5)) S(w.x0, Math.min(w.y0, w.y1), w.x0, Math.max(w.y0, w.y1));
      else { const y = w.y0, a = Math.min(w.x0, w.x1), b = Math.max(w.x0, w.x1); cutH(y, a, b, inWins.filter((it) => Math.abs(it.y - y) < 6).map((it) => [it.x - 12, it.x + 12, "window", it.id])); }
    }
    for (const d of F.doors ?? []) {
      if (Number.isFinite(d.hx) && Number.isFinite(d.cx)) S(d.hx, d.hy, 2 * d.cx - d.hx, 2 * d.cy - d.hy, "door", d.id);   // (a swinging door model: its leaf, shut, from the hinge across the opening)
      else if (Number.isFinite(d.x) && d.y1 > d.y0) S(d.x, d.y0, d.x, d.y1, "door", d.id);
    }
    const Wd = world({ area: o.area ?? "floor", segs, ambient: o.ambient ?? 0.7, lights: o.lights ?? [], doorOpen: (id) => (id === "front" ? Boolean(o.frontOpen?.()) : Boolean(o.doorOpen?.(id))) });
    return Wd;
  }
  // the yard: the solid things that stop sight (the house stops sound too); fences, rails and bushes don't
  const YARD_KINDS = { house: "wall", tree: "solid", woodpile: "solid", shed: "wall", barn: "wall", coop: "wall" };
  function yardWorld(obstacles = [], o = {}) {
    const segs = [];
    for (const r of obstacles) { const kind = YARD_KINDS[r.kind]; if (!kind) continue; const { x0, y0, x1, y1 } = r; segs.push({ x0, y0, x1, y1: y0, kind, id: r.id }, { x0: x1, y0, x1, y1, kind, id: r.id }, { x0, y0: y1, x1, y1, kind, id: r.id }, { x0, y0, x1: x0, y1, kind, id: r.id }); }
    return world({ area: o.area ?? "yard", segs, ambient: o.ambient ?? 1, lights: o.lights ?? [] });
  }

  // ============================================================================================== the runtime
  const NEAR = 14, MEM_MAX = 16, EVENT_LIFE = 2, THING_CELL = 64;
  const WORDS = { sight: "saw", hearing: "heard", smell: "smelled", touch: "felt" };
  function create({ seed = 1, hz = 4, perArea = 24, scent = null, worldOf = () => null, focus = "pip" } = {}) {
    const P = { t: 0, agents: new Map(), events: [], evSeq: 0, things: () => [], tickN: 0, cache: null, ev: new Map(), log: [],
      stats: { thinks: 0, rays: 0, ms: 0, maxMs: 0, frameMs: 0, awake: 0, asleep: 0, ticks: 0 } };
    const emit = (type, d) => { for (const fn of P.ev.get(type) ?? []) { try { fn(d); } catch (e) { console.warn("perceive: " + type, e); } } };
    function add(id, spec = {}) {
      const S = spec.senses ?? sensesOf(spec.profile);
      const a = { id: String(id), label: spec.label ?? String(id), x: spec.x ?? 0, y: spec.y ?? 0, face: faceOf(spec.face), area: spec.area ?? "yard", get: spec.get ?? null, self: spec.self ?? null,
        senses: S, tags: spec.tags ?? [], interests: spec.interests ?? [], smells: spec.smells ?? ["pip", "food"], mem: new Map(), attn: [],
        phase: (hash(seed, String(id)) % 1000) / 1000, next: 0, lastT: P.t, seen: P.evSeq, asleep: false, wokeUntil: 0, view: null, last: null };
      a.next = P.t + a.phase / hz;
      P.agents.set(a.id, a); return a;
    }
    const remove = (id) => P.agents.delete(String(id));
    const setThings = (fn) => { P.things = fn; };
    function pushEvent(e) {
      const ev = { id: ++P.evSeq, t: P.t, kind: "sound", area: "yard", what: "a noise", tags: [], ...e };
      P.events.push(ev);
      // (a sound wakes the sleepers it reaches)
      if (ev.db != null) for (const a of P.agents.values()) if (a.asleep && a.area === ev.area && dbAt(ev.db, dist(a.x, a.y, ev.x, ev.y)) >= a.senses.hearing) a.wokeUntil = P.t + 10;
      return ev;
    }
    const sound = (e) => pushEvent({ ...e, kind: "sound" });
    const reveal = (e) => pushEvent({ kind: "reveal", ...e });
    // the things, once a tick, bucketed per area in 64-px cells
    function thingsNow() {
      if (P.cache?.n === P.tickN) return P.cache;
      const list = (P.things() ?? []).filter((q) => q && Number.isFinite(q.x) && Number.isFinite(q.y)), grid = new Map();
      for (const q of list) { const k = (q.area ?? "yard") + "|" + Math.floor(q.x / THING_CELL) + "," + Math.floor(q.y / THING_CELL); (grid.get(k) ?? grid.set(k, []).get(k)).push(q); }
      P.cache = { n: P.tickN, list, grid };
      return P.cache;
    }
    function near(area, x, y, r) {
      const C = thingsNow(), out = [], c0 = Math.floor((x - r) / THING_CELL), c1 = Math.floor((x + r) / THING_CELL), r0 = Math.floor((y - r / YS) / THING_CELL), r1 = Math.floor((y + r / YS) / THING_CELL);
      for (let j = r0; j <= r1; j++) for (let i = c0; i <= c1; i++) for (const q of C.grid.get(area + "|" + i + "," + j) ?? []) out.push(q);
      return out;
    }
    function remember(a, key, d) {
      const m0 = a.mem.get(key), cur = m0 ? m0.sure0 * Math.max(0, 1 - (P.t - m0.t) / a.senses.memory) : 0;
      const fresh = !m0 || cur < 0.15;
      const m = { key, what: d.what, tags: d.tags ?? [], x: d.x, y: d.y, t: P.t, first: fresh ? P.t : m0.first, by: d.by, sure0: Math.max(d.sure, cur), sure: Math.max(d.sure, cur), dir: d.dir ?? null, kind: d.kind ?? null };
      a.mem.set(key, m);
      if (fresh) { const n = { agent: a.id, label: a.label, at: P.t, ...m, words: `${a.label} ${WORDS[d.by] ?? "noticed"} ${d.what}` }; a.last = n; P.log.push(n); if (P.log.length > 200) P.log.shift(); emit("notice", n); }
    }
    function think(a) {
      const S = a.senses, W = worldOf(a.area), seen = a.seen; a.lastT = P.t; a.seen = P.evSeq;
      // memory fades over its span
      for (const [k, m] of a.mem) { m.sure = m.sure0 * Math.max(0, 1 - (P.t - m.t) / S.memory); if (m.sure <= 0) a.mem.delete(k); }
      const Lhere = lightAt(W, a.x, a.y), rangeHere = sightRange(S, Lhere), maxR = Math.max(S.sight, NEAR, hearRadius(S, -14));
      // things: seen (in the cone, in range for the light at them, nothing in between), felt (within a body), heard (their own noise)
      for (const q of near(a.area, a.x, a.y, maxR)) {
        if (q.id === a.id || q.id === a.self) continue;   // (itself, as the game lists it)
        const d = dist(a.x, a.y, q.x, q.y), inCone = S.cone >= 360 || angDiff(angTo(a.x, a.y, q.x, q.y), a.face) <= (S.cone * Math.PI / 180) / 2;
        const range = sightRange(S, lightAt(W, q.x, q.y)), canSee = S.sight > 0 && inCone && d <= range, felt = d <= NEAR, hr = q.noise != null ? hearRadius(S, q.noise) : 0;
        if (!canSee && !felt && d > hr) continue;
        const tr = trace(W, a.x, a.y, q.x, q.y); P.stats.rays++;
        if ((canSee || felt) && tr.sight) remember(a, "thing:" + q.id, { what: q.what ?? q.id, tags: q.tags, x: q.x, y: q.y, by: canSee ? "sight" : "touch", sure: felt ? 1 : r2(1 - 0.6 * d / Math.max(1, range)) });
        else if (q.noise != null && dbAt(q.noise + tr.muffle, d) >= S.hearing) remember(a, "thing:" + q.id, { what: q.what ?? q.id, tags: q.tags, x: q.x, y: q.y, by: "hearing", sure: r2(clamp(0.4 + (dbAt(q.noise + tr.muffle, d) - S.hearing) / 12, 0.3, 0.9)) });
        if (q.holding && canSee && tr.sight) remember(a, "holding:" + q.id, { what: `${q.what ?? q.id} holding ${q.holding.what}`, tags: q.holding.tags ?? [], x: q.x, y: q.y, by: "sight", kind: "hold", sure: r2(1 - 0.6 * d / Math.max(1, range)) });
      }
      // the events since it last thought: heard (their dB through the walls) and, for a reveal, seen
      for (const e of P.events) {
        if (e.id <= seen || e.area !== a.area || e.by === a.id) continue;
        const d = dist(a.x, a.y, e.x, e.y); let tr = null;
        const T = () => (tr ??= (P.stats.rays++, trace(W, a.x, a.y, e.x, e.y)));
        let by = null, sure = 0;
        if (e.db != null && S.hearing < 0 && d <= hearRadius(S, e.db) + 1) { const at = dbAt(e.db + T().muffle, d); if (at >= S.hearing) { by = "hearing"; sure = r2(clamp(0.5 + (at - S.hearing) / 12, 0.3, 1)); } }
        if (e.kind !== "sound" && S.sight > 0) {
          const inCone = S.cone >= 360 || angDiff(angTo(a.x, a.y, e.x, e.y), a.face) <= (S.cone * Math.PI / 180) / 2;
          if (inCone && d <= sightRange(S, lightAt(W, e.x, e.y)) && T().sight) { const s2 = r2(1 - 0.5 * d / Math.max(1, S.sight)); if (s2 >= sure) { by = "sight"; sure = s2; } }
        }
        if (by) remember(a, "event:" + e.id, { what: e.what, tags: e.tags, x: e.x, y: e.y, by, sure, kind: e.kind });
      }
      // smell: the strongest trail it's after, and the way to it
      if (S.smell > 0 && scent) {
        const s = scent.sniff(a.smells, a.x, a.y, a.area, { reach: 2 }), thr = 0.05 + 4.5 * Math.pow(1 - S.smell / 10, 2);   // (a dog's nose 0.05; a person's 3.7: only what's right under it)
        if (s && s.k >= thr) remember(a, "scent:" + s.tag, { what: s.tag === "pip" ? "Pip's trail" : `a trail (${s.tag})`, tags: [s.tag], x: s.x, y: s.y, by: "smell", dir: { dx: s.dx, dy: s.dy }, sure: r2(clamp(s.k / (thr * 4), 0.2, 1)) });
      }
      // attention: the few it tracks, by salience (how sure; more for what it's interested in; a fresh one a little more)
      const sal = (m) => m.sure * (1 + (m.tags ?? []).some((g) => a.interests.includes(g)) * 1) + (P.t - m.first < 1 ? 0.25 : 0);
      const all = [...a.mem.values()].sort((p, q) => sal(q) - sal(p) || (p.key < q.key ? -1 : 1));
      for (const m of all.slice(MEM_MAX)) a.mem.delete(m.key);
      a.attn = all.slice(0, S.attention).map((m) => m.key);
      a.view = { x: a.x, y: a.y, face: a.face, cone: S.cone, range: rangeHere, sight: S.sight, light: r2(Lhere), hearR: hearRadius(S, -20), night: S.night };
      P.stats.thinks++;
    }
    function tick(dt = 1 / 60) {
      const m0 = nowMs(); P.t = Math.round((P.t + dt) * 1e6) / 1e6; P.tickN++; P.stats.ticks++;
      scent?.tick(dt);
      for (const a of P.agents.values()) if (a.get) { const g = a.get(); if (g) { if (Number.isFinite(g.x)) a.x = g.x; if (Number.isFinite(g.y)) a.y = g.y; if (g.face != null) a.face = faceOf(g.face); if (g.area) a.area = g.area; } }
      // the budget: at most perArea awake in each area, the nearest to the focus (Pip); a woken one stays up 10 s
      // (sorted only when an area has more than its budget, and then four times a second)
      const byArea = new Map();
      for (const a of P.agents.values()) (byArea.get(a.area) ?? byArea.set(a.area, []).get(a.area)).push(a);
      let awake = 0, asleep = 0;
      const over = [...byArea.values()].some((L) => L.length > perArea), fq = over && (P.tickN % 15 === 1 || !P.fq) ? (P.fq = thingsNow().list.find((q) => q.id === focus) ?? null) : P.fq;
      for (const [area, L] of byArea) {
        if (L.length <= perArea) { for (const a of L) { if (a.asleep) { a.asleep = false; a.lastT = P.t; } awake++; } continue; }
        if (P.tickN % 15 !== 1 && !L.some((a) => a.asleep && a.wokeUntil > P.t)) { for (const a of L) { if (a.asleep) asleep++; else awake++; } continue; }
        const key = (a) => (fq && fq.area === area ? dist(a.x, a.y, fq.x, fq.y) : 0);
        L.sort((p, q) => key(p) - key(q) || (p.id < q.id ? -1 : 1));
        L.forEach((a, i) => { const was = a.asleep; a.asleep = i >= perArea && a.wokeUntil <= P.t && !(fq && fq.area === area && dist(a.x, a.y, fq.x, fq.y) < a.senses.sight * 0.5); if (was && !a.asleep) a.lastT = P.t; if (a.asleep) asleep++; else awake++; });
      }
      const due = [...P.agents.values()].filter((a) => !a.asleep && a.next <= P.t + 1e-9).sort((p, q) => (p.id < q.id ? -1 : 1));
      for (const a of due) { think(a); a.next += 1 / hz; if (a.next <= P.t) a.next = P.t + a.phase / hz + 1e-6; }
      if (P.events.length) P.events = P.events.filter((e) => P.t - e.t < EVENT_LIFE);
      const ms = nowMs() - m0; Object.assign(P.stats, { awake, asleep, frameMs: ms, ms: P.stats.ms * 0.95 + ms * 0.05, maxMs: Math.max(P.stats.maxMs * 0.999, ms) });
    }
    const memoryOf = (id) => { const a = P.agents.get(String(id)); return a ? [...a.mem.values()].sort((p, q) => q.sure - p.sure).map((m) => ({ ...m, age: r2(P.t - m.t), tracked: a.attn.includes(m.key) })) : []; };
    function snapshot() {
      return {
        t: P.t,
        agents: [...P.agents.values()].map((a) => ({ id: a.id, label: a.label, x: a.x, y: a.y, area: a.area, face: a.face, asleep: a.asleep, senses: { ...a.senses, auto: undefined }, view: a.view, last: a.last ? { words: a.last.words, by: a.last.by, at: a.last.at, x: a.last.x, y: a.last.y } : null,
          attn: a.attn.map((k) => a.mem.get(k)).filter(Boolean).map((m) => ({ key: m.key, what: m.what, by: m.by, sure: r2(m.sure), x: m.x, y: m.y, age: r2(P.t - m.t), kind: m.kind })) })),
        events: P.events.map((e) => ({ id: e.id, kind: e.kind, what: e.what, x: e.x, y: e.y, area: e.area, age: r2(P.t - e.t), db: e.db ?? null })),
        stats: { ...P.stats },
      };
    }
    return { add, remove, setThings, sound, reveal, tick, snapshot, memoryOf, on: (type, fn) => { (P.ev.get(type) ?? P.ev.set(type, new Set()).get(type)).add(fn); return () => P.ev.get(type)?.delete(fn); },
      agent: (id) => P.agents.get(String(id)) ?? null, agents: () => [...P.agents.values()], things: () => thingsNow().list, get t() { return P.t; }, get stats() { return P.stats; }, get log() { return P.log; }, scent, think };
  }

  // ============================================================================================== the bridge to a game
  // The noise each sound makes at its source (the scales' noise anchors: a whack −22, a door −20, the bell −16, thunder
  // −9); the small soft ones (village-hearing's SOFT) quieter; anything else in the middle.
  const NOISE = { door: -20, latch: -24, thunder: -9, bell: -16, arf: -14, howl: -12, rooster: -14, whack: -22, crash: -10, catfight: -18, owl: -22, gust: -26 };
  const noiseOf = (name) => NOISE[name] ?? (V.Hearing?.SOFT?.has?.(name) ? -34 : -26);
  function install(game, o = {}) {
    if (!game?.vil || !game.pc) return null;
    if (game.perceive && !o.fresh) return game.perceive;
    const vil = game.vil, pc = game.pc, house = game.house, L = vil.L;
    const scent = V.Scent?.create?.({ cell: 16, half: o.scentHalf ?? 20 }) ?? null;
    const OX = 4000, OYS = [4000, 4400, 4800];
    const areaOf = (x, y) => { if (!house || x <= OX - 300) return "yard"; const f = OYS[2] != null && y >= OYS[2] - 60 && house.FLOORS?.[2] ? 2 : y >= OYS[1] - 60 ? 1 : 0; return "f" + f; };
    const dark = () => vil.clock?.st?.dark ?? 0;
    const worlds = new Map(); let navV = null;
    function worldOf(area) {
      let W = worlds.get(area);
      if (area === "yard") {
        const v = vil.nav?.version ?? 0;
        if (!W || navV !== v) { navV = v; W = yardWorld(vil.nav?.obstacles?.() ?? [], { area }); worlds.set(area, W); }
        W.ambient = 1 - 0.85 * dark();
        return W;
      }
      const f = +area.slice(1), F = house?.FLOORS?.[f]; if (!F) return null;
      if (!W) { const og = house.origin(f); W = floorWorld(F, { area, ox: og.x, oy: og.y, doorOpen: (id) => house.doorOpen?.(id), frontOpen: () => (vil.house?.door ?? 0) > 0.5 }); worlds.set(area, W); }
      W.ambient = 0.12 + 0.58 * (1 - dark());
      if (W._litT !== P.t) { W._litT = P.t; try { W.lights = (house.lights?.(f) ?? []).map((l) => ({ x: l.x, y: l.y, r: (l.r ?? 50) * 1.4, k: Math.min(1, (l.k ?? 0.8)) })); } catch { W.lights = []; } }
      return W;
    }
    const P = create({ seed: o.seed ?? 1, hz: o.hz ?? 4, perArea: o.perArea ?? 24, scent, worldOf });
    const kind = (q) => (V.Inventory?.ITEMS?.[q] ? "a " + q : q);
    // the things: Pip (his steps make noise as he walks or runs), the family and the cast, the loose things in the world
    let pcLast = { x: pc.x, y: pc.y };
    P.setThings(() => {
      const out = [], s = game.s ?? 1;
      const pa = areaOf(pc.x, pc.y), sp = Math.hypot(pc.x - pcLast.x, pc.y - pcLast.y) * 60 / s;
      out.push({ id: "pip", key: "char:pip", dir: pc.dir, x: pc.x, y: pc.y, area: pa, tags: ["pip", "person"], what: "Pip", noise: sp > 70 ? -24 : sp > 8 ? -32 : null, holding: pc.carrying ? { what: kind(pc.carrying.kind), tags: [pc.carrying.kind] } : null });
      for (const n of Object.values(vil.npcs ?? {})) if (n && n.visible !== false && Number.isFinite(n.x) && !(n.inside && !o.indoorsSim)) out.push({ id: n.id, key: n.cast ? null : "char:" + n.id, noise: n.act === "run" ? -26 : n.act === "walk" ? -34 : null, x: n.x, y: n.y, area: areaOf(n.x, n.y), tags: [n.id, n.cast ? "person" : /biscuit|patches|soot/.test(n.id) ? "animal" : "person"], what: n.name ?? n.id.charAt(0).toUpperCase() + n.id.slice(1) });
      for (const q of game.world?.all?.() ?? []) if (!q.held && Number.isFinite(q.x) && q.kind !== "arena_target" && q.kind !== "dummy") out.push({ id: "w:" + q.id, key: "item:" + q.kind, kind: q.kind, x: q.x, y: q.y, area: areaOf(q.x, q.y), tags: [q.kind, ...(/apple|pear|berry|bread|pie|carrot/.test(q.kind) ? ["food"] : [])], what: kind(q.kind) });
      // (C52: the creatures in the world, Village.Creatures: a moving one rustles)
      for (const p of V.Creatures?.props?.() ?? []) out.push({ id: p.id, key: "prop:" + p.kind, kind: p.kind, x: p.x, y: p.y, area: areaOf(p.x, p.y), tags: p.tags, what: p.what });   // (C53: a test prop, the arena's lever)
      for (const c of V.Creatures?.list?.(game) ?? []) if (c.visible !== false && Number.isFinite(c.x)) out.push({ id: c.id, key: "creature:" + c.ref, x: c.x, y: c.y, area: areaOf(c.x, c.y), tags: c.tags ?? [], what: c.name ?? c.ref, noise: c.moving ? (c.running ? -28 : -36) : null });
      return out;
    });
    // the reveals it watches for (no hooks in the game's files: it compares what it saw last tick)
    const was = { doors: {}, front: vil.house?.door ?? 0, carrying: pc.carrying ?? null };
    const unsub = [];
    if (V.Damage?.on) unsub.push(V.Damage.on("obj.broken", (d) => {
      try { const T = V.Damage.target?.(d.key), f = T?.slot ?? house?.floor ?? 0, og = house?.origin?.(f) ?? { x: 0, y: 0 }; const x = og.x + (T?.g?.x ?? 0), y = og.y + (T?.g?.y ?? 0); P.reveal({ kind: "crash", what: "something breaking", tags: ["crash", d.material ?? "thing"], x, y, area: "f" + f, db: -10 }); } catch { /* */ }
    }));
    const audio = game.audio, sfx0 = audio?.sfx;
    if (sfx0 && o.sounds !== false) { audio.sfx = function (name, at, ...rest) { try { if (at && Number.isFinite(at.x) && Number.isFinite(at.y) && name !== "door" && name !== "latch") P.sound({ x: at.x, y: at.y, area: areaOf(at.x, at.y), db: noiseOf(name), what: `a sound (${name})`, name, tags: ["sound", name] }); } catch { /* */ } return sfx0.call(this, name, at, ...rest); }; unsub.push(() => { audio.sfx = sfx0; }); }
    const st = game.storage, open0 = st?.open;
    if (open0) { st.open = function (ref, ...rest) { try { P.reveal({ kind: "open", what: "a box being opened", tags: ["open", "container"], x: pc.x, y: pc.y, area: areaOf(pc.x, pc.y), db: -28 }); } catch { /* */ } return open0.call(this, ref, ...rest); }; unsub.push(() => { st.open = open0; }); }
    let lightKeys = null, lightT = 0, foodT = 0;
    function watch(dt) {
      // the doors (each floor's) and the front door (heard in the yard and on the ground floor)
      for (const [f, F] of (house?.FLOORS ?? []).entries()) { if (!F) continue; const og = house.origin(f);
        for (const d of F.doors ?? []) { const k = house.doorK?.(d.id) ?? 0, k0 = was.doors[d.id] ?? k; was.doors[d.id] = k;
          if ((k0 < 0.5) !== (k < 0.5)) P.reveal({ kind: "door", what: k >= 0.5 ? "a door opening" : "a door closing", tags: ["door", k >= 0.5 ? "open" : "shut"], x: og.x + (d.cx ?? d.x), y: og.y + (d.cy ?? (d.y0 + d.y1) / 2), area: "f" + f, db: k >= 0.5 ? -20 : -22 }); } }
      const fd = vil.house?.door ?? 0;
      if ((was.front < 0.5) !== (fd < 0.5)) { const op = fd >= 0.5, e = { kind: "door", what: op ? "the front door opening" : "the front door closing", tags: ["door", op ? "open" : "shut"], db: op ? -20 : -22 };
        if (L?.doorPt) P.reveal({ ...e, x: L.doorPt.x, y: L.doorPt.y + 1, area: "yard" });   // (on the porch boards, just in front of the cottage's wall)
        const G = house?.FLOORS?.[0]; if (G?.frontDoor) { const og = house.origin(0); P.reveal({ ...e, x: og.x + G.frontDoor.x, y: og.y + G.D - 2, area: "f0" }); } }
      was.front = fd;
      // Pip holding something up, or putting it down
      const c = pc.carrying ?? null;
      if (c !== was.carrying) { const pa = areaOf(pc.x, pc.y);
        if (c) P.reveal({ kind: "hold", what: `Pip holding up ${kind(c.kind)}`, tags: ["hold", c.kind], x: pc.x, y: pc.y, area: pa, by: "pip" });
        else if (was.carrying && !was.carrying.held) P.reveal({ kind: "drop", what: `${kind(was.carrying.kind)} put down`, tags: ["drop", was.carrying.kind], x: was.carrying.x ?? pc.x, y: was.carrying.y ?? pc.y, area: pa, db: -30, by: "pip" });
        was.carrying = c; }
      // a light coming on (Pip's floor, twice a second)
      lightT += dt;
      if (house?.inside && lightT >= 0.5) { lightT = 0; const f = house.floor ?? 0; let ls = []; try { ls = house.lights?.(f) ?? []; } catch { /* */ }
        const keys = new Set(ls.filter((l) => l.flame || l.fire).map((l) => Math.round(l.x / 4) + "," + Math.round(l.y / 4)));
        if (lightKeys?.f === f) for (const k of keys) if (!lightKeys.k.has(k)) { const [x, y] = k.split(",").map((v) => +v * 4); P.reveal({ kind: "light", what: "a light coming on", tags: ["light"], x, y, area: "f" + f }); }
        lightKeys = { f, k: keys }; }
      // scent: Pip's trail as he goes, food in the open
      if (scent) { const pa = areaOf(pc.x, pc.y), moved = Math.hypot(pc.x - pcLast.x, pc.y - pcLast.y) > 0.05; scent.trail("pip", pc.x, pc.y, dt, moved ? 1 : 0.3, pa);
        if ((foodT += dt) >= 0.1) { for (const q of game.world?.all?.() ?? []) if (!q.held && /apple|pear|berry|bread|pie|carrot/.test(q.kind)) scent.trail("food", q.x, q.y, foodT, 0.25, areaOf(q.x, q.y)); foodT = 0; } }
    }
    function tick(dt = 1 / 60) { watch(dt); P.tick(dt); pcLast = { x: pc.x, y: pc.y }; }
    // agents: a game NPC by id (its own position and facing), or anything with get()
    function addAgent(id, spec = {}) {
      const n = spec.npc ?? vil.npcs?.[id] ?? null, get = spec.get ?? (n ? () => ({ x: n.x, y: n.y, face: n.look ?? n.dir, area: areaOf(n.x, n.y) }) : null);
      const g0 = get?.() ?? {};
      return P.add(id, { ...spec, ...g0, get, self: n?.id ?? null, label: spec.label ?? n?.name ?? id });
    }
    let raf = 0;
    if (o.drive !== false && typeof requestAnimationFrame === "function") { let last = null; const loop = (ts) => { const dt = last == null ? 1 / 60 : Math.min(0.1, (ts - last) / 1000); last = ts; try { tick(dt); } catch (e) { console.warn("perceive", e); } raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); }
    const api = { sys: P, scent, tick, add: addAgent, remove: P.remove, snapshot: P.snapshot, memoryOf: P.memoryOf, on: P.on, areaOf, worldOf, sound: P.sound, reveal: P.reveal,
      clap: (x = pc.x, y = pc.y) => P.sound({ x, y, area: areaOf(x, y), db: -14, what: "a clap", tags: ["sound", "clap"], by: "pip" }),
      stop() { if (raf) cancelAnimationFrame(raf); raf = 0; for (const u of unsub.splice(0)) { try { u(); } catch { /* */ } } if (game.perceive === api) game.perceive = null; } };
    game.perceive = api;
    return api;
  }

  // ---- the dev console (devconsole.js reads Village.DevCommands): perceive on | off | watch <id> | <id> | stats | clap
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("perceive", { help: "perceive [on | off | watch <npc> | <id> | stats | clap] — perception (creator C51): who senses what, and how sure", run(a) {
      const sub = (a[0] ?? "").toLowerCase(), Pc = G?.perceive;
      if (sub === "on") { const p = install(G, { drive: true }); if (!p) return [err("perception needs the game running")]; for (const id of ["biscuit", "mom", "grandpip"]) if (G.vil.npcs?.[id] && !p.sys.agent(id)) p.add(id, { profile: V.ProfilesData?.[id] ?? { nature: id === "biscuit" ? "beast" : "person", sentience: id === "biscuit" ? "animal" : "sapient" } }); return [ok(`perception on: ${p.sys.agents().length} watching (Biscuit, Mom, GrandPip)`)]; }
      if (!Pc) return [dim('perception is off: "perceive on" starts it (the Test Arena has it on)')];
      if (sub === "off") { Pc.stop(); return [ok("perception off")]; }
      if (sub === "clap") { Pc.clap(); return [ok("a clap at Pip (−14 dB)")]; }
      if (sub === "watch") { const id = a[1]; if (!G.vil.npcs?.[id]) return [err(`no one called "${id ?? ""}" (biscuit, mom, grandpip…)`)]; Pc.add(id, { profile: { nature: id === "biscuit" ? "beast" : "person", sentience: id === "biscuit" ? "animal" : "sapient" } }); return [ok(`${id} is watching`)]; }
      if (sub === "stats" || !sub) { const s = Pc.sys.stats; return [ok(`${Pc.sys.agents().length} agent(s): ${s.awake} awake, ${s.asleep} asleep · ${s.ms.toFixed(3)} ms a frame (worst ${s.maxMs.toFixed(3)}) · ${s.rays} rays · ${s.thinks} thinks`), ...Pc.sys.agents().map((q) => dim(`${q.id}: sight ${q.senses.sight} px (${q.senses.cone}°), hearing ${q.senses.hearing} dB, smell ${q.senses.smell}${q.asleep ? " · asleep" : ""}${q.last ? " · last: " + q.last.words : ""}`))]; }
      const m = Pc.memoryOf(sub); if (!Pc.sys.agent(sub)) return [err(`"${sub}" isn't watching (perceive watch ${sub})`)];
      return m.length ? m.map((q) => (q.tracked ? ok : dim)(`${WORDS[q.by] ?? q.by} ${q.what} · sure ${q.sure.toFixed(2)} · ${q.age.toFixed(1)} s ago${q.tracked ? " · tracking" : ""}`)) : [dim(`${sub} hasn't noticed anything yet`)];
    } });
  });

  const Perceive = { sensesOf, sightRange, hearRadius, lightAt, trace, world, floorWorld, yardWorld, create, install, noiseOf, SENSE_KEYS, DIRS, YS, NEAR };
  V.Perceive = Perceive;
  if (typeof module !== "undefined" && module.exports) module.exports = Perceive;
})(typeof window !== "undefined" ? window : globalThis);
