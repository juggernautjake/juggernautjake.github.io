// Pip's Homestead: the core verbs on the things in a building (creator PLAN §26.4's wave A1, phase C40 step 40.3): HIDE,
// PEEK, CLIMB, RUMMAGE, KNOCK, PRY and the LOCK POSES, offered by the piece's animation set (Village.ActSets: a table
// hides him under it because it's a table, a wardrobe takes him inside, a crate is climbed and pried, a sack rummaged),
// and the other half of hiding: who SEES and HEARS him (Village.Hide), with Mom's game of hide-and-seek. Push, pull,
// drag, the heavy lift and the object kick are Village.Verbs' (shared/village-verbs.js); this file puts them in E's menu.
//
// E AND ⇧E: a piece with nothing of its own to do (a table, a bed) gets its family's first verb on E ("Hide under the
//   table"); a piece that already does something on E keeps it (a chest opens) and its family's verbs are on ⇧E (Shift+E;
//   the controller's RB + B; or a click on the second bubble, "⇧E Hide in the chest"): one verb runs straight away,
//   several open a small menu (↑ ↓ / W S, E / Enter to pick, Esc to close; the mouse too), the same in both styles.
// HIDE (behind, under, inside): he walks to it, crawls under / climbs in / crouches behind, and stays hidden until he
//   moves (any direction, jump or attack brings him out). E while hidden PEEKS (vb_peek_under, vb_peek_out,
//   vb_peek_round) and E again ducks back. Hidden, nobody sees him; peeking, someone close by (within 40 px) and facing
//   him does ("Peekaboo!"). Noises give him away to whoever HEARS them: Village.Hearing's walls and rooms (the same
//   path both ways: shared/village-hearing.js heardBy) and the scales' hearing (normal −22 dB; −6 dB a doubling past 32
//   px): crawling in −28 dB, a peek −32, coming out −26, a knock −6, rummaging −20, running −14, walking −26.
//   MOM'S HIDE-AND-SEEK (the C40 checkpoint, "hiding from Mom"): when he hides with Mom awake on his floor (and not
//   busy, not bedtime; once every two minutes at most), she plays: "One… two… three… ready or not, here I come!" She
//   looks in each room (her own walk, round the furniture), passing his hiding place too. Seen → "Found you, sweet pea!"
//   (a cuddle of hearts, never a scolding). Heard → "Hm? What was that little noise?" and she comes to look: found if
//   she gets there with him still there. Not found → "I give up! Come out, come out, wherever you are!" and when he
//   comes out, "You're the best hider in the whole valley!" She goes back to what she was doing after (her job waits:
//   an interrupt, shared/village-core.js).
//   Everyone else respects it too: the cast don't bark at a hidden Pip (village-cast.js), an owner can't catch him at
//   their things (village-contents.js nearOwner).
// CLIMB: onto a low piece (a crate, a stool: up to 16 px) — he stands on top (the house holds him: house.pipPerch, its
//   height his ground); any direction hops him down (vb_climb_down). A LADDER (the climb family: the attic hatch's): up
//   it rung by rung (vb_climb_ladder_up), and onto the floor it leads to when the piece says where (its `climb: { floor,
//   x, y }`), else a look round at the top and back down.
// RUMMAGE: a sack, a basket, a crate, a drawer (vb_rummage, 1.4 s): a loot roll from its table (the piece's
//   `rummage: { table }`, else by what it is: pantry_common, crate_small, drawer_odds, sea_trunk), once a day each;
//   "Just dust bunnies" is a find too. Moving off stops it.
// KNOCK (a locked door): vb_knock, then whoever's inside answers (the lock's owner, the family at home, the building's
//   cast): "Come in, sweetie!" and the door's unlocked by day; at night "Shh! Back to bed, Pip!"; nobody: "Nobody's home…"
// PRY: a nailed-down crate's lid comes off (vb_pry; its state lidded → open).
// THE LOCK POSES: Village.Contents' locks play vb_key_turn when a key opens one, vb_lockpick for as long as the
//   lockpicking minigame is open (a short one for the quick try), vb_pry when bars are bent or a window forced.
//   Village.Acts = { install(game, house, R), pieces(), options(ref), run(ref, verbId), press(key), menu, state() }
//   Village.Hide = { hidden(), peeking(), how(), state(), sees(who), hears(who, db), unseenBy(who), noise(db, why),
//     watchers(), seek(who, o), seeking(), stopSeek(why), N }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Acts) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } },
  };
  // ---- the numbers (scales §23: sight in px, hearing and noise in dB)
  const N = {
    sight: 140, sightCast: 80, cone: 80, touch: 16, peekSeen: 40, behindSeen: 34,   // px, degrees
    hearing: -22,                                                                   // the family's ears: normal
    noise: { hideIn: -28, peek: -32, out: -26, knock: -6, rummage: -20, run: -14, walk: -26, land: -12 },
    seekEvery: 120, seekStart: 2.2, seekPause: 1.4, seekGiveUp: 50,                  // s
    rummage: 1.4, climbMaxH: 16, ladderZ: 18, perchUp: 0.5,
  };
  const S = { game: null, house: null, R: null, bid: "building", test: false, pieces: new Map(), hide: null, perch: null, act: null, menu: null, shift: false, seek: null, seekT: -1e9, said: {}, wrapped: false, ev: new Map(), lastNoise: null };
  const AS = () => V.ActSets ?? null;
  const pcOf = () => S.game?.pc ?? null;
  const say = (t, m = "neutral") => { try { pcOf()?.say?.(t, m); } catch { /* */ } };
  const vsay = (who, t, m = "happy") => { try { S.game?.vil?.say?.(who, t, m); } catch { /* */ } };
  const sfx = (n, k = 0.5) => { const pc = pcOf(); try { S.game?.audio?.sfx?.(n, { x: pc?.x, y: pc?.y, k }); } catch { /* */ } };
  function on(type, fn) { (S.ev.get(type) ?? S.ev.set(type, new Set()).get(type)).add(fn); return () => S.ev.get(type)?.delete(fn); }
  function emit(type, d = {}) { for (const fn of [...(S.ev.get(type) ?? []), ...(S.ev.get("*") ?? [])]) { try { fn(Object.assign({ type }, d)); } catch (e) { console.warn("acts: " + type, e); } } }
  const dirOf = (dx, dy) => (V.dirOf ? V.dirOf(dx, dy) : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : (dy > 0 ? "S" : "N"));
  const DV = { E: [1, 0], SE: [0.707, 0.707], S: [0, 1], SW: [-0.707, 0.707], W: [-1, 0], NW: [-0.707, -0.707], N: [0, -1], NE: [0.707, -0.707] };

  // ============================================================================================== the pieces
  function slotOf(fid) { const FL = S.house?.FLOORS ?? []; for (let i = 0; i < FL.length; i++) if (FL[i]?._src?.id === fid) return i; return -1; }
  const HANDLED = new Set(["hide", "climb", "rummage", "knock", "pry"]);
  function build() {
    S.pieces.clear();
    const doc = S.R?.doc, H = S.house; if (!doc || !H || !AS()) return;
    const mv = new Map((V.Verbs?.movables?.() ?? []).map((m) => [m.ref, m]));
    for (const f of doc.floors ?? []) {
      const s = slotOf(f.id); if (s < 0) continue;
      for (const o of f.objects ?? []) {
        if (!o?.a || /^(editor|tile|role|npc|game|gen|room|reserve|bed|bg|stand-in):/.test(o.a)) continue;
        const it = H.itemById?.(s, o.id); if (!it) continue;
        const ref = f.id + "/" + o.id, ctx = { movable: mv.get(ref) ?? null, container: Boolean(o.container) || /^b:box:/.test(it.use ?? ""), lock: Boolean(o.lock || o.container?.lock) };
        const verbs = AS().playable(o.a, ctx).filter((v) => HANDLED.has(v.does) && !(v.does === "pry" && it.use && !/^b:(act|move):/.test(it.use)) && !(v.does === "knock" && !o.lock));
        const p = { ref, slot: s, fid: f.id, id: o.id, it, o, name: o.a, verbs, own: it.use && !/^b:act:/.test(it.use) ? it.use : null };
        if (!verbs.length && !ctx.movable) continue;
        if (verbs.length && !it.use) it.use = "b:act:" + ref;
        S.pieces.set(ref, p);
      }
    }
  }
  // its box on the floor: the nav rects the house made for it, else its footprint from the meta
  function boxOf(p) {
    const H = S.house, nav = H.nav?.[p.slot], it = p.it;
    const mine = (id) => id === p.id || (typeof id === "string" && id.startsWith(p.id) && /^(p?\d+)$/.test(id.slice(p.id.length)));
    const rs = nav?.obstacles?.().filter((r) => mine(r.id)) ?? [];
    if (rs.length) return { x0: Math.min(...rs.map((r) => r.x0)), y0: Math.min(...rs.map((r) => r.y0)), x1: Math.max(...rs.map((r) => r.x1)), y1: Math.max(...rs.map((r) => r.y1)) };
    const z = AS()?.size(p.name, it) ?? { w: 12, d: 10 }, y = it.y ?? 8;
    return { x0: it.x - z.w / 2, y0: y - z.d, x1: it.x + z.w / 2, y1: y };
  }
  function ptFree(slot, x, y, except = null) {
    const H = S.house, nav = H.nav?.[slot]; if (!nav) return false;
    if (H.roomAt && !H.roomAt(slot, x, y)) return false;
    for (const r of nav.obstacles?.() ?? []) { if (except && (r.id === except || String(r.id).startsWith(except))) continue; if (x > r.x0 - 2 && x < r.x1 + 2 && y > r.y0 - 1.5 && y < r.y1 + 1.5) return false; }
    return true;
  }
  // where he stands to use it (in front of it, else the nearest free side) and the way he faces it
  function approachOf(p) {
    const b = boxOf(p), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, q = S.house.pipIn();
    // (the free sides, the front first: the nearest wins, the front by a little)
    const sides = [[cx, b.y1 + 7, "N", 10], [b.x0 - 8, cy, "E", 0], [b.x1 + 8, cy, "W", 0], [cx, b.y0 - 7, "S", -6]].filter(([x, y]) => ptFree(p.slot, x, y, p.id));
    sides.sort((a, c) => (Math.hypot(a[0] - q.x, a[1] - q.y) - a[3]) - (Math.hypot(c[0] - q.x, c[1] - q.y) - c[3]));
    const s = sides[0] ?? [cx, b.y1 + 7, "N"];
    const fr = S.house.freeNear?.(p.slot, s[0], s[1]) ?? { x: s[0], y: s[1] };
    return { x: fr.x, y: fr.y, face: s[2], b, cx, cy };
  }

  // ============================================================================================== the options and E's menu
  const verbLabel = (p, v) => AS()?.label(v, p.name, p.o) ?? v.label;
  // ---- which verbs Pip knows (the special moves' way, Village.Moves, O67): a flag "verb:<verb>" (a scene's or a
  // building's) teaches one; every verb is his from the start today (cosy: nothing to earn yet, an owner question);
  // saved "pip-village-verbs" (false = locked again by hand); test play has every one unless "pip-moves-test" = "as-saved"
  const VERBS = ["hide", "climb", "rummage", "knock", "pry", "drag", "lift", "kick", "grab"], START = new Set(VERBS);
  const learnKey = "pip-village-verbs";
  function learned(does) {
    if (!VERBS.includes(does)) return true;
    if (V.BuildingRun?.test) { let t = null; try { t = localStorage.getItem("pip-moves-test"); } catch { /* */ } if (t !== "as-saved") return true; }
    const sv = ls.get(learnKey, {}) ?? {};
    if (sv[does] === false) return false;
    if (sv[does] || START.has(does)) return true;
    const fl = Object.assign({}, S.game?.vil?.flags ?? {}, S.game?.scenes?.flags ?? {}, ls.get("pip-building-flags", {}) ?? {});
    return Boolean(fl["verb:" + does]);
  }
  function learn(does, on = true) { const sv = ls.get(learnKey, {}) ?? {}; if (on) sv[does] = Date.now(); else sv[does] = false; ls.set(learnKey, sv); return true; }
  function options(ref) {
    const p = typeof ref === "string" ? S.pieces.get(ref) : ref; if (!p) return [];
    const out = [];
    for (const v of p.verbs) if (learned(v.does)) out.push({ id: v.id, does: v.does, how: v.how ?? null, label: verbLabel(p, v), run: () => doVerb(p, v) });
    for (const m of V.Verbs?.options?.(p.ref) ?? []) if (learned(m.id)) out.push({ id: m.id, does: m.id, label: m.label, run: m.run });
    return out;
  }
  // the extras ⇧E offers: everything but what E already does
  function extras(p) {
    const all = options(p); if (!all.length) return [];
    if (p.own) { const mvE = /^b:move:/.test(p.own) ? V.Verbs?.options?.(p.ref)?.[0]?.id : null; return all.filter((o) => o.id !== mvE); }
    return all.slice(1);
  }
  const busy = () => { const g = S.game, H = S.house; return !g || !H?.inside || H.t || H.pageOpen || H.reading || g.story?.isOpen || g.cutscene?.playing || g.scenes?.locked?.() || S.menu; };
  const canAct = () => { const pc = pcOf(), g = S.game; return pc && !busy() && !S.hide && !S.perch && !S.act && !V.Verbs?.carrying?.() && !g?.busyMove?.() && ["idle", "walk", "run", "fidget", "tiptoe", "village"].includes(pc.state) && !pc.carrying && (pc.z ?? 0) < 1; };   // (dancing along to the banjo is only idling: a verb takes over from it)
  // (tests and the dev console: everything let go at once, no animation)
  function reset() { if (S.menu) closeMenu(); if (S.seek) stopSeek("reset"); S.hide = null; S.perch = null; S.act = null; if (S.house) S.house.pipPerch = null; const g = S.game; if (g?.special && /^vb_/.test(g.special.anim)) { g.special.onDone = null; g.endSpecial?.(); } return true; }
  function doVerb(p, v) {
    const g = S.game; if (g?.special && !g.busyMove?.()) g.endSpecial?.();
    if (!canAct()) return false;
    switch (v.does) {
      case "hide": return hideIn(p, v.how ?? "behind");
      case "climb": return climb(p, v.how ?? "onto");
      case "rummage": return rummage(p);
      case "knock": return knock(p);
      case "pry": return pry(p);
    }
    return false;
  }
  // ---- the menu (a small list over the game, both styles alike; keys, the controller and the mouse)
  function menuEl() {
    const host = S.game?.overlay ?? root.document?.body; if (!host) return null;
    if (S.menuEl?.isConnected) return S.menuEl;
    const e = root.document.createElement("div"); e.className = "pip-acts-menu";
    e.style.cssText = "position:absolute;left:50%;bottom:18%;transform:translateX(-50%);z-index:8;min-width:220px;max-width:min(360px,90%);background:#2a1c24ee;border:2px solid #8a6a44;border-radius:8px;padding:6px;font:14px/1.3 system-ui,sans-serif;color:#f6ead0;box-shadow:0 6px 18px #0008;display:none";
    host.appendChild(e); S.menuEl = e; return e;
  }
  function drawMenu() {
    const M = S.menu, e = menuEl(); if (!M || !e) return;
    e.innerHTML = `<div style="font-size:11px;opacity:.75;padding:2px 6px 5px">${esc(M.title)}</div>` + M.opts.map((o, i) => `<button type="button" data-i="${i}" style="display:block;width:100%;text-align:left;margin:2px 0;padding:6px 9px;border-radius:5px;border:1px solid ${i === M.sel ? "#e8c27a" : "transparent"};background:${i === M.sel ? "#5a3a2a" : "transparent"};color:inherit;font:inherit;cursor:pointer">${esc(o.label)}</button>`).join("") + `<div style="font-size:11px;opacity:.6;padding:4px 6px 1px">↑ ↓ choose · E pick · Esc close</div>`;
    e.style.display = "block";
    e.querySelectorAll("button").forEach((b) => b.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); ev.preventDefault(); choose(+b.dataset.i); }));
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function openMenu(p, opts) {
    if (!opts.length) return false;
    if (opts.length === 1) { opts[0].run(); return true; }
    S.menu = { p, opts, sel: 0, title: "What shall Pip do?" }; drawMenu(); sfx("tick", 0.4); emit("acts.menu", { ref: p.ref, n: opts.length });
    return true;
  }
  function closeMenu() { S.menu = null; if (S.menuEl) S.menuEl.style.display = "none"; try { S.game?.input?.clear?.(); } catch { /* */ } }
  function choose(i) { const M = S.menu; if (!M) return; const o = M.opts[i]; closeMenu(); if (o) { emit("acts.pick", { ref: M.p.ref, id: o.id }); o.run(); } }
  function menuKey(e) {
    if (!S.menu) return;
    const k = e.key; e.stopPropagation(); e.preventDefault();
    if (e.type !== "keydown") return;
    if (k === "Escape" || k === "q" || k === "Q") closeMenu();
    else if (k === "ArrowDown" || k === "s" || k === "S") { S.menu.sel = (S.menu.sel + 1) % S.menu.opts.length; drawMenu(); }
    else if (k === "ArrowUp" || k === "w" || k === "W") { S.menu.sel = (S.menu.sel + S.menu.opts.length - 1) % S.menu.opts.length; drawMenu(); }
    else if ((k === "e" || k === "E" || k === "Enter" || k === " ") && !e.repeat) choose(S.menu.sel);
  }
  // (Shift held, or the controller's RB: E means ⇧E)
  function shiftHeld() {
    if (S.shift) return true;
    try { for (const gp of root.navigator?.getGamepads?.() ?? []) if (gp?.buttons?.[5]?.pressed) return true; } catch { /* */ }
    return false;
  }
  function focused() { const H = S.house; if (!H?.inside || !H.focus) return null; for (const p of S.pieces.values()) if (p.slot === H.floor && p.id === H.focus) return p; return null; }
  // the nearest piece with verbs within a step of him (E may be on something else: the lamp over the table)
  function nearPiece() {
    const H = S.house, q = H.pipIn(); let best = null, bd = 12;
    for (const p of S.pieces.values()) { if (p.slot !== H.floor || !p.verbs.length) continue; const b = boxOf(p), dx = Math.max(b.x0 - q.x, 0, q.x - b.x1), dy = Math.max(b.y0 - q.y, 0, q.y - b.y1), d = Math.hypot(dx, dy * 1.2); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  // what ⇧E offers where he is: the focused piece's extras, a locked door's knock, else the nearest piece's verbs
  function focusedOpts() {
    const p = focused(); if (p) { const x = extras(p); if (x.length) return { p, x }; }
    const n = nearPiece(); if (n && n !== p && !(S.house.focus === n.id && !n.own)) { const x = options(n); if (x.length) return { p: n, x }; }
    const H = S.house, it = H?.focus ? H.itemById?.(H.floor, H.focus) : null, m = /^b:door:(.+)$/.exec(it?.use ?? "");
    const e = m ? V.Contents?.locks?.get?.(m[1]) : null;
    if (e && V.Contents.isLocked?.(e.L) && !e.broken) return { p: { ref: m[1], id: it.id, it, slot: H.floor, door: true }, x: [{ id: "knock", does: "knock", label: "Knock on " + (e.title ?? "the door"), run: () => knockDoor(m[1]) }] };
    return null;
  }

  // E first (game.js press → Village.Acts.press): hidden, up on something, carrying, the menu — then ⇧E
  function press(key) {
    if (key !== "E" || !S.house?.inside) return false;
    if (S.menu) { choose(S.menu.sel); return true; }
    if (S.hide) { if (S.hide.phase === "hidden") togglePeek(); return true; }
    if (S.perch) { if (S.perch.phase === "up") climbDown(); return true; }
    if (S.act) return true;
    if (V.Verbs?.carrying?.()) { V.Verbs.setDown(); return true; }
    if (shiftHeld() && !busy()) { const F = focusedOpts(); if (F?.x.length) return openMenu(F.p, F.x); }
    return false;
  }

  // ============================================================================================== HIDE and PEEK
  const HIDE_ANIM = { under: ["vb_crawl_under", "vb_hide_under", "vb_peek_under", "vb_crawl_under"], inside: ["vb_climb_into", "vb_hide_inside", "vb_peek_out", "vb_climb_down"], behind: [null, "vb_hide_crouch", "vb_peek_round", null] };
  function hideSpot(p, how) {
    const a = approachOf(p), b = a.b;
    if (how === "under") return { ...a, x: a.cx, y: b.y0 + (b.y1 - b.y0) * 0.62, ax: a.x, ay: a.y, face: "S" };
    if (how === "inside") return { ...a, x: a.cx, y: b.y1 - 1.2, ax: a.x, ay: a.y, face: "S" };
    // behind: at its back (the side away from where it faces: a settee turned west has its back to the east) when
    // there's room, else at an end of it (crouched low)
    const back = { S: [0, -1], N: [0, 1], E: [-1, 0], W: [1, 0] }[String(p.it.rot ?? p.o.rot ?? "S").slice(-1)] ?? [0, -1];
    const at = (v) => [v[0] < 0 ? b.x0 - 6 : v[0] > 0 ? b.x1 + 6 : a.cx, v[1] < 0 ? b.y0 - 5 : v[1] > 0 ? b.y1 + 5 : (b.y0 + b.y1) / 2];
    const ends = back[0] ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
    const tries = [back, ...ends].map((v) => [...at(v), v]);
    const c = tries.find(([x, y]) => ptFree(p.slot, x, y, p.id)) ?? [a.x, a.y, back];
    return { ...a, x: c[0], y: c[1], ax: c[0], ay: c[1], face: "S", side: c[2] === back ? "back" : "end", back, ccx: a.cx, ccy: (b.y0 + b.y1) / 2 };
  }
  function hideIn(p, how) {
    const H = S.house, pc = pcOf(), sp = hideSpot(p, how);
    S.act = { kind: "walk", p };
    H.walkTo(sp.ax, sp.ay, { face: sp.face, then: () => { S.act = null; enterHide(p, how, sp); } });
    emit("hide.go", { ref: p.ref, how });
    void pc; return true;
  }
  function placeAt(x, y, z = 0) { const H = S.house, pc = pcOf(), o = H.origin(H.floor); pc.x = o.x + x; pc.y = o.y + y; pc.vx = pc.vy = 0; H.pipPerch = { floor: H.floor, x, y, z }; }
  function enterHide(p, how, sp) {
    const g = S.game, pc = pcOf(), H = S.house, q = H.pipIn(), A = HIDE_ANIM[how];
    S.hide = { p, how, sp, phase: "in", t: 0, from: { x: q.x, y: q.y }, peek: false, since: g.t, seen: null };
    pc.dir = sp.face; placeAt(q.x, q.y);
    const dur = A[0] ? g.doSpecial(A[0], { force: true, onDone: () => hiddenNow() }) : 0;
    S.hide.dur = Math.max(0.25, dur || 0.25);
    if (!A[0]) hiddenNow();
    noise(N.noise.hideIn, "hideIn");
    if (!S.said.hint) { S.said.hint = true; setTimeout(() => say("Shh… (E: peek · move: come out)", "happy"), 400); }
    emit("hide.in", { ref: p.ref, how });
  }
  function hiddenNow() {
    const h = S.hide; if (!h) return;
    h.phase = "hidden"; h.t = 0; placeAt(h.sp.x, h.sp.y); pcOf().dir = h.sp.face;
    S.game.doSpecial(HIDE_ANIM[h.how][1], { force: true, onDone: () => { if (S.hide === h && !h.swap) comeOut("moved"); } });
    emit("hide.hidden", { ref: h.p.ref, how: h.how });
    maybeSeek();
  }
  function togglePeek() {
    const h = S.hide, g = S.game, pc = pcOf(); if (!h || h.phase !== "hidden" || !g.special) return;
    h.peek = !h.peek; const an = HIDE_ANIM[h.how][h.peek ? 2 : 1];
    if (!root.Pip?.Anims?.get?.(an)) return;
    g.special.anim = an; pc.anim = an; pc.fi = 0; pc.at = 0;
    if (h.peek) noise(N.noise.peek, "peek");
    emit("hide.peek", { on: h.peek });
  }
  function comeOut(why = "moved") {
    const h = S.hide; if (!h || h.phase === "out") return false;
    h.phase = "out"; h.t = 0; h.peek = false; const q = S.house.pipIn(); h.from = { x: q.x, y: q.y };
    const an = HIDE_ANIM[h.how][3];
    noise(N.noise.out, "out");
    const done = () => { if (S.hide !== h) return; S.hide = null; S.house.pipPerch = null; placeAt(h.sp.ax, h.sp.ay); S.house.pipPerch = null; emit("hide.out", { ref: h.p.ref, why }); if (S.seek?.won) seekWon(); };
    if (an) { h.dur = S.game.doSpecial(an, { force: true, onDone: done }) || 0.4; } else { h.dur = 0.01; done(); }
    return true;
  }
  // (each frame: easing him in or out of the hiding place while the crawl plays)
  function hideTick(dt) {
    const h = S.hide; if (!h) return;
    h.t += dt;
    if (S.house.floor !== h.p.slot || !S.house.inside) { S.hide = null; S.house.pipPerch = null; return; }
    if (h.phase === "in") { const k = clamp(h.t / (h.dur ?? 0.4), 0, 1); placeAt(h.from.x + (h.sp.x - h.from.x) * k, h.from.y + (h.sp.y - h.from.y) * k); }
    else if (h.phase === "out") { const k = clamp(h.t / (h.dur ?? 0.4), 0, 1); placeAt(h.from.x + (h.sp.ax - h.from.x) * k, h.from.y + (h.sp.ay - h.from.y) * k); }
    else if (h.phase === "hidden") { placeAt(h.sp.x, h.sp.y); if (S.game.special == null) comeOut("ended"); }
  }

  // ============================================================================================== CLIMB
  function climb(p, how) {
    const H = S.house, a = approachOf(p), z = AS()?.size(p.name, p.it)?.h ?? 10;
    if (how === "onto" && z > N.climbMaxH) { say("Too tall to climb!", "neutral"); return false; }
    S.act = { kind: "walk", p };
    H.walkTo(a.x, a.y, { face: a.face, then: () => { S.act = null; if (how === "ladder") ladderUp(p, a); else climbOnto(p, a, z); } });
    return true;
  }
  function climbOnto(p, a, z) {
    const g = S.game, q = S.house.pipIn(), b = a.b;
    S.perch = { p, how: "onto", phase: "upping", t: 0, z0: 0, z1: z, from: { x: q.x, y: q.y }, to: { x: (b.x0 + b.x1) / 2, y: b.y1 + 0.6 }, back: { x: a.x, y: a.y }, dur: 0.5 };
    pcOf().dir = a.face;
    g.doSpecial("vb_climb_onto", { force: true, onDone: () => { const P = S.perch; if (P?.p === p) { P.phase = "up"; P.t = 0; } } });
    sfx("thump", 0.4); emit("climb.up", { ref: p.ref, how: "onto", z });
    if (!S.said.top) { S.said.top = true; setTimeout(() => say(pick(["I can see the whole room from up here!", "I'm the king of the castle!"]), "excited"), 700); }
    return true;
  }
  function climbDown() {
    const P = S.perch, g = S.game; if (!P || P.phase !== "up") return false;
    if (P.how === "ladder") return ladderDown();
    P.phase = "downing"; P.t = 0; P.from = { ...P.to };
    g.doSpecial("vb_climb_down", { force: true, onDone: () => { if (S.perch !== P) return; S.perch = null; placeAt(P.back.x, P.back.y); S.house.pipPerch = null; emit("climb.down", { ref: P.p.ref }); } });
    noise(N.noise.land, "land");
    return true;
  }
  function ladderUp(p, a) {
    const g = S.game, q = S.house.pipIn();
    S.perch = { p, how: "ladder", phase: "upping", t: 0, z0: 0, z1: N.ladderZ, from: { x: q.x, y: q.y }, to: { x: (a.b.x0 + a.b.x1) / 2, y: Math.max(a.b.y1, q.y - 4) + 1 }, back: { x: a.x, y: a.y }, dur: 1.3 };
    pcOf().dir = "N";
    g.doSpecial("vb_climb_ladder_up", { force: true, until: 1.3, onDone: () => ladderTop(p) });
    emit("climb.up", { ref: p.ref, how: "ladder" });
    return true;
  }
  function ladderTop(p) {
    const P = S.perch; if (!P || P.p !== p) return;
    const to = p.o.climb ?? null, slot = to?.floor != null ? (typeof to.floor === "number" ? to.floor : slotOf(to.floor)) : -1;
    if (slot >= 0 && to.x != null && to.y != null) {
      S.perch = null; S.house.pipPerch = null;
      S.house.debug?.go?.(slot, to.x, to.y); pcOf().dir = "S";
      sfx("step", 0.5); emit("climb.through", { ref: p.ref, floor: slot }); say(pick(["Up I go!", "Made it!"]), "happy");
      return;
    }
    P.phase = "up"; P.t = 0; pcOf().dir = "N";
    say(pick(["It's dark and dusty up here… and there's a spider. Nope!", "Cobwebs! Achoo! Down I go."]), "neutral");
    setTimeout(() => { if (S.perch === P && P.phase === "up") ladderDown(); }, 1600);
  }
  function ladderDown() {
    const P = S.perch, g = S.game; if (!P) return false;
    P.phase = "downing"; P.t = 0; P.dur = 1.0;
    g.doSpecial("vb_climb_ladder_down", { force: true, until: 1.0, onDone: () => { if (S.perch !== P) return; S.perch = null; placeAt(P.back.x, P.back.y); S.house.pipPerch = null; pcOf().dir = "S"; emit("climb.down", { ref: P.p.ref }); } });
    return true;
  }
  function perchTick(dt, it) {
    const P = S.perch; if (!P) return;
    if (S.house.floor !== P.p.slot || !S.house.inside) { S.perch = null; S.house.pipPerch = null; return; }
    P.t += dt;
    if (P.phase === "upping") { const k = clamp(P.t / P.dur, 0, 1), kk = P.how === "ladder" ? 1 : clamp(k * 1.6, 0, 1); placeAt(P.from.x + (P.to.x - P.from.x) * kk, P.from.y + (P.to.y - P.from.y) * kk, P.z0 + (P.z1 - P.z0) * (P.how === "ladder" ? k : Math.sin(k * Math.PI / 2))); }
    else if (P.phase === "up") { placeAt(P.to.x, P.to.y, P.z1); if (it && (Math.hypot(it.mx, it.my) > 0.3 || it.jump || it.attack || it.dash)) { it.mx = it.my = 0; it.jump = it.attack = it.dash = false; climbDown(); } }
    else if (P.phase === "downing") { const k = clamp(P.t / (P.how === "ladder" ? P.dur : 0.45), 0, 1); const from = P.to; placeAt(from.x + (P.back.x - from.x) * (P.how === "ladder" ? k : k * k), from.y + (P.back.y - from.y) * (P.how === "ladder" ? k : k * k), P.z1 * (1 - (P.how === "ladder" ? k : k * k))); }
  }

  // ============================================================================================== RUMMAGE, KNOCK, PRY
  const LOOT_BY = [[/sack|basket|bin|flour|potato|grain/, "pantry_common"], [/crate|barrel/, "crate_small"], [/drawer|dresser|cupboard|hutch|bureau|desk/, "drawer_odds"], [/trunk|chest/, "sea_trunk"]];
  const dayKey = () => { try { return V.Contents?.day?.(S.game) ?? Math.floor(Date.now() / 864e5); } catch { return Math.floor(Date.now() / 864e5); } };
  const rumKey = () => "pip-building-rummaged:" + S.bid + (S.test ? ":test" : "");
  function rummage(p) {
    const H = S.house, a = approachOf(p);
    S.act = { kind: "walk", p };
    H.walkTo(a.x, a.y, { face: a.face, then: () => {
      S.act = { kind: "rummage", p, t0: S.game.t };
      noise(N.noise.rummage, "rummage");
      S.game.doSpecial("vb_rummage", { force: true, until: N.rummage, onDone: () => { const A = S.act; S.act = null; if (A?.p !== p) return; if ((S.game.t - A.t0) < N.rummage - 0.15) { say("I'll look properly later.", "neutral"); return; } found(p); } });
      sfx("rustle", 0.6); emit("rummage.start", { ref: p.ref });
    } });
    return true;
  }
  function found(p) {
    const sv = ls.get(rumKey(), {}) ?? {}, d = dayKey();
    if (sv[p.ref] === d) { say(pick(["Nothing new in here today.", "I already looked in there!"]), "neutral"); emit("rummage.done", { ref: p.ref, got: [], again: true }); return; }
    sv[p.ref] = d; ls.set(rumKey(), sv);
    const table = p.o.rummage?.table ?? LOOT_BY.find(([r]) => r.test(p.name))?.[1] ?? "drawer_odds";
    let got = []; try { got = V.Contents?.roll?.(table, { game: S.game, rolls: 1 }) ?? []; } catch (e) { console.warn("acts: rummage roll", e); }
    got = got.filter((g) => g?.kind).slice(0, 2);
    const inv = S.game.inv, nm = (k) => (V.Inventory?.ITEMS?.[k]?.name ?? k).toLowerCase();
    const kept = []; for (const g of got) { try { if (inv?.add?.(g.kind, g.n ?? 1) !== false) kept.push(g); } catch { /* */ } }
    if (kept.length) { sfx("pop", 0.6); say("Ooh! " + kept.map((g) => (g.n > 1 ? g.n + " " : "a ") + nm(g.kind)).join(" and ") + "!", "excited"); }
    else say(pick(["Just dust bunnies.", "Nothing but crumbs. And a button! …No, just crumbs.", "Empty. Oh well!"]), "neutral");
    emit("rummage.done", { ref: p.ref, got: kept, table });
  }
  function pry(p) {
    const H = S.house, a = approachOf(p);
    S.act = { kind: "walk", p };
    H.walkTo(a.x, a.y, { face: a.face, then: () => {
      S.act = { kind: "pry", p };
      S.game.doSpecial("vb_pry", { force: true, onDone: () => { S.act = null; const it = p.it, sts = V.Interior?.sprites?.["3d"]?.[p.name]?.meta?.states ?? []; if (sts.includes("open")) it.st = "open"; sfx("clunk", 0.6); say(pick(["Creeeak… pop! The lid's off.", "Got it open!"]), "happy"); p.verbs = p.verbs.filter((v) => v.does !== "pry"); emit("pry.done", { ref: p.ref }); } });
    } });
    return true;
  }
  // KNOCK: on a locked door; whoever is home answers
  function whoIsHome(e) {
    const H = S.house, out = [];
    const owner = e?.owner ?? e?.L?.owner ?? null;
    for (const id of ["mom", "grandpip"]) { const f = H.followers?.[id]; if (f) out.push({ id, f, own: owner === id || !owner }); }
    for (const c of S.game?.cast?.list?.() ?? []) if (c.floor != null && c.where !== "out" && c.where !== "away") out.push({ id: c.id, f: null, own: owner === c.id || (!owner && out.length === 0) });
    out.sort((a, b) => Number(b.own) - Number(a.own));
    return out;
  }
  function knockDoor(ref) {
    const C = V.Contents, e = C?.locks?.get?.(ref); if (!e || !canAct()) return false;
    const g = S.game, pc = pcOf();
    S.act = { kind: "knock", ref };
    g.doSpecial("vb_knock", { force: true, onDone: () => { S.act = null; } });
    noise(N.noise.knock, "knock");
    emit("knock", { ref });
    const night = Boolean(g.vil?.house?.night || g.vil?.flags?.bed) || (g.vil?.clock?.st?.dark ?? 0) > 0.85;
    setTimeout(() => {
      const home = whoIsHome(e), w = home[0];
      if (!w) { say(pick(["Nobody's home…", "Hello-o? …Nobody."]), "sad"); emit("knock.answer", { ref, who: null }); return; }
      if (night) { vsay(w.id, w.id === "mom" ? "Shh! Back to bed, Pip!" : w.id === "grandpip" ? "Hrmph… it's the middle of the night, sprout." : "Who's knocking at this hour? Off home with you, little one.", "neutral"); emit("knock.answer", { ref, who: w.id, open: false }); return; }
      const line = w.id === "mom" ? "Coming! …Oh, it's you, sweetie. Come in!" : w.id === "grandpip" ? "Who's that? Ah, sprout! Come on in." : pick(["Coming! …Oh, hello, Pip! Come in, come in.", "Who's there? Why, it's young Pip! In you come."]);
      vsay(w.id, line, "happy");
      if (w.own) { try { C.unlock(e.L); C.setOpen?.(ref, true); } catch (er) { console.warn("acts: knock unlock", er); } sfx("latch", 0.6); }
      emit("knock.answer", { ref, who: w.id, open: Boolean(w.own) });
    }, 1300);
    void pc; return true;
  }
  function knock(p) { const ref = p.ref; const e = V.Contents?.locks?.get?.(ref); if (e) return knockDoor(ref); const a = approachOf(p); S.house.walkTo(a.x, a.y, { face: a.face, then: () => { S.game.doSpecial("vb_knock", { force: true }); noise(N.noise.knock, "knock"); setTimeout(() => say("Knock knock! …Who's there? …Nobody. Hee hee.", "happy"), 1100); } }); return true; }

  // ============================================================================================== SEEING and HEARING (Village.Hide)
  const hidden = () => Boolean(S.hide && S.hide.phase !== "out");
  const peeking = () => Boolean(S.hide?.phase === "hidden" && S.hide.peek);
  // who could see or hear him on his floor: the family (the house's followers) and the building's cast
  function watchers() {
    const H = S.house; if (!H?.inside) return [];
    const out = [];
    for (const id of ["mom", "grandpip"]) { const f = H.followers?.[id]; if (!f || f.floor !== H.floor || f.hide || f.bed || f.lap) continue; out.push({ id, x: f.x, y: f.y, dir: f.look ?? f.dir ?? "S", family: true, moving: Boolean(f.moving) }); }
    for (const b of S.game?.cast?.bodies?.(H.floor) ?? []) out.push({ id: b.id, x: b.x, y: b.y, dir: b.dir ?? null, family: false });
    return out;
  }
  function sees(w0) {
    const w = typeof w0 === "string" ? watchers().find((q) => q.id === w0) : w0; if (!w) return false;
    const H = S.house, q = H.pipIn(), dx = q.x - w.x, dy = q.y - w.y, d = Math.hypot(dx, dy * 1.3);
    const range = w.family ? N.sight : N.sightCast;
    if (d > range) return false;
    // (another room: only through the doorway between, and close)
    const ra = H.roomAt?.(H.floor, w.x, w.y)?.id ?? null, rb = H.roomAt?.(H.floor, q.x, q.y)?.id ?? null;
    if (ra && rb && ra !== rb) { const linked = (S.game.hearing?.links?.() ?? []).includes(H.floor + ":" + ra + "|" + rb); if (!linked || d > 70) return false; }
    const v = w.dir && DV[w.dir] ? DV[w.dir] : null, inCone = !v || d < 1 || (dx * v[0] + dy * v[1]) / (Math.hypot(dx, dy) || 1) >= Math.cos(N.cone * Math.PI / 180);
    const h = S.hide;
    if (h && h.phase === "hidden") {
      if (h.peek) return d < N.peekSeen && inCone;
      if (h.how === "behind") { const bv = h.sp.back ?? [0, -1], wx = w.x - h.sp.ccx, wy = w.y - h.sp.ccy; return wx * bv[0] + wy * bv[1] > 2 && d < N.behindSeen && inCone; }   // (walking round behind the settee: there he is)
      return false;
    }
    if (h && h.phase === "in") return d < N.touch && inCone;
    return d < N.touch || inCone;
  }
  // a noise of db (at him) heard by someone: the walls and rooms on the way (Village.Hearing.heardBy), their hearing
  function hears(w0, db) {
    const w = typeof w0 === "string" ? (watchers().find((q) => q.id === w0) ?? { id: w0 }) : w0;
    const Hr = S.game?.hearing;
    if (Hr?.heardBy) { const r = Hr.heardBy(w.family === false ? { x: S.house.origin(S.house.floor).x + w.x, y: S.house.origin(S.house.floor).y + w.y } : w.id, db, { hearing: N.hearing }); if (r) return r.heard; }
    if (w.x == null) return false;
    const q = S.house.pipIn(), d = Math.hypot(q.x - w.x, (q.y - w.y) * 1.3);
    return V.Scales?.heard ? V.Scales.heard(db, d, N.hearing) : db - 6 * Math.log2(Math.max(1, d / 32)) >= N.hearing;
  }
  const unseenBy = (who) => hidden() && !sees(who);
  function noise(db, why = "") {
    S.lastNoise = { db, why, t: S.game?.t ?? 0 };
    emit("noise", { db, why });   // (D-SUS-2: the farm's critters hear it too, shared/village-critter-acts.js)
    const sk = S.seek; if (!sk || sk.found || sk.won) return;
    if (hears(sk.who, db)) { const q = S.house.pipIn(); sk.heard = { x: q.x, y: q.y, t: S.game.t }; emit("seek.heard", { who: sk.who, why, db }); }
  }

  // ---- Mom's hide-and-seek
  function seekerFree(who) {
    const g = S.game, n = g?.vil?.npcs?.[who], f = S.house?.followers?.[who];
    if (!n || !f || f.floor !== S.house.floor || f.bed || f.hide || f.climb) return false;
    if (g.vil.house?.night || g.vil.flags?.bed || g.vil.flags?.scene || n.sceneBy || n.attention || n.interrupt || n.pending) return false;
    return Boolean(g.scenes);
  }
  function maybeSeek() {
    const g = S.game; if (!g || S.seek || (g.t - S.seekT) < N.seekEvery) return;
    const h = S.hide; setTimeout(() => { if (S.hide === h && h?.phase === "hidden" && !S.seek && seekerFree("mom")) seek("mom"); }, N.seekStart * 1000);
  }
  function route(who, o = {}) {
    const H = S.house, F = H.FLOORS?.[H.floor]?._src, f = H.followers[who], pts = [];
    if (o.route) return o.route.map(([x, y]) => ({ x, y }));
    for (const r of F?.rooms ?? []) for (const z of r.area?.rects ?? []) { const x = (z[0] + z[2]) / 2, y = (z[1] + z[3]) / 2; const p = H.freeNear?.(H.floor, x, y) ?? { x, y }; pts.push(p); }
    const out = []; let at = { x: f.x, y: f.y };
    while (pts.length && out.length < 4) { pts.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y)); const p = pts.shift(); if (Math.hypot(p.x - at.x, p.y - at.y) < 24) continue; out.push(p); at = p; }
    // (past his hiding place, near the end: she walks right by)
    const sp = S.hide?.sp; if (sp) { const by = H.freeNear?.(H.floor, sp.ax + 16, sp.ay + 10) ?? { x: sp.ax + 16, y: sp.ay + 10 }; out.splice(Math.max(1, out.length - 1), 0, by); }
    return out;
  }
  // (Mom's walk while she seeks: the scene player's indoor target, which the house asks first; game.scenes may come
  // after the building, so it's wrapped when she starts too)
  function wrapScenes() {
    const SC = S.game?.scenes; if (!SC || SC._acts) return Boolean(SC);
    SC._acts = true; const t0 = SC.indoorTarget;
    SC.indoorTarget = function (n) { const sk = S.seek; if (sk && n?.id === sk.who && sk.T) return { face: undefined, ...sk.T }; return t0 ? t0.call(this, n) : null; };
    return true;
  }
  function seek(who = "mom", o = {}) {
    const g = S.game, n = g?.vil?.npcs?.[who], f = S.house?.followers?.[who];
    if (!n || !f || !wrapScenes()) return false;
    if (S.seek) stopSeek("again");
    if (o.at) { f.x = o.at[0]; f.y = o.at[1]; if (o.face) f.dir = o.face; }   // (tests: where she starts)
    const sk = S.seek = { who, pts: route(who, o), i: -1, T: { floor: f.floor, x: f.x, y: f.y, seat: null, hide: false }, pause: 0, t: 0, found: false, won: false, heard: null, saidT: 0, started: g.t, look: 0, by: null };
    S.seekT = g.t;
    // (her own job waits right where it is while she plays: an interrupt, resumed after)
    n.interrupt = (function* () { while (S.seek === sk) yield 0.25; })();
    vsay(who, "One… two… three… ready or not, here I come!", "happy");
    emit("seek.start", { who, route: sk.pts.map((p) => [Math.round(p.x), Math.round(p.y)]) });
    sk.pause = 1.6;
    return true;
  }
  function stopSeek(why = "stop") { const sk = S.seek; if (!sk) return false; S.seek = null; emit("seek.end", { who: sk.who, why, found: sk.found, won: sk.won }); return true; }
  function foundHim(how) {
    const sk = S.seek; if (!sk || sk.found) return;
    sk.found = how; sk.T = stayT(sk);
    vsay(sk.who, how === "peek" ? "Peekaboo! There you are!" : how === "ear" ? "Aha! I thought I heard a little mouse… found you, sweet pea!" : "Found you, sweet pea!", "happy");
    hearts(sk.who);
    emit("seek.found", { who: sk.who, how });
    setTimeout(() => { say(pick(["Aww, you found me!", "Hee hee! You're good at this, Mom!"]), "happy"); if (S.hide?.phase === "hidden") comeOut("found"); }, 900);
    setTimeout(() => { vsay(sk.who, "That was fun! Again later, sweetie.", "happy"); stopSeek("found"); }, 3400);
  }
  // (she stays where she is, turned to him, while the game ends: then her own day goes on)
  function stayT(sk) { const f = S.house.followers?.[sk.who], q = S.house.pipIn(); return f ? { floor: f.floor, x: f.x, y: f.y, face: dirOf(q.x - f.x, q.y - f.y), seat: null, hide: false } : null; }
  function seekGiveUp() {
    const sk = S.seek; if (!sk || sk.won || sk.found) return;
    sk.won = true; sk.T = stayT(sk);
    vsay(sk.who, "Well, I give up! Come out, come out, wherever you are!", "happy");
    emit("seek.giveUp", { who: sk.who });
    sk.giveUpT = S.game.t;
  }
  function seekWon() {
    const sk = S.seek; if (!sk) return;
    vsay(sk.who, "There you are! You're the best hider in the whole valley!", "happy"); hearts(sk.who);
    setTimeout(() => say("Hee hee! I win!", "excited"), 700);
    emit("seek.won", { who: sk.who });
    setTimeout(() => stopSeek("won"), 1500);
  }
  function hearts(who) { const g = S.game, H = S.house, f = H.followers?.[who], o = H.origin(H.floor); if (!f) return; for (let i = 0; i < 4; i++) setTimeout(() => g.vil?.parts?.push({ type: "heart", x: o.x + f.x, y: o.y + f.y, z: 46, vx: 0, vy: 0, vz: 10, t: 0, life: 1.1, s: Math.random() * 6 }), i * 280); }
  function seekTick(dt) {
    const sk = S.seek; if (!sk) return;
    const g = S.game, H = S.house, f = H.followers?.[sk.who], n = g.vil?.npcs?.[sk.who];
    if (!f || !n || !H.inside || f.floor !== H.floor || g.vil?.flags?.bed || g.vil?.house?.night) { stopSeek("interrupted"); return; }
    sk.t += dt;
    if (sk.found) return;
    if (sk.won) { if (!S.hide && g.t - (sk.giveUpT ?? 0) > 0.3 && !sk.cheered) { sk.cheered = true; seekWon(); } else if (g.t - (sk.giveUpT ?? 0) > 20) stopSeek("waited"); return; }
    // seen?
    const me = watchers().find((w) => w.id === sk.who);
    if (me && sk.t > 1.2) {
      if (!S.hide) { if (sees(me)) return foundHim("plain"); }
      else if (S.hide.phase === "hidden" && sees(me)) return foundHim(S.hide.peek ? "peek" : "plain");
    }
    // heard something: she goes to look where it came from
    if (sk.heard && !sk.by) { sk.by = sk.heard; sk.pause = 0; sk.T = { floor: H.floor, ...(H.freeNear?.(H.floor, sk.heard.x + 12, sk.heard.y + 8) ?? { x: sk.heard.x + 12, y: sk.heard.y + 8 }), seat: null, hide: false }; vsay(sk.who, pick(["Hm? What was that little noise?", "Did I hear a little mouse?"]), "happy"); }
    if (sk.by) {
      const T = sk.T, d = Math.hypot(f.x - T.x, f.y - T.y);
      if (d < 5 || (sk.byT = (sk.byT ?? 0) + dt) > 8) {
        const h = S.hide, q = H.pipIn(); sk.heard = null; sk.byT = 0;
        if (h && Math.hypot(q.x - sk.by.x, q.y - sk.by.y) < 14) return foundHim("ear");
        sk.by = null; sk.pause = N.seekPause;
      }
      return;
    }
    if (sk.pause > 0) { sk.pause -= dt; if (sk.T) { sk.look += dt; if (sk.look > 0.6) { sk.look = 0; sk.T = { ...sk.T, face: pick(["E", "W", "N", "S"]) }; } } return; }
    if (sk.T && Math.hypot(f.x - sk.T.x, f.y - sk.T.y) > 4 && (sk.walkT = (sk.walkT ?? 0) + dt) < 9) return;
    sk.walkT = 0;
    if (sk.i >= 0 && Math.random() < 0.55 && g.t - sk.saidT > 4) { sk.saidT = g.t; vsay(sk.who, pick(["Hmm, not in here…", "Where oh where can my little Pip be?", "Is he behind the curtains? No…", "Is that a Pip-shaped lump? …No, just a cushion."]), "happy"); }
    sk.i++;
    if (sk.i >= sk.pts.length || sk.t > N.seekGiveUp) { seekGiveUp(); return; }
    const p = sk.pts[sk.i]; sk.T = { floor: H.floor, x: p.x, y: p.y, seat: null, hide: false }; sk.pause = N.seekPause;
    emit("seek.to", { who: sk.who, i: sk.i, x: Math.round(p.x), y: Math.round(p.y) });
  }

  // ============================================================================================== THE LOCK POSES
  function wrapContents() {
    const C = V.Contents; if (!C?.use || C.use._acts) return;
    const u0 = C.use;
    const f = function (kind, ref, it, house, game, then) {
      let lab0 = null; try { lab0 = C.label(kind, ref, it, house, game); } catch { /* */ }
      const r = u0.apply(this, arguments);
      try { lockPose(kind, ref, it, house, game, lab0); } catch (e) { console.warn("acts: lock pose", e); }
      return r;
    };
    f._acts = true; C.use = f;
  }
  function lockPose(kind, ref, it, house, game, lab0) {
    if (!lab0 || !/^(Unlock|Pick the lock|Slide the latch|Try the dial|Bend the bars|Smash the window)/.test(lab0) || !game?.doSpecial) return;
    if (house.reading === "lockpick") {
      game.doSpecial("vb_lockpick", { force: true, until: 600 }); S.lockpick = true; emit("lock.pose", { ref, pose: "vb_lockpick", game: true }); return;
    }
    const pose = /^(Bend|Smash)/.test(lab0) ? "vb_pry" : /^(Pick|Slide)/.test(lab0) ? "vb_lockpick" : "vb_key_turn";
    game.doSpecial(pose, pose === "vb_lockpick" ? { force: true, until: 0.8 } : { force: true });
    const pc = game.pc; S.pose = { anim: pose, x: pc.x, y: pc.y };   // (a pose never holds him: a step, or being moved, ends it)
    emit("lock.pose", { ref, pose });
  }

  // ============================================================================================== each frame, and the hooks
  function steer(it) {
    const H = S.house; if (!H) return;
    if (!H.inside) { if (S.hide || S.perch) { S.hide = null; S.perch = null; H.pipPerch = null; } if (S.seek) stopSeek("outside"); return; }
    if (S.menu) { it.mx = it.my = 0; it.attack = it.jump = it.interact = it.dash = false; it.any = false; }
    if (S.act?.kind === "walk" && !H.walking?.()) S.act = null;   // (the walk there was cut short: he moved off)
    if (S.perch) perchTick(0, it);
    if (S.pose && S.game?.special?.anim === S.pose.anim && (Math.hypot(it.mx, it.my) > 0.3 || it.jump || it.attack)) { S.pose = null; S.game.endSpecial?.(); }
    // (moving or running near a seeker makes noise too)
    const pc = pcOf();
    if (S.seek && !S.hide && pc && (pc.state === "run" || pc.state === "walk") && (S.game.t - (S.lastNoise?.t ?? -9)) > 0.5) noise(pc.state === "run" ? N.noise.run : N.noise.walk, pc.state);
  }
  function tick(dt) {
    if (S.hide) hideTick(dt);
    if (S.perch) perchTick(dt, null);
    if (S.seek) seekTick(dt);
    if (S.pose) { const g = S.game, pc = pcOf(); if (g?.special?.anim !== S.pose.anim) S.pose = null; else if (pc && Math.hypot(pc.x - S.pose.x, pc.y - S.pose.y) > 4) { S.pose = null; g.endSpecial?.(); } }
    if (S.lockpick && S.house?.reading !== "lockpick") { S.lockpick = false; if (S.game?.special?.anim === "vb_lockpick") S.game.endSpecial?.(); }
  }
  // ---- the second bubble: ⇧E and the best extra (a click does it); while hidden or up on something, what E does
  function prompts(out) {
    const H = S.house, pc = pcOf(); if (!H?.inside || !pc) return out;
    if (busy() || !canAct()) return out;
    const F = focusedOpts(); if (!F?.x.length) return out;
    const p = F.p, x = F.x;
    const main = out.find((q) => q.id === "use:" + p.id) ?? out[0], o = H.origin(H.floor);
    out.push({ id: "acts:" + p.id, key: "⇧E", label: x.length === 1 ? x[0].label : x[0].label + " …", x: main?.x ?? o.x + p.it.x, y: main?.y ?? o.y + (p.it.y ?? 0), z: (main?.z ?? 26) + 13, onClick: () => openMenu(p, x) });
    return out;
  }
  function install(game, house, R) {
    S.game = game; S.house = house; S.R = R; S.bid = R?.doc?.id ?? "building"; S.test = Boolean(R?.test);
    S.hide = null; S.perch = null; S.act = null; if (S.menu) closeMenu(); if (S.seek) stopSeek("new building"); house.pipPerch = null;
    try { AS()?.install?.(); } catch (e) { console.warn("acts: actsets", e); }
    try { build(); } catch (e) { console.warn("acts: not running", e); S.pieces.clear(); }
    wrapContents();
    const Hd = game.held; if (Hd && !Hd._acts) { Hd._acts = true; const s0 = Hd.steer; Hd.steer = (it) => { try { steer(it); } catch (e) { if (!S.warned) { S.warned = true; console.warn("acts:", e); } } return s0?.(it); }; }
    if (!house._actsTick) { house._actsTick = true; const t0 = house.tick; let last = null; house.tick = (dt) => { t0(dt); try { tick(dt); } catch (e) { if (!S.warnT) { S.warnT = true; console.warn("acts: tick", e); } } }; void last; }
    if (!house._actsPrompts && house.promptsIn) { house._actsPrompts = true; const p0 = house.promptsIn; house.promptsIn = () => prompts(p0()); }
    wrapScenes();
    if (root.addEventListener && !S.keys) { S.keys = true; const k = (e) => { if (e.code === "ShiftLeft" || e.code === "ShiftRight") S.shift = e.type === "keydown"; if (S.menu) menuKey(e); }; root.addEventListener("keydown", k, true); root.addEventListener("keyup", k, true); root.addEventListener("blur", () => { S.shift = false; }); }
    game.acts = API; game.hide = HIDE;
    return API;
  }
  function wrapRun() {
    const R = V.BuildingRun; if (!R?.install || S.wrapped) return Boolean(S.wrapped);
    S.wrapped = true;
    const inst0 = R.install, lab0 = R.label, use0 = R.use;
    R.install = function (game, house) { const out = inst0.apply(this, arguments); try { install(game, house, R); } catch (e) { console.warn("acts: not running", e); } return out; };
    const first = (p) => p?.verbs.find((v) => learned(v.does)) ?? null;
    R.label = function (it) { const m = /^b:act:(.+)$/.exec(it?.use ?? ""); if (m) { const p = S.pieces.get(m[1]); if (S.perch?.p === p) return "Climb down"; const v = first(p); return v ? verbLabel(p, v) : null; } return lab0.apply(this, arguments); };
    R.use = function (it) { const m = /^b:act:(.+)$/.exec(it?.use ?? ""); if (m) { const p = S.pieces.get(m[1]); if (S.perch?.p === p) return climbDown(); const v = first(p); if (!v) return false; return doVerb(p, v); } return use0.apply(this, arguments); };
    return true;
  }
  if (!wrapRun() && root.setTimeout) { let n = 0; const iv = setInterval(() => { if (wrapRun() || ++n > 100) clearInterval(iv); }, 50); }

  // ---- the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err }) => {
    cmd("acts", { help: "acts [list | <floor/id> | do <floor/id> <verb> | out] — the verbs on the pieces here: hide, climb, rummage, knock, pry (creator C40.3)", run(a) {
      const sub = a[0] ?? "list";
      if (sub === "list") return S.pieces.size ? [...S.pieces.values()].filter((p) => p.verbs.length).map((p) => ok(`${p.ref} (${p.name}) · ${options(p).map((o) => o.label).join(" · ")}`)) : [ok("nothing here has verbs")];
      if (sub === "out") { if (S.hide) comeOut("dev"); else if (S.perch) climbDown(); return [ok("out")]; }
      if (sub === "learn") { if (!VERBS.includes(a[1])) return [err("acts learn <" + VERBS.join(" | ") + "> on | off")]; learn(a[1], a[2] !== "off"); return [ok(a[1] + (a[2] === "off" ? ": locked" : ": learned"))]; }
      if (sub === "do") { const p = S.pieces.get(a[1] ?? ""); if (!p) return [err("no piece " + a[1])]; const o = options(p).find((q) => q.id === a[2] || q.does === a[2]); if (!o) return [err("no verb " + a[2] + " (" + options(p).map((q) => q.id).join(", ") + ")")]; return [ok(o.run() ? "doing: " + o.label : "can't right now")]; }
      const p = S.pieces.get(sub); return p ? options(p).map((o) => ok(`${o.id} · ${o.label}`)) : [err("no piece " + sub)];
    } });
    cmd("hide", { help: "hide [state | seek [mom] | stop] — hiding from Mom (creator C40.3)", run(a) {
      if (!a[0] || a[0] === "state") return [ok(JSON.stringify(HIDE.state()))];
      if (a[0] === "seek") return [ok(seek(a[1] ?? "mom") ? "she's counting…" : "can't: is she inside, on this floor, awake?")];
      if (a[0] === "stop") return [ok(stopSeek("dev") ? "stopped" : "not seeking")];
      return [err("hide [state | seek | stop]")];
    } });
  });
  const API = { install, pieces: () => [...S.pieces.values()].map((p) => ({ ref: p.ref, name: p.name, family: AS()?.familyOf(p.name)?.id ?? null, verbs: p.verbs.map((v) => v.id), own: p.own })), options: (ref) => options(ref).map((o) => ({ id: o.id, does: o.does, label: o.label })), run: (ref, id) => { const o = options(ref).find((q) => q.id === id || q.does === id); return o ? o.run() : false; }, press, on, N,
    menu: { open: (ref) => { const p = S.pieces.get(ref); return p ? openMenu(p, extras(p)) : false; }, close: closeMenu, choose, state: () => (S.menu ? { ref: S.menu.p.ref, sel: S.menu.sel, opts: S.menu.opts.map((o) => o.label) } : null) },
    knockDoor, comeOut, climbDown, reset, learned, learn, VERBS,
    state: () => ({ hide: S.hide ? { ref: S.hide.p.ref, how: S.hide.how, phase: S.hide.phase, peek: S.hide.peek } : null, perch: S.perch ? { ref: S.perch.p.ref, how: S.perch.how, phase: S.perch.phase, z: S.house?.pipPerch?.z ?? null } : null, act: S.act?.kind ?? null, menu: Boolean(S.menu), seek: S.seek ? { who: S.seek.who, i: S.seek.i, n: S.seek.pts.length, found: S.seek.found, won: S.seek.won, heard: Boolean(S.seek.heard || S.seek.by) } : null }) };
  const HIDE = { hidden, peeking, how: () => S.hide?.how ?? null, sees, hears, unseenBy, noise, watchers, seek, seeking: () => Boolean(S.seek), stopSeek, N, state: () => API.state() };
  V.Acts = API; V.Hide = HIDE;
})(typeof window !== "undefined" ? window : globalThis);
