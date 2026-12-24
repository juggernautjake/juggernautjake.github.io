// Pip's character controller: movement, the jump, attacks (standing, walking, running, in the air), stamina and HP,
// exhaustion, moods and quips, idle fidgets and dozing off, and using things (sit, nap, pick up, put down). No drawing
// and no DOM: the game window (public/pip/game.js) and any future minigame drive it with an input "intent" each frame
// and draw what frame() says. Every number worth raising later (XP, gear) is in STATS; abilities unlock later.
//   const pc = Pip.Controller.create({ world, audio, stats, abilities, onEvent(type, data), fx(kind, data) })
//   pc.update(dt, intent)  pc.frame() → { anim, fi, dir, pose }  pc.say(text, mood)  pc.damage(n) · pc.heal(n)
//   pc.interact() · pc.emote(id) · pc.wake()   events: pip.hit, pip.comboFinished, pip.exhausted, pip.recovered,
//   pip.jump, pip.land, pip.interact, pip.emote, pip.fidget, pip.sleep, pip.wake, pip.hp, pip.stamina, pip.say, pip.attack
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  // ---- every tunable, in one place (modest, early-game numbers: room to grow)
  const STATS = {
    walkSpeed: 50, runMult: 2.0, depthScale: 0.8, tiredWalk: 0.75, airControl: 0.6,
    jumpPower: 140, runJumpBoost: 1.0, gravity: 600,                       // a ~16 px hop
    dashDistance: 30, dashCooldown: 0.9,                                   // (the dash is locked: an ability for later)
    staminaMax: 100, staminaRegen: 20, regenDelay: 0.7, runDrain: 15, restRegenMult: 2.2,
    exhaustLock: 1.4, recoverAt: 35, lowStamina: 25,
    attackCost: { jab: 4, cross: 4, wjab: 4, wcross: 4, kick: 7, runAtk: 9, airPunch: 4, airKick: 5, dive: 8, flyKick: 9, c_swing: 6, c_back: 6, wc_swing: 6, wc_back: 6, c_smash: 10, rc_swing: 11, ac_swing: 7 },
    // the special moves' timings and numbers (creator C40, §25.4, decisions O66–O67; "good, not crazy" before Highmere:
    // a jab is 10). t: how long (s); cost: stamina; iframes: [from, to] s into the move when nothing can hurt him
    // (pc.damage is ignored). Their power is in ATK (dashRam, slide, bash; the pound's there too, with its own cost)
    special: {
      dash: { t: 0.26, cost: 10, dist: 30, iframes: [0, 0.12], hitAt: 0.08 },
      slide: { t: 0.42, cost: 8, speed: 1.3, keep: 0.35, up: 0.16 },
      roll: { t: 0.44, cost: 8, dist: 36, iframes: [0.04, 0.32] },
      spin: { t: 0.48, cost: 14, mult: 1.2, max: 3, hitAt: 0.2, sets: ["sweep", "sweep1h", "flail", "slash2h"] },
      bash: { t: 0.34, cost: 9, lunge: 14, hitAt: 0.09, shove: 12 },
      charge: { start: 0.22, levels: [0.6, 1.2], mult: [1.8, 2.6], cost: [6, 12], cap: 1.25, grow: [2, 4], auto: 2.6 },
      throw: { cost: 5, speed: 125, up: 100, release: 0.3 },
    },
    attackPower: 1, reach: 1, comboWindow: 0.34, walkAttackSpeed: 0.6, runAttackLunge: 1.0,
    maxTargets: { normal: 1, finisher: 2 },
    hpMax: 100, mpMax: 50,
    hitstop: 1, shake: 1,
    sleepAfter: [170, 190], fidgetEvery: [5, 9], lieSleepAfter: 8, drowsyFor: 45,
  };
  const ABILITIES = { dash: false, run: true, airCombo: true, flyKick: true, runAttack: true, pound: false,
    slide: false, charged: false, throw: false, roll: false, spin: false, bash: false };   // (creator C40: the rest of §25.4's moves, off in a bare controller (Dayspring's window, a minigame: as before); in the homestead Village.Moves turns on what Pip has (O67: all but the dash and the pound from the start) and saves it)   // (pound: the ground pound, creator C38: GrandPip's Thunder-Stomp lesson unlocks it, shared/village-moves.js)
  // each move: reach (px in front), radius of the hit area, power, finisher?, sounds and words
  // (creator C36: hooks other files set: strike(pc, info) → the extra targets a swing hit (shared/village-damage.js);
  // C39: query(pc, info, legacy) → { hits, extra }: the combat runtime's hitboxes (shared/village-combat.js);
  // C43: special(pc, it) → true when his class's ability took the special key (shared/village-classes.js; nobody has one
  // until the owner gives Pip a class, so K does what it always did))
  const HOOKS = {};
  const ATK = {
    jab: { reach: 13, rad: 9, pow: 1, sfx: "hitL", words: ["Whap!", "Pap!", "Bip!"], voice: ["hya", "hup"] },
    cross: { reach: 14, rad: 9, pow: 1.2, sfx: "hitM", words: ["Bam!", "Thwak!", "Pow!"], voice: ["ha!", "hoo"] },
    wjab: { reach: 13, rad: 9, pow: 1, sfx: "hitL", words: ["Whap!", "Pap!"], voice: ["hya"] },
    wcross: { reach: 14, rad: 9, pow: 1.2, sfx: "hitM", words: ["Bam!", "Pow!"], voice: ["ha!"] },
    kick: { reach: 16, rad: 11, pow: 1.9, fin: true, sfx: "hitH", words: ["Ka-pow!", "Whammo!", "Boom!"], voice: ["hi-yah!", "hyaa!"] },
    runAtk: { reach: 15, rad: 10, pow: 1.8, fin: true, sfx: "hitH", words: ["Uppercut!", "Shazam!"], voice: ["hup-pa!", "yah!"] },
    airPunch: { reach: 13, rad: 10, pow: 1, sfx: "hitL", words: ["Bop!", "Pif!"], voice: ["hup"], air: true },
    airKick: { reach: 15, rad: 11, pow: 1.4, sfx: "hitM", words: ["Whack!", "Thud!"], voice: ["ya!"], air: true },
    dive: { reach: 8, rad: 13, pow: 2.1, fin: true, sfx: "hitH", words: ["Kracka!", "Splat!"], voice: ["wahoo!"], air: true },
    // (creator C38, §25.4: the ground pound, Special (K) in the air: a tuck, a fast drop, a slam; a ring round him, only floor-high things)
    pound: { reach: 0, rad: 18, pow: 2.4, cost: 12, fin: true, sfx: "hitH", words: ["THOOM!", "Ka-THUMP!"], voice: ["hup!"], air: true },
    flyKick: { reach: 12, rad: 11, pow: 1.9, fin: true, sfx: "hitH", words: ["Fwoomp!", "Ya-hoo!"], voice: ["yahoo!"], air: true },
    // (creator C40, §25.4: the special moves on the ground. The spin and the charged swing are made from the weapon's own
    // moves when they start: ATK.spin, ATK.charged; like: the move whose damage tags they borrow, tags: the ones they add)
    dashRam: { reach: 8, rad: 10, pow: 0.8, sfx: "hitM", words: ["Bonk!", "Whump!"], voice: ["hup!"] },
    slide: { reach: 10, rad: 9, pow: 1.4, fin: true, sfx: "hitM", words: ["Skrrt!", "Whoosh!"], voice: ["wheee!"] },
    bash: { reach: 12, rad: 10, pow: 1.6, fin: true, knock: 2.5, sfx: "thockH", words: ["SHOVE!", "Bonk!"], voice: ["hup!"] },
    // the wooden club: a little more reach and power than fists, a little more stamina
    c_swing: { reach: 15, rad: 10, pow: 1.6, sfx: "thock", words: ["Thock!", "Bonk!"], voice: ["hup!"], weapon: "club" },
    c_back: { reach: 16, rad: 10, pow: 1.8, sfx: "thock", words: ["Klonk!", "Thwack!"], voice: ["ha!"], weapon: "club" },
    wc_swing: { reach: 15, rad: 10, pow: 1.6, sfx: "thock", words: ["Thock!", "Bonk!"], voice: ["hup!"], weapon: "club" },
    wc_back: { reach: 16, rad: 10, pow: 1.8, sfx: "thock", words: ["Klonk!"], voice: ["ha!"], weapon: "club" },
    c_smash: { reach: 18, rad: 12, pow: 2.8, fin: true, sfx: "thockH", words: ["BONK!", "KER-THUNK!"], voice: ["hi-yah!"], weapon: "club" },
    rc_swing: { reach: 17, rad: 11, pow: 2.4, fin: true, sfx: "thockH", words: ["Whomp!", "Bonk!"], voice: ["yah!"], weapon: "club" },
    ac_swing: { reach: 15, rad: 11, pow: 2.0, sfx: "thock", words: ["Bop!", "Thunk!"], voice: ["hup!"], air: true, weapon: "club" },
  };
  // things to hold: weapons and tools are data (a shovel or a pitchfork is a new entry and its swings)
  const ITEMS = {
    club: { id: "club", kind: "club", name: "Wooden Club", tier: 1, type: "weapon",
      // its numbers (the attacks read them from here): more damage than fists (a jab is 1.0), a little more stamina
      stats: { power: { c_swing: 1.6, c_back: 1.8, c_smash: 2.8, wc_swing: 1.6, wc_back: 1.8, rc_swing: 2.4, ac_swing: 2.0 }, reachExtra: 2, radiusExtra: 1, staminaExtra: 2 },
      idle: "c_idle", fidgets: ["c_shoulder", "c_lean", "c_twirl", "c_fumble", "c_inspect", "c_tap", "lookAround"],
      moves: { stand: ["c_swing", "c_back", "c_smash"], walk: ["wc_swing", "wc_back", "c_smash"], run: "rc_swing", air: "ac_swing" },
      hold: { dir: [0.85, -0.42, 0.45] } },
  };
  const QUIPS = {
    hello: ["Hi! I'm Pip!", "Hey there!", "Ready when you are!"],
    combo: ["Oh yeah!", "Boom!", "Hi-yah!", "Nailed it!"], flyKick: ["Yahoo!", "Wheee!"], dive: ["Wahoo!", "Bullseye!"],
    whiff: ["Aww man...", "Missed!", "Hmm..."], exhausted: ["Huff... puff...", "Need... a sec...", "*wheeze*"], recovered: ["Phew!", "Okay, okay!", "Back in it!"],
    fizzle: ["*wheeze*", "Too... pooped...", "Hhh..."], handsFull: ["Hands full!", "Can't, I'm holding this!"],
    wake: ["Huh?!", "Wha—?!", "I'm up! I'm up!"], sleep: ["Zzz...", "Just... resting my eyes..."], morning: ["*yaaawn* ...morning!", "Best nap ever."],
    sit: ["Ahh, a chair!", "Don't mind if I do.", "Comfy!"], apple: ["Ooh, an apple!", "Snack for later!"], sack: ["Oof, heavy!", "What's in here?"], putDown: ["There.", "Just right."],
    candy: ["Mmm!", "Sweet!"], honk: ["*HONK*"], jig: ["Diddly-dee!", "Hup hup!"], sing: ["La la laaa~", "Doo-be-doo~"], huh: ["?", "Hmm?"], juggle: ["Easy!", "Still got it."], flick: ["Heh."],
    locked: ["I'll learn that later!"], fumble: ["Whoops!", "Butterfingers!", "...nobody saw that."],
  };
  const FIDGETS = ["f_candy", "f_nose", "f_pick", "f_sing", "f_jig", "scratchQ", "f_juggle", "f_yawn", "lookAround"];
  // how often each idle comes up (bigger = more often). Sleepy ones only get likely as he nears his nap.
  const FIDGET_W = { lookAround: 10, scratchQ: 7, i_stretch: 8, i_clouds: 7, i_tap: 8, i_kick: 6, i_fly: 5, i_pockets: 6, f_sing: 5, f_juggle: 5,
    i_hum: 4, f_jig: 0.45, whistle: 0, f_candy: 4, i_shoe: 3, i_count: 3, i_shadow: 3, f_nose: 2, f_pick: 1.2, i_balance: 1.4, i_sneeze: 1.1, i_hiccup: 0.9, i_cartwheel: 0.5,
    f_yawn: 1, i_eyerub: 0, i_droop: 0 };
  const SLEEPY = new Set(["f_yawn", "i_eyerub", "i_droop"]);
  function pickFidget(drowsy, last) {
    const opts = Object.entries(FIDGET_W).filter(([k]) => k !== last && Pip.Anims?.get?.(k)).map(([k, w]) => [k, SLEEPY.has(k) ? w + 22 * drowsy * (k === "i_droop" ? drowsy : 1) : w * (1 - 0.75 * drowsy)]);
    let r = Math.random() * opts.reduce((s, [, w]) => s + w, 0);
    for (const [k, w] of opts) { r -= w; if (r <= 0) return k; }
    return opts[0]?.[0] ?? "lookAround";
  }
  const EMOTES = [
    { n: 1, id: "happy", anim: "e_happy", lines: ["Oh yeah!", "Heh heh!", "Nice!"] },
    { n: 2, id: "excited", anim: "e_excited", lines: ["Yahoo!", "Woohoo!", "Let's gooo!"] },
    { n: 3, id: "sad", anim: "e_sad", lines: ["Aww man...", "Shucks...", "Oh well..."] },
    { n: 4, id: "angry", anim: "e_angry", lines: ["Grrr!", "Hmph!", "No fair!"] },
    { n: 5, id: "cry", anim: "e_cry", lines: ["Waaah!", "*sniff*...", "So sad..."] },
    { n: 6, id: "tired", anim: "e_tired", lines: ["*yaaawn*", "So sleepy...", "Nap time..."] },
    { n: 7, id: "sit", anim: "sitGround", lines: ["Ahh.", "Break time!"] },
  ];
  const MOOD_FACE = { happy: "smile", excited: "excited", sad: "sad", angry: "angry", cry: "cry", tired: "tired" };
  const DIR8 = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
  const DV = { E: [1, 0], SE: [0.707, 0.707], S: [0, 1], SW: [-0.707, 0.707], W: [-1, 0], NW: [-0.707, -0.707], N: [0, -1], NE: [0.707, -0.707] };
  const dirOf = (x, y) => DIR8[((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const GROUND = new Set(["idle", "walk", "run"]);

  function create({ world = null, audio = null, stats = {}, abilities = {}, onEvent = () => {}, fx = () => {}, x = 0, y = 0 } = {}) {
    const S = { ...STATS, ...stats, attackCost: { ...STATS.attackCost, ...(stats.attackCost ?? {}) }, maxTargets: { ...STATS.maxTargets, ...(stats.maxTargets ?? {}) } };
    const AB = { ...ABILITIES, ...abilities };
    const A = Pip.Anims;
    const pc = {
      x, y, z: 0, vx: 0, vy: 0, vz: 0, dir: "S", state: "idle", anim: "idle", fi: 0, at: 0, stateT: 0,
      stam: S.staminaMax, hp: S.hpMax, mp: S.mpMax, exhausted: false, lockT: 0, spentT: 9, pendingExhaust: false,
      mood: "neutral", moodT: 0, talk: null, blinkT: 2.5, blinking: 0, carrying: null, using: null,
      chain: [], chainHits: 0, comboStep: 0, queued: false, hitDone: false, airChain: 0, runJump: false, lastRun: -9, lunge: 0,
      landT: 0, landDur: 0.21, idleT: 0, sleepAt: rnd(...S.sleepAfter), fidgetAt: rnd(...S.fidgetEvery), lastFidget: null, lieT: 0,
      gotoT: null, after: null, lastQuip: {}, hitstop: 0, comboN: 0, comboT: -9, time: 0, stats: S, abilities: AB, ATK, EMOTES,
      locks: 0, hitLog: [], weapon: null, weaponObj: null, dropping: null, ITEMS,
    };
    const emit = (t, d = {}) => { try { onEvent(t, { ...d, state: pc.state }); } catch { /* a listener's problem */ } };
    const sfx = (n, k) => audio?.sfx(n, k);
    const anim = () => A.get(pc.anim);
    function play(name, { keep = false } = {}) {
      if (keep && pc.anim === name) return;
      pc.anim = name; pc.fi = 0; pc.at = 0; pc.done = false;
      onFrame(name, 0);
    }
    function setState(s, a) { pc.state = s; pc.stateT = 0; if (a) play(a); }
    function quip(kind, mood, chance = 1, gap = 0) {
      if (Math.random() > chance) return;
      if (gap && pc.time - (pc.lastQuip[kind] ?? -99) < gap) return;
      pc.lastQuip[kind] = pc.time;
      say(pick(QUIPS[kind] ?? [kind]), mood);
    }
    function say(text, mood) {
      const m = mood ?? (pc.mood !== "neutral" ? pc.mood : "neutral");
      const syl = audio?.speak(text, m) ?? [];
      pc.talk = { syl: syl.length ? syl : Array.from({ length: Math.min(8, Math.ceil(String(text).length / 4)) }, (_, i) => ({ t: i * 0.11, dur: 0.08 })), t: 0 };
      emit("pip.say", { text, mood: m });
    }
    function setMood(m, t = 2.5) { pc.mood = m; pc.moodT = t; }
    const facingV = () => DV[pc.dir];
    const moving = (it) => Math.hypot(it.mx, it.my) > 0.2;
    function faceTo(x, y) { const dx = x - pc.x, dy = y - pc.y; if (Math.hypot(dx, dy) > 1) pc.dir = dirOf(dx, dy); }

    // ---- stamina
    function spend(n) {
      pc.stam = Math.max(0, pc.stam - n); pc.spentT = 0;
      emit("pip.stamina", { stamina: pc.stam, max: S.staminaMax });
      if (pc.stam <= 0 && !pc.exhausted) { if (inAir() || pc.state === "atk" || pc.state === "airAtk") pc.pendingExhaust = true; else exhaust(); }
    }
    function exhaust() {
      pc.pendingExhaust = false; pc.exhausted = true; pc.lockT = S.exhaustLock; pc.vx = pc.vy = 0; pc.lunge = 0;
      setState("pant", "pant"); quip("exhausted", "tired"); emit("pip.exhausted", {}); fx("sweat", { n: 4 });
    }
    const inAir = () => pc.z > 0.01 || pc.state === "air" || pc.state === "airAtk" || pc.state === "pound";

    // ---- hp (nothing hurts Pip yet: one place for it, for later)
    pc.damage = (n) => {
      if (pc.iframeT > 0 && n > 0) { emit("pip.dodged", { n, move: pc.state }); return pc.hp; }   // (creator C40: the dash's and the roll's i-frames)
      pc.hp = Math.max(0, pc.hp - Math.max(0, n)); emit("pip.hp", { hp: pc.hp, max: S.hpMax, delta: -n }); return pc.hp;
    };
    // buffs (food, a nap, gear later): a stat raised or multiplied for a while, then back. pc.buff({ id, stat, add, mult, seconds })
    pc.buffs = [];
    pc.buff = ({ id = "buff", stat, add = 0, mult = 1, seconds = 30 } = {}) => {
      if (!(stat in S) || typeof S[stat] !== "number") return false;
      pc.unbuff(id);
      const before = S[stat]; S[stat] = before * mult + add;
      pc.buffs.push({ id, stat, delta: S[stat] - before, left: seconds });
      emit("pip.buff", { id, stat, value: S[stat], seconds }); return true;
    };
    pc.unbuff = (id) => { const i = pc.buffs.findIndex((b) => b.id === id); if (i < 0) return; const b = pc.buffs[i]; S[b.stat] -= b.delta; pc.buffs.splice(i, 1); emit("pip.buffEnd", { id }); };
    pc.heal = (n) => { pc.hp = Math.min(S.hpMax, pc.hp + Math.max(0, n)); emit("pip.hp", { hp: pc.hp, max: S.hpMax, delta: n }); return pc.hp; };

    // ---- attacks
    // (a weapon slung on his back, pc.holstered, is carried but not in his hand: he fights with his fists)
    const armed = () => (pc.holstered ? null : pc.weapon);
    // (creator C42: the chains he swings come from the move set bound to what's in his hand: HOOKS.moves(pc, weapon), the
    // combat runtime's resolver (shared/village-combat.js). With no hook (a bare controller: Dayspring's window, a
    // minigame) or no set, the weapon's own table, or his fists. A chain plays up to three hits)
    const movesNow = () => { const w = armed(), m = HOOKS.moves ? HOOKS.moves(pc, w) : null; return m ?? w?.moves ?? null; };
    const chainOf = (ctx) => { const w = movesNow(); return w ? (ctx === "walk" ? w.walk : w.stand) : ctx === "walk" ? ["wjab", "wcross", "kick"] : ["jab", "cross", "kick"]; };
    function attackAnim(ctx) {
      const w = movesNow();
      if (ctx === "run") return w ? w.run : "runAtk";
      const chain = chainOf(ctx);
      return chain[Math.min(pc.comboStep, 2, chain.length - 1)];
    }
    function startAttack(name, ctx) {
      // (a weapon can say its own cost: the sword asks game.swordStats, so it can get cheaper as he gets better)
      const cost = (ATK[name]?.weapon && armed()?.cost?.(name, S)) ?? S.attackCost[name] ?? 4;
      if (pc.exhausted || pc.stam <= 0) { fizzle(); return false; }
      pc.atkCtx = ctx; pc.atkAs = null; setState(ATK[name].air ? "airAtk" : "atk", name);
      pc.hitDone = false; pc.queued = false; pc.chain.push(name);
      spend(cost); sfx("whiff", ATK[name].fin ? 1.4 : 1);
      if (Math.random() < 0.8) { const w = pick(ATK[name].voice); const syl = audio?.speak(w, "excited") ?? []; pc.talk = { syl, t: 0 }; }
      if (name === "runAtk" || name === "rc_swing") pc.lunge = S.walkSpeed * S.runMult * S.runAttackLunge;
      emit("pip.attack", { move: name, ctx, stamina: pc.stam });
      return true;
    }
    function fizzle() {
      if (pc.state === "huff") return;
      if (inAir()) { sfx("huff"); fx("sweat", { n: 2 }); return; }
      setState("huff", "huff"); pc.vx = pc.vy = 0; sfx("huff"); fx("sweat", { n: 3 }); quip("fizzle", "tired", 0.6, 1.5);
    }
    function hitTargets(name) {
      const a = ATK[name]; if (!a || !world) return 0;
      const v = facingV(), reach = (a.reach + ((a.weapon && armed()?.stats.reachBy) || 0)) * S.reach;   // (reachBy: a weapon from data, longer or shorter than the club; creator C12)
      const cx = pc.x + v[0] * reach, cy = pc.y + v[1] * reach * 0.75;
      const max = a.max ?? (a.fin ? S.maxTargets.finisher : S.maxTargets.normal);   // (a.max: the spin's ring takes three, creator C40)
      const legacy = () => world.all().filter((o) => o.hittable && !o.friendly && pc.z < 26).map((o) => ({ o, d: Math.hypot(o.x - cx, (o.y - cy) * 1.3) })).filter((h) => h.d < a.rad + 6).sort((p, q) => p.d - q.d).slice(0, max);
      // (creator C39: the combat runtime's automatic hitbox for this move, behind its shadow switch: HOOKS.query answers
      // with the same world targets (on) or this list (shadow), and with "on" adds the actors' hurtboxes it hit: extra)
      const q = HOOKS.query ? HOOKS.query(pc, { name, a, cx, cy, v, reach, max, power: () => (a.weapon && armed()?.stats.power[name]) || a.pow }, legacy) : null;
      const hits = q ? q.hits : legacy(), extra = q?.extra ?? 0;
      for (const { o } of hits) {
        const pow = (a.weapon && armed()?.stats.power[name]) || a.pow;
        // (how hard it rocks: a weapon can say (the sword: ≈3×, its finisher ≈5× the club); trees only sway so far)
        const wob = Math.min(o.kind === "dummy" ? 99 : 6, ((a.weapon && armed()?.stats.wobble?.[name]) || Math.min(2.6, pow) * 1.5) * (a.knock ?? 1));   // (a.knock: the shield bash rocks things harder)
        o.wv = (o.wv ?? 0) + (v[0] || (Math.random() - 0.5)) * wob * S.attackPower; o.flash = 0.09; o.squish = 1;
        pc.comboN = pc.time - pc.comboT < 1.4 ? pc.comboN + 1 : 1; pc.comboT = pc.time; pc.chainHits++;
        pc.hitstop = Math.max(pc.hitstop, Math.min(0.15, 0.03 + pow * 0.017) * S.hitstop);
        sfx(a.sfx); sfx("squeak");
        fx("hit", { x: o.x - v[0] * 4, y: o.y, z: Math.max(8, pc.z + 14), pow, dir: v, word: pick(a.words), fin: Boolean(a.fin), combo: pc.comboN, shake: Math.min(3.5, pow * 0.8) * S.shake });
        emit("pip.hit", { move: name, target: o.id, power: pow * S.attackPower, combo: pc.comboN, finisher: Boolean(a.fin), weapon: a.weapon ?? null });
        pc.hitLog.push({ move: name, target: o.id, t: pc.time });
      }
      // (creator C36: the building's breakable pieces, after the world's own targets: shared/village-damage.js. Nothing
      // breakable in reach (the default): it returns 0 and touches nothing, so the swing whiffs exactly as before)
      const more = HOOKS.strike ? HOOKS.strike(pc, { name, a, cx, cy, v, max: max - hits.length - extra, power: () => (a.weapon && armed()?.stats.power[name]) || a.pow, emit, fx, sfx }) || 0 : 0;
      if (hits.length || more || extra) pc.hitDone = true;
      return hits.length + more + extra;
    }
    pc.strike = (name) => hitTargets(name);   // (creator C19: an interaction's hit frame through the same path: the move's ATK entry, the dummy, the trees, pip.hit)
    function endChain() {
      const fin = pc.chain.find((n) => ATK[n]?.fin);
      if (pc.chain.length) {
        if (fin) emit("pip.comboFinished", { finisher: fin, chain: pc.chain.slice(), hits: pc.chainHits });
        if (fin && pc.chainHits) { quip(fin === "flyKick" ? "flyKick" : fin === "dive" ? "dive" : "combo", "excited", 0.55); setMood("excited", 1.6); }
        else if (!pc.chainHits && pc.chain.length >= 2) { quip("whiff", "sad", 0.35, 4); if (Math.random() < 0.35) setMood("sad", 1.5); }
      }
      pc.chain = []; pc.chainHits = 0; pc.comboStep = 0; pc.atkAs = null;
    }

    // ---- using things
    function beginUse(near) {
      const o = near.obj, act = near.action;
      if (act === "pickUp") {
        const v = facingV(); const tx = o.x - v[0] * 9, ty = o.y - v[1] * 6;
        goTo(tx, ty, () => { faceTo(o.x, o.y); pc.using = o; setState("pickUp", "pickUp"); emit("pip.interact", { action: "pickUp", id: o.id, kind: o.kind }); });
      } else if (act === "sit") {
        goTo(o.x + o.anchor.x, o.y + o.anchor.y + 6, () => { pc.x = o.x + o.anchor.x; pc.y = o.y + o.anchor.y; pc.dir = o.facing ?? "S"; pc.using = o; setState("sitDown", "sitDown"); quip("sit", "happy", 0.45); emit("pip.interact", { action: "sit", id: o.id }); });
      } else if (act === "lieDown") {
        goTo(o.x + o.anchor.x, o.y + o.anchor.y + 10, () => { pc.x = o.x + o.anchor.x; pc.y = o.y + o.anchor.y; pc.dir = o.facing ?? "E"; pc.using = o; o.busy = true; pc.lieT = 0; setState("lieDown", "lieDown"); emit("pip.interact", { action: "lieDown", id: o.id }); });
      }
    }
    function goTo(tx, ty, then) { pc.gotoT = { x: tx, y: ty, then }; setState("goto", pc.carrying ? "carryWalk" : "walk"); }
    pc.goTo = (x, y, then) => { if (!GROUND.has(pc.state) && pc.state !== "fidget") return false; goTo(x, y, then ?? (() => {})); return true; };   // (a scene walks him to his spot)
    // (the farm cottage walks him up to a chair itself, round the furniture: then he sits straight down in it)
    pc.sitOn = (o) => { pc.gotoT = null; pc.x = o.x + o.anchor.x; pc.y = o.y + o.anchor.y; pc.vx = pc.vy = 0; pc.dir = o.facing ?? "S"; pc.using = o; setState("sitDown", "sitDown"); quip("sit", "happy", 0.45); emit("pip.interact", { action: "sit", id: o.id }); };
    // a move cut short from outside (a hurt reaction, a scene's pose, any village move that takes over: game.js
    // doSpecial): the chain ends (so the next swing starts a fresh one), the lunge and the hit-stop go, a throw in hand
    // lets go, a half-held charge is dropped. The anim-sync audit found a hit mid-run-attack left the chain open and the
    // lunge at 69 px/s.
    pc.cancelMove = () => {
      endChain(); pc.lunge = 0; pc.hitstop = 0; pc.queued = false; pc.holdOk = false; pc.hitDone = false; pc.atkAs = null; pc.gotoT = null;
      if (pc.throwing) release();
      if (pc.iframeT > 0) pc.iframeT = 0;
    };
    pc.interact = () => {
      if (pc.carrying) { if (GROUND.has(pc.state) || pc.state === "fidget") { setState("putDown", "putDown"); pc.vx = pc.vy = 0; } return true; }
      if (!GROUND.has(pc.state) && pc.state !== "fidget" && pc.state !== "sleep") return false;
      const near = world?.nearest(pc);
      if (!near) { if (armed()) return pc.dropWeapon(); return false; }
      beginUse(near); return true;
    };
    pc.dropWeapon = () => {
      if (!armed() || !(GROUND.has(pc.state) || pc.state === "fidget")) return false;
      pc.dropping = "weapon"; setState("putDown", "putDown"); pc.vx = pc.vy = 0; return true;
    };
    function standUpThen(next) {
      pc.after = next;
      if (pc.state === "sitting" || pc.state === "sitDown") { setState("standUp", "standUp"); sfx("creak"); }
      else if (pc.state === "lying" || pc.state === "lieDown") { setState("getUp", "getUp"); quip("morning", "happy", 0.8); }
      else if (pc.state === "sitGround" || pc.state === "sleep") { setState("standUp", "standUp"); }
    }

    // ---- per-frame events from the animations
    function onFrame(name, i) {
      const f = A.get(name)?.frames[i]; if (!f) return;
      const ev = f.ev, an = A.get(name);
      if (an.steps && an.steps.includes(i)) { sfx(name.includes("run") || name === "carryRun" ? "stepRun" : "step"); if (name.includes("run") || Math.random() < 0.3) fx("dust", { n: name.includes("run") ? 2 : 1 }); }
      if (!ev) return;
      switch (ev) {
        case "active": sfx("whiff", 0.8); if (!pc.hitDone) hitTargets(pc.atkAs ?? name); break;   // (atkAs: a charged swing plays the finisher's frames with its own numbers, creator C40)
        case "plant": fx("dust", { n: 3 }); break;
        case "windup": sfx("swish"); break;
        case "thud": sfx("thockH"); sfx("stomp"); fx("dust", { n: 8 }); fx("shake", { k: 1.6 }); fx("ring", {}); break;
        case "skid": sfx("skid"); fx("dust", { n: 4 }); break;
        case "swish": sfx("swish"); break;
        case "fumble": sfx("thup"); quip("fumble", "neutral", 0.9); break;
        case "phew": break;
        case "blow": audio?.noise?.({ dur: 0.3, vol: 0.03, type: "bandpass", f0: 1800 }); fx("dust", { n: 2, x: pc.x - 6, y: pc.y }); break;
        case "land": if (name === "e_excited" || name === "hop") { sfx("land", 0.7); fx("dust", { n: 4 }); } break;
        case "pump": sfx("sparkle"); break;
        case "hop": sfx("jump"); break;
        case "stomp": sfx("stomp"); fx("dust", { n: 6 }); fx("shake", { k: 1.2 }); break;
        case "sob": audio?.tone?.({ type: "triangle", f0: 659, f1: 523, dur: 0.25, vol: 0.03, vib: 7 }); break;
        case "sigh": audio?.tone?.({ type: "triangle", f0: 392, f1: 330, dur: 0.4, vol: 0.03 }); break;
        case "yawn": audio?.tone?.({ type: "triangle", f0: 523, f1: 392, dur: 0.6, vol: 0.03, vib: 4 }); break;
        case "sit": sfx("creak"); break;
        case "stand": sfx("pop"); break;
        case "flop": sfx("flop"); fx("dust", { n: 2 }); break;
        case "grab": {
          const o = pc.using;
          if (o && !o.held && o.weapon && ITEMS[o.kind]) { o.held = true; pc.weapon = ITEMS[o.kind]; pc.weaponObj = o; sfx("boop"); say("A " + ITEMS[o.kind].name.toLowerCase() + "!", "excited"); setMood("excited", 1.4); emit("pip.equip", { id: o.id, item: o.kind, tier: ITEMS[o.kind].tier }); break; }
          if (o && !o.held) { o.held = true; pc.carrying = o; sfx("boop"); quip(o.kind === "apple" ? "apple" : "sack", "happy", 0.6); emit("pip.interact", { action: "picked", id: o.id, kind: o.kind }); }
          break;
        }
        case "drop": {
          if (pc.dropping === "weapon" && pc.weaponObj) { const o = pc.weaponObj, v = facingV(); o.x = pc.x + v[0] * 11; o.y = pc.y + v[1] * 7 + 2; o.held = false; pc.weapon = null; pc.weaponObj = null; pc.dropping = null; sfx("thup"); emit("pip.unequip", { id: o.id, item: o.kind }); break; }
          const o = pc.carrying; if (o) { const v = facingV(); o.x = pc.x + v[0] * 10; o.y = pc.y + v[1] * 7 + 2; o.held = false; pc.carrying = null; sfx("thup"); quip("putDown", "happy", 0.3); emit("pip.interact", { action: "putDown", id: o.id, kind: o.kind }); }
          break;
        }
        case "huff": case "puff": sfx("huff"); fx("sweat", { n: 2 }); break;
        // fidgets
        case "pocket": sfx("tick"); break;
        case "candy": sfx("pop"); break;
        case "crinkle": audio?.noise?.({ dur: 0.12, vol: 0.03, type: "highpass", f0: 4000 }); break;
        case "pop": sfx("boop"); break;
        case "nom": audio?.tone?.({ type: "triangle", f0: 392, dur: 0.06, vol: 0.03 }); fx("word", { text: "nom", small: true }); break;
        case "yum": sfx("sparkle"); fx("sparkle", { n: 4 }); quip("candy", "happy", 0.8); setMood("happy", 2); break;
        case "inhale": audio?.noise?.({ dur: 0.35, vol: 0.03, type: "bandpass", f0: 1200, f1: 2400 }); break;
        case "honk": audio?.tone?.({ type: "square", f0: 262, f1: 247, dur: 0.24, vol: 0.06, lp: 1400 }); audio?.tone?.({ type: "square", f0: 330, dur: 0.24, vol: 0.04, lp: 1400 }); fx("shake", { k: 0.8 }); fx("word", { text: "HONK!" }); break;
        case "sniff": audio?.noise?.({ dur: 0.08, vol: 0.03, type: "highpass", f0: 2500 }); break;
        case "look": break;
        case "flick": sfx("tick"); fx("speck", {}); quip("flick", "happy", 0.4); break;
        case "sing": fx("song", {}); audio && [523, 587, 659, 523, 659, 784, 659, 587, 523].forEach((f, k) => audio.tone?.({ type: "triangle", f0: f, dur: 0.18, vol: 0.04, delay: k * 0.24 })); quip("sing", "happy", 0.5); break;
        case "note": fx("notes", { n: 1 }); break;
        case "jig": emit("pip.jigTune", {}); quip("jig", "excited", 0.5); break;
        case "tap": if (armed()) sfx("thock"); else sfx("step"); fx("dust", { n: 1 }); break;
        case "stretch": audio?.tone?.({ type: "triangle", f0: 392, f1: 523, dur: 0.5, vol: 0.03, vib: 5 }); break;
        case "point": audio?.tone?.({ type: "triangle", f0: 659, f1: 784, dur: 0.12, vol: 0.03 }); say(pick(["That one looks like a bunny!", "A cloud dragon!", "Ooh, a fluffy one."]), "happy"); break;
        case "kick": sfx("step"); audio?.noise?.({ dur: 0.05, vol: 0.04, type: "highpass", f0: 2600 }); fx("speck", {}); break;
        case "buzz": audio?.tone?.({ type: "sawtooth", f0: 220, f1: 240, dur: 0.35, vol: 0.008, vib: 30, lp: 1200 }); break;
        case "swat": sfx("whiff"); break;
        case "pat": audio?.tone?.({ type: "triangle", f0: 280, f1: 200, dur: 0.05, vol: 0.03 }); break;
        case "tie": audio?.noise?.({ dur: 0.06, vol: 0.02, type: "bandpass", f0: 1800 }); break;
        case "tick": audio?.tone?.({ type: "triangle", f0: 523 + Math.random() * 200, dur: 0.06, vol: 0.025 }); break;
        case "ding": audio?.tone?.({ type: "sine", f0: 1047, dur: 0.25, vol: 0.04 }); say(pick(["…seven!", "Ten! I think.", "Lots!"]), "happy"); break;
        case "wobble": audio?.tone?.({ type: "triangle", f0: 440, f1: 330, dur: 0.25, vol: 0.03, vib: 12 }); break;
        case "ahh": audio?.tone?.({ type: "square", f0: 440, f1: 560, dur: 0.4, vol: 0.025, lp: 1800 }); break;
        case "sneeze": audio?.noise?.({ dur: 0.18, vol: 0.08, type: "bandpass", f0: 2200, q: 1.5 }); audio?.tone?.({ type: "square", f0: 620, f1: 300, dur: 0.15, vol: 0.04, lp: 2400 }); fx("word", { text: "ACHOO!", small: true }); say(["Bless me!", "Excuse me!", "Hehe… achoo."][Math.floor(Math.random() * 3)], "happy"); break;
        case "hic": audio?.tone?.({ type: "square", f0: 700, f1: 900, dur: 0.06, vol: 0.035, lp: 2600 }); fx("word", { text: "hic!", small: true }); break;
        case "thud": sfx("land", 0.8); fx("dust", { n: 5 }); fx("shake", { k: 0.6 }); say(pick(["…ta-da?", "Ow. Nailed it.", "I meant to do that."]), "happy"); break;
        case "snap": audio?.tone?.({ type: "triangle", f0: 523, f1: 784, dur: 0.1, vol: 0.03 }); say(pick(["I'm awake!", "Wha—! …not sleepy.", "*yawn*"]), "tired"); break;
        case "ta-da": sfx("sparkle"); setMood("happy", 1.5); break;
        case "huh": fx("word", { text: "?" }); break;
        case "ha": audio?.tone?.({ type: "square", f0: 523, f1: 587, dur: 0.07, vol: 0.03, lp: 2000 }); break;
        case "toss": sfx("tick"); if (pc.throwing) release(); break;   // (creator C40: the throw lets go here)
        case "catch": sfx("pop"); break;
        default: break;
      }
    }

    // ---- input
    function handle(it) {
      const st = pc.state;
      // the mute and close keys are the window's; everything here is Pip's
      if (it.any) { pc.idleT = 0; pc.sleepAt = rnd(...S.sleepAfter); pc.fidgetAt = rnd(...S.fidgetEvery); }
      if (st === "sleep") { if (it.any) pc.wake(); return; }
      if (st === "fidget" && it.any) { setState("idle", pc.carrying ? "carryIdle" : "idle"); }
      if (["sitting", "sitDown", "lying", "lieDown", "sitGround"].includes(pc.state)) {
        if (it.any && (pc.state !== "sitDown" && pc.state !== "lieDown" || pc.stateT > 0.25)) standUpThen(it.jump ? "jump" : null);
        return;
      }
      if (pc.state === "goto" && (moving(it) || it.jump || it.attack)) { pc.gotoT = null; setState("idle", "idle"); }
      // (creator C38: Special in the air, once learned, is the ground pound; locked, K does what it always did)
      if (it.dash && AB.pound && (pc.state === "air" || (pc.state === "airAtk" && pc.anim !== "dive")) && pc.z > 4) { startPound(); return; }
      // (creator C40, O66: the rest of the contextual Special: running → slide, standing with a sweep weapon → spin, walking
      // → dodge roll, standing → dash (locked until a story beat); block + attack with a shield → bash (village-equip.js
      // hands that in as it.bash). Each one only once learned (Village.Moves); otherwise K does what it always did)
      if (it.bash && AB.bash && (GROUND.has(pc.state) || pc.state === "fidget") && !pc.carrying) { if (startBash()) return; }
      if (it.dash && special(it)) return;
      if (it.dash) { if (!AB.dash) { if (pc.time - (pc.lastQuip.locked ?? -9) > 3) { sfx("locked"); fx("locked", { what: "Dash" }); } quip("locked", "neutral", 1, 3); } }
      const ground = GROUND.has(pc.state) || pc.state === "fidget";
      if (it.emote != null && ground && !pc.carrying) {
        const e = it.emote === "next" ? EMOTES[(pc.emoteI = ((pc.emoteI ?? -1) + 1) % 6)] : EMOTES.find((x) => x.n === it.emote);
        if (e) return pc.emote(e.id);
      }
      if (it.drop && armed()) { if (pc.dropWeapon()) return; }
      if (it.interact) { if (pc.interact()) return; }
      if (it.jump && (ground || (pc.state === "land" && pc.landT > 0.12))) {
        pc.runJump = pc.state === "run" || pc.time - pc.lastRun < 0.15;
        setState("jumpStart", "jumpStart"); pc.vx *= 0.6; pc.vy *= 0.6; return;
      }
      if (it.attack) {
        if (it.attackAim) faceTo(it.attackAim.x, it.attackAim.y);
        if (pc.carrying) { if (AB.throw && (ground || (pc.state === "land" && pc.landT > 0.06)) && startThrow()) return; quip("handsFull", "neutral", 1, 2); return; }   // (creator C40: attack while carrying throws it)
        if (ground || (pc.state === "land" && pc.landT > 0.06)) {
          const ctx = pc.state === "run" && AB.runAttack ? "run" : moving(it) ? "walk" : "stand";
          if (ctx !== "walk" && moving(it)) pc.dir = dirOf(it.mx, it.my);
          pc.comboStep = 0; pc.chain = []; pc.chainHits = 0;
          pc.holdT0 = pc.time; pc.holdOk = true;   // (creator C40: held on past the first hit, it charges)
          startAttack(attackAnim(ctx), ctx); return;
        }
        if (pc.state === "atk") { if (pc.fi >= 1 && pc.atkCtx !== "run" && pc.anim !== "kick") pc.queued = true; return; }
        if (pc.state === "air" && AB.airCombo) { airAttack(); return; }
        if (pc.state === "airAtk") { if (pc.anim !== "dive" && pc.anim !== "flyKick" && pc.fi >= 1) pc.queued = true; return; }
      }
    }
    // air attacks are simple: no speed boost, gravity as usual (the fly kick only keeps the jump's own momentum)
    function airAttack() {
      if (armed()) { if (pc.airChain === 0 && startAttack([].concat(movesNow().air)[0], "air")) pc.airChain = 3; return; }
      if (pc.runJump && pc.airChain === 0 && AB.flyKick) { if (startAttack("flyKick", "air")) pc.airChain = 3; return; }
      const AIR = (() => { const m = movesNow()?.air; return Array.isArray(m) && m.length ? m : ["airPunch", "airKick", "dive"]; })();   // (C42: the fists' set's air chain)
      if (pc.airChain >= Math.min(3, AIR.length)) return;
      const name = AIR[pc.airChain];
      if (!startAttack(name, "air")) return;
      pc.airChain++;
      if (name === "dive") { const v = facingV(); pc.vz = Math.min(pc.vz, -120); pc.vx += v[0] * 12; pc.vy += v[1] * 9; }   // a short drop kick
      else pc.vz = Math.max(pc.vz, 30);                          // (a punch or kick hangs him in the air a moment: room for the next)
    }

    pc.emote = (id) => {
      const e = EMOTES.find((x) => x.id === id); if (!e) return false;
      if (pc.carrying || !(GROUND.has(pc.state) || pc.state === "fidget" || pc.state === "idle")) return false;
      pc.vx = pc.vy = 0; pc.dir = "S";
      if (e.id === "sit") { setState("sitGround", "sitGround"); say(pick(e.lines), "happy"); emit("pip.emote", { id: e.id }); return true; }
      setState("emote", e.anim); setMood(e.id, 3.2); say(pick(e.lines), e.id); emit("pip.emote", { id: e.id }); return true;
    };
    pc.wake = () => {
      if (pc.state !== "sleep") return;
      setState("air", "air"); pc.vz = 95; pc.z = 0.1; pc.runJump = false; pc.airChain = 3;
      quip("wake", "excited"); setMood("excited", 1.2); emit("pip.wake", {});
    };
    pc.say = say; pc.setMood = setMood; pc.quip = quip;
    // talking to Pip: he listens (hand to his ear), thinks (hand on chin), then answers; any move ends it
    pc.chat = (pose) => {
      if (pose == null) { if (pc.state === "chat") setState("idle", "idle"); return; }
      if (!(GROUND.has(pc.state) || pc.state === "fidget" || pc.state === "chat" || pc.state === "sleep")) return false;
      pc.vx = pc.vy = 0; pc.dir = "S"; pc.idleT = 0;
      setState("chat", pose === "listen" ? "listen" : pose === "think" ? "think" : "idle"); return true;
    };
    pc.react = (anim, mood) => {
      if (!A.get(anim)) return false;
      if (!(GROUND.has(pc.state) || pc.state === "fidget" || pc.state === "chat")) return false;
      pc.vx = pc.vy = 0; pc.dir = "S"; if (mood) setMood(mood, 3);
      setState("emote", anim); return true;
    };

    // ---- the frame loop
    pc.update = (dt, it) => {
      pc.time += dt;
      for (const b of [...pc.buffs]) { b.left -= dt; if (b.left <= 0) pc.unbuff(b.id); }
      if (pc.hitstop > 0) { pc.hitstop -= dt; return; }
      pc.stateT += dt;
      if (pc.iframeT > 0) pc.iframeT = Math.max(0, pc.iframeT - dt);
      handle(it);
      const st = pc.state, mv = moving(it);
      // moods (a mood wears off; low stamina only changes the face, never the mood)
      if (pc.moodT > 0) { pc.moodT -= dt; if (pc.moodT <= 0) pc.mood = "neutral"; }
      // stamina: running and attacks spend it; resting gives it back faster
      pc.spentT += dt;
      if (pc.spentT > S.regenDelay && st !== "run") {
        const k = ["sitting", "lying", "sitGround", "sleep"].includes(st) ? S.restRegenMult : 1;
        const was = pc.stam; pc.stam = Math.min(S.staminaMax, pc.stam + S.staminaRegen * k * dt);
        if (Math.floor(was / 10) !== Math.floor(pc.stam / 10)) emit("pip.stamina", { stamina: pc.stam, max: S.staminaMax });
      }
      if (pc.exhausted && pc.state !== "pant" && pc.stam >= S.recoverAt) { pc.exhausted = false; quip("recovered", "happy"); setMood("happy", 1.4); emit("pip.recovered", {}); }

      // ---- states
      if (GROUND.has(st)) {
        // (pc.gait: another system has his walk for now: pushing or pulling a crate, creator C40's Village.Verbs:
        // { k: speed × walk, anim, idle, dir: the way he keeps facing }; no running while it's on)
        const gt = pc.gait;
        const canRun = it.run && AB.run && !pc.exhausted && pc.stam > 0 && !gt;
        const sp = mv ? S.walkSpeed * (gt ? gt.k : canRun ? S.runMult : pc.exhausted ? S.tiredWalk : 1) : 0;
        pc.vx = it.mx * sp; pc.vy = it.my * sp * S.depthScale;
        if (mv) pc.dir = gt?.dir ?? dirOf(it.mx, it.my);
        const ns = mv ? (canRun ? "run" : "walk") : "idle";
        if (ns === "run") { pc.stam = Math.max(0, pc.stam - S.runDrain * dt); pc.spentT = 0; pc.lastRun = pc.time; if (pc.stam <= 0) { emit("pip.stamina", { stamina: 0, max: S.staminaMax }); exhaust(); } }
        if (pc.state === st && ns !== st) { if (st === "run" && ns === "idle") { sfx("skid"); fx("dust", { n: 4 }); } pc.state = ns; pc.stateT = 0; }
        const want = gt ? (mv ? gt.anim : gt.idle ?? "idle") : pc.carrying ? { idle: "carryIdle", walk: "carryWalk", run: "carryRun" }[pc.state] : pc.state === "idle" && armed()?.idle ? pc.weapon.idle : pc.state;
        if (pc.state !== "pant") play(want, { keep: true });
        // resting: fidgets now and then, dozing off after 20-30 s with nothing pressed
        if (pc.state === "idle" && !gt) {
          pc.idleT += dt;
          if (pc.idleT >= pc.sleepAt && !pc.carrying) { setState("sleep", "sleep"); quip("sleep", "tired", 0.7); emit("pip.sleep", {}); }
          else if (pc.idleT >= pc.fidgetAt && !pc.carrying) {
            const drowsy = Math.max(0, Math.min(1, (pc.idleT - (pc.sleepAt - S.drowsyFor)) / S.drowsyFor));
            const f = armed()?.fidgets ? pick(pc.weapon.fidgets.filter((x) => x !== pc.lastFidget && (x !== "c_fumble" || Math.random() < 0.3))) : pickFidget(drowsy, pc.lastFidget);
            pc.lastFidget = f; pc.fidgetAt = pc.idleT + rnd(...S.fidgetEvery) * (1 - 0.4 * drowsy) + 2;
            if (drowsy > 0.4) setMood("tired", 4);
            setState("fidget", f); pc.dir = "S"; pc.vx = pc.vy = 0; emit("pip.fidget", { id: f });
          }
        }
      } else if (st === "fidget") {
        pc.vx = pc.vy = 0; pc.idleT += dt;
        if (pc.done) setState("idle", "idle");
        else if (pc.idleT >= pc.sleepAt) { setState("sleep", "sleep"); emit("pip.sleep", {}); }
      } else if (st === "sleep") { pc.vx = pc.vy = 0; }
      else if (st === "pant") {
        pc.vx = pc.vy = 0; pc.lockT -= dt;
        if (pc.lockT <= 0) setState("idle", "idle");
      } else if (st === "huff") { pc.vx = pc.vy = 0; if (pc.done) setState("idle", "idle"); }
      else if (st === "emote") {
        pc.vx = pc.vy = 0;
        if ((mv && pc.stateT > 0.3) || pc.done || (anim()?.loop && pc.stateT > 2.4)) setState("idle", "idle");
      } else if (st === "sitGround") { pc.vx = pc.vy = 0; }
      else if (st === "chat") { pc.vx = pc.vy = 0; pc.idleT = 0; if (mv || it.jump || it.attack) setState("idle", "idle"); }
      else if (st === "goto") {
        const g = pc.gotoT; if (!g) setState("idle", "idle");
        else {
          const dx = g.x - pc.x, dy = g.y - pc.y, d = Math.hypot(dx, dy);
          if (d < 2 || pc.stateT > 5) { pc.vx = pc.vy = 0; pc.gotoT = null; pc.state = "idle"; g.then(); }
          else { pc.vx = dx / d * S.walkSpeed; pc.vy = dy / d * S.walkSpeed; pc.dir = dirOf(dx, dy); }
        }
      } else if (st === "sitDown") { pc.vx = pc.vy = 0; if (pc.done) setState("sitting", "sitIdle"); }
      else if (st === "sitting") { pc.vx = pc.vy = 0; }
      else if (st === "lieDown") { pc.vx = pc.vy = 0; if (pc.done) { setState("lying", "lieIdle"); pc.lieT = 0; } }
      else if (st === "lying") {
        pc.vx = pc.vy = 0; pc.lieT += dt;
        if (pc.lieT > S.lieSleepAfter && pc.anim !== "lieSleep") { play("lieSleep"); emit("pip.sleep", { bed: true }); }
      } else if (st === "standUp" || st === "getUp") {
        pc.vx = pc.vy = 0;
        if (pc.done) {
          if (st === "getUp" && pc.using) pc.using.busy = false;
          pc.using = null; const next = pc.after; pc.after = null; setState("idle", "idle");
          if (next === "jump") { setState("jumpStart", "jumpStart"); }
        }
      } else if (st === "pickUp" || st === "putDown") {
        pc.vx = pc.vy = 0;
        if (pc.done) { pc.using = null; setState("idle", pc.carrying ? "carryIdle" : "idle"); }
      } else if (st === "jumpStart") {
        // the take-off: the "jump" frame launches him
      } else if (st === "air" || st === "airAtk") {
        const speed = S.walkSpeed * (pc.runJump ? S.runMult : 1);
        if (mv && pc.anim !== "flyKick" && pc.anim !== "dive") {
          const k = Math.min(1, dt * S.airControl * 5);
          pc.vx += (it.mx * speed - pc.vx) * k; pc.vy += (it.my * speed * S.depthScale - pc.vy) * k;
          if (st === "air") pc.dir = dirOf(it.mx, it.my);
        }
        pc.vz -= S.gravity * dt; pc.z += pc.vz * dt;
        if (st === "air") { pc.anim = "air"; pc.fi = pc.vz > 50 ? 0 : pc.vz > -50 ? 1 : 2; pc.at = 0; }
        else {
          const nf = anim().frames.length;
          if (pc.queued && pc.airChain < 3 && pc.fi >= nf - 2 && pc.anim !== "dive" && pc.anim !== "flyKick") { pc.queued = false; airAttack(); }
          else if (pc.done && pc.anim !== "dive" && pc.anim !== "flyKick") pc.state = "air";
          if ((pc.anim === "flyKick" || pc.anim === "dive") && !pc.hitDone && pc.z < 24 && pc.fi >= 1) hitTargets(pc.anim);
          if (pc.anim === "flyKick" && pc.done) { pc.fi = 3; pc.at = 0; }
        }
        if (pc.z <= 0) land();
      } else if (st === "pound") {
        // (the ground pound: a 0.14 s tuck at the top, then a fast drop straight down; no steering)
        pc.poundT = (pc.poundT ?? 0) + dt; pc.vx = pc.vy = 0;
        pc.vz = pc.poundT < 0.14 ? 0 : -380; pc.z = Math.max(0, pc.z + pc.vz * dt);
        pc.anim = "jumpStart"; pc.fi = 1; pc.at = 0;
        if (pc.z <= 0) poundLand();
      } else if (st === "land") {
        pc.landT += dt; pc.vx *= Math.pow(0.002, dt); pc.vy *= Math.pow(0.002, dt);
        pc.anim = "land"; pc.fi = pc.landT < 0.07 ? 0 : pc.landT < 0.14 ? 1 : 2; pc.at = 0;
        if (pc.landT >= pc.landDur) { if (pc.pendingExhaust) exhaust(); else { setState(mv ? "walk" : "idle", mv ? "walk" : "idle"); endChain(); } }
      } else if (st === "atk") {
        if (pc.atkCtx === "walk" && (pc.anim === "wjab" || pc.anim === "wcross")) {
          if (mv) { pc.dir = dirOf(it.mx, it.my); pc.vx = it.mx * S.walkSpeed * S.walkAttackSpeed; pc.vy = it.my * S.walkSpeed * S.walkAttackSpeed * S.depthScale; } else { pc.vx = pc.vy = 0; }
        } else if (pc.anim === "runAtk") {
          const v = facingV(); pc.vx = v[0] * pc.lunge; pc.vy = v[1] * pc.lunge * S.depthScale; pc.lunge *= Math.pow(0.004, dt);
        } else { pc.vx = pc.vy = 0; }                                    // standing attacks are planted: no step at all
        // the next punch comes as soon as the follow-through starts (snappy), or the chain ends
        const n = anim().frames.length;
        if (!it.attackHeld) pc.holdOk = false;
        // (creator C40: the attack still held when the first hit ends (and nothing queued): he winds up a charged swing)
        if (pc.done && pc.holdOk && !pc.queued && !pc.atkAs && pc.chain.length === 1 && pc.atkCtx !== "run" && AB.charged && pc.time - pc.holdT0 >= S.special.charge.start) { startCharge(it); }
        else if (pc.queued && pc.fi >= n - 2 && pc.comboStep < Math.min(2, chainOf(mv ? "walk" : "stand").length - 1)) {
          pc.comboStep++; const ctx = mv ? "walk" : "stand"; if (mv) pc.dir = dirOf(it.mx, it.my);
          startAttack(attackAnim(ctx), ctx);
        } else if (pc.done) {
          pc.lunge = 0; endChain();
          if (pc.pendingExhaust) exhaust(); else setState(mv ? "walk" : "idle", mv ? "walk" : "idle");
        }
      } else if (st === "dash" || st === "roll" || st === "slide" || st === "slideUp" || st === "spin" || st === "bash" || st === "charge" || st === "throw") {
        tickSpecial(st, dt, it, mv);   // (creator C40: the special moves, below)
      }
      // the animation clock (air and landing pick their own frames)
      if (pc.state !== "air" && pc.state !== "land" && pc.state !== "pound" && pc.state !== "spin" && pc.state !== "charge") advance(dt);
      if (pc.state === "jumpStart" && pc.done) launch();
      // a stuck state can't last: anything passing through comes back to idle (a safety net)
      const TRANSIENT = { atk: 3, airAtk: 4, pound: 2, dash: 1, roll: 1.5, slide: 1.5, slideUp: 1, spin: 1.5, bash: 1.5, charge: 4, throw: 2, jumpStart: 1, land: 1.2, huff: 2, emote: 6, fidget: 9, sitDown: 2, standUp: 2, lieDown: 3, getUp: 3, pickUp: 3, putDown: 3, goto: 6, pant: 3 };
      if (TRANSIENT[pc.state] && pc.stateT > TRANSIENT[pc.state]) { pc.z = 0; pc.vz = 0; pc.iframeT = 0; if (pc.throwing) release(); pc.using && (pc.using.busy = false); if (pc.state !== "putDown") pc.using = null; setState("idle", pc.carrying ? "carryIdle" : "idle"); endChain(); }
      // (never NaN or Infinity: a bad number anywhere in the move maths (a speed, a lunge, a buff's multiplier, a gamepad)
      // and he stands still at his last good spot, back to idle; logged once: shared/village-nav.js V.Nav.report)
      if (![pc.vx, pc.vy, pc.vz, pc.z, pc.x, pc.y, dt].every(Number.isFinite)) {
        const G = pc._good; pc.vx = pc.vy = pc.vz = 0; pc.lunge = 0; if (!Number.isFinite(pc.z)) pc.z = 0;
        if (G) { pc.x = G.x; pc.y = G.y; } if (!Number.isFinite(pc.x) || !Number.isFinite(pc.y)) { pc.x = 0; pc.y = 0; }
        if (!Number.isFinite(dt)) dt = 0;
        if (pc.state !== "idle") { setState("idle", "idle"); endChain(); }
        try { root.Village?.Nav?.report?.("nan", { who: "pip", where: pc.inside ? "indoors" : "outdoors", x: pc.x, y: pc.y }); } catch { /* */ }
      }
      // move, and keep out of the furniture
      pc.x += pc.vx * dt; pc.y += pc.vy * dt;
      if (Number.isFinite(pc.x) && Number.isFinite(pc.y)) { const G = pc._good ??= { x: 0, y: 0 }; G.x = pc.x; G.y = pc.y; }
      if (world && !["sitting", "sitDown", "lying", "lieDown", "getUp", "standUp"].includes(pc.state)) world.collide(pc, pc.using);
      // blinking, talking
      pc.blinkT -= dt; if (pc.blinkT <= 0) { pc.blinking = 0.12; pc.blinkT = rnd(2, 4.5); } if (pc.blinking > 0) pc.blinking -= dt;
      if (pc.talk) { pc.talk.t += dt; const last = pc.talk.syl[pc.talk.syl.length - 1]; if (!last || pc.talk.t > last.t + last.dur + 0.2) pc.talk = null; }
    };
    function advance(dt) {
      const an = anim(); if (!an) return;
      pc.at += dt * 1000;
      for (let guard = 0; guard < 50; guard++) {
        const f = an.frames[pc.fi]; if (!f || pc.at < f.d) break;
        if (pc.fi < an.frames.length - 1) { pc.at -= f.d; pc.fi++; onFrame(pc.anim, pc.fi); }
        else if (an.loop) { pc.at -= f.d; pc.fi = an.loopFrom ?? 0; onFrame(pc.anim, pc.fi); }
        else { pc.at = f.d; pc.done = true; break; }
      }
    }
    function launch() {
      pc.state = "air"; pc.stateT = 0; pc.vz = S.jumpPower * (pc.runJump ? S.runJumpBoost : 1); pc.z = 0.1; pc.airChain = 0;
      if (pc.runJump) { const v = facingV(); const sp = Math.hypot(pc.vx, pc.vy); const want = S.walkSpeed * S.runMult; if (sp < want * 0.8) { pc.vx = v[0] * want; pc.vy = v[1] * want * S.depthScale; } else { pc.vx /= 0.6; pc.vy /= 0.6; } }
      else { pc.vx /= 0.6; pc.vy /= 0.6; }
      sfx("jump"); fx("dust", { n: 4 }); emit("pip.jump", { run: pc.runJump });
      if (Math.random() < 0.5) { const syl = audio?.speak(pick(["hup!", "hoo!", "yip!"]), "happy") ?? []; pc.talk = { syl, t: 0 }; }
    }
    // ---- the ground pound (creator C38, §25.4): tuck, drop, slam. The slam is a hit like any other (the dummy, the trees,
    // then HOOKS.strike: the building's breakables and mechanisms), with the tags blunt + pound + area (move-tags.json)
    function startPound() {
      const cost = S.attackCost.pound ?? ATK.pound.cost ?? 12;
      if (pc.exhausted || pc.stam <= 0) { fizzle(); return false; }
      pc.state = "pound"; pc.stateT = 0; pc.poundT = 0; pc.anim = "jumpStart"; pc.fi = 1; pc.at = 0; pc.done = false;
      pc.vx = pc.vy = 0; pc.vz = 0; pc.hitDone = false; pc.queued = false; pc.chain = ["pound"]; pc.chainHits = 0;
      spend(cost); sfx("whiff", 1.4);
      if (Math.random() < 0.8) { const syl = audio?.speak(pick(ATK.pound.voice), "excited") ?? []; pc.talk = { syl, t: 0 }; }
      emit("pip.attack", { move: "pound", ctx: "air", stamina: pc.stam });
      return true;
    }
    function poundLand() {
      pc.z = 0; pc.vz = 0;
      const n = hitTargets("pound");
      pc.state = "land"; pc.stateT = 0; pc.landT = 0; pc.landDur = 0.36; pc.anim = "land"; pc.fi = 0; pc.at = 0;
      sfx("land", 1.3); sfx("stomp"); fx("shake", { k: 1.4 * S.shake }); fx("dust", { n: 12 }); fx("ring", {});
      try { HOOKS.pound?.(pc, { x: pc.x, y: pc.y, r: ATK.pound.rad, hits: n }); } catch (e) { console.warn("pound hook", e); }
      pc.runJump = false; pc.airChain = 0; pc.queued = false;
      emit("pip.land", { big: true, pound: true });
      emit("pip.pound", { x: pc.x, y: pc.y, r: ATK.pound.rad, hits: n });
    }
    // ---- the special moves on the ground (creator C40, §25.4, O66–O67). Each one is a state with its own clock; the hits go
    // through hitTargets like any other (the dummy, the trees, then HOOKS.strike: breakables and mechanisms) with their own
    // tags (assets/combat/move-tags.json). The numbers: S.special, S.attackCost, ATK. Nothing here when not learned.
    const SP = () => S.special;
    const anyAnim = (...names) => names.find((n) => A.get(n)) ?? "idle";
    const groundish = () => GROUND.has(pc.state) || pc.state === "fidget" || (pc.state === "land" && pc.landT > 0.1);
    function sweepSet() { const w = armed(), m = w ? movesNow()?.stand?.[0] : null, a = m && ATK[m]; return a?.set && SP().spin.sets.includes(a.set) ? m : null; }
    function special(it) {
      if (!groundish() || pc.carrying || pc.exhausted) return false;
      if (HOOKS.special?.(pc, it)) return true;   // (C43: a class's ability on the special key)
      const mv = moving(it);
      if ((pc.state === "run" || (mv && it.run && AB.run && pc.stam > 0)) && AB.slide) return startSlide(it);
      if (!mv && AB.spin && sweepSet()) return startSpin();
      if (mv && AB.roll) return startRoll(it);
      if (!mv && AB.dash) return startDash();
      return false;
    }
    function begin(state, animName, cost, move) {
      if (pc.exhausted || pc.stam <= 0) { fizzle(); return false; }
      pc.gotoT = null; setState(state, animName); pc.hitDone = false; pc.queued = false; pc.chain = [move]; pc.chainHits = 0;
      spend(cost); emit("pip.attack", { move, ctx: "special", stamina: pc.stam }); emit("pip.special", { move });
      if (Math.random() < 0.7 && ATK[move]?.voice) { const syl = audio?.speak(pick(ATK[move].voice), "excited") ?? []; pc.talk = { syl, t: 0 }; }
      return true;
    }
    function dirFrom(it) { if (moving(it)) pc.dir = dirOf(it.mx, it.my); return facingV(); }
    function startDash() {
      if (pc.time < (pc.dashReadyT ?? 0)) return false;
      if (!begin("dash", "dash", SP().dash.cost, "dashRam")) return false;
      const v = facingV(), D = SP().dash; pc.spV = [v[0] * D.dist / D.t, v[1] * D.dist / D.t * S.depthScale];
      pc.iframeT = D.iframes[1] - D.iframes[0]; pc.dashReadyT = pc.time + S.dashCooldown; sfx("dash"); fx("dust", { n: 4 });
      return true;
    }
    function startRoll(it) {
      const v = dirFrom(it), D = SP().roll;
      if (!begin("roll", anyAnim("sm_roll", "dash"), SP().roll.cost, "roll")) return false;
      pc.spV = [v[0] * D.dist / D.t, v[1] * D.dist / D.t * S.depthScale]; pc.iframeT = 0; sfx("whiff", 0.7); fx("dust", { n: 3 });
      return true;
    }
    function startSlide(it) {
      const v = dirFrom(it), D = SP().slide, sp = S.walkSpeed * S.runMult * D.speed;
      if (!begin("slide", anyAnim("sm_slide", "dash"), SP().slide.cost, "slide")) return false;
      pc.spV = [v[0] * sp, v[1] * sp * S.depthScale]; sfx("skid"); fx("dust", { n: 5 });
      return true;
    }
    function startSpin() {
      const m = sweepSet(); if (!m) return false;
      const a0 = ATK[m], w = armed(), D = SP().spin, base = (a0.weapon && w?.stats?.power?.[m]) || a0.pow;
      const reach = (a0.reach + (w?.stats?.reachBy || 0)) * S.reach;
      ATK.spin = { ...a0, reach: 0, rad: Math.round(reach), pow: Math.round(base * D.mult * 100) / 100, fin: true, max: D.max, like: m, tags: ["spin", "area"], words: ["Whirl!", "Spin-bonk!", "Wheee-THWAP!"] };
      if (!begin("spin", m, SP().spin.cost, "spin")) return false;
      const fr = A.get(m)?.frames ?? []; pc.spinFi = fr.findIndex((f) => f.ev === "active"); if (pc.spinFi < 1) pc.spinFi = Math.min(2, Math.max(0, fr.length - 1));
      pc.fi = pc.spinFi; pc.at = 0; pc.spinD0 = Math.max(0, DIR8.indexOf(pc.dir)); sfx("swish");
      return true;
    }
    function startBash() {
      if (!begin("bash", anyAnim("sm_bash", "cross"), SP().bash.cost, "bash")) return false;
      const v = facingV(), D = SP().bash; pc.spV = [v[0] * D.lunge / (D.t * 0.5), v[1] * D.lunge / (D.t * 0.5) * S.depthScale]; sfx("swish");
      return true;
    }
    function startCharge() {
      const w = armed() ? movesNow() : null, fin = w ? w.stand[Math.min(2, w.stand.length - 1)] : "kick";
      pc.chargeFin = fin; pc.chargeLv = 0; pc.state = "charge"; pc.stateT = 0; pc.anim = fin; pc.fi = 0; pc.at = 0; pc.done = false; pc.vx = pc.vy = 0;
      sfx("swish"); emit("pip.charge", { level: 0, move: fin });
    }
    function releaseCharge() {
      const C = SP().charge, lv = pc.chargeLv, fin = pc.chargeFin, a0 = ATK[fin], first = pc.chain[0];
      if (!lv || !a0) { pc.chargeLv = 0; endChain(); setState("idle", "idle"); return; }
      const f0 = ATK[first] ?? a0, w = armed();
      const base = (f0.weapon && w?.stats?.power?.[first]) || f0.pow, finPow = (a0.weapon && w?.stats?.power?.[fin]) || a0.pow;
      const pow = Math.round(Math.min(base * C.mult[lv - 1], finPow * C.cap) * 100) / 100;
      ATK.charged = { ...a0, pow, rad: a0.rad + C.grow[lv - 1], fin: true, like: fin, tags: ["charged"], level: lv, words: lv > 1 ? ["KA-BLAMMO!", "WHOMP!"] : ["WHAM!", "Ka-POW!"] };
      const cost = ((a0.weapon && w?.cost?.(fin, S)) ?? S.attackCost[fin] ?? 7) + C.cost[lv - 1];
      if (pc.stam <= 0) { fizzle(); return; }
      pc.atkCtx = "stand"; setState("atk", fin); pc.atkAs = "charged"; pc.hitDone = false; pc.queued = false; pc.comboStep = 2; pc.chain.push("charged");
      spend(cost); sfx("whiff", 1.6); fx("shake", { k: 0.6 * lv * S.shake });
      { const syl = audio?.speak(lv > 1 ? "HI-YAAAH!" : "hi-yah!", "excited") ?? []; pc.talk = { syl, t: 0 }; }
      emit("pip.attack", { move: "charged", ctx: "stand", level: lv, power: pow, stamina: pc.stam });
    }
    function startThrow() {
      const o = pc.carrying; if (!o) return false;
      if (!begin("throw", anyAnim("throwAway", "cross"), SP().throw.cost, "throw")) return false;
      pc.throwing = o; pc.vx = pc.vy = 0;
      return true;
    }
    function release() {
      const o = pc.throwing; pc.throwing = null; if (!o || pc.carrying !== o) return;
      const v = facingV(), D = SP().throw;
      o.held = false; pc.carrying = null; o.x = pc.x + v[0] * 8; o.y = pc.y + v[1] * 5 + 1; o.z = 22;
      o.vz = D.up; o.vx = v[0] * D.speed; o.vy = v[1] * D.speed * 0.75; o.falling = true; o.thrown = true; o.spin = (Math.random() < 0.5 ? -1 : 1) * 10;
      o._dmgHit = false; o._mechHit = false; sfx("whiff", 1.2);
      emit("pip.throw", { id: o.id, kind: o.kind }); emit("pip.interact", { action: "throw", id: o.id, kind: o.kind });
    }
    function tickSpecial(st, dt, it, mv) {
      const D = SP()[st === "slideUp" ? "slide" : st], T = pc.stateT;
      const after = () => { pc.spV = null; pc.iframeT = 0; endChain(); if (pc.pendingExhaust) exhaust(); else setState(mv ? "walk" : "idle", mv ? "walk" : "idle"); };
      if (st === "dash") {
        const k = Math.max(0, 1 - T / D.t); pc.vx = pc.spV[0] * (0.4 + 1.2 * k); pc.vy = pc.spV[1] * (0.4 + 1.2 * k);
        if (!pc.hitDone && T >= D.hitAt) { hitTargets("dashRam"); pc.hitDone = true; }
        if (T >= D.t) after();
      } else if (st === "roll") {
        const k = Math.max(0, 1 - T / D.t); pc.vx = pc.spV[0] * (0.5 + k); pc.vy = pc.spV[1] * (0.5 + k);
        pc.iframeT = T >= D.iframes[0] && T < D.iframes[1] ? D.iframes[1] - T : 0;
        if (T >= D.t) { sfx("land", 0.6); fx("dust", { n: 3 }); after(); }
      } else if (st === "slide") {
        const k = Math.pow(D.keep, T / D.t); pc.vx = pc.spV[0] * k; pc.vy = pc.spV[1] * k;
        if (!pc.hitDone) hitTargets("slide");
        if (Math.random() < dt * 14) fx("dust", { n: 1 });
        if (T >= D.t) { pc.state = "slideUp"; pc.stateT = 0; play(anyAnim("sm_slide_up", "land")); }
      } else if (st === "slideUp") {
        pc.vx *= Math.pow(0.02, dt); pc.vy *= Math.pow(0.02, dt);
        if (T >= D.up) after();
      } else if (st === "spin") {
        pc.vx = pc.vy = 0; const k = Math.min(1, T / D.t);
        pc.dir = DIR8[(pc.spinD0 + Math.floor(k * 8.99)) % 8]; pc.fi = pc.spinFi; pc.at = 0;
        if (!pc.hitDone && T >= D.hitAt) { hitTargets("spin"); pc.hitDone = true; }
        if (Math.random() < dt * 10) fx("dust", { n: 1 });
        if (T >= D.t) { pc.dir = DIR8[pc.spinD0]; after(); }
      } else if (st === "bash") {
        const k = Math.max(0, 1 - T / (D.t * 0.5)); pc.vx = (pc.spV?.[0] ?? 0) * k; pc.vy = (pc.spV?.[1] ?? 0) * k;
        if (!pc.hitDone && T >= D.hitAt) {
          const v = facingV(); hitTargets("bash"); pc.hitDone = true; fx("shake", { k: 0.8 * S.shake });
          try { HOOKS.shove?.(pc, { x: pc.x + v[0] * ATK.bash.reach, y: pc.y + v[1] * ATK.bash.reach * 0.75, v, px: D.shove, rad: ATK.bash.rad }); } catch (e) { console.warn("shove hook", e); }
        }
        if (T >= D.t) after();
      } else if (st === "charge") {
        const held = pc.time - pc.holdT0, lv = held >= D.levels[1] ? 2 : held >= D.levels[0] ? 1 : 0;
        pc.vx = pc.vy = 0; if (mv) pc.dir = dirOf(it.mx, it.my);
        pc.anim = pc.chargeFin; pc.fi = 0; pc.at = 0;
        if (lv > pc.chargeLv) { pc.chargeLv = lv; sfx("sparkle"); audio?.tone?.({ type: "triangle", f0: lv > 1 ? 784 : 587, f1: lv > 1 ? 1047 : 784, dur: 0.18, vol: 0.04 }); fx("sparkle", { n: 3 + lv * 3 }); emit("pip.charge", { level: lv, move: pc.chargeFin }); }
        if (!it.attackHeld || held > D.auto) releaseCharge();
      } else if (st === "throw") {
        pc.vx = pc.vy = 0;
        if (pc.throwing && T >= D.release && !A.get(pc.anim)?.frames?.some((f) => f.ev === "toss")) release();
        if (pc.done) { if (pc.throwing) release(); after(); }
      }
    }
    pc.special = (it = { mx: 0, my: 0 }) => special(it);   // (tests and the dev console: the same contextual Special)
    pc.bash = () => (AB.bash && (GROUND.has(pc.state) || pc.state === "fidget") && !pc.carrying ? startBash() : false);
    function land() {
      const dive = pc.anim === "dive", fly = pc.anim === "flyKick";
      if (dive && !pc.hitDone) hitTargets("dive");
      pc.z = 0; pc.vz = 0; pc.state = "land"; pc.stateT = 0; pc.landT = 0; pc.landDur = dive ? 0.26 : 0.21; pc.anim = "land"; pc.fi = 0; pc.at = 0;
      if (dive) { sfx("land", 1.2); sfx("stomp"); fx("shake", { k: 1.0 }); fx("dust", { n: 6 }); } else { sfx("land", 1); fx("dust", { n: 5 }); }
      if (fly) { pc.vx *= 0.4; pc.vy *= 0.4; }
      pc.runJump = false; pc.airChain = 0; pc.queued = false;
      emit("pip.land", { big: dive });
    }

    // ---- what to draw: the anim frame plus the face of the moment (mood, low stamina, blinking, talking)
    pc.frame = () => {
      const an = anim(), f = an?.frames[Math.min(pc.fi, (an?.frames.length ?? 1) - 1)];
      const o = {};
      const base = f?.p.face ?? "smirk";
      const free = base === "smirk" || base === "smile" && !an?.emote;
      if (free) {
        if (pc.mood !== "neutral" && MOOD_FACE[pc.mood]) o.face = MOOD_FACE[pc.mood];
        else if (pc.exhausted || pc.stam < S.lowStamina) o.face = "tired";
      }
      const face = o.face ?? base, eyes = f?.p.eyes ?? Pip.Rig.FACES[face]?.eyes;
      if (pc.blinking > 0 && ["open", "look", "sad", "excited"].includes(eyes)) o.eyes = "blink";
      if (pc.voiceLevel != null) { const L = pc.voiceLevel; o.mouth = L > 0.42 ? "talk3" : L > 0.2 ? "talk2" : L > 0.06 ? "talk1" : "closed"; }
      else if (pc.talk) {
        const t = pc.talk.t, k = pc.talk.syl.findIndex((s) => t >= s.t && t < s.t + s.dur * 0.85);
        if (k >= 0 && !["shout", "yawn"].includes(face)) o.mouth = k % 2 ? "talk1" : "talk2";
      }
      // (dancing or bopping along to the music: the weapon goes on his back, in both styles; render2d draws the same)
      if (pc.weapon && !f?.p.weapon) {
        const holster = pc.holstered || pc.carrying || ["emote", "fidget", "sleep", "sitGround", "sitting", "sitDown", "standUp", "lying", "lieDown", "getUp", "pant", "huff"].includes(pc.state) || an?.emote || an?.fidget || SLUNG.has(pc.anim);
        if (holster) o.weapon = { kind: pc.weapon.kind, at: "back" };
        else o.weapon = { kind: pc.weapon.kind, at: "hand", dir: pc.weapon.hold.dir };
      } else if (pc.weapon?.data && f?.p.weapon?.kind === "club") o.weapon = { ...f.p.weapon, kind: pc.weapon.kind };   // (a weapon from data through the club's moves: its own shape, creator C12)
      return { anim: pc.anim, fi: pc.fi, dir: an?.face ?? pc.dir, over: o, key: (o.weapon ? (o.weapon.kind === "club" ? "" : o.weapon.kind) + o.weapon.at + "|" : "") + `${pc.anim}|${pc.fi}|${o.face ?? ""}|${o.eyes ?? ""}|${o.mouth ?? ""}` };
    };
    pc.dirOf = dirOf; pc.DV = DV;
    return pc;
  }
  const SLUNG = new Set(["banjoDance", "bopAlong", "whistle"]);
  Pip.Controller = { ITEMS, create, STATS, ABILITIES, ATK, QUIPS, EMOTES, FIDGETS, DIR8, DV, dirOf, hooks: HOOKS };
})(typeof window !== "undefined" ? window : globalThis);
