// Pip's homestead: the ONE game behind both render styles. Everything that happens lives here and in the shared
// village brain (shared/village-core.js): Pip's movement, attacks, stamina and HP (the Dayspring Pip controller),
// the things in the world, the family, the fruit trees, food, the sky and the weather, the sounds. A renderer
// (Village.Renderers["3d"] or ["2d"]) only draws it, so the style can be swapped at any moment, mid-swing, and
// every animation keeps exactly the same timing and every thing keeps exactly the same place and size.
//   const game = Village.Game.create({ stage, canvas, overlay, style })   game.setStyle("2d" | "3d")
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip;
  V.Renderers = V.Renderers || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };

  function create({ stage, canvas, overlay, style = "3d", onEvent = () => {} }) {
    const L = V.makeLayout(1);
    // viewer settings (shared by both styles): what to do when Pip walks behind something, a tree, the house, a tall
    // cupboard: treeView "peek" | "fade" | "outline" | "off" and the peek window's options (shared/village-seethrough.js;
    // the old "Behind a tree" setting moves over once: its old default, outline, becomes the peek window)
    const settings = { treeView: "peek" };
    try { Object.assign(settings, JSON.parse(localStorage.getItem("pip-village-settings") ?? "{}")); } catch { /* */ }
    V.SeeThrough?.migrate(settings);
    // the HUD shows only health and stamina for now: the mana bar comes back later in the game (game.showMana = true;
    // the mana stat itself is still there for items and the dev console: devconsole.js game.manaOn)
    const SHOW_MANA = false;
    const game = { L, settings, showMana: SHOW_MANA, manaOn: () => settings.showMana === true,   // (C43: Settings → Mana bar (testing): off by default, O73; devconsole.js widens it in dev mode)
      sugar: 0, special: null, muted: store.get("pip-village-muted", false), volume: store.get("pip-village-volume", 0.7), music: store.get("pip-village-music", 0.5), focused: false, renderer: null, style: null, t: 0 };

    // ---- the things in Pip's world (shared by both styles)
    const world = P.Interact.create([
      { id: "dummy1", kind: "dummy", ...L.dummies[0] }, { id: "dummy2", kind: "dummy", ...L.dummies[1] },
      { id: "club", kind: "club", ...L.club },
      // Mom's rocker on the porch: Pip can sit in it whenever she isn't (the porch draws the chair; this is the seat)
      // (16 wide: the runners' ±8, as the yard's nav box; 18 left a 5 px pocket by the porch's right end that he was
      // wedged in, one collider pushing him into the rocker and the other out: the move fuzz, c29-tavern 2D)
      { id: "momRocker", kind: "rocker", x: L.momChair.x, y: L.momChair.y, footprint: { w: 16, h: 5 }, anchor: { x: 0, y: 1 }, facing: "S", actions: ["sit"], labels: { sit: "Sit in Mom's rocker" }, radius: 22 },
      { id: "sack", kind: "sack", x: L.club.x + 46, y: L.club.y + 40 },
      // (Pip's stool and hay bed are no longer out in the yard; his sit / bed moves stay in the library for indoors later)
      { id: "appleTree", kind: "fruitTree", ...L.appleTree }, { id: "pearTree", kind: "fruitTree", ...L.pearTree },
      // the big trees can be whacked too (sometimes a stick falls out)
      ...L.trees.map((t, i) => ({ id: "tree" + i, kind: "bigTree", x: t.x, y: t.y })),
      // a few shiny pebbles to find around the yard (pocket them!)
      ...[[-96, -30], [70, -20], [130, 120], [-200, 40]].map(([x, y], i) => ({ id: "pebble" + i, kind: "pebble", x, y })),
    ]);
    // the fruit trees: a few pieces of fruit on the branches; a few good whacks shake them loose; they grow back
    // the fruit's rhythm: every 5 minutes a tree grows one more piece (up to 4); every 5 minutes after a piece has
    // grown, it has a 1 in 4 chance of dropping on its own
    const GROW_EVERY = 300, DROP_EVERY = 300, DROP_CHANCE = 0.25, MAX_FRUIT = 4, MAX_GROUND = 4;
    // (never more than MAX_GROUND apples and pears lying about at once: past that, ripe fruit just stays up in the tree)
    const groundFruit = () => world.all().filter((o) => (o.kind === "apple" || o.kind === "pear") && !o.held).length;
    const FRUIT_SLOTS = [[-0.55, 0.35], [0.5, 0.42], [-0.15, 0.62], [0.25, 0.2], [0.7, 0.68], [-0.7, 0.66]];
    for (const [id, kind] of [["appleTree", "apple"], ["pearTree", "pear"]]) {
      const o = world.get(id); o.fruitKind = kind; o.hits = 0; o.regrow = 0; o.flash = 0;
      // four places for fruit on each tree; it starts with a few
      o.fruit = FRUIT_SLOTS.slice(0, 4).map(([u, v], i) => ({ u, v, grow: i < 3 ? 1 : 0, t: Math.random() * GROW_EVERY }));
      o.growT = Math.random() * GROW_EVERY;
    }

    // ---- sound: Pip's own (the engine's) and the homestead's
    const pipAudio = P.Audio.create({ volume: () => game.volume });
    const vAudio = V.Audio.create({ volume: () => game.volume, muted: () => game.muted, music: () => game.music });
    if (game.muted) pipAudio.mute(true);

    // ---- Pip
    const pc = P.Controller.create({ world, audio: pipAudio, onEvent: pipEvent, fx: (k, d) => game.renderer?.fx(k, d), x: L.pipStart.x, y: L.pipStart.y });
    pc.navSlide = true;   // (caught on a corner by a pixel or two, he slides round it: vil.collide, shared/village-core.js)
    // (in the homestead the mouse wheel steps through the hotbar, not a jump: the middle button still jumps)
    const input = P.Input.create({ el: canvas, bindings: { ...P.Input.DEFAULTS, mouse: { ...P.Input.DEFAULTS.mouse, wheelJump: false } }, toWorld: (x, y) => game.renderer?.toWorld(x, y) ?? { x: pc.x, y: pc.y }, active: () => game.focused });

    // ---- the village (the family, the sky, the story) and what it asks of Pip
    const host = {
      pip: () => ({ x: pc.x, y: pc.y, z: pc.z + (pc.ground ?? 0), dir: pc.dir, moving: Math.hypot(pc.vx, pc.vy) > 2, running: pc.state === "run", busy: game.busyMove() || !["idle", "walk", "run", "fidget", "sleep"].includes(pc.state), state: game.busyMove() ? "special" : pc.state }),
      pipDo: (kind, o = {}) => { if (kind === "tryOn") pc.trying = o.item; return doSpecial(kind === "pat" ? "pat" : kind, { ...o, force: true, onDone: () => { pc.trying = null; } }); },
      pipGoTo: (x, y, then) => Boolean(pc.goTo?.(x, y, then)),   // (to where a scene wants him: Mom's hand-over spot)
      pipFace: (x, y) => { const dx = x - pc.x, dy = y - pc.y; if (Math.hypot(dx, dy) > 1) pc.dir = pc.dirOf(dx, dy); },
      heal: (n) => pc.heal(n),
      sugarRush: (sec) => { game.sugar = sec; },
      pipSay: (t, m) => pc.say(t, m),
    };
    host.spawn = (kind, x, y, o = {}) => { const ob = world.add({ kind, x, y }); Object.assign(ob, o); return ob; };
    host.find = (kind) => world.all().filter((o) => o.kind === kind && !o.held);
    host.remove = (ob) => world.remove(ob.id);
    const vil = V.create({ host, audio: vAudio, scale: 1, location: V.Location?.get() });
    vil.pipPos = () => ({ x: pc.x, y: pc.y, dir: pc.dir, running: pc.state === "run" });
    const worms = V.Worms.create({ vil, fruits: () => world.all().filter((o) => o.kind === "apple" || o.kind === "pear"), sfx: (n, at) => vAudio.sfx(n, at), pip: () => vil.pipPos() });
    game.worms = worms;
    game.vil = vil; game.pc = pc; game.world = world; game.input = input; game.audio = vAudio; game.pipAudio = pipAudio;
    game.host = host;   // (the house wraps host.pip while Pip's inside: shared/village-house.js)

    // ---- Pip's homestead moves: played with the shared animation library, so both styles match frame for frame
    function doSpecial(anim, o = {}) {
      const an = P.Anims.get(anim); if (!an) return 0;
      // one move at a time: a village scene (o.force) takes over cleanly; anything else waits until he's free
      // (dancing or whistling along is only idling: anything he is asked to do takes over from it)
      if (game.special) { const s = game.special, idle = s.anim === "banjoDance" || s.anim === "whistle" || s.anim === "bopAlong"; if (!o.force && !idle) return 0; game.special = null; if (s.anim === "whistle") vil.stopWhistle(); }
      if (game.bow?.state && game.bow.state !== "idle") game.bow.cancel();
      if (pc.carrying && !["eatFruit"].includes(anim)) { /* hands full: still fine, the carried thing waits */ }
      if (!game.special && !["idle", "walk", "run", "tiptoe", "fidget", "sleep", "village"].includes(pc.state)) pc.cancelMove?.();   // (taking over a move: its chain, lunge and throw end cleanly: engine/controller.js)
      game.special = { anim, fi: 0, at: 0, loop: Boolean(an.loop), until: o.until ?? null, eat: o.eat ?? null, onDone: o.onDone ?? null, onEvent: o.onEvent ?? null };
      pc.vx = pc.vy = 0; pc.state = "village"; pc.anim = anim; pc.fi = 0; pc.at = 0;
      if (o.x != null) host.pipFace(o.x, o.y);
      onSpecialFrame(anim, 0);
      return an.loop ? (o.until ?? 0) : P.Anims.total(anim) / 1000;
    }
    function endSpecial() {
      const s = game.special; game.special = null;
      pc.state = "idle"; pc.anim = "idle"; pc.fi = 0; pc.at = 0; pc.eating = null;
      // (taken over in the air, a hit mid-jump: he comes back down instead of standing on thin air)
      if (pc.z > 0.5) { pc.state = "air"; pc.anim = "air"; pc.vz = Math.min(0, pc.vz || 0); }
      s?.onDone?.();
    }
    function onSpecialFrame(anim, i) {
      const ev = P.Anims.get(anim)?.frames[i]?.ev; if (!ev) return;
      try { game.special?.onEvent?.(ev); } catch (e) { console.warn(e); }
      if (P.Anims.get(anim)?.custom) { try { V.Actions?.onPipFrame?.(anim, i, game, pc); } catch (e) { console.warn(e); } }   // (creator C17: an Action Studio action's events)
      const at = { x: pc.x, y: pc.y };
      switch (ev) {
        case "pat": vAudio.sfx("pat", at); break;
        case "rub": vAudio.sfx("scritch", at); break;
        case "chomp": case "crunch": vAudio.sfx(ev === "crunch" ? "crunch" : "bigChomp", at); if (ev === "crunch") for (let k = 0; k < 4; k++) vil.parts.push({ type: "crumb", x: pc.x + rnd(-4, 4), y: pc.y, z: 26, vx: rnd(-30, 30), vy: 0, vz: rnd(20, 50), grav: 240, t: 0, life: 0.8, c: pc.eating === "pear" ? "#e8ec9a" : "#fff4d8" }); break;
        case "inhale": pipAudio.noise?.({ dur: 0.3, vol: 0.03, type: "bandpass", f0: 1200, f1: 2400 }); break;
        case "gulp": vAudio.sfx("gulp", at); break;
        case "nom": vAudio.sfx("nom", at); break;
        case "toss": vAudio.sfx("whoosh", at); break;
        case "flex": vAudio.sfx("flex", at); break;
        case "sparkle": game.renderer?.fx("sparkle", { n: 3 }); break;
        case "yum": vAudio.sfx("heal", at); pc.mood = "happy"; pc.moodT = 2; break;
        case "note": game.renderer?.fx("notes", { n: 1 }); break;
        case "stand": pipAudio.sfx("pop"); break;
        case "pocket": vAudio.sfx("pat", at); break;
        case "pat": if (anim === "pocket") vAudio.sfx("bloop", at); break;
      }
    }
    function tickSpecial(dt, it) {
      const s = game.special, an = P.Anims.get(s.anim);
      // a loop (the whistle) ends when Pip moves or does anything
      // (and that same press is his: an attack or a jump happens right away, and he doesn't fall straight back into the dance)
      if (s.loop && (it.any || Math.hypot(it.mx, it.my) > 0.2 || it.attack || it.jump || it.interact)) { if (s.anim === "whistle") vil.stopWhistle(); endSpecial(); pc.idleT = 0; return; }
      if (game.combat?.cancel?.(it)) return;   // (creator C39: a combat move's cancel window: the press ends it and the controller takes it this frame)
      // dancing to the banjo: the frame comes straight from the song's beat (so both styles, and the music, agree)
      // (GrandPip's other two tunes: no Hoedown, a simple sway and toe-tap in time, one sway a bar for the waltz)
      if (s.anim === "bopAlong") {
        const G = vil.groove;
        if (!G?.on) { endSpecial(); pc.idleT = 0; pc.sleepAt = rnd(...pc.stats.sleepAfter); pc.fidgetAt = rnd(...pc.stats.fidgetEvery); return; }
        const per = (V.Audio?.TUNES?.[G.tune]?.epb ?? 8) === 6 ? 3 : 2, N = an.frames.length, fi = Math.floor(((Math.max(0, G.beat) % per) / per) * N) % N;
        if (fi !== pc.fi) { pc.fi = fi; onSpecialFrame(s.anim, fi); }
        pc.at = 0; pc.dir = "S";
        pc.blinkT -= dt; if (pc.blinkT <= 0) { pc.blinking = 0.12; pc.blinkT = rnd(2, 4.5); } if (pc.blinking > 0) pc.blinking -= dt;
        return;
      }
      if (s.anim === "banjoDance") {
        const G = vil.groove;
        if (!G?.on) { endSpecial(); pc.idleT = 0; pc.sleepAt = rnd(...pc.stats.sleepAfter); pc.fidgetAt = rnd(...pc.stats.fidgetEvery); if (Math.random() < 0.6) pc.say(["Yee-haw!", "Again, GrandPip!", "Hup!"][Math.floor(Math.random() * 3)]); return; }
        // one frame per eighth note: the whole 40-beat routine is 80 frames (the ta-da holds at the end); a short loop wraps
        const N = an.frames.length, e = Math.max(0, G.beat * 2);
        const fi = N >= 80 ? Math.min(N - 1, Math.floor(e)) : Math.floor(e % N), ms = (e % 1) * (an.frames[fi]?.d ?? 227);
        if (fi !== pc.fi) { pc.fi = fi; onSpecialFrame(s.anim, fi); }
        pc.at = ms;
        pc.dir = vil.danceDir("S", G.beat);   // the Hoedown: facing front, spinning right then left with the routine
        pc.blinkT -= dt; if (pc.blinkT <= 0) { pc.blinking = 0.12; pc.blinkT = rnd(2, 4.5); } if (pc.blinking > 0) pc.blinking -= dt;
        return;
      }
      pc.at += dt * 1000;
      for (let g = 0; g < 40; g++) {
        const f = an.frames[pc.fi]; if (!f || pc.at < f.d) break;
        if (pc.fi < an.frames.length - 1) { pc.at -= f.d; pc.fi++; onSpecialFrame(s.anim, pc.fi); }
        else if (s.loop) { pc.at -= f.d; pc.fi = 0; onSpecialFrame(s.anim, 0); }
        else { endSpecial(); return; }
      }
      if (s.until != null) { s.until -= dt; if (s.until <= 0 && s.loop) { if (s.anim === "whistle") vil.stopWhistle(); endSpecial(); } }
      pc.blinkT -= dt; if (pc.blinkT <= 0) { pc.blinking = 0.12; pc.blinkT = rnd(2, 4.5); } if (pc.blinking > 0) pc.blinking -= dt;
      if (pc.talk) { pc.talk.t += dt; if (pc.talk.t > 3) pc.talk = null; }
    }

    // ---- eating fruit (from the ground or from his hands)
    function eatFruit(obj) {
      // a worm in it! the bite scene: nose to nose, arm's length… then he finishes it, or gives it back to the worm
      if (worms.wormIn(obj)) return wormyBite(obj);
      const kind = obj.kind; worms.onEat(obj);
      if (pc.carrying === obj) { pc.carrying = null; }
      world.remove(obj.id);
      return eat(kind, V.Inventory.ITEMS[kind]);
    }
    function wormyBite(obj) {
      const kind = obj.kind, def = V.Inventory.ITEMS[kind], variant = Math.random() < 0.7 ? "out" : "keep";
      worms.biteScene(obj, variant);
      if (pc.carrying === obj) pc.carrying = null;
      world.remove(obj.id);
      pc.eating = kind;
      return doSpecial("wormBite", { force: true, onEvent: (ev) => { worms.cue(ev); if (ev === "eek") pc.say(pick(["Eep!", "Whoa!", "AH!"]), "surprised"); }, onDone: () => {
        if (variant === "out") { pc.say(pick(["…Still good!", "Huh. More for me!", "Bye, little guy!"]), "happy"); setTimeout(() => eat(kind, def), 0); }
        else setTimeout(() => doSpecial("wormGiveBack", { force: true, onEvent: (ev) => { if (ev === "place") { const o = world.add({ kind, x: pc.x + 3, y: pc.y + 9 }); worms.homeIn(o); } }, onDone: () => pc.say(pick(["You can keep it, little guy.", "It's all yours!"]), "happy") }), 0);
      } });
    }
    // eat anything (the right animation, then its effect: HP, stamina, a sugar rush, big muscles)
    function eat(kind, def) {
      const f = def?.food; if (!f) return 0;
      pc.eating = kind === "pieSlice" ? "pie" : kind;
      const after = () => {
        if (f.heal) { pc.heal(f.heal); vil.parts.push({ type: "plus", text: "+" + f.heal, x: pc.x, y: pc.y, z: 46, vx: 0, vy: 0, vz: 14, t: 0, life: 1.3, c: "#7ee38b", s: 1 }); vAudio.sfx("heal", pc); }
        if (f.stamina) pc.stam = Math.min(pc.stats.staminaMax, pc.stam + f.stamina);
        if (f.sugar) { game.sugar = f.sugar; vAudio.sfx("sugar", pc); vil.parts.push({ type: "word", text: "SUGAR RUSH!", x: pc.x, y: pc.y, z: 54, vx: 0, vy: 0, vz: 12, t: 0, life: 1.6, c: "#ffd27a", s: 1 }); }
        if (f.flex) setTimeout(() => doSpecial("flex", { force: true }), 0);
      };
      pc.say(pick(def.lines ?? ["Yum!"]), "happy");
      if (kind === "leg") vAudio.sfx("bigChomp", pc);
      return doSpecial(f.anim, { onDone: after });
    }
    game.eat = eat; game.doSpecial = doSpecial; game.endSpecial = endSpecial;
    // busy with a real move (dancing or whistling along to the theme is only idling: anything else takes over)
    game.busyMove = () => Boolean(game.special) && !["banjoDance", "whistle", "bopAlong"].includes(game.special.anim);
    // anything asked of him (talking to Dayspring, picking something up, an emote) ends dancing along first
    for (const k of ["chat", "interact", "emote", "wake"]) if (typeof pc[k] === "function") { const orig = pc[k].bind(pc); pc[k] = (...args) => { if (game.special && !game.busyMove()) endSpecial(); return orig(...args); }; }
    const EDIBLE = new Set(["apple", "pear", "pieSlice", "leg"]);
    const nearPocketable = () => world.all().filter((o) => V.Inventory.ITEMS[o.kind] && !o.held && !(o.z > 0.5)).map((o) => ({ o, d: Math.hypot(o.x - pc.x, (o.y - pc.y) * 1.3) })).filter((h) => h.d < 18).sort((a, b) => a.d - b.d)[0]?.o ?? null;
    const nearFruit = () => world.all().filter((o) => EDIBLE.has(o.kind) && !o.held && !(o.z > 0.5)).map((o) => ({ o, d: Math.hypot(o.x - pc.x, (o.y - pc.y) * 1.3) })).filter((h) => h.d < 18).sort((a, b) => a.d - b.d)[0]?.o ?? null;
    // the trees: on a hit, shake; after a few, the fruit falls (bouncing); it grows back
    function hitTree(o, pow) {
      vil.startle?.(o.x, o.y, 90);   // (the birds in it, and round it, go)
      vAudio.sfx("treeShake", { x: o.x, y: o.y, k: Math.min(1.8, 0.6 + 0.3 * (pow ?? 1)) });
      // (a mighty blow counts for more: Dawnbringer's slashes shake loose more, its enchanted strike most of all)
      const extra = (pow > 1.5 ? 1 : 0) + (pow > 4 ? 1 : 0) + (pow > 8 ? 1 : 0);
      o.hits = (o.hits ?? 0) + 1 + extra;
      // any tree gives sticks (only the fruit trees give fruit): its own count, so a fruit tree running out of fruit
      // doesn't reset it; a good chance from the 3rd whack, a sure thing by the 5th; a short rest per tree; never a pile
      o.stickHits = (o.stickHits ?? 0) + 1 + extra;
      o.stickT ??= -99;
      const looseSticks = world.all().filter((w) => w.kind === "stick" && !w.held).length;
      if (o.stickHits >= 3 && game.t - o.stickT > 5 && looseSticks < 6 && (o.stickHits >= 5 || Math.random() < 0.55)) {
        o.stickT = game.t; o.stickHits = 0;
        const s = world.add({ kind: "stick", x: o.x + rnd(-10, 10), y: o.y + rnd(5, 14) }); s.z = rnd(40, 70); s.vz = 0; s.vx = rnd(-10, 10); s.vy = rnd(2, 8); s.falling = true; s.spin = rnd(-8, 8);
        vAudio.sfx("crack", o); if (Math.random() < 0.6) pc.say(pick(["A stick!", "Ooh, a good stick!", "Stick get!"]), "excited");
      }
      if (o.kind === "bigTree") { for (let k = 0; k < 3 + Math.round(Math.min(pow, 6) * 2); k++) vil.parts.push({ type: "leaf", x: o.x + rnd(-30, 30), y: o.y + rnd(-4, 4), z: rnd(60, 110), vx: rnd(-16, 16), vy: 0, vz: rnd(-6, 4), t: 0, life: rnd(1.8, 2.8), c: pick(V.Seasons?.shakeColors?.() ?? ["#86c056", "#5c9a44", "#b6e07a"]), s: rnd(0, 6), drag: 1.5, grav: 22 }); vAudio.sfx("flutter", o); return; }
      const shakeC = V.Seasons?.shakeColors?.();   // (2026-10-10: a season shown, its petals, gold leaves or snow; null: the greens)
      for (let k = 0; k < 3 + Math.round(Math.min(pow, 6) * 2); k++) vil.parts.push({ type: "leaf", x: o.x + rnd(-22, 22), y: o.y + rnd(-4, 4), z: rnd(40, 80), vx: rnd(-16, 16), vy: 0, vz: rnd(-6, 4), t: 0, life: rnd(1.6, 2.6), c: pick(shakeC ?? (o.fruitKind === "apple" ? ["#5fa04a", "#7cc05a", "#4a8a3e"] : ["#6aa84e", "#8cc864", "#58964a"])), s: rnd(0, 6), drag: 1.5, grav: 22, flutter: 1 });
      game.renderer?.fx("leaves", { x: o.x, y: o.y, z: 60, kind: o.fruitKind });
      vAudio.sfx("flutter", o);
      const ripe = o.fruit.filter((f) => f.grow >= 1);
      if (o.hits >= 3 && ripe.length) {
        // one or two fall per good whack once it's shaken enough
        const room = Math.max(0, MAX_GROUND - groundFruit());
        for (const f of ripe.slice(0, Math.min(room, pow > 8 ? 4 : pow > 1.5 ? 3 : 2))) dropFruit(o, f, 1);
        pc.say(pick(["Fruit!", "Timberrr! …I mean, fruit!", "Got 'em!"]), "excited");
      } else if (o.hits >= 3 && !ripe.length && fruitRule && !fruitRule.keep && game.t - (o.noFruitSaid ?? -99) > 30) {
        o.noFruitSaid = game.t;   // (2026-10-10: the season's bare tree, a word now and then)
        pc.say(fruitRule.phase === "bare" ? pick(["No fruit in winter.", "Nothing up there till summer."]) : pick(["Just blossom so far.", "The fruit comes later."]), "thinking");
      }
    }
    function dropFruit(o, f, k = 1) {
      f.grow = 0; f.t = 0;
      const fx = o.x + f.u * 24, fy = o.y + rnd(4, 14) * (Math.random() < 0.5 ? 1 : 0.6);
      const fo = world.add({ kind: o.fruitKind, x: fx, y: fy }); fo.tree = o.id;   // (which tree it fell from: one worm per tree)
      fo.z = 48 + f.v * 40; fo.vz = rnd(0, 20) * k; fo.vx = rnd(-14, 14) * k; fo.vy = rnd(4, 14) * k; fo.falling = true;
      vAudio.sfx("flutter", o);
      return fo;
    }
    game.dropFruit = dropFruit;
    game.onTreeHit = (o, pow) => hitTree(o, pow);
    // (2026-10-10) the fruit trees' year (Village.Seasons.fruit(): null while no look and no calendar is set up, then all
    // as it always was): no fruit hanging in winter or before late spring, growing only when the season allows, and the
    // fallen fruit cleared as winter comes in (behind the dark: the calendar's switch)
    let fruitRule = null, fruitPhase = null;
    function tickFruitSeason() {
      fruitRule = V.Seasons?.fruit?.() ?? null;
      const ph = fruitRule?.phase ?? null; if (ph === fruitPhase) return; fruitPhase = ph;
      if (fruitRule && !fruitRule.ground) for (const f of world.all().filter((q) => (q.kind === "apple" || q.kind === "pear") && !q.held)) world.remove(f.id);
    }
    game.fruitSeason = () => fruitRule;
    function tickFruit(dt) {
      tickFruitSeason();
      for (const o of world.all()) {
        if (o.kind === "bigTree") { o.wv = (o.wv ?? 0) + (-(o.wobble ?? 0) * 50 - (o.wv ?? 0) * 5) * dt; o.wobble = (o.wobble ?? 0) + o.wv * dt; continue; }
        if (o.rolling) {   // the yarn rolling after a bat, slowing down
          o.x += o.vx * dt; o.y += o.vy * dt; o.vx *= 1 - 2.5 * dt; o.vy *= 1 - 2.5 * dt; o.roll = (o.roll ?? 0) + Math.hypot(o.vx, o.vy) * dt * 0.4;
          vil.collide(o, 3);
          if (Math.hypot(o.vx, o.vy) < 2) { o.rolling = false; o.vx = o.vy = 0; }
          continue;
        }
        if (o.floating) {   // a feather drifting down, rocking side to side
          o.ft = (o.ft ?? 0) + dt; o.z = Math.max(0, o.z - 9 * dt); o.x += Math.sin(o.ft * 2.6) * 10 * dt; o.rock = Math.sin(o.ft * 2.6);
          if (o.z <= 0) { o.floating = false; o.rock = 0; }
          continue;
        }
        if (o.kind === "fruitTree") {
          o.wv = (o.wv ?? 0) + (-(o.wobble ?? 0) * 60 - (o.wv ?? 0) * 5) * dt; o.wobble = (o.wobble ?? 0) + o.wv * dt; if (o.flash > 0) o.flash -= dt;
          const vdt = dt * vil.speed;
          // growing: one new piece every 5 minutes while there's room (it swells in over a few seconds)
          if (fruitRule && !fruitRule.keep) for (const f of o.fruit) if (f.grow > 0) { f.grow = 0; f.t = 0; }
          const on = o.fruit.filter((f) => f.grow > 0);
          if (fruitRule && !fruitRule.grow) o.growT = 0;
          else if (on.length < MAX_FRUIT) { o.growT += vdt; if (o.growT >= GROW_EVERY) { o.growT = 0; const empty = o.fruit.filter((f) => f.grow <= 0); const f = empty[Math.floor(Math.random() * empty.length)]; if (f) { f.grow = 0.01; f.t = 0; } } }
          else o.growT = Math.min(o.growT, GROW_EVERY);
          for (const f of o.fruit) {
            if (f.grow > 0 && f.grow < 1) f.grow = Math.min(1, f.grow + vdt / 4);
            if (f.grow >= 1) { f.t += vdt; if (f.t >= DROP_EVERY) { f.t = 0; if (Math.random() < DROP_CHANCE && groundFruit() < MAX_GROUND) dropFruit(o, f, 0.6); } }
          }
          if (!o.fruit.some((f) => f.grow >= 1)) o.hits = 0;
        } else if (o.falling) {
          o.vz -= 420 * dt; o.z += o.vz * dt; o.x += o.vx * dt; o.y += o.vy * dt;
          if (o.spin) o.ang = (o.ang ?? 0) + o.spin * dt;
          if (o.thrown) { const bx = o.x, by = o.y; if (!game.house?.collideThing?.(o)) vil.collide(o, 3); if (o.x !== bx) o.vx *= -0.3; if (o.y !== by) o.vy *= -0.3; }   // (thrown out of the pockets: it bounces off walls and the yard's edge; indoors, the floor's walls and furniture: creator C40)
          if (o.z <= 0) { o.z = 0; o.spin = 0; if (o.vz < -40) { o.vz *= -0.35; o.vx *= 0.6; o.vy *= 0.6; vAudio.sfx(o.kind === "apple" || o.kind === "pear" ? "fruitDrop" : "thump", o); } else { o.vz = 0; o.falling = false; o.thrown = false; o.vx = o.vy = 0; } }
        }
      }
    }

    // ---- what Pip does tells the village (Biscuit barks at a jig, the cats hop away from a runner)
    let lastRunEvt = 0;
    function pipEvent(type, d) {
      try { game.story?.onEvent?.(type, d); } catch (e) { console.warn(e); }   // (the storm: sword hits on the dummy, letter.js)
      if (type === "pip.hit") { const o = world.get(d.target); if (o?.kind === "fruitTree" || o?.kind === "bigTree") hitTree(o, d.power ?? 1); if (o?.kind === "dummy") { vil.pipEvent("hit"); vAudio.sfx(pc.weapon ? "whack" : "punch", { x: o.x, y: o.y, k: 0.8 }); } }
      if (type === "pip.emote") vil.pipEvent(d?.id === "jig" || d?.anim === "f_jig" ? "jig" : "emote");
      if (type === "pip.fidget") {
        if (d?.id === "f_jig") vil.pipEvent("jig");
        // the rare whistle (a weighted idle like the others): GrandPip's banjo tune, whistled — not while he's playing it
        if (d?.id === "whistle") { const len = vil.canWhistle() ? vil.whistle() : 0; if (len) doSpecial("whistle", { until: len }); else { pc.state = "idle"; pc.anim = "idle"; } }
        if (d?.id === "f_jig" && !vil.canWhistle()) { pc.state = "idle"; pc.anim = "idle"; }
      }
      // the jig's music: two bars of GrandPip's tune, whistled
      // (his whistling belongs to the theme now: he whistles along whenever it plays and he's dancing)
      if (type === "pip.interact" && d?.action === "pickUp") vAudio.sfx("pickup", pc);
      if (type === "pip.say") showPipBubble(d.text);
      if (type === "pip.say") game.pipSaid = { t: game.t, len: String(d?.text ?? "").length };   // (when he last spoke: lines that wait their turn, treasure.js)
      if (type === "pip.equip" || type === "pip.unequip") game.arms?.onEvent(type, d);
      game.sword?.onEvent(type, d);
      game.attacks?.onEvent?.(type, d);   // (a weapon's critical hit: shared/village-attacks.js, gear wave G3)
      onEvent(type, d);
    }

    // ---- the overlay: bubbles, prompts, the "come here" arrow (the same DOM for both styles)
    const ui = V.Sky.createUI(overlay, { toScreen: (x, y, z, size) => game.renderer?.toScreen(x, y, z, size) ?? { x: 0, y: 0 }, avoid: () => game.tips?.rect?.() ?? null, cls: "v" });
    game.ui = ui;
    game.overlay = overlay;
    const inv = V.Inventory.create({ game, overlay });
    game.inv = inv;
    // the mouse wheel over the game steps through the hotbar (down: the next slot, up: the one before, round and round),
    // never the page; a box, the satchel, a menu or anything that scrolls under the pointer keeps its own wheel
    stage?.addEventListener("wheel", (e) => {
      if (e.ctrlKey || !game.focused || game.paused || game.modal?.()) return;
      const stop = stage.parentNode;
      for (let el = e.target; el && el !== stop; el = el.parentElement) {
        if (el.matches?.(".inv-panel, [role=dialog], [role=menu], .pip-card")) return;
        if (el !== stage && el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return;
      }
      e.preventDefault(); inv.wheel(e);
    }, { passive: false });
    V.Crafting?.install(game);
    const bow = V.Bow?.install(game);
    const arms = V.Arms?.install(game);   // (which weapon is in his hand, which on his back: arms.js)
    V.Sword?.install(game);   // (Dawnbringer: its combo, effects and first-time moment: sword.js)
    const tailor = V.Tailoring?.install(game);
    game.story = V.Letter?.install(game) ?? null;   // (the sealed letter and the storm: letter.js)
    game.cutscene = V.Cutscene?.install(game) ?? null;   // (the cinematic bedroom scene after the storm: cutscene.js)
    game.replays = V.Replays?.install(game) ?? null;     // (the Cutscenes player: any scene again, the save untouched: replays.js)
    host.askMom = tailor ? () => tailor.open() : null;
    host.knitOpen = () => Boolean(tailor?.isOpen);   // (Mom gives Pip her attention while her basket's open: shared/village-attention.js)
    host.pipInside = () => Boolean(pc.inside);
    vil.attnBlock = () => Boolean(game.cutscene?.playing || game.story?.isOpen || game.moment || game.scenes?.playing);   // (the true cutscenes: nobody's free to chat)
    host.knitDone = (kind, variant) => tailor?.done(kind, variant);
    host.knitJob = () => tailor?.job?.() ?? null;
    host.knitPick = () => tailor?.pickGift?.() ?? null;   // (which kind of garment her next unasked gift is: fair turns, tailoring.js)   // (what's on Mom's needles: a commission or a surprise, tailoring.js)
    host.knitHave = () => game.wardrobe?.found;   // (the collection so far: Mom's next piece is a little likelier to be a new one)
    host.pocket = (kind) => inv.give(kind);
    // Mom's rounds (village-core "Mom's rounds"): a glass of something (the shared "drink" anim: lift, tip it back,
    // gulp gulp, "Ahh!", hand the glass back; pc.drink.kind colours what's in it, a milk mustache for milk), or a snack
    // (eatFruit with that piece: pc.eating). A little stamina back from either; the sugar rush stays the pie's alone
    const refresh = (n) => { const was = pc.stam; pc.stam = Math.min(pc.stats.staminaMax, pc.stam + n); if (pc.stam - was >= 1) vil.parts.push({ type: "plus", text: "+" + Math.round(pc.stam - was), x: pc.x + 6, y: pc.y, z: 42, vx: 0, vy: 0, vz: 12, t: 0, life: 1.2, c: "#8fd0ff", s: 1 }); };
    host.pipDrink = (kind, onBack) => {
      pc.drink = { kind };
      return doSpecial("drink", { force: true, onEvent: (ev) => {
        if (ev === "ahh") { vAudio.sfx("ahh", pc); pc.say(kind === "milk" ? "Ahh! Milk!" : "Ahh!", "happy"); pc.mood = "happy"; pc.moodT = 2; }
        if (ev === "handBack") onBack?.();
      }, onDone: () => { pc.drink = null; refresh(20); onBack?.(); } });
    };
    host.pipSnack = (piece) => {
      pc.eating = piece; pc.say(pick(["Yum! Thanks, Mom!", "Mmm!", "Ooh, my favourite!"]), "happy");
      return doSpecial("eatFruit", { force: true, onDone: () => { pc.heal(8); vil.parts.push({ type: "plus", text: "+8", x: pc.x, y: pc.y, z: 46, vx: 0, vy: 0, vz: 14, t: 0, life: 1.3, c: "#7ee38b", s: 1 }); refresh(15); } });
    };
    // clothes from Mom: kept in a pocket, worn or not (both styles draw what he's wearing)
    const wardrobe = V.Wardrobe.create(game); game.wardrobe = wardrobe;
    // (game.wear: kind → worn, kept for the renderers that read it)
    Object.defineProperty(game, "wear", { get: () => Object.fromEntries(Object.values(wardrobe.worn).map((k) => [k, true])) });
    game.toggleWear = (kind) => { if (!wardrobe.isWorn(kind) && inv.wearKind?.(kind)) return; if (wardrobe.isWorn(kind) && inv.unwear?.(V.Wardrobe.ITEMS[kind].slot)) return; const on = wardrobe.toggle(kind); pc.say(on ? pick(["Cozy!", "How do I look?", "Fancy!"]) : "Off it comes.", "happy"); vAudio.sfx("pop", pc); onEvent("wear", { ...wardrobe.worn }); };
    // (clothes never take a satchel space: they go to the wardrobe, each to its own slot)
    // (a new piece: worn straight away, what was on that slot going into the satchel; or saved in the satchel; no room: at his feet)
    host.giveClothes = (kind, wear) => { V.Inventory.ensure?.(kind); if (!inv.add(kind, 1)) { wardrobe.own(kind); if (!wear) { inv.spawn?.(kind, pc.x + 10, pc.y + 4); return; } } if (wear) { const i = inv.slots.findIndex((q) => q?.kind === kind); if (i >= 0 && !inv.wearFrom(i)) { const old = wardrobe.worn[V.Wardrobe.ITEMS[kind]?.slot]; V.Inventory.ensure?.(old); inv.slots[i] = old && !V.Wardrobe.ITEMS[old]?.fixed ? { kind: old, n: 1 } : null; wardrobe.wear(kind); } else if (i < 0) wardrobe.wear(kind); } inv.render(); };   // (he's mid try-on, busy: wearFrom says no, so put it on directly)
    game.onWear = () => onEvent("wear", { ...wardrobe.worn });
    inv.settleClothes();
    V.Treasure?.install(game);   // (the shovel, the treasure maps the birds bring, digging: treasure.js)
    V.Gifts?.install(game);      // (gifts for the family, the character sheet game.progress, XP: gifts.js)
    V.Gum?.install(game);        // (bubblegum knits: Pip chews and blows bubbles while he wears one: gum.js)
    V.Held?.install(game);       // (what's in his hand: the hotbar's active slot; click / J uses it: held.js)
    game.interactions = V.Interactions?.install(game) ?? null;   // (an object's interactions: its use animation, idle fidgets, combat moves: shared/village-interactions.js, creator C19)
    V.Ranged?.install(game); V.Attacks?.install(game);   // (bows, crossbows, slings and thrown weapons from data; the weapons' attack sets: gear wave G3)
    game.equip = V.Equip?.install(game) ?? null;   // (equipment from data: wearing, weapons, the shield's block, armour; shared/village-equip.js, creator C12)
    V.Combat?.install(game);   // (the combat runtime: frame data, hitboxes and hurtboxes, parry, the light NPC behaviours, the debug overlay; shared/village-combat.js, creator C39)
    game.mannequin = V.Mannequin?.install(game) ?? null;   // (the display dummy in Pip's room: dress it up; mannequin.js)
    game.storage = V.Storage?.install(game) ?? null;       // (Pip's chest and other containers: storage.js)
    game.knitStation = V.KnitStation?.install(game) ?? null;   // (Mom's yarn basket and needle case: knit-station.js)
    game.house = V.House?.install(game) ?? null;   // (the farm cottage, inside: walk in, both floors, the family indoors; shared/village-house.js)
    game.hearing = V.Hearing?.install(game) ?? null;   // (where Pip hears things from: walls, floors, rooms; shared/village-hearing.js)
    V.Time?.install(game);       // (the time setting: real time or game days, the HUD clock, sleeping to morning: shared/village-time.js)
    V.Episodes?.install(game);   // (story episodes: an episode holds the time of day while it runs: shared/village-episodes.js)
    game.scenes = V.ScenePlayer?.install(game) ?? null;   // (cutscenes as data, played in the live world; their triggers: shared/village-scene-player.js, creator C22)
    game.cast = V.Cast?.install(game) ?? null;   // (characters made in the creator suite, living on the farm once placed or spawned: shared/village-cast.js, creator C11)
    game.wildlife = V.Wildlife?.install(game) ?? null;   // (wild rabbits in the back meadow at dawn and dusk, and Biscuit's chase: shared/village-wildlife.js, creator C52 / C66.5)
    game.calendar = V.Calendar?.install(game) ?? null;   // (the farm's year: seasons from the farm's date, weather per zone, light curves, timed events: shared/village-calendar.js, creator C66)
    game.ambient = V.Ambient?.install(game) ?? null;   // (ambient life: garden beetles and yard birds from the farm's spawn table, decor agents that wake near Pip: shared/village-ambient.js, creator C66.5)
    game.critterActs = V.CritterActs?.install(game) ?? null;   // (Pip's actions near the critters: Catch it! a rabbit, Shoo! a crow or the fox, Pet a hen: shared/village-critter-acts.js, creator C58 CW1)
    game.quests = V.Quests?.install(game) ?? null;   // (quests, light: Pip's journal on L, the treasure maps as a story; conditions and chats: shared/village-dialogue.js; shared/village-quests.js, creator C14)
    game.tips = V.Tips?.install(game) ?? null;   // (now and then a little tip banner slides down from the top: tips.js)
    game.dev = V.DevConsole?.install(game) ?? null;   // (the developer console, ~ : devconsole.js, tools/dev-console.md)
    game.saves = V.Save?.install(game, { canvas, stage }) ?? null;   // (saves v2: the slots, the autosave, export / import: shared/village-save.js, creator C61)
    game.sfx = V.Sfx?.install(game) ?? null;   // (sound events: the breakables' materials, footstep surfaces and footwear: shared/village-sfx.js, creator C72)
    game.soundscape = V.Music?.install(game) ?? null;   // (the soundscape: the music's cues and stingers, the ambience zones, the mix: shared/village-music.js, village-ambience.js, creator C73)
    game.crash = V.Crash?.attach(game, { stage }) ?? null;   // (crash records: the error catcher, the card, Copy the report; nothing sent anywhere: shared/village-crash.js, creator C77.3)
    game.bugs = V.Bugs?.install(game, { canvas, stage }) ?? null;   // (bug notes: F8 in dev mode, ?bug=<id> back to the spot: shared/village-bugs.js, creator C77.2)
    game.captions = V.Captions?.install(game, { canvas }) ?? null;   // (captions and audio accessibility: sound captions, who's speaking, mono; off until the player turns them on: shared/village-captions.js, creator C73.5)
    host.pipSay = (t, m) => pc.say(t, m);
    let pipBubble = null;
    function showPipBubble(text) { pipBubble = { text, life: Math.min(5, 1.6 + text.length * 0.06) }; }
    function prompts() {
      if (game.special || pc.state === "goto" || game.story?.isOpen || game.cutscene?.playing || game.scenes?.locked?.()) return [];
      if (pc.inside && game.house) return game.house.promptsIn();   // (inside the cottage: its own E's)
      const out = vil.prompts().map((q) => ({ ...q, onClick: () => press(q.key) }));
      for (const q of game.story?.prompts?.() ?? []) out.push({ ...q, onClick: () => press(q.key) });
      const fr = nearFruit(), carryingFood = pc.carrying && EDIBLE.has(pc.carrying.kind), pk = nearPocketable();
      const nm = (k) => (V.Inventory.ITEMS[k]?.name ?? k).toLowerCase();
      const title = (o) => P.Interact.nameOf?.(o) ?? V.Inventory.ITEMS[o.kind]?.name ?? o.kind;   // ("Robin feather", "Pattern page (Knitted hat)")
      if (carryingFood) out.push({ id: "eatC", key: "R", label: `Eat the ${nm(pc.carrying.kind)}`, x: pc.x, y: pc.y, z: 58, onClick: () => press("R") });
      else if (fr && !out.length) out.push({ id: "eatG", key: "R", label: `Eat the ${nm(fr.kind)}`, x: fr.x, y: fr.y, z: 22, onClick: () => press("R") });
      const stuck = bow?.nearStuck();
      if (stuck) out.push({ id: "pull", key: "E", label: `Pull out ${stuck.stuck.length > 1 ? "arrows (" + stuck.stuck.length + ")" : "the arrow"}`, x: stuck.x, y: stuck.y, z: 34, onClick: () => press("F") });
      if (pc.carrying && V.Inventory.ITEMS[pc.carrying.kind]) out.push({ id: "pocketC", key: "F", label: `Pocket ${title(pc.carrying)}`, x: pc.x, y: pc.y, z: 68, onClick: () => press("F") });
      else if (pk && !pc.carrying && !out.some((q) => q.key === "F")) out.push({ id: "pocketG", key: "F", label: `Pocket ${title(pk)}`, x: pk.x, y: pk.y, z: 32, onClick: () => press("F") });
      game.house?.promptsOut?.(out);   // ("Go inside" at the front door)
      game.treasure?.prompts?.(out);   // ("Pick up Shovel", "Dig here!")
      game.gifts?.prompts?.(out);      // ("Give Captain's Briar Pipe to GrandPip")
      game.scenes?.triggers?.prompts?.(out);   // (a cutscene an E starts: "Ask about the pie")
      if (!out.some((q) => q.key === "E")) {
        const n = world.nearest(pc);
        if (n && ["idle", "walk", "run", "fidget"].includes(pc.state)) out.push({ id: "use", key: "E", label: n.label, x: n.obj.x + n.obj.anchor.x, y: n.obj.y, z: n.obj.kind === "bed" ? 30 : 24, onClick: () => { pc.interact(); } });
        else if (pc.carrying) out.push({ id: "drop", key: "E", label: `Put down ${title(pc.carrying)}`, x: pc.x, y: pc.y, z: 52, onClick: () => pc.interact() });
      }
      // the weapon in hand: how to use it and how to put it away (or take the slung one out)
      if (arms && !pc.carrying && ["idle", "walk", "run", "fidget", "bow"].includes(pc.state)) for (const q of arms.hints()) out.push({ ...q, x: pc.x, y: pc.y, z: 40 });
      // what's in his hand: what the click and J do with it ("Click: Dig here" · "J: Dig")
      if (game.held && !pc.carrying && ["idle", "walk", "run", "fidget", "tiptoe"].includes(pc.state)) for (const q of game.held.hints()) out.push({ ...q, x: pc.x, y: pc.y, z: 40 });
      return out;
    }
    function press(key) {
      if (V.Acts?.press?.(key)) return true;   // (creator C40.3: hidden, up on a crate, carrying something heavy, E's menu open: shared/village-acts.js answers E first)
      if (game.busyMove()) return false;
      if (game.special) endSpecial();   // (stops dancing along, then does it)
      if (game.house?.press?.(key)) return true;   // (the front door; everything inside the cottage)
      if (pc.inside) {   // (inside: no yard things)
        if (key === "F" && pc.carrying && V.Inventory.ITEMS[pc.carrying.kind]) return inv.pocketCarried();
        if (key === "I") { inv.toggle(); return true; }
        if (key === "R") { const c = pc.carrying; if (c && (c.kind === "apple" || c.kind === "pear")) { eatFruit(c); return true; } return false; }
        if (key === "E" && ["sitting", "lying", "sitGround", "sleep"].includes(pc.state)) { game.wake = true; return true; }
        if (key === "E") return pc.interact();
        return false;
      }
      if (key === "F") {
        if (vil.press("F")) return true;                                       // Mom's food: save it for later
        if (pc.carrying && V.Inventory.ITEMS[pc.carrying.kind]) return inv.pocketCarried();
        const st = bow?.nearStuck(); if (st) { bow.pullOut(st); return true; }
        const pk = nearPocketable(); if (pk) return inv.pocketGround(pk);
        return false;
      }
      if (key === "I") { inv.toggle(); return true; }
      if (key === "R") {
        const c = pc.carrying; if (c && (c.kind === "apple" || c.kind === "pear")) { eatFruit(c); return true; }
        const fr = nearFruit(); if (fr) { eatFruit(fr); return true; }
      }
      if (key === "E" && game.story?.press?.("E")) return true;
      if (key === "E" && game.scenes?.triggers?.press?.("E")) return true;
      if (key === "E" && game.gifts?.press?.()) return true;   // (a gift in hand, next to someone who'd like it)
      if (vil.press(key === "R" ? "R" : "E")) return true;
      if (key === "E" && game.treasure?.press?.()) return true;   // (the shovel, a dig spot)
      // E at a dummy or a tree with arrows in it: pull them all out
      if (key === "E" && bow && !pc.carrying) { const st = bow.nearStuck(); if (st) { bow.pullOut(st); return true; } }
      // E in bed or on the stool: up he gets
      if (key === "E" && ["sitting", "lying", "sitGround", "sleep"].includes(pc.state)) { game.wake = true; return true; }
      if (key === "E") return pc.interact();
      return false;
    }

    // ---- keys (only while the stage has the focus): E and R go to the homestead first; holding E is R
    let eDown = 0, eHandled = false;
    function onKey(e) {
      if (!game.focused || e.target?.closest?.("input, textarea, select, .vloc")) return;
      // the pockets, when open, get the keys first
      if (game.cutscene?.playing && game.cutscene.onKey(e)) { input.clear?.(); return; }   // (a cutscene: Esc skips; T and M still work)
      if (game.scenes?.playing && game.scenes.onKey(e)) { input.clear?.(); return; }   // (a data cutscene: the same rules)
      if (tailor?.isOpen) { tailor.onKey(e); input.clear?.(); return; }
      if (game.mannequin?.isOpen && game.mannequin.onKey(e)) { input.clear?.(); return; }
      if (game.storage?.isOpen && game.storage.onKey(e)) { input.clear?.(); return; }
      if (game.knitStation?.isOpen && game.knitStation.onKey(e)) { input.clear?.(); return; }
      if (game.story?.isOpen) { game.story.onKey(e); input.clear?.(); return; }
      if (game.treasure?.isOpen) { game.treasure.onKey(e); input.clear?.(); return; }
      if (inv.isOpen) { if (inv.onKey(e)) { e.preventDefault(); input.clear?.(); } return; }
      if (e.code === "KeyI" && e.type === "keydown") { e.preventDefault(); if (!e.repeat) { vAudio.unlock(); inv.toggle(); input.clear?.(); } return; }
      // the hotbar: 1–6 pick a slot, Tab / Shift+Tab step through them, X uses (eats, equips, puts away) the picked thing;
      // H puts the weapon in hand away on his back (or takes it back out); Z cycles his moods (the digits were moods once)
      if (/^Digit[1-6]$/.test(e.code) || e.code === "Tab" || e.code === "KeyX" || e.code === "KeyH" || e.code === "KeyZ") {
        e.preventDefault();
        if (e.type !== "keydown" || e.repeat && e.code !== "Tab") return;
        vAudio.unlock();
        if (e.code === "Tab") inv.step(e.shiftKey ? -1 : 1);
        else if (e.code === "KeyX") inv.use(inv.hot);
        else if (e.code === "KeyH") arms?.holster();
        else if (e.code === "KeyZ") input.press("emote");
        else inv.setHot(+e.code.slice(5) - 1);
        return;
      }
      if (e.code === "KeyF") { if (e.type === "keydown" && !e.repeat) { e.preventDefault(); vAudio.unlock(); press("F"); } return; }
      if (e.code === "KeyR") { if (e.type === "keydown" && !e.repeat) { e.preventDefault(); vAudio.unlock(); press("R"); } return; }
      if (e.code === "KeyE") {
        e.preventDefault();
        if (e.type === "keydown" && !e.repeat) {
          vAudio.unlock();
          const hasRub = vil.prompts().some((q) => q.key === "R");
          if (game.house?.wantsE?.() || vil.prompts().length || game.story?.prompts?.().length || game.treasure?.wantsE?.() || game.gifts?.wantsE?.() || bow?.nearStuck() || game.special || ["sitting", "lying", "sitGround", "sleep"].includes(pc.state)) { eDown = performance.now(); eHandled = false; if (!hasRub) { press("E"); eHandled = true; } }
          else { input.onKey(e); }
          setTimeout(() => { if (eDown && !eHandled && performance.now() - eDown >= 440) { eHandled = true; press("R"); } }, 460);
        } else if (e.type === "keyup") { if (eDown && !eHandled) { eHandled = true; press("E"); } eDown = 0; input.onKey(e); }
        return;
      }
      if (e.code === "KeyM" && e.type === "keydown") { setMuted(!game.muted); return; }
      if (input.onKey(e)) e.preventDefault();
    }
    addEventListener("keydown", onKey); addEventListener("keyup", onKey);
    function setMuted(m) { game.muted = m; pipAudio.mute(m); vAudio.refresh(); store.set("pip-village-muted", m); onEvent("mute", { muted: m }); }
    game.setMuted = setMuted;
    game.setVolume = (v) => { game.volume = v; store.set("pip-village-volume", v); vAudio.refresh(); };
    // the soft background music (0 = off); it always steps aside for GrandPip's banjo
    game.setMusic = (v) => { game.music = Math.max(0, Math.min(1, +v || 0)); store.set("pip-village-music", game.music); onEvent("music", { level: game.music }); };
    // (creator C73.5, D-C73-5) the player's own mix on the village page: sound effects, ambience, voices (0..1, saved).
    // Dayspring's game menu sets its own the same way (audio.setMix) and wins there. Nothing saved: the levels as always
    { const m = store.get("pip-village-mix", null); if (m && typeof m === "object") vAudio.setMix(m); }
    game.mixLevels = () => vAudio.mix();
    game.setMix = (k, v) => { const m = { ...(store.get("pip-village-mix", null) ?? {}), [k]: Math.max(0, Math.min(1, +v || 0)) }; store.set("pip-village-mix", m); vAudio.setMix({ [k]: m[k] }); onEvent("mix", { k, v: m[k] }); };
    game.unlock = () => { vAudio.unlock(); pipAudio.unlock?.(); };
    game.press = press;
    // (a box over the game that owns the keys: Dayspring's window sends them all here while one is open)
    game.modal = () => Boolean(inv.isOpen || tailor?.isOpen || game.mannequin?.isOpen || game.storage?.isOpen || game.knitStation?.isOpen || game.story?.isOpen || game.treasure?.isOpen || game.cutscene?.playing || game.scenes?.playing);
    game.setSetting = (k, v) => { settings[k] = v; try { localStorage.setItem("pip-village-settings", JSON.stringify(settings)); } catch { /* */ } onEvent("setting", { k, v }); };

    // ---- the style switch: same game, a different painter
    // switching styles is instant: each renderer, once made, stays alive (its art and frame caches warm) and simply
    // takes over drawing the very next frame; a style not seen yet is warmed up quietly in the background
    const live = {};
    // a drawing hiccup must never stop the game: the error is reported (game.onRenderError), the style that failed is
    // rebuilt fresh, and if it keeps failing the other style takes over (the world itself carries on regardless)
    const fails = {};
    function safeDraw(dt) {
      const id = game.style;
      // (both styles share one canvas: a fade, blend mode or transform one leaves behind must never hide the other)
      try { const cx = canvas.getContext("2d"); cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = "source-over"; cx.filter = "none"; cx.shadowBlur = 0; cx.shadowColor = "transparent"; } catch { /* */ }
      try { game.renderer?.draw(dt); fails[id] = 0; try { V.SceneFx?.post(game, canvas); } catch (e2) { console.warn("scene fx:", e2); } }   // (a cutscene's letterbox, fades, zoom: over either style, shared/village-scene-fx.js)
      catch (e) {
        const n = fails[id] = (fails[id] ?? 0) + 1;
        if (n === 1) { console.error("pip village: the " + id + " picture failed", e); try { game.onRenderError?.(id, e); } catch { /* */ } }
        if (n === 3) { try { live[id] = V.Renderers[id].create(canvas, game); if (game.style === id) game.renderer = live[id]; } catch (e2) { console.error(e2); } }
        if (n >= 6) { const other = Object.keys(V.Renderers).find((k) => k !== id); if (other) { fails[id] = 0; game.setStyle(other); } }
      }
    }
    game.setStyle = (id) => {
      const R = V.Renderers[id]; if (!R) return false;
      try { live[id] ??= R.create(canvas, game); } catch (e) { console.error("pip village: the " + id + " style could not start", e); try { game.onRenderError?.(id, e); } catch { /* */ } return false; }
      game.renderer = live[id]; game.style = id;
      setTimeout(() => { for (const k of Object.keys(V.Renderers)) if (!live[k]) { try { live[k] = V.Renderers[k].create(canvas, game); } catch (e) { console.warn(e); } } }, 1500);
      stage.dataset.style = id; store.set("pip-village-style", id);
      onEvent("style", { id });
      return true;
    };

    // ---- outdoors Pip has two colliders: the world's things (the rocker, the dummies, the fruit trees: engine/interact.js
    // world.collide, in his controller) and then the yard's blockers (vil.collide). In a gap narrower than he is between
    // one of each, the second pushed him back into the first and he stood in it (the rocker by the porch's right end:
    // the move fuzz). unwedge: still in a thing's footprint after the blockers → pushed out once more; if that puts him in
    // a blocker, back to his last clear spot (the gap is too narrow for him: he stops at its mouth).
    const SEATS = ["sitting", "sitDown", "standUp", "lying", "lieDown", "getUp", "sleep"];
    const inFoot = (x, y, m = 0.05) => { for (const o of world.all()) { if (!o.footprint || o.held || o === pc.using) continue; const hw = o.footprint.w / 2 + 3 - m, hh = o.footprint.h / 2 + 2 - m; if (Math.abs(x - o.x) < hw && Math.abs(y - (o.y - o.footprint.h / 2)) < hh) return o; } return null; };
    const inBlock = (x, y, m = 0.05) => vil.blockers.some((b) => x > b.x0 - 3 + m && x < b.x1 + 3 - m && y > b.y0 - 3 + m && y < b.y1 + 3 - m);
    const unwedge = () => {
      if (pc.inside || game.special || SEATS.includes(pc.state) || pc.zOver != null) { pc._clear = null; return; }
      if (inFoot(pc.x, pc.y)) {
        world.collide(pc, pc.using);
        const C = pc._clear;
        if ((inFoot(pc.x, pc.y) || inBlock(pc.x, pc.y)) && C && Math.hypot(C.x - pc.x, C.y - pc.y) < 16) { pc.x = C.x; pc.y = C.y; }
        pc._colX = pc.x; pc._colY = pc.y;
        game.wedged = (game.wedged ?? 0) + 1;
      }
      if (!inFoot(pc.x, pc.y) && !inBlock(pc.x, pc.y)) pc._clear = { x: pc.x, y: pc.y };
    };
    game.inFoot = inFoot;   // (tests: tools/map-editor/tests/rocker-wedge.cjs)

    // ---- the unstick net outdoors (shared/village-nav.js V.Nav.guard; indoors the house's nav does it): his feet left
    // inside one of the yard's blockers, or stuck trying to move with no way out, and he glides to the nearest open spot
    const pipNet = (dt) => {
      if (!V.Nav?.guard || pc.inside || game.special || game.cutscene?.playing || ["sitting", "sitDown", "standUp", "lying", "lieDown", "getUp", "sleep"].includes(pc.state) || pc.zOver != null) return;
      const s0 = L.s ?? 1, r = 3, B = L.bounds;
      const solid = (x, y) => { for (const b of vil.blockers) if (x > b.x0 - r + 0.05 && x < b.x1 + r - 0.05 && y > b.y0 - r + 0.05 && y < b.y1 + r - 0.05) return b.id ?? "a blocker"; return inFoot(x, y)?.id ?? null; };
      const inB = (x, y) => x >= B.x0 + 6 * s0 && x <= B.x1 - 6 * s0 && y >= B.y0 + 8 * s0 && y <= B.y1 - 4 * s0;
      const nearest = (x, y) => { for (let d = 2; d <= 60; d += 2) for (let a = 0; a < 24; a++) { const an = a / 24 * Math.PI * 2, qx = x + Math.cos(an) * d, qy = y + Math.sin(an) * d * 0.8; if (inB(qx, qy) && !solid(qx, qy) && !solid(qx, qy + 0.5) && !solid(qx + 0.5, qy)) return { x: qx, y: qy }; } return null; };
      const moving = ["walk", "run", "tiptoe", "idle"].includes(pc.state) ? Math.hypot(pc.vx, pc.vy) * dt : 0;
      V.Nav.guard(pc, dt, { s: s0, tried: moving, who: "pip", where: "outdoors", solid, nearest, inBounds: inB });
    };
    // ---- one frame
    let last = performance.now(), raf = 0, skipN = 0, skipDt = 0;
    // a part of the frame that throws (a bad data file, a bug) must never stop the game: that part is skipped this
    // frame, the rest still runs, and the next frame comes regardless. Each different error is reported once (the
    // console, and the crash catcher by a rethrow outside the loop: creator C77's records and card); after that it's
    // only counted (game.faults: { "part: message": n }).
    const faults = game.faults = {};
    function safe(part, fn) {
      try { fn(); } catch (e) {
        const k = part + ": " + String(e?.message ?? e).slice(0, 200); faults[k] = (faults[k] ?? 0) + 1;
        if (faults[k] === 1) { console.error("pip village: " + part + " failed (the game carries on)", e); (root.__ARENA?.nativeTimeout ?? setTimeout)(() => { throw e; }, 0); }   // (the real timer even on the Test Arena's clock, so the crash catcher always hears it)
      }
    }
    function frame(now) {
      try { frameBody(now); } catch (e) { safe("the frame", () => { throw e; }); }
      if (raf) raf = requestAnimationFrame(frame);   // (always the next frame, whatever happened in this one)
    }
    function frameBody(now) {
      const dt0 = Math.min(0.05, Math.max(0, (now - last) / 1000) || 0); last = Number.isFinite(now) ? now : performance.now();   // (never a NaN or a backwards step: a NaN here would freeze game.t for good)
      // paused (tests, a menu): the picture keeps drawing, nothing moves
      if (game.paused) { safeDraw(0); game.cutscene?.tick?.(0); const bb = vil.bubbles(); if (pipBubble) bb.push({ id: "pip", text: pipBubble.text, x: pc.x, y: pc.y, z: pc.z + (pc.ground ?? 0) + 50 }); ui.sync(bb, [], vil.arrow()); return; }
      const dt = dt0; game.t += dt;
      const it = input.poll(now, pc);
      // night: Pip gets sleepy sooner, and tiptoes near the sleeping house
      const night = vil.house.night, nearHouse = pc.inside || Math.hypot(pc.x - (L.house.x0 + L.house.x1) / 2, (pc.y - L.house.front) * 1.2) < 110;
      pc.stats.sleepAfter = night ? [80, 100] : [170, 190];
      pc.stats.walkSpeed = (night && nearHouse ? 32 : 50) * (game.gearSpeed ?? 1) * (V.Combat?.modMult?.("pip", "speed") ?? 1);   // (gearSpeed: speed from what he wears, tailoring.js; C43: an ability's buff, a chill: × 1 with none)
      if (inv.isOpen || tailor?.isOpen || game.storage?.isOpen || game.knitStation?.isOpen || game.story?.isOpen || game.treasure?.isOpen || game.cutscene?.playing || game.scenes?.locked?.()) { it.mx = 0; it.my = 0; it.attack = false; it.jump = false; it.interact = false; it.any = false; it.run = false; }
      safe("the story's steer", () => game.story?.steer?.(it));   // (the story walking Pip somewhere on his own: letter.js, after the storm's second strike)
      safe("the scene's steer", () => game.scenes?.steer?.(it));  // (a data cutscene walking him, or handing him back to the player)
      safe("the house's steer", () => game.house?.steer?.(it));   // (the house: a fade, or the climb up / down the stairs)
      safe("held.steer", () => game.held?.steer?.(it));    // (click / J with the shovel, food, a pebble, a map in hand: its own action, not a punch: held.js)
      game.combat?.steer?.(it);  // (creator C117: a counter's window open after a parry, a block or a dodge: the press plays the riposte)
      // the banjo's going and all is well: an idle Pip dances along until the song is done
      vAudio.song.pipAlong = game.special?.anim === "banjoDance";
      const G = vil.groove;
      if (G?.on && G.amt > 0.4 && !game.special && !inv.isOpen && !tailor?.isOpen && !pc.carrying && !(bow?.state && bow.state !== "idle") && ((pc.state === "idle" && pc.idleT > 0.8) || pc.state === "sleep") && !it.any) doSpecial(G.tune && G.tune !== "theme" ? "bopAlong" : "banjoDance", { until: 600 });
      safe("Pip", () => {
        if (game.special) tickSpecial(dt, it);
        if (game.special) { /* a move of the homestead's has him */ }
        else if (bow?.update(dt, it)) { /* drawing, holding or shooting: the bow has him */ }
        else {
          if (it.interact && (vil.prompts().length)) { it.interact = false; }
          if (game.wake) { game.wake = false; it.any = true; }
          pc.update(dt, it);
          if (night && nearHouse && pc.anim === "walk") pc.anim = "tiptoe";
        }
      });
      safe("the collide", () => { if (!game.house?.collide?.()) { vil.collide(pc, 3); unwedge(); pipNet(dt); } });   // (inside: the floor's walls and furniture; outdoors: the yard's, and the unstick net)
      // the ground under him: the raised porch, the two steps (eased, so a step up is a little lift, not a pop)
      { const want = vil.zAt(pc.x, pc.y) + (pc.using?.id === "momRocker" && ["sitDown", "sitting", "standUp"].includes(pc.state) ? 3 : 0); pc.ground = pc.ground == null ? want : pc.ground + (want - pc.ground) * Math.min(1, dt * 18); if (Math.abs(want - pc.ground) < 0.05) pc.ground = want; }
      // Mom's rocker: his while she isn't in it (or on her way to knit)
      { const r = world.get("momRocker"), mom = vil.npcs.mom; vil.pipInRocker = pc.using === r && ["sitDown", "sitting"].includes(pc.state); if (r) r.actions = vil.pipInRocker || (!vil.momWantsChair && !(mom.seated && Math.hypot(mom.x - r.x, mom.y - r.y) < 12)) ? ["sit"] : []; }
      // the sugar rush: unlimited stamina for a while (a golden bar in the HUD; sparkles while he runs)
      if (game.sugar > 0) { game.sugar -= dt; pc.stam = pc.stats.staminaMax; pc.exhausted = false; if (pc.state === "run" && Math.random() < dt * 10) game.renderer?.fx("sparkle", { n: 1 }); if (game.sugar <= 0) { game.sugar = 0; pc.say("Whew… that was sweet!", "happy"); } }
      if (pc.state === "run" && game.t - lastRunEvt > 0.6) { lastRunEvt = game.t; vil.pipEvent("run"); }
      safe("the fruit", () => tickFruit(dt)); safe("the worms", () => worms.update(dt * vil.speed)); safe("the bow", () => { bow?.tick(dt); if (!game.special) bow?.collect?.(); }); safe("the arms", () => arms?.sync(dt)); safe("the sword", () => game.sword?.tick(dt)); safe("the tailor", () => tailor?.tick(dt));
      safe("the house", () => game.house?.tick?.(dt)); safe("the story", () => game.story?.tick?.(dt)); safe("the treasure", () => game.treasure?.tick?.(dt)); safe("the gifts", () => game.gifts?.tick?.(dt)); safe("the gum", () => game.gum?.tick?.(dt)); safe("the crafting", () => game.craft?.tick?.(dt)); safe("the tips", () => game.tips?.tick?.(dt)); safe("the pockets", () => inv.sync?.());
      safe("the village", () => vil.update(dt));
      safe("the combat", () => game.combat?.tick?.(dt));   // (creator C39: the moves' frame data, hits on the actors, projectiles, the light behaviours)
      safe("the scenes", () => game.scenes?.tick?.(dt));   // (data cutscenes and their triggers, on the wall clock)
      if (pipBubble) { pipBubble.life -= dt; if (pipBubble.life <= 0) pipBubble = null; }
      // (a cutscene covers the whole stage: the farm under it isn't drawn, so the scene gets the frame time to itself)
      // (game.drawEvery: a test's fast-forward draws one frame in n, handed the time since the last one: move-fuzz)
      if (!game.cutscene?.playing) { if (!(game.drawEvery > 1)) safeDraw(dt); else { skipDt += dt; if (++skipN >= game.drawEvery) { skipN = 0; safeDraw(skipDt); skipDt = 0; } } }
      if (game.cutscene?.playing) { try { game.cutscene.tick(dt); } catch (e) { console.error(e); } }   // (its own layer, over the stage)
      vAudio.focus?.(Boolean(game.cutscene?.playing || game.moment?.kind === "sword" || game.scenes?.hush?.())); vAudio.sceneVoices?.(Boolean(game.scenes?.hush?.())); pipAudio.hush?.(Boolean(game.cutscene?.playing));   // (Pip's own sounds too: engine/audio.js)   // (a cutscene: only its sounds; the world's fade out and back: village-audio.js)
      const bubbles = vil.bubbles();
      if (pipBubble) bubbles.push({ id: "pip", text: pipBubble.text, x: pc.x, y: pc.y, z: pc.z + (pc.ground ?? 0) + 50 });
      for (const m of vil.attn?.marks?.() ?? []) bubbles.push(m);   // (an ask waiting: a little marker over them)
      game.house?.bubbles?.(bubbles);   // (inside: who's on this floor talks from where they are)
      const cut = game.cutscene?.playing;
      ui.sync(cut ? [] : bubbles, game.focused && !cut ? (game.promptsNow = prompts()) : (game.promptsNow = []), cut || pc.inside || game.scenes?.playing ? null : vil.arrow());
      game.combat?.paint?.();   // (creator C39: the debug overlay, dev only: the console's "combat on")
    }
    game.start = () => { vAudio.resume?.(); if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    game.stop = () => { cancelAnimationFrame(raf); raf = 0; vAudio.pause?.(); };
    // (a hidden tab goes quiet; coming back picks the sounds up again)
    if (root.document) document.addEventListener("visibilitychange", () => { if (document.hidden) vAudio.pause?.(); else if (raf) vAudio.resume?.(); });
    game.setStyle(V.Renderers[style] ? style : Object.keys(V.Renderers)[0]);
    return game;
  }
  V.Game = { create };
})(typeof window !== "undefined" ? window : globalThis);
