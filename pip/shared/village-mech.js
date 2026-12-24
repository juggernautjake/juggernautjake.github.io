// Pip's Homestead: triggers, mechanisms, wiring and puzzles (creator PLAN §25, phase C38; decisions O66–O68). The owner
// (2026-10-06): "Like a ground pound attack might trigger a button to do something." The same hits and tags that break
// things (shared/village-damage.js, §24) ACTIVATE things: a button, a plate, a lever, a bell, a target, a zone on the floor.
//   THE TRIGGER BLOCK (o.trigger on any placed piece; the mc_* pieces carry their own defaults, PIECES below; an
//     "editor:zone" object is an invisible floor area): { on, inputs: [{ kind: hit | ranged | thrown | fire | magic | step
//     | weight | use, tags: { any, all }, who: "pip" | "anyone" | "npc" | "animal" | [..], threshold (damage on the scales),
//     min (wt, a weight plate), label (E's words) }], mode: oneshot | toggle | momentary | timed | cycle, reset (timed: s),
//     limit, cooldown, states: { off, on } (the piece's art states), cycle: [states] + want (cycle: on when it shows want),
//     sound: { on, off }, fx, hint, look (pan the camera to what it opened, the first time), label }
//   WIRES AND LOGIC (the building's doc.mech = { wires: [{ id, from, when: on | off | change | broken, to, do, arg, delay }] },
//     ends "floor/id"): a wire to a logic node ("editor:logic" objects: o.logic = { op: and | or | not | count | seq | timer |
//     latch, n, within, delay, pulse, order: [refs], hint }) is one of its inputs; a wire to a mechanism does activate | on |
//     off | toggle | reset; any other wire is an OUTCOME (OUTCOMES below) through what exists: Contents.setOpen /
//     unlock / relock, BuildingRun's lamps, FalseWalls.reveal, a pickup spawned, a scene (and the scene triggers' new kind
//     "activated"), a flag, a sound, an effect burst, a P10 result, the camera look.
//   BOUNDED (§25.2): ≤ 64 mechanisms and ≤ 64 nodes a floor, a wire chain at most 16 deep (the validator refuses loops).
//   THE COSY RULES (O68): nothing here can hurt Pip; momentary and timed ones reset themselves, a wrong sequence resets with
//     a clunk; validate() refuses a one-shot that would close the only way out (the softlock check) and asks for a hint.
//   SAVED per building: localStorage "pip-building-mech:<building>" (test play: ":test") = { m: { ref: { on, uses, ci } },
//     n: { ref: { on, i, latched } }, t: { ref: { st, light, pass } } (what the wires did to their targets) }.
//   THE GROUND POUND (§25.4, C38 with the special move's first version: shared/village-moves.js): a hit with the tags
//     blunt + pound + area through the same strike hook, so a stone plate that "needs pound" opens a gate, and the same
//     pound cracks a cracked floor (a breakable, its "broken" wire). Test play sends each wire as it fires to the editor's
//     wiring view (BroadcastChannel "pip-mech": the lines pulse).
// Hooks (none in the hand-made files): Pip.Controller.hooks.strike (chained after the damage model's), Village.Damage.arrow
// (wrapped), Village.Damage.on("obj.broken"), BuildingRun.install / label / use (wrapped, as the damage model does).
//   Village.Mech = { PIECES, OUTCOMES, INPUT_KINDS, MODES, LOGIC_OPS, WEIGHT, CAPS, triggerOf(o, name), collect(doc),
//     validate(doc, opt), sandbox(doc, opt), engine(model, host), install(game, house, R), state(ref), list(), stats(),
//     input(ref, ev), activate(ref), reset(ref?), on(type, fn), debug }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Mech) return;
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ls = {
    get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
  };
  const short = (t) => String(t).replace(/^(damage|delivery):/, "");

  // ============================================================================================== the data
  // The mechanism pieces (§25.3, the art: assets/workshop/mc_*.json, made with the Workshop's primitives in both styles):
  // their default trigger (a placed one's own o.trigger overrides any field), and as TARGETS their open / closed state and
  // the states Pip can walk through ("good, not crazy" for the farm and the first dungeons: a jab presses a button, a
  // ground pound a stone plate, a big plate wants a crate, archery targets stay "hit" for 5 s).
  const PIECES = {
    mc_button_wall: { label: "Press the button", inputs: [{ kind: "use" }, { kind: "hit" }, { kind: "ranged" }], mode: "timed", reset: 4, states: { off: "out", on: "in" }, sound: { on: "clunk", off: "latch" } },
    mc_plate_floor: { inputs: [{ kind: "step", who: "anyone" }], mode: "momentary", states: { off: "up", on: "down" }, sound: { on: "clunk", off: "latch" } },
    mc_plate_big: { inputs: [{ kind: "weight", min: 40 }], mode: "momentary", states: { off: "up", on: "down" }, sound: { on: "thunk", off: "latch" }, hint: "A big stone plate. Something heavy might press it down." },
    mc_plate_pound: { inputs: [{ kind: "hit", tags: { any: ["pound"] }, threshold: 22 }], mode: "oneshot", states: { off: "up", on: "down" }, sound: { on: "clonkStone", off: "latch" }, hint: "A stone plate, worn smooth. It's stuck fast: it would take a real STOMP." },
    mc_lever_wall: { label: "Pull the lever", inputs: [{ kind: "use" }], mode: "toggle", states: { off: "up", on: "down" }, sound: { on: "clunk", off: "clunk" } },
    mc_lever_floor: { label: "Pull the lever", inputs: [{ kind: "use" }], mode: "toggle", states: { off: "up", on: "down" }, sound: { on: "clunk", off: "clunk" } },
    mc_switch_wall: { label: "Flip the switch", inputs: [{ kind: "use" }], mode: "toggle", states: { off: "off", on: "on" }, sound: { on: "latch", off: "latch" } },
    mc_bell_hand: { label: "Ring the bell", inputs: [{ kind: "use" }, { kind: "hit" }, { kind: "ranged" }], mode: "timed", reset: 1.2, states: { off: "still", on: "ring" }, sound: { on: "ding" } },
    mc_bell_hung: { label: "Ring the bell", inputs: [{ kind: "use" }, { kind: "hit" }, { kind: "ranged" }], mode: "timed", reset: 1.2, states: { off: "still", on: "ring" }, sound: { on: "ding" } },
    mc_gong: { label: "Strike the gong", inputs: [{ kind: "hit" }, { kind: "ranged" }, { kind: "use" }], mode: "timed", reset: 1.6, states: { off: "still", on: "ring" }, sound: { on: "clang" } },
    mc_target_archery: { inputs: [{ kind: "ranged", tags: { any: ["arrow", "bolt", "stone"] } }], mode: "timed", reset: 5, states: { off: "plain", on: "hit" }, sound: { on: "thunk", off: "tap" } },
    mc_target_swing: { inputs: [{ kind: "ranged" }, { kind: "hit" }, { kind: "thrown" }], mode: "timed", reset: 5, states: { off: "still", on: "swing" }, sound: { on: "clang", off: "tap" } },
    mc_floor_cracked: { inputs: [], states: { off: "whole", on: "broken" }, breaks: true, hint: "The boards here are cracked. A good STOMP might go right through." },
    mc_stone_loose: { label: "Pry the loose stone", inputs: [{ kind: "use" }, { kind: "hit", tags: { any: ["pound", "charged"] } }], mode: "oneshot", states: { off: "in", on: "out" }, sound: { on: "clonkStone" }, target: { open: "out", closed: "in", passable: ["out"] } },
    mc_sconce_turn: { label: "Turn the sconce", inputs: [{ kind: "use" }], mode: "cycle", cycle: ["south", "west", "north", "east"], want: "north", states: { off: "south", on: "north" }, sound: { on: "latch", off: "latch" } },
    mc_statue_turn: { label: "Turn the statue", inputs: [{ kind: "use" }], mode: "cycle", cycle: ["south", "west", "north", "east"], want: "north", states: { off: "south", on: "north" }, sound: { on: "clonkStone", off: "clonkStone" } },
    mc_crystal: { inputs: [{ kind: "fire" }, { kind: "magic" }], mode: "oneshot", states: { off: "dark", on: "lit" }, sound: { on: "ding" }, hint: "A cold crystal. Maybe a flame would wake it." },
    mc_drawbridge: { inputs: [], states: { off: "raised", on: "lowered" }, target: { open: "lowered", closed: "raised", passable: ["lowered"] } },
    mc_portcullis: { inputs: [], states: { off: "down", on: "up" }, target: { open: "up", closed: "down", passable: ["up"] } },
    mc_secret_shelf: { label: "Take the odd book", inputs: [{ kind: "use" }], mode: "oneshot", states: { off: "shut", on: "swung" }, sound: { on: "creak" }, target: { open: "swung", closed: "shut", passable: ["swung"] } },
    mc_notice: { inputs: [], states: { off: "default", on: "default" } },
  };
  // the targets that are pieces from the existing libraries (the prison's gate, its cell doors): their open / closed states
  const TARGETS = { pr_gate_iron: { open: "open", closed: "closed", passable: ["open"] } };
  const OUTCOMES = [
    { id: "open", label: "Open", icon: "⇥", on: "door, gate, hatch, portcullis, a lockable piece" },
    { id: "close", label: "Close", icon: "⇤", on: "door, gate, hatch, portcullis" },
    { id: "toggle", label: "Open / close", icon: "⇆", on: "door, gate, hatch, portcullis" },
    { id: "unlock", label: "Unlock", icon: "🔓", on: "a lock: door, chest, hatch" },
    { id: "lock", label: "Lock", icon: "🔒", on: "a lock" },
    { id: "state", label: "Set its look (state)", icon: "◐", arg: "state", on: "any piece with states" },
    { id: "lightOn", label: "Light on", icon: "☀", on: "a lamp, candle or light" },
    { id: "lightOff", label: "Light off", icon: "☾", on: "a lamp" },
    { id: "lightToggle", label: "Light on / off", icon: "◑", on: "a lamp" },
    { id: "reveal", label: "Reveal a false wall", icon: "▒", on: "a false wall span, a secret piece" },
    { id: "spawn", label: "Spawn an item", icon: "✦", arg: "item", on: "a spot or a piece (where it appears)" },
    { id: "scene", label: "Start a scene", icon: "🎬", arg: "scene", on: "anything (the scene's id)" },
    { id: "flag", label: "Set a flag", icon: "⚑", arg: "flag", on: "anything (the flag's name)" },
    { id: "sound", label: "Play a sound", icon: "♪", arg: "sound", on: "where it plays" },
    { id: "fx", label: "Effect burst", icon: "✺", arg: "fx", on: "where it bursts" },
    { id: "result", label: "A P10 result", icon: "⚙", arg: "result", on: "anything" },
    { id: "look", label: "Camera look", icon: "◎", on: "where the camera pans" },
    { id: "activate", label: "Activate it", icon: "▶", on: "another mechanism" },
    { id: "on", label: "Switch it on", icon: "●", on: "another mechanism" },
    { id: "off", label: "Switch it off", icon: "○", on: "another mechanism" },
    { id: "reset", label: "Reset it", icon: "↺", on: "a mechanism or a logic node" },
  ];
  const OUT = new Map(OUTCOMES.map((q) => [q.id, q]));
  const INPUT_KINDS = [
    { id: "hit", label: "Hit (melee)", tip: "a punch, a kick, a swing, a ground pound (tags narrow it: pound)" },
    { id: "ranged", label: "Shot", tip: "an arrow, a bolt, a stone" },
    { id: "thrown", label: "Thrown thing", tip: "something from the satchel's Throw" },
    { id: "fire", label: "Fire", tip: "a fire arrow, a small fire beside it" },
    { id: "magic", label: "Magic", tip: "a hit or a shot carrying magic, storm, light…" },
    { id: "step", label: "Stepped on", tip: "someone standing on it (its footprint): on while they're there" },
    { id: "weight", label: "Weight", tip: "the weight resting on it (wt): Pip 30, a crate 45" },
    { id: "use", label: "E (use)", tip: "Pip presses E at it: its label is the prompt" },
  ];
  const MODES = [
    { id: "oneshot", label: "One-shot", tip: "on once, and stays on" },
    { id: "toggle", label: "Toggle", tip: "each activation flips it" },
    { id: "momentary", label: "While held", tip: "on while someone stands on it (a hit: half a second)" },
    { id: "timed", label: "Timed", tip: "on for a few seconds, ticking, then off" },
    { id: "cycle", label: "Turns", tip: "each use turns it to its next state; on when it shows the one wanted" },
  ];
  const LOGIC_OPS = [
    { id: "and", label: "AND", tip: "on while all of its inputs are on" },
    { id: "or", label: "OR", tip: "on while any input is on" },
    { id: "not", label: "NOT", tip: "on while its input is off" },
    { id: "count", label: "COUNT", tip: "on while at least n inputs are on" },
    { id: "seq", label: "SEQUENCE", tip: "its inputs in a set order (within a time); a wrong one resets with a clunk" },
    { id: "timer", label: "TIMER", tip: "its input after a delay; with a pulse, on for that long" },
    { id: "latch", label: "LATCH", tip: "on once any input turns on, until it's reset" },
  ];
  // weights on the scales (wt; §23: an apple 1, a sack 30, a crate 45)
  const WEIGHT = { pip: 30, mom: 50, grandpip: 55, npc: 50, animal: 6, patches: 5, soot: 5, biscuit: 22 };
  const CAPS = { mechs: 64, nodes: 64, depth: 16 };
  const isZone = (a) => a === "editor:zone";
  const isLogic = (a) => a === "editor:logic";

  // ============================================================================================== the model (pure)
  // a placed piece's resolved trigger: its PIECES defaults under its own block; null when it isn't a mechanism
  function triggerOf(o, name = null) {
    const n = name ?? (typeof o?.a === "string" ? o.a : ""), P = PIECES[n] ?? null, own = o?.trigger && typeof o.trigger === "object" ? o.trigger : null;
    if (!P && !own && !isZone(n)) return null;
    const T = Object.assign({ on: true, inputs: [], mode: "oneshot", reset: 5, limit: null, cooldown: 0.4, states: null, sound: null, fx: null, hint: null, look: false, label: null, cycle: null, want: null },
      clone(P ?? {}), isZone(n) ? { inputs: [{ kind: "step", who: "pip" }], mode: "momentary" } : {}, clone(own ?? {}));
    if (own?.on === false) T.on = false;
    T.inputs = (T.inputs ?? []).filter((q) => q && INPUT_KINDS.some((k) => k.id === q.kind));
    if (!MODES.some((m) => m.id === T.mode)) T.mode = "oneshot";
    return T;
  }
  const refOf = (fid, id) => fid + "/" + id;
  // the building's mechanisms, logic nodes and wires: { mechs: Map(ref → { ref, floor, id, a, o, T }), nodes: Map(ref →
  // { ref, floor, id, o, L }), wires: [wire], objects: Map(ref → o), openings: Map(ref → op), spans: Set(ref) }
  function collect(doc) {
    const mechs = new Map(), nodes = new Map(), objects = new Map(), openings = new Map(), spans = new Set(), spots = new Set();
    for (const f of doc?.floors ?? []) {
      for (const o of f.objects ?? []) {
        if (!o?.id) continue;
        const ref = refOf(f.id, o.id); objects.set(ref, o);
        if (isLogic(o.a)) { nodes.set(ref, { ref, floor: f.id, id: o.id, o, L: Object.assign({ op: "and", n: 2, within: 0, delay: 0, pulse: 0, order: null, hint: "" }, clone(o.logic ?? {})) }); continue; }
        const T = triggerOf(o); if (T) mechs.set(ref, { ref, floor: f.id, id: o.id, a: o.a, o, T });
      }
      for (const op of f.openings ?? []) if (op?.id) openings.set(refOf(f.id, op.id), op);
      for (const w of f.walls ?? []) (w.falseSpans ?? []).forEach((s, i) => spans.add(refOf(f.id, s.id ?? w.id + "_f" + i)));
      for (const s of f.spots ?? []) if (s?.id) spots.add(refOf(f.id, s.id));
    }
    const wires = (doc?.mech?.wires ?? []).filter((w) => w && w.from && w.to).map((w, i) => ({ id: w.id ?? "w" + (i + 1), from: String(w.from), to: String(w.to), when: w.when ?? "on", do: w.do ?? null, arg: w.arg ?? null, delay: Math.max(0, +w.delay || 0), n: w.n ?? null, safe: Boolean(w.safe) }));
    return { mechs, nodes, wires, objects, openings, spans, spots };
  }

  // ============================================================================================== the engine (pure)
  // createEngine(model, host): the modes, the logic nodes and the wires on a clock. host: { now() → s, apply(w, ctx) (an
  // outcome on a target), changed(M | N, why) (a mechanism's or node's state changed: its look, its sound), log(e),
  // broken(ref) → bool, fired(w) }
  function createEngine(model, host) {
    const E = { M: new Map(), N: new Map(), wires: model.wires, out: new Map(), into: new Map(), queue: [], log: [], refused: 0 };
    for (const [ref, m] of model.mechs) E.M.set(ref, { ...m, on: Boolean(m.T.cycle && m.T.cycle[0] === (m.T.want ?? m.T.cycle[m.T.cycle.length - 1])), uses: 0, last: -1e9, until: null, held: false, ci: 0, state: m.T.cycle ? m.T.cycle[0] : null });   // (a turning one that starts on its wanted look is on)
    for (const [ref, n] of model.nodes) E.N.set(ref, { ...n, on: false, i: 0, t0: null, latched: false, sched: null, pulseUntil: null });
    for (const w of E.wires) { (E.out.get(w.from) ?? E.out.set(w.from, []).get(w.from)).push(w); (E.into.get(w.to) ?? E.into.set(w.to, []).get(w.to)).push(w); }
    const now = () => host.now();
    const note = (e) => { E.log.push(Object.assign({ t: Math.round(now() * 100) / 100 }, e)); if (E.log.length > 80) E.log.shift(); host.log?.(e); };
    const srcOn = (ref) => E.M.get(ref)?.on ?? E.N.get(ref)?.on ?? Boolean(host.broken?.(ref));

    // ---- a mechanism's state
    function setOn(M, v, why, depth = 0) {
      v = Boolean(v); if (M.on === v) return false;
      M.on = v; if (v) { M.uses++; M.last = now(); }
      host.changed?.(M, why); note({ ref: M.ref, on: v, why });
      fire(M.ref, v ? "on" : "off", depth);
      return true;
    }
    // an activation (a hit, a step, E, a wire's "activate"): by its mode
    function activate(M, why = "input", depth = 0) {
      const T = M.T; if (!T.on) return false;
      if (T.limit != null && M.uses >= T.limit && !M.on) return false;
      if (T.cooldown && now() - M.last < T.cooldown && T.mode !== "momentary") return false;
      switch (T.mode) {
        case "oneshot": return setOn(M, true, why, depth);
        case "toggle": return setOn(M, !M.on, why, depth);
        case "momentary": M.until = now() + 0.5; return setOn(M, true, why, depth) || true;
        case "timed": M.until = now() + Math.max(0.2, +T.reset || 5); return setOn(M, true, why, depth) || true;
        case "cycle": {
          const C = T.cycle?.length ? T.cycle : ["S", "E", "N", "W"]; M.ci = (M.ci + 1) % C.length; M.state = C[M.ci]; M.last = now(); M.uses++;
          host.changed?.(M, why); const want = M.state === (T.want ?? C[C.length - 1]);
          if (want !== M.on) { M.on = want; note({ ref: M.ref, on: want, why, state: M.state }); fire(M.ref, want ? "on" : "off", depth); }
          else fire(M.ref, "change", depth);
          return true;
        }
      }
      return false;
    }
    // held inputs (step, weight): on while held; a momentary falls back off the moment it's let go
    function hold(M, held, why = "held") {
      M.held = Boolean(held); const T = M.T;
      if (!T.on) return;
      if (held) { if (T.mode === "momentary") { M.until = null; setOn(M, true, why); } else if (!M.heldWas) activate(M, why); }
      else if (T.mode === "momentary" && M.until == null) setOn(M, false, "let go");
      M.heldWas = M.held;
    }
    function resetM(M, depth = 0) { M.until = null; M.uses = 0; M.last = -1e9; if (M.T.cycle) { M.ci = 0; M.state = M.T.cycle[0]; host.changed?.(M, "reset"); } setOn(M, M.T.cycle ? M.state === (M.T.want ?? M.T.cycle[M.T.cycle.length - 1]) : false, "reset", depth); }

    // ---- the logic nodes
    function setNode(N, v, why, depth) { v = Boolean(v); if (N.on === v) return; N.on = v; host.changed?.(N, why); note({ ref: N.ref, on: v, why }); fire(N.ref, v ? "on" : "off", depth); }
    function sources(N) { return (E.into.get(N.ref) ?? []).filter((w) => w.do !== "reset").map((w) => w.from); }
    function evalNode(N, depth, edge = null) {
      const L = N.L, S = sources(N), on = S.map(srcOn), n = on.filter(Boolean).length;
      switch (L.op) {
        case "and": return setNode(N, S.length > 0 && n === S.length, "and", depth);
        case "or": return setNode(N, n > 0, "or", depth);
        case "not": return setNode(N, !on[0], "not", depth);
        case "count": return setNode(N, n >= Math.max(1, +L.n || 1), "count", depth);
        case "latch": if (n > 0 && !N.latched) { N.latched = true; setNode(N, true, "latch", depth); } return;
        case "timer": {
          const v = n > 0, d = Math.max(0, +L.delay || 0), p = Math.max(0, +L.pulse || 0);
          if (edge === "on" && v) { N.sched = { at: now() + d, v: true }; if (!d) { N.sched = null; setNode(N, true, "timer", depth); if (p) N.pulseUntil = now() + p; } }
          else if (edge === "off" && !v && !p) { if (d) N.sched = { at: now() + d, v: false }; else setNode(N, false, "timer", depth); }
          return;
        }
        case "seq": {
          if (N.latched || edge !== "on" || !N.edgeFrom) return;
          const order = (L.order?.length ? L.order : S), want = order[N.i];
          if (L.within && N.t0 != null && now() - N.t0 > L.within) seqReset(N, depth, "too slow");
          if (N.edgeFrom === order[N.i]) { if (N.i === 0) N.t0 = now(); N.i++; note({ ref: N.ref, seq: N.i + "/" + order.length }); if (N.i >= order.length) { N.latched = true; setNode(N, true, "sequence", depth); } }
          else { seqReset(N, depth, "wrong: wanted " + (want ?? "?")); if (N.edgeFrom === order[0]) { N.i = 1; N.t0 = now(); } }
          return;
        }
      }
    }
    function seqReset(N, depth, why) {
      N.i = 0; N.t0 = null; note({ ref: N.ref, reset: why });
      host.wrong?.(N, why);
      // (the levers spring back: every one-shot or toggle source goes off again, with no wires fired from the reset)
      for (const s of sources(N)) { const M = E.M.get(s); if (M && M.on && (M.T.mode === "oneshot" || M.T.mode === "toggle")) { M.on = false; M.uses = 0; host.changed?.(M, "sprung back"); } }
    }
    function resetN(N, depth) { N.i = 0; N.t0 = null; N.latched = false; N.sched = null; N.pulseUntil = null; setNode(N, false, "reset", depth); if (N.L.op === "not") evalNode(N, depth); }

    // ---- the wires
    function fire(from, ev, depth = 0) {
      for (const w of E.out.get(from) ?? []) {
        // (a wire into a logic node is one of its inputs: it hears every change and reads its source's state; any other
        // wire fires on its "when")
        const input = E.N.has(w.to) && w.do !== "reset";
        const go = input ? ["on", "off", "change", "broken"].includes(ev) : w.when === ev || (w.when === "change" && (ev === "on" || ev === "off" || ev === "change"));
        if (!go) continue;
        if (w.delay > 0) E.queue.push({ at: now() + w.delay, w, ev, depth });
        else deliver(w, ev, depth + 1);
      }
    }
    function deliver(w, ev, depth) {
      if (depth > CAPS.depth) { E.refused++; note({ wire: w.id, refused: "deeper than " + CAPS.depth }); return; }
      host.fired?.(w, ev);
      const N = E.N.get(w.to);
      if (N) { if (w.do === "reset") { resetN(N, depth); return; } N.edgeFrom = ev === "on" ? w.from : null; evalNode(N, depth, ev === "on" || ev === "broken" ? "on" : ev === "off" ? "off" : null); N.edgeFrom = null; return; }
      const M = E.M.get(w.to);
      // (to a mechanism: activate / on / off / reset, and toggle unless it's also a target that opens: a secret shelf's
      // "toggle" opens and shuts it)
      const opens = M && (PIECES[M.a]?.target || TARGETS[M.a]);
      if (M && (w.do == null || ["activate", "on", "off", "reset"].includes(w.do) || (w.do === "toggle" && !opens))) {
        if (w.do === "on") setOn(M, true, "wire", depth); else if (w.do === "off") setOn(M, false, "wire", depth);
        else if (w.do === "toggle") setOn(M, !M.on, "wire", depth); else if (w.do === "reset") resetM(M, depth); else activate(M, "wire", depth);
        return;
      }
      host.apply?.(w, { ev, depth });
    }
    // ---- the clock
    function tick() {
      const t = now();
      for (const M of E.M.values()) if (M.until != null && t >= M.until) { M.until = null; if (!(M.T.mode === "momentary" && M.held)) setOn(M, false, M.T.mode === "timed" ? "time's up" : "pulse"); }
      for (const N of E.N.values()) {
        if (N.sched && t >= N.sched.at) { const s = N.sched; N.sched = null; setNode(N, s.v, "timer", 0); if (s.v && N.L.pulse > 0) N.pulseUntil = t + N.L.pulse; }
        if (N.pulseUntil != null && t >= N.pulseUntil) { N.pulseUntil = null; setNode(N, false, "pulse", 0); }
        if (N.L.op === "seq" && N.i > 0 && N.L.within && N.t0 != null && t - N.t0 > N.L.within && !N.latched) seqReset(N, 0, "too slow");
      }
      if (E.queue.length) { const due = E.queue.filter((q) => t >= q.at); E.queue = E.queue.filter((q) => t < q.at); for (const q of due) deliver(q.w, q.ev, q.depth + 1); }
    }
    // (the NOT nodes start on: their first frame)
    function start() { for (const N of E.N.values()) if (N.L.op === "not" && !N._restored) evalNode(N, 0); }
    Object.assign(E, { setOn, activate, hold, resetM, resetN, fire, deliver, tick, start, srcOn, evalNode,
      snapshot: () => ({ m: Object.fromEntries([...E.M].filter(([, M]) => M.on || M.uses || M.ci).map(([k, M]) => [k, { on: M.on, uses: M.uses, ci: M.ci }])), n: Object.fromEntries([...E.N].filter(([, N]) => N.on || N.i || N.latched).map(([k, N]) => [k, { on: N.on, i: N.i, latched: N.latched }])) }),
      restore(S) { for (const [k, s] of Object.entries(S?.m ?? {})) { const M = E.M.get(k); if (!M) continue; M.on = Boolean(s.on) && M.T.mode !== "momentary" && M.T.mode !== "timed"; M.uses = +s.uses || 0; if (M.T.cycle) { M.ci = clamp(+s.ci || 0, 0, M.T.cycle.length - 1); M.state = M.T.cycle[M.ci]; } } for (const [k, s] of Object.entries(S?.n ?? {})) { const N = E.N.get(k); if (!N) continue; N._restored = true; if (N.L.op === "timer") continue; N.on = Boolean(s.on); N.i = +s.i || 0; N.latched = Boolean(s.latched); } } });
    return E;
  }

  // ============================================================================================== the validator (pure)
  // validate(doc, opt) → [{ level: error | warn | info, msg, floor, kind: "object" | "wire", id }]
  //   opt: { metaOf(name) → meta (states, h), pound: "unlocked" | "locked" | null } (the editor passes its registry)
  function validate(doc, opt = {}) {
    const out = [], say = (level, msg, ref = {}) => out.push({ level, msg, ...ref, check: "mech" });
    const C = collect(doc), metaOf = opt.metaOf ?? (() => null);
    const where = (ref) => { const i = String(ref).indexOf("/"); return { floor: ref.slice(0, i), id: ref.slice(i + 1) }; };
    const exists = (ref) => C.objects.has(ref) || C.openings.has(ref) || C.spans.has(ref) || C.spots.has(ref);
    // caps
    const per = new Map(); for (const M of C.mechs.values()) { const q = per.get(M.floor) ?? per.set(M.floor, { m: 0, n: 0 }).get(M.floor); q.m++; } for (const N of C.nodes.values()) { const q = per.get(N.floor) ?? per.set(N.floor, { m: 0, n: 0 }).get(N.floor); q.n++; }
    for (const [fid, q] of per) { if (q.m > CAPS.mechs) say("error", `${fid}: ${q.m} mechanisms (the most a floor can run is ${CAPS.mechs})`, { floor: fid }); if (q.n > CAPS.nodes) say("error", `${fid}: ${q.n} logic nodes (at most ${CAPS.nodes})`, { floor: fid }); }
    // the wires' ends and outcomes
    const seen = new Set();
    for (const w of C.wires) {
      const R = { kind: "wire", id: w.id, floor: where(w.from).floor };
      if (seen.has(w.id)) say("error", `wire ${w.id}: two wires share this id`, R); seen.add(w.id);
      if (!exists(w.from)) say("error", `wire ${w.id}: it starts at ${w.from}, which isn't there any more`, R);
      if (!exists(w.to)) say("error", `wire ${w.id}: it goes to ${w.to}, which isn't there any more`, R);
      const toNode = C.nodes.has(w.to), toMech = C.mechs.has(w.to);
      if (!toNode && !toMech && w.do && !OUT.has(w.do)) say("error", `wire ${w.id}: "${w.do}" isn't an outcome`, R);
      if (!toNode && !toMech && !w.do) say("warn", `wire ${w.id}: it doesn't say what to do (pick an outcome)`, R);
      if (w.from === w.to && (!w.do || ["activate", "on", "off", "reset"].includes(w.do))) say("error", `wire ${w.id}: a wire from a piece to itself only does something with an outcome (open, state…)`, R);
      if (OUT.get(w.do)?.arg && !w.arg && w.do !== "state") say("warn", `wire ${w.id}: "${OUT.get(w.do).label}" needs its ${OUT.get(w.do).arg}`, R);
      if (w.when === "broken" && C.objects.has(w.from) && !C.objects.get(w.from).breakable?.on && !PIECES[C.objects.get(w.from).a]?.breaks) say("warn", `wire ${w.id}: "when broken", but ${where(w.from).id} isn't breakable`, R);
      const tgt = C.objects.get(w.to), op = C.openings.get(w.to);
      if (["open", "close", "toggle"].includes(w.do) && tgt && !toMech) {
        const T = TARGETS[tgt.a] ?? PIECES[tgt.a]?.target ?? null, sts = metaOf(tgt.a)?.states ?? [];
        if (!T && !tgt.lock && !sts.includes("open") && !PIECES[tgt.a]?.target) say("warn", `wire ${w.id}: ${where(w.to).id} has no open state and no lock (it can't open)`, R);
      }
      if (["open", "close", "toggle", "unlock", "lock"].includes(w.do) && op && op.type === "door" && !op.lock && (w.do === "unlock" || w.do === "lock")) say("warn", `wire ${w.id}: the door ${op.id} has no lock to ${w.do}`, R);
      if (["lightOn", "lightOff", "lightToggle"].includes(w.do) && tgt && !tgt.light && !metaOf(tgt.a)?.light && tgt.a !== "editor:light") say("warn", `wire ${w.id}: ${where(w.to).id} isn't a light`, R);
    }
    // loops (through logic nodes and mechanism-to-mechanism wires): refused
    const drives = (w) => C.nodes.has(w.to) || (C.mechs.has(w.to) && (w.do == null || ["activate", "on", "off", "reset"].includes(w.do) || (w.do === "toggle" && !PIECES[C.mechs.get(w.to).a]?.target && !TARGETS[C.mechs.get(w.to).a])));
    const adj = new Map(); for (const w of C.wires) if (drives(w)) (adj.get(w.from) ?? adj.set(w.from, []).get(w.from)).push(w);
    const state = new Map(), loops = new Set();
    function dfs(u, path) { state.set(u, 1); for (const w of adj.get(u) ?? []) { const v = w.to; if (state.get(v) === 1) { loops.add(w.id); continue; } if (!state.get(v)) dfs(v, path.concat(w.id)); } state.set(u, 2); }
    for (const u of adj.keys()) if (!state.get(u)) dfs(u, []);
    for (const id of loops) say("error", `wire ${id} closes a loop (a mechanism or node that ends up driving itself): it's refused`, { kind: "wire", id });
    // a chain deeper than the runtime runs in one frame
    const depthOf = (u, d = 0, vis = new Set()) => { if (d > CAPS.depth + 1 || vis.has(u)) return d; vis.add(u); let m = d; for (const w of adj.get(u) ?? []) m = Math.max(m, depthOf(w.to, d + 1, vis)); vis.delete(u); return m; };
    if (!loops.size) for (const u of adj.keys()) { const d = depthOf(u); if (d > CAPS.depth) { say("warn", `the chain from ${u} is ${d} wires deep: past ${CAPS.depth}, the last ones wait a frame`, { kind: "object", ...where(u) }); break; } }
    // nodes and mechanisms nothing drives / that drive nothing
    for (const N of C.nodes.values()) { const ins = C.wires.filter((w) => w.to === N.ref && w.do !== "reset"), outs = C.wires.filter((w) => w.from === N.ref); const R = { kind: "object", floor: N.floor, id: N.id };
      if (!ins.length) say("warn", `${N.floor}: the ${N.L.op.toUpperCase()} node ${N.id} has nothing wired into it`, R);
      if (!outs.length) say("warn", `${N.floor}: the ${N.L.op.toUpperCase()} node ${N.id} isn't wired to anything`, R);
      if (N.L.op === "count" && ins.length && (+N.L.n || 1) > ins.length) say("error", `${N.floor}: COUNT ${N.id} wants ${N.L.n} of ${ins.length} inputs: it can never turn on`, R);
      if (N.L.op === "not" && ins.length > 1) say("info", `${N.floor}: NOT ${N.id} reads only its first input`, R);
      if (N.L.op === "seq") {
        const order = N.L.order?.length ? N.L.order : ins.map((w) => w.from);
        for (const r of order) if (!ins.some((w) => w.from === r)) say("error", `${N.floor}: the SEQUENCE ${N.id} names ${r}, which isn't wired into it`, R);
        const hint = N.L.hint || [...C.objects.entries()].some(([ref, o]) => ref.startsWith(N.floor + "/") && (o.a === "mc_notice" || o.hint || o.interact?.actions?.some((a) => a.type === "lore" || a.type === "document")) && (o.hintFor ? o.hintFor === N.id : true));
        if (!hint) say("warn", `${N.floor}: the SEQUENCE ${N.id} has no hint in the room (a notice, a painting, a book): O68 wants one findable`, R);
      }
    }
    for (const M of C.mechs.values()) {
      const R = { kind: "object", floor: M.floor, id: M.id }, outs = C.wires.filter((w) => w.from === M.ref), ins = C.wires.filter((w) => w.to === M.ref);
      if (!outs.length && !ins.length && !PIECES[M.a]?.target && M.a !== "mc_notice" && !PIECES[M.a]?.breaks) say("info", `${M.floor}: ${M.id} is a mechanism with no wires (it does nothing yet)`, R);
      if (!M.T.inputs.length && outs.length && !PIECES[M.a]?.breaks && !ins.length) say("warn", `${M.floor}: ${M.id} has wires but no input: nothing can set it off`, R);
      // solvability: a weight plate needs a movable weight that can reach it
      for (const q of M.T.inputs) {
        if (q.kind === "weight") {
          const need = +q.min || 1, have = [...C.objects.entries()].filter(([ref, o]) => ref.startsWith(M.floor + "/") && (o.movable || o.weight != null || metaOf(o.a)?.movable)).map(([, o]) => +(o.weight ?? o.movable?.mass ?? metaOf(o.a)?.movable?.mass ?? metaOf(o.a)?.weight ?? 0));
          if (need > WEIGHT.pip && !have.some((wt) => wt >= need) && have.reduce((s, x) => s + x, 0) + WEIGHT.pip < need) say("error", `${M.floor}: ${M.id} needs ${need} wt and nothing movable on this floor is heavy enough (Pip is ${WEIGHT.pip})`, R);
          else if (need > WEIGHT.pip) say("info", `${M.floor}: ${M.id} needs ${need} wt: a crate pushed onto it (walk into it, or E to grab it and pull)`, R);
        }
        if (q.kind === "hit" && (q.tags?.any ?? []).map(short).includes("pound") && opt.pound !== "unlocked") say("info", `${M.floor}: ${M.id} takes a ground pound: Pip learns it in GrandPip's Thunder-Stomp lesson (be sure he has it by here; test play has it)`, R);
      }
      // the softlock check: a one-shot nothing resets that closes or locks the only way out of its room (O68)
      if (M.T.mode === "oneshot" && !ins.some((w) => w.do === "reset" || w.do === "off")) for (const w of outs.filter((q) => ["close", "lock"].includes(q.do) && !q.safe)) {
        const f = doc.floors.find((q) => q.id === M.floor), pos = { x: M.o.x ?? 0, y: M.o.y ?? 0 }, room = roomAt(f, pos.x, pos.y);
        const exits = room ? exitsOf(f, room) : null, tg = where(w.to), tf = doc.floors.find((q) => q.id === tg.floor);
        const tgOp = tf?.openings?.find((q) => q.id === tg.id), tgObj = tf?.objects?.find((q) => q.id === tg.id);
        const blocksExit = Boolean(exits && tgOp && exits.ids.includes(tgOp.id));
        if (blocksExit && exits.n <= 1) say("error", `${M.floor}: ${M.id} would close ${tg.id} for good, and it's the only way out of ${room.label || room.id} (a softlock: make it a toggle, add a reset, or mark the wire safe)`, { kind: "wire", id: w.id, floor: M.floor });
        else say("warn", `${M.floor}: ${M.id} is a one-shot that closes ${tg.id} for good: check Pip can't get stuck (or add a reset)`, { kind: "wire", id: w.id, floor: M.floor });
      }
    }
    return out;
  }
  function roomAt(f, x, y) { return (f?.rooms ?? []).find((r) => (r.area?.rects ?? []).some((q) => x >= q[0] && x < q[2] && y >= q[1] && y < q[3])) ?? null; }
  // the openings on a room's edges (a door or a plain opening): its ways out
  function exitsOf(f, room) {
    const rs = room.area?.rects ?? [], ids = [];
    for (const op of f.openings ?? []) {
      if (op.type === "window" || op.type === "decor") continue;
      const w = (f.walls ?? []).find((q) => q.id === op.wall); if (!w) continue;
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, u = (op.u ?? 0) + (op.w ?? 0) / 2, x = w.a[0] + (w.b[0] - w.a[0]) * u / L, y = w.a[1] + (w.b[1] - w.a[1]) * u / L;
      if (rs.some((q) => x >= q[0] - 8 && x <= q[2] + 8 && y >= q[1] - 8 && y <= q[3] + 8)) ids.push(op.id);
    }
    return { n: ids.length, ids };
  }

  // ============================================================================================== the sandbox (pure)
  // the engine on a pretend clock, its outcomes recorded (the editor's Test button, the puzzles' solvability checks, the
  // Node tests): sandbox(doc) → { E, step(s), run(steps) → { ok, fails, log }, wait(s), targets, fired, t }
  //   a step (refused: true = it must NOT be taken; optional: true = it may not be): { use: ref } | { hit: ref, tags?, power? } | { shot: ref, tags? } | { fire: ref } | { step: ref, on: true|false }
  //     | { weight: ref, wt } | { wait: s } | { expect: { ref: "open" | "closed" | "on" | "off" | "<state>" | "lit" | … } }
  function sandbox(doc, opt = {}) {
    const S = { t: 0, targets: new Map(), fired: [], applied: [] };
    const model = collect(doc);
    const tg = (ref) => S.targets.get(ref) ?? S.targets.set(ref, {}).get(ref);
    const E = createEngine(model, {
      now: () => S.t,
      fired: (w, ev) => S.fired.push({ id: w.id, ev, t: S.t }),
      apply: (w) => { S.applied.push({ wire: w.id, do: w.do, to: w.to, arg: w.arg, t: S.t }); const q = tg(w.to);
        switch (w.do) {
          case "open": q.open = true; q.locked = false; break; case "close": q.open = false; break; case "toggle": q.open = !q.open; break;
          case "unlock": q.locked = false; break; case "lock": q.locked = true; break; case "state": q.state = w.arg; break;
          case "lightOn": q.light = true; break; case "lightOff": q.light = false; break; case "lightToggle": q.light = !q.light; break;
          case "reveal": q.revealed = true; q.open = true; break; case "spawn": q.spawned = (q.spawned ?? 0) + (+w.n || 1); break;
          case "flag": S.flags = Object.assign(S.flags ?? {}, { [w.arg]: true }); break; case "scene": q.scene = w.arg; break;
        } },
      broken: (ref) => Boolean(S.targets.get(ref)?.broken),
    });
    E.start();
    const M = (ref) => E.M.get(ref);
    const matchIn = (ref, ev) => { const m = M(ref); if (!m) return false; const ok = m.T.inputs.some((q) => inputOk(q, ev)); if (ok) E.activate(m, ev.kind); return ok; };
    function step(s) {
      if (s.wait != null) { const end = S.t + +s.wait; while (S.t < end - 1e-9) { S.t = Math.min(end, S.t + 0.1); E.tick(); } return true; }
      if (s.use) return matchIn(s.use, { kind: "use", who: "pip" });
      if (s.hit) return matchIn(s.hit, { kind: "hit", who: "pip", types: ["blunt"], tags: String(s.tags ?? "punch").split(/[\s,]+/), dmg: (+s.power || 1) * 10 });
      if (s.shot) return matchIn(s.shot, { kind: "ranged", who: "pip", types: ["pierce", ...(String(s.tags ?? "").includes("fire") ? ["fire"] : [])], tags: String(s.tags ?? "arrow").split(/[\s,]+/), dmg: 30 });
      if (s.fire) return matchIn(s.fire, { kind: "fire", who: "world", types: ["fire"], tags: ["fire"], dmg: 6 });
      if (s.thrown) return matchIn(s.thrown, { kind: "thrown", who: "pip", types: ["blunt"], tags: ["throw", "thrown"], dmg: 8 });
      if (s.step) { const m = M(s.step); if (!m) return false; const ok = m.T.inputs.some((q) => q.kind === "step" && whoOk(q.who ?? "pip", s.who ?? "pip")); if (ok) E.hold(m, s.on !== false, "step"); return ok; }
      if (s.weight) { const m = M(s.weight); if (!m) return false; const q = m.T.inputs.find((x) => x.kind === "weight"); if (!q) return false; E.hold(m, +s.wt >= (+q.min || 1), "weight"); return true; }
      if (s.broken) { tg(s.broken).broken = true; E.fire(s.broken, "broken"); return true; }
      if (s.reset) { const m = M(s.reset), n = E.N.get(s.reset); if (m) E.resetM(m); if (n) E.resetN(n); return Boolean(m || n); }
      return false;
    }
    function status(ref) {
      const m = M(ref), n = E.N.get(ref), q = S.targets.get(ref) ?? {};
      return { on: m?.on ?? n?.on ?? null, state: m?.state ?? q.state ?? null, open: q.open ?? false, locked: q.locked ?? null, light: q.light ?? null, revealed: q.revealed ?? false, spawned: q.spawned ?? 0 };
    }
    function expectOk(ref, want) {
      const s = status(ref);
      switch (want) { case "open": return s.open; case "closed": return !s.open; case "on": return s.on === true; case "off": return !s.on; case "lit": return s.light === true; case "dark": return s.light === false; case "revealed": return s.revealed; case "spawned": return s.spawned > 0; case "unlocked": return s.locked === false; case "locked": return s.locked === true; default: return s.state === want; }
    }
    function run(steps) {
      const fails = [];
      steps.forEach((s, i) => { if (s.expect) { for (const [ref, want] of Object.entries(s.expect)) if (!expectOk(ref, want)) fails.push({ i, ref, want, got: status(ref) }); } else if (s.refused) { if (step(s)) fails.push({ i, step: s, why: "it took it, and it should not have" }); } else if (!step(s) && !s.optional) fails.push({ i, step: s, why: "nothing took it" }); });
      return { ok: !fails.length, fails, log: E.log.slice(), fired: S.fired.slice(), applied: S.applied.slice() };
    }
    return Object.assign(S, { E, step, run, status, wait: (s) => step({ wait: s }) });
  }
  // ---- does an input take this event? ev: { kind, who, types, tags, dmg, wt }
  function whoOk(want, who) {
    const w = want ?? "pip";
    if (w === "anyone") return true;
    const kindOf = (x) => (x === "pip" ? "pip" : x === "world" ? "world" : ["patches", "soot", "biscuit", "cat", "dog"].includes(x) ? "animal" : "npc");
    if (Array.isArray(w)) return w.includes(who) || w.includes(kindOf(who));
    if (w === "pip") return who === "pip"; if (w === "npc") return kindOf(who) === "npc"; if (w === "animal") return kindOf(who) === "animal";
    return who === w;
  }
  function inputOk(q, ev) {
    const MAGIC = ["magic", "storm", "light", "shadow", "frost"];
    const types = ev.types ?? [], all = new Set([...types, ...(ev.tags ?? [])].map(short));
    let kindOk = q.kind === ev.kind;
    if (q.kind === "magic") kindOk = (ev.kind === "hit" || ev.kind === "ranged" || ev.kind === "magic") && types.some((t) => MAGIC.includes(t));
    if (q.kind === "fire") kindOk = ev.kind === "fire" || ((ev.kind === "ranged" || ev.kind === "hit") && all.has("fire"));
    if (!kindOk) return false;
    if (ev.kind !== "fire" && !whoOk(q.who ?? (q.kind === "step" ? "pip" : "pip"), ev.who ?? "pip")) return false;
    const any = (q.tags?.any ?? []).map(short), need = (q.tags?.all ?? []).map(short);
    if (any.length && !any.some((t) => all.has(t))) return false;
    if (need.length && !need.every((t) => all.has(t))) return false;
    if (q.threshold != null && (ev.dmg ?? 0) < +q.threshold) return false;
    return true;
  }

  // ============================================================================================== the game
  const G = { game: null, house: null, R: null, bid: "building", test: false, E: null, model: null, P: new Map(), applied: {}, acc: 0, ev: new Map(), wrapped: false, chan: null, looked: new Set(), pulses: [], stats: { tickMs: 0, ticks: 0 } };
  const saveKey = () => "pip-building-mech:" + G.bid + (G.test ? ":test" : "");
  const nowS = () => G.game?.t ?? 0;
  const metaOf = (n) => V.Interior?.sprites?.["3d"]?.[n]?.meta ?? null;
  const slotOf = (fid) => { const FL = G.house?.FLOORS ?? []; for (let i = 0; i < FL.length; i++) if (FL[i]?._src?.id === fid) return i; return -1; };
  const split = (ref) => { const i = String(ref).indexOf("/"); return [ref.slice(0, i), ref.slice(i + 1)]; };
  function itemOf(ref) { const [fid, id] = split(ref), s = slotOf(fid); if (s < 0) return null; return { slot: s, it: G.house.itemById?.(s, id) ?? G.house.FLOORS[s]?.items?.find((q) => q.id === id) ?? null, F: G.house.FLOORS[s], fid, id }; }
  function sfx(name, at, k = 0.6) { if (!name || !G.game) return; try { G.game.audio?.sfx?.(name, { x: at?.x ?? G.game.pc.x, y: at?.y ?? G.game.pc.y, k }); } catch { /* */ } }
  function worldAt(P) { const o = G.house.origin(P.slot); return { x: o.x + (P.g.x0 + P.g.x1) / 2, y: o.y + (P.g.y0 + P.g.y1) / 2, z: (P.g.z0 + P.g.z1) / 2 }; }
  // a mechanism's footprint and height band on its floor (floor px)
  function geomOf(M, slot) {
    const H = G.house, it = H.itemById?.(slot, M.id) ?? null, o = M.o, m0 = metaOf(M.a), ex = V.FurnHome?.PIECES?.[M.a]?.extra ?? null, sc = it?._sc ?? o.scale ?? 1;
    const m = m0 ? Object.assign({}, m0, { h: m0.h ?? ex?.h, w: m0.w ?? m0.foot?.w, d: m0.d ?? m0.foot?.d }) : null;   // (a Workshop piece keeps its height in its extra)
    if (isZone(M.a)) { const w = (o.stretch?.w ?? 16) / 2, d = o.stretch?.d ?? 8; return { x0: o.x - w, y0: o.y - d, x1: o.x + w, y1: o.y, z0: 0, z1: 40 }; }
    const x = it?.x ?? o.x ?? 0, y = it?.y ?? o.y, h = (m?.h ?? 12) * sc;
    if (y == null || it?.wallOn) { const w = (m?.w ?? m?.foot?.w ?? 12) * sc, z0 = it?.z ?? o.z ?? 18; return { x0: x - w / 2, y0: -2, x1: x + w / 2, y1: 8, z0: Math.max(0, z0 - 6), z1: z0 + h + 4 }; }
    const w = (m?.w ?? m?.foot?.w ?? 12) * sc, d = (m?.d ?? m?.foot?.d ?? 10) * sc, rot = it?.rot ?? o.rot ?? "S", z0 = it?.z ?? o.z ?? 0;
    return rot === "E" || rot === "W" ? { x0: x - d / 2, y0: y - w, x1: x + d / 2, y1: y, z0, z1: z0 + h } : { x0: x - w / 2, y0: y - d, x1: x + w / 2, y1: y, z0, z1: z0 + h };
  }
  const inRect = (g, x, y, pad = 0) => x >= g.x0 - pad && x <= g.x1 + pad && y >= g.y0 - pad && y <= g.y1 + pad;
  function build() {
    const doc = G.R?.doc; G.P.clear(); G.E = null; G.applied = {}; G.looked = new Set();
    if (!doc) return;
    G.model = collect(doc);
    if (!G.model.mechs.size && !G.model.nodes.size && !G.model.wires.length) return;
    G.E = createEngine(G.model, {
      now: nowS, apply: applyOut, changed, log: () => {}, fired: firedWire, wrong: (N) => { const P = [...G.P.values()].find((q) => q.M.floor === N.floor); sfx("clunk", P ? worldAt(P) : null, 0.7); try { G.game.pc.say?.(["Clunk. Hmm, not that order.", "Oops, back to the start.", "Clunk! Wrong one."][Math.floor(Math.random() * 3)], "neutral"); } catch { /* */ } },
      broken: (ref) => Boolean(V.Damage?.target?.(ref)?.broken),
    });
    for (const [ref, M] of G.E.M) {
      const s = slotOf(M.floor); if (s < 0) continue;
      const it = G.house.itemById?.(s, M.id) ?? null;
      const P = { ref, M, slot: s, it, g: geomOf(M, s), held: false };
      G.P.set(ref, P);
      if (it && M.T.inputs.some((q) => q.kind === "use") && !isZone(M.a)) { P.use0 = it.use ?? null; it.use = "b:mech:" + ref; }
      if (it) it.mech = ref;
    }
    // what the wires did, last time (a gate left open, a lamp lit), and the mechanisms' own states
    const S = ls.get(saveKey(), {}) ?? {};
    G.E.restore(S);
    for (const [ref, q] of Object.entries(S.t ?? {})) { try { restoreTarget(ref, q); } catch (e) { console.warn("mech: restore " + ref, e); } }
    for (const P of G.P.values()) changed(P.M, "load", true);
    G.E.start();
  }
  // ---- a mechanism's look and sound
  function changed(X, why, quiet = false) {
    const P = G.P.get(X.ref);
    if (!P) { if (!quiet && X.L) emit(X.on ? "node.on" : "node.off", { ref: X.ref }); return; }
    const M = P.M, T = M.T, it = P.it;
    if (it && T.states) { const st = T.cycle ? M.state : M.on ? T.states.on : T.states.off; if (st != null && !(G.applied[M.ref]?.st)) it.st = st; }
    else if (it && T.cycle) it.st = M.state;
    if (quiet || why === "load") return;
    const at = worldAt(P);
    if (why !== "sprung back") sfx(M.on ? T.sound?.on ?? "clunk" : T.sound?.off ?? (T.mode === "timed" ? "tap" : null), at, 0.55);
    else sfx("latch", at, 0.4);
    if (M.on && T.fx !== "none") burst(at, T.fx ?? "dust", 4);
    emit(M.on ? "obj.activated" : "obj.deactivated", { ref: M.ref, obj: M.id, floor: M.floor, why });
    try { G.game?.scenes?.triggers?.event?.(M.on ? "activated" : "deactivated", { obj: M.id, building: G.bid, floor: M.floor }); } catch { /* */ }
    save();
  }
  function burst(at, kind, n) {
    const vil = G.game?.vil; if (!vil?.parts) return;
    const type = kind === "sparkle" ? "sparkle" : kind === "spark" ? "spark" : "dust";
    for (let i = 0; i < n; i++) vil.parts.push({ type, x: at.x + rnd(-4, 4), y: at.y + rnd(-2, 2), z: Math.max(1, (at.z ?? 2) * 0.3), vx: rnd(-18, 18), vy: rnd(-5, 5), vz: rnd(6, 16), t: 0, life: rnd(0.4, 0.8), s: rnd(1, 2), c: "#fff1a8" });
  }
  // ---- outcomes on the targets
  function applyOut(w, ctx = {}) {
    const ref = w.to, C = V.Contents, R = V.BuildingRun, game = G.game, X = itemOf(ref);
    const lock = C?.locks?.get?.(ref) ?? null;
    const rec = (k, v) => { (G.applied[ref] ??= {})[k] = v; };
    const at = X?.it ? (() => { const o = G.house.origin(X.slot); return { x: o.x + (X.it.x ?? 0), y: o.y + (X.it.y ?? 0) }; })() : null;
    switch (w.do) {
      case "open": case "close": case "toggle": {
        if (lock) {
          const isOpen = lock.kind === "door" || lock.kind === "hatch" ? !C.isLocked(lock.L) : Boolean(lock.open), want = w.do === "toggle" ? !isOpen : w.do === "open";
          if (want) { if (C.isLocked(lock.L)) C.unlock(lock.L); if (lock.kind !== "door" && lock.kind !== "hatch") C.setOpen(ref, true); }
          else { if (lock.kind !== "door" && lock.kind !== "hatch") C.setOpen(ref, false); if (lock.L.locked) C.relock?.(lock.L); }
          rec("open", want); break;
        }
        if (X?.it) { const cur = Boolean(G.applied[ref]?.open); setPieceOpen(X, w.do === "toggle" ? !cur : w.do === "open"); }
        break;
      }
      case "unlock": case "lock": {
        const L = lock?.L ?? Object.values(R?.containers ?? {}).find((B) => B.floor === X?.slot && B.obj === X?.id)?.lock ?? null;
        if (L) { if (w.do === "unlock") C.unlock(L); else C.relock?.(L); sfx("latch", at, 0.5); }
        break;
      }
      case "state": if (X?.it && w.arg) { X.it.st = w.arg; rec("st", w.arg); setPass(X, passableOf(X.it.n ?? X.id, w.arg)); } break;
      case "lightOn": case "lightOff": case "lightToggle": {
        const key = X?.it?.lamp; if (!key || !R?.fix) break;
        const cur = R.fix.has(key) ? R.fix.get(key) : Boolean(G.house.lampOn?.(key));
        const v = w.do === "lightToggle" ? !cur : w.do === "lightOn"; R.fix.set(key, v); rec("light", v); break;
      }
      case "reveal": {
        const [fid, id] = split(ref);
        if (G.model.spans.has(ref)) { V.FalseWalls?.reveal?.(G.bid + "/" + fid + "/" + id); rec("revealed", true); }
        else if (X?.it) setPieceOpen(X, true);
        break;
      }
      case "spawn": spawn(ref, X, w.arg ?? "apple", +w.n || 1); break;
      case "scene": if (w.arg) setTimeout(() => { try { game?.scenes?.play?.(w.arg); } catch (e) { console.warn("mech: scene", e); } }, 300); break;
      case "flag": if (w.arg) { try { C?.setFlag?.(w.arg); if (game?.vil?.flags) game.vil.flags[w.arg] = true; } catch { /* */ } } break;
      case "sound": sfx(w.arg ?? "ding", at, 0.7); break;
      case "fx": if (at) burst({ ...at, z: 8 }, w.arg ?? "sparkle", 10); break;
      case "result": if (w.arg) { try { V.Interact?.run?.(typeof w.arg === "string" ? JSON.parse(w.arg) : w.arg, { who: "pip", it: X?.it, at }); } catch (e) { console.warn("mech: result", e); } } break;
      case "look": look(ref, X); break;
    }
    // (the first time a trigger with look on opens something, the camera pans to it for a beat)
    const src = G.E?.M.get(w.from);
    if (src?.T.look && w.do !== "look" && !G.looked.has(w.from) && ["open", "toggle", "reveal", "state", "lightOn", "spawn"].includes(w.do)) { G.looked.add(w.from); look(ref, X); }
    save();
  }
  function passableOf(name, st) { const T = TARGETS[name] ?? PIECES[name]?.target; return T?.passable ? T.passable.includes(st) : null; }
  function setPieceOpen(X, open) {
    const name = X.it.n, T = TARGETS[name] ?? PIECES[name]?.target, sts = metaOf(name)?.states ?? [];
    const st = T ? (open ? T.open : T.closed) : open ? (sts.includes("open") ? "open" : null) : sts.includes("closed") ? "closed" : sts[0];
    if (st) { X.it.st = st; (G.applied[X.fid + "/" + X.id] ??= {}).st = st; }
    (G.applied[X.fid + "/" + X.id] ??= {}).open = open;
    setPass(X, T ? T.passable.includes(st) : open);
    const o = G.house.origin(X.slot); sfx(open ? (name === "mc_portcullis" ? "clang" : "creak") : "clunk", { x: o.x + (X.it.x ?? 0), y: o.y + (X.it.y ?? 0) }, 0.6);
  }
  // a piece Pip can walk through (a portcullis up, a shelf swung): its nav rects out; back when it shuts
  const RECTS = new Map();
  function setPass(X, pass) {
    if (pass == null) return;
    const N = G.house.nav?.[X.slot]; if (!N?.obstacles) return;
    const key = X.slot + "|" + X.id, id = X.id, mine = (r) => r.id === id || (typeof r.id === "string" && (r.id.startsWith(id + "p") || new RegExp("^" + id.replace(/\W/g, "\\$&") + "\\d+$").test(r.id)));
    if (pass && !RECTS.has(key)) { const rs = N.obstacles().filter((r) => r.kind === "extra" && mine(r)).map((r) => ({ id: r.id, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 })); RECTS.set(key, rs); for (const r of rs) N.remove(r.id); }
    else if (!pass && RECTS.has(key)) { for (const r of RECTS.get(key)) N.add(Object.assign({}, r)); RECTS.delete(key); }
    (G.applied[X.fid + "/" + X.id] ??= {}).pass = pass;
  }
  function restoreTarget(ref, q) {
    const X = itemOf(ref); if (!X) return;
    if (q.st && X.it) X.it.st = q.st;
    if (q.pass != null && X.it) setPass(X, q.pass);
    if (q.light != null && X.it?.lamp) V.BuildingRun?.fix?.set?.(X.it.lamp, q.light);
    G.applied[ref] = Object.assign({}, q);
  }
  function spawn(ref, X, kind, n) {
    const C = V.Contents; if (!C?.items || !X) return;
    const f = G.house.FLOORS[X.slot]._src, sp = f?.spots?.find((s) => s.id === X.id), x = sp?.x ?? X.it?.x ?? 0, y = sp?.y ?? X.it?.y ?? 0;
    const id = "mech~" + X.id + "~" + ((G.spawnN = (G.spawnN ?? 0) + 1)), r2 = X.slot + "/" + id;
    const it = { id, n: metaOf("item_" + kind) ? "item_" + kind : "item_apple", x, y: y + 4, rot: "S", solid: false, use: "b:item:" + r2 };
    C.items.set(r2, { ref: r2, kind, n: Math.max(1, n | 0), respawn: "never", owner: null, story: false, flag: null, F: X.slot, it, gone: false });
    G.house.FLOORS[X.slot].items.push(it);
    const o = G.house.origin(X.slot); burst({ x: o.x + x, y: o.y + y, z: 6 }, "sparkle", 8); sfx("pop", { x: o.x + x, y: o.y + y }, 0.5);
  }
  function look(ref, X) {
    const game = G.game; if (!game || game.scenes?.playing || !X?.it || !G.house.inside || G.house.floor !== X.slot) return;
    try { if (game.settings?.reduceMotion || root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return; } catch { /* */ }
    const o = G.house.origin(X.slot), t0 = (root.performance ?? Date).now() / 1000;
    game.cam = { mode: "pan", to: { x: o.x + (X.it.x ?? 0), y: o.y + (X.it.y ?? 0) }, t0, dur: 0.45 };
    setTimeout(() => { if (game.cam?.mode === "hold" || game.cam?.mode === "pan") game.cam = { mode: "back", t0: (root.performance ?? Date).now() / 1000, dur: 0.45 }; }, 1500);
  }
  function save() { if (!G.E) return; ls.set(saveKey(), Object.assign(G.E.snapshot(), { t: G.applied })); }
  function firedWire(w, ev) {
    G.pulses.push({ id: w.id, t: nowS() }); if (G.pulses.length > 40) G.pulses.shift();
    if (G.test && G.chan) { try { G.chan.postMessage({ type: "wire", id: w.id, from: w.from, to: w.to, ev, building: G.bid }); } catch { /* */ } }
  }

  // ---- the inputs
  function ev(kind, o = {}) { return Object.assign({ kind, who: "pip", types: [], tags: [], dmg: 0 }, o); }
  function feed(P, e) { const M = P.M; if (!M.T.on || !M.T.inputs.some((q) => inputOk(q, e))) return false; G.E.activate(M, e.kind); return true; }
  // melee (the controller's swing, after the damage model's targets): the mechanisms its circle and band touch
  function strike(pc, info) {
    if (!G.E || !pc.inside || !G.house) return 0;
    const H = G.house, slot = H.floor, o = H.origin(slot), cx = info.cx - o.x, cy = info.cy - o.y;
    const D = V.Damage, t = D?.tagsOf ? D.tagsOf(info.name, info.a) : { types: ["blunt"], tags: ["punch"], band: [6, 26], air: false };
    const z = t.air ? (pc.z ?? 0) : 0, band = { z0: t.band[0] + z, z1: t.band[1] + z }, r = (info.a.rad ?? 10) + 6;
    let pow = (info.power?.() ?? info.a.pow ?? 1) * (pc.stats?.attackPower ?? 1);
    // (creator C40, the owner's open question as ONE data switch: move-tags.json rules.diveKickPressesPlates. Off (today):
    // the dive kick's pound tag doesn't count on mechanisms, so it never presses a stone plate; on: it counts as a small
    // pound there, as hard as the ground pound's own)
    if (info.name === "dive") { if (V.Moves?.rule?.("diveKickPressesPlates")) pow = Math.max(pow, root.Pip?.Controller?.ATK?.pound?.pow ?? 2.4); else t.tags = t.tags.filter((g) => g !== "pound"); }
    const dmg = V.Scales?.damage ? V.Scales.damage({ power: pow }, {}) : pow * 10;
    let n = 0;
    for (const P of G.P.values()) {
      if (P.slot !== slot || isZone(P.M.a)) continue;
      const g = P.g, dx = Math.max(g.x0 - cx, 0, cx - g.x1), dy = Math.max(g.y0 - cy, 0, cy - g.y1) * 1.3;
      if (Math.hypot(dx, dy) >= r || g.z1 < band.z0 || g.z0 > band.z1) continue;
      if (feed(P, ev("hit", { types: t.types, tags: t.tags, dmg }))) n++;
      if (n >= 4) break;
    }
    if (n && info.fx) { info.sfx?.("thockH"); }
    return n;
  }
  // a shot (bow.js's sub-steps, through the damage model's arrow()): a target it reaches stops it, as a wall would
  function arrow(a, game) {
    if (!G.E || !game.pc?.inside || !G.house) return null;
    const H = G.house, slot = H.floor, o = H.origin(slot), x = a.x - o.x, y = a.y - o.y, z = a.z ?? 19;
    for (const P of G.P.values()) {
      if (P.slot !== slot || isZone(P.M.a) || !inRect(P.g, x, y, 2) || z < P.g.z0 - 4 || z > P.g.z1 + 4) continue;
      const t = V.Damage?.ammoTags ? V.Damage.ammoTags(a) : { types: ["pierce"], tags: ["arrow", "ranged"] };
      const e = ev("ranged", { types: t.types, tags: t.tags, dmg: (a.power ?? 1) * 10 });
      if (!P.M.T.inputs.some((q) => inputOk(q, e) || (q.kind === "fire" && t.types.includes("fire")))) continue;
      feed(P, e); if (t.types.includes("fire")) feed(P, ev("fire", { types: ["fire"], tags: ["fire"], dmg: 6, who: "pip" }));
      a.flying = false; a.done = true;
      try { if (a.look !== "stone" || a.ammo) game.inv?.add?.(a.ammo ?? "arrow", 1); } catch { /* */ }
      sfx("thunk", { x: a.x, y: a.y }, 0.5);
      return "hit";
    }
    return null;
  }
  // (indoors a shot flies only where something can take it: the damage model's breakables, or here a floor with targets;
  // it stops at the floor's walls and edges and at its range, and Pip gathers it straight back, as the damage model does)
  function flyOn(a, game) {
    if (!G.E || !game.pc?.inside || !G.house) return null;
    const H = G.house, slot = H.floor; if (![...G.P.values()].some((P) => P.slot === slot && P.M.T.inputs.some((q) => q.kind === "ranged" || q.kind === "fire" || q.kind === "magic"))) return null;
    const o = H.origin(slot), x = a.x - o.x, y = a.y - o.y, F = H.FLOORS[slot];
    let stop = a.went >= a.range || x < 2 || y < 2 || x > (F?.W ?? 320) - 2 || y > (F?.D ?? 200) - 2;
    const N = H.nav?.[slot]; if (!stop && N?.obstacles) for (const r of N.obstacles()) if (/^(wall|backWall|leftWall|rightWall|front)/.test(String(r.id)) && x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) { stop = true; break; }
    if (!stop) return "fly";
    a.flying = false; a.done = true;
    try { if (a.look !== "stone" || a.ammo) game.inv?.add?.(a.ammo ?? "arrow", 1); } catch { /* */ }
    sfx("thunk", { x: a.x, y: a.y }, 0.4); return "hit";
  }
  // 10 Hz: who stands on what (step, weight), thrown things landing, small fires beside a crystal
  function poll() {
    const H = G.house, game = G.game, slot = H.floor;
    const walkers = [];
    if (H.inside) { const q = H.pipIn(); if (game.pc.z < 2) walkers.push({ who: "pip", x: q.x, y: q.y, wt: WEIGHT.pip }); }
    for (const [id, fo] of Object.entries(H.followers ?? {})) if (fo && fo.floor === slot && !fo.hide) walkers.push({ who: id, x: fo.x, y: fo.y, wt: WEIGHT[id] ?? WEIGHT.npc });
    for (const q of game?.cast?.bodies?.(slot) ?? []) if (!q.bed && !q.seated) walkers.push({ who: q.id, x: q.x, y: q.y, wt: WEIGHT.npc });   // (creator C30: the building's people weigh on its plates)
    for (const P of G.P.values()) {
      const T = P.M.T; if (!T.on || P.slot !== slot && !P.held) continue;
      const ins = T.inputs; if (!ins.length) continue;
      const qs = ins.find((q) => q.kind === "step"), qw = ins.find((q) => q.kind === "weight");
      if (!qs && !qw) continue;
      let on = false;
      if (P.slot === slot) {
        if (qs) on = walkers.some((w) => inRect(P.g, w.x, w.y, 1) && whoOk(qs.who ?? "pip", w.who));
        if (!on && qw) { let wt = walkers.filter((w) => inRect(P.g, w.x, w.y, 1)).reduce((s, w) => s + w.wt, 0); for (const q of G.weights ?? []) if (q.slot === slot && inRect(P.g, q.x, q.y, 0)) wt += q.wt; on = wt >= (+qw.min || 1); }
      }
      if (on !== P.held) { P.held = on; G.E.hold(P.M, on, qs ? "step" : "weight"); }
    }
    // thrown things (indoors)
    for (const o of game.world?.all?.() ?? []) {
      if (!o.thrown || !o.falling || o._mechHit || (o.z ?? 0) > 30 || !H.inside) continue;
      const og = H.origin(slot), x = o.x - og.x, y = o.y - og.y;
      for (const P of G.P.values()) if (P.slot === slot && inRect(P.g, x, y, 4) && feed(P, ev("thrown", { types: ["blunt"], tags: ["throw", "thrown"], dmg: 8 }))) { o._mechHit = true; break; }
    }
    // a small fire beside a fire input
    for (const f of V.Damage?.debug?.fires?.() ?? []) for (const P of G.P.values()) if (P.slot === f.slot && inRect(P.g, f.x, f.y, 16)) feed(P, ev("fire", { who: "world", types: ["fire"], tags: ["fire"], dmg: 6 }));
  }
  // the weights the movable things put on plates (the crates: their placed weight, wherever C40's push has moved them)
  function weightsOf() {
    const out = [], doc = G.R?.doc; if (!doc) return out;
    for (const f of doc.floors) {
      const s = slotOf(f.id); if (s < 0) continue;
      for (const o of f.objects ?? []) {
        const wt = +(o.weight ?? o.movable?.mass ?? metaOf(o.a)?.movable?.mass ?? 0); if (!wt || !(o.movable || o.weight != null)) continue;
        const it = G.house.itemById?.(s, o.id); if (!it) continue;
        out.push({ slot: s, id: o.id, it, get x() { return it.x ?? 0; }, get y() { return (it.y ?? 0) - 3; }, wt });
      }
    }
    return out;
  }
  function tick(dt) {
    if (!G.E) return;
    const t0 = (root.performance ?? Date).now();
    G.E.tick();
    G.acc += dt; if (G.acc >= 0.1) { G.acc = 0; try { poll(); } catch (e) { if (!G.warned) { G.warned = true; console.warn("mech:", e); } } }
    // (a timed one ticks while it runs)
    for (const P of G.P.values()) if (P.M.on && P.M.T.mode === "timed" && P.slot === G.house.floor) { const k = Math.floor(nowS() * 2); if (k !== P.tk) { P.tk = k; sfx("tap", worldAt(P), 0.18); } }
    G.stats.tickMs = (root.performance ?? Date).now() - t0; G.stats.ticks++;
  }

  // ---- E on a mechanism
  function label(ref) {
    const P = G.P.get(ref); if (!P) return null; const T = P.M.T; if (!T.on) return null;
    const q = T.inputs.find((x) => x.kind === "use"); if (!q) return null;
    if (T.limit != null && P.M.uses >= T.limit && P.M.on) return null;
    if (T.mode === "oneshot" && P.M.on) return null;
    return q.label ?? T.label ?? "Use it";
  }
  function use(ref) { const P = G.P.get(ref); if (!P) return false; const ok = feed(P, ev("use")); if (!ok && P.M.T.hint) G.game.pc.say?.(P.M.T.hint, "neutral"); return true; }

  // ---- install (after the damage model's, every time a building is played)
  function install(game, house, R) {
    G.game = game; G.house = house; G.R = R; G.bid = R?.doc?.id ?? "building"; G.test = Boolean(R?.test); RECTS.clear();
    try { build(); G.weights = weightsOf(); } catch (e) { console.warn("mech: not running", e); G.E = null; }
    const C = root.Pip?.Controller;
    if (C?.hooks && !C.hooks.strike?._mech) { const s0 = C.hooks.strike; const f = function (pc, info) { const n0 = s0 ? s0(pc, info) || 0 : 0; let n1 = 0; try { n1 = strike(pc, info); } catch (e) { console.warn("mech: strike", e); } return n0 + n1; }; f._mech = true; C.hooks.strike = f; }
    if (!house._mechTick) { house._mechTick = true; const tick0 = house.tick; house.tick = (dt) => { tick0(dt); try { tick(dt); } catch (e) { if (!G.warned) { G.warned = true; console.warn("mech:", e); } } }; }
    if (V.Damage?.on && !G.dmgHooked) { G.dmgHooked = true; V.Damage.on("obj.broken", (d) => { if (!G.E) return; const ref = d.key; G.E.fire(ref, "broken"); const P = G.P.get(ref); if (P) { P.M.on = true; emit("obj.activated", { ref, obj: P.M.id, why: "broken" }); } save(); }); }
    if (G.test && !G.chan && typeof BroadcastChannel !== "undefined") { try { G.chan = new BroadcastChannel("pip-mech"); } catch { G.chan = null; } }
    try { V.Moves?.install?.(game); } catch (e) { console.warn("moves:", e); }   // (the special moves: the ground pound's unlock and ring)
    game.mech = API;
    return API;
  }
  function wrapRun() {
    const R = V.BuildingRun; if (!R || G.wrapped) return Boolean(G.wrapped);
    if (!V.Damage?.install || !R.install) return false;   // (after the damage model has wrapped it: ours runs after its)
    G.wrapped = true;
    const inst0 = R.install, lab0 = R.label, use0 = R.use;
    R.install = function (game, house) { const out = inst0.apply(this, arguments); try { install(game, house, R); } catch (e) { console.warn("mech: not running", e); } return out; };
    R.label = function (it) { const m = /^b:mech:(.+)$/.exec(it?.use ?? ""); if (m) return label(m[1]); return lab0.apply(this, arguments); };
    R.use = function (it) { const m = /^b:mech:(.+)$/.exec(it?.use ?? ""); if (m) return use(m[1]); return use0.apply(this, arguments); };
    // (a shot: our targets first, then the damage model's breakables)
    const ar0 = V.Damage.arrow; V.Damage.arrow = function (a, game) { let r = null; try { r = arrow(a, game); } catch (e) { console.warn("mech: arrow", e); } if (r) return r; r = ar0.call(this, a, game); return r ?? flyOn(a, game); };
    return true;
  }
  if (!wrapRun() && root.setTimeout) { let n = 0; const iv = setInterval(() => { if (wrapRun() || ++n > 100) clearInterval(iv); }, 50); }

  // ---- events
  function on(type, fn) { (G.ev.get(type) ?? G.ev.set(type, new Set()).get(type)).add(fn); return () => G.ev.get(type)?.delete(fn); }
  function emit(type, d) { for (const fn of [...(G.ev.get(type) ?? []), ...(G.ev.get("*") ?? [])]) { try { fn(Object.assign({ type, building: G.bid }, d)); } catch (e) { console.warn("mech: " + type, e); } } }

  // ============================================================================================== the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err, dim }) => {
    const find = (q) => { if (!q || !G.E) return null; if (G.E.M.has(q) || G.E.N.has(q)) return q; const fl = G.house?.FLOORS?.[G.house.floor]?._src?.id; for (const k of [...G.E.M.keys(), ...G.E.N.keys()]) if (k === fl + "/" + q) return k; return [...G.E.M.keys(), ...G.E.N.keys()].find((k) => k.endsWith("/" + q)) ?? null; };
    const show = (ref) => { const M = G.E.M.get(ref), N = G.E.N.get(ref); return M ? `${ref} · ${M.T.mode} · ${M.on ? "ON" : "off"}${M.state ? " · " + M.state : ""} · used ${M.uses}` : `${ref} · ${N.L.op.toUpperCase()} · ${N.on ? "ON" : "off"}${N.L.op === "seq" ? " · " + N.i + " in" : ""}`; };
    cmd("mech", { help: "mech [list | fire <id> | use <id> | hit <id> [tags] | step <id> on|off | reset [<id>] | place <id> x y | wires | clear] — the mechanisms here (creator C38)", run(a) {
      const sub = a[0] ?? "list";
      if (!G.E) return [dim("no mechanisms in this building")];
      if (sub === "list") return [...G.E.M.keys(), ...G.E.N.keys()].map((k) => ok(show(k)));
      if (sub === "wires") return G.E.wires.map((w) => ok(`${w.id}: ${w.from} ${w.when} → ${w.do ?? "input"} ${w.to}${w.arg ? " (" + w.arg + ")" : ""}${w.delay ? " after " + w.delay + " s" : ""}`));
      if (sub === "clear") { ls.del(saveKey()); return [ok("the mechanisms' save for " + G.bid + " is cleared (reload to start fresh)")]; }
      if (sub === "reset") { const L = a[1] ? [find(a[1])].filter(Boolean) : [...G.E.M.keys(), ...G.E.N.keys()]; for (const k of L) { const M = G.E.M.get(k), N = G.E.N.get(k); if (M) G.E.resetM(M); if (N) G.E.resetN(N); } save(); return [ok("reset " + L.length)]; }
      if (sub === "place") { const id = String(a[1] ?? "").split("/").pop(), q = (G.weights ?? []).find((w) => w.id === id) ?? null, fl = G.house?.FLOORS?.[G.house.floor]?._src?.id, it = q?.it ?? itemOf((String(a[1]).includes("/") ? "" : fl + "/") + a[1])?.it; if (!it || !isFinite(+a[2]) || !isFinite(+a[3])) return [err("mech place <piece> x y (a movable piece: a crate pushed onto a plate, until C40's push)")]; it.x = +a[2]; it.y = +a[3]; return [ok(`${id} → ${it.x}, ${it.y}`)]; }
      const ref = find(a[1]); if (!ref) return [err(`no mechanism "${a[1] ?? ""}" (mech list)`)];
      const P = G.P.get(ref);
      if (sub === "fire") { const M = G.E.M.get(ref); if (M) G.E.activate(M, "dev"); else G.E.fire(ref, "on"); return [ok(show(ref))]; }
      if (sub === "use") { use(ref); return [ok(show(ref))]; }
      if (sub === "hit") { const tags = a.slice(2).length ? a.slice(2) : ["punch"]; feed(P, ev("hit", { types: ["blunt"], tags, dmg: tags.includes("pound") ? 24 : 10 })); return [ok(show(ref))]; }
      if (sub === "step") { G.E.hold(G.E.M.get(ref), a[2] !== "off", "dev"); return [ok(show(ref))]; }
      return [err("mech list | fire | use | hit | step | reset | place | wires | clear")];
    } });
  });

  const API = {
    PIECES, TARGETS, OUTCOMES, INPUT_KINDS, MODES, LOGIC_OPS, WEIGHT, CAPS, triggerOf, collect, validate, sandbox, engine: createEngine, inputOk, whoOk, install,
    get E() { return G.E; },
    list: () => (G.E ? [...G.E.M.values()].map((M) => ({ ref: M.ref, id: M.id, a: M.a, mode: M.T.mode, on: M.on, uses: M.uses, state: M.state, g: G.P.get(M.ref)?.g ?? null })) : []),
    nodes: () => (G.E ? [...G.E.N.values()].map((N) => ({ ref: N.ref, op: N.L.op, on: N.on, i: N.i, latched: N.latched })) : []),
    state: (ref) => { const M = G.E?.M.get(ref), N = G.E?.N.get(ref); return M ? Object.assign({ on: M.on, uses: M.uses, state: M.state, mode: M.T.mode }, G.applied[ref] ? { applied: Object.assign({}, G.applied[ref]) } : {}) : N ? { on: N.on, i: N.i, latched: N.latched } : G.applied[ref] ? Object.assign({}, G.applied[ref]) : null; },
    input: (ref, e) => { const P = G.P.get(ref); return P ? feed(P, ev(e.kind, e)) : false; },
    activate: (ref) => { const M = G.E?.M.get(ref); return M ? G.E.activate(M, "api") : false; },
    reset: (ref) => { if (!G.E) return 0; const L = ref ? [ref] : [...G.E.M.keys(), ...G.E.N.keys()]; for (const k of L) { const M = G.E.M.get(k), N = G.E.N.get(k); if (M) G.E.resetM(M); if (N) G.E.resetN(N); } save(); return L.length; },
    on, strike, arrow,
    stats: () => ({ building: G.bid, test: G.test, mechs: G.E?.M.size ?? 0, nodes: G.E?.N.size ?? 0, wires: G.E?.wires.length ?? 0, tickMs: Math.round(G.stats.tickMs * 1000) / 1000, refused: G.E?.refused ?? 0, pulses: G.pulses.slice(-10), log: G.E?.log.slice(-12) ?? [], applied: clone(G.applied) }),
    debug: { saveKey, save: () => ls.get(saveKey(), {}), weights: () => (G.weights ?? []).map((w) => ({ id: w.id, x: w.x, y: w.y, wt: w.wt })), poll: () => poll(), geom: (ref) => G.P.get(ref)?.g ?? null, rebuild: () => { build(); G.weights = weightsOf(); return G.E?.M.size ?? 0; } },
  };
  V.Mech = API;
})(typeof window !== "undefined" ? window : globalThis);
