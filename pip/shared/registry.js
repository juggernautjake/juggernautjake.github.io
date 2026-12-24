// The registry: one catalogue of every thing in the farm game, each with a STABLE id number, a name and a type.
//   items 1000–1999 · wearables 2000–2999 · weapons 3000–3999 · yarns 4000–4999 · furniture 5000–5999
//   characters (NPCs and animals) 6000–6899 (6900–6999: characters spawned from the dev console, while they live)
//   world objects and places 7000–7999 · cutscenes, moments, songs 8000–8999 · sounds 9000–9999 · voice lines 10000–10999
//   MORE_RANGES: a type whose range fills gets a second one, opened here and appended to, never renumbered; new ids of
//   that type go into its NEWEST range (furniture 12000–12999 from asset wave W3, 2026-10-05; tools/furniture-library.md)
// THE RANGES TABLE (creator PLAN §43.5, C60.4, decision O106), with who hands the ids out:
//   type        range(s)                      owner (who adds the things)
//   item        1000–1999                     the game's tables; keys made in buildings ("key:<id>", the map editor)
//   wearable    2000–2999                     the game's wardrobe; the creator's gear waves (Gear)
//   weapon      3000–3999                     the game's arms; the creator's gear waves (Gear)
//   yarn        4000–4999                     the knitting catalogue
//   furniture   5000–5999 · 12000–12999       the libraries (5600–5999: the Personal Library, the Workshop, published
//                                             sprites; 12000–: the asset waves)
//   npc         6000–6899                     the family and the animals; 6500–6899: the creator's characters (O14)
//   (spawned)   6900–6999                     the dev console's spawns while they live (never in the table)
//   world       7000–7999                     the yard's things and places
//   scene       8000–8999                     cutscenes, moments, songs
//   sound       9000–9999 · voice 10000–10999 sounds.json, voices.json
//   doc         11000–11999                   the map editor's documents
//   RESERVED (no type takes ids there yet): 13000–13999 generated furniture once 5600–5999 fills (O47) · 14000–14999
//   creatures (O79). PLANNED (O106: a type's range, ready before its first thing; it moves into RANGES with the phase that
//   brings it): recipe 15000–15999 · map, zone and link 16000–16999 · sticker and journal entry 17000–17999 · quest
//   18000–18999 · faction and calendar event 19000–19999.
//   Helpers working in parallel CLAIM A BLOCK of 50 ids first (tools/registry-blocks.mjs → tools/registry-blocks.json);
//   registry-sync never hands out another helper's open block. The Doctor warns when a range is 80 % full (claims count).
// The ids live in shared/registry-ids.js, an APPEND-ONLY table kept by tools/registry-sync.mjs: once a thing has an id it
// keeps it forever (a removed thing's id stays reserved). The names and what each thing is come from the game's own
// tables (Village.Inventory.ITEMS, Wardrobe, Arms.WEAPONS, the yarn catalogue, Village.Interior, replays.js…), read
// when the registry is first asked (after every file has registered its things).
//   Village.Registry.byId(id) · byName(text) · resolve(text) (an id, "#1003", a key or a name; plurals ok) · search(text)
//   list(type) · all() · ITEMS (every item-ish entry: item, wearable, weapon, yarn) · attach(game) · refresh()
//   Entry: { id, type, key, name, spawn ("item" | "npc" | "world" | null), variants?, obtainable, unsynced?, gone? }
//   Village.Registry.collect(game) → [{ type, key, name }]  (what the game has right now: the sync tool calls it)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const RANGES = { item: [1000, 1999], wearable: [2000, 2999], weapon: [3000, 3999], yarn: [4000, 4999], furniture: [5000, 5999], npc: [6000, 6899], world: [7000, 7999], scene: [8000, 8999], sound: [9000, 9999], voice: [10000, 10999], doc: [11000, 11999] };   // (doc: books, letters, maps and notes from the map editor, tools/map-editor/PLAN.md D14)
  const TYPE_NAMES = { item: "Item", wearable: "Wearable", weapon: "Weapon", yarn: "Yarn", furniture: "Furniture", npc: "Character", world: "World", scene: "Cutscene / moment", sound: "Sound", voice: "Voice line", doc: "Document" };
  const SPAWNED = [6900, 6999];
  const MORE_RANGES = { furniture: [[12000, 12999]] };   // (append-only: add a range at the end of a type's list when its newest fills)
  const newestRange = (t) => (MORE_RANGES[t] && MORE_RANGES[t].length ? MORE_RANGES[t][MORE_RANGES[t].length - 1] : RANGES[t]);
  // (creator C60.4, O106: the ranges for types not in the game yet, and the blocks no type may use yet; the table above)
  const PLANNED_RANGES = { recipe: [15000, 15999], map: [16000, 16999], sticker: [17000, 17999], quest: [18000, 18999], faction: [19000, 19999] };
  const RESERVED = [[13000, 13999, "generated furniture, once 5600–5999 fills (O47)"], [14000, 14999, "creatures (O79)"]];

  // ---- the characters (the family and the animals): what the game has, and what it doesn't have yet
  const CHARACTERS = [
    ["pip", "Pip", { spawn: false, note: "the player" }], ["mom", "Mom"], ["grandpip", "GrandPip"], ["biscuit", "Biscuit (the dog)"], ["patches", "Patches (the cat)"], ["soot", "Soot (the stray cat)"],
    ["bird", "Bird", { variants: ["sparrow", "bluebird", "cardinal", "robin", "finch"] }], ["worm", "Worm"], ["butterfly", "Butterfly"], ["firefly", "Firefly"],
    ["chicken", "Chicken", { spawn: false, note: "not in the game yet" }], ["orrin", "Orrin Vael (the wizard)", { spawn: false, note: "only in the letter" }], ["hollowKing", "The Hollow King", { spawn: false, note: "only in the storm" }],
  ];
  // ---- the things and places in the yard (each one a tp target: at(game) → { x, y })
  const P = (o) => (!o ? null : Array.isArray(o) ? P(o[0]) : o.x != null && o.y != null ? { x: o.x, y: o.y } : o.x0 != null ? { x: (o.x0 + o.x1) / 2, y: o.y1 != null ? (o.y0 + o.y1) / 2 : o.y ?? o.front ?? 0 } : null);
  const WO = (g, id) => g?.world?.get?.(id);
  const WORLD = [
    ["house", "The house", (g) => P(g.L.doorPt) ?? P(g.L.door)], ["door", "The front door", (g) => P(g.L.doorPt) ?? P(g.L.door)],
    ["porch", "The porch", (g) => P(g.L.momChair) ?? P(g.L.porch)], ["steps", "The porch steps", (g) => P(g.L.stepBot)],
    ["garden", "Mom's garden", (g) => P(g.L.gardenFront) ?? P(g.L.garden)], ["yard", "The yard", (g) => P(g.L.pipStart)],
    ["road", "The dirt road", (g) => { const r = P(g.L.road); return r ? { x: g.pc.x, y: r.y } : null; }],
    ["dogHouse", "Biscuit's dog house", (g) => { const d = g.L.dogHouse; return d ? { x: d.x ?? P(d)?.x, y: (d.front ?? d.y ?? 0) + 14 } : null; }],
    ["clothesline", "The clothesline", (g) => P(g.L.line)], ["bowls", "The pets' bowls", (g) => P(g.L.bowls)],
    ["rocker", "Mom's rocker", (g) => P(WO(g, "momRocker"))], ["gpChair", "GrandPip's rocker", (g) => P(g.L.chairFront) ?? P(g.L.chair)],
    ["banjoSpot", "GrandPip's banjo spot", (g) => P(g.L.banjoSpot)],
    ["dummy", "Training dummy", (g) => P(WO(g, "dummy1")), { spawn: "dummy" }], ["dummy2", "The second dummy", (g) => P(WO(g, "dummy2"))],
    ["appleTree", "The apple tree", (g) => P(WO(g, "appleTree"))], ["pearTree", "The pear tree", (g) => P(WO(g, "pearTree"))],
    ["bigTree", "A big tree", (g) => P(WO(g, "tree0"))], ["bush", "A bush", (g) => P(g.L.bushes)],
    ["sack", "The feed sack", (g) => P(WO(g, "sack")), { spawn: "sack" }],
    ["chest", "Pip's chest", () => null, { note: "in Pip's room (game.storage.open)" }],
    ["mannequin", "The mannequin", () => null, { note: "in Pip's room (game.mannequin.open)" }],
    ["spotGold", "Treasure spot: gold", (g) => P(g.treasure?.spots?.gold)], ["spotSteel", "Treasure spot: Moonsteel", (g) => P(g.treasure?.spots?.steel)], ["spotRelic", "Treasure spot: the old chest", (g) => P(g.treasure?.spots?.relic)],
    ["chestGold", "Treasure chest (gold)"], ["chestSteel", "Treasure bundle (Moonsteel)"], ["chestRelic", "The old glowing chest"],
    ["banjo", "GrandPip's banjo"], ["wateringCan", "The watering can"], ["broom", "Mom's broom"], ["lantern", "The porch lantern", (g) => P(g.L.lanternPt) ?? P(g.L.lantern)],
    ["inside", "Inside the house", () => null, { note: "once the interior is in" }], ["upstairs", "Upstairs", () => null, { note: "once the interior is in" }],
  ];
  const SCENES_EXTRA = [["song:theme", "GrandPip's song: the theme (Homestead Hoedown)"], ["song:waltz", "GrandPip's song: the waltz"], ["song:breakdown", "GrandPip's song: the breakdown"]];

  const human = (k) => { const s = String(k).replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
  // ---- what the game has right now
  function collect(game) {
    const out = [], seen = new Set();
    const add = (type, key, name, extra) => { const k = type + ":" + key; if (seen.has(k)) return; seen.add(k); out.push({ type, key, name: name ?? key, ...(extra ?? {}) }); };
    const INV = V.Inventory?.ITEMS ?? {}, WR = V.Wardrobe?.BASE_ITEMS ?? {}, YC = V.YarnCatalogue?.YARNS ?? {}, AW = V.Arms?.WEAPONS ?? {};
    for (const [k, w] of Object.entries(AW)) add("weapon", k, INV[k]?.name ?? w?.name ?? k);
    for (const k of Object.keys(INV)) if (INV[k]?.weapon && !String(k).includes("~")) add("weapon", k, INV[k].name);
    for (const [k, w] of Object.entries(WR)) add("wearable", k, w.name);
    for (const [k, y] of Object.entries(YC)) add("yarn", k, y.name ?? INV[k]?.name);
    for (const [k, d] of Object.entries(INV)) {
      if (String(k).includes("~") || d?.weapon || WR[k] || YC[k]) continue;
      if (d?.wear && V.Knit?.parse?.(k)?.base && V.Knit.parse(k).base !== k) continue;
      add("item", k, d?.name);
    }
    // (the world library, art3d/world-lib3d.js: "item/…" pieces are the items themselves (they have their ids above);
    // "world/…" pieces are world things)
    const I = V.Interior; if (I?.names) for (const n of [...new Set([...(I.names("3d") ?? []), ...(I.names("2d") ?? [])])]) {
      const m = (I.sprites?.["3d"]?.[n] ?? I.sprites?.["2d"]?.[n])?.meta, cat = String(m?.cat ?? "");
      if (cat.startsWith("item/")) continue;
      add(cat.startsWith("world/") ? "world" : "furniture", n, m?.name ?? (cat.startsWith("world/") ? m?.label : null) ?? human(n));
    }
    for (const [k, n] of CHARACTERS) add("npc", k, n);
    for (const [k, n] of WORLD) add("world", k, n);
    for (const c of game?.replays?.list?.() ?? V.Replays?.LIST ?? []) add("scene", "cutscene:" + c.id, "Cutscene: " + c.name);
    for (const m of game?.vil?.moments ?? []) add("scene", "moment:" + m.id, "Moment: " + m.label);
    for (const [k, n] of SCENES_EXTRA) add("scene", k, n);
    return out;
  }

  // ---- the catalogue: the id table + what the game has now
  let game = null, cat = null;
  const lc = (s) => String(s ?? "").toLowerCase().trim();
  const norm = (s) => lc(s).replace(/[’']/g, "").replace(/[^a-z0-9~:]+/g, " ").trim();
  function spawnKind(e) {
    if (["item", "wearable", "weapon"].includes(e.type)) return "item";
    if (e.type === "yarn") return V.Inventory?.ITEMS?.[e.key] ? "item" : null;
    if (e.type === "npc") return CHARACTERS.find((c) => c[0] === e.key)?.[2]?.spawn === false ? null : "npc";
    if (e.type === "world") return WORLD.find((w) => w[0] === e.key)?.[3]?.spawn ? "world" : null;
    return null;
  }
  function variantsOf(e) {
    const INV = V.Inventory?.ITEMS ?? {};
    if (e.type === "npc") return CHARACTERS.find((c) => c[0] === e.key)?.[2]?.variants ?? null;
    const own = Object.keys(INV).filter((k) => k.startsWith(e.key + "~")).map((k) => k.slice(e.key.length + 1));
    if (own.length) return own;
    const G = V.Knit?.GARMENTS?.[e.key];
    if (G && V.Wardrobe?.BASE_ITEMS?.[e.key]?.from === "Mom") return Object.keys(V.Knit.COLORS ?? {}).flatMap((c) => (G.styles ?? ["solid"]).map((s) => c + "~" + s));
    if (e.key === "feather") return Object.keys(root.Pip?.Props?.FEATHERS ?? {}).filter((k) => k !== "plain");
    return null;
  }
  function build() {
    const T = V.RegistryIds ?? { rows: [] };
    const byKey = new Map(), list = [];
    for (const r of T.rows ?? []) { const [id, type, key, name, flag] = r; const e = { id, type, key, name, gone: flag === "gone", fromTable: true }; byKey.set(type + ":" + key, e); list.push(e); }
    const live = collect(game);
    const next = {};
    for (const t of Object.keys(RANGES)) { const [a, b] = newestRange(t); next[t] = Math.max(a, ...list.filter((e) => e.type === t && e.id >= a && e.id <= b).map((e) => e.id + 1)); }
    for (const l of live) {
      let e = byKey.get(l.type + ":" + l.key);
      if (!e) { e = { id: next[l.type]++, type: l.type, key: l.key, name: l.name, unsynced: true }; byKey.set(l.type + ":" + l.key, e); list.push(e); }
      e.name = l.name ?? e.name; e.live = true; e.gone = false;
    }
    for (const e of list) {
      if (!e.live && (e.type === "sound" || e.type === "voice")) e.live = true;   // (the game has no synchronous list of these: the table is it)
      e.spawn = e.live ? spawnKind(e) : null;
      e.obtainable = e.type === "yarn" ? Boolean(V.Inventory?.ITEMS?.[e.key]) : e.live;
      e.typeName = TYPE_NAMES[e.type] ?? e.type;
      if (e.type === "yarn" && !e.obtainable) e.note = "not yet obtainable";
      const c = CHARACTERS.find((x) => e.type === "npc" && x[0] === e.key)?.[2]; if (c?.note) e.note = c.note;
      const w = WORLD.find((x) => e.type === "world" && x[0] === e.key); if (w?.[3]?.note) e.note = w[3].note; if (w?.[2]) e.at = w[2];
      e.search = norm(e.name) + " " + norm(e.key) + " " + e.id;
    }
    list.sort((a, b) => a.id - b.id);
    const byId = new Map(list.map((e) => [e.id, e]));
    cat = { list, byId, byKey, unsynced: list.filter((e) => e.unsynced) };
    return cat;
  }
  const C = () => cat ?? build();
  const sing = (w) => (w.endsWith("ies") ? w.slice(0, -3) + "y" : w.endsWith("es") && /(sh|ch|x|s)es$/.test(w) ? w.slice(0, -2) : w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  const R = {
    RANGES, MORE_RANGES, newestRange, TYPE_NAMES, SPAWNED, CHARACTERS, collect, PLANNED_RANGES, RESERVED,
    attach(g) { game = g; cat = null; return R; },
    refresh() { cat = null; return C(); },
    all: () => C().list.filter((e) => !e.gone),
    list: (type) => C().list.filter((e) => !e.gone && (!type || e.type === type)),
    byId: (id) => C().byId.get(Number(String(id).replace(/^#/, ""))) ?? null,
    byKey: (type, key) => C().byKey.get(type + ":" + key) ?? null,
    // a key or a name, any case; "arrows" finds Arrow; prefers what can be spawned, then items over the rest
    byName(text) {
      const q = norm(text); if (!q) return null;
      const L = C().list.filter((e) => !e.gone), rank = (e) => (e.spawn === "item" ? 0 : e.spawn ? 1 : e.type === "scene" ? 2 : 3);
      for (const t of [q, sing(q), q.split(" ").map(sing).join(" ")]) {
        const hit = L.filter((e) => lc(e.key) === t || norm(e.key) === t || norm(e.name) === t).sort((a, b) => rank(a) - rank(b))[0];
        if (hit) return hit;
      }
      return null;
    },
    resolve(text) { const s = String(text ?? "").trim(); if (/^#?\d+$/.test(s)) return R.byId(s); return R.byName(s); },
    search(text, max = 40) {
      const q = norm(text); if (!q) return [];
      const words = q.split(" ");
      return C().list.filter((e) => !e.gone && words.every((w) => e.search.includes(w)))
        .map((e) => ({ e, s: (norm(e.name) === q || norm(e.key) === q ? 0 : norm(e.name).startsWith(q) ? 1 : 2) + (e.spawn ? 0 : 0.5) }))
        .sort((a, b) => a.s - b.s || a.e.id - b.e.id).slice(0, max).map((x) => x.e);
    },
    variants: (e) => (e ? variantsOf(e) : null),
    get ITEMS() { return C().list.filter((e) => !e.gone && ["item", "wearable", "weapon", "yarn"].includes(e.type)); },
    get unsynced() { return C().unsynced; },
    // the satchel's kind ("hat~red~twotone", "tmap~gold") → its registry entry (the base kind) and the variant
    ofKind(kind) {
      const k = String(kind ?? ""); if (!k) return null;
      const [base, ...v] = k.split("~");
      for (const t of ["weapon", "wearable", "yarn", "item"]) { const e = R.byKey(t, k) ?? R.byKey(t, base); if (e) return { e, variant: R.byKey(t, k) ? null : v.join("~") || null }; }
      return null;
    },
  };
  V.Registry = R;
})(typeof window !== "undefined" ? window : globalThis);
