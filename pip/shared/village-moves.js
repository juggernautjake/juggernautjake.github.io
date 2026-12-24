// Pip's Homestead: the special moves (creator PLAN §25.4, decisions O66–O67). C38 brought the GROUND POUND forward so that
// "a ground pound attack might trigger a button" (the owner, 2026-10-06); C40 adds the rest of the table. The moves
// themselves live in the one controller (engine/controller.js: the states pound, dash, roll, slide, spin, bash, charge,
// throw; their numbers in STATS.special, STATS.attackCost and ATK); this file says which moves Pip has, saves that, reads
// the owner's data switches, and adds what the moves look like in both styles (the placeholder animations until wave A1's
// land, and the pound's shockwave ring: the world's particles).
//   THE SPECIAL KEY (O66, contextual: K / pad Y; remappable as the action "dash"): in the air → ground pound; running →
//     slide; standing with a sweep-class weapon (staves, flails, two-handed swords) → spin; walking → dodge roll;
//     standing → dash (locked); shield up (K held) + attack → shield bash; attack held past the first hit → a charged
//     swing (two levels); attack while carrying something → throw it. A move not learned: K does what it always did.
//   UNLOCKS (O67): a flag "ability:<move>" (a scene step { do: "flag", flag: "ability:pound" }, or the building flag of
//     the same name) teaches it: the pound is GrandPip's "Thunder-Stomp" lesson, the dash a later story beat; slide,
//     charged swing, throw, roll, spin and bash are Pip's from the start (spin and bash also need the weapon / shield).
//     Saved: localStorage "pip-village-abilities" = { pound: <when>, slide: false (locked again by hand), … }. The
//     editor's test play has every move unless localStorage "pip-moves-test" = "as-saved"; the dev console's
//     "ability <move> on | off".
//   THE NUMBERS ("good, not crazy" before Highmere, §23: a jab is 10): pound 24 (ring r 18, floor height, 12 stamina);
//     dash 8 (a ram, 30 px in 0.26 s, i-frames 0.12 s, 10 stamina, 0.9 s cooldown); slide 14 (ankle height 0–8, 8
//     stamina, 0.42 s); roll no damage (36 px in 0.44 s, i-frames 0.04–0.32 s, 8 stamina); spin × 1.2 the weapon's first
//     swing (a ring r = its reach, up to three things, 14 stamina); bash 16 (big knockback, shoves a crate 12 px, 9
//     stamina); charged × 1.8 / × 2.6 the first hit (at 0.6 s / 1.2 s held, + 6 / + 12 stamina, never more than 1.25 ×
//     the weapon's finisher); throw by the thing's weight (the damage model's: 0.6 + wt × 0.1, at most 2.6; 5 stamina).
//   THE DATA SWITCH: assets/combat/move-tags.json "rules": { "diveKickPressesPlates": false } (the owner's open question:
//     should the air combo's dive kick, which carries the pound tag, press stone plates? Off: it doesn't; on: it counts
//     as a small pound for them). Read here as Village.Moves.rule("diveKickPressesPlates"); village-mech.js applies it.
//   Village.Moves = { SPECIALS, has(id), unlock(id, quiet), lock(id), list(), rule(name), install(game), anims() }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Moves) return;
  const KEY = "pip-village-abilities";
  const ls = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch { return {}; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private */ } },
  };
  const C = () => root.Pip?.Controller;
  // §25.4's table (the descriptions; the live numbers are the controller's: power and stamina below are read from it)
  const SPECIALS = [
    { id: "pound", label: "Ground pound", key: "Special (K) in the air", tags: ["blunt", "pound", "area"], atk: "pound", start: false, unlock: "GrandPip's Thunder-Stomp lesson (a scene sets the flag ability:pound)", anims: ["sm_pound_start", "sm_pound_fall", "sm_pound_land", "sm_pound_recover"] },
    { id: "dash", label: "Dash", key: "Special (K) standing still", tags: ["dash"], atk: "dashRam", start: false, iframes: "0–0.12 s", unlock: "a story beat (a scene sets the flag ability:dash)", anims: ["dash"] },
    { id: "slide", label: "Slide", key: "Special (K) while running", tags: ["slide", "kick", "blunt"], atk: "slide", start: true, unlock: "from the start", anims: ["sm_slide", "sm_slide_up"] },
    { id: "roll", label: "Dodge roll", key: "Special (K) while walking", tags: ["dodge"], atk: null, start: true, iframes: "0.04–0.32 s", unlock: "from the start", anims: ["sm_roll"] },
    { id: "charged", label: "Charged swing", key: "hold attack (J) past the first hit: 0.6 s, 1.2 s", tags: ["charged"], atk: null, start: true, unlock: "from the start", anims: ["sm_charge_loop", "each set's finisher"] },
    { id: "spin", label: "Spin", key: "Special (K) standing, with a sweep-class weapon", tags: ["spin", "area"], atk: null, start: true, unlock: "from the start, with a staff, a flail or a two-handed sword", anims: ["sm_spin"] },
    { id: "bash", label: "Shield bash", key: "hold K (shield up), then attack (J)", tags: ["bash", "blunt"], atk: "bash", start: true, unlock: "from the start, with a shield", anims: ["sm_bash"] },
    { id: "throw", label: "Throw", key: "attack (J) while carrying something", tags: ["throw", "blunt"], atk: null, start: true, unlock: "from the start", anims: ["vb_throw_over"] },
  ];
  const BY = new Map(SPECIALS.map((s) => [s.id, s]));
  const BUILT = new Set(SPECIALS.map((s) => s.id));
  const numbers = (s) => {
    const c = C(), S = c?.STATS, a = s.atk ? c?.ATK?.[s.atk] : null, P = S?.special ?? {};
    const out = { power: a?.pow ?? null, damage: a ? Math.round(a.pow * 10) : null, stamina: P[s.id]?.cost ?? a?.cost ?? null };
    if (s.id === "pound") out.stamina = a?.cost ?? S?.attackCost?.pound ?? 12;
    if (s.id === "charged") Object.assign(out, { mult: P.charge?.mult, levels: P.charge?.levels, stamina: P.charge?.cost, cap: P.charge?.cap });
    if (s.id === "spin") Object.assign(out, { mult: P.spin?.mult, max: P.spin?.max });
    if (P[s.id]?.t) out.t = P[s.id].t;
    return out;
  };
  const M = { game: null, saved: null, test: false };
  // (test play has every move, unless localStorage "pip-moves-test" = "as-saved": then it plays as the save says)
  const testAll = () => { if (!V.BuildingRun?.test) return false; try { return localStorage.getItem("pip-moves-test") !== "as-saved"; } catch { return true; } };
  const saved = () => (M.saved ??= ls.get());
  // learned: test play, else the save (a time = learned, false = locked again by hand), else the move's default (O67)
  const has = (id) => { if (!BUILT.has(id)) return false; if (M.test) return true; const v = saved()[id]; return v == null ? Boolean(BY.get(id).start) : Boolean(v); };
  function apply() { const pc = M.game?.pc; if (!pc?.abilities) return; for (const id of BUILT) pc.abilities[id] = has(id); }
  const LINES = { pound: "A real Thunder-Stomp! Jump, then K… THOOM!", dash: "Whoosh! K, and I'm off like a shot!", slide: "Run, then K: wheee!", roll: "Walk, then K: a tumble-roll!" };
  function unlock(id, quiet = false) {
    if (!BUILT.has(id)) return false;
    const S = saved(); if (has(id) && S[id] !== false) { apply(); return false; }
    S[id] = Date.now(); ls.set(S); apply();
    const pc = M.game?.pc, sp = BY.get(id);
    if (!quiet && pc) {
      try { M.game.audio?.sfx?.("ding", { x: pc.x, y: pc.y, k: 0.7 }); } catch { /* */ }
      setTimeout(() => { try { pc.say?.(LINES[id] ?? "A new move: " + sp.label + "!", "excited"); } catch { /* */ } }, 300);
      for (let i = 0; i < 10; i++) M.game.vil?.parts?.push({ type: "sparkle", x: pc.x + (Math.random() - 0.5) * 14, y: pc.y, z: 6 + Math.random() * 30, vx: 0, vy: 0, vz: 10, t: 0, life: 1.2, c: "#fff1a8" });
    }
    return true;
  }
  function lock(id) { if (!BUILT.has(id)) return false; const S = saved(); if (BY.get(id).start) S[id] = false; else delete S[id]; ls.set(S); apply(); return true; }
  // ---- the owner's data switches (assets/combat/move-tags.json "rules", bundled into shared/village-combat-data.js)
  const RULES0 = { diveKickPressesPlates: false };
  const rule = (name) => { const r = V.CombatData?.moves?.rules; return r && name in r ? r[name] : RULES0[name]; };
  // the slam's shockwave: a ring of dust puffs racing out over the floor (the world's particles: both styles)
  function ring(pc, d) {
    const vil = M.game?.vil; if (!vil?.parts) return;
    const r = d.r ?? 18, n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, sp = r * 3.2;
      vil.parts.push({ type: "dust", x: pc.x + Math.cos(a) * 3, y: pc.y + Math.sin(a) * 2, z: 1, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.55, vz: 6, t: 0, life: 0.32, s: 1.6, c: "#efe6cc", grav: 0 });
    }
  }
  // ---- the placeholder animations (until wave A1's rig-made ones land, §26.4): 3D poses on the rig, each with the old
  // style's nearest drawing (map2d / map2dFrames), so every move reads in both styles. Ids are the catalogue's.
  function anims() {
    const A = root.Pip?.Anims, R = root.Pip?.Rig; if (!A?.all || !A.over || !A.STAND || !R?.pose) return 0;
    const all = A.all, ST = A.STAND, o = (p) => A.over(ST, p), full = (p) => R.pose(p), TAU = Math.PI * 2;
    const put = (name, label, d) => { if (all[name]) return 0; all[name] = { name, group: "Special moves", label, loop: false, ...d }; return 1; };
    let n = 0;
    const SLIDE = (k) => o({ y: -6.2 - k * 0.4, lean: -0.38, legL: { foot: [0.4, 1.4 + k * 0.3, 5.6], toe: -0.5 }, legR: { foot: [0.7, 0, -2.0] }, armL: { hand: [3.6, -1.6, -3.2] }, armR: { hand: [3.2, -2.0, -3.6] }, head: [-0.1, 0, 0], face: "excited", hair: [0, 0, -2.4], tail: [0, 0, -2.4] });
    n += put("sm_slide", "Slide (placeholder)", { loop: true, frames: [{ p: SLIDE(0), d: 90 }, { p: SLIDE(1), d: 90 }], map2d: "dash", map2dFrames: [["dash", 2], ["dash", 3]] });
    n += put("sm_slide_up", "Slide · up again (placeholder)", { frames: [{ p: o({ y: -3.0, lean: 0.1, legL: { foot: [0.4, 0, 2.4] }, armL: { hand: [2.4, -4.0, 1.0] }, armR: { hand: [2.4, -4.0, 1.0] }, face: "happy" }), d: 90 }, { p: o({ face: "happy" }), d: 90 }], map2d: "dash", map2dFrames: [["dash", 4], ["idle", 0]] });
    // (the roll: tucked up small, the whole body turning over once, forwards: the rig's rot pitch)
    const TUCK = { y: -6.4, lean: 0.85, legL: { foot: [0.5, 4.2, 2.6] }, legR: { foot: [0.5, 4.2, 2.6] }, armL: { hand: [-1.0, -3.2, 4.2], fist: 1 }, armR: { hand: [-1.0, -3.2, 4.2], fist: 1 }, head: [0.5, 0, 0], face: "grit", rotY: 6 };
    n += put("sm_roll", "Dodge roll (placeholder)", { frames: [0, 1, 2, 3, 4, 5].map((i) => ({ p: full({ ...TUCK, rot: [(i / 6) * TAU, 0, 0] }), d: 70 })).concat([{ p: o({ y: -2.0, lean: 0.2, face: "happy" }), d: 60 }]), map2d: "pickup", map2dFrames: [["pickup", 1], ["dive", 0], ["dive", 1], ["pickup", 1], ["dive", 0], ["pickup", 1], ["pickup", 2]] });
    const BASH = (k) => o({ y: -1.4, lean: 0.12 + 0.3 * k, legL: { foot: [0.7, 0, 1.2 + 2.0 * k] }, legR: { foot: [0.6, 0, -1.4 - 1.2 * k] }, armL: { hand: [1.3, -1.6, 5.4 + 1.6 * k], fist: 1, elbow: 0.3 }, armR: { hand: [1.8, -6.8, 1.6], fist: 1 }, head: [0, -0.06, 0.04], face: "grit" });
    n += put("sm_bash", "Shield bash (placeholder)", { frames: [{ p: BASH(-0.4), d: 70 }, { p: BASH(1), d: 120, ev: "swish" }, { p: BASH(0.8), d: 90 }, { p: BASH(0), d: 80 }], map2d: "dashPunch", map2dFrames: [["dashPunch", 0], ["dashPunch", 2], ["dashPunch", 2], ["dashPunch", 3]] });
    // pushing and pulling something heavy (Village.Verbs), and straining at what won't budge
    const PUSH = (ph) => ({ ...A.walkPose(ph, { stride: 2.0, lift: 1.4 }), lean: 0.42, armL: { hand: [0.5, -1.4, 6.0] }, armR: { hand: [0.5, -1.4, 6.0] }, head: [-0.15, 0, 0], face: "grit" });
    n += put("vb_push_heavy", "Push something heavy (placeholder)", { loop: true, steps: [0, 4], frames: Array.from({ length: 8 }, (_, i) => ({ p: full(PUSH(i / 8)), d: 135 })), map2d: "carryWalk" });
    const PULL = (ph) => ({ ...A.walkPose(1 - ph, { stride: 1.8, lift: 1.2 }), lean: -0.22, armL: { hand: [0.2, -4.4, 5.2], fist: 1 }, armR: { hand: [0.2, -4.4, 5.2], fist: 1 }, head: [0.1, 0, 0], face: "grit" });
    n += put("vb_pull_heavy", "Pull something heavy (placeholder)", { loop: true, steps: [0, 4], frames: Array.from({ length: 8 }, (_, i) => ({ p: full(PULL(i / 8)), d: 150 })), map2d: "carryWalk" });
    n += put("vb_push_idle", "Hands on something heavy (placeholder)", { loop: true, frames: [{ p: full({ ...PUSH(0.25), legL: { foot: [0.5, 0, 1.4] }, legR: { foot: [0.5, 0, -1.6] }, face: "smirk" }), d: 300 }], map2d: "carryIdle" });
    const STRAIN = (k) => full({ ...PUSH(0.25), lean: 0.5 + 0.03 * k, x: 0.2 * k, legL: { foot: [0.5, 0, 2.0] }, legR: { foot: [0.5, 0, -2.6] }, face: "grit", eyes: "wince" });
    n += put("vb_push_strain", "It won't budge (placeholder)", { loop: true, frames: [{ p: STRAIN(1), d: 80 }, { p: STRAIN(-1), d: 80 }], map2d: "carryIdle" });
    return n;
  }
  // (a scene's flag, or a building flag: polled; cheap)
  function watch() {
    const g = M.game; if (!g) return;
    const flags = Object.assign({}, g.vil?.flags ?? {}, g.scenes?.flags ?? {});
    let bf = {}; try { bf = JSON.parse(localStorage.getItem("pip-building-flags") ?? "{}") ?? {}; } catch { /* */ }
    for (const id of BUILT) if (!has(id) && saved()[id] !== false && (flags["ability:" + id] || bf["ability:" + id])) unlock(id);
  }
  function install(game) {
    anims();
    if (M.game === game) { M.test = testAll(); apply(); return API; }
    M.game = game; M.test = testAll();
    apply();
    const H = C()?.hooks; if (H) H.pound = (pc, d) => { try { ring(pc, d); } catch (e) { console.warn("moves: ring", e); } };
    if (root.setInterval) setInterval(() => { try { watch(); } catch { /* */ } }, 1000);
    game.moves = API;
    return API;
  }
  (V.DevCommands ??= []).push((cmd, { ok, err }) => {
    cmd("ability", { help: "ability [list | <move> on | off] — the special moves Pip has (creator C38–C40: pound, dash, slide, roll, charged, spin, bash, throw)", run(a) {
      if (!a[0] || a[0] === "list") return SPECIALS.map((s) => { const q = numbers(s); return ok(`${s.id} · ${s.label} · ${s.key} · ${has(s.id) ? "HAS IT" : "locked: " + s.unlock}${q.damage != null ? " · " + q.damage + " dmg" : ""}${q.stamina != null ? " · " + q.stamina + " stamina" : ""}`); });
      const id = a[0]; if (!BUILT.has(id)) return [err(`"${id}" isn't a special move (ability list)`)];
      if (a[1] === "off") { lock(id); return [ok(id + ": locked")]; }
      unlock(id, true); return [ok(id + ": unlocked · " + BY.get(id).key)];
    } });
  });
  const API = { SPECIALS, has, unlock, lock, install, rule, anims, numbers: (id) => (BY.has(id) ? numbers(BY.get(id)) : null), list: () => SPECIALS.map((s) => ({ ...s, built: true, has: has(s.id), ...numbers(s) })), _ring: ring };
  V.Moves = API;
  anims();
})(typeof window !== "undefined" ? window : globalThis);
