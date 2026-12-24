// Pip's wardrobe: everything he can wear, by slot, so clothes (and later whole armor sets) can be put on and taken
// off at any moment and follow every animation in both styles. A piece of clothing is DATA: which slot it fills and
// how each style draws it. The 3D rig draws gear on the skeleton (so it bends and turns with every pose); the 2D style
// draws a layer per slot from its own art set (art2d) using the same names.
//   Village.Wardrobe.ITEMS[kind] = { name, slot, rig: { hat|neck|back|hands: gearId, swap: { material: material } }, art2d: id, set? }
//   const wr = Village.Wardrobe.create(game) → wr.worn (slot → kind) · wr.wear(kind) · wr.takeOff(slot) · wr.toggle(kind)
//   wr.isWorn(kind) · wr.rigOutfit(extraKind?) → the outfit object for Pip.Rig.render · wr.key(extraKind?) (for frame caches)
//   wr.owned (every piece he has: clothes never take up satchel space; each slot is its own place) · wr.own(kind) · wr.has(kind)
//   wr.forSlot(slot) → the pieces he owns for that slot · wr.cycle(slot) → puts on the next one (or takes it off)
// The satchel (slot "bag") is always on: it's what holds his 16 spaces (inventory.js).
// Adding armor later: register items (e.g. { slot: "head", rig: { hat: "ironHelm" }, art2d: "ironHelm", set: "iron" }),
// register the rig gear (Pip.Rig.Gear.register("hat", "ironHelm", …)) and a 2D drawing under the same art2d id.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const SLOTS = ["head", "neck", "body", "legs", "hands", "feet", "back", "bag"];
  // (creator C12: the slots the gear catalogue adds, GEAR-CATALOGUE §3.1, after the old ones so outfit keys stay the same;
  // each shows in the satchel's Wearing row once he has something for it: shared/village-equip.js)
  const MORE = ["face", "armor", "waist", "offhand", "ring1", "ring2", "trinket"];
  SLOTS.push(...MORE);
  // what Pip wears by default when a slot is empty (his peasant clothes)
  const BASE = { body: "peasant", hair: "messy", neck: "bandana", hat: null, back: null, hands: null, held: null };
  const BASE_ITEMS = {
    hat: { name: "Knitted hat", slot: "head", rig: { hat: "beanie", hair: "tucked" }, art2d: "beanie", from: "Mom" },
    scarf: { name: "Knitted scarf", slot: "neck", rig: { neck: "knitScarf" }, art2d: "knitScarf", from: "Mom" },
    sweater: { name: "Knitted sweater", slot: "body", rig: { swap: { burlap: "knitGreen", burlapDk: "knitGreenDk", roll: "knitWhite" } }, art2d: "sweater", from: "Mom" },
    pants: { name: "Knitted pants", slot: "legs", rig: { swap: { trousers: "knitPurple", cuff: "knitWhite", patch: "knitPurple" } }, art2d: "knitPants", from: "Mom" },
    mittens: { name: "Mittens", slot: "hands", rig: { hands: "mittens" }, art2d: "mittens", from: "Mom" },
    boots: { name: "Felted boots", slot: "feet", rig: { swap: { shoes: "knitBoots" } }, art2d: "feltBoots", from: "Mom" },
    // (only ever in colour variants: "cardigan~red~cream", shared/knit-colors.js; the gear is in art3d/basket-rig.js)
    cardigan: { name: "Knitted cardigan", slot: "body", rig: { body: "knitCardigan" }, art2d: "cardigan~blue~cream", from: "Mom" },
    vest: { name: "Knitted vest", slot: "body", rig: { body: "knitVest" }, art2d: "vest~green~cream", from: "Mom" },
    // his leather satchel, slung over the right shoulder to the left hip: always on (16 spaces)
    satchel: { name: "Leather satchel", slot: "bag", rig: { back: "satchel" }, art2d: "satchel", fixed: true },
  };
  // Mom's collectible knits (shared/knit-colors.js): ITEMS["hat~red~twotone"] is the hat with that variant's colors (its
  // name, its rig gear and material swaps, its 2D art id = the variant itself, which art2d recolors). Built on first use.
  const KN = () => V.Knit, made = {};
  const variantItem = (k) => {
    if (made[k]) return made[k];
    const p = KN()?.parse(k); if (!p || !BASE_ITEMS[p.base]) return V.Equip?.variantItem?.(k);   // (a piece from data in a colour preset, "shirt~flannel": creator C12)
    return (made[k] = { ...BASE_ITEMS[p.base], name: KN().name(k), base: p.base, variant: k, rig: KN().rig(k), art2d: k });
  };
  const ITEMS = typeof Proxy === "function" ? new Proxy(BASE_ITEMS, { get: (t, k) => (typeof k === "string" && !(k in t) && k.includes("~") ? variantItem(k) : t[k]) }) : BASE_ITEMS;
  // the plain old pieces are the variants they always looked like ("hat" → "hat~gold~cream")
  const canon = (k) => (BASE_ITEMS[k]?.from === "Mom" ? KN()?.canon(k) ?? k : k);
  const SLOT_NAMES = { head: "Head", neck: "Neck", body: "Body", legs: "Legs", hands: "Hands", feet: "Feet", back: "Back", bag: "Satchel", face: "Face", armor: "Armour", waist: "Waist", offhand: "Off hand", ring1: "Ring", ring2: "Ring", trinket: "Trinket" };
  function create(game) {
    const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
    // (older saves kept { hat: true, … }: turn that into slots)
    const old = store.get("pip-village-wear", null);
    const worn = store.get("pip-village-outfit", null) ?? (old ? Object.fromEntries(Object.entries(old).filter(([, v]) => v).map(([k]) => [ITEMS[k]?.slot, k]).filter(([s]) => s)) : {});
    for (const s of Object.keys(worn)) worn[s] = canon(worn[s]);
    // (a piece that has moved slot since the save: the Moonsteel mail is armour now, over the clothes; creator C12)
    for (const [s, k] of Object.entries({ ...worn })) { const to = ITEMS[k]?.slot; if (to && to !== s && !worn[to]) { worn[to] = k; delete worn[s]; } }
    worn.bag = "satchel";
    const owned = new Set([...(store.get("pip-village-owned", null) ?? []), ...Object.values(worn)].map(canon).filter((k) => ITEMS[k]));
    // the collection: every variant Mom has ever knitted him (kept even if he drops it somewhere)
    const found = new Set([...(store.get("pip-village-knit-found", null) ?? []), ...[...owned].filter((k) => k.includes("~"))].filter((k) => ITEMS[k]));
    const save = () => { store.set("pip-village-outfit", worn); store.set("pip-village-owned", [...owned]); store.set("pip-village-knit-found", [...found]); };
    const wr = { worn, SLOTS, ITEMS, SLOT_NAMES, owned, found };
    // (the Wearing row: the old slots always, a new one once he has something for it, creator C12; ALL_SLOTS every slot)
    Object.defineProperty(wr, "SLOTS", { enumerable: true, get: () => SLOTS.filter((s) => !MORE.includes(s) || worn[s] || [...owned].some((k) => ITEMS[k]?.slot === s)) });
    wr.ALL_SLOTS = SLOTS;
    wr.canon = canon;
    wr.own = (kind) => { kind = canon(kind); if (!ITEMS[kind]) return false; owned.add(kind); if (kind.includes("~")) found.add(kind); save(); game.onWardrobe?.(); return true; };
    // left on the ground (inventory.js spawns the world thing { kind: "hat", variant: "hat~red~twotone" }): not his until
    // he picks it up again (it stays in the collection, wr.found)
    wr.disown = (kind) => { kind = canon(kind); const it = ITEMS[kind]; if (!it || it.fixed) return false; if (worn[it.slot] === kind) delete worn[it.slot]; owned.delete(kind); save(); game.onWardrobe?.(); return true; };
    wr.has = (kind) => owned.has(canon(kind));
    // (thrown on the ground: not his any more until he picks it back up)
    wr.disown = (kind) => { if (worn[ITEMS[kind]?.slot] === kind || !owned.delete(kind)) return false; save(); game.onWardrobe?.(); return true; };
    wr.forSlot = (slot) => [...owned].filter((k) => ITEMS[k].slot === slot);
    wr.isWorn = (kind) => worn[ITEMS[kind]?.slot] === kind;
    wr.wear = (kind) => { kind = canon(kind); const it = ITEMS[kind]; if (!it) return false; owned.add(kind); worn[it.slot] = kind; save(); game.onWardrobe?.(); return true; };
    wr.takeOff = (slot) => { if (!worn[slot] || ITEMS[worn[slot]]?.fixed) return false; delete worn[slot]; save(); game.onWardrobe?.(); return true; };
    // the next piece for a slot: off → the first he owns → the next → … → off again
    wr.cycle = (slot) => { const list = wr.forSlot(slot); if (!list.length || ITEMS[worn[slot]]?.fixed) return null; const i = list.indexOf(worn[slot]); if (i === list.length - 1) { wr.takeOff(slot); return null; } wr.wear(list[i + 1]); return list[i + 1]; };
    wr.isWorn = (kind) => worn[ITEMS[canon(kind)]?.slot] === canon(kind);
    wr.toggle = (kind) => (kind = canon(kind), wr.isWorn(kind) ? (wr.takeOff(ITEMS[kind].slot), false) : (wr.wear(kind), true));
    // what to render: the base outfit with each worn piece's gear and material swaps layered on (extra = one being tried on)
    wr.list = (extra) => { const w = { ...worn }; extra = extra && canon(extra); if (extra && ITEMS[extra]) w[ITEMS[extra].slot] = extra; return w; };
    wr.rigOutfit = (extra) => {
      const of = { ...BASE, swap: {} };
      for (const kind of Object.values(wr.list(extra))) { const r = ITEMS[kind]?.rig ?? {}; for (const [k, v] of Object.entries(r)) { if (k === "swap") Object.assign(of.swap, v); else of[k] = v; } }
      return V.Equip?.rig?.(of, wr.list(extra)) ?? of;   // (pieces from data dressed by the gear kit; none worn: this very outfit, creator C12)
    };
    wr.key = (extra) => { const w = wr.list(extra); const k = SLOTS.filter((s) => w[s]).map((s) => w[s]).join(","); return k ? "|w:" + k : ""; };
    return wr;
  }
  V.Wardrobe = { create, ITEMS, BASE_ITEMS, SLOTS, SLOT_NAMES, BASE, canon };
})(typeof window !== "undefined" ? window : globalThis);
