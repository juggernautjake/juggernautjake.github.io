// The unified scales (creator PLAN §23, phase C34; decision O54): ONE set of numbers every system measures in, so a sword,
// a vase, a wolf, a lock and a ground pound speak the same units and changing one curve rebalances all of them together.
// Read by the game, every editor field (tools/suite/ui/scale-field.js), the Scales room (Production → Scales), the AI
// prompts (tools/creator/shared/scales-ai.mjs), the linters and, later, the balance simulator and the Builder.
//
// The units: HP and damage share one, **10 = one bare-handed jab** (Pip's 100 HP is ten jabs); power is the move's
// multiplier as today (a jab is 1.0, so damage = power × 10); px are the 3D look's (2D × 0.6); time is ms (60 fps frames
// shown beside it); weight is wt (1 wt = an apple).
//
// C34 maps today's numbers onto the scales WITHOUT changing any of them: nothing in the game reads this file to play yet
// (C36 onward do); the migration report (tools/creator/docs/scales-migration.md) lists what sits outside its envelope.
//
//   Village.Scales = {
//     Q                       every quantity: label, unit, range, tiers (id, label, meaning), anchors (today's numbers)
//     DEFAULT, preset         the default preset ("pip-scales" pip-default) and the one in use; use(preset) · normalise(p)
//     tierOf(q, v) → { id, label, meaning, i, lo, hi }   label(q, v) → "light"   range(q, tierId) → [lo, hi]
//     meaning(q, v, ctx) → a line in plain words ("≈ 3 hits for a B1 sword", "Pip can carry this")
//     damage(hit, target) / damageInfo(...)   hitsToKill(hp, dmg)   ttk(hits, o) (seconds)
//     envelope(kind, tier)    kind "danger" | "band" | "size" | "toughness"     threshold(toughness)
//     levelCurve(base, what)  xpOf(danger)   sizeDefaults(class)   canCarry / canPush (strength, wt)   heard(dB, px, listener)
//     ttkMatrix() · breakMatrix(moves) · escapeMatrix(speeds, reaches)   the live previews (and the tests' tables)
//     check(kind, doc) → [{ level, path, msg, fit }]   onScale(q, v) → { ok, tier, msg }
//     summary() → the compact text for the AI prompts     OWNED → the constants this file owns (and where today's live)
//   }
// Plain script (index.html, Dayspring's pip/boot.js, the suite through index.html); its ES module twin
// tools/creator/shared/scales.mjs is GENERATED from this file by tools/map-editor/build-bundles.mjs (one source).
// The active preset comes from shared/village-scales-data.js (generated from assets/scales/active.json), loaded first.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const INF = Infinity, { ceil, round, max, min, abs, pow, log10 } = Math;
  const r2 = (v) => round(v * 100) / 100;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const isObj = (o) => o && typeof o === "object" && !Array.isArray(o);

  // ============================================================================================== the quantities
  // Their MEANING is fixed here (the tiers' ids, labels and what they mean); a preset only moves the numbers (the tier
  // boundaries, the curves, the tables). Tier boundaries are the inclusive upper ends ("≤ 15"); the last tier is open.
  const T = (id, label, meaning) => ({ id, label, meaning });
  const Q = {
    level: { label: "Level", unit: "level", range: [1, 30], int: true, tiers: [T("novice", "Novice", "band B0: the start"), T("apprentice", "Apprentice", "band B1: early"), T("journeyman", "Journeyman", "band B2: early-mid (the last before Highmere)"), T("veteran", "Veteran", "band B3: the road to Highmere (gated)"), T("master", "Master", "band B4: late"), T("legend", "Legend", "band B5: story / legendary")],
      anchors: [["Pip today", 1], ["Highmere's gate", 13]] },
    hp: { label: "HP", unit: "hit points (10 = one bare-handed jab)", range: [1, 5000], tiers: [T("fragile", "Fragile", "one jab or so"), T("light", "Light", "a few jabs"), T("sturdy", "Sturdy", "Pip's own kind of toughness"), T("tough", "Tough", "a real fight"), T("mighty", "Mighty", "a boss"), T("colossal", "Colossal", "a legend")],
      anchors: [["Pip", 100], ["a clay vase", 8], ["the dummy (planned)", 60], ["a danger-1 wolf", 60]] },
    damage: { label: "Damage", unit: "hit points a hit (power × 10)", range: [0, 600], tiers: [T("scratch", "Scratch", "less than a jab"), T("light", "Light", "a jab or two"), T("solid", "Solid", "a good club hit"), T("heavy", "Heavy", "a finisher"), T("crushing", "Crushing", "a sword's finisher, a boulder"), T("devastating", "Devastating", "only bosses and explosions")],
      anchors: [["a jab", 10], ["the club's swing", 16], ["the club's smash", 28], ["Dawnbringer's slash", 50], ["Dawnbringer's finisher (the legendary story sword's accepted exception)", 85]] },
    power: { label: "Power", unit: "jabs (the move's multiplier; damage ÷ 10)", range: [0, 15], derive: "damage", tiers: null,
      anchors: [["a jab", 1], ["the club's smash", 2.8], ["Dawnbringer's finisher", 8.5]] },
    armor: { label: "Armour", unit: "points", range: [0, 10], tiers: [T("none", "None", "no protection"), T("light", "Light", "knits, padding"), T("medium", "Medium", "mail, studded leather"), T("heavy", "Heavy", "plate"), T("fortress", "Fortress", "story masterpieces")],
      anchors: [["the sweater", 1], ["Moonsteel mail", 3], ["Sunsteel Plate-knit", 9]] },
    resist: { label: "Resistance", unit: "levels per damage type (−2 … +3, or immune)", range: [-2, 3], int: true, tiers: [T("weak", "Weak", "takes more"), T("none", "None", "takes it as it comes"), T("resists", "Resists", "takes less"), T("immune", "Immune", "takes none")],
      anchors: [["the scarf vs frost", 1], ["the pendant vs shadow", 2]] },
    speed: { label: "Speed", unit: "px / s", range: [0, 300], tiers: [T("still", "Still", "doesn't move"), T("crawl", "Crawl", "a worm"), T("slow", "Slow", "an amble"), T("walk", "Walk", "Pip's walk"), T("brisk", "Brisk", "faster than a walk"), T("run", "Run", "Pip's run"), T("sprint", "Sprint", "faster than Pip can run"), T("blur", "Blur", "a dash")],
      anchors: [["Pip walks", 50], ["Pip runs", 100], ["an arrow (full draw)", 210]] },
    reach: { label: "Reach / range", unit: "px from the body's edge", range: [0, 400], tiers: [T("touch", "Touch", "has to touch"), T("melee", "Melee", "fists, clubs, swords"), T("polearm", "Polearm", "spears and staves"), T("short", "Short", "a lunge, a throw"), T("long", "Long", "a bow"), T("far", "Far", "across the yard")],
      anchors: [["a jab", 13], ["the club's smash", 18], ["a thrust finisher", 27], ["the bow (full draw)", 150]] },
    size: { label: "Size class", unit: "height in px (the 3D look; 2D × 0.6)", range: [2, 400], tiers: [T("tiny", "Tiny", "a worm, a mouse"), T("small", "Small", "Biscuit, a cat"), T("medium", "Medium", "Pip and the family"), T("large", "Large", "a bear, a horse"), T("huge", "Huge", "a tree, a troll"), T("colossal", "Colossal", "a giant")],
      anchors: [["Pip (with his tuft)", 45], ["Mom", 42], ["Biscuit (to his head)", 25], ["a cat (to the ears)", 16], ["the dummy", 40], ["a big tree (2.5 × Pip)", 113]] },
    weight: { label: "Weight", unit: "wt (1 wt = an apple)", range: [0, 5000], tiers: [T("pocket", "Pocket", "goes in the satchel"), T("hand", "Hand", "carried in one hand"), T("arms", "Arms", "carried in both arms"), T("heavy", "Heavy", "pushed or dragged"), T("massive", "Massive", "needs a team"), T("immovable", "Immovable", "stays put")],
      anchors: [["an apple", 1], ["a sack", 30], ["a crate", 45], ["a barrel of water", 150], ["the wagon", 700]] },
    strength: { label: "Strength", unit: "1–10", range: [1, 10], int: true, tiers: [T("feeble", "Feeble", "a child's"), T("ordinary", "Ordinary", "most folk"), T("strong", "Strong", "a smith"), T("mighty", "Mighty", "a strongman"), T("titanic", "Titanic", "a giant")],
      anchors: [["Pip", 3], ["Mom", 4], ["GrandPip", 3], ["a smith", 6]] },
    stamina: { label: "Stamina", unit: "points (a pool)", range: [0, 300], tiers: [T("low", "Low", "tires fast"), T("pip", "Pip's", "a lively child's"), T("hardy", "Hardy", "a working adult"), T("tireless", "Tireless", "a beast of burden")],
      anchors: [["Pip", 100]] },
    mana: { label: "Mana", unit: "points (hidden in the game's HUD, O73)", range: [0, 300], tiers: [T("faint", "Faint", "a spark"), T("pip", "Pip's", "Pip's own"), T("deep", "Deep", "an adept"), T("boundless", "Boundless", "a wizard")],
      anchors: [["Pip", 50]] },
    cost: { label: "Stamina / mana cost", unit: "points an action", range: [0, 100], tiers: [T("trivial", "Trivial", "barely noticed"), T("light", "Light", "a punch, a swing"), T("heavy", "Heavy", "a big swing, a long draw"), T("exhausting", "Exhausting", "a few and he's puffed"), T("draining", "Draining", "one is a lot")],
      anchors: [["a jab", 4], ["the club's smash", 10], ["the running club swing", 11]] },
    time: { label: "Time", unit: "ms (frames at 60 fps beside it)", range: [0, 10000], tiers: [T("instant", "Instant", "3 frames or less"), T("quick", "Quick", "a flick"), T("normal", "Normal", "a beat"), T("slow", "Slow", "a wind-up"), T("ponderous", "Ponderous", "a long tell")],
      anchors: [["an action frame (d)", 110], ["the combo window", 340], ["the most hit-stop", 150], ["the bow's full draw", 1100]] },
    danger: { label: "Danger tier", unit: "0–6", range: [0, 6], int: true, tiers: [T("harmless", "Harmless", "never hurts"), T("pest", "Pest", "a nuisance"), T("minor", "Minor", "a small fight (the last before Highmere)"), T("dangerous", "Dangerous", "a real threat (gated: Highmere)"), T("fierce", "Fierce", "a hard fight"), T("deadly", "Deadly", "a boss"), T("legendary", "Legendary", "the story's end")],
      anchors: [["a worm", 0], ["a danger-1 wolf", 1]] },
    band: { label: "Band", unit: "B0–B5", cats: ["B0", "B1", "B2", "B3", "B4", "B5"], tiers: [T("B0", "B0", "start"), T("B1", "B1", "early (the homestead, first maps)"), T("B2", "B2", "early-mid (Moonsteel, the relic)"), T("B3", "B3", "mid (the road to Highmere; gated)"), T("B4", "B4", "late (gated)"), T("B5", "B5", "story / legendary (gated)")],
      anchors: [["the club", "B0"], ["Moonsteel", "B2"]] },
    rarity: { label: "Rarity", unit: "common … legendary", cats: ["junk", "common", "uncommon", "rare", "epic", "legendary", "mythic"], tiers: [T("junk", "Junk", "worthless"), T("common", "Common", "everywhere"), T("uncommon", "Uncommon", "a nice find"), T("rare", "Rare", "at most one an opening ('good, not crazy')"), T("epic", "Epic", "fine and treasure tables only"), T("legendary", "Legendary", "treasure tables only"), T("mythic", "Mythic", "the story's own")],
      anchors: [["the club", "common"], ["the bow", "uncommon"], ["Dawnbringer", "rare"], ["emberthread", "epic"]] },
    toughness: { label: "Material toughness", unit: "0–10", range: [0, 10], int: true, tiers: [T("flimsy", "Flimsy", "paper, glass"), T("fragile", "Fragile", "ceramic, wicker"), T("light", "Light", "pine, crates, stoneware"), T("sturdy", "Sturdy", "oak, heavy wood, tin"), T("hard", "Hard", "stone"), T("armoured", "Armoured", "iron, a safe"), T("unbreakable", "Unbreakable", "explosives or a named tag only")],
      anchors: [["paper", 0], ["glass", 1], ["ceramic", 2], ["pine", 3], ["oak", 4], ["stone", 7], ["iron", 8], ["the safe", 9]] },
    lock: { label: "Lock difficulty", unit: "1–10 (or key only)", range: [1, 10], int: true, tiers: [T("trivial", "Trivial", "anyone can open it"), T("easy", "Easy", "a little patience"), T("normal", "Normal", "a proper lock"), T("hard", "Hard", "a good pick helps"), T("master", "Master", "a master's lock")],
      anchors: [["Trivial", 1], ["Easy", 3], ["Normal", 5], ["Hard", 7], ["Master", 9]] },
    sentience: { label: "Sentience", unit: "0–5", range: [0, 5], int: true, tiers: [T("mindless", "Mindless", "a slime, a construct"), T("instinct", "Instinct", "worms, bugs"), T("animal", "Animal", "Biscuit, the cats"), T("clever", "Clever", "a crow, a gremlin"), T("sapient", "Sapient", "the family, villagers"), T("wise", "Wise", "a wizard, an old spirit")],
      anchors: [["the worms", 1], ["Biscuit", 2], ["the family", 4]] },
    temperament: { label: "Temperament slider", unit: "0–100", range: [0, 100], tiers: [T("t0", "0", "the left end"), T("t25", "25", "leaning left"), T("t50", "50", "in the middle"), T("t75", "75", "leaning right"), T("t100", "100", "the right end")],
      anchors: [["the cats' shyness", 75]] },
    sight: { label: "Sight", unit: "px (with a cone in degrees)", range: [0, 400], tiers: [T("short", "Short", "sees only what's close"), T("normal", "Normal", "across a room"), T("keen", "Keen", "across the yard"), T("uncanny", "Uncanny", "nothing gets past")],
      anchors: [] },
    hearing: { label: "Hearing", unit: "the quietest dB noticed", range: [-40, 0], tiers: [T("keen", "Keen", "hears a pin drop"), T("normal", "Normal", "hears a whack"), T("dull", "Dull", "hears a door"), T("deaf", "Deaf", "thunder, maybe")],
      anchors: [] },
    noise: { label: "Noise", unit: "dB at the source", range: [-40, 0], tiers: [T("silent", "Silent", "nobody notices"), T("quiet", "Quiet", "the next room won't hear"), T("normal", "Normal", "a whack, a door"), T("loud", "Loud", "thunder, a howl"), T("deafening", "Deafening", "wakes the house")],
      anchors: [["a whack", -22], ["a door", -20], ["the bell", -16], ["thunder", -9]] },
    aiCost: { label: "AI cost", unit: "US $ a job", range: [0, 50], tiers: [T("cent", "Under 1 ¢", "free in practice"), T("cents", "Cents", "a few cents"), T("dime", "A dime or so", "a small job"), T("asks", "Asks first", "over $0.50: the confirm (O3)"), T("dollar", "A dollar or more", "asks first; counts against the caps")],
      anchors: [["a tag suggestion", 0.001], ["a T-pose from words", 0.03]] },
    // ---- the gear stats on the bands (GEAR-CATALOGUE §5: the scales READ the bands, unchanged)
    weaponDamage: { label: "Weapon damage (the gear stat)", unit: "item points (a light hit ≈ × 8 HP)", range: [0, 10], tiers: [T("B0", "B0", "start"), T("B1", "B1", "early"), T("B2", "B2", "early-mid"), T("B3", "B3", "mid (gated)"), T("B4", "B4", "late (gated)"), T("B5", "B5", "story (gated)")],
      anchors: [["the shovel", 1], ["the club", 2], ["the bow", 3], ["Dawnbringer", 4]] },
    crit: { label: "Critical chance", unit: "0–1 (a crit hits × 1.5)", range: [0, 0.15], tiers: [T("B0", "B0", "start"), T("B1", "B1", "early"), T("B2", "B2", "early-mid"), T("B3", "B3", "mid"), T("B4", "B4", "late"), T("B5", "B5", "story")],
      anchors: [["the club", 0.03], ["Dawnbringer", 0.06], ["the bow", 0.08]] },
    value: { label: "Value", unit: "gold", range: [0, 1e9], tiers: [T("B0", "B0", "pocket money"), T("B1", "B1", "a good find"), T("B2", "B2", "a prize"), T("B3", "B3", "a fortune (gated)"), T("B4", "B4", "a treasure (gated)"), T("B5", "B5", "priceless")],
      anchors: [["the club", 3], ["the bow", 30], ["Dawnbringer", 120]] },
  };
  // the temperament sliders' own anchors (§29.3): their names at 0, 25, 50, 75 and 100
  const SLIDERS = {
    aggression: ["placid", "wary", "testy", "hostile", "berserk"], friendly: ["vicious", "mean", "neutral", "kind", "friendly"],
    bravery: ["terrified", "timid", "steady", "bold", "fearless"], curiosity: ["incurious", "aloof", "interested", "curious", "nosy"],
    territoriality: ["roamer", "easygoing", "watchful", "guarding", "fierce guard"], loyalty: ["fickle", "wavering", "steady", "loyal", "devoted"],
    pack: ["solo", "loner", "either", "social", "pack"], tameable: ["wild", "skittish", "wary", "tameable", "tame"],
  };
  const DAMAGE_TYPES = ["blunt", "sharp", "pierce", "fire", "frost", "storm", "water", "magic", "shadow", "light", "explosive"];

  // ============================================================================================== the default preset
  // Every number the scales own ("pip-scales", pip-default). assets/scales/pip-default.json holds the same numbers (a test
  // keeps them equal); assets/scales/active.json names the preset the game and the suite use.
  const DEFAULT = {
    format: "pip-scales", v: 1, id: "pip-default", name: "Pip's Homestead (the default)", rev: 2,
    notes: "C34: today's numbers mapped onto the scales with no gameplay change (decision O54). Rev 2, the owner's review of the mismatch report: B0, B3 and B4's rows follow their damage; the weapons fitted to their rows (docs/scales-weapon-fit.md); Dawnbringer's finisher kept at 85.",
    jab: 10,
    tiers: {
      level: [3, 7, 12, 18, 24], hp: [10, 40, 120, 400, 1500], damage: [5, 15, 30, 60, 150], armor: [0, 2, 4, 7], resist: [-1, 0, 3],
      speed: [0, 15, 35, 60, 85, 120, 180], reach: [10, 20, 30, 90, 220], size: [11, 27, 56, 112, 225], weight: [2, 15, 60, 200, 800],
      strength: [2, 4, 6, 8], stamina: [50, 100, 200], mana: [25, 50, 150], cost: [5, 10, 20, 35], time: [50, 120, 250, 500],
      danger: [0, 1, 2, 3, 4, 5], toughness: [1, 2, 3, 5, 7, 9], lock: [2, 4, 6, 8], sentience: [0, 1, 2, 3, 4], temperament: [12.5, 37.5, 62.5, 87.5],
      sight: [60, 140, 240], hearing: [-30, -22, -14], noise: [-34, -24, -14, -6], aiCost: [0.01, 0.09, 0.5, 1],
      weaponDamage: [2, 3, 4, 6, 8], crit: [0.03, 0.05, 0.08, 0.1, 0.12], value: [10, 40, 120, 300, 600],
    },
    // the damage formula (§23.3): power × 10 × strength × crit × the type multiplier × armour
    formula: { strengthBase: 3, strengthPer: 0.04, crit: 1.5, resist: { "-2": 1.6, "-1": 1.3, "0": 1, "1": 0.75, "2": 0.5, "3": 0.3 }, armourPer: 0.06, armourFloor: 0.4, physical: ["blunt", "sharp", "pierce"] },
    // the level curves: HP × hpGrowth^(level − 1), damage × dmgGrowth^(level − 1), armour + 1 every armourEvery levels (to
    // the band's cap); XP = xpBase × xpPer^danger
    level: { hpGrowth: 1.1, dmgGrowth: 1.07, armourEvery: 5, xpBase: 10, xpPer: 2 },
    // a band's weapon on the hit scale: its mid power on the light chain, in HP (the target table's rows). B0, B3 and B4
    // follow the band's own weapon damage × g3Power × jab (the owner's C34 review: 8–16, 32–48, 48–64); B2 and B5 keep
    // their wider rows (a set's multiplier may lift a weapon past damage × 8)
    weaponBands: { B0: [8, 16], B1: [16, 24], B2: [24, 36], B3: [32, 48], B4: [48, 64], B5: [50, 100] },
    // the danger envelopes (§23.3, §29.3): HP, a hit's damage, damage per second against Pip, top speed (px/s), reach (px),
    // and the levels it belongs to
    danger: [
      { hp: [1, 20], hit: [0, 0], dps: [0, 0], speed: 120, reach: 10, level: [1, 30] },
      { hp: [21, 60], hit: [1, 10], dps: [0, 4], speed: 100, reach: 20, level: [1, 7] },
      { hp: [61, 120], hit: [5, 20], dps: [2, 8], speed: 100, reach: 30, level: [4, 12] },
      { hp: [121, 250], hit: [10, 30], dps: [5, 15], speed: 150, reach: 90, level: [13, 18] },
      { hp: [251, 500], hit: [20, 50], dps: [10, 25], speed: 180, reach: 220, level: [19, 24] },
      { hp: [501, 1200], hit: [30, 90], dps: [20, 40], speed: 220, reach: 300, level: [25, 30] },
      { hp: [1201, 5000], hit: [50, 150], dps: [30, 80], speed: 300, reach: 400, level: [25, 30] },
    ],
    // hits to kill: the target table (§23.3, "—" = null: out of band, flagged when designed into)
    target: {
      B0: [[1, 2], [4, 6], [8, 12], null, null, null], B1: [[1, 1], [3, 4], [5, 8], [10, 16], null, null], B2: [[1, 1], [2, 3], [4, 5], [7, 10], [14, 20], null],
      B3: [[1, 1], [1, 2], [3, 4], [5, 7], [10, 14], [24, 34]], B4: [[1, 1], [1, 1], [2, 3], [3, 5], [5, 10], [12, 24]], B5: [[1, 1], [1, 1], [2, 3], [3, 5], [5, 10], [12, 24]],
    },
    // the time to kill: the light chain's first hit lands after `startup` s, each next one `interval` s later
    ttk: { startup: 0.12, interval: 0.4 },
    // the escape rule: faster than Pip's run AND melee reach or more → allowed only at danger ≥ minDanger with a tell
    escape: { pipRun: 100, minDanger: 3, tellMs: 250 },
    // the size classes' defaults: HP ×, weight × of a medium's, reach +px; the hurtbox from the height
    size: { hp: [0.2, 0.5, 1, 2.5, 6, 15], weight: [0.05, 0.3, 1, 4, 15, 60], reach: [-4, -2, 0, 6, 14, 30], mediumWeight: 50, hurtW: 0.5, hurtD: 0.35 },
    // the least damage that counts per toughness 0–10 (10: only `explosive` or a named tag: null)
    thresholds: [0, 0, 5, 10, 25, 40, 60, 90, 140, 220, null], chip: 0.9,
    // strength and weight: carry ≤ strength × carry wt; push / drag ≤ strength × push wt
    strength: { carry: 20, push: 70 },
    // noise and hearing: −6 dB per doubling of distance past `ref` px
    noise: { ref: 32, perDouble: -6 },
    // the bands (GEAR-CATALOGUE §5, shared/village-gear.js BANDS: read, unchanged; a test keeps them equal)
    bands: {
      B0: { stage: "start", armor: [0, 1], other: [0, 1], damage: [1, 2], crit: 0.03, extras: 1, value: [1, 10] },
      B1: { stage: "early", armor: [1, 3], other: [1, 2], damage: [2, 3], crit: 0.05, extras: 2, value: [8, 40] },
      B2: { stage: "early-mid", armor: [3, 4], other: [2, 3], damage: [3, 4], crit: 0.08, extras: 3, value: [30, 120] },
      B3: { stage: "mid", armor: [4, 6], other: [3, 4], damage: [4, 6], crit: 0.1, extras: 4, value: [100, 300] },
      B4: { stage: "late", armor: [6, 8], other: [4, 5], damage: [6, 8], crit: 0.12, extras: 5, value: [250, 600] },
      B5: { stage: "story", armor: [8, 10], other: [5, 6], damage: [8, 10], crit: 0.15, extras: 9, value: [600, 1e9] },
    },
    gateBand: 3, gateDanger: 3, gate: "highmere",
    // the G3 rule (shared/village-attacks.js): a set's move power = its multiplier × the weapon's damage × g3Power
    g3Power: 0.8,
  };

  // ============================================================================================== the preset in use
  let P = clone(DEFAULT);
  function merge(a, b) {
    if (!isObj(b)) return b === undefined ? a : clone(b);
    const o = isObj(a) ? { ...a } : {};
    for (const [k, v] of Object.entries(b)) o[k] = isObj(v) && isObj(a?.[k]) ? merge(a[k], v) : v === undefined ? a?.[k] : clone(v);
    return o;
  }
  // a preset over the default (missing numbers keep the default's: a preset may hold only what it changes)
  function normalise(p) {
    const o = merge(clone(DEFAULT), isObj(p) ? p : {});
    o.format = "pip-scales"; o.v = 1; delete o.version;
    for (const q of Object.keys(DEFAULT.tiers)) { const b = o.tiers[q]; if (!Array.isArray(b) || b.length !== DEFAULT.tiers[q].length || b.some((x) => typeof x !== "number" || !Number.isFinite(x))) o.tiers[q] = clone(DEFAULT.tiers[q]); }
    if (!Array.isArray(o.danger) || o.danger.length !== 7) o.danger = clone(DEFAULT.danger);
    if (!Array.isArray(o.thresholds) || o.thresholds.length !== 11) o.thresholds = clone(DEFAULT.thresholds);
    return o;
  }
  function use(p) { P = normalise(p); S.preset = P; return P; }

  // ============================================================================================== tiers
  const boundsOf = (q) => P.tiers[q] ?? DEFAULT.tiers[q] ?? [];
  const tiersOf = (q) => (Q[q]?.derive ? Q[Q[q].derive].tiers : Q[q]?.tiers) ?? [];
  function tierOf(q, v) {
    const d = Q[q]; if (!d) return null;
    if (d.derive) { const t = tierOf(d.derive, +v * P.jab); return t && { ...t, q, lo: t.lo / P.jab, hi: t.hi / P.jab, v }; }
    let i;
    if (d.cats) { i = typeof v === "number" ? v : d.cats.indexOf(String(v)); if (i < 0) return null; const t = d.tiers[i]; return t && { ...t, q, i, lo: i, hi: i, v }; }
    if (q === "resist" && (v === "immune" || v === INF)) i = d.tiers.length - 1;
    else { const b = boundsOf(q), x = +v; if (!Number.isFinite(x)) return null; i = 0; while (i < b.length && x > b[i] + 1e-9) i++; }
    const b = boundsOf(q), t = d.tiers[i];
    return { ...t, q, i, lo: i ? b[i - 1] : d.range[0], hi: i < b.length ? b[i] : d.range[1], v };
  }
  const label = (q, v) => tierOf(q, v)?.label ?? "";
  // a tier's [lo, hi] (lo exclusive, except the first tier's, which is the range's start)
  function range(q, id) {
    const d = Q[q]; if (!d) return null;
    if (d.derive) { const r = range(d.derive, id); return r && [r[0] / P.jab, r[1] / P.jab]; }
    const L = tiersOf(q), i = L.findIndex((t) => t.id === id || t.label === id); if (i < 0) return null;
    if (d.cats) return [i, i];
    const b = boundsOf(q); return [i ? b[i - 1] : d.range[0], i < b.length ? b[i] : d.range[1]];
  }
  const onRange = (q, v) => { const d = Q[q]; if (!d?.range) return true; return +v >= d.range[0] - 1e-9 && +v <= d.range[1] + 1e-9; };
  function onScale(q, v) {
    const d = Q[q]; if (!d) return { ok: false, tier: null, msg: `"${q}" isn't a scale` };
    if (d.cats) { const t = tierOf(q, v); return t ? { ok: true, tier: t, msg: "" } : { ok: false, tier: null, msg: `"${v}" isn't one of ${d.cats.join(", ")}` }; }
    if (q === "resist" && v === "immune") return { ok: true, tier: tierOf(q, v), msg: "" };
    const x = +v; if (!Number.isFinite(x)) return { ok: false, tier: null, msg: "not a number" };
    if (!onRange(q, x)) return { ok: false, tier: tierOf(q, x), msg: `${fmt(q, x)} is outside the scale's ${fmt(q, d.range[0])}–${fmt(q, d.range[1])}` };
    if (d.int && abs(x - round(x)) > 1e-9) return { ok: false, tier: tierOf(q, x), msg: "a whole number on this scale" };
    return { ok: true, tier: tierOf(q, x), msg: "" };
  }
  function fmt(q, v) {
    if (v === INF) return "∞"; if (v == null) return "–";
    if (q === "time") return `${round(v)} ms (${round(v / (1000 / 60))} f)`;
    if (q === "aiCost") return v < 0.01 ? `${r2(v * 100)} ¢` : `$${v.toFixed(2)}`;
    if (q === "crit") return `${round(v * 100)} %`;
    if (q === "noise" || q === "hearing") return `${v} dB`;
    if (q === "value" && v >= 1e9) return "priceless";
    return String(r2(v));
  }
  const frames = (ms) => round(ms / (1000 / 60));

  // ============================================================================================== the formulas
  const F = () => P.formula;
  const typeMult = (lvl) => (lvl === "immune" ? 0 : F().resist[String(max(-2, min(3, round(+lvl || 0))))] ?? 1);
  // a hit: { power | damage, strength, crit (true for a crit roll), types: [...], mix: "split" }
  // a target: { armor, resist: { type: level | "immune" }, immune: [types], weak: { type: −1 | −2 } }
  function damageInfo(hit = {}, target = {}) {
    const f = F(), power = hit.power != null ? +hit.power : hit.damage != null ? +hit.damage / P.jab : 1, base = power * P.jab;
    const sb = 1 + ((hit.strength ?? f.strengthBase) - f.strengthBase) * f.strengthPer, cm = hit.crit === true ? f.crit : 1;
    const types = hit.types?.length ? hit.types : ["blunt"], arm = max(0, +target.armor || 0);
    const per = types.map((t) => {
      const lvl = (target.immune ?? []).includes(t) ? "immune" : target.resist?.[t] ?? (target.weak?.[t] != null ? -abs(target.weak[t]) : 0);
      const am = f.physical.includes(t) ? max(f.armourFloor, 1 - f.armourPer * arm) : 1;
      return { type: t, level: lvl, mult: typeMult(lvl), armour: am, k: typeMult(lvl) * am };
    });
    const best = per.reduce((b, x) => (x.k > b.k ? x : b), per[0]);
    const k = hit.mix === "split" ? per.reduce((s, x) => s + x.k, 0) / per.length : best.k;
    return { damage: r2(base * sb * cm * k), base: r2(base), strength: r2(sb), crit: cm, k: r2(k), by: hit.mix === "split" ? "split" : best.type, per };
  }
  const damage = (hit, target) => damageInfo(hit, target).damage;
  const hitsToKill = (hp, dmg) => (+dmg > 0 ? max(1, ceil(+hp / +dmg - 1e-9)) : INF);
  const ttk = (hits, o = {}) => (hits === INF ? INF : r2((o.startup ?? P.ttk.startup) + (max(1, hits) - 1) * (o.interval ?? P.ttk.interval)));
  const threshold = (t) => { const i = max(0, min(10, round(+t || 0))); return P.thresholds[i]; };
  // a hit against a toughness: "breaks" (it counts), "chips" (within the chip ratio of counting), "deflects", or "explosive"
  // (only explosives or a named tag reach it)
  function breakVerdict(dmg, t, tags = []) {
    const thr = threshold(t);
    if (thr == null) return tags.includes("explosive") ? "breaks" : "explosive";
    return dmg >= thr ? "breaks" : dmg >= thr * P.chip ? "chips" : "deflects";
  }
  function levelCurve(base, what = "hp", n = 30) {
    const L = P.level, out = [];
    for (let l = 1; l <= n; l++) out.push(what === "hp" ? r2(base * pow(L.hpGrowth, l - 1)) : what === "damage" ? r2(base * pow(L.dmgGrowth, l - 1)) : what === "armor" ? min(base + Math.floor((l - 1) / L.armourEvery), (P.bands[bandOfLevel(l)]?.armor ?? [0, 10])[1]) : base);
    return out;
  }
  const bandOfLevel = (l) => "B" + (tierOf("level", l)?.i ?? 0);
  const xpOf = (danger) => P.level.xpBase * pow(P.level.xpPer, max(0, +danger || 0));
  function sizeDefaults(cls) {
    const i = typeof cls === "number" ? (tierOf("size", cls)?.i ?? 2) : Q.size.tiers.findIndex((t) => t.id === cls), s = P.size;
    if (i < 0) return null;
    const h = typeof cls === "number" ? cls : (() => { const r = range("size", Q.size.tiers[i].id); return r[1] === Q.size.range[1] ? r[0] * 1.5 : (r[0] + r[1]) / 2; })();
    return { class: Q.size.tiers[i].id, hp: s.hp[i], weight: r2(s.weight[i] * s.mediumWeight), reach: s.reach[i], hurtbox: { h: round(h), w: round(h * s.hurtW), d: round(h * s.hurtD) } };
  }
  const canCarry = (strength, wt) => +wt <= +strength * P.strength.carry;
  const canPush = (strength, wt) => +wt <= +strength * P.strength.push;
  // a sound's dB at a distance (the source's dB, −6 dB a doubling past ref px) against a listener's hearing threshold
  const dbAt = (db, px) => r2(+db + (px > P.noise.ref ? P.noise.perDouble * Math.log2(px / P.noise.ref) : 0));
  const heard = (db, px, listener = -22) => dbAt(db, px) >= (typeof listener === "number" ? listener : range("hearing", listener)?.[1] ?? -22);
  // the escape rule (§23.3): can Pip simply outrun it?
  function escape(speed, reach, danger = 0, tellMs = 0) {
    const e = P.escape, fast = +speed > e.pipRun, reachy = +reach > boundsOf("reach")[0];
    if (!(fast && reachy)) return { verdict: "outrun", ok: true, msg: "Pip can outrun it" };
    const ok = +danger >= e.minDanger && +tellMs >= e.tellMs;
    return { verdict: ok ? "telegraph" : "flag", ok, msg: ok ? `faster than Pip's run with reach: fine at danger ${danger} with a ${tellMs} ms tell` : `faster than Pip's run (${e.pipRun}) with reach: allowed only at danger ≥ ${e.minDanger} with a tell of ≥ ${e.tellMs} ms before each lunge` };
  }
  // the G3 weapon's move power (shared/village-attacks.js item()): the set's multiplier × the weapon's damage × 0.8
  const g3Power = (mult, weaponDamage) => r2(mult * (weaponDamage || 2) * P.g3Power);

  // ============================================================================================== envelopes
  function envelope(kind, tier) {
    if (kind === "danger") { const i = typeof tier === "number" ? tier : Q.danger.tiers.findIndex((t) => t.id === tier); const e = P.danger[i]; return e ? { tier: i, label: Q.danger.tiers[i].label, ...clone(e), xp: xpOf(i), gated: i >= P.gateDanger } : null; }
    if (kind === "band") { const b = typeof tier === "number" ? "B" + tier : String(tier); const g = P.bands[b]; if (!g) return null; return { band: b, ...clone(g), weapon: clone(P.weaponBands[b]), level: range("level", Q.level.tiers[+b.slice(1)].id), gated: +b.slice(1) >= P.gateBand }; }
    if (kind === "size") return sizeDefaults(tier);
    if (kind === "toughness") return { toughness: +tier, threshold: threshold(tier), tier: tierOf("toughness", tier) };
    return null;
  }

  // ============================================================================================== the matrices
  const BANDS = ["B0", "B1", "B2", "B3", "B4", "B5"], DANGERS = [0, 1, 2, 3, 4, 5];
  // hits to kill each danger tier's toughest (its HP envelope's top) with the band's light chain (its damage range)
  function ttkMatrix() {
    const rows = BANDS.map((b) => {
      const [lo, hi] = P.weaponBands[b];
      return { band: b, dmg: [lo, hi], cells: DANGERS.map((d) => {
        const H = P.danger[d].hp[1], hits = [hitsToKill(H, hi), hitsToKill(H, lo)], tgt = P.target[b]?.[d] ?? null;
        const verdict = !tgt ? "out" : hits[1] >= tgt[0] && hits[0] <= tgt[1] ? "ok" : abs(hits[0] - tgt[0]) <= 1 && abs(hits[1] - tgt[1]) <= 1 ? "near" : "off";
        return { danger: d, hp: P.danger[d].hp, hits, secs: [ttk(hits[0]), ttk(hits[1])], target: tgt, verdict };
      }) };
    });
    return { bands: BANDS, dangers: DANGERS, rows };
  }
  // today's moves (damage = power × 10; the pound from §23.3); a caller may pass its own [{ id, label, damage, tags }]
  const MOVES = [
    { id: "jab", label: "A jab", damage: 10 }, { id: "cross", label: "A cross", damage: 12 }, { id: "c_swing", label: "The club's swing", damage: 16 },
    { id: "kick", label: "A kick", damage: 19 }, { id: "pound", label: "A ground pound", damage: 24, tags: ["pound"] }, { id: "c_smash", label: "The club's smash", damage: 28 },
    { id: "bow", label: "A full-draw arrow", damage: 30 }, { id: "swordSlash1", label: "Dawnbringer's slash", damage: 50 }, { id: "swordSlash3", label: "Dawnbringer's finisher", damage: 85 },
    { id: "keg", label: "A powder keg (later)", damage: 200, tags: ["explosive"] },
  ];
  function breakMatrix(moves = MOVES) {
    const ts = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    return { toughness: ts, thresholds: ts.map(threshold), rows: moves.map((m) => ({ ...m, cells: ts.map((t) => ({ t, verdict: breakVerdict(m.damage, t, m.tags ?? []) })) })) };
  }
  function escapeMatrix(speeds = [35, 50, 85, 100, 120, 150, 180, 240], reaches = [8, 16, 25, 60, 150]) {
    return { speeds, reaches, rows: speeds.map((s) => ({ speed: s, tier: label("speed", s), cells: reaches.map((r) => ({ reach: r, ...escape(s, r, 0, 0) })) })) };
  }

  // ============================================================================================== meaning in context
  const MID = (b) => { const w = P.weaponBands[b]; return (w[0] + w[1]) / 2; };
  function meaning(q, v, ctx = {}) {
    const t = tierOf(q, v); if (!t) return "";
    const n = +v;
    switch (q) {
      case "hp": { const b = ctx.band ?? "B1"; return `≈ ${r2(n / P.jab)} jabs · ≈ ${hitsToKill(n, MID(b))} hits for a ${b} sword`; }
      case "damage": case "power": {
        const dmg = q === "power" ? n * P.jab : n, tb = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((k) => breakVerdict(dmg, k) === "breaks").pop();
        return `${r2(dmg / P.jab)}× a jab · a danger-1 creature in ${hitsToKill(P.danger[1].hp[1], dmg)} hits · breaks toughness ≤ ${tb ?? 0}`;
      }
      case "armor": return n > 0 ? `physical hits × ${r2(max(F().armourFloor, 1 - F().armourPer * n))}` : "takes every hit in full";
      case "resist": return v === "immune" ? "takes none of it" : `that type's hits × ${typeMult(n)}`;
      case "speed": return n > P.escape.pipRun ? "faster than Pip's run: he can't outrun it" : n > 50 ? "between Pip's walk and his run" : n > 0 ? "slower than Pip's walk" : "doesn't move";
      case "reach": return `${t.label.toLowerCase()} reach · ${r2(n / 45)}× Pip's height`;
      case "size": { const s = sizeDefaults(n); return `${r2(n / 45)}× Pip · HP × ${s.hp}, about ${s.weight} wt`; }
      case "weight": { const s = ctx.strength ?? 3; return canCarry(s, n) ? (n <= boundsOf("weight")[0] ? "goes in the satchel" : "Pip can carry this") : canPush(s, n) ? "too heavy to carry: Pip can push it" : "it won't budge for Pip"; }
      case "strength": return `carries ${n * P.strength.carry} wt, pushes ${n * P.strength.push} wt · hits × ${r2(1 + (n - F().strengthBase) * F().strengthPer)}`;
      case "cost": return n > 0 ? `Pip does it ${Math.floor((ctx.pool ?? 100) / n)} times from full` : "free";
      case "stamina": case "mana": return `${r2(n / (q === "mana" ? 50 : 100))}× Pip's`;
      case "time": return `${frames(n)} frames at 60 fps`;
      case "toughness": { const thr = threshold(n); if (thr == null) return "only explosives or a named tag"; const by = MOVES.find((m) => m.damage >= thr && !m.tags?.includes("explosive")); return thr <= 10 ? `breaks with a jab (threshold ${thr})` : `needs ${by ? by.label.toLowerCase() : "more than Pip has"} (threshold ${thr})`; }
      case "lock": return `the ${t.label} preset`;
      case "danger": return n >= P.gateDanger ? `gated (${P.gate}) · XP ${xpOf(n)}` : `before Highmere · XP ${xpOf(n)}`;
      case "weaponDamage": { const hit = g3Power(1, n) * P.jab; return `a light hit ≈ ${r2(hit)} HP · ≈ ${hitsToKill(P.danger[1].hp[1], hit)} hits for a danger-1 creature`; }
      case "crit": return n > 0 ? `1 hit in ${round(1 / n)} is a crit (× ${F().crit})` : "never crits";
      case "value": return `band ${t.label}'s price`;
      case "noise": return heard(n, 96, -22) ? "heard in the next room" : heard(n, 32, -22) ? "heard close by" : "hardly heard";
      case "temperament": { const L = SLIDERS[ctx.slider]; return L ? L[t.i] : t.meaning; }
      case "aiCost": return t.meaning;
      default: return t.meaning ?? "";
    }
  }

  // ============================================================================================== the checks
  // check(kind, doc) → [{ level: "error" | "warn" | "info", path, msg, fit }] (fit: a value inside the envelope)
  const iss = (out, level, path, msg, fit) => { out.push({ level, path, msg, ...(fit !== undefined ? { fit } : {}) }); };
  function check(kind, doc = {}) {
    const out = [], s = doc.stats ?? doc;
    if (kind === "gear" || kind === "item") {
      const b = P.bands[doc.band]; if (kind === "gear" && !b) { iss(out, "error", "band", `"${doc.band}" isn't a band (B0–B5)`); return out; }
      if (b) {
        const armorSlot = doc.slot === "body" || doc.slot === "armor", capA = armorSlot ? b.armor[1] : b.other[1];
        if ((s.armor ?? 0) > capA) iss(out, "warn", "stats.armor", `armour ${s.armor} is past band ${doc.band}'s ${capA} for the ${doc.slot} slot`, capA);
        if ((s.damage ?? 0) > b.damage[1]) iss(out, "warn", "stats.damage", `damage ${s.damage} is past band ${doc.band}'s ${b.damage[1]}`, b.damage[1]);
        if ((s.crit ?? 0) > b.crit) iss(out, "warn", "stats.crit", `crit ${s.crit} is past band ${doc.band}'s ${b.crit}`, b.crit);
        if (doc.value != null && doc.value !== 0 && (doc.value < b.value[0] || doc.value > b.value[1])) iss(out, "info", "value", `${doc.value} gold is outside band ${doc.band}'s ${b.value[0]}–${fmt("value", b.value[1])}`, max(b.value[0], min(b.value[1], doc.value)));
        if (+doc.band.slice(1) >= P.gateBand && !doc.gate && doc.src !== "story") iss(out, "warn", "band", `${doc.band} is past Highmere: it needs a gate ("${P.gate}")`);
      }
      if (doc.rarity != null && !Q.rarity.cats.includes(doc.rarity)) iss(out, "error", "rarity", `"${doc.rarity}" isn't a rarity`);
      for (const [k, v] of Object.entries(s.resist ?? {})) if (v !== "immune" && !onRange("resist", v)) iss(out, "warn", "stats.resist." + k, `resistance ${v} is outside −2 … +3`, max(-2, min(3, v)));
      return out;
    }
    if (kind === "lock") {
      const d = doc.difficulty;
      if (d == null || d === "unpickable") return out;
      const r = onScale("lock", d); if (!r.ok) iss(out, "warn", "difficulty", r.msg, max(1, min(10, round(+d) || 1)));
      return out;
    }
    if (kind === "move") {
      const pw = doc.power ?? doc.pow; if (pw != null && !onRange("power", pw)) iss(out, "warn", "power", `power ${pw} is outside 0–15 jabs`, max(0, min(15, pw)));
      if (doc.reach != null && !onRange("reach", doc.reach)) iss(out, "warn", "reach", `reach ${doc.reach} px is outside 0–400`, max(0, min(400, doc.reach)));
      if (doc.cost != null && !onRange("cost", doc.cost)) iss(out, "warn", "cost", `cost ${doc.cost} is outside 0–100`, max(0, min(100, doc.cost)));
      if (doc.cost > boundsOf("cost")[3]) iss(out, "info", "cost", `cost ${doc.cost} is draining: one is a lot`);
      if (doc.time != null && !onRange("time", doc.time)) iss(out, "warn", "time", `${doc.time} ms is outside 0–10 000`, max(0, min(10000, doc.time)));
      return out;
    }
    if (kind === "creature" || kind === "profile") {
      const d = doc.danger ?? 0, e = P.danger[d]; if (!e) { iss(out, "error", "danger", `danger ${d} isn't a tier (0–6)`); return out; }
      const inR = (v, r) => v >= r[0] && v <= r[1], fitR = (v, r) => max(r[0], min(r[1], v));
      if (doc.hp != null && !inR(doc.hp, e.hp)) iss(out, "warn", "hp", `HP ${doc.hp} is outside danger ${d}'s ${e.hp[0]}–${e.hp[1]}`, fitR(doc.hp, e.hp));
      if (doc.hit != null && !inR(doc.hit, e.hit)) iss(out, "warn", "hit", `a hit of ${doc.hit} is outside danger ${d}'s ${e.hit[0]}–${e.hit[1]}`, fitR(doc.hit, e.hit));
      if (doc.dps != null && !inR(doc.dps, e.dps)) iss(out, "warn", "dps", `${doc.dps} damage a second against Pip is outside danger ${d}'s ${e.dps[0]}–${e.dps[1]}`, fitR(doc.dps, e.dps));
      const sp = doc.speed?.run ?? doc.speed?.walk ?? doc.speed; if (typeof sp === "number" && sp > e.speed) iss(out, "warn", "speed", `${sp} px/s is past danger ${d}'s ${e.speed}`, e.speed);
      if (doc.reach != null && doc.reach > e.reach) iss(out, "warn", "reach", `reach ${doc.reach} px is past danger ${d}'s ${e.reach}`, e.reach);
      if (doc.level != null && !inR(doc.level, e.level)) iss(out, "info", "level", `level ${doc.level} is outside danger ${d}'s ${e.level[0]}–${e.level[1]}`, fitR(doc.level, e.level));
      if (d >= P.gateDanger && !doc.gate) iss(out, "warn", "gate", `danger ${d} is past Highmere: it needs a gate ("${P.gate}")`);
      if (doc.hostile !== false && typeof sp === "number" && doc.reach != null) { const x = escape(sp, doc.reach, d, doc.tellMs ?? 0); if (!x.ok) iss(out, "warn", "speed", x.msg); }
      return out;
    }
    if (kind === "breakable") {
      const t = doc.toughness; if (t != null && !onScale("toughness", t).ok) iss(out, "warn", "toughness", `toughness ${t} isn't 0–10`, max(0, min(10, round(+t) || 0)));
      if (doc.hp != null && !onRange("hp", doc.hp)) iss(out, "warn", "hp", `HP ${doc.hp} is outside 1–5000`, max(1, min(5000, doc.hp)));
      if (doc.threshold != null && t != null && threshold(t) != null && doc.threshold !== threshold(t)) iss(out, "info", "threshold", `its own threshold ${doc.threshold} differs from toughness ${t}'s ${threshold(t)}`);
      return out;
    }
    if (Q[kind]) { const r = onScale(kind, doc.value ?? doc); if (!r.ok) iss(out, "warn", kind, r.msg); return out; }
    iss(out, "error", "kind", `"${kind}" isn't something the scales check`);
    return out;
  }

  // ============================================================================================== for the AI prompts
  function summary() {
    const tl = (q) => { const L = tiersOf(q), b = boundsOf(q); return L.map((t, i) => `${t.label.toLowerCase()} ${i < b.length ? "≤ " + fmt(q, b[i]) : "> " + fmt(q, b[b.length - 1])}`).join(" · "); };
    const tt = ttkMatrix();
    return [
      `PIP'S HOMESTEAD SCALES (preset ${P.id} rev ${P.rev}). Every number you write must land on these scales; off-scale output is rejected.`,
      `Units: HP and damage share one: ${P.jab} = one bare-handed jab (Pip has 100 HP = ten jabs). Damage = power × ${P.jab}. Pixels are the 3D look's (Pip is 45 px tall). Time in ms. Weight in wt (1 wt = an apple).`,
      ...["hp", "damage", "armor", "speed", "reach", "size", "weight", "strength", "cost", "time", "danger", "toughness", "lock", "sentience", "noise"].map((q) => `${Q[q].label} (${Q[q].unit}): ${tl(q)}`),
      `Resistance per damage type −2 … +3 or immune → × ${Object.values(F().resist).join(", ")} (immune × 0). Damage types: ${DAMAGE_TYPES.join(", ")}; armour applies to ${F().physical.join(", ")} only: × (1 − ${F().armourPer} × armour), never below × ${F().armourFloor}.`,
      `Damage dealt = power × ${P.jab} × (1 + (strength − ${F().strengthBase}) × ${F().strengthPer}) × (${F().crit} on a crit) × the best type multiplier × armour.`,
      `Level curves: HP × ${P.level.hpGrowth}^(level − 1); damage × ${P.level.dmgGrowth}^(level − 1); armour +1 every ${P.level.armourEvery} levels; XP = ${P.level.xpBase} × ${P.level.xpPer}^danger.`,
      `Danger envelopes (HP; a hit; damage/s against Pip; top speed px/s; reach px): ${P.danger.map((e, i) => `${i} ${Q.danger.tiers[i].label.toLowerCase()} ${e.hp.join("–")}; ${e.hit.join("–")}; ${e.dps.join("–")}; ≤ ${e.speed}; ≤ ${e.reach}`).join(" | ")}.`,
      `Before Highmere: danger ≤ ${P.gateDanger - 1} and bands B0–B${P.gateBand - 1}; higher needs gate "${P.gate}". Escape rule: faster than ${P.escape.pipRun} px/s with melee reach or more only at danger ≥ ${P.escape.minDanger} with a ≥ ${P.escape.tellMs} ms tell.`,
      `Hits to kill (target, a band's light chain vs a danger tier 0–5): ${tt.rows.map((r) => `${r.band} (${r.dmg.join("–")} HP a hit): ${r.cells.map((c) => (c.target ? c.target.join("–") : "—")).join(", ")}`).join(" | ")}.`,
      `Toughness thresholds (the least damage that counts), 0–10: ${P.thresholds.map((x) => (x == null ? "explosive only" : x)).join(", ")}. A jab (10) breaks toughness ≤ 3.`,
      `Gear bands (armour body/other, weapon damage, crit, value): ${BANDS.map((b) => { const g = P.bands[b]; return `${b} ${g.armor.join("–")}/${g.other.join("–")}, ${g.damage.join("–")}, ≤ ${g.crit}, ${g.value[0]}–${fmt("value", g.value[1])}`; }).join(" | ")}. Rarity: ${Q.rarity.cats.slice(1, 6).join(", ")}.`,
      `Strength: carry ≤ strength × ${P.strength.carry} wt, push ≤ strength × ${P.strength.push} wt. Pip: strength 3, walk 50, run 100, stamina 100, mana 50 (hidden), size 45 px.`,
    ].join("\n");
  }

  // ============================================================================================== the owned constants
  // The numbers this file owns, and where today's copies live (the owned-constants test reads each mirror and checks it
  // still equals the scale's anchor; a new file that hard-codes one of the scales' own tables fails the scan).
  const OWNED = [
    { id: "jab", value: () => P.jab, note: "HP and damage: 10 = one bare-handed jab (O54)" },
    { id: "pip.hpMax", value: () => 100, mirror: "engine/controller.js STATS.hpMax", read: (g) => g.Pip.Controller.STATS.hpMax },
    { id: "pip.mpMax", value: () => 50, mirror: "engine/controller.js STATS.mpMax", read: (g) => g.Pip.Controller.STATS.mpMax },
    { id: "pip.staminaMax", value: () => 100, mirror: "engine/controller.js STATS.staminaMax", read: (g) => g.Pip.Controller.STATS.staminaMax },
    { id: "pip.walk", value: () => 50, mirror: "engine/controller.js STATS.walkSpeed", read: (g) => g.Pip.Controller.STATS.walkSpeed },
    { id: "pip.run", value: () => P.escape.pipRun, mirror: "engine/controller.js STATS.walkSpeed × runMult", read: (g) => g.Pip.Controller.STATS.walkSpeed * g.Pip.Controller.STATS.runMult },
    { id: "jab.power", value: () => 1, mirror: "engine/controller.js ATK.jab.pow", read: (g) => g.Pip.Controller.ATK.jab.pow },
    { id: "bands", value: () => JSON.stringify(P.bands), mirror: "shared/village-gear.js BANDS", read: (g) => JSON.stringify(g.Village.GearKit.BANDS) },
    { id: "g3Power", value: () => P.g3Power, mirror: "shared/village-attacks.js item() (h[2] × dmg × 0.8)", read: (g) => { const S = g.Village.Attacks.SETS.slash; const it = g.Village.Attacks.item({ id: "_t", doc: { id: "_t", attack: "slash" }, stats: { damage: 2 } }); return it ? r2(it.stats.power.atk_slash_1 / (S.hit[1][2] * 2)) : null; } },
    { id: "crit", value: () => F().crit, mirror: "shared/village-attacks.js critPower (× 1.5)", read: () => 1.5 },
    { id: "lock.presets", value: () => JSON.stringify(Q.lock.anchors.map((a) => a[1])), mirror: "shared/village-locks.js PRESETS", read: (g) => JSON.stringify(g.Village.Locks.PRESETS.filter((p) => p.d != null).map((p) => p.d)) },
    { id: "rarity", value: () => JSON.stringify(Q.rarity.cats), mirror: "shared/village-gear.js RARITY", read: (g) => JSON.stringify(g.Village.GearKit.RARITY) },
  ];

  const S = {
    VERSION: 1, Q, SLIDERS, DAMAGE_TYPES, DEFAULT, MOVES, BANDS, OWNED, preset: P,
    use, normalise, tierOf, label, range, tiers: tiersOf, bounds: boundsOf, onScale, fmt, frames, meaning,
    damage, damageInfo, typeMult, hitsToKill, ttk, threshold, breakVerdict, levelCurve, bandOfLevel, xpOf, sizeDefaults, canCarry, canPush, dbAt, heard, escape, g3Power,
    envelope, ttkMatrix, breakMatrix, escapeMatrix, check, summary,
  };
  V.Scales = S;
  // the active preset (assets/scales/active.json, bundled into shared/village-scales-data.js)
  if (V.ScalesData?.preset) { try { use(V.ScalesData.preset); } catch (e) { (root.console ?? { warn() {} }).warn("scales: the active preset didn't load", e); } }
})(typeof window !== "undefined" ? window : globalThis);
