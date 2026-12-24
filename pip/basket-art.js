// Mom's basket-only knits as THINGS (the data: shared/basket-knits.js): satchel items and wardrobe pieces, their pocket
// icons, their ground sprites in both styles, and how the wearable ones look on Pip in the old 2D style (the 3D gear:
// art3d/basket-rig.js). To keep forty-odd pieces sane, every picture comes from a small set of parametric shapes
// (hat, pom hat, earmuffs, headband, scarf, sweater, pants, mittens, socks, cape, cloth, cosy, toy, fish, pouch…)
// painted in the item's palette with its pattern (stripes, dots, checks, zigzag, hearts, stars, flames, rings, rainbow,
// a gold emblem, sparkles); the rarest have their own shapes/patterns (the Infinite Scarf's coil, the starry shawl, the
// hero's cape with its gold P, the golden fleece's sparkle, the rainbow sweater).
//   Village.BasketArt = { sprite(id), small(id), icon(id), rows(id) }
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, BK = V?.BasketKnits, INV = V?.Inventory;
  if (!BK || !INV || !P?.Props) return;
  const ITEMS = BK.ITEMS;
  // ---- the shapes. H highlight, M main (the pattern goes here), m main shade, T trim, t trim shade, A accent, a accent
  // shade, k dark (eyes), w white, g a glint
  const SH = {
    hat: [".....MMMM.....", "...MHMMMMMm...", "..MHMMMMMMMm..", "..MHMMMMMMMm..", "..MMMMMMMMMm..", "..TtTtTtTtTt..", "..tTtTtTtTtT.."],
    pomhat: [".....AAa......", "....AAAAa.....", ".....MMMM.....", "...MHMMMMMm...", "..MHMMMMMMMm..", "..MMMMMMMMMm..", "..TtTtTtTtTt..", "..tTtTtTtTtT.."],
    earmuffs: ["....TTTTTT....", "...T......T...", "..T........T..", ".MMm......MMm.", "MHMMm....MHMMm", "MMMMm....MMMMm", "MMMmm....MMMmm", ".mmm......mmm."],
    headband: ["...MMMMMMMM...", ".MMTTTTTTTTMM.", "MMm........mMM", "MMm........mMM", ".MMTTTTTTTTMM.", "...MMMMMMMM.MA", "............AA"],
    scarf: [".MMTTMMTTMMTTMM.", ".HMTTHMTTHMTTMm.", ".mmttmmttmmttMm.", "............TTt.", "............MMm.", "............TTt.", "............MMm.", "............T.T."],
    longscarf: ["..MMMMMMMMMMM...", ".MHMMMMMMMMMMm..", ".mmmmmmmmmmMMm..", "..MMMMMMMMMMMm..", ".MHMMMMMMMMMmm..", ".mmmmmmmmmMMm...", "..........MMm...", "..........MMMMMM", "...........mmmmm"],
    sweater: ["......TTTT......", "...MMMTttTMMm...", "..MHMMMMMMMMMm..", ".MHMMMMMMMMMMMm.", ".MHmMMMMMMMMmMm.", ".MMmMMMMMMMMmMm.", ".TT.MMMMMMMMm.Tt", "....MMMMMMMMm...", "....TtTtTtTtT..."],
    pants: [".TtTtTtTtTt.", ".MHMMMMMMMm.", ".MHMMMMMMMm.", ".MHMm..MHMm.", ".MHMm..MHMm.", ".MMMm..MMMm.", ".MMMm..MMMm.", ".TTTt..TTTt."],
    mittens: ["..MMM....MMM..", ".MHMMm..MHMMm.", "MMHMMm..MHMMmM", "MMMMMm..MMMMmM", ".MMMMm..MMMMm.", ".TtTtT..TtTtT.", ".tTtTt..tTtTt."],
    socks: [".TTTt...TTTt..", ".MHMm...MHMm..", ".MHMm...MHMm..", ".MHMm...MHMm..", ".MHMMMm.MHMMMm", ".MMMMMm.MMMMMm", "..mmmm...mmmm."],
    cape: ["....TTTTTT....", "...TAMMMMAT...", "..MMHMMMMMMm..", "..MHMMMMMMMm..", ".MHMMMMMMMMMm.", ".MHMMMMMMMMMm.", "MHMMMMMMMMMMMm", "MMMMMMMMMMMMMm", "TtTtTtTtTtTtTt"],
    cloth: ["..TTTTTTTTTT..", "..TMMMMMMMMT..", "..TMHMMMMMMT..", "..TMMMMMMMMT..", "..TMMMMMMMMT..", "..TMMMMMMmmT..", "..TTTTTTTTTT..", "..t.t.t.t.t..."],
    cosy: ["......AA......", ".....AAa......", "....MMMMMm....", "...MHMMMMMm...", "..MHMMMMMMMm..", "..MMMMMMMMMm..", "..MMMMMMMMMm..", "..TTTTTTTTTt.."],
    toy: ["...AA....AA...", "...AMMMMMMA...", "..MHMMMMMMMm..", "..MMkMMMMkMm..", "..MMMMAAMMMm..", "..MMMMMMMMMm..", "...MMMMMMMm...", "...mm....mm..."],
    fish: ["....MMMMM.....", "..MMHMMMMMm..A", ".MkMMMMMMMMmAA", "MMMMMMMMMMMMAA", ".MMMMMMMMMmm.A", "..mmMMMMmm....", "....mmmm......"],
    pouch: [".....T..T.....", "....TTTTTT....", "...MMMMMMMm...", "..MHMMMMMMMm..", "..MMMkMMkMMm..", "..MMMMAAMMMm..", "..MMMMMMMMMm..", "...mmmmmmmm..."],
    petsweater: ["..TT......TT..", ".TMMMMMMMMMMT.", ".MHMMMMMMMMMm.", ".MHMMMMMMMMMm.", ".MMMMMMMMMMMm.", "..TT.TT.TT.TT."],
    beardwarmer: ["..TTTTTTTTTT..", ".TT........TT.", ".MMm.TTTT.MMm.", ".MMMMMMMMMMMm.", "..MHMMMMMMMm..", "...MMMMMMMm...", "....MMMMMm....", ".....MMMm.....", "......Mm......"],
    dummycosy: ["......AA......", ".....MMMm.....", "....MkMkMm....", "....MMMMMm....", "...TTTTTTTt...", "..MMMMMMMMMm..", "..MHMMMMMMMm..", "..MMMMMMMMMm..", "..TTTTTTTTTt.."],
    onemitten: [".....MMMM.....", "....MHMMMm....", "..MMMHMMMm....", "..MMMMMMMm....", "...MMMMMMm....", "....TtTtTt....", "....tTtTtT...."],
    booties: [".TT.TT..TT.TT.", ".MM.MM..MM.MM.", ".MMmMMm.MMmMMm", "..mm.mm..mm.mm"],
    coil: ["....MMMMMMM....", "..MMMMMMMMMMM..", ".MHmmmmmmmmMMm.", ".MMMMMMMMMMMMm.", "MHmmmmmmmmmmMMm", "MMMMMMMMMMMMMMm", ".mmmmmmmmmmmmm."],
  };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  // the pattern on the main colour: which main cells turn accent (A), trim (T), shade (m) or a glint (g)
  function patterned(rows, pat) {
    const h = rows.length, w = Math.max(...rows.map((r) => r.length));
    return rows.map((r0, y) => [...r0.padEnd(w, ".")].map((ch, x) => {
      if (ch !== "M") return ch;
      switch (pat) {
        case "stripes": return y % 3 === 1 ? "A" : ch;
        case "dots": return (x + (y % 2) * 2) % 4 === 0 && y % 2 === 0 ? "A" : ch;
        case "checks": return ((x >> 1) + (y >> 1)) % 2 ? "A" : ch;
        case "zigzag": return (x + Math.abs((y % 4) - 2)) % 4 === 0 ? "A" : ch;
        case "hearts": return hash(x, y) > 0.82 ? "A" : ch;
        case "stars": return hash(x * 3, y * 5) > 0.84 ? (hash(x, y) > 0.5 ? "g" : "A") : ch;
        case "sparkle": return hash(x * 7, y * 3) > 0.86 ? "g" : (x + y) % 3 === 0 ? "H" : ch;
        case "flames": return y >= h - 3 && (x + y) % 3 !== 0 ? "A" : y === h - 4 && x % 3 === 1 ? "A" : ch;
        case "rings": return (x + y) % 2 === 0 ? "m" : ch;
        case "rainbow": return ["M", "A", "T"][y % 3];
        case "emblem": { const cx = Math.floor(w / 2) - 1, cy = Math.floor(h / 2) - 1, dx = x - cx, dy = y - cy; return (dx === 0 && dy >= -1 && dy <= 3) || (dy === -1 && dx >= 0 && dx <= 2) || (dy === 1 && dx >= 0 && dx <= 2) || (dx === 2 && dy === 0) ? "A" : ch; }
      }
      return ch;
    }).join(""));
  }
  const rowsCache = {};
  const rowsOf = (id) => (rowsCache[id] ??= patterned(SH[ITEMS[id].shape] ?? SH.cloth, ITEMS[id].pat));
  const palCache = {};
  function palOf(id) {
    if (palCache[id]) return palCache[id];
    const L = BK.look(id);
    return (palCache[id] = { H: L.mainR[0], M: L.mainR[1], m: L.mainR[2], d: L.mainR[3], T: L.trimR[1], t: L.trimR[2], A: L.accR[1], a: L.accR[2], k: "#2a1c24", w: "#ffffff", g: "#ffffff" });
  }
  // the old 2D style's little version: the same picture at half size (each 2×2 block → its commonest colour)
  const smallCache = {};
  function smallRows(id) {
    if (smallCache[id]) return smallCache[id];
    const r = rowsOf(id), h = r.length, w = r[0].length, out = [];
    for (let y = 0; y < h; y += 2) {
      let s = "";
      for (let x = 0; x < w; x += 2) {
        const cells = [r[y]?.[x], r[y]?.[x + 1], r[y + 1]?.[x], r[y + 1]?.[x + 1]].filter((c) => c && c !== ".");
        if (cells.length < 2) { s += "."; continue; }
        const n = {}; for (const c of cells) n[c] = (n[c] ?? 0) + 1;
        const pri = cells.includes("g") ? "g" : cells.includes("k") ? "k" : Object.entries(n).sort((a, b) => b[1] - a[1])[0][0];
        s += pri;
      }
      out.push(s);
    }
    return (smallCache[id] = out);
  }
  // ---- the ground sprite (3D) and the pocket icon: the engine's painter, outlined like everything else
  const big = {};
  function sprite(id) {
    if (id in big) return big[id];
    if (!ITEMS[id]) return (big[id] = null);
    const rows = rowsOf(id), C = P.Props.canvas(rows[0].length + 2, rows.length + 2); C.map(rows, 1, 1, palOf(id)); C.outline();
    return (big[id] = { w: C.w, h: C.h, px: C.px, ax: Math.round(C.w / 2), ay: C.h - 1 });
  }
  const _sprite = P.Props.sprite.bind(P.Props);
  P.Props.sprite = (kind, state) => (ITEMS[kind] ? sprite(kind) : _sprite(kind, state));
  if (V.KnitArt) {
    const _has = V.KnitArt.has, _small = V.KnitArt.small2d;
    V.KnitArt.has = (kind) => Boolean(ITEMS[kind]) || _has(kind);
    V.KnitArt.small2d = (key) => (ITEMS[key] ? { rows: smallRows(key), pal: palOf(key) } : _small(key));
  }
  const _icon = INV.iconURL, icons = {};
  const icon = (id) => (icons[id] ??= root.document ? P.Props.toCanvas(sprite(id)).toDataURL() : "");
  INV.iconURL = (kind) => (ITEMS[kind] ? icon(kind) : _icon(kind));

  // ---- the things: satchel items (wearables are wardrobe pieces too), names, lying in the yard
  const statWords = (s) => [s.armor && `Armor ${s.armor > 0 ? "+" : ""}${s.armor}`, s.warmth && `Warmth +${s.warmth}`, s.speed && `Speed ${s.speed > 0 ? "+" : ""}${s.speed}`, s.stamina && `Stamina +${s.stamina}`, s.luck && `Luck +${s.luck}`, s.magic && `Magic +${s.magic}`,
    ...Object.entries(s.resist).filter(([, v]) => v).map(([k, v]) => `${k[0].toUpperCase() + k.slice(1)} resist +${v}`)].filter(Boolean);
  const I = P.Interact;
  for (const id of BK.LIST) {
    const it = ITEMS[id], t = BK.TIERS[it.rarity], sw = statWords(it.stats);
    const hint = `${"★".repeat(t.stars)} ${t.name} · one of Mom's surprises${it.gift ? ` (for ${it.gift})` : ""}${sw.length ? " · " + sw.join(", ") : ""}${it.slot === "trinket" ? " (while it's in the satchel)" : ""}${it.fx ? ` · ${it.fx}` : ""} · ${it.text}`;
    INV.ITEMS[id] = { name: it.name, stack: 1, lines: [it.text.split(".")[0] + "!", "Mom made this!", "One of a kind!"], hint, basket: true, rarity: it.rarity, value: it.value, slot: it.slot, stats: it.stats, classAffinity: it.classAffinity, abilities: it.abilities, ...(it.wear ? { wear: id } : {}) };
    if (it.wear) V.Wardrobe.BASE_ITEMS[id] = { name: it.name, slot: it.slot, rig: BK.rig(id), art2d: "bk_" + id, from: "Mom", basket: true, armor: it.stats.armor || undefined, stats: it.stats, rarity: it.rarity, value: it.value, gum: it.gum || undefined };
    if (I) { if (!I.KINDS[id]) I.KINDS[id] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true, glint: it.glow }; I.NAMES[id] = it.name; }
  }
  // the yarns' satchel hints: now they're for Mom's basket
  for (const [k, txt] of [["bubblegum", "★★ Uncommon yarn · stretchy, sticky, smells like strawberries."], ["emberthread", "★★★ Rare yarn · ember-orange, warm to the touch, like the Emberheart Pendant."]]) if (INV.ITEMS[k]) INV.ITEMS[k].hint = txt + " Leave it in Mom's yarn basket and she might whip up something special.";

  // ---- on Pip in the old 2D style: an entry per wearable in Art2D.WEAR2D (registered as soon as the 2D art is there)
  function beanie(l, view, hx, hy, sway, pal, pom, stars) {
    const W = view === "side" ? 11 : 10;
    const rows = W === 10 ? ["..gggggg..", ".Gggggggg.", "cccccccccc", "GggGggGggG", "WwWwWwWwWw"] : ["..gggggg...", ".Gggggggg..", "cccccccccc.", "GggGggGggG.", "WwWwWwWwWw."];
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ".") l.set(hx + x, hy - 3 + y, stars && ch === "g" && hash(x, y) > 0.7 ? pal.P : pal[ch]); }));
    if (stars) { const d = view === "back" ? -1 : 1, px = hx + 5 + sway; for (let i = 0; i < 4; i++) { l.set(px - d * i, hy - 4 - (i > 1 ? 1 : 0), pal.g); l.set(px - d * i + d, hy - 4 - (i > 1 ? 1 : 0), pal.G); } l.set(px - d * 4, hy - 4, pal.P); l.set(px - d * 4, hy - 5, pal.P); return; }
    if (pom) { const px = hx + 4 + sway; l.set(px, hy - 4, pal.P); l.set(px + 1, hy - 4, pal.P); l.set(px, hy - 5, pal.P); l.set(px + 1, hy - 5, pal.p); l.set(px + 2, hy - 4, pal.p); return; }
    const px = hx + (view === "back" ? 3 : 5) + sway, d = view === "back" ? -1 : 1; l.set(px, hy - 4, pal.g); l.set(px + d, hy - 5, pal.g); l.set(px + 2 * d, hy - 5, pal.G);
  }
  function scarf2(l, view, x0, y0, sway, B, b, Wt, long, C3) {
    const c = (j) => (C3 ? [B, Wt, C3][j % 3] : j % 2 ? Wt : B), n = long ? 13 : 6;
    if (view === "side") { for (let x = x0; x < x0 + 7; x++) { l.set(x, y0, x % 2 ? B : Wt); l.set(x, y0 + 1, b); } for (let j = 0; j < n; j++) l.set(x0 - 1 - Math.round(Math.min(j, 6) * 0.4) + (j > 3 ? sway : 0), y0 + 1 + j, c(j)); if (long) for (let k = 0; k < 6; k++) l.set(x0 - 4 - k, y0 + n, c(n + k)); return; }
    for (let x = x0; x < x0 + 8; x++) { l.set(x, y0, x % 2 ? B : Wt); l.set(x, y0 + 1, b); }
    const tx = view === "back" ? x0 + 1 : x0 + 5; for (let j = 0; j < n; j++) { const xx = tx + (j > 3 ? sway : 0); l.set(xx, y0 + 2 + j, c(j)); l.set(xx + 1, y0 + 2 + j, j % 2 ? Wt : b); }
    if (long) for (let k = 0; k < 5; k++) { l.set(tx + 2 + k, y0 + 1 + n, c(n + k)); }
  }
  function wear2d(id) {
    const it = ITEMS[id], L = BK.look(id), M = L.mainR, T = L.trimR, A = L.accR;
    const hatPal = { g: M[1], G: M[2], c: it.pat === "stripes" || it.pat === "rings" ? A[1] : T[1], W: T[1], w: T[2], P: A[1], p: A[2] };
    // body patterns on the 2D torso: recolour some of its main-colour pixels (the frames are cached, so this is cheap)
    const tex = it.pat === "solid" ? null : (l) => { for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) { const c = l.get(x, y); if (c !== M[1]) continue;
      const on = it.pat === "stripes" ? y % 3 === 0 : it.pat === "rainbow" ? y % 3 !== 1 : it.pat === "dots" || it.pat === "hearts" ? (x + y * 2) % 5 === 0 : it.pat === "stars" || it.pat === "sparkle" ? hash(x, y) > 0.8 : it.pat === "rings" ? (x + y) % 2 === 0 : it.pat === "flames" ? y > l.h - 9 && (x + y) % 3 === 0 : (x + y) % 4 === 0;
      if (on) l.set(x, y, it.pat === "rainbow" ? (y % 3 === 0 ? A[1] : T[1]) : it.pat === "rings" ? M[2] : it.pat === "sparkle" ? "#ffffff" : A[1]); } };
    switch (it.shape) {
      case "hat": return { slot: "head", draw(l, view, hx, hy, sway) { beanie(l, view, hx, hy, sway, hatPal, false, false); } };
      case "pomhat": return { slot: "head", draw(l, view, hx, hy, sway) { beanie(l, view, hx, hy, sway, hatPal, true, it.pat === "stars"); } };
      case "earmuffs": return { slot: "head", draw(l, view, hx, hy) {
        const W = view === "side" ? 11 : 10; for (let x = 1; x < W - 1; x++) l.set(hx + x, hy - 1 + (x === 1 || x === W - 2 ? 1 : 0), T[1]);
        const muff = (x) => { for (let y = 0; y < 3; y++) for (let k = 0; k < 2; k++) l.set(x + k, hy + 3 + y, y === 0 && k === 0 ? M[0] : y === 2 ? M[2] : M[1]); };
        if (view === "side") muff(hx + 4); else { muff(hx - 1); muff(hx + W - 1); } } };
      case "headband": return { slot: "head", draw(l, view, hx, hy) {
        const W = view === "side" ? 11 : 10; for (let x = 0; x < W; x++) { l.set(hx + x, hy + 1, M[1]); l.set(hx + x, hy + 2, x % 3 === 1 ? T[1] : M[2]); }
        if (view !== "front") { const kx = view === "side" ? hx - 1 : hx + 6; l.set(kx, hy + 2, M[1]); l.set(kx - 1, hy + 3, M[1]); l.set(kx - 1, hy + 4, M[2]); } } };
      case "scarf": return { slot: "neck", draw(l, view, x0, y0, sway) { scarf2(l, view, x0, y0, sway, M[1], M[2], it.pat === "solid" ? M[2] : A[1] ?? T[1]); } };
      case "longscarf": return { slot: "neck", draw(l, view, x0, y0, sway) { scarf2(l, view, x0, y0, sway, M[1], M[2], T[1], true, A[1]); } };
      case "sweater": return { slot: "body", pal: { T: M[1], t: M[2], u: M[3], P: M[1], p: M[2], R: T[1], K: T[2] }, tex };
      case "pants": return { slot: "legs", pal: { L: M[1], l: M[2] } };
      case "mittens": return { slot: "hands", hands: { S: M[1], s: M[2], cuff: T[1] } };
      case "socks": return { slot: "feet", pal: { F: M[1], f: M[2] } };
      case "cape": return { slot: "back", cape(l, view, Lx, top, hipY, sway) {
        // front and side: behind him (only the edges show round his body and legs); back: over his back
        const bot = hipY + 5, pat = (x, y) => (it.pat === "stars" && hash(x, y) > 0.82 ? A[1] : M[(x + y) % 5 === 0 ? 2 : 1]);
        if (view === "side") { for (let y = top; y <= bot; y++) { const k = (y - top) / (bot - top), x1 = 13 + Lx, x0 = Math.round(x1 - 2 - k * 4) + (y > top + 4 ? sway : 0); for (let x = x0; x <= x1; x++) l.set(x, y, y === bot || x === x0 ? T[1] : pat(x, y)); } return; }
        const x0 = view === "back" ? 11 + Lx : 9 + Lx, x1 = view === "back" ? 20 + Lx : 22 + Lx;
        for (let y = top; y <= bot; y++) { const k = (y - top) / (bot - top), a = Math.round(x0 + 1 - k * 2), b = Math.round(x1 - 1 + k * 2); for (let x = a; x <= b; x++) l.set(x, y, y === bot || x === a || x === b ? T[1] : pat(x, y)); }
        if (view === "back" && it.pat === "emblem") { const cx = 14 + Lx, cy = top + 3; for (const [dx, dy] of [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [1, 0], [2, 0], [2, 1], [1, 2], [2, 2]]) l.set(cx + dx, cy + dy, A[1]); }
        if (view === "front") { l.set(15 + Lx, top, A[1]); l.set(16 + Lx, top, A[1]); }
      } };
    }
    return undefined;
  }
  let reg = 0;
  function register2d() {
    const A2 = root.Art2D; if (!A2?.WEAR2D) return false;
    for (const id of BK.LIST) if (ITEMS[id].wear) { const e = wear2d(id); if (e) A2.WEAR2D["bk_" + id] = e; }
    return true;
  }
  if (!register2d() && root.setInterval) { const iv = setInterval(() => { if (register2d() || ++reg > 300) clearInterval(iv); }, 100); }
  V.BasketArt = { sprite, small: (id) => ({ rows: smallRows(id), pal: palOf(id) }), icon, rows: rowsOf, statWords, register2d };
})(typeof window !== "undefined" ? window : globalThis);
