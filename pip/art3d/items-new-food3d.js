// Asset wave W4, batches new-food-a / new-food-b — the NEW foods and drinks (CATALOGUE B.10 "New items", 35): cornbread,
// biscuits, griddle cakes, a ham slice, sausage, bacon, roast chicken, stew, porridge, apple butter, peach preserves,
// strawberries, blackberries, plums, a peach, cherries, a pumpkin, a squash, beans, peas, a cabbage, a sweet potato, maple
// sugar candy, a peppermint stick, rock candy, ginger snaps, molasses cookies, lemonade, a jug of cider, buttermilk,
// coffee, tea, cocoa, honey cake, a gingerbread man. Each one is a real satchel thing (Village.Inventory.ITEMS with the
// stats standard; eaten or drunk with the game's own animations), drawn once with the world library's pen in both styles
// (ground, satchel icon, held), with a placeable model (art3d/items-kit3d.js). The early game's rule (the owner): good,
// not crazy — a snack heals 4–12, a meal 14–22. Nothing in normal play hands them out yet: the dev console spawns them
// ("spawn cornbread"), the map editor places them.
// Also IK.D: the little drawing helpers the W4 item files share (fruit, jar, crock, bottle, jug, bowl, cup, plate, sack).
(function (root) {
  "use strict";
  const V = root.Village || {}, IK = V.ItemKit, WL = V.WorldLib;
  if (!IK || !WL || !WL.kit) { console.warn("items-new-food3d: needs art3d/items-kit3d.js"); return; }
  const { sh3, sh4, slab } = WL.kit;
  // ---- ramps [light, base, shadow, deep]
  const RP = {
    crust: ["#f0c080", "#d0904c", "#9a6430", "#6a4020"], corn: ["#ffe890", "#f2c650", "#c8962c", "#8a6420"], bisc: ["#fbe2b0", "#e8bc78", "#c08a4c", "#8a5a2c"],
    ham: ["#f8b0a6", "#e2807a", "#b65a5e", "#7c363e"], fat: ["#fff4ec", "#f6e2d6", "#dcc0b4", "#a88a80"], saus: ["#d88a5c", "#b05e38", "#7e3e24", "#4e2414"],
    chick: ["#f6c070", "#d8903c", "#a8622a", "#6e3a18"], stew: ["#f2b674", "#d48c4c", "#aa6632", "#76441e"], porr: ["#fff4da", "#ecdab2", "#ceb688", "#9c8662"],
    ware: ["#f0e4cc", "#d8c4a0", "#b09a74", "#7a6a4c"], china: ["#ffffff", "#eef2f8", "#c8d0e0", "#8a96b0"], cobalt: ["#8eb0e8", "#4a6ab8", "#34508e", "#22365e"],
    appbut: ["#c8844a", "#9a5a2a", "#6e3a1a", "#46240e"], peach: ["#ffd09a", "#f4a868", "#d07c44", "#94522c"], straw: ["#ff8a8a", "#e03a3a", "#a82030", "#6a1424"],
    blackb: ["#7a6a9a", "#4a3a6a", "#2e2448", "#1a1430"], plum: ["#c08ad0", "#8a4aa0", "#5e2e78", "#3a1a50"], cherry: ["#ff7a7a", "#d02838", "#9a1828", "#600e1a"],
    pumpkin: ["#ffc070", "#f08a30", "#c0601c", "#803a10"], squash: ["#fff0a0", "#f0d050", "#c8a030", "#8a6a1c"], beans: ["#d89a6a", "#a8643c", "#784024", "#4c2614"],
    peas: ["#c8f08a", "#86c056", "#5c9a44", "#3a6c38"], cabbage: ["#e0f4c0", "#a8d880", "#78b058", "#4a8040"], sweetp: ["#f0a080", "#c86a50", "#944434", "#5e2a20"],
    maple: ["#fff0c0", "#f2c878", "#d09a48", "#9a6a2a"], mint: ["#ffffff", "#f2f0f0", "#d8d4d8", "#a8a0a8"], rock: ["#ffffff", "#e8f4ff", "#b8d8f0", "#88a8c8"],
    ginger: ["#e8a868", "#c87c3c", "#9a5424", "#663414"], molas: ["#b8805a", "#8a5432", "#5e341c", "#3c1e10"], lemon: ["#fffbd0", "#fff0a0", "#e8d060", "#b8a040"],
    glass: ["#f4fcff", "#cfe6f2", "#9cc0d4", "#6a8ca2"], crock: ["#f6ecd6", "#ddcca6", "#b49e76", "#7c6a4c"], milk: ["#ffffff", "#f8f6f0", "#e0dcd0", "#b0aa9c"],
    coffee: ["#94603e", "#64402a", "#46291a", "#2c1810"], tea: ["#dc9e5c", "#b4743c", "#88522a", "#5c341c"], cocoa: ["#b07850", "#80502e", "#5a3420", "#3a2012"],
    gw: ["#b8d4f4", "#5a80c0", "#3a5a98", "#24386a"], honey: ["#ffe08a", "#f2b840", "#c88a24", "#8a5a18"], leaf: ["#b6e07a", "#86c056", "#5c9a44", "#3a6c38"],
    gingham: ["#ffffff", "#d84a4a", "#a83030", "#6a1e1e"], tin: ["#eef2f6", "#c2ccd6", "#8c98a6", "#5c6674"], wood: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"],
    cream: ["#fffaf0", "#f6ead2", "#dcc8a4", "#a8946e"], plate: ["#ffffff", "#f2f4f8", "#cdd4e0", "#8a94a8"], stem: ["#a07850", "#6b4426", "#4a2c18", "#2e1a0c"],
  };
  // ---- the shared drawing helpers (pen p from WL.kit, 3D world px; the 2D style lands them on its grid)
  const D = IK.D = {
    RP,
    fruit(p, cx, cy, rx, ry, R, o = {}) { p.ell(cx, cy, rx, ry, sh4(R)); if (o.hi !== false) p.set(cx - rx * 0.45, cy - ry * 0.45, R[0]); if (o.stem) p.rect(cx, cy - ry - 1.4, 1, 2, RP.stem[1]); if (o.leaf) { p.rect(cx + 1, cy - ry - 1.4, 2, 1, RP.leaf[1]); p.set(cx + 2, cy - ry - 0.4, RP.leaf[2]); } },
    // a glass jar: the contents in the glass, a glint, a cap ("gingham", "tin", "wax", "cork"), a paper label
    jar(p, x, y, w, h, C, cap = "tin", label = null) {
      p.rect(x, y + 3, w, h - 3, C[1]); p.rect(x, y + 3, 1, h - 3, C[0]); p.rect(x + w - 1, y + 3, 1, h - 3, C[2]); p.rect(x + 1, y + h - 1, w - 1, 1, C[2]);
      p.set(x + 1, y + 4, "#ffffff"); p.set(x + 1, y + 5, RP.glass[1]);
      if (label) { p.rect(x + 1, y + 5.5, w - 2, 2.5, label); p.rect(x + 2, y + 6.5, w - 4, 1, "#8a7a5a"); }
      if (cap === "gingham") { p.rect(x - 0.5, y, w + 1, 3, "#ffffff"); for (let i = 0; i < w + 1; i += 2) p.set(x - 0.5 + i, y + 1, RP.gingham[1]); p.set(x, y, RP.gingham[1]); p.rect(x, y + 2, w, 1, "#a07a3a"); }
      else if (cap === "wax") { p.rect(x, y + 1, w, 2, "#e8e0c8"); p.rect(x, y + 1, w, 1, "#fffaf0"); }
      else if (cap === "cork") { p.rect(x + 1.5, y, w - 3, 3, RP.wood[1]); p.rect(x + 1.5, y, w - 3, 1, RP.wood[0]); }
      else { p.rect(x, y + 1, w, 2, RP.tin[1]); p.rect(x, y + 1, w, 1, RP.tin[0]); p.set(x + w - 1, y + 2, RP.tin[2]); }
    },
    // a stoneware crock (a band of cobalt round its shoulder) or a jug (a narrow neck, a handle)
    crock(p, x, y, w, h, R = RP.crock, band = RP.cobalt[1]) { slab(p, x, y + 1, w, h - 1, R); p.rect(x, y, w, 1, R[2]); p.rect(x + 1, y + 2, w - 2, 1, band); },
    jug(p, x, y, w, h, R = RP.crock, top = RP.appbut[1]) { p.ell(x + w / 2, y + h * 0.62, w / 2, h * 0.4, sh4(R)); p.rect(x + w / 2 - 1.5, y + 1, 3, h * 0.3, top); p.rect(x + w / 2 - 1.5, y + 1, 1, h * 0.3, R[0]); p.rect(x + w / 2 - 1, y, 2, 1, RP.wood[1]); p.ell(x + w * 0.5, y + h * 0.42, w * 0.45, 1.2, top); p.line(x + w - 1, y + h * 0.3, x + w + 1, y + h * 0.5, R[2]); p.line(x + w + 1, y + h * 0.5, x + w - 0.5, y + h * 0.7, R[2]); },
    bottle(p, x, y, w, h, C, R = RP.glass) { p.rect(x, y + 4, w, h - 4, C[1]); p.rect(x, y + 4, 1, h - 4, C[0]); p.rect(x + w - 1, y + 4, 1, h - 4, C[2]); p.rect(x + w / 2 - 1, y + 1, 2, 3, R[1]); p.set(x + w / 2 - 1, y + 2, "#ffffff"); p.rect(x + w / 2 - 1, y, 2, 1, RP.wood[1]); p.rect(x + 1, y + h - 1, w - 1, 1, C[2]); p.set(x + 1, y + 5, "#ffffff"); },
    // a bowl seen from the game's camera: the rim's ellipse with what's in it, the body below
    bowl(p, cx, y, rx, B, C, o = {}) {
      const ry = rx * 0.42, h = o.h ?? rx * 0.6;
      p.poly([[cx - rx, y + ry], [cx + rx, y + ry], [cx + rx * 0.7, y + ry + h], [cx - rx * 0.7, y + ry + h]], (x) => (x < cx - rx * 0.3 ? B[0] : x > cx + rx * 0.4 ? B[2] : B[1]));
      if (o.band) p.rect(cx - rx * 0.85, y + ry + h * 0.35, rx * 1.7, 1, o.band);
      p.ell(cx, y + ry, rx, ry, B[1]); p.ell(cx, y + ry + 0.2, rx - 1, ry - 0.8, C ? (dx, dy) => (dx < -0.3 && dy < 0 ? C[0] : dy > 0.3 ? C[2] : C[1]) : B[2]);
    },
    // a cup (and its saucer): what's in it seen in the rim, a loop handle on the right
    cup(p, cx, y, r, B, C, o = {}) {
      if (o.saucer) p.ell(cx, y + r * 1.9, r * 1.7, r * 0.55, sh3(B));
      const h = o.h ?? r * 1.4;
      p.rect(cx - r, y + r * 0.4, r * 2, h, B[1]); p.rect(cx - r, y + r * 0.4, 1, h, B[0]); p.rect(cx + r - 1, y + r * 0.4, 1, h, B[2]); p.rect(cx - r + 1, y + r * 0.4 + h - 1, r * 2 - 1, 1, B[2]);
      if (o.band) p.rect(cx - r, y + r * 0.4 + 1, r * 2, 1, o.band);
      p.ell(cx + r + 0.8, y + r * 0.4 + h * 0.45, 1.4, h * 0.3, (dx, dy, d) => (d > 0.3 ? B[2] : null));
      p.ell(cx, y + r * 0.4, r, r * 0.45, B[0]); p.ell(cx, y + r * 0.45, r - 1, r * 0.3, C ? C[1] : B[2]);
    },
    plate(p, cx, cy, rx, R = RP.plate) { p.ell(cx, cy, rx, rx * 0.42, (dx, dy, d) => (d > 0.6 ? (dy < 0 ? R[0] : R[2]) : R[1])); },
    sack(p, x, y, w, h, R, o = {}) {
      p.ell(x + w / 2, y + h * 0.6, w / 2, h * 0.42, sh4(R)); p.rect(x + w / 2 - w * 0.22, y + 1, w * 0.44, h * 0.25, R[1]); p.rect(x + w / 2 - w * 0.22, y + 1, 1, h * 0.25, R[0]);
      p.rect(x + w / 2 - w * 0.28, y + h * 0.22, w * 0.56, 1, o.tie ?? "#8a6a3a"); if (o.print) o.print(p, x + w / 2, y + h * 0.62);
      if (o.spill) p.ell(x + w / 2, y + 1, w * 0.2, 1, o.spill);
    },
    steam: null,
  };
  const F = (anim, heal, more) => Object.assign({ anim, heal }, more || {});
  const food = (kind, name, w3, h3, draw, f, lines, hint, o = {}) => IK.add({ kind, name, cat: "item/food", w3, h3, draw: (p, st, two) => draw(p, st, two), icon: o.icon, held: o.held,
    def: Object.assign({ stack: o.stack ?? 10, food: f, lines, hint, eatAs: o.eatAs ?? (f.anim === "eatFruit" ? "appleSlice" : "cookie") }, IK.ST({ rarity: o.rarity ?? "common", value: o.value ?? 2, classAffinity: o.cls ?? [] })),
    model: Object.assign({ shape: "flat", t: 2, states: ["stack"] }, o.model || {}) });
  const drink = (kind, name, w3, h3, draw, heal, stamina, dk, lines, hint, o = {}) => food(kind, name, w3, h3, draw, F("drink", heal, { stamina, drink: dk }), lines, hint, Object.assign({ stack: 5, model: { shape: "upright", states: ["stack"] } }, o));

  // ================================================================ new-food-a: baked, meat, the pot, preserves, fruit
  food("cornbread", "Cornbread", 12, 8, (p) => { slab(p, 0.5, 1, 11, 6, RP.corn); for (const [x, y] of [[3, 3], [6, 2.5], [8, 4]]) p.set(x, y, RP.corn[2]); p.rect(0.5, 1, 11, 1, RP.crust[1]); p.rect(11, 1, 1, 6, RP.crust[2]); }, F("eatFruit", 10, { stamina: 15 }), ["Cornbread! Crumbly!", "Mom's cornbread, still warm."], "A square of golden cornbread from the skillet.", { eatAs: "jamBread" });
  food("biscuits", "Biscuits", 13, 8, (p) => { for (const [x, y] of [[3.5, 4.5], [9, 4.5], [6.2, 2.6]]) { p.ell(x, y, 3.2, 2.4, sh4(RP.bisc)); p.rect(x - 2, y - 1.4, 3, 1, RP.bisc[0]); } }, F("eatFruit", 8, { stamina: 12 }), ["Fluffy biscuits!", "Butter. I need butter."], "Three buttermilk biscuits, tall and flaky.", { eatAs: "jamBread" });
  food("griddleCakes", "Griddle cakes", 12, 9, (p) => { D.plate(p, 6, 6, 5.6); for (let i = 0; i < 3; i++) p.ell(6, 5 - i * 1.2, 4, 1.6, i === 2 ? sh3(RP.bisc) : RP.bisc[2]); p.ell(6, 2.4, 2, 0.8, RP.honey[1]); p.set(6, 1.6, RP.butter ?? "#fff6b0"); }, F("eatPie", 12, { sugar: 15 }), ["A stack of griddle cakes!", "Syrup! Syrup everywhere!"], "A stack of griddle cakes with sorghum syrup.", { model: { shape: "flat", t: 3, states: ["stack"] } });
  food("hamSlice", "Slice of ham", 12, 8, (p) => { p.ell(6, 4, 5.4, 3, (dx, dy, d) => (d > 0.72 ? (dy > 0 ? RP.fat[2] : RP.fat[0]) : dx < -0.3 && dy < 0 ? RP.ham[0] : dy > 0.4 ? RP.ham[2] : RP.ham[1])); p.ell(8, 3.5, 1, 0.8, RP.fat[1]); }, F("eatLeg", 16, { flex: false }), ["Ham!", "Smoky and salty."], "A thick slice of smoked ham.", { value: 3, model: { shape: "flat", t: 1.2, states: ["stack"] } });
  food("sausage", "Sausage", 13, 6, (p) => { for (const [x, y] of [[3.5, 3], [9.5, 3]]) { p.ell(x, y, 3.2, 1.8, sh4(RP.saus)); p.set(x - 1, y - 1, RP.ham[0]); } p.rect(6.6, 2.6, 0.8, 0.8, RP.saus[3]); }, F("eatLeg", 12), ["Sizzling sausage!", "Two links! One for now, one for… also now."], "A pair of farm sausage links.", { value: 2, model: { shape: "flat", t: 2.4 } });
  food("bacon", "Bacon", 12, 6, (p) => { for (const [y, o] of [[1, 0], [3.2, 1]]) for (let x = 0; x < 11; x++) { const yy = y + Math.sin((x + o) * 0.9) * 0.6; p.set(x + 0.5, yy, x % 3 === 1 ? RP.fat[1] : RP.ham[2]); p.set(x + 0.5, yy + 1, x % 3 === 1 ? RP.fat[2] : RP.saus[1]); } }, F("eatLeg", 8, { stamina: 10 }), ["BACON.", "Crispy!"], "Two crispy rashers of bacon.", { model: { shape: "flat", t: 0.8 } });
  food("roastChicken", "Roast chicken", 15, 11, (p) => { D.plate(p, 7.5, 8.2, 7); p.ell(7.5, 5.4, 5, 3.6, sh4(RP.chick)); for (const s of [-1, 1]) { p.ell(7.5 + s * 4.6, 7, 1.8, 1.4, sh3(RP.chick)); p.rect(7.5 + s * 6, 7.4, 1, 1, RP.fat[0]); } p.set(5.5, 3.6, RP.chick[0]); }, F("eatLeg", 22, { flex: true }), ["A whole roast chicken?!", "Sunday dinner!"], "A golden roast chicken on Mom's platter. That's dinner for everybody.", { stack: 1, value: 8, rarity: "uncommon", model: { shape: "flat", t: 4 } });
  food("stewBowl", "Bowl of stew", 12, 9, (p) => { D.bowl(p, 6, 1, 5.5, RP.ware, RP.stew, { band: RP.cobalt[1] }); for (const [x, y] of [[4, 2.6], [7, 3], [8, 2]]) p.set(x, y, x === 7 ? RP.peas[1] : RP.pumpkin[1]); }, F("eatPie", 18, { stamina: 15 }), ["Mom's beef stew!", "Carrots, potatoes… a whole garden in a bowl."], "A bowl of Mom's stew, thick with potatoes and carrots.", { stack: 3, value: 4, model: { shape: "upright", states: ["stack"] } });
  food("porridgeBowl", "Bowl of porridge", 12, 9, (p) => { D.bowl(p, 6, 1, 5.5, RP.ware, RP.porr, { band: RP.cobalt[1] }); p.ell(6.5, 2.4, 1.3, 0.6, RP.honey[1]); }, F("eatPie", 12, { stamina: 20 }), ["Porridge. Warm and gloopy.", "Honey on top!"], "Oat porridge with a spoon of honey.", { stack: 3, value: 2, model: { shape: "upright", states: ["stack"] } });
  food("appleButter", "Apple butter", 8, 12, (p) => D.jar(p, 1, 0.5, 6, 11, RP.appbut, "gingham", "#f2e6c4"), F("eatFruit", 8, { sugar: 15 }), ["Apple butter! Spicy-sweet.", "Cinnamon!"], "A jar of dark, spiced apple butter.", { eatAs: "jamBread", value: 3, model: { shape: "upright", states: ["stack"] } });
  food("peachPreserves", "Peach preserves", 8, 12, (p) => D.jar(p, 1, 0.5, 6, 11, RP.peach, "wax", "#f2e6c4"), F("eatFruit", 8, { sugar: 18 }), ["Peaches! In summer's own syrup.", "Golden and sticky."], "Peach preserves under a seal of wax.", { eatAs: "jamBread", value: 3, model: { shape: "upright", states: ["stack"] } });
  food("strawberries", "Strawberries", 11, 8, (p) => { for (const [x, y] of [[3, 4.5], [7.5, 4.8], [5.4, 2.8]]) { p.poly([[x - 2, y - 1], [x + 2, y - 1], [x, y + 2.4]], (xx, yy) => (yy < y ? RP.straw[0] : xx > x ? RP.straw[2] : RP.straw[1])); p.rect(x - 1.2, y - 1.8, 2.4, 1, RP.leaf[1]); p.set(x - 0.5, y, RP.corn[0]); } }, F("eatFruit", 5, { stamina: 15 }), ["Strawberries!", "The juiciest ones are always on the bottom."], "A handful of wild strawberries.", { stack: 20, value: 1, model: { shape: "flat", t: 2 } });
  food("blackberries", "Blackberries", 11, 7, (p) => { for (const [x, y] of [[3, 4], [6, 4.4], [8.5, 3.6], [4.6, 2.2], [7.2, 2]]) { p.ell(x, y, 1.6, 1.5, sh3(RP.blackb)); p.set(x - 0.5, y - 0.5, RP.blackb[0]); } }, F("eatFruit", 5, { stamina: 12 }), ["Blackberries! Purple fingers!", "Ow, thorns. Worth it."], "Blackberries from the hedge by the road.", { stack: 20, value: 1, model: { shape: "flat", t: 2 } });
  food("plums", "Plums", 11, 8, (p) => { D.fruit(p, 3.6, 4.6, 3, 2.9, RP.plum, { stem: true }); D.fruit(p, 7.6, 5, 3, 2.9, RP.plum); }, F("eatFruit", 6, { stamina: 18 }), ["Plums! Sweet and a little sour.", "Watch the pit!"], "Two ripe purple plums.", { stack: 20, value: 1, model: { shape: "round", states: ["stack"] } });
  food("peach", "Peach", 9, 9, (p) => { D.fruit(p, 4.5, 5, 3.6, 3.4, RP.peach, { stem: true, leaf: true }); p.ell(5.6, 5.4, 1.6, 1.8, "#e8805a"); p.line(4.5, 2.2, 4.5, 7.6, RP.peach[2]); }, F("eatFruit", 7, { stamina: 22 }), ["A peach! Fuzzy!", "Juice down my chin!"], "A ripe, fuzzy peach.", { stack: 20, value: 1, model: { shape: "round", states: ["stack"] } });
  food("cherries", "Cherries", 10, 9, (p) => { p.line(5, 1, 2.6, 5.5, RP.leaf[2]); p.line(5, 1, 7.4, 5.8, RP.leaf[2]); p.rect(5, 0.5, 2, 1, RP.leaf[1]); D.fruit(p, 2.6, 6.6, 2, 1.9, RP.cherry); D.fruit(p, 7.4, 6.8, 2, 1.9, RP.cherry); }, F("eatFruit", 4, { stamina: 12 }), ["Cherries! Two on one stem!", "Pit-tooey!"], "A pair of red cherries on one stem.", { stack: 20, value: 1, model: { shape: "flat", t: 2.4 } });
  food("pumpkin", "Pumpkin", 14, 11, (p) => { for (const [x, r] of [[3.6, 3.2], [10.4, 3.2], [5.4, 3.6], [8.6, 3.6], [7, 3.9]]) p.ell(x, 6.4, r, 4.2, sh4(RP.pumpkin)); for (const x of [5, 9]) p.line(x, 3, x, 9.8, RP.pumpkin[2]); p.rect(6.4, 0.6, 1.4, 2.4, RP.stem[1]); p.set(6.4, 0.6, RP.stem[0]); }, F("eatPie", 6, { stamina: 10 }), ["A whole pumpkin! Heavy!", "Pie. This is going to be pie."], "A round orange pumpkin. Mom can make pie… if you ask nicely.", { stack: 1, value: 3, model: { shape: "round", states: ["stack"] } });
  IK.batch("new-food-a", ["cornbread", "biscuits", "griddleCakes", "hamSlice", "sausage", "bacon", "roastChicken", "stewBowl", "porridgeBowl", "appleButter", "peachPreserves", "strawberries", "blackberries", "plums", "peach", "cherries", "pumpkin"]);

  // ================================================================ new-food-b: garden, sweets, drinks
  food("squash", "Squash", 13, 7, (p) => { p.ell(7.8, 4, 4.6, 2.6, sh4(RP.squash)); p.ell(3, 4.4, 2.6, 1.6, sh3(RP.squash)); p.rect(11.6, 3.4, 1.4, 1, RP.stem[1]); for (const [x, y] of [[6, 3], [9, 4.2]]) p.set(x, y, RP.squash[2]); }, F("eatPie", 5, { stamina: 10 }), ["A crookneck squash.", "Mom fries these."], "A yellow crookneck squash from the garden.", { stack: 10, value: 1, model: { shape: "round", states: ["stack"] } });
  food("beansBowl", "Bowl of beans", 12, 9, (p) => { D.bowl(p, 6, 1, 5.5, RP.ware, RP.beans, { band: RP.cobalt[1] }); for (const [x, y] of [[4, 2.2], [6, 3], [8, 2.4], [5, 1.8]]) p.set(x, y, RP.beans[0]); }, F("eatPie", 14, { stamina: 12 }), ["Beans, beans…", "Molasses beans! Mom's best."], "A bowl of baked beans with molasses and salt pork.", { stack: 3, value: 2, model: { shape: "upright", states: ["stack"] } });
  food("peas", "Peas in the pod", 12, 6, (p) => { p.poly([[0.5, 3], [3, 1], [10, 1.2], [11.5, 3], [9, 4.8], [2, 4.6]], (x, y) => (y < 2 ? RP.peas[0] : y > 3.8 ? RP.peas[2] : RP.peas[1])); for (let x = 3; x < 10; x += 2) p.ell(x, 3, 0.9, 0.9, RP.peas[0]); p.rect(11, 2, 1, 1, RP.leaf[3]); }, F("eatFruit", 3, { stamina: 10 }), ["Pop! Pop! Pop!", "Fresh peas are like candy."], "A fat pea pod, fresh off the vine.", { stack: 20, value: 1, model: { shape: "flat", t: 1.8 } });
  food("cabbage", "Cabbage", 12, 10, (p) => { p.ell(6, 5.6, 5.4, 4.2, sh4(RP.cabbage)); for (const a of [-0.6, 0, 0.6]) p.line(6, 8.6, 6 + Math.sin(a) * 4.6, 3.2 - Math.cos(a) * 1.4, RP.cabbage[0]); p.ell(6, 3.4, 2.6, 1.6, RP.cabbage[0]); }, F("eatPie", 4, { stamina: 8 }), ["A big cabbage head.", "Sauerkraut, someday."], "A heavy head of cabbage.", { stack: 5, value: 1, model: { shape: "round", states: ["stack"] } });
  food("sweetPotato", "Sweet potato", 12, 6, (p) => { p.ell(6, 3.2, 5.2, 2.4, sh4(RP.sweetp)); p.ell(1.4, 3.4, 1, 0.6, RP.sweetp[2]); for (const [x, y] of [[4, 2.6], [7.5, 3.6]]) p.set(x, y, RP.sweetp[3]); }, F("eatPie", 8, { stamina: 14 }), ["A sweet potato!", "Roasted in the ashes, it's the best."], "A sweet potato, roasted in the coals.", { stack: 20, value: 1, model: { shape: "round", states: ["stack"] } });
  food("mapleCandy", "Maple sugar candy", 9, 7, (p) => { for (const [x, y] of [[2.6, 3.8], [6.4, 4]]) { p.poly([[x, y - 2.6], [x + 2.4, y - 0.4], [x + 1.6, y + 2], [x - 1.6, y + 2], [x - 2.4, y - 0.4]], (xx, yy) => (yy < y - 0.6 ? RP.maple[0] : xx > x + 0.5 ? RP.maple[2] : RP.maple[1])); } }, F("eatFruit", 4, { sugar: 25 }), ["Maple candy! Shaped like a leaf!", "It melts on your tongue."], "Two maple-leaf candies of pressed maple sugar.", { stack: 20, value: 2, eatAs: "cookie", model: { shape: "flat", t: 1.2 } });
  food("peppermintStick", "Peppermint stick", 12, 4, (p) => { for (let x = 0; x < 11; x++) for (let y = 0; y < 2; y++) p.set(x + 0.5, y + 1, (x + y) % 3 === 0 ? "#e03a4a" : y ? RP.mint[2] : RP.mint[0]); }, F("eatFruit", 3, { sugar: 20 }), ["Peppermint! Stripy!", "Cold and sweet."], "A red-and-white peppermint stick from the general store.", { stack: 20, value: 1, eatAs: "cookie", model: { shape: "flat", t: 1.6 } });
  food("rockCandy", "Rock candy", 6, 13, (p) => { p.rect(2.5, 0, 1, 13, RP.wood[1]); for (let y = 4; y < 12; y += 1.5) p.ell(3, y, 2.4 - Math.abs(y - 8) * 0.12, 1, (dx) => (dx < 0 ? RP.rock[0] : RP.rock[2])); p.set(2, 6, "#ffffff"); }, F("eatFruit", 2, { sugar: 25 }), ["Rock candy! Like eating a crystal.", "Crunch!"], "Sugar crystals grown on a stick.", { stack: 20, value: 2, eatAs: "cookie", model: { shape: "flat", t: 2 } });
  food("gingerSnaps", "Ginger snaps", 11, 7, (p) => { for (const [x, y] of [[3.4, 4.4], [7.6, 4.2], [5.5, 2.6]]) { p.ell(x, y, 2.8, 1.8, sh4(RP.ginger)); p.set(x - 0.6, y - 0.4, RP.ginger[2]); p.set(x + 0.8, y + 0.2, RP.ginger[2]); } }, F("eatFruit", 4, { sugar: 12 }), ["SNAP!", "Spicy cookies!"], "Thin, crackly ginger snaps.", { stack: 20, value: 1, eatAs: "cookie", model: { shape: "flat", t: 1.4 } });
  food("molassesCookies", "Molasses cookies", 11, 7, (p) => { for (const [x, y] of [[3.4, 4.2], [7.6, 4.4]]) { p.ell(x, y, 3, 2.1, sh4(RP.molas)); for (const [a, b] of [[-1, -0.6], [0.8, 0.2], [0, 0.9]]) p.set(x + a, y + b, "#fff6e0"); } }, F("eatFruit", 5, { sugar: 14 }), ["Soft molasses cookies!", "Sugar sparkles on top."], "Soft, chewy molasses cookies rolled in sugar.", { stack: 20, value: 1, eatAs: "cookie", model: { shape: "flat", t: 1.6 } });
  drink("lemonade", "Lemonade", 7, 11, (p) => { p.rect(1, 2, 5, 9, RP.lemon[1]); p.rect(1, 2, 1, 9, RP.lemon[0]); p.rect(5, 2, 1, 9, RP.lemon[2]); p.rect(1, 2, 5, 1, RP.glass[0]); p.set(2, 4, "#ffffff"); p.ell(5.5, 2, 1.4, 1.4, (dx, dy) => (dy < 0 ? "#fff6a0" : "#e8d040")); p.rect(1.5, 10, 4, 1, RP.glass[2]); }, 4, 25, "lemonade", ["Lemonade! Sour-sweet!", "Ahhh. Summer in a glass."], "A tall glass of cold lemonade.");
  drink("ciderJug", "Jug of cider", 10, 13, (p) => D.jug(p, 1, 0.5, 8, 12.5, RP.crock, RP.appbut[1]), 6, 25, "tea", ["Sweet cider! Pressed from our apples.", "Glug glug."], "A stoneware jug of sweet apple cider.", { stack: 1, value: 4, rarity: "uncommon" });
  drink("buttermilk", "Buttermilk", 8, 12, (p) => { D.crock(p, 1, 3, 6, 9, RP.crock); p.ell(4, 3, 3, 1.2, RP.milk[1]); p.rect(6.4, 5, 1.4, 1, RP.crock[2]); p.rect(7.4, 5, 1, 3, RP.crock[2]); }, 6, 20, "milk", ["Buttermilk. Tangy!", "GrandPip loves this stuff."], "A crock pitcher of cool buttermilk from the churn.");
  drink("coffeeCup", "Cup of coffee", 10, 9, (p) => D.cup(p, 4.6, 1, 3, RP.gw, RP.coffee, { h: 4.5 }), 3, 30, "tea", ["Coffee?! Mom says I'm too little.", "Blech. Grown-up stuff."], "A tin cup of black coffee, graniteware blue.", { model: { shape: "upright", states: ["stack"] } });
  drink("teaCup", "Cup of tea", 12, 10, (p) => D.cup(p, 5.6, 1, 3, RP.china, RP.tea, { h: 4, saucer: true, band: RP.cobalt[1] }), 4, 20, "tea", ["Tea with Grandma's cups!", "Pinky up."], "Hot tea in one of Grandma's good china cups.", { model: { shape: "upright", states: ["stack"] } });
  drink("cocoa", "Cocoa", 10, 9, (p) => { D.cup(p, 4.6, 1, 3, RP.crock, RP.cocoa, { h: 4.5, band: RP.straw[1] }); p.ell(4.6, 1.5, 1.6, 0.6, RP.milk[0]); }, 6, 15, "tea", ["Hot cocoa!", "With cream on top!"], "A mug of hot cocoa with a dollop of cream.", { model: { shape: "upright", states: ["stack"] } });
  food("honeyCake", "Honey cake", 12, 9, (p) => { D.plate(p, 6, 7, 5.6); slab(p, 2, 2, 8, 5, RP.honey); p.rect(2, 2, 8, 1.4, RP.maple[0]); p.rect(2, 4.2, 8, 0.8, RP.crust[2]); }, F("eatPie", 10, { sugar: 25 }), ["Honey cake!", "So sweet my teeth hum."], "A slice of honey cake on a plate.", { value: 3, model: { shape: "flat", t: 3 } });
  food("gingerbread", "Gingerbread man", 9, 11, (p) => { p.ell(4.5, 2.4, 2.2, 2, sh3(RP.ginger)); p.rect(2.5, 4, 4, 4, RP.ginger[1]); p.rect(0.5, 4.6, 8, 1.8, RP.ginger[1]); p.rect(2.3, 8, 1.8, 2.6, RP.ginger[2]); p.rect(4.9, 8, 1.8, 2.6, RP.ginger[2]); for (const [x, y] of [[3.6, 2], [5.4, 2], [4.5, 5], [4.5, 6.6]]) p.set(x, y, "#ffffff"); p.line(3.6, 3.2, 5.4, 3.2, "#ffffff"); }, F("eatFruit", 5, { sugar: 20 }), ["Run, run, as fast as you can!", "I'm biting his foot first."], "A gingerbread man with white icing buttons.", { value: 2, eatAs: "cookie", model: { shape: "flat", t: 1.4 } });
  IK.batch("new-food-b", ["squash", "beansBowl", "peas", "cabbage", "sweetPotato", "mapleCandy", "peppermintStick", "rockCandy", "gingerSnaps", "molassesCookies", "lemonade", "ciderJug", "buttermilk", "coffeeCup", "teaCup", "cocoa", "honeyCake", "gingerbread"]);
})(typeof window !== "undefined" ? window : globalThis);
