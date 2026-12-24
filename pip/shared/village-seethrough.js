// Pip's Homestead: seeing through things. The owner (Oct 2026): "Pip should be able to walk behind the farmhouse. I kind of
// want it so there is sort of a hazy window through objects whenever Pip walks behind objects, like trees or the house …
// it should sort of view through the object to him and his immediate surrounding area. That way we can still interact
// with items behind things. We should have several options to handle layering stuff so that we can see through things."
//
// ONE system for both styles, outdoors and in. The modes (game.settings.treeView: the old "Behind a tree" key, kept so the
// saves and Dayspring's world file carry straight over; migrate() moves the old default "outline" to "peek" once):
//   "peek"     the peek window (the default): a soft, hazy cut-out through whatever stands in front of him, round him and
//              what's near him. It eases in and out and follows him smoothly. 3D: a feathered edge and a light haze ring;
//              2D: an ordered-dither pixel edge
//   "fade"     the whole thing in front of him goes see-through
//   "outline"  it stays solid; a light outline and a ghost of him show through it (the old default)
//   "off"      nothing: things hide him, like real life
// The options: peekSize small | medium | large · peekSoft crisp | soft | hazy · peekWho pip | focus (Pip and whoever's
// talking) | all (the whole family and the animals) · peekReveal (true: a small window opens on what his E or F would use,
// when that is behind something too, so it can still be seen and used).
// Per object (whatever the player picked, "off" always wins): an occluder's `see` = "auto" | "peek" | "fade" | "outline" |
// "never". The farm's own things: KINDS below, the farmhouse's exterior.seeThrough (map editor → Building), and
// localStorage "pip-see-objects" ({ id: mode }, override(id, mode)); a building piece: its occluder.see (map editor →
// the piece's "Getting out of the way"), compiled as it.see.
// How it draws (GPU only, no per-frame getImageData): an occluder that hides someone is painted on a pooled offscreen
// layer the size of the canvas, its windows are cut out of it with destination-out from cached masks (one canvas per
// size / softness / style, made once), the haze ring goes on (source-atop), and the layer is composited back. Indoors
// (shared/village-house-draw.js) the room-aware fade stays as it is; a tall piece right in front of Pip that the room fade
// hasn't already faded gets the window on a copy of its sprite (never both: no double fade).
//   Village.SeeThrough = { MODES, settings(game), migrate(settings), begin(game, R) → F, indoor(game) → I, override(id, mode),
//     boxes(L), stats, _reset() }
//   R = { style: "3d" | "2d", k (screen px per world px), scr(x, v) → [X, Y] (v = y − z, the screen row in floor units) }
//   F.draw(g, occ, paint(g2)) draws one occluder (occ: an id from boxes(L), or { id, kind, x, y, box?, see? }) · F.hidden
//   (outline: Pip is behind something this frame) · F.mode
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const MODES = ["peek", "fade", "outline", "off"], WHO = ["pip", "focus", "all"];
  const SIZE = { small: [24, 28], medium: [34, 40], large: [46, 54] };   // the window's half width, half height (world px)
  const SOFT = { crisp: 0.22, soft: 0.45, hazy: 0.7 };     // how much of the radius is the feathered edge
  const HAZE = { crisp: 0.03, soft: 0.1, hazy: 0.2 };      // how much of the thing stays in the middle, a veil (3D)
  const FADE_LO = 0.38, EASE_IN = 0.22, EASE_OUT = 0.35, FOLLOW = 12;
  const DEF = { treeView: "peek", peekSize: "medium", peekSoft: "soft", peekWho: "pip", peekReveal: true };
  const H_OF = { pip: 30, mom: 44, grandpip: 44, biscuit: 20, patches: 14, soot: 14 };
  const KINDS = { house: "auto", tree: "auto", fruitTree: "auto", dogHouse: "auto", piece: "auto" };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const stats = { layers: 0, cuts: 0, masks: 0, ms: 0, frames: 0, last: { layers: 0, ms: 0 } };

  // ---- the settings
  function settings(game) {
    const s = game?.settings ?? {};
    return { mode: MODES.includes(s.treeView) ? s.treeView : DEF.treeView, size: SIZE[s.peekSize] ? s.peekSize : DEF.peekSize,
      soft: SOFT[s.peekSoft] ? s.peekSoft : DEF.peekSoft, who: WHO.includes(s.peekWho) ? s.peekWho : DEF.peekWho, reveal: s.peekReveal !== false };
  }
  // the old "Behind a tree" setting → this one, once: its old default (outline) becomes the peek window; fade and off stay
  function migrate(s) {
    if (!s || typeof s !== "object" || s.seeV === 1) return s;
    if (s.treeView == null || s.treeView === "outline") s.treeView = "peek";
    s.seeV = 1; return s;
  }
  // ---- per object
  let OVR = null;
  const ovr = () => OVR ??= (() => { try { return JSON.parse(root.localStorage?.getItem("pip-see-objects") ?? "{}") || {}; } catch { return {}; } })();
  function override(id, mode) {
    const o = ovr(); if (mode === undefined) return o[id] ?? null;
    if (mode == null || mode === "auto") delete o[id]; else if (MODES.includes(mode) || mode === "never") o[id] = mode;
    try { root.localStorage?.setItem("pip-see-objects", JSON.stringify(o)); } catch { /* */ }
    return o[id] ?? "auto";
  }
  const seeOf = (id, kind, own) => ovr()[id] ?? own ?? (id === "house" ? V.BuildingData?.farmhouse?.exterior?.seeThrough : null) ?? KINDS[kind] ?? "auto";
  const modeFor = (S, see) => (S.mode === "off" || see === "never" ? "off" : MODES.includes(see) ? see : S.mode);

  // ---- the farm's occluders (world px; v0 … v1 = the screen rows they cover in floor-y units, y = where they sort)
  const boxCache = new WeakMap();
  function boxes(L) {
    let m = boxCache.get(L); if (m) return m;
    m = new Map(); const s = L.s ?? 1, H = L.house, D = L.dogHouse;
    if (H) m.set("house", { kind: "house", x0: H.x0 - 2 * s, x1: H.x1 + 2 * s, v0: H.front - (H.wall1 + H.wall2 + H.roof) - 16 * s, v1: H.front, y: H.front });
    (L.trees ?? []).forEach((t, i) => m.set("tree" + i, KBOX.tree(t, s)));
    if (D) m.set("dogHouse", { kind: "dogHouse", x0: D.x - D.w / 2, x1: D.x + D.w / 2, v0: D.front - (D.ridge ?? 32 * s) - 4 * s, v1: D.front, y: D.front });
    boxCache.set(L, m); return m;
  }
  // (the trees: the 3D silhouettes' boxes, as art2d/env-art.js fits them: an oak 86 × 128, a fruit tree 72 × 104; the
  // canopy, not the trunk, is what hides him)
  const KBOX = {
    tree: (p, s = 1) => ({ kind: "tree", x0: p.x - 39 * s, x1: p.x + 39 * s, v0: p.y - 128 * s, v1: p.y - 36 * s, y: p.y }),
    fruitTree: (p, s = 1) => ({ kind: "fruitTree", x0: p.x - 32 * s, x1: p.x + 32 * s, v0: p.y - 104 * s, v1: p.y - 29 * s, y: p.y }),
  };
  // does box b hide character q (standing behind it, and a good part of him under it on screen)?
  function hides(b, q) {
    if (!(q.y < b.y - 1)) return false;
    if (Math.min(b.x1, q.x + 6) - Math.max(b.x0, q.x - 6) < 4) return false;
    const v1 = q.y - q.z, v0 = v1 - q.h;
    return Math.min(b.v1, v1) - Math.max(b.v0, v0) >= Math.min(10, q.h * 0.5);
  }
  // who opens a window: Pip; whoever's talking (focus); everyone (all); and what his E / F would use (reveal)
  function triggers(game, S) {
    const pc = game.pc, vil = game.vil, out = [];
    if (pc && !pc.inside && !V.GroupScenes?.hides?.("pip") && !V.Interactions?.hides?.("pip")) out.push({ id: "pip", x: pc.x, y: pc.y, z: (pc.z ?? 0) + (pc.ground ?? 0), h: H_OF.pip, pip: true });
    if (S.who !== "pip") for (const n of Object.values(vil?.npcs ?? {})) {
      if (!n?.visible || n.inside || n.den || n.sortY != null) continue;
      if (S.who === "focus" && !(n.bubble || n.attention)) continue;   // (talking, or turned to Pip: shared/village-attention.js)
      out.push({ id: n.id, x: n.x, y: n.y, z: n.z ?? 0, h: H_OF[n.id] ?? 30 });
    }
    if (S.reveal && out[0]?.pip) {
      let k = 0;
      for (const q of game.promptsNow ?? []) {
        if (k >= 2 || !Number.isFinite(q?.x) || !Number.isFinite(q?.y)) continue;
        const d = Math.hypot(q.x - pc.x, q.y - pc.y); if (d < 10 || d > 80) continue;
        out.push({ id: "t:" + (q.id ?? k), x: q.x, y: q.y, z: 0, h: 16, small: true }); k++;
      }
    }
    return out;
  }

  // ---- the eased windows: occluder id → { a, wins: Map(who → { x, v, a, on, small }), t }
  const STATE = new Map();
  let lastT = null, frameT = null, dt = 0;
  function tick(game) {
    const t = game?.t ?? 0;
    if (frameT !== t) { dt = lastT == null ? 0 : clamp(t - lastT, 0, 0.1); lastT = t; frameT = t; stats.frames++; stats.last = { layers: stats.layers, ms: stats.ms }; }
    if (STATE.size > 64) for (const [k, st] of STATE) if (st.a <= 0 && t - st.t > 3) STATE.delete(k);
  }
  function stateOf(id) { let st = STATE.get(id); if (!st) { st = { a: 0, wins: new Map(), t: frameT ?? 0 }; STATE.set(id, st); } return st; }
  // each window: follows its character smoothly while he's hidden, then eases away where it was; the occluder's own amount
  // is the strongest of its windows
  function ease(st, hit) {
    const f = Math.min(1, dt * FOLLOW);
    for (const q of hit) {
      const tv = q.y - q.z - q.h * 0.45; let w = st.wins.get(q.id);
      if (!w) { w = { x: q.x, v: tv, a: 0, on: true, small: q.small }; st.wins.set(q.id, w); }
      if (w.a <= 0.001 || Math.hypot(q.x - w.x, tv - w.v) > 90) { w.x = q.x; w.v = tv; } else { w.x += (q.x - w.x) * f; w.v += (tv - w.v) * f; }
      w._hit = true;
    }
    let a = 0;
    for (const [k, w] of st.wins) {
      w.on = Boolean(w._hit); w._hit = false;
      w.a = w.on ? Math.min(1, w.a + dt / EASE_IN) : Math.max(0, w.a - dt / EASE_OUT);
      if (!w.on && w.a <= 0) st.wins.delete(k); else a = Math.max(a, w.a);
    }
    st.a = a; st.t = frameT ?? 0;
    return a;
  }

  // ---- the masks (cached: made once per style / size / softness)
  const masks = new Map();
  function mask(style, rx, ry, soft) {
    rx = Math.max(4, Math.round(rx)); ry = Math.max(4, Math.round(ry));
    const key = style + "|" + rx + "|" + ry + "|" + soft;
    let m = masks.get(key); if (m) { masks.delete(key); masks.set(key, m); return m; }
    const W = rx * 2 + 2, H = ry * 2 + 2, cx = rx + 1, cy = ry + 1, f = SOFT[soft] ?? SOFT.soft;
    const c = root.document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    let rim = null;
    if (style === "2d") {
      // the pixel-art edge: an ordered dither (4 × 4 Bayer) through the feathered band, the middle clear
      const id = g.createImageData(W, H), d = id.data;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const r = Math.hypot((i + 0.5 - cx) / rx, (j + 0.5 - cy) / ry), v = r <= 1 - f ? 1 : r >= 1 ? 0 : (1 - r) / f;
        if (v > (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16) d[(j * W + i) * 4 + 3] = 255;
      }
      g.putImageData(id, 0, 0);
    } else {
      // a feathered ellipse (smoothstep falloff), leaving a light veil of the thing in the middle (the haze)
      const top = 1 - (HAZE[soft] ?? HAZE.soft), sm = (u) => u * u * (3 - 2 * u);
      g.translate(cx, cy); g.scale(1, ry / rx);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      gr.addColorStop(0, `rgba(0,0,0,${top})`); gr.addColorStop(1 - f, `rgba(0,0,0,${top})`);
      for (let s = 1; s < 6; s++) { const u = s / 6; gr.addColorStop(1 - f + f * u, `rgba(0,0,0,${(top * (1 - sm(u))).toFixed(3)})`); }
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill();
      // the haze ring: a soft warm light just inside the edge, laid only on what's left of the thing (source-atop)
      rim = root.document.createElement("canvas"); rim.width = W; rim.height = H; const rg = rim.getContext("2d");
      rg.translate(cx, cy); rg.scale(1, ry / rx);
      const g2 = rg.createRadialGradient(0, 0, 0, 0, 0, rx), p0 = Math.max(0, 1 - f * 1.25), p1 = 1 - f * 0.45;
      g2.addColorStop(0, "rgba(255,246,222,0)"); g2.addColorStop(p0, "rgba(255,246,222,0)"); g2.addColorStop(p1, "rgba(255,246,222,0.3)"); g2.addColorStop(1, "rgba(255,246,222,0)");
      rg.fillStyle = g2; rg.beginPath(); rg.arc(0, 0, rx, 0, Math.PI * 2); rg.fill();
    }
    m = { c, rim, cx, cy }; masks.set(key, m); stats.masks++;
    if (masks.size > 48) masks.delete(masks.keys().next().value);
    return m;
  }
  // the window's size this frame: it grows as it eases in (2D in four steps, so its pixels stay crisp)
  const grow = (style, a) => (style === "2d" ? (a >= 0.999 ? 1 : 0.4 + 0.6 * Math.ceil(a * 4) / 4) : 0.72 + 0.28 * a);
  // cut the windows out of g (its transform = the drawing space scr() gives), then the haze ring
  function cutWins(g, st, S, R, ox = 0, oy = 0) {
    const [rx0, ry0] = SIZE[S.size] ?? SIZE.medium, k = R.k ?? 1;
    const list = [];
    for (const w of st.wins.values()) {
      if (w.a < 0.01) continue;
      const sc = grow(R.style, w.a) * (w.small ? 0.55 : 1), mk = mask(R.style, rx0 * k * sc, ry0 * k * sc, S.soft), [X, Y] = R.scr(w.x, w.v);
      list.push([mk, Math.round(X - mk.cx - ox), Math.round(Y - mk.cy - oy), w.a]);
    }
    if (!list.length) return false;
    g.save(); g.globalCompositeOperation = "destination-out";
    for (const [mk, x, y, a] of list) { g.globalAlpha = R.style === "2d" ? 1 : a; g.drawImage(mk.c, x, y); stats.cuts++; }
    g.globalCompositeOperation = "source-atop";
    for (const [mk, x, y, a] of list) if (mk.rim) { g.globalAlpha = a; g.drawImage(mk.rim, x, y); }
    g.restore();
    return true;
  }
  // the offscreen layer (one: each occluder is painted, cut and composited before the next)
  const LAYERS = new Map();
  function layer(g) {
    const W = g.canvas.width, H = g.canvas.height;
    let L = LAYERS.get(g.canvas);
    if (!L) { const c = root.document.createElement("canvas"); L = { c, x: c.getContext("2d") }; LAYERS.set(g.canvas, L); if (LAYERS.size > 4) LAYERS.delete(LAYERS.keys().next().value); }
    if (L.c.width !== W || L.c.height !== H) { L.c.width = W; L.c.height = H; }
    const x = L.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.filter = "none";
    x.clearRect(0, 0, W, H); x.imageSmoothingEnabled = false; x.setTransform(g.getTransform());
    return L;
  }
  function composite(g, L, alpha = 1) {
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = g.globalAlpha * alpha; g.globalCompositeOperation = "source-over";
    g.drawImage(L.c, 0, 0); g.restore();
  }

  // ---- outdoors: one frame (each renderer calls begin once, then draws every occluder through F.draw)
  function begin(game, R) {
    tick(game);
    const S = settings(game), L = game?.vil?.L, B = L ? boxes(L) : new Map(), s = L?.s ?? 1;
    const chars = S.mode === "off" ? [] : triggers(game, S);
    const F = { S, mode: S.mode, hidden: false, chars, R };
    F.draw = (g, occ, paint) => {
      const id = typeof occ === "string" ? occ : occ?.id;
      const b = (typeof occ === "object" && (occ.box ?? (KBOX[occ.kind] ? KBOX[occ.kind](occ, s) : null))) || B.get(id);
      if (!b || !id) { paint(g); return; }
      const m = modeFor(S, seeOf(id, b.kind, typeof occ === "object" ? occ.see : null));
      const st = STATE.get(id);
      if (m === "off" || (!chars.length && !st)) { if (st) STATE.delete(id); paint(g); return; }
      const hit = chars.filter((q) => (m === "outline" ? q.pip : true) && hides(b, q));
      if (m === "outline") { if (st) STATE.delete(id); if (hit.length) F.hidden = true; paint(g); return; }
      const T = stateOf(id), a = ease(T, hit);
      if (a <= 0.003) { paint(g); return; }
      const t0 = root.performance?.now?.() ?? 0, Ly = layer(g);
      paint(Ly.x);
      if (m === "fade") composite(g, Ly, 1 - (1 - FADE_LO) * a);
      else { cutWins(Ly.x, T, S, R); composite(g, Ly); }
      stats.layers++; stats.ms += (root.performance?.now?.() ?? 0) - t0;
    };
    return F;
  }

  // ---- indoors (shared/village-house-draw.js): the tall piece right in front of Pip
  const cutPool = new Map();   // piece key → { c, x } (a copy of its sprite with the window cut; ≤ 6)
  function indoor(game, style = "3d", k = style === "2d" ? 0.6 : 1) {
    tick(game);
    const S = settings(game);
    const own = (it) => it?.see ?? V.Interior?.sprites?.["3d"]?.[it?.n]?.meta?.see ?? null;
    const I = {
      S, mode: S.mode,
      modeOf: (it) => modeFor(S, seeOf("in:" + (it?.id ?? ""), "piece", own(it))),
      // the opacity a piece right in front of Pip fades to (fade mode; the walls fade in peek mode too: tiled strips)
      fadeTo: (it, near, wall = false) => { if (!near) return 1; const m = wall ? (S.mode === "off" ? "off" : S.mode) : I.modeOf(it); return m === "fade" || (wall && m === "peek") ? 0.22 : 1; },
      // how open its window is this frame (eased; 0 = none): only in peek mode and only if the room fade left it solid
      peek(key, it, near, roomA = 1) {
        const id = "in:" + key, st = STATE.get(id);
        if (I.modeOf(it) !== "peek" || roomA < 0.6) { if (st) STATE.delete(id); return 0; }
        if (!near && !st) return 0;
        const T = stateOf(id);
        const p = game.house?.pipIn?.() ?? game.pc, z = (game.pc?.z ?? 0) + (game.pc?.ground ?? 0);
        return ease(T, near ? [{ id: "pip", x: p.x, y: p.y, z, h: H_OF.pip }] : []);
      },
      // a copy of sprite s (drawn at X, Y on screen) with its window cut; scr(x, v) → the screen point of a floor point
      cut(key, s, X, Y, scr) {
        const T = STATE.get("in:" + key); if (!T || T.a <= 0.003 || !s?.c) return s;
        const t0 = root.performance?.now?.() ?? 0;
        let P = cutPool.get(key);
        if (!P) { const c = root.document.createElement("canvas"); P = { c, x: c.getContext("2d") }; cutPool.set(key, P); if (cutPool.size > 6) cutPool.delete(cutPool.keys().next().value); }
        if (P.c.width !== s.c.width || P.c.height !== s.c.height) { P.c.width = s.c.width; P.c.height = s.c.height; }
        const x = P.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, P.c.width, P.c.height); x.imageSmoothingEnabled = false;
        x.drawImage(s.c, 0, 0);
        cutWins(x, T, S, { style, k, scr }, X, Y);
        stats.layers++; stats.ms += (root.performance?.now?.() ?? 0) - t0;
        return Object.assign(Object.create(s), { c: P.c });
      },
      // a silhouette for someone hidden by something tall: outline and fade show them (as ever); peek, everyone but Pip
      // (his window shows him); off: nobody
      sil: (isPip) => S.mode === "outline" || S.mode === "fade" || (S.mode === "peek" && !isPip),
    };
    return I;
  }

  V.SeeThrough = { MODES, WHO, SIZE, SOFT, DEF, KINDS, settings, migrate, begin, indoor, override, boxes, hides, stats,
    peek: () => { const o = {}; for (const [k, st] of STATE) if (st.a > 0) o[k] = { a: Math.round(st.a * 100) / 100, wins: [...st.wins.keys()] }; return o; },
    _reset: () => { STATE.clear(); masks.clear(); cutPool.clear(); lastT = frameT = null; OVR = null; } };
})(typeof window !== "undefined" ? window : globalThis);
