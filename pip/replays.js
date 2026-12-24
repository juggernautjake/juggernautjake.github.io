// The Cutscenes player: every cutscene and story moment, ready to watch again whenever you like, with nothing to unlock
// first, and without changing the game. (The standalone page's "Cutscenes" card; in Dayspring, Esc → Cutscenes.)
//   game.replays = Village.Replays.install(game) → { list() → [{ id, name, about }], play(id, { then }), stop(), playing (id | null) }
// The list comes from the scene system (creator C27): the hand-made scenes' documents (assets/cutscenes/hm_*.json,
// handmade.replay: the same four as ever, in the same order), then the data cutscenes marked replay; LIST below is the
// fallback when the scene player isn't there. play(id, { then }): then(game) runs right after the scene starts in the
// sandbox (the Scenes workspace's test play from a beat: the letter from the strike, the bedroom from the roll…).
// A replay runs the real scene in a sandbox:
//   · the save: while it plays, every "pip-village-…" key in localStorage (but the player's own settings: style, volume,
//     mute, music, location) is written to a shadow copy that's thrown away when it ends: no story progress, no items,
//     nothing marked as seen;
//   · the running game: what the scene changes is put back the way it was: Pip (where he stands, his hands, his
//     pockets), the world's things (the training dummy the storm breaks, anything that popped out), the treasure holes,
//     the yard after the storm, the story, the sword's "first time", the sky clock.
// A chip at the top of the stage says it's a replay and has a Stop button (Esc or a click stops the bedroom cutscene).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const PASS = /^pip-village-(style|volume|muted|music|settings|location)$/;   // (the player's settings: changing them mid-replay sticks)
  const LIST = [
    { id: "sword", name: "Dawnbringer", about: "The first time Pip holds the sword: the world dims and he lifts it to the sky." },
    { id: "letter", name: "The sealed letter", about: "Pip reads the letter aloud and the storm rolls in. You play the storm: try the sword on the dummy, or head inside. It runs on into the night and the morning after." },
    { id: "bedroomStorm", name: "The storm in the night", about: "Pip's bedroom: the lightning, the face in the clouds, the candle blown out." },
    { id: "morning", name: "The morning after", about: "Out the door into a yard full of puddles and a broken branch." },
  ];
  // (sandboxes a hand-made scene's test play can use that aren't on the list: creator C27)
  const KINDS = { treasure: { id: "treasure", name: "The treasure maps", about: "A bird brings the next map." } };

  // ---- the save's shadow: localStorage reads and writes of the game's keys go to a throwaway copy
  function shadowSave() {
    const P = root.Storage?.prototype, ls = (() => { try { return root.localStorage; } catch { return null; } })();
    if (!P || !ls) return () => {};
    const real = { get: P.getItem, set: P.setItem, rem: P.removeItem }, sh = new Map();
    const mine = (st, k) => st === ls && typeof k === "string" && k.startsWith("pip-village-") && !PASS.test(k);
    P.getItem = function (k) { if (mine(this, k) && sh.has(k)) return sh.get(k); return real.get.call(this, k); };
    P.setItem = function (k, v) { if (mine(this, k)) { sh.set(k, String(v)); return; } return real.set.call(this, k, v); };
    P.removeItem = function (k) { if (mine(this, k)) { sh.set(k, null); return; } return real.rem.call(this, k); };
    return () => { P.getItem = real.get; P.setItem = real.set; P.removeItem = real.rem; sh.clear(); };
  }

  function install(game) {
    const R = { playing: null };
    const pc = game.pc, vil = game.vil;
    let unshadow = null, snap = null, poll = 0, seen = {}, t0 = 0, chip = null, endAt = 0, endDelay = 6000;

    // ---- what the scene may change in the running game
    function snapshot() {
      const s = {};
      s.pc = { x: pc.x, y: pc.y, z: pc.z ?? 0, dir: pc.dir, hp: pc.hp, stam: pc.stam, mood: pc.mood, moodT: pc.moodT, weapon: pc.weapon, weaponObj: pc.weaponObj, holstered: pc.holstered };
      s.slots = JSON.stringify(game.inv?.slots ?? []);
      s.arms = game.arms ? { hand: game.arms.hand, back: game.arms.back } : null;
      s.world = new Map((game.world?.all?.() ?? []).map((o) => [o.id, { ...o }]));
      s.sword = game.sword ? { met: game.sword.met } : null;
      const T = game.treasure; s.treasure = T?.state ? JSON.stringify(T.state) : null; s.chests = T?.chests?.length ?? 0;
      s.after = game.after?.state ? JSON.stringify(game.after.state) : null;
      s.sky = vil.clock?.st?.mode ?? "auto";
      s.style = game.style;
      return s;
    }
    function restore(s, kind) {
      // the scene itself first (the cutscene stopped without anything after it; the story's jobs stopped), then the rest
      if (game.cutscene?.playing) { try { game.cutscene.replay = true; game.cutscene.skip(); } catch { /* */ } }
      if (game.scenes?.playing && !game.scenes.legacyOn) { try { game.scenes.stop(); } catch { /* */ } }   // (a data cutscene stopped part-way: no outcomes, lives given back; not one that's playing this hand-made scene as a step: C27)
      if (kind === "letter" || kind === "morning") { try { game.story?.replayReset?.(); } catch (e) { console.warn("replay: the story", e); } }
      if (!game.story?.storm || game.story.storm.phase === "idle") { try { game.audio?.hush?.(0); } catch { /* */ } }
      // the sword's moment
      if (game.sword && s.sword) { game.sword.met = s.sword.met; game.sword.pending = false; if (game.sword.moment) { game.sword.moment = null; if (game.moment?.kind === "sword") game.moment = null; if (vil.reserved?.id === "sword") vil.reserved = null; } }
      if (game.special && /^sword/.test(game.special.anim ?? "")) { game.special = null; pc.state = "idle"; pc.anim = "idle"; }
      // the world's things: anything new goes, everything else back as it was (the dummy stands again)
      const W = game.world;
      if (W?.all) {
        for (const o of [...W.all()]) {
          const was = s.world.get(o.id);
          if (!was) { W.remove(o.id); continue; }
          for (const k of Object.keys(o)) if (!(k in was)) delete o[k];
          Object.assign(o, was);
        }
        for (const [id, was] of s.world) if (!W.get(id)) { try { const o = W.add({ ...was }); if (o && o.id !== id) o.id = id; } catch { /* */ } }
      }
      // his pockets and his hands
      const inv = game.inv;
      if (inv) { try { const a = JSON.parse(s.slots); inv.slots.splice(0, inv.slots.length, ...a); inv.render?.(); inv.sync?.(); } catch (e) { console.warn("replay: the pockets", e); } }
      if (game.arms && s.arms) { game.arms.hand = s.arms.hand; game.arms.back = s.arms.back; }
      Object.assign(pc, { x: s.pc.x, y: s.pc.y, dir: s.pc.dir, vx: 0, vy: 0, hp: s.pc.hp, stam: s.pc.stam, weapon: s.pc.weapon, weaponObj: s.pc.weaponObj, holstered: s.pc.holstered });
      if (s.pc.mood != null) { pc.mood = s.pc.mood; pc.moodT = s.pc.moodT; }
      if (!game.special && !["sitting", "lying", "sitGround", "sleep"].includes(pc.state)) { pc.state = "idle"; pc.anim = "idle"; }
      // the treasure (the holes, a chest that popped out), the yard after the storm, the sky
      const T = game.treasure;
      if (T?.state && s.treasure) { try { const cur = T.state, was = JSON.parse(s.treasure); for (const k of Object.keys(cur)) delete cur[k]; Object.assign(cur, was); } catch (e) { console.warn("replay: the treasure", e); } }
      if (T?.chests && T.chests.length > s.chests) T.chests.length = s.chests;
      if (game.after?.replayRestore && s.after != null) game.after.replayRestore(s.after);
      try { vil.setSky(s.sky); } catch { /* */ }
      try { game.arms?.sync?.(0); } catch { /* */ }
    }

    // ---- the chip: "Replay · <name> · Stop"
    function showChip(name) {
      if (!chip) {
        chip = document.createElement("div"); chip.className = "rp-chip";
        chip.style.cssText = "position:absolute;top:8px;left:50%;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:8px;padding:3px 4px 3px 10px;border-radius:999px;background:#11161be0;border:1px solid #2a1c24;color:#f4ecd8;font:600 .72rem 'Pixelify Sans',monospace;pointer-events:auto;box-shadow:0 2px 8px #0008";
        chip.innerHTML = `<span aria-live="polite"></span><button type="button" style="font:inherit;cursor:pointer;border:0;border-radius:999px;padding:3px 10px;background:#c25a5a;color:#fff">Stop</button>`;
        chip.querySelector("button").addEventListener("click", (e) => { e.stopPropagation(); R.stop(); });
        chip.addEventListener("pointerdown", (e) => e.stopPropagation());
        (game.overlay ?? document.body).appendChild(chip);
      }
      chip.querySelector("span").textContent = `🎬 Replay: ${name}`;
      chip.hidden = false; chip.style.display = "flex";
    }

    // ---- watching for the end of each kind
    function tick() {
      if (!R.playing) return;
      const now = performance.now(), el = (now - t0) / 1000, cs = game.cutscene, st = game.story?.state?.() ?? {};
      if (cs?.playing) seen.cut = true;
      if (st.open || st.phase !== "idle") seen.story = true;
      let done = false;
      if (R.playing === "sword") { if (game.sword?.moment) seen.moment = true; done = (seen.moment && !game.sword.moment && !game.sword.pending) || (el > 4 && !seen.moment && !game.sword?.pending) || el > 20; }
      else if (R.playing === "letter") done = seen.cut && !cs?.playing && !st.open && st.phase === "idle" && !game.story?.storm?.goingIn;
      else if (R.playing === "morning") done = el > 2 && !st.open;
      else if (R.playing === "treasure") { const T = game.treasure; if (T?.flight) seen.flight = true; done = (seen.flight && !T?.flight && !T?.drops?.length) || el > 25; }
      if (done && !endAt) endAt = now + endDelay;
      if (endAt && now >= endAt) R.stop();
    }

    function start(id, o = {}) {
      const item = LIST.find((x) => x.id === id) ?? KINDS[id] ?? game.scenes?.replayItem?.(id); if (!item) return false;
      if (R.playing) R.stop();
      // (the real story in the middle of happening: a replay would trample it, so it waits)
      const st0 = game.story?.state?.() ?? {};
      if ((id === "letter" || id === "morning") && (st0.open || st0.phase !== "idle" || game.cutscene?.playing)) { R.busy = "The story's happening right now: try again in a moment."; return false; }
      if (game.moment) { R.busy = "Pip's in the middle of something: try again in a moment."; return false; }
      R.busy = null;
      if (game.cutscene?.playing) { try { game.cutscene.skip(); } catch { /* */ } }
      try { game.inv?.close?.(); } catch { /* */ }
      snap = snapshot(); unshadow = shadowSave();
      R.playing = id; seen = {}; t0 = performance.now(); endAt = 0;
      showChip(item.name);
      let ok = false;
      try {
        if (id === "bedroomStorm") ok = game.cutscene?.play("bedroomStorm", { replay: true, onDone: () => { if (R.playing === "bedroomStorm") R.stop(); } }) !== false && Boolean(game.cutscene);
        else if (item.scene) { ok = game.scenes.play(id, { replay: true, onDone: () => { if (R.playing === id) R.stop(); } }); if (!ok) R.busy = game.scenes.busy ?? null; }   // (a data cutscene: its own end calls Stop)
        else if (id === "sword") {
          if (!game.arms?.has?.("sword")) game.inv?.add?.("sword", 1);   // (lent for the replay: it goes back after)
          if (!game.sword?.pending && !game.sword?.moment) game.swordMoment?.();
          ok = Boolean(game.sword?.pending || game.sword?.moment);
        } else if (id === "letter") ok = Boolean(game.story?.debugRead?.({}));
        else if (id === "morning") ok = Boolean(game.story?.debugMorningAfter?.());
        else if (id === "treasure") { const T = game.treasure?.debug, s = T?.status?.(); ok = Boolean(T && T.deliver(s?.next ?? "gold")); }
        if (ok && typeof o.then === "function") o.then(game);   // (C27: from a beat)
      } catch (e) { console.warn("replay:", id, e); ok = false; }
      if (!ok) { R.stop(); return false; }
      if (id !== "bedroomStorm" && !item.scene) poll = setInterval(tick, 250);
      endAt = 0; endDelay = id === "sword" ? 1200 : id === "treasure" ? 4000 : 6000;
      return true;
    }
    R.stop = () => {
      if (!R.playing) return false;
      const s = snap, kind = R.playing; R.playing = null; snap = null;
      if (poll) { clearInterval(poll); poll = 0; }
      if (chip) { chip.hidden = true; chip.style.display = "none"; }   // (its inline display:flex would beat [hidden])
      // (the real save comes back first, so what's put back is read from it; anything written while putting things back
      // still goes to a throwaway copy)
      if (unshadow) { unshadow(); unshadow = null; }
      const again = shadowSave();
      try { if (s) restore(s, kind); } catch (e) { console.warn("replay: putting things back", e); }
      again();
      return true;
    };
    R.play = (id, o) => start(id, o);
    // (C27: from the scene system: the hand-made ones from their documents, then the data cutscenes marked replay; the
    // built-in four if the scene player or the documents aren't there)
    R.list = () => {
      const all = game.scenes?.replayList?.() ?? [], hand = all.filter((x) => x.handmade);
      return [...(hand.length ? hand.map(({ id, name, about }) => ({ id, name, about })) : LIST.map((x) => ({ ...x }))), ...all.filter((x) => !x.handmade)];
    };
    return R;
  }

  V.Replays = { install, LIST, KINDS };
})(typeof window !== "undefined" ? window : globalThis);
