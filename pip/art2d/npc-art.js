// The homestead family in the old (prototype-v0) style: hand-drawn pixel rows for heads and bodies, line-drawn limbs,
// four views (front, back, side; the other side is a mirror), flat colours with one shade, a 1px dark outline.
// Same helpers as Pip (Grid, tline, comp, outline, toCanvas from pip-art.js).
//   OldNPC.frame(npc, t) → { c: canvas, ax, ay }   (ax, ay: where the feet touch the ground in the cell)
(function () {
  "use strict";
  const OUT = BODY.O, INNER = BODY.o;
  const R = Math.round, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mixA = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

  // ---------------------------------------------------------------------------------------------- tiny drawing kit
  function blitP(g, rows, ox, oy, pal, mirror) {
    rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const ch = r[mirror ? r.length - 1 - x : x]; if (ch !== "." && pal[ch]) g.set(ox + x, oy + y, pal[ch]); } });
  }
  const lay = (w = 32, h = 40) => new Grid(w, h);
  function line1(g, x0, y0, x1, y1, c) { x0 = R(x0); y0 = R(y0); x1 = R(x1); y1 = R(y1); const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1; for (let i = 0; i <= n; i++) g.set(R(lerp(x0, x1, i / n)), R(lerp(y0, y1, i / n)), c); }
  function rect(g, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g.set(R(x) + i, R(y) + j, c); }
  function oval(g, cx, cy, rx, ry, c, c2, split) { for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x / (rx + 0.4)) ** 2 + (y / (ry + 0.4)) ** 2 <= 1) g.set(R(cx + x), R(cy + y), c2 && y >= (split ?? ry * 0.3) ? c2 : c); }
  function canvasOf(g, mirror) { return toCanvas(g, mirror); }

  // ---------------------------------------------------------------------------------------------- held things
  const PROP = {
    banjo: { rows: ["....bb.", "...bkb.", "...bkb.", "...bkb.", "...bkb.", ".WWWkW.", "WWWWWWW", "WWWsWWW", "WWsSsWW", "WWWsWWW", ".WWWWW."], pal: { b: "#6b4426", k: "#3b2616", W: "#efe2c2", s: "#c8a76a", S: "#8a6a3a" }, ax: 3, ay: 7 },
    pipe: { rows: ["BBB...", "BbB...", ".bsss."], pal: { B: "#b07a4a", b: "#8a5530", s: "#4a2c18" }, ax: 4, ay: 1 },
    // the Captain's Briar Pipe (gifts.js): a big dark polished bowl, a silver band, a curved amber stem; a butterscotch
    pipeBriar: { rows: ["kkk....", "hBb....", "BbbZ...", ".bbzAa.", "......a"], pal: { k: "#2a1418", h: "#d08a5a", B: "#8a4228", b: "#5c2818", Z: "#f2f4fa", z: "#9aa0b4", A: "#f6b448", a: "#c87e20" }, ax: 4, ay: 2 },
    butterscotch: { rows: ["wYyw", "wYYw"], pal: { w: "#e9f3ff", Y: "#f8c440", y: "#fff0b0" }, ax: 2, ay: 1 },
    leg: { rows: [".MMM.", "MMMMm", "MmMmm", ".mmB.", "...BB"], pal: { M: "#d0803e", m: "#9a5426", B: "#f4ecd8" }, ax: 2, ay: 3 },
    leg2: { rows: [".MM..", "MMmm.", "Mmm..", ".mB..", "...BB"], pal: { M: "#d0803e", m: "#9a5426", B: "#f4ecd8" }, ax: 2, ay: 3 },
    leg3: { rows: [".m...", "mm...", ".mB..", "..BB.", "...BB"], pal: { m: "#9a5426", B: "#f4ecd8" }, ax: 2, ay: 3 },
    plate: { rows: ["...CC..", "..CFC..", ".CFFC..", "wwwwwww", ".ddddd."], pal: { C: "#e8b060", F: "#c63a52", w: "#f6f1e6", d: "#c9c0ae" }, ax: 3, ay: 3 },
    plateEmpty: { rows: [".....F.", "wwwwwww", ".ddddd."], pal: { F: "#c63a52", w: "#f6f1e6", d: "#c9c0ae" }, ax: 3, ay: 1 },
    fork: { rows: ["w.w", "www", ".w.", ".w.", ".g."], pal: { w: "#e8eef4", g: "#a8b0b8" }, ax: 1, ay: 4 },
    forkPie: { rows: [".F.", "CFC", "w.w", "www", ".w.", ".w.", ".g."], pal: { w: "#e8eef4", g: "#a8b0b8", C: "#e8b060", F: "#c63a52" }, ax: 1, ay: 6 },
    basket: { rows: ["..wWwWwWw...", ".wWwWwWwWwW.", "BbBbBbBbBbBb", "bBbBbBbBbBbB", "BbBbBbBbBbBb", "bBbBbBbBbBbB", ".BbBbBbBbBb.", "..BbBbBbBb.."], pal: { B: "#c8a060", b: "#a07a3a", w: "#f6f1e6", W: "#e8b0c0" }, ax: 6, ay: 4 },
    scoop: { rows: [".ooooo.", "ooooooo", "sssssss", ".sssss.", "...h...", "...h...", "...h..."], pal: { o: "#c89a5a", s: "#a8b0b8", h: "#7a5236" }, ax: 3, ay: 2 },
    quilt: { rows: ["rryybb", "yybbgg", "bbggrr"], pal: { r: "#c25a5a", y: "#e8c070", b: "#6a8ac8", g: "#7aa860" }, ax: 3, ay: 1 },
    hat: { rows: ["..ww..", ".rrrr.", "rRrrRr", "WwWwWw"], pal: { r: "#d84848", R: "#a83030", W: "#fff8f0", w: "#ffffff" }, ax: 3, ay: 3 },
    scarf: { rows: ["BWBWBWBW", "......BW", "......WB", "......BW"], pal: { B: "#5a8ad8", W: "#f6f4ee" }, ax: 4, ay: 1 },
    sweater: { rows: [".GG..GG.", "GGGGGGGG", "gGGGGGGg", ".GGGGGG.", ".wwwwww."], pal: { G: "#6ab060", g: "#4a8a48", w: "#f2f0e6" }, ax: 4, ay: 2 },
    pants: { rows: ["PPPPPP", "PPPPPP", "PP..PP", "PP..PP", "ww..ww"], pal: { P: "#9a6ac8", w: "#f2f0e6" }, ax: 3, ay: 1 },
    knitting: { rows: ["s.....s", ".BWBWB.", ".WBWBW.", "..BWB..", "...y..."], pal: { s: "#d8dce8", B: "#5a8ad8", W: "#f6f4ee", y: "#c25a5a" }, ax: 3, ay: 2 },
    mittens: { rows: ["RR.RR", "RRRRR", "WW.WW"], pal: { R: "#6ab060", W: "#f2f0e6" }, ax: 2, ay: 1 },
    // Moonsteel (tailoring's steel helm and mail shirt): fixed silver-blue metal, a white glint, a moon-blue rim
    steelHelm: { rows: ["..cc..", ".Hhch.", "Hhhchd", "bBbBbb", "d.nn.d", "d.n..d"], pal: { H: "#ffffff", h: "#a9b8d4", d: "#6f7e9f", c: "#86b6ec", b: "#8a99ba", B: "#c8e2ff", n: "#a4b4d4" }, ax: 3, ay: 3 },
    steelMail: { rows: [".hc..ch.", "hHhcchhd", "hdhhhdhd", "hhdhdhhd", "LLLyLLLL", ".hdhdhd.", ".cccccc."], pal: { H: "#ffffff", h: "#a9b8d4", d: "#6f7e9f", c: "#86b6ec", L: "#7a5232", y: "#f2d27a" }, ax: 4, ay: 2 },
    boots: { rows: ["GG..GG", "GG..GG", "GGGGGG", "dddddd"], pal: { G: "#c8a070", d: "#9a7448" }, ax: 3, ay: 2 },
    needles: { rows: ["s....s", ".s..s.", "..ss.."], pal: { s: "#d8dce8" }, ax: 3, ay: 2 },
    bone: { rows: ["B..B", ".BB.", ".BB.", "B..B"], pal: { B: "#f4ecd8" }, ax: 2, ay: 2 },
    can: { rows: ["...hhh.....", "..h...h....", ".GGGGGGG..s", "GGGGGGGGGs.", "GGGGGGGGs..", "GgGGGGGG...", "gGGGGGGg...", ".gggggg...."], pal: { G: "#6aa860", g: "#4a7a48", h: "#4a7a48", s: "#6aa860" }, ax: 4, ay: 4 },
    pie: { rows: ["..CCCCCCC..", ".CFCCFCCFC.", "CCFCFCCFCCC", "ccccccccccc", ".ddddddddd."], pal: { C: "#e8b060", F: "#b8304a", c: "#b97c3a", d: "#8a5a2a" }, ax: 5, ay: 2 },
    slices: { rows: ["..CC.CC..", ".CFCCFC..", "wwwwwwwww", ".ddddddd."], pal: { C: "#e8b060", F: "#c63a52", w: "#f6f1e6", d: "#c9c0ae" }, ax: 4, ay: 2 },
    slice: { rows: ["..CC", ".CFC", "CFFC", "cccc"], pal: { C: "#e8b060", F: "#c63a52", c: "#b97c3a" }, ax: 2, ay: 2 },
    candle: { rows: [".f.", ".F.", ".w.", ".w.", "ddd"], pal: { f: "#fff6c0", F: "#ffb040", w: "#f6f1e6", d: "#b08a5a" }, ax: 1, ay: 3 },
    // Mom's kitchen things (her chores indoors, as 3D): a wooden spoon, the rolling pin over its dough, a dust cloth, the poker
    spoon: { rows: [".h", ".h", ".h", ".h", "ss", "ss"], pal: { h: "#a87442", s: "#8a5a32" }, ax: 0, ay: 1 },
    rollingPin: { rows: ["hwwwwwwh", ".dddddd."], pal: { h: "#8a5a32", w: "#e0b880", d: "#f6efe0" }, ax: 3, ay: 0 },
    cloth: { rows: ["cC", "CC"], pal: { c: "#ffffff", C: "#9cc0e8" }, ax: 0, ay: 0 },
    poker: { rows: ["k....", ".k...", "..k..", "...k.", "...kk"], pal: { k: "#4a4652" }, ax: 0, ay: 0 },
    match: { rows: ["F", "w"], pal: { F: "#ffcf50", w: "#e8d8b0" }, ax: 0, ay: 1 },
  };
  // Mom's rounds (village-core): a glass of milk / water / lemonade / sweet tea (npc.glass { kind, level, n }), two on a
  // little tray (n 2), tipped to the mouth (GrandPip's "sip"); a plate of apple slices, cookies or bread and jam
  // (npc.snack), and one piece of it in a hand. Built on demand: PROP["gl|<drink>|<level 0..3>|<n>|<tip>"], PROP["plate|<what>"]
  const LIQ = { milk: ["#fbfaf2", "#e2ddcc"], water: ["#86c8f0", "#5ca8dc"], lemonade: ["#f6e676", "#e0c850"], tea: ["#d08a3c", "#9e5e24"] };
  const GLP = { 1: "#a8cadc", 2: "#eef9fd", T: "#c48e50", t: "#946232" };
  function glassKind(drink, level, n = 1, tip = false) {
    const lv = Math.max(0, Math.min(3, Math.round((level ?? 1) * 3))), key = "gl|" + drink + "|" + lv + "|" + n + "|" + (tip ? 1 : 0);
    if (PROP[key]) return key;
    const L = LIQ[drink] ?? LIQ.milk, pal = { ...GLP, L: L[0], l: L[1] };
    const body = [0, 1].map((r) => (r >= 2 - Math.ceil(lv * 2 / 3) && lv > 0 ? "1L1" : "121"));
    let rows;
    if (tip) rows = ["..11", lv >= 2 ? ".1L1" : ".121", lv >= 1 ? "1Ll1" : "1221", "11.."];
    else if (n > 1) rows = [lv === 3 ? "1L1.1L1" : "121.121", ...body.map((b) => b + "." + b), "TTTTTTT", ".ttttt."];
    else rows = [lv === 3 ? "1L1" : "121", ...body, lv > 0 ? "1l1" : "121", ".1."];
    PROP[key] = { rows, pal, ax: Math.floor(rows[0].length / 2), ay: rows.length - 2 };
    return key;
  }
  Object.assign(PROP, {
    cookie: { rows: [".88.", "8988", "8898", ".88."], pal: { 8: "#d89c58", 9: "#5e3a24" }, ax: 2, ay: 2 },
    appleSlice: { rows: ["AAA", "AAA", "RRR"], pal: { A: "#fff4d0", R: "#d8344a" }, ax: 1, ay: 2 },
    jamBread: { rows: ["0000", "0JJ0", "0JJ0", "0000"], pal: { 0: "#f0c87a", J: "#d8344a" }, ax: 2, ay: 2 },
    "plate|cookies": { rows: [".8.8.8.", "8988898", "wwwwwww", ".ddddd."], pal: { 8: "#d89c58", 9: "#5e3a24", w: "#f6f1e6", d: "#c9c0ae" }, ax: 3, ay: 2 },
    "plate|apples": { rows: [".AA.AA.", "RRARRA.", "wwwwwww", ".ddddd."], pal: { A: "#fff4d0", R: "#d8344a", w: "#f6f1e6", d: "#c9c0ae" }, ax: 3, ay: 2 },
    "plate|jam": { rows: [".000000", ".0JJ0J0", "wwwwwww", ".ddddd."], pal: { 0: "#f0c87a", J: "#d8344a", w: "#f6f1e6", d: "#c9c0ae" }, ax: 3, ay: 2 },
  });
  // Mom holding up a collectible piece (npc.heldVariant "hat~red~twotone"): the plain picture recolored from the shared
  // table. Built on demand: PROP["kv|<variant>"] (one per variant, a few dozen at most)
  const KNIT_LET = { hat: { r: "M1", R: "M2", W: "T1", w: "T0", p: "P1" }, scarf: { B: "M1", W: "T1" }, sweater: { G: "M1", g: "M2", w: "T1" }, pants: { P: "M1", w: "T1" }, mittens: { R: "M1", W: "T1" }, boots: { G: "M1", d: "M2" } };
  function knitHeldKind(base, variant) {
    const key = "kv|" + variant; if (PROP[key]) return key;
    const L = window.Village?.Knit?.look(variant), src = PROP[base], let_ = KNIT_LET[base]; if (!L || (L.base !== base && !(base === "sweater" && (L.base === "cardigan" || L.base === "vest"))) || !src || !let_) return base;   // (a cardigan or vest is held up like a sweater)
    const pick = (c) => (c[0] === "M" ? L.mainR : c[0] === "T" ? L.trimR : L.pomR)[+c[1]];
    const pal = { ...src.pal }; for (const [ch, c] of Object.entries(let_)) pal[ch] = pick(c);
    const rows = base === "hat" ? [L.style === "pompom" ? "..pp.." : "...r..", ...src.rows.slice(1)] : src.rows;
    PROP[key] = { ...src, rows, pal };
    return key;
  }
  function roundsProps(n, P) {
    const fix = (h) => { if (!h) return h; if (h.kind === "glass") return { ...h, kind: glassKind(n.glass?.kind ?? "milk", n.glass?.level ?? 1, n.glass?.n ?? 1, h.tip) }; if (h.kind === "snack") return { ...h, kind: "plate|" + (n.snack ?? "cookies") }; return h; };
    return P.held?.kind === "glass" || P.held?.kind === "snack" || P.held2?.kind === "glass" || P.held2?.kind === "snack" ? { ...P, held: fix(P.held), held2: fix(P.held2) } : P;
  }
  function drawProp(g, kind, x, y, mirror) { const p = PROP[kind]; if (!p) return; blitP(g, p.rows, R(x) - (mirror ? p.rows[0].length - 1 - p.ax : p.ax), R(y) - p.ay, p.pal, mirror); }
  // the broom: a long handle at an angle with straw bristles at the end
  function drawBroom(g, hx, hy, ang, len = 15) {
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let t = -4; t < len; t++) g.set(R(hx + dx * t), R(hy + dy * t), t % 3 ? "#8a5a32" : "#6b4426");
    const ex = hx + dx * len, ey = hy + dy * len, nx = -dy, ny = dx;
    for (let k = -2.5; k <= 2.5; k += 0.5) for (let t = 0; t < 5; t++) g.set(R(ex + dx * t + nx * k * (1 + t * 0.15)), R(ey + dy * t + ny * k * (1 + t * 0.15)), t === 0 ? "#a8742a" : (k + t) % 2 ? "#e2c070" : "#c8a050");
  }
  // GrandPip's cane: a hooked stick from the hand to the ground
  function drawCane(g, hx, hy, fy, lean) {
    g.set(R(hx) - 1, R(hy) - 1, "#8a5a32"); g.set(R(hx), R(hy) - 1, "#8a5a32");
    line1(g, hx, hy, hx + lean, fy, "#7a4e2c"); line1(g, hx + 1, hy, hx + lean + 1, fy, "#5e3d22");
  }

  // ---------------------------------------------------------------------------------------------- the people
  const GP = {
    id: "grandpip", legLen: 6, seatH: 5, torsoGap: 1,
    pal: { S: "#f2c3a0", s: "#d69c78", z: "#b77c5c", W: "#f4f1ea", w: "#cfc8bd", b: "#d9d4ca", T: "#ece0c4", t: "#c4b494", V: "#7a5236", v: "#5c3d27", P: "#b08a52", U: "#9a3a3a", L: "#5e6e80", l: "#46525f", F: "#4b3425", f: "#33231a", E: "#2a1c24", M: "#7c2d3c", B: "#f08a8a" },
    red: { S: "#ff8f7a", s: "#e0605a", z: "#c04848" },
    headF: ["...SSSS...", ".WSSSSSSW.", "WWSSSSSSWW", "WbbSSSSbbW", "WSSSSSSSSW", "sSSSSzSSSs", "sWWWWWWWWs", ".WWWWWWWW.", ".WWWwwWWW.", "..WWwwWW..", "...WwwW...", "....WW...."],
    headS: ["...SSSS....", "..SSSSSSS..", ".WSSSSSSSS.", "WWSSSSbbbS.", "WWsSSSSSSSS", "WWsSSSSSSzS", ".WsSSWWWWWW", "..sWWWWWWW.", "...WWWwWW..", "....WWwW...", ".....WW...."],
    headB: ["...SSSS...", ".WSSSSSSW.", "WWSSSSSSWW", "WWSSSSSSWW", "WWWSSSSWWW", "WWWWWWWWWW", ".WWWWWWWW.", "..WWWWWW..", "...ssss..."],
    eyesF: [[2, 4], [7, 4]], mouthF: [4, 7], eyeS: [7, 4], mouthS: [8, 7], browF: 3,
    torsoF: [".VVTTTTVV.", "VVVUTTUVVV", "VVVUTTUVPV", "VVVUTTUVVV", "vVVUTTUVVv", "vVVUTTUVVv", "LLLULLULLL", "LLLLLLLLLL"],
    torsoS: [".VVVTT..", "VVVVTTT.", "VVVUTTT.", "VPVUTTT.", "VVVUVVV.", "vVVUVVv.", "LLLULLL.", "LLLLLLL."],
    torsoB: [".VVVVVVV.", "VVUVVVUVV", "VVUVVVUVV", "VVUVPVUVV", "vVUVVVUVv", "vVUVVVUVv", "LLULLLULL", "LLLLLLLLL"],
    sleeve: ["T", "t"], hand: ["S", "s"], leg: ["L", "l"], shoe: ["F", "f"],
  };
  const MOM = {
    id: "mom", legLen: 7, seatH: 5, dress: true, neck: 3,   // (neck: the head sits that many px higher, so her chin clears the collar and puffed shoulders, as 3D)
    pal: { S: "#f6c8a4", s: "#dba07c", z: "#c08060", H: "#8a4a2a", h: "#62331c", K: "#e2707a", k: "#fff2e8", D: "#7d8fcf", d: "#5d6db0", o: "#fbe7a6", A: "#fbf6ea", a: "#dcd2bf", c: "#ffffff", F: "#4b3425", f: "#33231a", E: "#2a1c24", M: "#a8323a", B: "#f2868e", N: "#ee7a86", W: "#ffffff" },
    headF: ["...HHHH...", "..KKKKKK..", ".KKkKKkKK.", "KKKKKKKKKK", "HSSSSSSSSH", "HSSSSSSSSH", "HSSSSSSSSH", ".SSSSSSSS.", "..sSSSSs.."],
    headS: ["..HHH......", ".HHKKKKK...", "HHKKkKKKK..", "HKKKKKKKKK.", "HHHSSSSSSS.", "HHSSSSSSSS.", "HHSSSSSSSSS", ".HSSSSSSSS.", "..sSSSSSS..", "...sSSSs..."],
    headB: ["...HHHH...", "..KKKKKK..", ".KKkKKkKK.", "KKKKKKKKKK", "HHHKKKKHHH", "HHHHkkHHHH", "HHHHHHHHHH", ".HHHHHHHH.", "..ssssss.."],
    eyesF: [[2, 5], [7, 5]], mouthF: [4, 7], eyeS: [7, 5], mouthS: [9, 7], cheekF: [[1, 7], [8, 7]], cheekS: [7, 7],
    torsoF: ["..ccSScc..", ".DcAccAcD.", "DDADoDADDD", "DDAAAAAADD", "DDAAAAAADD", "DdaaaaaadD"],
    torsoS: [".DcSS...", "DDDcAc..", "DoDDAA..", "DDDDAA..", "DDDoAA..", "dDDDaa.."],
    torsoB: ["..cDDDDc..", ".DDADDADD.", "DDDADDADoD", "DDDAaaADDD", "DoDDDDDDDD", "DdddaaaddD"],
    skirtF: ["DDDAAAAAADD", "DoDAAAAAADD", "DDDAAAAAAoDD", "DDoAAAAAADDD", "DDDDAAAAAAoDD", "DoDDAAAAAADDD", "DDDDaaaaaaDoDD", "dDdDdDdDdDdDdd"],
    skirtS: ["DDDDDAA.", "DoDDDAA.", "DDDDoDAA.", "DDDDDDAA.", "DDoDDDDAA", "DDDDDoDAA", "dDdDdDdaa"],
    skirtB: ["DDDDDDDDDDD", "DoDDDDDDDDD", "DDDDDDDoDDDD", "DDoDDDDDDDDD", "DDDDDDDDDoDDD", "DoDDDDDDDDDDD", "DDDDDoDDDDDoDD", "dDdDdDdDdDdDdd"],
    puff: true,
    sleeve: ["D", "d"], hand: ["S", "s"], leg: ["S", "s"], shoe: ["F", "f"],
  };

  // GrandPip's straw hat (as 3D's gear "straw"): a wide brim (16 px, his head is 10), a rounded crown over his bald top,
  // a dark ribbon band, the straw woven light and dark (a checker), the brim's edge a little frayed. Masks: # straw,
  // = the brim's shaded underside, b the band, o a stray straw end. ox/oy: where the mask sits from the head's corner
  const HAT2 = {
    pal: { a: "#fff2b0", b2: "#f2d27a", c: "#dcb25e", d: "#ad823a", band: "#683428", bandHi: "#8a4a3c", o: "#c9a048" },
    front: { ox: -3, oy: -4, rows: ["......####......", ".....######.....", "....########....", "....bbbbbbbb....", ".##############.", "################", "o.==========.==o", ".o............o."] },
    side: { ox: -2, oy: -4, rows: [".....####......", "....######.....", "...########....", "...bbbbbbbb....", ".#############.", "###############", "o==.=======.==o"] },
    held: { ox: 0, oy: 0, rows: ["....####....", "...######...", "..bbbbbbbb..", ".##########.", "############", "o.========.o"] },
  };
  function drawStrawHat(l, m, x0, y0) {
    const P = HAT2.pal;
    m.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const ch = r[i]; if (ch === ".") continue; const x = x0 + m.ox + i, y = y0 + m.oy + j, w = (x + y) & 1;
      l.set(x, y, ch === "#" ? (w ? P.a : P.b2) : ch === "=" ? (w ? P.c : P.d) : ch === "b" ? (j === 3 && w ? P.bandHi : P.band) : P.o); } });
  }

  // a pose → a picture. view: "front" | "back" | "side" (facing right)
  // P: { y, crouch, lean, hunch, hx, hy, dx, aR:[fw,dn,out], aL, fR:[fw,lift], fL, seated, kick:[l,r], face, mouth, blink, held, held2, sway, bounce }
  function renderHuman(S, view, P, face) {
    const g = new Grid(32, 40), cx = 16 + R(P.dx ?? 0), FY = 37;
    const pal = S.pal;   // (a red face is only a flush on the cheeks and nose: drawFace, never the whole head)
    const legC = [pal[S.leg[0]], pal[S.leg[1]]], shoe = [pal[S.shoe[0]], pal[S.shoe[1]]];
    const y0 = R(P.y ?? 0), seated = Boolean(P.seated), hunch = P.hunch ?? 0;
    const hipY = (seated ? FY - S.seatH : FY - S.legLen + R(P.crouch ?? 0)) + y0;
    const front = view === "front", back = view === "back", side = view === "side";
    const torso = side ? S.torsoS : back ? S.torsoB : S.torsoF;
    const skirt = S.dress ? (side ? S.skirtS : back ? S.skirtB : S.skirtF) : null;
    // the dress's skirt runs from the waist to the ground; trousers' torso ends at the hip
    const waistY = S.dress ? (seated ? hipY - 1 : hipY - 1 - 0) : hipY;
    const tH = torso.length, tW = torso[0].length;
    const top = (S.dress ? waistY - tH + 1 : hipY - tH + 1);
    const lean = R(P.lean ?? 0);
    const tx0 = side ? cx - 4 : cx - Math.floor(tW / 2);
    // (worn gear from data, creator C9: shared/village-gear.js draws each piece's overlay at its layer, on this body's
    // anchors; hx, hy: the skull's top-left, 10 wide in front and back, 11 in profile)
    const GK = S.gear2d ? window.Village?.GearKit?.hooks?.human2d : null;
    const gear = GK ? (where, more) => { const hd = side ? S.headS : back ? S.headB : S.headF, hx0g = (side ? cx - 6 : cx - 5) - (S.headOx ?? 0) + lean + R(P.hx ?? 0) + (side ? R(hunch) : 0), hy0g = top - hd.length + 3 - (S.neck ?? 0) + R(P.hy ?? 0) + R(hunch);
      GK(S, where, { view, lay: () => lay(), comp: (gl, inner) => comp(g, gl, inner), under: (gl) => { for (let i = 0; i < gl.a.length; i++) if (gl.a[i] && !g.a[i]) g.a[i] = gl.a[i]; },
        vars: { view, side, back, front, cx, FY, hipY, top, waistY, tx0, tW, tH, trows: torso, lean, sway: P.sway ?? 0, seated, hunch, dress: Boolean(S.dress), hx: hx0g + (S.headOx ?? 0), hy: hy0g + (S.skullDy ?? 0), ...more } }); } : null;
    if (gear) gear("back", {});
    // ---- legs (or feet under the skirt)
    let l = lay();
    const fR = P.fR ?? [0, 0], fL = P.fL ?? [0, 0];
    if (seated) {
      const kick = P.kick ?? [0, 0];
      if (side) {
        for (const [k, dark] of [[kick[1], true], [kick[0], false]]) {
          const hx = cx - 1 + (dark ? 1 : 0), kx = hx + 5, ax = kx + R(k);
          tline(l, hx, hipY, kx, hipY, legC[dark ? 1 : 0], legC[1]); tline(l, kx, hipY + 1, ax, FY - 1, legC[dark ? 1 : 0], legC[1]);
          for (let x = 0; x < 3; x++) l.set(ax + x, FY, shoe[dark ? 1 : 0]);
        }
      } else {
        for (const [sx, k] of [[cx - 3, kick[0]], [cx + 1, kick[1]]]) {
          rect(l, sx, hipY, 3, 2, back ? legC[1] : legC[0]); rect(l, sx, hipY + 2, 3, 1, legC[1]);
          const fy = FY - (k > 0 ? R(k) : 0);
          for (let y = hipY + 3; y <= fy - 1; y++) { l.set(sx, y, legC[0]); l.set(sx + 1, y, legC[0]); l.set(sx + 2, y, legC[1]); }
          if (!back) rect(l, sx, fy, 3, 1, shoe[0]);
        }
      }
    } else if (side) {
      for (const [f, dark] of [[fL, true], [fR, false]]) {
        const hx = cx - 1 + (dark ? 1 : 0), ax = hx + R(f[0]), ay = FY - 1 - R(f[1]);
        const kx = R((hx + ax) / 2) + (P.crouch > 0 ? R(P.crouch * 0.7) : 0) + (f[1] > 1 ? 1 : 0), ky = R((hipY + ay) / 2);
        if (!S.dress) { tline(l, hx, hipY, kx, ky, legC[dark ? 1 : 0], legC[1]); tline(l, kx, ky, ax, ay, legC[dark ? 1 : 0], legC[1]); }
        else { l.set(ax, ay, legC[1]); }
        for (let x = 0; x < 3; x++) { l.set(ax + x, ay + 1, shoe[dark ? 1 : 0]); } l.set(ax, ay, shoe[1]);
      }
    } else {
      for (const [sx0, f, out] of [[cx - 3, back ? fL : fR, -1], [cx + 1, back ? fR : fL, 1]]) {
        const sx = sx0 + R(f[2] ?? 0);   // (f[2]: a sideways step, front and back views)
        const ay = FY - 1 - R(f[1]);
        if (!S.dress) { const kx = sx + (P.crouch > 0 ? out : 0); tline(l, sx, hipY, kx, R((hipY + ay) / 2), legC[0], legC[1]); tline(l, kx, R((hipY + ay) / 2), sx, ay, legC[0], legC[1]); }
        if (!back) { for (let x = 0; x < 3; x++) l.set(sx + x - (out < 0 ? 1 : 0), ay + 1, shoe[0]); }
        else { for (let x = 0; x < 3; x++) l.set(sx + x - (out < 0 ? 1 : 0), ay + 1, shoe[1]); }
      }
    }
    comp(g, l, false);
    if (gear) gear("legs", {});
    // ---- the far arm (side view) and things held behind (back view)
    const shY = top + 1 + R(hunch * 0.5), shR = side ? [cx + 1 + lean, shY] : [tx0 - 1 + (back ? tW + 1 : 0), shY], shL = side ? [cx + lean, shY] : [tx0 + tW - (back ? tW + 1 : 0), shY];
    const sleeve = [pal[S.sleeve[0]], pal[S.sleeve[1]]], hand = [pal[S.hand[0]], pal[S.hand[1]]];
    const handPos = (sh, a, sgn) => side ? [sh[0] + (a[0] ?? 0), sh[1] + (a[1] ?? 0)] : [sh[0] + sgn * (a[2] ?? 0) + (a[0] > 2 ? -sgn * 0 : 0), sh[1] + (a[1] ?? 0) - (a[0] > 3 ? 1 : 0)];
    const aR = P.aR ?? [0, 7, 0], aL = P.aL ?? [0, 7, 0];
    const sgnR = side ? 1 : back ? 1 : -1, sgnL = -sgnR;
    const hR = handPos(shR, aR, sgnR), hL = handPos(shL, aL, sgnL);
    function arm(gg, sh, h, a, sgn, dark) {
      const mx = (sh[0] + h[0]) / 2 + (side ? -1 : sgn * 1), my = (sh[1] + h[1]) / 2 + 1;
      const c1 = dark ? sleeve[1] : sleeve[0], c2 = dark ? hand[1] : hand[0];
      tline(gg, sh[0], sh[1], mx, my, c1, sleeve[1]); tline(gg, mx, my, h[0], h[1], c2, hand[1]);
      if (S.puff) { gg.set(R(sh[0]) - 1, R(sh[1]), c1); gg.set(R(sh[0]) + 1, R(sh[1]) - 1, c1); gg.set(R(sh[0]), R(sh[1]) - 1, c1); gg.set(R(sh[0]) + (side ? 0 : sgn), R(sh[1]) + 1, sleeve[1]); gg.set(R(mx), R(my), pal.A); gg.set(R(mx) + 1, R(my), pal.a); }
      gg.set(R(h[0]), R(h[1]), c2); gg.set(R(h[0]) + 1, R(h[1]), c2); gg.set(R(h[0]), R(h[1]) + 1, hand[1]); gg.set(R(h[0]) + 1, R(h[1]) + 1, hand[1]);
    }
    const heldList = [P.held, P.held2].filter(Boolean);
    const behind = (h) => back ? true : h.behind;
    if (side) { l = lay(); arm(l, shL, hL, aL, sgnL, true); comp(g, l, false); }
    for (const h of heldList) if (behind(h)) { l = lay(); drawHeld(l, h, { hR, hL, side, back, cx, FY, top, lean }); comp(g, l, false); }
    if (gear) gear("behind", { hR, hL, shR, shL });   // (held gear behind the body: from the back, or on the far hand)
    // ---- the skirt and the body
    if (skirt) {
      l = lay(); const sw = R(P.sway ?? 0), sH = FY - waistY;
      const rows = skirt.slice(0, Math.max(3, sH)); while (rows.length < sH) rows.splice(rows.length - 1, 0, rows[rows.length - 2]);
      rows.forEach((r, j) => { const k = j / Math.max(1, rows.length - 1), off = R(sw * k * k), w = r.length, x0 = side ? cx - 4 - (w > 8 ? 1 : 0) + (j > rows.length - 3 ? off : R(off / 2)) : cx - Math.floor(w / 2) + off; for (let x = 0; x < w; x++) { const ch = r[x]; if (ch !== ".") l.set(x0 + x, waistY + 1 + j, pal[ch]); } });
      if (seated) { l = lay(); rows.slice(0, 4).forEach((r, j) => { const w = r.length; for (let x = 0; x < w; x++) if (r[x] !== ".") l.set(cx - Math.floor(w / 2) + x + (side ? 2 : 0), waistY + 1 + j, pal[r[x]]); }); }
      comp(g, l, true);
    }
    l = lay();
    torso.forEach((r, j) => { const sh = j < tH / 2 ? lean : R(lean / 2); for (let x = 0; x < r.length; x++) { const ch = r[x]; if (ch !== ".") l.set(tx0 + x + sh, top + j, pal[ch]); } });
    comp(g, l, true);
    if (gear) gear("body", { hR, hL, shR, shL });
    // (side view: the near arm goes under the chin unless the hand is raised above the shoulder, so the puffed sleeve
    // never covers the face)
    const armFirst = side && (aR[1] ?? 0) >= -2;
    if (armFirst) { l = lay(); arm(l, shR, hR, aR, sgnR, false); comp(g, l, true); }
    // ---- the head and face
    const head = side ? S.headS : back ? S.headB : S.headF;
    const hx0 = (side ? cx - 6 : cx - 5) - (S.headOx ?? 0) + lean + R(P.hx ?? 0) + (side ? R(hunch) : 0), hy0 = top - head.length + 3 - (S.neck ?? 0) + R(P.hy ?? 0) + R(hunch);
    l = lay(); blitP(l, head, hx0, hy0, pal);
    const tr = R(P.trail ?? 0);
    if (S.id === "mom") { const kx = side ? hx0 + 1 - tr : back ? hx0 + 7 + tr : hx0 + 8 + tr, ky = hy0 + 3; l.set(kx, ky, pal.K); l.set(kx + (tr >= 0 ? 1 : -1), ky + 1, pal.K); l.set(kx, ky + 1, pal.k); }
    if (S.id === "grandpip" && !back) { const bx = side ? hx0 + 6 + tr : hx0 + 4 + tr, by = side ? hy0 + 11 : hy0 + 12; l.set(bx, by, pal.W); l.set(bx + 1, by, pal.w); }
    if (!back) drawFace(l, S, view, hx0, hy0, P, face, pal);
    comp(g, l, true);
    if (P.specs && P.specs !== "hand" && !back) { l = lay(); drawSpecs(l, S, view, hx0, hy0, P.specs === "low"); comp(g, l, false); }   // (GrandPip's reading spectacles)
    if (P.pipeMouth && !back) { l = lay(); drawMouthPipe(l, view, hx0, hy0, P.pipeMouth); comp(g, l, true); }
    if (P.strawHat === "straw") { l = lay(); drawStrawHat(l, side ? HAT2.side : HAT2.front, hx0, hy0); comp(g, l, true); }
    if (gear) gear("head", { hR, hL });
    // ---- the near arms and held things in front
    l = lay();
    if (side) { if (!armFirst) arm(l, shR, hR, aR, sgnR, false); }
    else if (P.armsBehindHead) { /* none */ }
    else { arm(l, shR, hR, aR, sgnR, back); arm(l, shL, hL, aL, sgnL, back); }
    comp(g, l, !P.flatArms);   // (flatArms: no dark edge where the arms cross the body, so busy hands stay readable)
    if (gear) gear("hands", { hR, hL, shR, shL });
    for (const h of heldList) if (!behind(h)) { l = lay(); drawHeld(l, h, { hR, hL, side, back, cx, FY, top, lean }); comp(g, l, true); }
    if (gear) gear("held", { hR, hL, shR, shL });
    if (P.strawHat === "hand") { l = lay(); drawStrawHat(l, HAT2.held, R(hL[0]) - 6 + (side ? 1 : 0), R(hL[1]) - 4); comp(g, l, true); l = lay(); l.set(R(hL[0]), R(hL[1]), hand[0]); l.set(R(hL[0]) + 1, R(hL[1]), hand[0]); comp(g, l, false); }
    // the hands over held things (gripping)
    // the banjo goes over his sleeves (it sits in his lap), then his hands go back on top: one strumming, one on the neck
    if (P.lapBanjo && !back) { l = lay(); drawLapBanjo(l, view, cx, hipY, P.lapBanjo); comp(g, l, true); l = lay(); for (const hp of [hR, hL]) { l.set(R(hp[0]), R(hp[1]), hand[0]); l.set(R(hp[0]) + 1, R(hp[1]), hand[0]); l.set(R(hp[0]), R(hp[1]) + 1, hand[1]); l.set(R(hp[0]) + 1, R(hp[1]) + 1, hand[1]); } comp(g, l, true); }
    // GrandPip's book (open in his hands, closed or sagging open on his lap, in his hand), then his hands over it
    if (P.book && !back) { l = lay(); drawBook(l, view, cx, hipY, hR, hL, P.book); comp(g, l, true); if (P.book.mode === "read") { l = lay(); for (const hp of [hR, hL]) { l.set(R(hp[0]), R(hp[1]), hand[0]); l.set(R(hp[0]) + 1, R(hp[1]), hand[0]); } comp(g, l, false); } }
    if (P.specs === "hand" && !back) { l = lay(); const hx = R(hR[0]), hy = R(hR[1]) - 1; l.set(hx - 1, hy, "#d8b860"); l.set(hx + 1, hy, "#d8b860"); l.set(hx, hy, "#ffffff"); comp(g, l, false); }
    if (P.puff && !back) { l = lay(); const px0 = side ? hx0 + 12 : hx0 + 11, py0 = hy0 + 6 - (3 - P.puff); for (const [dx, dy] of [[0, 0], [1, 0], [0, -1], [1, -1], [2, -1], [1, -2], [2, 0], [-1, -1], [2, -2]].slice(0, 3 + P.puff * 2)) l.set(px0 + dx, py0 + dy, dy === -2 ? "#e4e2ec" : "#b4b2c4"); comp(g, l, false); }
    if (P.needles && !back) { l = lay(); drawNeedles(l, hR, hL, P.needles); comp(g, l, false); l = lay(); for (const hp of [hR, hL]) { l.set(R(hp[0]), R(hp[1]), hand[0]); l.set(R(hp[0]) + 1, R(hp[1]), hand[0]); } comp(g, l, false); }
    if (heldList.some((h) => !behind(h) && h.grip)) { l = lay(); for (const hp of [hR, hL]) { l.set(R(hp[0]), R(hp[1]), hand[0]); l.set(R(hp[0]) + 1, R(hp[1]), hand[0]); } comp(g, l, false); }
    return outline(g);
  }
  // GrandPip's banjo, cradled low on his lap: a cream drum head in a wooden rim with little brackets, the neck angled up
  // across him with frets, a peghead with tuning pegs, strings; o = { strum 0|1, fret 0..2 }
  function drawLapBanjo(g, view, cx, hipY, o) {
    const dx = view === "side" ? cx + 3 : cx - 1, dy = hipY + 1, r = 5;
    // the neck (behind the drum), up and across to his left (screen right)
    const nx0 = dx + 3, ny0 = dy - 1, len = 9;
    for (let i = 0; i < len; i++) { const x = R(nx0 + i * 0.85), y = R(ny0 - i * 0.5); g.set(x, y, "#7a4e2c"); g.set(x, y + 1, "#5a3a20"); if (i > 1 && i % 3 === 0) g.set(x, y, "#d8d0c0"); }
    const px0 = R(nx0 + len * 0.85), py0 = R(ny0 - len * 0.5);
    g.set(px0, py0, "#6b4426"); g.set(px0 + 1, py0, "#6b4426"); g.set(px0, py0 - 1, "#6b4426"); g.set(px0 + 1, py0 - 1, "#8a5a32");
    g.set(px0 - 1, py0 - 1, "#e8e0d0"); g.set(px0 + 2, py0, "#e8e0d0"); g.set(px0 + 2, py0 - 2, "#e8e0d0");   // tuning pegs
    // the drum: wooden rim, metal brackets, cream head (lit upper left), the bridge, strings
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = (x * x + y * y) / (r * r + 0.8); if (d > 1) continue; g.set(dx + x, dy + y, d > 0.78 ? "#5e3d22" : d > 0.55 ? ((x + y) % 3 === 0 ? "#d8dce8" : "#a8743c") : (x < 0 && y < 0 ? "#fffaf0" : "#f2e6c8")); }
    g.set(dx, dy + 1, "#6b4426"); g.set(dx + 1, dy + 1, "#6b4426");
    for (let i = 0; i < 4; i++) g.set(dx + 1 + R(i * 0.5), dy - i, "#c8c0b0");
    // the strum: a little shimmer when the strings ring
    if (o.strum) { g.set(dx - 1, dy - 2, "#ffffff"); g.set(dx + 3, dy - 3, "#ffffff"); }
  }
  // GrandPip's round wire-rim spectacles (shared/village-homelife.js gp.specs): a thin gold rim round each eye, a bridge,
  // a glint; low: slid down his nose (a pixel lower)
  function drawSpecs(g, S, view, ox, oy, low) {
    const W = "#d8b860", Gl = "#ffffff", set = (x, y, c) => g.set(ox + x, oy + y, c), d = low ? 1 : 0;
    const ring = (x, y) => { for (const dx of [-1, 0, 1]) { set(x + dx, y - 1, W); set(x + dx, y + 1, W); } set(x - 2, y, W); set(x + 2, y, W); set(x - 1, y - 1, Gl); };
    if (view === "front") { const [[ax, ay], [bx, by]] = S.eyesF; ring(ax, ay + d); ring(bx, by + d); }
    else { const [ex, ey] = S.eyeS; ring(ex, ey + d); set(ex - 3, ey + d, W); set(ex - 4, ey + d - 1, W); }
  }
  // his book: o = { mode: "read" (open, held up between his hands) | "lap" (closed on his lap) | "sag" (open, sunk onto
  // his lap) | "hand" (closed, in his right hand), turn 0..1 (a page turning over the spine) or −1 }
  function drawBook(g, view, cx, hipY, hR, hL, o) {
    const C = "#a24a42", c = "#7a3232", P = "#fffdf4", p = "#e4d8bc";
    if (o.mode === "hand") { const x = R(hR[0]) - 1, y = R(hR[1]) - 2; rect(g, x, y, 3, 3, C); g.set(x + 2, y + 1, P); g.set(x + 2, y + 2, c); return; }
    if (o.mode === "lap") { const x = (view === "side" ? cx + 1 : cx - 2), y = hipY - 1; rect(g, x, y, 5, 2, C); for (let i = 0; i < 4; i++) g.set(x + i, y + 1, i === 0 ? c : P); return; }
    if (view === "side") {
      // edge-on from the side: the open pages fanned up toward his face
      const x = R(hR[0]) - 1, y = (o.mode === "sag" ? hipY - 1 : R(hR[1]) - 2);
      for (let i = 0; i < 4; i++) { g.set(x + i, y + 2 - (i >> 1), C); g.set(x + i, y + 1 - (i >> 1), i === 3 ? p : P); }
      return;
    }
    const mx = o.mode === "sag" ? cx : R((hR[0] + hL[0]) / 2) + 1, y = o.mode === "sag" ? hipY - 1 : Math.min(R(hR[1]), R(hL[1])) - 2, w = 4;
    for (let x = -w; x < w; x++) { g.set(mx + x, y + 2, C); g.set(mx + x, y + 1, x === -1 || x === 0 ? p : P); g.set(mx + x, y, x === -1 || x === 0 ? p : (Math.abs(x) === w || x === w - 1 ? C : P)); }
    g.set(mx - w - 1, y + 1, C); g.set(mx + w, y + 1, C);
    if (o.mode === "read" && o.turn >= 0) { const tx = mx + 2 - R(o.turn * 4); g.set(tx, y - 1, P); g.set(tx + 1, y - 1, P); g.set(tx, y - 2 + R(Math.sin(o.turn * Math.PI) * -1), p); }
  }
  // the reading acts (as 3D's art3d/home-rig.js): seated, all from n.act, n.k and gp.pageTurn
  function gpReadPose(n, P0) {
    const t = n.actT ?? 0, k = clamp(n.k ?? 0, 0, 1), br = Math.sin(t * 2.2) > 0.6 ? -1 : 0;
    const B = { seated: true, hunch: 1, aR: [2, 6, 1], aL: [2, 6, 1], y: br, cane: false, held: null, held2: null };
    const LAP = [2, 6, 1], POCKET = [2, 2, -3], FACE = [3, -3, -2], NOSE = [4, -4, -3], TABLE = [2, 8, 4], BOOK = [3, 4, -1];
    const L3 = (a, b, u) => a.map((v, i) => R(lerp(v, b[i], u)));
    const book = n.held === "book" ? { mode: "lap", turn: -1 } : null;
    switch (n.act) {
      case "takeBook": case "setBook": { const r = Math.sin(k * Math.PI); return { ...B, lean: R(r), aR: L3(LAP, TABLE, r), book: book && { mode: r > 0.5 ? "hand" : "lap", turn: -1 }, faceOver: "smile" }; }
      case "specsOn": case "specsOff": {
        const on = n.act === "specsOn", kk = on ? k : 1 - k;
        const aR = kk < 0.35 ? L3(LAP, POCKET, ease(kk / 0.35)) : kk < 0.7 ? L3(POCKET, FACE, ease((kk - 0.35) / 0.35)) : L3(FACE, NOSE, Math.sin((kk - 0.7) / 0.3 * Math.PI));
        const inHand = on ? k >= 0.35 && k < 0.7 : k >= 0.3 && k < 0.65;
        return { ...B, aR, hy: kk < 0.35 ? 1 : 0, book, specs: inHand ? "hand" : undefined };
      }
      case "specsPush": { const u = Math.sin(k * Math.PI); return { ...B, aR: L3(BOOK, NOSE, u), aL: BOOK, book: { mode: "read", turn: -1 } }; }
      case "read": { const u = n.pageTurn != null && n.pageTurn >= 0 ? clamp(n.pageTurn, 0, 1) : -1; return { ...B, hy: 1, aR: u >= 0 ? [3, 4 - R(Math.sin(u * Math.PI) * 2), R(lerp(-1, -4, u))] : BOOK, aL: BOOK, book: { mode: "read", turn: u >= 0 ? Math.round(u * 8) / 8 : -1 } }; }
      case "readDoze": { const nod = Math.sin(t * 1.3); return { ...B, hy: 2 + (nod > 0.3 ? 1 : 0), hunch: 2, aR: [2, 7, 0], aL: [2, 7, 0], y: nod > 0 ? 0 : 1, book: { mode: "sag", turn: -1 }, faceOver: "sleep" }; }
    }
    return P0;
  }
  const READ2 = new Set(["takeBook", "setBook", "specsOn", "specsOff", "specsPush", "read", "readDoze"]);
  // GrandPip's tummy trouble (shared/village-homelife.js, as 3D): "tummy" (hunched, clutching his belly, a wobble),
  // "hurry" (the quick shuffle, hands still on it), "relief" (standing tall, eyes shut, then a pat on the belly)
  const TUMMY2 = new Set(["tummy", "hurry", "relief"]);
  function gpTummyPose(n) {
    const t = n.actT ?? 0, k = clamp(n.k ?? 0, 0, 1), belly = [3, 6, -3];
    if (n.act === "tummy") { const w = R(Math.sin(t * 9) * 0.6); return n.seated ? { seated: true, hunch: 2, lean: 1, dx: w, aR: belly, aL: belly, cane: false, faceOver: "sad" } : { hunch: 2, lean: 1, crouch: 1, dx: w, aR: belly, aL: belly, cane: false, faceOver: "sad" }; }
    if (n.act === "hurry") { const w = walkLegs(n.ph ?? t, 1.6, 2.5, 2, n.gaitKind ? n.gait : null); return { hunch: 2, lean: 1, y: w.y, fR: w.fR, fL: w.fL, aR: belly, aL: [3, 6 + (w.s > 0 ? 1 : 0), -3], cane: false, faceOver: "sad", dx: R(w.s * 0.5) }; }
    if (k < 0.55) { const e = Math.sin(k / 0.55 * Math.PI); return { hunch: 0, lean: -R(e), hy: -R(e), aR: [1, 7, 2], aL: [1, 7, 2], y: -R(e * 0.6), cane: false, faceOver: "content", mouthOver: e > 0.4 ? 1 : 0 }; }
    const pat = Math.floor(t * 6) % 2; return { hunch: 0, aR: [3, pat ? 6 : 5, -3], aL: [1, 7, 2], cane: false, faceOver: "happy" };
  }
  // Mom's cooking (shared/village-kitchen.js, as 3D): the dish steps' acts and their kitchen things
  Object.assign(PROP, {
    mixBowl: { rows: ["..ws..", "..ww..", "BYYYYB", "bBBBBb", ".bbbb."], pal: { w: "#e8eef4", s: "#a87442", B: "#9cc0e8", b: "#6a8ac8", Y: "#f2dca0" }, ax: 3, ay: 2 },
    bowl: { rows: ["BYYYYB", "bBBBBb", ".bbbb."], pal: { B: "#9cc0e8", b: "#6a8ac8", Y: "#f2dca0" }, ax: 3, ay: 1 },
    bowlTip: { rows: ["....YY", "..BBYB", ".BBBb.", "bbbb.."], pal: { B: "#9cc0e8", b: "#6a8ac8", Y: "#f2dca0" }, ax: 3, ay: 1 },
    skillet: { rows: ["kkkkk....", "kGGGkhhhh", ".kkk....."], pal: { k: "#3a3640", G: "#5a5660", h: "#6b4426" }, ax: 8, ay: 1 },
    pancake: { rows: ["CCC", "ccc"], pal: { C: "#f2c46a", c: "#c88a3a" }, ax: 1, ay: 1 },
    dough: { rows: [".DDDD.", "DDDDDD", ".dddd."], pal: { D: "#f6efe0", d: "#d8ccb0" }, ax: 3, ay: 1 },
    loaf: { rows: [".LLLL.", "LllllL", "LLLLLL"], pal: { L: "#c07a34", l: "#e8b060" }, ax: 3, ay: 1 },
    tray: { rows: ["c.c.c.", "tttttt"], pal: { c: "#c88a4a", t: "#9096a8" }, ax: 3, ay: 1 },
    knife: { rows: ["ssss..", "....hh"], pal: { s: "#e8eef4", h: "#6b4426" }, ax: 5, ay: 1 },
    board: { rows: [".oGo..", "WWWWWW", "wwwwww"], pal: { o: "#f0903a", G: "#6ab060", W: "#c89a5a", w: "#8a6a3a" }, ax: 3, ay: 1 },
    ladle: { rows: ["...h", "..h.", ".h..", "SS..", "SS.."], pal: { h: "#a8b0b8", S: "#7a808a" }, ax: 2, ay: 2 },
    jar: { rows: [".ll.", "JjjJ", "JRRJ", "JRRJ", ".JJ."], pal: { l: "#d8b860", J: "#cfe0e8", j: "#ffffff", R: "#c63a52" }, ax: 2, ay: 2 },
    stack: { rows: [".CC..", "CCCC.", "cccc.", "wwwww"], pal: { C: "#f2c46a", c: "#c88a3a", w: "#f6f1e6" }, ax: 2, ay: 2 },
  });
  const COOK2 = new Set(["whisk", "pour", "flip", "fry", "knead", "chop", "ladle", "fill"]);
  function momCookPose(n, P0) {
    const t = n.actT ?? 0, k = clamp(n.k ?? 0, 0, 1), base = { aR: [2, 6, -2], aL: [2, 6, -2], y: P0?.y ?? 0, sway: 0 };
    switch (n.act) {
      case "whisk": { const a = t * 14; return { ...base, hy: 1, aL: [3, 5, -2], aR: [3 + R(Math.cos(a) * 0.8), 4 + R(Math.sin(a) * 0.6), -1], held: { kind: "mixBowl", hand: "L", dy: 0 }, faceOver: "smile" }; }
      case "pour": { const e = Math.sin(k * Math.PI); return { ...base, hy: 1, lean: 1, aR: [3, 4 - R(e * 2), -1], aL: [3, 4 - R(e * 2), -1], held: { kind: e > 0.45 ? "bowlTip" : n.held === "skillet" ? "skillet" : "bowl", hand: "mid", dy: -1 }, faceOver: "smile" }; }
      case "flip": { const j = Math.sin(k * Math.PI); return { ...base, aR: [3, R(5 - 3 * j), 1], aL: [2, 6, -2], held: { kind: "skillet", hand: "R" }, held2: { kind: "pancake", hand: "R", dx: -3, dy: -2 - R(5 * j) }, faceOver: j > 0.5 ? "happy" : "smile" }; }
      case "fry": { const w = R(Math.sin(t * 6) * 0.6); return { ...base, hy: 1, aR: [3, 5, 1], aL: [3, 4 + w, -2], held: { kind: "skillet", hand: "R" }, held2: { kind: "fork", hand: "L", dy: -1 }, faceOver: "smile" }; }
      case "knead": { const a = Math.sin(t * 5); return { ...base, hy: 1, lean: 1, aR: [3, 6 + (a > 0 ? 1 : 0), -1], aL: [3, 6 + (a < 0 ? 1 : 0), -1], held: { kind: "dough", hand: "mid", dy: 1 }, faceOver: "smile" }; }
      case "chop": { const c = Math.abs(Math.sin(t * 9)); return { ...base, hy: 1, lean: 1, aR: [3, 5 - R(c * 2), 0], aL: [3, 6, -2], held: { kind: "board", hand: "mid", dy: 2 }, held2: { kind: "knife", hand: "R", dy: -1 }, faceOver: "smile" }; }
      case "ladle": { const u = Math.sin(k * Math.PI); return { ...base, hy: 1, aR: [3, R(5 - 2 * u), R(lerp(2, -1, k))], aL: [2, 6, -2], held: { kind: "ladle", hand: "R" }, faceOver: "smile" }; }
      case "fill": { return { ...base, hy: 1, aL: [3, 5, -2], aR: [3, 3, -1], held: { kind: "jar", hand: "L" }, held2: { kind: "ladle", hand: "R" }, faceOver: "smile" }; }
    }
    return P0;
  }
  // a briar pipe in the corner of his mouth, the bowl poking out past the beard (lit: an ember on top)
  function drawMouthPipe(g, view, hx0, hy0, o) {
    const side = view === "side";
    const mx = side ? hx0 + 10 : hx0 + 7, my = side ? hy0 + 7 : hy0 + 7;
    for (let i = 0; i < 2; i++) g.set(mx + i, my, "#4a2c18");
    const bx = mx + 2, by = my - 2;
    for (let y = 0; y < 3; y++) for (let x = 0; x < 2; x++) g.set(bx + x, by + y, x === 0 ? "#b07a4a" : y === 2 ? "#5a3420" : "#8a5530");
    g.set(bx + 1, by, o.lit ? (o.glow ? "#ffd060" : "#ff8a30") : "#2a1c24");
    if (o.briar) {   // the Captain's Briar (gifts.js): an amber stem, a silver band, a bigger dark polished bowl
      g.set(mx, my, "#f6b448"); g.set(mx + 1, my, "#f2f4fa");
      for (let y = -1; y < 3; y++) for (let x = 0; x < 3; x++) g.set(bx + x, by + y, x === 0 ? (y < 1 ? "#d08a5a" : "#8a4228") : y === 2 ? "#36140c" : "#5c2818");
      g.set(bx + 1, by - 1, o.lit ? (o.glow ? "#ffd060" : "#ff8a30") : "#2a1418"); g.set(bx + 2, by - 1, "#2a1418");
    }
  }
  // Mom's long knitting needles with little red knobs, crossing up from her hands; the stitch is in o.stab
  // o = { stab 0..1 (the right needle pushed through), wrap, click, k (the work's progress 0..1) }; drawn flat (no inner
  // outline), the work with its own dark edge so it reads over the white apron
  function drawNeedles(g, hR, hL, o) {
    const a = [R(hR[0]) + 1, R(hR[1])], b = [R(hL[0]), R(hL[1])], mx = R((a[0] + b[0]) / 2), my = Math.max(a[1], b[1]);
    // the work (red and white rows, as 3D's blanket) hanging from the needles down over her lap, growing with progress
    const k = o.k ?? 0.3, w = 4 + R(k * 4), h = 2 + R(k * 3), x0 = mx - Math.floor(w / 2), y0 = my + 1;
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) g.set(x0 + x, y0 + y, "#2a1c24");
    // (knitting something for Pip: in that piece's colors, shared/knit-colors.js; else her red-and-cream blanket)
    const kv = o.v && window.Village?.Knit?.look(o.v), cM = kv ? kv.mainR[1] : "#e65f5f", cD = kv ? kv.mainR[2] : "#b8424a", cT = kv ? kv.trimR[1] : "#f4f0ea";
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g.set(x0 + x, y0 + y, (y >> 0) % 2 ? cT : (x + y) % 3 === 0 ? cD : cM);
    // the live stitches bunched on the needles between her hands
    for (let x = a[0]; x <= b[0]; x++) g.set(x, my, x % 2 ? cM : cT);
    // two long needles, crossing up and out from her hands (red knobs at the hand ends); the right one stabs in
    const s = o.stab ?? 0, tipR = [a[0] + 8 - R(s), a[1] - 4 + R(s)], tipL = [b[0] - 8, b[1] - 4];
    line1(g, b[0], b[1], tipL[0], tipL[1], "#3a2414"); line1(g, a[0], a[1], tipR[0], tipR[1], "#5a3a22");
    g.set(tipR[0], tipR[1], "#f2f4fa"); g.set(tipL[0], tipL[1], "#f2f4fa");
    g.set(a[0] - 1, a[1] + 1, "#e04848"); g.set(b[0] + 1, b[1] + 1, "#e04848");
    // the yarn wrapped round the right tip, and the click: a little white glint where the needles meet
    if (o.wrap) { g.set(tipR[0] - 1, tipR[1], cM); g.set(tipR[0], tipR[1] + 1, cM); }
    if (o.click) { g.set(R((tipR[0] + tipL[0]) / 2), Math.min(tipR[1], tipL[1]) - 2, "#ffffff"); g.set(R((tipR[0] + tipL[0]) / 2) + 2, Math.min(tipR[1], tipL[1]) - 1, "#fff6c0"); }
  }
  function drawHeld(g, h, o) {
    const at = h.hand === "L" ? o.hL : h.hand === "mid" ? [(o.hR[0] + o.hL[0]) / 2, (o.hR[1] + o.hL[1]) / 2] : o.hR;
    const x = at[0] + (h.dx ?? 0), y = at[1] + (h.dy ?? 0);
    if (h.kind === "broom") return drawBroom(g, x, y, h.ang ?? 1.9, h.len ?? 15);
    if (h.kind === "cane") return drawCane(g, x, y + 1, o.FY, h.lean ?? 1);
    if (h.kind === "caneUp") { const dx = h.wave ? 7 : 5, dy = h.wave ? -4 : -6; line1(g, x - 3, y + 2, x + dx, y + dy, "#7a4e2c"); g.set(R(x + dx), R(y + dy) - 1, "#8a5a32"); g.set(R(x + dx) - 1, R(y + dy) - 1, "#8a5a32"); return; }
    if (h.kind === "banjo") {
      // played across the body: the neck up to his left, the drum low at his right
      const p = PROP.banjo, mir = Boolean(h.mirror);
      if (h.play) { const bx = R(x), by = R(y); for (let t = 0; t < 9; t++) { g.set(bx - 2 + (mir ? -t : t), by - 2 - R(t * 0.55), t % 2 ? "#6b4426" : "#5a3a20"); } oval(g, bx - 1, by + 1, 3, 3, "#efe2c2", null); g.set(bx - 1, by + 1, "#8a6a3a"); g.set(bx, by + 1, "#c8a76a"); g.set(bx - 2, by + 1, "#c8a76a"); return; }
      return blitP(g, p.rows, R(x) - p.ax, R(y) - p.ay, p.pal, mir);
    }
    drawProp(g, h.kind, x, y, Boolean(h.mirror));
    if (h.pour != null) {
      const p = PROP[h.kind], d = h.mirror ? -1 : 1, ox = R(x) + d * (h.kind === "can" ? p.rows[0].length - p.ax : 2), oy = R(y) - p.ay + (h.kind === "can" ? 2 : 3);
      for (let i = 0; i < 3; i++) { const f = (h.pour * 3 + i / 3) % 1; g.set(ox + d * R(f * 1.5) + (i % 2), oy + R(f * 7), h.kind === "can" ? (i % 2 ? "#a8d8f0" : "#6ab0e0") : (i % 2 ? "#a0643a" : "#c8a060")); }
    }
  }
  function drawFace(g, S, view, ox, oy, P, face, pal) {
    const E = pal.E, M = pal.M;
    const f = P.blink && ["neutral", "smile", "happy", "proud", "dreamy", "grumpy", "sad", "curious", "excited", "scold", "angry", "surprised"].includes(face) ? "blink" : face;
    const mouth = P.mouth ?? 0;
    const set = (x, y, c) => g.set(ox + x, oy + y, c);
    if (view === "front") {
      const [[ax, ay], [bx, by]] = S.eyesF, [mx, my] = S.mouthF, tall = S.id === "mom" || Boolean(S.tallEyes);
      const eye = (x, y, d) => {
        switch (f) {
          case "blink": case "sleep": set(x, y + (tall ? 1 : 0), E); set(x + d, y + (tall ? 1 : 0), E); break;
          case "happy": case "laugh": case "dreamy": case "content": case "proud": set(x - 1, y + 1, E); set(x, y, E); set(x + 1, y + 1, E); break;
          case "sad": set(x, y, E); if (tall) set(x, y + 1, E); set(x + d, y - 1, E); break;   // the brows' inner ends up
          case "love": set(x - 1, y + 1, E); set(x, y, E); set(x + 1, y + 1, E); break;
          case "cry": set(x - 1, y, E); set(x, y, E); set(x + 1, y, E); set(x, y + 1, "#7ac8f0"); set(x, y + 2, "#9fdcff"); break;   // squeezed shut, a tear
          case "scold": set(x - d, y - 1, E); set(x, y, E); if (tall) set(x, y + 1, E); break;
          case "sleepy": set(x, y + (tall ? 1 : 0), E); set(x + d, y + (tall ? 1 : 0), E); set(x, y - 1 + (tall ? 1 : 0), pal.s ?? E); break;   // heavy lids
          case "excited": set(x, y - 1, E); set(x, y, E); if (tall) set(x, y + 1, E); set(x + d, y - 1, "#ffffff"); break;
          case "curious": set(x, y, E); if (tall) set(x, y + 1, E); if (d > 0) set(x, y - 2, E); break;   // one brow up
          case "angry": set(x - d, y - 1, E); set(x, y, E); if (tall) set(x, y + 1, E); break;
          case "surprised": set(x, y - 1, E); set(x, y, E); if (tall) set(x, y + 1, E); set(x + d, y - 1, "#ffffff"); break;
          case "grumpy": set(x - d, y - 1, E); set(x, y, E); set(x + d, y, E); break;
          case "tired": set(x, y, E); set(x + d, y, E); break;
          case "red": case "cough": set(x - d, y - 1, E); set(x, y, E); set(x - d, y + 1, E); break;   // squeezed shut: > <
          default: set(x, y, E); if (tall) set(x, y + 1, pal.I ?? E);   // (pal.I: a character's eye colour, art2d/humanoid2d.js)
        }
      };
      eye(ax, ay, 1); eye(bx, by, -1);
      if (S.id === "grandpip" && (f === "angry" || f === "grumpy" || f === "red" || f === "cough")) { set(ax - 1, ay - 1, pal.b); set(bx + 1, by - 1, pal.b); }
      if (S.cheekF) for (const [x, y] of S.cheekF) set(x, y, pal.B);
      if (f === "love" || f === "excited") { set(ax - 1, ay + 2, pal.B); set(bx + 1, by + 2, pal.B); }
      if (f === "red" || f === "cough") { const fl = S.id === "mom" ? "#f48c80" : "#f2867a"; set(ax, ay + 1, fl); set(bx, by + 1, fl); set(ax - 1, ay + 1, fl); set(bx + 1, by + 1, fl); if (S.id === "grandpip") { set(5, 5, "#e0605a"); set(ax, ay - 2, fl); set(bx, by - 2, fl); } }   // a flush: cheeks, nose and brow only
      const open = mouth || f === "laugh" || f === "surprised" || f === "red" || f === "cough" || f === "excited" || f === "scold" || f === "cry";
      if (S.id === "grandpip" || S.beard) {
        if (open) { const D = "#4a1c28"; set(mx, my, D); set(mx + 1, my, D); if (f === "laugh" || f === "excited" || f === "scold" || mouth === 2) { set(mx, my + 1, D); set(mx + 1, my + 1, M); set(mx - 1, my, D); set(mx + 2, my, D); } }   // a dark opening in the beard
        if (f === "happy" || f === "laugh" || f === "proud" || f === "dreamy" || f === "smile") { set(2, 5, pal.B); set(7, 5, pal.B); }
      } else {
        if (open) { set(mx, my, M); set(mx + 1, my, M); if (f === "laugh" || mouth === 2) { set(mx, my + 1, pal.N ?? M); set(mx + 1, my + 1, pal.N ?? M); } }
        else if (f === "angry" || f === "sad") { set(mx - 1, my + 1, E); set(mx, my, E); set(mx + 1, my, E); set(mx + 2, my + 1, E); }
        else if (f === "neutral" || f === "tired") { set(mx, my, M); set(mx + 1, my, M); }
        else { set(mx - 1, my - 1, E); set(mx, my, E); set(mx + 1, my, E); set(mx + 2, my - 1, E); }
      }
    } else {
      const [ex, ey] = S.eyeS, [mx, my] = S.mouthS;
      if (f === "blink" || f === "sleep") { set(ex, ey + 1, E); set(ex + 1, ey + 1, E); }
      else if (f === "happy" || f === "laugh" || f === "dreamy" || f === "proud") { set(ex - 1, ey + 1, E); set(ex, ey, E); set(ex + 1, ey + 1, E); }
      else if (f === "sad") { set(ex, ey, E); set(ex - 1, ey - 1, E); if (S.id === "mom") set(ex, ey + 1, E); }
      else if (f === "love") { set(ex - 1, ey + 1, E); set(ex, ey, E); set(ex + 1, ey + 1, E); set(ex - 1, ey + 2, pal.B); }
      else if (f === "cry") { set(ex - 1, ey, E); set(ex, ey, E); set(ex, ey + 1, "#7ac8f0"); set(ex, ey + 2, "#9fdcff"); }
      else if (f === "scold") { set(ex + 1, ey - 1, E); set(ex, ey, E); set(ex, ey + 1, E); }
      else if (f === "sleepy" || f === "tired") { set(ex, ey + 1, E); set(ex + 1, ey + 1, E); }
      else if (f === "excited") { set(ex, ey - 1, E); set(ex, ey, E); set(ex + 1, ey - 1, "#ffffff"); }
      else if (f === "curious") { set(ex, ey, E); if (S.id === "mom") set(ex, ey + 1, E); set(ex, ey - 2, E); }
      else if (f === "angry" || f === "grumpy") { set(ex - 1, ey - 1, E); set(ex, ey, E); set(ex, ey + 1, E); }
      else if (f === "red" || f === "cough") { set(ex + 1, ey - 1, E); set(ex, ey, E); set(ex + 1, ey + 1, E); }
      else if (f === "surprised") { set(ex, ey - 1, E); set(ex, ey, E); set(ex + 1, ey - 1, "#ffffff"); }
      else { set(ex, ey, E); if (S.id === "mom" || S.tallEyes) set(ex, ey + 1, pal.I ?? E); }
      if (S.cheekS) set(S.cheekS[0], S.cheekS[1], pal.B);
      if (f === "red" || f === "cough") { set(ex - 1, ey + 2, "#f2867a"); set(ex, ey + 2, "#f2867a"); if (S.id === "grandpip") set(ex + 3, ey + 1, "#e0605a"); }   // a flush: cheek and nose only
      const open = mouth || f === "laugh" || f === "surprised" || f === "cough" || f === "excited" || f === "scold" || f === "cry";
      if (open) { const D = S.id === "grandpip" || S.beard ? "#4a1c28" : M; set(mx, my, D); if (f === "laugh" || mouth === 2 || f === "excited" || f === "scold") set(mx, my + 1, D); }
      else if (S.id === "mom") set(mx - 1, my, f === "angry" ? E : M);
    }
  }

  // ---------------------------------------------------------------------------------------------- poses per act
  const wave = (t, f) => (1 - Math.cos(t * f * Math.PI * 2)) / 2;
  const sinp = (t, f, a = 1) => Math.sin(t * f * Math.PI * 2) * a;
  const step = (ph, cyc) => { const a = ph * cyc * Math.PI * 2; return { s: Math.sin(a), c: Math.cos(a), a }; };
  function walkLegs(ph, cyc, stride = 2.5, lift = 2, gp = null) {
    if (gp != null) {
      // the shared step: the left heel strikes at 0 (left foot forward), the right at 0.5; a foot swings forward (lifted)
      // in the half before its strike; the body is lowest at each strike
      const a = gp * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      return { fL: [R(stride * c), sn < 0 ? R(lift * -sn) : 0], fR: [R(-stride * c), sn > 0 ? R(lift * sn) : 0], y: -R(Math.abs(sn) * 0.8), s: c };
    }
    const s = step(ph, cyc).s;
    return { fR: [R(stride * s), s > 0.2 ? R(lift * s) : 0], fL: [R(-stride * s), s < -0.2 ? R(-lift * s) : 0], y: Math.abs(s) < 0.5 ? -1 : 0, s };
  }
  // GrandPip's claps in the music-box theme (3D's gpClap): 1 hands together, 0.5 hands apart in front
  function gpClap(b) {
    for (const [a, z] of [[3, 3.25], [7, 7.25], [38, 38.25], [38.5, 38.75]]) if (b >= a && b < z) return 1;
    for (const [a, z] of [[2.75, 3.5], [6.75, 7.5], [37.75, 39]]) if (b >= a && b < z) return 0.5;
    return 0;
  }
  // GrandPip
  const PET2 = [7, 2];   // his hand petting Biscuit: forward, down from the shoulder (see "pet")
  function gpPose(n) {
    const t = n.actT, k = n.k, ph = n.ph, br = Math.sin(t * 2.2) > 0.6 ? -1 : 0;
    const hold = (P) => P;
    const base = { hunch: 1, aR: [2, 7, 1], aL: [0, 8, 1], y: br, cane: true };
    const seatedBase = { seated: true, hunch: 1, aR: [2, 6, 1], aL: [2, 6, 1], y: br, cane: false };
    switch (n.act) {
      case "walk": { const gp = n.gait ?? n._gaitFb, w = walkLegs(ph, 0.85, 2, 1.5, gp), c2 = Math.cos((gp ?? ph * 0.85) * Math.PI * 4);
        return { ...base, lean: 1, hunch: 1, y: w.y, fR: w.fR, fL: w.fL, aR: [2 + R(w.s * 1.5), 7, 1], aL: [R(-w.s * 1.2), 8, 1], hx: R(w.s * 0.5), hy: c2 > 0.6 ? 1 : 0, dx: R(w.s * 0.5), caneLean: R(1 + w.s * 2.2) }; }
      case "tiptoe": { const w = walkLegs(ph, 0.7, 2.5, 3); return { ...base, cane: false, y: w.y - 1, lean: 1, fR: w.fR, fL: w.fL, aR: [3, 2, -1], aL: [3, 3, 1], hx: 1 }; }
      case "stand": case "pickBanjoStand": return { ...base, dx: R(Math.sin(t * 0.45 + 1) * 0.6), hx: Math.sin(t * 0.3) > 0.85 ? 1 : 0 };
      case "sit": case "grumpy": { const tap = n.gesture?.name === "tap" ? (Math.floor(t * 4.4) % 2 ? 1 : 0) : 0; return { ...seatedBase, kick: [tap ? 1 : 0, 0] }; }
      case "talk": return n.seated ? { ...seatedBase, aR: [3, 4 + R(sinp(t, 0.7, 2)), 2], hy: R(sinp(t, 1.2) * 0.6) } : { ...base, aL: [3, 4 + R(sinp(t, 0.7, 2)), 2] };
      case "banjo": {
        const beat = n._beat ?? t * 2.2, b8 = Math.floor(beat * 2), strum = b8 % 2, fb = beat % 1, onBeat = fb < 0.3 ? 1 : 0, fret = Math.floor(beat / 2) % 3;
        const longNote = Math.floor(beat) % 8 >= 6;                 // eyes close on the long notes
        return { ...seatedBase, hunch: 1, aR: [3, strum ? 9 : 8, -3], aL: [2, R(7 - fret), 2 + fret], hy: onBeat, hx: R(Math.cos(Math.PI * beat)), kick: [onBeat, 0],
          lapBanjo: { strum, fret }, faceOver: longNote ? "content" : "happy", mouthOver: Math.floor(beat) % 4 === 3 ? 1 : 0 };
      }
      case "pickBanjo": case "setBanjo": {
        // (the banjo leans on the chair at his left, like 3D): a lean and a reach down to it with his left hand; it comes
        // up into his lap (pickBanjo) or goes back (setBanjo) at the far end of the reach
        const reach = Math.sin(k * Math.PI), inLap = n.act === "setBanjo" && n.held === "banjo" && k < 0.45;
        return { ...seatedBase, lean: R(reach * 1.5), hx: -R(reach), hy: R(reach), aL: [3 + R(reach * 2), 6 + R(reach * 3), 3 + R(reach * 2)], aR: [2, 6, 1], lapBanjo: inLap ? { strum: 0, fret: 0 } : null, faceOver: "smile" }; }
      // folding up Mom's quilt on his lap (as 3D): hands out to the corners, then together, twice, looking down at it
      case "foldQuilt": { const sp = Math.abs(Math.sin((n.k ?? 0) * Math.PI * 2)); return { ...seatedBase, hunch: 2, hy: 1, aR: [3, R(6 - (n.k ?? 0) * 2), 1 + R(sp * 3)], aL: [3, R(6 - (n.k ?? 0) * 2), 1 + R(sp * 3)], faceOver: "smile" }; }
      case "doze": { const nod = Math.sin(t * 1.3); return { ...seatedBase, hy: 1 + (nod > 0.3 ? 1 : 0), hunch: 2, aR: [2, 7, 1], aL: [2, 7, 1], y: nod > 0 ? 0 : 1 }; }
      case "snort": return { ...seatedBase, hy: k < 0.3 ? -1 : 0, aR: [2, 5, 2], aL: [2, 5, 2] };
      case "overjoyed": { const kk = wave(t, 4); return { ...seatedBase, y: -R(kk), kick: [R(2 * kk), R(2 - 2 * kk)], aR: [1, -4 + R(kk), 3], aL: [1, -3 - R(kk), 3], hy: -1, held: n.held === "slice" ? { kind: "slice", hand: "R", dy: -2 } : null }; }
      case "eat": {
        // bite (leg to the mouth, head forward), then chew (leg down a little, cheeks working), a happy wiggle
        const cyc = (t % 0.9) / 0.9, bite = cyc < 0.3, ch = Math.floor(t * 8) % 2, wig = cyc > 0.6 ? R(sinp(t, 2)) : 0;
        const P = n.seated ? { ...seatedBase } : { ...base, cane: false };
        const size = t < 1.2 ? "leg" : t < 2.4 ? "leg2" : "leg3";
        return { ...P, aR: bite ? [3, 0, -3] : [3, 3, -1], aL: [2, 6, -2], hy: bite ? 1 : ch * 0, hx: bite ? 0 : 0, dx: wig, mouthOver: bite ? 2 : ch, held: n.held ? { kind: n.held === "leg" ? size : n.held, hand: "R", dx: bite ? -1 : 0, dy: -1 } : null, kick: n.seated ? [cyc > 0.6 ? ch : 0, cyc > 0.6 ? 1 - ch : 0] : undefined, faceOver: bite ? "neutral" : "happy" };
      }
      case "sip": {
        // a glass from Mom (as 3D): up to his mouth, tipped back for a slow sip with his eyes shut, then down to his lap
        const up = Math.sin(clamp(k / 0.3, 0, 1) * Math.PI / 2) * (1 - clamp((k - 0.78) / 0.22, 0, 1)), tip = up > 0.8 && k > 0.25 && k < 0.75;
        return { ...seatedBase, aR: up > 0.5 ? [3, 0, -3] : [3, 4, -1], hy: tip ? -1 : 0, mouthOver: 0, held: { kind: "glass", hand: "R", dx: -1, dy: up > 0.5 ? -2 : -1, tip }, faceOver: tip ? "content" : "happy" };
      }
      case "eatPie": {
        // the plate in his left hand, the fork scooping and up to his mouth, then a happy chew and wiggle
        const cyc = (t % 1.1) / 1.1, up = cyc > 0.25 && cyc < 0.5, ch = Math.floor(t * 8) % 2;
        const P = n.seated ? { ...seatedBase } : { ...base, cane: false };
        const left = Math.max(0, 1 - t / 2.4);
        return { ...P, aL: [3, 5, -2], aR: up ? [3, 0, -3] : cyc < 0.25 ? [3, 4, -3] : [3, 3, -1], hy: up ? 1 : 0, mouthOver: up ? 2 : cyc > 0.5 ? ch : 0, dx: cyc > 0.7 ? R(sinp(t, 2.5)) : 0,
          held: { kind: left > 0.1 ? "plate" : "plateEmpty", hand: "L", dy: 0 }, held2: { kind: cyc < 0.5 && cyc > 0.1 ? "forkPie" : "fork", hand: "R", dy: -1 }, faceOver: up ? "neutral" : "happy", kick: n.seated ? [cyc > 0.7 ? ch : 0, cyc > 0.7 ? 1 - ch : 0] : undefined };
      }
      case "sigh": {
        // shoulders rise, chest swells, then a long slow breath out: eyes half shut, content
        const s = k < 0.4 ? ease(k / 0.4) : 1 - ease((k - 0.4) / 0.6);
        return { ...(n.seated ? seatedBase : base), y: s > 0.4 ? -1 : 0, hy: s > 0.6 ? -1 : (k > 0.7 ? 1 : 0), hunch: k > 0.6 ? 2 : 1, aR: n.seated ? [2, 6 - R(s), 1] : base.aR, aL: [2, 6 - R(s), 1], faceOver: k > 0.35 ? "content" : "neutral" };
      }
      case "toss": { const kk = ease(k); return { ...(n.seated ? seatedBase : base), aR: [R(lerp(-3, 4, kk)), R(lerp(2, -6, kk)), 2], lean: R(lerp(-1, 1, kk)), held: k < 0.5 && n.held ? { kind: "bone", hand: "R" } : null }; }
      case "laugh": { const sh = Math.floor(t * 9) % 2; return { ...(n.seated ? seatedBase : base), y: sh ? -1 : 0, lean: -1, aR: [2, 7 + sh, -2], aL: [2, 6, -2], hy: sh ? -1 : 0, cane: false, kick: n.seated ? [sh, sh] : undefined }; }
      case "yawn": { const s = Math.sin(clamp(k, 0, 1) * Math.PI); return { ...(n.seated ? seatedBase : base), cane: false, aR: [0, R(lerp(7, -7, s)), R(lerp(1, 3, s))], aL: [0, R(lerp(7, -7, s)), R(lerp(1, 3, s))], y: s > 0.5 ? -1 : 0, hy: s > 0.5 ? -1 : 0 }; }
      case "getUp": {
        if (k < 0.3) return { ...seatedBase, lean: 2, hunch: 2, aR: [3, 8, 0], aL: [3, 8, 0] };
        if (k < 0.6) return { ...base, cane: false, crouch: 3, lean: 2, hunch: 2, aR: [3, 7, 0], aL: [3, 7, 0] };
        if (k < 0.85) return { ...base, cane: false, lean: -1, hunch: 0, aR: [-2, 6, -1], aL: [-2, 6, -1], hy: -1 };
        return { ...base };
      }
      case "sitDown": {
        if (k < 0.35) return { ...base, crouch: 1, lean: 1 };
        if (k < 0.7) return { ...base, cane: false, crouch: 3, lean: 2, hunch: 2, aR: [3, 7, 2], aL: [3, 7, 2] };
        return { ...seatedBase, y: k < 0.85 ? 1 : 0 };
      }
      case "pet": {
        // (as 3D) beside Biscuit, facing her: a little bend (k 0..0.18), the near hand out to her neck and head, stroking
        // up and down, then straightening up (k 0.86..1); the other hand at his side
        const b = n.actDur ? Math.min(1, k / 0.18) * (1 - Math.max(0, (k - 0.86) / 0.14)) : 1, st = Math.floor(t * 3.4) % 2;
        if (b < 0.5) return { ...base, cane: false, lean: 1, hunch: 2, aR: [4, 5, 0], aL: [1, 7, -1] };
        return { ...base, cane: false, lean: 1, crouch: 1, hunch: 2, aR: [PET2[0], PET2[1] + st, 0], aL: [1, 7, -1], hy: 1, faceOver: "happy" };
      }
      case "admire": {
        const mid = k > 0.25 && k < 0.85;
        return { ...base, cane: false, lean: -1, hunch: 0, aR: [-2, 6, -1], aL: [-2, 6, -1], hy: mid ? -1 : 0, y: mid && Math.sin(t * 1.4) > 0 ? -1 : 0, faceOver: mid ? "content" : null };
      }
      case "pipePat": {
        const kk = k, pat = Math.floor(t * 6) % 2;
        if (kk < 0.66) return { ...(n.seated ? seatedBase : base), cane: false, aR: [0, pat ? 9 : 8, 1], aL: [0, pat ? 8 : 9, 1], hy: 1, lean: n.seated ? 0 : 1 };
        return { ...(n.seated ? seatedBase : base), cane: false, aR: [2, 1, -1], held: { kind: "pipe", hand: "R", dx: 1, dy: 0 } };
      }
      case "pipeLight": {
        // pipe in his teeth; strike the match on his boot; hold it to the bowl with little sucks until it catches
        const P0 = n.seated ? seatedBase : base;
        if (k < 0.3) return { ...P0, cane: !n.seated, pipeMouth: { lit: false }, aL: [1, k < 0.15 ? 12 : 10, 2], held2: k > 0.15 ? { kind: "match", hand: "L", dy: -1 } : null, hy: 1, faceOver: "neutral" };
        const suck = Math.floor(t * 6) % 2;
        return { ...P0, cane: !n.seated, pipeMouth: { lit: k > 0.7, glow: suck }, aL: [5, -1, 4], held2: k < 0.85 ? { kind: "match", hand: "L", dx: 1, dy: -1 } : null, mouthOver: suck ? 0 : 1, faceOver: k > 0.7 ? "proud" : "neutral" };
      }
      case "puff": {
        // a slow draw (chest up, eyes shut, a hand cupping the bowl), then the pipe out for a moment and a proud ring
        const c2 = (t % 1.8) / 1.8, P0 = n.seated ? seatedBase : base;
        if (c2 < 0.55) return { ...P0, cane: !n.seated, y: c2 > 0.15 ? -1 : 0, hy: -1, pipeMouth: { lit: true, glow: c2 > 0.2 }, aL: [5, 0, 4], faceOver: "content" };
        if (c2 < 0.85) return { ...P0, cane: !n.seated, aL: [3, 2, 3], held2: { kind: "pipe", hand: "L", dx: 1 }, mouthOver: 1, faceOver: "proud" };
        return { ...P0, cane: !n.seated, pipeMouth: { lit: true }, aL: [3, 4, 1], faceOver: "proud" };
      }
      case "cough": {
        // (as 3D) two or three coughs, each landing on the core's smoke puff (n._coughAge, s since the last one): a jerk
        // forward, a fist up at his mouth, eyes squeezed shut, just a little pink in his cheeks and nose (face "red" =
        // a flush, never a red head), a small puff of smoke out past the fist; the pipe held well away in his other hand
        const age = n._coughAge != null ? n._coughAge : t < 1.4 ? t % 0.55 : 9;
        const jerk = age < 0.08 ? age / 0.08 : Math.max(0, 1 - (age - 0.08) / 0.32), j = jerk > 0.45 ? 1 : 0;
        return { ...(n.seated ? seatedBase : base), cane: false, lean: (n.seated ? 0 : 1) + j * (n.coughHard ? 2 : 1), crouch: n.seated ? 0 : 1, hunch: 1 + j * (n.coughHard ? 2 : 1), y: j, hy: j, aL: [3, -2 + j, -5], aR: [1, 3, 5], held2: { kind: "pipe", hand: "R", dx: -1, dy: 0, mirror: true }, faceOver: "cough", mouthOver: 1, puff: age < 0.6 ? R((1 - age / 0.6) * 3) : 0 };
      }
      // a gift from Pip (gifts.js; as 3D): reach out and take it, turn it over in his hands, a long sniff of the bowl, and a
      // butterscotch held out with his left hand, the new pipe lit in his teeth
      case "giftTake": { const kk = ease(clamp(k / 0.6, 0, 1)); return { ...(n.seated ? seatedBase : base), cane: false, lean: n.seated ? 0 : R(kk), aR: [R(lerp(2, 6, kk)), R(lerp(7, 1, kk)), 1], held: n.held === "pipe" ? { kind: "pipe", hand: "R", dx: 1, dy: -1 } : null, faceOver: n.held ? "proud" : "curious" }; }
      case "pipeTurn": { const tw = Math.sin(t * 2.4); return { ...(n.seated ? seatedBase : base), cane: false, hunch: 2, hy: 1, aR: [4, 3, -2], aL: [4, 3, 2], held: { kind: "pipe", hand: "R", dx: 1, dy: -2, mirror: tw < -0.35 }, faceOver: "curious", mouthOver: k > 0.6 ? 0 : 1 }; }
      case "pipeSniff": { const sn = (t % 0.9) / 0.9, tw = sn < 0.3 ? 1 : 0; return { ...(n.seated ? seatedBase : base), cane: false, y: tw ? -1 : 0, hy: -1, aR: [3, -1, -2], aL: [2, 5, 1], held: { kind: "pipe", hand: "R", dx: 1, dy: -1 }, faceOver: "dreamy", mouthOver: tw }; }
      case "giftHand": { const kk = ease(clamp(k / 0.4, 0, 1)); return { ...(n.seated ? seatedBase : base), cane: false, pipeMouth: { lit: true, glow: Math.floor(t * 3) % 2 }, aL: [R(lerp(2, 6, kk)), R(lerp(6, 1, kk)), 2], held2: kk > 0.3 ? { kind: "butterscotch", hand: "L", dx: 1, dy: -1 } : null, faceOver: "proud" }; }
      case "pipeAway": return { ...(n.seated ? seatedBase : base), cane: false, aR: [R(lerp(2, 0, k)), R(lerp(1, 8, k)), 1], held: k < 0.6 ? { kind: "pipe", hand: "R" } : null };
      case "breathe": { const s = Math.sin(k * Math.PI); return { ...(n.seated ? seatedBase : base), cane: false, y: s > 0.5 ? -1 : 0, aR: [0, R(lerp(7, 4, s)), R(lerp(1, 4, s))], aL: [0, R(lerp(7, 4, s)), R(lerp(1, 4, s))], hy: s > 0.5 ? -1 : 0 }; }
      case "sitGroove": {
        // the music-box theme, seated: a cane tap on beat 1, a nod on every beat, a knee pat on 2 and 4; "Hoo!" on the last bar
        const b = n._beat ?? t * 2.2, i = Math.floor(b), f = b - i, k = ((i % 4) + 4) % 4, bar = Math.floor(b / 4), on = f < 0.3;
        // (as 3D) he claps along with the Hoedown's claps (beats 4, 8, 39 and 39-&), hands together below his beard
        const cl = gpClap(b); if (cl) return { ...seatedBase, aR: cl === 1 ? [3, 6, -5] : [3, 6, -3], aL: cl === 1 ? [3, 6, -4] : [3, 6, -2], hy: cl === 1 ? 1 : 0, held: { kind: "cane", hand: "R", lean: 0, dx: 1 }, faceOver: "happy", mouthOver: cl === 1 ? 2 : 1 };
        if (bar === 9 && k === 0) return { ...seatedBase, aL: [1, -7, 3], aR: [2, 6, 1], hy: -1, faceOver: "laugh", mouthOver: 2 };
        return { ...seatedBase, hy: on ? 1 : 0, aR: [2, 6 + (k === 0 && on ? 1 : 0), 2], aL: [2, (k === 1 || k === 3) && on ? 8 : 6, 1], held: { kind: "cane", hand: "R", lean: 0, dx: 1 }, faceOver: "happy", mouthOver: on ? 1 : 0 };
      }
      case "standGroove": {
        // the music-box theme, standing: a gentle old-man shuffle with the sway, the cane on 1 and 3, a snap on 2 and 4
        const b = n._beat ?? t * 2.2, i = Math.floor(b), f = b - i, k = ((i % 4) + 4) % 4, on = f < 0.3, sw = Math.cos(Math.PI * b);
        const cl = gpClap(b); if (cl) return { ...base, cane: true, aL: cl === 1 ? [3, 6, -4] : [3, 6, -2], hy: cl === 1 ? 1 : 0, faceOver: "happy", mouthOver: cl === 1 ? 2 : 1 };
        return { ...base, cane: true, caneLean: k % 2 === 0 && on ? 0 : 1, dx: R(sw), fR: [0, sw > 0.4 ? 1 : 0], fL: [0, sw < -0.4 ? 1 : 0], aL: k % 2 === 1 && on ? [3, 0, 3] : [2, 4, 2], hy: on ? 1 : 0, faceOver: "happy", mouthOver: k % 2 === 1 && on ? 1 : 0 };
      }
      case "cheer": { const w = wave(t, 3), p = w > 0.5 ? 1 : 0, wob = R(Math.sin(t * 7)); return { ...base, cane: false, hunch: 0, y: -R(w), dx: wob, aR: [1, -8 + R(w), 2], aL: [R(2 + 2 * w), R(3 - 2 * w), R(1 - 3 * w)], held: { kind: "caneUp", hand: "R", wave: p }, faceOver: "laugh", mouthOver: 2 }; }
      case "totter": { const w = Math.sin(t * 9); return { ...base, cane: false, lean: R(-1 - Math.abs(w)), dx: R(w * 1.5), aR: [R(w * 3), -3 + R(w * 3), 4], aL: [R(-w * 3), -3 - R(w * 3), 4], faceOver: "surprised", fR: [1, Math.max(0, R(w * 2))], fL: [-1, Math.max(0, R(-w * 2))] }; }
      case "catch": { const b = Math.sin(t * 3) > 0; return { ...base, hunch: 2, lean: 2, crouch: 1, aL: [3, 9, 1], y: b ? 0 : 1, faceOver: "tired", mouthOver: b ? 1 : 0 }; }
      case "grumbleWalk": { const w = walkLegs(ph, 0.75, 1.5, 1); const wave = Math.floor(t * 3) % 2; return { ...base, hunch: 2, y: w.y, fR: w.fR, fL: w.fL, aL: [2, wave ? 1 : 3, 3 + wave], hy: 1, faceOver: "grumpy", mouthOver: Math.floor(t * 6) % 3 === 0 ? 1 : 0 }; }
      case "love": { const sw = R(Math.sin(t * 2.4)); return { ...(n.seated ? seatedBase : base), cane: false, aR: [3, 3, -3], aL: [3, 3, -3], dx: sw, hy: -1, faceOver: "happy", y: Math.sin(t * 2.4) > 0.5 ? -1 : 0 }; }
      case "startle": { const j = k < 0.25; return { ...seatedBase, y: j ? -3 : 0, hy: j ? -2 : 0, hx: k > 0.5 ? R(Math.sin(t * 9)) : 0, aR: j ? [1, -3, 4] : [2, 5, 2], aL: j ? [1, -3, 4] : [2, 5, 2], faceOver: "surprised" }; }
      case "gaze": return { ...(n.seated ? seatedBase : base), hy: -1, hx: 1, faceOver: Math.sin(t * 0.6) > 0.2 ? "content" : "smile" };
      case "chuckle": { const b = wave(t, 3); return { ...(n.seated ? seatedBase : base), y: -R(b), hy: R(b * 0.6), aL: [2, 6 - R(b), -1], faceOver: "happy", mouthOver: b > 0.5 ? 1 : 0 }; }
      case "squint": return { ...(n.seated ? seatedBase : base), cane: n.seated ? false : base.cane, aL: [2, -4, -2], hy: -1, faceOver: "grumpy" };
      case "sniff": { const fl = Math.sin(t * 2.4); return { ...base, cane: false, lean: 3, hunch: 0, hy: -2, hx: 1, y: fl > 0 ? -1 : 0, aR: [-2, 6, -1], aL: [-2, 6, -1], faceOver: "dreamy", fR: [1, 1], fL: [-1, 0] }; }
      case "reach": { const kk = ease(k); return { ...base, cane: false, lean: 2, hy: -1, aR: [R(lerp(1, 6, kk)), R(lerp(5, 0, kk)), 1], aL: [-2, 6, -1] }; }
      case "flinch": return { ...base, cane: false, lean: -2, hy: -1, aR: [-1, 3, 3], aL: [-1, 4, 3], y: -1 };
      case "hatOn": case "hatOff": {
        // (as 3D) his straw hat with the left hand, the cane in his right: on: out to the peg (or the rocker's post), up and
        // over his head, a pat on the crown; off: up to the brim, off, over to the peg (or the post), the hand back down
        const REST = [0, 8, 1], PEG = [3, -6, 3], TOP = [0, -8, -5], PAT = [0, -9, -5], L3 = (a, b, x) => a.map((v, i) => lerp(v, b[i], x));
        let a;
        if (n.act === "hatOn") a = k < 0.3 ? L3(REST, PEG, ease(k / 0.3)) : k < 0.72 ? L3(PEG, TOP, ease((k - 0.3) / 0.42)) : k < 0.84 ? L3(TOP, PAT, Math.sin((k - 0.72) / 0.12 * Math.PI)) : L3(TOP, REST, ease((k - 0.84) / 0.16));
        else a = k < 0.25 ? L3(REST, TOP, ease(k / 0.25)) : k < 0.7 ? L3(TOP, PEG, ease((k - 0.25) / 0.45)) : L3(PEG, REST, ease((k - 0.7) / 0.3));
        return { ...base, lean: a[1] < -4 ? -1 : 0, hunch: a[1] < -4 ? 0 : 1, hy: a[1] < -4 ? -1 : 0, aL: a.map(R), faceOver: n.act === "hatOn" && k > 0.72 ? "proud" : "smile" };
      }
      default: return n.seated ? seatedBase : base;
    }
  }
  // Mom
  function momPose(n) {
    const t = n.actT, k = n.k, ph = n.ph, br = Math.sin(t * 2) > 0.6 ? -1 : 0;
    const base = { aR: [2, 6, -2], aL: [2, 6, -2], y: br, sway: Math.sin(t * 1.6) * 0.6 };
    // holding something out front with both hands (a pie, a plate), or in one hand (a leg, the can, a candle)
    const carry = (P) => {
      if (!n.held) return P;
      if (n.held === "broom") return { ...P, aR: [2, 5, 1], held: { kind: "broom", hand: "R", ang: 1.66, dx: 0, dy: -6, len: 11 } };   // upright at her side, bristles down
      if (n.held === "can") return { ...P, aR: [1, 7, 2], held: { kind: "can", hand: "R", dx: 1, dy: 1 } };
      if (n.held === "basket" || n.held === "quilt") return { ...P, aR: [3, 5, -2], aL: [3, 5, -2], held: { kind: n.held, hand: "mid", dy: 0, grip: true } };
      if (n.held === "scoop") return { ...P, aR: [3, 4, 1], held: { kind: "scoop", hand: "R", dy: -1 } };
      if (n.held === "leg" || n.held === "candle") return { ...P, aR: [3, 3, 1], held: { kind: n.held, hand: "R", dy: -1 } };
      return { ...P, aR: [3, 4, -2], aL: [3, 4, -2], held: { kind: n.held, hand: "mid", dy: -1, grip: true } };
    };
    switch (n.act) {
      case "walk": { const gp = n.gait ?? n._gaitFb, w = walkLegs(ph, 1.4, 2.5, 1.5, gp), c2 = Math.cos((gp ?? ph * 1.4) * Math.PI * 4);
        return carry({ ...base, lean: 1, y: w.y, fR: w.fR, fL: w.fL, aR: [R(w.s * 2), 7, R(1 + w.s)], aL: [R(-w.s * 2), 7, R(1 - w.s)], sway: -w.s * 1.6, dx: R(w.s * 0.5), hy: c2 > 0.6 ? 1 : 0 }); }
      case "stand": return carry({ ...base, dx: R(Math.sin(t * 0.5) * 0.6), sway: Math.sin(t * 0.5) * 0.8, hx: Math.sin(t * 0.33 + 2) > 0.85 ? 1 : 0 });
      case "talk": return { ...base, aR: [3, 4 + R(sinp(t, 0.8, 2)), 2], aL: [2, 6, -2], hy: R(sinp(t, 1.3) * 0.6) };
      case "sweep": { const s = Math.sin(t * 2.2 * Math.PI); return { ...base, lean: 1, aR: [2 + R(s), 5, 0], aL: [3 + R(s), 8, -1], dx: R(s * 0.6), sway: s, held: { kind: "broom", hand: "L", ang: 1.25 - s * 0.22, dx: 0, dy: -5, len: 9 } }; }
      // ---- her chores indoors (as 3D): stirring the pot, a taste, a pinch of salt, rolling dough, dusting, wiping the
      // table, poking the fire, washing up, hands on the sill
      case "stir": { const a = t * 5.5; return { ...base, lean: 1, hy: 1, aR: [4 + R(Math.cos(a)), 6 + R(Math.sin(a) * 0.7), 0], aL: [-1, 6, 3], held: { kind: "spoon", hand: "R" }, faceOver: "smile" }; }
      case "taste": { const e = Math.sin(Math.min(1, Math.max(0, k)) * Math.PI); return { ...base, aR: [R(4 - 3 * e), R(6 - 7 * e), 0], aL: [2, 6, -2], held: { kind: "spoon", hand: "R", dy: e > 0.6 ? -1 : 0 }, faceOver: e > 0.6 ? "happy" : "smile", mouthOver: e > 0.75 ? 1 : 0 }; }
      case "pinch": { const r = Math.floor(t * 10) % 2; return { ...base, lean: 1, hy: 1, aL: [4, 3 + r, 0], aR: [3, 6, 0], held: { kind: "spoon", hand: "R" }, faceOver: "smile" }; }
      case "roll": { const r = R(Math.sin(t * 4.2) * 1.2); return { ...base, hy: 1, aR: [3, 7 + r, -1], aL: [3, 7 + r, -1], held: { kind: "rollingPin", hand: "mid", dy: 0 }, faceOver: "smile" }; }
      case "dust": { const w = R(Math.sin(t * 7) * 1.5); return { ...base, aR: [3, -3 + (w > 0 ? 1 : 0), w], aL: [-1, 6, 3], held: { kind: "cloth", hand: "R" }, hy: -1 }; }
      case "wipe": { const a = t * 4; return { ...base, lean: 1, hy: 1, aR: [4, 7, R(Math.cos(a) * 1.5)], aL: [3, 7, -1], held: { kind: "cloth", hand: "R", dy: 0 }, faceOver: "smile" }; }
      case "poke": { const th = Math.sin(Math.min(1, Math.max(0, k)) * Math.PI); return { ...base, lean: 1, aR: [R(3 + 3 * th), R(5 + th), 0], aL: [R(2 + 2 * th), 6, 0], held: { kind: "poker", hand: "R" } }; }
      case "wash": { const w = R(Math.sin(t * 6)); return { ...base, hy: 1, aR: [3, 8, w], aL: [3, 8, -w], faceOver: "smile" }; }
      case "sill": return carry({ ...base, aR: [3, 6, -1], aL: [3, 6, -1], sway: Math.sin(t * 0.9) * 0.4, faceOver: "smile" });
      case "water": { const tl = Math.sin(t * 3) * 0.5; return { ...base, lean: 1, aR: [5, 4, 1], aL: [-1, 6, 2], held: { kind: "can", hand: "R", dx: 1, dy: R(tl), pour: Math.floor(t * 9) / 6 } }; }
      case "scold": { const w = Math.floor(t * 5) % 2; return { ...base, lean: 1, aL: [-1, 6, 3], aR: [3, R(-3 + w), 1 + w], hy: w ? 0 : 1 }; }
      case "jig": {
        // the Homestead Hoedown (tools/theme-dance.md), the same key table as Pip and 3D (Pip.Anims.hoedown), on Pip's
        // exact frame (the eighth note): grapevines, heel-toes, the spins (core turns n.dir), the sway with rainbow arms,
        // rolling hands and a point, the shuffle, the stomp-stomp-clap-clap ta-da. Her held things stay held (3D's rules).
        const A = window.Pip?.Anims, b = n._beat ?? t * 2.2, e = Math.floor(Math.max(0, b) * 2) / 2;
        if (!A?.hoedown) return { ...base, faceOver: "laugh" };
        const m = A.hoedownAt(e), H = A.hoedown(m.move, m.t), q = H.pose, px = q.x || 0;
        const dir = n.look ?? n.dir ?? "S", back = ["N", "NE", "NW"].includes(dir), sc = back ? 1 : -1;
        const fx = (lf, sg) => (lf.foot[0] + 2.5) * sg - 0.7 * px, wide = (x) => x * 0.77 + (Math.abs(x) > 3 ? (Math.abs(x) - 3) * 0.5 * Math.sign(x) : 0);
        const xR = fx(q.legR, 1), xL = fx(q.legL, -1);
        // feet: [forward (side view), lift, sideways (front/back: screen px from its usual spot)]
        const ft = (lf, x, home) => [R((lf.foot[2] || 0) * 0.6), lf.foot[1] > 0.5 ? Math.max(1, R(lf.foot[1] * 0.9)) : 0, R(16 + sc * wide(x) - home)];
        const fR = ft(q.legR, xR, back ? 18 : 14), fL = ft(q.legL, xL, back ? 14 : 18);
        const arm = (a) => { const hd = a.hand; let out = R(hd[0] * (hd[0] < 0 ? 1.1 : 0.75)), dn = R(-hd[1] * (hd[1] > 0 ? 0.9 : 0.6)) + 1; if (hd[0] < 0 && hd[2] >= 4.5) dn = hd[1] > 1.5 ? 1 : 2; return [R(hd[2] * 0.6), dn, out]; };
        let aR = arm(q.armR), aL = arm(q.armL);
        const face = q.mouth === "shout" ? "laugh" : q.eyes === "wide" ? "excited" : q.face === "hum" ? "dreamy" : H.move === "heelToeR" || H.move === "heelToeL" ? "proud" : q.face === "excited" ? "excited" : "happy";
        const spin = H.spin || 0, flare = Math.abs(spin);
        const P = { y: Math.max(-2, Math.min(1, R(-(q.y || 0) * 0.9))), dx: R(-sc * px * 0.5), hx: R(-sc * (q.side || 0) * 9), lean: R((q.lean || 0) * 10), fR, fL, aR, aL,
          sway: flare ? 2.2 * Math.sign(spin) : H.sway ? 1.6 * H.sway : (q.side || 0) * 10, faceOver: face, mouthOver: q.mouth === "o" ? 1 : q.mouth === "shout" ? 2 : undefined };
        // held things (3D's rules): one-handed ones stay in her RIGHT hand (out with her only on the spins); her left arm
        // dances, and a clap becomes a slap on her skirt; two-handed ones are held in front, only her feet and sway dance
        const h = n.held, clap = H.hands === "clap" || H.hands === "faceClap" || H.hands === "prep" || H.hands === "apart";
        if (h) {
          if (clap) P.aL = H.hands === "apart" ? [2, 3, 2] : [1, 6, 1];
          if (h === "broom") Object.assign(P, { aR: flare ? [4, 1, 4] : [3, 5, 1], held: { kind: "broom", hand: "R", ang: 1.7, dx: -1, dy: -5, len: 11 } });
          else if (h === "can" || h === "scoop") Object.assign(P, { aR: flare ? [3, 2, 5] : [1, 7, 2], held: { kind: h, hand: "R", dx: h === "can" ? 1 : 0, dy: h === "can" ? 1 : -1 } });
          else if (["leg", "slice", "candle"].includes(h)) Object.assign(P, { aR: flare ? [4, 2, 4] : [3, 3, 1], held: { kind: h, hand: "R", dy: -1 } });
          else if (h === "basket") Object.assign(P, { aL: [4, 5, 1], aR: [2, 5, 1], held: { kind: "basket", hand: "L", dx: 1, dy: -1 } });          // on her left hip, the other hand on her hip
          else Object.assign(P, { aR: [3, 6, -2], aL: [3, 6, -2], held: { kind: h, hand: "mid", dy: 0, grip: true } });                            // pie, slices, quilt, knitting, the clothes
        }
        return P;
      }
      case "laugh": { const sh = Math.floor(t * 9) % 2; return { ...base, y: sh ? -1 : 0, lean: -1, aR: [3, 0, -2], aL: [2, 6, -1], hy: sh ? -1 : 0 }; }
      case "wave": { const w = Math.floor(t * 6) % 2; return carry({ ...base, aR: [1, -6, 3 + w], y: w ? 0 : -1 }); }
      case "call": { const hop = Math.floor(t * 2.5) % 3 === 0; return { ...base, y: hop ? -1 : 0, lean: 1, hy: hop ? 0 : 1, aR: [3, 0, -3], aL: [3, -1, 2], held: n.held ? { kind: n.held, hand: "L", dy: -1 } : null, sway: hop ? 1 : 0 }; }
      case "sitDown": { const kk = ease(k); return k < 0.6 ? { ...base, crouch: R(kk * 3), lean: 1, aR: [3, 6, 1], aL: [3, 6, 1] } : { ...base, seated: true, y: k < 0.8 ? 1 : 0, aR: [3, 6, -1], aL: [3, 6, -1] }; }
      case "standUp": return k < 0.4 ? { ...base, seated: true, lean: 2, aR: [3, 7, 1], aL: [3, 7, 1] } : { ...base, crouch: R((1 - ease(k)) * 3), lean: 1, faceOver: "smile" };
      case "knit": {
        // (as 3D: a stitch every 1/2.4 s: the right needle stabs in (0–0.35), wraps the yarn (0.35–0.6), pulls through;
        // a glance down at the work for 1.4 s of every 5; hands together over her lap, the work hanging below them)
        const st = (t * 2.4) % 1, stab = st < 0.35 ? st / 0.35 : st < 0.6 ? 1 : 1 - (st - 0.6) / 0.4, wrap = st > 0.35 && st < 0.6, glance = (t % 5) < 1.4;
        return { ...base, seated: true, sway: 0, flatArms: true, hy: glance ? 1 : 0, aR: [3, 6 + (wrap ? 1 : 0), -3 - R(stab)], aL: [3, 6, -3], needles: { stab: R(stab * 2) / 2, wrap, click: st > 0.3 && st < 0.42, k: R(clamp(n._knit ?? 0.3, 0, 1) * 8) / 8, v: n._knitV ?? null }, faceOver: glance ? "content" : "smile", mouthOver: n.talk ? undefined : Math.floor(t * 1.5) % 6 === 0 ? 1 : 0 };
      }
      case "lapCat": {
        // (as 3D: Patches curled in her lap, shared/village-patches.js) the knitting rests; her right hand strokes the cat
        // from head to tail, the left resting; head bent to her, a hum
        const sw = (Math.sin(t * 2.6) + 1) / 2;
        return { ...base, seated: true, sway: 0, flatArms: true, hy: 1, aR: [3 + R(sw * 2), 7, -1 - R(sw)], aL: [3, 7, -3], needles: n.held === "knitting" ? { stab: 0, wrap: false, click: false, k: R(clamp(n._knit ?? 0.3, 0, 1) * 8) / 8, v: n._knitV ?? null } : undefined, faceOver: (t % 4) < 1.2 ? "content" : "smile", mouthOver: n.talk ? undefined : Math.floor(t * 1.5) % 6 === 0 ? 1 : 0 };
      }
      case "hold": { const b2 = Math.floor(t * 3) % 2; const kind = ["hat", "scarf", "sweater", "pants", "mittens", "boots", "steelHelm", "steelMail", "knitting"].includes(n.held) ? n.held : null; return { ...base, y: b2 ? -1 : 0, aR: [3, 5 - b2, -3], aL: [3, 5 - b2, -3], held: kind ? { kind, hand: "mid", dy: 2, grip: true } : null, faceOver: "happy" }; }
      case "proud": { const sw = R(Math.sin(t * 2.2)); return { ...base, aR: [3, 0, -3], aL: [3, 0, -3], dx: sw, hy: -1, faceOver: "happy", sway: sw * 1.5 }; }
      case "chase": { const w = walkLegs(ph, 2.2, 3, 2.5); const fl = Math.floor(t * 8) % 2; return { ...base, y: w.y, fR: w.fR, fL: w.fL, lean: 1, aR: [1, fl ? -6 : -3, 3], aL: [3, 4, -1], sway: -w.s * 2, faceOver: "surprised", mouthOver: 1 }; }
      case "watch": { const sh = R(Math.sin(t * 4)); return { ...base, aL: [-1, 6, 3], aR: [-1, 6, 3], hx: sh, faceOver: "smile" }; }
      case "hang": { const r = (Math.sin(t * 2.6) + 1) / 2; return { ...base, y: -1, aR: [1, R(-6 - 2 * r), 1], aL: [1, R(-8 + r), 1], hy: -1, faceOver: "happy", mouthOver: Math.floor(t * 3) % 4 === 0 ? 1 : 0 }; }
      case "pour": { const s2 = Math.sin(t * 3); return { ...base, crouch: 2, lean: 2, hy: 1, aR: [5, 7 + R(s2), 0], aL: [-1, 6, 3], held: { kind: "scoop", hand: "R", dy: R(s2), pour: Math.floor(t * 9) / 6 } }; }
      case "tuck": { const kk = ease(clamp(k * 1.4, 0, 1)); return { ...base, lean: R(1 + kk * 2), crouch: R(kk * 2), aR: [R(3 + kk * 3), R(4 + kk * 3), -1], aL: [R(3 + kk * 3), R(4 + kk * 3), -1], held: k < 0.5 ? { kind: "quilt", hand: "mid", dy: -1 } : null, faceOver: "smile" }; }
      case "wipeBrow": { const w = Math.floor(t * 4) % 2; return { ...base, aR: [2, R(-6 + w), -2 + w * 2], faceOver: "content", y: k > 0.6 ? -1 : 0 }; }
      case "dustHands": { const c2 = Math.floor(t * 8) % 2; return { ...base, aR: [3, 5, c2 ? -3 : -1], aL: [3, 5, c2 ? -1 : -3], faceOver: "smile" }; }
      case "tiptoe": { const w = walkLegs(ph, 1.0, 2, 2.5); return carry({ ...base, y: w.y - 1, fR: w.fR, fL: w.fL, aR: [3, 2, -1], aL: [3, 2, -1] }); }
      case "sigh": { const s = k < 0.4 ? ease(k / 0.4) : 1 - ease((k - 0.4) / 0.6); return { ...base, aL: [-1, 6, 3], aR: [-1, 6, 3], y: s > 0.4 ? -1 : 0, hy: k > 0.7 ? 1 : 0, faceOver: k > 0.35 ? "content" : "smile" }; }
      case "clap": { const c = wave(t, 4); return { ...base, y: -R(c), aR: [3, 2, R(-3 * c)], aL: [3, 2, R(-3 * c)], faceOver: c > 0.7 ? "laugh" : "happy" }; }
      case "give": { const kk = ease(k); return { ...base, lean: 1, aR: [R(lerp(3, 6, kk)), R(lerp(4, 3, kk)), -1], aL: [R(lerp(3, 6, kk)), R(lerp(4, 3, kk)), -1], held: n.held ? { kind: n.held, hand: "mid", dy: -1 } : null }; }
      case "lightLantern": { const kk = ease(clamp(k * 1.6, 0, 1)); return { ...base, y: -1, aR: [2, R(lerp(5, -7, kk)), 1], aL: [1, 6, 2], held: k < 0.6 ? { kind: "match", hand: "R", dy: -1 } : null }; }
      case "yawn": { const s = Math.sin(clamp(k, 0, 1) * Math.PI); return { ...base, aR: [0, R(lerp(6, -7, s)), 2], aL: [0, R(lerp(6, -7, s)), 2], y: s > 0.5 ? -1 : 0 }; }
      default: return carry(base);
    }
  }
  // the gestures layered on top (a wave while walking, a nod, a foot tap)
  function gesture(n, P) {
    const g = n.gesture; if (!g) return P;
    if (g.name === "wave" && !n.held) return { ...P, aR: [1, -6, 3 + (Math.floor(g.t * 6) % 2)] };
    if (g.name === "petCat") { const p = Math.floor(g.t * 3) % 2; return { ...P, crouch: 3, lean: 3, hunch: 1, hy: 1, aR: [5, 10 + p, 0], fR: [1, 0], fL: [-1, 0] }; }
    if (g.name === "nod") return { ...P, hy: (P.hy ?? 0) + (g.k > 0.25 && g.k < 0.7 ? 1 : 0) };
    return P;
  }
  const FACE_FOR = { grandpip: { neutral: "neutral" }, mom: {} };
  const VIEW = { S: "front", N: "back", E: "side", SE: "front", NE: "back", W: "side", SW: "front", NW: "back" };
  const MIRROR = new Set(["W", "SW", "NW"]);

  // ---------------------------------------------------------------------------------------------- Biscuit
  const DOG = { T: "#d9a466", t: "#b07f45", d: "#8a5e30", W: "#f6efe2", w: "#d8cfc0", N: "#2a1c24", E: "#2a1c24", P: "#f08aa0", S: "#a8743c", B: "#f4ecd8" };
  // side view, facing right; o: pose
  function dogSide(o) {
    const g = new Grid(32, 26), FY = 22, cx = 15;
    const y = R(o.y ?? 0);
    let l;
    // legs: [front near, front far, back near, back far] as foot x offset and lift
    const legs = o.legs ?? [[0, 0], [0, 0], [0, 0], [0, 0]];
    const bodyY = FY - 6 + y + (o.low ?? 0);
    if (!o.lying && !o.onBack) {
      l = lay(32, 26);
      const legAt = [[cx + 4, true], [cx + 5, false], [cx - 5, true], [cx - 4, false]];
      legAt.forEach(([lx, near], i) => {
        if (o.sit && i >= 2) return;
        const [fx, lift] = legs[i], c = near ? DOG.T : DOG.t;
        const top = o.sit && i < 2 ? bodyY - 1 : bodyY + 1, bot = FY - R(lift);
        for (let yy = top; yy <= bot; yy++) l.set(lx + R(fx * (yy - top) / Math.max(1, bot - top)), yy, yy >= bot - 1 ? (near ? DOG.W : DOG.w) : c);
      });
      comp(g, l, false);
    }
    // the tail: a curl at the back, wagging
    l = lay(32, 26);
    const wag = o.wag ?? 0, tx = o.sit ? cx - 6 : cx - 7, ty = (o.sit ? FY - 2 : bodyY) + (o.lying ? 2 : 0);
    const TAILS = [[[0, 0], [-1, -1], [-1, -2], [0, -3], [1, -3], [1, -2]], [[0, 0], [-1, -1], [-2, -2], [-2, -3], [-1, -4], [0, -3]], [[0, 0], [0, -1], [-1, -2], [-1, -3], [0, -4], [1, -4], [1, -3]]];
    if (!o.onBack) for (const [dx, dy] of TAILS[((wag % 3) + 3) % 3]) l.set(tx + dx, ty + dy, DOG.T);
    comp(g, l, false);
    // the body
    l = lay(32, 26);
    if (o.onBack) {
      oval(l, cx - 1, FY - 3, 7, 3, DOG.W, DOG.T, 1);
      for (const [i, lx] of [[0, cx + 3], [1, cx + 5], [2, cx - 5], [3, cx - 3]]) { const k = (o.kick ?? 0) && (i % 2 === (o.kick & 1)) ? 1 : 0; line1(l, lx, FY - 5, lx + (i < 2 ? 1 : -1), FY - 9 - k, DOG.T); l.set(lx + (i < 2 ? 1 : -1), FY - 9 - k, DOG.W); }
      for (const [dx, dy] of [[-3, -5], [0, -6], [2, -5]]) l.set(cx + dx, FY + dy + 2, DOG.S);
    } else if (o.sit) {
      // sitting: the chest up, the rear on the ground
      oval(l, cx - 2, FY - 3, 5, 3, DOG.T, DOG.W, 2); oval(l, cx + 1, FY - 7 + y, 3, 4, DOG.T, null);
      rect(l, cx + 2, FY - 8 + y, 2, 5, DOG.W);
      l.set(cx - 3, FY - 5, DOG.S); l.set(cx - 4, FY - 4, DOG.S); l.set(cx - 1, FY - 6, DOG.S);
      for (let i = 0; i < 4; i++) l.set(cx - 5 + i, FY, DOG.W);
    } else {
      const lowY = o.lying ? FY - 3 : bodyY;
      oval(l, cx, lowY, 7, o.lying ? 2 : 3, DOG.T, DOG.W, o.lying ? 1 : 1);
      for (const [dx, dy] of [[-3, -2], [-2, -2], [-2, -3], [2, -3], [3, -2], [-5, -1]]) l.set(cx + dx, lowY + dy + (o.lying ? 1 : 0), DOG.S);
      for (const [dx, dy] of [[-1, -3], [1, -4], [4, -3]]) l.set(cx + dx, lowY + dy + (o.lying ? 1 : 0), DOG.T);      // scruffy tufts
      if (o.lying) for (let i = 0; i < 4; i++) { l.set(cx + 4 + i, FY - 1, DOG.W); l.set(cx - 6 + i, FY - 1, DOG.w); }
      if (o.shakeX) for (let j = -2; j <= 1; j++) { l.set(cx - 8, lowY + j, DOG.t); l.set(cx + 8, lowY + j, DOG.t); }
    }
    comp(g, l, true);
    // the head: round, a white muzzle, a black nose, one floppy ear (the near one) and one perky ear
    l = lay(32, 26);
    const hx = R(cx + 6 + (o.hx ?? 0) + (o.sit ? -2 : 0) + (o.onBack ? -13 : 0)), hy = R((o.sit ? FY - 13 : o.onBack ? FY - 6 : o.lying ? (o.headDown ? FY - 5 : FY - 8) : bodyY - 6) + (o.hy ?? 0));
    if (o.onBack) {
      oval(l, hx + 2, hy + 2, 3, 2, DOG.T, null); rect(l, hx - 1, hy + 2, 2, 2, DOG.W); l.set(hx - 2, hy + 3, DOG.N);
      l.set(hx + 1, hy + 1, DOG.E); if (o.tongue) { l.set(hx, hy + 4, DOG.P); l.set(hx - 1, hy + 4, DOG.P); }
    } else {
      oval(l, hx, hy + 2, 3, 3, DOG.T, null);
      rect(l, hx + 2, hy + 3, 3, 2, DOG.W); l.set(hx + 1, hy + 4, DOG.W);
      l.set(hx + 5, hy + 3, DOG.N);
      if (o.mouth) { l.set(hx + 3, hy + 5, DOG.N); l.set(hx + 4, hy + 5, DOG.N); l.set(hx + 3, hy + 6, DOG.P); }
      if (o.tongue) { l.set(hx + 4, hy + 5, DOG.P); l.set(hx + 5, hy + 5, DOG.P); l.set(hx + 5, hy + 6, DOG.P); }
      if (o.eyes === "closed") { l.set(hx + 1, hy + 2, DOG.E); l.set(hx + 2, hy + 2, DOG.E); }
      else if (o.eyes === "happy") { l.set(hx + 1, hy + 2, DOG.E); l.set(hx + 2, hy + 1, DOG.E); l.set(hx + 3, hy + 2, DOG.E); }
      else { l.set(hx + 2, hy + 1, DOG.E); l.set(hx + 2, hy + 2, DOG.E); }
      // the perky ear (far) and the floppy one (near, it bounces)
      l.set(hx - 1, hy - 1, DOG.t); l.set(hx - 1, hy - 2, DOG.t); l.set(hx, hy - 2, DOG.t);
    }
    comp(g, l, true);
    if (!o.onBack) {
      l = lay(32, 26); const fl = R(o.ear ?? 0);
      rect(l, hx - 2, hy + 1, 2, 3 + fl, DOG.d); l.set(hx - 1, hy, DOG.d);
      comp(g, l, true);
    }
    // a bone between the paws, or in the mouth
    if (o.bone) { l = lay(32, 26); const s = o.bone; if (o.lying) { const bx = hx + 4, by = FY - 2; for (let i = 0; i < R(2 + 3 * s); i++) l.set(bx + i, by, DOG.B); l.set(bx - 1, by - 1, DOG.B); l.set(bx - 1, by + 1, DOG.B); if (s > 0.5) { l.set(bx + R(2 + 3 * s), by - 1, DOG.B); l.set(bx + R(2 + 3 * s), by + 1, DOG.B); } } else { rect(l, hx + 3, hy + 5, 4, 1, DOG.B); } comp(g, l, true); }
    return outline(g);
  }
  // front view (facing the camera)
  function dogFront(o) {
    const g = new Grid(32, 26), FY = 22, cx = 16, y = R(o.y ?? 0);
    let l = lay(32, 26);
    const wag = o.wag ?? 0, tw = [[-1, 0], [0, 0], [1, 0]][((wag % 3) + 3) % 3];
    if (!o.lying) { for (const [dx, dy] of [[0, 0], [0, -1], [1, -2], [1, -3]]) l.set(cx + 4 + tw[0] + dx, FY - 7 + y + dy, DOG.T); }
    comp(g, l, false);
    l = lay(32, 26);
    if (o.lying) { oval(l, cx, FY - 2, 6, 2, DOG.T, DOG.W, 1); }
    else {
      oval(l, cx, FY - 5 + y, 4, 4, DOG.T, DOG.W, 0); rect(l, cx - 1, FY - 7 + y, 3, 5, DOG.W);
      const legs = o.legs ?? [[0, 0], [0, 0]];
      for (const [i, lx] of [[0, cx - 2], [1, cx + 2]]) { const lift = R(legs[i][1]); for (let yy = FY - 3 + y; yy <= FY - lift; yy++) l.set(lx, yy, yy >= FY - lift - 1 ? DOG.W : DOG.T); }
      if (!o.sit) { l.set(cx - 4, FY, DOG.t); l.set(cx + 4, FY, DOG.t); }
      l.set(cx + 3, FY - 7 + y, DOG.S); l.set(cx - 3, FY - 6 + y, DOG.S);
    }
    comp(g, l, true);
    l = lay(32, 26);
    const hx = cx + R(o.hx ?? 0), hy = (o.lying ? FY - 7 : FY - 14) + y + R(o.hy ?? 0), tilt = R(o.tilt ?? 0);
    oval(l, hx, hy + 3, 4, 3, DOG.T, null);
    rect(l, hx - 1, hy + 4, 3, 2, DOG.W); l.set(hx, hy + 4, DOG.N);
    if (o.mouth || o.tongue) { l.set(hx, hy + 6, DOG.P); l.set(hx - 1, hy + 6, o.tongue ? DOG.P : DOG.N); }
    if (o.eyes === "closed") { l.set(hx - 3, hy + 3 + tilt, DOG.E); l.set(hx - 2, hy + 3 + tilt, DOG.E); l.set(hx + 2, hy + 3 - tilt, DOG.E); l.set(hx + 3, hy + 3 - tilt, DOG.E); }
    else if (o.eyes === "happy") { l.set(hx - 3, hy + 3, DOG.E); l.set(hx - 2, hy + 2, DOG.E); l.set(hx - 1, hy + 3, DOG.E); l.set(hx + 1, hy + 3, DOG.E); l.set(hx + 2, hy + 2, DOG.E); l.set(hx + 3, hy + 3, DOG.E); }
    else { l.set(hx - 2, hy + 2 + tilt, DOG.E); l.set(hx - 2, hy + 3 + tilt, DOG.E); l.set(hx + 2, hy + 2 - tilt, DOG.E); l.set(hx + 2, hy + 3 - tilt, DOG.E); }
    // ears: the floppy one (its right, our left) and the perky one
    rect(l, hx - 5, hy + 1 + tilt, 2, 4 + R(o.ear ?? 0), DOG.d); l.set(hx + 3, hy, DOG.t); l.set(hx + 3, hy - 1, DOG.t); l.set(hx + 4, hy - 1, DOG.t); l.set(hx + 4, hy - 2, DOG.t);
    comp(g, l, true);
    return outline(g);
  }
  function dogBack(o) {
    const g = new Grid(32, 26), FY = 22, cx = 16, y = R(o.y ?? 0);
    let l = lay(32, 26);
    oval(l, cx, FY - 5 + y, 4, 4, DOG.T, null); l.set(cx - 1, FY - 6 + y, DOG.S); l.set(cx + 2, FY - 4 + y, DOG.S);
    const legs = o.legs ?? [[0, 0], [0, 0]];
    if (!o.lying) for (const [i, lx] of [[0, cx - 3], [1, cx + 3]]) { const lift = R(legs[i][1]); for (let yy = FY - 2 + y; yy <= FY - lift; yy++) l.set(lx, yy, DOG.T); }
    comp(g, l, true);
    l = lay(32, 26); oval(l, cx, FY - 12 + y + R(o.hy ?? 0), 3, 3, DOG.T, null); rect(l, cx - 4, FY - 12 + y, 2, 4, DOG.d); l.set(cx + 3, FY - 15 + y, DOG.t); l.set(cx + 3, FY - 16 + y, DOG.t);
    comp(g, l, true);
    l = lay(32, 26); const wag = o.wag ?? 0, w = [[-1, 0], [0, 0], [1, 0]][((wag % 3) + 3) % 3][0];
    for (const [dx, dy] of [[0, 0], [0, -1], [w, -2], [w, -3], [w + 1, -4], [w + 1, -3]]) l.set(cx + dx, FY - 8 + y + dy, DOG.T);
    comp(g, l, true);
    return outline(g);
  }
  function dogPose(n) {
    const t = n.actT, k = n.k, ph = n.ph;
    const wagRate = 3 + (n.wag ?? 0.4) * 9, wag = Math.floor(t * wagRate);
    const earT = Math.sin(t * 0.7) > 0.97 ? 1 : 0;   // a little ear twitch now and then
    const base = { wag, ear: earT, eyes: n.blink ? "closed" : n.face === "happy" ? "open" : "open" };
    const gait = (rate, lift, stride) => { const a = ph * rate * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); return { legs: [[R(stride * s), s > 0 ? lift * s : 0], [R(-stride * s), s < 0 ? -lift * s : 0], [R(-stride * s), s < 0 ? -lift * s : 0], [R(stride * s), s > 0 ? lift * s : 0]], y: Math.abs(c) > 0.7 ? -1 : 0, ear: R(1 + Math.sin(a - 1.3)) }; };
    switch (n.act) {
      case "trot": return { ...base, ...gait(2.6, 2, 1), mouth: true, tongue: true };
      case "walk": return { ...base, ...gait(1.8, 1.5, 1) };
      case "run": { const g = gait(4, 3, 2); return { ...base, ...g, y: g.y - 1, tongue: true, ear: 2 }; }
      case "hop": { const h = Math.abs(Math.sin(t * 5)); return { ...base, y: -R(h * 4), legs: [[1, h * 3], [1, h * 3], [0, 0], [0, 0]], mouth: true, eyes: "happy" }; }
      case "sit": return { ...base, sit: true, tongue: (n.face === "happy") && Math.floor(t * 3) % 2 === 0, hy: 0 };
      case "stand": return { ...base };
      case "sniff": { const s = Math.floor(t * 6) % 2; return { ...base, hy: 3 + s, hx: 1 }; }
      case "scratch": { const s = Math.floor(t * 10) % 2; return { ...base, sit: true, hx: -1, hy: s, eyes: "happy", ear: s, scratchLeg: s }; }
      case "nap": return { ...base, lying: true, headDown: true, eyes: "closed", wag: Math.floor(t * 1.5), y: 0, breathe: Math.sin(t * 2) > 0 };
      case "sigh": return { ...base, lying: true, headDown: k > 0.5, eyes: k > 0.4 ? "closed" : "open", y: k < 0.4 ? -1 : 0 };
      case "lie": return { ...base, lying: true, eyes: n.blink ? "closed" : "open" };
      case "dig": { const d2 = Math.floor(t * 8) % 2; return { ...base, hy: 3, legs: [[1, d2 * 2], [1, (1 - d2) * 2], [0, 0], [0, 0]], wag: Math.floor(t * 10), eyes: "happy" }; }
      case "playBow": return { ...base, low: 2, hy: 3, legs: [[2, 0], [2, 0], [0, 0], [0, 0]], wag: Math.floor(t * 16), mouth: true, tongue: true, eyes: "happy" };
      case "beg": { const p = Math.floor(t * 3) % 2; return { ...base, sit: true, y: -2, hy: -2, legs: [[1, 4 + p], [1, 4 + p], [0, 0], [0, 0]], eyes: "happy", wag: Math.floor(t * 10) }; }
      case "howl": return { ...base, sit: true, hy: -2, hx: -1, mouth: true, eyes: "closed" };
      case "fetch": case "carry": return { ...base, ...gait(2.6, 2, 1), bone: 1, eyes: "happy" };
      case "jump": { const h = Math.sin(clamp(k, 0, 1) * Math.PI); return { ...base, y: -R(h * 6), legs: [[1, h * 3], [1, h * 3], [-1, h * 2], [-1, h * 2]], mouth: true, eyes: "happy" }; }
      case "chaseTail": { const p = Math.floor(t * 10) % 4; return { ...base, ...gait(3, 2, 1), hx: p < 2 ? -3 : 0, wag: Math.floor(t * 20), mouth: true, eyes: "happy" }; }
      case "love": { const w = wave(t, 5); return { ...base, sit: true, eyes: "happy", hx: R(2 * w - 1), wag: Math.floor(t * 20), tongue: true, y: -R(w), ear: R(2 * w) }; }
      case "eat": { const c2 = Math.floor(t * 6) % 2; return { ...base, hy: 4 + c2, hx: 1, wag: Math.floor(t * 12), eyes: "happy" }; }
      case "patted": return { ...base, sit: true, eyes: "happy", hy: -1, wag: Math.floor(t * 18), tongue: true };
      case "belly": return { ...base, onBack: true, kick: Math.floor(t * 8), tongue: true, eyes: "happy" };
      case "rollOver": return k < 0.35 ? { ...base, lying: true, eyes: "happy" } : k < 0.65 ? { ...base, lying: true, y: -1, hy: -1, eyes: "closed", wag: Math.floor(t * 20) } : { ...base, onBack: true, tongue: true };
      case "shake": { const s = Math.floor(t * 20) % 2; return { ...base, hx: s ? 1 : -1, ear: s * 2, shakeX: s, eyes: "closed" }; }
      case "catch": { const h = Math.sin(clamp(k, 0, 1) * Math.PI); return { ...base, y: -R(h * 6), legs: [[1, h * 4], [1, h * 4], [0, 0], [0, 0]], mouth: k < 0.6, bone: k >= 0.6 ? 1 : 0, eyes: "happy", hy: -1 }; }
      case "gnaw": { const s = Math.floor(t * 6) % 2; return { ...base, lying: true, hy: s, bone: Math.max(0.15, n.boneLeft ?? 1), eyes: s ? "happy" : "open", wag: Math.floor(t * 12) }; }
      case "lick": { const s = Math.floor(t * 8) % 2; return { ...base, sit: true, tongue: s === 1, eyes: "happy" }; }
      case "tilt": return { ...base, sit: true, tilt: Math.sin(t * 2) > 0 ? 1 : -1, hx: 0 };
      case "bark": { const up = wave(t, 4); return { ...base, mouth: up > 0.5, y: -R(up), hy: -R(up), legs: [[0, 2 * up], [0, 2 * up], [0, 0], [0, 0]], ear: R(2 * (1 - up)), wag: Math.floor(t * 16) }; }
      default: return base;
    }
  }

  // ---------------------------------------------------------------------------------------------- frames (cached)
  const cache = (window.Pip?.LRU ? new window.Pip.LRU("2d.npc", 1500) : new Map());
  function keyOf(o) { return JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 2) / 2 : v)); }
  function frame(n) {
    const dir = n.look ?? n.dir ?? "S";
    let view = VIEW[dir] ?? "front"; const mirror = MIRROR.has(dir) && view === "side";
    if (n.id === "biscuit") {
      // dogs read best from the side; the front view for sitting and being patted facing the camera
      const o = dogPose(n);
      if (n.act === "tilt" || (n.act === "sit" && dir === "S") || (n.act === "patted" && dir === "S")) view = "front";
      const key = "d|" + view + "|" + (mirror ? 1 : 0) + "|" + keyOf(o);
      let c = cache.get(key);
      if (!c) { const g = view === "front" ? dogFront(o) : view === "back" ? dogBack(o) : dogSide(o); c = { c: canvasOf(g, mirror), ax: 16, ay: 22 }; cache.set(key, c); }
      if (cache.size > 4000) cache.delete(cache.keys().next().value);
      return c;
    }
    // (registered specs, creator C7.7: a character's 2D twin from art2d/humanoid2d.js; n.spec draws a spec with the acts of n.id)
    const S = n.spec ?? SPECS[n.id] ?? (n.id === "grandpip" ? GP : MOM);
    if (S.grid === "pip" && window.Village?.Humanoid2D?.pipGrid) { const pg = window.Village.Humanoid2D.pipGrid(S, n); if (pg) return pg; }   // (creator C13: a child's 2D twin on Pip's own grid)
    let P = n.id === "grandpip" ? gpPose(n) : momPose(n);
    // GrandPip indoors (shared/village-homelife.js): his reading acts, the book in his lap, his spectacles on
    if (n.id === "mom" && COOK2.has(n.act)) P = momCookPose(n, P);
    if (n.id === "mom" && n.held === "jar" && n.act === "pinch") P = { ...P, held: { kind: "jar", hand: "L" } };
    if (n.id === "grandpip" && TUMMY2.has(n.act)) P = gpTummyPose(n);
    if (n.id === "grandpip") {
      if (READ2.has(n.act) && n.seated) P = gpReadPose(n, P);
      else if (n.held === "book" && !P.book) P = { ...P, book: { mode: n.act === "snort" ? "sag" : "lap", turn: -1 } };
      if (n.specs && P.specs !== "hand") P = { ...P, specs: n.specs };
    }
    // GrandPip's pipe is the Captain's Briar once Pip has given it to him (gifts.js: n.pipeKind)
    if (n.id === "grandpip" && n.pipeKind === "briar") { const bri = (h) => (h && h.kind === "pipe" ? { ...h, kind: "pipeBriar" } : h); P = { ...P, held: bri(P.held), held2: bri(P.held2), pipeMouth: P.pipeMouth ? { ...P.pipeMouth, briar: 1 } : P.pipeMouth }; }
    if (n.id === "mom" && n.held && !P.held && !P.needles && !P.seated) {
      const one = ["broom", "can", "scoop", "leg", "candle", "slice"].includes(n.held);
      // (a gesture her right hand was making moves to her free left hand; the item stays low at her side, like 3D)
      P = one ? { ...P, aL: P.aR ?? P.aL, aR: n.held === "broom" ? [2, 5, 1] : [1, 7, 2], held: n.held === "broom" ? { kind: "broom", hand: "R", ang: 1.66, dx: 0, dy: -6, len: 11 } : { kind: n.held, hand: "R", dx: n.held === "can" ? 1 : 0, dy: -1 } }
        : n.held === "basket" ? { ...P, aL: [4, 5, 1], held: { kind: "basket", hand: "L", dx: 1, dy: -1 } }
        : { ...P, aR: [3, 6, -2], aL: [3, 6, -2], held: { kind: n.held, hand: "mid", dy: 0, grip: true } };
    } else if (n.id === "mom" && n.held && !P.held && !P.needles && P.seated) P = { ...P, held: { kind: n.held === "knitting" ? "knitting" : n.held, hand: "mid", dy: 1, grip: true } };
    if (n.id === "mom" && n.heldVariant && P.held?.kind === n.held && KNIT_LET[n.held]) P = { ...P, held: { ...P.held, kind: knitHeldKind(n.held, n.heldVariant) } };
    if (n._tilt) P = { ...P, hx: (P.hx ?? 0) + n._tilt };
    // GrandPip's straw hat: on his head or in his hand (village-core gp.hat)
    if (n.id === "grandpip" && n.hat) P = { ...P, strawHat: n.hat };
    // (as 3D) in a rocking chair (n._rock: the chair's step, −4..4, set by render2d; render2d moves the body with the
    // seat): the head goes a pixel further with the chair's back at the far ends of the rock, and the feet come up off
    // the boards as it tips back
    if (n._rock && P.seated) { const st = n._rock; P = { ...P, hy: (P.hy ?? 0) + (st >= 3 ? 1 : st <= -3 ? -1 : 0), kick: st <= -3 && !(P.kick ?? []).some(Boolean) ? [1, 1] : P.kick }; }
    if (n.blink && !n.seated && !P.faceOver) P = { ...P, hy: (P.hy ?? 0) + 1 };   // the blink overshoot: a tiny dip as the eyes shut
    // follow-through: Mom's skirt and kerchief tails, GrandPip's beard tip trail behind the body's motion
    P = { ...P, trail: n._trail ?? 0, sway: (P.sway ?? 0) + (n._trail ?? 0) * 0.8 };
    P = gesture(n, P);
    // GrandPip's cane, unless his hands are busy
    if (n.id === "grandpip" && P.cane && !P.held) P = { ...P, aR: [3, Math.min(5, P.aR?.[1] ?? 5), P.aR?.[2] ?? 1], held: view === "front" ? { kind: "cane", hand: "R", lean: -1, dx: -1 } : { kind: "cane", hand: "R", lean: P.caneLean ?? 1, dx: 1 } };   // (front: out to his side, clear of his leg; the hand bent at the elbow, leaning on it: hip height, like 3D)
    // the banjo held at rest while sitting or walking
    if (n.id === "grandpip" && n.held === "banjo" && n.act !== "banjo" && !P.held?.play) P.held2 = { kind: "banjo", hand: "L", dx: 1, dy: -3, behind: view === "front" ? false : false };
    if (n.id === "grandpip" && (n.held === "leg" || n.held === "slice") && !P.held && n.act !== "eat") P.held2 = { kind: n.held, hand: "R", dy: -1 };
    if (n.id === "grandpip" && ["glass", "cookie", "appleSlice", "jamBread"].includes(n.held) && !P.held && !P.held2 && n.act !== "eat") P.held2 = { kind: n.held, hand: "R", dy: -1 };
    if (n.glass || n.snack) P = roundsProps(n, P);
    if (n.spec && n.id === "grandpip" && P.seated && n.spec.like !== "grandpip") P = seatOwn(n, P);   // (creator C13: a body that isn't GrandPip-like sits in its own stance)
    let face = P.faceOver ?? n.face ?? "neutral";
    if (face === "content") face = "happy";
    // talking reaches every act (as 3D): the syllables' mouth wins over an act's own mouth while she/he speaks
    const P2 = { ...P, blink: n.blink, mouth: n.mouth && face !== "sleep" && !P.mouthLock ? n.mouth : (P.mouthOver ?? n.mouth) };
    const key = (S.key ?? S.id) + "|" + view + "|" + (mirror ? 1 : 0) + "|" + face + "|" + keyOf(P2);   // (S.key: a spec dressed in gear, creator C9)
    let c = cache.get(key);
    if (!c) { const g = renderHuman(S, view, P2, face); c = { c: canvasOf(g, mirror), ax: 16, ay: 37 }; cache.set(key, c); }
    if (cache.size > 4000) cache.delete(cache.keys().next().value);
    return c;
  }
  // (creator C13) a registered body that isn't GrandPip-like, sitting through his seated acts (the cast and the 2D twins
  // borrow them): upright, no elderly hunch, no cane, and plain sitting is Mom's own seated stance (hands in the lap);
  // a child or a teen swings its feet a little. The family's own frames never come here (they have no n.spec).
  function seatOwn(n, P) {
    const t = n.actT ?? 0, young = n.spec.age === "child" || n.spec.age === "teen";
    const q = { ...P, hunch: Math.max(0, (P.hunch ?? 0) - 1), cane: false };
    if (q.held?.kind === "cane") q.held = null;
    if (n.act === "sit" || n.act === "grumpy") {
      q.aR = [3, 6, -1]; q.aL = [3, 6, -1]; q.lean = 0; q.hunch = 0; q.y = Math.sin(t * 2) > 0.6 ? -1 : 0; q.sway = Math.sin(t * 1.6) * 0.6;
      if (young) q.kick = [Math.sin(t * 3.1) > 0.35 ? 1 : 0, Math.sin(t * 3.1 + 2.2) > 0.35 ? 1 : 0];
    }
    return q;
  }
  // little stand-alone pictures for the house's windows (heads and shoulders, a sleeping dog curl, Mom in bed)
  function bust(id, face = "neutral", o = {}) {
    const n = { id, act: o.act ?? (id === "grandpip" ? "sit" : "stand"), actT: o.t ?? 0, k: 0, ph: 0, face, dir: o.dir ?? "S", seated: id === "grandpip", blink: false, mouth: 0, held: o.held ?? null };
    return frame(n);
  }
  const SPECS = {};
  const register = (id, spec) => { if (spec) SPECS[id] = spec; else delete SPECS[id]; for (const k of [...cache.keys()]) if (k.startsWith(id + "|") || (spec && k.startsWith(spec.id + "|"))) cache.delete(k); return spec; };
  window.OldNPC = { register, SPECS, frame, bust, renderHuman, GP, MOM, DOG, PROP, drawProp, drawBroom, blitP, oval, rect, line1 };
})();
