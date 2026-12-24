// Asset wave W1, batch 5 — the new item sprites, part one (art3d/world-lib3d.js "the NEW items"): the five books (leather,
// cloth, the family Bible, the almanac, the storybook), the papers (a sheet, a letter, an envelope, a scroll, the newspaper,
// the county map) and the candles and lights (taper, stub, chamberstick, tin lantern), remodelled on the W1 kit
// (art3d/remodel3d.js). The game's own sprites don't change: the ground sprite (S, as the game draws it), the satchel icon
// and the held sprite are still the item painter's (Pip.Props.sprite, Village.Inventory.iconURL, held.js read those
// directly); the registry's item_<kind> entry gains the model: 8 rotations of every placed state (ground, open, stack,
// lit, out), re-rendered free scale and recolour by region, both styles. Icon and held stay the old sprites in every view.
// Coordinates: the item sprite's own pixel (x, y) sits at screen (x − ax, y − ay) (its canvas anchor); see batch 1.
(function (root) {
  "use strict";
  const V = root.Village || {}, RM = V.Remodel;
  if (!RM) { console.warn("remodel-items-a3d: needs art3d/remodel3d.js"); return; }
  const B = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const F = { fixed: true };
  // the items' own ramps (world-lib3d.js: BIND, PAPER, PARCH, NEWS, ENV, WAXC, BRASS, TIN), named so they're colour regions
  const PAL = {
    it_leather: ["#c0885a", "#94603c", "#6a4026", "#442818"], it_cloth: ["#8cc084", "#5e9a5e", "#437444", "#2c4e30"], it_bible: ["#5e5468", "#3e3448", "#2a2232", "#18121e"],
    it_almanac: ["#f6dc8c", "#e0b85a", "#b08a3e", "#76582a"], it_storybook: ["#f08a7a", "#cc5a52", "#963a3a", "#622228"],
    it_paper: ["#fffaf0", "#f4ecd4", "#d8ccae", "#a8987a"], it_parch: ["#fbf0d0", "#ecd8a8", "#c8b07a", "#8a7448"], it_news: ["#f2eee2", "#e2dccb", "#c2baa4", "#8e8672"],
    it_env: ["#fff4dc", "#f2e2c0", "#d8c49c", "#a8946e"], it_wax: ["#fffbea", "#f2e8cc", "#d8c8a0", "#a8946e"], it_brass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"],
    it_tin: ["#e4e8f0", "#a8aebc", "#7c8296", "#4c5062"],
  };
  const MAP = { it_leather: "fabric", it_cloth: "fabric", it_bible: "fabric", it_almanac: "fabric", it_storybook: "fabric", it_paper: "paper", it_parch: "paper", it_news: "paper", it_env: "paper", it_wax: "wax", it_brass: "metal", it_tin: "metal" };
  const item = (kind, cat, spec) => RM.def("item_" + kind, Object.assign({ src: "item", kind, pal: PAL, regionMap: MAP, flatStates: ["icon", "held"], meta: { cat } }, spec));

  // ---- the books: lying closed (cover up, the page block at the front), open (a spread), a stack of three
  for (const [kind, mat] of [["bookLeather", "it_leather"], ["bookCloth", "it_cloth"], ["familyBible", "it_bible"], ["almanac", "it_almanac"], ["storybook", "it_storybook"]]) item(kind, "item/book", { w: 13, d: 6, build(S, st, C, K) {
    if (st === "open") { S.box(-9, 8, -4.4, 1, 0, 1.2, mat, { part: "boards" }); K.flat(B(-8, -7, 8, -1), 2.4, 1.2, "it_paper", { part: "pages" }); }
    else if (st === "stack") { S.box(-7, 7, -4, 0.6, 0, 1.6, K.matAt(0, -2, mat), { part: "b1" }); S.box(-5, 6, -6, -1.6, 1.6, 3, K.matAt(0, -6.5, mat), { part: "b2" }); S.box(-6, 6, -9, -4.2, 3, 4.6, mat, { part: "b3" }); }
    else S.box(-6, 6, -3.8, 0.6, 0, 1.6, mat, { part: "book" });
  } });

  // ---- the papers, lying flat (a sheet, a folded letter, the sealed envelope, the newspaper, the map); the scroll rolled
  // and tied (ground) or unrolled (open); the newspaper and the map spread open
  item("paperSheet", "item/paper", { w: 13, d: 7, build(S, st, C, K) { K.flat(B(-7, -7, 7, 1), 0.6, 0.6, "it_paper"); } });
  item("paperLetter", "item/paper", { w: 12, d: 8, build(S, st, C, K) { K.flat(B(-7, -8, 6, 1), 0.8, 0.8, "it_paper"); } });
  item("envelope", "item/paper", { w: 13, d: 9, build(S, st, C, K) { K.flat(B(-7, -9, 7, 1), 0.8, 0.8, "it_env"); S.ell(0, -2.2, 1, 1.6, 1.4, 0.5, "red", { part: "seal" }); } });
  item("scroll", "item/paper", { w: 15, d: 9, build(S, st, C, K) {
    if (st === "open") { K.flat(B(-7, -8, 7, 6), 0.6, 0.6, "it_parch", { part: "sheet" }); S.cylX(-6.6, 0.9, 0.9, -6, 6, "it_parch", { part: "roll1" }); S.cylX(6.3, 0.9, 0.9, -6, 6, "it_parch", { part: "roll2" }); }
    else S.cylX(-1, 1.6, 1.7, -6, 7, "it_parch", { part: "roll" });
  } });
  item("newspaper", "item/paper", { w: 14, d: 9, build(S, st, C, K) { if (st === "open") K.flat(B(-8, -9, 8, 7), 0.6, 0.6, "it_news"); else K.flat(B(-7, -8, 7, 1), 1, 1, "it_news"); } });
  item("paperMap", "item/paper", { w: 14, d: 9, build(S, st, C, K) { if (st === "open") K.flat(B(-8, -7, 8, 7), 0.6, 0.6, "it_parch"); else K.flat(B(-6, -9, 6, 1), 1, 1, "it_parch"); } });

  // ---- the candles and lights: the taper (lying, or stood in its drip of wax, lit / out), the stub, Mom's brass chamberstick
  // with its finger loop, the punched-tin lantern with its ring (its holes glow when lit); flames are the old flame's pixels
  item("candleTaper", "item/light", { w: 10, d: 4, build(S, st, C, K) {
    if (st === "ground") { S.cylX(-0.9, 1.1, 1.1, -5, 5.5, "it_wax", { part: "taper" }); return; }
    S.cyl(0.5, -0.4, 3, 0, 0.8, "it_wax", Object.assign({ ry: 1.2, part: "drip" }, F));
    S.cyl(0.5, -0.4, 1.5, 0.8, 16, "it_wax", Object.assign({ ry: 1, part: "taper" }, F));
    K.bill(0.5, -0.4, 16, B(-3, -22, 4, -15));
  } });
  // (the old picture: a 4-px stub, x −3…0, standing 6 px from its foot to its wick, a drip of wax at its foot running out to
  // the right; the model follows it so turning from S to SE doesn't jump)
  item("candleStub", "item/light", { w: 8, d: 4, build(S, st, C, K) {
    S.cyl(-0.6, -1.3, 2.7, 0, 0.9, "it_wax", Object.assign({ ry: 1.1, part: "drip", prof: (t) => 1 - t * 0.25 }, F));
    S.cyl(-1.4, -1.3, 2, 0.6, 5.6, "it_wax", Object.assign({ ry: 1, part: "stub", prof: (t) => (t > 0.86 ? 0.9 : 1) }, F));
    S.rod([-1.1, -1.3, 5.4], [-1.1, -1.3, 6.4], 0.35, "char", { part: "wick" });
    K.bill(-1.1, -1.3, 6.2, B(-3, -13, 2, -7));
  } });
  item("candleHolder", "item/light", { w: 15, d: 5, build(S, st, C, K) {
    S.cyl(0, -1.5, 6.5, 0, 1, "it_brass", Object.assign({ ry: 2.2, part: "dish" }, F));
    S.cyl(0, -1.5, 2, 1, 5.5, "it_brass", Object.assign({ ry: 1, part: "socket" }, F));
    S.cyl(0, -1.5, 3, 5.5, 6.5, "it_brass", Object.assign({ ry: 1.2, part: "collar" }, F));
    S.cyl(0, -1.5, 1.5, 6.5, 13.5, "it_wax", Object.assign({ ry: 1, part: "candle" }, F));
    S.torus(6.4, -1.5, 1.6, 1.6, 0.45, "y", "it_brass", { part: "loop" });
    K.bill(0, -1.5, 13.5, B(-3, -20, 4, -14));
  } });
  item("candleLantern", "item/light", { w: 10, d: 4, build(S) {
    S.cyl(0.5, -2, 4.5, 0, 2, "it_tin", Object.assign({ ry: 2, part: "base" }, F));
    S.cyl(0.5, -2, 4, 2, 12, "it_tin", Object.assign({ ry: 2, part: "body" }, F));
    S.cyl(0.5, -2, 4.5, 12, 14.2, "it_tin", Object.assign({ ry: 2, part: "cone", prof: (t) => 1 - 0.85 * t }, F));
    S.torus(0.5, -2, 15.8, 1.6, 0.5, "y", "it_tin", { part: "ring" });
  } });

  RM.batch("items-a", ["item_bookLeather", "item_bookCloth", "item_familyBible", "item_almanac", "item_storybook", "item_paperSheet", "item_paperLetter", "item_envelope", "item_scroll", "item_newspaper", "item_paperMap", "item_candleTaper", "item_candleStub", "item_candleHolder", "item_candleLantern"]);
})(typeof window !== "undefined" ? window : globalThis);
