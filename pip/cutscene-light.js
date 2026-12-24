// The light of the bedroom storm cutscene (cutscene.js): ONE lighting model for everything in the shot, both styles.
// The room, the furniture, Pip, Patches, the quilt and the props are all multiplied by the same light map, built each
// frame from light maps painted once per look (no per-pixel work per frame):
//   ambient (the night: darker and cooler once the candle's out)
//   + the candle: a warm pool with real falloff from the flame, the table / bed / chest / headboard's shadows in it
//   + the moon: a faint cool glow round the window, the panes (and the mullions' shadow) thrown soft across the bed
//   + the lightning: a cold flood from the window, the panes thrown hard, the bed / chest / desk's long shadows
//   + the pendant's little amber ember
//   × occlusion (under the bed, the desk, the table, the corners, where the walls meet the floor)
// Pip and Patches cast shadows into it (away from the candle; away from the window, long at a flash) and soft contact
// shadows onto the bed; the side of them facing a light gets a thin rim of that light. Nothing in the scene glows on
// its own except the flame, the ember on the wick and the pendant.
//   V.CutsceneLight.build(look, geo) → the look's maps;   .light(d, S, chars) → d.light;   .rims(d, S, g, chars)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  // the lights' colours
  const COL = { candle: [255, 170, 92], core: [255, 226, 172], moon: [112, 134, 214], flash: [178, 196, 255] };
  // the night: before the candle dies, and after (the 2D look's flat colours get a little more)
  const AMB = { before: [34, 32, 54], after: [18, 21, 44] }, AMB2D = 10;
  const MOON_RIM = { before: 0.16, after: 0.3 };   // (once the candle's gone, the moon on their edges is all that shows them)

  // ---- painted once per look
  function build(look, geo) {
    const { k, W, H } = look, { L } = geo, C = L.candle, G = L.glass, Bd = L.bed;
    const P = (x, y) => [x * k, y * k];
    const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k))); g.closePath(); g.fill(); };
    const soft = (g, px) => { try { g.filter = `blur(${Math.max(0.5, px * k).toFixed(2)}px)`; } catch { /* */ } };
    const hard = (g) => { try { g.filter = "none"; } catch { /* */ } };
    const M = {};

    // the candle: inverse-square-ish falloff from the flame (and a hot core round it)
    {
      const cv = mk(W, H), g = cv.getContext("2d"), id = g.createImageData(W, H), px = id.data;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const X = (x + 0.5) / k, Y = (y + 0.5) / k, dx = X - C.x, dy = (Y - C.y) * 1.12, d = Math.hypot(dx, dy);
        const I = 1 / (1 + (d / 19) ** 2), core = Math.exp(-((d / 5) ** 2));
        const i = (y * W + x) * 4;
        px[i] = Math.min(255, COL.candle[0] * I * 1.25 + COL.core[0] * core * 0.5);
        px[i + 1] = Math.min(255, COL.candle[1] * I * 1.25 + COL.core[1] * core * 0.5);
        px[i + 2] = Math.min(255, COL.candle[2] * I * 1.25 + COL.core[2] * core * 0.5);
        px[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
      // what stands in the candle's way: its light taken out (soft-edged)
      g.globalCompositeOperation = "destination-out"; soft(g, 1.3);
      const proj = (x, y, m = 1.45) => [C.x + (x - C.x) * m, C.y + (y - C.y) * m];
      g.fillStyle = "rgba(0,0,0,0.72)"; poly(g, [proj(15, 37), proj(27, 39.5), [33, 44], [27, 41], [19, 40]]);           // the headboard's shadow on the wall above it
      g.fillStyle = "rgba(0,0,0,0.38)"; poly(g, [[26, 40], [33, 41], [38, 64], [26, 64]]);                                 // (and through its slats onto the pillow end)
      g.fillStyle = "rgba(0,0,0,0.85)"; g.fillRect(0, L.table.apron * k, 31 * k, H);                                       // under the table top
      g.fillStyle = "rgba(0,0,0,0.88)"; g.fillRect((Bd.x0 - 2) * k, (Bd.drape + 1) * k, (Bd.x1 - Bd.x0 + 6) * k, 7 * k);  // under the bed
      g.fillStyle = "rgba(0,0,0,0.75)"; poly(g, [[L.chest.x1 - 0.5, L.chest.lid], [L.chest.x1 + 15, L.chest.lid + 5], [L.chest.x1 + 19, L.chest.bot + 3], [L.chest.x1 - 0.5, L.chest.bot + 3]]);   // the chest's, off to the right (the club's in it)
      g.fillStyle = "rgba(0,0,0,0.45)"; poly(g, [[L.desk.x0 - 1, 57], [L.desk.x1 + 2, 57], [L.desk.x1 + 2, 72], [L.desk.x0 - 1, 72]]);   // under the desk top
      g.globalCompositeOperation = "source-over"; hard(g);
      M.candle = cv;
    }
    // the moon: a faint glow round the window (the frame, the sill, the curtains catch it) and the panes thrown soft
    // across the pillow, the bed and the floor, the cross of the mullions as a shadow in them
    const paneQuad = (sh) => { const A = [G.x0 - 1, 49], B = [G.x1 + 3, 49], Cq = [G.x1 + 15 + sh, 96], D = [G.x0 - 5 + sh, 96]; return (u, v) => [lerp(lerp(A[0], B[0], u), lerp(D[0], Cq[0], u), v), lerp(lerp(A[1], B[1], u), lerp(D[1], Cq[1], u), v)]; };
    const panes = (g, at) => { for (const [u0, u1] of [[0, 0.46], [0.54, 1]]) for (const [v0, v1] of [[0, 0.44], [0.56, 1]]) poly(g, [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]); };
    {
      const cv = mk(W, H), g = cv.getContext("2d");
      const cx = (G.x0 + G.x1) / 2 * k, cy = (G.y0 + G.y1) / 2 * k, R = 26 * k, gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
      gr.addColorStop(0, `rgba(${COL.moon},0.32)`); gr.addColorStop(0.5, `rgba(${COL.moon},0.12)`); gr.addColorStop(1, `rgba(${COL.moon},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      soft(g, 0.9); g.fillStyle = `rgba(${COL.moon},0.3)`; panes(g, paneQuad(4)); hard(g);
      // (weaker the farther it falls from the window)
      g.globalCompositeOperation = "destination-in"; const lg = g.createLinearGradient(0, 46 * k, 0, H); lg.addColorStop(0, "rgba(0,0,0,1)"); lg.addColorStop(0.45, "rgba(0,0,0,0.75)"); lg.addColorStop(1, "rgba(0,0,0,0.35)");
      g.fillStyle = lg; g.fillRect(0, 46 * k, W, H); g.globalCompositeOperation = "source-over";
      M.moon = cv; M.paneAt = paneQuad(4);
    }
    // the lightning: a cold flood from the window over everything (strongest near it), the bed / chest / desk / table
    // throwing long shadows toward us; and the panes, hard (drawn on their own: they jump between the strokes)
    {
      const cv = mk(W, H), g = cv.getContext("2d"), id = g.createImageData(W, H), px = id.data, wx = (G.x0 + G.x1) / 2, wy = (G.y0 + G.y1) / 2;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const X = (x + 0.5) / k, Y = (y + 0.5) / k, d = Math.hypot(X - wx, (Y - wy) * 1.3);
        let I = 0.2 + 0.36 * Math.exp(-d / 34);
        if (X > Bd.x0 && X < Bd.x1 && Y > Bd.front && Y < Bd.drape) I *= 0.8;   // (the quilt's drape faces away from it)
        const i = (y * W + x) * 4; px[i] = COL.flash[0] * I; px[i + 1] = COL.flash[1] * I; px[i + 2] = COL.flash[2] * I; px[i + 3] = 255;
      }
      g.putImageData(id, 0, 0);
      g.globalCompositeOperation = "destination-out"; soft(g, 0.7);
      g.fillStyle = "rgba(0,0,0,0.6)"; poly(g, [[Bd.x0 - 2, Bd.drape + 1], [Bd.x1 + 2, Bd.drape + 1], [Bd.x1 + 11, 96], [Bd.x0 + 3, 96]]);   // the bed's
      g.fillStyle = "rgba(0,0,0,0.55)"; poly(g, [[L.chest.x0 - 3, L.chest.bot], [L.chest.x1 + 1, L.chest.bot], [L.chest.x1 + 6, 96], [L.chest.x0 + 1, 96]]);   // the chest's
      g.fillStyle = "rgba(0,0,0,0.4)"; poly(g, [[L.desk.x0 - 1, 70], [L.desk.x1 + 2, 70], [L.desk.x1 + 8, 96], [L.desk.x0 + 3, 96]]);   // the desk's
      g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(0, L.table.front * k, 31 * k, H);                                        // the table's front, away from it
      g.globalCompositeOperation = "source-over"; hard(g);
      M.flood = cv;
      const pc = mk(W, H), pg = pc.getContext("2d"); pg.fillStyle = `rgba(${COL.flash},0.8)`; panes(pg, paneQuad(0)); M.flashPanes = pc; M.flashAt = paneQuad(0);
    }
    // occlusion (multiplied): the deep dark under the bed, the desk and the table, the corners, the wall's foot, the
    // ceiling; a little vignette
    {
      const cv = mk(W, H), g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
      soft(g, 2);
      const box = (c, x0, y0, x1, y1) => { g.fillStyle = c; g.fillRect(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k); };
      box("rgb(70,68,80)", Bd.x0 - 1, Bd.drape + 0.5, Bd.x1 + 2, Bd.drape + 7);   // under the bed
      box("rgb(120,116,128)", L.desk.x0, 57, L.desk.x1 + 1, 71);                   // under the desk
      box("rgb(150,144,150)", 0, L.table.apron + 1, 30, 100);                       // under the table
      box("rgb(130,126,136)", L.chest.x0 - 2, L.chest.bot - 1, L.chest.x1 + 3, L.chest.bot + 2);   // the chest's foot
      box("rgb(170,166,176)", geo.RM.wl, geo.RM.fb - 2.5, geo.RM.wr, geo.RM.fb + 1.5);   // where the wall meets the floor
      box("rgb(150,146,160)", 0, 0, geo.SW, geo.RM.wt);                           // the roof, up out of the light
      for (const x of [geo.RM.wl, geo.RM.wr]) box("rgb(160,156,170)", x - 3, geo.RM.wt, x + 3, geo.RM.fb + 2);   // the corners
      box("rgb(185,180,190)", Bd.x0 + 4, Bd.back - 3, Bd.x1 - 4, Bd.back + 1);       // (the gap between the bed and the wall)
      hard(g);
      g.globalCompositeOperation = "multiply";
      const vg = g.createRadialGradient(W * 0.45, H * 0.55, H * 0.35, W * 0.5, H * 0.55, W * 0.62); vg.addColorStop(0, "#fff"); vg.addColorStop(1, "rgb(150,146,160)");
      g.fillStyle = vg; g.fillRect(0, 0, W, H); g.globalCompositeOperation = "source-over";
      M.ao = cv;
    }
    // scratch canvases for the frame (kept: nothing made per frame)
    M.tmp = mk(W, H); M.tg = M.tmp.getContext("2d");
    M.rim = mk(W, H); M.rg = M.rim.getContext("2d");
    M.sh = mk(W, H); M.shg = M.sh.getContext("2d");
    return M;
  }

  // the candle's strength, right now (its flicker), shared by the light and the rims
  const flick = (S) => S.candle * (0.9 + 0.1 * Math.sin(S.t * 13) * Math.sin(S.t * 7.3 + 2));
  const moonK = (S) => lerp(0.85, 1, S.dark);
  const flashK = (S) => clamp(S.flash + S.far * 0.5);
  const unit = (x, y) => { const n = Math.hypot(x, y) || 1; return [x / n, y / n]; };
  // away from a light, from where a character is (scene units)
  const fromCandle = (L, c) => unit(c.x - L.candle.x, (c.y - L.candle.y) * 0.6);
  const fromWindow = (L, c) => unit(0.35 * Math.sign(c.x - (L.glass.x0 + L.glass.x1) / 2), 1);

  // a character's shadow taken out of one light (soft: a few steps along the way). On itself only a little of it
  // (self): the side turned from the light a touch darker - the rest falls on what's behind and beside it
  function castShadow(g, ch, dir, len, a, k, M, self = 0.25) {
    const sh = M.shg; sh.globalCompositeOperation = "source-over"; sh.clearRect(0, 0, M.sh.width, M.sh.height);
    const n = Math.max(2, Math.round(len * k));
    for (let i = 1; i <= n; i++) { sh.globalAlpha = a / Math.sqrt(i); sh.drawImage(ch.c, Math.round(dir[0] * i * len / n * k), Math.round(dir[1] * i * len / n * k)); }
    sh.globalAlpha = 1 - self; sh.globalCompositeOperation = "destination-out"; sh.drawImage(ch.c, 0, 0);
    sh.globalAlpha = 1; sh.globalCompositeOperation = "source-over";
    g.globalCompositeOperation = "destination-out"; g.drawImage(M.sh, 0, 0); g.globalCompositeOperation = "source-over";
  }

  // the frame's light map into d.light: chars = [{ c: its canvas (scene-sized, only what shows of it), at: {x, y} scene units }]
  function light(d, S, chars) {
    const { look } = d, k = look.k, W = look.W, H = look.H, M = d.lm, g = d.lx, L = d.geo.L;
    api.last = d;   // (tests: the look last lit)
    const lift = look.three ? 0 : AMB2D, amb = AMB.before.map((v, i) => Math.round(lerp(v, AMB.after[i], S.dark) + lift));
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.fillStyle = `rgb(${amb})`; g.fillRect(0, 0, W, H);
    const t = M.tg;
    // the candle (its pool leans with the flame), the characters' shadows in it
    const cf = flick(S);
    if (cf > 0.01) {
      t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H); t.globalAlpha = clamp(cf); t.drawImage(M.candle, Math.round(S.lean * 2 * k), 0); t.globalAlpha = 1;
      for (const ch of chars) castShadow(t, ch, fromCandle(L, ch.at), 3.2, 0.42, k, M, 0.3);
      g.globalCompositeOperation = "lighter"; g.drawImage(M.tmp, 0, 0);
    }
    // the moon and the lightning (both come in at the window): the glow, the panes, the flood; the rain running down
    // the glass throwing moving streaks into the panes; the characters' shadows thrown toward us (long at a flash)
    const fk = flashK(S);
    t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H);
    t.globalAlpha = moonK(S); t.drawImage(M.moon, 0, 0);
    if (fk > 0.01) { t.globalCompositeOperation = "lighter"; t.globalAlpha = fk; t.drawImage(M.flood, 0, 0); t.drawImage(M.flashPanes, Math.round(S.sweep * 4 * k), 0); t.globalCompositeOperation = "source-over"; }
    t.globalAlpha = 1;
    {
      const at = fk > 0.05 ? M.flashAt : M.paneAt, dx = fk > 0.05 ? S.sweep * 4 : 0;
      t.globalCompositeOperation = "destination-out"; t.fillStyle = `rgba(0,0,0,${fk > 0.05 ? 0.7 : 0.45})`;
      for (let i = 0; i < 7; i++) { const u = 0.08 + hash(i * 5.1) * 0.84, v = ((S.t * (0.35 + hash(i) * 0.3)) + hash(i * 2.9)) % 1, p = at(u, v); t.fillRect(Math.round((p[0] + dx) * k), Math.round(p[1] * k), 1, Math.max(2, Math.round(3 * k))); }
      t.globalCompositeOperation = "source-over";
    }
    for (const ch of chars) { const dir = fromWindow(L, ch.at); castShadow(t, ch, dir, 2.2, 0.3 * (1 - fk), k, M, 0.2); if (fk > 0.05) castShadow(t, ch, dir, 7, 0.5 * fk, k, M, 0.15); }
    g.globalCompositeOperation = "lighter"; g.drawImage(M.tmp, 0, 0);
    // the pendant's ember (the one warm point left once the candle's out); the moon on his face as we close in
    const pool = (x, y, r, c, a) => { if (a <= 0.01) return; const X = x * k, Y = y * k, R = r * k, gr = g.createRadialGradient(X, Y, 0, X, Y, R); gr.addColorStop(0, `rgba(${c},${a.toFixed(3)})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(X - R, Y - R, R * 2, R * 2); };
    pool(L.pendant.x, L.pendant.y, 9 + 2 * Math.sin(S.t * 2.2), "255,128,48", 0.3 + 0.08 * Math.sin(S.t * 2.2));
    pool(L.face.x + 1, L.face.y - 2, 14, COL.moon.join(","), 0.5 * S.faceLight);
    // the occlusion over all of it
    g.globalCompositeOperation = "multiply"; g.drawImage(M.ao, 0, 0);
    // the characters' soft contact shadows on the bed under them (just outside their own shapes)
    t.globalCompositeOperation = "source-over"; t.clearRect(0, 0, W, H);
    for (const ch of chars) { if (!ch.contact) continue; t.globalAlpha = 0.5; t.drawImage(ch.c, 0, Math.max(1, Math.round(k))); t.globalAlpha = 0.35; t.drawImage(ch.c, Math.round(0.8 * k), Math.max(1, Math.round(2 * k))); t.globalAlpha = 1; }
    t.globalCompositeOperation = "destination-out"; for (const ch of chars) if (ch.contact) t.drawImage(ch.c, 0, 0);
    t.globalCompositeOperation = "source-in"; t.fillStyle = "rgb(70,64,84)"; t.fillRect(0, 0, W, H); t.globalCompositeOperation = "source-over";
    g.globalCompositeOperation = "multiply"; g.drawImage(M.tmp, 0, 0);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
  }

  // a thin rim of light on the edge of each shape that faces a light (the candle's, coloured by its pool there; the
  // window's, the moon's blue or the lightning's white), added over the lit scene; layers: [{ c, at, over: [canvases in
  // front of it] }]
  function rims(d, S, g, layers) {
    const { look } = d, k = look.k, W = look.W, H = look.H, M = d.lm, r = M.rg, L = d.geo.L;
    const cf = flick(S), fk = flashK(S), mr = lerp(MOON_RIM.before, MOON_RIM.after, S.dark) * moonK(S);
    const wc = COL.moon.map((v, i) => Math.min(255, Math.round(v * mr + COL.flash[i] * fk * 0.38)));
    const edge = (src, dir) => {
      const dx = Math.round(dir[0]), dy = Math.round(dir[1]);
      r.globalCompositeOperation = "source-over"; r.globalAlpha = 1; r.clearRect(0, 0, W, H); r.drawImage(src, 0, 0);
      r.globalCompositeOperation = "source-in"; r.fillStyle = "#fff"; r.fillRect(0, 0, W, H);
      r.globalCompositeOperation = "destination-out"; r.globalAlpha = 0.55; r.drawImage(src, -2 * dx, -2 * dy); r.globalAlpha = 1; r.drawImage(src, -dx, -dy);
    };
    const put = (over, a) => {
      r.globalCompositeOperation = "destination-out"; for (const o of over) r.drawImage(o, 0, 0);
      r.globalCompositeOperation = "source-over";
      g.globalCompositeOperation = "lighter"; g.globalAlpha = clamp(a); g.drawImage(M.rim, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    };
    for (const ly of layers) {
      if (cf > 0.03) {
        const v = fromCandle(L, ly.at); edge(ly.c, [-v[0] * 1.2, -v[1] * 1.2]);
        r.globalCompositeOperation = "source-in"; r.drawImage(M.candle, Math.round(S.lean * 2 * k), 0);
        put(ly.over, cf * 0.8);
      }
      if (mr + fk > 0.03) {
        const v = fromWindow(L, ly.at); edge(ly.c, [-v[0] * 1.6, -v[1]]);
        r.globalCompositeOperation = "source-in"; r.fillStyle = `rgb(${wc})`; r.fillRect(0, 0, W, H);
        put(ly.over, 1);
      }
    }
  }
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  // how lit a point is (0..1-ish), for the few things drawn after the light (the pendant's gold, the smoke)
  function at(d, S, x, y) {
    const L = d?.geo?.L ?? V.Cutscene.L, dc = Math.hypot(x - L.candle.x, (y - L.candle.y) * 1.12), c = flick(S) / (1 + (dc / 19) ** 2);
    const m = 0.12 * moonK(S) + 0.35 * flashK(S);
    return { candle: c, moon: m, all: c * 1.25 + m + 0.1 * (1 - S.dark) + 0.05 };
  }

  const api = V.CutsceneLight = { build, light, rims, at, COL, last: null };
})(typeof window !== "undefined" ? window : globalThis);
