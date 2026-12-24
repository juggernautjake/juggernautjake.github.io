// The new style ("3D"): Pip and his family drawn by the Dayspring rig (rounded shapes posed by a skeleton, splatted
// into pixel art with 3-tone shading and outlines), the homestead in matching shaded pixel art. It only DRAWS the one
// shared game (game.js): every position, timing and size comes from there, so switching to the 2D style is seamless.
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const sin = Math.sin;
  const FONT_TEXT = V.pixelText, textW = V.textW;
  const VIEW_H = 210;          // world px of height on screen (the 2D style frames the same area)

  V.base3d = (document.currentScript?.src ?? "").replace(/render3d\.js.*$/, "");
  function create(cv, game) {
    const { vil, pc, world } = game, L = vil.L;
    const ctx0 = cv.getContext("2d");
    const layer = document.createElement("canvas"), lctx = layer.getContext("2d", { willReadFrequently: true });
    let ctx = ctx0, W = 320, H = 200, S = 3, camX = pc.x, camY = pc.y, shake = 0, t = 0;
    const sky = V.Sky.createSky(5), light = V.Sky.createLighting();
    const SC = P.Scenery3D.create(L);
    const parts = [], words = [];
    let combo = null;
    const lru = (name, max) => (P.LRU ? new P.LRU(name, max) : new Map());   // (an older engine/rig.js still loaded: a plain Map)
    const frames = lru("3d.frames", 6000);   // (an LRU with a hard limit: engine/rig.js. C16: 6,000 (was 9,000): a frame is ~16 KB, so 94 MB at most rather than 141; a 3-minute soak (the cast of 8, walking everywhere, in and out) misses no more often and runs as smoothly)
    function fit() {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
      const cssW = Math.max(160, r.width || 640), cssH = Math.max(120, r.height || 400);
      S = Math.max(1, Math.round(cssH * dpr / VIEW_H));
      W = Math.ceil(cssW * dpr / S); H = Math.ceil(cssH * dpr / S);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; }
      ctx0.imageSmoothingEnabled = false; lctx.imageSmoothingEnabled = false;
    }
    const sx = (x) => Math.round(x - camX + W / 2), sy = (y) => Math.round(y - camY + H * 0.56);
    const B = L.bounds;

    // ---------------------------------------------------------------------------------------------- the ground (painted once)
    const ground = (() => {
      const gw = Math.ceil(B.x1 - B.x0), gh = Math.ceil(B.y1 - B.y0), c = document.createElement("canvas"); c.width = gw; c.height = gh;
      const g = c.getContext("2d");
      const greens = ["#7cbf5a", "#76b856", "#82c55e", "#6fb152"];
      for (let y = 0; y < gh; y += 2) for (let x = 0; x < gw; x += 2) { g.fillStyle = greens[(x * 7 + y * 13 + ((x * y) % 11)) % 4]; g.fillRect(x, y, 2, 2); }
      const fh = Math.min(gh, 340), fade = g.createLinearGradient(0, 0, 0, fh); fade.addColorStop(0, "rgba(40,80,70,.28)"); fade.addColorStop(0.3, "rgba(40,80,70,.06)"); fade.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = fade; g.fillRect(0, 0, gw, fh);   // (the far edge recedes: the same depth since the map grew north)
      const gx = (x) => x - B.x0, gy = (y) => y - B.y0;
      // the dirt path from the steps, winding out to the yard and on toward the practice dummies: a walk as wide as the
      // steps where it leaves the bottom one, straight out from them, narrowing into the path (2D does the same)
      const St = L.steps, stepHw = (St.x1 - St.x0) / 2 + 0.5;
      const pathHw = (wy) => 7 + (stepHw - 7) * Math.max(0, Math.min(1, 1 - (wy - St.y1 - 6) / 18));
      const path = [[St.x, St.y1 - 3], [St.x, St.y1 + 12], [L.stepBot.x + 4, L.stepBot.y + 24], [L.stepBot.x + 40, L.stepBot.y + 50], ...(L.yardWalk?.map((p) => [p.x, p.y]) ?? [[-60, -20], [20, 20], [100, 50], [150, 72]])];   // (the walk's yard end: the map's, P16)
      for (let i = 0; i < path.length - 1; i++) { const [a, b] = [path[i], path[i + 1]]; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k++) { const wy = a[1] + (b[1] - a[1]) * k / n, hw = pathHw(wy), J = Math.ceil(hw), x = gx(a[0] + (b[0] - a[0]) * k / n), y = gy(wy); for (let j = -J; j <= J; j++) for (let q = -3; q <= 3; q++) { if (j * j / (hw * hw) + q * q / 9 > 1 + Math.random() * 0.2 * 7 / hw) continue; g.fillStyle = (Math.abs(j) > hw - 2 ? "#b49a6a" : (x + j + y + q) % 5 === 0 ? "#c8ae7c" : "#d4bc8a"); g.fillRect(Math.round(x + j), Math.round(y + q), 1, 1); } } }
      // the practice ground: an irregular patch of trampled dirt round each dummy (worn barest where Pip stands to
      // swing), a scuffed path between them, a few footprints, bits of straw knocked off the dummies
      const DIRT = ["#b89870", "#a8865e", "#c4a67c", "#94754f"];
      const worn = (x, y) => { let k = 0; for (const d of L.dummies) { const dx = (x - d.x) / 20, dy = (y - d.y) / 9, a = Math.atan2(dy, dx); const rr = 1 + 0.22 * Math.sin(a * 3 + d.x) + 0.14 * Math.sin(a * 5 + d.y); k = Math.max(k, 1 - Math.hypot(dx, dy) / rr); } const a2 = L.dummies[0], b2 = L.dummies[1]; const t = Math.max(0, Math.min(1, ((x - a2.x) * (b2.x - a2.x) + (y - a2.y) * (b2.y - a2.y)) / ((b2.x - a2.x) ** 2 + (b2.y - a2.y) ** 2))); const px2 = a2.x + (b2.x - a2.x) * t, py2 = a2.y + (b2.y - a2.y) * t; k = Math.max(k, 0.55 - Math.hypot((x - px2) / 6, (y - py2) / 3) * 0.55); return k; };
      for (let y = Math.floor(Math.min(...L.dummies.map((d) => d.y)) - 16); y < Math.max(...L.dummies.map((d) => d.y)) + 16; y++) for (let x = Math.floor(Math.min(...L.dummies.map((d) => d.x)) - 34); x < Math.max(...L.dummies.map((d) => d.x)) + 34; x++) {
        const k = worn(x, y) + (Math.random() - 0.5) * 0.08; if (k <= 0.12) continue;
        if (k < 0.2 && Math.random() < 0.5) continue;                                                      // a ragged grassy edge, solid inside
        const n = Math.sin(x * 0.7 + y * 1.3) + Math.sin(x * 0.23 - y * 0.41);
        g.fillStyle = k > 0.65 ? (n > 1.2 ? DIRT[3] : DIRT[1]) : k > 0.35 ? (n > 1.3 ? DIRT[1] : n < -1.3 ? DIRT[2] : DIRT[0]) : (n > 0.5 ? DIRT[0] : DIRT[2]); g.fillRect(gx(x), gy(y), 1, 1);
      }
      for (const d of L.dummies) {
        for (const [fx, fy] of [[-12, 2], [-9, -1], [-14, -2], [10, 3]]) { g.fillStyle = "#8a6c48"; g.fillRect(gx(d.x + fx), gy(d.y + fy), 2, 1); g.fillRect(gx(d.x + fx), gy(d.y + fy) + 1, 1, 1); }    // footprints
        for (let i = 0; i < 9; i++) { const sx2 = d.x + (Math.random() - 0.5) * 30, sy2 = d.y + (Math.random() - 0.5) * 12; g.fillStyle = Math.random() < 0.5 ? "#f6dd92" : "#e2c070"; g.fillRect(gx(sx2), gy(sy2), 2, 1); }   // straw bits
        for (let i = 0; i < 4; i++) { g.fillStyle = "#9aa0ad"; g.fillRect(gx(d.x + (Math.random() - 0.5) * 26), gy(d.y + (Math.random() - 0.5) * 10), 2, 1); }   // pebbles
      }
      // tufts, little flowers, pebbles, clover
      let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < gw * gh / 160; i++) {
        const x = Math.floor(r() * gw), y = Math.floor(r() * gh), k = r();
        if (k < 0.55) { g.fillStyle = "#5c9a44"; g.fillRect(x, y, 1, 2); g.fillRect(x + 2, y - 1, 1, 3); g.fillRect(x + 4, y, 1, 2); g.fillStyle = "#98d070"; g.fillRect(x + 2, y - 1, 1, 1); }
        else if (k < 0.62) { g.fillStyle = pick(["#ffffff", "#ffe070", "#ff9ecb", "#b49aff"]); g.fillRect(x, y, 2, 2); g.fillStyle = "#ffe070"; g.fillRect(x, y, 1, 1); }
        else if (k < 0.66) { g.fillStyle = "#a29ea8"; g.fillRect(x, y, 3, 2); g.fillStyle = "#d0ccd6"; g.fillRect(x, y, 2, 1); }
        else if (k < 0.7) { g.fillStyle = "#5aa040"; g.fillRect(x, y, 2, 1); g.fillRect(x, y + 1, 1, 1); g.fillRect(x + 2, y + 1, 1, 1); }
      }
      // the country road across the top and the footpath up to it (shared painter: the 2D style paints the same)
      V.paintRoad(g, L);
      // a soft hedge along the far edge
      for (let x = 0; x < gw; x++) { const h = 7 + Math.round(2 * sin(x * 0.21) + 1.5 * sin(x * 0.07)); g.fillStyle = "#4c8a3c"; g.fillRect(x, 0, 1, h); g.fillStyle = "#5c9a44"; g.fillRect(x, 0, 1, h - 2); g.fillStyle = "#78b052"; if (x % 5 === 0) g.fillRect(x, h - 4, 1, 1); }
      return c;
    })();
    V.Seasons?.adopt?.("3d", ground);   // (creator C66.2: graded to the season's look, only when one is set up)
    // grass tufts that sway (drawn live, sorted with everything else)
    const tufts = Array.from({ length: 70 }, (_, i) => ({ x: rnd(B.x0 + 10, B.x1 - 10), y: rnd(L.porch.y1 + 6, B.y1 - 6), ph: rnd(0, 6), h: 3 + Math.floor(rnd(0, 3)) })).filter((q) => !(q.x > L.garden.x0 - 6 && q.x < L.garden.x1 + 6 && q.y > L.garden.y0 - 6 && q.y < L.garden.y1 + 6));

    // ---------------------------------------------------------------------------------------------- frames for the rig
    // new poses are drawn by background workers (each takes a few ms); until one arrives, the character keeps its
    // previous frame for a moment. Only a character's very first frame is drawn right here.
    let misses = 0;
    const pending = new Map();
    const workers = (() => { try { return [0, 1].map(() => new Worker(V.base3d + "art3d/rig-worker.js")); } catch { return []; } })();
    // two lanes: what's on screen right now goes first; pre-drawing (Pip's whole library) only fills idle time.
    // Each worker gets one job at a time, so a new pose never waits behind a long queue.
    const hi = [], lo = [], busy = new Set(), jobAct = P.Caches?.register("3d.jobAct", new Map()) ?? new Map(), fresh = {};
    function pump() {
      for (const w of workers) {
        if (busy.has(w)) continue;
        let job = null;
        while (!job && (hi.length || lo.length)) { const j = hi.shift() ?? lo.shift(); if (frames.has(j.key)) { pending.delete(j.key); jobAct.delete(j.key); } else job = j; }
        if (!job) return;
        busy.add(w); w._job = job; w.postMessage(job);
      }
    }
    // (a worker that fails (a script that won't load, an error outside a job) is dropped: what it had in hand goes back in
    // the queue and the other worker, or the main thread, draws it. Its errors reach the crash records ONCE: creator C77)
    let wSaid = 0;
    const wReport = (msg) => { if (wSaid++ < 2) { console.warn("rig worker:", msg); try { V.Crash?.record?.({ message: "rig worker: " + String(msg).slice(0, 300), stack: "" }, "worker"); } catch { /* */ } } };
    const dropWorker = (w, why) => { const i = workers.indexOf(w); if (i < 0) return; workers.splice(i, 1); busy.delete(w); try { w.terminate(); } catch { /* */ } wReport(why); const j = w._job; if (j) { pending.delete(j.key); queue(j, true); } pump(); };
    for (const w of workers) w.onerror = (e) => { e?.preventDefault?.(); dropWorker(w, e?.message || "the worker failed"); };
    for (const w of workers) w.onmessage = (e) => {
      const d = e.data ?? {};
      if (d.fatal) { dropWorker(w, d.fatal); return; }
      busy.delete(w); w._job = null;
      pending.delete(d.key);
      if (d.error) { console.warn("rig worker:", d.error, String(d.key ?? "").slice(0, 80)); wReport(d.error); }
      if (!d.error) { const fr = { c: P.Rig.toCanvas({ w: d.w, h: d.h, px: new Uint32Array(d.px) }), ax: d.ax, ay: d.ay, anchors: d.anchors, meta: jobAct.get(d.key) ?? null }; frames.set(d.key, fr); if (frames.size > (frames.max ?? 6000)) frames.delete(frames.keys().next().value); const who = d.key.split("|")[0]; const actOf = jobAct.get(d.key); if (actOf) { fresh[who] = { act: actOf, fr }; jobAct.delete(d.key); } }
      pump();
    };
    function queue(job, high) {
      const st = pending.get(job.key);
      if (st === "hi" || (st === "lo" && !high)) return;
      if (st === "lo") { const i = lo.findIndex((j) => j.key === job.key); if (i >= 0) lo.splice(i, 1); }
      pending.set(job.key, high ? "hi" : "lo");
      if (job.first) hi.unshift(job); else (high ? hi : lo).push(job);
      if (high && hi.length > 60) { const d = hi.shift(); pending.delete(d.key); jobAct.delete(d.key); }   // (only the most recent wishes matter; a dropped wish forgets its act too: map editor P13.3, the soak found them piling up)
      pump();
    }
    const askOutfit = (key, pose, dir, outfit) => queue({ key, pose, dir, outfit, first: true }, true);
    const ask = (key, pose, dir, outfit) => queue({ key, pose, dir, outfit }, true);
    function rigFrame(key, pose, dir, outfit, fallback) {
      let c = frames.get(key);
      // (right after a switch from the other style there's no "previous frame" worth showing: draw the true pose now)
      if (!c && fallback && workers.length && !justSwitched) { ask(key, pose, dir, outfit); return fallback; }
      if (!c && fallback && misses >= 2 && !justSwitched) return fallback;
      if (!c) {
        misses++; const out = P.Rig.render(pose, { dir, outfit }); c = { c: P.Rig.toCanvas(out), ax: out.ax, ay: out.ay, anchors: out.anchors }; frames.set(key, c); if (frames.size > (frames.max ?? 6000)) frames.delete(frames.keys().next().value); }
      return c;
    }
    const keyOf = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 12) / 12 : v));
    // pre-draw every one of Pip's animation frames in the background (his moves are then always instant)
    setTimeout(() => {
      if (!workers.length) return;
      // the most-used moves first (idling, walking, running, punches, jumps), then everything else, in idle time only
      const order = ["idle", "walk", "run", "jab", "cross", "kick", "jumpStart", "air", "land", ...P.Anims.list()];
      for (const name of [...new Set(order)]) { const an = P.Anims.get(name); if (!an) continue; const dirs = an.face ? [an.face] : P.Rig.DIRS; an.frames.forEach((fr, fi) => { for (const d of dirs) { const key = "pip|" + name + "|" + fi + "|||" + "|" + d + "||0"; if (!frames.has(key)) queue({ key, pose: fr.p, dir: d }, false); } }); }
    }, 1200);
    let lastPip = null, pipStandInAt = null, pipShown = null;   // (pipShown: the anim and frame the picture showed, a stand-in or the pose itself: tools/creator/tests/anim-sync.cjs)
    const PIP_STALE_MS = 90;
    // what he's wearing (Mom's knitting): a hat, a scarf instead of the bandana, the tunic and trousers recoloured
    // what he's wearing comes from the wardrobe (slots → rig gear + material swaps); the one being tried on counts too
    const wornKey = () => game.wardrobe?.key(pc.trying) ?? "";
    const pipOutfit = () => game.wardrobe?.rigOutfit(pc.trying) ?? "peasant";
    function pipFrame() {
      const f = pc.frame();
      const an = P.Anims.get(f.anim), fr = an?.frames[Math.min(f.fi, an.frames.length - 1)];
      const p = { ...(fr?.p ?? {}), ...f.over };
      // what's in his hands for the homestead moves
      // the bow: in his hand while it's out (walking about, ready), slung on his back when put away (arms.js decides)
      const bowLook = game.arms ? game.arms.bowLook(f.anim) : game.bow?.equipped && !["bowDraw", "bowHold", "bowShoot"].includes(f.anim) ? "back" : "";
      const bowOnBack = bowLook === "back";
      if (bowOnBack) p.props = [...(p.props ?? []), { kind: "bowBack" }];
      else if (bowLook === "hand") p.props = [...(p.props ?? []), { kind: "bowCarry" }];
      const heldP = V.Held?.rigProp?.(game); if (heldP) p.props = [...(p.props ?? []), heldP];   // (the shovel in his hand: held.js, art3d/held-rig.js)
      if (f.anim === "celebrate" && p.prop?.kind === "overhead") p.prop = { ...p.prop, item: pc.crafted === "bundle" ? "arrows" : "bow" };
      if (f.anim === "eatFruit" || f.anim === "eatPie") { const props = []; if (fr?.p?.prop) p.prop = { ...fr.p.prop, fruit: pc.eating }; if (f.anim === "eatPie" && fr?.p?.armL?.hand?.[1] < -3) props.push({ kind: "slice", hand: "L" }); p.props = props; }
      // a glass from Mom (the shared "drink" anim): what's in it (and so, a milk mustache or not) from pc.drink
      const drinkKey = f.anim === "drink" ? pc.drink?.kind ?? "milk" : ""; if (drinkKey && p.prop) p.prop = { ...p.prop, drink: drinkKey };
      // (gear wave G3: a bow, crossbow or sling from data draws its own shapes for the bow's; a javelin or the slingshot is
      // drawn as itself in his right hand while he aims and carries it: shared/village-ranged.js)
      let rngKey = "";
      { const rp = game.ranged?.props?.(); if (rp) { if (p.prop?.kind && rp[p.prop.kind]) p.prop = { ...p.prop, kind: rp[p.prop.kind] }; if (p.props) p.props = p.props.map((q) => (rp[q.kind] ? { ...q, kind: rp[q.kind] } : q)); rngKey = "|r" + rp.bowAim; }
        const sp = game.ranged?.spec?.(); if (sp?.inHand) { p.prop = p.prop?.kind === "bowAim" || p.prop?.kind === "bowLow" ? null : p.prop; if (p.props) p.props = p.props.filter((q) => !/^bow/.test(q.kind)); if (bowLook === "hand" || /^bow(Draw|Hold|Shoot)$/.test(f.anim)) p.weapon = { kind: sp.kind3d, at: "hand", dir: /^bow(Draw|Hold)$/.test(f.anim) ? [0.1, 0.25, 1] : [0.2, -0.85, 0.45] }; else if (bowOnBack) p.weapon = { kind: sp.kind3d, at: "back" }; rngKey = "|w" + sp.key; } }
      const wearKey = wornKey();
      const key = "pip|" + f.key + "|" + f.dir + "|" + (pc.eating ?? "") + drinkKey + "|" + (p.props?.length ?? 0) + (bowOnBack ? "|bb" : bowLook === "hand" ? "|bh" : "") + (heldP ? "|h" + heldP.kind : "") + (f.anim === "celebrate" ? "|" + pc.crafted : "") + rngKey + wearKey;
      let c = frames.get(key);
      if (!c && workers.length) {
        const plain = wearKey ? null : frames.get("pip|" + f.anim + "|" + f.fi + "|||" + "|" + f.dir + "||0");
        const fb = plain ?? (lastPip && lastPip.anim === f.anim ? lastPip.c : null);
        const now = performance.now();
        // (the plain frame of this very pose is always fine; his previous frame only stands in for a moment)
        if (fb && (plain || (!justSwitched && (pipStandInAt == null || now - pipStandInAt < PIP_STALE_MS)))) { if (!plain) pipStandInAt ??= now; else pipStandInAt = null; pipStandInAt ??= now; askOutfit(key, p, f.dir, pipOutfit()); fb.cover = fr?.p?.cover; pipShown = { anim: f.anim, fi: plain ? f.fi : lastPip?.fi ?? f.fi, standIn: !plain }; return fb; }
      }
      pipStandInAt = null;
      if (!c) { const out = P.Rig.render(p, { dir: f.dir, outfit: pipOutfit() }); c = { c: P.Rig.toCanvas(out), ax: out.ax, ay: out.ay, anchors: out.anchors }; frames.set(key, c); }
      c.cover = fr?.p?.cover; lastPip = { anim: f.anim, c, fi: f.fi }; pipShown = lastPip; return c;
    }
    // the family: animation time snapped to 12 steps a second (like a hand-made sprite sheet), so poses repeat and are reused
    const last = {};
    // frame health, per character: exact frames, stand-ins (an older frame while the worker draws the new one), frames drawn
    // right here, and the oldest a stand-in got (ms). pipGame.renderer.frameStats() / window.Village.r3stats
    const stats = {}; V.r3stats = stats;
    let syncBudget = 2;
    const STALE_MS = 120;
    const ctxOf = () => { const beat = vil.groove?.amt ? vil.groove.beat : game.audio.song.beat(); return { rock2: Math.round((vil.chair2?.rock ?? 0) * 4) / 4, knitProgress: Math.round((vil.knit?.progress ?? 0) * 6) / 6, knitVariant: vil.knit?.variant ?? null, yarnInBasket: vil.knit?.yarnInBasket, knitStop: vil.flags.knitStop, rock: Math.round(vil.chair.rock * 4) / 4, beat: beat >= 0 ? Math.floor(beat * 4) / 4 : -1, dance: beat >= 0 && vil.dance ? vil.dance(Math.floor(beat * 2) / 2) : null, wind: Math.round((vil.wind ?? 0.3) * 4) / 4, t: Math.floor(vil.t * 12) / 12 }; };
    function npcFrame(n) {
      // loops are snapped to 8 steps a second (one-shots to 12): fewer distinct poses, so they're ready sooner. The facing
      // drawn is n.look (it turns toward n.dir a step at a time); the walk phase is the shared n.gait, 12 steps a cycle
      const step = n.actDur ? 12 : 8;
      const q = { ...n, dir: n.look ?? n.dir, gait: Math.floor((n.gait ?? 0) * 12) / 12, wag: Math.round((n.wag ?? 0.5) * 2) / 2, tail: Math.round((n.tail ?? 0.3) * 4) / 4, actT: Math.floor(n.actT * step) / step, k: Math.round((n.k ?? 0) * 12) / 12, gesture: n.gesture ? { ...n.gesture, t: Math.floor(n.gesture.t * 12) / 12, k: Math.round(n.gesture.k * 12) / 12 } : null };
      // GrandPip's coughs land on the brain's: each cough sends up a smoke puff from his mouth, so the youngest one near
      // him says how long ago he last coughed (family-anim.js "cough")
      if (n.act === "cough") { let age = 9; for (const pt of vil.parts) if (pt.type === "smoke" && Math.abs(pt.x - n.x) < 30 && Math.abs(pt.y - n.y) < 30) age = Math.min(age, pt.t); q.coughAge = Math.floor(age * 12) / 12; }
      const r = P.FamilyAnim.pose(q, ctxOf());
      // (meta also carries GrandPip's straw hat, so a stand-in frame never shows him without it, or with it, by mistake)
      const key = n.id + "|" + r.dir + "|" + keyOf(r.pose), meta = n.act + "|" + r.dir + (n.hat ? "|" + n.hat : "");
      const st = stats[n.key ?? n.id] ??= { exact: 0, standIn: 0, sync: 0, maxStaleMs: 0, wrongWay: 0, since: 0 };
      let fr = frames.get(key);
      if (fr) { st.exact++; st.since = 0; }
      else {
        if (!frames.has(key)) jobAct.set(key, meta);
        // until this exact pose is drawn: the newest drawn frame of the same act and facing, else the last one shown. But a
        // character is never left facing the wrong way, doing the wrong thing, or frozen: if the stand-in's facing or act is
        // wrong, or it has been standing in for more than STALE_MS, the pose is drawn right now (a couple a frame at most)
        const nk = n.key ?? n.id, fb = fresh[nk]?.act === meta ? fresh[nk].fr : last[nk];
        const now = performance.now(); if (!st.since) st.since = now;
        const stale = now - st.since, wrong = !fb || (fb.meta && fb.meta !== meta);
        if (!workers.length || justSwitched || !fb || ((wrong || stale > STALE_MS) && syncBudget > 0)) {
          if (workers.length && !justSwitched) syncBudget--;
          const out = P.Rig.render(r.pose, { dir: r.dir, outfit: r.outfit }); fr = { c: P.Rig.toCanvas(out), ax: out.ax, ay: out.ay, anchors: out.anchors, meta };
          frames.set(key, fr); pending.delete(key); jobAct.delete(key); st.sync++; st.since = 0;
        } else {
          ask(key, r.pose, r.dir, r.outfit);
          fr = fb; st.standIn++; st.maxStaleMs = Math.max(st.maxStaleMs, Math.round(stale)); if (wrong) st.wrongWay++;
        }
      }
      if (fr && !fr.meta) fr.meta = meta;
      if (n.visible) last[n.key ?? n.id] = fr;
      return fr;
    }
    // pre-draw every family member's walk cycles (all 8 ways, every step) in idle time, so moving never waits on a worker
    setTimeout(() => {
      if (!workers.length) return;
      const D8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"], c0 = ctxOf();
      const cycles = [["biscuit", ["walk", "trot", "run", "sniffWalk"]], ["patches", ["walk", "trot", "run", "stalk", "strut"]], ["mom", ["walk"]], ["grandpip", ["walk"]], ["soot", ["stalk", "run", "walk", "trot"]]];
      for (const [id, acts] of cycles) {
        const n0 = vil.npcs[id]; if (!n0) continue;
        for (const act of acts) for (const d of D8) for (let i = 0; i < 12; i++) {
          for (const hat of id === "grandpip" ? [null, "straw"] : [n0.hat ?? null]) {   // (GrandPip: with and without his straw hat)
            const n = { ...n0, act, dir: d, look: d, gait: i / 12, gaitKind: vil.MOVING_ACTS?.[act] ?? act, moving: true, actT: 0, k: 0, actDur: 0, gesture: null, mouth: 0, blink: false, held: id === "grandpip" ? null : n0.held, face: n0.face, seated: false, visible: true, hat };
            const r = P.FamilyAnim.pose(n, c0), key = id + "|" + r.dir + "|" + keyOf(r.pose);
            if (!frames.has(key)) { jobAct.set(key, act + "|" + r.dir + (hat ? "|" + hat : "")); queue({ key, pose: r.pose, dir: r.dir, outfit: r.outfit }, false); }
          }
        }
      }
    }, 2500);

    // ---------------------------------------------------------------------------------------------- effects (from the controller)
    function spawn(o) { parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, type: "dust", c: "#e8e0c8", s: 1, ...o }); if (parts.length > 400) parts.shift(); }
    function fx(kind, d = {}) {
      const x = d.x ?? pc.x, y = d.y ?? pc.y;
      switch (kind) {
        case "dust": for (let i = 0; i < (d.n ?? 3); i++) spawn({ x: x + rnd(-5, 5), y: y + rnd(-2, 2), z: rnd(0, 2), vx: rnd(-22, 22), vy: rnd(-6, 6), vz: rnd(5, 18), life: rnd(0.3, 0.5), type: "dust", s: rnd(1, 2.4) }); break;
        case "hit":
          for (let i = 0; i < 5 + d.pow * 3; i++) spawn({ x: d.x, y: d.y, z: d.z, vx: rnd(-45, 45) - d.dir[0] * 25, vy: rnd(-18, 18), vz: rnd(10, 55), life: rnd(0.4, 0.75), type: "straw", c: pick(["#f6dd92", "#e2c070", "#fbe9b4"]) });
          spawn({ x: d.x, y: d.y, z: d.z, life: 0.16, type: "spark", s: d.pow });
          words.push({ text: d.word, x: d.x, y: d.y, z: d.z + 10, t: 0, big: d.fin, color: d.fin ? "#ffb35c" : "#fff1a8" });
          shake = Math.max(shake, d.shake ?? 1); if (d.combo > 1) combo = { n: d.combo, t: 1.4 }; break;
        case "shake": shake = Math.max(shake, d.k ?? 1); break;
        case "ring": spawn({ x, y, life: 0.35, type: "ring" }); break;
        case "sweat": for (let i = 0; i < (d.n ?? 2); i++) spawn({ x: x + rnd(-6, 6), y, z: pc.z + (pc.ground ?? 0) + rnd(26, 34), vx: rnd(-30, 30), vz: rnd(15, 40), life: 0.6, type: "drop", c: "#9fdcff" }); break;
        case "sparkle": for (let i = 0; i < (d.n ?? 3); i++) spawn({ x: x + rnd(-12, 12), y, z: pc.z + (pc.ground ?? 0) + rnd(14, 36), vz: 8, life: 0.6, type: "sparkle", c: "#fff1a8" }); break;
        case "notes": for (let i = 0; i < (d.n ?? 1); i++) vil.parts.push({ type: "note", x: x + rnd(-6, 8), y, z: pc.z + (pc.ground ?? 0) + 40, vx: rnd(-8, 8), vy: 0, vz: 14, t: 0, life: 1.3, s: rnd(0, 6), c: pick(["#fff1a8", "#c3b4ff", "#9fdcff"]) }); break;
        case "song": for (let i = 0; i < 3; i++) setTimeout(() => fx("notes", {}), i * 400); break;
        case "speck": spawn({ x: x + (pc.dir.includes("W") ? -4 : 4), y, z: pc.z + (pc.ground ?? 0) + 18, vx: (pc.dir.includes("W") ? -1 : 1) * 70, vz: 40, life: 0.8, type: "speck", c: "#9ad46a" }); break;
        case "word": words.push({ text: d.text, x, y, z: pc.z + (pc.ground ?? 0) + 46, t: 0, small: d.small, color: "#ffffff" }); break;
        case "locked": words.push({ text: `${d.what ?? "That"}: later!`, x, y, z: pc.z + (pc.ground ?? 0) + 46, t: 0, small: true, color: "#c3b4ff" }); break;
        case "leaves": break;    // (the leaves are shared particles: vil.parts)
        default: break;
      }
    }
    function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
    function drawPart(p) {
      const k = 1 - p.t / p.life, x = sx(p.x), y = sy(p.y) - Math.round(p.z);
      switch (p.type) {
        case "dust": { const r = Math.round(p.s + (1 - k) * 2); ctx.globalAlpha = k * 0.8; px(x - r, y - r + 1, r * 2, r * 2 - 1, "#efe6cc"); px(x - r + 1, y - r, r * 2 - 2, r * 2 + 1, "#efe6cc"); ctx.globalAlpha = 1; break; }
        case "straw": px(x, y, 2, 1, p.c); px(x + 1, y - 1, 1, 1, p.c); break;
        case "spark": { const r = Math.round(4 + (1 - k) * 6 * (p.s || 1)); ctx.fillStyle = "#fff1a8"; for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4; ctx.fillRect(x + Math.round(Math.cos(ang) * r), y + Math.round(Math.sin(ang) * r), 2, 2); } px(x - 1, y - 3, 3, 7, "#ffb35c"); px(x - 3, y - 1, 7, 3, "#ffb35c"); px(x - 1, y - 1, 3, 3, "#ffffff"); break; }
        case "ring": { const rx = Math.round(6 + (1 - k) * 24); ctx.strokeStyle = "#fffbe8"; ctx.globalAlpha = k; ctx.beginPath(); ctx.ellipse(x + 0.5, y + 0.5, rx, rx * 0.42, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; break; }
        case "drop": px(x, y, 1, 2, p.c); px(x, y - 1, 1, 1, "#ffffff"); break;
        case "speck": px(x, y, 2, 2, p.c); break;
        case "sparkle": ctx.globalAlpha = k; px(x, y - 2, 1, 5, p.c); px(x - 2, y, 5, 1, p.c); px(x, y, 1, 1, "#ffffff"); ctx.globalAlpha = 1; break;
        default: break;
      }
    }

    // ---------------------------------------------------------------------------------------------- the scene, sorted by ground y
    const shadow = (x, y, w, a = 0.28) => { ctx.fillStyle = `rgba(30,40,30,${a})`; ctx.beginPath(); ctx.ellipse(sx(x), sy(y), w, Math.max(1.5, w * 0.36), 0, 0, Math.PI * 2); ctx.fill(); };
    function drawCottage() {
      const H = vil.house, cot = SC.cottage, ox = sx(cot.x0), oy = sy(L.house.front) - cot.base;
      // behind each window, its room (tools/scale-spec.md "The inside of the house"), with whoever is in it
      const opening = (win) => ({ x: sx(win.x - win.w / 2), y: sy(L.house.front) - win.z1, w: Math.round(win.w), h: Math.round(win.z1 - win.z0) + 1 });
      const inRoom = (win, paint) => { const o = opening(win); ctx.save(); ctx.beginPath(); ctx.rect(o.x, o.y, o.w, o.h); ctx.clip(); paint(o); ctx.restore(); };
      inRoom(L.window, (o) => SC.room(ctx, o.x, o.y, o.w, o.h, t, H, (sp, layer) => drawInside(o, sp, layer)));
      if (L.gpWindow) inRoom(L.gpWindow, (o) => SC.gpRoom(ctx, o.x, o.y, o.w, o.h, t, H, (sp, layer) => drawGpRoom(o, sp, layer)));
      inRoom(L.upWindow, (o) => SC.bedroom(ctx, o.x, o.y, o.w, o.h, t, H, (sp) => drawBedroom(o, sp)));
      if (L.loftWindow) inRoom(L.loftWindow, (o) => SC.loft(ctx, o.x, o.y, o.w, o.h, t, H));
      // the open doorway (dark, warm)
      const D0 = L.door.z0 ?? 5, D1 = L.door.z1 ?? 31;
      const dx = sx(L.door.x - L.door.w / 2), dy = sy(L.house.front) - D1, dw = Math.round(L.door.w), dh = Math.round(D1 - D0);
      px(dx, dy, dw, dh, H.night ? "#2a1a24" : "#4a2e30");
      px(dx, dy + dh - 4, dw, 4, H.night ? "#22161e" : "#3a2428");
      const glass = SC.doorGlass; px(dx + glass.x, dy + glass.y, glass.w, glass.h, H.hearth > 0.5 || H.lantern > 0.5 ? "#ffcf7a" : "#9aa6b8");
      ctx.drawImage(cot.c, ox, oy);
      V.Seasons?.drawCap?.(ctx, cot.c, ox, oy, { fill: SC.SNOW_FILL?.thatch, out: "#1d1630", key: "house" });   // (2026-10-10: winter's snow on the thatch, 0 = none)
      // the door swings in on its hinge (left) as it opens: the plank door squeezes toward the hinge
      const open = H.door ?? 0, dwid = Math.max(2, Math.round(dw * (1 - open * 0.8)));
      ctx.drawImage(SC.doorArt, 0, 0, SC.doorArt.width, SC.doorArt.height, dx, dy, dwid, dh);
      ctx.fillStyle = "#1d1630"; ctx.fillRect(dx + dwid, dy, 1, dh);
      // the shutters, open against the wall (the kitchen ones swing closed and open again when Mom's at the window)
      for (const win of [L.window, L.gpWindow, L.upWindow, L.loftWindow]) {
        if (!win) continue;
        const sh = win === L.window ? H.shutters ?? 1 : 1, hx0 = sx(win.x - win.w / 2), hx1 = sx(win.x + win.w / 2), ty = sy(L.house.front) - win.z1, hh = Math.round(win.z1 - win.z0) + 1, swid = Math.round(win.w / 2);
        const art = SC.shutters.get(win);
        for (const side of [-1, 1]) {
          const w = Math.max(2, Math.round(swid * (0.35 + 0.65 * sh)));
          const xx = sh > 0.5 ? (side < 0 ? hx0 - w - 3 : hx1 + 3) : (side < 0 ? hx0 : hx1 - w);
          ctx.drawImage(art, 0, 0, art.width, art.height, xx, ty, w, hh);
        }
      }
      // the pie cooling on the sill
      if (H.pie) { const sp = SC.props.pie; ctx.drawImage(sp.c, sx(L.sill.x) - sp.ax, sy(L.house.front) - L.window.z0 + 2 - sp.ay); }
      // the lantern by the door
      SC.lantern(ctx, sx(L.lantern.x), sy(L.house.front) - L.lantern.z + 8, H.lantern, t);
      // the landing's night-light (a tiny candle in a glass, lit by Mom at bedtime, all night): its glow in the little
      // upstairs window (L.landingWindow, painted glass in the cottage art). env-art's drawHouse draws the same
      if (L.landingWindow && (H.nightLight ?? 0) > 0.05) {
        const LW = L.landingWindow, gx = sx(LW.x) - 4, gy = sy(L.house.front) - LW.z0 - 5, f = Math.sin(t * 7.3) + Math.sin(t * 11.1) > 1.2;
        ctx.globalAlpha = 0.55 * H.nightLight; px(gx - 1, gy - 1, 4, 4, "#c8803a"); ctx.globalAlpha = 1;
        px(gx, gy, 2, 2, f ? "#ffe08a" : "#ffc860");
      }
    }
    // who's in the living room, seen through the big window: whoever is really in there (vil.indoorView: Mom at her
    // chores about the kitchen, walking to the door; GrandPip in his armchair at bedtime), Biscuit at his feet. The room
    // has depth: each is drawn at their depth (nearer the window = bigger and lower in the pane; at the back = small,
    // dimmer, behind the table and counter: the room painter calls this twice, "far" before them and "near" after)
    const putIndoor = (o, fl, list) => {
      for (const q of list) {
        if (q.yarn) { V.Patches?.drawYarn(ctx, o.x + q.dx, fl + q.fy, q.sc, q.sc, q.yarn, "big"); continue; }   // (Patches' ball on the kitchen floor: shared/village-patches.js)
        const fr = npcFrame(q.n); if (!fr) continue;
        const sc = q.sc ?? 1, x = Math.round(o.x + q.dx - fr.ax * sc), y = Math.round(fl + (q.fy ?? q.dy ?? 0) - fr.ay * sc);
        ctx.save(); ctx.imageSmoothingEnabled = false; if (q.shade) ctx.filter = `brightness(${(1 - q.shade).toFixed(2)})`;
        ctx.drawImage(fr.c, x, y, Math.round(fr.c.width * sc), Math.round(fr.c.height * sc)); ctx.restore();
      }
    };
    function drawInside(o, sp, layer = "far") {
      const H = vil.house, inside = H.inside;
      const d = vil.npcs.biscuit, fl = sp.floor + 3;
      const put = (fake, x, y, sc = 1) => { const fr = npcFrame(fake); ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(fr.c, Math.round(x - fr.ax * sc), Math.round(y - fr.ay * sc), Math.round(fr.c.width * sc), Math.round(fr.c.height * sc)); ctx.restore(); };
      if (layer === "far" && inside.biscuit === "feet" && inside.grandpip !== "asleep") put({ ...d, act: "nap", actT: t, dir: "W", look: "W", face: "sleep", visible: true }, sp.armchair.x + 12, fl + 2, 0.7);
      putIndoor(o, fl, vil.indoorView("window").filter((q) => (layer === "far") === q.far));
    }
    // GrandPip's little window: the living room behind it now (layout pass, Oct 2026): whoever's by the hearth or in Mom's
    // rocker, far then near (his own room is behind the hearth wall, out of sight)
    function drawGpRoom(o, sp, layer = "far") { putIndoor(o, sp.floor + 3, vil.indoorView("gpWindow").filter((q) => (layer === "far") === q.far)); }
    // upstairs: Mom's room, a candle; at night, Mom asleep with the quilt rising and falling
    function drawBedroom(o, sp) {
      const H = vil.house;
      if (H.inside.mom === "bed" || H.inside.mom === "asleep") {
        const breath = Math.round((sin(t * 1.8) + 1) / 2), bx = sp.bed.x, by = sp.bed.y;
        px(bx, by - 3, 5, 4, "#f6c19c"); px(bx, by - 4, 5, 2, "#e65f5f");
        px(bx + 4, by - 1 - breath, sp.w - 17, 3 + breath, "#9ac0f2"); for (let i = 4; i < sp.w - 13; i += 3) px(bx + i, by - 1 - breath, 1, 3 + breath, "#f29a9a");
      }
    }
    // (2026-10-10) the season's trees and bushes (Village.Seasons.trees(): null while no look is set up: as painted)
    const treeSeason = () => V.Seasons?.trees?.() ?? null;
    const seasonArt = (a) => { const ts = treeSeason(); return ts && SC.seasonal ? SC.seasonal(a, ts) : a; };
    function drawTree(tr, art0, swayK = 1, wob = 0, fruit = null, fruitKind = null) {
      const art = seasonArt(art0), x = sx(tr.x), y = sy(tr.y);
      const wind = (vil.wind ?? 0.3), ph = tr.ph ?? 0;
      shadow(tr.x, tr.y + 1, art.w * 0.34, 0.22);
      ctx.drawImage(art.trunk, x - art.ax, y - art.ay);
      // Pip (or anyone in the family) behind the leaves: the canopy goes see-through so he never gets lost
      const behind = (q) => q.y < tr.y - 2 && Math.abs(sx(q.x) - x) < art.w * 0.45 && sy(q.y) - (q.z ?? 0) - 20 < y - art.h * 0.28 && sy(q.y) > y - art.ay;
      const mode = V.SeeThrough ? "managed" : game.settings?.treeView ?? "outline";   // (seeing through it: shared/village-seethrough.js, F.draw below)
      const hidden = behind(pc) || Object.values(vil.npcs).some((n) => n.visible && n.id !== "patches" && n.id !== "soot" && behind(n));
      if (hidden && mode === "fade") ctx.globalAlpha = 0.42;
      if (mode === "outline" && behind(pc)) pipBehindTree = true;
      const G = vil.groove, gs = G?.amt ? G.sway : 0, gp = G?.amt ? G.pulse : 0;
      art.layers.forEach((c, i) => {
        const sway = Math.round((sin(t * (0.9 + i * 0.25) + ph + i) * (0.6 + i * 0.5) * (0.4 + wind) + wob * (2 + i) + gs * (0.6 + i * 0.7)) * swayK), bob = Math.round(sin(t * 1.3 + ph + i * 2) * 0.6 * wind - gp * (i ? 1 : 0));
        ctx.drawImage(c, x - art.ax + sway, y - art.ay + bob);
      });
      ctx.globalAlpha = 1;
      if (art.season === "autumn") {   // (a few leaves falling from it, round and round)
        const top = y - art.ay + art.h * 0.4, fall = art.ay - art.h * 0.4, LC = ["#f0b23a", "#e8823a", "#d4523a"];
        for (let k = 0; k < 3; k++) { const q = ((t * 0.18 + ph * 0.37 + k * 0.33) % 1 + 1) % 1, lx = x + Math.round((((ph * 7 + k * 13) % 10) / 10 - 0.5) * art.w * 0.6 + sin(t * 1.7 + k * 2 + ph) * 4 * q), ly = Math.round(top + q * fall); px(lx, ly, sin(t * 3 + k) > 0 ? 2 : 1, sin(t * 3 + k) > 0 ? 1 : 2, LC[k]); }
      }
      if (fruit) {
        const sway = Math.round((sin(t * 1.4 + ph + 2) * 1.6 * (0.4 + wind) + wob * 6 + gs * 1.8));
        for (const f of fruit) {
          if (f.grow <= 0.05) continue;
          const fx0 = x + Math.round(f.u * art.w * 0.3) + sway, fy0 = y - art.ay + Math.round(art.h * (0.5 - f.v * 0.32));
          const r = f.grow < 0.5 ? 2 : 3;
          if (fruitKind === "apple") { px(fx0 - r, fy0 - r, r * 2 + 1, r * 2, "#e2475a"); px(fx0 - r, fy0 - r, 1, 1, "#ff9a9a"); px(fx0, fy0 - r - 1, 1, 1, "#6b4426"); ctx.strokeStyle = "#1d1630"; }
          else { px(fx0 - r + 1, fy0 - r - 1, r * 2 - 1, r, "#cfd65a"); px(fx0 - r, fy0 - 1, r * 2 + 1, r + 1, "#cfd65a"); px(fx0 - r, fy0 - 1, 1, 1, "#f6f6b0"); px(fx0, fy0 - r - 2, 1, 1, "#6b4426"); }
        }
      }
    }
    function drawItem(it) {
      if (!it.visible) return;
      const sp = SC.props[it.kind]; if (!sp) return;
      ctx.drawImage(sp.c, sx(it.x) - sp.ax, sy(it.y) - Math.round(it.z ?? 0) - sp.ay);
    }
    function drawRig(fr, x, y, z, extraY = 0) { ctx.drawImage(fr.c, sx(x) - fr.ax, sy(y) - Math.round(z) - fr.ay + extraY); }
    // Biscuit right inside his dog house (n.den "in"): seen only through its arched doorway (L.dogHouse.door: w × h, the top a
    // half-circle; the same opening scenery3d paints), in its shade. render2d does the same at its zoom
    const denC = document.createElement("canvas"), denX = denC.getContext("2d");
    function drawInDen(fr, n) {
      const D = L.dogHouse, X = sx(D.x), Y = sy(D.front), r = D.door.w / 2, h = D.door.h;
      denC.width = fr.c.width; denC.height = fr.c.height; denX.drawImage(fr.c, 0, 0);
      denX.globalCompositeOperation = "source-atop"; denX.fillStyle = "rgba(26,14,22,0.5)"; denX.fillRect(0, 0, denC.width, denC.height); denX.globalCompositeOperation = "source-over";
      ctx.save(); ctx.beginPath();
      for (let j = 0; j < h; j++) { const z = j + 0.5, hw = z < h - r ? r : Math.sqrt(Math.max(0, r * r - (z - (h - r)) ** 2)), a = Math.ceil(-0.5 - hw), b = Math.floor(hw - 0.5) + 1; if (b > a) ctx.rect(X + a, Y - j, b - a, 1); }
      ctx.clip(); ctx.drawImage(denC, sx(n.x) - fr.ax, sy(n.y) - Math.round(n.z) - fr.ay); ctx.restore();
    }
    // an arrow as a little line of pixels pointing along (dx, dy) on screen, tilted up by "lift" (stuck: tilted into the ground)
    // (col, look: an arrow's own colours, or a bolt, a stone, a javelin, a knife: shared/village-ranged.js, gear wave G3)
    function arrowPx(x, y, dx, dy, len = 11, stuckDepth = 0, col = null, look = null) {
      if (look && look !== "arrow" && V.Ranged?.paintShot) { V.Ranged.paintShot((X, Y, c) => px(X, Y, 1, 1, c), x, y, dx, dy, look, len, stuckDepth, col); return; }
      const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      for (let i = stuckDepth; i < len; i++) { const X = Math.round(x - ux * i), Y = Math.round(y - uy * i); px(X, Y, 1, 1, i < 2 ? (col?.t ?? "#c8ccd8") : i > len - 3 ? (col?.f ?? "#ff7a7a") : "#b47c46"); if (i > len - 3) { px(X + Math.round(uy), Y - Math.round(ux), 1, 1, col?.f ?? "#ff7a7a"); } }
      px(Math.round(x), Math.round(y), 1, 1, col?.t ?? "#e8ecf4");
    }
    const screenDir = (vx, vy, lift = 0) => [vx, vy - lift];
    function drawStuck(o) {
      for (const s of o.stuck ?? []) {
        const X = sx(o.x) + Math.round(s.dx * 0.6), Y = sy(o.y) - Math.round(s.z) + Math.round((o.wobble ?? 0) * 3);
        const [dx, dy] = screenDir(s.vx, s.vy * 0.6, 0.15);
        arrowPx(X - Math.round(dx * 2), Y - Math.round(dy * 2), dx, dy, 10, 2, s.col, s.look);
      }
    }
    function drawWorldObj(o) {
      if (o.held) return;
      if (o.kind === "fruitTree" || o.kind === "bigTree") return;
      if (o.kind === "arrow" && o.stuckIn) { const [dx, dy] = screenDir(o.vx ?? 1, (o.vy ?? 0) * 0.6, -(o.tilt ?? 0.4)); arrowPx(sx(o.x), sy(o.y) - 1, dx, dy, 11, 2, o.col); return; }
      if (o.kind === "feather") { const sp = propCanvas(P.Props.key?.(o) ?? "feather"); if (!sp) return; ctx.save(); ctx.translate(sx(o.x), sy(o.y) - Math.round(o.z ?? 0) - 2); ctx.rotate(Math.round((o.rock ?? 0) * 3) / 6); ctx.drawImage(sp.c, -sp.ax, -3); ctx.restore(); return; }
      if (o.kind === "yarn") {
        const sp = propCanvas("yarn"); if (!sp) return;
        // the string it's left behind as it rolled
        if ((o.string ?? 0) > 0.05) { const lk = V.YarnBall?.lookOf("yarn"), sA = lk?.base ?? "#e9dcc0", sB = lk?.strand ?? "#a88e64", n = Math.round(o.string * 22); for (let i = 0; i < n; i++) px(sx(o.x) - 4 - i, sy(o.y) - 1 + Math.round(Math.sin(i * 0.7 + (o.ox ?? 0)) * 1.5), 1, 1, i % 4 ? sA : sB); }
        // (rolling round the ball's own centre: the shared yarn ball painter's sprite, shared/yarn-ball.js)
        ctx.save(); ctx.translate(sx(o.x), sy(o.y) - 4); ctx.rotate(Math.round((o.roll ?? 0) * 4) / 4); ctx.drawImage(sp.c, -Math.round(sp.cx ?? sp.ax), -Math.round(sp.cy ?? 4)); ctx.restore(); return;
      }
      if (o.kind === "stick" && o.falling) { const sp = propCanvas("stick"); ctx.save(); ctx.translate(sx(o.x), sy(o.y) - Math.round(o.z ?? 0) - 2); ctx.rotate(o.ang ?? 0); ctx.drawImage(sp.c, -sp.ax, -3); ctx.restore(); return; }
      if (o.kind === "dummy") {
        drawStuckLater.push(o);
        const G = vil.groove, gl = G?.amt ? G.sway * 0.08 : 0;
        if (o.broken && V.Letter?.drawBrokenDummy) { const sp = propCanvas("dummy"); if (sp) V.Letter.drawBrokenDummy(ctx, sp.c, sx(o.x), sy(o.y), sp.ax, sp.ay, game.t, o); return; }   // (broken in the storm: letter.js)
        const sp = propCanvas("dummy"); const bx = sx(o.x) - sp.ax, by = sy(o.y) - sp.ay, sq = o.squish > 0 || (G?.pulse ?? 0) > 0.6 ? 1 : 0;
        for (let r = 0; r < sp.h; r++) { const off = Math.round((o.wobble ?? 0) * Math.max(0, sp.ay - r) * 0.5 + gl * Math.max(0, sp.ay - r)); ctx.drawImage(sp.c, 0, r, sp.w, 1, bx + off, by + r + (r < 24 ? sq : 0), sp.w, 1); }
        return;
      }
      const sp = propCanvas(P.Props.key?.(o) ?? o.kind); if (!sp) return;   // (a knitted piece in its own colors: knit-wear.js)
      ctx.drawImage(sp.c, sx(o.x) - sp.ax, sy(o.y) - Math.round(o.z ?? 0) - sp.ay);
      if (o.holes) V.Worms?.drawHoles?.(ctx, o, sx, sy, 1);   // (the worm holes in a fallen fruit)
      if (o.kind === "bed" && !(pc.using === o && ["lying", "lieDown", "getUp"].includes(pc.state))) drawBlanket(o, 1);
    }
    const propC = {};
    const propCanvas = (kind) => propC[kind] ??= (() => { const sp = P.Props.sprite(kind); if (!sp) return null; return { c: P.Rig.toCanvas({ w: sp.w, h: sp.h, px: sp.px }), ...sp }; })();
    // the blanket, pulled up as far as `cover` says (0 = folded at the foot of the bed, 1 = up to his chin)
    const blankets = new Map();
    function blanketCanvas(k) {
      const step = Math.round(k * 8); if (blankets.has(step)) return blankets.get(step);
      const Pc = P.Props.canvas(54, 30), Bl = ["#b7a6ff", "#9886ec", "#6857bd", "#433685"];
      const top = Math.round(41 - (41 - 24) * step / 8);
      for (let y = 8; y < 21; y++) for (let x = top; x < 46; x++) { const edge = y >= 19, stripe = ((x - top) % 7) < 2; Pc.set(x, y, edge ? Bl[2] : stripe ? Bl[0] : y < 10 ? Bl[0] : Bl[1]); }
      Pc.rect(top - 2, 8, 3, 13, "#f1e8d6"); Pc.rect(top - 2, 8, 1, 13, "#fffaf0"); Pc.rect(top, 8, 1, 13, "#d9cdb6");
      if (step < 4) for (let x = 38; x < 46; x++) Pc.set(x, 7, Bl[1]);     // bunched up at the foot
      Pc.rect(top, 21, 46 - top, 1, Bl[3]); Pc.outline();
      const c = { c: P.Rig.toCanvas({ w: Pc.w, h: Pc.h, px: Pc.px }), ax: 27, ay: 26 }; blankets.set(step, c); return c;
    }
    function drawBlanket(o, cover, breathe = 0) { const b = blanketCanvas(cover); ctx.drawImage(b.c, sx(o.x) - b.ax, sy(o.y) - b.ay - breathe); }
    function drawPip() {
      const fr = pipFrame();
      game.after?.note?.("3d", "pip", fr.c, fr.ax, fr.ay);   // (for the reflections in the puddles: aftermath.js)
      const x = sx(pc.x) - fr.ax, y = sy(pc.y) - Math.round(pc.z + (pc.ground ?? 0)) - fr.ay + (vil.pipInRocker ? Math.round(V.Rocker.sit(V.rockStep(vil.chair2?.rock), V.Rocker.yaw("mom")).dy) : 0);   // (in Mom's rocker: with its seat)
      V.Held?.paint3d?.(game, ctx, fr, x, y, propCanvas, 0);
      ctx.drawImage(fr.c, x, y);
      V.Held?.paint3d?.(game, ctx, fr, x, y, propCanvas, 1);   // (a small thing in his hand: held.js)
      if (pc.carrying) {
        const sp = propCanvas(P.Props.key?.(pc.carrying) ?? pc.carrying.kind); if (sp) {
          const a = fr.anchors, hx = (a.handL.x + a.handR.x) / 2, hy = (a.handL.y + a.handR.y) / 2;
          if (pc.dir.includes("N")) ctx.globalCompositeOperation = "destination-over";
          ctx.drawImage(sp.c, Math.round(x + hx - sp.ax), Math.round(y + hy - sp.ay + 3));
          ctx.globalCompositeOperation = "source-over";
        }
      }
      if (pc.gum) V.Gum?.draw3d(ctx, x, y, fr);   // (a bubblegum bubble at his lips: gum.js)
      return fr;
    }
    let drawStuckLater = [], pipBehindTree = false;
    // Pip seen through the leaves: a soft, light outline and a ghost of him (the tree itself stays solid)
    const silC = document.createElement("canvas"), silX = silC.getContext("2d");
    function drawSilhouette(fr, x, y) {
      silC.width = fr.c.width + 2; silC.height = fr.c.height + 2;
      silX.clearRect(0, 0, silC.width, silC.height);
      for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) silX.drawImage(fr.c, dx, dy);
      silX.globalCompositeOperation = "source-in"; silX.fillStyle = "#fff6c8"; silX.fillRect(0, 0, silC.width, silC.height);
      silX.globalCompositeOperation = "destination-out"; silX.drawImage(fr.c, 1, 1); silX.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 0.9; ctx.drawImage(silC, x - 1, y - 1);
      ctx.globalAlpha = 0.28; ctx.drawImage(fr.c, x, y); ctx.globalAlpha = 1;
    }
    // (2026-10-10) winter's snow on the posts and rails (Village.Seasons.roofs(): 0–1, eased at the season's change; 0 with
    // no look set up, and then nothing here draws): paint(S0, S1) inside, at that much
    const SNOW = V.Seasons?.SNOW_C ?? ["#f6f9fc", "#e2eaf2", "#c4d2e0"];
    function snowy(paint) { const k = V.Seasons?.roofs?.() ?? 0; if (!(k > 0.01)) return; const a = ctx.globalAlpha; ctx.globalAlpha = a * Math.min(1, k); paint(SNOW[0], SNOW[1]); ctx.globalAlpha = a; }
    function drawLaundry() {
      const Ln = L.line, y = sy(Ln.y), x0 = sx(Ln.x0), x1 = sx(Ln.x1), top = y - Ln.h;
      for (const x of [x0, x1]) { px(x - 2, top - 1, 4, Ln.h + 1, "#8a5a30"); px(x - 6, top, 13, 2, "#6a4026"); px(x - 1, top, 1, Ln.h, "#b47c46"); }
      snowy((S0, S1) => { for (const x of [x0, x1]) { px(x - 6, top - 1, 13, 1, S0); px(x - 5, top - 2, 11, 1, S0); px(x - 6, top, 13, 1, S1); } });
      const wind = vil.wind ?? 0.3;
      for (let x = x0; x <= x1; x++) { const k = (x - x0) / (x1 - x0); px(x, top + 1 + Math.round(sin(k * Math.PI) * 4) + Math.round(vil.lineDip?.(Ln.x0 + (Ln.x1 - Ln.x0) * k) ?? 0), 1, 1, "#e8e0d0"); }   // (dipping under the birds on it)
      for (const l of vil.laundry ?? []) {
        if (l.hung <= 0.02) continue;
        const lx = sx(l.x), k = (l.x - L.line.x0) / (L.line.x1 - L.line.x0), ly = top + 2 + Math.round(sin(k * Math.PI) * 4);
        const wd = l.kind === "sheet" ? 18 : l.kind === "socks" ? 5 : l.kind === "apron" ? 11 : 12, ht = Math.round((l.kind === "sheet" ? 24 : l.kind === "socks" ? 8 : 15) * l.hung);
        for (let r = 0; r < ht; r++) { const off = Math.round(sin(t * 2.4 + l.x * 0.3 + r * 0.25) * (r / Math.max(1, ht)) * (0.8 + wind * 3)); px(lx - wd / 2 + off, ly + r, wd, 1, r === ht - 1 ? "#c8c0b4" : r % 6 === 5 ? "#e6dfd4" : l.col); px(lx + wd / 2 - 1 + off, ly + r, 1, 1, "#b8b0a4"); if (l.kind === "shirt" && r < 5) { px(lx - wd / 2 - 3 + off, ly + r, 3, 1, l.col); px(lx + wd / 2 + off, ly + r, 3, 1, l.col); } }
        px(lx - wd / 2 + 1, ly - 2, 1, 3, "#b47c46"); px(lx + wd / 2 - 2, ly - 2, 1, 3, "#b47c46");
      }
    }
    function drawFence() {
      const F = L.fence, posts = [];
      for (let y = F.y0; y <= F.y1; y += 14) posts.push([F.x, y]);
      for (let x = F.x + 18; x <= F.x1; x += 18) posts.push([x, F.yB]);
      return posts.map(([x, y], i) => ({ y, d: () => {
        const X = sx(x), Y = sy(y);
        px(X - 2, Y - 22, 4, 22, "#8a5a30"); px(X - 2, Y - 22, 1, 22, "#b47c46"); px(X + 1, Y - 22, 1, 22, "#6a4026"); px(X - 3, Y - 23, 6, 1, "#6a4026"); px(X - 2, Y - 24, 4, 1, "#8a5a30");
        const nx = posts[i + 1], along = nx && (nx[0] === x || nx[1] === y); if (along) { const X2 = sx(nx[0]), Y2 = sy(nx[1]); for (const hgt of [8, 16]) { const n = Math.max(Math.abs(X2 - X), Math.abs(Y2 - Y)); for (let k = 0; k <= n; k++) { const xx = X + (X2 - X) * k / n, yy = Y + (Y2 - Y) * k / n - hgt; px(xx, yy, 1, 1, "#d8a066"); px(xx, yy + 1, 1, 2, k % 9 === 0 ? "#8a5a30" : "#b47c46"); px(xx, yy + 3, 1, 1, "#6a4026"); } } }
        snowy((S0, S1) => { px(X - 2, Y - 26, 4, 1, S0); px(X - 3, Y - 25, 6, 1, S0); px(X - 3, Y - 24, 6, 1, S1);
          if (along) { const X2 = sx(nx[0]), Y2 = sy(nx[1]); for (const hgt of [8, 16]) { const n = Math.max(Math.abs(X2 - X), Math.abs(Y2 - Y)); for (let k = 2; k <= n - 2; k++) { const xx = X + (X2 - X) * k / n, yy = Y + (Y2 - Y) * k / n - hgt; px(xx, yy - 1, 1, 1, S0); px(xx, yy, 1, 1, S1); } } } });
      } }));
    }
    const fence = drawFence();
    // ---- by the road: a split-rail fence along the far verge, the signpost at the footpath, a few grey stones
    const roadThings = (() => {
      const Rd = L.road, F = Rd.fence, out = [], posts = [];
      for (let x = F.x0; x <= F.x1 + 0.5; x += F.step) posts.push(x);
      posts.forEach((x, i) => out.push({ y: F.y, d: () => {
        const X = sx(x), Y = sy(F.y), lean = (i * 7) % 3 - 1;
        px(X - 2, Y - 16, 4, 16, "#8a5a30"); px(X - 2, Y - 16, 1, 16, "#b47c46"); px(X + 1, Y - 16, 1, 16, "#6a4026"); px(X - 2 + lean, Y - 17, 4, 1, "#6a4026");
        if (i < posts.length - 1) { const X2 = sx(posts[i + 1]); for (const hgt of [6, 12]) { const sag = (k) => Math.round(sin(k * Math.PI) * (hgt === 6 ? 1 : 0)); for (let xx = X + 2; xx < X2 - 2; xx++) { const k = (xx - X) / (X2 - X), yy = Y - hgt + sag(k); px(xx, yy, 1, 1, "#d8a066"); px(xx, yy + 1, 1, 1, (xx - X) % 9 === 4 ? "#8a5a30" : "#b47c46"); px(xx, yy + 2, 1, 1, "#6a4026"); } } }
        snowy((S0, S1) => { px(X - 2 + lean, Y - 19, 4, 1, S0); px(X - 2 + lean, Y - 18, 4, 1, S0);
          if (i < posts.length - 1) { const X2 = sx(posts[i + 1]); for (const hgt of [6, 12]) for (let xx = X + 3; xx < X2 - 3; xx++) { const yy = Y - hgt + Math.round(sin((xx - X) / (X2 - X) * Math.PI) * (hgt === 6 ? 1 : 0)); px(xx, yy - 1, 1, 1, S0); px(xx, yy, 1, 1, S1); } } });
      } }));
      // the signpost: one board pointing west, one east (a few dark letters on each)
      out.push({ y: Rd.sign.y, d: () => {
        const X = sx(Rd.sign.x), Y = sy(Rd.sign.y);
        shadow(Rd.sign.x, Rd.sign.y, 4, 0.22);
        px(X - 1, Y - 26, 3, 26, "#8a5a30"); px(X - 1, Y - 26, 1, 26, "#b47c46"); px(X + 1, Y - 26, 1, 26, "#6a4026");
        const board = (x0, y0, w, dir) => {
          px(x0, y0, w, 5, "#d8ae7c"); px(x0, y0, w, 1, "#ecc898"); px(x0, y0 + 4, w, 1, "#93683e");
          const tx = dir < 0 ? x0 - 1 : x0 + w; px(tx, y0 + 1, 1, 3, "#d8ae7c"); px(tx + dir, y0 + 2, 1, 1, "#b88a58");      // the arrow's point
          for (let i = 2; i < w - 2; i++) if (i % 3 !== 1) px(x0 + i, y0 + 2, 1, 1, "#5e3f24");
        };
        board(X - 13, Y - 25, 13, -1); board(X + 1, Y - 18, 13, 1);
        snowy((S0, S1) => { px(X - 1, Y - 28, 3, 2, S0); for (const [x0, y0] of [[X - 13, Y - 25], [X + 1, Y - 18]]) { px(x0, y0 - 1, 13, 1, S0); px(x0 + 1, y0 - 2, 11, 1, S0); px(x0, y0, 13, 1, S1); } });
      } });
      for (const r of Rd.rocks) out.push({ y: r.y, d: () => {
        const X = sx(r.x), Y = sy(r.y), w = Math.round(r.r);
        px(X - w, Y - 2, w * 2, 2, "#8a8f96"); px(X - w + 1, Y - 3, w * 2 - 2, 1, "#a9adb3"); px(X - w + 2, Y - 4, w * 2 - 4 > 0 ? w * 2 - 4 : 1, 1, "#c8ccd2");
        px(X, Y - 2, w, 2, "#767b82"); px(X - w, Y, w * 2, 1, "rgba(30,40,30,.25)");
      } });
      return out;
    })();

    // ---------------------------------------------------------------------------------------------- one frame
    let lastDrawAt = 0, justSwitched = true, sootLimbs = null;
    // ---- indoors (shared/village-house.js): the floor Pip is on instead of the yard, the same 3/4 camera on him
    // (clamped to the floor), the same rig frames, depth-sorted with the furniture (shared/village-house-draw.js, the
    // painter both styles share); the light is the house's own (its flames, the daylight at the windows)
    function drawIndoors(dt) {
      const Bi = V.HouseDraw.bounds(game);
      camX = Math.round(pc.x); camY = Math.round(pc.y);
      { const sc = V.SceneFx?.camAt(game, camX, camY); if (sc) { camX = sc.x; camY = sc.y; } }   // (a cutscene's camera: pans, follows, framing; null = on Pip as always: shared/village-scene-fx.js)
      { const top = Bi.y0 + H * 0.56, bottom = Bi.y1 - H * 0.44, left = Bi.x0 + W / 2, right = Bi.x1 - W / 2;
        camX = left > right ? Math.round((Bi.x0 + Bi.x1) / 2) : Math.round(Math.max(left, Math.min(right, camX)));
        camY = top > bottom ? Math.round((Bi.y0 + Bi.y1) / 2) : Math.round(Math.max(top, Math.min(bottom, camY))); }
      { const cc = V.HouseDraw.cam?.(game, camX, camY); if (cc) { camX = cc.x; camY = cc.y; } }   // (eased across a floor change on the stairs)
      const ox = shake ? Math.round(rnd(-shake, shake)) : 0, oy = shake ? Math.round(rnd(-shake, shake)) : 0;
      shake = Math.max(0, shake - dt * 12);
      ctx = ctx0; ctx.fillStyle = "#120e18"; ctx.fillRect(-4, -4, W + 8, H + 8);
      ctx = lctx; ctx.clearRect(0, 0, W, H); ctx.save(); ctx.translate(ox, oy);
      let pipFr = null;
      V.HouseDraw.draw({ style: "3d", ctx, k: 1, sx, sy, game,
        drawFamily: (q) => { const cat = q.id === "patches" || q.id === "biscuit"; if (!q.seated && !(q.z > 3)) shadow(q.x, q.y, q.id === "biscuit" ? 9 : cat ? 5 : 7); const fr = npcFrame(q); if (fr) drawRig(fr, q.x, q.y, q.z ?? 0); },
        drawPip: () => { if (!["sitting", "sitDown"].includes(pc.state)) shadow(pc.x, pc.y, Math.max(4, 9 - pc.z * 0.12)); pipFr = drawPip(); } });
      for (const p of parts) drawPart(p);
      for (const p of vil.parts) V.Sky.drawParticle(ctx, p, sx, sy);
      ctx.restore();
      const amb = game.house.ambient(), dark = 1 - Math.min(...amb);
      const lights = V.HouseDraw.lights(game, (x) => sx(x) + ox, (y) => sy(y) + oy, 1);
      light.apply(lctx, W, H, amb, lights);
      ctx0.drawImage(layer, 0, 0);
      ctx = ctx0;
      if (dark > 0.15) for (const l of lights) if (l.flame) light.halo(ctx, l.x, l.y, l.halo?.r ?? 6, l.halo?.color ?? [255, 210, 130], (l.halo?.a ?? 0.25) * dark * l.k);   // (a light's own halo: PLAN §8.1)
      if (V.SwordFx) V.SwordFx.paint(ctx, (x, y, z) => [sx(x) + ox, sy(y) - z + oy], 1, game, W, H, null);
      for (const w of words) { const kk = w.t / 0.8, y = sy(w.y) - w.z - kk * 12, s2 = w.big ? 2 : 1, tw = textW(w.text, s2), q = V.Labels ? V.Labels.clear(w, Math.round(sx(w.x) - tw / 2), Math.round(y), tw, 6 * s2) : { x: Math.round(sx(w.x) - tw / 2), y: Math.round(y) }; ctx.globalAlpha = Math.max(0, 1 - kk * kk); FONT_TEXT(ctx, w.text, q.x, q.y, w.color, s2); ctx.globalAlpha = 1; }
      drawHud(dt);
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (["straw", "drop", "speck"].includes(p.type)) { p.vz -= 300 * dt; if (p.z < 0) { p.z = 0; p.vz = 0; p.vx *= 0.4; p.vy *= 0.4; } } if (p.type === "dust") { p.vx *= 0.9; p.vy *= 0.9; p.vz *= 0.9; } }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
      for (let i = words.length - 1; i >= 0; i--) { words[i].t += dt; if (words[i].t > 0.8) words.splice(i, 1); }
      if ((pc.state === "sleep" || (pc.state === "lying" && pc.anim === "lieSleep")) && Math.random() < dt * 1.1) vil.parts.push({ type: "zzz", x: pc.x + 4, y: pc.y, z: pc.z + (pc.ground ?? 0) + 26, vx: 7, vy: 0, vz: 10, t: 0, life: 1.6 });
      if ((pc.state === "pant" || (pc.exhausted && Math.random() < 0.3)) && Math.random() < dt * 3) fx("sweat", { n: 1 });
      if (pc.mood === "excited" && Math.random() < dt * 4) fx("sparkle", { n: 1 });
      return pipFr;
    }
    function draw(dt) {
      // the shared game clock (not one of our own), so a switch between styles never jumps the wind, the leaves, the beat
      const nowMs = performance.now(); justSwitched = nowMs - lastDrawAt > 250; lastDrawAt = nowMs;
      if (justSwitched) { parts.length = 0; }
      t = game.t; fit(); misses = 0; syncBudget = V.r3syncBudget ?? 2;
      V.Labels?.frame(game, W, H);   // (creator C39: the words keep clear of the speech bubbles: shared/village-labels.js)
      if (pc.inside && game.house && V.HouseDraw) { drawIndoors(dt); return; }   // (inside the cottage: shared/village-house.js)
      camX = Math.round(pc.x); camY = Math.round(pc.y);
      { const sc = V.SceneFx?.camAt(game, camX, camY); if (sc) { camX = sc.x; camY = sc.y; } }   // (a cutscene's camera: pans, follows, framing; null = on Pip as always: shared/village-scene-fx.js)
      const top = B.y0 - (B.sky ?? 0) + H * 0.56, bottom = B.y1 - H * 0.44, left = B.x0 + W / 2, right = B.x1 - W / 2;
      camX = left > right ? Math.round((B.x0 + B.x1) / 2) : Math.round(Math.max(left, Math.min(right, camX)));
      camY = top > bottom ? Math.round((B.y0 + B.y1) / 2) : Math.round(Math.max(top, Math.min(bottom, camY)));
      const ox = shake ? Math.round(rnd(-shake, shake)) : 0, oy = shake ? Math.round(rnd(-shake, shake)) : 0;
      shake = Math.max(0, shake - dt * 12);
      const st = vil.clock.st, wx = vil.weather?.st;
      // the sky behind everything (unlit: it IS the light)
      ctx = ctx0; ctx.save(); ctx.translate(ox, oy);
      ctx.fillStyle = "#141638"; ctx.fillRect(-4, -4, W + 8, H + 8);
      const horizon = sy(B.y0);
      if (horizon > 0) { sky.draw(ctx, W, horizon, horizon, t, camX, st); if (wx && wx.clouds > 0.3) { ctx.fillStyle = `rgba(120,128,150,${(wx.clouds - 0.3) * 0.55})`; ctx.fillRect(0, 0, W, horizon + 2); } }
      ctx.restore();
      // the world, on its own layer (lit afterwards)
      ctx = lctx; ctx.clearRect(0, 0, W, H); ctx.save(); ctx.translate(ox, oy);
      ctx.drawImage(ground, sx(B.x0), sy(B.y0));
      garden();
      game.treasure?.drawGround?.(ctx, sx, sy, 1, "3d");   // (dug holes, treasure.js)
      game.after?.drawGround?.(ctx, sx, sy, 1, "3d");   // (the morning after the storm: puddles and their reflections, strewn leaves: aftermath.js)
      V.Terrain?.drawGround?.(ctx, sx, sy, 1, "3d", t, L);   // (C65: ripples on the map's ponds and creeks)
      // shadows
      for (const n of (game.extraNpcs?.length ? Object.values(vil.npcs).concat(game.extraNpcs) : Object.values(vil.npcs))) if (n.visible && !n.den && n.sortY == null && !V.GroupScenes?.hides?.(n.id) && !V.Interactions?.hides?.(n.id)) { const cat = n.id === "patches" || n.id === "soot", side = /E|W/.test(n.look ?? n.dir ?? "S") && !/^[NS]$/.test(n.look ?? n.dir); shadow(n.x, n.y, n.id === "biscuit" ? (side ? 15 : 9) : cat ? (side ? 8 : 5) : n.seated ? 0 : 7, n.z > 0.5 && (cat || n.id === "biscuit") ? 0.18 : 0.28); }
      for (const o of world.all()) if (!o.held && ["dummy", "club", "sword", "apple", "pear", "sack", "chair"].includes(o.kind)) shadow(o.x, o.y, o.kind === "dummy" ? 8 : 4);
      if (!V.GroupScenes?.hides?.("pip") && !V.Interactions?.hides?.("pip")) shadow(pc.x, pc.y - (pc.ground ?? 0), Math.max(4, 9 - pc.z * 0.12));
      for (const p of parts) if (p.type === "dust" && p.z < 1) drawPart(p);
      // everything standing, by ground y
      const ents = [];
      ents.push({ y: L.house.front - 0.5, d: drawCottage, occ: "house" });   // (occ: it can hide Pip: shared/village-seethrough.js)
      ents.push({ y: L.porch.y1 + 0.2, d: () => { const X = sx(L.porch.x0) - 2, Y = sy(L.porch.y1) - L.porch.z - SC.rail.h + 4; ctx.drawImage(SC.rail.c, X, Y); V.Seasons?.drawCap?.(ctx, SC.rail.c, X, Y, { out: "#1d1630", key: "rail" }); } });
      ents.push({ y: L.chair.y - 0.2, d: () => { const r = SC.rocker(Math.max(-4, Math.min(4, Math.round(vil.chair.rock * 4))), vil.strawHat?.at === "chair"); ctx.drawImage(r.c, sx(L.chair.x) - r.ax, sy(L.chair.y) - L.porch.z - r.ay + 2); } });
      // GrandPip's straw-hat peg on the porch wall, left of the door (the hat on it, or bare while he wears it)
      if (L.hatPeg) ents.push({ y: L.house.front - 0.4, d: () => { const pg = SC.hatPeg(vil.strawHat?.at === "peg"); ctx.drawImage(pg.c, sx(L.hatPeg.x) - pg.ax, sy(L.hatPeg.y) - Math.round(L.hatPeg.z) - pg.ay); } });
      ents.push({ y: L.momChair.y - 0.2, d: () => { const r = SC.rocker(Math.max(-4, Math.min(4, Math.round((vil.chair2?.rock ?? 0) * 4))), false, "mom"); ctx.drawImage(r.c, sx(L.momChair.x) - r.ax, sy(L.momChair.y) - L.porch.z - r.ay + 2); } });
      // Biscuit's dog house (him inside it: drawn through its doorway just after it, see the family below) and his water bowl
      { const D = L.dogHouse; ents.push({ y: D.front - 0.5, occ: "dogHouse", d: () => { const b = SC.props.dogHouse; ctx.drawImage(b.c, sx(D.x) - b.ax, sy(D.front) - b.ay); V.Seasons?.drawCap?.(ctx, b.c, sx(D.x) - b.ax, sy(D.front) - b.ay, { fill: SC.SNOW_FILL?.dog, out: "#1d1630", key: "dog" }); } });
        ents.push({ y: D.bowl.y, d: () => { const b = SC.props.waterBowl; ctx.drawImage(b.c, sx(D.bowl.x) - b.ax, sy(D.bowl.y) - b.ay); } }); }
      // (the low limb Soot lies on, on each of his oaks: shared/village-soot.js, as 2D)
      sootLimbs ??= new Map((V.Soot?.trees(L) ?? []).map((q) => [q.i, q.side]));
      SC.trees.forEach((tr, i) => { const wo = world.get("tree" + i), sd = sootLimbs.get(i); ents.push({ y: tr.y, occ: "tree" + i, d: () => { drawTree(tr, tr.art, 1, wo?.wobble ?? 0); if (sd) V.Soot.drawBranch(ctx, sx(L.trees[i].x), sy(L.trees[i].y), sd, 1); if (wo?.stuck?.length) drawStuck(wo); } }); });
      L.bushes.forEach((b, bi) => ents.push({ y: b.y, d: () => { const sway = Math.round(vil.plantSway({ x: b.x, ph: b.x }, 0.7) + vil.bushJiggle(bi)), bop = Math.round(vil.plantBop()), BU = SC.seasonalBush ? SC.seasonalBush(treeSeason()) : SC.bush; ctx.drawImage(BU.c, sx(b.x) - BU.ax + sway, sy(b.y) - BU.ay - bop);
        // the stray hiding in it: two yellow eyes peeking out of the leaves now and then
        if (vil.stray?.bush === bi && vil.stray.eyes > 0.5) { const X = sx(b.x) + sway - 3, Y = sy(b.y) - 9 - bop; px(X - 1, Y - 1, 9, 4, "#24482c"); for (const ex of [0, 5]) { px(X + ex, Y, 2, 2, "#e6ff8a"); px(X + ex + 1, Y, 1, 2, "#1d1630"); } }
        // …or his head popping right out of the top of it (shared/village-core.js drawStrayPeek, as 2D)
        if (vil.stray?.bush === bi && vil.stray.peek > 0) V.drawStrayPeek(ctx, sx(b.x) + sway, sy(b.y) - bop, vil.stray, 1); } }));
      for (const o of world.all()) if (o.kind === "fruitTree") ents.push({ y: o.y, occ: { id: o.id, kind: "fruitTree", x: o.x, y: o.y }, d: () => { drawTree({ ...o, ph: o.x }, SC.fruitTreeArt[o.fruitKind], 1, o.wobble ?? 0, o.fruit, o.fruitKind); if (o.stuck?.length) drawStuck(o); } });
      // arrows in flight (straight, at chest height, with a faint streak behind)
      for (const a of game.bow?.arrows ?? []) if (a.flying) ents.push({ y: a.y, d: () => { const [dx, dy] = screenDir(a.vx, a.vy * 0.6); const X = sx(a.x), Y = sy(a.y) - a.z; ctx.globalAlpha = 0.35; for (let i = 4; i < 12; i += 2) px(X - Math.round(dx / (Math.hypot(dx, dy) || 1) * (i + 8)), Y - Math.round(dy / (Math.hypot(dx, dy) || 1) * (i + 8)), 1, 1, "#ffffff"); ctx.globalAlpha = 1; arrowPx(X, Y, dx, dy, 11, 0, a.col, a.look); } });
      for (const f of fence) ents.push(f);
      for (const f of roadThings) ents.push(f);
      ents.push({ y: L.line.y, d: drawLaundry });
      for (const tf of vil.plants.tufts) ents.push({ y: tf.y, d: () => { const s2 = Math.round(vil.plantSway(tf)), s1 = Math.round(vil.plantSway(tf) * 0.5), bp = Math.round(vil.plantBop()); const X = sx(tf.x), Y = sy(tf.y), c1 = tf.c ?? "#5c9a44"; px(X + s1, Y - tf.h - bp, 1, tf.h + bp, c1); px(X + 2 + s2, Y - tf.h - 1 - bp, 1, tf.h + 1 + bp, tf.c2 ?? "#6aa84a"); px(X + 4 + s2, Y - tf.h + 1 - bp, 1, tf.h - 1 + bp, c1); if (tf.head) px(X + 2 + s2, Y - tf.h - 3 - bp, 1, 3, tf.head); } });   // (C65: the scatter's own colours, a cattail's head)
      // wildflowers on their stems, nodding in the breeze (and to the banjo)
      for (const fl of vil.plants.flowers) ents.push({ y: fl.y, d: () => { const s2 = Math.round(vil.plantSway(fl)), bp = Math.round(vil.plantBop()); const X = sx(fl.x), Y = sy(fl.y), h = fl.h + bp; px(X, Y - h + 1, 1, h, "#4c8a3c"); px(X + (s2 > 0 ? 1 : -1), Y - 2, 1, 1, "#6aa84a"); px(X - 1 + s2, Y - h - 1, 3, 2, fl.c); px(X + s2, Y - h - 2, 1, 1, fl.c); px(X + s2, Y - h, 1, 1, "#ffe070"); } });
      for (const b of vil.bowls ?? []) ents.push({ y: b.y, d: () => { const sp = SC.props.bowl; ctx.drawImage(sp.c, sx(b.x) - sp.ax, sy(b.y) - sp.ay); if (b.food > 0.05) { px(sx(b.x) - 4, sy(b.y) - 5, 8, 1, "#a06a3a"); px(sx(b.x) - 3, sy(b.y) - 6, 6, 1, b.food > 0.5 ? "#c08848" : "#a06a3a"); } } });
      if (vil.basket?.visible) ents.push({ y: vil.basket.y, d: () => { const sp = SC.props.basket; ctx.drawImage(sp.c, sx(vil.basket.x) - sp.ax, sy(vil.basket.y) - sp.ay); } });
      for (const it of vil.items) ents.push({ y: it.y, d: () => drawItem(it) });
      // the back yard behind the cottage (L.backYard: the woodpile, the chopping block, the rain barrel: the registry's yard
      // pieces, as 2D draws them), seen through the peek window
      for (const b of L.backYard ?? []) ents.push({ y: b.y, d: () => { const s = V.Interior?.get?.("3d", b.n, b.st, b.rot ?? "S"); if (s?.c) ctx.drawImage(s.c, sx(b.x) - s.ax, sy(b.y) - s.ay); } });
      for (const o of world.all()) if (o.kind !== "fruitTree") ents.push({ y: o.kind === "bed" ? o.y - 20 : o.kind === "chair" && pc.using === o ? pc.y - 0.5 : o.y, d: () => drawWorldObj(o) });
      game.treasure?.ents?.(ents, ctx, sx, sy, 1, "3d");   // (the shovel glint, the map bird, chests, dirt: treasure.js)
      game.after?.ents?.(ents, ctx, sx, sy, 1, "3d");   // (fallen branches, broken stubs: aftermath.js)
      // the family
      for (const n of (game.extraNpcs?.length ? Object.values(vil.npcs).concat(game.extraNpcs) : Object.values(vil.npcs))) {   // (+ characters spawned from the dev console: dev-spawn.js)
        if (!n.visible || V.GroupScenes?.hides?.(n.id) || V.Interactions?.hides?.(n.id)) continue;   // (a group action draws its actors itself: shared/village-group-scenes.js, creator C18; an interaction too: C19)
        const fr = npcFrame(n);
        if (!n.extra) game.after?.note?.("3d", n.id, fr.c, fr.ax, fr.ay);   // (for the reflections in the puddles: aftermath.js)
        const ry = n.seated ? n.y + 0.3 : n.y;
        const rk = n.id === "mom" ? (vil.chair2?.rock ?? 0) : vil.chair.rock;
        const G = n.grooving ? vil.groove : null, gx = G ? Math.round(G.sway * 1.2) : 0, gz = G ? G.pulse * 2.5 : 0;
        if (n.den === "in") { ents.push({ y: L.dogHouse.front - 0.3, d: () => drawInDen(fr, n) }); continue; }   // (inside his dog house: through its doorway)
        // (in a rocking chair: moving with its seat, Village.Rocker; the pose leans with the back)
        const rkS = n.seated && !n.inside && (n.id === "grandpip" || n.id === "mom") ? V.Rocker.sit(V.rockStep(rk), V.Rocker.yaw(n.id === "mom" ? "mom" : "gp")) : null, rkY = rkS ? Math.round(rkS.dy) : 0, rkX = rkS ? Math.round(rkS.dx) : 0;
        // (n.sortY: Soot up an oak or on the roof sorts just in front of it; lying on a limb, his tail hangs off it: as 2D)
        ents.push({ y: n.sortY ?? ry, d: () => { if (n.id === "soot") V.Soot?.drawTail(ctx, sx(n.x), sy(n.y) - Math.round(n.z), n, 1, vil.t); drawRig(fr, n.x + gx + rkX, n.y, n.z + gz - rkY); } });
        if (n.id === "grandpip" && n.seated && vil.house.quilt) ents.push({ y: ry + 0.05, d: () => {
          // (folding it up when he wakes: it squares up smaller, lifted to his hands: vil.house.quiltFold)
          const q = SC.props.quilt, f = vil.house.quiltFold ?? 0, w = Math.round(q.c.width * (1 - 0.55 * f)), h = Math.round(q.c.height * (1 - 0.5 * f));
          const x = sx(n.x) - q.ax + rkX, y = sy(n.y) - n.z - 9 - q.ay + 8 + rkY;
          if (!f) ctx.drawImage(q.c, x, y); else ctx.drawImage(q.c, Math.round(x + (q.c.width - w) / 2), Math.round(y + (q.c.height - h) / 2 - f * 4), w, h);
        } });
      }
      // Pip (lying in bed: under his blanket)
      const lying = ["lying", "lieDown", "getUp"].includes(pc.state);
      let pipFr = null;
      if (!V.GroupScenes?.hides?.("pip") && !V.Interactions?.hides?.("pip")) ents.push({ y: lying ? pc.y + 0.5 : pc.y, d: () => { pipFr = drawPip(); } });
      V.GroupScenes?.ents?.({ style: "3d", ents, ctx, sx, sy, R: Math.round });   // (a group action's actors, drawn from its own frames: creator C18)
      V.Interactions?.ents?.({ style: "3d", ents, ctx, sx, sy, R: Math.round });   // (someone playing an interaction with an object, drawn with it: creator C19)
      V.Creatures?.ents?.({ style: "3d", ents, ctx, sx, sy, R: Math.round });   // (the creatures the behaviour rules move: creator C52; nothing loads them in the game yet)
      if (lying && pc.using) ents.push({ y: pc.y + 1, d: () => drawBlanket(pc.using, pipFr?.cover ?? (pc.state === "lying" ? 1 : 0), pc.anim === "lieSleep" ? (Math.floor(t * 1.5) % 2) : 0) });
      // the bone in flight
      if (vil.thrown && !vil.thrown.landed) ents.push({ y: vil.thrown.y, d: () => { const sp = SC.props.bone; ctx.save(); ctx.translate(sx(vil.thrown.x), sy(vil.thrown.y) - Math.round(vil.thrown.z)); ctx.rotate(Math.round((vil.thrown.spin ?? 0) * 2) / 2); ctx.drawImage(sp.c, -sp.ax, -sp.ay); ctx.restore(); } });
      for (const w of game.worms?.list ?? []) ents.push({ y: w.y + 0.4, d: () => V.Worms.draw(ctx, w, sx, sy, 1) });
      // critters on the ground sort with everything; flying ones go on top
      // (a perched bird sorts at its perch: just in front of the roof, the tree it is in, the rail; one flying high goes on top)
      for (const c of vil.critters) ents.push({ y: c.kind === "bird" && c.v2 && !c.scripted ? (c.state === "fly" ? (c.z > 30 ? 1e6 : c.y) : c.sortY ?? c.y) : c.y, d: () => (c.kind === "bird" && c.v2 ? drawBird(c) : V.Sky.drawCritter(ctx, c, sx, sy, t)) });
      // the stray's scrap with Patches (a ball of cat and dust and fury) and her dazed stars after (village-core.js, as 2D)
      if (vil.brawl) { const br = vil.brawl; ents.push({ y: br.y + 0.5, d: () => V.drawCatBrawl(ctx, sx(br.x), sy(br.y), br, 1) }); }
      { const n = vil.npcs.patches; if (n?.visible && n.act === "dazed") ents.push({ y: n.y + 0.07, d: () => V.drawDaze(ctx, sx(n.x), sy(n.y) - Math.round(n.z) - 19, vil.t, 1) }); }
      // a leaf stuck on Patches after the scuffle in the bush
      for (const n of [vil.npcs.patches]) if (n?.visible && n.leaf > 0) ents.push({ y: n.y + 0.06, d: () => { const sp = SC.props.leaf; ctx.drawImage(sp.c, sx(n.x) + 1 - sp.ax, sy(n.y) - Math.round(n.z) - 15 - sp.ay); } });
      pipBehindTree = false;
      drawStuckLater = [];
      // (whatever can hide Pip goes through the see-through system: the peek window, fade, outline or nothing; its art is
      // painted on the system's layer by pointing ctx at it for the moment: shared/village-seethrough.js)
      const SEE = V.SeeThrough?.begin(game, { style: "3d", k: 1, scr: (x, v) => [sx(x), sy(v)] }) ?? null;
      const seePaint = (e) => (g) => { const keep = ctx; ctx = g; try { e.d(); } finally { ctx = keep; } };
      ents.sort((a, b) => a.y - b.y).forEach((e) => { if (e.occ && SEE) SEE.draw(ctx, e.occ, seePaint(e)); else e.d(); if (drawStuckLater.length) { for (const o of drawStuckLater) drawStuck(o); drawStuckLater = []; } });
      if (SEE?.hidden) pipBehindTree = true;
      if (pipBehindTree && lastPip?.c?.c) drawSilhouette(lastPip.c, sx(pc.x) - lastPip.c.ax, sy(pc.y) - Math.round(pc.z + (pc.ground ?? 0)) - lastPip.c.ay);
      for (const p of parts) if (!(p.type === "dust" && p.z < 1)) drawPart(p);
      for (const p of vil.parts) V.Sky.drawParticle(ctx, p, sx, sy);
      ctx.restore();
      // the light: the world multiplied by the time of day, with warm pools from the lantern, the hearth, the candle
      const amb = st.amb ?? [1, 1, 1], cloud = wx ? 1 - 0.22 * wx.clouds - 0.1 * wx.rain : 1;
      const lights = vil.lights().map((l) => ({ x: sx(l.x) + ox, y: sy(l.y) - l.z + oy, r: l.r, k: l.k, squash: l.squash ?? 0.7, color: l.color, steps: l.steps }));
      light.apply(lctx, W, H, amb.map((v) => v * cloud), lights);
      ctx0.drawImage(layer, 0, 0);
      ctx = ctx0;
      // little halos for flames and the glowing window (after the light)
      if (st.dark > 0.15) for (const l of vil.lights()) if (l.flame || l.color) light.halo(ctx, sx(l.x) + ox, sy(l.y) - l.z + oy, l.flame ? 6 : 9, l.flame ? [255, 210, 130] : [255, 160, 90], 0.25 * st.dark * l.k);
      // Dawnbringer: its swing trails, the enchanted glow, sparks, bursts, and the moment he first lifts it (sword.js)
      if (V.SwordFx) V.SwordFx.paint(ctx, (x, y, z) => [sx(x) + ox, sy(y) - z + oy], 1, game, W, H, null);
      if (wx) V.Weather.draw(ctx, W, H, t, camX, wx);
      // the words (hit words, combo)
      for (const w of words) { const k = w.t / 0.8, y = sy(w.y) - w.z - k * 12, s2 = w.big ? 2 : 1, tw = textW(w.text, s2), q = V.Labels ? V.Labels.clear(w, Math.round(sx(w.x) - tw / 2), Math.round(y), tw, 6 * s2) : { x: Math.round(sx(w.x) - tw / 2), y: Math.round(y) }; ctx.globalAlpha = Math.max(0, 1 - k * k); FONT_TEXT(ctx, w.text, q.x, q.y, w.color, s2); ctx.globalAlpha = 1; }
      if (combo && combo.n > 1) { FONT_TEXT(ctx, `${combo.n} hits`, W - textW(`${combo.n} hits`, 2) - 6, 6, "#ffd27a", 2); combo.t -= dt; if (combo.t <= 0) combo = null; }
      drawHud(dt);
      // tick the effects
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (["straw", "drop", "speck"].includes(p.type)) { p.vz -= 300 * dt; if (p.z < 0) { p.z = 0; p.vz = 0; p.vx *= 0.4; p.vy *= 0.4; } } if (p.type === "dust") { p.vx *= 0.9; p.vy *= 0.9; p.vz *= 0.9; } }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
      for (let i = words.length - 1; i >= 0; i--) { words[i].t += dt; if (words[i].t > 0.8) words.splice(i, 1); }
      for (const o of world.all()) if (o.kind === "dummy") { V.Nav.spring(o, 80, 6, dt); if (o.flash > 0) o.flash -= dt; if (o.squish > 0) o.squish -= dt * 4; }
      if ((pc.state === "sleep" || (pc.state === "lying" && pc.anim === "lieSleep")) && Math.random() < dt * 1.1) vil.parts.push({ type: "zzz", x: pc.x + (pc.state === "lying" ? -14 : 4), y: pc.y, z: pc.z + (pc.ground ?? 0) + (pc.state === "lying" ? 12 : 26), vx: 7, vy: 0, vz: 10, t: 0, life: 1.6 });
      if ((pc.state === "pant" || (pc.exhausted && Math.random() < 0.3)) && Math.random() < dt * 3) fx("sweat", { n: 1 });
      if (pc.mood === "excited" && Math.random() < dt * 4) fx("sparkle", { n: 1 });
    }
    // ---- the birds, at the new scale (body ≈ 7 × 5, about 10 px tall with the head: 0.17 × Mom): shaded pixel sprites,
    // cached per species / pose / wing. They hop on each beat when the music plays (pure functions of the beat).
    const birdC = lru("3d.birds", 800);
    function birdSprite(c, pose, wing) {
      const key = c.species + "|" + pose + "|" + wing; if (birdC.has(key)) return birdC.get(key);
      const Pc = P.Props.canvas(18, 16), S = (x, y, col) => Pc.set(Math.round(x), Math.round(y), col);
      const dk = (h) => { const n = parseInt(h.slice(1), 16), f = (v) => Math.max(0, Math.round(v * 0.72)); return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join(""); };
      const col = c.col, br = c.col2, wg = c.wing, beak = "#e8a040";
      const fly = pose === "fly", peck = pose === "peck", preen = pose === "preen", chirp = pose === "chirp", tug = pose === "tug";
      const by = fly ? 8 : 9, lean = tug ? -1 : 0;
      // the tail
      for (let i = 0; i < 4; i++) { S(3 - i + lean, by - 1 - (fly ? 0 : i * 0.5), wg); S(3 - i + lean, by - (fly ? 0 : i * 0.5), dk(wg)); }
      // the body and breast
      Pc.ell(7.5 + lean, by, 3.8, 2.7, null, (dx, dy) => (dy > 0.1 && dx > -0.2 ? (dy > 0.6 ? dk(br) : br) : dx < -0.3 && dy < -0.2 ? col : dy > 0.5 ? dk(col) : col));
      // the wing: folded on the side, or up / down in flight
      if (fly) { if (wing) { Pc.ell(6.5, by - 4, 2.2, 3.2, null, (dx, dy) => (dy < -0.3 ? wg : dk(wg))); } else Pc.ell(6.5, by + 3, 2.6, 1.6, null, () => dk(wg)); }
      else Pc.ell(6.6 + lean, by - 0.5, 2.6, 1.5, null, (dx, dy) => (dy < -0.2 ? wg : dk(wg)));
      // the head (down for a peck, round over the back for a preen), the beak, the eye
      const hx = preen ? 6 : peck ? 12 : 10.5 + lean, hy = preen ? by - 3 : peck ? by + 1 : by - 4;
      Pc.ell(hx, hy, 2.2, 2.1, null, (dx, dy) => (dx < -0.3 && dy < -0.3 ? col : dy > 0.5 ? dk(col) : col));
      if (c.species === "cardinal") { S(hx - 1, hy - 3, col); S(hx - 2, hy - 3, col); S(hx - 1, hy - 4, col); }
      if (c.species === "robin" || c.species === "bluebird") { S(hx + 1, hy + 2, br); S(hx, hy + 2, br); }
      if (preen) { S(hx - 2, hy + 1, beak); S(hx - 3, hy + 1, beak); }
      else { S(hx + 2.4, hy + (peck ? 1 : 0), beak); S(hx + 3.4, hy + (peck ? 1 : 0), beak); if (chirp) { S(hx + 2.4, hy + 1.2, "#c88030"); S(hx + 3.4, hy - 0.6, beak); } S(hx + 0.8, hy - 0.6, "#1d1630"); S(hx + 1.4, hy - 1.2, "#ffffff"); }
      // the legs
      if (!fly) for (const lx of [6.5, 8.5]) { S(lx, by + 3, "#6a4a3a"); S(lx, by + 4, "#6a4a3a"); S(lx + 1, by + 5, "#6a4a3a"); }
      Pc.outline();
      const sp = { c: P.Rig.toCanvas({ w: Pc.w, h: Pc.h, px: Pc.px }), ax: 8, ay: fly ? 10 : by + 5 };
      birdC.set(key, sp); return sp;
    }
    // ---- the worm tug, frame by frame (shared/village-worms.js picks the frame: c.tf, c.wingUp). Drawn facing right with
    // the beak tip pinned at (19, 15) = the anchor, so it sits on the worm's tail tip (c.grip) whatever the body does;
    // the ground is TUG_Z below it. Each frame: body / head centres, feet on the ground (null = tucked, mid-hop), tail
    // slope, wings [wingUp 0, 1]. "back" = over on its back after the tail slips (anchored at its middle, on the ground).
    const TUGF = {
      grip: { b: [12, 12.4], h: [16.2, 12.6], feet: [11, 13.5], tail: 0.3, w: ["fold", "fold"] },     // head down, has it
      gather: { b: [13, 13.4], h: [16.6, 12.8], feet: [12, 14], tail: 0.7, w: ["fold", "fold"] },     // crouched over it
      yank: { b: [10, 10.4], h: [15.4, 11], feet: [8.5, 13], tail: -0.3, w: ["up", "up"] },           // head yanked back
      hop: { b: [9.6, 9.6], h: [15.2, 11], feet: null, tail: 0, w: ["down", "up"] },                   // a hop backward
      brace: { b: [9.2, 12], h: [15.4, 11.6], feet: [12, 14], tail: -0.6, w: ["out", "up"] },          // leaning back, feet dug in
      drag: { b: [13.6, 10.2], h: [17, 11.6], feet: [10, 11], tail: 1.2, w: ["down", "up"] },          // yanked forward, skidding
      // poking about in a worm hole (the beak drawn back a little by the anchor): peering in, head cocked this way / that
      peer: { b: [12.6, 12.8], h: [16.6, 13], feet: [11.5, 13.5], tail: 0.5, w: ["fold", "fold"] },
      cock: { b: [11.6, 12.2], h: [15.8, 11.4], feet: [10.5, 13], tail: 0.2, w: ["fold", "fold"] },
      cockB: { b: [11.6, 12.2], h: [16.4, 12], feet: [10.5, 13], tail: 0.2, w: ["fold", "fold"] },
    };
    function tugSprite(c, tf, wing, lift = 0) {
      // (lift: the beak is that much higher above the ground, reaching up to the top of a fruit: the body stands up taller)
      const key = c.species + "|tug|" + tf + "|" + wing + "|" + lift; if (birdC.has(key)) return birdC.get(key);
      const Pc = P.Props.canvas(24, 20 + lift), S = (x, y, col) => Pc.set(Math.round(x), Math.round(y), col);
      const dk = (h) => { const n = parseInt(h.slice(1), 16), f = (v) => Math.max(0, Math.round(v * 0.72)); return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join(""); };
      const col = c.col, br = c.col2, wg = c.wing, beak = "#e8a040", leg = "#6a4a3a", T = [19, 15], G = T[1] + (V.Worms?.TUG_Z ?? 2) + lift;
      const line = (x0, y0, x1, y1, cc) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5)); for (let i = 0; i <= n; i++) S(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, cc); };
      const body = (bx, by) => Pc.ell(bx, by, 3.8, 2.7, null, (dx, dy) => (dy > 0.1 && dx > -0.2 ? (dy > 0.6 ? dk(br) : br) : dx < -0.3 && dy < -0.2 ? col : dy > 0.5 ? dk(col) : col));
      const head = (hx, hy) => { Pc.ell(hx, hy, 2.2, 2.1, null, (dx, dy) => (dx < -0.3 && dy < -0.3 ? col : dy > 0.5 ? dk(col) : col)); if (c.species === "robin" || c.species === "bluebird") { S(hx + 1, hy + 2, br); S(hx, hy + 2, br); } };
      if (tf === "back") {   // over on its back: legs kicking up, a dizzy eye
        const bx = 10, by = G - 3; for (let i = 0; i < 4; i++) S(bx - 4 - i, by + 1 + i * 0.3, wg);
        Pc.ell(bx, by, 3.8, 2.6, null, (dx, dy) => (dy < -0.1 && dx > -0.2 ? br : dy > 0.5 ? dk(col) : col));
        Pc.ell(bx - 0.5, by + 0.6, 2.6, 1.4, null, () => dk(wg));
        line(bx - 1, by - 2.4, bx - 2 - wing, by - 5.4, leg); line(bx + 1, by - 2.4, bx + 1 + wing, by - 5.4, leg);
        head(bx + 4.4, by + 0.4); S(bx + 7, by + 1, beak); S(bx + 8, by + 1, beak); S(bx + 4.6, by + 0.8, "#1d1630"); S(bx + 5.4, by - 0.2, "#1d1630");
        Pc.outline(); const sp = { c: P.Rig.toCanvas({ w: Pc.w, h: Pc.h, px: Pc.px }), ax: bx, ay: G }; birdC.set(key, sp); return sp;
      }
      const F = TUGF[tf] ?? TUGF.grip, bx = F.b[0], by = F.b[1] + lift * 0.8, hx = F.h[0], hy = Math.min(T[1] - 2, F.h[1] + lift * 0.3), wk = F.w[wing ? 1 : 0];
      for (let i = 0; i < 4; i++) { S(bx - 3.6 - i, by - 0.6 - i * F.tail, wg); S(bx - 3.6 - i, by + 0.4 - i * F.tail, dk(wg)); }
      // legs first (the body overlaps their tops): to the feet on the ground, toes toward the worm; or tucked mid-hop
      if (F.feet) for (const fx of F.feet) { line(bx + (fx < bx ? -1 : 1), by + 2.2, fx, G - 1, leg); S(fx, G, leg); S(fx + 1, G, leg); }
      else { S(bx - 1, by + 3, leg); S(bx + 1, by + 3, leg); S(bx, by + 4, leg); S(bx + 2, by + 4, leg); }
      body(bx, by);
      if (wk === "up") Pc.ell(bx - 1, by - 4, 2.2, 3.2, null, (dx, dy) => (dy < -0.3 ? wg : dk(wg)));
      else if (wk === "down") Pc.ell(bx - 1, by + 2.6, 2.6, 1.6, null, () => dk(wg));
      else if (wk === "out") Pc.ell(bx - 3.4, by - 2.2, 3, 1.5, null, (dx, dy) => (dy < 0 ? wg : dk(wg)));
      else Pc.ell(bx - 0.9, by - 0.5, 2.6, 1.5, null, (dx, dy) => (dy < -0.2 ? wg : dk(wg)));
      // the neck stretched toward the beak, the head, the beak down to the tail tip, the eye (squinting when it heaves)
      line(bx + 2, by - 1, hx, hy, col); line(bx + 2, by, hx, hy + 1, dk(col)); head(hx, hy);
      const vx = T[0] - hx, vy = T[1] - hy, vl = Math.hypot(vx, vy) || 1;
      line(hx + vx / vl * 1.6, hy + vy / vl * 1.6, T[0], T[1], beak); S(hx + vx / vl * 1.8 - vy / vl * 0.9, hy + vy / vl * 1.8 + vx / vl * 0.9, "#c88030");
      const ex = hx + 0.4 - vy / vl * 0.2, ey = hy - 1;
      if (tf === "yank" || tf === "brace" || tf === "drag") { S(ex - 0.6, ey, "#1d1630"); S(ex + 0.4, ey, "#1d1630"); } else { S(ex, ey, "#1d1630"); S(ex + 0.6, ey - 0.6, "#ffffff"); }
      Pc.outline();
      const sp = { c: P.Rig.toCanvas({ w: Pc.w, h: Pc.h, px: Pc.px }), ax: T[0], ay: T[1] };
      birdC.set(key, sp); return sp;
    }
    // ---- a perched bird stands on the thing as it's drawn this frame (shared/village-core.js PERCHES): a tree's crown
    // (the top of the leaves over its feet, each canopy layer with its own sway and bob, so it rides the branches), the
    // clothesline rope (its sag, and the dip under the birds on it: vil.lineDip), a rocking chair's back (its tilt).
    // Everything else is level and z is its height. Coming in to land, it eases onto the drawn spot over the last 24 px.
    const leafTops = new WeakMap();
    function colTops(cv) {
      let a = leafTops.get(cv); if (a) return a;
      const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; a = new Int16Array(cv.width).fill(9999);
      for (let x = 0; x < cv.width; x++) for (let y = 0; y < cv.height; y++) if (d[(y * cv.width + x) * 4 + 3]) { a[x] = y; break; }
      leafTops.set(cv, a); return a;
    }
    function crownTop(land, X) {
      let tr, art, ph, wob;
      if (typeof land.tree === "number") { tr = SC.trees[land.tree]; if (!tr) return null; art = tr.art; ph = tr.ph ?? 0; wob = world.get("tree" + land.tree)?.wobble ?? 0; }
      else { tr = world.get(land.tree); art = tr && SC.fruitTreeArt[tr.fruitKind]; if (!art) return null; ph = tr.x; wob = tr.wobble ?? 0; }
      art = seasonArt(art);   // (the season's crown: bare twigs in winter)
      const x = sx(tr.x), y = sy(tr.y), wind = vil.wind ?? 0.3, G = vil.groove, gs = G?.amt ? G.sway : 0, gpl = G?.amt ? G.pulse : 0;
      let top = 9999;
      art.layers.forEach((cv, i) => {   // (as drawTree)
        const sway = Math.round(sin(t * (0.9 + i * 0.25) + ph + i) * (0.6 + i * 0.5) * (0.4 + wind) + wob * (2 + i) + gs * (0.6 + i * 0.7)), bob = Math.round(sin(t * 1.3 + ph + i * 2) * 0.6 * wind - gpl * (i ? 1 : 0));
        const tops = colTops(cv), c0 = X - (x - art.ax + sway);
        for (let k = c0 - 1; k <= c0 + 1; k++) if (k >= 0 && k < tops.length && tops[k] < 9999) top = Math.min(top, y - art.ay + bob + tops[k]);
      });
      return top < 9999 ? top : null;
    }
    function perchTop(land, X) {
      if (land.where === "tree") return crownTop(land, X);
      if (land.where === "line") { const Ln = L.line, x0 = sx(Ln.x0), x1 = sx(Ln.x1), k = Math.max(0, Math.min(1, (X - x0) / (x1 - x0))); return sy(Ln.y) - Ln.h + 1 + Math.round(sin(k * Math.PI) * 4) + Math.round(vil.lineDip?.(Ln.x0 + (Ln.x1 - Ln.x0) * k) ?? 0) - 1; }
      return null;
    }
    function perchAt(c) {
      const land = c.land, Y = sy(c.y) - Math.round(c.z);
      if (!land || c.scripted || c.leaving) return { dx: 0, y: Y };
      if (c.state !== "fly") {
        const rk = land.where === "rocker" ? vil.perchRock?.(land, c.x) : null, dx = rk ? Math.round(rk.dx) : 0;   // (riding the rocker's back as it rocks)
        const top = perchTop(land, sx(c.x)); return { dx, y: (top ?? Y) + (rk ? Math.round(rk.dy) : 0) };
      }
      const d = Math.hypot(land.x - c.x, land.z - c.z, land.y - c.y); if (d > 24 || (c.burst ?? 0) > 0) return { dx: 0, y: Y };
      const top = perchTop(land, sx(land.x)); if (top == null) return { dx: 0, y: Y };
      return { dx: 0, y: Y + Math.round((top - (sy(land.y) - Math.round(land.z))) * (1 - d / 24)) };
    }
    function drawBird(c) {
      // the worm tug: pinned at the beak (on the tail tip); over on its back after a slip
      if (c.scripted && c.state !== "fly" && ((c.pose === "tug" && c.grip) || (c.pose === "poke" && c.poke) || c.pose === "tumble")) {
        const back = c.pose === "tumble", an = back ? { X: sx(c.x), Y: sy(c.y) - Math.round(c.z), lift: 0 } : V.Worms.anchor(c, sx, sy, 1);
        const sp = tugSprite(c, back ? "back" : c.tf ?? "grip", back ? Math.floor((c.t ?? 0) * 10) % 2 : c.wingUp ? 1 : 0, an.lift);
        const X = an.X, Y = an.Y, fl = (c.face ?? 1) < 0;
        ctx.save(); ctx.translate(fl ? X + 1 : X, Y); if (fl) ctx.scale(-1, 1); ctx.drawImage(sp.c, -sp.ax, -sp.ay); ctx.restore();
        return;
      }
      const G = vil.groove, on = G?.amt > 0.3 && c.state !== "fly";
      const f = on ? G.beat % 1 : 0, hop = on && c.state === "ground" ? Math.round(2 * Math.abs(sin(Math.PI * G.beat))) : 0, nod = on && c.state !== "ground" && f < 0.3 ? 1 : 0;
      const flare = c.state !== "fly" && c.flare > 0;   // (just landed: a flutter of the wings as it settles)
      const pose = c.state === "fly" || flare ? "fly" : c.pose === "tumble" ? "tumble" : c.pose === "tug" ? "tug" : c.pose === "peck" || c.peck > 0 ? "peck" : c.pose === "preen" ? "preen" : c.pose === "chirp" ? "chirp" : "sit";
      const wing = c.state === "fly" ? (sin(c.flap * 24 + c.ph) > 0 ? 1 : 0) : flare ? (sin(c.flap * 40) > 0 ? 1 : 0) : 0;
      const sp = birdSprite(c, pose === "tumble" ? "sit" : pose, wing);
      const at = perchAt(c);
      const X = sx(c.x) + at.dx, Y = at.y - hop - (c.pose === "hop" && (c.hopT ?? 0) > 0 ? 2 : 0) + nod - (flare ? 3 : 0);
      ctx.save(); ctx.translate(X, Y); if ((c.face ?? 1) < 0) ctx.scale(-1, 1); if (pose === "tumble") ctx.scale(1, -1);
      ctx.drawImage(sp.c, -sp.ax, -sp.ay); ctx.restore();
    }
    function garden() { V._g3 ??= 0; SC.garden(ctx, sx, sy, t, vil.wind ?? 0.3, vil.house.flowers ?? 0, vil.groove, treeSeason()); }

    // ---------------------------------------------------------------------------------------------- the HUD
    const ICONS = { heart: [".rr.rr.", "rwrrrrr", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."], bolt: ["...yy..", "..yy...", ".yyyyy.", "...yy..", "..yy...", ".yy....", "y......"], pie: ["..www..", ".wyyyw.", "wyrryyw", "wyyyyyw", ".wwwww."], drop: ["...b...", "..bbb..", ".bbbbb.", "bbwbbbb", "bwbbbbb", ".bbbbb.", "..bbb.."] };
    const hud = { ghost: {}, gT: {} };
    function drawHud(dt) {
      const bars = [{ id: "hp", v: pc.hp, m: pc.stats.hpMax, color: "#ff5a6e", icon: "heart" }, { id: "st", v: pc.stam, m: pc.stats.staminaMax, color: "#7ee3b0", icon: "bolt" }];
      if (game.manaOn?.()) bars.push({ id: "mp", v: pc.mp ?? 0, m: pc.stats.mpMax, color: "#7cb8ff", icon: "drop" });   // (mana: in dev mode, or once it's used: devconsole.js)
      const sugar = game.sugar > 0;
      let y = 5;
      ctx.fillStyle = "rgba(9,12,34,.72)"; ctx.fillRect(3, 3, 92, bars.length * 11 + 3 + (sugar ? 9 : 0));
      for (const b of bars) {
        const f = Math.max(0, Math.min(1, b.v / b.m));
        if (hud.ghost[b.id] == null || f > hud.ghost[b.id]) hud.ghost[b.id] = f;
        if (f < hud.ghost[b.id]) { hud.gT[b.id] = (hud.gT[b.id] ?? 0) + dt; if (hud.gT[b.id] > 0.45) hud.ghost[b.id] = Math.max(f, hud.ghost[b.id] - dt * 0.6); } else hud.gT[b.id] = 0;
        ICONS[b.icon].forEach((row, j) => [...row].forEach((ch, i) => { if (ch === ".") return; px(6 + i, y + j - 1, 1, 1, ch === "w" ? "#ffffff" : b.id === "st" ? "#ffd27a" : b.color); }));
        const bx = 15, bw = 44;
        px(bx - 1, y - 1, bw + 2, 7, "#1d1630"); px(bx, y, bw, 5, "#2a2650");
        let col = b.color;
        if (b.id === "st") col = sugar ? (Math.floor(t * 8) % 2 ? "#ffd84a" : "#ffe98a") : pc.exhausted ? (Math.floor(t * 6) % 2 ? "#ff5a6e" : "#9c2f4a") : f < pc.stats.lowStamina / b.m ? "#ffb35c" : b.color;
        px(bx, y, Math.round(bw * hud.ghost[b.id]), 5, "#ffffff"); px(bx, y, Math.round(bw * f), 5, col);
        ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(bx, y, Math.round(bw * f), 1);
        if (b.id === "st" && sugar) for (let i = 0; i < 3; i++) px(bx + ((t * 30 + i * 15) % bw), y + 1, 1, 3, "#ffffff");
        FONT_TEXT(ctx, `${Math.round(b.v)}/${b.m}`, bx + bw + 4, y, "#eef0ff", 1);
        y += 11;
      }
      if (sugar) { ICONS.pie.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === ".") return; px(6 + i, y + j - 1, 1, 1, ch === "w" ? "#eab460" : ch === "r" ? "#e0506a" : "#ffd890"); })); FONT_TEXT(ctx, `Sugar rush ${Math.ceil(game.sugar)}s`, 15, y, "#ffd27a", 1); }
      if (pc.weapon && !game.arms) FONT_TEXT(ctx, `Hands: ${pc.weapon.name}`, 6, y + (sugar ? 10 : 2), "#ffd27a", 1);
    }

    return {
      draw, fx,
      toScreen(x, y, z = 0, size = null) { const r = size?.w > 0 && size?.h > 0 ? { width: size.w, height: size.h } : cv.getBoundingClientRect(); return { x: sx(x) / W * r.width, y: (sy(y) - z) / H * r.height }; },
      toWorld(cx, cy) { const r = cv.getBoundingClientRect(); const X = (cx - r.left) / r.width * W, Y = (cy - r.top) / r.height * H; return { x: X + camX - W / 2, y: Y + camY - H * 0.56 }; },
      destroy() { frames.clear(); },
      get scale() { return S; }, get size() { return { W, H }; }, get pipShown() { return pipShown; },
      frameStats() { return JSON.parse(JSON.stringify(stats)); }, resetFrameStats() { for (const k of Object.keys(stats)) delete stats[k]; },
    };
  }
  V.Renderers = V.Renderers || {};
  V.Renderers["3d"] = { id: "3d", label: "3D", create };
})(typeof window !== "undefined" ? window : globalThis);
