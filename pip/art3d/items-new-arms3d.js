// Asset wave W4, batches new-arms / new-keys — the later weapons (CATALOGUE B.10 "Weapons (later tiers, the RPG growth)",
// 10: slingshot, a wooden practice sword, a quarterstaff, the Moonsteel dagger and sword, a yew bow, blunt and fletched
// arrows, a buckler, the Hollow King's relic — story only) and the KEY FAMILY with LOCK PICKS (PLAN §9.10; W3 began the
// keys as furniture pieces in art3d/lib-chests3d.js: key_skeleton, key_ring — this file doesn't touch it, it makes keys
// that are satchel things): an iron skeleton key, a brass key, an ornate silver key, a tiny box key, a big door key, a key
// ring, and the three pick tiers (a bent wire, a hairpin, a proper pick set). Keys draw from a key look (Village.Keys.look
// / buildings' keys[].look, the lock panel's Generate key) so they match the lock panel's little key, and the keys a
// building generates (satchel things with no picture until now) are drawn from their look too (items-kit3d.js).
// Weapons carry the stats standard (slot "weapon", damage, reach, stamina cost, crit; good, not crazy) but aren't wired
// into arms.js yet: they're keepsakes until the fighting grows into them. Lock picks carry pick: { tier, bonus, breaks }
// for the lockpicking minigame (P11 11.6). Dev console / editor only.
(function (root) {
  "use strict";
  const V = root.Village || {}, IK = V.ItemKit, WL = V.WorldLib;
  if (!IK || !IK.D || !WL || !WL.kit) { console.warn("items-new-arms3d: needs art3d/items-new-food3d.js (IK.D)"); return; }
  const { sh3, sh4, slab } = WL.kit, RP = IK.D.RP, ST = IK.ST;
  const R = {
    moon: ["#f0f6ff", "#b8cce8", "#7e96c0", "#4e6290"], steel: ["#eef0f6", "#c4c8d4", "#8c92a4", "#5e6476"], ash: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"],
    yew: ["#e8a070", "#c0703e", "#8e4c28", "#5e2e18"], wood: RP.wood, leather: ["#c08458", "#9a6038", "#704024", "#4a2816"], brass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"],
    iron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"], hollow: ["#8a7aa8", "#5a4a78", "#3a2e52", "#221a34"], glow: ["#e0f0ff", "#a0c8ff", "#6a90e0", "#3a5ab0"], fletch: ["#ffffff", "#e8e4dc", "#c0b8a8", "#8a8070"],
  };
  const W = (o) => Object.assign({ armor: 0, warmth: 0, speed: 0, stamina: 0, luck: 0, magic: 0, damage: 0, reach: 0, staminaCost: 0, crit: 0 }, o, { resist: Object.assign({ fire: 0, frost: 0, water: 0, storm: 0, shadow: 0 }, o.resist || {}) });
  const handle = (p, x0, x1, y, H = R.ash) => { p.rect(x0, y, x1 - x0, 1, H[1]); p.rect(x0, y + 1, x1 - x0, 1, H[2]); p.set(x0, y, H[0]); };
  const diag = (p, x0, y0, x1, y1, H = R.ash) => { p.line(x0, y0, x1, y1, H[1]); p.line(x0 + 1, y0, x1 + 1, y1, H[2]); };
  const arm = (kind, name, w3, h3, draw, icon, def, model) => IK.add({ kind, name, cat: "item/weapon", w3, h3, draw, icon: icon ? { w3: 12, h3: 12, draw: icon } : null,
    def: Object.assign({ stack: 1, lines: ["En garde!"], hint: "" }, ST({ rarity: "common", value: 5, slot: "weapon" }), def), model: Object.assign({ shape: "flat", t: 1.4, states: ["hung"] }, model || {}) });
  const blade = (p, x0, x1, y, M, w = 2) => { p.poly([[x0, y - w / 2], [x1 - 2, y - w / 2], [x1, y], [x1 - 2, y + w / 2], [x0, y + w / 2]], (x, yy) => (yy < y - 0.3 ? M[0] : yy > y + 0.3 ? M[2] : M[1])); };
  const bladeD = (p, x0, y0, x1, y1, M) => { p.line(x0, y0, x1, y1, M[1]); p.line(x0 + 1, y0, x1 + 1, y1, M[2]); p.line(x0, y0 - 1, x1 - 1, y1, M[0]); };

  // ================================================================ new-arms
  arm("slingshot", "Slingshot", 10, 11, (p) => { handle(p, 4, 6, 6, R.ash); p.rect(4, 5, 2, 6, R.ash[1]); p.rect(5, 5, 1, 6, R.ash[2]); p.line(4, 5, 1, 1, R.ash[1]); p.line(6, 5, 9, 1, R.ash[2]); p.line(1, 1, 5, 4, R.leather[2]); p.line(9, 1, 5, 4, R.leather[2]); p.rect(4.5, 3.6, 1.5, 1, R.leather[1]); }, null,
    { lines: ["Ping! Watch out, tin cans.", "NOT at the chickens."], hint: "A forked-stick slingshot with a leather pouch. Pebbles make good shot.", value: 3, stats: W({ damage: 1, reach: 5, staminaCost: 6, crit: 0.05 }), classAffinity: ["ranger"], abilities: [], ammo: "pebble" }, { t: 1.6 });
  arm("woodSword", "Wooden sword", 20, 7, (p) => { blade(p, 6, 19.5, 3.5, R.ash, 2.4); p.rect(5, 1, 1.4, 5, R.wood[2]); handle(p, 1, 5, 2.6, R.wood); p.rect(0.5, 2.4, 1, 2, R.wood[1]); }, (p) => { bladeD(p, 4, 8, 11, 1, R.ash); p.line(2, 6, 6, 10, R.wood[2]); diag(p, 1, 11, 3, 9, R.wood); },
    { lines: ["A practice sword! Hi-yah!", "GrandPip whittled it for me."], hint: "GrandPip's whittled practice sword. Good for the dummy.", value: 3, stats: W({ damage: 2, reach: 1.2, staminaCost: 9, crit: 0.03 }), classAffinity: ["warrior"], abilities: [] });
  arm("quarterstaff", "Quarterstaff", 28, 4, (p) => { handle(p, 0.5, 27.5, 1, R.ash); for (const x of [8, 19]) p.rect(x, 0.5, 2, 3, R.leather[1]); }, (p) => { diag(p, 1, 11, 11, 1, R.ash); p.rect(4, 7, 2, 1, R.leather[1]); },
    { lines: ["A long stick. A LONG stick.", "Twirl! …ow."], hint: "An oak quarterstaff with leather grips. Reach is everything.", value: 4, stats: W({ damage: 2, reach: 1.8, staminaCost: 12, crit: 0.04 }), classAffinity: ["warrior", "cleric"], abilities: [] });
  arm("moonDagger", "Moonsteel dagger", 13, 6, (p) => { blade(p, 5, 12.5, 3, R.moon, 2); p.rect(4, 0.5, 1.2, 5, R.brass[1]); handle(p, 0.5, 4, 2.2, R.leather); }, (p) => { bladeD(p, 5, 7, 10, 2, R.moon); p.line(3, 5, 7, 9, R.brass[1]); diag(p, 1, 11, 4, 8, R.leather); },
    { lines: ["Moonsteel! It glows a little in the dark.", "Light as a feather."], hint: "A Moonsteel dagger, silver-blue and light as frost.", rarity: "uncommon", value: 45, stats: W({ damage: 3, reach: 0.8, staminaCost: 7, crit: 0.08, magic: 1, resist: { shadow: 1 } }), classAffinity: ["ranger", "mage"], abilities: [] });
  arm("moonSword", "Moonsteel sword", 22, 7, (p) => { blade(p, 6, 21.5, 3.5, R.moon, 2.4); p.rect(5, 0.5, 1.4, 6, R.brass[1]); p.set(5, 0.5, R.brass[0]); handle(p, 1, 5, 2.6, R.leather); p.ell(1, 3.5, 1, 1, R.brass[1]); }, (p) => { bladeD(p, 4, 8, 11, 1, R.moon); p.line(2, 6, 6, 10, R.brass[1]); diag(p, 1, 11, 3, 9, R.leather); },
    { lines: ["A Moonsteel sword. It hums.", "Forged under a full moon."], hint: "A sword of Moonsteel, forged under a full moon. Strong, but Dawnbringer is still the one.", rarity: "rare", value: 110, stats: W({ damage: 4, reach: 1.3, staminaCost: 26, crit: 0.07, magic: 1, resist: { storm: 1 } }), classAffinity: ["warrior"], abilities: [] });
  arm("yewBow", "Yew bow", 8, 22, (p) => { for (let y = 1; y < 21; y++) { const x = 2 + Math.round(Math.sin((y / 21) * Math.PI) * 3.4); p.set(x, y, R.yew[1]); p.set(x + 1, y, R.yew[2]); p.set(1, y, "#f6f2e8"); } p.rect(4.4, 9.5, 1.6, 3, R.leather[1]); }, (p) => { for (let i = 1; i < 11; i++) { p.set(11 - i - Math.round(Math.sin(i / 11 * Math.PI) * 1.6), i, R.yew[1]); } p.line(10, 1, 1, 10, "#f6f2e8"); },
    { lines: ["A yew bow! Springy!", "Better than my old one."], hint: "A longbow of yew, pale sapwood on the back, red heartwood in the belly.", rarity: "uncommon", value: 30, stats: W({ damage: 4, reach: 7, staminaCost: 11, crit: 0.08 }), classAffinity: ["ranger"], abilities: ["aimedShot"] }, { t: 1.2 });
  arm("arrowBlunt", "Blunt arrows", 18, 5, (p) => { for (let x = 3; x < 15; x++) p.set(x, 2, R.ash[1]); p.ell(15.5, 2.5, 1.6, 1.6, sh3(R.wood)); for (const [x, y] of [[1, 0], [2, 1], [1, 4], [2, 3], [3, 1], [3, 3]]) p.set(x, y, R.fletch[1]); }, (p) => { p.line(2, 10, 9, 3, R.ash[1]); p.ell(10, 2, 1.6, 1.6, R.wood[1]); p.line(1, 8, 3, 11, R.fletch[1]); },
    { stack: 50, lines: ["Blunt arrows. For practice.", "Bonk!"], hint: "Practice arrows with wooden knobs instead of points.", value: 1, slot: null, stats: null, classAffinity: ["ranger"], ammo: "bow" }, { states: ["stack"] });
  arm("arrowFletched", "Fletched arrows", 18, 5, (p) => { for (let x = 3; x < 15; x++) p.set(x, 2, R.ash[1]); p.set(15, 1, R.steel[1]); p.set(15, 2, R.steel[0]); p.set(15, 3, R.steel[1]); p.set(16, 2, R.steel[1]); for (const [x, y] of [[1, 0], [2, 1], [1, 4], [2, 3], [3, 1], [3, 3], [0, 0], [0, 4]]) p.set(x, y, "#7aa4ea"); }, (p) => { p.line(2, 10, 10, 2, R.ash[1]); p.set(11, 1, R.steel[1]); p.line(1, 8, 3, 11, "#7aa4ea"); },
    { stack: 50, lines: ["Fletched with bluebird feathers!", "They fly straighter."], hint: "Arrows fletched with the feathers Pip finds (bluebird here; any bird's will do).", value: 2, slot: null, stats: null, classAffinity: ["ranger"], ammo: "bow" }, { states: ["stack"] });
  arm("buckler", "Buckler", 12, 9, (p) => { p.ell(6, 4.5, 5.5, 4, (dx, dy, d) => (d > 0.78 ? R.iron[2] : dx < -0.3 && dy < 0 ? R.wood[0] : R.wood[1])); for (const a of [0, 1.6, 3.2, 4.8]) p.set(6 + Math.cos(a) * 3.8, 4.5 + Math.sin(a) * 2.6, R.iron[0]); p.ell(6, 4.5, 1.6, 1.2, sh3(R.iron)); }, null,
    { lines: ["A little round shield!", "Bonk-proof."], hint: "A small round buckler, oak with an iron boss.", value: 12, rarity: "uncommon", slot: "offhand", stats: W({ armor: 1 }), classAffinity: ["warrior", "cleric"] }, { shape: "plate", t: 1.6 });
  arm("hollowRelic", "The Hollow King's crown shard", 9, 9, (p) => { p.poly([[0.5, 8], [1.5, 2], [3, 5], [4.5, 0.5], [6, 5], [7.5, 2], [8.5, 8]], (x, y) => (y > 6.4 ? R.hollow[2] : x < 4 ? R.hollow[0] : R.hollow[1])); p.ell(4.5, 6.6, 1, 0.9, R.glow[1]); p.set(4.2, 6.2, "#ffffff"); }, null,
    { lines: ["It's cold. Really cold.", "…I don't like holding it."], hint: "A shard of a dark crown, cold to the touch. It came out of the storm. (Story only: it can't be sold or lost.)", rarity: "epic", value: 0, slot: null, stats: null, quest: true, story: true, classAffinity: [] }, { shape: "plate", t: 1.4, states: [] });
  IK.batch("new-arms", ["slingshot", "woodSword", "quarterstaff", "moonDagger", "moonSword", "yewBow", "arrowBlunt", "arrowFletched", "buckler", "hollowRelic"]);

  // ================================================================ new-keys: the key family and the lock picks
  const KEYS = [
    ["keyIron", "Iron skeleton key", { bow: "round", bit: [2, 1, 3], metal: "iron", len: 12, shaft: "plain" }, "An iron skeleton key. It opens a warded lock somewhere.", 2],
    ["keyBrass", "Brass key", { bow: "trefoil", bit: [1, 3, 2, 1], metal: "brass", len: 11, shaft: "collared" }, "A brass key with a three-leaf bow.", 3],
    ["keyOrnate", "Ornate silver key", { bow: "heart", bit: [3, 1, 2], metal: "silver", len: 13, shaft: "twisted" }, "A silver key with a heart for a bow and a twisted shaft. Fancy.", 8],
    ["keyBox", "Tiny box key", { bow: "ring", bit: [1, 2], metal: "copper", len: 9, shaft: "hollow", sc: 0.7 }, "A tiny key for a jewellery box or a writing box.", 1],
    ["keyDoor", "Big door key", { bow: "oval", bit: [3, 2, 3, 1], metal: "blackIron", len: 15, shaft: "plain", sc: 1.35 }, "A big black iron door key, heavy in the hand.", 3],
  ];
  for (const [kind, name, lk, hint, value] of KEYS) {
    const sc = lk.sc || 1, len = lk.len * 0.62 * sc, w3 = len + 7 * sc + 2;
    IK.add({ kind, name, cat: "item/key", w3, h3: 9 * sc, ay: 7 * sc, draw: (p) => IK.drawKey(p, lk, 0.5, 3.5 * sc, sc), icon: { w3: 14, h3: 9, draw: (p) => IK.drawKey(p, Object.assign({}, lk, { len: Math.min(lk.len, 13) }), 0.5, 4, Math.min(1, sc)) },
      def: Object.assign({ stack: 1, lines: ["A key! What does it open?", "Jingle."], hint, key: true, keyLook: lk }, ST({ rarity: lk.metal === "silver" ? "uncommon" : "common", value })),
      model: { states: ["hung"], regionMap: { keyIron: "metal", keyBrass: "metal", keySilver: "metal", keyCopper: "metal", keyBlackIron: "metal" }, build(S, st, C, K, pc, H) {
        const Lc = V.LibChests;
        if (st === "hung") { const b = IK.boxOf(pc); K.plate(b, -1, 0.8, K.matAt(0, -2), { part: "key" }); return; }
        if (Lc && Lc.key) Lc.key(S, lk, 0, -3 * sc, 0, sc, "key"); else IK.SHAPES.flat(S, st, C, K, pc, { t: 0.9 });
      } } });
  }
  IK.add({ kind: "keyRing", name: "Key ring", cat: "item/key", w3: 15, h3: 12,
    draw: (p) => { p.ell(5, 5, 3.6, 3, (dx, dy, d) => (d < 0.55 ? null : dx < 0 && dy < 0 ? R.iron[0] : R.iron[2])); IK.drawKey(p, { bow: "round", bit: [2, 1], metal: "iron", len: 10 }, 5.5, 4, 0.75); IK.drawKey(p, { bow: "ring", bit: [3, 1], metal: "brass", len: 11 }, 4.5, 8, 0.75); },
    def: Object.assign({ stack: 1, lines: ["Jingle jangle!", "So many keys!"], hint: "An iron ring with a handful of keys on it. One of them opens… something.", key: true }, ST({ value: 4 })),
    model: { shape: "flat", t: 0.9, states: ["hung"] } });
  const PICKS = [
    ["lockpickWire", "Bent wire", 1, 0.03, 0.35, (p) => { p.line(0.5, 3, 9, 3, R.iron[1]); p.line(9, 3, 11, 1, R.iron[1]); p.line(0.5, 4, 2, 4, R.iron[2]); }, "A bit of stiff wire bent into a pick. It might work. It might snap.", 0],
    ["lockpickHairpin", "Hairpin", 2, 0.06, 0.2, (p) => { p.line(0.5, 2, 10, 2, "#4a4458"); p.line(0.5, 4, 9, 4, "#4a4458"); p.ell(0.8, 3, 0.8, 1, "#4a4458"); p.set(10.5, 1.5, "#6a6478"); }, "One of Mom's hairpins. She'll want it back. Bent just so, it picks a simple lock.", 1],
    ["lockpickSet", "Lock pick set", 3, 0.12, 0.06, (p) => { slab(p, 0.5, 1, 11, 6, R.leather); for (let i = 0; i < 4; i++) { p.rect(2 + i * 2.3, 2, 0.8, 4, R.steel[1]); p.set(2 + i * 2.3, 2, R.steel[0]); } p.rect(0.5, 3.5, 11, 0.8, R.leather[3]); }, "A proper set of picks in a leather roll. Where did these come from?!", 12],
  ];
  for (const [kind, name, tier, bonus, breaks, draw, hint, value] of PICKS) IK.add({ kind, name, cat: "item/tool", w3: 12, h3: 8, draw,
    def: Object.assign({ stack: tier === 3 ? 1 : 5, lines: tier === 3 ? ["A real lock pick set!", "Click… click… CLICK."] : ["Jiggle, jiggle…", "Locks, beware."], hint: hint + " (Lock picking: tier " + tier + ".)", pick: { tier, bonus, breaks } }, ST({ rarity: tier === 3 ? "uncommon" : "common", value, classAffinity: ["ranger"] })),
    model: { shape: "flat", t: tier === 3 ? 1.6 : 0.5, states: tier === 3 ? ["hung"] : ["stack"] } });
  IK.batch("new-keys", ["keyIron", "keyBrass", "keyOrnate", "keyBox", "keyDoor", "keyRing", "lockpickWire", "lockpickHairpin", "lockpickSet"]);
})(typeof window !== "undefined" ? window : globalThis);
