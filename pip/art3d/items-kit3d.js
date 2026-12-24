// Asset wave W4 (tools/map-editor/PLAN.md P14, P11; CATALOGUE.md B.10 "Game items as placeable assets", B.11 documents):
// the item kit. Every satchel thing becomes a placeable model the W1 way (art3d/remodel3d.js): the game's own pictures —
// the ground sprite (Pip.Props.sprite, render2d's small()), the satchel icon and the held sprite — stay exactly as they
// are, and the registry's item_<kind> entry gains a model on the home library's voxel engine with 8 rotations of every
// placed state (ground, stack, open, hung, lit / out…), re-rendered free scale and recolour by region, both styles.
//
//   Village.ItemKit.model(kind, spec)   an EXISTING item (src "game": its skin is the game's own 3D ground sprite).
//     spec: { w, d (the footprint at S; omitted: from the sprite), shape: "round" | "flat" | "upright" | "plate" (the
//     ready builds, sized from the sprite) or build(S, state, C, K, H), states: extra model-only states ("stack",
//     "open", "hung"), regions: "food" | "tool" | "cloth" | "yarn" | "paper" | "treasure" (how its colours are named),
//     cat, palettes }
//   Village.ItemKit.add(spec)           a NEW item: drawn once with the world library's pen (WL.kit: both styles from one
//     drawing, like art3d/world-lib3d.js's new items), made a real satchel thing (Village.Inventory.ITEMS with the stats
//     standard, Pip.Interact, the 3D ground sprite, the 2D little sprite, the satchel icon), given its model and listed
//     for the dev console's spawn (the registry: tools/registry-sync.mjs) and the editor's library. Nothing in normal play
//     gives a new item out yet (the owner's rule: they wait for whatever will).
//     spec: { kind, name, cat, w3, h3 (the pen's canvas, 3D world px), draw(p, state, two) (state "ground" | "held" |
//     "icon"), icon: { w3, h3, draw } (a picture of its own for the satchel), held: { draw } , def: { inventory fields +
//     the stats standard }, pal: { key: ramp } (the ramps it is drawn with: its colour regions), regionMap,
//     model: { w, d, build(S, st, C, K, H), states } }
//   Village.ItemKit.batch(id, kinds)   registers a batch (review: tools/item-sheet.html?batch=<id>)
//   Village.ItemKit.H                  the model helpers (at(S, dx, dy, dz, fn) moves what fn adds, …)
// Coordinates as in W1: the sprite's own pixel (x, y) sits at screen (x − ax, y − ay); model x across, y toward the front
// (the footprint is −d…0), z up; at S a point (x, y, z) lands on screen (x, y − z).
// Needs art3d/world-lib3d.js (+ art2d/world-lib2d.js), art3d/remodel3d.js. Load after remodel-items-b3d.js and the libs.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.ItemKit) return;
  const WL = V.WorldLib, RM = V.Remodel, I = V.Interior, FH = V.FurnHome;
  if (!WL || !WL.kit || !RM || !I || !FH) { console.warn("items-kit3d: needs art3d/world-lib3d.js and art3d/remodel3d.js first"); return; }
  const P = () => root.Pip;
  const { floor, round, max, min, abs, hypot, atan2, PI } = Math;
  const IK = V.ItemKit = { BATCHES: {}, NEW: {}, OLD: {}, DEV: [] };
  const KIT = WL.kit;

  // ---------------------------------------------------------------------------------------------- colours
  const h2 = (v) => max(0, min(255, round(v))).toString(16).padStart(2, "0");
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const lum = (h) => { const c = rgb(h); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; };
  const hsv = (h) => { const [r, g, b] = rgb(h).map((v) => v / 255), mx = max(r, g, b), mn = min(r, g, b), d = mx - mn; let H = 0; if (d) H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(H * 60 + 360) % 360, mx ? d / mx : 0, mx]; };
  const u2hex = (v) => "#" + h2(v & 255) + h2((v >>> 8) & 255) + h2((v >>> 16) & 255);
  const fromHex = (c) => (V.Ramp && V.Ramp.from ? V.Ramp.from(c) : [c, c, c, c]);
  // a 4-tone ramp around a few real colours (lightest first): the real ones keep their places, the missing tones come
  // from the generated ramp of the darkest
  function rampAround(cols) {
    const c = cols.slice().sort((a, b) => lum(b) - lum(a));
    if (c.length >= 4) return c.slice(0, 4);
    const g = fromHex(c[c.length - 1]);
    if (c.length === 1) return [g[0], c[0], g[2], g[3]];
    if (c.length === 2) return [c[0], c[1], g[2], g[3]];
    return [c[0], c[1], c[2], g[3]];
  }
  // the colours of a picture grouped into ramps (one per colour family, lightest first, ≤ 4 tones each): what makes a
  // fixed-pixel sprite recolour by region. Read once per item, when it is first painted.
  function rampsOfPixels(px) {
    const cnt = new Map();
    for (const v of px) if (v && (v >>> 24) >= 128) { const c = u2hex(v); if (c === "#1d1630" || c === "#2a1c24") continue; cnt.set(c, (cnt.get(c) || 0) + 1); }
    const cols = [...cnt.keys()].sort((a, b) => cnt.get(b) - cnt.get(a)).slice(0, 24);
    const fam = (c) => { const [hh, s, v] = hsv(c); return s < 0.16 || v < 0.16 ? (v > 0.75 ? "white" : "grey") : "h" + (floor(((hh + 15) % 360) / 30)); };
    const groups = new Map();
    for (const c of cols) { const f = fam(c); if (!groups.has(f)) groups.set(f, []); groups.get(f).push(c); }
    const out = [];
    // (per family: the commonest colour is a ramp's base, the next lighter its light tone, the next two darker its shadow
    // and deep; what's left starts another ramp the same way)
    for (const [f, cs0] of groups) {
      let cs = cs0.slice().sort((a, b) => lum(b) - lum(a));
      while (cs.length) {
        let bi = 0; cs.forEach((c, i) => { if (cnt.get(c) > cnt.get(cs[bi])) bi = i; });
        const base = cs[bi], g = fromHex(base), take = [bi], R = [g[0], base, g[2], g[3]];
        if (bi > 0) { R[0] = cs[bi - 1]; take.push(bi - 1); }
        if (bi + 1 < cs.length) { R[2] = cs[bi + 1]; take.push(bi + 1); }
        if (bi + 2 < cs.length) { R[3] = cs[bi + 2]; take.push(bi + 2); }
        out.push({ fam: f, ramp: R, n: take.reduce((a, i) => a + cnt.get(cs[i]), 0) });
        cs = cs.filter((c, i) => !take.includes(i));
      }
    }
    return out.sort((a, b) => b.n - a.n);
  }
  // what a colour family is, by the item's kind of thing (the catalogue's region standard)
  const HUENAME = ["red", "orange", "amber", "yellow", "lime", "green", "green", "teal", "blue", "blue", "violet", "pink"];
  function regionFor(kind, fam, ramp) {
    const [hh, s] = hsv(ramp[1]), brownish = hh > 15 && hh < 50 && s > 0.25 && lum(ramp[1]) < 170;
    switch (kind) {
      case "tool": return fam === "grey" || fam === "white" ? "metal" : brownish ? "wood" : "paint";
      case "weapon": return fam === "grey" || fam === "white" ? "metal" : brownish ? "wood" : "detail";
      case "cloth": return "fabric";
      case "yarn": return "yarn";
      case "paper": return fam === "white" || (hh > 30 && hh < 60 && s < 0.35) ? "paper" : "detail";
      case "treasure": return hh > 35 && hh < 60 && s > 0.35 ? "metal" : "detail";
      default: return "contents";
    }
  }

  // ---------------------------------------------------------------------------------------------- the old pictures as skins
  // src "game": the skin is the item's own 3D ground sprite (as the game draws it), its ring of ink taken off; states the
  // old picture doesn't have (stack, open, hung) are the model's alone (no skin)
  const inkU = 0xff30161d >>> 0;   // #1d1630 as the canvas reads it
  function pxOfCanvas(c) { return new Uint32Array(c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data.buffer.slice(0)); }
  RM.SRC.game = Object.assign({}, RM.SRC.item, {
    paint(pc, state) {
      const s = WL.paint("item_" + pc.kind, "ground", "S", "3d"); if (!s || !s.c) return null;
      const c = s.c, W = c.width, H = c.height, px = pxOfCanvas(c);   // (once per item and state: the skin is cached)
      for (let i = 0; i < px.length; i++) if ((px[i] >>> 24) < 128 || px[i] === inkU) px[i] = 0;
      return { px, W, H, AX: s.ax, AY: s.ay, pr: null };
    },
  });
  // the skin's box in S screen px from the anchor (what the old picture covers)
  function boxOf(pc) {
    if (pc._box) return pc._box;
    const s = WL.paint("item_" + pc.kind, "ground", "S", "3d") || (pc.src === "item" && IK.NEW[pc.kind] ? IK.NEW[pc.kind].paint("ground", "3d") : null);
    if (!s || !s.c) return (pc._box = { x0: -4, y0: -6, x1: 4, y1: 1, W: 8, H: 7 });
    const px = pxOfCanvas(s.c), W = s.c.width, H = s.c.height; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = px[y * W + x]; if ((v >>> 24) >= 128 && v !== inkU) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); } }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
    const b = { x0: x0 - s.ax, y0: y0 - s.ay, x1: x1 + 1 - s.ax, y1: y1 + 1 - s.ay };
    b.W = b.x1 - b.x0; b.H = b.y1 - b.y0; b.ramps = rampsOfPixels(px);
    return (pc._box = b);
  }

  // ---------------------------------------------------------------------------------------------- model helpers
  const H = IK.H = {
    // everything fn adds, moved by (dx, dy, dz) (a stack of the same thing, a second loaf…)
    at(S, dx, dy, dz, fn) { const a = S.add; S.add = (sh, m, o) => a({ bb: [sh.bb[0] + dx, sh.bb[1] + dy, sh.bb[2] + dz, sh.bb[3] + dx, sh.bb[4] + dy, sh.bb[5] + dz], g: (x, y, z, k) => sh.g(x - dx, y - dy, z - dz, k) }, m, o); try { fn(); } finally { S.add = a; } },
    // …and turned about z by ang (radians) round (cx, cy)
    turn(S, cx, cy, ang, fn) { const a = S.add, c = Math.cos(ang), s = Math.sin(ang); S.add = (sh, m, o) => { const [x0, y0, z0, x1, y1, z1] = sh.bb, r = hypot(max(abs(x0 - cx), abs(x1 - cx)), max(abs(y0 - cy), abs(y1 - cy))); return a({ bb: [cx - r, cy - r, z0, cx + r, cy + r, z1], g: (x, y, z, k) => { const u = x - cx, v = y - cy; return sh.g(cx + u * c + v * s, cy - u * s + v * c, z, k); } }, m, o); }; try { fn(); } finally { S.add = a; } },
    noSkin: (o) => Object.assign({ skin: false }, o || {}),
  };
  // the material under a point of the picture (a hole in it — a horseshoe's middle: its commonest colour's ramp)
  const matOf = (pc, K, x, y) => K.matAt(x, y, null) || Object.keys(pc.pal || {})[0] || "oak";
  // the ready builds for the existing items, sized from the old picture (b: its box)
  const SHAPES = {
    // a round thing (fruit, an onion, a yarn ball, a pebble): an ellipsoid keeping its S picture from every side
    // (the game's camera: a point (x, y, z) is on screen at (x, y − z), so a ball's picture is 2·√(ry² + rz²) tall; it sits
    // where the old picture is, poking a little in front of the footprint if it must)
    round(S, st, C, K, pc, o) { const b = boxOf(pc), g = roundGeom(b, o); S.ell(g.cx, g.cy, g.cz, g.rx, g.ry, g.rz, matOf(pc, K, g.cx, (b.y0 + b.y1) / 2), { part: "body", fixed: true }); },
    // a flat thing lying down (cloth, paper, a feather, a stick, a sword on the floor): the old silhouette laid flat
    flat(S, st, C, K, pc, o) { const b = boxOf(pc); K.flat(b, o.t ?? 1.2, o.t ?? 1.2, matOf(pc, K, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), { part: "flat" }); },
    // a thing standing upright (a jar, a bottle): a turned body keeping its S picture
    upright(S, st, C, K, pc, o) { const b = boxOf(pc), r = b.W / 2 * 0.95, ry = r * 0.6, cy = min(b.y1 - ry, 1); S.cyl((b.x0 + b.x1) / 2, cy, r, 0, max(2, b.y1 - b.y0 - 2 * ry), matOf(pc, K, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), { part: "body", ry, fixed: true }); },
    // a thing standing up on its edge, flat (a picture of it on a plate: a pendant on its stand, a map pinned up)
    plate(S, st, C, K, pc, o) { const b = boxOf(pc); K.plate(b, -1, o.t ?? 1.2, matOf(pc, K, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2), { part: "plate" }); },
  };
  function roundGeom(b, o) { const k = o.size ?? 1, rz = b.H / (2 * Math.SQRT2) * k * (o.squash ?? 1), ry = b.H / (2 * Math.SQRT2) * k, cz = rz; return { rx: b.W / 2 * k, ry, rz, cx: (b.x0 + b.x1) / 2 - (1 - k) * b.W * 0.25, cz, cy: min(cz + (b.y0 + b.y1) / 2, 2) }; }
  // the model-only states every ready build understands
  function extraState(S, st, C, K, pc, spec) {
    const b = boxOf(pc), base = spec.shape || "flat", mat = Object.keys(pc.pal || {})[0] || matOf(pc, K, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);   // (the picture's commonest colour)
    if (st === "stack") {
      // three of them piled neatly, EACH wearing the item's own picture (not two plain blobs under one picture): the first
      // takes the skin as the ground state does; the second and third read the same picture through their own coordinates
      // (moved and turned back to where the first lies), their faces' tones stepped with the light as they turn
      const fn = SHAPES[base] || SHAPES.flat, t0 = spec.t ?? 1.2, I2 = V.Interior; let n = 0;
      const lay = (dx, dy, dz, ang, skinned) => {
        n++; const a = S.add, nm = "s" + n, c = Math.cos(ang), s = Math.sin(ang), cy = -b.H / 2;
        const copyTex = (own, top) => (x, y, z, nw, C2) => {
          const px = x - dx, py = y - dy, lz = z - dz, u = px, v = py - cy, lx = u * c + v * s, ly = cy - u * s + v * c;
          const nl = [nw[0] * c + nw[1] * s, -nw[0] * s + nw[1] * c, nw[2]];
          if (nl[1] + nl[2] > 0.2 && (!top || nl[2] > 0.5) && K.skinAt) {
            const w = I2.turn(C2.rot || "S").f(nw[0], nw[1]), r = K.skinAt(lx, ly - lz, K.toneShift(-0.38 * (w[0] - nl[0]) + 0.04 * (w[1] - nl[1])));
            if (r) return r;
          }
          return own ? own(x, y, z, nw, C2) : null;
        };
        S.add = (sh, m, o) => a(sh, m, Object.assign({}, o, { part: nm }, skinned ? {} : { skin: false, fixed: false, tex: copyTex(o && o.tex, o && o.skinTop) }));
        try { H.at(S, dx, dy, dz, () => (ang ? H.turn(S, 0, cy, ang, () => fn(S, "ground", C, K, pc, spec)) : fn(S, "ground", C, K, pc, spec))); } finally { S.add = a; }
      };
      if (base === "round") { const g = roundGeom(b, spec); lay(0, 0, 0, 0, true); lay(g.rx * 1.9, -0.6, 0, 0.5); lay(g.rx * 0.95, -g.ry * 0.85, g.rz * 1.45, -0.4); }
      else if (base === "upright") { lay(0, 0, 0, 0, true); lay(b.W * 1.04, -0.5, 0, 0); lay(b.W * 0.52, -b.W * 0.8, 0, 0); }   // (jars stand square: a pair, the third behind)
      else if (base === "plate") { lay(0, 0, 0, 0, true); lay(0.4, -(t0 + 0.6), 0, 0); lay(0.8, -2 * (t0 + 0.6), 0, 0); }
      else { lay(0, 0, 0, 0, true); lay(0.6, -0.5, t0 + 0.05, 0.1); lay(-0.4, -1, 2 * t0 + 0.1, -0.08); }   // (flat things: squared up, a little askew)
      return true;
    }
    if (st === "hung") { K.plate(b, -1, spec.t ?? 1.4, mat, { part: "hung" }); S.rod([0, -1 - (spec.t ?? 1.4) - 1.5, -b.y0 - 1], [0, -1 - (spec.t ?? 1.4) / 2, -b.y0 - 1], 0.5, "oak", H.noSkin({ part: "peg" })); return true; }
    if (st === "open") {   // spread out flat: a sheet larger than the folded / rolled picture, ruled with the picture's darker tone
      const w = max(b.W + 4, 10), d = max(b.H + 3, 8), y0 = b.y1 - d;
      S.box(-w / 2, w / 2, y0, b.y1, 0, 0.6, mat, { part: "sheet", skin: false, tex: (x, y, z, n) => (n[2] > 0.5 && floor(y - y0) % 2 === 1 && x > -w / 2 + 1.5 && x < w / 2 - 1.5 && y > y0 + 1.5 && y < b.y1 - 1.5 ? -0.3 : null) });
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------------------------------------- existing items
  const REGION_OF_CAT = { "item/key": "tool", "item/light": "tool", "item/book": "paper", "item/find": "treasure", "item/craft": "cloth", "item/food": "food", "item/tool": "tool", "item/weapon": "weapon", "item/knit": "cloth", "item/wear": "cloth", "item/gift": "cloth", "item/yarn": "yarn", "item/paper": "paper", "item/treasure": "treasure" };
  function model(kind, spec) {
    spec = spec || {};
    const name = "item_" + kind, extra = (spec.states || []).slice();
    const src = spec.src || "game";
    const pc = RM.def(name, { src, kind, legacyS: src === "game" ? "3d" : true, w: spec.w || 10, d: spec.d || 6, flatStates: ["icon", "held"], modelStates: extra, solid: null,
      build(S, st, C, K) {
        if (extra.includes(st) && !(spec.own || []).includes(st) && extraState(S, st, C, K, pc, spec)) return;
        const run = () => (spec.build ? spec.build(S, st, C, K, pc, H) : SHAPES[spec.shape || "flat"](S, st, C, K, pc, spec));
        if (!extra.includes(st) || spec.skinExtra) return run();
        const a = S.add; S.add = (sh, mat, o) => a(sh, mat, Object.assign({}, o, { skin: false }));   // (a model-only state of its own never wears the ground picture)
        try { return run(); } finally { S.add = a; }
      } });
    pc.skinOf = (st) => (st === "icon" || st === "held" ? st : "ground");   // (the model-only states read the ground picture's silhouette and colours; what shouldn't wear its skin says skin: false)
    pc.meta = { states: ["ground"].concat(extra, ["icon", "held"]), w4: { batch: null, kind, src: src === "game" ? "game" : "new" } };
    if (spec.cat) pc.meta.cat = spec.cat;
    if (spec.palettes) pc.meta.palettes = spec.palettes;
    // the footprint and the colour regions from the old picture, when first asked (not at load)
    if (!spec.w) { Object.defineProperty(pc, "w", { configurable: true, get() { return max(2, round(boxOf(pc).W)); } }); Object.defineProperty(pc.piece, "w", { configurable: true, get() { return pc.w; } }); }
    if (!spec.d) { Object.defineProperty(pc, "d", { configurable: true, get() { const b = boxOf(pc); return max(2, round(spec.shape === "round" ? min(b.W, b.H) * 0.9 : spec.shape === "upright" ? b.W * 0.6 : b.H)); } }); Object.defineProperty(pc.piece, "d", { configurable: true, get() { return pc.d; } }); }
    let pal = null, rmap = null;
    const ramps = () => { if (pal) return; pal = {}; rmap = {}; const b = boxOf(pc), rk = spec.regions || REGION_OF_CAT[(I.sprites["3d"][name] && I.sprites["3d"][name].meta.cat)] || "food"; b.ramps.forEach((r, i) => { const k = "w4_" + kind.replace(/[^A-Za-z0-9]/g, "_") + "_" + (r.fam === "grey" || r.fam === "white" ? r.fam : HUENAME[+r.fam.slice(1)] || r.fam) + (i ? i : ""); pal[k] = r.ramp; rmap[k] = regionFor(rk, r.fam, r.ramp); }); Object.assign(rmap, spec.regionMap || {}); };
    Object.defineProperty(pc, "pal", { configurable: true, get() { ramps(); return pal; } });
    const lazyMap = new Proxy({}, { get(t, k) { ramps(); return rmap[k]; }, has(t, k) { ramps(); return k in rmap; }, ownKeys() { ramps(); return Reflect.ownKeys(rmap); }, getOwnPropertyDescriptor(t, k) { ramps(); return k in rmap ? { value: rmap[k], enumerable: true, configurable: true } : undefined; } });   // (read lazily: the regions are named when first asked)
    Object.defineProperty(pc, "regionMap", { configurable: true, get() { return lazyMap; } });
    IK.OLD[kind] = pc;
    return pc;
  }

  // ---------------------------------------------------------------------------------------------- new items
  const MINE = IK.NEW;
  const STD_STATES = ["ground", "icon", "held"];
  function makePaint(spec) {
    const cache = new Map();
    return function paint(st, style) {
      const key = st + "|" + style; if (cache.has(key)) return cache.get(key);
      let s = null;
      if (st === "icon") {
        const ic = spec.icon;
        s = ic ? KIT.spr("3d", ic.w3, ic.h3, ic.w3 / 2, ic.h3 - 1, (p, two) => ic.draw(p, two)) : KIT.trimmed(KIT.spr("3d", spec.w3, spec.h3, spec.w3 / 2, spec.h3 - 1, (p, two) => spec.draw(p, "icon", two), { after: spec.after ? (p, two) => spec.after(p, "icon", two) : null }));
      } else if (st === "held") {
        const hd = spec.held || spec;
        s = KIT.spr(style, hd.w3 || spec.w3, hd.h3 || spec.h3, (hd.w3 || spec.w3) / 2, (hd.h3 || spec.h3) / 2, (p, two) => (hd.draw || spec.draw)(p, "held", two), { after: spec.after ? (p, two) => spec.after(p, "held", two) : null });
      } else s = KIT.spr(style, spec.w3, spec.h3, spec.ax ?? spec.w3 / 2, spec.ay ?? spec.h3 - 1, (p, two) => spec.draw(p, "ground", two), { after: spec.after ? (p, two) => spec.after(p, "ground", two) : null });
      cache.set(key, s); return s;
    };
  }
  const ST = (o) => Object.assign({ rarity: "common", value: 1, slot: null, stats: null, classAffinity: [], abilities: [] }, o);
  function add(spec) {
    const kind = spec.kind, name = "item_" + kind, paint = makePaint(spec), extra = (spec.model && spec.model.states) || [];
    const N = { kind, spec, paint, name: spec.name, cat: spec.cat, states: STD_STATES.slice(), extra,
      // (the remodel kit's src "item" reads the picture through WL.newItem(kind).paint: null for the model-only states)
      skinPaint: (st, style) => (STD_STATES.includes(st) ? paint(st, style) : null) };
    MINE[kind] = N;
    const def = WL.def(name, { cat: spec.cat, label: spec.name, kind, states: STD_STATES.slice(), mount: spec.mount || "floor", note: "new item (asset wave W4)" }, (st, style) => paint(st === "icon" ? "icon" : st, st === "icon" ? "3d" : style));
    for (const style of ["3d", "2d"]) I.register(style, name, def.painter, def.meta);
    IK.DEV.push(kind);
    if (spec.model) {
      const pc = N.pc = model(kind, Object.assign({ src: "item", cat: spec.cat, regions: REGION_OF_CAT[spec.cat] || "food" }, spec.model));
      if (spec.model.light) pc.meta.light = spec.model.light;
      if (spec.def && spec.def.doc) pc.meta.interact = { type: "document", doc: spec.def.doc };
    }
    wireOne(N);
    if (IK.defineSmall) IK.defineSmall(kind, () => IK.small2d(kind));   // (the 2D style's little ground sprite: render2d's small())
    return N;
  }
  // (src "item" looks the picture up by kind: ours as well as the world library's)
  const newItem0 = WL.newItem;
  WL.newItem = (kind) => (MINE[kind] ? { paint: MINE[kind].skinPaint, kind } : newItem0(kind));

  function batch(id, kinds) {
    IK.BATCHES[id] = kinds.slice();
    const names = kinds.map((k) => "item_" + k).filter((n) => RM.PIECES[n]);
    for (const n of names) { const pc = RM.PIECES[n]; if (pc.meta && pc.meta.w4) pc.meta.w4.batch = id; }
    // (items other files add later — the cellar's goods — are registered by the world library's refresh first)
    const later = names.filter((n) => !I.sprites["3d"][n]);
    if (later.length && root.document) { let k = 0; const t = setInterval(() => { try { WL.refresh(); } catch (e) { /* */ } if (later.every((n) => I.sprites["3d"][n]) || ++k > 200) { clearInterval(t); RM.batch("w4-" + id, names); } }, 50); }
    else RM.batch("w4-" + id, names);
  }

  // ---------------------------------------------------------------------------------------------- the game
  // (a new item as a real satchel thing: the inventory's table with the stats standard, a world thing to pick up)
  const pick = (a) => a[floor(Math.random() * a.length)];
  function useOf(kind, d) {
    if (d.food) return (g) => {
      const inv = g.inv; if (!inv || (g.busyMove && g.busyMove())) return false;
      const cur = inv.isOpen ? inv.sel : inv.hot, i = inv.slots[cur] && inv.slots[cur].kind === kind ? cur : inv.slots.findIndex((s) => s && s.kind === kind);
      if (i < 0) return false;
      inv.take(i); if (inv.close) inv.close();
      if (d.food.anim === "drink") {
        const pc = g.pc; pc.drink = { kind: d.food.drink || "milk" };
        if (pc.say) pc.say(pick(d.lines), "happy");
        return Boolean(g.doSpecial && g.doSpecial("drink", { force: true, onDone: () => { pc.drink = null; if (pc.heal) pc.heal(d.food.heal || 0); pc.stam = min((pc.stats && pc.stats.staminaMax) || 100, (pc.stam || 0) + (d.food.stamina || 0)); } }));
      }
      const r = g.eat(kind, d);
      g.pc.eating = d.eatAs || "cookie";   // (the snack the eat animation knows: cookie / appleSlice / jamBread)
      return r;
    };
    if (d.doc) return (g) => readDoc(g, d.doc, d);
    return null;
  }
  // a document item: the building runtime's reader (P11.4), the same overlay as a book off the shelf
  function readDoc(g, id, d) {
    const BR = V.BuildingRun;
    if (!BR || !BR.openDoc) { if (g && g.pc && g.pc.say) g.pc.say(pick((d && d.lines) || ["Some other time."]), "happy"); return false; }
    if (!BR.game && g) BR.game = g;
    if (g && g.inv && g.inv.close) g.inv.close();
    const ok = BR.openDoc(id);
    if (!ok && g && g.pc && g.pc.say) g.pc.say("Hmm, the pages are blank.", "neutral");
    else if (g && g.audio && g.audio.sfx) g.audio.sfx("cloth", { x: g.pc.x, y: g.pc.y });
    return ok;
  }
  IK.readDoc = readDoc;
  function wireOne(N) {
    const INV = V.Inventory, IA = P() && P().Interact; if (!INV || !INV.ITEMS) return;
    const spec = N.spec, kind = N.kind;
    if (INV.ITEMS[kind] && !INV.ITEMS[kind].w4) { console.warn("items-kit3d: " + kind + " is already an item"); return; }
    const d = Object.assign({ name: spec.name, stack: 1, lines: ["Neat!"], hint: "" }, ST({}), spec.def || {}, { w4: true });
    const u = useOf(kind, d); if (u) d.use = u;
    INV.ITEMS[kind] = d;
    if (INV.STACK && INV.STACK[kind] == null) INV.STACK[kind] = d.stack;
    if (V.ItemStats && V.ItemStats.STATS && !V.ItemStats.STATS[kind]) V.ItemStats.STATS[kind] = { rarity: d.rarity, value: d.value, slot: d.slot, stats: d.stats, classAffinity: d.classAffinity, abilities: d.abilities };
    if (IA && IA.KINDS && !IA.KINDS[kind]) IA.KINDS[kind] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true };
    if (IA && IA.NAMES) IA.NAMES[kind] = spec.name;
  }
  // the pictures the game asks for: the 3D ground sprite (Pip.Props.sprite), the satchel icon, the 2D little sprite
  (function wirePictures() {
    const INV = V.Inventory, Pr = P() && P().Props;
    if (!INV || !Pr || !root.document) return;
    const g3 = new Map(), _sprite = Pr.sprite.bind(Pr);
    Pr.sprite = (kind, state) => {
      const N = MINE[kind];
      if (!N) { const lk = keyLookOf(kind); if (!lk) return _sprite(kind, state); if (!g3.has(kind)) g3.set(kind, toPx(keyArt(lk, "ground", "3d"))); return g3.get(kind); }
      if (!g3.has(kind)) g3.set(kind, toPx(N.paint("ground", "3d")));
      return g3.get(kind);
    };
    const urls = new Map(), _icon = INV.iconURL;
    INV.iconURL = (kind) => {
      const N = MINE[kind], lk = N ? null : keyLookOf(kind);
      if (!N && !lk) return _icon(kind);
      if (!urls.has(kind)) urls.set(kind, (N ? N.paint("icon", "3d") : keyArt(lk, "icon", "3d")).c.toDataURL());
      return urls.get(kind);
    };
    // 2D: { rows, pal } from the 2D drawing without its outer ink (render2d puts its own round it), when first asked
    V.Small2D = V.Small2D || {};
    const INK2 = 0xff241c2a >>> 0, CH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&*+-/:;<=>?@^_~";
    function rowsOf(s) {
      if (!s || !s.c) return null;
      const c = s.c, W = c.width, Hh = c.height, d = pxOfCanvas(c), at = (x, y) => (x < 0 || y < 0 || x >= W || y >= Hh ? 0 : d[y * W + x]);
      const outer = (x, y) => at(x, y) === INK2 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !(at(x + a, y + b) >>> 24));
      const pal = {}, idx = new Map(), rows = []; let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const v = at(x, y); if (!(v >>> 24) || outer(x, y)) continue; x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); }
      if (x1 < 0) return null;
      for (let y = y0; y <= y1; y++) { let r = ""; for (let x = x0; x <= x1; x++) { const v = at(x, y); if (!(v >>> 24) || outer(x, y)) { r += "."; continue; } let ch = idx.get(v); if (!ch) { ch = CH[idx.size % CH.length]; idx.set(v, ch); pal[ch] = u2hex(v); } r += ch; } rows.push(r); }
      return { rows, pal };
    }
    IK.small2d = (kind) => (MINE[kind] ? rowsOf(MINE[kind].paint("ground", "2d")) : null);
    IK.defineSmall = (kind, make) => { if (Object.getOwnPropertyDescriptor(V.Small2D, kind)) return; let v; Object.defineProperty(V.Small2D, kind, { configurable: true, enumerable: true, get: () => (v === undefined ? (v = make()) : v), set: () => {} }); };
    IK._rowsOf = rowsOf;
  })();
  const toPx = (s) => (s && s.c ? { w: s.c.width, h: s.c.height, px: pxOfCanvas(s.c), ax: s.ax, ay: s.ay } : null);

  // ---------------------------------------------------------------------------------------------- the keys
  // a key's picture from its look (the lock panel's Generate key: Village.Keys.look(seed) / buildings/*.json keys[].look),
  // for the keys the game has (W4's key items) and for the keys buildings generate (their satchel things had no picture)
  const KEYRAMP = () => (V.Keys && V.Keys.ramps) || { keyIron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"] };
  const METALKEY = { iron: "keyIron", blackIron: "keyBlackIron", brass: "keyBrass", silver: "keySilver", copper: "keyCopper" };
  function drawKey(p, lk, x0, cy, sc = 1) {
    const R = KEYRAMP()[METALKEY[lk.metal] || "keyIron"] || KEYRAMP().keyIron, br = 2.4 * sc, bx = x0 + br, len = max(5, (lk.len || 12) * 0.62 * sc);
    const ring = (cx, cy2, rx, ry, hole) => p.ell(cx, cy2, rx, ry, (dx, dy, d) => (d < hole ? null : dx < -0.3 && dy < 0 ? R[0] : dy > 0.4 || dx > 0.5 ? R[2] : R[1]));
    switch (lk.bow) {
      case "oval": ring(bx, cy, br * 0.85, br * 1.15, 0.2); break;
      case "trefoil": for (const [a, b] of [[-0.55, 0], [0.35, -0.75], [0.35, 0.75]]) ring(bx + a * br, cy + b * br, br * 0.55, br * 0.55, 0.12); break;
      case "clover": for (const [a, b] of [[-0.6, 0], [0, -0.65], [0, 0.65]]) ring(bx + a * br, cy + b * br, br * 0.5, br * 0.5, 0.1); break;
      case "heart": p.poly([[bx - br, cy - br * 0.6], [bx - br * 0.2, cy - br], [bx + br * 0.9, cy], [bx - br * 0.2, cy + br], [bx - br, cy + br * 0.6]], (x, y) => (y < cy - 0.5 ? R[0] : R[1])); p.set(bx - 0.5, cy - 0.5, null); break;
      case "square": p.rect(bx - br, cy - br, br * 2, br * 2, R[1]); p.rect(bx - br, cy - br, br * 2, 1, R[0]); p.rect(bx - br * 0.4, cy - br * 0.4, max(1, br * 0.8), max(1, br * 0.8), null); break;
      case "ring": ring(bx, cy, br * 1.15, br * 1.15, 0.35); break;
      default: ring(bx, cy, br, br, 0.18);
    }
    const s0 = bx + br * 0.8, s1 = s0 + len;
    p.rect(s0, cy - 0.5, len, 1, lk.shaft === "twisted" ? ((x) => (floor(x) % 2 ? R[0] : R[1])) : R[1]); p.rect(s0, cy + 0.5, len, 0.6, R[2]);
    if (lk.shaft === "collared") p.rect(s0 + len * 0.2, cy - 1, 1, 2.4, R[0]);
    let x = s1 - 1; for (const b of (lk.bit || [2, 1, 2]).slice(0, 4)) { p.rect(x, cy + 0.5, 1, 0.6 + b * 0.8 * sc, b % 2 ? R[1] : R[2]); x -= 1; }
  }
  function keyArt(lk, st, style) {
    const len = (lk.len || 12) * 0.62 * (lk.sc || 1), w3 = len + 7 * (lk.sc || 1) + 2;
    if (st === "icon") return KIT.trimmed(KIT.spr("3d", 14, 9, 7, 8, (p) => drawKey(p, Object.assign({}, lk, { len: min(lk.len || 12, 13) }), 0.5, 4, min(1, lk.sc || 1))));
    return KIT.spr(style, w3, 9 * (lk.sc || 1), w3 / 2, st === "held" ? 4 : 7 * (lk.sc || 1), (p) => drawKey(p, lk, 0.5, 3.5 * (lk.sc || 1), lk.sc || 1));
  }
  IK.drawKey = drawKey; IK.keyArt = keyArt;
  // the look of a key the game knows: one of W4's key items (def.keyLook) or a building's generated key
  function keyLookOf(kind) {
    const d = V.Inventory && V.Inventory.ITEMS && V.Inventory.ITEMS[kind]; if (!d) return null;
    if (d.keyLook) return d.keyLook;
    if (!d.quest) return null;
    for (const B of [root.__TEST_BUILDING, ...Object.values(V.BuildingData || {})]) for (const k of (B && B.keys) || []) if (k && k.id === kind && k.look) return (d.keyLook = k.look);
    return null;
  }
  IK.keyLookOf = keyLookOf;

  // ---------------------------------------------------------------------------------------------- the existing books read
  // (B.11: the farmhouse's books become documents; a book item that has one opens in the reader)
  IK.linkDoc = (kind, doc) => { const d = V.Inventory && V.Inventory.ITEMS && V.Inventory.ITEMS[kind]; if (!d || d.use) return; d.doc = doc; d.use = (g) => readDoc(g, doc, d); };

  Object.assign(IK, { model, add, batch, ST, SHAPES, rampsOfPixels, rampAround, boxOf, fromHex, wireOne });
})(typeof window !== "undefined" ? window : globalThis);
