// Asset wave W1, batch 6 — the new item sprites, part two (art3d/world-lib3d.js "the NEW items"): the box of matches, the
// quill and inkpot, and the larder (bread, cheese, jam, a cookie, milk, a boiled egg, honey, apple slices, corn on the cob,
// a carrot, a potato, a turnip), remodelled on the W1 kit (art3d/remodel3d.js). As batch 5: the game's ground sprite,
// satchel icon and held sprite are untouched; the registry's item_<kind> entry gains the placed model (8 rotations,
// re-rendered free scale, recolour by region, both styles); icon and held stay the old sprites in every view.
(function (root) {
  "use strict";
  const V = root.Village || {}, RM = V.Remodel;
  if (!RM) { console.warn("remodel-items-b3d: needs art3d/remodel3d.js"); return; }
  const B = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const F = { fixed: true };
  const greens = (c) => /^#(86c056|5c9a44|78b064|548a4a|b6e07a|3a6c38)$/i.test(c);
  // the items' own ramps (world-lib3d.js's literals), named so they're colour regions
  const PAL = {
    it_crust: ["#f0c080", "#d0904c", "#9a6430", "#6a4020"], it_cookie: ["#f4cc8c", "#d89c58", "#ac6e34", "#6e4420"], it_egg: ["#f6dcc0", "#e0b88c", "#b88a5e", "#7a5838"],
    it_potato: ["#e8c890", "#c8a060", "#9a7840", "#6a5028"], it_matchbox: ["#9ac0f0", "#6a8ac8", "#4e6aa0", "#36497a"], it_inkpot: ["#6a7aa0", "#3a4868", "#26304a", "#141a2c"],
    it_brass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"], it_jam: ["#e86070", "#c03848", "#8a2434", "#5e1828"], it_honey: ["#ffd060", "#e8a830", "#b87818", "#7a4e10"],
    it_cheese: ["#fff0a0", "#f2d060", "#c8a440", "#8a7028"], it_milk: ["#ffffff", "#f2f2f8", "#d0d4e2", "#9a9eb0"], it_corn: ["#fff8b0", "#ffe070", "#f2cc40", "#c89a28"],
    it_carrot: ["#ffb060", "#f08a30", "#c06020", "#803a10"], it_turnip: ["#f0eae2", "#d8d0c8", "#a060b8", "#6a3a80"],
  };
  const MAP = { it_matchbox: "paint", it_inkpot: "glass", it_brass: "metal", it_milk: "glass" };
  const item = (kind, cat, spec) => RM.def("item_" + kind, Object.assign({ src: "item", kind, pal: PAL, regionMap: MAP, flatStates: ["icon", "held"], meta: { cat } }, spec));

  // ---- the box of matches: the blue paper sleeve, the tray pushed half out with the red-tipped matches
  item("matches", "item/light", { w: 11, d: 4, build(S) {
    S.box(-6, 2, -3, 0, 0, 2.6, "it_matchbox", { part: "sleeve" });
    S.box(0, 5, -4.4, -1.4, 0, 2.2, "it_crust", { part: "tray" });
  } });
  // ---- the quill and inkpot: a round blue-glass pot, its brass collar, the goose quill standing in it
  item("quillInk", "item/tool", { w: 9, d: 5, build(S) {
    S.ell(0, -0.4, 2.6, 4.4, 2.2, 2.6, "it_inkpot", Object.assign({ part: "pot" }, F));
    S.cyl(0, -0.4, 1.6, 4.6, 7.2, "it_brass", Object.assign({ ry: 0.9, part: "neck" }, F));
    S.rod([0.5, -0.4, 7], [7, -0.4, 13.6], 0.7, "china", { part: "quill", r1: 0.35 });
  } });
  // ---- the larder
  item("bread", "item/food", { w: 13, d: 5, build(S) { S.ell(0, -0.2, 2.8, 6.4, 2.6, 2.8, "it_crust", { part: "loaf" }); } });
  // (a wedge lying on its side, as the old picture: low at its point on the left, the rind on its tall right end)
  item("cheese", "item/food", { w: 11, d: 3, build(S, st, C, K) {
    const top = (x) => 2.4 + Math.max(0, Math.min(1, (x + 6) / 10)) * 3;
    S.fn([-6, -3, 0, 4, 0, 5.5], (x, y, z, k) => Math.max(-6 - x, x - 4, -3 - y, y, -z, z - top(x) - (k ? 0 : 0)), K.matAt(-1, -5, "it_cheese"), { part: "wedge" });
    S.box(3.4, 4.4, -3, 0, 0, 5.4, K.matAt(3.6, -6, "it_cheese"), { part: "rind" });
  } });
  item("jam", "item/food", { w: 7, d: 3, build(S) {
    S.cyl(0, -1.2, 3, 0, 7, "it_jam", Object.assign({ ry: 1.2, part: "jar" }, F));
    S.cyl(0, -1.2, 3.5, 7, 10, "red", Object.assign({ ry: 1.4, part: "cap" }, F));
  } });
  item("cookie", "item/food", { w: 8, d: 3, build(S) { S.cyl(0, -1, 3.6, 0, 1, "it_cookie", Object.assign({ ry: 1.6, part: "cookie" }, F)); } });
  item("milk", "item/food", { w: 5, d: 2, build(S) {
    S.cyl(0.5, -1, 2.5, 0, 7, "it_milk", Object.assign({ ry: 1, part: "bottle" }, F));
    S.cyl(0.5, -1, 1.5, 7, 10, "it_milk", Object.assign({ ry: 0.8, part: "neck" }, F));
    S.cyl(0.5, -1, 1.6, 10, 11, "blue", Object.assign({ ry: 0.8, part: "cap" }, F));
  } });
  item("egg", "item/food", { w: 5, d: 3, build(S) { S.ell(0, -0.6, 2.8, 2.6, 1.4, 2.8, "it_egg", Object.assign({ part: "egg" }, F)); } });
  item("honey", "item/food", { w: 8, d: 3, build(S) {
    S.cyl(-0.5, -1.2, 3.5, 0, 7, "it_honey", Object.assign({ ry: 1.2, part: "jar" }, F));
    S.cyl(-0.5, -1.2, 4, 7, 8, "oak", Object.assign({ ry: 1.3, part: "lid" }, F));
    S.rod([1.3, -1.2, 7], [1.3, -1.2, 10.4], 0.5, "oak", { part: "dipper" });
    S.ell(1.6, -1.2, 10.6, 1.4, 1, 1, "oak", { part: "dipper" });
  } });
  item("appleSlices", "item/food", { w: 11, d: 4, build(S, st, C, K) {
    for (const [x, sy] of [[-3, -2.4], [0, -3.4], [3, -2.2]]) S.ell(x, sy + 1.2, 1.2, 2.6, 1.2, 1.2, K.matAt(x, sy, "apple"), { part: "slice" + x });
  } });
  item("corn", "item/food", { w: 12, d: 4, build(S, st, C, K) {
    S.ell(0, -0.8, 2.2, 5, 1.7, 1.7, "it_corn", { part: "cob" });
    K.plate(B(3, -8, 7, 1), -0.2, 2.4, "leaf", { part: "husk", keep: greens });
  } });
  item("carrot", "item/food", { w: 12, d: 3, build(S, st, C, K) {
    S.cylX(-0.3, 1.7, 1.7, -5, 3, "it_carrot", { part: "root", prof: (t) => 0.25 + 0.75 * t });
    K.plate(B(3, -7, 7, 1), -0.2, 1.4, "leaf", { part: "leaves", keep: greens });
  } });
  item("potato", "item/food", { w: 8, d: 4, build(S) { S.ell(0, -0.4, 2, 4, 1.8, 2, "it_potato", { part: "potato" }); } });
  item("turnip", "item/food", { w: 7, d: 3, build(S, st, C, K) {
    S.ell(0, -0.4, 2.6, 3.4, 1.6, 2.6, "it_turnip", Object.assign({ part: "root" }, F));
    K.plate(B(-4, -12, 4, -5), -0.4, 1.2, "leaf", { part: "leaves", keep: greens });
  } });

  RM.batch("items-b", ["item_matches", "item_quillInk", "item_bread", "item_cheese", "item_jam", "item_cookie", "item_milk", "item_egg", "item_honey", "item_appleSlices", "item_corn", "item_carrot", "item_potato", "item_turnip"]);
})(typeof window !== "undefined" ? window : globalThis);
