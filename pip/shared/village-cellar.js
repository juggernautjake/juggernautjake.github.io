// Pip's Homestead: the CELLAR under the farmhouse (tools/cellar.md) — the house's third floor (FLOORS[2], "cellar"),
// reached by the trapdoor in the hall floor and the steep wooden steps under it.
//   This file: what the cellar's pieces show (Village.Cellar.BINDINGS; the plan itself is the building's data, floor
//   "cellar" of buildings/farmhouse.json), the steps' geometry (GEO, from the data's cellarSteps stair), the satchel goods it gives (potato, carrot, turnip,
//   onion, a jar of preserves, a pickle), and install(game, house) → house.cellar: the hatch (open / shut; while open its
//   sides and lid are solid in the hall's nav), Pip walking down and up with the seamless floor change, the lantern (light,
//   take, carry, hang up), the things to use, Mom's trips down for the cooking (village-kitchen.js "cellar" steps:
//   vil.cellarTrip), Patches following him down to hunt mice, the light (dark but for the lantern and the open hatch),
//   the cellar's sounds (drips, creaks, a scratching behind the wall, the draught at the iron door), the save.
// The renderers draw nothing of their own here: village-house-draw.js draws the floor like any other (plus the lantern
// Pip carries and the clip as he sinks through the hatch), and the GPU lighting takes lights() / ambient().
// Save: localStorage "pip-village-cellar" { day, took, hatch, lantern, memo, secrets }.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const KEY = "pip-village-cellar";

  // ---------------------------------------------------------------------------------------------- the way down
  // The hole in the hall floor (the redesign, Oct 2026: at the back of the hall, x 200 … 216, y 80 … 98; you stand at "at"
  // or anywhere beside it to open / shut it); the steps under it: 7 risers of 8 (the cellar floor is FH below the hall),
  // treads T deep, running down northward. A hall point (x, y) is (x + CDX, y + CDY) in the cellar. In the cellar the top
  // of the steps is y 126 (the hole's front edge), the foot y 91, and you step off at footAt.
  // The owner: "we should just appear at the top of the stairs … same for going into lower levels": one step into the
  // open hole and Pip is on the top step of the cellar stairs (downAt, hall y); back up past the top step (upAt, cellar
  // y) and he's standing at the hole's edge in the hall. The gap between them is the hysteresis.
  // (map editor P13: the numbers come from the building's stair object of kind "cellarSteps" — buildings/farmhouse.json
  // "cellarSteps": the hatch, the foot, the arrival points, steps × rise, tread, width — read at install; STEPS0 is the
  // farmhouse's own, for a house without cellar steps in its data)
  const STEPS0 = { foot: { x: 128, y: 91 }, arrive: { down: { x: 128, y: 126 } }, hatch: { x0: 200, x1: 216, y0: 80, y1: 98, at: { x: 208, y: 104 } }, rise: 8, steps: 7, tread: 5, width: 17 };
  function geoOf(s) {
    const h = s?.hatch ?? STEPS0.hatch, HC = { x: (h.x0 + h.x1) / 2, y0: h.y0, y1: h.y1 }, cx = s?.foot?.x ?? STEPS0.foot.x, T = s?.tread ?? 5, RZ = s?.rise ?? 8, n = s?.steps ?? 7, hw = (s?.width ?? 17) / 2;
    const top = s?.arrive?.down?.y ?? (s?.foot?.y ?? 91) + n * T, foot = s?.foot?.y ?? top - n * T;
    return { hatch: { x0: h.x0, x1: h.x1, y0: HC.y0, y1: HC.y1, at: { ...(h.at ?? { x: HC.x, y: HC.y1 + 6 }) } }, cx, CDX: cx - HC.x, CDY: top - HC.y1, RZ, T, FH: n * RZ, top, foot,
      footAt: { x: cx, y: foot - T }, run: { x0: cx - hw, x1: cx + hw }, hrun: { x0: HC.x - hw, x1: HC.x + hw }, downAt: HC.y1 - 2.5, upAt: top - 3, back: { x: HC.x, y: HC.y1 + 8 } };
  }
  // (upAt sits a tread's worth inside the top step: the steps' back block — the space under the hall floor, from the top
  // y on — stops Pip's feet (navR ry 2) at top − 2, so a swap point past that could never be reached and he was stuck at
  // the top of the cellar steps. Arriving from the hall lands 2 px further down than upAt, the same hysteresis as the
  // hall stair)
  let GEO = geoOf(null);
  // how far below the top of the steps you are, d px along them (stepped, smoothed over the front of each tread)
  function dropZ(d) { if (d <= 0) return 0; const i = Math.floor(d / GEO.T), f = Math.min(1, (d - i * GEO.T) / 2.5); return Math.min(GEO.FH, GEO.RZ * (i + f * f * (3 - 2 * f))); }

  let cur = null;   // the installed cellar (the plan's state functions read it)
  const S = (fn, d) => () => (cur ? fn(cur) : d);
  // ---------------------------------------------------------------------------------------------- the plan
  // The cellar's plan is the building's data now (buildings/farmhouse.json, floor "cellar": compiled into house.FLOORS[2]
  // by shared/village-building-run.js; the hand-coded FLOOR is retired to tools/map-editor/tests/baselines/farmhouse-plan.js, map editor P13). What the
  // cellar's pieces show comes from here, by the state binding names the data gives them (PLAN §9.5)
  const BINDINGS = {
    "cellar:lantern": S((c) => c.lanternState(), "out"),
    "cellar:level:jamJar": S((c) => c.level("jamJar"), "full"), "cellar:level:apple": S((c) => c.level("apple"), "full"),
    "cellar:bin:potato": S((c) => c.bin("potato"), "potato"), "cellar:bin:carrot": S((c) => c.bin("carrot"), "carrot"),
    "cellar:bin:turnip": S((c) => c.bin("turnip"), "turnip"), "cellar:bin:onion": S((c) => c.bin("onion"), "onion"),
    "cellar:stone": S((c) => c.stoneState(), "still"), "cellar:keyhole": S((c) => c.keyholeState(), "locked"),
  };
  // where Mom stands to fetch each thing (the items' useAt), and where Patches hunts
  const FETCH0 = { jar: { x: 26, y: 18, face: "N" }, potatoes: { x: 22, y: 36, face: "W" }, apples: { x: 26, y: 120, face: "S" } };   // (install reads the pieces' own useAt)
  const MOUSE = [{ x: 22, y: 106, face: "N" }, { x: 60, y: 120, face: "S" }, { x: 110, y: 120, face: "W" }, { x: 98, y: 20, face: "N" }, { x: 250, y: 14, face: "N" }, { x: 292, y: 96, face: "E" }, { x: 186, y: 24, face: "N" }, { x: 22, y: 72, face: "W" }];

  // ---------------------------------------------------------------------------------------------- the goods
  // Things the cellar gives (into the satchel): ingredients for now ("Mom can cook with these"); later the garden and the
  // orchard restock it. Each: its satchel icon, its picture on the ground (3D: Pip.Props; 2D: Village.Small2D), its name
  const GOODS = {
    potato: { name: "Potato", lines: ["A good spud!", "Mom can cook with this."], hint: "From the root bins in the cellar. An ingredient: Mom cooks with these.",
      pal: { p: "#c8a06a", P: "#9a7444", h: "#e6c690", e: "#664c2c", o: "#1d1630" },
      icon: ["...........", "...oooo....", "..ohhpppo..", ".ohhpppppo.", ".ohpppepPo.", ".oppppppPo.", ".opepppPPo.", "..oPPPPPo..", "...ooooo...", "..........."],
      small: [".hp.", "hppP", ".pP."] },
    carrot: { name: "Carrot", lines: ["Crunchy… for later.", "Mom can cook with this."], hint: "From the root bins in the cellar. An ingredient: Mom cooks with these.",
      pal: { c: "#f28a32", C: "#c2621e", h: "#ffb466", g: "#76b44c", G: "#548a38", o: "#1d1630" },
      icon: ["......g.g..", ".....gGg...", "....oggo...", "...ohcco...", "...hccCo...", "..ohcCo....", "..occo.....", ".ocCo......", ".oco.......", "..o........"],
      small: ["...g", "..c.", ".c..", "c..."] },
    turnip: { name: "Turnip", lines: ["A turnip. Mom likes turnips.", "Mom can cook with this."], hint: "From the root bins in the cellar. An ingredient: Mom cooks with these.",
      pal: { w: "#ead6e4", h: "#fff4f8", t: "#b05894", T: "#80386c", g: "#76b44c", o: "#1d1630", r: "#b890ae" },
      icon: [".....g.....", "....ggg....", "...ooooo...", "..otttTTo..", ".ottttTTTo.", ".ohhwwwwro.", ".ohwwwwwro.", "..owwwwro..", "...oowoo...", ".....o....."],
      small: [".g.", "ttT", "hwr", ".w."] },
    onion: { name: "Onion", lines: ["*sniff* My eyes!", "Mom can cook with this."], hint: "From the root bins in the cellar. An ingredient: Mom cooks with these.",
      pal: { y: "#e2b474", Y: "#b48044", h: "#fae0a6", s: "#785226", o: "#1d1630" },
      icon: [".....s.....", ".....o.....", "....oyo....", "...ohyyo...", "..ohyyyYo..", ".ohhyyyYYo.", ".ohyyyyYYo.", "..oyyyYYo..", "...ooooo...", "....s.s...."],
      small: [".s.", "hyy", "yyY", ".Y."] },
    jamJar: { name: "Jar of preserves", lines: ["Mom's strawberry preserves!", "Sealed tight. For bread!"], hint: "From Mom's shelves in the cellar: strawberry preserves, sealed. Mom spreads it on fresh bread.",
      pal: { l: "#b8bec8", L: "#8a909c", j: "#d83a50", J: "#a02436", g: "#f0fafc", o: "#1d1630", c: "#e8706a", w: "#fff2ea" },
      icon: ["...........", "..ooooooo..", "..ocwcwco..", "..ooooooo..", "..ogjjjJo..", "..ogjjjJo..", "..ojjjjJo..", "..ojjjJJo..", "..oJJJJJo..", "...ooooo..."],
      small: ["lll", "gjJ", "jjJ"] },
    pickle: { name: "Dill pickle", lines: ["*sniff* Garlicky!", "A pickle! Crunch later."], hint: "Sneaked from Mom's pickle crock in the cellar. One a day — that's the rule.",
      pal: { p: "#98ac4e", P: "#6c8034", h: "#c8d880", d: "#465620", o: "#1d1630" },
      icon: ["...........", "......oo...", ".....ohpo..", "....ohppo..", "...ohpdpo..", "..ohpppPo..", "..opdpPo...", ".opppPo....", ".oPPPo.....", "..ooo......"],
      small: ["..p", ".pP", "pP."] },
  };
  function registerGoods() {
    const INV = V.Inventory; if (!INV?.ITEMS) return;
    for (const [k, g] of Object.entries(GOODS)) {
      if (!INV.ITEMS[k]) INV.ITEMS[k] = { name: g.name, stack: 10, lines: g.lines, hint: g.hint, rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [], cellar: true };
      if (INV.STACK && INV.STACK[k] == null) INV.STACK[k] = 10;
      if (V.ItemStats?.STATS && !V.ItemStats.STATS[k]) V.ItemStats.STATS[k] = { rarity: "common", value: 1, slot: null, stats: null };
    }
    // the satchel icon
    const icons = {}, _icon = INV.iconURL;
    if (_icon && !INV.iconURL._cellar) {
      INV.iconURL = function (kind) {
        const g = GOODS[kind]; if (!g || !root.document) return _icon(kind);
        if (icons[kind]) return icons[kind];
        const c = document.createElement("canvas"); c.width = 11; c.height = 10; const x = c.getContext("2d");
        g.icon.forEach((r, y) => [...r].forEach((ch, i) => { if (ch !== "." && g.pal[ch]) { x.fillStyle = g.pal[ch]; x.fillRect(i, y, 1, 1); } }));
        return (icons[kind] = c.toDataURL());
      };
      INV.iconURL._cellar = true;
    }
    // on the ground: the 3D style's prop sprite (the icon's own pixels, already outlined), the 2D style's small map
    if (P?.Props?.sprite && !P.Props.sprite._cellar) {
      const big = {}, _sprite = P.Props.sprite.bind(P.Props);
      P.Props.sprite = (kind, state) => {
        const g = GOODS[kind]; if (!g) return _sprite(kind, state);
        if (!big[kind]) { const C = P.Props.canvas(11, 10); C.map(g.icon, 0, 0, g.pal); big[kind] = { w: C.w, h: C.h, px: C.px, ax: 5, ay: 8 }; }
        return big[kind];
      };
      P.Props.sprite._cellar = true;
    }
    V.Small2D = V.Small2D || {};
    for (const [k, g] of Object.entries(GOODS)) if (!V.Small2D[k]) V.Small2D[k] = { rows: g.small, pal: g.pal };
    const IA = P?.Interact;
    if (IA?.KINDS) for (const k of Object.keys(GOODS)) if (!IA.KINDS[k]) IA.KINDS[k] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 14, carry: true };
    if (IA?.NAMES) for (const [k, g] of Object.entries(GOODS)) IA.NAMES[k] ??= g.name;
  }
  registerGoods();

  // ---------------------------------------------------------------------------------------------- lore
  const LORE = {
    hangings: ["Mom's herbs: sage, thyme… and a whole ham! Mmm.", "A string of onions, and peppers SO red.", "The ham's for Christmas. Mom said. Twice."],
    canning: ["Mom's canning things: the big blue kettle, the jar lifter, the lids…", "She puts up a hundred jars every summer. A HUNDRED."],
    cider: ["GrandPip's cider barrel. Mom says it's turning to vinegar. *sniff* …Yep.", "There's a cup on a nail. Mom says: NOT for Pip."],
    tools: ["Old tools: a scythe blade, a bow saw, a horseshoe… and a horse collar? We don't even have a horse.", "GrandPip says these were his pa's."],
    crates: ["Old crates. One says \"SALT — 1871\". That's SO old.", "Empty… except for a mouse nest. Hi, mouse!"],
  };
  const MEMORIES = [
    ["A seashell", "A big pink conch, wrapped in a handkerchief. A tag in GrandPip's writing: \"The Azores, '52. Hold it to your ear.\" …I can hear the sea!"],
    ["A blue ribbon", "Faded blue, folded so carefully. \"Your Grandma's, from the county fair. She won it with her peach pie.\""],
    ["The bosun's whistle", "A little brass whistle on a cord. GrandPip says he could call a whole crew with it. *tweeet*… not loud enough, I guess."],
    ["A carved whale", "A tiny whale carved from bone, so smooth from being held. On the bottom: \"For my girl.\" …That's Mom!"],
    ["A bundle of letters", "Tied with string. The top one starts \"My dearest—\" …those are GrandPip's and Grandma's. I'll put them back."],
    ["A scrap of sea chart", "Torn from an old chart: a coast, a star, and in pencil, very faint: \"Highmere? — the cold wind comes from the north.\""],
  ];
  const TAKE = {
    potato: { label: "Take a potato", got: ["A potato! Mom can cook with this.", "A good spud!"], kind: "potato" },
    carrot: { label: "Take a carrot", got: ["A carrot. Crunchy… for later.", "One carrot, please!"], kind: "carrot" },
    turnip: { label: "Take a turnip", got: ["A turnip. …Mom likes turnips.", "Turnip for the satchel!"], kind: "turnip" },
    onion: { label: "Take an onion", got: ["An onion. *sniff* My eyes!", "Onion get!"], kind: "onion" },
    jamJar: { label: "Take a jar of preserves", got: ["A jar of Mom's strawberry preserves!", "Preserves! For bread!"], kind: "jamJar" },
    apple: { label: "Take an apple", got: ["An apple from the barrel!", "Crisp and cold!"], kind: "apple" },
    pickle: { label: "Sneak a pickle", got: ["A pickle! *sniff* Whew, garlicky!", "Shh… one pickle."], kind: "pickle" },
  };
  const LIMIT = { potato: 2, carrot: 2, turnip: 2, onion: 2, jamJar: 2, apple: 3, pickle: 1 };

  // ---------------------------------------------------------------------------------------------- install
  function install(game, house) {
    const { pc, vil } = game, audio = game.audio, OX = house.OX, OYS = house.OYS, F = house.FLOORS[2];
    GEO = geoOf(V.BuildingRun?.stairOf?.("cellarSteps")?.s ?? null);
    const useAtOf = (id) => F.items?.find((it) => it.id === id)?.useAt ?? null;
    const FETCH = { jar: useAtOf("shelfL") ?? FETCH0.jar, potatoes: useAtOf("binPotato") ?? FETCH0.potatoes, apples: useAtOf("appleBarrel") ?? FETCH0.apples };
    if (!F || OYS[2] == null) return null;
    // (a building played from data with no cellar steps of its own — a generated dungeon, a tavern — has no hatch and no
    // steps: without this the farmhouse's were there unseen, and walking over where they'd be lifted Pip up invisible
    // steps and swapped him to the hall at the farmhouse's hatch, off the edge of a smaller floor. The move fuzz found it.)
    if (V.BuildingRun?.mode === "data" && V.BuildingRun.doc && !V.BuildingRun.stairOf?.("cellarSteps")) return null;
    const H = vil.house, npc = (id) => vil.npcs[id], say = (t, m = "happy") => pc.say(t, m);
    const sfx = (name, k = 0.5) => { try { audio?.sfx?.(name, { x: pc.x, y: pc.y, k }); } catch { /* not unlocked */ } };
    const tone = (o) => { try { audio?.tone?.(o); } catch { /* */ } };
    const noise = (o) => { try { audio?.noise?.(o); } catch { /* */ } };
    const today = () => new Date(Date.now() + (house.skipMs?.() ?? 0)).toDateString();
    const sv = store.get(KEY, {}) ?? {};
    const st = { day: sv.day ?? today(), took: sv.took ?? {}, hatch: Boolean(sv.hatch), lantern: sv.lantern === "lit" ? "lit" : "out", memo: sv.memo ?? 0, secrets: sv.secrets ?? {}, litBy: null, emptyAt: null, rattle: 0, glint: 0 };
    let dirty = false;
    const save = () => { dirty = false; store.set(KEY, { day: st.day, took: st.took, hatch: st.hatch, lantern: st.lantern === "carried" ? "lit" : st.lantern, memo: st.memo, secrets: st.secrets }); };
    const C = { GEO, st, FLOOR: F };
    const pipF = () => (house.inside ? house.floor : -1);
    const pipIn = () => house.pipIn();

    // ---- the hatch: open / shut; while open, the hole's sides and the standing lid are solid in the hall
    const hx = GEO.hatch, RECTS = [{ id: "cellarLid", x0: hx.x0 - 2.5, y0: hx.y0 - 6, x1: hx.x1 + 2.5, y1: hx.y0 + 0.5 }, { id: "cellarHoleL", x0: hx.x0 - 3.5, y0: hx.y0 - 1, x1: hx.x0 - 0.4, y1: hx.y1 + 0.5 }, { id: "cellarHoleR", x0: hx.x1 + 0.4, y0: hx.y0 - 1, x1: hx.x1 + 3.5, y1: hx.y1 + 0.5 }];
    function setHatch(open, who = "pip") {
      if (st.hatch === open) return;
      st.hatch = open; dirty = true;
      const N = house.nav?.[0]; if (N) { if (open) { if (N.addAll) N.addAll(RECTS); else RECTS.forEach((r) => N.add(r)); } else RECTS.forEach((r) => N.remove(r.id)); }
      const near = pipF() === 0 || pipF() === 2;
      if (near) { sfx(open ? "creak" : "thump", who === "pip" ? 0.55 : 0.35); tone({ type: "triangle", f0: open ? 180 : 140, f1: open ? 120 : 70, dur: open ? 0.35 : 0.12, vol: 0.03, lp: 700, delay: open ? 0.05 : 0.18 }); }
    }
    if (st.hatch) { st.hatch = false; setHatch(true, "load"); dirty = false; }
    C.hatchOpen = () => st.hatch;
    const inHatch = (x, y) => x > GEO.hrun.x0 && x < GEO.hrun.x1 && y < GEO.hatch.y1 + 0.5 && y > GEO.hatch.y0 - 4;
    const onRun = (x, y) => x > GEO.run.x0 && x < GEO.run.x1 && y > GEO.foot - 0.5 && y < GEO.top + 6;
    // the height of the steps under someone (the hall: below the floor in the hole; the cellar: up the steps)
    C.zOf = (f, x, y) => (f === 0 ? (st.hatch && inHatch(x, y) ? -dropZ(GEO.hatch.y1 - y) : 0) : f === 2 ? (onRun(x, y) ? GEO.FH - dropZ(GEO.top - y) : 0) : 0);
    // (sinking through the hatch: drawn clipped at the hole's front edge, so the floor hides his legs)
    C.clipY = (f, x, y, z) => (f === 0 && (z ?? 0) < -0.4 && inHatch(x, y) ? GEO.hatch.y1 : null);
    C.pipClipY = () => (house.inside && house.floor === 0 ? C.clipY(0, pipIn().x, pipIn().y, pc.ground) : null);
    // the floor change on the steps (seamless: house.stairT with the offsets that line the two floors up)
    const OFS = { down: { ox: GEO.CDX, oy: () => (OYS[2] - OYS[0]) + GEO.CDY - GEO.FH }, up: { ox: -GEO.CDX, oy: () => (OYS[0] - OYS[2]) - GEO.CDY + GEO.FH } };
    C.pipSwap = (f, q) => {
      if (f === 0 && st.hatch && inHatch(q.x, q.y) && q.y < GEO.downAt) return { to: 2, x: clamp(q.x + GEO.CDX, GEO.run.x0 + 4, GEO.run.x1 - 4), y: GEO.top - 5, ox: OFS.down.ox, oy: OFS.down.oy() };
      if (f === 2 && onRun(q.x, q.y) && q.y > GEO.upAt) {
        if (!st.hatch) { setHatch(true); say(pick(["*pushes the hatch open* Hup!", "Oof! *pushes the hatch up*"]), "neutral"); }
        if (st.lantern === "carried") { st.lantern = "lit"; dirty = true; say(pick(["*hangs the lantern back on its hook*", "Lantern back on its hook."]), "neutral"); }
        return { to: 0, x: clamp(q.x - GEO.CDX, GEO.hrun.x0 + 4, GEO.hrun.x1 - 4), y: GEO.hatch.y1 + 2, ox: OFS.up.ox, oy: OFS.up.oy() };
      }
      return null;
    };

    // ---- the family on the steps: where they go to climb, and the climb itself (village-house stepFollower)
    const HX = GEO.hatch.at.x;
    const DOWN = [{ f: 0, x: HX, y: GEO.hatch.at.y, k: 0 }, { f: 0, x: HX, y: GEO.downAt - 0.5, k: 0.2 }, { f: 2, x: GEO.cx, y: GEO.top - 3, k: 0.2005 }, { f: 2, x: GEO.footAt.x, y: GEO.footAt.y, k: 1 }];
    const UP = [{ f: 2, x: GEO.footAt.x, y: GEO.footAt.y, k: 0 }, { f: 2, x: GEO.cx, y: GEO.upAt + 1, k: 0.8 }, { f: 0, x: HX, y: GEO.hatch.y1 + 2, k: 0.8005 }, { f: 0, x: HX, y: GEO.hatch.at.y, k: 1 }];
    C.route = (from, to) => (from === 0 && to === 2 ? { x: GEO.hatch.at.x, y: GEO.hatch.at.y, climb: "cDown" } : from === 2 && to !== 2 ? { x: GEO.footAt.x, y: GEO.footAt.y, climb: "cUp" } : null);
    C.climbFor = (f, kind) => {
      const up = kind === "cUp";
      if (!st.hatch) setHatch(true, f.id);   // (shut over them while they were down there: they push it open from below)
      return { t: 0, dur: f.id === "patches" ? 2.2 : 3.2, up, path: up ? UP : DOWN };
    };

    // ---- the lantern: on its hook (out / lit), or carried by Pip (the pool follows him)
    C.lanternState = () => (st.lantern === "carried" ? "empty" : st.lantern);
    function light(by) { if (st.lantern !== "out") return; st.lantern = "lit"; st.litBy = by; st.emptyAt = null; dirty = true; sfx("match", 0.5); setTimeout(() => sfx("lantern", 0.5), 350); }
    const lp = F.items?.find((it) => it.id === "lanternPost"), lanternAt = { x: lp?.x ?? 150, y: (lp?.y ?? 95) + 1, z: 22 };   // (on its post's hook)
    // can he see what he's looking at? (the lantern lit near it or in his hand, or the daylight down the steps)
    function canSee(x, y) {
      if (st.lantern === "carried") return true;
      if (game.equip?.heldLight?.()) return true;   // (a torch or a hand lantern of his own: gear wave G4)
      if (st.lantern === "lit" && Math.hypot(x - lanternAt.x, (y - lanternAt.y) * 1.2) < 100) return true;
      return hatchLight() > 0.15 && Math.hypot(x - GEO.cx, (y - (GEO.top - 10)) * 1.2) < 46;
    }
    function hatchLight() { if (!st.hatch) return 0; const dark = vil.clock?.st?.dark ?? 0; return dark < 0.5 ? 0.62 * (1 - dark) : house.lampOn?.("hall") ? 0.3 : 0; }

    // ---- what the plan's pieces show
    C.level = (k) => ((st.took[k] ?? 0) >= LIMIT[k] ? "low" : "full");
    C.bin = (k) => k + ((st.took[k] ?? 0) >= LIMIT[k] ? "_low" : "");
    C.stoneState = () => (st.rattle > game.t ? (Math.floor(game.t * 16) % 2 ? "rattle" : "still") : "still");
    C.keyholeState = () => (st.glint > game.t || (Math.sin(game.t * 0.7) > 0.985) ? "glint" : "locked");

    // ---- E: the labels and what they do
    const kindOf = (it) => (it.use?.startsWith("cellar:take:") ? it.use.slice(12) : null);
    C.owns = (it) => it.use === "hatch" || Boolean(it.use?.startsWith?.("cellar:"));
    // (how far Pip is from the hatch, to open / shut it from anywhere beside it: in the hall round its edge; in the cellar
    // up at the top of the steps, under it) → px, or Infinity
    C.hatchReach = (f, q) => {
      const h = GEO.hatch;
      if (f === 0) { if ((pc.ground ?? 0) < -0.4) return Infinity; const dx = Math.max(h.x0 - q.x, 0, q.x - h.x1), dy = Math.max(h.y0 - q.y, 0, q.y - h.y1); return Math.hypot(dx, dy * 1.2); }
      if (f === 2) return onRun(q.x, q.y) && q.y > GEO.top - 18 ? Math.max(0, GEO.top - 6 - q.y) : Infinity;
      return Infinity;
    };
    C.label = (it) => {
      if (it.use === "hatch") return (pc.ground ?? 0) < -0.4 ? null : st.hatch ? "Close the hatch" : "Open the cellar hatch";
      if (it.use === "cellar:lantern") return st.lantern === "out" ? "Light the lantern" : st.lantern === "lit" ? "Take the lantern" : "Hang up the lantern";
      const k = kindOf(it); if (k) return TAKE[k].label;
      if (it.use === "cellar:chest") return "Look in the old sea chest";
      if (it.use === "cellar:stone") return "The loose stone";
      if (it.use === "cellar:door") return "The little iron door";
      return "Look";
    };
    const tooDark = () => say(pick(["Too dark to see… I need the lantern.", "I can't see a thing! Where's that lantern?"]), "neutral");
    C.use = (it) => {
      const q = pipIn();
      if (it.use === "hatch") {
        if ((pc.ground ?? 0) < -0.4) return true;
        const onSteps = Object.values(house.followers ?? {}).some((f) => f.climb?.path === DOWN || f.climb?.path === UP || (f.floor === 0 && inHatch(f.x, f.y + 4) && (f.z ?? 0) < -0.4));
        if (st.hatch && onSteps) { say("Wait — someone's on the steps!", "neutral"); return true; }
        if (st.hatch) { setHatch(false); if (Math.random() < 0.4) say(pick(["Shut tight.", "There. Nobody'll fall in."]), "happy"); }
        else { setHatch(true); if (!st.secrets.seen) { st.secrets.seen = true; dirty = true; say("The cellar! It's dark down there…", "neutral"); } else if (Math.random() < 0.4) say(pick(["Down to the cellar!", "Creeeak."]), "happy"); }
        return true;
      }
      if (it.use === "cellar:lantern") {
        if (st.lantern === "out") { light("pip"); say(pick(["There we go — light!", "*fwip* Ahh, much better."]), "happy"); }
        else if (st.lantern === "lit") { st.lantern = "carried"; st.litBy = "pip"; dirty = true; sfx("clink", 0.35); say(pick(["I'll carry it.", "Lantern in hand!"]), "happy"); }
        else { st.lantern = "lit"; dirty = true; sfx("clink", 0.35); say("Back on its hook.", "happy"); }
        return true;
      }
      if (!canSee(q.x, q.y)) { tooDark(); return true; }
      const k = kindOf(it);
      if (k) {
        const T = TAKE[k], n = st.took[k] ?? 0;
        if (st.day !== today()) { st.day = today(); st.took = {}; }
        if (n >= LIMIT[k]) { say(k === "pickle" ? "One pickle a day. That's the rule." : k === "apple" ? "Better leave the rest for Mom's pies." : pick(["Better leave some for Mom's cooking.", "Mom'll need the rest."]), "neutral"); return true; }
        if (game.inv?.give?.(T.kind)) { st.took[k] = n + 1; dirty = true; say(pick(T.got)); sfx("pickup", 0.4); }
        return true;
      }
      if (it.use === "cellar:chest") {
        const m = MEMORIES[st.memo % MEMORIES.length]; st.memo = (st.memo + 1) % MEMORIES.length; dirty = true;
        sfx("latch", 0.4); house.openPage?.("GrandPip's sea chest — " + m[0], m[1]);
        return true;
      }
      if (it.use === "cellar:stone") {
        st.rattle = game.t + 0.9; noise({ dur: 0.35, vol: 0.05, type: "bandpass", f0: 900, f1: 500, q: 1.4 }); tone({ type: "square", f0: 120, f1: 90, dur: 0.05, vol: 0.02, lp: 600, delay: 0.1 });
        const first = !st.secrets.stone; st.secrets.stone = true; dirty = true;
        say(first ? "It's loose… something's behind it. Not yet." : pick(["It's loose… something's behind it. Not yet.", "*wiggle wiggle* …Not yet."]), "neutral");
        return true;
      }
      if (it.use === "cellar:door") {
        st.glint = game.t + 2.5; const first = !st.secrets.door; st.secrets.door = true; dirty = true;
        noise({ dur: 0.12, vol: 0.04, type: "bandpass", f0: 1800, q: 3 });
        say(first ? "A little iron door… locked tight. The keyhole's shaped like… the pendant's gem?" : pick(["Locked tight. The keyhole looks just like the pendant's gem…", "Not yet. …But someday."]), "neutral");
        if (first) setTimeout(() => say("…Not yet.", "neutral"), 3200);
        return true;
      }
      if (it.use?.startsWith("cellar:lore:")) { const L = LORE[it.use.slice(12)]; if (L) say(pick(L)); return true; }
      return false;
    };

    // ---- the family: Mom's trips down for the cooking, Patches hunting mice
    const cat = { on: false, x: 0, y: 0, face: "N", next: 0, pounce: 0, leave: 0 };
    function catSpot(sp) { const s = sp ?? pick(MOUSE); const p = house.freeNear(2, s.x, s.y, true); cat.x = p.x; cat.y = p.y; cat.face = s.face; cat.next = rnd(5, 9); }
    C.target = (n) => {
      if (n.id === "mom" && H.inside?.mom === "cellar") {
        const tr = vil.cellarTrip; if (!tr) return null;
        if (!tr.got) return { floor: 2, ...(FETCH[tr.what] ?? FETCH.jar) };
        return { floor: 0, x: GEO.back.x, y: GEO.back.y, face: "S" };
      }
      if (n.id === "patches" && cat.on) return { floor: 2, x: cat.x, y: cat.y, face: cat.face };
      return null;
    };
    C.catPose = (f) => {
      if (f.floor !== 2 || f.moving || f.climb) return null;
      if (cat.pounce > 0) { const k = 1 - cat.pounce / 0.9; return { act: "pounce", actDur: 0.9, actT: k * 0.9, k, moving: false, dir: cat.face, look: cat.face }; }
      return { act: "sit", moving: false, dir: cat.face, look: cat.face };
    };
    let lastFloor = pipF(), momLines = 0;
    function tickFamily(dt) {
      const mf = house.followers?.mom, tr = vil.cellarTrip;
      if (tr && mf && house.inside) {
        if (!tr.got) {
          if (mf.floor === 2 && !mf.climb) {
            if (st.lantern === "out") { light("mom"); }
            const sp = FETCH[tr.what] ?? FETCH.jar;
            if (Math.hypot(mf.x - sp.x, mf.y - sp.y) < 3 && !mf.moving) {
              tr.reach = true; tr.reachT = (tr.reachT ?? 0) + dt;
              if (tr.reachT > 1.4) { tr.got = true; if (pipF() === 2 && game.t - momLines > 20) { momLines = game.t; vil.say?.("mom", pick(["Just fetching what I need, sweetie!", "There you are! Don't stay down here in the dark, now.", "Mind the steps, sweetie — they're steep!"]), "happy", 2.2); } }
            }
          }
        } else if (!tr.back) {
          if (mf.climb?.up && pipF() !== 2 && st.litBy === "mom" && st.lantern === "lit") { st.lantern = "out"; st.litBy = null; dirty = true; }
          if (mf.floor === 0 && !mf.climb && Math.hypot(mf.x - GEO.back.x, mf.y - GEO.back.y) < 4) {
            tr.back = true;
            const q = pipIn(), pipInHole = pipF() === 0 && inHatch(q.x, q.y + 4);
            const catDown = house.followers?.patches?.floor === 2;
            if (st.hatch && pipF() !== 2 && !pipInHole && !catDown) setHatch(false, "mom");
          }
        }
      }
      // Patches: down she comes with him (sometimes), hunts round the bins and barrels, back up when he goes
      const f = pipF();
      if (f !== lastFloor) {
        if (f === 2 && lastFloor === 0) {
          const pf = house.followers?.patches, pn = npc("patches");
          if (pf && pf.floor === 0 && !pf.lap && !pf.sill && !pf.cat?.perch && !pn?.sceneBy && Math.random() < 0.5) { cat.on = true; cat.leave = 0; catSpot(MOUSE[0]); }
          if (st.lantern === "out" && !st.secrets.dark) { st.secrets.dark = true; dirty = true; setTimeout(() => say("Whoa… it's dark down here. The lantern's by the steps!", "neutral"), 700); }
        }
        lastFloor = f;
      }
      if (cat.on) {
        if (f !== 2) { if ((cat.leave += dt) > 1.6 || !house.inside) cat.on = false; }
        else {
          cat.leave = 0;
          const pf = house.followers?.patches;
          if (cat.pounce > 0) cat.pounce = Math.max(0, cat.pounce - dt);
          else if (pf && pf.floor === 2 && !pf.moving && (cat.next -= dt) <= 0) { if (Math.random() < 0.45) { cat.pounce = 0.9; cat.next = rnd(2, 4); audio?.sfx?.("catJump", { x: pc.x, y: pc.y, k: 0.3 }); } else catSpot(); }
        }
      }
    }

    // ---- the light: dark but for the lantern (hanging, or in his hand) and the daylight down the open hatch
    C.ambient = () => [0.15, 0.14, 0.21];
    const fl = (k) => k * (0.86 + 0.14 * Math.round((Math.sin(game.t * 11) * Math.sin(game.t * 6.3) + 1) * 1.5) / 3);
    const DIRX = { E: 6, W: -6, NE: 5, SE: 5, NW: -5, SW: -5, N: 5, S: 5 };
    function carriedAt() { const q = pipIn(), dx = DIRX[pc.dir] ?? 5, bob = Math.abs(Math.sin((pc.walkT ?? game.t * 3) * 2)) * (Math.hypot(pc.vx, pc.vy) > 4 ? 1 : 0); return { x: q.x + dx, y: q.y + (pc.dir === "N" ? -1 : 1), z: (pc.ground ?? 0) + (pc.z ?? 0) + 9 + bob }; }
    C.lights = (o) => {
      const out = [];
      if (st.lantern === "lit") out.push({ x: o.x + lanternAt.x, y: o.y + lanternAt.y, z: lanternAt.z, r: 78, k: fl(0.95), squash: 0.6, flame: true, color: [1.3, 1.0, 0.62] });
      if (st.lantern === "carried" && house.floor === 2) { const a = carriedAt(); out.push({ x: o.x + a.x, y: o.y + a.y, z: a.z + 4, r: 70, k: fl(0.92), squash: 0.6, flame: true, color: [1.3, 1.0, 0.62] }); }
      const hl = hatchLight(); if (hl > 0.05) out.push({ x: o.x + GEO.cx, y: o.y + GEO.top - 8, z: 30, r: 44, k: hl, squash: 0.7, color: (vil.clock?.st?.dark ?? 0) < 0.5 ? [1.06, 1.05, 1.0] : [1.2, 0.95, 0.62], steps: 3 });
      if (C.keyholeState() === "glint") out.push({ x: o.x + 306.5, y: o.y + 2, z: 15, r: 12, k: 0.5, squash: 0.8, color: [1.45, 0.95, 0.4], steps: 2 });
      return out;
    };
    // the lantern in Pip's hand (both styles: its sprite at his side, swinging a little as he walks)
    C.drawCarried = (Rd) => {
      if (st.lantern !== "carried" || house.floor !== 2) return;
      const s = V.Interior?.get?.(Rd.style, "lantern_held", "lit"); if (!s?.c) return;
      const a = carriedAt(), o = house.origin(2);
      Rd.ctx.drawImage(s.c, Rd.sx(o.x + a.x) - s.ax, Rd.sy(o.y + a.y) - Math.round(a.z * Rd.k) - s.ay);
    };

    // ---- the cellar's own sounds (a few at a time, never per frame): drips, creaks, the scratching, the draught
    const snd = { drip: rnd(2, 5), creak: rnd(12, 25), scratch: rnd(25, 50), draught: 0, near: 0 };
    const DRIPS = [{ x: 40, y: 30 }, { x: 180, y: 22 }, { x: 232, y: 60 }, { x: 296, y: 40 }, { x: 96, y: 100 }, { x: 160, y: 70 }];
    const near = (x, y, r = 220) => { const q = pipIn(); return clamp(1 - Math.hypot(q.x - x, (q.y - y) * 1.3) / r, 0.15, 1); };
    function tickSounds(dt) {
      const f = pipF(), q = pipIn();
      const inCellar = f === 2, byHatch = f === 0 && st.hatch && Math.hypot(q.x - GEO.hatch.at.x, q.y - (GEO.hatch.y0 + 10)) < 40;
      if (!inCellar && !byHatch) return;
      if ((snd.drip -= dt) <= 0) {
        snd.drip = rnd(3.5, 10);
        const d = pick(DRIPS), k = inCellar ? near(d.x, d.y) : 0.25, f0 = rnd(1300, 1800);
        tone({ type: "sine", f0, f1: f0 * 0.45, dur: 0.07, vol: 0.05 * k, lp: 4200 }); tone({ type: "sine", f0: f0 * 0.9, f1: f0 * 0.4, dur: 0.06, vol: 0.017 * k, lp: 2600, delay: 0.14 });
        if (inCellar) vil.parts.push({ type: "drop", x: OX + d.x, y: OYS[2] + d.y, z: 48, vx: 0, vy: 0, vz: -20, grav: 240, t: 0, life: 0.55, c: "#9cc0dc" });
      }
      if (!inCellar) return;
      if ((snd.creak -= dt) <= 0) { snd.creak = rnd(18, 42); tone({ type: "sawtooth", f0: rnd(95, 135), f1: rnd(70, 90), dur: rnd(0.4, 0.7), vol: 0.018, lp: 520, attack: 0.12 }); }
      if ((snd.scratch -= dt) <= 0) {
        snd.scratch = rnd(40, 85);
        const k = near(252, 4, 260), n = 4 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) noise({ dur: 0.05, vol: 0.035 * k, type: "bandpass", f0: rnd(2600, 4200), q: 2.6, delay: i * 0.14 + rnd(0, 0.05) });
        const first = !st.secrets.scratch; st.secrets.scratch = true; dirty = true;
        if (first || Math.random() < 0.4) setTimeout(() => say(first ? "…Did you hear that? Scratching… behind the wall?" : pick(["…Just mice. Probably. …Probably.", "What WAS that?", "Hello…? …Mice. It's mice."]), "neutral"), 900);
        if (cat.on) { catSpot(MOUSE[4]); cat.next = 2.5; }
      }
      // the cold draught at the little iron door
      const dd = Math.hypot(q.x - 302, (q.y - 10) * 1.2);
      if (dd < 56) {
        if ((snd.draught -= dt) <= 0) {
          snd.draught = 2.4;
          noise({ dur: 2.2, vol: 0.022 * (1 - dd / 56) + 0.006, type: "lowpass", f0: 460, f1: 300, q: 0.6, attack: 0.7 });
          vil.parts.push({ type: "dust", x: OX + 302 + rnd(-8, 8), y: OYS[2] + 3, z: 1, vx: rnd(-5, 5), vy: rnd(6, 12), vz: 0.6, t: 0, life: 1.8, s: 0.6, c: "#dfe6ee" });
        }
        if (!st.secrets.draught && dd < 40) { st.secrets.draught = true; dirty = true; say("Brr… a cold draught. From under that little door?", "neutral"); }
      }
    }

    // ---- per frame (from house.tick)
    let since = 0;
    C.tick = (dt) => {
      if (st.day !== today()) { st.day = today(); st.took = {}; dirty = true; }
      tickFamily(dt); tickSounds(dt);
      // nobody down there: a hanging lantern burns down after a while (a flame is never left burning)
      const someone = pipF() === 2 || house.followers?.mom?.floor === 2;
      if (st.lantern === "lit" && !someone) { st.emptyAt ??= game.t; if (game.t - st.emptyAt > 25) { st.lantern = "out"; st.litBy = null; dirty = true; } } else st.emptyAt = null;
      if (st.lantern === "carried" && !(house.inside && house.floor === 2)) { st.lantern = "lit"; dirty = true; }
      if ((since += dt) > 3 && dirty) { since = 0; save(); }
    };
    C.save = save;
    // (testing: Patches down the cellar now, hunting: she must be in the house)
    C.debug = { cat: () => { cat.on = true; cat.leave = 0; catSpot(MOUSE[0]); return Boolean(house.followers?.patches); }, catState: () => ({ ...cat }) };
    C.secrets = st.secrets;
    cur = C;
    return C;
  }

  V.Cellar = { BINDINGS, get GEO() { return GEO; }, geoOf, GOODS, install, dropZ, hatchState: () => (cur?.hatchOpen() ? "open" : "closed"), cur: () => cur };
})(typeof window !== "undefined" ? window : globalThis);
