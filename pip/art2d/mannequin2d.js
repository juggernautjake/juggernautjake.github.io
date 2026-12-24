// The display dummy in Pip's room (mannequin.js), in the 2D style: the same tailor's dress form as the 3D one (a linen
// torso with seams, a turned wooden pole on a round base, a wooden knob head, stubby arms), drawn on Pip's own 32×32
// front-view grid so every 2D wear overlay (art2d/pip-art.js WEAR2D: hats, scarves, the tunic palettes and textures,
// knitted pants and boots, mittens, capes, Moonsteel, Mom's basket surprises) lands on it exactly where it lands on him.
//   Village.MannequinArt.render2d(slots) → { c, w, h, ax: 16, ay: 29, key }   (slots: slot → wardrobe kind; cached)
// Needs Art2D (render2d loads pip-art.js on its own): until it's there, render2d returns null.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const SLOTS = ["head", "neck", "body", "legs", "hands", "feet", "back", "face", "armor", "waist", "offhand"];   // (the last four: creator C12)
  // linen (a light, b base, c shade, s seam, k the waist tape) and wood (W light, w base, d dark)
  const LIN = { a: "#f8eed6", b: "#e6d4ae", c: "#c4a97e", s: "#ae9068", k: "#d2bc92" }, WOOD = { W: "#dca468", w: "#b07a46", d: "#82542e" };
  const PEASANT = { T: "#c4a36a", t: "#97784a", u: "#7c6140", P: "#8d9b5f", p: "#6d7a45", R: "#e6cb86", K: "#b39150", L: "#6e5c4c", l: "#4f4237", F: "#4b3425", f: "#33231a" };
  // (x0, y0) of each piece on the grid: the same spots as Pip's front view (pip-art drawFront, standing still)
  const STAND = { x: 9, y: 23, rows: ["......Ww......", ".....dWwd.....", "......Ww......", ".....wWWw.....", "..wwWWWWWWww..", ".wwwwwwwwwwwd.", "..dddddddddd.."] };
  const FORM = { x: 12, y: 15, rows: [".bbaabb.", "cbaasbbc", "cbaasbbc", ".cbasbc.", ".ckkkkc.", "cbbasbbc", "cbbbsbbc", ".dddddd."] };
  const KNOB = { x: 11, y: 5, rows: ["....dd....", "..wwwwww..", ".wWWwwwwd.", "wWWwwwwwwd", "wWwwwwwwwd", "wwwwwwwwwd", "wwwwwwwwdd", ".wwwwwwdd.", "..dwwwdd..", "....dd...."] };
  const col = (ch, pal) => pal[ch] ?? LIN[ch] ?? WOOD[ch] ?? null;
  const put = (l, piece, pal = {}) => piece.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const c = r[x] === "." ? null : col(r[x], pal); if (c) l.set(piece.x + x, piece.y + y, c); } });
  // a 2-px limb line, as pip-art's tline
  function line(l, x0, y0, x1, y1, c, cs) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const vert = Math.abs(y1 - y0) >= Math.abs(x1 - x0);
    let dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1, dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1, err = dx + dy;
    for (let n = 0; n < 64; n++) {
      if (vert) { l.set(x0, y0, c); l.set(x0, y0 + 1, c); l.set(x0 + 1, y0, cs); l.set(x0 + 1, y0 + 1, cs); } else { l.set(x0, y0, c); l.set(x0 + 1, y0, c); l.set(x0, y0 + 1, cs); l.set(x0 + 1, y0 + 1, cs); }
      if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  const key = (slots) => SLOTS.filter((s) => slots?.[s]).map((s) => s + "=" + slots[s]).join(",");
  const cache = root.Pip?.LRU ? new root.Pip.LRU("2d.mannequin", 24) : new Map();
  function render2d(slots = {}) {
    const A2 = root.Art2D, Grid = root.Grid, comp = root.comp, outline = root.outline, toCanvas = root.toCanvas;
    if (!A2?.WEAR2D || !Grid || !comp || !outline || !toCanvas || !root.document) return null;
    const k = key(slots); let f = cache.get(k); if (f) return f;
    const WI = V.Wardrobe?.ITEMS ?? {}; let wear = {};
    for (const s of SLOTS) { const id = slots[s] && WI[slots[s]]?.art2d; if (id && A2.WEAR2D[id]) wear[s] = A2.WEAR2D[id]; }
    wear = V.Equip?.mannequin2d?.(slots, wear) ?? wear;   // (pieces from data, and armour over the body: shared/village-equip.js, creator C12)
    const pal = { ...PEASANT }; for (const e of Object.values(wear)) Object.assign(pal, e.pal ?? {});
    const hands = wear.hands?.hands ?? null;
    const g = new Grid(), lay = () => new Grid(); let l;
    // the stand (behind everything)
    l = lay(); put(l, STAND); comp(g, l, false);
    // the legs: knitted pants hang from the form's hips (Pip's leg lines, his trousers' palette); boots below them, or
    // set down on the base on their own
    const feet = Boolean(wear.feet);
    if (wear.legs || feet) {
      l = lay();
      for (const [hx, out] of [[13, -1], [17, 1]]) {
        const ay = 27, ax = hx;
        if (wear.legs) { line(l, hx, 22, hx, 25, pal.L, pal.l); line(l, hx, 25, ax, ay, pal.L, pal.l); }
        if (feet) { const x0 = out < 0 ? ax - 1 : ax; for (let x = 0; x < 3; x++) { l.set(x0 + x, ay + 1, pal.F); l.set(x0 + x, ay + 2, pal.f); } }
      }
      if (wear.legs) for (let x = 13; x < 19; x++) l.set(x, 22, pal.L);
      comp(g, l, true);
    }
    // the torso: Pip's tunic shape in the displayed piece's colours (and its texture), or the bare linen form
    l = lay();
    if (wear.body) { const tp = { T: pal.T, t: pal.t, u: pal.u, P: pal.P, p: pal.p, R: pal.R, K: pal.K, ...(wear.body.pal ? {} : { T: LIN.b, t: LIN.c, u: LIN.c, P: LIN.b, p: LIN.c, R: LIN.a, K: LIN.c }), S: LIN.a, s: LIN.b }; put(l, { x: 12, y: 15, rows: A2.TORSO_FRONT }, tp); wear.body.tex?.(l, "front"); }
    else put(l, FORM);
    comp(g, l, true);
    if (wear.back?.cape) { l = lay(); wear.back.cape(l, "front", 0, 15, 22, 0); root.capeUnder ? root.capeUnder(g, l) : (() => { for (let i = 0; i < l.a.length; i++) if (l.a[i] && !g.a[i]) g.a[i] = l.a[i]; })(); }
    if (wear.neck?.draw) { l = lay(); wear.neck.draw(l, "front", 12, 15, 0); comp(g, l, true); }
    // the arms: stubs; sleeves (a body piece) or mittens fill them out to Pip's arm, hands in wood or the mittens
    l = lay();
    for (const sx of [10, 20]) {
      const sy = 16, hx = sx, hy = sy + 5;
      if (wear.body || hands) {
        line(l, sx, sy, hx, hy, LIN.b, LIN.c);
        if (wear.body) line(l, sx, sy, sx, sy + 2, pal.T, pal.t);
        const H = hands ? [hands.S, hands.S, hands.s, hands.s] : [WOOD.W, WOOD.w, WOOD.w, WOOD.d];
        l.set(hx, hy, H[0]); l.set(hx + 1, hy, H[1]); l.set(hx, hy + 1, H[2]); l.set(hx + 1, hy + 1, H[3]);
        if (hands) { l.set(hx, hy - 1, hands.cuff); l.set(hx + 1, hy - 1, hands.cuff); }
      } else { line(l, sx, sy, sx, sy + 2, LIN.a, LIN.c); l.set(sx, sy + 4, WOOD.w); l.set(sx + 1, sy + 4, WOOD.d); }
    }
    comp(g, l, true);
    // the knob head, and a hat (or the helm) on it
    l = lay(); put(l, KNOB); if (wear.head?.draw) wear.head.draw(l, "front", 11, 6, 0); comp(g, l, true);
    const c = toCanvas(outline(g), false);
    f = { c, w: c.width, h: c.height, ax: 16, ay: 29, key: k };
    cache.set(k, f); if (!cache.max && cache.size > 24) cache.delete(cache.keys().next().value);
    return f;
  }
  V.MannequinArt = Object.assign(V.MannequinArt || {}, { render2d, SLOTS2D: SLOTS });
})(typeof window !== "undefined" ? window : globalThis);
