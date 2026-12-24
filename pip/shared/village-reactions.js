// Reactive player actions (creator PLAN §30.6, phase C53.1): while an agent is in a state (or running a rule) near Pip,
// Pip gains an action ("Grab him!", "Shoo!", "Offer the shiny", "Pet", "Catch it") with a prompt on the dock like E's,
// an optional quick-time event (C24's engine, shared/village-scene-qte.js: Relaxed and Auto apply), Pip's animation (a
// C18 group or a C19 object action, or its stand-in until it's made) and a result that runs THROUGH the behaviour runtime
// (shared/village-behave.js: react()), never round it. The actions come compiled from "pip-behaviour" documents
// (tools/creator/shared/formats/behave.mjs: a document's and its templates' `actions`). Everything is cosy: nothing harms.
//   THE ENGINE (pure, no DOM; the Node tests use it): create({ behave, pip, qte, settings, hooks }) → R:
//       set(agentId, actions) · clear(agentId) · available() → the actions Pip has now (the nearest one per key) ·
//       press(key) (an action name: interact = E) · input(action, down) (the QTE's buttons) · tick(dt) · view() (what
//       the painter draws: C24's prompt) · prompts(out) (the dock's entries) · snapshot() · on("offer" | "start" |
//       "result", fn) · stats · log
//     Time comes only from tick(dt): the game feeds it the wall clock, the Test Arena its own clock (so a replay presses
//     the same keys at the same frames and gets the same results). One action at a time; each has its own cooldown.
//     While a QTE runs with hold on (a grab, a catch) the agent waits (grabbed) and Pip stands still.
//     The result: success → the action's result (interrupt / capture / calm / befriend / distract / trade / shoo, its
//     seconds and line); "Almost!" → the same, shorter (0.6×); a miss → its fail ({ state: "rush", line: "Ha! Too
//     slow!" }: let go in a hurry) or simply let go. A thing Pip gives (distract, trade) leaves his hands.
//   THE BRIDGE (a running game): install(game, { behave, drive, areaOf, hooks }) → game.reactions: the keys (by the
//     game's own bindings, captured before the game's own handler only while an action is up or a QTE runs), a click or
//     tap during a QTE, the dock (the game's ui.sync wrapped: the action first, any other E prompt after it), C24's
//     painter (game.sceneQte while the prompt is up: drawn over either look), Pip's animation (host.pipDo) and his
//     steering held during a grab. No hook in the game's files.
//   Village.Reactions = { create, install, KEYS }
// The game loads it with the farm's critters (CW1, C58: shared/village-critter-acts.js installs it over the meadow's and
// ambient life's runtimes: Catch it!, Shoo!, Pet); the Test Arena's game loads it too (the dev server adds it to ?arena=1
// pages) and the Node tests do. (CW1) an action may have cooldownAll (s: one cooldown for every agent's same action), a
// result.chance (0–1: a catch's own wriggle on top of the QTE, seeded by create({ seed })) and the host's hooks.allow.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const YS = 1.3, dist = (ax, ay, bx, by) => Math.hypot(bx - ax, (by - ay) * YS);
  const r2 = (v) => Math.round(v * 100) / 100;
  const KEYS = { interact: "E", attack: "J", talk: "V", drop: "Q" };
  const HOLDS = new Set(["interrupt", "capture"]);

  function create({ behave = null, pip = () => null, qte = () => V.SceneQte, settings = () => ({}), hooks = {}, seed = 1 } = {}) {
    let rs = seed >>> 0 || 1; const rnd = () => { rs = (rs + 0x6d2b79f5) >>> 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // (CW1: a catch's wriggle, seeded: a replay gets the same)
    const H = hooks, R = { t: 0, acts: new Map(), cd: new Map(), run: null, ev: new Map(), log: [], offered: new Set(), stats: { offers: 0, presses: 0, success: 0, partial: 0, fail: 0 } };
    const emit = (type, d) => { for (const fn of R.ev.get(type) ?? []) { try { fn(d); } catch (e) { console.warn("reactions: " + type, e); } } };
    const note = (m) => { R.log.push({ t: r2(R.t), m }); if (R.log.length > 60) R.log.shift(); };
    const set = (id, list) => { if (list?.length) R.acts.set(String(id), list.map((a) => ({ ...a }))); else R.acts.delete(String(id)); };
    const clear = (id) => { if (id == null) R.acts.clear(); else R.acts.delete(String(id)); };
    const B = () => (typeof behave === "function" ? behave() : behave);
    const posOf = (ag) => ag?.body?.get?.() ?? null;
    // does the action's "while" hold for this agent now?
    function whileOk(a, ag, p) {
      const w = a.while ?? {}, st = [w.state].flat().filter(Boolean);
      if (st.length && !st.includes(ag.state)) return false;
      if (w.rule) { const id = ag.cur?.r?.id ?? ""; if (!(id === w.rule || id.endsWith(":" + w.rule))) return false; }
      if (w.holding) { const h = p.holding; if (!h) return false; try { if (!(B()?.match?.(w.holding, { tags: h.tags ?? [h.kind] }) ?? (h.tags ?? []).includes(w.holding))) return false; } catch { return false; } }
      return true;
    }
    function available() {
      const Bh = B(), p = pip(); if (!Bh || !p || R.run) return [];
      const best = new Map();
      for (const [id, list] of R.acts) {
        const ag = Bh.agent(id), at = posOf(ag); if (!ag || !at || (at.area ?? "yard") !== (p.area ?? "yard")) continue;
        const d = dist(p.x, p.y, at.x, at.y);
        for (const a of list) {
          if ((R.cd.get(id + "|" + a.id) ?? -1) > R.t || (a.cooldownAll && (R.cd.get("*|" + a.id) ?? -1) > R.t)) continue;   // (CW1: cooldownAll, one for every agent's same action)
          if (H.allow && !H.allow(id, a)) continue;   // (CW1: the host's say: no catching while Biscuit is mid-chase)
          if (d > a.near || !whileOk(a, ag, p)) continue;
          const k = a.key ?? "interact", cur = best.get(k);
          if (!cur || d < cur.d || (d === cur.d && id < cur.agent)) best.set(k, { id: id + "|" + a.id, agent: id, label: ag.label, action: a, d: r2(d), x: at.x, y: at.y });
        }
      }
      const out = [...best.values()].sort((p0, q) => p0.d - q.d);
      for (const c of out) if (!R.offered.has(c.id)) { R.offered.add(c.id); R.stats.offers++; emit("offer", { id: c.id, agent: c.agent, prompt: c.action.prompt, t: R.t }); }
      for (const k of [...R.offered]) if (!out.some((c) => c.id === k)) R.offered.delete(k);
      return out;
    }
    function press(key = "interact") {
      if (R.run) return false;
      const c = available().find((q) => (q.action.key ?? "interact") === key); if (!c) return false;
      start(c); return true;
    }
    function start(c) {
      const a = c.action, Bh = B(), ag = Bh.agent(c.agent), Q = qte();
      R.stats.presses++;
      const run = { c, a, agent: c.agent, label: c.label, rule: ag?.cur?.r?.id ?? null, t: 0, q: null, P: null, view: null, res: null };
      R.run = run;
      H.pipAnim?.(a.anim, a.stand, c);
      if (a.qte && Q?.tune) {
        const st = { kind: a.qte.kind, label: a.qte.label || a.prompt, difficulty: a.qte.difficulty, ...a.qte }; if (a.qte.time != null && st.window == null) st.window = a.qte.time; delete st.time;
        const P = Q.tune(st, settings()), q = P ? Q.create(P, { aspect: H.aspect?.() ?? 1.6 }) : null;
        if (q) {
          run.q = q; run.P = P; run.view = { q, P, device: H.device?.() ?? "keyboard", glyph: (x) => (Q.glyph ? Q.glyph(H.game ?? null, x, run.view.device) : KEYS[x] ?? x), phase: "on", res: null, resT: 0, react: true };
          if (a.hold && ag) Bh.grab(c.agent, q.maxT + 1);
          H.cue?.("prompt"); note(`${c.label}: “${a.prompt}” (${P.kind})`);
        }
      }
      emit("start", { id: c.id, agent: c.agent, prompt: a.prompt, qte: run.P?.kind ?? null, t: R.t });
      if (!run.q) finish("success");
    }
    function finish(res) {
      const run = R.run; if (!run || run.res) return;
      const a = run.a, Bh = B(), ag = Bh?.agent(run.agent), p = pip(), at = posOf(ag);
      let r = res, wriggled = false;
      if (r !== "fail" && at && p && !a.hold && dist(p.x, p.y, at.x, at.y) > a.near * 3) r = "fail";   // (it got away while he tried)
      // (CW1) a catch has its own chance on top of the press: a Nice! holds it result.chance of the time, an Almost! half that
      if (r !== "fail" && Number.isFinite(+a.result?.chance) && +a.result.chance < 1 && rnd() >= +a.result.chance * (r === "partial" ? 0.5 : 1)) { r = "fail"; wriggled = true; }
      run.res = r; if (run.view) { run.view.phase = "result"; run.view.res = r; run.view.resT = 0; }
      const ok = r === "success" || r === "partial";
      let eff;
      if (ok) { eff = { ...a.result, rule: run.rule }; if (r === "partial" && eff.seconds) eff.seconds = r2(eff.seconds * 0.6); if (eff.effect === "distract" || eff.effect === "trade") eff.give = H.takeFromPip?.() ?? null; }
      else eff = a.fail ? { effect: a.fail.effect, state: a.fail.state ?? "idle", seconds: a.fail.seconds, line: a.fail.line, emote: a.fail.emote, mood: a.fail.mood ?? "happy", rule: run.rule } : { state: "idle" };
      if (wriggled && run.view) run.view.wriggled = true;
      if (ag) Bh.react(run.agent, eff);
      if (ok && a.result.pipLine) H.pipSay?.(a.result.pipLine);
      R.stats[r] = (R.stats[r] ?? 0) + 1;
      R.cd.set(run.agent + "|" + a.id, R.t + (a.cooldown ?? 2) + (ok ? +a.result.seconds || 0 : 0));
      if (a.cooldownAll) R.cd.set("*|" + a.id, R.t + +a.cooldownAll + (ok ? +a.result.seconds || 0 : 0));
      H.cue?.(r);
      note(`${run.label}: “${a.prompt}” → ${r === "success" ? "Nice!" : r === "partial" ? "Almost!" : wriggled ? "It wriggled free!" : "Whoops!"} (${eff.effect ?? eff.state})`);
      emit("result", { id: run.c.id, agent: run.agent, prompt: a.prompt, result: r, effect: eff.effect ?? eff.state, wriggled, t: R.t });
      if (!run.view) R.run = null;
    }
    const input = (action, down = true, pt = null) => { const run = R.run; if (!run?.q || run.res) return false; return run.q.input(action, down, pt); };
    function tick(dt = 1 / 60) {
      R.t = Math.round((R.t + dt) * 1e6) / 1e6;
      const run = R.run; if (!run) return;
      run.t += dt;
      if (run.q && !run.res) { run.q.tick(dt); if (run.q.done) finish(run.q.result); else if (run.t > run.q.maxT + 4) { run.q.finish("fail"); finish("fail"); } return; }
      if (run.view) { run.view.resT += dt; if (run.view.resT >= (qte()?.RESULT_SHOW ?? 0.9)) R.run = null; }
    }
    const view = () => R.run?.view ?? null;
    // the dock's entries (the game's ui.sync): the action Pip has now, its key and its words
    const prompts = () => available().map((c) => ({ id: "react:" + c.id, key: KEYS[c.action.key ?? "interact"] ?? "E", label: c.action.prompt, x: c.x, y: c.y, z: 40, react: true, onClick: () => press(c.action.key ?? "interact") }));
    function snapshot() {
      const run = R.run;
      return { t: R.t, agents: [...R.acts.keys()], available: available().map((c) => ({ id: c.id, agent: c.agent, label: c.label, prompt: c.action.prompt, key: c.action.key ?? "interact", d: c.d })),
        run: run ? { id: run.c.id, agent: run.agent, prompt: run.a.prompt, kind: run.P?.kind ?? null, t: r2(run.t), count: run.q?.count ?? null, phase: run.view?.phase ?? null, res: run.res } : null, stats: { ...R.stats }, log: R.log.slice(-8) };
    }
    return { set, clear, available, press, input, tick, view, prompts, snapshot, finish, on: (type, fn) => { (R.ev.get(type) ?? R.ev.set(type, new Set()).get(type)).add(fn); return () => R.ev.get(type)?.delete(fn); },
      get running() { return Boolean(R.run); }, get t() { return R.t; }, get stats() { return R.stats; }, get log() { return R.log; }, R };
  }

  // ---------------------------------------------------------------------------------------------- the bridge to a game
  function install(game, o = {}) {
    if (!game?.pc) return null;
    try { game.reactions?.stop?.(); } catch { /* */ }
    const pc = game.pc, Q = () => V.SceneQte, w = root, doc = root.document;
    const kindName = (k) => { const I = V.Inventory?.ITEMS?.[k]; return I?.name ? "the " + I.name.toLowerCase() : "the " + k; };
    const R = create({ seed: o.seed, behave: () => o.behave ?? game.behave, settings: () => Q()?.settingsOf?.(game) ?? {},
      pip: () => ({ id: "pip", x: pc.x, y: pc.y, dir: pc.dir, area: o.areaOf?.(pc.x, pc.y) ?? (pc.inside ? "f" + (game.house?.floor ?? 0) : "yard"), holding: pc.carrying ? { kind: pc.carrying.kind, tags: [pc.carrying.kind, ...(o.tagsOfKind?.(pc.carrying.kind) ?? [])], what: kindName(pc.carrying.kind) } : null }),
      hooks: {
        game, aspect: () => { const cv = doc?.querySelector?.("#stage canvas, canvas"); return cv?.width && cv?.height ? cv.width / cv.height : 1.6; },
        device: () => (game.input?.device === "gamepad" ? "gamepad" : game.input?.device === "mouse" ? "mouse" : "keyboard"),
        pipAnim: (anim, stand, c) => { const A = root.Pip?.Anims, id = anim && A?.get?.(anim) ? anim : stand; try { game.host?.pipFace?.(c.x, c.y); if (id && A?.get?.(id)) game.host?.pipDo?.(id, { x: c.x, y: c.y }); } catch (e) { console.warn("reactions: Pip's animation", e); } },
        pipSay: (t) => { try { pc.say?.(t, "happy"); } catch { /* */ } },
        takeFromPip: () => { const c = pc.carrying; if (!c) return null; const out = { id: "w:" + c.id, key: "item:" + c.kind, kind: c.kind, what: kindName(c.kind), tags: [c.kind, ...(o.tagsOfKind?.(c.kind) ?? [])] }; try { pc.carrying = null; c.held = false; game.world?.remove?.(c.id); } catch { /* */ } return out; },
        cue: (k) => { try { Q()?.cue?.(game, k === "partial" ? "partial" : k); } catch { /* */ } },
        ...(o.hooks ?? {}),
      } });
    // the painter: C24's prompt over the finished frame (game.sceneQte while it's up; a scene's own QTE wins)
    const paintOn = () => { const v = R.view(); if (v && (!game.sceneQte || game.sceneQte.react)) game.sceneQte = v; else if (!v && game.sceneQte?.react) game.sceneQte = null; };
    // the keys: by the game's own bindings, before the game's own handler, only while an action is up or a QTE runs
    const busy = () => !game.focused || game.story?.isOpen || game.cutscene?.playing || game.scenes?.playing || game.inventory?.isOpen;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const acts = Q()?.actionsOfKey?.(game, e.code) ?? Object.entries({ interact: ["KeyE"], attack: ["KeyJ"], talk: ["KeyV"], drop: ["KeyQ"] }).filter(([, L]) => L.includes(e.code)).map(([k]) => k);
      const run = R.R.run, down = e.type === "keydown";
      if (run?.q && !run.res) {
        if (e.code === "Escape") { if (down) { run.q.finish("fail"); R.finish("fail"); } } else if (!(down && e.repeat)) for (const a of acts) R.input(a, down);
        if (acts.length || e.code === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); }
        return;
      }
      if (run && acts.includes(run.a.key ?? "interact")) { e.preventDefault(); e.stopImmediatePropagation(); return; }   // (the result showing: that key stays ours a moment)
      if (!down || e.repeat || busy()) return;
      for (const a of acts) if (R.press(a)) { e.preventDefault(); e.stopImmediatePropagation(); paintOn(); return; }
    };
    const stage = doc?.getElementById?.("stage") ?? null;
    const onPtr = (e) => {
      const run = R.R.run; if (!run?.q || run.res || e.target?.closest?.("button, a, input, select")) return;
      const r = stage?.getBoundingClientRect?.(); if (r && !(e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)) return;
      if (e.type === "pointerdown") { R.input("*", true, r ? { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } : null); e.preventDefault(); e.stopPropagation(); } else R.input("*", false);
    };
    if (w.addEventListener) { w.addEventListener("keydown", onKey, true); w.addEventListener("keyup", onKey, true); w.addEventListener("pointerdown", onPtr, true); w.addEventListener("pointerup", onPtr, true); }
    // the dock: the game's ui.sync wrapped (the action first; another prompt on the same key waits behind it)
    const ui = game.ui, sync0 = ui?.sync;
    if (ui && sync0) ui.sync = function (bubbles, prompts, arrow) {
      let list = prompts ?? [];
      if (game.focused && !busy()) { const mine = R.prompts(); if (mine.length) list = [...mine, ...list.filter((q) => !mine.some((m) => m.key === q.key))]; }
      return sync0.call(this, bubbles, list, arrow);
    };
    // Pip stands still while he holds on (the game's own steer hook, as cutscenes walk him)
    const sc = game.scenes ?? (game.scenes = {}), steer0 = sc.steer;
    sc.steer = function (it) { steer0?.call(this, it); const run = R.R.run; if (run?.a?.hold && run.q && !run.res) { it.mx = 0; it.my = 0; it.run = false; it.any = false; it.attack = false; it.jump = false; it.dash = false; } };
    let raf = 0;
    const tick = (dt) => { R.tick(dt); paintOn(); };
    if (o.drive !== false && typeof requestAnimationFrame === "function") { let last = null; const loop = (ts) => { const dt = last == null ? 1 / 60 : Math.min(0.25, (ts - last) / 1000); last = ts; try { tick(dt); } catch (e) { console.warn("reactions", e); } raf = requestAnimationFrame(loop); }; raf = requestAnimationFrame(loop); }
    const api = Object.assign(Object.create(R), { tick, R: R.R, engine: R,
      stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (w.removeEventListener) { w.removeEventListener("keydown", onKey, true); w.removeEventListener("keyup", onKey, true); w.removeEventListener("pointerdown", onPtr, true); w.removeEventListener("pointerup", onPtr, true); } if (ui && sync0) ui.sync = sync0; sc.steer = steer0; if (game.sceneQte?.react) game.sceneQte = null; if (game.reactions === api) game.reactions = null; } });
    game.reactions = api;
    return api;
  }

  // ---- the dev console (devconsole.js reads Village.DevCommands): react [list | stats | press]
  (V.DevCommands ??= []).push((cmd, { ok, dim, game: G }) => {
    cmd("react", { help: "react [list | stats | press] — the player actions Pip has near the creatures and the cast (creator C53)", run(a) {
      const Rx = G?.reactions; if (!Rx) return [dim("no player actions here: the Test Arena runs them (a creature, or a character with Rules)")];
      const sub = (a[0] ?? "list").toLowerCase(), sn = Rx.snapshot();
      if (sub === "stats") { const s = sn.stats; return [ok(`${sn.agents.length} with actions · ${s.offers} offered · ${s.presses} pressed · ${s.success} Nice! · ${s.partial} Almost! · ${s.fail} Whoops!`)]; }
      if (sub === "press") return [Rx.press("interact") ? ok("pressed") : dim("nothing to press here")];
      return sn.available.length ? sn.available.map((c) => ok(`${KEYS[c.key] ?? c.key}: ${c.prompt} (${c.label}, ${c.d} px)`)) : [dim(sn.run ? `running: ${sn.run.prompt}` : "no action near Pip right now")];
    } });
  });

  const Reactions = { create, install, KEYS };
  V.Reactions = Reactions;
  if (typeof module !== "undefined" && module.exports) module.exports = Reactions;
})(typeof window !== "undefined" ? window : globalThis);
