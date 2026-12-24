// The behaviour runtime (creator PLAN §30.4–§30.5, phase C52.2–C52.4): ONE actor runtime for the cast and the creatures.
// Each agent has compiled rule cards (tools/creator/shared/formats/behave.mjs compiles a "pip-behaviour", its templates
// and its friendly lists) and reads what it perceives through C51 (shared/village-perceive.js: the same id). Style-blind:
// the same decisions in 2D and 3D. Deterministic: a seed in, the same choices out (the Test Arena replays them).
//   SCORING   on each think (at most 4 a second, staggered by a seeded phase) every rule whose WHEN and IF hold gets a
//             score: priority × how far its urgency has built × the temperament's weight for its verb (bravery lowers a
//             flight's, hunger raises food's, greed a theft's…) × how sure it is of the target × how near. The best takes
//             over when it beats the current behaviour's score × (1 + commitment); commitment 1 means only a rule with a
//             higher priority (or a player action) stops it. A rule that isn't interruptible yields only to a priority
//             15 higher.
//   STATES    idle, wander, graze, patrol, guard, follow, approach, sneak, rush, steal, flee, hide, attack, eat, use,
//             return, sleep, stunned, grabbed, scene — each moves the body a frame at a time (steering round the walls and
//             solid things perception knows, with feelers; it waits at a shut door when committed)
//   THROUGH WHAT EXISTS   the hooks: take / stash / eat / use (a lever through Village.Mech) / attack (Village.Combat for a
//             character; a cosy pounce that misses for a creature) / say / emote / anim / sound (a call allies hear) /
//             quickscene; the body adapter moves and animates (an NPC, a cast member, a creature body)
//   QUICKSCENES  a "pip-cutscene" with quick: true and roles ($self, $target, $pip) plays by itself, interruptible, with
//             no letterbox and Pip keeps his controls: emote, say / think / shout, act, wait, turn / face / lookAt, a short
//             walk / run / sneak, sound (the other steps are skipped, said in the log)
//   SAVES     what an agent holds, its hoard (a stolen thing is ALWAYS there to take back, O87; a story item is never
//             taken), its long memories and needs: save() → { v, agents } (localStorage "pip-village-agents" per area in
//             the game; the arena's own sandbox there)
//   BUDGETS   4 thinks a second per agent, at most 24 thinking per area (the rest keep moving on their last decision),
//             the whole step under 0.4 ms a frame with 24 agents
//
//   Village.Behave.create({ seed, perceive, tagsOf, hooks, hz, perArea }) → the runtime:
//       add(id, { rules, params, spots, profile, body, label }) · remove(id) · tick(dt) · snapshot() · agent(id) ·
//       hit(id, by) · give(id, thing) · grab(id, s) · stun(id, s) · react(id, effect) (C53: a player action's effect) ·
//       save() · load(data) · quick(id, doc) (a quickscene registered) · on("state" | "act" | "log" | "react", fn) · stats · log
//   PLAYER ACTIONS (C53, shared/village-reactions.js asks): react(id, { effect: interrupt | capture | calm | befriend |
//             distract | trade | shoo, or state: rush | idle (let go), seconds, line, emote, give }) holds it (grabbed or
//             calm: it doesn't think until it's let go), shoos it off from Pip, or hands it Pip's thing to carry home; what
//             it was doing waits (its rule's cooldown); let go with "rush", it hurries back to it (1.5× for a few seconds)
//   Village.Behave.match(expr, thing, tagsOf) · Village.Behave.cmp("<70", v) · Village.Behave.VERB_STATE
//   SPOTTED  (C55, the owner's answer to D-C54-2) "When it's spotted": what a sneaking card does when Pip sees it, chosen
//             per card (rule.spotted) or as the agent's default for its sneaky cards (params.spotted): keep (carries on),
//             freeze (holds still while watched), casual (an innocent stroll, looking away), flee (bolts from Pip), giveup
//             (goes back home), hide (its hiding place, or out of his sight), switch (another card, rule.spotted.rule);
//             { do, retry (s: freeze / casual resume that long after he looks away; the others put the card on that
//             cooldown), target: any | pip | other (only when it's after Pip, or after something else), within (px from
//             Pip) }. A sneak with no choice freezes (as it always has). A quickscene or the game's cutscene (hooks.scene)
//             always wins: no reaction while one plays. scores(id).spotted and snapshot say "spotted → acting casual".
//             (D-C55-3) wary (s): suspicion builds first. While Pip watches, its unease grows from 0 to 1 over wary s (a
//             glance: "?" uneasy; past 0.6: "!" suspicious; it sneaks at half speed meanwhile) and only at 1 does it react;
//             while he looks away it fades at half that rate. scores(id).uneasy, snapshot's sus and its why say so.
//             (D-SUS-2, the coordinator's call of 2026-10-10) SOUNDS build it too: noise({ x, y, db, what, area }, { levelAt })
//             is a noise Pip made (running, rummaging, a knock, a crash; crawling and sneaking make none). Each agent whose
//             reaction has a suspicion time and ears (spotted.ears: 0 no · 0.5 a little · 1 a lot; none: 0, so the pinned
//             goldens are as they were) and that hears it (the dB at its ears, levelAt(agent, pos, noise) when the game
//             gives one: Village.Hearing.heardBy, walls and all; else the open air's −6 dB a doubling past 32 px, against
//             its hearing from its profile) gains ears × (0.15 + (dB over its hearing) / 18), from 0.1 to 0.75 a noise.
//             Heard while it sneaks, at 100 % it reacts as if seen; otherwise the unease ("heard a noise → ?") settles
//             again. scores(id).uneasy.by and snapshot's susBy: "sight" | "sound".
//   (C54) scores(id) → { t, rows: [{ id, name, priority, score, why: ok | cooling | if | nothing, cond?, weight, sure,
//             near, built, target }], best, chosen, current, switched }: every rule's score at its last think, exactly the
//             numbers it chose by ("What would it do?" in the Test Arena shows them). Village.Behave.debug(game, on): the
//             game's debug overlay (dev console: behave on | off)
// The game loads it for its wildlife (shared/village-wildlife.js: the meadow's rabbits, Biscuit's chase); the plan: the creatures come into the game with
// C58's waves and C66.5's ambient life, and Biscuit's port waits for the owner (O79). The Test Arena's game loads it
// (the dev server puts it in ?arena=1 pages), and the Node tests do.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r2 = (v) => Math.round(v * 100) / 100;
  const YS = 1.3, dist = (ax, ay, bx, by) => Math.hypot(bx - ax, (by - ay) * YS);
  const nowMs = () => { const A = root.__ARENA; return A?.nativeNow ? A.nativeNow() : typeof performance !== "undefined" ? performance.now() : Date.now(); };
  function hash(seed, s) { let h = (seed >>> 0) ^ 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0 || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const DIR8 = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
  const dirOf = (dx, dy) => DIR8[((Math.round(Math.atan2(dy * YS, dx) / (Math.PI / 4)) % 8) + 8) % 8];
  // the verb → the state it drives
  const VERB_STATE = { flee: "flee", avoid: "flee", approach: "approach", steal: "steal", "pick-up": "steal", rush: "rush", attack: "attack", eat: "eat", use: "use", guard: "guard", follow: "follow", hide: "hide", call: "idle", emote: "idle", say: "idle", anim: "idle", quickscene: "scene", wander: "wander", graze: "graze", hoard: "return", sequence: "idle" };
  const STATE_WORDS = { casual: "acting casual", idle: "idle", wander: "wandering", graze: "grazing", patrol: "on patrol", guard: "guarding", follow: "following", approach: "going up to", sneak: "sneaking up on", rush: "rushing at", steal: "taking", flee: "fleeing from", hide: "hiding from", attack: "pouncing at", eat: "eating", use: "using", return: "taking it home", sleep: "asleep", stunned: "stunned", grabbed: "held", scene: "playing a quickscene", calm: "calm" };
  const HELD = new Set(["stunned", "grabbed", "calm"]);
  // (C55) "When it's spotted": the reactions, their words, the default a sneak has always had
  const SPOT_WORDS = { keep: "keeping going", freeze: "freezing", casual: "acting casual", flee: "bolting", giveup: "giving up", hide: "hiding", switch: "switching cards" };
  const SUS_BANG = 0.6;   // (D-C55-3: past this the "?" becomes a "!")
  const SPOT_DEF = { do: "freeze", retry: 0 }, SPOT_RETRY = { freeze: 1, casual: 2.5, flee: 6, giveup: 8, hide: 6, switch: 4, keep: 0 };   // (C53: a held one doesn't think until it's let go)
  const STATE_ALIAS = { fleeing: "flee", sneaking: "sneak", grazing: "graze", wandering: "wander", guarding: "guard", following: "follow", hiding: "hide", eating: "eat", stealing: "steal", rushing: "rush", attacking: "attack", using: "use", returning: "return", sleeping: "sleep" };
  // "<70", ">=20", "60" → a test
  function cmp(spec, v) {
    const m = /^\s*(<=|>=|<|>|=|!=)?\s*(-?\d+(?:\.\d+)?)\s*(%?)\s*$/.exec(String(spec)); if (!m || !Number.isFinite(v)) return false;
    const n = +m[2], op = m[1] ?? "=";
    return op === "<" ? v < n : op === ">" ? v > n : op === "<=" ? v <= n : op === ">=" ? v >= n : op === "!=" ? v !== n : v === n;
  }
  // a tag expression against a thing ({ key, id, tags }); "@char:pip" is that one thing
  const compiled = new Map();
  function match(expr, thing, tagsOf) {
    const e = String(expr ?? "").trim(); if (!e) return true;
    if (/^@[\w:.-]+$/.test(e)) { const k = e.slice(1); return thing.key === k || thing.id === k || "char:" + thing.id === k; }
    const T = V.Tags; if (!T?.compile) return (thing.tags ?? []).includes(e);
    let m = compiled.get(e); if (m === undefined) { try { m = T.compile(e.replace(/@char:pip/g, "role:player")); } catch { m = null; } compiled.set(e, m); }
    if (!m) return false;
    try { return Boolean(m({ tags: tagsOf(thing) })); } catch { return false; }
  }
  // the temperament's weight on a verb (0–100 sliders; hunger and energy are the agent's needs)
  function weightOf(a, verb) {
    const T = a.temper, N = a.needs;
    switch (verb) {
      case "flee": case "hide": return 1.5 - (T.bravery ?? 50) / 100;
      case "avoid": return 1.2 - (T.bravery ?? 50) / 200;
      case "eat": case "graze": return 0.5 + N.hunger / 100;
      case "steal": case "pick-up": return 0.5 + (T.greedy ?? 20) / 100;
      case "attack": case "rush": return 0.6 + (T.aggression ?? 20) / 150 + (verb === "rush" ? N.hunger / 300 : 0);
      case "guard": return 0.5 + (T.territoriality ?? 30) / 100;
      case "follow": return 0.5 + (T.loyalty ?? 50) / 200;
      case "approach": return 0.5 + (T.curiosity ?? 50) / 100;
      default: return 1;
    }
  }

  function create({ seed = 1, perceive = null, tagsOf = null, hooks = {}, hz = 4, perArea = 24 } = {}) {
    const B = { t: 0, agents: new Map(), ev: new Map(), log: [], quicks: new Map(), tagCache: new Map(), stats: { thinks: 0, ms: 0, maxMs: 0, frameMs: 0, thinking: 0, switches: 0 } };
    const H = hooks;
    const emit = (type, d) => { for (const fn of B.ev.get(type) ?? []) { try { fn(d); } catch (e) { console.warn("behave: " + type, e); } } };
    const say = (a, text) => { const n = { t: B.t, agent: a.id, label: a.label, text }; B.log.push(n); if (B.log.length > 200) B.log.shift(); emit("log", n); };
    // a thing's tags: its own and its key's (Village.Tags.of), cached a second
    const tagsOfThing = tagsOf ?? ((q) => {
      const k = (q.key ?? q.id) + "|" + (q.held ? 1 : 0), c = B.tagCache.get(k); if (c && B.t - c.t < 1) return c.v;
      let v = [...(q.tags ?? [])]; try { if (q.key && V.Tags?.of) v = v.concat([...V.Tags.of(q.key)]); } catch { /* */ }
      if (q.heldBy) v.push("held-by:" + q.heldBy); if (q.id === "pip") v.push("role:player");
      B.tagCache.set(k, { t: B.t, v }); return v;
    });
    const things = () => perceive?.sys?.things?.() ?? perceive?.things?.() ?? [];
    function add(id, spec = {}) {
      const P = spec.profile ?? {}, T = { ...(P.temperament ?? {}) };
      const a = { id: String(id), label: spec.label ?? String(id), rules: (spec.rules ?? []).map((r) => ({ ...r, lv: 0, cd: 0 })), params: spec.params ?? {}, spots: { ...(spec.spots ?? {}) }, body: spec.body,
        temper: T, needs: { hunger: spec.hunger ?? 50, energy: 80, hp: 100, mood: 50 }, rel: {}, holds: null, hoard: [], cur: null, act: null, state: "idle", stateT: 0, phase: (hash(seed, String(id)) % 1000) / 1000,
        next: 0, rnd: rng(hash(seed, "b:" + id)), hits: [], given: [], why: "", home: null, heading: null, gotoP: null, wanderT: 0, area: "yard", stuck: 0, lastFeel: 0, sceneQ: null };
      const p = a.body?.get?.(); if (p) { a.home = { x: p.x, y: p.y }; a.area = p.area ?? "yard"; }
      if (!a.spots.home && a.home) a.spots.home = { ...a.home };
      a.ears = earsOf(a); a.hearing = Number.isFinite(spec.hearing) ? spec.hearing : (() => { try { const h = V.Perceive?.sensesOf?.(P)?.hearing; return Number.isFinite(h) && h < 0 ? h : -22; } catch { return -22; } })();   // (D-SUS-2)
      a.next = B.t + a.phase / hz;
      B.agents.set(a.id, a); return a;
    }
    const remove = (id) => B.agents.delete(String(id));
    // (D-SUS-2) how much its sneaky cards notice Pip's noises: the most of its reactions that have a suspicion time
    function earsOf(a) { let e = 0; for (const sp of [a.params.spotted, ...a.rules.map((r) => r.spotted)]) if (sp && +sp.wary > 0 && +sp.ears > 0) e = Math.max(e, Math.min(1, +sp.ears)); return e; }
    // (D-SUS-2) a noise Pip made: who hears it, and how much uneasier it makes them → [{ id, at, bump }]
    function noise(n = {}, o = {}) {
      const out = []; if (!Number.isFinite(n.db)) return out;
      for (const a of B.agents.values()) {
        if (!(a.ears > 0) || HELD.has(a.state) || a.sceneQ) continue;
        const me = posOf(a); let at = null;
        if (o.levelAt) { try { at = o.levelAt(a, me, n); } catch { at = null; } }
        if (!Number.isFinite(at)) { if ((me.area ?? "yard") !== (n.area ?? "yard") || !Number.isFinite(n.x)) continue; const d = dist(me.x, me.y, n.x, n.y); at = V.Scales?.dbAt ? V.Scales.dbAt(n.db, d) : n.db - (d > 32 ? 6 * Math.log2(d / 32) : 0); }
        if (at < a.hearing) continue;
        const bump = r2(a.ears * clamp(0.15 + (at - a.hearing) / 18, 0.1, 0.75));
        a.susAdd = (a.susAdd ?? 0) + bump; a.heard = { what: n.what ?? "a noise", t: B.t, at: r2(at) };
        out.push({ id: a.id, at: r2(at), bump });
      }
      if (out.length) emit("heard", { what: n.what ?? "a noise", db: n.db, agents: out, t: B.t });
      return out;
    }
    const posOf = (a) => a.body?.get?.() ?? { x: 0, y: 0, area: "yard" };
    const spotAt = (a, name) => { const k = String(name ?? "home").replace(/^spot:/, ""); return a.spots[k] ?? H.spot?.(a, k) ?? a.spots.home ?? a.home; };

    // ---- what it perceives, as candidates for a rule
    function memoryOf(a) { const s = perceive?.sys?.agent?.(a.id); return s ? [...s.mem.values()] : []; }
    function liveThing(id) { return things().find((q) => q.id === id) ?? null; }
    function pip() { return H.pip?.() ?? liveThing("pip"); }
    function watchedByPip(a) {   // (Pip is facing it, near enough to see it: the sneaky ones' test)
      const p = pip(), me = posOf(a); if (!p || (p.area ?? "yard") !== (me.area ?? "yard")) return false;
      const d = dist(p.x, p.y, me.x, me.y); if (d > 130) return false;
      const face = { E: 0, SE: 45, S: 90, SW: 135, W: 180, NW: -135, N: -90, NE: -45 }[p.dir ?? p.face ?? "S"] ?? 90;
      const ang = Math.atan2((me.y - p.y) * YS, me.x - p.x) * 180 / Math.PI; let dd = Math.abs(ang - face) % 360; if (dd > 180) dd = 360 - dd;
      return dd <= 70;
    }
    function targetsFor(a, r) {
      const w = r.when, me = posOf(a), out = [];
      const within = (x, y) => w.within == null || dist(me.x, me.y, x, y) <= w.within * (r.from?.includes?.(":fears") || r.from?.includes?.(":predators") ? 1.5 - (a.temper.bravery ?? 50) / 100 : 1);
      if (w.event === "perceives" || w.event === "sees-pip-holding") {
        for (const m of memoryOf(a)) {
          if (m.sure < 0.25) continue;
          if (w.event === "sees-pip-holding") { if (m.kind !== "hold" || !String(m.key).startsWith("holding:pip")) continue; }
          else if (!String(m.key).startsWith("thing:")) continue;
          const id = String(m.key).slice(6), q = liveThing(id) ?? { id, key: null, tags: m.tags, x: m.x, y: m.y, what: m.what };
          if (q.id === a.id || q.id === a.self) continue;
          const at = q.x != null && m.by === "sight" ? q : m;
          if (!within(at.x, at.y)) continue;
          if (!match(w.target, w.event === "sees-pip-holding" ? { tags: m.tags } : q, tagsOfThing)) continue;
          const pt = perceive?.sys?.t ?? B.t; out.push({ id: q.id, what: q.what ?? m.what, x: at.x, y: at.y, sure: m.sure, fresh: pt - (m.first ?? pt) < 3, by: m.by, thing: q });
        }
      } else if (w.event === "hears") {
        for (const m of memoryOf(a)) {
          if (!String(m.key).startsWith("event:") || m.by !== "hearing" || m.sure < 0.25 || (perceive?.sys?.t ?? 0) - m.t > 1.5) continue;
          if (!within(m.x, m.y)) continue;
          if (w.target && !(m.tags ?? []).some((t) => String(w.target).split(/\s+OR\s+/i).includes(t)) && !match(w.target, { tags: m.tags }, tagsOfThing)) continue;
          out.push({ id: m.key, what: m.what, x: m.x, y: m.y, sure: m.sure, fresh: true, by: "hearing", sound: true });
        }
      } else if (w.event === "near" || w.event === "touched") {
        const r0 = w.event === "touched" ? 12 : w.within ?? 40;
        for (const q of things()) if (q.id !== a.id && q.id !== a.self && (q.area ?? "yard") === (me.area ?? "yard") && dist(me.x, me.y, q.x, q.y) <= r0 && match(w.target, q, tagsOfThing)) out.push({ id: q.id, what: q.what ?? q.id, x: q.x, y: q.y, sure: 1, fresh: false, by: "touch", thing: q });
      } else if (w.event === "attacked-by") {
        for (const h of a.hits) if (B.t - h.t < 2) { const q = liveThing(h.by) ?? { id: h.by, x: h.x, y: h.y, tags: [] }; if (match(w.target, q, tagsOfThing)) out.push({ id: q.id, what: q.what ?? h.by, x: q.x ?? h.x, y: q.y ?? h.y, sure: 1, by: "touch", thing: q }); }
      } else if (w.event === "is-given") {
        for (const g of a.given) if (B.t - g.t < 1 && match(w.target, g.thing, tagsOfThing)) out.push({ id: g.thing.id, what: g.thing.what, x: me.x, y: me.y, sure: 1, by: "touch", thing: g.thing });
      } else if (w.event === "time") { if (!w.target || H.time?.() === w.target) out.push({ id: null, what: w.target, x: me.x, y: me.y, sure: 1 }); }
      else if (w.event === "flag") { if (H.flag?.(w.target)) out.push({ id: null, what: w.target, x: me.x, y: me.y, sure: 1 }); }
      else if (w.event === "enters-area") { if (a.area === w.target && a.areaT != null && B.t - a.areaT < 1) out.push({ id: null, what: w.target, x: me.x, y: me.y, sure: 1 }); }
      return out;
    }
    function condOk(a, r, c, tg) {
      const [k, v] = Object.entries(c)[0] ?? [];
      switch (k) {
        case "not": return String(v) === "watched-by:pip" ? !watchedByPip(a) : !(tg?.thing && match(v, tg.thing, tagsOfThing));
        case "watched": return Boolean(v) === watchedByPip(a);
        case "fresh": return Boolean(v) === Boolean(tg?.fresh);
        case "state": { const w0 = String(v).replace(/^!/, ""), want = STATE_ALIAS[w0] ?? w0, is = a.state === want; return String(v).startsWith("!") ? !is : is; }
        case "hunger": case "energy": case "mood": return cmp(v, a.needs[k]);
        case "hp": return cmp(String(v).replace("%", ""), a.needs.hp);
        case "distance": { if (!tg) return false; const me = posOf(a); return cmp(v, dist(me.x, me.y, tg.x, tg.y)); }
        case "relationship": return cmp(v, a.rel[tg?.id] ?? 50);
        case "time": return H.time?.() === v;
        case "weather": return H.weather?.() === v;
        case "has": return v === "nothing" ? !a.holds : Boolean(a.holds && match(v, a.holds, tagsOfThing));
        case "flag": return String(v).startsWith("!") ? !H.flag?.(String(v).slice(1)) : Boolean(H.flag?.(v));
        default: return true;
      }
    }

    // ---- thinking: the scores, and a switch when the best beats the current
    // (C55) the reaction a card has when Pip spots it (its own, else the agent's default for a sneak), and whether it holds here
    function spotOf(a, act) {
      const own = act?.r?.spotted; if (own?.do) return own;
      if (act?.style === "sneak" || a.state === "sneak") return a.params.spotted?.do ? a.params.spotted : SPOT_DEF;
      return null;
    }
    const isPipTarget = (act) => { const t = act?.target; return Boolean(t && (t.id === "pip" || t.thing?.key === "char:pip" || /@char:pip\b/.test(String(act.r?.when?.target ?? "")))); };
    function spotHolds(a, sp, act) {
      if (sp.target === "pip" && !isPipTarget(act)) return false;
      if (sp.target === "other" && isPipTarget(act)) return false;
      if (sp.within) { const p = pip(), me = posOf(a); if (!p || dist(p.x, p.y, me.x, me.y) > sp.within) return false; }
      return !H.scene?.(a);   // (the scene's script always wins)
    }
    const spotRule = (r, sp, name) => ({ ...r, id: r.id + ":spotted", name, priority: r.priority, commit: 1, cooldown: 0, interruptible: true, spotted: null, words: `spotted: ${name}` });
    function spotted(a, sp, me) {
      const act = a.act, r = act.r, retry = sp.retry ?? SPOT_RETRY[sp.do] ?? 2, p = pip();
      emit("spotted", { agent: a.id, label: a.label, rule: r?.id ?? null, do: sp.do, t: B.t });
      if (sp.do === "freeze" || sp.do === "casual") { a.spotted = { do: sp.do, rule: r?.id ?? null, retry, since: B.t, clearT: null, state0: a.state }; if (sp.do === "casual") { say(a, `${a.label}: spotted, acts casual`); setState(a, "casual"); a.gotoP = null; } return; }
      const pt = p ? { id: "pip", what: "Pip", x: p.x, y: p.y, thing: p } : null;
      if (sp.do === "switch") { const r2 = a.rules.find((q) => q.id === sp.rule || q.id.endsWith(":" + sp.rule)); if (!r2 || r2 === r) return; if (r) r.cd = B.t + retry; const tg = targetsFor(a, r2)[0] ?? act.target ?? pt; start(a, { r: r2, tg, score: Math.max(a.cur?.score ?? 0, 1) }); a.spotted = { do: "switch", rule: r?.id ?? null, to: r2.id, since: B.t }; return; }
      const name = sp.do === "flee" ? "bolts from Pip" : sp.do === "giveup" ? "gives up and goes back" : "hides";
      done(a, false); if (r) r.cd = B.t + retry;
      const fake = spotRule(r ?? { id: "card", priority: 50 }, sp, name);
      const hideAt = a.spots.hide ? spotAt(a, "hide") : null;
      if (sp.do === "flee" && pt) { a.cur = { r: fake, score: 1e3, since: B.t }; begin(a, { do: "flee", from: "@char:pip" }, pt, fake); }
      else if (sp.do === "giveup") { const h = spotAt(a, "home"); a.cur = { r: fake, score: 1e3, since: B.t }; begin(a, { do: "approach", to: "spot:home" }, { id: "spot", what: "its home", x: h.x, y: h.y }, fake); }
      else if (sp.do === "hide") { a.cur = { r: fake, score: 1e3, since: B.t }; if (hideAt) begin(a, { do: "approach", to: "spot:hide" }, { id: "spot", what: "its hiding place", x: hideAt.x, y: hideAt.y }, fake); else if (pt) begin(a, { do: "hide", from: "@char:pip" }, pt, fake); }
      a.spotted = { do: sp.do, rule: r?.id ?? null, since: B.t };
    }
    // (D-C55-3) suspicion: while Pip watches a sneak whose reaction has `wary` (s), its unease builds (0 → 1 over wary s)
    // and only at 1 does it react; a glance makes it uneasy ("?"), more makes it suspicious ("!"); while he looks away the
    // unease fades at half that rate. a.sus (0–1) is in snapshot() and scores() for "What would it do?"
    function suspicion(a, watched, wary, dt) {
      const add = a.susAdd ?? 0; a.susAdd = 0;   // (D-SUS-2: the noises it heard since the last frame)
      const s0 = a.sus ?? 0, s1 = watched ? Math.min(1, s0 + add + dt / wary) : add > 0 ? Math.min(1, s0 + add) : Math.max(0, s0 - dt / (wary * 2));
      a.sus = s1; if (watched) { a.susT = B.t; a.susBy = "sight"; } else if (add > 0) a.susBy = "sound";
      bumped(a, s0, s1, watched ? "Pip glanced its way" : "heard a noise", watched ? "he's still looking" : "another noise");
      return s1 >= 1;
    }
    function bumped(a, s0, s1, why, why2) {
      if (s0 <= 0 && s1 > 0) { H.emote?.(a, "?"); say(a, `${a.label}: uneasy (${why})`); emit("uneasy", { agent: a.id, label: a.label, level: "uneasy", by: a.susBy ?? "sight", t: B.t }); }
      else if (s0 < SUS_BANG && s1 >= SUS_BANG) { H.emote?.(a, "!"); say(a, `${a.label}: suspicious (${why2})`); emit("uneasy", { agent: a.id, label: a.label, level: "suspicious", by: a.susBy ?? "sight", t: B.t }); }
    }
    // (not sneaking any more: it settles in a couple of seconds; a noise heard meanwhile still makes it uneasy, never to 100 %)
    function cool(a, dt) {
      const add = a.susAdd ?? 0; if (add > 0) { a.susAdd = 0; const s0 = a.sus ?? 0; a.sus = Math.min(0.95, s0 + add); a.susBy = "sound"; bumped(a, s0, a.sus, "heard a noise", "another noise"); return; }
      if (a.sus > 0) a.sus = Math.max(0, a.sus - dt / 2);
    }
    const susWords = (a) => (a.sus > 0 ? (a.susBy === "sound" ? "heard a noise → " : "") + (a.sus >= SUS_BANG ? "suspicious !" : "uneasy ?") + ` (${Math.round(a.sus * 100)} % of the way to reacting)` : null);
    // a frozen or casual one: still while he watches; back to its card retry s after he looks away
    function spottedStep(a, dt, me) {
      const S0 = a.spotted, act = a.act;
      if (!act || act.done || (S0.rule && act.r?.id !== S0.rule)) { if (a.state === "casual") setState(a, S0.state0 ?? "idle"); a.spotted = null; return false; }
      if (watchedByPip(a)) S0.clearT = null; else S0.clearT ??= B.t;
      if (S0.clearT != null && B.t - S0.clearT >= S0.retry) { if (a.state === "casual") setState(a, S0.state0 ?? "sneak"); a.spotted = null; return false; }
      const p = pip();
      if (S0.do === "freeze") { a.body?.act?.("freeze", 0); return true; }
      // casual: a slow, innocent stroll, looking anywhere but at Pip
      // (a step or two sideways, never towards what it was after, then a look about: it's only out for a stroll)
      if (!a.gotoP || B.t > a.wanderT) { const away = p ? Math.atan2(me.y - p.y, me.x - p.x) : a.rnd() * 6.28, an = away + (a.rnd() < 0.5 ? 1 : -1) * (1.2 + a.rnd() * 0.5); a.gotoP = { x: me.x + Math.cos(an) * 8, y: me.y + Math.sin(an) * 6 }; a.wanderT = B.t + 1.4 + a.rnd() * 1.2; }
      const dx = a.gotoP.x - me.x, dy = a.gotoP.y - me.y, d = Math.hypot(dx, dy), sp = (a.body?.speed ?? { walk: 22 }).walk * 0.3;
      if (d > 2) { a.body?.place?.(me.x + (dx / d) * sp * dt, me.y + (dy / d) * sp * dt / YS, dirOf(dx, dy)); a.body?.act?.("walk", sp); }
      else { if (p) a.body?.face?.(dirOf(me.x - p.x, me.y - p.y)); a.body?.act?.("stand", 0); }
      return true;
    }
    function think(a, dt) {
      const me = posOf(a); let best = null;
      const rows = [];   // (C54: every rule's score this think, and why a zero is a zero: "What would it do?" and `behave on` read it)
      for (const r of a.rules) {
        if (r.cd > B.t) { r.lv = 0; rows.push({ id: r.id, name: r.name, priority: r.priority, score: 0, why: "cooling", until: r2(r.cd - B.t) }); continue; }
        const verb = r.then?.do === "sequence" ? r.then.steps?.at(-1)?.do ?? "idle" : r.then?.do ?? "idle";   // (a sequence weighs as what it ends in)
        let top = null, seen = 0, failed = null;
        for (const tg of targetsFor(a, r)) {
          seen++;
          const bad = (r.if ?? []).find((c) => !condOk(a, r, c, tg)); if (bad) { failed ??= bad; continue; }
          const d = tg.x != null ? dist(me.x, me.y, tg.x, tg.y) : 0, near = clamp(1.25 - d / 400, 0.4, 1.25);
          const s = r.priority * weightOf(a, verb) * (0.5 + 0.5 * tg.sure) * near;
          if (!top || s > top.s) top = { s, tg, w: weightOf(a, verb), sure: tg.sure, near };
        }
        if (!top) { r.lv = Math.max(0, r.lv - dt); rows.push({ id: r.id, name: r.name, priority: r.priority, score: 0, why: seen ? "if" : "nothing", cond: failed, seen }); continue; }
        r.lv = r.lv ? Math.min(1, r.lv + (r.urgency ?? 0.5) * dt * 2) : 0.25 + 0.75 * (r.urgency ?? 0.5);
        const score = top.s * r.lv;
        rows.push({ id: r.id, name: r.name, priority: r.priority, score, why: "ok", weight: r2(top.w), sure: r2(top.sure), near: r2(top.near), built: r2(r.lv), target: top.tg.what ?? null });
        if (!best || score > best.score || (score === best.score && r.id < best.r.id)) best = { r, tg: top.tg, score };
      }
      const cur = a.cur;
      if (cur) { const again = best && best.r === cur.r ? best.score : a.spotted && (a.spotted.do === "freeze" || a.spotted.do === "casual") ? cur.score : cur.score * 0.92; cur.score = again; }   // (C55: a spotted one's card waits, its score kept)
      let take = false;
      if (best && (!cur || best.r !== cur.r)) {
        if (!cur || a.act?.done) take = true;
        else if (cur.r.commit >= 1) take = best.r.priority > cur.r.priority;
        else if (cur.r.interruptible === false) take = best.r.priority > cur.r.priority + 15;
        else take = best.score > cur.score * (1 + (cur.r.commit ?? 0));
      } else if (best && cur && best.r === cur.r && a.act?.done && cur.r.cd <= B.t) take = false;
      if (take) start(a, best);
      a.scores = { t: B.t, rows, best: best?.r.id ?? null, chosen: a.cur?.r.id ?? null, current: a.cur ? a.cur.score : 0, switched: take, state: a.state, spotted: a.spotted ? { do: a.spotted.do, words: "spotted → " + SPOT_WORDS[a.spotted.do], rule: a.spotted.rule } : null, uneasy: a.sus > 0 ? { level: a.sus >= SUS_BANG ? "suspicious" : "uneasy", sus: r2(a.sus), by: a.susBy ?? "sight", words: susWords(a) } : null };
      a.why = a.cur ? `${STATE_WORDS[a.state] ?? a.state}${a.act?.target?.what && !["idle", "wander", "graze", "scene"].includes(a.state) ? " " + a.act.target.what : a.state === "scene" && a.act?.target?.what ? " (about " + a.act.target.what + ")" : ""}: “${a.cur.r.name || a.cur.r.id}” (score ${Math.round(a.cur.score)})` : (a.state === "graze" ? "grazing" : a.state === "wander" ? "wandering" : "idle") + " (no rule wants anything)";
      // steering: a fresh heading round what's in the way (four feelers at most)
      steerThink(a, me);
      B.stats.thinks++;
    }
    function start(a, best) {
      const r = best.r, prev = a.cur;
      if (prev && prev.r !== r && prev.r.cooldown && !a.act?.done) prev.r.cd = B.t + prev.r.cooldown * 0.5;
      if (a.spotted) { if (a.state === "casual") setState(a, "idle"); a.spotted = null; }   // (C55: another card took over)
      a.cur = { r, score: best.score, since: B.t };
      begin(a, r.then, best.tg, r);
      B.stats.switches++;
      emit("state", { agent: a.id, label: a.label, rule: r.id, name: r.name, words: r.words, state: a.state, target: best.tg?.what ?? null, t: B.t });
    }
    function begin(a, then, tg, r) {
      const verb = then?.do ?? "idle";
      if (verb !== "quickscene") a.sceneQ = null;   // (a quickscene is interruptible: a new behaviour ends it)
      a.act = { verb, then, target: tg ? { id: tg.id, what: tg.what, x: tg.x, y: tg.y, thing: tg.thing ?? null, sound: tg.sound } : null, t: 0, style: then.style ?? (verb === "rush" ? "rush" : null), done: false, phase: 0, r };
      setState(a, verb === "steal" && then.style === "sneak" ? "sneak" : VERB_STATE[verb] ?? "idle");
      const me = posOf(a);
      if (verb === "emote") { H.emote?.(a, then.emote ?? "heart"); finishSoon(a, 0.8); }
      else if (verb === "say") { H.say?.(a, then.text ?? "…", then.mood); finishSoon(a, 1.4); }
      else if (verb === "anim") { H.anim?.(a, then.act ?? "stand", 0.9); finishSoon(a, 0.9); }
      else if (verb === "call") { H.sound?.(a, { x: me.x, y: me.y, db: -16, what: `${a.label} calling`, tags: ["call", ...(a.params.tags ?? [])] }); finishSoon(a, 0.6); }
      else if (verb === "quickscene") { const doc = B.quicks.get(then.id) ?? H.quickDoc?.(then.id); if (doc) { a.sceneQ = { doc, i: 0, t: 0, wait: 0, roles: { self: a, target: tg, pip: pip() } }; } else { say(a, `no quickscene ${then.id}`); finishSoon(a, 0.2); } }
      else if (verb === "sequence") { a.act.steps = (then.steps ?? []).slice(); next(a); }
      else if (verb === "hoard") { a.act.target = { id: "spot", what: "its hoard", ...spotAt(a, then.at) }; }
      say(a, `${a.label}: ${r?.words ?? verb}`);
    }
    function finishSoon(a, s) { a.act.until = B.t + s; }
    function next(a) {   // (a sequence's next step, or an after)
      const st = a.act?.steps?.shift(); if (!st) { done(a); return; }
      const keep = a.act; begin(a, st, keep.target, keep.r); a.act.steps = keep.steps;
    }
    function done(a, ok = true) {
      const act = a.act; if (!act) return;
      if (ok && act.then?.after) { const tg = act.verb === "steal" ? { id: "spot", what: "its hoard" } : act.target; begin(a, act.then.after, tg, act.r); if (act.steps) a.act.steps = act.steps; return; }
      if (act.steps?.length) { next(a); return; }
      act.done = true; if (a.cur) { a.cur.r.cd = B.t + (a.cur.r.cooldown ?? 0); a.cur.r.lv = 0; } a.cur = null;
      setState(a, a.params.idle === "graze" ? "graze" : a.params.idle === "wander" ? "wander" : "idle"); a.act = null; a.gotoP = null;
    }
    function setState(a, s) { if (a.state !== s) { a.state = s; a.stateT = 0; emit("act", { agent: a.id, state: s, t: B.t }); } }

    // ---- moving: a heading towards (or away from) a point, round what's in the way
    function goal(a, me) {
      const act = a.act, tg = act?.target; if (!tg) return null;
      if (tg.thing && tg.id && tg.id !== "spot") { const q = liveThing(tg.id); if (q) { tg.x = q.x; tg.y = q.y; tg.thing = q; } else if (act.verb !== "flee" && act.verb !== "avoid" && act.verb !== "hide") tg.gone = true; }
      return tg;
    }
    function steerThink(a, me) {
      const tg = goal(a, me), s = a.state;
      let want = null;
      if (s === "flee" || s === "hide") { if (tg) { const dx = me.x - tg.x, dy = me.y - tg.y, d = Math.hypot(dx, dy) || 1; want = { x: dx / d, y: dy / d }; } }
      else if (["approach", "sneak", "rush", "steal", "attack", "eat", "use", "follow", "return", "guard"].includes(s) && tg) {
        const gx = s === "guard" ? (tg.x + (a.spots.home?.x ?? me.x)) / 2 : tg.x, gy = s === "guard" ? (tg.y + (a.spots.home?.y ?? me.y)) / 2 : tg.y;
        const dx = gx - me.x, dy = gy - me.y, d = Math.hypot(dx, dy) || 1; want = s === "follow" && dist(me.x, me.y, gx, gy) <= 30 ? null : { x: dx / d, y: dy / d };
      } else if (s === "wander" || s === "graze" || s === "idle") {
        if (!a.gotoP || B.t > a.wanderT) { const h = a.spots.home ?? me, R = s === "graze" ? 30 : 60; a.gotoP = { x: h.x + (a.rnd() * 2 - 1) * R, y: h.y + (a.rnd() * 2 - 1) * R * 0.7 }; a.wanderT = B.t + 3 + a.rnd() * 4; }
        const dx = a.gotoP.x - me.x, dy = a.gotoP.y - me.y, d = Math.hypot(dx, dy); want = d > 3 ? { x: dx / d, y: dy / d } : null;
      }
      // standing about, it looks round now and then (perception's cone follows its face, so what's behind it gets seen)
      if (!want && ["idle", "wander", "graze", "follow"].includes(s) && B.t > (a.lookT ?? 0)) { if (a.lookT) a.body?.face?.(DIR8[Math.floor(a.rnd() * 8)]); a.lookT = B.t + 1.2 + a.rnd() * 1.8; }
      a.heading = want ? feel(a, me, want) : null;
    }
    const ROT = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3];
    function feel(a, me, w) {
      const blocked = H.blocked; if (!blocked) return w;
      const L = 22, base = Math.atan2(w.y, w.x);
      for (const k of ROT) { const an = base + k, x = Math.cos(an), y = Math.sin(an); if (!blocked(me.area ?? a.area, me.x, me.y, me.x + x * L, me.y + y * L / YS)) { if (k !== 0) a.stuck++; return { x, y }; } }
      a.stuck++; return null;
    }
    // ---- one frame of an agent's life
    function live(a, dt) {
      const me = posOf(a); a.stateT += dt;
      if (me.area && me.area !== a.area) { a.area = me.area; a.areaT = B.t; }
      a.needs.hunger = clamp(a.needs.hunger + dt / 6, 0, 100);
      if (HELD.has(a.state)) { if (B.t > (a.holdUntil ?? 0)) { setState(a, "idle"); if (a.release) { const q = a.release; a.release = null; react(a.id, { effect: q.do, seconds: q.seconds }); return; } } a.body?.act?.(a.state === "grabbed" ? "held" : "stand"); return; }   // (CW1: set down, then off it goes)
      if (a.sceneQ) { quickStep(a, dt); return; }
      const sp0 = a.body?.speed ?? { walk: 22, run: 44 }, sp = a.hurry > B.t ? { walk: sp0.walk * 1.5, run: sp0.run * 1.5 } : sp0;   // (C53: let go in a hurry)
      const act = a.act, tg = act?.target;
      if (act?.until != null && B.t >= act.until) { done(a); return; }
      // (C55) spotted: a card with a reaction, Pip watching, the reaction's conditions holding
      if (a.spotted && (a.spotted.do === "freeze" || a.spotted.do === "casual")) { if (spottedStep(a, dt, me)) return; }
      else if (act && !act.done && act.r && !String(act.r.id).endsWith(":spotted") && !["flee", "hide", "scene", "idle", "graze", "wander"].includes(a.state)) {
        let sp = spotOf(a, act);
        if (sp && act.r.spotted === sp && !spotHolds(a, sp, act) && act.style === "sneak") sp = a.params.spotted?.do ? a.params.spotted : SPOT_DEF;   // (its own doesn't hold here: a sneak's default)
        const seen = sp && sp.do !== "keep" && spotHolds(a, sp, act) ? (+sp.wary > 0 ? suspicion(a, watchedByPip(a), +sp.wary, dt) : watchedByPip(a)) : (cool(a, dt), false);
        if (seen) { a.sus = 0; a.susT = null; spotted(a, sp, me); if (a.spotted && (a.spotted.do === "freeze" || a.spotted.do === "casual") && spottedStep(a, dt, me)) return; if (a.act !== act) return; }
      } else cool(a, dt);
      if (a.spotted && !["freeze", "casual"].includes(a.spotted.do) && !a.cur) a.spotted = null;
      const s = a.state;
      const d = tg && tg.x != null ? dist(me.x, me.y, tg.x, tg.y) : Infinity;
      if (tg?.gone && ["approach", "sneak", "rush", "steal", "eat", "use", "attack"].includes(s)) { say(a, `${a.label}: it's gone`); done(a, false); return; }
      let speed = 0, anim = "stand";
      switch (s) {
        case "flee": { const safe = act.verb === "avoid" ? (act.r?.when?.within ?? 60) + 40 : Math.max(160, (act.r?.when?.within ?? 120) * 1.4); if (d > safe && act.t > 0.6) { done(a); return; } speed = act.verb === "avoid" ? sp.walk : sp.run; anim = act.verb === "avoid" ? "walk" : "run"; break; }
        case "hide": { if (d > 220) { done(a); return; } speed = sp.run; anim = "run"; break; }
        case "approach": case "rush": case "follow": {
          const near = s === "follow" ? 30 : 14;
          if (d <= near) { if (s === "follow") { speed = 0; anim = "stand"; if (act.t > 6) { done(a); return; } break; } done(a); return; }
          speed = s === "rush" ? sp.run : s === "follow" && d > 70 ? sp.run : sp.walk; anim = speed === sp.run ? "run" : "walk"; break; }
        case "sneak": case "steal": {
          if (d <= 10) { const q = tg.thing ?? liveThing(tg.id); if (q && !/story|quest/.test((q.tags ?? []).join(" ")) && H.take?.(a, q) !== false) { a.holds = { id: q.id, key: q.key, what: q.what ?? q.id, kind: q.kind ?? null, tags: q.tags ?? [] }; say(a, `${a.label} took ${a.holds.what}`); done(a); } else done(a, false); return; }
          const frozen = false;   // (C55: a sneak's freeze is now its "When it's spotted" reaction, above)
          speed = frozen ? 0 : act.style === "sneak" ? sp.walk * 0.55 * (a.sus > 0 ? 0.5 : 1) : act.style === "rush" ? sp.run : sp.walk; anim = frozen ? "freeze" : act.style === "sneak" ? "sneak" : speed === sp.run ? "run" : "walk"; break; }
        case "return": {
          const at = spotAt(a, act.then?.at); act.target = { id: "spot", what: "its hoard", x: at.x, y: at.y }; const dd = dist(me.x, me.y, at.x, at.y);
          if (dd <= 8) { if (a.holds) { const put = { ...a.holds, x: at.x, y: at.y, t: r2(B.t) }; H.stash?.(a, put, at); a.hoard.push(put); say(a, `${a.label} hid ${a.holds.what} in its hoard (Pip can take it back)`); a.holds = null; } done(a); return; }
          speed = sp.run * 0.8; anim = "run"; break; }
        case "attack": {
          if (d > 16) { speed = sp.run; anim = "run"; break; }
          if (!act.hitT) { act.hitT = B.t; H.attack?.(a, tg.thing ?? tg, act.style); if (tg.id && B.agents.has(tg.id)) hit(tg.id, a.id); }
          if (B.t - act.hitT > 0.7) { done(a); return; } anim = "pounce"; break; }
        case "eat": {
          if (d > 10) { speed = sp.walk; anim = "walk"; break; }
          act.eatT = (act.eatT ?? 0) + dt; anim = "eat"; if (act.eatT > 1.5) { const q = tg.thing ?? liveThing(tg.id); if (q) H.eat?.(a, q); a.needs.hunger = Math.max(0, a.needs.hunger - 50); say(a, `${a.label} ate ${tg.what}`); done(a); return; } break; }
        case "use": {
          if (d > 12) { speed = act.r?.commit >= 1 ? sp.run : sp.walk; anim = speed === sp.run ? "run" : "walk"; if (!a.heading && act.r?.commit >= 1) anim = "wait"; break; }
          const q = tg.thing ?? liveThing(tg.id); if (q) H.use?.(a, q); say(a, `${a.label} used ${tg.what}`); done(a); return; }
        case "guard": {
          if (!tg || act.t > 1 && !targetsFor(a, act.r).some((x) => x.id === tg.id)) { if ((act.lostT = (act.lostT ?? 0) + dt) > 2) { done(a); return; } } else act.lostT = 0;
          if (d < 46) { speed = 0; anim = "bark"; if (!act.barkT || B.t - act.barkT > 2) { act.barkT = B.t; H.say?.(a, a.params.bark ?? "Woof!", "angry"); H.sound?.(a, { x: me.x, y: me.y, db: -14, what: `${a.label} barking`, tags: ["bark", "sound"] }); } }
          else { speed = sp.walk; anim = "walk"; } break; }
        case "wander": case "graze": case "idle": {
          speed = a.heading ? sp.walk * (s === "graze" ? 0.4 : 0.6) : 0; anim = speed ? "walk" : s === "graze" ? "graze" : "stand";
          if (s === "graze" && a.stateT % 6 > 4) { speed = 0; anim = "graze"; } break; }
        default: break;
      }
      if (act) act.t += dt;
      const hd = a.heading;
      if (speed > 0 && hd) { const nx = me.x + hd.x * speed * dt, ny = me.y + hd.y * speed * dt / YS * 1.04; a.body?.place?.(nx, ny, dirOf(hd.x, hd.y)); }
      else if (tg && tg.x != null && ["guard", "steal", "sneak", "use", "eat", "attack"].includes(s)) a.body?.face?.(dirOf(tg.x - me.x, tg.y - me.y));
      a.body?.act?.(anim, speed);
    }
    // ---- quickscenes: the steps an agent can play by itself
    function quickStep(a, dt) {
      const Q = a.sceneQ; Q.t += dt;
      if (Q.wait > 0) { Q.wait -= dt; return; }
      const st = Q.doc.steps?.[Q.i++]; if (!st) { a.sceneQ = null; done(a); return; }
      const who = (w) => (w === "self" || w === "$self" ? a : w === "target" || w === "$target" ? Q.roles.target : w === "pip" || w === "$pip" ? Q.roles.pip : a);
      const k = st.do;
      if (k === "emote") { H.emote?.(who(st.who), st.emote ?? "heart"); Q.wait = 0.6; }
      else if (k === "say" || k === "think" || k === "shout") { H.say?.(who(st.who), st.text ?? "…", st.mood); Q.wait = clamp(0.9 + String(st.text ?? "").length * 0.05, 1, 2.6); }
      else if (k === "act" || k === "expression") { H.anim?.(who(st.who), st.act ?? st.expression ?? "stand", 0.9); Q.wait = 0.9; }
      else if (k === "wait") Q.wait = clamp(+st.seconds || +st.dur || 0.5, 0, 5);
      else if (k === "turn" || k === "face" || k === "lookAt") { const t = who(st.to ?? st.target ?? "pip"), me = posOf(a); if (t?.x != null) a.body?.face?.(dirOf(t.x - me.x, t.y - me.y)); Q.wait = 0.2; }
      else if (k === "sound") { const me = posOf(a); H.sound?.(a, { x: me.x, y: me.y, db: -20, what: st.sound ?? "a sound", tags: ["sound"] }); Q.wait = 0.3; }
      else if (k === "walk" || k === "run" || k === "sneak") { Q.wait = 0.4; }
      else say(a, `${a.label}: the quickscene step ${k} isn't one an agent plays by itself (skipped)`);
    }
    // ---- outside events
    function hit(id, by) { const a = B.agents.get(String(id)); if (!a) return; const q = liveThing(by); a.hits.push({ t: B.t, by, x: q?.x, y: q?.y }); if (a.hits.length > 8) a.hits.shift(); a.next = Math.min(a.next, B.t); }
    function give(id, thing) { const a = B.agents.get(String(id)); if (!a) return; a.given.push({ t: B.t, thing }); a.next = Math.min(a.next, B.t); }
    function grab(id, s = 2) { const a = B.agents.get(String(id)); if (!a) return; if (a.cur) a.was = a.cur.r; a.sceneQ = null; a.act = null; a.cur = null; a.holdUntil = B.t + s; setState(a, "grabbed"); }
    // (C53) a player action's effect (shared/village-reactions.js): through the runtime, never round it
    function react(id, e = {}) {
      const a = B.agents.get(String(id)); if (!a) return false;
      const k = e.effect ?? e.state ?? "idle", s = Math.max(0, +e.seconds || 0), was = a.cur?.r ?? a.was ?? null; a.was = null;
      const rest = (t) => { if (was && t > 0) was.cd = Math.max(was.cd, B.t + t); };   // (what it was doing waits)
      const hold = (st, t) => { a.sceneQ = null; a.act = null; a.cur = null; a.holdUntil = B.t + t; a.hurry = 0; setState(a, st); };
      const own = (id0, name) => ({ id: id0, name, priority: 95, urgency: 1, cooldown: 0, commit: 0.8, interruptible: true, when: { event: "near", within: 90 }, then: {}, lv: 0, cd: 0, words: name });
      switch (k) {
        case "interrupt": case "capture": case "grabbed": { const t = s || 3; hold("grabbed", t); rest(t + (e.cooldown ?? 2)); a.release = e.release ? { do: e.release === "hop" ? "shoo" : String(e.release), seconds: 6 } : null; break; }   // (CW1: release "hop": set down gently, it hops off from Pip)
        case "calm": { const t = s || 4; hold("calm", t); rest(t + 2); break; }
        case "befriend": { const t = s || 2, p = pip(); a.rel.pip = clamp((a.rel.pip ?? 50) + (e.rel ?? 20), 0, 100); hold("calm", t); rest(t + 2); if (!e.emote) H.emote?.(a, "heart"); void p; break; }
        case "shoo": case "flee": { const p = pip() ?? posOf(a), r = own("pip:shoo", "Shooed off by Pip"); rest(s || 4); a.sceneQ = null; a.holdUntil = 0; a.cur = { r, score: 999, since: B.t }; begin(a, { do: "flee", from: "@char:pip" }, { id: "pip", what: "Pip", x: p.x, y: p.y, thing: liveThing("pip") }, r); break; }
        case "distract": case "trade": {
          const g = e.give ?? null, r = own("pip:" + k, k === "trade" ? "Traded with Pip" : "Distracted by Pip");
          if (k === "trade" && a.holds) { H.drop?.(a, a.holds); say(a, `${a.label} gave back ${a.holds.what}`); a.holds = null; }
          if (g) { a.holds = { id: g.id ?? "gift", key: g.key ?? null, what: g.what ?? "a present", kind: g.kind ?? null, tags: g.tags ?? [] }; a.given.push({ t: B.t, thing: g }); }
          rest(s || 8); a.sceneQ = null; a.holdUntil = 0; a.cur = { r, score: 999, since: B.t };
          begin(a, a.holds ? { do: "hoard", at: "spot:hoard" } : { do: "emote", emote: "sparkle" }, null, r); break; }
        case "rush": { a.holdUntil = 0; if (HELD.has(a.state)) setState(a, "idle"); a.hurry = B.t + (s || 3); if (was) was.cd = Math.min(was.cd, B.t); a.next = Math.min(a.next, B.t); break; }   // (let go: it hurries back to what it was doing)
        default: { a.holdUntil = 0; if (HELD.has(a.state)) setState(a, "idle"); a.next = Math.min(a.next, B.t); break; }
      }
      if (e.line) H.say?.(a, e.line, e.mood ?? "surprised"); if (e.emote) H.emote?.(a, e.emote);
      say(a, `${a.label}: ${k}${e.line ? " (“" + e.line + "”)" : ""}`);
      emit("react", { agent: a.id, label: a.label, effect: k, t: B.t });
      return true;
    }
    function stun(id, s = 1) { const a = B.agents.get(String(id)); if (!a) return; a.sceneQ = null; a.holdUntil = B.t + s; setState(a, "stunned"); }

    function tick(dt = 1 / 60) {
      const m0 = nowMs(); B.t = Math.round((B.t + dt) * 1e6) / 1e6;
      const list = [...B.agents.values()].sort((p, q) => (p.id < q.id ? -1 : 1));
      // the budget: at most perArea thinking per area (the nearest to Pip); the others keep their last decision
      const byArea = new Map(); for (const a of list) (byArea.get(a.area) ?? byArea.set(a.area, []).get(a.area)).push(a);
      const P = pip(); let thinking = 0;
      for (const [area, L] of byArea) {
        const key = (a) => (P && (P.area ?? "yard") === area ? dist(posOf(a).x, posOf(a).y, P.x, P.y) : 0);
        const awake = L.length > perArea ? L.slice().sort((p, q) => key(p) - key(q) || (p.id < q.id ? -1 : 1)).slice(0, perArea) : L;
        const set = new Set(awake);
        for (const a of L) { if (set.has(a) && a.next <= B.t + 1e-9 && !(HELD.has(a.state) && B.t <= (a.holdUntil ?? 0))) { think(a, 1 / hz); a.next += 1 / hz; if (a.next <= B.t) a.next = B.t + a.phase / hz + 1e-6; } if (set.has(a)) thinking++; }
      }
      for (const a of list) live(a, dt);
      const ms = nowMs() - m0; Object.assign(B.stats, { thinking, frameMs: ms, ms: B.stats.ms * 0.95 + ms * 0.05, maxMs: Math.max(B.stats.maxMs * 0.999, ms) });
    }
    function snapshot() {
      return { t: B.t, agents: [...B.agents.values()].map((a) => { const p = posOf(a); return { id: a.id, label: a.label, x: p.x, y: p.y, area: a.area, state: a.state, words: STATE_WORDS[a.state] ?? a.state,
        rule: a.cur ? { id: a.cur.r.id, name: a.cur.r.name, words: a.cur.r.words, from: a.cur.r.from ?? null, priority: a.cur.r.priority, commit: a.cur.r.commit } : null, score: a.cur ? Math.round(a.cur.score) : 0,
        target: a.act?.target ? { what: a.act.target.what, x: a.act.target.x, y: a.act.target.y } : null, why: a.spotted ? "spotted → " + SPOT_WORDS[a.spotted.do] + (a.cur ? ` (“${a.cur.r.name || a.cur.r.id}”)` : "") : a.sus > 0 ? susWords(a) + " · " + a.why : a.why, spotted: a.spotted ? a.spotted.do : null, sus: a.sus > 0 ? r2(a.sus) : 0, susBy: a.sus > 0 ? a.susBy ?? "sight" : null, holds: a.holds?.what ?? null, hoard: a.hoard.map((h) => h.what), needs: { ...a.needs, hunger: Math.round(a.needs.hunger) }, rules: a.rules.length, heading: a.heading }; }),
        stats: { ...B.stats }, log: B.log.slice(-12) };
    }
    // saves: what it holds, its hoard, its needs and relationships (the long memories are perception's, kept by its span)
    function save() { const out = {}; for (const a of B.agents.values()) out[a.id] = { holds: a.holds, hoard: a.hoard, needs: { ...a.needs }, rel: { ...a.rel }, spots: { ...a.spots } }; return { format: "pip-village-agents", v: 1, t: r2(B.t), agents: out }; }
    function load(data) { for (const [id, d] of Object.entries(data?.agents ?? {})) { const a = B.agents.get(id); if (!a) continue; a.holds = d.holds ?? null; a.hoard = Array.isArray(d.hoard) ? d.hoard : []; Object.assign(a.needs, d.needs ?? {}); Object.assign(a.rel, d.rel ?? {}); Object.assign(a.spots, d.spots ?? {}); } }
    return { add, remove, tick, snapshot, save, load, hit, give, grab, stun, react, noise, quick: (id, doc) => B.quicks.set(id, doc),
      on: (type, fn) => { (B.ev.get(type) ?? B.ev.set(type, new Set()).get(type)).add(fn); return () => B.ev.get(type)?.delete(fn); },
      scores: (id) => B.agents.get(String(id))?.scores ?? null,   // (C54: every rule's score at its last think)
      agent: (id) => B.agents.get(String(id)) ?? null, agents: () => [...B.agents.values()], get t() { return B.t; }, get stats() { return B.stats; }, get log() { return B.log; }, match: (e, q) => match(e, q, tagsOfThing) };
  }

  // ---- (C54.3) the game's debug overlay (dev only: `behave on`): a canvas over the stage, redrawn each frame while it's
  // on: each agent's state and the rule that won above it, a dashed line to what it's after (red for a flight), and its
  // perception: its sight cone (as far as it sees in this light), its hearing ring, a line to each thing it's tracking.
  // The runtimes: the game's own (game.behave: the Test Arena's) and the wildlife's (the meadow's rabbits, Biscuit's card).
  const DBG = { on: false, raf: 0, cv: null, game: null, drawn: 0 };
  const YSd = 1.3;
  function runtimesOf(G) {
    const out = [], w = G?.wildlife?.runtime?.();
    if (G?.behave) out.push({ B: G.behave, P: G.perceive?.sys ?? null });
    if (w?.behave && w.behave !== G?.behave) out.push({ B: w.behave, P: w.perceive ?? null });
    return out;
  }
  function debugPaint() {
    const G = DBG.game, ov = G?.overlay; if (!DBG.on || !ov || !root.document) return;
    let cv = DBG.cv; if (!cv || !cv.isConnected) { cv = root.document.createElement("canvas"); cv.className = "behave-debug"; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:4"; ov.prepend(cv); DBG.cv = cv; }
    cv.hidden = false;
    const W = ov.clientWidth, H = ov.clientHeight, dpr = root.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const ts = (x, y, z = 0) => G.renderer?.toScreen?.(x, y, z, { w: W, h: H }) ?? { x: 0, y: 0 };
    const k = Math.abs(ts(10, 0).x - ts(0, 0).x) / 10 || 1, inside = Boolean(G.pc?.inside), pulse = (nowMs() / 1000) % 1000;
    const label = (x, y, t, c) => { g.font = "11px ui-monospace, Consolas, monospace"; const w = g.measureText(t).width + 8; g.fillStyle = "rgba(29,22,48,.78)"; g.fillRect(Math.round(x - w / 2), Math.round(y - 13), Math.round(w), 15); g.fillStyle = c; g.fillText(t, Math.round(x - w / 2 + 4), Math.round(y - 2)); };
    let n = 0;
    for (const { B, P } of runtimesOf(G)) {
      const ps = P?.snapshot?.(), sn = B.snapshot();
      for (const a of sn.agents) {
        if (inside !== String(a.area ?? "yard").startsWith("f")) continue;
        const s = ts(a.x, a.y), head = ts(a.x, a.y, 34).y, pa = ps?.agents?.find((q) => q.id === a.id);
        if (pa?.view?.range > 0) {   // (its sight cone, its hearing ring, what it's tracking)
          const half = Math.min(Math.PI, (pa.view.cone ?? 120) * Math.PI / 360), r = pa.view.range;
          g.globalAlpha = 0.14; g.fillStyle = "#8ac8ff"; g.beginPath(); g.moveTo(s.x, s.y);
          for (let i = 0; i <= 14; i++) { const t = pa.face - half + (2 * half * i) / 14, q = ts(pa.x + Math.cos(t) * r, pa.y + (Math.sin(t) * r) / YSd); g.lineTo(q.x, q.y); }
          g.closePath(); g.fill(); g.globalAlpha = 0.7; g.strokeStyle = "#8ac8ff"; g.lineWidth = 1.5; g.stroke();
          const hr = (pa.view.hearR ?? 0) * k; if (hr > 2) { g.setLineDash([2, 4]); g.strokeStyle = "#c8a8ff"; g.beginPath(); g.ellipse(s.x, s.y, hr, hr / YSd, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); }
          for (const m of pa.attn ?? []) { const q = ts(m.x, m.y); g.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.min(1, m.sure)); g.strokeStyle = m.by === "sight" ? "#8ac8ff" : "#c8a8ff"; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(q.x, q.y); g.stroke(); }
          g.globalAlpha = 1;
        }
        const flee = a.state === "flee" || a.state === "hide";
        if (a.target?.x != null && !["idle", "wander", "graze"].includes(a.state)) { const q = ts(a.target.x, a.target.y); g.strokeStyle = flee ? "#ff7a6a" : "#ffd27a"; g.lineWidth = 2; g.setLineDash([5, 4]); g.lineDashOffset = -pulse * 18; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(q.x, q.y); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0; }
        label(s.x, head - 16, a.label + " · " + a.words + (a.target && !["idle", "wander", "graze"].includes(a.state) ? " " + a.target.what : "") + (a.holds ? " · carrying " + a.holds : ""), flee ? "#ffb08a" : "#ffd27a");
        if (a.rule) label(s.x, head - 1, "“" + (a.rule.name || a.rule.id) + "” " + a.score, "#fff4dc");
        n++;
      }
    }
    const st = `behave on · ${n} agent(s) drawn`; g.font = "10px ui-monospace, Consolas, monospace"; const sw = g.measureText(st).width; g.fillStyle = "rgba(29,22,48,.7)"; g.fillRect(W - sw - 16, 122, sw + 10, 14); g.fillStyle = "rgba(255,244,220,.9)"; g.fillText(st, W - sw - 11, 132);
    DBG.drawn = n;
  }
  function debug(G, on) {
    if (on == null) return DBG.on;
    DBG.on = Boolean(on); DBG.game = G ?? DBG.game;
    const raf = root.__ARENA?.nativeRAF ?? root.requestAnimationFrame?.bind(root), caf = root.__ARENA?.nativeCAF ?? root.cancelAnimationFrame?.bind(root);   // (the Test Arena's clock runs the game's frames; the overlay draws in real time, paused or not)
    if (DBG.raf && caf) caf(DBG.raf); DBG.raf = 0;
    if (DBG.on && raf) { const loop = () => { DBG.raf = raf(loop); try { debugPaint(); } catch (e) { if (!DBG.warned) { DBG.warned = true; console.warn("behave overlay:", e); } } }; DBG.raf = raf(loop); try { debugPaint(); } catch { /* the loop says */ } }
    else if (DBG.cv) { DBG.cv.getContext("2d").clearRect(0, 0, DBG.cv.width, DBG.cv.height); DBG.cv.hidden = true; }
    return DBG.on;
  }

  // ---- the dev console (devconsole.js reads Village.DevCommands): behave [on | off | list | <id> | stats]
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("behave", { help: "behave [on | off | list | <id> | stats] — the behaviour rules (creator C52, C54): what each agent is doing and why; on: the overlay over the game", run(a) {
      const sub = (a[0] ?? "list").toLowerCase();
      if (sub === "on" || sub === "off") { debug(G, sub === "on"); const n = runtimesOf(G).reduce((t, r) => t + r.B.agents().length, 0); return [ok(`the behaviour overlay ${sub}${sub === "on" ? ` (${n} agent(s) now; the meadow's rabbits come at dawn and dusk: "wildlife spawn" calls one)` : ""}`)]; }
      const Bh = G?.behave ?? G?.wildlife?.runtime?.()?.behave; if (!Bh) return [dim("no behaviour runtime here: the Test Arena runs one (Rules in a character's AI, or a creature)")];
      if (sub === "stats") { const s = Bh.stats; return [ok(`${Bh.agents().length} agent(s), ${s.thinking} thinking · ${s.ms.toFixed(3)} ms a frame (worst ${s.maxMs.toFixed(3)}) · ${s.thinks} thinks · ${s.switches} switches`)]; }
      const sn = Bh.snapshot();
      if (sub === "list") return sn.agents.length ? sn.agents.map((q) => ok(`${q.label}: ${q.why}`)) : [dim("nobody has rules yet")];
      const q = sn.agents.find((x) => x.id === sub || x.label.toLowerCase() === sub); if (!q) return [err(`no agent "${sub}" (behave list)`)];
      const sc = Bh.scores?.(q.id), top = (sc?.rows ?? []).slice().sort((x, y) => y.score - x.score).slice(0, 4);
      return [ok(`${q.label}: ${q.why}`), dim(q.rule ? q.rule.words : "no rule running"), dim(`hunger ${q.needs.hunger} · holds ${q.holds ?? "nothing"} · hoard ${q.hoard.join(", ") || "empty"} · ${q.rules} rules`), ...top.map((r) => dim(`  ${r.id === sc.chosen ? "★" : " "} ${r.name || r.id}: ${r.score.toFixed(1)}${r.why === "ok" ? "" : " (" + ({ cooling: "cooling down", if: "its if doesn't hold", nothing: "nothing it perceives" }[r.why] ?? r.why) + ")"}`))];
    } });
  });

  const Behave = { create, match, cmp, weightOf, VERB_STATE, STATE_WORDS, dirOf, debug, debugDrawn: () => DBG.drawn };
  V.Behave = Behave;
  if (typeof module !== "undefined" && module.exports) module.exports = Behave;
})(typeof window !== "undefined" ? window : globalThis);
