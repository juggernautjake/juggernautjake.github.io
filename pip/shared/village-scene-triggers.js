// Pip's Homestead: what starts a cutscene (creator PLAN §21.5, phase C22). A scene's "triggers" (any number; all of a
// trigger's conditions must hold) are indexed by kind and checked twice a second (cheap), and by events where the game
// sends one:
//   enterRoom { room, floor? } · area { x0, y0, x1, y1, floor? } · interact { npc | obj, label } (an E prompt) ·
//   flag { flag, value? } · time { phase | hour } · beat { beat } · item { item } · sceneEnd { scene, outcome? } ·
//   legacyEnd { scene } · damaged / broken { obj?, building?, floor?, by? } (a breakable piece: creator C36) ·
//   activated / deactivated { obj?, building?, floor? } (a mechanism: creator C38)   + on any: if (a condition), repeat ("once" per save, "daily", "always"), cooldown (s),
//   chance (0–1), prio (1 everyday, 2 important, 3 story), queue (false: dropped when busy), free (false: Pip needn't be)
// Priority and interruption: nothing interrupts a playing scene unless it's marked interruptible and the newcomer has a
// higher prio (the old one is skipped to its end); otherwise the newcomer waits in the queue (at most 3) or is dropped.
// Never at bedtime or in the morning, never while someone's talking with Pip, never while Pip is in a box, mid-swing or
// carrying something (unless the trigger says free: false). Test scenes ("test": true, the demos) are never triggered;
// nor are the hand-made scenes' documents ("handmade", creator C27): their triggers are mirrors of what the hand-made code
// does ("mirror": true, or on "code"), shown in the Scenes workspace, never fired here; nor the moments written as data
// ("migrates": the family's own code starts them, shared/village-scene-moments.js).
//   game.scenes.triggers = Village.SceneTriggers.install(game, scenes, { test, docs }) →
//     { tick(dt), event(kind, data), prompts(out), press(key), reindex(), queue, fired (the log), check(id) }
// Save: in "pip-village-scenes" (trig: { "<scene>#<i>": { day, at } }).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const dayKey = (vil) => { const ms = vil.clock?.now?.() ?? Date.now(), d = new Date(ms - 6 * 3600e3); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };

  function install(game, SC, { test, docs }) {
    const vil = game.vil, pc = game.pc;
    const sv = SC.saved; sv.trig ??= {};
    const T = { queue: [], fired: [] };
    let idx = {}, acc = 0, prev = { room: null, area: {}, flag: {}, phase: null, hour: null, beat: null };
    T.reindex = () => {
      idx = {};
      for (const d of docs.values()) { if (d.test || d.handmade || d.migrates) continue; (d.triggers ?? []).forEach((t, i) => { if (t?.mirror || t?.on === "code") return; (idx[t.on] ??= []).push({ d, t, i }); }); }
    };
    T.reindex();

    // ---- may this one start now?
    function pipFree() { return !game.modal?.() && !game.busyMove?.() && !pc.carrying && !(game.bow?.state && game.bow.state !== "idle"); }
    function blocked() { return Boolean(vil.flags.bed || ["bedtime", "morning"].includes(vil.stage?.name) || Object.values(vil.npcs).some((n) => n.attention) || game.cutscene?.playing || game.story?.isOpen); }
    function allowed(e) {
      const { d, t, i } = e, key = d.id + "#" + i, rec = sv.trig[key];
      const rep = t.repeat ?? "once";
      if (rep === "once" && (SC.seen[d.id] || rec)) return false;
      if (rep === "daily" && rec?.day === dayKey(vil)) return false;
      if (t.cooldown && rec && Date.now() - rec.at < t.cooldown * 1000) return false;
      if (t.if && !test(t.if)) return false;
      if (t.free !== false && !pipFree()) return false;
      return true;
    }
    function fire(e, why) {
      if (blocked() || !allowed(e)) return false;
      if (e.t.chance != null && Math.random() >= e.t.chance) { sv.trig[e.d.id + "#" + e.i] = { day: dayKey(vil), at: Date.now(), missed: true }; return false; }
      const prio = e.t.prio ?? e.d.rules?.prio ?? 2;
      if (SC.playing) {
        const cur = SC.get(SC.playing), cp = cur?.rules?.prio ?? 2;
        if (cur?.rules?.interruptible && prio > cp) { SC.skip(); }
        else { if (e.t.queue !== false && T.queue.length < 3 && !T.queue.some((q) => q.d.id === e.d.id)) T.queue.push({ ...e, why }); return false; }
      }
      const ok = SC.play(e.d.id, { prio });
      if (ok) { sv.trig[e.d.id + "#" + e.i] = { day: dayKey(vil), at: Date.now() }; T.fired.push({ id: e.d.id, why, at: Date.now() }); if (T.fired.length > 30) T.fired.shift(); }
      return ok;
    }
    const each = (kind, fn) => { for (const e of idx[kind] ?? []) if (fn(e.t)) { if (fire(e, kind)) return true; } return false; };

    // ---- the events the game sends
    T.event = (kind, data = {}) => {
      switch (kind) {
        case "item": return each("item", (t) => !t.item || t.item === data.item);
        case "sceneEnd": return each("sceneEnd", (t) => t.scene === data.scene && (!t.outcome || t.outcome === data.outcome));
        case "legacyEnd": return each("legacyEnd", (t) => t.scene === data.scene);
        case "flag": return each("flag", (t) => t.flag === data.flag && (t.value === undefined ? Boolean(data.value) : t.value === data.value));
        case "interact": return each("interact", (t) => (t.obj && t.obj === data.obj) || (t.npc && t.npc === data.npc));
        // (creator C36: a breakable piece hit or broken: shared/village-damage.js; obj = its id, building / floor optional)
        // (creator C38: a mechanism switched on or off, shared/village-mech.js: a plate, a lever, a pounded stone)
        case "activated": case "deactivated":
        case "damaged": case "broken": return each(kind, (t) => (!t.obj || t.obj === data.obj) && (!t.building || t.building === data.building) && (t.floor == null || t.floor === data.floor) && (!t.by || t.by === data.by));
      }
      return false;
    };
    // (an item into the satchel: inventory.js's add, wrapped once)
    const inv = game.inv;
    if (inv?.add && !inv._sceneWrap) { const add0 = inv.add; inv._sceneWrap = true; inv.add = (kind, ...rest) => { const r = add0(kind, ...rest); if (r) { try { T.event("item", { item: kind }); } catch (e) { console.warn(e); } } return r; }; }

    // ---- polled twice a second: rooms, areas, flags, the time, the episode
    function where() {
      const h = game.house;
      if (pc.inside && h) { const q = h.pipIn(), r = h.roomAt?.(h.floor, q.x, q.y); return { floor: h.floor, x: q.x, y: q.y, room: r?.id ?? null }; }
      return { floor: "out", x: pc.x, y: pc.y, room: null };
    }
    function poll() {
      if (SC.playing && !T.queue.length) { /* (still checked: a newcomer may queue or interrupt) */ }
      const w = where();
      if (w.room !== prev.room) { const was = prev.room; prev.room = w.room; if (w.room) each("enterRoom", (t) => t.room === w.room && (t.floor == null || floorOf(t.floor) === w.floor) && was !== w.room); }
      for (const e of idx.area ?? []) { const t = e.t, key = e.d.id + "#" + e.i, inA = (t.floor == null ? w.floor === "out" : floorOf(t.floor) === w.floor) && w.x >= t.x0 && w.x <= t.x1 && w.y >= t.y0 && w.y <= t.y1; if (inA && !prev.area[key]) fire(e, "area"); prev.area[key] = inA; }
      for (const e of idx.flag ?? []) { const t = e.t, key = e.d.id + "#" + e.i, v = t.flag in SC.flags ? SC.flags[t.flag] : vil.flags[t.flag], on = t.value === undefined ? Boolean(v) : v === t.value; if (on && !prev.flag[key]) fire(e, "flag"); prev.flag[key] = on; }
      const ph = vil.clock?.st?.phase ?? null, hr = Math.floor(vil.clock?.hourNow?.() ?? 0);
      if (ph !== prev.phase) { prev.phase = ph; each("time", (t) => t.phase === ph); }
      if (hr !== prev.hour) { prev.hour = hr; each("time", (t) => t.hour === hr); }
      const bt = game.episodes?.state?.()?.beat ?? null;
      if (bt !== prev.beat) { prev.beat = bt; if (bt) each("beat", (t) => t.beat === bt); }
      // the queue: the next one when nothing's playing
      if (!SC.playing && T.queue.length && !blocked()) { const e = T.queue.shift(); fire(e, e.why + " (queued)"); }
    }
    const floorOf = (f) => ({ ground: 0, upper: 1, cellar: 2 }[f] ?? f);
    T.tick = (dt) => { acc += dt; if (acc < 0.5) return; acc = 0; try { poll(); } catch (e) { console.warn("scene triggers:", e); } };

    // ---- an E prompt for "interact" triggers (an NPC or an object): "Ask about the pie"
    function near() {
      const out = [];
      for (const e of idx.interact ?? []) {
        if (!allowed(e)) continue;
        const t = e.t;
        if (t.npc) { const n = vil.npcs[t.npc]; if (!n) continue; if (pc.inside) { const f = game.house?.followers?.[t.npc], q = game.house?.pipIn?.(); if (f && q && f.floor === game.house.floor && Math.hypot(f.x - q.x, (f.y - q.y) * 1.2) < 26) out.push({ e, x: pc.x, y: pc.y, z: 52 }); } else if (n.visible && Math.hypot(n.x - pc.x, (n.y - pc.y) * 1.3) < 26) out.push({ e, x: n.x, y: n.y, z: 52 }); }
        else if (t.obj) { const o = game.world.get(t.obj); if (o && !pc.inside && Math.hypot(o.x - pc.x, (o.y - pc.y) * 1.3) < 22) out.push({ e, x: o.x, y: o.y, z: 30 }); else if (pc.inside && game.house?.footOf) { const r = game.house.footOf(game.house.floor, t.obj), q = game.house.pipIn(); if (r && q.x > r.x0 - 14 && q.x < r.x1 + 14 && q.y > r.y0 - 14 && q.y < r.y1 + 16) out.push({ e, x: pc.x, y: pc.y, z: 40 }); } }
      }
      return out;
    }
    T.prompts = (list) => { if (SC.playing || blocked()) return; for (const q of near().slice(0, 1)) if (!list.some((p) => p.key === "E")) list.push({ id: "scene-" + q.e.d.id, key: "E", label: q.e.t.label ?? q.e.d.name, x: q.x, y: q.y, z: q.z }); };
    T.press = (key) => { if (key !== "E" || SC.playing || blocked()) return false; const q = near()[0]; return q ? fire(q.e, "interact") : false; };
    T.check = (id) => (idx && Object.values(idx).flat().filter((e) => e.d.id === id).map((e) => ({ on: e.t.on, allowed: allowed(e) }))) ?? [];
    return T;
  }
  V.SceneTriggers = { install };
})(typeof window !== "undefined" ? window : globalThis);
