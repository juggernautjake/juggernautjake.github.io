// Treasure! A shovel lies half-hidden by the garden; once Pip has it he can dig. Now and then a bird flies in with a
// little rolled-up treasure map (tied with purple string) and drops it near him; open it (X / right-click in the
// satchel) and it's a hand-drawn map of the homestead (drawn from the real layout, vil.L) with a red X. Walk there
// ("This is the spot!"), dig (~6 scoops) and a chest pops out: gold, Moonsteel yarn + a blueprint for Mom (steel.js),
// or the old chest with the Emberheart Pendant, the sword Dawnbringer (arms.js) and a sealed letter (letter.js).
// Shared by both styles: everything here is world state on the shared clock (game.t); render2d / render3d only call
//   game.treasure.drawGround(c, sx, sy, k, style)   the dug holes (on the ground, under everything)
//   game.treasure.ents(ents, c, sx, sy, k, style)    the shovel's glint, the map bird's parcel, a falling map, the chests
// (k: world px → screen px, 1 in 3D, 0.6 in 2D). Ground sprites: Pip.Props (3D) and Village.Small2D (2D, render2d).
//   Village.Treasure.install(game) → game.treasure { state, spots, openMap(id), digAt(x, y), give(kind, n, variant),
//     onFound(spotId, fn), isOpen, onKey(e), tick(dt), prompts(out), press(), wantsE(),
//     debug: { deliver(id), next(), status(), reveal(id), dig() } }
// Save: localStorage "pip-village-treasure" { t0Played, delivered: { id: { x, y } }, dug: { id: true }, holes: [] , … }
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, INV = V?.Inventory;
  if (!V || !INV || !P?.Props) return;
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const KEY = "pip-village-treasure";
  const IDS = ["gold", "steel", "relic"];
  // ---- the three spots (open ground: away from the paths, the porch and anything solid): front-left, the right side,
  // back by the trees. The maps come in a CHAIN (the owner): the gold map on its own, FIRST s of play after the start
  // (the tutorial holds that clock); the steel map only once the gold spot is dug up, GAP s of play after that dig; the
  // relic map (the sword) GAP s after the steel dig. No deadlines; bedtime / morning / night / indoors make it wait.
  const SPOTS = { gold: { id: "gold", x: -176, y: 76 }, steel: { id: "steel", x: 206, y: -30 }, relic: { id: "relic", x: 110, y: -126 } };
  const SCHED = { first: [90, 150], gap: [25, 45] };   // (the owner: the next map comes no more than a minute after the last treasure: gap + at most 15 s waiting for a calm moment)
  const PREV = { steel: "gold", relic: "steel" };   // (each map waits for this spot to be dug)
  // (creator C27: the Scenes workspace's tuning of the map deliveries: handmade.tune in assets/cutscenes/hm_treasure_maps.json,
  // read through Village.SceneLegacy.tuned. Nothing set (the default): SCHED and Pip's map lines are used just as they are)
  const TN = (k, d) => V.SceneLegacy?.tuned?.("treasure", k, d) ?? d;
  const SHOVEL_AT = { x: -112, y: -84 };   // in the grass by the porch-corner shrub, just left of the garden bed
  const NEAR = 14, SCOOPS = 6, MAX_HOLES = 6, HOLE_LIFE = 60;
  const QUEST = new Set(["pendant", "letter"]);

  // ---------------------------------------------------------------------------------------------- the things
  Object.assign(INV.ITEMS, {
    shovel: { name: "Shovel", stack: 1, lines: ["Dig, dig, dig!"], hint: "A good sturdy shovel. In hand, click the ground (or press J) to dig right there; X or right-click digs too. Try where a treasure map's X is!", use: (g) => g.treasure?.useShovel() },
    tmap: { name: "Treasure map", stack: 1, lines: ["A map!"], use: (g) => g.treasure?.openMap("gold") },
    "tmap~gold": { name: "Treasure map", stack: 1, base: "tmap", lines: ["X marks the spot!"], hint: "Rolled up, tied with purple string. Use it to open it.", use: (g) => g.treasure?.openMap("gold") },
    "tmap~steel": { name: "Treasure map", stack: 1, base: "tmap", lines: ["Another map!"], hint: "Rolled up, tied with purple string. Use it to open it.", use: (g) => g.treasure?.openMap("steel") },
    "tmap~relic": { name: "Old scorched map", stack: 1, base: "tmap", lines: ["This one's old…"], hint: "Old, dark paper, burnt at the edges, tied with purple string. Use it to open it.", use: (g) => g.treasure?.openMap("relic") },
    gold: { name: "Gold coins", stack: 999, lines: ["Shiny!", "I'm rich!"], hint: "Real gold coins from a buried box. The purse by the hotbar counts them." },
    pendant: { name: "The Emberheart Pendant", stack: 1, quest: true, lines: ["It's warm… like there's a little fire inside.", "The stone glows when I hold it."], hint: "A warm amber stone on a gold chain. Too important to ever let go of.", use: (g) => g.treasure?.lookPendant() },
    letter: { name: "Sealed letter", stack: 1, quest: true, lines: ["Sealed with purple wax…"], hint: "Folded and sealed with purple wax. Use it to open and read it.", use: (g) => g.treasure?.readLetter() },
    // two yarns from the Yarn Catalogue (tools/yarn-catalogue.md, shared/yarn-catalogue.js): not knittable yet
    bubblegum: { name: "Bubblegum yarn", stack: 10, yarn: true, lines: ["It smells like strawberries!", "Stretchy! And… a little sticky.", "Do not chew. …I chewed."], hint: "★★ Uncommon yarn · stretchy, sticky, smells like strawberries. Mom doesn't know a pattern for it yet.", use: (g) => g.treasure?.showYarn("bubblegum") },
    emberthread: { name: "Emberthread", stack: 10, yarn: true, lines: ["It's warm… just like the pendant.", "It glows like a little campfire."], hint: "★★★ Rare yarn · ember-orange, warm to the touch, like the Emberheart Pendant. Mom doesn't know a pattern for it yet.", use: (g) => g.treasure?.showYarn("emberthread") },
  });
  const I = P.Interact;
  Object.assign(I.NAMES, { shovel: "Shovel", tmap: "Treasure map", gold: "Gold coins", pendant: "The Emberheart Pendant", letter: "Sealed letter", bubblegum: "Bubblegum yarn", emberthread: "Emberthread" });
  for (const k of ["bubblegum", "emberthread"]) if (!I.KINDS[k]) I.KINDS[k] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true, glint: true };
  if (V.Tailoring?.YARNS) Object.assign(V.Tailoring.YARNS, { bubblegum: { name: "Bubblegum yarn", color: "#ff6fb8" }, emberthread: { name: "Emberthread", color: "#e8642a" } });

  // ---------------------------------------------------------------------------------------------- the art
  // the 3D style (1 px = 1 world px): painted with the engine's painter and outlined like every prop
  const PAL = {
    shovel: { G: "#6e4426", H: "#c98a52", h: "#8a5a30", M: "#c4c8d4", m: "#7c8296", L: "#f0f2f8" },
    tmap: { P: "#efe0b8", L: "#fbf3dc", p: "#c8b07a", d: "#a08050", q: "#7a3ab8", Q: "#b07ae8" },
    tmapOld: { P: "#c9ae7c", L: "#dcc79a", p: "#9a7e50", d: "#5e4430", q: "#6a3a98", Q: "#a070d8", x: "#3a2416" },
    gold: { Y: "#ffd34a", y: "#fff3a0", o: "#c8902a", O: "#9a6a1c" },
    pendant: { c: "#e8d080", g: "#b88424", G: "#ffd34a", R: "#d8482a", r: "#ff8a3a", E: "#ffe6a8" },
    letter: { W: "#f6efdc", w: "#d8ccae", q: "#7a3ab8", Q: "#b07ae8" },
  };
  const ROWS3 = {
    shovel: { pal: "shovel", ax: 11, ay: 5, rows: ["GG.............mLMm...", "G.HHHHHHHHHHHmmLMMMMm.", "GGhhhhhhhhhhhmMMMMMMm.", "...............mMMMMm.", "................mmmm.."] },
    tmap: { pal: "tmap", ax: 6, ay: 5, rows: ["dpPPPPqPPPpd", "dPLLLLQLLLPd", "dpPPPPqPPPpd", ".dppppqpppd.", "......qQ....", ".....q..q..."] },
    tmapOld: { pal: "tmapOld", ax: 6, ay: 5, rows: ["dpPxPPqPPPpd", "dPLLLLQLxLPd", "dpPPPPqPPPpd", ".dpxppqpppd.", "......qQ....", ".....q..q..."] },
    gold: { pal: "gold", ax: 5, ay: 5, rows: ["....YY....", "..YyYYyY..", ".YYoYYYoYY", "YyYYYyYYYo", ".oOoooOoo."] },
    pendant: { pal: "pendant", ax: 4, ay: 8, rows: ["..cc.cc..", ".c.....c.", ".c.....c.", "..c...c..", "...gGg...", "..gRrRg..", "..gRERg..", "...gRg...", "....g...."] },
    letter: { pal: "letter", ax: 5, ay: 6, rows: ["WWWWWWWWWWW", "WwWWWWWWWwW", "WWwWWWWWwWW", "WWWwWqWwWWW", "WWWWqQqWWWW", "WWWWWqWWWWW", "wwwwwwwwwww"] },
    // (the yarns, bubblegum and emberthread: the shared yarn ball painter, shared/yarn-ball.js)
  };
  // the 2D style's little versions (render2d outlines them like its apples and pebbles)
  const ROWS2 = {
    shovel: { pal: "shovel", rows: ["GHHHHHHHmMm", "G.hhhhhhmMm", "........mm."] },
    tmap: { pal: "tmap", rows: ["dPPqPPd", "dppqppd", "...qQ.."] },
    tmapOld: { pal: "tmapOld", rows: ["dPxqPPd", "dppqpxd", "...qQ.."] },
    gold: { pal: "gold", rows: [".YyY.", "YYoYY", ".ooo."] },
    pendant: { pal: "pendant", rows: [".c.c.", "..g..", ".gRg.", "..g.."] },
    letter: { pal: "letter", rows: ["WWWWWW", "WwqqwW", "wwwwww"] },
  };
  const artOf = (key) => { const s = String(key); if (s === "tmap:relic") return "tmapOld"; if (s.startsWith("tmap")) return "tmap"; return ROWS3[s] ? s : null; };
  const big = {};
  function bigSprite(key) {
    if (key in big) return big[key];
    const a = ROWS3[artOf(key)]; if (!a) return (big[key] = null);
    const C = P.Props.canvas(a.rows[0].length + 2, a.rows.length + 2); C.map(a.rows, 1, 1, PAL[a.pal]); C.outline();
    return (big[key] = { w: C.w, h: C.h, px: C.px, ax: a.ax + 1, ay: a.ay + 1 });
  }
  const _sprite = P.Props.sprite.bind(P.Props);
  P.Props.sprite = (kind, state) => (artOf(kind) ? bigSprite(String(kind)) : _sprite(kind, state));
  const _key = P.Props.key;
  const mapIdOf = (o) => String(o?.variant ?? "").split("~")[1] || "gold";
  P.Props.key = (o) => (o?.kind === "tmap" ? "tmap:" + mapIdOf(o) : _key(o));
  V.Small2D = V.Small2D || {};
  for (const [k, a] of Object.entries(ROWS2)) if (k !== "tmapOld") V.Small2D[k] = { rows: a.rows, pal: PAL[a.pal] };
  V.Small2D["tmap:gold"] = V.Small2D["tmap:steel"] = V.Small2D.tmap;
  V.Small2D["tmap:relic"] = { rows: ROWS2.tmapOld.rows, pal: PAL.tmapOld };
  // the satchel icons
  const ICONS = {
    shovel: { pal: PAL.shovel, rows: [".........GG", "........G.G", ".......HGG.", "......H....", ".....H.....", "..mmH......", ".mMLm......", "mMLMm......", "mMMm.......", ".mm........"] },
    tmap: { pal: PAL.tmap, rows: ["..........", ".dPPPPPPd.", ".dLLqLLLd.", ".dPPqPPPd.", ".dppqpppd.", "..ddqQdd..", "...q..q..."] },
    tmapOld: { pal: PAL.tmapOld, rows: ["..........", ".dPPxPPPd.", ".dLLqLxLd.", ".dPxqPPPd.", ".dppqpppd.", "..ddqQdd..", "...q..q..."] },
    gold: { pal: PAL.gold, rows: ["...YYY....", "..YyyYY...", "..YYYYo...", ".YYYYooYY.", "YyYYoYyYYY", "YYYooYYYYo", ".ooo.oooo."] },
    pendant: { pal: PAL.pendant, rows: ROWS3.pendant.rows },
    letter: { pal: PAL.letter, rows: ROWS3.letter.rows },
  };
  const iconKey = (k) => (k === "tmap~relic" ? "tmapOld" : String(k).startsWith("tmap") ? "tmap" : ICONS[k] ? k : null);
  const icons = {};
  const _icon = INV.iconURL;
  INV.iconURL = (kind) => {
    const ik = iconKey(kind); if (!ik) return _icon(kind);
    if (icons[ik]) return icons[ik];
    if (!root.document) return "";
    const a = ICONS[ik], C = P.Props.canvas(a.rows[0].length + 2, a.rows.length + 2); C.map(a.rows, 1, 1, a.pal); C.outline();
    return (icons[ik] = P.Props.toCanvas(C).toDataURL());
  };
  // ---- canvases for what this file draws itself (cached; a handful)
  const cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.imageSmoothingEnabled = false; return [c, g]; };
  const art2dC = {};
  function small2d(key) {   // a 2D little sprite as a canvas, outlined in the old style's ink
    if (art2dC[key]) return art2dC[key];
    const a = V.Small2D[key]; if (!a) return null;
    const w = a.rows[0].length + 2, h = a.rows.length + 2, [c, g] = cv(w, h), on = (x, y) => a.rows[y - 1]?.[x - 1] && a.rows[y - 1][x - 1] !== ".";
    a.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && a.pal[ch]) { g.fillStyle = a.pal[ch]; g.fillRect(x + 1, y + 1, 1, 1); } }));
    g.fillStyle = "#2a1c24";
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) g.fillRect(x, y, 1, 1);
    return (art2dC[key] = { c, w, h });
  }
  const art3dC = {};
  function big3d(key) { if (art3dC[key]) return art3dC[key]; const sp = bigSprite(key); if (!sp) return null; return (art3dC[key] = { c: P.Props.toCanvas(sp), ax: sp.ax, ay: sp.ay, w: sp.w, h: sp.h }); }
  // the chests: an iron-bound box (gold), a cloth bundle tied with rope (steel), an old chest glowing at the seams (relic)
  const CHEST = {
    gold: { pal: { b: "#4a2e1a", W: "#b07a46", w: "#8a5a30", I: "#a8aebc", i: "#5a6072", Y: "#ffd34a", y: "#fff3a0", o: "#c8902a" },
      shut: ["..bbbbbbbbbb..", ".bWWWWWWWWWWb.", "bWwwwiwwiwwwWb", "bIIIIIIIIIIIIb", "bwwwwiYYiwwwwb", "bWWWWiYyiWWWWb", "bwwwwiwwiwwwwb", "bWWWWiwwiWWWWb", "bwwwwiwwiwwwwb", "bbbbbbbbbbbbbb"],
      open: [".bbbbbbbbbbbb.", "bWWWWWWWWWWWWb", "bwwwwiwwiwwwwb", "bIIIIIIIIIIIIb", "bYyYYoYYyYYoYb", "bWWWWiYyiWWWWb", "bwwwwiwwiwwwwb", "bWWWWiwwiWWWWb", "bwwwwiwwiwwwwb", "bbbbbbbbbbbbbb"] },
    steel: { pal: { k: "#4a5478", c: "#7f8db4", C: "#b4c2e2", r: "#c8a060", R: "#8a6a3a", M: "#eef4ff", m: "#9aaacc" },
      shut: ["....r..r.....", "...rCr.rr....", "..CCCrrCCC...", ".CCcccrcccCC.", "CCccccrccccCk", "CcccccRcccckk", "kccccrcrccckk", ".kkkkkkkkkkk."],
      open: [".............", "..C.......C..", ".CCcMm.Mm.cC.", "CCcMMmMMmMcCk", "CcccMmcMmcccC", "kCcccccccccCk", ".kkkkkkkkkkk."] },
    relic: { pal: { d: "#3e2618", D: "#6a4630", g: "#b88424", G: "#ffd34a", e: "#ffb060", E: "#fff0c0" },
      shut: ["..dddddddddddd..", ".dDDDDDDDDDDDDd.", "dDgDDDDDDDDDDgDd", "dDDDDDDDDDDDDDDd", "deeeeeeeeeeeeeed", "dgddddddGGddddgd", "dDDDDDDGeeGDDDDd", "dDDDDDDDGGDDDDDd", "dDDDDDDDDDDDDDDd", "dgDDDDDDDDDDDDgd", "dddddddddddddddd"],
      open: ["dDDDDDDDDDDDDDDd", "dDgDDDDDDDDDDgDd", "dDDDDDDDDDDDDDDd", "dddddddddddddddd", "deEEEEEEEEEEEEed", "dgddddddGGddddgd", "dDDDDDDGddGDDDDd", "dDDDDDDDGGDDDDDd", "dDDDDDDDDDDDDDDd", "dgDDDDDDDDDDDDgd", "dddddddddddddddd"] },
  };
  const chestC = {};
  function chestArt(kind, open, k) {
    const key = kind + (open ? "o" : "s") + k; if (chestC[key]) return chestC[key];
    const a = CHEST[kind], rows = open ? a.open : a.shut, C = P.Props.canvas(rows[0].length + 2, rows.length + 2); C.map(rows, 1, 1, a.pal); C.outline();
    let c = P.Props.toCanvas(C);
    if (k !== 1) { const w = Math.max(3, Math.round(C.w * k)), h = Math.max(3, Math.round(C.h * k)), [c2, g2] = cv(w, h); g2.drawImage(c, 0, 0, w, h); c = c2; }
    return (chestC[key] = { c, w: c.width, h: c.height });
  }
  // a dug hole (size 0..1) and the little heap of dirt beside it, per style
  const holeC = {};
  function holeArt(step, k) {
    const key = step + "|" + k; if (holeC[key]) return holeC[key];
    const sz = step / 6, rx = (3 + 5 * sz) * k, ry = Math.max(1.2, rx * 0.45), mx = (2 + 4 * sz) * k, my = Math.max(1, mx * 0.5);
    const W = Math.ceil(rx * 2 + mx * 2 + 6 * k + 4), H = Math.ceil(Math.max(ry, my * 2) * 2 + 6), [c, g] = cv(W, H);
    const cx = Math.round(rx + 2), cy = Math.round(H / 2);
    const ell = (x0, y0, a, b, col) => { g.fillStyle = col; for (let y = Math.floor(-b); y <= Math.ceil(b); y++) { const w = Math.round(a * Math.sqrt(Math.max(0, 1 - (y / b) ** 2))); if (w > 0) g.fillRect(Math.round(x0 - w), Math.round(y0 + y), w * 2, 1); } };
    ell(cx, cy, rx + 1, ry + 0.8, "#8e6640");                     // the churned rim
    ell(cx, cy, rx, ry, "#5a3c24");                              // the hole
    ell(cx, cy + Math.max(0.5, ry * 0.25), rx * 0.78, ry * 0.7, "#3a2616");   // its deep part
    const hx = cx + rx + mx * 0.6 + 1, hy = cy - 1;              // the heap to the right (where the clods land)
    if (sz > 0.05) { ell(hx, hy, mx, my, "#8e6640"); ell(hx - mx * 0.15, hy - my * 0.35, mx * 0.7, my * 0.6, "#b48a5c"); g.fillStyle = "#d0aa78"; g.fillRect(Math.round(hx - mx * 0.3), Math.round(hy - my * 0.6), 1, 1); }
    return (holeC[key] = { c, cx, cy });
  }

  // ---------------------------------------------------------------------------------------------- the sounds
  // (made from the homestead's own synth: short, soft and major-key)
  function tones(game, list, o = {}) { const A = game.audio; if (!A?.ready || game.muted) return; try { list.forEach(([f, d, dl, vol, type]) => A.tone({ type: type ?? "sine", f0: f, dur: d, vol: (vol ?? 0.035) * (o.k ?? 1), delay: dl })); } catch { /* not unlocked */ } }
  function noise(game, o) { const A = game.audio; if (!A?.ready || game.muted) return; try { A.noise(o); } catch { /* */ } }
  const SND = {
    chff: (g) => { noise(g, { dur: 0.16, vol: 0.05, type: "lowpass", f0: 900, f1: 260 }); noise(g, { dur: 0.08, vol: 0.025, type: "bandpass", f0: 1900, q: 1.2, delay: 0.03 }); },
    toss: (g) => { noise(g, { dur: 0.22, vol: 0.03, type: "bandpass", f0: 700, f1: 1500, q: 1.4 }); for (let i = 0; i < 4; i++) noise(g, { dur: 0.03, vol: 0.022, type: "lowpass", f0: 1100, delay: 0.32 + i * 0.05 }); },
    chime: (g) => tones(g, [[784, 0.5, 0, 0.03], [1175, 0.5, 0.09, 0.028], [1568, 0.7, 0.18, 0.024]]),
    tada: (g) => tones(g, [[523, 0.12, 0, 0.04, "triangle"], [659, 0.12, 0.08, 0.04, "triangle"], [784, 0.12, 0.16, 0.04, "triangle"], [1047, 0.5, 0.26, 0.045, "triangle"], [1568, 0.6, 0.3, 0.02]]),
    coin: (g) => tones(g, [[1568, 0.08, 0, 0.03], [2093, 0.16, 0.06, 0.03]]),
    hum: (g) => tones(g, [[110, 1.6, 0, 0.03, "triangle"], [165, 1.4, 0.2, 0.018], [220, 1.2, 0.5, 0.012]]),
    gasp: (g) => { try { g.pipAudio?.noise?.({ dur: 0.34, vol: 0.04, type: "bandpass", f0: 1200, f1: 2400 }); } catch { /* */ } },
  };

  // ---------------------------------------------------------------------------------------------- the game side
  function install(game) {
    const { pc, world, vil, inv } = game, L = vil.L;
    const sfx = (n, at = pc) => game.audio.sfx(n, { x: at.x, y: at.y });
    const say = (t, m = "happy") => pc.say(t, m);
    // ---- the save
    const st = store.get(KEY, null) ?? {};
    st.t0Played = +st.t0Played || 0; st.delivered ??= {}; st.dug ??= {}; st.holes = Array.isArray(st.holes) ? st.holes.slice(-MAX_HOLES) : [];
    st.seen ??= {}; st.prog ??= {}; st.loot = Array.isArray(st.loot) ? st.loot.slice(0, 20) : [];
    st.due ??= {};
    // (a save from the old fixed schedule: the steel / relic times it rolled no longer count; the chain sets them)
    if (st.chain !== 1) { st.chain = 1; for (const id of ["steel", "relic"]) if (!st.delivered[id]) delete st.due[id]; }
    if (!(st.due.gold > 0)) { const F = TN("first", SCHED.first); st.due.gold = Math.round(rnd(F[0], F[1])); }
    // the next map's time, once the spot before it is dug (in play seconds, on the same saved clock: a reload resumes it)
    const armNext = (dugId) => { const nx = IDS.find((k) => PREV[k] === dugId); if (nx && !st.delivered[nx] && !(st.due[nx] > 0)) { const G = TN("gap", SCHED.gap); st.due[nx] = Math.round(st.t0Played + rnd(G[0], G[1])); } };
    for (const id of IDS) if (st.dug[id]) armNext(id);
    let dirty = false, saveT = 0;
    const lootObjs = new Map();   // lootId → the world thing (still lying there?)
    function save() {
      dirty = false; saveT = 0;
      for (const l of st.loot) { const o = lootObjs.get(l.id); if (o) { l.x = Math.round(o.x); l.y = Math.round(o.y); } }
      store.set(KEY, st);
    }
    const T = { state: st, spots: SPOTS, SCHED, isOpen: false, found: {}, flight: null, drops: [], chests: [], dig: null };
    game.treasure = T;
    const count = (kind) => inv.slots.reduce((n, s) => n + (s?.kind === kind ? s.n : 0), 0);
    const hasShovel = () => count("shovel") > 0;
    const known = (id) => Boolean(st.seen[id] || count("tmap~" + id));
    const navFree = (x, y) => !vil.nav || vil.nav.free(x, y, { id: "pip" });
    const inYard = (x, y) => x > L.bounds.x0 + 16 && x < L.bounds.x1 - 16 && y > L.backY + 6 && y < L.bounds.y1 - 12;
    const openGround = (x, y) => inYard(x, y) && navFree(x, y) && !(vil.zAt?.(x, y) > 0.3);
    // the spots: nudged onto open ground if the layout ever changes under them
    for (const s of Object.values(SPOTS)) if (!openGround(s.x, s.y)) { for (let r = 4; r < 60; r += 4) { const a = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [s.x + Math.cos(i * 0.785) * r, s.y + Math.sin(i * 0.785) * r * 0.6]).find(([x, y]) => openGround(x, y)); if (a) { s.x = Math.round(a[0]); s.y = Math.round(a[1]); break; } } }

    // ---- the world at the start: the shovel (if he hasn't got it), any map he's lost, any loot still lying about
    function spawnItem(kind, x, y, o = {}) {
      const ob = inv.spawn(kind, x, y);
      if (o.amount > 1) { ob.amount = o.amount; ob.title = `Gold coins ×${o.amount}`; }
      if (o.bp) { ob.bp = o.bp; ob.page = o.page; ob.title = o.title ?? "Pattern page"; }
      if (kind.startsWith("tmap")) ob.title = INV.ITEMS[kind]?.name;
      return ob;
    }
    if (!hasShovel() && !world.all().some((o) => o.kind === "shovel")) { const s = spawnItem("shovel", SHOVEL_AT.x, SHOVEL_AT.y); s.home = true; }
    for (const id of IDS) { const d = st.delivered[id]; if (d && !st.dug[id] && !count("tmap~" + id) && !world.all().some((o) => o.kind === "tmap" && mapIdOf(o) === id)) spawnItem("tmap~" + id, d.x, d.y); }
    INV.ITEMS.sword ??= { name: "Dawnbringer", stack: 1, lines: ["Whoa…"] };   // (arms.js knows it properly)
    for (const l of st.loot) { const o = spawnItem(l.kind, l.x, l.y, l); lootObjs.set(l.id, o); }

    // ---- the satchel: quest things never leave it; a pile of gold goes in all at once
    const nope = (kind) => { say(kind === "pendant" ? pick(["No way. I'm keeping this safe.", "I can't just toss the pendant!", "This stays with me."]) : pick(["I can't lose this letter.", "This letter's too important!", "Nope. Keeping it."]), "neutral"); sfx("tap"); return false; };
    const cur = () => (inv.isOpen ? inv.sel : inv.hot);
    for (const fn of ["throwOut", "drop", "takeOut"]) { const orig = inv[fn]; inv[fn] = (i = cur(), ...rest) => { const k = inv.slots[i]?.kind; if (QUEST.has(k)) return nope(k); return orig(i, ...rest); }; }
    const _pg = inv.pocketGround;
    inv.pocketGround = (o) => {
      if (o.kind === "gold" && (o.amount ?? 1) > 1) {
        if (!inv.canPocket("gold")) return _pg(o);
        game.doSpecial("pocket", { x: o.x, y: o.y, onEvent: (ev) => { if (ev === "grab" && world.get(o.id)) { world.remove(o.id); inv.add("gold", o.amount); SND.coin(game); } } });
        return true;
      }
      return _pg(o);
    };

    // ---- the purse: next to the hotbar while he has any gold (the same DOM in both styles)
    const purse = document.createElement("div"); purse.className = "tr-purse"; purse.hidden = true; purse.setAttribute("aria-live", "polite"); game.overlay.appendChild(purse);
    let purseN = -1;
    function syncPurse() { const n = count("gold"); if (n === purseN) return; const up = n > purseN && purseN >= 0; purseN = n; purse.hidden = n <= 0; purse.innerHTML = `<img src="${INV.iconURL("gold")}" alt=""><b>${n}</b><small>gold</small>`; purse.title = `${n} gold coins`; if (up) { purse.classList.remove("bump"); void purse.offsetWidth; purse.classList.add("bump"); } }
    inv.onRender.push(syncPurse); syncPurse();

    // ---------------------------------------------------------------------------------------------- holes
    function holeAt(x, y, r = 6) { return st.holes.find((h) => Math.hypot(h.x - x, (h.y - y) * 1.4) < r) ?? null; }
    function newHole(x, y) {
      while (st.holes.length >= MAX_HOLES) st.holes.shift();   // (the oldest closes)
      const h = { x: Math.round(x), y: Math.round(y), size: 0, age: 0 }; st.holes.push(h); dirty = true; return h;
    }
    T.drawGround = (c, sx, sy, k, style) => {
      for (const h of st.holes) {
        const step = clamp(Math.round(h.size * 6), 0, 6), a = h.age > HOLE_LIFE - 8 ? clamp((HOLE_LIFE - h.age) / 8, 0, 1) : 1; if (a <= 0) continue;
        const art = holeArt(step, k);
        c.globalAlpha = a; c.drawImage(art.c, Math.round(sx(h.x) - art.cx), Math.round(sy(h.y) - art.cy)); c.globalAlpha = 1;
        // full of rain after the storm (aftermath.js): a muddy pool that holds the sky and mirrors whoever passes
        if (h.water > 0 && game.after?.holeWater) { game.after.holeWater(c, h, sx, sy, k, style); continue; }
        // a worm saying hello from the bottom
        if (h.worm > 0) { const X = Math.round(sx(h.x)), Y = Math.round(sy(h.y)), up = Math.sin(game.t * 6) > 0 ? 1 : 0, u = Math.max(1, Math.round(k * 1.6)); c.fillStyle = "#e88a9a"; c.fillRect(X - u, Y - u * (2 + up), u, u * (2 + up)); c.fillRect(X, Y - u * (3 + up), u, u); c.fillStyle = "#1d1630"; c.fillRect(X, Y - u * (3 + up), Math.max(1, Math.round(u / 2)), Math.max(1, Math.round(u / 2))); }
      }
    };

    // ---------------------------------------------------------------------------------------------- digging
    function spotNear(x = pc.x, y = pc.y, k = 1) {
      let best = null;
      for (const s of Object.values(SPOTS)) { if (st.dug[s.id] || !known(s.id)) continue; const d = Math.hypot(x - s.x, (y - s.y) * 1.3); if (d < NEAR * k && (!best || d < best.d)) best = { s, d }; }
      return best?.s ?? null;
    }
    // dig right here (where his shovel goes in: just in front of his feet, toward the camera; he faces it to dig)
    function startDig(x = pc.x, y = pc.y + 6) {
      if (!hasShovel()) { say("I need something to dig with…", "neutral"); return false; }
      if (game.busyMove() || T.dig) return false;
      if (pc.carrying) { say("My hands are full!", "neutral"); return false; }
      if (!["idle", "walk", "run", "fidget", "tiptoe"].includes(pc.state) && pc.state !== "village") return false;
      if (vil.zAt?.(pc.x, pc.y) > 0.3) { say(pick(["Not on the porch!", "Mom would not like a hole in the porch."]), "neutral"); return false; }
      if (!openGround(x, y)) { say(pick(["Can't dig here.", "Too hard here."]), "neutral"); return false; }
      const spot = spotNear(pc.x, pc.y);
      const hole = holeAt(x, y) ?? newHole(x, y);
      hole.age = Math.min(hole.age, 1); hole.worm = 0;
      const need = spot ? Math.max(1, SCOOPS - (st.prog[spot.id] ?? 0)) : 2 + (Math.random() < 0.5 ? 1 : 0);
      const D = { spot, hole, need, n: 0, done: false };
      const ok = game.doSpecial("dig", { until: 999, onEvent: (ev) => onDigEvent(D, ev), onDone: () => endDig(D) });
      if (!ok) return false;
      T.dig = D;
      return true;
    }
    function onDigEvent(D, ev) {
      const h = D.hole;
      if (ev === "plant") { SND.chff(game); for (let i = 0; i < 2; i++) vil.parts.push({ type: "dust", x: h.x + rnd(-3, 3), y: h.y, z: 1, vx: rnd(-14, 14), vy: 0, vz: rnd(4, 10), t: 0, life: 0.5, s: 1.2, c: "#c8a878" }); }
      if (ev === "chff") SND.chff(game);
      if (ev !== "scoop" || D.done) return;
      D.n++;
      if (D.spot) { st.prog[D.spot.id] = (st.prog[D.spot.id] ?? 0) + 1; h.size = Math.min(1, Math.max(h.size, st.prog[D.spot.id] / SCOOPS)); }
      else h.size = Math.min(0.55, h.size + 0.18);
      h.age = 0; dirty = true;
      SND.toss(game);
      // the clods fly off the blade to his left (the screen's right) and land on the heap
      for (let i = 0; i < 9; i++) vil.parts.push({ type: "crumb", x: h.x + rnd(-2, 3), y: h.y + rnd(-1, 1), z: rnd(14, 22), vx: rnd(16, 44), vy: rnd(-4, 4), vz: rnd(30, 70), grav: 260, t: 0, life: rnd(0.8, 1.1), c: pick(["#8e6640", "#b48a5c", "#6a4a2e", "#a07850"]) });
      vil.parts.push({ type: "dust", x: h.x + 10, y: h.y, z: 1, vx: 10, vy: 0, vz: 6, t: 0, life: 0.6, s: 1.6, c: "#c8a878" });
      if (D.n >= D.need) { D.done = true; if (game.special?.anim === "dig") game.special.until = 0.15; }
    }
    function endDig(D) {
      T.dig = null; dirty = true;
      if (!D.done) return;   // (walked off: the hole stays a while)
      if (D.spot) return setTimeout(() => reveal(D.spot.id, D.hole), 0);
      // anywhere else: a worm, a pebble, or just dirt
      const r = Math.random(), h = D.hole, pebbles = world.all().filter((o) => o.kind === "pebble" && !o.held).length;
      if (r < 0.28) { h.worm = 1; h.wormT = 5; say(pick(["Oh! Hi there, wormy!", "A worm! Hello, little guy.", "Sorry, wormy! Didn't mean to wake you."]), "happy"); }
      else if (r < 0.5 && pebbles < 6) { const o = world.add({ kind: "pebble", x: h.x + 6, y: h.y + 2 }); o.z = 2; o.vz = 70; o.vx = 22; o.vy = 6; o.falling = true; say(pick(["Ooh, a shiny pebble!", "A pebble! A shiny one."]), "excited"); sfx("pop", h); }
      else say(pick(["Just dirt.", "Nothing but dirt.", "Dirt. Lots of dirt."]), "neutral");
    }
    // the catalogue yarns (bubblegum, emberthread): Pip shows one off; next to Mom, she answers
    const YARN_SAY = {
      bubblegum: { pip: ["Bubblegum yarn! It smells like strawberries!", "Look how stretchy it is! Boing!"], mom: ["Bubblegum yarn? Well, I never! I don't know a pattern for that one yet, sweetie.", "Ha! It's sticky! Let me think on a pattern for it… and don't chew it!"] },
      emberthread: { pip: ["It's warm, like the pendant…", "It glows like a little campfire."], mom: ["Oh my… it's warm, like it's got a little fire inside. I don't know a pattern for this yet. Give me time.", "Emberthread… my grandmother told stories about it. I'll need a very special pattern."] },
    };
    T.showYarn = (kind) => {
      const L2 = YARN_SAY[kind]; if (!L2) return false;
      const mom = vil.npcs?.mom;
      if (mom?.visible && !mom.inside && !pc.inside && Math.hypot(mom.x - pc.x, mom.y - pc.y) < 48) { say(pick(L2.pip), "excited"); setTimeout(() => vil.say?.("mom", pick(L2.mom), "happy"), 1500); }
      else say(pick(L2.pip), "happy");
      return true;
    };
    T.useShovel = () => startDig();
    T.digAt = (x, y) => startDig(x, y);
    // (for held.js: clicking the ground with the shovel in hand digs right there; k widens the reach round an X)
    T.spotNear = (x, y, k = 1) => spotNear(x, y, k);
    T.canDig = (x, y) => openGround(x, y);

    // ---------------------------------------------------------------------------------------------- the treasure
    const LOOT = {
      gold: () => [...Array.from({ length: 4 }, () => ({ kind: "gold", amount: 3 })), { kind: "pebble" }, ...(INV.ITEMS.pipeBriar ? [{ kind: "pipeBriar" }] : [])],   // (the Captain's Briar Pipe, for GrandPip: gifts.js)
      steel: () => { const b = V.Tailoring?.BLUEPRINTS?.steelHelm ?? game.tailor?.BLUEPRINTS?.steelHelm, out = Array.from({ length: 3 }, () => ({ kind: "steelYarn" })); for (let p = 1; p <= (b?.pages ?? 0); p++) out.push({ kind: "page", bp: "steelHelm", page: p, title: `Pattern page (${b.name ?? "Steel helm"})` }); return out; },
      relic: () => [{ kind: "pendant" }, { kind: "sword" }, { kind: "letter" }],   // (the owner: the only yarn found for now is the Moonsteel; bubblegum / emberthread wait for later)
    };
    const onFound = {};
    T.onFound = (id, fn) => { (onFound[id] ??= []).push(fn); };
    function reveal(id, hole) {
      if (T.chests.some((c) => c.id === id)) return;
      st.dug[id] = true; armNext(id); dirty = true; save();
      // (the owner: a map that's found its treasure is used up: out of the satchel, and off the ground if it was dropped)
      { const i = inv.slots.findIndex((sl) => sl?.kind === "tmap~" + id); if (i >= 0) { inv.take(i); inv.sync?.(); }
        for (const o of world.all()) if (o.kind === "tmap" && mapIdOf(o) === id) world.remove(o.id);
        vil.parts.push({ type: "word", text: "MAP USED UP", x: pc.x, y: pc.y, z: 48, vx: 0, vy: 0, vz: 8, t: 0, life: 1.6, c: "#e8d8b0", s: 1 }); }
      const h = hole ?? { x: SPOTS[id].x, y: SPOTS[id].y + 4 };
      h.size = 1;
      // out it pops, in an arc to just beside the hole
      const side = openGround(h.x - 14, h.y + 3) ? -1 : 1;
      const ch = { id, x: h.x, y: h.y, x0: h.x, y0: h.y, x1: h.x + side * 14, y1: h.y + 3, z: -4, t: 0, open: 0, spilled: false, glow: id === "relic" ? 1 : 0 };
      T.chests.push(ch);
      SND.tada(game); sfx("pop", h);
      for (let i = 0; i < 8; i++) vil.parts.push({ type: "sparkle", x: h.x + rnd(-10, 10), y: h.y + rnd(-3, 3), z: rnd(4, 20), vx: 0, vy: 0, vz: rnd(8, 20), t: 0, life: rnd(0.6, 1.1), c: id === "relic" ? "#ffb060" : "#fff1a8" });
      vil.parts.push({ type: "word", text: id === "relic" ? "!!!" : "TA-DA!", x: h.x, y: h.y, z: 34, vx: 0, vy: 0, vz: 10, t: 0, life: 1.4, c: id === "relic" ? "#ffb060" : "#ffd34a", s: 1 });
      if (id === "relic") {
        // a hush: the music dips (without touching the saved setting), the chest hums, Pip gasps
        const m0 = game.music, low = Math.min(m0, 0.04); game.music = low; setTimeout(() => { if (game.music === low) game.music = m0; }, 9000);
        SND.hum(game);
        setTimeout(() => { SND.gasp(game); say("*gasp*", "surprised"); }, 700);
      } else game.doSpecial("e_excited", { force: true });
    }
    function tickChests(dt) {
      for (const ch of T.chests) {
        ch.t += dt;
        const u = clamp(ch.t / 0.7, 0, 1);
        if (ch.t < 0.9) { ch.x = ch.x0 + (ch.x1 - ch.x0) * u; ch.y = ch.y0 + (ch.y1 - ch.y0) * u; ch.z = -4 + 30 * Math.sin(Math.PI * u) * (1 - u * 0.15) + (u >= 1 ? 0 : 4 * u); if (u >= 1) ch.z = 0; }
        else ch.z = 0;
        if (ch.t >= 0.7 && !ch.landed) { ch.landed = true; sfx("thump", ch); for (let i = 0; i < 3; i++) vil.parts.push({ type: "dust", x: ch.x + rnd(-6, 6), y: ch.y, z: 1, vx: rnd(-16, 16), vy: 0, vz: rnd(4, 9), t: 0, life: 0.5, s: 1.4 }); }
        const openAt = ch.id === "relic" ? 2.2 : 1.4;
        if (ch.t >= openAt && !ch.open) { ch.open = 1; sfx(ch.id === "steel" ? "swish" : "creak", ch); if (ch.id !== "steel") sfx("latch", ch); }
        if (ch.t >= openAt + 0.25 && !ch.spilled) spill(ch);
        ch.fade = ch.t > 45 ? clamp(1 - (ch.t - 45) / 2.5, 0, 1) : 1;
        if (ch.id === "relic" && ch.open) ch.glow = Math.max(0.35, ch.glow - dt * 0.05);
      }
      for (let i = T.chests.length - 1; i >= 0; i--) if (T.chests[i].fade <= 0) T.chests.splice(i, 1);
    }
    function spill(ch) {
      ch.spilled = true;
      const items = LOOT[ch.id]();
      items.forEach((it, i) => {
        if (it.kind === "sword" && !INV.ITEMS.sword) return;
        let a = Math.PI / 2 - (i - (items.length - 1) / 2) * 0.62 + rnd(-0.12, 0.12), d = rnd(18, 26), x = ch.x + Math.cos(a) * d * 1.2, y = ch.y + Math.sin(a) * d * 0.6 + 3;
        if (!openGround(x, y)) { x = ch.x + rnd(-6, 6); y = ch.y + rnd(6, 10); }
        const o = spawnItem(it.kind, ch.x, ch.y, it);
        o.z = 10; o.vz = rnd(70, 100); o.vx = (x - ch.x) * 1.6; o.vy = (y - ch.y) * 1.6; o.falling = true; o.thrown = true; o.spin = it.kind === "sword" ? rnd(-6, 6) : 0;
        const lid = "l" + Date.now().toString(36) + i; st.loot.push({ id: lid, kind: it.kind, x: Math.round(x), y: Math.round(y), amount: it.amount, bp: it.bp, page: it.page, title: it.title }); lootObjs.set(lid, o);
      });
      dirty = true; save();
      for (let i = 0; i < 6; i++) vil.parts.push({ type: "sparkle", x: ch.x + rnd(-8, 8), y: ch.y, z: rnd(6, 16), vx: rnd(-10, 10), vy: 0, vz: rnd(10, 24), t: 0, life: 0.9, c: ch.id === "relic" ? "#ffd27a" : "#fff1a8" });
      if (ch.id === "gold") { SND.coin(game); setTimeout(() => say(pick(["Gold! Real gold!", "I'm rich! …ish!", "Treasure! Real treasure!"]), "excited"), 300); }
      if (ch.id === "steel") setTimeout(() => say("Moonsteel yarn?! Mom's gonna love this!", "excited"), 300);
      if (ch.id === "relic") { SND.chime(game); setTimeout(() => say("A sword… a pendant… and a letter?", "surprised"), 600); }
      for (const fn of onFound[ch.id] ?? []) { try { fn(ch.id, items); } catch (e) { console.warn(e); } }
    }

    // ---------------------------------------------------------------------------------------------- the map birds
    const BIRD = { kind: "bird", v2: true, scripted: true, species: "bluebird", col: "#4f7fd0", col2: "#f0a868", wing: "#3a5ea8" };
    function landingNear() {
      for (let tries = 0; tries < 24; tries++) {
        const a = rnd(0, Math.PI * 2), d = rnd(20, 30), x = pc.x + Math.cos(a) * d, y = pc.y + Math.sin(a) * d * 0.6 + 4;
        if (openGround(x, y) && Math.hypot(x - L.door.x, y - L.porch.y1) > 20) return { x: Math.round(x), y: Math.round(y) };
      }
      for (const [dx, dy] of [[14, 8], [-14, 8], [0, 12], [18, 0], [-18, 0]]) if (openGround(pc.x + dx, pc.y + dy)) return { x: Math.round(pc.x + dx), y: Math.round(pc.y + dy) };
      // (nowhere open near him: the middle of the yard)
      return { x: Math.round((L.yard.x0 + L.yard.x1) / 2), y: Math.round((L.yard.y0 + L.yard.y1) / 2) + 10 };
    }
    function deliver(id) {
      if (T.flight || st.delivered[id]) return false;
      const land = landingNear(), from = pc.x < (L.bounds.x0 + L.bounds.x1) / 2 ? 1 : -1;
      const b = { ...BIRD, x: land.x + from * 230, y: land.y - 24, z: 80, land: { x: land.x, y: land.y, z: 0, where: "ground" }, state: "fly", pose: "sit", face: -from, flap: 0, ph: rnd(0, 6), t: 0, life: 999, burst: 99, vx: 0, vz: 0, next: 9, stay: 99, delay: 0 };
      vil.critters.push(b);
      T.flight = { id, bird: b, land, from, phase: "in", t: 0 };
      st.delivered[id] = { x: land.x, y: land.y, pending: true }; dirty = true; save();
      return true;
    }
    function tickFlight(dt) {
      const F = T.flight; if (!F) return;
      const b = F.bird; F.t += dt; b.burst = 99; b.vx = 0; b.vz = 0;   // (the core leaves a bursting bird where we put it)
      if (F.phase === "in") {
        const tx = F.land.x, ty = F.land.y, tz = 46, dx = tx - b.x, dy = ty - b.y, dz = tz - b.z, d = Math.hypot(dx, dy, dz);
        b.face = Math.sign(dx) || b.face;
        if (d < 2) { F.phase = "drop"; F.t = 0; b.x = tx; b.y = ty; b.z = tz; }
        else { const sp = Math.min(90, 26 + d * 0.9); b.x += dx / d * sp * dt; b.y += dy / d * sp * dt; b.z += dz / d * sp * dt + Math.sin(F.t * 5) * 6 * dt; }
        if (F.t > 0.3 && !F.chirp1) { F.chirp1 = true; sfx("bird", b); }
      } else if (F.phase === "drop") {
        b.z = 46 + Math.sin(F.t * 9) * 1.5;   // (a hover, wings going)
        if (F.t > 0.35) {
          // it lets go: the map tumbles down; the bird's off
          sfx("bird", b); sfx("flutter", b);
          T.drops.push({ id: F.id, x: b.x, y: b.y, z: b.z - 4, vz: -6, ang: 0, spin: rnd(5, 8) * (Math.random() < 0.5 ? -1 : 1), t: 0, x0: b.x });
          b.burst = 0; b.leaving = true; b.vx = -F.from * rnd(65, 80); b.vz = 38; b.face = Math.sign(b.vx);
          T.flight = null;
        }
      }
    }
    function tickDrops(dt) {
      for (const m of T.drops) {
        m.t += dt;
        // a quick tumble, then it drifts down rocking like a leaf
        m.spin *= 1 - dt * 1.4; m.ang += m.spin * dt;
        const rock = Math.sin(m.t * 3.2); if (Math.abs(m.spin) < 1.2) m.ang += (rock * 0.5 - m.ang) * Math.min(1, dt * 4);
        m.vz = Math.max(-26, m.vz - 40 * dt); m.z += m.vz * dt; m.x = m.x0 + Math.sin(m.t * 3.2) * 6 * Math.min(1, m.z / 20);
        if (m.z <= 0) {
          m.z = 0; m.done = true;
          const o = spawnItem("tmap~" + m.id, m.x, m.y); o.z = 0;
          st.delivered[m.id] = { x: Math.round(o.x), y: Math.round(o.y) }; dirty = true; save();
          sfx("pat", o); vil.parts.push({ type: "dust", x: o.x, y: o.y, z: 1, vx: 0, vy: 0, vz: 4, t: 0, life: 0.4, s: 1 });
          // Pip notices (he turns to look; his lines about it follow, a few seconds apart: mapLines below)
          if (Math.hypot(pc.x - o.x, pc.y - o.y) < 160) {
            if (!game.busyMove()) { const dx = o.x - pc.x, dy = o.y - pc.y; if (Math.hypot(dx, dy) > 1 && pc.dirOf) pc.dir = pc.dirOf(dx, dy); }
            pc.mood = "excited"; pc.moodT = 2;
          }
          queueMapLines(m.id);
        }
      }
      for (let i = T.drops.length - 1; i >= 0; i--) if (T.drops[i].done) T.drops.splice(i, 1);
    }
    // ---- what Pip says when a map lands: two lines each, a few seconds apart, once per map (st.said: how many of a
    // map's lines he's said). They wait their turn: never over another of his lines (game.pipSaid), a cutscene, the
    // letter or the storm, or an open map; once he's picked that map up, what's left of its lines is dropped.
    const MAP_LINES = {
      gold: [["What's that over there on the ground?", "neutral"], ["Looks like some kind of paper rolled up over there… I wonder where that came from…", "neutral"]],
      steel: [["That looks like another treasure map!", "excited"], ["Whoa, where are these maps coming from? I better go check it out!", "excited"]],
      relic: [["Another one?! Somebody really wants me to find something…", "excited"], ["This one looks really old… I better go see!", "neutral"]],
    };
    // (C27: tuned lines replace a map's two only when they're [text, mood] pairs)
    const linesOk = (L) => Array.isArray(L) && L.length > 0 && L.every((x) => Array.isArray(x) && typeof x[0] === "string" && x[0] && typeof (x[1] ?? "") === "string");
    const mapLines = () => { const m = TN("mapLines", MAP_LINES); if (m === MAP_LINES) return MAP_LINES; const o = {}; for (const k of Object.keys(MAP_LINES)) o[k] = linesOk(m[k]) ? m[k] : MAP_LINES[k]; return o; };
    st.said = st.said && typeof st.said === "object" ? st.said : {};
    const lineQ = [];   // { id, i }
    let lineT = 0;
    function queueMapLines(id) {
      const L2 = mapLines()[id]; if (!L2) return;
      for (let i = st.said[id] | 0; i < L2.length; i++) if (!lineQ.some((q) => q.id === id && q.i === i)) lineQ.push({ id, i });
      lineT = Math.max(lineT, 0.7);   // (a beat after it lands: he's turned to look)
    }
    const hushed = () => { const ph = game.story?.state?.().phase; return Boolean(game.paused || game.cutscene?.playing || game.story?.isOpen || T.isOpen || (ph != null && ph !== "idle")); };
    function tickLines(dt) {
      if (!lineQ.length) return;
      if ((lineT -= dt) > 0 || hushed()) return;
      // (his last line still showing: wait for it, then a short breath)
      const ps = game.pipSaid; if (ps && game.t - ps.t < Math.min(2.8, 1.2 + ps.len * 0.04)) { lineT = 0.25; return; }
      const q = lineQ[0];
      if (!world.all().some((o) => o.kind === "tmap" && mapIdOf(o) === q.id && !o.held)) { for (let i = lineQ.length - 1; i >= 0; i--) if (lineQ[i].id === q.id) lineQ.splice(i, 1); return; }
      lineQ.shift();
      const [text, mood] = mapLines()[q.id][q.i] ?? MAP_LINES[q.id][q.i];
      st.said[q.id] = Math.max(st.said[q.id] | 0, q.i + 1); dirty = true;
      say(text, mood);
      lineT = 2.4;
    }
    T.mapLines = { MAP_LINES, queue: lineQ };
    const bedtime = () => Boolean(vil.flags?.bed || vil.flags?.scene === "morning" || /^(bed|morning)$/.test(vil.stage?.name ?? ""));
    const calm = () => !vil.stage?.name && !game.busyMove() && !["lying", "lieDown", "sleep", "sitting"].includes(pc.state);
    // the map that comes next (not delivered yet), or null
    const nextId = () => IDS.find((id) => !st.delivered[id] || st.delivered[id].pending) ?? null;
    function tickSchedule() {
      if (T.flight || T.drops.length) return;
      const t = st.t0Played, id = nextId();
      if (!id) return;
      if (st.delivered[id]?.pending) { delete st.delivered[id]; }   // (a bird that never got there: send another)
      if (PREV[id] && !st.dug[PREV[id]]) return;       // the chain: not before the spot before it is dug up
      if (!(st.due[id] > 0)) { armNext(PREV[id]); return; }
      if (t < st.due[id]) return;
      if (bedtime() || game.house?.inside) return;   // the bedtime and morning scenes win (and indoors: it waits until he's out); an evening player still gets maps
      if (calm() || t >= st.due[id] + 15) deliver(id);   // (a busy moment: it waits for a calm one, a little while at most)
    }

    // ---------------------------------------------------------------------------------------------- near things
    const shovelNear = () => world.all().find((o) => o.kind === "shovel" && !o.held && !(o.z > 0.5) && Math.hypot(o.x - pc.x, (o.y - pc.y) * 1.3) < 18) ?? null;
    let nearId = null, nearSaid = {}, needSaidT = -99, sparkT = 0;
    function tickNear(dt) {
      const s = game.special || T.isOpen ? null : spotNear();
      if (s && nearId !== s.id) {
        nearId = s.id;
        if (game.t - (nearSaid[s.id] ?? -99) > 30) {
          nearSaid[s.id] = game.t; SND.chime(game);
          if (hasShovel()) say("This is the spot!", "excited");
          else if (game.t - needSaidT > 20) { needSaidT = game.t; say("This is the spot! …I need something to dig with…", "neutral"); setTimeout(() => { if (!hasShovel()) say(world.all().some((o) => o.kind === "shovel" && o.home) ? "Wasn't there an old shovel by the garden?" : "Where did I put that shovel?", "neutral"); }, 2600); }
          for (let i = 0; i < 6; i++) vil.parts.push({ type: "sparkle", x: s.x + rnd(-8, 8), y: s.y + rnd(-3, 3), z: rnd(2, 12), vx: 0, vy: 0, vz: rnd(6, 14), t: 0, life: rnd(0.6, 1), c: "#fff1a8" });
        }
      } else if (!s) nearId = null;
      if (s) { sparkT -= dt; if (sparkT <= 0) { sparkT = 0.45; vil.parts.push({ type: "sparkle", x: s.x + rnd(-6, 6), y: s.y + rnd(-2, 2), z: rnd(1, 6), vx: 0, vy: 0, vz: 8, t: 0, life: 0.7, c: "#fff1a8" }); } }
    }
    T.wantsE = () => !game.special && !T.isOpen && Boolean(shovelNear() || spotNear());
    T.press = () => {
      if (T.isOpen) return false;
      const sh = shovelNear();
      if (sh && !pc.carrying) return inv.pocketGround(sh);
      if (spotNear()) { if (!hasShovel()) { say("I need something to dig with…", "neutral"); return true; } startDig(); return true; }
      return false;
    };
    T.prompts = (out) => {
      if (game.special || T.isOpen) return;
      const sh = shovelNear();
      if (sh) { for (let i = out.length - 1; i >= 0; i--) if (out[i].id === "pocketG" && /shovel/i.test(out[i].label)) out.splice(i, 1); out.push({ id: "trShovel", key: "E", label: "Pick up Shovel", x: sh.x, y: sh.y, z: 22, onClick: () => game.press("E") }); }
      const s = spotNear();
      if (s) out.push({ id: "trDig", key: "E / X", label: hasShovel() ? "Dig here!" : "Need a shovel…", x: s.x, y: s.y, z: 22, onClick: () => game.press("E") });
    };

    // ---------------------------------------------------------------------------------------------- the map viewer
    const ov = document.createElement("div"); ov.className = "tr-map"; ov.hidden = true; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", "Treasure map");
    ov.innerHTML = `<div class="tr-sheet"><button type="button" class="tr-x" aria-label="Close the map">✕</button><div class="tr-paper"></div><p class="tr-cap">Esc, X or a click outside closes it · walk to the <b>X</b> and dig!</p></div>`;
    game.overlay.appendChild(ov);
    const paper = ov.querySelector(".tr-paper");
    ov.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); if (!e.target.closest(".tr-paper")) T.closeMap(); });
    ov.addEventListener("contextmenu", (e) => e.preventDefault());
    let openId = null;
    T.openMap = (id) => {
      if (!SPOTS[id]) return false;
      const first = !st.seen[id];
      st.seen[id] = true; dirty = true;
      // sized to fit the stage, drawn at the size it's shown (crisp in a small window and a big one)
      { const W = game.overlay.clientWidth || 640, H = game.overlay.clientHeight || 400, k = Math.min(W * 0.94 / MAP_W, (H - (H < 440 ? 30 : 44)) / MAP_H), w = Math.round(MAP_W * k), h = Math.round(MAP_H * k);
        const mc = mapCanvas(id, L, k * (root.devicePixelRatio || 1)); paper.replaceChildren(mc); mc.style.width = w + "px"; mc.style.height = h + "px"; const sh = ov.querySelector(".tr-sheet"); sh.style.width = paper.style.width = w + "px"; paper.style.height = h + "px"; sh.style.left = Math.round((W - w) / 2) + "px"; sh.style.top = Math.max(4, Math.round((H - h - 26) / 2)) + "px"; }
      ov.dataset.map = id; ov.hidden = false; T.isOpen = true; openId = id;
      sfx("swish");
      if (first) setTimeout(() => say(id === "relic" ? "This one's really old… and burnt at the edges." : id === "steel" ? "Another X! Where's that…" : "X marks the spot!", "excited"), 250);
      return true;
    };
    T.closeMap = () => { if (!T.isOpen) return; ov.hidden = true; T.isOpen = false; openId = null; sfx("swish"); };
    T.onKey = (e) => { if (e.type === "keydown" && !e.repeat && /^(Escape|KeyX|KeyE|KeyI|Enter|Space|KeyM)$/.test(e.code)) T.closeMap(); e.preventDefault?.(); };
    void openId;

    // ---------------------------------------------------------------------------------------------- the pendant, the letter
    T.lookPendant = () => { say(pick(INV.ITEMS.pendant.lines), "happy"); for (let i = 0; i < 3; i++) vil.parts.push({ type: "sparkle", x: pc.x + rnd(-4, 4), y: pc.y, z: rnd(22, 32), vx: 0, vy: 0, vz: 8, t: 0, life: 0.7, c: "#ffb060" }); return true; };
    T.readLetter = () => { if (game.story?.readLetter) return game.story.readLetter(); say("It's sealed with purple wax… I should open it somewhere safe.", "neutral"); return false; };

    // ---------------------------------------------------------------------------------------------- give, drop
    T.give = (kind, n = 1, variant = null) => { const k = variant ?? kind; INV.ensure?.(k); const got = inv.add(k, n); for (let i = got; i < n; i++) spawnItem(k, pc.x + rnd(-8, 8), pc.y + rnd(4, 9)); return got; };
    game.dropItem ??= (kind, x, y, o = {}) => { const ob = spawnItem(o.variant ?? kind, x, y, o); ob.z = 6; ob.vz = 70; ob.vx = rnd(-20, 20); ob.vy = rnd(4, 12); ob.falling = true; ob.thrown = true; return ob; };

    // ---------------------------------------------------------------------------------------------- every frame
    let lootT = 0, emberT = 1;
    T.tick = (dt) => {
      // (the play clock the map birds go by; it waits while game.holdMaps() says so, until the first map has come:
      // Dayspring's tutorial, so a new game's first map never lands in the middle of it)
      if (!(game.holdMaps?.() && !st.delivered.gold)) st.t0Played += dt;
      if (!st.shovel && hasShovel()) {
        st.shovel = "taken"; dirty = true;
        const i = inv.slots.findIndex((q) => q?.kind === "shovel"); if (i >= 0 && i < INV.HOT) inv.setHot(i, true);
        setTimeout(() => say(pick(["A shovel! Now I can dig!", "Ooh, a shovel! Dig, dig, dig!"]), "excited"), 500);
      }
      tickSchedule(); tickFlight(dt); tickDrops(dt); tickLines(dt); tickChests(dt); tickNear(dt);
      for (const h of st.holes) { h.age += dt; if (h.worm > 0) { h.wormT -= dt; if (h.wormT <= 0) h.worm = 0; } }
      for (let i = st.holes.length - 1; i >= 0; i--) if (st.holes[i].age >= HOLE_LIFE && st.holes[i] !== T.dig?.hole) { st.holes.splice(i, 1); dirty = true; }
      // loot picked up: off the list
      lootT -= dt; if (lootT <= 0) { lootT = 1; const n = st.loot.length; st.loot = st.loot.filter((l) => { const o = lootObjs.get(l.id); const here = o && world.get(o.id) === o; if (!here) lootObjs.delete(l.id); return here; }); if (st.loot.length !== n) dirty = true; }
      // Emberthread lying in the grass: a little ember spark drifts up now and then (shared particles, both styles)
      if ((emberT -= dt) <= 0) { emberT = rnd(0.6, 1.1); for (const o of world.all()) if (o.kind === "emberthread" && !o.held && Math.random() < 0.45) vil.parts.push({ type: "sparkle", x: o.x + rnd(-2, 2), y: o.y, z: (o.z ?? 0) + rnd(3, 7), vx: 0, vy: 0, vz: 5, t: 0, life: 0.6, c: pick(["#ffb060", "#ffd34a", "#fff0c0"]) }); }
      saveT += dt; if (saveT > 5 || (dirty && saveT > 1.5)) save();
    };
    addEventListener("pagehide", () => save());

    // ---------------------------------------------------------------------------------------------- drawing (both styles)
    T.ents = (ents, c, sx, sy, k, style) => {
      const two = style === "2d", t = game.t;
      // the shovel lying in the grass: a little glint now and then
      for (const o of world.all()) if (o.kind === "shovel" && !o.held && !(o.z > 0.5)) {
        const ph = (((t + o.x * 0.13) % 3.2) + 3.2) % 3.2; if (ph > 0.5) continue;
        ents.push({ y: o.y + 0.1, d: () => { const s = Math.round((1 - Math.abs(ph - 0.25) * 4) * (two ? 2 : 3)), X = Math.round(sx(o.x + 8)), Y = Math.round(sy(o.y) - (two ? 2 : 4)); c.fillStyle = "#ffffff"; c.fillRect(X, Y - s, 1, s * 2 + 1); c.fillRect(X - s, Y, s * 2 + 1, 1); c.fillStyle = "#fff1a8"; c.fillRect(X - 1, Y - 1, 3, 3); c.fillStyle = "#ffffff"; c.fillRect(X, Y, 1, 1); } });
      }
      const mapArt = (id) => (two ? small2d("tmap:" + id) : big3d("tmap:" + id));
      // the map in the bird's feet
      const F = T.flight;
      if (F) { const b = F.bird, a = mapArt(F.id); if (a) ents.push({ y: two ? 1e6 - 1 : b.y - 0.01, d: () => c.drawImage(a.c, Math.round(sx(b.x) - a.w / 2), Math.round(sy(b.y) - (b.z - 1) * k)) }); }
      // a map tumbling down
      for (const m of T.drops) { const a = mapArt(m.id); if (!a) continue; ents.push({ y: m.z > 30 ? (two ? 1e6 : m.y) : m.y, d: () => { if (m.z < 30) { c.fillStyle = "rgba(20,20,30,.22)"; c.fillRect(Math.round(sx(m.x) - 3 * k), Math.round(sy(m.y)), Math.max(2, Math.round(6 * k)), 1); } c.save(); c.translate(Math.round(sx(m.x)), Math.round(sy(m.y) - m.z * k)); c.rotate(Math.round(m.ang * 4) / 4); c.drawImage(a.c, -Math.round(a.w / 2), -Math.round(a.h / 2)); c.restore(); } }); }
      // the chests
      for (const ch of T.chests) {
        const art = chestArt(ch.id, ch.open, two ? k : 1);
        ents.push({ y: ch.z < 0 ? ch.y - 0.5 : ch.y, d: () => {
          const X = Math.round(sx(ch.x) - art.w / 2), Y = Math.round(sy(ch.y) - ch.z * k - art.h + 1);
          c.globalAlpha = ch.fade ?? 1;
          if (ch.z < 0) { c.save(); c.beginPath(); c.rect(X - 2, Y - 40, art.w + 4, Math.round(sy(ch.y)) - (Y - 40)); c.clip(); c.drawImage(art.c, X, Y); c.restore(); }
          else { c.fillStyle = "rgba(20,20,30,.25)"; c.fillRect(X + 1, Math.round(sy(ch.y)), art.w - 2, Math.max(1, Math.round(2 * k))); c.drawImage(art.c, X, Y); }
          // the old chest's seams (and its open lid) glow, softly pulsing
          if (ch.id === "relic") { const p = (0.55 + 0.45 * Math.sin(t * 3.2)) * ch.glow * (ch.fade ?? 1); c.globalAlpha = 0.6 * p; c.fillStyle = "#ffb060"; c.fillRect(X - 2, Y + Math.round(art.h * 0.35), art.w + 4, Math.max(2, Math.round(3 * k))); if (ch.open) { c.globalAlpha = 0.28 * p; c.fillStyle = "#ffe0a0"; for (let i = 1; i <= 3; i++) c.fillRect(X + Math.round(art.w * 0.2) - i, Y - Math.round(i * 4 * k), Math.round(art.w * 0.6) + i * 2, Math.round(4 * k)); } }
          c.globalAlpha = 1;
        } });
      }
    };

    T.debug = {
      deliver: (id) => { delete st.delivered[id]; delete st.said[id]; if (T.flight) { T.flight.bird.dead = true; T.flight = null; } return deliver(id); },
      // the next map in the chain is due now (if the spot before it has been dug); status() says where the chain is
      next: () => { const id = nextId(); if (!id) return "all maps delivered"; if (PREV[id] && !st.dug[PREV[id]]) return `${id} waits for the ${PREV[id]} spot to be dug`; st.due[id] = Math.round(st.t0Played); dirty = true; return `${id} due now`; },
      status: () => { const id = nextId(); return { played: Math.round(st.t0Played), next: id, waitsFor: id && PREV[id] && !st.dug[PREV[id]] ? PREV[id] : null, due: id ? st.due[id] ?? null : null, inS: id && st.due[id] > 0 ? Math.max(0, Math.round(st.due[id] - st.t0Played)) : null, delivered: Object.keys(st.delivered), dug: Object.keys(st.dug) }; },
      reveal: (id) => { st.seen[id] = true; reveal(id, newHole(pc.x, pc.y + 6)); },
      dig: () => startDig(),
      know: (id) => { st.seen[id] = true; },
      reset: () => { try { localStorage.removeItem(KEY); } catch { /* */ } },
    };
    return T;
  }

  // ---------------------------------------------------------------------------------------------- the hand-drawn map
  // An ink-and-watercolour explorer's map of the homestead, drawn from the real layout L: aged parchment with a torn
  // edge; washes for the grass, the road, the paths and the puddles; little drawn landmarks where they really are; Pip's
  // footprints from the porch steps to a big red X; a compass rose, a hand-lettered title, a legend, doodles in the
  // margins. Drawn once per map at the size it is shown (s = canvas px per map px) and kept: three canvases at most,
  // one per map, redrawn only when the shown size changes.
  const MAP_W = 760, MAP_H = 520, mapC = {};
  function mapCanvas(id, L, s = 2) {
    s = clamp(Math.round((s || 2) * 4) / 4, 0.75, 3);
    const hit = mapC[id]; if (hit && hit._s === s && hit._L === L) return hit;
    const W = MAP_W, H = MAP_H, c = document.createElement("canvas"); c.width = Math.round(W * s); c.height = Math.round(H * s); c.className = "tr-canvas"; c._s = s; c._L = L;
    const g = c.getContext("2d"), old = id === "relic", TAU = Math.PI * 2;
    g.setTransform(s, 0, 0, s, 0, 0);
    let seed = { gold: 1013, steel: 2027, relic: 3041 }[id] ?? 7;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, j = (a) => (r() - 0.5) * 2 * a;
    const INK = old ? "#3a2312" : "#3b2716", RED = old ? "#a8241e" : "#c4262a", BROWN = "#6b4426";
    const HAND = '"Segoe Print", "Ink Free", "Bradley Hand", "Comic Sans MS", cursive';
    const PA = old ? ["#d6b47e", "#b08654", "#6e4a28"] : ["#f5e7c4", "#dfc48c", "#b08d55"];   // the paper: base, stains, fibres/edge
    const C = { grass: "#86b354", leaf: "#5f9a3c", leaf2: "#8cbc52", pine: "#4a8a50", ochre: "#cf9c58", water: "#5d9fd8", roof: "#b9573c", wall: "#fff6de", wood: "#a8743e", soil: "#8a5a34", tan: "#c99856", pink: "#ec8ea6", gold: "#f2c23a", steel: "#8aa2d8", ember: "#f07a2a" };
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    // ---- pens and brushes
    // a smooth hand line through points: ~14 px steps with a little wobble, curved through the midpoints (confident, not jittery)
    function curve(q, wob = 0.7, close = false) {
      const src = close ? [...q, q[0]] : q, p = [src[0].slice()];
      for (let i = 1; i < src.length; i++) { const [ax, ay] = src[i - 1], [bx, by] = src[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 14)); for (let k = 1; k <= n; k++) p.push([ax + (bx - ax) * k / n + (k < n ? j(wob) : 0), ay + (by - ay) * k / n + (k < n ? j(wob) : 0)]); }
      g.beginPath();
      if (close) { p.pop(); const n = p.length; let m = mid(p[n - 1], p[0]); g.moveTo(m[0], m[1]); for (let i = 0; i < n; i++) { m = mid(p[i], p[(i + 1) % n]); g.quadraticCurveTo(p[i][0], p[i][1], m[0], m[1]); } g.closePath(); return; }
      g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) { const m = mid(p[i], p[i + 1]); g.quadraticCurveTo(p[i][0], p[i][1], m[0], m[1]); }
      const e = p[p.length - 1]; g.lineTo(e[0], e[1]);
    }
    // a straight-edged shape (buildings): corners nudged a hair, edges very slightly bowed
    function poly(q, wob = 0.45, close = true) {
      const p = q.map(([x, y]) => [x + j(wob), y + j(wob)]); g.beginPath(); g.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length + (close ? 1 : 0); i++) { const a = p[i - 1], b = p[i % p.length], m = mid(a, b); g.quadraticCurveTo(m[0] + j(wob * 0.8), m[1] + j(wob * 0.8), b[0], b[1]); }
      if (close) g.closePath();
    }
    function stroke(w = 1.5, col = INK, a = 0.9) { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(); g.globalAlpha = 1; }
    function fill(col, a = 1) { g.globalAlpha = a; g.fillStyle = col; g.fill(); g.globalAlpha = 1; }
    // a watercolour wash: the shape laid twice, a little off and soft, the pigment pooling darker at its rim
    function wash(build, col, a = 0.45, rim = true) {
      g.save(); g.fillStyle = col; g.strokeStyle = col;
      for (let i = 0; i < 2; i++) { g.globalAlpha = a * 0.55; g.save(); g.translate(j(1), j(1)); build(); g.fill(); g.restore(); }
      if (rim) { g.globalAlpha = a * 0.5; g.lineWidth = 1.3; build(); g.stroke(); } g.restore();
    }
    const blob = (x, y, rx, ry, irr = 0.1, n = 12) => () => { const q = [], ph = r() * TAU; for (let i = 0; i < n; i++) { const a = ph + i / n * TAU, k = 1 + j(irr); q.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]); } curve(q, 0, true); };
    const shape = (q, how = curve, wob = 0) => () => how(q, wob, true);
    const occ = [];   // boxes already drawn on (grass tufts keep out of them)
    const take = (x0, y0, x1, y1) => occ.push([x0, y0, x1, y1]);
    function label(t, x, y, size = 13, o = {}) {
      g.save(); g.translate(x, y); g.rotate(o.rot ?? j(0.03)); g.font = `${o.bold ? "700 " : ""}${size}px ${HAND}`; g.textAlign = o.align ?? "center"; g.lineJoin = "round";
      const w = g.measureText(t).width, x0 = o.align === "left" ? 0 : o.align === "right" ? -w : -w / 2;
      if (o.halo !== false) { g.globalAlpha = 0.85; g.strokeStyle = PA[0]; g.lineWidth = Math.max(3, size * 0.34); g.strokeText(t, 0, 0); }
      g.globalAlpha = o.a ?? 0.93; g.fillStyle = o.col ?? INK; g.fillText(t, 0, 0); g.restore();
      take(x + x0 - 2, y - size, x + x0 + w + 2, y + size * 0.3); return w;
    }

    // ---- the paper: a torn, deckled edge, stains, grain, darker toward the edge, folded in thirds
    const edge = []; {
      const m0 = old ? 13 : 11, iw = W - 2 * m0, ih = H - 2 * m0, per = 2 * (iw + ih), n = Math.round(per / 4), f1 = r() * TAU, f2 = r() * TAU;
      for (let i = 0; i < n; i++) {
        const d = i / n * per; let x, y, nx, ny;
        if (d < iw) { x = m0 + d; y = m0; nx = 0; ny = -1; } else if (d < iw + ih) { x = W - m0; y = m0 + d - iw; nx = 1; ny = 0; } else if (d < 2 * iw + ih) { x = W - m0 - (d - iw - ih); y = H - m0; nx = 0; ny = 1; } else { x = m0; y = H - m0 - (d - 2 * iw - ih); nx = -1; ny = 0; }
        let o = Math.sin(d * 0.023 + f1) * 2.6 + Math.sin(d * 0.071 + f2) * 1.2 + j(old ? 1.6 : 1.1); if (r() < 0.03) o -= 3 + r() * 4;   // now and then a little tear
        edge.push([x + nx * o, y + ny * o]);
      }
    }
    const edgePath = () => { g.beginPath(); edge.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    g.save(); edgePath();
    { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, PA[0]); gr.addColorStop(0.55, PA[0]); gr.addColorStop(1, PA[1]); g.fillStyle = gr; g.fill(); }
    g.clip();
    for (let i = 0; i < (old ? 34 : 22); i++) { const x = r() * W, y = r() * H, rr = 20 + r() * 70, gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, PA[1] + (old ? "60" : "48")); gr.addColorStop(0.7, PA[1] + "18"); gr.addColorStop(1, PA[1] + "00"); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
    g.fillStyle = PA[2]; for (let i = 0; i < 700; i++) { g.globalAlpha = 0.04 + r() * 0.05; g.fillRect(r() * W, r() * H, 0.8 + r(), 0.8 + r()); } g.globalAlpha = 1;
    for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H, a = r() * Math.PI; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 4 + j(2), y + Math.sin(a) * 4 + j(2), x + Math.cos(a) * (6 + r() * 6), y + Math.sin(a) * (6 + r() * 6)); stroke(0.7, PA[2], 0.12); }
    edgePath(); for (const [w, a] of [[46, 0.05], [26, 0.07], [12, 0.1], [4, 0.22]]) { g.lineWidth = w; g.strokeStyle = PA[2]; g.globalAlpha = old ? a * 1.6 : a; g.stroke(); } g.globalAlpha = 1;
    for (const [x0, y0, x1, y1] of [[W / 3, 0, W / 3, H], [2 * W / 3, 0, 2 * W / 3, H], [0, H / 2, W, H / 2]]) { g.beginPath(); g.moveTo(x0 + j(2), y0 + j(2)); g.lineTo(x1 + j(2), y1 + j(2)); stroke(1.1, "#7a5a2a", 0.14); g.beginPath(); g.moveTo(x0 + j(2) + (y0 === y1 ? 0 : 1.4), y0 + (y0 === y1 ? 1.4 : 0)); g.lineTo(x1 + (y0 === y1 ? 0 : 1.4), y1 + (y0 === y1 ? 1.4 : 0)); stroke(1.2, "#fffbe8", 0.22); }

    // ---- world → paper
    const B = L.bounds, M = { x0: 40, y0: 92, w: W - 80, h: H - 152 };
    const KX = M.w / (B.x1 - B.x0), KY = M.h / (B.y1 - B.y0), ks = L.s || 1;
    const mx = (x) => M.x0 + (x - B.x0) * KX, my = (y) => M.y0 + (y - B.y0) * KY, mp = (p) => [mx(p.x), my(p.y)];
    const S = SPOTS[id], X = mx(S.x * ks), Y = my(S.y * ks);
    // ---- the grass: one soft green wash over the land, a few darker dabs
    const Rd = L.road, roadTop = my(Rd.y0), roadBot = my(Rd.y1);
    { const q = [], top = roadBot + 7, bot = H - 50, n = 18, m = 8;   // a ragged-edged sheet of green, no ruler-straight sides
      for (let i = 0; i <= n; i++) q.push([24 + (W - 48) * i / n, top + j(3)]);
      for (let i = 1; i <= m; i++) q.push([W - 24 + j(6), top + (bot - top) * i / m]);
      for (let i = n - 1; i >= 0; i--) q.push([24 + (W - 48) * i / n, bot + j(5)]);
      for (let i = m - 1; i >= 1; i--) q.push([24 + j(6), top + (bot - top) * i / m]);
      wash(() => curve(q, 1.5, true), C.grass, 0.26); }
    wash(() => curve([[24, roadTop - 12], [W * 0.5, roadTop - 15], [W - 24, roadTop - 12], [W - 24, roadTop - 3], [24, roadTop - 3]], 2, true), C.grass, 0.2);
    for (let i = 0; i < 9; i++) wash(blob(40 + r() * (W - 80), roadBot + 40 + r() * (H - roadBot - 110), 30 + r() * 40, 12 + r() * 14, 0.2, 9), C.leaf, 0.09, false);
    // ---- the road (an ochre wash between two ink edges, dashed wheel ruts, puddles in the ruts, stones), its far fence, the signpost
    const xs = [22, W * 0.25, W * 0.5, W * 0.75, W - 22];
    wash(() => curve([...xs.map((x) => [x, roadTop + j(1)]), ...xs.slice().reverse().map((x) => [x, roadBot + j(1)])], 1, true), C.ochre, 0.5);
    for (const y of [roadTop, roadBot]) { curve(xs.map((x) => [x, y + j(1.2)]), 0.8); stroke(1.8); }
    g.setLineDash([9, 7]); for (const ry of Rd.ruts) { curve(xs.map((x) => [x, my(ry) + j(0.8)]), 0.4); stroke(1, BROWN, 0.55); } g.setLineDash([]);
    for (const [px, rut, rx] of [[0.2, 1, 11], [0.68, 0, 8]]) { const x = W * px, y = my(Rd.ruts[rut]); wash(blob(x, y, rx, 3.6, 0.15, 10), C.water, 0.6); g.beginPath(); g.moveTo(x - rx * 0.4, y - 1); g.lineTo(x + rx * 0.1, y - 1); stroke(0.8, "#ffffff", 0.7); }
    for (const k of Rd.rocks ?? []) { const x = mx(k.x), y = my(k.y), rr = Math.max(2, k.r * KX * 0.7); wash(blob(x, y, rr, rr * 0.65, 0.15, 8), "#8f8a80", 0.5); blob(x, y, rr, rr * 0.65, 0.12, 8)(); stroke(0.9, INK, 0.7); }
    // ---- the paths: an ochre wash, dashed ink (the yard path from the porch steps to the dummies, the footpath up to the road)
    const St = L.steps, Sb = L.stepBot, u = ks;
    const yardPath = [[St.x, St.y1], [St.x, St.y1 + 12 * u], [Sb.x + 4 * u, Sb.y + 24 * u], [Sb.x + 40 * u, Sb.y + 50 * u], [-60 * u, -20 * u], [20 * u, 20 * u], [100 * u, 50 * u], [150 * u, 72 * u]].map(([x, y]) => [mx(x), my(y)]);
    const foot = L.footpath.map(mp);
    for (const [q, w] of [[yardPath, 8], [foot, 6]]) { curve(q, 0.6); g.save(); g.globalAlpha = 0.42; g.strokeStyle = C.ochre; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(); g.restore(); }
    g.setLineDash([5, 5]); for (const [q, w] of [[yardPath, 3.2], [foot, 2.4]]) for (const sd of [-1, 1]) { curve(q.map(([x, y]) => [x, y + sd * w]), 0.5); stroke(1, INK, 0.6); } g.setLineDash([]);
    take(Math.min(...foot.map((p) => p[0])) - 5, roadBot, Math.max(...foot.map((p) => p[0])) + 5, foot[0][1]);
    for (let i = 1; i < yardPath.length; i++) { const [ax, ay] = yardPath[i - 1], [bx, by] = yardPath[i]; take(Math.min(ax, bx) - 5, Math.min(ay, by) - 5, Math.max(ax, bx) + 5, Math.max(ay, by) + 5); }

    // ---- the landmarks: drawn back to front (by where each stands)
    const things = [];
    const add = (y, draw) => things.push({ y, draw });
    // trees: round oaks, bushy ones and pines, each its own little doodle
    function tree(x, y, R, kind, fruit) {
      wash(blob(x + 2, y + 1, R * 0.85, R * 0.26, 0.08, 10), "#5a3c1e", 0.16);
      if (kind === "pine") {
        const h = R * 2.7;
        poly([[x - 1.4, y + 0.5], [x - 1.2, y - 6], [x + 1.2, y - 6], [x + 1.4, y + 0.5]], 0.2); fill(C.wood); stroke(1);
        for (let k = 2; k >= 0; k--) { const ya = y - h + k * h * 0.22, yb = ya + h * 0.44, hw = R * (0.42 + 0.24 * k), q = [[x + j(0.6), ya], [x + hw, yb], [x + hw * 0.3, yb + 1.6], [x - hw * 0.3, yb + 1.6], [x - hw, yb]]; wash(shape(q, poly, 0.3), C.pine, 0.75); poly(q, 0.4); stroke(1.3); }
        take(x - R, y - h - 2, x + R, y + 3); return;
      }
      const bushy = kind === "bushy", cy = y - R * 0.55 - R * (bushy ? 0.85 : 0.95), n = bushy ? 9 : 13, q = [];
      g.beginPath(); g.moveTo(x - 1.8, y + 0.5); g.quadraticCurveTo(x - 1, y - R * 0.5, x - 1.4, cy + R * 0.4); g.lineTo(x + 1.4, cy + R * 0.4); g.quadraticCurveTo(x + 1, y - R * 0.5, x + 2, y + 0.5); g.closePath(); fill(C.wood); stroke(1.1);
      const ph = r() * TAU; for (let i = 0; i < n * 2; i++) { const a = ph + i / (n * 2) * TAU, k = i % 2 ? (bushy ? 0.8 : 0.88) : 1; q.push([x + Math.cos(a) * R * k * (bushy ? 1.1 : 1), cy + Math.sin(a) * R * k * (bushy ? 0.82 : 0.92)]); }
      wash(shape(q), bushy ? C.leaf : C.leaf2, 0.75); curve(q, 0, true); stroke(1.4);
      for (let i = 0; i < 2; i++) { const a = -2.2 + i * 1.6 + j(0.3), cx = x + Math.cos(a) * R * 0.45, cy2 = cy + Math.sin(a) * R * 0.4; g.beginPath(); g.arc(cx, cy2, R * 0.22, a + 0.6, a + 2.6); stroke(1, "#2f5a22", 0.55); }
      if (fruit) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4, fx = x + Math.cos(a) * R * 0.55, fy = cy + Math.sin(a) * R * 0.5; g.beginPath(); g.arc(fx, fy, 2.3, 0, TAU); fill(fruit); stroke(0.8, INK, 0.75); }
      take(x - R * 1.1, cy - R, x + R * 1.1, y + 3);
    }
    const R0 = 14;
    L.trees.forEach((t, i) => { const [x, y] = mp(t), kind = x < M.x0 + 40 || x > W - M.x0 - 40 ? (i % 2 ? "pine" : "bushy") : (i % 3 === 1 ? "bushy" : "oak"); add(y, () => tree(x, y, R0 + (i % 3) - 1, kind)); });
    for (const [t, col] of [[L.appleTree, "#d2322c"], [L.pearTree, "#d8c83a"]]) { const [x, y] = mp(t); add(y, () => tree(x, y, 12, "oak", col)); }
    for (const b of L.bushes) { const [x, y] = mp(b), rr = 5.5; add(y, () => { const q = [[x - rr * 1.3, y]]; for (let i = 0; i <= 6; i++) { const a = Math.PI + i / 6 * Math.PI; q.push([x + Math.cos(a) * rr * 1.3 * (i % 2 ? 0.9 : 1), y - rr * 0.2 + Math.sin(a) * rr * (i % 2 ? 0.85 : 1.05)]); } q.push([x + rr * 1.3, y]); wash(shape(q), C.leaf2, 0.7); curve(q, 0, true); stroke(1.1, INK, 0.85); take(x - rr * 1.4, y - rr * 1.3, x + rr * 1.4, y + 1); }); }
    // the cottage: two storeys under a shingled roof, a door, windows, a chimney puffing; the porch deck and its steps in front
    const Hh = L.house, Po = L.porch;
    add(my(Hh.front), () => {
      const x0 = mx(Hh.x0), x1 = mx(Hh.x1), yF = my(Hh.front), w1 = 25, w2 = 12, rf = 23, yA = yF - w1, yB = yA - w2, cxm = mx(L.chimney.x);
      // the chimney (behind the roof) and its smoke
      poly([[cxm - 5, yB - rf + 4], [cxm - 5, yB - rf - 9], [cxm + 5, yB - rf - 9], [cxm + 5, yB - rf + 4]], 0.3); fill("#b06a48"); stroke(1.3);
      for (let i = 0; i < 3; i++) { const sx = cxm + 4 + i * 6, sy = yB - rf - 14 - i * 8, rr = 3 + i * 1.6; wash(blob(sx, sy, rr, rr * 0.8, 0.1, 8), "#9a9aa8", 0.35); g.beginPath(); g.arc(sx, sy, rr, Math.PI * 0.9, Math.PI * 2.3); stroke(1, INK, 0.6); }
      // the roof: a long hipped roof, shingle scallops
      const roofQ = [[x0 - 5, yB + 1], [x0 + 16, yB - rf], [x1 - 16, yB - rf], [x1 + 5, yB + 1]];
      wash(shape(roofQ, poly, 0.3), C.roof, 0.8);
      g.save(); poly(roofQ, 0); g.clip(); for (let yy = yB - rf + 5; yy < yB; yy += 5) { g.beginPath(); for (let xx = x0 - 6 + (Math.round(yy) % 2) * 4; xx < x1 + 6; xx += 8) { g.moveTo(xx, yy); g.arc(xx + 4, yy, 4, Math.PI, 0, true); } stroke(0.8, "#6a2a1a", 0.45); } g.restore();
      poly(roofQ, 0.4); stroke(1.6);
      // the walls (the upper floor jettied out a hair), a beam between them
      const up = [[x0 - 2, yA], [x0 - 2, yB], [x1 + 2, yB], [x1 + 2, yA]], down = [[x0, yF], [x0, yA], [x1, yA], [x1, yF]];
      for (const q of [down, up]) { wash(shape(q, poly, 0.2), C.wall, 0.9); poly(q, 0.35); stroke(1.5); }
      // windows (warm glass, a cross), the door
      const win = (x, y, w, h) => { const q = [[x - w / 2, y], [x - w / 2, y - h], [x + w / 2, y - h], [x + w / 2, y]]; wash(shape(q, poly, 0.1), "#f6d27a", 0.8); poly(q, 0.25); stroke(1.1); g.beginPath(); g.moveTo(x, y - h); g.lineTo(x, y); g.moveTo(x - w / 2, y - h / 2); g.lineTo(x + w / 2, y - h / 2); stroke(0.8, INK, 0.7); g.beginPath(); g.moveTo(x - w / 2 - 1.5, y + 0.5); g.lineTo(x + w / 2 + 1.5, y + 0.5); stroke(1.3, INK, 0.8); };
      for (const wd of [L.window, L.gpWindow]) if (wd) win(mx(wd.x), yA + 1 - w1 * 0.3, wd === L.window ? 22 : 12, 11);
      for (const wd of [L.upWindow, L.loftWindow]) if (wd) win(mx(wd.x), yB + w2 - 2.5, 13, 7);
      const dx = mx(L.door.x); { const q = [[dx - 6, yF], [dx - 6, yF - 17], [dx + 6, yF - 17], [dx + 6, yF]]; wash(shape(q, poly, 0.1), "#8a5a30", 0.9); poly(q, 0.25); stroke(1.3); g.beginPath(); g.arc(dx + 3, yF - 8, 0.9, 0, TAU); fill(INK); }
      // the porch: a plank deck, a little rail with a gap at the steps, the steps
      const p0 = mx(Po.x0), p1 = mx(Po.x1), pf = my(Po.y1), s0 = mx(St.x0), s1 = mx(St.x1), sf = my(St.y1) + 2;
      const deck = [[p0, yF], [p1, yF], [p1 + 2, pf], [p0 - 2, pf]]; wash(shape(deck, poly, 0.2), C.wood, 0.45); poly(deck, 0.3); stroke(1.3);
      for (let yy = yF + 4; yy < pf - 1; yy += 4) { g.beginPath(); g.moveTo(p0, yy); g.lineTo(p1, yy); stroke(0.6, INK, 0.3); }
      for (const [a, b] of [[p0 - 2, s0], [s1, p1 + 2]]) { g.beginPath(); g.moveTo(a, pf - 5); g.lineTo(b, pf - 5); for (let xx = a; xx <= b + 0.5; xx += Math.max(5, (b - a) / Math.max(1, Math.round((b - a) / 9)))) { g.moveTo(xx, pf); g.lineTo(xx, pf - 6); } stroke(1, INK, 0.8); }
      const stp = [[s0, pf], [s1, pf], [s1, sf + 2], [s0, sf + 2]]; wash(shape(stp, poly, 0.1), C.wood, 0.5); poly(stp, 0.2); stroke(1.1); g.beginPath(); g.moveTo(s0, (pf + sf) / 2 + 1); g.lineTo(s1, (pf + sf) / 2 + 1); stroke(0.8, INK, 0.6);
      take(x0 - 6, yB - rf - 24, x1 + 6, sf + 3);
      label("home", (x0 + x1) / 2 + 30, yB - rf - 6, 17, { rot: -0.03 });
    });
    // Biscuit's dog house: a red gabled roof, an arched door
    const Dh = L.dogHouse;
    add(my(Dh.front), () => {
      const x = mx(Dh.x), y = my(Dh.front), hw = Math.min(16, Dh.w * KX * 0.4), wh = 12, rh = 10;
      const body = [[x - hw, y], [x - hw, y - wh], [x + hw, y - wh], [x + hw, y]]; wash(shape(body, poly, 0.1), "#d8a868", 0.8); poly(body, 0.3); stroke(1.3);
      const roof = [[x - hw - 3, y - wh + 1], [x, y - wh - rh], [x + hw + 3, y - wh + 1]]; wash(shape(roof, poly, 0.1), "#c0403a", 0.85); poly(roof, 0.3); stroke(1.4);
      g.beginPath(); g.moveTo(x - 4.5, y); g.lineTo(x - 4.5, y - 5); g.arc(x, y - 5, 4.5, Math.PI, 0); g.lineTo(x + 4.5, y); g.closePath(); fill("#3a2416", 0.85);
      take(x - hw - 4, y - wh - rh - 2, x + hw + 4, y + 2);
      label("Biscuit", x + hw + 5, y - 15, 12.5, { align: "left", rot: -0.06 });
    });
    // the garden bed: dark soil, two rows of little sprouts (and a worm saying hello)
    const Ga = L.garden;
    add(my(Ga.y0), () => {
      const x0 = mx(Ga.x0), x1 = mx(Ga.x1), y0 = my(Ga.y0) - 1, y1 = my(Ga.y1) + 2, q = [[x0, y0], [x1, y0], [x1 + 1, y1], [x0 - 1, y1]];
      wash(shape(q, poly, 0.3), C.soil, 0.6); poly(q, 0.4); stroke(1.3);
      for (const yy of [y0 + (y1 - y0) * 0.45, y1 - 0.5]) for (let xx = x0 + 4; xx < x1 - 2; xx += 6) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy - 4); stroke(1, "#2f6a22", 0.9); for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(xx + sd * 1.8, yy - 4.2, 1.9, 1, sd * -0.5, 0, TAU); fill(C.leaf, 0.95); } }
      take(x0 - 2, y0 - 6, x1 + 2, y1 + 2);
      // the worm, peeking out beside the bed
      const wx = x1 + 7, wy = y1 + 1; g.beginPath(); g.moveTo(wx, wy); g.bezierCurveTo(wx + 2, wy - 5, wx + 5, wy - 2, wx + 6, wy - 7); stroke(3, C.pink, 1);
      g.beginPath(); g.arc(wx + 6.6, wy - 7.6, 0.7, 0, TAU); fill(INK); g.beginPath(); g.ellipse(wx - 1, wy + 0.8, 3, 1, 0, 0, TAU); fill(C.soil, 0.6);
    });
    // fences: little posts with two rails (the yard's, at the left; the split-rail one along the road's far side)
    function fence(pts, step = 9, ht = 7) {
      const posts = []; for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step)); for (let k = i > 1 ? 1 : 0; k <= n; k++) posts.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]); }
      for (const f of [0.75, 0.35]) { curve(posts.map(([x, y]) => [x, y - ht * f]), 0.3); stroke(1, INK, 0.8); }
      g.beginPath(); for (const [x, y] of posts) { g.moveTo(x + j(0.3), y + 0.5); g.lineTo(x + j(0.4), y - ht); } stroke(1.3, INK, 0.85);
      take(Math.min(...posts.map((p) => p[0])) - 2, Math.min(...posts.map((p) => p[1])) - ht - 2, Math.max(...posts.map((p) => p[0])) + 2, Math.max(...posts.map((p) => p[1])) + 2);
    }
    const Fe = L.fence; add(my(Fe.y0), () => fence([[mx(Fe.x), my(Fe.y0)], [mx(Fe.x), my(Fe.y1)], [mx(Fe.x1), my(Fe.yB)]], 8, 7));
    if (Rd.fence) add(my(Rd.fence.y), () => fence([[mx(Rd.fence.x0), my(Rd.fence.y)], [mx(Rd.fence.x1), my(Rd.fence.y)]], Rd.fence.step * KX, 7));
    // the clothesline: two T-poles, a sagging line, the washing
    if (L.line) add(my(L.line.y), () => {
      const x0 = mx(L.line.x0), x1 = mx(L.line.x1), y = my(L.line.y), ht = 18;
      g.beginPath(); for (const x of [x0, x1]) { g.moveTo(x, y); g.lineTo(x + j(0.4), y - ht); g.moveTo(x - 3, y - ht); g.lineTo(x + 3, y - ht); } stroke(1.4);
      const sag = (t) => y - ht + 0.5 + Math.sin(Math.PI * t) * 4; g.beginPath(); g.moveTo(x0, y - ht + 0.5); g.quadraticCurveTo((x0 + x1) / 2, y - ht + 8.5, x1, y - ht + 0.5); stroke(0.9, INK, 0.8);
      [[0.28, "#6aa0d8", "shirt"], [0.55, "#e65a5a", "sock"], [0.78, "#fff8e8", "sheet"]].forEach(([t, col, k]) => { const x = x0 + (x1 - x0) * t, yy = sag(t); const q = k === "shirt" ? [[x - 3, yy], [x - 6, yy + 3], [x - 4, yy + 5], [x - 3, yy + 4], [x - 3, yy + 10], [x + 3, yy + 10], [x + 3, yy + 4], [x + 4, yy + 5], [x + 6, yy + 3], [x + 3, yy]] : k === "sock" ? [[x - 1.5, yy], [x - 1.5, yy + 7], [x + 2.5, yy + 8.5], [x + 3, yy + 6.5], [x + 1.5, yy + 5.5], [x + 1.5, yy]] : [[x - 5, yy], [x - 5, yy + 9], [x + 5, yy + 10], [x + 5, yy]]; wash(shape(q, poly, 0.1), col, 0.85); poly(q, 0.2); stroke(0.9); });
      take(x0 - 4, y - ht - 3, x1 + 4, y + 2);
    });
    // the practice dummies: a post, arms, a straw-sack head with a smile
    for (const d of L.dummies) { const [x, y] = mp(d); add(y, () => {
      g.beginPath(); g.moveTo(x, y + 0.5); g.lineTo(x, y - 15); g.moveTo(x - 7, y - 11); g.lineTo(x + 7, y - 11.5); stroke(1.6, "#7a4a22");
      const q = [[x - 3.5, y - 12], [x - 3.5, y - 5], [x + 3.5, y - 5], [x + 3.5, y - 12]]; wash(shape(q, poly, 0.1), C.tan, 0.8); poly(q, 0.2); stroke(1);
      g.beginPath(); g.arc(x, y - 18.5, 4.2, 0, TAU); fill("#e6c27a"); stroke(1.1);
      g.beginPath(); g.arc(x - 1.5, y - 19.5, 0.6, 0, TAU); g.arc(x + 1.5, y - 19.5, 0.6, 0, TAU); fill(INK); g.beginPath(); g.arc(x, y - 18.5, 1.8, 0.3, Math.PI - 0.3); stroke(0.7);
      take(x - 8, y - 24, x + 8, y + 2);
    }); }
    if (L.dummies.length) { const a = mp(L.dummies[0]), b = mp(L.dummies[L.dummies.length - 1]); add(Math.max(a[1], b[1]) + 1, () => label("practice dummies", (a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 15, 12.5, { rot: 0.03 })); }
    // the signpost where the footpath meets the road
    if (Rd.sign) { const [x, y] = mp(Rd.sign); add(y, () => {
      g.beginPath(); g.moveTo(x, y + 0.5); g.lineTo(x, y - 17); stroke(1.6, "#6a4022");
      for (const [sd, yy] of [[1, y - 15], [-1, y - 10]]) { const q = [[x, yy - 2.2], [x + sd * 10, yy - 2.2], [x + sd * 13, yy], [x + sd * 10, yy + 2.2], [x, yy + 2.2]]; wash(shape(q, poly, 0.1), "#d8aa68", 0.85); poly(q, 0.2); stroke(1); }
      take(x - 14, y - 19, x + 14, y + 2);
    }); }
    things.sort((a, b) => a.y - b.y).forEach((t) => t.draw());

    // ---- Pip's footprints from the porch steps to the spot (a wandering little trail)
    const F0 = [mx(Sb.x) + 4, my(Sb.y) + 7], cMid = [(F0[0] + X) / 2 + (id === "relic" ? 30 : id === "gold" ? 10 : -20), (F0[1] + Y) / 2 + (id === "steel" ? 34 : id === "gold" ? -22 : 26)];
    { let acc = 6, prev = F0, side = 1; const N = 240;
      for (let i = 1; i <= N; i++) {
        const t = i / N, a = (1 - t) * (1 - t), b = 2 * t * (1 - t), cc = t * t, p = [a * F0[0] + b * cMid[0] + cc * X, a * F0[1] + b * cMid[1] + cc * Y];
        acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
        if (acc >= 9.5 && Math.hypot(X - p[0], Y - p[1]) > 30) {
          acc = 0; const ang = Math.atan2(p[1] - prev[1], p[0] - prev[0]); side = -side;
          g.save(); g.translate(p[0] - Math.sin(ang) * side * 2.4, p[1] + Math.cos(ang) * side * 2.4); g.rotate(ang);
          g.beginPath(); g.ellipse(-0.6, 0, 2.6, 1.45, 0, 0, TAU); fill(BROWN, 0.78); g.beginPath(); g.arc(2.9, 0, 1.05, 0, TAU); fill(BROWN, 0.78); g.restore();
          take(p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4);
        }
        prev = p;
      } }

    // ---- the X: two bold red brush strokes, a loop drawn round it, a flourish of an arrow and "X marks the spot!"
    function brush(x1, y1, x2, y2, w, col, a) {
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len, bow = j(2.2), l = [], rt = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12, ww = w * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95))) * (1 - t * 0.3) / 2, bx = x1 + dx * t + nx * bow * Math.sin(Math.PI * t), by = y1 + dy * t + ny * bow * Math.sin(Math.PI * t); l.push([bx + nx * ww, by + ny * ww]); rt.push([bx - nx * ww, by - ny * ww]); }
      g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); rt.reverse().forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); fill(col, a);
    }
    wash(blob(X, Y, 22, 16, 0.12, 12), RED, 0.12);
    for (const [ax, ay, bx, by] of [[-15, -14, 15, 14], [15, -15, -14, 14]]) { brush(X + ax + 1.5, Y + ay + 1.5, X + bx + 1.5, Y + by + 1.5, 9, RED, 0.25); brush(X + ax, Y + ay, X + bx, Y + by, 7.5, RED, 0.95); }
    { g.beginPath(); const a0 = -2.4; for (let i = 0; i <= 64; i++) { const t = i / 64, a = a0 + t * (TAU + 0.55), k = 1 + t * 0.12; const px = X + Math.cos(a) * 27 * k, py = Y + Math.sin(a) * 20 * k; if (!i) g.moveTo(px, py); else g.lineTo(px + j(0.3), py + j(0.3)); } stroke(2, RED, 0.8); }
    take(X - 32, Y - 25, X + 32, Y + 25);
    // where the words go: the side with room (never over the title, the compass or the margin)
    const LBL = { gold: [42, -40, "left"], steel: [-40, -42, "right"], relic: [34, 52, "right"] }[id] ?? [42, -40, "left"];
    { const lx = X + LBL[0], ly = Y + LBL[1], up = LBL[1] < 0, sd = LBL[2] === "left" ? 1 : -1;
      const w = label("X marks the spot!", lx, ly, 17, { col: RED, align: LBL[2], rot: -0.04, bold: true });
      const sx = lx + sd * w * 0.25, sy = up ? ly + 6 : ly - 17, ex = X + (sd > 0 ? 20 : -20), ey = Y + (up ? -18 : 18);
      g.beginPath(); g.moveTo(sx, sy); g.bezierCurveTo(sx - sd * 4, sy + (up ? 16 : -16), ex + sd * 16, ey + (up ? -2 : 2), ex, ey); stroke(1.4, RED, 0.85);
      const ang = Math.atan2(ey - (ey + (up ? -2 : 2)), ex - (ex + sd * 16)); g.beginPath(); g.moveTo(ex + Math.cos(ang + 2.6) * 6, ey + Math.sin(ang + 2.6) * 6); g.lineTo(ex, ey); g.lineTo(ex + Math.cos(ang - 2.6) * 6, ey + Math.sin(ang - 2.6) * 6); stroke(1.4, RED, 0.85);
      // a little hint of what sleeps there, on the other side
      const hx = id === "steel" ? X + 2 : X - sd * 40, hy = id === "steel" ? Y + 33 : Y + (up ? -14 : 12);
      if (id === "gold") for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(hx + (i - 1) * 3, hy - i * 3.2, 5, 2.2, 0, 0, TAU); fill(C.gold, 0.95); stroke(0.9); }
      else if (id === "steel") { g.beginPath(); g.arc(hx, hy, 6, 0.9, TAU - 0.9 + 1.8 * 0); g.arc(hx + 3, hy - 1.5, 5, TAU - 0.9 + 0.3, 0.9 - 0.3, true); g.closePath(); fill(C.steel, 0.9); stroke(1); label("✦", hx + 10, hy - 6, 9, { col: "#5a6aa8", halo: false }); }
      else { g.beginPath(); g.moveTo(hx, hy + 5); g.bezierCurveTo(hx - 6, hy + 2, hx - 3, hy - 4, hx, hy - 8); g.bezierCurveTo(hx + 1, hy - 3, hx + 6, hy - 1, hx, hy + 5); fill(C.ember, 0.9); stroke(1); }
    }

    // ---- the title (hand-lettered, a swash under it), the compass rose, a bird (or, on the old map, far mountains)
    const TITLE = { gold: "Where the shiny things sleep", steel: "Moonsteel lies here", relic: "Here lies what was hidden" }[id] ?? "X marks the spot";
    const tw = label(TITLE, 34, 54, 30, { align: "left", rot: -0.02, bold: true, halo: false });
    { g.beginPath(); const y0 = 66; g.moveTo(38, y0 + 1); g.bezierCurveTo(38 + tw * 0.35, y0 - 3, 38 + tw * 0.7, y0 + 4, 34 + tw, y0 - 1); g.bezierCurveTo(46 + tw, y0 - 4, 44 + tw, y0 - 12, 37 + tw, y0 - 8); g.bezierCurveTo(32 + tw, y0 - 4, 40 + tw, y0 + 5, 56 + tw, y0 + 2); stroke(1.6, INK, 0.75); }
    const CX = W - 68, CY = 60, CR = 24;
    { g.save(); g.translate(CX, CY); g.rotate(-0.05);
      wash(blob(0, 0, CR + 2, CR + 2, 0.03, 16), old ? "#c89a5a" : "#f8edd0", 0.7);
      g.beginPath(); g.arc(0, 0, CR, 0, TAU); stroke(1.3); g.beginPath(); g.arc(0, 0, CR - 3.5, 0, TAU); stroke(0.7, INK, 0.7);
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, len = i % 2 ? CR * 0.62 : CR + 7, wd = i % 2 ? 3 : 5, tip = [Math.cos(a) * len, Math.sin(a) * len], l = [Math.cos(a - Math.PI / 2) * wd, Math.sin(a - Math.PI / 2) * wd], rr = [-l[0], -l[1]];
        g.beginPath(); g.moveTo(0, 0); g.lineTo(tip[0], tip[1]); g.lineTo(l[0], l[1]); g.closePath(); fill(i === 0 ? RED : INK, 0.9);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(tip[0], tip[1]); g.lineTo(rr[0], rr[1]); g.closePath(); fill(PA[0], 1); stroke(0.9); }
      g.beginPath(); g.arc(0, 0, 2.2, 0, TAU); fill(INK); g.restore();
      label("N", CX, CY - CR - 10, 14, { bold: true, halo: false, rot: 0 });
      take(CX - CR - 10, CY - CR - 24, CX + CR + 10, CY + CR + 10); }
    const gapX0 = 34 + tw + 70, gapX1 = CX - CR - 26;
    if (old) {
      // far to the north: mountains under a dark cloud (where the letter points)
      const mx0 = Math.max(gapX0 - 20, W * 0.6), mw = Math.min(150, gapX1 - mx0); if (mw > 60) {
        const q = []; let x = mx0; q.push([x, 72]); for (let i = 0; i < 5 && x < mx0 + mw - 10; i++) { const pw = mw / 5; q.push([x + pw * 0.5 + j(2), 50 + j(5)]); x += pw; q.push([x, 72 + j(1)]); }
        g.beginPath(); q.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.lineTo(mx0 + mw, 74); g.lineTo(mx0, 74); g.closePath(); fill("#7a6a68", 0.35); g.beginPath(); q.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); stroke(1.4);
        wash(blob(mx0 + mw / 2, 40, mw * 0.55, 9, 0.15, 12), "#3a2830", 0.45);
        label("to the north…", mx0 + mw / 2, 88, 12, { rot: 0.02 });
      }
    } else if (gapX1 - gapX0 > 40) {
      // a little bluebird bringing a rolled-up map (tied with purple string), and two far-off birds
      const bx = Math.min(gapX0 + 10, gapX1 - 30), by = 42;
      wash(blob(bx, by, 7, 5.5, 0.05, 10), "#6a9ad8", 0.85); g.beginPath(); g.ellipse(bx, by, 7, 5.5, 0, 0, TAU); stroke(1.1);
      g.beginPath(); g.moveTo(bx - 2, by - 2); g.quadraticCurveTo(bx - 6, by - 12, bx - 12, by - 9); g.quadraticCurveTo(bx - 8, by - 4, bx - 2, by - 1); fill("#4a7ac0", 0.9); stroke(1);
      g.beginPath(); g.moveTo(bx + 6.5, by - 1.5); g.lineTo(bx + 10.5, by - 0.5); g.lineTo(bx + 6.5, by + 0.8); fill("#f0a030"); g.beginPath(); g.arc(bx + 3.5, by - 2, 0.9, 0, TAU); fill(INK);
      g.beginPath(); g.moveTo(bx - 6.5, by + 1); g.lineTo(bx - 11, by + 3); g.lineTo(bx - 7, by + 3.5); stroke(1);
      const q = [[bx - 1, by + 7], [bx + 9, by + 7], [bx + 9, by + 10], [bx - 1, by + 10]]; wash(shape(q, poly, 0.1), "#fbf0d0", 0.95); poly(q, 0.1); stroke(0.8); g.beginPath(); g.moveTo(bx + 4, by + 7); g.lineTo(bx + 4, by + 10); stroke(1.2, "#7a3ab8"); g.beginPath(); g.moveTo(bx + 2, by + 4); g.lineTo(bx + 3, by + 7); stroke(0.6, INK, 0.7);
      for (const [fx, fy, k] of [[bx + 30, by - 12, 1], [bx + 44, by - 4, 0.75]]) { if (fx > gapX1 + 10) continue; g.beginPath(); g.moveTo(fx - 5 * k, fy); g.quadraticCurveTo(fx - 2.5 * k, fy - 3 * k, fx, fy); g.quadraticCurveTo(fx + 2.5 * k, fy - 3 * k, fx + 5 * k, fy); stroke(1, INK, 0.7); }
    }

    // ---- the bottom margin: Biscuit sitting pretty, a tiny legend, the note
    const by0 = H - 26;
    { const x = 52, y = by0 + 2;
      wash(blob(x + 1, y + 1, 9, 2, 0.1, 8), "#5a3c1e", 0.15);
      const body = [[x - 7, y], [x - 6, y - 9], [x - 1, y - 13], [x + 4, y - 10], [x + 6, y]]; wash(shape(body), C.tan, 0.85); curve(body, 0, true); stroke(1.2);
      g.beginPath(); g.arc(x + 1, y - 17, 5.5, 0, TAU); fill(C.tan, 0.95); stroke(1.2);
      g.beginPath(); g.ellipse(x + 6, y - 15.5, 3.2, 2.4, 0.2, 0, TAU); fill("#e8c890", 1); stroke(1); g.beginPath(); g.arc(x + 8.6, y - 16.3, 1, 0, TAU); fill(INK);
      g.beginPath(); g.moveTo(x - 2, y - 21); g.quadraticCurveTo(x - 7, y - 19, x - 4.5, y - 11.5); g.quadraticCurveTo(x - 1.5, y - 15, x - 0.5, y - 20); fill("#8a5a2e", 1); stroke(1);
      g.beginPath(); g.arc(x + 2.6, y - 18.6, 0.8, 0, TAU); fill(INK);
      g.beginPath(); g.moveTo(x - 6.5, y - 1.5); g.quadraticCurveTo(x - 13, y - 3, x - 12, y - 10); stroke(1.6, INK, 0.85);
      g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + 1.5, y - 6); g.moveTo(x + 4, y); g.lineTo(x + 4.2, y - 6); stroke(0.9, INK, 0.7);
      g.beginPath(); g.moveTo(x + 4, y - 23.5); g.lineTo(x + 5, y - 26.5); g.moveTo(x + 6.5, y - 22.5); g.lineTo(x + 8.5, y - 25); stroke(0.8, RED, 0.7);   // a happy wiggle
    }
    { let x = 76; const y = by0 + 2, item = (draw, word) => { draw(x, y); x += 16; x += label(word, x, y, 12.5, { align: "left", rot: 0, halo: false }) + 10; };
      item((x0, y0) => { const q = [[x0, y0], [x0, y0 - 6], [x0 + 5, y0 - 10], [x0 + 10, y0 - 6], [x0 + 10, y0]]; wash(shape(q, poly, 0.1), C.wall, 0.9); poly(q, 0.2); stroke(1); g.beginPath(); g.moveTo(x0 - 1, y0 - 5.5); g.lineTo(x0 + 5, y0 - 11); g.lineTo(x0 + 11, y0 - 5.5); stroke(1.4, C.roof); }, "home");
      item((x0, y0) => { g.beginPath(); g.moveTo(x0 + 5, y0); g.lineTo(x0 + 5, y0 - 4); stroke(1.4, C.wood); wash(blob(x0 + 5, y0 - 8, 5, 4.5, 0.08, 9), C.leaf2, 0.85); g.beginPath(); g.arc(x0 + 5, y0 - 8, 4.6, 0, TAU); stroke(1); }, "trees");
      item((x0, y0) => { g.setLineDash([3, 3]); g.beginPath(); g.moveTo(x0 - 1, y0 - 5); g.lineTo(x0 + 12, y0 - 5); stroke(1); g.setLineDash([]); }, "paths");
      item((x0, y0) => { for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(x0 + i * 4.5, y0 - 4 + (i % 2 ? -1.6 : 1.6), 1.9, 1.1, 0, 0, TAU); fill(BROWN, 0.8); } }, "Pip's steps");
      item((x0, y0) => { brush(x0, y0 - 10, x0 + 10, y0, 3.6, RED, 0.95); brush(x0 + 10, y0 - 10, x0, y0, 3.6, RED, 0.95); }, "treasure");
    }
    label({ gold: "dig where the X is, little one", steel: "for a mother's needles", relic: "for the one who finds it ~ S." }[id] ?? "", W - (old ? 84 : 36), by0 + 3, old ? 13.5 : 14.5, { align: "right", rot: -0.025, halo: false });

    // ---- a few tufts of grass in the open meadow
    for (let i = 0, n = 0; i < 220 && n < 26; i++) {
      const x = 40 + r() * (W - 80), y = roadBot + 18 + r() * (H - roadBot - 90);
      if (occ.some(([a, b, cc, d]) => x > a - 6 && x < cc + 6 && y > b - 4 && y < d + 6)) continue;
      n++; take(x - 4, y - 4, x + 4, y + 1); g.beginPath(); g.moveTo(x - 3, y); g.lineTo(x - 2, y - 3.5); g.moveTo(x, y); g.lineTo(x, y - 4.5); g.moveTo(x + 3, y); g.lineTo(x + 2, y - 3.5); stroke(0.9, "#3e6a2a", 0.6);
    }
    // ---- the old map: everything browned with age
    if (old) { g.save(); g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.35; g.fillStyle = "#c89a62"; g.fillRect(0, 0, W, H); g.restore(); }
    g.restore();
    // ---- the old one: scorched all round its edge, a corner burnt right through
    if (old) {
      g.save(); edgePath(); g.clip(); edgePath();
      for (const [w, col] of [[30, "rgba(50,24,8,.16)"], [16, "rgba(40,18,6,.32)"], [7, "rgba(24,10,4,.65)"], [2.5, "rgba(10,4,2,.95)"]]) { g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
      const bx = W - 34, by = H - 30, hole = []; for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, rr = 24 + j(6) + Math.sin(a * 3) * 4; hole.push([bx + Math.cos(a) * rr, by + Math.sin(a) * rr]); }
      const holePath = () => { g.beginPath(); hole.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
      holePath(); for (const [w, col] of [[26, "rgba(60,30,10,.18)"], [14, "rgba(40,16,4,.45)"], [6, "rgba(20,8,2,.85)"]]) { g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
      g.globalCompositeOperation = "destination-out"; holePath(); g.fill(); g.restore();
    }
    return (mapC[id] = c);
  }

  // ---- the look (the map sheet over the stage, the purse by the hotbar)
  const css = `.tr-map{position:absolute;inset:0;z-index:9;background:rgba(14,10,24,.55);pointer-events:auto;animation:trfade .18s ease-out}
.tr-map[hidden]{display:none}
.tr-sheet{position:absolute;display:flex;flex-direction:column;align-items:center;gap:4px;animation:trunroll .32s cubic-bezier(.2,.9,.3,1.2)}
.tr-paper{position:relative;min-height:0;max-width:100%;line-height:0;filter:drop-shadow(0 6px 10px rgba(0,0,0,.45))}
.tr-paper canvas{display:block}
.tr-x{position:absolute;top:-4px;right:-4px;z-index:1;width:clamp(24px,3.2vw,32px);height:clamp(24px,3.2vw,32px);padding:0;line-height:1;border-radius:50%;border:2px solid #4a3420;background:#f2e3be;color:#4a3420;font:700 16px system-ui;cursor:pointer}
.tr-map[data-map="relic"] .tr-x{background:#c9ab78;border-color:#3a2210;color:#3a2210}
.tr-cap{margin:0;font:600 .8rem "Pixelify Sans",monospace;color:#f1ead9;text-shadow:1px 1px 0 #000}
@keyframes trfade{from{opacity:0}}@keyframes trunroll{from{transform:scaleY(.08) translateY(30px);opacity:.3}}
@media (prefers-reduced-motion:reduce){.tr-map,.tr-sheet{animation:none}}
.tr-purse{position:absolute;bottom:8px;left:calc(50% + 3 * clamp(26px,3.3vw,40px) + 22px);z-index:6;display:flex;align-items:center;gap:5px;pointer-events:none;padding:4px 9px 4px 6px;background:#11161bcc;border:2px solid #b88424;border-radius:9px;color:#ffe9a0;font:600 .8rem "Pixelify Sans",monospace;text-shadow:1px 1px 0 #000}
.tr-purse[hidden]{display:none}.tr-purse img{width:clamp(16px,2vw,22px);image-rendering:pixelated}.tr-purse small{color:#d8c088;font-size:.68rem}
.tr-purse.bump{animation:trbump .35s ease-out}@keyframes trbump{40%{transform:scale(1.18)}}
[data-style="3d"] .tr-purse{background:#141838f0}`;
  if (root.document && !document.getElementById("tr-css")) { const s = document.createElement("style"); s.id = "tr-css"; s.textContent = css; document.head.appendChild(s); }
  V.Treasure = { install, SPOTS, SCHED, mapCanvas };
})(typeof window !== "undefined" ? window : globalThis);
