// The gear kit (creator PLAN C9, §8; GEAR-CATALOGUE.md §3–§5): every wearable and held thing as DATA ("pip-gear"),
// turned into what the game already draws with: Pip.Rig.Gear entries (3D, on the rig's bones, every pose), Weapons
// shapes and prop shapes (held things), Art2D.WEAR2D entries (Pip's 2D), 2D overlays for any humanoid body
// (OldNPC.renderHuman), Wardrobe.ITEMS and ItemStats entries. One item fits every body: its parts are placed relative
// to the body (the head's radii, the torso's own rings, the limbs' own radii), and the fit factors are exactly 1 on
// Pip, so a piece ported from code draws Pip byte-identically (tools/creator/tests/gear-hash.mjs proves it).
//
// A gear document's drawing is a short list of OPS (blob, capsule, splat, sweep, sleeve, let, for, each, if, use, call,
// return) whose numbers may be FORMULAS ("r[1] * 0.74", "add(Hd.c, mv(Hd.M, [0, 1.4, -0.4]))"): a tiny expression
// language with its own parser (numbers, strings, + - * / %, comparisons, && || ??, ? :, [..], a.b, x[i] and a fixed list of
// functions; no other code can run). Material rules are formulas too ("=u[1] < 0.05 ? null : 'hatMain'").
//
//   Village.GearKit.install(docs?)    registers Village.GearData (+ docs): the data path (each code original is kept)
//   .useData(on)                      switch every entry between data and the code originals (the fallback)
//   .get(id) · .list() · .register(doc) · .unregister(id)
//   .dress(of, wear, { doc })         a rig outfit (any body) wearing { slot: gearKey } (3D)
//   .pipOutfit(wear)                  Pip's rig outfit + his 2D wear map for { slot: gearKey }
//   .spec2d(doc)                      a humanoid character's 2D spec with its worn gear (Humanoid2D.specFor hook)
//   .equip(wear, key, o) / .unequip(wear, slot) / .conflicts(wear, key)   slot rules (two-handed, the satchel…)
//   .lint(doc)                        the balance linter (GEAR-CATALOGUE §5: the bands, "good, not crazy")
//   .compile(src) → fn(scope)         the expression compiler (for the editor and the tests)
//   .hooks: rig (Pip.Rig.hooks.gear), human2d (OldNPC), pip2d (Art2D)  ·  .SLOTS, .LAYERS, .BANDS, .TIERS
// Worker-safe (no DOM unless 2D is drawn). Load after the gear code it ports (family-rig, basket-rig, held-rig,
// wardrobe, steel, item-stats); the 2D half installs itself once Art2D is there.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const Pip = root.Pip, R = Pip?.Rig;
  const K = R?.KIT;

  // ============================================================================================== the standard
  // GEAR-CATALOGUE §3.1 (slots) and §3.2 (layers: back to front, the same in both styles)
  const SLOTS = ["head", "face", "neck", "body", "armor", "waist", "legs", "feet", "hands", "back", "bag", "weapon", "offhand", "ring1", "ring2", "trinket"];
  const LAYERS = ["backCloth", "legs", "feet", "body", "armor", "waist", "neck", "back", "hands", "face", "hair", "head", "held"];
  const SLOT_LAYER = { head: "head", face: "face", neck: "neck", body: "body", armor: "armor", waist: "waist", legs: "legs", feet: "feet", hands: "hands", back: "back", bag: "back", weapon: "held", offhand: "held", ring1: "hands", ring2: "hands", trinket: "waist" };
  const SLOT_NAMES = { head: "Head", face: "Face", neck: "Neck", body: "Body", armor: "Armour", waist: "Waist", legs: "Legs", feet: "Feet", hands: "Hands", back: "Back", bag: "Satchel", weapon: "Main hand", offhand: "Off hand", ring1: "Ring", ring2: "Ring", trinket: "Trinket" };
  // GEAR-CATALOGUE §4 (materials: tier, stat multiplier, rarity floor) and §5 (bands)
  const TIERS = {
    cloth: { tier: 0, mult: 0.5, floor: "common", label: "Cloth" }, wool: { tier: 0, mult: 0.6, floor: "common", label: "Wool / knit" },
    hide: { tier: 1, mult: 0.8, floor: "common", label: "Hide / fur" }, leather: { tier: 1, mult: 1.0, floor: "common", label: "Leather" },
    studded: { tier: 2, mult: 1.3, floor: "uncommon", label: "Boiled / studded leather" }, wood: { tier: 2, mult: 1.0, floor: "common", label: "Wood" },
    bronze: { tier: 2, mult: 1.4, floor: "uncommon", label: "Bronze" }, chain: { tier: 3, mult: 1.8, floor: "uncommon", label: "Chain / mail" },
    iron: { tier: 3, mult: 2.0, floor: "uncommon", label: "Iron" }, steel: { tier: 4, mult: 2.4, floor: "rare", label: "Steel" },
    moonsteel: { tier: 4, mult: 2.6, floor: "uncommon", label: "Moonsteel" }, silver: { tier: 5, mult: 2.2, floor: "rare", label: "Silver" },
    sunsteel: { tier: 5, mult: 3.0, floor: "epic", label: "Sunsteel" }, ember: { tier: 6, mult: 3.2, floor: "epic", label: "Emberforged" },
    bone: { tier: 2, mult: 1.0, floor: "uncommon", label: "Bone" }, gold: { tier: 3, mult: 1.2, floor: "uncommon", label: "Gold" },
    // (wave G2: the looks of a metal piece that aren't a tier of their own: old rusted iron, brass fittings)
    rusted: { tier: 3, mult: 1.6, floor: "common", label: "Rusted iron" }, brass: { tier: 2, mult: 1.4, floor: "uncommon", label: "Brass" }, tin: { tier: 0, mult: 0.5, floor: "common", label: "Tin" },
  };
  const BANDS = {
    B0: { stage: "start", armor: [0, 1], other: [0, 1], damage: [1, 2], crit: 0.03, extras: 1, value: [1, 10] },
    B1: { stage: "early", armor: [1, 3], other: [1, 2], damage: [2, 3], crit: 0.05, extras: 2, value: [8, 40] },
    B2: { stage: "early-mid", armor: [3, 4], other: [2, 3], damage: [3, 4], crit: 0.08, extras: 3, value: [30, 120] },
    B3: { stage: "mid", armor: [4, 6], other: [3, 4], damage: [4, 6], crit: 0.1, extras: 4, value: [100, 300] },
    B4: { stage: "late", armor: [6, 8], other: [4, 5], damage: [6, 8], crit: 0.12, extras: 5, value: [250, 600] },
    B5: { stage: "story", armor: [8, 10], other: [5, 6], damage: [8, 10], crit: 0.15, extras: 9, value: [600, 1e9] },
  };
  const RARITY = ["junk", "common", "uncommon", "rare", "epic", "legendary", "mythic"];
  // the band's sword (the weapon curve's reference: damage × (1 + crit) ÷ stamina cost, GEAR-CATALOGUE §5 rule 3)
  const BAND_SWORD = { B0: { damage: 2, crit: 0.03, staminaCost: 9 }, B1: { damage: 3, crit: 0.05, staminaCost: 20 }, B2: { damage: 4, crit: 0.06, staminaCost: 30 }, B3: { damage: 5, crit: 0.08, staminaCost: 30 }, B4: { damage: 7, crit: 0.1, staminaCost: 32 }, B5: { damage: 9, crit: 0.12, staminaCost: 34 } };

  // ============================================================================================== the expression language
  const IDENT = /^[A-Za-z_$][\w$]*$/, BAD = new Set(["constructor", "__proto__", "prototype", "__defineGetter__", "__defineSetter__", "__lookupGetter__", "eval", "Function", "window", "globalThis", "self", "document", "this"]);
  const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const FN = {
    abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, atan2: Math.atan2, floor: Math.floor, ceil: Math.ceil, round: Math.round, sqrt: Math.sqrt,
    min: Math.min, max: Math.max, hypot: Math.hypot, pow: Math.pow, sign: Math.sign, trunc: Math.trunc,
    lerp: (a, b, k) => a + (b - a) * k, smooth: (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); },
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)), vec: (x, y, z) => [x, y, z],
    add: vadd, sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mulS: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    mv: (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]],
    lerp3: (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k],
    frame3: (a, b, c) => [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]],
    // (the basket knits' little hash, art3d/basket-rig.js)
    hash: (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); },
    // a ring table's segment for a height (the family's torso sweeps: while (i < n − 2 && t[i + 1][0] < h) i++)
    seg: (t, h) => { let i = 0; while (i < t.length - 2 && t[i + 1][0] < h) i++; return i; },
    // any of a list of unit vectors within an angle of u (the club's knots: knots.some((k) => dot(u, k) > th))
    near: (list, u, th) => list.some((k) => k[0] * u[0] + k[1] * u[1] + k[2] * u[2] > th),
    len2: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), has: (o, k) => Boolean(o && o[k] != null), list: (...a) => a,
    str: (v) => String(v), num: (v) => Number(v), isNum: (v) => typeof v === "number",
  };
  if (K) Object.assign(FN, { Rx: K.Rx, Ry: K.Ry, Rz: K.Rz, mm: K.mm });
  // ---- textures (wave G1): a region's surface pattern, named after the materials libraries' fabrics (shared/texmap.js
  // ids: fab_gingham, fab_calico_sprig…). The rig paints per sample, so the kit has its own small version of each pattern:
  // at(x, y) → the tone role of a point (0 the region's colour, 1 its second colour "alt", 2 between the two "mid"); x, y
  // are pixels in 2D and surface units (about a pixel) in 3D: around × up on a garment, across × along a limb
  const md = (a, n) => ((a % n) + n) % n, hsh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const check2 = (n) => (x, y) => { const a = md(Math.floor(x / n), 2), b = md(Math.floor(y / n), 2); return a && b ? 0 : a || b ? 2 : 1; };
  const TEX = {
    fab_gingham: { label: "Gingham (small)", at: check2(2) }, fab_gingham_large: { label: "Gingham (large)", at: check2(3) }, fab_buffalo: { label: "Buffalo check", at: check2(3) },
    fab_plaid: { label: "Plaid (tartan)", at: (x, y) => { const a = md(x, 7), b = md(y, 7); return a === 5 || b === 5 ? 1 : a < 2 || b < 2 ? 2 : 0; } },
    fab_madras: { label: "Madras", at: (x, y) => { const a = md(x, 6), b = md(y, 6); return a === 0 && b === 0 ? 1 : a < 2 || b < 2 ? 2 : 0; } },
    fab_ticking: { label: "Ticking stripe", at: (x) => (md(x, 4) === 0 ? 0 : md(x, 4) === 1 ? 2 : 1) },
    fab_stripe: { label: "Stripe", at: (x) => (md(x, 3) === 0 ? 1 : 0) },
    fab_calico_sprig: { label: "Calico (sprig)", at: (x, y) => { const h = hsh(Math.floor(x / 2), Math.floor(y / 2)); return h > 0.84 ? 1 : h > 0.74 ? 2 : 0; } },
    fab_calico_rose: { label: "Calico (rosebud)", at: (x, y) => { const ox = md(Math.floor(y / 4), 2) * 2, a = md(x + ox, 4), b = md(y, 4); return a === 1 && b === 1 ? 1 : (a === 0 || a === 2) && b === 1 || a === 1 && (b === 0 || b === 2) ? 2 : 0; } },
    fab_chintz: { label: "Chintz floral", at: (x, y) => { const h = hsh(Math.floor(x / 3), Math.floor(y / 3)); return h > 0.7 ? (md(x + y, 2) ? 1 : 2) : 0; } },
    fab_paisley: { label: "Paisley", at: (x, y) => { const h = hsh(Math.floor(x / 3), Math.floor(y / 4)); return h > 0.75 ? 1 : h > 0.6 && md(x, 2) ? 2 : 0; } },
    fab_polka: { label: "Polka dot", at: (x, y) => (md(y, 3) === 1 && md(x + md(Math.floor(y / 3), 2) * 2, 4) === 1 ? 1 : 0) },
    fab_lace: { label: "Lace", at: (x, y) => (md(x, 3) === 1 && md(y, 3) === 1 ? 2 : md(x + y, 3) === 0 && md(y, 2) ? 2 : 0) },
    fab_eyelet: { label: "Eyelet", at: (x, y) => (md(x + md(Math.floor(y / 3), 2) * 2, 4) === 1 && md(y, 3) === 1 ? 2 : 0) },
    fab_burlap: { label: "Burlap", at: (x, y) => (md(x, 2) !== md(y, 2) && hsh(x, y) > 0.35 ? 2 : 0) },
    fab_wool_knit: { label: "Wool knit (rib)", at: (x, y) => (md(x, 2) === 1 ? 2 : md(y, 4) === 0 && hsh(x, y) > 0.7 ? 2 : 0) },
    fab_wool_felt: { label: "Felted wool", at: (x, y) => (hsh(x, y) > 0.9 ? 2 : 0) },
    fab_twill: { label: "Homespun twill / denim", at: (x, y) => (md(x + y, 3) === 0 ? 2 : 0) },
    fab_corduroy: { label: "Corduroy", at: (x) => (md(x, 2) === 1 ? 2 : 0) },
    fab_velvet: { label: "Velvet", at: (x, y) => (hsh(x, y) > 0.96 ? 1 : 0) },
    fab_tweed: { label: "Tweed", at: (x, y) => { const h = hsh(x, y); return h > 0.86 ? 1 : h > 0.6 ? 2 : 0; } },
    fab_quilt_ninepatch: { label: "Quilt: nine-patch", at: (x, y) => (md(Math.floor(x / 3) + Math.floor(y / 3), 2) ? 1 : md(Math.floor(x / 9) + Math.floor(y / 9), 2) ? 2 : 0) },
    fab_leather: { label: "Leather (smooth)", at: (x, y) => (hsh(x, y) > 0.94 ? 2 : 0) },
    fab_leather_worn: { label: "Leather (worn)", at: (x, y) => { const h = hsh(x, y); return h > 0.95 ? 1 : h > 0.8 ? 2 : 0; } },
    fab_leather_tooled: { label: "Leather (tooled)", at: (x, y) => (md(x + y, 4) === 0 && md(x - y, 4) === 0 ? 2 : md(y, 6) === 0 ? 2 : 0) },
    fab_sheepskin: { label: "Sheepskin", at: (x, y) => (hsh(Math.floor(x / 2), Math.floor(y / 2)) > 0.55 ? 2 : hsh(x, y) > 0.9 ? 1 : 0) },
    fab_fur: { label: "Fur pelt", at: (x, y) => (hsh(x, Math.floor(y / 3)) > 0.55 ? 2 : 0) },
    fab_straw: { label: "Woven straw", at: (x, y) => (md(x, 2) === md(y, 2) ? 0 : 2) },
    // (wave G2: metals, named after materials-lib3's met_*, and armour's own surfaces: mail rings, scales, quilting, studs)
    met_iron: { label: "Wrought iron", at: (x, y) => { const h = hsh(x, y); return h > 0.95 ? 1 : h > 0.86 ? 2 : 0; } },
    met_iron_rust: { label: "Rusted iron", at: (x, y) => { const h = hsh(Math.floor(x / 2), Math.floor(y / 2)), k = hsh(x, y); return h > 0.62 ? (k > 0.3 ? 1 : 2) : h > 0.5 && k > 0.5 ? 2 : 0; } },
    met_hammered: { label: "Hammered steel", at: (x, y) => { const h = hsh(Math.floor(x / 2), Math.floor(y / 2)); return h > 0.78 ? 2 : hsh(x, y) > 0.97 ? 1 : 0; } },
    met_brass: { label: "Brass", at: (x, y) => (hsh(x, y) > 0.93 ? 2 : 0) },
    met_brass_tarnished: { label: "Tarnished brass", at: (x, y) => { const h = hsh(Math.floor(x / 2), y); return h > 0.8 ? 1 : h > 0.68 ? 2 : 0; } },
    met_moonsteel: { label: "Moonsteel", at: (x, y) => (md(x + y * 2, 9) === 0 ? 1 : md(x + y * 2, 9) === 1 ? 2 : 0) },
    arm_mail: { label: "Mail (rings)", at: (x, y) => (md(y, 2) === 0 ? (md(x, 2) === 0 ? 0 : 2) : (md(x, 2) === 1 ? 0 : 1)) },
    arm_scale: { label: "Scales", at: (x, y) => { const r = Math.floor(y / 3), a = md(x + md(r, 2) * 2, 4), b = md(y, 3); return b === 2 ? 1 : a === 0 ? 2 : 0; } },
    arm_quilt: { label: "Quilted (diamonds)", at: (x, y) => (md(x + y, 4) === 0 || md(x - y, 4) === 0 ? 2 : 0) },
    arm_studs: { label: "Studs", at: (x, y) => (md(x, 3) === 1 && md(y, 3) === 1 ? 1 : 0) },
    arm_lames: { label: "Plate lames", at: (x, y) => (md(y, 4) === 3 ? 2 : md(y, 4) === 0 && hsh(x, y) > 0.8 ? 1 : 0) },
    // (wave G3: woods for hafts, staves, stocks and bows, named after materials-lib3's wd_*: x across the grain, y along it)
    wd_oak: { label: "Oak", at: (x, y) => (md(x + Math.floor(y / 7), 4) === 0 ? 2 : hsh(Math.floor(x / 2), Math.floor(y / 5)) > 0.95 ? 1 : 0) },
    wd_ash: { label: "Ash", at: (x, y) => (md(x + Math.floor(y / 9), 3) === 0 ? 2 : 0) },
    wd_hickory: { label: "Hickory", at: (x, y) => (md(x + Math.floor(y / 6), 3) === 0 ? 2 : hsh(x, Math.floor(y / 3)) > 0.93 ? 1 : 0) },
    wd_walnut: { label: "Walnut", at: (x, y) => (md(x + Math.floor(y / 5), 4) < 2 ? 2 : hsh(Math.floor(x / 2), y) > 0.96 ? 1 : 0) },
    wd_cherry: { label: "Cherry (yew-red)", at: (x, y) => (md(x + Math.floor(y / 8), 4) === 0 ? 2 : 0) },
    lth_wrap: { label: "Leather grip wrap", at: (x, y) => (md(x + y, 3) === 0 ? 2 : 0) },
  };
  const pat = (id, x, y) => { const t = id && TEX[id]; return t ? t.at(Math.floor(x), Math.floor(y)) : 0; };
  // tone(TX.main, x, y, "main") → "main" | "main_a" | "main_m" (the region's three materials); pc(rg.main, x, y, i) → a 2D
  // colour: tone i (0 light … 3 deep) of the ramp the pattern picks
  Object.assign(FN, { pat, tone: (id, x, y, r) => { const k = pat(id, x, y); return k === 1 ? r + "_a" : k === 2 ? r + "_m" : r; },
    pc: (e, x, y, i) => (!e ? null : (pat(e.tx, x, y) === 1 ? e.a : pat(e.tx, x, y) === 2 ? e.m : e.r)?.[i] ?? null), md });
  const CONST = { PI: Math.PI, I3: [1, 0, 0, 0, 1, 0, 0, 0, 1], STEP: K?.STEP ?? 0.34, true: true, false: false, null: null, undefined: undefined };

  function tokenize(src) {
    const out = []; let i = 0; const s = String(src);
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (/[0-9.]/.test(c) && (c !== "." || /[0-9]/.test(s[i + 1] ?? ""))) { const m = /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i)); out.push({ t: "num", v: m[0] }); i += m[0].length; continue; }
      if (/[A-Za-z_$]/.test(c)) { const m = /^[A-Za-z_$][\w$]*/.exec(s.slice(i)); out.push({ t: "id", v: m[0] }); i += m[0].length; continue; }
      if (c === "'" || c === '"') { let j = i + 1, v = ""; while (j < s.length && s[j] !== c) { if (s[j] === "\\") j++; v += s[j]; j++; } if (j >= s.length) throw new Error("an unclosed string in " + s); out.push({ t: "str", v }); i = j + 1; continue; }
      const three = s.slice(i, i + 3), two = s.slice(i, i + 2);
      if (["===", "!=="].includes(three)) { out.push({ t: "op", v: three }); i += 3; continue; }
      if (["==", "!=", "<=", ">=", "&&", "||", "??"].includes(two)) { out.push({ t: "op", v: two }); i += 2; continue; }
      if ("+-*/%<>!?:()[],.".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
      throw new Error(`"${c}" can't be used in a formula: ${s}`);
    }
    return out;
  }
  // a Pratt parser → an AST: { n: "num"|"str"|"var"|"un"|"bin"|"tern"|"arr"|"mem"|"idx"|"call", … }
  function parse(src) {
    const T = tokenize(src); let p = 0;
    const peek = () => T[p], eat = (v) => { const t = T[p]; if (!t || (v && t.v !== v)) throw new Error(`expected ${v ?? "more"} in: ${src}`); p++; return t; };
    const BIN = { "??": 1, "||": 2, "&&": 3, "==": 4, "!=": 4, "===": 4, "!==": 4, "<": 5, ">": 5, "<=": 5, ">=": 5, "+": 6, "-": 6, "*": 7, "/": 7, "%": 7 };
    function expr() { return tern(); }
    function tern() { const c = bin(0); if (peek()?.v === "?") { eat("?"); const a = tern(); eat(":"); const b = tern(); return { n: "tern", c, a, b }; } return c; }
    function bin(min) {
      let l = unary();
      for (;;) { const t = peek(); const pr = t?.t === "op" ? BIN[t.v] : undefined; if (pr == null || pr <= min) break; p++; const r = bin(pr); l = { n: "bin", op: t.v, l, r }; }
      return l;
    }
    function unary() { const t = peek(); if (t?.t === "op" && (t.v === "-" || t.v === "!" || t.v === "+")) { p++; return { n: "un", op: t.v, a: unary() }; } return post(); }
    function post() {
      let e = prim();
      for (;;) {
        const t = peek();
        if (t?.v === ".") { p++; const id = eat(); if (id.t !== "id" || BAD.has(id.v)) throw new Error("not allowed: ." + id.v); e = { n: "mem", o: e, k: id.v }; }
        else if (t?.v === "[") { p++; const i = expr(); eat("]"); e = { n: "idx", o: e, i }; }
        else if (t?.v === "(" && e.n === "var") { p++; const args = []; if (peek()?.v !== ")") { args.push(expr()); while (peek()?.v === ",") { p++; args.push(expr()); } } eat(")"); if (!(e.k in FN)) throw new Error(`"${e.k}" isn't a formula function`); e = { n: "call", f: e.k, args }; }
        else break;
      }
      return e;
    }
    function prim() {
      const t = eat();
      if (t.t === "num") return { n: "num", v: t.v };
      if (t.t === "str") return { n: "str", v: t.v };
      if (t.t === "id") { if (BAD.has(t.v)) throw new Error("not allowed: " + t.v); return t.v in CONST && !(t.v in FN) ? { n: "const", k: t.v } : { n: "var", k: t.v }; }
      if (t.v === "(") { const e = expr(); eat(")"); return e; }
      if (t.v === "[") { const items = []; if (peek()?.v !== "]") { items.push(expr()); while (peek()?.v === ",") { p++; items.push(expr()); } } eat("]"); return { n: "arr", items }; }
      throw new Error(`unexpected "${t.v}" in: ${src}`);
    }
    const e = expr(); if (p < T.length) throw new Error(`unexpected "${T[p].v}" in: ${src}`);
    return e;
  }
  const EQ = { "==": "===", "!=": "!==" };
  function gen(e) {
    switch (e.n) {
      case "num": return e.v;
      case "str": return JSON.stringify(e.v);
      case "const": return "C." + e.k;
      case "var": return "s." + e.k;
      case "un": return "(" + e.op + gen(e.a) + ")";
      case "bin": return "(" + gen(e.l) + " " + (EQ[e.op] ?? e.op) + " " + gen(e.r) + ")";
      case "tern": return "(" + gen(e.c) + " ? " + gen(e.a) + " : " + gen(e.b) + ")";
      case "arr": return "[" + e.items.map(gen).join(", ") + "]";
      case "mem": return gen(e.o) + "." + e.k;
      case "idx": return gen(e.o) + "[" + (e.i.n === "num" ? e.i.v : "F.ix(" + gen(e.i) + ")") + "]";
      case "call": return "F." + e.f + "(" + e.args.map(gen).join(", ") + ")";
    }
    throw new Error("bad formula node");
  }
  // (closures when the page forbids new Function: the same operations in the same order, so the same numbers)
  const OPS = { "+": (a, b) => a + b, "-": (a, b) => a - b, "*": (a, b) => a * b, "/": (a, b) => a / b, "%": (a, b) => a % b, "<": (a, b) => a < b, ">": (a, b) => a > b, "<=": (a, b) => a <= b, ">=": (a, b) => a >= b, "==": (a, b) => a === b, "===": (a, b) => a === b, "!=": (a, b) => a !== b, "!==": (a, b) => a !== b };
  function clo(e) {
    switch (e.n) {
      case "num": { const v = Number(e.v); return () => v; }
      case "str": { const v = e.v; return () => v; }
      case "const": { const v = CONST[e.k]; return () => v; }
      case "var": { const k = e.k; return (s) => s[k]; }
      case "un": { const a = clo(e.a); return e.op === "-" ? (s) => -a(s) : e.op === "+" ? (s) => +a(s) : (s) => !a(s); }
      case "bin": { const l = clo(e.l), r = clo(e.r);
        if (e.op === "&&") return (s) => l(s) && r(s); if (e.op === "||") return (s) => l(s) || r(s); if (e.op === "??") return (s) => l(s) ?? r(s);
        const f = OPS[e.op]; return (s) => f(l(s), r(s)); }
      case "tern": { const c = clo(e.c), a = clo(e.a), b = clo(e.b); return (s) => (c(s) ? a(s) : b(s)); }
      case "arr": { const it = e.items.map(clo); return (s) => it.map((f) => f(s)); }
      case "mem": { const o = clo(e.o), k = e.k; return (s) => o(s)[k]; }
      case "idx": { const o = clo(e.o), i = clo(e.i); return (s) => o(s)[FN.ix(i(s))]; }
      case "call": { const f = FN[e.f], a = e.args.map(clo); return (s) => f(...a.map((g) => g(s))); }
    }
    throw new Error("bad formula node");
  }
  FN.ix = (i) => (typeof i === "number" ? i : typeof i === "string" && !BAD.has(i) ? i : NaN);
  let canEval = null;
  const cache = new Map();
  // a formula → fn(scope). Plain numbers and arrays of numbers come back as constants.
  function compile(src) {
    if (typeof src === "number" || src == null || typeof src === "boolean") return () => src;
    if (Array.isArray(src)) { const parts = src.map(compile); if (src.every((x) => typeof x === "number")) { const v = src.slice(); return () => v; } return (s) => parts.map((f) => f(s)); }
    if (typeof src !== "string") throw new Error("a formula should be text or a number");
    const hit = cache.get(src); if (hit) return hit;
    const ast = parse(src.startsWith("=") ? src.slice(1) : src);
    let fn = null;
    if (canEval !== false) {
      try { const f = new Function("s", "F", "C", "return " + gen(ast) + ";"); fn = (s) => f(s, FN, CONST); canEval = true; } catch (e) { if (canEval == null) canEval = false; fn = null; }
    }
    if (!fn) fn = clo(ast);
    cache.set(src, fn); return fn;
  }
  // a name field (a material, a group): a plain name, or "=formula"
  const nameField = (v) => (typeof v === "string" && v.startsWith("=") ? compile(v.slice(1)) : () => v);
  // check a formula without running it (the editor's red underline)
  function check(src) { try { if (typeof src === "string") parse(src.startsWith("=") ? src.slice(1) : src); return null; } catch (e) { return e.message; } }

  // ============================================================================================== bodies: profiles and fit
  // The torso's rings ([height above the pelvis, half width, half depth]) of each body the rig knows, mirrored from
  // their code (engine/rig.js peasant, art3d/family-rig.js prairie and elder), and the limbs' radii: what fitted parts
  // (sweep, sleeve) hug. The humanoid's come from Village.Humanoid.rings (its own measures and build).
  const PROFILE = {
    peasant: [[-4.6, 6.0, 4.6], [-3.4, 5.4, 4.2], [-1.6, 4.85, 3.65], [0.2, 4.55, 3.4], [1.4, 4.6, 3.45], [3.6, 5.05, 3.65], [5.8, 5.3, 3.65], [7.6, 5.25, 3.5], [8.8, 4.7, 3.2], [9.7, 3.6, 2.7], [10.4, 2.4, 2.1], [10.9, 1.2, 1.3]],
    prairie: [[-11.6, 7.4, 6.4], [-10.6, 7.3, 6.3], [-7.5, 6.8, 5.8], [-4.2, 6.0, 5.0], [-1.6, 5.0, 4.0], [0.2, 4.1, 3.2], [1.4, 4.0, 3.1], [3.4, 4.4, 3.4], [5.4, 4.9, 3.8], [7.2, 4.9, 3.5], [8.6, 4.4, 3.2], [9.5, 3.4, 2.6], [10.3, 2.3, 2.0], [10.9, 1.3, 1.4]],
    elder: [[-2.3, 4.9, 3.7], [-1.0, 4.85, 3.7], [0.4, 4.75, 3.65], [1.8, 5.0, 3.95], [3.8, 5.35, 4.1], [5.8, 5.4, 3.9], [7.6, 5.3, 3.6], [8.8, 4.8, 3.3], [9.7, 3.7, 2.8], [10.4, 2.5, 2.1], [10.9, 1.3, 1.4]],
  };
  const LIMBS = {
    peasant: { upper: [1.75, 1.45], fore: [1.4, 1.15], thigh: [2.15, 1.85], shin: [1.85, 1.5] },
    prairie: { upper: [1.6, 1.35], fore: [1.15, 1.0], thigh: [1.6, 1.4], shin: [1.4, 1.15] },
    elder: { upper: [1.75, 1.5], fore: [1.5, 1.3], thigh: [2.2, 1.9], shin: [1.9, 1.65] },
  };
  // which profile a rig body uses (Pip's knitted and Moonsteel bodies are his own shape)
  const BODY_KIND = { peasant: "peasant", steelMail: "peasant", knitCardigan: "peasant", knitVest: "peasant", prairie: "prairie", elder: "elder", humanoid: "humanoid", mannequin: "peasant" };
  const bodyKind = (of) => BODY_KIND[of?.body] ?? (of?.human ? "humanoid" : "peasant");
  const ringAt = (tbl, h) => { const n = tbl.length; if (h <= tbl[0][0]) return [tbl[0][1], tbl[0][2]]; if (h >= tbl[n - 1][0]) return [tbl[n - 1][1], tbl[n - 1][2]]; const i = FN.seg(tbl, h), a = tbl[i], b = tbl[i + 1], k = (h - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
  // the fit of the body being drawn: its kind, its torso table, its limb radii, and the factors against Pip
  // (kx width, kz depth, ky torso height, kl limbs): exactly 1 on Pip, so ported pieces draw him unchanged
  function fitOf(ctx) {
    if (ctx._gkFit) return ctx._gkFit;
    const of = ctx.of, kind = bodyKind(of), B = R.BODY, B0 = R.BODY0;
    let tbl = PROFILE[kind], limbs = LIMBS[kind];
    if (kind === "humanoid" && of?.human && V.Humanoid?.rings) {
      tbl = V.Humanoid.rings(0, of);
      const H0 = of.human, L = H0.limb, r0 = H0.skirt ? 1.6 : 2.1;
      limbs = { upper: [1.7 * L, 1.45 * L], fore: [1.4 * L, 1.15 * L], thigh: [r0 * L, (r0 - 0.25) * L], shin: [(r0 - 0.25) * L, (r0 - 0.55) * L] };
    }
    tbl = tbl ?? PROFILE.peasant; limbs = limbs ?? LIMBS.peasant;
    const ky = B.neckY === B0.neckY ? 1 : B.neckY / B0.neckY;
    const chest = ringAt(tbl, 8.8 * ky), pc = ringAt(PROFILE.peasant, 8.8), waist = ringAt(tbl, 1.0 * ky), pw = ringAt(PROFILE.peasant, 1.0);
    const same = tbl === PROFILE.peasant;
    const f = { kind, tbl, limbs, ky, kx: same ? 1 : chest[0] / pc[0], kz: same ? 1 : chest[1] / pc[1], wx: same ? 1 : waist[0] / pw[0], wz: same ? 1 : waist[1] / pw[1],
      kl: same ? 1 : limbs.upper[0] / LIMBS.peasant.upper[0], skirt: kind === "prairie" || Boolean(of?.human?.skirt), hem: tbl[0][0] };
    ctx._gkFit = f; return f;
  }

  // ============================================================================================== 3D: running the ops
  const DOCS = new Map();      // id → doc (installed)
  const CODE = { gear: {}, weapons: {}, props: {}, wear2d: {}, wardrobe: {}, stats: {} };   // the code originals, by key
  const OWN = { gear: new Map(), weapons: new Map(), props: new Map(), wear2d: new Map() };      // data entries, by key
  let DATA_ON = true, GEN = 0;   // (GEN: bumps on every register / unregister, so 2D specs drawn before an edit are never reused)
  const warned = new Set(), FALLBACKS = [], warn = (k, e) => { FALLBACKS.push(k + ": " + (e?.message ?? e)); if (warned.has(k)) return; warned.add(k); try { console.warn("gear-kit: " + k + " fell back to code:", e?.message ?? e); } catch { /* */ } };
  const GRP = (g) => (typeof g === "number" ? g : K.G[g] ?? K.G.gear);
  // material: a region of the doc ("metal" → its material), a rig material name, or a material index
  function matOf(env, name) {
    if (name == null || name === false) return null;
    if (typeof name === "number") return name;
    const c = env.mc[name]; if (c !== undefined) return c;
    const reg = env.doc.regions?.[name], mat = env.over?.[name] ?? reg?.mat ?? (reg && K.MAT[reg.default] != null ? reg.default : null) ?? name;
    const m = K.MAT[mat] ?? null; env.mc[name] = m; return m;
  }
  // lets in order: a list of [name, formula] pairs (an object only when its names don't depend on each other: the
  // files' writer sorts keys)
  const pairs = (a) => (Array.isArray(a) ? a : Object.entries(a ?? {}));
  // a material field with optional per-sample lets ("pre": { A: "abs(atan2(u[0], u[2]))" }) worked out before the rule
  function matField(a) {
    const m = nameField(a.mat); if (!a.pre) return m;
    const pre = pairs(a.pre).map(([n, f]) => [n, compile(f)]);
    return (s) => { for (const [n, f] of pre) s[n] = f(s); return m(s); };
  }
  // a compiled op list (cached on the list itself)
  const opCache = new WeakMap();
  function prep(ops) { let c = opCache.get(ops); if (!c) { c = ops.map(prepOp); opCache.set(ops, c); } return c; }
  const optOf = (o) => { if (!o) return null; const ks = Object.keys(o), fs = ks.map((k) => compile(o[k])); const lit = ks.every((k) => typeof o[k] === "number"); if (lit) { const v = { ...o }; return () => v; } return (s) => { const out = {}; ks.forEach((k, i) => { out[k] = fs[i](s); }); return out; }; };
  function prepOp(op) {
    const k = Object.keys(op).find((q) => !OPMETA.has(q)), a = op[k];
    switch (k) {
      case "let": return { k, vars: pairs(a).map(([n, f]) => [n, compile(f)]) };
      case "blob": return { k, c: compile(a.c), r: compile(a.r), M: a.M == null ? null : compile(a.M), mat: matField(a), g: nameField(a.g ?? "gear"), o: optOf(a.o), shape: a.shape ? compile(a.shape) : null };
      case "capsule": return { k, a: compile(a.a), b: compile(a.b), ra: compile(a.ra), rb: compile(a.rb ?? a.ra), mat: matField(a), g: nameField(a.g ?? "gear"), front: a.front == null ? null : compile(a.front), o: optOf(a.o) };
      case "splat": return { k, p: compile(a.p), n: compile(a.n), mat: nameField(a.mat), g: nameField(a.g ?? "torso"), o: optOf(a.o), oIf: a.oIf ? compile(a.oIf) : null };
      case "sweep": return { k, from: compile(a.from), to: compile(a.to), pad: compile(a.pad ?? 0.3), padZ: a.padZ == null ? null : compile(a.padZ), mat: matField(a), g: nameField(a.g ?? "torso"), o: optOf(a.o), sway: a.sway !== false, flare: a.flare == null ? null : compile(a.flare) };
      case "sleeve": return { k, seg: a.seg ?? "upper", from: compile(a.from ?? 0), to: compile(a.to ?? 1), pad: compile(a.pad ?? 0.3), mat: matField(a), o: optOf(a.o), g: a.g ? nameField(a.g) : null };
      case "for": return { k, v: a.v, from: compile(a.from), to: compile(a.to), step: compile(a.step ?? 1), lt: Boolean(a.lt), body: a.do };
      case "each": return { k, v: a.v, list: compile(a.in), body: a.do };
      case "if": return { k, c: compile(a), then: op.then ?? [], else: op.else ?? [] };
      case "use": return { k, ref: String(a).split("/") };
      case "call": return { k, fn: a, args: Object.entries(op.args ?? {}).map(([n, f]) => [n, compile(f)]), as: op.as ?? null };
      case "return": return { k, vals: Object.entries(a).map(([n, f]) => [n, compile(f)]) };
      case "sides": return { k, body: a };
      case "wipe": return { k, mat: nameField(a) };
    }
    throw new Error("unknown op: " + k);
  }
  const RET = Symbol("ret");
  const OPMETA = new Set(["note", "then", "else", "args", "as"]), OPMETA2 = new Set(["note", "then", "else", "args", "as", "x", "y", "pal", "mirror", "c", "hand", "angle"]);
  function run(ops, s, env) {
    const P = prep(ops), { B, cam } = env;
    for (const o of P) {
      switch (o.k) {
        case "let": for (const [n, f] of o.vars) s[n] = f(s); break;
        case "blob": {
          const mf = o.mat, M = o.M ? o.M(s) : (s._M ?? CONST.I3);
          let opt = o.o ? o.o(s) : undefined;
          if (o.shape) { const sh = o.shape; opt = { ...(opt ?? {}), shape: (u) => { s.u = u; return sh(s); } }; }
          K.blob(B, cam, o.c(s), o.r(s), M, (u, lp) => { s.u = u; s.lp = lp; return matOf(env, mf(s)); }, GRP(o.g(s)), opt ?? undefined);
          break;
        }
        case "capsule": {
          const mf = o.mat;
          K.capsule(B, cam, o.a(s), o.b(s), o.ra(s), o.rb(s), (t, ang) => { s.t = t; s.ang = ang; return matOf(env, mf(s)); }, GRP(o.g(s)), o.front ? o.front(s) : undefined, o.o ? o.o(s) : undefined);
          break;
        }
        case "splat": { const m = matOf(env, o.mat(s)); s.m = o.mat(s); if (m == null) break; K.splat(B, cam, o.p(s), o.n(s), m, GRP(o.g(s)), o.oIf && !o.oIf(s) ? undefined : o.o ? o.o(s) : undefined); break; }
        case "sweep": sweep(o, s, env); break;
        case "sleeve": sleeve(o, s, env); break;
        case "for": { const to = o.to(s), st = o.step(s); for (let v = o.from(s); o.lt ? v < to : v <= to; v += st) { s[o.v] = v; if (run(o.body, s, env) === RET) return RET; } break; }
        case "each": { for (const v of o.list(s) ?? []) { s[o.v] = v; if (run(o.body, s, env) === RET) return RET; } break; }
        case "if": if ((o.c(s) ? run(o.then, s, env) : run(o.else, s, env)) === RET) return RET; break;
        case "use": { const [slot, id, fn] = o.ref, g = R.Gear.get(slot, id); const f = g?.[fn ?? "draw"]; if (f) f.apply(g, s._args); break; }
        case "call": {
          const def = env.doc.fns?.[o.fn]; if (!def) break;
          const c = Object.create(s); for (const [n, f] of o.args) c[n] = f(s);
          c._ret = null; run(def.do ?? [], c, env); if (o.as) s[o.as] = c._ret; break;
        }
        case "return": { const r = {}; for (const [n, f] of o.vals) r[n] = f(s); s._ret = r; return RET; }
        case "sides": {
          const sk = s.sk, nearR = s.nearR;
          for (const name of ["L", "R"]) { s.P = sk.sides[name]; s.side = { name, front: name === "R" ? nearR : !nearR }; s.front = s.side.front; s.sgn = s.P.sgn; run(o.body, s, env); }
          break;
        }
        case "wipe": { const m = matOf(env, o.mat(s)); if (m == null) break; for (let i = 0; i < B.m.length; i++) if (B.m[i] === m) { B.m[i] = -1; B.d[i] = -1e9; B.g[i] = -1; } break; }
      }
    }
    return null;
  }
  // a garment round the torso: the body's own rings plus a pad, from one height to another (fractions of the torso
  // when "from" / "to" are between −1.5 and 1.5? no: plain heights above the pelvis, times the fit's ky). mat sees
  // h, a, ca, sa and k (0 at the bottom … 1 at the top of the piece)
  function sweep(o, s, env) {
    const { B, cam } = env, f = s.fit, T = s.T, p = s.p, tbl = f.tbl;
    const h0 = o.from(s), h1 = o.to(s), pad = o.pad(s), padZ = o.padZ ? o.padZ(s) : pad, mf = o.mat, g = GRP(o.g(s)), opt = o.o ? o.o(s) : undefined;
    const n = Math.max(1, Math.ceil((h1 - h0) / K.STEP)), sway = p.hem ?? [0, 0], skirt = f.skirt, fl = o.flare ? o.flare(s) : 0;
    for (let ir = 0; ir <= n; ir++) {
      // (flare: a skirt or a coat's tails widen below the waist by that much per unit, past the body's own rings)
      const h = h0 + (h1 - h0) * ir / n, rr = ringAt(tbl, h), rr2 = ringAt(tbl, h + 0.3), fk = fl ? fl * Math.max(0, 0.6 - h) : 0, rx = rr[0] + pad + fk, rz = rr[1] + padZ + fk * 0.8, slope = (rr2[0] - rr[0]) / 0.3 - (fk ? fl : 0);
      const sk = skirt || fl > 0, below = o.sway ? Math.max(0, (0.6 - h) / (sk ? 12 : 5.2)) : 0, ox = sway[0] * below * below * (sk ? 2.2 : 1.4), oz = sway[1] * below * below * (sk ? 2.2 : 1.4);   // (a long flared piece swings like a skirt)
      const na = Math.max(10, Math.ceil(2 * Math.PI * Math.max(rx, rz) / K.STEP));
      s.h = h; s.k = (h - h0) / Math.max(1e-6, h1 - h0); s.rx = rx; s.rz = rz;
      for (let ia = 0; ia < na; ia++) {
        const a = 2 * Math.PI * ia / na, ca = Math.cos(a), sa = Math.sin(a);
        s.a = a; s.ca = ca; s.sa = sa; s.ar = (a < Math.PI ? a : a - 2 * Math.PI) * (rx + rz) * 0.5;   // (the arc from the front: a texture's x)
        const m = matOf(env, mf(s)); if (m == null) continue;
        K.splat(B, cam, vadd(T.o, FN.mv(T.M, [sa * rx + ox, h, ca * rz + oz])), FN.mv(T.M, FN.norm([sa / rx, slope * 0.45 + (h > 6 * f.ky ? 0.15 : 0), ca / rz])), m, g, opt);
      }
    }
  }
  // a garment along a limb: the body's own radius there plus a pad (sleeves, mail sleeves, greaves, gloves' cuffs)
  const SEG = { upper: ["sh", "el"], fore: ["el", "wr"], thigh: ["hip", "knee"], shin: ["knee", "ankle"] };
  function sleeve(o, s, env) {
    const { B, cam } = env, P = s.P, f = s.fit, [ka, kb] = SEG[o.seg] ?? SEG.upper, rad = f.limbs[o.seg] ?? f.limbs.upper;
    const t0 = o.from(s), t1 = o.to(s), pad = o.pad(s), a = FN.lerp3(P[ka], P[kb], t0), b = FN.lerp3(P[ka], P[kb], t1);
    const ra = rad[0] + (rad[1] - rad[0]) * t0 + pad, rb = rad[0] + (rad[1] - rad[0]) * t1 + pad, mf = o.mat;
    s.sl = FN.len2(P[ka], P[kb]); s.sr = ra;   // (the limb's length and girth: a texture's scale)
    const leg = o.seg === "thigh" || o.seg === "shin", g = o.g ? GRP(o.g(s)) : leg ? (s.front ? K.G.legF : K.G.legB) : (s.front ? K.G.armF : K.G.armB);
    K.capsule(B, cam, a, b, ra, rb, (t, ang) => { s.t = t0 + (t1 - t0) * t; s.ang = ang; return matOf(env, mf(s)); }, g, leg ? P.kneeFront : P.elbowFront, o.o ? o.o(s) : undefined);
  }
  // the scope every op list starts with
  function scope(ctx, extra) {
    const s = Object.assign(Object.create(null), { p: ctx.pose, BODY: R.BODY, r: R.BODY.head, skin: ctx.skin ?? K.MAT.skin, cfront: ctx.front, fit: fitOf(ctx), TX: {} }, extra);
    s.kx = s.fit.kx; s.kz = s.fit.kz; s.ky = s.fit.ky; s.kl = s.fit.kl; s.wx = s.fit.wx; s.wz = s.fit.wz;
    // (the body's own torso at a height: its half width and half depth, for parts that sit on its surface)
    const tbl = s.fit.tbl; FN.ringX = (h) => ringAt(tbl, h)[0]; FN.ringZ = (h) => ringAt(tbl, h)[1];
    return s;
  }
  // per-draw helpers that need the camera
  const envOf = (ctx, doc, over) => { FN.depth = (q) => ctx.cam.screen(ctx.cam.world(q))[2]; return { B: ctx.B, cam: ctx.cam, doc, mc: Object.create(null), over }; };

  // the entry a doc gives the rig for one slot/id: { draw } or { legs, torso, arm }; each falls back to the code
  // original if it throws (once warned)
  function gearEntry(doc, key, spec) {
    const orig = CODE.gear[key], out = {};
    const wrap = (fname, ops, argNames) => function (ctx, ...args) {
      try {
        const s = scope(ctx, {}); argNames.forEach((n, i) => { s[n] = args[i]; }); s._args = [ctx, ...args];
        if (s.side) s.front = s.side.front;
        run(ops, s, envOf(ctx, doc));
        return s._ret ?? undefined;
      } catch (e) { warn(key + "." + fname, e); return orig?.[fname]?.call(orig, ctx, ...args); }
    };
    if (spec.draw) out.draw = wrap("draw", spec.draw, [spec.arg ?? "X"]);
    if (spec.legs) out.legs = wrap("legs", spec.legs, ["side", "P"]);
    if (spec.torso) out.torso = wrap("torso", spec.torso, ["T"]);
    if (spec.arm) out.arm = wrap("arm", spec.arm, ["side", "P"]);
    // (an arg named after its slot: hat/hair/face get Hd, neck/back get T, hands get P)
    return out;
  }
  const ARG = { hat: "Hd", hair: "Hd", face: "Hd", neck: "T", back: "T", hands: "P", held: "P" };

  // ============================================================================================== primitives → ops
  // What the gear editor builds (the Workshop's way: a list of simple parts with numbers, no formulas needed):
  //   shell   { bone: "head", at, pad, cut, nape, bands, region }   a fitted cap over the head (hats, hoods, helms)
  //   blob    { bone, at, r, region }                              a rounded lump on a bone (pauldrons, buckles, pouches)
  //   capsule { bone, a, b, r: [ra, rb], region }                  a strap or a rod between two points on a bone
  //   sweep   { from, to, pad, region, bands, neck, hem }          a garment round the torso (its own rings + pad)
  //   sleeve  { seg, from, to, pad, region, cuff }                 a garment along a limb (both sides)
  //   held    { shape: rod | blade | ball | guard, along: [d0, d1], r, width, region }   a weapon's part along its axis
  // bones: head, torso, pelvis, handL, handR, footL, footR (torso positions scale with the body's fit). bands: [{ from,
  // to, region }] on the shell's height (−1 … 1) or the sweep's height above the pelvis. A region is a doc region name.
  const q = (v) => JSON.stringify(v);
  const vec = (a, d = [0, 0, 0]) => (Array.isArray(a) ? a : d).map((v) => (typeof v === "string" && !/^-?[\d.]+$/.test(v) ? "(" + v + ")" : Number(v)));
  const arr = (a) => "[" + a.join(", ") + "]";
  function bandRule(bands, axis, base) {
    let e = q(base);
    for (const b of [...(bands ?? [])].reverse()) e = `${axis} >= ${+b.from} && ${axis} < ${+b.to} ? ${q(b.region)} : ${e}`;
    return e;
  }
  function boneAt(p) {
    const at = vec(p.at);
    switch (p.bone ?? "torso") {
      case "head": return { c: `add(Hd.c, mv(Hd.M, ${arr(at)}))`, M: "Hd.M", k: "[1, 1, 1]" };
      case "handL": case "handR": { const S = p.bone === "handL" ? "sk.sides.L" : "sk.sides.R"; return { c: `add(add(${S}.wr, mulS(norm(sub(${S}.wr, ${S}.el)), ${at[1]})), mv(T.M, [${at[0]}, 0, ${at[2]}]))`, M: "T.M", k: "[1, 1, 1]" }; }
      case "footL": case "footR": { const S = p.bone === "footL" ? "sk.sides.L" : "sk.sides.R"; return { c: `add(${S}.ankle, mv(${S}.footM, ${arr(at)}))`, M: `${S}.footM`, k: "[1, 1, 1]" }; }
      default: return { c: `add(T.o, mv(T.M, [${at[0]} * kx, ${at[1]} * ky, ${at[2]} * kz]))`, M: "T.M", k: "[kx, ky, kz]" };
    }
  }
  // (wave G1's garment options: textured regions, "skin", and on a sweep: panel (an apron's front), open (a jacket's
  // front, [bottom, top] half widths), edge (the opening's trim), buttons, neck (a number: a deeper V), flare (skirts and
  // coat tails), back (a split at the back); on a shell: face (a hood's opening [half width, top]); on a sleeve: puff)
  function primsToOps(prims, doc) {
    const ops = [], texd = Boolean(doc && texturedDoc(doc));
    // a region's material at a surface point: plain, the wearer's skin, or (a textured doc) the pattern's tone of it
    const R0 = (reg, X, Y) => (reg === "skin" ? "skin" : reg == null || reg === false ? "null" : texd ? `tone(TX[${q(reg)}], ${X}, ${Y}, ${q(reg)})` : q(reg));
    for (const p of prims ?? []) {
      const reg = p.region ?? "main", hi = p.hi ?? 0.45, o = { hi, dbias: p.dbias ?? 0.4 };
      switch (p.kind) {
        case "shell": {
          const at = vec(p.at, [0, 0.6, -0.3]), pad = Array.isArray(p.pad) ? vec(p.pad) : [+(p.pad ?? 1.2), +(p.pad ?? 1.2) * 0.7, +(p.pad ?? 1.2)];
          const cut = +(p.cut ?? 0.12), nape = p.nape != null ? +p.nape : cut, low = nape === cut ? q(cut) : `abs(atan2(u[0], u[2])) < 1.3 ? ${cut} : lerp(${cut}, ${nape}, smooth(1.3, 2.4, abs(atan2(u[0], u[2]))))`;
          const X = "atan2(u[0], u[2]) * 9", Y = "u[1] * 9", face = Array.isArray(p.face) ? `u[2] > 0.25 && abs(u[0]) < ${+p.face[0]} && u[1] < ${+p.face[1]} ? null : ` : "";
          const rule = !texd && !face ? bandRule(p.bands, "u[1]", reg) : face + [...(p.bands ?? [])].reverse().reduce((e, b) => `u[1] >= ${+b.from} && u[1] < ${+b.to} ? ${R0(b.region, X, Y)} : ${e}`, R0(reg, X, Y));
          ops.push({ blob: { c: `add(Hd.c, mv(Hd.M, ${arr(at)}))`, r: `[r[0] + ${pad[0]}, r[1] + ${pad[1]}, r[2] + ${pad[2]}]`, M: "Hd.M", pre: [["low", low]], mat: `=u[1] < low ? null : ${rule}`, g: "gear", o: { hi, dbias: p.dbias ?? 0.2 } } });
          break;
        }
        case "blob": { const b = boneAt(p), r = vec(p.r, [1, 1, 1]); ops.push({ blob: { c: b.c, r: p.bone === "head" || /hand|foot/.test(p.bone ?? "") ? arr(r) : `[${r[0]} * kx, ${r[1]} * ky, ${r[2]} * kz]`, M: b.M, mat: texd || reg === "skin" ? "=" + R0(reg, "atan2(u[0], u[2]) * 3", "u[1] * 3") : reg, g: p.g ?? "gear", o } }); break; }
        case "capsule": {
          const A = boneAt({ ...p, at: p.a }), Bp = boneAt({ ...p, at: p.b }), r = Array.isArray(p.r) ? vec(p.r) : [+(p.r ?? 0.6), +(p.r ?? 0.6)];
          ops.push({ capsule: { a: A.c, b: Bp.c, ra: r[0], rb: r[1], mat: texd || reg === "skin" ? "=" + R0(reg, "ang * 1.2", "t * 4") : reg, g: p.g ?? "gear", front: [0, 0, 1], o } });
          break;
        }
        case "sweep": {
          const from = +(p.from ?? -2), to = +(p.to ?? 9.5), nd = typeof p.neck === "number" ? p.neck : 0.9;
          const neck = p.neck !== false ? `h >= ${to - nd} * ky && ca > 0.45 && abs(sa) < (h - ${to - nd - 0.3} * ky) * ${typeof p.neck === "number" ? 0.32 : 0.55} ? null : ` : "";
          const hem = p.hem === "scallop" ? `h < ${from} * ky + 0.4 * abs(sin(a * 9)) ? null : ` : "";
          const bands = (p.bands ?? []).map((b) => ({ ...b, from: `${b.from} * ky`, to: `${b.to} * ky` }));
          // (a front panel only: an apron; the back too with panel: [w, "both"]; a jacket's open front, its edge and buttons)
          const pw = Array.isArray(p.panel) ? p.panel[0] : p.panel, both = Array.isArray(p.panel) && p.panel[1] === "both";
          const panel = pw != null ? `!(${both ? "" : Array.isArray(p.panel) && p.panel[1] === "back" ? "ca < 0 && " : "ca > 0 && "}abs(sa) < ${+pw}) ? null : ` : "";
          const ow = Array.isArray(p.open) ? `lerp(${+p.open[0]}, ${+p.open[1]}, k)` : null;
          const open = ow ? `ca > 0 && abs(sa) < ${ow} ? null : ` : "";
          const edge = ow && p.edge ? `ca > 0 && abs(sa) < ${ow} + 0.12 ? ${R0(p.edge, "ar", "h")} : ` : "";
          const split = p.back ? `ca < -0.5 && abs(sa) < 0.07 && h < ${+p.back} * ky ? null : ` : "";
          const bx = ow ? `${ow} + 0.2` : "0", btn = p.buttons ? `ca > 0.3 && abs(sa - ${bx}) < 0.055 && md(round(h * 0.75), 2) === 0 && h > ${from + 0.6} * ky && h < ${to - 1.3} * ky ? ${R0(p.buttons, "ar", "h")} : ` : "";
          let e = R0(reg, "ar", "h"); for (const b of [...bands].reverse()) e = `h >= ${b.from} && h < ${b.to} ? ${R0(b.region, "ar", "h")} : ${e}`;
          if (!texd && !panel && !open && !split && !btn && typeof p.neck !== "number") { e = q(reg); for (const b of [...bands].reverse()) e = `h >= ${b.from} && h < ${b.to} ? ${q(b.region)} : ${e}`; }
          // (fromSkirt: where it starts on a skirt body, Mom's dress or a shift: a shirt stops at the waist there)
          const fromE = p.fromSkirt != null ? `(fit.skirt ? ${+p.fromSkirt} : ${from})` : from;
          ops.push({ sweep: { from: `${fromE} * ky`, to: `${to} * ky`, pad: +(p.pad ?? 0.32), ...(p.flare ? { flare: typeof p.flare === "string" ? p.flare : +p.flare } : {}), mat: "=" + hem + panel + split + neck + open + edge + btn + e, g: "torso", o: { hi } } });
          break;
        }
        case "sleeve": {
          const cuff = p.cuff ? `t > ${(+(p.to ?? 1)) - (p.cuffW ?? 0.12)} ? ${R0(p.cuff, "ang * sr", "t * sl")} : ` : "";
          const one = { sleeve: { seg: p.seg ?? "upper", from: +(p.from ?? 0), to: +(p.to ?? 1), pad: +(p.pad ?? 0.28), mat: "=" + cuff + (texd || reg === "skin" ? R0(reg, "ang * sr", "t * sl") : q(reg)), o: { hi } } };
          const puff = p.puff ? [{ blob: { c: `lerp3(P.${(SEG[p.seg ?? "upper"] ?? SEG.upper)[0]}, P.${(SEG[p.seg ?? "upper"] ?? SEG.upper)[1]}, 0.3)`, r: `[${+p.puff} * kl, ${+p.puff * 1.05} * kl, ${+p.puff} * kl]`, M: "I3", mat: "=" + R0(reg, "atan2(u[0], u[2]) * 2", "u[1] * 2"), g: "=front ? 'armF' : 'armB'", o: { hi } } }] : [];
          ops.push({ sides: [...puff, one] });
          break;
        }
        case "cape": {
          // a cloth panel from the shoulders down the back (the basket capes' way), swinging behind the motion; its edges
          // in the trim region
          const top = +(p.top ?? 9.6), bot = +(p.bottom ?? -3.4), rows = 10, cols = 7, trim = p.trim ?? reg, wk = +(p.width ?? 1);
          ops.push({ for: { v: "i", from: 0, to: rows, do: [
            { let: [["tc", `i / ${rows}`], ["yc", `(${top} + (${bot - top}) * tc) * ky`], ["hw", wk === 1 ? "(4.2 + 2.2 * tc) * kx" : `(4.2 + 2.2 * tc) * kx * ${wk}`], ["zc", "-(ringZ(yc) + 0.7 + 0.5 * tc)"], ["sw", "mulS(p.tail ?? [0, 0, 0], 1.6 * tc)"]] },
            { for: { v: "j", from: 0, to: cols, do: [
              { let: [["uc", `j / ${cols} * 2 - 1`]] },
              { blob: { c: "add(add(T.o, mv(T.M, [uc * hw, yc, zc + abs(uc) * 1.2])), sw)", r: `[hw / ${cols} + 0.55, ${(top - bot) / rows * 0.8} * ky, 0.6]`, M: "T.M", mat: texd ? `=j === 0 || j === ${cols} || i === ${rows} ? ${R0(trim, "uc * hw", "yc")} : ${R0(reg, "uc * hw", "yc")}` : `=j === 0 || j === ${cols} || i === ${rows} ? ${q(trim)} : ${q(reg)}`, g: "gear", o: { hi: 0.35 } } }] } }] } });
          ops.push({ for: { v: "k", from: 0, to: 6, do: [{ let: [["ac", "PI * (0.5 + k / 6)"]] }, { blob: { c: `add(T.o, mv(T.M, [sin(ac) * -3.4 * kx, ${top + 0.2} * ky, cos(ac) * -2.9 * kz]))`, r: [1.0, 0.75, 0.9], M: "T.M", mat: texd ? "=" + R0(trim, "k * 2", "0") : trim, g: "neck", o: { hi: 0.4 } } }] } });
          break;
        }
        // (wave G2: an op of the kit's own among the parts, for a shape no part makes: a visor's eye slit, a kite shield)
        case "op": if (p.op) ops.push(p.op); break;
      }
    }
    return ops;
  }
  // a doc whose regions (or presets, or materials) have textures: its parts' materials are pattern rules
  const texturedDoc = (d) => Boolean(d.presets && Object.keys(d.presets).length) || Object.values(d.regions ?? {}).some((r) => r?.tex || Object.values(r?.materials ?? {}).some((m) => m && typeof m === "object"));
  // a weapon from held parts: the standard grip frame (in the right hand, or across the back), then each part along
  // the axis; returns { tip, grip } like the code's weapons
  function heldToOps(h) {
    const pre = [
      { let: [["T", "sk.T"], ["back", "w.at === 'back'"]] },
      { if: "back", then: [{ let: [["grip", "add(T.o, mv(T.M, [-2.6 * kx, 3.6 * ky, -3.9 * kz]))"], ["axis", "norm(mv(T.M, [0.55, 1, -0.12]))"]] }],
        else: [{ let: [["sR", "sk.sides.R"], ["fwd", "norm(sub(sR.wr, sR.el))"], ["grip", `add(sR.wr, mulS(fwd, ${+(h.gripAt ?? 1.2)}))`], ["d", `w.dir ?? ${q(vec(h.dir, [0.25, -0.75, 0.6]))}`], ["axis", "norm(mv(T.M, [d[0], d[1], d[2]]))"]] }] },
      { let: [["side0", "cross(axis, [0, 1, 0])"], ["side", "norm(len(side0) < 0.25 ? cross(axis, [0, 0, -1]) : side0)"], ["nrm", "norm(cross(side, axis))"], ["M", "frame3(side, axis, nrm)"], ["g", "back ? 'torso' : 'gear'"], ["held", "back ? 0 : -1.2"]] }];
    const ops = [...pre]; let tip = 0;
    for (const p of h.prims ?? []) {
      const [d0, d1] = vec(p.along, [0, 4]), r = Array.isArray(p.r) ? vec(p.r) : [+(p.r ?? 0.6), +(p.r ?? 0.6)], reg = p.region ?? "main"; tip = Math.max(tip, d1);
      const at = (d) => `add(grip, mulS(axis, ${d}))`;
      if (p.shape === "ball") ops.push({ blob: { c: at(d0), r: q([r[0], r[0], r[0]]), M: "I3", mat: reg, g: "=g", o: { hi: 0.55, dbias: "held" } } });
      else if (p.shape === "guard") ops.push({ capsule: { a: `add(${at(d0)}, mulS(side, ${-(+(p.width ?? 2.5))}))`, b: `add(${at(d0)}, mulS(side, ${+(p.width ?? 2.5)}))`, ra: r[0], rb: r[0], mat: reg, g: "=g", front: "nrm", o: { hi: 0.5 } } });
      else if (p.shape === "blade") {
        const n = Math.max(3, Math.round((d1 - d0) / 1.2)), w = +(p.width ?? 1.0);
        ops.push({ for: { v: "i", from: 0, to: n, do: [{ let: [["kb", `i / ${n}`], ["dd", `${d0} + (${d1 - d0}) * kb`], ["wdt", `${w} * (kb < 0.8 ? 1 - 0.12 * kb : (1 - kb) * 4.4) + 0.12`]] },
          { blob: { c: "add(grip, mulS(axis, dd))", r: "[wdt, 0.8, 0.3]", M: "M", mat: p.edge ? `=abs(u[0]) > 0.75 ? ${q(p.edge)} : ${q(reg)}` : reg, g: "=g", o: { hi: 0.55 } } }] } });
      } else ops.push({ capsule: { a: at(d0), b: at(d1), ra: r[0], rb: r[1], mat: reg, g: "=g", front: [0, 0, 1], o: { hi: 0.45, dbias: "held" } } });
    }
    ops.push({ return: { tip: `add(grip, mulS(axis, ${tip + 0.4}))`, grip: "grip" } });
    return ops;
  }
  // the C0 overlay format → 2D ops: rows per view at an anchor (head: the skull's top-left; torso / neck: the torso's
  // top-left; hand / handL: a hand; feet: both feet), letters → "#hex" or "<region>.<0-3>" (its ramp), stretch markers
  // ({ x: [c0, c1] }: those columns repeat or drop to fit the torso's width; baseW the width it was drawn for)
  function overlayToOps(ov, doc) {
    const pal = {}; for (const [k, v] of Object.entries(ov.letters ?? {})) { const m = /^([A-Za-z]\w*)\.(\d)$/.exec(String(v)); pal[k] = m ? doc.regions?.[m[1]]?.ramp?.[+m[2]] ?? "#ff00ff" : v === "outline" ? "#1d1630" : v; }
    const AN = { head: ["hx", "hy"], torso: ["tx0 + lean", "top"], neck: ["tx0 + lean", "top"], hand: ["round(hR[0])", "round(hR[1])"], handL: ["round(hL[0])", "round(hL[1])"], hip: ["tx0 + lean", "hipY"] };
    const parts = [];
    // (more: further overlays sharing the letters, each with its own anchor, layer and stretch: a coat's body and its tails)
    for (const ov1 of [ov, ...(ov.more ?? [])]) {
      const [ax, ay] = AN[ov1.anchor ?? "head"] ?? AN.head;
      for (const [view, o] of Object.entries(ov1.views ?? {})) {
        if (!o?.rows?.length) continue;
        parts.push({ layer: ov1.layer ?? ov.layer ?? SLOT_LAYER[doc.slot] ?? "body", views: view === "front" && !ov1.views.back ? ["front", "back"] : [view], ...(ov1.under ? { under: true } : {}), do: [{ rows: o.rows, x: `${ax} + ${+(o.x ?? 0)}`, y: `${ay} + ${+(o.y ?? 0)}`, pal: "pal", ...(ov1.stretch?.x ? { stretch: ov1.stretch.x, baseW: ov1.baseW ?? 8 } : {}), ...(ov1.stretch?.y ? { stretchY: ov1.stretch.y, baseH: ov1.baseH ?? 8 } : {}) }] });
      }
    }
    return { pal, parts };
  }
  // a held thing's 2D from its held parts: each part a span along the axis (t) with a half width (ak), its region's
  // light and shade either side of the middle (kk)
  function held2dOf(d) {
    const col = (reg, i) => q(d.regions?.[reg]?.ramp?.[i] ?? "#888888");
    let e = "null", len = 0;
    for (const p of [...(d.held3d.prims ?? [])].reverse()) {
      const [d0, d1] = vec(p.along, [0, 4]).map((v) => +v * 0.8), r = Array.isArray(p.r) ? +p.r[0] : +(p.r ?? 0.6), reg = p.region ?? "main"; len = Math.max(len, d1);
      const shade = `kk < 0 ? ${col(reg, 1)} : ${col(reg, 2)}`;
      if (p.shape === "ball") e = `abs(t - ${d0}) <= ${Math.max(0.6, r)} && ak <= ${Math.max(0.6, r)} ? ${col(reg, 1)} : ${e}`;
      else if (p.shape === "guard") e = `abs(t - ${d0}) < 0.6 && ak <= ${+(p.width ?? 2.4) * 0.8} ? ${col(reg, 1)} : ${e}`;
      else if (p.shape === "blade") e = `t >= ${d0} && t <= ${d1} && ak <= (t < ${d1 - 1.8} ? ${+(p.width ?? 1) * 0.9} : max(0, (${d1} - t) / 2)) + 0.05 ? (${shade}) : ${e}`;
      else e = `t >= ${d0} && t <= ${d1} && ak <= ${Math.max(0.5, r * 0.8)} ? (${shade}) : ${e}`;
    }
    return { len: Math.round(len + 1), at: e };
  }
  // a doc with prims / held prims / an overlay gets its ops (and its regions' ramps as materials) before it's registered
  function expand(doc) {
    const d = { ...doc };
    if (d.regions && (texturedDoc(d) || d.auto2d)) variantsInto(d);
    else if (d.regions) { d.regions = { ...d.regions }; for (const [r, reg] of Object.entries(d.regions)) if (Array.isArray(reg?.ramp) && reg.ramp.length === 4 && !reg.mat) { const name = "gk_" + d.id + "_" + r; if (K && K.MAT[name] == null) R.addMat(name, reg.ramp); d.regions[r] = { ...reg, mat: name }; } }
    if (d.prims?.length && !d.parts3d?.length) d.parts3d = primsToOps(d.prims, d);
    if (d.held3d?.prims?.length && !d.weapon3d) d.weapon3d = { kind: d.id, draw: heldToOps(d.held3d) };
    if (d.held3d?.prims?.length && !d.held2d) d.held2d = held2dOf(d);
    if (d.held2d && !d.human2d) d.human2d = { parts: [{ layer: "held", do: [{ held2d: d.id }] }] };
    if (d.overlay2d?.views && !d.human2d) { const h = overlayToOps(d.overlay2d, d); d.human2d = { parts: [...h.parts, ...(d.parts2d ?? [])] }; d.pal2d = { ...h.pal, ...(d.pal2d ?? {}) }; }
    else if (d.parts2d?.length && !d.human2d) d.human2d = { parts: d.parts2d };
    // (the 2D letters a G1 piece's overlays and formula parts use: the overlay's and letters2d, by region)
    if (d._vr && (d.overlay2d?.letters || d.letters2d)) d._letters = { ...(d.letters2d ?? {}), ...(d.overlay2d?.letters ?? {}) };
    return d;
  }
  // ---- wave G1: a piece's colour variants. Every region (a 4-tone ramp, a texture tex and the pattern's second colour
  // alt) becomes three materials (the colour, the alt, the mid between them), for the piece as drawn, for each colour
  // preset ("shirt~blue": presets.blue.regions) and each material that's a look of its own ("apron@leather":
  // regions.main.materials.leather = { ramp, tex, alt }), and every mix of the two ("apron@leather~soot"). Names carry a
  // hash of the colours, so an edit in the editor gets fresh materials.
  const ALT0 = ["#fbf3dc", "#e9dcb8", "#bfae88", "#7d6e58"];
  const hexMix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const HEX6 = /^#[0-9a-f]{6}$/i, isRamp = (r) => Array.isArray(r) && r.length === 4 && r.every((c) => HEX6.test(c));
  function variantsInto(d) {
    const regs = d.regions = { ...d.regions }, VR = {}, mk = (r, e) => {
      const ramp = isRamp(e.ramp) ? e.ramp : ALT0, alt = isRamp(e.alt) ? e.alt : ALT0, mid = ramp.map((c, i) => hexMix(c, alt[i], 0.5)), base = "gk_" + d.id + "_" + r + "_" + hashStr(ramp.join() + alt.join());
      if (K) { if (K.MAT[base] == null) R.addMat(base, ramp); if (K.MAT[base + "a"] == null) R.addMat(base + "a", alt); if (K.MAT[base + "m"] == null) R.addMat(base + "m", mid); }
      return { mat: base, a: base + "a", m: base + "m", tx: e.tex ?? null, ramp, alt, mid };
    };
    const mats = new Set(); for (const reg of Object.values(regs)) for (const [m, v] of Object.entries(reg?.materials ?? {})) if (v && typeof v === "object") mats.add(m);
    for (const p of ["", ...Object.keys(d.presets ?? {})]) for (const m of ["", ...mats]) {
      const v = {};
      for (const [r, reg] of Object.entries(regs)) { if (!reg) continue; const mm = m ? reg.materials?.[m] : null, pp = p ? d.presets[p]?.regions?.[r] : null; v[r] = mk(r, { ...reg, ...(mm && typeof mm === "object" ? mm : {}), ...(pp ?? {}) }); }
      VR[(p ? "~" + p : "") + (m ? "@" + m : "")] = v;
    }
    for (const [r, e] of Object.entries(VR[""])) regs[r] = { ...regs[r], mat: e.mat };
    Object.defineProperty(d, "_vr", { value: VR, enumerable: false });
  }
  // "shirt~blue", "apron@leather~soot" → the preset's name (or null)
  const presetOf = (key) => { const t = String(key).split("~").slice(1).join("~"); return t ? t.split("@")[0] : null; };
  // a key's region colours: { region: { mat, a, m, tx, ramp, alt, mid } } (null: the piece has no variants)
  function variantOf(key, d) {
    if (!d?._vr) return null;
    const p = presetOf(key), m = String(key).includes("@") ? String(key).split("@")[1].split("~")[0] : null;
    return d._vr[(p && d.presets?.[p] ? "~" + p : "") + (m && d._vr["@" + m] ? "@" + m : "")] ?? d._vr[(p && d.presets?.[p] ? "~" + p : "")] ?? d._vr[""];
  }

  // ============================================================================================== installing
  function register(doc0, o = {}) {
    if (!doc0?.id) return null;
    const doc = (doc0.prims || doc0.held3d || doc0.overlay2d?.views || doc0.presets || doc0.auto2d || doc0.parts2d || (doc0.slot === "weapon" && doc0.regions && texturedDoc(doc0))) ? expand(doc0) : doc0;   // (wave G3: a weapon with textured regions and tiers)
    if (DOCS.has(doc.id) && !o.replace) unregister(doc.id);
    DOCS.set(doc.id, doc); held2dCache.clear(); GEN++;
    if (!R?.Gear) return doc;
    // ---- the doc's own materials (4-tone ramps: light, base, shadow, deep)
    for (const [k, v] of Object.entries(doc.ramps ?? {})) if (K.MAT[k] == null) R.addMat(k, v);
    // ---- rig gear entries this doc provides (G0: the ported knits, Moonsteel, the satchel)
    for (const [key, spec] of Object.entries(doc.code3d ?? {})) {
      const [slot, id] = key.split("/");
      if (!(key in CODE.gear)) CODE.gear[key] = R.Gear.get(slot, id);
      const e = gearEntry(doc, key, { ...spec, arg: spec.arg ?? ARG[slot] ?? "X" });
      OWN.gear.set(key, e); if (DATA_ON || !CODE.gear[key]) R.Gear.register(slot, id, e);
    }
    // ---- weapons (Weapons.shapes[kind]: the club, Dawnbringer, the keepsakes)
    if (doc.weapon3d) {
      const kind = doc.weapon3d.kind ?? doc.id, sh = R.Weapons.shapes, ops = doc.weapon3d.draw;
      // (wave G3: a weapon with material tiers draws each one as a kind of its own, "spear@steel": the tier's region
      // colours and textures, as a worn piece's key does; a piece without regions draws exactly as before)
      const tiers = doc._vr ? Object.keys(doc.tiers ?? {}).filter((m) => m !== doc.material && doc._vr["@" + m]) : [];
      for (const k of [kind, ...tiers.map((m) => kind + "@" + m)]) {
        if (!(k in CODE.weapons)) CODE.weapons[k] = sh[k] ?? null;
        const orig = CODE.weapons[k], key = doc.id + k.slice(kind.length), vr = doc._vr ? variantOf(key, doc) : null, TX = {}; if (vr) for (const [r, e2] of Object.entries(vr)) TX[r] = e2.tx;
        const over = doc._vr ? overOf(key, doc) : undefined;
        const e = { draw(ctx, w, sk) {
          try { const s = scope(ctx, { w, sk, T: sk.T, Hd: sk.head, TX, key }); run(ops, s, envOf(ctx, doc, over)); return s._ret ?? undefined; }
          catch (err) { warn("weapon " + k, err); if (!orig) return undefined; const cur = sh[k]; sh[k] = orig; try { return R.Weapons.draw(ctx, w, sk); } finally { sh[k] = cur; } }
        }, gk: doc.id };
        if (orig && !orig.draw) e.data = orig;   // (the club's numbers stay readable)
        OWN.weapons.set(k, e); if (DATA_ON || !orig) sh[k] = e;
      }
    }
    // ---- prop shapes (the bow's four: aim, low, carry, back; the shovel in his hand)
    for (const [name, ops] of Object.entries(doc.props3d ?? {})) {
      if (!(name in CODE.props)) CODE.props[name] = R.PropShapes[name] ?? null;
      const orig = CODE.props[name];
      const e = (ctx, pr, sk) => { try { const s = scope(ctx, { pr, sk, T: sk.T, Hd: sk.head }); run(ops, s, envOf(ctx, doc)); } catch (err) { warn("prop " + name, err); orig?.(ctx, pr, sk); } };
      OWN.props.set(name, e); if (DATA_ON || !orig) R.PropShapes[name] = e;
    }
    if (CREATOR) creatorEntries(doc);
    install2d(doc);
    return doc;
  }
  // the wardrobe and stats entries of a NEW piece (the creator's dress-up and dummy only: in the game the wardrobe stays
  // as the code makes it until C12, so nothing about the satchel, the mannequin or saves changes)
  let CREATOR = false;
  function creatorEntries(doc) {
    // ---- the wardrobe (a new piece only: the existing ones stay as they are, and the test checks they match)
    const W = V.Wardrobe;
    if (W && doc.wardrobe && !W.BASE_ITEMS[doc.wardrobe.key ?? doc.id]) { const k = doc.wardrobe.key ?? doc.id; W.BASE_ITEMS[k] = { ...doc.wardrobe, slot: doc.wardrobe.slot ?? doc.slot, gear: doc.id }; delete W.BASE_ITEMS[k].key; CODE.wardrobe[k] = null; }
    // ---- the stats standard (only where the game has none)
    const IS = V.ItemStats;
    if (IS?.STATS && doc.stats && !IS.STATS[doc.id]) { IS.STATS[doc.id] = { rarity: doc.rarity, value: doc.value, slot: doc.slot, stats: doc.stats, classAffinity: doc.classAffinity ?? [], abilities: doc.abilities ?? [] }; CODE.stats[doc.id] = null; }
  }
  function creator(on = true) { CREATOR = Boolean(on); if (CREATOR) for (const d of DOCS.values()) creatorEntries(d); return CREATOR; }
  function unregister(id) {
    const doc = DOCS.get(id); if (!doc) return;
    DOCS.delete(id); GEN++;
    for (const key of Object.keys(doc.code3d ?? {})) { const [slot, gid] = key.split("/"); const orig = CODE.gear[key]; if (orig) R.Gear.register(slot, gid, orig); else delete R.Gear.items[slot]?.[gid]; OWN.gear.delete(key); }
    if (doc.weapon3d) { const kind = doc.weapon3d.kind ?? doc.id; for (const k of [...OWN.weapons.keys()].filter((x) => x === kind || x.startsWith(kind + "@"))) { const orig = CODE.weapons[k]; if (orig) R.Weapons.shapes[k] = orig; else delete R.Weapons.shapes[k]; OWN.weapons.delete(k); } }
    for (const name of Object.keys(doc.props3d ?? {})) { const orig = CODE.props[name]; if (orig) R.PropShapes[name] = orig; else delete R.PropShapes[name]; OWN.props.delete(name); }
    const A2 = root.Art2D; if (A2?.WEAR2D) for (const wid of Object.keys(doc.pip2d ?? {})) { const orig = CODE.wear2d[wid]; if (orig) A2.WEAR2D[wid] = orig; OWN.wear2d.delete(wid); }
  }
  // the data path on or off: every entry swaps between the data and the code original (the fallback)
  function useData(on) {
    DATA_ON = Boolean(on);
    for (const [key, e] of OWN.gear) { const [slot, id] = key.split("/"), orig = CODE.gear[key]; if (orig) R.Gear.register(slot, id, DATA_ON ? e : orig); }
    for (const [kind, e] of OWN.weapons) { const orig = CODE.weapons[kind]; if (orig) R.Weapons.shapes[kind] = DATA_ON ? e : orig; }
    for (const [name, e] of OWN.props) { const orig = CODE.props[name]; if (orig) R.PropShapes[name] = DATA_ON ? e : orig; }
    const A2 = root.Art2D; if (A2?.WEAR2D) for (const [wid, e] of OWN.wear2d) { const orig = CODE.wear2d[wid]; if (orig) A2.WEAR2D[wid] = DATA_ON ? e : orig; }
    R?.clearCache?.();
    return DATA_ON;
  }
  function install(extra) {
    const report = { installed: [], errors: [] };
    const all = { ...(V.GearData ?? {}) }; for (const d of extra ?? []) all[d.id] = d;
    for (const doc of Object.values(all)) { try { register(doc); report.installed.push(doc.id); } catch (e) { report.errors.push(doc.id + ": " + e.message); } }
    if (!root.Art2D && root.document && root.setInterval && !install.waiting) { install.waiting = true; let n = 0; const iv = setInterval(() => { if (root.Art2D?.WEAR2D || ++n > 300) { clearInterval(iv); install.waiting = false; for (const d of DOCS.values()) install2d(d); } }, 100); }
    return report;
  }

  // ============================================================================================== 2D
  // The 2D ops draw on a pip-art Grid layer (l.set / l.get) with the same op shapes: let, for, each, if, plus
  // rows (a letter picture: { rows | rows per view, x, y, pal }), set [x, y, colour], line [x0, y0, x1, y1] + c,
  // rect [x, y, w, h] + c, pixels (every set pixel: x, y, c) and call. Colours: "#hex", a palette letter via pal.x.
  const prep2Cache = new WeakMap();
  function prep2(ops) { let c = prep2Cache.get(ops); if (!c) { c = ops.map(prep2Op); prep2Cache.set(ops, c); } return c; }
  function prep2Op(op) {
    const k = Object.keys(op).find((q) => !OPMETA2.has(q)), a = op[k];
    switch (k) {
      case "let": return { k, vars: pairs(a).map(([n, f]) => [n, compile(f)]) };
      case "rows": return { k, rows: typeof a === "string" ? compile(a) : Array.isArray(a) ? () => a : (s) => a[s.view] ?? a.front ?? a[Object.keys(a)[0]], x: compile(op.x ?? 0), y: compile(op.y ?? 0), pal: op.pal == null ? null : compile(op.pal), mirror: op.mirror ? compile(op.mirror) : null, stretch: op.stretch ?? null, baseW: op.baseW ?? 8, stretchY: op.stretchY ?? null, baseH: op.baseH ?? 8 };
      case "set": return { k, x: compile(a[0]), y: compile(a[1]), c: compile(a[2]) };
      case "line": return { k, p: a.map(compile), c: compile(op.c) };
      case "rect": return { k, p: a.map(compile), c: compile(op.c) };
      case "pixels": return { k, body: a };
      case "for": return { k, v: a.v, from: compile(a.from), to: compile(a.to), step: compile(a.step ?? 1), lt: Boolean(a.lt), body: a.do };
      case "each": return { k, v: a.v, list: compile(a.in), body: a.do };
      case "if": return { k, c: compile(a), then: op.then ?? [], else: op.else ?? [] };
      case "call": return { k, fn: a, args: Object.entries(op.args ?? {}).map(([n, f]) => [n, compile(f)]) };
      case "return": return { k };
      case "held2d": return { k, kind: a, hand: op.hand ? compile(op.hand) : null, angle: op.angle != null ? compile(op.angle) : null };
    }
    throw new Error("unknown 2D op: " + k);
  }
  const tcol = (v, x, y) => (v && typeof v === "object" && Array.isArray(v.c) ? v.c[pat(v.t, x, y)] ?? v.c[0] : v);
  function run2(ops, s, l, doc) {
    for (const o of prep2(ops)) {
      switch (o.k) {
        case "let": for (const [n, f] of o.vars) s[n] = f(s); break;
        case "rows": {
          let rows = o.rows(s); if (!rows) break; const X = o.x(s), Y = o.y(s), pal = o.pal ? o.pal(s) : s.pal, mir = o.mirror ? o.mirror(s) : false;
          // (stretch markers: columns c0…c1 repeat, or drop, so a piece drawn for an 8-wide torso fits this one)
          if (o.stretch && typeof s.tW === "number" && s.tW !== o.baseW) { const [c0, c1] = o.stretch, dW = s.tW - o.baseW; rows = rows.map((r) => { if (dW > 0) { const mid = r.slice(c0, c1 + 1); let add = ""; for (let i = 0; i < dW; i++) add += mid[i % mid.length]; return r.slice(0, c1 + 1) + add + r.slice(c1 + 1); } return r.slice(0, c0) + r.slice(c0 - dW).slice(0, Math.max(0, c1 + 1 - c0 + dW)) + r.slice(c1 + 1); }); }
          // (stretchY: rows r0…r1 repeat, or drop, so a piece drawn for an 8-tall torso fits this one, wave G1)
          if (o.stretchY && typeof s.tH === "number" && s.tH !== o.baseH) { const [r0, r1] = o.stretchY, dH = s.tH - o.baseH; if (dH > 0) { const mid = rows.slice(r0, r1 + 1), add = []; for (let i = 0; i < dH; i++) add.push(mid[i % mid.length]); rows = [...rows.slice(0, r1 + 1), ...add, ...rows.slice(r1 + 1)]; } else rows = [...rows.slice(0, r0), ...rows.slice(r0 - dH).slice(0, Math.max(0, r1 + 1 - r0 + dH)), ...rows.slice(r1 + 1)]; }
          // (a letter may be a textured colour, wave G1: { t: texture, c: [colour, alt, mid] }, picked per pixel)
          rows.forEach((r, y) => { const w = r.length; for (let x = 0; x < w; x++) { const ch = r[mir ? w - 1 - x : x]; if (ch === ".") continue; const v = pal[ch]; l.set(X + x, Y + y, v && typeof v === "object" ? v.c[pat(v.t, X + x, Y + y)] ?? v.c[0] : v ?? ch); } });
          break;
        }
        // (a colour may be a textured letter, wave G1: { t, c: [colour, alt, mid] }, picked per pixel)
        case "set": { const x = o.x(s), y = o.y(s); l.set(x, y, tcol(o.c(s), x, y)); break; }
        case "line": { const [x0, y0, x1, y1] = o.p.map((f) => f(s)), c = o.c(s), n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); l.set(x, y, tcol(c, x, y)); } break; }
        case "rect": { const [x0, y0, w, h] = o.p.map((f) => f(s)), c = o.c(s); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) l.set(x0 + x, y0 + y, tcol(c, x0 + x, y0 + y)); break; }
        case "pixels": for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) { const c = l.get(x, y); if (!c) continue; s.x = x; s.y = y; s.c = c; if (run2(o.body, s, l, doc) === RET) return RET; } break;
        case "for": { const to = o.to(s), st = o.step(s); for (let v = o.from(s); o.lt ? v < to : v <= to; v += st) { s[o.v] = v; if (run2(o.body, s, l, doc) === RET) return RET; } break; }
        case "each": for (const v of o.list(s) ?? []) { s[o.v] = v; if (run2(o.body, s, l, doc) === RET) return RET; } break;
        case "if": if ((o.c(s) ? run2(o.then, s, l, doc) : run2(o.else, s, l, doc)) === RET) return RET; break;
        case "call": { const def = doc.fns2d?.[o.fn]; if (!def) break; const c = Object.create(s); for (const [n, f] of o.args) c[n] = f(s); run2(def.do ?? [], c, l, doc); break; }
        case "return": return RET;
        case "held2d": {
          // a held thing at the weapon hand (hR; the op's hand), at the doc's angle (or a natural carry: down and out)
          const tk = s.key && String(s.key).includes("@") && baseOf(s.key) === o.kind ? o.kind + "@" + String(s.key).split("@")[1].split("~")[0] : o.kind;   // (a tier's colours, wave G3)
          const fn = held2d(tk); if (!fn) break;
          const hp = o.hand ? o.hand(s) : s.hR; if (!hp) break;
          const k0 = String(o.kind).split("@")[0], H = (DOCS.get(k0) ?? [...DOCS.values()].find((x) => (x.weapon3d?.kind ?? x.id) === k0))?.held2d ?? {};
          const a = o.angle ? o.angle(s) : H.angle != null ? (s.side ? H.angle : H.angle) : s.side ? 35 : s.back ? 115 : 65;
          fn(l, Math.round(hp[0]), Math.round(hp[1]), { wa: s.mirrorX ? 180 - a : a, wl: 9 });
          break;
        }
      }
    }
    return null;
  }
  // the layer API inside formulas: get(x, y), and the layer's bounding box
  function scope2(l, extra) {
    const s = Object.assign(Object.create(null), extra);
    s.L_ = l; s.W = l.w; s.H = l.h;
    return s;
  }
  FN.get = function () { return null; };   // (replaced per draw: see with2)
  FN.bbox = function () { return null; };
  function with2(l, fn) {
    const g0 = FN.get, b0 = FN.bbox;
    FN.get = (x, y) => l.get(x, y);
    FN.bbox = () => { let x0 = 99, y0 = 99, x1 = -1, y1 = -1; for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (l.get(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x0, y0, x1, y1 }; };
    try { return fn(); } finally { FN.get = g0; FN.bbox = b0; }
  }
  // Pip's 2D: a WEAR2D entry from a doc's pip2d[<art2d id>]: { slot, pal, hands, draw (head / neck: l, view, x, y, sway),
  // tex (body: l, view), strap / bag (the satchel: l, view, L, top, hipY), cape (l, view, L, top, hipY, sway) }
  const ARGS2 = { draw: ["view", "hx", "hy", "sway"], drawNeck: ["view", "x0", "y0", "sway"], tex: ["view"], strap: ["view", "L", "top", "hipY"], bag: ["view", "L", "top", "hipY"], cape: ["view", "L", "top", "hipY", "sway"] };
  function wear2dEntry(doc, wid, spec) {
    const orig = CODE.wear2d[wid], e = { slot: spec.slot ?? doc.slot, gk: doc.id };
    if (spec.pal) e.pal = { ...spec.pal };
    if (spec.hands) e.hands = { ...spec.hands };
    for (const fname of ["draw", "tex", "strap", "bag", "cape"]) {
      if (!spec[fname]) continue;
      const names = fname === "draw" && (spec.slot ?? doc.slot) === "neck" ? ARGS2.drawNeck : ARGS2[fname], ops = spec[fname];
      e[fname] = function (l, ...args) {
        try { const s = scope2(l, { pal: spec.colours ?? spec.pal ?? {} }); names.forEach((n, i) => { s[n] = args[i]; }); with2(l, () => run2(ops, s, l, doc)); }
        catch (err) { warn("2D " + wid + "." + fname, err); orig?.[fname]?.(l, ...args); }
      };
    }
    return e;
  }
  function install2d(doc) {
    const A2 = root.Art2D; if (!A2?.WEAR2D) return false;
    for (const [wid, spec] of Object.entries(doc.pip2d ?? {})) {
      if (!(wid in CODE.wear2d)) CODE.wear2d[wid] = Object.prototype.hasOwnProperty.call(A2.WEAR2D, wid) || wid in A2.WEAR2D ? A2.WEAR2D[wid] : null;
      const e = wear2dEntry(doc, wid, spec);
      OWN.wear2d.set(wid, e); if (DATA_ON || !CODE.wear2d[wid]) A2.WEAR2D[wid] = e;
    }
    return true;
  }

  // ============================================================================================== keys, slots, dressing
  // a gear key: "<id>" or a colour variant "hat~red~twotone" (Mom's knits) or a material "helmNasal@iron"
  const baseOf = (key) => String(key ?? "").split("~")[0].split("@")[0];
  const docOf = (key) => DOCS.get(baseOf(key)) ?? DOCS.get(V.Wardrobe?.ITEMS?.[key]?.base ?? "") ?? null;
  const slotOf = (key) => docOf(key)?.slot ?? V.Wardrobe?.ITEMS?.[key]?.slot ?? null;
  // the rig binding for a key: the wardrobe's own entry when it has one (variants, the knits' colours), else the doc's
  function rigOf(key) {
    const W = V.Wardrobe?.ITEMS, it = W?.[key];
    if (it?.rig) return it.rig;
    const d = docOf(key); return d?.rig ?? null;
  }
  // can it go on? → { slot, replaces: [keys], message } (two-handed weapons take the off hand; the satchel never comes off)
  function conflicts(wear = {}, key, o = {}) {
    const d = docOf(key); let slot = o.slot ?? d?.slot ?? slotOf(key);
    if (!slot) return { slot: null, replaces: [], message: `${nameOf(key)} isn't something to wear or hold`, blocked: true };
    if (slot === "ring1" && wear.ring1 && !wear.ring2) slot = "ring2";
    const out = { slot, replaces: [], message: "" };
    const cur = wear[slot];
    if (cur && cur !== key) { if (docOf(cur)?.fixed || V.Wardrobe?.ITEMS?.[cur]?.fixed) return { slot, replaces: [], blocked: true, message: `${nameOf(cur)} is always on: it can't be swapped` }; out.replaces.push(cur); }
    if (slot === "offhand" && wear.weapon && docOf(wear.weapon)?.twoHanded) { out.replaces.push(wear.weapon); }
    if (slot === "weapon" && d?.twoHanded && wear.offhand) out.replaces.push(wear.offhand);
    // a full helm or a hood over a hat: one head piece at a time (it's the slot), a robe hides the legs (coverage only)
    out.message = out.replaces.length ? `${nameOf(key)} goes on the ${SLOT_NAMES[slot].toLowerCase()}: ${out.replaces.map(nameOf).join(" and ")} ${out.replaces.length > 1 ? "come" : "comes"} off` + (slot === "offhand" && out.replaces.includes(wear.weapon) ? " (two-handed)" : slot === "weapon" && d?.twoHanded ? " (it needs both hands)" : "") : `${nameOf(key)} goes on the ${SLOT_NAMES[slot].toLowerCase()}`;
    return out;
  }
  function equip(wear = {}, key, o = {}) {
    if (V.Knit?.GARMENTS?.[key]) key = V.Knit.canon(key) ?? key;   // (Mom's plain knits are the colours they always were: "hat" → "hat~gold~cream")
    const c = conflicts(wear, key, o); if (c.blocked) return { wear, ...c, ok: false };
    const w = { ...wear }; for (const k of c.replaces) for (const s of Object.keys(w)) if (w[s] === k) delete w[s];
    w[c.slot] = key; return { wear: w, ...c, ok: true };
  }
  function unequip(wear = {}, slot) { const w = { ...wear }; const cur = w[slot]; if (cur && (docOf(cur)?.fixed || V.Wardrobe?.ITEMS?.[cur]?.fixed)) return { wear, ok: false, message: `${nameOf(cur)} is always on` }; delete w[slot]; return { wear: w, ok: true, message: cur ? nameOf(cur) + " comes off" : "" }; }
  function nameOf(key) {
    const W = V.Wardrobe?.ITEMS?.[key]; if (W?.name) return W.name; const d = docOf(key); if (!d) return String(key);
    // (wave G1: a colour preset and a material that's a look of its own say so: "Work shirt (blue gingham)")
    const p = presetOf(key), m = String(key).includes("@") ? String(key).split("@")[1].split("~")[0] : null, bits = [];
    if (m && d._vr?.["@" + m]) bits.push(TIERS[m]?.label?.toLowerCase() ?? m); if (p && d.presets?.[p]) bits.push(d.presets[p].label ?? p);
    return d.name + (bits.length ? " (" + bits.join(", ") + ")" : "");
  }
  // a piece's colour presets as keys ("shirt~blue"…), for the dress-up's colour picker, the library and Claude
  const presetsOf = (d) => Object.keys(d?.presets ?? {}).map((p) => d.id + "~" + p);
  // the hair under the head piece: keep | tucked | short | hidden (GEAR-CATALOGUE §3.3; the format's shown / under too)
  const HAIR_MODE = { keep: "full", shown: "full", full: "full", tucked: "tucked", short: "short", under: "short", hidden: "hidden" };
  function hairModeOf(wear) {
    let mode = "full";
    for (const key of Object.values(wear ?? {})) { const d = docOf(key), m = HAIR_MODE[d?.hair] ?? (d?.slot === "head" ? "tucked" : "full"); const rank = { full: 0, tucked: 1, short: 2, hidden: 3 }; if (rank[m] > rank[mode]) mode = m; }
    return mode;
  }
  // 3D: dress a rig outfit (any body) in { slot: key }. Pieces with a rig binding go to the rig's own slots (the hat,
  // the neck, the back, the hands, a body for Pip's shape, material swaps); every other piece's fitted parts go to
  // of.gear (drawn by the rig hook on the skeleton, after the body)
  function dress(of0, wear = {}, o = {}) {
    const of = { ...of0, swap: { ...(of0.swap ?? {}) } }, kind = bodyKind(of0), pipShape = kind === "peasant";
    const gear = [];
    for (const slot of SLOTS) {
      const key = wear[slot]; if (!key) continue;
      const d = docOf(key), rig = rigOf(key);
      if (slot === "weapon" || slot === "offhand") { if (d?.parts3d?.length || d?.held3d) gear.push(key); continue; }
      const useRig = rig && (pipShape || !d?.parts3d?.length);
      // (wave G1: a piece that recolours the body's own clothes AND has fitted parts draws both, on Pip too; its swaps may
      // name its own regions, "=main": the key's colours)
      const swapOnly = rig && Object.keys(rig).every((k) => k === "swap") && d?.parts3d?.length;
      const rs = (m) => (typeof m === "string" && m.startsWith("=") ? overOf(key, d)?.[m.slice(1)] ?? d?.regions?.[m.slice(1)]?.mat ?? null : m);
      if (swapOnly) { for (const [k2, v2] of Object.entries(rig.swap)) { const to = rs(v2); if (to != null && K.MAT[to] != null) of.swap[k2] = to; } gear.push(key); }
      else if (useRig) {
        for (const [k, v] of Object.entries(rig)) {
          if (k === "swap") { for (const [a, b] of Object.entries(v)) { const to = rs(b); if (to != null) of.swap[a] = to; } continue; }   // (its own materials: a knit's colours; Pip's tunic ones only matter on his shape)
          if (k === "hair") continue;
          if (k === "body") { if (pipShape) of.body = v; continue; }   // (a Pip-shaped body only on Pip's shape)
          if (k === "back" && of.back && !pipShape) { gear.push(key); continue; }
          of[k] = v;
        }
        if (d?.auto2d && d.parts3d?.length && !gear.includes(key)) gear.push(key);   // (wave G1: a rig slot cleared, e.g. Pip's bandana under a neckerchief, and the piece's own parts)
      } else if (d?.parts3d?.length) { gear.push(key); if (rig?.swap) Object.assign(of.swap, rig.swap); if (slot === "head" && !rig?.hat) of.hat = null; }   // (a fitted head piece takes the body's own hat off: Mom's kerchief makes way)
      // material swaps fitted to this body's own clothes (a sweater recolours a humanoid's top, Mom's dress…)
      const sk2 = (kind === "prairie" || of0.human?.skirt) && d?.swap3d?.[kind + "Skirt"];   // (a skirt body: Mom's dress, a shift)
      const sw = sk2 || (d?.swap3d?.[kind] ?? (kind !== "peasant" ? d?.swap3d?.any : null));
      if (sw && !pipShape) for (const [mat, from] of Object.entries(sw)) { const to = rs(rig?.swap?.[from] ?? from); if (to != null && K.MAT[to] != null) of.swap[mat] = to; }
    }
    // the hair under a head piece
    const mode = hairModeOf(wear);
    if (mode !== "full") {
      const hk = V.HairKit, doc = o.doc;
      if (mode === "hidden") of.hair = null;
      else if (doc && hk && V.Humanoid) { const st = V.Humanoid.normalise(doc).hair.style, g = hk.gearFor(st, mode); of.hair = g.gear; }
      else if (pipShape) of.hair = "tucked";
    }
    if (gear.length) of.gear = gear;
    if (!Object.keys(of.swap).length) delete of.swap;
    return of;
  }
  // Pip in { slot: key }: the rig outfit (as the wardrobe would build it, plus any data-only pieces) and his 2D wear map
  function pipOutfit(wear = {}) {
    const base = { ...(R.OUTFITS.peasant), swap: {} };
    const of = dress(base, wear, {});
    // the wardrobe's own binding wins for the hair (a hat tucks it, the helm hides it): as Wardrobe.rigOutfit does
    for (const key of Object.values(wear)) { const rig = rigOf(key); if (rig && "hair" in rig) of.hair = rig.hair; }
    const w2 = {}, W = V.Wardrobe?.ITEMS ?? {};
    for (const [slot, key] of Object.entries(wear)) { const a = W[key]?.art2d ?? docOf(key)?.art2d; if (a && slot !== "weapon" && slot !== "offhand") w2[slot === "bag" ? "bag" : slot] = a; }
    const extra = Object.values(wear).filter((k) => !(W[k]?.art2d) && docOf(k)?.human2d && !["weapon"].includes(docOf(k)?.slot) && !docOf(k)?.auto2d);
    if (extra.length) w2.gear = extra;
    pipWear2d(wear, w2);
    const weapon = wear.weapon ? { kind: weaponKindOf(wear.weapon), at: "hand" } : null;
    return { outfit: of, wear2d: w2, weapon };
  }

  // ---- wave G1: Pip's 2D for the auto2d pieces. WEAR2D entries made from their recolours, repaints and overlays, drawn
  // on his own layers: everything on the body in one entry (its tex on his torso, so before his arms and head; a ported
  // body piece under it), the head's draw, the neck's, the cape behind; the shoes and trousers by palette, gloves by hands
  const PIP_FROM_ANY = { T: ["T", "P"], t: ["t", "p"], K: ["R", "K"], L: ["L"], l: ["l"], F: ["F"], f: ["f"] };
  function pipLetters(spec, vr, d) {
    if (!spec) return {};
    const own = Boolean(spec.pip), src = spec.pip ?? spec.any ?? {}, out = {};
    for (const [letter, from] of Object.entries(src)) {
      const m = LETTER.exec(String(from)), t = m ? toneOf(vr, d, m) : /^#/.test(String(from)) ? { t: null, c: [from] } : null; if (!t) continue;
      for (const L of own ? [letter] : PIP_FROM_ANY[letter] ?? [letter]) out[L] = t;
      if (!own && letter === "t" && m && !m[2]) out.u = toneOf(vr, d, [m[0], m[1], "", String(Math.min(3, +m[3] + 1))]);   // (his deepest tunic tone)
    }
    return out;
  }
  const pipCache = new Map();
  // (his torso's outline as letters, for neck pieces drawn on their own layer: a shawl over his shoulders)
  const PIP_TROWS = { front: [".TTSSTT.", "tTTTTTTT", "tTTTTTTT", "tTTTTTTT", "tTTTTTTT", "KKKKKKKK", "tTTTTTTT", "tTTTTTTt"], side: [".TTTTT.", "tTTTTTT", "tTTTTTT", "tTTTTTT", "tTTTTTT", "KKKKKKK", "tTTTTTT", "ttTTTTT"] };
  function runParts(key, d, layers, l, vars) {
    const h2 = d.human2d; if (!h2?.parts) return;
    const pal = { ...(h2.pal ?? {}), ...palFor(key, d) }, rg = rgOf(key, d);
    for (const part of h2.parts) {
      if (!layers.includes(part.layer ?? SLOT_LAYER[d.slot])) continue;
      if (part.views && !part.views.includes(vars.view)) continue;
      try { const s = scope2(l, { ...vars, pal, rg, key }); with2(l, () => run2(part.do ?? [], s, l, d)); } catch (e) { warn("Pip's 2D of " + key, e); }
    }
  }
  function pipWear2d(wear, w2) {
    const A2 = root.Art2D; if (!A2?.WEAR2D) return;
    const list = SLOTS.filter((s) => wear[s] && s !== "weapon" && s !== "offhand" && s !== "bag").map((s) => [s, wear[s], docOf(wear[s])]).filter(([, k, d]) => d?.auto2d && !V.Wardrobe?.ITEMS?.[k]?.art2d);
    if (!list.length) return;
    const grp = { body: [], head: [], neck: [], back: [], feet: [], hands: [] };
    for (const [s, k, d] of list) grp[s === "face" ? "head" : grp[s] ? s : "body"].push([k, d]);
    const view0 = (view) => ({ view, side: view === "side", back: view === "back", front: view === "front", FY: 29, cx: view === "side" ? 17 : 16, lean: 0, sway: 0, seated: false, hunch: 0, dress: false, trows: null });
    const make = (name, pieces, build) => { const id = "gk2|" + name + "|" + pieces.map(([k]) => k).join(",") + "|" + GEN; if (!pipCache.has(id)) { const e = build(); e.gk = pieces.map(([, d]) => d?.id).filter(Boolean).join(","); pipCache.set(id, e); if (pipCache.size > 400) pipCache.delete(pipCache.keys().next().value); } A2.WEAR2D[id] = pipCache.get(id); return id; };
    const palOf = (pieces) => { const pal = {}, rp = {}; for (const [k, d] of pieces) { const vr = variantOf(k, d); for (const [L, t] of Object.entries(pipLetters(d.recolour2d, vr, d))) pal[L] = t.c[0]; for (const [L, t] of Object.entries(pipLetters(d.repaint2d, vr, d))) { pal[L] = t.c[0]; rp[L] = t; } } return { pal, rp }; };
    // everything on the body: the ported piece under (its palette and its tex), then each piece's colours and overlays
    const back = grp.back, bodyish = [...grp.body, ...back];
    if (bodyish.length) {
      const base = w2.body ? A2.WEAR2D[w2.body] : null, { pal, rp } = palOf(grp.body);
      w2.body = make("body", [[w2.body ?? "", null], ...bodyish], () => ({ slot: "body", pal: { ...(base?.pal ?? {}), ...pal }, tex(l, view) {
        base?.tex?.(l, view);
        let x0 = 99, y0 = 99, x1 = -1, y1 = -1; for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (l.get(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        if (x1 < 0) return;
        // (the repaint: his tunic's colours, as the garments painted them, textured)
        const byHex = new Map(); for (const [L, t] of Object.entries(rp)) if (t.t) byHex.set(pal[L], t);
        if (byHex.size) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = l.get(x, y), t = c && byHex.get(c); if (t) l.set(x, y, t.c[pat(t.t, x, y)] ?? t.c[0]); }
        // (his torso as letters, as a villager's trows: T his tunic, S the skin at the neck, K the rope belt)
        const Cs = A2.C ? [A2.C("S"), A2.C("s")] : [], Ck = A2.C ? [A2.C("R"), A2.C("K")] : [], trows = [];
        for (let y = y0; y <= y1; y++) { let r = ""; for (let x = x0; x <= x1; x++) { const c = l.get(x, y); r += !c ? "." : Cs.includes(c) ? "S" : Ck.includes(c) ? "K" : x === x1 ? "t" : "T"; } trows.push(r); }
        const vars = { ...view0(view), tx0: x0, top: y0, tW: x1 - x0 + 1, tH: y1 - y0 + 1, hipY: y1, waistY: y1, trows };
        for (const [k, d] of grp.body) runParts(k, d, ["legs", "feet", "body", "armor", "waist", "back", "neck"], l, vars);
        for (const [k, d] of back) runParts(k, d, ["back"], l, vars);
      } }));
    }
    if (grp.head.length) w2.head = make("head", grp.head, () => ({ slot: "head", pal: palOf(grp.head).pal, draw(l, view, hx, hy, sway) { for (const [k, d] of grp.head) runParts(k, d, ["face", "head", "hair"], l, { ...view0(view), hx, hy, sway: sway ?? 0 }); } }));
    if (grp.neck.length) w2.neck = make("neck", grp.neck, () => ({ slot: "neck", pal: palOf(grp.neck).pal, draw(l, view, x0, y0, sway) { for (const [k, d] of grp.neck) runParts(k, d, ["neck", "body", "armor", "back"], l, { ...view0(view), tx0: x0, top: y0, tW: view === "side" ? 7 : 8, tH: 8, hipY: y0 + 7, waistY: y0 + 7, sway: sway ?? 0, trows: PIP_TROWS[view === "side" ? "side" : "front"] }); } }));
    if (back.length) w2.back = make("back", back, () => ({ slot: "back", cape(l, view, L, top, hipY, sway) { for (const [k, d] of back) runParts(k, d, ["backCloth"], l, { ...view0(view), tx0: (view === "side" ? 13 : 12) + L, top, tW: view === "side" ? 7 : 8, tH: hipY - top + 1, hipY, waistY: hipY, cx: (view === "side" ? 17 : 16) + L, sway: sway ?? 0 }); } }));
    if (grp.feet.length) w2.feet = make("feet", grp.feet, () => ({ slot: "feet", pal: palOf(grp.feet).pal }));
    if (grp.hands.length) w2.hands = make("hands", grp.hands, () => { const [k, d] = grp.hands[0], vr = variantOf(k, d), h = {}; for (const [n, from] of Object.entries(d.hands2d ?? {})) { const m = LETTER.exec(String(from)); const t = m && toneOf(vr, d, m); if (t) h[n] = t.c[0]; } return { slot: "hands", pal: palOf(grp.hands).pal, hands: { S: h.S ?? "#9a6038", s: h.s ?? "#704024", cuff: h.cuff ?? h.s ?? "#704024" } }; });
  }
  // a held weapon or tool in a pose (the dress-up's preview; the game's arms.js decides its own): the weapon's kind in
  // the right hand, or a held prop (the bow carried, the shovel)
  // a weapon key's rig kind: "spear@steel" when that tier is drawn as a kind of its own (wave G3), else the doc's kind
  function weaponKindOf(key) { const d = docOf(key); if (!d?.weapon3d) return baseOf(key); const k = d.weapon3d.kind ?? d.id, m = String(key).includes("@") ? String(key).split("@")[1].split("~")[0] : null; return m && OWN.weapons.has(k + "@" + m) ? k + "@" + m : k; }
  function armPose(p, wear = {}) {
    const key = wear.weapon, d = key && docOf(key); if (!d) return p;
    if (d.weapon3d) p.weapon = { kind: weaponKindOf(key), at: "hand", ...(d.weapon3d.pose ?? {}) };
    else if (d.heldProp) p.props = [...(p.props ?? []), { kind: d.heldProp }];
    return p;
  }
  // a held thing in Pip's 2D (pip-art drawW asks for kinds it doesn't draw itself): the doc's held2d, along angle a from
  // the grip (hx, hy), len pixels: every pixel asks "at" (t along, k across) for its colour, as Dawnbringer's 2D does
  const held2dCache = new Map();
  function held2d(kind) {
    if (held2dCache.has(kind)) return held2dCache.get(kind);
    // (wave G3: "spear@steel" is the spear in its steel tier's colours: held2d.pals[tier]; held2d.fore: the drawing
    // shortens with the pose's wl, as the club and the sword do when they swing toward the camera)
    const k0 = String(kind).split("@")[0], tier = String(kind).includes("@") ? String(kind).split("@")[1] : null;
    let d = null; for (const x of DOCS.values()) if ((x.weapon3d?.kind ?? x.id) === k0 && x.held2d) { d = x; break; }
    if (!d) { held2dCache.set(kind, null); return null; }
    const H = d.held2d, at = compile(H.at), lenF = compile(H.len ?? "wl"), pal0 = { ...(H.pal ?? {}), ...((tier && H.pals?.[tier]) ?? {}) };
    const fn = (g, hx, hy, w) => {
      const s = Object.assign(Object.create(null), { pal: pal0, wl: w.wl ?? 9, glow: w.glow ?? 0, sheath: Boolean(w.sheath), a: w.wa ?? 0 });
      const q = H.fore ? 9 / Math.max(4, Math.min(9, w.wl ?? 9)) : 1;
      const len = lenF(s), r = (w.wa ?? 0) * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r), nx = -dy, ny = dx, ext = len + 4; s.len = len;
      for (let y = Math.floor(hy - ext); y <= hy + ext; y++) for (let x = Math.floor(hx - ext); x <= hx + ext; x++) { const X = x - hx, Y = y - hy; s.t = (X * dx + Y * dy) * q; s.kk = X * nx + Y * ny; s.ak = Math.abs(s.kk); const c = at(s); if (c && x >= 0 && y >= 0 && x < g.w && y < g.h) g.set(x, y, c); }
    };
    held2dCache.set(kind, fn); return fn;
  }

  // ============================================================================================== the rig hook (3D)
  // Pip.Rig.render calls hooks.gear(ctx, sk, of, phi) when the outfit has of.gear: each worn piece's fitted parts in
  // layer order (backCloth first; in 3D the z-buffer decides, the order only breaks ties)
  function hook3d(ctx, sk, of, phi) {
    const nearR = Math.sin(phi ?? 0) >= -0.01;
    const list = (of.gear ?? []).map((k) => [k, docOf(k)]).filter(([, d]) => d?.parts3d?.length).sort((a, b) => LAYERS.indexOf(a[1].layer || SLOT_LAYER[a[1].slot]) - LAYERS.indexOf(b[1].layer || SLOT_LAYER[b[1].slot]));
    for (const [key, d] of list) {
      try {
        const v = variantOf(key, d), TX = {}; if (v) for (const [r, e] of Object.entries(v)) TX[r] = e.tx;
        const s = scope(ctx, { sk, T: sk.T, Hd: sk.head, nearR, L: sk.sides.L, R_: sk.sides.R, key, mat: materialOf(key, d), TX });
        run(d.parts3d, s, envOf(ctx, d, overOf(key, d)));
      } catch (e) { warn("parts of " + key, e); }
    }
  }
  // "helmNasal@iron": the material's ramps for the doc's regions (regions[r].materials[mat] or the tier's default)
  const materialOf = (key, d) => (String(key).includes("@") ? String(key).split("@")[1].split("~")[0] : d.material ?? null);
  function overOf(key, d) {
    const v = variantOf(key, d); if (v) { const o = {}; for (const [r, e] of Object.entries(v)) { o[r] = e.mat; o[r + "_a"] = e.a; o[r + "_m"] = e.m; } return o; }
    const m = materialOf(key, d); if (!m) return null;
    const o = {}; for (const [r, reg] of Object.entries(d.regions ?? {})) { const mm = reg.materials?.[m]; if (mm) o[r] = mm; }
    return o;
  }
  if (R?.hooks) R.hooks.gear = hook3d;

  // ============================================================================================== 2D on any humanoid body
  // A doc's human2d: { layer, pal, ops } drawn by OldNPC.renderHuman at its layer (hooks at: back, legs, body, head,
  // hands, held) with the body's anchors: cx, FY, hipY, top, tx0, tW, tH, lean, side, back, view, hx, hy (the skull's
  // top-left: 10 wide in front / back, 11 in profile), hR, hL (the hands), sway; the spec's pal for its own letters.
  const HUMAN_LAYERS = { behind: ["held"], back: ["backCloth"], legs: ["legs", "feet"], body: ["body", "armor", "waist", "neck", "back"], head: ["face", "head"], hands: ["hands"], held: ["held"] };
  function human2d(S, where, c) {
    const list = S.gear2d; if (!list?.length) return;
    const want = HUMAN_LAYERS[where] ?? [where];
    for (const g of list) {
      const d = docOf(g.key), h2 = d?.human2d;
      if (where === "body" && g.rp) repaint2d(g.rp, c);   // (wave G1: the garment's colours, textured, over the body's own torso)
      if (!h2) continue;
      const layers = [].concat(h2.layers ?? h2.layer ?? SLOT_LAYER[d.slot]);
      for (const part of h2.parts ?? [{ layer: layers[0], do: h2.do }]) {
        const lay = part.layer ?? layers[0];
        // (held things go behind the body seen from the back, and a part marked behind: "side" on the far hand in profile)
        const isBehind = lay === "held" && (c.view === "back" || (part.behind === "side" && c.view === "side"));
        if (where === "behind" ? !isBehind : isBehind || !want.includes(lay)) continue;
        if (part.views && !part.views.includes(c.view)) continue;
        const l = c.lay();
        try {
          const s = scope2(l, { ...c.vars, pal: { ...(h2.pal ?? {}), ...(g.pal ?? {}) }, spal: S.pal, key: g.key, rg: rgOf(g.key, d), style: String(g.key).includes("~") ? V.Knit?.look?.(g.key)?.style ?? null : null });
          with2(l, () => run2(part.do ?? [], s, l, d));
        } catch (e) { warn("2D parts of " + g.key, e); continue; }
        if (part.under) c.under(l); else c.comp(l, part.inner !== false);
      }
    }
  }
  // the spec of a humanoid character wearing gear: its own spec (the hat flag for its hair), the garments' recolours of
  // its own letters (a sweater: T t; trousers: L l, or the stockings on a skirt; boots: F f), and the overlays
  function spec2d(doc) {
    const H2 = V.Humanoid2D; if (!H2) return null;
    const wear = doc.wear ?? {}, mode = hairModeOf(wear);
    const d0 = { ...doc, wear: undefined, outfit: { ...(doc.outfit ?? {}), ...(mode !== "full" ? { head: "gear" } : {}) } };
    const S0 = H2.specFor(d0); if (!S0) return null;
    // (the spec keeps its id, so the family's own touches still find it; its frames cache under its key)
    const S = { ...S0, pal: { ...S0.pal }, key: (S0.key ?? S0.id) + "#" + hashStr(JSON.stringify(S0)) + "+g" + GEN + ":" + Object.entries(wear).map(([k, v]) => k + "=" + v).join(",") };
    // (a head piece over Mom's kerchief: the kerchief is her hair under it, as in 3D where the hat replaces it)
    if (S.id === "mom" && wear.head && S.pal.H) { S.pal.K = S.pal.H; S.pal.k = S.pal.h ?? S.pal.H; }
    const g2 = [];
    for (const slot of SLOTS) {
      const key = wear[slot]; if (!key) continue; const d = docOf(key); if (!d) continue;
      const pal = palFor(key, d), vr = variantOf(key, d);
      const rc = d.recolour2d; if (rc) for (const [letter, from] of Object.entries(rc[S.id] ?? rc[S.dress ? "skirt" : "any"] ?? rc.any ?? {})) { const m = LETTER.exec(String(from)), v = m ? toneOf(vr, d, m)?.c[0] : pal[from] ?? from; if (typeof v === "string" && /^#/.test(v)) S.pal[letter] = v; }
      const rp = repaintOf(d.repaint2d, [S.id, S.dress ? "skirt" : "any", "any"], vr, d);
      if (d.human2d?.parts || d.human2d?.do || rp) g2.push({ key, pal, ...(rp ? { rp } : {}) });
      if (mode === "hidden" && slot === "head") S.hideHair = true;
    }
    // (back to front by layer: a vest over a pendant's chain? no: the neck layer is over the body layer)
    const li = (g) => { const d = docOf(g.key); return LAYERS.indexOf(d?.layer || SLOT_LAYER[d?.slot] || "body"); };
    g2.sort((a, b) => li(a) - li(b));
    if (g2.length) S.gear2d = g2;
    // (a child drawn on Pip's grid: its palette from the recoloured letters, and Pip's wear map for the overlays)
    if (S.pipPal && H2.pipPalOf) { S.pipPal = H2.pipPalOf(S.pal); try { S.pipWear = pipOutfit(wear).wear2d; } catch { /* */ } }
    return S;
  }
  const hashStr = (t) => { let x = 0x811c9dc5; for (let i = 0; i < t.length; i++) { x ^= t.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(36); };
  // a piece's 2D colours (Mom's colour variants: from the knit's look; else the doc's)
  // (wave G1: a letter "main.1" is tone 1 of the region in the key's colours, "main.a1" its alt, "main.m1" the mid; a
  // textured region gives { t, c: [colour, alt, mid] }, picked per pixel)
  const LETTER = /^([A-Za-z]\w*)\.([am]?)(\d)$/;
  function toneOf(vr, d, m) {
    const e = vr?.[m[1]], i = +m[3];
    if (!e) { const c = d?.regions?.[m[1]]?.ramp?.[i]; return c ? { t: null, c: [c] } : null; }
    if (m[2]) return { t: null, c: [(m[2] === "a" ? e.alt : e.mid)[i]] };
    return { t: e.tx, c: [e.ramp[i], e.alt[i], e.mid[i]] };
  }
  const asPal = (t) => (!t ? null : t.t ? t : t.c[0]);
  // a repaint map for a body ({ letter: "main.1" } by body id, as recolour2d) → { letter: { t, c } }
  function repaintOf(rp2, ids, vr, d) {
    if (!rp2) return null; let map = null; for (const id of ids) if (rp2[id]) { map = rp2[id]; break; } if (!map) return null;
    const out = {}; for (const [letter, from] of Object.entries(map)) { const m = LETTER.exec(String(from)), t = m ? toneOf(vr, d, m) : /^#/.test(String(from)) ? { t: null, c: [from] } : null; if (t) out[letter] = t; }
    return Object.keys(out).length ? out : null;
  }
  // the torso rows again, the garment's letters in its colours (the body's other letters, skin and belt, left alone)
  function repaint2d(rp, c) {
    const v = c.vars; if (!v?.trows) return;
    const l = c.lay();
    v.trows.forEach((r, j) => { const sh = j < v.tH / 2 ? v.lean : Math.round(v.lean / 2); for (let x = 0; x < r.length; x++) { const e = rp[r[x]]; if (!e) continue; const X = v.tx0 + x + sh, Y = v.top + j; l.set(X, Y, e.c[pat(e.t, X, Y)] ?? e.c[0]); } });
    c.comp(l, false);
  }
  // the key's regions for 2D formulas: rg.main = { r, a, m, tx } (pc(rg.main, x, y, i) picks the pattern's colour)
  function rgOf(key, d) { const vr = variantOf(key, d); if (!vr) return {}; const o = {}; for (const [r, e] of Object.entries(vr)) o[r] = { r: e.ramp, a: e.alt, m: e.mid, tx: e.tx }; return o; }
  function palFor(key, d) {
    const L = String(key).includes("~") ? V.Knit?.look?.(key) : null;
    const base = d.pal2d ?? d.human2d?.pal ?? {};
    if (d._vr && d._letters) { const vr = variantOf(key, d), out = {}; for (const [k, val] of Object.entries(d._letters)) { const m = LETTER.exec(String(val)); if (m) out[k] = asPal(toneOf(vr, d, m)); else if (val === "outline") out[k] = "#1d1630"; } return { ...base, ...out }; }
    if (L && d.palFromLook) { const out = {}; for (const [letter, path] of Object.entries(d.palFromLook)) { const [r, i] = path.split("."); out[letter] = L[r]?.[+i] ?? null; } if (L.style === "pompom" && out.g) out.c = out.g; return { ...base, ...out }; }
    return { ...base };
  }
  // Pip's 2D, for pieces with no WEAR2D entry of their own (new slots): drawn by pip-art's hook with his anchors
  function pip2d(p, c) {
    const keys = p.wear?.gear; if (!keys?.length) return;
    const S = { gear2d: keys.map((key) => ({ key, pal: palFor(key, docOf(key) ?? {}) })), pal: {} };
    for (const where of ["back", "behind", "legs", "body", "head", "hands", "held"]) human2d(S, where, where === "back" || where === "behind" ? { ...c, comp: (l) => c.under(l) } : c);   // (drawn last on Pip: what goes behind fills only empty pixels)
  }

  // ============================================================================================== the balance linter
  // GEAR-CATALOGUE §5: the band's ceilings (armour by slot, damage, crit, extras, value), the early-game rule (B0–B2
  // before Highmere), heavy armour's speed cost, the weapon curve against the band's sword (±25 %), the rarity floor of
  // the material, and "beats every other piece of its slot and band on every stat"
  const STATK = ["armor", "warmth", "speed", "stamina", "luck", "magic"];
  function lint(doc, others = [...DOCS.values()]) {
    const out = [], add = (level, path, msg) => out.push({ level, path, msg });
    const b = BANDS[doc.band]; if (!b) { add("error", "band", `"${doc.band}" isn't a band (B0–B5)`); return out; }
    const s = doc.stats ?? {}, armorSlot = doc.slot === "body" || doc.slot === "armor";
    const capA = armorSlot ? b.armor[1] : b.other[1];
    if ((s.armor ?? 0) > capA) add("error", "stats.armor", `is ${s.armor}; band ${doc.band} allows up to ${capA} in the ${doc.slot} slot ("good, not crazy")`);
    if ((s.damage ?? 0) > b.damage[1]) add("error", "stats.damage", `is ${s.damage}; band ${doc.band} allows up to ${b.damage[1]}`);
    if ((s.crit ?? 0) > b.crit) add("error", "stats.crit", `is ${s.crit}; band ${doc.band} allows up to ${b.crit}`);
    // (warmth is the prairie's comfort, not power: it isn't counted)
    const extras = ["stamina", "luck", "magic"].reduce((t, k) => t + Math.max(0, s[k] ?? 0), 0) + Object.values(s.resist ?? {}).reduce((t, v) => t + Math.max(0, v), 0);
    if (extras > b.extras && doc.src !== "story") add("warn", "stats", `carries ${extras} extra points; band ${doc.band} expects up to ${b.extras}`);
    const resists = Object.values(s.resist ?? {}).filter((v) => v > 0).length;
    if (doc.band === "B2" && resists > 1 && doc.slot !== "neck") add("warn", "stats.resist", `has ${resists} resistances; B2 allows one`);
    if (["B3", "B4", "B5"].includes(doc.band) && !doc.gate && doc.src !== "story") add("error", "band", `${doc.band} is past Highmere: it needs a story gate (gate: "highmere") or a meld ("good, not crazy": B0–B2 before Highmere)`);
    if (doc.value != null && (doc.value < b.value[0] || doc.value > b.value[1]) && doc.value !== 0) add("warn", "value", `${doc.value} gold is outside band ${doc.band}'s ${b.value[0]}–${b.value[1]}`);
    // heavy armour costs speed
    const mat = doc.material ?? doc.materials?.[0];
    if (armorSlot && ["chain", "iron", "steel", "sunsteel"].includes(mat) && (s.speed ?? 0) > -1 && doc.slot === "body") add("warn", "stats.speed", `${mat} on the body should cost a point of speed`);
    // the weapon curve
    if (s.damage && s.staminaCost) {
      const ref = BAND_SWORD[doc.band], val = s.damage * (1 + (s.crit ?? 0)) / s.staminaCost, rv = ref.damage * (1 + ref.crit) / ref.staminaCost;
      const reach = s.reach ?? 1, ranged = reach >= 3;
      if (!ranged && (val > rv * 1.25 * (doc.slot === "weapon" && reach < 1 ? 1.5 : 1) * 1.6 && val > 0.25)) add("warn", "stats", `the weapon curve (damage × (1 + crit) ÷ stamina) is ${val.toFixed(2)}, well above band ${doc.band}'s sword (${rv.toFixed(2)})`);
    }
    // the rarity floor of its material
    const fl = TIERS[mat]?.floor; if (fl && RARITY.indexOf(doc.rarity) >= 0 && RARITY.indexOf(doc.rarity) < RARITY.indexOf(fl)) add("warn", "rarity", `${mat} pieces are at least ${fl}`);
    // beats every other piece of its slot and band on every stat
    const peers = others.filter((o) => o.id !== doc.id && o.slot === doc.slot && o.band === doc.band && o.stats);
    if (peers.length >= 2) {
      const keys = [...STATK, "damage", "crit"].filter((k) => (s[k] ?? 0) !== 0);
      if (keys.length && peers.every((o) => keys.every((k) => (s[k] ?? 0) >= (o.stats[k] ?? 0)) && keys.some((k) => (s[k] ?? 0) > (o.stats[k] ?? 0)))) add("warn", "stats", `beats every other ${doc.slot} piece of band ${doc.band} on every stat`);
    }
    // (wave G2: each material tier is its own band and numbers, "helmNasal@steel": linted as the piece in that material)
    if (!doc._tier) for (const [m, t] of Object.entries(doc.tiers ?? {})) for (const x of lint({ ...doc, ...t, material: m, materials: [m], _tier: m, stats: t.stats ?? doc.stats }, others)) out.push({ ...x, path: "tiers." + m + "." + x.path });
    return out;
  }
  // a key's stats: the piece's own, or its material tier's ("helmNasal@steel": tiers.steel) → { band, gate, rarity, value, stats }
  function statsOf(key) {
    const d = docOf(key); if (!d) return null;
    const m = materialOf(key, d), t = m && d.tiers?.[m];
    return { material: m ?? null, band: t?.band ?? d.band, gate: t?.gate ?? d.gate ?? null, rarity: t?.rarity ?? d.rarity, value: t?.value ?? d.value, stats: t?.stats ?? d.stats ?? {} };
  }

  // ============================================================================================== sets (GEAR-CATALOGUE §19)
  // A set is a list of pieces (base ids, a material "@sunsteel" counting any piece in it, a list for "any of these") and
  // how many of them make it whole (need); its bonus is one band step at most (the linter's rule 4). Worn or held pieces
  // count; the game adds the bonus to his gear's stats (shared/village-equip.js).
  const GEAR_SETS = {
    moonlit: { name: "Moonlit", need: 2, pieces: [["steelHelm", "helmNasal@moonsteel", "mailCoif@moonsteel"], ["steelMail", "mailShirt@moonsteel"], ["greaves@moonsteel"], ["gauntlets@moonsteel"], ["moonSword", "armingSword@moonsteel"], ["moonBow"]], bonus: { armor: 1, resist: { shadow: 2 } }, text: "a moonlit glint, a faint glow at night" },
    farmhand: { name: "Farmhand", need: 4, pieces: [["strawHat"], ["shirt"], ["overalls"], ["workBoots"], ["workGloves"], ["hoe", "axe", "pitchfork"]], bonus: { stamina: 2 }, text: "the homestead look: a long day's work feels shorter" },
    ranger: { name: "Ranger", need: 4, pieces: [["hood", "cloak"], ["jerkin"], ["archerGlove"], ["ridingBoots"], ["quiver", "hipQuiver"], ["bow", "huntingBow", "yewBow", "recurveBow", "compositeBow", "moonBow"]], bonus: { speed: 1, crit: 0.03 }, text: "greens and browns; a steadier aim with a bow (crit +0.03)" },
    knightSun: { name: "Knight of the Sun", need: 3, pieces: [["@sunsteel"], ["@sunsteel"], ["@sunsteel"], ["kiteShield"]], bonus: { armor: 2, resist: { fire: 2 } }, text: "gold-white plate and a kite shield" },
    dawn: { name: "Dawn's Champion", need: 3, pieces: [["hollowBaneHood"], ["sunsteelPlateKnit"], ["dawnCloak"], ["sword", "staffDawn"]], bonus: { armor: 2, resist: { shadow: 5 } }, text: "with Dawnbringer in hand, the blade burns gold-white" },
    hedgeWizard: { name: "Hedge Wizard", need: 3, pieces: [["wizardHat", "circlet"], ["robe"], ["wand", "staffOak", "staffElement"], ["amulet"], ["spellbook"]], bonus: { magic: 2 }, text: "indigo and stars" },
    smithy: { name: "Smithy", need: 3, pieces: [["apron@leather"], ["smithHammer", "hammer"], ["workGloves"], ["clogs"]], bonus: { resist: { fire: 2 } }, text: "soot and leather" },
  };
  // which sets a worn outfit ({ slot: key }) makes whole → [{ id, name, have, need, bonus, text }] and the bonus added up
  function setsOf(wear = {}) {
    const keys = Object.values(wear ?? {}).filter(Boolean).map(String), base = (k) => k.split("~")[0].split("@")[0], mat = (k) => (k.includes("@") ? k.split("@")[1].split("~")[0] : docOf(k)?.material ?? null);
    const fits = (k, want) => (want.startsWith("@") ? mat(k) === want.slice(1) : want.includes("@") ? base(k) === base(want) && mat(k) === want.split("@")[1] : base(k) === want);
    const out = [], bonus = { armor: 0, warmth: 0, speed: 0, stamina: 0, luck: 0, magic: 0, crit: 0, resist: {} };
    for (const [id, s] of Object.entries(GEAR_SETS)) {
      const used = new Set(); let have = 0;
      for (const alts of s.pieces) { const k = keys.find((x) => !used.has(x) && alts.some((w) => fits(x, w))); if (k) { used.add(k); have++; } }
      const whole = have >= s.need; out.push({ id, name: s.name, have, need: s.need, whole, bonus: s.bonus, text: s.text });
      if (whole) for (const [k, v] of Object.entries(s.bonus)) { if (k === "resist") for (const [r, n] of Object.entries(v)) bonus.resist[r] = (bonus.resist[r] ?? 0) + n; else bonus[k] = (bonus[k] ?? 0) + v; }
    }
    return { sets: out, bonus };
  }

  // ============================================================================================== the API
  V.GearKit = {
    SETS: GEAR_SETS, setsOf,
    VERSION: 1, SLOTS, LAYERS, SLOT_LAYER, SLOT_NAMES, TIERS, BANDS, RARITY, BAND_SWORD, PROFILE, LIMBS,
    gen: () => GEN, compile, check, parse, FN, register, unregister, install, useData, creator, dataOn: () => DATA_ON, get: (id) => DOCS.get(id) ?? null, list: () => [...DOCS.values()],
    docOf, slotOf, rigOf, nameOf, statsOf, baseOf, weaponKindOf, conflicts, equip, unequip, hairModeOf, dress, pipOutfit, spec2d, palFor, lint, fitOf, ringAt, bodyKind, armPose, held2d,
    run, run2, scope, wear2dEntry, install2d, CODE, OWN, FALLBACKS, primsToOps, heldToOps, overlayToOps, expand,
    TEX, pat, presetOf, presetsOf, variantOf, rgOf, pipWear2d,
    hooks: { rig: hook3d, human2d, pip2d },
  };
  // (the data path, on unless this browser says otherwise: localStorage "pip-gear-data" = "0" keeps the code)
  let off = false; try { off = root.localStorage?.getItem("pip-gear-data") === "0"; } catch { /* */ }
  if (off) DATA_ON = false;
  if (V.GearData && R?.Gear) install();
  else if (R?.Gear && !("GearData" in V)) {
    // (the data bundle may come after the kit: install it the moment it arrives)
    let held; Object.defineProperty(V, "GearData", { configurable: true, enumerable: true, get: () => held, set(v) { held = v; try { install(); } catch (e) { warn("install", e); } } });
  }
})(typeof window !== "undefined" ? window : globalThis);
