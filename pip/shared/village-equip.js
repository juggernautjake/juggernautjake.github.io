// Equipment in the game (creator PLAN C12, GEAR-CATALOGUE.md §3–§5): every gear piece made as DATA (assets/gear/*.json,
// the bundle shared/village-gear-data.js, the kit shared/village-gear.js) becomes a real thing of the game: a satchel
// thing (its icon, its ground sprite in both styles, held from that sprite), something Pip picks up, stores in the chest,
// wears through the wardrobe (every slot, the new ones too: face, armour, waist, off hand, rings, trinket), takes off,
// throws; its stats count (tailoring.js gearStats: speed, stamina, luck; armour softens a hit; warmth is comfort). A
// weapon from data swings through the club's moves with its own power, reach and stamina (arms.js and the controller's
// hit path); a shield goes in the off hand and K holds it up (a block). The display dummy wears any of it, Mom knits a
// piece from its recipe (tailoring.js blueprints), the cast draws what they wear (the rig workers load the kit).
//   Nothing new turns up by itself: a piece only comes into normal play when the owner places it or a system grants it
//   (a blueprint page, a gift, a dig). The game's own pieces (the knits, Moonsteel, the club, the bow, Dawnbringer, the
//   shovel, the satchel, the pendant) stay exactly as their code makes them; only pieces the game doesn't know are added.
//   Balance ("good, not crazy", decision O16): at load every piece is held to its band (GearKit.lint), and anything past
//   B2 is held to B2 until its story gate opens (gate "highmere"); a dev warning names each one.
//
//   Village.Equip.list() → [{ id, role: wear|melee|shield|ranged, slot, band, gated, notes }] · .get(id) · .warnings
//   .rig(outfit, worn) / .wear2d(list, map) / .mannequin2d(slots, wear)   the drawing hooks (wardrobe, render2d, the dummy)
//   .install(game) → game.equip { stats(), blocking, block(on), shield(), grant(id, n), unlock(id), openGate(g) }
//   .gateOpen(g) · .openGate(g) · .variantItem(key) · .heldAs(kind) · .roll(id) · .refresh()
// Load after the gear kit, the wardrobe, the satchel, the arms, tailoring, item-stats and the item batches (index.html:
// before tips.js); the rig workers load the kit themselves (art3d/rig-worker.js).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip;
  const GK = () => V.GearKit, WR = () => V.Wardrobe, INV = () => V.Inventory;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const bandN = (b) => Number(String(b ?? "B0").replace(/^B/, "")) || 0;
  const devOn = () => { try { return JSON.parse(localStorage.getItem("pip-dev") ?? "false") === true; } catch { return false; } };
  const STATK = ["armor", "warmth", "speed", "stamina", "luck", "magic"], RES = ["fire", "frost", "water", "storm", "shadow"];
  const fullStats = (s = {}) => { const o = { armor: 0, warmth: 0, speed: 0, stamina: 0, luck: 0, magic: 0, ...s, resist: {} }; for (const r of RES) o.resist[r] = s.resist?.[r] ?? 0; return o; };
  // the game's own pieces (their code is the original: never replaced here)
  const OWN = new Set(["satchel", "club", "bow", "sword", "shovel", "pendant", "hat", "scarf", "sweater", "pants", "mittens", "boots", "cardigan", "vest", "steelHelm", "steelMail"]);
  const DATA = new Map();     // id → { id, doc, role, slot, band, stats, gated, notes }
  const warnings = [];
  const GATE_KEY = "pip-village-gates";
  const gates = new Set(store.get(GATE_KEY, []) ?? []);
  const gateOpen = (g) => !g || gates.has(g);

  // ============================================================================================== balance at load
  // the band's ceilings (GEAR-CATALOGUE §5): armour by slot, damage, crit; past B2 before its gate: B2's
  function enforce(doc) {
    const kit = GK(), notes = [], s = JSON.parse(JSON.stringify(doc.stats ?? {}));
    for (const l of kit?.lint?.(doc) ?? []) if (l.level === "error") notes.push(`${l.path} ${l.msg}`);
    let band = kit?.BANDS?.[doc.band] ? doc.band : "B2", gated = false;
    if (bandN(band) > 2 && !gateOpen(doc.gate ?? "highmere")) { notes.push(`${doc.band} before ${doc.gate ?? "highmere"}: held to B2 until then`); band = "B2"; gated = true; }
    const b = kit?.BANDS?.[band]; if (!b) return { stats: s, notes, gated, band };
    const armorSlot = doc.slot === "body" || doc.slot === "armor";
    const cap = (k, max) => { if ((s[k] ?? 0) > max) { notes.push(`${k} ${s[k]} → ${max} (band ${band})`); s[k] = max; } };
    cap("armor", armorSlot ? b.armor[1] : b.other[1]); cap("damage", b.damage[1]); cap("crit", b.crit);
    return { stats: s, notes, gated, band };
  }

  // ============================================================================================== the pictures
  // little pixel maps by the piece's shape (its slot, a skirt, its name): H M m d the main region's ramp (light → deep),
  // T t the trim, B an accent (buttons, a buckle). big = the ground sprite in 3D, the pocket icon and the held sprite;
  // small = the old 2D style's (render2d outlines it like its apples)
  const SHAPES = {
    shirt: { ax: 8, ay: 9, big: ["................", "......TTTT......", "...MMMTttTMMm...", "..MHMMMBMMMMMm..", ".MHMMMMMMMMMMMm.", ".MHmMMMBMMMMmMm.", ".MMm.MMMMMMm.Mm.", ".TT..MMMBMMm..Tt", ".....MMMMMMm....", ".....mmmmmmm...."], small: ["..TTT..", "MMMBMMM", "M.MMM.M", "..mmm.."] },
    dress: { ax: 7, ay: 9, big: ["..............", ".....TTTT.....", "...MMTttTMMm..", "..MHMMMMMMMMm.", "..MHMMMBMMMMm.", "...MMTTTTMMm..", "...MHMMMMMMm..", "..MHMMMMMMMMm.", ".MHMMMMMMMMMMm", ".mmmmmmmmmmmmm"], small: [".TTT.", "MMBMM", ".TTT.", "MMMMM", "mmmmm"] },
    coat: { ax: 8, ay: 9, big: ["................", ".....TT..TT.....", "...MMMTMMTMMm...", "..MHMMMTTMMMMm..", ".MHMMMMBBMMMMMm.", ".MHmMMMMMMMMmMm.", ".MMm.MMBBMMm.Mm.", ".TT..MMMMMMm..Tt", ".....MMBBMMm....", ".....TTTTTTt...."], small: [".T.T.", "MMTMM", "MMBMM", "M.M.M", ".TTT."] },
    pants: { ax: 6, ay: 10, big: ["............", ".TTTTTTTTTt.", ".MHMMMMMMMm.", ".MHMMMMMMMm.", ".MHMm..MHMm.", ".MHMm..MHMm.", ".MHMm..MHMm.", ".MHMm..MHMm.", ".MMMm..MMMm.", ".dddd..dddd.", "............"], small: ["TTTTT", "MMMMM", "MM.MM", "MM.MM", "dd.dd"] },
    shorts: { ax: 6, ay: 8, big: ["............", ".TTTTTTTTTt.", ".MHMMMMMMMm.", ".MHMMMMMMMm.", ".MHMm..MHMm.", ".MHMm..MHMm.", ".mmmm..mmmm.", "............"], small: ["TTTTT", "MMMMM", "mm.mm"] },
    skirt: { ax: 6, ay: 9, big: ["............", ".TTTTTTTTTt.", ".MHMMMMMMMm.", ".MHMMMMMMMm.", "MHMMMMMMMMMm", "MHMMMMMMMMMm", "MMMMMMMMMMMm", "mmmmmmmmmmmm", "............"], small: [".TTT.", "MMMMM", "MMMMM", "mmmmm"] },
    boots: { ax: 7, ay: 8, big: ["..............", ".TTTt...TTTt..", ".MHMm...MHMm..", ".MHMm...MHMm..", ".MHMm...MHMm..", ".MHMMMm.MHMMMm", ".MMMMMm.MMMMMm", ".ddddd..ddddd.", ".............."], small: ["TT..TT.", "MM..MM.", "MMM.MMM", "ddd.ddd"] },
    shoes: { ax: 7, ay: 6, big: ["..............", ".TTt....TTt...", ".MHMm...MHMm..", ".MHMMMm.MHMMMm", ".MMMMMm.MMMMMm", ".dddddd.dddddd", ".............."], small: ["MM..MM.", "MMM.MMM", "ddd.ddd"] },
    gloves: { ax: 7, ay: 8, big: ["..............", "..M.M....M.M..", ".MHMMm..MHMMm.", "MMHMMm..MHMMmM", "MMMMMm..MMMMmM", ".MMMMm..MMMMm.", ".TtTtT..TtTtT.", ".tTtTt..tTtTt.", ".............."], small: ["MM...MM", "MMM.MMM", "TT...TT"] },
    hat: { ax: 7, ay: 7, big: ["..............", "....MMMMMm....", "...MHMMMMMm...", "...MHMMMMMm...", "...TTTTTTTt...", ".MMMMMMMMMMMm.", "..mmmmmmmmmm..", ".............."], small: ["..MMM..", "..TTT..", "MMMMMMM"] },
    hood: { ax: 6, ay: 9, big: ["............", "....MMMM....", "...MHMMMm...", "..MHM..MMm..", "..MH....Mm..", "..MH....Mm..", "..MMm..MMm..", ".TTTTTTTTTt.", "............"], small: [".MMM.", "MM.MM", "TTTTT"] },
    cloak: { ax: 7, ay: 9, big: ["..............", ".....TTTT.....", "....MMBBMMm...", "...MHMMMMMMm..", "..MHMMMMMMMMm.", "..MHMMMMMMMMm.", ".MHMMMMMMMMMMm", ".MMMMMMMMMMMMm", ".mmmmmmmmmmmmm", ".............."], small: ["..TT..", ".MBBM.", "MMMMMM", "mmmmmm"] },
    belt: { ax: 7, ay: 5, big: ["..............", "..............", "MHMMMMBBMMMMMm", "mmmmmmBBmmmmmm", ".............."], small: ["MMMBMMM", "mmmBmmm"] },
    apron: { ax: 6, ay: 9, big: ["............", "....TTTT....", "....MHMm....", "...MHMMMm...", "TTTTTTTTTTTt", "..MHMMMMMm..", "..MHMBMMMm..", "..MMMMMMMm..", "..mmmmmmmm..", "............"], small: ["..TT..", "TTTTTT", ".MMMM.", ".mmmm."] },
    // (gear wave G4: the off hand's torch, lantern, book and orb; T the second region, B the third: the flame, the clasp)
    torch: { ax: 5, ay: 10, big: ["..........", "....BB....", "...BBBB...", "...BHBB...", "....BB....", "....TT....", "....MM....", "....Mm....", "....Mm....", "....mm....", ".........."], small: [".B.", "BBB", ".T.", ".M.", ".m."] },
    lantern: { ax: 6, ay: 9, big: ["............", ".....MM.....", "....M..M....", "....MMMM....", "...MTTTTM...", "...MTHTTM...", "...MTTTTM...", "...MMMMMM...", "....mmmm....", "............"], small: [".M.", "MTM", "MTM", "mmm"] },
    book: { ax: 6, ay: 8, big: ["............", "..MMMMMMM...", "..MHMMMMMT..", "..MHMMBMMT..", "..MHMMMMMT..", "..MMMMMMMT..", "..mmmmmmmT..", "............"], small: ["MMMT", "MMBT", "mmmT"] },
    orb: { ax: 6, ay: 8, big: ["............", "....MMMM....", "...MHHMMm...", "...MHMMMm...", "...MMMMMm...", "....mmmm....", "....T..T....", "...TTTTTT...", "............"], small: [".MM.", "MHMm", ".mm.", "TTTT"] },
    amulet: { ax: 6, ay: 8, big: ["............", "..T......T..", "...T....T...", "....TTTT....", ".....BB.....", "....MHMm....", "....MMMm....", ".....mm.....", "............"], small: ["T...T", ".TTT.", "..M.."] },
    face: { ax: 6, ay: 4, big: ["............", ".TTT...TTT..", "TMHMTTTMHMT.", ".TTT...TTT..", "............"], small: ["TT.TT", "MTTTM"] },
    ring: { ax: 4, ay: 6, big: ["........", "...BB...", "..TMMT..", ".T....T.", ".T....T.", "..TTTT..", "........"], small: [".B.", "T.T", ".T."] },
    bundle: { ax: 6, ay: 8, big: ["............", "...TTTTTT...", "..MHMMMMMm..", ".MHMMBMMMMm.", ".MHMMMMMMMm.", ".MMMMMMMMMm.", "..mmmmmmmm..", "............"], small: [".TTT.", "MMBMM", "mmmmm"] },
  };
  function shapeOf(d) {
    const id = String(d.id).toLowerCase(), s = d.slot;
    if (s === "feet") return /shoe|sandal|clog|moccasin|slipper/.test(id) ? "shoes" : "boots";
    if (s === "legs") return d.skirt || /skirt|kilt/.test(id) ? "skirt" : /short/.test(id) ? "shorts" : "pants";
    if (s === "body") return d.skirt || /dress|robe|gown|nightshirt|smock/.test(id) ? "dress" : "shirt";
    if (s === "armor") return /poncho|tabard/.test(id) ? "cloak" : "coat";
    if (s === "head") return /hood|coif/.test(id) ? "hood" : "hat";
    if (s === "hands") return "gloves";
    if (s === "back") return "cloak";
    if (s === "waist") return /apron|pinafore/.test(id) ? "apron" : "belt";
    if (s === "neck") return "amulet";
    if (s === "face") return "face";
    if (s === "ring1" || s === "ring2") return "ring";
    if (s === "offhand") return /torch/.test(id) ? "torch" : /lantern/.test(id) ? "lantern" : /book/.test(id) ? "book" : /orb/.test(id) ? "orb" : "bundle";
    return "bundle";
  }
  const shade = (hex, k) => { const n = parseInt(String(hex).slice(1, 7), 16); if (!Number.isFinite(n)) return hex; const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * k)))); return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join(""); };
  // the piece's colours in that key (a preset "shirt~flannel", a material "@iron"): main, trim, accent ramps
  function rampsOf(key, d) {
    const kit = GK(), vr = kit?.variantOf?.(key, d) ?? null, regs = Object.keys(d.regions ?? {});
    const rr = (r) => (vr?.[r]?.ramp ?? d.regions?.[r]?.ramp ?? null);
    const fallback = Object.values(d.ramps ?? {})[0] ?? ["#e0d4b4", "#c8b48c", "#9a8462", "#6a5840"];
    const main = rr("main") ?? (regs[0] && rr(regs[0])) ?? fallback;
    const trimR = rr("trim") ?? rr("sole") ?? rr("band") ?? (regs[1] && rr(regs[1])) ?? main.map((c) => shade(c, 0.78));
    const acc = rr("button") ?? rr("buckle") ?? rr("metal") ?? (regs[2] && rr(regs[2])) ?? trimR;
    const tex = vr?.main?.tx ?? vr?.[regs[0]]?.tx ?? null, alt = vr?.main?.alt ?? vr?.[regs[0]]?.alt ?? null;
    return { main, trim: trimR, acc, tex, alt };
  }
  const palOf = (r) => ({ H: r.main[0], M: r.main[1], m: r.main[2], d: r.main[3] ?? shade(r.main[2], 0.75), T: r.trim[1], t: r.trim[2], B: r.acc[0] ?? r.acc[1] });
  const big = new Map(), small = new Map(), icons = new Map();
  const CAP = 160;
  const remember = (m, k, v) => { m.set(k, v); if (m.size > CAP) m.delete(m.keys().next().value); return v; };
  // "gk:shirt~flannel" | "shirt~flannel" | "shirt" → { key, doc }
  function parseKey(k) {
    const s = String(k ?? ""), key = s.startsWith("gk:") ? s.slice(3) : s, base = key.split("~")[0].split("@")[0];
    const e = DATA.get(base); return e && e.role !== "melee" && e.role !== "ranged" ? { key, d: e.doc } : null;
  }
  function bigSprite(k) {
    if (big.has(k)) return big.get(k);
    const q = parseKey(k); if (!q || !P?.Props?.canvas) return remember(big, k, null);
    const sh = SHAPES[shapeOf(q.d)] ?? SHAPES.bundle, r = rampsOf(q.key, q.d), pal = palOf(r), rows = sh.big;
    const C = P.Props.canvas(rows[0].length, rows.length);
    // (a patterned cloth shows its pattern on the main colour: gingham, plaid, stripes… GearKit.pat)
    const pat = r.tex && r.alt && GK()?.pat;
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === ".") return; let c = pal[ch]; if (pat && ch === "M") { const t = pat(r.tex, x, y); c = t === 1 ? r.alt[1] : t === 2 ? shade(r.main[1], 0.92) : c; } if (c) C.set(x, y, c); }));
    C.outline();
    return remember(big, k, { w: C.w, h: C.h, px: C.px, ax: sh.ax, ay: sh.ay });
  }
  function small2d(k) {
    if (small.has(k)) return small.get(k);
    const q = parseKey(k); if (!q) return remember(small, k, null);
    const sh = SHAPES[shapeOf(q.d)] ?? SHAPES.bundle;
    return remember(small, k, { rows: sh.small, pal: palOf(rampsOf(q.key, q.d)) });
  }
  // a data weapon without a picture of its own (none yet: the W4 batch drew them): its held2d along the ground
  function weaponSprite(id) {
    const e = DATA.get(id), fn = e && GK()?.held2d?.(e.kind ?? e.doc.weapon3d?.kind ?? (e.doc.held2d ? e.doc.id : id)); if (!fn || !P?.Props?.canvas) return null;
    const W = 24, H = 9, C = P.Props.canvas(W, H), g = { w: W, h: H, set: (x, y, c) => C.set(x, y, c), get: () => null };
    try { fn(g, 3, 5, { wa: 0, wl: 16 }); } catch { return null; }
    C.outline(); return { w: W, h: H, px: C.px, ax: 12, ay: 6 };
  }
  function wirePictures() {
    const Pr = P?.Props, I = P?.Interact, inv = INV();
    if (Pr && !Pr.__equip) {
      Pr.__equip = true;
      const _sprite = Pr.sprite.bind(Pr), _key = Pr.key;
      Pr.sprite = (kind, state) => { if (parseKey(kind)) return bigSprite(String(kind)); const e = DATA.get(String(kind)); if ((e?.role === "melee" || e?.role === "ranged") && !e.hasArt) { const s = weaponSprite(e.id); if (s) return s; } return _sprite(kind, state); };
      // (a dropped piece shows its own colours: the key carries the variant)
      Pr.key = (o) => (o && DATA.has(o.kind) && o.variant && o.variant !== o.kind && parseKey(o.variant) ? "gk:" + o.variant : _key(o));
    }
    if (inv && !inv.__equip) {
      inv.__equip = true;
      const _icon = inv.iconURL;
      inv.iconURL = (kind) => {
        // (a weapon from data with no picture of its own, gear wave G3: its ground sprite, upright-ish, as its icon)
        const we = !parseKey(kind) && DATA.get(String(kind)); if (we && (we.role === "melee" || we.role === "ranged") && !we.hasArt && root.document) { if (icons.has(kind)) return icons.get(kind); const sp = weaponSprite(we.id); return remember(icons, kind, sp ? Pr.toCanvas(sp).toDataURL() : _icon(kind)); }
        const q = parseKey(kind); if (!q || !root.document) return _icon(kind);
        if (icons.has(kind)) return icons.get(kind);
        const sp = bigSprite(String(kind)); return remember(icons, kind, sp ? Pr.toCanvas(sp).toDataURL() : "");
      };
    }
    // the old 2D style: render2d asks KnitArt.has (is it drawn here?) and small2d (its little picture)
    const KA = V.KnitArt;
    if (KA && !KA.__equip) { KA.__equip = true; const h = KA.has, s2 = KA.small2d; KA.has = (k) => Boolean(parseKey(k)) || h(k); KA.small2d = (k) => (parseKey(k) ? small2d(k) : s2(k)); }
    if (I && !I.__equip) {
      I.__equip = true;
      const _name = I.nameOf;
      I.nameOf = (o) => {
        const k = typeof o === "string" ? (o.startsWith("gk:") ? o.slice(3) : o) : o && !o.title && o.variant && DATA.has(o.kind) ? o.variant : null;
        if (k && parseKey(k) && String(k).includes("~")) return GK()?.nameOf?.(k) ?? _name(o);
        return _name(o);
      };
    }
  }

  // ============================================================================================== registering
  const LINES = {
    head: ["How do I look?", "A proper hat!"], face: ["I can see everything!"], neck: ["Fancy!"], body: ["Fits just right!", "Comfy!"], armor: ["Snug and sturdy!"],
    waist: ["All buckled up!"], legs: ["Ready for anything!"], feet: ["Good for a long walk!", "Stomp stomp!"], hands: ["Grippy!"], back: ["Swish!"], offhand: ["Bonk-proof!"],
    ring1: ["Shiny!"], ring2: ["Shiny!"], trinket: ["For luck!"],
  };
  const statWords = (s) => [s.armor && `Armour ${s.armor > 0 ? "+" : ""}${s.armor}`, s.warmth && `Warmth +${s.warmth}`, s.speed && `Speed ${s.speed > 0 ? "+" : ""}${s.speed}`, s.stamina && `Stamina +${s.stamina}`, s.luck && `Luck +${s.luck}`, s.magic && `Magic +${s.magic}`, s.damage && `Damage ${s.damage}`, ...RES.filter((r) => s.resist?.[r]).map((r) => `${r[0].toUpperCase() + r.slice(1)} resist +${s.resist[r]}`)].filter(Boolean).join(" · ");
  function roleOf(d) {
    if (d.slot === "weapon") return d.weapon3d && !d.ammo && !d.heldProp ? "melee" : "ranged";
    if (d.slot === "offhand") return (d.held?.attacks ?? []).includes("block") || /shield|buckler/i.test(d.id) ? "shield" : "wear";
    if (d.slot === "bag") return null;
    return d.slot ? "wear" : null;
  }
  function registerDoc(d) {
    const id = d?.id; if (!id || OWN.has(id) || d.fixed) return null;
    const W = WR(), I = INV(); if (!W || !I) return null;
    const role = roleOf(d); if (!role) return null;
    if (role !== "melee" && role !== "ranged" && W.BASE_ITEMS[id] && !W.BASE_ITEMS[id].data) return null;   // (a piece the game already has)
    if (V.Arms?.WEAPONS?.[id] && !V.Arms.WEAPONS[id].data) return null;
    const bal = enforce(d), st = fullStats(bal.stats), had = I.ITEMS[id];
    const e = { id, doc: d, role, slot: d.slot, band: d.band ?? "B0", stats: { ...st, ...(role === "melee" || role === "ranged" ? { damage: bal.stats.damage ?? 0, reach: bal.stats.reach ?? 0, staminaCost: bal.stats.staminaCost ?? 0, crit: bal.stats.crit ?? 0 } : {}) }, gated: bal.gated, notes: bal.notes, hasArt: Boolean(had?.w4) };
    DATA.set(id, e);
    if (bal.notes.length) { warnings.push({ id, notes: bal.notes }); if (devOn()) try { console.warn(`equip: ${id} (${d.band}) over its band: ${bal.notes.join("; ")}`); } catch { /* */ } }
    const words = statWords(e.stats), hint = [d.notes ?? "", words, e.gated ? "(Its full strength wakes past Highmere.)" : ""].filter(Boolean).join(" · ");
    const fields = { rarity: d.rarity ?? "common", value: d.value ?? 0, slot: d.slot, stats: e.stats, classAffinity: d.classAffinity ?? [], abilities: d.abilities ?? [] };
    if (role === "wear" || role === "shield") {
      W.BASE_ITEMS[id] = { name: d.name, slot: d.slot, gear: id, data: true, src: d.src ?? null, set: d.set ?? null, armor: e.stats.armor ?? 0, ...fields };
      if (had && !had.data) { had.wear = id; had.stack = 1; if (!had.hint) had.hint = hint; }
      else I.ITEMS[id] = { name: d.name, stack: 1, wear: id, data: true, lines: LINES[d.slot] ?? ["Neat!"], hint, ...fields };
    } else if (role === "melee") {
      addMelee(e);
      if (had && !had.data) Object.assign(had, { weapon: id, equip: true, stack: 1 });
      else I.ITEMS[id] = { name: d.name, stack: 1, equip: true, weapon: id, data: true, lines: ["En garde!"], hint, ...fields };
    } else {
      // (gear wave G3: bows, crossbows, slings and thrown weapons shoot: shared/village-ranged.js, bow.js)
      const many = V.Ranged?.addWeapon?.(e) ?? 0;
      if (had && !had.data) Object.assign(had, { weapon: id, equip: true, stack: many || 1, ...(many ? { many } : {}) });
      else I.ITEMS[id] = { name: d.name, stack: many || 1, ...(many ? { many } : {}), equip: true, weapon: id, data: true, lines: [V.Ranged?.line?.(d) ?? "Ready, aim…"], hint, ...fields };
    }
    if (I.STACK) I.STACK[id] = I.ITEMS[id]?.many ?? 1;
    const IS = V.ItemStats?.STATS; if (IS && !IS[id]) IS[id] = { ...fields };
    const IA = P?.Interact;
    if (IA?.KINDS && !IA.KINDS[id]) IA.KINDS[id] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true };
    if (IA?.NAMES && !IA.NAMES[id]) IA.NAMES[id] = d.name;
    addKnit(d);
    return e;
  }
  // ---- a weapon from data: the club's moves (and its idle and fidgets) with this weapon's own numbers: power from its
  // damage (the club's 2 is ×1), reach (the club's 1 is +0 px), stamina (the club's 8 is ×1); the rig draws its own shape
  function addMelee(e) {
    const C = P?.Controller, A = V.Arms, d = e.doc, s = e.stats; if (!C?.ITEMS?.club || !A) return;
    const key = e.key ?? e.id, kind = e.kind ?? d.weapon3d?.kind ?? e.id, name = e.name ?? d.name;
    // (gear wave G3: its own class's moves, shared/village-attacks.js; a weapon with no class still swings the club's)
    const own = V.Attacks?.item?.({ ...e, key, kind, name });
    if (own) C.ITEMS[key] = own;
    else {
      const club = C.ITEMS.club, f = (s.damage || 2) / 2, sc = (s.staminaCost || 8) / 8, r2 = (v) => Math.round(v * 100) / 100;
      C.ITEMS[key] = { id: key, kind, name, tier: bandN(d.band), type: "weapon", data: true, twoHanded: Boolean(d.twoHanded),
        stats: { power: Object.fromEntries(Object.entries(club.stats.power).map(([k, v]) => [k, r2(v * f)])), reachBy: Math.round(((s.reach || 1) - 1) * 6), crit: s.crit ?? 0 },
        idle: club.idle, fidgets: club.fidgets, moves: club.moves, hold: club.hold,
        cost: (name, S) => r2(Math.max(2, (S.attackCost?.[name] ?? 6) * sc)) };
    }
    A.WEAPONS[key] = { name, data: true, twoHanded: Boolean(d.twoHanded) };
    if (A.MELEE && !A.MELEE.includes(key)) A.MELEE.push(key);
  }
  // ---- Mom knits it (tailoring.js): a blueprint from the piece's recipe.knit ({ yarn kinds: n, pages, needles }), or for a
  // piece made by knitting (src "knit") one by its band. Hidden until a page of it turns up (a system grants it): nothing
  // drifts in on the breeze, nothing new shows in her list
  function addKnit(d) {
    const TL = V.Tailoring; if (!TL?.BLUEPRINTS || TL.BLUEPRINTS[d.id]) return;
    const r = d.recipe?.knit ?? (d.src === "knit" ? { yarn: 2 + bandN(d.band), pages: 1 + Math.min(2, bandN(d.band)), needles: 1 + Math.min(1, bandN(d.band)) } : null); if (!r) return;
    const yarn = {}; for (const [k, v] of Object.entries(r)) if (!["needles", "pages", "time"].includes(k) && typeof v === "number") yarn[k] = v;
    if (!Object.keys(yarn).length) yarn.yarn = 2;
    TL.BLUEPRINTS[d.id] = { name: d.name, pages: r.pages ?? 1, yarn, needles: Math.max(1, Math.min(6, r.needles ?? 1)), makes: d.id, time: r.time ?? 90 + 60 * bandN(d.band), secret: true, gear: true };
  }
  function refresh() {
    const kit = GK(); if (!kit?.list) return 0;
    let n = 0; for (const d of kit.list()) { try { if (registerDoc(d)) n++; } catch (err) { warnings.push({ id: d?.id, notes: ["register: " + err.message] }); } }
    wirePictures();
    savedTiers();
    return n;
  }
  // ---- a weapon's material tier as a thing of its own (gear wave G3): "spear@steel" with the tier's numbers (held to its
  // band, gated past B2 like the rest), its own colours in both styles, its own name. Made the first time something asks
  // (a grant, a save that has one), so the registry and the satchel only ever see the tiers that are really about
  function ensure(key) {
    key = String(key ?? ""); if (DATA.has(key)) return DATA.get(key);
    const m = key.includes("@") ? key.split("@")[1].split("~")[0] : null, base = DATA.get(key.split("@")[0]);
    if (!m || !base || (base.role !== "melee" && base.role !== "ranged") || !base.doc.tiers?.[m] || m === base.doc.material) return null;
    const t = base.doc.tiers[m], d = { ...base.doc, band: t.band ?? base.doc.band, gate: t.gate ?? base.doc.gate, stats: t.stats ?? base.doc.stats, rarity: t.rarity ?? base.doc.rarity, value: t.value ?? base.doc.value };
    const bal = enforce(d), st = fullStats(bal.stats), name = GK()?.nameOf?.(key) ?? `${d.name} (${m})`;
    const e = { ...base, id: key, key, kind: GK()?.weaponKindOf?.(key) ?? key, name, band: d.band, stats: { ...st, damage: bal.stats.damage ?? 0, reach: bal.stats.reach ?? 0, staminaCost: bal.stats.staminaCost ?? 0, crit: bal.stats.crit ?? 0 }, gated: bal.gated, notes: bal.notes, hasArt: false, tierOf: base.id };
    DATA.set(key, e);
    const I = INV(), fields = { rarity: d.rarity, value: d.value, slot: d.slot, stats: e.stats, classAffinity: d.classAffinity ?? [], abilities: d.abilities ?? [] }, hint = [d.notes ?? "", statWords(e.stats), e.gated ? "(Its full strength wakes past Highmere.)" : ""].filter(Boolean).join(" · ");
    if (e.role === "melee") { addMelee(e); I.ITEMS[key] = { name, stack: 1, equip: true, weapon: key, data: true, base: base.id, lines: ["En garde!"], hint, ...fields }; }
    else { const many = V.Ranged?.addWeapon?.(e) ?? 0; I.ITEMS[key] = { name, stack: many || 1, ...(many ? { many } : {}), equip: true, weapon: key, data: true, base: base.id, lines: ["Ready, aim…"], hint, ...fields }; }
    if (I.STACK) I.STACK[key] = I.ITEMS[key].many ?? 1;
    const IS = V.ItemStats?.STATS; if (IS && !IS[key]) IS[key] = { ...fields };
    const IA = P?.Interact; if (IA?.KINDS && !IA.KINDS[key]) IA.KINDS[key] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true }; if (IA?.NAMES) IA.NAMES[key] = name;
    return e;
  }
  function savedTiers() {
    const ids = [...DATA.values()].filter((e) => !e.tierOf && e.doc.tiers && (e.role === "melee" || e.role === "ranged")).map((e) => e.id); if (!ids.length) return;
    const re = new RegExp('"(' + ids.join("|") + ')@([a-z]+)', "g");   // (as a save writes it: "spear@steel")
    try { for (let i = 0; i < (root.localStorage?.length ?? 0); i++) { const k = localStorage.key(i); if (!/^pip-/.test(k)) continue; for (const mm of String(localStorage.getItem(k)).matchAll(re)) ensure(mm[1] + "@" + mm[2]); } } catch { /* private */ }
  }

  // ============================================================================================== drawing hooks
  // 3D: the wardrobe's rig outfit, plus every data piece he wears dressed by the kit on his body (an outfit with none is
  // returned untouched, so the game's own looks draw exactly as before). A mail shirt (a code piece on the armour slot
  // that swaps his whole body) hides a data shirt under it.
  const isData = (k) => Boolean(WR()?.ITEMS?.[k]?.data);
  function rig(of, worn) {
    let data = null;
    for (const [s, k] of Object.entries(worn ?? {})) if (isData(k)) (data ??= {})[s] = k;
    if (!data || !GK()?.dress) return of;
    const ar = worn.armor && WR().ITEMS[worn.armor]; if (ar && !ar.data && ar.rig?.body) delete data.body;
    try { return GK().dress(of, data); } catch (e) { warnOnce("rig", e); return of; }
  }
  // 2D: Pip's wear map (slot → WEAR2D id). Only the game's own pieces: the map as it was (a code armour piece is drawn as
  // his body: the mail's 2D is a tunic look). Any data piece: the kit's map for the whole outfit (its composites)
  const w2cache = new Map();
  function wear2d(list, map) {
    const W = WR()?.ITEMS; if (!W) return map;
    let data = false, codeArmor = null;
    for (const [s, k] of Object.entries(list ?? {})) { const it = W[k]; if (it?.data) data = true; else if (s === "armor" && it?.art2d) codeArmor = k; }
    if (!data && !codeArmor) return map;
    if (!data) { const o = { ...map }; o.body = o.armor; delete o.armor; return o; }
    const kit = GK(); if (!kit?.pipOutfit) return map;
    const key = JSON.stringify(list) + "|" + kit.gen();
    if (w2cache.has(key)) return w2cache.get(key);
    const wear = { ...list };
    if (codeArmor) { wear.body = codeArmor; delete wear.armor; }
    for (const s of ["weapon"]) delete wear[s];
    let o = map; try { o = kit.pipOutfit(wear).wear2d; } catch (e) { warnOnce("wear2d", e); }
    return remember(w2cache, key, o);
  }
  // the dummy's 2D (art2d/mannequin2d.js): its wear entries by slot (WEAR2D objects) for an outfit with data pieces
  function mannequin2d(slots, wear) {
    const A2 = root.Art2D, W = WR()?.ITEMS; if (!A2?.WEAR2D || !W) return wear;
    let data = false; for (const k of Object.values(slots ?? {})) if (W[k]?.data) data = true;
    const out = { ...wear };
    if (out.armor && !out.armor.draw && !data) { out.body = out.armor; delete out.armor; return out; }
    if (!data) return wear;
    const ids = wear2d(slots, {});
    for (const [s, id] of Object.entries(ids ?? {})) { if (s === "gear" || s === "bag") continue; const e = A2.WEAR2D[id]; if (e) out[s === "armor" ? "body" : s] = e; }
    // (trousers from data: the dummy hangs legs in their colours: the body composite carries the L / l letters)
    for (const [s, k] of Object.entries(slots)) if (W[k]?.data && s === "legs" && !out.legs) out.legs = out.body ?? { pal: {} };
    delete out.armor;
    return out;
  }
  const warned = new Set();
  function warnOnce(k, e) { if (warned.has(k)) return; warned.add(k); try { console.warn("equip " + k + ":", e?.message ?? e); } catch { /* */ } }
  // a data key with a colour preset ("shirt~flannel"): the wardrobe's entry for it (wardrobe.js asks for keys it doesn't know)
  const vcache = new Map();
  function variantItem(k) {
    if (vcache.has(k)) return vcache.get(k);
    const base = String(k).split("~")[0], e = DATA.get(base), it = WR()?.BASE_ITEMS?.[base];
    if (!e || !it || !e.doc.presets?.[String(k).split("~").slice(1).join("~").split("@")[0]]) return undefined;
    // (the kit's nameOf asks the wardrobe again for this very key: answered "unknown" while we're asking)
    if (vbusy) return undefined;
    vbusy = true; let name = it.name; try { name = GK()?.nameOf?.(k) ?? it.name; } finally { vbusy = false; }
    return remember(vcache, k, { ...it, name, base, variant: k });
  }
  let vbusy = false;
  // what Mom holds up while she offers a new piece (her hands know the knits' shapes)
  const HELD = { body: "sweater", armor: "sweater", back: "sweater", legs: "pants", feet: "boots", hands: "mittens", head: "hat", face: "hat", neck: "scarf", waist: "scarf" };
  const heldAs = (kind) => { const e = DATA.get(String(kind).split("~")[0]); return e ? HELD[e.slot] ?? null : null; };
  // a colour for Mom's knitting of it: one of its presets now and then (else its own colours)
  const roll = (id) => { const e = DATA.get(id), ps = Object.keys(e?.doc?.presets ?? {}); return ps.length && Math.random() < 0.5 ? id + "~" + pick(ps) : null; };

  // ============================================================================================== the shield's block
  // K (the Special) with a shield on the off hand, standing still: he holds it up while K is held, braced; a hit then
  // does a third of its damage; attack with it up is the shield bash (creator C40). Armour softens every hit a little (half a point each)
  function blockAnim() {
    const A = P?.Anims; if (!A?.all || A.all.shieldBlock || !A.over || !A.STAND) return;
    const G = (k) => A.over(A.STAND, { y: -0.7 - 0.15 * k, lean: 0.08, legL: { foot: [0.8, 0, 1.8] }, legR: { foot: [0.7, 0, -1.5] }, armL: { hand: [1.4, -1.6 + 0.2 * k, 5.6], fist: 1, elbow: 0.35 }, armR: { hand: [1.8, -6.8, 1.6], fist: 1 }, head: [0, -0.06, 0.04], face: "grit" });
    A.all.shieldBlock = { name: "shieldBlock", group: "Gear", label: "Shield up (block)", loop: true, frames: [{ p: G(0), d: 320 }, { p: G(1), d: 320 }], map2d: "cross", map2dFrames: [["cross", 0], ["cross", 0]] };
  }

  // ============================================================================================== in the game
  function install(game) {
    const { pc, inv } = game, arms = game.arms, wr = game.wardrobe;
    const sfx = (n) => game.audio?.sfx?.(n, { x: pc.x, y: pc.y });
    const word = (text, c) => game.vil?.parts?.push({ type: "word", text, x: pc.x, y: pc.y, z: 50, vx: 0, vy: 0, vz: 10, t: 0, life: 0.9, c, s: 1 });
    const E = { blocking: false, warnings, DATA };
    // everything he wears and holds, added up (the satchel's trinkets too: tailoring's sums), plus the weapon in hand
    E.stats = () => {
      const g = game.tailor?.gearStats?.() ?? fullStats({}), w = arms?.hand && P.Controller.ITEMS[arms.hand];
      const ws = arms?.hand ? V.ItemStats?.of?.(arms.hand)?.stats ?? null : null;
      return { ...g, weapon: arms?.hand ?? null, damage: ws?.damage ?? 0, reach: ws?.reach ?? 0, staminaCost: ws?.staminaCost ?? 0, crit: w?.stats?.crit ?? ws?.crit ?? 0 };
    };
    E.shield = () => { const k = wr?.worn?.offhand, e = k && DATA.get(String(k).split("~")[0]); return e?.role === "shield" ? k : null; };
    // ---- the block
    const free = () => !game.special && !pc.carrying && !inv.isOpen && ["idle", "walk", "run", "fidget", "tiptoe"].includes(pc.state) && !(game.bow?.state && game.bow.state !== "idle");
    E.block = (on) => {
      if (on && !E.blocking) {
        if (!E.shield() || !free()) return false;
        game.doSpecial("shieldBlock", { onDone: () => { E.blocking = false; pc.blocking = false; } }); if (game.special?.anim !== "shieldBlock") return false;   // (a loop: doSpecial says 0)
        E.blocking = true; pc.blocking = true; sfx("pat"); return true;
      }
      if (!on && E.blocking) { E.blocking = false; pc.blocking = false; if (game.special?.anim === "shieldBlock") game.endSpecial(); return true; }
      return false;
    };
    const steer0 = game.held?.steer;
    if (game.held) game.held.steer = (it) => {
      if (E.blocking) {
        // (creator C40, §25.4: attack with the shield up is the shield bash, once learned: the controller's own move)
        const bash = it.attack && it.dashHeld && E.shield() && pc.abilities?.bash;
        if (!it.dashHeld || !E.shield() || it.attack || it.jump || game.special?.anim !== "shieldBlock") E.block(false);
        else { it.mx = 0; it.my = 0; it.dash = false; it.any = false; if (it.cursor) { /* he keeps facing the way he braced */ } return; }
        if (bash) { it.attack = false; it.dash = false; it.bash = true; }
      } else if ((it.dash || it.dashHeld) && E.shield() && free() && !(it.mx || it.my)) {   // (moving, K is the slide or the roll: creator C40)
        it.dash = false; it.any = Boolean(it.mx || it.my || it.jump || it.attack || it.interact || it.drop || it.emote);
        if (!it.any) E.block(true);
      }
      return steer0?.(it);
    };
    // ---- a hit: armour softens it, the shield takes most of it
    const dmg0 = pc.damage;
    pc.damage = (n) => {
      let m = Math.max(0, Number(n) || 0); if (!m) return dmg0.call(pc, 0);
      const a = game.tailor?.gearStats?.().armor ?? 0;
      m = Math.max(1, m - 0.5 * Math.max(0, a));
      if (pc.blocking) { m = Math.round(m / 3 * 10) / 10; sfx("thock"); word("Blocked!", "#cfe8ff"); }
      return dmg0.call(pc, m);
    };
    // ---- two hands: a two-handed weapon in hand takes the shield off (into the satchel); a shield put on slings it
    const twoH = (k) => Boolean(V.Arms?.WEAPONS?.[k]?.twoHanded || (GK()?.get?.(k)?.twoHanded && V.Arms?.WEAPONS?.[k]));
    if (arms) {
      const eq0 = arms.equip;
      arms.equip = (kind, quiet) => {
        const r = eq0(kind, quiet);
        if (r && twoH(kind) && wr?.worn?.offhand) { if (inv.unwear?.("offhand")) pc.say("Two hands for this one!", "neutral"); }
        return r;
      };
      // (the card and the hints name a weapon from data by its own name: arms.js asks)
    }
    if (wr) {
      const wear0 = wr.wear;
      wr.wear = (kind) => { const it = V.Wardrobe.ITEMS[wr.canon?.(kind) ?? kind]; const r = wear0(kind); if (r && it?.slot === "offhand" && arms?.hand && twoH(arms.hand)) arms.putAway?.(true); return r; };
    }
    // ---- a system grants a piece (a gift, a dig, a quest): into the satchel (else at his feet)
    E.grant = (id, n = 1) => { ensure(id); INV().ensure?.(id); let got = 0; for (let i = 0; i < n; i++) { if (inv.add(id, 1)) got++; else inv.spawn?.(id, pc.x + 10, pc.y + 4); } return got; };
    // ---- a blueprint page found: Mom can knit it (all its pages: learned)
    E.unlock = (id) => { const T = game.tailor; if (!T || !V.Tailoring.BLUEPRINTS[id]) return false; return T.learned?.(id) || Boolean(T.learn?.(id)); };
    E.openGate = (g) => { openGate(g); return true; };
    // ---- the sets (gear wave G4, GEAR-CATALOGUE §19): a whole set's bonus counts with the rest of his gear (the kit's setsOf)
    const T0 = game.tailor;
    if (T0?.gearStats) {
      const gs0 = T0.gearStats;
      T0.gearStats = () => {
        const a = gs0(), b = GK()?.setsOf?.({ ...(wr?.worn ?? {}), ...(arms?.hand ? { weapon: arms.hand } : {}) })?.bonus; if (!b) return a;
        for (const k of STATK) a[k] = (a[k] ?? 0) + (b[k] ?? 0);
        a.resist = { ...(a.resist ?? {}) }; for (const [r, n] of Object.entries(b.resist ?? {})) a.resist[r] = (a.resist[r] ?? 0) + n;
        if (b.crit) a.crit = (a.crit ?? 0) + b.crit;
        return a;
      };
    }
    E.sets = () => GK()?.setsOf?.({ ...(wr?.worn ?? {}), ...(arms?.hand ? { weapon: arms.hand } : {}) })?.sets.filter((s) => s.have > 0) ?? [];
    // ---- a light in his hand (gear wave G4: the torch, the hand lantern; any piece with a light meta, the map editor's
    // lamp fields: reach, colour, k, flicker, z): outdoors through vil.lights, indoors through the house's lights (the
    // cellar's own lantern's numbers: the pool follows him, a little to the side he faces, bobbing as he walks)
    E.heldLight = () => {
      for (const k of [wr?.worn?.offhand, arms?.hand]) { const d = k && GK()?.docOf?.(k); if (d?.light) return d.light; }
      return null;
    };
    const DIRX = { E: 6, W: -6, NE: 5, SE: 5, NW: -5, SW: -5, N: 5, S: 5 };
    const lightNow = (Lt, x, y, z) => {
      const t = game.t ?? (Date.now() / 1000), fl = Lt.flicker === "flame" ? 0.86 + 0.14 * Math.round((Math.sin(t * 11) * Math.sin(t * 6.3) + 1) * 1.5) / 3 : 1;
      const bob = Math.abs(Math.sin((pc.walkT ?? t * 3) * 2)) * (Math.hypot(pc.vx ?? 0, pc.vy ?? 0) > 4 ? 1 : 0);
      return { x: x + (DIRX[pc.dir] ?? 5), y: y + (pc.dir === "N" ? -1 : 1), z: z + (Lt.z ?? 20) + bob, r: Lt.reach ?? 64, k: (Lt.k ?? 0.9) * fl, squash: Lt.squash ?? 0.6, flame: Lt.flicker === "flame", ...(Lt.color ? { color: Lt.color } : {}) };
    };
    const vil = game.vil;
    if (vil?.lights) { const vl0 = vil.lights; vil.lights = () => { const out = vl0(); const Lt = E.heldLight(); if (Lt && !pc.inside) out.push(lightNow(Lt, pc.x, pc.y, (pc.z ?? 0))); return out; }; }
    // (the house is installed after us: wrap its lights once it's there)
    const wrapHouse = () => {
      const H = game.house; if (!H?.lights || H._heldLight) return Boolean(H?._heldLight);
      const hl0 = H.lights; H._heldLight = true;
      H.lights = (f = H.floor) => { const out = hl0(f); const Lt = E.heldLight(); if (Lt && H.inside && f === H.floor && H.pipIn && H.origin) { const q = H.pipIn(), o = H.origin(f); out.push(lightNow(Lt, o.x + q.x, o.y + q.y, (pc.ground ?? 0) + (pc.z ?? 0))); } return out; };
      return true;
    };
    if (!wrapHouse() && root.setTimeout) setTimeout(wrapHouse, 0);
    E.list = list;
    blockAnim();
    game.equip = E;
    return E;
  }
  function openGate(g) {
    if (!g || gates.has(g)) return; gates.add(g); store.set(GATE_KEY, [...gates]);
    // (the pieces it held back come into their own: registered again with their real band)
    for (const [id, e] of [...DATA]) if (e.gated) { DATA.delete(id); delete WR()?.BASE_ITEMS?.[id]; const I = INV()?.ITEMS?.[id]; if (I?.data) delete INV().ITEMS[id]; registerDoc(e.doc); }
  }
  const list = () => [...DATA.values()].map((e) => ({ id: e.id, role: e.role, slot: e.slot, band: e.band, gated: e.gated, notes: e.notes.slice() }));

  V.Equip = { install, refresh, list, ensure, get: (id) => DATA.get(id) ?? null, warnings, rig, wear2d, mannequin2d, variantItem, heldAs, roll, gateOpen, openGate, SHAPES, shapeOf, bigSprite, small2d, enforce };
  blockAnim();
  refresh();
})(typeof window !== "undefined" ? window : globalThis);
