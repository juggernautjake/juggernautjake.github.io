// Pip's Homestead: quick-time events in cutscenes (creator PLAN §21.7, phase C24). A "qte" step (the kinds, their
// arguments, the difficulty presets and the player's modes are in the ONE step table, shared/village-scene-steps.js)
// becomes a little task with a prompt in Pip's look; its result (success, partial = "almost", fail) picks the arm of
// steps the scene follows. Three layers, each usable on its own:
//   · THE ENGINE (pure, no DOM, Node tests use it): tune(step, settings) → the resolved task (difficulty preset × the
//     player's Relaxed / longer windows / hold-instead-of-mash); create(P) → q with q.input(action, down), q.click(x, y),
//     q.steer(dx, dy, dt), q.tick(dt), q.done, q.result. Time comes only from tick(dt): the scene player feeds it the
//     WALL CLOCK (a hitch over ¼ s let go), so a slow frame never eats a window and never turns into slow motion. Every
//     kind ends by itself (q.maxT): a QTE can never hang a scene.
//   · THE RUNTIME (the game): run(game, c, step, o) is the generator the scene player's RUN.qte yields to. Input BY
//     ACTION NAME through the game's own bindings (game.input.bindings: keyboard codes per action, the controller's
//     button numbers), so remapped keys and controllers just work and the prompt shows the player's own button; the
//     Gamepad API polled each frame; the mouse or touch (a click / tap anywhere is the button; the target kind is
//     clicked); Esc on a prompt takes its default arm (closing a box never exits the game); Auto succeeds on its own.
//   · THE PAINTER: paint(game, canvas) over the finished frame in both styles (village-scene-fx.js's post calls it),
//     and drawPrompt(ctx, W, H, view, { flat, reduce }) for the Scenes workspace's preview. Whole pixels at the game's
//     own resolution, the 3×5 pixel font: a parchment label, a carved wooden key with the player's button, a
//     quilt-stitch ring whose stitches vanish as time runs out, the pie-crust meter (mash), the honey jar (hold), the
//     clothesline of beats (timed taps), the signpost (directions), the crayon bullseye (target), the needle dial;
//     "Nice!" with a sparkle, "Almost!", "Whoops!" with a comic puff. Flat colours in the 2D look; no bounce, pulse or
//     sparkle with reduced motion; shapes and words, never colour alone; a screen-reader line says each prompt.
//   Village.SceneQte = { tune, create, run, paint, drawPrompt, settingsOf, glyph, KINDS, aim }
(function (root, factory) {
  "use strict";
  const SS = (root && root.Village && root.Village.SceneSteps) || (typeof require === "function" ? require("./village-scene-steps.js") : null);
  const api = factory(SS, root);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) { const V = root.Village = root.Village || {}; V.SceneQte = api; }
})(typeof window !== "undefined" ? window : typeof globalThis !== "undefined" ? globalThis : null, function (SS, root) {
  "use strict";
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r2 = (v) => Math.round(v * 100) / 100;
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  const KINDS = SS.QTE, DIFF = SS.QTE_DIFFICULTY, MODES = SS.QTE_MODES, DIRS = SS.QTE_DIRS;
  const LEAD = 1.0;          // sequence: the first beat reaches the peg this long after the prompt shows
  const AUTO_AT = 0.8;       // Auto: the prompt shows this long, then succeeds
  const RESULT_SHOW = 0.9;   // "Nice!" / "Almost!" / "Whoops!" stay this long (wall clock)
  const SHORT = { press: "Now!", mash: "Mash it!", hold: "Hold it!", sequence: "In time!", direction: "This way!", target: "Aim!", needle: "Steady..." };   // (a label when the author gives none)

  // ---------------------------------------------------------------------------------------------- settings and tuning
  // the player's settings (game.settings, saved as "pip-village-settings"; Dayspring's Esc menu writes the same keys)
  function settingsOf(game) {
    const s = game?.settings ?? {};
    return { mode: MODES[s.qte] ? s.qte : "normal", hold: Boolean(s.qteHold), long: Boolean(s.qteLong), sound: s.qteSound !== false };
  }
  // a step + the settings → the resolved task P (every number final; the engine reads only P)
  function tune(step, set = {}) {
    const K = KINDS[step?.kind]; if (!K) return null;
    const P = { kind: step.kind, from: step.kind, label: step.label || SHORT[step.kind], difficulty: DIFF[step.difficulty] ? step.difficulty : "gentle", mode: MODES[set.mode] ? set.mode : "normal" };
    for (const [k, d] of Object.entries(K.args)) P[k] = JSON.parse(JSON.stringify(step[k] ?? d));
    if (step.kind === "sequence" || step.kind === "direction") P.partial = step.partial ?? null;
    if (step.kind === "hold" && step.zone != null) P.zone = step.zone; else if (step.kind === "hold") P.zone = null;
    const D = DIFF[P.difficulty], M = P.mode === "relaxed" ? MODES.relaxed.scale : {};
    const f = (k) => (D[k] ?? 1) * (M[k] ?? 1) * (set.long && k === "window" ? 1.5 : 1) * (set.long && k === "tol" ? 1.25 : 1);
    if (P.window != null) P.window = r2(clamp(P.window * f("window"), 0.6, 30));
    if (P.grace != null) P.grace = r2(P.grace * f("window"));
    switch (P.kind) {
      case "mash": P.goal = Math.max(2, Math.round(P.goal * f("goal"))); P.partial = clamp(Math.round(P.partial * f("goal")), 1, P.goal - 1); break;
      case "hold":
        if (P.zone) { const c = (P.zone[0] + P.zone[1]) / 2, w = (P.zone[1] - P.zone[0]) / 2 * f("zone"); P.zone = [r2(Math.max(0.1, c - w)), r2(c + w)]; P.hold = P.zone[1]; }
        else P.hold = r2(clamp(P.hold * f("goal"), 0.3, P.window * 0.85));
        break;
      case "sequence": {
        const beat = P.beat / f("speed");
        P.beats = P.beats.map((b, i) => (typeof b === "string" ? { action: b, at: r2(LEAD + i * beat) } : { action: b.action, at: r2(LEAD + b.at / f("speed")) }));
        P.tol = r2(clamp(P.tol * f("tol"), 0.08, 0.6)); P.beat = r2(beat);
        P.window = r2(P.beats[P.beats.length - 1].at + P.tol + 0.35);
        P.partial = P.partial ?? Math.ceil(P.beats.length / 2);
        break;
      }
      case "direction": P.partial = P.partial ?? Math.ceil(P.dirs.length / 2); break;
      case "target": P.speed = r2(P.speed * f("speed")); P.size = r2(clamp(P.size * f("size"), 0.03, 0.3)); P.hits = Math.max(1, P.hits); break;
      case "needle": P.speed = r2(P.speed * f("speed")); P.zone = r2(clamp(P.zone * f("zone"), 0.05, 0.9)); break;
    }
    // hold instead of mash (the player's setting): the same goal as a steady hold
    if (P.kind === "mash" && set.hold) { const share = P.partial / P.goal; Object.assign(P, { kind: "hold", hold: r2(clamp(P.window * 0.4, 0.6, 2)), partial: r2(share), zone: null, fromMash: true }); delete P.goal; }
    P.auto = P.mode === "auto";
    P.loose = P.difficulty === "gentle" || P.mode === "relaxed";   // (wrong buttons ignored)
    return P;
  }

  // ---------------------------------------------------------------------------------------------- the engine
  const tri = (u) => { const m = ((u % 2) + 2) % 2; return m <= 1 ? m : 2 - m; };
  function pathAt(path, speed, t) {
    if (!path?.length) return { x: 0.5, y: 0.45 };
    if (path.length === 1) return { x: path[0].x + Math.cos(t * 2.1) * 0.04, y: path[0].y + Math.sin(t * 2.9) * 0.03 };
    const seg = []; let L = 0;
    for (let i = 1; i < path.length; i++) { const d = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y); seg.push(d); L += d; }
    if (L <= 0) return { ...path[0] };
    let s = tri(t * speed / L) * L;
    for (let i = 0; i < seg.length; i++) { if (s <= seg[i] || i === seg.length - 1) { const k = seg[i] ? clamp(s / seg[i], 0, 1) : 0; return { x: path[i].x + (path[i + 1].x - path[i].x) * k, y: path[i].y + (path[i + 1].y - path[i].y) * k }; } s -= seg[i]; }
    return { ...path[path.length - 1] };
  }
  function create(P, o = {}) {
    const aspect = o.aspect ?? 1.6;
    const q = { P, kind: P.kind, t: 0, done: false, result: null, endT: null, count: 0, down: new Set(), hp: 0, run: 0, i: 0, hits: 0, misses: 0, marks: [], near: false, bump: -9, aim: { x: 0.5, y: 0.5 }, shots: [], stop: null, wrong: -9, log: [] };
    q.beats = P.kind === "sequence" ? P.beats.map((b) => ({ ...b, hit: null })) : null;
    q.maxT = P.auto ? AUTO_AT : P.kind === "press" ? P.window + P.grace : P.window;
    const finish = (r) => { if (q.done) return; q.done = true; q.result = r; q.endT = q.t; q.log.push(r2(q.t) + " " + r); };
    q.finish = finish;
    const judge = () => {   // the time is up
      switch (q.kind) {
        case "press": return finish("fail");
        case "mash": return finish(q.count >= P.goal ? "success" : q.count >= P.partial ? "partial" : "fail");
        case "hold": if (P.zone) return q.down.size && q.run > 0 ? release() : finish("fail"); return finish(q.hp >= P.hold ? "success" : q.hp / P.hold >= P.partial ? "partial" : "fail");
        case "sequence": { for (const b of q.beats) if (b.hit == null) b.hit = false; const h = q.beats.filter((b) => b.hit).length; return finish(h === q.beats.length ? "success" : h >= P.partial ? "partial" : "fail"); }
        case "direction": { const h = q.marks.filter(Boolean).length; return finish(h === P.dirs.length ? "success" : h >= P.partial ? "partial" : "fail"); }
        case "target": return finish(q.hits >= P.hits ? "success" : q.hits > 0 || q.near ? "partial" : "fail");
        case "needle": return finish("fail");
      }
      return finish("fail");
    };
    // hold with a zone: judged on letting go (too early a slip is forgiven: the jar empties and you try again)
    const release = () => {
      const h = q.run, [a, b] = P.zone; q.run = 0;
      if (h >= a && h <= b) return finish("success");
      if (h >= a - 0.3 && h <= b + 0.3) return finish("partial");
      if (h < a * 0.5 && q.t < P.window) { q.slip = q.t; return null; }
      return finish("fail");
    };
    const tgtAt = (t) => pathAt(P.path, P.speed, t);
    q.target = () => tgtAt(q.t);
    q.needle = () => (q.stop != null ? q.stop : tri(q.t * P.speed * 2));
    const shoot = (x, y) => {
      const T = tgtAt(q.t), d = Math.hypot((x - T.x) * aspect, y - T.y);
      q.shots.push({ x, y, t: q.t, hit: d <= P.size });
      if (q.shots.length > 6) q.shots.shift();
      if (d <= P.size) { q.hits++; q.bump = q.t; if (q.hits >= P.hits) finish("success"); }
      else if (d <= P.size * 2.2) q.near = true;
    };
    // a button by its action name went down (true) or up (false); "*" is a click / tap (whatever the task wants)
    q.input = (a, down = true, pt = null) => {
      if (q.done || P.auto) return false;
      const was = q.down.has(a);
      if (down) q.down.add(a); else q.down.delete(a);
      if (q.kind === "hold") {
        const mine = a === P.action || a === "*";
        if (!mine) return false;
        if (!down && was && P.zone) { release(); return true; }
        return true;
      }
      if (!down || was) return false;   // (only fresh presses count from here)
      switch (q.kind) {
        case "press": if (a !== P.action && a !== "*") { q.wrong = q.t; return false; } finish(q.t <= P.window ? "success" : "partial"); return true;
        case "mash": if (a !== P.action && a !== "*") return false; q.count++; q.bump = q.t; if (q.count >= P.goal) finish("success"); return true;
        case "sequence": {
          const open = q.beats.filter((b) => b.hit == null);
          const b = open.find((x) => Math.abs(x.at - q.t) <= P.tol && (a === "*" || x.action === a));
          if (b) { b.hit = true; b.dt = r2(q.t - b.at); q.bump = q.t; }
          else if (!P.loose) { const n = open.find((x) => x.at - q.t <= P.tol * 2); if (n) n.hit = false; q.wrong = q.t; }
          else q.wrong = q.t;
          if (q.beats.every((x) => x.hit != null)) judge();
          return Boolean(b);
        }
        case "direction": {
          let d = a;
          if (a === "*" && pt) { const dx = (pt.x - 0.5) * aspect, dy = pt.y - 0.5; d = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? "left" : "right") : (dy < 0 ? "up" : "down"); }
          if (!DIRS.includes(d)) return false;
          if (d === P.dirs[q.i]) { q.marks[q.i] = true; q.i++; q.bump = q.t; }
          else if (!P.loose) { q.marks[q.i] = false; q.i++; q.wrong = q.t; }
          else { q.wrong = q.t; return false; }
          if (q.i >= P.dirs.length) judge();
          return true;
        }
        case "target": if (a === "*" && pt) { shoot(pt.x, pt.y); return true; } if (a !== P.action) return false; shoot(q.aim.x, q.aim.y); return true;
        case "needle": {
          if (a !== P.action && a !== "*") return false;
          const p = q.needle(), d = Math.abs(p - P.at); q.stop = p;
          finish(d <= P.zone / 2 ? "success" : d <= P.zone ? "partial" : "fail");
          return true;
        }
      }
      return false;
    };
    q.click = (x, y) => q.input("*", true, { x, y }) && (q.input("*", false), true);
    q.steer = (dx, dy, dt) => { if (q.kind !== "target" || q.done) return; q.aim.x = clamp(q.aim.x + dx * dt * 0.55 / aspect, 0, 1); q.aim.y = clamp(q.aim.y + dy * dt * 0.55, 0, 1); };
    q.tick = (dt) => {
      if (q.done) return;
      q.t += Math.max(0, dt);
      if (P.auto) { if (q.t >= AUTO_AT) { if (q.kind === "mash") q.count = P.goal; if (q.kind === "hold") q.hp = P.hold; finish("success"); } return; }
      if (q.kind === "hold") {
        const held = q.down.has(P.action) || q.down.has("*");
        if (held) { q.hp += dt; q.run += dt; } else if (!P.zone) q.run = 0;
        if (!P.zone && q.hp >= P.hold) return finish("success");
        if (P.zone && held && q.run > P.zone[1] + 0.6) return finish("fail");   // (the jar overflows)
      }
      if (q.kind === "sequence") { for (const b of q.beats) if (b.hit == null && q.t > b.at + P.tol) b.hit = false; if (q.beats.every((b) => b.hit != null)) return judge(); }
      if (q.t >= q.maxT) judge();
    };
    q.left = () => clamp(1 - q.t / Math.max(0.01, q.kind === "press" ? P.window : q.maxT), 0, 1);
    return q;
  }

  // ---------------------------------------------------------------------------------------------- the player's buttons
  const NAMES = { Space: "Space", ShiftLeft: "Shift", ShiftRight: "Shift", Escape: "Esc", Enter: "Enter", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
  const keyName = (code) => root?.Pip?.Input?.keyName?.(code) ?? NAMES[code] ?? String(code).replace(/^Key|^Digit/, "");
  const PAD = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "LS", "RS", "↑", "↓", "←", "→"];
  const ARROW = { up: "↑", down: "↓", left: "←", right: "→" };
  // (the game's own bindings; where there's no game, the editor's preview, the defaults of engine/input.js)
  const DEF_BIND = { keyboard: { up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"], jump: ["Space"], attack: ["KeyJ"], dash: ["KeyK"], interact: ["KeyE"], drop: ["KeyQ"], talk: ["KeyV"] },
    gamepad: { jump: 0, interact: 1, attack: 2, emote: 3, up: 12, down: 13, left: 14, right: 15, deadzone: 0.22 } };
  const bindingsOf = (game) => game?.input?.bindings ?? root?.Pip?.Input?.DEFAULTS ?? DEF_BIND;
  // the button to show for an action on the device in use (the player's OWN binding: remapped keys show as remapped)
  function glyph(game, action, device = "keyboard") {
    const B = bindingsOf(game);
    if (device === "gamepad") { if (ARROW[action]) return ARROW[action]; const i = B.gamepad?.[action]; return Number.isInteger(i) ? PAD[i] ?? "B" + i : "A"; }
    if (device === "touch") return ARROW[action] ?? "Tap";
    if (device === "mouse") return ARROW[action] ?? "Click";
    if (ARROW[action]) { const k = B.keyboard?.[action]?.[0]; return k ? keyName(k) : ARROW[action]; }
    const k = B.keyboard?.[action]?.[0]; return k ? keyName(k) : action;
  }
  // the actions a key is bound to (the game's own keyboard bindings, read live: a remap takes effect at once)
  function actionsOfKey(game, code) { const K = bindingsOf(game).keyboard ?? {}; return Object.keys(K).filter((a) => Array.isArray(K[a]) && K[a].includes(code)); }

  // ---------------------------------------------------------------------------------------------- sounds (the cutscene bus: heard while the farm is hushed)
  function cue(game, kind) {
    const au = game?.audio; if (!au?.tone) return;
    let R = null; try { R = au.raw?.(); } catch { /* */ } if (!R?.cut) return;
    const t = (f0, dur, vol, delay = 0, type = "triangle", f1 = null) => { try { au.tone({ type, f0, f1, dur, vol, delay, bus: R.cut, attack: 0.004 }); } catch { /* */ } };
    switch (kind) {
      case "prompt": t(784, 0.09, 0.05); t(1047, 0.12, 0.05, 0.09); break;
      case "tap": t(620 + Math.random() * 60, 0.05, 0.035, 0, "square"); break;
      case "success": [523, 659, 784, 1047].forEach((f, i) => t(f, 0.14, 0.05, i * 0.07)); break;
      case "partial": t(659, 0.12, 0.05); t(587, 0.18, 0.05, 0.12); break;
      case "fail": t(392, 0.32, 0.06, 0, "triangle", 196); t(150, 0.12, 0.04, 0.3, "sine"); break;
      case "retry": t(587, 0.1, 0.04); t(587, 0.1, 0.04, 0.15); break;
    }
  }

  // ---------------------------------------------------------------------------------------------- the runtime
  const PAD_ACTS = ["jump", "interact", "attack", "emote"];
  function padOf() { try { return [...(root?.navigator?.getGamepads?.() ?? [])].find(Boolean) ?? null; } catch { return null; } }
  // one frame of the controller: fresh button presses → actions (by the bindings' button numbers), the stick and the
  // d-pad → directions (with a little hysteresis), the stick's tilt → the target's reticle
  function pollPad(R, game, dt) {
    const gp = padOf(); if (!gp) return;
    const G = bindingsOf(game).gamepad ?? {}, prev = R.padPrev, b = (i) => Boolean(gp.buttons?.[i]?.pressed);
    const now = {};
    for (const a of PAD_ACTS) if (Number.isInteger(G[a])) now[a] = b(G[a]);
    const ax = gp.axes?.[0] ?? 0, ay = gp.axes?.[1] ?? 0, th = (v, was) => (was ? Math.abs(v) > 0.35 : Math.abs(v) > 0.6);
    now.left = b(G.left ?? 14) || (ax < 0 && th(ax, prev.left)); now.right = b(G.right ?? 15) || (ax > 0 && th(ax, prev.right));
    now.up = b(G.up ?? 12) || (ay < 0 && th(ay, prev.up)); now.down = b(G.down ?? 13) || (ay > 0 && th(ay, prev.down));
    let any = false;
    for (const [a, on] of Object.entries(now)) { if (on !== Boolean(prev[a])) { R.q.input(a, on); if (on) { any = true; if (!DIRS.includes(a) || R.q.kind === "direction") R.tap(); } } prev[a] = on; }
    const dz = G.deadzone ?? 0.22, mag = Math.hypot(ax, ay);
    if (mag > dz) { R.q.steer(ax, ay, dt); any = true; }
    if (any || mag > dz) R.device = "gamepad";
  }
  // the generator RUN.qte yields to (c: the scene player's run; o: { log, note }) → the result
  function* run(game, c, s, o = {}) {
    const log = o.log ?? (() => {}), set = settingsOf(game), P = tune(s, set);
    const def = s.default ?? "success";
    if (!P) { log(`${c?.id}: no QTE kind "${s.kind}"`, "warn"); return def; }
    if (c?.ff) return def;
    const overlay = game.overlay, stage = overlay?.parentElement ?? null, cv = stage?.querySelector?.("canvas") ?? null;
    const aspect = cv?.width && cv?.height ? cv.width / cv.height : 1.6;
    const q = create(P, { aspect });
    const dev0 = game.input?.device;
    const R = { q, P, s, set, device: dev0 === "gamepad" ? "gamepad" : dev0 === "mouse" ? "mouse" : "keyboard", phase: o.note ? "note" : "on", note: o.note ?? null, noteT: 0, res: null, resT: 0, padPrev: {}, keys: new Set(), esc: false, started: Date.now(), sound: set.sound };
    R.glyph = (a) => glyph(game, a, R.device);
    R.tap = () => { if (R.sound && (q.kind === "mash" || q.kind === "sequence" || q.kind === "direction")) cue(game, "tap"); };
    // the keyboard (the scene player hands the keys here while a prompt is up): by the game's bindings
    R.key = (e) => {
      const down = e.type === "keydown";
      if (e.code === "Escape") { if (down && !e.repeat) R.esc = true; return true; }
      if (down && e.repeat) return true;
      R.device = "keyboard";
      for (const a of actionsOfKey(game, e.code)) {
        if (DIRS.includes(a)) { if (down) R.keys.add(a); else R.keys.delete(a); }
        if (R.phase === "on" && q.input(a, down) && down) R.tap();
      }
      return true;
    };
    // the mouse and touch: a click / tap is the button (the target: where it lands); held for a hold
    const frac = (e) => { const r = (cv ?? stage)?.getBoundingClientRect?.(); return r && r.width ? { x: clamp((e.clientX - r.left) / r.width, 0, 1), y: clamp((e.clientY - r.top) / r.height, 0, 1) } : { x: 0.5, y: 0.5 }; };
    const inStage = (e) => { const r = stage?.getBoundingClientRect?.(); return r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
    const onPtr = (e) => {
      if (R.phase !== "on" || !inStage(e) || e.target?.closest?.("button, a, input, select, .pm, .scn-choice")) return;
      if (e.type === "pointerdown") { R.device = e.pointerType === "touch" ? "touch" : "mouse"; const pt = frac(e); if (q.kind === "target") q.click(pt.x, pt.y); else if (q.input("*", true, pt)) R.tap(); e.preventDefault(); e.stopPropagation(); }
      else if (e.type === "pointerup") q.input("*", false);
    };
    const doc = root?.document;
    if (doc) { doc.addEventListener("pointerdown", onPtr, true); doc.addEventListener("pointerup", onPtr, true); }
    // a line for screen readers: what to do, then how it went
    if (overlay && doc) { R.sr = doc.createElement("div"); R.sr.className = "scn-qte-sr"; R.sr.setAttribute("role", "status"); R.sr.setAttribute("aria-live", "assertive"); R.sr.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap"; overlay.appendChild(R.sr); }
    const say = (t) => { if (R.sr) R.sr.textContent = t; };
    game.sceneQte = R; if (c) c.qte = R;
    try {
      // a retry: "Try again!" first
      if (R.phase === "note") { if (R.sound) cue(game, "retry"); say(R.note); while (R.noteT < 0.8) { if (c?.ff) return def; R.noteT += (yield) ?? 0; } R.phase = "on"; }
      if (R.sound) cue(game, "prompt");
      say(`Quick-time event: ${P.label}. ${instruction(R)}${P.auto ? " (Auto: it does itself.)" : ""}`);
      let wall = 0;
      for (;;) {
        if (c?.ff) return def;
        const dt = (yield) ?? 0; wall += dt;
        if (c?.ff) return def;
        if (R.esc) { q.finish(def); q.esc = true; log(`${c?.id}: QTE ${s.id ?? ""} closed with Esc: the ${def} arm`); break; }
        pollPad(R, game, dt);
        if (R.keys.size && q.kind === "target") q.steer((R.keys.has("right") ? 1 : 0) - (R.keys.has("left") ? 1 : 0), (R.keys.has("down") ? 1 : 0) - (R.keys.has("up") ? 1 : 0), dt);
        q.tick(dt);
        if (q.done) break;
        if (wall > q.maxT + 4) { log(`${c?.id}: QTE ${s.id ?? ""} ran out (carried on with ${def})`, "warn"); if (c) c.timeouts = (c.timeouts ?? 0) + 1; q.finish(def); break; }
      }
      R.phase = "result"; R.res = q.result; R.resT = 0;
      if (R.sound) cue(game, q.result);
      say(q.result === "success" ? "Nice!" : q.result === "partial" ? "Almost!" : "Whoops!");
      while (R.resT < RESULT_SHOW) { if (c?.ff) break; R.resT += (yield) ?? 0; }
      return q.result;
    } finally {
      if (doc) { doc.removeEventListener("pointerdown", onPtr, true); doc.removeEventListener("pointerup", onPtr, true); }
      if (c && c.qte === R) c.qte = null;
      if (game.sceneQte === R) game.sceneQte = null;
      R.sr?.remove?.();
    }
  }
  function instruction(R) {
    const P = R.P, g = (a) => R.glyph(a);
    switch (P.kind) {
      case "press": return `Press ${g(P.action)}.`;
      case "mash": return `Press ${g(P.action)} again and again: ${P.goal} times.`;
      case "hold": return P.zone ? `Hold ${g(P.action)} and let go in the marked part of the jar.` : `Hold ${g(P.action)} until the jar is full.`;
      case "sequence": return `Tap in time: ${P.beats.map((b) => g(b.action)).join(", ")}.`;
      case "direction": return `Push ${P.dirs.join(", ")}.`;
      case "target": return R.device === "mouse" || R.device === "touch" ? "Click the bullseye." : `Move the reticle onto the bullseye and press ${g(P.action)}.`;
      case "needle": return `Press ${g(P.action)} when the needle is in the sweet spot.`;
    }
    return "";
  }

  // ---------------------------------------------------------------------------------------------- the painter
  const FONT = {};
  ("A010101111101101B110101110101110C011100100100011D110101101101110E111100110100111F111100110100100G011100101101011H101101111101101I111010010010111J001001001101010K101101110101101L100100100100111M101111111101101N110101101101101O010101101101010P110101110100100Q010101101110011R110101110101101S011100010001110T111010010010010U101101101101111V101101101101010W101101111111101X101101010101101Y101101010010010Z111001010100111"
    + "0111101101101111101011001001011121100010101001113110001010001110410110111100100151111001100011106011100111101111711100101001001081111011111011119111101111001110 000000000000000-000000111000000+000010111010000/001001010100100!010010010000010?110001010000010.000000000000010:000010000010000'010010000000000,000000000010100").replace(/(.)([01]{15})/g, (_, ch, b) => { FONT[ch] = b; return ""; });
  const textW = (str, s = 1) => Math.max(0, String(str).length * 4 * s - s);
  function text(g, str, x, y, col, s = 1, shadow = null) {
    x = Math.round(x); y = Math.round(y);
    const draw = (ox, oy, c) => { g.fillStyle = c; let cx = x + ox; for (const ch of String(str).toUpperCase()) { const gl = FONT[ch] ?? FONT["?"]; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (gl[j * 3 + i] === "1") g.fillRect(cx + i * s, y + oy + j * s, s, s); cx += 4 * s; } };
    if (shadow) { draw(s, 0, shadow); draw(-s, 0, shadow); draw(0, s, shadow); draw(0, -s, shadow); draw(s, s, shadow); }
    draw(0, 0, col);
  }
  const C = {
    ink: "#3a2a1c", parch: "#f4e9cf", parchEdge: "#7a5a36", parchShade: "#e2d2ae",
    wood: "#b98446", woodHi: "#e0b070", woodLo: "#7a4e26", woodLine: "#3a2416", woodTop: "#cf9a58",
    thread: "#fff6e0", threadDim: "#8a7350", crust: "#e0a860", crustLo: "#9a6430", cherry: "#c43c46", cherryHi: "#e8707a", pan: "#5a4a40",
    honey: "#f0a828", honeyHi: "#ffd27a", glass: "#d8ecf4", glassLine: "#4f7080", lid: "#c83c3c",
    post: "#7a4e26", sign: "#c99252", rope: "#d8c8a8", peg: "#a8743c",
    red: "#d23c3c", white: "#fbf3e2", good: "#6ac05a", warn: "#ffd27a", bad: "#ff8a5a", dark: "#1d1630", gold: "#ffd27a",
  };
  // a filled pixel rectangle (whole pixels)
  const R0 = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(0, Math.round(w)), Math.max(0, Math.round(h))); };
  // a pixel disc / ring (midpoint style, whole pixels)
  function disc(g, cx, cy, r, c) { g.fillStyle = c; cx = Math.round(cx); cy = Math.round(cy); for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y + r * 0.8)); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); } }
  function ring(g, cx, cy, r, c, wob = 0, seed = 1) { g.fillStyle = c; const n = Math.max(24, Math.round(r * 6.5)); let last = ""; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = r + (wob ? Math.round(Math.sin(a * 3 + seed) * wob) : 0), x = Math.round(cx + Math.cos(a) * rr), y = Math.round(cy + Math.sin(a) * rr), k = x + "," + y; if (k !== last) g.fillRect(x, y, 1, 1); last = k; } }
  function arrow(g, dir, cx, cy, s, col) {
    // a little blocky arrow pointing dir, centred on cx, cy (s: pixel scale)
    const P = []; ["...#...", "..###..", ".#####.", "#######", "..###..", "..###..", "..###.."].forEach((row, y) => [...row].forEach((ch, x) => { if (ch === "#") P.push([x - 3, y - 3]); }));
    const rot = { up: (x, y) => [x, y], down: (x, y) => [x, -y], left: (x, y) => [y, x], right: (x, y) => [-y, x] }[dir] ?? ((x, y) => [x, y]);
    g.fillStyle = col; for (const [x, y] of P) { const [a, b] = rot(x, y); g.fillRect(Math.round(cx + a * s), Math.round(cy + b * s), s, s); }
  }
  // the carved wooden key with a glyph (the player's own button); w is its width; returns its box
  function key(g, cx, cy, glyphTxt, u, o) {
    const isArrow = /^[↑↓←→]$/.test(glyphTxt), tw = isArrow ? 5 * u : textW(glyphTxt, u), w = Math.max(11 * u, tw + 7 * u), h = 11 * u, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2) + (o.press ? u : 0);
    if (!o.flat) R0(g, x + u, y + h, w - u, u * (o.press ? 1 : 2), C.dark);                       // its shadow (3D look)
    R0(g, x, y + u, w, h - u, C.woodLine); R0(g, x + u, y, w - 2 * u, h, C.woodLine);              // the outline (rounded corners)
    R0(g, x + u, y + u, w - 2 * u, h - 2 * u, C.wood);                                               // the face
    if (!o.flat) { R0(g, x + u, y + u, w - 2 * u, u, C.woodHi); R0(g, x + u, y + h - 2 * u, w - 2 * u, u, C.woodLo); R0(g, x + 2 * u, y + 3 * u, u, u, C.woodTop); R0(g, x + w - 4 * u, y + h - 4 * u, 2 * u, u, C.woodTop); }   // light, shade and the grain
    const gy = y + Math.round((h - 5 * u) / 2);
    if (isArrow) arrow(g, { "↑": "up", "↓": "down", "←": "left", "→": "right" }[glyphTxt], cx, cy + (o.press ? u : 0), u, C.ink);
    else text(g, glyphTxt, Math.round(cx - tw / 2), gy, C.ink, u);
    return { x, y, w, h };
  }
  // the quilt-stitch ring: stitches all round, the ones for the time gone pulled out (holes left in the 3D look)
  function stitches(g, cx, cy, r, left, u, o) {
    const n = 20;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + i / n * Math.PI * 2, on = i / n < left - 1e-6;
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (on) { const dx = Math.round(-Math.sin(a) * u), dy = Math.round(Math.cos(a) * u); if (!o.flat) R0(g, x + u, y + u, u, u, C.dark); R0(g, x, y, u, u, C.thread); R0(g, x + dx, y + dy, u, u, C.thread); }
      else if (!o.flat) R0(g, x, y, u, u, C.threadDim);
    }
  }
  function label(g, cx, y, str, u, o) {
    const tw = textW(str, u), w = tw + 8 * u, h = 9 * u, x = Math.round(cx - w / 2);
    R0(g, x, y + u, w, h - 2 * u, C.parchEdge); R0(g, x + u, y, w - 2 * u, h, C.parchEdge);
    R0(g, x + u, y + u, w - 2 * u, h - 2 * u, C.parch);
    if (!o.flat) { R0(g, x + u, y + h - 2 * u, w - 2 * u, u, C.parchShade); R0(g, x + 2 * u, y + h, w - 3 * u, u, C.dark); }
    text(g, str, x + 4 * u, y + 2 * u, C.ink, u);
    return { x, y, w, h };
  }
  function meter(g, cx, y, frac, mark, u, o) {   // the pie-crust meter: a crust edge, the cherry filling rising
    const w = 46 * u, h = 7 * u, x = Math.round(cx - w / 2);
    R0(g, x - u, y - u, w + 2 * u, h + 2 * u, C.pan);
    R0(g, x, y, w, h, C.crustLo);
    R0(g, x, y + u, Math.round(w * clamp(frac, 0, 1)), h - 2 * u, C.cherry);
    if (!o.flat) R0(g, x, y + u, Math.round(w * clamp(frac, 0, 1)), u, C.cherryHi);
    for (let i = 0; i < w; i += 4 * u) { R0(g, x + i, y - u, 3 * u, u * 2, C.crust); }   // the crimped crust on top
    if (mark != null) { const mx = x + Math.round(w * mark); R0(g, mx, y - 2 * u, u, h + 3 * u, C.ink); }
    return { x, y, w, h };
  }
  function jar(g, cx, cy, frac, zone, u, o, t) {   // the honey jar: glass, a red lid, honey rising; a zone marked by two stitches
    const w = 20 * u, h = 26 * u, x = Math.round(cx - w / 2), y = Math.round(cy - h / 2);
    R0(g, x + u, y + 3 * u, w - 2 * u, h - 3 * u, C.glassLine); R0(g, x, y + 4 * u, w, h - 5 * u, C.glassLine);
    R0(g, x + u, y + 4 * u, w - 2 * u, h - 5 * u, C.glass);
    const fh = Math.round((h - 6 * u) * clamp(frac, 0, 1.15)); R0(g, x + u, y + h - u - fh, w - 2 * u, Math.min(fh, h - 5 * u), C.honey);
    if (!o.flat && fh > 0) R0(g, x + u, y + h - u - fh, w - 2 * u, u, C.honeyHi);
    R0(g, x - u, y, w + 2 * u, 4 * u, C.lid); if (!o.flat) R0(g, x - u, y, w + 2 * u, u, "#e86a5a");
    if (!o.flat) R0(g, x + 2 * u, y + 6 * u, u, h - 10 * u, "#ffffff");
    if (zone) { const zy = zone.map((z) => y + h - u - Math.round((h - 6 * u) * z)); for (let i = x - 2 * u; i < x + w + 2 * u; i += 3 * u) for (const yy of zy) R0(g, i, yy, 2 * u, u, C.ink); R0(g, x + w + 2 * u, zy[1], u, zy[0] - zy[1] + u, C.ink); text(g, "OK", x + w + 4 * u, Math.round((zy[0] + zy[1]) / 2) - 2 * u, C.white, u, C.dark); }
    return { x, y, w, h };
  }
  function bullseye(g, cx, cy, r, u, o, t, reduce) {
    const wob = o.flat || reduce ? 0 : 1, seed = Math.floor(t * 6) % 7;
    disc(g, cx, cy, r, C.white); disc(g, cx, cy, Math.max(1, Math.round(r * 0.66)), C.red); disc(g, cx, cy, Math.max(1, Math.round(r * 0.33)), C.white); disc(g, cx, cy, Math.max(0, Math.round(r * 0.12)), C.red);
    ring(g, cx, cy, r + 1, C.red, wob, seed); ring(g, cx, cy, Math.round(r * 0.66), C.dark, 0, seed);   // (a crayon outline, wobbling a little)
  }
  function reticle(g, x, y, u, col) { R0(g, x - 5 * u, y, 3 * u, u, col); R0(g, x + 3 * u, y, 3 * u, u, col); R0(g, x, y - 5 * u, u, 3 * u, col); R0(g, x, y + 3 * u, u, 3 * u, col); R0(g, x, y, u, u, col); }
  function signpost(g, cx, cy, dir, glyphTxt, u, o, wrong) {
    const pw = 3 * u, ph = 20 * u; R0(g, cx - pw / 2, cy - 2 * u, pw, ph, C.post); if (!o.flat) R0(g, cx - pw / 2, cy - 2 * u, u, ph, C.woodLo);
    const w = 26 * u, h = 13 * u, x = Math.round(cx - w / 2) + (wrong ? (Math.floor(wrong * 40) % 2 ? u : -u) : 0), y = Math.round(cy - h - 2 * u);
    R0(g, x, y + u, w, h - 2 * u, C.woodLine); R0(g, x + u, y, w - 2 * u, h, C.woodLine); R0(g, x + u, y + u, w - 2 * u, h - 2 * u, C.sign);
    if (!o.flat) { R0(g, x + u, y + u, w - 2 * u, u, C.woodHi); R0(g, x + u, y + h - 2 * u, w - 2 * u, u, C.woodLo); }
    arrow(g, dir, x + 7 * u, y + Math.round(h / 2), u, C.ink);
    if (glyphTxt && !/^[↑↓←→]$/.test(glyphTxt)) text(g, glyphTxt, x + 14 * u, y + 4 * u, C.ink, u);
    return { x, y, w, h };
  }
  function needleDial(g, cx, cy, p, zone, at, u, o) {   // a half dial, the sweet spot in stripes, the needle from the pivot
    const r = 22 * u;
    for (let y = 0; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); R0(g, cx - w, cy - y, w * 2 + 1, 1, y >= r - u ? C.woodLine : C.parch); }
    R0(g, cx - r, cy, r * 2 + 1, u, C.woodLine);
    const ang = (k) => Math.PI + k * Math.PI;   // 0 → left, 1 → right
    for (let k = at - zone / 2; k <= at + zone / 2; k += 0.004) { for (let rr = Math.round(r * 0.45); rr < r - u; rr++) { const a = ang(clamp(k, 0, 1)), x = Math.round(cx + Math.cos(a) * rr), y = Math.round(cy + Math.sin(a) * rr); if (((x + y) >> (u > 1 ? 1 : 0)) % 2 === 0 || o.flat) R0(g, x, y, 1, 1, C.good); } }
    for (const k of [at - zone, at + zone]) { const a = ang(clamp(k, 0, 1)); for (let rr = Math.round(r * 0.6); rr < r - u; rr++) R0(g, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1, 1, C.warn); }
    const a = ang(clamp(p, 0, 1)); for (let rr = 0; rr < r - 2 * u; rr += 1) { const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr; R0(g, x, y, u, u, C.dark); }
    disc(g, cx, cy, 2 * u, C.woodLine);
  }
  function sparkle(g, x, y, u, t, reduce) { const k = reduce ? 1 : 1 + (Math.floor(t * 10) % 2); R0(g, x - 2 * u * k, y, 4 * u * k + u, u, C.gold); R0(g, x, y - 2 * u * k, u, 4 * u * k + u, C.gold); R0(g, x - u, y - u, 3 * u, 3 * u, C.white); }
  function puff(g, x, y, u, t, reduce) { const k = reduce ? 1 : 1 + Math.min(1, t * 3); for (const [dx, dy, r] of [[-6, 0, 4], [0, -3, 5], [6, 0, 4], [0, 3, 4]]) disc(g, x + dx * u * k, y + dy * u * k, Math.round(r * u * k * 0.8), "#efe6d6"); for (const [dx, dy] of [[-9, -5], [9, -6], [-8, 6], [8, 5]]) R0(g, x + dx * u * k, y + dy * u * k, u, u, "#efe6d6"); }

  // the whole prompt for a view { q, P, device, glyph(a), phase, res, resT, note } at canvas size W × H
  function drawPrompt(g, W, H, v, o = {}) {
    const q = v.q, P = v.P, u = o.u ?? Math.max(1, Math.round(H / 140)), cx = Math.round(W / 2), cy = Math.round(H * 0.64), t = q.t, reduce = Boolean(o.reduce), flat = Boolean(o.flat), O = { flat };
    const G = (a) => (v.glyph ? v.glyph(a) : a);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.imageSmoothingEnabled = false;
    if (v.phase === "note") { label(g, cx, cy - 6 * u, v.note ?? "Try again!", u, O); g.restore(); return; }
    if (v.phase === "result") {
      const r = v.res, word = r === "success" ? "Nice!" : r === "partial" ? "Almost!" : "Whoops!", s2 = 2 * u, tw = textW(word, s2), k = clamp((v.resT ?? 0) / 0.18, 0, 1);
      const yy = cy - 8 * u - (reduce ? 0 : Math.round((1 - k) * 4 * u));
      if (r === "fail") puff(g, cx, yy + 5 * u, u, v.resT ?? 0, reduce);
      text(g, word, cx - tw / 2, yy, r === "success" ? C.gold : r === "partial" ? C.white : C.bad, s2, C.dark);
      if (r === "success") { sparkle(g, cx - tw / 2 - 6 * u, yy + 2 * u, u, v.resT ?? 0, reduce); sparkle(g, cx + tw / 2 + 6 * u, yy + 6 * u, u, (v.resT ?? 0) + 0.05, reduce); }
      if (r === "partial") { R0(g, cx - tw / 2, yy + 12 * u, tw, u, C.white); R0(g, cx - tw / 2, yy + 12 * u, Math.round(tw / 2), u, C.gold); }   // (a half-filled bar: almost)
      g.restore(); return;
    }
    const left = q.left(), bump = !reduce && t - q.bump < 0.12;
    if (P.kind === "target") { const T = q.target(); bullseye(g, Math.round(T.x * W), Math.round(T.y * H), Math.max(3, Math.round(P.size * H)), u, O, t, reduce); }   // (under the label)
    const lab = label(g, cx, P.kind === "target" ? cy - 4 * u : cy - 34 * u, P.label, u, O);   // (the target's label sits low, out of the bullseye's way)
    if (P.auto) text(g, "AUTO", lab.x + lab.w + 3 * u, lab.y + 2 * u, C.gold, u, C.dark);
    switch (P.kind) {
      case "press": case "mash": case "hold": case "needle": {
        if (P.kind === "needle") { needleDial(g, cx, cy + 6 * u, q.needle(), P.zone, P.at, u, O); key(g, cx, cy + 16 * u, G(P.action), u, { ...O, press: Boolean(q.stop != null) }); stitches(g, cx, cy + 16 * u, 10 * u, left, u, O); break; }
        if (P.kind === "hold") { jar(g, cx + 22 * u, cy, P.zone ? q.run / Math.max(0.01, P.zone[1] + 0.6) : q.hp / P.hold, P.zone ? P.zone.map((z) => z / (P.zone[1] + 0.6)) : null, u, O, t); }
        const kx = P.kind === "hold" ? cx - 8 * u : cx, pressed = q.down.has(P.action) || q.down.has("*");
        stitches(g, kx, cy, 13 * u, left, u, O);
        key(g, kx, cy, G(P.action), u, { ...O, press: pressed || bump });
        if (P.kind === "mash") { meter(g, cx, cy + 20 * u, q.count / P.goal, P.partial / P.goal, u, O); const s = `${Math.min(q.count, P.goal)}/${P.goal}`; text(g, s, cx + 26 * u, cy + 21 * u, C.white, u, C.dark); }
        if (P.kind === "hold") { const m = P.zone ? "LET GO IN THE MARKS" : "HOLD IT"; text(g, m, cx - textW(m, u) / 2, cy + 19 * u, C.white, u, C.dark); }
        if (P.kind === "press" && q.t > P.window) text(g, "QUICK!", cx - textW("QUICK!", u) / 2, cy + 18 * u, C.warn, u, C.dark);
        break;
      }
      case "sequence": {
        // the clothesline: beats slide in from the right to the peg on the left third; each one its own key
        const y = cy + 2 * u, x0 = Math.round(W * 0.22), x1 = Math.round(W * 0.82), peg = Math.round(W * 0.34), pxs = (x1 - peg) / 2.2;   // (2.2 s of line shown)
        R0(g, x0, y, x1 - x0, u, C.rope); if (!flat) R0(g, x0, y + u, x1 - x0, u, C.dark);
        R0(g, peg - u, y - 9 * u, 3 * u, 18 * u, C.woodLine); R0(g, peg, y - 8 * u, u, 16 * u, C.peg);
        for (const b of q.beats) {
          const x = Math.round(peg + (b.at - t) * pxs); if (x < x0 - 10 * u || x > x1 + 6 * u) continue;
          if (b.hit === true) { sparkle(g, x, y - 12 * u, u, t, true); continue; }
          if (b.hit === false) { text(g, "X", x - u, y - 14 * u, C.bad, u, C.dark); continue; }
          key(g, x, y - 8 * u, G(b.action), u, O);
        }
        const hits = q.beats.filter((b) => b.hit).length; text(g, `${hits}/${q.beats.length}`, x1 - 14 * u, y + 6 * u, C.white, u, C.dark);
        stitches(g, peg, y, 12 * u, left, u, O);
        break;
      }
      case "direction": {
        const d = P.dirs[Math.min(q.i, P.dirs.length - 1)];
        signpost(g, cx, cy + 4 * u, d, G(d), u, O, !reduce && t - q.wrong < 0.25 ? t : 0);
        P.dirs.forEach((dd, i) => { const x = cx - (P.dirs.length - 1) * 5 * u + i * 10 * u, y = cy + 20 * u; if (q.marks[i] === true) sparkle(g, x, y, u, t, true); else if (q.marks[i] === false) text(g, "X", x - u, y - 2 * u, C.bad, u, C.dark); else arrow(g, dd, x, y, u, i === q.i ? C.white : C.threadDim); });
        stitches(g, cx, cy - 6 * u, 18 * u, left, u, O);
        break;
      }
      case "target": {
        for (const s of q.shots) if (t - s.t < 0.6) R0(g, Math.round(s.x * W) - u, Math.round(s.y * H) - u, 2 * u, 2 * u, s.hit ? C.gold : C.dark);
        if (v.device !== "mouse" && v.device !== "touch") reticle(g, Math.round(q.aim.x * W), Math.round(q.aim.y * H), u, C.white);
        key(g, cx, cy + 16 * u, G(P.action), u, O); stitches(g, cx, cy + 16 * u, 10 * u, left, u, O);
        if (P.hits > 1) text(g, `${q.hits}/${P.hits}`, cx + 14 * u, cy + 14 * u, C.white, u, C.dark);
        break;
      }
    }
    g.restore();
  }
  // over the finished frame (both styles): the scene player's QTE, if one is up
  function paint(game, cv) {
    const R = game?.sceneQte; if (!R || !cv) return;
    const g = cv.getContext("2d"); if (!g) return;
    const reduce = root?.Village?.SceneFx?.reducedMotion?.(game) ?? false;
    drawPrompt(g, cv.width, cv.height, R, { flat: game.style === "2d", reduce });
  }
  // the reticle / a click in screen fractions (tests and the editor's preview)
  const aim = (R, x, y) => { if (R?.q) { R.q.aim.x = x; R.q.aim.y = y; } };
  return { tune, create, run, paint, drawPrompt, settingsOf, glyph, actionsOfKey, cue, KINDS, LEAD, AUTO_AT, RESULT_SHOW, aim, pathAt, DEF_BIND, SHORT, instruction };
});
