// Mom's basket-only knits: the one-of-a-kind things she whips up on her own from yarn Pip leaves in her yarn basket
// (tailoring.js "Basket"). There is NO blueprint for any of these: the only way to get one is to leave her yarn and let
// her surprise you. Most depend on what's in the basket (plain wool → basics and goofy things, Bubblegum → goofy pink
// things, Emberthread → warm and fiery things, Moonsteel → metal pieces; the rarest want a mix). Collectibles: the
// Surprises page in her panel shows found vs. missing.
// Worker-safe (no DOM): the 3D rig workers load this too (art3d/rig-worker.js) for the materials and the looks.
//   Village.BasketKnits = { TIERS, YARNS, ITEMS, LIST, look(id), rig(id), roll(basket, { luck, found, rnd }), tierOf(id),
//     shape(id), heldBase(id), lineFor(id), time(id) }
//   Item fields (tools/treasure-spec.md "Stats standard"): id, name, rarity, kind (basic|goofy|useful|treasure), value
//   (gold), slot (head|neck|body|legs|hands|feet|back|trinket|null), stats { armor, warmth, speed, stamina, luck, magic,
//   resist }, classAffinity?, abilities?, needs { yarnKind: n } (all of them must be in the basket; they're used up),
//   shape (how it's drawn), pal [main, trim, accent], pat (solid|stripes|dots|checks|zigzag|hearts|stars|flames|emblem|
//   rainbow|sparkle|rings), gift? (who it's really for), fx? (a tiny funny effect, words only for now), text (flavour),
//   line? (what Mom says when she hands it over), glow? (a little sparkle on it)
//   gum? (worn: Pip chews bubblegum and blows bubbles; set for every wearable that needs bubblegum yarn, gum.js)
//   Also wraps Village.Knit.look(id) so everything that draws a knitted piece by its look (Mom's needles, Mom holding it
//   up, both styles) draws these too, and adds their rig materials bk_<id> / bk_<id>D / bk_<id>T / bk_<id>A.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  // tiers: the same names, colours and drop weights as the yarn catalogue (shared/yarn-catalogue.js RARITY)
  const TIERS = {
    common: { name: "Common", stars: 1, w: 100, color: "#b8b2a6", value: 4, time: 70 },
    uncommon: { name: "Uncommon", stars: 2, w: 40, color: "#6cc07a", value: 12, time: 110 },
    rare: { name: "Rare", stars: 3, w: 15, color: "#5aa0e8", value: 40, time: 180 },
    epic: { name: "Epic", stars: 4, w: 5, color: "#a57ae0", value: 120, time: 260 },
    legendary: { name: "Legendary", stars: 5, w: 1, color: "#f0a030", value: 400, time: 360 },
    mythic: { name: "Mythic", stars: 6, w: 0.3, color: "#ff6ad5", value: 1000, time: 480, shimmer: true },
  };
  // the yarns that exist as things today (names and colours from the catalogue; the rest of it isn't in the game yet)
  const YARNS = {
    yarn: { name: "Wool yarn", short: "wool", color: "#e9dcc0", fam: "natural", rarity: "common" },
    bubblegum: { name: "Bubblegum yarn", short: "bubblegum yarn", color: "#ff6fb8", fam: "food", rarity: "uncommon" },
    emberthread: { name: "Emberthread", short: "Emberthread", color: "#ff8a3a", fam: "elemental", rarity: "rare" },
    steelYarn: { name: "Moonsteel yarn", short: "Moonsteel", color: "#a9b8d4", fam: "metal", rarity: "rare" },
  };
  const S = (o = {}) => ({ armor: o.armor ?? 0, warmth: o.warmth ?? 0, speed: o.speed ?? 0, stamina: o.stamina ?? 0, luck: o.luck ?? 0, magic: o.magic ?? 0, resist: { fire: o.fire ?? 0, frost: o.frost ?? 0, water: o.water ?? 0, storm: o.storm ?? 0, shadow: o.shadow ?? 0 } });
  const SLOT_OF = { hat: "head", pomhat: "head", earmuffs: "head", headband: "head", scarf: "neck", longscarf: "neck", sweater: "body", pants: "legs", mittens: "hands", socks: "feet", cape: "back" };
  const W = { yarn: 1 };
  //  id: [name, rarity, kind, needs, shape, pal, pat, stats, text, extra]
  const T = {
    // ---- basics (plain wool)
    dishCloth: ["Dish Cloth", "common", "basic", W, "cloth", ["#8cc4ee", "#f4f0ea", "#6f8fd8"], "stripes", {}, "For the dishes. Mom has already used it twice."],
    potHolder: ["Pot Holder", "common", "basic", W, "cloth", ["#e65f5f", "#f4f0ea", "#f4f0ea"], "checks", { fire: 1 }, "Hot pie? No problem.", { slot: "trinket" }],
    teaCosy: ["Tea Cosy", "common", "basic", W, "cosy", ["#6cc07a", "#f4f0ea", "#e65f5f"], "stripes", {}, "Keeps GrandPip's tea warm while he forgets about it."],
    eggCosy: ["Egg Cosy", "common", "basic", W, "cosy", ["#e6b040", "#f4f0ea", "#f4f0ea"], "dots", {}, "A tiny hat for a breakfast egg. The egg looks very smart."],
    doily: ["Lace Doily", "common", "basic", W, "cloth", ["#f4f0ea", "#d4cec4", "#f08ab8"], "zigzag", {}, "For under the lamp. Do NOT put your muddy boots on it."],
    plainSocks: ["Plain Socks", "common", "basic", W, "socks", ["#a0724a", "#f4f0ea", "#f4f0ea"], "solid", { warmth: 1 }, "Plain, brown, perfect."],
    greyBeanie: ["Plain Grey Beanie", "common", "basic", W, "hat", ["#8a8898", "#5e5c6c", "#5e5c6c"], "solid", { warmth: 1 }, "Very sensible. GrandPip approves."],
    legWarmers: ["Leg Warmers", "common", "basic", W, "pants", ["#9a7ad8", "#f4f0ea", "#f08ab8"], "stripes", { warmth: 1 }, "Mom says these were very popular once."],
    // ---- goofy (plain wool)
    biscuitSweater: ["A Sweater for Biscuit", "uncommon", "goofy", W, "petsweater", ["#e65f5f", "#f4f0ea", "#f4f0ea"], "stripes", {}, "Four sleeves and a hole for the tail. Biscuit is… tolerating it.", { gift: "Biscuit", fx: "Biscuit wags harder (probably)" }],
    beardWarmer: ["GrandPip's Beard Warmer", "uncommon", "goofy", W, "beardwarmer", ["#a0724a", "#e6b040", "#e6b040"], "stripes", {}, "A cosy for a beard. GrandPip says he'll wear it 'when it's cold enough'. It never is.", { gift: "GrandPip" }],
    dummyCosy: ["A Cosy for the Dummy", "uncommon", "goofy", W, "dummycosy", ["#e65f5f", "#e6b040", "#6f8fd8"], "rainbow", {}, "Now the practice dummy won't catch a chill between bonks.", { gift: "the practice dummy" }],
    oneMitten: ["One Mitten", "uncommon", "goofy", W, "onemitten", ["#4cb8b0", "#f4f0ea", "#f4f0ea"], "solid", { warmth: 1 }, "Just the one. 'I ran out of yarn, sweetie. Or patience.'", { slot: "trinket", fx: "one warm hand" }],
    knittedFish: ["A Knitted Fish", "uncommon", "goofy", W, "fish", ["#4cb8b0", "#94dcbc", "#f0954a"], "stripes", {}, "It doesn't swim. The cats are VERY interested anyway.", { fx: "cats stare at it" }],
    noseCosy: ["Nose Cosy", "uncommon", "goofy", W, "cosy", ["#f08ab8", "#f4f0ea", "#e65f5f"], "hearts", {}, "For a cold nose. You look ridiculous. You look warm."],
    lumpyScarf: ["A Very Lumpy Scarf", "uncommon", "goofy", W, "scarf", ["#e6b040", "#6cc07a", "#6cc07a"], "zigzag", { warmth: 1 }, "Mom was knitting this during a thunderstorm. You can tell."],
    chickenHat: ["Chicken Hat", "uncommon", "goofy", W, "pomhat", ["#f4f0ea", "#e6b040", "#e65f5f"], "solid", { luck: 1 }, "Bawk. (It has a little red comb on top.)", { fx: "the birds give you funny looks" }],
    sootBooties: ["Soot's Little Booties", "uncommon", "goofy", W, "booties", ["#5e5c6c", "#f08ab8", "#f08ab8"], "solid", {}, "Four tiny boots. Soot kicked them off in four different directions.", { gift: "Soot" }],
    scarf30: ["A Scarf Thirty Feet Long", "rare", "goofy", { yarn: 3 }, "coil", ["#6f8fd8", "#f4f0ea", "#e6b040"], "stripes", {}, "Mom lost count. Then she lost track of time. Then it was Thursday.", { fx: "trip hazard" }],
    // ---- useful (plain wool)
    luckySocks: ["Lucky Socks", "rare", "useful", W, "socks", ["#6cc07a", "#f4f0ea", "#e6b040"], "dots", { luck: 2 }, "Little clovers all over. Never, ever wash them.", { classAffinity: ["rogue", "bard"] }],
    runnerBand: ["Runner's Headband", "rare", "useful", W, "headband", ["#e65f5f", "#f4f0ea", "#f4f0ea"], "stripes", { speed: 2 }, "Zoom.", { classAffinity: ["ranger", "rogue"] }],
    woolEarmuffs: ["Warm Earmuffs", "uncommon", "useful", W, "earmuffs", ["#6f8fd8", "#f4f0ea", "#f4f0ea"], "solid", { warmth: 2, frost: 1 }, "Fluffy. You can't hear GrandPip's stories. (He's offended.)"],
    luckyPouch: ["Lucky Rabbit Pouch", "uncommon", "useful", W, "pouch", ["#f4f0ea", "#f08ab8", "#a0724a"], "solid", { luck: 1 }, "A little knitted bunny pouch. Keep it in your satchel for luck.", { slot: "trinket" }],
    marathonScarf: ["Marathon Scarf", "rare", "useful", { yarn: 2 }, "scarf", ["#4cb8b0", "#f4f0ea", "#f4f0ea"], "stripes", { stamina: 2, warmth: 1 }, "Long enough to keep you going, short enough not to trip on.", { classAffinity: ["warrior", "ranger"] }],
    // ---- Bubblegum: goofy, pink, bouncy
    bubbleBeanie: ["Bubblegum Pom Beanie", "uncommon", "goofy", { bubblegum: 1 }, "pomhat", ["#ff8ac8", "#ffe0f0", "#ffffff"], "solid", { speed: 1 }, "Smells like strawberries. The pom-pom bounces when you jump.", { fx: "boing" }],
    stickySocks: ["Sticky Socks", "uncommon", "goofy", { bubblegum: 1 }, "socks", ["#ff8ac8", "#ffe0f0", "#ffe0f0"], "solid", { speed: 1 }, "They squeak on every step. Biscuit hates them.", { fx: "squeak" }],
    pinkPoodle: ["A Knitted Poodle", "rare", "goofy", { bubblegum: 1, yarn: 1 }, "toy", ["#ff8ac8", "#ffe0f0", "#2a1c24"], "dots", {}, "Fluffy, pink, and extremely fancy. Biscuit is jealous.", { fx: "Biscuit sulks a little" }],
    bubbleSweater: ["Bubble Sweater", "rare", "goofy", { bubblegum: 2 }, "sweater", ["#ff8ac8", "#ffe0f0", "#8cc4ee"], "dots", { luck: 1, speed: 1 }, "Covered in little bubbles. One of them is real. Don't pop it.", { classAffinity: ["bard"] }],
    gumMittens: ["Gummy Mittens", "uncommon", "goofy", { bubblegum: 1 }, "mittens", ["#ff8ac8", "#9a7ad8", "#ffe0f0"], "stripes", { luck: 1 }, "Sticky. Things stay in your hands. Including the mittens.", { fx: "never drops a thing" }],
    // ---- Emberthread: warm and fiery
    emberMittens: ["Ember Mittens", "rare", "useful", { emberthread: 1 }, "mittens", ["#ff8a3a", "#ffe6a8", "#ffd34a"], "flames", { warmth: 2, fire: 1 }, "Toasty as a campfire. Great for snowball fights.", { glow: true, classAffinity: ["mage", "cleric"] }],
    toastyEarmuffs: ["Toasty Earmuffs", "rare", "useful", { emberthread: 1, yarn: 1 }, "earmuffs", ["#ff8a3a", "#c84a1a", "#ffd34a"], "solid", { warmth: 3, frost: 1 }, "Like wearing two tiny warm suns on your ears.", { glow: true }],
    hearthSocks: ["Hearthside Socks", "rare", "useful", { emberthread: 1 }, "socks", ["#c84a1a", "#ffe6a8", "#ffd34a"], "flames", { warmth: 2, stamina: 1 }, "Feel like you've been sitting by the fire all day."],
    emberCosy: ["Ember Tea Cosy", "uncommon", "goofy", { emberthread: 1 }, "cosy", ["#ff8a3a", "#ffe6a8", "#ffd34a"], "flames", {}, "Keeps the tea hot. Forever. GrandPip can't drink it.", { glow: true, fx: "tea too hot" }],
    dragonPlush: ["Little Knitted Dragon", "epic", "treasure", { emberthread: 1, yarn: 2 }, "toy", ["#e65f5f", "#ffd34a", "#ff8a3a"], "flames", { fire: 1, magic: 1 }, "It has tiny felt flames coming out of its nose. It's called Sparky now.", { slot: "trinket", glow: true, classAffinity: ["mage"] }],
    // ---- Moonsteel: metal pieces
    steelGauntlets: ["Moonsteel Gauntlets", "rare", "useful", { steelYarn: 1 }, "mittens", ["#a9b8d4", "#86b6ec", "#ffffff"], "rings", { armor: 1, luck: 1 }, "Knitted from moonlight and steel. Light as wool.", { glow: true, classAffinity: ["warrior", "cleric"] }],
    steelCoif: ["Moonsteel Coif", "rare", "useful", { steelYarn: 1 }, "hat", ["#a9b8d4", "#86b6ec", "#86b6ec"], "rings", { armor: 1, shadow: 1 }, "A soft knight's hood of moonsteel rings.", { glow: true, classAffinity: ["warrior", "cleric"] }],
    chainSocks: ["Chainmail Socks", "uncommon", "goofy", { steelYarn: 1 }, "socks", ["#a9b8d4", "#6f7e9f", "#86b6ec"], "rings", { armor: 1, speed: -1 }, "Clink. Clink. Clink. Very safe toes.", { fx: "clink clink" }],
    knightDoll: ["Tiny Knight Doll", "epic", "treasure", { steelYarn: 1, yarn: 1 }, "toy", ["#a9b8d4", "#e65f5f", "#86b6ec"], "rings", { armor: 1 }, "A little knight with a little Moonsteel helm. Looks a lot like you.", { slot: "trinket", glow: true }],
    // ---- the rarest (bespoke looks)
    starCap: ["Wizard's Night Cap", "epic", "treasure", { steelYarn: 1, bubblegum: 1 }, "pomhat", ["#5a4a9e", "#e6b040", "#fff6c0"], "stars", { magic: 2, luck: 1 }, "Covered in stars that twinkle when nobody's looking.", { glow: true, classAffinity: ["mage"], bespoke: true }],
    moonlitShawl: ["Moonlit Shawl", "legendary", "treasure", { steelYarn: 1, yarn: 1 }, "cape", ["#2e3a78", "#86b6ec", "#fff6c0"], "stars", { magic: 2, luck: 2, warmth: 1, shadow: 1 }, "Mom knitted it by moonlight. It holds a little of the night sky.", { glow: true, classAffinity: ["mage", "cleric"], abilities: ["moonveil"], bespoke: true, line: "I knitted this one by moonlight, sweetie. I couldn't help myself…" }],
    capeOfCourage: ["Pip's Cape of Courage", "legendary", "treasure", { emberthread: 1, yarn: 1 }, "cape", ["#d8343e", "#ffd34a", "#ffd34a"], "emblem", { armor: 1, stamina: 2, speed: 1, fire: 1 }, "A big gold P on the back. Brave heroes only. (That's you.)", { glow: true, classAffinity: ["warrior", "cleric"], abilities: ["courage"], bespoke: true, line: "Every hero needs a cape. Even the little ones. ESPECIALLY the little ones." }],
    goldenFleece: ["Golden Fleece Mittens", "legendary", "treasure", { emberthread: 1, steelYarn: 1 }, "mittens", ["#ffd34a", "#fff6c0", "#ffffff"], "sparkle", { luck: 3, warmth: 2 }, "Spun gold, soft as a lamb. Legends say whoever wears them never has bad luck again.", { glow: true, classAffinity: ["bard", "rogue"], bespoke: true }],
    infiniteScarf: ["The Infinite Scarf", "mythic", "treasure", { yarn: 4 }, "longscarf", ["#e65f5f", "#e6b040", "#6f8fd8"], "rainbow", { warmth: 3, stamina: 1, luck: 1 }, "It just… keeps… going. Nobody has ever found the other end.", { glow: true, bespoke: true, line: "I started knitting and… I just couldn't stop, sweetie. I don't think it ends." }],
    rainbowSweater: ["Sweater of Everything", "mythic", "treasure", { yarn: 1, bubblegum: 1, emberthread: 1, steelYarn: 1 }, "sweater", ["#e65f5f", "#6cc07a", "#6f8fd8"], "rainbow", { armor: 1, warmth: 2, speed: 1, luck: 2, magic: 1 }, "A little of every yarn Mom had. It shimmers every colour at once.", { glow: true, classAffinity: ["bard", "cleric", "mage", "warrior"], bespoke: true, line: "I used a little of every yarn in the basket… Oh, Pip. Look at it shine." }],
  };
  // held up by Mom as the nearest plain garment (the renderers recolour those by the look)
  const HELD = { hat: "hat", pomhat: "hat", earmuffs: "hat", headband: "hat", cosy: "hat", toy: "hat", fish: "hat", pouch: "hat", beardwarmer: "hat", scarf: "scarf", longscarf: "scarf", coil: "scarf", sweater: "sweater", cape: "sweater", petsweater: "sweater", cloth: "sweater", dummycosy: "sweater", pants: "pants", mittens: "mittens", onemitten: "mittens", booties: "mittens", socks: "boots" };
  const ITEMS = {};
  for (const [id, [name, rarity, kind, needs, shape, pal, pat, st, text, x = {}]] of Object.entries(T)) {
    const slot = x.slot ?? SLOT_OF[shape] ?? null;
    ITEMS[id] = { id, name, rarity, kind, needs, shape, slot, wear: Boolean(SLOT_OF[shape]) && slot !== "trinket", pal, pat, stats: S(st), value: TIERS[rarity].value, classAffinity: x.classAffinity ?? null, abilities: x.abilities ?? null, gift: x.gift ?? null, fx: x.fx ?? null, text, line: x.line ?? null, glow: Boolean(x.glow), bespoke: Boolean(x.bespoke), basket: true };
    // gum: made with bubblegum yarn and worn → Pip chews gum and blows bubbles while he has it on (gum.js); x.gum overrides
    ITEMS[id].gum = x.gum ?? Boolean(needs.bubblegum && ITEMS[id].wear);
  }
  const LIST = Object.keys(ITEMS);
  const ORDER = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];
  LIST.sort((a, b) => ORDER.indexOf(ITEMS[a].rarity) - ORDER.indexOf(ITEMS[b].rarity));

  // ---- colours: the same 4-tone ramps as Mom's other knitting (shared/knit-colors.js)
  const KN = () => V.Knit;
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, k) => toHex(hx(a).map((v, i) => v + (hx(b)[i] - v) * k));
  const ramp = (h) => [mix(h, "#ffffff", 0.35), h, mix(h, "#2a1c3a", 0.3), mix(h, "#1d1630", 0.58)];
  const looks = {};
  function look(id) {
    const it = ITEMS[id]; if (!it) return null; if (looks[id]) return looks[id];
    const [m, t, a] = it.pal, base = HELD[it.shape] ?? "hat";
    return (looks[id] = { base, shape: it.shape, kind: id, color: id, style: it.shape === "pomhat" ? "pompom" : "cream", basket: true, pat: it.pat,
      main: m, trim: t, pom: a, acc: a, mainR: ramp(m), trimR: ramp(t), pomR: ramp(a), accR: ramp(a), mainDkR: ramp(mix(m, "#2a1c3a", 0.16)),
      mainMat: "bk_" + id, mainDkMat: "bk_" + id + "D", trimMat: "bk_" + id + "T", pomMat: "bk_" + id + "A" });
  }
  // the wardrobe's rig entry: which gear it draws and which materials it recolours (art3d/basket-rig.js has the new gear)
  function rig(id) {
    const it = ITEMS[id], L = look(id); if (!it || !it.wear) return null;
    const M = L.mainMat, D = L.mainDkMat, Tm = L.trimMat, A = L.pomMat;
    switch (it.shape) {
      case "hat": return { hat: "beanie", hair: "tucked", swap: { hatMain: M, hatTrim: Tm, hatPom: A } };
      case "pomhat": return { hat: it.pat === "stars" ? "bkStarCap" : "beaniePom", hair: "tucked", swap: { hatMain: M, hatTrim: Tm, hatPom: A, bkAcc: A } };
      case "earmuffs": return { hat: "bkEarmuffs", swap: { bkMain: M, bkTrim: Tm } };
      case "headband": return { hat: "bkHeadband", swap: { bkMain: M, bkTrim: Tm } };
      case "scarf": return { neck: "knitScarf", swap: { scarfMain: M, scarfTrim: Tm } };
      case "longscarf": return { neck: "bkLongScarf", swap: { bkLongA: M, bkLongB: Tm, bkLongC: A } };
      case "sweater": return { swap: { burlap: M, burlapDk: it.pat === "rainbow" ? A : D, roll: Tm } };
      case "pants": return { swap: { trousers: M, cuff: Tm, patch: Tm } };
      case "mittens": return { hands: "mittens", swap: { mittMain: M, mittTrim: Tm } };
      case "socks": return { swap: { shoes: M } };
      case "cape": return { back: it.pat === "stars" ? "bkCapeStars" : it.pat === "emblem" ? "bkCapeEmblem" : "bkCape", swap: { bkCapeMain: M, bkCapeTrim: Tm, bkCapeAcc: A } };
    }
    return null;
  }
  // the rig's materials (3D): one set per item, plus the base materials the new gear draws with (swapped per item)
  const R = root.Pip?.Rig;
  if (R?.PAL) {
    for (const id of LIST) { const L = look(id); R.PAL[L.mainMat] = L.mainR; R.PAL[L.mainDkMat] = L.mainDkR; R.PAL[L.trimMat] = L.trimR; R.PAL[L.pomMat] = L.accR; }
    Object.assign(R.PAL, { bkMain: ramp("#6f8fd8"), bkTrim: ramp("#f4f0ea"), bkAcc: ramp("#fff6c0"), bkCapeMain: ramp("#d8343e"), bkCapeTrim: ramp("#ffd34a"), bkCapeAcc: ramp("#ffd34a"),
      bkLongA: ramp("#e65f5f"), bkLongB: ramp("#e6b040"), bkLongC: ramp("#6f8fd8"),
      // Mom's cardigan and vest (shared/knit-colors.js; their gear is in art3d/basket-rig.js), swapped per colour variant
      cardTrim: ramp("#f4f0ea"), cardBtn: ramp("#e6b040"), vestMain: ramp("#6f8fd8"), vestDk: ramp("#5c74b2"), vestTrim: ramp("#f4f0ea") });
    R.rebuildPalette?.();
  }
  // everything that draws a knitted piece by Knit.look draws these too
  if (KN() && !KN().look.__bk) { const _look = KN().look; KN().look = Object.assign((k) => look(k) ?? _look(k), { __bk: true }); }

  // ---- what she makes: everything the basket has the yarn for, weighted by rarity. Special yarn in the basket makes
  // its own things far likelier (leave Moonsteel and you'll mostly get metal); luck makes rare-and-up likelier (+10% a
  // point); something not found yet gets a second chance over a repeat.
  // (the owner, Oct 2026: what turns up this early in the story should be good, not crazy: Mom's surprises top out at
  //  this rarity for now; raise it when the story gets further along)
  const MAX_RARITY = "epic";
  function candidates(basket) { return LIST.filter((id) => ORDER.indexOf(ITEMS[id].rarity) <= ORDER.indexOf(MAX_RARITY) && Object.entries(ITEMS[id].needs).every(([k, n]) => (basket[k] ?? 0) >= n)); }
  function weight(id, basket, luck) {
    const it = ITEMS[id], t = TIERS[it.rarity], special = Object.keys(it.needs).filter((k) => k !== "yarn").length;
    const rareUp = ORDER.indexOf(it.rarity) >= 2;
    return t.w * (rareUp ? 1 + 0.1 * Math.max(0, luck) : 1) * (special ? 3 * special : 1) * Math.min(2, 1 + ((basket[Object.keys(it.needs)[0]] ?? 0) - 1) * 0.1);
  }
  function roll(basket, { luck = 0, found = null, rnd = Math.random } = {}) {
    const list = candidates(basket); if (!list.length) return null;
    const ws = list.map((id) => weight(id, basket, luck)), tot = ws.reduce((a, b) => a + b, 0);
    const one = () => { let r = rnd() * tot; for (let i = 0; i < list.length; i++) if ((r -= ws[i]) <= 0) return list[i]; return list[list.length - 1]; };
    let id = one(); if (found?.[id] && rnd() < 0.45) id = one();
    return id;
  }
  const tierOf = (id) => TIERS[ITEMS[id]?.rarity] ?? TIERS.common;
  const time = (id) => tierOf(id).time;
  const heldBase = (id) => look(id)?.base ?? "hat";
  // what Mom says as she hands it over
  function lineFor(id, rnd = Math.random) {
    const it = ITEMS[id]; if (!it) return "";
    if (it.line) return it.line;
    const sp = Object.keys(it.needs).find((k) => k !== "yarn"), pick = (a) => a[Math.floor(rnd() * a.length)];
    if (sp) return pick([`I had a little of that ${YARNS[sp].short} left over, so…`, `That ${YARNS[sp].short} you left me just wanted to be this!`, `A bit of ${YARNS[sp].short}, a bit of love… surprise!`]);
    if (it.kind === "goofy") return pick(["Now don't laugh… okay, you can laugh a little.", "I don't know what came over me, sweetie!", "I got a little carried away…"]);
    if (it.kind === "useful") return pick(["This one'll come in handy, you'll see.", "I made you something useful, sweetie!"]);
    return pick(["Just a little something with the leftover wool.", "My hands wanted something to do!", "Here, sweetie, a little surprise!"]);
  }
  V.BasketKnits = { TIERS, YARNS, ITEMS, LIST, ORDER, look, rig, roll, candidates, tierOf, time, heldBase, lineFor, ramp, mix };
})(typeof window !== "undefined" ? window : globalThis);
