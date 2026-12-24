// Pip's weapons, shared by both styles: which one is in his hand, which one is slung on his back, and the little
// weapon card next to the hotbar. Weapons live in the satchel like everything else (the club and the bow each take a
// space); equipping one puts it in his hand (the one he had goes onto his back), "put away" slings it on his back,
// and H brings the slung one back out. The club in hand swings (J); slung, he punches. The bow in hand: hold J to
// draw, let go to shoot (only with arrows: with none, nothing fires and the card and a bubble say so).
// (creator C42: this file says WHAT is in his hand; which moves it swings is the move set bound to it (assets/movesets,
// the combat runtime's resolver: shared/village-combat.js movesFor, asked by the controller through hooks.moves))
//   Village.Arms.install(game) → game.arms { hand, back, equip(kind), putAway(), holster(), toggle(kind), release(kind),
//     bowLook(anim) → "hand" | "back" | "" (for the renderers), hints() → dock prompts, noArrows(), sync() }
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, INV = V.Inventory;
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const WEAPONS = { club: { name: "Wooden club" }, bow: { name: "Bow" }, sword: { name: "Dawnbringer" } };
  // the ones he swings (the controller's weapon: pc.weapon); the bow is its own thing (bow.js)
  const MELEE = ["sword", "club"];
  // the club is a satchel thing now (F pockets it, like anything else)
  INV.ITEMS.club = { name: "Wooden club", stack: 1, equip: true, weapon: "club", lines: ["Bonk-ready."], hint: "Swing it at the dummies and the trees (J)." };
  if (INV.ITEMS.bow) INV.ITEMS.bow.weapon = "bow";
  // its pocket picture: a little caveman club, knob up and to the right
  const CLUB_ICON = { pal: { w: "#c08048", d: "#8a5a30", h: "#e0a868", t: "#e8d8a8", o: "#1d1630" }, rows: ["......ooo..", ".....ohwwo.", "....ohwwwdo", "....owwwddo", "...owwdddo.", "..otdo.oo..", ".otdo......", "otdo.......", "odo........", ".o........."] };
  const _icon = INV.iconURL; let clubURL = "";
  INV.iconURL = (kind) => {
    if (kind !== "club") return _icon(kind);
    if (clubURL || !root.document) return clubURL;
    const c = document.createElement("canvas"); c.width = 11; c.height = 10; const g = c.getContext("2d");
    CLUB_ICON.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && CLUB_ICON.pal[ch]) { g.fillStyle = CLUB_ICON.pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return (clubURL = c.toDataURL());
  };
  // the poses a bow can be held through (anything else, it's slung on his back for a moment)
  const BOW_HAND = new Set(["idle", "walk", "run", "tiptoe", "jumpStart", "air", "land"]);
  const BOW_ANIMS = new Set(["bowDraw", "bowHold", "bowShoot"]);

  function install(game) {
    const { pc, world, inv, vil, overlay } = game;
    const bow = game.bow;
    const sfx = (n) => game.audio.sfx(n, { x: pc.x, y: pc.y });
    const count = (kind) => inv.slots.reduce((n, s) => n + (s?.kind === kind ? s.n : 0), 0);
    const saved = store.get("pip-village-arms", null) ?? {};
    const arms = { hand: null, back: null, WEAPONS };
    const save = () => store.set("pip-village-arms", { hand: arms.hand, back: arms.back });
    // (gear wave G3: a ranged weapon from data in hand counts its own ammo: bolts, stones, itself; else the bow's arrows)
    const rng = (k) => Boolean(k && V.Arms.WEAPONS[k]?.ranged);
    const shoots = (k) => k === "bow" || rng(k);
    arms.arrows = () => (rng(arms.hand) && game.ranged ? game.ranged.count() : count("arrow"));
    arms.has = (kind) => count(kind) > 0 || arms.hand === kind || arms.back === kind;

    // ---- what the hand and the back mean for the club (the controller) and the bow
    function apply() {
      // (one swung weapon at a time is the controller's: the one in his hand, else the one on his back)
      const mk = MELEE.includes(arms.hand) ? arms.hand : MELEE.includes(arms.back) ? arms.back : null;
      if (mk && P.Controller.ITEMS[mk]) {
        if (pc.weaponObj && pc.weaponObj.kind !== mk) { world.remove(pc.weaponObj.id); pc.weaponObj = null; }
        if (!pc.weaponObj) { const o = world.add({ kind: mk, x: pc.x, y: pc.y }); o.held = true; pc.weaponObj = o; }
        pc.weapon = P.Controller.ITEMS[mk]; pc.holstered = arms.hand !== mk;
      } else if (pc.weapon) {
        if (pc.weaponObj) world.remove(pc.weaponObj.id);
        pc.weapon = null; pc.weaponObj = null; pc.holstered = false;
      }
      if (bow) {
        const on = shoots(arms.hand);
        if (!on && bow.state !== "idle") bow.cancel();
        bow.equipped = on;
      }
      // (a held pose with the club, e.g. its idle, would keep it in hand: back to plain)
      if (pc.holstered && /^c_/.test(pc.anim) && pc.state !== "atk") { pc.anim = pc.state === "walk" || pc.state === "run" ? pc.state : "idle"; pc.fi = 0; pc.at = 0; if (pc.state === "fidget") pc.state = "idle"; }
      if (!pc.holstered && arms.hand !== "club" && /^c_/.test(pc.anim)) { pc.anim = "idle"; pc.fi = 0; pc.at = 0; if (pc.state === "fidget") pc.state = "idle"; }
      save(); inv.render?.(); sync(true);
    }
    const busy = () => game.busyMove() || pc.carrying || !["idle", "walk", "run", "fidget", "bow", "tiptoe"].includes(pc.state);
    // into his hand (the one he had goes on his back)
    arms.equip = (kind, quiet = false) => {
      if (!WEAPONS[kind]) return false;
      if (arms.hand === kind) return true;
      if (!count(kind) && arms.back !== kind) { pc.say(kind === "bow" ? "I don't have a bow yet! (3 sticks + yarn)" : "I don't have that.", "neutral"); return false; }
      if (pc.carrying) { pc.say("My hands are full!", "neutral"); return false; }
      if (game.special && game.busyMove()) return false;
      const prev = arms.hand;
      arms.hand = kind; if (arms.back === kind) arms.back = null; if (prev) arms.back = prev;
      apply();
      if (!quiet) {
        sfx("pop");
        if (kind === "bow") pc.say(arms.arrows() ? pick(["Bow ready!", "Ready, aim…", "Robin Pip, at your service!"]) : "Bow ready… but no arrows!", arms.arrows() ? "excited" : "neutral");
        else if (rng(kind)) pc.say(arms.arrows() ? `${WEAPONS[kind].name}, ready!` : `${WEAPONS[kind].name}… but no ${game.ranged?.familyName?.() ?? "ammo"}!`, arms.arrows() ? "excited" : "neutral");   // (gear wave G3)
        else if (kind === "sword") { pc.say(pick(["Dawnbringer!", "En garde!", "Shiny and ready!"]), "excited"); game.sword?.drawn?.(); }
        else if (WEAPONS[kind]?.data) pc.say(pick([`${WEAPONS[kind].name}, ready!`, "En garde!", "Ready!"]), "excited");   // (a weapon from data, creator C12)
        else pc.say(pick(["Club time!", "Bonk-ready!", "Got my club!"]), "excited");
      }
      return true;
    };
    // onto his back
    arms.putAway = (quiet = false) => {
      if (!arms.hand) return false;
      const k = arms.hand; arms.back = k; arms.hand = null; apply();
      if (!quiet) { sfx("pat"); pc.say(k === "bow" ? "Bow away." : k === "sword" ? "Back in its scabbard." : WEAPONS[k]?.data ? `${WEAPONS[k].name} on my back.` : "Club on my back.", "neutral"); if (k === "sword") game.sword?.sheathed?.(); }
      return true;
    };
    // H: put the one in hand away, or bring the slung one back out
    arms.holster = () => {
      if (game.special && game.busyMove()) return false;
      if (arms.hand) return arms.putAway();
      if (arms.back) return arms.equip(arms.back);
      const first = ["sword", "club", "bow"].find((k) => count(k));
      if (first) return arms.equip(first);
      pc.say("No weapon to draw!", "neutral"); return false;
    };
    arms.toggle = (kind) => (arms.hand === kind ? arms.putAway() : arms.equip(kind));
    // the satchel lost one (dropped, thrown, crafted away): if it was the last, it's out of his hands and off his back
    arms.release = (kind) => {
      if (!WEAPONS[kind] || count(kind) > 1) return;
      let ch = false;
      if (arms.hand === kind) { arms.hand = null; ch = true; }
      if (arms.back === kind) { arms.back = null; ch = true; }
      if (ch) apply();
    };
    // the controller's own: E on the club lying in the yard puts it in his hand (and in a satchel space); Q (or E with
    // nothing about) sets it down in the yard
    arms.onEvent = (type, d) => {
      if (type === "pip.equip" && MELEE.includes(d?.item)) {
        const k = d.item;
        if (arms.hand && arms.hand !== k) arms.back = arms.hand;
        arms.hand = k; if (arms.back === k) arms.back = null; pc.holstered = false;
        const w = pc.weaponObj;
        if (!count(k) && inv.canPocket(k)) inv.add(k, 1);
        save(); inv.render?.(); sync(true); void w;
      }
      if (type === "pip.unequip" && MELEE.includes(d?.item)) {
        const k = d.item;
        const i = inv.slots.findIndex((s) => s?.kind === k); if (i >= 0) inv.take(i);
        if (arms.hand === k) arms.hand = null; if (arms.back === k) arms.back = null;
        pc.holstered = false; save(); inv.render?.(); sync(true);
      }
    };
    // the bow's own toggle (voice, older code) goes through here
    if (bow) { bow.toggle = () => arms.toggle("bow"); INV.ITEMS.bow.use = () => arms.toggle("bow"); }
    INV.ITEMS.club.use = () => arms.toggle("club");
    if (INV.ITEMS.sword) INV.ITEMS.sword.use = () => arms.toggle("sword");
    // how the renderers show the bow: in his hand (walking about, ready), or slung on his back
    arms.bowLook = (anim) => {
      if (BOW_ANIMS.has(anim)) return "";
      if (shoots(arms.hand)) return !pc.carrying && BOW_HAND.has(anim) ? "hand" : "back";
      return shoots(arms.back) ? "back" : "";
    };

    // ---- no arrows: nothing fires; the card flashes, a word pops up, he says how to make more
    let warnAt = -9;
    arms.noArrows = () => {
      flash = 2.2;
      if (game.t - warnAt < 1.2) return;
      warnAt = game.t;
      const fam = rng(arms.hand) ? game.ranged?.family?.() ?? "arrow" : "arrow", nm = fam === "arrow" ? "arrows" : game.ranged?.familyName?.() ?? fam;
      vil.parts.push({ type: "word", text: "NO " + nm.toUpperCase(), x: pc.x, y: pc.y, z: 52, vx: 0, vy: 0, vz: 10, t: 0, life: 1.2, c: "#ff8a7a", s: 1 });
      sfx("thump");
      if (fam === "arrow") pc.say(pick(["No arrows! I can make 3 from a stick and 2 feathers.", "Out of arrows… a stick + 2 feathers makes 3!"]), "sad");
      else pc.say(fam === "stone" ? "Out of stones… a shiny pebble will do!" : fam === "bolt" ? "No bolts left!" : `No more ${nm}! I'll go and fetch them.`, "sad");   // (gear wave G3)
    };

    // ---- what the keys do right now, for the prompt dock
    const glyph = (a) => game.input?.glyph?.(a) ?? (a === "attack" ? "J" : a);
    arms.hints = () => {
      const out = [], atk = glyph("attack");
      const hold = (k) => (/click/i.test(k) ? "Hold " + k.toLowerCase() : "Hold " + k);
      if (pc.state === "bow") { out.push({ id: "armsShoot", key: "Let go", label: "Shoot" }); return out; }
      if (arms.hand === "bow") {
        if (arms.arrows()) out.push({ id: "armsDraw", key: hold(atk), label: "Draw the bow" });
        else out.push({ id: "armsNone", key: "I", label: "No arrows: craft some (C)", onClick: () => inv.open() });
        out.push({ id: "armsAway", key: "H", label: "Put the bow away", onClick: () => arms.putAway() });
      } else if (rng(arms.hand)) {   // (a ranged weapon from data: shared/village-ranged.js, gear wave G3)
        const sp = game.ranged?.spec?.(), nm = WEAPONS[arms.hand].name.toLowerCase();
        if (arms.arrows()) out.push({ id: "armsDraw", key: hold(atk), label: sp?.kind === "crossbow" ? "Crank and aim the " + nm : sp?.kind === "sling" ? "Whirl the sling" : sp?.kind === "thrown" ? "Aim, then throw" : "Draw the " + nm });
        else out.push({ id: "armsNone", key: "I", label: "No " + (game.ranged?.familyName?.() ?? "ammo"), onClick: () => inv.open() });
        out.push({ id: "armsAway", key: "H", label: "Put the " + nm + " away", onClick: () => arms.putAway() });
      } else if (arms.hand === "club") {
        out.push({ id: "armsSwing", key: atk, label: "Swing the club" });
        out.push({ id: "armsAway", key: "H", label: "Put the club away", onClick: () => arms.putAway() });
      } else if (arms.hand === "sword") {
        out.push({ id: "armsSwing", key: atk, label: "Slash (×3 combo)" });
        out.push({ id: "armsAway", key: "H", label: "Sheathe Dawnbringer", onClick: () => arms.putAway() });
      } else if (WEAPONS[arms.hand]?.data) {   // (a weapon from data: the club's moves, its own numbers; shared/village-equip.js, creator C12)
        const nm = WEAPONS[arms.hand].name.toLowerCase();
        out.push({ id: "armsSwing", key: atk, label: `Swing the ${nm}` });
        out.push({ id: "armsAway", key: "H", label: `Put the ${nm} away`, onClick: () => arms.putAway() });
      } else if (arms.back) out.push({ id: "armsOut", key: "H", label: arms.back === "sword" ? "Draw Dawnbringer" : `Take out the ${WEAPONS[arms.back]?.data ? WEAPONS[arms.back].name.toLowerCase() : arms.back}`, onClick: () => arms.equip(arms.back) });
      return out;
    };

    // ---- the weapon card, just left of the hotbar: what's in his hand (and his arrows), or what's on his back
    const card = document.createElement("div"); card.className = "inv-arms"; card.hidden = true; card.setAttribute("aria-live", "polite"); overlay.appendChild(card);
    card.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); });
    card.addEventListener("click", () => arms.holster());
    let shown = null, flash = 0;
    function sync(force = false) {
      const n = arms.arrows(), w = flash > 0 && Math.floor(flash * 4) % 2 === 0;
      const key = arms.hand + "|" + arms.back + "|" + n + "|" + w;
      if (!force && key === shown) return;
      shown = key;
      if (!arms.hand && !arms.back) { card.hidden = true; return; }
      card.hidden = false;
      const k = arms.hand ?? arms.back, img = `<img src="${INV.iconURL(k)}" alt="">`;
      card.classList.toggle("away", !arms.hand);
      card.classList.toggle("warn", shoots(arms.hand) && !n);
      card.classList.toggle("blink", w);
      if (!arms.hand) { card.innerHTML = `${img}<span><b>${WEAPONS[k].name}</b><small>on his back · <kbd>H</kbd> take out</small></span>`; card.title = "Take it out (H)"; return; }
      const am = rng(arms.hand) ? game.ranged?.ammo?.() : "arrow", fn = rng(arms.hand) ? game.ranged?.familyName?.(undefined, n) ?? "ammo" : n === 1 ? "arrow" : "arrows";
      const sub = shoots(arms.hand) ? (n ? `<img class="ar" src="${INV.iconURL(am ?? "arrow")}" alt="">×${n} ${fn}` : `No ${rng(arms.hand) ? game.ranged?.familyName?.() ?? "ammo" : "arrows"}!`) : "in hand · <kbd>H</kbd> put away";
      card.innerHTML = `${img}<span><b>${WEAPONS[k].name}</b><small>${sub}</small></span>`;
      card.title = "Put it away (H)";
    }
    arms.sync = (dt = 0) => { if (flash > 0) flash = Math.max(0, flash - dt); sync(); };

    // ---- start: what he had in hand / on his back last time (the club out of the satchel isn't lying in the yard too)
    if (count("club")) { const c = world.get("club"); if (c && !c.held) world.remove(c.id); }
    for (const k of ["hand", "back"]) if (WEAPONS[saved[k]] && count(saved[k])) arms[k] = saved[k];
    if (arms.hand === arms.back) arms.back = null;
    apply();
    game.arms = arms;
    return arms;
  }

  const css = `.inv-arms{position:absolute;bottom:8px;right:calc(50% + 3 * clamp(26px,3.3vw,40px) + 22px);z-index:6;display:flex;align-items:center;gap:6px;pointer-events:auto;cursor:pointer;max-width:calc(50% - 3 * clamp(26px,3.3vw,40px) - 34px);padding:4px 9px 4px 5px;background:#11161bcc;border:2px solid #4a8a52;border-radius:9px;color:#f1ead9;font:600 .78rem "Pixelify Sans",monospace;line-height:1.1;text-shadow:1px 1px 0 #000}
.inv-arms[hidden]{display:none}
.inv-arms>img{width:clamp(20px,2.4vw,28px);image-rendering:pixelated;flex:none}
.inv-arms span{display:flex;flex-direction:column;min-width:0}.inv-arms b{white-space:nowrap}
.inv-arms small{font:500 .68rem "Pixelify Sans",monospace;color:#c6e8b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:flex;align-items:center;gap:2px}
.inv-arms small img.ar{width:12px;image-rendering:pixelated}
.inv-arms kbd{font:.9em "Silkscreen",monospace;background:#fff1a8;color:#231a08;border-radius:3px;padding:0 3px}
.inv-arms.away{border-color:#5a4a38;opacity:.82}.inv-arms.away small{color:#b9b0c8}
.inv-arms.warn{border-color:#d0545a}.inv-arms.warn small{color:#ff9a8a;font-weight:700}
.inv-arms.blink{background:#5a1c24e8}
[data-style="3d"] .inv-arms{background:#141838f0}[data-style="3d"] .inv-arms.blink{background:#5a1c24f0}`;
  if (root.document && !document.getElementById("arms-css")) { const s = document.createElement("style"); s.id = "arms-css"; s.textContent = css; document.head.appendChild(s); }
  V.Arms = { install, WEAPONS, MELEE };   // (MELEE: the swung ones; a weapon from data joins it, creator C12)
})(typeof window !== "undefined" ? window : globalThis);
