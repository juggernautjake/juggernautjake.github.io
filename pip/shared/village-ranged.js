// Bows, crossbows, slings and thrown weapons from data (gear wave G3, GEAR-CATALOGUE.md §15), and their ammunition. The
// shooting itself is bow.js, generalised: any ranged weapon in his hand aims, draws and shoots the way the bow always has
// (the mouse aims, the ring on the ground shows where it should land, a draw you can see and hear, stamina while drawing
// and holding), with this weapon's own numbers from its document (ranged: { kind, draw (s to full), range, speed,
// spread }, stats: damage, crit, staminaCost) and its own look in both styles (the props it carries: aim, carry, back,
// low; its 2D colours and kind, bow2d). The bow from the crafting bench is still exactly the bow.
//   kinds: bow (arrows; held at full draw, stamina trickles away) · crossbow (bolts; the draw is the crank: slower, and
//   at full it holds itself, no strain) · sling (stones: the shiny pebbles and lead shot; the draw is the whirl) · thrown
//   (javelins, throwing knives: the weapon is its own ammo, a few in a satchel space; they stick and wait to be fetched)
//   Ammunition by family: arrow (arrow, the fletched and blunt keepsakes, broadhead, fire, silver), bolt (bolt, heavy
//   bolt), stone (pebble, lead shot). He shoots the first of the family his satchel holds (put the ones you want first).
//   A worn quiver or pouch for the family (quiver: { ammo } on the piece: the quiver, the hip quiver, the bolt case, the
//   sling pouch) has the next one ready: the draw is a sixth quicker.
//   Village.Ranged = { AMMO, FAMILY, addWeapon(entry) → its stack (thrown) | 0, spec(key), is(key), line(doc), install(game),
//                      paintShot(set, x, y, dx, dy, look, len, sunk) }
//   game.ranged = { spec() (the weapon in his hand's, or null for the bow), props(), look2d(), ammo(family), count(),
//                   quiver(family), heldThrown() }
// Load after the item kit and the arms (index.html) and before shared/village-equip.js, which asks addWeapon.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip, INV = V.Inventory, IK = V.ItemKit, WL = V.WorldLib;
  // ---- ammunition: its family, what it adds (damage, speed, spread), how it flies and lands (look), its colours
  const AMMO = {
    arrow: { family: "arrow", look: "arrow" },
    arrowFletched: { family: "arrow", look: "arrow", spread: 0.7, col: { f: "#7aa4ea" } },
    arrowBlunt: { family: "arrow", look: "arrow", dmg: -0.5, wobble: 1.6, col: { t: "#8a5a30" } },
    arrowBroad: { family: "arrow", look: "arrow", dmg: 1, col: { t: "#eef0f6", f: "#ffffff" }, name: "Broadhead arrow", hint: "A wide steel head: it hits harder.", value: 2 },
    arrowFire: { family: "arrow", look: "arrow", dmg: 1, fire: true, col: { t: "#ff9a3c", f: "#ffd27a" }, name: "Fire arrow", hint: "Pitch-wrapped, lit as it's loosed: a trail of sparks. (Fire.)", value: 4 },
    arrowSilver: { family: "arrow", look: "arrow", dmg: 1, col: { t: "#ffffff", f: "#b8cce8" }, name: "Silver arrow", hint: "A blessed silver head: for shadows that walk. (Shadow.)", value: 6 },
    bolt: { family: "bolt", look: "bolt", name: "Crossbow bolt", hint: "A short, stout crossbow bolt with leather flights.", value: 1 },
    boltHeavy: { family: "bolt", look: "bolt", dmg: 1, speed: 0.92, col: { t: "#5a5c6a" }, name: "Heavy bolt", hint: "An iron-headed bolt: slower, and it lands like a hammer.", value: 3 },
    pebble: { family: "stone", look: "stone" },
    leadShot: { family: "stone", look: "stone", dmg: 1, col: { s: "#6a6e7c" }, name: "Lead shot", hint: "Sling shot cast from lead: small, heavy and true.", value: 2 },
  };
  const FAMILY = { arrow: ["arrow", "arrowFletched", "arrowBroad", "arrowFire", "arrowSilver", "arrowBlunt"], bolt: ["bolt", "boltHeavy"], stone: ["pebble", "leadShot"] };
  const FAMILY_NAME = { arrow: ["arrow", "arrows"], bolt: ["bolt", "bolts"], stone: ["stone", "stones"] };
  // ---- the new ammunition as satchel things (the item kit: one drawing, both styles, the icon, the model)
  const pen = { ash: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"], oak: ["#d8a46c", "#b07a46", "#82542e", "#523218"], steel: ["#eef0f6", "#c4c8d4", "#8c92a4", "#5e6476"], iron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"], lead: ["#9aa0ae", "#787e8e", "#5a5e6c", "#3c3e4a"], fire: ["#ffe08a", "#ff9a3c", "#c85a20", "#7a2a10"], silver: ["#ffffff", "#d8dce8", "#9aa0b8", "#5e6480"], leather: ["#c08458", "#9a6038", "#704024", "#4a2816"] };
  const shaft = (p, x0, x1, y, H) => { for (let x = x0; x < x1; x++) p.set(x, y, H[1]); };
  const ICONS = {
    arrowBroad: [18, 5, (p) => { shaft(p, 3, 14, 2, pen.ash); p.poly([[14, 0], [17.5, 2.5], [14, 5]], (x, y) => (y < 2.4 ? pen.steel[0] : pen.steel[2])); for (const [x, y] of [[1, 0], [2, 1], [1, 4], [2, 3], [3, 1], [3, 3]]) p.set(x, y, "#ffffff"); }],
    arrowFire: [18, 5, (p) => { shaft(p, 3, 14, 2, pen.ash); p.ell(14.5, 2.5, 1.8, 1.4, (dx, dy, d) => (d > 0.6 ? pen.fire[2] : pen.fire[1])); p.set(16, 2, pen.fire[0]); p.set(17, 2, pen.fire[0]); for (const [x, y] of [[1, 0], [2, 1], [1, 4], [2, 3]]) p.set(x, y, pen.fire[0]); }],
    arrowSilver: [18, 5, (p) => { shaft(p, 3, 15, 2, pen.ash); p.set(15, 1, pen.silver[1]); p.set(15, 2, pen.silver[0]); p.set(15, 3, pen.silver[1]); p.set(16, 2, pen.silver[0]); for (const [x, y] of [[1, 0], [2, 1], [1, 4], [2, 3], [3, 1], [3, 3]]) p.set(x, y, "#b8cce8"); }],
    bolt: [12, 5, (p) => { shaft(p, 2, 10, 2, pen.oak); p.set(10, 1, pen.iron[1]); p.set(10, 2, pen.iron[0]); p.set(10, 3, pen.iron[1]); p.set(11, 2, pen.iron[1]); for (const [x, y] of [[1, 1], [2, 1], [1, 3], [2, 3]]) p.set(x, y, pen.leather[1]); }],
    boltHeavy: [13, 5, (p) => { shaft(p, 2, 10, 2, pen.oak); p.rect(10, 1, 2, 3, pen.iron[2]); p.set(12, 2, pen.iron[1]); p.set(10, 1, pen.iron[1]); for (const [x, y] of [[1, 1], [2, 1], [1, 3], [2, 3]]) p.set(x, y, pen.leather[2]); }],
    leadShot: [5, 4, (p) => { p.ell(2.5, 2, 2, 1.6, (dx, dy, d) => (dx < -0.2 && dy < 0 ? pen.lead[0] : d > 0.7 ? pen.lead[2] : pen.lead[1])); }],
  };
  function addAmmoItems() {
    if (!IK?.add || !INV?.ITEMS) return 0;
    let n = 0;
    for (const [kind, a] of Object.entries(AMMO)) {
      if (!a.name || INV.ITEMS[kind]) continue;
      const [w3, h3, draw] = ICONS[kind];
      try {
        IK.add({ kind, name: a.name, cat: "item/weapon", w3, h3, draw, icon: null,
          def: Object.assign({ stack: a.family === "stone" ? 30 : 40, lines: [a.family === "bolt" ? "Bolts for a crossbow." : a.family === "stone" ? "Good sling shot." : "Pointy end goes that way."], hint: a.hint }, IK.ST ? IK.ST({ rarity: a.value > 3 ? "uncommon" : "common", value: a.value, slot: null }) : {}, { ammo: a.family, stats: null, classAffinity: ["ranger"] }),
          model: { shape: "flat", t: 1.2, states: ["stack"] } });
        n++;
      } catch (e) { try { console.warn("ranged: " + kind + ": " + e.message); } catch { /* */ } }
      if (INV.STACK) INV.STACK[kind] = INV.ITEMS[kind]?.stack ?? 40;
    }
    return n;
  }

  // ============================================================================================== the weapons
  const SPECS = new Map();   // key → spec
  // (the W4 keepsakes from before G3: the yew longbow draws slower and harder; the slingshot is quick and light)
  const KEEPSAKE = { yewBow: { kind: "bow", draw: 1.35, range: 190, speed: 240, spread: 13 }, slingshot: { kind: "sling", draw: 0.6, range: 120, speed: 200, spread: 18 } };
  const REF = { bow: 11, crossbow: 18, sling: 10, thrown: 16 };   // (the stamina a draw costs, as the bow's own: × staminaCost / REF)
  function addWeapon(e) {
    const d = e.doc, r = d.ranged ?? KEEPSAKE[d.id] ?? (d.ammo ? { kind: /bow/i.test(d.id) ? "bow" : "sling", draw: 1.1, range: 150, speed: 210, spread: 16 } : null); if (!r) return 0;
    const key = e.key ?? e.id, s = e.stats ?? {};
    const family = r.kind === "thrown" ? "self" : d.ammo === "pebble" || d.ammo === "stone" ? "stone" : d.ammo === "bolt" ? "bolt" : "arrow";
    const base = e.tierOf ?? d.id;
    // (its own props where it has them; the yew bow has only its carry, so it aims with the bow's own shapes in its colours)
    const has = (n) => Boolean(d.props3d?.[n]);
    const props = r.kind === "thrown" || !d.props3d ? null : { aim: has(base + "Aim") ? base + "Aim" : "bowAim", carry: has(base + "Carry") ? base + "Carry" : d.heldProp ?? "bowCarry", back: has(base + "Back") ? base + "Back" : "bowBack", low: has(base + "Low") ? base + "Low" : "bowLow" };
    // (a weapon drawn as itself in his hand while he aims, a javelin, the slingshot: no bow props at all)
    const inHand = !props && Boolean(d.weapon3d);
    const spec = { key, id: base, name: e.name ?? d.name, kind: r.kind, family, draw: r.draw ?? 1.1, range: r.range ?? 150, speed: r.speed ?? 210, spread: r.spread ?? 16,
      damage: s.damage || 3, crit: s.crit ?? 0, staminaCost: s.staminaCost || REF[r.kind] || 11, props, inHand, kind3d: e.kind ?? d.weapon3d?.kind ?? base, look2d: d.bow2d ?? (r.kind === "bow" && d.held2d?.pal?.w ? { kind: "bow", w: d.held2d.pal.w, d: d.held2d.pal.d ?? d.held2d.pal.w, s: d.held2d.pal.s ?? "#f6f2e8" } : null), twoHanded: d.twoHanded !== false, stack: r.stack ?? 0,
      look: r.kind === "thrown" ? (/knife/i.test(d.id) ? "knife" : "javelin") : null };
    SPECS.set(key, spec);
    const A = V.Arms; if (A?.WEAPONS) A.WEAPONS[key] = { name: spec.name, data: true, ranged: true, twoHanded: spec.twoHanded };
    return r.kind === "thrown" ? spec.stack || 1 : 0;
  }
  const line = (d) => (d.ranged?.kind === "crossbow" ? "Click-clack, loaded!" : d.ranged?.kind === "sling" ? "Whirl, whirl… ping!" : d.ranged?.kind === "thrown" ? "Catch! …no, don't." : "Ready, aim…");

  // ============================================================================================== the shot painter
  // a projectile in flight or stuck, in either style: set(x, y, colour) puts a pixel; (x, y) its point, (dx, dy) its
  // direction on screen; look: arrow | bolt | stone | javelin | knife; col: colours (t tip, f fletching, a shaft, s stone)
  function paintShot(set, x, y, dx, dy, look = "arrow", len = 7, sunk = 0, col = null) {
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, R = Math.round;
    if (look === "stone") { const c = col?.s ?? "#a8b4d8"; set(R(x), R(y), c); set(R(x) + 1, R(y), c); set(R(x), R(y) + 1, "#7c7884"); set(R(x) + 1, R(y) + 1, "#7c7884"); return; }
    const n = look === "bolt" ? Math.max(3, R(len * 0.65)) : look === "javelin" ? R(len * 1.5) : look === "knife" ? Math.max(3, R(len * 0.5)) : len;
    for (let i = sunk; i < n; i++) {
      const X = R(x - ux * i), Y = R(y - uy * i);
      const tip = look === "knife" ? i < n - 1 : i < (look === "javelin" ? 2 : 1), fl = look === "javelin" || look === "knife" ? false : i > n - 3;
      set(X, Y, tip ? (col?.t ?? (look === "knife" ? "#e4e8f0" : "#d8dce8")) : fl ? (col?.f ?? (look === "bolt" ? "#9a6038" : "#ff7a7a")) : look === "knife" ? "#4a2816" : (col?.a ?? (look === "bolt" ? "#8a5a30" : "#b47c46")));
      if (fl) set(X + R(uy), Y - R(ux), col?.f ?? (look === "bolt" ? "#9a6038" : "#ff7a7a"));
    }
  }

  // ============================================================================================== in the game
  function install(game) {
    const { inv, pc } = game, arms = () => game.arms;
    const count = (kind) => inv.slots.reduce((n, s) => n + (s?.kind === kind ? s.n : 0), 0);
    const G = {};
    // the spec of the ranged weapon in his hand (null: the bow, or nothing ranged)
    G.spec = () => { const k = arms()?.hand; return k && SPECS.get(k) ? SPECS.get(k) : null; };
    G.specOf = (k) => SPECS.get(k) ?? null;
    G.is = (k) => SPECS.has(k);
    // the ammo it would shoot next: the first kind of its family in the satchel (a thrown weapon: itself)
    G.ammo = (sp = G.spec()) => {
      if (sp?.family === "self") return count(sp.key) ? sp.key : null;
      const fam = FAMILY[sp?.family ?? "arrow"] ?? FAMILY.arrow;
      const s = inv.slots.find((q) => q && fam.includes(q.kind) && q.n > 0); return s?.kind ?? null;
    };
    G.count = (sp = G.spec()) => (sp?.family === "self" ? count(sp.key) : (FAMILY[sp?.family ?? "arrow"] ?? FAMILY.arrow).reduce((n, k) => n + count(k), 0));
    G.family = (sp = G.spec()) => sp?.family ?? "arrow";
    G.familyName = (sp = G.spec(), n = 2) => (sp?.family === "self" ? (n === 1 ? sp.name.toLowerCase() : sp.name.toLowerCase()) : (FAMILY_NAME[sp?.family ?? "arrow"] ?? FAMILY_NAME.arrow)[n === 1 ? 0 : 1]);
    // a worn quiver or pouch for this family
    G.quiver = (fam = G.family()) => { const W = game.wardrobe?.worn ?? {}; for (const k of Object.values(W)) { const d = V.GearKit?.docOf?.(k); if (d?.quiver?.ammo === fam) return k; } return null; };
    // what the rig draws for it: its own props in place of the bow's (aim, carry, back, low); the one on his back too
    G.props = () => {
      const A = arms(); if (!A) return null;
      const sp = SPECS.get(A.hand) ?? (A.hand ? null : SPECS.get(A.back)); if (!sp?.props) return null;
      return { bowAim: sp.props.aim, bowCarry: sp.props.carry, bowBack: sp.props.back, bowLow: sp.props.low };
    };
    // its 2D look (pip-art's bow, recoloured, or a crossbow or a sling)
    G.look2d = () => { const A = arms(); const sp = SPECS.get(A?.hand) ?? (A?.hand ? null : SPECS.get(A?.back)); return sp?.look2d ?? null; };
    G.heldThrown = () => { const sp = G.spec(); return sp?.kind === "thrown" ? sp : null; };
    G.AMMO = AMMO;
    game.ranged = G;
    return G;
  }

  const nAmmo = addAmmoItems();
  V.Ranged = { AMMO, FAMILY, FAMILY_NAME, SPECS, addWeapon, spec: (k) => SPECS.get(k) ?? null, is: (k) => SPECS.has(k), line, install, paintShot, ammoItems: nAmmo };
})(typeof window !== "undefined" ? window : globalThis);
