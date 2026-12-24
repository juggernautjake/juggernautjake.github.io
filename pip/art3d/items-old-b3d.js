// Asset wave W4, batches 2–6 — the existing items, part two, as placeable models on the item kit (art3d/items-kit3d.js):
//   old-b  the tools and weapons (shovel, arrow, wooden club, bow, Dawnbringer) and Mom's basket knits and gifts (dish
//          cloth … tiny knight doll): lying, and hung on a peg / a rack
//   old-c  the wearables as things (Mom's knits, the Moonsteel pieces, the satchel, the rare knits): folded on the floor
//          or a shelf, and hung on a peg
//   old-d  every yarn of the catalogue (and the plain ball, Moonsteel yarn, bubblegum, emberthread): one wound-ball model
//          (the shared yarn-ball picture as its skin; its colours are the "yarn" region), lying or three in a heap;
//          item_yarn carries every catalogue yarn's colour as a preset (meta.palettes)
//   old-e  Mom's colour variants of the knits ("hat~red~twotone"): the same builds as their base piece
// The game's ground sprite, satchel icon and held sprite don't change.
(function (root) {
  "use strict";
  const V = root.Village || {}, IK = V.ItemKit, I = V.Interior;
  if (!IK || !I) { console.warn("items-old-b3d: needs art3d/items-kit3d.js"); return; }
  const M = IK.model, has = (k) => Boolean(I.sprites["3d"]["item_" + k]);

  // ---- old-b: tools, weapons, the basket knits and gifts
  const gear = [["shovel", 1.8], ["arrow", 0.9], ["club", 2.6], ["bow", 1.2], ["sword", 1.4]];
  for (const [k, t] of gear) M(k, { shape: "flat", t, states: ["hung"], regions: k === "sword" || k === "shovel" ? "weapon" : "tool" });
  const GIFTS = ["dishCloth", "potHolder", "teaCosy", "eggCosy", "doily", "biscuitSweater", "beardWarmer", "dummyCosy", "oneMitten", "knittedFish", "noseCosy", "sootBooties", "luckyPouch", "emberCosy", "scarf30", "pinkPoodle", "dragonPlush", "knightDoll"].filter(has);
  // (the toys sit up; the cosies stand over a teapot's shape; the rest lie flat, and hang on a peg)
  const SIT = new Set(["pinkPoodle", "dragonPlush", "knightDoll", "knittedFish", "teaCosy", "emberCosy", "eggCosy"]);
  for (const k of GIFTS) M(k, SIT.has(k) ? { shape: "plate", t: k === "knittedFish" ? 2 : 3, states: ["hung"], regions: "cloth" } : { shape: "flat", t: 1.3, states: ["hung", "stack"], regions: "cloth" });
  IK.batch("old-b", gear.map((g) => g[0]).concat(GIFTS));

  // ---- old-c: the wearables as things
  const WEAR = Object.keys(V.Wardrobe?.BASE_ITEMS ?? V.Wardrobe?.ITEMS ?? {}).filter((k) => !k.includes("~") && has(k) && !IK.OLD[k]);
  const STIFF = new Set(["steelHelm", "steelMail", "steelGauntlets", "steelCoif", "satchel", "boots"]);
  for (const k of WEAR) M(k, STIFF.has(k) ? { shape: "plate", t: k === "steelMail" ? 3 : 4, states: ["hung"], regions: k === "satchel" || k === "boots" ? "cloth" : "tool" } : { shape: "flat", t: 1.5, states: ["hung", "stack"], regions: "cloth" });
  IK.batch("old-c", WEAR);

  // ---- old-d: the yarns
  const YC = V.YarnCatalogue?.YARNS ?? {};
  const YARN = [...new Set(["yarn", "steelYarn", "bubblegum", "emberthread", ...Object.keys(YC)])].filter((k) => has(k) && !IK.OLD[k]);
  const palettes = {};
  for (const k of Object.keys(YC)) { try { const lk = V.YarnBall?.lookOf?.(k); if (lk?.base) palettes[YC[k].name ?? k] = { yarn: lk.base }; } catch (e) { /* */ } }
  for (const k of YARN) M(k, { shape: "round", size: 0.82, squash: 0.9, states: ["stack"], regions: "yarn", palettes: k === "yarn" ? palettes : null, cat: "item/yarn" });
  IK.batch("old-d", YARN);

  // ---- old-e: Mom's colour variants of the knits
  const VAR = (V.Knit?.all?.() ?? []).filter((k) => String(k).includes("~") && has(k) && !IK.OLD[k]);
  for (const k of VAR) { const b = k.split("~")[0]; M(k, STIFF.has(b) ? { shape: "plate", t: 4, states: ["hung"], regions: "cloth" } : { shape: "flat", t: 1.5, states: ["hung"], regions: "cloth" }); }
  IK.batch("old-e", VAR);
})(typeof window !== "undefined" ? window : globalThis);
