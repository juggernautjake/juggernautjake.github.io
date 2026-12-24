// Every item's RPG fields, in one place (the stats standard in tools/treasure-spec.md): rarity, value (gold), slot,
// stats, classAffinity, abilities. The game is growing into an adventure RPG (fighting, abilities, classes), so
// every item carries the same fields from now on, even where they do nothing yet. This file fills them in on the
// items other files define (inventory ITEMS, the wardrobe, the weapons) without touching those files; an item that
// already sets a field keeps its own value. New items should set these fields themselves.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const S = (o) => ({ armor: 0, warmth: 0, speed: 0, stamina: 0, luck: 0, magic: 0, resist: { fire: 0, frost: 0, water: 0, storm: 0, shadow: 0 }, ...o, resist: { fire: 0, frost: 0, water: 0, storm: 0, shadow: 0, ...(o?.resist ?? {}) } });
  const W = (o) => ({ ...S({}), damage: 0, reach: 0, staminaCost: 0, crit: 0, ...o });
  // kind → fields (base kinds: Mom's colour variants "hat~red~twotone" read their base's)
  const STATS = {
    // weapons
    club: { rarity: "common", value: 3, slot: "weapon", stats: W({ damage: 2, reach: 1, staminaCost: 8, crit: 0.03 }), classAffinity: ["warrior"], abilities: [] },
    bow: { rarity: "uncommon", value: 30, slot: "weapon", stats: W({ damage: 3, reach: 6, staminaCost: 10, crit: 0.08 }), classAffinity: ["ranger"], abilities: ["aimedShot"] },
    sword: { rarity: "rare", value: 120, slot: "weapon", stats: W({ damage: 4, reach: 1.3, staminaCost: 30, crit: 0.06, magic: 1, resist: { shadow: 1 } }),   // (the owner: early-game finds are good, not crazy; Dawnbringer can wake up stronger later in the story)
    classAffinity: ["warrior", "cleric"], abilities: ["dawnStrike"] },
    arrow: { rarity: "common", value: 1, slot: null, stats: null },
    // Mom's knits (base pieces; colour variants share these)
    hat: { rarity: "common", value: 6, slot: "head", stats: S({ warmth: 2 }), classAffinity: [] },
    scarf: { rarity: "common", value: 6, slot: "neck", stats: S({ warmth: 2, resist: { frost: 1 } }), classAffinity: [] },
    sweater: { rarity: "common", value: 10, slot: "body", stats: S({ warmth: 4, armor: 1, resist: { frost: 1 } }), classAffinity: [] },
    pants: { rarity: "common", value: 8, slot: "legs", stats: S({ warmth: 2, armor: 1 }), classAffinity: [] },
    mittens: { rarity: "common", value: 5, slot: "hands", stats: S({ warmth: 2 }), classAffinity: [] },
    boots: { rarity: "common", value: 7, slot: "feet", stats: S({ warmth: 2, speed: 1 }), classAffinity: ["ranger"] },
    satchel: { rarity: "common", value: 8, slot: "back", stats: null },
    // Moonsteel
    steelHelm: { rarity: "uncommon", value: 40, slot: "head", stats: S({ armor: 2, resist: { storm: 1 } }), classAffinity: ["warrior", "cleric"] },
    steelMail: { rarity: "uncommon", value: 70, slot: "armor", stats: S({ armor: 3, speed: -1, resist: { storm: 1 } }), classAffinity: ["warrior", "cleric"] },
    // yarn and materials
    yarn: { rarity: "common", value: 2, slot: null, stats: null },
    steelYarn: { rarity: "uncommon", value: 15, slot: null, stats: null },
    bubblegum: { rarity: "uncommon", value: 6, slot: null, stats: null },
    emberthread: { rarity: "epic", value: 60, slot: null, stats: null },
    stick: { rarity: "common", value: 0, slot: null, stats: null },
    feather: { rarity: "common", value: 1, slot: null, stats: null },
    pebble: { rarity: "common", value: 1, slot: null, stats: null },
    // treasure and story
    gold: { rarity: "common", value: 1, slot: null, stats: null },
    shovel: { rarity: "common", value: 5, slot: "weapon", stats: W({ damage: 1, reach: 1, staminaCost: 10 }), classAffinity: [] },
    tmap: { rarity: "uncommon", value: 0, slot: null, stats: null },
    pendant: { rarity: "rare", value: 0, slot: "neck", stats: S({ magic: 1, luck: 1, resist: { shadow: 2 } }), classAffinity: ["mage", "cleric"], abilities: ["emberWard"] },
    letter: { rarity: "rare", value: 0, slot: null, stats: null },
    pipeBriar: { rarity: "rare", value: 40, slot: null, stats: null },
    // food
    apple: { rarity: "common", value: 1, slot: null, stats: null }, pear: { rarity: "common", value: 1, slot: null, stats: null },
    pieSlice: { rarity: "common", value: 3, slot: null, stats: null }, leg: { rarity: "common", value: 3, slot: null, stats: null },
  };
  const FIELDS = ["rarity", "value", "slot", "stats", "classAffinity", "abilities"];
  const base = (kind) => String(kind).split("~")[0];
  // (fill an item table: each known kind gets the fields it doesn't set itself)
  function fill(table) {
    if (!table) return;
    for (const [kind, def] of Object.entries(table)) {
      const st = STATS[base(kind)]; if (!st || !def || typeof def !== "object") continue;
      for (const f of FIELDS) if (def[f] === undefined && st[f] !== undefined) def[f] = st[f];
    }
  }
  // the stats of any kind (a variant, an item no table knows): the standard fields, or defaults
  function of(kind) {
    const k = String(kind), d = V.Inventory?.ITEMS?.[k] ?? V.Inventory?.ITEMS?.[base(k)] ?? {}, st = STATS[base(k)] ?? {};
    const o = {}; for (const f of FIELDS) o[f] = d[f] !== undefined ? d[f] : st[f] !== undefined ? st[f] : f === "rarity" ? "common" : f === "value" ? 0 : null;
    return o;
  }
  function apply() { fill(V.Inventory?.ITEMS); fill(V.Wardrobe?.ITEMS); fill(V.Arms?.WEAPONS); }
  apply();
  V.ItemStats = { STATS, of, apply, FIELDS };
})(typeof window !== "undefined" ? window : globalThis);
