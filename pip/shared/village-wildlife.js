// Wild rabbits in the back meadow, and Biscuit's part in it (the owner, Oct 2026: "Biscuit can get that interaction with
// the rabbit, the rabbit can thump then bolt. Biscuit should still have the same behavior"). Creator C52 / C66.5's first
// ambient life in the real game:
//   SPAWNS   the rabbit's own spawn rules (assets/creatures/cr_rabbit.json → Village.Spawn): the meadow, at dawn and dusk
//            (the game's own sky phase, vil.clock.st.phase: an episode's hour, game days or a test's vil.clock.set),
//            1–3 at a time, at most 4, a 60 % chance each dawn and dusk (seeded by the farm's day). Only in the back
//            meadow, never in the house, never while a cutscene, a data scene or the story is running (they're out of
//            sight then and nothing ticks), never while Pip is indoors (the same)
//   RABBITS  the creature rig in 3D and its twin in 2D (Village.Creatures, through the renderers' entity hook), moved by
//            the C52 behaviour runtime (Village.Behave) on C51 perception (Village.Perceive): they graze; one that notices
//            Biscuit thumps a warning (the qs_rabbit_thump quickscene), then bolts; a loud sound (his yips) sends the
//            others off too. Nothing is ever caught or hurt: a rabbit that has run far enough dives into the long grass,
//            or out past the road and off the map, and comes back a little later (while it's still dawn or dusk). When the
//            phase ends they hop off home. Not saved (they come and go with the day)
//   BISCUIT  his own code still runs him (his look, acts, routines, scenes and saves are as they were). His rabbit card
//            (assets/behaviours/bh_biscuit.json's prey list, compiled) runs on the same runtime with a body that only
//            reports where he is: when it fires (he perceives a rabbit and it's near Pip) he's handed a chase on his own
//            job (vil.dogWild.chase, village-core.js): a happy dash, pulled up short, a sniff and a tilt, back to Pip.
//            And Pip out past the yard (the meadow, the back trail, the road) for a moment: he trots along to be near him
//            (vil.dogWild.tagAlong). Both only from his everyday routine: awake, outdoors, out of his dog house, in no scene
//   BUDGET   nothing at all ticks with no rabbits out; with them, perception and the rules at 4 Hz for at most 5 agents
//   game.wildlife = { rabbits() → [{ id, x, y, state, visible, hidden }], spawn(n, at?) · clear() · roll(o) · stats ·
//     log · on (false: none) · busy() }   dev console: wildlife [on | off | spawn [n] | clear | stats]
// The data: shared/village-wildlife-data.js (GENERATED: tools/creator/waves/wildlife-data.mjs).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }

  function install(game) {
    const vil = game?.vil, D = V.WildlifeData, Pip = root.Pip;
    if (!vil?.L || !D || root.__ARENA || !V.Behave?.create || !V.Perceive?.create || !V.Creatures?.spawn || !V.Spawn?.roll || !Pip?.CreatureRig) return null;
    const L = vil.L, s = L.s ?? 1, Bd = L.bounds, dog = vil.npcs?.biscuit;
    // the back meadow: east of the cottage, between the back tree line and the road
    const M = { x0: L.house.x1 + 40 * s, x1: Bd.x1 - 18 * s, y0: L.road.y1 + 14 * s, y1: L.backY - 20 * s };
    const W = { on: true, list: new Map(), P: null, B: null, key: null, n: 0, seed: 1, chaseCd: 0, farT: 0, stats: { spawned: 0, thumps: 0, bolts: 0, escapes: 0, chases: 0, ms: 0 }, log: [] };
    const note = (text) => { W.log.push({ t: Math.round(vil.t * 100) / 100, text }); if (W.log.length > 60) W.log.shift(); };
    const phase = () => vil.clock?.st?.phase ?? "day";
    const indoors = () => Boolean(game.house?.inside || game.pc?.inside);
    const busy = () => { const st = game.story?.state?.(); return Boolean(game.cutscene?.playing || game.scenes?.playing || game.story?.isOpen || (st?.phase && st.phase !== "idle")); };
    const R = (() => { let a = 1; return { seed(v) { a = v >>> 0 || 1; }, next() { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }; })();
    const rnd = (a, b) => a + R.next() * (b - a);
    const free = (x, y) => !vil.nav?.free || vil.nav.free(x, y, { id: "rabbit" });
    
    // ---- the runtime: perception and the rules over the rabbits, Biscuit and Pip (made when the first rabbit comes)
    function boot() {
      if (W.B) return;
      let navV = -1, Wd = null;
      const worldOf = () => { const v = vil.nav?.version ?? 0; if (!Wd || v !== navV) { navV = v; Wd = V.Perceive.yardWorld(vil.nav?.obstacles?.() ?? [], { area: "yard" }); } Wd.ambient = 1 - 0.85 * (vil.clock?.st?.dark ?? 0); return Wd; };
      const P = V.Perceive.create({ seed: W.seed, worldOf });
      P.setThings(() => {
        const out = [], pc = game.pc;
        out.push({ id: "pip", key: "char:pip", dir: pc.dir, x: pc.x, y: pc.y, area: "yard", tags: ["pip", "person"], what: "Pip", noise: pc.state === "run" ? -26 : null });
        if (dog?.visible && !dog.inside && !dog.den) out.push({ id: "biscuit", key: "char:biscuit", x: dog.x, y: dog.y, area: "yard", tags: ["biscuit", "animal"], what: "Biscuit", noise: dog.act === "run" ? -26 : null });
        for (const r of W.list.values()) if (r.c && !r.hidden) out.push({ id: r.id, key: "creature:" + r.c.ref, x: r.c.x, y: r.c.y, area: "yard", tags: r.c.tags, what: "a rabbit", noise: r.c.running ? -30 : null });
        return out;
      });
      const word = (x, y, text, c) => vil.parts?.push?.({ type: "word", text, x, y, z: 16 * s, vx: 0, vy: 0, vz: 10 * s, t: 0, life: 1, c, s: 1 });
      const B = V.Behave.create({ seed: W.seed, perceive: { sys: P }, hooks: {
        pip: () => ({ id: "pip", x: game.pc.x, y: game.pc.y, dir: game.pc.dir, area: "yard" }),
        // (a rabbit keeps to the meadow and the road: never south of the back tree line, never round behind the cottage's
        // roof, never into a bush)
        blocked: (area, ax, ay, bx, by) => by > L.backY - 4 * s || bx < M.x0 - 12 * s || !free(bx, by),
        emote: (a, e) => { const r = W.list.get(a.id); if (!r?.c) return; if (e === "!") { W.stats.thumps++; if (r.c.doc?.play?.thump) r.c.anim = "thump"; note(r.id + " thumps a warning"); W.ears = { x: r.c.x, y: r.c.y, until: vil.t + 1.5 }; P.sound({ x: r.c.x, y: r.c.y, area: "yard", db: -18, what: "a rabbit thumping", tags: ["thump", "sound"], by: r.id }); try { game.audio?.sfx?.("tap", { x: r.c.x, y: r.c.y, k: 0.5 }); } catch { /* */ } } word(r.c.x, r.c.y, e === "!" ? "!" : e, "#ffd27a"); },
        anim: (a, act) => { const r = W.list.get(a.id); if (r?.c) r.c.anim = act === "thump" && !r.c.doc?.play?.thump ? "freeze" : act; },   // (CW1: its own thump when it has one)
        sound: (a, e) => P.sound({ ...e, area: "yard", by: a.id }),
        attack: () => {}, take: () => false, say: () => {},
        quickDoc: (id) => D.quick?.[id] ?? null,
        time: phase,
      } });
      B.on("act", (d) => { if (d.agent === "biscuit") return; if (d.state === "flee") { const r = W.list.get(d.agent); if (r && !r.fled) { r.fled = true; W.stats.bolts++; note(d.agent + " bolts"); } } });
      W.P = P; W.B = B;
      if (dog) {   // Biscuit: his rabbit card on a body that only says where he is (his own code moves him)
        // (a thump pricks his ears: for a moment his attention turns that way, though his head stays as his own code has it)
        P.add("biscuit", { profile: D.biscuit.profile, label: "Biscuit", self: "biscuit", get: () => ({ x: dog.x, y: dog.y, face: W.ears && vil.t < W.ears.until ? Math.atan2((W.ears.y - dog.y) * 1.3, W.ears.x - dog.x) : dog.look ?? dog.dir, area: "yard" }) });
        shadow();
      }
    }
    function shadow() {
      W.B.remove("biscuit");
      W.B.add("biscuit", { rules: D.biscuit.rules, params: {}, profile: D.biscuit.profile, label: "Biscuit", hunger: 60,
        body: { get: () => ({ x: dog.x, y: dog.y, area: "yard", dir: dog.dir }), place() {}, face() {}, act() {}, speed: { walk: 30 * s, run: 40 * s } } });
    }
    function stop() {
      for (const r of W.list.values()) if (r.c) V.Creatures.remove(r.c.id);
      W.list.clear(); W.P = null; W.B = null;
    }

    // ---- rabbits coming and going
    function spot(near) {
      for (let k = 0; k < 12; k++) {
        const p = near ? { x: near.x + rnd(-18, 18) * s, y: near.y + rnd(-10, 10) * s } : { x: rnd(M.x0, M.x1), y: rnd(M.y0, M.y1) };
        p.x = clamp(p.x, M.x0, M.x1); p.y = clamp(p.y, M.y0, M.y1);
        const far = (q) => !q || Math.hypot(p.x - q.x, p.y - q.y) > 110 * s;
        if (free(p.x, p.y) && far(game.pc) && far(dog?.visible ? dog : null)) return p;
      }
      return null;
    }
    function place(r, at) {
      boot();
      const c = V.Creatures.spawn(D.rabbit.doc, { id: r.id, x: at.x, y: at.y, dir: R.next() < 0.5 ? "W" : "E", scale: s });
      if (!c) return false;
      c.area = "yard"; r.c = c; r.hidden = false; r.fled = false; r.backAt = 0; r.leaving = false;
      const body = V.Creatures.bodyOf(c);
      W.P.add(r.id, { profile: D.rabbit.doc.profile, label: "Rabbit", self: r.id, get: () => ({ x: c.x, y: c.y, face: c.dir, area: "yard" }) });
      W.B.add(r.id, { rules: D.rabbit.rules, params: D.rabbit.params, profile: D.rabbit.doc.profile, body, label: "Rabbit", spots: { home: { x: at.x, y: at.y } } });
      return true;
    }
    function spawn(n = 1, at = null) {
      const p0 = at ?? spot(null); if (!p0) return 0;
      const cap = D.rabbit.doc.profile?.spawn?.cap ?? 4; let made = 0;
      for (let i = 0; i < n && W.list.size < cap; i++) {
        const p = i === 0 ? p0 : spot(p0) ?? p0, r = { id: "rabbit_" + (++W.n) };
        W.list.set(r.id, r); if (place(r, p)) { made++; W.stats.spawned++; } else W.list.delete(r.id);
      }
      if (made) note(`${made} rabbit${made > 1 ? "s" : ""} in the meadow (${phase()})`);
      return made;
    }
    // into the long grass (or off the map): out of sight, back a little later
    function hide(r, why) {
      if (r.c) V.Creatures.remove(r.c.id);
      W.P?.remove(r.id); W.B?.remove(r.id);
      r.c = null; r.hidden = true; r.backAt = vil.t + rnd(25, 45); W.stats.escapes++; note(r.id + " " + why);
    }
    function roll(o = {}) {
      const day = Math.floor((vil.clock?.now?.() ?? 0) / 864e5), ph = phase();
      const ctx = { tags: ["meadow", "yard"], time: ph, weather: (vil.weather?.st?.rain ?? 0) > 0.3 ? "rain" : undefined };
      const present = { [D.rabbit.doc.id]: W.list.size };
      const out = V.Spawn.roll([{ id: D.rabbit.doc.id, spawn: D.rabbit.doc.profile?.spawn, danger: D.rabbit.doc.profile?.danger ?? 0 }], ctx, { seed: o.seed ?? hash(day + ":" + ph + ":" + W.seed), present });
      const n = out.find((q) => q.id === D.rabbit.doc.id)?.n ?? 0;
      note(`dawn/dusk roll (${ph}): ${n ? n + " rabbit" + (n > 1 ? "s" : "") : "none this time"}`);
      return n ? spawn(n) : 0;
    }

    // ---- per frame (riding on vil.update: never while the game is paused)
    let thinkT = 0;
    function update(rdt) {
      if (!W.on) { if (W.list.size) stop(); return; }
      const dt = Math.min(0.1, rdt) * (vil.speed ?? 1), ph = phase(), out = ph === "dawn" || ph === "dusk";
      const hold = busy() || indoors();
      // Biscuit tags along when Pip is out past the yard for a moment (with or without rabbits)
      if ((thinkT -= rdt) <= 0) {
        thinkT = 0.5;
        const pc = game.pc, far = () => !indoors() && !busy() && pc.y < L.backY + 6 * s;
        W.farT = far() ? W.farT + 0.5 : 0;
        if (dog && W.farT >= 2 && !dog.wild) vil.dogWild?.tagAlong?.(far);
      }
      // the dawn and dusk rolls (once each, by the farm's day), and the rabbits that went into the grass coming back
      if (out && !hold) {
        const key = Math.floor((vil.clock?.now?.() ?? 0) / 864e5) + ":" + ph;
        if (W.key !== key) { W.key = key; roll(); }
        for (const r of W.list.values()) if (r.hidden && vil.t >= r.backAt) { const p = spot(null); if (p) place(r, p); else r.backAt = vil.t + 10; }
      }
      if (!W.list.size) return;
      for (const r of W.list.values()) if (r.c) r.c.visible = !hold;
      if (hold) return;   // (out of sight and still: a scene, the story, Pip indoors)
      const t0 = typeof performance !== "undefined" ? performance.now() : 0;
      // the phase is over: they hop off home (north, over the road) and are gone
      if (!out) {
        for (const r of [...W.list.values()]) {
          if (!r.c) { W.list.delete(r.id); continue; }
          if (!r.leaving) { r.leaving = true; W.P.remove(r.id); W.B.remove(r.id); }
          const c = r.c; c.dir = "N"; c.anim = "walk"; c.moving = true; c.running = false; c.y -= c.speed.walk * dt;
          if (c.y < Bd.y0 + 2 * s) { V.Creatures.remove(c.id); W.list.delete(r.id); }
        }
        if (!W.list.size) stop();
      } else {
        W.P.tick(dt); W.B.tick(dt); V.Creatures.tick(dt);
        // (the unstick net for the rabbits: stuck against something with no way out, or inside it, they glide to the nearest
        // open spot: shared/village-nav.js nav.watch; logged once)
        if (vil.nav?.watch) for (const r of W.list.values()) { const c = r.c; if (!c || r.hidden) continue; const tried = Number.isFinite(r._wx) ? Math.hypot(c.x - r._wx, c.y - r._wy) : 0; c.navR ??= { rx: 2.5 * s, ry: 1.2 * s }; c.navWatch = true; vil.nav.watch(c, dt, c.moving ? tried : 0); r._wx = c.x; r._wy = c.y; }
        for (const r of W.list.values()) {
          const c = r.c; if (!c) continue;
          if (c.y < L.road.y0 || c.x > Bd.x1 - 2 * s || c.x < M.x0 - 20 * s) { hide(r, "is off over the road and away"); continue; }
          const a = W.B.agent(r.id); if (r.fled && a && a.state !== "flee") hide(r, "dives into the long grass");
        }
        // Biscuit: his card fired (he's rushing at one): his own chase, if the rabbit is near Pip
        const a = dog && W.B.agent("biscuit");
        if (a && a.state === "rush" && a.act?.target?.id) {
          const r = W.list.get(a.act.target.id);
          if (r?.c && vil.t > W.chaseCd && Math.hypot(r.c.x - game.pc.x, r.c.y - game.pc.y) < 150 * s && vil.dogWild?.chase?.(() => (r.c && !r.hidden ? { x: r.c.x, y: r.c.y } : null))) {
            W.chaseCd = vil.t + 12; W.stats.chases++; note("Biscuit gives chase");
          }
          shadow();   // (his card starts again from idle: the next rabbit, after the cooldown)
        }
        if (dog?.wild === "chase" && (W.yipT = (W.yipT ?? 0) - dt) <= 0) { W.yipT = 1.1; W.P.sound({ x: dog.x, y: dog.y, area: "yard", db: -14, what: "Biscuit yipping", tags: ["bark", "sound"], by: "biscuit" }); }
      }
      if (t0) W.stats.ms = W.stats.ms * 0.95 + (performance.now() - t0) * 0.05;
    }
    const upd = vil.update;
    vil.update = (rdt) => { const r = upd(rdt); try { update(rdt); } catch (e) { if (!update.warned) { update.warned = true; console.warn("wildlife:", e); } } return r; };

    const api = {
      get on() { return W.on; }, set on(v) { W.on = Boolean(v); },
      get seed() { return W.seed; }, set seed(v) { W.seed = v >>> 0 || 1; },
      meadow: M, stats: W.stats, log: W.log, busy, spawn, roll, clear: stop,
      rabbits: () => [...W.list.values()].map((r) => ({ id: r.id, x: r.c ? Math.round(r.c.x * 10) / 10 : null, y: r.c ? Math.round(r.c.y * 10) / 10 : null, hidden: Boolean(r.hidden), visible: Boolean(r.c?.visible), leaving: Boolean(r.leaving), state: W.B?.agent(r.id)?.state ?? null, anim: r.c?.anim ?? null })),
      reset() { stop(); W.key = null; W.chaseCd = 0; },
      runtime: () => ({ perceive: W.P, behave: W.B }),   // (the dev console and the tests: who senses what, and why)
    };
    game.wildlife = api;
    return api;
  }

  // ---- the dev console: wildlife [on | off | spawn [n] | clear | stats]
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("wildlife", { help: "wildlife [on | off | spawn [n] | clear | stats] — the meadow's rabbits (dawn and dusk) and Biscuit's chase", run(a) {
      const Wl = G?.wildlife; if (!Wl) return [err("no wildlife in this game")];
      const sub = (a[0] ?? "stats").toLowerCase();
      if (sub === "on" || sub === "off") { Wl.on = sub === "on"; return [ok("wildlife " + sub)]; }
      if (sub === "spawn") { const n = Wl.spawn(Math.max(1, +a[1] || 1)); return [n ? ok(`${n} rabbit(s) in the meadow`) : err("no room in the meadow (or the cap)")]; }
      if (sub === "clear") { Wl.clear(); return [ok("the rabbits are gone")]; }
      const st = Wl.stats; return [ok(`${Wl.rabbits().length} rabbit(s) · spawned ${st.spawned} · thumps ${st.thumps} · bolts ${st.bolts} · into the grass ${st.escapes} · chases ${st.chases} · ${st.ms.toFixed(3)} ms a frame`), ...Wl.log.slice(-6).map((l) => dim(`${l.t}s ${l.text}`))];
    } });
  });

  V.Wildlife = { install };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Wildlife;
})(typeof window !== "undefined" ? window : globalThis);
