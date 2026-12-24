// Little tip banners: every now and then (the first after a couple of minutes of play, then every 4–7 minutes) a small
// pixel banner slides down from the top of the stage, stays a few seconds, and slides back up. It never shows over a
// cutscene, the letter, a story moment, an open box or a menu, or while another banner or notice is up; it never takes
// the focus or a click (pointer-events: none). The tips are what Pip can make and do with things right now; each one
// is shown once before any comes round again, and tips about things he can't have yet wait their turn.
//   game.tips = Village.Tips.install(game) → { tick(dt), show(id?, { force }), hide(), list(), reset(), setOn(on), on,
//     rect(), get showing }
//   The seen ones are saved in localStorage "pip-village-tips" (a new game wipes every pip-* key). The on / off setting
//   is game.settings.tips (saved with the other settings: game.setSetting).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-tips";
  const FIRST = [120, 180], EVERY = [240, 420], HOLD = 7, SLIDE = 0.45;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };

  // ---- what the satchel holds (and what's in his hand): the cheap checks the tips use
  const has = (g, kind) => {
    const inv = g.inv; if (!inv) return false;
    if (inv.slots?.some((s) => s && (s.kind === kind || String(s.kind).split("~")[0] === kind))) return true;
    if (g.pc?.carrying?.kind === kind) return true;
    return false;
  };
  const hasAny = (g, kinds) => kinds.some((k) => has(g, k));

  // ---- the tips: { id, text, ok(game) → is it something he can do now? }
  const TIPS = TIPS_LIST();

  function install(game) {
    const S = store.get(KEY, {}) ?? {};
    const T = {
      seen: new Set(Array.isArray(S.seen) ? S.seen : []),
      wait: rnd(...FIRST),          // (seconds of play until the next one)
      el: null, cur: null, t: 0, phase: null, box: null,
    };
    const save = () => store.set(KEY, { seen: [...T.seen] });
    const isOn = () => game.settings?.tips !== false;

    // ---- the banner: one element, made when first needed, moved by a transform (no layout)
    function css() {
      if (document.getElementById("v-tip-css")) return;
      const s = document.createElement("style"); s.id = "v-tip-css";
      s.textContent = `
.v-tip{position:absolute;left:50%;top:0;z-index:8;pointer-events:none;max-width:min(78%,440px);display:flex;align-items:flex-start;gap:7px;
  padding:6px 11px 7px 8px;background:#fffaf0;color:#2a1c24;border:2px solid #2a1c24;border-top:0;border-radius:0 0 10px 10px;box-shadow:0 3px 0 #2a1c24;
  font:600 clamp(.66rem,1.25vw,.9rem)/1.25 "Pixelify Sans","Silkscreen","Courier New",monospace;transform:translate(-50%,-115%);transition:transform ${SLIDE}s cubic-bezier(.2,.9,.3,1.15);will-change:transform}
.v-tip[hidden]{display:none}
.v-tip.on{transform:translate(-50%,0)}
.v-tip.off{transition-timing-function:cubic-bezier(.5,0,.8,.4)}
.v-tip b{flex:none;font:400 .78em/1.6 "Silkscreen","Pixelify Sans","Courier New",monospace;background:#f2b443;color:#231a08;border:2px solid #2a1c24;border-radius:4px;padding:0 4px;margin-top:1px;letter-spacing:.04em}
.v-tip span{min-width:0}
[data-style="3d"] .v-tip{background:#f4f2ff;color:#1d1630;border-color:#1d1630;box-shadow:0 3px 0 #1d1630;border-radius:0 0 12px 12px}
[data-style="3d"] .v-tip b{border-color:#1d1630;background:#ffd36e}
@media (prefers-reduced-motion:reduce){.v-tip{transition:none}}`;
      document.head.appendChild(s);
    }
    function bannerEl() {
      if (T.el || !game.overlay) return T.el;
      css();
      const e = T.el = document.createElement("div");
      e.className = "v-tip"; e.hidden = true;
      e.setAttribute("role", "status"); e.setAttribute("aria-live", "polite");   // (read out, never focused)
      e.innerHTML = `<b aria-hidden="true">TIP</b><span></span>`;
      game.overlay.appendChild(e);
      return e;
    }

    // ---- is anything else going on? (then a tip waits)
    function busy() {
      if (!game.focused) return "unfocused";
      if (game.paused) return "paused";
      if (game.cutscene?.playing) return "cutscene";
      if (game.story?.isOpen || game.story?.busy?.()) return "letter";
      if (game.moment) return "moment";
      if (game.modal?.()) return "box";
      if (game.devOpen || game.dev?.isOpen) return "console";
      if (game.mannequin?.isOpen) return "box";
      if (game.holdMaps?.()) return "tutorial";   // (Dayspring's tutorial card)
      if (game.replays?.playing) return "cutscene";
      if (game.vil?.flags?.scene) return "story";  // (a farm moment: the pie, a gift, the storm…)
      if (game.house?.pageOpen) return "box";      // (a book or the sea chest's page)
      if (game.house?.t) return "door";            // (going in or out: the fade)
      // another banner or notice up (a craft or knit toast, a treasure card, the "new!" notes): never two at once
      if (game.overlay?.querySelector?.(TOASTS)) return "toast";
      return null;
    }

    function pickNext() {
      const ready = TIPS.filter((x) => safeOk(x));
      if (!ready.length) return null;
      let fresh = ready.filter((x) => !T.seen.has(x.id));
      if (!fresh.length) {
        // every tip he can use has been shown: start over (the ones that aren't ready yet keep their place)
        for (const x of ready) T.seen.delete(x.id);
        save();
        fresh = ready.filter((x) => x.id !== T.lastId);
        if (!fresh.length) fresh = ready;
      }
      // (the ones about what he has right now first, then the rest)
      const now = fresh.filter((x) => x.now && safeNow(x));
      const from = now.length && Math.random() < 0.7 ? now : fresh;
      return from[Math.floor(Math.random() * from.length)];
    }
    const safeOk = (x) => { try { return !x.ok || Boolean(x.ok(game)); } catch { return false; } };
    const safeNow = (x) => { try { return Boolean(x.now(game)); } catch { return false; } };

    function show(id = null, { force = false } = {}) {
      if (!force && (!isOn() || busy())) return null;
      const tip = id ? TIPS.find((x) => x.id === id) : pickNext();
      if (!tip || !bannerEl()) return null;
      const e = T.el;
      e.querySelector("span").textContent = tip.text;
      e.classList.remove("on", "off"); e.hidden = false;
      // (measured once, at its shown spot, so the speech bubbles can keep clear of it)
      T.box = { x: e.offsetLeft - e.offsetWidth / 2, y: 0, w: e.offsetWidth, h: e.offsetHeight + 6 };
      void e.offsetWidth;   // (start from above the stage, then slide down)
      e.classList.add("on");
      T.cur = tip; T.lastId = tip.id; T.t = 0; T.phase = "in";
      T.seen.add(tip.id); save();
      return tip;
    }
    function hide(now = false) {
      if (!T.el || !T.cur) return;
      T.phase = "out"; T.t = 0; T.el.classList.add("off"); T.el.classList.remove("on");
      if (now) { T.el.hidden = true; T.cur = null; T.phase = null; T.box = null; }
    }

    T.tick = (dt) => {
      if (T.cur) {
        T.t += dt;
        // a cutscene, the letter, a box opening: off it goes at once
        const b = busy();
        if (T.phase !== "out" && b && b !== "unfocused" && b !== "toast") { hide(true); return; }
        if (T.phase === "in" && T.t >= SLIDE + HOLD) hide();
        else if (T.phase === "out" && T.t >= SLIDE + 0.05) { T.el.hidden = true; T.el.classList.remove("off"); T.cur = null; T.phase = null; T.box = null; T.wait = rnd(...EVERY); }
        return;
      }
      if (!isOn()) return;
      if (busy()) return;              // (the clock only runs while he's free to read one)
      T.wait -= dt;
      if (T.wait > 0) return;
      if (!show()) T.wait = 20;        // (nothing to say right now: try again in a bit)
    };
    T.setOn = (on) => { game.setSetting?.("tips", Boolean(on)); if (!on) hide(true); };
    Object.defineProperty(T, "on", { get: isOn });
    Object.defineProperty(T, "showing", { get: () => (T.cur && T.phase === "in" ? T.cur.id : null) });
    T.rect = () => (T.cur ? T.box : null);
    T.list = () => TIPS.map((x) => ({ id: x.id, text: x.text, seen: T.seen.has(x.id), ok: safeOk(x) }));
    T.reset = () => { T.seen.clear(); save(); };
    T.show = show; T.hide = hide; T.busy = busy;
    T.TIPS = TIPS;
    return T;
  }

  // (the game's other banners and notices: a tip never shows over one of them)
  const TOASTS = ".craft-toast, .bk-reveal:not([hidden]), .tr-map:not([hidden]), .rp-chip:not([hidden])";

  function TIPS_LIST() {
    const count = (g, k) => g.craft?.count?.(k) ?? (g.inv?.slots ?? []).reduce((n, s) => n + (s && s.kind === k ? s.n : 0), 0);
    const isYarn = (k) => k === "yarn" || /Yarn$/.test(String(k)) || Boolean(V.YarnBall?.is?.(k));
    const yarn = (g) => (g.inv?.slots ?? []).some((s) => s && isYarn(s.kind));
    const fruit = (g) => has(g, "apple") || has(g, "pear");
    const tier = (g) => g.tailor?.needleTier?.() ?? 1;
    const shovel = (g) => g.treasure?.state?.shovel === "taken";
    const bow = (g) => Boolean(g.arms?.has?.("bow") || g.craft?.made?.has?.("bow"));
    const pipeGiven = () => { try { return Boolean(JSON.parse(localStorage.getItem("pip-village-gifts") ?? "{}")?.given?.grandpip?.pipeBriar); } catch { return false; } };
    // { id, text, ok(g): can he use it at all yet? (else it waits its turn), now(g): about something he has right now (shown first) }
    return [
      // ---- food
      { id: "apples", text: "Apples and pears are good eating! Press R to munch one for a little health and lots of stamina. But fruit that's been lying in the grass a while… watch out for possible tenants! 🐛", now: fruit },
      { id: "whackFruit", text: "Can't reach the fruit? Give the tree a few good whacks with J and down it comes." },
      { id: "fruitGrow", text: "The apple and pear trees grow a new piece of fruit every few minutes, up to four each. Ripe ones sometimes drop all on their own!" },
      { id: "momRounds", text: "Mom comes out with drinks and snacks now and then. When you see the little arrow, go see what she's brought!" },
      { id: "pie", text: "Mom's pie means a sugar rush: no tiring out for a while! Not hungry when she offers some? Press F to save it for later." },
      { id: "pantry", text: "Peckish indoors? The pantry shelves in the kitchen have a snack for you, a few times a day." },
      { id: "pump", text: "Thirsty? The pump at the kitchen sink gives a cool drink of water. Good for stamina!" },
      // ---- Mom's knitting
      { id: "momKnits", text: "Bring Mom some yarn and press E by her: she'll knit you anything from a blueprint you know. Find more pattern pages and she can make new things!", now: yarn },
      { id: "pages", text: "Pattern pages blow into the yard on the breeze. Pocket one with F; fill a whole blueprint and Mom can knit it." },
      { id: "basket", text: "Leave your spare yarn in Mom's yarn basket inside. Give her time, and she just might knit you something special with the extra!", now: yarn },
      { id: "basketBack", text: "Changed your mind? You can take yarn back out of Mom's basket any time. She won't mind one bit.", ok: (g) => (g.tailor?.basketTotal?.() ?? 0) > 0 },
      { id: "fineNeedles", text: "Two sticks and a shiny pebble make fine needles for Mom. With those she can knit sweaters, pants and boots!", ok: (g) => tier(g) < 2, now: (g) => count(g, "stick") >= 2 && count(g, "pebble") >= 1 },
      { id: "boneNeedles", text: "Keep an eye out by Biscuit's dog house! Bring his old bone and two sticks to Mom's needle case inside, and she can have bone needles.", ok: (g) => tier(g) === 2 },
      { id: "moonsteel", text: "Moonsteel yarn is strong enough for armor! Give it to Mom and she can knit you a shimmering helm.", ok: (g) => has(g, "steelYarn"), now: (g) => has(g, "steelYarn") },
      // ---- making things
      { id: "sticks", text: "Need sticks? Whack any tree a few times and one may drop. The wind knocks a few down under the big trees, too." },
      { id: "craftBow", text: "Three sticks and a ball of yarn make a bow! Open your satchel with I and look under Craft.", ok: (g) => !bow(g), now: (g) => Boolean(g.craft?.can?.("bow")) },
      { id: "arrows", text: "One stick and two feathers make three arrows. Birds drop feathers when they're startled, or while they preen.", ok: bow, now: (g) => Boolean(g.craft?.can?.("arrows")) },
      { id: "shootBow", text: "Hold J or the mouse button to draw your bow, and let go to shoot. The ring on the ground shows where it'll land. Drawing tires you, so mind your stamina!", ok: bow },
      { id: "pullArrows", text: "Arrows stuck in a dummy or a tree? Walk up and press E to pull them all out. Ones in the grass you pick up just by walking over them.", ok: bow },
      { id: "holster", text: "Press H to sling your weapon on your back, and H again to take it back out.", ok: (g) => Boolean(g.arms?.hand || g.arms?.back) },
      { id: "pebbles", text: "Shiny pebbles glint around the yard. Pocket them! They help make Mom's needles, and with one in hand, a click (or J) throws it." },
      // ---- the satchel and the chest
      { id: "hotbar", text: "Pick a hotbar slot with 1–6, Tab or the mouse wheel: that's what Pip holds. X (or a right-click on the slot) uses it: eat it, open a map, read a letter, wear it, or take it in hand." },
      { id: "chest", text: "Satchel getting full? Pip's chest, at the foot of his bed upstairs, has room for 50 things." },
      // ---- digging
      { id: "shovel", text: "There's a shovel in the grass by the garden. Grab it! The birds around here sometimes bring treasure maps…", ok: (g) => Boolean(g.treasure) && !shovel(g) },
      { id: "dig", text: "Got a treasure map? Open it with X, find the X on the farm, then stand right on the spot and press E to dig!", ok: shovel },
      { id: "pipe", text: "That fine old pipe would make GrandPip's day. Hold it and press E next to him!", ok: (g) => has(g, "pipeBriar") && !pipeGiven(), now: (g) => has(g, "pipeBriar") },
      // ---- the family, the critters, the house
      { id: "biscuit", text: "Biscuit is a very good boy. Press E to pat him, or R for a belly rub (but not while he's tucked in his dog house)." },
      { id: "patches", text: "Patches is allowed in the house, so you can pet her indoors too. Biscuit has to stay outside, the poor fellow." },
      { id: "soot", text: "See a bush wiggling? That might be Soot, the little stray cat, hiding in there. Patches loves to pounce on him!" },
      { id: "banjo", text: "When GrandPip strikes up the banjo, just stand still: Pip will dance right along. Yee-haw!" },
      { id: "rocker", text: "Mom's rocker on the porch is free whenever she isn't in it. Sit a spell and watch the farm go by." },
      { id: "bed", text: "Tuckered out? Pip's bed upstairs fills up your health and stamina, and saves your game. At night, it sleeps you right to morning." },
      { id: "cellar", text: "There's a hatch to the cellar in the hall floor. Light the lantern first: it's dark as a boot down there!" },
      { id: "cellarFood", text: "The cellar keeps potatoes, carrots, apples and Mom's preserves. Help yourself to a few each day… but only one pickle!" },
      { id: "dummies", text: "Practice on the dummies in the yard: J, J, J for a jab, a cross and a kick! Run at one and attack for an uppercut." },
      { id: "mannequin", text: "The dummy in Pip's room is for dressing up. Show off your favourite knits on it!", ok: (g) => (g.wardrobe?.owned?.size ?? 0) > 1 },
      { id: "style", text: "Press T any time to switch between the 2D and 3D looks. Everyone stays right where they are!" },
    ];
  }

  V.Tips = { install, TIPS: null };
})(typeof window !== "undefined" ? window : globalThis);
