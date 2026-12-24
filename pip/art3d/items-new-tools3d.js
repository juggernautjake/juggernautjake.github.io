// Asset wave W4, batches new-pantry / new-tools-a / new-tools-b — the NEW pantry goods (14: jars of pickled beets,
// sauerkraut, green beans, tomatoes, chow-chow and apple sauce; a crock of lard, salt pork, sacks of flour and sugar, coffee
// beans, a sugar cone, dried apples on a string, a braid of garlic) and the farm and house tools (30: hammer, hand saw, hoe,
// rake, pitchfork, bucket, watering can, axe, hatchet, sickle, scythe, fishing pole, egg basket, milking pail, feed scoop,
// corn broom, dustpan, scrub brush, flat iron, rolling pin, butter paddle, barn lantern (lit / out, a light source),
// rope, twine, a box of nails, whetstone, oil can, trowel, sheep shears, seed packets) on the item kit
// (art3d/items-kit3d.js): real satchel things with the stats standard, the pen's ground / icon / held in both styles,
// placeable models (lying, a stack, hung on a peg rail; the lantern lit / out). Kinds that are already world things or
// furniture names (the yard's broom, bucket, watering can, milk pail, lantern) get item names of their own (cornBroom,
// woodPail, sprinkleCan, milkingPail, barnLantern), so the yard's own things never become pocketable.
// Dev console / editor only: nothing in normal play gives them out yet.
(function (root) {
  "use strict";
  const V = root.Village || {}, IK = V.ItemKit, WL = V.WorldLib;
  if (!IK || !IK.D || !WL || !WL.kit) { console.warn("items-new-tools3d: needs art3d/items-new-food3d.js (IK.D)"); return; }
  const { sh3, sh4, slab } = WL.kit, D = IK.D, RP = D.RP;
  const R = Object.assign({}, RP, {
    iron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"], steel: ["#eef0f6", "#c4c8d4", "#8c92a4", "#5e6476"], black: ["#6e6c7c", "#4c4a58", "#34323e", "#211f2a"],
    ash: ["#ecc894", "#d4a670", "#ac7e4c", "#7a5430"], straw: ["#f4dc8a", "#d8b45e", "#b08c40", "#7a5e28"], wicker: ["#f6dd92", "#e2c070", "#c09a52", "#8f6f3c"],
    rope: ["#f4dca6", "#d8b47a", "#ae8a52", "#7a5e34"], stone: ["#c8c4cc", "#a29ea8", "#7c7884", "#56525e"], sack: ["#e8d0a0", "#c8a870", "#a08250", "#6e5634"],
    beets: ["#e870a0", "#b02860", "#7a1844", "#4e0e2c"], kraut: ["#f4f0c0", "#dcd890", "#b4b064", "#7c7c40"], greenb: ["#a8d878", "#6ea84e", "#4c823a", "#2e5a2a"],
    tomato: ["#ff8a6a", "#e04a2a", "#a83020", "#6a1a12"], chow: ["#e8e070", "#c0b040", "#8a8a2a", "#5a5a1c"], sauce: ["#fff0b0", "#f0d880", "#d0b058", "#9a8038"],
    lard: ["#ffffff", "#f6f2e8", "#dcd6c6", "#aaa290"], pork: ["#fff0ea", "#f6d6cc", "#d8aea4", "#a07a72"], blue: ["#a8c4ec", "#6a8ac8", "#4a6aa8", "#2f4a78"],
    garlic: ["#fffaf2", "#f0e6d8", "#d4c6b0", "#a8967c"], dryap: ["#fbe6b8", "#e8c88a", "#c4a062", "#8e7244"], bean: ["#7a5034", "#5a3620", "#3e2414", "#26140a"],
    eggs: ["#fff8ee", "#f2e2cc", "#d4bea0", "#a08a6c"], red: ["#f07a7a", "#c84a4a", "#9a3236", "#6a2026"], green: ["#a8d0c0", "#80b0a0", "#5a8a7c", "#3c6058"],
  });
  const ST = IK.ST;
  // ---- drawing helpers: a handle lying along x (2 px: the lit row and the shaded), or up a diagonal (the satchel icons)
  const handle = (p, x0, x1, y, H = R.ash) => { p.rect(x0, y, x1 - x0, 1, H[1]); p.rect(x0, y + 1, x1 - x0, 1, H[2]); p.set(x0, y, H[0]); };
  const diag = (p, x0, y0, x1, y1, H = R.ash) => { p.line(x0, y0, x1, y1, H[1]); p.line(x0 + 1, y0, x1 + 1, y1, H[2]); };
  // a tool: lying (ground), the pen's held picture is the same drawing (held.js puts its middle in his fist); icon: own
  const tool = (kind, name, w3, h3, draw, icon, def, model, o = {}) => IK.add({ kind, name, cat: o.cat || "item/tool", w3, h3, draw, icon: icon ? { w3: 12, h3: 12, draw: icon } : null,
    def: Object.assign({ stack: 1, lines: ["A good tool.", "Handy!"], hint: "" }, ST({ rarity: "common", value: 3 }), def), model: Object.assign({ shape: "flat", t: 1.6, states: ["hung"] }, model || {}) });
  const good = (kind, name, w3, h3, draw, def, model) => IK.add({ kind, name, cat: def.food ? "item/food" : "item/thing", w3, h3, draw,
    def: Object.assign({ stack: 10, lines: ["For the pantry."], hint: "" }, ST({ value: 2 }), def), model: Object.assign({ shape: "upright", states: ["stack"] }, model || {}) });
  const F = (heal, more) => Object.assign({ anim: "eatFruit", heal }, more || {});

  // ================================================================ new-pantry
  const jar = (kind, name, C, cap, label, lines, hint, f) => good(kind, name, 8, 12, (p) => { D.jar(p, 1, 0.5, 6, 11, C, cap, label); }, Object.assign({ lines, hint }, f ? { food: f, eatAs: "jamBread" } : { ingredient: true }));
  jar("jarBeets", "Pickled beets", R.beets, "tin", "#f2e6c4", ["Pickled beets! So purple!", "They stain EVERYTHING."], "A jar of Mom's pickled beets.", F(5, { stamina: 8 }));
  jar("jarSauerkraut", "Sauerkraut", R.kraut, "wax", null, ["Sauerkraut. Sour!", "GrandPip eats it with sausages."], "A jar of sauerkraut, put up in the fall.", F(4, { stamina: 8 }));
  jar("jarBeans", "Canned green beans", R.greenb, "tin", "#f2e6c4", ["Green beans for winter.", "Snap beans, Mom calls them."], "A jar of green beans from the garden.", F(5, { stamina: 10 }));
  jar("jarTomatoes", "Canned tomatoes", R.tomato, "tin", null, ["Tomatoes in a jar!", "For soup."], "Whole tomatoes, canned in August.", F(5, { stamina: 10 }));
  jar("jarChowChow", "Chow-chow relish", R.chow, "gingham", "#f2e6c4", ["Chow-chow! Tangy relish.", "Goes on beans."], "A jar of chow-chow: green tomatoes, cabbage and peppers.", F(4, { stamina: 8 }));
  jar("jarAppleSauce", "Apple sauce", R.sauce, "gingham", null, ["Apple sauce!", "Smooth and cinnamon-y."], "A jar of apple sauce from the fall apples.", F(6, { sugar: 10 }));
  good("lardCrock", "Crock of lard", 9, 11, (p) => { D.crock(p, 1, 2, 7, 9, R.crock); p.ell(4.5, 2, 3.5, 1.4, R.lard[1]); p.rect(2.5, 6, 4, 2, "#f2e6c4"); p.rect(3, 7, 3, 1, "#8a7a5a"); }, { stack: 3, lines: ["Lard. For pie crust!", "Mom says the secret is cold lard."], hint: "A stoneware crock of rendered lard. Mom bakes with it.", ingredient: true });
  good("saltPork", "Salt pork", 11, 7, (p) => { slab(p, 1, 1, 9, 5, R.pork); for (const y of [2.6, 4]) p.rect(1.5, y, 8, 0.8, R.ham[2]); for (const [x, y] of [[3, 1.6], [7, 1.4], [5, 5]]) p.set(x, y, "#ffffff"); }, { stack: 5, lines: ["Salt pork. VERY salty.", "Mom puts it in the beans."], hint: "A slab of salt pork from the barrel.", ingredient: true }, { shape: "flat", t: 3 });
  good("flourSack", "Sack of flour", 12, 13, (p) => D.sack(p, 1, 0.5, 10, 12, R.flour ?? R.cream, { spill: R.cream[0], print: (q, x, y) => { q.ell(x, y, 2.4, 1.6, (dx, dy, d) => (d > 0.5 ? R.blue[1] : null)); q.rect(x - 1, y - 0.5, 2, 1, R.red[1]); } }), { stack: 3, lines: ["Flour! Achoo!", "Heavy!"], hint: "A cotton sack of flour from the mill, with the miller's blue stamp.", ingredient: true, value: 3 });
  good("sugarSack", "Sack of sugar", 10, 11, (p) => D.sack(p, 1, 0.5, 8, 10, R.sack, { print: (q, x, y) => { q.rect(x - 2, y - 1, 4, 2, "#ffffff"); q.rect(x - 1.5, y - 0.5, 3, 1, R.blue[1]); } }), { stack: 3, lines: ["Sugar! Don't tell anyone.", "Sweet sack."], hint: "A little sack of white sugar from the general store.", ingredient: true, value: 3 });
  good("coffeeBeans", "Coffee beans", 10, 9, (p) => { D.sack(p, 1, 0.5, 8, 8.5, R.sack, { spill: R.bean[1] }); for (const [x, y] of [[0.5, 8], [9, 7.8], [1.6, 7.2]]) p.ell(x, y, 0.9, 0.7, R.bean[1]); }, { stack: 5, lines: ["Coffee beans. They smell amazing.", "GrandPip grinds these every morning."], hint: "A small sack of roasted coffee beans for the coffee mill.", ingredient: true, value: 3 });
  good("sugarCone", "Sugar cone", 8, 12, (p) => { p.poly([[4, 0.5], [7.5, 11], [0.5, 11]], (x, y) => (y < 4 ? "#ffffff" : x < 3.5 ? R.blue[0] : R.blue[1])); p.rect(0.5, 10, 7, 1, R.blue[2]); p.rect(2, 4, 4, 1, R.rope[1]); }, { stack: 3, lines: ["A whole cone of sugar!", "You break bits off with the nippers."], hint: "A loaf of hard sugar wrapped in blue paper. Mom nips off what she needs.", ingredient: true, value: 4, rarity: "uncommon" }, { shape: "upright" });
  good("driedApples", "Dried apples", 14, 6, (p) => { p.line(0.5, 3, 13.5, 3, R.rope[2]); for (let x = 1.5; x < 13; x += 3) { p.ell(x + 1, 3, 1.5, 2, (dx, dy, d) => (d < 0.2 ? null : dx < 0 ? R.dryap[0] : R.dryap[2])); } }, { stack: 5, lines: ["Apple rings on a string!", "Chewy."], hint: "Apple rings dried on a string by the stove.", food: F(5, { stamina: 12 }), eatAs: "appleSlice" }, { shape: "flat", t: 1.4, states: ["hung", "stack"] });
  good("garlicBraid", "Braid of garlic", 9, 14, (p) => { p.line(4.5, 0.5, 4.5, 4, R.straw[2]); for (let i = 0; i < 4; i++) { const y = 5 + i * 2.2, x = i % 2 ? 3 : 6; p.ell(x, y, 2.2, 1.8, sh4(R.garlic)); p.set(x - 0.5, y - 1.4, R.garlic[3]); } }, { stack: 3, lines: ["Garlic! Keeps the vampires away.", "…GrandPip says."], hint: "A braid of garlic bulbs to hang in the pantry.", ingredient: true }, { shape: "flat", t: 2, states: ["hung", "stack"] });
  IK.batch("new-pantry", ["jarBeets", "jarSauerkraut", "jarBeans", "jarTomatoes", "jarChowChow", "jarAppleSauce", "lardCrock", "saltPork", "flourSack", "sugarSack", "coffeeBeans", "sugarCone", "driedApples", "garlicBraid"]);

  // ================================================================ new-tools-a: the yard and the field
  tool("hammer", "Hammer", 13, 7, (p) => { handle(p, 0.5, 9, 3); p.rect(9, 0.5, 3, 6, R.iron[1]); p.rect(9, 0.5, 1, 6, R.iron[0]); p.rect(11, 0.5, 1, 6, R.iron[2]); p.set(12, 0.5, R.iron[2]); p.set(12, 5.5, R.iron[2]); },
    (p) => { diag(p, 1, 11, 8, 4); p.poly([[6, 1], [10, 5], [8.5, 6.5], [4.5, 2.5]], (x, y) => (y < 3 ? R.iron[0] : R.iron[1])); }, { hint: "A claw hammer for nails and fence boards.", lines: ["Bang bang!", "Watch your thumb!"], value: 4 });
  tool("handSaw", "Hand saw", 18, 8, (p) => { p.poly([[5, 1], [17.5, 4], [17.5, 6.5], [5, 6.5]], (x, y) => (y > 5.6 ? R.steel[2] : y < 3 ? R.steel[0] : R.steel[1])); for (let x = 6; x < 17.5; x += 1.5) p.set(x, 6.8, R.steel[3]); slab(p, 0.5, 1.5, 5, 5, R.wood); p.rect(2, 3, 2, 2, null); },
    (p) => { p.poly([[4, 6], [11, 0.5], [11.8, 2], [5.5, 8]], (x) => (x < 7 ? R.steel[0] : R.steel[1])); slab(p, 0.5, 6.5, 4.5, 4.5, R.wood); }, { hint: "A rip saw for cutting boards.", lines: ["Back and forth, back and forth.", "Zzzrt! Zzzrt!"], value: 5 });
  tool("hoe", "Hoe", 24, 7, (p) => { handle(p, 0.5, 21, 2.5); p.rect(21, 1, 1.2, 2, R.iron[2]); p.rect(21.4, 2.4, 2.4, 4.2, R.iron[1]); p.rect(21.4, 2.4, 1, 4.2, R.iron[0]); },
    (p) => { diag(p, 1, 11, 9, 2); p.poly([[8, 0.5], [11.5, 2], [10, 5], [7, 3]], R.iron[1]); }, { hint: "A garden hoe for chopping weeds.", lines: ["Chop chop, weeds!", "Mom's garden hoe."], value: 3 });
  tool("rake", "Rake", 24, 9, (p) => { handle(p, 0.5, 19, 3.5); p.rect(19, 0.5, 1.6, 8, R.ash[2]); p.rect(19, 0.5, 0.8, 8, R.ash[1]); for (let y = 1; y < 9; y += 1.6) p.rect(20.6, y, 3, 0.8, R.iron[1]); },
    (p) => { diag(p, 1, 11, 8, 4); p.line(5, 1, 11, 7, R.ash[2]); for (let i = 0; i < 4; i++) p.line(6 + i * 1.5, 1.5 + i * 1.5, 7.6 + i * 1.5, 0 + i * 1.5, R.iron[1]); }, { hint: "A wooden hay rake with iron teeth.", lines: ["Rake the leaves… then jump in them!", "Scritch scritch."], value: 3 });
  tool("pitchfork", "Pitchfork", 26, 7, (p) => { handle(p, 0.5, 18, 2.5); p.rect(18, 1.5, 1.4, 4, R.iron[2]); for (const y of [0.5, 3, 5.5]) { p.rect(19.4, y, 6, 0.9, R.iron[1]); p.set(25.2, y - 0.4, R.iron[0]); } },
    (p) => { diag(p, 1, 11, 7, 5); for (const d of [-1.2, 0, 1.2]) p.line(7 + d, 5 + d, 11 + d, 0.5 + d, R.iron[1]); }, { hint: "A three-tined pitchfork for hay.", lines: ["For pitching hay.", "Pointy end goes in the hay. NOT in Biscuit."], value: 4 });
  tool("woodPail", "Wooden bucket", 11, 12, (p) => { p.poly([[1, 3], [10, 3], [9, 11.5], [2, 11.5]], (x) => (x < 3 ? R.oak?.[0] ?? R.wood[0] : x > 8 ? R.wood[2] : R.wood[1])); for (const y of [4.5, 9.5]) p.rect(1.2, y, 8.6, 1, R.iron[2]); for (let x = 3; x < 9; x += 2) p.rect(x, 5.5, 0.6, 4, R.wood[2]); p.ell(5.5, 3, 4.5, 1.4, R.wood[3]); p.line(1, 3, 5.5, -0.5, R.iron[1]); p.line(5.5, -0.5, 10, 3, R.iron[1]); },
    null, { hint: "A coopered oak bucket with iron hoops.", lines: ["A bucket! For water… or frogs.", "Clunk."], value: 3, stack: 1 }, { shape: "upright", states: ["stack", "hung"] });
  tool("sprinkleCan", "Watering can", 15, 11, (p) => { slab(p, 3, 3, 7, 8, R.tin); p.ell(6.5, 3, 3.5, 1.2, R.tin[2]); p.line(10, 8, 13.5, 3, R.tin[1]); p.ell(14, 2.6, 1.2, 1.4, R.tin[2]); p.line(3, 4, 0.8, 5, R.tin[2]); p.line(0.8, 5, 1, 9, R.tin[2]); p.line(1, 9, 3, 10, R.tin[2]); },
    null, { hint: "A tin watering can with a sprinkler rose.", lines: ["Water for the garden!", "Sprinkle sprinkle."], value: 4 }, { shape: "plate", t: 5, states: ["stack"] });
  tool("axe", "Axe", 22, 9, (p) => { handle(p, 0.5, 18, 4, R.ash); p.poly([[17, 1], [21.5, 0.5], [21.5, 8.5], [17, 7.5]], (x, y) => (x > 20.5 ? R.steel[0] : y < 3 ? R.iron[0] : R.iron[1])); },
    (p) => { diag(p, 1, 11, 8, 4); p.poly([[6, 1], [10.5, 0.5], [11.5, 5], [8, 5]], (x) => (x > 10 ? R.steel[0] : R.iron[1])); }, { hint: "A felling axe for splitting firewood. GrandPip's job, mostly.", lines: ["For the woodpile. Careful!", "Thwack!"], value: 6 });
  tool("hatchet", "Hatchet", 13, 7, (p) => { handle(p, 0.5, 10, 3, R.ash); p.poly([[9, 0.5], [12.5, 0.2], [12.5, 6.5], [9, 6]], (x) => (x > 11.6 ? R.steel[0] : R.iron[1])); },
    (p) => { diag(p, 2, 11, 7, 6); p.poly([[5.5, 3], [9, 0.5], [11, 3.5], [8, 6]], (x) => (x > 9.5 ? R.steel[0] : R.iron[1])); }, { hint: "A small hatchet for kindling.", lines: ["Kindling! Chop chop.", "Little axe, big job."], value: 4 });
  tool("sickle", "Sickle", 14, 9, (p) => { handle(p, 0.5, 5, 6, R.wood); p.ell(9.5, 5, 4, 4, (dx, dy, d) => (d > 0.55 && dy < 0.4 ? (dy < -0.3 ? R.steel[0] : R.steel[1]) : null)); },
    (p) => { diag(p, 1, 11, 4, 8, R.wood); p.ell(7, 5, 4, 4, (dx, dy, d) => (d > 0.55 && dx > -0.4 ? R.steel[1] : null)); }, { hint: "A curved sickle for cutting grain by hand.", lines: ["Swish! Like a crescent moon.", "For the oats."], value: 3 });
  tool("scythe", "Scythe", 28, 10, (p) => { p.line(0.5, 8, 26, 6, R.ash[1]); p.line(0.5, 9, 26, 7, R.ash[2]); p.rect(9, 5, 1, 3, R.ash[1]); p.rect(19, 4, 1, 3, R.ash[1]); p.ell(20, 6, 8, 5, (dx, dy, d) => (d > 0.7 && dy < -0.1 && dx > -0.2 ? (dy < -0.6 ? R.steel[0] : R.steel[1]) : null)); },
    (p) => { diag(p, 1, 11, 10, 3); p.ell(6, 4, 5, 4, (dx, dy, d) => (d > 0.6 && dy < 0 && dx < 0.6 ? R.steel[1] : null)); }, { hint: "GrandPip's old hay scythe. For hanging on the barn wall, mostly.", lines: ["Whoa. That's a big blade.", "GrandPip says only grown-ups mow hay."], value: 8, rarity: "uncommon" });
  tool("fishingPole", "Fishing pole", 28, 8, (p) => { p.line(0.5, 7, 27, 1, R.straw[1]); p.line(0.5, 7.6, 10, 5.5, R.straw[2]); p.rect(2, 5.6, 4, 1.6, R.wood[2]); p.line(27, 1, 27, 6, "#e8e8f0"); p.ell(27, 6.5, 1, 1, (dx, dy) => (dy < 0 ? R.red[1] : "#ffffff")); },
    (p) => { p.line(1, 11, 11, 1, R.straw[1]); p.line(2, 11, 11, 2, R.straw[2]); p.line(11, 1, 11, 7, "#e8e8f0"); p.ell(11, 8, 1, 1, R.red[1]); }, { hint: "A cane pole with a cork bobber, for the creek.", lines: ["Gone fishin'!", "Here, fishy fishy."], value: 3 });
  tool("eggBasket", "Egg basket", 12, 11, (p) => { p.ell(6, 3, 5, 2.6, (dx, dy, d) => (d > 0.6 ? null : R.wicker[2])); p.line(1, 3, 6, -0.6, R.wicker[2]); p.line(6, -0.6, 11, 3, R.wicker[2]); for (const [x, y] of [[4, 3.4], [7.6, 3], [5.8, 2.2]]) p.ell(x, y, 1.6, 1.3, sh3(R.eggs)); p.poly([[1, 3.6], [11, 3.6], [9.6, 10.5], [2.4, 10.5]], (x, y) => ((Math.floor(x) + Math.floor(y)) % 2 ? R.wicker[1] : R.wicker[2])); p.rect(1, 3.6, 10, 1, R.wicker[0]); },
    null, { hint: "A willow basket for gathering eggs from the henhouse.", lines: ["Eggs! Gently, gently.", "Don't run with the egg basket."], value: 3 }, { shape: "upright", states: ["stack", "hung"] });
  tool("milkingPail", "Milking pail", 11, 12, (p) => { p.poly([[1, 3], [10, 3], [9, 11.5], [2, 11.5]], (x) => (x < 3 ? R.tin[0] : x > 8 ? R.tin[2] : R.tin[1])); p.rect(1.2, 10, 8.6, 1, R.tin[3]); p.ell(5.5, 3, 4.5, 1.4, R.milk[1]); p.line(1, 3, 5.5, -0.5, R.iron[1]); p.line(5.5, -0.5, 10, 3, R.iron[1]); },
    null, { hint: "A tin milking pail, the morning's milk still foaming in it.", lines: ["Fresh milk!", "Don't slosh it!"], value: 3 }, { shape: "upright", states: ["stack", "hung"] });
  tool("feedScoop", "Feed scoop", 12, 7, (p) => { p.poly([[4, 1], [11.5, 1.5], [11.5, 6], [4, 6.5]], (x, y) => (y < 2.5 ? R.tin[0] : x > 10 ? R.tin[2] : R.tin[1])); p.ell(8, 2.6, 3.2, 1, R.straw[1]); handle(p, 0.5, 4.5, 3.2, R.wood); },
    null, { hint: "A tin scoop for the chicken feed.", lines: ["Here, chickies!", "Scoop scoop."], value: 2 });
  IK.batch("new-tools-a", ["hammer", "handSaw", "hoe", "rake", "pitchfork", "woodPail", "sprinkleCan", "axe", "hatchet", "sickle", "scythe", "fishingPole", "eggBasket", "milkingPail", "feedScoop"]);

  // ================================================================ new-tools-b: the house, the barn, the bench
  tool("cornBroom", "Corn broom", 26, 9, (p) => { handle(p, 0.5, 17, 4, R.ash); p.rect(16, 3, 1, 3, R.red[1]); p.poly([[17, 2.5], [25.5, 0.5], [25.5, 8.5], [17, 6.5]], (x, y) => ((Math.floor(y * 2)) % 3 ? R.straw[1] : R.straw[2])); p.rect(19, 2, 0.8, 5.5, R.red[2]); },
    (p) => { diag(p, 1, 11, 7, 5); p.poly([[6, 3], [11, 0.5], [11.8, 4], [8.5, 6]], R.straw[1]); }, { hint: "A new corn broom from the general store.", lines: ["Sweep sweep!", "Mom will be SO proud."], value: 3 });
  tool("dustpan", "Dustpan", 13, 8, (p) => { p.poly([[4, 0.5], [12.5, 0.5], [12.5, 7.5], [4, 7.5]], (x, y) => (y < 1.5 ? R.tin[0] : x > 11.5 ? R.tin[2] : R.tin[1])); p.rect(4, 0.5, 1, 7, R.tin[3]); handle(p, 0.5, 4, 3.2, R.black); },
    null, { hint: "A tin dustpan with a short handle.", lines: ["Dust goes in here. Not under the rug.", "Swoosh."], value: 1 }, { t: 1 });
  tool("scrubBrush", "Scrub brush", 10, 6, (p) => { slab(p, 1, 1, 8, 3, R.wood); for (let x = 1.5; x < 9; x += 1) p.set(x, 4.6, R.straw[x % 2 ? 1 : 2]); p.rect(1, 4, 8, 1, R.straw[2]); },
    null, { hint: "A stiff-bristled scrub brush for wash day.", lines: ["Scrub-a-dub!", "For the floors. Ugh."], value: 1 }, { t: 2.4, states: ["hung", "stack"] });
  tool("flatIron", "Flat iron", 11, 8, (p) => { p.poly([[0.5, 7], [3, 3.5], [10.5, 3.5], [10.5, 7]], (x, y) => (y < 4.5 ? R.black[0] : R.black[1])); p.rect(0.5, 6.5, 10, 1, R.black[2]); p.rect(3.5, 1.5, 1, 2, R.black[1]); p.rect(8, 1.5, 1, 2, R.black[1]); p.rect(3.5, 0.5, 5.5, 1.2, R.wood[1]); },
    null, { hint: "A cast-iron sad iron, heated on the stove for ironing.", lines: ["Heavy! And HOT when it's on the stove.", "For pressing Sunday shirts."], value: 3 }, { shape: "plate", t: 4, states: ["stack"] });
  tool("rollingPin", "Rolling pin", 16, 5, (p) => { p.rect(3.5, 0.5, 9, 4, R.pine?.[1] ?? R.ash[1]); p.rect(3.5, 0.5, 9, 1, R.ash[0]); p.rect(3.5, 3.5, 9, 1, R.ash[2]); for (const x of [0.5, 12.5]) { p.rect(x, 1.6, 3, 1.8, R.wood[1]); p.set(x, 1.6, R.wood[0]); } },
    null, { hint: "Mom's maple rolling pin, smooth from years of pie crust.", lines: ["Roll roll roll!", "Pie crust time."], value: 2 }, { t: 3 });
  tool("butterPaddle", "Butter paddle", 13, 6, (p) => { p.ell(9, 3, 3.5, 2.4, sh3(R.ash)); handle(p, 0.5, 6, 2.4, R.ash); for (let x = 7.5; x < 11; x += 1.2) p.set(x, 3, R.ash[2]); },
    null, { hint: "A ridged maple paddle for working the butter.", lines: ["Pat pat, butter.", "For the churn."], value: 2 }, { t: 1 });
  // the barn lantern: tin and glass, a wire bail; lit / out (a light source when placed lit)
  const lanternDraw = (lit, o = 3.5) => (p) => { p.rect(2, 1 + o, 6, 2, R.tin[1]); p.rect(2, 1 + o, 6, 1, R.tin[0]); p.rect(2.5, 3 + o, 5, 6, lit ? "#ffeaa8" : R.glass[1]); p.rect(2.5, 3 + o, 1, 6, lit ? "#fffbe0" : R.glass[0]); for (const x of [2, 7.4]) p.rect(x, 3 + o, 0.8, 6, R.tin[2]); p.rect(1.5, 9 + o, 7, 2, R.tin[1]); p.rect(1.5, 10 + o, 7, 1, R.tin[2]); p.line(1.5, 1 + o, 5, o - 2.5, R.iron[1]); p.line(5, o - 2.5, 8.5, 1 + o, R.iron[1]); if (lit) { p.rect(4.5, 5 + o, 1, 2.4, "#ff9a30"); p.set(4.5, 4.4 + o, "#fff6c0"); } };
  IK.add({ kind: "barnLantern", name: "Barn lantern", cat: "item/light", w3: 10, h3: 15, ay: 14, draw: (p) => lanternDraw(true)(p),
    def: Object.assign({ stack: 1, lines: ["The barn lantern! For chores in the dark.", "Don't knock it over in the hay!"], hint: "A tin barn lantern with a glass chimney. Lit, it lights the way." }, ST({ rarity: "uncommon", value: 6 })),
    model: { states: ["lit", "out"], own: ["lit", "out"], light: { emits: true, at: { x: 0, y: -2, z: 7 }, color: [1.25, 1.0, 0.62], reach: 34, intensity: 0.75, flicker: { amount: 0.12, speed: 1, jitter: 1 }, states: ["lit"], rule: "manual" },
      build(S, st, C, K, pc) {
        const lit = st === "lit", glass = lit ? "glassLit" : "glass";
        S.cyl(0, -2, 3.4, 0, 1.6, "galv", { ry: 2.4, part: "base", fixed: true });
        S.cyl(0, -2, 2.6, 1.6, 7.6, glass, { ry: 1.9, part: "glass", fixed: true, a: lit ? 0.25 : 0 });
        for (const a of [0.8, 2.4, 4, 5.6]) S.rod([Math.cos(a) * 2.9, -2 + Math.sin(a) * 2.1, 1.6], [Math.cos(a) * 2.9, -2 + Math.sin(a) * 2.1, 7.6], 0.35, "tin", { part: "guard" });
        S.cyl(0, -2, 3.2, 7.6, 9.4, "galv", { ry: 2.3, part: "top", fixed: true, prof: (t) => 1 - 0.5 * t });
        S.torus(0, -2, 9.6, 2.4, 0.3, "y", "iron", { part: "bail", clip: [] });
        if (lit && V.LibKit && V.LibKit.flameBill) V.LibKit.flameBill(S, C, 0, -2, 3.6, { low: true });
      } } });
  tool("ropeCoil", "Coil of rope", 13, 8, (p) => { for (let i = 0; i < 3; i++) p.ell(6.5, 4.2 - i * 0.6, 6 - i * 1.4, 3.4 - i * 0.6, (dx, dy, d) => (d < 0.55 ? null : (Math.floor((dx + dy) * 4) % 2 ? R.rope[1] : R.rope[2]))); p.line(11, 5, 12.5, 7.5, R.rope[1]); },
    null, { hint: "A coil of hemp rope.", lines: ["Rope! For a swing!", "Or for tying up… things."], value: 2 }, { shape: "flat", t: 2.6, states: ["hung", "stack"] });
  tool("twineBall", "Ball of twine", 9, 8, (p) => { p.ell(4.5, 4.4, 3.6, 3.3, (dx, dy) => (Math.round(dx * 5 - dy * 3) % 2 ? R.straw[1] : dx < -0.3 && dy < 0 ? R.straw[0] : R.straw[2])); p.line(7.6, 6, 8.6, 7.6, R.straw[1]); },
    null, { hint: "A ball of binder twine.", lines: ["Twine for the garden stakes.", "It's not yarn. Don't knit it."], value: 1, stack: 5 }, { shape: "round", states: ["stack"] });
  tool("nailBox", "Box of nails", 11, 7, (p) => { slab(p, 0.5, 2, 10, 5, R.pine ?? R.ash); p.rect(1.5, 1, 8, 1.4, R.iron[2]); for (let x = 2; x < 9.5; x += 1.4) p.set(x, 1, R.iron[0]); p.rect(3, 4, 5, 1.4, "#f2e6c4"); },
    null, { hint: "A little pine box of cut nails.", lines: ["Nails. Lots of nails.", "Rattle rattle!"], value: 2, stack: 5 }, { shape: "flat", t: 3, states: ["stack"] });
  tool("whetstone", "Whetstone", 10, 5, (p) => { slab(p, 0.5, 1, 9, 3.4, R.stone); p.rect(1.5, 1.6, 7, 0.8, R.stone[0]); },
    null, { hint: "A grey whetstone for putting an edge on the scythe and the knives.", lines: ["Shhk, shhk. Sharp!", "GrandPip spits on it. Gross."], value: 2, stack: 5 }, { t: 2, states: ["stack"] });
  tool("oilCan", "Oil can", 13, 10, (p) => { p.ell(4, 6.6, 3.6, 3, sh4(R.tin)); p.line(6, 4.6, 12.5, 0.5, R.tin[2]); p.rect(3, 2.6, 2, 1.4, R.brass?.[1] ?? "#e0aa4a"); p.ell(4, 8.6, 3.4, 1, R.tin[3]); },
    null, { hint: "A long-spouted oil can for the pump and the sewing machine.", lines: ["Squirt! No more squeaks.", "Oily."], value: 2 }, { shape: "plate", t: 5, states: ["stack"] });
  tool("trowel", "Trowel", 12, 6, (p) => { handle(p, 0.5, 5, 2.4, R.wood); p.rect(5, 2.8, 1, 0.6, R.iron[2]); p.poly([[6, 0.5], [11.5, 2.8], [6, 5.5]], (x, y) => (y < 2.4 ? R.steel[0] : R.steel[1])); },
    null, { hint: "A garden trowel for planting.", lines: ["Dig, dig, plant!", "Mom's garden trowel."], value: 2 }, { t: 1.2 });
  tool("shears", "Sheep shears", 12, 7, (p) => { for (const y of [1.6, 4.6]) p.poly([[0.5, y], [6, y - 0.4], [11.5, 3], [6, y + 0.8]], (x) => (x > 6 ? R.steel[0] : R.steel[1])); p.ell(1.6, 3.2, 1.4, 2.4, (dx, dy, d) => (d > 0.45 ? R.steel[2] : null)); },
    null, { hint: "Spring shears for shearing sheep.", lines: ["Snip snip! Wool time.", "Sharp! Pointy end away."], value: 4 }, { t: 1 });
  IK.add({ kind: "seedPacket", name: "Seed packet", cat: "item/thing", w3: 8, h3: 10, draw: (p) => { slab(p, 0.5, 0.5, 7, 9, R.cream); p.rect(1.5, 1.5, 5, 4, "#a8d880"); p.ell(4, 3.4, 1.6, 1.4, R.tomato[1]); p.rect(1.5, 6.4, 5, 0.8, "#4a4a6a"); p.rect(1.5, 7.8, 3.5, 0.8, "#8a8aa8"); },
    def: Object.assign({ stack: 20, lines: ["Seeds! A whole garden in a paper envelope.", "Tomatoes, it says."], hint: "A paper packet of garden seeds from the seed catalogue (tomatoes this time; beans, radishes and pumpkins come in packets too).", ingredient: true }, ST({ value: 1 })),
    model: { shape: "flat", t: 0.6, states: ["stack"] } });
  IK.batch("new-tools-b", ["cornBroom", "dustpan", "scrubBrush", "flatIron", "rollingPin", "butterPaddle", "barnLantern", "ropeCoil", "twineBall", "nailBox", "whetstone", "oilCan", "trowel", "shears", "seedPacket"]);
})(typeof window !== "undefined" ? window : globalThis);
