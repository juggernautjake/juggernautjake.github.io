// The seasons' looks in both styles (creator PLAN §32.3, O93, phase C66.2): recipes, not new art. A season's look (the
// calendar's looks.<season>, "pip-calendar"; {} = no change) says:
//   grass    four colours, dark to light: the meadow's ramp. The baked ground's green pixels (the meadow, the hedge, the
//            ground's own tufts and clover) take the ramp at their own lightness, so the checker and the dither stay
//   tufts    the swaying grass's colour (the yard's own tufts; a plant patch's keep their own seasonal looks, C65.3)
//   flowers  false: no wildflowers out (they come back with the season)
//   snow     0–1: how much snow lies (drifts in 2 × 2 flecks over everything on the ground, the road too)
//   leaves   0–1: leaves falling past (screen-space, after the light: Village.Weather.draw calls drawFx)
//   trees    false: the oaks, the fruit trees, the bushes and the flower garden stay as painted. Otherwise (2026-10-10)
//            a season with a look shows them in that season, drawn by their own painters in both styles
//            (art3d/scenery3d.js seasonal / seasonalBush / garden, art2d/env-art.js): spring blossom and fresh green,
//            autumn gold and red with a few leaves falling, winter bare branches with snow on the boughs and the garden
//            under snow; summer as painted. trees() → the season they show now, or null (no look set up: as painted)
// ONE season is shown at a time (the calendar switches it behind the dark, shared/village-calendar.js): each renderer's
// baked ground is kept once as it was painted (only when a look is set up at all) and repainted from that copy, so the
// cost stays one season (×1) however many years pass. With no look set up (the shipped calendar), nothing here touches
// a pixel: the farm looks as it always has.
//   roofs    false: the roofs and fences stay bare. Otherwise (2026-10-10, the coordinator's call) a winter look puts snow
//            on the farmhouse's thatch, the fences, the dog house, the porch rail, the clothesline posts and the signpost
//            in both styles (an overlay from each sprite's own pixels: capLayer; the hand-drawn posts and rails by their
//            painters), eased on and off over a few seconds at the season's change (which happens in the dark).
//            roofs() → how much snow they carry now, 0–1 (0 with no look set up: nothing drawn)
//   fruit    (2026-10-10) the fruit trees follow the season too, once a look or a calendar is set up: none in winter
//            (the fallen fruit goes with it), blossom and no fruit in spring until its last third, fruit in summer and
//            autumn; growing (every 5 minutes, up to 4) and dropping only then. fruit() → { phase, grow, keep, ground }
//            or null (nothing set up: as it always was). shakeColors() → what a whacked tree lets fall (petals, gold, snow)
//   Village.Seasons.{ look(season), any(), trees(), treesOf(season, look), fruit(), fruitOf(season, day, days), shakeColors(), roofs(), roofsOf(season, look), capLayer(canvas, o),
//     drawCap(ctx, canvas, x, y, o, k), apply(season, vil), adopt(key, canvas), grade(canvas, look, seed), drawFx(ctx, W, H, t, camX), SUGGESTED, stats }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const SEASONS = ["spring", "summer", "autumn", "winter"];
  // (the editor's "Use the suggested looks": late-1800s prairie seasons; summer is the farm as it is)
  const SUGGESTED = {
    spring: { label: "Blossom", grass: ["#4f9844", "#69b45a", "#86c870", "#a6dc8c"], tufts: "#6cbc5c" },
    summer: { label: "Summer green" },
    autumn: { label: "Harvest gold", grass: ["#76683a", "#8f8044", "#a89652", "#c0aa64"], tufts: "#b0943e", leaves: 0.55 },
    winter: { label: "Bare and snowy", grass: ["#7d7356", "#958a68", "#ab9f7c", "#c2b692"], tufts: "#9a8e66", flowers: false, snow: 0.55 },
  };
  const S = { season: null, look: null, grounds: new Map(), stash: null, stats: { repaints: 0, ms: 0, bases: 0 } };
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  const lookOf = (cal, se) => { const L = cal?.looks?.[se]; return isObj(L) && Object.keys(L).some((k) => k !== "label") ? L : null; };
  const look = (se) => lookOf(V.Calendar?.doc?.(), se);
  const any = () => SEASONS.some((se) => look(se));
  // (2026-10-10) the season the trees, bushes and garden show for a look: null for summer, for no look, or trees: false
  const treesOf = (se, L) => (L && L.trees !== false && se && se !== "summer" && SEASONS.includes(se) ? se : null);
  // (2026-10-10) snow on the roofs and fences: winter with a look (and roofs not false); eased over CAP_MS at a change
  const roofsOf = (se, L) => !!(L && L.roofs !== false && se === "winter");
  // (2026-10-10) the fruit trees' year, for a season (and how far into it): winter none (what hung there is gone and the
  // fallen fruit with it); spring blossom and no fruit until its last third (late spring: it sets and swells); summer and
  // autumn as always. grow: a tree may grow a piece; keep: what hangs stays; ground: fallen fruit may lie about
  function fruitOf(se, day, len) {
    if (!SEASONS.includes(se)) return null;
    if (se === "winter") return { phase: "bare", grow: false, keep: false, ground: false };
    if (se === "spring") return day > 0 && len > 0 && day / len > 2 / 3 ? { phase: "setting", grow: true, keep: true, ground: true } : { phase: "blossom", grow: false, keep: false, ground: true };
    return { phase: "fruit", grow: true, keep: true, ground: true };
  }
  // fruit() → the rule for now, or null while no look and no calendar is set up (the shipped farm: fruit as it always was)
  function fruit() {
    const K = V.Calendar; if (!K?.seasonNow) return null;
    if (!any() && (K.quiet?.(K.doc?.()) ?? true)) return null;
    const se = K.seasonNow(); if (!SEASONS.includes(se)) return null;
    const ms = K.clock?.now?.(), D = Number.isFinite(ms) ? K.dateOf(ms) : null;
    // (the season shown lags the date until the dark: still the old season's end, so its last days)
    const day = D && D.season === se ? D.dayOfSeason : D ? (D.seasonDays || 1) : 0;
    return fruitOf(se, day, D?.seasonDays ?? 0);
  }
  // the bits a shaken tree lets go of, for the season it shows (null: the painted greens)
  const SHAKE_C = { spring: ["#fbe4ee", "#f4b6cc", "#ffffff", "#8ccc6a"], autumn: ["#f0b23a", "#e8823a", "#d4523a", "#c89a3a"], winter: ["#f6f9fc", "#e2eaf2", "#c4d2e0"] };
  const shakeColors = () => { const ts = treesOf(S.season, S.look); return ts ? SHAKE_C[ts] ?? null : null; };
  const CAP_MS = 4000, CAP = { from: 0, to: 0, at: 0, set: false };
  const nowMs = () => root.performance?.now?.() ?? Date.now();
  function roofs() {
    if (CAP.from === CAP.to) return CAP.to;
    const f = (nowMs() - CAP.at) / CAP_MS; if (f >= 1) { CAP.from = CAP.to; return CAP.to; }
    const e = f * f * (3 - 2 * f); return CAP.from + (CAP.to - CAP.from) * e;
  }
  function capTo(to, ease) { if (!CAP.set || !ease) { CAP.from = CAP.to = to; CAP.set = true; return; } if (to === CAP.to) return; CAP.from = roofs(); CAP.to = to; CAP.at = nowMs(); }
  const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const hx = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---- a canvas graded to a look (in place): the green pixels onto the ramp, then the snow
  function grade(c, L, seed = 1) {
    if (!c || !L) return;
    const g = c.getContext("2d", { willReadFrequently: true }), w = c.width, h = c.height; if (!w || !h) return;
    const im = g.getImageData(0, 0, w, h), d = im.data;
    const grassy = new Uint8Array(w * h), ramp = Array.isArray(L.grass) && L.grass.length === 4, R = ramp ? L.grass.map(rgb) : null;
    {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], gg = d[i + 1], b = d[i + 2]; if (!d[i + 3] || gg <= r + 8 || gg <= b + 8) continue;   // (only the greens)
        grassy[i >> 2] = 1; if (!ramp) continue;
        const l = 0.3 * r + 0.59 * gg + 0.11 * b, t = Math.max(0, Math.min(1, (l - 95) / 90)) * 3, k = Math.min(2, Math.floor(t)), f = t - k, A = R[k], B = R[k + 1];
        d[i] = A[0] + (B[0] - A[0]) * f; d[i + 1] = A[1] + (B[1] - A[1]) * f; d[i + 2] = A[2] + (B[2] - A[2]) * f;
      }
    }
    // the snow: drifts from a smooth noise (lying thinner on the trodden paths and the road), their edges dithered in
    // 2 × 2 flecks, the same for the same canvas every time
    const sn = Math.max(0, Math.min(1, L.snow ?? 0));
    if (sn > 0) {
      const cell = 22, nv = (cx, cy) => hash(cx * 7 + seed, cy * 13 - seed);
      const noise = (x, y, c) => { const fx = x / c, fy = y / c, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), a = nv(x0, y0), b = nv(x0 + 1, y0), cc = nv(x0, y0 + 1), d = nv(x0 + 1, y0 + 1); return a + (b - a) * sx + (cc - a) * sy + (a - b - cc + d) * sx * sy; };
      const BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
        const n = 0.7 * noise(x, y, cell) + 0.3 * noise(x + 500, y + 300, cell / 2.6), p0 = (y * w + x) * 4, green = grassy[p0 >> 2] === 1;
        const th = sn * (green ? 1 : 0.55) * 1.05, band = 0.05, bx = x >> 1, by = y >> 1;
        if (n >= th + band || (n > th - band && (BY[(by & 3) * 4 + (bx & 3)] + 0.5) / 16 > (th + band - n) / (2 * band))) continue;
        const col = n > th - band * 1.6 || hash(bx, by + seed) < 0.06 ? [221, 230, 238] : [240, 245, 250];
        for (let j = 0; j < 2 && y + j < h; j++) for (let i2 = 0; i2 < 2 && x + i2 < w; i2++) { const p = ((y + j) * w + x + i2) * 4; if (!d[p + 3]) continue; d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; }
      }
    }
    g.putImageData(im, 0, 0);
  }
  // ---- a renderer's baked ground: kept once as painted (only when some season has a look), graded for the season shown
  function adopt(key, c) {
    if (!c) return;
    const was = S.grounds.get(key);
    if (was && was.c === c) return;
    const G = { c, base: null };
    S.grounds.set(key, G);   // (one per renderer: a new bake replaces the old, so nothing grows)
    if (S.season && any()) repaint(G, look(S.season));
  }
  function repaint(G, L) {
    if (!G.base && !L) return;   // (never graded: nothing to undo)
    if (!G.base) { G.base = document.createElement("canvas"); G.base.width = G.c.width; G.base.height = G.c.height; G.base.getContext("2d").drawImage(G.c, 0, 0); S.stats.bases++; }
    const t0 = root.performance?.now?.() ?? 0, g = G.c.getContext("2d");
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "copy"; g.drawImage(G.base, 0, 0); g.restore();
    if (L) grade(G.c, L, 7);
    S.stats.repaints++; if (t0) S.stats.ms = Math.round((root.performance.now() - t0) * 10) / 10;
  }
  // ---- the live plants (vil.plants: both styles draw them): the yard's own tufts' colour, the wildflowers in or out
  function plants(vil, L) {
    const P = vil?.plants; if (!P) return;
    const st = S.stash ?? (S.stash = { flowers: null, tufts: new Set() });
    for (const tf of st.tufts) { delete tf.c; delete tf.c2; } st.tufts.clear();
    if (st.flowers) { P.flowers.push(...st.flowers); st.flowers = null; }
    if (!L) return;
    if (L.tufts) { const [r, g, b] = rgb(L.tufts), c2 = hx(r * 1.12 + 8, g * 1.12 + 8, b * 1.12 + 8); for (const tf of P.tufts ?? []) if (tf.c == null) { tf.c = L.tufts; tf.c2 = c2; st.tufts.add(tf); } }
    if (L.flowers === false && P.flowers?.length) st.flowers = P.flowers.splice(0);
  }
  // ---- (2026-10-10) a sprite's snow: an overlay the size of the canvas, made once a canvas (and key) from its own pixels.
  // A cap of snow on every top edge (an opaque pixel with nothing above it): 2–3 rows of snow, an outline row above it;
  // o.fill: colours (the thatch, the dog house's shingles) that are covered whole, their light and shade kept as the
  // snow's (so the bundles and courses still read). o.out: the style's outline colour. o.key: a name (one canvas, two uses)
  const CAPS = new WeakMap(), SNOW = [[246, 249, 252], [226, 234, 242], [196, 210, 224]];
  function capLayer(src, o = {}) {
    if (!src?.width) return null;
    const key = o.key ?? "cap"; let m = CAPS.get(src); if (!m) CAPS.set(src, m = {}); if (m[key]) return m[key];
    const w = src.width, h = src.height, sg = src.getContext("2d", { willReadFrequently: true }), d = sg.getImageData(0, 0, w, h).data;
    const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"), im = g.createImageData(w, h), q = im.data;
    const out = rgb(o.out ?? "#1d1630"), fill = new Set((o.fill ?? []).map((x) => String(x).toLowerCase()));
    const put = (x, y, col) => { const i = (y * w + x) * 4; q[i] = col[0]; q[i + 1] = col[1]; q[i + 2] = col[2]; q[i + 3] = 255; };
    const op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 0;
    if (fill.size) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; if (!d[i + 3] || !fill.has(hx(d[i], d[i + 1], d[i + 2]))) continue;
      const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; put(x, y, l > 175 ? SNOW[0] : l > 130 ? SNOW[1] : SNOW[2]);
    }
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      if (!op(x, y) || op(x, y - 1)) continue;
      const deep = 2 + (hash(x >> 1, 11) > 0.6 ? 1 : 0);
      for (let j = 0; j < deep && op(x, y + j); j++) put(x, y + j, j === deep - 1 && deep > 2 ? SNOW[1] : SNOW[0]);
      if (y > 0) put(x, y - 1, out);
    }
    g.putImageData(im, 0, 0);
    return (m[key] = c);
  }
  // draw a sprite's snow over it (k: how much; the season's roofs() by default; 0: nothing)
  function drawCap(ctx, src, x, y, o, k = roofs()) {
    if (!(k > 0.01)) return; const c = capLayer(src, o); if (!c) return;
    const a = ctx.globalAlpha; ctx.globalAlpha = a * Math.min(1, k); ctx.drawImage(c, x, y); ctx.globalAlpha = a;
  }

  // ---- the season shown changes (the calendar calls this)
  function apply(se, vil, o = {}) {
    if (!SEASONS.includes(se)) return;
    const L = look(se); capTo(roofsOf(se, L) ? 1 : 0, o.ease ?? (S.season != null && S.season !== se)); S.season = se; S.look = L;
    if (!L && !S.stash && ![...S.grounds.values()].some((G) => G.base)) return;   // (nothing set up, nothing ever changed)
    for (const G of S.grounds.values()) repaint(G, L);
    plants(vil, L);
  }

  // ---- falling leaves (screen-space, both styles: Village.Weather.draw calls this after the light)
  const LEAVES = Array.from({ length: 48 }, (_, i) => ({ x: hash(i, 3), y: hash(i, 9), s: 0.6 + hash(i, 5) * 0.8, c: ["#c8742c", "#d89a3a", "#a8502a", "#e0b04a"][i % 4] }));
  function drawFx(ctx, W, H, t, camX) {
    const L = S.look, n = Math.round(LEAVES.length * Math.max(0, Math.min(1, L?.leaves ?? 0))); if (!n) return;
    const k = Math.max(1, Math.round(W / 320));
    for (let i = 0; i < n; i++) {
      const q = LEAVES[i], sp = 16 * q.s, y = ((q.y * H + t * sp) % (H + 12)) - 6, x = ((q.x * W + Math.sin(t * 0.9 + i) * 10 * k + t * 7 - camX * 0.5) % W + W) % W;
      ctx.fillStyle = q.c; const f = Math.sin(t * 3 + i) > 0;
      ctx.fillRect(Math.round(x), Math.round(y), (f ? 2 : 1) * k, (f ? 1 : 2) * k);
    }
  }

  V.Seasons = { look, lookOf, any, treesOf, trees: () => treesOf(S.season, S.look), fruitOf, fruit, shakeColors, roofsOf, roofs, capLayer, drawCap, SNOW_C: ["#f6f9fc", "#e2eaf2", "#c4d2e0"], apply, adopt, grade, drawFx, SUGGESTED, SEASONS, stats: S.stats, get season() { return S.season; }, grounds: () => S.grounds.size };
})(typeof window !== "undefined" ? window : globalThis);
