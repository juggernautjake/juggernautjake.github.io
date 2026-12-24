// The spawn rules (creator PLAN §29.3 / §32.6, phase C50.4): where, when and how many of a creature appear. A rule is the
// `spawn` of a "pip-profile" (tools/creator/shared/formats/profile.mjs):
//   { where: [tags of the place: a building type, a room kind, a yard area: "barn", "cave", "room:cellar", "pond"],
//     time: [dawn · day · dusk · night], weather: [clear · cloud · rain · snow · storm · fog],
//     season: [spring · summer · autumn · winter], group: [fewest, most], cap (the most in one area), chance (0–1) }
// An empty list means "any". Pure and deterministic (a seed in, the same answer out): no DOM, no clock of its own.
//   Village.Spawn.timeOf(hour)                       → dawn | day | dusk | night
//   Village.Spawn.normalise(rule)                    → the rule with its defaults
//   Village.Spawn.fits(rule, ctx)                    → { ok, why: [what didn't fit] }   ctx = { tags, time | hour, weather, season }
//   Village.Spawn.roll(entries, ctx, o)              → [{ id, n }]: who appears in one area this time
//       entries = [{ id, spawn, danger? }]; o = { seed, present: { id: how many are here already }, budget (12: §29.7's
//       "at most 12 active creatures per floor or yard area"), maxDanger }; each entry's cap counts the ones present
//   Village.Spawn.forPlace(entries, place)           → [{ id, where, why }]: the Builder's read (§29.7): who would live in a
//       building of this type with these rooms, within the danger it asks for (place = { type, rooms: [kinds], danger
//       (the most: 2 before Highmere), gated })
// The game loads it for its wildlife (shared/village-wildlife.js: the meadow's rabbits, Biscuit's chase); the plan: the actor runtime (C52) and ambient life
// (C66.5) bring it in; the creator suite loads it with the Creature editor and the Builder, and the tests in Node.
(function (root) {
  "use strict";
  const TIMES = ["dawn", "day", "dusk", "night"], WEATHERS = ["clear", "cloud", "rain", "snow", "storm", "fog"], SEASONS = ["spring", "summer", "autumn", "winter"];
  // the places a rule names (any other tag works too); tools/creator/shared/formats/profile.mjs keeps the same list
  const HABITATS = ["yard", "garden", "meadow", "woods", "pond", "fence", "barn", "coop", "cellar", "attic", "kitchen", "house", "cave", "dungeon", "tower", "tavern", "palace", "ruin", "road"];
  const BUDGET = 12, GATE_DANGER = 3, OPEN_DANGER = 2;
  const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x) : []);
  function normalise(rule) {
    const r = rule && typeof rule === "object" ? rule : {};
    const g = Array.isArray(r.group) && r.group.length === 2 ? [Math.max(1, r.group[0] | 0), Math.max(1, r.group[1] | 0)] : [1, 1];
    if (g[0] > g[1]) g.reverse();
    return { where: list(r.where), time: list(r.time), weather: list(r.weather), season: list(r.season), group: g, cap: Number.isFinite(r.cap) ? Math.max(0, r.cap | 0) : g[1], chance: Number.isFinite(r.chance) ? Math.max(0, Math.min(1, r.chance)) : 1 };
  }
  function timeOf(hour) { const h = ((+hour % 24) + 24) % 24; return h >= 5 && h < 7 ? "dawn" : h >= 7 && h < 18 ? "day" : h >= 18 && h < 20.5 ? "dusk" : "night"; }
  // a place's tag matches a rule's word: "cellar" matches "cellar", "room:cellar" and "keg_cellar"; "room:cellar" only itself
  const tagHit = (want, tags) => tags.some((t) => t === want || t.split(":").pop() === want || (!want.includes(":") && t.split(/[:_]/).pop() === want));
  function fits(rule, ctx) {
    const r = normalise(rule), c = ctx || {}, why = [], tags = list(c.tags), time = c.time || (c.hour != null ? timeOf(c.hour) : null);
    if (r.where.length && !r.where.some((w) => tagHit(w, tags))) why.push("not here (it lives in " + r.where.join(", ") + ")");
    if (r.time.length && time && !r.time.includes(time)) why.push("not at " + time);
    if (r.weather.length && c.weather && !r.weather.includes(c.weather)) why.push("not in " + c.weather);
    if (r.season.length && c.season && !r.season.includes(c.season)) why.push("not in " + c.season);
    if (r.cap === 0) why.push("its cap is 0");
    return { ok: !why.length, why };
  }
  // a small seeded generator (mulberry32): the same seed rolls the same
  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function roll(entries, ctx, o) {
    const opt = o || {}, R = rng(opt.seed != null ? opt.seed : 1), present = opt.present || {}, out = [];
    let room = Math.max(0, (opt.budget != null ? opt.budget : BUDGET) - Object.values(present).reduce((s, n) => s + (+n || 0), 0));
    for (const e of entries || []) {
      if (!e || !e.id || !e.spawn) continue;
      if (opt.maxDanger != null && (e.danger || 0) > opt.maxDanger) continue;
      const r = normalise(e.spawn); if (!fits(r, ctx).ok) continue;
      if (R() >= r.chance) continue;
      const left = Math.min(r.cap - (present[e.id] || 0), room); if (left <= 0) continue;
      const want = r.group[0] + Math.floor(R() * (r.group[1] - r.group[0] + 1)), n = Math.min(want, left);
      if (n > 0) { out.push({ id: e.id, n }); room -= n; }
    }
    return out;
  }
  function forPlace(entries, place) {
    const p = place || {}, tags = [p.type, ...list(p.rooms), ...list(p.rooms).map((k) => "room:" + k), ...list(p.tags)].filter(Boolean);
    const most = p.danger != null ? p.danger : p.gated ? 6 : OPEN_DANGER, out = [];
    for (const e of entries || []) {
      if (!e || !e.id || !e.spawn) continue;
      const r = normalise(e.spawn), d = e.danger || 0;
      if (!r.where.length || r.cap === 0) continue;
      const hit = r.where.filter((w) => tagHit(w, tags)); if (!hit.length) continue;
      if (d > most) continue;
      if (d >= GATE_DANGER && !p.gated) continue;
      out.push({ id: e.id, where: hit, why: "lives in " + hit.join(", ") + (r.group[1] > 1 ? ", " + r.group[0] + "–" + r.group[1] + " at a time" : "") + ", up to " + r.cap });
    }
    return out;
  }
  const Spawn = { TIMES, WEATHERS, SEASONS, HABITATS, BUDGET, normalise, timeOf, fits, roll, forPlace, rng };
  root.Village = root.Village || {};
  root.Village.Spawn = Spawn;
  if (typeof module !== "undefined" && module.exports) module.exports = Spawn;
})(typeof window !== "undefined" ? window : globalThis);
