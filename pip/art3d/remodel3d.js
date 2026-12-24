// Asset wave W1 (tools/map-editor/PLAN.md P14; CATALOGUE.md "REMODEL"): the kit that turns the 86 one-view pieces — the
// house kit's hand-painted recipes (art3d/interior3d.js, interior3d-rooms.js), the props (art3d/interior3d-props.js) and the
// new item sprites (art3d/world-lib3d.js) — into MODELS with 8 real rotations, re-rendered free scale and colour regions,
// in both styles, without losing a pixel of the look the farmhouse has today.
//
// How: each piece gets a model on the home library's voxel engine (art3d/furn-home3d.js: Village.FurnHome.render — boxes,
// turned shapes, rods, rings, any yaw, the one light, the outline and inner lines; the 2D look shrinks it ×0.6 by vote).
// Its hand-painted S view becomes the model's SKIN: the old painter is run once more at 1 art px per world px in the style's
// own palette, and again with every palette tone swapped for an id colour, so each skin pixel knows which ramp and which
// tone it was painted with (or that it's a fixed literal). A model surface that the S view shows (the same part, at the
// same depth — the S render of the model itself decides) takes its skin pixel, and when the piece turns the tone steps
// with the light (a face turned toward the light gets a step lighter), so grain, painted details, letters and dither stay
// where they were; surfaces the S view never showed (sides, backs, undersides) are shaded by the engine from their
// material. Flames and glows are billboards cut from the skin. Recolouring swaps the ramps while it paints: the model's
// materials and the skin's decoded tones both follow (fixed literals stay, as they do in the old painters).
//
// The S view at scale 1 (and the recipes' S at any scale: they re-render crisply) is still the old painter's own sprite,
// pixel for pixel, so the farmhouse looks exactly as it did; every other view, and the props' / items' S at another scale
// (theirs was nearest-neighbour), comes from the model.
//
//   Village.Remodel.def(name, spec)   spec: { src: "recipe" | "props" | "item", w, d (the footprint at S, model px: x
//     across −w/2…w/2, y −d…0 toward the front, z up; the anchor is the middle of the front edge, as everywhere),
//     build(S, state, C, K) (the model: FurnHome's scene — S.box / cyl / ell / rod / torus / vessel / cylX / cylY / fn /
//     bill, each with a material key of the old palette or FurnHome's; o.skin: false = never skinned; o.tex as usual
//     for the unseen faces), solid ({ x0, y0, x1, y1 } model px at S, or null), meta (overrides: cat, label, …),
//     legacyS (false: the model draws S too), skinOf (state → the old painter's state), pal ({ key: ramp }: extra model
//     ramps), match (["key" | ramp …]: literals painted with these tones step with the light too), kind (items) }
//   Village.Remodel.batch(id, names)  registers the pieces of a batch in both styles (2D as soon as its look is wired)
//   K (in build): K.bill(x, y, z, box) — a billboard of the skin's pixels inside box { x0, y0, x1, y1 } (S screen px from
//     the anchor; flames, glows, wisps), K.flame / K.hash / K.shapes; C.style "3d" | "2d"
// Needs art3d/interior3d.js, interior3d-props.js, interior3d-rooms.js, art3d/furn-home3d.js (+ art2d/furn-home2d.js and the
// old 2D files for the 2D style), art3d/world-lib3d.js for the items. Load it after them (index.html: after the lib files).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Remodel) return;
  const I = V.Interior, FH = V.FurnHome;
  if (!I || !I.turn || !FH || !FH.render) { console.warn("remodel3d: needs art3d/interior3d.js and art3d/furn-home3d.js first"); return; }
  const { floor, min, max, abs, round } = Math;
  const ROTS8 = (I.ROTS8 || ["S", "SE", "E", "NE", "N", "NW", "W", "SW"]).slice();
  const RM = V.Remodel = { PIECES: {}, BATCHES: {}, stats: { skins: 0, maps: 0 } };

  // ---------------------------------------------------------------------------------------------- colours
  const h2 = (v) => v.toString(16).padStart(2, "0");
  const u2hex = (v) => "#" + h2(v & 255) + h2((v >>> 8) & 255) + h2((v >>> 16) & 255);   // ABGR (canvas order) → "#rrggbb"
  const hexU = (h) => { const s = String(h).replace("#", ""); return ((255 << 24) | (parseInt(s.slice(4, 6), 16) << 16) | (parseInt(s.slice(2, 4), 16) << 8) | parseInt(s.slice(0, 2), 16)) >>> 0; };
  const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
  const isRamp = (v) => Array.isArray(v) && v.length >= 2 && v.every(isHex);
  // the id palette: every tone of every ramp (and every single colour) of a palette swapped for "#03gggb" (g, b = its
  // number), so a second run of the old painter says, pixel by pixel, which ramp and which tone it painted with
  const ID_R = 3;
  const idHex = (n) => "#03" + h2((n >> 8) & 255) + h2(n & 255);
  function idPalOf(pal) {
    const ent = [];
    const walk = (v, path) => {
      if (isHex(v)) { ent.push({ path, t: 0, single: true }); return idHex(ent.length - 1); }
      if (isRamp(v)) return v.map((q, t) => { ent.push({ path, t }); return idHex(ent.length - 1); });
      if (Array.isArray(v)) return v.map((q, i) => walk(q, path.concat(i)));
      if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = walk(v[k], path.concat(k)); return o; }
      return v;
    };
    const out = {}; for (const k of Object.keys(pal)) out[k] = walk(pal[k], [k]);
    return { pal: out, ent };
  }
  // a palette entry by its path (["cap"], ["quilt", 3], ["sky", "day"]) → a ramp / a colour
  function resolve(pal, path) { let v = pal; for (const k of path) { if (v == null) return null; v = v[k]; } return v; }

  // ---------------------------------------------------------------------------------------------- the old painters
  // each source: pal(style) → the palette the old painter reads; paint(pc, state, style, pal) → { px (Uint32 ABGR, 1 art px
  // per world px), W, H, AX, AY (the anchor's pixel), pr (detail weights) | null }; ink(style); ids: can it take an id palette
  const IP = () => V.InteriorProps, WL = () => V.WorldLib;
  const SRC = {
    recipe: {
      ids: true,
      look: (style) => (style === "2d" ? I.kit && I.kit.LOOK2 : I.kit && I.kit.LOOK3),
      pal(style) { const L = this.look(style); return L ? L.pal : null; },
      ink(style) { const L = this.look(style); return L ? L.OUT : "#1d1630"; },
      anchorW(pc) { const m = I.recipes[pc.name].meta; return [m.ax ?? m.w / 2, m.ay ?? m.h]; },
      paint(pc, state, style, pal) {
        const r = I.recipes[pc.name], m = r.meta, L = Object.assign({}, this.look(style), { k: 1, pal });
        const B = I.kit.buf(L, m.w, m.h, {});
        r.paint(B, state, B.M);
        return { px: B.px, W: B.W, H: B.H, AX: B.P(m.ax ?? m.w / 2), AY: B.P(m.ay ?? m.h), pr: null };
      },
    },
    props: {
      ids: true,
      pal(style) { const P = IP(); return P ? (style === "2d" ? (P.palette2 ? P.palette2() : null) : P.M3) : null; },
      ink(style) { return style === "2d" ? "#2a1c24" : "#1d1630"; },
      anchorW(pc) { const s = IP().SPRITES[pc.name]; return [s.ax, s.ay]; },
      paint(pc, state, style, pal) {
        const P = IP(), s = P.SPRITES[pc.name], W = s.w, H = s.h, px = new Uint32Array(W * H), pr = new Uint8Array(W * H);
        const C = { w: W, h: H, pr: 1, set(x, y, c) { x |= 0; y |= 0; if (c && x >= 0 && y >= 0 && x < W && y < H) { const i = y * W + x; px[i] = typeof c === "number" ? c : hexU(c); pr[i] = C.pr > 1 ? 3 : 1; } } };
        s.paint(C, pal, state, P.kit(C, pal));
        return { px, W, H, AX: s.ax, AY: s.ay, pr };
      },
    },
    item: {
      ids: false,
      pal() { return {}; },
      ink() { return "#1d1630"; },
      anchorW(pc) { const sk = skinOf(pc, "3d", pc.states ? pc.states[0] : "ground"); return sk ? [sk.AX - 1, sk.AY - 1] : [0, 0]; },
      paint(pc, state) {
        const N = WL() && WL().newItem && WL().newItem(pc.kind); if (!N) return null;
        const s = N.paint(state, "3d"); if (!s || !s.c) return null;
        const c = s.c, W = c.width, H = c.height, px = new Uint32Array(c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data.buffer.slice(0));   // (once per item and state: the skin is cached)
        const ink = hexU("#1d1630");
        for (let i = 0; i < px.length; i++) if ((px[i] >>> 24) < 128 || px[i] === ink) px[i] = 0;   // (the pen's ring of ink: the model draws its own)
        return { px, W, H, AX: s.ax, AY: s.ay, pr: null };
      },
    },
  };
  RM.SRC = SRC;

  // ---------------------------------------------------------------------------------------------- the skin
  // per piece, style and state: { W, H, AX, AY, col: ["#rrggbb" | null], ent: Int32 (an entry of table, −1 a literal),
  // tone: Int8, d: Float32 (the 2D shrink's detail weight), table: [{ path } | { ramp }] }
  function buildSkin(pc, style, state) {
    const src = SRC[pc.src], pal0 = src.pal(style); if (!pal0) return null;
    const pal = Object.assign({}, pal0);
    const real = src.paint(pc, state, style, pal); if (!real) return null;
    const N = real.W * real.H, col = new Array(N).fill(null), ent = new Int32Array(N).fill(-1), tone = new Int8Array(N), d = new Float32Array(N).fill(1);
    const table = [], byPath = new Map();
    const entryOf = (path) => { const k = path.join("."); let e = byPath.get(k); if (e === undefined) { e = table.length; table.push({ path }); byPath.set(k, e); } return e; };
    let ids = null, idEnt = null;
    if (src.ids) { const ip = idPalOf(pal); idEnt = ip.ent; try { ids = src.paint(pc, state, style, ip.pal); } catch (e) { ids = null; } }
    // literals that are a tone of a palette ramp (the props' "#b47c46" is oak's base) are read as that ramp too, so they
    // step with the light and recolour with it (the old palette's keys first, then the home library's, then the piece's own)
    const match = new Map();
    const addMatch = (R, path) => { if (!isRamp(R) || R.length !== 4) return; const e = path ? entryOf(path) : (table.push({ ramp: R }), table.length - 1); R.forEach((c, t) => { const u = hexU(c); if (!match.has(u)) match.set(u, { e, t }); }); };
    for (const [k, R] of Object.entries(pal0)) addMatch(R, [k]);
    for (const [k, R] of Object.entries(FH.PAL3)) addMatch(R, pal0[k] && String(pal0[k]) !== String(R) ? null : [k]);
    for (const [k, R] of Object.entries(pc.pal || {})) addMatch(R, [k]);
    const inkU = hexU(src.ink(style));
    for (let i = 0; i < N; i++) {
      const v = real.px[i]; if (!v || (v >>> 24) < 128) continue;
      col[i] = u2hex(v);
      if (real.pr && real.pr[i] > 1) d[i] = 2.6;
      if (v === inkU) { d[i] = 2; continue; }
      if (ids) { const w = ids.px[i]; if (w && (w & 255) === ID_R) { const n = (((w >>> 8) & 255) << 8) | ((w >>> 16) & 255), e = idEnt[n]; if (e) { ent[i] = entryOf(e.path); tone[i] = e.t; continue; } } }
      const m = match.get(v); if (m) { ent[i] = m.e; tone[i] = m.t; }
    }
    // the old view's ring of ink round its silhouette goes (the model draws its own); ink inside stays (inner lines)
    const W0 = real.W, H0 = real.H, ring = [];
    for (let i = 0; i < N; i++) if (col[i] && real.px[i] === inkU) { const x = i % W0, y = (i / W0) | 0; if (x === 0 || y === 0 || x === W0 - 1 || y === H0 - 1 || !col[i - 1] || !col[i + 1] || !col[i - W0] || !col[i + W0]) ring.push(i); }
    for (const i of ring) { col[i] = null; ent[i] = -1; }
    RM.stats.skins++;
    return { W: real.W, H: real.H, AX: real.AX, AY: real.AY, col, ent, tone, d, table };
  }
  function skinOf(pc, style, state) {
    const key = style + "|" + state;
    if (!pc._skins.has(key)) { let s = null; try { s = buildSkin(pc, style, state); } catch (e) { console.warn("remodel: skin", pc.name, state, e); } pc._skins.set(key, s); }
    return pc._skins.get(key);
  }
  // a skin pixel's colour for a view: its tone stepped by `shift`, read from the look's (maybe recoloured) palette
  function colourAt(sk, i, shift, pal) {
    const e = sk.ent[i]; if (e < 0) return sk.col[i];
    const E = sk.table[e], R = E.path ? resolve(pal, E.path) : E.ramp;
    if (isHex(R)) return R;
    if (!Array.isArray(R) || !R.length) return sk.col[i];
    const t = sk.tone[i] + shift;
    return R[t < 0 ? 0 : t >= R.length ? R.length - 1 : t] || sk.col[i];
  }
  // how many tones a surface steps when the piece turns from S to rot (the engine's light: a = … −0.38 nx + 0.04 ny)
  function shiftOf(n, rot) {
    if (!rot || rot === "S") return 0;
    const w = I.turn(rot).f(n[0], n[1]), dA = -0.38 * (w[0] - n[0]) + 0.04 * (w[1] - n[1]);
    return dA > 0.45 ? -2 : dA > 0.15 ? -1 : dA < -0.45 ? 2 : dA < -0.15 ? 1 : 0;
  }

  // ---------------------------------------------------------------------------------------------- the S map
  // what the model's own S view shows: per screen pixel the part (prim) in front and its depth — a surface takes the skin
  // only where the S view shows that same part at that depth
  const LOOK_GEOM = Object.assign({}, FH.LOOK3, { _noskin: true });
  function smapOf(pc, state) {
    if (!pc._maps.has(state)) {
      let m = null;
      try { const raw = FH.render(pc.piece, state, "S", LOOK_GEOM, 1); m = { sx0: raw.sx0, sy0: raw.sy0, W: raw.W, H: raw.H, dep: raw.pDep, prim: raw.pPrim }; RM.stats.maps++; } catch (e) { console.warn("remodel: S map", pc.name, e); }
      pc._maps.set(state, m);
    }
    return pc._maps.get(state);
  }
  const TOL = 1.6;
  function skinTex(sk, sm, own, hold, top) {
    return (x, y, z, n, C) => {
      if (n[1] + n[2] > 0.2 && (!top || n[2] > 0.5)) {   // (top: a flat thing wears its picture on its top only; its thin sides are its own edge)
        const sx = floor(x + 1e-6), sy = floor(y - z + 1e-6), X = sx - sm.sx0, Y = sy - sm.sy0;
        if (X >= 0 && Y >= 0 && X < sm.W && Y < sm.H) {
          const j = Y * sm.W + X;
          if (sm.prim[j] === hold.id && y + z >= sm.dep[j] - TOL) {
            const SX = sk.AX + sx, SY = sk.AY + sy;
            if (SX >= 0 && SY >= 0 && SX < sk.W && SY < sk.H) { const i = SY * sk.W + SX; if (sk.col[i]) return { c: colourAt(sk, i, shiftOf(n, C.rot), C.look.pal), d: sk.d[i] }; }
          }
        }
      }
      return own ? own(x, y, z, n, C) : null;
    };
  }

  // ---------------------------------------------------------------------------------------------- the build
  function kitFor(S, st, C, sk, pc) {
    const K = { shapes: FH.shapes, hash: (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - floor(v); }, skin: sk, flameFn: FH.flameFn };
    // a billboard of the skin's own pixels inside box (S screen px from the anchor) standing at model point (x, y, z):
    // flames, glows, wisps of steam — the same pixels in every view (o: FurnHome's bill options; glow by default)
    K.bill = (x, y, z, box, o = {}) => {
      if (!sk) return;
      const fx = floor(x), fy = floor(y - z), uw = 2 * max(abs(box.x0 - fx), abs(box.x1 - fx)) + 2, vh = fy - box.y0 + 1;
      S.bill(x, y, z, uw, vh, (u, v) => {
        const sx = fx + u, sy = fy - v; if (sx < box.x0 || sx >= box.x1 || sy < box.y0 || sy >= box.y1) return null;
        const SX = sk.AX + sx, SY = sk.AY + sy; if (SX < 0 || SY < 0 || SX >= sk.W || SY >= sk.H) return null;
        const i = SY * sk.W + SX; return sk.col[i] ? colourAt(sk, i, 0, C.look.pal) : null;
      }, Object.assign({ bias: 3 }, o));
    };
    // the skin's own pixel at S screen pixel (sx, sy), its tone stepped by `shift` (copies of the piece — a stack's second and
    // third — wear the picture through their own coordinates: art3d/items-kit3d.js) → a texture result, or null
    K.skinAt = (sx, sy, shift = 0) => {
      if (!sk) return null;
      const SX = sk.AX + floor(sx), SY = sk.AY + floor(sy); if (SX < 0 || SY < 0 || SX >= sk.W || SY >= sk.H) return null;
      const i = SY * sk.W + SX; return sk.col[i] ? { c: colourAt(sk, i, shift, C.look.pal), d: sk.d[i] } : null;
    };
    K.toneShift = (dA) => (dA > 0.45 ? -2 : dA > 0.15 ? -1 : dA < -0.45 ? 2 : dA < -0.15 ? 1 : 0);
    // a flat thing's thin edge (paper, cloth, a pressed leaf): a lit one-pixel rim, a shade darker underneath
    K.edgeTex = (zt, thick, own) => (x, y, z, n, C2) => (Math.abs(n[2]) < 0.6 ? (z < zt - thick * 0.6 ? -0.18 : 0.16) : own ? own(x, y, z, n, C2) : null);
    // the material the old view painted at S screen pixel (sx, sy): its palette ramp's key, or a ramp made from the colour
    // (so a part's unseen sides — a yarn ball's back, a flower's underside — wear the colour its front was painted in)
    K.matAt = (sx, sy, fb = "oak") => {
      const s3 = skinOf(pc, "3d", pc.skinOf ? pc.skinOf(st) : st); if (!s3) return fb;
      const SX = s3.AX + floor(sx), SY = s3.AY + floor(sy); if (SX < 0 || SY < 0 || SX >= s3.W || SY >= s3.H) return fb;
      const cnt = new Map(); let i = -1, best = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = SX + dx, Y = SY + dy; if (X < 0 || Y < 0 || X >= s3.W || Y >= s3.H) continue; const j = Y * s3.W + X, cc = s3.col[j]; if (!cc || s3.d[j] === 2) continue; const n = (cnt.get(cc) || 0) + 1; cnt.set(cc, n); if (n > best) { best = n; i = j; } }
      if (i < 0) return fb; const c = s3.col[i];
      const e = s3.ent[i]; if (e >= 0 && s3.table[e].path && s3.table[e].path.length === 1) { const k = s3.table[e].path[0], R = resolve(C.look.pal, [k]); if (isRamp(R) && R.length === 4) return k; }
      return V.Ramp && V.Ramp.from ? V.Ramp.from(c) : fb;
    };
    // a flat piece cut out along the old view's own silhouette: the skin's pixels inside box (S screen px from the anchor;
    // o.keep(colour) → false drops a pixel from the outline) extruded from the plane y = yf back by depth (pictures,
    // drawings, a pennant, a garment on a peg). The silhouette is the 3D skin's in both styles, so both draw one model
    K.plate = (box, yf, depth, mat, o = {}) => {
      const mk = maskOf(pc, st, box, o.keep);
      if (!mk) return null;
      const { X0, Y0, W, H, sd } = mk, y0 = yf - depth;
      const d2 = (x, sy) => { const u = x - 0.5 - X0, v = sy - 0.5 - Y0, i = floor(u), j = floor(v); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return 3; const fu = u - i, fv = v - j, a = sd[j * W + i], b = sd[j * W + i + 1], c = sd[(j + 1) * W + i], e = sd[(j + 1) * W + i + 1]; return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + e * fu) * fv; };
      return S.fn([X0 - 1, y0 - 1, yf - (Y0 + H) - 1, X0 + W + 1, yf + 1, yf - Y0 + 1], (x, y, z, k) => { const q = d2(x, yf - z); return max(q - (k ? k * 0.3 : 0), max(y0 - y, y - yf)); }, mat, Object.assign({ part: "plate" }, o));
    };
    // the same, lying flat: the silhouette laid on the plane z = zt (its top) and thick downward (a sheet of paper, an open
    // book, a map, a rug of a thing) — a picture of a flat thing looks the same in the old S view, depth running up the screen
    K.flat = (box, zt, thick, mat, o = {}) => {
      const mk = maskOf(pc, st, box, o.keep);
      if (!mk) return null;
      const { X0, Y0, W, H, sd } = mk, z0 = zt - thick;
      const d2 = (x, sy) => { const u = x - 0.5 - X0, v = sy - 0.5 - Y0, i = floor(u), j = floor(v); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return 3; const fu = u - i, fv = v - j, a = sd[j * W + i], b = sd[j * W + i + 1], c = sd[(j + 1) * W + i], e = sd[(j + 1) * W + i + 1]; return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + e * fu) * fv; };
      return S.fn([X0 - 1, Y0 + zt - 1, z0 - 1, X0 + W + 1, Y0 + H + zt + 1, zt + 1], (x, y, z, k) => { const q = d2(x, y - zt); return max(q - (k ? k * 0.3 : 0), max(z0 - z, z - zt)); }, mat, Object.assign({ part: "flat" }, o, o.edge === false ? {} : { skinTop: true, tex: K.edgeTex(zt, thick, o.tex) }));
    };
    return K;
  }
  // the old view's silhouette inside a box, as a signed distance field (screen px; negative inside)
  function maskOf(pc, st, box, keep) {
    const key = st + "|" + box.x0 + "," + box.y0 + "," + box.x1 + "," + box.y1 + (keep ? "|k" : "");
    if (pc._masks.has(key)) return pc._masks.get(key);
    const sk = skinOf(pc, "3d", pc.skinOf ? pc.skinOf(st) : st); let out = null;
    if (sk) {
      const X0 = floor(box.x0) - 3, Y0 = floor(box.y0) - 3, W = ceil0(box.x1) - X0 + 6, H = ceil0(box.y1) - Y0 + 6, inn = new Uint8Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const sx = X0 + i, sy = Y0 + j; if (sx < box.x0 || sx >= box.x1 || sy < box.y0 || sy >= box.y1) continue;
        const SX = sk.AX + sx, SY = sk.AY + sy; if (SX < 0 || SY < 0 || SX >= sk.W || SY >= sk.H) continue;
        const c = sk.col[SY * sk.W + SX]; if (c && (!keep || keep(c))) inn[j * W + i] = 1;
      }
      // (distance to the nearest pixel of the other kind, centre to centre, less half a pixel: zero on the pixel edges)
      const bIn = [], bOut = [], at = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : inn[j * W + i]);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = at(i, j); if (at(i - 1, j) !== v || at(i + 1, j) !== v || at(i, j - 1) !== v || at(i, j + 1) !== v) (v ? bIn : bOut).push([i, j]); }
      const sd = new Float32Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const v = inn[j * W + i], L = v ? bOut : bIn; let b = 1e9; for (const [a, c] of L) { const dd = (a - i) * (a - i) + (c - j) * (c - j); if (dd < b) b = dd; } const dist = Math.sqrt(b) - 0.5; sd[j * W + i] = v ? -dist : dist; }
      out = { X0, Y0, W, H, sd };
    }
    pc._masks.set(key, out);
    return out;
  }
  const ceil0 = (v) => Math.ceil(v);
  function wrapBuild(pc) {
    return (S, st, C) => {
      C.style = C.look && C.look.id === "2d" ? "2d" : "3d";
      const noskin = C.look && C.look._noskin;
      const sk = noskin ? null : skinOf(pc, C.style, pc.skinOf ? pc.skinOf(st) : st);
      const sm = sk ? smapOf(pc, st) : null;
      // (o.fixed: a round body — a barrel, a pail, a pot, a bowl — keeps its S shape, skin and light in every view, as a
      // round thing does; what isn't round on it, a handle or a spout, turns with the piece)
      const rot = C.rot || "S";
      if (rot !== "S") {
        const addF = S.add, t = I.turn(rot), hd = pc.d / 2, CS = Object.assign({}, C, { rot: "S" });
        const toS = (x, y) => { const p = t.f(x, y + hd); return [p[0], p[1] - hd]; }, toM = (X, Y) => { const p = t.i(X, Y + hd); return [p[0], p[1] - hd]; };
        S.add = (shape, mat, o = {}) => {
          if (!o.fixed) return addF(shape, mat, o);
          const [a0, b0, c0, a1, b1, c1] = shape.bb, q = [toM(a0, b0), toM(a1, b0), toM(a0, b1), toM(a1, b1)];
          const bb = [min(...q.map((v) => v[0])), min(...q.map((v) => v[1])), c0, max(...q.map((v) => v[0])), max(...q.map((v) => v[1])), c1];
          const tex = o.tex ? (x, y, z, n, C2) => { const p = toS(x, y), nw = t.f(n[0], n[1]); return o.tex(p[0], p[1], z, [nw[0], nw[1], n[2]], CS); } : null;
          return addF({ bb, g: (x, y, z, k) => { const p = toS(x, y); return shape.g(p[0], p[1], z, k); } }, mat, Object.assign({}, o, { tex }));
        };
      }
      if (sk && sm) {
        const add0 = S.add;
        S.add = (shape, mat, o = {}) => {
          if (o.skin === false || o.glow) return add0(shape, mat, o);
          const hold = { id: -2 }, p = add0(shape, mat, Object.assign({}, o, { tex: skinTex(sk, sm, o.tex, hold, o.skinTop) }));
          hold.id = p.id; return p;
        };
      }
      // (lift: the whole model moved along the view's own axis, forward and up by the same amount — the S projection
      // doesn't change, so a piece whose old view hangs below its anchor keeps z ≥ 0)
      if (pc.lift) {
        const e = pc.lift, add1 = S.add, bill0 = S.bill;
        S.add = (shape, mat, o) => add1({ bb: [shape.bb[0], shape.bb[1] + e, shape.bb[2] + e, shape.bb[3], shape.bb[4] + e, shape.bb[5] + e], g: (x, y, z, k) => shape.g(x, y - e, z - e, k) }, mat, o);
        S.bill = (x, y, z, w, h, fn, o) => bill0(x, y + e, z + e, w, h, fn, o);
      }
      pc.build(S, st, C, kitFor(S, st, C, sk, pc));
    };
  }

  // ---------------------------------------------------------------------------------------------- the model's sprite
  function lookOf(pc, style, ramps) {
    const base = style === "2d" ? FH.LOOK2 : FH.LOOK3; if (!base) return null;
    const src = SRC[pc.src], lp = src.pal(style) || {};
    return { id: style, k: base.k, three: base.three, OUT: base.OUT, pal: Object.assign({}, base.pal, lp, pc.pal || {}, ramps || {}) };
  }
  const turnPt = (pc, rot, x, y) => { const t = I.turn(rot), F = I.footAt({ w: pc.w, d: pc.d }, rot), p = t.f(x, y + pc.d / 2); return [p[0], p[1] - F.d / 2]; };
  function paintModel(pc, state, style, rot, sc, ramps) {
    const look = lookOf(pc, style, ramps); if (!look) return null;
    const fin = style === "2d" ? FH.finish2 : FH.finish3; if (!fin) return null;
    sc = sc || 1;
    const raw = FH.render(pc.piece, state, rot, look, sc);
    // (2D: the old 2D sprite snapped its pixels onto the ×0.6 grid from its own anchor, whose world position isn't a whole
    // number of 2D pixels; shrink the model in the same phase, so it lands on the same 2D rows and columns)
    if (style === "2d" && sc === 1 && SRC[pc.src].anchorW) { const [aw, hw] = SRC[pc.src].anchorW(pc), fr = (v) => v * 0.6 - floor(v * 0.6 + 1e-6); raw.ax -= fr(aw) / 0.6; raw.ay -= fr(hw) / 0.6; }
    const F = fin(raw, look), c = FH.toCanvas(F);
    const ax = (F.ax ?? raw.ax) - F.x0, ay = (F.ay ?? raw.ay) - F.y0;
    const out = { c, ax, ay, anchor: { x: ax, y: ay }, k: F.k || 1, foot: { w: raw.foot.w * sc, d: raw.foot.d * sc }, model: true };
    if (pc.solid) {
      const s = pc.solid, pts = [[s.x0, s.y0], [s.x1, s.y0], [s.x1, s.y1], [s.x0, s.y1]].map(([x, y]) => turnPt(pc, rot, x, y).map((v) => round(v * sc * 100) / 100));
      out.solid = { x0: min(...pts.map((p) => p[0])), y0: min(...pts.map((p) => p[1])), x1: max(...pts.map((p) => p[0])), y1: max(...pts.map((p) => p[1])) };
      if (I.turn(rot).diag) out.solidPoly = pts;
    } else out.solid = null;
    return out;
  }
  // the old sprite at a whole-step scale (icons and held sprites never become models)
  function nnScale(s, n) {
    if (!s || !s.c || n === 1) return s;
    const d = root.document.createElement("canvas"); d.width = s.c.width * n; d.height = s.c.height * n;
    const g = d.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(s.c, 0, 0, d.width, d.height);
    return Object.assign({}, s, { c: d, ax: (s.ax || 0) * n, ay: (s.ay || 0) * n, anchor: { x: (s.ax || 0) * n, y: (s.ay || 0) * n } });
  }

  // ---------------------------------------------------------------------------------------------- colour regions
  // what a piece paints with: the old painter's palette reads over every state (recorded, as the old registration did) and
  // the model's materials; items: the skin's matched ramps, counted
  function discover(pc) {
    const rec = {}, pal = lookOf(pc, "3d", null); if (!pal) return rec;
    const P = pal.pal, add = (k, n) => { const R = P[k]; if (isRamp(R) && R.length === 4) rec[k] = { n: (rec[k] ? rec[k].n : 0) + n, ramp: R }; };
    for (const st of pc.states.slice(0, 6)) {
      const sk = skinOf(pc, "3d", pc.skinOf ? pc.skinOf(st) : st); if (!sk) continue;
      for (let i = 0; i < sk.ent.length; i++) { const e = sk.ent[i]; if (e >= 0 && sk.table[e].path) add(sk.table[e].path[0], 1); }
    }
    // the model's own materials (the faces the old view never showed)
    const mats = new Set(), note = (m) => { if (typeof m === "string" && P[m]) mats.add(m); };
    const fake = new Proxy({}, { get: (t, k) => (k === "add" ? (sh, m) => { note(m); return { id: 0 }; } : k === "bill" ? () => {} : k === "turned" ? (sh) => sh : (...a) => { for (let i = 1; i < a.length; i++) if (typeof a[i] === "string") { note(a[i]); break; } return { id: 0 }; }) });
    for (const st of pc.states.slice(0, 3)) { const C0 = { rot: "S", state: st, look: LOOK_GEOM, three: true, frame: 0, style: "3d" }; try { pc.build(fake, st, C0, kitFor(fake, st, C0, null, pc)); } catch (e) { /* */ } }
    for (const m of mats) add(m, 4);
    return rec;
  }

  // ---------------------------------------------------------------------------------------------- pieces
  function def(name, spec) {
    const pc = Object.assign({ name, src: "recipe", w: 16, d: 8, solid: null, match: [], legacyS: true }, spec);
    pc._skins = new Map(); pc._maps = new Map(); pc._masks = new Map(); pc.legacy = {};
    pc.piece = { name: "w1:" + name, w: pc.w, d: pc.d, build: wrapBuild(pc) };
    RM.PIECES[name] = pc;
    return pc;
  }
  // the old registration (painter + meta) of a style, captured before ours goes over it
  function capture(pc, style) {
    const e = I.sprites[style] && I.sprites[style][pc.name];
    if (e && e.painter && !e.painter._w1) pc.legacy[style] = { painter: e.painter, meta: e.meta };
    return pc.legacy[style] || null;
  }
  function metaOf(pc, style, old) {
    const m = {};
    for (const k of Object.keys(old || {})) m[k] = old[k];
    const states = (old && old.states && old.states.length ? old.states : pc.states) || ["default"];
    Object.assign(m, { states: states.slice(), rots: ROTS8.slice(), symmetry: "none", caps: { scale: "model", pal: true }, foot: { w: pc.w, d: pc.d }, remodel: false, w1: { batch: pc.batch, src: pc.src, skinnedS: pc.legacyS !== false }, era: "1890s" }, pc.meta || {});
    if (m.solid && pc.solid) m.solid = Object.assign({}, m.solid);
    if (I.defineRegions) I.defineRegions(m, () => discover(pc), { map: pc.regionMap || {} });
    return m;
  }
  function register(pc, style) {
    const L = capture(pc, style); if (!L) return false;
    if (style === "2d" && (!FH.LOOK2 || !FH.finish2)) return false;
    pc.states = pc.states || (L.meta && L.meta.states && L.meta.states.length ? L.meta.states.slice() : ["default"]);
    const flat = pc.flatStates || [];   // (states that stay the old sprite in every view: an item's satchel icon and held sprite)
    const painter = (st, sty, rot, po) => {
      rot = rot || "S";
      const sc = (po && po.scale) || 1, ramps = po && po.ramps && Object.keys(po.ramps).length ? po.ramps : null;
      if (flat.includes(st)) return nnScale(L.painter(st, sty, "S", null), Math.max(1, Math.min(4, round(sc))));
      if (rot === "S" && (pc.legacyS === true || pc.legacyS === style) && !(pc.modelStates && pc.modelStates.includes(st)) && !ramps && (sc === 1 || pc.src === "recipe")) return L.painter(st, sty, rot, po);
      return paintModel(pc, st, style, rot, sc, ramps);
    };
    painter._w1 = true;
    I.register(style, pc.name, painter, metaOf(pc, style, L.meta));
    pc.registered = pc.registered || {}; pc.registered[style] = true;
    return true;
  }
  // a batch: its pieces in both styles (the 2D look arrives with art2d/furn-home2d.js and the old 2D painters: wait for it)
  function batch(id, names) {
    RM.BATCHES[id] = names.slice();
    for (const n of names) if (RM.PIECES[n]) RM.PIECES[n].batch = id;
    if (!root.document) return;
    const go = (style) => { let all = true; for (const n of names) { const pc = RM.PIECES[n]; if (pc && !(pc.registered && pc.registered[style]) && !register(pc, style)) all = false; } return all; };
    go("3d");
    if (!go("2d")) { let k = 0; const t = setInterval(() => { go("3d"); if (go("2d") || ++k > 400) clearInterval(t); }, 50); }
  }
  // (tools: register again after an old file re-registered its pieces)
  RM.reregister = () => { for (const pc of Object.values(RM.PIECES)) { if (pc.registered) pc.registered = {}; for (const st of ["3d", "2d"]) register(pc, st); } };
  RM.clear = () => { for (const pc of Object.values(RM.PIECES)) { pc._skins.clear(); pc._maps.clear(); pc._masks.clear(); } };
  // (QA: the model's own S view, which the farmhouse never shows, against the old painter's — how many pixels differ)
  RM.paintModel = (name, state, style, rot, sc, ramps) => { const pc = RM.PIECES[name]; return pc ? paintModel(pc, state ?? pc.states[0], style || "3d", rot || "S", sc || 1, ramps || null) : null; };
  RM.legacy = (name, state, style) => { const pc = RM.PIECES[name], L = pc && pc.legacy[style || "3d"]; return L ? L.painter(state ?? pc.states[0], style || "3d", "S", null) : null; };
  Object.assign(RM, { def, batch, register, skinOf, smapOf, resolve, idPalOf, shiftOf, ROTS8 });
})(typeof window !== "undefined" ? window : globalThis);
