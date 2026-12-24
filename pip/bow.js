// Pip's bow, shared by both styles. Equip it from the pockets (it rides on his back). Hold attack to draw: he has to
// stand still (he can still turn to aim), the string comes back in stages you can see and hear, and at full draw it
// glints. Holding the draw slowly drains stamina: sweat flies, his tongue pokes out, one eye squints. Let go and the
// arrow flies dead straight; the further he drew, the faster, farther and harder it goes. Arrows thunk into the
// dummies (and stay there), the trees, or stick in the ground at the end of their flight. Walk over to get them back.
// Gear wave G3: any ranged weapon from data in his hand shoots through here too (shared/village-ranged.js: game.ranged.spec()
// says its kind, draw time, range, speed, spread, damage and stamina; the ammo is its family's: arrows, bolts, stones, or
// a thrown weapon itself). With the bow from the crafting bench in hand there is no spec, and every number is the bow's own.
//   Village.Bow.install(game) → game.bow { equipped, draw, state, arrows (in flight), toggle() }
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, INV = V.Inventory;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const STAGES = 4;                 // the draw shows in 4 steps, then "full"
  const DRAW_TIME = 1.1;            // seconds to full draw
  const COST = { start: 4, drawing: 7, holding: 4.5, shot: 3 };   // stamina
  const POWER = [0.6, 3.0];
  // how far, how fast and how true his arrows fly: ONE place, from his skill and his bow, so both can be upgraded later
  // (skill 0 and the basic bow for now: gentle, short shots that land in the general area). speed and range are at full
  // draw (a short draw gives less of both); spread is how far (world px) from the aim point an arrow may land at max range.
  const EQUIP = { basic: { speed: 210, range: 150, spread: 16 } };
  function statsFor(skill = 0, bowKind = "basic") {
    const e = EQUIP[bowKind] ?? EQUIP.basic, k = Math.max(0, Math.min(1, skill / 10));
    return { speed: e.speed * (1 + 0.6 * k), range: e.range * (1 + 0.5 * k), spread: e.spread * (1 - 0.7 * k), minSpeed: 0.5, minRange: 0.35 };
  }
  const ARROW_Z = 19;               // he shoots from chest height, straight

  function install(game) {
    const { pc, world, vil, inv } = game;
    const sfx = (n, at = pc) => game.audio.sfx(n, at);
    const bow = { equipped: false, draw: 0, state: "idle", hold: 0, arrows: [], stage: 0, skill: 0, kind: "basic" };
    // (gear wave G3: the ranged weapon from data in his hand, or null: the bow)
    const spec = () => game.ranged?.spec?.() ?? null;
    bow.refreshStats = () => { const sp = spec(); bow.stats = statsFor(bow.skill, bow.kind); if (sp) { const k = Math.max(0, Math.min(1, bow.skill / 10)); Object.assign(bow.stats, { speed: sp.speed * (1 + 0.6 * k), range: sp.range * (1 + 0.5 * k), spread: sp.spread * (1 - 0.7 * k) }); } return bow.stats; };
    // the draw time (a worn quiver or pouch for its ammo has the next one ready: a sixth quicker), the stamina, the power
    const drawTime = () => (spec()?.draw ?? DRAW_TIME) * (game.ranged?.quiver?.() ? 5 / 6 : 1);
    const costs = () => { const sp = spec(); if (!sp) return COST; const k = sp.staminaCost / ({ bow: 11, crossbow: 18, sling: 10, thrown: 16 }[sp.kind] ?? 11); return { start: COST.start * k, drawing: COST.drawing * k * (sp.kind === "crossbow" ? 0.6 : 1), holding: sp.kind === "crossbow" ? 0 : COST.holding * k, shot: COST.shot * k }; };
    const power = () => { const sp = spec(); return sp ? [POWER[0] * sp.damage / 3, POWER[1] * sp.damage / 3] : POWER; };
    bow.refreshStats();
    // ---- aiming with the mouse: wherever the pointer is over the stage (through the active renderer's camera, so it's
    // right in both styles); with no mouse lately (keys, a controller) he shoots the way he's facing
    const mouse = { cx: 0, cy: 0, t: -1e9, in: false };
    addEventListener("pointermove", (e) => { const r = game.overlay?.getBoundingClientRect(); if (!r) return; mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.in = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; if (mouse.in) mouse.t = performance.now(); }, { passive: true });
    const mouseAim = () => (mouse.in && (game.input?.device === "mouse" || performance.now() - mouse.t < 3000) ? game.renderer?.toWorld?.(mouse.cx, mouse.cy) ?? null : null);
    // where this draw would land: the pointer (as far as this draw reaches), or straight ahead to the full reach
    function aimPoint(d) {
      const st = bow.stats, k = d * d * (3 - 2 * d), reach = st.range * (st.minRange + (1 - st.minRange) * k);
      const m = mouseAim();
      if (m) { const dx = m.x - pc.x, dy = m.y - pc.y, L = Math.hypot(dx, dy); if (L > 6) { const r = Math.min(L, reach); return { x: pc.x + dx / L * r, y: pc.y + dy / L * r, ux: dx / L, uy: dy / L, dist: r, mouse: true }; } }
      const v = P.Controller.DV[pc.dir] ?? [0, 1], L = Math.hypot(v[0], v[1]) || 1;
      return { x: pc.x + v[0] / L * reach, y: pc.y + v[1] / L * reach, ux: v[0] / L, uy: v[1] / L, dist: reach, mouse: false };
    }
    // how wide the landing area is for this aim (farther and a shorter draw: wider)
    const spreadAt = (ap, d) => bow.stats.spread * (0.35 + 0.65 * ap.dist / bow.stats.range) * (1.25 - 0.4 * d);
    // the aim marker: a soft ring on the ground where the arrow should land (the same DOM over either style)
    const mark = root.document ? document.createElement("div") : null;
    if (mark) { mark.className = "bow-aim"; mark.hidden = true; game.overlay?.appendChild(mark); }
    let markR = -1;
    function showMark(on) {
      if (!mark) return;
      if (!on) { if (!mark.hidden) mark.hidden = true; return; }
      const ap = aimPoint(bow.draw), p = game.renderer?.toScreen?.(ap.x, ap.y, 0), q = game.renderer?.toScreen?.(ap.x + spreadAt(ap, bow.draw), ap.y, 0);
      if (!p || !q) return;
      const r = Math.max(6, Math.round(Math.abs(q.x - p.x)));
      if (r !== markR) { markR = r; mark.style.width = mark.style.height = r * 2 + "px"; }
      mark.style.transform = `translate3d(${Math.round(p.x - r)}px,${Math.round(p.y - r)}px,0) scaleY(.5)`;
      mark.classList.toggle("full", bow.draw >= 1);
      mark.hidden = false;
    }
    const faceAim = () => { const m = mouseAim(); if (m) { const dx = m.x - pc.x, dy = m.y - pc.y; if (Math.hypot(dx, dy) > 6) { const nd = pc.dirOf(dx, dy); if (nd !== pc.dir) pc.dir = nd; return true; } } return false; };
    const hasBow = () => { const k = game.arms?.hand && spec() ? game.arms.hand : "bow"; return inv.slots.some((s) => s?.kind === k); };
    const arrowsLeft = () => (game.ranged ? game.ranged.count(spec()) : inv.slots.reduce((n, s) => n + (s?.kind === "arrow" ? s.n : 0), 0));
    bow.toggle = () => {
      if (!bow.equipped) {
        if (!hasBow()) return false;
        if (pc.weapon) { pc.say("I'll put the club down first.", "neutral"); return false; }
        bow.equipped = true; sfx("pop"); pc.say(pick(["Bow ready!", "Ready, aim…", "Robin Pip, at your service!"]), "excited");
      } else { bow.equipped = false; bow.state = "idle"; sfx("pop"); pc.say("Bow away.", "neutral"); }
      inv.render?.();
      return true;
    };
    INV.ITEMS.bow.use = () => bow.toggle();
    // losing the bow from the pockets (dropped) unequips it
    inv.onRender.push(() => { if (bow.equipped && !hasBow()) bow.equipped = false; });

    // ---- drawing, holding, releasing (a special state: Pip stands still; the animation follows the draw)
    function start(it) {
      if (!bow.equipped || game.special || pc.z > 0.5 || !["idle", "walk", "run", "fidget"].includes(pc.state)) return false;
      if (!arrowsLeft()) { if (game.arms) game.arms.noArrows(); else pc.say(pick(["Out of arrows!", "No arrows… I need sticks and feathers!"]), "sad"); return false; }
      const CO = costs(); bow.refreshStats();
      if (pc.stam < CO.start + 2) { pc.say("Too tired to draw…", "tired"); return false; }
      if (!faceAim() && it.attackAim) { const dx = it.attackAim.x - pc.x, dy = it.attackAim.y - pc.y; if (Math.hypot(dx, dy) > 4) pc.dir = pc.dirOf(dx, dy); }
      pc.stam -= CO.start; pc.spentT = 0;
      bow.state = "draw"; bow.draw = 0; bow.hold = 0; bow.stage = 0; bow.sweat = 0; sfx("bowDraw");
      pc.vx = pc.vy = 0; pc.state = "bow"; pc.anim = "bowDraw"; pc.fi = 0; pc.at = 0;
      sfx("creak"); return true;
    }
    function release() {
      const d = bow.draw;
      if (d < 0.15) { bow.state = "lower"; pc.anim = "bowShoot"; pc.fi = 2; pc.at = 0; return; }   // barely drawn: he just lets it ease back
      const sp = spec(), am = takeArrow(); if (!am) { bow.state = "lower"; return; }
      const AM = V.Ranged?.AMMO?.[am] ?? {}, PW = power();
      const k = d * d * (3 - 2 * d);   // smoothstep: the last bit of draw counts most
      // the general area: the aim point, nudged by a random amount inside the spread (not yet a marksman)
      const ap = aimPoint(d), sp0 = spreadAt(ap, d) * (AM.spread ?? 1), ang = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * sp0;
      const sx0 = pc.x + ap.ux * 8, sy0 = pc.y + ap.uy * 6, tx = ap.x + Math.cos(ang) * rr, ty = ap.y + Math.sin(ang) * rr * 0.7;
      const dx = tx - sx0, dy = ty - sy0, L = Math.hypot(dx, dy) || 1, st = bow.stats, v = [ap.ux, ap.uy];
      // (the shot: its ammo's look, colours and extra power; a crit from the weapon's own chance, half again as hard)
      const crit = Boolean(sp?.crit) && Math.random() < sp.crit;
      const a = { x: sx0, y: sy0, z: ARROW_Z, vx: dx / L, vy: dy / L, speed: st.speed * (st.minSpeed + (1 - st.minSpeed) * k) * (AM.speed ?? 1), range: L, went: 0, power: (PW[0] + (PW[1] - PW[0]) * k + Math.max(0, AM.dmg ?? 0) * 0.8 * k) * (crit ? 1.5 : 1) * ((AM.dmg ?? 0) < 0 ? 0.7 : 1), dir: pc.dirOf(dx, dy), t: 0, flying: true, full: d >= 1,
        ...(am !== "arrow" ? { ammo: am } : {}), ...(sp?.look ? { look: sp.look } : AM.look && AM.look !== "arrow" ? { look: AM.look } : {}), ...(AM.col ? { col: AM.col } : {}), ...(AM.fire ? { fire: true } : {}), ...(AM.wobble ? { wobble: AM.wobble } : {}), ...(crit ? { crit: true } : {}) };
      bow.arrows.push(a); V.Combat?.track?.(a, sp?.kind === "crossbow" ? "pj_bolt" : sp?.kind === "sling" ? "pj_stone" : sp?.kind === "thrown" ? "pj_thrown" : "pj_arrow");   // (creator C39: the overlays and the budget see it fly)
      pc.stam = Math.max(0, pc.stam - costs().shot); pc.spentT = 0;
      bow.state = "shoot"; pc.anim = "bowShoot"; pc.fi = 0; pc.at = 0;
      if (!sp || sp.kind === "bow") sfx("twang"); else if (sp.kind === "crossbow") { sfx("thock"); sfx("twang"); }
      sfx("whoosh"); if (d >= 1) game.renderer?.fx("ring", { x: pc.x + v[0] * 10, y: pc.y + v[1] * 6 });
      if (d >= 1 && Math.random() < 0.4) pc.say(pick(["Fwoosh!", "Bullseye… maybe!", "Yah!"]), "excited");
    }
    // (the next one of its ammo: the satchel's first of the family, or the thrown weapon itself, the last one leaving his hand)
    function takeArrow() {
      const kind = game.ranged ? game.ranged.ammo(spec()) : "arrow", i = kind ? inv.slots.findIndex((s) => s?.kind === kind) : -1; if (i < 0) return null;
      const last = spec()?.family === "self" && game.ranged.count(spec()) <= 1;
      inv.take(i); if (last) game.arms?.release?.(kind);
      return kind;
    }
    function cancel() { showMark(false); bow.state = "idle"; bow.draw = 0; if (pc.state === "bow") { pc.state = "idle"; pc.anim = "idle"; pc.fi = 0; pc.at = 0; } }
    bow.cancel = cancel;

    // per frame (called by the game before the controller; returns true when the bow has Pip this frame)
    bow.update = (dt, it) => {
      if (!bow.equipped) { if (pc.state === "bow") cancel(); return false; }
      if (bow.state === "idle") {
        if ((it.attack || (it.attackHeld && bow.armed)) && start(it)) { it.attack = false; return true; }
        bow.armed = !it.attackHeld;   // (a new press is needed after a shot)
        if (it.attack) it.attack = false;   // the bow replaces punching while it's equipped
        return false;
      }
      // turning to aim (no walking while drawn): toward the mouse, or with the move keys / stick
      if (!faceAim() && (it.mx || it.my)) { const nd = pc.dirOf(it.mx, it.my); if (nd !== pc.dir) pc.dir = nd; }
      showMark(bow.state === "draw" || bow.state === "full");
      pc.vx = pc.vy = 0;
      if (bow.state === "draw" || bow.state === "full") {
        if (!it.attackHeld) { release(); return true; }
        if (bow.state === "draw") {
          bow.draw = Math.min(1, bow.draw + dt / drawTime());
          pc.stam = Math.max(0, pc.stam - costs().drawing * dt); pc.spentT = 0;
          const stage = Math.min(STAGES, Math.floor(bow.draw * STAGES + 0.0001));
          if (stage !== bow.stage) { bow.stage = stage; game.audio.tone?.({ type: "sawtooth", f0: 260 + stage * 70, f1: 300 + stage * 80, dur: 0.14, vol: 0.016, bp: 900, q: 6 }); }
          pc.anim = "bowDraw"; pc.fi = Math.min(STAGES, bow.stage);
          if (bow.draw >= 1) { bow.state = "full"; sfx("ding"); game.renderer?.fx("sparkle", { n: 3 }); pc.anim = "bowHold"; pc.fi = 0; pc.at = 0; }
        } else {
          // full draw, held: stamina trickles away, sweat, tongue out, one eye squinting
          const CH = costs().holding; bow.hold += dt; if (CH) { pc.stam = Math.max(0, pc.stam - CH * dt); pc.spentT = 0; }
          pc.at += dt * 1000; const an = P.Anims.get("bowHold"); if (pc.at > an.frames[pc.fi].d) { pc.at = 0; pc.fi = (pc.fi + 1) % an.frames.length; }
          bow.sweat -= dt; if (bow.sweat <= 0 && CH) { game.renderer?.fx("sweat", { n: 1 }); bow.sweat = Math.max(0.25, 1.1 - bow.hold * 0.15); }   // (a crossbow holds its own draw: no strain)
          if (pc.stam <= 0) { pc.say("Can't… hold… it!", "tired"); release(); pc.exhausted = true; }
        }
        return true;
      }
      if (bow.state === "shoot" || bow.state === "lower") {
        const an = P.Anims.get("bowShoot"); pc.at += dt * 1000;
        while (pc.at > an.frames[pc.fi].d) { pc.at -= an.frames[pc.fi].d; pc.fi++; if (pc.fi >= an.frames.length) { cancel(); bow.armed = !it.attackHeld; return false; } }
        return true;
      }
      return false;
    };

    // ---- the arrows: straight flight, then they stick
    // only things (the dummy, the trees) can be hit: never the family or the animals
    const FRIENDS = new Set(["grandpip", "mom", "biscuit", "patches", "soot"]);
    const hitTargets = () => world.all().filter((o) => o.hittable && !o.held && !FRIENDS.has(o.id) && !o.friendly);
    // an arrow heading at one of the family drops harmlessly into the grass just short of them
    let carefulAt = -99;
    const friendAhead = (a) => Object.values(vil.npcs).find((n) => n.visible && !n.inside && Math.hypot(a.x + a.vx / (a.speed || 1) * 7 - n.x, (a.y + a.vy / (a.speed || 1) * 7 - n.y) * 1.4) < 8);
    bow.tick = (dt) => {
      for (const a of bow.arrows) {
        if (!a.flying) continue;
        a.t += dt;
        const step = a.speed * dt, n = Math.max(1, Math.ceil(step / 3));
        for (let i = 0; i < n && a.flying; i++) {
          a.x += a.vx * step / n; a.y += a.vy * step / n; a.went += step / n;
          const first = () => { for (const o of hitTargets()) { const r = o.kind === "dummy" ? 6 : o.kind === "fruitTree" || o.kind === "bigTree" ? 5 : 5; if (Math.hypot(a.x - o.x, (a.y - o.y) * 1.4) < r) return o; } return null; };
          const ho = V.Combat?.shot ? V.Combat.shot(a, hitTargets, first) : first();   // (creator C39: through the combat runtime's shadow switch)
          if (ho) stick(a, ho);
          // (creator C36: a building's breakable pieces on the way: shared/village-damage.js. null when there's nothing
          // breakable on this floor: the flight goes on exactly as before; "hit": it stopped there; "fly": still flying indoors)
          const dm = a.flying ? V.Damage?.arrow?.(a, game) : null;
          if (dm) continue;
          const fr = a.flying && friendAhead(a);
          if (fr) { ground(a); if (vil.t - carefulAt > 6) { carefulAt = vil.t; const line = { mom: "Careful, sweetie!", grandpip: "Whoa there, sprout!", biscuit: "Wuf?!", patches: "Mrrp?!", soot: "Mrrp?!" }[fr.id]; if (line) vil.say(fr.id, line, "surprised"); } }
          const B = vil.L.bounds;
          if (a.flying && (a.went >= a.range || a.x < B.x0 + 4 || a.x > B.x1 - 4 || a.y < B.y0 + 4 || a.y > B.y1 - 2)) ground(a);
          if (a.flying) for (const b of vil.blockers) if (a.x > b.x0 && a.x < b.x1 && a.y > b.y0 && a.y < b.y1) { ground(a, true); break; }
        }
      }
      for (let i = bow.arrows.length - 1; i >= 0; i--) if (bow.arrows[i].done) bow.arrows.splice(i, 1);
    };
    function stick(a, o) {
      a.flying = false; a.done = true;
      const pow = a.power;
      o.wv = (o.wv ?? 0) + a.vx * pow * 2.2 * (a.wobble ?? 1); o.flash = 0.09; o.squish = 1;
      // (a stone doesn't stick: it drops at the target's feet, to be picked up; everything else stays in, its kind kept)
      if (a.look === "stone") { const s = inv.spawn?.(a.ammo ?? "pebble", o.x + rnd(-4, 4), o.y + rnd(2, 5)); if (s) s.shot = true; }
      else (o.stuck ??= []).push({ dir: a.dir, dx: Math.round(a.x - o.x), z: ARROW_Z + rnd(-3, 3), ang: rnd(-0.2, 0.2), vx: a.vx, vy: a.vy, ...(a.ammo ? { ammo: a.ammo } : {}), ...(a.look ? { look: a.look } : {}), ...(a.col ? { col: a.col } : {}) });
      if (a.crit) vil.parts.push({ type: "word", text: "Critical!", x: o.x, y: o.y, z: 46, vx: 0, vy: 0, vz: 12, t: 0, life: 1.0, c: "#ffd27a", s: 1 });
      if (a.fire) vil.parts.push({ type: "spark", x: o.x, y: o.y, z: ARROW_Z, vx: 0, vy: 0, vz: 14, t: 0, life: 0.5, c: "#ff9a3c", s: 1 });
      sfx("thunk", o); if (o.kind === "dummy") sfx("squeak" in {} ? "pop" : "pop", o);
      game.renderer?.fx("hit", { x: a.x, y: a.y, z: ARROW_Z, pow: Math.min(2, pow), dir: [a.vx, a.vy], word: pow > 2.4 ? pick(["THUNK!", "Bullseye!"]) : pick(["Thwip!", "Thup!", "Tok!"]), fin: pow > 2.4, combo: 0, shake: pow * 0.5 });
      if (o.kind === "fruitTree" || o.kind === "bigTree") game.onTreeHit?.(o, pow * 0.6);
      if (o.kind === "dummy") vil.pipEvent("hit");
      V.Damage?.arrowStuck?.(a, o, game);   // (creator C36: the dummy's HP, only once it's set breakable)
    }
    function ground(a, wall = false) {
      a.flying = false; a.done = true;
      // (an arrow of any kind sticks in the ground as the arrows do; a bolt, a stone, a javelin or a knife lands as itself)
      if (a.ammo && V.Ranged?.AMMO?.[a.ammo]?.family !== "arrow") { const s = inv.spawn?.(a.ammo, a.x, a.y); if (s) { s.shot = true; if (a.look !== "stone") { s.dir = a.dir; s.vx = a.vx; s.vy = a.vy; } } sfx(a.look === "stone" ? "tick" : wall ? "thunk" : "thump", s ?? a); vil.parts.push({ type: "dust", x: a.x, y: a.y, z: 0, vx: 0, vy: 0, vz: 6, t: 0, life: 0.5, s: 1 }); return; }
      const o = world.add({ kind: "arrow", x: a.x, y: a.y }); o.stuckIn = wall ? "wall" : "ground"; o.dir = a.dir; o.vx = a.vx; o.vy = a.vy; o.tilt = rnd(0.3, 0.6); if (a.ammo) { o.ammo = a.ammo; if (a.col) o.col = a.col; }
      sfx(wall ? "thunk" : "thump", o);
      vil.parts.push({ type: "dust", x: a.x, y: a.y, z: 0, vx: 0, vy: 0, vz: 6, t: 0, life: 0.5, s: 1 });
    }
    // getting them back: stuck in the ground → a normal pocketable arrow; stuck in a dummy/tree → "pull them out"
    bow.nearStuck = () => world.all().filter((o) => o.stuck?.length && Math.hypot(o.x - pc.x, (o.y - pc.y) * 1.3) < 22)[0] ?? null;
    // (E or F at a dummy or a tree: a quick tug, and at the grab every arrow stuck in it leaves it and goes on his stack)
    bow.pullOut = (o) => {
      if (!o?.stuck?.length) return 0;
      let got = 0;
      const grab = () => {
        // (each kind back to its own stack: arrows, bolts, javelins, knives)
        const n = o.stuck.length; got = 0;
        for (let i = o.stuck.length - 1; i >= 0; i--) { if (inv.add(o.stuck[i].ammo ?? "arrow", 1)) { o.stuck.splice(i, 1); got++; } }
        sfx("pop", o); o.wv = (o.wv ?? 0) + 0.6; o.squish = 1;
        if (got) gotWord(got, o);
        pc.say(got < n ? "My satchel is full!" : got > 1 ? `Got ${got} back!` : "Got it back!", "happy");
      };
      if (!game.doSpecial("pocket", { x: o.x, y: o.y, onEvent: (ev) => { if (ev === "grab") grab(); } })) grab();
      return o.stuck.length;
    };
    // "+1 arrow" over his head
    const gotWord = (n, at = pc, kind = "arrow") => vil.parts.push({ type: "word", text: "+" + n + (kind === "arrow" ? (n > 1 ? " ARROWS" : " ARROW") : " " + (INV.ITEMS[kind]?.name ?? kind).toUpperCase()), x: at.x, y: at.y, z: 48, vx: 0, vy: 0, vz: 12, t: 0, life: 1.1, c: "#9fe39a", s: 1 });
    // arrows lying in the yard (or stuck in the ground or a wall) come back on their own: walk over one and it's on his stack
    let fullAt = -99;
    bow.collect = () => {
      if (pc.z > 4 || pc.carrying && pc.carrying.kind === "arrow") return;
      for (const o of world.all()) {
        if ((o.kind !== "arrow" && !o.shot) || o.held || o.falling || o.thrown || (o.z ?? 0) > 2 || Math.hypot(o.x - pc.x, (o.y - pc.y) * 1.3) > 11) continue;
        const kind = o.kind === "arrow" ? o.ammo ?? "arrow" : o.kind;   // (gear wave G3: any shot comes back on its own stack)
        if (!inv.canPocket(kind)) { if (vil.t - fullAt > 8) { fullAt = vil.t; pc.say("No room for that " + (kind === "arrow" ? "arrow" : INV.ITEMS[kind]?.name?.toLowerCase() ?? kind) + "!", "neutral"); } return; }
        world.remove(o.id); inv.add(kind, 1); sfx("pocket"); gotWord(1, o, kind);
        return;   // (one a frame is plenty)
      }
    };
    bow.aimPoint = aimPoint; bow.mouseAim = mouseAim;
    bow.STAGES = STAGES;
    game.bow = bow;
    return bow;
  }
  const css = `.bow-aim{position:absolute;left:0;top:0;z-index:5;pointer-events:none;border:2px dashed #fff1a8cc;border-radius:50%;background:#fff1a81a;transform-origin:50% 50%;box-sizing:border-box}
.bow-aim[hidden]{display:none}.bow-aim.full{border-style:solid;border-color:#ffd27a;background:#ffd27a2a}`;
  if (root.document && !document.getElementById("bow-css")) { const st = document.createElement("style"); st.id = "bow-css"; st.textContent = css; document.head.appendChild(st); }
  V.Bow = { install, STAGES, DRAW_TIME, COST, EQUIP, statsFor };
})(typeof window !== "undefined" ? window : globalThis);
