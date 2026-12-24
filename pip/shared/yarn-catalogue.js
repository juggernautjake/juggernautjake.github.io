// The Yarn Catalogue: every kind of yarn Mom can (one day) knit with, what it does, where it comes from, what it makes,
// and how two yarns meld into a new one at the Yarn Loom. Mostly planning data: today only the yarn ball painter
// (shared/yarn-ball.js) reads it, for every yarn's look (look.ball, below). The design, the reasons and the build-later checklist: tools/yarn-catalogue.md (keep
// the two in step). The two yarns already in the game from this table: bubblegum (the gold spot's box) and emberthread
// (the relic chest), defined as items in treasure.js; steelYarn (Moonsteel) and yarn (wool) are older (steel.js,
// tailoring.js) and keep their ids.
//   Village.YarnCatalogue = { RARITY, STATS, FAMILIES, SLOTS, YARNS, MELDS, CLASH, FAIL, CHANCE, MELD_COST, GARMENTS,
//     SETS, SPECIAL, meldOf(a, b) → { out, chance, recipe } }
//   stats are per "unit" of yarn: a garment multiplies them by its size (GARMENTS[g].mult) and its slot's favourite stat
//   gets ×1.5 (SLOTS); an accent yarn (trim) adds half of its own. Negative numbers are real (heavy iron is slow).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---- rarity: w = how often a random yarn drop / peddler roll picks that tier (relative), value = gold range
  const RARITY = {
    common: { name: "Common", stars: 1, w: 100, color: "#b8b2a6", value: [1, 5] },
    uncommon: { name: "Uncommon", stars: 2, w: 40, color: "#6cc07a", value: [8, 18] },
    rare: { name: "Rare", stars: 3, w: 15, color: "#5aa0e8", value: [25, 60] },
    epic: { name: "Epic", stars: 4, w: 5, color: "#a57ae0", value: [80, 160] },
    legendary: { name: "Legendary", stars: 5, w: 1, color: "#f0a030", value: [300, 600] },
    mythic: { name: "Mythic", stars: 6, w: 0, color: "#ff6ad5", value: null, shimmer: true },   // meld-only, priceless; drawn with a rainbow shimmer
    junk: { name: "Junk", stars: 0, w: 0, color: "#8a7a5a", value: [0, 0] },                   // meld failures
  };
  // ---- the stats (small on purpose): six core numbers and five resists. fx = a special effect keyword (FX below)
  const STATS = {
    arm: { name: "Armor", icon: "shield", what: "less bonk from danger (game.wardrobe.armor() adds these)" },
    wrm: { name: "Warmth", icon: "flame", what: "cold, snow and night chills don't slow him" },
    spd: { name: "Speed", icon: "boot", what: "+4% walk/run speed each" },
    sta: { name: "Stamina", icon: "heart", what: "+5 stamina max each (more sword swings, longer runs)" },
    lck: { name: "Luck", icon: "clover", what: "better finds: treasure, rare drops, meld success (+1% each, cap +10)" },
    mag: { name: "Magic", icon: "star", what: "resists spells and curses; some magic items need it" },
    fire: { name: "Fire resist", icon: "ember", resist: true },
    frost: { name: "Frost resist", icon: "snow", resist: true },
    wet: { name: "Water resist", icon: "drop", resist: true, what: "stays dry: rain, puddles, swimming" },
    storm: { name: "Storm resist", icon: "bolt", resist: true },
    shadow: { name: "Shadow resist", icon: "moon", resist: true, what: "the Hollow King's power; the most important resist of the story" },
  };
  const FAMILIES = {
    natural: "Natural fibres", metal: "Metal", gem: "Gemstone", elemental: "Elemental", sea: "Sea", plant: "Plant",
    creature: "Creature", food: "Food & goofy", enchanted: "Enchanted", cosmic: "Cosmic", junk: "Junk (meld failures)",
  };
  // which stat each slot favours (×1.5 there)
  const SLOTS = { head: "mag", neck: "wrm", body: ["arm", "wrm"], legs: "sta", hands: "lck", feet: "spd", back: "resists" };

  // ---- the yarns (80). src: shop = the Wandering Peddler sells it (price = value), treasure / dig / drop / event / gift /
  // garden = where it turns up, meld = how it's made at the loom (true = only that way). look: colours for the artist.
  const Y = (name, fam, rar, tags, look, stats, src, value, flavor, fx) => ({ name, fam, rar, tags, look, stats, src, value, flavor, fx: fx ?? null });
  const YARNS = {
    // ---------------------------------------------------------------- natural fibres
    yarn: Y("Wool yarn", "natural", "common", ["cozy", "life"], { main: "#e9dcc0", shade: "#c2aa82", accent: "#fffaf0", finish: "soft, fuzzy, oat-cream" },
      { wrm: 2 }, { shop: true, garden: "Mom's sheep (Clover) after shearing", gift: "blueprint pages sometimes", meld: "junkYarn + junkYarn (recycling); soggyYarn + sunbeamYarn" }, 2, "Soft, creamy, and smells a little bit like Mom's kitchen."),
    cotton: Y("Cotton yarn", "natural", "common", ["cozy", "life"], { main: "#f4f0e2", shade: "#cfc6ae", accent: "#ffffff", finish: "smooth, matte" },
      { wrm: 1, sta: 1 }, { shop: true, garden: "the cotton row in the garden" }, 3, "Breathable! Like wearing a cloud that does chores."),
    linen: Y("Linen yarn", "natural", "common", ["cozy", "earth"], { main: "#d8c8a0", shade: "#a8956a", accent: "#efe4c4", finish: "crisp, slightly slubby" },
      { sta: 1, wet: 1 }, { shop: true }, 3, "Gets softer every wash. Unlike GrandPip."),
    alpaca: Y("Alpaca yarn", "natural", "uncommon", ["cozy"], { main: "#c89a6a", shade: "#946a42", accent: "#ecd2b0", finish: "plush, light halo" },
      { wrm: 3, frost: 1 }, { shop: true }, 10, "From a very dignified alpaca named Gerald. Please don't mention his neck."),
    silk: Y("Silk yarn", "natural", "rare", ["cozy", "light"], { main: "#fff4e0", shade: "#e0c8a0", accent: "#ffffff", finish: "glossy sheen that slides along the strand" },
      { wrm: 1, spd: 1, mag: 1 }, { shop: true, gift: "the silkworms in the mulberry bush, for fresh leaves" }, 35, "Spun by silkworms who take great pride in their work."),
    cashmere: Y("Cashmere yarn", "natural", "rare", ["cozy"], { main: "#e6d2b8", shade: "#b89c7a", accent: "#f8eee0", finish: "cloud-soft, faint halo" },
      { wrm: 4, sta: 1 }, { shop: true }, 40, "So soft you'll forget your own name. Mom keeps hers in a tin."),

    // ---------------------------------------------------------------- metal (knits into mail and helms; heavier ones slow him)
    tinYarn: Y("Tin yarn", "metal", "common", ["metal"], { main: "#a8acb4", shade: "#7a7e88", accent: "#d8dce4", finish: "dull, faintly dented" },
      { arm: 1 }, { shop: true, dig: "now and then when digging" }, 5, "Goes 'tink' when you wave it. That's about it."),
    copperYarn: Y("Copper yarn", "metal", "uncommon", ["metal", "storm"], { main: "#d8844a", shade: "#9a5428", accent: "#7ac8a8", finish: "warm metallic, a few green verdigris specks" },
      { arm: 1, storm: 2 }, { shop: true, dig: "rarely" }, 10, "Turns a bit green if you leave it out in the rain. Don't we all."),
    ironYarn: Y("Iron yarn", "metal", "uncommon", ["metal", "earth"], { main: "#6a6e78", shade: "#44464e", accent: "#b06a3a", finish: "dark, heavy, rust flecks" },
      { arm: 2, spd: -1 }, { shop: true }, 14, "Heavy, honest, and a little rusty around the edges."),
    bronzeYarn: Y("Bronze yarn", "metal", "uncommon", ["metal"], { main: "#c08a40", shade: "#8a5e24", accent: "#f0c878", finish: "warm brassy shine" },
      { arm: 2, sta: 1 }, { meld: true }, 16, "Copper and tin went on a date. It went great."),
    steelYarn: Y("Moonsteel yarn", "metal", "rare", ["metal", "light"], { main: "#a9b8d4", shade: "#6f7e9f", accent: "#86b6ec", finish: "silver-blue, moonlit glint now and then" },
      { arm: 2, shadow: 1 }, { treasure: "the steel spot (3 balls); a ball tucked in the Steel Mail's last page" }, 45, "It shimmers like moonlight! Never rusts."),
    silverYarn: Y("Silver yarn", "metal", "rare", ["metal", "light"], { main: "#dfe4ee", shade: "#a0a8b8", accent: "#ffffff", finish: "bright mirror shine" },
      { arm: 1, mag: 2, shadow: 2 }, { shop: true, treasure: "later maps" }, 45, "Ghosts and grumps can't stand it."),
    goldYarn: Y("Gold yarn", "metal", "rare", ["metal", "light"], { main: "#ffd34a", shade: "#c8902a", accent: "#fff3a0", finish: "rich gold, warm sparkle" },
      { arm: 1, lck: 3 }, { shop: true, treasure: "later maps" }, 50, "Real gold! Do NOT let Biscuit chew it."),
    sunsteel: Y("Sunsteel yarn", "metal", "epic", ["metal", "fire", "light"], { main: "#ffe08a", shade: "#d89a30", accent: "#ffffff", finish: "white-gold, a soft warm glow from inside" },
      { arm: 4, fire: 2, shadow: 2 }, { meld: true }, 150, "Forged at dawn, cooled in a sunset. Hums a happy tune."),
    adamant: Y("Adamant yarn", "metal", "legendary", ["metal", "gem", "earth"], { main: "#3a3a5e", shade: "#1e1e36", accent: "#a080ff", finish: "blue-black, violet glints that crawl along it" },
      { arm: 7, spd: -1, sta: 2 }, { meld: true }, 550, "Nothing can cut it. Mom needs special scissors. She's asked Santa."),

    // ---------------------------------------------------------------- gemstone (spun from geodes Pip digs up, or the peddler's special stock)
    quartzYarn: Y("Quartz yarn", "gem", "uncommon", ["gem", "light"], { main: "#f2eef6", shade: "#c8c0d8", accent: "#ffd8e8", finish: "clear, glassy, catches light" },
      { mag: 1, lck: 1 }, { shop: true, dig: "geodes (rare)" }, 12, "Clear as a mountain spring, if springs were crunchy."),
    amethystYarn: Y("Amethyst yarn", "gem", "rare", ["gem", "mind"], { main: "#9a7ad8", shade: "#6a4aa8", accent: "#d8c0ff", finish: "faceted purple twinkle" },
      { mag: 3, lck: 1 }, { shop: true, dig: "geodes" }, 40, "Keeps your thoughts tidy. Pip's are still a bit messy."),
    onyxYarn: Y("Onyx yarn", "gem", "rare", ["gem", "shadow"], { main: "#2a2430", shade: "#14101a", accent: "#7a6a8a", finish: "glossy black, one white highlight" },
      { arm: 1, shadow: 2, spd: 1 }, { shop: true, dig: "geodes" }, 45, "Black as midnight and twice as quiet."),
    rubyYarn: Y("Ruby yarn", "gem", "epic", ["gem", "fire"], { main: "#d8304a", shade: "#8a1830", accent: "#ff9aa8", finish: "deep red with bright facet glints" },
      { fire: 3, sta: 2, wrm: 1 }, { shop: "special order", treasure: "later maps" }, 120, "Warm as a hug from someone who just came in from the kitchen."),
    sapphireYarn: Y("Sapphire yarn", "gem", "epic", ["gem", "water"], { main: "#3a6ad8", shade: "#1e3e8a", accent: "#a8c8ff", finish: "deep blue, cool shimmer" },
      { wet: 2, frost: 2, mag: 2 }, { shop: "special order", treasure: "later maps" }, 120, "Cool and calm. Mom says it 'has good manners'."),
    emeraldYarn: Y("Emerald yarn", "gem", "epic", ["gem", "life"], { main: "#2ab070", shade: "#167848", accent: "#a8f0c8", finish: "green with a living glow" },
      { sta: 2, lck: 2, wrm: 1 }, { shop: "special order", treasure: "later maps" }, 120, "Smells faintly of spring. Plants lean toward it."),
    opalYarn: Y("Opal yarn", "gem", "epic", ["gem", "star"], { main: "#eef0f4", shade: "#c0c8d8", accent: "rainbow flecks (#ff9ad0 #9ad8ff #b0ffb0 #ffe08a)", finish: "milky, flecks of every colour drift through it" },
      { lck: 1 }, { shop: "special order", dig: "very rare geode" }, 140, "Changes its mind every morning. Relatable.", { id: "moody", text: "each morning one random stat gets +3 for the day" }),
    diamondYarn: Y("Diamond yarn", "gem", "legendary", ["gem", "light"], { main: "#ffffff", shade: "#c8d8f0", accent: "prismatic sparkle", finish: "blinding sparkle, rainbow glints when he turns" },
      { arm: 5, mag: 2, lck: 1 }, { shop: "once, for 500", treasure: "a far-off map" }, 500, "Pip saw his face in it and said, 'Wow. Handsome.'"),

    // ---------------------------------------------------------------- elemental
    airYarn: Y("Air yarn", "elemental", "uncommon", ["air"], { main: "#cfe8f8", shade: "#9ac0dc", accent: "#ffffff", finish: "see-through wisps; drawn half-transparent, it drifts upward a little" },
      { spd: 2 }, { shop: true, event: "windy days: catch the wisps by the clothesline" }, 10, "You have to knit it fast before it blows away."),
    waterYarn: Y("Water yarn", "elemental", "uncommon", ["water"], { main: "#7ac0e8", shade: "#3a86c0", accent: "#e0f4ff", finish: "clear blue, a ripple runs along it" },
      { wet: 2, sta: 1 }, { shop: true, event: "rainy days: fill a bucket under the gutter" }, 10, "Babbles quietly. Mom says it's just shy."),
    pebbleYarn: Y("Pebblespun yarn", "elemental", "uncommon", ["earth"], { main: "#9a9088", shade: "#6a6058", accent: "#d0c8c0", finish: "speckled, knobbly" },
      { arm: 1, sta: 1 }, { shop: true, dig: "spun from shiny pebbles (5 → 1)" }, 8, "Basically a rock you can wear. Comfier than it sounds."),
    mudYarn: Y("Mud yarn", "elemental", "common", ["earth", "water"], { main: "#7a5232", shade: "#4a2e1a", accent: "#a07850", finish: "drippy, a drop falls off now and then" },
      { wet: 1 }, { shop: "1 gold, the peddler laughs", dig: "the puddle by the pump", meld: "waterYarn + pebbleYarn" }, 1, "Squelch. Squelch. Squelch.", { id: "squelch", text: "squelchy footsteps; pigs and Biscuit approve" }),
    mistYarn: Y("Mist yarn", "elemental", "uncommon", ["air", "water"], { main: "#d8dce4", shade: "#a8b0bc", accent: "#ffffff", finish: "pale grey, half-transparent, edges fuzz away" },
      { spd: 1, wet: 1 }, { meld: true }, 14, "Sometimes it's there. Sometimes it's mostly there.", { id: "hazy", text: "animals notice him later (sneaking up to pet them is easier)" }),
    emberthread: Y("Emberthread", "elemental", "rare", ["fire", "light"], { main: "#ff8a3a", shade: "#c84a1a", accent: "#ffe6a8", finish: "ember-orange with a glowing gold core; tiny sparks drift up" },
      { fire: 2, wrm: 3 }, { treasure: "the relic chest (2 balls), beside the Emberheart Pendant" }, 55, "Warm to the touch… just like the pendant. Spun from the same fire?", { id: "ember", text: "glows softly at night; warms his hands (no cold)" }),
    frostYarn: Y("Frostspun yarn", "elemental", "rare", ["frost"], { main: "#d8f0ff", shade: "#8ab8e0", accent: "#ffffff", finish: "icy blue-white, crystal flecks, a breath of mist" },
      { frost: 3, sta: 1 }, { shop: true, event: "the first frost morning: on the fence rails" }, 40, "Never melts. Makes summer bearable and snowball fights unfair.", { id: "cool", text: "no heat slowdown in summer" }),
    sunbeamYarn: Y("Sunbeam yarn", "elemental", "rare", ["light", "fire"], { main: "#fff0a0", shade: "#e8c050", accent: "#ffffff", finish: "warm yellow, glows like a sunny window" },
      { wrm: 2, shadow: 1, sta: 1 }, { shop: true, event: "the longest day of summer: a sunbeam on the porch floor" }, 45, "Bottled sunshine, but stringier.", { id: "glow", text: "a soft light around him at night" }),
    stormYarn: Y("Stormspun yarn", "elemental", "epic", ["storm", "air"], { main: "#4a5468", shade: "#2a3040", accent: "#c8e8ff", finish: "dark slate, little white-blue sparks crackle along it" },
      { spd: 3, storm: 3 }, { event: "thunderstorms: caught on the weathervane", meld: "mistYarn + copperYarn" }, 130, "Your hair WILL stand up.", { id: "zap", text: "his sword swings leave tiny sparks" }),
    lavaYarn: Y("Lava yarn", "elemental", "epic", ["fire", "earth"], { main: "#2a1c18", shade: "#120a08", accent: "#ff7a2a", finish: "black crust with glowing orange cracks that pulse" },
      { fire: 4, arm: 2 }, { meld: true }, 140, "Don't knit it on the good chair."),

    // ---------------------------------------------------------------- sea
    kelpYarn: Y("Kelp yarn", "sea", "common", ["sea", "life"], { main: "#6a8a3a", shade: "#3e5a1e", accent: "#a8c060", finish: "slick, glossy ribbon" },
      { wet: 1, sta: 1 }, { shop: true, meld: "mossYarn + waterYarn" }, 4, "Slimy at first. Then… still slimy. But cozy!"),
    coralYarn: Y("Coral yarn", "sea", "uncommon", ["sea", "life"], { main: "#ff8a7a", shade: "#d8504a", accent: "#ffd0b8", finish: "nubbly, little branching bumps" },
      { wet: 2, lck: 1 }, { shop: true }, 15, "Tiny fish used to live in it. They've moved to a nicer reef."),
    pearlYarn: Y("Pearl yarn", "sea", "rare", ["sea", "light"], { main: "#f8f0f0", shade: "#d8c0d0", accent: "iridescent pink-green", finish: "lustrous, colours slide across it" },
      { wet: 2, mag: 1, lck: 1 }, { shop: true }, 50, "An oyster made this out of an annoying grain of sand. Inspiring."),
    tidewoven: Y("Tidewoven yarn", "sea", "epic", ["sea", "water"], { main: "#1e8a8a", shade: "#0e5058", accent: "#e0ffff", finish: "deep teal with silver wave crests that roll along it" },
      { wet: 4, sta: 2, storm: 1 }, { meld: true }, 140, "Rises and falls with the tide. Mom knits it on the beat."),

    // ---------------------------------------------------------------- plant
    mossYarn: Y("Moss yarn", "plant", "common", ["life", "earth"], { main: "#7aa84a", shade: "#4a7a2a", accent: "#b8d880", finish: "soft, velvety" },
      { wrm: 1, sta: 1 }, { shop: true, garden: "the shady side of the house" }, 3, "Grows a little if you water it. Please don't water your hat."),
    dandelionYarn: Y("Dandelion yarn", "plant", "uncommon", ["air", "life"], { main: "#ffffff", shade: "#d8dce0", accent: "#ffd84a", finish: "puffy white seed-fluff, a yellow fleck or two" },
      { spd: 1, lck: 1 }, { garden: "dandelion clocks in the yard (blow 20)", shop: true }, 9, "Make a wish before you knit it. Mom always does.", { id: "floaty", text: "jumps drift down a little slower" }),
    glowcapYarn: Y("Glowcap yarn", "plant", "uncommon", ["life", "light"], { main: "#3ab8c8", shade: "#1e7088", accent: "#b0ffff", finish: "mushroom-teal, glows softly in the dark" },
      { mag: 1, sta: 1 }, { garden: "glowcaps under the big tree after rain", shop: true }, 12, "A nightlight you can wear! Fungi are fun-guys.", { id: "glow", text: "a soft light around him at night" }),
    thistledown: Y("Thistledown yarn", "plant", "rare", ["life", "air"], { main: "#d8d0e8", shade: "#9a88c0", accent: "#a050c0", finish: "silvery fluff with purple tufts" },
      { spd: 1, lck: 2, shadow: 1 }, { event: "the Thistlewood, on the road north (story)" }, 45, "From the Thistlewood. It tickles. It tickles back."),

    // ---------------------------------------------------------------- creature (always given freely: brushings, moults, gifts; no animal is ever hurt)
    biscuitFluff: Y("Biscuit-fluff yarn", "creature", "uncommon", ["creature", "cozy"], { main: "#d8a060", shade: "#a06a30", accent: "#f8e0b8", finish: "extra fluffy, uneven, a few stray hairs" },
      { wrm: 2, lck: 1 }, { gift: "brush Biscuit (once a day; 5 brushings → 1 ball)" }, 9, "Brushed from Biscuit with love. He'd like it back, please.", { id: "goodboy", text: "Biscuit stays closer and wags more" }),
    featherYarn: Y("Feather yarn", "creature", "uncommon", ["creature", "air"], { main: "bird colours (from the feathers used)", shade: "#8a7a6a", accent: "#ffffff", finish: "soft barbs stick out along the strand" },
      { spd: 1, wrm: 1 }, { gift: "spun from feathers Pip collects (6 → 1)" }, 10, "Birds of a feather knit together.", { id: "floaty", text: "jumps drift down a little slower" }),
    fireflyThread: Y("Firefly thread", "creature", "uncommon", ["creature", "light"], { main: "#2a2a3e", shade: "#14141e", accent: "#ffe84a", finish: "dark thread with gold dots that blink gently, out of step" },
      { lck: 1, mag: 1 }, { event: "summer nights: the fireflies leave their old glow on the grass" }, 14, "The fireflies donate their old glow. It's like recycling, but sparkly.", { id: "glow", text: "blinks softly at night" }),
    spiderSilk: Y("Spider-silk yarn", "creature", "rare", ["creature", "air"], { main: "#e8ecf4", shade: "#a8b0c4", accent: "#ffffff", finish: "fine silver strands, tiny dew beads" },
      { arm: 2, spd: 1 }, { gift: "Mrs. Lacewing, the porch spider, trades a ball for a sugar cube (once a week)" }, 40, "Stronger than steel, lighter than gossip."),
    unicornMane: Y("Unicorn-mane yarn", "creature", "epic", ["creature", "star", "life"], { main: "#fff0f8", shade: "#e0c8e8", accent: "pastel rainbow (#ffb0d8 #b0d8ff #c8ffc8 #fff0a0)", finish: "pearly, a pastel rainbow ripples through it" },
      { mag: 2, lck: 3, sta: 1 }, { event: "a unicorn visits the meadow at dawn once a season; brush its mane" }, 150, "Brushed from a unicorn who insists on being called 'Doug'."),
    dragonwhisker: Y("Dragonwhisker yarn", "creature", "legendary", ["creature", "fire"], { main: "#d84a2a", shade: "#8a2414", accent: "#ffd34a", finish: "red-gold, a scaly sheen, warm sparks" },
      { fire: 5, arm: 3, wrm: 2 }, { event: "a friendly old dragon in the Greyspine Pass (story)" }, 600, "A dragon sneezed and lost a whisker. He said, 'Keep it, kid.'"),
    phoenixDown: Y("Phoenix-down yarn", "creature", "legendary", ["creature", "fire", "light"], { main: "#ffb040", shade: "#e05a1a", accent: "#fff6c0", finish: "flame-coloured down, flickers like a candle" },
      { fire: 3, sta: 3, wrm: 2 }, { meld: true }, 600, "Smells like a campfire and second chances.", { id: "rebirth", text: "once a day, when he's worn out to zero, he pops back up with full stamina and a WHOOSH" }),

    // ---------------------------------------------------------------- food & goofy
    bubblegum: Y("Bubblegum yarn", "food", "uncommon", ["sweet", "goofy"], { main: "#ff8ac8", shade: "#d8509a", accent: "#ffe0f0", finish: "glossy, stretchy; blows a little bubble that pops now and then" },
      { spd: 1, lck: 1 }, { treasure: "the gold spot's box (3 balls)", shop: true }, 9, "Stretchy, sticky, smells like strawberries. Do not chew. (Pip chewed.)", { id: "boing", text: "jumps go a bit higher; a bubble pops when he lands" }),
    spaghetti: Y("Spaghetti yarn", "food", "common", ["sweet", "goofy"], { main: "#f0d890", shade: "#c8a858", accent: "#d8402a", finish: "wavy noodle strands with sauce spots" },
      { sta: 1 }, { shop: true, gift: "Mom's leftovers (Tuesday)" }, 2, "Al dente. Mom says you knit it 'until it's just right'.", { id: "biscuitMagnet", text: "Biscuit follows him EVERYWHERE" }),
    stringCheese: Y("String-cheese yarn", "food", "common", ["sweet", "goofy"], { main: "#f8f0d0", shade: "#d8c890", accent: "#ffffff", finish: "peely, stringy, slightly squeaky" },
      { sta: 2 }, { shop: true }, 3, "Pull a strand, knit a strand, eat a strand."),
    macCheese: Y("Mac-and-cheese yarn", "food", "uncommon", ["sweet", "goofy", "cozy"], { main: "#ffc840", shade: "#d89020", accent: "#fff0a0", finish: "little macaroni loops, gooey" },
      { wrm: 2, sta: 2 }, { meld: true }, 12, "That's not yarn, that's dinner. …It's also yarn.", { id: "biscuitMagnet", text: "Biscuit follows him EVERYWHERE (and so do the cats)" }),
    cottonCandy: Y("Cotton-candy yarn", "food", "uncommon", ["sweet", "air"], { main: "#ffb0d8", shade: "#9ad0f8", accent: "#ffffff", finish: "pink-and-blue cloud fluff" },
      { spd: 2 }, { shop: true, event: "the harvest fair", meld: "bubblegum + airYarn" }, 11, "Do not wear in the rain. Learn from Pip's mistake.", { id: "melty", text: "a piece of it shrinks a little every time it rains" }),
    marshmallow: Y("Marshmallow yarn", "food", "uncommon", ["sweet", "cozy"], { main: "#fffaf4", shade: "#e8d8c8", accent: "#c8904a", finish: "puffy, toasted golden edges" },
      { arm: 1, wrm: 1 }, { shop: true }, 10, "Squishy armor! Bonk-proof!", { id: "squish", text: "no tumble when he falls or gets knocked back" }),
    honeyYarn: Y("Honey yarn", "food", "uncommon", ["sweet", "life"], { main: "#f0a830", shade: "#b87010", accent: "#ffe080", finish: "amber, glossy, a slow drip at the end" },
      { sta: 2, lck: 1 }, { gift: "the bees by the garden, for planting flowers" }, 14, "Sticky, sweet and VERY popular with bees.", { id: "sticky", text: "picks up things from a bit further away" }),
    squeakyYarn: Y("Squeaky yarn", "food", "common", ["goofy"], { main: "#ffe040", shade: "#d8a810", accent: "#ff6a3a", finish: "rubbery, shiny yellow" },
      { spd: 1 }, { shop: true }, 3, "Squeak. Squeak. Squeak. GrandPip has asked you to stop.", { id: "squeak", text: "every step squeaks; sneaking impossible" }),
    glitterYarn: Y("Glitter yarn", "food", "uncommon", ["goofy", "light"], { main: "#e8d0ff", shade: "#a890d8", accent: "glitter (#ff8ac8 #8ad8ff #ffe84a #b0ffb0)", finish: "sparkles of every colour, sheds them" },
      { lck: 1, mag: 1 }, { shop: true }, 9, "You'll find glitter in the butter dish until next spring.", { id: "sparkleTrail", text: "leaves a short glitter trail" }),
    invisibleYarn: Y("Invisible yarn", "food", "rare", ["goofy", "mind"], { main: "transparent", shade: "transparent", accent: "#ffffff", finish: "draw only a dotted outline and an occasional glint" },
      { mag: 1, lck: 1 }, { shop: "the peddler 'sells' it: shows an empty hand, 30 gold", meld: "mistYarn + quartzYarn" }, 30, "Mom swears she knitted you a sweater. You'll just have to trust her.", { id: "unseen", text: "the piece can't be seen (not even by Pip)" }),

    // ---------------------------------------------------------------- enchanted (yarns that carry one strong stat; mostly melded)
    swiftspun: Y("Swiftspun yarn", "enchanted", "rare", ["air", "light"], { main: "#4cc8b8", shade: "#2a8a80", accent: "#e8fffa", finish: "teal with silver speed-lines that streak along it" },
      { spd: 3 }, { meld: true }, 50, "Socks knitted from this have arrived places before you."),
    hearthspun: Y("Hearthspun yarn", "enchanted", "rare", ["cozy", "fire"], { main: "#d8603a", shade: "#9a3a1e", accent: "#ffc880", finish: "warm red-orange, a hearth-glow pulse" },
      { wrm: 4, frost: 1 }, { meld: true }, 50, "Smells like a crackling fire and fresh bread."),
    cloverYarn: Y("Four-leaf yarn", "enchanted", "rare", ["life", "luck"], { main: "#4ab84a", shade: "#2a7a2a", accent: "#ffd34a", finish: "clover green with gold flecks" },
      { lck: 4 }, { garden: "1 in 10,000 clovers (Pip counts)", shop: true }, 60, "Found after looking at ten thousand clovers. He counted."),
    wardthread: Y("Wardthread", "enchanted", "rare", ["mind", "light"], { main: "#7a5ad8", shade: "#4a2e9a", accent: "#e0d0ff", finish: "violet; tiny runes glow along it when shadows are near" },
      { mag: 4 }, { meld: true }, 55, "The stitches make tiny runes. Mom doesn't know how. They just do that."),
    vigorspun: Y("Vigorspun yarn", "enchanted", "rare", ["life", "fire"], { main: "#ff6a4a", shade: "#c83a2a", accent: "#ffd0a0", finish: "bright orange-red, a heartbeat pulse" },
      { sta: 4 }, { meld: true }, 50, "Feels like a second breakfast."),
    whisperwool: Y("Whisperwool", "enchanted", "rare", ["shadow", "air", "cozy"], { main: "#7a849a", shade: "#4a5268", accent: "#c8d0e0", finish: "dusky grey-blue, so soft the edges blur" },
      { spd: 1, shadow: 1, lck: 1 }, { meld: true }, 50, "Shhh. It's knitting.", { id: "quiet", text: "quiet steps: animals don't startle, birds stay put" }),
    dreamspun: Y("Dreamspun yarn", "enchanted", "epic", ["mind", "star", "cozy"], { main: "#2a2e6a", shade: "#161840", accent: "#fff0a0", finish: "midnight blue with little stars that drift and twinkle" },
      { mag: 2, sta: 2 }, { meld: true }, 130, "Knit a nightcap from it. You'll dream of flying pancakes.", { id: "dreamy", text: "a night's sleep restores double; a happy dream bubble" }),
    psychicYarn: Y("Psychic yarn", "enchanted", "epic", ["mind"], { main: "#e070d8", shade: "#9a3aa8", accent: "#fff0ff", finish: "pink-violet, shifting swirls, little eye-shaped sparkles" },
      { mag: 3, lck: 2 }, { meld: "amethystYarn + glowcapYarn", treasure: "a rare later map" }, 140, "It knew you were going to pick it up.", { id: "sense", text: "treasure spots and lost pages twinkle from far away; he sometimes sees NPC thought bubbles" }),

    // ---------------------------------------------------------------- cosmic
    stardust: Y("Stardust yarn", "cosmic", "rare", ["star", "light"], { main: "#2a3a7a", shade: "#141e48", accent: "#ffffff", finish: "deep blue with twinkles that come and go" },
      { lck: 2, mag: 1 }, { event: "falling-star nights: run to where it lands", shop: true }, 55, "Fell out of the sky on a clear night. Still a bit warm."),
    moonbeam: Y("Moonbeam yarn", "cosmic", "epic", ["star", "light"], { main: "#e8f0ff", shade: "#a8b8e0", accent: "#ffffff", finish: "silver-white, a soft halo, brighter at night" },
      { mag: 2, shadow: 3 }, { meld: true }, 150, "The moon left a strand behind. It wants it back by Tuesday.", { id: "glow", text: "glows at night" }),
    nebula: Y("Nebula yarn", "cosmic", "epic", ["star", "mind"], { main: "#8a4ac8", shade: "#3a1e6a", accent: "swirls (#ff8ad8 #8ad8ff)", finish: "purple-pink-blue clouds swirl slowly along it" },
      { mag: 3, lck: 2 }, { meld: true }, 150, "Somewhere in there, a tiny star is being born. Be gentle."),
    hollowYarn: Y("Hollow yarn", "cosmic", "epic", ["shadow"], { main: "#16121e", shade: "#08060c", accent: "#7a3ab8", finish: "black that drinks the light, purple at the edges, faintly cold" },
      { shadow: 4, wrm: -2, spd: 1 }, { meld: true, drop: "later: the Hollow King's shades leave it behind" }, 100, "Cold, and much too quiet. Mom wants it out of the house.", { id: "cursed", text: "cursed: flowers droop as he passes; meld it with Dawnthread to make it kind" }),
    cometTail: Y("Comet-tail yarn", "cosmic", "legendary", ["star", "fire", "air"], { main: "#c8e8ff", shade: "#4a8ae0", accent: "#ffffff", finish: "blazing blue-white streak, a sparkling tail trails behind it" },
      { spd: 5, lck: 2 }, { event: "the once-a-year comet night: where its tail brushes the hill" }, 500, "Goes zoom. Even when it's sitting in a basket."),
    aurora: Y("Aurora yarn", "cosmic", "legendary", ["star", "frost", "light"], { main: "#4ae0a8", shade: "#7a4ad8", accent: "#c8fff0", finish: "green-to-violet ribbons that ripple like northern lights" },
      { frost: 4, mag: 3, lck: 2 }, { meld: true }, 550, "The sky's best party, wrapped in a ball."),
    dawnthread: Y("Dawnthread", "cosmic", "legendary", ["light", "fire", "star"], { main: "#fff4d0", shade: "#ffb860", accent: "#ff8a3a", finish: "gold-white with an ember-orange core; glows like sunrise" },
      { shadow: 6, mag: 3, wrm: 2 }, { meld: true }, 600, "Spun from the first light of morning. Shadows simply give up.", { id: "dawn", text: "Dawnbringer glows brighter when he wears it; shadows shrink back" }),
    heartspun: Y("Heartspun yarn", "cosmic", "mythic", ["light", "cozy", "star", "life"], { main: "rainbow (shifting)", shade: "#ff6ad5", accent: "#ffffff", finish: "every colour, slowly shifting, warm golden sparkles; a heart-shaped glint" },
      { arm: 3, wrm: 3, spd: 2, sta: 3, lck: 3, mag: 3, fire: 2, frost: 2, wet: 2, storm: 2, shadow: 4 }, { meld: true }, null, "Every colour, every kindness. Mom cried a little when she held it.", { id: "family", text: "everyone in the family glows happy when he's near" }),
    worldweave: Y("Worldweave", "cosmic", "mythic", ["star", "light", "earth", "sea", "air", "fire"], { main: "deep blue with green-gold land and sea patterns", shade: "#0e1e48", accent: "#ffd34a", finish: "a tiny map of the whole world drifts across it" },
      { arm: 5, wrm: 3, spd: 3, sta: 3, lck: 4, mag: 5, fire: 3, frost: 3, wet: 3, storm: 3, shadow: 8 }, { meld: true }, null, "It feels like holding the whole world. Careful, it's the only one we've got."),

    // ---------------------------------------------------------------- junk: what a meld that doesn't work makes (useful anyway; see FAIL)
    junkYarn: Y("Junk yarn", "junk", "junk", ["junk"], { main: "#9a8a6a", shade: "#6a5a40", accent: "#c8b890", finish: "lumpy, mismatched bits poking out" },
      {}, { meld: "a mismatched pair" }, 0, "It's yarn. Technically."),
    grossYarn: Y("Gross yarn", "junk", "junk", ["junk", "goofy"], { main: "#9aa83a", shade: "#5a6a1e", accent: "#c8a8d8", finish: "greenish-purple, damp, a little stink cloud floats off it" },
      {}, { meld: "a clashing pair (sweet + metal, sweet + sea…)" }, 0, "Smells like a wet dog's sneeze. Biscuit is OBSESSED.", { id: "stinky", text: "crows keep away; Biscuit rolls on it with joy" }),
    tangledMess: Y("Tangled mess", "junk", "junk", ["junk"], { main: "mix of both input colours", shade: "#5a4a3a", accent: "#ffffff", finish: "a hopeless knot with ends sticking out" },
      {}, { meld: "a failed roll on a real recipe, or two yarns too alike" }, 0, "Somewhere in there are two perfectly good yarns. Good luck."),
    burntYarn: Y("Burnt yarn", "junk", "junk", ["junk", "fire"], { main: "#2e2a28", shade: "#141210", accent: "#ff8a3a", finish: "charcoal-black, one last ember winks out" },
      {}, { meld: "fire with something soft or sweet" }, 0, "Crispy. Mom opens a window."),
    soggyYarn: Y("Soggy yarn", "junk", "junk", ["junk", "water"], { main: "#8a9aa8", shade: "#5a6a78", accent: "#c8e0f0", finish: "droopy, dripping" },
      {}, { meld: "water with something that hates water (sweet, fire, cozy)" }, 0, "Drip. Drip. Hang it on the line and give it a day."),
    ultraGross: Y("Ultra-gross yarn", "junk", "junk", ["junk", "goofy"], { main: "#6a7a1e", shade: "#3a4410", accent: "#d870c8", finish: "bubbling green-purple, flies doing loop-de-loops above it" },
      {}, { meld: true }, 0, "A masterpiece of gross. GrandPip fainted. (He's fine.)", { id: "stinky", text: "nobody comes near; crows flee the whole yard; a trophy" }),
  };

  // ---- melding at the Yarn Loom: two balls in, one ball out. These are ALL the recipes that work (order doesn't matter).
  // note: a line for the meld book / Mom.
  const M = (a, b, out, note) => ({ a, b, out, note });
  const MELDS = [
    // first melds (cheap, early)
    M("tinYarn", "copperYarn", "bronzeYarn", "GrandPip's tip: 'In my day we twisted copper and tin.'"),
    M("airYarn", "waterYarn", "mistYarn", "air + water = a cloud you can hold"),
    M("waterYarn", "pebbleYarn", "mudYarn", "it works! …sadly"),
    M("mossYarn", "waterYarn", "kelpYarn", "pond weed, basically"),
    M("bubblegum", "airYarn", "cottonCandy", "sugar + air, spun like at the fair"),
    M("spaghetti", "stringCheese", "macCheese", "Mom: 'That's dinner, not yarn.' It's both."),
    // enchanted (a fibre + something that gives it a gift)
    M("silk", "airYarn", "swiftspun"),
    M("alpaca", "sunbeamYarn", "hearthspun"),
    M("quartzYarn", "silk", "wardthread"),
    M("honeyYarn", "alpaca", "vigorspun"),
    M("mistYarn", "cotton", "whisperwool"),
    M("mistYarn", "quartzYarn", "invisibleYarn", "clear + misty = gone"),
    M("stardust", "cashmere", "dreamspun"),
    M("amethystYarn", "glowcapYarn", "psychicYarn"),
    // elemental and sea
    M("mistYarn", "copperYarn", "stormYarn", "copper calls the lightning down"),
    M("emberthread", "pebbleYarn", "lavaYarn"),
    M("pearlYarn", "waterYarn", "tidewoven"),
    // metal and cosmic (the long roads)
    M("steelYarn", "emberthread", "sunsteel", "Moonsteel warmed by the pendant's fire"),
    M("steelYarn", "stardust", "moonbeam"),
    M("stardust", "amethystYarn", "nebula"),
    M("onyxYarn", "whisperwool", "hollowYarn", "Mom doesn't like this one"),
    M("diamondYarn", "ironYarn", "adamant"),
    M("frostYarn", "nebula", "aurora"),
    M("unicornMane", "emberthread", "phoenixDown"),
    M("sunsteel", "moonbeam", "dawnthread", "sun and moon meet: dawn"),
    M("dawnthread", "unicornMane", "heartspun"),
    M("dawnthread", "hollowYarn", "heartspun", "even the Hollow King's yarn can be made kind"),
    M("heartspun", "cometTail", "worldweave", "the comet comes once a year: patience"),
    // junk that works
    M("junkYarn", "junkYarn", "yarn", "recycling: two junk balls unravel into one plain wool"),
    M("soggyYarn", "sunbeamYarn", "yarn", "dried out in a sunbeam: good as new"),
    M("burntYarn", "waterYarn", "mudYarn", "charcoal sludge"),
    M("grossYarn", "grossYarn", "ultraGross", "why would you do this"),
  ];
  // ---- when there's no recipe: what comes out instead (checked in this order)
  const CLASH = [
    { a: "fire", b: ["water", "frost"], out: "soggyYarn", say: "Fizzle… it melted." },
    { a: "fire", b: ["cozy", "life", "sweet", "air"], out: "burntYarn", say: "Oh dear. Open a window!" },
    { a: "water", b: ["sweet", "cozy"], out: "soggyYarn", say: "It's all soggy!" },
    { a: "sweet", b: ["metal", "earth", "sea", "creature", "gem"], out: "grossYarn", say: "Ew! EW! Biscuit, no!" },
    { a: "light", b: ["shadow"], out: "tangledMess", say: "They fought the whole time!" },
  ];
  const FAIL = {
    sameTag: "tangledMess",   // two yarns that share a tag but have no recipe: too alike to become one thing
    nothing: "junkYarn",      // nothing in common, nothing clashing: just a lumpy mess
    junkIn: "junkYarn",       // junk with anything (except the junk recipes above)
    tangledIn: "tangledMess", // a tangled mess can't be melded: untangle it first
    sameYarn: null,           // two of the same (no recipe): nothing happens, both come back ("That's just more of the same, sweetie.")
    roll: "tangledMess",      // a real recipe that fails its chance roll (and 50%: one input comes back)
    uses: {
      junkYarn: "stuffing to mend a practice dummy; 2 junk → 1 wool at the loom; Biscuit's chew toy",
      grossYarn: "a scarecrow scarf (crows leave the garden alone); Biscuit rolls on it (happiest dog); dare GrandPip to sniff it; 2 → Ultra-gross",
      tangledMess: "untangle on the porch (a little wiggle game, ~10 s) → one of the two yarns back; the cats LOVE playing with it",
      burntYarn: "charcoal: Pip doodles on maps and the porch boards (washes off); + water yarn → mud yarn",
      soggyYarn: "hang it on the clothesline: a day later it's dry wool; or meld with a sunbeam",
      ultraGross: "a trophy; a hat of it clears the yard of crows forever (and of everyone else)",
    },
  };
  // ---- success chance (%) by what comes out, plus bonuses; cost in gold (loom oil and beeswax)
  const CHANCE = { base: { common: 100, uncommon: 95, rare: 85, epic: 70, legendary: 50, mythic: 30, junk: 100 },
    needles: 5,                  // +5 per needle tier above wooden (fine +5, silver +10)
    loom: [0, 5, 10],            // loom level 1 spinning wheel / 2 treadle loom / 3 the Starloom
    skill: { per: 3, cap: 10 },  // Mom: +1 per 3 successful melds, at most +10
    luck: { cap: 10 },           // +1 per point of luck Pip is wearing, at most +10
    cap: 98, mythicCap: 75 };
  const MELD_COST = { common: 1, uncommon: 3, rare: 8, epic: 20, legendary: 50, mythic: 150, junk: 0 };

  // ---- what Mom knits. balls = units of yarn; mult = how much of the yarn's stats it gets; needles = tier needed;
  // yarns = which families can make it ("any", or a list). accent: can take a second yarn for trim (+half its stats)
  const GARMENTS = {
    hat: { name: "Hat", slot: "head", balls: 1, mult: 1, needles: 1, yarns: "any", accent: true },
    hood: { name: "Hood", slot: "head", balls: 2, mult: 1.5, needles: 2, yarns: "any", accent: true },
    helm: { name: "Helm", slot: "head", balls: 2, mult: 1.5, needles: 1, yarns: ["metal", "gem"], accent: false },
    nightcap: { name: "Nightcap", slot: "head", balls: 1, mult: 1, needles: 1, yarns: ["natural", "enchanted", "cosmic"], accent: true },
    earmuffs: { name: "Earmuffs", slot: "head", balls: 1, mult: 0.5, needles: 1, yarns: "any", accent: false, note: "goofy; +1 wrm extra" },
    scarf: { name: "Scarf", slot: "neck", balls: 2, mult: 1, needles: 1, yarns: "any", accent: true },
    cowl: { name: "Cowl", slot: "neck", balls: 1, mult: 1, needles: 2, yarns: "any", accent: false },
    sweater: { name: "Sweater", slot: "body", balls: 3, mult: 2, needles: 2, yarns: "any", accent: true },
    vest: { name: "Vest", slot: "body", balls: 2, mult: 1.5, needles: 1, yarns: "any", accent: true },
    mail: { name: "Mail shirt", slot: "body", balls: 3, mult: 2, needles: 2, yarns: ["metal", "gem"], accent: false },
    pants: { name: "Pants", slot: "legs", balls: 3, mult: 1.5, needles: 2, yarns: "any", accent: true },
    mittens: { name: "Mittens", slot: "hands", balls: 1, mult: 1, needles: 1, yarns: "any", accent: true },
    gloves: { name: "Gloves", slot: "hands", balls: 2, mult: 1.5, needles: 2, yarns: "any", accent: true },
    socks: { name: "Socks", slot: "feet", balls: 1, mult: 0.5, needles: 1, yarns: "any", accent: true, note: "stack under boots: socks + boots both count" },
    boots: { name: "Felted boots", slot: "feet", balls: 2, mult: 1, needles: 2, yarns: "any", accent: true },
    cape: { name: "Cape", slot: "back", balls: 3, mult: 1.5, needles: 2, yarns: "any", accent: true },
    cloak: { name: "Cloak", slot: "back", balls: 4, mult: 2, needles: 3, yarns: "any", accent: true },
  };
  // ---- set bonuses: wearing `need` pieces that match
  const SETS = [
    { id: "moonsteel", name: "Moonlit", need: { yarn: "steelYarn", pieces: 2 }, bonus: { arm: 1, shadow: 2 }, text: "a moonlit glint (already in the game: helm + mail share set 'moonsteel')" },
    { id: "cozy", name: "Mom's Hug", need: { fam: "natural", pieces: 4 }, bonus: { wrm: 3, sta: 1 }, text: "Mom smiles every time she sees him" },
    { id: "metal", name: "Clanky Knight", need: { fam: "metal", pieces: 3 }, bonus: { arm: 2, spd: -1 }, text: "clank clank; the dummy looks nervous" },
    { id: "gem", name: "Sparkle Squad", need: { fam: "gem", pieces: 3 }, bonus: { lck: 2, mag: 1 }, text: "glints in the sun" },
    { id: "sea", name: "Mermaid-ish", need: { fam: "sea", pieces: 3 }, bonus: { wet: 3, spd: 1 }, text: "swims faster; puddles don't count" },
    { id: "snack", name: "Snack Pack", need: { fam: "food", pieces: 3 }, bonus: { sta: 2, lck: 1 }, text: "bees, Biscuit and both cats follow him around" },
    { id: "star", name: "Starborn", need: { fam: "cosmic", pieces: 3 }, bonus: { mag: 3 }, text: "a faint starry glow at night" },
    { id: "weather", name: "Weatherproof", need: { res: ["fire", "frost", "storm", "wet"], each: 2 }, bonus: { wrm: 2 }, text: "rain, snow, sun or storm: Pip doesn't mind" },
    { id: "rainbow", name: "Walking Rainbow", need: { colours: 7 }, bonus: { lck: 3 }, text: "7 pieces, 7 different yarn colours: everyone compliments him" },
    { id: "dawn", name: "Dawn's Champion", need: { special: ["hollowBaneHood", "sunsteelPlate", "dawnCloak"] }, bonus: { shadow: 5, arm: 2 }, text: "with Dawnbringer in hand, the blade burns gold-white" },
  ];
  // ---- special pieces: need a blueprint AND these exact yarns (units). The combos the owner asked for.
  const S = (id, name, slot, yarn, stats, text, needles = 2) => ({ id, name, slot, yarn, stats, text, needles });
  const SPECIAL = [
    S("cloakOfTides", "Cloak of Tides", "back", { waterYarn: 2, coralYarn: 1, steelYarn: 1 }, { wet: 6, sta: 2, arm: 1 }, "swims like a fish; the hem ripples like a wave", 3),
    S("emberMantle", "Emberheart Mantle", "back", { emberthread: 2, goldYarn: 1 }, { fire: 4, wrm: 5, lck: 1 }, "the pendant glows brighter when he wears it (story)"),
    S("hollowBaneHood", "Hollow-Bane Hood", "head", { dawnthread: 1, silverYarn: 1 }, { shadow: 8, mag: 3 }, "the Hollow King's shades can't see him", 3),
    S("sunsteelPlate", "Sunsteel Plate-knit", "body", { sunsteel: 3, ironYarn: 1 }, { arm: 9, fire: 3, shadow: 3, spd: -1 }, "Mom's masterpiece of armor", 3),
    S("dawnCloak", "Cloak of First Light", "back", { dawnthread: 2, sunbeamYarn: 1, cashmere: 1 }, { shadow: 8, wrm: 4, mag: 2 }, "a sunrise glow follows him", 3),
    S("stormriderCape", "Stormrider Cape", "back", { stormYarn: 1, featherYarn: 1, airYarn: 1 }, { spd: 4, storm: 4 }, "hold jump to glide a little"),
    S("bubbleHelmet", "Bubble Helmet", "head", { bubblegum: 2, waterYarn: 1 }, { wet: 3, lck: 1 }, "a big pink bubble around his head; breathe under water; boop"),
    S("spaghettiScarf", "Spaghetti Scarf", "neck", { spaghetti: 2, stringCheese: 1 }, { sta: 3, wrm: 1 }, "Biscuit's Dream: he will not leave Pip's side", 1),
    S("marshmallowSuit", "Marshmallow Suit", "body", { marshmallow: 3, cottonCandy: 1 }, { arm: 3, wrm: 2, spd: -1 }, "bonk-proof; he bounces off things"),
    S("squeakyBoots", "Squeaky Boots", "feet", { squeakyYarn: 2 }, { spd: 2 }, "SQUEAK SQUEAK SQUEAK (mandatory)", 1),
    S("invisibleCloak", "Invisibility Cloak", "back", { invisibleYarn: 3, mistYarn: 1 }, { mag: 3, lck: 2 }, "Pip goes see-through (birds land on him)", 3),
    S("psychicBeanie", "Psychic Beanie", "head", { psychicYarn: 1, amethystYarn: 1, quartzYarn: 1 }, { mag: 5, lck: 3 }, "treasure X's show on the map from anywhere; he hears what the animals are thinking"),
    S("dreamerCap", "Dreamer's Nightcap", "head", { dreamspun: 1, cashmere: 1 }, { mag: 3, sta: 3, wrm: 2 }, "a night's sleep fills everything up; dream bubbles", 1),
    S("phoenixCape", "Phoenix Cape", "back", { phoenixDown: 2, goldYarn: 1 }, { fire: 5, sta: 4, wrm: 3 }, "once a day: back on his feet in a burst of feathers", 3),
    S("dragonMittens", "Dragonscale Mittens", "hands", { dragonwhisker: 1, rubyYarn: 1 }, { fire: 6, arm: 2, lck: 1 }, "snap his fingers: a little flame lights the campfire"),
    S("auroraScarf", "Aurora Scarf", "neck", { aurora: 1, silk: 1 }, { frost: 5, mag: 3, wrm: 2 }, "northern lights ripple overhead on clear nights"),
    S("gardenGloves", "Green-Thumb Gloves", "hands", { mossYarn: 1, honeyYarn: 1, emeraldYarn: 1 }, { lck: 3, sta: 2 }, "plants he walks past grow a little faster; bees say hi"),
    S("luckySocks", "Lucky Socks", "feet", { cloverYarn: 1, goldYarn: 1 }, { lck: 6, spd: 1 }, "never lose a coin toss again", 1),
    S("beeVeil", "Beekeeper's Veil", "head", { honeyYarn: 1, silk: 1 }, { lck: 2, sta: 1 }, "the bees trust him: honey yarn twice as often", 1),
    S("lanternHat", "Firefly Lantern Hat", "head", { fireflyThread: 1, glowcapYarn: 1 }, { mag: 1, lck: 2 }, "a gentle glow lights the path at night", 1),
    S("glitterBomb", "Glitter-Bomb Beanie", "head", { glitterYarn: 1, bubblegum: 1 }, { lck: 2 }, "every bubble pops in a puff of glitter. Mom sighs.", 1),
    S("crowBeGone", "Crow-Be-Gone Hat", "head", { ultraGross: 1 }, {}, "the garden is safe forever. So is Pip, from hugs.", 1),
    S("heartspunSweater", "Heartspun Sweater", "body", { heartspun: 2, yarn: 1 }, { arm: 6, wrm: 8, spd: 4, sta: 6, lck: 6, mag: 6, shadow: 8 }, "the coziest thing ever made; with a strand of Mom's own wool", 3),
    S("worldweaveCloak", "Worldweave Cloak", "back", { worldweave: 1, dawnthread: 1, heartspun: 1 }, { arm: 8, mag: 10, shadow: 16, lck: 6, spd: 4 }, "for the last walk into the mountains, to face the Hollow King", 3),
  ];

  // ---- the meld rule in one function (for later; the loom will call it)
  const KEY = (a, b) => [a, b].sort().join("+");
  const RECIPE = new Map(MELDS.map((m) => [KEY(m.a, m.b), m]));
  function meldOf(a, b) {
    const A = YARNS[a], B = YARNS[b]; if (!A || !B) return null;
    const r = RECIPE.get(KEY(a, b));
    if (r) return { out: r.out, chance: CHANCE.base[YARNS[r.out].rar], recipe: r };
    if (a === "tangledMess" || b === "tangledMess") return { out: FAIL.tangledIn, chance: 100, recipe: null };
    if (A.fam === "junk" || B.fam === "junk") return { out: FAIL.junkIn, chance: 100, recipe: null };
    if (a === b) return { out: FAIL.sameYarn, chance: 100, recipe: null };
    for (const c of CLASH) {
      const hit = (X, Y2) => X.tags.includes(c.a) && c.b.some((t) => Y2.tags.includes(t));
      if (hit(A, B) || hit(B, A)) return { out: c.out, chance: 100, recipe: null, say: c.say };
    }
    if (A.tags.some((t) => B.tags.includes(t))) return { out: FAIL.sameTag, chance: 100, recipe: null };
    return { out: FAIL.nothing, chance: 100, recipe: null };
  }

  // ---- how each ball of yarn looks: the yarn ball painter (shared/yarn-ball.js) draws every yarn as the same round ball
  // and size, only the colours and the texture change. [texture(s), base, light, dark, strand (the wrap lines), accent,
  // accent2, extra { hi (highlight), glow (the core), deep (the rim), accent3, colors (rainbow / confetti) }]
  // textures: plain fuzzy metallic sparkle glow speckled striped marbled glossy knobbly rainbow confetti
  const BALL = {
    yarn: ["fuzzy", "#e9dcc0", "#fbf4e4", "#c2aa82", "#a88e64", "#fffaf0"],
    cotton: ["plain", "#f2f3f0", "#ffffff", "#c4c8cc", "#9aa0ac", "#ffffff"],
    linen: ["knobbly", "#d8c8a0", "#efe4c4", "#a8956a", "#8a7850", "#efe4c4"],
    alpaca: ["fuzzy", "#a8805c", "#c8a27c", "#7a5638", "#5e4028", "#d8b896"],
    silk: ["metallic", "#f6e6c4", "#fff8e8", "#cfae7c", "#b8925c", "#ffffff"],
    cashmere: ["fuzzy", "#dcc0b4", "#f2e2da", "#b08e82", "#94746a", "#f8eee8"],
    tinYarn: ["speckled", "#a8acb4", "#cdd1d8", "#70747e", "#565a64", "#868a94", "#565a64"],
    copperYarn: [["metallic", "speckled"], "#d8844a", "#f2b07a", "#9a5428", "#7e4220", "#7ac8a8", "#4a9a7a", { hi: "#ffd8b0" }],
    ironYarn: ["speckled", "#6a6e78", "#8e929c", "#44464e", "#2e3038", "#b06a3a", "#8a4a26"],
    bronzeYarn: ["metallic", "#c08a40", "#e8b868", "#8a5e24", "#6e4818", "#f0c878", null, { hi: "#fff0c0" }],
    steelYarn: ["metallic", "#a9b8d4", "#dbe6f6", "#5f6e90", "#5a78b4", "#86b6ec", null, { hi: "#ffffff" }],
    silverYarn: ["metallic", "#d6dce8", "#f4f6fb", "#9aa2b4", "#7a8296", "#ffffff", null, { hi: "#ffffff" }],
    goldYarn: [["metallic", "sparkle"], "#f2c43a", "#ffe68a", "#b8862a", "#966418", "#fff3a0", null, { hi: "#fffbe0", accent3: "#fff3a0" }],
    sunsteel: ["metallic", "#ffe6a0", "#fff6d4", "#d89a30", "#c07e1c", "#fff8e0", null, { hi: "#ffffff" }],
    adamant: ["sparkle", "#3a3a5e", "#55558a", "#1e1e36", "#7a62c8", "#a080ff", null, { hi: "#e0d4ff", accent3: "#a080ff" }],
    quartzYarn: ["glossy", "#ece6f2", "#ffffff", "#bdb2cf", "#a898c0", "#ffd8e8", null, { hi: "#ffffff" }],
    amethystYarn: ["sparkle", "#9a7ad8", "#c0a6f0", "#6a4aa8", "#53388e", "#d8c0ff", null, { accent3: "#d8c0ff" }],
    onyxYarn: ["glossy", "#2e2834", "#4a4252", "#16121c", "#5a5066", "#7a6a8a", null, { hi: "#ffffff" }],
    rubyYarn: ["sparkle", "#d8304a", "#f06a7a", "#8a1830", "#9a1a32", "#ff9aa8", null, { accent3: "#ff9aa8" }],
    sapphireYarn: ["metallic", "#3a6ad8", "#6a94f0", "#1e3e8a", "#1c3a90", "#a8c8ff", null, { hi: "#c8dcff" }],
    emeraldYarn: [["glossy", "sparkle"], "#2ab070", "#5ad898", "#167848", "#0e5c36", "#a8f0c8", null, { hi: "#e0fff0", accent3: "#a8f0c8" }],
    opalYarn: ["confetti", "#eef0f4", "#ffffff", "#c0c8d8", "#a6b0c6", "#ffffff", null, { colors: ["#ff9ad0", "#9ad8ff", "#b0ffb0", "#ffe08a"] }],
    diamondYarn: ["sparkle", "#f4f8ff", "#ffffff", "#b8c8e6", "#98aad0", "#bfe4ff", null, { hi: "#ffffff", accent3: "#ffc8ec" }],
    airYarn: ["plain", "#cfe8f8", "#eef8ff", "#9ac0dc", "#ffffff", "#ffffff"],
    waterYarn: ["glossy", "#7ac0e8", "#b0e0fa", "#3a86c0", "#e0f4ff", "#e0f4ff", null, { hi: "#ffffff" }],
    pebbleYarn: [["knobbly", "speckled"], "#9a9088", "#c0b8b0", "#6a6058", "#544a42", "#d0c8c0", "#4a423a"],
    mudYarn: ["glossy", "#7a5232", "#a07850", "#4a2e1a", "#3a2212", "#a07850", null, { hi: "#c8a47c" }],
    mistYarn: ["fuzzy", "#d8dce4", "#f0f2f6", "#a8b0bc", "#bcc4d0", "#ffffff"],
    emberthread: [["marbled", "glow"], "#e8642a", "#ff9a4a", "#9a3414", "#b8461a", "#ffb03a", "#c24a1a", { glow: "#fff0b0" }],
    frostYarn: ["sparkle", "#d8f0ff", "#f4fbff", "#8ab8e0", "#7aa8d8", "#ffffff", null, { hi: "#ffffff", accent3: "#b8e8ff" }],
    sunbeamYarn: ["glow", "#fff0a0", "#fffbe0", "#e8c050", "#d0a030", "#fff8c8", null, { glow: "#ffffff" }],
    stormYarn: ["plain", "#4a5468", "#6a7690", "#2a3040", "#c8e8ff", "#c8e8ff"],
    lavaYarn: ["speckled", "#2a1c18", "#3e2a22", "#120a08", "#ff7a2a", "#ffb050", "#ff7a2a"],
    kelpYarn: ["glossy", "#6a8a3a", "#8eae58", "#3e5a1e", "#2e4612", "#a8c060", null, { hi: "#d0e898" }],
    coralYarn: ["knobbly", "#ff8a7a", "#ffb4a4", "#d8504a", "#c04040", "#ffd0b8"],
    pearlYarn: [["marbled", "glossy"], "#f6eeee", "#ffffff", "#d4bccc", "#c4aabc", "#ffd6e6", "#d4f2e2", { hi: "#ffffff" }],
    tidewoven: ["striped", "#1e8a8a", "#3ab0aa", "#0e5058", "#e0ffff", "#48b8b0", "#167070"],
    mossYarn: ["fuzzy", "#7aa84a", "#a0c870", "#4a7a2a", "#3e6a22", "#b8d880"],
    dandelionYarn: [["fuzzy", "speckled"], "#fafafa", "#ffffff", "#d0d4d8", "#b8bcc4", "#ffd84a", "#e0b830"],
    glowcapYarn: ["glow", "#3ab8c8", "#70dce8", "#1e7088", "#186078", "#b0ffff", null, { glow: "#f0ffff" }],
    thistledown: [["fuzzy", "speckled"], "#d8d0e8", "#f0ecf8", "#9a88c0", "#8a78b0", "#a050c0", "#7a3a9a"],
    biscuitFluff: [["fuzzy", "speckled"], "#e0a058", "#f4c88a", "#a86a2c", "#8a5420", "#fbe6c4", "#c88a48"],
    featherYarn: [["striped", "fuzzy"], "#c8b49a", "#e8dcc8", "#8a7a6a", "#6e604f", "#7a9ad0", "#4a6aa0"],
    fireflyThread: ["speckled", "#2a2a3e", "#3e3e58", "#14141e", "#4c4c70", "#ffe84a", "#ffd030"],
    spiderSilk: [["striped", "sparkle"], "#dfe4ee", "#ffffff", "#a8b0c4", "#8e98b0", "#f8faff", "#c0c8da", { hi: "#ffffff", accent3: "#ffffff" }],
    unicornMane: ["rainbow", "#fff0f8", "#ffffff", "#e0c8e8", "#d0b4dc", "#ffffff", null, { colors: ["#ffb0d8", "#b0d8ff", "#c8ffc8", "#fff0a0"] }],
    dragonwhisker: ["metallic", "#d84a2a", "#f07a4a", "#8a2414", "#ffd34a", "#ffd34a", null, { hi: "#ffd34a" }],
    phoenixDown: [["fuzzy", "glow"], "#ffb040", "#ffd880", "#e05a1a", "#c84a14", "#ffe08a", null, { glow: "#fffbe0" }],
    bubblegum: [["glossy", "speckled"], "#ff6fb8", "#ffa8d8", "#d23e8c", "#e2559e", "#ffd6ec", "#f08ac0", { hi: "#ffffff" }],
    spaghetti: ["speckled", "#f0d890", "#fff0b8", "#c8a858", "#b08c40", "#d8402a", "#b02a1a"],
    stringCheese: ["striped", "#f8f0d0", "#fffbe8", "#d8c890", "#c4ae70", "#fffef6", "#e8dcae"],
    macCheese: [["knobbly", "glossy"], "#ffc040", "#ffe080", "#d88a18", "#b87010", "#fff0a0", null, { hi: "#fff8d0" }],
    cottonCandy: [["marbled", "fuzzy"], "#ffb0d8", "#ffd8ec", "#d890b8", "#c47aa4", "#9ad0f8", "#78b0e0"],
    marshmallow: ["plain", "#fffaf4", "#ffffff", "#e0b884", "#e0cdb8", "#ffffff", null, { deep: "#b8803c" }],
    honeyYarn: ["glossy", "#f0a830", "#ffd060", "#b87010", "#a06008", "#ffe080", null, { hi: "#fff0b0" }],
    squeakyYarn: ["glossy", "#ffe040", "#fff490", "#d8a810", "#ff6a3a", "#ff6a3a", null, { hi: "#ffffff" }],
    glitterYarn: [["confetti", "sparkle"], "#e8d0ff", "#f8f0ff", "#a890d8", "#9880c8", "#ffffff", null, { colors: ["#ff8ac8", "#8ad8ff", "#ffe84a", "#b0ffb0"], accent3: "#ffe84a" }],
    invisibleYarn: ["sparkle", "#e8f0f4", "#f4f8fa", "#d6e0e8", "#bccad6", "#ffffff", null, { hi: "#ffffff", accent3: "#ffffff", deep: "#c8d4de" }],
    swiftspun: ["metallic", "#4cc8b8", "#80e4d8", "#2a8a80", "#e8fffa", "#e8fffa", null, { hi: "#ffffff" }],
    hearthspun: ["glow", "#d8603a", "#f08a5a", "#9a3a1e", "#7a2a14", "#ffb070", null, { glow: "#ffe8c0" }],
    cloverYarn: ["speckled", "#4ab84a", "#7ad87a", "#2a7a2a", "#1e621e", "#ffd34a", "#e0b020"],
    wardthread: ["plain", "#7a5ad8", "#a088f0", "#4a2e9a", "#e0d0ff", "#e0d0ff"],
    vigorspun: ["glossy", "#ff6a4a", "#ff9a7a", "#c83a2a", "#a82a1e", "#ffd0a0", null, { hi: "#ffe0c0" }],
    whisperwool: ["fuzzy", "#7a849a", "#9aa4b8", "#4a5268", "#3e4658", "#c8d0e0"],
    dreamspun: ["sparkle", "#2e2a6a", "#443e88", "#161440", "#24205a", "#fff0a0", null, { hi: "#fff0a0", accent3: "#c8b8ff" }],
    psychicYarn: ["marbled", "#e070d8", "#f0a0ec", "#9a3aa8", "#8a2a98", "#fff0ff", "#b04ac0"],
    stardust: ["sparkle", "#2a3a7a", "#3e52a0", "#141e48", "#1e2c62", "#a8c0ff", null, { hi: "#ffffff", accent3: "#a8c0ff" }],
    moonbeam: ["glow", "#c8d8f6", "#eef4ff", "#8a9ed0", "#7a8ec4", "#e6eeff", null, { glow: "#ffffff" }],
    nebula: ["marbled", "#8a4ac8", "#a870e0", "#3a1e6a", "#2e1658", "#ff8ad8", "#8ad8ff"],
    hollowYarn: ["plain", "#1e1828", "#2e2440", "#0c0912", "#3a2a50", "#7a3ab8", null, { deep: "#6a32a0" }],
    cometTail: [["metallic", "sparkle"], "#c8e8ff", "#f0f8ff", "#4a8ae0", "#6aa0e8", "#ffffff", null, { hi: "#ffffff", accent3: "#ffffff" }],
    aurora: ["rainbow", "#4ae0a8", "#c8fff0", "#3a2a8a", "#2a8a78", "#c8fff0", null, { colors: ["#4ae0a8", "#4ac8d8", "#7a8ae8", "#9a5ad8"] }],
    dawnthread: ["glow", "#fff0c8", "#fffaf0", "#ffb860", "#f0a040", "#ffd8a0", null, { glow: "#ff9a4a" }],
    heartspun: [["rainbow", "sparkle"], "#ffd0e8", "#ffffff", "#c88ab8", "#b07aa8", "#fff6c0", null, { colors: ["#ff8ab0", "#ffc870", "#fff08a", "#9ae8a8", "#8ac8ff", "#c8a0ff"], hi: "#fff6c0", accent3: "#ffffff" }],
    worldweave: ["marbled", "#1e3a8a", "#3a5ab0", "#0e1e48", "#14286a", "#5ab04a", "#ffd34a"],
    junkYarn: [["knobbly", "speckled"], "#9a8a6a", "#c0b08c", "#6a5a40", "#54462e", "#7a9aa8", "#a8604a"],
    grossYarn: ["marbled", "#9aa83a", "#bcc860", "#5a6a1e", "#48561a", "#b088c8", "#7a5a8a"],
    tangledMess: [["striped", "knobbly"], "#8a7a6a", "#b0a090", "#5a4a3a", "#3e3226", "#c8604a", "#4a6a9a"],
    burntYarn: ["sparkle", "#2e2a28", "#4a4440", "#141210", "#5a524c", "#8a3a1a", null, { hi: "#ff8a3a", accent3: "#6a3a24" }],
    soggyYarn: ["glossy", "#8a9aa8", "#aab8c4", "#5a6a78", "#4a5866", "#c8e0f0", null, { hi: "#c8e0f0" }],
    ultraGross: [["marbled", "speckled"], "#6a7a1e", "#8a9a34", "#3a4410", "#2e360c", "#d870c8", "#8a4a8a"],
  };
  for (const [k, [texture, base, light, dark, strand, accent, accent2, x]] of Object.entries(BALL)) if (YARNS[k]) YARNS[k].look.ball = { texture, base, light, dark, strand, accent, ...(accent2 ? { accent2 } : {}), ...(x ?? {}) };

  V.YarnCatalogue = { RARITY, STATS, FAMILIES, SLOTS, YARNS, MELDS, CLASH, FAIL, CHANCE, MELD_COST, GARMENTS, SETS, SPECIAL, meldOf };
})(typeof window !== "undefined" ? window : globalThis);
