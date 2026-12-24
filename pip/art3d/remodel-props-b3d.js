// Asset wave W1, batch 4 — the last props (art3d/interior3d-props.js): the flour sack and its scoop, the soap dish,
// GrandPip's pipe rack and pipes, the ship in a bottle, the brass compass, the sea chart, the banjo on its hook, the fishing
// rod with its creel, the work coats in the back hall, the broom and the bucket — remodelled on the W1 kit
// (art3d/remodel3d.js). 8 rotations, re-rendered free scale, recolour by region, both styles.
// Model coordinates as batch 1 (art3d/remodel-house3d.js); a prop's own pixel (x, y) sits at screen (x − ax, y − ay).
(function (root) {
  "use strict";
  const V = root.Village || {}, RM = V.Remodel;
  if (!RM) { console.warn("remodel-props-b3d: needs art3d/remodel3d.js"); return; }
  const { sin, cos, PI } = Math;
  const B = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const F = { fixed: true };
  const only = (...cs) => { const s = new Set(cs); return (c) => s.has(c); };

  // ---- the flour sack: rolled open, the flour showing, a red-striped label, the scoop stuck in it
  RM.def("flourSack", { src: "props", w: 12, d: 4, solid: { x0: -6, y0: -4, x1: 6, y1: 0 }, meta: { cat: "kitchen" }, build(S) {
    S.cyl(0, -2, 6.5, 0, 11, "flour", Object.assign({ ry: 2, part: "sack", prof: (t) => (t < 0.15 ? 0.9 + t * 0.6 : 1 - Math.max(0, t - 0.8) * 0.8) }, F));
    S.rod([3, -2, 11], [6, -2, 14], 0.5, "tin", { part: "scoop" });
  } });

  // ---- the scoop (lying on the counter): a tin scoop (empty / full of flour), its wooden handle
  RM.def("scoop", { src: "props", w: 10, d: 4, meta: { cat: "kitchen" }, build(S) {
    S.vessel(-2, -1.5, 3.6, 0, 2.5, "tin", { ry: 2, t: 0.6, part: "bowl" });
    S.box(1.4, 6, -2.4, -1, 1, 2, "oak", { part: "handle" });
  } });

  // ---- the soap dish (china) and its cake of soap
  RM.def("soapDish", { src: "props", w: 8, d: 3, meta: { cat: "decor" }, build(S) {
    S.cyl(0.5, -1, 4, 0, 0.8, "china", Object.assign({ ry: 1.8, part: "dish" }, F));
    S.box(-2, 3, -2.5, -1, 0.8, 2.2, "butter", { part: "soap" });
  } });

  // ---- GrandPip's pipe rack: a walnut rack with six cradles; empty, his old pipe, + the Captain's briar, all six
  const PIPES = ["corncob", "old", "briar", "meerschaum", "churchwarden", "dragon"], PW = { corncob: [3, 5], old: [3, 4], briar: [4, 5], meerschaum: [4, 5], churchwarden: [3, 3], dragon: [4, 5] };
  RM.def("pipeRack", { src: "props", w: 36, d: 4, meta: { cat: "decor" }, build(S, st, C, K) {
    S.box(-16, 16, -4, -3, 2, 18, "pine", { part: "back", grain: "x" });
    S.box(-18, 18, -3, 0, 0, 5, "walnut", { part: "base", grain: "x" });
    S.box(-18, 18, -3, 0, 20, 23, "walnut", { part: "rail", grain: "x" });
    for (const x of [-18, 16]) S.box(x, x + 2, -3, 0, 0, 23, "walnut", { part: "side" + x, grain: "z" });
    const have = st === "all" ? PIPES : st === "empty" ? [] : String(st).split(",");
    PIPES.forEach((p, i) => {
      if (!have.includes(p)) return;
      const sx = -15 + i * 5, [w, h] = PW[p];
      S.box(sx, sx + w, -2.2, -1, 5, 5 + h, K.matAt(sx + 1, -6 - h / 2, "walnut"), { part: "bowl" + i });
      S.rod([sx + w - 0.5, -1.6, 6.5], [sx + w + 0.5, -1.6, 18.4], 0.45, K.matAt(sx + w + 0.5, -12, "walnut"), { part: "stem" + i });
    });
  } });

  // ---- a pipe on its own (lying on a table): the bowl standing, the stem along the table; one state per pipe
  RM.def("pipe", { src: "props", w: 6, d: 12, meta: { cat: "decor" }, build(S, st, C, K) {
    // (as the old picture: the bowl's left edge at x −4, its stem from the bowl's right side straight back along the table)
    const [w, h] = PW[st] || PW.old, cx = -4 + w / 2 + 0.3, x1 = cx + w / 2;
    S.cyl(cx, -1.3, w / 2 + 0.15, 0, h, K.matAt(cx, -2, "walnut"), { ry: 1.2, part: "bowl" });
    S.rod([x1 - 0.2, -2, h * 0.45], [x1 + 1, st === "churchwarden" ? -16 : -11.5, 1], 0.5, K.matAt(x1 + 0.5, -7, "walnut"), { part: "stem" });
  } });

  // ---- the ship in a bottle: a three-master under full sail on a blue putty sea, a cork, a little walnut stand
  RM.def("shipInBottle", { src: "props", w: 22, d: 5, meta: { cat: "decor" }, build(S) {
    S.box(-9, 9, -4.5, 0, 0, 1.5, "walnut", { part: "stand" });
    S.cylX(-2.5, 4.6, 3.6, -12, 7, "glass", { part: "bottle", prof: (t) => (t > 0.85 ? 0.5 : 1) });
    S.cylX(-2.5, 5.2, 1.3, 7, 12, "glass", { part: "neck" });
    S.cylX(-2.5, 5.2, 1.4, 10, 12, "oak", { part: "cork" });
  } });

  // ---- the brass compass (its lid's ring to the north)
  RM.def("compass", { src: "props", w: 9, d: 5, meta: { cat: "decor" }, build(S) {
    S.cyl(0, -2.4, 4.5, 0, 1.5, "brass", Object.assign({ ry: 2.6, part: "case" }, F));
    S.box(-1, 1, -5.2, -4.4, 1, 3.4, "brass", { part: "ring" });
  } });

  // ---- the framed sea chart
  RM.def("seaChart", { src: "props", w: 34, d: 2, meta: { cat: "decor" }, build(S, st, C, K) { K.plate(B(-17, -23, 17, 1), 1, 1.4, "walnut", { part: "frame" }); } });

  // ---- his banjo on its wall hook (hung / empty)
  RM.def("banjoHook", { src: "props", w: 12, d: 3, meta: { cat: "decor" }, build(S, st) {
    S.box(-1, 1, -3, -1.6, 26.4, 29.4, "iron", { part: "hook" });
    if (st === "empty") return;
    S.cylY(0, 6.5, 6, -2.5, -0.5, "oak", { part: "pot" });
    S.box(-1, 1, -1.6, -0.8, 12, 28, "walnut", { part: "neck" });
    S.box(-2, 2, -1.6, -0.8, 27, 29.4, "walnut", { part: "head" });
  } });

  // ---- the fishing rod leaning in the corner, its line and hook, his wicker creel at its foot
  RM.def("fishingRod", { src: "props", w: 10, d: 6, meta: { cat: "decor" }, build(S) {
    S.rod([-0.5, -1, 0.5], [8.5, -6, 52], 0.6, "oak", { part: "rod", r1: 0.4 });
    S.ell(0.6, -1.4, 7.6, 1.8, 1.2, 1.8, "tin", { part: "reel" });
    S.rod([8.5, -5.5, 50.5], [9, -5.5, 26.5], 0.3, "tin", { part: "line" });
    S.box(2, 11, -5, -1, 0, 7, "wicker", { part: "creel" });
  } });

  // ---- the work coats in the back hall: GrandPip's yellow oilskin and straw hat, the brown barn coat, Mom's ticking apron,
  // a feed sack, on a pegged plank
  const OIL = only("#fff09a", "#f2d24a", "#c8a030", "#8a6a1c", "#5a4a1c"), BARN = only("#a88a68", "#86684c", "#644a36", "#432f22", "#c84a4a"), APRON = only("#e8eef8", "#6a8ac8", "#4a6aa8"), SACK = only("#e8c88e", "#c69c62", "#ad864f");
  RM.def("workCoats", { src: "props", w: 38, d: 4, meta: { cat: "decor" }, build(S, st, C, K) {
    S.box(-19, 19, -4, -3, 30, 34, "plank", { part: "board", grain: "x" });
    for (const x of [-15, -5, 5, 14]) S.box(x, x + 2, -3, -1, 30, 32, "oak", { part: "peg" });
    K.plate(B(-20, -32, -7, -4), -1.2, 1.2, "mustard", { part: "oilskin", keep: OIL });
    K.plate(B(-10, -32, 2, -7), -0.3, 1.2, "wool", { part: "barn", keep: BARN });
    K.plate(B(1, -32, 11, -9), -0.6, 1, "blue", { part: "apron", keep: APRON });
    K.plate(B(11, -32, 19, -17), -0.8, 1.2, "flax", { part: "sack", keep: SACK });
    S.ell(-11, -1.6, 32.4, 3.2, 1.6, 2.6, "wicker", { part: "hat" });
    S.cyl(-11, -1.6, 6, 29.6, 30.4, "wicker", { ry: 2.5, part: "brim" });
  } });

  // ---- the broom (stood against the wall): an oak handle, a red band, the corn-straw head
  RM.def("broom", { src: "props", w: 12, d: 4, meta: { cat: "kitchen" }, build(S) {
    S.cyl(0, -2, 1, 12, 39, "oak", { part: "handle" });
    S.box(-3, 3, -3.2, -0.8, 11, 13, "check", { part: "band" });
    S.cyl(0, -2, 5.4, 0, 11, "wicker", { ry: 1.4, prof: (t) => 1 - t * 0.4, part: "straw" });
  } });

  // ---- the bucket: oak staves, two iron hoops, the bail handle (empty / water)
  RM.def("bucket", { src: "props", w: 13, d: 4, solid: { x0: -6, y0: -4, x1: 6, y1: 0 }, meta: { cat: "kitchen" }, build(S) {
    S.cyl(0, -1.8, 6.2, 0, 9.2, "oak", Object.assign({ ry: 1.8, part: "bucket", prof: (t) => 0.8 + 0.2 * t }, F));
    for (let i = 0; i < 10; i++) { const a0 = PI * i / 10, a1 = PI * (i + 1) / 10; S.rod([-cos(a0) * 6.5, -1.8, 9.2 + sin(a0) * 5], [-cos(a1) * 6.5, -1.8, 9.2 + sin(a1) * 5], 0.4, "iron", { part: "bail" }); }
  } });

  RM.batch("props-b", ["flourSack", "scoop", "soapDish", "pipeRack", "pipe", "shipInBottle", "compass", "seaChart", "banjoHook", "fishingRod", "workCoats", "broom", "bucket"]);
})(typeof window !== "undefined" ? window : globalThis);
