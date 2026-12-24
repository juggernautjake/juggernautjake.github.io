// Pip's Homestead: the core verbs on heavy things (creator PLAN §26.4's wave A1, phase C40 step 40.3): PUSH and PULL. A
// piece marked movable in the map editor (its `movable: { mass }` block, or its asset's meta) slides across the floor
// when Pip walks into it, or follows him when he grabs it with E and backs away. That is what solves C38's weight-plate
// puzzles for real: a crate (45 wt) pushed onto a big plate (40 wt) holds it down (Village.Mech reads the crate where it
// is now).
//   · Walk into it: after a moment leaning on it (0.12 s) he pushes, at a speed set by its weight; walk away to stop.
//   · E on it ("Grab the crate"): he takes hold; push or pull along the side he grabbed (sideways does nothing); E, jump,
//     attack or Special let go. Too heavy for him (more than strength × 70 wt, the scales' canPush: 210 wt for Pip's 3)
//     and he strains at it ("It won't budge!"), the strain fail.
//   · Collision: a moved piece never goes into a wall, another piece, someone standing there or out of its room (so it
//     can't block a doorway); pulling always brings it back out of a corner, so no push softlocks him (§40 acceptance).
//   · It stays where he left it: saved per building, localStorage "pip-building-moved:<building>" (":test" in test
//     play); the dev console's "verbs reset" puts everything back.
//   · Both styles draw the piece where it is (the house draws each standing piece at it.x, it.y every frame); the nav
//     rects move with it (the family walks round it) and the E spot is worked out again.
//   · The bash (controller.js HOOKS.shove) shoves a movable piece in front of him 12 px.
//   · DRAG (C40.3, the rest of the heavy verbs): a piece marked `movable: { drag: true }` (a sack, a rug roll) is dragged,
//     not pushed: E takes it by the neck and he walks off any way he likes with it trailing behind him (× 0.85 his pull
//     speed); it stops him where it can't follow (a doorway too narrow, a wall).
//   · THE HEAVY LIFT: `movable: { lift: true }` and no heavier than he can carry (the scales' canCarry: strength × 20 =
//     60 wt for Pip) — E lifts it (vb_lift_heavy), he carries it at × 0.55 his walk (vb_carry_heavy; no running, no
//     jumping, J: "Too heavy to throw!"), E sets it down in front of him where there's room (vb_set_down_heavy). Too
//     heavy for him: the strain fail. (Whether a crate, 45 wt, should be liftable is the owner's open question: only
//     what's marked lift is.)
//   · THE OBJECT KICK: a kick (the fist combo's third hit, the slide, the flying kick) that lands on a movable piece of
//     at most 60 wt sends it skidding: 30 − mass × 0.4 px (at least 6) along the way he faces; heavier: a thunk.
//   Village.Verbs = { install(game, house, R), movables(), grab(id) / release(), state(), push(id, dx, dy), speedOf(mass),
//     reset(), on(type, fn), lift(id) / setDown(), carrying(), kick(id, v), options(ref) }   events: verb.grab,
//     verb.release, verb.move { id, x, y }, verb.strain, verb.blocked, verb.lift, verb.setDown, verb.kick
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Verbs) return;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
  };
  // ---- the numbers (scales §23: weight in wt, Pip's strength 3, push ≤ strength × 70)
  const N = {
    strength: 3,                 // Pip's (the scales' anchor); gear may raise it later
    carryK: 0.55,                // × his walk carrying something heavy (C40.3)
    dragK: 0.85,                 // × his pull speed dragging
    kickMax: 60, kickPx: (mass) => Math.max(6, 30 - mass * 0.4),   // the object kick: a piece of at most 60 wt skids this far
    lean: 0.12,                  // s walking into it before he pushes
    reach: 3.5,                  // px between his feet and its side that counts as touching
    speed: (mass) => Math.max(0.24, Math.min(0.55, 0.62 - mass / 380)),   // × his walk: a crate (45) ≈ 0.5, a water barrel (150) ≈ 0.24
    defaultMass: 45,
  };
  const speedOf = (mass) => { const can = V.Scales?.canPush ? V.Scales.canPush(N.strength, mass) : mass <= N.strength * 70; return can ? N.speed(mass) : 0; };
  const canCarry = (mass) => (V.Scales?.canCarry ? V.Scales.canCarry(N.strength, mass) : mass <= N.strength * 20);
  const G = { game: null, house: null, R: null, bid: "building", test: false, list: [], by: new Map(), grab: null, lean: null, carry: null, strainT: -9, ev: new Map(), last: null, dirty: false, saveT: 0 };
  const metaOf = (n) => V.Interior?.sprites?.["3d"]?.[n]?.meta ?? null;
  const saveKey = () => "pip-building-moved:" + G.bid + (G.test ? ":test" : "");
  const DV = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
  function on(type, fn) { (G.ev.get(type) ?? G.ev.set(type, new Set()).get(type)).add(fn); return () => G.ev.get(type)?.delete(fn); }
  function emit(type, d) { for (const fn of [...(G.ev.get(type) ?? []), ...(G.ev.get("*") ?? [])]) { try { fn(Object.assign({ type }, d)); } catch (e) { console.warn("verbs: " + type, e); } } }
  const sfx = (n, at, k) => { try { G.game?.audio?.sfx?.(n, Object.assign({}, at ?? {}, k != null ? { k } : {})); } catch { /* */ } };
  const say = (t, m = "neutral") => { try { G.game?.pc?.say?.(t, m); } catch { /* */ } };

  // ---- the movable pieces of the building being played
  function slotOf(fid) { const FL = G.house?.FLOORS ?? []; for (let i = 0; i < FL.length; i++) if (FL[i]?._src?.id === fid) return i; return -1; }
  function build() {
    G.list = []; G.by.clear();
    const doc = G.R?.doc, H = G.house; if (!doc || !H) return;
    const saved = ls.get(saveKey(), {}) ?? {};
    for (const f of doc.floors ?? []) {
      const s = slotOf(f.id); if (s < 0) continue;
      for (const o of f.objects ?? []) {
        const mm = metaOf(o.a)?.movable, mv = o.movable ?? mm; if (!mv || mv === false || mv.on === false) continue;
        const it = H.itemById?.(s, o.id); if (!it) continue;
        const mass = +(mv.mass ?? o.weight ?? metaOf(o.a)?.weight ?? N.defaultMass) || N.defaultMass;
        const m = { slot: s, fid: f.id, id: o.id, it, mass, pull: mv.pull !== false, drag: Boolean(mv.drag), lift: Boolean(mv.lift), label: o.label ?? mv.label ?? "it", home: { x: it.x, y: it.y }, rects: null, room: null };
        // (where it was left last time)
        const p = saved[f.id + "/" + o.id]; if (p && isFinite(p.x) && isFinite(p.y)) { it.x = p.x; it.y = p.y; }
        if (!it.use) it.use = "b:move:" + f.id + "/" + o.id;   // (E on it: grab; a piece with its own use keeps it, and is pushed by walking into it)
        G.list.push(m); G.by.set(f.id + "/" + o.id, m);
      }
    }
    // its footprint in the nav grid (the rects the house made for it, kept relative to it so they move with it)
    for (const m of G.list) {
      const nav = H.nav?.[m.slot]; if (!nav?.obstacles) continue;
      const mine = (id) => id === m.id || (typeof id === "string" && id.startsWith(m.id) && /^(p?\d+)$/.test(id.slice(m.id.length)));
      const at = m.home;
      m.rects = nav.obstacles().filter((r) => mine(r.id)).map((r) => ({ id: r.id, x0: r.x0 - at.x, y0: r.y0 - at.y, x1: r.x1 - at.x, y1: r.y1 - at.y }));
      if (!m.rects.length) { const w = 7; m.rects = [{ id: m.id, x0: -w, y0: -6, x1: w, y1: 0 }]; }
      m.room = H.roomAt?.(m.slot, at.x, at.y - 2)?.id ?? null;
      if (m.it.x !== at.x || m.it.y !== at.y) moveNav(m);
    }
  }
  const boxOf = (m, x = m.it.x, y = m.it.y) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of m.rects ?? []) { x0 = Math.min(x0, x + r.x0); y0 = Math.min(y0, y + r.y0); x1 = Math.max(x1, x + r.x1); y1 = Math.max(y1, y + r.y1); } return { x0, y0, x1, y1 }; };
  function moveNav(m) { const nav = G.house?.nav?.[m.slot]; if (!nav?.add) return; for (const r of m.rects ?? []) nav.add({ id: r.id, x0: m.it.x + r.x0, y0: m.it.y + r.y0, x1: m.it.x + r.x1, y1: m.it.y + r.y1 }); }
  // can it go to (x, y)? Not into a wall, another piece, someone, or out of its own room
  function free(m, x, y) {
    const H = G.house, nav = H.nav?.[m.slot]; if (!nav) return { ok: false, why: "no floor" };
    const ids = new Set((m.rects ?? []).map((r) => r.id)), e = 0.01;
    const rs = (m.rects ?? []).map((r) => ({ x0: x + r.x0, y0: y + r.y0, x1: x + r.x1, y1: y + r.y1 }));
    for (const o of nav.obstacles()) {
      if (ids.has(o.id)) continue;
      for (const r of rs) if (r.x0 < o.x1 - e && r.x1 > o.x0 + e && r.y0 < o.y1 - e && r.y1 > o.y0 + e) return { ok: false, why: "wall", by: o.id };
    }
    for (const [who, fo] of Object.entries(H.followers ?? {})) { if (!fo || fo.floor !== m.slot || fo.hide) continue; for (const r of rs) if (fo.x > r.x0 - 4 && fo.x < r.x1 + 4 && fo.y > r.y0 - 2 && fo.y < r.y1 + 2) return { ok: false, why: "someone", by: who }; }
    // (creator C30: a building's own people indoors are someone too: game.cast.bodies, shared/village-cast.js)
    for (const q of G.game?.cast?.bodies?.(m.slot) ?? []) for (const r of rs) if (q.x > r.x0 - 4 && q.x < r.x1 + 4 && q.y > r.y0 - 2 && q.y < r.y1 + 2) return { ok: false, why: "someone", by: q.id };
    if (m.room && H.roomAt) { const b = { x0: Math.min(...rs.map((r) => r.x0)), y0: Math.min(...rs.map((r) => r.y0)), x1: Math.max(...rs.map((r) => r.x1)), y1: Math.max(...rs.map((r) => r.y1)) }; for (const [px, py] of [[b.x0 + 0.5, b.y0 + 0.5], [b.x1 - 0.5, b.y0 + 0.5], [b.x0 + 0.5, b.y1 - 0.5], [b.x1 - 0.5, b.y1 - 0.5]]) if (H.roomAt(m.slot, px, py)?.id !== m.room) return { ok: false, why: "room" }; }
    return { ok: true };
  }
  // move it by (dx, dy), as far as it will go (each axis on its own: it slides along a wall)
  function push(ref, dx, dy) {
    const m = typeof ref === "string" ? G.by.get(ref) ?? G.list.find((q) => q.id === ref) : ref; if (!m) return null;
    let mx = 0, my = 0, why = null;
    // (each axis: all the way if it's clear, else as far as it goes in half-pixel steps, up to the obstacle)
    const far = (d, at) => { const r = at(d); if (r.ok) return [d, null]; const st = Math.sign(d) * 0.5; let got = 0; for (let k = 1; k * 0.5 < Math.abs(d) && k < 800; k++) { if (!at(st * k).ok) break; got = st * k; } return [got, r]; };
    if (dx) [mx, why] = far(dx, (d) => free(m, m.it.x + d, m.it.y));
    if (dy) { const [g, w] = far(dy, (d) => free(m, m.it.x + mx, m.it.y + d)); my = g; why = w ?? why; }
    if (mx || my) { m.it.x += mx; m.it.y += my; moveNav(m); G.dirty = true; m.moved = true; emit("verb.move", { id: m.id, x: m.it.x, y: m.it.y }); }
    return { moved: Math.hypot(mx, my), why };
  }
  function settle(m) {
    try { G.house?.forgetSpot?.(m.slot, m.id); } catch { /* */ }
    try { V.Damage?.debug?.reindex?.(); } catch { /* */ }
    save();
  }
  function save() {
    if (!G.dirty) return; G.dirty = false;
    const out = {}; for (const m of G.list) if (m.it.x !== m.home.x || m.it.y !== m.home.y) out[m.fid + "/" + m.id] = { x: Math.round(m.it.x * 10) / 10, y: Math.round(m.it.y * 10) / 10 };
    if (Object.keys(out).length) ls.set(saveKey(), out); else ls.del(saveKey());
  }
  function reset() { for (const m of G.list) { m.it.x = m.home.x; m.it.y = m.home.y; moveNav(m); settle(m); } G.dirty = true; save(); return G.list.length; }

  // ---- which side of it Pip is on (the push axis: toward it)
  function sideOf(m, q) {
    const b = boxOf(m), gx = q.x < b.x0 ? b.x0 - q.x : q.x > b.x1 ? q.x - b.x1 : 0, gy = q.y < b.y0 ? b.y0 - q.y : q.y > b.y1 ? q.y - b.y1 : 0;
    if (gx >= gy * 1.6 || (gx > 0 && gy === 0)) return q.x < b.x0 ? "E" : "W";
    return q.y < b.y0 ? "S" : "N";
  }
  // touching: his feet within reach of its side, and lined up with it
  function touching(m, q, dir) {
    const b = boxOf(m), r = N.reach + 4;
    if (dir === "E") return q.x <= b.x0 && b.x0 - q.x < r && q.y > b.y0 - 1 && q.y < b.y1 + 3;
    if (dir === "W") return q.x >= b.x1 && q.x - b.x1 < r && q.y > b.y0 - 1 && q.y < b.y1 + 3;
    if (dir === "S") return q.y <= b.y0 && b.y0 - q.y < N.reach + 2 && q.x > b.x0 - 1 && q.x < b.x1 + 1;
    return q.y >= b.y1 && q.y - b.y1 < N.reach + 2 && q.x > b.x0 - 1 && q.x < b.x1 + 1;
  }
  const canPushNow = (pc) => ["idle", "walk", "run"].includes(pc.state) && !pc.carrying && pc.z < 1;

  // ---- grabbing (E on it)
  function grab(ref) {
    const m = typeof ref === "string" ? G.by.get(ref) ?? G.list.find((q) => q.id === ref) : ref, H = G.house, pc = G.game?.pc;
    if (!m || !H?.inside || H.floor !== m.slot || !pc || !canPushNow(pc)) return false;
    const q = H.pipIn(), dir = sideOf(m, q);
    G.grab = { m, dir, last: { x: q.x, y: q.y }, t: 0 }; G.lean = null; pc.dir = dir;
    sfx("pat", pc); emit("verb.grab", { id: m.id, dir });
    if (speedOf(m.mass) <= 0) strain(m);
    return true;
  }
  function release(why = "let go") {
    const g = G.grab ?? G.lean; G.grab = null; G.lean = null;
    const pc = G.game?.pc; if (pc) pc.gait = null;
    if (g?.m) { settle(g.m); emit("verb.release", { id: g.m.id, why }); }
    return Boolean(g);
  }
  function strain(m) {
    const pc = G.game?.pc, t = G.game?.t ?? 0; if (!pc) return;
    if (t - G.strainT > 3) { G.strainT = t; say(["Hnnngh… it won't budge!", "Too heavy! It won't budge.", "Nope. Not moving."][Math.floor(Math.random() * 3)], "tired"); sfx("oof", pc, 0.6); emit("verb.strain", { id: m.id, mass: m.mass }); }
  }

  // ---- each frame, before Pip moves (game.held.steer's chain): pushing, pulling, leaning on things
  function steer(it) {
    const H = G.house, game = G.game, pc = game?.pc; if (!H || !pc || !G.list.length) return;
    if (!H.inside) { if (G.grab || G.lean) release("outside"); return; }
    const q = H.pipIn(), dt = Math.min(0.05, Math.max(0, (game.t ?? 0) - (G.last ?? game.t ?? 0))); G.last = game.t ?? 0;
    if (G.carry) { carrySteer(it); return; }
    const g = G.grab;
    if (g?.m.drag) { dragSteer(g, it, q, dt); return; }
    if (g) {
      if (g.m.slot !== H.floor || !canPushNow(pc) || it.jump || it.attack || it.dash || it.interact) { if (it.interact) it.interact = false; release(it.interact ? "E" : "moved off"); return; }
      const v = DV[g.dir], along = it.mx * v[0] + it.my * v[1];
      const k = speedOf(g.m.mass);
      it.run = false;
      if (Math.abs(along) < 0.3) { it.mx = 0; it.my = 0; pc.gait = { k: 0, anim: "vb_push_idle", idle: "vb_push_idle", dir: g.dir }; g.last = { x: q.x, y: q.y }; return; }
      if (k <= 0) { it.mx = 0; it.my = 0; pc.gait = { k: 0, anim: "vb_push_strain", idle: "vb_push_strain", dir: g.dir }; strain(g.m); return; }
      const sgn = Math.sign(along);
      it.mx = v[0] * sgn; it.my = v[1] * sgn;
      if (sgn > 0) {   // pushing: it goes first, he follows
        const sp = (pc.stats?.walkSpeed ?? 50) * k * dt, d = push(g.m, v[0] * sp, v[1] * sp * (pc.stats?.depthScale ?? 0.8));
        pc.gait = { k, anim: "vb_push_heavy", idle: "vb_push_idle", dir: g.dir };
        if (!d?.moved && d?.why) blocked(g.m, d.why);
      } else if (g.m.pull) {   // pulling: he backs off, it follows his last step
        const dx = (q.x - g.last.x) * Math.abs(v[0]), dy = (q.y - g.last.y) * Math.abs(v[1]);
        if (dx || dy) { const d = push(g.m, dx, dy); if (!d?.moved && d?.why) blocked(g.m, d.why); }
        pc.gait = { k: k * 0.9, anim: "vb_pull_heavy", idle: "vb_push_idle", dir: g.dir };
      } else { it.mx = 0; it.my = 0; pc.gait = { k: 0, anim: "vb_push_idle", idle: "vb_push_idle", dir: g.dir }; }
      g.last = { x: q.x, y: q.y };
      scrape(dt);
      return;
    }
    // walking into one: lean on it, then push
    if (!canPushNow(pc) || !(it.mx || it.my) || game.special) { if (G.lean) release("stopped"); return; }
    const ax = Math.abs(it.mx) >= Math.abs(it.my) ? (it.mx > 0 ? "E" : "W") : (it.my > 0 ? "S" : "N");
    const m = G.list.find((x) => x.slot === H.floor && touching(x, q, ax));
    if (!m) { if (G.lean) release("walked off"); return; }
    if (!G.lean || G.lean.m !== m || G.lean.dir !== ax) G.lean = { m, dir: ax, t: 0 };
    G.lean.t += dt;
    if (G.lean.t < N.lean) return;
    const v = DV[ax], k = speedOf(m.mass);
    it.run = false; it.mx = v[0]; it.my = v[1];
    if (k <= 0) { it.mx = 0; it.my = 0; pc.gait = { k: 0, anim: "vb_push_strain", idle: "vb_push_strain", dir: ax }; strain(m); return; }
    const sp = (pc.stats?.walkSpeed ?? 50) * k * dt, d = push(m, v[0] * sp, v[1] * sp * (pc.stats?.depthScale ?? 0.8));
    pc.gait = { k, anim: "vb_push_heavy", idle: "vb_push_idle", dir: ax };
    if (!d?.moved && d?.why) blocked(m, d.why);
    scrape(dt);
  }
  // (the scrape of a heavy thing on the boards, and a thunk when it won't go further)
  let scrapeT = 0, blockT = -9;
  function scrape(dt) { scrapeT -= dt; if (scrapeT <= 0 && G.dirty) { scrapeT = 0.3; const pc = G.game.pc; sfx("scritch", pc, 0.5); if (Math.random() < 0.5) G.game.renderer?.fx?.("dust", { n: 1 }); } }
  function blocked(m, why) {
    const t = G.game?.t ?? 0; if (t - blockT < 1.2) return; blockT = t;
    sfx("thunk", G.game?.pc, 0.45); emit("verb.blocked", { id: m.id, why: why.why, by: why.by ?? null });
    if (why.why === "someone") say("Scoot over, please!", "neutral");
  }
  // ---- DRAG (C40.3): he walks off any way; it trails behind him at arm's length (it goes where it can, he waits for it)
  function dragSteer(g, it, q, dt) {
    const pc = G.game.pc, H = G.house;
    if (g.m.slot !== H.floor || !canPushNow(pc) || it.jump || it.attack || it.dash || it.interact) { const e = it.interact; if (e) it.interact = false; release(e ? "E" : "moved off"); return; }
    it.run = false;
    const k = speedOf(g.m.mass);
    if (k <= 0) { it.mx = it.my = 0; pc.gait = { k: 0, anim: "vb_push_strain", idle: "vb_push_strain", dir: g.dir }; strain(g.m); return; }
    const b = boxOf(g.m), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, gap = Math.hypot(q.x - cx, (q.y - cy) * 1.25), reach = Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 + 8;
    const mv = Math.hypot(it.mx, it.my) > 0.3;
    pc.gait = { k: k * N.dragK, anim: "vb_drag", idle: "vb_push_idle", dir: null };
    if (mv && gap > reach + 5) { it.mx = it.my = 0; }   // (it's stuck behind: he can't go on without it)
    if (gap > reach) {   // it follows his last step, toward him
      const ux = (q.x - cx) / gap, uy = (q.y - cy) / gap, step = Math.min(gap - reach, (pc.stats?.walkSpeed ?? 50) * k * N.dragK * dt * 1.4 + 0.2);
      const d = push(g.m, ux * step, uy * step); if (!d?.moved && d?.why) blocked(g.m, d.why);
      scrape(dt);
    }
    g.last = { x: q.x, y: q.y };
  }
  // ---- THE HEAVY LIFT (C40.3): up (vb_lift_heavy), carried in front of him at chest height, set down where there's room
  function lift(ref) {
    const m = typeof ref === "string" ? G.by.get(ref) ?? G.list.find((q) => q.id === ref) : ref, H = G.house, game = G.game, pc = game?.pc;
    if (!m || !pc || G.carry || !H?.inside || H.floor !== m.slot || !canPushNow(pc)) return false;
    if (!m.lift) return false;
    if (!canCarry(m.mass)) { pc.gait = null; G.strainT = -9; strain(m); game.doSpecial?.("vb_push_strain", { until: 0.8 }); return true; }
    release("lift");
    const q = H.pipIn(); pc.dir = V.dirOf ? V.dirOf(m.it.x - q.x, (m.it.y - 3) - q.y) : pc.dir;
    G.carry = { m, k: 0, z0: m.it.z, sortY: m.it.sortY, t0: game.t };
    // (its footprint leaves the floor with it)
    const nav = H.nav?.[m.slot]; for (const r of m.rects ?? []) nav?.add?.({ id: r.id, x0: -99, y0: -99, x1: -98, y1: -98 });
    game.doSpecial?.("vb_lift_heavy", { onDone: () => { if (G.carry?.m === m) G.carry.k = 1; } });
    sfx("oof", pc, 0.5); emit("verb.lift", { id: m.id, mass: m.mass });
    return true;
  }
  function carryPos() {
    const c = G.carry, pc = G.game.pc, H = G.house, q = H.pipIn(), v = pc.DV?.[pc.dir] ?? [0, 1];
    const lifting = G.game.special?.anim === "vb_lift_heavy", k = lifting ? Math.min(1, ((G.game.t ?? 0) - c.t0) / 0.75) : c.k;
    const fx = v[0] ?? 0, fy = v[1] ?? 1, l = Math.hypot(fx, fy) || 1;
    return { x: q.x + (fx / l) * 6, y: q.y + (fy / l) * 4 + 1, z: 3 + 12 * k, back: fy < -0.1 };
  }
  function carryTick() {
    const c = G.carry; if (!c) return;
    const p = carryPos(), it = c.m.it, pc = G.game.pc, H = G.house;
    it.x = p.x; it.y = p.y; it.z = p.z; it.sortY = p.back ? H.pipIn().y - 0.5 : H.pipIn().y + 0.5;
    if (G.game.special?.anim !== "vb_lift_heavy" && G.game.special?.anim !== "vb_set_down_heavy") { c.k = 1; pc.gait = { k: N.carryK, anim: "vb_carry_heavy", idle: "vb_carry_heavy_idle", dir: null }; }
  }
  function carrySteer(it) {
    it.run = false; it.dash = false;
    if (it.jump) it.jump = false;
    if (it.attack) { it.attack = false; if ((G.game.t ?? 0) - (G.carry.said ?? -9) > 2.5) { G.carry.said = G.game.t; say(["Too heavy to throw!", "Oof, I can't throw THIS."][Math.floor(Math.random() * 2)], "neutral"); } }
    if (it.interact) { it.interact = false; setDown(); }
    carryTick();
  }
  // set it down in front of him (where there's room: in front, else beside, else behind; else "No room")
  function setDown() {
    const c = G.carry; if (!c) return false;
    const H = G.house, pc = G.game.pc, q = H.pipIn(), m = c.m, v0 = pc.DV?.[pc.dir] ?? [0, 1], l = Math.hypot(v0[0], v0[1]) || 1, v = [Math.round(v0[0] / l), Math.round(v0[1] / l)];
    const tries = [[v[0] * 12, v[1] * 9], [v[1] * 12, v[0] * 9], [-v[1] * 12, -v[0] * 9], [-v[0] * 12, -v[1] * 9]];
    const at = tries.map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy + (dy > 0 ? 5 : 0) })).find((p) => free(m, p.x, p.y).ok);
    if (!at) { say("No room to put it down here.", "neutral"); return false; }
    G.carry = null;
    G.game.doSpecial?.("vb_set_down_heavy", { force: true });
    m.it.x = at.x; m.it.y = at.y; if (c.z0 == null) delete m.it.z; else m.it.z = c.z0; if (c.sortY == null) delete m.it.sortY; else m.it.sortY = c.sortY;
    moveNav(m); G.dirty = true; settle(m); pc.gait = null;
    sfx("thump", pc, 0.6); emit("verb.setDown", { id: m.id, x: m.it.x, y: m.it.y });
    return true;
  }
  // ---- THE OBJECT KICK (C40.3): a kick that lands on a light movable piece sends it skidding (controller HOOKS.strike)
  function kick(ref, v) {
    const m = typeof ref === "string" ? G.by.get(ref) ?? G.list.find((q) => q.id === ref) : ref; if (!m || G.carry?.m === m) return 0;
    if (m.mass > N.kickMax) { sfx("thunk", G.game?.pc, 0.5); emit("verb.kick", { id: m.id, px: 0 }); return 0; }
    const ax = Math.abs(v[0]) >= Math.abs(v[1]) ? [Math.sign(v[0]), 0] : [0, Math.sign(v[1])];
    const r = push(m, ax[0] * N.kickPx(m.mass), ax[1] * N.kickPx(m.mass) * 0.8); settle(m);
    sfx("thump", G.game?.pc, 0.5); emit("verb.kick", { id: m.id, px: r?.moved ?? 0 });
    return r?.moved ?? 0;
  }
  const KICKS = new Set(["kick", "slide", "flyKick"]);
  function strikeKick(pc, info) {
    const H = G.house; if (!H?.inside || !G.list.length || !KICKS.has(info?.name)) return 0;
    const o = H.origin(H.floor), x = info.cx - o.x, y = info.cy - o.y, rad = info.a?.rad ?? 10;
    const m = G.list.find((q) => { if (q.slot !== H.floor || G.carry?.m === q) return false; const b = boxOf(q); return x > b.x0 - rad && x < b.x1 + rad && y > b.y0 - rad * 0.75 && y < b.y1 + rad * 0.75; });
    if (!m) return 0;
    return kick(m, info.v ?? [0, 1]) > 0 ? 1 : 0;
  }
  // the shield bash shoves the piece in front of him (controller HOOKS.shove)
  function shove(pc, d) {
    const H = G.house; if (!H?.inside || !G.list.length) return 0;
    const o = H.origin(H.floor), x = d.x - o.x, y = d.y - o.y;
    const m = G.list.find((q) => { if (q.slot !== H.floor) return false; const b = boxOf(q); return x > b.x0 - d.rad && x < b.x1 + d.rad && y > b.y0 - d.rad * 0.75 && y < b.y1 + d.rad * 0.75; });
    if (!m || speedOf(m.mass) <= 0) return 0;
    const ax = Math.abs(d.v[0]) >= Math.abs(d.v[1]) ? [Math.sign(d.v[0]), 0] : [0, Math.sign(d.v[1])];
    let went = 0; for (let i = 0; i < d.px; i++) { const r = push(m, ax[0], ax[1] * 0.8); if (!r?.moved) break; went++; }
    if (went) { sfx("thump", pc, 0.6); settle(m); }
    return went;
  }

  // ---- install (every time a building is played, after the damage model and the mechanisms)
  function install(game, house, R) {
    if (G.grab || G.lean) release("new building");
    G.carry = null;
    G.game = game; G.house = house; G.R = R; G.bid = R?.doc?.id ?? "building"; G.test = Boolean(R?.test);
    try { build(); } catch (e) { console.warn("verbs: not running", e); G.list = []; }
    const C = root.Pip?.Controller; if (C?.hooks) C.hooks.shove = (pc, d) => { try { return shove(pc, d); } catch (e) { console.warn("verbs: shove", e); return 0; } };
    // (C40.3: the object kick, chained after the damage model's and the mechanisms' strike; it keeps their marks)
    if (C?.hooks && !C.hooks.strike?._verbs) { const s0 = C.hooks.strike; const f = function (pc, info) { const n0 = s0 ? s0(pc, info) || 0 : 0; let n1 = 0; try { n1 = strikeKick(pc, info); } catch (e) { console.warn("verbs: kick", e); } return n0 + n1; }; f._verbs = true; f._mech = s0?._mech; C.hooks.strike = f; }
    const Hd = game.held; if (Hd && !Hd._verbs) { Hd._verbs = true; const s0 = Hd.steer; Hd.steer = (it) => { try { steer(it); } catch (e) { if (!G.warned) { G.warned = true; console.warn("verbs:", e); } } return s0?.(it); }; }
    if (!house._verbsTick) { house._verbsTick = true; const t0 = house.tick; house.tick = (dt) => { t0(dt); if (G.carry) { try { carryTick(); } catch (e) { console.warn("verbs: carry", e); G.carry = null; } } G.saveT += dt; if (G.saveT > 1) { G.saveT = 0; save(); } }; }
    game.verbs = API;
    return API;
  }
  const nm = (m) => (m.label === "it" ? "it" : m.label);
  function label(ref) { const m = G.by.get(ref); if (!m) return null; if (G.carry) return null; if (G.grab?.m === m) return null; return m.lift ? "Lift " + nm(m) : (m.drag ? "Drag " : "Grab ") + nm(m); }
  function use(ref) { const m = G.by.get(ref); if (!m) return false; if (G.carry) return setDown(); if (G.grab?.m === m) return release("E"); if (m.lift) return lift(m); if (!grab(m)) return false; return true; }
  // every verb a movable piece offers (E's menu, shared/village-acts.js): lift, grab / drag, kick
  function options(ref) {
    const m = G.by.get(ref); if (!m || G.carry) return [];
    const out = [];
    if (m.lift) out.push({ id: "lift", label: "Lift " + nm(m), run: () => lift(m) });
    out.push({ id: m.drag ? "drag" : "grab", label: (m.drag ? "Drag " : m.lift ? "Push " : "Grab ") + nm(m), run: () => grab(m) });
    if (m.mass <= N.kickMax) out.push({ id: "kick", label: "Kick " + nm(m), run: () => { const pc = G.game.pc, q = G.house.pipIn(), b = boxOf(m); if (V.dirOf) pc.dir = V.dirOf((b.x0 + b.x1) / 2 - q.x, (b.y0 + b.y1) / 2 - q.y); G.game.doSpecial?.("kick"); return kick(m, pc.DV?.[pc.dir] ?? [0, 1]) >= 0; } });
    return out;
  }
  function wrapRun() {
    const R = V.BuildingRun; if (!R?.install || G.wrapped) return Boolean(G.wrapped);
    G.wrapped = true;
    const inst0 = R.install, lab0 = R.label, use0 = R.use;
    R.install = function (game, house) { const out = inst0.apply(this, arguments); try { install(game, house, R); } catch (e) { console.warn("verbs: not running", e); } return out; };
    R.label = function (it) { const m = /^b:move:(.+)$/.exec(it?.use ?? ""); if (m) return label(m[1]); return lab0.apply(this, arguments); };
    R.use = function (it) { const m = /^b:move:(.+)$/.exec(it?.use ?? ""); if (m) return use(m[1]); return use0.apply(this, arguments); };
    return true;
  }
  if (!wrapRun() && root.setTimeout) { let n = 0; const iv = setInterval(() => { if (wrapRun() || ++n > 100) clearInterval(iv); }, 50); }

  // ---- the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err }) => {
    cmd("verbs", { help: "verbs [list | grab <id> | let go | push <id> dx dy | reset] — the movable pieces here: push, pull (creator C40)", run(a) {
      const sub = a[0] ?? "list";
      if (sub === "list") return G.list.length ? G.list.map((m) => ok(`${m.fid}/${m.id} · ${m.mass} wt · ${speedOf(m.mass) ? "pushable (× " + speedOf(m.mass).toFixed(2) + " walk)" : "won't budge"} · at ${m.it.x.toFixed(1)}, ${m.it.y.toFixed(1)}${m.pull ? "" : " · no pulling"}`)) : [ok("nothing movable here")];
      if (sub === "grab") return grab(a[1] ?? "") ? [ok("holding " + a[1])] : [err("can't grab " + a[1] + " (on this floor, standing, hands free?)")];
      if (sub === "let") return [ok(release("dev") ? "let go" : "not holding anything")];
      if (sub === "push") { const r = push(a[1] ?? "", +a[2] || 0, +a[3] || 0); if (!r) return [err("no movable " + a[1])]; const m = G.by.get(a[1]) ?? G.list.find((q) => q.id === a[1]); settle(m); return [ok(`moved ${r.moved.toFixed(1)} px${r.why ? " (stopped: " + r.why.why + ")" : ""}`)]; }
      if (sub === "reset") return [ok(reset() + " piece(s) back where they started")];
      return [err("verbs list | grab | let go | push | reset")];
    } });
  });
  const API = { install, movables: () => G.list.map((m) => ({ ref: m.fid + "/" + m.id, id: m.id, slot: m.slot, mass: m.mass, x: m.it.x, y: m.it.y, z: m.it.z ?? null, pull: m.pull, drag: m.drag, lift: m.lift, speed: speedOf(m.mass), box: boxOf(m) })), grab, release, push, reset, speedOf, on, N,
    lift, setDown, kick, options, canCarry, carrying: () => (G.carry ? { id: G.carry.m.id, ref: G.carry.m.fid + "/" + G.carry.m.id, mass: G.carry.m.mass } : null),
    state: () => ({ grab: G.grab ? { id: G.grab.m.id, dir: G.grab.dir, drag: G.grab.m.drag } : null, lean: G.lean ? { id: G.lean.m.id, dir: G.lean.dir, t: G.lean.t } : null, carry: G.carry ? G.carry.m.id : null, gait: G.game?.pc?.gait?.anim ?? null }), debug: { saveKey, free: (ref, x, y) => { const m = G.by.get(ref) ?? G.list.find((q) => q.id === ref); return m ? free(m, x, y) : null; }, save: () => ls.get(saveKey(), {}) } };
  V.Verbs = API;
})(typeof window !== "undefined" ? window : globalThis);
