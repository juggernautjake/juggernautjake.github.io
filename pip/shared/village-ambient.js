// Ambient life on the farm (creator PLAN §32.6, phase C66.5): who comes and goes by themselves, from the zone's spawn
// table (assets/spawns/homestead.json, "pip-spawns", bundled in shared/village-ambient-data.js). One zone until C64.1's
// zones: the whole farm.
//   THE TABLE   each entry: a creature (or one of the farm's own critters), its density in the places it lives (a tag
//               expression over the farm's places: "garden | woodpile | yard"), a cap, its time of day, seasons, weather,
//               its behaviour template and how it leaves. The farm's own butterflies, fireflies and songbirds
//               (village-core.js) and the meadow's rabbits (village-wildlife.js) keep their own code: they're listed
//               (owner: core / wildlife) so the table and "simulate an hour" show everything, and never run from here.
//   PLACES      from the layout: the garden, the woodpile, the yard, the back meadow, the fences, the road; and the map's
//               painted areas (the Yard room's Life tool: maps/homestead.json ambient.cells, an entry's own patches with
//               their own density, 1–3)
//   DECOR       what the table runs itself (today the garden beetle and the little yard bird: creatures that already
//               exist, drawn by the creature rig in 3D and its twin in 2D) are cheap "decor agents": they wander their
//               patch with no perception at all, ≤ 40 in the zone, separate from the 24 perceiving agents (O83)
//   WAKING      Pip within 120 px (wakeRange): one becomes a full agent on perception (C51) and its own rules (C52): a
//               bird scatters from Pip, Biscuit or the cats; a beetle trundles up to see what Pip is. Pip gone past 150
//               px: back to decor. A bird that has scattered flies off and is gone. Nothing is ever caught or hurt
//   QUIET       never while a cutscene, a data scene or the story runs, never while Pip is indoors (they're hidden and
//               nothing ticks), and only once the farm has been quiet for 20 s outdoors: the story and the golden
//               pictures are as they were. Its own seeded random numbers: it never draws on Math.random
//   game.ambient = { on, table, places(), plan(), list(), spawn(id, n), clear(), stats, log, ctx(), seed }
//   Village.Ambient.{ placesOf, match, fits, plan, simulate, ctxOf, seasonOf } (pure: the Yard room's Life tool and the
//   tests use them)   dev console: ambient [on | off | stats | spawn <entry> [n] | clear]
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const TIMES = ["dawn", "day", "dusk", "night"], WARM = 20, WAKE_OUT = 30;
  function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------------------------------------------------------------------------------------------- the farm's places
  // { tags, x0, x1, y0, y1, weight? (a painted patch's density), entry? (a patch painted for one entry) }
  function placesOf(L) {
    if (!L?.bounds) return [];
    const s = L.s ?? 1, out = [], R = (tags, x0, x1, y0, y1, o = {}) => { if ([x0, x1, y0, y1].every(Number.isFinite) && x1 > x0 && y1 > y0) out.push({ tags, x0, x1, y0, y1, ...o }); };
    const G = L.garden, Y = L.yard, Bd = L.bounds;
    if (G) R(["garden", "flowerbed", "soil"], G.x0, G.x1, G.y0, G.y1 + 6 * s);
    if (Y) R(["yard", "grass"], Y.x0, Y.x1, Y.y0, Y.y1);
    if (L.house && L.road && Number.isFinite(L.backY)) R(["meadow", "grass", "long-grass"], L.house.x1 + 40 * s, Bd.x1 - 18 * s, L.road.y1 + 14 * s, L.backY - 20 * s);
    for (const b of L.backYard ?? []) if (/woodpile/.test(b.n)) R(["woodpile", "wood"], b.x - (b.w ?? 30) / 2 - 10 * s, b.x + (b.w ?? 30) / 2 + 10 * s, b.y + 2 * s, b.y + 16 * s);
    const F = L.fence; if (F && Number.isFinite(F.x)) R(["fence", "fence-top"], F.x - 3 * s, (F.x1 ?? F.x) + 3 * s, (F.yB ?? F.y1) - 3 * s, (F.yB ?? F.y1) + 3 * s);
    const RF = L.road?.fence; if (RF) R(["fence", "fence-top"], RF.x0, RF.x1, RF.y - 3 * s, RF.y + 3 * s);
    if (L.road) R(["road"], L.road.x0, L.road.x1, L.road.y0, L.road.y1);
    for (const p of V.Terrain?.placesOf?.(L) ?? []) out.push(p);   // (C65: the water and its edge: "water", "water-edge", "bank")
    // (the Life tool's painted patches: an entry's own, at their own density)
    const A = L.ambient; if (A?.cells) for (const [id, cells] of Object.entries(A.cells)) for (const [k, w] of Object.entries(cells ?? {})) {
      const [cx, cy] = k.split(",").map(Number); if (!Number.isFinite(cx) || !Number.isFinite(cy)) continue;
      R(["painted"], cx * A.cell, (cx + 1) * A.cell, cy * A.cell, (cy + 1) * A.cell, { entry: id, weight: clamp(Number(w) || 1, 1, 3) });
    }
    return out;
  }
  // a tag expression over a place's tags: "a | b" (either), "a & b" (both), "!a" (not); & binds tighter than |
  function match(expr, tags) {
    const T = new Set(tags ?? []);
    return String(expr ?? "").split("|").some((alt) => { const terms = alt.split("&").map((x) => x.trim()).filter(Boolean); return terms.length > 0 && terms.every((t) => (t[0] === "!" ? !T.has(t.slice(1).trim()) : T.has(t))); });
  }
  const has = (list, v) => !Array.isArray(list) || !list.length || v == null || list.includes(v);
  function fits(e, ctx = {}) {
    const why = [];
    if (!has(e.time, ctx.time)) why.push("not at " + ctx.time);
    if (!has(e.season, ctx.season)) why.push("not in " + ctx.season);
    if (!has(e.weather, ctx.weather)) why.push("not in " + ctx.weather);
    if (!(e.cap > 0)) why.push("its cap is 0");
    return { ok: !why.length, why };
  }
  const areaOf = (p) => (p.x1 - p.x0) * (p.y1 - p.y0);
  // how many of each entry now: density × its places' area (per 100 × 100 px, at the layout's scale), within its group
  // and its cap; the decor agents all together within the zone's decorCap (the bigger wants trimmed first)
  function plan(table, ctx, places, o = {}) {
    const s = o.s ?? 1, U = 1e4 * s * s, out = [];
    for (const e of table?.entries ?? []) {
      const f = fits(e, ctx), painted = places.filter((p) => p.entry === e.id), mine = painted.length ? painted : places.filter((p) => !p.entry && match(e.where, p.tags));   // (painted patches, where there are any, are where it lives)
      const area = mine.reduce((a, p) => a + areaOf(p) * (p.weight ?? 1), 0);
      const g = Array.isArray(e.group) ? e.group : [1, 1];
      let want = f.ok && area > 0 ? clamp(Math.round((e.density ?? 0) * area / U), Math.min(g[0], e.cap), e.cap) : 0;
      out.push({ id: e.id, what: e.what, owner: e.owner ?? null, want, area: Math.round(area / (s * s)), places: mine, why: f.why.concat(area > 0 ? [] : ["nowhere to live here"]) });
    }
    const cap = clamp(table?.decorCap ?? 40, 0, 40), own = out.filter((q) => !q.owner);
    while (own.reduce((a, q) => a + q.want, 0) > cap) { const big = own.reduce((a, q) => (q.want > a.want ? q : a)); big.want--; }
    return out;
  }
  // (C66: the calendar is the one source of the season, shared/village-calendar.js; this month rule is its fallback)
  const seasonOf = (ms) => { if (!Number.isFinite(ms)) return null; if (V.Calendar?.seasonAt) return V.Calendar.seasonAt(ms); const m = new Date(ms).getMonth(); return m >= 2 && m <= 4 ? "spring" : m >= 5 && m <= 7 ? "summer" : m >= 8 && m <= 10 ? "autumn" : "winter"; };
  function weatherOf(st) {
    if (!st) return null;
    return (st.snow ?? 0) > 0.3 ? "snow" : (st.rain ?? 0) > 0.85 ? "storm" : (st.rain ?? 0) > 0.3 ? "rain" : (st.fog ?? 0) > 0.5 ? "fog" : (st.clouds ?? 0) > 0.6 ? "cloud" : "clear";
  }
  function ctxOf(vil) { return { time: vil?.clock?.st?.phase ?? "day", season: V.Calendar?.seasonNow?.() ?? seasonOf(vil?.clock?.now?.()), weather: weatherOf(vil?.weather?.st) ?? "clear", zone: "homestead" }; }
  // "simulate an hour" (the Life tool, ×60): a game minute a step from startHour, the counts each entry would have
  function simulate(table, places, { startHour = 7, minutes = 60, season = "summer", weather = "clear", s = 1 } = {}) {
    const timeOf = V.Spawn?.timeOf ?? ((h) => (h >= 5 && h < 7 ? "dawn" : h >= 7 && h < 18 ? "day" : h >= 18 && h < 20.5 ? "dusk" : "night"));
    const steps = [], peak = {};
    for (let m = 0; m <= minutes; m++) {
      const hour = (startHour + m / 60) % 24, time = timeOf(hour), P = plan(table, { time, season, weather }, places, { s });
      const counts = Object.fromEntries(P.map((q) => [q.id, q.want])); for (const [k, v] of Object.entries(counts)) peak[k] = Math.max(peak[k] ?? 0, v);
      steps.push({ m, hour: Math.round(hour * 100) / 100, time, counts });
    }
    return { steps, peak };
  }

  // ---------------------------------------------------------------------------------------------- the game
  function install(game) {
    const vil = game?.vil, D = V.AmbientData, Pip = root.Pip;
    if (!vil?.L || !D?.table || root.__ARENA || !V.Creatures?.spawn || !Pip?.CreatureRig) return null;
    const L = vil.L, s = L.s ?? 1, dog = vil.npcs?.biscuit;
    const A = { on: true, list: new Map(), n: 0, seed: 7, quiet: 0, thinkT: 0, P: null, B: null, stats: { spawned: 0, woke: 0, slept: 0, scattered: 0, gone: 0, ms: 0 }, log: [] };
    let R = rng(A.seed);
    const note = (text) => { A.log.push({ t: Math.round(vil.t * 100) / 100, text }); if (A.log.length > 60) A.log.shift(); };
    const indoors = () => Boolean(game.house?.inside || game.pc?.inside);
    const busy = () => { const st = game.story?.state?.(); return Boolean(game.cutscene?.playing || game.scenes?.playing || game.story?.isOpen || (st?.phase && st.phase !== "idle")); };
    const free = (x, y) => !vil.nav?.free || vil.nav.free(x, y, { id: "critter", navR: { rx: 2 * s, ry: 1 * s } });
    const entryOf = (id) => D.table.entries.find((e) => e.id === id) ?? null;
    let placesC = null, placesV = -1;
    const places = () => { const v = vil.nav?.version ?? 0; if (!placesC || v !== placesV) { placesV = v; placesC = placesOf(L); } return placesC; };
    const ctx = () => ctxOf(vil);
    const pip = () => game.pc ?? { x: 0, y: 0 };

    // ---- the perceiving side (made when the first one wakes): Pip, Biscuit and the woken ones
    function boot() {
      if (A.B || !V.Behave?.create || !V.Perceive?.create) return Boolean(A.B);
      let navV = -1, Wd = null;
      const worldOf = () => { const v = vil.nav?.version ?? 0; if (!Wd || v !== navV) { navV = v; Wd = V.Perceive.yardWorld(vil.nav?.obstacles?.() ?? [], { area: "yard" }); } Wd.ambient = 1 - 0.85 * (vil.clock?.st?.dark ?? 0); return Wd; };
      const P = V.Perceive.create({ seed: A.seed, worldOf });
      P.setThings(() => {
        const out = [], pc = pip();
        out.push({ id: "pip", key: "char:pip", dir: pc.dir, x: pc.x, y: pc.y, area: "yard", tags: ["pip", "person"], what: "Pip", noise: pc.state === "run" ? -26 : null });
        if (dog?.visible && !dog.inside && !dog.den) out.push({ id: "biscuit", key: "char:biscuit", x: dog.x, y: dog.y, area: "yard", tags: ["biscuit", "animal"], what: "Biscuit", noise: dog.act === "run" ? -26 : null });
        for (const a of A.list.values()) if (a.c && a.c.visible !== false) out.push({ id: a.id, key: "creature:" + a.c.ref, x: a.c.x, y: a.c.y, area: "yard", tags: a.c.tags, what: a.c.name, noise: null });
        return out;
      });
      const B = V.Behave.create({ seed: A.seed, perceive: { sys: P }, hooks: {
        pip: () => ({ id: "pip", x: pip().x, y: pip().y, dir: pip().dir, area: "yard" }),
        blocked: (area, ax, ay, bx, by) => bx < L.bounds.x0 + 4 * s || bx > L.bounds.x1 - 4 * s || by < L.bounds.y0 + 4 * s || by > L.bounds.y1 - 4 * s || !free(bx, by),
        emote: (a, e) => { const q = A.list.get(a.id); if (!q?.c || !e) return; q.c.emote = { e, life: 1 }; if (e === "!" && q.c.doc?.play?.freeze) q.c.anim = "freeze";   // (CW1: the emote shows: a word or a heart over it, as the meadow's rabbits do)
          vil.parts?.push?.(e === "heart" ? { type: "heart", x: q.c.x, y: q.c.y, z: 12 * s, vx: 0, vy: 0, vz: 10 * s, t: 0, life: 1.2, s: 1 } : { type: "word", text: e === "sparkle" ? "*" : e === "note" ? "♪" : e, x: q.c.x, y: q.c.y, z: 12 * s, vx: 0, vy: 0, vz: 10 * s, t: 0, life: 1, c: "#ffd27a", s: 1 }); },
        anim: (a, act) => { const q = A.list.get(a.id); if (q?.c) q.c.anim = act; },
        sound: (a, e) => P.sound({ ...e, area: "yard", by: a.id }),
        attack: () => {}, take: () => false, say: () => {}, quickDoc: () => null,
        time: () => vil.clock?.st?.phase ?? "day",
      } });
      B.on("act", (d) => { if (d.state === "flee") { const q = A.list.get(d.agent); if (q && !q.scattered) { q.scattered = true; q.goneAt = vil.t + 3.5; A.stats.scattered++; note(d.agent + " scatters"); } } });
      A.P = P; A.B = B; return true;
    }
    function wake(a) {
      if (!boot()) return;
      const C = D.creatures[a.c.ref]; if (!C) return;
      a.mode = "full"; A.stats.woke++;
      A.P.add(a.id, { profile: C.doc.profile, label: C.doc.name, self: a.id, get: () => ({ x: a.c.x, y: a.c.y, face: a.c.dir, area: "yard" }) });
      A.B.add(a.id, { rules: C.rules, params: C.params, profile: C.doc.profile, body: V.Creatures.bodyOf(a.c), label: C.doc.name, spots: { home: { x: a.c.x, y: a.c.y } } });
    }
    function sleep(a) { if (a.mode !== "full") return; a.mode = "decor"; A.stats.slept++; A.P?.remove(a.id); A.B?.remove(a.id); a.tx = null; }
    function drop(a, why) { sleep(a); V.Creatures.remove(a.c.id); A.list.delete(a.id); A.stats.gone++; if (why) note(a.id + " " + why); if (!A.list.size) { A.P = null; A.B = null; } }

    // ---- coming and going
    function spot(e, P) {
      const ps = P.places; if (!ps.length) return null;
      const tot = ps.reduce((q, p) => q + areaOf(p) * (p.weight ?? 1), 0), pc = pip();
      for (let k = 0; k < 14; k++) {
        let r = R() * tot, p = ps[0]; for (const q of ps) { r -= areaOf(q) * (q.weight ?? 1); if (r <= 0) { p = q; break; } }
        const x = p.x0 + R() * (p.x1 - p.x0), y = p.y0 + R() * (p.y1 - p.y0);
        if (Math.hypot(x - pc.x, y - pc.y) > 90 * s && free(x, y)) return { x, y, home: p };
      }
      return null;
    }
    function spawn(id, n = 1, P = null) {
      const e = entryOf(id), C = e && D.creatures[e.what]; if (!C) return 0;
      P = P ?? plan(D.table, ctx(), places(), { s }).find((q) => q.id === id);
    if (!P?.places?.length) { const pl = places(), pa = pl.filter((p) => p.entry === id); P = { places: pa.length ? pa : pl.filter((p) => !p.entry && match(e.where, p.tags)) }; }   // (spawned by hand out of its time: where it would live)
      let made = 0;
      for (let i = 0; i < n; i++) {
        const at = spot(e, P); if (!at) break;
        const aid = e.id + "_" + (++A.n), c = V.Creatures.spawn(C.doc, { id: "amb_" + aid, x: at.x, y: at.y, dir: R() < 0.5 ? "W" : "E", scale: s });
        if (!c) break;
        c.area = "yard"; if (Number.isFinite(e.scale) && e.scale > 0) c.drawK = e.scale; A.list.set(aid, { id: aid, entry: e.id, c, mode: "decor", home: at.home, tx: null, wait: R() * 2, leaving: false, scattered: false }); made++; A.stats.spawned++;
      }
      if (made) note(`${made} × ${e.label ?? e.id} (${ctx().time})`);
      return made;
    }
    function think() {
      const P = plan(D.table, ctx(), places(), { s });
      for (const q of P) {
        if (q.owner) continue;
        const mine = [...A.list.values()].filter((a) => a.entry === q.id && !a.leaving);
        if (mine.length < q.want) spawn(q.id, 1, q);   // (one at a time: they drift in)
        else if (mine.length > q.want) { const a = mine[mine.length - 1]; a.leaving = true; a.leftAt = vil.t; sleep(a); note(a.id + " heads off (" + (q.why[0] ?? "too many") + ")"); }
      }
      return P;
    }
    // ---- a decor agent: across its patch to a spot, a pause (it grazes, it pecks), and on; leaving: out of its patch
    function decor(a, dt) {
      const c = a.c, h = a.home ?? { x0: c.x - 20 * s, x1: c.x + 20 * s, y0: c.y - 10 * s, y1: c.y + 10 * s };
      if (a.leaving && a.tx == null) { const pc = pip(); const away = c.x >= pc.x ? 1 : -1; a.tx = c.x + away * 220 * s; a.ty = c.y - 30 * s; }
      if (a.tx == null) {
        if ((a.wait -= dt) > 0) { c.moving = false; c.anim = R() < 0.02 ? "stand" : c.anim === "walk" ? (c.tags.includes("bird") ? "eat" : "graze") : c.anim; return; }
        a.tx = h.x0 + R() * (h.x1 - h.x0); a.ty = h.y0 + R() * (h.y1 - h.y0);
      }
      const dx = a.tx - c.x, dy = a.ty - c.y, d = Math.hypot(dx, dy), sp = c.speed.walk * (a.leaving ? 1 : 0.6);
      if (d <= sp * dt + 0.5 || (!a.leaving && !free(c.x + dx / d * 3 * s, c.y + dy / d * 3 * s))) { a.tx = null; a.wait = 1 + R() * 3; c.moving = false; c.anim = "stand"; return; }
      c.x += dx / d * sp * dt; c.y += dy / d * sp * dt; c.moving = true; c.running = false; c.anim = "walk";
      c.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : dy > 0 ? "S" : "N";
    }

    // ---- per frame (riding on vil.update: never while the game is paused)
    function update(rdt) {
      if (!A.on) { if (A.list.size) clear(); return; }
      const dt = Math.min(0.1, rdt) * (vil.speed ?? 1);
      if (busy() || indoors()) { A.quiet = 0; for (const a of A.list.values()) a.c.visible = false; return; }
      A.quiet += dt;
      for (const a of A.list.values()) a.c.visible = true;
      if (A.quiet < WARM) return;   // (they come out once the farm has been quiet a while)
      const t0 = typeof performance !== "undefined" ? performance.now() : 0;
      if ((A.thinkT -= dt) <= 0) { A.thinkT = 1; think(); }
      if (!A.list.size) return;
      const pc = pip(), wr = (D.table.wakeRange ?? 120) * s;
      for (const a of [...A.list.values()]) {
        const d = Math.hypot(a.c.x - pc.x, a.c.y - pc.y);
        if (a.mode === "decor" && !a.leaving && d < wr) wake(a);
        else if (a.mode === "full" && !a.scattered && d > wr + WAKE_OUT * s) sleep(a);
        if (a.mode === "decor") decor(a, dt);
        if ((a.scattered && vil.t > a.goneAt) || (a.leaving && (d > 170 * s || (vil.t - (a.leftAt ?? vil.t) > 8 && d > wr))) || a.c.x < L.bounds.x0 - 30 * s || a.c.x > L.bounds.x1 + 30 * s || a.c.y < L.bounds.y0 - 30 * s) drop(a, a.scattered ? "has flown off" : a.leaving ? "is off out of sight (into the grass, under the woodpile)" : "is gone");
      }
      if (A.B && [...A.list.values()].some((a) => a.mode === "full")) { A.P.tick(dt); A.B.tick(dt); }
      // (the gait clock: the wildlife ticks every body while its rabbits are out, else it's ticked here)
      if (!(game.wildlife?.rabbits?.() ?? []).some((r) => r.visible)) V.Creatures.tick(dt);
      if (t0) A.stats.ms = A.stats.ms * 0.95 + (performance.now() - t0) * 0.05;
    }
    function clear() { for (const a of [...A.list.values()]) { A.P?.remove(a.id); A.B?.remove(a.id); V.Creatures.remove(a.c.id); } A.list.clear(); A.P = null; A.B = null; }
    const upd = vil.update;
    vil.update = (rdt) => { const r = upd(rdt); try { update(rdt); } catch (e) { if (!update.warned) { update.warned = true; console.warn("ambient:", e); } } return r; };

    const api = {
      get on() { return A.on; }, set on(v) { A.on = Boolean(v); },
      get seed() { return A.seed; }, set seed(v) { A.seed = v >>> 0 || 1; R = rng(A.seed); },
      get quiet() { return A.quiet; }, set quiet(v) { A.quiet = Number(v) || 0; },
      table: D.table, stats: A.stats, log: A.log, ctx, places, busy,
      plan: () => plan(D.table, ctx(), places(), { s }),
      spawn: (id, n = 1) => spawn(id, n), clear, think,
      list: () => [...A.list.values()].map((a) => ({ id: a.id, entry: a.entry, x: Math.round(a.c.x * 10) / 10, y: Math.round(a.c.y * 10) / 10, mode: a.mode, visible: a.c.visible, leaving: a.leaving, scattered: a.scattered, state: A.B?.agent?.(a.id)?.state ?? null })),
      runtime: () => ({ perceive: A.P, behave: A.B }),
    };
    game.ambient = api;
    return api;
  }

  // ---- the dev console: ambient [on | off | stats | spawn <entry> [n] | clear]
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("ambient", { help: "ambient [on | off | stats | spawn <entry> [n] | clear] — the farm's ambient life (beetles, yard birds; C66.5)", run(a) {
      const Am = G?.ambient; if (!Am) return [err("no ambient life in this game")];
      const sub = (a[0] ?? "stats").toLowerCase();
      if (sub === "on" || sub === "off") { Am.on = sub === "on"; return [ok("ambient life " + sub)]; }
      if (sub === "spawn") { const n = Am.spawn(a[1] ?? "beetles", Math.max(1, +a[2] || 1)); return [n ? ok(`${n} × ${a[1] ?? "beetles"}`) : err("no room, or no such entry (" + Am.table.entries.filter((e) => !e.owner).map((e) => e.id).join(", ") + ")")]; }
      if (sub === "clear") { Am.clear(); return [ok("cleared")]; }
      const st = Am.stats, c = Am.ctx();
      return [ok(`${Am.list().length} out (${c.time}, ${c.season ?? "any season"}, ${c.weather}) · spawned ${st.spawned} · woke ${st.woke} · scattered ${st.scattered} · gone ${st.gone} · ${st.ms.toFixed(3)} ms a frame`), ...Am.plan().map((q) => dim(`${q.id}: ${q.want}${q.owner ? " (" + q.owner + "'s own)" : ""}${q.why.length ? " · " + q.why.join(", ") : ""}`))];
    } });
  });

  V.Ambient = { install, placesOf, match, fits, plan, simulate, ctxOf, seasonOf, weatherOf, TIMES };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Ambient;
})(typeof window !== "undefined" ? window : globalThis);
