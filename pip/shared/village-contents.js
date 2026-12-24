// Pip's Homestead: what's IN a building (tools/map-editor/PLAN.md P11: §9.7 items, §9.8 containers and loot, §9.10 locks,
// keys and lockpicking). shared/village-building-run.js calls it through a few anchored hooks (search "Contents" there);
// it never does anything when the building's data has nothing for it. Loaded right after village-building-run.js (and in
// the map editor, which loads index.html's script list: the loot preview and the lock panel's Test use this very code).
//
//   placed items (11.1)   any inventory item placed in the editor (an object whose asset is item_<kind>, on a floor, on
//       a piece's surface) is a pickup: E takes it into the satchel (its quantity), drawn by its own model in both
//       styles. o.item = { n, respawn: "never" | "daily" | "weekly", owner: "mom" | "grandpip" | <cast id> | null,
//       story: true (never comes back, sets its flag), flag }. Taken ones are remembered per building
//       (localStorage "pip-building-picked:<building>") and come back by their respawn rule. Taking someone's things
//       when they're right there gets a word from them (a cast member likes Pip a little less: game.cast.nudge).
//   loot (11.2)   Village.LootData (shared/village-loot.js: assets/loot/*.json, the editor's loot-table editor): weighted
//       entries, counts, conditions (time of day, weather, season, story flags) and a rarity band per table ("good, not
//       crazy": common and uncommon freely, at most one rare, nothing above). A container rolls its table when it's
//       first opened and again by its respawn rule (daily / weekly / every n days), topping up its fixed contents too;
//       saved per container ("pip-building-loot"). Its filter (kinds and tags) says what may be put in.
//   locks (11.6, and the locks pass: every lockable thing)   on containers, doors, hatches, windows and any piece with its
//       own lock (cell doors, gates, cages, stocks, shackles, sheds: shared/village-locks.js says what's lockable and runs the
//       minigame's variants); a key in Pip's pockets opens it (or a master key, or a key ring holding one); a lock pick (the W4 picks:
//       lockpickWire, lockpickHairpin, lockpickSet, their tier in ITEMS[kind].pick) starts the lockpicking minigame, or,
//       with the C24 QTE setting on Auto, the quick try (a chance from the difficulty, Pip's skill and the pick's tier).
//       A failed try can break the pick (it's used up). Pip's skill (localStorage "pip-lockpicking") grows with each
//       success. A combination lock has a dial instead. A locked door stays shut and blocks the way until it's opened.
//   Village.Contents = { RARITY, BANDS, tables(), table(id), roll(t, o), preview(t, n, o), fits(filter, kind), day(game),
//     itemOf(o, it, F, f, R), containerDef(C, def), prepare(doc, comp, R), install(game, house, R), label(kind, ref, it,
//     house, game), use(kind, ref, it, house, game), beforeOpen(cid, game), isLocked(L), unlock(L), skipDays(n) (testing),
//     rng (testing: a function → 0..1, or null) }
//     relock(L), lockLabel(L, title, game), locks (ref → the lockable), setOpen(ref, on), onCaught(fn), stats()
//   The lockpicking minigame (Village.Lockpick, all its variants) is in shared/village-locks.js.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Contents) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pickOf = (a) => a[Math.floor(Math.random() * a.length)];
  const ls = {
    get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } },
  };
  const ITEMS = () => V.Inventory?.ITEMS ?? {};
  const defOf = (k) => { try { V.Inventory?.ensure?.(k); } catch { /* */ } return ITEMS()[k] ?? null; };
  const nameOf = (k) => defOf(k)?.name ?? String(k);

  // ============================================================================================== the clock (game days)
  let skip = 0;
  function day(game) {
    const ms = game?.vil?.clock?.now?.() ?? Date.now(), d = new Date(ms - 6 * 3600e3);
    return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) + skip;
  }
  const everyOf = (r) => (r === "daily" ? 1 : r === "weekly" ? 7 : r && typeof r === "object" ? Math.max(1, parseInt(String(r.every ?? "1"), 10) || 1) : r && /^\d+d$/.test(String(r)) ? parseInt(r, 10) : 0);

  // ============================================================================================== loot (11.2)
  const RARITY = ["common", "uncommon", "rare", "epic", "legendary", "mythic"];
  // the rarity bands (the owner: early finds are good, not crazy): the highest rarity a roll may give, and how many of
  // the top rarity one opening may hold
  const BANDS = {
    plain: { label: "Plain (common things only)", max: "common", top: 99 },
    good: { label: "Good, not crazy (uncommon freely, at most one rare)", max: "rare", top: 1 },
    fine: { label: "Fine (rare freely, at most one epic)", max: "epic", top: 1 },
    treasure: { label: "Treasure (anything, at most one legendary)", max: "legendary", top: 1 },
  };
  const rankOf = (r) => Math.max(0, RARITY.indexOf(r ?? "common"));
  const rarityOf = (kind, e) => e?.rarity ?? V.ItemStats?.of?.(kind)?.rarity ?? defOf(kind)?.rarity ?? "common";
  const tables = () => Object.assign({}, V.LootData ?? {}, root.__TEST_LOOT ?? {});
  const table = (id) => (id && typeof id === "object" ? id : tables()[id] ?? null);
  // what the conditions read (the game's own state; the editor's preview passes its own)
  function ctxOf(game) {
    const vil = game?.vil, st = vil?.clock?.st, h = vil?.clock?.hourShown?.() ?? vil?.clock?.hourNow?.() ?? new Date().getHours(), w = vil?.weather?.st;
    const mo = new Date(vil?.clock?.now?.() ?? Date.now()).getMonth();
    return { hour: h, dark: st?.dark ?? 0, rain: (w?.rain ?? 0) > 0.3, snow: (w?.snow ?? 0) > 0.3, storm: Boolean(st?.storm?.gloom > 0.3),
      season: V.Calendar?.seasonAt?.(vil?.clock?.now?.() ?? Date.now()) ?? (mo <= 1 || mo === 11 ? "winter" : mo <= 4 ? "spring" : mo <= 7 ? "summer" : "autumn"), flags: Object.assign({}, ls.get("pip-building-flags", {}), vil?.flags ?? {}) };
  }
  function condOk(c, x) {
    if (!c) return true;
    const t = c.time;
    if (t === "day" && x.dark > 0.45) return false;
    if (t === "night" && x.dark <= 0.45) return false;
    if (t === "morning" && !(x.hour >= 5 && x.hour < 11)) return false;
    if (t === "evening" && !(x.hour >= 17 && x.hour < 22)) return false;
    if (c.weather === "rain" && !x.rain) return false;
    if (c.weather === "snow" && !x.snow) return false;
    if (c.weather === "storm" && !x.storm) return false;
    if (c.weather === "dry" && (x.rain || x.snow)) return false;
    if (c.season && c.season !== x.season) return false;
    if (c.flag && !x.flags?.[c.flag]) return false;
    if (c.notFlag && x.flags?.[c.notFlag]) return false;
    return true;
  }
  const between = (v, rnd, d = 1) => { if (Array.isArray(v)) { const a = Math.round(+v[0] || 0), b = Math.round(+v[1] ?? a); return a + Math.floor(rnd() * (Math.max(a, b) - a + 1)); } return Math.max(0, Math.round(+v || d)); };
  // one opening's worth of a table: [{ kind, n }] (o: { rolls, band, rng, ctx, game, room (free spaces) })
  function roll(t0, o = {}) {
    const t = table(t0); if (!t?.entries?.length) return [];
    const rnd = o.rng ?? C.rng ?? Math.random, x = o.ctx ?? ctxOf(o.game);
    const band = BANDS[o.band ?? t.band ?? "good"] ?? BANDS.good, maxR = rankOf(band.max);
    if (t.empty && rnd() < +t.empty) return [];
    const rolls = between(o.rolls ?? t.rolls ?? 1, rnd, 1), got = new Map(), per = new Map();
    let top = 0;
    for (let i = 0; i < rolls; i++) {
      const pool = t.entries.filter((e) => e?.kind && (+e.w || 0) > 0 && condOk(e.if, x) && rankOf(rarityOf(e.kind, e)) <= maxR && !(e.max && (per.get(e.kind) ?? 0) >= e.max)
        && !(rankOf(rarityOf(e.kind, e)) === maxR && top >= band.top) && !(e.once && x.flags?.["loot:" + e.kind]));
      if (!pool.length) break;
      let w = pool.reduce((s, e) => s + (+e.w || 0), 0) * rnd(), e = pool[0];
      for (const q of pool) { w -= +q.w || 0; if (w <= 0) { e = q; break; } }
      const n = clamp(between(e.n ?? 1, rnd, 1), 1, 999);
      if (rankOf(rarityOf(e.kind, e)) === maxR) top++;
      per.set(e.kind, (per.get(e.kind) ?? 0) + 1);
      got.set(e.kind, (got.get(e.kind) ?? 0) + n);
    }
    return [...got].map(([kind, n]) => ({ kind, n }));
  }
  // "roll 100×" (the editor): how often each kind comes, how many on average, and the rarity counts
  function preview(t0, times = 100, o = {}) {
    const t = table(t0), out = { opens: times, empty: 0, kinds: {}, rarity: {} };
    for (let i = 0; i < times; i++) {
      const r = roll(t, o); if (!r.length) out.empty++;
      for (const { kind, n } of r) { const q = (out.kinds[kind] ??= { times: 0, total: 0, rarity: rarityOf(kind, t?.entries?.find((e) => e.kind === kind)) }); q.times++; q.total += n; out.rarity[q.rarity] = (out.rarity[q.rarity] ?? 0) + 1; }
    }
    return out;
  }
  // a container's filter: { kinds: [...], tags: [...] } (tags: yarn, food, key, book, tool, weapon, wear, knit, quest,
  // or an item's own tags / its registry category)
  function tagOf(kind, t) {
    const d = defOf(kind) ?? {}, base = String(kind).split("~")[0], cat = V.Interior?.sprites?.["3d"]?.["item_" + base]?.meta?.cat ?? "";
    switch (t) {
      case "yarn": return Boolean(V.YarnBall?.is?.(kind)) || /^yarn/.test(base) || cat === "item/yarn";
      case "food": return Boolean(d.food) || cat === "item/food";
      case "key": return Boolean(d.key) || cat === "item/key";
      case "book": case "doc": case "paper": return Boolean(d.doc) || cat === "item/book" || cat === "item/paper";
      case "tool": return Boolean(d.tool || d.pick) || cat === "item/tool";
      case "weapon": return Boolean(d.weapon) || V.ItemStats?.of?.(kind)?.slot === "weapon";
      case "wear": return Boolean(d.wear) || Boolean(V.Wardrobe?.ITEMS?.[kind]?.slot);
      case "knit": return cat === "item/knit" || /knit/.test(base);
      case "quest": return Boolean(d.quest);
      default: return Boolean(d.tags?.includes?.(t)) || cat === "item/" + t;
    }
  }
  function fits(f, kind) {
    if (!f || (!f.kinds?.length && !f.tags?.length)) return true;
    const base = String(kind).split("~")[0];
    return Boolean(f.kinds?.includes(kind) || f.kinds?.includes(base) || f.tags?.some((t) => tagOf(kind, t)));
  }
  // the extra set-up a building container carries into game.storage's CONTAINERS (shared/village-building-run.js container())
  function containerDef(C, def) {
    if (C.filter && (C.filter.kinds?.length || C.filter.tags?.length)) def.filter = { kinds: (C.filter.kinds ?? []).slice(), tags: (C.filter.tags ?? []).slice() };
    if (C.contents?.loot?.table) def.loot = { table: C.contents.loot.table, rolls: C.contents.loot.rolls ?? null, band: C.contents.loot.band ?? null };
    if (C.respawn && C.respawn !== "never") def.respawn = C.respawn;
    if (C.owner) def.owner = C.owner;
    return def;
  }
  // before a building container opens: its first roll, and a refill by its respawn rule (the fixed contents topped up, the
  // table rolled again); saved per container
  function beforeOpen(cid, game) {
    const S = game.storage, def = S?.CONTAINERS?.[cid]; if (!def?.building || !S?.data?.[cid]) return null;
    const sv = ls.get("pip-building-loot", {}) ?? {}, st = sv[cid], today = day(game), every = everyOf(def.respawn);
    const add = {};
    const put = (kind, n) => { if (kind && n > 0) add[kind] = (add[kind] ?? 0) + n; };
    if (!st) { for (const q of def.loot ? roll(def.loot.table, { rolls: def.loot.rolls ?? undefined, band: def.loot.band ?? undefined, game }) : []) put(q.kind, q.n); }
    else if (every && today - st.day >= every) {
      for (const q of def.fill ?? []) { const have = S.count(cid, q.kind); if (have < q.n) put(q.kind, q.n - have); }
      if (def.loot) for (const q of roll(def.loot.table, { rolls: def.loot.rolls ?? undefined, band: def.loot.band ?? undefined, game })) put(q.kind, q.n);
    } else if (st) return { cid, added: {} };
    // (never more than the free spaces: what doesn't fit stays in the table for next time)
    const free = S.data[cid].filter((s) => !s).length;
    const kinds = Object.keys(add).slice(0, Math.max(0, free));
    if (kinds.length) S.debugFill(cid, Object.fromEntries(kinds.map((k) => [k, add[k]])));
    for (const k of kinds) if (defOf(k)?.quest) { const fl = ls.get("pip-building-flags", {}) ?? {}; fl["loot:" + k] = Date.now(); ls.set("pip-building-flags", fl); }
    sv[cid] = { day: today, n: (st?.n ?? 0) + 1 }; ls.set("pip-building-loot", sv);
    return { cid, added: Object.fromEntries(kinds.map((k) => [k, add[k]])) };
  }

  // ============================================================================================== placed items (11.1)
  const ITEMS_AT = new Map();   // ref → { ref, kind, n, respawn, owner, story, flag, F (floor slot), it, gone }
  let bid = "building";
  const pickedKey = () => "pip-building-picked:" + bid;
  function itemOf(o, it, F, f, R) {
    if (typeof o.a !== "string" || !o.a.startsWith("item_") || o.pickup === false) return false;
    const I = o.item ?? {}, kind = I.kind ?? o.a.slice(5);
    if (!kind) return false;
    bid = R?.doc?.id ?? bid;
    const ref = f.id + "/" + o.id;
    ITEMS_AT.set(ref, { ref, kind, n: clamp(Math.round(+I.n || 1), 1, 99), respawn: I.story ? "never" : I.respawn ?? "never", owner: I.owner ?? null, story: Boolean(I.story), flag: I.flag ?? null, F: F.id, it, gone: false });
    it.use = "b:item:" + ref; it.solid = false;
    return true;
  }
  function itemLabel(q) { const nm = nameOf(q.kind); return q.n > 1 ? `Take ${q.n} × ${nm}` : `Take the ${nm.replace(/^(a|an|the) /i, "")}`; }
  function hideItem(q, house) { const F = house.FLOORS[q.F]; const i = F?.items?.indexOf(q.it) ?? -1; if (i >= 0) F.items.splice(i, 1); q.gone = true; }
  function showItem(q, house) { const F = house.FLOORS[q.F]; if (F && !F.items.includes(q.it)) F.items.push(q.it); q.gone = false; }
  function tickItems(game, house) {
    const pk = ls.get(pickedKey(), {}) ?? {}, today = day(game); let dirty = false;
    for (const q of ITEMS_AT.values()) {
      const p = pk[q.ref];
      if (!p) { if (q.gone) showItem(q, house); continue; }
      const every = everyOf(q.respawn);
      if (every && today - p.day >= every) { delete pk[q.ref]; dirty = true; showItem(q, house); }
      else if (!q.gone) hideItem(q, house);
    }
    if (dirty) ls.set(pickedKey(), pk);
  }
  function takeItem(q, house, game) {
    const inv = game.inv, pc = game.pc; if (!inv) return false;
    if (!inv.canPocket?.(q.kind)) { pc.say?.(pickOf(["My satchel's full!", "No room in my satchel!"]), "sad"); return true; }
    const got = inv.add(q.kind, q.n);
    if (!got) { pc.say?.("No room in my satchel!", "sad"); return true; }
    try { game.doSpecial?.("pocket", {}); } catch { /* */ }
    game.audio?.sfx?.("pop", { x: pc.x, y: pc.y, k: 0.5 });
    if (got < q.n) { q.n -= got; pc.say?.("That's all I can carry!", "neutral"); return true; }
    const pk = ls.get(pickedKey(), {}) ?? {}; pk[q.ref] = { day: day(game), t: Date.now() }; ls.set(pickedKey(), pk);
    hideItem(q, house);
    if (q.story) setFlag(q.flag || "took:" + q.ref);
    if (!owned(q.owner, house, game, "take", q)) pc.say?.(pickOf(["Mine now!", "Into the satchel!", "Pocketed!"]), "happy");
    return true;
  }

  // ---- whose it is (a light touch: a word from them if they're right there; a cast member's liking nudged)
  const OWN_LINES = {
    mom: { take: ["Pip! That's mine, sweetie. Go on, but ask me next time.", "Sweetie, ask before you take things, all right?"], open: ["Looking for something, sweetie? Put everything back, now.", "Careful in there, sweetie!"], pick: ["Pip! What are you doing in my things?", "Pip! What on earth are you doing to that lock?"] },
    grandpip: { take: ["Hm. Light-fingered today, sprout?", "That's mine, sprout. …Oh, go on then."], open: ["Mind my things, sprout.", "Rummaging, are we?"], pick: ["Ho there! That's my lock you're fiddling with, sprout.", "Sprout. Hands off my trunk."] },
  };
  const said = new Map();
  function nearOwner(who, house, game, k = 1) {
    if (!who || who === "pip") return false;
    if (V.Hide?.unseenBy?.(who)) return false;   // (creator C40.3: hidden, nobody catches him at it)
    const fo = house.followers?.[who], r = 130 * k;
    if (fo && fo.floor === house.floor) { const q = house.pipIn(); if (Math.hypot(fo.x - q.x, fo.y - q.y) < r && !/asleep|bed/.test(String(game.vil?.house?.inside?.[who] ?? ""))) return true; }
    const c = game.cast?.list?.().find((x) => x.id === who);
    if (c && c.floor === house.floor) { const q = house.pipIn(), o = house.origin(house.floor); return Math.hypot(c.x - o.x - q.x, c.y - o.y - q.y) < r; }
    return false;
  }
  // true when the owner said something (Pip keeps quiet then); noise: the lock's (a loud one is heard from further off)
  function owned(who, house, game, what, q = null, noise = null) {
    if (!who || who === "pip" || !nearOwner(who, house, game, Math.min(1.6, V.Locks?.NOISE?.[noise ?? "normal"] ?? 1))) return false;
    const k = who + "|" + what + "|" + day(game); if (what === "open" && said.has(k)) return false; said.set(k, 1);
    const lines = OWN_LINES[who]?.[what];
    if (lines && game.vil?.say) { game.vil.say(who, pickOf(lines), what === "take" ? "neutral" : "happy", 2.6); }
    else if (game.cast?.get?.(who)) { try { game.cast.nudge?.(who, what === "take" ? -2 : what === "pick" ? -1 : 0); } catch { /* */ } game.pc?.say?.(what === "take" ? "Oops… that was theirs." : "Hehe… just looking!", "neutral"); }
    if (what === "take") setTimeout(() => game.pc?.say?.(pickOf(["Sorry!", "Eep! Sorry!", "I'll be careful!"]), "neutral"), 1400);
    return true;
  }

  // ============================================================================================== locks (11.6 + every lockable thing)
  // The lock component (shared/village-locks.js, Village.Locks): its type, its difficulty (1–10 or key only), whether it
  // may be picked, its keys, a combination, its relock rule, its owner and what they do if they see him at it, its noise,
  // and whether it can be forced (bars bent, a window smashed). Every lockable thing in a building runs through here: a
  // container's lock (its storage opens once it's unlocked), a door opening's (the doorway blocked while it's locked), a
  // hatch's, a window opening's (it won't open while it's locked; E opens and shuts it once it isn't), and any object's own
  // `lock` (a cell door, a gate, a cage, the stocks, shackles, a shed door: they open and shut, the cell doors and gates
  // block the way while shut). Keys: any key listed on the lock, a master key (its item's `opens`: lock ids or "*"), or a
  // key ring holding one (its item's `ring`; the satchel's Key ring holds the five common keys).
  const LK = () => V.Locks ?? null;
  const flags = () => ls.get("pip-building-flags", {}) ?? {};
  function setFlag(k) { if (!k) return; const f = flags(); if (f[k]) return; f[k] = Date.now(); ls.set("pip-building-flags", f); }
  const unlocked = () => ls.get("pip-building-unlocked", {}) ?? {};
  // (unlocked: { [lock id]: { t, day } } — older saves hold a bare time)
  function isLocked(L) {
    if (!L?.locked) return false;
    if (L.story?.flag && flags()[L.story.flag]) return false;
    const u = unlocked()[L.id ?? "?"]; if (!u) return true;
    if (L.relock === "daily" && typeof u === "object" && u.day != null && u.day !== day(G)) return true;
    return false;
  }
  function unlock(L) { const u = unlocked(); u[L.id ?? "?"] = { t: Date.now(), day: day(G) }; ls.set("pip-building-unlocked", u); }
  function relock(L, why = "") { const u = unlocked(); if (!u[L.id ?? "?"]) return false; delete u[L.id ?? "?"]; ls.set("pip-building-unlocked", u); if (why && G?.pc) G.audio?.sfx?.("latch", { x: G.pc.x, y: G.pc.y, k: 0.25 }); return true; }
  const diffOf = (L) => (LK()?.difficulty ? LK().difficulty(L) : L?.pick && L.pick !== "unpickable" ? +L.pick.difficulty || null : null);
  const comboLock = (L) => Boolean(L?.combo) || L?.type === "combination";
  const pickable = (L) => !comboLock(L) && L?.picking !== false && diffOf(L) != null;
  const crackable = (L) => comboLock(L) && L?.picking !== false;
  // the key in his pockets that opens it: one listed on the lock (or its story item), a master key, a ring holding one
  function keyIn(L, game) {
    const want = new Set([...(L?.key?.items ?? []), ...(L?.story?.item ? [L.story.item] : [])]);
    const opens = (k) => { const d = defOf(k); return Boolean(d?.opens && (d.opens.includes(L.id) || (d.opens.includes("*") && L?.key?.items?.length && !L.story?.item))); };
    for (const s of game?.inv?.slots ?? []) {
      if (!s) continue;
      if (want.has(s.kind) || opens(s.kind)) return s.kind;
      const ring = defOf(s.kind)?.ring;
      if (ring?.some((id) => want.has(id) || opens(id))) return s.kind;
    }
    return null;
  }
  const RING0 = ["keyIron", "keyBrass", "keyOrnate", "keyBox", "keyDoor"];
  // the best lock pick in his pockets: { kind, pick: { tier, bonus, breaks } }
  function pickIn(game) {
    let best = null;
    for (const s of game.inv?.slots ?? []) { const p = s && defOf(s.kind)?.pick; if (p && (!best || p.tier > best.pick.tier)) best = { kind: s.kind, pick: p }; }
    return best;
  }
  const skillOf = () => Math.max(0, +ls.get("pip-lockpicking", 0) || 0);
  const modeOf = (game) => { const m = game?.settings?.qte; return m === "auto" || m === "relaxed" ? m : "normal"; };
  const strOf = (game) => +game?.progress?.stats?.str || 5;
  // the way in when there's no key and no pick: bend the bars (iron cells and cages), smash the window (where it has a
  // broken twin) — loud, and only where it fits
  const forceOf = (e) => (!e?.L?.force || e.broken ? null : e.forceKind ?? null);
  const FORCE_LABEL = { bend: "Bend the bars", smash: "Smash the window" };
  function lockLabel(L, title, game, e = null) {
    if (!isLocked(L)) return null;
    if (keyIn(L, game)) return "Unlock " + title;
    if (crackable(L)) return "Try the dial (" + title + ")";
    const p = pickIn(game);
    if (pickable(L) && p) return (L.type === "latch" ? "Slide the latch (" : "Pick the lock (") + title + ", " + nameOf(p.kind).toLowerCase() + ")";
    const f = forceOf(e); if (f) return FORCE_LABEL[f] + " (" + title + ")";
    return title + ": locked";
  }
  // the quick try (Auto, and the editor's quick check): a chance from the difficulty, Pip's skill and the pick's tier
  function quickChance(L, p, skill) { const d = clamp(diffOf(L) ?? 3, 1, 10); return clamp(0.92 - d * 0.09 + skill * 0.03 + (p?.bonus ?? 0) + ((p?.tier ?? 1) - 1) * 0.05, 0.05, 0.95); }
  const rnd01 = (R) => (typeof R?.roll === "function" ? R.roll() : typeof C.rng === "function" ? C.rng() : Math.random());
  // someone who may see him at it: the lock's owner (or the container's), a word from them; a cast owner likes him a
  // little less (the light hook: Village.Contents.onCaught(fn) gets { owner, lock, what })
  const CAUGHT = new Set();
  function caught(owner, L, house, game, what) {
    if (!owner || L?.seen === "none") return false;
    if (!owned(owner, house, game, what === "force" ? "pick" : what, null, L?.noise)) return false;
    const n = (ls.get("pip-lock-caught", {}) ?? {}); n[owner] = (n[owner] ?? 0) + 1; ls.set("pip-lock-caught", n);
    if (L?.seen === "scold" && game.cast?.get?.(owner)) { try { game.cast.nudge?.(owner, -3); } catch { /* */ } }
    for (const fn of CAUGHT) { try { fn({ owner, lock: L?.id ?? null, what, times: n[owner] }); } catch (e) { console.warn("locks: onCaught", e); } }
    return true;
  }
  // a racket: at night it can wake Mom (louder locks, more likely); forcing anything is heard any time
  function racket(L, house, game, k = 1) {
    const loud = (LK()?.NOISE?.[L?.noise ?? "normal"] ?? 1) * k, dark = (game.vil?.clock?.st?.dark ?? 0) > 0.6;
    if (!game.vil?.say) return;
    if (k >= 2 && Math.random() < 0.6) { setTimeout(() => game.vil.say("mom", pickOf(["Pip?! What was that racket?", "Pip! Was that glass?!", "Goodness, what on earth was that noise?"]), "neutral", 2.6), 700); return; }
    if (dark && Math.random() < 0.3 * loud) setTimeout(() => game.vil.say("mom", pickOf(["Pip? Is that you rattling about? Back to bed, sweetie!", "Pip! What are you doing up?"]), "neutral", 2.6), 900);
  }
  // E on a locked thing: true when handled; then(true) once it's open (the container opens, the door swings, the gate
  // swings back)
  function tryLock(L, title, game, house, R, then, owner = null, e = null) {
    const pc = game.pc, at = { x: pc.x, y: pc.y }, sfx = (n, k = 0.5) => game.audio?.sfx?.(n, { ...at, k }), say = (t, m = "neutral") => pc.say?.(t, m);
    const own = owner ?? L.owner ?? null;
    const k = keyIn(L, game);
    if (k) { unlock(L); sfx("latch", 0.6); say(pickOf(k !== (L.key?.items ?? [])[0] && defOf(k)?.ring ? ["Jingle… this one! Unlocked!", "One of the keys on my ring fits!"] : ["Unlocked!", "Click! The key fits!"]), "happy"); then?.(true); return true; }
    const opened = (how) => {
      unlock(L); ls.set("pip-lockpicking", skillOf() + 1); sfx("latch", 0.6);
      try { game.progress?.add?.(2 + Math.round((diffOf(L) ?? 3) / 2), "picked a lock"); } catch { /* */ }
      say(pickOf(how === "dial" ? ["Click, click… CLICK! Got the combination!", "It opened! I've got good ears."] : L.type === "latch" ? ["Flick! The latch is up.", "Up she goes!"] : L.type === "bar" ? ["CLUNK! The bolt slid back!", "I turned it! Heavy old thing."] : ["Click! Got it!", "Jiggle, jiggle… click! I'm a master burglar.", "Got it open!"]), "happy");
      then?.(true);
    };
    const failed = (broke, p) => {
      if (broke && p) { const i = (game.inv?.slots ?? []).findIndex((s) => s?.kind === p.kind); if (i >= 0) game.inv.take(i); sfx("clunk", 0.5); say(pickOf(["Snap! There goes my " + nameOf(p.kind).toLowerCase() + ".", "Oh no, it broke!", "Ping! …That was my last good " + nameOf(p.kind).toLowerCase() + "."]), "sad"); }
      else { sfx("creak", 0.4); say(L.fail?.line || pickOf(["Locked tight.", "Hmm… it won't budge.", "Almost had it!"])); }
      if (!caught(own, L, house, game, "pick")) racket(L, house, game);
    };
    if (crackable(L)) {
      if (flags()["combo:" + L.id]) { opened("dial"); return true; }   // (he's found the combination written down somewhere)
      caught(own, L, house, game, "pick");
      if (modeOf(game) === "auto" || !V.Lockpick?.open) { if (rnd01(R) < quickChance(L, { tier: 1 }, skillOf()) * 0.6) opened("dial"); else failed(false); return true; }
      return startGame(L, title, null, game, house, (r) => (r === "open" ? opened("dial") : r === "stop" ? null : failed(false)));
    }
    const p = pickable(L) ? pickIn(game) : null;
    if (!p) {
      const f = forceOf(e);
      if (f) return force(e, f, title, game, house, then, own);
      sfx("creak", 0.4);
      say(L.fail?.line || (pickable(L) ? pickOf(["Locked. If only I had a hairpin…", "Locked tight. I need a key… or a lock pick."]) : "Locked tight. I need its key."));
      return true;
    }
    caught(own, L, house, game, "pick");
    if (modeOf(game) === "auto" || !V.Lockpick?.open) {
      if (rnd01(R) < quickChance(L, p.pick, skillOf())) opened("pick"); else failed(rnd01(R) < (p.pick.breaks ?? 0.2), p);
      return true;
    }
    return startGame(L, title, p, game, house, (r) => (r === "open" ? opened("pick") : r === "broke" ? failed(true, p) : r === "stop" ? say("Maybe later.") : failed(false, p)));
  }
  // forcing it: a strength check for the bars (GrandPip's strong boy: str from the character sheet), a window always
  // breaks; loud either way. It stays broken (saved per building) and it's open for good.
  const brokenKey = () => "pip-building-broken:" + bid;
  function force(e, how, title, game, house, then, owner) {
    const pc = game.pc, say = (t, m = "neutral") => pc.say?.(t, m), sfx = (n, k) => game.audio?.sfx?.(n, { x: pc.x, y: pc.y, k });
    caught(owner, e.L, house, game, "force");
    if (how === "bend") {
      const chance = clamp(0.18 + (strOf(game) - 5) * 0.07, 0.06, 0.9), ok = rnd01(RR) < chance;
      sfx("clunk", 0.7); racket(e.L, house, game, 2);
      if (!ok) { say(pickOf(["Hnnngh! …Nope. These bars are strong.", "Ooof. Not even a wiggle.", "I need more muscles for that."]), "sad"); return true; }
      say(pickOf(["HNNNGH… there! I bent them!", "Squeeeal… they bent! I'm SO strong."]), "happy");
    } else {
      sfx("clunk", 0.8); racket(e.L, house, game, 2);
      say(pickOf(["CRASH! …Oops.", "Oh no. Oh no no no. Mom's going to hear about that.", "Smash! Well, it's open now…"]), "sad");
    }
    const b = ls.get(brokenKey(), {}) ?? {}; b[e.ref] = how; ls.set(brokenKey(), b);
    breakIt(e, how, house); unlock(e.L); then?.(true);
    return true;
  }
  function breakIt(e, how, house) {
    e.broken = how;
    if (how === "smash" && e.it && e.brokenArt) { e.it.n = e.brokenArt; e.it.params = Object.assign({}, e.it.params, { damage: "broken" }); delete e.it.vn; }
    if (e.kind !== "window") { e.open = true; if (e.it) delete e.it.use; }
    for (const it of e.items ?? []) { const F = house?.FLOORS?.[e.f], i = F?.items?.indexOf(it) ?? -1; if (i >= 0) F.items.splice(i, 1); }
  }
  function startGame(L, title, p, game, house, done) {
    house.reading = "lockpick";
    const ok = V.Lockpick.open({ lock: L, pick: p?.pick ?? null, pickName: p ? nameOf(p.kind) : null, skill: skillOf(), mode: modeOf(game), title, host: game.overlay ?? null, style: game.style, game,
      onDone: (r) => { if (house.reading === "lockpick") house.reading = null; try { game.input?.clear?.(); } catch { /* */ } done(r); } });
    if (!ok) house.reading = null;
    return true;
  }

  // ---- the lockables: doors, hatches and windows from the building's openings, and every object with its own lock
  const LOCKS = new Map();   // ref "floor/id" → { ref, kind, L, f (slot), title, … }
  const DOORS = LOCKS;       // (the P11 name)
  const openKey = () => "pip-building-open:" + bid;
  const SWING_T = 0.36;
  const metaFor = (n) => V.Interior?.sprites?.["3d"]?.[n]?.meta ?? null;
  const lockableOf = (n) => { try { return LK()?.lockableOf?.(n) ?? null; } catch { return null; } };
  const titleOf = (o, a, d) => o.label ?? ((a ? (metaFor(a)?.label ?? metaFor(a)?.name ?? "").replace(/\s*\(.*\)\s*$/, "").replace(/^./, (c) => c.toLowerCase()) : "") || d);
  const KIND_WORD = { cell: "the cell door", gate: "the gate", cage: "the cage", fixture: "it", passage: "the door", window: "the window", hatch: "the hatch", door: "the door", container: "it" };
  // (the room-side point in front of a wall opening: where E reaches it from)
  function wallPoint(f, o, inset = 10) {
    const w = (f.walls ?? []).find((q) => q.id === o.wall); if (!w) return null;
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, ux = (w.b[0] - w.a[0]) / L, uy = (w.b[1] - w.a[1]) / L, u = (o.u ?? 0) + (o.w ?? 0) / 2;
    const px = w.a[0] + ux * u, py = w.a[1] + uy * u, inRoom = (x, y) => (f.rooms ?? []).some((r) => (r.area?.rects ?? []).some((q) => x >= q[0] && x < q[2] && y >= q[1] && y < q[3]));
    for (const s of [1, -1]) { const x = px - uy * inset * s, y = py + ux * inset * s; if (inRoom(x, y)) return { x, y, face: Math.abs(uy) > Math.abs(ux) ? (s * -uy > 0 ? "E" : "W") : (s * ux > 0 ? "S" : "N") }; }
    return { x: px - uy * inset, y: py + ux * inset, face: "N" };
  }
  function prepare(doc, comp, R) {
    LOCKS.clear(); ITEMS_AT.clear(); bid = doc?.id ?? "building";
    const N = (L, id, def) => (LK()?.normalize ? LK().normalize(L, Object.assign({ id }, def)) : Object.assign({}, L, { id: L.id ?? id }));
    for (const f of doc.floors ?? []) {
      const F = comp.byId.get(f.id); if (!F || typeof F.id !== "number") continue;
      for (const o of f.openings ?? []) {
        if (!o.lock || !["door", "hatch", "window"].includes(o.type)) continue;
        const ref = f.id + "/" + o.id, lk = lockableOf(o.asset) ?? { type: o.type === "window" ? "latch" : o.type === "hatch" ? "padlock" : "pin" };
        const L = N(o.lock, "lock_" + o.id, { type: lk.type, force: false });
        if (o.type === "hatch") { LOCKS.set(ref, { ref, kind: "hatch", L, f: F.id, hatch: o.id, title: o.label ?? "the hatch" }); continue; }
        if (o.type === "window") {
          const it = F.items.find((q) => q.id === o.id) ?? null, p = wallPoint(f, o, 12);
          if (!p) continue;
          const brokenArt = o.asset && V.Interior?.sprites?.["3d"]?.[o.asset + "_broken"] ? o.asset + "_broken" : null;
          const e = { ref, kind: "window", L, f: F.id, it, title: o.label ?? "the window", items: [], open: false, brokenArt, forceKind: brokenArt && it ? "smash" : null, states: LK()?.statesOf?.(metaFor(o.asset)) ?? {} };
          const pt = { id: "lock:" + o.id, n: "editor:lock", x: p.x, y: p.y, solid: false, decal: false, use: "b:door:" + ref, useAt: { x: p.x, y: p.y, face: p.face } };
          e.items.push(pt); F.items.push(pt); LOCKS.set(ref, e);
          continue;
        }
        const d = F.doors?.find((q) => q.id === o.id) ?? null;
        const dw = F.doorways?.find((q) => q.id === o.id) ?? null;
        if (d) d.lock = L;
        let rect = null, pts = [];
        if (dw && dw.y0 != null) { rect = { x0: dw.x - 3, y0: dw.y0, x1: dw.x + 3, y1: dw.y1 }; const cy = (dw.y0 + dw.y1) / 2; pts = [{ x: dw.x - 9, y: cy, face: "E" }, { x: dw.x + 9, y: cy, face: "W" }]; }
        else if (dw && dw.x0 != null) { rect = { x0: dw.x0, y0: dw.y - 3, x1: dw.x1, y1: dw.y + 3 }; const cx = (dw.x0 + dw.x1) / 2; pts = [{ x: cx, y: dw.y - 9, face: "S" }, { x: cx, y: dw.y + 9, face: "N" }]; }
        else if (d) { rect = { x0: d.cx - 3, y0: d.cy - 10, x1: d.cx + 3, y1: d.cy + 10 }; pts = [{ x: d.cx - 9, y: d.cy, face: "E" }, { x: d.cx + 9, y: d.cy, face: "W" }]; }
        if (!rect) continue;
        const e = { ref, kind: "door", L, f: F.id, d, door: o.id, rect, title: o.label ?? "the door", pts, items: [] };
        // (two little prompt points, one each side of the door: E there tries the lock; they draw nothing)
        pts.forEach((p, i) => { const it = { id: "lock:" + o.id + ":" + i, n: "editor:lock", x: p.x, y: p.y, solid: false, decal: false, use: "b:door:" + ref, useAt: { x: p.x, y: p.y, face: p.face } }; e.items.push(it); F.items.push(it); });
        LOCKS.set(ref, e);
      }
      // objects with their own lock: the cellar's trapdoor (a hatch: house.cellar owns its E), and any lockable piece that
      // isn't a container (a container's lock is on its container): cell doors, gates, cages, stocks, shackles, sheds…
      for (const o of f.objects ?? []) {
        if (!o.lock) continue;
        const ref = f.id + "/" + o.id, lk = lockableOf(o.a), it = F.items.find((q) => q.id === o.id) ?? null;
        const isHatch = (lk?.kind === "hatch") || /hatch|trapdoor|cellar/.test(String(o.a ?? "")) || it?.use === "hatch";
        const L = N(o.lock, "lock_" + o.id, { type: lk?.type ?? (isHatch ? "padlock" : "pin"), force: lk?.force === "bend" });
        if (isHatch && (it?.use === "hatch" || !lk || o.container)) { LOCKS.set(ref, { ref, kind: "hatch", L, f: F.id, hatchObj: o.id, title: o.label ?? "the hatch" }); continue; }
        if (o.container || !it) continue;
        const kind = lk?.kind ?? "fixture", m = metaFor(o.a), sts = LK()?.statesOf?.(m) ?? {};
        const e = { ref, kind, L, f: F.id, obj: o.id, it, title: o.label ?? KIND_WORD[kind] ?? titleOf(o, o.a, "it"), open: false, anim: null, states: sts, forceKind: lk?.force === "bend" && sts.bent ? "bend" : null, blocks: ["cell", "gate", "passage", "door"].includes(kind), owner: o.lock.owner ?? null, items: [] };
        const ln = lk?.lineAt === "middle" ? lineOf(o, it, m) : null;
        if (e.blocks) e.rect = ln ? ln.rect : footRect(o, it, m);
        it.use = "b:door:" + ref; if (e.blocks) it.solid = false;
        // (a cell door or a gate: E from either side of its line, where Pip stands at the bars)
        if (ln) { it.useAt = ln.front; const pt = { id: "lock:" + o.id + ":b", n: "editor:lock", x: ln.back.x, y: ln.back.y, solid: false, decal: false, use: it.use, useAt: ln.back }; e.items.push(pt); F.items.push(pt); }
        LOCKS.set(ref, e);
      }
    }
    for (const s of doc.stairs ?? []) for (const e of LOCKS.values()) if (e.hatch && s.hatch?.object && (s.hatch.object === e.hatch || s.id === e.hatch)) e.hatchObj = s.hatch.object;
    // the building's keys: a master key's `opens`, a ring's `ring` (the lock panel's key rows), on the satchel item
    const IT = V.Inventory?.ITEMS;
    if (IT) {
      for (const k of doc.keys ?? []) {
        if (!IT[k.id]) IT[k.id] = { name: k.name ?? "A key", stack: 1, quest: true, key: true, lines: ["A little iron key.", "I wonder what it opens… oh wait, I know!"] };
        if (k.opens?.length) IT[k.id].opens = k.opens.slice(); else delete IT[k.id].opens;
        if (k.ring?.length) IT[k.id].ring = k.ring.slice(); else delete IT[k.id].ring;
        if (k.opens?.includes("*") || k.ring?.length) IT[k.id].lines = k.ring?.length ? ["Jingle jangle! A whole ring of keys.", "One of these opens it, I bet."] : ["A master key! It opens… lots of things."];
      }
      if (IT.keyRing && !IT.keyRing.ring) IT.keyRing.ring = RING0.slice();
    }
  }
  // a door line through the footprint's middle (the cell door, the gates: footprint w × (2w + 8), the leaf swings either
  // way): the strip that blocks the way, and where Pip stands on each side
  function lineOf(o, it, m) {
    const pw = +(o.params?.w ?? m?.params?.w?.def ?? 26), D = pw * 2 + 8, rot = it.rot ?? o.rot ?? "S", x = it.x ?? o.x, y = it.y ?? o.y ?? 0;
    if (rot === "E" || rot === "W") { const cy = y - (pw + 6) / 2; return { rect: { x0: x - 2, y0: cy - pw / 2, x1: x + 2, y1: cy + pw / 2 }, front: { x: x + 10, y: cy, face: "W" }, back: { x: x - 10, y: cy, face: "E" } }; }
    const ly = y - D / 2; return { rect: { x0: x - pw / 2, y0: ly - 2, x1: x + pw / 2, y1: ly + 2 }, front: { x, y: ly + 10, face: "N" }, back: { x, y: ly - 10, face: "S" } };
  }
  // the floor box a piece stands on (its front edge's middle at x, y; turned E / W: across; the diagonals: the box round it)
  function footRect(o, it, m) {
    const w = +(o.params?.w ?? m?.w ?? 24), d = +(o.params?.d ?? m?.d ?? 6), rot = it.rot ?? o.rot ?? "S", x = it.x ?? o.x, y = it.y ?? o.y ?? 0;
    if (rot === "E" || rot === "W") return { x0: x - d / 2, y0: y - w / 2 - d / 2, x1: x + d / 2, y1: y + w / 2 - d / 2 };
    if (rot === "S" || rot === "N") return { x0: x - w / 2, y0: y - d, x1: x + w / 2, y1: y };
    const r = (w + d) * 0.36; return { x0: x - r, y0: y - r * 1.4, x1: x + r, y1: y };
  }
  const isShut = (e) => isLocked(e.L) || !(e.open || e.broken);
  function stateFn(e) {
    const st0 = e.it?.st, S = e.states ?? {};
    return (c) => {
      if (e.broken === "bend" && S.bent) return S.bent;
      const lockedArt = isLocked(e.L) && S.locked;
      if (e.anim && G) { const k = clamp((G.t - e.anim.t0) / SWING_T, 0, 1); if (k < 1 && S.swing?.length) { const fr = e.anim.to ? k : 1 - k, i = Math.min(S.swing.length - 1, Math.floor(fr * S.swing.length)); return S.swing[i]; } }
      if (e.open && S.open) return S.open;
      if (lockedArt) return S.locked;
      if (e.kind === "window") return typeof st0 === "function" ? st0(c) : st0;
      return S.closed ?? (typeof st0 === "function" ? st0(c) : st0);
    };
  }
  function syncDoors(house) {
    const op = ls.get(openKey(), {}) ?? {}, br = ls.get(brokenKey(), {}) ?? {};
    for (const e of LOCKS.values()) {
      if (br[e.ref] && !e.broken) breakIt(e, br[e.ref], house);
      if (e.obj || e.kind === "window") { if (!e._loaded) { e._loaded = true; e.open = Boolean(op[e.ref]) && !isLocked(e.L); } if (e.open && isLocked(e.L)) e.open = false; }
      // (relock daily: the next game day the unlock is forgotten; relock on close: a door once it's swung shut with nobody
      // in it, a piece once it's shut)
      if (e.L.relock === "onClose" && !isLocked(e.L) && e.kind === "door" && e.d) {
        const k = house.doorK?.(e.d.id) ?? 0;
        if (k > 0.5) e.swung = true; else if (e.swung && k < 0.02) { e.swung = false; relock(e.L, "close"); }
      }
      const N = house.nav?.[e.f];
      if (e.rect && N?.add) {
        const id = "bLock_" + e.ref.replace(/\W/g, "_"), shut = e.kind === "door" ? isLocked(e.L) : isShut(e);
        if (shut) { if (!e.blocking) { N.add(Object.assign({ id }, e.rect)); e.blocking = true; } }
        else if (e.blocking) { N.remove(id); e.blocking = false; }
      }
      if (e.d) e.d.lock = Object.assign({}, e.L, { locked: isLocked(e.L) });   // (a swinging door model stays shut while it's locked)
      if (e.kind === "door") for (const it of e.items) { const F = house.FLOORS[e.f], i = F.items.indexOf(it); if (isLocked(e.L) && i < 0) F.items.push(it); else if (!isLocked(e.L) && i >= 0) F.items.splice(i, 1); }
      if ((e.obj || e.kind === "window") && e.it && !e.it.still && !e._st) { e._st = true; e.it.st = stateFn(e); }
    }
  }
  function setOpen(e, on, game) {
    if (Boolean(e.open) === Boolean(on)) return;
    e.open = Boolean(on); e.anim = { t0: game?.t ?? 0, to: e.open };
    const op = ls.get(openKey(), {}) ?? {}; if (e.open) op[e.ref] = 1; else delete op[e.ref]; ls.set(openKey(), op);
    game?.audio?.sfx?.(e.kind === "window" ? "latch" : e.kind === "cell" || e.kind === "cage" ? "clunk" : "door", { x: game.pc.x, y: game.pc.y, k: 0.45 });
    if (!e.open && e.L.relock === "onClose") relock(e.L, "close");
    if (H) syncDoors(H);
  }
  // the cellar's hatch (house.cellar owns its E): a locked hatch says so and takes the key / the pick first
  function wrapHatches(game, house, R) {
    const C0 = house.cellar; if (!C0?.owns || C0._locksWrapped) return;
    const hatchOf = (it) => { for (const e of LOCKS.values()) if (e.hatchObj && e.hatchObj === it.id && it.use === "hatch") return e; return null; };
    const lab0 = C0.label, use0 = C0.use;
    C0.label = (it, c) => { const e = hatchOf(it); if (e && isLocked(e.L) && !C0.hatchOpen?.()) return lockLabel(e.L, e.title, game, e); return lab0.call(C0, it, c); };
    C0.use = (it) => { const e = hatchOf(it); if (e && isLocked(e.L) && !C0.hatchOpen?.()) return tryLock(e.L, e.title, game, house, R, () => {}, null, e); return use0.call(C0, it); };
    // (relock on close: once the hatch is down again)
    const tick0 = C0.tick; if (typeof tick0 === "function") C0.tick = function (...a) { const r = tick0.apply(this, a); for (const e of LOCKS.values()) if (e.hatchObj && e.L.relock === "onClose" && !isLocked(e.L)) { const o = Boolean(C0.hatchOpen?.()); if (o) e.wasUp = true; else if (e.wasUp) { e.wasUp = false; relock(e.L, "close"); } } return r; };
    C0._locksWrapped = true;
  }
  // a building container's art: locked / open / closed where the piece has those states
  function containerArt(game, house) {
    for (const [cid, B] of Object.entries(RR?.containers ?? {})) {
      const F = house.FLOORS?.[B.floor], it = F?.items?.find((q) => q.id === B.obj); if (!it || it.still || it._lockArt) continue;
      const S = LK()?.statesOf?.(metaFor(it.n)) ?? {}; if (!S.locked && !S.open) continue;
      const st0 = it.st; it._lockArt = true;
      it.st = (c) => (game.storage?.isOpen && game.storage.openId === cid && S.open ? S.open : B.lock && isLocked(B.lock) && S.locked ? S.locked : typeof st0 === "function" ? st0(c) : st0 ?? S.closed ?? undefined);
    }
  }
  // (relock on close: a container's storage window shut)
  function wrapStorage(game) {
    const S = game.storage; if (!S || S._lockClose) return; S._lockClose = true;
    const close0 = S.close;
    S.close = function (...a) { const id = S.openId, r = close0.apply(this, a); const B = id && RR?.containers?.[id]; if (B?.lock?.relock === "onClose" && !isLocked(B.lock)) relock(B.lock, "close"); return r; };
  }
  // (a daily relock: the unlocks of yesterday forgotten, so a lock out of reach of tryLock still shuts in the art)
  function dailySweep() {
    const u = unlocked(), today = day(G); let dirty = false;
    const all = [...[...LOCKS.values()].map((e) => e.L), ...Object.values(RR?.containers ?? {}).map((B) => B.lock).filter(Boolean)];
    for (const L of all) { const q = u[L.id ?? "?"]; if (L.relock === "daily" && q && typeof q === "object" && q.day != null && q.day !== today) { delete u[L.id]; dirty = true; } }
    if (dirty) ls.set("pip-building-unlocked", u);
  }

  // ============================================================================================== the hooks
  let G = null, H = null, RR = null, acc = 0;
  function install(game, house, R) {
    G = game; H = house; RR = R; bid = R?.doc?.id ?? bid;
    try { tickItems(game, house); syncDoors(house); wrapHatches(game, house, R); containerArt(game, house); wrapStorage(game); dailySweep(); } catch (e) { console.warn("building contents:", e); }
    if (!house._contentsTick) {
      const tick0 = house.tick; house._contentsTick = true;
      let qa = 0;
      house.tick = (dt) => { tick0(dt); if ((acc += dt) > 2) { acc = 0; try { tickItems(G, H); dailySweep(); } catch (e) { /* */ } } if ((qa += dt) > 0.25) { qa = 0; try { syncDoors(H); } catch (e) { /* */ } } };
    }
    // (storage: a building container's filter)
    if (game.storage && !game.storage._filterHook) { game.storage._filterHook = true; game.storage.fits = (id, kind) => fits(game.storage.CONTAINERS[id]?.filter, kind); }
    return C;
  }
  function label(kind, ref, it, house, game) {
    switch (kind) {
      case "item": { const q = ITEMS_AT.get(ref); return q && !q.gone ? itemLabel(q) : null; }
      case "door": {
        const e = LOCKS.get(ref); if (!e) return null;
        if (isLocked(e.L) && !e.broken) return lockLabel(e.L, e.title, game, e);
        if (e.kind === "door" || e.kind === "hatch") return null;
        if (e.broken) return null;
        return (e.open ? "Close " : "Open ") + e.title;
      }
      case "box": { const B = RR?.containers?.[ref]; if (!B) return null; const L = B.lock; return L && isLocked(L) ? lockLabel(L, B.def.name, game) : null; }
    }
    return null;
  }
  // kind "box": true when the lock handled E (then() opens it once unlocked); false: not locked, open it as usual
  function use(kind, ref, it, house, game, then) {
    switch (kind) {
      case "item": { const q = ITEMS_AT.get(ref); return q && !q.gone ? takeItem(q, house, game) : false; }
      case "door": {
        const e = LOCKS.get(ref); if (!e) return false;
        if (e.kind === "door") { if (!isLocked(e.L)) { syncDoors(house); return false; } return tryLock(e.L, e.title, game, house, RR, () => { syncDoors(house); game.audio?.sfx?.("door", { x: game.pc.x, y: game.pc.y, k: 0.5 }); }, null, e); }
        if (e.broken === "bend") return false;
        if (isLocked(e.L)) return tryLock(e.L, e.title, game, house, RR, () => { syncDoors(house); }, e.owner, e);
        if (e.kind === "window" && e.broken) return false;
        setOpen(e, !e.open, game);
        return true;
      }
      case "box": { const B = RR?.containers?.[ref]; if (!B?.lock || !isLocked(B.lock)) { if (B?.def?.owner) owned(B.def.owner, house, game, "open"); return false; } return tryLock(B.lock, B.def.name, game, house, RR, then, B.def.owner ?? B.lock.owner ?? null); }
    }
    return false;
  }

  const C = { RARITY, BANDS, tables, table, roll, preview, fits, tagOf, condOk, day, itemOf, containerDef, prepare, install, label, use, beforeOpen, isLocked, unlock, relock, keyIn, pickIn, quickChance, lockLabel,
    skipDays(n = 1) { skip += n; return skip; }, rng: null, items: ITEMS_AT, doors: DOORS, locks: LOCKS, setFlag, setOpen: (ref, on) => { const e = LOCKS.get(ref); if (e && G) setOpen(e, on, G); return Boolean(e); },
    onCaught(fn) { CAUGHT.add(fn); return () => CAUGHT.delete(fn); },
    stats: () => [...LOCKS.values()].map((e) => ({ ref: e.ref, kind: e.kind, title: e.title, type: e.L.type, difficulty: diffOf(e.L), locked: isLocked(e.L), open: Boolean(e.open), broken: e.broken ?? null, blocking: Boolean(e.blocking) })) };
  V.Contents = C;
})(typeof window !== "undefined" ? window : globalThis);
