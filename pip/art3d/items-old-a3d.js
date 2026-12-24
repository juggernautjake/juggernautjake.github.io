// Asset wave W4, batch 1 — the existing items, part one: the food and the finds (apple, pear, slice of pie, chicken leg,
// the cellar's onion, jar of preserves and dill pickle, the shiny pebble, feathers, the stick, gold coins, the Emberheart
// Pendant, the Captain's Briar Pipe, Biscuit's old bone, the treasure map and its three X's, the sealed letter, the pattern
// page, fine needles) as placeable models on the item kit (art3d/items-kit3d.js). The game's ground sprite, satchel icon
// and held sprite don't change; the registry's item_<kind> gains the model: 8 rotations of ground and the placed states
// (stack: three of them; open: the map / letter spread out; hung: on a peg), re-rendered free scale, recolour by region.
(function (root) {
  "use strict";
  const IK = root.Village && root.Village.ItemKit;
  if (!IK) { console.warn("items-old-a3d: needs art3d/items-kit3d.js"); return; }
  const M = IK.model;
  // the food
  M("apple", { shape: "round", states: ["stack"], regions: "food" });
  M("pear", { shape: "round", states: ["stack"], regions: "food" });
  M("pieSlice", { shape: "flat", t: 2.6, states: ["stack"], regions: "food" });
  M("leg", { shape: "flat", t: 2.4, states: ["stack"], regions: "food" });
  M("onion", { shape: "round", states: ["stack"], regions: "food" });
  M("jamJar", { shape: "upright", states: ["stack"], regions: "food" });
  M("pickle", { shape: "flat", t: 2, states: ["stack"], regions: "food" });
  // the finds and the treasure
  M("pebble", { shape: "round", squash: 0.6, states: ["stack"], regions: "treasure" });
  M("feather", { shape: "flat", t: 0.5, states: ["stack"], regions: "cloth" });
  M("stick", { shape: "flat", t: 1.4, states: ["stack"], regions: "tool" });
  M("gold", { shape: "flat", t: 1.6, states: ["stack"], regions: "treasure" });
  M("pendant", { shape: "flat", t: 0.9, states: ["hung"], regions: "treasure" });
  M("pipeBriar", { shape: "flat", t: 2, regions: "tool" });
  M("oldBone", { shape: "flat", t: 1.8, regions: "food" });
  // papers
  for (const k of ["tmap", "tmap~gold", "tmap~steel", "tmap~relic"]) M(k, { shape: "flat", t: 0.8, states: ["open", "hung"], regions: "paper" });
  M("letter", { shape: "flat", t: 0.6, states: ["open"], regions: "paper" });
  M("page", { shape: "flat", t: 0.4, states: ["stack", "hung"], regions: "paper" });
  M("needles", { shape: "flat", t: 0.8, regions: "tool" });
  IK.batch("old-a", ["apple", "pear", "pieSlice", "leg", "onion", "jamJar", "pickle", "pebble", "feather", "stick", "gold", "pendant", "pipeBriar", "oldBone", "tmap", "tmap~gold", "tmap~steel", "tmap~relic", "letter", "page", "needles"]);
})(typeof window !== "undefined" ? window : globalThis);
