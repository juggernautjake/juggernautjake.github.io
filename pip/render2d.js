// The 2D renderer: Pip's homestead in the old prototype-v0 style (32×32 hand-drawn sprites, flat colours with one
// shade, a dark outline). It only draws: the game (game.js) owns Pip, the world and the village, so the style can be
// swapped mid-action and every animation keeps the shared library's exact timing (Pip.Anims): each anim's progress
// (Pip.Anims.progress) picks the matching old-style drawing.
// World units are the core's scale-1 layout; this view is zoomed by K (≈ 24 px old Pip / 40 px 3D Pip) so both
// renderers frame the same piece of the world, with everything at the same relative size and place.
//   Village.Renderers["2d"].create(canvas, game) → { draw(dt), toScreen(x, y, z), toWorld(cx, cy), fx(kind, d), destroy() }
(function (root) {
  "use strict";
  const V = root.Village; V.Renderers = V.Renderers || {};
  // the 2D art lives in art2d/*.js; if the page didn't load it, load it from next to this file
  const ART = ["art2d/pip-art.js", "art2d/npc-art.js", "art2d/cat-art.js", "art2d/quad-art.js", "art2d/env-art.js"];
  const base = (root.document?.currentScript?.src ?? "").replace(/render2d\.js(\?.*)?$/, "");
  const ready = () => Boolean(root.Art2D && root.OldNPC && root.OldCat && root.Quad && root.OldEnv);
  let loading = null;
  function loadArt() {
    if (ready()) return Promise.resolve();
    return (loading ??= Promise.all(ART.map((f) => new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = base + f; sc.async = false; sc.onload = ok; sc.onerror = () => no(new Error("2D art: couldn't load " + f)); document.head.appendChild(sc); }))));
  }
  if (root.document && !ready()) loadArt().catch((e) => console.warn(e.message));
  let A2 = null;
  const K = 0.6;
  const R = Math.round, rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const OUT = "#2a1c24";

  // ---- the shared animation library → the old-style drawings (by progress through the anim)
  const MAP = {
    idle: "idle", walk: "walk", run: "run", dash: "dash", jab: "jab", cross: "cross", kick: "kick", wjab: "wjab", wcross: "wcross",
    runAtk: "dashPunch", huff: "pant", airPunch: "airPunch", airKick: "airKick", dive: "dive", flyKick: "flyKick",
    c_idle: "idle", c_shoulder: "idle", c_lean: "idle", c_twirl: "f_juggle", c_fumble: "f_juggle", c_inspect: "think", c_tap: "idle",
    c_swing: "club1", c_back: "club2", c_smash: "club3", swordSlash1: "sword1", swordSlash2: "sword2", swordSlash3: "sword3", swordAir: "airClub", swordRaise: "swordRaise", wc_swing: "wclub1", wc_back: "wclub2", rc_swing: "runClub", ac_swing: "airClub",
    pant: "pant", sleep: "sleep", sitGround: "sitGround", e_happy: "e_happy", e_excited: "e_excited", e_sad: "e_sad", e_angry: "e_angry", e_cry: "e_cry", e_tired: "e_tired",
    sitDown: "sitDown", sitIdle: "sitIdle", standUp: "standUp", pickUp: "pickup", putDown: "pickup", carryIdle: "carryIdle", carryWalk: "carryWalk", carryRun: "carryRun",
    scratch: "f_scratch", scratchQ: "f_scratch", lookAround: "lookAround", think: "think", listen: "think", wave: "wave", hum: "f_sing",
    f_candy: "f_candy", f_nose: "f_nose", f_pick: "f_pick", f_sing: "f_sing", f_jig: "f_jig", f_juggle: "f_juggle", f_yawn: "e_tired",
    hop: "e_excited", shy: "shy", proud: "proud", laugh: "laugh",
    tryOn: "tryOn", wormBite: "wormBite", wormGiveBack: "wormGiveBack", banjoDance: "banjoDance", i_stretch: "i_stretch", i_clouds: "i_clouds", i_tap: "i_tap", i_kick: "i_kick", i_fly: "i_fly", i_pockets: "i_pockets", i_hum: "i_hum", i_shoe: "i_shoe", i_count: "i_count", i_shadow: "i_shadow", i_balance: "i_balance", i_sneeze: "i_sneeze", i_hiccup: "i_hiccup", i_cartwheel: "i_cartwheel", i_eyerub: "i_eyerub", i_droop: "i_droop", pocket: "pocket", throwAway: "throwAway", craft: "craft", celebrate: "celebrate", bowDraw: "bowDraw", bowHold: "bowHold", bowShoot: "bowShoot",
    pat: "pat", rub: "rub", eatLeg: "eatLeg", flex: "flex", eatPie: "eatPie", eatFruit: "eatFruit", drink: "drink", whistle: "whistle", bopAlong: "whistle", tiptoe: "tiptoe", dig: "dig",
  };
  const FACE_MOOD = { happy: "happy", excited: "excited", sad: "sad", angry: "angry", cry: "cry", tired: "tired", yawn: "tired", grit: "angry", shout: "excited", hum: "happy", smile: "happy" };
  const VIEW8 = { S: "down", N: "up", E: "right", SE: "right", NE: "right", W: "left", SW: "left", NW: "left" };
  const LYING = new Set(["lieDown", "lieIdle", "lieSleep", "getUp"]);

  // the little world things in the old style: an apple, a pear, a sack
  const SMALL = {
    apple: { rows: [".g.", "RRR", "RWR", ".R."], pal: { g: "#5a8a3a", R: "#e0343a", W: "#ff9a9a" } },
    pear: { rows: [".g.", ".Y.", "YYY", "YWY", ".Y."], pal: { g: "#5a3a22", Y: "#d8c860", W: "#fff0a0" } },
    page: { rows: ["wwwwww", "wbbbbw", "wwwwww", "wbbbww", "wwwwww"], pal: { w: "#f4ecd4", b: "#6a8ad8" } },
    needles: { rows: ["g.....g", ".g...g.", "..s.s..", "...s..."], pal: { g: "#e8c070", s: "#c8ccd8" } },
    pieSlice: { rows: ["...CC", "..FCC", ".FFcc", "wwwww"], pal: { C: "#eab460", F: "#e0506a", c: "#d79a50", w: "#e9ecf4" } },
    leg: { rows: ["..MMM", "BBMmm", "...m."], pal: { M: "#c8823a", m: "#985828", B: "#fffaf0" } },
    pebble: { rows: [".PP.", "PpPP", ".pp."], pal: { P: "#a8b4d8", p: "#7c7884" } },
    feather: { rows: [".WWWW.", "aaaaaa", ".dddd."], pal: { W: "#ffffff", a: "#a8b0cc", d: "#d8deef" } },
    stick: { rows: ["..g.....", "bbbbbbbb", ".dddddd."], pal: { b: "#b47c46", d: "#7a4a2a", g: "#7fc86d" } },
    // (yarn, and every other kind of yarn: Village.Small2D from the shared yarn ball painter, shared/yarn-ball.js)
    bow: { rows: [".b.", "b.s", "b.s", "b.s", "b.s", "b.s", ".b."], pal: { b: "#c08048", s: "#f6f2e8" } },
    arrow: { rows: ["f.aaaaat", ".aaaaaa."], pal: { f: "#ff7a7a", a: "#b47c46", t: "#d8dce8" } },
    sack: { rows: ["..rr..", ".SSSS.", "SSSSSS", "SSsSSS", "SSSSSS", ".SSSS."], pal: { r: "#c8a060", S: "#c4a36a", s: "#97784a" } },
    pieSlice: { rows: ["....cc", "..cccc", ".fcfcc", "ffffcc", "pppppp"], pal: { c: "#eab460", f: "#e0506a", p: "#e9ecf4" } },
    leg: { rows: ["...MMM", "..MmmM", "b.MmmM", ".bbMM.", "b....."], pal: { M: "#985828", m: "#c8823a", b: "#fffaf0" } },
    pebble: { rows: [".hg.", "hggG", ".GG."], pal: { h: "#e8e6f0", g: "#a8b4d8", G: "#7c7884" } },
  };
  const smallC = {};
  function small(kind) {
    if (smallC[kind]) return smallC[kind];
    // a feather (from whichever bird dropped it: "feather:robin"): the engine's hand-pixelled small feather in its colours
    if (kind.startsWith?.("feather") && root.Pip?.Props?.featherSprite) { const sp = root.Pip.Props.featherSprite(kind.split(":")[1] || "plain", "small"), c = root.Pip.Props.toCanvas(sp); return (smallC[kind] = { c, w: c.width, h: c.height }); }
    const P = SMALL[kind] ?? V.Small2D?.[kind] ?? V.KnitArt?.small2d?.(kind); if (!P) return null;   // (Mom's knitting in its colors, the satchel: knit-wear.js)
    const g = new Grid(P.rows[0].length + 2, P.rows.length + 2);
    P.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ".") g.set(x + 1, y + 1, P.pal[ch]); }));
    const c = toCanvas(outline(g), false);
    return (smallC[kind] = { c, w: c.width, h: c.height });
  }
  const DUMMY = ["....RRRR....", "...RTTTTR...", "..RTTTTTTR..", "..TTTTTTTT..", "..TTETTETT..", "..TTTTTTTT..", "..TTTMMMTT..", "...TTTTTT...", "..KKKKKKKK..", ".TTTTTTTTTT.", ".TTTTTTTTTT.", ".TTTTTTTTTT.", ".TTTPTTTTTT.", ".TTTTTTTTTT.", "..TTTTTTTT..", "..KKKKKKKK..", "...TTTTTT...", ".....WW.....", ".....WW.....", ".....WW.....", ".....WW.....", ".....WW.....", ".....WW.....", "....wwww...."];   // 24 rows: the 3D dummy (22 × 40 world px) ×K
  const DPAL = { R: "#e6cb86", T: "#d8b878", K: "#9c7a48", E: "#2a1c24", M: "#a8323a", P: "#c49a5a", W: "#7a5636", w: "#4c331f" };
  let clubC = null;
  // (read-only, for the sprite codex tools/sprite-codex.html: this style's own little drawings and its anim → drawing map)
  V.Codex2D = { MAP, VIEW8, SMALL, DUMMY, DPAL, small: (k) => small(k), club: () => (clubC ??= (() => { const g = new Grid(18, 10); root.Art2D.drawClub(g, 2, 6, -8, 11); return toCanvas(outline(g), false); })()) };

  // the renderer: until the art has loaded it shows a plain "loading" frame, then the real one takes over
  // (col, look: an arrow's own colours, or a bolt, a stone, a javelin, a knife: shared/village-ranged.js, gear wave G3)
  function arrowLine(c, x, y, dx, dy, len = 7, sunk = 0, col = null, look = null) {
    if (look && look !== "arrow" && root.Village?.Ranged?.paintShot) { root.Village.Ranged.paintShot((X, Y, k) => { c.fillStyle = k; c.fillRect(X, Y, 1, 1); }, x, y, dx, dy, look, len, sunk, col); return; }
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    for (let i = sunk; i < len; i++) { const X = R(x - ux * i), Y = R(y - uy * i); c.fillStyle = i < 1 ? (col?.t ?? "#d8dce8") : i > len - 3 ? (col?.f ?? "#ff7a7a") : "#b47c46"; c.fillRect(X, Y, 1, 1); if (i > len - 3) { c.fillRect(X + R(uy), Y - R(ux), 1, 1); } }
  }
  const ENVS = new WeakMap();
  function create(canvas, game) {
    if (ready()) return createReal(canvas, game);
    let real = null, failed = null; const ctx0 = canvas.getContext("2d");
    // (the art not loading, or not starting, is never a silent blank: the next draw reports it, so the game can try
    // again and, failing that, go back to the other style)
    loadArt().then(() => { if (!dead) real = createReal(canvas, game); }).catch((e) => { failed = e; loading = null; });
    let dead = false;
    return {
      id: "2d",
      draw(dt) { if (real) return real.draw(dt); if (failed) throw failed; canvas.width = 160; canvas.height = 90; ctx0.fillStyle = "#141638"; ctx0.fillRect(0, 0, 160, 90); },
      toScreen: (x, y, z, s) => real?.toScreen(x, y, z, s) ?? { x: 0, y: 0 },
      toWorld: (cx, cy) => real?.toWorld(cx, cy) ?? { x: game.pc.x, y: game.pc.y },
      fx: (k, d) => real?.fx(k, d),
      get _pipSprite() { return real?._pipSprite; },
      destroy() { dead = true; real?.destroy(); },
    };
  }
  function createReal(canvas, game) {
    A2 = root.Art2D;
    clubC ??= (() => { const g = new Grid(18, 10); A2.drawClub(g, 2, 6, -8, 11); return toCanvas(outline(g), false); })();
    const { vil, pc, world } = game;
    const ctx = canvas.getContext("2d");
    const LK = V.makeLayout(K);
    const env = (ENVS.get(vil) ?? (ENVS.set(vil, OldEnv.create(vil, LK, K)), ENVS.get(vil)));
    const sky = V.Sky.createSky(4), lighting = V.Sky.createLighting();
    const layer = document.createElement("canvas"), lctx = layer.getContext("2d", { willReadFrequently: true });
    const BND = vil.L.bounds;
    let W = 160, H = 126, W3 = 266, H3 = 210, camX = pc.x, camY = pc.y, CX = 0, CY = 0, t = 0, shake = 0, combo = null;
    const parts = [];
    canvas.style.imageRendering = "pixelated";
    // ---- sizes: the 3D view's size in world px (about 210 tall), times K
    function fit() {
      const r = canvas.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
      const cssW = Math.max(160, r.width || 640), cssH = Math.max(120, r.height || 400);
      const S = Math.max(1, Math.round(cssH * dpr / 210));
      W3 = Math.ceil(cssW * dpr / S); H3 = Math.ceil(cssH * dpr / S);
      W = Math.max(64, R(W3 * K)); H = Math.max(48, R(H3 * K));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; }
      ctx.imageSmoothingEnabled = false; lctx.imageSmoothingEnabled = false;
    }
    // ---- the camera: on Pip, stopping at the world's edges (as engine/world.js, in world units)
    function camera() {
      camX = R(pc.x); camY = R(pc.y);
      { const sc = V.SceneFx?.camAt(game, camX, camY); if (sc) { camX = sc.x; camY = sc.y; } }   // (a cutscene's camera: pans, follows, framing; null = on Pip as always: shared/village-scene-fx.js)
      const top = BND.y0 - (BND.sky ?? 0) + H3 * 0.56, bottom = BND.y1 - H3 * 0.44, left = BND.x0 + W3 / 2, right = BND.x1 - W3 / 2;
      camX = left > right ? R((BND.x0 + BND.x1) / 2) : R(Math.max(left, Math.min(right, camX)));
      camY = top > bottom ? R((BND.y0 + BND.y1) / 2) : R(Math.max(top, Math.min(bottom, camY)));
      // the camera snapped to whole screen pixels, once a frame: every sprite is placed at its own rounded spot minus this
      // one whole-pixel offset, so as the view moves everything shifts together and nothing shimmers against its
      // neighbours (rounding (x − cam) × K per sprite made flowers, chairs and props jitter a pixel at different times)
      CX = R(camX * K) - Math.floor(W / 2); CY = R(camY * K) - Math.floor(H * 0.56);
    }
    const sx = (x) => R(x * K) - CX, sy = (y) => R(y * K) - CY;
    const sxk = (x) => R(x) - CX, syk = (y) => R(y) - CY;     // the layout drawn in K space
    function toScreen(x, y, z = 0, size = null) { const r = size?.w > 0 && size?.h > 0 ? { width: size.w, height: size.h } : canvas.getBoundingClientRect(); return { x: sx(x) / W * r.width, y: (sy(y) - z * K) / H * r.height }; }
    function toWorld(cx, cy) { const r = canvas.getBoundingClientRect(); const X = (cx - r.left) / r.width * W, Y = (cy - r.top) / r.height * H; return { x: (X + CX) / K, y: (Y + CY) / K }; }

    // ---- effects from the controller (same meanings as engine/world.js)
    function spawn(o) { parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, type: "dust", c: "#d8c8a8", s: 1, ...o }); if (parts.length > 400) parts.shift(); }
    function fx(kind, d = {}) {
      const x = d.x ?? pc.x, y = d.y ?? pc.y;
      switch (kind) {
        case "dust": for (let i = 0; i < (d.n ?? 3); i++) spawn({ x: x + rnd(-5, 5), y: y + rnd(-2, 2), z: rnd(0, 2), vx: rnd(-22, 22), vy: rnd(-6, 6), vz: rnd(5, 18), life: rnd(0.3, 0.5), type: "dust", s: rnd(1, 2.2) }); break;
        case "hit": {
          for (let i = 0; i < 5 + (d.pow ?? 1) * 3; i++) spawn({ x: d.x, y: d.y, z: d.z, vx: rnd(-45, 45) - (d.dir?.[0] ?? 0) * 25, vy: rnd(-18, 18), vz: rnd(10, 55), life: rnd(0.4, 0.75), type: "straw", c: pick(["#e6cb86", "#d8b878", "#f2dc9a"]), grav: 300 });
          spawn({ x: d.x, y: d.y, z: d.z, life: 0.16, type: "spark", s: d.pow ?? 1 });
          if (d.word) spawn({ x: d.x, y: d.y, z: (d.z ?? 0) + 14, vz: 22, life: 0.8, type: "word", text: d.word, c: d.fin ? "#ffb35c" : "#fff1a8", s: 1 });
          shake = Math.max(shake, (d.shake ?? 1) * 0.8);
          if (d.combo > 1) combo = { n: d.combo, t: 1.4 };
          break;
        }
        case "shake": shake = Math.max(shake, (d.k ?? 1) * 0.8); break;
        case "ring": spawn({ x, y, life: 0.35, type: "ringG" }); break;
        case "sweat": for (let i = 0; i < (d.n ?? 2); i++) spawn({ x: x + rnd(-6, 6), y, z: pc.z + (pc.ground ?? 0) + rnd(26, 34), vx: rnd(-30, 30), vz: rnd(15, 40), life: 0.6, type: "drop", c: "#9fdcff", grav: 300 }); break;
        case "sparkle": for (let i = 0; i < (d.n ?? 3); i++) spawn({ x: x + rnd(-12, 12), y, z: pc.z + (pc.ground ?? 0) + rnd(14, 36), vz: 8, life: 0.6, type: "sparkle", c: "#fff1a8" }); break;
        case "notes": for (let i = 0; i < (d.n ?? 1); i++) spawn({ x: x + rnd(-6, 8), y, z: pc.z + (pc.ground ?? 0) + 36, vz: 14, vx: rnd(-8, 8), life: 1.3, type: "note", c: pick(["#fff1a8", "#c3b4ff", "#9fdcff"]) }); break;
        case "song": for (let i = 0; i < 3; i++) setTimeout(() => fx("notes", {}), i * 400); break;
        case "speck": { const w = pc.dir.includes("W") ? -1 : 1; spawn({ x: x + w * 4, y, z: pc.z + (pc.ground ?? 0) + 18, vx: w * 70, vz: 40, life: 0.8, type: "speck", c: "#9ad46a", grav: 300 }); break; }
        case "word": spawn({ x, y, z: pc.z + (pc.ground ?? 0) + 46, vz: 18, life: 0.8, type: "word", text: d.text, c: "#ffffff", s: 1 }); break;
        case "locked": spawn({ x, y, z: pc.z + (pc.ground ?? 0) + 46, vz: 18, life: 0.9, type: "word", text: `${d.what ?? "That"}: later!`, c: "#c3b4ff", s: 1 }); break;
        case "leaves": for (let i = 0; i < (d.n ?? 8); i++) spawn({ x: x + rnd(-22, 22), y: y + rnd(-3, 3), z: (d.z ?? 60) + rnd(-15, 15), vx: rnd(-12, 12), vz: rnd(-4, 6), life: rnd(1.4, 2.4), type: "leaf", c: pick(V.Seasons?.shakeColors?.() ?? (d.kind === "pear" ? ["#8cc860", "#6fb050", "#c8d870"] : ["#7cc06a", "#58a84a", "#a8d070"])), sway: rnd(0, 6), fall: rnd(14, 22) }); break;
        default: break;
      }
    }
    function tickParts(dt) {
      for (const p of parts) {
        p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.grav) { p.vz -= p.grav * dt; if (p.z < 0) { p.z = 0; p.vz = 0; p.vx *= 0.4; p.vy *= 0.4; } }
        if (p.type === "dust") { p.vx *= 0.9; p.vy *= 0.9; p.vz *= 0.9; }
        if (p.type === "leaf") { p.z = Math.max(0, p.z - p.fall * dt); p.vx = Math.sin(p.t * 3 + p.sway) * 14; if (p.z <= 0) p.vx = 0; }
      }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
    }
    function px(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(R(x), R(y), w, h); }
    function drawPart(c, p) {
      const k = 1 - p.t / p.life, x = sx(p.x), y = sy(p.y) - R(p.z * K);
      switch (p.type) {
        case "dust": { const r = R(p.s * 0.8 + (1 - k) * 1.5); c.globalAlpha = k * 0.8; px(c, x - r, y - r + 1, r * 2, r * 2 - 1, "#d8c8a8"); c.globalAlpha = 1; break; }
        case "straw": px(c, x, y, 2, 1, p.c); px(c, x + 1, y - 1, 1, 1, p.c); break;
        case "spark": { const r = R(3 + (1 - k) * 4 * (p.s || 1)); c.fillStyle = "#fff1a8"; for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4; c.fillRect(x + R(Math.cos(ang) * r), y + R(Math.sin(ang) * r), 1, 1); } px(c, x - 1, y - 2, 3, 5, "#ffb347"); px(c, x - 2, y - 1, 5, 3, "#ffb347"); px(c, x, y, 1, 1, "#ffffff"); break; }
        case "ringG": { const rx = R(4 + (1 - k) * 14); c.strokeStyle = "#f2e6c8"; c.globalAlpha = k; c.lineWidth = 1; c.beginPath(); c.ellipse(x + 0.5, y + 0.5, rx, rx * 0.42, 0, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; break; }
        case "drop": px(c, x, y, 1, 2, p.c); break;
        case "speck": px(c, x, y, 1, 1, p.c); break;
        case "sparkle": c.globalAlpha = k; px(c, x, y - 1, 1, 3, p.c); px(c, x - 1, y, 3, 1, p.c); px(c, x, y, 1, 1, "#ffffff"); c.globalAlpha = 1; break;
        case "note": c.globalAlpha = Math.min(1, k * 2); px(c, x, y, 1, 3, p.c); px(c, x - 1, y + 2, 2, 2, p.c); px(c, x + 1, y, 1, 1, p.c); c.globalAlpha = 1; break;
        case "steam": c.globalAlpha = k * 0.8; px(c, x - 1, y - 1, 2, 2, p.c); c.globalAlpha = 1; break;
        case "zzz": { c.globalAlpha = Math.min(1, k * 2); const s = p.t > p.life * 0.5 ? 2 : 1; c.fillStyle = p.c; c.fillRect(x, y, 3 * s, 1); c.fillRect(x + 2 * s, y + 1, 1, s); c.fillRect(x + s, y + s + 1, 1, 1); c.fillRect(x, y + 2 * s + 1, 3 * s, 1); c.globalAlpha = 1; break; }
        case "word": { c.globalAlpha = Math.min(1, k * 2.2); const tw = V.textW(p.text, 1), q = V.Labels ? V.Labels.clear(p, Math.round(x - tw / 2), Math.round(y), tw, 6) : { x: x - tw / 2, y }; V.pixelText(c, p.text, q.x, q.y, p.c, 1); c.globalAlpha = 1; break; }
        case "leaf": { const f = Math.sin(p.t * 8 + p.sway) > 0; px(c, x, y, f ? 2 : 1, 1, p.c); if (!f) px(c, x, y + 1, 1, 1, p.c); break; }
        default: break;
      }
    }
    // the village's own particles (smoke, hearts, Z's, notes…) are in world units; heights scale by K
    const scaledPart = (p) => ({ ...p, z: p.z * K, px: K });   // (px: a particle that has a size, like the big smoke rings, scales with the view)

    // ---- Pip
    function pipLook() {
      const f = pc.frame(), an = Pip.Anims.get(f.anim);
      const prog = Pip.Anims.progress ? Pip.Anims.progress(f.anim, pc.fi, pc.at) : (() => { const fr = an?.frames ?? []; let s = 0, T = 0; fr.forEach((q, i) => { if (i < pc.fi) s += q.d; T += q.d; }); return Math.min(1, (s + (pc.at ?? 0)) / (T || 1)); })();
      return { f, an, prog };
    }
    function pipFaceName(f, oldAnim) {
      const o = f.over ?? {}, base = o.face ?? Pip.Anims.get(f.anim)?.frames?.[pc.fi]?.p?.face;
      const mood = pc.mood !== "neutral" ? pc.mood : (FACE_MOOD[o.face] ?? (pc.exhausted || pc.stam < pc.stats.lowStamina ? "tired" : "neutral"));
      const blink = o.eyes === "blink";
      const talking = typeof o.mouth === "string" && o.mouth.startsWith("talk");
      void base;
      return A2.faceFor(oldAnim, 0, mood, blink, talking);
    }
    const pipPose = { name: "idle", dir: "down", i: 0 };   // (the drawing just picked: where his hand is, for what he holds: held.js)
    let holdBob = 0;   // a tiny lift in the middle of a long held pose (an eased in-between on the holds)
    function pipSprite() {
      holdBob = 0;
      const { f, prog } = pipLook();
      let name = MAP[f.anim] ?? (A2.POSES[f.anim] ? f.anim : null) ?? ((m) => (m ? MAP[m] ?? (A2.POSES[m] ? m : null) : null))(Pip.Anims.get(f.anim)?.map2d) ?? "idle";   // (C17: an action's map2d)   // (an anim with a same-named old-style drawing needs no entry: gifts.js)
      if ((name === "eatFruit" || name === "wormBite" || name === "wormGiveBack") && ((pc.eating === "pear" || pc.eating?.kind === "pear") || f.over?.prop?.kind === "pear" || Pip.Anims.get(f.anim)?.frames?.[pc.fi]?.p?.prop?.kind === "pear")) name = name === "eatFruit" ? "eatFruitPear" : name + "Pear";
      // Mom's rounds: a glass of what (pip-art's drink_<kind>), a snack piece from her plate (eatFruit_<piece>)
      if (name === "drink") name = A2.POSES["drink_" + (pc.drink?.kind ?? "milk")] ? "drink_" + (pc.drink?.kind ?? "milk") : "drink_milk";
      else if (name === "eatFruit" && typeof pc.eating === "string" && A2.POSES["eatFruit_" + pc.eating]) name = "eatFruit_" + pc.eating;
      let i;
      if (f.anim === "jumpStart") { name = "jump"; i = 0; }
      else if (f.anim === "air") { name = "jump"; i = pc.vz > 45 ? 1 : pc.vz > -30 ? 2 : 3; }
      else if (f.anim === "land") { name = "jump"; i = prog < 0.5 ? 4 : 5; }
      else if (f.anim === "bowDraw") i = clamp(pc.fi, 0, 4);          // the draw is not time-based: one frame per stage
      else { const n = A2.frameCount(name); let T = 0; for (let k = 0; k < n; k++) T += A2.durOf(name, k); let acc = 0; i = n - 1; for (let k = 0; k < n; k++) { acc += A2.durOf(name, k); if (prog * T < acc) { i = k; break; } } const d0 = A2.durOf(name, i); holdBob = d0 >= 300 && QUIRKY.test(f.anim) && (prog * T - (acc - d0)) / d0 > 0.35 && (prog * T - (acc - d0)) / d0 < 0.75 ? 1 : 0; }   // the old frames, timed like the shared anim
      { const m2 = Pip.Anims.get(f.anim)?.map2dFrames?.[pc.fi]; if (m2 && A2.POSES[m2[0]]) { name = m2[0]; i = Math.max(0, Math.min(m2[1] ?? 0, A2.frameCount(name) - 1)); } }   // (C17: a frame's own 2D pick)
      // (Dawnbringer's third hit spins him round: the shared frames say how far, p.spin)
      const fp = Pip.Anims.get(f.anim)?.frames?.[pc.fi]?.p, spin = fp?.spin > 0 && fp.spin < 1 ? fp.spin : 0;
      const dir = VIEW8[spin ? L8[(L8.indexOf(pc.dir) + Math.round(spin * 8)) % 8] : pc.dir] ?? "down";
      const face0 = A2.faceFor(name, i, pc.mood !== "neutral" ? pc.mood : FACE_MOOD[f.over?.face] ?? (pc.exhausted || pc.stam < pc.stats.lowStamina ? "tired" : "neutral"), f.over?.eyes === "blink", typeof f.over?.mouth === "string" && f.over.mouth.startsWith("talk"));
      const face = V.Gum ? V.Gum.face2d(face0, f.over) : face0;   // (chewing bubblegum: gum.js)
      const wmode = f.over?.weapon ? (f.over.weapon.at === "back" ? "back" : "hand") : (pc.weapon ? "hand" : "");
      let wmode2 = name === "banjoDance" && wmode ? "back" : wmode;   // (dancing: the club stays slung on his back)
      const extra = {}; if (f.over?.eyes === "blink" && !LYING.has(f.anim)) extra.hyB = 1;   // the blink overshoot: a tiny dip of the head as the eyes shut
      const pm = follow({ x: pc.x, dir: pc.dir }, "pip", lastDt); if (pm.tilt && !LYING.has(f.anim)) extra.tilt = pm.tilt;
      { const bl = game.arms ? game.arms.bowLook(f.anim) : game.bow?.equipped && !["bowDraw", "bowHold", "bowShoot"].includes(f.anim) ? "back" : ""; if (bl === "back") extra.bowBack = 1; else if (bl === "hand") extra.bowHand = 1; }   // (the bow out in his hand, or slung: arms.js)
      const wr = game.wardrobe; if (wr) { const w0 = {}, wl = wr.list(pc.trying); for (const [slot, kind] of Object.entries(wl)) { const id = V.Wardrobe.ITEMS[kind]?.art2d; if (id) w0[slot] = id; } const w = V.Equip?.wear2d?.(wl, w0) ?? w0; if (Object.keys(w).length) { extra.wear = w; if (w.neck) extra.sway = Math.round(Math.sin(t * 2.2) * (pc.state === "run" ? 1.6 : 0.8)); } }
      if (f.anim === "celebrate") extra.item = pc.crafted === "bundle" ? "bundle" : "bow";
      if (pc.weapon?.data && wmode2) extra.weapon = pc.weapon.kind;   // (a weapon from data: its own 2D, creator C12)
      // (gear wave G3: a bow, crossbow or sling from data in its own colours and shape; a javelin or the slingshot drawn as
      // itself in his hand while he aims and carries it, on his back when it's slung: shared/village-ranged.js)
      { const lk = game.ranged?.look2d?.(); if (lk && (extra.bowHand || extra.bowBack || /^bow(Draw|Hold|Shoot)$/.test(f.anim))) extra.bow2d = lk;
        const sp = game.ranged?.spec?.() ?? (game.arms?.hand ? null : game.ranged?.specOf?.(game.arms?.back));
        if (sp?.inHand) { const aiming = /^bow(Draw|Hold|Shoot)$/.test(f.anim), out = extra.bowHand || aiming, slung = extra.bowBack; delete extra.bowHand; delete extra.bowBack; if (aiming) extra.noBow = 1; if (out || slung) { extra.weapon = sp.kind3d; wmode2 = out ? "hand" : "back"; } if (aiming) { extra.wa = dir === "down" ? 80 : dir === "up" ? -90 : -6; extra.wl = dir === "down" || dir === "up" ? 5 : 9; } } }
      if (pc.weapon?.kind === "sword" && wmode2) { extra.weapon = "sword"; const gl = fp?.weapon?.glow ?? 0; if (gl > 0.15) extra.glow = gl > 0.5 ? 1 : 0.3; }
      pipPose.name = name; pipPose.dir = dir; pipPose.i = i;
      { const x2 = V.Actions?.pip2d?.(f.anim, pc.fi, spin ? L8[(L8.indexOf(pc.dir) + Math.round(spin * 8)) % 8] : pc.dir, game); if (x2) return x2; }   // (creator C13: an action's own 2D frame, drawn or derived from its rig frame)
      return A2.getFrameX(name, dir, i, face, wmode2, extra);
    }
    // draw a sprite squashed or stretched about its feet (sx > 1 wider, sy > 1 taller); whole pixels, so it stays crisp
    function drawJuiced(c, img, X, Y, ax, ay, k) {
      if (!k || (Math.abs(k[0] - 1) < 0.02 && Math.abs(k[1] - 1) < 0.02)) { c.drawImage(img, X, Y); return; }
      const w = Math.max(1, R(img.width * k[0])), h = Math.max(1, R(img.height * k[1]));
      c.drawImage(img, X + ax - R(ax * w / img.width), Y + ay - R(ay * h / img.height), w, h);
    }
    const easeOut = (x) => 1 - (1 - x) * (1 - x);
    // Pip: the shared anim's progress decides the squash (the same moments as the 3D juice pass)
    const QUIRKY = /^(i_|f_|e_)|^(pat|rub|eatLeg|flex|eatPie|eatFruit|drink|pocket|throwAway|craft|celebrate|tryOn|hop|shy|proud|laugh|wave|scratch|scratchQ|whistle|lookAround|sitDown|standUp|pickUp|putDown)$/;
    function pipJuice() {
      const { f, prog } = pipLook(), a = f.anim;
      if (a === "jumpStart") return [1 + 0.12 * Math.sin(prog * Math.PI), 1 - 0.12 * Math.sin(prog * Math.PI)];
      if (a === "air") return pc.vz > 40 ? [0.93, 1.08] : pc.vz < -60 ? [0.97, 1.04] : [1, 1];
      if (a === "land") { const q = 1 - prog; return [1 + 0.14 * q, 1 - 0.14 * q]; }
      if (!QUIRKY.test(a)) return null;
      if (prog < 0.08) { const q = easeOut(prog / 0.08); return [1 + 0.08 * q, 1 - 0.08 * q]; }                         // anticipation squash
      if (prog < 0.18) { const q = (prog - 0.08) / 0.1; return [1 + 0.08 - 0.12 * q, 1 - 0.08 + 0.13 * q]; }            // spring up
      if (prog > 0.9) { const q = (prog - 0.9) / 0.1; const b = Math.sin(q * Math.PI); return [1 + 0.06 * b, 1 - 0.06 * b]; }   // settle bounce
      return [1, 1];
    }
    // a pale streak in front of him on the fast part of a swing or a punch
    function pipSmear(c, X, Y) {
      const { f, prog } = pipLook(), a = f.anim;
      if (!/^(jab|cross|kick|wjab|wcross|runAtk|airPunch|airKick|flyKick|c_swing|c_back|c_smash|wc_swing|wc_back|rc_swing|ac_swing|i_shadow)$/.test(a) || prog < 0.2 || prog > 0.55) return;
      const d = VIEW8[pc.dir], dx = d === "right" ? 1 : d === "left" ? -1 : 0, dy = d === "down" ? 1 : d === "up" ? -1 : 0, hy = /kick/i.test(a) ? 22 : 15;
      c.globalAlpha = 0.55 * (1 - (prog - 0.2) / 0.35); c.fillStyle = "#fff6dc";
      for (let i = 0; i < 5; i++) c.fillRect(X + 16 + dx * (6 + i) - (dx ? 0 : 2 - i), Y + hy + dy * 3 - (dx ? R(Math.sin(i * 0.8) * 2) : 0), 1, 1);
      c.globalAlpha = 1;
    }
    // where this style's drawn sword tip is on the canvas (for the light at its tip as he lifts it to the sky)
    function pipSwordTip() {
      if (pc.anim !== "swordRaise" || !A2.swordTip) return null;
      const { prog } = pipLook(), n = A2.frameCount("swordRaise"); let T = 0; for (let k = 0; k < n; k++) T += A2.durOf("swordRaise", k);
      let acc = 0, i = n - 1; for (let k = 0; k < n; k++) { acc += A2.durOf("swordRaise", k); if (prog * T < acc) { i = k; break; } }
      const q = A2.swordTip("swordRaise", "front", i); if (!q) return null;
      return [sx(pc.x) - 16 + q.x, sy(pc.y) - R((pc.z + (pc.ground ?? 0)) * K) - 29 + q.y];
    }
    function drawPip(c) {
      const img = pipSprite(); if (!img) return;
      const pt = img.padTop || 0;   // (rows added on top of the drawing, e.g. the sword raised high over his head: art2d/pip-art.js hemanOver)
      game.after?.note?.("2d", "pip", img, 16, 29 + pt + holdBob);   // (for the reflections in the puddles: aftermath.js)
      const X = sx(pc.x) - 16, Y = sy(pc.y) - R((pc.z + (pc.ground ?? 0)) * K) - 29 - holdBob + (vil.pipInRocker ? rockDY(V.rockStep(vil.chair2?.rock), "mom") : 0);   // (in Mom's rocker: with its seat)
      // a carried thing at his hands (behind him when he faces away)
      if (pc.carrying && pc.dir === "N") drawCarried(c, X, Y);
      V.Held?.paint2d?.(game, c, X, Y, pipPose, small, A2, 0);   // (what he holds: behind him when he faces away)
      drawJuiced(c, img, X - (img.padLeft || 0), Y - pt, 16 + (img.padLeft || 0), 29 + pt, pipJuice());   // (padLeft: a wider frame, creator C13)
      V.Held?.paint2d?.(game, c, X, Y, pipPose, small, A2, 1);
      pipSmear(c, X, Y);
      if (pc.carrying && pc.dir !== "N") drawCarried(c, X, Y);
      if (pc.gum) V.Gum?.draw2d(c, X, Y - pt, img);   // (a bubblegum bubble at his lips: gum.js)
    }
    // the family and the animals: a squash when an action starts, a spring and a settle, and a bouncy rhythm on the lively acts
    const BOUNCY = { clap: 9, cheer: 9, love: 6, bark: 10, hop: 7, overjoyed: 10, laugh: 9, chuckle: 7, proud: 4.4, tag: 10, catch: 6, pounce: 6, startle: 8, carryYarn: 8, patted: 6, belly: 8, meow: 3, purr: 3, tumble: 8, bat: 7, call: 5, sheepish: 1.5, totter: 9 };
    const motion = new Map();
    function follow(n, id, dt) {
      let m = motion.get(id); if (!m) { m = { x: n.x, dir: n.dir, tiltT: 9, tiltS: 0, trail: 0 }; motion.set(id, m); }
      const vx = dt > 0 ? (n.x - m.x) / dt : 0; m.x = n.x;
      m.trail += (Math.max(-2, Math.min(2, -vx / 18)) - m.trail) * Math.min(1, dt * 6);
      if (n.dir !== m.dir) { const L8 = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"]; const d = (L8.indexOf(n.dir) - L8.indexOf(m.dir) + 8) % 8; m.tiltS = d === 0 ? 0 : d <= 4 ? 1 : -1; m.tiltT = 0; m.dir = n.dir; }
      m.tiltT += dt;
      // the overshoot: out a pixel past the new facing, back over ~0.25 s
      const tilt = m.tiltT < 0.12 ? m.tiltS : m.tiltT < 0.26 ? -Math.round(m.tiltS * 0.5) : 0;
      return { tilt: /W/.test(n.dir) ? -tilt : tilt, trail: m.trail };
    }
    // the leg phase from the distance walked (one cycle per stride, as long as the gait's stride), for when the shared
    // core has no n.gait yet; it only ever moves forward with real motion, so the legs never slide
    const gaitMem = new Map();
    function gaitFallback(n) {
      let m = gaitMem.get(n.id); if (!m) { m = { x: n.x, y: n.y, p: 0 }; gaitMem.set(n.id, m); }
      const d = Math.hypot(n.x - m.x, (n.y - m.y)); m.x = n.x; m.y = n.y;
      const S = root.Quad?.SPEC[n.id === "biscuit" ? "dog" : n.id], P = S ? root.Quad.pose(n, S) : null, G2 = P?.gait ? root.Quad.GAITS[P.gait] : null;
      if (G2 && d < 12) m.p = (m.p + d / (S.strides[P.gait] ?? 14)) % 1;      // the shared strides (world px per cycle)
      else if (!S && n.act === "walk" && d < 12) m.p = (m.p + d / (n.id === "mom" ? 26 : 20)) % 1;    // a person's stride, in world px
      return m.p;
    }
    const L8 = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"], turnMem = new Map();
    function shownDir(n, dt) {
      let m = turnMem.get(n.id); if (!m || m.reset) { m = { dir: n.dir ?? "S", t: 0 }; turnMem.set(n.id, m); }
      if (n.dir === m.dir || !n.dir) { m.t = 0; return m.dir; }
      m.t += dt;
      if (m.t >= 0.07) { m.t = 0; const a = L8.indexOf(m.dir), b = L8.indexOf(n.dir), d = (b - a + 8) % 8; m.dir = L8[(a + (d <= 4 ? 1 : 7)) % 8]; }
      return m.dir;
    }
    let lastDt = 0;
    function npcJuice(n) {
      const t2 = n.actT ?? 0;
      if (n.seated && !["overjoyed", "laugh", "chuckle", "love", "startle"].includes(n.act)) return null;
      if (t2 < 0.1) { const q = easeOut(t2 / 0.1); return [1 + 0.07 * q, 1 - 0.07 * q]; }
      if (t2 < 0.24) { const q = (t2 - 0.1) / 0.14; const b = Math.sin(q * Math.PI); return [1 + 0.07 * (1 - q) - 0.05 * b, 1 - 0.07 * (1 - q) + 0.06 * b]; }
      if (n.actDur && n.k > 0.88) { const b = Math.sin((n.k - 0.88) / 0.12 * Math.PI); return [1 + 0.05 * b, 1 - 0.05 * b]; }
      const f = BOUNCY[n.act]; if (f) { const b = Math.sin(t2 * f); return [1 + 0.04 * Math.max(0, -b), 1 + 0.04 * Math.max(0, b) - 0.04 * Math.max(0, -b)]; }
      return null;
    }
    // little smears on the fast swipes: a cat's swat or bat, GrandPip's shadow-punches when he cheers
    function npcSmear(c, n, X, Y) {
      const fast = (n.act === "swat" || n.act === "bat") ? 12 : n.act === "cheer" ? 9 : 0; if (!fast) return;
      const ph = (n.actT * fast) % (Math.PI * 2); if (ph > 1.2) return;
      const dx = /W/.test(n.dir) ? -1 : 1, big = n.act === "cheer";
      c.globalAlpha = 0.5 * (1 - ph / 1.2); c.fillStyle = "#fff6dc";
      for (let i = 0; i < (big ? 4 : 3); i++) c.fillRect(X + dx * (big ? 6 + i : 5 + i), Y - (big ? 22 : 6) + R(Math.sin(i) * 1.5), 1, 1);
      c.globalAlpha = 1;
    }
    // Biscuit right inside his dog house (n.den "in"): seen only through its arched doorway, in its shade (as render3d's
    // drawInDen). The clip is exactly the doorway's pixels as env-art paints it (the 3D-px painter ×K, floored, 1px margin)
    const denC = document.createElement("canvas"), denX = denC.getContext("2d");
    function drawInDen(c, f, n) {
      const D = vil.L.dogHouse, fk = (v) => Math.floor(v * K + 1e-6), X0 = sx(D.x) - fk(25), Y0 = sy(D.front) - fk(42), r = D.door.w / 2, h = D.door.h;
      denC.width = f.c.width; denC.height = f.c.height; denX.drawImage(f.c, 0, 0);
      denX.globalCompositeOperation = "source-atop"; denX.fillStyle = "rgba(26,14,22,0.5)"; denX.fillRect(0, 0, denC.width, denC.height); denX.globalCompositeOperation = "source-over";
      c.save(); c.beginPath();
      for (let j = 0; j < h; j++) { const z = j + 0.5, hw = z < h - r ? r : Math.sqrt(Math.max(0, r * r - (z - (h - r)) ** 2)), a = 25 + Math.ceil(-0.5 - hw), b = 25 + Math.floor(hw - 0.5), y3 = 42 - j; if (b >= a) c.rect(X0 + fk(a), Y0 + fk(y3), fk(b + 1) - fk(a), Math.max(1, fk(y3 + 1) - fk(y3))); }
      c.clip(); c.drawImage(denC, sx(n.x) - f.ax, sy(n.y) - R(n.z * K) - f.ay); c.restore();
    }
    function drawCarried(c, X, Y) {
      const sp = small(root.Pip?.Props?.key?.(pc.carrying) ?? pc.carrying.kind); if (!sp) return;
      const side = VIEW8[pc.dir] === "right" ? 1 : VIEW8[pc.dir] === "left" ? -1 : 0;
      c.drawImage(sp.c, X + 16 - R(sp.w / 2) + side * 5, Y + 16 - R(sp.h / 2));
    }
    // in bed: the long side of the bed to us, Pip on his back with his head on the pillow; the quilt follows p.cover
    function drawInBed(c, bed) {
      const { f, prog } = pipLook(), fr = Pip.Anims.get(f.anim)?.frames?.[pc.fi]?.p ?? {};
      const cover = fr.cover ?? (f.anim === "lieIdle" || f.anim === "lieSleep" ? 1 : f.anim === "getUp" ? 1 - prog : prog);
      const X = sx(bed.x), Y = sy(bed.y);
      // climbing in (early lieDown) and hopping out (late getUp): sitting on the edge of the bed
      if ((f.anim === "lieDown" && prog < 0.25) || (f.anim === "getUp" && prog > 0.75)) {
        env.drawBed(c, X, Y, t, false);
        const img = A2.getFrame(f.anim === "lieDown" ? "sitDown" : "e_tired", "down", f.anim === "lieDown" ? 2 : clamp(Math.floor((prog - 0.75) * 4 * 10), 0, 9), f.anim === "lieDown" ? "happy" : "yawn", false);
        if (img) c.drawImage(img, sx(pc.x) - 16, sy(pc.y) - 29 - 4);
        return;
      }
      env.drawBed(c, X, Y, t, true);
      const arms = f.anim === "lieDown" && prog > 0.45 ? "pull" : f.anim === "getUp" && prog < 0.4 ? "up" : "side";
      const face = f.anim === "lieSleep" ? "sleep" : f.anim === "getUp" ? (prog < 0.25 ? "blink" : "yawn") : f.over?.eyes === "blink" ? "blink" : f.anim === "lieDown" && prog > 0.85 ? "happy" : "happy";
      const br = (f.anim === "lieSleep" || f.anim === "lieIdle") && pc.fi % 4 >= 2;
      const img = A2.drawLyingPipH(face, clamp(cover, 0, 1), arms, br);
      c.drawImage(img, X - 13, Y - 15 - 3);
    }

    // ---- the HUD (HP, stamina; a golden stamina bar during a sugar rush, with the pie and its countdown)
    const hud = { ghost: {}, gT: {} };
    const ICONS = { heart: [".rr.rr.", "rwrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."], bolt: ["...yy..", "..yy...", ".yyyyy.", "...yy..", "..yy...", ".yy...."], drop: ["..b...", ".bbb..", "bbbbb.", "bwbbb.", ".bbb.."] };
    function drawHud(dt) {
      // compact: two thin bars with their icons (the 2D canvas is small, so no numbers), the pie buff and its countdown
      const bars = [{ id: "hp", v: pc.hp, m: pc.stats.hpMax, col: "#e0483d", icon: "heart" }, { id: "st", v: pc.stam, m: pc.stats.staminaMax, col: game.sugar > 0 ? (Math.floor(t * 8) % 2 ? "#ffd84a" : "#ffeea0") : pc.exhausted ? (Math.floor(t * 6) % 2 ? "#ef6f5e" : "#9c2f4a") : pc.stam < pc.stats.lowStamina ? "#f2b443" : "#7fc8a9", icon: "bolt" }];
      if (game.manaOn?.()) bars.push({ id: "mp", v: pc.mp ?? 0, m: pc.stats.mpMax, col: "#7cb8ff", icon: "drop" });   // (mana: in dev mode, or once it's used: devconsole.js)
      const w0 = 34 + (game.sugar > 0 ? 16 : 0), hb = bars.length * 6 + 3;
      ctx.fillStyle = "rgba(17,22,27,.78)"; ctx.fillRect(2, 2, w0, hb); ctx.fillStyle = OUT; ctx.fillRect(2, 2, w0, 1); ctx.fillRect(2, hb + 1, w0, 1);
      let y = 4;
      for (const b of bars) {
        const f = clamp(b.v / b.m, 0, 1);
        if (hud.ghost[b.id] == null || f > hud.ghost[b.id]) hud.ghost[b.id] = f;
        if (f < hud.ghost[b.id]) { hud.gT[b.id] = (hud.gT[b.id] ?? 0) + dt; if (hud.gT[b.id] > 0.45) hud.ghost[b.id] = Math.max(f, hud.ghost[b.id] - dt * 0.6); } else hud.gT[b.id] = 0;
        ICONS[b.icon].forEach((row, j) => j < 5 && [...row].forEach((ch, i) => { if (ch === "." || i > 5) return; ctx.fillStyle = ch === "w" ? "#fff" : b.icon === "bolt" ? "#f2d65a" : b.icon === "drop" ? "#7cb8ff" : "#e0483d"; ctx.fillRect(4 + i, y + j - 1, 1, 1); }));
        const bx = 11, bw = 22;
        ctx.fillStyle = OUT; ctx.fillRect(bx - 1, y - 1, bw + 2, 5); ctx.fillStyle = "#3a2a34"; ctx.fillRect(bx, y, bw, 3);
        ctx.fillStyle = "#ffffff70"; ctx.fillRect(bx, y, R(bw * hud.ghost[b.id]), 3);
        ctx.fillStyle = b.col; ctx.fillRect(bx, y, R(bw * f), 3); ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(bx, y, R(bw * f), 1);
        if (b.id === "st" && game.sugar > 0) {
          const ix = bx + bw + 3; ctx.fillStyle = "#e8b060"; ctx.fillRect(ix, y - 1, 4, 1); ctx.fillStyle = "#c63a52"; ctx.fillRect(ix, y, 4, 2); ctx.fillStyle = "#b97c3a"; ctx.fillRect(ix, y + 2, 4, 1);
          V.pixelText(ctx, String(Math.ceil(game.sugar)), ix + 6, y - 1, "#ffd84a", 1, null);
        }
        y += 6;
      }
      if (combo && combo.n > 1) { const s = combo.n + " hits"; V.pixelText(ctx, s, W - V.textW(s, 1) - 4, 4, "#ffd27a", 1); combo.t -= dt; if (combo.t <= 0) combo = null; }
    }

    // ---- one frame
    let lastT = null;
    // ---- indoors (shared/village-house.js): the floor Pip is on instead of the yard, as the 3D style draws it (the
    // shared painter shared/village-house-draw.js puts every piece in the same place ×K), the same sprites for the family
    function drawIndoors(dt) {
      const Bi = V.HouseDraw.bounds(game);
      camX = R(pc.x); camY = R(pc.y);
      { const sc = V.SceneFx?.camAt(game, camX, camY); if (sc) { camX = sc.x; camY = sc.y; } }   // (a cutscene's camera: pans, follows, framing; null = on Pip as always: shared/village-scene-fx.js)
      { const top = Bi.y0 + H3 * 0.56, bottom = Bi.y1 - H3 * 0.44, left = Bi.x0 + W3 / 2, right = Bi.x1 - W3 / 2;
        camX = left > right ? R((Bi.x0 + Bi.x1) / 2) : R(Math.max(left, Math.min(right, camX)));
        camY = top > bottom ? R((Bi.y0 + Bi.y1) / 2) : R(Math.max(top, Math.min(bottom, camY))); }
      { const cc = V.HouseDraw.cam?.(game, camX, camY); if (cc) { camX = cc.x; camY = cc.y; } }   // (eased across a floor change on the stairs)
      CX = R(camX * K) - Math.floor(W / 2); CY = R(camY * K) - Math.floor(H * 0.56);
      tickParts(dt);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#120e18"; ctx.fillRect(-4, -4, W + 8, H + 8);
      const c = lctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(-4, -4, W + 8, H + 8);
      const shadow = (x, y, w, g = c) => { g.fillStyle = "rgba(20,20,30,.28)"; g.beginPath(); g.ellipse(sx(x), sy(y), w, Math.max(1.5, w * 0.38), 0, 0, Math.PI * 2); g.fill(); };
      const beat = vil.groove?.amt ? vil.groove.beat : (game.audio?.song?.beat?.() ?? -1);
      V.HouseDraw.draw({ style: "2d", ctx: c, k: K, sx, sy, game,
        // (G: another canvas to draw them on — someone partly hidden is drawn on their own, for their silhouette)
        drawFamily: (n, G = c) => {
          const cat = n.id === "patches" || n.id === "soot", quad = cat || n.id === "biscuit";
          if (beat >= 0) n._beat = beat; if (n.id === "mom") { n._knit = vil.knit?.progress ?? 0; n._knitV = vil.knit?.variant ?? null; }
          n._rock = 0;
          if (!n.seated && !(n.z > 3)) shadow(n.x, n.y, cat ? 5 : n.id === "biscuit" ? 11 : 5, G);
          const fm = follow(n, n.id, lastDt); n._tilt = fm.tilt; n._trail = fm.trail;
          if (typeof n.gait !== "number") n._gaitFb = gaitFallback(n);
          const sd = n.look ?? shownDir(n, lastDt), nn = sd === n.dir && !n.look ? n : Object.assign(Object.create(n), { dir: sd, look: sd });
          const f = (quad && root.Quad ? Quad.frame(nn) : null) ?? (cat ? OldCat.frame(nn) : OldNPC.frame(nn)); if (!f) return;
          drawJuiced(G, f.c, sx(n.x) - f.ax, sy(n.y) - R((n.z ?? 0) * K) - f.ay, f.ax, f.ay, npcJuice(n));
          npcSmear(G, n, sx(n.x), sy(n.y) - R((n.z ?? 0) * K));
        },
        drawPip: (G = c) => { if (!["sitting", "sitDown"].includes(pc.state)) shadow(pc.x, pc.y, Math.max(3, 6 - pc.z * 0.05), G); drawPip(G); } });
      for (const p of vil.parts) V.Sky.drawParticle(c, scaledPart(p), sx, sy);
      for (const p of parts) drawPart(c, p);
      pipMoodFx(dt);
      const amb = game.house.ambient(), dark = 1 - Math.min(...amb), lights = V.HouseDraw.lights(game, sx, sy, K);
      c.setTransform(1, 0, 0, 1, 0, 0);
      lighting.apply(c, W, H, amb, lights);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0);
      if (dark > 0.15) for (const l of lights) if (l.flame) lighting.halo(ctx, l.x, l.y, l.halo?.r != null ? Math.max(2, Math.round(l.halo.r * K)) : 4, l.halo?.color ?? [255, 210, 130], (l.halo?.a != null ? l.halo.a * 1.2 : 0.3) * dark * l.k);   // (a light's own halo: PLAN §8.1)
      if (V.SwordFx) { const sp = pipSwordTip(); V.SwordFx.paint(ctx, (x, y, z) => [sx(x), sy(y) - z * K], K, game, W, H, sp); }
      drawHud(dt);
    }
    function draw(dt) {
      if (lastT != null && Math.abs((game.t ?? 0) - lastT) > 0.25) { motion.clear(); turnMem.clear(); gaitMem.clear(); }
      lastT = game.t ?? null;
      t = game.t ?? (t + dt); lastDt = dt; fit(); camera();
      V.Labels?.frame(game, W, H);   // (creator C39: the words keep clear of the speech bubbles: shared/village-labels.js)
      if (game.pc.inside && game.house && V.HouseDraw) { drawIndoors(dt); return; }   // (inside the cottage: shared/village-house.js)
      const st = vil.clock.st, wx = vil.weather?.st, clouds = wx ? wx.clouds : 0;
      shake = Math.max(0, shake - dt * 12);
      const ox = shake ? R(rnd(-shake, shake)) : 0, oy = shake ? R(rnd(-shake, shake)) : 0;
      // the dummy and the fruit trees wobble after a hit (the renderer ticks them, as engine/world.js does)
      for (const o of world.all()) if (o.kind === "dummy" || o.kind === "fruitTree" || o.kind === "bigTree") { V.Nav.spring(o, 80, 6, dt);   // (stable for a long dt: a test's fast-forward draws one picture in 12)
        if (o.flash > 0) o.flash -= dt; if (o.squish > 0) o.squish -= dt * 4; }
      tickParts(dt); env.tick();
      // the sky
      ctx.setTransform(1, 0, 0, 1, ox, oy);
      ctx.fillStyle = "#141638"; ctx.fillRect(-4, -4, W + 8, H + 8);
      const horizon = sy(BND.y0);
      if (horizon > 0) { sky.draw(ctx, W, H, horizon, t, camX * K, st); if (clouds > 0.3) { ctx.fillStyle = `rgba(120,126,142,${(clouds - 0.3) * 0.55})`; ctx.fillRect(0, 0, W, horizon + 2); } }
      // the world, on its own layer (the night's light falls on the world, not the sky)
      const c = lctx; c.setTransform(1, 0, 0, 1, ox, oy); c.clearRect(-4, -4, W + 8, H + 8);
      c.drawImage(env.ground, sxk(LK.bounds.x0), syk(LK.bounds.y0));
      env.drawGrass(c, sxk, syk, t);
      game.treasure?.drawGround?.(c, sx, sy, K, "2d");   // (dug holes, treasure.js)
      game.after?.drawGround?.(c, sx, sy, K, "2d");   // (the morning after the storm: puddles and their reflections, strewn leaves: aftermath.js)
      V.Terrain?.drawGround?.(c, sx, sy, K, "2d", t, LK);   // (C65: ripples on the map's ponds and creeks)
      const shadow = (x, y, w) => { c.fillStyle = "rgba(20,20,30,.28)"; c.beginPath(); c.ellipse(sx(x), sy(y), w, Math.max(1.5, w * 0.38), 0, 0, Math.PI * 2); c.fill(); };
      for (const p of parts) if (p.type === "dust" && p.z < 1) drawPart(c, p);
      const ents = env.entities(t, c, sxk, syk, {}).map((e) => ({ y: e.y / K, d: e.d, occ: e.occ }));
      // the back yard behind the cottage (L.backYard: the registry's yard pieces in the 2D style, as 3D)
      for (const b of vil.L.backYard ?? []) ents.push({ y: b.y, d: () => { const s = V.Interior?.get?.("2d", b.n, b.st, b.rot ?? "S"); if (s?.c) c.drawImage(s.c, sx(b.x) - s.ax, sy(b.y) - s.ay); } });
      const lying = pc.state === "lying" || pc.state === "lieDown" || pc.state === "getUp" || LYING.has(pc.anim);
      // the things in Pip's world
      for (const o of world.all()) {
        if (o.held && o.kind !== "bed" && o.kind !== "chair") continue;
        if (o.kind === "dummy") ents.push({ y: o.y, d: () => { shadow(o.x, o.y, 5); drawDummy(c, o); drawStuck(c, o); } });
        else if (o.kind === "club") ents.push({ y: o.y - 1, d: () => { shadow(o.x, o.y, 5); c.drawImage(clubC, sx(o.x) - 8, sy(o.y) - 8); } });
        else if (o.kind === "chair") ents.push({ y: pc.using === o ? pc.y - 0.5 : o.y, d: () => env.drawStool(c, sx(o.x), sy(o.y)) });
        else if (o.kind === "bed") ents.push({ y: o.y - 20, d: () => (pc.using === o && lying ? drawInBed(c, o) : env.drawBed(c, sx(o.x), sy(o.y), t, false)) });
        else if (o.kind === "fruitTree") ents.push({ y: o.y, occ: { id: o.id, kind: "fruitTree", x: o.x, y: o.y }, d: (g = c) => { env.drawFruitTree(g, sx(o.x), sy(o.y), o, t, treeView() === "fade" && fadeFor(o, 72, 104)); if (treeView() === "outline" && pipBehind(o, 72, 104)) ghostPip(g); drawStuck(g, o); } });
        else if (o.kind === "arrow" && o.stuckIn) ents.push({ y: o.y, d: () => arrowLine(c, sx(o.x), sy(o.y) - 1, o.vx ?? 1, (o.vy ?? 0) * 0.6 + (o.tilt ?? 0.4) * Math.hypot(o.vx ?? 1, o.vy ?? 0), 7, 1, o.col) });
        else if ((o.kind === "feather" || o.kind === "page") && (o.z ?? 0) > 0.3) ents.push({ y: o.y, d: () => { const sp = small(root.Pip?.Props?.key?.(o) ?? o.kind); shadow(o.x, o.y, 2); c.save(); c.translate(sx(o.x), sy(o.y) - R((o.z ?? 0) * K) - 2); c.rotate(R((o.rock ?? 0) * 3) / 6); c.drawImage(sp.c, -R(sp.w / 2), -2); c.restore(); } });
        else if (o.kind === "stick" && (o.falling || (o.z ?? 0) > 0.3)) ents.push({ y: o.y, d: () => { const sp = small("stick"); c.save(); c.translate(sx(o.x), sy(o.y) - R((o.z ?? 0) * K) - 2); c.rotate(o.ang ?? 0); c.drawImage(sp.c, -R(sp.w / 2), -2); c.restore(); } });
        else if (o.kind === "yarn") ents.push({ y: o.y, d: () => {
          const sp = small("yarn"), X = sx(o.x), Y = sy(o.y);
          if ((o.string ?? 0) > 0.05) { const n = R(o.string * 13); const lk = V.YarnBall?.lookOf("yarn"), sA = lk?.base ?? "#e9dcc0", sB = lk?.strand ?? "#a88e64"; for (let i = 0; i < n; i++) px(c, X - 3 - i, Y - 1 + R(Math.sin(i * 0.9 + (o.ox ?? 0)) * 1), 1, 1, i % 3 ? sA : sB); }
          shadow(o.x, o.y, 2); c.save(); c.translate(X, Y - 3); c.rotate(R((o.roll ?? 0) * 4) / 4); c.drawImage(sp.c, -R(sp.w / 2), -R(sp.h / 2)); c.restore(); } });
        else if (SMALL[o.kind] || V.Small2D?.[o.kind] || V.KnitArt?.has?.(o.kind)) ents.push({ y: o.y, d: () => { const sp = small(root.Pip?.Props?.key?.(o) ?? o.kind); shadow(o.x, o.y, 3); const X = sx(o.x) - R(sp.w / 2), Y = sy(o.y) - R((o.z ?? 0) * K) - sp.h + 1; c.drawImage(sp.c, X, Y); if ((o.bitten ?? 0) > 0.2) { c.fillStyle = "#f6efd8"; c.fillRect(X + sp.w - 3, Y + 2, 1, o.bitten > 0.6 ? 2 : 1); } if (o.holes) V.Worms?.drawHoles?.(c, o, sx, sy, K); } });
      }
      game.treasure?.ents?.(ents, c, sx, sy, K, "2d");   // (the shovel glint, the map bird, chests, dirt: treasure.js)
      game.after?.ents?.(ents, c, sx, sy, K, "2d");   // (fallen branches, broken stubs: aftermath.js)
      for (const a of game.bow?.arrows ?? []) if (a.flying) ents.push({ y: a.y, d: () => {
        const X = sx(a.x), Y = sy(a.y) - R(a.z * K), L0 = Math.hypot(a.vx, a.vy * 0.6) || 1, ux = a.vx / L0, uy = a.vy * 0.6 / L0;
        c.globalAlpha = 0.35; for (let i = 7; i < 13; i += 2) px(c, X - R(ux * i), Y - R(uy * i), 1, 1, "#ffffff"); c.globalAlpha = 1;
        arrowLine(c, X, Y, a.vx, a.vy * 0.6, 7, 0, a.col, a.look);
      } });
      // the worms by the fallen fruit (the shared worm-and-bird event)
      for (const w of game.worms?.list ?? []) ents.push({ y: w.y + 0.4, d: () => V.Worms?.draw?.(c, w, sx, sy, K) });
      // (Soot hiding in a bush: his eyes are drawn with the bush, art2d/env-art.js drawBush, so they jiggle and bop with it)
      // the stray's scrap with Patches (a ball of cat and dust and fury) and her dazed stars after (village-core.js, as 3D)
      if (vil.brawl) { const br = vil.brawl; ents.push({ y: br.y + 0.5, d: () => V.drawCatBrawl(c, sx(br.x), sy(br.y), br, K) }); }
      { const n = vil.npcs.patches; if (n?.visible && n.act === "dazed") ents.push({ y: n.y + 0.07, d: () => V.drawDaze(c, sx(n.x), sy(n.y) - R(n.z * K) - R(19 * K), vil.t, K) }); }
      // the family and the animals
      const beat = vil.groove?.amt ? vil.groove.beat : (game.audio?.song?.beat?.() ?? -1);
      for (const n of (game.extraNpcs?.length ? Object.values(vil.npcs).concat(game.extraNpcs) : Object.values(vil.npcs))) {   // (+ characters spawned from the dev console: dev-spawn.js)
        if (!n.visible || V.GroupScenes?.hides?.(n.id) || V.Interactions?.hides?.(n.id)) continue;   // (a group action draws its actors itself: shared/village-group-scenes.js, creator C18; an interaction too: C19)
        if (beat >= 0) n._beat = beat; else delete n._beat;
        if (n.id === "mom") { n._knit = vil.knit?.progress ?? 0; n._knitV = vil.knit?.variant ?? null; }
        // (as render3d) GrandPip's cough lands on the core's smoke puff: the seconds since the nearest fresh one
        if (n.act === "cough") { let age = 9; for (const pt of vil.parts) if (pt.type === "smoke" && Math.abs(pt.x - n.x) < 30 && Math.abs(pt.y - n.y) < 30) age = Math.min(age, pt.t); n._coughAge = Math.floor(age * 12) / 12; } else delete n._coughAge;
        // (as 3D) in a rocking chair: the chair's step (npc-art leans the head and lifts the feet with it)
        n._rock = n.seated && !n.inside && (n.id === "grandpip" || n.id === "mom") ? V.rockStep(n.id === "mom" ? vil.chair2?.rock : vil.chair.rock) : 0;
        const cat = n.id === "patches" || n.id === "soot";
        // (Biscuit right inside his dog house: drawn just after it, through its doorway: drawInDen)
        ents.push({ y: n.sortY ?? (n.den === "in" ? vil.L.dogHouse.front - 0.3 : n.perch ? vil.L.porch.y1 + 0.4 : n.y), d: () => {   // (n.sortY: Soot up an oak or on the roof sorts just in front of it, as 3D)
          if (!n.perch && !n.den && n.z <= vil.L.porch.z + 0.5) shadow(n.x, n.y, cat ? 5 : n.id === "biscuit" ? 11 : 5);
          const fm = follow(n, n.key ?? n.id, lastDt); n._tilt = fm.tilt; n._trail = fm.trail;
          const quad = cat || n.id === "biscuit";
          if (typeof n.gait !== "number") n._gaitFb = gaitFallback(n);
          const sd = n.look ?? shownDir(n, lastDt), nn = sd === n.dir && !n.look ? n : Object.assign(Object.create(n), { dir: sd, look: sd });
          const f = (quad && root.Quad ? Quad.frame(nn) : null) ?? (cat ? OldCat.frame(nn) : OldNPC.frame(nn));
          if (!n.extra) game.after?.note?.("2d", n.id, f.c, f.ax, f.ay);   // (for the reflections in the puddles: aftermath.js)
          if (n.den === "in") { drawInDen(c, f, n); return; }
          const rock = 0, rockY = n._rock ? rockDY(n._rock, n.id === "mom" ? "mom" : "gp") : 0;   // (moving with the rocker's seat, as 3D: Village.Rocker)
          const Gv = n.grooving && vil.groove?.amt ? vil.groove : null, gx = Gv ? R(R(Gv.sway * 1.2) * K) : 0, gz = Gv ? R(Gv.pulse * 2.5 * K) : 0;
          if (n.id === "soot") V.Soot?.drawTail(c, sx(n.x), sy(n.y) - R(n.z * K), n, K, vil.t);   // (lying on a limb: his tail hangs down off it, as 3D)
          drawJuiced(c, f.c, sx(n.x) - f.ax + rock + gx, sy(n.y) - R(n.z * K) - f.ay - gz + rockY, f.ax, f.ay, npcJuice(n));
          npcSmear(c, n, sx(n.x), sy(n.y) - R(n.z * K));
        } });
      }
      // the quilt over GrandPip's lap, the clothesline and its laundry, the bowls, the laundry basket
      const gp = vil.npcs.grandpip;
      const mom = vil.npcs.mom;
      if (vil.L.momChair && vil.knit?.item && vil.knit?.yarnInBasket !== undefined) ents.push({ y: vil.L.momChair.y + 1, d: () => drawBasket(c) });
      if (vil.house.quilt && gp.visible && gp.seated) ents.push({ y: gp.y + 0.05, d: () => drawQuilt(c, gp) });
      if (vil.L.line) ents.push({ y: vil.L.line.y, d: () => drawLine(c) });
      for (const b of vil.bowls ?? []) ents.push({ y: b.y - 0.5, d: () => drawBowl(c, b) });
      if (vil.basket?.visible) ents.push({ y: vil.basket.y, d: () => { const sp = env.SPR.basket; c.drawImage(sp.c, sx(vil.basket.x) - sp.ax, sy(vil.basket.y) - sp.ay); } });   // the 3D basket (20 × 14) ×K, standing on its spot
      // Pip (in bed he's drawn with the bed)
      if (!(lying && pc.using?.kind === "bed") && !V.GroupScenes?.hides?.("pip") && !V.Interactions?.hides?.("pip")) ents.push({ y: pc.y, d: () => { shadow(pc.x, pc.y - (pc.ground ?? 0), Math.max(3, 6 - pc.z * 0.05)); drawPip(c); } });
      V.GroupScenes?.ents?.({ style: "2d", ents, ctx: c, sx, sy, R });   // (a group action's actors in the flat 2D look: creator C18)
      V.Interactions?.ents?.({ style: "2d", ents, ctx: c, sx, sy, R });   // (someone playing an interaction with an object, in the flat 2D look: creator C19)
      V.Creatures?.ents?.({ style: "2d", ents, ctx: c, sx, sy, R });   // (the creatures the behaviour rules move, in their 2D twin: creator C52; nothing loads them in the game yet)
      // the birds sort with everything (perched ones at their perch: in front of the roof, the tree they're in, the rail;
      // flying high: on top). They dance too (dance-spec): a hop on each beat on the ground (peaking mid-beat), a
      // face-flip on beat 1 of every other bar, a head-bob on a perch
      const Gb = vil.groove?.amt ? vil.groove : null;
      for (const cr of vil.critters) {
        if (cr.kind !== "bird") continue;
        let q = scaledPart(cr);
        if (Gb && !cr.flying && !cr.scripted) { const b = Gb.beat, f = b % 1, bar = Math.floor(b / 4), hop = Math.abs(Math.sin(Math.PI * b)) * Gb.amt;
          q = { ...q, z: q.z + (cr.z > 1 ? (f < 0.25 ? 1 : 0) : hop * 2 * K * 1.6), face: bar % 2 === 1 ? -(cr.face ?? 1) : (cr.face ?? 1), pose: cr.z > 1 ? cr.pose : f < 0.5 ? "hop" : cr.pose }; }
        q.gz = q.z - cr.z * K;
        ents.push({ y: cr.v2 && !cr.scripted ? (cr.state === "fly" ? (cr.z > 30 ? 1e6 : cr.y) : cr.sortY ?? cr.y) : 1e6, d: () => drawBird(c, q) });
      }
      // (whatever can hide Pip goes through the see-through system, as 3D: the peek window with a dithered pixel edge,
      // fade, outline or nothing: shared/village-seethrough.js)
      const SEE = V.SeeThrough?.begin(game, { style: "2d", k: K, scr: (x, v) => [sx(x), sy(v)] }) ?? null;
      ents.sort((a, b) => a.y - b.y).forEach((e) => { if (e.occ && SEE) SEE.draw(c, e.occ, (g) => e.d(g)); else e.d(); });
      if (SEE?.hidden) ghostPip(c);
      drawSmell(c);
      if (vil.thrown && !vil.thrown.landed) { const T = vil.thrown, sp = env.SPR.bone; c.save(); c.translate(sx(T.x), sy(T.y) - R(T.z * K)); c.rotate(R((T.spin ?? 0) * 2) / 2); c.drawImage(sp.c, -sp.ax, -sp.ay); c.restore(); }   // the bone in flight (3D: 11 × 5, spinning)
      // (a cough's smoke: GrandPip's sprite draws the puff past his fist for its first 0.6 s, then the particle carries
      // on from there, drifting up and away)
      const gpc = vil.npcs.grandpip?.act === "cough" ? vil.npcs.grandpip : null;
      for (const p of vil.parts) {
        if (gpc && p.type === "smoke" && Math.abs(p.x - gpc.x) < 30 && Math.abs(p.y - gpc.y) < 30) { if (p.t < 0.6) continue; V.Sky.drawParticle(c, { ...scaledPart(p), x: p.x + (/W/.test(gpc.look ?? gpc.dir) ? -6 : 6) }, sx, sy); continue; }
        V.Sky.drawParticle(c, scaledPart(p), sx, sy);
      }
      for (const p of parts) if (!(p.type === "dust" && p.z < 1)) drawPart(c, p);
      for (const cr of vil.critters) if (cr.kind !== "bird") V.Sky.drawCritter(c, scaledPart(cr), sx, sy, t);   // (the birds went in with everything else)
      pipMoodFx(dt);
      // the light: night is dim and blue, dusk is warm; the lantern, the hearth, the candle and fireflies glow
      const amb = (st.amb || [1, 1, 1]).map((v) => v * (wx ? 1 - 0.22 * wx.clouds - 0.1 * wx.rain : 1));   // as the 3D style
      const lights = vil.lights().map((l) => ({ x: sx(l.x), y: sy(l.y) - l.z * K, r: l.r * K, k: l.k, squash: l.squash ?? 0.75, color: l.color, steps: l.steps }));
      c.setTransform(1, 0, 0, 1, 0, 0);
      lighting.apply(c, W, H, amb, lights);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(layer, 0, 0);
      const dark = 1 - Math.min(...amb);
      if (dark > 0.15) for (const l of vil.lights()) if (l.flame || l.color) lighting.halo(ctx, sx(l.x), sy(l.y) - l.z * K, l.flame ? 4 : 6, l.color ? [255, 170, 90] : [255, 210, 130], 0.3 * dark * l.k);
      // Dawnbringer: its swing trails, the enchanted glow, sparks, bursts, and the moment he first lifts it (sword.js)
      if (V.SwordFx) { const sp = pipSwordTip(); V.SwordFx.paint(ctx, (x, y, z) => [sx(x) + ox, sy(y) - z * K + oy], K, game, W, H, sp); }
      if (wx && V.Weather?.draw) V.Weather.draw(ctx, W, H, t, camX * K, wx);
      drawHud(dt);
    }
    function drawStuck(c, o) {
      for (const st of o.stuck ?? []) {
        const X = sx(o.x) + R(st.dx * 0.6 * K), Y = sy(o.y) - R(st.z * K) + R((o.wobble ?? 0) * 3 * K);
        const L0 = Math.hypot(st.vx, st.vy * 0.6 - 0.15) || 1, ux = st.vx / L0, uy = (st.vy * 0.6 - 0.15) / L0;
        arrowLine(c, X - R(ux * 1), Y - R(uy * 1), st.vx, st.vy * 0.6 - 0.15, 6, 1, st.col, st.look);
      }
    }
    // the 3D style's test (in world px): someone standing behind a tree's leaves makes the canopy see-through
    function pipBehind(tr, w, h) { return pc.y < tr.y - 2 && Math.abs(pc.x - tr.x) < w * 0.45 && (pc.y - tr.y) - (pc.z ?? 0) - 20 < -h * 0.28 && (pc.y - tr.y) > -(h - 3); }
    // Pip seen through the leaves: a soft light outline of him and a faint ghost
    const ghostCache = new WeakMap();
    function ghostPip(c2) {
      const img = pipSprite(); if (!img) return;
      let g = ghostCache.get(img);
      if (!g) { g = document.createElement("canvas"); g.width = img.width; g.height = img.height; const gx = g.getContext("2d"); gx.drawImage(img, 0, 0); gx.globalCompositeOperation = "source-in"; gx.fillStyle = "#fff6dc"; gx.fillRect(0, 0, g.width, g.height); ghostCache.set(img, g); }
      const X = sx(pc.x) - 16, Y = sy(pc.y) - R((pc.z + (pc.ground ?? 0)) * K) - 29;
      c2.globalAlpha = 0.55; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) c2.drawImage(g, X + dx, Y + dy);
      c2.globalAlpha = 0.3; c2.drawImage(img, X, Y); c2.globalAlpha = 1;
    }
    function fadeFor(tr, w, h) {
      const behind = (q) => q.y < tr.y - 2 && Math.abs(q.x - tr.x) < w * 0.45 && (q.y - tr.y) - (q.z ?? 0) - 20 < -h * 0.28 && (q.y - tr.y) > -(h - 3);
      return behind(pc) || Object.values(vil.npcs).some((n) => n.visible && n.id !== "patches" && n.id !== "soot" && behind(n));
    }
    const treeView = () => (V.SeeThrough ? "managed" : game.settings?.treeView ?? "outline");   // (seeing through things: shared/village-seethrough.js, in draw)
    env.treeFade = (i, tr) => treeView() === "fade" && fadeFor(tr, 92, 128);
    env.treeGhost = (i, tr, ctx2) => { if (treeView() === "outline" && pipBehind(tr, 92, 128)) ghostPip(ctx2); };
    env.treeWobble = (i) => world.get("tree" + i)?.wobble ?? 0;
    // (the low limb Soot lies on, on each of his oaks: shared/village-soot.js, as 3D)
    let sootLimbs = null;
    env.afterTree = (i, ctx2) => { sootLimbs ??= new Map((V.Soot?.trees(vil.L) ?? []).map((q) => [q.i, q.side])); const sd = sootLimbs.get(i), tr = vil.L.trees[i]; if (sd && tr) V.Soot.drawBranch(ctx2, sx(tr.x), sy(tr.y), sd, K);
      const o = world.get("tree" + i); if (o?.stuck?.length) drawStuck(ctx2, o); };
    let dummyImg = null;   // (the dummy as one little canvas, for the broken one: letter.js)
    function drawDummy(c, o) {
      if (o.broken && V.Letter?.drawBrokenDummy) {
        if (!dummyImg) { dummyImg = document.createElement("canvas"); dummyImg.width = 12; dummyImg.height = DUMMY.length; const g = dummyImg.getContext("2d"); DUMMY.forEach((row, r) => { for (let k = 0; k < row.length; k++) if (row[k] !== ".") { g.fillStyle = DPAL[row[k]]; g.fillRect(k, r, 1, 1); } }); }
        V.Letter.drawBrokenDummy(c, dummyImg, sx(o.x), sy(o.y), 6, DUMMY.length - 1, game.t, o); return;
      }
      const Gd = vil.groove?.amt ? vil.groove : null, gl = Gd ? Gd.sway * 0.09 : 0;   // (the 3D lean, 0.08 per row of its taller sprite, matched at the top)
      const X = sx(o.x), Y = sy(o.y), flash = o.flash > 0, sq = o.squish > 0 || (Gd && Gd.pulse > 0.6) ? 1 : 0, rows = DUMMY.length;
      for (let r = 0; r < rows; r++) { const row = DUMMY[r], off = R((o.wobble ?? 0) * (rows - 1 - r) * 0.5 + gl * (rows - 1 - r)), yy = Y - rows + r + 1 + (r < 17 ? sq : 0); for (let k = 0; k < row.length; k++) { const ch = row[k]; if (ch === ".") continue; c.fillStyle = flash && r < 18 ? "#ffffff" : DPAL[ch]; c.fillRect(X - 6 + k + off, yy, 1, 1); } }
    }
    // a rocking chair's sitter (and what's on their lap) moves with its seat: screen px for the chair's step (Village.Rocker)
    const rockDY = (st, who = "gp") => R(V.Rocker.sit(st, V.Rocker.yaw(who)).dy * K);
    function drawKnitting(c, mom) {
      const k = clamp(vil.knit?.progress ?? 0, 0, 1); if (k < 0.02) return;
      const X = sx(mom.x) - 4, Y = sy(mom.y) - R(mom.z * K) - 9 + rockDY(V.rockStep(vil.chair2?.rock), "mom"), w = 2 + R(k * 7), h = 2 + R(k * 4);
      const ST = ["#e86a6a", "#f6f4ee", "#6a8ac8", "#f6f4ee", "#7aa860"];
      px(c, X - 1, Y - 1, w + 2, h + 2, OUT); for (let y = 0; y < h; y++) px(c, X, Y + y, w, 1, ST[y % ST.length]);
    }
    function drawBasket(c) {
      const at = vil.L.momChair, X = sx(at.x) - 9, Y = sy(at.y) - R(vil.L.porch.z * K);   // (as 3D: on the floor at her right)
      px(c, X - 3, Y - 4, 7, 1, OUT); px(c, X - 3, Y - 3, 7, 3, "#c8a060"); for (let x = X - 3; x < X + 4; x += 2) px(c, x, Y - 3, 1, 3, "#a07a3a"); px(c, X - 3, Y, 7, 1, OUT);
      if (vil.knit?.yarnInBasket) {
        // (in the colour she's knitting with: the piece's colours, shared/knit-colors.js; her own red blanket otherwise; as 3D)
        const kv = vil.knit?.variant && V.Knit?.look?.(vil.knit.variant), bM = kv ? kv.mainR[1] : "#e65f5f", bH = kv ? kv.mainR[0] : "#ff9a9a";
        px(c, X - 1, Y - 6, 3, 2, bM); px(c, X, Y - 6, 1, 1, bH); px(c, X - 2, Y - 5, 1, 1, OUT); px(c, X + 2, Y - 5, 1, 1, OUT);
        // the strand from the ball up to the work in her hands, twitching as each stitch pulls it
        const m = vil.npcs.mom;
        if (m?.visible && m.seated && m.act === "knit") { const hx = sx(m.x) - 2, hy = sy(m.y) - R(m.z * K) - 6 + rockDY(V.rockStep(vil.chair2?.rock), "mom"), pull = ((m.actT ?? 0) * 2.4) % 1 > 0.6 ? 1 : 0; for (let x = X + 2; x <= hx; x++) { const u = (x - X - 2) / Math.max(1, hx - X - 2); px(c, x, R(Y - 6 + (hy - Y + 6) * u + Math.sin(u * Math.PI) * (2 - pull)), 1, 1, bM); } }
      }
    }
    function drawQuilt(c, gp) {
      // (as 3D: folding it up when he wakes squares it up smaller, lifted to his hands: vil.house.quiltFold)
      const f = vil.house.quiltFold ?? 0, QW = R(10 * (1 - 0.55 * f)), QH = Math.max(2, R(6 * (1 - 0.5 * f)));
      const X = sx(gp.x) - 5 + R((10 - QW) / 2), Y = sy(gp.y) - R(gp.z * K) - 10 + R((6 - QH) / 2) - R(f * 2) + rockDY(V.rockStep(vil.chair.rock)), QC = ["#c25a5a", "#e8c070", "#6a8ac8", "#7aa860"];
      px(c, X - 1, Y - 1, QW + 2, QH + 2, OUT);
      for (let y = 0; y < QH; y++) for (let x = 0; x < QW; x++) px(c, X + x, Y + y, 1, 1, y === 0 ? "#f4ecd8" : QC[((x >> 1) + (y >> 1)) % 4]);
    }
    // the clothesline: two posts, a sagging rope, the laundry swaying in the wind
    function drawLine(c) {
      const Ln = vil.L.line, x0 = sx(Ln.x0), x1 = sx(Ln.x1), y = sy(Ln.y), h = R(Ln.h * K), wind = vil.wind ?? 0.3;
      for (const x of [x0, x1]) { px(c, x - 1, y - h, 3, h, "#8a5e36"); px(c, x - 2, y - h - 1, 5, 1, OUT); px(c, x - 2, y - h, 1, h, OUT); px(c, x + 2, y - h, 1, h, OUT); px(c, x - 3, y - h + 1, 7, 1, "#6b4426"); }
      env.snowy?.(c, (S0) => { for (const x of [x0, x1]) { px(c, x - 2, y - h - 2, 5, 1, OUT); px(c, x - 2, y - h - 1, 5, 1, S0); px(c, x - 3, y - h, 1, 1, S0); px(c, x + 3, y - h, 1, 1, S0); } });   // (2026-10-10: winter's snow on the posts)
      const sag = (x) => R(Math.sin(((x - x0) / Math.max(1, x1 - x0)) * Math.PI) * 3);
      for (let x = x0 + 1; x < x1; x++) px(c, x, y - h + 2 + sag(x) + R((vil.lineDip?.(Ln.x0 + (Ln.x1 - Ln.x0) * (x - x0) / Math.max(1, x1 - x0)) ?? 0) * K), 1, 1, "#e8dcc0");   // (dipping under the birds on it)
      for (const l of vil.laundry ?? []) {
        if (!(l.hung > 0)) continue;
        const X = sx(l.x), top = y - h + 3 + sag(X), sw = Math.sin(t * (2 + wind * 3) + l.x * 0.1) * (0.6 + wind * 1.6);
        const dims = { sheet: [11, 14], shirt: [7, 9], apron: [7, 9], socks: [3, 5] }[l.kind] ?? [7, 9];   // the 3D sizes (10×13, 7×9, 3×5 world px) ×K
        const [w, hh] = dims, hgt = Math.max(1, R(hh * clamp(l.hung, 0, 1)));
        for (let j = 0; j < hgt; j++) { const off = R(sw * j / hgt); px(c, X - R(w / 2) + off - 1, top + j, w + 2, 1, OUT); px(c, X - R(w / 2) + off, top + j, w, 1, j === hgt - 1 ? "rgba(0,0,0,.15)" : l.col ?? "#f6f1e6"); }
        if (l.kind === "shirt" && hgt > 2) { px(c, X - R(w / 2) - 2 + R(sw / 2), top + 1, 2, 2, l.col ?? "#f6f1e6"); px(c, X + R(w / 2) + R(sw / 2), top + 1, 2, 2, l.col ?? "#f6f1e6"); }
        if (l.kind === "socks") px(c, X + R(sw) - 1, top + hgt - 1, 2, 1, l.col ?? "#f6f1e6");
        px(c, X - R(w / 2) + 1, top - 1, 1, 2, "#a07a3a"); px(c, X + R(w / 2) - 2, top - 1, 1, 2, "#a07a3a");   // pegs
      }
    }
    // ---- the worm tug, frame by frame (shared/village-worms.js picks the frame: b.tf, b.wingUp), as render3d's TUGF at
    // this scale: pinned at the beak tip (0, 0) = the worm's tail tip (b.grip), facing right, the feet on the ground row
    // just below. Body top-left o (4 × 3), head top-left h (2 × 2), feet x (null = tucked, mid-hop), tail dip, wings.
    const TUGF2 = {
      grip: { o: [-7, -4], h: [-3, -3], feet: [-6, -4], tail: 0, w: ["fold", "fold"] },
      gather: { o: [-6, -3], h: [-2, -3], feet: [-5, -3], tail: -1, w: ["fold", "fold"] },
      yank: { o: [-8, -6], h: [-3, -4], feet: [-8, -5], tail: 1, w: ["up", "up"] },
      hop: { o: [-8, -7], h: [-3, -4], feet: null, tail: 0, w: ["down", "up"] },
      brace: { o: [-9, -5], h: [-3, -3], feet: [-5, -4], tail: 1, w: ["out", "up"] },
      drag: { o: [-5, -6], h: [-2, -3], feet: [-8, -7], tail: -1, w: ["down", "up"] },
      // poking about in a worm hole (as render3d): peering in, head cocked this way / that
      peer: { o: [-6, -3], h: [-2, -2], feet: [-5, -3], tail: -1, w: ["fold", "fold"] },
      cock: { o: [-7, -4], h: [-3, -4], feet: [-6, -4], tail: 0, w: ["fold", "fold"] },
      cockB: { o: [-7, -4], h: [-2, -4], feet: [-6, -4], tail: 0, w: ["fold", "fold"] },
    };
    function drawTugBird(c, b) {
      // (pinned at the beak: on the tail tip, or in a worm hole; lift = the beak that much higher, reaching up a fruit)
      const back = b.pose === "tumble", an = back ? { X: sx(b.x), Y: sy(b.y) - R(b.z), lift: 0 } : V.Worms.anchor(b, sx, sy, K), X = an.X, Y = an.Y, lift = an.lift, d = (b.face ?? 1) < 0 ? -1 : 1;
      const col = b.col ?? "#7a5a4a", br = b.col2 ?? "#d8c8b0", wing = b.wing ?? col, beak = "#e8a040", leg = "#6a4a3a", INK2 = "#1d1630";
      const P2 = (x, y, w, h, cc) => px(c, X + (d > 0 ? x : -x - w + 1), Y + y, w, h, cc);
      const line = (x0, y0, x1, y1, cc) => { const n = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) P2(R(x0 + (x1 - x0) * i / n), R(y0 + (y1 - y0) * i / n), 1, 1, cc); };
      if (back) {   // over on its back after the tail slipped: legs kicking
        const kick = Math.floor((b.t ?? 0) * 10) % 2;
        P2(-4, -3, 2, 1, wing); P2(-2, -3, 5, 3, OUT); P2(-1, -3, 4, 2, col); P2(0, -3, 3, 1, br);
        P2(0, -5 + kick, 1, 2, leg); P2(2, -5 - kick + 1, 1, 2, leg); P2(3, -2, 2, 2, col); P2(4, -2, 1, 1, INK2); P2(5, -1, 1, 1, beak);
        return;
      }
      const F = TUGF2[b.tf] ?? TUGF2.grip, ox = F.o[0], oy = F.o[1] + R(lift * 0.8), hx = F.h[0], hy = Math.min(-2, F.h[1] + R(lift * 0.3)), wk = F.w[b.wingUp ? 1 : 0];
      if (F.feet) for (const fx of F.feet) line(fx < ox + 2 ? ox + 1 : ox + 3, oy + 3, fx, lift, leg);
      else { P2(ox + 1, oy + 3, 1, 1, leg); P2(ox + 3, oy + 3, 1, 1, leg); }
      P2(ox - 2, oy + F.tail, 2, 1, col); P2(ox - 3, oy - 1 + F.tail * 2, 1, 1, col);
      P2(ox - 1, oy, 5, 4, OUT); P2(ox, oy, 4, 3, col); P2(ox + 1, oy + 2, 3, 2, br);
      if (wk === "up") P2(ox + 1, oy - 3, 2, 3, wing); else if (wk === "down") P2(ox + 1, oy + 3, 2, 2, wing); else if (wk === "out") P2(ox - 3, oy, 3, 1, wing); else P2(ox, oy + 1, 2, 1, wing);
      line(ox + 3, oy, hx, hy + 1, col);   // the neck, stretched out to the head
      P2(hx, hy, 2, 2, col);
      line(hx + 2, hy + 1, 0, 0, beak);    // the beak, down to the tail tip it's holding
      P2(hx + 1, hy, 1, 1, INK2);
    }
    // ---- a perched bird stands on the thing as it's drawn in this style (shared/village-core.js PERCHES): its own 2D
    // height (land.z2: the 2D art rounds a little differently), a tree's crown (the top of the leaves over its feet, as
    // drawn this frame: env.canopyTop), the clothesline rope (its sag and the dip under the birds), a rocker's tilt.
    // Coming in to land, it eases onto the drawn spot over the last 24 px. b is the scaled copy (b.z ×K, b.gz the beat's bob)
    function perchTop(land, X) {
      if (land.where === "tree") { const oak = typeof land.tree === "number", o = oak ? vil.L.trees[land.tree] : world.get(land.tree); if (!o) return null; const top = env.canopyTop?.(oak ? land.tree : o, X, sx(o.x), sy(o.y), t); return top == null ? null : top + 1; }
      if (land.where === "line") { const Ln = vil.L.line, x0 = sx(Ln.x0), x1 = sx(Ln.x1), h = R(Ln.h * K), k = Math.max(0, Math.min(1, (X - x0) / Math.max(1, x1 - x0))); return sy(Ln.y) - h + 2 + R(Math.sin(k * Math.PI) * 3) + R((vil.lineDip?.(Ln.x0 + (Ln.x1 - Ln.x0) * k) ?? 0) * K); }
      return land.z2 != null ? sy(land.y) - R(land.z2 * K) : null;
    }
    function perchAt(b) {
      const land = b.land, Y = sy(b.y) - R(b.z), gz = R(b.gz ?? 0);
      if (!b.v2 || !land || b.scripted || b.leaving) return { dx: 0, y: Y };
      if (b.state !== "fly") {
        const rk = land.where === "rocker" ? vil.perchRock?.(land, b.x) : null, dx = rk ? R(rk.dx * K) : 0;   // (riding the rocker's back as it rocks, as 3D)
        const top = perchTop(land, sx(b.x)); return { dx, y: (top == null ? Y : top - gz) + (rk ? R(rk.dy * K) : 0) };
      }
      const d = Math.hypot(land.x - b.x, land.z - b.z / K, land.y - b.y); if (d > 24 || (b.burst ?? 0) > 0) return { dx: 0, y: Y };
      const top = perchTop(land, sx(land.x)); if (top == null) return { dx: 0, y: Y };
      return { dx: 0, y: Y + R((top - (sy(land.y) - R(land.z * K))) * (1 - d / 24)) };
    }
    function drawBird(c, b) {
      if (b.scripted && b.state !== "fly" && ((b.pose === "tug" && b.grip) || (b.pose === "poke" && b.poke) || b.pose === "tumble")) return drawTugBird(c, b);
      const at = perchAt(b), flare = b.v2 && b.state !== "fly" && b.flare > 0;   // (just landed: a flutter of the wings as it settles)
      const X = sx(b.x) + at.dx, Y = at.y - (flare ? 2 : 0), d = (b.face ?? 1) < 0 ? -1 : 1, col = b.col ?? "#7a5a4a", br = b.col2 ?? "#d8c8b0", wing = b.wing ?? col;
      const P2 = (x, y, w, h, cc) => px(c, X + (d > 0 ? x : -x - w + 1), Y + y, w, h, cc);
      if (b.flying || b.state === "fly" || flare) {
        const up = Math.sin((b.flap ?? t * 22) + (b.ph ?? 0)) > 0;
        P2(-2, -2, 5, 2, col); P2(-2, -1, 4, 1, br); P2(3, -3, 2, 2, col); P2(5, -2, 1, 1, "#e8a040");
        if (up) { P2(-1, -5, 2, 3, wing); P2(1, -4, 1, 2, wing); } else { P2(-1, 0, 2, 3, wing); P2(1, 0, 1, 2, wing); }
        P2(-4, -2, 2, 1, col); return;
      }
      const pose = b.pose ?? (b.peck > 0 ? "peck" : "look"), sit = pose === "sit", hy = pose === "peck" ? 2 : pose === "preen" ? 0 : 0;
      // legs, body (lit on top), breast, wing, tail
      if (!sit) { P2(0, -1, 1, 1, "#6a4a3a"); P2(2, -1, 1, 1, "#6a4a3a"); }
      P2(-2, -5 + (sit ? 1 : 0), 5, 4, OUT); P2(-1, -5 + (sit ? 1 : 0), 4, 3, col); P2(0, -3 + (sit ? 1 : 0), 3, 2, br); P2(-1, -4 + (sit ? 1 : 0), 2, 1, wing);
      P2(-3, -5 + (sit ? 1 : 0), 2, 1, col); P2(-4, -6 + (sit ? 1 : 0), 1, 1, col);
      // the head: down for a peck, turned back to preen, beak open for a chirp
      if (pose === "preen") { P2(0, -7, 2, 2, col); P2(-1, -6, 1, 1, "#e8a040"); P2(1, -7, 1, 1, "#1d1630"); return; }
      P2(2, -7 + hy, 2, 2, col); P2(3, -7 + hy, 1, 1, "#1d1630"); P2(4, -6 + hy, 1, 1, "#e8a040");
      if (pose === "chirp") P2(4, -7 + hy, 1, 1, "#e8a040");
    }
    function drawBowl(c, b) {
      // the 3D bowl (14 × 8 world px) ×K, the food heaped in it
      const X = sx(b.x), Y = sy(b.y), sp = env.SPR.bowl;
      c.drawImage(sp.c, X - sp.ax, Y - sp.ay);
      if (b.food > 0.05) { px(c, X - 2, Y - 3, 5, 1, "#a06a3a"); px(c, X - 2, Y - 4, 4, 1, b.food > 0.5 ? "#c08848" : "#a06a3a"); }
    }
    // GrandPip's dreamy sniff: smell lines curling from the pie on the sill into his nose
    function drawSmell(c) {
      const gp = vil.npcs.grandpip; if (gp.act !== "sniff" || !vil.house.pie) return;
      const L = vil.L, ax = sx(L.sill.x), ay = sy(L.house.front) - R(L.window.z0 * K) + 1, bx = sx(gp.x) + (gp.dir.includes("W") ? -3 : 4), by = sy(gp.y) - R(gp.z * K) - 24;
      for (let j = 0; j < 3; j++) { c.globalAlpha = 0.75; c.fillStyle = j === 1 ? "#fff2c0" : "#f5e2a8"; for (let i = 0; i < 18; i++) { const u = ((i / 18) + t * 0.6 + j * 0.33) % 1; const x = ax + (bx - ax) * u, y = ay + (by - ay) * u - Math.sin(u * Math.PI) * 8 + Math.sin(u * 14 + t * 5 + j) * 1.6; c.fillRect(R(x), R(y), 1, 1); } }
      c.globalAlpha = 1;
    }
    // Pip's moods as little effects (as engine/world.js): Z's while asleep, sweat out of breath, tears, sparkles, steam
    function pipMoodFx(dt) {
      const inBed = pc.anim === "lieSleep";
      if ((pc.state === "sleep" || inBed) && Math.random() < dt * 1.1) spawn({ x: pc.x + (inBed ? -14 : 4), y: pc.y, z: pc.z + (pc.ground ?? 0) + (inBed ? 12 : 26), vz: 10, vx: 7, life: 1.6, type: "zzz", c: "#e8f0ff" });
      if ((pc.state === "pant" || (pc.exhausted && Math.random() < 0.3)) && Math.random() < dt * 3) fx("sweat", { n: 1 });
      if (pc.mood === "cry" && Math.random() < dt * 6) for (const s of [-1, 1]) spawn({ x: pc.x + s * 3, y: pc.y, z: pc.z + (pc.ground ?? 0) + 30, vx: s * rnd(10, 22), vz: rnd(10, 25), life: 0.5, type: "drop", c: "#9fdcff", grav: 300 });
      if (pc.mood === "excited" && Math.random() < dt * 4) fx("sparkle", { n: 1 });
      if (pc.mood === "angry" && Math.random() < dt * 3) spawn({ x: pc.x + rnd(-6, 6), y: pc.y, z: pc.z + (pc.ground ?? 0) + 44, vz: 16, vx: rnd(-8, 8), life: 0.45, type: "steam", c: "#f2eee8" });
    }
    fit(); camera();
    return { id: "2d", draw, toScreen, toWorld, fx, _pipSprite: pipSprite, get pipPose() { return { ...pipPose, n: A2.frameCount?.(pipPose.name) ?? null }; }, get scale() { return K; }, get size() { return { W, H }; }, get cam() { return { x: camX, y: camY }; }, destroy() { parts.length = 0; } };
  }
  V.Renderers["2d"] = { id: "2d", label: "2D", create };
})(typeof window !== "undefined" ? window : globalThis);
