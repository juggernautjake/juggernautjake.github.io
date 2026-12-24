// Pip's satchel: 16 spaces (the first 6 are the hotbar, keys 1–6). Food stacks up to 5 per space (apples, pears, slices
// of pie, chicken legs); other small things take a space each. Clothes and armor never take a space: each has its own
// slot (head, neck, body, legs, hands, feet, back) in the "Wearing" row, kept by the wardrobe (wardrobe.js).
// Shared by both render styles (the panel and the hotbar are the same DOM over the stage).
//   const inv = Village.Inventory.create({ game, overlay })
//   inv.canPocket(kind) · inv.add(kind, n) → added · inv.take(i) → kind · inv.open() / close() / toggle()
//   inv.pocketGround(obj) (F near a thing) · inv.pocketCarried() (F while carrying it) · inv.use(i) · inv.takeOut(i) · inv.drop(i) · inv.throwOut(i)
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip;
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  // what can go in a pocket, how it stacks, what using it does
  const ITEMS = {
    apple: { name: "Apple", stack: 5, food: { anim: "eatFruit", heal: 8, stamina: 25 }, lines: ["Crunchy!", "Mmm, apple!", "Apple power!"] },
    pear: { name: "Pear", stack: 5, food: { anim: "eatFruit", heal: 8, stamina: 25 }, lines: ["Juicy!", "Pear-fect!", "Sweet pear!"] },
    pieSlice: { name: "Slice of pie", stack: 5, food: { anim: "eatPie", heal: 12, sugar: 30 }, lines: ["Mom's pie! Mmm!", "Sugar rush time!"] },
    leg: { name: "Chicken leg", stack: 5, food: { anim: "eatLeg", heal: 30, flex: true }, lines: ["CHOMP!", "Muscle food!"] },
    pebble: { name: "Shiny pebble", stack: 5, lines: ["Ooh, shiny."], hint: "Polishes fine needles for Mom (2 sticks + a pebble). Found glinting around the yard." },
  };
  const SLOTS = 16, HOT = 6, COLS = 4;
  // how many go in one space (one table for everything; anything not listed keeps its own, and every tool, weapon and
  // piece of clothing is 1). Applied when the satchel is made, after every file has registered its things.
  const STACK = { apple: 20, pear: 20, pieSlice: 10, leg: 10, pebble: 30, feather: 50, stick: 30, yarn: 10, arrow: 50, page: 10, needles: 1, bow: 1, club: 1 };
  const applyStacks = () => { for (const [k, d] of Object.entries(ITEMS)) d.stack = d.many ? d.many : d.wear || d.weapon || d.equip ? 1 : STACK[k] ?? d.stack ?? 1; };   // (many: a thrown weapon stacks, javelins and knives, gear wave G3)
  // a knitted piece in any colour ("hat~red~twotone", shared/knit-colors.js) is a satchel thing too: one per space
  const baseOf = (kind) => root.Village?.Knit?.parse?.(kind)?.base ?? String(kind).split("~")[0];
  function ensure(kind) {
    if (!kind || ITEMS[kind]) return ITEMS[kind] ?? null;
    const W = root.Village?.Wardrobe?.ITEMS?.[kind], base = ITEMS[baseOf(kind)];
    if (!W && !(base?.wear && String(kind).includes("~"))) return null;
    return (ITEMS[kind] = { name: W?.name ?? root.Village?.Knit?.name?.(kind) ?? base.name, stack: 1, wear: kind, lines: base?.lines ?? ["Mom made it."] });
  }
  // its picture (a colour variant without its own falls back to the plain one)
  const iconFor = (k) => V.Inventory.iconURL(k) || (String(k).includes("~") ? V.Inventory.iconURL(baseOf(k)) : "");
  // little 12×12 pixel icons (the same in both styles: it's the pocket, not the world)
  const ICON = {
    apple: { pal: { r: "#e2475a", R: "#b8303e", h: "#ff9a9a", s: "#6b4426", g: "#7fc86d", o: "#1d1630" }, rows: ["....os.....", "....osgg...", "..oooooo...", ".ohrrrrro..", ".ohrrrrrRo.", ".orrrrrrRo.", ".orrrrrrRo.", ".orrrrrRRo.", "..orrrRRo..", "...oooo...."] },
    pear: { pal: { y: "#cfd65a", Y: "#9aa83a", h: "#f6f6b0", s: "#6b4426", g: "#7fc86d", o: "#1d1630" }, rows: ["....os.....", "....osgg...", "...ooyo....", "..ohyyyo...", "..oyyyYo...", ".ohyyyyYo..", ".oyyyyyYo..", ".oyyyyYYo..", "..oyyYYo...", "...oooo...."] },
    pieSlice: { pal: { c: "#eab460", C: "#c08440", f: "#e0506a", w: "#ffffff", p: "#cfd4e2", o: "#1d1630" }, rows: ["...........", "......oo...", "....ooccoo.", "..oocccccco", ".occcfcfcco", ".ofcfcfcfCo", ".offfffffCo", ".oCCCCCCCCo", "opppppppppo", ".ooooooooo."] },
    leg: { pal: { m: "#c8823a", M: "#985828", h: "#f0b45a", b: "#fffaf0", o: "#1d1630" }, rows: [".....oooo..", "....ohmmmo.", "...ohmmmmMo", "...ommmmmMo", "...ommmmMMo", "....oMMMMo.", "...obooo...", "..obo......", ".obbo......", ".ooo......."] },
    satchel: { pal: { b: "#b07a46", B: "#82542e", f: "#8a5a30", k: "#f2d27a", s: "#643e22", o: "#1d1630" }, rows: ["..sssssss..", ".s.......s.", "s.........s", "ooooooooooo", "offfffffffo", "offfffkfffo", "obbbbbbbbBo", "obbbbbbbbBo", "oBBBBBBBBBo", "ooooooooooo"] },
    pebble: { pal: { g: "#a29ea8", G: "#7c7884", h: "#d0ccd6", o: "#1d1630" }, rows: ["...........", "...........", "...oooo....", "..ohhggo...", ".ohggggGo..", ".oggggGGo..", "..oGGGGo...", "...oooo....", "...........", "..........."] },
  };
  const iconCache = {};
  function iconURL(kind) {
    if (iconCache[kind]) return iconCache[kind];
    // every kind of yarn: the one shared yarn ball painter (shared/yarn-ball.js), in that yarn's colours
    if (V.YarnBall?.is(kind) && root.document) return (iconCache[kind] = V.YarnBall.iconURL(kind));
    // a feather: the engine's hand-pixelled one, in the colours of the bird it came from ("feather:robin")
    if (String(kind).startsWith("feather") && P?.Props?.featherSprite && root.document) return (iconCache[kind] = P.Props.toCanvas(P.Props.featherSprite(String(kind).split(":")[1] || "plain", "icon")).toDataURL());
    const ic = ICON[kind]; if (!ic) return "";
    const c = document.createElement("canvas"); c.width = 11; c.height = 10; const g = c.getContext("2d");
    ic.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && ic.pal[ch]) { g.fillStyle = ic.pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return (iconCache[kind] = c.toDataURL());
  }

  // a slot's picture and name: a feather stack remembers which bird each one came from (s.sp, the top one last); the
  // icon is the top feather's, the name says the bird (or the birds, when the stack is mixed)
  const FEA = () => P?.Props?.FEATHERS ?? {};
  const slotKey = (s) => (!s ? "" : s.kind === "feather" && s.sp?.length && s.sp[s.sp.length - 1] && FEA()[s.sp[s.sp.length - 1]] ? "feather:" + s.sp[s.sp.length - 1] : s.kind);
  function slotName(s) {
    if (!s) return "Empty";
    const base = ITEMS[s.kind]?.name ?? P?.Interact?.nameOf?.(s.kind) ?? s.kind;
    if (s.kind !== "feather" || !s.sp?.length) return base;
    const birds = [...new Set(s.sp.slice(-s.n).map((k) => (FEA()[k] ? k : "plain")))];
    if (birds.length === 1 && s.sp.length >= s.n) return FEA()[birds[0]]?.name ?? base;
    return "Feathers: " + birds.map((k) => (FEA()[k]?.name ?? "Feather").replace(/ feather$/, "")).join(", ");
  }
  const slotLabel = (s) => (s ? slotName(s) + (s.n > 1 ? " ×" + s.n : "") : "");

  function create({ game, overlay }) {
    const { pc, world, vil } = game;
    const inv = { slots: store.get("pip-village-pockets", null) ?? Array(SLOTS).fill(null), sel: 0, hot: Math.max(0, Math.min(HOT - 1, store.get("pip-village-hot", 0) | 0)), isOpen: false, ITEMS, onRender: [] };
    // (older saves had 6 pockets: they're the satchel's first 6 spaces now)
    if (!Array.isArray(inv.slots)) inv.slots = [];
    inv.slots = inv.slots.slice(0, SLOTS); while (inv.slots.length < SLOTS) inv.slots.push(null);
    applyStacks();
    // clothes: the ones he's wearing are in the Wearing row (they don't take a space); the rest are satchel things
    // like anything else (one per space), and can be thrown on the ground and picked back up, colour and all
    const wardrobeOf = () => game.wardrobe;
    const isWear = (kind) => Boolean(ensure(kind)?.wear);
    for (const sl of inv.slots) if (sl) ensure(sl.kind);
    inv.settleClothes = () => {
      const wr = wardrobeOf(); if (!wr) return;
      // (older saves: pieces he owned but wasn't wearing lived nowhere you could see: into the satchel with them)
      const inBag = new Set(inv.slots.filter(Boolean).map((q) => q.kind));
      for (const k of [...wr.owned]) if (!wr.isWorn(k) && !inBag.has(k) && !V.Wardrobe.ITEMS[k]?.fixed) { ensure(k); if (!placeIn(k)) wr.disown?.(k); }
      save(); render();
    };
    const placeIn = (kind) => { const i = inv.slots.findIndex((q) => !q); if (i < 0) return false; inv.slots[i] = { kind, n: 1 }; return true; };
    const save = () => store.set("pip-village-pockets", inv.slots);
    const sfx = (n) => game.audio.sfx(n, { x: pc.x, y: pc.y });
    inv.canPocket = (kind) => Boolean(ensure(kind)) && (inv.slots.some((s) => s && s.kind === kind && s.n < ITEMS[kind].stack) || inv.slots.some((s) => !s));
    // (meta.species: the bird a feather came from, kept per feather in the stack)
    const tag = (s, k, meta) => { if (kind0(s) !== "feather") return; s.sp = (s.sp ?? []).slice(-(s.n - k)); while (s.sp.length < s.n - k) s.sp.unshift(null); for (let j = 0; j < k; j++) s.sp.push(meta?.species ?? null); };
    const kind0 = (s) => s?.kind;
    inv.add = (kind, n = 1, meta = null) => {
      if (!ensure(kind)) return 0;
      if (isWear(kind)) wardrobeOf()?.own(kind);
      let left = n;
      for (const s of inv.slots) if (s && s.kind === kind && s.n < ITEMS[kind].stack && left) { const k = Math.min(left, ITEMS[kind].stack - s.n); s.n += k; left -= k; tag(s, k, meta); }
      for (let i = 0; i < SLOTS && left; i++) if (!inv.slots[i]) { const k = Math.min(left, ITEMS[kind].stack); inv.slots[i] = { kind, n: k }; left -= k; tag(inv.slots[i], k, meta); }
      save(); render(); bump(kind);
      return n - left;
    };
    inv.take = (i) => { const s = inv.slots[i]; if (!s) return null; inv.lastTaken = { kind: s.kind, species: s.sp?.length >= s.n ? s.sp.pop() ?? null : null }; s.n--; if (s.n <= 0) inv.slots[i] = null; save(); render(); return s.kind; };
    const full = (kind) => { pc.say(pick(["My pockets are full!", "No room left!", "Pockets: stuffed."]), "sad"); vil.parts.push({ type: "word", text: "FULL", x: pc.x, y: pc.y, z: 52, vx: 0, vy: 0, vz: 10, t: 0, life: 1, c: "#ffb35c", s: 1 }); void kind; };
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    // pocket something on the ground (a quick crouch, grab, stuff it in, pat the pocket)
    inv.pocketGround = (o) => {
      if (!inv.canPocket(o.kind)) { full(o.kind); return false; }
      game.worms?.onEat?.(o);
      game.doSpecial("pocket", { x: o.x, y: o.y, onEvent: (ev) => { if (ev === "grab") { world.remove(o.id); inv.add(kindOfObj(o), 1, { species: o.species }); sfx("pocket"); } } });
      return true;
    };
    // what a thing in the yard is in the satchel (a knitted piece keeps its colour: o.variant), and back
    const kindOfObj = (o) => (o?.variant && ensure(o.variant) ? o.variant : o?.kind);
    inv.kindOfObj = kindOfObj;
    function spawn(kind, x, y) {
      const base = isWear(kind) ? baseOf(kind) : ITEMS[kind]?.base ?? kind;   // (ITEMS[kind].base: a variant that lies in the yard as its base kind, e.g. "tmap~relic" → a "tmap")
      const o = world.add({ kind: base, x, y }); if (isWear(kind) || base !== kind) o.variant = kind;
      if (inv.lastTaken?.species) o.species = inv.lastTaken.species;
      if (isWear(kind)) { const wr = wardrobeOf(); if (wr && !wr.isWorn(kind) && !inv.slots.some((q) => q?.kind === kind)) wr.disown?.(kind); }   // (out of the satchel: not his until he picks it up)
      return o;
    }
    inv.spawn = spawn;
    inv.pocketCarried = () => {
      const o = pc.carrying; if (!o || !ITEMS[o.kind]) return false;
      const k = kindOfObj(o);
      if (!inv.canPocket(k)) { full(k); return false; }
      pc.carrying = null; world.remove(o.id);
      game.doSpecial("pocket", { onEvent: (ev) => { if (ev === "grab") { inv.add(k, 1, { species: o.species }); sfx("pocket"); } } });
      return true;
    };
    // straight into a pocket (Mom's food, saved for later)
    inv.give = (kind) => { if (!inv.canPocket(kind)) { full(kind); return false; } game.doSpecial("pocket", { onEvent: (ev) => { if (ev === "grab") { inv.add(kind, 1); sfx("pop"); } } }); return true; };
    // using things from the pockets
    // (the picked pocket: the satchel's cursor while it's open, else the hotbar's active slot)
    const cur = () => (inv.isOpen ? inv.sel : inv.hot);
    inv.use = (i = cur()) => {
      const s = inv.slots[i]; if (!s) { if (!inv.isOpen && i < HOT) pc.say("That slot's empty.", "neutral"); return false; }
      if (game.busyMove()) return false;   // (dancing along is only idling)
      const def = ITEMS[s.kind];
      if (def.weapon && game.arms) { const r = game.arms.toggle(def.weapon); render(); return r; }
      if (def.wear) return inv.wearFrom(i);
      if (def.use) { const r = def.use(game); inv.close(); return r; }
      if (!def.food) { pc.say(pick(def.lines), "happy"); return false; }
      const kind = inv.take(i); inv.close();
      game.eat(kind, def);
      return true;
    };
    inv.takeOut = (i = cur()) => {
      const s = inv.slots[i];
      if (s && ITEMS[s.kind]?.weapon && game.arms) { const r = game.arms.equip(ITEMS[s.kind].weapon); inv.close(); return r; }   // (a weapon comes out into his hand) if (!s || pc.carrying || pc.weapon || game.busyMove()) { if (pc.carrying || pc.weapon) pc.say("My hands are full!", "neutral"); return false; }
      const kind = inv.take(i); inv.close();
      const o = spawn(kind, pc.x, pc.y); o.held = true; pc.carrying = o;
      pc.state = "idle"; pc.anim = "carryIdle"; pc.fi = 0; pc.at = 0; sfx("pop");
      return true;
    };
    inv.drop = (i = cur()) => {
      const s = inv.slots[i]; if (!s || game.busyMove()) return false;
      game.arms?.release(s.kind);
      const kind = inv.take(i);
      const v = P.Controller.DV[pc.dir] ?? [0, 1];
      const o = spawn(kind, pc.x + v[0] * 12, pc.y + v[1] * 8 + 2); void o; sfx("thump");
      return true;
    };

    // throw it away: the pockets close, he winds up and flings it out ahead of him; it flies in an arc, bounces and
    // lands (a feather just flutters down). Something he's wearing has to come off first.
    inv.throwOut = (i = cur(), n = 1) => {
      const s = inv.slots[i]; if (!s || game.busyMove() || pc.carrying) { if (pc.carrying) pc.say("My hands are full!", "neutral"); return false; }
      const def = ITEMS[s.kind];
      const kind = s.kind; inv.close();
      return Boolean(game.doSpecial("throwAway", { onEvent: (ev) => {
        if (ev !== "toss" || inv.slots[i]?.kind !== kind) return;
        const v = P.Controller.DV[pc.dir] ?? [0, 1], m = Math.max(1, Math.min(n, inv.slots[i].n, 10));
        for (let j = 0; j < m; j++) {
          game.arms?.release(kind);
          inv.take(i);
          const sp = m > 1 ? (j - (m - 1) / 2) * 0.12 : 0, ux = v[0] - v[1] * sp, uy = v[1] + v[0] * sp, fl = 1 - Math.random() * 0.15 * (m > 1);   // (a handful fans out a little)
          const o = spawn(kind, pc.x + v[0] * 8, pc.y + v[1] * 6);
          if (kind === "feather") { o.z = 30 + j * 3; o.floating = true; o.x += ux * (16 + j * 3); o.y += uy * 10; }
          else { o.z = 26; o.vz = 120 * fl; o.vx = ux * 130 * fl; o.vy = uy * 85 * fl; o.falling = true; o.thrown = true; o.spin = (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 6); }
        }
      } }));
    };

    // ---- the DOM: an always-on hotbar, and the open pockets panel
    const bar = document.createElement("div"); bar.className = "inv-bar"; overlay.appendChild(bar);
    // what he's holding, or what's in the picked pocket ("Robin feather ×2"), just above the hotbar
    const tag2 = document.createElement("div"); tag2.className = "inv-label"; tag2.setAttribute("aria-live", "polite"); overlay.appendChild(tag2);
    let tagText = null;
    inv.heldLabel = () => {
      const nameOf = P?.Interact?.nameOf ?? ((o) => o?.kind ?? "");
      if (pc.carrying) return "Carrying: " + nameOf(pc.carrying);
      const s = inv.slots[cur()];
      if (s) return (inv.isOpen ? "" : cur() + 1 + " · ") + slotLabel(s) + (eqOf(s) === "E" ? " (in hand)" : eqOf(s) === "B" ? " (on his back)" : "");
      if (pc.weapon) return "Holding: " + (typeof pc.weapon === "object" ? nameOf(pc.weapon) : "Wooden club");
      return "";
    };
    // (every frame from the game: cheap, it only touches the page when the words change)
    inv.sync = () => { const t = inv.heldLabel(); if (t === tagText) return; tagText = t; tag2.textContent = t; tag2.hidden = !t; };
    const panel = document.createElement("div"); panel.className = "inv-panel"; panel.hidden = true; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Pip's satchel");
    panel.innerHTML = `<div class="inv-head"><b>Pip's satchel</b><button type="button" class="inv-x" data-a="close" aria-label="Close">✕</button></div>
      <div class="inv-grid" role="listbox" aria-label="Pocket slots"></div>
      <div class="inv-info"></div>
      <div class="inv-acts"><button type="button" data-a="use"><kbd>E</kbd> Use</button><button type="button" data-a="out"><kbd>R</kbd> Take out</button><button type="button" data-a="drop"><kbd>Q</kbd> Drop</button><button type="button" data-a="throw"><kbd>G</kbd> Throw</button></div>
      <div class="inv-gear-h">Wearing</div><div class="inv-gear" role="listbox" aria-label="What Pip is wearing"></div>
      <p class="inv-hint">Click picks · right-click uses / equips · drag to move · drag it out of the satchel to throw · C crafts · I or Esc closes</p>`;
    overlay.appendChild(panel);
    panel.addEventListener("click", (e) => {
      const sl = e.target.closest("[data-i]"); if (sl) { if (e.detail === 0) { const i = +sl.dataset.i; if (i >= SLOTS && inv.sel === i) inv.useGear(gearAt(i)); pickSlot(i); } return; }   // (the keyboard's Enter; the mouse goes through slotDown)
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "close") inv.close(); else if (a === "use") inv.use(); else if (a === "out") inv.takeOut(); else if (a === "drop") inv.drop(); else if (a === "throw") inv.throwOut();
    });
    // ---- the mouse on the hotbar and the satchel: left-click picks a slot, right-click uses it (eat, equip, put away,
    // wear), click-and-hold drags it: onto another slot (moves it, stacks it, or swaps the two), or out of the satchel
    // and off the hotbar to throw it away (the whole stack). The wheel over the hotbar steps through its slots.
    const focusHome = () => { const h = overlay.closest("[tabindex]"); if (h && !h.contains(document.activeElement)) h.focus({ preventScroll: true }); };
    function pickSlot(i) { if (i < HOT) inv.setHot(i, true); if (inv.isOpen) inv.sel = i; render(); }
    let drag = null;
    const ghost = document.createElement("div"); ghost.className = "inv-ghost"; ghost.hidden = true; overlay.appendChild(ghost);
    const endDrag = () => { drag = null; ghost.hidden = true; overlay.classList.remove("inv-dragging"); for (const el of overlay.querySelectorAll(".inv-slot.over, [data-drop].over")) el.classList.remove("over"); };
    function slotDown(e) {
      e.stopPropagation(); e.preventDefault(); focusHome(); game.unlock?.();
      const sl = e.target.closest("[data-i]"); if (!sl) return;
      const i = +sl.dataset.i;
      if (e.button === 2) { if (i >= SLOTS) { inv.sel = i; inv.useGear(gearAt(i)); } else { pickSlot(i); inv.use(i); } render(); return; }
      if (e.button !== 0) return;
      if (i >= SLOTS) { inv.sel = i; render(); const k = wardrobeOf()?.worn[gearAt(i)]; if (k && !V.Wardrobe.ITEMS[k]?.fixed) drag = { i, gear: gearAt(i), kind: k, x: e.clientX, y: e.clientY, on: false, id: e.pointerId }; return; }
      pickSlot(i);
      if (inv.slots[i]) drag = { i, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
    }
    // what's under the pointer: a slot (its index), the satchel or the hotbar (nothing happens), or the open yard (throw)
    function overTarget(e) {
      const el = document.elementFromPoint(e.clientX, e.clientY), sl = el?.closest?.(".inv-bar [data-i], .inv-grid [data-i], .inv-gear [data-i]");
      if (sl) return { i: +sl.dataset.i, el: sl, out: false };
      const dz = el?.closest?.("[data-drop]");   // (a drop zone of another panel: Mom's yarn basket, tailoring.js)
      if (dz) return { i: -1, el: dz, out: false, drop: dz.dataset.drop };
      return { i: -1, el: null, out: !el?.closest?.(".inv-bar, .inv-panel, .inv-arms") };
    }
    function slotMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      const s = drag.gear ? { kind: drag.kind, n: 1 } : inv.slots[drag.i]; if (!s) { endDrag(); return; }
      if (!drag.on) { drag.on = true; ghost.innerHTML = `<img src="${iconFor(slotKey(s))}" alt="">${s.n > 1 ? `<span>${s.n}</span>` : ""}`; ghost.hidden = false; overlay.classList.add("inv-dragging"); }
      const r = overlay.getBoundingClientRect(), t = overTarget(e);
      ghost.style.transform = `translate3d(${Math.round(e.clientX - r.left)}px,${Math.round(e.clientY - r.top)}px,0)`;
      ghost.classList.toggle("out", t.out);
      for (const el of overlay.querySelectorAll(".inv-slot.over, [data-drop].over")) if (el !== t.el) el.classList.remove("over");
      t.el?.classList.add("over");
    }
    function slotUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; endDrag();
      if (!d.on) return;
      const t = overTarget(e);
      if (d.gear) {   // a worn piece: off into that space, or thrown out
        if (t.i >= 0 && t.i < SLOTS) inv.unwear(d.gear, t.i); else if (t.out) inv.throwGear(d.gear);
        return;
      }
      if (t.i >= SLOTS) {   // onto the Wearing row: put it on (if it goes there)
        const it = V.Wardrobe.ITEMS[inv.slots[d.i]?.kind];
        if (it) inv.wearFrom(d.i); else pc.say(isWear(inv.slots[d.i]?.kind) ? "That doesn't go there." : "I can't wear that!", "neutral");
        return;
      }
      if (t.drop) { inv.onDrop?.(t.drop, d.i); return; }
      if (t.i >= 0 && t.i !== d.i) { inv.move(d.i, t.i); pickSlot(t.i); sfx("pat"); }
      else if (t.out && inv.slots[d.i]) inv.throwOut(d.i, inv.slots[d.i].n);
    }
    for (const el of [bar, panel]) {
      el.addEventListener("pointerdown", (e) => { if (e.target.closest("[data-i]")) slotDown(e); else { e.stopPropagation(); if (!e.target.closest("input, textarea, select, .inv-info")) { e.preventDefault(); focusHome(); } } });   // (the stage keeps the focus, so the keys keep working)
      el.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    addEventListener("pointermove", slotMove); addEventListener("pointerup", slotUp); addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.id) endDrag(); });
    bar.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); inv.wheel(e); }, { passive: false });
    // the wheel (over the hotbar, or over the game: game.js): one notch is one slot. A mouse notch comes as one big
    // step (~100 px, or 3 lines), each one a slot; a trackpad or a high-resolution wheel sends a stream of little
    // ones, added up until they make a notch's worth, then a short rest so one flick doesn't race round the bar.
    let wAcc = 0, wAt = -1e9, wRest = 0;
    inv.wheel = (e) => {
      const now = performance.now(), px = (e.deltaY || 0) * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 400 : 1);
      if (!px) return false;
      if (now - wAt > 220 || Math.sign(px) !== Math.sign(wAcc)) wAcc = 0;
      wAt = now;
      if (now < wRest) return false;
      if (Math.abs(px) >= 50) { wAcc = 0; wRest = now + 30; inv.step(px > 0 ? 1 : -1); return true; }   // (a real notch)
      wAcc += px;
      if (Math.abs(wAcc) < 50) return false;
      const d = Math.sign(wAcc); wAcc = 0; wRest = now + 150; inv.step(d); return true;
    };
    // move a pocket's things to another: onto the same kind it stacks (what fits), onto something else the two swap
    inv.move = (a, b) => {
      if (a === b || a < 0 || b < 0 || a >= SLOTS || b >= SLOTS) return false;
      const A = inv.slots[a], B = inv.slots[b]; if (!A) return false;
      if (B && B.kind === A.kind && ITEMS[A.kind] && B.n < ITEMS[A.kind].stack) {
        const k = Math.min(A.n, ITEMS[A.kind].stack - B.n);
        if (A.sp || B.sp) { const as = A.sp ?? Array(A.n).fill(null), bs = B.sp ?? Array(B.n).fill(null); B.sp = [...bs, ...as.slice(-k)]; A.sp = as.slice(0, Math.max(0, as.length - k)); }
        B.n += k; A.n -= k; if (!A.n) inv.slots[a] = null;
      } else { inv.slots[a] = B; inv.slots[b] = A; }
      save(); render(); return true;
    };
    // the hotbar's active slot: 1–6, Tab / Shift+Tab, the wheel over it, a click
    inv.setHot = (i, quiet = false) => { i = ((i % HOT) + HOT) % HOT; if (i !== inv.hot) { inv.hot = i; store.set("pip-village-hot", i); if (!quiet) sfx("tap"); } if (inv.isOpen && inv.sel < HOT) inv.sel = i; render(); };
    inv.step = (d) => inv.setHot(inv.hot + d);
    // what Use (X, right-click, the satchel's Use) does with it, in a few words ("eat it", "open it"…); null: nothing
    inv.useVerb = (s) => {
      const d = s && ITEMS[s.kind]; if (!d) return null;
      if (d.weapon) return eqOf(s) === "E" ? "put it away" : "take it in hand";
      if (d.wear) return "put it on";
      if (d.food) return "eat it";
      const b = d.base ?? s.kind;
      if (b === "tmap") return "open the map";
      if (s.kind === "letter") return "read the letter";
      if (d.doc) return "read it";   // (a document item, W4: books, letters, notes open in the reader)
      if (s.kind === "shovel") return "dig";
      if (d.yarn || s.kind === "pendant") return "look at it";
      return d.use ? "use it" : null;
    };
    // in his hand ("E") or slung on his back ("B")
    const eqOf = (s) => { const w = s && ITEMS[s.kind]?.weapon, A = game.arms; if (w && A) return A.hand === w ? "E" : A.back === w ? "B" : ""; return s?.kind === "bow" && game.bow?.equipped ? "E" : ""; };
    // the "Wearing" row: one slot per wardrobe slot (inv.sel ≥ SLOTS picks one of them)
    const GEAR = () => wardrobeOf()?.SLOTS ?? [];
    const gearAt = (i) => GEAR()[i - SLOTS];
    inv.gearAt = gearAt;
    inv.total = () => SLOTS + GEAR().length;
    // a Wearing slot used (right-click, E, a second click): take it off into the satchel; empty: put on the first piece
    // for it from the satchel
    inv.useGear = (slot) => {
      const wr = wardrobeOf(); if (!wr || game.busyMove()) return false;
      if (V.Wardrobe.ITEMS[wr.worn[slot]]?.fixed) { pc.say(pick(["Never without my satchel!", "My trusty satchel."]), "happy"); return false; }
      if (wr.worn[slot]) return inv.unwear(slot);
      const i = inv.slots.findIndex((q) => q && V.Wardrobe.ITEMS[q.kind]?.slot === slot);
      if (i < 0) { pc.say("Nothing to wear there yet.", "neutral"); return false; }
      return inv.wearFrom(i);
    };
    // put on the piece in satchel space i (what was on that slot goes into the same space: a swap)
    inv.wearFrom = (i) => {
      const s = inv.slots[i], wr = wardrobeOf(), it = s && V.Wardrobe.ITEMS[s.kind];
      if (!it || !wr || game.busyMove()) return false;
      const old = wr.worn[it.slot];
      inv.slots[i] = old && !V.Wardrobe.ITEMS[old]?.fixed ? { kind: (ensure(old), old), n: 1 } : null;
      wr.wear(s.kind); pc.say(pick(["Cozy!", "How do I look?", "Fancy!"]), "happy"); sfx("pop"); game.onWear?.(); save(); render(); return true;
    };
    // take off what's on a Wearing slot: into satchel space "to" (or the first free one); with no room, he says so
    inv.unwear = (slot, to = -1) => {
      const wr = wardrobeOf(), kind = wr?.worn[slot]; if (!kind || V.Wardrobe.ITEMS[kind]?.fixed || game.busyMove()) return false;
      if (to >= 0 && inv.slots[to]) {   // onto a piece for the same slot: swap them; onto anything else: the first free space
        if (V.Wardrobe.ITEMS[inv.slots[to].kind]?.slot === slot) return inv.wearFrom(to);
        to = -1;
      }
      if (to < 0) to = inv.slots.findIndex((q) => !q);
      if (to < 0) { full(kind); return false; }
      ensure(kind); wr.takeOff(slot); inv.slots[to] = { kind, n: 1 };
      pc.say("Off it comes.", "happy"); sfx("pop"); game.onWear?.(); save(); render(); return true;
    };
    // throw what he's wearing straight onto the ground (dragged out of the Wearing row)
    inv.throwGear = (slot) => {
      const wr = wardrobeOf(), kind = wr?.worn[slot]; if (!kind || V.Wardrobe.ITEMS[kind]?.fixed || game.busyMove() || pc.carrying) return false;
      const to = inv.slots.findIndex((q) => !q);
      if (to >= 0) { ensure(kind); wr.takeOff(slot); inv.slots[to] = { kind, n: 1 }; game.onWear?.(); save(); render(); return inv.throwOut(to, 1); }
      // (a full satchel: off and down at his feet)
      wr.takeOff(slot); game.onWear?.(); const v = P.Controller.DV[pc.dir] ?? [0, 1]; inv.lastTaken = null; spawn(kind, pc.x + v[0] * 12, pc.y + v[1] * 8 + 2); sfx("thump"); render(); return true;
    };
    // by name (voice: "put on Pip's red hat" / "take off his hat")
    inv.wearKind = (kind) => { const i = inv.slots.findIndex((q) => q?.kind === kind); if (i >= 0) return inv.wearFrom(i); const wr = wardrobeOf(); if (wr?.isWorn(kind)) return true; return false; };
    function gearHTML(slot, i) {
      const wr = wardrobeOf(), kind = wr?.worn[slot], it = kind && V.Wardrobe.ITEMS[kind], sn = wr?.SLOT_NAMES?.[slot] ?? slot;
      const nm = sn + ": " + (it ? it.name : wr?.forSlot(slot).length ? "nothing on" : "empty"), sel = SLOTS + i === inv.sel;
      const icon = it ? iconFor(kind) : "";
      return `<button type="button" class="inv-slot gear${sel ? " sel" : ""}${it?.fixed ? " fixed" : ""}" data-i="${SLOTS + i}" role="option" aria-selected="${sel}" aria-label="${nm}" title="${nm}">${icon ? `<img src="${icon}" alt="">` : `<i>${sn.slice(0, 4)}</i>`}</button>`;
    }
    let bumped = null;
    function bump(kind) { bumped = kind; setTimeout(() => { bumped = null; render(); }, 400); }
    function slotHTML(s, i, big) {
      // (big: in the satchel, where the cursor is .sel; the hotbar's active slot is .act in both; slots 1–6 show their key)
      const sel = big && i === inv.sel ? " sel" : "", act = i === inv.hot ? " act" : "", b = s && bumped === s.kind ? " bump" : "", e = eqOf(s), nm = (s ? slotLabel(s) : "Empty") + (e === "E" ? " (in hand)" : e === "B" ? " (on his back)" : "");
      const uv = s && inv.useVerb(s), tip = nm + (s ? (uv ? " · X or right-click to " + uv : "") + " · drag to move or throw" : "");
      return `<button type="button" class="inv-slot${sel}${act}${b}${e ? " eq" : ""}" ${e ? `data-eq="${e}" ` : ""}data-i="${i}" role="option" aria-selected="${big ? i === inv.sel : i === inv.hot}" aria-label="${i < HOT ? i + 1 + ": " : ""}${nm}" title="${tip}">${i < HOT ? `<i>${i + 1}</i>` : big ? `<i>${i + 1}</i>` : ""}${s ? `<img src="${iconFor(slotKey(s))}" alt="">${s.n > 1 ? `<span>${s.n}</span>` : ""}` : ""}</button>`;
    }
    function render() {
      bar.innerHTML = inv.slots.slice(0, HOT).map((s, i) => slotHTML(s, i, false)).join("");
      for (const f of inv.onRender) try { f(); } catch (e) { console.warn(e); }
      inv.sync();
      if (!inv.isOpen) return;
      panel.classList.toggle("wide", overlay.clientWidth >= 600 && overlay.clientHeight < 640);
      panel.querySelector(".inv-grid").innerHTML = inv.slots.map((s, i) => slotHTML(s, i, true)).join("");
      panel.querySelector(".inv-gear").innerHTML = GEAR().map(gearHTML).join("");
      const gslot = gearAt(inv.sel);
      panel.querySelector(".inv-acts").hidden = Boolean(gslot);
      if (gslot) {
        const wr = wardrobeOf(), kind = wr.worn[gslot], it = kind && V.Wardrobe.ITEMS[kind], have = inv.slots.filter((q) => q && V.Wardrobe.ITEMS[q.kind]?.slot === gslot);
        panel.querySelector(".inv-info").innerHTML = `<b>${wr.SLOT_NAMES?.[gslot] ?? gslot}: ${it ? it.name : "nothing on"}</b><br><small>${it?.fixed ? "Holds 16 spaces · always on" : it ? "Right-click (or E) takes it off into the satchel · drag it to a space, or out to throw it down" : have.length ? "Right-click (or E) puts on one from the satchel · or drag one here" : "Nothing for this slot yet (Mom knits things; armor will go here too)."}</small>`;
        return;
      }
      const s = inv.slots[inv.sel], d = s && ITEMS[s.kind];
      const uv2 = s && !d.wear && !d.weapon && !d.food && d.use && !/\bUse it\b|X or right-click/.test(d.hint ?? "") ? inv.useVerb(s) : null;
      panel.querySelector(".inv-info").innerHTML = s ? `<b>${slotName(s)}</b>${s.n > 1 ? ` ×${s.n}` : ""}<br><small>${uv2 ? `Use (E, or X / right-click) to ${uv2} · ` : ""}${d.wear ? (d.data ? (d.hint ? d.hint + " · " : "") + "Use (or right-click) to put it on · drag it out to throw it down" : "Mom knitted it · Use (or right-click) to put it on · drag it out to throw it down") : d.weapon ? (eqOf(s) === "E" ? (d.weapon === "bow" ? `In hand: hold J (or the mouse button) to draw, let go to shoot · ${game.arms?.arrows() ? game.arms.arrows() + " arrows" : "no arrows! Craft 3 from a stick + 2 feathers (C)"}` : "In hand: J swings it") + " · Use or H puts it away" : eqOf(s) === "B" ? "On his back · Use or H takes it out" : "Use (or right-click) to take it in hand") : d.food ? `Eat it: +${d.food.heal} HP${d.food.stamina ? `, +${d.food.stamina} stamina` : ""}${d.food.sugar ? ", a sugar rush!" : ""}${d.food.flex ? ", big muscles" : ""}` : d.hint ?? "A keepsake."} · stacks to ${d.stack}</small>` : "<small>An empty pocket.</small>";
      for (const b of panel.querySelectorAll(".inv-acts button")) b.disabled = !s || (b.dataset.a === "use" && !d?.food && !d?.use && !d?.weapon && !d?.wear);
      const ub = panel.querySelector('[data-a="use"]'); if (ub && d?.wear) ub.innerHTML = "<kbd>E</kbd> Wear"; else if (ub) ub.innerHTML = d?.weapon ? (eqOf(s) === "E" ? "<kbd>E</kbd> Put away" : "<kbd>E</kbd> Equip") : d?.food ? "<kbd>E</kbd> Eat" : d && (d.base ?? s.kind) === "tmap" ? "<kbd>E</kbd> Open" : (s?.kind === "letter" || d?.doc) ? "<kbd>E</kbd> Read" : "<kbd>E</kbd> Use";
    }
    inv.open = () => { inv.isOpen = true; inv.sel = inv.hot; panel.hidden = false; render(); sfx("pop"); };
    inv.close = () => { if (!inv.isOpen) return; inv.isOpen = false; panel.hidden = true; render(); };
    inv.toggle = () => (inv.isOpen ? inv.close() : inv.open());
    // keys while the panel is open (the game sends them here first)
    inv.onKey = (e) => {
      if (!inv.isOpen) return false;
      if (e.type !== "keydown") return true;
      const c = e.code, N = inv.total(), G = N - SLOTS;
      const toGear = (col) => (G ? SLOTS + Math.min(G - 1, Math.round(col * (G - 1) / (COLS - 1))) : col);
      const fromGear = (g) => SLOTS - COLS + Math.min(COLS - 1, Math.round(g * (COLS - 1) / Math.max(1, G - 1)));
      if (c === "Escape" || c === "KeyI") inv.close();
      else if (c === "Tab") { inv.step(e.shiftKey ? -1 : 1); inv.sel = inv.hot; }
      else if (/^Digit[1-6]$/.test(c)) { inv.setHot(+c.slice(5) - 1, true); inv.sel = inv.hot; }
      else if (c === "KeyX") inv.use();
      else if (c === "KeyH") game.arms?.holster();
      else if (c === "ArrowRight" || c === "KeyD") inv.sel = (inv.sel + 1) % N;
      else if (c === "ArrowLeft" || c === "KeyA") inv.sel = (inv.sel + N - 1) % N;
      // (down from the satchel's bottom row goes to the Wearing row, and on round to the top; up the other way)
      else if (c === "ArrowDown" || c === "KeyS") inv.sel = inv.sel >= SLOTS ? Math.round((inv.sel - SLOTS) * (COLS - 1) / Math.max(1, G - 1)) : inv.sel + COLS < SLOTS ? inv.sel + COLS : toGear(inv.sel % COLS);
      else if (c === "ArrowUp" || c === "KeyW") inv.sel = inv.sel >= SLOTS ? fromGear(inv.sel - SLOTS) : inv.sel - COLS >= 0 ? inv.sel - COLS : toGear(inv.sel % COLS);
      else if (gearAt(inv.sel)) { if (c === "KeyE" || c === "Enter" || c === "Space") inv.useGear(gearAt(inv.sel)); }
      else if (c === "KeyE" || c === "Enter" || c === "Space") inv.use();
      else if (c === "KeyR") inv.takeOut();
      else if (c === "KeyQ" || c === "KeyX") inv.drop();
      else if (c === "KeyG") inv.throwOut();
      render(); e.preventDefault(); return true;
    };
    inv.render = render;
    render();
    return inv;
  }
  // the look (shared; each style tints it through the stage's data-style)
  const css = `.inv-label{position:absolute;left:50%;bottom:calc(clamp(26px,3.3vw,40px) + 22px);transform:translateX(-50%);z-index:6;pointer-events:none;white-space:nowrap;font:600 .78rem "Pixelify Sans",monospace;color:#f1ead9;background:#11161bcc;border:1px solid #2a1c24;border-radius:6px;padding:1px 7px;text-shadow:1px 1px 0 #000}
.inv-label[hidden]{display:none}
.inv-bar{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);display:flex;gap:3px;pointer-events:auto;padding:4px;background:#11161bcc;border:2px solid #2a1c24;border-radius:9px;z-index:6}
.inv-slot{position:relative;width:clamp(26px,3.3vw,40px);height:clamp(26px,3.3vw,40px);padding:0;border:2px solid #3a3040;border-radius:6px;background:#241c2a;cursor:pointer;display:grid;place-items:center}
.inv-slot img{width:76%;image-rendering:pixelated;pointer-events:none}
.inv-slot span{position:absolute;right:2px;bottom:0;font:.62rem "Silkscreen",monospace;color:#fff;text-shadow:1px 1px 0 #000}
.inv-slot i{position:absolute;left:3px;top:1px;font:normal .55rem "Silkscreen",monospace;color:#8a80a0}
.inv-slot.sel{border-color:#f2b443;box-shadow:0 0 0 1px #f2b443 inset}
.inv-bar .inv-slot.act{border-color:#fff1a8;box-shadow:0 0 0 1px #fff1a8 inset,0 0 9px #f2b443aa;transform:translateY(-3px)}.inv-grid .inv-slot.act:not(.sel){border-color:#8a7a4a}
.inv-bar .inv-slot i{color:#7a7090}.inv-bar .inv-slot.act i{color:#fff1a8}
.inv-slot.over{border-color:#7ee38b;box-shadow:0 0 0 2px #7ee38b inset}
.inv-ghost{position:absolute;left:0;top:0;z-index:9;pointer-events:none;width:clamp(26px,3.3vw,40px);height:clamp(26px,3.3vw,40px);display:grid;place-items:center;background:#241c2acc;border:2px solid #f2b443;border-radius:6px;translate:-50% -50%}
.inv-ghost[hidden]{display:none}.inv-ghost img{width:76%;image-rendering:pixelated}.inv-ghost span{position:absolute;right:2px;bottom:0;font:.62rem "Silkscreen",monospace;color:#fff;text-shadow:1px 1px 0 #000}
.inv-ghost.out{border-color:#ff8a5c}.inv-ghost.out::after{content:"Throw";position:absolute;top:100%;left:50%;translate:-50% 2px;font:600 .62rem "Pixelify Sans",monospace;color:#ffb38a;text-shadow:1px 1px 0 #000;white-space:nowrap}
.inv-dragging,.inv-dragging *{cursor:grabbing !important}
.inv-panel[hidden]{display:none !important}.inv-panel.wide{width:min(94%,560px);display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);column-gap:14px;align-items:start}
.inv-panel.wide .inv-head{grid-column:1/-1}.inv-panel.wide .inv-grid{grid-column:1;grid-row:2/span 6}
.inv-panel.wide>:not(.inv-head):not(.inv-grid){grid-column:2}
.inv-panel.wide .inv-info{margin-top:0}
.inv-slot.eq::after{content:attr(data-eq);position:absolute;left:2px;bottom:0;font:.55rem "Silkscreen",monospace;color:#7ee38b;text-shadow:1px 1px 0 #000}
.inv-slot.bump{animation:invbump .4s ease-out}
@keyframes invbump{30%{transform:scale(1.25)}}
@media (prefers-reduced-motion:reduce){.inv-slot.bump{animation:none}}
.inv-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:8;pointer-events:auto;background:#1d1726f2;border:2px solid #2a1c24;border-radius:12px;box-shadow:0 4px 0 #000a;padding:10px 12px;color:#f1ead9;font:13px/1.35 "Rubik",system-ui,sans-serif;width:min(92%,330px);max-height:calc(100% - 16px);overflow:auto}
.inv-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.inv-head b{font:700 1.05rem "Pixelify Sans",monospace}
.inv-x{background:none;border:0;color:#c2c8c4;font-size:1rem;cursor:pointer}
.inv-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.inv-gear-h{margin:8px 0 4px;font:700 .8rem "Pixelify Sans",monospace;color:#c9b8e8}
.inv-gear{display:grid;grid-template-columns:repeat(8,1fr);gap:4px}.inv-gear .inv-slot{width:auto;height:auto;aspect-ratio:1;background:#2a2234;border-style:dashed}
.inv-gear .inv-slot i{position:static;font-size:.5rem;color:#8a80a0}.inv-gear .inv-slot.fixed{border-style:solid;border-color:#8a5a30}
.inv-acts[hidden]{display:none}.inv-grid .inv-slot{width:auto;height:auto;aspect-ratio:1}
.inv-info{min-height:2.6em;margin:8px 0;font-size:.85rem}.inv-info small{color:#b9b0c8}
.inv-acts{display:flex;gap:6px;flex-wrap:wrap}.inv-acts button{flex:1;font:600 .8rem "Pixelify Sans",monospace;background:#2e2638;color:#f1ead9;border:1px solid #4a3e58;border-radius:7px;padding:6px 4px;cursor:pointer}
.inv-acts button:disabled{opacity:.4;cursor:default}.inv-acts kbd{font:.85em "Silkscreen",monospace;background:#fff1a8;color:#231a08;border-radius:3px;padding:0 3px}
.inv-hint{margin:6px 0 0;font-size:.72rem;color:#8a80a0}
[data-style="3d"] .inv-panel,[data-style="3d"] .inv-bar{background:#141838f0;border-color:#1d1630}[data-style="3d"] .inv-slot{background:#222650;border-color:#3a3f78}`;
  if (root.document && !document.getElementById("inv-css")) { const s = document.createElement("style"); s.id = "inv-css"; s.textContent = css; document.head.appendChild(s); }
  V.Inventory = { create, ITEMS, iconURL, SLOTS, HOT, STACK, slotKey, slotName, ensure, baseOf };
})(typeof window !== "undefined" ? window : globalThis);
