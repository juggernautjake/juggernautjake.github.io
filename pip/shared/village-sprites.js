// Pip's Homestead: Pixel Studio sprites as library assets at runtime (tools/creator/PLAN.md §6.8, phase C6.1). Data only:
// it never changes an art file. Loaded right after shared/village-workshop.js and its data bundle
// shared/village-sprites-custom.js (index.html, Dayspring's boot.js and so the map editor), so every library and the
// overrides hook are in place before it runs.
//   Each "pip-sprite-asset" (assets/sprite-assets/spr_<slug>.json, published from the Pixel Studio) is registered in
//   Village.Interior under its id in BOTH styles as a Contract v2 asset with geometry kit "sprite"
//   (tools/furniture-library.md): its drawn views (meta.rots; the registry draws the nearest view where one is missing;
//   E ⇄ W mirrored when the file says so), its states and their animation frames (meta.anim: name, name1, name2 …),
//   colour regions (caps.pal: a region's ramp swapped while it paints, every tone kept; a texture spec fills a region
//   that allows it with a material in the sprite's own light, shared/texmap.js), the anchor, footprint, collision,
//   light, seat / surface / lie points, the category, tags and era, and its registry id.
//   Scale: drawn pixels go ×1…×4 nearest-neighbour (caps.scale "nn": the registry does it); free scale is "Model it".
//   Paint once per variant (the registry's caches keep the result): the rows are decoded once per look and frame into
//   index buffers, painted with putImageData into a fresh canvas — no getImageData, nothing per frame.
//   Data: Village.AssetsSprites (the bundle) and, in test play, window.__TEST_SPRITES.
//   Village.SpriteAssets = { register(doc), unregister(id), registerAll(map), metaOf(doc), frameOf(doc, state, rot),
//     DEFS, ready, stats() }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.SpriteAssets) return;
  const I = () => V.Interior;
  const ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const unRle = (s) => (/\d/.test(s) ? s.replace(/(\d+)(\D)/g, (_, n, c) => c.repeat(+n)) : s);
  const rgbOf = (hex) => { const h = String(hex).replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const pack = (hex) => { const [r, g, b] = rgbOf(hex); return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; };
  const isRamp = (v) => Array.isArray(v) && v.length === 4 && v.every((q) => typeof q === "string");
  const DEFS = {}, DECODED = new Map();   // id|look|frame → { idx: Uint8Array, entries }

  // ---------------------------------------------------------------------------------------------- the pixels
  // a look's letters → entries: { k: "ink" | "fix" | "ramp", hex, ramp, tone, key (the material key) }
  function entriesOf(look) {
    if (look._entries) return look._entries;
    const out = [null], at = {};
    for (const [ch, v] of Object.entries(look.letters || {})) {
      let e;
      if (v === "ink") e = { k: "ink", hex: look.ink || "#1d1630" };
      else if (/^#[0-9a-f]{6}$/i.test(v)) e = { k: "fix", hex: v };
      else { const m = /^([^.@]+)\.(\d)(?:@(.+))?$/.exec(v); if (!m) continue; e = { k: "ramp", ramp: m[1], tone: +m[2], key: m[3] ? m[1] + "@" + m[3] : m[1] }; }
      at[ch] = out.length; out.push(e);
    }
    Object.defineProperty(look, "_entries", { value: { list: out, at }, enumerable: false, configurable: true });
    return look._entries;
  }
  function decoded(doc, style, f) {
    const key = doc.id + "|" + style + "|" + f + "|" + (doc.version || 1);
    let d = DECODED.get(key); if (d) return d;
    const look = doc.looks[style], E = entriesOf(look), w = look.w, h = look.h, idx = new Uint8Array(w * h), rows = look.frames[Math.max(0, Math.min(look.frames.length - 1, f))] || [];
    for (let y = 0; y < Math.min(h, rows.length); y++) { const r = unRle(rows[y]); for (let x = 0; x < Math.min(w, r.length); x++) { const c = r[x]; if (c !== ".") idx[y * w + x] = E.at[c] || 0; } }
    d = { idx, w, h, E }; DECODED.set(key, d); if (DECODED.size > 400) DECODED.delete(DECODED.keys().next().value);
    return d;
  }
  // the ramp a material key paints with: the recolour (popts.ramps), the asset's default colours, else the drawn ramp
  function rampOf(doc, key, ramps, defs) {
    if (ramps && ramps[key]) return ramps[key];
    if (defs && defs[key]) return defs[key];
    const r = doc.ramps[String(key).split("@")[0]]; return r ? r.tones : null;
  }
  function canvasOf(w, h) { const c = root.document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  // one frame of one look (mirrored for a W view drawn from E), the regions recoloured
  function paintFrame(doc, style, f, flip, ramps) {
    const D = decoded(doc, style, f), { w, h, idx } = D, list = D.E.list, three = style !== "2d";
    const defs = defaultRamps(doc), TM = V.TexMap, texOK = regionTex(doc);
    const cols = new Uint32Array(list.length), tex = [];
    for (let i = 1; i < list.length; i++) {
      const e = list[i]; if (!e) continue;
      if (e.k !== "ramp") { cols[i] = pack(e.hex); continue; }
      const R = rampOf(doc, e.key, ramps, defs) || ["#ff00ff", "#ff00ff", "#ff00ff", "#ff00ff"];
      cols[i] = pack(R[e.tone] || R[1]);
      if (R.tex && TM && texOK[e.key]) tex[i] = R;
    }
    const c = canvasOf(w, h), g = c.getContext("2d"), im = g.createImageData(w, h), px = new Uint32Array(im.data.buffer);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = idx[y * w + x]; if (!v) continue;
      const X = flip ? w - 1 - x : x, T = tex[v];
      px[y * w + X] = T ? TM.texel(T, list[v].tone, X, y, 1, three) >>> 0 : cols[v];
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  // the material keys whose region may take a texture (meta.regions[r].tex)
  function regionTex(doc) {
    if (doc._tex) return doc._tex;
    const out = {}; for (const R of Object.values(doc.regions || {})) if (R && R.tex) for (const k of R.from || []) out[k] = true;
    Object.defineProperty(doc, "_tex", { value: out, enumerable: false, configurable: true }); return out;
  }
  // the asset's default colours (meta.defaults { region: "#hex" | ramp }) as ramps by material key
  function defaultRamps(doc) {
    if (doc._defs !== undefined) return doc._defs;
    let out = null; const D = doc.meta && doc.meta.defaults;
    if (D && I() && I().rampsFor) { try { out = I().rampsFor({ regions: regionsOf(doc) }, D); } catch (e) { out = null; } }
    Object.defineProperty(doc, "_defs", { value: out, enumerable: false, configurable: true, writable: true }); return out;
  }

  // ---------------------------------------------------------------------------------------------- states and views
  // registry state name → [state, frame number]: "pour" → pour frame 0, "pour2" → pour frame 2
  function stateTable(doc) {
    if (doc._st) return doc._st;
    const map = {}, names = [], anim = {};
    for (const S of doc.states && doc.states.length ? doc.states : [{ name: "default", frames: {} }]) {
      let n = 1; for (const d of Object.keys(doc.dirs)) { const L = framesFor(doc, S, d); if (L) n = Math.max(n, L.length); }
      const fr = [];
      for (let i = 0; i < n; i++) { const nm = i ? S.name + i : S.name; map[nm] = [S, i]; names.push(nm); fr.push(nm); }
      if (n > 1) anim[S.name] = { frames: fr, fps: num(S.fps, 8) };
    }
    const t = { map, names, anim, base: (doc.states && doc.states[0] && doc.states[0].name) || "default" };
    Object.defineProperty(doc, "_st", { value: t, enumerable: false, configurable: true }); return t;
  }
  function framesFor(doc, S, dir) { const e = doc.dirs[dir]; if (!e || e.mirror) return null; return S.frames && S.frames[dir] && S.frames[dir].length ? S.frames[dir] : e.frames; }
  // the picture for (state, rot): which frame, mirrored or not
  function frameOf(doc, state, rot) {
    const T = stateTable(doc), [S, i] = T.map[state] || T.map[T.base] || [doc.states && doc.states[0], 0];
    let dir = doc.dirs[rot] ? rot : "S", flip = false;
    if (doc.dirs[dir] && doc.dirs[dir].mirror) { dir = doc.dirs[dir].mirror; flip = true; }
    const L = framesFor(doc, S || { frames: {} }, dir) || (doc.dirs[dir] && doc.dirs[dir].frames) || [0];
    return { f: L[i % L.length], flip, dir };
  }

  // ---------------------------------------------------------------------------------------------- the meta
  function regionsOf(doc) {
    const out = {};
    for (const [r, R] of Object.entries(doc.regions || {})) {
      const base = {}; for (const k of R.from || []) { const t = doc.ramps[String(k).split("@")[0]]; if (t) base[k] = t.tones.slice(); }
      const prim = R.primary && base[R.primary] ? R.primary : (R.from || [])[0]; if (!prim) continue;
      out[r] = { label: R.label || r, std: R.std || r.replace(/\d+$/, ""), from: (R.from || []).slice(), primary: prim, base, default: base[prim], glow: Boolean(R.glow), tex: Boolean(R.tex) };
    }
    return out;
  }
  const MOUNT_LAYER = { table: "small-object", wall: "wall-mount", overhead: "overhead", flat: "floor-decal", floor: "furniture" };
  function metaOf(doc) {
    const x = doc.meta || {}, L3 = doc.looks["3d"], T = stateTable(doc), Iv = I();
    const rots = Object.keys(doc.dirs).filter((d) => ROTS8.includes(d)).sort((a, b) => ROTS8.indexOf(a) - ROTS8.indexOf(b));
    const m = { cat: doc.cat || "Sprites/My sprites", group: "Sprites", label: doc.label || doc.name || doc.id, name: doc.name || doc.id, lib: "sprite", kit: "sprite", spriteAsset: true, era: doc.era || "1890s",
      set: doc.set || "sprites", tags: (doc.tags || []).slice(), kind: doc.kind || "prop", rots, states: T.names.slice(), foot: { w: num(doc.foot && doc.foot.w, 16), d: num(doc.foot && doc.foot.d, 8) },
      against: doc.against || "free", mount: doc.mount || "floor", anchor: { x: L3.ax, y: L3.ay, at: "the middle of the footprint's front edge, on what it stands on" }, caps: { scale: "nn", pal: true },
      layer: MOUNT_LAYER[doc.mount || "floor"] || "furniture", scale: { min: 1, max: 4 }, spriteVersion: doc.version || 1, source: clone(doc.source), model: doc.model || null };
    if (doc.mount === "wall" || doc.mount === "overhead") m.z = num(doc.z, 30);
    if (Object.keys(T.anim).length) m.anim = clone(T.anim);
    m.collide = x.collide ? clone(x.collide) : doc.mount === "flat" || doc.mount === "table" ? [] : [{ layer: m.layer, box: "foot", h: num(x.h, Math.round(L3.h * 0.6)) }];
    for (const k of ["light", "lie", "occluder", "fadeH", "fadeTo", "interact", "palettes", "container"]) if (x[k] != null) m[k] = clone(x[k]);
    if (x.surface && x.surface.z != null) m.surface = { z: num(x.surface.z, 0) };
    // a seat (or seats) at S, turned with the piece (Village.Interior.toAnchor)
    if (x.seat && Iv && Iv.toAnchor) { m.seat = {}; for (const r of ROTS8) m.seat[r] = Iv.toAnchor(m.foot, r, num(x.seat.x, 0), num(x.seat.y, -m.foot.d / 2) + m.foot.d / 2, num(x.seat.z, 10)); }
    if (Array.isArray(x.seats) && Iv && Iv.toAnchor) { m.seats = {}; for (const r of ROTS8) m.seats[r] = x.seats.map((q) => Iv.toAnchor(m.foot, r, num(q[0], 0), num(q[1], 0) + m.foot.d / 2, num(q[2], 10))); }
    if (doc.registryId != null) m.id = doc.registryId;
    const regs = regionsOf(doc);
    Object.defineProperty(m, "regions", { configurable: true, enumerable: false, get() { return regs; } });
    return m;
  }
  const noSolid = (doc) => doc.mount && doc.mount !== "floor" || (doc.meta && Array.isArray(doc.meta.collide) && !doc.meta.collide.length);

  // ---------------------------------------------------------------------------------------------- registering
  let painted = 0;
  function painter(doc, style) {
    return function (st, sty, rot, po) {
      const Iv = I(), L = doc.looks[style] || doc.looks["3d"], shrink = style === "2d" && !doc.looks["2d"];
      const { f, flip } = frameOf(doc, st, rot || "S");
      let c = paintFrame(doc, doc.looks[style] ? style : "3d", f, flip, po && po.ramps);
      let ax = flip ? L.w - 1 - L.ax : L.ax, ay = L.ay;
      if (shrink) { const k = 0.6, d = canvasOf(Math.round(c.width * k), Math.round(c.height * k)), g = d.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, d.width, d.height); c = d; ax = Math.round(ax * k); ay = Math.round(ay * k); }
      painted++;
      const foot = { w: num(doc.foot && doc.foot.w, 16), d: num(doc.foot && doc.foot.d, 8) }, F = Iv && Iv.footAt ? Iv.footAt(foot, rot || "S") : foot;
      const out = { c, ax, ay, anchor: { x: ax, y: ay }, k: style === "2d" ? 0.6 : 1, foot: F };
      out.solid = noSolid(doc) ? null : { x0: -F.w / 2, y0: -F.d, x1: F.w / 2, y1: 0 };
      if (out.solid && Iv && Iv.turn && Iv.turn(rot || "S").diag && Iv.footPoly) out.solidPoly = Iv.footPoly(foot, rot);
      return out;
    };
  }
  function register(doc) {
    const Iv = I(); if (!Iv || !Iv.register || !doc || !doc.id || !doc.looks || !doc.looks["3d"]) return false;
    unregister(doc.id, true);
    const d = clone(doc); DEFS[d.id] = d;
    Iv.register("3d", d.id, painter(d, "3d"), metaOf(d));
    Iv.register("2d", d.id, painter(d, "2d"), metaOf(d));
    return true;
  }
  function unregister(id, keepDefs) {
    const Iv = I(); if (!keepDefs) delete DEFS[id];
    for (const k of [...DECODED.keys()]) if (k.split("|")[0] === id) DECODED.delete(k);
    if (!Iv) return;
    for (const s of ["3d", "2d"]) if (Iv.sprites && Iv.sprites[s]) delete Iv.sprites[s][id];
    if (Iv._cache) for (const k of [...Iv._cache.keys()]) if (k.split("|")[1] === id) Iv._cache.delete(k);
    if (Iv._v2) for (const k of [...Iv._v2.map.keys()]) if (k.split("|")[1] === id) { Iv._v2.bytes -= Iv._v2.map.get(k)._bytes || 0; Iv._v2.map.delete(k); }
  }
  function registerAll(map) { let n = 0; for (const d of Object.values(map || {})) if (d && d.format === "pip-sprite-asset" && !d.disabled) { try { if (register(d)) n++; } catch (e) { console.warn("sprite asset " + d.id + ":", e); } } return n; }

  V.SpriteAssets = { register, unregister, registerAll, metaOf, frameOf, regionsOf, stateTable, DEFS, ready: false, isRamp, stats: () => ({ assets: Object.keys(DEFS).length, decoded: DECODED.size, painted }) };

  // ---------------------------------------------------------------------------------------------- at load
  try {
    if (I() && I().register) registerAll(Object.assign({}, V.AssetsSprites || {}, root.__TEST_SPRITES || {}));
    V.SpriteAssets.ready = true;
  } catch (e) { console.warn("sprite assets: couldn't load them", e); }
})(typeof window !== "undefined" ? window : globalThis);
