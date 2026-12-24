// Pip's Homestead: drawing the farm cottage's inside (shared/village-house.js) — ONE painter for both styles, so the
// two always put every wall, door, chair and lamp in the same place. Each renderer calls it with its own camera and
// its own way of drawing a character (the 3D rig frames / the 2D sprites):
//   Village.HouseDraw.draw({ style: "3d" | "2d", ctx, k (art px per world px: 1 or 0.6), sx(x), sy(y) (world → screen),
//     game, drawFamily(q) (a family member's copy at q.x, q.y, q.z), drawPip(), shadow(x, y, w) })
// What it draws, back to front: the floor and the back wall (painted once per floor and style: a cached canvas), then
// everything standing (the furniture in its current state, the walls' cut tops and posts, the doors, the family, Pip)
// sorted by depth, then the cut-away front (the foundation's edge, the front windows as faint ghosts) on top. Whatever
// stands in front of Pip's room fades out of the way as he walks in (shared/village-house-occlude.js: room-aware, eased
// over 0.25 s, a solid cut-away stub left at the bottom); a tall piece or a wall's post right in front of him fades too;
// anyone partly hidden behind something tall shows a soft silhouette; the thing his E would use glows a little.
// The renderer adds the particles, the light (Village.House lights() / ambient()) and the HUD.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const R = Math.round;
  const caches = new Map();      // style|floor → the static floor + back wall (at most 4)
  const dressed = new Map();     // style|slots → the dressed dummy (at most 8)
  const WALL_Z = 64, KNEE = 14, CEIL = 92;
  // the low inside walls' colours (the wainscot's wood, both styles)
  // (the top: the cream plaster of the walls, as the low knee walls' cut top; the cut end: the wainscot's wood)
  const LOWWALL = { "3d": { top: "#e6d8bc", lit: "#fff4dc", shade: "#b4a282", ink: "#2a1e2a", face: "#8a5c3a", faceD: "#6e4630" },
    "2d": { top: "#e2d0ac", lit: "#f6ead0", shade: "#ae9874", ink: "#2a1c24", face: "#8a5a38", faceD: "#6a4228" } };   // (CEIL: where a hanging lamp's chain meets the ceiling beam, world px up)

  function sprite(style, name, state, rot) { return V.Interior?.get(style, name, state, rot) ?? null; }   // (rot: the way a piece faces)
  function stateOf(it, c) { return typeof it.st === "function" ? it.st(c) : it.st; }

  // ---- the floor, the back wall and the rugs: painted once
  function staticLayer(style, k, F, house) {
    const key = style + "|" + F.id; let c = caches.get(key); if (c) return c;
    const W = F.W ?? V.House.W ?? 320, X0 = -10, Y0 = -70;
    const cv = document.createElement("canvas"); cv.width = R((W + 20) * k); cv.height = R((70 + F.D + 24) * k);
    const g = cv.getContext("2d"); g.imageSmoothingEnabled = false;
    const P = (x) => R((x - X0) * k), Q = (y) => R((y - Y0) * k);
    const fl = sprite(style, F.floor), wl = sprite(style, F.wall);
    if (fl?.c) { g.save(); g.beginPath(); g.rect(P(0), Q(0), P(W) - P(0), Q(F.D) - Q(0)); g.clip(); for (let y = 0; y < F.D; y += 80) for (let x = 0; x < W; x += 80) g.drawImage(fl.c, P(x), Q(y)); g.restore(); }
    if (wl?.c) { g.save(); g.beginPath(); g.rect(P(0), 0, P(W) - P(0), Q(0)); g.clip(); for (let x = 0; x < W; x += 80) g.drawImage(wl.c, P(x), Q(0) - wl.c.height); g.restore(); }
    const bm = sprite(style, "beam_overhead"); if (bm?.c) for (let x = 0; x < W; x += 80) g.drawImage(bm.c, P(x), Q(0) - (wl?.c?.height ?? R(WALL_Z * k)) - R(4 * k), Math.min(bm.c.width, P(W) - P(x)), bm.c.height);
    // (what the map editor painted: floor materials, areas, paint, the back wall's bands, stairwell holes; nothing for
    // today's farmhouse: shared/village-building-run.js)
    V.BuildingRun?.paintStatic?.(g, style, k, F, P, Q, X0, Y0);
    for (const it of F.items) if (it.decal) { const s = sprite(style, it.vn ?? it.n, stateOf(it, {}), it.rot); if (s?.c) g.drawImage(s.c, P(it.x) - s.ax, Q(it.y) - s.ay); }
    // the inside walls' footing: the wall's own width on the floor (darker boards under it) and its shadow to the right
    // (the light comes from the upper left), so a low wall reads as a wall with a thickness, not a line
    for (const w of F.walls) {
      if (w.kind !== "v" || w.x0 <= 0 || w.x0 >= W || F.fullWalls) continue;
      g.fillStyle = "rgba(40,26,20,0.38)"; g.fillRect(P(w.x0 - 4), Q(w.y0), P(w.x0 + 4) - P(w.x0 - 4), Q(w.y1) - Q(w.y0));
      g.fillStyle = "rgba(30,20,24,0.16)"; g.fillRect(P(w.x0 + 4), Q(w.y0), Math.max(1, R(4 * k)), Q(w.y1) - Q(w.y0));
    }
    for (const w of F.walls) if (w.kind === "knee") { g.fillStyle = "rgba(30,20,24,0.14)"; g.fillRect(P(w.x0), Q(w.y0 + 3), P(w.x1) - P(w.x0), Math.max(1, R(3 * k))); }
    c = { c: cv, X0, Y0 }; caches.set(key, c); if (caches.size > 4) caches.delete(caches.keys().next().value);
    return c;
  }
  // a tile repeated along x (a slice of it: srcY, h in canvas px) from world x0 to x1 at screen row Y
  function tileX(g, s, X0, X1, Y, srcY = 0, h = null) {
    const hh = h ?? s.c.height; if (hh <= 0) return;
    for (let X = X0; X < X1; X += s.c.width) { const w = Math.min(s.c.width, X1 - X); g.drawImage(s.c, 0, srcY, w, hh, X, Y, w, hh); }
  }
  function tileY(g, s, X, Y0, Y1) {
    for (let Y = Y0; Y < Y1; Y += s.c.height) { const h = Math.min(s.c.height, Y1 - Y); g.drawImage(s.c, 0, 0, s.c.width, h, X, Y, s.c.width, h); }
  }

  // ---- the windows: the real outside behind them (the same sky, time of day and weather as the yard; the porch and
  // the yard beyond the front windows, the back meadow and its trees beyond the back ones), painted small and cheap:
  // the scene is cached (a couple of degrees of sun at a time), the rain and the lightning are drawn live over it
  const frames = new Map();   // style|name → the window's frame with its glass cut out (once, from its day/night art)
  const views = new Map();    // style|name|kind|sky → the painted view (at most 24)
  function frameOnly(style, name) {
    const key = style + "|" + name; if (frames.has(key)) return frames.get(key);
    const a = sprite(style, name, "day"), b = sprite(style, name, "night"), gl = a?.glass;
    let out = null;
    if (a?.c && b?.c && gl && a.c.width === b.c.width && a.c.height === b.c.height) {
      const c = document.createElement("canvas"); c.width = a.c.width; c.height = a.c.height;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(a.c, 0, 0);
      const da = g.getImageData(0, 0, c.width, c.height), cb = document.createElement("canvas"); cb.width = c.width; cb.height = c.height;
      const gb = cb.getContext("2d", { willReadFrequently: true }); gb.drawImage(b.c, 0, 0); const db = gb.getImageData(0, 0, c.width, c.height).data;
      for (let y = gl.y; y < gl.y + gl.h; y++) for (let x = gl.x; x < gl.x + gl.w; x++) { const i = (y * c.width + x) * 4; if (Math.abs(da.data[i] - db[i]) + Math.abs(da.data[i + 1] - db[i + 1]) + Math.abs(da.data[i + 2] - db[i + 2]) > 24) da.data[i + 3] = 0; }
      g.putImageData(da, 0, 0); out = { c, glass: gl, ax: a.ax, ay: a.ay };
    }
    frames.set(key, out); return out;
  }
  const rgb = (v) => (typeof v === "string" ? [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)] : v);
  const css = (c, m = [1, 1, 1]) => "rgb(" + Math.round(Math.min(255, c[0] * m[0])) + "," + Math.round(Math.min(255, c[1] * m[1])) + "," + Math.round(Math.min(255, c[2] * m[2])) + ")";
  // the sky's three bands by the sun's height (the yard's sky, simplified: night, twilight, day)
  const SKYB = [[-12, [10, 14, 40], [20, 26, 72], [40, 40, 100]], [-4, [42, 52, 120], [120, 90, 150], [230, 150, 130]], [4, [90, 130, 200], [210, 170, 170], [255, 205, 150]], [12, [110, 176, 236], [150, 202, 246], [204, 232, 250]]];
  function skyAt(el) { if (el <= SKYB[0][0]) return SKYB[0].slice(1); for (let i = 0; i < SKYB.length - 1; i++) { const A = SKYB[i], B = SKYB[i + 1]; if (el <= B[0]) { const t = (el - A[0]) / (B[0] - A[0]); return [1, 2, 3].map((j) => A[j].map((q, c) => q + (B[j][c] - q) * t)); } } return SKYB[SKYB.length - 1].slice(1); }
  function view(style, name, kind, w, h, game) {
    const st = game.vil.clock?.st ?? { el: 30, amb: [1, 1, 1] }, wx = game.vil.weather?.st, k = style === "2d" ? 0.6 : 1;
    const skyKey = Math.round((st.el ?? 30) / 2) + "|" + Math.round((wx?.clouds ?? 0) * 4) + "|" + ((wx?.snow ?? 0) > 0.3 ? "s" : "");
    const key = style + "|" + name + "|" + kind + "|" + skyKey;
    let v = views.get(key); if (v) return v;
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
    // (the yard's own sky colours, so a window shows exactly the sky you'd see stepping outside)
    const cols = V.Sky?.skyColors ? V.Sky.skyColors(st.el ?? 30) : skyAt(st.el ?? 30), amb = st.amb ?? [1, 1, 1];
    const cl = wx?.clouds ?? 0, grey = (cc) => cc.map((q, i) => q * (1 - cl * 0.45) + [150, 156, 170][i] * cl * 0.45);
    const horizon = Math.round(h * (kind === "front" ? 0.52 : 0.64));
    // the sky in three bands (pixel art: no smooth gradient)
    for (let i = 0; i < 3; i++) { g.fillStyle = css(grey(cols[i])); g.fillRect(0, Math.floor(horizon * i / 3), w, Math.ceil(horizon / 3) + 1); }
    if ((st.el ?? 30) < -6) { g.fillStyle = "#f4f0ff"; for (let i = 0; i < 4; i++) g.fillRect((i * 37 + 11) % w, (i * 13 + 3) % Math.max(1, horizon - 2), 1, 1); }
    if (cl > 0.35) { g.fillStyle = css([210, 214, 224], amb); g.fillRect(Math.round(w * 0.1), Math.round(horizon * 0.25), Math.round(w * 0.5), Math.max(1, Math.round(3 * k))); g.fillRect(Math.round(w * 0.45), Math.round(horizon * 0.45), Math.round(w * 0.45), Math.max(1, Math.round(2 * k))); }
    const snow = (wx?.snow ?? 0) > 0.3, grass = snow ? [232, 236, 244] : [118, 178, 86], grass2 = snow ? [210, 216, 230] : [92, 150, 70], tree = [58, 108, 64], wood = [150, 104, 64];
    if (kind === "back") {
      // the back meadow: a line of oaks on the far side, the grass up to the wall
      g.fillStyle = css(tree, amb); for (let i = 0; i < 4; i++) { const tx = Math.round((i * 0.31 + 0.07) * w), r = Math.max(1, Math.round(h * (0.1 + (i % 2) * 0.04))); g.fillRect(tx - r, horizon - r * 2, r * 2, r * 2); g.fillRect(tx - 1, horizon - 1, 2, 2); }
      g.fillStyle = css(grass2, amb); g.fillRect(0, horizon, w, h - horizon);
      g.fillStyle = css(grass, amb); g.fillRect(0, horizon + Math.round(3 * k), w, h - horizon);
    } else {
      // the front: the yard and the far trees, the path, the porch rail and its posts right outside the glass
      g.fillStyle = css(tree, amb); for (let i = 0; i < 3; i++) { const tx = Math.round((i * 0.4 + 0.15) * w), r = Math.max(1, Math.round(h * 0.07)); g.fillRect(tx - r, horizon - r * 2, r * 2, r * 2); }
      g.fillStyle = css(grass, amb); g.fillRect(0, horizon, w, h - horizon);
      g.fillStyle = css([212, 188, 138], amb); g.fillRect(Math.round(w * 0.55), horizon + 2, Math.max(2, Math.round(w * 0.12)), h - horizon);
      const ry = Math.round(h * 0.72); g.fillStyle = css(wood, amb); g.fillRect(0, ry, w, Math.max(1, Math.round(2 * k)));
      for (let x = 2; x < w; x += Math.max(4, Math.round(9 * k))) g.fillRect(x, ry, Math.max(1, Math.round(k * 1.5)), h - ry);
    }
    v = c; views.set(key, v); if (views.size > 24) views.delete(views.keys().next().value);
    return v;
  }
  // a window with its outside: the view in the glass, the live rain and lightning over it, then the frame
  function drawWindow(g, style, name, kind, X, Y, game, alpha = 1) {
    const fr = frameOnly(style, name); if (!fr) return false;
    const gl = fr.glass, v = view(style, name, kind, gl.w, gl.h, game), wx = game.vil.weather?.st, t = game.t;
    g.globalAlpha = alpha;
    g.drawImage(v, X + gl.x, Y + gl.y);
    const rain = wx?.rain ?? 0;
    if (rain > 0.15) { g.fillStyle = "rgba(200,215,240,0.75)"; const n = Math.round(2 + rain * 6); for (let i = 0; i < n; i++) { const rx = Math.floor(((i * 53.7 + t * 23) % gl.w + gl.w) % gl.w), ry = Math.floor(((i * 31.3 + t * 90) % gl.h + gl.h) % gl.h); g.fillRect(X + gl.x + rx, Y + gl.y + ry, 1, Math.min(3, gl.h - ry)); } }
    if ((wx?.flash ?? 0) > 0.02) { g.fillStyle = "rgba(236,240,255," + Math.min(0.9, wx.flash) + ")"; g.fillRect(X + gl.x, Y + gl.y, gl.w, gl.h); }
    g.drawImage(fr.c, X, Y);
    g.globalAlpha = 1;
    return true;
  }
  // (a floor: the one Pip's on, or — ghost — the one he's just left by the stairs, drawn without anyone on it)
  // Layering, back to front: the cached floor, back wall and rugs; then everything standing, sorted by where it meets
  // the floor (a piece by its front edge — the stairs by sortY —, things on a piece just over it, a picture on a side wall
  // by its y + its height up the wall, the hanging lamps and the beams last; sleepers over their bed, then the bed's
  // quilt over them; someone standing BESIDE a deep piece — a bed's side, the table's end — over it); then the cut-away
  // front. What's in front of Pip's room fades out of the way (shared/village-house-occlude.js: room-aware, eased); a
  // tall piece right in front of Pip fades too; anyone partly hidden by something solid shows a soft silhouette.
  // (P9.4: the silhouettes of anyone hidden behind something tall: on by default as before; localStorage
  // "pip-silhouettes" = "off" or Village.HouseDraw.silhouettes(false) turns them off; the owner decides, D11)
  const SIL = { on: (() => { try { return root.localStorage?.getItem("pip-silhouettes") !== "off"; } catch { return true; } })() };
  const SPLIT = { mode: null };   // (two-part tall pieces: null = each piece's own setting; Village.Options sets true / false)
  // (P10.1: a piece's animation this frame: its art's meta.anim[state], or the instance's own frame set; phase and speed)
  function animOf(style, it, st) {
    const base = V.Interior?.sprites?.[style]?.[it.n]?.meta?.anim?.[st], own = it.animFrames?.[st];
    if (!own) return base;
    return Array.isArray(own) ? { frames: own, fps: base?.fps ?? 6 } : { frames: own.frames ?? base?.frames, fps: own.fps ?? base?.fps ?? 6 };
  }
  const phaseOf = (it) => { if (it._ph != null) return it._ph; let h = 2166136261; for (const ch of String(it.id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (it._ph = it.animPhase === "random" ? (h >>> 0) / 4294967296 : +it.animPhase || 0); };
  function frameIx(it, A, t) {
    const n = A.frames.length, fps = (A.fps ?? 6) * (it.animSpeed ?? 1);
    return it.animPhase == null ? Math.floor(t * fps) % n : ((Math.floor(t * fps + phaseOf(it) * n) % n) + n) % n;
  }
  const fpCache = new WeakMap();   // item → its footprint on the floor (world px, absolute), from the 3D sprite
  function footprint(it) {
    if (fpCache.has(it)) return fpCache.get(it);
    let fp = null;
    if (!it.on && !it.decal && it.z == null && it.sortY == null && it.y != null) {
      const s = sprite("3d", it.vn ?? it.n, typeof it.st === "function" ? undefined : it.st, it.rot), so = s?.solid;
      if (so && typeof so.y0 === "number" && -so.y0 >= 8) fp = { x0: it.x + so.x0, x1: it.x + so.x1, back: it.y + so.y0, w0: it.x - s.ax, w1: it.x - s.ax + s.c.width };
      // (P9.2: a turned piece's true footprint — the diagonal views' solidPoly, or the item's own, world px — so whoever stands
      // in front of its slanted front edge is drawn over it, not just whoever's past its anchor)
      const poly = Array.isArray(it.solidPoly) && it.solidPoly.length > 2 ? it.solidPoly : Array.isArray(s?.solidPoly) && s.solidPoly.length > 2 ? s.solidPoly.map(([x, y]) => [it.x + x, it.y + y]) : null;
      if (poly) { const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]); fp = Object.assign(fp ?? { w0: it.x - (s?.ax ?? 0), w1: it.x - (s?.ax ?? 0) + (s?.c?.width ?? 0) }, { x0: Math.min(...xs), x1: Math.max(...xs), back: Math.min(...ys), poly }); }
    }
    fpCache.set(it, fp); return fp;
  }
  // the polygon's front (largest y) and back edge at x, or null outside it
  function edgeAt(poly, x, front) {
    let best = null;
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
      if (x < Math.min(ax, bx) || x > Math.max(ax, bx)) continue;
      const y = bx === ax ? (front ? Math.max(ay, by) : Math.min(ay, by)) : ay + (by - ay) * (x - ax) / (bx - ax);
      if (best == null || (front ? y > best : y < best)) best = y;
    }
    return best;
  }
  // the split row of a two-part piece (P9.2): canvas rows above it are its top part (sorted at the footprint's back), the
  // rest its base (sorted at its front). it.split / the asset's meta.split: true, false or "auto" (deep ≥ 20 px and tall)
  function splitRow(it, s, fp, k) {
    // (Rooms & lighting: SPLIT.mode false = no two-part pieces at all; true = every tall, deep piece "auto" unless it says)
    if (SPLIT.mode === false) return null;
    const want = it.split ?? s.split ?? (SPLIT.mode === true ? "auto" : false); if (!want || !fp || it.on || it.z != null) return null;
    const depth = it.y - fp.back;
    if (want === "auto" && !(depth >= 20 && s.ay / k - depth >= 40)) return null;
    const row = Math.round(s.ay - depth * k);
    return row > 2 && row < s.c.height - 2 ? row : null;
  }
  // a sprite drawn at opacity a; while faded, its bottom `stub` world px (the cut-away base) stay solid
  function blit(g, s, X, Y, a, stub, k, r0 = 0, r1 = null) {
    const c = s.c, rows = r0 > 0 || (r1 != null && r1 < c.height);
    if (a >= 0.999 && !rows) { g.drawImage(c, X, Y); return; }
    const w = c.width, h = r1 ?? c.height, cut = Math.max(r0, stub > 0 ? Math.max(0, Math.min(h, R(s.ay - stub * k))) : h);
    const keep = g.globalAlpha;
    if (cut > r0) { g.globalAlpha = keep * Math.min(1, a); g.drawImage(c, 0, r0, w, Math.min(cut, h) - r0, X, Y + r0, w, Math.min(cut, h) - r0); }
    if (cut < h) { g.globalAlpha = keep; g.drawImage(c, 0, cut, w, h - cut, X, Y + cut, w, h - cut); }
    g.globalAlpha = keep;
  }
  // does a piece's art really cover Pip (not just its box)? 9 points on his body against the sprite's opaque pixels (a
  // 1-bit mask per sprite canvas, made once: a WeakMap, so it goes when the sprite does)
  const masks = new WeakMap();
  function opaqueAt(c, x, y) {
    let m = masks.get(c);
    if (m === undefined) {
      m = null;
      try { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; m = new Uint8Array(c.width * c.height); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 60 ? 1 : 0; } catch { m = null; }
      masks.set(c, m);
    }
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) return false;
    return m ? m[(y | 0) * c.width + (x | 0)] === 1 : true;
  }
  function covers(p, box, k, need = 2) {
    let n = 0;
    for (const fx of [0.2, 0.5, 0.8]) for (const fv of [0.15, 0.5, 0.85]) {
      const wx = box.x0 + (box.x1 - box.x0) * fx, wv = box.v0 + (box.v1 - box.v0) * fv;
      // (a wall's cut top, a tiled strip: solid all over its box)
      if (!p.s?.c) { if (wx >= p.box.x0 && wx < p.box.x1 && wv >= p.box.v0 && wv < p.box.v1 && ++n >= need) return true; continue; }
      if (opaqueAt(p.s.c, (wx - p.box.x0) * k, (wv - p.box.v0) * k) && ++n >= need) return true;
    }
    return false;
  }
  // the silhouette canvases (screen-sized, reused: at most 4 characters + 2 work canvases)
  const silPool = [];
  let silN = 0;   // (how many silhouettes the last frame drew: for the tests)
  let splitN = 0, splitAcc = 0;   // (how many two-part pieces the last frame drew: Rooms & lighting's tests)
  function silCv(i, src) {
    let cv = silPool[i]; if (!cv) { cv = silPool[i] = document.createElement("canvas"); }
    if (cv.width !== src.width || cv.height !== src.height) { cv.width = src.width; cv.height = src.height; }
    const g = cv.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, cv.width, cv.height); g.imageSmoothingEnabled = false;
    return cv;
  }
  // someone partly hidden: a light rim round them and a ghost of them, only where the solid things in front cover them
  function silhouette(g, e, cv) {
    const T = silCv(4, cv), tg = T.getContext("2d"), M = silCv(5, cv), mg = M.getContext("2d");
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) tg.drawImage(cv, dx, dy);
    tg.globalCompositeOperation = "destination-out"; tg.drawImage(cv, 0, 0);
    tg.globalCompositeOperation = "source-in"; tg.fillStyle = "#fff3d6"; tg.fillRect(0, 0, T.width, T.height);
    tg.globalCompositeOperation = "source-over"; tg.globalAlpha = 0.38; tg.drawImage(cv, 0, 0); tg.globalAlpha = 1;
    mg.setTransform(g.getTransform());
    for (const q of e.occ) if (typeof q.drawn === "function") q.drawn(mg); else if (q.drawn) mg.drawImage(q.drawn[0], q.drawn[1], q.drawn[2]);
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.globalCompositeOperation = "source-in"; mg.drawImage(T, 0, 0); mg.globalCompositeOperation = "source-over";
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.8; g.drawImage(M, 0, 0); g.restore();
  }
  function drawFloor(Rd, fl, ghost) {
    const { style, ctx: g, k, sx, sy, game } = Rd, house = game.house, f = fl ?? house.floor, F = house.FLOORS[f], o = house.origin(f);
    const c = house.ctx(), pin = ghost ? { x: -999, y: 999 } : house.pipIn();
    const OC = V.HouseOcclude?.begin(Rd, f, ghost) ?? null;
    // (seeing Pip behind a tall piece: the player's choice, peek window / fade / outline / nothing, shared/village-seethrough.js;
    // the room-aware fade above stays as it is, and a piece it has already faded never gets a window too)
    const SEEI = !ghost && V.SeeThrough ? V.SeeThrough.indoor(game, style, k) : null, seeScr = (x, v) => [sx(o.x + x), sy(o.y + v)];
    // 1. the floor and the back wall
    const S = staticLayer(style, k, F, house);
    g.drawImage(S.c, sx(o.x + S.X0), sy(o.y + S.Y0));
    // 2. everything standing, by depth
    const ents = [];
    const ix = new Map(F.items.map((it) => [it.id, it]));
    const at = (s, x, y, z = 0) => [sx(o.x + x) - s.ax, sy(o.y + y) - R(z * k) - s.ay];
    const lying = ["lying", "lieDown", "getUp"].includes(game.pc.state);
    const pipSort = ghost ? null : house.pipSortY?.() ?? null;
    let pipKey = pipSort ?? pin.y + (lying ? 0.5 : 0);
    const pz = (game.pc.z ?? 0) + (game.pc.ground ?? 0), pipBox = { x0: pin.x - 7, x1: pin.x + 7, v0: pin.y - pz - 30, v1: pin.y - pz };
    const ov = (a, b, m) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) >= m && Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) >= m;
    // (where each piece stands and its sort key; then how see-through it is this frame, hosts before what's on them)
    const P = [], fade = new Map(), seeNear = new Set();   // (seeNear: the tall pieces right in front of Pip this frame)
    for (const it of F.items) {
      if (it.decal) continue;
      let s, x, y, z = 0, key;
      if (it.n === "mannequin" && it.dressed) {
        const slots = game.mannequin?.slots ?? {}, sk = style + "|" + JSON.stringify(slots);
        s = dressed.get(sk);
        if (!s) { const m = V.Interior?.sprites?.[style]?.mannequin?.meta; s = m?.draw?.(style, slots) ?? sprite(style, "mannequin"); if (s) { dressed.set(sk, s); if (dressed.size > 8) dressed.delete(dressed.keys().next().value); } }
      } else {
        const st = it.lamp ? (V.BuildingRun?.lampState?.(it, house, game) ?? (house.lampOn(it.lamp) ? "lit" : "out")) : stateOf(it, c);   // (a lamp's own lit state, a candle's snuff: the data)
        // (a library piece's animated state: meta.anim[state] = { frames, fps } — the flame, the pump, the flush — on the
        // shared clock)
        // (it.still: its animation switched off in the map editor; it.vn: its own look, a recolour / scale made there)
        // (P10.1, per instance from the map editor: its own frame set per state, a phase, a speed; it.animIdle false = the
        // idle loop off, its state's first frame)
        const A = it.still ? null : animOf(style, it, st);
        s = sprite(style, it.vn ?? it.n, A?.frames?.length ? (it.animIdle === false ? A.frames[0] : A.frames[frameIx(it, A, game.t)]) : st, it.rot);
      }
      if (!s?.c) continue;
      if (V.Damage?.look) s = V.Damage.look(style, it, s, game, k) ?? s;   // (creator C36: a breakable's wobble, flash and damage look; null for everything else)
      if (it.on) { const h = ix.get(it.on.id); if (!h) continue; x = (h.x ?? 0) + it.on.dx; y = (h.y ?? 0) + it.on.dy; z = (h.z ?? 0) + it.on.dz; key = (h.z != null && !h.wallOn ? 0.3 : h.sortY ?? h.y) + 0.05; }
      else if (it.z != null && !it.wallOn) {
        // hung: on the back wall (no y: first of all), from the ceiling (the hanging lamps, the beams: last of all), or on a
        // side wall (by its y and its height up the wall: over what stands below it, under whoever walks in front of it)
        x = it.x; y = it.y ?? 0; z = it.z;
        key = s.mount === "overhead" || it.overhead ? 1e4 + y : it.y == null ? 0.2 : it.sortY ?? y + z;
      } else { x = it.x; y = it.y; key = it.sortY ?? y; }   // (sortY: the stairs sort by their top end, so whoever's on them is drawn over them)
      { const dy = it.sortDy ?? s.sortDy; if (dy && !it.on && it.sortY == null) key += dy * (it._sc ?? 1); }   // (P9.2: the sort anchor moved, from the editor or the asset)
      const box = { x0: x - s.ax / k, x1: x + (s.c.width - s.ax) / k, v0: y - z - s.ay / k, v1: y - z + (s.c.height - s.ay) / k };
      P.push({ it, s, x, y, z, key, box });
    }
    // (someone standing beside a deep piece — along a bed, at the table's end — is drawn over it, not under it)
    const beside = (ky, cx) => {
      for (const p of P) {
        const fp = footprint(p.it); if (!fp || ky <= fp.back || ky >= p.key) continue;
        if ((cx < fp.x0 - 1 || cx > fp.x1 + 1) && cx > fp.w0 - 8 && cx < fp.w1 + 8) ky = p.key + 0.08;
        // (in front of a turned piece's slanted front edge: drawn over it)
        else if (fp.poly && cx >= fp.x0 && cx <= fp.x1) { const fy = edgeAt(fp.poly, cx, true); if (fy != null && ky > fy + 0.5) ky = p.key + 0.08; }
      }
      return ky;
    };
    // (where Pip sorts once he's put over anything he stands beside or in front of: a piece he's drawn over never fades for him)
    const pipOver = ghost || pipSort != null || lying || house.pipBed ? pipKey : beside(pipKey, pin.x);
    if (OC) for (const p of P) if (!p.it.on && OC.rec(p.it.id)) {
      // (a tall piece drawn over Pip, right in front of him: see-through too, so he's never lost behind it)
      const near = !ghost && p.key > pipOver && ov(p.box, pipBox, 3) && !(p.it.n === "stairs" && house.STAIR?.onRun(pin.x, pin.y)) && covers(p, pipBox, k);
      fade.set(p.it.id, OC.a(p.it.id, SEEI ? SEEI.fadeTo(p.it, near) : near ? 0.22 : 1));
      if (SEEI) p.peek = SEEI.peek(f + ":" + p.it.id, p.it, near, fade.get(p.it.id)) > 0;
      if (near) seeNear.add(p.it.id);
    }
    const seeS = (p, s, X, Y) => (p.peek ? SEEI.cut(f + ":" + p.it.id, s, X, Y, seeScr) : s);   // (its sprite with the peek window cut)
    for (const p of P) {
      const { it, s, x, y, z, key } = p, a = fade.get(it.on ? it.on.id : it.id) ?? 1, stub = OC && !it.on ? OC.stub(it.id) : 0;
      const focus = house.focus === it.id, fire = it.still && typeof it.st === "string" ? it.st : c.hearth;   // (a fire frozen lit / cold in the editor)
      // (P9.2: a two-part piece: its top part sorted at the footprint's back, drawn as its own entity below)
      const sr = splitRow(it, s, footprint(it), k); if (sr != null) splitAcc++;
      if (sr != null) { const fp = footprint(it), te = { y: Math.min(key - 0.01, fp.back + 0.01), box: p.box, p, a, tall: Boolean(OC?.rec(it.id)), drawn: null, d: () => { const [X, Y] = at(s, x, y, z); blit(g, seeS(p, s, X, Y), X, Y, a, stub, k, 0, sr); te.drawn = (G) => G.drawImage(s.c, 0, 0, s.c.width, sr, X, Y, s.c.width, sr); } }; ents.push(te); }
      const e = { y: key, box: it.n === "stairs" || it.n === "stairs_top" ? null : p.box, p, a, tall: Boolean(OC?.rec(it.on ? it.on.id : it.id)), drawn: null, d: () => {
        const [X, Y] = at(s, x, y, z);
        // (a lamp hung from the ceiling: its chain up to the beam it hangs from, so it reads as hanging, never standing)
        if (it.hang) { const cx = sx(o.x + x), top = Y, ceil = sy(o.y + y) - R(CEIL * k); if (top > ceil) { g.globalAlpha = a; g.fillStyle = style === "2d" ? "#2a1c24" : "#3a3040"; g.fillRect(cx - 1, ceil, Math.max(1, R(k * 1.5)), top - ceil + 1); g.fillStyle = style === "2d" ? "#8a6a3a" : "#c8a050"; for (let yy = ceil + 1; yy < top; yy += Math.max(2, R(3 * k))) g.fillRect(cx - 1, yy, 1, 1); g.fillStyle = style === "2d" ? "#5a3a26" : "#6a4a30"; g.fillRect(cx - R(5 * k), ceil - R(3 * k), R(10 * k), R(3 * k)); g.globalAlpha = 1; } }
        if (!(it.view && drawWindow(g, style, it.n, it.view, X, Y, game, a))) blit(g, seeS(p, s, X, Y), X, Y, a, stub, k, sr ?? 0);
        e.drawn = [s.c, X, Y];
        // (the library fireplace's fire: its own overlay, the same anchor, while it's lit)
        if (it.fire && fire === "lit") { const A2 = V.Interior?.sprites?.[style]?.[it.fire]?.meta?.anim?.f, fps = (A2?.fps ?? 8) * (c.hearthFire === "roaring" && !it.still ? 1.5 : 1), fr = sprite(style, it.fire, A2 ? A2.frames[Math.floor(game.t * fps) % A2.frames.length] : "f0", it.rot); if (fr?.c) blit(g, fr, X + s.ax - fr.ax, Y + s.ay - fr.ay, a, stub, k); }
        // (a clock's hands from the game time, over its face: meta.clockFace; shared/village-building-run.js)
        if (it._clock !== false && V.BuildingRun?.clockHands) { if (it._clock == null) it._clock = Boolean(V.Interior?.sprites?.["3d"]?.[it.n]?.meta?.clockFace); if (it._clock) V.BuildingRun.clockHands(g, it, s, X, Y, k, style, game, a); }
        if (focus) { g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.16 * a; g.drawImage(s.c, X, Y); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; }
        // the fire in the hearth
        if (it.n === "hearth" && fire === "lit") { const fr = sprite(style, "hearth_fire", "f" + (Math.floor(game.t * 8) % 6)); if (fr?.c) { const off = s.fire ?? { dx: 0, dy: -16 }; g.globalAlpha = a; g.drawImage(fr.c, sx(o.x + x + off.dx) - fr.ax, sy(o.y + y + off.dy) - fr.ay); g.globalAlpha = 1; } }
      } };
      ents.push(e);
    }
    // the walls running front–back: their cut tops (at full height) and the posts at their ends; the low cut-down walls
    // between a back and a front room (faded out of the way while Pip's in the room behind)
    const cap = sprite(style, F.capV ?? "wall_cap_v"), post = sprite(style, F.post ?? "wall_end"), wallT = sprite(style, F.wall), capH = sprite(style, "wall_cap_h");
    F.walls.forEach((w, i) => {
      // (the outside walls stand full height at the floor's edges; the inside walls are cut low — a cap on top and the cut
      // end posts — so they read as walls without hiding the room behind: shared/village-house-occlude.js wallH)
      const WZ = w.kind === "v" ? (V.HouseOcclude?.wallH?.(F, w) ?? F.wallZ ?? WALL_Z) : WALL_Z, low = w.kind === "v" && WZ < 40;
      // (a full-height wall's cut top and its end posts right in front of Pip: see-through as well, as a tall piece is)
      const capB = w.kind === "v" && cap?.c ? { x0: w.x0 - cap.c.width / 2 / k, x1: w.x0 + cap.c.width / 2 / k, v0: w.y0 - WZ, v1: w.y1 - WZ + 2 } : null;
      const postB = (y) => (post?.c ? { x0: w.x0 - post.ax / k, x1: w.x0 + (post.c.width - post.ax) / k, v0: y - (low ? WZ : post.ay / k), v1: y + (post.c.height - post.ay) / k } : null);
      const pB1 = w.kind === "v" ? postB(w.y1) : null, pB0 = w.kind === "v" && w.y0 > 0 ? postB(w.y0) : null;
      const hit = (b, key, s2) => b && key > pipKey && ov(b, pipBox, 2) && covers({ s: s2, box: b }, pipBox, k, 2);
      const near = !ghost && w.kind === "v" && !low && (hit(capB, w.y1 - 0.4, null) || hit(pB1, w.y1 - 0.3, post) || hit(pB0, w.y0 + 0.2, post));
      const a = OC ? OC.a("wall:" + i, near ? (SEEI ? SEEI.fadeTo(null, true, true) : 0.22) : 1) : 1, A =(fn, m = 1) => () => { const aa = a * m; if (aa < 0.999) { g.globalAlpha = aa; fn(); g.globalAlpha = 1; } else fn(); };
      // (a false wall in it, shared/village-falsewalls.js: drawn as the wall; its runs fade when revealed, ripple when passed)
      const FW = V.FalseWalls?.spans(F).length ? V.FalseWalls : null, fwA = (a0, a1) => (FW ? FW.alpha(F, w, a0, a1, game.t) : 1);
      if (FW) for (const e of FW.ents(F, w, WZ, style, k, o, sx, sy, game, g)) ents.push(e);
      if (w.kind === "v") {
        if (low) {
          // a low inside wall, drawn as what the camera sees of it: its top (6 px thick, the lit left edge, the shaded
          // right edge, an ink line each side) in short runs, each sorted at its own front end so whoever stands beside it
          // is drawn in the right order; and its cut front end (the wall's section: wainscot boards under a top band)
          const C = LOWWALL[style] ?? LOWWALL["3d"], xl = sx(o.x + w.x0 - 4), xr = sx(o.x + w.x0 + 4), hz = R(WZ * k);
          for (let y = w.y0; y < w.y1; y += 8) {
            const ya = y, yb = Math.min(w.y1, y + 8), sb = { x0: w.x0 - 4, x1: w.x0 + 4, v0: ya - WZ, v1: yb - WZ + 2 };
            const paint = (G) => { const Y0 = sy(o.y + ya) - hz, Y1 = sy(o.y + yb) - hz; G.fillStyle = C.top; G.fillRect(xl, Y0, xr - xl, Y1 - Y0); G.fillStyle = C.lit; G.fillRect(xl + 1, Y0, 1, Y1 - Y0); G.fillStyle = C.shade; G.fillRect(xr - 2, Y0, 1, Y1 - Y0); G.fillStyle = C.ink; G.fillRect(xl, Y0, 1, Y1 - Y0); G.fillRect(xr - 1, Y0, 1, Y1 - Y0); if (ya === w.y0 && w.y0 > 0) G.fillRect(xl, Y0, xr - xl, 1); };
            ents.push({ y: yb - 0.4, box: sb, p: { s: null, box: sb }, a, tall: false, drawn: paint, d: A(() => paint(g), fwA(ya, yb)) });
          }
          const face = (G) => { const Yt = sy(o.y + w.y1) - hz, Yb = sy(o.y + w.y1); G.fillStyle = C.face; G.fillRect(xl, Yt, xr - xl, Yb - Yt); G.fillStyle = C.faceD; for (let X = xl + 2; X < xr - 1; X += 2) G.fillRect(X, Yt + 2, 1, Yb - Yt - 3); G.fillStyle = C.lit; G.fillRect(xl, Yt, xr - xl, 1); G.fillStyle = C.ink; G.fillRect(xl, Yt, 1, Yb - Yt); G.fillRect(xr - 1, Yt, 1, Yb - Yt); G.fillRect(xl, Yb - 1, xr - xl, 1); };
          ents.push({ y: w.y1 - 0.3, box: null, a, d: A(() => face(g)) });
        } else if (cap?.c) {
          // (in short runs, each sorted at its own front end: someone standing beside the wall is drawn in the right order)
          const seg = low || FW ? 8 : w.y1 - w.y0;
          for (let y = w.y0; y < w.y1; y += seg) {
            const ya = y, yb = Math.min(w.y1, y + seg), sb = { x0: capB.x0, x1: capB.x1, v0: ya - WZ, v1: yb - WZ + 2 };
            const paint = (G) => tileY(G, cap, sx(o.x + w.x0) - R(cap.c.width / 2), sy(o.y + ya) - R(WZ * k), sy(o.y + yb) - R(WZ * k));
            ents.push({ y: yb - 0.4, box: sb, p: { s: null, box: sb }, a, tall: !low, drawn: paint, d: A(() => paint(g), fwA(ya, yb)) });
          }
        }
        if (post?.c && !low) {
          const ph = low ? Math.min(post.c.height, R(WZ * k) + R(post.c.height - post.ay)) : post.c.height;   // (cut low: just its bottom)
          const putPost = (y, b, key) => { const e = { y: key, box: b, p: { s: low ? null : post, box: b }, a, tall: !low, drawn: null, d: A(() => { const [X, Y] = at(post, w.x0, y); g.drawImage(post.c, 0, post.c.height - ph, post.c.width, ph, X, Y + post.c.height - ph, post.c.width, ph); e.drawn = [post.c, X, Y]; }) }; ents.push(e); };
          putPost(w.y1, pB1, w.y1 - 0.3); if (w.y0 > 0) putPost(w.y0, pB0, w.y0 + 0.2);
        }
      } else if (w.kind === "knee" && wallT?.c) {
        // cut low (the dollhouse view): the bottom of the wall (its wainscot and baseboard) and the cut top over it
        ents.push({ y: w.y0 + 3, d: A(() => {
          const hh = R(KNEE * k), X0 = sx(o.x + w.x0), X1 = sx(o.x + w.x1), Yf = sy(o.y + w.y0 + 3);
          const pcs = FW?.pieces(F, w, game.t);
          if (pcs) { for (const [p0, p1, m] of pcs) { const Xa = sx(o.x + p0), Xb = sx(o.x + p1); g.save(); g.globalAlpha *= m; g.beginPath(); g.rect(Xa, -1e5, Xb - Xa, 2e5); g.clip(); tileX(g, wallT, X0, X1, Yf - hh, wallT.c.height - hh, hh); if (capH?.c) tileX(g, capH, X0, X1, sy(o.y + w.y0 - 3) - hh); g.restore(); } return; }
          tileX(g, wallT, X0, X1, Yf - hh, wallT.c.height - hh, hh);
          if (capH?.c) tileX(g, capH, X0, X1, sy(o.y + w.y0 - 3) - hh);
        }) });
      }
    });
    // the side doors (they swing open as anyone passes)
    // (open, its leaf stands square to the wall at the doorway's back end — 28 px behind its front end in the art — so the
    // leaf sorts there, and the jambs and threshold at the front end: someone walking past in front of the open leaf is
    // drawn over it)
    for (const d of F.doors) {
      // (a swinging door model, art3d/lib-doors3d.js, in any wall: the frame of its swing from how far open it is; the
      // editor, with no doorK, shows the opening's own state; a broken state stays)
      if (d.n) {
        const FR = V.LibDoors?.FRAMES ?? ["closed", "swing1", "ajar", "swing2", "open"], kk = house.doorK ? house.doorK(d.id) : null;
        const st = kk == null ? (d.state ?? "closed") : !FR.includes(d.state ?? "closed") ? d.state : FR[Math.round(kk * (FR.length - 1))];
        const params = d.both && d.away ? Object.assign({}, d.params, { swing: d.away }) : d.params, ds = V.Interior?.get(style, d.n, st, d.rot, d.pal ? { params, pal: d.pal } : { params }); if (!ds?.c) continue;
        const key = d.cy + Math.max(0, d.ny * (params.swing === "out" ? -1 : 1)) * d.lw * (kk ?? 0) * 0.5 + 0.1;
        ents.push({ y: key, d: () => { const [X, Y] = at(ds, d.ax, d.ay); g.drawImage(ds.c, X, Y); } });
        continue;
      }
      const open = house.doorOpen(d.id), s = sprite(style, "door_side", open ? "open" : "closed"); if (!s?.c) continue;
      if (!open) { ents.push({ y: d.y1 - 0.2, d: () => { const [X, Y] = at(s, d.x, d.y1); g.drawImage(s.c, X, Y); } }); continue; }
      const cut = Math.max(0, Math.min(s.c.height, R(s.ay - 28 * k))), w = s.c.width, yl = d.y1 - 28;
      const lb = { x0: d.x - s.ax / k, x1: d.x + (w - s.ax) / k, v0: d.y1 - s.ay / k, v1: yl };
      const leaf = { y: yl + 0.1, box: lb, p: { s: null, box: lb }, a: 1, tall: true, drawn: null, d: () => { const [X, Y] = at(s, d.x, d.y1); if (cut > 0) g.drawImage(s.c, 0, 0, w, cut, X, Y, w, cut); leaf.drawn = (G) => { if (cut > 0) G.drawImage(s.c, 0, 0, w, cut, X, Y, w, cut); }; } };
      ents.push(leaf, { y: d.y1 - 0.2, d: () => { const [X, Y] = at(s, d.x, d.y1); if (cut < s.c.height) g.drawImage(s.c, 0, cut, w, s.c.height - cut, X, Y + cut, w, s.c.height - cut); } });
    }
    // the things he's brought in and put down (village-house-items.js: the club leaning on his bed…)
    house.items?.ents?.(Rd, f, (e) => ents.push(e));
    // the family (and Biscuit, for the moment he's in), and Pip
    const fam = ghost ? [] : house.drawList();
    for (const q of fam) {
      const qx = q.x - o.x, qy = q.y - o.y, qz = q.z ?? 0, small = q.id === "patches" || q.id === "soot", tall = q.id === "mom" || q.id === "grandpip";
      let key = (q.sortY ?? q.y) - o.y + (q.seated ? 0.6 : 0);
      if (q.sortY == null && !q.seated && !q.inBed) key = beside(key, qx);
      ents.push({ y: key, noSil: Boolean(q.seated || q.inBed), ch: { x0: qx - (small ? 6 : 8), x1: qx + (small ? 6 : 8), v0: qy - qz - (small ? 14 : q.id === "biscuit" ? 20 : tall ? 44 : 32), v1: qy - qz }, d: (G = g) => {
        // (asleep in bed: lying along it on their back, the head on the pillow, then the quilt drawn back over them from
        // the turned-down sheet on)
        if (q.inBed?.lie && !house.debug.noclip) { lieDraw(G, sx(q.x), sy(q.y) - R((q.z ?? 0) * k), () => Rd.drawFamily(q, G), q.inBed.dir); quiltOver(G, style, q.inBed, sx, sy, k); return; }
        clipAt(G, q.clipY != null ? sy(q.clipY) : null, () => Rd.drawFamily(q, G));
      } });
    }
    if (!ghost) {
      if (pipSort == null && !lying && !house.pipBed) pipKey = beside(pipKey, pin.x);
      ents.push({ y: pipKey, pip: true, noSil: pipSort != null || lying, ch: pipBox, d: (G = g) => {
        const pb = house.pipBed, pc = game.pc;
        if (pb) { lieDraw(G, sx(pc.x), sy(pc.y) - R(((pc.ground ?? 0) + (pc.z ?? 0)) * k), () => Rd.drawPip(G), pb.inBed?.dir); quiltOver(G, style, pb.inBed, sx, sy, k); return; }
        const cy = house.cellar?.pipClipY?.();
        clipAt(G, cy != null ? sy(o.y + cy) : null, () => Rd.drawPip(G));
        house.cellar?.drawCarried?.(G === g ? Rd : Object.assign({}, Rd, { ctx: G }));
      } });
    }
    ents.sort((a, b) => a.y - b.y);
    // (anyone with something solid drawn over them: drawn on their own canvas first, so their silhouette can go on top)
    const sil = [];
    if (!ghost && g.canvas && SIL.on) for (let i = 0; i < ents.length && sil.length < 4; i++) {
      const e = ents[i]; if (!e.ch || e.noSil || (SEEI && !SEEI.sil(Boolean(e.pip)))) continue;
      // (only where something tall and solid — a tall piece, a wall's post — really covers a good part of them: 4 of 9
      // points on their body; a table hiding someone's legs is just a table)
      let occ = null, hit = false;
      for (let j = i + 1; j < ents.length; j++) { const q = ents[j]; if (q.tall && q.box && q.a >= 0.5 && ov(e.ch, q.box, 2)) { (occ ??= []).push(q); hit ||= covers(q.p, e.ch, k, 4) || Boolean(e.pip && q.p?.it && seeNear.has(q.p.it.id)); } }
      if (occ && hit) { e.occ = occ; sil.push(e); }
    }
    for (const e of ents) {
      if (!e.occ) { e.d(); continue; }
      const cv = silCv(sil.indexOf(e), g.canvas), cg = cv.getContext("2d"); cg.setTransform(g.getTransform());
      e.d(cg); e.cv = cv;
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(cv, 0, 0); g.restore();
    }
    for (const e of sil) silhouette(g, e, e.cv);
    silN = sil.length; if (!ghost) splitN = splitAcc; splitAcc = 0;
    // (P9.3: the other rooms dimmed while Pip's in one — only when a room or the floor asks for it; the dim slides over
    // 0.25 s as he changes room; he himself is never dimmed)
    const dims = OC?.dims?.() ?? [];
    if (dims.length) {
      g.save(); g.beginPath();
      const WZ = F.wallZ ?? WALL_Z;
      g.rect(-1e5, -1e5, 2e5, 2e5);
      if (!ghost) { const X0 = sx(o.x + pipBox.x0 - 2), X1 = sx(o.x + pipBox.x1 + 2), Y0 = sy(o.y + pipBox.v0 - 4), Y1 = sy(o.y + pipBox.v1 + 2); g.rect(X0, Y0, X1 - X0, Y1 - Y0); }
      g.clip("evenodd");
      for (const d of dims) { g.fillStyle = "rgba(14,10,24," + d.a.toFixed(3) + ")"; for (const r of d.rects) { const top = r.y0 <= 0 ? -WZ : r.y0 - KNEE; g.fillRect(sx(o.x + r.x0), sy(o.y + top), sx(o.x + r.x1) - sx(o.x + r.x0), sy(o.y + r.y1) - sy(o.y + top)); } }
      g.restore();
    }
    // 3. the cut-away front: the foundation's edge, the front door's threshold, the front windows as faint ghosts
    const stub = sprite(style, F.stub);
    if (stub?.c) tileX(g, stub, sx(o.x), sx(o.x + (F.W ?? V.House.W)), sy(o.y + F.D));
    if (F.frontDoor) { const sd = sprite(style, "front_stub_door"); if (sd?.c) { const [X, Y] = at(sd, F.frontDoor.x, F.D + 16); g.drawImage(sd.c, X, Y); } }
    const dark = c.dark ?? 0, rain = (game.vil.weather?.st?.rain ?? 0) > 0.4;
    // (out of the way while Pip's room is behind it; anyone standing or sitting just behind the cut-away front wall: the
    // ghost fades right back, so it never hazes them)
    if (F.ghostsDrawn) F.ghosts.forEach((gh, i) => {   // (off now: the owner wants the cut-away front a clean low stub)
      const s = sprite(style, gh.n, rain ? "rain" : dark > 0.45 ? "night" : "day"); if (!s?.c) return;
      const near = Math.abs(pin.x - gh.x) < 40 && pin.y > F.D - 70 || fam.some((q) => Math.abs(q.x - o.x - gh.x) < 36 && q.y - o.y > F.D - 46);
      const a = OC ? OC.a("ghost:" + i, near ? 0.5 : 1) : near ? 0.5 : 1;
      if (a < 0.02) return;
      g.globalAlpha = 0.24 * a;
      const [X, Y] = at(s, gh.x, F.D, 22); if (!drawWindow(g, style, gh.n, "front", X, Y, game, 0.3 * a)) g.drawImage(s.c, X, Y);
      g.globalAlpha = 1;
    });
  }
  // (drawn clipped above a screen row: someone going down through the cellar hatch, the floor in front hiding their legs)
  function clipAt(g, Y, fn) { if (Y == null) return fn(); g.save(); g.beginPath(); g.rect(-1e5, -1e5, 2e5, Y + 1e5); g.clip(); fn(); g.restore(); }
  // the lights for a renderer: its screen coordinates
  function lights(game, sx, sy, k) {
    // (inner / curve / halo / clip: a light's own falloff and halo, and its room's mask when it's clipped, PLAN §8.2 / §8.4)
    const house = game.house, f = house.floor, o = house.origin?.(f), BR = V.BuildingRun;
    return house.lights().map((l) => {
      const m = l.clip && o ? BR?.lightMask?.(house, f, l.clip, k) : null;
      return { x: sx(l.x), y: sy(l.y) - l.z * k, r: l.r * k, k: l.k, squash: l.squash ?? 0.7, color: l.color, steps: l.steps, flame: l.flame, inner: l.inner, curve: l.curve, halo: l.halo, ...(m ? { clip: { c: m.c, x: sx(o.x + m.X0), y: sy(o.y + m.Y0) } } : {}) };
    });
  }
  // the camera's bounds on this floor (world px)
  function bounds(game) { const h = game.house, F = h.FLOORS[h.floor], o = h.origin(h.floor); return { x0: o.x - 14, x1: o.x + (F.W ?? V.House.W) + 14, y0: o.y - 74, y1: o.y + F.D + 22 }; }
  // someone lying down: their standing picture turned onto its back (the head to the left, toward the headboard),
  // pivoting on their feet; then the bed's quilt (from the turned-down sheet on) drawn back over them
  // (dir: the way the head points, a library bed's meta.lie.dir: "W" the head to the left (the default), "E" to the right)
  // (creator C30: "N", lying back in a bed whose head is at the back wall: upright, foreshortened, the head on the pillow)
  function lieDraw(g, X, Y, fn, dir = "W") { g.save(); g.translate(X, Y); if (dir === "N") g.scale(1, 0.62); else g.rotate(dir === "E" ? Math.PI / 2 : -Math.PI / 2); g.translate(-X, -Y); fn(); g.restore(); }
  function quiltOver(g, style, B, sx, sy, k) {
    // (a library bed: its own "over" layer — the quilt over the sleeper, a footboard in front — the size of the bed's
    // sprite, drawn at the same place: the bed, the sleeper, then over)
    if (B.rot) { const b = sprite(style, B.n, B.st ?? "slept", B.rot); if (b?.over) g.drawImage(b.over, sx(B.x) - b.ax, sy(B.y) - b.ay); return; }
    const s = sprite(style, B.n, "made"); if (!s?.c) return;
    const X = sx(B.x) - s.ax, Y = sy(B.y) - s.ay, c0 = Math.max(0, s.ax + R(B.quiltDx * k));
    g.drawImage(s.c, c0, 0, s.c.width - c0, s.c.height, X + c0, Y, s.c.width - c0, s.c.height);
  }
  // ---- the stairs: the floors cross over around Pip (no fade to black). The floor he's just left is drawn over the new
  // one, lined up along the stairs (village-house: house.STAIR), fading out over 0.6 s; he stays on top
  let ghostCv = null;
  function draw(Rd) {
    const house = Rd.game.house, T = house.stairT;
    drawFloor(Rd, house.floor, false);
    if (!T) return;
    const u = (Rd.game.t - T.t0) / 0.6;
    if (T.to !== house.floor || u >= 1 || u < 0 || !house.STAIR || !Rd.ctx.canvas) { house.stairT = null; return; }
    const ST = house.STAIR, OY = V.House.OYS, up = T.to === 1;
    const ox = T.oy != null ? T.ox ?? 0 : up ? ST.dx : -ST.dx, oy = T.oy != null ? T.oy : (OY[T.to] - OY[T.from]) + (up ? ST.dy + ST.FH : -ST.dy - ST.FH);
    const src = Rd.ctx.canvas;
    if (!ghostCv) ghostCv = document.createElement("canvas");
    if (ghostCv.width !== src.width || ghostCv.height !== src.height) { ghostCv.width = src.width; ghostCv.height = src.height; }
    const gg = ghostCv.getContext("2d");
    gg.setTransform(1, 0, 0, 1, 0, 0); gg.clearRect(0, 0, ghostCv.width, ghostCv.height); gg.setTransform(Rd.ctx.getTransform()); gg.imageSmoothingEnabled = false;
    drawFloor(Object.assign({}, Rd, { ctx: gg, sx: (x) => Rd.sx(x + ox), sy: (y) => Rd.sy(y + oy) }), T.from, true);
    const g = Rd.ctx, e = u * u * (3 - 2 * u);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1 - e; g.drawImage(ghostCv, 0, 0); g.restore();
    Rd.drawPip();
  }
  // ---- the camera indoors: the renderers' (clamped to the floor) target, eased so Pip never jumps on the screen when
  // the floor changes under him on the stairs: the camera keeps him where he was, then glides back to its usual place.
  // (house.camCut: a cut — a fade, the front door, a teleport — no glide)
  let camS = null;
  function cam(game, cx, cy) {
    const h = game.house, pc = game.pc;
    if (!h?.inside) { camS = null; return { x: cx, y: cy }; }
    const py = pc.y - (pc.ground ?? 0);
    if (h.camCut) { h.camCut = false; camS = null; }
    else if (camS && camS.floor !== h.floor) { camS.ox = pc.x - camS.rx - cx; camS.oy = py - camS.ry - cy; }
    const dt = camS ? Math.max(0, Math.min(0.1, game.t - camS.t)) : 0, d = Math.exp(-dt * 3.5);
    const ox = camS ? camS.ox * d : 0, oy = camS ? camS.oy * d : 0;
    const x = Math.round(cx + ox), y = Math.round(cy + oy);
    camS = { floor: h.floor, rx: pc.x - x, ry: py - y, ox: Math.abs(ox) < 0.3 ? 0 : ox, oy: Math.abs(oy) < 0.3 ? 0 : oy, t: game.t };
    return { x, y };
  }
  V.HouseDraw = { silhouettes: (on, noSave) => { if (on != null) { SIL.on = Boolean(on); if (!noSave) try { root.localStorage?.setItem("pip-silhouettes", SIL.on ? "on" : "off"); } catch { /* */ } } return SIL.on; }, split: (mode) => { if (mode !== undefined) SPLIT.mode = mode == null ? null : Boolean(mode); return SPLIT.mode; }, splitN: () => splitN, frameIx, edgeAt, draw, cam, silN: () => silN, _cam: () => camS, lights, bounds, staticLayer, _frameOnly: frameOnly, _view: view };
})(typeof window !== "undefined" ? window : globalThis);
