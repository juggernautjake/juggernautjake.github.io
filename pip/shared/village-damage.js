// Pip's Homestead: the damage model and breakables (creator PLAN §24, phase C36; owner decisions O56–O63). ONE pipeline for
// every hit — melee active frames, arrows and other shots, thrown things, falls, fire, explosions, scenes — made into a hit
// record with tags, measured on the unified scales (shared/scales.js), tested against the pieces that take part:
//   OFF BY DEFAULT (O56): a piece is breakable only when its placed instance, its Library override or its asset says so;
//     the material defaults (assets/combat/materials.json, §24.4) only fill in numbers. Everything else is PURE
//     PASS-THROUGH (O58): the swing whiffs exactly as it did, no hit-stop, no sound, no combo, nothing counted.
//   ONCE ON, ONLY PIP (O57): `by` "pip" (the default) | "anyone" | "npc" | { who: [ids], roles: [...] }.
//   A HIT THAT DOESN'T COUNT (too soft, the wrong tags, immune): a gentle deflect (a tink, a spark, 30 % hit-stop, a
//     one-pixel wobble, a hint quip at most once a minute per piece); feedback "silent" turns even that off. A hit just
//     short of the threshold (within the scales' chip ratio, 90 %) CHIPS it: a quarter of its damage is kept as wear and
//     the piece shows a scuffed / chipped look, so a ground pound (24) on toughness 4 (25) wears it down over a few.
//   IT COUNTS: wobble, a white flash, the material's particles and sound, a word, hit-stop (×0.6 for small things);
//     stages intact → scuffed (≤ 75 % HP) → cracked (≤ 40 %) → broken (0) → shattered / gone (an overkill, explosive or
//     pound); each stage's look from the piece's own states, its Village.Broken link, the structure's _broken twin, or
//     the auto overlays (shared/village-damage-art.js).
//   ON BREAK (§24.5): debris, a burst, the break sound (heard through the hearing model at its noise), loot from its
//     table (the bands: "good, not crazy", O61), its spill and its container's contents as pickups, a lamp out (and with
//     light "fire" a small contained fire: 6–20 s, 16 px, 3 hops, never the structure, never in the family's farmhouse
//     unless the building turns it on, O63), collision (a broken door is passable), the owner's gentle reaction (a gasp,
//     a line, a little nudge, a scold from Mom or GrandPip; never a fine or a fight, O59), flags, a P10 result, a scene,
//     the scene triggers' "damaged" / "broken", the events obj.damaged / obj.broken / obj.repaired, an optional chain.
//   RESPAWN AND REPAIR (O60): an owned piece is mended overnight by its owner; ownerless clutter (crates, straw) comes
//     back daily (its loot rolled again), plants weekly; documents and the structure never (unless a piece says so).
//     Pip can mend one himself where it says repairBy { item, take }. Saved per building:
//     localStorage "pip-building-damage:<building>" (test play: its own ":test" copy) = { "<floor>/<id>": { hp, stage,
//     day, t, by, broken, spill } }; the yard's dummy under "yard/<id>".
//   THE DUMMY: no HP unless the breakables switch for it is on (localStorage "pip-breakables-dummy" = "1", or the dev
//     console's "breakables dummy on"): then 60 HP of wicker, mended by GrandPip overnight. The story's own dummy break in
//     the storm (letter.js / aftermath.js) is untouched: nothing here runs while the story has the dummy.
// Hooks (small, anchored): engine/controller.js hitTargets → Pip.Controller.hooks.strike; bow.js arrows → arrow() and
// arrowStuck(); shared/village-house-draw.js → look(); Village.BuildingRun.install / label / use are wrapped here at load
// (no edit in village-building-run.js); devconsole.js reads Village.DevCommands.
//   Village.Damage = { MATERIALS, tagsOf(move, atk), resolve(o, name), hit(spec) / apply(hit, target), query(slot, x, y, r,
//     band), targets(), target(key), look(style, it, s, game, k), on(type, fn), install(game, house, R), debug, stats() }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Damage) return;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const r2 = (v) => Math.round(v * 100) / 100;
  const ls = {
    raw(k) { try { return localStorage.getItem(k); } catch { return null; } },
    get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* */ } },
  };
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const SC = () => V.Scales;
  // (the bundle's material table, else a tiny fallback so the game never breaks for want of data)
  const FALLBACK = {
    glass: { label: "Glass", toughness: 1, hpDefault: 3, works: [], immune: [], weak: { blunt: 1.5 }, hit: "tink", break: "shatter", debris: "db_glass_shards", particles: { type: "spark", colors: ["#ffffff"], n: 8 }, respawn: "never", noise: -8 },
    ceramic: { label: "Ceramic", toughness: 2, hpDefault: 8, works: ["blunt", "pierce", "throw", "fall", "explosive"], immune: ["fire", "frost"], weak: { blunt: 1.5, fall: 2 }, hit: "clink", break: "smash", debris: "db_crockery_shards", particles: { type: "crumb", colors: ["#ffffff"], n: 10 }, respawn: "never", noise: -12 },
    wood: { label: "Wood", toughness: 4, hpDefault: 60, works: ["blunt", "chop", "kick", "fire", "explosive"], immune: [], weak: { chop: 1.5, fire: 1.5 }, hit: "thockH", break: "woodCrash", debris: "db_wood_splinters", particles: { type: "crumb", colors: ["#a06c3c"], n: 10 }, respawn: "never", noise: -10, flammable: true },
  };
  const MATS = () => V.CombatData?.materials ?? FALLBACK;
  // (creator C37: the categories between the material and the asset: chairs lighter than tables, the owner 2026-10-07)
  const FALLBACK_CATS = { chair: { label: "Chairs", kinds: ["chair"], names: "chair|rocker|armchair", material: "wood", hp: 40, threshold: 14 } };
  const CATS = () => V.CombatData?.categories ?? FALLBACK_CATS;
  const MV = () => V.CombatData?.moves ?? { moves: {}, sets: {}, ammo: {}, other: {}, fallback: { types: ["blunt"], tags: ["punch", "melee"], band: [6, 26] } };
  const DAMAGE_TYPES = new Set(["blunt", "sharp", "pierce", "fire", "frost", "storm", "water", "magic", "shadow", "light", "explosive"]);
  // (the engine's own hit sounds play through Pip's audio; the rest through the farm's, with its walls and floors)
  const ENGINE_SFX = new Set(["thock", "thockH", "hitL", "hitM", "hitH", "squeak", "whiff"]);

  const D = { game: null, house: null, R: null, bid: "building", test: false, T: new Map(), byIt: new WeakMap(), grid: new Map(), any: false,
    fires: [], queue: [], pops: [], ev: new Map(), log: [], partT: [], acc: 0, facc: 0, dummy: null, wrapped: false };

  // ============================================================================================== the tags of a move
  function weaponTags(game) {
    const MT = MV().weaponTags ?? {}, w = game?.pc?.weapon, k = String(w?.kind ?? w?.id ?? "");
    return [...(MT[k] ?? []), ...(k ? ["item:" + k] : [])];
  }
  // a move's damage types, delivery tags, height band (and whether Pip's height adds): move-tags.json, else its set, its
  // weapon (the club swings), the fists
  function tagsOf(name, a = null, game = D.game) {
    const M = MV(), m = M.moves?.[name] ?? (a?.like ? M.moves?.[a.like] : null);   // (a.like: a move made from another's frames borrows its tags: the charged swing, the spin, creator C40)
    let base = m ?? (a?.set ? M.sets?.[a.set] : null) ?? (a?.weapon ? M.moves?.c_swing : null) ?? M.fallback ?? { types: ["blunt"], tags: ["punch"], band: [6, 26] };
    let types = (base.types ?? ["blunt"]).slice();
    const wt = a?.weapon ? weaponTags(game) : [];
    if (base.chop && wt.includes("chop")) types = base.chop.filter((t) => DAMAGE_TYPES.has(t));
    for (const t of wt) if (DAMAGE_TYPES.has(t) && !types.includes(t)) types.push(t);
    const tags = [...new Set([...(base.tags ?? []), ...(a?.tags ?? []), ...wt.filter((t) => !DAMAGE_TYPES.has(t)), "act:" + name])];
    return { types, tags, band: (base.band ?? [6, 26]).slice(), air: Boolean(base.air ?? a?.air), power: base.power ?? null };
  }
  function ammoTags(a) {
    const A = MV().ammo ?? {}, R = V.Ranged?.AMMO?.[a.ammo];
    const fam = a.fire ? "fire" : a.look === "stone" ? "stone" : R?.family === "bolt" ? "bolt" : R?.family && A[R.family] ? R.family : A[a.ammo] ? a.ammo : "arrow";
    const b = A[fam] ?? A.arrow ?? { types: ["pierce"], tags: ["arrow", "ranged"] };
    return { types: b.types.slice(), tags: [...b.tags, ...(a.ammo ? ["item:" + a.ammo] : [])] };
  }
  // a hit from a spec (the dev console, scenes, tests): { move } | { tags: "explosive fire" | [..] }, power, src
  function specHit(spec = {}) {
    const C = root.Pip?.Controller, move = spec.move ?? null;
    let types = [], tags = [], power = spec.power != null ? +spec.power : null;
    if (move) {
      const a = C?.ATK?.[move] ?? null, t = tagsOf(move, a);
      types = t.types; tags = t.tags;
      if (power == null) power = t.power ?? C?.ITEMS?.club?.stats?.power?.[move] ?? a?.pow ?? spec.pw ?? 1;   // (pw: the move's power where the controller isn't loaded: Node, the tests)
    }
    for (const w of (Array.isArray(spec.tags) ? spec.tags : String(spec.tags ?? "").split(/[\s,]+/)).filter(Boolean)) (DAMAGE_TYPES.has(w) ? types : tags).push(w);
    if (!types.length) types = tags.includes("explosive") ? ["explosive"] : ["blunt"];
    if (types.includes("explosive") && !tags.includes("explosive")) tags.push("explosive");
    return { src: spec.src ?? spec.by ?? "pip", by: move ?? "spec", types: [...new Set(types)], tags: [...new Set(tags)], power: power ?? 1, crit: false };
  }

  // ============================================================================================== the breakable block (§24.2)
  const metaOf = (n) => V.Interior?.sprites?.["3d"]?.[n]?.meta ?? null;
  // (the Library override: the editor's live one (the Workshop's, after a Save or a Preview), the test play's, the bundle's)
  const ovOf = (n) => { try { const w = V.Workshop?.overrides?.()?.[n]; if (w) return w; } catch { /* */ } return root.__TEST_OVERRIDES?.[n] ?? V.AssetOverrides?.[n] ?? null; };
  const NAME_GUESS = [[/glass|bottle|window|tumbler|lamp_chimney/, "glass"], [/vase|plate|cup|jug|teapot|bowl|saucer|china/, "ceramic"], [/crock|churn/, "stoneware"],
    [/crate|stool|shelf|fence|slat/, "lightwood"], [/wardrobe|counter|wagon|beam|armoire/, "heavywood"], [/lantern|bucket|tin|can\b/, "tin"], [/safe|stove|anvil|bars|cell|iron/, "iron"],
    [/basket|straw|hay|broom|dummy/, "wicker"], [/pillow|sack|rug|quilt|cushion/, "cloth"], [/book|paper|letter/, "paper"], [/pie|bread|cheese|apple|cake|fd_/, "food"], [/bush|flower|plant|herb/, "plant"]];
  const tagsOfAsset = (name) => { try { return [...(V.Tags?.of?.("asset:" + name) ?? [])]; } catch { return []; } };
  function guessWhy(name) {
    const g = V.CombatData?.guess ?? {}, M = MATS(), tags = tagsOfAsset(name);
    for (const t of tags) if (t.startsWith("kind:")) { const m = g.byKind?.[t.slice(5)]; if (m && M[m]) return { m, why: "its tag " + t }; }
    for (const t of tags) if (t.startsWith("material:")) { const m = g.byMaterial?.[t.slice(9)]; if (m && M[m]) return { m, why: "its tag " + t }; }
    for (const [re, m] of NAME_GUESS) if (re.test(String(name)) && M[m]) return { m, why: "its name", name: true };
    return { m: M.wood ? "wood" : Object.keys(M)[0], why: "the default", name: true };
  }
  const guessMaterial = (name) => guessWhy(name).m;
  // the category of an asset (creator C37): its kind:* tags first, then its name; null when none fits
  const CAT_RE = new Map();
  function categoryOf(name) {
    const C = CATS(); if (!C || !name) return null;
    const list = Object.entries(C).filter(([, c]) => c && typeof c === "object");
    const kinds = tagsOfAsset(name).filter((t) => t.startsWith("kind:")).map((t) => t.slice(5));
    for (const [id, c] of list) { const k = (c.kinds ?? []).find((q) => kinds.includes(q)); if (k) return { id, C: c, why: "its tag kind:" + k }; }
    for (const [id, c] of list) { if (!c.names) continue; let re = CAT_RE.get(c.names); if (!re) { try { re = new RegExp(c.names); } catch { re = /$^/; } CAT_RE.set(c.names, re); } if (re.test(String(name))) return { id, C: c, why: "its name" }; }
    return null;
  }
  // the asset behind a placed piece's drawn name (a recoloured variant draws under its own name)
  const baseOf = (o, name) => (typeof o?.a === "string" && !o.a.startsWith("custom:") && !o.a.startsWith("editor:") ? o.a : typeof o?.asset === "string" ? o.asset : name);
  const shortTag = (t) => String(t).replace(/^(damage|delivery):/, "");
  const shortKeys = (o) => Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [shortTag(k), v]));
  const blockOf = (b) => (b == null ? null : typeof b === "boolean" ? { on: b } : typeof b === "object" ? b : null);
  // most specific first: the placed instance → the Library override → the asset's meta → the material (numbers only) → off
  // (a Personal variant's own default: assets/custom/<id>.json overrides.meta.breakable, set in the Asset editor, creator C37)
  const customOf = (n) => { if (typeof n !== "string" || !n.startsWith("custom:")) return null; const c = root.__TEST_CUSTOM?.[n] ?? V.AssetsCustom?.[n]; return c?.overrides?.meta?.breakable ?? null; };
  function resolve(o, name, force = null) {
    const m = metaOf(name), ov = ovOf(name);
    const L = [blockOf(force), blockOf(o?.breakable), blockOf(ov?.meta?.breakable ?? ov?.breakable), blockOf(customOf(o?.a) ?? customOf(name)), blockOf(m?.breakable ?? m?.extra?.breakable)].filter(Boolean);
    if (!L.length) return null;
    const on = L.map((b) => b.on).find((v) => v !== undefined) ?? false;
    const B = Object.assign({}, ...L.slice().reverse());
    B.onBreak = Object.assign({}, ...L.slice().reverse().map((b) => b.onBreak ?? {}));
    // (creator C37: material → category → asset → instance; the category's material only when the asset's tags don't say)
    const base = baseOf(o, name), cat = categoryOf(base), K = cat?.C ?? {};
    let matId = B.material && MATS()[B.material] ? B.material : null;
    if (!matId) { const g = guessWhy(base); matId = g.name && K.material && MATS()[K.material] ? K.material : g.m; }
    const M = MATS()[matId];
    // (the tag chips write the registry's ids, damage:blunt / delivery:punch; a hit carries the short ones)
    const nd = B.needs ?? K.needs ?? null, needs = nd ? { any: (nd.any ?? []).map(shortTag), all: (nd.all ?? []).map(shortTag) } : { any: (M.works ?? []).slice(), all: [] };
    // (an own toughness outranks the category's threshold: the threshold then comes from the toughness on the scales)
    const thr = B.threshold ?? (B.toughness != null ? null : K.threshold ?? null);
    return {
      on: Boolean(on), by: B.by ?? "pip", material: matId, M, category: cat?.id ?? null, toughness: B.toughness ?? K.toughness ?? M.toughness ?? 3, hp: Math.max(1, +(B.hp ?? K.hp ?? M.hpDefault ?? 10)),
      threshold: thr, needs, immune: (B.immune ?? K.immune ?? M.immune ?? []).map(shortTag), weak: shortKeys(B.weak ?? K.weak ?? M.weak ?? {}), resist: shortKeys(B.resist ?? {}),
      stages: B.stages ?? "auto", onBreak: Object.assign({ swap: "auto", debris: "auto", fx: "auto", sound: "auto", shake: "auto", loot: null, spill: null, light: "off", collision: "auto", owner: "auto", flag: "", scene: "", result: null, noise: "auto", wires: [] }, B.onBreak),
      respawn: B.respawn ?? K.respawn ?? null, chain: B.chain ?? null, feedback: B.feedback ?? "deflect", owner: B.owner ?? null, repairBy: B.repairBy ?? null, weight: B.weight ?? null, height: B.height ?? null, title: B.title ?? null,
    };
  }
  // where each value of a piece's breakable comes from (creator C37: the inspector's "why" line): the placed instance → the
  // Library override → the asset → its category → its material → the default. trace(o, name, force) → { R, rows, category, guess }
  //   rows[field] = { value, from: "instance" | "library" | "asset" | "category" | "material" | "scales" | "guess" | "default" | "auto" }
  function trace(o, name, force = null) {
    const m = metaOf(name), ov = ovOf(name), base = baseOf(o, name), cat = categoryOf(base), g = guessWhy(base);
    const R = resolve(o, name, Object.assign({}, blockOf(force) ?? {}));
    const own = blockOf(o?.breakable), fz = blockOf(force), inst = own || fz ? Object.assign({}, fz ?? {}, own ?? {}) : null;
    const assetB = m && m.__ovBase && Object.prototype.hasOwnProperty.call(m.__ovBase, "breakable") ? m.__ovBase.breakable : m?.breakable ?? m?.extra?.breakable;
    const L = [["instance", inst], ["library", blockOf(ov?.meta?.breakable ?? ov?.breakable)], ["asset", blockOf(customOf(o?.a) ?? customOf(name) ?? assetB)]];
    const has = (v) => v !== undefined && v !== null && v !== "";
    const src = (k, sub) => { for (const [w, b] of L) if (b && has(sub ? b[sub]?.[k] : b[k])) return w; return null; };
    const fromCat = (k) => (cat && has(cat.C[k]) ? "category" : null);
    const rows = {}, put = (k, value, from, note = null) => { rows[k] = { value, from, note }; };
    put("on", R.on, src("on") ?? "default");
    put("by", R.by, src("by") ?? "default");
    put("material", R.material, src("material") ?? (g.name && cat?.C.material === R.material ? "category" : "guess"), g.why);
    put("hp", R.hp, src("hp") ?? fromCat("hp") ?? "material");
    put("toughness", R.toughness, src("toughness") ?? fromCat("toughness") ?? "material");
    const thr = R.threshold ?? (SC()?.threshold ? SC().threshold(R.toughness) : R.toughness * 6);
    put("threshold", thr, src("threshold") ?? (src("toughness") ? "scales" : fromCat("threshold")) ?? "scales", R.threshold == null ? "from toughness " + R.toughness + " on the scales" : null);
    for (const k of ["needs", "immune", "weak"]) put(k, k === "needs" ? R.needs : R[k], src(k) ?? fromCat(k) ?? "material");
    put("resist", R.resist, src("resist") ?? "default");
    put("respawn", R.respawn, src("respawn") ?? fromCat("respawn") ?? "default", R.respawn == null ? "an owner mends it overnight; else the material's (" + (R.M.respawn ?? "never") + ")" : null);
    for (const k of ["stages", "feedback", "chain", "repairBy", "owner", "weight", "title"]) put(k, R[k], src(k) ?? "default");
    for (const k of Object.keys(R.onBreak)) put("onBreak." + k, R.onBreak[k], src(k, "onBreak") ?? "auto");
    return { R, rows, category: cat ? { id: cat.id, label: cat.C.label ?? cat.id, why: cat.why } : null, guess: g, base };
  }
  // who may break it
  function byOk(by, src) {
    if (by === "anyone") return true;
    if (by === "pip" || by == null) return src === "pip";
    if (by === "npc") return src !== "pip" && src !== "world";
    if (typeof by === "object") {
      if (src === "world") return Boolean(by.world); if (by.who?.includes(src)) return true; if (src === "pip" && by.pip) return true;
      const c = D.game?.cast?.get?.(src); if (c && by.roles?.some((r) => (c.role ?? c.doc?.role) === r)) return true;
      // (creator C37: or any character carrying one of these tags (the universal tags: class:knight, trait:clumsy…))
      if (by.tags?.length && src !== "pip") { let tg = []; try { tg = [...(V.Tags?.of?.(c ?? { who: src }) ?? [])]; } catch { /* */ } if (by.tags.some((t) => tg.includes(t))) return true; }
      return false;
    }
    return src === by;
  }
  // (fire, a burst and a fall come from the world: they count wherever the piece is breakable at all)
  const srcOk = (B, src) => src === "world" ? B.by !== "none" : byOk(B.by, src);

  // ============================================================================================== the targets (§24.3.2)
  const CELL = 32;
  function geom(T) {
    const H = D.house, it = T.it;
    if (T.kind === "door") {
      const dw = T.dw, d = T.d;
      if (dw && dw.y0 != null) return box(dw.x - 4, dw.y0, dw.x + 4, dw.y1, 0, 56);
      if (dw && dw.x0 != null) return box(dw.x0, dw.y - 4, dw.x1, dw.y + 4, 0, 56);
      if (d) return box(d.cx - 4, d.cy - 12, d.cx + 4, d.cy + 12, 0, 56);
      return null;
    }
    if (!it) return null;
    const host = it.on ? H.itemById?.(T.slot, it.on.id) : null, m = metaOf(T.orig.n) ?? metaOf(it.n), sc = it._sc ?? 1;
    const x = host ? (host.x ?? 0) + it.on.dx : it.x ?? 0, y = host ? (host.y ?? 0) + it.on.dy : it.y ?? 0;
    const z0 = host ? (host.z ?? 0) + (it.on.dz ?? 0) : it.z != null && !it.wallOn ? it.z : 0;
    const h = T.kind === "window" ? +(T.o?.h ?? m?.h ?? 30) : (T.B.height ?? m?.h ?? m?.surface?.z ?? spriteH(T.orig.n, it) ?? 12) * (m?.h || m?.surface?.z ? sc : 1);
    if (T.kind === "window" || (!host && it.y == null)) { const w = (+(T.o?.w ?? 0) || m?.w || 24) * sc; return box(x - w / 2, (it.y ?? 0) - 6, x + w / 2, (it.y ?? 0) + 6, Math.max(0, z0 - 6), z0 + h); }
    let r = !host ? H.footOf?.(T.slot, it.id) : null;
    if (r && (!isFinite(r.x0) || r.x1 - r.x0 < 1)) r = null;
    if (!r) {
      const w = (m?.w ?? 10) * sc, d = (m?.d ?? 8) * sc, rot = it.rot ?? "S";
      r = rot === "E" || rot === "W" ? { x0: x - d / 2, y0: y - w, x1: x + d / 2, y1: y } : { x0: x - w / 2, y0: y - d, x1: x + w / 2, y1: y };
    }
    return box(r.x0, r.y0, r.x1, r.y1, z0, z0 + h);
  }
  // (a piece's height when its meta doesn't say: its 3D sprite's height above its foot)
  function spriteH(n, it) { try { const s = V.Interior?.get?.("3d", n, typeof it.st === "string" ? it.st : undefined, it.rot ?? "S"); return s?.ay ? Math.round(s.ay) : null; } catch { return null; } }
  const box = (x0, y0, x1, y1, z0, z1) => ({ x0, y0, x1, y1, z0, z1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
  function reindex() {
    D.grid.clear();
    for (const T of D.T.values()) {
      if (T.kind === "world") continue;
      T.g = geom(T); if (!T.g || T.gone) continue;
      let G = D.grid.get(T.slot); if (!G) D.grid.set(T.slot, (G = new Map()));
      for (let cx = Math.floor(T.g.x0 / CELL); cx <= Math.floor(T.g.x1 / CELL); cx++) for (let cy = Math.floor(T.g.y0 / CELL); cy <= Math.floor(T.g.y1 / CELL); cy++) { const k = cx + "," + cy; (G.get(k) ?? G.set(k, []).get(k)).push(T); }
    }
    D.any = [...D.T.values()].some((T) => T.B.on);
  }
  // the targets a circle (x, y, r; y squashed like the world's own hit test) and a height band touch, nearest first
  function query(slot, x, y, r, band = null) {
    const G = D.grid.get(slot); if (!G) return [];
    const seen = new Set(), out = [];
    for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++) for (let cy = Math.floor((y - r) / CELL); cy <= Math.floor((y + r) / CELL); cy++) {
      for (const T of G.get(cx + "," + cy) ?? []) {
        if (seen.has(T)) continue; seen.add(T);
        const g = T.g; if (!g || T.gone) continue;
        if (band && (g.z1 < band.z0 || g.z0 > band.z1)) continue;
        const dx = Math.max(g.x0 - x, 0, x - g.x1), dy = Math.max(g.y0 - y, 0, y - g.y1) * 1.3, d = Math.hypot(dx, dy);
        if (d < r) out.push({ T, d: d + Math.hypot(g.cx - x, (g.cy - y) * 1.3) * 0.01 });
      }
    }
    return out.sort((a, b) => a.d - b.d).map((q) => q.T);
  }

  // ============================================================================================== counting (§24.3.3)
  function verdict(hit, T) {
    const B = T.B;
    if (!B.on || T.gone || T.broken) return { v: "pass" };
    if (!srcOk(B, hit.src)) return { v: "pass" };
    const all = new Set([...hit.types, ...hit.tags]);
    const need = B.needs.any ?? [], needAll = B.needs.all ?? [];
    if (need.length && !need.some((t) => all.has(t))) return { v: "deflect", why: "needs", need };
    if (needAll.length && !needAll.every((t) => all.has(t))) return { v: "deflect", why: "needs", need: needAll };
    const live = hit.types.filter((t) => !B.immune.includes(t));
    if (!live.length) return { v: "deflect", why: "immune", type: hit.types[0] };
    const base = SC()?.damage ? SC().damage({ power: hit.power, strength: hit.strength }, {}) : hit.power * 10;
    let k = 1; for (const t of all) if (B.weak[t] != null && !B.immune.includes(t)) k = Math.max(k, +B.weak[t] || 1);
    let rk = 1; for (const t of live) if (B.resist[t] != null) rk = Math.min(rk, +B.resist[t]);
    const dmg = r2(base * k * rk);
    let thr = B.threshold ?? (SC()?.threshold ? SC().threshold(B.toughness) : B.toughness * 6);
    if (thr == null) { if (all.has("explosive") || need.some((t) => /^(x|item|act):/.test(t) && all.has(t))) thr = 0; else return { v: "deflect", why: "tough", dmg }; }
    if (dmg >= thr) return { v: "count", dmg, thr };
    const chip = SC()?.preset?.chip ?? 0.9;
    if (dmg >= thr * chip) return { v: "chip", dmg, thr };
    return { v: "deflect", why: "soft", dmg, thr };
  }
  function stageOf(T) {
    if (T.broken) return T.shattered ? "shattered" : "broken";
    const f = T.hp / T.hpMax;
    return f <= 0.4 ? "cracked" : f <= 0.75 ? "scuffed" : T.chipped ? "chipped" : "intact";
  }
  // one hit on one target; ctx: { pc, info (a melee swing), arrow, quiet }
  function apply(hit, T, ctx = {}) {
    const r = verdict(hit, T);
    if (r.v === "pass") return r;
    const g = T.g ?? geom(T), H = D.house, o = T.kind === "world" ? { x: 0, y: 0 } : H.origin(T.slot);
    const at = T.kind === "world" ? { x: T.o.x, y: T.o.y, z: 24 } : { x: o.x + g.cx, y: o.y + g.cy, z: (g.z0 + g.z1) / 2 };
    if (r.v === "deflect") { deflect(T, r, hit, at, ctx); return r; }
    const dmg = take(T, hit, r);
    T.lastBy = hit.src;
    countFx(T, r, hit, at, ctx, dmg);
    emitEv("obj.damaged", T, { hit, dmg, hp: T.hp, verdict: r.v });
    if (T.hp <= 0) breakIt(T, { hit, at, depth: ctx.depth ?? 0 });
    else { setStage(T); save(T); }
    log({ t: D.game?.t ?? 0, key: T.key, v: r.v, dmg, hp: T.hp, by: hit.by, src: hit.src });
    return Object.assign(r, { applied: dmg, hp: T.hp });
  }
  const log = (e) => { D.log.push(e); if (D.log.length > 60) D.log.shift(); };
  // the HP a counted hit takes (a chip keeps a quarter), and whether it breaks or shatters: ONE rule for the game and the
  // editor's "Hit it with…" sandbox (creator C37: the test matches the game)
  function take(T, hit, r) {
    const before = T.hp, dmg = r.v === "chip" ? Math.max(1, Math.round(r.dmg * 0.25)) : r.dmg;
    T.hp = Math.max(0, r2(T.hp - dmg));
    if (r.v === "chip") T.chipped = true;
    const all = new Set([...hit.types, ...hit.tags]);
    if (T.hp <= 0) { r.v = "break"; T.shattered = dmg >= 2 * before || all.has("explosive") || (all.has("pound") && T.B.material !== "wood"); }
    return dmg;
  }
  // ---- the sandbox (creator C37): a resolved block hit with the real verdict and counting, nothing drawn or saved
  //   sandbox(B) → { T, hit(spec) → { v, why, dmg, applied, hp, hpMax, stage }, reset() }; hitsToBreak(B, spec, max) → { n, first, rows }
  //   TOOLS: the "Hit it with…" list; verdicts(B) → [{ id, label, n, first, text }] ("breaks in 3 club hits", "a jab deflects")
  function sandbox(B, opt = {}) {
    const T = { key: "sandbox", kind: opt.kind ?? "piece", id: "sandbox", B, hp: B.hp, hpMax: B.hp, stage: "intact" };
    return {
      T,
      hit(spec) {
        const hit = spec && spec.types ? spec : specHit(spec ?? {});
        if (T.broken) return { v: "already", hp: 0, hpMax: T.hpMax, stage: stageOf(T), hit };
        const r = verdict(hit, T);
        if (r.v === "pass" || r.v === "deflect") return Object.assign(r, { hp: T.hp, hpMax: T.hpMax, stage: stageOf(T), hit });
        const dmg = take(T, hit, r); if (T.hp <= 0) T.broken = true;
        return Object.assign(r, { applied: dmg, hp: T.hp, hpMax: T.hpMax, stage: stageOf(T), hit });
      },
      reset() { Object.assign(T, { hp: T.hpMax, broken: false, shattered: false, chipped: false, stage: "intact" }); },
    };
  }
  const TOOLS = [
    { id: "jab", label: "a jab", unit: ["jab", "jabs"], group: "fists", spec: { move: "jab", pw: 1 } },
    { id: "club", label: "the club", unit: ["club hit", "club hits"], spec: { move: "c_swing", pw: 1.6 } },
    { id: "kick", label: "a kick", unit: ["kick", "kicks"], spec: { move: "kick", pw: 1.9 } },
    { id: "pound", label: "a ground pound", unit: ["ground pound", "ground pounds"], spec: { move: "pound" } },
    { id: "dawnbringer", label: "Dawnbringer", unit: ["slash", "slashes"], spec: { move: "swordSlash1", power: 5 } },
    { id: "axe", label: "an axe", unit: ["chop", "chops"], spec: { tags: "sharp chop swing melee", power: 2.4 } },
    { id: "arrow", label: "an arrow", unit: ["arrow", "arrows"], spec: { tags: "pierce arrow ranged", power: 3 } },
    { id: "fireArrow", label: "a fire arrow", unit: ["fire arrow", "fire arrows"], spec: { tags: "pierce fire arrow ranged", power: 3 } },
    { id: "stone", label: "a thrown stone", unit: ["stone", "stones"], spec: { tags: "blunt stone ranged", power: 1 } },
    { id: "fire", label: "fire", unit: ["second of fire", "seconds of fire"], per: 0.5, spec: { tags: "fire area", power: 0.6, src: "world" } },
    { id: "explosive", label: "an explosive", unit: ["blast", "blasts"], spec: { tags: "explosive area", power: 20, src: "world" } },
  ];
  function hitsToBreak(B, spec, max = 60) {
    const S = sandbox(B), rows = [];
    for (let i = 0; i < max; i++) { const r = S.hit(spec); rows.push(r); if (r.v === "break") return { n: i + 1, first: rows[0].v, rows }; if (r.v === "pass" || (r.v === "deflect" && i === 0)) break; }
    return { n: null, first: rows[0]?.v ?? "pass", why: rows[0]?.why ?? null, rows };
  }
  function verdicts(B, tools = TOOLS) {
    return tools.map((t) => {
      const q = hitsToBreak(B, t.spec), u = t.unit ?? ["hit", "hits"];
      let text;
      if (!B.on) text = t.label + " passes through (it isn't breakable)";
      else if (q.first === "pass") text = t.label + ": not a target (who can break it)";
      else if (q.n == null) text = t.label + " " + (q.why === "immune" ? "does nothing (immune)" : q.why === "needs" ? "doesn't work on it" : "deflects");
      else if (t.per) text = t.label + " burns through it in " + Math.max(1, Math.round(q.n * t.per)) + " s";
      else text = "breaks in " + q.n + " " + (q.n === 1 ? u[0] : u[1]) + (q.first === "chip" ? " (chips it down)" : "");
      return { id: t.id, label: t.label, group: t.group ?? null, n: q.n, first: q.first, why: q.why ?? null, text };
    });
  }

  // ============================================================================================== feedback (§24.3.4)
  function sfx(name, at, k = 0.7) {
    const game = D.game; if (!game || !name) return;
    if (ENGINE_SFX.has(name)) { try { game.pipAudio?.sfx?.(name); } catch { /* */ } return; }
    try { game.audio?.sfx?.(name, { x: at.x, y: at.y, k }); } catch { /* */ }
  }
  function burst(at, P, n, k = 1, dir = null) {
    const vil = D.game?.vil; if (!vil || !P) return;
    // (the budget: no more than 200 of these alive at once, however big the chain)
    const now = D.game.t; D.partT = D.partT.filter((q) => q.until > now);
    const live = D.partT.reduce((s, q) => s + q.n, 0), room = Math.max(0, 200 - live), m = Math.min(room, Math.round(n));
    if (!m) return;
    const cols = P.colors ?? ["#ffffff"], type = P.type ?? "crumb", dx = dir ? dir[0] : 0;
    for (let i = 0; i < m; i++) vil.parts.push({ type, x: at.x + rnd(-3, 3), y: at.y + rnd(-2, 2), z: Math.max(2, at.z + rnd(-3, 3)), vx: (rnd(-30, 30) + dx * 20) * k, vy: rnd(-10, 10) * k, vz: rnd(20, 60) * k, t: 0, life: rnd(0.6, 1.2), c: pick(cols), s: rnd(0, 6), grav: type === "dust" || type === "sparkle" ? 0 : 260 });
    D.partT.push({ n: m, until: now + 1.2 });
  }
  const reduced = (game) => { if (game?.settings?.reduceMotion != null) return Boolean(game.settings.reduceMotion); try { return Boolean(root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches); } catch { return false; } };
  const QUIPS = {
    soft: ["Too tough for that!", "Hmm, that's not going to do it.", "Ow. It's sturdier than it looks."],
    fists: ["Too tough for fists!", "My knuckles say no."],
    tough: ["I'd need something BIG for that.", "Not even a scratch.", "That's not budging for anything I've got."],
    sharp: ["I need something sharper.", "I'd need a blade for that."],
    fire: ["Fire won't touch this."], blunt: ["Whacking it won't help."], explosive: ["I'd need something BIG for that.", "Not even a scratch."],
  };
  function deflect(T, r, hit, at, ctx) {
    if (T.B.feedback === "silent") return;
    const pc = ctx.pc ?? D.game?.pc, M = T.B.M;
    T.wv = (T.wv ?? 0) + 0.6 * (Math.random() < 0.5 ? -1 : 1);
    sfx(V.Sfx?.forMaterial?.(T.B.material, "deflect") ?? "tink", at, 0.35);   // (creator C72: the material's own deflect)
    burst(at, { type: "spark", colors: ["#fff1a8", "#ffffff"] }, 2, 0.4);
    if (ctx.info && pc) pc.hitstop = Math.max(pc.hitstop ?? 0, 0.3 * Math.min(0.15, 0.03 + hit.power * 0.017) * (pc.stats?.hitstop ?? 1));
    // (a hint, once a minute per piece)
    const now = D.game?.t ?? 0;
    if (hit.src === "pip" && pc?.say && now - (T.quipT ?? -99) > 60) {
      T.quipT = now;
      const fists = hit.tags.includes("punch") || hit.tags.includes("kick");
      const key = r.why === "immune" ? (r.type === "fire" ? "fire" : r.type === "blunt" ? "blunt" : "soft") : r.why === "needs" ? (r.need.includes("explosive") && r.need.length === 1 ? "explosive" : r.need.includes("sharp") && !r.need.includes("blunt") ? "sharp" : "soft") : r.why === "tough" ? "tough" : fists ? "fists" : "soft";
      setTimeout(() => pc.say(pick(QUIPS[key] ?? QUIPS.soft), "neutral"), 250);
    }
  }
  function countFx(T, r, hit, at, ctx, dmg) {
    const game = D.game, pc = ctx.pc ?? game?.pc, M = T.B.M, info = ctx.info;
    const dir = hit.dir ?? (info?.v) ?? [Math.random() < 0.5 ? -1 : 1, 0];
    const small = (T.weight ?? 10) <= 15;
    T.wv = (T.wv ?? 0) + (dir[0] || (Math.random() - 0.5)) * Math.min(3, 0.8 + dmg / 12);
    T.flash = 0.09;
    const P = M.particles ?? null, n = (P?.n ?? 8) * (r.v === "chip" ? 0.35 : r.v === "break" ? 0 : 0.6);
    if (n) burst(at, P, n, 0.7, dir);
    if (r.v !== "break") sfx(V.Sfx?.forMaterial?.(T.B.material, "hit") ?? M.hit, at, r.v === "chip" ? 0.45 : 0.8);   // (C72: the material's hit event)
    const word = r.v === "chip" ? "Chip!" : r.v === "break" ? pick(M.breakWords ?? ["Crash!"]) : pick(M.words ?? ["Thock!"]);
    if (info && pc) {
      // (a counted swing: the combo and the hit-stop as on the dummy, the move's word, pip.hit for the listeners)
      pc.comboN = pc.time - pc.comboT < 1.4 ? pc.comboN + 1 : 1; pc.comboT = pc.time; pc.chainHits++;
      pc.hitstop = Math.max(pc.hitstop ?? 0, Math.min(0.15, 0.03 + hit.power * 0.017) * (small ? 0.6 : 1) * (pc.stats?.hitstop ?? 1));
      info.sfx?.(info.a.sfx);
      info.fx?.("hit", { x: at.x - dir[0] * 4, y: at.y, z: Math.max(8, at.z), pow: hit.power, dir, word, fin: Boolean(info.a.fin), combo: pc.comboN, shake: 0 });
      info.emit?.("pip.hit", { move: info.name, target: "piece:" + D.bid + "/" + T.key, power: hit.power, combo: pc.comboN, finisher: Boolean(info.a.fin), weapon: info.a.weapon ?? null, piece: T.key });
      pc.hitLog?.push({ move: info.name, target: "piece:" + T.key, t: pc.time });
      if (hit.crit) game?.vil?.parts?.push({ type: "word", text: "Critical!", x: at.x, y: at.y, z: 46, vx: 0, vy: 0, vz: 12, t: 0, life: 1.0, c: "#ffd27a", s: 1 });
    } else if (game?.renderer?.fx && !ctx.quiet) game.renderer.fx("hit", { x: at.x, y: at.y, z: Math.max(6, at.z), pow: Math.min(2, hit.power), dir, word, fin: r.v === "break", combo: 0, shake: 0 });
  }

  // ============================================================================================== stages and looks (§24.3.5)
  const statesOf = (n) => metaOf(n)?.states ?? [];
  const brokenLinks = (n) => { try { return V.Broken?.of?.(n) ?? []; } catch { return []; } };
  const BROKEN_PREF = ["shattered", "in pieces", "smashed", "broken", "staved in", "kicked", "splintered", "legs gone", "snapped leg", "collapsed", "dented", "back snapped", "split top", "tipped", "broken wheel"];
  function chooseState(sts, shatter) {
    const L = sts.filter((s) => s !== "cracked" && s !== "whole");
    if (!L.length) return sts[0] ?? null;
    if (shatter) { for (const p of BROKEN_PREF) if (L.includes(p)) return p; return L[L.length - 1]; }
    for (const p of ["dented", "broken", "back snapped", "snapped leg", "kicked", "staved in", "in pieces", "shattered", "smashed", "legs gone"]) if (L.includes(p)) return p;
    return L[0];
  }
  // a window opening: its structure twin `<name>_broken` with damage cracked / broken / shattered (a variant look)
  function windowLook(T, dmg) {
    const it = T.it, base = T.orig.n, bn = base + "_broken";
    if (!metaOf(bn)) return false;
    const R = V.BuildingRun;
    it.n = bn; delete it.vn; delete it.view;
    try { const vn = R?._variant?.(bn, Object.assign({}, R._lookOpts?.(bn, T.o) ?? {}, { params: Object.assign({}, T.o?.params ?? {}, { damage: dmg, seed: 1 + (T.seed % 9) }) })); if (vn) it.vn = vn; } catch { /* the twin's default look */ }
    return true;
  }
  // (creator C37: a stage's look picked in the Breakable panel: "overlay:cracked" | "state:<s>" | "<piece>:<state>" |
  // "remove"; "auto" or nothing: the lookup below)
  function stageLookOf(T, st) {
    const S = T.B?.stages; if (!S || S === "auto") return null;
    const v = Array.isArray(S) ? S.find((q) => q && (q.stage === st || q.at === st))?.show : S[st];
    return typeof v === "string" && v && v !== "auto" ? v : null;
  }
  function applyLook(T, sl) {
    const it = T.it; if (!it) return null;
    if (sl === "remove" || sl === "gone") return "gone";
    if (sl.startsWith("overlay:")) { T.overlay = sl.slice(8); return "overlay"; }
    if (sl.startsWith("state:")) { it.st = sl.slice(6); return "state"; }
    const [n, st] = sl.split(":"); if (!metaOf(n)) return null;
    it.n = n; if (st) it.st = st; else delete it.st; delete it.vn; return "piece";
  }
  function setStage(T) {
    const st = stageOf(T), it = T.it; T.stage = st;
    if (T.kind === "world" || T.kind === "door" || !it) return;
    T.overlay = null;
    if (st === "intact") return;
    if (T.kind === "window") delete it.view;   // (its live view through the glass gives way to the damaged pane)
    { const sl = stageLookOf(T, st); if (sl && sl !== "remove" && applyLook(T, sl)) return; }
    if (st === "cracked") {
      if (T.kind === "window" && windowLook(T, "cracked")) return;
      const own = statesOf(T.orig.n);
      if (own.includes("cracked")) { it.st = "cracked"; return; }
      const link = brokenLinks(T.orig.n).find((l) => l.name !== T.orig.n && statesOf(l.name).includes("cracked"));
      if (link) { it.n = link.name; it.st = "cracked"; delete it.vn; return; }
      T.overlay = "cracked"; return;
    }
    T.overlay = st === "chipped" ? "chipped" : "scuffed";
  }
  function brokenLook(T, shatter) {
    const it = T.it, sw = T.B.onBreak.swap;
    if (T.kind === "door") { const d = T.d; if (d?.n) { const ms = metaOf(d.n)?.broken ?? metaOf(d.n)?.extra?.broken ?? ["kicked"]; d.state = shatter && ms.includes("splintered") ? "splintered" : ms.includes("kicked") ? "kicked" : ms[0]; } return "door"; }
    if (!it) return "none";
    if (sw === "remove") return "gone";
    if (typeof sw === "string" && sw.startsWith("state:")) { it.st = sw.slice(6); return "state"; }
    if (typeof sw === "string" && sw !== "auto" && sw.includes(":")) { const [n, s] = sw.split(":"); it.n = n; it.st = s; delete it.vn; return "piece"; }
    { const sl = stageLookOf(T, shatter ? "shattered" : "broken") ?? (shatter ? stageLookOf(T, "broken") : null); if (sl) { const how = applyLook(T, sl); if (how) return how; } }
    if (T.kind === "window") { if (windowLook(T, shatter ? "shattered" : "broken")) return "twin"; delete it.view; T.overlay = "cracked"; return "overlay"; }
    const L = brokenLinks(T.orig.n), own = L.filter((l) => l.name === T.orig.n && l.state), other = L.filter((l) => l.name !== T.orig.n);
    if (own.length) { it.st = chooseState(own.map((l) => l.state), shatter); return "own"; }
    if (other.length) { const l = other[0], sts = statesOf(l.name); it.n = l.name; it.st = l.state ?? (sts.length ? chooseState(sts, shatter) : undefined); delete it.vn; return "link"; }
    if (shatter && (T.weight ?? 10) <= 15) return "gone";   // (a small thing in pieces is gone; a chair or a crate slumps, broken)
    T.overlay = "slumped"; return "overlay";
  }

  // ============================================================================================== on break (§24.5)
  const F = (slot) => D.house?.FLOORS?.[slot];
  function removeItem(slot, it) { const L = F(slot)?.items, i = L?.indexOf(it) ?? -1; if (i >= 0) L.splice(i, 1); }
  function addItem(slot, it) { const L = F(slot)?.items; if (L && !L.includes(it)) L.push(it); }
  function navOf(slot) { return D.house?.nav?.[slot] ?? null; }
  function clearRects(T) {
    const N = navOf(T.slot); if (!N?.obstacles || T.rects) return;
    const id = T.id, mine = (r) => r.id === id || (typeof r.id === "string" && (r.id.startsWith(id + "p") || new RegExp("^" + id.replace(/\W/g, "\\$&") + "\\d+$").test(r.id)));
    T.rects = N.obstacles().filter((r) => r.kind === "extra" && mine(r)).map((r) => ({ id: r.id, x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 }));
    for (const r of T.rects) N.remove(r.id);
  }
  function restoreRects(T) { const N = navOf(T.slot); if (N?.add && T.rects) for (const r of T.rects) N.add(Object.assign({}, r)); T.rects = null; }
  const brokenKey = () => "pip-building-broken:" + D.bid;
  function doorEntry(T) { return V.Contents?.locks?.get?.(T.fid + "/" + T.id) ?? V.Contents?.locks?.get?.(T.slot + "/" + T.id) ?? null; }
  function breakIt(T, opts = {}) {
    const game = D.game, H = D.house, quiet = Boolean(opts.quiet), B = T.B, M = B.M, ob = B.onBreak;
    T.broken = true; T.hp = 0; T.stage = T.shattered ? "shattered" : "broken";
    const g = T.g ?? geom(T), o = H.origin(T.slot), at = opts.at ?? { x: o.x + g.cx, y: o.y + g.cy, z: (g.z0 + g.z1) / 2 };
    // 1. the look
    let look = brokenLook(T, T.shattered);
    if (look === "gone") { T.gone = true; T.overlay = null; if (T.it) removeItem(T.slot, T.it); }
    if (T.it && T.kind !== "door") { if (T.orig.use != null) delete T.it.use; }
    // the debris at its foot
    const deb = ob.debris === "auto" ? M.debris : ob.debris;
    if (deb && deb !== "none" && metaOf(deb) && T.kind !== "door") {
      const it = { id: "dmg-debris~" + T.id, n: deb, st: T.shattered || T.gone ? "scatter" : "few", x: Math.round(g.cx), y: Math.round(T.kind === "window" ? 8 : g.y1 + 1), rot: "S", solid: false, sortY: g.y0 - 0.5, _debris: true };
      T.debris = it; addItem(T.slot, it); D.byIt.set(it, null);
    }
    if (!quiet) {
      burst(at, M.particles, (M.particles?.n ?? 8) * (T.shattered ? 1.7 : 1.2), 1, opts.hit?.dir);
      if (M.particles?.dust) burst({ ...at, z: 2 }, { type: "dust", colors: ["#d8cfb8"] }, M.particles.dust, 0.4);
      // 2. the sound (through the walls and floors), Pip's word
      sfx(ob.sound === "auto" ? V.Sfx?.forMaterial?.(B.material, "break") ?? M.break : ob.sound, at, 0.95);   // (C72: the material's break event)
      const wt = B.weight ?? T.weight ?? 10;
      if ((ob.shake === "auto" ? wt >= 60 : Boolean(ob.shake)) && !reduced(game)) game?.renderer?.fx?.("shake", { k: 1.2 });
    }
    // 3. drops and loot (the bands: "good, not crazy")
    if (!quiet && ob.loot && V.Contents?.roll) { try { const got = V.Contents.roll(ob.loot, { game }); got.forEach((q, i) => spill(T, q.kind, q.n, "l" + i)); } catch (e) { console.warn("breakables: loot", e); } }
    // 4. what was in it
    if (!quiet) {
      let i = 0;
      for (const q of ob.spill?.items ?? []) { const n = Array.isArray(q.n) ? Math.round(rnd(q.n[0], q.n[1] + 0.99) - 0.5) : Math.max(1, +q.n || 1); for (let j = 0; j < n; j++) spill(T, q.kind, 1, "s" + i++); }
      const cid = T.o?.container ? String(T.o.container.id || "c_" + T.o.id) : null, S = game?.storage;
      if (cid && S?.get) { try { const box = S.get(cid); for (const s of (box?.slots ?? []).filter(Boolean)) { spill(T, s.kind, s.n, "c" + i++); } if (box?.slots) box.slots.fill(null); S.save?.(); } catch (e) { console.warn("breakables: spill", e); } }
    }
    // 5. the light goes out (a lamp, a lantern), or catches (light: "fire")
    if (T.it?.lamp) { const R = V.BuildingRun; T.lampPrev = R?.fix?.has?.(T.it.lamp) ? R.fix.get(T.it.lamp) : undefined; R?.fix?.set?.(T.it.lamp, false); if (!quiet && ob.light === "fire") ignite(T.slot, g.cx, g.cy, 0, T); }
    // 6. collision: a broken door is passable; a piece that's gone leaves the way clear; "low" rubble you step over
    const col = ob.collision === "auto" ? (T.kind === "door" || T.gone ? "clear" : "keep") : ob.collision;
    if (T.kind === "door") {
      const e = doorEntry(T);
      if (e) { V.Contents.unlock?.(e.L); const b = ls.get(brokenKey(), {}) ?? {}; b[e.ref] = "kick"; ls.set(brokenKey(), b); e.broken = "kick"; e.open = true; for (const it of e.items ?? []) removeItem(e.f, it); }
      if (col === "clear") clearRects(T);
    } else if (col === "clear" || col === "low") clearRects(T);
    // 7. the owner, 8. consequences, the events
    if (!quiet) {
      react(T, ob.noise === "auto" ? M.noise ?? -12 : +ob.noise);
      if (ob.flag) V.Contents?.setFlag?.(ob.flag);
      if (ob.result) try { V.Interact?.run?.(ob.result, { who: "pip", it: T.it, at }); } catch (e) { console.warn("breakables: result", e); }
      if (ob.scene) setTimeout(() => { try { game?.scenes?.play?.(ob.scene); } catch (e) { console.warn("breakables: scene", e); } }, 400);
      try { game?.scenes?.triggers?.event?.("broken", { obj: T.id, building: D.bid, floor: T.fid, by: T.lastBy }); } catch { /* */ }
      emitEv("obj.broken", T, { shattered: T.shattered, look });
      chainOf(T, opts.depth ?? 0);
    }
    // Pip's own repair, where the piece says so
    if (B.repairBy && T.it && !T.gone) T.it.use = "b:dmg:" + T.key;
    reindex(); save(T);
  }
  // a pickup popping out of it (the satchel's items as the map editor's placed items: shared/village-contents.js)
  function spill(T, kind, n, tag, at = null, pop = true) {
    const C = V.Contents; if (!C?.items || !kind) return null;
    const g = T.g ?? geom(T), id = "dmg~" + T.id + "~" + tag, ref = T.slot + "/" + id;
    const ang = rnd(0, Math.PI * 2), dist = rnd(9, 18), tx = at?.x ?? Math.round(g.cx + Math.cos(ang) * dist), ty = at?.y ?? Math.round(clamp(g.y1 + 4 + Math.sin(ang) * dist * 0.6, 4, (F(T.slot)?.D ?? 200) - 4));
    const it = { id, n: metaOf("item_" + kind) ? "item_" + kind : "item_apple", x: pop ? g.cx : tx, y: pop ? g.cy : ty, rot: "S", solid: false, use: "b:item:" + ref };
    C.items.set(ref, { ref, kind, n: Math.max(1, n | 0), respawn: "never", owner: null, story: false, flag: null, F: T.slot, it, gone: false });
    addItem(T.slot, it);
    if (pop) D.pops.push({ it, x0: g.cx, y0: g.cy, x1: tx, y1: ty, t: 0 });
    (T.spills ??= []).push({ ref, kind, n, x: tx, y: ty, tag });
    return it;
  }

  // ---- the owner (§24.5 step 7): a gasp, a line, a little nudge; never a fine, a fight or a lock-out (O59)
  const OWNER_LINES = {
    mom: { glass: ["Pip! Oh, my good glass!", "Goodness, sweetie! Mind the glass!"], ceramic: ["Pip! My good vase!", "Oh, sweetie… that was my mother's."], wood: ["Pip! Not the furniture, sweetie!", "Oh, my chair! …We'll ask Grandpa to mend it."],
      any: ["Pip! Careful, sweetie, that was mine.", "Oh dear. Well… accidents happen. Gently next time, sweetie."], scold: ["No more whacking things in the house, mister.", "Outside for the rough stuff, all right, sweetie?"] },
    grandpip: { any: ["Ho! Easy there, sprout. Things break.", "Well, there goes that. I'll mend it tonight.", "Mind your swings in here, sprout."], scold: ["The dummy's for whacking, sprout. Not my things.", "Hm. Outside with that, sprout."] },
  };
  function ownerOf(T) {
    const o = T.o ?? {}, f = T.f;
    const own = T.B.owner ?? o.owner ?? o.item?.owner ?? o.container?.owner ?? null; if (own) return own;
    const g = T.g; if (!g || !f) return null;
    const room = (f.rooms ?? []).find((r) => (r.area?.rects ?? []).some((q) => g.cx >= q[0] && g.cx < q[2] && g.cy >= q[1] && g.cy < q[3]));
    return room?.owner ?? null;
  }
  function whereIs(who, slot) {
    const H = D.house, game = D.game;
    const fo = H.followers?.[who];
    if (fo && fo.floor === slot && !/asleep|bed/.test(String(game.vil?.house?.inside?.[who] ?? ""))) return { x: fo.x, y: fo.y };
    const c = game.cast?.list?.().find((x) => x.id === who);
    if (c && c.floor === slot) { const o = H.origin(slot); return { x: c.x - o.x, y: c.y - o.y }; }
    return null;
  }
  function react(T, db) {
    const who = T.owner ?? ownerOf(T), game = D.game, vil = game?.vil;
    if (!who || who === "pip" || T.B.onBreak.owner === false || T.B.onBreak.owner === "none") return null;
    const p = whereIs(who, T.slot), g = T.g; if (!p || !g) return null;
    const d = Math.hypot(p.x - g.cx, p.y - g.cy);
    const heard = d < 130 || (SC()?.dbAt ? SC().dbAt(db, d) >= -30 : d < 200);
    if (!heard) return null;
    const L = OWNER_LINES[who], mat = T.B.material, value = mat === "glass" || mat === "ceramic" ? 2 : mat === "lightwood" || mat === "wicker" ? 1 : 2;
    const day = V.Contents?.day?.(game) ?? 0, once = who + "|" + T.key + "|" + day;
    if (D.reacted?.has(once)) return null; (D.reacted ??= new Set()).add(once);
    D.lastReaction = { who, key: T.key, t: game.t, d: Math.round(d) };
    const say = (line, mood, dur, delay) => setTimeout(() => { try { if (vil?.npcs?.[who]) vil.say(who, line, mood, dur); else game.pc?.say?.("Oops… that was theirs.", "neutral"); } catch { /* */ } }, delay);
    if (vil?.npcs?.[who] && L) {
      say(who === "mom" ? "Oh!" : "Ho!", "surprised", 1.0, 150);
      const lines = (L[mat === "lightwood" || mat === "heavywood" ? "wood" : mat] ?? L.any);
      say(pick(lines), "neutral", 2.6, 1300);
      if (L.scold && (D.scolds = (D.scolds ?? 0) + 1) % 2 === 0) say(pick(L.scold), "neutral", 2.4, 4200);
    } else if (game.cast?.get?.(who)) { try { game.cast.nudge?.(who, -value); } catch { /* */ } say("", "neutral", 0, 600); }
    setTimeout(() => game.pc?.say?.(pick(["Sorry!", "Eep! Sorry!", "I'll be more careful!", "Oops… sorry!"]), "neutral"), 2600);
    emitEv("obj.noticed", T, { who, d: Math.round(d) });
    return { who, d };
  }

  // ---- chains (§24.6): a burst, what stood on it falls, it catches fire; capped (4 hops, 12 pieces a frame)
  function chainOf(T, depth) {
    const c = T.B.chain; if (!c || depth >= 4) return;
    const g = T.g; if (!g) return;
    if (c === "spill" || c?.spill) { for (const U of D.T.values()) if (U !== T && U.slot === T.slot && U.it?.on?.id === T.id) D.queue.push({ T: U, hit: { src: "world", by: "fall", types: ["blunt"], tags: ["fall"], power: 1 }, depth: depth + 1 }); }
    if (c === "ignite" || c?.ignite) ignite(T.slot, g.cx, g.cy, depth, T);
    if (c?.radius) {
      const tags = c.hit?.tags ?? ["explosive"], types = tags.filter((t) => DAMAGE_TYPES.has(t));
      for (const U of query(T.slot, g.cx, g.cy, c.radius)) if (U !== T) D.queue.push({ T: U, hit: { src: "world", by: "chain", types: types.length ? types : ["blunt"], tags: [...tags, "area"], power: c.hit?.power ?? 3 }, depth: depth + 1 });
    }
  }
  // an area burst anywhere (a powder keg later; the dev console and the tests now)
  function explode(slot, x, y, radius = 24, power = 20, src = "world") {
    const hit = { src, by: "explode", types: ["explosive"], tags: ["explosive", "area"], power };
    const out = [];
    for (const T of query(slot, x, y, radius)) out.push({ key: T.key, ...apply(hit, T, { quiet: false }) });
    return out;
  }

  // ---- the contained fire (O63): small, short, never the structure, never in the family's farmhouse unless turned on
  function fireAllowed() {
    const doc = D.R?.doc; if (!doc) return false;
    return fireFor(doc).on;
  }
  function ignite(slot, x, y, hops = 0, src = null) {
    if (!fireAllowed() || hops > 3 || D.fires.length >= 4) return false;
    if (D.fires.some((f) => f.slot === slot && Math.hypot(f.x - x, f.y - y) < 6)) return false;
    const t = D.game?.t ?? 0;
    const FT = D.fireTime ?? [6, 20];
    D.fires.push({ slot, x, y, t0: t, until: t + rnd(FT[0], FT[1]), hops, src: src?.key ?? null, acc: 0 });
    sfx("match", toWorld(slot, x, y, 4), 0.6);
    return true;
  }
  const toWorld = (slot, x, y, z = 0) => { const o = D.house.origin(slot); return { x: o.x + x, y: o.y + y, z }; };
  function tickFires(dt) {
    const game = D.game, vil = game.vil, H = D.house;
    for (let i = D.fires.length - 1; i >= 0; i--) {
      const f = D.fires[i];
      if (game.t >= f.until) { D.fires.splice(i, 1); const at = toWorld(f.slot, f.x, f.y, 4); for (let k = 0; k < 4; k++) vil.parts.push({ type: "smoke", x: at.x + rnd(-2, 2), y: at.y, z: 6 + k * 2, vx: rnd(-2, 2), vy: 0, vz: rnd(5, 9), t: -k * 0.2, life: 1.6, s: 0.6, c: "#9a94a4" }); sfx("blow", at, 0.4); emitEv("fire.out", null, { slot: f.slot, x: f.x, y: f.y }); continue; }
      if (H.inside && H.floor === f.slot && Math.random() < dt * 14) { const at = toWorld(f.slot, f.x + rnd(-3, 3), f.y, 2); vil.parts.push({ type: "flame", x: at.x, y: at.y, z: rnd(1, 6), vx: rnd(-3, 3), vy: 0, vz: rnd(14, 24), t: 0, life: rnd(0.3, 0.6), s: 1 }); if (Math.random() < 0.3) vil.parts.push({ type: "smoke", x: at.x, y: at.y, z: 10, vx: rnd(-2, 2), vy: 0, vz: rnd(6, 10), t: 0, life: 1.4, s: 0.6, c: "#b8b0c4" }); }
      f.acc += dt; if (f.acc < 0.5) continue; f.acc = 0;
      // (it heats what's flammable within 16 px: fire damage, and a piece that burns through can carry it on, 3 hops at most)
      for (const T of query(f.slot, f.x, f.y, 16)) {
        if (T.key === f.src || !T.B.M.flammable || T.B.M.structure || T.kind === "door" || T.kind === "window") continue;
        const r = apply({ src: "world", by: "fire", types: ["fire"], tags: ["fire", "area"], power: 0.6 }, T, { quiet: true });
        if (r.v === "break" && f.hops < 3) ignite(T.slot, T.g?.cx ?? f.x, T.g?.cy ?? f.y, f.hops + 1, T);
      }
    }
  }

  // ============================================================================================== respawn and repair (§24.6)
  function ruleOf(T) {
    const r = T.B.respawn; if (r != null) return r;
    if (T.B.M.structure && T.kind !== "piece") return "never";
    if (T.owner ?? ownerOf(T)) return { repair: { who: "owner", after: "night" } };
    return T.B.M.respawn ?? "never";
  }
  function due(T, rec, today) {
    const r = ruleOf(T);
    if (!r || r === "never") return false;
    if (r === "daily") return today - rec.day >= 1;
    if (r === "weekly") return today - rec.day >= 7;
    if (typeof r === "object" && r.days) return today - rec.day >= +r.days;
    if (typeof r === "object" && r.repair) {
      const a = r.repair.after ?? "night";
      if (a === "night") return today > rec.day;
      const m = /^hours:(\d+(?:\.\d+)?)$/.exec(a); if (m) { const now = D.game?.vil?.clock?.now?.() ?? Date.now(); return now - (rec.gt ?? rec.t) >= +m[1] * 3600e3; }
      return false;
    }
    return false;
  }
  function restore(T, why = "repair") {
    const H = D.house;
    if (T.kind === "world") return restoreDummy(T, why);
    const it = T.it;
    if (it) {
      it.n = T.orig.n; if (T.orig.st === undefined) delete it.st; else it.st = T.orig.st;
      if (T.orig.vn) it.vn = T.orig.vn; else delete it.vn;
      if (T.orig.view) it.view = T.orig.view;
      if (T.orig.use != null) it.use = T.orig.use; else delete it.use;
      if (T.gone) addItem(T.slot, it);
      if (it.lamp) { const R = V.BuildingRun; if (T.lampPrev === undefined) R?.fix?.delete?.(it.lamp); else R?.fix?.set?.(it.lamp, T.lampPrev); }
    }
    if (T.kind === "door") {
      if (T.d) T.d.state = T.orig.dstate;
      const e = doorEntry(T); if (e) { const b = ls.get(brokenKey(), {}) ?? {}; delete b[e.ref]; ls.set(brokenKey(), b); e.broken = null; e.open = false; if (e.L?.locked) V.Contents.relock?.(e.L); }
    }
    if (T.debris) { removeItem(T.slot, T.debris); T.debris = null; }
    restoreRects(T);
    Object.assign(T, { hp: T.hpMax, broken: false, gone: false, shattered: false, chipped: false, overlay: null, stage: "intact", wv: 0, flash: 0 });
    reindex(); unsave(T);
    if (H.inside && H.floor === T.slot && T.g) { const at = toWorld(T.slot, T.g.cx, T.g.cy); for (let i = 0; i < 6; i++) D.game.vil.parts.push({ type: "sparkle", x: at.x + rnd(-6, 6), y: at.y, z: rnd(4, 20), vx: 0, vy: 0, vz: 8, t: 0, life: 1.2, c: "#fff1a8" }); }
    emitEv("obj.repaired", T, { why });
  }
  function tickRespawn() {
    const today = V.Contents?.day?.(D.game) ?? 0, S = ls.get(saveKey(), {}) ?? {};
    for (const T of D.T.values()) { if (!T.broken && T.kind !== "world") continue; const rec = S[T.key]; if (rec && due(T, rec, today)) restore(T, typeof ruleOf(T) === "object" ? "repaired" : "respawn"); }
  }

  // ---- Pip's repair (repairBy { item, take }): E on the broken piece with them
  function label(ref) {
    const T = D.T.get(ref); if (!T?.broken || T.gone || !T.B.repairBy) return null;
    const RB = T.B.repairBy, inv = D.game?.inv, has = (k) => !k || (inv?.slots ?? []).some((s) => s?.kind === k);
    if (!has(RB.item)) return null;
    return "Mend the " + String(T.title ?? "it").replace(/^(a|an|the) /i, "") + (RB.take && !has(RB.take) ? " (needs " + RB.take + ")" : "");
  }
  function use(ref) {
    const T = D.T.get(ref), game = D.game, pc = game?.pc; if (!T?.broken || !T.B.repairBy || !pc) return false;
    const RB = T.B.repairBy, inv = game.inv, slotOf = (k) => (inv?.slots ?? []).findIndex((s) => s?.kind === k);
    if (RB.item && slotOf(RB.item) < 0) { pc.say("I'd need a " + RB.item + " to mend that."); return true; }
    if (RB.take && slotOf(RB.take) < 0) { pc.say("I need some " + RB.take + " first."); return true; }
    if (RB.take) inv.take(slotOf(RB.take));
    const at = toWorld(T.slot, T.g?.cx ?? 0, T.g?.cy ?? 0);
    for (let i = 0; i < 3; i++) setTimeout(() => sfx("clunk", at, 0.5), 200 + i * 380);
    setTimeout(() => { restore(T, "pip"); pc.say(pick(["Tap, tap, tap… good as new!", "There! Mended."]), "happy"); }, 1350);
    return true;
  }

  // ============================================================================================== saving (per building)
  const saveKey = () => "pip-building-damage:" + D.bid + (D.test ? ":test" : "");
  function save(T) {
    const S = ls.get(saveKey(), {}) ?? {}, game = D.game;
    if (!T.broken && T.hp >= T.hpMax && !T.chipped) { if (S[T.key]) { delete S[T.key]; ls.set(saveKey(), S); } return; }
    const was = S[T.key];
    S[T.key] = { hp: T.hp, stage: T.stage, day: was?.broken && T.broken ? was.day : V.Contents?.day?.(game) ?? 0, t: was?.broken && T.broken ? was.t : Date.now(), gt: game?.vil?.clock?.now?.() ?? Date.now(), by: T.lastBy ?? null, broken: Boolean(T.broken), shattered: Boolean(T.shattered), chipped: Boolean(T.chipped), ...(T.spills?.length ? { spill: T.spills } : {}), ...(T.kind === "world" && T.o?.broken ? { dir: T.o.broken.dir } : {}) };
    ls.set(saveKey(), S);
  }
  function unsave(T) { const S = ls.get(saveKey(), {}) ?? {}; if (S[T.key]) { delete S[T.key]; ls.set(saveKey(), S); } T.spills = []; }
  function load() {
    const S = ls.get(saveKey(), {}) ?? {}, picked = ls.get("pip-building-picked:" + D.bid, {}) ?? {};
    for (const [key, rec] of Object.entries(S)) {
      const T = D.T.get(key); if (!T || T.kind === "world") continue;
      T.hp = clamp(+rec.hp || 0, 0, T.hpMax); T.chipped = Boolean(rec.chipped); T.lastBy = rec.by ?? null;
      if (rec.broken) { T.shattered = Boolean(rec.shattered); breakIt(T, { quiet: true }); }
      else setStage(T);
      // (what spilled out and hasn't been picked up yet lies where it fell)
      T.spills = [];
      for (const q of rec.spill ?? []) if (!picked[q.ref]) spill(T, q.kind, q.n, q.tag, { x: q.x, y: q.y }, false); else T.spills.push(q);
    }
  }

  // ============================================================================================== the events
  function on(type, fn) { (D.ev.get(type) ?? D.ev.set(type, new Set()).get(type)).add(fn); return () => D.ev.get(type)?.delete(fn); }
  function emitEv(type, T, data = {}) {
    const d = Object.assign({ type, key: T?.key ?? null, obj: T?.id ?? null, building: D.bid, floor: T?.fid ?? null, material: T?.B?.material ?? null }, data);
    for (const fn of [...(D.ev.get(type) ?? []), ...(D.ev.get("*") ?? [])]) { try { fn(d); } catch (e) { console.warn("breakables: " + type, e); } }
    if (type === "obj.damaged") { try { D.game?.scenes?.triggers?.event?.("damaged", { obj: T?.id, building: D.bid, floor: T?.fid, by: data.hit?.src }); } catch { /* */ } }
  }

  // ============================================================================================== the hit paths
  // melee: the controller's swing, after the world's own targets (the dummy, the trees); 0 = nothing breakable touched
  function strike(pc, info) {
    if (!D.any || !D.game || !pc.inside || !D.house || info.max <= 0) return 0;
    const H = D.house, slot = H.floor; if (!D.grid.has(slot)) return 0;
    const o = H.origin(slot), cx = info.cx - o.x, cy = info.cy - o.y;
    const spec = tagsOf(info.name, info.a), z = spec.air ? (pc.z ?? 0) : 0;
    const list = query(slot, cx, cy, info.a.rad + 6, { z0: spec.band[0] + z, z1: spec.band[1] + z }).filter((T) => T.B.on && !T.broken && srcOk(T.B, "pip"));
    if (!list.length) return 0;   // (pure pass-through: not a target)
    const pow = info.power() * (pc.stats?.attackPower ?? 1), crit = Boolean(V.Attacks?.takeCrit?.());
    let n = 0;
    for (const T of list.slice(0, info.max)) {
      const hit = { src: "pip", by: info.name, types: spec.types, tags: spec.tags, power: pow, crit, dir: info.v, weapon: info.a.weapon ?? null };
      const r = apply(hit, T, { pc, info });
      if (r.v !== "pass") n++;
    }
    return n;
  }
  // a shot (bow.js, each sub-step): null when there's nothing breakable here (the flight as before); "hit" / "fly" indoors
  function arrow(a, game) {
    const pc = game.pc, H = D.house;
    if (!D.any || !pc?.inside || !H) return null;
    const slot = H.floor; if (!D.grid.has(slot)) return null;
    const o = H.origin(slot), x = a.x - o.x, y = a.y - o.y, Fl = F(slot);
    // (the owner, 2026-10-07: an arrow aimed at a wall-mounted breakable — a high window, a picture, a lamp on the wall —
    // arcs up to it rather than passing under it: the first one on its line within its range sets the height it climbs to)
    if (a.aimKey === undefined) aimArrow(a, slot, x, y);
    if (a.aimKey) { const u = clamp((a.went - a.aimW0) / Math.max(1, a.aimD), 0, 1); a.z = a.aimZ0 + (a.aimZ - a.aimZ0) * u + Math.sin(u * Math.PI) * 5; }
    const z = a.z ?? 19;
    const list = query(slot, x, y, 3, { z0: z - 4, z1: z + 4 }).filter((T) => T.B.on && !T.broken && srcOk(T.B, "pip"));
    const stop = (why, id = null) => { a.flying = false; a.done = true; D.lastArrow = { why, id, x: Math.round(x), y: Math.round(y), z: Math.round(z), went: Math.round(a.went), aim: a.aimKey ?? null }; // (indoors it drops where it stopped; Pip gathers it straight back, to keep the satchel honest)
      if (a.look !== "stone" || a.ammo) { try { game.inv?.add?.(a.ammo ?? "arrow", 1); } catch { /* */ } }
      game.audio?.sfx?.(why === "wall" ? "thunk" : "thump", { x: a.x, y: a.y, k: 0.5 }); return "hit"; };
    if (list.length) {
      const T = list[0], t = ammoTags(a), hit = { src: "pip", by: "arrow", types: t.types, tags: t.tags, power: a.power ?? 1, crit: Boolean(a.crit), dir: [a.vx, a.vy] };
      const r = apply(hit, T, { arrow: a });
      if (r.v !== "pass") {
        if (a.fire && T.B.M.flammable && !T.B.M.structure && T.kind === "piece") ignite(slot, T.g?.cx ?? x, T.g?.cy ?? y, 0, T);
        // (a pane it broke: the arrow flies on through; anything else stops it)
        if (r.v === "break" && (T.kind === "window" || T.B.material === "glass")) return "fly";
        return stop("piece");
      }
    }
    // (the floor's edges and its walls and solid furniture stop it, as the ground does outside)
    if (a.went >= a.range || x < 2 || y < 2 || x > (Fl?.W ?? 320) - 2 || y > (Fl?.D ?? 200) - 2) return stop("wall");
    const N = navOf(slot); if (N?.obstacles) for (const r of N.obstacles()) if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1 && !String(r.id).startsWith("bLock_") && obstacleH(slot, r.id) >= z - 2) return stop("wall", r.id);
    return "fly";
  }

  // a piece hung on a wall or set high in it: windows, pictures, wall lamps, shelves (wallOn, no y, or the wall-mount layer)
  const isWallPiece = (T) => T.kind === "window" || Boolean(T.it && !T.it.on && (T.it.wallOn || T.it.y == null || T.o?.layer === "wall-mount" || T.o?.wall));
  function aimArrow(a, slot, x, y) {
    a.aimKey = null;
    const L = Math.hypot(a.vx, a.vy) || 1, ux = a.vx / L, uy = a.vy / L, left = Math.min(260, Math.max(0, (a.range ?? 200) - (a.went ?? 0)));
    for (let d = 0; d <= left; d += 4) {
      const T = query(slot, x + ux * d, y + uy * d, 3).find((q) => isWallPiece(q) && q.B.on && !q.broken && srcOk(q.B, "pip"));
      if (!T) continue;
      const g = T.g, mid = (g.z0 + g.z1) / 2;
      if (mid <= 23) return;   // (low enough: the straight shot reaches it)
      a.aimKey = T.key; a.aimZ = clamp(mid, g.z0 + 4, g.z1 - 4); a.aimZ0 = a.z ?? 19; a.aimW0 = a.went ?? 0; a.aimD = Math.max(4, d);
      return;
    }
  }
  // (how tall a nav obstacle stands: the walls always stop a shot; a low piece (a counter, a chest) lets it fly over)
  const OBH = new Map();
  function obstacleH(slot, id) {
    const k = slot + "|" + id; if (OBH.has(k)) return OBH.get(k);
    const m = /^(.+?)(p\d+|\d+)?$/.exec(String(id)), it = D.house.itemById?.(slot, id) ?? (m ? D.house.itemById?.(slot, m[1]) : null);
    const m2 = it ? metaOf(it.n) : null, h = it ? (m2?.h ?? m2?.surface?.z ?? 99) : 99;   // (its top: the height things stand on it at)
    OBH.set(k, h); return h;
  }
  // ---- the dummy (the yard): HP only behind the breakables switch; the story's scripted break untouched
  const DUMMY_KEY = "pip-breakables-dummy";
  const dummyOn = () => ls.raw(DUMMY_KEY) === "1";
  function dummyTarget(o) {
    if (!dummyOn() || !o || o.kind !== "dummy") return null;
    const key = "yard/" + o.id; let T = D.T.get(key);
    if (!T) {
      const B = resolve(null, "dummy", { on: true, material: "wicker", hp: 60, owner: "grandpip", respawn: { repair: { who: "grandpip", after: "night" } }, needs: { any: ["blunt", "sharp", "pierce", "fire", "explosive"], all: [] } });
      T = { key, kind: "world", slot: "yard", fid: "yard", id: o.id, o, B, hpMax: B.hp, hp: B.hp, stage: "intact", orig: {}, title: "the dummy" };
      const rec = (ls.get(yardKey(), {}) ?? {})[key];
      if (rec) { T.hp = clamp(+rec.hp || 0, 0, T.hpMax); if (rec.broken && !o.broken) { T.broken = true; o.broken = { t0: -99, dir: rec.dir ?? 1, byDamage: true }; o.hittable = false; } }
      D.T.set(key, T);
    }
    return T;
  }
  const storyBusy = (game) => { const st = game.story?.state?.(); return Boolean(st && st.phase && st.phase !== "idle") || Boolean(game.story?.isOpen); };
  function dummyHit(o, hit) {
    const game = D.game; if (!game || storyBusy(game)) return null;
    const T = dummyTarget(o); if (!T || o.broken) return null;
    const r = verdict(hit, T); if (r.v === "pass" || r.v === "deflect") return r;
    const dmg = r.v === "chip" ? Math.max(1, Math.round(r.dmg * 0.25)) : r.dmg;
    T.hp = Math.max(0, r2(T.hp - dmg)); T.lastBy = hit.src;
    if (T.hp <= 0) breakDummy(T); else dsave(T);
    emitEv("obj.damaged", T, { hit, dmg, hp: T.hp });
    return Object.assign(r, { hp: T.hp });
  }
  // (the dummy's own HP lives in the yard's save, whichever building is loaded)
  const yardKey = () => "pip-building-damage:yard";
  function dsave(T) { const S = ls.get(yardKey(), {}) ?? {}; S[T.key] = { hp: T.hp, broken: Boolean(T.broken), day: S[T.key]?.broken && T.broken ? S[T.key].day : V.Contents?.day?.(D.game) ?? 0, t: Date.now(), dir: T.o.broken?.dir ?? 1 }; ls.set(yardKey(), S); }
  function breakDummy(T) {
    const game = D.game, vil = game.vil, o = T.o, pc = game.pc, s = 1;
    const other = game.world.all().find((q) => q.kind === "dummy" && q !== o), dir = Math.sign(o.x - (other?.x ?? pc.x)) || 1;
    T.broken = true; o.broken = { t0: game.t, dir, byDamage: true }; o.hittable = false; o.wobble = 0; o.wv = 0;
    for (let i = 0; i < 22; i++) vil.parts.push({ type: i % 3 ? "leaf" : "crumb", x: o.x + rnd(-5, 5) * s, y: o.y + rnd(-2, 3) * s, z: rnd(14, 34) * s, vx: (rnd(-40, 40) + dir * 25) * s, vy: rnd(-8, 12) * s, vz: rnd(20, 70) * s, t: 0, life: rnd(1.2, 2.2), c: pick(["#e8cf7a", "#d8b85a", "#f2e2a0"]), s: rnd(0, 6), grav: 200 });
    sfx("crack", o, 1); sfx("whack", o, 1); setTimeout(() => sfx("thump", o, 1), 650);
    if (!reduced(game)) game.renderer?.fx?.("shake", { k: 1.0 });
    setTimeout(() => pc.say?.(pick(["Whoa! I broke it!", "Oops… GrandPip's going to have to fix that one."]), "excited"), 500);
    dsave(T); emitEv("obj.broken", T, {});
  }
  function restoreDummy(T, why) {
    const o = T.o; if (o.broken?.byDamage) { o.broken = null; o.hittable = true; o.stormHits = 0; o.wobble = 0; }
    T.broken = false; T.hp = T.hpMax;
    const S = ls.get(yardKey(), {}) ?? {}; delete S[T.key]; ls.set(yardKey(), S);
    for (let i = 0; i < 6; i++) D.game.vil.parts.push({ type: "sparkle", x: o.x + rnd(-6, 6), y: o.y, z: rnd(8, 34), vx: 0, vy: 0, vz: 8, t: 0, life: 1.2, c: "#fff1a8" });
    emitEv("obj.repaired", T, { why });
  }
  function tickDummy() {
    if (!dummyOn()) return;
    const today = V.Contents?.day?.(D.game) ?? 0, S = ls.get(yardKey(), {}) ?? {};
    for (const o of D.game.world?.all?.() ?? []) { if (o.kind !== "dummy") continue; const T = dummyTarget(o), rec = S["yard/" + o.id]; if (T?.broken && rec && today > rec.day && !storyBusy(D.game)) restoreDummy(T, "repaired"); }
  }
  // the game's events (pip.hit on the dummy): seen through game.attacks' listener, wrapped once at install
  function onGameEvent(type, d) {
    if (type !== "pip.hit" || !d || !dummyOn()) return;
    const o = D.game?.world?.get?.(d.target); if (o?.kind !== "dummy") return;
    const a = root.Pip?.Controller?.ATK?.[d.move] ?? null, t = tagsOf(d.move, a);
    dummyHit(o, { src: "pip", by: d.move, types: t.types, tags: t.tags, power: d.power ?? 1 });
  }
  function arrowStuck(a, o, game) {
    if (o?.kind !== "dummy" || !dummyOn()) return;
    const t = ammoTags(a); dummyHit(o, { src: "pip", by: "arrow", types: t.types, tags: t.tags, power: a.power ?? 1, crit: Boolean(a.crit) });
  }
  // thrown things (the satchel's Throw): what they land on indoors, and the dummy outside
  function tickThrown() {
    const game = D.game, H = D.house, pc = game.pc;
    for (const o of game.world?.all?.() ?? []) {
      if (!o.thrown || !o.falling || o._dmgHit || (o.z ?? 0) > 30) continue;
      const hit = { src: "pip", by: "throw", types: ["blunt"], tags: ["throw", "thrown", "item:" + o.kind], power: 0.6 + Math.min(2, (V.Inventory?.ITEMS?.[o.kind]?.weight ?? 1) * 0.1) };
      if (pc.inside && H && D.any && D.grid.has(H.floor)) {
        const og = H.origin(H.floor), T = query(H.floor, o.x - og.x, o.y - og.y, 4, { z0: (o.z ?? 0) - 3, z1: (o.z ?? 0) + 5 }).find((q) => q.B.on && !q.broken);
        if (T) { o._dmgHit = true; const r = apply(hit, T, {}); if (r.v !== "pass") { o.vx *= -0.3; o.vy *= -0.3; } }
      } else if (!pc.inside && dummyOn()) {
        const dm = game.world.all().find((q) => q.kind === "dummy" && !q.broken && Math.hypot(q.x - o.x, (q.y - o.y) * 1.3) < 7);
        if (dm) { o._dmgHit = true; dummyHit(dm, hit); }
      }
    }
  }

  // ============================================================================================== the look (both styles)
  function look(style, it, s, game, k) {
    const T = D.byIt.get(it); if (!T) return null;
    let c = s.c, ax = s.ax;
    if (T.overlay && V.DamageArt) { const c2 = V.DamageArt.look(c, T.overlay, T.seed, style); if (c2 && c2 !== c) { ax += V.DamageArt.padOf(c2); c = c2; } }
    if (T.flash > 0 && V.DamageArt) c = V.DamageArt.flash(c);
    if (T.wv && Math.abs(T.wv) > 0.05) ax -= Math.round(Math.sin(game.t * 42) * T.wv * k);
    if (c === s.c && ax === s.ax) return null;
    return Object.assign({}, s, { c, ax });
  }

  // ---- the editor's live preview (creator C37): the map editor's game view draws a piece's stage, wobble and flash through
  // look() as the game does. preview(it, { overlay, flash, wv, seed }) (null clears) · previewLook(name, stage, B, opt) →
  // { n, st, overlay, gone, how }: the look the game would pick for that stage (own states, links, twins, overlays)
  function preview(it, p) { if (!it) return null; if (!p) { D.byIt.delete(it); return null; } const q = Object.assign({ B: { M: {} }, seed: 1, wv: 0, flash: 0, overlay: null, preview: true }, p); D.byIt.set(it, q); return q; }
  function previewLook(name, stage, B, opt = {}) {
    const it = { id: "preview", n: name, st: opt.st, x: 0, y: 0 }, T = { kind: opt.kind ?? "piece", it, o: opt.o ?? {}, orig: { n: name, st: opt.st }, B, weight: opt.weight ?? 10, seed: opt.seed ?? 1, hp: 1, hpMax: 1, overlay: null };
    if (!stage || stage === "intact") return { n: name, st: opt.st ?? null, overlay: null, gone: false, how: "intact" };
    if (stage === "broken" || stage === "shattered") { T.shattered = stage === "shattered"; const how = brokenLook(T, T.shattered); return { n: it.n, st: it.st ?? null, vn: it.vn ?? null, overlay: how === "gone" ? null : T.overlay ?? null, gone: how === "gone", how }; }
    T.hp = stage === "cracked" ? 0.3 : stage === "scuffed" ? 0.7 : 1; T.chipped = stage === "chipped"; setStage(T);
    return { n: it.n, st: it.st ?? null, vn: it.vn ?? null, overlay: T.overlay ?? null, gone: false, how: T.overlay ? "overlay" : it.n !== name ? "link" : "state" };
  }
  // the contained fire's switch for a building (O63, the owner 2026-10-07): off in the family's farmhouse unless it says
  // "breakables": { "fire": true }; on elsewhere unless it says false
  const fireFor = (doc) => { const on = doc?.breakables?.fire; return on === true ? { on: true, why: "turned on for this building" } : on === false ? { on: false, why: "turned off for this building" } : doc?.id === "farmhouse" ? { on: false, why: "off in the family's farmhouse by default" } : { on: true, why: "on by default (not the farmhouse)" }; };

  // ============================================================================================== install
  function build(game, house, R) {
    D.T = new Map(); D.byIt = new WeakMap(); D.grid.clear(); D.fires = []; D.queue = []; D.pops = []; OBH.clear();
    const doc = R?.doc; if (!doc) return;
    house.FLOORS.forEach((Fh, slot) => {
      const f = Fh?._src; if (!f || !Fh.items) return;
      const ix = new Map(Fh.items.map((q) => [q.id, q]));
      const add = (kind, o, it, extra = {}) => {
        const name = it?.n ?? o.asset ?? o.a ?? "door";
        const B = resolve(o, kind === "door" ? (extra.d?.n ?? o.asset ?? "door") : name, extra.force ?? null); if (!B) return;
        const key = f.id + "/" + o.id, m = metaOf(name);
        const T = { key, kind, slot, f, fid: f.id, id: o.id, o, it, ...extra, B, hpMax: B.hp, hp: B.hp, stage: "intact", seed: hash(key) % 997 + 1, wv: 0, flash: 0, spills: [],
          orig: { n: it?.n, st: it?.st, vn: it?.vn, use: it?.use, view: it?.view, dstate: extra.d?.state }, title: B.title ?? o.label ?? m?.label ?? name, owner: null, weight: B.weight ?? m?.weight ?? Math.round(((m?.w ?? 10) * (m?.d ?? 8) * (m?.h ?? 10)) / 120) };
        D.T.set(key, T); if (it) D.byIt.set(it, T);
      };
      for (const o of f.objects ?? []) {
        const it = ix.get(o.id); if (!it || it.decal) continue;
        // (documents are never breakable: O60; a story item neither)
        if (/^b:(doc|shelf):/.test(String(it.use ?? "")) || o.item?.story) continue;
        add("piece", o, it);
      }
      for (const o of f.openings ?? []) {
        if (!o.breakable) continue;
        if (o.type === "door") { const d = Fh.doors?.find((q) => q.id === o.id) ?? null, dw = Fh.doorways?.find((q) => q.id === o.id) ?? null; if (d || dw) add("door", o, null, { d, dw, force: { material: o.breakable.material ?? "wood" } }); }
        else if (o.type === "window") { const it = ix.get(o.id); if (it) add("window", Object.assign({ w: o.w }, o), it, { force: { material: o.breakable.material ?? "glass" } }); }
      }
    });
    reindex();
    for (const T of D.T.values()) {
      T.owner = ownerOf(T);
      // (its weight on the scales, wt: from its size when the asset doesn't say; a big thing breaking shakes the camera)
      if (T.B.weight == null && T.g && !metaOf(T.orig.n ?? "")?.weight) T.weight = Math.max(1, Math.round((T.g.x1 - T.g.x0) * (T.g.y1 - T.g.y0) * (T.g.z1 - T.g.z0) / 120));
    }
  }
  function install(game, house, R) {
    D.game = game; D.house = house; D.R = R; D.bid = R?.doc?.id ?? "building"; D.test = Boolean(R?.test);
    try { build(game, house, R); load(); } catch (e) { console.warn("breakables: not running", e); }
    if (root.Pip?.Controller?.hooks) root.Pip.Controller.hooks.strike = strike;
    if (!house._damageTick) {
      house._damageTick = true;
      const tick0 = house.tick;
      house.tick = (dt) => { tick0(dt); try { tick(dt); } catch (e) { if (!D.warned) { D.warned = true; console.warn("breakables:", e); } } };
      // (a contained fire's own little light)
      const lights0 = house.lights;
      if (lights0) house.lights = (f = house.floor) => { const out = lights0(f); if (!D.fires.length) return out; const o = house.origin(f); for (const q of D.fires) if (q.slot === f) out.push({ x: o.x + q.x, y: o.y + q.y + 6, z: 6, r: 30, k: 0.55 + Math.random() * 0.1, squash: 0.6, flame: true }); return out; };
    }
    // (the dummy's hits: game.attacks hears every pip.hit; wrapped once)
    if (game.attacks && !game.attacks._damage) { const a0 = game.attacks.onEvent; game.attacks._damage = true; game.attacks.onEvent = function (type, d) { const r = a0?.call(this, type, d); try { onGameEvent(type, d); } catch (e) { console.warn("breakables: dummy", e); } return r; }; }
    game.damage = API;
    return API;
  }
  function tick(dt) {
    const game = D.game;
    for (const T of D.T.values()) { if (T.wv) { T.wv *= Math.exp(-dt * 7); if (Math.abs(T.wv) < 0.05) T.wv = 0; } if (T.flash > 0) T.flash -= dt; }
    for (let i = D.pops.length - 1; i >= 0; i--) { const p = D.pops[i]; p.t += dt; const k = Math.min(1, p.t / 0.4); p.it.x = Math.round(p.x0 + (p.x1 - p.x0) * k); p.it.y = Math.round(p.y0 + (p.y1 - p.y0) * k); if (k >= 1) { D.pops.splice(i, 1); sfx("pop", toWorld(D.house.floor, p.x1, p.y1), 0.3); } }
    // (the chain's queue: 12 pieces a frame at most)
    for (let n = 0; n < 12 && D.queue.length; n++) { const q = D.queue.shift(); if (!q.T.broken) apply(q.hit, q.T, { depth: q.depth }); }
    if (D.fires.length) tickFires(dt);
    tickThrown();
    D.acc += dt; if (D.acc > 2) { D.acc = 0; tickRespawn(); tickDummy(); }
  }

  // ---- BuildingRun, wrapped at load: install after its own (and the contents'), the "b:dmg:" use for Pip's repair
  function wrapRun() {
    const R = V.BuildingRun; if (!R || D.wrapped) return Boolean(R);
    D.wrapped = true;
    const inst0 = R.install, lab0 = R.label, use0 = R.use;
    R.install = function (game, house) { const out = inst0.apply(this, arguments); try { install(game, house, R); } catch (e) { console.warn("breakables: not running", e); } return out; };
    R.label = function (it) { const m = /^b:dmg:(.+)$/.exec(it?.use ?? ""); if (m) return label(m[1]); return lab0.apply(this, arguments); };
    R.use = function (it) { const m = /^b:dmg:(.+)$/.exec(it?.use ?? ""); if (m) return use(m[1]); return use0.apply(this, arguments); };
    return true;
  }
  if (!wrapRun() && root.setTimeout) { let n = 0; const iv = setInterval(() => { if (wrapRun() || ++n > 100) clearInterval(iv); }, 50); }

  // ============================================================================================== the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game }) => {
    const find = (q) => { if (!q) return null; if (D.T.has(q)) return D.T.get(q); const fl = D.house?.floor; return [...D.T.values()].find((T) => T.id === q && (T.slot === fl || T.kind === "world")) ?? [...D.T.values()].find((T) => T.id === q) ?? null; };
    const show = (T) => `${T.key} · ${T.B.on ? "on" : "off"} · ${T.B.material} · ${T.hp}/${T.hpMax} HP · ${T.stage}${T.B.by !== "pip" ? " · by " + (typeof T.B.by === "string" ? T.B.by : "list") : ""}`;
    cmd("hit", { help: "hit <piece> [with] <move | tags…> [power=N] [by=<who>] — one hit through the damage pipeline (creator C36)", more: "e.g. hit vase with jab · hit safe explosive power=20 · hit crate c_smash · hit pot pound · hit vase jab by=mom", run(a) {
      const T = find(a[0]); if (!T) return [err(`no breakable "${a[0] ?? ""}" here (breakables lists them)`)];
      const rest = a.slice(1).filter((x) => x !== "with"), kv = Object.fromEntries(rest.filter((x) => x.includes("=")).map((x) => x.split("="))), words = rest.filter((x) => !x.includes("="));
      const mv = words.find((w) => root.Pip?.Controller?.ATK?.[w] || MV().moves?.[w]);
      const hit = specHit({ move: mv, tags: words.filter((w) => w !== mv), power: kv.power, src: kv.by ?? "pip" });
      const r = T.kind === "world" ? dummyHit(T.o, hit) ?? { v: "pass" } : apply(hit, T, {});
      return [ok(`${r.v}${r.dmg != null ? " · " + r.dmg + " dmg" : ""}${r.why ? " (" + r.why + ")" : ""} → ${show(T)}`)];
    } });
    cmd("breakables", { help: "breakables [list | on <piece> | off <piece> | dummy on|off | reset] — the breakable pieces here (creator C36)", run(a) {
      const sub = a[0] ?? "list";
      if (sub === "dummy") { if (a[1] === "on") ls.set(DUMMY_KEY, 1); else if (a[1] === "off") ls.del(DUMMY_KEY); return [ok("the dummy's HP: " + (dummyOn() ? "on (60 HP, GrandPip mends it overnight)" : "off (the default: it never breaks but in the story)"))]; }
      if (sub === "on" || sub === "off") { const T = find(a[1]); if (!T) return [err("no such piece")]; T.B.on = sub === "on"; reindex(); return [ok(show(T))]; }
      if (sub === "reset") { ls.del(saveKey()); return [ok("the damage save for " + D.bid + " is cleared (reload to see everything whole)")]; }
      const L = [...D.T.values()]; if (!L.length) return [dim("nothing breakable in this building (breaking is off by default)")];
      return L.map((T) => (T.slot === D.house?.floor ? ok : dim)(show(T)));
    } });
    cmd("repair", { help: "repair all | repair <piece> — mend broken pieces now (creator C36)", run(a) {
      const L = a[0] && a[0] !== "all" ? [find(a[0])].filter(Boolean) : [...D.T.values()].filter((T) => T.broken || T.hp < T.hpMax);
      for (const T of L) restore(T, "dev");
      return [ok(`mended ${L.length}`)];
    } });
  });

  const API = {
    get MATERIALS() { return MATS(); }, get CATEGORIES() { return CATS(); }, categoryOf, guessWhy, trace, sandbox, TOOLS, hitsToBreak, verdicts, preview, previewLook, fireFor, isWallPiece, DAMAGE_TYPES, tagsOf, ammoTags, specHit, resolve, guessMaterial, query, apply, verdict, explode, ignite, look, on, install, strike, arrow, arrowStuck,
    hit(key, spec) { const T = D.T.get(key) ?? [...D.T.values()].find((q) => q.id === key); if (!T) return null; const h = specHit(spec); return T.kind === "world" ? dummyHit(T.o, h) : apply(h, T, {}); },
    targets: () => [...D.T.values()].map((T) => ({ key: T.key, kind: T.kind, slot: T.slot, id: T.id, on: T.B.on, by: T.B.by, material: T.B.material, hp: T.hp, hpMax: T.hpMax, stage: T.stage, broken: Boolean(T.broken), gone: Boolean(T.gone), overlay: T.overlay ?? null, n: T.it?.n ?? T.d?.n ?? null, st: T.it ? (typeof T.it.st === "function" ? "(fn)" : T.it.st ?? null) : T.d?.state ?? null, g: T.g, owner: T.owner })),
    target: (key) => D.T.get(key) ?? null,
    stats: () => ({ building: D.bid, test: D.test, targets: D.T.size, on: [...D.T.values()].filter((T) => T.B.on).length, broken: [...D.T.values()].filter((T) => T.broken).length, fires: D.fires.length, queue: D.queue.length, parts: D.partT.reduce((s, q) => s + (q.until > (D.game?.t ?? 0) ? q.n : 0), 0), log: D.log.slice(-12), lastReaction: D.lastReaction ?? null, lastArrow: D.lastArrow ?? null, art: V.DamageArt?.stats?.() ?? null }),
    debug: {
      restore: (key) => { const T = D.T.get(key); if (T) restore(T, "dev"); return Boolean(T); },
      place: (key, x, y) => { const T = D.T.get(key); if (!T?.it) return false; T.it.x = x; T.it.y = y; reindex(); return true; },
      setBy: (key, by) => { const T = D.T.get(key); if (!T) return false; T.B.by = by; return true; },
      tickRespawn, fires: () => D.fires.map((f) => ({ ...f })), fireTime: (a, b) => { D.fireTime = a == null ? null : [a, b ?? a]; return D.fireTime; }, reindex, dummyOn, saveKey, save: () => ls.get(saveKey(), {}),
      dummy: (on) => { if (on) ls.set(DUMMY_KEY, 1); else ls.del(DUMMY_KEY); return dummyOn(); }, dummyTarget: (id = "dummy1") => { const T = dummyTarget(D.game?.world?.get?.(id)); return T ? { hp: T.hp, hpMax: T.hpMax, broken: Boolean(T.broken) } : null; },
      react: (key) => { const T = D.T.get(key); return T ? react(T, T.B.M.noise ?? -12) : null; },
    },
  };
  V.Damage = API;
})(typeof window !== "undefined" ? window : globalThis);
