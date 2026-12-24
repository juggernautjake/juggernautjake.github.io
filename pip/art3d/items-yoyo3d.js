// The yo-yo (creator PLAN §17.5, phase C19's example object): a painted wooden yo-yo (a "bandalore", GrandPip calls it:
// the toy of the 1890s), both styles from one pen drawing (art3d/items-kit3d.js: the ground sprite, the satchel icon, the
// held picture, a placeable model), a real satchel thing with the stats standard (good, not crazy: about the club's punch,
// a little more reach, a little less puff; its ability, the wrap, is a finisher's stun), and its OWN views for the Action
// Studio's object track and the game's interactions (shared/village-interactions.js): the disc seen face on, half turned
// and edge on, each still or spinning (a blur of its stripe), its grip at the middle, where the string is tied.
//   Village.InteractionObjects.yoyo = { shape: "disc", states: ["still", "spin"], stringLen, pic(style, state, view) }
// Dev console / editor only, as every new item: nothing in normal play gives it out (`give yoyo`, `spawn yoyo`).
(function (root) {
  "use strict";
  const V = root.Village || {}, IK = V.ItemKit, WL = V.WorldLib;
  if (!IK || !WL || !WL.kit) { console.warn("items-yoyo3d: needs art3d/items-kit3d.js"); return; }
  const KIT = WL.kit, ST = IK.ST;
  const RED = ["#ff8f78", "#e2533e", "#a8322b", "#6c1c1c"], CREAM = ["#fff6dc", "#f0dcaa", "#c8b07c"], AXLE = "#4a2a20", STR = "#f2e8d2";
  const W = (o) => Object.assign({ armor: 0, warmth: 0, speed: 0, stamina: 0, luck: 0, magic: 0, damage: 0, reach: 0, staminaCost: 0, crit: 0 }, o, { resist: { fire: 0, frost: 0, water: 0, storm: 0, shadow: 0 } });
  // ---- the disc, three ways round (cx, cy: its middle; r: the radius; spin: the stripe smeared into a ring)
  function face(p, cx, cy, r, spin) {
    p.ell(cx, cy, r, r, (dx, dy, d) => (d > 0.78 ? (dx > 0.2 || dy > 0.3 ? RED[3] : RED[2]) : dx < -0.3 && dy < -0.2 ? RED[0] : dx > 0.45 || dy > 0.5 ? RED[2] : RED[1]));
    if (spin) { p.ell(cx, cy, r * 0.62, r * 0.62, (dx, dy, d) => (d > 0.42 ? (Math.round((Math.atan2(dy, dx) + 3.2) * 2.2) % 2 ? CREAM[1] : RED[0]) : null)); }
    else p.ell(cx, cy, r * 0.62, r * 0.62, (dx, dy, d) => (d > 0.5 ? (dx < -0.2 && dy < 0 ? CREAM[0] : CREAM[1]) : null));
    p.set(Math.floor(cx), Math.floor(cy), AXLE);
  }
  function half(p, cx, cy, r, spin) {
    p.ell(cx, cy, r * 0.58, r, (dx, dy) => (dx < -0.25 && dy < 0 ? RED[0] : dx > 0.35 ? RED[2] : RED[1]));
    p.rect(cx - 0.5, cy - r + 0.6, 1, r * 2 - 1.2, spin ? CREAM[0] : CREAM[2]);
    p.rect(cx + 0.5, cy - r + 1, 0.8, r * 2 - 2, AXLE);
  }
  function edge(p, cx, cy, r, spin) {
    p.rect(cx - 1.5, cy - r + 0.5, 1.2, r * 2 - 1, spin ? RED[0] : RED[1]); p.rect(cx + 0.4, cy - r + 0.5, 1.2, r * 2 - 1, RED[2]);
    p.rect(cx - 0.3, cy - r + 1.2, 0.7, r * 2 - 2.4, AXLE);
    p.set(Math.floor(cx - 1.5), Math.floor(cy - r + 0.5), spin ? CREAM[0] : RED[0]);
    if (spin) { p.set(Math.floor(cx - 1.5), Math.floor(cy), CREAM[1]); p.set(Math.floor(cx + 0.5), Math.floor(cy + 1), CREAM[2]); }
  }
  const DRAW = { face, half, edge };
  // its own views for the interactions: { c, ax, ay, grip: [x, y] } (the grip and the string's knot: the middle)
  const cache = {};
  function pic(style, state, view) {
    const k = style + "|" + state + "|" + view; if (cache[k]) return cache[k];
    const s = KIT.spr(style === "2d" ? "2d" : "3d", 9, 9, 4.5, 4.5, (p) => (DRAW[view] ?? face)(p, 4.5, 4.5, 3.1, state === "spin"));
    return (cache[k] = { ...s, grip: [s.ax, s.ay] });
  }
  (V.InteractionObjects = V.InteractionObjects || {}).yoyo = { name: "Yo-yo", shape: "disc", states: ["still", "spin"], stringLen: 22, len: 3, pic };

  IK.add({ kind: "yoyo", name: "Yo-yo", cat: "item/toy", w3: 9, h3: 9, ay: 8,
    draw: (p, st) => { face(p, 4.5, 4.5, 3.1, false); if (st === "icon") { p.line(4.5, 4.5, 8, 0.5, STR); } },
    icon: { w3: 12, h3: 12, draw: (p) => { face(p, 5, 7, 4, false); p.line(5, 7, 10, 1, STR); p.ell(10.5, 1, 1, 1, CREAM[2]); } },
    def: Object.assign({ stack: 1, lines: ["A yo-yo! Up… and down… and up!", "Walk the dog! …it's a trick, Biscuit."], hint: "A painted wooden yo-yo (a bandalore, GrandPip calls it). X: a trick. Click / J: snap it at the dummy, three in a row.", toy: true },
      ST({ rarity: "uncommon", value: 4, slot: "weapon", stats: W({ damage: 1.5, reach: 2.2, staminaCost: 7, crit: 0.04 }), classAffinity: ["ranger"], abilities: ["yoyoWrap"] })),
    model: { shape: "round", states: ["stack"] } });
  IK.batch?.("new-toys-c19", ["yoyo"]);
})(typeof window !== "undefined" ? window : globalThis);
