// Pip's Homestead: the scene player (creator PLAN §21.4, phase C22). Cutscenes are DATA ("pip-cutscene" documents in
// assets/cutscenes/, bundled into shared/village-cutscenes-data.js as Village.CutscenesData) played IN the live game
// world, in both styles, by driving the systems the game already has: the family's jobs and the stage (vil.kit), the nav
// map and the house's followers (doors open on the way, the stairs change floors), Pip through a steer hook and
// game.doSpecial, the voices, the building's lamps and fires, the episodes. The step kinds and their arguments come from
// the one step table (shared/village-scene-steps.js); this file has one function per kind (RUN below).
//   game.scenes = Village.ScenePlayer.install(game) → { list(), get(id), add(doc) (tests / the editor's test play),
//     play(id, { from, ff (fast-forward the steps before from: the Scenes workspace's test play), replay, onDone, prio }) → true | false, skip(), stop(), playing (id | null), state(),
//     freeze(on), step() (one step at a time, the dev console), locked(), control, busy (why the last play was refused), hush(), steer(it), onKey(e), tick(dt),
//     indoorTarget(n), replayList(), replayItem(id), triggers (shared/village-scene-triggers.js), log }
// The rules it keeps (the owner's, PLAN §21.4):
//   · the WALL CLOCK: a scene's waits, pans and fades run on performance.now() (a hitch over ¼ s let go), never on the
//     game's capped frame step, so a slow frame never turns into slow motion;
//   · the farm goes quiet: the world's sounds fade out (audio focus) and only the scene's play (the cutscene bus: its
//     sounds, its music, the actors' voices); back after (~0.8 s);
//   · closing any box never exits the game: Esc on a choice takes its default, Esc anywhere else skips the scene;
//     T (the style) and M (mute) still work mid-scene;
//   · Pip's controls are locked unless a "control" step hands them back (decision O34);
//   · a skip (Esc / Enter / Space) fast-forwards: world, flag and reward steps still happen, actors are put where they
//     were going, a choice takes its default, the camera comes back to Pip (decisions O35, O40);
//   · no mid-scene save: a reload in the middle applies the scene's end (rules.onReload "skip", the default), or plays
//     it again next time ("replay"), or resumes at its last checkpoint ("checkpoint") (decision O36);
//   · replayable scenes (rules.replay) are listed in Esc → Cutscenes (replays.js's sandbox) (decision O37);
//   · it never hangs: every wait has a timeout (20 s if not given, 120 at most) and logs a warning when it runs out.
// Save: localStorage "pip-village-scenes" { seen: { id: { n, last, outcome } }, flags: {}, playing: null | { id, done,
//   checkpoint }, resume: { id: stepId } }.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-scenes";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const wall = () => (root.performance ?? Date).now() / 1000;
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const devOn = () => store.get("pip-dev", false) === true;
  const FLOOR = { ground: 0, upper: 1, cellar: 2, 0: 0, 1: 1, 2: 2 };
  const PEOPLE = new Set(["mom", "grandpip"]);
  const MOVING = new Set(["walk", "trot", "run", "hurry", "tiptoe", "sniffWalk", "grumbleWalk"]);

  // ---------------------------------------------------------------------------------------------- the hand-made scenes
  // (PLAN §21.8, steps C22.5 and C27.1): each hand-coded scene by name, how to start it and how to know it's over; a data
  // scene runs one as a "legacy" step, a trigger can start one ("legacyEnd" triggers follow them). The bedroom storm stays
  // a painted short; the moments wait for the stage, so they start after the scene that asked for them.
  // C27: each one's BEATS, the places in it a step can start from (enter, after its start: test play from that step) or
  // wait for (at: it has got that far); replay: the Cutscenes player's sandbox it runs in for test play (replays.js: the
  // save untouched, everything put back); the documents that show them in the Scenes workspace are
  // assets/cutscenes/hm_*.json ("handmade"), never rewritten: their steps only drive this code. Their tunable numbers and
  // lines (handmade.tune, empty by default) reach the hand-made code through tuned(scene, key, default): nothing set,
  // nothing changes.
  const stOf = (g) => g.story?.state?.() ?? {}, stormOf = (g) => g.story?.storm ?? {};
  const csAt = (g, k) => Boolean(g.cutscene?.playing && g.cutscene.id === "bedroomStorm" && g.cutscene.t >= (g.cutscene.at?.(k) ?? 1e9));
  const csSeek = (g, k, back = 0.6) => { const t = g.cutscene?.at?.(k); if (g.cutscene?.playing && Number.isFinite(t)) g.cutscene.seek(Math.max(0, t - back)); };
  const LEGACY = {
    bedroomStorm: { label: "The storm in the night (bedroom cutscene)", file: "cutscene.js", replay: "bedroomStorm",
      start: (g, o) => g.cutscene?.play("bedroomStorm", { replay: Boolean(o?.replay) }) !== false && Boolean(g.cutscene), over: (g) => !g.cutscene?.playing,
      beats: [
        { id: "calm", label: "Fast asleep: the calm (his breathing, the candle, the rain)", at: (g) => Boolean(g.cutscene?.playing) },
        { id: "strike", label: "The lightning: the face in the clouds, the candle blown out", at: (g) => csAt(g, "strike"), enter: (g) => csSeek(g, "strike") },
        { id: "rolled", label: "He rolls over, both eyes open and scared, and pulls Patches close", at: (g) => csAt(g, "roll"), enter: (g) => csSeek(g, "roll") },
        { id: "push", label: "The slow push-in, the echo of the laugh, the fade", at: (g) => csAt(g, "push"), enter: (g) => csSeek(g, "push") },
      ] },
    letter: { label: "The sealed letter (and the storm)", file: "letter.js", replay: "letter",
      start: (g) => Boolean(g.story?.readLetter?.()), over: (g) => { const s = stOf(g); return !s.open && (s.phase ?? "idle") === "idle" && !g.cutscene?.playing && !stormOf(g).morningRun; },
      beats: [
        { id: "read", label: "He reads the letter aloud; the farm darkens line by line", at: (g) => stOf(g).phase === "reading" },
        { id: "strike", label: "The lightning on \u201cthe fate of the whole world\u201d; the storm; Mom calls him in", at: (g) => ["storm", "rain", "clearing"].includes(stOf(g).phase), enter: (g) => g.story?.debugStrike?.() },
        { id: "goingIn", label: "He's had enough: Mom walks him in beside her", at: (g) => Boolean(stormOf(g).goingIn), enter: (g) => g.story?.debugBreak?.() },
        { id: "bedroom", label: "The bedroom storm (its own hand-made short)", at: (g) => Boolean(g.cutscene?.playing || stormOf(g).inCutscene), replay: "bedroomStorm", start: (g) => g.cutscene?.play("bedroomStorm") !== false },
        { id: "morning", label: "The morning after", at: (g) => Boolean(stormOf(g).morningRun), replay: "morning", start: (g) => Boolean(g.story?.debugMorningAfter?.()) },
      ] },
    sword: { label: "Dawnbringer: the first time Pip holds the sword", file: "sword.js", replay: "sword",
      start: (g) => Boolean(g.swordMoment?.()), over: (g) => !g.sword?.pending && !g.sword?.moment,
      beats: [{ id: "raise", label: "The world dims; he raises Dawnbringer over his head", at: (g) => Boolean(g.sword?.moment) }] },
    morning: { label: "The morning after the storm", file: "letter.js, aftermath.js", replay: "morning",
      start: (g) => Boolean(g.story?.debugMorningAfter?.()), over: (g) => !g.story?.state?.().open,
      beats: [{ id: "out", label: "Out of the door into the puddles and the broken branch", at: (g) => Boolean(stormOf(g).morningRun) }] },
    treasure: { label: "The treasure maps (a bird brings the next one)", file: "treasure.js", replay: "treasure",
      start: (g) => { const T = g.treasure?.debug; if (!T) return false; const s = T.status(); return Boolean(s.next && T.deliver(s.next)); }, over: (g) => !g.treasure?.flight && !g.treasure?.drops?.length,
      beats: [{ id: "bird", label: "A bird flies in with a map and drops it near Pip", at: (g) => Boolean(g.treasure?.flight) }] },
  };
  // the tuning (handmade.tune of the hand-made scenes' documents): the bundle's, then what the editor or a test hands in
  const TUNES = {};
  const tuneFrom = (d) => { const h = d?.handmade; if (h?.scene && LEGACY[h.scene]) TUNES[h.scene] = h.tune && typeof h.tune === "object" && !Array.isArray(h.tune) ? h.tune : {}; };
  for (const d of Object.values(V.CutscenesData ?? {})) tuneFrom(d);
  // (an override is used only if it's the same kind of thing as the default: a number for a number, a list of the
  // default's kind for a list, an object of lists for MAP_LINES-like tables)
  function tuned(scene, key, def) {
    const v = TUNES[scene]?.[key];
    if (v === undefined || v === null) return def;
    if (typeof def === "number") return typeof v === "number" && Number.isFinite(v) ? v : def;
    if (typeof def === "string") return typeof v === "string" && v ? v : def;
    if (Array.isArray(def)) return Array.isArray(v) && v.length && v.every((x, i) => typeof x === typeof (def[Math.min(i, def.length - 1)] ?? x)) ? v : def;
    if (def && typeof def === "object") return v && typeof v === "object" && !Array.isArray(v) ? { ...def, ...v } : def;
    return def;
  }
  LEGACY.tuned = tuned;   // (not enumerable as a scene: see SCENES)
  Object.defineProperty(LEGACY, "tuned", { enumerable: false });
  const SCENES = () => Object.keys(LEGACY);
  V.SceneLegacy = LEGACY;

  function install(game) {
    const vil = game.vil, pc = game.pc, L = vil.L, K = vil.kit, au = game.audio, SS = V.SceneSteps, FX = V.SceneFx;
    if (!SS || !K) return null;
    const npc = (id) => vil.npcs[id];
    const H = () => game.house;
    const sv = Object.assign({ seen: {}, flags: {}, playing: null, resume: {} }, store.get(KEY, {}) ?? {});
    const save = () => { if (!cur?.replay) store.set(KEY, sv); };
    const docs = new Map();
    for (const [id, d] of Object.entries(V.CutscenesData ?? {})) docs.set(id, SS.normalise(d));
    for (const d of root.__TEST_CUTSCENES ?? []) if (d?.id) { docs.set(d.id, SS.normalise(d)); tuneFrom(d); }   // (tests and the editor's test play hand theirs in before the game starts)
    const SC = { playing: null, log: [], docs, saved: sv, LEGACY };
    let cur = null, last = 0, pendingReload = Boolean(sv.playing), musicG = null;
    const log = (m, lvl = "info") => { SC.log.push({ t: Math.round(wall() * 10) / 10, lvl, m }); if (SC.log.length > 80) SC.log.shift(); if (lvl === "warn") console.warn("scene:", m); };

    // ---------------------------------------------------------------------------------------------- actors and places
    const inHouse = (n) => Boolean(n?.inside && !n.visible);
    function actor(c, role) {
      if (role === "pip") return { id: "pip", pip: true };
      const who = c?.castMap?.get(role) ?? role, n = npc(who);
      return n ? { id: who, n } : null;
    }
    const whoList = (c, w) => (w === "all" ? [...c.castMap.keys()] : Array.isArray(w) ? w : [w]).map((r) => actor(c, r)).filter(Boolean);
    // where an actor is now: { space: "out" | floor, x, y } (indoors: the follower's floor coordinates)
    function whereIs(a) {
      const h = H();
      if (a.pip) return pc.inside && h ? { space: h.floor, x: pc.x - h.origin(h.floor).x, y: pc.y - h.origin(h.floor).y } : { space: "out", x: pc.x, y: pc.y };
      const n = a.n;
      if (inHouse(n) && h) { const f = h.followers[n.id]; if (f) return { space: f.floor, x: f.x, y: f.y }; const T = cur?.indoor[n.id]; return T ? { space: T.floor, x: T.x, y: T.y } : { space: 0, x: 200, y: 160 }; }
      return { space: "out", x: n.x, y: n.y };
    }
    const toWorld = (p) => { if (!p) return null; if (p.space === "out") return { x: p.x, y: p.y - (p.z ?? 0) }; const o = H()?.origin(p.space) ?? { x: 0, y: 0 }; return { x: o.x + p.x, y: o.y + p.y - (p.z ?? 0) }; };
    // the yard's named places (outdoor spots)
    const OUT = () => ({ door: L.doorPt, frontDoor: L.doorPt, steps: L.stepBot, porch: L.stepTop, rocker: L.momChair, gpChair: L.chairSeat, chair: L.chairSeat, dogHouse: L.dogHouse?.lieAt, pipStart: L.pipStart,
      window: { x: L.window.x, y: L.house.front + 6, z: (L.window.z0 + L.window.z1) / 2 }, garden: L.garden ? { x: (L.garden.x0 + L.garden.x1) / 2, y: L.garden.y1 + 8 } : null,
      appleTree: L.appleTree ? { x: L.appleTree.x, y: L.appleTree.y + 14 } : null, pearTree: L.pearTree ? { x: L.pearTree.x, y: L.pearTree.y + 14 } : null, dummy: L.dummies?.[0] ? { x: L.dummies[0].x, y: L.dummies[0].y + 14 } : null,
      line: L.line ? { x: L.line.x0, y: L.line.y } : null });   // (C27: the washing line's near post: the laundry)
    // (C27: the targets a moment re-written as data uses: { piece } the piece of washing the loop is on, { prop: "basket" }
    // Mom's laundry basket; an offset on a spot, a piece or the basket is in the game's units (× the layout's scale), as the
    // family's own code writes them)
    const sc = L.s ?? 1;
    const offs = (t, p) => (p && Array.isArray(t.offset) ? { ...p, x: p.x + (t.offset[0] ?? 0) * sc, y: p.y + (t.offset[1] ?? 0) * sc } : p);
    // a step's target → { space, x, y, face, z, seat }
    function place(c, t, prefer = "out") {
      if (!isObj(t)) return null;
      if (t.piece != null) { const l = c?.piece; return l && L.line ? offs(t, { space: "out", x: l.x, y: L.line.y, face: t.face }) : null; }
      if (t.prop === "basket") { const b = vil.basket; return b ? offs(t, { space: "out", x: b.x, y: b.y, face: t.face }) : null; }
      if (t.spot != null && Array.isArray(t.offset)) { const { offset, ...rest } = t, p = place(c, rest, prefer); return p ? offs(t, p) : null; }
      const h = H();
      const fl = t.floor != null ? FLOOR[t.floor] : null;
      if (t.mark != null) { const m = c.doc.marks.find((q) => q.id === t.mark); if (!m) return null; const f = m.floor != null ? FLOOR[m.floor] : null; return { space: f ?? "out", x: m.x, y: m.y, face: m.face }; }
      if (t.actor != null) { const a = actor(c, t.actor); if (!a) return null; const w = whereIs(a), o = Array.isArray(t.offset) ? t.offset : [0, 0]; return { ...w, x: w.x + (o[0] ?? 0), y: w.y + (o[1] ?? 0), face: t.face }; }
      if (t.spot != null) {
        const indoor = (f) => { const s = h?.FLOORS?.[f]?.spots?.[t.spot]; return s ? { space: f, x: s.x, y: s.y, face: t.face ?? s.face, seat: s.seat ? t.spot : null } : null; };
        const out = OUT()[t.spot] ?? (L[t.spot]?.x != null && L[t.spot]?.y != null ? L[t.spot] : null);
        if (t.floor === "yard" || t.out) return out ? { space: "out", x: out.x, y: out.y, z: out.z, face: t.face } : null;
        if (fl != null) return indoor(fl);
        const inside = prefer !== "out" ? indoor(prefer) ?? indoor(0) ?? indoor(1) : null;
        if (inside) return inside;
        if (out) return { space: "out", x: out.x, y: out.y, z: out.z, face: t.face };
        return indoor(0) ?? indoor(1);
      }
      if (t.obj != null) {
        for (const f of fl != null ? [fl] : [0, 1, 2]) { const r = h?.footOf?.(f, t.obj); if (r) { const p = h.freeNear ? h.freeNear(f, (r.x0 + r.x1) / 2, r.y1 + 7) : { x: (r.x0 + r.x1) / 2, y: r.y1 + 7 }; return { space: f, x: p.x, y: p.y, face: t.face ?? "N", obj: t.obj }; } }
        const o = game.world.get(t.obj) ?? game.world.all().find((q) => q.kind === t.obj); if (o) return { space: "out", x: o.x, y: o.y + 10, face: t.face ?? "N", obj: t.obj };
        return null;
      }
      if (Number.isFinite(t.x) && Number.isFinite(t.y)) return { space: fl ?? "out", x: t.x, y: t.y, face: t.face };
      return null;
    }
    const spaceOf = (a) => whereIs(a).space;

    // ---------------------------------------------------------------------------------------------- the little coroutines
    // A step is a generator: `yield` waits one frame and gets the wall-clock dt back. In fast-forward (a skip, a reload)
    // every wait returns at once, so the rest of the scene plays out instantly with its effects applied.
    function* sleep(c, sec) { let t = 0; while (t < sec && !c.ff) t += (yield) ?? 0; }
    function* until(c, fn, timeout, what, onTimeout) {
      const max = clamp(timeout ?? SS.LIMITS.wait, 0, SS.LIMITS.maxWait);
      let t = 0;
      for (;;) {
        let ok = false; try { ok = fn(); } catch (e) { log(String(e), "warn"); ok = true; }
        if (ok) return "ok";
        if (c.ff) { try { onTimeout?.(true); } catch (e) { log(String(e), "warn"); } return "ff"; }
        if (t >= max) { log(`${c.id}: "${what}" timed out after ${max} s (carried on)`, "warn"); c.timeouts++; try { onTimeout?.(false); } catch (e) { log(String(e), "warn"); } return "timeout"; }
        t += (yield) ?? 0;
      }
    }
    // run a vil.kit-style job on an NPC (yield n: seconds, yield fn: until fn(dt)) and wait for it; then the NPC holds
    // still for the scene (its own life comes back at the end)
    function* job(c, n, gen, timeout, what, onTimeout) {
      c.touched.add(n.id);
      const box = { done: false };
      K.assign(n, (function* () { try { yield* gen; } finally { box.done = true; } for (;;) yield 1; })(), "cutscene:" + c.id);
      return yield* until(c, () => box.done, timeout, what, (ff) => { K.assign(n, hold(), "cutscene:" + c.id); onTimeout?.(ff); });
    }
    function* hold() { for (;;) yield 1; }
    const keep = (c, n) => { if (n.jobName !== "cutscene:" + c.id) { c.touched.add(n.id); K.assign(n, hold(), "cutscene:" + c.id); } };

    // ---------------------------------------------------------------------------------------------- movement
    const GAIT = { walk: [1, "walk"], run: [2, "hurry"], trot: [1.4, "trot"], sneak: [0.6, "walk"] };
    function gaitOf(n, kind, s) { const [k, a] = GAIT[kind] ?? GAIT.walk; const act = n.id === "biscuit" || n.id === "patches" || n.id === "soot" ? (kind === "run" ? "run" : kind === "trot" ? "trot" : "walk") : a; return { speed: Number.isFinite(s?.speed) ? s.speed * sc : (n.speed ?? 20) * k, act: s?.act ?? act }; }   // (C27: a walk's own act and speed)
    function* npcGo(c, a, T, kind, timeout, face, s) {
      const n = a.n, h = H();
      c.touched.add(n.id);
      if (T.space === "out") {
        if (inHouse(n)) yield* job(c, n, K.comeOut(n), timeout, n.id + " comes out", () => { n.inside = false; n.visible = true; n.x = L.doorPt.x; n.y = L.doorPt.y + 4; });
        delete c.indoor[n.id];
        const g = gaitOf(n, kind, s);
        yield* job(c, n, K.moveTo(n, T.x, T.y, { speed: g.speed, act: g.act, face: face ?? T.face ?? null }), timeout, `${n.id} walks to (${Math.round(T.x)}, ${Math.round(T.y)})`, () => { n.x = T.x; n.y = T.y; K.setAct(n, "stand"); });
        K.setAct(n, n.id === "patches" ? "sit" : "stand");
        if (face ?? T.face) { n.dir = face ?? T.face; n.look = n.dir; }
        return;
      }
      if (!h) { log("no house: " + n.id + " can't go indoors", "warn"); return; }
      if (!inHouse(n)) yield* job(c, n, K.goIn(n), timeout, n.id + " goes in", () => { n.visible = false; n.inside = true; });
      keep(c, n);
      c.indoor[n.id] = { floor: T.space, x: T.x, y: T.y, face: face ?? T.face ?? null, seat: null };
      if (MOVING.has(n.act)) K.setAct(n, "stand");
      yield* until(c, () => { if (!h.inside) return true; const f = h.followers[n.id]; return Boolean(f && f.floor === T.space && !f.climb && Math.hypot(f.x - T.x, f.y - T.y) < 2.5); }, timeout, `${n.id} walks to ${T.space}:(${Math.round(T.x)}, ${Math.round(T.y)})`, () => putIn(n, T));
    }
    function putIn(n, T) { const f = H()?.followers[n.id]; if (f) { f.floor = T.space; f.x = T.x; f.y = T.y; f.climb = null; f.moving = false; f.detour = null; f.stepOut = null; } }
    // Pip: outdoors steered along a nav route (the story.steer pattern: skip a point he's stuck on, never hang); indoors
    // the house's own walk (house.walkTo, its nav); between floors up or down the stairs; in and out by the front door
    function* pipRoute(c, x, y, kind, timeout) {
      const r = vil.nav?.route ? vil.nav.route({ id: "pip", x: pc.x, y: pc.y }, x, y) : null;
      c.pip.walk = { pts: [...(r?.length ? r : [{ x, y }])], i: 0, run: kind === "run", sneak: kind === "sneak" };
      let best = 1e9, stuck = 0, tw = wall();
      const res = yield* until(c, () => {
        const W = c.pip.walk; if (!W) return true; const p = W.pts[W.i]; if (!p) return true;
        const now = wall(), d = Math.hypot(p.x - pc.x, p.y - pc.y), dt = now - tw; tw = now;
        if (d < best - 0.3) { best = d; stuck = 0; } else if ((stuck += dt) > 1.6) { W.i++; best = 1e9; stuck = 0; }   // (a point he can't reach: skipped)
        return W.i >= W.pts.length;
      }, timeout, `Pip walks to (${Math.round(x)}, ${Math.round(y)})`, () => { pc.x = x; pc.y = y; pc.vx = pc.vy = 0; });
      c.pip.walk = null; pc.vx = pc.vy = 0;
      return res;
    }
    function* pipGo(c, T, kind, timeout, face) {
      const h = H();
      if (T.space !== "out" && !pc.inside) {
        if (!h) { log("no house: Pip can't go in", "warn"); return; }
        yield* pipRoute(c, L.doorPt.x, L.doorPt.y + 2, kind, timeout);
        h.enter?.({ quiet: true });
        yield* until(c, () => pc.inside && !h.t, 5, "Pip goes in", () => { if (!pc.inside) h.debug?.go?.(0, h.FLOORS[0].spots.door.x, h.FLOORS[0].spots.door.y); });
      }
      if (T.space === "out" && pc.inside && h) {
        if (h.floor !== 0) yield* pipStairs(c, 0, timeout);
        const D = h.FLOORS[0].spots.door; h.walkTo(D.x, D.y, {});
        yield* until(c, () => !h.walking(), timeout, "Pip walks to the front door");
        h.exit?.({});
        yield* until(c, () => !pc.inside && !h.t, 5, "Pip goes out", () => { if (pc.inside) h.debug?.out?.(); });
      }
      if (T.space === "out") { yield* pipRoute(c, T.x, T.y, kind, timeout); if (face ?? T.face) pc.dir = face ?? T.face; return; }
      if (h.floor !== T.space) yield* pipStairs(c, T.space, timeout);
      if (h.floor !== T.space) { h.debug?.go?.(T.space, T.x, T.y); return; }
      h.walkTo(T.x, T.y, { face: face ?? T.face ?? null });
      const near = () => { const o = h.origin(h.floor); return Math.hypot(pc.x - o.x - T.x, pc.y - o.y - T.y) < 3; };
      yield* until(c, () => !h.walking(), timeout, `Pip walks to ${T.space}:(${Math.round(T.x)}, ${Math.round(T.y)})`, () => { h.debug?.go?.(T.space, T.x, T.y); });
      if (!near() && !c.ff) h.debug?.go?.(T.space, T.x, T.y);
      if (face ?? T.face) pc.dir = face ?? T.face;
    }
    function* pipStairs(c, to, timeout) {
      const h = H();
      for (let guard = 0; guard < 3 && h.floor !== to; guard++) {
        const up = to > h.floor;
        if (h.floor === 2 || to === 2) { h.debug?.go?.(to, ...(to === 2 ? [40, 40] : [h.FLOORS[0].cellar?.at?.x ?? 208, h.FLOORS[0].cellar?.at?.y ?? 104])); return; }   // (the cellar: a cut)
        const S2 = up ? h.FLOORS[0].stairs.foot : h.FLOORS[1].stairs.top;
        h.walkTo(S2.x, S2.y, { face: up ? "N" : "S" });
        yield* until(c, () => !h.walking(), timeout, "Pip walks to the stairs");
        const from = h.floor;
        c.pip.push = { x: 0, y: up ? -1 : 1 };
        yield* until(c, () => h.floor !== from && !h.stairT?.busy, 8, "Pip takes the stairs", () => { h.debug?.go?.(to, ...(up ? [h.FLOORS[1].stairs.top.x + 10, h.FLOORS[1].stairs.top.y] : [h.FLOORS[0].stairs.foot.x, h.FLOORS[0].stairs.foot.y - 2])); });
        c.pip.push = null;
        // (off the top tread / the bottom step, a little way into the floor)
        if (h.floor === 1) { h.walkTo(h.FLOORS[1].stairs.top.x + 12, h.FLOORS[1].stairs.top.y, {}); yield* until(c, () => !h.walking(), 4, "Pip steps off the stairs"); }
      }
    }
    function* go(c, s, kind) {
      const a = actor(c, s.who); if (!a) return log(`${c.id}: no actor "${s.who}"`, "warn");
      const T = place(c, s.to, spaceOf(a)); if (!T) return log(`${c.id}: can't find ${SS.placeText(s.to)}`, "warn");
      c.last[a.id] = T;
      if (a.pip) yield* pipGo(c, T, kind, s.timeout, s.face); else yield* npcGo(c, a, T, kind, s.timeout, s.face, s);
    }
    function teleport(c, a, T, face) {
      const h = H();
      if (a.pip) {
        if (T.space === "out") { if (pc.inside && h) h.debug?.out?.(); pc.x = T.x; pc.y = T.y; pc.vx = pc.vy = 0; pc.ground = vil.zAt?.(pc.x, pc.y) ?? 0; }
        else if (h) h.debug?.go?.(T.space, T.x, T.y);
        if (face ?? T.face) pc.dir = face ?? T.face;
        return;
      }
      const n = a.n; keep(c, n);
      if (T.space === "out") { n.inside = false; n.visible = true; n.x = T.x; n.y = T.y; n.seated = false; n.den = null; delete c.indoor[n.id]; K.setAct(n, "stand"); if (face ?? T.face) { n.dir = face ?? T.face; n.look = n.dir; } return; }
      if (!inHouse(n)) { n.visible = false; n.inside = true; n.seated = false; n.den = null; if (vil.house.inside) vil.house.inside[n.id] = null; if (PEOPLE.has(n.id)) { n.x = L.indoor?.hall ?? n.x; n.y = L.indoor?.yAt?.(0.5) ?? n.y; } }
      c.indoor[n.id] = { floor: T.space, x: T.x, y: T.y, face: face ?? T.face ?? null, seat: null };
      if (H()?.followers[n.id]) putIn(n, T); else if (h) delete h.followers[n.id];
      K.setAct(n, "stand");
    }

    // ---------------------------------------------------------------------------------------------- talking helpers
    function headOf(a) { const w = toWorld(whereIs(a)); const z = a.pip ? 46 : (a.n.head ?? 30) + 6; return { x: w.x, y: w.y, z }; }
    function lineLen(text, given) { return given ?? clamp(1.4 + String(text).length * 0.06, 1.6, 5); }
    function* speak(c, a, text, mood, dur, o = {}) {
      if (a.pip) { pc.say(text, mood === "neutral" ? null : mood); }
      else if (o.think) { a.n.bubble = { text, life: lineLen(text, dur) }; }
      else K.say(a.id, text, mood, dur);
      let len = lineLen(text, dur);
      const syl = a.n?.talk?.syl; if (!o.think && Array.isArray(syl) && syl.length) { const e = syl[syl.length - 1]; len = Math.max(len, (e.t ?? 0) + (e.dur ?? 0) + 0.3); }
      c.lines[a.id] = wall() + len;
      yield* sleep(c, len);
    }
    function emote(a, kind) {
      const p = headOf(a);
      const word = (text, col) => vil.parts.push({ type: "word", text, x: p.x, y: p.y, z: p.z + 6, vx: 0, vy: 0, vz: 10, t: 0, life: 1.4, c: col, s: 1 });
      switch (kind) {
        case "heart1": K.fx("heart", { x: p.x, y: p.y, z: a.pip ? p.z : 48 * sc, vz: 8 * sc, life: 1.4, s: 2 }); K.sfx("heart", a.pip ? { x: pc.x, y: pc.y } : a.n); break;   // (C27: as Mom's own code does it)
        case "heart": if (a.pip) { for (let i = 0; i < 4; i++) K.fx("heart", { x: p.x + rnd(-6, 6), y: p.y, z: p.z + rnd(0, 6), vx: rnd(-8, 8), vz: rnd(10, 18), life: rnd(1.1, 1.6), s: i ? 1 : 2 }); } else K.love({ x: p.x, y: p.y, id: a.id }, p.z); break;
        case "!": word("!", "#ffd27a"); break;
        case "?": word("?", "#bfe0ff"); break;
        case "anger": word("#!", "#ff7a6a"); break;
        case "sweat": if (a.pip) game.renderer?.fx?.("sweat", { n: 2 }); else K.fx("drop", { x: p.x + 5, y: p.y, z: p.z, vz: -6, life: 0.9, c: "#9fd8ff" }); break;
        case "zzz": K.fx("zzz", { x: p.x + 4, y: p.y, z: p.z, vx: 7, vz: 10, life: 1.6 }); break;
        case "note": for (let i = 0; i < 2; i++) K.fx("note", { x: p.x + rnd(-6, 6), y: p.y, z: p.z + i * 4, vx: rnd(-6, 6), vz: 12, life: 1.4 }); break;
        case "sparkle": if (a.pip) game.renderer?.fx?.("sparkle", { n: 4 }); else for (let i = 0; i < 4; i++) K.fx("sparkle", { x: p.x + rnd(-8, 8), y: p.y, z: p.z - rnd(0, 20), life: 0.8 }); break;
      }
    }
    function faceTo(a, dir) { if (!dir) return; if (a.pip) { pc.dir = dir; return; } const n = a.n; n.dir = dir; n.look = dir; const T = cur?.indoor[n.id]; if (T) T.face = dir; else if (inHouse(n) && cur) { const w = whereIs(a); cur.indoor[n.id] = { floor: w.space, x: w.x, y: w.y, face: dir, seat: null }; keep(cur, n); } }
    function dirTo(a, b) { const p = toWorld(whereIs(a)), q = toWorld(b.pip !== undefined || b.n ? whereIs(b) : b); if (!p || !q) return null; const dx = q.x - p.x, dy = q.y - p.y; return Math.hypot(dx, dy) < 1 ? null : V.dirOf ? V.dirOf(dx, dy) : K.dirOf(dx, dy); }

    // ---------------------------------------------------------------------------------------------- sound helpers
    const hushed = () => Boolean(cur && cur.rules.world !== "keep");
    function sfx(name, at, k = 1) { try { au?.sfx(name, { cut: hushed(), k, ...(at ? { x: at.x, y: at.y } : {}) }); } catch (e) { log(String(e), "warn"); } }
    function music(c, s) {
      const R = au?.raw?.(); if (!R) return;
      if (s.action === "stop" || s.action === "duck") { if (musicG) { const g = musicG; musicG = null; try { g.gain.setTargetAtTime(s.action === "duck" ? 0.25 : 0.0001, R.ctx.currentTime, 0.2); if (s.action === "stop") setTimeout(() => { try { g.disconnect(); } catch { /* */ } }, 1500); else musicG = g; } catch { /* */ } } return; }
      if (musicG) { try { musicG.disconnect(); } catch { /* */ } }
      musicG = R.ctx.createGain(); musicG.gain.value = 1; musicG.connect(R.cut);
      const MEL = (V.Audio?.MEL ?? []).flat(), N = au.NOTE ?? {}, e8 = 60 / (V.Audio?.BPM ?? 132) / 2;
      let t = 0.05, n = 0;
      for (const [note, len] of MEL) { if (n >= (s.notes ?? 16)) break; if (note !== "R" && N[note]) { const f = N[note]; au.tone({ type: "sine", f0: f, dur: 0.5, vol: 0.05, delay: t, bus: musicG, attack: 0.004 }); au.tone({ type: "sine", f0: f * 2, dur: 0.25, vol: 0.012, delay: t, bus: musicG, attack: 0.003 }); } t += len * e8 * 1.1; n++; }
    }

    // ---------------------------------------------------------------------------------------------- conditions and flags
    const flagOf = (k) => (k in sv.flags ? sv.flags[k] : vil.flags[k]);
    function test(q) {
      if (!isObj(q)) return Boolean(q);
      if (q.all) return q.all.every(test);
      if (q.any) return q.any.some(test);
      let ok = true;
      if (q.flag != null) ok = ok && (q.value !== undefined ? flagOf(q.flag) === q.value : Boolean(flagOf(q.flag)));
      if (q.not != null) ok = ok && !(String(q.not).startsWith("seen:") ? sv.seen[String(q.not).slice(5)] : flagOf(q.not));
      if (q.seen != null) ok = ok && Boolean(sv.seen[q.seen]);
      if (q.item != null) ok = ok && Boolean(game.inv?.slots?.some((s) => s?.kind === q.item));
      if (q.style != null) ok = ok && game.style === q.style;
      if (q.phase != null) ok = ok && vil.clock?.st?.phase === q.phase;
      if (q.inside != null) ok = ok && Boolean(pc.inside) === Boolean(q.inside);
      if (q.chance != null) ok = ok && Math.random() < q.chance;
      if (q.qte != null) ok = ok && (cur?.qteRes?.[q.qte] ?? null) === (q.result ?? "success");   // (a QTE's result: { qte: "s5", result: "fail" })
      if (q.doing != null) { const D = q.doing, n = npc(cur?.castMap?.get(D.who) ?? D.who); ok = ok && Boolean(n && n.act === D.act && (D.seated == null || Boolean(n.seated) === Boolean(D.seated))); }   // (C27: { doing: { who, act, seated } })
      return ok;
    }
    function setFlag(c, k, v, saved = true) {
      if (saved) { if (c.replay) return; if (v === false || v == null) delete sv.flags[k]; else sv.flags[k] = v; save(); }
      else { if (v === false || v == null) delete vil.flags[k]; else vil.flags[k] = v; }
      SC.triggers?.event?.("flag", { flag: k, value: v });
    }
    // a world step that changes the save (a reward, a saved flag): remembered so a reload never gives it twice
    const once = (c, s, fn) => { const id = s.id ?? null; if (id && sv.playing?.done?.includes(id)) return; fn(); if (id && sv.playing && !c.replay) { sv.playing.done.push(id); save(); } };

    // ---------------------------------------------------------------------------------------------- the step kinds
    const RUN = {};
    for (const k of ["walk", "run", "trot", "sneak"]) RUN[k] = function* (c, s) { yield* go(c, s, k); };
    RUN.follow = function* (c, s) {
      const a = actor(c, s.who), b = actor(c, s.target); if (!a || !b || a.pip) return log(`${c.id}: follow needs an NPC and a target`, "warn");
      const n = a.n; keep(c, n);
      const side = s.side ?? "right"; let t = 0;
      const dur = s.dur ?? 4;
      while (t < dur && !c.ff) {
        const w = whereIs(b), ow = whereIs(a);
        if (w.space === "out" && ow.space === "out") {
          const dx = side === "behind" ? 0 : side === "left" ? -9 : 9, dy = side === "behind" ? 8 : 2, tx = w.x + dx, ty = w.y + dy, d = Math.hypot(tx - n.x, ty - n.y), dt = (yield) ?? 0;
          if (d > 0.8) { const st = Math.min(d, (n.speed ?? 20) * 1.6 * dt); n.x += (tx - n.x) / d * st; n.y += (ty - n.y) / d * st; n.dir = K.dirOf(tx - n.x, ty - n.y); if (n.act !== "walk") K.setAct(n, "walk"); }
          else if (n.act !== "stand") K.setAct(n, "stand");
          t += dt;
        } else { c.indoor[n.id] = { floor: w.space, x: w.x + (side === "left" ? -14 : 14), y: w.y + 4, face: null, seat: null }; t += (yield) ?? 0; }
      }
      if (n.act === "walk") K.setAct(n, "stand");
    };
    RUN.goIn = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      const h = H(); if (!h) return;
      const D = h.FLOORS[0].spots.hall ?? h.FLOORS[0].spots.door;
      if (a.pip) yield* pipGo(c, { space: 0, x: D.x, y: D.y }, "walk", s.timeout); else yield* npcGo(c, a, { space: 0, x: D.x, y: D.y }, "walk", s.timeout);
    };
    RUN.comeOut = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      const T = { space: "out", x: L.doorPt.x + (a.pip ? 0 : 10), y: L.doorPt.y + 10 };
      if (a.pip) yield* pipGo(c, T, "walk", s.timeout); else yield* npcGo(c, a, T, "walk", s.timeout);
    };
    RUN.teleport = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      const T = place(c, s.to, spaceOf(a)); if (!T) return log(`${c.id}: can't find ${SS.placeText(s.to)}`, "warn");
      c.last[a.id] = T;
      if (s.fade && !c.ff) { const F = FX.fxOf(game); F.fade.color = "#000000"; F.fade.to = 1; F.fade.rate = 5; yield* sleep(c, 0.22); teleport(c, a, T, s.face); F.fade.to = 0; yield* sleep(c, 0.22); }
      else teleport(c, a, T, s.face);
    };
    RUN.turn = function* (c, s) { const a = actor(c, s.who); if (a) faceTo(a, s.dir); };
    RUN.face = function* (c, s) {
      for (const a of whoList(c, s.who)) {
        delete c.watch[a.id];
        if (s.dir) { faceTo(a, s.dir); continue; }
        const b = s.target?.actor != null ? actor(c, s.target.actor) : null, T = b ? null : place(c, s.target, spaceOf(a));
        const tgt = b ?? T; if (!tgt) continue;
        const d = dirTo(a, tgt); if (d) faceTo(a, d);
        if (s.keep) c.watch[a.id] = tgt;
      }
    };
    RUN.lookAt = function* (c, s) { yield* RUN.face(c, { ...s, keep: false }); };
    RUN.act = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      const times = Math.max(1, s.times ?? 1);
      if (a.pip) {
        const An = root.Pip?.Anims?.get?.(s.act); if (!An) { log(`${c.id}: Pip has no act "${s.act}"`, "warn"); return; }
        for (let i = 0; i < times && !c.ff; i++) {
          let done = false; const len = game.doSpecial(s.act, { force: true, until: s.loop ? 1e6 : s.dur, onDone: () => { done = true; } });
          if (s.loop) { c.cleanup.push(() => { if (game.special?.anim === s.act) game.endSpecial?.(); }); return; }
          yield* until(c, () => done, (s.dur ?? len ?? 2) + 1.5, `Pip's act "${s.act}"`, () => { if (game.special?.anim === s.act) game.endSpecial?.(); });
        }
        return;
      }
      const n = a.n; keep(c, n);
      const dur = s.dur ?? root.Village?.Actions?.dur?.(s.act) ?? root.Village?.Interactions?.dur?.(s.act) ?? 1.4;   // (C17: an action's own length; C19: an interaction's)
      for (let i = 0; i < times && !c.ff; i++) { K.setAct(n, s.act, s.loop ? 0 : dur); c.acts[a.id] = wall() + dur; if (s.loop) return; yield* sleep(c, dur); }
      if (!s.loop) K.setAct(n, n.id === "patches" ? "sit" : "stand");
    };
    // a group action (creator C18, shared/village-group-scenes.js): everyone walks to their spot round the anchor (stand-ins
    // wait there already), the scene plays from its own frames (the actors drawn by the group runtime in either style,
    // the real ones hidden), then each is put where it ended and let go. Outdoors only for now.
    RUN.group = function* (c, s) {
      const GS = V.GroupScenes, a = GS?.get?.(s.anim);
      if (!a) return log(`${c.id}: no group action "${s.anim}"`, "warn");
      const castIds = {}, actors = {};
      for (const r of a.roles) {
        const want = s.cast?.[r.role] ?? r.who, standIn = /^stand-in:/.test(want) || (/^ch_/.test(want) && !npc(want));
        const ac = standIn ? null : actor(c, want);
        castIds[r.role] = ac ? ac.id : want; if (ac) actors[r.role] = ac;
      }
      const T = s.at ? place(c, s.at, "out") : { space: "out", x: pc.x, y: pc.y };
      if (!T || T.space !== "out" || pc.inside) { log(`${c.id}: group actions play outdoors for now`, "warn"); return; }
      const prep = GS.prepare(a.id, { cast: castIds, at: { x: T.x, y: T.y }, heading: s.heading ?? "S", game, sfx: (n, at) => sfx(n, at) });
      if (!prep.ok) return log(`${c.id}: ${prep.msg}`, "warn");
      GS.gather(prep.show);
      c.cleanup.push(() => { if (GS.active === prep.show) GS.end(); });
      // everyone to their spots, together (the generators stepped in lockstep)
      const gens = s.walk === false ? [] : Object.entries(actors).map(([role, ac]) => { const sp = prep.spots[role], T2 = { space: "out", x: sp.x, y: sp.y, face: sp.face }; return ac.pip ? pipGo(c, T2, "walk", s.timeout, sp.face) : npcGo(c, ac, T2, "walk", s.timeout, sp.face); });
      let dt = 0; for (;;) { let any = false; for (const g of gens) { if (g.done) continue; const r = g.next(dt); if (r.done) g.done = true; else any = true; } if (!any) break; dt = (yield) ?? 0; }
      for (const [role, ac] of Object.entries(actors)) { const sp = prep.spots[role]; if (!ac.pip && s.walk === false && inHouse(ac.n)) { ac.n.inside = false; ac.n.visible = true; ac.n.seated = false; } if (ac.pip) { pc.x = sp.x; pc.y = sp.y; pc.vx = pc.vy = 0; pc.dir = sp.face; } else { keep(c, ac.n); ac.n.x = sp.x; ac.n.y = sp.y; ac.n.dir = sp.face; ac.n.look = sp.face; K.setAct(ac.n, "stand"); } }
      yield* until(c, () => GS.warm(prep.show, 8), 8, "the group's pictures");
      GS.begin(prep.show);
      let done = false; while (!done && !c.ff) done = GS.tick((yield) ?? 0);
      const fin = GS.end();
      for (const [role, ac] of Object.entries(actors)) { const q = fin?.[role]; if (!q) continue; if (ac.pip) { pc.x = q.x; pc.y = q.y; pc.dir = q.face; } else { ac.n.x = q.x; ac.n.y = q.y; ac.n.dir = q.face; ac.n.look = q.face; } }
    };
    RUN.use = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      const T = place(c, { obj: s.obj }, spaceOf(a)); if (T && !a.pip) { const d = dirTo(a, T); if (d) faceTo(a, d); }
      // (creator C19: an object with interactions, e.g. "cornBroom" or "yoyo": its use (or work, trick…) animation, or the one named in act)
      const IX = root.Village?.Interactions, ixU = IX && !s.lamp && !s.fire && !s.door ? (IX.has(s.act) ? IX.use(s.act).use : IX.usesFor(s.obj, ["use", "work", "trick", "play", "idle"])[0]) : null;
      if (ixU) {
        const len = IX.dur(ixU.id), d = s.dur ?? (ixU.loop ? Math.max(len, 1.2) : len);
        if (a.pip) game.doSpecial(ixU.id, { force: true, until: ixU.loop ? d : null }); else { keep(c, a.n); K.setAct(a.n, ixU.id, ixU.loop ? d : len); }
        yield* sleep(c, d);
        if (a.pip) { if (game.special?.anim === ixU.id) game.endSpecial?.(); } else K.setAct(a.n, "stand");
        return;
      }
      const act = s.act ?? (s.lamp === "on" ? "lightLantern" : s.fire ? "poke" : "give");
      if (!a.pip) { keep(c, a.n); K.setAct(a.n, act, s.dur ?? 1.2); }
      else if (root.Pip?.Anims?.get?.(s.act)) game.doSpecial(s.act, { force: true });
      else if (!s.act && !s.lamp && !s.fire && !s.door) { const va = root.Village?.ActSets?.useAnim?.(s.obj, game); if (va) game.doSpecial(va, { force: true, until: s.dur ?? 1.2 }); }   // (creator C40.4: Pip uses a piece by its family's animation set)
      yield* sleep(c, (s.dur ?? 1.2) * 0.6);
      if (s.lamp) RUN.lamp(c, { lamp: s.obj, state: s.lamp }).next();
      if (s.fire) RUN.fire(c, { fire: s.obj, action: s.fire }).next();
      if (s.door) RUN.door(c, { door: s.obj, state: s.door }).next();
      yield* sleep(c, (s.dur ?? 1.2) * 0.4);
      if (!a.pip) K.setAct(a.n, "stand");
    };
    RUN.pickUp = function* (c, s) { const a = actor(c, s.who); if (!a) return; if (a.pip) { if (!c.replay) game.inv?.add?.(s.item, 1); sfx("pickup", pc); } else { keep(c, a.n); a.n.held = s.item; } };
    RUN.putDown = function* (c, s) { const a = actor(c, s.who); if (!a) return; if (!a.pip) a.n.held = null; };
    function hand(c, from, to, item) {
      if (from.pip) { const i = game.inv?.slots?.findIndex((q) => q?.kind === item) ?? -1; if (i >= 0 && !c.replay) game.inv.take(i); } else from.n.held = null;
      if (to.pip) { if (!c.replay && !game.inv?.add?.(item, 1)) game.inv?.spawn?.(item, pc.x + 8, pc.y + 4); sfx("pickup", pc); } else { keep(c, to.n); to.n.held = item; }
    }
    RUN.give = function* (c, s) { const a = actor(c, s.who), b = actor(c, s.to); if (!a || !b) return; if (!a.pip) K.setAct(a.n, "give", 1); once(c, s, () => hand(c, a, b, s.item)); yield* sleep(c, 0.8); };
    RUN.take = function* (c, s) { const a = actor(c, s.who), b = actor(c, s.from); if (!a || !b) return; once(c, s, () => hand(c, b, a, s.item)); yield* sleep(c, 0.6); };
    RUN.sit = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      if (a.pip) { const o = game.world.all().filter((q) => q.actions?.includes("sit")).map((q) => ({ q, d: Math.hypot(q.x - pc.x, q.y - pc.y) })).sort((p, q) => p.d - q.d)[0]; if (o && o.d < 40 && pc.sitOn) pc.sitOn(o.q); else log(`${c.id}: no seat near Pip`, "warn"); yield* sleep(c, 0.6); return; }
      const n = a.n; keep(c, n);
      const T = s.at ? place(c, s.at, spaceOf(a)) : null;
      if (T && T.space !== "out") { c.indoor[n.id] = { floor: T.space, x: T.x, y: T.y, face: T.face, seat: T.seat ?? null }; n.seated = true; K.setAct(n, "sit"); yield* sleep(c, 0.8); return; }
      K.setAct(n, "sitDown", 1); yield* sleep(c, 0.9); n.seated = true; K.setAct(n, "sit");
    };
    RUN.stand = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      if (a.pip) { if (["sitting", "lying", "sitGround", "sleep"].includes(pc.state)) game.wake = true; yield* sleep(c, 0.6); return; }
      const n = a.n; keep(c, n); if (c.indoor[n.id]) c.indoor[n.id].seat = null; if (n.seated) { K.setAct(n, n.id === "grandpip" ? "getUp" : "standUp", 1); yield* sleep(c, 1); } n.seated = false; K.setAct(n, "stand");
    };
    RUN.sleep = function* (c, s) { const a = actor(c, s.who); if (!a) return; if (a.pip) { pc.idleT = 1e6; return; } keep(c, a.n); a.n.face = "sleep"; K.setAct(a.n, a.n.id === "grandpip" ? "doze" : a.n.id === "mom" ? "stand" : "nap"); };
    RUN.wake = function* (c, s) { const a = actor(c, s.who); if (!a) return; if (a.pip) { pc.idleT = 0; if (pc.state === "sleep") game.wake = true; return; } a.n.face = "neutral"; K.setAct(a.n, "stand"); };
    RUN.jump = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      const times = clamp(s.times ?? 1, 1, 20);
      if (a.pip) {
        for (let i = 0; i < times && !c.ff; i++) {
          c.pip.jump = true;
          yield* until(c, () => pc.state === "jumpStart" || pc.state === "air" || pc.z > 0.5, 1, "Pip's jump starts");
          c.pip.jump = false;
          yield* until(c, () => pc.z <= 0.01 && !["jumpStart", "air"].includes(pc.state), 2.5, "Pip lands");
          yield* until(c, () => pc.state !== "land", 0.6, "Pip's landing");
        }
        return;
      }
      const n = a.n; keep(c, n);
      const animal = !PEOPLE.has(n.id);
      for (let i = 0; i < times && !c.ff; i++) {
        if (animal) K.setAct(n, "hop", 0.45);
        let t = 0; const z0 = n.z ?? 0;
        while (t < 0.45 && !c.ff) { const dt = (yield) ?? 0; t += dt; n.z = z0 + Math.max(0, Math.sin(Math.PI * clamp(t / 0.45, 0, 1))) * (animal ? 8 : 6); }
        n.z = z0;
      }
      if (animal) K.setAct(n, n.id === "patches" ? "sit" : "stand");
    };
    RUN.say = function* (c, s) { const a = actor(c, s.who); if (a) yield* speak(c, a, Array.isArray(s.pick) && s.pick.length ? s.pick[Math.floor(Math.random() * s.pick.length)] : s.text, s.mood ?? "neutral", s.dur); };
    RUN.think = function* (c, s) { const a = actor(c, s.who); if (a) yield* speak(c, a, a.pip ? "(" + s.text + ")" : s.text, "neutral", s.dur, { think: true }); };
    RUN.shout = function* (c, s) { const a = actor(c, s.who); if (a) yield* speak(c, a, /[!?]$/.test(s.text) ? s.text : s.text + "!", "excited", s.dur); };
    RUN.conversation = function* (c, s) { for (const l of s.lines ?? []) { if (c.ff) return; const a = actor(c, l.who); if (a) yield* speak(c, a, l.text, l.mood ?? "neutral", l.dur); } };
    RUN.emote = function* (c, s) { const a = actor(c, s.who); if (!a) return; if (!c.ff) emote(a, s.emote); yield* sleep(c, 0.9); };
    RUN.expression = function* (c, s) { const a = actor(c, s.who); if (!a) return; if (a.pip) { pc.mood = s.face === "smile" ? "happy" : s.face; pc.moodT = 4; } else { keep(c, a.n); a.n.face = s.face; } };
    RUN.spawn = function* (c, s) { const a = actor(c, s.who) ?? (game.cast?.spawn?.(c?.castMap?.get(s.who) ?? s.who, { by: "scene" }), actor(c, s.who)); if (!a || a.pip) return;   // (a cast member not in the game yet comes in: shared/village-cast.js, creator C11)
      const T = s.at ? place(c, s.at, "out") : { space: "out", x: a.n.x, y: a.n.y }; if (!T) return; teleport(c, a, T); a.n.hidden = false; };
    RUN.despawn = function* (c, s) {
      const a = actor(c, s.who); if (!a || a.pip) return;
      if (a.n.cast && game.cast) { game.cast.despawn(a.id); return; }   // (a cast member leaves the game: creator C11)
      const n = a.n; keep(c, n);
      n.visible = false; n.inside = true; n.seated = false; delete c.indoor[n.id];
      if (H()?.followers[n.id]) delete H().followers[n.id];
      c.indoor[n.id] = { floor: 0, x: H()?.FLOORS?.[0]?.spots?.washroom?.x ?? 153, y: H()?.FLOORS?.[0]?.spots?.washroom?.y ?? 24, hide: true, face: null, seat: null };
    };
    RUN.outfit = function* (c, s) {
      const a = actor(c, s.who); if (!a) return;
      if (!a.pip) { log(`${c.id}: outfits are Pip's for now (the cast runtime, C11, dresses the others)`, "warn"); return; }
      const W = game.wardrobe; if (!W || !V.Wardrobe?.ITEMS?.[s.item]) return log(`${c.id}: no wearable "${s.item}"`, "warn");
      const slot = V.Wardrobe.ITEMS[s.item].slot, was = W.worn?.[slot] ?? null, owned = W.owns?.(s.item);
      if (!s.keep || c.replay) c.cleanup.push(() => { try { if (was) W.wear(was); else W.toggle?.(s.item); if (!owned) W.unown?.(s.item); game.onWear?.(); } catch { /* */ } });
      try { W.own?.(s.item); W.wear(s.item); game.onWear?.(); } catch (e) { log(String(e), "warn"); }
    };
    RUN.door = function* (c, s) {
      const open = (s.state ?? "open") === "open";
      if (s.door === "front" || s.door === "frontDoor") { vil.house.door = open ? 1 : 0; sfx(open ? "door" : "latch", L.doorPt); return; }
      const h = H(); if (!h) return;
      (h.doorHold ??= {})[s.door] = { open, until: game.t + (s.hold ?? 6) };
      sfx("door", pc, 0.6);
    };
    RUN.lamp = function* (c, s) {
      const h = H(); if (!h) return;
      const on = (s.state ?? "on") === "on";
      h.lightOver[s.lamp] = { on, until: game.t + (s.hold ?? 900) };
      sfx(on ? "lantern" : "blow", pc, 0.5);
    };
    RUN.fire = function* (c, s) { try { V.Fire?.act?.(s.fire ?? "hearth", s.action ?? "light", "scene"); } catch (e) { log(String(e), "warn"); } };
    RUN.flag = function* (c, s) { once(c, s, () => setFlag(c, s.flag, s.value === undefined ? true : s.value, s.saved !== false)); };
    RUN.reward = function* (c, s) {
      if (c.replay) return;
      once(c, s, () => {
        if (s.item) for (let i = 0; i < (s.n ?? 1); i++) { V.Inventory?.ensure?.(s.item); if (!game.inv?.add?.(s.item, 1)) game.inv?.spawn?.(s.item, pc.x + 8, pc.y + 4); }
        if (s.xp) game.progress?.add?.(s.xp, "scene " + c.id);
      });
      if (s.item && !c.ff) sfx("pickup", pc);
    };
    // (C27: the yard's props, as the family's own code changes them)
    RUN.prop = function* (c, s) {
      const who = s.who ? actor(c, s.who) : null, n = who?.n;
      if (s.prop === "laundry" && s.action === "fresh") { K.habits?.laundryFresh?.(); return; }
      if (s.prop === "laundry" && s.action === "hang") { const l = c.piece; const dur = s.dur ?? 1.6, rise = s.rise ?? 1.4; let t = 0; while (t <= dur && !c.ff) { if (l) l.hung = Math.min(1, t / rise); t += (yield) ?? 0; } if (l) l.hung = Math.max(l.hung ?? 0, c.ff ? 1 : Math.min(1, t / rise)); return; }
      if (s.prop === "basket" && vil.basket && n) { if (s.action === "down") { vil.basket.x = n.x - 6 * sc; vil.basket.y = n.y + 2 * sc; vil.basket.visible = true; n.held = null; } else { vil.basket.visible = false; n.held = "basket"; } keep(c, n); return; }
      if (s.prop === "quilt") { vil.house.quilt = s.action !== "off"; return; }
    };
    RUN.routine = function* (c, s) {
      const a = actor(c, s.who); if (!a || a.pip) return;
      const H2 = K.habits ?? {}, n = a.n;
      const gen = s.routine === "sigh" ? H2.sigh?.(n, s.mood ?? "smile") : s.routine === "mannerism" && n.id === "mom" ? H2.mannerism?.() : s.routine === "jig" && n.id === "mom" ? H2.jig?.(null) : null;
      if (!gen) return log(`${c.id}: ${n.id} has no "${s.routine}"`, "warn");
      yield* job(c, n, gen, 12, `${n.id}: ${s.routine}`);
    };
    RUN.beat = function* (c, s) { if (!c.replay) once(c, s, () => game.episodes?.beat?.(s.beat)); };
    RUN.moment = function* (c, s) { c.after.push(() => vil.trigger?.(s.moment)); };
    // (C27: from a beat, until a beat; already playing (the step before started it), it just waits; in a replay (test
    // play) it runs in the Cutscenes player's sandbox, so the save is never touched and everything is put back after)
    const legacyRun = {};   // scene → { replay: kind | null, max: the furthest beat reached }
    function legacyPlaying(id) {
      const R = legacyRun[id]; if (!R) return false;
      if (R.replay) return game.replays?.playing === R.replay;
      return !LEGACY[id].over(game);
    }
    function beatIx(Lg, b) { return b == null ? -1 : (Lg.beats ?? []).findIndex((q) => q.id === b); }
    function* legacyWait(c, id, Lg, untilBeat, timeout) {
      const R = legacyRun[id], want = beatIx(Lg, untilBeat), max = clamp(timeout ?? 120, 0, 600);
      let t = 0, lastBeat = null;
      for (;;) {
        // (the furthest beat it has reached: beats only go forward)
        (Lg.beats ?? []).forEach((b, i) => { if (i > R.max) { let at = false; try { at = b.at(game); } catch { /* */ } if (at) { R.max = i; } } });
        if (R.max >= 0 && Lg.beats[R.max].id !== lastBeat) { lastBeat = Lg.beats[R.max].id; c.legacyBeat = id + ":" + lastBeat; }
        const over = !legacyPlaying(id);
        if (over) { delete legacyRun[id]; return "over"; }
        if (want >= 0 && R.max >= want) return "beat";
        if (c.ff) return "ff";
        if (t >= max) { log(`${c.id}: "the hand-made scene ${id}" timed out after ${max} s (carried on)`, "warn"); c.timeouts++; return "timeout"; }
        t += (yield) ?? 0;
      }
    }
    RUN.legacy = function* (c, s) {
      const id = s.scene;
      if (/^moment:/.test(id)) { c.after.push(() => vil.trigger?.(id.slice(7))); return; }
      const Lg = LEGACY[id]; if (!Lg || typeof Lg !== "object") return log(`${c.id}: no hand-made scene "${id}"`, "warn");
      if (c.ff) return;   // (a skip never plays a hand-made scene)
      if (s.from != null && beatIx(Lg, s.from) < 0) log(`${c.id}: the hand-made scene "${id}" has no beat "${s.from}" (from its start)`, "warn");
      if (s.until != null && beatIx(Lg, s.until) < 0) log(`${c.id}: the hand-made scene "${id}" has no beat "${s.until}" (waits for its end)`, "warn");
      if (!legacyPlaying(id)) {
        const b = (Lg.beats ?? [])[beatIx(Lg, s.from)] ?? null;
        let ok = false;
        try {
          if (c.replay && game.replays?.play) {
            // (test play: the sandbox; a beat with its own sandbox (the letter's bedroom, its morning) starts there)
            const kind = b?.replay ?? Lg.replay;
            const then = b && !b.replay && b.enter ? () => b.enter(game) : null;
            ok = game.replays.play(kind, { then, by: "scene" });
            if (ok) legacyRun[id] = { replay: kind, max: Math.max(-1, beatIx(Lg, s.from) - 1) };
            else log(`${c.id}: the sandbox said: ${game.replays.busy ?? "no"}`, "warn");
          } else {
            ok = b?.start ? b.start(game) : Lg.start(game, { replay: c.replay });
            if (ok && b && !b.start && b.enter) b.enter(game);
            if (ok) legacyRun[id] = { replay: null, max: Math.max(-1, beatIx(Lg, s.from) - 1) };
          }
        } catch (e) { log(String(e), "warn"); ok = false; }
        if (!ok) return log(`${c.id}: the hand-made scene "${id}" didn't start`, "warn");
        if (c.replay && legacyRun[id]?.replay) c.cleanup.push(() => { if (legacyRun[id] && game.replays?.playing === legacyRun[id].replay) { try { game.replays.stop(); } catch { /* */ } } delete legacyRun[id]; });
      }
      c.inLegacy = id;
      const how = yield* legacyWait(c, id, Lg, s.until, s.timeout);
      c.inLegacy = null;
      if (how === "over") SC.triggers?.event?.("legacyEnd", { scene: id });
    };
    // ---- the camera
    function camTarget(c, s) {
      if (s.to) { const T = place(c, s.to, pc.inside && H() ? H().floor : "out"); if (!T) return null; const w = toWorld(T); return () => w; }
      const who = whoList(c, s.who ?? "pip"); if (!who.length) return null;
      return () => { const ps = who.map((a) => toWorld(whereIs(a))).filter(Boolean); if (!ps.length) return { x: pc.x, y: pc.y }; return { x: ps.reduce((q, p) => q + p.x, 0) / ps.length, y: ps.reduce((q, p) => q + p.y, 0) / ps.length - 10 }; };
    }
    RUN.camera = function* (c, s) {
      const zoom = game.cam?.zoom ?? 1, sh = game.cam?.shake ?? null, dur = s.mode === "cut" ? 0 : s.dur ?? 1.5;
      if (s.mode === "pip") { game.cam = { mode: "back", from: null, t0: wall(), dur, zoom, shake: sh }; yield* sleep(c, dur); return; }
      const tf = camTarget(c, s); if (!tf) return log(`${c.id}: the camera can't find its target`, "warn");
      if (s.mode === "pan" || s.mode === "cut") { const to = tf(); game.cam = { mode: "pan", from: null, to, t0: wall(), dur, zoom, shake: sh }; yield* sleep(c, dur); return; }
      game.cam = { mode: "follow", from: null, target: tf, t0: wall(), dur: s.dur ?? 0.8, zoom, shake: sh };
      yield* sleep(c, Math.min(s.dur ?? 0.8, 0.8));
    };
    RUN.zoom = function* (c, s) { const z = s.level === 2 ? 2 : 1; yield* sleep(c, s.dur ?? 0); if (game.cam) game.cam.zoom = z; else game.cam = { mode: null, zoom: z }; };
    RUN.shake = function* (c, s) { if (!FX.reducedMotion(game) && !c.ff) (game.cam ??= { mode: null, zoom: 1 }).shake = { s: clamp(s.strength ?? 2, 1, 6), until: wall() + (s.dur ?? 0.6) }; yield* sleep(c, s.dur ?? 0.6); };
    RUN.letterbox = function* (c, s) { const F = FX.fxOf(game); F.boxTo = s.on === false ? 0 : 1; F.boxRate = 1 / Math.max(0.05, s.dur ?? 0.5); yield* sleep(c, s.dur ?? 0.5); };
    // ---- look and sound
    RUN.fade = function* (c, s) { const F = FX.fxOf(game); F.fade.color = s.color ?? "#000000"; F.fade.to = (s.dir ?? "out") === "out" ? 1 : 0; F.fade.rate = 1 / Math.max(0.05, s.dur ?? 0.8); yield* sleep(c, s.dur ?? 0.8); };
    RUN.flash = function* (c, s) { if (c.ff) return; const F = FX.fxOf(game); F.flash.color = s.color ?? "#ffffff"; F.flash.a = 1; F.flash.rate = 1 / Math.max(0.05, s.dur ?? 0.35); yield* sleep(c, s.dur ?? 0.35); };
    RUN.lightning = function* (c, s) {
      if (c.ff) return;
      const F = FX.fxOf(game); F.flash.color = "#f4f6ff"; F.flash.a = 1; F.flash.rate = 3.2; F.bolt = { x: rnd(0.3, 0.7), age: 0, seed: 1 + Math.floor(Math.random() * 1e6) };
      if (s.thunder !== false) setTimeout(() => { try { au?.thunder?.(1, 1, { cut: hushed() }); } catch { /* */ } }, (s.delay ?? 0.6) * 1000);
      yield* sleep(c, 0.8);
    };
    RUN.tint = function* (c, s) { const F = FX.fxOf(game); F.tint.color = s.color ?? "#1a2050"; F.tint.to = clamp(s.amount ?? 0.3, 0, 1); F.tint.vig = clamp(s.vignette ?? 0, 0, 1); F.tint.rate = 1 / Math.max(0.05, s.dur ?? 0.8); yield* sleep(c, s.dur ?? 0.8); };
    RUN.music = function* (c, s) { if (!c.ff) music(c, s); else if (s.action === "stop") music(c, s); };
    RUN.sound = function* (c, s) { if (c.ff) return; const T = s.at ? toWorld(place(c, s.at, "out")) : null; sfx(s.name, T, s.k ?? 1); };
    RUN.weather = function* (c, s) { const wx = vil.weather?.st; if (!wx) return; if (!s.keep || c.replay) { const was = wx.mode; c.cleanup.push(() => vil.setWeather(was)); } vil.setWeather(s.kind); };
    RUN.time = function* (c, s) { const st = vil.clock?.st; if (!st) return; if (!s.keep || c.replay) { const was = st.mode; c.cleanup.push(() => vil.setSky(was)); } vil.setSky(s.at); };
    RUN.title = function* (c, s) { if (c.ff) return; FX.text(game, s.kind ?? "title", s.text, s.dur ?? 2.5); yield* sleep(c, s.dur ?? 2.5); };
    // ---- control
    RUN.wait = function* (c, s) { yield* sleep(c, s.dur ?? 1); };
    RUN.waitUntil = function* (c, s) {
      const a = s.who ? actor(c, s.who) : null, to = s.timeout ?? SS.LIMITS.wait;
      switch (s.until) {
        case "arrive": { const T = place(c, s.at, a ? spaceOf(a) : "out"); if (!a || !T) return; yield* until(c, () => { const w = whereIs(a); return w.space === T.space && Math.hypot(w.x - T.x, w.y - T.y) < 10; }, to, `${a.id} arrives`, () => { if (!c.control) teleport(c, a, T); }); return; }
        case "actEnd": yield* until(c, () => a?.pip ? !game.special : wall() >= (c.acts[a?.id] ?? 0), to, "the act ends"); return;
        case "lineEnd": yield* until(c, () => wall() >= (c.lines[a?.id] ?? 0), to, "the line ends"); return;
        case "flag": yield* until(c, () => Boolean(flagOf(s.flag)), to, `the flag ${s.flag}`); return;
        case "area": { const A = s.area ?? {}; yield* until(c, () => { const w = whereIs(a ?? { pip: true }); return (A.floor == null || FLOOR[A.floor] === w.space) && w.x >= A.x0 && w.x <= A.x1 && w.y >= A.y0 && w.y <= A.y1; }, to, "someone in the area"); return; }
        case "input": { c.input = { got: false, box: FX.prompt(game, s.prompt ?? "Press E to continue") }; yield* until(c, () => c.input?.got, to, "the player's key"); c.input?.box?.close(); c.input = null; return; }
        case "cond": yield* until(c, () => test(s.if), to, "the condition"); return;   // (C27)
      }
    };
    RUN.together = function* (c, s) {
      const kids = (s.steps ?? []).map((x) => ({ s: x, gen: stepGen(c, x), delay: x.after ?? 0, done: false }));
      const join = s.join ?? "all";
      let dt = 0;
      for (;;) {
        for (const k of kids) {
          if (k.done) continue;
          if (k.delay > 0 && !c.ff) { k.delay -= dt; continue; }
          const r = k.gen.next(dt); if (r.done) k.done = true;
        }
        const met = join === "all" ? kids.every((k) => k.done) : join === "any" ? kids.some((k) => k.done) : kids.find((k) => k.s.id === join)?.done ?? kids.every((k) => k.done);
        if (met || !kids.length) { for (const k of kids) if (!k.done) c.bg.push(k.gen); return; }
        dt = (yield) ?? 0;
      }
    };
    RUN.branch = function* (c, s) { const arm = test(s.if) ? s.then : s.else; c.path.push(arm === s.then ? "then" : "else"); yield* runList(c, arm ?? []); };
    RUN.choice = function* (c, s) {
      const ch = s.choices ?? [], def = clamp(s.default ?? 0, 0, Math.max(0, ch.length - 1));
      let pick = def;
      if (!c.ff && ch.length) {
        const box = FX.choice(game, { prompt: s.prompt, choices: ch, def }); c.choice = box;
        yield* until(c, () => box.picked != null, s.timeout ?? 30, "the player's choice");
        pick = box.picked ?? def; box.close(); c.choice = null;
      }
      c.path.push("choice:" + pick);
      yield* runList(c, ch[pick]?.steps ?? []);
    };
    RUN.loop = function* (c, s) {
      if (s.over === "laundry") {   // (C27: once for each piece still to hang)
        for (const l of [...(vil.laundry ?? [])]) { if ((l.hung ?? 0) >= 1) continue; c.piece = l; yield* runList(c, s.steps ?? []); if (c.ended) return; }
        c.piece = null; return;
      }
      const cap = clamp(s.cap ?? 10, 1, SS.LIMITS.loopCap), n = s.until ? cap : clamp(s.times ?? 2, 1, cap);
      for (let i = 0; i < n; i++) { if (s.until && test(s.until)) break; yield* runList(c, s.steps ?? []); if (c.ended) return; if (!c.ff) yield; }
    };
    RUN.call = function* (c, s) {
      const d = docs.get(s.scene); if (!d) return log(`${c.id}: no scene "${s.scene}" to call`, "warn");
      if ((c.depth ?? 0) > 4) return log(`${c.id}: calls nested too deep`, "warn");
      c.depth = (c.depth ?? 0) + 1;
      for (const r of d.cast) if (!c.castMap.has(r.role)) c.castMap.set(r.role, r.who);
      yield* runList(c, d.steps);
      c.depth--;
    };
    RUN.checkpoint = function* (c, s) { if (sv.playing && !c.replay && s.id) { sv.playing.checkpoint = s.id; save(); } };
    RUN.end = function* (c, s) { c.outcome = s.outcome ?? "end"; c.ended = true; };
    RUN.control = function* (c, s) { c.control = s.on !== false; if (c.control) { c.pip.walk = null; c.pip.push = null; } };
    // a quick-time event (creator C24, shared/village-scene-qte.js): the prompt and the task, then the arm of its result;
    // retries only when the author sets them (fail forward, decision O38); a skip or Esc takes the default arm (O35)
    RUN.qte = function* (c, s) {
      const Q = V.SceneQte, def = s.default ?? "success", key = s.id ?? "qte";
      const tries = (c.qteTries ??= {});
      let res = def;
      for (let guard = 0; guard < 8; guard++) {
        if (c.ff || !Q) { res = def; break; }
        const n = tries[key] ?? 0;
        res = yield* Q.run(game, c, s, { log, note: n > 0 ? s.retryLine ?? "Try again!" : null });
        const again = !c.ff && (res === "fail" || (s.retryOn === "notSuccess" && res === "partial")) && n < clamp(s.retry ?? 0, 0, 5);
        if (!again) break;
        tries[key] = n + 1;
        log(`${c.id}: QTE ${key}: ${res}, try ${n + 2}`);
        if (s.retryFrom) { c.jump = s.retryFrom; return; }   // (back to an earlier step: runList finds it)
      }
      delete tries[key];
      (c.qteRes ??= {})[key] = res;
      c.path.push(`qte:${key}:${res}`);
      SC.lastQte = { id: key, result: res, kind: s.kind };
      yield* runList(c, s.arms?.[res] ?? []);
    };

    function* stepGen(c, s) {
      const fn = RUN[s?.do];
      if (!fn) { log(`${c.id}: no player for "${s?.do}"`, "warn"); return; }
      c.cur = s.id ?? s.do;
      try { yield* fn(c, s); } catch (e) { log(`${c.id}: step ${s.id ?? s.do} failed: ${e?.message ?? e}`, "warn"); }
      c.count++;
    }
    function* runList(c, steps, top = false) {
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        if (c.ended) return;
        if (s.wait === false) { c.bg.push(stepGen(c, s)); continue; }
        if (s.after && !c.ff) yield* sleep(c, s.after);
        yield* stepGen(c, s);
        // (a QTE's retry from an earlier step: found in this list, or handed up to the list that holds it)
        if (c.jump) { const j = steps.findIndex((q) => q?.id === c.jump); if (j >= 0) { c.jump = null; i = j - 1; continue; } if (top) { log(`${c.id}: no step "${c.jump}" to go back to`, "warn"); c.jump = null; } else return; }
        if (c.stepMode && !c.ff && !c.depth) { c.frozen = true; yield; }
      }
    }

    // ---------------------------------------------------------------------------------------------- start, tick, finish
    SC.canStart = (doc, o = {}) => {
      if (cur) return "another scene is playing";
      if (game.cutscene?.playing) return "the bedroom cutscene is playing";
      if (["bedtime", "morning"].includes(vil.stage?.name) || vil.flags.bed) return "it's bedtime (or the morning)";
      if (!o.force && game.story?.isOpen) return "the story is on";
      return null;
    };
    SC.play = (id, o = {}) => {
      const doc = typeof id === "object" ? SS.normalise(id) : docs.get(id);
      if (!doc) { SC.busy = `no scene "${id}"`; return false; }
      const why = SC.canStart(doc, o); if (why) { SC.busy = why; log(`${doc.id}: can't start: ${why}`); return false; }
      const errs = SS.validate(doc).filter((q) => q.level === "error");
      if (errs.length) { SC.busy = `"${doc.id}" has ${errs.length} error(s): ${errs[0].path} ${errs[0].msg}`; log(SC.busy, "warn"); return false; }
      const rules = doc.rules, replay = Boolean(o.replay);
      const castMap = new Map(doc.cast.map((r) => [r.role, r.who]));
      const ids = [...new Set(doc.cast.map((r) => r.who).filter((w) => npc(w)))];
      const c = cur = { id: doc.id, doc, rules, castMap, replay, onDone: o.onDone ?? null, t: 0, ff: false, ended: false, frozen: false, stepMode: Boolean(o.step), control: rules.input === "free",
        pip: { walk: null, push: null, jump: false }, watch: {}, indoor: {}, touched: new Set(), last: {}, lines: {}, acts: {}, bg: [], cleanup: [], after: [], path: [], count: 0, timeouts: 0, outcome: "end",
        stage: "cutscene:" + doc.id, cur: null, input: null, choice: null, started: wall(), prio: o.prio ?? rules.prio ?? 2 };
      SC.playing = doc.id; SC.busy = null;
      // the stage: the cast is claimed (a story scene, prio 3, takes it; the family's everyday showpieces give way)
      const st = vil.stage;
      if (st) { if (st.name && st.name !== c.stage) { try { vil.endScene?.(); } catch { /* */ } } st.name = c.stage; st.prio = Math.max(3, c.prio); st.since = vil.t; st.cast = new Set(ids); for (const w of ids) { const n = npc(w); n.sceneBy = c.stage; } }
      vil.reserved = null;
      if (!vil.flags.scene) { vil.flags.scene = c.stage; c.ownFlag = true; }
      for (const w of ids) keep(c, npc(w));
      game.inv?.close?.();
      if (!replay) { sv.playing = { id: doc.id, done: [], checkpoint: null }; save(); }
      // (from: a step id at the top level; a checkpoint to resume at)
      let steps = doc.steps, before = []; const from = o.from ?? (!replay ? sv.resume?.[doc.id] : null);
      if (from) { const i = steps.findIndex((s) => s.id === from); if (i > 0) { before = steps.slice(0, i); steps = steps.slice(i); } if (sv.resume) delete sv.resume[doc.id]; }
      // (ff: the Scenes workspace's test play from a step, creator C23: the steps before it are fast-forwarded at once,
      // the way a skip does, so everyone is where those steps leave them; then it plays on from there)
      if (o.ff && before.length) {
        c.ff = true; const g = runList(c, before);
        for (let k = 0; k < 20000; k++) { if (g.next(0).done) break; }
        for (let k = 0; k < 20000 && c.bg.length; k++) for (let j = c.bg.length - 1; j >= 0; j--) if (c.bg[j].next(0).done) c.bg.splice(j, 1);
        c.ff = false; c.fastForwarded = before.length; log(`${doc.id}: ${before.length} step(s) fast-forwarded (from ${from})`);
      }
      c.main = (function* () { if (rules.letterbox !== false) { const F = FX.fxOf(game); F.boxTo = 1; F.boxRate = 2; } yield* runList(c, steps, true); })();
      FX.hint(game, rules.skip !== "never", rules.skip !== "never" ? "Esc: skip" : "");
      last = wall();
      log(`${doc.id}: playing${replay ? " (a replay)" : ""}`);
      return true;
    };
    function pump(c, dt) {
      // the main line, then the background steps (a "don't wait" step, the rest of a together group that ended early)
      if (c.main) { const r = c.main.next(dt); if (r.done) c.main = null; }
      for (let i = c.bg.length - 1; i >= 0; i--) { const r = c.bg[i].next(dt); if (r.done) c.bg.splice(i, 1); }
    }
    function fastForward(c) {
      c.ff = true; c.frozen = false;
      for (let g = 0; g < 20000 && (c.main || c.bg.length); g++) pump(c, 0);
      if (c.main || c.bg.length) { log(`${c.id}: the fast-forward didn't finish (stopped)`, "warn"); try { c.main?.return?.(); } catch { /* */ } for (const b of c.bg) { try { b.return?.(); } catch { /* */ } } c.main = null; c.bg = []; }
    }
    // the end: outcomes, lives back, the camera on Pip, the farm's sounds back
    function finish(c, how) {
      if (cur !== c) return;
      if (how !== "stop") fastForward(c);
      else { try { c.main?.return?.(); } catch { /* */ } for (const b of c.bg) { try { b.return?.(); } catch { /* */ } } c.main = null; c.bg = []; }
      cur = null; SC.playing = null;
      for (const f of c.cleanup) { try { f(); } catch (e) { log(String(e), "warn"); } }
      if (c.choice) c.choice.close(); if (c.input?.box) c.input.box.close();
      if (game.sceneQte) game.sceneQte = null;
      // the outcome (not for a replay, never for a dev stop)
      if (how !== "stop" && !c.replay) applyOutcome(c.doc, c.outcome);
      // everyone gets their own life back; the stage is free
      for (const id of c.touched) { const n = npc(id); if (!n) continue; n.z = n.z > 0 && PEOPLE.has(id) ? 0 : n.z; try { K.assign(n, n.life(), "life"); } catch (e) { log(String(e), "warn"); } }
      const st = vil.stage; if (st?.name === c.stage) { for (const n of Object.values(vil.npcs)) if (n.sceneBy === c.stage) n.sceneBy = null; st.name = null; st.prio = 0; st.cast = new Set(); }
      if (c.ownFlag && vil.flags.scene === c.stage) vil.flags.scene = null;
      if (game.special && !["banjoDance", "bopAlong", "whistle"].includes(game.special.anim) && how !== "stop") { /* (a move of Pip's carries on to its end) */ }
      pc.vx = pc.vy = 0;
      // the camera back on Pip, the bars and fades away (eased over a moment; a skip snaps)
      const F = FX.fxOf(game);
      if (how === "end") { F.boxTo = 0; F.boxRate = 2; F.fade.to = 0; F.tint.to = 0; game.cam = game.cam?.mode && game.cam.mode !== "back" ? { mode: "back", from: null, t0: wall(), dur: 0.8, zoom: 1 } : null; }
      else FX.reset(game);
      FX.hint(game, false);
      if (musicG) music(c, { action: "stop" });
      if (!c.replay) { sv.playing = null; save(); }
      for (const f of c.after) setTimeout(f, 0);
      log(`${c.id}: ${how} (${c.count} steps${c.timeouts ? `, ${c.timeouts} timed out` : ""}${c.path.length ? `, took ${c.path.join(" ")}` : ""})`);
      SC.lastResult = { id: c.id, how, outcome: c.outcome, steps: c.count, timeouts: c.timeouts, path: [...c.path], ms: Math.round((wall() - c.started) * 1000) };
      if (!c.replay) SC.triggers?.event?.("sceneEnd", { scene: c.id, outcome: c.outcome });
      try { c.onDone?.(SC.lastResult); } catch (e) { log(String(e), "warn"); }
    }
    function applyOutcome(doc, name) {
      const O = doc.outcomes?.[name] ?? doc.outcomes?.end ?? {};
      for (const [k, v] of Object.entries(O.flags ?? {})) { if (v === false || v == null) delete sv.flags[k]; else sv.flags[k] = v; }
      const done = new Set(sv.playing?.done ?? []);
      for (const [i, g] of (O.give ?? []).entries()) { if (done.has("outcome#" + i)) continue; const kind = typeof g === "string" ? g : g.item, n = typeof g === "string" ? 1 : g.n ?? 1; for (let j = 0; j < n; j++) { V.Inventory?.ensure?.(kind); if (!game.inv?.add?.(kind, 1)) game.inv?.spawn?.(kind, pc.x + 8, pc.y + 4); } }
      const e = sv.seen[doc.id] ?? { n: 0 }; sv.seen[doc.id] = { n: e.n + 1, last: Date.now(), outcome: name };
      save();
    }
    // a reload part-way (decision O36): the scene's end is applied (its flags and rewards that hadn't happened yet, its
    // outcome), it plays again next time, or it resumes at its last checkpoint
    function reloadRule() {
      const P = sv.playing; pendingReload = false; if (!P) return;
      const doc = docs.get(P.id); sv.playing = null;
      if (!doc) { save(); return; }
      const how = doc.rules.onReload ?? "skip";
      if (how === "replay") { log(`${doc.id}: reloaded mid-scene: it plays again next time`); save(); return; }
      if (how === "checkpoint" && P.checkpoint) { sv.resume[doc.id] = P.checkpoint; log(`${doc.id}: reloaded mid-scene: resumes at ${P.checkpoint}`); save(); return; }
      // skip: the world steps that change the save (flags, rewards, beats) not done yet, then the outcome
      sv.playing = P;
      const c = { id: doc.id, doc, rules: doc.rules, castMap: new Map(doc.cast.map((r) => [r.role, r.who])), replay: false, reload: true, ff: true, ended: false, pip: {}, watch: {}, indoor: {}, touched: new Set(), last: {}, lines: {}, acts: {}, bg: [], cleanup: [], after: [], path: [], count: 0, timeouts: 0, outcome: "end" };
      const SAFE = new Set(["flag", "reward", "beat", "branch", "loop", "together", "end", "call", "choice", "qte"]);
      const walkSafe = function* (steps) { for (const s of steps) { if (c.ended) return; if (!SAFE.has(s.do)) continue; if (s.do === "branch") { yield* walkSafe(test(s.if) ? s.then ?? [] : s.else ?? []); continue; } if (s.do === "choice") { yield* walkSafe(s.choices?.[s.default ?? 0]?.steps ?? []); continue; } if (s.do === "qte") { yield* walkSafe(s.arms?.[s.default ?? "success"] ?? []); continue; } if (s.do === "together" || s.do === "loop") { yield* walkSafe(s.steps ?? []); continue; } if (s.do === "call") { const d = docs.get(s.scene); if (d) yield* walkSafe(d.steps); continue; } yield* RUN[s.do](c, s); } };
      const g = walkSafe(doc.steps); for (let i = 0; i < 5000 && !g.next().done; i++) { /* */ }
      applyOutcome(doc, c.outcome);
      sv.playing = null; save();
      log(`${doc.id}: reloaded mid-scene: its end was applied`);
      SC.triggers?.event?.("sceneEnd", { scene: doc.id, outcome: c.outcome });
    }
    SC.reloadRule = reloadRule;

    SC.tick = (dt0) => {
      const t = wall(), dw = clamp(t - last, 0, 0.25); last = t;   // (the wall clock; a hitch over ¼ s let go)
      if (pendingReload) reloadRule();
      FX.tick(game, dw);
      SC.triggers?.tick?.(dw);
      const c = cur; if (!c) return;
      // bedtime and the morning win over everything (the stage taken from under us): skip to the end
      if (vil.stage?.name && vil.stage.name !== c.stage && ["bedtime", "morning"].includes(vil.stage.name)) { finish(c, "skip"); return; }
      if (c.inLegacy && game.cutscene?.playing) { /* (the bedroom short has the screen: we wait for it) */ }
      c.t += dw;
      // who's watching whom (face with keep)
      for (const [id, tgt] of Object.entries(c.watch)) { const a = id === "pip" ? { id: "pip", pip: true } : npc(id) ? { id, n: npc(id) } : null; if (!a) continue; if (a.pip && (Math.hypot(pc.vx, pc.vy) > 2 || game.special)) continue; if (a.n && MOVING.has(a.n.act)) continue; const d = dirTo(a, tgt); if (d) { if (a.pip) pc.dir = d; else { a.n.dir = d; a.n.look = d; if (c.indoor[id]) c.indoor[id].face = d; } } }
      if (c.frozen) return;
      const ms0 = wall();
      pump(c, dw);
      SC.ms = Math.max((SC.ms ?? 0) * 0.98, (wall() - ms0) * 1000);
      if (!c.main && !c.bg.length) finish(c, "end");
      else if (c.ended && !c.main) finish(c, "end");
    };
    SC.skip = () => { const c = cur; if (!c || c.rules.skip === "never") return false; log(`${c.id}: skipped`); finish(c, "skip"); return true; };
    SC.stop = () => { const c = cur; if (!c) return false; finish(c, "stop"); return true; };
    SC.freeze = (on = true) => { if (cur) { cur.frozen = Boolean(on); if (!on) cur.stepMode = false; } return Boolean(cur?.frozen); };
    SC.step = () => { if (!cur) return null; cur.stepMode = true; cur.frozen = false; return cur.cur; };
    SC.locked = () => Boolean(cur && !cur.control);
    SC.busy = null;
    Object.defineProperty(SC, "control", { get: () => Boolean(cur?.control) });
    SC.hush = () => Boolean(cur && cur.rules.world !== "keep" && !cur.inLegacy);
    SC.indoorTarget = (n) => { const T = cur?.indoor[n?.id]; return T ? { floor: T.floor, x: T.x, y: T.y, face: T.face ?? undefined, seat: T.seat ?? null, hide: Boolean(T.hide) } : null; };
    SC.steer = (it) => {
      const c = cur; if (!c) return;
      if (!c.control) { it.mx = 0; it.my = 0; it.attack = false; it.jump = false; it.interact = false; it.run = false; it.any = false; }
      const W = c.pip.walk;
      if (W) {
        const p = W.pts[W.i];
        if (p) { const dx = p.x - pc.x, dy = p.y - pc.y, d = Math.hypot(dx, dy); if (d < 2.5) W.i++; else { const k = W.sneak ? 0.55 : 1; it.mx = dx / d * k; it.my = dy / d * k; it.run = Boolean(W.run); it.any = true; } }
      }
      if (c.pip.push) { it.mx = c.pip.push.x; it.my = c.pip.push.y; it.any = true; }
      if (c.pip.jump) { it.jump = true; it.any = true; }
    };
    // keys while a scene plays (game.js gives them here first): T and M pass through; Esc skips (or closes the box it's
    // in, taking its default: closing a box never exits the game); Enter / Space / E answer a box or skip
    SC.onKey = (e) => {
      const c = cur; if (!c) return false;
      if (e.code === "KeyT" || e.code === "KeyM" || e.code === "Backquote") return false;
      if (c.inLegacy) return false;   // (C27: a hand-made scene playing as a step has its own keys: Esc skips the bedroom short, E reads on…)
      const down = e.type === "keydown" && !e.repeat;
      if (c.choice) { if (down) c.choice.key(e.code); e.preventDefault?.(); return true; }
      if (c.qte) { c.qte.key(e); e.preventDefault?.(); return true; }   // (a QTE prompt: its buttons by action name; Esc takes its default arm)
      if (c.input && (e.code === "KeyE" || e.code === "Enter" || e.code === "Space")) { if (down) c.input.got = true; e.preventDefault?.(); return true; }
      if (e.code === "Escape" || ((e.code === "Enter" || e.code === "Space") && !c.control)) { e.preventDefault?.(); if (down) SC.skip(); return true; }
      if (c.control) return false;
      e.preventDefault?.(); return true;
    };
    SC.state = () => { const c = cur; return c ? { id: c.id, step: c.cur, t: +c.t.toFixed(2), count: c.count, frozen: c.frozen, control: c.control, ff: c.ff, bg: c.bg.length, path: [...c.path], timeouts: c.timeouts, qte: c.qte ? { kind: c.qte.P.kind, phase: c.qte.phase, t: +c.qte.q.t.toFixed(2), done: c.qte.q.done, result: c.qte.q.result, device: c.qte.device } : null, indoor: { ...c.indoor }, cam: game.cam ? { mode: game.cam.mode, zoom: game.cam.zoom ?? 1 } : null, fx: game.sceneFx ? { box: +game.sceneFx.box.toFixed(2), fade: +game.sceneFx.fade.a.toFixed(2) } : null } : null; };
    SC.list = () => [...docs.values()].map((d) => ({ id: d.id, name: d.name, about: d.about ?? "", replay: Boolean(d.rules?.replay), test: Boolean(d.test), triggers: d.triggers.length, steps: d.steps.length, handmade: d.handmade?.scene ?? null, migrates: d.migrates ?? null }));
    SC.get = (id) => docs.get(id) ?? null;
    SC.add = (doc) => { const d = SS.normalise(doc); docs.set(d.id, d); tuneFrom(d); SC.triggers?.reindex?.(); return SS.validate(d); };
    // (C27: the hand-made scenes: their registry, their beats and their tuning as the game reads it)
    SC.legacy = () => SCENES().map((id) => ({ id, label: LEGACY[id].label, file: LEGACY[id].file ?? null, replay: LEGACY[id].replay ?? null, beats: (LEGACY[id].beats ?? []).map((b) => ({ id: b.id, label: b.label })), tune: { ...(TUNES[id] ?? {}) } }));
    SC.tuned = tuned;
    Object.defineProperty(SC, "legacyOn", { get: () => Boolean(cur?.inLegacy) });
    SC.yard = () => OUT();
    SC.validate = (id) => { const d = typeof id === "object" ? id : docs.get(id); return d ? SS.validate(d) : [{ level: "error", path: "", msg: "no such scene" }]; };
    // Esc → Cutscenes (replays.js): the hand-made ones first (C27: from their documents, handmade.replay, in order),
    // then the replayable data scenes (and, in dev mode, the test scenes)
    SC.replayList = () => [
      ...[...docs.values()].filter((d) => d.handmade?.replay?.id && !d.test).sort((a, b) => (a.handmade.replay.order ?? 99) - (b.handmade.replay.order ?? 99)).map((d) => ({ id: d.handmade.replay.id, name: d.handmade.replay.name ?? d.name, about: d.handmade.replay.about ?? d.about ?? "", handmade: true })),
      ...[...docs.values()].filter((d) => !d.handmade && d.rules?.replay && (!d.test || devOn())).map((d) => ({ id: d.id, name: d.name, about: d.about ?? "", scene: true })),
    ];
    SC.replayItem = (id) => SC.replayList().find((x) => x.id === id) ?? null;
    SC.kinds = () => Object.keys(RUN);
    SC.flags = sv.flags; SC.seen = sv.seen;
    SC.triggers = V.SceneTriggers?.install(game, SC, { test, docs }) ?? null;
    SC.moments = V.SceneMoments?.install?.(game, SC, { test, docs }) ?? null;   // (C27: the family's moments written as data, behind pip-dev-scenes)
    return SC;
  }
  V.ScenePlayer = { install, LEGACY, tuned };
})(typeof window !== "undefined" ? window : globalThis);
