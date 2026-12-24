// Mom the tailor: she can knit anything, given the blueprint (all its pages), the right yarn, and good enough needles.
// Blueprint pages turn up around the homestead (one drifts in on the breeze now and then); collect a whole blueprint
// and it's learned. Then ask Mom (E near her): pick something she can make, she takes the yarn, knits it next time she
// sits down, and calls Pip over to try it on. Her needles can be upgraded (Pip crafts fine needles and gives them to her).
// Everything here is data, so new clothes, armor, yarns and needles are just new entries.
// Mom's yarn basket (pip-village-basket): yarn Pip puts in stays there until he takes it back out (T.take; at the basket
// itself or on her Basket page: "Taking some back? That's fine, sweetie."); blueprints use it first. Her needles go up in
// tiers (NEEDLES: wooden → fine → bone → steel → moonsteel → enchanted, st.needles = the tier): each knits faster and
// opens harder blueprints; T.upgradeNeedles() uses the next tier's materials (knit-station.js draws the needle case). Pieces
// take game time (BLUEPRINTS[id].time) and wait in her basket when done; with yarn in the basket and her needles free
// she sometimes whips up a basket-only surprise (shared/basket-knits.js; the Surprises page shows the collection).
//   Village.Tailoring.install(game) → game.tailor { BLUEPRINTS, YARNS, NEEDLES, learned(id), pages(id), needles, open(tab),
//     (tabs: "knit" = Ask, "basket", "needles", "surprises") · ask(bp, yarn) → job · yarnsFor(bp) · quote(bp) ·
//     give(kind, n), take(kind, n), basket(kind), have(kind), needleTier(), nextNeedles(), upgradeNeedles(),
//     job(), jobs(), ready(), pickUp(i), startSurprise(id?), gearStats(),
//     debugSurprise(n, { id, present }), debugFinish(), debugBasket(n), debugReveal(id) }
(function (root) {
  "use strict";
  const V = root.Village, INV = V.Inventory;
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---- the data (add more any time)
  const YARNS = { yarn: { name: "Wool yarn", color: "#e9dcc0" } };            // more later: cotton, silk, moonspun…
  // Mom's needles, by tier (st.needles = the tier she has). speed: how much faster she knits; cost: the materials for
  // that tier (any one of the lists; yarn can come from the satchel or her basket, everything else from the satchel).
  // More tiers later are just more entries.
  const NEEDLES = [
    { tier: 1, key: "wooden", name: "Wooden needles", speed: 1, text: "Her old birch pair. Hats, scarves, mittens, vests." },
    { tier: 2, key: "fine", name: "Fine needles", speed: 1.15, cost: [{ needles: 1 }, { stick: 2, pebble: 1 }], text: "Polished smooth: sweaters, pants, boots, cardigans, Moonsteel mail." },
    { tier: 3, key: "bone", name: "Bone needles", speed: 1.3, cost: [{ oldBone: 1, stick: 2 }], text: "Strong and slick: tighter stitches, quicker rows." },
    { tier: 4, key: "steel", name: "Steel needles", speed: 1.5, cost: [{ steelYarn: 1, pebble: 3 }], text: "Tough enough for metal yarns." },
    { tier: 5, key: "moonsteel", name: "Moonsteel needles", speed: 1.75, cost: [{ steelYarn: 3 }], text: "They glow faintly, and fly through the rows." },
    { tier: 6, key: "enchanted", name: "Enchanted needles", speed: 2.1, cost: [{ emberthread: 1, feather: 1, gold: 25 }], text: "Warm to the touch. They almost knit by themselves." },
  ];
  const BLUEPRINTS = {
    // time: how long she takes, in game seconds (a hat is quick, a sweater a good while; Moonsteel pieces longer still)
    hat: { name: "Knitted hat", pages: 1, yarn: { yarn: 1 }, needles: 1, makes: "hat", time: 60 },
    mittens: { name: "Mittens", pages: 1, yarn: { yarn: 1 }, needles: 1, makes: "mittens", time: 75 },
    scarf: { name: "Knitted scarf", pages: 2, yarn: { yarn: 2 }, needles: 1, makes: "scarf", time: 110 },
    sweater: { name: "Knitted sweater", pages: 3, yarn: { yarn: 3 }, needles: 2, makes: "sweater", time: 240 },
    pants: { name: "Knitted pants", pages: 3, yarn: { yarn: 3 }, needles: 2, makes: "pants", time: 200 },
    boots: { name: "Felted boots", pages: 2, yarn: { yarn: 2 }, needles: 2, makes: "boots", time: 140 },
    vest: { name: "Knitted vest", pages: 2, yarn: { yarn: 2 }, needles: 1, makes: "vest", time: 130 },
    cardigan: { name: "Knitted cardigan", pages: 3, yarn: { yarn: 3 }, needles: 2, makes: "cardigan", time: 220 },
  };
  // new wearables: boots (feet) and mittens (hands)
  Object.assign(INV.ITEMS, {
    mittens: { name: "Mittens", stack: 1, wear: "mittens", lines: ["Toasty fingers!"] },
    boots: { name: "Felted boots", stack: 1, wear: "boots", lines: ["Squishy!"] },
    cardigan: { name: "Knitted cardigan", stack: 1, wear: "cardigan", lines: ["Buttons! Fancy!"] },
    vest: { name: "Knitted vest", stack: 1, wear: "vest", lines: ["Very dapper."] },
    page: { name: "Pattern page", stack: 5, lines: ["A pattern page!"] },
    needles: { name: "Fine needles", stack: 1, lines: ["For Mom!"] },
  });
  const ICONS = {
    // the knit cap (as worn): mustard with a cream stripe, a ribbed cream brim, a little stem curling off to the side
    hat: { pal: { g: "#e6a434", G: "#a86e1e", c: "#fff6e2", w: "#f4f0ea", W: "#d8ccae", o: "#1d1630" }, rows: ["......ooo..", ".....oggo..", "...ooogoo..", "..ogggggo..", ".oGgggggGo.", ".occccccco.", ".oGggGggGo.", ".owWwWwWwo.", ".ooooooooo."] },
    page: { pal: { p: "#fbf6e6", P: "#d8ccae", l: "#7f9ad6", o: "#1d1630" }, rows: ["..ooooooo..", "..opppppPo.", "..oplllpPo.", "..opppppPo.", "..oplplpPo.", "..oppppppo.", "..opllllpo.", "..oppppppo.", "..ooooooo.."] },
    needles: { pal: { m: "#e8ecf4", M: "#9096a8", k: "#e65f5f", o: "#1d1630" }, rows: [".........ok", "........omo", ".......omo.", "..ok..omo..", "..omoomo...", "...omomo...", "..omo.mo...", ".omo..o....", "omo........", "oo........."] },
    mittens: { pal: { r: "#7ec88a", R: "#4c9a5a", w: "#ffffff", o: "#1d1630" }, rows: ["...........", "..ooo.ooo..", ".orrooorro.", "orrroorrro.", "orrrooorro.", "orrroorrro.", "owwwoowwwo.", "ooooooooo.."] },
    boots: { pal: { b: "#a88a6a", B: "#7a5e44", w: "#f4f0ea", o: "#1d1630" }, rows: ["...........", ".oooo.oooo.", ".owwo.owwo.", ".obbo.obbo.", ".obbo.obbo.", ".obbooobboo", ".obbbbobbbb", ".ooooooooo."] },
  };
  const _icon = INV.iconURL, cache = {};
  INV.iconURL = (kind) => {
    if (!ICONS[kind]) return _icon(kind);
    if (cache[kind]) return cache[kind];
    const ic = ICONS[kind], c = document.createElement("canvas"); c.width = 11; c.height = 10; const g = c.getContext("2d");
    ic.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && ic.pal[ch]) { g.fillStyle = ic.pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return (cache[kind] = c.toDataURL());
  };
  // Pip can make Mom fine needles (two sticks, a shiny pebble to polish them)
  V.Crafting.RECIPES.push({ id: "needles", name: "Fine needles (for Mom)", makes: { kind: "needles", n: 1 }, needs: { stick: 2, pebble: 1 }, icon: "needles", hint: "2 sticks + a shiny pebble" });

  function install(game) {
    const { inv, pc, vil, world } = game;
    // what's known: pages found per blueprint, blueprints learned, Mom's needles; the hat is known from the start
    const st = store.get("pip-village-tailor", null) ?? { pages: { hat: [1] }, needles: 1, queue: [] };
    const save = () => store.set("pip-village-tailor", st);
    const T = { BLUEPRINTS, YARNS, NEEDLES, st };
    T.pages = (id) => st.pages[id]?.length ?? 0;
    T.learned = (id) => T.pages(id) >= BLUEPRINTS[id].pages;
    T.count = (kind) => inv.slots.reduce((n, s) => n + (s && s.kind === kind ? s.n : 0), 0);
    // (the yarn can be in his satchel or already in her basket; she keeps at most two pieces on the go)
    // (yk: a chosen yarn; a wool pattern takes any wool-type yarn in its place: T.yarnsFor)
    T.can = (id, yk) => { const b = BLUEPRINTS[id]; return T.learned(id) && st.needles >= b.needles && (st.jobs?.length ?? 0) < 2 && (yk ? T.yarnsFor(id).includes(yk) && T.have(yk) >= yarnNeed(id) : T.haveAny(id) >= yarnNeed(id)); };
    // a page is pocketed: it files itself into its blueprint (and the pocket stays free)
    function filePage(bp, page) {
      const have = (st.pages[bp] ??= []);
      if (have.includes(page)) { pc.say("I've got this page already.", "neutral"); return false; }
      have.push(page); save();
      const b = BLUEPRINTS[bp];
      if (T.learned(bp)) { toast("📜 Blueprint complete!", `${b.name} — Mom can knit it now`, "page"); pc.say(pick(["Mom's gonna love this!", "Now Mom can make it!"]), "excited"); game.audio.sfx("sugar", pc); T.onLearned?.(bp); }
      else { toast("Blueprint page", `${b.name}: ${have.length} of ${b.pages}`, "page", true); game.audio.sfx("bloop", pc); }
      return true;
    }
    // a whole blueprint at once (a treasure: treasure.js gives the steel helm's this way, or drops its page)
    T.learn = (bp, quiet) => {
      const b = BLUEPRINTS[bp]; if (!b || T.learned(bp)) return false;
      st.pages[bp] = Array.from({ length: b.pages }, (_, i) => i + 1); save();
      if (!quiet) { toast("📜 Blueprint complete!", `${b.name} — Mom can knit it now`, "page"); game.audio.sfx("sugar", pc); }
      T.onLearned?.(bp); return true;
    };
    // a secret blueprint (b.secret: the Moonsteel ones) stays out of the basket and out of the drifting pages until it's
    // found (a page of it, its yarn in the satchel) or, with b.after, until that one is learned
    T.shown = (id) => { const b = BLUEPRINTS[id]; if (b?.gear) return T.pages(id) > 0;   /* (a piece from data: once a page of it turns up, creator C12) */ if (!b?.secret) return true; return T.pages(id) > 0 || (b.after ? T.learned(b.after) : Object.keys(b.yarn).some((k) => T.count(k) > 0)); };
    const drifts = (id) => { const b = BLUEPRINTS[id]; return !b.secret || Boolean(b.after && T.learned(b.after)); };
    // pages are world things (kind "page", o.bp, o.page); picking one up files it
    const _pg = inv.pocketGround, _pc = inv.pocketCarried;
    inv.pocketGround = (o) => { if (o.kind === "page") { world.remove(o.id); game.doSpecial("pocket", {}); filePage(o.bp, o.page); return true; } return _pg(o); };
    inv.pocketCarried = () => { const o = pc.carrying; if (o?.kind === "page") { pc.carrying = null; world.remove(o.id); filePage(o.bp, o.page); return true; } return _pc(); };
    // now and then a page blows in on the breeze (one not found yet), drifting down somewhere in the yard
    let nextPage = rnd(60, 150);
    T.hurryPage = (sec) => { nextPage = Math.min(nextPage, sec); };
    T.tick = (dt) => {
      nextPage -= dt * vil.speed;
      if (nextPage > 0) return; nextPage = rnd(240, 480);
      if (world.all().some((o) => o.kind === "page")) return;
      const missing = Object.entries(BLUEPRINTS).filter(([id]) => drifts(id)).flatMap(([id, b]) => Array.from({ length: b.pages }, (_, i) => [id, i + 1]).filter(([, p]) => !(st.pages[id] ?? []).includes(p)));
      if (!missing.length) return;
      // (an unlocked secret one, the steel mail after the helm, comes first most of the time, and a bit sooner)
      const hot = missing.filter(([id]) => BLUEPRINTS[id].secret);
      if (hot.length) nextPage = rnd(90, 150);
      const [bp, page] = hot.length && Math.random() < 0.8 ? pick(hot) : pick(missing), L = vil.L;
      const o = world.add({ kind: "page", x: rnd(L.yard.x0 + 20, L.yard.x1 + 120), y: rnd(L.yard.y0, L.yard.y1 + 60) }); o.bp = bp; o.page = page; o.z = 90; o.floating = true; o.title = `Pattern page (${BLUEPRINTS[bp]?.name ?? bp})`;
      game.audio.sfx("flutter", o);
    };
    T.dropPage = (bp, page) => { const o = world.add({ kind: "page", x: pc.x + 20, y: pc.y }); o.bp = bp; o.page = page; o.z = 60; o.floating = true; o.title = `Pattern page (${BLUEPRINTS[bp]?.name ?? bp})`; return o; };
    // giving Mom fine needles
    T.giveNeedles = () => (st.needles < 2 && inv.slots.some((s) => s?.kind === "needles") ? T.upgradeNeedles() : false);
    // ---- Mom's yarn basket ("pip-village-basket"): the yarn Pip has given her (kind → count; she won't give it back),
    // the basket-only surprises found so far (id → how many), and when she next feels like whipping something up
    const bk = store.get("pip-village-basket", null) ?? {};
    bk.yarn ??= {}; bk.found ??= {}; bk.next ??= rnd(150, 300); bk.given ??= 0;
    const saveB = () => store.set("pip-village-basket", bk);
    const BK = () => V.BasketKnits;
    const isYarn = (k) => Boolean(YARNS[k]);
    T.bk = bk;
    T.basket = (k) => bk.yarn[k] ?? 0;
    T.basketTotal = () => Object.values(bk.yarn).reduce((a, b) => a + b, 0);
    T.have = (k) => T.count(k) + T.basket(k);
    const MAX_JOBS = 2;
    // give yarn from the satchel into her basket (n balls of that kind; the whole stack when it's dragged in)
    T.give = (kind, n = 1) => {
      if (!isYarn(kind)) { vil.say?.("mom", pick(["That's not yarn, sweetie!", "Hm, I can't knit with that, dear."]), "happy"); return 0; }
      let moved = 0;
      for (let j = 0; j < n; j++) { const i = inv.slots.findIndex((s) => s?.kind === kind); if (i < 0) break; inv.take(i); bk.yarn[kind] = (bk.yarn[kind] ?? 0) + 1; moved++; }
      if (!moved) return 0;
      const first = !bk.given; bk.given += moved; saveB();
      const special = { bubblegum: "Bubblegum yarn! Ooh, it smells like strawberries… I'll think of something fun.", emberthread: "Emberthread! So warm… this wants to be something cozy.", steelYarn: "Moonsteel, for my basket? My, my. I'll keep it safe… and maybe surprise you." }[kind];
      vil.say?.("mom", first ? "For my basket? Thank you, sweetie! I just might whip something up with it…" : special && !bk["seen_" + kind] ? special : pick(["Into the basket it goes!", "Thank you, sweetie!", "Ooh, more yarn! My hands are itching already.", "I'll put that to good use!"]), "happy");
      if (special) { bk["seen_" + kind] = true; saveB(); }
      game.audio.sfx("pop", pc); toast("🧺 Into Mom's basket", `${moved} ${yarnWord(kind, moved)}`, kind, true);
      render(true); return moved;
    };
    // (dragging a satchel slot onto the basket: inventory.js calls this for a [data-drop] zone)
    inv.onDrop = (zone, i) => { if (zone !== "basket" || !T.isOpen) return false; const s = inv.slots[i]; if (!s) return false; if (!isYarn(s.kind)) { T.give(s.kind); return false; } return T.give(s.kind, s.n) > 0; };
    // take yarn back out of her basket into the satchel (as much as fits); Mom doesn't mind (said when she's about)
    let takeT = -99;
    T.take = (kind, n = 1, { mom = false } = {}) => {
      let moved = 0;
      while (moved < n && (bk.yarn[kind] ?? 0) > 0 && inv.canPocket(kind) && inv.add(kind, 1)) { bk.yarn[kind]--; moved++; }
      if (!bk.yarn[kind]) delete bk.yarn[kind];
      if (!moved) { if (T.basket(kind) > 0) pc.say(pick(["My satchel's full!", "No room in my satchel!"]), "sad"); return 0; }
      saveB();
      const m = vil.npcs?.mom, near = mom || T.isOpen || Boolean(m && m.visible !== false && Math.hypot(pc.x - m.x, pc.y - m.y) < 140);
      if (near && game.t - takeT > 20) { takeT = game.t; vil.say?.("mom", "Taking some back? That's fine, sweetie.", "happy"); }
      game.audio.sfx("pop", pc); toast("🧶 Out of Mom's basket", `${moved} ${yarnWord(kind, moved)}`, kind, true);
      render(true); return moved;
    };
    T.takeBack = (kind) => T.take(kind, 1);
    // which yarns a pattern takes (a wool pattern: any wool-type yarn, and the piece comes out in that yarn's colours)
    const WOOLS = ["yarn", "bubblegum", "emberthread"];
    const YARN_COLOR = { bubblegum: ["pink", "pink", "purple"], emberthread: ["orange", "red"] };
    T.yarnsFor = (id) => { const b = BLUEPRINTS[id], main = Object.keys(b?.yarn ?? {})[0]; return b?.yarns ?? (main === "yarn" ? WOOLS.filter((k) => YARNS[k] && !YARNS[k].special) : main ? [main] : []); };
    const yarnNeed = (id) => Object.values(BLUEPRINTS[id]?.yarn ?? {}).reduce((a, b) => a + b, 0);
    T.yarnNeed = yarnNeed;
    T.haveAny = (id) => Math.max(0, ...T.yarnsFor(id).map((k) => T.have(k)));
    T.bestYarn = (id) => { const n = yarnNeed(id), ok = T.yarnsFor(id).filter((k) => T.have(k) >= n); return ok.find((k) => T.basket(k) >= n) ?? ok[0] ?? T.yarnsFor(id)[0]; };
    // how long she'd take now (her needles speed her up), in her words
    T.quote = (id) => {
      const b = BLUEPRINTS[id]; if (!b) return null;
      const secs = (b.time ?? 90) / (T.needleTier()?.speed ?? 1), mins = Math.max(1, Math.round(secs / 60)), busy = st.jobs.length;
      const when = busy ? `right after the ${nameOf(st.jobs[0]).toLowerCase()} I'm on` : "starting right now";
      return { secs, mins, busy, text: `${b.name}? That'll take me about ${mins} minute${mins > 1 ? "s" : ""}, ${when}, sweetie.` };
    };

    // ---- her needles: the tier she has, the next one and what it takes, the upgrade (the needle case and her Needles
    // page both come here: knit-station.js)
    T.needleTier = () => NEEDLES[Math.max(1, Math.min(NEEDLES.length, st.needles | 0)) - 1];
    const matHave = (k) => T.count(k) + (isYarn(k) ? T.basket(k) : 0);
    T.matHave = matHave;
    T.nextNeedles = () => {
      const n = NEEDLES[st.needles]; if (!n) return null;
      const options = (n.cost ?? []).map((needs) => { const missing = Object.entries(needs).filter(([k, c]) => matHave(k) < c).map(([k, c]) => [k, c - matHave(k)]); return { needs, ok: !missing.length, missing }; });
      return { ...n, options, ok: options.some((o) => o.ok) };
    };
    const useUp = (k, c) => { for (let j = 0; j < c; j++) { const i = inv.slots.findIndex((s) => s?.kind === k); if (i >= 0) { game.arms?.release?.(k); inv.take(i); } else if (isYarn(k) && bk.yarn[k] > 0) { bk.yarn[k]--; if (!bk.yarn[k]) delete bk.yarn[k]; } } };
    const NEEDLE_LINES = { fine: "Oh, Pip! Fine needles! Now I can knit the fancy things!", bone: "Bone needles! Just like Grandma's. Oh, these are lovely, sweetie.", steel: "Steel needles! Nothing's too tough for me now!", moonsteel: "Moonsteel needles… they shimmer like a lake at night. My, my.", enchanted: "Oh! They're warm… and they're humming! Pip, sweetie, what did you do?" };
    T.upgradeNeedles = () => {
      const nx = T.nextNeedles();
      if (!nx) { vil.say?.("mom", "These are the finest needles in the whole world, sweetie!", "happy"); return false; }
      const o = nx.options.find((q) => q.ok);
      if (!o) { pc.say(pick(["I need more stuff for those.", "Not enough yet…"]), "neutral"); game.audio.sfx("tap", pc); return false; }
      for (const [k, c] of Object.entries(o.needs)) useUp(k, c);
      st.needles = nx.tier; save(); saveB();
      vil.say?.("mom", NEEDLE_LINES[nx.key] ?? "New needles! Thank you, sweetie!", "happy");
      pc.say(pick(["For you, Mom!", "Ta-da! New needles!"]), "excited");
      const opens = Object.values(BLUEPRINTS).filter((b) => b.needles === nx.tier && !b.gear).map((b) => b.name.toLowerCase());
      toast(`🪡 Mom's needles: ${nx.name}!`, `She knits ${Math.round((nx.speed - 1) * 100)}% faster${opens.length ? " · now " + opens.join(", ") : ""}`, "needles");
      game.audio.sfx("sugar", pc);
      T.onNeedles?.(nx.tier); render(true); return true;
    };

    // ---- what's on her needles: commissions (a blueprint) and her own surprises, one at a time, at most two waiting.
    // Each takes game time (BLUEPRINTS[id].time; a surprise by its rarity), keeps going while Pip's away (faster while
    // she sits knitting in her rocker, paused at night), and is saved, so it carries on after a reload. Finished pieces
    // wait in her basket (st.ready) until she can hold them up for him, or he picks them up in the panel.
    st.jobs ??= []; st.ready ??= [];
    const nameOf = (j) => (j.sid ? BK()?.ITEMS[j.sid]?.name : j.bp ? BLUEPRINTS[j.bp]?.name : null) ?? j.makes;
    const fixJob = (j) => { j.progress = Math.min(1, j.done / j.need); j.left = Math.max(0, j.need - j.done); return j; };
    st.jobs.forEach(fixJob); for (const r of st.ready) delete r.presenting;   // (a reload: nobody's holding anything up)
    T.job = () => st.jobs[0] ?? null;
    T.jobs = () => st.jobs;
    T.ready = () => st.ready;
    function newJob(bp, yk) {
      const b = BLUEPRINTS[bp], K = KN();
      let v = K?.roll?.(b.makes, game.wardrobe?.found) ?? (b.gear ? V.Equip?.roll?.(b.makes) : null) ?? null;   // (a piece from data: now and then in one of its colour presets, creator C12)
      const p = YARN_COLOR[yk] && K?.parse?.(v);   // (Bubblegum comes out pink, Emberthread orange or red: the yarn's own colours)
      if (p) { const c = pick(YARN_COLOR[yk]), k2 = K.kind(p.base, c, p.style); v = K.parse(k2) ? k2 : K.kind(p.base, c, "solid"); }
      return fixJob({ bp, yarn: yk ?? null, makes: b.makes, variant: v, need: b.time ?? 90, done: 0, line: pick([`Now, for Pip's ${b.name.toLowerCase()}…`, `Back to that ${b.name.toLowerCase()}…`, "Knit one, purl two… for Pip."]) });
    }
    const rate = () => { const m = vil.npcs?.mom; return (m?.act === "knit" && m.seated ? 1.6 : 1) * (T.needleTier()?.speed ?? 1); };
    function finish() {
      const j = st.jobs.shift(); if (!j) return;
      const r = { makes: j.makes, variant: j.variant, bp: j.bp ?? null, sid: j.sid ?? null };
      st.ready.push(r); save(); presentCool = 0;
      const m = vil.npcs?.mom, near = m && Math.hypot(pc.x - m.x, pc.y - m.y) < 90;
      if (!near) vil.say?.("mom", r.sid ? pick(["Pip! I made you a little something!", "Piiip! Come see what I made!"]) : pick(["Pip! It's ready!", "Piiip! Your " + nameOf(r).toLowerCase() + " is ready!"]), "happy");
      toast(r.sid ? "🎁 Mom made you a surprise!" : "🧶 Mom finished it!", r.sid ? "Go see her (or pick it up in her basket)" : `${nameOf(r)} · waiting in her basket`, r.sid ? "yarn" : r.variant ?? r.makes, true);
      render(true);
    }
    // a surprise: something from the basket-only table (shared/basket-knits.js) the basket's yarn allows; she uses it up
    T.startSurprise = (id) => {
      const B = BK(); if (!B) return null;
      id ??= B.roll(bk.yarn, { luck: T.gearStats().luck, found: bk.found });
      if (!id || !B.ITEMS[id]) return null;
      for (const [k, n] of Object.entries(B.ITEMS[id].needs)) bk.yarn[k] = Math.max(0, (bk.yarn[k] ?? 0) - n);
      for (const k of Object.keys(bk.yarn)) if (!bk.yarn[k]) delete bk.yarn[k];
      const j = fixJob({ sid: id, makes: B.heldBase(id), variant: id, need: B.time(id), done: 0, surprise: true, line: pick(["Hm… what shall I make with this…", "Ooh, I have an idea!", "Let's see what this yarn wants to be…", "Something special, I think…"]) });
      st.jobs.push(j); save(); saveB();
      const m = vil.npcs?.mom; if (m?.visible && !m.inside) vil.say?.("mom", j.line, "happy");
      return j;
    };
    // he takes a finished piece: from her hands (the scene: mode "wear" his tryOn gives it, "thing" goes in the satchel)
    // or from her basket in the panel ("panel")
    function take(r, mode) {
      const i = st.ready.indexOf(r); if (i < 0) return false;
      st.ready.splice(i, 1); save();
      const piece = r.sid ?? r.variant ?? r.makes;
      if (r.bp) T.done(r.makes, r.variant);
      if (mode !== "wear") { V.Inventory.ensure?.(piece); if (!inv.add(piece, 1)) { const o = inv.spawn?.(piece, pc.x + 10, pc.y + 4); void o; } }
      if (r.sid) { const fresh = !bk.found[r.sid]; bk.found[r.sid] = (bk.found[r.sid] ?? 0) + 1; saveB(); reveal(r.sid, fresh, r.line); }
      render(true); return true;
    }
    T.pickUp = (idx = 0) => {
      const r = st.ready[idx]; if (!r) return false;
      if (r.presenting) { pc.say("Mom's bringing it out!", "happy"); return false; }
      if (r.sid) r.line ??= BK()?.lineFor(r.sid);
      take(r, "panel"); game.audio.sfx("pop", pc);
      vil.say?.("mom", r.sid ? r.line ?? "Surprise! Do you like it?" : pick(["Here you go, sweetie!", "All done! Wear it well."]), "happy");
      return true;
    };
    const wearable = (r) => (r.sid ? Boolean(BK()?.ITEMS[r.sid]?.wear) : true);
    // when something's waiting and Pip comes near her (or near the door, if she's indoors), she holds it up
    let presentCool = 3;
    function tryPresent() {
      const r = st.ready.find((q) => !q.presenting); if (!r || T.isOpen || pc.inside || game.special) return;
      const m = vil.npcs?.mom, L = vil.L; if (!m || !L) return;
      const dm = Math.hypot(pc.x - m.x, pc.y - m.y), near = m.inside ? Math.min(dm, Math.hypot(pc.x - (L.doorPt?.x ?? m.x), pc.y - (L.doorPt?.y ?? m.y))) < 90 : dm < 90;
      T.lastPresent = { near, dm: Math.round(dm), inside: m.inside, safe: m.safe };
      if (!near) return;
      const nm = nameOf(r), opts = { name: r.sid ? "surprise" : nm.toLowerCase(), thing: !wearable(r),
        calls: r.sid ? [(r.line ??= BK().lineFor(r.sid)), "Pip! Come see!", "Come here, sweetie!"] : ["Pip! It's ready!", `Pip, sweetie! Your ${nm.toLowerCase()}!`],
        onTaken: () => { r.presenting = false; presentCool = 12; take(r, wearable(r) ? "wear" : "thing"); }, onKept: () => { r.presenting = false; presentCool = 90; } };
      if (vil.presentKnit?.(r.makes, r.variant, opts)) { r.presenting = true; r.presentAt = game.t; presentCool = 60; }
      else presentCool = 4;
    }
    // ---- her regular knitted gifts (every third time she sits down to knit, unasked: village-core momKnit asks here):
    // fair turns across EVERY garment she knits (shared/knit-colors.js GARMENTS), never the same kind twice in a row,
    // kinds he has nothing of yet much likelier, kinds she's made him often less likely. (Before this she picked from
    // four kinds at random once the first four were made, so a run of hats and pants could go on and on.)
    st.gifts ??= {};
    T.pickGift = () => {
      const K = KN(); if (!K) return null;
      const found = game.wardrobe?.found, kinds = Object.keys(K.GARMENTS).filter((b) => b !== st.lastGift);
      const has = (b) => (found ? [...found].some((k) => k.startsWith(b + "~")) : false) || game.wardrobe?.has?.(b);
      const ws = kinds.map((b) => (has(b) ? 1 : 4) / (1 + (st.gifts[b] ?? 0) * 0.6));
      let r = Math.random() * ws.reduce((a, c) => a + c, 0), pickK = kinds[0];
      for (let i = 0; i < kinds.length; i++) if ((r -= ws[i]) <= 0) { pickK = kinds[i]; break; }
      st.lastGift = pickK; st.gifts[pickK] = (st.gifts[pickK] ?? 0) + 1; save();
      return pickK;
    };
    // ---- what he's wearing (and lucky things in the satchel) adds up: tools/treasure-spec.md "Stats standard"
    const blankStats = () => ({ armor: 0, warmth: 0, speed: 0, stamina: 0, luck: 0, magic: 0, resist: { fire: 0, frost: 0, water: 0, storm: 0, shadow: 0 } });
    const addStats = (a, s) => { if (!s) return; for (const k of ["armor", "warmth", "speed", "stamina", "luck", "magic"]) a[k] += s[k] ?? 0; for (const k of Object.keys(a.resist)) a.resist[k] += s.resist?.[k] ?? 0; };
    T.gearStats = () => {
      const a = blankStats(), W = V.Wardrobe?.ITEMS;
      for (const k of Object.values(game.wardrobe?.worn ?? {})) { const it = W?.[k]; if (!it) continue; if (it.stats) addStats(a, it.stats); else if (it.armor) a.armor += it.armor; }
      const seen = new Set(); for (const s of inv.slots) if (s && !seen.has(s.kind) && INV.ITEMS[s.kind]?.slot === "trinket") { seen.add(s.kind); addStats(a, INV.ITEMS[s.kind].stats); }
      return a;
    };
    const baseStam = pc.stats.staminaMax;
    function applyStats() {
      const g = T.gearStats(); game.gearSpeed = Math.max(0.85, Math.min(1.3, 1 + 0.04 * g.speed));
      pc.stats.staminaMax = baseStam + 5 * Math.max(0, g.stamina); if (pc.stam > pc.stats.staminaMax) pc.stam = pc.stats.staminaMax;
      T.stats = g;
    }

    // ---- every frame (from game.js through T.tick): the work, the surprises, holding things up, the little icon
    const sparkle = (x, y, z, c) => vil.parts.push({ type: "sparkle", x, y, z, vx: 0, vy: 0, vz: 3, t: 0, life: 0.6, c: c ?? pick(["#fff6c0", "#ffffff", "#ffd0f0"]) });
    let saveT = 5, slow = 0, glint = 1;
    function work(dt) {
      const vdt = dt * (vil.speed ?? 1), night = vil.house?.night || vil.flags?.bed, m = vil.npcs?.mom;
      const j = st.jobs[0];
      if (j && !night) { j.done = Math.min(j.need, j.done + vdt * rate()); fixJob(j); if (j.done >= j.need) finish(); }
      // her own surprises: when she's free (indoors or knitting in her rocker) with yarn in the basket and nothing on
      // her needles, every 6–12 minutes or so she might (likelier with more yarn, and with more kinds of it)
      const tot = T.basketTotal();
      if (!st.jobs.length && tot > 0 && st.ready.length < 3 && !night && m && (m.safe || (m.act === "knit" && m.seated))) {
        bk.next -= vdt;
        if (bk.next <= 0) { bk.next = rnd(360, 720); const kinds = Object.keys(bk.yarn).filter((k) => bk.yarn[k] > 0).length; if (Math.random() < Math.min(0.9, 0.3 + 0.06 * tot + 0.08 * kinds)) T.startSurprise(); saveB(); }
      }
      if ((saveT -= dt) <= 0) { saveT = 5; if (st.jobs.length) save(); saveB(); }
      if ((presentCool -= dt) <= 0 && st.ready.length) tryPresent();
      // (asked to bring one out but something else came first, bedtime say: after a while it's back in her basket)
      for (const r of st.ready) if (r.presenting && game.t - (r.presentAt ?? 0) > 150 && vil.flags?.scene !== "gift") r.presenting = false;
      if ((slow -= dt) <= 0) { slow = 1; applyStats(); }
      // a glint now and then on the sparkly ones lying in the yard
      if ((glint -= dt) <= 0) { glint = rnd(0.8, 1.4); const B = BK(); if (B) for (const o of world.all()) if (B.ITEMS[o.kind]?.glow && !o.held && Math.random() < 0.35) sparkle(o.x + rnd(-3, 3), o.y, (o.z ?? 0) + rnd(3, 8)); }
      head();
    }
    // the little knitting icon over her head (a ball of yarn and a progress bar) or a gift when something's waiting:
    // one element over the stage, placed through the renderer, so it's the same in both styles
    const hd = document.createElement("div"); hd.className = "bk-head"; hd.hidden = true; hd.setAttribute("aria-hidden", "true");
    hd.innerHTML = `<span class="bk-ic">🧶</span><i class="bk-bar"><b></b></i>`; game.overlay.appendChild(hd);
    const hdIc = hd.querySelector(".bk-ic"), hdBar = hd.querySelector(".bk-bar b");
    let hdState = "", hdPct = -1;
    function head() {
      const m = vil.npcs?.mom, j = st.jobs[0], waiting = st.ready.length > 0;
      const show = m && m.visible && !m.inside && (j || waiting) && !st.ready.some((r) => r.presenting) && game.renderer?.toScreen;
      if (!show) { if (!hd.hidden) hd.hidden = true; return; }
      const s = waiting ? "gift" : "knit"; if (s !== hdState) { hdState = s; hdIc.textContent = waiting ? "🎁" : "🧶"; hd.classList.toggle("gift", waiting); }
      const pct = waiting ? 100 : Math.round((j?.progress ?? 0) * 100); if (pct !== hdPct) { hdPct = pct; hdBar.style.width = pct + "%"; }
      const p = game.renderer.toScreen(m.x, m.y, (m.seated ? 40 : 48) + (m.z ?? 0));
      hd.style.transform = `translate3d(${Math.round(p.x)}px,${Math.round(p.y)}px,0)`;
      if (hd.hidden) hd.hidden = false;
    }

    // ---- the reveal: a sparkly card when he gets one of her surprises (one element, reused)
    const rv = document.createElement("div"); rv.className = "bk-reveal"; rv.hidden = true; rv.setAttribute("role", "dialog"); rv.setAttribute("aria-label", "Mom's surprise");
    rv.innerHTML = `<div class="bk-card"><i class="bk-rays" aria-hidden="true"></i>${"<i class='bk-sp' aria-hidden='true'></i>".repeat(8)}<span class="bk-new">NEW!</span><span class="bk-pic"><img alt=""></span><b class="bk-name"></b><span class="bk-tier"></span><p class="bk-text"></p><p class="bk-stats"></p><p class="bk-mom"></p><small>Click to close</small></div>`;
    game.overlay.appendChild(rv);
    rv.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); hideReveal(); });
    let rvT = 0;
    const hideReveal = () => { clearTimeout(rvT); rv.classList.remove("show"); rv.hidden = true; };
    function reveal(id, fresh, line) {
      const B = BK(), it = B?.ITEMS[id]; if (!it) return;
      const t = B.TIERS[it.rarity], q = (s) => rv.querySelector(s);
      rv.style.setProperty("--rc", t.color); rv.classList.toggle("mythic", Boolean(t.shimmer)); rv.classList.toggle("fresh", fresh);
      q(".bk-pic img").src = INV.iconURL(id); q(".bk-name").textContent = it.name;
      q(".bk-tier").textContent = `${"★".repeat(t.stars)} ${t.name}${fresh ? "" : ` · you have ${bk.found[id]}`}`;
      q(".bk-text").textContent = it.text;
      const sw = V.BasketArt?.statWords?.(it.stats) ?? [];
      q(".bk-stats").textContent = [it.wear ? "Wear it" : it.slot === "trinket" ? "Keep it in your satchel" : it.gift ? `A present for ${it.gift}` : "A keepsake", ...sw, it.fx].filter(Boolean).join(" · ");
      q(".bk-mom").textContent = "Mom: “" + (line ?? B.lineFor(id)) + "”";
      rv.hidden = false; rv.classList.remove("show"); void rv.offsetWidth; rv.classList.add("show");
      clearTimeout(rvT); rvT = setTimeout(hideReveal, fresh ? 8000 : 5000);
      game.audio.sfx(fresh ? "sugar" : "bloop", pc);
      for (let i = 0; i < (fresh ? 14 : 6); i++) sparkle(pc.x + rnd(-10, 10), pc.y + rnd(-2, 2), rnd(10, 46), pick([t.color, "#ffffff", "#fff6c0"]));
      toast(fresh ? "✨ New surprise found!" : "Another one!", `${it.name} · ${t.name} ${"★".repeat(t.stars)}`, id, !fresh);
    }

    // ---- Mom's knitting basket: a cozy panel that slides in on the right of the game view (full height, about a quarter
    // wide), in three pages: Knit (every blueprint as a big card: ready, locked and what's missing, made, worn, queued),
    // Basket (the yarn she keeps: give yarn from the satchel, a button each or drag it in) and Surprises (the
    // basket-only collection, found vs. missing). Above them: what's on her needles now and what's waiting to be picked
    // up. Mouse, keys (↑↓ + Enter, ←→ or Q/R pages, P picks up, E/I/Esc close) and a gamepad (d-pad/stick, A, B closes,
    // LB/RB pages) all work; the stage keeps the keyboard focus, the cards just show which one is picked.
    const TABS = [["knit", "Ask"], ["basket", "Basket"], ["needles", "Needles"], ["surprises", "Surprises"]];
    let tab = "knit", askBp = null;   // (askBp: the pattern picked on the Ask page, now choosing its yarn)
    const panel = document.createElement("div"); panel.className = "knit-panel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Mom's knitting basket"); panel.setAttribute("aria-hidden", "true"); panel.inert = true;
    panel.innerHTML = `<div class="knit-head"><span class="knit-ball" aria-hidden="true"><img src="${INV.iconURL("yarn")}" alt=""></span><div class="knit-title"><b>Mom's Knitting Basket</b><small class="knit-sub"></small></div><button type="button" class="knit-x" data-a="close" aria-label="Close">✕</button></div>
      <div class="knit-now" aria-live="polite"></div>
      <div class="knit-tabs" role="tablist">${TABS.map(([id, nm]) => `<button type="button" role="tab" data-tab="${id}" title="${nm}" aria-label="${nm}">${id === "surprises" ? "✨" : nm}</button>`).join("")}</div>
      <div class="knit-list" role="listbox" aria-label="Things Mom can knit"></div>
      <p class="knit-foot"><kbd>↑↓</kbd> pick&ensp;<kbd>Enter</kbd> choose&ensp;<kbd>Q</kbd><kbd>R</kbd> pages&ensp;<kbd>Esc</kbd> close</p>`;
    game.overlay.appendChild(panel);
    const list = panel.querySelector(".knit-list"), sub = panel.querySelector(".knit-sub"), nowEl = panel.querySelector(".knit-now"), tabsEl = panel.querySelector(".knit-tabs");
    panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    panel.addEventListener("mousedown", (e) => { if (e.target !== list) e.preventDefault(); });   // (the stage keeps the focus, so the keys keep working)
    let sel = 0, entries = [], sig = "", nowSig = "";
    const wornNow = (kind) => Boolean(game.wardrobe?.isWorn?.(kind));
    const madeAlready = (kind) => Boolean(vil.knit?.made?.includes(kind)) || T.count(kind) > 0 || wornNow(kind);
    const yarnWord = (k, n) => (k === "yarn" ? (n > 1 ? "balls of yarn" : "ball of yarn") : `${n > 1 ? "balls" : "ball"} of ${(YARNS[k]?.name ?? k).replace(/ yarn$/, "")}${/yarn$/.test(YARNS[k]?.name ?? "") ? " yarn" : ""}`);
    function status(id) {
      const b = BLUEPRINTS[id], q = st.jobs.findIndex((j) => j.bp === id), rd = st.ready.some((r) => r.bp === id), oq = st.queue.indexOf(id);
      if (q === 0) return { k: "now", label: "Knitting now", note: `On her needles · ${Math.round(st.jobs[0].progress * 100)}%, ${soon(st.jobs[0])}.` };
      if (q > 0) return { k: "queued", label: "Next up", note: "Mom will start it as soon as she's done with the one on her needles." };
      if (rd) return { k: "ready", label: "Ready!", note: "It's waiting in her basket: pick it up above." };
      if (oq >= 0) return { k: oq === 0 && vil.knit?.item ? "now" : "queued", label: oq === 0 && vil.knit?.item ? "Knitting now" : "Next up", note: "Mom will knit it next time she sits down." };
      const missing = [];
      if (!T.learned(id)) { const n = b.pages - T.pages(id); missing.push(`${n} more pattern page${n > 1 ? "s" : ""}`); }
      if (st.needles < b.needles) missing.push(NEEDLES[b.needles - 1].name.toLowerCase());
      { const n = yarnNeed(id), m = n - T.haveAny(id), k = T.bestYarn(id); if (m > 0) missing.push(`${m} more ${yarnWord(k, m)}`); }
      const extra = wornNow(b.makes) ? "worn" : madeAlready(b.makes) ? "made" : null, mins = T.quote(id).mins, ys = T.yarnsFor(id);
      if (!missing.length) return { k: "ready", label: extra === "worn" ? "Wearing it" : extra === "made" ? "Made · knit another" : "Ready to knit", note: `Uses ${yarnNeed(id)} ${yarnWord(T.bestYarn(id), yarnNeed(id))}${ys.length > 1 ? " (or another wool-type yarn: pick it next)" : ""} · takes about ${mins} min.`, extra };
      const locked = !T.learned(id) || st.needles < b.needles;
      return { k: locked ? "locked" : "need", label: extra === "worn" ? "Wearing it" : extra === "made" ? "Made" : locked ? "Locked" : "Needs yarn", note: `Needs ${missing.join(", ")}.`, extra };
    }
    // how long until it's done, in Mom's words
    function soon(j) { const s = j.left / rate(); return s < 50 ? "almost done" : s < 90 ? "ready in about a minute" : `ready in ~${Math.round(s / 60)} min`; }
    const chip = (cls, icon, text, title) => `<span class="knit-chip${cls ? " " + cls : ""}" title="${title}"><img src="${INV.iconURL(icon)}" alt="">${text}</span>`;
    const giftIcon = "🎁";
    function cardHTML(e, i) {
      const on = i === sel ? " sel" : "";
      if (e.a === "needles") return `<button type="button" class="knit-card ok gift${on}" data-a="needles" data-i="${i}" role="option" aria-selected="${i === sel}"><span class="knit-pic"><img src="${INV.iconURL("needles")}" alt=""></span><span class="knit-body"><span class="knit-name">Give Mom the fine needles</span><span class="knit-badge ready">A gift for Mom</span><span class="knit-note">Then she can knit sweaters, pants and boots (her Needles page has the next ones).</span></span></button>`;
      if (e.a === "pickup") { const r = st.ready[e.r]; const surprise = Boolean(r.sid);
        return `<button type="button" class="knit-card ok pick${on}" data-a="pickup" data-r="${e.r}" data-i="${i}" role="option" aria-selected="${i === sel}"><span class="knit-pic">${surprise ? `<i class="knit-gift" aria-hidden="true">${giftIcon}</i>` : `<img src="${INV.iconURL(r.variant ?? r.makes)}" alt="">`}</span><span class="knit-body"><span class="knit-name">${surprise ? "A surprise from Mom!" : nameOf(r)}</span><span class="knit-badge ready">${r.presenting ? "She's bringing it out" : "Ready · pick it up"}</span><span class="knit-note">${surprise ? "Something she made all by herself from your basket yarn. What could it be?" : "All done and waiting in her basket."}</span></span></button>`; }
      if (e.a === "give") { const n = T.count(e.k);
        return `<button type="button" class="knit-card ok give${on}" data-a="give" data-k="${e.k}" data-i="${i}" role="option" aria-selected="${i === sel}"><span class="knit-pic"><img src="${INV.iconURL(e.k)}" alt=""></span><span class="knit-body"><span class="knit-name">${YARNS[e.k].name}</span><span class="knit-badge ready">Give 1 to Mom</span><span class="knit-note">You have ${n}. Enter gives one; <span role="button" class="knit-mini" data-a="giveAll" data-k="${e.k}">give all ${n}</span></span></span></button>`; }
      if (e.a === "sur") return surCell(e.id, i);
      const id = e.b, b = BLUEPRINTS[id], s = e.s, ok = T.can(id);
      const yarn = [[T.bestYarn(id), yarnNeed(id)]].map(([k, n]) => chip(T.have(k) >= n ? "have" : "", k, `${Math.min(T.have(k), n)}/${n}`, `${YARNS[k]?.name ?? k}: ${T.have(k)} of ${n} (satchel ${T.count(k)} + basket ${T.basket(k)})`)).join("");
      const chips = chip(T.learned(id) ? "have" : "", "page", `${T.pages(id)}/${b.pages}`, `Pattern pages: ${T.pages(id)} of ${b.pages}`) + yarn + chip(st.needles >= b.needles ? "have" : "", "needles", NEEDLES[b.needles - 1].name.split(" ")[0], `Needs ${NEEDLES[b.needles - 1].name.toLowerCase()}`);
      return `<button type="button" class="knit-card ${s.k}${ok ? " ok" : ""}${on}" data-b="${id}" data-i="${i}" role="option" aria-selected="${i === sel}" ${ok ? "" : 'aria-disabled="true"'} aria-label="${b.name}: ${s.label}. ${s.note}"><span class="knit-pic"><img src="${INV.iconURL(b.makes) || INV.iconURL(KN()?.canon?.(b.makes) ?? b.makes)}" alt="">${s.k === "locked" ? '<i class="knit-lock" aria-hidden="true">🔒</i>' : ""}</span><span class="knit-body"><span class="knit-name">${b.name}</span><span class="knit-badge ${s.k}${s.extra ? " " + s.extra : ""}">${s.k === "now" ? '<i class="knit-spin" aria-hidden="true">🧶</i> ' : ""}${s.label}</span><span class="knit-note">${s.note}</span>${s.k === "now" || s.k === "queued" ? "" : `<span class="knit-chips">${chips}</span>`}</span></button>`;
    }
    // ---- the Surprises page: every basket-only piece, found ones in colour (how many), missing ones as silhouettes
    function surCell(id, i) {
      const B = BK(), it = B.ITEMS[id], t = B.TIERS[it.rarity], n = bk.found[id] ?? 0, on = i === sel ? " sel" : "";
      return `<button type="button" class="ks-cell${n ? " have" : ""}${on}${t.shimmer ? " mythic" : ""}" style="--rc:${t.color}" data-a="sur" data-id="${id}" data-i="${i}" role="option" aria-selected="${i === sel}" aria-label="${n ? it.name : "Not found yet"} · ${t.name}"><img src="${INV.iconURL(id)}" alt="">${n ? (n > 1 ? `<span>×${n}</span>` : "") : "<em>?</em>"}</button>`;
    }
    function surDetail() {
      const B = BK(), e = entries[sel], id = e?.id; if (!id) return "";
      const it = B.ITEMS[id], t = B.TIERS[it.rarity], n = bk.found[id] ?? 0, needs = Object.entries(it.needs).map(([k, c]) => `${c > 1 ? c + "× " : ""}${YARNS[k]?.name ?? k}`).join(" + ");
      if (!n) return `<div class="ks-detail" style="--rc:${t.color}"><b>???</b><span class="ks-tier">${"★".repeat(t.stars)} ${t.name}</span><p>Not found yet. Leave yarn in Mom's basket and she might make it one day.</p><p class="ks-need">Basket needs: ${needs}</p></div>`;
      const sw = V.BasketArt?.statWords?.(it.stats) ?? [];
      return `<div class="ks-detail have" style="--rc:${t.color}"><img src="${INV.iconURL(id)}" alt=""><b>${it.name}</b><span class="ks-tier">${"★".repeat(t.stars)} ${t.name} · found ${n}</span><p>${it.text}</p><p class="ks-need">${[it.wear ? "Wearable (" + it.slot + ")" : it.slot === "trinket" ? "Lucky in the satchel" : it.gift ? "For " + it.gift : "Keepsake", ...sw, it.fx, it.classAffinity ? "Suits: " + it.classAffinity.join(", ") : ""].filter(Boolean).join(" · ")}</p></div>`;
    }
    function surprisesHTML() {
      const B = BK(); if (!B) return "";
      const got = B.LIST.filter((id) => bk.found[id]).length;
      return `<div class="ks"><div class="ks-head"><b>✨ Mom's Surprises</b><span>${got} / ${B.LIST.length} found</span></div><p class="kc-note">One-of-a-kind things Mom makes on her own from the yarn in her basket. No pattern for these: the only way is to leave her yarn. Special yarn makes special things!</p><div class="ks-grid">${entries.map((e, i) => (e.a === "sur" ? surCell(e.id, i) : "")).join("")}</div>${surDetail()}</div>`;
    }
    // ---- the Basket page: what she has, the drop zone, what he could give her
    function basketHTML() {
      const kinds = Object.keys(bk.yarn).filter((k) => bk.yarn[k] > 0), tot = T.basketTotal();
      const mood = tot ? Math.min(5, 1 + Math.floor(tot / 2) + Math.max(0, Object.keys(bk.yarn).length - 1)) : 0;
      const balls = kinds.length ? entries.map((e, i) => (e.a === "take" ? `<button type="button" class="kb-yarn${i === sel ? " sel" : ""}" data-a="take" data-k="${e.k}" data-i="${i}" role="option" aria-selected="${i === sel}" title="${YARNS[e.k]?.name ?? e.k} ×${bk.yarn[e.k]} · click takes one back, shift-click takes them all" aria-label="Take back ${YARNS[e.k]?.name ?? e.k} (${bk.yarn[e.k]} in the basket)"><img src="${INV.iconURL(e.k)}" alt=""><span>${bk.yarn[e.k]}</span></button>` : "")).join("") : `<span class="kb-empty">Her basket's empty. Drag yarn here from your hotbar, or give it below.</span>`;
      const give = entries.map((e, i) => (e.a === "give" ? cardHTML(e, i) : "")).join("");
      return `<div class="kb-drop" data-drop="basket" title="Drop yarn here"><div class="kb-h"><b>🧺 Mom's yarn basket</b><span>${tot} ball${tot === 1 ? "" : "s"}</span></div><div class="kb-balls">${balls}</div><div class="kb-mood" title="How much she's itching to knit something of her own">Itching to knit: ${"●".repeat(mood)}${"○".repeat(5 - mood)}</div></div>
        <p class="kc-note">Yarn you leave with Mom stays in her basket until you take it back (click a ball: one; shift-click: all). She uses it first for your blueprints, and now and then, when she's free, she whips up a surprise from it: things you can only get this way.</p>${give || '<p class="kc-note"><i>No yarn in your satchel to give.</i></p>'}`;
    }
    // ---- the Needles page: the same as the needle case on her sewing table (knit-station.js draws both)
    function needlesHTML() { return V.KnitStation?.needlesHTML?.(game, { sel: sel === 0, i: 0 }) ?? `<button type="button" class="knit-card ok${sel === 0 ? " sel" : ""}" data-i="0" data-a="upgrade"><span class="knit-body"><span class="knit-name">${T.needleTier().name}</span><span class="knit-note">${T.nextNeedles() ? "Next: " + T.nextNeedles().name : "The finest there are."}</span></span></button>`; }
    // ---- the Ask page, second step: the pattern picked, which yarn (and Mom's quote)
    const YARN_LOOK = { yarn: "A surprise colour and style", bubblegum: "Comes out bubblegum pink", emberthread: "Comes out ember orange or red", steelYarn: "Shining Moonsteel" };
    function askHTML() {
      const b = BLUEPRINTS[askBp], q = T.quote(askBp), n = yarnNeed(askBp);
      const head = `<div class="knit-card ok ask-head"><span class="knit-pic"><img src="${INV.iconURL(b.makes) || INV.iconURL(KN()?.canon?.(b.makes) ?? b.makes)}" alt=""></span><span class="knit-body"><span class="knit-name">${b.name}</span><span class="knit-badge queued">Which yarn?</span><span class="knit-note ask-quote">Mom: “${q.text}”</span></span></div>`;
      const rows = entries.map((e, i) => {
        const on = i === sel ? " sel" : "";
        if (e.a === "back") return `<button type="button" class="knit-card back${on}" data-i="${i}" role="option" aria-selected="${i === sel}"><span class="knit-body"><span class="knit-name">← Back to the patterns</span></span></button>`;
        const ok = T.can(askBp, e.k), have = T.have(e.k);
        return `<button type="button" class="knit-card give${ok ? " ok" : " need"}${on}" data-i="${i}" role="option" aria-selected="${i === sel}" ${ok ? "" : 'aria-disabled="true"'}><span class="knit-pic"><img src="${INV.iconURL(e.k)}" alt=""></span><span class="knit-body"><span class="knit-name">${YARNS[e.k]?.name ?? e.k}</span><span class="knit-badge ${ok ? "ready" : "need"}">${ok ? `Use ${n}` : `Need ${n - have} more`}</span><span class="knit-note">${YARN_LOOK[e.k] ?? "In that yarn's colours"} · basket ${T.basket(e.k)}, satchel ${T.count(e.k)}</span></span></button>`;
      }).join("");
      return head + rows;
    }
    function nowHTML() {
      const rows = st.jobs.map((j, i) => {
        const nm = j.sid ? "Something special… (a surprise)" : nameOf(j);
        return `<div class="kn-job${i ? " next" : ""}"><span class="kn-ic">${j.sid ? giftIcon : `<img src="${INV.iconURL(j.variant ?? j.makes)}" alt="">`}</span><span class="kn-b"><span class="kn-t">${i ? "Next: " : ""}${nm}</span>${i ? "" : `<i class="kn-bar"><b style="width:${Math.round(j.progress * 100)}%"></b></i><small>${soon(j)}${rate() > (T.needleTier()?.speed ?? 1) ? " · knitting fast!" : ""}</small>`}</span></div>`;
      }).join("");
      const rd = st.ready.length ? `<button type="button" class="kn-ready" data-a="pickup" data-r="0">${giftIcon} ${st.ready.length} ready in her basket · <b>Pick up</b></button>` : "";
      return rows || rd ? rows + rd : `<div class="kn-idle">Her needles are free.${T.basketTotal() ? " She might surprise you…" : ""}</div>`;
    }
    function buildEntries() {
      if (tab === "basket") return [...Object.keys(bk.yarn).filter((k) => bk.yarn[k] > 0).map((k) => ({ a: "take", k })), ...Object.keys(YARNS).filter((k) => T.count(k) > 0).map((k) => ({ a: "give", k }))];
      if (tab === "needles") return [{ a: "upgrade" }];
      if (tab === "knit" && askBp) return [...T.yarnsFor(askBp).map((k) => ({ a: "yarnPick", k })), { a: "back" }];
      if (tab === "surprises") return (BK()?.LIST ?? []).map((id) => ({ a: "sur", id }));
      const hasNeedles = inv.slots.some((s) => s?.kind === "needles");
      return [...st.ready.map((r, i) => ({ a: "pickup", r: i })), ...(hasNeedles ? [{ a: "needles" }] : []), ...Object.keys(BLUEPRINTS).filter((b) => T.shown(b)).map((b) => ({ b, s: status(b) }))];
    }
    function render(force) {
      entries = buildEntries();
      sel = Math.max(0, Math.min(sel, entries.length - 1));
      const ns = nowHTML(); if (force || ns !== nowSig) { nowSig = ns; nowEl.innerHTML = ns; }
      const now = JSON.stringify([tab, askBp, st.needles, entries.map((e) => [e.a, e.b, e.k, e.id, e.r, e.s?.k, e.s?.label, e.s?.note]), inv.slots.map((s) => s && s.kind + s.n), st.pages, bk.yarn, bk.found, st.ready.length, st.jobs.map((j) => j.bp ?? j.sid), game.wardrobe?.found?.size ?? 0, tab === "surprises" ? sel : 0]);
      if (!force && now === sig) return false; sig = now;
      sub.textContent = `Her needles: ${NEEDLES[st.needles - 1].name.split(" ")[0]} · basket: ${T.basketTotal()} yarn`;
      for (const b of tabsEl.children) { const on = b.dataset.tab === tab; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); }
      const top = list.scrollTop;
      list.innerHTML = tab === "basket" ? basketHTML() : tab === "surprises" ? surprisesHTML() : tab === "needles" ? needlesHTML() : askBp ? askHTML() : entries.map(cardHTML).join("") + collectionHTML();
      list.scrollTop = top;
      return true;
    }
    // the collection: every color and style of each piece, the ones Mom has knitted him shown with their picture (and how
    // rare they are), the rest as a faint dot of their color. Only the pieces he has the pattern for (or has found).
    const KN = () => V.Knit;
    function collectionHTML() {
      const K = KN(), found = game.wardrobe?.found; if (!K || !found) return "";
      const rows = Object.keys(K.GARMENTS).filter((b) => (BLUEPRINTS[b] && T.learned(b)) || [...found].some((k) => k.startsWith(b + "~"))).map((b) => {
        const all = K.all(b), have = all.filter((k) => found.has(k));
        const cells = all.map((k) => { const r = K.rarity(k), nm = K.name(k); return found.has(k) ? `<i class="kc-cell have ${r.id}" title="${nm} · ${r.name}"><img src="${INV.iconURL(k)}" alt="${nm}"></i>` : `<i class="kc-cell" title="Not knitted yet (${r.name.toLowerCase()})" style="--kc:${K.look(k).main}"></i>`; }).join("");
        return `<div class="kc-row"><div class="kc-h"><b>${K.GARMENTS[b].name[0].toUpperCase() + K.GARMENTS[b].name.slice(1)}</b><span>${have.length} / ${all.length}</span></div><div class="kc-grid">${cells}</div></div>`;
      }).join("");
      return rows ? `<div class="kc"><div class="kc-title">✿ Pip's collection</div><p class="kc-note">Every piece Mom knits comes out a surprise color and style. Rare ones glow.</p>${rows}</div>` : "";
    }
    const cards = () => list.querySelectorAll("[data-i]");
    function showSel() {   // keep the picked card in view (scrolling only the list, never the page)
      let c = null; for (const el of cards()) { const on = +el.dataset.i === sel; el.classList.toggle("sel", on); el.setAttribute("aria-selected", String(on)); if (on) c = el; }
      if (tab === "surprises") { const d = list.querySelector(".ks-detail"); if (d) d.outerHTML = surDetail(); }
      if (!c) return;
      const lr = list.getBoundingClientRect(), cr = c.getBoundingClientRect();
      if (cr.top < lr.top) list.scrollTop -= lr.top - cr.top + 6; else if (cr.bottom > lr.bottom) list.scrollTop += cr.bottom - lr.bottom + 6;
    }
    function move(d) { if (!entries.length) return; sel = (sel + d + entries.length) % entries.length; showSel(); }
    function setTab(t) { if (typeof t === "number") { const i = TABS.findIndex(([id]) => id === tab); t = TABS[(i + t + TABS.length) % TABS.length][0]; } if (t === "ask") t = "knit"; askBp = null; if (t === tab) { render(true); showSel(); return; } tab = t; sel = 0; list.scrollTop = 0; render(true); showSel(); game.audio.sfx("tap", pc); }
    T.setTab = setTab;
    function nope(i) { const c = [...cards()].find((el) => +el.dataset.i === i); if (c) { c.classList.remove("nope"); void c.offsetWidth; c.classList.add("nope"); } }
    const why = (b, yk) => (!T.learned(b) ? "I need the whole blueprint first." : st.needles < BLUEPRINTS[b].needles ? "Mom needs better needles for that." : st.jobs.length >= MAX_JOBS ? null : yk ? `We need more ${(YARNS[yk]?.name ?? "yarn").toLowerCase()}.` : "We need more yarn.");
    function choose(i = sel, whole = false) {
      const e = entries[i]; if (!e) return;
      if (e.a === "needles") { T.giveNeedles(); render(true); showSel(); return; }
      if (e.a === "upgrade") { if (!T.upgradeNeedles()) nope(i); render(true); showSel(); return; }
      if (e.a === "pickup") { T.pickUp(e.r); render(true); showSel(); return; }
      if (e.a === "give") { T.give(e.k, whole ? T.count(e.k) : 1); showSel(); return; }
      if (e.a === "take") { T.take(e.k, whole ? T.basket(e.k) : 1, { mom: true }); showSel(); return; }
      if (e.a === "sur") { showSel(); return; }
      if (e.a === "back") { askBack(); return; }
      if (e.a === "yarnPick") { if (!T.can(askBp, e.k)) { const w = why(askBp, e.k); if (w) pc.say(w, "neutral"); else vil.say?.("mom", "My hands are full, sweetie! Two at a time is plenty.", "happy"); nope(i); return; } T.ask(askBp, e.k); return; }
      const b = e.b;
      if (!T.can(b)) {
        const w = why(b);
        if (w) pc.say(w, "neutral"); else vil.say?.("mom", "My hands are full, sweetie! Two at a time is plenty.", "happy");
        nope(i); return;
      }
      // step two: which yarn (and her quote)
      askBp = lastAsk = b; render(true); sel = Math.max(0, entries.findIndex((q) => q.k === T.bestYarn(b))); render(true); list.scrollTop = 0; showSel(); game.audio.sfx("tap", pc);
    }
    let lastAsk = null;
    function askBack() { askBp = null; sel = Math.max(0, buildEntries().findIndex((q) => q.b === lastAsk)); render(true); showSel(); }
    // ask Mom for a piece: pattern bp in yarn yk (default: the best one he has); she takes the yarn (her basket first, then
    // his satchel) and starts it now or right after the one on her needles. Returns the job, or null.
    T.ask = (b, yk) => {
      yk ??= T.bestYarn(b);
      if (!BLUEPRINTS[b] || !T.can(b, yk)) return null;
      for (let j = 0; j < yarnNeed(b); j++) { if ((bk.yarn[yk] ?? 0) > 0) { bk.yarn[yk]--; if (!bk.yarn[yk]) delete bk.yarn[yk]; } else { const s = inv.slots.findIndex((x) => x?.kind === yk); if (s >= 0) inv.take(s); } }
      saveB();
      const q = T.quote(b), job = newJob(b, yk); st.jobs.push(job); save(); askBp = null; T.close();
      // (Moonsteel: Mom's delighted; the very first time she's back in her girlhood)
      const steel = Boolean(YARNS[yk]?.special);
      const line = steel ? (st.moonsteelSeen ? pick(["More Moonsteel! Oh, this'll shine like the moon itself.", "Moonsteel again! My, my. Leave it to me, sweetie.", "Ooh, Moonsteel! This calls for my steadiest hands."]) : "Moonsteel! I haven't seen this since I was a girl… Oh, Pip. Leave it to me.") : st.jobs.length > 1 ? `Right after this one, sweetie! About ${q.mins} minute${q.mins > 1 ? "s" : ""}.` : (job.need >= 240 ? pick(["Ooh, that's a big one! Give me a good while, sweetie.", "That'll take me some time… come back later!"]) : pick(["Ooh, I can do that! Give me a little while.", "For you? Of course, sweetie!", "That's a quick one! I'll start right away."]));
      if (steel && !st.moonsteelSeen) { st.moonsteelSeen = true; save(); }
      if (vil.knitSoon) vil.knitSoon(line); else vil.say?.("mom", line, "happy");
      pc.say(pick(["Mom, could you make me this?", "Pleeease?"]), "happy");
      toast("🧶 Mom's on it!", `${BLUEPRINTS[b].name} in ${YARNS[yk]?.name ?? yk} · about ${q.mins} min`, b && BLUEPRINTS[b].makes, true);
      return job;
    };
    panel.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a, tb = e.target.closest("[data-tab]");
      if (tb) return setTab(tb.dataset.tab);
      if (a === "close") return T.close();
      if (a === "giveAll") { const k = e.target.closest("[data-k]").dataset.k; T.give(k, T.count(k)); e.stopPropagation(); return; }
      if (a === "pickup" && !e.target.closest("[data-i]")) { T.pickUp(+e.target.closest("[data-r]").dataset.r || 0); render(true); return; }
      const c = e.target.closest("[data-i]"); if (!c) return;
      sel = +c.dataset.i; showSel(); choose(sel, e.shiftKey);
    });
    list.addEventListener("pointermove", (e) => { const c = e.target.closest("[data-i]"); if (c && +c.dataset.i !== sel && tab !== "surprises") { sel = +c.dataset.i; showSel(); } });
    // while it's open: refresh the cards now and then (Mom sits down to knit, yarn gets pocketed), and read the gamepad
    // (buttons act on release, and only after a press seen while open, so the press that opened it can't close it)
    const padDown = {}; let padRep = 0, padDir = null, raf = 0, last = 0, refresh = 0;
    function openLoop(t) {
      if (!T.isOpen) { raf = 0; return; }
      raf = requestAnimationFrame(openLoop);
      const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t;
      if ((refresh -= dt) <= 0) { refresh = 0.5; if (render()) showSel(); }
      const gp = [...(root.navigator?.getGamepads?.() ?? [])].find(Boolean); if (!gp) return;
      const btn = (i) => Boolean(gp.buttons[i]?.pressed), ay = gp.axes[1] ?? 0;
      const dir = btn(12) || ay < -0.5 ? -1 : btn(13) || ay > 0.5 ? 1 : 0;
      if (padDir === null) { padDir = dir; padRep = Infinity; }   // (a stick already held when it opened does nothing until let go)
      else if (dir !== padDir) { padDir = dir; if (dir) { move(dir); padRep = 0.32; } }
      else if (dir && (padRep -= dt) <= 0) { move(dir); padRep = 0.14; }
      for (const i of [0, 1, 4, 5]) {
        const p = btn(i);
        if (p && padDown[i] === false) padDown[i] = true;
        else if (!p && padDown[i] === true) { padDown[i] = false; game.input?.clear?.(); if (i === 0) choose(); else if (i === 1) T.close(); else setTab(i === 4 ? -1 : 1); }
        else if (!p) padDown[i] = false;
      }
    }
    let shut = 0;
    T.isOpen = false;
    T.open = (which) => {
      clearTimeout(shut); T.isOpen = true; panel.inert = false; panel.removeAttribute("aria-hidden"); panel.classList.add("show");
      // (something waiting: open on Knit, where it's at the top; else where he was)
      if (which === "ask") which = "knit";
      if (game.knitStation?.isOpen) game.knitStation.close(); if (game.storage?.isOpen) game.storage.close();
      askBp = null;
      if (which && TABS.some(([id]) => id === which)) tab = which; else if (st.ready.length) tab = "knit";
      render(true);
      const first = entries.findIndex((e) => e.a === "pickup" || e.a === "needles" || e.a === "give" || (e.b && T.can(e.b))); sel = first >= 0 ? first : 0; list.scrollTop = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (T.isOpen) { panel.classList.add("open"); showSel(); } }));
      padDown[0] = padDown[1] = padDown[4] = padDown[5] = null; padDir = null; last = 0; refresh = 0.5; if (!raf) raf = requestAnimationFrame(openLoop);
      game.audio.sfx("pop", pc);
    };
    T.close = () => {
      if (!T.isOpen) return; T.isOpen = false; panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); panel.inert = true;
      clearTimeout(shut); shut = setTimeout(() => { if (!T.isOpen) panel.classList.remove("show"); }, 420);
    };
    T.onKey = (e) => {
      if (!T.isOpen) return false;
      e.preventDefault();
      if (e.type !== "keydown") return true;
      const c = e.code;
      if ((c === "Escape" || c === "Backspace") && askBp) { if (!e.repeat) askBack(); }
      else if (c === "Escape" || c === "KeyE" || c === "KeyI" || c === "Tab") { if (!e.repeat) T.close(); }
      else if (c === "ArrowDown" || c === "KeyS") move(1);
      else if (c === "ArrowUp" || c === "KeyW") move(-1);
      else if (c === "ArrowRight" || c === "KeyD" || c === "KeyR") setTab(1);
      else if (c === "ArrowLeft" || c === "KeyA" || c === "KeyQ") setTab(-1);
      else if (/^Digit[1-4]$/.test(c)) setTab(TABS[+c.slice(5) - 1][0]);
      else if (c === "KeyP" && !e.repeat) { if (T.pickUp(0)) render(true); }
      else if (c === "Home") { sel = 0; showSel(); } else if (c === "End") { sel = entries.length - 1; showSel(); }
      else if ((c === "Enter" || c === "NumpadEnter" || c === "Space") && !e.repeat) choose(sel, e.shiftKey);
      return true;
    };
    // the per-frame work (blueprint pages drifting in are the tick above; steel.js wraps this too)
    const _pageTick = T.tick;
    T.tick = (dt) => { _pageTick(dt); work(dt); };
    // ---- testing helpers
    // debugSurprise(n, { id, present }): n surprises finished straight into her basket (she holds the first up when he's
    // near); debugFinish(): the piece on her needles done now; debugBasket(): a little of every yarn into the basket
    T.debugSurprise = (n = 1, { id = null, present = true } = {}) => {
      const B = BK(), out = []; if (!B) return out;
      for (let i = 0; i < n; i++) { const sid = id ?? B.roll({ yarn: 9, bubblegum: 9, emberthread: 9, steelYarn: 9 }, { luck: T.gearStats().luck, found: bk.found }); st.ready.push({ makes: B.heldBase(sid), variant: sid, bp: null, sid }); out.push(sid); }
      save(); if (present) presentCool = 0; render(true); return out;
    };
    T.debugTake = (i = 0) => T.pickUp(i);
    T.debugFinish = () => { const j = st.jobs[0]; if (!j) return false; j.done = j.need; fixJob(j); finish(); return true; };
    T.debugBasket = (n = 2) => { for (const k of Object.keys(YARNS)) bk.yarn[k] = (bk.yarn[k] ?? 0) + n; saveB(); render(true); return { ...bk.yarn }; };
    T.debugReveal = (id, fresh = true) => reveal(id, fresh);
    // she finished one from the queue
    T.done = (kind, variant) => {
      const i = st.queue.findIndex((id) => BLUEPRINTS[id].makes === kind); if (i >= 0) { st.queue.splice(i, 1); save(); }
      // a collectible: say which one, and whether it's new for the collection
      const K = KN(); if (K?.FIXED?.[kind]) { const it = INV.ITEMS[kind]; toast("⚔️ New armor!", `${K.FIXED[kind].name}${it?.armor ? ` · Armor +${it.armor}` : ""}`, kind); return; }
      if (!variant || !K?.parse(variant)) return;
      const r = K.rarity(variant), fresh = !game.wardrobe?.found?.has(variant);
      toast(fresh ? "✿ New for the collection!" : "Mom knitted another", `${K.name(variant)} · ${r.name} ${"★".repeat(r.stars)}`, variant, !fresh);
    };
    function toast(title, text, icon, quiet) {
      const el = document.createElement("div"); el.className = "craft-toast" + (quiet ? " quiet" : "");
      el.innerHTML = `<img src="${INV.iconURL(icon)}" alt=""><div><b>${title}</b><span>${text}</span></div>`;
      game.overlay.appendChild(el); setTimeout(() => el.classList.add("out"), quiet ? 1800 : 3400); setTimeout(() => el.remove(), quiet ? 2300 : 4000);
    }
    game.tailor = T;
    return T;
  }
  // the knitting basket's look: warm parchment with a knitted weave, a wooden frame stitched with yarn (all scoped to .knit-*)
  const css = `.knit-panel{--kp-wood:#8a5a34;--kp-wood2:#6b4226;--kp-stitch:#e0708c;--kp-paper:#f7ecd3;--kp-ink:#3a2418;--kp-ink2:#6b5040;--kp-sel:#e0708c;
  position:absolute;top:0;right:0;bottom:0;width:clamp(232px,25%,400px);max-width:100%;z-index:8;pointer-events:auto;display:none;flex-direction:column;container:knit/inline-size;
  color:var(--kp-ink);font:14px/1.3 "Rubik",system-ui,sans-serif;font-variant-ligatures:none;text-align:left;user-select:none;
  background:repeating-linear-gradient(45deg,#0000 0 5px,#b9905a12 5px 6px),repeating-linear-gradient(-45deg,#0000 0 5px,#b9905a12 5px 6px),radial-gradient(120% 80% at 30% 0%,#fff8e6,var(--kp-paper) 60%,#efdcb6);
  border-left:9px solid var(--kp-wood);border-radius:16px 0 0 16px;box-shadow:inset 3px 0 0 var(--kp-wood2),inset 0 0 26px #b07a4030,-6px 0 18px #0006;
  transform:translateX(calc(100% + 24px));transition:transform .38s cubic-bezier(.2,.9,.25,1.04)}
.knit-panel.show{display:flex}.knit-panel.open{transform:none}
.knit-panel::before{content:"";position:absolute;inset:6px 6px 6px 4px;border:2px dashed var(--kp-stitch);border-radius:11px 4px 4px 11px;opacity:.55;pointer-events:none}
.knit-panel *{box-sizing:border-box}
.knit-head{position:relative;display:flex;align-items:center;gap:9px;padding:12px 10px 8px 14px;border-bottom:2px dashed #c9a87a}
.knit-ball{flex:none;width:clamp(34px,14cqi,46px);aspect-ratio:1;display:grid;place-items:center;background:#fff7e4;border:2px solid #d9bf94;border-radius:50%;box-shadow:0 2px 0 #c9a87a}
.knit-ball img{width:72%;image-rendering:pixelated;animation:knitbob 2.4s ease-in-out infinite}
@keyframes knitbob{50%{transform:translateY(-2px) rotate(-8deg)}}
.knit-title{flex:1;min-width:0;display:grid}
.knit-title b{font:700 clamp(16px,7.3cqi,24px)/1.05 "Pixelify Sans","Courier New",monospace;color:#5a2e1c;text-shadow:0 1px 0 #fff8}
.knit-sub{font:500 clamp(11px,4.6cqi,13.5px)/1.3 "Rubik",system-ui,sans-serif;color:var(--kp-ink2);margin-top:2px}
.knit-x{flex:none;align-self:flex-start;width:32px;height:32px;border-radius:50%;border:2px solid #c9a87a;background:#fff7e4;color:#6b4226;font:700 15px/1 "Rubik",sans-serif;cursor:pointer}
.knit-x:hover{background:#ffe6ec;border-color:var(--kp-stitch)}
.knit-list{position:relative;flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:10px 10px 10px 12px;display:flex;flex-direction:column;gap:9px;scrollbar-width:thin;scrollbar-color:#c9a87a transparent}
.knit-card{position:relative;flex:none;display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:start;width:100%;padding:9px 10px;margin:0;text-align:left;cursor:pointer;
  background:#fffaf0;color:var(--kp-ink);border:2px solid #dcc59f;border-radius:13px;box-shadow:0 3px 0 #d8bf96;font:inherit;transition:transform .15s,border-color .15s,box-shadow .15s}
.knit-card:hover{border-color:#cfa877}
.knit-card.sel{border-color:var(--kp-sel);box-shadow:0 3px 0 #c45874,0 0 0 3px #f2b44355;transform:translateX(-3px)}
.knit-card.sel::before{content:"";position:absolute;left:-9px;top:50%;width:0;height:0;transform:translateY(-50%);border:6px solid transparent;border-left-color:var(--kp-sel)}
.knit-card:focus-visible{outline:2px solid #7fc8a9;outline-offset:2px}
.knit-pic{position:relative;width:clamp(44px,20cqi,64px);aspect-ratio:1;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#fff,#f3e4c6);border:2px solid #e2cda8;border-radius:50%}
.knit-pic img{width:74%;image-rendering:pixelated;image-rendering:crisp-edges}
.knit-lock{position:absolute;right:-4px;bottom:-4px;font:normal 15px/1 sans-serif;filter:drop-shadow(0 1px 0 #fff)}
.knit-body{display:flex;flex-direction:column;gap:3px;min-width:0}
.knit-name{font:600 clamp(15px,7cqi,20px)/1.1 "Pixelify Sans","Courier New",monospace;color:var(--kp-ink)}
.knit-badge{align-self:flex-start;font:600 clamp(11px,4.5cqi,13px)/1 "Rubik",sans-serif;padding:3px 8px 4px;border-radius:99px;background:#eadfcf;color:#6e5844;white-space:nowrap}
.knit-badge.ready{background:#dcf0d4;color:#2f6f3a}.knit-badge.need{background:#fde9c4;color:#8a5a10}.knit-badge.locked{background:#ece2d2;color:#7a6450}
.knit-badge.now{background:#ffdce6;color:#b23a62}.knit-badge.queued{background:#dfe9fb;color:#335f9e}
.knit-badge.worn,.knit-badge.made{box-shadow:inset 0 0 0 1.5px currentColor}
.knit-spin{display:inline-block;font-style:normal;animation:knitspin 1.6s linear infinite}
@keyframes knitspin{to{transform:rotate(360deg)}}
.knit-note{font:400 clamp(11.5px,4.9cqi,13.5px)/1.3 "Rubik",sans-serif;color:var(--kp-ink2)}
.knit-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
.knit-chip{display:inline-flex;align-items:center;gap:3px;font:600 clamp(10.5px,4.3cqi,12.5px)/1 "Rubik",sans-serif;padding:2px 6px 2px 3px;border-radius:7px;background:#f3e7d2;color:#9a6a50;border:1px dashed #d4b48c}
.knit-chip img{width:16px;image-rendering:pixelated}.knit-chip.have{background:#e6f3df;color:#3c7a45;border-style:solid;border-color:#b7d8ac}
.knit-card.locked{background:#f6eedf;box-shadow:0 3px 0 #ddc9a6}.knit-card.locked .knit-pic img{filter:grayscale(.75);opacity:.6}.knit-card.locked .knit-name{color:#7a6450}
.knit-card.now{background:#fff3f6;border-color:#f0a8bc}.knit-card.queued{background:#f6f9ff}
.knit-card.gift{background:#fff6dc;border-color:#f2b443}
.knit-card.nope{animation:knitnope .35s}
@keyframes knitnope{25%{transform:translateX(-7px)}50%{transform:translateX(3px)}75%{transform:translateX(-4px)}}
.kc{margin-top:4px;padding:8px 6px 4px;border-top:2px dashed #c9a87a}
.kc-title{font:700 clamp(15px,6.6cqi,19px)/1.1 "Pixelify Sans","Courier New",monospace;color:#5a2e1c}
.kc-note{margin:2px 0 6px;font:400 11.5px/1.3 "Rubik",sans-serif;color:var(--kp-ink2)}
.kc-row{margin-bottom:8px}.kc-h{display:flex;justify-content:space-between;font:600 12.5px/1.2 "Rubik",sans-serif;color:var(--kp-ink);margin-bottom:3px}.kc-h span{color:#9a6a50}
.kc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(22px,1fr));gap:3px}
.kc-cell{position:relative;aspect-ratio:1;display:grid;place-items:center;border-radius:6px;background:#f3e7d2;border:1px dashed #d4b48c;font-style:normal}
.kc-cell:not(.have)::after{content:"";width:34%;aspect-ratio:1;border-radius:50%;background:var(--kc);opacity:.35}
.kc-cell.have{background:#fffaf0;border:1px solid #cfa877}.kc-cell img{width:86%;image-rendering:pixelated}
.kc-cell.rare{box-shadow:0 0 0 1.5px #7fb0e8}.kc-cell.veryrare{box-shadow:0 0 0 1.5px #e0a030,0 0 6px #f2c24a}
.knit-foot{margin:0;padding:6px 10px 10px 14px;border-top:2px dashed #c9a87a;font:500 11.5px/1.5 "Rubik",sans-serif;color:var(--kp-ink2)}
.knit-foot kbd{font:600 10.5px "Rubik",system-ui,sans-serif;background:#fff7e4;color:#5a2e1c;border:1px solid #c9a87a;border-bottom-width:2px;border-radius:4px;padding:0 4px;margin:0 1px}
@container knit (max-width:290px){.knit-card{gap:8px;padding:8px}.knit-ball{display:none}.knit-pic{width:46px}}
@media (max-height:460px){.knit-head{padding-top:10px;padding-bottom:7px}.knit-foot{padding-top:5px;padding-bottom:8px}}
[data-style="3d"] .knit-panel{--kp-wood:#6a4a8a;--kp-wood2:#4a3268;--kp-stitch:#f08aa8;box-shadow:inset 3px 0 0 var(--kp-wood2),inset 0 0 26px #8a6ab030,-6px 0 18px #0008}
@media (prefers-reduced-motion:reduce){.knit-panel{transition:none}.knit-ball img,.knit-spin,.knit-card.nope{animation:none}}`;
  if (root.document && !document.getElementById("knit-css")) { const s = document.createElement("style"); s.id = "knit-css"; s.textContent = css; document.head.appendChild(s); }
  // Mom's basket, her needles, the Surprises page, the reveal card and the little icon over her head (all scoped)
  const css2 = `.knit-now{padding:7px 10px 6px 14px;border-bottom:2px dashed #c9a87a;display:flex;flex-direction:column;gap:5px}
.kn-job{display:flex;align-items:center;gap:8px}.kn-job.next{opacity:.75}.kn-ic{flex:none;width:30px;height:30px;display:grid;place-items:center;background:#fff7e4;border:2px solid #e2cda8;border-radius:50%;font:normal 17px/1 sans-serif}
.kn-ic img{width:76%;image-rendering:pixelated}.kn-b{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}.kn-t{font:600 13px/1.15 "Pixelify Sans","Courier New",monospace;color:var(--kp-ink)}
.kn-bar{display:block;height:8px;border-radius:5px;background:#ead9bb;border:1px solid #cfa877;overflow:hidden}.kn-bar b{display:block;height:100%;background:repeating-linear-gradient(-45deg,#e0708c 0 5px,#f08aa8 5px 10px);transition:width .5s;animation:knbar 1.2s linear infinite;background-size:14px 14px}
@keyframes knbar{to{background-position:14px 0}}
.knit-now small{font:500 11px/1.2 "Rubik",sans-serif;color:var(--kp-ink2)}.kn-idle{font:500 12px/1.3 "Rubik",sans-serif;color:var(--kp-ink2)}
.kn-ready{align-self:stretch;font:600 12.5px/1.2 "Rubik",sans-serif;color:#2f6f3a;background:#dcf0d4;border:2px solid #9fcf92;border-radius:9px;padding:5px 8px;cursor:pointer;text-align:left;animation:knpulse 1.6s ease-in-out infinite}
@keyframes knpulse{50%{box-shadow:0 0 0 3px #b7e8a855}}
.knit-tabs{display:flex;gap:4px;padding:6px 10px 0 14px}.knit-tabs button{flex:1;font:600 clamp(12px,5cqi,14px)/1 "Pixelify Sans","Courier New",monospace;padding:7px 4px 6px;border:2px solid #dcc59f;border-bottom:0;border-radius:10px 10px 0 0;background:#efe0c2;color:#7a6450;cursor:pointer}
.knit-tabs button.on{background:#fffaf0;color:#5a2e1c;border-color:var(--kp-sel);box-shadow:0 -2px 0 #f2b44355 inset}
.knit-gift{font:normal 28px/1 sans-serif;font-style:normal;animation:knitbob 2s ease-in-out infinite}
.knit-card.pick{background:#f2fbe9;border-color:#9fcf92}.knit-card.give{background:#fffdf6}
.knit-mini{display:inline-block;font:600 11px/1 "Rubik",sans-serif;padding:2px 6px;border-radius:6px;border:1px solid #cfa877;background:#fff7e4;color:#8a5a30;cursor:pointer}.knit-mini:hover{background:#ffe6ec}
.kb-drop{border:2px dashed #cfa877;border-radius:14px;padding:8px;background:radial-gradient(120% 90% at 50% 0%,#fff8e8,#f3e2c0);transition:border-color .15s,box-shadow .15s}
.kb-drop.over,.inv-dragging .kb-drop{border-color:#7fc8a9}.kb-drop.over{box-shadow:0 0 0 3px #7fc8a955,inset 0 0 12px #7fc8a944}
.kb-h{display:flex;justify-content:space-between;font:600 13px/1.2 "Rubik",sans-serif;color:var(--kp-ink)}.kb-h span{color:#9a6a50}
.kb-balls{display:flex;flex-wrap:wrap;gap:6px;margin:7px 0 4px;min-height:40px;align-items:center}.kb-empty{font:400 12px/1.3 "Rubik",sans-serif;color:var(--kp-ink2)}
.kb-yarn{position:relative;width:40px;height:40px;display:grid;place-items:center;background:#fffaf0;border:2px solid #dcc59f;border-radius:50%;cursor:pointer;padding:0}.kb-yarn img{width:72%;image-rendering:pixelated}
.kb-yarn span{position:absolute;right:-4px;bottom:-4px;font:700 11px/1 "Rubik",sans-serif;background:#5a2e1c;color:#fff;border-radius:9px;padding:2px 5px}.kb-yarn.nope{animation:knitnope .35s}
.kb-yarn.sel{border-color:var(--kp-sel);box-shadow:0 0 0 3px #f2b44355}.kb-yarn:hover{border-color:#cfa877}
.knit-card.ask-head{cursor:default;background:#fff3f6;border-color:#f0a8bc}.ask-quote{font-style:italic;color:#b23a62}.knit-card.back{grid-template-columns:1fr;padding:6px 10px}.knit-card.back .knit-name{font-size:14px}
.knit-tabs{gap:3px}.knit-tabs button{min-width:0;overflow:hidden;text-overflow:ellipsis;padding-left:2px;padding-right:2px;font-size:clamp(11px,4.6cqi,14px)}.knit-tabs button[data-tab="surprises"]{flex:0 0 auto;width:32px}
.kb-mood{font:500 11.5px/1.2 "Rubik",sans-serif;color:#b23a62;letter-spacing:.5px}
.ks-head{display:flex;justify-content:space-between;align-items:baseline}.ks-head b{font:700 clamp(15px,6.6cqi,19px)/1.1 "Pixelify Sans","Courier New",monospace;color:#5a2e1c}.ks-head span{font:600 12px "Rubik",sans-serif;color:#9a6a50}
.ks-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(36px,1fr));gap:4px;margin-top:4px}
.ks-cell{position:relative;aspect-ratio:1;display:grid;place-items:center;padding:0;border-radius:8px;background:#efe3cd;border:2px solid color-mix(in srgb,var(--rc) 55%,#d4b48c);cursor:pointer}
.ks-cell img{width:80%;image-rendering:pixelated;filter:brightness(0) opacity(.3)}.ks-cell em{position:absolute;font:700 13px/1 "Pixelify Sans",monospace;color:color-mix(in srgb,var(--rc) 70%,#6b5040);font-style:normal}
.ks-cell.have{background:#fffaf0;border-color:var(--rc);box-shadow:0 0 6px color-mix(in srgb,var(--rc) 45%,transparent)}.ks-cell.have img{filter:none}
.ks-cell span{position:absolute;right:1px;bottom:0;font:700 9.5px/1 "Rubik",sans-serif;color:#5a2e1c}
.ks-cell.sel{outline:3px solid var(--kp-sel);outline-offset:1px}.ks-cell.mythic.have{animation:ksmyth 2.4s linear infinite}
@keyframes ksmyth{0%,100%{box-shadow:0 0 8px #ff6ad5}33%{box-shadow:0 0 8px #6ad5ff}66%{box-shadow:0 0 8px #ffe06a}}
.ks-detail{margin-top:8px;padding:8px 10px;border-radius:12px;border:2px solid var(--rc);background:#fffaf0;display:grid;gap:2px}
.ks-detail img{width:44px;image-rendering:pixelated;float:left;margin-right:6px}.ks-detail b{font:700 15px/1.1 "Pixelify Sans",monospace;color:var(--kp-ink)}
.ks-tier{font:600 12px/1.2 "Rubik",sans-serif;color:color-mix(in srgb,var(--rc) 75%,#3a2418)}.ks-detail p{margin:2px 0 0;font:400 12px/1.3 "Rubik",sans-serif;color:var(--kp-ink2)}.ks-need{font-weight:600 !important;color:#8a5a30 !important}
.bk-head{position:absolute;left:0;top:0;z-index:5;pointer-events:none;translate:-50% -100%;display:flex;flex-direction:column;align-items:center;gap:1px;filter:drop-shadow(0 1px 0 #0008)}
.bk-head[hidden]{display:none}.bk-ic{font:normal clamp(13px,1.6vw,19px)/1 sans-serif;animation:bkbob 1.4s ease-in-out infinite}.bk-head.gift .bk-ic{animation:bkhop .9s ease-in-out infinite}
.bk-bar{display:block;width:clamp(18px,2.4vw,28px);height:4px;border-radius:3px;background:#2a1c24cc;overflow:hidden;border:1px solid #2a1c24}.bk-bar b{display:block;height:100%;background:#f08aa8}.bk-head.gift .bk-bar{display:none}
@keyframes bkbob{50%{transform:translateY(-2px) rotate(-10deg)}}@keyframes bkhop{50%{transform:translateY(-4px) scale(1.12)}}
.bk-reveal{position:absolute;inset:0;z-index:9;display:grid;place-items:center;pointer-events:auto;background:radial-gradient(circle,#0000 30%,#0006)}
.bk-reveal[hidden]{display:none}
.bk-card{position:relative;width:min(300px,86%);padding:16px 16px 10px;text-align:center;color:#3a2418;background:radial-gradient(120% 80% at 50% 0%,#fffdf4,#f7ecd3);border:3px solid var(--rc);border-radius:18px;box-shadow:0 0 0 4px #fff8,0 0 28px var(--rc),0 6px 0 #0005;overflow:hidden;font:14px/1.3 "Rubik",system-ui,sans-serif}
.bk-reveal.show .bk-card{animation:bkin .55s cubic-bezier(.2,1.4,.4,1)}
@keyframes bkin{0%{transform:scale(.3) rotate(-8deg);opacity:0}100%{transform:none;opacity:1}}
.bk-rays{position:absolute;left:50%;top:78px;width:520px;height:520px;margin:-260px 0 0 -260px;background:repeating-conic-gradient(from 0deg,color-mix(in srgb,var(--rc) 30%,transparent) 0 10deg,transparent 10deg 20deg);animation:bkspin 12s linear infinite;pointer-events:none}
@keyframes bkspin{to{transform:rotate(360deg)}}
.bk-sp{position:absolute;width:8px;height:8px;background:#fff;clip-path:polygon(50% 0,62% 38%,100% 50%,62% 62%,50% 100%,38% 62%,0 50%,38% 38%);animation:bktw 1.6s ease-in-out infinite}
.bk-sp:nth-of-type(2){left:12%;top:18%}.bk-sp:nth-of-type(3){left:82%;top:14%;animation-delay:.3s}.bk-sp:nth-of-type(4){left:20%;top:52%;animation-delay:.6s}.bk-sp:nth-of-type(5){left:78%;top:46%;animation-delay:.9s}
.bk-sp:nth-of-type(6){left:8%;top:80%;animation-delay:.2s}.bk-sp:nth-of-type(7){left:90%;top:78%;animation-delay:.5s}.bk-sp:nth-of-type(8){left:50%;top:6%;animation-delay:.8s}.bk-sp:nth-of-type(9){left:60%;top:60%;animation-delay:1.1s}
@keyframes bktw{0%,100%{transform:scale(.3);opacity:.2}50%{transform:scale(1.3) rotate(45deg);opacity:1}}
.bk-new{position:absolute;right:-30px;top:12px;transform:rotate(35deg);background:#e0708c;color:#fff;font:700 12px/1 "Pixelify Sans",monospace;padding:4px 34px;display:none}.bk-reveal.fresh .bk-new{display:block}
.bk-pic{position:relative;display:grid;place-items:center;width:110px;height:110px;margin:0 auto 6px;border-radius:50%;background:radial-gradient(circle,#fff,#f3e4c6);border:3px solid var(--rc)}
.bk-pic img{width:80%;image-rendering:pixelated;animation:knitbob 2.2s ease-in-out infinite}
.bk-name{position:relative;display:block;font:700 20px/1.1 "Pixelify Sans","Courier New",monospace;color:#5a2e1c}
.bk-tier{position:relative;display:block;font:700 13px/1.3 "Rubik",sans-serif;color:color-mix(in srgb,var(--rc) 80%,#3a2418);margin-top:2px}
.bk-text,.bk-stats,.bk-mom{position:relative;margin:6px 0 0;font-size:13px}.bk-stats{font-weight:600;color:#8a5a30}.bk-mom{font-style:italic;color:#b23a62}.bk-card small{position:relative;display:block;margin-top:8px;color:#9a8270;font-size:11px}
.bk-reveal.mythic .bk-card{animation:bkin .55s cubic-bezier(.2,1.4,.4,1),ksmyth 2.4s linear infinite}
@media (prefers-reduced-motion:reduce){.bk-rays,.bk-sp,.bk-ic,.kn-bar b,.kn-ready,.bk-pic img{animation:none}}`;
  if (root.document && !document.getElementById("basket-css")) { const s = document.createElement("style"); s.id = "basket-css"; s.textContent = css2; document.head.appendChild(s); }
  V.Tailoring = { install, BLUEPRINTS, YARNS, NEEDLES };
})(typeof window !== "undefined" ? window : globalThis);
