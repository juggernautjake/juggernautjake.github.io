// The weapons' attack sets (gear wave G3, GEAR-CATALOGUE.md §14): every melee weapon made as data swings its own CLASS'S
// moves instead of the club's: swords slash, spears thrust (with the longest reach), axes, maces and hammers come down
// overhead (slower, harder), daggers stab quickly, staves sweep, flails swing wide, brass knuckles punch. The moves are
// Action Studio actions (assets/actions/atk_<set>_<move>.json, creator C17's format, made by tools/creator/gear-waves/
// g3-attacks.mjs and bundled with the other actions): three standing hits (the third a finisher), a running hit, an air
// hit and, for the long weapons, an idle held upright. Here they become the controller's attacks (its ATK table: reach,
// radius, power, sounds, words), with their walking versions (the stand moves over the walk's legs) and their 2D drawings
// (the five pose families the old style didn't have: atkThrust, atkLunge, atkStab, atkStab2, atkChop), and each weapon's
// numbers come from its stats: power from its damage (the club's 2 → its 1.6 swing), reach from its reach, the stamina of
// a swing from its stamina cost, a critical hit from its crit. The hits go through the controller's own hit path
// (hitTargets: the dummy, the trees, pip.hit). The club, Dawnbringer, the bow and the shovel are untouched.
//   Village.Attacks = { SETS, setOf(doc), item(entry) → the controller's item, install(game), install2d(), POSES2D }
// Load after the actions (shared/village-actions.js registers the frames) and before shared/village-equip.js.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip;
  const C = P?.Controller, An = P?.Anims;
  const r2 = (v) => Math.round(v * 100) / 100;
  // ---- the sets: the moves' base hit areas (px in front, radius) and their power and stamina, as multiples of the
  // weapon's (power: × damage × 0.8, so the club's 2 would give its own 1.6; stamina: × (4 + staminaCost / 4))
  const WORDS = {
    slash: { sfx: "hitM", words: [["Shing!", "Slash!", "Swish!"], ["Shaang!", "Slash!"], ["KA-SHING!", "Hyah!"]], voice: ["hya!", "hup!", "hi-YAH!"] },
    slash2h: { sfx: "hitM", words: [["Shing!", "Slash!"], ["Shaang!", "Swoosh!"], ["KER-CHUNK!", "CLEAVE!"]], voice: ["hya!", "hup!", "hi-YAH!"] },
    overhead: { sfx: "thockH", words: [["Chop!", "Thunk!", "Whack!"], ["Chunk!", "Thwack!"], ["KER-THUNK!", "BONK!"]], voice: ["hup!", "ha!", "hi-yah!"] },
    overhead2h: { sfx: "thockH", words: [["CHOP!", "Thunk!"], ["Chunk!", "WHUMP!"], ["KER-BOOM!", "TIMBER!"]], voice: ["hrrup!", "hah!", "HI-YAH!"] },
    thrust: { sfx: "hitM", words: [["Poke!", "Thrust!", "Hup!"], ["Jab!", "Poke!"], ["LUNGE!", "Ka-POKE!"]], voice: ["hup!", "ha!", "hyaa!"] },
    stab: { sfx: "hitL", words: [["Stab!", "Tik!", "Pip!"], ["Tak!", "Stab!"], ["Shk-SHK!", "Gotcha!"]], voice: ["hup", "ha", "hya!"] },
    sweep: { sfx: "thock", words: [["Swoosh!", "Whap!"], ["Thwap!", "Whoosh!"], ["THWACK!", "BONK!"]], voice: ["hup!", "ha!", "hi-yah!"] },
    sweep1h: { sfx: "thock", words: [["Swoosh!", "Whap!"], ["Thwap!"], ["Whack!", "Bonk!"]], voice: ["hup!", "ha!", "hya!"] },
    flail: { sfx: "thockH", words: [["Whirr-THUNK!", "Whomp!"], ["Klonk!", "Whump!"], ["KER-RASH!", "WHAM!"]], voice: ["hup!", "ha!", "hi-yah!"] },
  };
  // [reach, radius, power ×, stamina ×] per move (1, 2, 3 the finisher; run; air)
  const SETS = {
    slash: { hit: { 1: [17, 12, 1.0, 1.0], 2: [17, 12, 1.1, 1.0], 3: [20, 11, 1.6, 1.6], run: [18, 12, 1.4, 1.8], air: [15, 12, 1.15, 1.15] }, ref: 1.2, hold: [0.25, -0.75, 0.6], fidgets: "club" },
    slash2h: { hit: { 1: [18, 12, 1.1, 1.1], 2: [18, 12, 1.2, 1.1], 3: [19, 13, 1.9, 1.8], run: [19, 12, 1.5, 1.9], air: [16, 12, 1.2, 1.2] }, ref: 1.4, hold: [0.12, 1, 0.14], idle: true },
    overhead: { hit: { 1: [16, 11, 1.25, 1.15], 2: [16, 12, 1.15, 1.1], 3: [18, 13, 1.85, 1.8], run: [17, 11, 1.5, 1.9], air: [15, 11, 1.3, 1.2] }, ref: 1.0, hold: [0.85, -0.42, 0.45], idle: "c_idle", fidgets: "club" },
    overhead2h: { hit: { 1: [17, 12, 1.35, 1.3], 2: [17, 13, 1.25, 1.25], 3: [19, 14, 2.1, 2.0], run: [18, 12, 1.6, 2.0], air: [16, 12, 1.35, 1.3] }, ref: 1.4, hold: [0.12, 1, 0.14], idle: true },
    thrust: { hit: { 1: [22, 8, 1.0, 1.0], 2: [22, 8, 1.05, 1.0], 3: [27, 9, 1.6, 1.6], run: [24, 9, 1.4, 1.8], air: [18, 9, 1.1, 1.1] }, ref: 2.0, hold: [0.08, 1, 0.1], idle: true },
    stab: { hit: { 1: [12, 8, 0.75, 0.7], 2: [12, 8, 0.75, 0.7], 3: [13, 9, 1.2, 1.1], run: [14, 9, 1.0, 1.2], air: [12, 9, 0.8, 0.8] }, ref: 0.8, hold: [0.2, -0.8, 0.5], fidgets: "club" },
    sweep: { hit: { 1: [17, 13, 0.95, 1.0], 2: [17, 13, 1.0, 1.0], 3: [18, 13, 1.5, 1.5], run: [18, 12, 1.3, 1.7], air: [16, 12, 1.1, 1.1] }, ref: 1.8, hold: [0.12, 1, 0.14], idle: true },
    sweep1h: { hit: { 1: [16, 12, 0.95, 1.0], 2: [16, 12, 1.0, 1.0], 3: [17, 12, 1.4, 1.4], run: [17, 12, 1.3, 1.7], air: [15, 12, 1.1, 1.1] }, ref: 1.5, hold: [0.12, 1, 0.14], idle: true },
    flail: { hit: { 1: [18, 13, 1.15, 1.1], 2: [18, 13, 1.2, 1.1], 3: [19, 14, 1.8, 1.7], run: [19, 13, 1.5, 1.9], air: [16, 12, 1.25, 1.2] }, ref: 1.3, hold: [0.85, -0.42, 0.45], idle: "c_idle", fidgets: "club" },
    // brass knuckles: his own punches (the fists' moves), harder
    punch: { fists: true, hit: { jab: [13, 9, 0.9, 0.7], cross: [14, 9, 1.0, 0.7], kick: [16, 11, 1.4, 1.1], runAtk: [15, 10, 1.4, 1.4], airPunch: [13, 10, 0.9, 0.8] }, ref: 0.6, hold: [0.2, -0.9, 0.3] },
  };
  // which set a weapon plays: its document's "attack" (G3), else by its kind (the G0 keepsakes), its two hands
  const OF_ID = { woodSword: "slash", moonSword: "slash", moonDagger: "stab", quarterstaff: "sweep" };
  function setOf(doc) {
    if (!doc) return null;
    let a = doc.attack ?? OF_ID[doc.id] ?? null; if (!a) return null;
    if (a === "slash" && doc.twoHanded) a = "slash2h";
    if (a === "overhead" && doc.twoHanded) a = "overhead2h";
    if (a === "sweep" && !doc.twoHanded) a = "sweep1h";
    return SETS[a] ? a : null;
  }
  // ---- the controller's attacks: an ATK entry per move (and per walking version)
  const MOVES = ["1", "2", "3", "run", "air"];
  const id = (s, m) => `atk_${s}_${m}`;
  function wireAtk() {
    if (!C?.ATK || !An?.all) return 0;
    let n = 0;
    for (const [s, set] of Object.entries(SETS)) {
      if (set.fists) {
        // (the fists' anims under their own names, so a hit counts the knuckles' power: the frames are the fists' own)
        const map = { jab: "jab", cross: "cross", kick: "kick", runAtk: "runAtk", airPunch: "airPunch", wjab: "wjab", wcross: "wcross" };
        for (const [m, base] of Object.entries(map)) {
          const nm = "atk_punch_" + m, a0 = An.all[base], k0 = C.ATK[base]; if (!a0 || !k0) continue;
          if (!An.all[nm]) An.all[nm] = { ...a0, name: nm, group: "Gear: punch", label: "Brass knuckles: " + (a0.label ?? base), map2d: base };
          const h = set.hit[m] ?? set.hit[m.replace(/^w/, "")] ?? [k0.reach, k0.rad, 1, 1];
          C.ATK[nm] = { ...k0, reach: h[0], rad: h[1], weapon: "data", set: s, mv: m.replace(/^w/, "") }; n++;
        }
        continue;
      }
      const W = WORDS[s];
      for (const m of MOVES) {
        const nm = id(s, m); if (!An.all[nm]) continue;
        const h = set.hit[m], k = m === "3" ? 2 : m === "2" ? 1 : 0;
        C.ATK[nm] = { reach: h[0], rad: h[1], pow: 1.6 * h[2], ...(m === "3" || m === "run" ? { fin: true } : {}), ...(m === "air" ? { air: true } : {}), sfx: W.sfx, words: W.words[k], voice: [W.voice[k]], weapon: "data", set: s, mv: m }; n++;
      }
      // the walking versions of the first two hits: the same arms over the walk's legs (as the club's wc_swing)
      for (const m of ["1", "2"]) {
        const base = An.all[id(s, m)], nm = id(s, "w" + m); if (!base || An.all[nm]) continue;
        const nf = base.frames.length;
        An.all[nm] = { ...base, name: nm, label: (base.label ?? nm) + " (walking)", steps: [0, Math.floor(nf / 2)],
          frames: base.frames.map((f, i) => { const w = An.walkPose((m === "2" ? 0.5 : 0) + i / Math.max(8, nf)); return { ...f, p: { ...f.p, legL: w.legL, legR: w.legR, y: (f.p.y ?? 0) * 0.5 + w.y * 0.5 } }; }) };
        C.ATK[nm] = { ...C.ATK[id(s, m)], mv: "w" + m }; n++;
      }
    }
    return n;
  }
  // ---- a weapon's controller item (shared/village-equip.js asks, for every weapon from data): the set's moves with this
  // weapon's power, reach, stamina and crit, its idle and fidgets, how it's carried
  function item(e) {
    const s = setOf(e.doc); if (!s || !C?.ITEMS?.club) return null;
    const set = SETS[s], st = e.stats ?? {}, dmg = st.damage || 2, crit = st.crit ?? 0, sc = st.staminaCost || 8, club = C.ITEMS.club;
    const power = {}, cost = {};
    for (const [nm, a] of Object.entries(C.ATK)) {
      if (a.set !== s) continue;
      const mv = a.mv, h = set.hit[mv] ?? set.hit[mv.replace(/^w/, "")];
      if (!h) continue;
      power[nm] = r2(h[2] * dmg * 0.8); cost[nm] = r2(Math.max(2, h[3] * (4 + sc / 4)));
    }
    // (a critical hit: its chance from the weapon's crit, half again as hard; the word pops up over the target)
    const stats = { power: critPower(power, crit), reachBy: Math.round(((st.reach ?? set.ref) - set.ref) * 6), crit, set: s };
    const moves = set.fists ? { stand: ["atk_punch_jab", "atk_punch_cross", "atk_punch_kick"], walk: ["atk_punch_wjab", "atk_punch_wcross", "atk_punch_kick"], run: "atk_punch_runAtk", air: "atk_punch_airPunch" }
      : { stand: [id(s, 1), id(s, 2), id(s, 3)], walk: [id(s, "w1"), id(s, "w2"), id(s, 3)], run: id(s, "run"), air: id(s, "air") };
    const idle = set.idle === true ? id(s, "idle") : set.idle ?? null;
    return { id: e.key ?? e.id, kind: e.kind ?? e.doc.weapon3d?.kind ?? e.id, name: e.name ?? e.doc.name, tier: Number(String(e.band ?? e.doc.band ?? "B0").slice(1)) || 0, type: "weapon", data: true, set: s, twoHanded: Boolean(e.doc.twoHanded),
      stats, ...(idle && An.all[idle] ? { idle } : {}), fidgets: set.fidgets === "club" ? club.fidgets : ["lookAround", "scratchQ"], moves, hold: { dir: set.hold },
      cost: (name, S) => cost[name] ?? r2(Math.max(2, (S.attackCost?.[name] ?? 6) * sc / 8)) };
  }
  let critHit = false;
  function critPower(power, crit) {
    const out = {};
    for (const [k, v] of Object.entries(power)) Object.defineProperty(out, k, { enumerable: true, get: () => { const c = crit > 0 && Math.random() < crit; critHit = critHit || c; return c ? r2(v * 1.5) : v; } });
    return out;
  }

  // ============================================================================================== the 2D drawings
  // the five pose families the old style didn't have, drawn like its own (art2d/pip-art.js FB / SB: the weapon in armR /
  // armF at wa degrees, wl its drawn length; the front view gets mirrored to his right hand there, as everything held)
  const SB = (o) => Object.assign({ y: 0, crouch: 0, lean: 0, hx: 0, hy: 0, stretch: 0, legB: [0, 3, 0, 5], legF: [0, 3, 0, 5], armB: [0, 3, 0, 5], armF: [0, 3, 1, 5], fistB: 1, fistF: 1, air: false, face: null }, o);
  const FB = (o) => Object.assign({ y: 0, crouch: 0, lean: 0, hx: 0, hy: 0, stretch: 0, legL: [0, 0, 0], legR: [0, 0, 0], armL: [0, 5], armR: [0, 5], air: false, armsFront: false, face: null }, o);
  const LUNGE_L = { legF: [3, 3, 5, 5], legB: [-2, 3, -4, 5] };
  const POSES2D = {
    atkThrust: { n: 4, dur: [110, 45, 120, 130], lock: 1,
      side: (i) => [SB({ lean: -1, armF: [-1, 1, -2, 2], armB: [1, 1, 2, 1], wa: -4, face: "grit" }), SB({ lean: 1, armF: [3, 0, 6, 0], armB: [3, 0, 7, 0], wa: 0, legF: [2, 3, 3, 5], legB: [-1, 3, -2, 5], face: "shout" }),
        SB({ lean: 1, armF: [3, 0, 6, 0], armB: [3, 0, 7, 0], wa: 0, legF: [2, 3, 3, 5], legB: [-1, 3, -2, 5], face: "shout" }), SB({ armF: [1, 2, 2, 3], armB: [1, 2, 3, 2], wa: -8, face: "grit" })][i],
      front: (i) => [FB({ armR: [-1, 1], armL: [1, 2], wa: 75, wl: 5, face: "grit" }), FB({ armR: [-2, 3, 1], armL: [2, 3], armsFront: 1, wa: 90, wl: 4, face: "shout" }), FB({ armR: [-2, 3, 1], armL: [2, 3], armsFront: 1, wa: 90, wl: 4, face: "shout" }), FB({ armR: [0, 3], armL: [1, 3], wa: 70, wl: 6, face: "grit" })][i],
      back: (i) => [FB({ armR: [1, 1], wa: -90, wl: 5 }), FB({ armR: [0, -2], armL: [0, -2], wa: -90, wl: 4 }), FB({ armR: [0, -2], armL: [0, -2], wa: -90, wl: 4 }), FB({ armR: [0, 3], wa: -95, wl: 6 })][i] },
    atkLunge: { n: 5, dur: [150, 45, 180, 160, 140], lock: 1,
      side: (i) => [SB({ lean: -1, crouch: 1, armF: [-1, 1, -3, 2], armB: [0, 1, 1, 1], wa: -4, face: "grit" }), SB({ lean: 2, crouch: 1, armF: [3, 0, 7, 0], armB: [3, 0, 7, 1], wa: 0, ...LUNGE_L, face: "shout" }),
        SB({ lean: 2, crouch: 2, armF: [3, 0, 7, 0], armB: [3, 0, 7, 1], wa: 2, ...LUNGE_L, face: "shout" }), SB({ lean: 1, crouch: 1, armF: [2, 1, 4, 2], wa: -5, face: "grit" }), SB({ armF: [1, 2, 2, 3], wa: -20, face: "grit" })][i],
      front: (i) => [FB({ crouch: 1, armR: [-1, 1], armL: [1, 2], wa: 70, wl: 5, face: "grit" }), FB({ crouch: 2, armR: [-2, 3, 1], armL: [2, 3], armsFront: 1, wa: 90, wl: 3, face: "shout" }), FB({ crouch: 2, armR: [-2, 4, 1], armL: [2, 4], armsFront: 1, wa: 90, wl: 3, face: "shout" }), FB({ crouch: 1, armR: [-1, 3], wa: 70, wl: 6, face: "grit" }), FB({ armR: [0, 4], wa: -70, face: "grit" })][i],
      back: (i) => [FB({ crouch: 1, armR: [1, 1], wa: -90, wl: 5 }), FB({ crouch: 2, armR: [0, -2], armL: [0, -2], wa: -90, wl: 3 }), FB({ crouch: 2, armR: [0, -2], armL: [0, -2], wa: -90, wl: 3 }), FB({ crouch: 1, armR: [0, 2], wa: -95, wl: 6 }), FB({ armR: [0, 4], wa: -100 })][i] },
    atkStab: { n: 4, dur: [60, 35, 70, 80], lock: 1,
      side: (i) => [SB({ armF: [0, 2, 0, 2], wa: -6, face: "grit" }), SB({ lean: 1, armF: [3, 0, 6, 0], wa: 0, legF: [2, 3, 3, 5], face: "shout" }), SB({ armF: [2, 1, 4, 1], wa: 4, face: "shout" }), SB({ armF: [1, 2, 2, 4], wa: -30, face: "grit" })][i],
      front: (i) => [FB({ armR: [1, 1], wa: 60, wl: 7, face: "grit" }), FB({ armR: [-3, 3, 1], armsFront: 1, wa: 90, wl: 5, face: "shout", hx: -1 }), FB({ armR: [-2, 3], armsFront: 1, wa: 85, wl: 6, face: "shout" }), FB({ armR: [0, 4], wa: -70, face: "grit" })][i],
      back: (i) => [FB({ armR: [1, 1], wa: -80, wl: 7 }), FB({ armR: [-2, -3], wa: -90, wl: 5, hx: -1 }), FB({ armR: [-2, -2], wa: -90, wl: 6 }), FB({ armR: [0, 4], wa: -100 })][i] },
    atkStab2: { n: 4, dur: [55, 35, 70, 80], lock: 1,
      side: (i) => [SB({ armF: [1, 3, 1, 5], wa: -20, face: "grit" }), SB({ lean: 1, armF: [3, -1, 6, -2], wa: -14, legF: [2, 3, 3, 5], face: "shout" }), SB({ armF: [2, 0, 4, -1], wa: -10, face: "shout" }), SB({ armF: [1, 2, 2, 4], wa: -30, face: "grit" })][i],
      front: (i) => [FB({ armR: [3, 1], wa: 40, wl: 7, face: "grit" }), FB({ armR: [-4, 2, 1], armsFront: 1, wa: 110, wl: 5, face: "shout", hx: -1 }), FB({ armR: [-3, 2], armsFront: 1, wa: 105, wl: 6, face: "shout" }), FB({ armR: [0, 4], wa: -70, face: "grit" })][i],
      back: (i) => [FB({ armR: [3, 1], wa: -60, wl: 7 }), FB({ armR: [-3, -3], wa: -110, wl: 5, hx: -1 }), FB({ armR: [-3, -2], wa: -100, wl: 6 }), FB({ armR: [0, 4], wa: -100 })][i] },
    atkChop: { n: 6, dur: [170, 120, 45, 160, 140, 160], lock: 1,
      side: (i) => [SB({ stretch: 1, lean: -1, armF: [0, -3, -1, -6], wa: -160, face: "grit" }), SB({ stretch: 1, lean: -2, y: -1, armF: [-1, -3, -2, -7], wa: -172, face: "grit" }),
        SB({ lean: 2, crouch: 1, armF: [3, 0, 6, 2], wa: 40, face: "shout" }), SB({ lean: 2, crouch: 2, armF: [3, 1, 6, 3], wa: 68, face: "shout" }), SB({ lean: 1, crouch: 1, armF: [2, 2, 4, 4], wa: 40, face: "grit" }), SB({ armF: [1, 2, 2, 4], wa: -50, face: "grit" })][i],
      front: (i) => [FB({ stretch: 1, armR: [-2, -8], armsFront: 1, wa: -95, face: "grit" }), FB({ stretch: 1, y: -1, armR: [-2, -9], armsFront: 1, wa: -90, face: "grit" }),
        FB({ crouch: 1, armR: [-3, 3], armsFront: 1, wa: 90, wl: 6, face: "shout" }), FB({ crouch: 2, armR: [-3, 4], armsFront: 1, wa: 95, wl: 6, face: "shout" }), FB({ crouch: 1, armR: [-1, 4], wa: 60, face: "grit" }), FB({ armR: [0, 5], wa: -75, face: "grit" })][i],
      back: (i) => [FB({ stretch: 1, armR: [-2, -8], wa: -90 }), FB({ stretch: 1, y: -1, armR: [-2, -9], wa: -90 }), FB({ crouch: 1, armR: [-3, -3], wa: -90, wl: 6 }), FB({ crouch: 2, armR: [-3, -2], wa: -90, wl: 5 }), FB({ crouch: 1, armR: [0, 2], wa: -100 }), FB({ armR: [0, 5], wa: -105 })][i] },
  };
  // (the old style's art loads by itself, a moment after the page: the families go in as soon as it's there)
  function install2d() {
    const A2 = root.Art2D; if (!A2?.POSES) return false;
    for (const [k, v] of Object.entries(POSES2D)) if (!A2.POSES[k]) A2.POSES[k] = v;
    return true;
  }
  if (root.document && root.setInterval && !install2d()) { let n = 0; const iv = setInterval(() => { if (install2d() || ++n > 600) clearInterval(iv); }, 100); }

  // ============================================================================================== in the game
  // a critical hit says so over the target (game.js passes Pip's events: pip.hit); nothing else about the hit path changes
  function install(game) {
    const word = (o) => game.vil?.parts?.push({ type: "word", text: "Critical!", x: o?.x ?? game.pc.x, y: o?.y ?? game.pc.y, z: 46, vx: 0, vy: 0, vz: 12, t: 0, life: 1.0, c: "#ffd27a", s: 1 });
    const A = { critHits: 0, onEvent(type, d) { if (type !== "pip.hit" || !critHit) return; critHit = false; A.critHits++; word(game.world?.get?.(d?.target)); game.audio?.sfx?.("ding", game.pc); } };
    game.attacks = A;
    return A;
  }
  // (the hit word comes through the game's event stream: shared/village-equip.js forwards pip.hit to it)
  const n = wireAtk();
  V.Attacks = { SETS, setOf, item, install, install2d, POSES2D, WORDS, wired: n, takeCrit: () => { const c = critHit; critHit = false; return c; } };
})(typeof window !== "undefined" ? window : globalThis);
