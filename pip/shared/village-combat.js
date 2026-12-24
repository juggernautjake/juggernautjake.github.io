// Pip's Homestead: the combat runtime (creator PLAN §27.10, phase C39; decisions O38, O70, O113). ONE runtime that plays a
// move for any ACTOR (Pip, a cast member, a creature later) from its frame data (`"pip-action"` v2, §27.4), and resolves
// what it touches:
//   FRAME DATA: each frame of a v2 action may carry `box` (it holds until a later frame's says otherwise): hitboxes
//     (circle, box, arc, capsule, ring; on the body, a hand, a foot or the weapon's tip; a height band; damage, types,
//     tags, knockback, hitstun, hit-stop, a group so a target is hit once per group), hurtbox overrides, the STATES
//     (i-frames, armour, super-armour, a parry window, a block window), root motion, effects and projectile spawns; the
//     action's `combat` block has its role, cost and cancel windows. The runtime never keeps its own animation clock:
//     the frame is the one being drawn (Pip: pc.anim / pc.fi; the cast: their act and actT), so both styles agree.
//   HURTBOXES are computed from the rig's skeleton each frame (Pip.Rig._skeleton: head, torso, arms and legs as capsules,
//     scaled by the body's height), unless a frame overrides them (a crouch, a tucked roll).
//   THE EXISTING MOVES (the controller's ATK table: fists, the club, the G3 sets, Dawnbringer, C40's specials, C19's
//     combat uses through pc.strike) have no frame data: each gets an AUTOMATIC HITBOX from its ATK entry at its "active"
//     frame (the controller's own circle: reach in front, radius + 6, the world's y × 1.3), asked for through the
//     controller's hook (Pip.Controller.hooks.query). The bow's shots fly through `shot()` the same way.
//   THE SHADOW SWITCH (localStorage "pip-combat-runtime"): "off" (the controller alone), "shadow" (both run, the
//     controller's answer is used, any difference is logged in Combat.shadow), "on" (the default once the golden test
//     went green: the runtime's answer is used, and the actors' hurtboxes join the targets). tests/combat-golden.cjs
//     proves "on" and "shadow" play exactly as "off", frame for frame.
//   HITS (resolve): i-frames → dodged · a parry window → parried (the attacker recoils, rx_recoil, hit-stop for both) ·
//     a block window (or the shield's block, village-equip.js) → blocked (× 0.3, a little stamina) · else the damage
//     formula through Village.Scales (power × 10 × strength × the type multiplier × armour, §27.5), armour (× n, no
//     flinch) and super-armour (no flinch), knockback, hitstun, a hurt reaction (rx_hit_small / rx_hit_big), the hit's
//     word, sound and shake. Pip's HP only moves when COMBAT DAMAGE is on (O70: off in the game; the arena and the dev
//     console turn it on); at 0 HP anyone gets the COSY KNOCK-OUT (dazed, stars, back up with 30 % HP: never death).
//   LIGHT NPC BEHAVIOURS (assets/combat/behaviours: spar, guard, flee) for any cast member, through the cast's own
//     runtime (its job held, as the arena holds them): GrandPip spars at the dummy (or with Pip), a deputy guards a
//     spot with a gentle shove (no damage), a villager flees and comes back when it's calm.
//   PROJECTILES ("pip-projectile"): spawned by a frame (`box.spawn`), or tracked from the bow (its looks and landings
//     kept); 24 at most.
//   THE DEBUG OVERLAY (dev only, the console's `combat on`): hitboxes and area shapes, hurtboxes, i-frame flashes (never
//     more than 3 a second, O113), the states, damage numbers and the current move's frame-data timeline, in both styles;
//     the Test Arena draws the same layers (tools/creator/src/arena/overlays.js) from snapshot().
//   BUDGETS: 8 active combatants, 24 live projectiles, the whole step under 0.5 ms a frame (tests/combat-budget.mjs).
// Hooks (small, anchored): engine/controller.js hitTargets → hooks.query; bow.js → shot() and track(); game.js →
// install(game), tick(dt), paint() and the special's cancel windows (cancel(it)); the Test Arena's runtime → swing(),
// actor(), snapshot(); devconsole.js reads Village.DevCommands.
//   Village.Combat = { install, tick, paint, mode(), setMode(m), damageOn(), setDamage(on), overlay(on), actor(id, o),
//     actors(), removeActor(id), play(who, actionId), swing(npc, actionId, o), behave(who, behaviourId, o), stop(who),
//     resolve(att, hb, def), query, shot, track, cancel, hurtOf(actor), frameData(name), timeline(), snapshot(),
//     project(snap, toScreen), paint, draw(ctx, projected, on, o), movesFor(pc), why(pc), on(type, fn), shadow, budget,
//     stats(), SHAPES, shapePoly, inShape, framesOf(a), geometry(o), simulate(o) }
//   (C41, the frame-data editor: geometry() is one frame's hurtboxes and placed hitboxes for its overlay, simulate() its
//   stage preview with no game; a move from Pip's attack table with frame data lands through the controller, its boxes
//   saying where: query())
//   (C42, move sets: the controller's chains come from the bound "pip-moveset" document (hooks.moves → movesFor(pc):
//   resolveSet() over the bindings, chainsOf() the set); whyFor(o) is "Why this move set?" for the suite's inspectors,
//   player(set) plays a tree by its inputs with no game, driver() / setDriver("legacy") is the golden test's switch)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Combat) return;
  const Pip = () => root.Pip;
  const DIR8 = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
  const DV = { E: [1, 0], SE: [0.707, 0.707], S: [0, 1], SW: [-0.707, 0.707], W: [-1, 0], NW: [-0.707, -0.707], N: [0, -1], NE: [0.707, -0.707] };
  const dirOf = (x, y) => DIR8[((Math.round(Math.atan2(y, x) / (Math.PI / 4)) % 8) + 8) % 8];
  const MET = 1.3, DEPTH = 0.75;   // (the world's depth metric: the controller's hit test measures dy × 1.3; forward on the ground is y × 0.75)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r2 = (v) => Math.round(v * 100) / 100;
  const pick = (a) => (a?.length ? a[Math.floor(Math.random() * a.length)] : null);
  const now = () => (root.performance?.now ? root.performance.now() : Date.now());
  const ls = {
    get(k) { try { return root.localStorage?.getItem(k) ?? null; } catch { return null; } },
    set(k, v) { try { if (v == null) root.localStorage?.removeItem(k); else root.localStorage?.setItem(k, String(v)); } catch { /* private */ } },
  };
  const MODE_KEY = "pip-combat-runtime", DMG_KEY = "pip-combat-damage", OVL_KEY = "pip-combat-overlay";
  const MODES = ["off", "shadow", "on"];
  const BUDGET = { actors: 8, projectiles: 24, ms: 0.5 };
  const ENGINE_SFX = new Set(["thock", "thockH", "hitL", "hitM", "hitH", "squeak", "whiff", "swish", "huff"]);
  const SHAPES = ["circle", "box", "arc", "capsule", "ring"];
  const SWING_FRAMES = 20;   // (how long a hitbox stays in the overlay after it was tested: a third of a second, fading)
  const NAMES = { pip: "Pip", grandpip: "GrandPip", mom: "Mom", biscuit: "Biscuit" };
  const nice = (id) => NAMES[id] ?? String(id ?? "").replace(/^ar_/, "");
  const short = (act) => String(act ?? "").replace(/^cb_(rx_)?/, "").replace(/_/g, " ");

  const C = { game: null, frame: 0, actors: new Map(), projs: [], tracked: [], swings: [], nums: [], ev: new Map(), modeOver: null, dmgOver: null, ovl: null,
    shadow: { n: 0, same: 0, diff: 0, last: null, log: [] }, budget: { ms: 0, max: 0, n: 0, actors: 0, projs: 0 }, lastTL: null, lineT: new Map(), skCache: new Map(), canvas: null, warned: false, sim: false, simN: 0 };   // (sim: the editor's preview is running (C41): nothing reaches the world)

  // ============================================================================================== switches
  const mode = () => C.modeOver ?? (MODES.includes(ls.get(MODE_KEY)) ? ls.get(MODE_KEY) : "on");   // (on by default since the golden test is green: the controller's own answer, the same targets in the same order)
  function setMode(m, persist = true) { if (!MODES.includes(m)) return mode(); if (persist) { ls.set(MODE_KEY, m); C.modeOver = null; } else C.modeOver = m; return m; }
  // O70: Pip taking damage is OFF in the game until the owner says so (the arena and the dev console turn it on)
  const damageOn = () => C.dmgOver ?? ls.get(DMG_KEY) === "1";
  function setDamage(on, persist = true) { if (persist) { ls.set(DMG_KEY, on ? "1" : null); C.dmgOver = null; } else C.dmgOver = Boolean(on); return damageOn(); }
  const overlayOn = () => (C.ovl ?? ls.get(OVL_KEY) === "1");
  function overlay(on) { if (on == null) return overlayOn(); C.ovl = Boolean(on); ls.set(OVL_KEY, on ? "1" : null); if (!on && C.canvas) { const g = C.canvas.getContext("2d"); g.clearRect(0, 0, C.canvas.width, C.canvas.height); C.canvas.hidden = true; } return C.ovl; }

  // ============================================================================================== events
  function on(type, fn) { (C.ev.get(type) ?? C.ev.set(type, new Set()).get(type)).add(fn); return () => C.ev.get(type)?.delete(fn); }
  function emit(type, d = {}) { const o = { type, f: C.frame, ...d }; if (C.sim) return o; for (const fn of [...(C.ev.get(type) ?? []), ...(C.ev.get("*") ?? [])]) { try { fn(o); } catch (e) { console.warn("combat: " + type, e); } } return o; }

  // ============================================================================================== the data
  const CM = () => V.CombatMoves ?? { actions: {}, movesets: {}, bindings: null, projectiles: {}, behaviours: {} };
  // an action with frame data: the actions bundle's (Village.Actions) or ours (registered at install)
  function actionOf(id) { if (!id) return null; const a = V.Actions?.get?.(id) ?? CM().actions?.[id] ?? null; return a && (a.combat || a.frames?.some((f) => f.box !== undefined)) ? a : null; }
  function boxAt(a, i) { const F = a?.frames ?? []; for (let k = Math.min(i, F.length - 1); k >= 0; k--) if (F[k] && F[k].box !== undefined) return F[k].box; return null; }
  const msOf = (a) => (a?.frames ?? []).reduce((s, f) => s + (f.d ?? 0), 0);
  function frameIndexAt(a, t) { let ms = Math.max(0, t * 1000); if (a.loop) ms %= Math.max(1, msOf(a)); let s = 0; for (let i = 0; i < a.frames.length; i++) { s += a.frames[i].d; if (ms < s) return i; } return a.frames.length - 1; }
  function registerActions() { const A = V.Actions; if (!A?.register) return 0; let n = 0; for (const [id, a] of Object.entries(CM().actions ?? {})) if (!A.has?.(id)) { A.register(a); n++; } return n; }

  // ============================================================================================== geometry
  // the body frame [fwd, right, up] of a facing, on the ground (forward squashed in y, as the world draws depth)
  function basis(dir) { const v = DV[dir] ?? DV.S; return { v, f: [v[0], v[1] * DEPTH], r: [-v[1], v[0] * DEPTH] }; }
  function bodyToWorld(o, B, at, s = 1) { return { x: o.x + (B.f[0] * at[0] + B.r[0] * (at[1] ?? 0)) * s, y: o.y + (B.f[1] * at[0] + B.r[1] * (at[1] ?? 0)) * s, z: (o.z ?? 0) + (at[2] ?? 0) * s }; }
  const metric = (dx, dy) => Math.hypot(dx, dy * MET);
  function segDist(px, py, ax, ay, bx, by) { const ux = bx - ax, uy = (by - ay) * MET, wx = px - ax, wy = (py - ay) * MET, L = ux * ux + uy * uy, t = L ? clamp((wx * ux + wy * uy) / L, 0, 1) : 0; return Math.hypot(wx - ux * t, wy - uy * t); }
  // a hitbox placed in the world for an actor (o: its position and facing; joints: its skeleton's hands and feet)
  function place(o, hb, joints = null) {
    const B = basis(o.dir), s = o.scale ?? 1, at = hb.at ?? [0, 0, 0];
    let base = { x: o.x, y: o.y, z: o.z ?? 0 };
    if (hb.attach && hb.attach !== "body" && joints) { const j = hb.attach === "tip" ? joints.tip : joints[hb.attach]; if (j) base = { x: j.x, y: j.y, z: j.z }; }
    const c = bodyToWorld(base, B, at, s), z0 = o.z ?? 0;
    const band = hb.band ? [z0 + hb.band[0] * s, z0 + hb.band[1] * s] : [c.z - 12 * s, c.z + 12 * s];
    const P = { ...hb, shape: hb.shape ?? "circle", c, B, band, s, r: (hb.r ?? 0) * s, outer: (hb.outer ?? 0) * s, inner: (hb.inner ?? 0) * s, size: hb.size ? [hb.size[0] * s, hb.size[1] * s] : null };
    if (P.shape === "capsule") { P.a = bodyToWorld(base, B, hb.from ?? [0, 0, 0], s); P.b = bodyToWorld(base, B, hb.to ?? [0, 0, 0], s); }
    return P;
  }
  // is (x, y) inside a placed shape, with pad (the target's own radius)?
  function inShape(P, x, y, pad = 0) {
    const dx = x - P.c.x, dy = y - P.c.y, d = metric(dx, dy);
    switch (P.shape) {
      case "circle": return d < P.r + pad;
      case "ring": return d < P.outer + pad && d >= Math.max(0, P.inner - pad);
      case "arc": {
        if (d >= P.r + pad) return false; if (d <= pad + 0.5) return true;
        const fx = P.B.f[0], fy = P.B.f[1] * MET, fl = Math.hypot(fx, fy) || 1, cos = (dx * fx + dy * MET * fy) / (d * fl);
        const half = (P.angle ?? 90) / 2 * Math.PI / 180 + Math.asin(Math.min(1, pad / d));
        return cos >= Math.cos(Math.min(Math.PI, half));
      }
      case "box": {
        const fx = P.B.f[0], fy = P.B.f[1] * MET, fl = Math.hypot(fx, fy) || 1, rx = P.B.r[0], ry = P.B.r[1] * MET, rl = Math.hypot(rx, ry) || 1;
        const lf = (dx * fx + dy * MET * fy) / fl, lr = (dx * rx + dy * MET * ry) / rl;
        return Math.abs(lf) <= P.size[0] / 2 + pad && Math.abs(lr) <= P.size[1] / 2 + pad;
      }
      case "capsule": return segDist(x, y, P.a.x, P.a.y, P.b.x, P.b.y) < P.r + pad;
      default: return false;
    }
  }
  const bandHit = (P, z0, z1) => P.band[0] <= z1 && z0 <= P.band[1];
  // a shape's outline on the ground (for the overlays): [[x, y], …] world points; a ring is two loops
  function shapePoly(P, n = 28) {
    const ell = (c, r, a0 = 0, a1 = Math.PI * 2, k = n) => Array.from({ length: k + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / k; return [c.x + Math.cos(a) * r, c.y + Math.sin(a) * r / MET]; });
    switch (P.shape) {
      case "circle": return [ell(P.c, P.r)];
      case "ring": return P.inner > 0 ? [ell(P.c, P.outer), ell(P.c, P.inner)] : [ell(P.c, P.outer)];
      case "arc": { const a = Math.atan2(P.B.f[1] * MET, P.B.f[0]), h = (P.angle ?? 90) / 2 * Math.PI / 180; return [[[P.c.x, P.c.y], ...ell(P.c, P.r, a - h, a + h, Math.max(6, Math.round(n * h / Math.PI))), [P.c.x, P.c.y]]]; }
      case "box": { const fl = Math.hypot(P.B.f[0], P.B.f[1] * MET) || 1, rl = Math.hypot(P.B.r[0], P.B.r[1] * MET) || 1, f = [P.B.f[0] / fl, P.B.f[1] / fl], r = [P.B.r[0] / rl, P.B.r[1] / rl], L = P.size[0] / 2, W = P.size[1] / 2;
        return [[[L, W], [L, -W], [-L, -W], [-L, W], [L, W]].map(([a, b]) => [P.c.x + f[0] * a + r[0] * b, P.c.y + f[1] * a + r[1] * b])]; }
      case "capsule": { const ax = P.a.x, ay = P.a.y, bx = P.b.x, by = P.b.y, ang = Math.atan2((by - ay) * MET, bx - ax), A = ell(P.a, P.r, ang + Math.PI / 2, ang + Math.PI * 1.5, 10), Bq = ell(P.b, P.r, ang - Math.PI / 2, ang + Math.PI / 2, 10); return [[...A, ...Bq, A[0]]]; }
      default: return [];
    }
  }

  // ============================================================================================== hurtboxes
  // from the rig's skeleton (rig units ≈ the 3D look's px: x right, y up, z forward), each frame; scaled by height
  const STAND_P = () => Pip()?.Rig?.pose?.({}) ?? null;
  function skeleton(key, p) {
    const R = Pip()?.Rig; if (!R?._skeleton || !p) return null;
    let sk = key == null ? null : C.skCache.get(key); if (sk) return sk;
    try { sk = R._skeleton(R.pose(p)); } catch { sk = null; }
    if (C.skCache.size > 600) C.skCache.clear();
    if (key != null) C.skCache.set(key, sk); return sk;
  }
  function poseOf(A) {
    const P = Pip();
    if (A.kind === "pip") { const pc = A.ref, an = P?.Anims?.get?.(pc.anim), f = an?.frames?.[Math.min(pc.fi ?? 0, (an?.frames?.length ?? 1) - 1)]; return f?.p ? { key: "p|" + pc.anim + "|" + pc.fi, p: f.p } : { key: "stand", p: STAND_P() }; }
    if (A.pose) return { key: A.poseKey ?? null, p: A.pose };   // (C41: the editor's frame, posed as it's drawn)
    const n = A.ref, act = n?.act && (A.look?.(n.act) ?? V.Actions?.get?.(n.act));   // (A.look: the editor's preview finds the action being edited)
    if (act?.frames?.length) { const i = frameIndexAt(act, n.actT ?? 0); return { key: "a|" + (A.lookKey ?? "") + n.act + "|" + i, p: act.frames[i].p }; }
    return { key: "stand", p: STAND_P() };
  }
  const PARTS = [["head", "head", "head", 8.6], ["torso", "pel", "neck", 6.2], ["armL", "shL", "elL", 2.6], ["armL", "elL", "wrL", 2.4], ["armR", "shR", "elR", 2.6], ["armR", "elR", "wrR", 2.4], ["legL", "hipL", "knL", 3.2], ["legL", "knL", "anL", 2.8], ["legR", "hipR", "knR", 3.2], ["legR", "knR", "anR", 2.8]];
  function hurtOf(A) {
    const o = posOf(A); if (!o) return { caps: [], joints: null };
    const B = basis(o.dir), s = o.scale ?? 1, mv = A.mv, ov = mv ? boxAt(mv.act, mv.i)?.hurt : null;
    const W = (q) => bodyToWorld(o, B, [q[2], q[0], q[1]], s);   // (rig x right, y up, z forward → body [fwd, right, up])
    if (Array.isArray(ov)) return { caps: ov.map((h) => { const a = bodyToWorld(o, B, h.from ?? h.at ?? [0, 0, 20], s), b = bodyToWorld(o, B, h.to ?? h.at ?? [0, 0, 20], s); return { part: h.part ?? "body", a, b, r: (h.r ?? 6) * s }; }), joints: null };
    const { key, p } = poseOf(A), sk = skeleton(key, p);
    if (!sk) { const a = { x: o.x, y: o.y, z: o.z }, b = { x: o.x, y: o.y, z: o.z + 40 * s }; return { caps: [{ part: "body", a, b, r: 8 * s }], joints: null }; }
    const L = sk.sides.L, R = sk.sides.R, J = { head: sk.head.c, pel: sk.T.o, neck: sk.neck, shL: L.sh, elL: L.el, wrL: L.wr, shR: R.sh, elR: R.el, wrR: R.wr, hipL: L.hip, knL: L.knee, anL: L.ankle, hipR: R.hip, knR: R.knee, anR: R.ankle };
    const Wj = {}; for (const [k, q] of Object.entries(J)) Wj[k] = W(q);
    const caps = PARTS.map(([part, a, b, r]) => ({ part, a: Wj[a], b: Wj[b], r: r * s }));
    const tipLen = (A.tipLen ?? (A.kind === "pip" && A.ref.weapon ? 12 : 4)) * s, tip = { x: Wj.wrR.x + B.f[0] * tipLen, y: Wj.wrR.y + B.f[1] * tipLen, z: Wj.wrR.z };
    return { caps, joints: { handR: Wj.wrR, handL: Wj.wrL, footR: Wj.anR, footL: Wj.anL, tip, head: Wj.head } };
  }
  // does a placed hitbox touch any of these capsules? (5 samples along each, its radius as the pad, its height band)
  function touches(P, caps) {
    for (const c of caps) {
      const z0 = Math.min(c.a.z, c.b.z) - c.r, z1 = Math.max(c.a.z, c.b.z) + c.r; if (!bandHit(P, z0, z1)) continue;
      for (let k = 0; k <= 4; k++) { const t = k / 4, x = c.a.x + (c.b.x - c.a.x) * t, y = c.a.y + (c.b.y - c.a.y) * t; if (inShape(P, x, y, c.r)) return c.part; }
    }
    return null;
  }

  // ============================================================================================== actors
  function posOf(A) {
    const r = A.ref; if (!r) return null;
    if (A.kind === "pip") return { x: r.x, y: r.y, z: (r.z ?? 0) + (r.ground ?? 0), dir: r.dir ?? "S", scale: 1 };
    return { x: r.x, y: r.y, z: r.z ?? 0, dir: r.dir ?? "S", scale: A.scale ?? 1 };
  }
  // an actor: { id, kind: pip | npc, ref (the controller or the cast member), hp, hpMax, core (the profile's), team,
  // hittable, proxy (the arena's own hit proxy takes Pip's swings), onHurt(dmg, info) (someone else keeps its HP) }
  function actor(id, o = {}) {
    let A = C.actors.get(id);
    if (!A) { A = { id, kind: o.kind ?? "npc", ref: null, hp: 100, hpMax: 100, core: null, team: id, hittable: true, proxy: false, mv: null, hitstun: 0, hitstop: 0, kb: null, ko: null, beh: null, busyT: 0, flash: 0, lastHit: null, label: o.label ?? id }; C.actors.set(id, A); }
    Object.assign(A, o);
    if (o.core) { A.hpMax = o.core.hp ?? A.hpMax; if (o.hp == null) A.hp = A.hpMax; }
    if (A.kind === "npc" && A.ref && A.scale == null) A.scale = clamp((A.ref.head ?? 44) / 44, 0.5, 2);
    return A;
  }
  function removeActor(id) { const A = C.actors.get(id); if (!A) return false; if (A.beh) stop(id); C.actors.delete(id); return true; }
  const hpOf = (A) => (A.kind === "pip" ? A.ref.hp : A.hp), hpMaxOf = (A) => (A.kind === "pip" ? A.ref.stats?.hpMax ?? 100 : A.hpMax);
  function pipActor() { const pc = C.game?.pc; if (!pc) return null; const A = C.actors.get("pip"); if (A && A.ref === pc) return A; return actor("pip", { kind: "pip", ref: pc, team: "pip", label: "Pip", hittable: true }); }
  const npcOf = (who) => { const vil = C.game?.vil; if (!vil) return null; if (typeof who === "object") return who; return vil.npcs?.[who] ?? Object.values(vil.npcs ?? {}).find((n) => n.id === who || n.name === who) ?? null; };

  // ============================================================================================== moves (the frame executor)
  // the move an actor is playing (a v2 action) and its frame: the one being drawn
  function currentMove(A) {
    if (A.kind === "pip") { const pc = A.ref, a = actionOf(pc.anim); return a ? { id: pc.anim, act: a, i: Math.min(pc.fi ?? 0, a.frames.length - 1), t: (pc.at ?? 0) / 1000 } : null; }
    const n = A.ref, a = n && actionOf(n.act); return a ? { id: n.act, act: a, i: frameIndexAt(a, n.actT ?? 0), t: n.actT ?? 0 } : null;
  }
  function stepMoves(A, dt) {
    const cur = currentMove(A), mv = A.mv;
    if (!cur) { A.mv = null; return; }
    const fresh = !mv || mv.id !== cur.id || cur.i < mv.i || (A.kind === "npc" && cur.t + 1e-6 < mv.t);
    if (fresh) A.mv = { id: cur.id, act: cur.act, i: -1, t: cur.t, groups: new Map(), hits: 0, onHit: false, start: C.frame, by: A.id };
    const M = A.mv;
    // entering frames (each once, in order, even when a slow frame skips some): root motion, effects, spawns
    M.passed = null;
    for (let i = M.i + 1; i <= cur.i; i++) {
      if (M.act.combat?.kind && i < cur.i) { const pb = boxAt(M.act, i); if (pb?.parry || pb?.iframes) M.passed = { parry: pb.parry || M.passed?.parry || false, iframes: Boolean(pb.iframes || M.passed?.iframes) }; }   // (C117: a designed defence's window isn't lost when a slow frame steps past it)
      const f = M.act.frames[i], b = f?.box;
      if (b && typeof b === "object") {
        if (b.move) moveBy(A, b.move[0], b.move[1]);
        for (const e of b.fx ?? []) effect(A, e);
        if (b.spawn) spawn(A, b.spawn);
      }
      if (A.kind !== "pip" && M.act.combat?.kind) for (const ev of f?.evs ?? (f?.ev ? [f.ev] : [])) if (typeof ev === "string" && ev.startsWith("sfx:")) sfx(ev.slice(4), posOf(A));   // (C117: a designed move's sounds on its frames, for the cast too; Pip's play through Actions.onPipFrame)
      const miss = M.act.combat?.sounds?.miss; if (miss && !M.missed && !M.hits && i === lastHitFrame(M.act) + 1) { M.missed = true; sfx(miss, posOf(A)); }   // (C117: the whiff, when the last active frame passes with no hit)
    }
    M.i = cur.i; M.t = cur.t;
    // the active hitboxes (the box in force on this frame), tested every tick; a group hits a target once
    const box = boxAt(M.act, M.i);
    if (box?.hit?.length && !(A.hitstop > 0) && !(A.kind === "pip" && Pip()?.Controller?.ATK?.[M.id] && A.counterHit?.act !== M.id)) for (const [k, hb] of box.hit.entries()) strikeWith(A, hb, M, hb.group ?? hb.id ?? "h" + k);   // (C41: Pip's attack-table moves land through the controller: query() uses their boxes)
  }
  function lastHitFrame(a) { if (a.__lastHit == null) { let L = -1; for (let i = 0; i < a.frames.length; i++) if (boxAt(a, i)?.hit?.length) L = i; Object.defineProperty(a, "__lastHit", { value: L, enumerable: false, configurable: true }); } return a.__lastHit; }
  function moveBy(A, fwd, right) {
    const o = posOf(A); if (!o) return; const B = basis(o.dir), r = A.ref, s = o.scale ?? 1;
    r.x += (B.f[0] * fwd + B.r[0] * right) * s; r.y += (B.f[1] * fwd + B.r[1] * right) * s;
    if (A.kind === "pip") C.game?.world?.collide?.(r);
    else keepIn(r);
  }
  function keepIn(n) { const B = C.game?.vil?.L?.bounds; if (!B || C.sim) return; n.x = clamp(n.x, B.x0 + 6, B.x1 - 6); n.y = clamp(n.y, B.y0 + 6, B.y1 - 4); }
  function effect(A, e) {
    const g = C.game, o = posOf(A); if (!g || !o) return;
    if (e.kind === "shake") g.renderer?.fx?.("shake", { k: e.k ?? 1 });
    else if (e.kind === "flash") A.flash = Math.max(A.flash, (e.ms ?? 90) / 1000);
    else if (e.kind === "slowmo") C.slowmo = { k: e.k ?? 0.5, t: (e.ms ?? 200) / 1000 };
    else if (DFX.has(e.kind)) burst(anchorOf(A, e.at), e, basis(o.dir).v, A);   // (the Attack & Movement Designer, C117: sparks, dust, a slash, a glow, a hit-stop, at a hand, the tip, the feet)
    else g.vil?.parts?.push({ type: "dust", x: o.x, y: o.y, z: 10, vx: 0, vy: 0, vz: 8, t: 0, life: 0.4, s: 1 });
  }
  // ---- (C117) the designer's effects: pinned to a frame (box.fx) or to the hit (hitbox.onHit.fx), at a point of the body.
  // Particles go to the game's own list (both styles draw them: Village.Effects' kinds, the dust); no Math.random (the
  // golden runs keep their random numbers): the spread comes from the particle's index.
  const DFX = new Set(["sparks", "dust", "slash", "glow", "hitstop", "embers", "smoke"]);
  function anchorOf(A, at) {
    const o = posOf(A); if (!o) return null;
    if (Array.isArray(at)) return bodyToWorld(o, basis(o.dir), at, o.scale ?? 1);
    if (at && at !== "body" && at !== "impact") { const J = A.joints ?? hurtOf(A).joints, j = J?.[at === "feet" ? "footR" : at]; if (j) return { x: j.x, y: j.y, z: j.z }; }
    return { x: o.x, y: o.y, z: (o.z ?? 0) + (at === "feet" ? 2 : 18) * (o.scale ?? 1) };
  }
  function burst(at, e, dir = [1, 0], A = null) {
    const g = C.game; if (!at || !g || C.sim) return;
    if (e.kind === "hitstop") { if (A) A.hitstop = Math.max(A.hitstop ?? 0, (e.ms ?? 80) / 1000); return; }
    const P = g.vil?.parts; if (!P) return;
    const n = Math.max(1, Math.min(16, Math.round(e.n ?? (e.kind === "glow" ? 1 : e.kind === "slash" ? 7 : 6)))), c = e.color ?? null, base = Math.atan2(dir[1], dir[0]);
    for (let k = 0; k < n; k++) {
      const u = n > 1 ? k / (n - 1) : 0.5, a = base + (u - 0.5) * (e.kind === "slash" ? 2.2 : 2 * Math.PI) + (e.kind === "slash" ? 0 : k * 0.37);
      if (e.kind === "dust") P.push({ type: "dust", x: at.x + Math.cos(a) * 3, y: at.y + Math.sin(a) * 2, z: Math.min(at.z, 4), vx: Math.cos(a) * 14, vy: Math.sin(a) * 6, vz: 6 + (k % 3) * 3, t: 0, life: 0.45, s: 1 });
      else if (e.kind === "slash") { const r = e.r ?? 12; P.push({ type: "fx", fx: "sparks", x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.6, z: at.z + (u - 0.5) * 8, vx: Math.cos(a) * 6, vy: Math.sin(a) * 4, vz: 0, grav: 0, t: 0, life: 0.18 + u * 0.08, s: k, c: c ?? "#ffffff", sz: 1, ph: k, sp: 3 }); }
      else if (e.kind === "glow") P.push({ type: "fx", fx: "glow", x: at.x, y: at.y, z: at.z, vx: 0, vy: 0, vz: 0, t: 0, life: (e.ms ?? 260) / 1000, s: k, c: c ?? "#ffcf7a", sz: e.size ?? 5, ph: 0, sp: 3 });
      else { const sp = (e.kind === "sparks" ? 34 : 10) * (e.k ?? 1); P.push({ type: "fx", fx: e.kind, x: at.x, y: at.y, z: at.z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: e.kind === "sparks" ? 20 + (k % 4) * 8 : 8 + (k % 3) * 3, grav: e.kind === "sparks" ? 90 : 0, t: 0, life: e.kind === "sparks" ? 0.35 + (k % 3) * 0.08 : 0.8, s: k, c: c ?? (e.kind === "sparks" ? "#ffd070" : e.kind === "embers" ? "#ff9a40" : "#d4cedb"), sz: 1, ph: k, sp: 3 }); }
    }
  }

  // ============================================================================================== hitting
  // the targets a placed hitbox can touch: the world's hittable things (the dummy, the trees: a point, 0–40 px) and the
  // other actors' hurtboxes
  function worldTargets(A) { const W = C.game?.world; if (!W?.all) return []; const skip = A.proxyId ?? null; return W.all().filter((o) => o.hittable && !o.friendly && !o.held && o.id !== skip); }
  function strikeWith(A, hb, M, group) {
    const o = posOf(A); if (!o) return;
    const hurt = A.joints ?? null, P = place(o, hb, hurt);
    const seen = M.groups.get(group) ?? M.groups.set(group, new Set()).get(group);
    let max = (hb.maxTargets ?? 1) - seen.size; if (max <= 0) return;
    rec(A, P, M.id);
    const list = [];
    for (const T of C.actors.values()) {
      if (T === A || !T.hittable || seen.has("a:" + T.id) || (T.team === A.team && !A.spar)) continue;
      const H = T.hurt ?? (T.hurt = hurtOf(T)); const part = touches(P, H.caps); if (!part) continue;
      list.push({ key: "a:" + T.id, T, part, d: metric(T.ref.x - P.c.x, T.ref.y - P.c.y) });
    }
    if (A.kind !== "pip" || hb.world !== false) for (const w of worldTargets(A)) { if (seen.has("w:" + w.id)) continue; if (!bandHit(P, 0, 40) || !inShape(P, w.x, w.y, 4)) continue; list.push({ key: "w:" + w.id, w, d: metric(w.x - P.c.x, w.y - P.c.y) }); }
    list.sort((a, b) => a.d - b.d);
    const hbc = boosted(A, hb, M.id);   // (C117: a riposte inside its counter: the bonus damage, the stun, the flourish)
    for (const q of list.slice(0, max)) {
      seen.add(q.key);
      const r = q.T ? resolve(A, hbc, q.T, { part: q.part, move: M.id }) : hitThing(A, hbc, q.w, M.id);
      if (r && r.v !== "dodged") { M.hits++; M.onHit = true; }
      if (q.T && r && hbc.status?.length && (r.v === "hit" || r.v === "armoured")) for (const s of hbc.status) addStatus(whoKey(q.T), s.id, s.s ?? 3, A);   // (C117: burn, chill… on a hit)
      if (hbc !== hb && r && r.v !== "dodged") counterLanded(A, r);
    }
  }
  // a hit on a thing in the world (the dummy, a tree): it rocks, flashes, the hit's word and sound
  function hitThing(A, hb, o, move) {
    const g = C.game, pos = posOf(A), v = [o.x - pos.x, o.y - pos.y], L = Math.hypot(v[0], v[1]) || 1, pow = hb.damage ?? 1;
    o.wv = (o.wv ?? 0) + (v[0] / L || 0.5) * Math.min(2.6, Math.max(0.6, pow) * 1.5); o.flash = 0.09; o.squish = 1;
    fxHit(A, hb, { x: o.x, y: o.y, z: 18 }, [v[0] / L, v[1] / L], pow);
    if (o.kind === "fruitTree" || o.kind === "bigTree") { try { g.onTreeHit?.(o, pow * 0.6); } catch { /* */ } }
    num(o.x, o.y, 30, Math.round(pow * 10), "thing");
    emit("combat.hit", { by: A.id, target: "w:" + o.id, move, v: "hit", dmg: Math.round(pow * 10), thing: o.kind });
    return { v: "hit" };
  }
  function fxHit(A, hb, at, dir, pow, word = null) {
    const g = C.game; if (!g || C.sim) return;
    const oh = hb.onHit ?? {}, w = word ?? oh.word ?? pick(oh.words?.length ? oh.words : ["Bop!", "Bonk!"]);
    try { g.renderer?.fx?.("hit", { x: at.x - dir[0] * 4, y: at.y, z: at.z ?? 18, pow, dir, word: w, fin: pow >= 1.8, combo: 0, shake: Math.min(2, (oh.shake ?? pow * 0.6)) }); } catch { /* */ }
    sfx(oh.sound ?? (pow >= 1.8 ? "hitH" : pow >= 1 ? "hitM" : "hitL"), at);
    for (const e of oh.fx ?? []) burst(at, e, dir, A);   // (C117: the hit's own effects, at the impact point)
  }
  function sfx(name, at) { const g = C.game; if (!g || !name || C.sim) return; try { if (ENGINE_SFX.has(name)) g.pipAudio?.sfx?.(name); else g.audio?.sfx?.(name, at); } catch { /* */ } }
  function say(A, kind, beh) {
    const lines = beh?.lines?.[kind]; if (!lines?.length || A.kind === "pip" || C.sim) return;
    const k = A.id + "|" + kind, t = C.game?.vil?.t ?? C.frame / 60; if (t - (C.lineT.get(A.id) ?? -99) < 3) return; C.lineT.set(A.id, t); void k;
    try { C.game?.vil?.say?.(A.ref.id, pick(lines), kind === "flee" ? "surprised" : "happy"); } catch { /* */ }
  }
  function num(x, y, z, dmg, kind) { if (C.sim) return; C.nums.push({ f: C.frame, x, y, z, dmg, kind }); if (C.nums.length > 40) C.nums.shift(); }
  function rec(A, P, name) { if (C.sim) return; C.swings.push({ f: C.frame, by: A.id, name, P }); if (C.swings.length > 60) C.swings.shift(); }

  // the states in force on an actor this frame
  function statesOf(A) {
    const mv = A.mv, b0 = mv ? boxAt(mv.act, mv.i) : null, pc = A.kind === "pip" ? A.ref : null, ps = mv?.passed, b = ps ? { ...(b0 ?? {}), ...(ps.parry && !b0?.parry ? { parry: ps.parry } : {}), ...(ps.iframes ? { iframes: true } : {}) } : b0;
    const blockShield = pc ? Boolean(C.game?.equip?.blocking) : false;
    return { iframes: Boolean(b?.iframes) || Boolean(A.ko) || (pc ? (pc.iframeT ?? 0) > 0 : false), parry: b?.parry && typeof b.parry === "object" ? b.parry : Boolean(b?.parry), armour: b?.armour ?? null, superArmour: Boolean(b?.superArmour), block: b?.block ? (b.block === true ? { arc: 120, mult: 0.3, cost: 6 } : b.block) : blockShield ? { arc: 120, mult: 0.3, cost: 0, shield: true } : null, hitstun: A.hitstun > 0, ko: Boolean(A.ko) };
  }
  const inFront = (D, from, arc) => { const o = posOf(D), v = DV[o.dir] ?? DV.S, dx = from.x - o.x, dy = (from.y - o.y) * MET, L = Math.hypot(dx, dy) || 1; return (dx * v[0] + dy * v[1] * MET) / (L * Math.hypot(v[0], v[1] * MET)) >= Math.cos((arc / 2) * Math.PI / 180); };
  // ---- (C117) a designed defence's filter: { kinds: ["melee", "projectile"], tags: [...] (any of the hit's tags or types),
  // dirs: "front" | "back" | "all", arc }; true (the old windows) guards everything from everywhere it always did
  function guards(spec, hb, info, def, ap) {
    if (spec === true || !spec || typeof spec !== "object") return true;
    if (spec.kinds?.length && !spec.kinds.includes(info.proj ? "projectile" : "melee")) return false;
    if (spec.tags?.length && ![...(hb.tags ?? []), ...(hb.types ?? [])].some((t) => spec.tags.includes(t))) return false;
    const d = spec.dirs ?? "all"; if (d === "all") return true;
    const front = inFront(def, ap, spec.arc ?? 120); return d === "front" ? front : !front;
  }
  // ---- (C117) counters: a parried, blocked or dodged hit opens the defender's counter window (its move's combat.counter:
  // { on: ["parry"], window: ms, input: "light", into: "<action>", bonus: ×, stun: ms, flourish: { hitstop, shake, slowmo,
  // word } }); the press inside it (steer: Pip; the editor's simulate: me.then) plays the riposte, whose hits are boosted
  const nowT = () => (C.sim ? C.simT ?? 0 : CLOCK);
  function openCounter(def, kind, att) {
    const cn = def.mv?.act?.combat?.counter; if (!cn?.into || !(cn.on ?? ["parry"]).includes(kind)) return null;
    def.counter = { ...cn, kind, at: nowT(), until: nowT() + (cn.window ?? 300) / 1000, from: att?.id ?? null };
    const p = posOf(def); if (p) burst({ x: p.x, y: p.y, z: p.z + 22 }, { kind: "glow", color: "#ffe9a0", ms: cn.window ?? 300 });
    emit("combat.counterOpen", { by: def.id, kind, into: cn.into, window: cn.window ?? 300 }); return def.counter;
  }
  function startCounter(A) {
    const cn = A.counter; if (!cn) return null; A.counter = null;
    A.counterHit = { act: cn.into, bonus: cn.bonus ?? 1.5, stun: cn.stun ?? null, flourish: cn.flourish ?? null, until: nowT() + 3 };
    emit("combat.counter", { by: A.id, into: cn.into, kind: cn.kind }); return A.counterHit;
  }
  function boosted(A, hb, move) {
    const B = A.counterHit; if (!B || B.act !== move || nowT() > B.until) return hb;
    const F = B.flourish ?? {}, oh = hb.onHit ?? {};
    return { ...hb, damage: Math.round((hb.damage ?? 1) * B.bonus * 100) / 100, ...(B.stun != null ? { hitstun: B.stun } : {}), ...(F.hitstop != null ? { hitstop: F.hitstop } : {}), onHit: { ...oh, word: F.word ?? "Riposte!", ...(F.shake != null ? { shake: F.shake } : {}), fx: [...(oh.fx ?? []), ...(F.spark === false ? [] : [{ kind: "sparks", n: 10, color: "#fff2a0" }])] } };
  }
  function counterLanded(A, r) {
    const F = A.counterHit?.flourish ?? {}; A.counterHit = null;
    if (F.slowmo && !C.sim) C.slowmo = { k: F.slowmo, t: (F.slowmoMs ?? 220) / 1000 };
    emit("combat.riposte", { by: A.id, v: r.v, dmg: r.dmg ?? 0 });
  }
  // Pip's press inside an open counter (game.js calls this each frame, before the special's own cancel windows)
  const PRESS = { light: "attack", heavy: "attack", special: "special", dodge: "dash", jump: "jump" };
  function steer(it) {
    const g = C.game, A = C.actors.get("pip"); if (!g || !A?.counter || !it) return false;
    if (nowT() > A.counter.until) { A.counter = null; return false; }
    const k = PRESS[A.counter.input ?? "light"] ?? "attack"; if (!it[k]) return false;
    const into = A.counter.into; if (!V.Actions?.has?.(into) && !Pip()?.Anims?.get?.(into)) { A.counter = null; return false; }
    it[k] = false; startCounter(A);
    try { if (g.special) g.endSpecial?.(); g.doSpecial?.(into, { force: true }); } catch (e) { console.warn("combat: riposte", e); }
    return true;
  }
  // ---- one hit: att's hitbox on def → { v: dodged | parried | blocked | hit | armoured, dmg }
  function resolve(att, hb, def, info = {}) {
    const g = C.game, S = statesOf(def), ap = posOf(att), dp = posOf(def); if (!ap || !dp) return null;
    const dir = (() => { const dx = dp.x - ap.x, dy = dp.y - ap.y, L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; })();
    const at = { x: dp.x, y: dp.y, z: dp.z + 24 * (dp.scale ?? 1) }, pow = hb.damage ?? 1;
    const base = { by: att.id, target: def.id, move: info.move ?? null, part: info.part ?? null };
    if (S.iframes) { emit("combat.dodged", { ...base, v: "dodged" }); if (def.kind === "pip" && (def.ref.iframeT ?? 0) > 0) { try { def.ref.damage?.(Math.max(0.01, pow * 10)); } catch { /* */ } } num(at.x, at.y, at.z, "miss", "miss"); openCounter(def, "dodge", att); return { v: "dodged" }; }   // (Pip: the controller's own i-frames answer, pip.dodged)   (C117: a dodge's counter)
    if (S.parry && guards(S.parry, hb, info, def, ap)) {   // (C117: a designed parry says what it turns aside: melee or shots, the tags, the directions)
      const stop = 0.12; att.hitstop = Math.max(att.hitstop, stop); def.hitstop = Math.max(def.hitstop, stop);
      if (def.kind === "pip") def.ref.hitstop = Math.max(def.ref.hitstop ?? 0, stop);
      react(att, "cb_rx_recoil", 0); if (def.mv) def.mv.onHit = true;
      fxHit(def, { onHit: { sound: "thockH", word: "Parry!", shake: 0.8 } }, at, dir, 1.2, "Parry!");
      if (att.beh) say(att, "parried", att.beh.doc);
      if (S.parry.reward === "stamina") def.stam = Math.min(100, (def.stam ?? 100) + (S.parry.gain ?? 10)); else if (S.parry.reward === "stagger") att.hitstun = Math.max(att.hitstun ?? 0, (S.parry.stagger ?? 500) / 1000);   // (C117: a perfect block's reward)
      openCounter(def, "parry", att);
      emit("combat.parried", { ...base, v: "parried" }); return { v: "parried" };
    }
    // the damage (§27.5 through the scales), then the states that soften it
    const Sc = V.Scales, core = coreOf(def, def.kind === "pip" ? { armour: C.game?.pc?.armor ?? 0 } : def.core ?? {});   // (C43: the classes' and traits' resistances and stats, the buffs, soaked: the same core with none)
    const strength = att.core?.strength ?? null;
    let dmg = Sc?.damage ? Sc.damage({ power: pow, types: hb.types ?? ["blunt"], mix: hb.mix, ...(strength != null ? { strength } : {}) }, { armor: core.armour ?? 0, resist: core.resist ?? {} }) : pow * 10;
    let v = "hit";
    if (S.block && (S.block.dirs || S.block.kinds || S.block.tags ? guards(S.block, hb, info, def, ap) : inFront(def, ap, S.block.arc ?? 120))) { v = "blocked"; openCounter(def, "block", att); if (!S.block.shield) { dmg *= S.block.mult ?? 0.3; def.stam = Math.max(0, (def.stam ?? 100) - (S.block.cost ?? 6)); } }   // (the shield's block: village-equip.js softens pc.damage itself)
    if (S.armour != null) { dmg *= S.armour; v = v === "hit" ? "armoured" : v; }
    dmg = r2(dmg);
    // knockback and hitstun (none through super-armour or armour)
    const flinch = !S.superArmour && S.armour == null && v === "hit";
    if (hb.knockback?.px && !S.superArmour) { const kdir = hb.knockback.dir === "forward" ? basis(ap.dir).v : dir, k = v === "blocked" ? 0.4 : 1; def.kb = { vx: kdir[0] * hb.knockback.px * k / 0.15, vy: kdir[1] * hb.knockback.px * k / 0.15 * DEPTH, t: 0.15 }; }
    const stop = (hb.hitstop ?? 50) / 1000; att.hitstop = Math.max(att.hitstop, stop); def.hitstop = Math.max(def.hitstop, stop);
    // the damage lands
    if (def.kind === "pip") {
      const pc = def.ref;
      if (damageOn() && dmg > 0) pc.damage?.(dmg);
      if (flinch && hb.hitstun !== 0) react(def, (hb.knockback?.px ?? 0) >= 16 || dmg >= 20 ? "cb_rx_hit_big" : "cb_rx_hit_small", hb.hitstun ?? 180);
      if (damageOn() && pc.hp <= 0) ko(def);
    } else {
      if (def.onHurt) { try { def.onHurt(dmg, { ...base, v, hb }); } catch (e) { console.warn("combat: onHurt", e); } }
      else { def.hp = Math.max(0, def.hp - dmg); }
      if (flinch && hb.hitstun !== 0 && dmg > 0) react(def, (hb.knockback?.px ?? 0) >= 16 || dmg >= 20 ? "cb_rx_hit_big" : "cb_rx_hit_small", hb.hitstun ?? 180);
      if (!def.onHurt && def.hp <= 0) ko(def);
      if (def.beh && dmg > 0) say(def, "hurt", def.beh.doc);
    }
    def.lastHit = { f: C.frame, by: att.id, v, dmg }; def.flash = 0.09;
    if (att.beh && v === "hit" && dmg > 0) say(att, "hit", att.beh.doc);
    fxHit(att, hb, at, dir, Math.max(0.3, pow), v === "blocked" ? "Blocked!" : null);
    num(at.x, at.y, at.z + 8, v === "blocked" ? "block" : dmg, v);
    emit(v === "blocked" ? "combat.blocked" : "combat.hit", { ...base, v, dmg });
    return { v, dmg };
  }
  // a hurt reaction (or the parried recoil): the act plays, the actor is busy for it (Pip: a short special)
  function react(A, act, hitstunMs) {
    const g = C.game, a = V.Actions?.get?.(act) ?? CM().actions?.[act]; if (!a) return;
    const dur = Math.max(msOf(a) / 1000, (hitstunMs ?? 0) / 1000);
    A.hitstun = dur;
    if (A.kind === "pip") { if (g && !g.busyMove?.() && !A.ko) { try { g.doSpecial?.(act, { force: true }); } catch { /* */ } } return; }
    const n = A.ref; if (!n) return; n.act = act; n.actT = 0; n.actDur = msOf(a) / 1000; n.k = 0; A.busyT = dur;
  }
  // ---- the cosy knock-out (O38, O70: never death): dazed with stars, then up with 30 % of their HP
  function ko(A) {
    if (A.ko) return; const g = C.game, a = V.Actions?.get?.("cb_ko_dazed"), dur = a ? msOf(a) / 1000 : 2.2;
    A.ko = { t: 0, dur }; A.hitstun = 0;
    if (A.kind === "pip") { const pc = A.ref; try { g?.doSpecial?.("cb_ko_dazed", { force: true, onDone: () => { pc.heal?.(Math.round((pc.stats?.hpMax ?? 100) * 0.3)); pc.say?.("Whoa… I'm okay!", "happy"); } }); } catch { /* */ } }
    else { const n = A.ref; if (n) { n.act = "cb_ko_dazed"; n.actT = 0; n.actDur = dur; } A.busyT = dur; say(A, "down", A.beh?.doc); }
    emit("combat.ko", { target: A.id });
  }
  function tickKo(A, dt) {
    if (!A.ko) return; A.ko.t += dt;
    const o = posOf(A); if (o && !C.sim && Math.random() < dt * 14) { const a = Math.random() * Math.PI * 2, top = A.kind === "pip" ? 30 : (A.ref.head ?? 44) - 8; C.game?.vil?.parts?.push({ type: "sparkle", x: o.x + Math.cos(a) * 9, y: o.y + Math.sin(a) * 3, z: top + Math.random() * 6, vx: -Math.sin(a) * 14, vy: Math.cos(a) * 5, vz: 4, t: 0, life: 0.8, c: Math.random() < 0.5 ? "#fff1a8" : "#ffd27a" }); }   // (the dizzy stars: both styles draw the world's sparkles)
    if (A.ko.t >= A.ko.dur) { A.ko = null; if (A.kind !== "pip") { A.hp = Math.max(1, Math.round(A.hpMax * 0.3)); A.ref.act = "stand"; say(A, "up", A.beh?.doc); } emit("combat.up", { target: A.id }); }
  }

  // ============================================================================================== the controller's swings
  // (Pip.Controller.hooks.query): the automatic hitbox of an ATK move without frame data: the same circle the
  // controller tests (reach in front, radius + 6, y × 1.3, nearest first, max targets), then the actors' hurtboxes
  function autoBox(a, info) { return { id: "auto", shape: "circle", at: [info.reach ?? a.reach ?? 0, 0, 0], r: (a.rad ?? 9) + 6, auto: true }; }
  function query(pc, info, legacy) {
    const m = mode(); if (m === "off" || pc !== C.game?.pc) return null;   // (another game on the same controller, Dayspring's own window: its own test)
    const a = info.a, A = pipActor(); if (!A) return null;
    const hb = autoBox(a, info), o = posOf(A), P = place({ x: pc.x, y: pc.y, z: o.z, dir: pc.dir }, hb);
    P.c = { x: info.cx, y: info.cy };   // (the controller's own centre, its reach × the stat and the weapon's reachBy already in)
    const tags = V.Damage?.tagsOf ? V.Damage.tagsOf(info.name, a) : { types: ["blunt"], band: [6, 26] }, z = tags.air ? pc.z ?? 0 : 0;
    P.band = [(tags.band?.[0] ?? 6) + z, (tags.band?.[1] ?? 26) + z];
    // (C41: a move from the attack table whose action has frame data: the hitboxes in force on this frame say WHERE it
    // lands, in place of the automatic circle; the controller still says WHEN (its active frame) and what a hit does.
    // No move has frame data before C41, so every existing swing takes the automatic path below, exactly as before)
    const fa = actionOf(info.name), fb = fa ? boxAt(fa, Math.min(pc.fi ?? 0, fa.frames.length - 1)) : null;
    const FP = fb?.hit?.length ? fb.hit.map((h) => place({ x: pc.x, y: pc.y, z: o.z, dir: pc.dir }, h, A.joints ?? hurtOf(A).joints)) : null;
    const near = (x, y) => (FP ? Math.min(...FP.map((S) => (inShape(S, x, y) ? metric(x - S.c.x, y - S.c.y) : Infinity))) : metric(x - P.c.x, y - P.c.y));
    if (FP) for (const S of FP) rec(A, S, info.name); else rec(A, P, info.name);
    // the world's targets, by the runtime: the same rule (a point inside the circle, Pip under 26 px up)
    const mine = C.game?.world ? C.game.world.all().filter((q) => q.hittable && !q.friendly && pc.z < 26).map((q) => ({ o: q, d: near(q.x, q.y) })).filter((h) => h.d < (FP ? Infinity : P.r)).sort((p, q) => p.d - q.d).slice(0, info.max) : [];
    if (m === "shadow") {
      const L = legacy(), same = L.length === mine.length && L.every((h, i) => h.o === mine[i].o);
      C.shadow.n++; if (same) C.shadow.same++; else { C.shadow.diff++; C.shadow.last = { f: C.frame, move: info.name, legacy: L.map((h) => h.o.id), runtime: mine.map((h) => h.o.id) }; C.shadow.log.push(C.shadow.last); if (C.shadow.log.length > 20) C.shadow.log.shift(); if (!C.warned) { C.warned = true; console.warn("combat: the shadow run differs", C.shadow.last); } }
      return { hits: L, extra: 0 };
    }
    // on: the actors' hurtboxes too (a sparring partner, a guard), after the world's targets, within the same max
    let extra = 0, room = info.max - mine.length;
    if (room > 0) {
      const list = [];
      for (const T of C.actors.values()) { if (T === A || !T.hittable || T.proxy || T.team === "pip") continue; const H = hurtOf(T); const part = FP ? FP.map((S) => touches(S, H.caps)).find(Boolean) ?? null : touches(P, H.caps); if (part) list.push({ T, part, d: metric(T.ref.x - (FP?.[0] ?? P).c.x, T.ref.y - (FP?.[0] ?? P).c.y) }); }
      list.sort((p, q) => p.d - q.d);
      // (the hit's numbers made only when an actor was touched: nothing random is drawn otherwise, so "on" plays as "off")
      const pow = list.length ? info.power?.() ?? a.pow ?? 1 : 0, hb2 = list.length ? { ...hb, damage: pow * (pc.stats?.attackPower ?? 1), types: tags.types ?? ["blunt"], tags: tags.tags ?? [], knockback: a.knock ? { px: 6 * a.knock, dir: "away" } : { px: 3, dir: "away" }, hitstun: 160, hitstop: Math.round(Math.min(150, 30 + pow * 17)), onHit: { words: a.words, sound: a.sfx } } : null;
      for (const q of list.slice(0, room)) { const r = resolve(A, hb2, q.T, { part: q.part, move: info.name }); if (r && r.v !== "dodged") { extra++; pc.chainHits = (pc.chainHits ?? 0) + 1; } }
    }
    return { hits: mine, extra };
  }
  // ---- the bow's shots (bow.js, each sub-step): the first target this shot touches (the bow's own radii, y × 1.4)
  function shot(a, targets, legacy) {
    const m = mode(); if (m === "off") return legacy();
    const rOf = (o) => (o.kind === "dummy" ? 6 : 5);
    const mine = (() => { for (const o of targets()) if (Math.hypot(a.x - o.x, (a.y - o.y) * 1.4) < rOf(o)) return o; return null; })();
    if (m === "shadow") { const L = legacy(); C.shadow.n++; if (L === mine) C.shadow.same++; else { C.shadow.diff++; C.shadow.last = { f: C.frame, shot: true, legacy: L?.id ?? null, runtime: mine?.id ?? null }; C.shadow.log.push(C.shadow.last); } return L; }
    return mine;
  }
  // a projectile someone else flies (the bow's arrows): drawn by the overlays, counted in the budget
  function track(a, kind = "pj_arrow", by = "pip") { C.tracked.push({ a, kind, by }); if (C.tracked.length > BUDGET.projectiles) C.tracked.shift(); return a; }

  // ============================================================================================== projectiles (our own)
  function spawn(A, sp) {
    const doc = CM().projectiles?.[sp.proj] ?? { speed: 140, range: 90, gravity: 0, radius: 4, band: [4, 30], damage: 0.5, types: ["blunt"], look: "stone" };
    const o = posOf(A); if (!o) return; const J = A.joints ?? hurtOf(A).joints, B = basis(o.dir);
    const from = Array.isArray(sp.from) ? bodyToWorld(o, B, sp.from, o.scale) : (J?.[sp.from] ?? { x: o.x + B.f[0] * 8, y: o.y + B.f[1] * 8, z: o.z + 22 });
    const n = sp.count ?? 1;
    for (let k = 0; k < n; k++) {
      const ang = Math.atan2(B.v[1], B.v[0]) + ((sp.dir ?? 0) + (n > 1 ? ((k / (n - 1)) - 0.5) * (sp.spread ?? 20) : 0)) * Math.PI / 180;
      const speed0 = sp.speed ?? doc.speed, up = doc.arc != null ? doc.arc * Math.PI / 180 : null, speed = up != null ? speed0 * Math.cos(up) : speed0;   // (C117: a launch angle, the arc)
      C.projs.push({ id: "pj" + C.frame + "_" + k, doc, by: A.id, team: A.team, x: from.x, y: from.y, z: from.z, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed * DEPTH, vz: up != null ? speed0 * Math.sin(up) : doc.gravity ? 60 : 0, bounces: doc.bounce ?? 0, range: sp.range ?? doc.range, went: 0, pierce: sp.pierce ?? doc.pierce ?? 0, hit: new Set(), t: 0, ab: sp.ab ?? null, hb: sp.hb ?? null });   // (C43: an ability's bolt carries its effects)
    }
    while (C.projs.length > BUDGET.projectiles) C.projs.shift();
    sfx(doc.launch ?? "whiff", from);   // (C117: the projectile's own launch sound)
  }
  // ---- (C117) the designer's projectile features: life (s), homing (° a second toward the nearest foe ahead, within
  // homingRange px), its look in the game (body: a glow with a bright core) and its trail (a particle every trail.every ms):
  // the renderers draw the game's particles in both styles; never Math.random
  function projExtras(p, dt) {
    const D = p.doc; p.t = (p.t ?? 0) + dt;
    if (D.life && p.t >= D.life) { if (D.aoe && !p.landed) projLanded(p, C.actors.get(p.by) ?? { id: p.by, team: p.team, ref: { x: p.x, y: p.y }, kind: "npc", hitstop: 0 }, null, null); p.done = true; return; }
    if (D.homing) {
      let best = null, bd = D.homingRange ?? 160;
      for (const T of C.actors.values()) { if (T.id === p.by || !T.hittable || T.team === p.team || p.hit.has(T.id)) continue; const o = posOf(T); if (!o) continue; const dx = o.x - p.x, dy = (o.y - p.y) / DEPTH, d = Math.hypot(dx, dy); if (d < bd && dx * p.vx + dy * (p.vy / DEPTH) > 0) { bd = d; best = { dx, dy }; } }
      if (best) { const a0 = Math.atan2(p.vy / DEPTH, p.vx), want = Math.atan2(best.dy, best.dx), sp = Math.hypot(p.vx, p.vy / DEPTH); let da = want - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const turn = Math.max(-1, Math.min(1, da / (D.homing * Math.PI / 180 * dt || 1))) * D.homing * Math.PI / 180 * dt, a1 = a0 + turn; p.vx = Math.cos(a1) * sp; p.vy = Math.sin(a1) * sp * DEPTH; }
    }
    const P = C.game?.vil?.parts; if (!P || C.sim) return;
    const B = D.body; if (B) { P.push({ type: "fx", fx: "glow", x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, t: 0, life: 0.034, s: 0, c: B.glow ?? B.color ?? "#ffb347", sz: B.size ?? 3, ph: 0, sp: 3 }); P.push({ type: "fx", fx: "sparks", x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, grav: 0, t: 0, life: 0.034, s: 0, c: B.color ?? "#fff2c0", sz: B.core ?? 2, ph: 0, sp: 3 }); }
    const Tr = D.trail; if (Tr?.kind) { p.trailT = (p.trailT ?? 0) + dt * 1000; if (p.trailT >= (Tr.every ?? 40)) { p.trailT = 0; p.trailN = (p.trailN ?? 0) + 1; const j = ((p.trailN * 37) % 7 - 3) / 3; if (Tr.kind === "dust") P.push({ type: "dust", x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 3, t: 0, life: Tr.life ?? 0.4, s: 1 }); else P.push({ type: "fx", fx: Tr.kind, x: p.x, y: p.y + j, z: p.z + j, vx: -p.vx * 0.05, vy: -p.vy * 0.05, vz: Tr.kind === "smoke" || Tr.kind === "embers" ? 6 : 0, grav: 0, t: 0, life: Tr.life ?? 0.35, s: p.trailN, c: Tr.color ?? "#ff9a40", sz: Tr.size ?? 1, ph: p.trailN, sp: 3 }); } }
  }
  // a designed projectile landing on T (or on the ground: T null): its statuses, its area burst, its impact effect and sound
  function projLanded(p, att, T, hb) {
    const D = p.doc; p.landed = true;
    if (T) for (const s of D.status ?? []) addStatus(whoKey(T), s.id, s.s ?? 3, att);
    const at = T ? posOf(T) ?? p : p;
    if (D.aoe?.r) { const hb2 = { ...(hb ?? { types: D.types, tags: D.tags, knockback: { px: 4, dir: "away" }, hitstun: 120, hitstop: 30 }), damage: D.aoe.damage ?? (D.damage ?? 0.5) * 0.5, onHit: { words: ["Fwoom!"], sound: D.sound ?? null } };
      for (const U of C.actors.values()) { if (U === T || U.id === p.by || !U.hittable || U.team === p.team) continue; const o = posOf(U); if (o && metric(o.x - at.x, o.y - at.y) <= D.aoe.r) { const r = resolve(att, hb2, U, { move: D.id, proj: true }); if (r && r.v !== "dodged" && r.v !== "parried") for (const s of D.status ?? []) addStatus(whoKey(U), s.id, s.s ?? 3, att); } } }
    if (D.impact) burst({ x: at.x, y: at.y, z: T ? (at.z ?? 0) + 18 : Math.max(2, p.z) }, typeof D.impact === "string" ? { kind: D.impact } : D.impact, [p.vx, p.vy], null);
    if (!T && D.sound) sfx(D.sound, at);
  }
  function tickProjs(dt) {
    for (const p of C.projs) {
      if (p.done) continue;
      if (p.doc.life || p.doc.homing || p.doc.trail || p.doc.body) projExtras(p, dt);   // (C117: lifetime, homing, its look and trail)
      if (p.done) continue;
      const step = Math.hypot(p.vx, p.vy) * dt, n = Math.max(1, Math.ceil(step / 4));
      for (let i = 0; i < n && !p.done; i++) {
        p.x += p.vx * dt / n; p.y += p.vy * dt / n; p.went += step / n;
        if (p.doc.gravity) { p.vz -= p.doc.gravity * dt / n; p.z += p.vz * dt / n; }
        const P = { shape: "circle", c: { x: p.x, y: p.y }, r: p.doc.radius ?? 4, band: [p.z - 3, p.z + 3], B: basis("S") };
        const hb = p.hb ?? { damage: p.doc.damage ?? 0.5, types: p.doc.types, tags: p.doc.tags, knockback: { px: 4, dir: "away" }, hitstun: 120, hitstop: 30, onHit: { words: p.doc.words?.length ? p.doc.words : ["Tik!"], sound: p.doc.sound ?? "tick" } };
        const att = C.actors.get(p.by) ?? { id: p.by, team: p.team, ref: { x: p.x - p.vx * 0.05, y: p.y - p.vy * 0.05 }, kind: "npc", hitstop: 0 };
        for (const T of C.actors.values()) { if (T.id === p.by || !T.hittable || p.hit.has(T.id) || T.team === p.team) continue; const part = touches(P, (T.hurt ?? hurtOf(T)).caps); if (part) { p.hit.add(T.id); const rr = resolve(att, hb, T, { part, move: p.doc.id, proj: true }); if (p.ab && rr && rr.v !== "dodged" && rr.v !== "parried") applyEffects(att, p.ab, T, { damageOnly: true }); if (rr && rr.v !== "dodged" && rr.v !== "parried" && (p.doc.status || p.doc.aoe || p.doc.impact)) projLanded(p, att, T, hb); if (p.pierce-- <= 0) { p.done = true; break; } } }
        // (C43: an ability's bolt indoors reaches the breakables and the mechanisms as a fire arrow does: a bolt lights a cold crystal)
        if (!p.done && p.ab && C.game?.pc?.inside && V.Damage?.arrow && !C.sim) { const q = p.asArrow ??= { look: "stone", fire: (p.doc.types ?? []).includes("fire"), power: p.hb?.damage ?? p.doc.damage ?? 1, flying: true, range: p.range }; Object.assign(q, { x: p.x, y: p.y, z: Math.min(p.z, 19), vx: p.vx, vy: p.vy, went: p.went }); /* (at the bow's own height: a low crystal is hit as an arrow hits it) */ let r = null; try { r = V.Damage.arrow(q, C.game); } catch (e) { console.warn("combat: bolt indoors", e); } if (r === "hit" || q.done) { p.done = true; emit("combat.boltHit", { by: p.by, ability: p.ab.id, x: Math.round(p.x), y: Math.round(p.y) }); puff({ x: p.x, y: p.y, z: p.z - 14 }, p.ab.vfx?.impact, 6); break; } }
        if (!p.done) for (const w of worldTargets(att)) { if (p.hit.has("w:" + w.id) || !inShape(P, w.x, w.y, 4) || p.z > 40) continue; p.hit.add("w:" + w.id); hitThing(att, hb, w, p.doc.id); if (p.pierce-- <= 0) { p.done = true; break; } }
        if (p.z < 0 && p.bounces > 0 && p.doc.gravity) { p.bounces--; p.z = 0; p.vz = Math.abs(p.vz) * 0.55; p.vx *= 0.8; p.vy *= 0.8; sfx(p.doc.bounceSound ?? null, p); continue; }   // (C117: a bounce)
        if (p.went >= p.range || p.z < 0) { if (p.doc.aoe && !p.landed) projLanded(p, C.actors.get(p.by) ?? { id: p.by, team: p.team, ref: { x: p.x, y: p.y }, kind: "npc", hitstop: 0 }, null, null); p.done = true; C.game?.vil?.parts?.push({ type: "dust", x: p.x, y: p.y, z: 0, vx: 0, vy: 0, vz: 6, t: 0, life: 0.4, s: 1 }); }
      }
    }
    for (let i = C.projs.length - 1; i >= 0; i--) if (C.projs[i].done) C.projs.splice(i, 1);
    for (let i = C.tracked.length - 1; i >= 0; i--) if (C.tracked[i].a.done || !C.tracked[i].a.flying) C.tracked.splice(i, 1);
  }

  // ============================================================================================== the cast: playing, behaviours
  function hold(n) { if (n.__arenaHold?.on) return null; const H = n.__combatHold?.on ? n.__combatHold : { on: true }; if (!n.__combatHold?.on) { n.__combatHold = H; n.interrupt = (function* () { while (H.on) yield; })(); } n.inside = false; n.visible = true; n.seated = false; return H; }
  function want(n, act, loop) { if (n.act === act && loop) return; const a = V.Actions?.get?.(act); n.act = act; n.actT = 0; n.k = 0; n.actDur = loop ? 0 : a ? msOf(a) / 1000 : 1; }
  // play an action on anyone: Pip (a special, so both styles draw it and the controller waits), or a cast member
  function play(who, id) {
    const a = actionOf(id) ?? V.Actions?.get?.(id); if (!a) return { ok: false, msg: `no action "${id}"` };
    if (who === "pip" || who === C.game?.pc) { const pc = C.game?.pc; if (!pc) return { ok: false, msg: "no Pip" }; const cost = a.combat?.cost?.stamina ?? 0; if (cost && (pc.exhausted || pc.stam <= 0)) return { ok: false, msg: "too tired" }; const t = C.game.doSpecial?.(id, { force: true }); if (!t) return { ok: false, msg: "Pip is busy" }; if (cost) { pc.stam = Math.max(0, pc.stam - cost); pc.spentT = 0; } pipActor(); return { ok: true, s: t }; }
    const n = npcOf(who); if (!n) return { ok: false, msg: `no one called "${who}"` };
    const A = actor(n.id, { kind: "npc", ref: n, label: n.name ?? n.id }); if (!n.__arenaHold?.on) hold(n);
    want(n, id, false); A.busyT = msOf(a) / 1000; return { ok: true, s: A.busyT };
  }
  // the arena's (and a behaviour's) swing: a cast member plays a v2 attack; its frames do the rest
  function swing(n, id = "cb_spar_jab", o = {}) {
    const a = actionOf(id); if (!a || !n) return null;
    const A = actor(o.id ?? n.id, { kind: "npc", ref: n, label: o.label ?? n.name ?? n.id, ...(o.team ? { team: o.team } : {}), ...(o.proxyId ? { proxyId: o.proxyId } : {}) });
    want(n, id, false); A.busyT = msOf(a) / 1000; emit("combat.swing", { by: A.id, move: id });
    return A;
  }
  // ---- the light behaviours (§27.10): spar, guard, flee. o = { target: "pip" | an actor id | a world object id ("dummy1"), home }
  function behave(who, id, o = {}) {
    const doc = CM().behaviours?.[id]; if (!doc) return { ok: false, msg: `no behaviour "${id}" (spar, guard, flee)` };
    const n = npcOf(who); if (!n) return { ok: false, msg: `no one called "${who}"` };
    if (!n.__arenaHold?.on) hold(n);
    const g = C.game, s = g?.vil?.L?.s ?? 1;
    if (o.at) { n.x = o.at.x; n.y = o.at.y; }
    const A = actor(n.id, { kind: "npc", ref: n, label: n.name ?? n.id, core: o.core ?? (n.id === "grandpip" ? { hp: 90, armour: 1, resist: {} } : { hp: 100, armour: 0, resist: {} }), hittable: true, spar: doc.mode === "spar" });
    A.hp = A.hpMax; A.ko = null;
    A.beh = { id, doc, st: "idle", t: 0, cd: new Map(), target: o.target ?? (doc.mode === "spar" ? "dummy1" : "pip"), home: o.home ?? { x: n.x, y: n.y }, s, calmT: 0 };
    return { ok: true, actor: A.id, target: A.beh.target };
  }
  function stop(who) {
    const n = typeof who === "object" ? who : npcOf(who), A = n ? C.actors.get(n.id) : C.actors.get(who); if (!A) return false;
    A.beh = null; const r = A.ref; if (r?.__combatHold) { r.__combatHold.on = false; r.__combatHold = null; r.act = "stand"; }
    if (A.kind === "npc") C.actors.delete(A.id);
    return true;
  }
  function targetPos(B) {
    const t = B.target, g = C.game; if (!t) return null;
    if (t === "pip") { const pc = g?.pc; return pc ? { x: pc.x, y: pc.y, actor: C.actors.get("pip") } : null; }
    const A = C.actors.get(t); if (A?.ref) return { x: A.ref.x, y: A.ref.y, actor: A };
    const w = g?.world?.get?.(t); return w ? { x: w.x, y: w.y, thing: w } : null;
  }
  function tickBehaviour(A, dt) {
    const B = A.beh, n = A.ref, doc = B.doc, s = B.s; if (!n) return;
    B.t += dt; for (const [k, v] of B.cd) B.cd.set(k, v - dt);
    if (A.ko || A.busyT > 0 || A.hitstun > 0) return;
    const T = targetPos(B); if (!T) { want(n, "stand", true); return; }
    const dx = T.x - n.x, dy = T.y - n.y, d = metric(dx, dy), walk = (who, run) => { const sp = (run ? 44 : 22) * s * (doc.speed ?? 1) * (n.id === "grandpip" ? 0.7 : 1), L = Math.hypot(who.x, who.y) || 1; n.x += who.x / L * sp * dt; n.y += who.y / L * sp * dt * 0.8; n.dir = dirOf(who.x, who.y); keepIn(n); want(n, run ? "run" : "walk", true); };
    const face = () => { n.dir = dirOf(dx, dy); };
    const chooseMove = () => { const L = (doc.moves ?? []).filter((m) => d >= m.range[0] * s && d <= m.range[1] * s + 2 && (B.cd.get(m.act) ?? 0) <= 0); if (!L.length) return null; let r = Math.random() * L.reduce((q, m) => q + (m.weight ?? 1), 0); for (const m of L) { r -= m.weight ?? 1; if (r <= 0) return m; } return L[0]; };
    const attack = (m) => { face(); swing(n, m.act, { id: A.id }); B.cd.set(m.act, m.cooldown ?? 1); B.st = "recover"; B.t = 0; };
    if (doc.mode === "spar") {
      if (A.hp / A.hpMax < (doc.retreatAt ?? 0) && B.st !== "retreat") { B.st = "retreat"; B.t = 0; say(A, "retreat", doc); }
      if (B.st === "retreat") { if (B.t < 2.2 && d < (doc.keep ?? 15) * 3 * s) walk({ x: -dx, y: -dy }, false); else { want(n, "stand", true); face(); if (B.t > 3.5) { A.hp = Math.min(A.hpMax, A.hp + A.hpMax * 0.25); B.st = "approach"; } } return; }
      if (B.st === "idle") { if (d < (doc.notice ?? 120) * s) { B.st = "approach"; if (T.actor) say(A, "notice", doc); } else want(n, "stand", true); return; }
      if (B.st === "recover") { want(n, "stand", true); face(); if (B.t >= (doc.recover ?? 0.6)) B.st = "approach"; return; }
      const keep = (doc.keep ?? 15) * s;
      if (d > keep + 2) { walk({ x: dx, y: dy }, d > keep * 4); return; }
      face(); const m = chooseMove(); if (m) attack(m); else want(n, "stand", true);
    } else if (doc.mode === "guard") {
      const home = B.home, hd = metric(T.x - home.x, T.y - home.y), back = metric(home.x - n.x, home.y - n.y);
      if (hd < (doc.notice ?? 60) * s) {
        face(); if (B.st !== "warn") { B.st = "warn"; say(A, "warn", doc); }
        const m = chooseMove(); if (m && T.actor) attack(m); else if (back > (doc.leash ?? 40) * s * 0.5) walk({ x: home.x - n.x, y: home.y - n.y }, false); else want(n, "stand", true);
      } else if (back > 2) { if (B.st === "warn") { B.st = "idle"; say(A, "calm", doc); } walk({ x: home.x - n.x, y: home.y - n.y }, false); }
      else { want(n, "stand", true); if (B.st === "recover" && B.t > (doc.recover ?? 1)) B.st = "idle"; }
    } else if (doc.mode === "flee") {
      const safe = (doc.keep ?? 90) * s;
      if (d < (doc.notice ?? 70) * s || (B.st === "flee" && d < safe)) { if (B.st !== "flee") { B.st = "flee"; say(A, "flee", doc); } B.calmT = 0; walk({ x: -dx, y: -dy }, true); }
      else if (B.st === "flee") { B.calmT += dt; want(n, "stand", true); if (B.calmT >= (doc.calm ?? 4)) { B.st = "calm"; say(A, "calm", doc); } }
      else { const back = metric(B.home.x - n.x, B.home.y - n.y); if (back > 3) walk({ x: B.home.x - n.x, y: B.home.y - n.y }, false); else { want(n, "stand", true); B.st = "idle"; } }
    }
  }

  // ============================================================================================== the tick
  function tick(dt) {
    if (!C.game) return;
    const t0 = now(); C.frame++;
    try {
      const pa = pipActor();
      if (C.slowmo) { C.slowmo.t -= dt; if (C.slowmo.t <= 0) C.slowmo = null; }
      let n = 0;
      for (const A of C.actors.values()) {
        if (A.kind === "npc" && (!A.ref || (C.game.vil?.npcs && !Object.values(C.game.vil.npcs).includes(A.ref) && !A.keep))) { C.actors.delete(A.id); continue; }
        n++;
        // hit-stop freezes the act's clock (the cast) or the special's (Pip)
        if (A.hitstop > 0) { A.hitstop -= dt; if (A.kind === "npc" && A.ref) A.ref.actT = Math.max(0, (A.ref.actT ?? 0) - dt); else if (A.kind === "pip" && C.game.special) A.ref.at = Math.max(0, (A.ref.at ?? 0) - dt * 1000); }
        if (A.hitstun > 0) A.hitstun -= dt; if (A.busyT > 0) A.busyT -= dt; if (A.flash > 0) A.flash -= dt;
        if (A.kb) { const k = Math.min(dt, A.kb.t); A.ref.x += A.kb.vx * k; A.ref.y += A.kb.vy * k; A.kb.t -= dt; if (A.kind === "pip") C.game.world?.collide?.(A.ref); else keepIn(A.ref); if (A.kb.t <= 0) A.kb = null; }
        tickKo(A, dt);
        const H = hurtOf(A); A.hurt = H; A.joints = H.joints;
      }
      for (const A of C.actors.values()) { stepMoves(A, dt); if (A.beh) tickBehaviour(A, dt); }
      tickAbilities(dt);   // (C43: casts, buffs, statuses)
      tickProjs(dt);
      // the overlay's timeline: Pip's current move (kept a moment after it ends, to read)
      if (pa) { const tl = timelineOf(pa); if (tl) C.lastTL = { ...tl, f: C.frame }; else if (C.lastTL && C.frame - C.lastTL.f > 40) C.lastTL = null; else if (C.lastTL) C.lastTL.done = true; }
      while (C.swings.length && C.frame - C.swings[0].f > SWING_FRAMES + 2) C.swings.shift();
      C.budget.actors = n; C.budget.projs = C.projs.length + C.tracked.length;
    } catch (e) { if (!C.tickWarned) { C.tickWarned = true; console.warn("combat:", e); } }
    const ms = now() - t0; C.budget.n++; C.budget.ms = C.budget.ms * 0.95 + ms * 0.05; C.budget.max = Math.max(C.budget.max * 0.999, ms);
  }
  // the special's cancel windows (game.js tickSpecial asks first): inside a window, the press ends the move and the
  // controller takes it this same frame (light → an attack, dodge → the special key, jump)
  function cancel(it) {
    const g = C.game, s = g?.special, a = s && actionOf(s.anim); if (!a?.combat?.cancels?.length) return false;
    const A = C.actors.get("pip"), fi = g.pc.fi ?? 0;
    for (const w of a.combat.cancels) {
      if (fi < w.from || fi > w.to) continue; if (w.when === "onHit" && !(A?.mv?.onHit)) continue;
      const want = (w.into ?? []).some((k) => (k === "light" && it.attack) || (k === "dodge" && it.dash) || (k === "jump" && it.jump));
      if (want) { g.endSpecial(); emit("combat.cancel", { move: s.anim, at: fi }); return true; }
    }
    return false;
  }

  // ============================================================================================== frame data for the timeline
  // any of Pip's moves: a v2 action's own frames; an ATK move's animation (startup, the "active" frame, recovery; its
  // combo window into the next hit); the special moves from their timings (STATS.special: i-frames, the hit's moment)
  // a v2 action's frames for the timeline (any action object: the frame-data editor hands in the one it's editing, C41)
  function framesOf(a, name = a?.id) {
    const cn = a.combat?.cancels ?? [];
    const live = (b) => Boolean(b?.hit?.length || b?.parry || b?.block || b?.spawn), first = a.frames.findIndex((q, k) => live(boxAt(a, k)));
    return { name, kind: "v2", frames: a.frames.map((f, i) => { const b = boxAt(a, i) ?? {}; return { d: f.d, kind: live(b) ? "active" : first >= 0 && i < first ? "startup" : first < 0 ? "active" : "recovery", iframes: Boolean(b.iframes), parry: Boolean(b.parry), armour: b.armour != null || Boolean(b.superArmour), block: Boolean(b.block), cancel: cn.some((w) => i >= w.from && i <= w.to) }; }) };
  }
  function frameData(name) {
    const a = actionOf(name);
    if (a) return framesOf(a, name);
    const P = Pip(), An = P?.Anims?.get?.(name), S = P?.Controller?.STATS?.special, ATK = P?.Controller?.ATK ?? {};
    const seg = (parts) => ({ name, kind: "special", frames: parts.map(([d, kind, o = {}]) => ({ d: Math.round(d), kind, iframes: Boolean(o.i), parry: false, armour: false, block: false, cancel: Boolean(o.c) })) });
    if (S && name === "dashRam") { const D = S.dash; return seg([[D.hitAt * 1000, "startup", { i: true }], [D.iframes[1] * 1000 - D.hitAt * 1000, "active", { i: true }], [(D.t - D.iframes[1]) * 1000, "recovery"]]); }
    if (S && name === "roll") { const D = S.roll; return seg([[D.iframes[0] * 1000, "startup"], [(D.iframes[1] - D.iframes[0]) * 1000, "recovery", { i: true }], [(D.t - D.iframes[1]) * 1000, "recovery"]]); }
    if (S && name === "spin") { const D = S.spin; return seg([[D.hitAt * 1000, "startup"], [34, "active"], [(D.t - D.hitAt) * 1000 - 34, "recovery"]]); }
    if (S && name === "bash") { const D = S.bash; return seg([[D.hitAt * 1000, "startup"], [34, "active"], [(D.t - D.hitAt) * 1000 - 34, "recovery"]]); }
    if (S && name === "slide") { const D = S.slide; return seg([[D.t * 1000, "active"], [D.up * 1000, "recovery"]]); }
    if (name === "pound") return seg([[140, "startup"], [120, "startup"], [34, "active"], [360, "recovery"]]);
    if (!An?.frames?.length) return null;
    const ai = An.frames.findIndex((f) => f.ev === "active"), n = An.frames.length, fin = Boolean(ATK[name]?.fin);
    return { name, kind: "atk", frames: An.frames.map((f, i) => ({ d: f.d, kind: ai < 0 ? (i === n - 1 ? "recovery" : "active") : i < ai ? "startup" : i === ai ? "active" : "recovery", iframes: false, parry: false, armour: false, block: false, cancel: !fin && i >= n - 2 })) };
  }
  // Pip's move now: its frame data and how far in (ms)
  function timelineOf(A) {
    const pc = A.ref, P = Pip(); if (!pc) return null;
    let name = null, at = 0;
    if (actionOf(pc.anim) && C.game?.special) { name = pc.anim; at = sumTo(name, pc.fi) + (pc.at ?? 0); }
    else if (pc.state === "atk" || pc.state === "airAtk") { name = pc.atkAs === "charged" ? pc.anim : pc.anim; at = sumTo(name, pc.fi) + (pc.at ?? 0); }
    else if (pc.state === "dash") { name = "dashRam"; at = pc.stateT * 1000; } else if (pc.state === "roll" || pc.state === "spin" || pc.state === "bash") { name = pc.state; at = pc.stateT * 1000; }
    else if (pc.state === "slide") { name = "slide"; at = pc.stateT * 1000; } else if (pc.state === "slideUp") { name = "slide"; at = ((P?.Controller?.STATS?.special?.slide?.t ?? 0.42) + pc.stateT) * 1000; }
    else if (pc.state === "pound") { name = "pound"; at = pc.stateT * 1000; }
    if (!name) return null;
    const fd = frameData(name); if (!fd) return null;
    const total = fd.frames.reduce((s, f) => s + f.d, 0);
    return { who: "pip", name, label: pc.atkAs === "charged" ? "charged (" + name + ")" : name, frames: fd.frames, kind: fd.kind, at: clamp(at, 0, total), total };
  }
  function sumTo(name, fi) { const a = actionOf(name) ?? Pip()?.Anims?.get?.(name); let s = 0; for (let i = 0; i < Math.min(fi ?? 0, a?.frames?.length ?? 0); i++) s += a.frames[i].d; return s; }

  // ============================================================================================== move sets (C42: the bindings drive)
  // Which move set a character's hands give (§27.3.2: item → category → tag → type → class → character → default), its
  // chains for the controller, and the move-set PLAYER (inputs → nodes, a press buffered 0.15 s, the cancel windows from
  // the actions' frame data, the costs). The controller asks hooks.moves(pc, w) for the chains it plays: a "pip-moveset"
  // document's (assets/movesets, bundled in Village.CombatMoves), unless the switch (localStorage pip-moveset-driver)
  // says "legacy": the old tables (item.moves), which the golden test plays against the documents. "@weapon" is a
  // weapon's own moves (a weapon made from data with no attack set swings the club's). Dev mode only: the move-set
  // editor's edits not yet in the bundle (localStorage pip-movesets-live: { sets, bindings }) layer over it.
  // The format's twin is tools/creator/shared/formats/moveset.mjs (resolve, catOf, chainsOf): tests/movesets.mjs holds
  // the two to the same answers.
  const DRV_KEY = "pip-moveset-driver", LIVE_KEY = "pip-movesets-live", BUF = 0.15;
  const driver = () => (C.drvOver ?? (ls.get(DRV_KEY) === "legacy" ? "legacy" : "docs"));
  function setDriver(d, persist = true) { const v = d === "legacy" ? "legacy" : "docs"; if (persist) { ls.set(DRV_KEY, v === "legacy" ? "legacy" : null); C.drvOver = null; } else C.drvOver = v; return driver(); }
  function liveSets() {
    if (C.live !== undefined) return C.live;
    let L = null; try { if (ls.get("pip-dev") === "true") { const j = JSON.parse(ls.get(LIVE_KEY) ?? "null"); if (j && (j.sets || j.bindings)) L = j; } } catch { L = null; }
    return (C.live = L);
  }
  // (the editor: its sets and bindings, for this page and, persisted, for the game it opens; null clears)
  function setLive(sets, bindings, persist = true) { C.live = sets || bindings ? { sets: sets ?? null, bindings: bindings ?? null, t: Date.now() } : null; if (persist) ls.set(LIVE_KEY, C.live ? JSON.stringify(C.live) : null); return C.live; }
  const SETS = () => { const L = liveSets(); return L?.sets ? { ...(CM().movesets ?? {}), ...L.sets } : CM().movesets ?? {}; };
  const BINDS = () => liveSets()?.bindings ?? CM().bindings;
  const LEVELS = ["item", "cat", "tag", "type", "class", "who", "default"];
  // an item's category (cat:<category>): a kind:<category> tag, words in its id and name, else its attack set's
  const CATS = { crossbow: ["crossbow", "crossbows"], sling: ["sling", "slingshot", "slings"], thrown: ["javelin", "javelins", "throwing"], bow: ["bow", "bows", "longbow", "shortbow"],
    sword: ["sword", "swords", "blade", "sabre", "saber", "rapier", "longsword", "broadsword", "cutlass", "scimitar", "falchion"], axe: ["axe", "axes", "hatchet", "battleaxe"], mace: ["mace", "maces", "morningstar"],
    hammer: ["hammer", "hammers", "warhammer", "maul", "mallet"], spear: ["spear", "spears", "pike", "lance", "halberd", "glaive", "trident"], dagger: ["dagger", "daggers", "knife", "knives", "dirk", "stiletto"],
    staff: ["staff", "staves", "quarterstaff", "stave"], flail: ["flail", "flails"], club: ["club", "clubs", "cudgel"], wand: ["wand", "wands"], knuckles: ["knuckles", "knuckle"],
    tool: ["hoe", "rake", "pitchfork", "scythe", "sickle", "pickaxe", "saw", "shovel", "spade", "ladle", "bucket", "rod", "trowel"], instrument: ["lute", "fiddle", "flute", "drum", "harp"] };
  const SET_CAT = { slash: "sword", slash2h: "sword", thrust: "spear", stab: "dagger", sweep: "staff", sweep1h: "staff", flail: "flail", punch: "knuckles" };
  const wordsOf = (s) => String(s ?? "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z]+/).filter(Boolean);
  function catOf({ id = "", name = "", category = null, tags = [], set = null } = {}) {
    if (category) return String(category);
    for (const t of tags) { const k = String(t); if (k.startsWith("kind:") && CATS[k.slice(5)]) return k.slice(5); }
    const W = new Set([...wordsOf(String(id).split("@")[0]), ...wordsOf(name)]);
    for (const [cat, words] of Object.entries(CATS)) if (words.some((w) => W.has(w))) return cat;
    return SET_CAT[set] ?? null;
  }
  const tagHas = (tags, v) => { const s = String(v ?? ""); return (tags ?? []).some((t) => t === s || String(t).slice(String(t).indexOf(":") + 1) === s); };
  function tagsOfItem(id) { const T = V.Tags; if (!T?.of || !id) return []; try { return [...T.of(V.GearData?.[String(id).split("@")[0]] ? "gear:" + id : "item:" + id)]; } catch { return []; } }
  // an item's context from its id: a melee weapon the controller swings, a ranged one, any gear piece
  function itemCtxOf(id, w = null) {
    if (!id) return null;
    const it = w ?? Pip()?.Controller?.ITEMS?.[id] ?? null, gd = V.GearData?.[String(id).split("@")[0]] ?? null, sp = V.Ranged?.spec?.(id) ?? null;
    let type = it ? it.set ?? it.kind ?? null : sp ? sp.kind : id === "bow" ? "bow" : null;
    if (!type && gd) type = V.Attacks?.setOf?.(gd) ?? gd.ranged?.kind ?? gd.weapon3d?.kind ?? null;   // (a story weapon with its own code, Dawnbringer: its kind, as the controller's item says)
    const name = it?.name ?? sp?.name ?? gd?.name ?? V.Inventory?.ITEMS?.[id]?.name ?? String(id), tags = tagsOfItem(id);
    return { id: String(id), name, cat: catOf({ id, name, category: gd?.category ?? null, tags, set: type }), tags, type: type ?? "weapon", ranged: Boolean(sp || id === "bow" || gd?.ranged) };
  }
  // what's in Pip's hands: the melee weapon the controller swings (o.w, else his own), and (not o.melee) a ranged one in his hand
  function itemCtx(pc, o = {}) {
    const w = o.w !== undefined ? o.w : pc?.holstered ? null : pc?.weapon ?? null;
    if (w) return itemCtxOf(w.id ?? w.kind, w);
    if (o.melee) return null;
    const hand = C.game?.arms?.hand; return hand && (hand === "bow" || V.Ranged?.is?.(hand)) ? itemCtxOf(hand) : null;
  }
  // the walk (most specific level first; in a level the rule with more scope, then the file's order)
  function resolveSet(ctx = {}, doc = BINDS()) {
    const it = ctx.item ?? null, classes = ctx.classes ?? [], who = ctx.who ?? null, tags = it?.tags ?? [];
    const want = { item: it?.id ? [it.id] : [], cat: it?.cat ? [it.cat] : [], tag: tags, type: it?.type ? [it.type] : [], class: classes, who: who ? [who] : [], default: it ? [it.type, "weapon"].filter(Boolean) : ["fists"] };
    const scope = (r) => (r?.who != null ? 1 : 0) + (r?.class != null ? 1 : 0), lv = (m) => { const k = String(m ?? "").split(":")[0]; return LEVELS.includes(k) ? k : null; };
    const chain = [], acts = {}; let win = null;
    for (const level of LEVELS) {
      const rules = (doc?.rules ?? []).map((r, i) => ({ r, i })).filter((q) => lv(q.r.match) === level).sort((a, b) => scope(b.r) - scope(a.r) || a.i - b.i).map((q) => q.r);
      for (const r of rules) {
        const v = String(r.match).slice(level.length + 1), hit = level === "tag" ? tagHas(tags, v) : want[level].includes(v), scoped = (r.who == null || r.who === who) && (r.class == null || classes.includes(r.class)), m = hit && scoped, wins = m && !win && Boolean(r.set);
        chain.push({ level, match: r.match, set: r.set ?? null, acts: r.acts ?? null, who: r.who ?? null, class: r.class ?? null, note: r.note ?? null, rule: r, matched: wins, adds: m && !r.set, shadowed: m && Boolean(win) && Boolean(r.set),
          why: !hit ? (level === "tag" ? `not tagged "${v}"` : level === "default" ? (v === "fists" ? "something is in hand" : "the hand is empty") : `no ${level} "${v}" here`) : !scoped ? `matches, but only for ${[r.who ? "who: " + r.who : null, r.class ? "class: " + r.class : null].filter(Boolean).join(" and ")}` : wins ? "matched: the most specific rule" : !r.set ? "matched: it adds actions" : `matches too, but "${win.match}" is more specific` });
        if (wins) win = r;
        if (m) for (const [k, a] of Object.entries(r.acts ?? {})) if (acts[k] == null) acts[k] = a;
      }
    }
    return { set: win?.set ?? null, rule: win?.match ?? null, winner: win, acts, chain };
  }
  // what the controller plays from a set (the light routes followed), as the format's chainsOf
  function chainsOf(doc) {
    const T = doc?.tree ?? {}, R = T.root ?? {};
    const follow = (n) => { const out = [], seen = new Set(); for (let k = n; k && T[k] && !seen.has(k) && out.length < 8;) { seen.add(k); if (T[k].act) out.push(T[k].act); k = T[k].next?.light; } return out; };
    const stand = follow(R.light), walk = R["walk:light"] ? follow(R["walk:light"]) : stand.slice(), run = follow(R["run:light"]), air = follow(R["air:light"]);
    return { stand, walk, run: run[0] ?? null, air: air.length > 1 ? air : air[0] ?? null };
  }
  // an action from the Action Studio in a set, with frame data but no row in the attack table: one made from its first
  // hitbox (reach, radius, power, its word and sound), so the controller can swing it; its boxes still say where it lands
  function ensureAtk(id) {
    const Ct = Pip()?.Controller, ATK = Ct?.ATK; if (!ATK || !id) return false; if (ATK[id]) return true;
    const a = actionOf(id); if (!a || !Pip()?.Anims?.get?.(id)) return false;
    const hb = a.frames.map((_, i) => boxAt(a, i)?.hit?.[0]).find(Boolean); if (!hb) return false;
    const role = a.combat?.role;
    ATK[id] = { reach: hb.at?.[0] ?? 14, rad: Math.max(4, (hb.r ?? hb.outer ?? 12) - 6), pow: hb.damage ?? 1, ...(role === "finisher" || role === "heavy" ? { fin: true } : {}), ...(role === "air" ? { air: true } : {}), sfx: ENGINE_SFX.has(hb.onHit?.sound) ? hb.onHit.sound : "hitM", words: hb.onHit?.word ? [hb.onHit.word] : ["Bonk!", "Bop!"], voice: ["hup!"], fromSet: true };
    if (Ct.STATS?.attackCost && Ct.STATS.attackCost[id] == null) Ct.STATS.attackCost[id] = a.combat?.cost?.stamina ?? 5;
    return true;
  }
  const FISTS = { stand: ["jab", "cross", "kick"], walk: ["wjab", "wcross", "kick"], run: "runAtk", air: ["airPunch", "airKick", "dive"] };
  const copyMoves = (m) => (m ? { stand: m.stand.slice(), walk: m.walk.slice(), run: m.run, air: Array.isArray(m.air) ? m.air.slice() : m.air } : null);
  // the move set for what's in his hands and the chains the controller plays (o.w: the weapon the controller is asking
  // about; o.melee: only what he swings, for the controller): { set, rule, chain, acts, item, doc, moves, source, problems }
  function movesFor(pc, o = {}) {
    const w = o.w !== undefined ? o.w : pc?.holstered ? null : pc?.weapon ?? null;
    const it = itemCtx(pc, { ...o, w }), who0 = o.who ?? "pip", cls0 = o.classes ?? V.Classes?.classesOf?.(who0) ?? [], R = resolveSet({ who: who0, classes: cls0, item: it }, withClassRules(BINDS(), cls0));   // (C43: their classes, and the classes' own move sets for what's in hand)
    const own = w ? w.moves ?? null : it ? null : FISTS, out = { ...R, item: it, doc: null, moves: null, source: null, problems: [] };
    if (R.set === "@weapon" || !R.set) { out.source = R.set ? "@weapon" : "none"; out.moves = copyMoves(own); return out; }
    const doc = SETS()[R.set]; if (!doc) { out.problems.push(`"${R.set}" isn't a move set`); out.source = "fallback"; out.moves = copyMoves(own); return out; }
    const ch = chainsOf(doc), base = own ?? FISTS; out.doc = doc;
    const m = { stand: ch.stand.length ? ch.stand : base.stand.slice(), walk: ch.walk.length ? ch.walk : base.walk.slice(), run: ch.run ?? base.run, air: ch.air ?? base.air };
    if (!ch.stand.length && !ch.run && !ch.air) { out.source = "none"; out.moves = copyMoves(own); return out; }   // (a set with no light routes, a bow's: the controller keeps what it had)
    for (const a of new Set([...m.stand, ...m.walk, m.run, ...[].concat(m.air)])) if (a && !ensureAtk(a)) out.problems.push(`"${a}" isn't a move Pip can swing`);
    if (out.problems.length) { out.source = "fallback"; out.moves = copyMoves(own); return out; }
    out.source = "docs"; out.moves = m; return out;
  }
  // the controller's hook (Pip.Controller.hooks.moves): the chains for the weapon it's asking about (null: its own)
  function movesHook(pc, w) {
    if (driver() === "legacy" || (C.game && pc !== C.game.pc)) return null;   // (another game on the same controller, Dayspring's own window: its own tables)
    const R = movesFor(pc, { w: w ?? null, melee: true }); C.lastMoves = R;
    return R.source === "docs" ? R.moves : null;
  }
  const why = (pc) => movesFor(pc ?? C.game?.pc);
  // (C43) a class's own move sets ({ when: "type:staff", set }) as binding rules scoped to the class: at their level, a scoped rule wins
  function withClassRules(doc, classes) { const extra = classes?.length ? V.Classes?.rulesFor?.(classes) ?? [] : []; return extra.length ? { ...(doc ?? {}), rules: [...(doc?.rules ?? []), ...extra] } : doc; }
  // "Why this move set?" for anyone holding anything (the suite's inspectors): o = { who, classes, item: id | ctx, sets }
  function whyFor(o = {}, bindings = null) {
    const it = typeof o.item === "string" ? itemCtxOf(o.item) : o.item ?? null, cls0 = o.classes ?? V.Classes?.classesOf?.(o.who ?? "pip") ?? [], R = resolveSet({ who: o.who ?? "pip", classes: cls0, item: it }, withClassRules(bindings ?? BINDS(), cls0));
    const doc = R.set && R.set !== "@weapon" ? (o.sets ?? SETS())[R.set] ?? null : null;
    return { ...R, item: it, doc, chains: doc ? chainsOf(doc) : null };
  }
  // ---- the player: a set's tree played by its inputs, with no game (the editor's pad, the tests). A press while a node
  // plays waits for that node's window: the action's own cancel windows (frame data, combat.cancels: the route is taken
  // as soon as the window is open) or, with none, its follow-through (accepted from its second frame, taken at its last
  // two: the controller's own chaining). Pressed before a window opens, it lasts 0.15 s; after every window, it's late.
  // A node costs its stamina (node.cost, else its action's, else the attack table's); req.onHit needs the last one to hit.
  function player(set, o = {}) {
    const doc = typeof set === "string" ? SETS()[set] : set, T = doc?.tree ?? { root: {} }, r3 = (v) => Math.round(v * 1000) / 1000;
    const durs = (id) => (actionOf(id)?.frames ?? Pip()?.Anims?.get?.(id)?.frames ?? V.Actions?.get?.(id)?.frames ?? o.frames?.(id) ?? []).map((f) => f.d ?? 100);
    const costOf = (N, act) => N.cost?.stamina ?? actionOf(act)?.combat?.cost?.stamina ?? o.cost?.(act) ?? Pip()?.Controller?.STATS?.attackCost?.[act] ?? 0;
    const P = { doc, t: 0, node: null, act: null, at: 0, total: 0, buf: null, stam: o.stamina ?? 100, hit: false, path: [], log: [], hits: 0, win: [], level: 0 };
    const log = (kind, d = {}) => { const e = { t: r3(P.t), kind, node: P.node, act: P.act, ...d }; P.log.push(e); try { o.onEvent?.(e); } catch { /* the caller's */ } return e; };
    function windows(act) {
      const D = durs(act), at = (k) => D.slice(0, k).reduce((s, d) => s + d, 0), total = at(D.length), cn = actionOf(act)?.combat?.cancels ?? [];
      if (cn.length) return cn.map((w) => ({ from: at(w.from), to: at(Math.min(D.length, (w.to ?? w.from) + 1)), take: null, into: w.into ?? [], when: w.when ?? "always", data: true }));
      const n = D.length; return [{ from: at(Math.min(1, Math.max(0, n - 1))), take: at(Math.max(0, n - 2)), to: total, into: ["*"], when: "always", data: false }];
    }
    function start(id, via, lv = 0) {
      const N = T[id]; if (!N) { log("none", { via }); return false; }
      if (N.req?.onHit && !P.hit) { log("drop", { via, to: id, why: "needs the last hit to land first" }); return false; }
      const act = lv && N.charged?.act ? N.charged.act : N.act, c = costOf(N, act) + (lv ? o.chargeCost?.[lv - 1] ?? 0 : 0);
      if (P.stam < c) { log("fizzle", { via, to: id, cost: c }); P.node = null; P.act = null; return false; }
      P.stam = Math.round((P.stam - c) * 100) / 100; P.node = id; P.act = act; P.at = 0; P.hit = false; P.level = lv; P.total = durs(act).reduce((s, d) => s + d, 0); P.win = windows(act); P.path.push(id);
      log("start", { via, cost: c, level: lv }); return true;
    }
    P.press = (input, ctx = "stand", opt = {}) => {
      if (!P.node) {
        let key = ctx && ctx !== "stand" && T.root?.[ctx + ":" + input] ? ctx + ":" + input : input, n = T.root?.[key], held = opt.hold ?? 0;
        // (the attack held with no heavy route of its own: the light route's charged level, as the game's held J)
        if (!n && input === "heavy") { const k2 = ctx && ctx !== "stand" && T.root?.[ctx + ":light"] ? ctx + ":light" : "light"; if (T[T.root?.[k2]]?.charged) { key = k2; n = T.root[k2]; held = opt.hold ?? T[n].charged.levels.at(-1); } }
        if (!n) { log("none", { via: key, why: `no ${key} route from the start` }); return false; }
        const N = T[n], lv = N?.charged ? N.charged.levels.filter((s) => held >= s).length : 0;
        P.path = []; P.hits = 0; return start(n, key, lv);
      }
      P.buf = { input, t: P.t }; log("buffer", { input }); return true;
    };
    P.landed = () => { if (P.node) { P.hit = true; P.hits++; } };
    P.tick = (dt) => {
      P.t += dt;
      if (!P.node) { if (P.buf && P.t - P.buf.t > BUF) P.buf = null; return; }
      P.at += dt * 1000; if (o.autoHit && P.at >= P.total * 0.5 && !P.hit) P.landed();
      const N = T[P.node];
      if (P.buf) {
        const b = P.buf, next = N.finisher ? null : N.next?.[b.input] ?? null;
        const okW = (q) => (q.into.includes("*") || q.into.includes(b.input) || q.into.includes(T[next]?.act)) && (q.when !== "onHit" || P.hit);
        const W = P.win.filter(okW), open = W.find((q) => P.at >= q.from && P.at <= q.to), ahead = W.find((q) => P.at < q.from);
        if (!next) { log("drop", { input: b.input, why: N.finisher ? "a finisher ends the chain" : `no ${b.input} route from ${P.node}` }); P.buf = null; }
        else if (open) { if (open.take == null || P.at >= open.take) { P.buf = null; log("cancel", { input: b.input, to: next, window: open.data ? "frame data" : "follow-through", waited: r3(P.t - b.t) }); start(next, b.input); return; } }
        else if (ahead) { if (P.t - b.t > BUF) { log("drop", { input: b.input, why: "too early: more than 0.15 s before the window" }); P.buf = null; } }
        else { log("drop", { input: b.input, why: W.length ? "too late: every window had closed" : "no window lets it in" }); P.buf = null; }
      }
      if (P.at >= P.total) { log("end", { hits: P.hits }); P.node = null; P.act = null; }
    };
    P.state = () => ({ node: P.node, act: P.act, at: P.at, total: P.total, stam: P.stam, buf: P.buf ? { ...P.buf } : null, path: P.path.slice(), win: P.win.map((q) => ({ ...q })) });
    P.run = (script, dt = 1 / 60) => { for (const [n, step] of script) for (let i = 0; i < n; i++) { if (i === 0 && step?.press) P.press(step.press, step.ctx, step); P.tick(dt); } return P; };
    return P;
  }

  // ============================================================================================== abilities, statuses, buffs (C43)
  // A "pip-ability" (assets/abilities, bundled in Village.CombatMoves.abilities) cast by anyone: cast(who, id, o) pays its
  // cost (stamina; mana, which stays hidden in Pip's HUD, O73), starts its cooldown (shared by its group), plays its cast
  // animation (Pip: a special; a cast member: their act, held while it plays), says one of its cosy words, and at the
  // release (cast.time) aims by its targeting and applies its effects: through its projectile (it flies; what it hits
  // takes the damage and the statuses; indoors it reaches breakables and mechanisms the way a fire arrow does: a bolt
  // lights a cold crystal) or its shape (a cone, a circle round the caster, a line, a ring). A channel (a song) keeps
  // the act going. Statuses (§27.5): burn (a little fire damage over its time, on the scales: someone fire-weak burns
  // faster), chill (× 0.7 speed), shock (a 0.2 s stun), soaked (fire resist + 1, weak to storm), gloom (stamina back at
  // half speed), dazzle (a flash). Buffs: Pip's through pc.buff (walkSpeed, staminaRegen), everyone's armour and speed
  // here (modAdd / modMult). Classes and traits (shared/village-classes.js) add their resistances and stats (coreOf).
  // Nothing here runs until someone casts: the game plays exactly as before.
  const CAST = new Map(), CDS = new Map(), MODS = new Map(), STATUS = new Map(), MANA = new Map();
  let CLOCK = 0;
  const ABS = () => ({ ...(CM().abilities ?? {}), ...(V.Classes?.liveAbilities?.() ?? {}) });
  function abilityOf(id) { if (!id) return null; const L = ABS(); return L[id] ?? Object.values(L).find((a) => a.legacy === id) ?? null; }
  const whoKey = (A) => (A?.kind === "pip" ? "pip" : A?.ref?.id ?? A?.id ?? null);
  // the core a hit is measured against: the classes' and traits' (resistances, armour), the buffs, soaked
  function coreOf(A, core) {
    let out = core; const cv = V.Classes?.coreFor?.(A, core); if (cv) out = cv;
    const k = whoKey(A), add = modAdd(k, "armour"); if (add) out = { ...out, armour: (out.armour ?? 0) + add };
    const st = STATUS.get(k); if (st?.soaked) { const r = { ...(out.resist ?? {}) }; if (r.fire !== "immune") r.fire = Math.min(3, (+r.fire || 0) + 1); if (r.storm !== "immune") r.storm = Math.max(-2, (+r.storm || 0) - 1); out = { ...out, resist: r }; }
    return out;
  }
  function modAdd(k, stat) { let s = 0; for (const m of MODS.get(k) ?? []) if (m.stat === stat) s += m.add ?? 0; return s; }
  function modMult(k, stat) { let s = 1; for (const m of MODS.get(k) ?? []) if (m.stat === stat) s *= m.mult ?? 1; if (stat === "speed" && STATUS.get(k)?.chill) s *= 0.7; return s; }
  function addMod(k, m) { const L = (MODS.get(k) ?? MODS.set(k, []).get(k)).filter((q) => q.id !== m.id); L.push(m); MODS.set(k, L); }
  const cdLeft = (k, ab) => Math.max(0, (CDS.get(k)?.get(ab.group ?? ab.id) ?? 0) - CLOCK);
  const manaOf = (k, A) => { if (k === "pip") return C.game?.pc?.mp ?? 0; if (!MANA.has(k)) MANA.set(k, (V.Classes?.coreFor?.(A, A?.core ?? {}) ?? A?.core ?? {}).mana ?? 50); return MANA.get(k); };
  // what's in their hands, for requires.item (a tag's short name, a category, an item id)
  function holdingOf(k) {
    if (k === "pip") { const it = itemCtx(C.game?.pc ?? null); return it ? { id: it.id, cat: it.cat, tags: it.tags, type: it.type } : null; }
    const n = npcOf(k), h = n?.held ?? n?.holding ?? null; return h ? itemCtxOf(h) : null;
  }
  const holds = (H, want) => Boolean(H) && (H.id === want || H.cat === want || H.type === want || tagHas(H.tags ?? [], want));
  // (an ability whose cast animation brings its own thing in hand: the rally's lute is in wk_play_lute's frames)
  const brings = (ab, want) => { const a = ab?.cast?.act ? V.Actions?.get?.(ab.cast.act) ?? actionOf(ab.cast.act) : null, k = a?.frames?.find((f) => f.p?.weapon?.kind)?.p.weapon.kind; return k ? holds(itemCtxOf(k), want) : false; };
  function canCast(who, id, o = {}) {
    const ab = abilityOf(id); if (!ab) return { ok: false, why: `no ability "${id}"` };
    const A = who === "pip" || who === C.game?.pc ? pipActor() : C.actors.get(who) ?? null, k = who === "pip" || who === C.game?.pc ? "pip" : typeof who === "object" ? who.id : who;
    if (CAST.get(k)) return { ok: false, why: "already casting", ab };
    const cd = cdLeft(k, ab); if (cd > 0) return { ok: false, why: `cooling down (${cd.toFixed(1)} s)`, ab };
    const need = ab.requires ?? {};
    if (need.item && !o.free && !holds(o.holding ?? holdingOf(k), need.item) && !brings(ab, need.item)) return { ok: false, why: `needs something ${need.item} in hand`, ab };
    if (need.class && !o.free && !(V.Classes?.classesOf?.(k) ?? []).includes(need.class)) return { ok: false, why: `only for a ${need.class}`, ab };
    const c = ab.cost ?? {};
    if (c.stamina) { const st = k === "pip" ? C.game?.pc?.stam ?? 0 : A?.stam ?? 100; if (st < c.stamina) return { ok: false, why: "too tired", ab }; }
    if (c.mana && manaOf(k, A) < c.mana) return { ok: false, why: "not enough mana", ab };
    return { ok: true, ab, k };
  }
  function say1(k, ab) { const w = pick(ab.words ?? []); if (!w || C.sim) return; try { if (k === "pip") C.game?.pc?.say?.(w, "happy"); else C.game?.vil?.say?.(k, w, "happy"); } catch { /* */ } }
  function puff(at, kind, n = 6) {
    const g = C.game; if (!g?.vil?.parts || C.sim || !at) return;
    const col = kind === "embers" ? ["#ffb35c", "#ff7a3c", "#ffe08a"] : kind === "notes" ? ["#fff1a8", "#cfe8ff"] : ["#fff1a8", "#ffd27a", "#cfe8ff"];
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; g.vil.parts.push({ type: "sparkle", x: at.x + Math.cos(a) * 6, y: at.y + Math.sin(a) * 3, z: (at.z ?? 0) + 14 + Math.random() * 14, vx: Math.cos(a) * 10, vy: Math.sin(a) * 4, vz: 10 + Math.random() * 8, t: 0, life: 0.7, c: col[i % col.length] }); }
  }
  // cast(who: "pip" | a cast member's id | an npc, id: an ability's id or its legacy name, o: { target, at, dir, free, holding })
  function cast(who, id, o = {}) {
    const chk = canCast(who, id, o); if (!chk.ok) { emit("combat.fizzle", { by: who, ability: id, why: chk.why }); return { ok: false, msg: chk.why }; }
    const ab = chk.ab, k = chk.k, g = C.game, pip = k === "pip";
    let A = pip ? pipActor() : C.actors.get(k), made = false;
    if (!A && !pip) { const n = npcOf(k); if (!n) return { ok: false, msg: `no one called "${k}"` }; A = actor(n.id, { kind: "npc", ref: n, label: n.name ?? n.id, hittable: false }); made = true; }
    if (!A) return { ok: false, msg: "no Pip" };
    // pay, start the cooldown
    const c = ab.cost ?? {};
    if (c.stamina) { if (pip) { g.pc.stam = Math.max(0, g.pc.stam - c.stamina); g.pc.spentT = 0; } else A.stam = Math.max(0, (A.stam ?? 100) - c.stamina); }
    if (c.mana) { if (pip) g.pc.mp = Math.max(0, (g.pc.mp ?? 0) - c.mana); else MANA.set(k, manaOf(k, A) - c.mana); C.manaUsed = true; }
    if (c.hp) { if (pip) { if (damageOn()) g.pc.damage?.(c.hp); } else A.hp = Math.max(1, A.hp - c.hp); }
    (CDS.get(k) ?? CDS.set(k, new Map()).get(k)).set(ab.group ?? ab.id, CLOCK + (ab.cooldown ?? 0));
    // the cast animation
    const act = ab.cast?.act, a = act ? V.Actions?.get?.(act) ?? actionOf(act) : null, loop = Boolean(a?.loop) || (ab.cast?.channel ?? 0) > 0;
    let held = false;
    if (a) { if (pip) { try { g.doSpecial?.(act, { force: true }); } catch { /* */ } } else { const n = A.ref; if (!n.__arenaHold?.on && !n.__combatHold?.on) { hold(n); held = true; } want(n, act, loop); } }
    const o2 = posOf(A), dir = o.dir ?? o2?.dir ?? "S";
    CAST.set(k, { ab, k, A, t: 0, release: (ab.cast?.time ?? 0) / 1000, channel: (ab.cast?.channel ?? 0) / 1000, released: false, dir, target: o.target ?? null, at: o.at ?? null, held, made, act: a ? act : null, loop });
    say1(k, ab); puff(o2, ab.vfx?.cast); sfx(ab.sfx?.cast, o2);
    emit("combat.cast", { by: k, ability: ab.id, cost: c, cooldown: ab.cooldown ?? 0 });
    return { ok: true, ability: ab.id, release: (ab.cast?.time ?? 0) / 1000, channel: (ab.cast?.channel ?? 0) / 1000 };
  }
  const SHAPE_HB = (sh, range) => !sh ? { shape: "circle", r: 12, at: [range ?? 12, 0, 0] } : sh.kind === "cone" ? { shape: "arc", r: sh.r, angle: sh.angle ?? 90, at: [range ?? 0, 0, 0] } : sh.kind === "line" ? { shape: "capsule", r: (sh.width ?? 8) / 2, from: [0, 0, 0], to: [sh.r, 0, 0], at: [0, 0, 0] } : sh.kind === "ring" ? { shape: "ring", inner: sh.inner ?? 0, outer: sh.r, at: [0, 0, 0] } : { shape: "circle", r: sh.r, at: [range ?? 0, 0, 0] };
  const dmgEffect = (ab) => (ab.effects ?? []).find((e) => e.kind === "damage") ?? null;
  const hbOf = (ab, e) => ({ id: ab.id, damage: e?.power ?? 0, types: e?.types ?? ["magic"], tags: [...(e?.tags ?? []), "ability"], knockback: { px: 4, dir: "away" }, hitstun: 140, hitstop: 40, onHit: { words: ab.words?.length ? undefined : ["Fwip!"], sound: ab.sfx?.impact ?? null } });
  // the effects on one target (a projectile's hit, a shape's)
  function applyEffects(caster, ab, T, o = {}) {
    const k = T.kind === "pip" ? "pip" : whoKey(T), pos = posOf(T) ?? o.at;
    for (const e of ab.effects ?? []) {
      if (e.kind === "status") addStatus(k, e.status, e.s ?? 3, caster);
      else if (e.kind === "heal" && !o.damageOnly) heal(T, e.hp);
      else if (e.kind === "buff" && !o.damageOnly) buff(k, ab, e);
      else if (e.kind === "push" && T.ref) { const ap = posOf(caster), dx = pos.x - ap.x, dy = pos.y - ap.y, L = Math.hypot(dx, dy) || 1; T.kb = { vx: dx / L * e.px / 0.15, vy: dy / L * e.px / 0.15 * DEPTH, t: 0.15 }; }
      else if (e.kind === "light" && !o.damageOnly) puff(pos, "sparkle", 10);
    }
    puff(pos, ab.vfx?.impact, 5);
  }
  function heal(T, hp) { const pos = posOf(T); if (T.kind === "pip") { C.game?.pc?.heal?.(hp); } else T.hp = Math.min(T.hpMax ?? 100, (T.hp ?? 100) + hp); if (pos && C.game?.vil?.parts && !C.sim) C.game.vil.parts.push({ type: "plus", text: "+" + hp, x: pos.x, y: pos.y, z: 46, vx: 0, vy: 0, vz: 14, t: 0, life: 1.3, c: "#7ee38b", s: 1 }); emit("combat.heal", { target: whoKey(T), hp }); }
  function buff(k, ab, e) {
    const id = "ab:" + ab.id + ":" + e.stat, s = e.s ?? 10;
    if (k === "pip") { const pc = C.game?.pc, stat = e.stat === "speed" ? "walkSpeed" : e.stat; if (pc?.buff && stat in (pc.stats ?? {}) && stat !== "armour" && stat !== "walkSpeed") pc.buff({ id, stat, add: e.add ?? 0, mult: e.mult ?? 1, seconds: s }); }
    addMod(k, { id, stat: e.stat, add: e.add ?? 0, mult: e.mult ?? 1, t: s });
    emit("combat.buff", { target: k, ability: ab.id, stat: e.stat, add: e.add ?? 0, mult: e.mult ?? 1, s });
  }
  function addStatus(k, st, s, by) { if (!k || !st) return; const L = STATUS.get(k) ?? STATUS.set(k, {}).get(k); L[st] = { t: s, by: whoKey(by), acc: 0 }; if (st === "shock") { const A = k === "pip" ? pipActor() : C.actors.get(k); if (A) A.hitstun = Math.max(A.hitstun ?? 0, 0.2); } if (st === "dazzle") { const A = C.actors.get(k); if (A) A.flash = Math.max(A.flash ?? 0, 0.3); } emit("combat.status", { target: k, status: st, s }); }
  // who an area's effects reach: everyone near (Pip, the family, the cast, the actors), by who
  function inArea(caster, center, r, who) {
    const out = [], ck = whoKey(caster), seen = new Set(), g = C.game;
    const take = (T, x, y) => { const k = whoKey(T); if (seen.has(k) || metric(x - center.x, y - center.y) > r) return; if (who === "target" && k === ck) return; seen.add(k); out.push(T); };
    for (const T of C.actors.values()) if (T.ref) take(T, T.ref.x, T.ref.y);
    if (g?.pc) take(pipActor(), g.pc.x, g.pc.y);
    for (const n of Object.values(g?.vil?.npcs ?? {})) if (n?.visible !== false && !C.actors.has(n.id)) take({ id: n.id, kind: "npc", ref: n, hp: 100, hpMax: 100 }, n.x, n.y);
    return out;
  }
  function release(Cs) {
    const ab = Cs.ab, A = Cs.A, o = posOf(A); if (!o) return;
    const e = dmgEffect(ab), g = C.game;
    if (ab.projectile) { spawn(A, { proj: ab.projectile, from: [10, 0, 20], ab, hb: e ? { ...hbOf(ab, e), knockback: { px: 4, dir: "away" } } : null, range: ab.range ?? undefined }); emit("combat.release", { by: Cs.k, ability: ab.id, via: "projectile" }); return; }
    if (ab.targeting === "self") { applyEffects(A, ab, A); emit("combat.release", { by: Cs.k, ability: ab.id, via: "self" }); return; }
    if (ab.targeting === "target") { const T = Cs.target ? (Cs.target === "pip" ? pipActor() : C.actors.get(Cs.target) ?? (npcOf(Cs.target) ? { id: Cs.target, kind: "npc", ref: npcOf(Cs.target), hp: 100, hpMax: 100 } : null)) : inArea(A, o, ab.range ?? 40, "target")[0] ?? A; if (T) applyEffects(A, ab, T); emit("combat.release", { by: Cs.k, ability: ab.id, via: "target", target: whoKey(T) }); return; }
    if (ab.targeting === "area" && !e) { const L = inArea(A, Cs.at ?? o, ab.shape?.r ?? ab.range ?? 40, (ab.effects ?? [])[0]?.who ?? "allies"); for (const T of L) applyEffects(A, ab, T); emit("combat.release", { by: Cs.k, ability: ab.id, via: "area", n: L.length, who: L.map(whoKey) }); return; }
    // a shape that hits (a cone, a circle, a line, a ring): through the frame executor's own strike, then the statuses
    const hb = { ...hbOf(ab, e), ...SHAPE_HB(ab.shape, ab.targeting === "area" ? 0 : ab.range), band: [0, 40], maxTargets: 6 };
    const M = { id: ab.id, act: null, i: 0, groups: new Map(), hits: 0, onHit: false, by: A.id };
    strikeWith(A, hb, M, "ab");
    for (const key of M.groups.get("ab") ?? []) if (key.startsWith("a:")) { const T = C.actors.get(key.slice(2)); if (T) applyEffects(A, ab, T, { damageOnly: true }); }
    emit("combat.release", { by: Cs.k, ability: ab.id, via: "shape", hits: M.hits });
    void g;
  }
  function tickAbilities(dt) {
    CLOCK += dt;
    try { V.Classes?.tick?.(dt); } catch (e) { if (!C.clsWarned) { C.clsWarned = true; console.warn("classes:", e); } }
    for (const [k, Cs] of CAST) {
      Cs.t += dt;
      if (!Cs.released && Cs.t >= Cs.release) { Cs.released = true; try { release(Cs); } catch (e) { console.warn("combat: release", e); } }
      if (Cs.released && Cs.t >= Cs.release + Cs.channel) {
        CAST.delete(k);
        if (Cs.A.kind === "pip") { if (Cs.loop && C.game?.special?.anim === Cs.act) C.game.endSpecial?.(); }
        else { const n = Cs.A.ref; if (Cs.act && n?.act === Cs.act) want(n, "stand", true); if (Cs.held && n?.__combatHold) { n.__combatHold.on = false; n.__combatHold = null; } if (Cs.made) C.actors.delete(Cs.A.id); }
        emit("combat.castEnd", { by: k, ability: Cs.ab.id });
      }
    }
    for (const [k, L] of MODS) { for (const m of L) m.t -= dt; const keep = L.filter((m) => m.t > 0); if (keep.length) MODS.set(k, keep); else MODS.delete(k); }
    for (const [k, S] of STATUS) {
      for (const [st, q] of Object.entries(S)) {
        q.t -= dt;
        if (st === "burn") {
          q.acc += dt;
          const A = k === "pip" ? pipActor() : C.actors.get(k);
          while (q.acc >= 0.5 && A) {
            q.acc -= 0.5;
            const core = coreOf(A, A.kind === "pip" ? { armour: 0 } : A.core ?? {}), dmg = r2(V.Scales?.damage ? V.Scales.damage({ power: 0.1, types: ["fire"] }, { armor: 0, resist: core.resist ?? {} }) : 1);
            if (dmg > 0) { if (A.kind === "pip") { if (damageOn()) C.game?.pc?.damage?.(dmg); } else if (A.onHurt) { try { A.onHurt(dmg, { by: q.by, v: "burn" }); } catch { /* */ } } else { A.hp = Math.max(0, A.hp - dmg); if (A.hp <= 0) ko(A); } }
            q.dealt = r2((q.dealt ?? 0) + dmg); const p = posOf(A); if (p) { num(p.x, p.y, p.z + 30, dmg, "burn"); puff(p, "embers", 2); }
            emit("combat.burn", { target: k, dmg, total: q.dealt });
          }
        }
        if (q.t <= 0) delete S[st];
      }
      if (!Object.keys(S).length) STATUS.delete(k);
    }
    // a little mana back over time, once anyone has spent some (Pip's stays hidden in the HUD)
    if (C.manaUsed) { const pc = C.game?.pc; if (pc && pc.mp < (pc.stats?.mpMax ?? 50)) pc.mp = Math.min(pc.stats?.mpMax ?? 50, pc.mp + dt); for (const [k, v] of MANA) MANA.set(k, v + dt); }
  }
  const statusOf = (k) => ({ ...(STATUS.get(k) ?? {}) });
  const cooldowns = (k) => Object.fromEntries([...(CDS.get(k) ?? new Map())].map(([g2, t]) => [g2, Math.max(0, r2(t - CLOCK))]));

  // ============================================================================================== the overlay data
  // everything the overlays draw, in the world's coordinates (the arena keeps one a frame in its ring buffer)
  function snapshot() {
    const out = { f: C.frame, hit: [], hurt: [], actors: [], projs: [], nums: [], timeline: C.lastTL ? { ...C.lastTL } : null, mode: mode(), damage: damageOn() };
    for (const s of C.swings) { const age = C.frame - s.f; if (age > SWING_FRAMES) continue; out.hit.push({ by: s.by, name: s.name, age, shape: s.P.shape, polys: shapePoly(s.P), band: s.P.band, auto: Boolean(s.P.auto), c: s.P.c }); }
    for (const A of C.actors.values()) {
      const o = posOf(A); if (!o) continue; const S = statesOf(A), H = A.hurt ?? hurtOf(A);
      out.hurt.push({ id: A.id, caps: H.caps.map((c) => [c.a.x, c.a.y, c.a.z, c.b.x, c.b.y, c.b.z, c.r, c.part]), ...S });
      out.actors.push({ id: A.id, label: A.label, x: o.x, y: o.y, z: o.z, head: (A.kind === "pip" ? 46 : (A.ref.head ?? 44) + 4), hp: hpOf(A), hpMax: hpMaxOf(A), ...S, beh: A.beh ? A.beh.id + ": " + A.beh.st : null, move: A.mv?.id ?? null, flash: A.flash > 0 });
    }
    for (const p of C.projs) out.projs.push({ x: p.x, y: p.y, z: p.z, r: p.doc.radius ?? 4, by: p.by });
    for (const q of C.tracked) out.projs.push({ x: q.a.x, y: q.a.y, z: q.a.z ?? 19, r: 5, by: q.by, tracked: true });
    for (const q of C.nums) { const age = C.frame - q.f; if (age < 45) out.nums.push({ ...q, age }); }
    return out;
  }
  // the snapshot in a view's pixels: toScreen(x, y, z) → { x, y }
  function project(S, toScreen) {
    if (!S || !toScreen) return null;
    const P = (x, y, z = 0) => { const s = toScreen(x, y, z); return [s.x, s.y]; };
    const k = (() => { const a = toScreen(0, 0, 0), b = toScreen(10, 0, 0); return Math.abs(b.x - a.x) / 10 || 1; })();
    return { k, f: S.f, mode: S.mode, damage: S.damage, timeline: S.timeline,
      hit: S.hit.map((h) => ({ ...h, polys: h.polys.map((L) => L.map(([x, y]) => P(x, y, h.band?.[0] ?? 0))), top: h.polys.map((L) => L.map(([x, y]) => P(x, y, h.band?.[1] ?? 0))) })),
      hurt: S.hurt.map((h) => ({ ...h, caps: h.caps.map(([ax, ay, az, bx, by, bz, r, part]) => ({ a: P(ax, ay, az), b: P(bx, by, bz), r: r * k, part })) })),
      actors: S.actors.map((a) => { const g = P(a.x, a.y, a.z ?? 0); return { ...a, sx: g[0], sy: g[1], hy: P(a.x, a.y, (a.z ?? 0) + a.head)[1] }; }),
      projs: S.projs.map((p) => { const g = P(p.x, p.y, p.z); return { ...p, sx: g[0], sy: g[1], r: p.r * k }; }),
      nums: S.nums.map((q) => { const g = P(q.x, q.y, (q.z ?? 20) + q.age * 0.5); return { ...q, sx: g[0], sy: g[1] }; }) };
  }

  // ============================================================================================== drawing the overlays
  // ONE painter for the game's debug overlay and the Test Arena's layers: on = a Set of layer ids ("boxes" hitboxes and
  // area shapes, "hurt" hurtboxes and i-frame flashes, "states" the state words, "numbers", "timeline"); o = { pulse
  // (s), avoid: [{ x, y, w, h }] (speech bubbles: the labels keep clear of them), bottom (the timeline's baseline) }
  const COL = { pip: "#ff5a4a", npc: "#ffb347", hurt: "#5ad1ff", parry: "#ffd27a", iframe: "#ffffff", armour: "#c49ad8", block: "#8ab070", ink: "#1d1630", text: "#fff4dc",
    startup: "#6f7fa8", active: "#ff5a4a", recovery: "#4a5068", cancel: "#7ee38b" };
  function placer(avoid = []) {
    const used = avoid.map((r) => ({ ...r }));
    const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    // the nearest clear spot for a w × h label wanting (x, y) as its centre-bottom: down first (away from bubbles above
    // heads), then up, then to the sides
    return (x, y, w, h) => {
      const at = (dx, dy) => ({ x: x - w / 2 + dx, y: y - h + dy, w, h });
      const tries = [[0, 0]]; for (let s = 1; s <= 8; s++) tries.push([0, s * (h + 2)], [0, -s * (h + 2)], [s * 10, 0], [-s * 10, 0], [s * 10, s * (h + 2)], [-s * 10, s * (h + 2)]);
      for (const [dx, dy] of tries) { const r = at(dx, dy); if (!used.some((u) => hit(r, u))) { used.push(r); return r; } }
      const r = at(0, 0); used.push(r); return r;
    };
  }
  function label(g, place, x, y, t, col = COL.text, small = false) {
    g.font = (small ? "10px" : "11px") + " ui-monospace, Consolas, monospace"; const w = g.measureText(t).width + 6, h = small ? 12 : 14, r = place(x, y, w, h);
    g.fillStyle = "rgba(29,22,48,.8)"; g.fillRect(r.x, r.y, r.w, r.h); g.fillStyle = col; g.fillText(t, r.x + 3, r.y + h - 3); return r;
  }
  function draw(g, PS, on, o = {}) {
    if (!PS) return;
    const pulse = o.pulse ?? 0, place = o.place ?? placer(o.avoid ?? []);
    g.save(); g.lineJoin = "round"; g.lineCap = "round";
    // hurtboxes (and the i-frame flash: at most 2.5 a second, O113)
    if (on.has("hurt")) for (const h of PS.hurt) {
      const flashOn = h.iframes && Math.sin(pulse * Math.PI * 5) > 0;
      const col = h.parry ? COL.parry : h.iframes ? COL.iframe : h.armour != null || h.superArmour ? COL.armour : COL.hurt;
      g.globalAlpha = h.iframes ? (flashOn ? 0.34 : 0.1) : 0.14; g.strokeStyle = col;
      for (const c of h.caps) { g.lineWidth = Math.max(2, c.r * 2); g.beginPath(); g.moveTo(c.a[0], c.a[1]); g.lineTo(c.b[0], c.b[1]); g.stroke(); }
      g.globalAlpha = h.iframes ? (flashOn ? 1 : 0.45) : 0.8; g.lineWidth = 1.5;
      for (const c of h.caps) { g.beginPath(); g.moveTo(c.a[0], c.a[1]); g.lineTo(c.b[0], c.b[1]); g.stroke(); if (c.part === "head") { g.beginPath(); g.arc(c.a[0], c.a[1], Math.max(2, c.r), 0, Math.PI * 2); g.stroke(); } }
      g.globalAlpha = 1;
    }
    // hitboxes and area shapes (the ground outline, its top at the band's height, a post between)
    if (on.has("boxes")) for (const h of PS.hit) {
      const a = Math.max(0, 1 - h.age / SWING_FRAMES), col = h.by === "pip" ? COL.pip : COL.npc;
      g.strokeStyle = col; g.lineWidth = 2; g.globalAlpha = 0.35 + a * 0.65;
      for (const L of h.polys) { g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
      g.globalAlpha = a * 0.22; g.fillStyle = col; for (const L of h.polys) { g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill(); }
      if (!h.auto) { g.globalAlpha = 0.3 + a * 0.4; g.setLineDash([3, 3]); g.lineWidth = 1; for (const L of h.top) { g.beginPath(); L.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } g.setLineDash([]); }
      g.globalAlpha = 1;
    }
    if (on.has("boxes")) for (const p of PS.projs) { g.strokeStyle = p.by === "pip" ? COL.pip : COL.npc; g.lineWidth = 2; g.beginPath(); g.arc(p.sx, p.sy, Math.max(3, p.r), 0, Math.PI * 2); g.stroke(); }
    // the states over each actor
    if (on.has("states")) for (const a of PS.actors) {
      const words = [a.ko ? "dazed" : null, a.parry ? "PARRY" : null, a.iframes && !a.ko ? "i-frames" : null, a.armour != null ? "armour ×" + a.armour : null, a.superArmour ? "super-armour" : null, a.block ? "block" : null, a.hitstun && !a.ko ? "hitstun" : null, a.beh, a.move && !a.ko ? short(a.move) : null].filter(Boolean);
      if (a.hpMax && (a.id !== "pip" || PS.damage)) { const w = 34, f = clamp(a.hp / a.hpMax, 0, 1); const r = place(a.sx, a.hy - 2, w + 2, 6); g.fillStyle = "rgba(29,22,48,.8)"; g.fillRect(r.x, r.y, w + 2, 6); g.fillStyle = f < 0.35 ? "#d06a5a" : "#8ab070"; g.fillRect(r.x + 1, r.y + 1, w * f, 4); }
      if (words.length) label(g, place, a.sx, a.hy - 8, nice(a.id) + ": " + words.join(" · "), a.parry ? COL.parry : a.iframes ? COL.iframe : COL.text, true);
    }
    if (on.has("numbers")) for (const q of PS.nums) { g.globalAlpha = Math.max(0, 1 - q.age / 45); g.font = "bold 13px ui-monospace, Consolas, monospace"; const t = String(q.dmg), r = place(q.sx, q.sy, g.measureText(t).width + 2, 14); g.lineWidth = 3; g.strokeStyle = COL.ink; g.strokeText(t, r.x, r.y + 12); g.fillStyle = q.kind === "miss" ? "#c3b4ff" : q.kind === "block" ? COL.block : "#fff"; g.fillText(t, r.x, r.y + 12); g.globalAlpha = 1; }
    if (on.has("timeline") && PS.timeline) { const W0 = o.width ?? 280; drawTimeline(g, PS.timeline, o.right != null ? o.right - W0 - 6 : o.x ?? 10, o.top != null ? o.top + 18 : (o.bottom ?? g.canvas.height / (o.dpr ?? 1)) - 40, W0); }
    g.restore();
  }
  // the frame-data timeline: one block a frame (its width its time), startup / active / recovery, the i-frames, parry,
  // armour and cancel windows under it, the playhead where the move is now
  function drawTimeline(g, T, x, y, W) {
    const tot = Math.max(1, T.total), sx = (ms) => x + (ms / tot) * W;
    g.fillStyle = "rgba(29,22,48,.86)"; g.fillRect(x - 6, y - 18, W + 12, 64);
    g.font = "11px ui-monospace, Consolas, monospace"; g.fillStyle = COL.text;
    const act = T.frames.filter((f) => f.kind === "active").length, iff = T.frames.reduce((s, f) => s + (f.iframes ? f.d : 0), 0);
    g.fillText(`${T.label ?? T.name} · ${T.frames.length} f · ${Math.round(tot)} ms${act ? " · active " + act : ""}${iff ? " · i-frames " + iff + " ms" : ""}${T.done ? " (done)" : ""}`, x, y - 6);
    let t = 0;
    for (const f of T.frames) {
      const a = sx(t), b = sx(t + f.d);
      g.fillStyle = COL[f.kind] ?? COL.recovery; g.fillRect(a, y, Math.max(1, b - a - 1), 12);
      if (f.iframes) { g.fillStyle = COL.iframe; g.fillRect(a, y + 14, Math.max(1, b - a - 1), 3); }
      if (f.parry) { g.fillStyle = COL.parry; g.fillRect(a, y + 18, Math.max(1, b - a - 1), 3); }
      if (f.armour) { g.fillStyle = COL.armour; g.fillRect(a, y + 18, Math.max(1, b - a - 1), 3); }
      if (f.cancel) { g.fillStyle = COL.cancel; g.fillRect(a, y + 22, Math.max(1, b - a - 1), 3); }
      t += f.d;
    }
    const px = sx(T.at); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(px, y - 2); g.lineTo(px, y + 27); g.stroke();
    // the key: what each colour means
    g.font = "10px ui-monospace, Consolas, monospace"; let lx = x;
    for (const [k, t] of [["startup", "startup"], ["active", "active"], ["recovery", "recovery"], ["iframe", "i-frames"], ["parry", "parry"], ["cancel", "cancel"]]) { g.fillStyle = COL[k]; g.fillRect(lx, y + 33, 7, 7); g.fillStyle = COL.text; g.fillText(t, lx + 9, y + 40); lx += g.measureText(t).width + 16; }
  }
  // the game's debug overlay (dev: `combat on`): a canvas over the stage, the stage's CSS pixels (the bubbles' too)
  const LAYERS_ALL = new Set(["boxes", "hurt", "states", "numbers", "timeline"]);
  function paint() {
    const g = C.game; if (!g || !overlayOn()) return;
    const ov = g.overlay; if (!ov) return;
    let cv = C.canvas; if (!cv || !cv.isConnected) { cv = root.document.createElement("canvas"); cv.className = "combat-debug"; cv.setAttribute("aria-hidden", "true"); cv.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:4"; ov.prepend(cv); C.canvas = cv; }
    cv.hidden = false;
    const W = ov.clientWidth, H = ov.clientHeight, dpr = root.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const PS = project(snapshot(), (a, b, c) => g.renderer?.toScreen?.(a, b, c, { w: W, h: H }) ?? { x: 0, y: 0 });
    const avoid = (g.ui?.rects?.() ?? []).map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h }));
    const Wt = Math.min(300, W - 24); draw(x, PS, LAYERS_ALL, { pulse: now() / 1000, avoid: [...avoid, { x: W - Wt - 18, y: 34, w: Wt + 12, h: 86 }], top: 34, right: W - 6, width: Wt });
    const st = `combat ${mode()} · damage ${damageOn() ? "on" : "off (O70)"} · ${C.budget.actors} actors · ${C.budget.projs} shots · ${C.budget.ms.toFixed(3)} ms`;
    x.font = "10px ui-monospace, Consolas, monospace"; const sw = x.measureText(st).width; x.fillStyle = "rgba(29,22,48,.7)"; x.fillRect(W - sw - 16, 104, sw + 10, 14); x.fillStyle = "rgba(255,244,220,.9)"; x.fillText(st, W - sw - 11, 114);
  }

  // ============================================================================================== the frame-data editor (C41)
  // geometry(o): one frame of an action as the runtime sees it, for the editor's overlay: the hurtboxes from the rig's
  // skeleton (or the frame's own), the joints hitboxes attach to, and every hitbox in force placed in the world with its
  // ground outline: the same place(), hurtOf(), statesOf() and shapePoly() the game's overlay draws from.
  //   o = { act (an action: frames with p, d, box), i, pose (the frame's full pose), poseKey, x, y, z, dir, scale, tipLen }
  //   → { caps, joints, hits: [{ id, k, hb, P, polys }], states, box }
  function geometry(o = {}) {
    const a = o.act, i = Math.max(0, Math.min(o.i ?? 0, (a?.frames?.length ?? 1) - 1));
    const A = { id: "ed", kind: "npc", ref: { x: o.x ?? 0, y: o.y ?? 0, z: o.z ?? 0, dir: o.dir ?? "S", head: 44 }, scale: o.scale ?? 1, tipLen: o.tipLen, pose: o.pose ?? a?.frames?.[i]?.p ?? STAND_P(), poseKey: o.poseKey ?? null, mv: a ? { act: a, i } : null, hitstun: 0, ko: null };
    const H = hurtOf(A), b = a ? boxAt(a, i) : null, pos = posOf(A);
    const hits = (b?.hit ?? []).map((hb, k) => { const P = place(pos, hb, H.joints); return { id: hb.id ?? "h" + k, k, hb, P, polys: shapePoly(P) }; });
    return { caps: H.caps, joints: H.joints, hits, states: statesOf(A), box: b };
  }
  // simulate(o): one exchange with no game, for the editor's stage preview. "me" plays the action being edited; in front
  // stands a target: a thing (the dummy: a point the game's own rule hits, with a target profile's HP and armour) or a
  // fighter with hurtboxes, which may swing its own move, started so it lands on a chosen frame (to try a parry or a
  // dodge). The game's own functions decide everything (place, touches, inShape, resolve, react: the hit-stop, the
  // recoil, the knockback, the hurt reactions); C.sim keeps it out of the world (no words, sounds, numbers or events).
  // Fixed steps (1/60 s), so the same input always gives the same ticks.
  //   o = { me: { doc, x, y, dir, hp, core, scale, tipLen, start, auto: { i, hb } (the automatic hitbox), harmless (its hits drawn, never landing) }, foe: { thing, doc | act, x, y, dir, hp, core, start (s), scale },
  //   dt, tail (s after both end), max (s) } → { dt, until, ticks: [{ t, me, foe, ev }], events, totals }
  function simulate(o = {}) {
    const docs = [o.me?.doc, o.foe?.doc, ...(o.docs ?? [])].filter(Boolean);   // (C117: o.docs, the riposte a counter plays)
    const look = (id) => docs.find((d) => d.id === id) ?? actionOf(id) ?? V.Actions?.get?.(id) ?? CM().actions?.[id] ?? null;
    const dt = o.dt ?? 1 / 60, key = "sim" + (++C.simN) + "|";
    const mk = (id, s) => ({ id, kind: "npc", ref: { id, x: s.x ?? 0, y: s.y ?? 0, z: 0, dir: s.dir ?? "E", head: 44 * (s.scale ?? 1), act: "stand", actT: 0 }, hp: s.hp ?? 100, hpMax: s.hp ?? 100, core: s.core ?? null, team: id, hittable: true,
      mv: null, hitstun: 0, hitstop: 0, kb: null, ko: null, beh: null, busyT: 0, flash: 0, lastHit: null, label: s.label ?? id, look, lookKey: key + id + "|", scale: s.scale ?? 1, tipLen: s.tipLen,
      start: Math.max(0, s.start ?? 0), act: s.doc?.id ?? s.act ?? null, then: s.then ?? null, thing: Boolean(s.thing), begun: false, placed: [], auto: s.auto ?? null, harmless: Boolean(s.harmless) });
    const me = mk("me", o.me ?? {}), foe = o.foe ? mk("foe", o.foe) : null, all = [me, foe].filter(Boolean);
    const lenOf = (A) => (A.act ? msOf(look(A.act)) / 1000 : 0);
    const until = Math.min(o.max ?? 6, Math.max(...all.map((A) => A.start + lenOf(A))) + (o.tail ?? 0.4));
    const out = { dt, until, ticks: [], events: [] };
    const snap = (A) => {
      const p = posOf(A); if (A.thing) return { id: A.id, thing: true, x: r2(p.x), y: r2(p.y), z: 0, dir: p.dir, hp: r2(A.hp), hpMax: A.hpMax, flash: A.flash > 0 };
      return { id: A.id, x: r2(p.x), y: r2(p.y), z: p.z, dir: p.dir, act: A.ref.act, i: A.mv?.i ?? -1, t: r2(A.ref.actT), hp: r2(A.hp), hpMax: A.hpMax, ...statesOf(A), hitstop: A.hitstop > 0, flash: A.flash > 0,
        caps: (A.hurt?.caps ?? []).map((c) => [r2(c.a.x), r2(c.a.y), r2(c.a.z), r2(c.b.x), r2(c.b.y), r2(c.b.z), r2(c.r), c.part]),
        hits: A.placed.map((P) => ({ id: P.id, shape: P.shape, polys: shapePoly(P), band: P.band, c: { x: r2(P.c.x), y: r2(P.c.y) } })) };
    };
    C.sim = true;
    try {
      for (let k = 0; k * dt <= until + 1e-9; k++) {
        const t = k * dt, ev = []; C.simT = t;   // (C117: the counters' clock)
        for (const A of all) {
          A.placed = []; if (A.thing) continue;
          if (A.act && !A.begun) { if (t + 1e-9 >= A.start) { A.begun = true; A.ref.act = A.act; A.ref.actT = 0; } }
          else if (A.hitstop > 0) A.hitstop -= dt; else A.ref.actT += dt;
          if (A.hitstun > 0) A.hitstun -= dt; if (A.flash > 0) A.flash -= dt;
          if (A.kb) { const q = Math.min(dt, A.kb.t); A.ref.x += A.kb.vx * q; A.ref.y += A.kb.vy * q; A.kb.t -= dt; if (A.kb.t <= 0) A.kb = null; }
          tickKo(A, dt);
          A.hurt = hurtOf(A); A.joints = A.hurt.joints;
        }
        for (const A of all) if (!A.thing && A.begun) simStep(A, all.find((B) => B !== A) ?? null, ev, look);
        for (const A of all) { const th = A.then; if (!th || A.thenDone) continue; if (A.counter && !A.counterSeen) { A.counterSeen = true; ev.push({ kind: "counterOpen", by: A.id, into: A.counter.into, window: A.counter.window ?? 300, v: A.counter.kind }); } if (A.counter && t + 1e-9 >= A.counter.at + (th.delay ?? 0.1)) { if (t > A.counter.until) { A.counter = null; continue; } A.thenDone = true; startCounter(A); A.ref.act = A.counterHit.act; A.ref.actT = 0; A.mv = null; ev.push({ kind: "counter", by: A.id, into: A.ref.act }); } }   // (C117: the counter pressed (th.delay s after it opens) plays the riposte)
        for (const e of ev) out.events.push({ ...e, t: r2(t), tick: k });
        out.ticks.push({ t: r2(t), me: snap(me), foe: foe ? snap(foe) : null, ev });
      }
    } finally { C.sim = false; }
    const H = out.events.filter((e) => e.kind === "hit");
    out.totals = { hits: H.filter((e) => e.by === "me" && e.v !== "dodged").length, dmg: r2(H.filter((e) => e.by === "me").reduce((s, e) => s + (+e.dmg || 0), 0)), parried: H.filter((e) => e.v === "parried").length, dodged: H.filter((e) => e.v === "dodged").length, me: { hp: r2(me.hp) }, foe: foe ? { hp: r2(foe.hp) } : null };
    return out;
  }
  // one tick of a simulated fighter's move: the game's stepMoves and strikeWith, against the one target in front
  function simStep(A, T, ev, look) {
    const a = look(A.ref.act);
    if (!a?.frames?.length) { A.mv = null; return; }
    if (!a.loop && A.ref.actT * 1000 >= msOf(a)) { A.ref.act = "stand"; A.ref.actT = 0; A.mv = null; return; }   // (done: back to standing, as the cast does)
    const i = frameIndexAt(a, A.ref.actT);
    if (!A.mv || A.mv.id !== A.ref.act || i < A.mv.i) A.mv = { id: A.ref.act, act: a, i: -1, t: 0, groups: new Map(), hits: 0, onHit: false };
    const M = A.mv;
    for (let j = M.i + 1; j <= i; j++) { const b = a.frames[j]?.box; if (b && typeof b === "object") { if (b.move) moveBy(A, b.move[0], b.move[1]); for (const e of b.fx ?? []) ev.push({ kind: "fx", by: A.id, fx: e.kind, f: j }); if (b.spawn) ev.push({ kind: "spawn", by: A.id, proj: b.spawn.proj, f: j }); } }
    M.i = i;
    const box = boxAt(a, i), list = box?.hit?.length ? box.hit : A.auto && A.auto.i === i && A.ref.act === A.act ? [A.auto.hb] : null;   // (auto: the move's own circle on its active frame, as the game gives a move with no hitboxes)
    if (!list || A.hitstop > 0 || !T) return;
    const pos = posOf(A);
    list.forEach((hb, k) => {
      const g = hb.group ?? hb.id ?? "h" + k, seen = M.groups.get(g) ?? M.groups.set(g, new Set()).get(g);
      if ((hb.maxTargets ?? 1) - seen.size <= 0) return;   // (as strikeWith: a group that has hit all it may is no longer tested, nor drawn)
      const P = place(pos, hb, A.joints); P.id = hb.id ?? "h" + k; A.placed.push(P);
      if (seen.has(T.id) || !T.hittable || A.harmless) return;   // (harmless: drawn, never landing: a defence test)
      let r = null, part = null;
      if (T.thing) { if (bandHit(P, 0, 40) && inShape(P, T.ref.x, T.ref.y, 4)) r = thingHit(hb, T); }
      else { part = touches(P, (T.hurt ?? hurtOf(T)).caps); if (part) { const hbc = boosted(A, hb, M.id); r = resolve(A, hbc, T, { part, move: M.id }); if (r && hbc !== hb) { ev.push({ kind: "riposte", by: A.id, f: i, dmg: r.dmg ?? 0, v: r.v }); counterLanded(A, r); } } }   // (C117: a riposte's bonus)
      if (!r) return;
      seen.add(T.id); if (r.v !== "dodged") { M.hits++; M.onHit = true; }
      ev.push({ kind: "hit", by: A.id, target: T.id, v: r.v, dmg: r.dmg ?? 0, part, f: i, hb: P.id, move: M.id });
    });
  }
  // a simulated thing (the dummy) hit: the damage on the scales with its target profile's armour
  function thingHit(hb, T) {
    const Sc = V.Scales, pow = hb.damage ?? 1;
    const dmg = r2(Sc?.damage ? Sc.damage({ power: pow, types: hb.types ?? ["blunt"], mix: hb.mix }, { armor: T.core?.armour ?? 0, resist: T.core?.resist ?? {} }) : pow * 10);
    T.hp = Math.max(0, T.hp - dmg); T.flash = 0.09; T.lastHit = { v: "hit", dmg }; return { v: "hit", dmg };
  }

  // ============================================================================================== install
  function install(game) {
    C.game = game; registerActions(); pipActor();
    try { V.Classes?.install?.(game); } catch (e) { console.warn("classes: install", e); }   // (C43: classes, traits, the special key's ability)
    const H = Pip()?.Controller?.hooks; if (H) { H.query = query; H.moves = movesHook; }   // (C42: the chains he swings come from the move sets)
    game.combat = API;
    return API;
  }

  // ============================================================================================== the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err, dim }) => {
    cmd("combat", { help: "combat [on | off | status | runtime on|shadow|off | damage on|off | spar [dummy|pip] [who] | guard [who] | flee [who] | stop [who] | parry | play <action> [who] | why | moveset docs|legacy | budget] — the combat runtime (creator C39)",
      more: "combat on shows the hitboxes, hurtboxes, i-frames, states, numbers and the frame-data timeline · combat spar: GrandPip spars at the dummy (spar pip: with Pip) · combat parry: Pip's parry (cb_pip_parry)",
      run(a) {
        const sub = a[0] ?? "status", g = C.game;
        if (sub === "on" || sub === "off") { overlay(sub === "on"); return [ok("the combat overlay: " + sub)]; }
        if (sub === "runtime") { if (a[1]) setMode(a[1]); const s = C.shadow; return [ok(`the runtime: ${mode()} (off | shadow | on) · shadow runs ${s.n}, the same ${s.same}, different ${s.diff}`)]; }
        if (sub === "damage") { if (a[1]) setDamage(a[1] === "on"); return [ok("combat damage on Pip: " + (damageOn() ? "on" : "off (O70: the game's default)"))]; }
        if (sub === "spar") { const tgt = a[1] === "pip" ? "pip" : a[1] ?? "dummy1", who = a[2] ?? "grandpip", n = npcOf(who); if (!n) return [err("no " + who)]; const t = tgt === "pip" ? g.pc : g.world.get(tgt); if (t) { n.x = t.x + 26; n.y = t.y + 4; } if (mode() !== "on") setMode("on", false); const r = behave(who, "spar", { target: tgt }); return [r.ok ? ok(`${who} spars ${tgt === "pip" ? "with Pip" : "at " + tgt}`) : err(r.msg)]; }
        if (sub === "guard" || sub === "flee") { const who = a[1] ?? "mom", n = npcOf(who); if (!n) return [err("no " + who)]; if (sub === "guard" && a[2] !== "there") { n.x = g.pc.x + 30; n.y = g.pc.y; } const r = behave(who, sub, { target: "pip" }); return [r.ok ? ok(`${who}: ${sub}`) : err(r.msg)]; }
        if (sub === "stop") { const ids = a[1] ? [npcOf(a[1])?.id ?? a[1]] : [...C.actors.values()].filter((A) => A.beh).map((A) => A.id); for (const id of ids) stop(id); return [ok("stopped: " + (ids.join(", ") || "nobody"))]; }
        if (sub === "parry") { const r = play("pip", "cb_pip_parry"); return [r.ok ? ok("Pip parries (a 160 ms window)") : err(r.msg)]; }
        if (sub === "play") { const r = play(a[2] ?? "pip", a[1]); return [r.ok ? ok(`${a[2] ?? "pip"} plays ${a[1]} (${r.s?.toFixed?.(2) ?? "?"} s)`) : err(r.msg)]; }
        if (sub === "why") { const R = movesFor(g.pc); return [ok(`move set: ${R.set ?? "(none)"} (${R.rule ?? "no rule"}) for ${R.item ? R.item.name + " (" + [R.item.cat ? "cat " + R.item.cat : null, "type " + R.item.type].filter(Boolean).join(", ") + ")" : "an empty hand"} · the ${driver() === "legacy" ? "old tables (legacy)" : "documents"} drive`), ...R.chain.filter((q) => q.matched || q.shadowed || q.adds).map((q) => (q.matched ? ok : dim)(`  ${q.level}: ${q.match}${q.who ? " (who " + q.who + ")" : ""}${q.class ? " (class " + q.class + ")" : ""} → ${q.set ?? "+" + Object.keys(q.acts ?? {}).join(",")}  ${q.matched ? "✓ wins" : q.shadowed ? "(shadowed: " + q.why.replace(/^matches too, but /, "") + ")" : "· adds"}`)), dim(`  (${R.chain.filter((q) => !q.matched && !q.shadowed && !q.adds).length} other rules don't match this hand)`), dim("  stand " + (R.moves?.stand ?? []).join(" › ") + " · run " + (R.moves?.run ?? "-") + " · air " + [].concat(R.moves?.air ?? []).join(" › ")), ...R.problems.map((t) => err("  " + t))]; }
        if (sub === "moveset") { if (a[1] === "legacy" || a[1] === "docs") setDriver(a[1]); return [ok("the moves come from: " + (driver() === "legacy" ? "the old tables (legacy)" : "the move-set documents") + (liveSets() ? " · the editor's live edits are on (dev)" : ""))]; }
        if (sub === "budget") return [ok(`${C.budget.actors} actors (≤ ${BUDGET.actors}) · ${C.budget.projs} shots (≤ ${BUDGET.projectiles}) · ${C.budget.ms.toFixed(3)} ms a frame, ${C.budget.max.toFixed(3)} at most (≤ ${BUDGET.ms})`)];
        const s = C.shadow;
        return [ok(`runtime ${mode()} · damage ${damageOn() ? "on" : "off"} · overlay ${overlayOn() ? "on" : "off"}`), ...[...C.actors.values()].map((A) => dim(`  ${A.id}: ${Math.round(hpOf(A))}/${hpMaxOf(A)} HP${A.beh ? " · " + A.beh.id + " (" + A.beh.st + ")" : ""}${A.ko ? " · dazed" : ""}${A.mv ? " · " + A.mv.id + " f" + (A.mv.i + 1) : ""}`)), dim(`  shadow: ${s.n} runs, ${s.diff} different`)];
      } });
  });

  const API = {
    install, tick, paint, cancel, steer, mode, setMode, damageOn, setDamage, overlay, actor, actors: () => [...C.actors.values()], removeActor, play, swing, behave, stop, resolve, query, shot, track,
    cast, canCast, abilityOf, abilities: ABS, statusOf, addStatus, modMult, modAdd, cooldowns, coreOf, manaOf: (k) => manaOf(k, C.actors.get(k)), casting: (k) => (CAST.get(k) ? { ability: CAST.get(k).ab.id, t: CAST.get(k).t, released: CAST.get(k).released } : null),   // (C43)
    hurtOf, frameData, framesOf, geometry, simulate, timeline: () => C.lastTL, snapshot, project, draw, drawTimeline, placer, movesFor, why, whyFor, resolveSet, itemCtxOf, chainsOf, catOf, ensureAtk, player, driver, setDriver, setLive, liveSets, sets: SETS, bindings: BINDS, BUFFER: BUF, on, emit,
    get shadow() { return C.shadow; }, get budget() { return { ...C.budget, limits: BUDGET }; }, BUDGET, SHAPES, shapePoly, inShape, place, basis, touches, actionOf, boxAt,
    stats: () => ({ frame: C.frame, mode: mode(), damage: damageOn(), actors: C.actors.size, projs: C.projs.length, tracked: C.tracked.length, swings: C.swings.length, shadow: { ...C.shadow, log: C.shadow.log.slice(-5) }, budget: { ...C.budget } }),
    _C: C,
  };
  V.Combat = API;
})(typeof window !== "undefined" ? window : globalThis);
