// What Pip holds in his hand, shared by both styles: whatever is in the hotbar's ACTIVE slot. A weapon is in his hand
// (arms.js, as before); the shovel he carries at his side, over his shoulder; anything small (an apple, a pebble, the
// map, a folded knit from Mom…) sits in his hand, drawn from its own ground sprite. An empty slot is empty hands (a
// weapon he had out goes onto his back; H still takes it out / puts it away, and taking one out picks its slot).
// LEFT-click (on the ground) / J does the held thing's main action: a weapon attacks (as before, aimed at the cursor),
// the shovel digs right where you clicked (he steps over, faces it and digs; on a map's X it's the real dig; hold the
// button to keep scooping), food is eaten, a pebble is thrown to the cursor, the map or the letter opens; with empty
// hands (or a thing with no action) it's a punch, as before. X (Use) / right-click on the hotbar uses the slot: the
// dock shows "X: Open the map" (a click on the prompt does it too) for anything that's used rather than aimed.
//   Village.Held.install(game) → game.held { kind(), visible(), primary(kind), steer(it), hints(), sync() }
//   Village.Held.paint3d(game, ctx, fr, x, y, propCanvas) · rigProp(game) · paint2d(game, c, X, Y, pose, small, A2, phase)
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, INV = V?.Inventory;
  if (!V || !INV) return;
  // the moments he's shown holding it (anything else: an eat, a dig, a pocket, sitting, in bed… it's tucked away)
  const SHOW = new Set(["idle", "walk", "run", "tiptoe", "fidget", "goto", "chat", "jumpStart", "air", "land", "atk", "airAtk", "emote", "huff", "pant"]);
  const nameOf = (k) => (INV.ITEMS[k]?.name ?? k).toLowerCase();
  const baseOf = (k) => INV.ITEMS[k]?.base ?? INV.baseOf?.(k) ?? String(k).split("~")[0];

  // ---- what LEFT-click / J does with it: { id, label (the J prompt), here (the click prompt, when it's aimed) }
  function primary(kind) {
    const d = kind && INV.ITEMS[kind]; if (!d || d.weapon) return null;
    const ix = V.Interactions?.primary?.(baseOf(kind)); if (ix) return ix;   // (creator C19: a thing with interactions: its combat move or its use)
    if (kind === "shovel") return { id: "dig", label: "Dig", here: "Dig here" };
    if (d.food) return { id: "eat", label: "Eat the " + nameOf(kind) };
    if (kind === "pebble") return { id: "throw", label: "Throw it", here: "Throw it there" };
    if (baseOf(kind) === "tmap") return { id: "use", label: "Open the map" };
    if (kind === "letter") return { id: "use", label: "Read the letter" };
    if (d.doc) return { id: "use", label: "Read “" + (d.name ?? kind) + "”" };   // (a document item, W4)
    if (kind === "pendant" || d.yarn) return { id: "use", label: "Look at it" };
    if (d.use && !d.wear) return { id: "use", label: "Show it off" };
    return null;   // (a feather, a stick, a knit, gold…: his fists, as with empty hands)
  }

  function install(game) {
    const { pc, inv } = game, arms = game.arms;
    const sfx = (n) => game.audio.sfx(n, { x: pc.x, y: pc.y });
    const H = { primary };
    game.held = H;

    // ---- what's in his hand: a weapon (arms.js draws it) → null here; else the active slot's thing
    H.kind = () => {
      if (pc.carrying || arms?.hand) return null;
      const s = inv.slots[inv.hot], d = s && INV.ITEMS[s.kind];
      return d && !d.weapon ? s.kind : null;
    };
    // …and whether he's showing it right now (the renderers ask)
    H.visible = () => {
      const k = H.kind();
      if (!k || game.special || !SHOW.has(pc.state) || game.cutscene?.playing) return null;
      return k;
    };
    // the sprite key of the held thing (a feather knows its bird, a map its X, a knit its colours)
    H.spriteKey = () => {
      const s = inv.slots[inv.hot]; if (!s) return null;
      if (s.kind === "feather") return INV.slotKey(s);
      const base = baseOf(s.kind), o = { kind: base };
      if (base !== s.kind) o.variant = s.kind;
      return P?.Props?.key?.(o) ?? s.kind;
    };
    H.iconKey = () => { const s = inv.slots[inv.hot]; return s ? INV.slotKey(s) : null; };

    // ---- the hotbar decides what's in his hand: picking a weapon's slot takes it out, anything else puts it away
    let syncing = false, autoKind = null, autoAt = -9;
    H.sync = () => {
      if (syncing || !arms) return;
      syncing = true;
      try {
        const s = inv.slots[inv.hot], w = s && INV.ITEMS[s.kind]?.weapon;
        if (w) { if (arms.hand !== w && arms.equip(w, true)) { autoKind = w; autoAt = performance.now(); if (w === "sword") game.sword?.drawn?.(); else sfx("pop"); } }
        else if (arms.hand) { const k = arms.hand; arms.putAway(true); if (k === "sword") game.sword?.sheathed?.(); else sfx("pat"); }
      } finally { syncing = false; }
    };
    const _setHot = inv.setHot;
    inv.setHot = (i, quiet = false) => { _setHot(i, quiet); H.sync(); };
    // (a right-click on a weapon's slot picks it, which already took it out: using it then shouldn't put it straight back)
    const _use = inv.use;
    inv.use = (i, ...rest) => {
      const k = inv.slots[i ?? (inv.isOpen ? inv.sel : inv.hot)]?.kind, w = k && INV.ITEMS[k]?.weapon;
      if (w && w === autoKind && arms?.hand === w && performance.now() - autoAt < 120) return true;
      return _use(i, ...rest);
    };
    // a weapon taken out any other way (H, the satchel, his voice): its hotbar slot becomes the active one
    if (arms) {
      const _equip = arms.equip;
      arms.equip = (kind, quiet = false) => {
        const r = _equip(kind, quiet);
        if (r && !syncing) {
          const j = inv.slots.slice(0, INV.HOT).findIndex((s) => s && INV.ITEMS[s.kind]?.weapon === kind);
          if (j >= 0 && j !== inv.hot) { syncing = true; try { _setHot(j, true); } finally { syncing = false; } }
        }
        return r;
      };
    }
    // (the label over the hotbar says it's in his hand)
    const _label = inv.heldLabel;
    inv.heldLabel = () => { const t = _label(); return t && !inv.isOpen && H.kind() && !/\)$/.test(t) ? t + " (in hand)" : t; };

    // ---- LEFT-click / J: the held thing's main action (weapons, empty hands and things with none go on as before)
    let pend = null;   // walking over to dig: { x, y, arrived }
    let hold = null;   // digging (to keep scooping while the button is held): { x, y, spot, started, t0 }
    const T = () => game.treasure;
    function spotAt(x, y) {
      const t = T(); if (!t?.spotNear) return null;
      return t.spotNear(x, y, 1.6);
    }
    function digNow(x, y) {
      const t = T(); if (!t?.digAt) return false;
      const ok = t.digAt(x, y);
      if (ok) hold = { x, y, spot: Boolean(t.dig?.spot), started: true, t0: game.t };
      return ok;
    }
    // where the blade goes in: just in front of his feet (the dig faces the camera); he steps so it lands on the click
    function digAt(x, y) {
      const t = T(); if (!t) return;
      const s = spotAt(x, y); if (s) { x = s.x; y = s.y; }
      if (t.canDig && !t.canDig(x, y)) { pc.say(Math.random() < 0.5 ? "Can't dig there." : "Too hard there.", "neutral"); return; }
      const sx = x, sy = y - 6, d = Math.hypot(sx - pc.x, sy - pc.y);
      if (d < 3) { pc.x = sx; pc.y = sy; digNow(x, y); return; }
      if (d > 220) { pc.say("That's too far away!", "neutral"); return; }
      // walk over (the controller's own "goto"), then dig on arrival
      pend = { x, y, sx, sy, arrived: false };
      pc.gotoT = { x: sx, y: sy, then: () => { if (pend) pend.arrived = true; } };
      pc.state = "goto"; pc.stateT = 0; pc.anim = "walk"; pc.fi = 0; pc.at = 0; pc.vx = pc.vy = 0;
    }
    // a pebble: flung in an arc to land where you clicked (or ahead of him)
    function throwTo(aim) {
      const i = inv.hot, kind = inv.slots[i]?.kind; if (!kind) return;
      const v = P.Controller.DV[pc.dir] ?? [0, 1];
      let tx = aim ? aim.x : pc.x + v[0] * 70, ty = aim ? aim.y : pc.y + v[1] * 50;
      const dx = tx - pc.x, dy = ty - pc.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, 150 / d);
      tx = pc.x + dx * k; ty = pc.y + dy * k;
      game.doSpecial("throwAway", { x: tx, y: ty, onEvent: (ev) => {
        if (ev !== "toss" || inv.slots[i]?.kind !== kind) return;
        inv.take(i);
        const ux = dx / d, uy = dy / d, o = inv.spawn(kind, pc.x + ux * 8, pc.y + uy * 6);
        const fl = 0.74;   // (its time in the air: up from his hand at 120 px/s, down under the yard's gravity)
        o.z = 26; o.vz = 120; o.vx = (tx - o.x) / fl * 0.8; o.vy = (ty - o.y) / fl * 0.8; o.falling = true; o.thrown = true; o.spin = (Math.random() < 0.5 ? -1 : 1) * 10;
      } });
    }
    H.steer = (it) => {
      // walking over to dig: on arrival, dig (or, if something stopped him, forget it)
      if (pend) {
        if (pend.arrived) { const q = pend; pend = null; if (Math.hypot(pc.x - q.sx, pc.y - q.sy) < 6 && H.kind() === "shovel") { pc.x = q.sx; pc.y = q.sy; digNow(q.x, q.y); } else pc.say("I can't get there.", "neutral"); }
        else if (pc.state !== "goto" || game.special) pend = null;
      }
      // holding the button: another scoop round at the same hole once one ends (not after a treasure's found)
      if (hold && !game.special && !T()?.dig) {
        const again = it.attackHeld && !hold.spot && H.kind() === "shovel" && !it.mx && !it.my && !it.jump && game.t - hold.t0 < 60 && ["idle", "walk", "fidget"].includes(pc.state);
        const h = hold; hold = null;
        if (again) { digNow(h.x, h.y); if (hold) hold.t0 = h.t0; }
      }
      if (!it.attack) return;
      const k = H.kind(), pr = primary(k);
      if (!pr || pc.state === "bow") return;
      // (it's the held thing's: Pip doesn't punch or swing)
      const aim = it.attackAim;
      it.attack = false; it.attackAim = null;
      it.any = Boolean(it.mx || it.my || it.jump || it.interact || it.drop || it.dash || it.emote);
      if (pr.id === "interact") { if (!game.modal?.() && !pend) V.Interactions?.attack?.(aim); return; }   // (creator C19: the yo-yo's snap, its combo, queued while a move plays; shared/village-interactions.js)
      if (game.busyMove() || game.modal?.() || pend) return;   // (digging: a click keeps him digging)
      if (game.special) game.endSpecial?.();   // (dancing or whistling along: he stops to do it)
      if (!["idle", "walk", "run", "tiptoe", "fidget", "chat", "village"].includes(pc.state)) return;
      if (pc.state === "fidget" || pc.state === "chat") { pc.state = "idle"; pc.anim = "idle"; pc.fi = 0; pc.at = 0; }
      if (pr.id === "dig") { if (aim) digAt(aim.x, aim.y); else { const s = spotAt(pc.x, pc.y + 6); if (s) digAt(s.x, s.y); else digNow(pc.x, pc.y + 6); } }
      else if (pr.id === "eat") inv.use(inv.hot);
      else if (pr.id === "throw") throwTo(aim);
      else if (pr.id === "use") inv.use(inv.hot);
    };

    // ---- the dock: what the click and J do with it ("Click: Dig here", "J: Dig")
    // (a thing that's used, not aimed: eaten, opened, read, looked at, put on: one Use prompt, X, that also takes a click)
    H.hints = () => {
      const k = H.kind(); if (!k || pc.carrying) return [];
      const pr = primary(k), dev = game.input?.device, J = dev === "gamepad" ? game.input.glyph("attack") : "J";
      const useIt = () => { game.unlock?.(); inv.use(inv.hot); };
      if (!pr) return INV.ITEMS[k]?.wear && dev !== "gamepad" ? [{ id: "heldUse", key: "X", label: "Put it on", onClick: useIt }] : [];
      if (dev === "gamepad") return [{ id: "heldJ", key: J, label: pr.label }];
      if (pr.id === "use" || pr.id === "eat") return [{ id: "heldUse", key: dev === "mouse" ? "Click" : "X", label: pr.label, onClick: useIt }];
      if (pr.here) return [{ id: "heldClick", key: "Click", label: pr.here, onClick: () => { game.input?.press?.("attack"); } }, { id: "heldJ", key: J, label: pr.label, onClick: () => { game.input?.press?.("attack"); } }];
      return [{ id: "heldJ", key: "Click / " + J, label: pr.label, onClick: () => { game.input?.press?.("attack"); } }];
    };

    // ---- start: the active slot and the weapon in hand agree
    if (arms?.hand) { const j = inv.slots.slice(0, INV.HOT).findIndex((s) => s && INV.ITEMS[s.kind]?.weapon === arms.hand); if (j >= 0 && j !== inv.hot) _setHot(j, true); else if (j < 0) H.sync(); }
    else H.sync();
    return H;
  }

  // ------------------------------------------------------------------------------------------------ the painters
  // (a thing with no little sprite of its own: its satchel icon, loaded once per kind; a handful at most)
  const iconImg = {};
  function icon(key) {
    if (iconImg[key] !== undefined) return iconImg[key];
    const url = INV.iconURL?.(key) || INV.iconURL?.(String(key).split(":")[0]); if (!url || !root.Image) return (iconImg[key] = null);
    const im = new Image(); im.src = url; return (iconImg[key] = im);
  }
  // 3D: a small thing sits in his right hand (the rig's own hand anchor, frame by frame), as in 2D; facing away, it's
  // in front of him, so behind him to us (phase 0: before his drawing, 1: after)
  function paint3d(game, ctx, fr, x, y, propCanvas, phase = 1) {
    const H = game.held, k = H?.visible(); if (!k || k === "shovel") return;
    const a = fr?.anchors; if (!a?.handR) return;
    if (phase !== (/^N/.test(game.pc.dir) ? 0 : 1)) return;
    const h = a.handR;
    const sp = propCanvas(H.spriteKey());
    if (sp) { ctx.drawImage(sp.c, Math.round(x + h.x - sp.w / 2), Math.round(y + h.y - sp.h / 2 + 1)); return; }
    const im = icon(H.iconKey()); if (im?.complete && im.naturalWidth) ctx.drawImage(im, Math.round(x + h.x - im.naturalWidth / 2), Math.round(y + h.y - im.naturalHeight / 2 + 1));
  }
  // 3D: the shovel is part of his drawing (lit and outlined with him): a prop on the rig (art3d/held-rig.js)
  function rigProp(game) { return game.held?.visible() === "shovel" ? { kind: "shovelHeld" } : null; }

  // 2D: the shovel, hand-pixelled per view (the shaft up past his shoulder, the blade up behind), and the small things
  const SH_PAL = { G: "#7a4a2a", H: "#c08048", h: "#8a5a30", M: "#c4c8d4", m: "#8c92a4", O: "#2a1c24" };
  const shC = {};
  function shovel2d(dx, dy) {
    const key = dx + "," + dy; if (shC[key]) return shC[key];
    const W = 32, Hh = 30, gx = 16, gy = 23, cells = new Map(), put = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < Hh) cells.set(y * W + x, c); };
    const L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    // the D-grip just below his fist, the ash handle up through it, then the steel blade
    put(gx - ux * 3 - nx, gy - uy * 3 - ny, "G"); put(gx - ux * 3, gy - uy * 3, "G"); put(gx - ux * 3 + nx, gy - uy * 3 + ny, "G");
    for (let i = -2; i <= 14; i++) put(gx + ux * i, gy + uy * i, i % 4 === 0 ? "h" : "H");
    for (let i = 15; i <= 18; i++) { const hw = i === 18 ? 0 : 1; for (let k = -hw; k <= hw; k++) put(gx + ux * i + nx * k, gy + uy * i + ny * k, k === 0 ? "M" : "m"); }
    const c = document.createElement("canvas"); c.width = W; c.height = Hh; const g = c.getContext("2d");
    // (outlined in the old style's ink, like everything else in it)
    for (const [i] of cells) { const x = i % W, y = (i / W) | 0; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = (y + oy) * W + x + ox; if (x + ox >= 0 && x + ox < W && y + oy >= 0 && y + oy < Hh && !cells.has(j)) { g.fillStyle = SH_PAL.O; g.fillRect(x + ox, y + oy, 1, 1); } } }
    for (const [i, ch] of cells) { g.fillStyle = SH_PAL[ch]; g.fillRect(i % W, (i / W) | 0, 1, 1); }
    return (shC[key] = { c, gx, gy });
  }
  // phase 0: before his sprite (behind him), 1: after (in front)
  function paint2d(game, c, X, Y, pose, small, A2, phase) {
    const H = game.held, k = H?.visible(); if (!k || !pose || !A2?.handAt) return;
    let view = { down: "front", up: "back", left: "side", right: "side" }[pose.dir] ?? "front", mirror = pose.dir === "left";
    if (A2.POSES?.[pose.name]?.emote) { view = "front"; mirror = false; }
    const h = A2.handAt(pose.name, view, pose.i); if (!h) return;
    const hx = mirror ? 31 - h.x : h.x + 1, hy = h.y + 1;
    if (k === "shovel") {
      if (phase !== 1) return;
      // side-on: up and back over his shoulder; from the front or the back: up beside him
      const s = view === "side" ? shovel2d(Math.round((mirror ? 29 : 2) - hx), Math.round(3 - hy)) : shovel2d(view === "back" ? 2 : -2, -11);   // (side-on: aimed so the blade shows just behind his head)
      c.drawImage(s.c, X + hx - s.gx, Y + hy - s.gy);
      return;
    }
    if (phase !== (view === "back" ? 0 : 1)) return;
    const sp = small(H.spriteKey()) ?? small(H.kind());
    if (sp) { c.drawImage(sp.c, Math.round(X + hx - sp.w / 2), Math.round(Y + hy - sp.h / 2)); return; }
    const im = icon(H.iconKey()); if (im?.complete && im.naturalWidth) c.drawImage(im, Math.round(X + hx - 3), Math.round(Y + hy - 3), 6, 6);
  }

  V.Held = { install, primary, paint3d, rigProp, paint2d };
})(typeof window !== "undefined" ? window : globalThis);
