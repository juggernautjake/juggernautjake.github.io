// Pip's actions near the farm's critters in the real game (creator C58, CW1; the owner's yes of 2026-10-09): the C53
// player actions (shared/village-reactions.js, its engine and its bridge) over BOTH of the farm's behaviour runtimes, the
// meadow's (shared/village-wildlife.js: the rabbits) and ambient life's (shared/village-ambient.js: crows, hens, the
// fox…), so one prompt on the dock serves whichever critter is nearest:
//   Catch it!  a calm or busy rabbit (grazing, eating, pottering; never a running one, never while Biscuit is mid-chase):
//              a quick press (0.7 s), then its own wriggle (65 % holds on a Nice!, half that on an Almost!). Caught: Pip
//              holds it up for a cuddle (2.5 s, hearts, it wriggles happily), sets it down gently beside him and it hops
//              off home. Missed: it thumps and bolts. 20 s before that rabbit can be tried again, 8 s for any. It's never
//              hurt, never kept: nothing goes in a pocket or the bag
//   Shoo!      a crow at the crops, the fox on a raid: it's off (a crow flaps away, the fox trots home)
//   Pet        a hen or a chick pottering about: a heart, and she settles a moment
// The action lists come with the game's data (Village.WildlifeData.rabbit.actions, Village.AmbientData.creatures[…].actions,
// compiled from the templates by the generators) and are given to each critter while it's out. Never in a scene, the
// story or indoors (the reactions bridge's own busy test; the critters are hidden then anyway).
//   Noises     (D-SUS-2, the coordinator's call of 2026-10-10) what Pip does that makes a noise makes the critters that
//              notice sounds uneasy (Village.Behave's noise, each runtime): running (−14 dB, every half second while he
//              runs), a whack or a thump or a crash near him, rummaging and knocking (Village.Acts' own noises), something
//              breaking. How loud it is at each critter is Village.Hearing.heardBy (the walls and the distance, the same
//              path both ways) against its hearing. Walking, crawling and sneaking make none.
//   game.critterActs = { reactions (game.reactions), stats: { catches, cuddles, wriggled, missed, shoos, pets, noises },
//     log, held() → the rabbit in Pip's arms or null, allow(agentId, action), noise(db, what) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  function install(game) { try { return install0(game); } catch (e) { console.warn("critter acts:", e); return null; } }   // (never in the way of the game starting)
  function install0(game) {
    const vil = game?.vil, pc = game?.pc;
    if (!vil || !pc || root.__ARENA || !V.Reactions?.install) return null;
    const s = vil.L?.s ?? 1, dog = vil.npcs?.biscuit;
    const C = { stats: { catches: 0, cuddles: 0, wriggled: 0, missed: 0, shoos: 0, pets: 0, noises: 0 }, log: [], held: null, given: new Map() };
    const note = (text) => { C.log.push({ t: Math.round((vil.t ?? 0) * 100) / 100, text }); if (C.log.length > 40) C.log.shift(); };
    const runtimes = () => [game.wildlife?.runtime?.()?.behave, game.ambient?.runtime?.()?.behave].filter(Boolean);
    const find = (id) => runtimes().find((B) => B.agent(id)) ?? null;
    // one behaviour runtime to the reactions engine: each call goes to the runtime that has that agent
    const multi = {
      agent: (id) => find(id)?.agent(id) ?? null,
      react: (id, e) => find(id)?.react(id, e) ?? false,
      grab: (id, sec) => find(id)?.grab(id, sec),
      match: (e, q) => runtimes()[0]?.match?.(e, q) ?? false,
    };
    const allow = (id, a) => !(String(a.id).endsWith("catch") && (dog?.wild === "chase" || C.held));   // (no catching while Biscuit is mid-chase, or with one in his arms)
    const X = V.Reactions.install(game, { behave: multi, seed: 7, hooks: { allow } });
    if (!X) return null;
    const bodyOf = (id) => V.Creatures?.get?.(id) ?? V.Creatures?.get?.("amb_" + id) ?? null;
    const heart = (x, y, z, big) => vil.parts?.push?.({ type: "heart", x, y, z, vx: 0, vy: 0, vz: 10 * s, t: 0, life: 1.2, s: big ? 2 : 1 });
    X.engine.on("result", (d) => {
      const c = bodyOf(d.agent), ok = d.result === "success" || d.result === "partial", k = String(d.id).split("|")[1] ?? "";
      if (/catch$/.test(k)) {
        if (ok && c) { C.stats.catches++; C.held = { id: d.agent, c, t: 0, side: c.x >= pc.x ? 1 : -1 }; note(`caught ${d.agent}: a cuddle`); try { game.host?.pipDo?.("e_happy"); } catch { /* */ } }
        else { C.stats.missed++; if (d.wriggled) { C.stats.wriggled++; try { pc.say?.("Aw, it wriggled free!", "surprised"); } catch { /* */ } } note(`${d.agent} ${d.wriggled ? "wriggled free" : "got away"}: it thumps and bolts`); }
      } else if (/shoo$/.test(k) && ok) { C.stats.shoos++; note(`shooed ${d.agent}`); }
      else if (/pet$/.test(k) && ok) { C.stats.pets++; if (c) heart(c.x, c.y, 10 * s, true); note(`petted ${d.agent}`); }
    });
    // each critter out gets its actions; gone ones lose theirs
    function sync() {
      const want = new Map();
      const R = V.WildlifeData?.rabbit?.actions; if (R?.length) for (const r of game.wildlife?.rabbits?.() ?? []) if (!r.hidden && !r.leaving) want.set(r.id, R);
      for (const a of game.ambient?.list?.() ?? []) { if (a.mode !== "full") continue; const e = game.ambient.table.entries.find((q) => q.id === a.entry), L = V.AmbientData?.creatures?.[e?.what]?.actions; if (L?.length) want.set(a.id, L); }
      for (const [id, L] of want) if (C.given.get(id) !== L) { X.engine.set(id, L); C.given.set(id, L); }
      for (const id of [...C.given.keys()]) if (!want.has(id)) { X.engine.clear(id); C.given.delete(id); }
    }
    // the cuddle: held up in Pip's arms while it's held (it wriggles: its "held" action), hearts; then set down beside him
    function cuddle(dt) {
      const H = C.held; if (!H) return;
      const a = multi.agent(H.id), c = H.c;
      if (!a || !bodyOf(H.id) || a.state !== "grabbed") { if (c) { c.lift = 0; c.x = pc.x + H.side * 9 * s; c.y = pc.y + 2 * s; } C.held = null; C.stats.cuddles++; note("set down gently: off it hops"); return; }
      H.t += dt; c.x = pc.x; c.y = pc.y + 1.5 * s; c.lift = 15 * s; c.dir = "S";
      if ((H.h = (H.h ?? 0) - dt) <= 0) { H.h = 0.55; H.k = ((H.k ?? 0) + 1) % 3; heart(pc.x + (H.k - 1) * 4 * s, pc.y, 34 * s, H.t < 0.3); }
    }
    // (D-SUS-2) Pip's noises, heard by the critters that notice sounds: at Pip, so the path from each critter to him (Village.
    // Hearing.heardBy: walls, doors and the distance) is the path his noise takes to it
    const NOISY = { crash: -10, crack: -16, treeShake: -18, whack: -22, punch: -24, clunk: -20, thump: -20, rustle: -24, bushRustle: -28, basket: -28 };
    const ACT_WORDS = { rummage: "Pip rummaging", knock: "a knock", land: "Pip landing with a thump", out: "Pip scrambling out", run: "Pip running" };
    function noise(db, what, name = "thump") {
      const Hr = game.hearing, levelAt = Hr?.heardBy ? (a, me) => { const r = Hr.heardBy({ x: me.x, y: me.y }, db, { name, hearing: a.hearing }); return r ? r.at : null; } : null;
      const n = { x: pc.x, y: pc.y, area: pc.inside ? "inside" : "yard", db, what };
      let heard = 0; for (const B of runtimes()) heard += B.noise?.(n, levelAt ? { levelAt } : {})?.length ?? 0;
      C.stats.noises++; if (heard) note(`${what} (${db} dB): ${heard} heard it`);
      return heard;
    }
    const near = (at) => !at || !Number.isFinite(at.x) || Math.hypot(at.x - pc.x, (at.y - pc.y) * 1.3) <= 40 * s;
    const audio = game.audio, sfx0 = audio?.sfx;
    if (sfx0) audio.sfx = function (name, at, ...rest) { try { if (NOISY[name] != null && near(at) && !pc.inside) noise(NOISY[name], `a ${name} near Pip`, name); } catch { /* */ } return sfx0.call(this, name, at, ...rest); };
    try { V.Acts?.on?.("noise", (d) => { if (d.why === "peek" || d.why === "hideIn" || d.why === "walk") return; noise(d.db, ACT_WORDS[d.why] ?? "a noise Pip made", d.why === "knock" ? "door" : "thump"); }); } catch { /* */ }
    try { V.Damage?.on?.("obj.broken", () => noise(-10, "something breaking", "crash")); } catch { /* */ }
    let runT = 0;
    function noisy(dt) { if (pc.state === "run" && !pc.inside) { if ((runT -= dt) <= 0) { runT = 0.5; noise(-14, ACT_WORDS.run, "thump"); } } else runT = 0; }   // (walking, crawling and sneaking: quiet)
    let syncT = 0;
    const upd = vil.update;
    vil.update = (rdt) => { const r = upd(rdt); try { if ((syncT -= rdt) <= 0) { syncT = 0.25; sync(); } cuddle(Math.min(0.1, rdt)); noisy(Math.min(0.1, rdt)); } catch (e) { if (!vil.update.warned) { vil.update.warned = true; console.warn("critter acts:", e); } } return r; };
    const api = { reactions: X, stats: C.stats, log: C.log, held: () => (C.held ? { id: C.held.id, t: C.held.t } : null), allow, sync, noise };
    game.critterActs = api;
    return api;
  }
  V.CritterActs = { install };
  if (typeof module !== "undefined" && module.exports) module.exports = V.CritterActs;
})(typeof window !== "undefined" ? window : globalThis);
