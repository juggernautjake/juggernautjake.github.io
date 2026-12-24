// The world library (tools/furniture-library.md, "Everything else too", Helper E): every OUTDOOR thing of the homestead
// and every ITEM, as standalone sprites in BOTH styles, through the furniture library's registry (Village.Interior).
//   register(style, name, painter, meta) · get(style, name, state, rot) → { c, ax, ay, w, h, … meta }
// Names: "yard_<thing>" for the outdoors (meta.cat "world/tree", "world/flower", "world/fence", …), "item_<kind>" for an
// item (meta.cat "item/food", "item/book", …; states "ground" (lying in the grass), "icon" (the satchel's picture: one
// picture for both styles, as the satchel is the same DOM in both), "held" (in Pip's hand; the anchor is the grip), and a
// few more for things that are also decor ("open", "stack", "lit", "out"). meta.kind = the inventory kind.
//
// How it's painted, per style (the two must match: same proportions, same anchors, the light from the upper left):
//   - what the game already draws is EXTRACTED from the game's own painters, so the library is the very same picture:
//     the 3D oaks and fruit trees (Pip.Scenery3D's trunk + canopy layers), the dog house, the rockers, the porch rail, the
//     door, the shutters, the hat peg (scenery3d's props), the dummy (Pip.Props), every existing item's ground sprite
//     (Pip.Props.sprite / render2d's little sprites, Village.Codex2D.small) and satchel icon (Village.Inventory.iconURL);
//     the 2D trees run the 2D style's own cluster painter (a port of art2d/env-art.js's, same seeds); the grass, flowers,
//     fences, signpost, clothesline, garden bed, holes and puddles are ports of the renderers' own pixel code
//     (render3d.js / render2d.js / env-art.js / treasure.js / aftermath.js), in each style's own pixels;
//   - anything new is painted ONCE in 3D world px with a "pen" (set / rect / ell / line / poly / map, then a 1 px outline)
//     that lands every 3D pixel on the 2D grid ×0.6 (as env-art's spr3 does), so both styles come from one drawing: the 3D
//     ink #1d1630, the 2D ink #2a1c24.
// Nothing here changes how the game draws the yard today (the game can switch to these later). The game DOES use the new
// items (books, papers, candles, food…): they're real items (Village.Inventory.ITEMS), drawn on the ground through
// Pip.Props.sprite (3D) and Village.Small2D (2D, art2d/world-lib2d.js), with satchel icons from here.
//   Village.WorldLib = { paint(name, state, rot, style) (uncached), names(), NEW (the new item kinds), whenIcons() → a
//     Promise once the satchel icons decoded from data URLs are in, registerStyle(style), refresh() (registers the items
//     that appeared since), def(name, meta, painter) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---- the shared registry: the SAME block as art3d/interior3d.js (keep them alike; whichever file loads first makes it)
  const I = (function ensureRegistry() {
    const I = V.Interior = V.Interior || {};
    I.sprites = I.sprites || {}; I.sprites["3d"] = I.sprites["3d"] || {}; I.sprites["2d"] = I.sprites["2d"] || {};
    I._cache = I._cache || new Map();
    if (!I.register) I.register = function (style, name, painter, meta) {
      (I.sprites[style] = I.sprites[style] || {})[name] = { painter, meta: meta || {} };
      const pre = style + "|" + name + "|"; for (const key of [...I._cache.keys()]) if (key.startsWith(pre)) I._cache.delete(key);
    };
    // get(style, name, state, rot): rot = the way the piece's front faces, "S" (to the camera) | "E" | "N" | "W"
    // (tools/furniture-library.md); painters are called painter(state, style, rot); pieces without rotations ignore rot
    if (!I.get || !I._rotV) { I._rotV = 1; I.get = function (style, name, state, rot) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) return null;
      const m = e.meta, states = m.states && m.states.length ? m.states : ["default"];
      const st = states.includes(state) ? state : states[0];
      const rots = m.rots && m.rots.length ? m.rots : ["S"], rt = rots.includes(rot) ? rot : rots[0];
      const key = style + "|" + name + "|" + st + "|" + rt;
      let r = I._cache.get(key);
      if (!r) {
        const out = e.painter(st, style, rt) || {};
        r = Object.assign({ solid: null, interact: null }, m, out, { states, state: st, rots, rot: rt, name, style });
        if (r.c) { r.w = r.c.width; r.h = r.c.height; }
        I._cache.set(key, r);
      }
      return r;
    }; }
    if (!I.names) I.names = (style) => Object.keys(I.sprites[style] || {});
    return I;
  })();

  const WL = V.WorldLib = V.WorldLib || {};
  const R = Math.round, sin = Math.sin, PI = Math.PI, abs = Math.abs;
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const INK = { "3d": "#1d1630", "2d": "#2a1c24" };
  const KZ = { "3d": 1, "2d": 0.6 };

  // ================================================================================================ the paint kit
  const colC = new Map();
  function col(c) {
    if (typeof c === "number") return c;
    let v = colC.get(c);
    if (v === undefined) { const h = c.replace("#", ""); v = ((255 << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0; colC.set(c, v); }
    return v;
  }
  function cv(w, h) { const c = root.document.createElement("canvas"); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingEnabled = false; return [c, g]; }
  function pxToCanvas(px, W, H) { const [c, g] = cv(W, H), id = g.createImageData(W, H); new Uint32Array(id.data.buffer).set(px); g.putImageData(id, 0, 0); return c; }
  // the ink round everything opaque (on transparent pixels that touch it: also inside holes), as both styles' painters do
  function outlinePx(px, W, H, ink) {
    const o = px.slice(), v = col(ink);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (px[i]) continue; if ((x > 0 && px[i - 1]) || (x < W - 1 && px[i + 1]) || (y > 0 && px[i - W]) || (y < H - 1 && px[i + W])) o[i] = v; }
    px.set(o);
  }
  // A pen in 3D world px (w3 × h3, anchor ax3, ay3). 3D: 1 px = 1 world px. 2D: every 3D pixel lands on the 0.6 grid
  // (later paint wins, as env-art's spr3), so one drawing serves both styles.
  function pen(style, w3, h3, ax3, ay3) {
    const two = style === "2d", k = KZ[style] ?? 1, fk = (v) => Math.floor(v * k + 1e-6);
    const W = fk(w3) + 3, H = fk(h3) + 3, px = new Uint32Array(W * H);
    const put = (X, Y, c) => { if (c == null || c === false || X < 0 || Y < 0 || X >= W || Y >= H) return; px[Y * W + X] = col(c); };
    const p = {
      style, two, three: !two, k, W, H, px, fk,
      pick: (a, b) => (two ? b : a),
      set(x, y, c) { put(fk(x) + 1, fk(y) + 1, c); },
      rect(x, y, w, h, c) {
        if (w <= 0 || h <= 0) return;
        if (typeof c === "function") { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) p.set(x + i, y + j, c(i, j, w, h)); return; }
        const a = fk(x), b = fk(y), a1 = Math.max(a + 1, fk(x + w)), b1 = Math.max(b + 1, fk(y + h));
        for (let Y = b; Y < b1; Y++) for (let X = a; X < a1; X++) put(X + 1, Y + 1, c);
      },
      // fill: a colour, or (dx, dy, d, x, y) → colour (dx, dy: −1..1 across it; d = dx² + dy²)
      ell(cx, cy, rx, ry, fill) {
        const fn = typeof fill === "function";
        for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx); x++) {
          const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
          if (d <= 1) p.set(x, y, fn ? fill(dx, dy, d, x, y) : fill);
        }
      },
      line(x0, y0, x1, y1, c) { const n = Math.max(1, Math.ceil(Math.max(abs(x1 - x0), abs(y1 - y0)))); for (let i = 0; i <= n; i++) { const u = i / n; p.set(Math.floor(x0 + (x1 - x0) * u + 0.5), Math.floor(y0 + (y1 - y0) * u + 0.5), typeof c === "function" ? c(u, i) : c); } },
      poly(pts, fill) {
        const fn = typeof fill === "function", xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
        for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
          const X = x + 0.5, Y = y + 0.5; let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > Y) !== (b[1] > Y) && X < ((b[0] - a[0]) * (Y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; }
          if (inside) p.set(x, y, fn ? fill(x, y) : fill);
        }
      },
      map(rows, x0, y0, pal) { rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && pal[ch]) p.set(x0 + x, y0 + y, pal[ch]); })); },
      outline(ink) { outlinePx(px, W, H, ink ?? INK[style]); },
      done() { return { c: pxToCanvas(px, W, H), ax: fk(ax3) + 1, ay: fk(ay3) + 1 }; },
    };
    return p;
  }
  // a sprite: paint, outline (o.out: false = none; "2d" = only in the 2D style, as the yard fences), then o.after (flames,
  // glows: drawn over the ink)
  function spr(style, w3, h3, ax3, ay3, paint, o) {
    o = o || {};
    const p = pen(style, w3, h3, ax3, ay3);
    paint(p, p.two);
    if (o.out !== false && (o.out !== "2d" || p.two)) p.outline();
    if (o.after) o.after(p, p.two);
    return p.done();
  }
  // shading for a round thing lit from the upper left (as scenery3d / env-art's sh3); sh4: the deep tone on the far rim
  const sh3 = (P3) => (dx, dy) => (dx < -0.3 && dy < -0.15 ? P3[0] : dx > 0.45 || dy > 0.5 ? P3[2] : P3[1]);
  const sh4 = (P4) => (dx, dy, d) => (dx < -0.3 && dy < -0.15 ? P4[0] : d > 0.72 && (dx > 0.3 || dy > 0.45) && P4[3] ? P4[3] : dx > 0.45 || dy > 0.5 ? P4[2] : P4[1]);
  // a box face lit from the upper left: the top row and left column light, the right column and the bottom row dark
  function slab(p, x, y, w, h, P4) {
    p.rect(x, y, w, h, P4[1]);
    p.rect(x, y, w, 1, P4[0]); p.rect(x, y, 1, h, P4[0]);
    p.rect(x + w - 1, y + 1, 1, h - 1, P4[2]); p.rect(x + 1, y + h - 1, w - 1, 1, P4[2]);
  }
  // a raw canvas in the style's own screen px (the ported renderer code draws with px(x, y, w, h, colour)), trimmed
  function raw(w, h, ax, ay, draw) {
    const [c, g] = cv(w, h);
    const px = (x, y, ww, hh, cc) => { if (ww <= 0 || hh <= 0) return; g.fillStyle = cc; g.fillRect(R(x), R(y), Math.max(1, R(ww)), Math.max(1, R(hh))); };
    draw(px, g, c);
    return trimmed({ c, ax, ay });
  }
  // cut a sprite to what was painted (the anchor moves with it)
  function trimmed(s, pad = 0) {
    if (!s?.c) return s;
    const c = s.c, W = c.width, H = c.height, d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return s;
    // (the anchor stays on the canvas: a foot point just under the painting keeps its row)
    if (s.ax >= 0 && s.ax < W && s.ay >= 0 && s.ay < H) { x0 = Math.min(x0, s.ax); x1 = Math.max(x1, s.ax); y0 = Math.min(y0, s.ay); y1 = Math.max(y1, s.ay); }
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
    const [o, g] = cv(x1 - x0 + 1, y1 - y0 + 1); g.drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return Object.assign({}, s, { c: o, ax: s.ax - x0, ay: s.ay - y0 });
  }
  // a 3D-style canvas onto the 2D grid (×0.6, the later pixel wins, the 3D ink dropped) and outlined in the 2D ink: the
  // game's 2D style paints its props from the same geometry this way (env-art spr3)
  function to2d(s) {
    if (!s?.c) return null;
    const c = s.c, W = c.width, H = c.height, d = new Uint32Array(c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data.buffer);
    const fk = (v) => Math.floor(v * 0.6 + 1e-6), W2 = fk(W) + 3, H2 = fk(H) + 3, px = new Uint32Array(W2 * H2), ink = col(INK["3d"]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = d[y * W + x]; if ((v >>> 24) < 128 || v === ink) continue; px[(fk(y) + 1) * W2 + fk(x) + 1] = (v | 0xff000000) >>> 0; }
    outlinePx(px, W2, H2, INK["2d"]);
    return { c: pxToCanvas(px, W2, H2), ax: fk(s.ax) + 1, ay: fk(s.ay) + 1 };
  }
  function mirror(s) { if (!s?.c) return s; const [c, g] = cv(s.c.width, s.c.height); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(s.c, 0, 0); return Object.assign({}, s, { c, ax: c.width - 1 - s.ax }); }
  // a sprite turned a quarter (−1 = counter-clockwise: lying → standing up); the anchor turns with it
  function turn(s, dir = -1) {
    if (!s?.c) return s; const w = s.c.width, h = s.c.height, [c, g] = cv(h, w);
    g.translate(h / 2, w / 2); g.rotate(dir * PI / 2); g.drawImage(s.c, -w / 2, -h / 2);
    const ax = dir < 0 ? s.ay : h - 1 - s.ay, ay = dir < 0 ? w - 1 - s.ax : s.ax;
    return Object.assign({}, s, { c, ax, ay });
  }
  function shifted(s, dx) { if (!s?.c || !dx) return s; const [c, g] = cv(s.c.width + abs(dx) * 2, s.c.height); g.drawImage(s.c, abs(dx) + dx, 0); return Object.assign({}, s, { c, ax: s.ax + abs(dx) }); }
  const fromPx = (sp) => (sp?.px ? { c: pxToCanvas(sp.px, sp.w, sp.h), ax: sp.ax, ay: sp.ay } : null);
  const copyC = (s) => { if (!s?.c) return s; const [c, g] = cv(s.c.width, s.c.height); g.drawImage(s.c, 0, 0); return Object.assign({}, s, { c }); };

  // ================================================================================================ the definitions
  const DEFS = {};
  // painter(state, style, rot) → { c, ax, ay }
  // (registry v2, P5: these are fixed pixels — extracted from the game's painters or drawn with the pen — so the registry
  // scales them in whole steps (nearest-neighbour) and recolours them with the tint; they're redrawn as models in the
  // outdoors phase. Round / symmetric things (trees, bushes, puddles) have one view on purpose.)
  const CAPS = { scale: "nn", pal: false };
  function def(name, meta, painter) { DEFS[name] = { meta: Object.assign({ era: "1890s", rots: ["S"], caps: CAPS }, meta, { world: !String(meta.cat).startsWith("item/") }), painter }; return DEFS[name]; }
  WL.def = def;
  WL.paint = (name, state, rot, style) => { const d = DEFS[name]; if (!d) return null; const st = d.meta.states?.includes(state) ? state : d.meta.states?.[0] ?? "default"; const rt = d.meta.rots?.includes(rot) ? rot : d.meta.rots?.[0] ?? "S"; return d.painter(st, style, rt); };
  WL.names = () => Object.keys(DEFS);
  // the layout at the 3D scale and the 3D style's painted scenery (made once, only when a piece that needs it is asked for)
  let L1 = null, SC = null;
  const lay = () => (L1 ??= (V.makeLayout ? V.makeLayout(1) : null));
  function scenery() { if (SC !== null) return SC || null; try { SC = root.Pip?.Scenery3D && lay() ? root.Pip.Scenery3D.create(lay()) : false; } catch (e) { console.warn("world-lib: Scenery3D", e); SC = false; } return SC || null; }
  // a 3D piece and its 2D version (to2d of the very same picture), for the props scenery3d already paints
  const both = (style, s3) => (style === "3d" ? copyC(s3) : to2d(s3));
  const composite = (art, sway = 0) => {
    if (!art) return null;
    if (art.trunk) { const m = 4, [c, g] = cv(art.w + m * 2, art.h); g.drawImage(art.trunk, m, 0); (art.layers ?? []).forEach((l, i) => g.drawImage(l, m + R(sway * (0.6 + i * 0.5) * 1.4), 0)); return trimmed({ c, ax: art.ax + m, ay: art.ay }); }
    return art.c ? { c: art.c, ax: art.ax ?? 0, ay: art.ay ?? 0 } : null;
  };
  const SWAY = { still: 0, swayL: -1, swayR: 1 };
  const ROTS4 = ["S", "E", "N", "W"];

  // ================================================================================================ OUTDOORS
  // ---------------------------------------------------------------------------------------------- trees
  // 2D: the old style's leafy clusters (art2d/env-art.js blobCanvas / fitClusters, the same seeds and shades), fitted to the
  // 3D tree's box so both styles' trees cover the same ground and sky
  const OUT2 = "#2a1c24";
  function blobCanvas(r, shades, seed) {
    const D = r * 2 + 3, [c, g] = cv(D, D);
    let sd = seed; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = (x * x + y * y) / (r * r); if (d > 1 + (rr() - 0.5) * 0.25) continue;
      const lit = -x * 0.5 - y * 0.85 + (rr() - 0.5) * 3.2;
      g.fillStyle = lit > r * 0.55 ? shades[0] : lit > -r * 0.25 ? shades[1] : shades[2];
      g.fillRect(x + r + 1, y + r + 1, 1, 1);
    }
    const id = g.getImageData(0, 0, D, D), d = id.data, o = new Uint8ClampedArray(d);
    for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { const i = (y * D + x) * 4; if (d[i + 3]) continue; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const X = x + a, Y = y + b; return X >= 0 && Y >= 0 && X < D && Y < D && d[(Y * D + X) * 4 + 3]; }); if (nb) { o[i] = 42; o[i + 1] = 28; o[i + 2] = 36; o[i + 3] = 255; } }
    g.putImageData(new ImageData(o, D, D), 0, 0);
    return c;
  }
  function fitClusters(list, hw, zb, zt, sh, seed) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z, r] of list) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); }
    const sxk = (2 * hw) / (x1 - x0), szk = (zt - zb) / (z1 - z0), rk = (sxk + szk) / 2;
    const cl = list.map(([x, z, r], j) => { const rr = Math.max(3, R(r * rk)); const cz = zb + (z - z0) * szk; return { x: (x - (x0 + x1) / 2) * sxk, z: cz, r: rr, c: blobCanvas(rr, sh, seed + j * 5), ph: j * 0.7, hk: (cz - zb) / Math.max(1, zt - zb) }; });
    cl.sort((a, b) => a.z - b.z); return cl;
  }
  const OAK2 = { w: 86, h: 128, zb: 66, zt: 120 }, FRUIT2 = { w: 72, h: 104, zb: 64, zt: 90 }, K2 = 0.6;
  const TREE_SH = [["#7cc06a", "#4f9a4a", "#2f6a3a"], ["#8ccf72", "#5aa84e", "#367540"], ["#a8c860", "#6a9a40", "#43682e"]];
  const FRUIT_SH = { apple: ["#8ad070", "#58a84a", "#33703a"], pear: ["#a8d878", "#6fb050", "#3f7a3a"] };
  const OAK_CL = [[0, 44, 13], [-11, 38, 10], [11, 38, 10], [-6, 52, 10], [7, 51, 10], [0, 30, 11], [-13, 28, 7], [13, 29, 7], [0, 58, 7]];
  const FRUIT_CL = [[0, 42, 14], [-12, 36, 11], [12, 36, 11], [-6, 51, 10], [8, 50, 10], [0, 29, 11], [-15, 27, 7], [15, 28, 7], [0, 58, 8]];
  const tree2C = new Map();   // (a handful: 3 oaks + 2 fruit trees)
  function tree2(kind, i) {
    const key = kind + i; if (tree2C.has(key)) return tree2C.get(key);
    const fruit = kind !== "oak", box = fruit ? FRUIT2 : OAK2;
    const clusters = fruit ? fitClusters(FRUIT_CL, box.w / 2 * K2, box.zb * K2, box.zt * K2, FRUIT_SH[kind], 301 + (kind === "pear" ? 50 : 0))
      : fitClusters(OAK_CL, box.w / 2 * K2, box.zb * K2, box.zt * K2, TREE_SH[i % 3], 7 + i * 13);
    if (!fruit) clusters.forEach((c) => { c.ph += i; });
    const t = { clusters, trunkH: R(box.zb * K2 + (fruit ? 7 : 8)), fruit, box };
    tree2C.set(key, t); return t;
  }
  // the 2D tree at sway s (−1 … 1: the clusters lean, the top more than the bottom), with its fruit (fruit: [{u, v, grow}])
  function drawTree2(kind, i, s, fruitList, stub) {
    const t = tree2(kind, i);
    return raw(96, 104, 48, 100, (px, g) => {
      const X = 48, Y = 100;
      if (!t.fruit) {
        const lean = s * 0.35;
        for (let j = 0; j < t.trunkH; j++) { const off = R(lean * j / t.trunkH); px(X - 3 + off, Y - j, 6, 1, OUT2); px(X - 2 + off, Y - j, 2, 1, "#8a5e3a"); px(X + off, Y - j, 2, 1, "#6b4426"); if (j % 5 === 2) px(X + off, Y - j, 1, 1, "#4c2f1a"); }
        px(X - 4, Y - 1, 2, 2, "#6b4426"); px(X + 2, Y - 1, 2, 2, "#6b4426"); px(X - 5, Y, 1, 1, OUT2); px(X + 4, Y, 1, 1, OUT2);
      } else {
        for (let j = 0; j < t.trunkH; j++) { px(X - 2, Y - j, 5, 1, OUT2); px(X - 1, Y - j, 1, 1, "#8a5e3a"); px(X, Y - j, 2, 1, "#6b4426"); }
        px(X - 3, Y - 1, 1, 2, "#6b4426"); px(X + 3, Y - 1, 1, 2, "#6b4426");
      }
      if (stub) stub2(px, X, Y);
      for (const c of t.clusters) { const sw = s * (0.6 + c.hk * 1.6); g.drawImage(c.c, R(X + c.x + sw - c.r - 1), R(Y - c.z - c.r - 1)); }
      for (const f of fruitList ?? []) {
        if (!(f.grow > 0.05)) continue;
        const fx = R(X + f.u * FRUIT2.w * 0.3 * K2 + s * 0.8), fy = R(Y - (FRUIT2.h * 0.5 - 3 + f.v * FRUIT2.h * 0.32) * K2), big = f.grow >= 0.5;
        if (kind === "pear") { px(fx - 2, fy - 2, 4, 6, OUT2); px(fx - 1, fy, 2, big ? 3 : 2, "#d8c860"); px(fx - 1, fy - 1, big ? 2 : 1, 1, "#d8c860"); px(fx - 1, fy, 1, 1, "#fff0a0"); px(fx, fy - 2, 1, 1, "#5a3a22"); }
        else { px(fx - 2, fy - 1, big ? 5 : 4, big ? 5 : 4, OUT2); px(fx - 1, fy, big ? 3 : 2, big ? 3 : 2, "#e0343a"); px(fx - 1, fy, 1, 1, "#ff9a9a"); px(fx, fy - 2, 1, 1, "#4a7a2a"); }
      }
    });
  }
  // the 3D tree (scenery3d's own trunk + three canopy layers), its fruit drawn as render3d draws it
  function drawTree3(art, kind, s, fruitList, stub) {
    if (!art) return null;
    const m = 6, [c, g] = cv(art.w + m * 2, art.h + 2);
    const px = (x, y, w, h, cc) => { g.fillStyle = cc; g.fillRect(R(x), R(y), w, h); };
    g.drawImage(art.trunk, m, 0);
    if (stub) stub3(px, m + art.ax, art.ay);
    art.layers.forEach((l, i) => g.drawImage(l, m + R(s * (0.6 + i * 0.5) * 1.4), i ? -R(abs(s) * 0.4) : 0));
    for (const f of fruitList ?? []) {
      if (f.grow <= 0.05) continue;
      const x = m + art.ax, y = art.ay, fx0 = x + R(f.u * art.w * 0.3) + R(s * 1.6), fy0 = y - art.ay + R(art.h * (0.5 - f.v * 0.32)), r = f.grow < 0.5 ? 2 : 3;
      if (kind === "apple") { px(fx0 - r, fy0 - r, r * 2 + 1, r * 2, "#e2475a"); px(fx0 - r, fy0 - r, 1, 1, "#ff9a9a"); px(fx0, fy0 - r - 1, 1, 1, "#6b4426"); }
      else { px(fx0 - r + 1, fy0 - r - 1, r * 2 - 1, r, "#cfd65a"); px(fx0 - r, fy0 - 1, r * 2 + 1, r + 1, "#cfd65a"); px(fx0 - r, fy0 - 1, 1, 1, "#f6f6b0"); px(fx0, fy0 - r - 2, 1, 1, "#6b4426"); }
    }
    return trimmed({ c, ax: m + art.ax, ay: art.ay });
  }
  // the jagged stub a storm leaves on a trunk (aftermath.js, its dir = 1: torn off the right side)
  function stub3(px, X0, Y0) { const X = X0 + 4, Y = Y0 - 42, u = 1, L0 = 7; for (let i = 0; i < L0; i++) { px(X + i, Y - R(i * 0.5), 1, u * 2 + 1, "#6a4426"); px(X + i, Y - R(i * 0.5), 1, 1, "#9a6a40"); } px(X + L0, Y - R(L0 * 0.5) - 1, 1, u * 2 + 1, "#e8d4a0"); px(X + L0 + 1, Y - R(L0 * 0.5), 1, u, "#d4b67c"); px(X - u, Y + 1, u, u + 1, "#e0c890"); }
  function stub2(px, X0, Y0) { const k = 0.6, X = R(X0 + 4 * k), Y = R(Y0 - 40 * k), u = 1, L0 = Math.max(3, R(7 * k)); for (let i = 0; i < L0; i++) { px(X + i, Y - R(i * 0.5), 1, u * 2 + 1, "#6a4426"); px(X + i, Y - R(i * 0.5), 1, 1, "#9a6a40"); } px(X + L0, Y - R(L0 * 0.5) - 1, 1, u * 2 + 1, "#e8d4a0"); px(X + L0 + 1, Y - R(L0 * 0.5), 1, u, "#d4b67c"); px(X - u, Y + 1, u, u + 1, "#e0c890"); }
  // the fruit on a fruit tree (game.js FRUIT_SLOTS), by state
  const FRUIT_SLOTS = [[-0.55, 0.35], [0.5, 0.42], [-0.15, 0.62], [0.25, 0.2], [0.7, 0.68], [-0.7, 0.66]];
  const fruitOf = (st) => (st === "bare" ? [] : FRUIT_SLOTS.map(([u, v], i) => ({ u, v, grow: st === "growing" ? 0.3 : st === "ripe" || st.startsWith("sway") ? (i < 4 ? 1 : 0.3) : 1 })));
  for (const i of [0, 1, 2]) {
    def("yard_oak" + (i ? i + 1 : ""), { cat: "world/tree", label: "Oak tree" + (i ? " (" + (i + 1) + ")" : ""), group: "Trees", states: ["still", "swayL", "swayR"], foot: { w: 10, d: 5 }, mount: "floor", note: "≈2.5–3× Pip; the canopy's three layers sway separately in the game" },
      (st, style) => (style === "3d" ? drawTree3(scenery()?.trees?.[i]?.art, "oak", SWAY[st] ?? 0) : drawTree2("oak", i, SWAY[st] ?? 0)));
  }
  def("yard_oakBroken", { cat: "world/tree", label: "Oak after the storm (a branch torn off)", group: "Trees", states: ["still", "swayL", "swayR"], foot: { w: 10, d: 5 }, mount: "floor" },
    (st, style) => (style === "3d" ? drawTree3(scenery()?.trees?.[0]?.art, "oak", SWAY[st] ?? 0, null, true) : drawTree2("oak", 0, SWAY[st] ?? 0, null, true)));
  for (const kind of ["apple", "pear"]) {
    def("yard_" + kind + "Tree", { cat: "world/tree", label: kind === "apple" ? "Apple tree" : "Pear tree", group: "Trees", states: ["ripe", "growing", "bare", "swayL", "swayR"], foot: { w: 12, d: 6 }, mount: "floor", note: "fruit regrows: growing (small) → ripe; whack it and they fall" },
      (st, style) => { const s = SWAY[st] ?? 0, fr = fruitOf(st); return style === "3d" ? drawTree3(scenery()?.fruitTreeArt?.[kind], kind, s, fr) : drawTree2(kind, 0, s, fr); });
  }
  // a pine (new: the far edge of the map, the Thistlewood on the way north): five tiers of drooping boughs on a short trunk
  const PINE = { "3d": ["#7cb878", "#4a8a54", "#336a42", "#20482e"], "2d": ["#6aa86a", "#3f7a4a", "#2a5a3a", "#1c3e2c"] };
  def("yard_pine", { cat: "world/tree", label: "Pine tree", group: "Trees", states: ["still", "swayL", "swayR"], foot: { w: 8, d: 5 }, mount: "floor", note: "new: none in the yard yet (the treasure map draws pines on the far edge)" },
    (st, style) => spr(style, 56, 108, 28, 106, (p) => {
      const G = PINE[style], s = SWAY[st] ?? 0, BK = ["#9a7454", "#7a5a40", "#5a402e", "#3c2a20"];
      p.rect(25, 84, 6, 22, BK[1]); p.rect(25, 84, 2, 22, BK[0]); p.rect(29, 84, 2, 22, BK[2]); p.rect(23, 104, 10, 2, BK[2]);
      const tiers = [[96, 26, 24], [78, 22, 22], [60, 18, 20], [43, 13, 18], [27, 8, 16]];
      tiers.forEach(([yb, hw, h], j) => {
        const off = R(s * (0.4 + j * 0.45)), top = yb - h, cx = 28 + off;
        p.poly([[cx, top], [cx + hw, yb - 2], [cx + hw - 3, yb], [cx + 4, yb - 1], [cx, yb + 1], [cx - 4, yb - 1], [cx - hw + 3, yb], [cx - hw, yb - 2]], (x, y) => {
          const u = (x + 0.5 - cx) / hw, v = (y - top) / h, n = hash(x >> 1, y >> 1);
          return u < -0.25 - v * 0.2 && n > 0.25 ? G[0] : u > 0.35 + (1 - v) * 0.2 ? (n > 0.8 ? G[3] : G[2]) : v > 0.85 ? G[2] : n > 0.9 ? G[0] : G[1];
        });
      });
      p.set(28 + R(s * 2.2), 9, G[0]);
    }));
  // the fallen branch (aftermath.js branchArt: the limb, twigs with their leaves, the pale broken end), both directions
  const BRANCH = { seed: 4021, len: 36, slope: 0.1 };
  function branchArt(dir, k) {
    let a = BRANCH.seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const len = BRANCH.len * k, W = Math.ceil(len) + Math.ceil(14 * k) + 6, H = Math.ceil(abs(BRANCH.slope) * len + 34 * k) + 6;
    const [c, g] = cv(W, H), ox = 3, oy = R(H / 2 - BRANCH.slope * len / 2 + 2 * k);
    const P = (x, y, w, h, colr) => { g.fillStyle = colr; const X = dir > 0 ? x : W - x - w; g.fillRect(R(X), R(y), Math.max(1, R(w)), Math.max(1, R(h))); };
    const th = Math.max(2, R(4.2 * k));
    for (let x = 0; x <= len; x += 1) P(ox + x, oy + BRANCH.slope * x + th, 1, 1, "rgba(20,30,20,0.28)");
    for (let x = 0; x <= len; x += 1) { const y = oy + BRANCH.slope * x, tt = Math.max(1, R(th * (1 - 0.45 * x / len))); P(ox + x, y, 1, tt, "#6a4426"); P(ox + x, y, 1, 1, "#9a6a40"); if (tt > 2) P(ox + x, y + tt - 1, 1, 1, "#4a2e1a"); }
    const LEAF = ["#5c9a44", "#6aa84a", "#86c056", "#4c8a3c", "#b6c85a"], tw = [];
    for (const q of [0.3, 0.5, 0.66, 0.84, 1]) { const x = len * q, y = oy + BRANCH.slope * x, up = r() < 0.6 ? -1 : 1, tl = (6 + r() * 7) * k; if (q < 1) for (let i = 0; i < tl; i++) P(ox + x + i * 0.8, y + up * i * 0.7, 1, 1, "#7a5232"); tw.push([ox + x + (q < 1 ? tl * 0.8 : 1), y + (q < 1 ? up * tl * 0.7 : 0)]); }
    for (const [x, y] of tw) for (let i = 0; i < 26; i++) { const a2 = r() * 6.28, d = Math.sqrt(r()) * 4.6 * k; P(x + Math.cos(a2) * d, y + Math.sin(a2) * d * 0.7 - 1, Math.max(1, 2 * k), Math.max(1, 1.4 * k), LEAF[Math.floor(r() * LEAF.length)]); }
    for (let i = 0; i < th + 1; i++) { const l = 1 + Math.floor(r() * 3 * k); P(ox - l + 1, oy + i - 0.5, l, 1, i % 2 ? "#e8d4a0" : "#d4b67c"); }
    return trimmed({ c, ax: dir > 0 ? ox : W - ox, ay: oy + th });
  }
  def("yard_fallenBranch", { cat: "world/tree", label: "Fallen branch (after the storm)", group: "Trees", rots: ["E", "W"], mount: "floor", interact: { label: "Break it up" }, note: "rot: which way it points from the broken end" },
    (st, style, rot) => branchArt(rot === "W" ? -1 : 1, KZ[style]));

  // ---------------------------------------------------------------------------------------------- bushes, grass, flowers
  const LEAF3 = ["#b6e07a", "#86c056", "#5c9a44", "#3a6c38"];
  def("yard_bush", { cat: "world/plant", label: "Bush", group: "Plants", states: ["still", "swayL", "swayR"], foot: { w: 16, d: 5 }, mount: "floor" },
    (st, style) => shifted(spr(style, 30, 20, 15, 18, (p, two) => {
      const L = two ? ["#8ccf72", "#5aa84e", "#367540"] : LEAF3;
      for (const [x, y, r] of [[9, 12, 7.5], [20, 12, 7.5], [15, 8, 7]]) p.ell(x, y, r, r * 0.82, sh3(L));
      for (const [x, y, c] of [[11, 6, "#ffffff"], [19, 9, "#ffd27a"], [8, 11, two ? "#f08aa4" : "#ff9ecb"], [23, 13, "#ffffff"]]) p.set(x, y, c);
    }), R((SWAY[st] ?? 0) * KZ[style] * 1.4)));
  // the grass tufts (vil.plants.tufts: three blades, the outer two leaning with the breeze) as each renderer draws them
  function tuft(style, h, s) {
    if (style === "3d") return raw(9, h + 5, 2, h + 3, (px) => { const X = 2, Y = h + 3, s2 = R(s * 1.4), s1 = R(s * 0.7); px(X + s1, Y - h, 1, h, "#5c9a44"); px(X + 2 + s2, Y - h - 1, 1, h + 1, "#6aa84a"); px(X + 4 + s2, Y - h + 1, 1, h - 1, "#5c9a44"); });
    const k = 0.6, hh = Math.max(2, R(h * k));
    return raw(7, hh + 4, 2, hh + 2, (px) => { const X = 2, Y = hh + 2, s2 = R(s * 1.4 * k), s1 = R(s * 0.7 * k); px(X + s1, Y - hh, 1, hh, "#4e9450"); px(X + 1 + s2, Y - hh - 1, 1, hh + 1, "#5ea84a"); px(X + 2 + s2, Y - hh + 1, 1, hh - 1, "#4e9450"); });
  }
  for (const [nm, h, lab] of [["yard_tuftShort", 3, "Grass tuft, short"], ["yard_tuft", 4, "Grass tuft"], ["yard_tuftTall", 6, "Grass tuft, tall (the road's verges)"]])
    def(nm, { cat: "world/grass", label: lab, group: "Plants", states: ["still", "swayL", "swayR"], mount: "floor" }, (st, style) => tuft(style, h, SWAY[st] ?? 0));
  // wildflowers on their stems (vil.plants.flowers: one colour each), as each renderer draws them; and two tall garden ones
  const WILD = [["daisy", "#ffffff", "Daisy"], ["buttercup", "#ffe070", "Buttercup"], ["clover", "#ff9ecb", "Pink clover"], ["violet", "#b49aff", "Wild violet"], ["marigold", "#ff9a4a", "Marigold"], ["cornflower", "#7ab8ff", "Cornflower"]];
  function wildflower(style, c, h, s) {
    if (style === "3d") return raw(9, h + 6, 3, h + 4, (px) => { const X = 3, Y = h + 4, s2 = R(s * 1.4); px(X, Y - h + 1, 1, h, "#4c8a3c"); px(X + (s2 > 0 ? 1 : -1), Y - 2, 1, 1, "#6aa84a"); px(X - 1 + s2, Y - h - 1, 3, 2, c); px(X + s2, Y - h - 2, 1, 1, c); px(X + s2, Y - h, 1, 1, "#ffe070"); });
    const k = 0.6, hh = Math.max(3, R(h * k));
    return raw(8, hh + 6, 3, hh + 3, (px) => { const X = 3, Y = hh + 3, s2 = R(s * 1.4 * k); px(X, Y - hh + 1, 1, hh, "#4e9450"); px(X - 1 + s2, Y - hh - 1, 3, 1, c); px(X + s2, Y - hh - 2, 1, 3, c); px(X + s2, Y - hh - 1, 1, 1, "#ffe070"); });
  }
  for (const [id, c, lab] of WILD) def("yard_flower_" + id, { cat: "world/flower", label: lab, group: "Flowers", states: ["still", "swayL", "swayR"], mount: "floor" }, (st, style) => wildflower(style, c, 5, SWAY[st] ?? 0));
  // hollyhock and sunflower (new: the cottage-garden giants by the porch, later)
  def("yard_flower_hollyhock", { cat: "world/flower", label: "Hollyhock (tall, by the house)", group: "Flowers", states: ["still", "swayL", "swayR"], mount: "floor", note: "new" },
    (st, style) => spr(style, 14, 36, 7, 35, (p) => {
      const s = SWAY[st] ?? 0, PK = ["#ffd0dc", "#f28aa8", "#c85a7a", "#8a3a54"];
      for (let y = 34; y > 6; y--) { const u = (34 - y) / 28, x = 7 + R(s * u * 2); p.set(x, y, "#4c8a3c"); }
      for (const [y, sx] of [[30, -1], [26, 1], [21, -1]]) { p.ell(7 + sx * 3, y, 2.4, 1.2, sh3(LEAF3)); }
      for (let j = 0; j < 7; j++) { const y = 8 + j * 3.2, u = (34 - y) / 28, x = 7 + R(s * u * 2) + (j % 2 ? 1 : -1) * (j < 5 ? 1.5 : 0.5), r = j < 5 ? 2.2 : 1.5; p.ell(x, y, r, r * 0.9, sh3(PK)); p.set(x, y, "#ffe070"); }
      p.set(7 + R(s * 2), 6, "#86c056");
    }));
  def("yard_flower_sunflower", { cat: "world/flower", label: "Sunflower (tall)", group: "Flowers", states: ["still", "swayL", "swayR"], mount: "floor", note: "new" },
    (st, style) => spr(style, 18, 40, 9, 39, (p) => {
      const s = SWAY[st] ?? 0, YL = ["#fff08a", "#ffd23a", "#e0a020", "#a86a10"], BR = ["#8a5a30", "#5e3a1e", "#3e2414"];
      for (let y = 38; y > 10; y--) { const u = (38 - y) / 28; p.set(9 + R(s * u * 2), y, u > 0.5 ? "#5c9a44" : "#4c8a3c"); p.set(10 + R(s * u * 2), y, "#3a6c38"); }
      for (const [y, sx] of [[32, -1], [24, 1]]) p.ell(9 + sx * 4, y, 3.4, 1.6, sh3(LEAF3));
      const cx = 9 + R(s * 2), cy = 8;
      for (let a = 0; a < 12; a++) { const an = a / 12 * PI * 2, x = cx + Math.cos(an) * 5.4, y = cy + Math.sin(an) * 4.6; p.ell(x, y, 1.8, 1.4, a > 1 && a < 7 ? YL[2] : a > 7 && a < 11 ? YL[0] : YL[1]); }
      p.ell(cx, cy, 3.4, 3, (dx, dy) => (dx < -0.3 && dy < -0.2 ? BR[0] : (dx * 7 + dy * 5 | 0) % 2 ? BR[1] : BR[2]));
    }));

  // ---------------------------------------------------------------------------------------------- the garden and crops
  // Mom's garden bed (L.garden, 36 × 11: dark soil, a row of grey edging stones, rows of flowers that sway and perk up
  // after watering) as each style draws it: 3D scenery3d's garden(), 2D env-art's drawGarden (ported)
  function garden3(st) {
    const S = scenery(), G = lay()?.garden; if (!S?.garden || !G) return null;
    const W = R(G.x1 - G.x0) + 8, H = R(G.y1 - G.y0) + 16, [c, g] = cv(W, H), sx = (x) => x - G.x0 + 4, sy = (y) => y - G.y0 + 12;
    if (st === "soil") { const px = (X, Y, w, h, cc) => { g.fillStyle = cc; g.fillRect(R(X), R(Y), w, h); }; const x0 = sx(G.x0), x1 = sx(G.x1), y0 = sy(G.y0), y1 = sy(G.y1); px(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 3, "#5a4a44"); px(x0, y0, x1 - x0, y1 - y0, "#6e4c36"); for (let x = x0; x < x1; x += 3) px(x, y1, 2, 2, "#a29ea8"); for (let y = y0 + 2; y < y1; y += 4) for (let x = x0 + 1; x < x1 - 1; x += 2) px(x, y, 1, 1, x % 4 ? "#8a6448" : "#523828"); }
    else S.garden(g, sx, sy, st === "swayL" ? 4.6 : st === "swayR" ? 1.6 : 0, st.startsWith("sway") ? 0.8 : 0.1, st === "watered" ? 1 : 0, null);
    return trimmed({ c, ax: R(W / 2), ay: sy(G.y1) + 2 });
  }
  function garden2(st) {
    const G = lay()?.garden; if (!G) return null;
    const k = 0.6, gx0 = R(G.x0 * k), gx1 = R(G.x1 * k), gy0 = R(G.y0 * k), gy1 = R(G.y1 * k), W = gx1 - gx0 + 6, H = gy1 - gy0 + 12;
    return raw(W, H, R(W / 2), H - 3, (px) => {
      const x0 = 3, x1 = 3 + gx1 - gx0, y0 = 8, y1 = 8 + gy1 - gy0;
      px(x0, y0, x1 - x0, y1 - y0, "#5a3a26"); for (let x = 0; x < x1 - x0; x += 2) px(x0 + x, y0 + ((x >> 1) % 2), 1, 1, "#6e4a30");
      px(x0 - 1, y1, x1 - x0 + 2, 2, "#8a6a45"); px(x0 - 1, y1 + 2, x1 - x0 + 2, 1, OUT2);
      if (st === "soil") return;
      const perk = st === "watered" ? 1 : 0, cols = ["#f08aa4", "#fff3c4", "#e86a6a", "#b48ae8", "#f2b443"], sway = st === "swayL" ? -1 : st === "swayR" ? 1 : 0;
      let i = 0;
      for (let ly = 1; ly < y1 - y0; ly += 2) for (let lxx = 1 + ((ly >> 1) % 2); lxx < x1 - x0 - 1; lxx += 3) {
        const x = x0 + lxx, y = y0 + ly; i++;
        const sw = R(sway * (0.5 + 0.3 * sin(i))), h = 3 + (i % 2) + R(perk), droop = perk < 0.3 ? 1 : 0;
        for (let j = 1; j <= h; j++) px(x + (j > 2 ? sw : 0) + (j === h ? droop : 0), y - j, 1, 1, "#4e9450");
        const fx = x + sw + droop, fy = y - h - 1;
        px(fx, fy, 1, 1, cols[i % cols.length]); px(fx - 1, fy + 1, 1, 1, cols[i % cols.length]); px(fx + 1, fy + 1, 1, 1, cols[i % cols.length]); px(fx, fy + 1, 1, 1, "#ffe070");
      }
    });
  }
  def("yard_gardenBed", { cat: "world/garden", label: "Mom's garden bed", group: "Garden", states: ["flowers", "watered", "swayL", "swayR", "soil"], mount: "floor", foot: { w: 36, d: 11 }, note: "watered: the flowers perk up; soil: dug over, nothing growing" },
    (st, style) => (style === "3d" ? garden3(st) : garden2(st)));
  // crops (new): a soil mound, then seed → sprout → grown → ripe
  // a pen whose y is moved down by dy (a tall drawing in the same coordinates as a short one)
  const lift = (p, dy) => Object.assign(Object.create(p), { set: (x, y, c) => p.set(x, y + dy, c), rect: (x, y, w, h, c) => p.rect(x, y + dy, w, h, c), ell: (cx, cy, rx, ry, f) => p.ell(cx, cy + dy, rx, ry, f), line: (x0, y0, x1, y1, c) => p.line(x0, y0 + dy, x1, y1 + dy, c), poly: (pts, f) => p.poly(pts.map(([x, y]) => [x, y + dy]), f) });
  const SOIL = ["#a07a58", "#7a5a40", "#5a402c", "#3e2a1c"];
  function mound(p) { p.ell(8, 15, 7.5, 2.6, (dx, dy) => (dy < -0.3 && dx < 0.3 ? SOIL[0] : dy > 0.4 || dx > 0.6 ? SOIL[2] : SOIL[1])); p.set(5, 15, SOIL[2]); p.set(10, 14, SOIL[3]); }
  const CROPS = {
    carrot: { label: "Carrots", ripe: (p) => { for (let i = 0; i < 6; i++) { const x = 5 + i * 1.2; p.line(8, 12, x, 3 + (i % 2), i % 2 ? "#86c056" : "#5c9a44"); } p.ell(8, 13.2, 1.8, 1.2, sh3(["#ffb060", "#f08a30", "#c06020"])); },
      grown: (p) => { for (let i = 0; i < 5; i++) p.line(8, 13, 5.5 + i * 1.3, 5 + (i % 2), i % 2 ? "#86c056" : "#5c9a44"); } },
    potato: { label: "Potatoes", ripe: (p) => { p.ell(8, 9, 6, 4.4, sh3(["#86c056", "#5c9a44", "#3a6c38"])); for (const [x, y] of [[5, 7], [10, 6], [8, 9]]) { p.set(x, y, "#ffffff"); p.set(x + 1, y, "#ffe070"); } p.ell(12.5, 14, 1.8, 1.2, sh3(["#e8c890", "#c8a060", "#9a7840"])); p.ell(4, 14.4, 1.4, 1, sh3(["#e8c890", "#c8a060", "#9a7840"])); },
      grown: (p) => { p.ell(8, 10, 5, 3.6, sh3(["#86c056", "#5c9a44", "#3a6c38"])); } },
    turnip: { label: "Turnips", ripe: (p) => { for (const [x0, x1] of [[8, 4], [8, 12], [8, 8]]) p.ell((x0 + x1) / 2, 8, 2.4, 3.6, sh3(LEAF3)); p.ell(8, 13, 2.6, 2, (dx, dy) => (dy < 0 ? (dx < -0.2 ? "#d8a0e0" : "#a060b8") : dx < -0.2 ? "#ffffff" : "#e8e0d8")); },
      grown: (p) => { for (const x of [5.5, 10.5]) p.ell(x, 9, 2, 3.2, sh3(LEAF3)); } },
    corn: { label: "Corn", tall: true, ripe: (p) => { p.rect(7, -16, 2, 31, "#5c9a44"); p.rect(7, -16, 1, 31, "#86c056"); for (const [y, s] of [[12, -1], [7, 1], [2, -1], [-4, 1], [-9, -1]]) p.line(8, y, 8 + s * 6, y - 3, "#5c9a44"); for (const y of [0, 6]) { p.ell(10.6, y, 1.6, 3, sh3(["#fff090", "#f2cc40", "#c89a28"])); p.line(9, y + 3, 11.5, y - 3, "#86c056"); p.set(11, y - 3.6, "#c88a48"); } for (let i = -2; i <= 2; i++) p.line(8, -17, 8 + i * 1.4, -21, "#e8c870"); },
      grown: (p) => { p.rect(7, -8, 2, 23, "#5c9a44"); p.rect(7, -8, 1, 23, "#86c056"); for (const [y, s] of [[12, -1], [7, 1], [2, -1], [-3, 1]]) p.line(8, y, 8 + s * 5, y - 3, "#5c9a44"); } },
    pumpkin: { label: "Pumpkin", ripe: (p) => { p.line(1, 13, 14, 12, "#5c9a44"); p.ell(4, 10, 2.4, 1.8, sh3(LEAF3)); p.ell(13, 9.5, 2.4, 1.8, sh3(LEAF3)); p.ell(8.5, 11.5, 4.6, 3.4, (dx, dy) => (abs(dx) < 0.12 || abs(abs(dx) - 0.55) < 0.1 ? "#c06020" : dx < -0.3 && dy < -0.1 ? "#ffb060" : dx > 0.45 || dy > 0.5 ? "#c06020" : "#f08a30")); p.rect(8, 7.4, 1, 1.6, "#6a4026"); },
      grown: (p) => { p.line(1, 13, 14, 12, "#5c9a44"); for (const [x, y] of [[4, 10], [9, 9], [13, 10]]) p.ell(x, y, 2.6, 2, sh3(LEAF3)); p.set(9, 12, "#ffd23a"); p.set(10, 12, "#ffd23a"); } },
  };
  for (const [id, C] of Object.entries(CROPS)) def("yard_crop_" + id, { cat: "world/crop", label: C.label, group: "Garden", states: ["seed", "sprout", "grown", "ripe"], mount: "floor", note: "new: for the garden's vegetable rows (later)" },
    (st, style) => spr(style, 16, C.tall ? 40 : 18, 8, C.tall ? 39 : 17, (p0) => {
      const p = C.tall ? lift(p0, 22) : p0;   // (corn grows taller than Pip: the drawing's ground is 22 lower)
      mound(p);
      if (st === "seed") { p.set(8, 14, SOIL[3]); p.set(7, 14, SOIL[3]); p.set(9, 13.5, "#e8d4a0"); return; }
      if (st === "sprout") { p.rect(8, 11, 1, 3, "#5c9a44"); p.set(7, 10, "#86c056"); p.set(6, 10, "#86c056"); p.set(9, 10, "#86c056"); p.set(10, 9, "#b6e07a"); return; }
      C[st](p);
    }));

  // ---------------------------------------------------------------------------------------------- rocks and stones
  const STONE = ["#d0ccd6", "#a29ea8", "#7c7884", "#56525e"];
  // the grey stones along the road (render3d / env-art roadThings), r 2 … 4
  function roadStone(style, r) {
    if (style === "3d") return raw(r * 2 + 4, 8, r + 2, 6, (px) => { const X = r + 2, Y = 6, w = R(r); px(X - w, Y - 2, w * 2, 2, "#8a8f96"); px(X - w + 1, Y - 3, w * 2 - 2, 1, "#a9adb3"); px(X - w + 2, Y - 4, w * 2 - 4 > 0 ? w * 2 - 4 : 1, 1, "#c8ccd2"); px(X, Y - 2, w, 2, "#767b82"); px(X - w, Y, w * 2, 1, "rgba(30,40,30,.25)"); });
    const q = (v) => R(v * 0.6), w = Math.max(2, R(r * 0.6));
    return raw(w * 2 + 6, 8, w + 3, 6, (px) => { const X = w + 3, Y = 6; px(X - w, Y - q(3) - 1, w * 2, q(3) + 2, OUT2); px(X - w - 1, Y - q(3), w * 2 + 2, q(3), OUT2); px(X - w, Y - q(3), w * 2, q(3), "#a9adb3"); px(X, Y - q(3) + 1, w, q(3) - 1, "#8a8f96"); px(X - w + 1, Y - q(3), w, 1, "#c8ccd2"); });
  }
  def("yard_roadStone", { cat: "world/rock", label: "Stone by the road", group: "Rocks", states: ["small", "mid", "big"], mount: "floor" }, (st, style) => roadStone(style, st === "small" ? 2 : st === "mid" ? 3 : 4));
  // a field rock (new): a lumpy stone lit from the upper left, a mossy patch, a crack; three sizes
  def("yard_rock", { cat: "world/rock", label: "Field rock", group: "Rocks", states: ["small", "mid", "big"], mount: "floor", note: "new" },
    (st, style) => { const sc = st === "small" ? 0.55 : st === "mid" ? 1 : 1.6, w = 18 * sc, h = 12 * sc;
      return spr(style, w + 2, h + 2, w / 2 + 1, h, (p) => {
        p.ell(w / 2 + 1, h * 0.62, w / 2, h * 0.5, (dx, dy, d, x, y) => { const n = hash(x, y); return dx < -0.25 && dy < -0.1 ? (n > 0.85 ? STONE[1] : STONE[0]) : d > 0.7 && (dx > 0.35 || dy > 0.4) ? STONE[3] : dx > 0.4 || dy > 0.45 ? STONE[2] : n > 0.9 ? STONE[2] : STONE[1]; });
        if (sc >= 1) { p.ell(w * 0.36, h * 0.3, w * 0.12, h * 0.08, "#86b06a"); p.line(w * 0.6, h * 0.4, w * 0.68, h * 0.7, STONE[3]); }
        p.rect(2, h, w - 2, 1, STONE[3]);
      }); });
  // pebbles (the ground's little grey 3 × 2 stones, a few together)
  def("yard_pebbles", { cat: "world/rock", label: "Pebbles", group: "Rocks", mount: "floor" },
    (st, style) => spr(style, 14, 7, 7, 6, (p) => { for (const [x, y] of [[1, 3], [6, 1], [9, 4], [4, 5]]) { p.rect(x, y, 3, 2, STONE[1]); p.rect(x, y, 2, 1, STONE[0]); p.set(x + 2, y + 1, STONE[2]); } }, { out: "2d" }));

  // ---------------------------------------------------------------------------------------------- fences and the gate
  // the yard fence: square posts, two rails (render3d drawFence: no ink in 3D; env-art drawFencePost: ink in 2D). A segment
  // is two posts 18 apart and the rails between; E/W: the side fence running away from us (posts 14 apart up the screen)
  function fenceSeg(style, rot) {
    const side = rot === "E" || rot === "W";
    if (style === "3d") {
      const post = (px, X, Y) => { px(X - 2, Y - 22, 4, 22, "#8a5a30"); px(X - 2, Y - 22, 1, 22, "#b47c46"); px(X + 1, Y - 22, 1, 22, "#6a4026"); px(X - 3, Y - 23, 6, 1, "#6a4026"); px(X - 2, Y - 24, 4, 1, "#8a5a30"); };
      if (!side) return raw(30, 30, 6, 27, (px) => { const X = 6, X2 = 24, Y = 27, back = rot === "N"; const rails = () => { for (const hgt of [8, 16]) for (let xx = X; xx <= X2; xx++) { const yy = Y - hgt, k = xx - X; px(xx, yy, 1, 1, "#d8a066"); px(xx, yy + 1, 1, 2, k % 9 === 0 ? "#8a5a30" : "#b47c46"); px(xx, yy + 3, 1, 1, "#6a4026"); } }; if (back) rails(); post(px, X, Y); post(px, X2, Y); if (!back) rails(); });
      return raw(12, 44, 5, 41, (px) => { const X = 5, Y = 41, Y2 = 27; post(px, X, Y2); for (const hgt of [8, 16]) for (let yy = Y2; yy <= Y; yy++) { px(X, yy - hgt, 1, 1, "#d8a066"); px(X, yy - hgt + 1, 1, 2, (yy - Y2) % 9 === 0 ? "#8a5a30" : "#b47c46"); px(X, yy - hgt + 3, 1, 1, "#6a4026"); } post(px, X, Y); });
    }
    const post = (px, X, Y) => { px(X - 1, Y - 13, 2, 13, "#b47c46"); px(X, Y - 13, 1, 13, "#8a5a30"); px(X - 2, Y - 14, 4, 1, OUT2); px(X - 2, Y - 13, 1, 13, OUT2); px(X + 1, Y - 13, 1, 13, OUT2); };
    const rails = (px, X, Y, nX, nY) => { for (const h of [5, 10]) { const n = Math.max(abs(nX - X), abs(nY - Y)); for (let i = 0; i <= n; i++) { const xx = R(X + (nX - X) * i / n), yy = R(Y + (nY - Y) * i / n) - h; px(xx, yy, 1, 2, "#8a5e36"); px(xx, yy - 1, 1, 1, OUT2); px(xx, yy + 2, 1, 1, OUT2); } } };
    if (!side) return raw(20, 20, 4, 17, (px) => { const X = 4, X2 = 15, Y = 17; if (rot === "N") rails(px, X, Y, X2, Y); post(px, X, Y); post(px, X2, Y); if (rot !== "N") rails(px, X, Y, X2, Y); });
    return raw(8, 30, 3, 27, (px) => { const X = 3, Y = 27, Y2 = 19; post(px, X, Y2); rails(px, X, Y2, X, Y); post(px, X, Y); });
  }
  def("yard_fence", { cat: "world/fence", label: "Yard fence, one length", group: "Fences", rots: ROTS4, mirrorEW: true, foot: { w: 18, d: 2 }, mount: "floor", note: "posts 18 apart along x, 14 along y (as the yard's)" }, (st, style, rot) => fenceSeg(style, rot));
  // the split-rail fence along the road (posts 21 apart, two sagging rails)
  function roadFence(style, rot) {
    const side = rot === "E" || rot === "W";
    if (style === "3d") {
      const post = (px, X, Y, lean) => { px(X - 2, Y - 16, 4, 16, "#8a5a30"); px(X - 2, Y - 16, 1, 16, "#b47c46"); px(X + 1, Y - 16, 1, 16, "#6a4026"); px(X - 2 + lean, Y - 17, 4, 1, "#6a4026"); };
      if (!side) return raw(32, 22, 5, 19, (px) => { const X = 5, X2 = 26, Y = 19; const rails = () => { for (const hgt of [6, 12]) for (let xx = X + 2; xx < X2 - 2; xx++) { const k = (xx - X) / (X2 - X), yy = Y - hgt + R(sin(k * PI) * (hgt === 6 ? 1 : 0)); px(xx, yy, 1, 1, "#d8a066"); px(xx, yy + 1, 1, 1, (xx - X) % 9 === 4 ? "#8a5a30" : "#b47c46"); px(xx, yy + 2, 1, 1, "#6a4026"); } }; if (rot === "N") rails(); post(px, X, Y, 0); post(px, X2, Y, 1); if (rot !== "N") rails(); });
      return raw(10, 42, 4, 39, (px) => { const X = 4, Y = 39, Y2 = 22; post(px, X, Y2, 0); for (const hgt of [6, 12]) for (let yy = Y2 + 1; yy < Y; yy++) { px(X, yy - hgt, 1, 1, "#d8a066"); px(X, yy - hgt + 1, 1, 1, (yy - Y2) % 9 === 4 ? "#8a5a30" : "#b47c46"); px(X, yy - hgt + 2, 1, 1, "#6a4026"); } post(px, X, Y, 0); });
    }
    const q = (v) => R(v * 0.6), ph = q(16);
    const post = (px, X, Y) => { px(X - 2, Y - ph - 1, 4, ph + 1, OUT2); px(X - 1, Y - ph, 2, ph, "#b47c46"); px(X, Y - ph, 1, ph, "#8a5a30"); };
    if (!side) return raw(22, 16, 3, 13, (px) => { const X = 3, X2 = 3 + q(21), Y = 13; const rails = () => { for (const hh of [q(6), q(12)]) for (let xx = X + 1; xx < X2 - 1; xx++) { px(xx, Y - hh - 1, 1, 1, OUT2); px(xx, Y - hh, 1, 1, (xx - X) % 6 === 3 ? "#8a5e36" : "#b47c46"); px(xx, Y - hh + 1, 1, 1, OUT2); } }; if (rot === "N") rails(); post(px, X, Y); post(px, X2, Y); if (rot !== "N") rails(); });
    return raw(8, 28, 3, 25, (px) => { const X = 3, Y = 25, Y2 = 25 - q(17); post(px, X, Y2); for (const hh of [q(6), q(12)]) for (let yy = Y2 + 1; yy < Y; yy++) { px(X - 1, yy - hh, 1, 1, OUT2); px(X, yy - hh, 1, 1, (yy - Y2) % 6 === 3 ? "#8a5e36" : "#b47c46"); px(X + 1, yy - hh, 1, 1, OUT2); } post(px, X, Y); });
  }
  def("yard_roadFence", { cat: "world/fence", label: "Split-rail fence (by the road), one length", group: "Fences", rots: ROTS4, mirrorEW: true, foot: { w: 21, d: 2 }, mount: "floor" }, (st, style, rot) => roadFence(style, rot));
  // a farm gate (new): three boards and a Z-brace between two posts, iron strap hinges on the left, a latch on the right;
  // open: swung in toward us on its hinges (seen edge-on-ish). E/W: the gate in the side fence. Matches the yard fence.
  const GATE = ["#e8b47c", "#c08a52", "#8f6136", "#5e3d22"], IRON = ["#a6a8b6", "#5a5c6a"];
  function gate(style, rot, open) {
    const side = rot === "E" || rot === "W";
    return spr(style, side ? 14 : 34, side ? 44 : 30, side ? 7 : 17, side ? 42 : 28, (p) => {
      const post = (x, y) => { p.rect(x - 2, y - 24, 4, 24, "#8a5a30"); p.rect(x - 2, y - 24, 1, 24, "#b47c46"); p.rect(x + 1, y - 24, 1, 24, "#6a4026"); p.rect(x - 3, y - 25, 6, 1, "#6a4026"); };
      if (!side) {
        const x0 = 5, x1 = 29, y = 28;
        if (rot === "N") post(x1, y);
        post(x0, y); if (rot !== "N") post(x1, y);
        if (!open) {
          for (const z of [7, 13, 19]) { p.rect(x0 + 3, y - z - 2, x1 - x0 - 6, 3, GATE[1]); p.rect(x0 + 3, y - z - 2, x1 - x0 - 6, 1, GATE[0]); p.rect(x0 + 3, y - z, x1 - x0 - 6, 1, GATE[2]); }
          p.rect(x0 + 3, y - 21, 2, 16, GATE[2]); p.rect(x1 - 5, y - 21, 2, 16, GATE[2]);
          p.line(x0 + 5, y - 6, x1 - 6, y - 19, (u) => (u < 0.5 ? GATE[1] : GATE[2])); p.line(x0 + 5, y - 7, x1 - 6, y - 20, GATE[0]);
          for (const z of [8, 18]) p.rect(x0 + 2, y - z - 1, 5, 1, rot === "N" ? IRON[1] : IRON[0]);
          p.rect(x1 - 6, y - 14, 3, 1, IRON[1]); p.set(x1 - 4, y - 15, IRON[0]);
        } else {
          for (let i = 0; i < 6; i++) { const x = x0 + 3 + i, yy = y + i * 0.9; p.rect(x, yy - 21, 1, 16, i === 0 ? GATE[0] : i === 5 ? GATE[2] : GATE[1]); }
          for (const z of [8, 18]) p.rect(x0 + 2, y - z - 1, 2, 1, IRON[0]);
        }
        if (rot === "N") post(x0, y);
      } else {
        const x = 7, y = 42, y2 = 26;
        post(x, y2);
        if (!open) { for (let yy = y2 + 1; yy < y; yy++) for (const z of [7, 13, 19]) p.set(x, yy - z, (yy - y2) % 6 === 0 ? GATE[2] : GATE[1]); p.line(x, y - 6 - 2, x, y2 - 19, GATE[0]); }
        else for (let i = 0; i < 14; i++) { const xx = x + 1 + i * 0.4, yy = y2 + 1 + i * 0.4; p.rect(xx, yy - 21, 1, 16, i < 2 ? GATE[0] : GATE[1]); }
        post(x, y);
      }
    }, { out: "2d" });
  }
  def("yard_gate", { cat: "world/fence", label: "Farm gate", group: "Fences", states: ["closed", "open"], rots: ROTS4, foot: { w: 24, d: 2 }, mount: "floor", interact: { label: "Open the gate" }, note: "new; matches the yard fence" },
    (st, style, rot) => (rot === "W" ? mirror(gate(style, "E", st === "open")) : gate(style, rot, st === "open")));
  def("yard_fencePost", { cat: "world/fence", label: "Fence post", group: "Fences", mount: "floor" },
    (st, style) => (style === "3d" ? raw(8, 28, 3, 26, (px) => { const X = 3, Y = 26; px(X - 2, Y - 22, 4, 22, "#8a5a30"); px(X - 2, Y - 22, 1, 22, "#b47c46"); px(X + 1, Y - 22, 1, 22, "#6a4026"); px(X - 3, Y - 23, 6, 1, "#6a4026"); px(X - 2, Y - 24, 4, 1, "#8a5a30"); })
      : raw(6, 17, 2, 15, (px) => { const X = 2, Y = 15; px(X - 1, Y - 13, 2, 13, "#b47c46"); px(X, Y - 13, 1, 13, "#8a5a30"); px(X - 2, Y - 14, 4, 1, OUT2); px(X - 2, Y - 13, 1, 13, OUT2); px(X + 1, Y - 13, 1, 13, OUT2); })));

  // ---------------------------------------------------------------------------------------------- the signpost
  // the signpost by the road (one board pointing west, one east, a few dark letters on each), as each renderer draws it;
  // E: from the side (the boards end-on), N: from behind (the boards' blank backs), W = E mirrored
  function signpost(style, rot) {
    if (style === "3d") return raw(34, 32, 16, 29, (px) => {
      const X = 16, Y = 29;
      px(X - 1, Y - 26, 3, 26, "#8a5a30"); px(X - 1, Y - 26, 1, 26, "#b47c46"); px(X + 1, Y - 26, 1, 26, "#6a4026");
      const board = (x0, y0, w, dir, letters) => { px(x0, y0, w, 5, "#d8ae7c"); px(x0, y0, w, 1, "#ecc898"); px(x0, y0 + 4, w, 1, "#93683e"); const tx = dir < 0 ? x0 - 1 : x0 + w; px(tx, y0 + 1, 1, 3, "#d8ae7c"); px(tx + dir, y0 + 2, 1, 1, "#b88a58"); if (letters) for (let i = 2; i < w - 2; i++) if (i % 3 !== 1) px(x0 + i, y0 + 2, 1, 1, "#5e3f24"); };
      if (rot === "S") { board(X - 13, Y - 25, 13, -1, true); board(X + 1, Y - 18, 13, 1, true); }
      else if (rot === "N") { board(X - 12, Y - 18, 13, -1, false); board(X + 2, Y - 25, 13, 1, false); }
      else { px(X - 2, Y - 25, 2, 5, "#d8ae7c"); px(X - 2, Y - 25, 2, 1, "#ecc898"); px(X - 2, Y - 21, 2, 1, "#93683e"); px(X - 3, Y - 23, 1, 1, "#b88a58"); px(X + 2, Y - 18, 2, 5, "#c89a68"); px(X + 2, Y - 14, 2, 1, "#93683e"); }
    });
    const q = (v) => R(v * 0.6);
    return raw(24, 22, 11, 19, (px) => {
      const X = 11, Y = 19, ph = q(26), bw = q(13), bh = q(5);
      px(X - 2, Y - ph - 1, 4, ph + 1, OUT2); px(X - 1, Y - ph, 2, ph, "#b47c46"); px(X, Y - ph, 1, ph, "#8a5a30");
      const board = (x0, y0, dir, letters) => { px(x0 - 1, y0 - 1, bw + 2, bh + 2, OUT2); px(x0, y0, bw, bh, "#d8ae7c"); px(x0, y0 + bh - 1, bw, 1, "#93683e"); const tx = dir < 0 ? x0 - 2 : x0 + bw + 1; px(tx, y0, 1, bh, OUT2); px(dir < 0 ? x0 - 1 : x0 + bw, y0, 1, bh - 1, "#d8ae7c"); if (letters) for (let i = 1; i < bw - 1; i++) if (i % 3 !== 0) px(x0 + i, y0 + 1, 1, 1, "#5e3f24"); };
      if (rot === "S") { board(X - bw - 1, Y - q(25), -1, true); board(X + 2, Y - q(18), 1, true); }
      else if (rot === "N") { board(X - bw - 1, Y - q(18), -1, false); board(X + 2, Y - q(25), 1, false); }
      else { px(X - 3, Y - q(25) - 1, 3, bh + 2, OUT2); px(X - 2, Y - q(25), 1, bh, "#d8ae7c"); px(X + 1, Y - q(18) - 1, 3, bh + 2, OUT2); px(X + 2, Y - q(18), 1, bh, "#c89a68"); }
    });
  }
  def("yard_signpost", { cat: "world/road", label: "Signpost by the road", group: "The road", rots: ROTS4, mirrorEW: true, foot: { w: 4, d: 3 }, mount: "floor" },
    (st, style, rot) => (rot === "W" ? mirror(signpost(style, "E")) : signpost(style, rot)));
  // the road and the footpath as ground tiles (the shared painter, Village.paintRoad, on a little piece of map)
  function roadTile(style, path) {
    if (!V.paintRoad) return null;
    const k = KZ[style], W = R(80 * k), H = R(36 * k), [c, g] = cv(W + 2, H + 2);
    const L = { s: k, bounds: { x0: 0, x1: W, y0: 0, y1: H }, road: path ? { y0: 9999, y1: 9999 + 26 * k, ruts: [] } : { y0: 5 * k, y1: 31 * k, ruts: [12 * k, 24 * k] }, footpath: path ? [{ x: 40 * k, y: -6 * k }, { x: 40 * k, y: 42 * k }] : [] };
    V.paintRoad(g, L);
    return trimmed({ c, ax: 0, ay: 0 });
  }
  def("yard_road", { cat: "world/road", label: "The dirt road (a tile: ruts, the grassy crown, pebbles)", group: "The road", mount: "tile", tile: "x" }, (st, style) => roadTile(style, false));
  def("yard_footpath", { cat: "world/road", label: "The footpath (a tile)", group: "The road", mount: "tile", tile: "y" }, (st, style) => roadTile(style, true));

  // ---------------------------------------------------------------------------------------------- the dog house
  // S: scenery3d's own (the same painter as env-art's; 2D = it on the 2D grid). E/W: its side (plank wall between corner
  // posts, the red shingled roof seen side-on, the bargeboard's end), N: its back (no door; the gable boards, the roof).
  const DH = { wallL: "#dcb27e", wall: "#c49762", wallD: "#9c7044", seam: "#7a5232", post: "#a8763f", postD: "#80562c", sill: "#6a4428", gable: "#d2a26c", gableSeam: "#a87a4a", roofL: "#c8604a", roofLs: "#a04434", roofHi: "#dc7a62", roofR: "#a84836", roofRs: "#7e3024", ridge: "#ecdcbc", trimL: "#fff4dc", trim: "#f0e0c0", trimD: "#c0a87c" };
  function dogSide(style) {
    // 30 deep (along x here), 22 to the eaves, the roof rising to the ridge at 32 above the middle of the depth
    return spr(style, 44, 44, 22, 42, (p) => {
      const x0 = 7, x1 = 37, B = 42;
      for (let x = x0; x < x1; x++) for (let z = 1; z < 22; z++) { const y = B - z, fz = Math.floor(z); p.set(x, y, x - x0 < 2 ? DH.post : x1 - x < 3 ? DH.postD : z < 1.5 ? DH.sill : fz % 4 === 3 ? DH.seam : fz % 4 === 2 ? DH.wallL : hash(x, fz) > 0.93 ? DH.wallD : DH.wall); }
      p.rect(x0, B - 1, x1 - x0, 1, DH.sill);
      // the roof's long side, seen from the side: courses of shingles from the eave up to the ridge (and its overhang)
      for (let y = B - 33; y < B - 20; y++) { const j = B - 20 - y, course = Math.floor(j / 2.5); for (let x = x0 - 3; x < x1 + 3; x++) { const seam = j - course * 2.5 < 1 || (x + course * 2) % 5 === 0; p.set(x, y, j > 11 ? DH.ridge : seam ? DH.roofLs : course >= 3 ? DH.roofHi : DH.roofL); } }
      p.rect(x0 - 3, B - 21, x1 - x0 + 6, 1, DH.trimD);
      p.rect(x1 + 2, B - 33, 1, 13, DH.trim); p.rect(x1 + 3, B - 32, 1, 12, DH.trimD);   // the bargeboard's end (the front gable is to the right: rot E)
      for (const [x, y] of [[x0 + 1, B - 18], [x0 + 1, B - 9], [x1 - 2, B - 18], [x1 - 2, B - 9]]) p.set(x, y, DH.seam);
    });
  }
  function dogBack(style) {
    return spr(style, 50, 44, 25, 42, (p) => {
      const cx = 25, B = 42, edge = (dx) => 10 + 12 * abs(dx) / 22.5;
      for (let y = 0; y < 44; y++) for (let x = 0; x < 50; x++) {
        const dx = x + 0.5 - cx, ax = abs(dx), z = B - y + 0.5, e = edge(dx), left = dx < 0;
        let c = null;
        if (ax <= 22.5 && y >= e - 9 && y < e - 2) { const j = e - y - 2, course = Math.floor(j / 2.5), seam = j - course * 2.5 < 1 || (x + course * 2) % 5 === 0; c = ax < 1.5 ? DH.ridge : !left ? (seam ? DH.roofRs : DH.roofR) : (seam ? DH.roofLs : course >= 2 ? DH.roofHi : DH.roofL); }
        else if (ax <= 22.5 && y >= e - 2 && y <= e + 0.5) c = y < e - 1 ? DH.trimL : y < e ? DH.trim : DH.trimD;
        else if (ax <= 20 && y > e + 0.5 && z >= 21.5) c = x % 4 === 0 ? DH.gableSeam : DH.gable;
        else if (ax <= 20 && z > 0 && z < 21.5) { const fz = Math.floor(z); c = ax > 18 ? (ax > 19 ? DH.postD : DH.post) : z < 1.5 ? DH.sill : z > 20.5 ? DH.wallD : fz % 4 === 3 ? DH.seam : fz % 4 === 2 ? DH.wallL : hash(x, fz) > 0.93 ? DH.wallD : DH.wall; }
        if (c) p.set(x, y, c);
      }
    });
  }
  def("yard_dogHouse", { cat: "world/yard", label: "Biscuit's dog house", group: "The yard", rots: ROTS4, mirrorEW: true, foot: { w: 40, d: 30 }, mount: "floor", note: "S: the game's own; the door faces rot" },
    (st, style, rot) => { if (rot === "S") return both(style, scenery()?.props?.dogHouse); if (rot === "N") return dogBack(style); const s = dogSide(style); return rot === "W" ? mirror(s) : s; });
  def("yard_bowls", { cat: "world/yard", label: "The pets' bowls", group: "The yard", states: ["water", "food", "empty"], mount: "floor" },
    (st, style) => { const S = scenery(); if (!S) return null; if (st === "water") return both(style, S.props.waterBowl); const b = S.props.bowl; if (st === "empty") return both(style, b); const [c, g] = cv(b.c.width, b.c.height); g.drawImage(b.c, 0, 0); g.fillStyle = "#a06a3a"; g.fillRect(b.ax - 4, b.ay - 5, 8, 1); g.fillStyle = "#c08848"; g.fillRect(b.ax - 3, b.ay - 6, 6, 1); return both(style, { c, ax: b.ax, ay: b.ay }); });

  // ---------------------------------------------------------------------------------------------- the dummies
  function dummyArt(style, st) {
    const P = root.Pip, D2 = V.Codex2D, broken = st === "broken", wob = st === "wobbleL" ? -1 : st === "wobbleR" ? 1 : 0;
    let img, ax, ay;
    if (style === "3d") { const sp = fromPx(P?.Props?.sprite?.("dummy")); if (!sp) return null; img = sp.c; ax = sp.ax; ay = sp.ay; }
    else { if (!D2?.DUMMY) return null; const [c, g] = cv(12, D2.DUMMY.length); D2.DUMMY.forEach((row, r) => { for (let k = 0; k < row.length; k++) if (row[k] !== ".") { g.fillStyle = D2.DPAL[row[k]]; g.fillRect(k, r, 1, 1); } }); img = c; ax = 6; ay = D2.DUMMY.length - 1; }
    const M = 30, [c, g] = cv(img.width + M * 2, img.height + M), X = ax + M, Y = ay + M;
    if (broken && V.Letter?.drawBrokenDummy) V.Letter.drawBrokenDummy(g, img, X, Y, ax, ay, 99, { broken: { t0: 0, dir: 1 } });
    else for (let r = 0; r < img.height; r++) { const off = R(wob * 0.25 * Math.max(0, ay - r) * 0.5); /* (a wobble of 0.25, as a good whack gives) */ g.drawImage(img, 0, r, img.width, 1, X - ax + off, Y - ay + r, img.width, 1); }
    return trimmed({ c, ax: X, ay: Y });
  }
  def("yard_dummy", { cat: "world/yard", label: "Practice dummy", group: "The yard", states: ["whole", "wobbleL", "wobbleR", "broken"], foot: { w: 8, d: 4 }, mount: "floor", note: "broken: snapped in the storm (letter.js)" }, (st, style) => dummyArt(style, st));

  // ---------------------------------------------------------------------------------------------- the clothesline
  // two posts, the sagging rope, the washing (village-core's five: two sheets, a shirt, an apron, socks) as each renderer
  const WASH = [["sheet", "#f6f2e8"], ["shirt", "#9cc0e8"], ["apron", "#ffffff"], ["sheet", "#f2d2dc"], ["socks", "#e8c88a"]];
  function clothesline(style, st) {
    const washing = st !== "empty", wind = st === "breezy" ? 1 : 0.3;
    if (style === "3d") return raw(84, 56, 9, 50, (px) => {
      const Lh = 44, y = 50, x0 = 9, x1 = 75, top = y - Lh;
      for (const x of [x0, x1]) { px(x - 2, top - 1, 4, Lh + 1, "#8a5a30"); px(x - 6, top, 13, 2, "#6a4026"); px(x - 1, top, 1, Lh, "#b47c46"); }
      for (let x = x0; x <= x1; x++) { const k = (x - x0) / (x1 - x0); px(x, top + 1 + R(sin(k * PI) * 4), 1, 1, "#e8e0d0"); }
      if (!washing) return;
      WASH.forEach(([kind, colr], i) => {
        const lx = x0 + 9 + i * 12, k = (lx - x0) / (x1 - x0), ly = top + 2 + R(sin(k * PI) * 4);
        const wd = kind === "sheet" ? 10 : kind === "socks" ? 4 : kind === "apron" ? 9 : 10, ht = kind === "sheet" ? 24 : kind === "socks" ? 8 : 15;
        for (let r = 0; r < ht; r++) { const off = R(sin(2.4 + lx * 0.3 + r * 0.25) * (r / ht) * (0.8 + wind * 3)); px(lx - wd / 2 + off, ly + r, wd, 1, r === ht - 1 ? "#c8c0b4" : r % 6 === 5 ? "#e6dfd4" : colr); px(lx + wd / 2 - 1 + off, ly + r, 1, 1, "#b8b0a4"); if (kind === "shirt" && r < 5) { px(lx - wd / 2 - 3 + off, ly + r, 3, 1, colr); px(lx + wd / 2 + off, ly + r, 3, 1, colr); } }
        px(lx - wd / 2 + 1, ly - 2, 1, 3, "#b47c46"); px(lx + wd / 2 - 2, ly - 2, 1, 3, "#b47c46");
      });
    });
    const K = 0.6;
    return raw(52, 34, 5, 30, (px) => {
      const x0 = 5, x1 = 5 + R(66 * K), y = 30, h = R(44 * K), sag = (x) => R(sin(((x - x0) / Math.max(1, x1 - x0)) * PI) * 3);
      for (const x of [x0, x1]) { px(x - 1, y - h, 3, h, "#8a5e36"); px(x - 2, y - h - 1, 5, 1, OUT2); px(x - 2, y - h, 1, h, OUT2); px(x + 2, y - h, 1, h, OUT2); px(x - 3, y - h + 1, 7, 1, "#6b4426"); }
      for (let x = x0 + 1; x < x1; x++) px(x, y - h + 2 + sag(x), 1, 1, "#e8dcc0");
      if (!washing) return;
      WASH.forEach(([kind, colr], i) => {
        const X = x0 + R((9 + i * 12) * K), top = y - h + 3 + sag(X), sw = sin(2 + X * 0.1) * (0.6 + wind * 1.6);
        const [w, hh] = { sheet: [6, 14], shirt: [6, 9], apron: [5, 9], socks: [3, 5] }[kind];
        for (let j = 0; j < hh; j++) { const off = R(sw * j / hh); px(X - R(w / 2) + off - 1, top + j, w + 2, 1, OUT2); px(X - R(w / 2) + off, top + j, w, 1, j === hh - 1 ? "#d8d0c4" : colr); }
        if (kind === "shirt") { px(X - R(w / 2) - 2 + R(sw / 2), top + 1, 2, 2, colr); px(X + R(w / 2) + R(sw / 2), top + 1, 2, 2, colr); }
        if (kind === "socks") px(X + R(sw) - 1, top + hh - 1, 2, 1, colr);
        px(X - R(w / 2) + 1, top - 1, 1, 2, "#a07a3a"); px(X + R(w / 2) - 2, top - 1, 1, 2, "#a07a3a");
      });
    });
  }
  def("yard_clothesline", { cat: "world/yard", label: "The clothesline", group: "The yard", states: ["washing", "breezy", "empty"], foot: { w: 66, d: 3 }, mount: "floor", note: "posts 66 apart, 44 tall" }, (st, style) => clothesline(style, st));

  // ---------------------------------------------------------------------------------------------- the porch and the house
  def("yard_porchRail", { cat: "world/porch", label: "The porch rail (whole)", group: "The porch", mount: "floor" }, (st, style) => both(style, scenery()?.rail));
  def("yard_rockerGP", { cat: "world/porch", label: "GrandPip's porch rocker", group: "The porch", states: ["still", "rockF", "rockB", "hat"], mount: "floor", note: "hat: his straw hat on its back" },
    (st, style) => both(style, scenery()?.rocker?.(st === "rockF" ? 3 : st === "rockB" ? -3 : 0, st === "hat", "gp")));
  def("yard_rockerMom", { cat: "world/porch", label: "Mom's porch rocker", group: "The porch", states: ["still", "rockF", "rockB"], mount: "floor" },
    (st, style) => both(style, scenery()?.rocker?.(st === "rockF" ? 3 : st === "rockB" ? -3 : 0, false, "mom")));
  def("yard_hatPeg", { cat: "world/porch", label: "GrandPip's hat peg", group: "The porch", states: ["hat", "bare"], mount: "wall" }, (st, style) => both(style, scenery()?.hatPeg?.(st === "hat")));
  def("yard_frontDoor", { cat: "world/house", label: "The front door", group: "The house", mount: "wall" }, (st, style) => { const d = scenery()?.doorArt; return d ? both(style, { c: d.c ?? d, ax: R((d.c ?? d).width / 2), ay: (d.c ?? d).height - 1 }) : null; });
  def("yard_shutter", { cat: "world/house", label: "A window shutter (heart cut-out)", group: "The house", states: ["low", "up"], mount: "wall" },
    (st, style) => { const sh = scenery()?.shutters?.[st]; const c = sh?.c ?? sh; return c?.width ? both(style, { c, ax: R(c.width / 2), ay: c.height - 1 }) : null; });
  // the porch lantern (scenery3d's lantern(): an iron frame, the glass lit or dark, a flame that flickers)
  function lanternArt(style, lit, f) {
    const [c, g] = cv(14, 24), px = (X, Y, w, h, cc) => { g.fillStyle = cc; g.fillRect(R(X), R(Y), w, h); }, x = 6, y = 21;
    if (scenery()?.lantern) scenery().lantern(g, x, y, lit ? 1 : 0, f / 12 + 0.01);
    else { px(x - 4, y - 14, 9, 14, "#4a4652"); px(x - 3, y - 13, 7, 11, lit ? "#ffe8a0" : "#8a96a8"); }
    return both(style, trimmed({ c, ax: x, ay: y }));
  }
  def("yard_lantern", { cat: "world/porch", label: "The porch lantern", group: "The porch", states: ["lit", "lit2", "lit3", "out"], mount: "wall", note: "lit, lit2, lit3: the flame's three flicker frames" },
    (st, style) => lanternArt(style, st !== "out", st === "lit2" ? 1 : st === "lit3" ? 2 : 0));
  // porch pieces (new, in the porch's wood): one post with its cap, one length of rail with turned balusters, the two steps
  const POST = ["#c8945e", "#a2703e", "#7a5028", "#4e3218"], PLANK = ["#d8ae7c", "#b88a58", "#93683e", "#5e3f24"];
  def("yard_porchPost", { cat: "world/porch", label: "Porch post", group: "The porch", mount: "floor", note: "new (piece of the porch)" },
    (st, style) => spr(style, 10, 60, 5, 59, (p) => { p.rect(2, 4, 6, 55, POST[1]); p.rect(2, 4, 2, 55, POST[0]); p.rect(7, 4, 1, 55, POST[2]); p.rect(1, 1, 8, 3, POST[1]); p.rect(1, 1, 8, 1, POST[0]); p.rect(1, 56, 8, 3, POST[2]); for (let y = 12; y < 54; y += 13) p.set(5, y, POST[3]); }));
  def("yard_porchRailing", { cat: "world/porch", label: "Porch railing, one length", group: "The porch", rots: ROTS4, mirrorEW: true, mount: "floor", note: "new (piece of the porch)" },
    (st, style, rot) => { const side = rot === "E" || rot === "W";
      return spr(style, side ? 10 : 30, side ? 46 : 24, side ? 5 : 15, side ? 44 : 23, (p) => {
        if (!side) { if (rot === "N") { p.rect(1, 4, 28, 3, PLANK[1]); p.rect(1, 4, 28, 1, PLANK[0]); } for (let x = 3; x < 28; x += 4) { p.rect(x, 7, 2, 14, POST[1]); p.set(x, 7, POST[0]); p.ell(x + 1, 13, 1.4, 1.6, sh3(POST)); } p.rect(1, 20, 28, 2, PLANK[2]); if (rot !== "N") { p.rect(1, 4, 28, 3, PLANK[1]); p.rect(1, 4, 28, 1, PLANK[0]); p.rect(1, 6, 28, 1, PLANK[2]); } }
        else { for (let i = 0; i < 6; i++) { const y = 24 + i * 4; p.rect(4, y - 14, 2, 14, POST[1]); p.set(4, y - 14, POST[0]); } p.line(5, 6, 5, 30, PLANK[1]); p.rect(4, 6, 2, 26, PLANK[1]); p.rect(4, 6, 1, 26, PLANK[0]); }
      }); });
  def("yard_porchSteps", { cat: "world/porch", label: "Porch steps (two)", group: "The porch", mount: "floor", foot: { w: 24, d: 12 }, note: "new (piece of the porch)" },
    (st, style) => spr(style, 28, 14, 14, 13, (p) => { for (const [y, z, d] of [[7, 3.4, 6], [12, 1.7, 6]]) { p.rect(2, y - z - d + 3, 24, d - 2, PLANK[0]); p.rect(2, y - z + 1, 24, Math.max(1, R(z)), PLANK[2]); p.rect(2, y - z - d + 3, 24, 1, "#ecc898"); for (let x = 6; x < 26; x += 7) p.set(x, y - z - 1, PLANK[3]); } p.rect(1, 1, 1, 12, POST[2]); p.rect(26, 1, 1, 12, POST[2]); }));

  // ---------------------------------------------------------------------------------------------- puddles and dug holes
  // a puddle after the storm (aftermath.js: lobed, the sky in it, a wet dark edge, two drifting glints, rings when stepped
  // in) at the day's sky; a dug hole (treasure.js holeArt: the churned rim, the hole and its deep part, the heap of dirt
  // beside it) at each of its 6 sizes, full of rainwater, or with a worm saying hello
  function puddle(style, st) {
    const k = KZ[style], big = st !== "small", rx = (big ? 18 : 11) * k, ry = rx * 0.42;
    const lobes = big ? [[0, 0, rx, ry], [R(rx * 0.55), R(ry * 0.3), rx * 0.55, ry * 0.7], [-R(rx * 0.5), -R(ry * 0.25), rx * 0.5, ry * 0.6]] : [[0, 0, rx, ry], [R(rx * 0.45), R(ry * 0.2), rx * 0.5, ry * 0.6]];
    const W = Math.ceil(rx * 3.4) + 6, H = Math.ceil(ry * 3) + 6, cx = R(W / 2), cy = R(H / 2);
    return raw(W, H, cx, cy, (px, g) => {
      const rows = []; let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9;
      for (let y = -Math.ceil(ry * 2); y <= Math.ceil(ry * 2); y++) { let a = 1e9, b = -1e9; for (const [lx, ly, lrx, lry] of lobes) { const q = (y + 0.5 - ly) / lry; if (abs(q) >= 1) continue; const hw = lrx * Math.sqrt(1 - q * q); a = Math.min(a, lx - hw); b = Math.max(b, lx + hw); } if (b - a < 1) continue; rows.push([y, R(a), R(b)]); y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, R(a)); x1 = Math.max(x1, R(b)); }
      for (const r of rows) px(cx + r[1] - 1, cy + r[0] + 1, r[2] - r[1] + 2, 1, "rgba(36,44,26,0.26)");
      for (const r of rows) { const tt = (r[0] - y0) / Math.max(1, y1 - y0); px(cx + r[1], cy + r[0], r[2] - r[1], 1, tt < 0.3 ? "#cfe8f6" : "#8cc4e8"); }
      for (const r of rows) px(cx + r[1], cy + r[0], r[2] - r[1], 1, "rgba(90,140,190,0.3)");
      const gl = Math.max(2, R(4 * k)), hh = y1 - y0 + 1;
      if (st === "ripple") { const rr = 6 * k; for (let i = 0; i < 16; i++) { const an = i / 16 * PI * 2; px(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr * 0.42, 1, 1, "rgba(255,255,255,0.75)"); } }
      px(cx + x0 + R((x1 - x0) * 0.3), cy + y0 + R(hh * 0.32), gl, 1, "#ffffff"); px(cx + x0 + R((x1 - x0) * 0.6), cy + y0 + R(hh * 0.66), Math.max(1, gl - 1), 1, "#ffffff");
    });
  }
  def("yard_puddle", { cat: "world/ground", label: "Puddle (after the storm)", group: "On the ground", states: ["big", "small", "ripple"], mount: "floor", note: "in the game it holds the live sky and mirrors whoever passes" }, (st, style) => puddle(style, st));
  function holeArt(step, k) {
    const sz = step / 6, rx = (3 + 5 * sz) * k, ry = Math.max(1.2, rx * 0.45), mx = (2 + 4 * sz) * k, my = Math.max(1, mx * 0.5);
    const W = Math.ceil(rx * 2 + mx * 2 + 6 * k + 4), H = Math.ceil(Math.max(ry, my * 2) * 2 + 6), [c, g] = cv(W, H);
    const cx = R(rx + 2), cy = R(H / 2);
    const ell = (x0, y0, a, b, colr) => { g.fillStyle = colr; for (let y = Math.floor(-b); y <= Math.ceil(b); y++) { const w = R(a * Math.sqrt(Math.max(0, 1 - (y / b) ** 2))); if (w > 0) g.fillRect(R(x0 - w), R(y0 + y), w * 2, 1); } };
    ell(cx, cy, rx + 1, ry + 0.8, "#8e6640"); ell(cx, cy, rx, ry, "#5a3c24"); ell(cx, cy + Math.max(0.5, ry * 0.25), rx * 0.78, ry * 0.7, "#3a2616");
    const hx = cx + rx + mx * 0.6 + 1, hy = cy - 1;
    if (sz > 0.05) { ell(hx, hy, mx, my, "#8e6640"); ell(hx - mx * 0.15, hy - my * 0.35, mx * 0.7, my * 0.6, "#b48a5c"); g.fillStyle = "#d0aa78"; g.fillRect(R(hx - mx * 0.3), R(hy - my * 0.6), 1, 1); }
    return { c, g, cx, cy, rx, ry };
  }
  def("yard_hole", { cat: "world/ground", label: "Dug hole (and its heap of dirt)", group: "On the ground", states: ["s1", "s2", "s3", "s4", "s5", "s6", "water", "worm"], mount: "floor", note: "s1…s6: the six scoops; water: full of rain after the storm; worm: one saying hello" },
    (st, style) => {
      const k = KZ[style], step = st.startsWith("s") ? +st.slice(1) : 4, a = holeArt(step, k), g = a.g;
      if (st === "water") { const lx = Math.max(2, R((5 + 7 * 0.66) * k * 0.8)), ly = Math.max(1.5, R(lx * 0.45 * 2) / 2); for (let y = Math.floor(-ly); y <= Math.ceil(ly); y++) { const q = (y + 0.5) / ly; if (abs(q) >= 1) continue; const hw = R(lx * Math.sqrt(1 - q * q)); if (hw < 1) continue; g.fillStyle = "#6a4a2e"; g.fillRect(a.cx - hw - 1, a.cy + y, hw * 2 + 2, 1); g.fillStyle = y < -ly * 0.3 ? "#cfe8f6" : "#8cc4e8"; g.fillRect(a.cx - hw, a.cy + y, hw * 2, 1); } g.fillStyle = "#ffffff"; g.fillRect(a.cx - 1, a.cy - 1, Math.max(1, R(3 * k)), 1); }
      if (st === "worm") { const X = a.cx, Y = a.cy, u = Math.max(1, R(k * 1.6)); g.fillStyle = "#e88a9a"; g.fillRect(X - u, Y - u * 3, u, u * 3); g.fillRect(X, Y - u * 4, u, u); g.fillStyle = "#1d1630"; g.fillRect(X, Y - u * 4, Math.max(1, R(u / 2)), Math.max(1, R(u / 2))); }
      return trimmed({ c: a.c, ax: a.cx, ay: a.cy });
    });

  // ================================================================================================ ITEMS
  // ---- the existing items: what the game draws for them (the ground sprite of each style, the satchel icon), "held" = the
  // ground sprite as held.js puts it in his hand (its middle at his fist; a weapon or the shovel stood up, the grip low)
  const P = () => root.Pip;
  const INV = () => V.Inventory;
  const baseOf = (k) => INV()?.ITEMS?.[k]?.base ?? INV()?.baseOf?.(k) ?? String(k).split("~")[0];
  const keyOf = (kind) => { const b = baseOf(kind), o = { kind: b }; if (b !== kind) o.variant = kind; return P()?.Props?.key?.(o) ?? kind; };
  function ground3(kind) { const Pr = P()?.Props; if (!Pr) return null; const sp = Pr.sprite(keyOf(kind)) ?? Pr.sprite(kind); return fromPx(sp); }
  function ground2(kind) {
    const D = V.Codex2D; if (!D) return null;
    let s = null;
    if (kind === "club" && D.club) { const c = D.club(); s = { c, w: c.width, h: c.height }; }
    else s = D.small(keyOf(kind)) ?? D.small(kind) ?? D.small(baseOf(kind));
    return s?.c ? { c: copyC({ c: s.c }).c, ax: R(s.c.width / 2), ay: s.c.height - 1 } : null;
  }
  // the satchel icons are data URLs: decoded once into a canvas of the right size (read from the PNG header) that fills
  // in when the image has loaded (WL.whenIcons() waits for them)
  const iconC = new Map(); let pend = 0; const waiters = [];
  const settle = () => { if (pend > 0) return; while (waiters.length) waiters.shift()(); };
  WL.whenIcons = () => new Promise((ok) => { waiters.push(ok); settle(); });
  function pngSize(url) { try { const b = root.atob(url.slice(url.indexOf(",") + 1).slice(0, 44)), n = (i) => (b.charCodeAt(i) << 24 | b.charCodeAt(i + 1) << 16 | b.charCodeAt(i + 2) << 8 | b.charCodeAt(i + 3)) >>> 0; return [n(16), n(20)]; } catch { return null; } }
  function iconOf(kind) {
    if (iconC.has(kind)) return iconC.get(kind);
    const N = NEW_BY_KIND[kind]; if (N) { const s = newIcon(N); iconC.set(kind, s); return s; }
    let url = ""; try { const I2 = INV(); url = I2?.iconURL?.(kind) || (String(kind).includes("~") ? I2?.iconURL?.(baseOf(kind)) : "") || ""; } catch { url = ""; }
    if (!url) { iconC.set(kind, null); return null; }
    const dim = pngSize(url) ?? [12, 12], [c, g] = cv(dim[0], dim[1]);
    const im = new root.Image(); pend++;
    im.onload = () => { g.drawImage(im, 0, 0); pend--; settle(); }; im.onerror = () => { pend--; settle(); };
    im.src = url;
    const s = { c, ax: R(c.width / 2), ay: c.height - 1 }; iconC.set(kind, s); return s;
  }
  const UPRIGHT = new Set(["club", "sword", "shovel", "arrow", "stick", "needles"]);
  function heldOf(style, kind) {
    const s = style === "3d" ? ground3(kind) : ground2(kind); if (!s) return null;
    if (UPRIGHT.has(baseOf(kind))) { const t = turn(s, -1); return Object.assign(t, { ax: R(t.c.width / 2), ay: R(t.c.height * 0.72) }); }
    return { c: s.c, ax: R(s.c.width / 2), ay: R(s.c.height / 2) - (style === "3d" ? 1 : 0) };
  }
  function catOf(kind) {
    const d = INV()?.ITEMS?.[kind] ?? {}, b = baseOf(kind);
    if (d.weapon) return "item/weapon";
    if (d.food) return "item/food";
    if (d.yarn || V.YarnBall?.is?.(kind) || /yarn/i.test(kind)) return "item/yarn";
    if (d.wear || V.Wardrobe?.ITEMS?.[b]) return V.Knit?.parse?.(kind) || V.Knit?.GARMENTS?.[b] ? "item/knit" : "item/wear";
    if (d.basket) return "item/gift";
    if (/map|letter|page/.test(b)) return "item/paper";
    if (/gold|pendant|pipeBriar/.test(b)) return "item/treasure";
    if (/shovel|needles/.test(b)) return "item/tool";
    return "item/thing";
  }
  const EXIST = new Set();
  function registerExisting(kind, name, style) {
    const nm = "item_" + kind;
    if (DEFS[nm] && !DEFS[nm].existing) return;
    DEFS[nm] = { existing: true, meta: { cat: catOf(kind), label: name ?? kind, kind, states: ["ground", "icon", "held"], rots: ["S"], era: "1890s", world: false, mount: "floor", caps: CAPS },
      painter: (st, sty) => (st === "icon" ? iconOf(kind) : st === "held" ? heldOf(sty, kind) : sty === "3d" ? ground3(kind) : ground2(kind)) };
    if (style) I.register(style, nm, DEFS[nm].painter, DEFS[nm].meta);
    EXIST.add(kind);
  }
  // every kind the game has: the item table (incl. Mom's basket knits, the treasure, the gifts), the wardrobe's pieces as
  // things (+ every knitted colour variant, Village.Knit.all()), every yarn of the catalogue (Village.YarnBall)
  function existingKinds() {
    const out = new Map(), IT = INV()?.ITEMS ?? {};
    for (const [k, d] of Object.entries(IT)) if (!NEW_BY_KIND[k]) out.set(k, d?.name ?? k);
    for (const [k, w] of Object.entries(V.Wardrobe?.ITEMS ?? {})) if (!out.has(k) && !String(k).includes("~")) out.set(k, w?.name ?? k);
    for (const k of V.Knit?.all?.() ?? []) if (!out.has(k)) out.set(k, V.Knit.name?.(k) ?? k);
    for (const [k, y] of Object.entries(V.YarnCatalogue?.YARNS ?? {})) if (!out.has(k)) out.set(k, y?.name ?? k);
    return out;
  }

  // ---- the NEW items: books, papers, candles and lights, writing things, food (painted here; real items in the game)
  const PAPER = ["#fffaf0", "#f4ecd4", "#d8ccae", "#a8987a"], INKC = "#4a4a6a", LINE = "#9aa0b8";
  const BIND = {
    leather: { R: ["#c0885a", "#94603c", "#6a4026", "#442818"], deco: (p, x, y, w, h) => { p.rect(x + 2, y + 1, w - 3, 1, "#e0aa4a"); p.rect(x + 2, y + h - 2, w - 3, 1, "#e0aa4a"); p.rect(x + 3, y + 3, w - 5, h - 6, null); } },
    cloth: { R: ["#8cc084", "#5e9a5e", "#437444", "#2c4e30"], deco: (p, x, y, w, h) => { p.rect(x + R(w * 0.35), y + R(h * 0.3), Math.max(2, R(w * 0.5)), Math.max(2, R(h * 0.3)), "#f2e6c4"); p.rect(x + R(w * 0.4), y + R(h * 0.4), Math.max(1, R(w * 0.35)), 1, "#8a7a5a"); } },
    bible: { R: ["#5e5468", "#3e3448", "#2a2232", "#18121e"], edge: "#e8b850", deco: (p, x, y, w, h) => { const cx = x + R(w / 2) + 1, cy = y + R(h / 2); p.rect(cx, cy - R(h * 0.3), 1, Math.max(2, R(h * 0.6)), "#e8b850"); p.rect(cx - R(w * 0.18), cy - R(h * 0.12), Math.max(2, R(w * 0.36)) + 1, 1, "#e8b850"); } },
    almanac: { R: ["#f6dc8c", "#e0b85a", "#b08a3e", "#76582a"], deco: (p, x, y, w, h) => { p.rect(x + 2, y + 1, w - 3, Math.max(1, R(h * 0.22)), "#c84a4a"); p.ell(x + w / 2 + 1, y + h * 0.62, Math.max(1, w * 0.16), Math.max(1, h * 0.14), "#e88a2a"); } },
    storybook: { R: ["#f08a7a", "#cc5a52", "#963a3a", "#622228"], deco: (p, x, y, w, h) => { p.ell(x + w / 2 + 1, y + h * 0.5, Math.max(1.4, w * 0.28), Math.max(1.2, h * 0.24), (dx, dy) => (dy > 0.2 ? "#86c056" : "#cfe8f6")); p.set(x + w / 2 + 1, y + R(h * 0.2), "#ffe070"); } },
  };
  // a book lying closed (cover up, the page block's edge at the front and the right)
  function bookFlat(p, x, y, b, w = 11, d = 5) {
    const B = BIND[b];
    p.rect(x, y + d, w, 1, B.R[2]); p.rect(x + 1, y + d - 1, w - 1, 1, B.edge ?? PAPER[1]); for (let i = x + 2; i < x + w; i += 2) p.set(i, y + d - 1, B.edge ? "#c89830" : PAPER[2]);
    p.rect(x, y, w, d - 1, B.R[1]); p.rect(x, y, w, 1, B.R[0]); p.rect(x, y, 2, d - 1, B.R[2]); p.set(x, y, B.R[1]); p.rect(x + w - 1, y + 1, 1, d - 2, B.R[2]);
    if (b === "bible") p.set(x + R(w / 2) + 1, y + 1, "#e8b850"), p.rect(x + R(w / 2) - 1, y + 2, 4, 1, "#e8b850");
    else if (b === "almanac") p.rect(x + 3, y + 1, w - 5, 1, "#c84a4a");
    else if (b === "storybook") p.set(x + R(w / 2) + 1, y + 2, "#ffe070");
    else if (b === "cloth") p.rect(x + 4, y + 1, 4, 2, "#f2e6c4");
    else p.rect(x + 3, y + 1, w - 5, 1, "#e0aa4a");
  }
  // a book standing, its cover to us (held up; the satchel icon): the spine on the left with its bands, the pages' edge
  function bookUp(p, x, y, b, w = 9, h = 12) {
    const B = BIND[b];
    p.rect(x + w - 1, y + 1, 1, h - 2, B.edge ?? PAPER[1]);
    p.rect(x, y, w - 1, h, B.R[1]); p.rect(x, y, w - 1, 1, B.R[0]); p.rect(x + 2, y + 1, 1, h - 2, B.R[0]); p.rect(x, y, 2, h, B.R[2]); p.rect(x, y + h - 1, w - 1, 1, B.R[2]);
    for (const yy of [y + 2, y + h - 3]) p.rect(x, yy, 2, 1, "#e0aa4a");
    B.deco(p, x + 1, y, w - 2, h);
  }
  function bookOpen(p, x, y, b) {
    const B = BIND[b];
    p.rect(x, y + 6, 17, 1, B.R[2]); p.rect(x, y + 5, 17, 1, B.R[1]);
    p.rect(x + 1, y + 4, 15, 1, PAPER[2]);
    p.poly([[x + 1, y + 1], [x + 8, y + 2], [x + 8, y + 5], [x + 1, y + 4.6]], PAPER[0]);
    p.poly([[x + 8.5, y + 2], [x + 16, y + 1], [x + 16, y + 4.6], [x + 8.5, y + 5]], PAPER[1]);
    p.rect(x + 8, y + 2, 1, 3, PAPER[3]);
    for (let r = 0; r < 2; r++) { p.rect(x + 2, y + 2.4 + r * 1.2, 5, 1, r ? LINE : INKC); p.rect(x + 10, y + 2.4 + r * 1.2, 5, 1, LINE); }
    if (b === "storybook") p.ell(x + 12.5, y + 3, 1.6, 0.9, "#86c056");
    if (b === "bible") { p.rect(x + 8, y + 5, 1, 3, "#c84a4a"); }   // (the ribbon marker)
  }
  const BOOKS = [["bookLeather", "leather", "Leather-bound book", "An old book in worn brown leather. Smells like GrandPip's room.", ["mage"]], ["bookCloth", "cloth", "Cloth-bound book", "A green cloth book with a paper label.", ["mage", "bard"]],
    ["familyBible", "bible", "The family Bible", "Heavy and old, gilt-edged, with everyone's names written in the front.", ["cleric"]], ["almanac", "almanac", "Farmer's almanac", "Weather, moons and planting days for the whole year.", ["ranger"]],
    ["storybook", "storybook", "Storybook", "Dragons, knights and a brave little goose. Pip's favourite.", ["bard"]]];
  const NEW = [];   // { kind, name, cat, states, paint(state, style) → sprite, def: inventory fields, held?, icon? }
  const NEW_BY_KIND = {};
  function addNew(o) { NEW.push(o); NEW_BY_KIND[o.kind] = o; }
  for (const [kind, b, name, hint, cls] of BOOKS) addNew({ kind, name, cat: "item/book", states: ["ground", "icon", "held", "open", "stack"],
    paint(st, style) {
      if (st === "held" || st === "icon") return spr(style, 10, 13, 5, 7, (p) => bookUp(p, 0, 0, b));
      if (st === "open") return spr(style, 18, 8, 9, 7, (p) => bookOpen(p, 0, 0, b));
      if (st === "stack") return spr(style, 15, 15, 7, 14, (p) => { bookFlat(p, 0, 9, b === "leather" ? "cloth" : "leather", 14, 5); bookFlat(p, 2, 5, b === "almanac" ? "storybook" : "almanac", 11, 4.6); bookFlat(p, 1, 0.6, b, 12, 4.8); });
      return spr(style, 13, 7, 6, 6, (p) => bookFlat(p, 0, 0.5, b, 12, 5.4));
    },
    def: { name, stack: 5, lines: b === "bible" ? ["Grandma's handwriting is in the front…", "We read it on Sundays."] : b === "almanac" ? ["Full moon Thursday. Plant the beans!", "It says rain. GrandPip's knee says rain too."] : b === "storybook" ? ["Once upon a time…", "The goose wins. She always wins!"] : ["So many words…", "Some of these words are REALLY long."], hint, rarity: b === "bible" ? "rare" : "common", value: b === "bible" ? 0 : b === "leather" ? 6 : 3, slot: null, stats: null, classAffinity: cls, abilities: [] } });
  // papers
  const PARCH = ["#fbf0d0", "#ecd8a8", "#c8b07a", "#8a7448"], NEWS = ["#f2eee2", "#e2dccb", "#c2baa4", "#8e8672"], ENV = ["#fff4dc", "#f2e2c0", "#d8c49c", "#a8946e"], WAX = ["#ff8a8a", "#d04040", "#902828"];
  function sheetUp(p, x, y, w, h, PP, rows) { p.rect(x, y, w, h, PP[1]); p.rect(x, y, w, 1, PP[0]); p.rect(x, y, 1, h, PP[0]); p.rect(x + w - 1, y + 1, 1, h - 1, PP[2]); p.rect(x + 1, y + h - 1, w - 1, 1, PP[2]); let last = -9; rows?.forEach(([yy, x0, x1, c]) => { const cell = p.fk(y + yy); if (p.two && cell - last < 2) return; last = cell; p.rect(x + x0, y + yy, x1 - x0, 1, c); }); }   // (2D: a blank row between the written ones, or they run together)
  addNew({ kind: "paperSheet", name: "Sheet of paper", cat: "item/paper", states: ["ground", "icon", "held"], paint(st, style) {
    if (st !== "ground") return spr(style, 9, 11, 4, 6, (p) => sheetUp(p, 0, 0, 8, 10, PAPER, [[2, 1, 7, LINE], [4, 1, 7, LINE], [6, 1, 6, LINE], [8, 1, 5, LINE]]));
    return spr(style, 13, 7, 6, 6, (p) => { p.poly([[0.5, 1.5], [11, 0.5], [12, 6], [1, 6.5]], PAPER[1]); p.line(1, 1.5, 10.5, 0.6, PAPER[0]); for (const yy of [2.6, 4]) p.line(2.5, yy + 0.6, 9.5, yy, LINE); p.poly([[9.5, 6.2], [12, 6], [11.6, 4.2]], PAPER[2]); }); },
    def: { name: "Sheet of paper", stack: 20, lines: ["Blank. I could draw on it!", "Paper! Don't let it blow away."], hint: "A clean sheet of writing paper.", rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "paperLetter", name: "A letter", cat: "item/paper", states: ["ground", "icon", "held"], paint(st, style) {
    if (st === "held") return spr(style, 10, 13, 5, 7, (p) => sheetUp(p, 0, 0, 9, 12, PAPER, [[2, 1, 4, INKC], [4, 1, 8, INKC], [5.5, 1, 7, INKC], [7, 1, 8, INKC], [8.5, 1, 6, INKC], [10, 4, 8, "#7a3a8a"]]));
    return spr(style, 12, 8, 6, 7, (p) => { sheetUp(p, 0, 0, 11, 7, PAPER, [[1, 1, 7, INKC], [2.5, 1, 9, INKC]]); p.rect(1, 3.6, 9, 1, PAPER[2]); p.rect(1, 5.2, 9, 1, PAPER[3]); }); },
    def: { name: "A letter", stack: 5, lines: ["\"Dear Pip…\" Ooh!", "It's from Aunt Hattie in Kansas!"], hint: "A folded letter in neat handwriting.", rarity: "common", value: 0, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "envelope", name: "Envelope", cat: "item/paper", states: ["ground", "icon", "held"], paint(st, style) {
    const draw = (p) => { slab(p, 0, 0, 12, 8, ENV); p.line(1, 1, 6, 4.6, ENV[3]); p.line(11, 1, 6.5, 4.6, ENV[3]); p.ell(6.2, 4.6, 1.7, 1.5, sh3(WAX)); p.set(5.6, 4, "#ffd0d0"); if (st !== "ground") { p.rect(9, 1.6, 2, 2, "#6a8ac8"); p.set(9, 1.6, "#c84a4a"); } };
    return spr(style, 13, 9, 6, st === "ground" ? 8 : 5, draw); },
    def: { name: "Envelope", stack: 10, lines: ["Sealed with red wax.", "Who's it for?"], hint: "An envelope closed with a red wax seal.", rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "scroll", name: "Scroll", cat: "item/paper", states: ["ground", "icon", "held", "open"], paint(st, style) {
    if (st === "held" || st === "open") return spr(style, 12, 15, 6, 8, (p) => { sheetUp(p, 1, 2, 10, 11, PARCH, [[2.5, 2, 8, INKC], [4.5, 2, 9, INKC], [6.5, 2, 7, INKC], [8.5, 2, 9, INKC]]); for (const yy of [0, 12.5]) { p.rect(0, yy, 12, 2, PARCH[2]); p.rect(0, yy, 12, 1, PARCH[1]); p.set(0, yy + 1, PARCH[3]); p.set(11, yy + 1, PARCH[3]); } p.rect(10, 13, 1, 2, WAX[1]); });
    return spr(style, 15, 6, 7, 5, (p) => { p.rect(1, 1, 13, 4, PARCH[1]); p.rect(1, 1, 13, 1, PARCH[0]); p.rect(1, 4, 13, 1, PARCH[2]); p.ell(1.5, 3, 1, 2, PARCH[3]); p.ell(13.6, 3, 1, 2, (dx) => (dx < 0 ? PARCH[2] : PARCH[1])); p.rect(7, 1, 1, 4, WAX[1]); p.set(6, 5, WAX[1]); p.set(8, 5.5, WAX[2]); }); },
    def: { name: "Scroll", stack: 5, lines: ["Rolled up tight, tied with a red ribbon.", "It feels important."], hint: "A rolled parchment, tied with a ribbon. Use it to unroll it.", rarity: "uncommon", value: 3, slot: null, stats: null, classAffinity: ["mage"], abilities: [] } });
  addNew({ kind: "newspaper", name: "Newspaper", cat: "item/paper", states: ["ground", "icon", "held", "open"], paint(st, style) {
    const cols = (p, x, y, w, h) => { p.rect(x + 1, y + 1, w - 2, 1, "#2a2a2a"); for (let c = 0; c < 3; c++) for (let r = y + 3; r < y + h - 1; r += p.two ? 3.4 : 1.5) if (!(c === 1 && r < y + 6)) p.rect(x + 1 + c * ((w - 2) / 3), r, Math.max(1, (w - 2) / 3 - 1), 1, r % 3 < 1.5 ? NEWS[2] : NEWS[3]); p.rect(x + 1 + (w - 2) / 3, y + 3, (w - 2) / 3 - 1, 3, "#9a9488"); };
    if (st === "held" || st === "open") return spr(style, 14, 14, 7, 8, (p) => { slab(p, 0, 0, 13, 13, NEWS); cols(p, 0, 0, 13, 13); p.rect(6, 1, 1, 12, NEWS[2]); });
    return spr(style, 13, 8, 6, 7, (p) => { slab(p, 0, 0, 12, 7, NEWS); cols(p, 0, 0, 12, 7); p.rect(0, 6, 12, 1, NEWS[3]); }); },
    def: { name: "Newspaper", stack: 5, lines: ["The Prairie Gazette! Corn prices, a church social…", "\"STRANGE LIGHTS SEEN OVER GREYSPINE.\" Hmm."], hint: "This week's Prairie Gazette.", rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "paperMap", name: "County map", cat: "item/paper", states: ["ground", "icon", "held", "open"], paint(st, style) {
    const land = (p, x, y, w, h) => { slab(p, x, y, w, h, PARCH); p.ell(x + w * 0.3, y + h * 0.4, w * 0.18, h * 0.22, "#a8c88a"); p.ell(x + w * 0.72, y + h * 0.65, w * 0.16, h * 0.18, "#a8c88a"); p.line(x + 1, y + h * 0.7, x + w - 2, y + h * 0.3, "#6a9ad8"); for (let i = 1; i < w - 1; i += 2) p.set(x + i, y + h * 0.5 + sin(i) * 0.6, "#c84a4a"); };
    if (st === "held" || st === "open") return spr(style, 15, 12, 7, 6, (p) => { land(p, 0, 0, 14, 11); for (const xx of [4.6, 9.3]) p.rect(xx, 1, 1, 9, PARCH[2]); p.rect(1, 5.5, 12, 1, PARCH[2]); p.ell(12, 2, 1.2, 1.2, "#4a4a6a"); });
    return spr(style, 11, 9, 5, 8, (p) => { land(p, 0, 0, 10, 8); p.rect(5, 1, 1, 7, PARCH[3]); p.rect(0, 7, 10, 1, PARCH[3]); }); },
    def: { name: "County map", stack: 5, lines: ["Here's us! And there's town.", "Highmere isn't even on it. It's that far."], hint: "A folded map of the county: the farm, the road, the creek, the town.", rarity: "uncommon", value: 4, slot: null, stats: null, classAffinity: ["ranger"], abilities: [] } });
  // candles and lights (flames drawn over the ink, like the game's)
  const WAXC = ["#fffbea", "#f2e8cc", "#d8c8a0", "#a8946e"], BRASS = ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"], TIN = ["#e4e8f0", "#a8aebc", "#7c8296", "#4c5062"];
  const flame = (p, x, y, big) => { p.rect(x - 1, y - (big ? 4 : 3), 3, big ? 4 : 3, "#ff9a30"); p.rect(x, y - (big ? 4 : 3), 1, big ? 3 : 2, "#ffe080"); p.set(x, y - (big ? 5 : 4), "#ffd24a"); p.set(x, y - 1, "#fff6c0"); };
  const lightStates = ["ground", "icon", "held", "lit", "out"];
  function taper(p, x, yTop, h, lit) { p.rect(x, yTop, 3, h, WAXC[1]); p.rect(x, yTop, 1, h, WAXC[0]); p.rect(x + 2, yTop, 1, h, WAXC[2]); p.rect(x, yTop, 3, 1, WAXC[0]); p.set(x + 1, yTop - 1, "#3a3030"); if (lit) p.set(x + 2, yTop + 1, WAXC[0]); }
  addNew({ kind: "candleTaper", name: "Taper candle", cat: "item/light", states: lightStates, paint(st, style) {
    if (st === "ground") return spr(style, 13, 5, 6, 4, (p) => { p.rect(1, 1, 10, 3, WAXC[1]); p.rect(1, 1, 10, 1, WAXC[0]); p.rect(1, 3, 10, 1, WAXC[2]); p.set(11, 2, "#3a3030"); p.set(1, 2, WAXC[2]); });
    const lit = st !== "out";
    const ic = st === "icon";   // (the satchel's picture: a shorter candle, so it fits the slot)
    const s = spr(style, 7, 21, 3, st === "held" ? 13 : 20, (p) => { p.ell(3.5, 19.5, 3, 1.2, sh3(WAXC)); taper(p, 2, ic ? 10 : 5, ic ? 9 : 14, lit); }, { after: lit ? (p) => flame(p, 3, ic ? 9 : 4) : null });
    return ic ? trimmed(s) : s; },
    def: { name: "Taper candle", stack: 10, lines: ["A nice tall candle.", "For when the lamp oil runs low."], hint: "A tall beeswax taper.", rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "candleStub", name: "Candle stub", cat: "item/light", states: lightStates, paint(st, style) {
    const lit = st === "lit" || st === "held" || st === "icon";
    return spr(style, 8, 12, 4, st === "held" ? 8 : 11, (p) => { p.ell(4, 10.5, 3.4, 1.3, sh3(WAXC)); p.rect(2, 5, 4, 5, WAXC[1]); p.rect(2, 5, 1, 5, WAXC[0]); p.rect(5, 5, 1, 5, WAXC[2]); p.rect(2, 5, 4, 1, WAXC[0]); p.set(5, 7, WAXC[0]); p.set(5, 8, WAXC[0]); p.set(1, 9, WAXC[1]); p.set(4, 4, "#3a3030"); }, { after: lit ? (p) => flame(p, 4, 4) : null }); },
    def: { name: "Candle stub", stack: 10, lines: ["Just a little bit left.", "Good for one more bedtime story."], hint: "A short, melted-down candle.", rarity: "common", value: 0, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "candleHolder", name: "Chamberstick", cat: "item/light", states: lightStates, paint(st, style) {
    const lit = st !== "out" && st !== "ground";
    const s = spr(style, 15, 19, 7, st === "held" ? 16 : 18, (p) => {
      p.ell(13, 15, 2, 2, (dx, dy, d) => (d > 0.35 ? BRASS[2] : null));
      p.ell(7, 16, 6.5, 2.2, sh4(BRASS)); p.ell(7, 15.4, 4.6, 1.2, BRASS[0]);
      p.rect(5, 12, 4, 3, BRASS[1]); p.rect(5, 12, 1, 3, BRASS[0]); p.rect(8, 12, 1, 3, BRASS[2]); p.rect(4, 11, 6, 1, BRASS[1]);
      taper(p, 5.5, st === "icon" ? 8 : 4, st === "icon" ? 3 : 7, lit);
    }, { after: lit ? (p) => flame(p, 6.5, st === "icon" ? 7 : 3) : null });
    return st === "icon" ? trimmed(s) : s; },
    def: { name: "Chamberstick", stack: 1, lines: ["Mom's brass candlestick. Careful!", "To light the way up to bed."], hint: "A brass chamberstick with a finger loop and a candle in it.", rarity: "uncommon", value: 5, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "candleLantern", name: "Tin lantern", cat: "item/light", states: lightStates, paint(st, style) {
    const lit = st !== "out" && st !== "ground";
    const s = spr(style, 11, 21, 5, st === "held" ? 1 : 20, (p) => {
      p.ell(5.5, 2.4, 2, 2, (dx, dy, d) => (d > 0.3 ? TIN[2] : null));
      p.poly([[5.5, 3.6], [10, 8], [1, 8]], (x) => (x < 5 ? TIN[0] : TIN[2]));
      const bh = st === "icon" ? 6 : 10;   // (the satchel's picture: a squatter lantern, so it fits the slot)
      p.rect(1.5, 8, 8, bh, TIN[1]); p.rect(1.5, 8, 2, bh, TIN[0]); p.rect(8.5, 8, 1, bh, TIN[2]);
      const st2 = p.two ? 3.4 : 2;   // (2D: holes far enough apart to stay holes)
      for (let y = 9.5; y < 7 + bh; y += st2) for (let x = 3 + ((y | 0) % 2); x < 9; x += st2) p.set(x, y, lit ? (hash(x, y) > 0.5 ? "#ffd27a" : "#ffb040") : TIN[3]);
      p.rect(1, 8 + bh, 9, 2, TIN[2]); p.rect(1, 8 + bh, 9, 1, TIN[1]);
    }); return st === "icon" ? trimmed(s) : s; },
    def: { name: "Tin lantern", stack: 1, lines: ["All the little holes make stars on the walls!", "For the barn at night."], hint: "A punched-tin candle lantern with a ring to carry it by.", rarity: "uncommon", value: 6, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "matches", name: "Box of matches", cat: "item/light", states: ["ground", "icon", "held"], paint(st, style) {
    return spr(style, 12, 8, 6, 7, (p) => { p.rect(6, 1, 5, 5, "#e8c890"); p.rect(6, 1, 5, 1, "#f6e0b0"); for (let y = 2; y < 6; y++) { p.rect(7, y, 3, 1, "#c8a060"); p.set(10, y, "#c84a4a"); } slab(p, 0, 2, 8, 5, ["#9ac0f0", "#6a8ac8", "#4e6aa0", "#36497a"]); p.rect(1, 3, 6, 2, "#f2d870"); p.set(3, 3, "#c84a4a"); p.set(4, 4, "#c84a4a"); p.rect(0, 6, 8, 1, "#6a4026"); }); },
    def: { name: "Box of matches", stack: 5, lines: ["Not a toy. Mom said so. Twice.", "For lighting candles. Carefully."], hint: "Strike-anywhere matches in a paper box.", rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [] } });
  addNew({ kind: "quillInk", name: "Quill and inkpot", cat: "item/tool", states: ["ground", "icon", "held"], paint(st, style) {
    return spr(style, 14, 15, 5, 14, (p) => {
      p.ell(5, 11, 4.4, 3.4, sh4(["#6a7aa0", "#3a4868", "#26304a", "#141a2c"])); p.set(3, 9, "#c8d8f0"); p.set(2, 10, "#a8b8d8");
      p.rect(3.5, 6.6, 3, 2, "#3a4868"); p.rect(3, 6, 4, 1, BRASS[1]); p.set(3, 6, BRASS[0]);
      p.line(5, 7, 12, 0, "#d8deef"); p.line(6, 6, 13, -0.5, "#ffffff"); p.line(7, 6, 12, 1.5, "#d8deef"); p.line(5, 7, 9, 3, "#a8b0cc");
    }); },
    def: { name: "Quill and inkpot", stack: 1, lines: ["A goose feather pen! Scratchy-scratch.", "Don't spill it. DON'T spill it."], hint: "A goose quill and a little pot of ink, for letters and lists.", rarity: "uncommon", value: 4, slot: null, stats: null, classAffinity: ["mage", "bard"], abilities: [] } });
  // food and the larder
  const food = (kind, name, w, h, draw, f, lines, hint, value, eatAs) => addNew({ kind, name, cat: "item/food", states: ["ground", "icon", "held"], eatAs,
    paint(st, style) { return spr(style, w, h, w / 2, st === "held" ? h / 2 : h - 1, draw); },
    def: { name, stack: 10, food: f, lines, hint, rarity: "common", value, slot: null, stats: null, classAffinity: [], abilities: [] } });
  const veg = (kind, name, w, h, draw, lines, hint) => addNew({ kind, name, cat: "item/food", states: ["ground", "icon", "held"], paint(st, style) { return spr(style, w, h, w / 2, st === "held" ? h / 2 : h - 1, draw); },
    def: { name, stack: 20, lines, hint, rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [], ingredient: true } });
  const CRUST = ["#f0c080", "#d0904c", "#9a6430", "#6a4020"];
  food("bread", "Loaf of bread", 14, 9, (p) => { p.ell(7, 5, 6.4, 3.8, sh4(CRUST)); for (const x of [4, 7, 10]) p.line(x - 1, 3, x + 1, 5, "#f6dca8"); p.rect(2, 7, 10, 1, CRUST[3]); }, { anim: "eatFruit", heal: 15, stamina: 20 }, ["Fresh bread! Still warm!", "Mom's bread is the BEST bread."], "A crusty loaf, baked this morning.", 2, "jamBread");
  food("cheese", "Wedge of cheese", 12, 9, (p) => { p.poly([[1, 4], [11, 1.5], [11, 4.5], [1, 7.5]], "#f2d060"); p.poly([[1, 3.6], [11, 1], [11, 2.2], [1, 4.6]], "#fff0a0"); p.rect(10, 1.5, 1, 3.2, "#e0a040"); p.rect(1, 7, 10, 1, "#c8a440"); for (const [x, y] of [[4, 5], [7, 4.2], [8.6, 5.4], [3, 6.4]]) p.set(x, y, "#c8a440"); }, { anim: "eatFruit", heal: 12, stamina: 15 }, ["Cheesy!", "Sharp! Mmm."], "A wedge of Mom's farmhouse cheddar.", 3, "cookie");
  food("jam", "Jar of jam", 9, 12, (p) => { p.rect(1.5, 4, 6, 7, "#c03848"); p.rect(1.5, 4, 1, 7, "#e86070"); p.rect(6.5, 4, 1, 7, "#8a2434"); p.set(2.5, 5, "#ffffff"); p.rect(2.5, 7, 4, 2, "#f2e6c4"); p.rect(1, 1, 7, 3, "#ffffff"); for (let x = 1; x < 8; x += 2) p.set(x, 2, "#d85a5a"); p.set(2, 1, "#d85a5a"); p.set(6, 3, "#d85a5a"); p.rect(1, 3, 7, 1, "#a07a3a"); }, { anim: "eatFruit", heal: 10, sugar: 20 }, ["Strawberry jam!", "Sticky fingers!"], "Mom's strawberry jam, under a gingham cap.", 4, "jamBread");
  food("cookie", "Cookie", 8, 6, (p) => { p.ell(4, 3, 3.6, 2.4, sh4(["#f4cc8c", "#d89c58", "#ac6e34", "#6e4420"])); for (const [x, y] of [[2.6, 2.4], [5, 2], [4, 3.6]]) p.set(x, y, "#5e3a24"); }, { anim: "eatFruit", heal: 5, sugar: 15 }, ["Cookie!", "Crumbs everywhere. Worth it."], "A molasses cookie with chocolate bits.", 1, "cookie");
  food("milk", "Bottle of milk", 7, 13, (p) => { p.rect(1, 5, 5, 7, "#f2f2f8"); p.rect(1, 5, 1, 7, "#ffffff"); p.rect(5, 5, 1, 7, "#d0d4e2"); p.rect(2, 2, 3, 3, "#f2f2f8"); p.set(2, 3, "#ffffff"); p.rect(2, 1, 3, 1, "#6a8ac8"); p.set(2, 1, "#9ab8e8"); p.rect(1, 11, 5, 1, "#c8ccd8"); p.rect(2, 7, 3, 2, "#9ab8e8"); }, { anim: "drink", heal: 8, stamina: 30 }, ["Milk! Good for growing!", "Ahh! Milk mustache!"], "Fresh milk from the neighbours' cow, in a glass bottle.", 2, "milk");
  food("egg", "Boiled egg", 6, 8, (p) => { p.ell(3, 4, 2.6, 3.2, sh4(["#f6dcc0", "#e0b88c", "#b88a5e", "#7a5838"])); }, { anim: "eatFruit", heal: 8, stamina: 10 }, ["A hard-boiled egg. Peel, peel, peel.", "Eggs-cellent!"], "A hard-boiled egg.", 1, "appleSlice");
  food("honey", "Jar of honey", 10, 13, (p) => { p.rect(1.5, 5, 7, 7, "#e8a830"); p.rect(1.5, 5, 1, 7, "#ffd060"); p.rect(7.5, 5, 1, 7, "#b87818"); p.set(2.5, 6, "#fff0b0"); p.rect(1, 4, 8, 1, "#c89a5a"); p.rect(6, 0, 1, 5, "#a87344"); p.ell(6.5, 1, 1.4, 1, "#c08048"); p.rect(2, 11, 6, 1, "#b87818"); }, { anim: "eatFruit", heal: 6, sugar: 20 }, ["Honey! Bzzz!", "Sticky and sweet."], "Golden honey with a wooden dipper.", 5, "jamBread");
  food("appleSlices", "Apple slices", 12, 7, (p) => { for (const [x, y] of [[3, 3.6], [6, 2.6], [9, 3.8]]) { p.ell(x, y, 2.6, 1.8, (dx, dy) => (dy > 0.45 ? "#e2475a" : dx < -0.2 && dy < 0 ? "#fffbe0" : "#fff2c8")); p.set(x, y, "#6a4026"); } }, { anim: "eatFruit", heal: 6, stamina: 20 }, ["Crunch crunch!", "Mom cut them just for me."], "An apple, sliced up by Mom.", 1, "appleSlice");
  food("corn", "Corn on the cob", 13, 8, (p) => { p.ell(6.5, 4, 5, 2.6, (dx, dy, d, x, y) => ((x + y) % 2 ? (dx < -0.3 && dy < 0 ? "#fff8b0" : "#f2cc40") : dy > 0.4 ? "#c89a28" : "#ffe070")); p.poly([[9, 2], [12.5, 0.5], [12, 3.5], [10, 5]], "#86c056"); p.poly([[9.5, 5], [12.6, 6.6], [10, 6.4]], "#5c9a44"); }, { anim: "eatFruit", heal: 10, stamina: 15 }, ["Roasted corn! Butter, butter!", "Typewriter style! Ding!"], "A roasted ear of sweet corn.", 1, null);
  food("carrot", "Carrot", 13, 7, (p) => { p.poly([[1, 3], [9, 1.6], [9, 5], [1, 3.8]], (x, y) => (y < 2.8 ? "#ffb060" : y > 4 ? "#c06020" : "#f08a30")); for (const x of [3.5, 6]) p.set(x, 2.6, "#c06020"); for (let i = 0; i < 4; i++) p.line(9, 3.2, 12.4, 0.6 + i * 1.6, i % 2 ? "#86c056" : "#5c9a44"); }, { anim: "eatFruit", heal: 5, stamina: 15 }, ["Crunchy! Good for seeing in the dark.", "What's up, Doc? …Who's Doc?"], "A fresh carrot from the garden.", 1, null);
  veg("potato", "Potato", 9, 7, (p) => { p.ell(4.5, 3.6, 4, 2.8, sh4(["#e8c890", "#c8a060", "#9a7840", "#6a5028"])); for (const [x, y] of [[3, 3], [6, 4.6], [5.6, 2]]) p.set(x, y, "#8a6a3a"); }, ["A potato. Mom could cook this!", "Lumpy. Spuddy."], "A potato from the garden. Mom can cook with it (not raw!).");
  veg("turnip", "Turnip", 9, 12, (p) => { for (const [x, s] of [[3, -1], [6, 1], [4.6, 0]]) p.line(4.5, 6, x + s * 1.4, 0.5, "#5c9a44"); p.ell(3.4, 2, 1.6, 2.2, sh3(LEAF3)); p.ell(6, 1.8, 1.6, 2.2, sh3(LEAF3)); p.ell(4.5, 8, 3.4, 3, (dx, dy) => (dy < -0.1 ? (dx < -0.2 ? "#d8a0e0" : "#a060b8") : dx < -0.2 ? "#ffffff" : dx > 0.5 ? "#d8d0c8" : "#f0eae2")); p.rect(4.5, 11, 1, 1, "#d8d0c8"); }, ["A turnip! Purple on top.", "Mom puts these in stew."], "A turnip from the garden. Mom can cook with it.");

  // ---- the registry entries for the new items ("item_<kind>"); the icon is the 3D picture for both styles (the satchel is
  // one picture), so it's painted with the 3D pen
  function newIcon(N) { return N.paint("icon", "3d"); }
  for (const N of NEW) def("item_" + N.kind, { cat: N.cat, label: N.name, kind: N.kind, states: N.states, mount: "floor", note: "new item" }, (st, style) => (st === "icon" ? newIcon(N) : N.paint(st, style)));
  WL.NEW = NEW.map((N) => N.kind);
  WL.newItem = (kind) => NEW_BY_KIND[kind] ?? null;
  WL.iconOf = iconOf; WL.kit = { pen, spr, slab, sh3, sh4, trimmed, turn, mirror, hash, INK, KZ };   // (asset wave W4: art3d/items-kit3d.js draws its new items with the same pen)
  // (for viewers that copy the canvases right away, the codex: decode every item's satchel icon first)
  WL.preloadIcons = () => { for (const n of Object.keys(DEFS)) if (n.startsWith("item_")) iconOf(DEFS[n].meta.kind ?? n.slice(5)); return WL.whenIcons(); };

  // ================================================================================================ registration
  const registered = { "3d": false, "2d": false };
  WL.registerStyle = (style) => {
    for (const [k, nm] of existingKinds()) registerExisting(k, nm, null);
    for (const n of Object.keys(DEFS)) I.register(style, n, DEFS[n].painter, DEFS[n].meta);
    registered[style] = true;
  };
  // (things other files add to the item table later: their entries too)
  WL.refresh = () => { for (const [k, nm] of existingKinds()) if (!EXIST.has(k) && !DEFS["item_" + k]) for (const st of ["3d", "2d"]) if (registered[st]) registerExisting(k, nm, st); };

  // ================================================================================================ the game: the new items
  // real satchel things: Village.Inventory.ITEMS (stats standard, tools/treasure-spec.md), picked up from the ground
  // (Pip.Interact.KINDS / NAMES), drawn on the ground in 3D (Pip.Props.sprite), their satchel icons; the 2D ground sprite is
  // art2d/world-lib2d.js (Village.Small2D). Food is eaten with the eat animation the game has for the nearest snack piece.
  (function wireGame() {
    const I2 = INV(), Pr = P()?.Props, IA = P()?.Interact;
    if (!I2?.ITEMS || !Pr || !root.document) return;
    for (const N of NEW) {
      if (I2.ITEMS[N.kind]) continue;
      const d = Object.assign({}, N.def);
      if (d.food) {
        const kind = N.kind, piece = N.eatAs;
        d.use = (g) => {
          const inv = g.inv; if (!inv || g.busyMove?.()) return false;
          const cur = inv.isOpen ? inv.sel : inv.hot, i = inv.slots[cur]?.kind === kind ? cur : inv.slots.findIndex((s) => s?.kind === kind);
          if (i < 0) return false;
          inv.take(i); inv.close?.();
          if (d.food.anim === "drink") {
            const pc = g.pc; pc.drink = { kind: "milk" };
            pc.say?.(d.lines[Math.floor(Math.random() * d.lines.length)], "happy");
            return Boolean(g.doSpecial?.("drink", { force: true, onDone: () => { pc.drink = null; pc.heal?.(d.food.heal); pc.stam = Math.min(pc.stats?.staminaMax ?? 100, (pc.stam ?? 0) + d.food.stamina); } }));
          }
          const r = g.eat(kind, d);
          if (piece) g.pc.eating = piece;   // (the snack piece the eat animation knows: cookie / appleSlice / jamBread)
          return r;
        };
      }
      I2.ITEMS[N.kind] = d;
      if (I2.STACK && I2.STACK[N.kind] == null) I2.STACK[N.kind] = d.stack;
      if (IA?.KINDS && !IA.KINDS[N.kind]) IA.KINDS[N.kind] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true };
      if (IA?.NAMES) IA.NAMES[N.kind] = N.name;
    }
    // the 3D ground sprite (render3d draws world things by Pip.Props.sprite) and the satchel icon
    const own = new Set(NEW.map((N) => N.kind)), g3 = new Map();
    const _sprite = Pr.sprite.bind(Pr);
    Pr.sprite = (kind, state) => {
      if (!own.has(kind)) return _sprite(kind, state);
      if (g3.has(kind)) return g3.get(kind);
      const s = NEW_BY_KIND[kind].paint("ground", "3d"), c = s.c, w = c.width, h = c.height;
      const px = new Uint32Array(c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data.buffer.slice(0));
      const sp = { w, h, px, ax: s.ax, ay: s.ay }; g3.set(kind, sp); return sp;
    };
    const urls = new Map(), _icon = I2.iconURL;
    I2.iconURL = (kind) => {
      if (own.has(kind)) { if (!urls.has(kind)) urls.set(kind, newIcon(NEW_BY_KIND[kind]).c.toDataURL()); return urls.get(kind); }
      // (two gaps filled: the plain cardigan and vest had no satchel icon: the colours they always were, Village.Knit.LEGACY)
      if ((kind === "cardigan" || kind === "vest") && V.Knit?.LEGACY?.[kind]) { const u = _icon(kind); return u || _icon(V.Knit.LEGACY[kind]); }
      return _icon(kind);
    };
    // (the stats standard on the two plain knits and the pattern page that didn't carry it)
    const ST = V.ItemStats?.of;
    for (const k of ["cardigan", "vest", "page"]) { const d = I2.ITEMS[k]; if (!d) continue; const o = ST ? ST(k) : {}; for (const f of ["rarity", "value", "slot", "stats", "classAffinity", "abilities"]) if (d[f] === undefined) d[f] = o[f] ?? (f === "rarity" ? "common" : f === "value" ? (k === "page" ? 0 : 8) : f === "slot" ? (k === "page" ? null : "body") : f === "stats" ? null : []); }
  })();

  // ---- register the 3D style (the 2D style: art2d/world-lib2d.js)
  if (root.document) WL.registerStyle("3d");
  if (WL._later) { const fns = WL._later.splice(0); for (const f of fns) f(); }
})(typeof window !== "undefined" ? window : globalThis);
