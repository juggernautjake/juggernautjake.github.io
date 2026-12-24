// Moonsteel: the rare yarn from the treasure map's "steel" spot, and the armor Mom knits from it. Owner's words: a
// treasure gives "a special kind of yarn that mom can use to knit something new! Like some steel armor or a steel helm".
//   items  steelYarn "Moonsteel yarn" (stack 10) · steelHelm "Moonsteel helm" (head, armor 2) · steelMail "Moonsteel mail
//          shirt" (body, armor 4). The armor pieces are NOT colour variants: one fixed silver-blue look with a moonlit rim
//          (shared/knit-colors.js Knit.FIXED; the 3D rig gear and materials in art3d/family-rig.js, the 2D in
//          art2d/pip-art.js WEAR2D and art2d/npc-art.js PROP), and a little glint (shared sparkle particles, both styles).
//   blueprints (tailoring.js)  steelHelm: 1 page, 1 Moonsteel yarn, any needles: the treasure gives it whole
//          (game.tailor.learn("steelHelm"), or a page { kind:"page", bp:"steelHelm", page:1 }).
//          steelMail: 2 pages, 2 Moonsteel yarn, fine needles: its pages start drifting in once the helm is known.
//          The treasure's 3 balls make both; if he's lost some by the time the mail's pattern is whole, the last page
//          has a ball tucked in it.
//   debug  game.tailor.debugSteel({ mail, needles })  gives 3 yarn + the helm blueprint (+ the mail's, + fine needles)
//          game.tailor.debugKnit("steelHelm" | "steelMail")  Mom knits it right now (a short sit-down) and holds it up
//          game.tailor.debugWear("steelHelm" | "steelMail")  straight onto Pip (no knitting)
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, INV = V?.Inventory, TL = V?.Tailoring;
  if (!INV || !TL || !P?.Props) return;
  const KINDS = ["steelYarn", "steelHelm", "steelMail"];
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---- the things
  Object.assign(INV.ITEMS, {
    steelYarn: { name: "Moonsteel yarn", stack: 10, lines: ["It shimmers like moonlight!", "So shiny… Mom's gonna love this!"], hint: "A rare, shimmering yarn. Mom can knit armor from it (E near Mom)." },
    steelHelm: { name: "Moonsteel helm", stack: 1, wear: "steelHelm", armor: 2, lines: ["Clank clank!"], hint: "Armor 2 · knitted by Mom from Moonsteel. Never rusts." },
    steelMail: { name: "Moonsteel mail shirt", stack: 1, wear: "steelMail", armor: 3, lines: ["Light as a feather!"], hint: "Armor 3 · a mail shirt Mom knitted from Moonsteel rings." },
  });
  Object.assign(V.Wardrobe.BASE_ITEMS, {
    steelHelm: { name: "Moonsteel helm", slot: "head", rig: { hat: "steelHelm", hair: null }, art2d: "steelHelm", from: "Mom", armor: 2, set: "moonsteel" },
    steelMail: { name: "Moonsteel mail shirt", slot: "armor", rig: { body: "steelMail" }, art2d: "steelMail", from: "Mom", armor: 3, set: "moonsteel" },
  });
  TL.YARNS.steelYarn = { name: "Moonsteel yarn", color: "#a9b8d4", special: true };
  Object.assign(TL.BLUEPRINTS, {
    steelHelm: { name: "Steel helm", pages: 1, yarn: { steelYarn: 1 }, needles: 1, makes: "steelHelm", secret: true, time: 300 },
    steelMail: { name: "Steel mail", pages: 2, yarn: { steelYarn: 2 }, needles: 2, makes: "steelMail", secret: true, after: "steelHelm", time: 480 },
  });

  // ---- their pictures: one pixel map each (H highlight, h steel, d shade, D deep, b band, B rivet, c moon-blue rim,
  // n nose guard, g the glint, L leather, y brass). big: on the ground in 3D, carried, and the satchel icon (outlined by
  // the painter); small: the old 2D style (render2d outlines it)
  const PAL = { g: "#ffffff", H: "#d6e2f4", h: "#a9b8d4", d: "#6f7e9f", D: "#414a68", b: "#8a99ba", B: "#e8f2ff", c: "#86b6ec", n: "#a4b4d4", L: "#7a5232", y: "#f2d27a" };
  const MAP = {
    steelHelm: { ax: 7, ay: 9, big: ["..............", "......cc......", "....hgcchh....", "...hHhcchhd...", "..hHhhcchhhd..", "..hhhhcchhhd..", "..bBbbBbbBbb..", "..dd..nn..dd..", "..dd..nn..dd..", "..d...nn...d..", ".............."],
      small: ["..cc..", ".hgch.", "hhhchd", "bBbBbb", "d.nn.d"] },
    steelMail: { ax: 8, ay: 10, big: ["................", "....hhc..chh....", "..hghhcccchhhd..", ".hHhdhhdhhdhhhd.", ".hhdhhdhhdhhdhd.", ".cc.hdhhdhhdh.cc", "....hhdhhdhhd...", "....LLLLyLLLL...", "....hdhhdhhdh...", "....hhdhhdhhd...", "....ccccccccc...", "................"],
      small: [".hc.ch.", "hghhhhd", "c.hdh.c", "..LyL..", "..hdh..", "..ccc.."] },
    // (steelYarn: drawn by the shared yarn ball painter, shared/yarn-ball.js, like every yarn)
  };
  const big = {};
  function bigSprite(kind) {
    if (big[kind]) return big[kind];
    const m = MAP[kind];
    const C = P.Props.canvas(m.big[0].length, m.big.length); C.map(m.big, 0, 0, PAL); C.outline();
    return (big[kind] = { w: C.w, h: C.h, px: C.px, ax: m.ax, ay: m.ay });
  }
  const _sprite = P.Props.sprite.bind(P.Props);
  P.Props.sprite = (kind, state) => (MAP[kind] ? bigSprite(kind) : _sprite(kind, state));
  if (V.KnitArt) {
    const _has = V.KnitArt.has, _small = V.KnitArt.small2d;
    V.KnitArt.has = (kind) => Boolean(MAP[kind]) || _has(kind);
    V.KnitArt.small2d = (key) => (MAP[key] ? { rows: MAP[key].small, pal: PAL } : _small(key));
  }
  const _icon = INV.iconURL, icons = {};
  INV.iconURL = (kind) => {
    if (!MAP[kind] || !root.document) return _icon(kind);
    return (icons[kind] ??= P.Props.toCanvas(bigSprite(kind)).toDataURL());
  };
  const I = P.Interact;
  if (I) {
    for (const k of KINDS) if (!I.KINDS[k]) I.KINDS[k] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true, glint: true };
    Object.assign(I.NAMES, { steelYarn: "Moonsteel yarn", steelHelm: "Moonsteel helm", steelMail: "Moonsteel mail shirt" });
  }

  // ---- in the game
  const _install = TL.install;
  TL.install = (game) => {
    const T = _install(game); if (!T) return T;
    const { inv, pc, vil, world } = game;
    const madeOrHave = (kind) => T.count(kind) > 0 || Boolean(game.wardrobe?.has?.(kind)) || Boolean(vil.knit?.made?.includes(kind)) || T.st.queue.some((id) => TL.BLUEPRINTS[id]?.makes === kind) || Boolean(T.st.jobs?.some((j) => j.makes === kind) || T.st.ready?.some((r) => r.makes === kind));
    // the helm's blueprint known: the mail's pages start drifting in soon; the mail's whole: enough yarn for it
    const _learned = T.onLearned;
    T.onLearned = (bp) => {
      _learned?.(bp);
      if (bp === "steelHelm") T.hurryPage(rnd(45, 80));
      if (bp === "steelMail" && !madeOrHave("steelMail")) {
        const need = TL.BLUEPRINTS.steelMail.yarn.steelYarn - (T.have?.("steelYarn") ?? T.count("steelYarn")) - world.all().filter((o) => o.kind === "steelYarn").length;
        for (let i = 0; i < need; i++) { const o = world.add({ kind: "steelYarn", x: pc.x + 14 + i * 5, y: pc.y + 5 }); o.title = "Moonsteel yarn"; }
        if (need > 0) setTimeout(() => pc.say("Ooh, there was Moonsteel tucked in the page!", "excited"), 1600);
      }
    };
    // a glint now and then: on Moonsteel lying in the yard, and on the helm and mail he's wearing (the shared sparkle
    // particles, so both styles show the same glint at the same moment; they fade by themselves)
    let gl = 1, glW = rnd(2.5, 4.5);
    const spark = (x, y, z) => vil.parts.push({ type: "sparkle", x, y, z, vx: 0, vy: 0, vz: 3, t: 0, life: 0.55, c: pick(["#e8f2ff", "#c8e2ff", "#ffffff"]) });
    const _tick = T.tick;
    T.tick = (dt) => {
      _tick(dt);
      if ((gl -= dt) <= 0) {
        gl = rnd(0.7, 1.3);
        for (const o of world.all()) if (MAP[o.kind] && !o.held && Math.random() < 0.3) spark(o.x + rnd(-3, 3), o.y, (o.z ?? 0) + rnd(3, 8));
      }
      if ((glW -= dt) <= 0) {
        glW = rnd(2.5, 5);
        const w = game.wardrobe?.list?.(pc.trying) ?? {}, on = [w.head === "steelHelm" && "head", (w.body === "steelMail" || w.armor === "steelMail") && "body"].filter(Boolean);
        if (on.length && !pc.inside) { const where = pick(on), z = (pc.z ?? 0) + (pc.ground ?? 0) + (where === "head" ? rnd(36, 44) : rnd(18, 28)); spark(pc.x + rnd(-5, 5), pc.y + 1, z); }
      }
    };
    // armor (for later): what he's wearing adds up
    if (game.wardrobe && !game.wardrobe.armor) game.wardrobe.armor = () => Object.values(game.wardrobe.worn).reduce((n, k) => n + (V.Wardrobe.ITEMS[k]?.armor ?? 0), 0);
    // ---- testing helpers (see the header)
    T.debugSteel = ({ mail = false, needles = false } = {}) => {
      inv.add("steelYarn", 3); T.learn("steelHelm", true);
      if (mail) T.learn("steelMail", true);
      if (needles) { T.st.needles = Math.max(T.st.needles, 2); }
      return { yarn: T.count("steelYarn"), helm: T.learned("steelHelm"), mail: T.learned("steelMail"), needles: T.st.needles };
    };
    T.debugKnit = (id = "steelHelm") => { if (!T.st.queue.includes(id)) T.st.queue.push(id); vil.requestKnit?.(TL.BLUEPRINTS[id]?.makes ?? id); return true; };
    T.debugWear = (kind = "steelHelm") => { game.wardrobe?.wear(kind); inv.render?.(); return game.wardrobe?.worn; };
    return T;
  };
})(typeof window !== "undefined" ? window : globalThis);
