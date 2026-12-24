// Pip's Homestead: the family's moments written as DATA (creator PLAN §21.8, phase C27.2 / C27.3). A few of the family's
// everyday moments are simple enough to be written as a scene document's steps instead of code: Mom hanging the laundry
// (assets/cutscenes/mg_laundry.json) and Mom tucking the quilt over GrandPip's lap (mg_quilt.json). Their "migrates" says
// which moment each one is. The family's own code still decides WHEN a moment happens (her chores, the director, the
// dev console's moment buttons); only WHAT happens can come from the document, behind a dev switch:
//   localStorage "pip-dev-scenes": "code" (the default: the hand-written code, nothing here runs) · "data" (the document) ·
//   "shadow" (code and data take turns, each run's behaviour log kept, so the two can be compared side by side)
// The document's steps are played the way the code does it, on the family's own kit (vil.kit and vil.kit.habits: the
// same moveTo, comeOut, goIn, setAct, say, sfx, fx, sigh, the mannerisms, the jig, the fresh wash), as the NPC's own job,
// on the game's clock: so a moment from data and from code do the same things in the same order with the same timing.
// A document that doesn't check out (an error, a step kind this runner doesn't play) is never used: the code runs instead
// (the old code is the fallback), with a warning.
//   Village.SceneMoments.active(id) · .run(vil, id, codeFn) (the generator village-core's moment calls) · .install(game,
//   scenes) → game.scenes.moments { mode(), setMode(m), docFor(id), migrated(), logs, last, compare(id), record(on), KEY }
// The behaviour log (shadow mode, or record(true) in tests): what the moment's people do, as a list of changes: who, the
// act, what's in their hands, the face, in or out, the line they say, where they are (x, y) and when (game seconds from
// the start), and the props (the washing on the line, the basket, the quilt). compare(id): the last code run against the
// last data run: the same changes in the same order, every place within 4 px, every time within 10 % (or ¼ s).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-dev-scenes", MODES = ["code", "data", "shadow"];
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  const CAST = { laundry: ["mom"], quilt: ["mom", "grandpip"] };   // (who the log follows if there's no document)
  const GAIT = { walk: [1, "walk"], run: [2, "hurry"], trot: [1.4, "trot"], sneak: [0.6, "walk"] };
  const PLAYS = new Set(["comeOut", "goIn", "walk", "run", "trot", "sneak", "turn", "face", "act", "pickUp", "putDown", "sound", "say", "think", "emote", "expression", "wait", "waitUntil", "branch", "loop", "prop", "routine", "flag", "end"]);
  const M = { KEY, MODES, logs: {}, last: {}, alt: {}, errors: {}, recording: false, docs: null, SC: null, game: null };

  function modeNow() {
    try { const raw = root.localStorage?.getItem(KEY); if (raw == null) return "code"; let v = raw; try { v = JSON.parse(raw); } catch { /* a bare word */ } return MODES.includes(v) ? v : "code"; } catch { return "code"; }
  }
  const allDocs = () => (M.docs ? [...M.docs.values()] : Object.values(V.CutscenesData ?? {}));
  const docFor = (id) => allDocs().find((d) => d?.migrates === id && !d.test) ?? allDocs().find((d) => d?.migrates === id) ?? null;

  // ---------------------------------------------------------------------------------------------- can it play this one?
  function check(doc) {
    const SS = V.SceneSteps; if (!SS) return "the step table isn't loaded";
    const d = SS.normalise(doc), errs = SS.validate(d).filter((q) => q.level === "error");
    if (errs.length) return `${errs.length} error(s): ${errs[0].path} ${errs[0].msg}`;
    let bad = null;
    SS.walk(d.steps, (s, p) => {
      if (bad) return;
      if (!PLAYS.has(s.do)) bad = `${p}: "${s.do}" isn't played by a moment`;
      else if (s.do === "face" && !s.dir) bad = `${p}: a moment's face needs a dir`;
      else if (s.do === "waitUntil" && !["cond", "flag"].includes(s.until)) bad = `${p}: a moment waits for a condition or a flag`;
      else if (s.do === "flag" && s.saved !== false) bad = `${p}: a moment's flags are for the session (saved: false)`;
      else if (s.do === "loop" && s.until) bad = `${p}: a moment's loop is n times or over the washing`;
    });
    return bad;
  }

  // ---------------------------------------------------------------------------------------------- the runner
  // The steps as the family's own code would write them: each step a little generator on the kit (yield n: n seconds,
  // yield fn: until fn(dt), yield null: one frame), run as the NPC's job by vil (its clock).
  function play(doc, vil, game) {
    const K = vil.kit, H = K.habits ?? {}, L = vil.L, sc = L.s ?? 1;
    const d = V.SceneSteps.normalise(doc);
    const cast = new Map(d.cast.map((r) => [r.role, r.who]));
    const npc = (role) => vil.npcs[cast.get(role) ?? role] ?? null;
    const C = { piece: null, ended: false };
    const flagOf = (k) => { const F = M.SC?.flags; return F && k in F ? F[k] : vil.flags[k]; };
    function test(q) {
      if (!isObj(q)) return Boolean(q);
      if (q.all) return q.all.every(test);
      if (q.any) return q.any.some(test);
      let ok = true;
      if (q.flag != null) ok = ok && (q.value !== undefined ? flagOf(q.flag) === q.value : Boolean(flagOf(q.flag)));
      if (q.not != null) ok = ok && !(String(q.not).startsWith("seen:") ? M.SC?.seen?.[String(q.not).slice(5)] : flagOf(q.not));
      if (q.seen != null) ok = ok && Boolean(M.SC?.seen?.[q.seen]);
      if (q.item != null) ok = ok && Boolean(game?.inv?.slots?.some((s) => s?.kind === q.item));
      if (q.style != null) ok = ok && game?.style === q.style;
      if (q.phase != null) ok = ok && vil.clock?.st?.phase === q.phase;
      if (q.inside != null) ok = ok && Boolean(game?.pc?.inside) === Boolean(q.inside);
      if (q.chance != null) ok = ok && Math.random() < q.chance;
      if (q.doing != null) { const n = npc(q.doing.who); ok = ok && Boolean(n && n.act === q.doing.act && (q.doing.seated == null || Boolean(n.seated) === Boolean(q.doing.seated))); }
      return ok;
    }
    const off = (t, p) => (p && Array.isArray(t.offset) ? { x: p.x + (t.offset[0] ?? 0) * sc, y: p.y + (t.offset[1] ?? 0) * sc } : p);
    function place(t) {
      if (!isObj(t)) return null;
      if (t.piece != null) return C.piece ? off(t, { x: C.piece.x, y: L.line.y }) : null;
      if (t.prop === "basket") return vil.basket ? off(t, { x: vil.basket.x, y: vil.basket.y }) : null;
      if (t.actor != null) { const n = npc(t.actor), o = Array.isArray(t.offset) ? t.offset : [0, 0]; return n ? { x: n.x + (o[0] ?? 0), y: n.y + (o[1] ?? 0) } : null; }
      if (t.spot != null) { const Y = M.SC?.yard?.() ?? {}, p = Y[t.spot] ?? (t.spot === "line" ? { x: L.line.x0, y: L.line.y } : t.spot === "gpChair" ? L.chairSeat : L[t.spot]?.x != null ? L[t.spot] : null); return p ? off(t, { x: p.x, y: p.y }) : null; }
      if (Number.isFinite(t.x) && Number.isFinite(t.y)) return { x: t.x, y: t.y };
      return null;
    }
    const lineLen = (text) => Math.max(1.6, Math.min(5, 1.4 + String(text).length * 0.06));
    function* step(s) {
      const n = s.who ? npc(s.who) : null, waits = s.wait !== false;
      switch (s.do) {
        case "comeOut": if (n) yield* K.comeOut(n); return;
        case "goIn": if (n) yield* K.goIn(n); return;
        case "walk": case "run": case "trot": case "sneak": {
          const T = place(s.to); if (!n || !T) return warn(`${d.id}: can't find where ${s.who} walks (${JSON.stringify(s.to)})`);
          const o = {};
          if (s.do !== "walk") { const [k, a] = GAIT[s.do]; o.speed = (n.speed ?? 20) * k; o.act = a; }
          if (s.act) o.act = s.act;
          if (Number.isFinite(s.speed)) o.speed = s.speed * sc;
          if (s.face) o.face = s.face;
          yield* K.moveTo(n, T.x, T.y, o); return;
        }
        case "turn": case "face": if (n) n.dir = s.dir; return;
        case "act": {
          if (!n) return;
          const dur = s.dur ?? 0, times = Math.max(1, s.times ?? 1);
          for (let i = 0; i < times; i++) { K.setAct(n, s.act, s.loop ? 0 : dur); if (!waits || !dur || s.loop) return; yield dur; }
          return;
        }
        case "pickUp": if (n) n.held = s.item; return;
        case "putDown": if (n) n.held = null; return;
        case "sound": { const at = s.at?.actor != null ? npc(s.at.actor) : s.at ? place(s.at) : undefined; K.sfx(s.name, at && s.k != null && !at.id ? { ...at, k: s.k } : at); return; }
        case "say": {
          if (!n) return;
          const text = Array.isArray(s.pick) && s.pick.length ? s.pick[Math.floor(Math.random() * s.pick.length)] : s.text;
          K.say(n.id, text, s.mood ?? "neutral", s.dur);
          if (waits) yield s.dur ?? lineLen(text);
          return;
        }
        case "think": if (!n) return; n.bubble = { text: s.text, life: s.dur ?? lineLen(s.text) }; if (waits) yield s.dur ?? lineLen(s.text); return;
        case "emote": {
          if (!n) return;
          if (s.emote === "heart1") { K.fx("heart", { x: n.x, y: n.y, z: 48 * sc, vz: 8 * sc, life: 1.4, s: 2 }); K.sfx("heart", n); }
          else if (s.emote === "heart") K.love(n, n.head);
          else K.fx(s.emote === "zzz" ? "zzz" : s.emote === "note" ? "note" : "sparkle", { x: n.x, y: n.y, z: (n.head ?? 30) + 6, vz: 10, life: 1.4 });
          if (waits) yield 0.9;
          return;
        }
        case "expression": if (n) n.face = s.face; return;
        case "wait": yield s.dur ?? 1; return;
        case "waitUntil": { let w = 0; const to = Math.min(s.timeout ?? 20, 120), q = s.until === "flag" ? { flag: s.flag } : s.if; yield (dt) => (w += dt) > to || test(q); return; }
        case "branch": yield* list(test(s.if) ? s.then ?? [] : s.else ?? []); return;
        case "loop": {
          if (s.over === "laundry") { for (const l of vil.laundry ?? []) { if (l.hung >= 1) continue; C.piece = l; yield* list(s.steps ?? []); if (C.ended) return; } C.piece = null; return; }
          const times = Math.max(1, Math.min(s.times ?? 2, s.cap ?? 10, 50));
          for (let i = 0; i < times; i++) { yield* list(s.steps ?? []); if (C.ended) return; }
          return;
        }
        case "prop": {
          if (s.prop === "laundry" && s.action === "fresh") { H.laundryFresh?.(); return; }
          if (s.prop === "laundry" && s.action === "hang") { const l = C.piece, dur = s.dur ?? 1.6, rise = s.rise ?? 1.4; let t = 0; yield (dt) => { t += dt; if (l) l.hung = Math.min(1, t / rise); return t > dur; }; return; }
          if (s.prop === "basket" && n && vil.basket) { if (s.action === "down") { vil.basket.x = n.x - 6 * sc; vil.basket.y = n.y + 2 * sc; vil.basket.visible = true; n.held = null; } else { vil.basket.visible = false; n.held = "basket"; } return; }
          if (s.prop === "quilt") { vil.house.quilt = s.action !== "off"; return; }
          return;
        }
        case "routine": {
          if (!n) return;
          if (s.routine === "sigh") yield* H.sigh(n, s.mood ?? "smile");
          else if (s.routine === "mannerism" && n.id === "mom") yield* H.mannerism();
          else if (s.routine === "jig" && n.id === "mom") yield* H.jig(null);
          return;
        }
        case "flag": { const v = s.value === undefined ? true : s.value; if (v === false || v == null) delete vil.flags[s.flag]; else vil.flags[s.flag] = v; return; }
        case "end": C.ended = true; return;
      }
    }
    function* list(steps) { for (const s of steps) { if (C.ended) return; yield* step(s); } }
    return function* () {
      if (d.log) H.log?.(d.log);
      try { yield* list(d.steps); }
      catch (e) { warn(`${d.id}: ${e?.message ?? e} (the moment stops here)`); }
    };
  }
  function warn(m) { try { console.warn("scene moments:", m); } catch { /* */ } (M.warnings ??= []).push(m); if (M.warnings.length > 40) M.warnings.shift(); }

  // ---------------------------------------------------------------------------------------------- the behaviour log
  function* logged(gen, vil, id, which, doc) {
    const who = [...new Set([...(doc ? V.SceneSteps.normalise(doc).cast.map((r) => r.who) : []), ...(CAST[id] ?? [])])];
    const t0 = vil.t ?? 0, ev = [], last = {};
    const now = () => +((vil.t ?? 0) - t0).toFixed(3);
    const sample = () => {
      for (const w of who) {
        const n = vil.npcs[w]; if (!n) continue;
        const k = [n.act, n.held ?? "", n.face ?? "", n.visible ? 1 : 0, n.inside ? 1 : 0, n.bubble?.text ?? ""].join("|");
        if (last[w] === k) continue;
        last[w] = k;
        ev.push({ t: now(), who: w, act: n.act ?? null, held: n.held ?? null, face: n.face ?? null, visible: Boolean(n.visible), inside: Boolean(n.inside), line: n.bubble?.text ?? null, x: +(+n.x).toFixed(2), y: +(+n.y).toFixed(2) });
      }
      const W = vil.laundry ?? [], wk = `${W.length}|${W.filter((l) => l.hung >= 1).length}|${vil.basket?.visible ? 1 : 0}|${vil.house?.quilt ? 1 : 0}`;
      if (last.$ !== wk) { last.$ = wk; ev.push({ t: now(), who: "world", laundry: W.length, hung: W.filter((l) => l.hung >= 1).length, basket: Boolean(vil.basket?.visible), quilt: Boolean(vil.house?.quilt) }); }
    };
    const rec = { id, which, at: Date.now(), t: 0, events: ev, done: false };
    (M.logs[id] ??= {})[which] = rec;
    let done = false;
    try {
      sample();
      for (let r = gen.next(); !r.done; r = gen.next()) {
        sample();
        const w = r.value;
        if (typeof w === "function") yield (dt) => { const ok = w(dt); sample(); return ok; };
        else yield w;
      }
      done = true;
      sample();
    } finally {
      if (!done) { try { gen.return?.(); } catch { /* */ } }
      rec.t = now(); rec.done = done;
    }
  }

  // ---------------------------------------------------------------------------------------------- the switch
  M.active = (id) => Boolean(M.recording || (modeNow() !== "code" && docFor(id)));
  M.run = function* (vil, id, codeFn) {
    const mode = modeNow(), doc = docFor(id);
    let which = "code";
    if (doc && mode === "data") which = "data";
    else if (doc && mode === "shadow") which = M.alt[id] = (M.alt[id] ?? "data") === "data" ? "code" : "data";   // (code first, then data, then code…)
    else if (doc && M.recording && M.force?.[id]) which = M.force[id];
    let gen = null;
    if (which === "data") {
      const bad = check(doc);
      if (bad) { M.errors[id] = bad; warn(`${doc.id}: ${bad}: the code plays instead`); which = "code"; }
      else gen = play(doc, vil, M.game)();
    }
    if (!gen) gen = codeFn();
    M.last[id] = { which, mode, at: Date.now() };
    if (mode === "shadow" || M.recording) yield* logged(gen, vil, id, which, doc);
    else yield* gen;
  };
  M.mode = modeNow;
  M.setMode = (m) => { if (!MODES.includes(m)) return false; try { root.localStorage?.setItem(KEY, JSON.stringify(m)); } catch { return false; } return m; };
  M.docFor = docFor;
  M.check = (id) => { const d = docFor(id); return d ? check(d) : "no document"; };
  M.migrated = () => allDocs().filter((d) => d?.migrates).map((d) => ({ id: d.migrates, doc: d.id, name: d.name, ok: !check(d), why: check(d) }));
  M.record = (on = true, force = null) => { M.recording = Boolean(on); M.force = force; return M.recording; };
  // the last code run against the last data run (PLAN C27: who, where within 4 px, which acts and lines, the props, the
  // timing within 10 %)
  M.compare = (id, a = M.logs[id]?.code, b = M.logs[id]?.data, tol = {}) => {
    if (!a || !b) return { ok: false, why: "needs a run of each (shadow mode plays them in turn)" };
    const px = tol.px ?? 4, rel = tol.t ?? 0.1, abs = tol.abs ?? 0.25;
    const key = (e) => (e.who === "world" ? `world laundry ${e.laundry} hung ${e.hung} basket ${e.basket} quilt ${e.quilt}` : `${e.who} ${e.act} held ${e.held} face ${e.face} ${e.visible ? "out" : "hidden"}${e.inside ? " in" : ""}${e.line ? ` "${e.line}"` : ""}`);
    const diffs = [];
    const n = Math.max(a.events.length, b.events.length);
    for (let i = 0; i < n && diffs.length < 12; i++) {
      const p = a.events[i], q = b.events[i];
      if (!p || !q) { diffs.push({ i, what: "missing", code: p ? key(p) : null, data: q ? key(q) : null }); continue; }
      if (key(p) !== key(q)) { diffs.push({ i, what: "different", code: key(p), data: key(q), t: [p.t, q.t] }); continue; }
      if (p.who !== "world" && Math.hypot(p.x - q.x, p.y - q.y) > px) diffs.push({ i, what: "place", code: [p.x, p.y], data: [q.x, q.y], at: key(p) });
      if (Math.abs(p.t - q.t) > Math.max(abs, rel * Math.max(p.t, q.t))) diffs.push({ i, what: "time", code: p.t, data: q.t, at: key(p) });
    }
    if (Math.abs(a.t - b.t) > Math.max(abs, rel * Math.max(a.t, b.t))) diffs.push({ what: "length", code: a.t, data: b.t });
    return { ok: !diffs.length, events: [a.events.length, b.events.length], length: [a.t, b.t], done: [a.done, b.done], diffs };
  };
  M.install = (game, SC, o = {}) => { M.game = game; M.SC = SC; M.docs = o.docs ?? null; return M; };
  V.SceneMoments = M;
})(typeof window !== "undefined" ? window : globalThis);
