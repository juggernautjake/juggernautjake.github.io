// The farm cottage, inside: the pixel-art kit for the interior (tools/house-interior.md §10), in the 3D style's look
// (3 tones lit from the upper left, a 1px dark outline round every piece, wood grain, a touch of dither where tones meet).
// The SAME recipes paint the 2D style's look through art2d/interior2d.js (flat colour with one shade, the 2D ink, ×0.6),
// so the two styles always put every board, knob and quilt patch in the same place.
//
// ---------------------------------------------------------------------------------------------- the contract
//   Village.Interior = { sprites: { "3d": {}, "2d": {} }, register(style, name, painter, meta), get(style, name, state) }
//   (defined idempotently by every interior file: art3d/interior3d.js, art2d/interior2d.js and the props files
//    art3d/interior3d-props.js, art2d/interior2d-props.js; whichever loads first creates it, the rest add to it)
//
//   register(style, name, painter, meta)
//     style    "3d" | "2d"
//     painter  (state, style) → { c: canvas, ax, ay, ...anything else to merge }   — a PURE function: it paints a fresh
//              offscreen canvas at the style's scale (3D: 1 world px = 1 art px; 2D: 0.6 art px per world px) and returns
//              it with the anchor (ax, ay) in canvas px. Called at most once per name + state (the result is cached).
//     meta     { states: ["closed", "open"] (the first is the default; omit for one look),
//                solid: { x0, y0, x1, y1 } | null   the footprint for nav, in WORLD px relative to the anchor
//                                                    (x right, y toward the camera; y1 = 0 is the front edge),
//                interact: { label: "Open the chest" } | null,
//                mount: "floor" | "wall" | "tile" | "overlay" | "overhead",   how it's placed:
//                   floor    stands on the floor; anchor = the middle of its front edge where it meets the floor
//                   wall     hangs on / stands against a back wall; anchor = its bottom middle; z = height of the anchor
//                            above the floor (world px)
//                   tile     a repeating tile (no outline, no anchor: ax = ay = 0); tile: "xy" (floors) or "x" (walls);
//                            unit: the world grid it lines up with (16 for floors)
//                   overlay  drawn over another sprite (the fire over the hearth): on: { name, dx, dy } in world px from
//                            that sprite's anchor; frames / fps when the states are animation frames
//                   overhead hangs from the top edge of the view (ceiling beams)
//                group, label (for the contact sheet), size: { w, h } (world px), on: { name, dx, dy } (sits on another
//                sprite: the jewellery box on the dresser) }
//   get(style, name, state) → { c, ax, ay, w, h, solid, states, interact, state, ...meta }   (w, h: canvas px)
//              or null if there is no such sprite. An unknown state falls back to the first one, so the cache is bounded
//              (at most one canvas per name + listed state).
//   names(style) → every registered name; recipe(name) → the shared recipe (art3d/interior3d.js only)
//
// Scale (tools/house-interior.md §2): Pip ≈ 30 px tall, Mom ≈ 42; a door 24 × 55, a single bed 26 × 44, floor planks 4 px
// running left–right, floor tiles 16 × 16. Walls are drawn 64 px tall (doors, window heads and the stairs fit; the room's
// top edge is the cut ceiling, where the overhead beams hang). Tiles are 80 world px wide (5 floor tiles) so they land on
// whole pixels in both styles (80 × 0.6 = 48).
//
// Nothing here is wired into the game yet: the contact sheet tools/interior-sheet.html loads these files on its own.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---------------------------------------------------------------------------------------------- the registry
  // (the same block in every interior file: keep them alike)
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

  // ---------------------------------------------------------------------------------------------- the registry, v2
  // (P5, tools/map-editor/PLAN.md §6.4–6.7; the contract is in tools/furniture-library.md "Contract v2"). Installed by this
  // file only — it always loads before the libraries — over the v1 block above (which stays as the fallback in every file).
  //   get(style, name, state, rot, opts)
  //     rot   one of the 8: "S", "SE", "E", "NE", "N", "NW", "W", "SW" (the way the FRONT faces; SE = toward the camera and
  //           screen-right). A piece that hasn't got that view draws the nearest it has (tie-break S, E, W, N: SE → S, NE →
  //           E, NW → W, SW → S), so old callers passing S / E / N / W or nothing get exactly what they got before.
  //     opts  { scale (0.25 … 8, snapped to buckets), pal: { region: "#rrggbb" | [4 tones] | a material name }, params:
  //           { w, d, h, … } (parametric families), tint: { hue, sat, light } (the fallback for fixed pixels) } — omitted /
  //           default options take the plain cache (unchanged); anything else goes through one LRU with a byte budget
  //           (48 MB in the game; I.setBudget(mb)).
  //   A painter is called painter(state, style, rot, popts) with popts = { scale, ramps: { materialKey: ramp }, pal, params }
  //   when meta.caps says it can (caps: { scale: "model" (re-renders crisply), pal: true (takes ramps while it paints),
  //   params: true }); otherwise the registry scales its pixels ×1…×4 nearest-neighbour and/or tints them (GPU filter, no
  //   pixel reads) and lists that in record.approx.
  //   meta.regions (lazy, not enumerable): { wood: { label, from: [material keys], primary, base: { key: ramp }, default:
  //   ramp }, fabric: …, metal: … } — the colour regions (tools/map-editor/CATALOGUE.md's standard names) found by the
  //   library's discover() (I.defineRegions); I.regions(name) reads them.
  (function registryV2() {
    if ((I._rotV || 0) >= 2) return;
    const ROTS8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"], YAW = { S: 0, SE: 45, E: 90, NE: 135, N: 180, NW: 225, W: 270, SW: 315 };
    const NEAR = { S: ["S", "E", "W", "N"], SE: ["S", "E", "W", "N"], E: ["E", "S", "N", "W"], NE: ["E", "N", "S", "W"], N: ["N", "E", "W", "S"], NW: ["W", "N", "S", "E"], W: ["W", "S", "N", "E"], SW: ["S", "W", "E", "N"] };
    function nearestRot(rot, have) {
      const h = have && have.length ? have : ["S"], r = rot || "S"; if (h.includes(r)) return r;
      for (const q of NEAR[r] || NEAR.S) if (h.includes(q)) return q;
      return h[0];
    }
    // the turn for a rotation: model (x, y) (front = +y at S) → world (x right, y toward the camera) and back
    const r6 = (v) => Math.round(v * 1e6) / 1e6 + 0;
    function turn(rot) {
      const a = ((YAW[rot] ?? 0) * Math.PI) / 180, c = r6(Math.cos(a)), s = r6(Math.sin(a));
      return { rot, a, c, s, diag: (YAW[rot] ?? 0) % 90 !== 0, f: (x, y) => [x * c + y * s, -x * s + y * c], i: (X, Y) => [X * c - Y * s, X * s + Y * c] };
    }
    // the turned footprint's box (w across, d deep), and a model point (from the footprint's middle, y toward its front, z
    // up) → world px from the anchor (the middle of the turned footprint's front edge on the floor)
    const footAt = (foot, rot) => { const t = turn(rot); return { w: r6(Math.abs(foot.w * t.c) + Math.abs(foot.d * t.s)), d: r6(Math.abs(foot.w * t.s) + Math.abs(foot.d * t.c)) }; };
    const r2 = (v) => Math.round(v * 100) / 100 + 0;
    function toAnchor(foot, rot, x, y, z) { const t = turn(rot), f = footAt(foot, rot), p = t.f(x, y); return { x: r2(p[0]), y: r2(p[1] - f.d / 2), z: r2(z || 0) }; }
    // the footprint's corners (world px from the anchor) for collision at a diagonal (an oriented box, not its bounds)
    function footPoly(foot, rot) { const t = turn(rot), f = footAt(foot, rot); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const p = t.f(u * foot.w / 2, v * foot.d / 2); return [r2(p[0]), r2(p[1] - f.d / 2)]; }); }
    // a compass direction turned with the piece ("N" for a chair facing S, turned to E → "W")
    const dirAt = (dir, rot) => ROTS8[((((YAW[dir] ?? 0) + (YAW[rot] ?? 0)) % 360) / 45 + 8) % 8];

    // ---- ramps from one colour (OKLCH; the same rules as the editor's tools/map-editor/src/ramp.js): the light tone a
    // little lighter and warmer, the shadow and deep darker and toward the ink's cool violet; never pure black or white;
    // earth tones' chroma capped unless it's a glow. Village.Ramp = { from(hex, { glow }), shift(picked, prim, sec), … }
    const Ramp = V.Ramp = V.Ramp || (function () {
      const INK_H = 300, WARM_H = 85;
      const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
      const srgb = (c) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, v)) * 255); };
      const rgb = (hex) => { const h = String(hex).replace("#", ""), f = h.length === 3 ? h.split("").map((q) => q + q).join("") : h; return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)]; };
      const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
      function ok(h) {
        const [r, g, b] = rgb(h).map(lin);
        const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
        const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
        return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
      }
      function lab(L, C, H) { const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180), l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]; }
      const inGamut = (L, C, H) => lab(L, C, H).every((x) => x >= -0.0005 && x <= 1.0005);
      const toward = (h, t, f) => { const d = ((t - h + 540) % 360) - 180; return (h + d * f + 360) % 360; };
      function tone(L, C, H) { L = Math.max(0.12, Math.min(0.97, L)); let c = C; while (c > 0 && !inGamut(L, c, H)) c -= 0.004; return hex(...lab(L, Math.max(0, c), H).map(srgb)); }
      const memo = new Map();
      function from(h, o) {
        const glow = Boolean(o && o.glow), key = h + (glow ? "!" : ""); if (memo.has(key)) return memo.get(key);
        const [L, C0, H] = ok(h), C = glow ? C0 : Math.min(C0, 0.19), grey = C < 0.025;
        // (P5 step 5.3: the constants fitted to the game's own hand-made ramps, tools/map-editor/tests/ramps.cjs — mean ΔE 2.9:
        // the light a touch lighter and warmer, the shadow and deep darker and less saturated, their hue held nearly still)
        const R = [tone(L + 0.12, C * 0.95, grey ? H : toward(H, WARM_H, 0.05)), tone(L, C, H), tone(L - 0.12, C * 0.9, toward(H, INK_H, grey ? 0.3 : 0.03)), tone(L - 0.25, Math.max(C * 0.7, grey ? 0.02 : 0), toward(H, INK_H, 0.05))];
        if (memo.size > 600) memo.clear(); memo.set(key, R); return R;
      }
      // a second material of a region keeps its distance from the first (a lighter wood stays lighter after a recolour)
      function shift(picked, prim, sec, glow) {
        const [Lp, Cp, Hp] = ok(prim[1]), [Ls, Cs, Hs] = ok(sec[1]), [L, C, H] = ok(picked[1]);
        return from(tone(L + (Ls - Lp), Cp > 0.012 ? C * Math.min(2, Cs / Cp) : Cs, (H + Hs - Hp + 360) % 360), { glow });
      }
      const isRamp = (v) => Array.isArray(v) && v.length === 4 && v.every((q) => typeof q === "string" && /^#[0-9a-f]{6}$/i.test(q));
      const dE = (a, b) => { const [L1, C1, H1] = ok(a), [L2, C2, H2] = ok(b), q = Math.PI / 180; return Math.hypot(L1 - L2, C1 * Math.cos(H1 * q) - C2 * Math.cos(H2 * q), C1 * Math.sin(H1 * q) - C2 * Math.sin(H2 * q)) * 100; };
      return { from, shift, isRamp, oklch: ok, deltaE: dE, rgb, hex };
    })();

    // ---- colour regions (CATALOGUE "The colour-region standard"): a library's discover() lists the material keys a piece
    // paints with ({ key: { n (how much), ramp } }); they're named by the standard, and keys of one region that don't look
    // alike get numbered regions (a rug's rust, indigo and mustard wools: fabric, fabric2, fabric3)
    const STD = [
      [/^(milkBlue|lacquer|barnRed|paint)/i, "paint"],
      [/^(pine|oak|walnut|cherry|cedar|wood|beam|plank|door|floor|rosewood|maple|mahogany|birch|hickory|teak|barn|log|bark|club)/i, "wood"],
      [/^(fab|velvet|redVel|baize|felt|gingham|check|calico|tick|upholst|cushion|quilt|rug|wool|rust|madder|indigo|navy|moss|mustard|plum|rose|sage|red|blue|green|brown|dress|tunic|cap|bandana|leather|rush|sacking|rope|wicker|willow|broom|straw|flax|fleece)/i, "fabric"],
      [/^(iron|blackIron|brass|copper|tin|steel|pewter|nickel|galv|zinc|gilt|gold|silver|metal)/i, "metal"],
      [/^(stone|cstone|marble|slate|brick|mortar|hearthstone|earth)/i, "stone"],
      [/^(sheet|pillow|linen|lace|cream|cotton|plaster)/i, "linen"],
      [/^(china|enamel|crock|slip|gw|cobalt|terracotta|ware|milkglass|ceramic|porcelain)/i, "ceramic"],
      [/^(glass|mirror|ice|frost)/i, "glass"],
      [/^(fire|flame|ember|glow|amber)/i, "flame"],
      [/^(ink|soot|ash|char|skin|night|white|dark|out)/i, "fixed"],
    ];
    const stdOf = (k) => { for (const [re, r] of STD) if (re.test(k)) return r; return "contents"; };
    const LABEL = { wood: "Wood", paint: "Paint", fabric: "Fabric", linen: "Linen", trim: "Trim", metal: "Metal", stone: "Stone", ceramic: "Ceramic", glass: "Glass", flame: "Flame", contents: "Contents", detail: "Detail" };
    function nameRegions(found, opt) {
      opt = opt || {};
      const list = Object.entries(found).filter(([k, v]) => v && Ramp.isRamp(v.ramp) && !(opt.skip || []).includes(k)).sort((a, b) => b[1].n - a[1].n);
      const out = {}, groups = {}, taken = new Set(Object.keys(opt.extra || {}));
      const free = (std) => { let i = 1, nm = std; while (taken.has(nm)) nm = std + ++i; taken.add(nm); return nm; };
      for (const [k, v] of list) {
        const std = (opt.map && opt.map[k]) || stdOf(k); if (std === "fixed") continue;
        const gs = groups[std] = groups[std] || [];
        // join a group of the same standard whose first ramp looks alike (woods of one piece), else start a numbered one
        let g = opt.map && opt.map[k] ? gs[0] : gs.find((q) => Ramp.deltaE(q.base[q.primary][1], v.ramp[1]) < 13);
        if (!g) { g = { name: free(std), std, from: [], primary: k, base: {}, n: 0 }; gs.push(g); }
        g.from.push(k); g.base[k] = v.ramp; g.n += v.n;
      }
      for (const gs of Object.values(groups)) for (const g of gs) out[g.name] = { label: (LABEL[g.std] || g.std) + (g.name !== g.std ? " " + g.name.slice(g.std.length) : "") + " (" + g.from.join(", ") + ")", std: g.std, from: g.from, primary: g.primary, base: g.base, default: g.base[g.primary], glow: g.std === "flame" };
      if (opt.extra) Object.assign(out, opt.extra);
      return out;
    }
    // meta.regions as a lazy, non-enumerable getter (so get()'s copies of the meta never pay for it)
    I.defineRegions = function (meta, discover, opt) {
      let v = null;
      Object.defineProperty(meta, "regions", { configurable: true, enumerable: false, get() { if (!v) { try { v = nameRegions(discover() || {}, opt); } catch (err) { console.warn("regions", err); v = {}; } } return v; } });
      return meta;
    };
    I.nameRegions = nameRegions; I.stdRegion = stdOf;
    // for painters that copy their palette (no recording possible): paint(st, rot) each state, count the pixels that are a
    // tone of each named ramp of pal (editor / sheet only: it reads pixels once per asset)
    I.discoverByPixels = function (paint, pal, states, rots) {
      const tones = new Map();
      for (const [k, R] of Object.entries(pal)) if (Ramp.isRamp(R)) for (const hx of R) { const [r, g, b] = Ramp.rgb(hx), key = (r << 16) | (g << 8) | b; if (!tones.has(key)) tones.set(key, []); tones.get(key).push(k); }
      const rec = {};
      for (const st of (states && states.length ? states : ["default"]).slice(0, 6)) for (const rot of rots || ["S"]) {
        const s = paint(st, rot); if (!s || !s.c) continue;
        const d = s.c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, s.c.width, s.c.height).data;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const ks = tones.get((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); if (ks) for (const k of ks) rec[k] = { n: (rec[k] ? rec[k].n : 0) + 1 / ks.length, u: (rec[k] ? rec[k].u : 0) + (ks.length === 1 ? 1 : 0), ramp: pal[k] }; }
      }
      // (a ramp seen only through tones it shares with other ramps isn't painted: recolouring it would change nothing)
      for (const k of Object.keys(rec)) { if (rec[k].n < 3 || !rec[k].u) delete rec[k]; else delete rec[k].u; }
      return rec;
    };
    I.regions = (name) => { const e = (I.sprites["3d"] && I.sprites["3d"][name]) || (I.sprites["2d"] && I.sprites["2d"][name]); return e ? e.meta.regions || null : null; };
    // a recording palette: every material key read while a piece builds / paints (for discover())
    I.recorder = function (pal, rec) { return new Proxy(pal, { get(t, k) { const v = t[k]; if (typeof k === "string" && Ramp.isRamp(v)) rec[k] = { n: (rec[k] ? rec[k].n : 0) + 1, ramp: v }; return v; } }); };
    // region overrides → material ramps: { region: "#hex" | ramp | name } → { materialKey: ramp }
    const named = (n) => { for (const p of I._pals || []) { const v = p && p[n]; if (Ramp.isRamp(v)) return v; } return null; };
    I.addPalette = (pal) => { (I._pals = I._pals || []).push(pal); };
    // (TEX, shared/texmap.js: a texture spec { tex, … } → a textured ramp: the piece paints the material's texels in its own light)
    function rampOf(val, glow) { if (Ramp.isRamp(val)) return val; if (val && typeof val === "object" && V.TexMap && V.TexMap.isSpec(val)) return V.TexMap.ramp(val); if (typeof val === "string" && /^#[0-9a-f]{6}$/i.test(val)) return Ramp.from(val, { glow }); return typeof val === "string" ? named(val) : null; }
    function rampsFor(meta, pal) {
      const R = meta.regions || {}, out = {};
      for (const rk of Object.keys(pal)) {
        const reg = R[rk], picked = rampOf(pal[rk], (reg && reg.glow) || /fire|flame|glow|ember/i.test(rk)); if (!picked) continue;
        if (!reg) { out[rk] = picked; continue; }   // (a raw material key works too)
        for (const k of reg.from) out[k] = k === reg.primary || !reg.base[k] || picked.tex ? picked : Ramp.shift(picked, reg.base[reg.primary], reg.base[k], reg.glow);
      }
      return out;
    }
    I.rampsFor = rampsFor;

    // ---- options and the variant cache (an LRU with a byte budget)
    const bucket = (s) => { s = Math.max(0.25, Math.min(8, +s || 1)); return s <= 2 ? Math.round(s * 8) / 8 : Math.round(s * 4) / 4; };
    const stable = (v) => (v == null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(stable).join(",") + "]" : "{" + Object.keys(v).sort().filter((k) => v[k] != null).map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}");
    const clean = (o) => { if (!o || typeof o !== "object") return null; const r = {}; let n = 0; for (const k of Object.keys(o)) if (o[k] != null && o[k] !== "") { r[k] = o[k]; n++; } return n ? r : null; };
    function normOpts(o) {
      if (!o || typeof o !== "object") return null;
      const scale = bucket(o.scale ?? 1), pal = clean(o.pal), params = clean(o.params), t = o.tint;
      const tint = t && ((t.hue || 0) % 360 !== 0 || (t.sat ?? 100) !== 100 || (t.light ?? 100) !== 100) ? { hue: t.hue || 0, sat: t.sat ?? 100, light: t.light ?? 100 } : null;
      if (scale === 1 && !pal && !params && !tint) return null;
      return { scale, pal, params, tint, key: scale + "|" + (pal ? stable(pal) : "") + "|" + (params ? stable(params) : "") + "|" + (tint ? stable(tint) : "") };
    }
    const L = I._v2 = { budget: 48 * 1048576, bytes: 0, map: new Map(), hit: 0, miss: 0, evicted: 0 };
    const bytesOf = (r) => (r.c ? r.c.width * r.c.height * 4 : 0) + (r.over ? r.over.width * r.over.height * 4 : 0);
    I.setBudget = (mb) => { L.budget = Math.max(4, +mb || 48) * 1048576; trim(); };
    function trim() { while (L.bytes > L.budget && L.map.size > 1) { const [k0, v0] = L.map.entries().next().value; L.map.delete(k0); L.bytes -= v0._bytes || 0; L.evicted++; } }
    I.cacheStats = () => ({ plain: I._cache.size, variants: L.map.size, mb: Math.round((L.bytes / 1048576) * 10) / 10, budgetMb: L.budget / 1048576, hit: L.hit, miss: L.miss, evicted: L.evicted });
    I.clearVariants = () => { L.map.clear(); L.bytes = 0; };
    const reg0 = I.register;   // (re-registering a name drops its variants too)
    I.register = function (style, name, painter, meta) {
      reg0.call(I, style, name, painter, meta);
      const pre = style + "|" + name + "|"; for (const k of [...L.map.keys()]) if (k.startsWith(pre)) { L.bytes -= L.map.get(k)._bytes || 0; L.map.delete(k); }
    };
    // geometry in the meta that grows with the scale (world px; sprite px fields too)
    const GEO = ["seat", "seats", "surface", "places", "lie", "lieAll", "play", "playAll", "foot", "size", "seatAt"], NUM = /^(x|y|z|x0|y0|x1|y1|w|d|h|sx|sy|hx|hy|len|dx|dy|dz)$/;
    function scaleGeo(v, s) { if (Array.isArray(v)) return v.map((q) => (typeof q === "number" ? q * s : scaleGeo(q, s))); if (!v || typeof v !== "object") return v; const o = {}; for (const k of Object.keys(v)) o[k] = typeof v[k] === "number" && NUM.test(k) ? r2(v[k] * s) : typeof v[k] === "object" ? scaleGeo(v[k], s) : v[k]; return o; }
    const scaleBox = (b, s) => (b ? { x0: b.x0 * s, y0: b.y0 * s, x1: b.x1 * s, y1: b.y1 * s } : b);
    function canvasOf(w, h) { const c = root.document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
    function nn(c, n) { if (!c) return c; const d = canvasOf(c.width * n, c.height * n), g = d.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, d.width, d.height); return d; }
    function tinted(c, t) { if (!c) return c; const d = canvasOf(c.width, c.height), g = d.getContext("2d"); g.filter = "hue-rotate(" + t.hue + "deg) saturate(" + t.sat / 100 + ") brightness(" + t.light / 100 + ")"; g.drawImage(c, 0, 0); g.filter = "none"; return d; }
    function plainGet(style, name, e, st, states, rots, rt) {
      const key = style + "|" + name + "|" + st + "|" + rt;
      let r = I._cache.get(key);
      if (!r) {
        const out = e.painter(st, style, rt) || {};
        r = Object.assign({ solid: null, interact: null }, e.meta, out, { states, state: st, rots, rot: rt, name, style });
        if (r.c) { r.w = r.c.width; r.h = r.c.height; }
        I._cache.set(key, r);
      }
      return r;
    }
    I.get = function (style, name, state, rot, opts) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) return null;
      const m = e.meta, states = m.states && m.states.length ? m.states : ["default"];
      const st = states.includes(state) ? state : states[0];
      const rots = m.rots && m.rots.length ? m.rots : ["S"], rt = nearestRot(rot, rots);
      const o = normOpts(opts);
      if (!o) return plainGet(style, name, e, st, states, rots, rt);
      const key = style + "|" + name + "|" + st + "|" + rt + "|" + o.key;
      let r = L.map.get(key);
      if (r) { L.map.delete(key); L.map.set(key, r); L.hit++; return r; }
      L.miss++;
      const caps = m.caps || {}, approx = [];
      const sM = caps.scale === "model" ? o.scale : 1, ramps = o.pal && caps.pal ? rampsFor(m, o.pal) : null, params = o.params && caps.params ? o.params : null;
      if (o.pal && !caps.pal) approx.push(o.tint ? "colours: tint (no colour regions)" : "colours: no colour regions (use a tint)");
      if (o.params && !caps.params) approx.push("params: not parametric");
      let out;
      if (sM !== 1 || (ramps && Object.keys(ramps).length) || params) out = Object.assign({}, e.painter(st, style, rt, { scale: sM, ramps: ramps || {}, pal: o.pal, params: params || null }) || {}, { _own: true });
      else out = Object.assign({}, plainGet(style, name, e, st, states, rots, rt));
      // nearest-neighbour steps for painters that can't re-render at a size (×1 … ×4; never below 1)
      const n = caps.scale === "model" ? 1 : Math.max(1, Math.min(4, Math.round(o.scale)));
      if (caps.scale !== "model" && o.scale !== 1) approx.push(n === o.scale ? "scale ×" + n + " (nearest-neighbour: fixed pixels)" : "scale ×" + n + " (asked " + o.scale + "; fixed pixels scale in whole steps)");
      if (n > 1) { out.c = nn(out.c, n); if (out.over) out.over = nn(out.over, n); out.ax = (out.ax || 0) * n; out.ay = (out.ay || 0) * n; if (out.anchor) out.anchor = { x: out.ax, y: out.ay }; out.solid = scaleBox(out.solid, n); }
      if (o.tint) { out.c = tinted(out.c, o.tint); if (out.over) out.over = tinted(out.over, o.tint); if (caps.pal && !o.pal) approx.push("tint (whole sprite)"); }
      const s = sM * n;
      r = Object.assign({ solid: null, interact: null }, m, out, { states, state: st, rots, rot: rt, name, style, scale: s, pal: o.pal, params, approx });
      if (s !== 1) for (const k of GEO) if (m[k] != null && !(out._own && k in out)) r[k] = scaleGeo(m[k], s);
      if (s !== 1 && out._own && out.solid === undefined && m.solid) r.solid = scaleBox(m.solid, sM);
      delete r._own;
      if (r.c) { r.w = r.c.width; r.h = r.c.height; }
      r._bytes = bytesOf(r); L.bytes += r._bytes; L.map.set(key, r); trim();
      return r;
    };
    Object.assign(I, { _rotV: 2, ROTS8, YAW, NEAR, nearestRot, turn, footAt, toAnchor, footPoly, dirAt, scaleBucket: bucket, normOpts });
  })();

  // ---------------------------------------------------------------------------------------------- the paint kit
  // A buffer in WORLD px, painted at the look's scale k (3D 1, 2D 0.6): every shape lands on the pixels it covers (a rect
  // at least one pixel), so thin things survive the 2D squeeze. mark() … out() puts the look's 1px ink round whatever was
  // painted in between (also where it overlaps an earlier piece: the inner lines).
  const hexCache = new Map();
  function col(c) {
    if (typeof c === "number") return c;
    let v = hexCache.get(c);
    if (v === undefined) { const h = c.replace("#", ""); v = ((255 << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0; hexCache.set(c, v); }
    return v;
  }
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  function rng(seed) { let s = (Math.abs(Math.floor(seed)) * 9301 + 49297) % 233280 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

  function buf(look, w, h, opt) {
    opt = opt || {};
    const k = look.k, tile = !!opt.tile, m = tile ? 0 : 1;
    const W = tile ? Math.round(w * k) : Math.ceil(w * k) + 2, H = tile ? Math.round(h * k) : Math.ceil(h * k) + 2;
    const px = new Uint32Array(W * H);
    const P = (v) => Math.floor(v * k + 1e-6) + m;          // world → canvas px
    const wc = (X) => (X - m + 0.5) / k;                     // canvas px → world (its centre)
    let snap = null;
    const B = {
      look, k, W, H, px, P, wc, three: look.three, M: look.pal, tileMode: tile,
      put(X, Y, c) {
        if (c == null || c === false) return;
        if (tile) { X = ((X % W) + W) % W; Y = ((Y % H) + H) % H; } else if (X < 0 || Y < 0 || X >= W || Y >= H) return;
        px[Y * W + X] = col(c);
      },
      get(X, Y) { return X < 0 || Y < 0 || X >= W || Y >= H ? 0 : px[Y * W + X]; },
      set(x, y, c) { B.put(P(x), P(y), c); },
      // fill: a colour, or (wx, wy, X, Y, u, v) → colour (u, v: 0..1 across the rect)
      rect(x0, y0, x1, y1, fill) {
        const X0 = P(x0), Y0 = P(y0), X1 = Math.max(X0 + 1, P(x1)), Y1 = Math.max(Y0 + 1, P(y1)), fn = typeof fill === "function";
        for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) B.put(X, Y, fn ? fill(wc(X), wc(Y), X, Y, (X - X0 + 0.5) / (X1 - X0), (Y - Y0 + 0.5) / (Y1 - Y0)) : fill);
      },
      // fill: a colour, or (wx, wy, X, Y, u, v) → colour (u, v: −1..1 across the ellipse)
      ell(cx, cy, rx, ry, fill) {
        const fn = typeof fill === "function"; let n = 0;
        const X0 = Math.floor((cx - rx) * k) + m - 1, X1 = Math.ceil((cx + rx) * k) + m + 1, Y0 = Math.floor((cy - ry) * k) + m - 1, Y1 = Math.ceil((cy + ry) * k) + m + 1;
        for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) { const u = (wc(X) - cx) / rx, v = (wc(Y) - cy) / ry; if (u * u + v * v <= 1) { n++; B.put(X, Y, fn ? fill(wc(X), wc(Y), X, Y, u, v) : fill); } }
        if (!n) B.put(P(cx), P(cy), fn ? fill(cx, cy, P(cx), P(cy), 0, 0) : fill);
      },
      // a polygon [[x, y], …] (world), filled where the pixel's centre is inside
      poly(pts, fill) {
        const fn = typeof fill === "function", xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
        const X0 = P(Math.min(...xs)) - 1, X1 = P(Math.max(...xs)) + 1, Y0 = P(Math.min(...ys)) - 1, Y1 = P(Math.max(...ys)) + 1;
        for (let Y = Y0; Y <= Y1; Y++) for (let X = X0; X <= X1; X++) {
          const x = wc(X), y = wc(Y); let inside = false;
          for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], b = pts[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside; }
          if (inside) B.put(X, Y, fn ? fill(x, y, X, Y) : fill);
        }
      },
      // a 1px line (in canvas px) from world point to world point; c: colour or (i, n, X, Y) → colour
      line(x0, y0, x1, y1, c) {
        let X = P(x0), Y = P(y0); const X1 = P(x1), Y1 = P(y1), dx = Math.abs(X1 - X), sx = X < X1 ? 1 : -1, dy = -Math.abs(Y1 - Y), sy = Y < Y1 ? 1 : -1, n = Math.max(dx, -dy);
        let err = dx + dy;
        for (let i = 0; i <= 4000; i++) { B.put(X, Y, typeof c === "function" ? c(i, n, X, Y) : c); if (X === X1 && Y === Y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; X += sx; } if (e2 <= dx) { err += dx; Y += sy; } }
      },
      mark() { snap = px.slice(); },
      // the ink round what was painted since mark(), onto pixels that were left as they were
      out(c) {
        if (!snap) return; const s = snap, v = col(c || look.OUT), add = [];
        for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
          const i = Y * W + X; if (px[i] !== s[i]) continue;
          if ((X > 0 && px[i - 1] !== s[i - 1]) || (X < W - 1 && px[i + 1] !== s[i + 1]) || (Y > 0 && px[i - W] !== s[i - W]) || (Y < H - 1 && px[i + W] !== s[i + W])) add.push(i);
        }
        for (const i of add) px[i] = v; snap = null;
      },
      // a tone of a 4-tone ramp [light, base, shadow, deep] for a light amount a (0 dark … 1 lit). The 3D look dithers a
      // checker just where two tones meet; the 2D look snaps
      tone(R, a, X, Y) {
        if (R.tex && V.TexMap) return V.TexMap.screen(R, a, X, Y, B);   // (a textured ramp: shared/texmap.js)
        if (look.three) a += ((X + Y) & 1) ? 0.035 : -0.035;
        return a > 0.72 ? R[0] : a > 0.4 ? R[1] : a > 0.13 ? R[2] : R[3];
      },
      T(R, a) { return (wx, wy, X, Y) => B.tone(R, a, X, Y); },
      // a rounded thing lit from the upper left (for ell): base light, how strong the roll-off is
      sh(R, a = 0.55, s = 0.3) { return (wx, wy, X, Y, u, v) => B.tone(R, a + s * (-u * 0.8 - v) + (u * u + v * v > 0.75 ? -0.12 : 0), X, Y); },
      // a board with real grain (3D: wavy streaks, the odd knot; 2D: a few grain dashes), a lit top/left bevel and a dark
      // bottom/right edge. o: { vert, a (base light), seed, bevel, knots }
      board(x0, y0, x1, y1, R, o) {
        o = o || {};
        const X0 = P(x0), Y0 = P(y0), X1 = Math.max(X0 + 1, P(x1)), Y1 = Math.max(Y0 + 1, P(y1)), vert = !!o.vert, base = o.a ?? 0.5, sd = o.seed ?? 1;
        const A = vert ? X1 - X0 : Y1 - Y0, bev = o.bevel ?? A > 2;
        for (let Y = Y0; Y < Y1; Y++) for (let X = X0; X < X1; X++) {
          const al = vert ? wc(Y) : wc(X), ac = vert ? X - X0 : Y - Y0;
          let a = base;
          if (look.three) { const wave = Math.sin(al * 0.23 + ac * 1.7 + sd) + Math.sin(al * 0.071 + sd * 2); if (Math.abs(wave) < 0.18) a -= 0.3; else if (wave > 1.35) a += 0.26; }
          else if (hash(Math.floor(al / 5) + sd * 13, ac + sd) > 0.84 && Math.floor(al) % 5 < 3) a -= 0.3;
          if (bev) { if (ac === 0) a = Math.max(a, base + 0.3); else if (ac === A - 1) a = base - 0.34; }
          B.put(X, Y, B.tone(R, a, X, Y));
        }
        if (o.knots !== false) {
          const len = vert ? y1 - y0 : x1 - x0;
          if (len > 16 && A >= 3) { const r = rng(sd * 31 + 5), n = Math.floor(len / 26) + (r() < 0.5 ? 1 : 0); for (let i = 0; i < n; i++) { const t = 0.15 + r() * 0.7, kx = vert ? (x0 + x1) / 2 : x0 + (x1 - x0) * t, ky = vert ? y0 + (y1 - y0) * t : (y0 + y1) / 2; B.set(kx, ky, R[3]); if (look.three) { B.set(kx + (vert ? 0 : 1), ky + (vert ? 1 : 0), R[2]); B.set(kx - (vert ? 0 : 1), ky - (vert ? 1 : 0), R[0]); } } }
        }
      },
      // plaster: warm and softly mottled (periodic in 80 px, so wall tiles repeat cleanly)
      plaster(x0, y0, x1, y1, R, base = 0.55) {
        B.rect(x0, y0, x1, y1, (x, y, X, Y) => {
          const t = 2 * Math.PI / 80, n = Math.sin(x * t * 9 + y * 1.7) + Math.sin(x * t * 3 - y * 0.53) * 1.3;
          let a = base;
          if (look.three) { if (n > 1.6) a += 0.22; else if (n < -1.75) a -= 0.2; if (hash(Math.floor(x) % 80, Math.floor(y)) > 0.985) a -= 0.25; }
          else if (hash(Math.floor(x / 3) % 27, Math.floor(y / 3)) > 0.9) a -= 0.2;
          return B.tone(R, a, X, Y);
        });
      },
      canvas() {
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const g = c.getContext("2d"), id = g.createImageData(W, H); new Uint32Array(id.data.buffer).set(px); g.putImageData(id, 0, 0);
        return c;
      },
    };
    return B;
  }

  // ---------------------------------------------------------------------------------------------- the palette (3D)
  // ramps are [light, base, shadow, deep]; the wood, plaster, stone and thatch are the cottage's own (art3d/scenery3d.js)
  // and the bedroom's (cutscene.js), so the inside matches the outside and the storm scene
  const MAT = {
    plaster: ["#fff6e2", "#f0e0bf", "#d4bf98", "#a8916c"], plasterUp: ["#fbefd8", "#ead8b4", "#cdb38a", "#a08660"],
    beam: ["#b07a52", "#8a5a38", "#6a4228", "#45281a"], plank: ["#d8ae7c", "#b88a58", "#93683e", "#5e3f24"],
    floorG: ["#c8955f", "#a67646", "#835832", "#5c3d24"], floorU: ["#cd9a66", "#ad7c4c", "#8a5e38", "#634229"],
    door: ["#b47e4e", "#94603a", "#724628", "#4a2c1a"], wood: ["#b07a48", "#8f5f36", "#6c4527", "#4a2e1a"], woodL: ["#c68e58", "#a87344", "#82552f", "#5c3a20"],
    pine: ["#e8c48e", "#d0a46a", "#a87c48", "#7a5630"], walnut: ["#9a6a4a", "#764c34", "#563424", "#3a2018"],
    cedar: ["#e0966c", "#bd7050", "#935238", "#623424"], milkBlue: ["#a8c2c2", "#86a4a8", "#64828a", "#465e68"], lacquer: ["#d0605a", "#a8403e", "#7a2c30", "#4e1a22"],
    stone: ["#c8c4cc", "#a29ea8", "#7c7884", "#56525e"], mortar: "#8e8a94",
    soot: ["#5a4c50", "#3a3036", "#261e24", "#161014"], brick: ["#b8705a", "#965444", "#704034", "#4a2824"],
    iron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"], blackIron: ["#6e6c7c", "#4c4a58", "#34323e", "#211f2a"], brass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"],
    sheet: ["#fbf6ea", "#ece2cc", "#d2c4a6", "#a8977a"], pillow: ["#fffbf2", "#f0e8d6", "#d8ccb2", "#b4a68a"], cream: ["#fff4dc", "#f2e2c0", "#d8c49c", "#a8946e"],
    paper: ["#fbf6e4", "#efe6c8", "#d8cca6", "#a89a78"], linen: ["#f6efdc", "#e6dcc2", "#c8ba9a", "#9a8c70"],
    thatch: ["#f4d88c", "#ddb866", "#b48a46", "#7e5c2e"],
    fire: ["#fff6c0", "#ffd24a", "#ff9a30", "#d8542a"], ember: ["#ffc860", "#ff8a3a", "#c84a2a", "#6a2a22"], ash: ["#d8d2d0", "#aaa2a2", "#7c7476", "#544c50"],
    dark: ["#8a6a58", "#6a4e42", "#4e3832", "#36262a"],
    sky: { day: ["#e8f8ff", "#b8e2f8", "#8cc4e8", "#6aa4d4"], night: ["#5a6aa4", "#36447a", "#232c56", "#151a38"], rain: ["#c8d2dc", "#a2b0c0", "#7e8ea2", "#5c6a80"] },
    hedge: { day: ["#9ad06a", "#6aa84a", "#4c8a3c", "#356a34"], night: ["#3a4a5a", "#2a3646", "#1e2836", "#141c28"], rain: ["#8aa880", "#6a8a66", "#53705a", "#3e5446"] },
    gingham: ["#fff2ea", "#e8706a", "#b84a48", "#7e2e34"], sage: ["#d4e4bc", "#a8c08a", "#7e9a66", "#566e48"], rose: ["#fde0e6", "#eeaabc", "#cc7c94", "#94506a"],
    blue: ["#8eb0e0", "#6a8ac8", "#4e6aa0", "#36497a"], lace: ["#ffffff", "#f6f0e4", "#dcd2be", "#aca08a"],
    quilt: [["#e8847c", "#d46a64", "#a84a4a"], ["#f8dc96", "#f0c878", "#c89a50"], ["#9ab4e8", "#7a9ad8", "#5470b0"], ["#a4d08a", "#88b870", "#5e8c4e"], ["#f0b478", "#e09a58", "#b0703a"], ["#c49ad8", "#a87ac0", "#7e5698"]],
    ring: ["#f4a4b4", "#9cc0ec", "#f6dc80", "#a8d898", "#c8a8e8"],
    rug: [["#d8744e", "#c8603e", "#9a4a32"], ["#ecba6a", "#e0a656", "#b08040"], ["#869cc4", "#6f86ae", "#526890"], ["#b05a48", "#9a4a3a", "#743428"], ["#f8e0a0", "#f0d08a", "#c8a868"], ["#8ab070", "#6e9a58", "#527842"]],
    tunic: ["#a0c070", "#7a9a52", "#5a7a3c", "#3e5628"], cap: ["#f08080", "#d25a5a", "#a03e44", "#6e2a32"], bandana: ["#c3b4ff", "#9886ec", "#6857bd", "#433685"],
    club: ["#bd8250", "#8f5a33", "#663d24", "#43261a"], clubGrip: ["#e2c48e", "#c09a64", "#8a6a42", "#55402a"],
    leaf: ["#b6e07a", "#86c056", "#5c9a44", "#3a6c38"], dress: { calico: ["#a8c4ec", "#7898d0", "#5670a8", "#3c4e7c"], rose: ["#f6b8c0", "#e08c9c", "#b86476", "#844456"], green: ["#c4dca0", "#98b874", "#6e9054", "#4c6a3c"], sunday: ["#ffffff", "#f2ecdf", "#d6cdb8", "#a8a08c"] },
    book: [["#d26a6a", "#a84848"], ["#6a8ad0", "#4a62a0"], ["#7ab870", "#528848"], ["#e0b45a", "#a8803a"], ["#a87ac0", "#7e5698"]],
    glow: "#ffd27a", white: "#ffffff", ink: "#2a2236",
  };
  const LOOK3 = { id: "3d", k: 1, three: true, OUT: "#1d1630", pal: MAT };

  // ---------------------------------------------------------------------------------------------- recipes
  const RECIPES = {};
  function def(name, meta, paint) { RECIPES[name] = { name, meta, paint }; }
  // paint one recipe in a look → { c, ax, ay, ... }
  function paintRecipe(name, state, look) {
    const r = RECIPES[name]; if (!r) return null;
    const m = r.meta, tile = m.mount === "tile";
    const B = buf(look, m.w, m.h, { tile });
    const extra = r.paint(B, state, B.M) || {};
    return Object.assign({ c: B.canvas(), ax: tile ? 0 : B.P(m.ax ?? m.w / 2), ay: tile ? 0 : B.P(m.ay ?? m.h) }, extra);
  }
  // the public part of a recipe's meta (what get() hands back)
  function publicMeta(m) {
    const o = {}; for (const key of Object.keys(m)) if (!["w", "h", "ax", "ay"].includes(key)) o[key] = m[key];
    o.size = { w: m.w, h: m.h }; return o;
  }

  // ---- shared shapes ------------------------------------------------------------------------------------------
  // a 3/4 box (seen from the front and a little above): the top face (d deep, grain running left–right), the front face
  // (h tall) with its lit lip and a shaded right edge; (x0, yb): the front face's bottom-left. Returns the rows.
  function box(B, x0, yb, w, d, h, R, o) {
    o = o || {};
    const yf = yb - h, yt = yf - d;
    if (d > 0) B.board(x0, yt, x0 + w, yf, R, { a: o.topA ?? 0.8, seed: o.seed ?? 3, bevel: false, knots: o.knots });
    if (o.front) B.rect(x0, yf, x0 + w, yb, o.front); else B.board(x0, yf, x0 + w, yb, R, { a: o.frontA ?? 0.5, seed: (o.seed ?? 3) + 7, bevel: false, vert: !!o.vertFront, knots: o.knots });
    if (d > 0) B.rect(x0, yf, x0 + w, yf + 1, B.T(R, 0.95));                       // the lit edge where top meets front
    B.rect(x0 + w - 1, yt, x0 + w, yb, B.T(R, 0.25));                               // the shaded right edge
    if (h > 3) B.rect(x0, yb - 1, x0 + w, yb, B.T(R, 0.2));                         // the foot of the front
    return { yt, yf, yb };
  }
  // a turned knob / finial / ball
  function ball(B, cx, cy, r, R, a = 0.55) { B.ell(cx, cy, r, r, B.sh(R, a, 0.35)); if (B.three && r >= 1.6) B.set(cx - r * 0.4, cy - r * 0.4, R[0]); }
  // a post (square, lit on the left)
  function post(B, x0, y0, x1, y1, R, a = 0.5) { B.rect(x0, y0, x1, y1, (x, y, X, Y, u) => B.tone(R, u < 0.3 ? a + 0.3 : u > 0.7 ? a - 0.22 : a, X, Y)); }
  // a 3x5 pixel font (the sampler's letters)
  const GLYPH = { H: ["1.1", "1.1", "111", "1.1", "1.1"], O: [".1.", "1.1", "1.1", "1.1", ".1."], M: ["1.1", "111", "111", "1.1", "1.1"], E: ["111", "1..", "11.", "1..", "111"], S: [".11", "1..", ".1.", "..1", "11."], W: ["1.1", "1.1", "111", "111", "1.1"], T: ["111", ".1.", ".1.", ".1.", ".1."] };
  function text(B, s, x, y, c) { for (const ch of s) { const g = GLYPH[ch]; if (g) g.forEach((row, j) => [...row].forEach((v, i) => { if (v === "1") B.rect(x + i, y + j, x + i + 1, y + j + 1, c); })); x += 4; } }
  // fieldstone (irregular stones lit from the upper left, set in mortar)
  function stones(B, x0, y0, x1, y1, R, seed, course = 5) {
    const r = rng(seed); B.rect(x0, y0, x1, y1, B.M.mortar);
    for (let y = y0; y < y1; y += course) {
      let x = x0 - Math.floor(r() * 5);
      while (x < x1) {
        const sw = 5 + Math.floor(r() * 7), tone = r(), sx0 = Math.max(x0, x), sx1 = Math.min(x1, x + sw - 1), sy1 = Math.min(y1, y + course - 1);
        if (sx1 > sx0) B.rect(sx0, y, sx1, sy1, (wx, wy, X, Y, u, v) => {
          const cu = (u < 0.12 || u > 0.88) && (v < 0.2 || v > 0.8); if (cu && B.three) return B.M.mortar;
          return B.tone(R, (v < 0.25 || u < 0.12 ? 0.82 : v > 0.75 || u > 0.88 ? 0.2 : 0.42 + tone * 0.22), X, Y);
        });
        x += sw;
      }
    }
  }
  // straw in cross-section (the thatch where the roof is cut)
  function strawCut(B, x0, y0, x1, y1, R, seed) {
    B.rect(x0, y0, x1, y1, (x, y, X, Y) => { const n = hash(Math.floor(x) % 80 + seed, Math.floor(y / 2)), row = Math.floor((y - y0) / 3); return B.tone(R, (Math.floor(y - y0) % 3 === 2 ? 0.2 : 0.55) + (n > 0.7 ? 0.25 : n < 0.2 ? -0.2 : 0) - row * 0.03, X, Y); });
  }

  // ================================================================================================ the building
  // ---- floors: 80 × 80 tiles (5 × 5 floor tiles of 16), planks 4 px running left–right, butt joints staggered, nail pairs
  // by the joints, a knot here and there, each plank its own shade
  function floorTile(B, R, seed, worn) {
    const r = rng(seed), rows = [], k = B.k, W = B.W, H = B.H, TAU = Math.PI * 2;
    for (let i = 0; i < 20; i++) { const j0 = Math.floor(r() * 80), j1 = (j0 + 30 + Math.floor(r() * 24)) % 80; rows.push({ j: [j0, j1], t: [r(), r()], knot: r() < 0.4 ? Math.floor(r() * 80) : -99, sd: r() * 6 }); }
    const rowOf = (Y) => Math.floor(((((Y % H) + H) % H) + 0.5) / k / 4);
    for (let Y = 0; Y < H; Y++) {
      const ri = rowOf(Y), Rw = rows[ri % 20], first = rowOf(Y - 1) !== ri, last = rowOf(Y + 1) !== ri, wy = (Y + 0.5) / k;
      for (let X = 0; X < W; X++) {
        const wx = (X + 0.5) / k, d = (wx - Rw.j[0] + 80) % 80, seg = d < (Rw.j[1] - Rw.j[0] + 80) % 80 ? 0 : 1;
        let a = 0.5 + (Rw.t[seg] - 0.5) * 0.18;
        if (B.three) { const wave = Math.sin(wx * TAU * 3 / 80 + (wy % 4) * 1.7 + Rw.sd + seg * 2) + Math.sin(wx * TAU / 80 + Rw.sd * 2); if (Math.abs(wave) < 0.16) a -= 0.26; else if (wave > 1.45) a += 0.22; }
        else if (hash(Math.floor(wx / 6) + ri * 7, ri + seg) > 0.86 && Math.floor(wx) % 6 < 4) a -= 0.26;
        if (worn && B.three && hash(Math.floor(wx / 3), Math.floor(wy / 2)) > 0.93) a += 0.18;
        const jx = Rw.j.map((j) => Math.floor(j * k));
        if (jx.includes(X)) a = 0.08;                                                          // a butt joint
        else if (!first && !last && jx.some((j) => X === (j + Math.max(1, Math.round(2 * k))) % W || X === (j - Math.max(1, Math.round(2 * k)) + W) % W) && B.three && Math.floor(wy) % 4 === 1) a = 0.1;   // nail heads
        if (B.three && Math.abs(wx - Rw.knot) < 1.2 && Math.floor(wy) % 4 === 1) a = 0.06; else if (B.three && Math.abs(wx - Rw.knot) < 2.2 && Math.floor(wy) % 4 <= 2 && !first) a -= 0.22;
        if (last) a = 0.06; else if (first && B.three) a += 0.2;                                 // the gap, the lit edge
        B.put(X, Y, B.tone(R, a, X, Y));
      }
    }
  }
  def("floor_ground", { group: "Building", label: "Floor planks, ground floor", mount: "tile", tile: "xy", unit: 16, w: 80, h: 80 }, (B, s, M) => floorTile(B, M.floorG, 11, true));
  def("floor_upstairs", { group: "Building", label: "Floor planks, upstairs", mount: "tile", tile: "xy", unit: 16, w: 80, h: 80 }, (B, s, M) => floorTile(B, M.floorU, 23, false));

  // ---- walls: 80 wide (tile across), 64 tall from the floor up
  const WALL_H = 64;
  // downstairs: plaster over a beadboard wainscot with a rail, a baseboard; the ceiling's shadow at the top
  def("wall_ground", { group: "Building", label: "Wall, ground floor (plaster, wainscot, rail)", mount: "tile", tile: "x", w: 80, h: WALL_H }, (B, s, M) => {
    const H = WALL_H, base = H - 5, rail = H - 25;
    B.plaster(0, 0, 80, rail - 3, M.plaster, 0.56);
    B.rect(0, 0, 80, 5, (x, y, X, Y, u, v) => B.tone(M.plaster, 0.18 + v * 0.3, X, Y));      // the shadow under the ceiling
    for (let x = 0; x < 80; x += 8) B.board(x, rail, x + 8, base, M.plank, { vert: true, a: 0.5, seed: x + 3, knots: x % 24 === 0 });   // the beadboard
    B.rect(0, rail, 80, rail + 1, B.T(M.plank, 0.15));                                          // (shadow under the rail)
    B.rect(0, rail - 4, 80, rail, (x, y, X, Y, u, v) => B.tone(M.beam, v < 0.3 ? 0.9 : v > 0.7 ? 0.25 : 0.55, X, Y));   // the rail
    B.rect(0, rail - 5, 80, rail - 4, B.T(M.plaster, 0.3));
    B.rect(0, base, 80, H, (x, y, X, Y, u, v) => B.tone(M.beam, v < 0.25 ? 0.85 : v > 0.8 ? 0.15 : 0.45, X, Y));   // the baseboard
    for (const [x, y, n] of [[17, 14, 5], [61, 26, 4]]) for (let i = 0; i < n; i++) B.set(x + (i % 2), y + i, M.plaster[3]);   // hairline cracks (it's an old house)
  });
  // upstairs: a timber-framed knee wall (posts, a brace, plaster panels), the wall plate, then the underside of the roof
  // sloping away (rafters and plaster in the roof's shade)
  def("wall_upstairs", { group: "Building", label: "Wall, upstairs (timber frame, sloped ceiling)", mount: "tile", tile: "x", w: 80, h: WALL_H }, (B, s, M) => {
    const H = WALL_H, sole = H - 4, plate = H - 34;
    B.plaster(0, plate, 80, sole, M.plasterUp, 0.56);
    B.board(0, sole, 80, H, M.beam, { a: 0.5, seed: 4 });                                      // the sole plate
    for (const x of [0, 40]) B.board(x, plate, x + 5, sole, M.beam, { vert: true, a: 0.55, seed: x + 9 });   // posts
    for (let i = 0; i <= 14; i++) { const x = 47 + i * 1.6, y = sole - 2 - i * 1.9; B.rect(x, y, x + 3, y + 2, B.T(M.beam, i % 4 === 0 ? 0.85 : 0.5)); B.set(x + 3, y + 1, M.beam[2]); }   // a brace
    // the slope: plaster between the rafters, darker as it climbs away; the rafters come down to the wall plate
    B.rect(0, 0, 80, plate, (x, y, X, Y, u, v) => B.tone(M.plasterUp, 0.18 + v * 0.42 + (B.three && hash(Math.floor(x), Math.floor(y)) > 0.97 ? -0.15 : 0), X, Y));
    for (const x of [10, 30, 50, 70]) B.rect(x - 2, 0, x + 3, plate, (wx, y, X, Y, u, v) => B.tone(M.beam, (u < 0.25 ? 0.7 : u > 0.75 ? 0.15 : 0.4) + v * 0.12, X, Y));
    B.board(0, plate, 80, plate + 5, M.beam, { a: 0.55, seed: 8 });                            // the wall plate
    B.rect(0, plate + 5, 80, plate + 6, B.T(M.plasterUp, 0.25));
  });
  // the wall tops where they're cut (seen from above): plaster skins either side of the timber core
  def("wall_cap_h", { group: "Building", label: "Wall top (cut), running left–right", mount: "tile", tile: "x", w: 80, h: 6 }, (B, s, M) => {
    B.board(0, 1, 80, 5, M.beam, { a: 0.45, seed: 2, bevel: false });
    B.rect(0, 0, 80, 1, B.T(M.plaster, 0.45)); B.rect(0, 5, 80, 6, B.T(M.plaster, 0.85));
  });
  def("wall_cap_v", { group: "Building", label: "Wall top (cut), running front–back", mount: "tile", tile: "y", w: 6, h: 80 }, (B, s, M) => {
    B.board(1, 0, 5, 80, M.beam, { a: 0.45, seed: 5, bevel: false, vert: true });
    B.rect(0, 0, 1, 80, B.T(M.plaster, 0.85)); B.rect(5, 0, 6, 80, B.T(M.plaster, 0.4));
  });
  // the front end of a wall running front–back (its corner post, the plaster either side)
  def("wall_end", { group: "Building", label: "Wall end (corner post)", mount: "wall", z: 0, w: 6, h: WALL_H, ax: 3, ay: WALL_H }, (B, s, M) => {
    B.mark(); post(B, 0, 0, 6, WALL_H, M.beam, 0.5); B.rect(0, 0, 6, 2, B.T(M.beam, 0.9)); B.out();
  });
  def("baseboard", { group: "Building", label: "Baseboard", mount: "tile", tile: "x", w: 80, h: 5 }, (B, s, M) => {
    B.rect(0, 0, 80, 5, (x, y, X, Y, u, v) => B.tone(M.beam, v < 0.25 ? 0.85 : v > 0.8 ? 0.15 : 0.45, X, Y));
  });
  // the cut-away front wall (the dollhouse view): its cut top (outside plaster | timber | inside plaster) and the outside face
  // below it, as the yard sees it (plaster over the stone footing). 80 × 16 (6 of top, 10 of face)
  def("front_stub", { group: "Building", label: "Front wall stub, ground floor (cutaway)", mount: "tile", tile: "x", w: 80, h: 16 }, (B, s, M) => {
    B.rect(0, 0, 80, 1, B.T(M.plaster, 0.9)); B.board(0, 1, 80, 5, M.beam, { a: 0.4, seed: 6, bevel: false }); B.rect(0, 5, 80, 6, B.T(M.plaster, 0.95));
    B.plaster(0, 6, 80, 9, M.plaster, 0.5); B.rect(0, 6, 80, 7, B.T(M.plaster, 0.25));
    stones(B, 0, 9, 80, 16, M.stone, 41, 4);
  });
  // upstairs the front is the roof: the cut shows the thatch's thickness over the rafter, and the knee wall's top
  def("front_stub_up", { group: "Building", label: "Front stub, upstairs (the roof cut)", mount: "tile", tile: "x", w: 80, h: 16 }, (B, s, M) => {
    B.rect(0, 0, 80, 1, B.T(M.plasterUp, 0.9)); B.board(0, 1, 80, 4, M.beam, { a: 0.5, seed: 12, bevel: false });
    strawCut(B, 0, 4, 80, 14, M.thatch, 3);
    B.rect(0, 14, 80, 16, (x, y, X, Y, u, v) => B.tone(M.thatch, v < 0.5 ? 0.3 : 0.12, X, Y));
  });
  // the front doorway in the stub: the jambs cut off, the stone threshold, the doormat inside
  def("front_stub_door", { group: "Building", label: "Front stub at the doorway", mount: "floor", w: 34, h: 16, ax: 17, ay: 16, solid: null }, (B, s, M) => {
    B.mark();
    for (const x of [0, 29]) { B.rect(x, 0, x + 5, 6, B.T(M.beam, 0.82)); post(B, x, 6, x + 5, 16, M.beam, 0.45); }
    B.rect(5, 1, 29, 6, (x, y, X, Y, u, v) => B.tone(M.stone, v < 0.3 ? 0.85 : 0.6, X, Y)); stones(B, 5, 6, 29, 16, M.stone, 9, 4);
    B.out();
  });

  // ---- doors -------------------------------------------------------------------------------------------------------------
  // a ledged plank door seen from the room side: four planks, two ledges and a brace, strap hinges on the left, a thumb
  // latch on the right. In a frame 34 × 61 (posts, a head); open: the leaf swung away into the next room (its edge by the
  // hinges), the room beyond warm and dim
  function doorLeaf(B, M, x0, y0, w, h, o) {
    o = o || {};
    for (let i = 0; i < 4; i++) B.board(x0 + i * w / 4, y0, x0 + (i + 1) * w / 4, y0 + h, M.door, { vert: true, a: 0.5, seed: i * 5 + (o.seed || 0) });
    const r1 = y0 + Math.round(h * 0.16), r2 = y0 + Math.round(h * 0.8);
    for (const r of [r1, r2]) B.board(x0, r, x0 + w, r + 4, M.door, { a: 0.62, seed: r });
    for (let i = 0; i <= 24; i++) { const t = i / 24, x = x0 + 2 + (w - 6) * t, y = r2 - 1 - (r2 - r1 - 4) * t; B.rect(x, y - 1, x + 3, y + 2, B.T(M.door, i % 6 === 0 ? 0.85 : 0.6)); B.set(x + 1, y + 2, M.door[2]); }   // the brace
    for (const r of [r1, r2]) { B.rect(x0, r + 1, x0 + w * 0.5, r + 3, (x, y, X, Y, u, v) => B.tone(M.blackIron, v < 0.5 ? 0.7 : 0.3, X, Y)); B.set(x0 + 2, r + 2, M.iron[0]); B.set(x0 + w * 0.42, r + 2, M.iron[0]); }   // strap hinges
    if (o.latch !== false) { const ly = y0 + h * 0.5; B.rect(x0 + w - 7, ly, x0 + w - 1, ly + 2, B.T(M.blackIron, 0.55)); B.rect(x0 + w - 5, ly - 3, x0 + w - 4, ly + 5, B.T(M.blackIron, 0.35)); ball(B, x0 + w - 3.5, ly + 5.5, 1.3, M.blackIron, 0.7); }
  }
  function doorFrame(B, M, x0, y0, w, h) {   // posts and head round an opening (x0, y0, w, h)
    post(B, x0 - 4, y0 - 4, x0, y0 + h, M.beam, 0.52); post(B, x0 + w, y0 - 4, x0 + w + 4, y0 + h, M.beam, 0.5);
    B.board(x0 - 5, y0 - 5, x0 + w + 5, y0, M.beam, { a: 0.55, seed: 17 });
  }
  function roomBeyond(B, M, x0, y0, w, h) {   // a glimpse of the next room through an open door: its far wall, its floor
    B.rect(x0, y0, x0 + w, y0 + h, (x, y, X, Y, u, v) => v > 0.84 ? B.tone(M.floorG, (Math.floor(y) % 4 === 3 ? 0.1 : 0.3), X, Y) : B.tone(M.dark, 0.25 + v * 0.35 + (B.three && v > 0.5 && v < 0.55 ? 0.2 : 0), X, Y));
    B.rect(x0, y0, x0 + w, y0 + 3, B.T(M.dark, 0.05));
  }
  def("door", { group: "Building", label: "Inside door (in a back wall)", mount: "wall", z: 0, states: ["closed", "open"], interact: { label: "Go through" }, w: 34, h: 61, ax: 17, ay: 61 }, (B, s, M) => {
    B.mark();
    if (s === "open") { roomBeyond(B, M, 5, 6, 24, 55); B.rect(5, 6, 9, 61, (x, y, X, Y, u) => B.tone(M.door, u < 0.5 ? 0.6 : 0.3, X, Y)); B.rect(9, 7, 10, 61, B.T(M.dark, 0.05)); }
    else doorLeaf(B, M, 5, 6, 24, 55);
    doorFrame(B, M, 5, 6, 24, 55);
    B.out();
  });
  // a door in a wall running front–back, seen from above: the jambs' tops, the threshold; closed, the leaf in line (its top
  // edge); open, swung round square to the wall so its face turns to us. Anchor: the doorway's front end
  def("door_side", { group: "Building", label: "Inside door (in a side wall, from above)", mount: "floor", states: ["closed", "open"], interact: { label: "Go through" }, w: 32, h: 92, ax: 3, ay: 92 }, (B, s, M) => {
    const yb = 92, y0 = yb - 32;
    B.mark();
    B.board(0, y0 + 4, 6, yb - 4, M.floorG, { vert: true, a: 0.45, seed: 2, bevel: false });               // the threshold board
    for (const y of [y0, yb - 4]) B.rect(0, y, 6, y + 4, (x, yy, X, Y, u, v) => B.tone(M.beam, v < 0.4 ? 0.85 : 0.55, X, Y));   // the jambs, cut
    if (s === "closed") B.rect(2, y0 + 4, 4, yb - 4, (x, y, X, Y, u) => B.tone(M.door, u < 0.5 ? 0.85 : 0.45, X, Y));
    B.out();
    if (s === "open") { B.mark(); doorLeaf(B, M, 4, y0 + 4 - 55, 24, 55, { latch: true, seed: 3 }); B.out(); }
  });
  // the front door from inside: the same planks as the outside door (art3d/scenery3d.js), the ledges and the brace on this
  // side, the little window (daylight / night / a warm glow from the porch lantern), an iron bar latch; open: the porch in
  // the sunshine beyond, the leaf turned edge-on against the wall
  def("front_door", { group: "Building", label: "Front door from inside", mount: "wall", z: 0, states: ["closed", "open", "night"], interact: { label: "Go out" }, w: 36, h: 64, ax: 18, ay: 64 }, (B, s, M) => {
    const x0 = 6, y0 = 8, w = 24, h = 55;
    B.mark();
    if (s === "open") {
      B.rect(x0, y0, x0 + w, y0 + h, (x, y, X, Y, u, v) => v > 0.78 ? B.tone(M.plank, Math.floor(y) % 4 === 3 ? 0.25 : 0.75, X, Y) : v > 0.6 ? B.tone(M.hedge.day, 0.55 + (hash(Math.floor(x / 2), Math.floor(y / 2)) > 0.6 ? 0.2 : 0), X, Y) : B.tone(M.sky.day, 0.95 - v * 0.6, X, Y));
      B.rect(x0, y0, x0 + 4, y0 + h, (x, y, X, Y, u) => B.tone(M.door, u < 0.5 ? 0.62 : 0.32, X, Y));
    } else {
      doorLeaf(B, M, x0, y0, w, h, { seed: 9, latch: false });
      const gx = x0 + 7, gy = y0 + 14, gw = 10, gh = 9;                                                      // the little window
      B.rect(gx - 1, gy - 1, gx + gw + 1, gy + gh + 1, B.T(M.door, 0.15));
      B.rect(gx, gy, gx + gw, gy + gh, (x, y, X, Y, u, v) => s === "night" ? B.tone(M.ember, 0.75 - v * 0.3, X, Y) : B.tone(M.sky.day, 0.95 - v * 0.4 + (B.three && Math.abs(u - v) < 0.12 ? 0.3 : 0), X, Y));
      B.rect(gx + gw / 2, gy, gx + gw / 2 + 1, gy + gh, B.T(M.door, 0.25));
      const ly = y0 + h * 0.52; B.rect(x0 + w - 9, ly, x0 + w + 2, ly + 2, B.T(M.blackIron, 0.6)); B.rect(x0 + w, ly - 2, x0 + w + 2, ly + 4, B.T(M.blackIron, 0.3));   // the bar latch and its keeper
      ball(B, x0 + w - 9, ly + 1, 1.4, M.blackIron, 0.7);
    }
    doorFrame(B, M, x0, y0, w, h);
    B.out();
  });

  // ---- windows from inside ------------------------------------------------------------------------------------------------
  // the frame and the cross of glazing bars as outside (the bars at the same heights), the view (day: sky, clouds, the
  // hedge and meadow; night: deep blue, stars, the moon; rain: grey, streaks, drops on the glass), the curtains on a rod,
  // tied back, and the sill. gw × gh: the glass (the outside window's size)
  function windowArt(B, M, o, s) {
    const side = 5, gx = side + 3, gy = 7, gw = o.gw, gh = o.gh, W = gw + 6 + side * 2, sill = gy + gh + 3;
    const sky = M.sky[s] || M.sky.day, hedge = M.hedge[s] || M.hedge.day;
    B.mark();
    // the view
    B.rect(gx, gy, gx + gw, gy + gh, (x, y, X, Y, u, v) => {
      const hz = 0.66 + 0.05 * Math.sin(x * 0.5 + o.gw) + 0.03 * Math.sin(x * 1.3);
      let c;
      if (v > hz + 0.12) c = B.tone(hedge, s === "night" ? 0.3 : 0.75 - (v - hz) * 0.5 + (B.three && hash(Math.floor(x / 2), Math.floor(y)) > 0.8 ? 0.15 : 0), X, Y);                       // the meadow
      else if (v > hz) c = B.tone(hedge, s === "night" ? 0.1 : 0.35 + (B.three && hash(Math.floor(x), Math.floor(y)) > 0.7 ? 0.2 : 0), X, Y);                                             // the hedge
      else {
        c = B.tone(sky, 0.95 - v * 0.55, X, Y);
        if (s === "day") { const cl = Math.hypot((u - 0.3) * 2.4, (v - 0.25) * 4.5), cl2 = Math.hypot((u - 0.78) * 3, (v - 0.4) * 6); if (cl < 0.5 || cl2 < 0.45) c = cl < 0.32 || cl2 < 0.3 ? M.white : sky[0]; }
        if (s === "night") { if (hash(Math.floor(x), Math.floor(y)) > 0.965) c = hash(x, 3) > 0.5 ? "#fff6d0" : M.white; if (o.moon && Math.hypot(u - 0.74, (v - 0.24) * gh / gw) < 0.1 && Math.hypot(u - 0.7, (v - 0.21) * gh / gw) > 0.08) c = "#fff2c0"; }
        if (s === "rain" && (Math.floor(x * 2 + y) % 7 === 0) && hash(Math.floor(x), Math.floor(y / 3)) > 0.5) c = sky[0];
      }
      if (s !== "night" && Math.abs((u - v * 0.7) - 0.28) < 0.04) c = s === "rain" ? sky[0] : M.white;                       // a sheen on the glass
      if (s === "rain" && hash(Math.floor(x / 2) + 9, Math.floor(y / 3)) > 0.93) c = Math.floor(y) % 3 === 0 ? M.white : sky[2];   // drops on the glass
      return c;
    });
    // the frame and bars
    B.rect(gx - 3, gy - 3, gx + gw + 3, gy, B.T(M.beam, 0.6)); B.rect(gx - 3, gy - 3, gx + gw + 3, gy - 2, B.T(M.beam, 0.85));
    B.rect(gx - 3, gy, gx, gy + gh, (x, y, X, Y, u) => B.tone(M.beam, u < 0.4 ? 0.82 : 0.5, X, Y)); B.rect(gx + gw, gy, gx + gw + 3, gy + gh, (x, y, X, Y, u) => B.tone(M.beam, u < 0.4 ? 0.5 : 0.25, X, Y));
    const mx = gx + gw / 2, my = gy + Math.round(gh * o.bar);
    B.rect(mx - 0.5, gy, mx + 1, gy + gh, (x, y, X, Y, u) => B.tone(M.beam, u < 0.5 ? 0.7 : 0.35, X, Y)); B.rect(gx, my, gx + gw, my + 1.5, (x, y, X, Y, u, v) => B.tone(M.beam, v < 0.5 ? 0.75 : 0.35, X, Y));
    // the sill (its top and its front)
    B.board(gx - 5, sill, gx + gw + 5, sill + 3, M.plank, { a: 0.82, seed: 2, bevel: false }); B.board(gx - 5, sill + 3, gx + gw + 5, sill + 6, M.plank, { a: 0.45, seed: 4 });
    B.out();
    // the curtains, tied back each side (gathered at the tie, falling to the sill)
    const R = o.curtain, cw = Math.max(5, Math.round(gw * 0.27)), tie = gy + gh * 0.55;
    for (const sideSign of [-1, 1]) {
      B.mark();
      const edge = sideSign < 0 ? 1 : W - 1;
      const widthAt = (y) => (y < tie ? cw + 3 - (cw - 1) * Math.pow((y - 3) / (tie - 3), 1.6) * 0.62 : cw * 0.42 + 3 + (cw * 0.3) * ((y - tie) / (sill - tie)));
      for (let y = 3; y < sill; y += 1 / B.k) {
        const wd = widthAt(y), xa = sideSign < 0 ? edge : edge - wd, xb = sideSign < 0 ? edge + wd : edge;
        B.rect(xa, y, xb, y + 1, (x, yy, X, Y) => {
          const t = sideSign < 0 ? (x - xa) / wd : (xb - x) / wd, fold = Math.sin(t * Math.PI * (y < tie ? 3 : 2.2) + (y < tie ? 0 : 1)) * 0.18;
          let a = 0.62 + fold - (sideSign > 0 ? 0.08 : 0) - (Math.abs(yy - tie) < 1.5 ? 0.25 : 0);
          if (o.pattern === "check") { const ch = (Math.floor(x / 2) + Math.floor(yy / 2)) % 2; return ch ? B.tone(R, a, X, Y) : B.tone(R, a + 0.35, X, Y); }
          if (o.pattern === "sprig" && B.three && (Math.floor(x) * 3 + Math.floor(yy) * 5) % 11 === 0) return R[0];
          if (o.pattern === "lace" && B.three && (Math.floor(x) + Math.floor(yy) * 2) % 5 === 0) return R[2];
          return B.tone(R, a, X, Y);
        });
      }
      B.rect(sideSign < 0 ? edge + cw * 0.3 : edge - cw * 0.3 - 3 - cw * 0.42, tie - 1, sideSign < 0 ? edge + cw * 0.42 + 3 : edge - cw * 0.3, tie + 1, B.T(o.tie || M.brass, 0.6));   // the tie-back
      B.out();
    }
    // the rod with its finials
    B.mark(); B.rect(0, 1.5, W, 3, B.T(M.wood, 0.6)); ball(B, 1, 2.2, 1.6, M.wood); ball(B, W - 1, 2.2, 1.6, M.wood); B.out();
    return { glass: { x: B.P(gx), y: B.P(gy), w: B.P(gx + gw) - B.P(gx), h: B.P(gy + gh) - B.P(gy) } };
  }
  const WINS = [
    ["win_living", "Big window (living room)", { gw: 42, gh: 34, bar: 0.3, curtain: "gingham", pattern: "check", moon: true }, 19],
    ["win_gp", "GrandPip's little window", { gw: 24, gh: 30, bar: 0.42, curtain: "sage" }, 22],
    ["win_mom", "Mom's window (upstairs)", { gw: 30, gh: 20, bar: 0.42, curtain: "rose", pattern: "sprig", moon: true }, 8],
    ["win_pip", "Pip's window (upstairs)", { gw: 30, gh: 20, bar: 0.42, curtain: "blue", moon: true }, 8],
    ["win_gable", "Gable window (the landing)", { gw: 18, gh: 18, bar: 0.5, curtain: "lace", pattern: "lace" }, 16],
  ];
  for (const [name, label, o, z] of WINS) {
    const W = o.gw + 16, H = o.gh + 16;
    def(name, { group: "Windows", label, mount: "wall", z: z - 9, states: ["day", "night", "rain"], w: W, h: H, ax: W / 2, ay: H }, (B, s, M) => windowArt(B, M, Object.assign({}, o, { curtain: M[o.curtain] }), s));
  }

  // ---- the stairs ---------------------------------------------------------------------------------------------------------
  // a straight wooden stair along the back wall, rising to the right: ten steps of 7 up to the ceiling (70), 20 deep. Seen
  // from the front: the treads' tops climbing, a closed panel under them (with a little cupboard door under the high end),
  // the banister on the open side (a newel post with a ball, a baluster per step, the handrail), the top steps going up
  // into the dark of the stairwell
  def("stairs", { group: "Building", label: "Stairs up (ground floor)", mount: "floor", w: 82, h: 106, ax: 41, ay: 106, solid: { x0: -34, y0: -20, x1: 37, y1: 0 }, interact: { label: "Go upstairs" } }, (B, s, M) => {
    const F = 106, D = 20, run = 7, x0 = 6, dim = (z) => Math.max(0, (z - 46) / 30);
    B.mark();
    // the panel under the stairs: upright boards up to the stringer
    for (let i = 0; i < 10; i++) { const xa = x0 + i * run, z = run * (i + 1); for (let x = xa; x < xa + run; x += 7) B.board(x, F - z + 3, x + 7, F, M.plank, { vert: true, a: 0.42 - dim(z) * 0.3, seed: i * 3, knots: false }); }
    B.rect(x0 + 44, F - 36, x0 + 66, F - 3, (x, y, X, Y, u, v) => B.tone(M.door, u < 0.08 || v < 0.06 ? 0.75 : u > 0.92 || v > 0.94 ? 0.2 : 0.45, X, Y));   // the cupboard under the stairs
    ball(B, x0 + 47, F - 18, 1.2, M.brass, 0.7);
    // the treads (top faces) and the stringer under their front edges
    for (let i = 0; i < 10; i++) {
      const xa = x0 + i * run, z = run * (i + 1), yb = F - z, k = dim(z);
      B.board(xa, yb - D, xa + run + 0.5, yb, M.plank, { a: 0.72 - k * 0.55, seed: i + 30, bevel: false, knots: false });
      B.rect(xa, yb - D, xa + run, yb - D + 2, B.T(M.plank, 0.3 - k * 0.2));                       // where it meets the wall
      B.rect(xa, yb - 1, xa + run, yb, B.T(M.plank, 0.95 - k * 0.7));                              // the nosing
      B.rect(xa + run - 1, yb - D, xa + run, yb, B.T(M.plank, 0.2 - k * 0.1));
    }
    for (let i = 0; i <= 70; i++) { const x = x0 + i, z = (i / 70) * 70 + 2; B.rect(x, F - z, x + 1, F - z + 3.5, B.T(M.beam, (i % 9 === 0 ? 0.75 : 0.5) - dim(z) * 0.4)); }   // the stringer
    B.out();
    // the banister: the handrail 30 above the nosings, a baluster at each step, the newel post at the bottom
    B.mark();
    for (let i = 1; i < 10; i++) { const x = x0 + i * run + 2, z = run * (i + 1) - 3; if (z > 62) break; B.rect(x, F - z - 30, x + 1.5, F - z, (wx, y, X, Y, u) => B.tone(M.woodL, (u < 0.5 ? 0.75 : 0.42) - dim(z) * 0.4, X, Y)); }
    for (let i = 0; i <= 62; i++) { const x = x0 + 3 + i, z = (i / 70) * 70 + 34; B.rect(x, F - z, x + 1, F - z + 3, (wx, y, X, Y, u, v) => B.tone(M.woodL, (v < 0.35 ? 0.9 : 0.5) - dim(z - 30) * 0.4, X, Y)); }
    post(B, x0 - 3, F - 36, x0 + 3, F, M.woodL, 0.55); B.rect(x0 - 4, F - 38, x0 + 4, F - 36, B.T(M.woodL, 0.8)); ball(B, x0, F - 40.5, 3, M.woodL, 0.6);
    B.out();
    // the stairwell's shadow at the top
    B.rect(0, 0, 82, 12, (x, y, X, Y, u, v) => (B.get(X, Y) ? (v < 0.5 || (B.three && (X + Y) % 2 && v < 0.8) ? M.soot[3] : null) : null));
  });
  // upstairs: the stairwell opening in the floor by the back wall, the top steps dropping away into the dark to the left,
  // a railing along its front and its left end (the right end is open: that's where the stairs come up)
  def("stairs_top", { group: "Building", label: "Top of the stairs (upstairs)", mount: "floor", w: 82, h: 56, ax: 41, ay: 52, solid: { x0: -38, y0: -20, x1: 26, y1: 0 }, interact: { label: "Go downstairs" } }, (B, s, M) => {
    const F = 52, D = 20, x0 = 6;
    B.mark();
    B.rect(x0 - 1, F - D, x0 + 71, F, (x, y, X, Y, u, v) => B.tone(M.dark, 0.42 - v * 0.3 + u * 0.25, X, Y));
    for (let j = 1; j <= 5; j++) { const xa = x0 + 70 - j * 7, yb = F + j * 7; B.board(xa, yb - D, xa + 7, Math.min(F, yb), M.plank, { a: 0.75 - j * 0.14, seed: j, bevel: false, knots: false }); B.rect(xa, yb - D, xa + 7, yb - D + 1, B.T(M.plank, 0.95 - j * 0.16)); }
    B.rect(x0 - 1, F - D - 2, x0 + 71, F - D, B.T(M.beam, 0.55)); B.rect(x0 - 3, F - D - 2, x0 - 1, F, B.T(M.beam, 0.6));   // the trimmer boards
    B.rect(x0 - 1, F - 1, x0 + 71, F + 1, B.T(M.beam, 0.85));
    B.out();
    B.mark();
    for (let x = x0 + 8; x < x0 + 62; x += 11) B.rect(x, F - 28, x + 1.5, F, (wx, y, X, Y, u) => B.tone(M.woodL, u < 0.5 ? 0.75 : 0.42, X, Y));
    B.board(x0 - 3, F - 31, x0 + 66, F - 28, M.woodL, { a: 0.7, seed: 5 });
    for (const x of [x0 - 3, x0 + 63]) { post(B, x, F - 32, x + 5, F + 1, M.woodL, 0.55); ball(B, x + 2.5, F - 35, 2.6, M.woodL, 0.6); }
    B.out();
  });

  // ---- ceiling beams: dark silhouettes along the top edge of the view (the joists over our heads)
  def("beam_overhead", { group: "Building", label: "Ceiling beam (overhead, along)", mount: "tile", tile: "x", w: 80, h: 10 }, (B, s, M) => {
    B.rect(0, 0, 80, 10, (x, y, X, Y, u, v) => B.tone(M.beam, v > 0.82 ? 0.5 : v > 0.7 ? 0.28 : 0.08 + (B.three && hash(Math.floor(x / 3), Math.floor(y)) > 0.8 ? 0.06 : 0), X, Y));
    for (const x of [14, 54]) { B.rect(x, 6, x + 2, 8, M.beam[3]); B.set(x, 6, M.beam[2]); }   // the oak pegs
  });
  def("beam_end", { group: "Building", label: "Ceiling beam (overhead, end on)", mount: "overhead", w: 12, h: 14, ax: 6, ay: 0 }, (B, s, M) => {
    B.mark(); B.rect(0, 0, 12, 14, (x, y, X, Y, u, v) => { const r = Math.hypot(u - 0.5, (v - 0.6) * 1.2); return v < 0.3 ? B.tone(M.beam, 0.1, X, Y) : B.tone(M.beam, 0.62 - (Math.floor(r * 9) % 2) * 0.22 - (u > 0.85 ? 0.25 : 0), X, Y); }); B.out();
  });

  // ---- the hearth -------------------------------------------------------------------------------------------------------
  // a fieldstone chimney breast against the back wall, the firebox under a stone arch (soot-black firebrick inside, iron fire
  // dogs, the crane with the kettle), the oak mantel shelf, the hearthstone in front. cold: logs laid, grey ash; embers: the
  // logs charred, a bed of glowing coals; lit: the logs burning (the flames are hearth_fire, drawn over it)
  def("hearth", { group: "Hearth", label: "The hearth", mount: "wall", z: 0, states: ["cold", "embers", "lit"], interact: { label: "Warm up" }, w: 64, h: 76, ax: 32, ay: 76, solid: { x0: -30, y0: -22, x1: 30, y1: -10 } }, (B, s, M) => {
    const F = 76, back = F - 12, fx0 = 18, fx1 = 46, ftop = back - 26, glow = s === "lit" ? 1 : s === "embers" ? 0.45 : 0;
    B.mark();
    stones(B, 4, 0, 60, back, M.stone, 77, 5);                                                       // the breast
    B.rect(4, 0, 6, back, (x, y, X, Y) => (B.get(X, Y) ? B.tone(M.stone, 0.85, X, Y) : null));
    B.rect(58, 0, 60, back, B.T(M.stone, 0.15));
    // the firebox: the arch, its jambs' depth, the firebrick in soot
    const inArch = (x, y) => x >= fx0 && x < fx1 && (y > ftop + 6 || Math.hypot((x - (fx0 + fx1) / 2) / 14, (y - (ftop + 6)) / 7) < 1);
    B.rect(fx0, ftop - 2, fx1, back, (x, y, X, Y) => {
      if (!inArch(x, y)) return null;
      const depth = Math.min(x - fx0, fx1 - x), brick = (Math.floor(y / 3) + (Math.floor(x / 6 + (Math.floor(y / 3) % 2) * 0.5))) % 2;
      const warm = glow * Math.max(0, 1 - (back - y) / 26) * 0.6;
      if (depth < 3) return B.tone(M.soot, 0.4 + warm, X, Y);
      const mortar = Math.floor(y) % 3 === 0 || Math.floor(x + (Math.floor(y / 3) % 2) * 3) % 6 === 0;
      return mortar ? B.tone(M.soot, 0.05 + warm * 0.6, X, Y) : B.tone(glow > 0 && warm > 0.15 ? M.brick : M.soot, 0.22 + warm + brick * 0.05, X, Y);
    });
    B.rect((fx0 + fx1) / 2 - 3, ftop - 2, (fx0 + fx1) / 2 + 3, ftop + 3, (x, y, X, Y, u, v) => B.tone(M.stone, v < 0.3 || u < 0.2 ? 0.88 : 0.55, X, Y));   // the keystone
    B.out();
    // the iron crane and the kettle (left, swung over the fire)
    B.mark();
    B.rect(fx0 + 2, ftop + 8, fx0 + 3.5, back - 2, B.T(M.blackIron, 0.45)); B.rect(fx0 + 2, ftop + 9, fx0 + 15, ftop + 10.5, B.T(M.blackIron, 0.55));
    B.line(fx0 + 3, ftop + 16, fx0 + 12, ftop + 10, M.blackIron[2]); B.rect(fx0 + 13, ftop + 10, fx0 + 14, ftop + 14, B.T(M.blackIron, 0.4));
    B.ell(fx0 + 13.5, ftop + 18.5, 4.5, 4, B.sh(M.blackIron, 0.62, 0.4)); B.rect(fx0 + 11, ftop + 14, fx0 + 16, ftop + 15, B.T(M.blackIron, 0.85)); B.rect(fx0 + 13, ftop + 13, fx0 + 14, ftop + 14, B.T(M.brass, 0.6));
    B.line(fx0 + 18, ftop + 17, fx0 + 21, ftop + 15, M.blackIron[1]); B.set(fx0 + 13.5, ftop + 13.5, M.blackIron[0]);
    B.out();
    // the fire dogs and the logs / ash / coals
    B.mark();
    B.rect(fx0 + 1, back - 4, fx1 - 1, back, (x, y, X, Y, u, v) => B.tone(s === "cold" ? M.ash : M.ember, s === "cold" ? 0.5 + (hash(Math.floor(x), Math.floor(y)) > 0.7 ? 0.2 : 0) : (hash(Math.floor(x), Math.floor(y * 2)) > 0.55 ? 0.8 : 0.35) * glow + 0.15, X, Y));
    for (const x of [fx0 + 6, fx1 - 7]) { B.rect(x, back - 8, x + 1.5, back, B.T(M.blackIron, 0.4)); ball(B, x + 0.8, back - 9, 1.4, M.blackIron, 0.6); }
    const logC = s === "cold" ? M.wood : M.soot;
    for (const [xa, ya, xb, yb] of [[fx0 + 4, back - 6, fx1 - 4, back - 8], [fx0 + 6, back - 9, fx1 - 6, back - 4.5]]) {
      for (let i = 0; i <= 1; i += 1 / 30) { const x = xa + (xb - xa) * i, y = ya + (yb - ya) * i; B.rect(x, y - 1.6, x + 1, y + 1.6, (wx, wy, X, Y, u, v) => (s !== "cold" && hash(Math.floor(wx), Math.floor(wy)) > (s === "lit" ? 0.55 : 0.75) ? B.tone(M.ember, 0.55 + glow * 0.3, X, Y) : B.tone(logC, v < 0.35 ? 0.7 : 0.38, X, Y))); }
      B.ell(xa, ya, 1.8, 1.8, (x, y, X, Y, u, v) => B.tone(s === "cold" ? M.pine : M.ember, Math.hypot(u, v) < 0.5 ? 0.6 : 0.85 - glow * 0.2, X, Y));   // the log ends
    }
    B.out();
    // the mantel shelf: an oak beam, a lit top, a bead along its face, two stone corbels under it
    B.mark();
    for (const x of [6, 52]) B.rect(x, ftop - 8, x + 6, ftop - 3, (wx, y, X, Y, u, v) => B.tone(M.stone, u < 0.3 ? 0.85 : 0.5 - v * 0.2, X, Y));
    B.board(0, ftop - 19, 64, ftop - 14, M.beam, { a: 0.85, seed: 3, bevel: false });
    B.board(0, ftop - 14, 64, ftop - 8, M.beam, { a: 0.5, seed: 7 });
    B.rect(1, ftop - 11, 63, ftop - 10, B.T(M.beam, 0.25));
    B.out();
    // the hearthstone: two big flags in front, sooty by the mouth
    B.mark();
    B.rect(0, back - 2, 64, F - 2, (x, y, X, Y, u, v) => { const seam = Math.abs(x - 30) < 0.6; return seam ? M.mortar : B.tone(M.stone, (v < 0.15 ? 0.9 : 0.62) - (Math.abs(x - 32) < 14 && v < 0.4 ? 0.22 : 0) + (B.three && hash(Math.floor(x / 2), Math.floor(y / 2)) > 0.85 ? 0.12 : 0), X, Y); });
    B.rect(0, F - 2, 64, F, B.T(M.stone, 0.25));
    B.out();
    // a little warm light on the stones round the mouth when there's a fire
    return { fire: { dx: 0, dy: -16 } };
  });
  // the fire itself: six frames of licking flames (drawn over the hearth at its fire point, unoutlined so it glows)
  const FIRE_FRAMES = ["f0", "f1", "f2", "f3", "f4", "f5"];
  def("hearth_fire", { group: "Hearth", label: "Hearth fire (6 frames)", mount: "overlay", on: { name: "hearth", dx: 0, dy: -16 }, states: FIRE_FRAMES, frames: 6, fps: 8, w: 28, h: 24, ax: 14, ay: 24 }, (B, s, M) => {
    const f = FIRE_FRAMES.indexOf(s), ph = f / 6 * Math.PI * 2;
    const tongues = [[6, 9, 0.0, 1], [10, 14, 1.7, 2], [14, 18, 3.1, 1], [18, 13, 4.4, 2], [22, 9, 5.5, 1]];
    B.rect(1, 0, 27, 24, (x, y, X, Y) => {
      let I = 0;
      for (const [cx, hh, p, sp] of tongues) {
        const h = hh * (0.8 + 0.25 * Math.sin(ph * sp + p)), sway = Math.sin(ph * sp + p + y * 0.35) * (24 - y) * 0.08, t = (24 - y) / h;
        if (t < 0 || t > 1) continue;
        const wd = 3.6 * Math.pow(1 - t, 0.75) + 0.4, d = Math.abs(x - cx - sway) / wd;
        if (d < 1) I = Math.max(I, (1 - d) * (1 - t * 0.55));
      }
      const base = Math.max(0, 1 - Math.abs(x - 14) / 11) * Math.max(0, 1 - (24 - y) / 4); I = Math.max(I, base * 0.9);
      if (I <= 0.06) return null;
      return I > 0.7 ? M.fire[0] : I > 0.45 ? M.fire[1] : I > 0.22 ? M.fire[2] : M.fire[3];
    });
    const sr = rng(f + 3); for (let i = 0; i < 2; i++) B.set(6 + sr() * 16, 1 + sr() * 7, sr() > 0.5 ? M.fire[1] : M.fire[0]);   // sparks
  });
  // the stove's pipe: black iron sections with crimped joints, a damper key, the collar where it goes into the chimney
  def("stovepipe", { group: "Hearth", label: "Stovepipe", mount: "wall", z: 30, w: 14, h: 66, ax: 7, ay: 66 }, (B, s, M) => {
    B.mark();
    B.ell(7, 7, 6.5, 6.5, (x, y, X, Y, u, v) => B.tone(M.blackIron, Math.hypot(u, v) > 0.75 ? 0.62 - u * 0.3 - v * 0.3 : 0.3, X, Y));   // the wall collar
    B.rect(4, 7, 10, 66, (x, y, X, Y, u) => B.tone(M.blackIron, u < 0.25 ? 0.75 : u > 0.72 ? 0.18 : 0.42, X, Y));
    for (const y of [20, 34, 48, 62]) B.rect(3.5, y, 10.5, y + 2, (x, yy, X, Y, u, v) => B.tone(M.blackIron, v < 0.5 ? 0.85 : 0.22, X, Y));
    B.rect(1, 27, 13, 28.5, B.T(M.blackIron, 0.6)); ball(B, 1.5, 27.8, 1.6, M.brass, 0.6);   // the damper key
    B.out();
  });
  // the attic hatch in the landing's ceiling, a ladder leaned up to it
  def("attic_hatch", { group: "Building", label: "Attic hatch and ladder", mount: "wall", z: 0, states: ["closed", "open"], interact: { label: "Climb to the attic" }, w: 32, h: 70, ax: 16, ay: 70, solid: { x0: -10, y0: -10, x1: 10, y1: 0 } }, (B, s, M) => {
    B.mark();
    B.rect(1, 0, 31, 10, (x, y, X, Y, u, v) => (u < 0.12 || u > 0.88 || v > 0.7 ? B.tone(M.beam, v > 0.7 ? 0.6 : 0.4, X, Y) : s === "open" ? B.tone(M.soot, 0.25 + (B.three && Math.floor(x) % 7 === 0 ? 0.25 : 0), X, Y) : B.tone(M.plank, 0.45 - (Math.floor(x) % 6 === 0 ? 0.3 : 0), X, Y)));
    if (s === "open") B.rect(8, 0, 24, 3, B.T(M.dark, 0.5));
    else { B.rect(14, 4, 18, 6, B.T(M.blackIron, 0.6)); }
    B.out();
    B.mark();
    for (const x of [7, 22]) B.rect(x, 6, x + 3, 70, (wx, y, X, Y, u) => B.tone(M.pine, u < 0.4 ? 0.75 : 0.4, X, Y));
    for (let y = 14; y < 68; y += 8) B.rect(10, y, 22, y + 2, (x, yy, X, Y, u, v) => B.tone(M.pine, v < 0.5 ? 0.82 : 0.38, X, Y));
    B.out();
    if (s === "open") { B.mark(); B.line(26, 2, 26, 18, M.cream[2]); B.rect(25, 18, 27, 20, B.T(M.cream, 0.6)); B.out(); }
  });
  // the cellar hatch in the back hall floor (top-down): a framed trapdoor, iron straps, a ring; open: the lid propped
  // against the wall behind, stone steps going down into the dark
  def("cellar_hatch", { group: "Building", label: "Cellar hatch", mount: "floor", states: ["closed", "open"], interact: { label: "Open the hatch" }, w: 32, h: 50, ax: 16, ay: 50, solid: null }, (B, s, M) => {
    const F = 50, D = 24;
    B.mark();
    B.rect(1, F - D, 31, F, (x, y, X, Y, u, v) => (u < 0.12 || u > 0.88 || v < 0.14 || v > 0.86 ? B.tone(M.beam, v < 0.14 ? 0.4 : v > 0.86 ? 0.75 : 0.55, X, Y) : null));
    if (s === "open") {
      B.rect(5, F - D + 3, 27, F - 3, (x, y, X, Y, u, v) => { const step = Math.floor(v * 5); return B.tone(M.stone, Math.max(0.02, 0.6 - step * 0.14 - (Math.floor(y * B.k) % Math.max(2, Math.round(4 * B.k)) === 0 ? 0.25 : 0)), X, Y); });
      B.out(); B.mark();
      for (let i = 0; i < 4; i++) B.board(5 + i * 5.5, F - D - 20, 5 + (i + 1) * 5.5, F - D + 1, M.door, { vert: true, a: 0.42, seed: i + 7 });   // the lid's underside, propped up:
      for (const y of [F - D - 16, F - D - 5]) B.board(5, y, 27, y + 3, M.door, { a: 0.66, seed: y });                                             // its battens
      B.ell(16, F - D - 10, 2.4, 1.8, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.5 ? B.tone(M.blackIron, 0.55, X, Y) : null));
    } else {
      for (let i = 0; i < 4; i++) B.board(5 + i * 5.5, F - D + 3, 5 + (i + 1) * 5.5, F - 3, M.door, { vert: true, a: 0.55, seed: i + 2 });
      for (const y of [F - D + 7, F - 8]) B.rect(4, y, 28, y + 2, (x, yy, X, Y, u, v) => B.tone(M.blackIron, v < 0.5 ? 0.6 : 0.3, X, Y));
      B.ell(16, F - 12.5, 2.8, 2, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.5 ? B.tone(M.blackIron, 0.6 - v * 0.3, X, Y) : null));
    }
    B.out();
  });

  // ---- rugs ---------------------------------------------------------------------------------------------------------------
  // the braided rag rug (living room): rings of braided strips, each braid a row of slanted stitches
  def("rug_braided", { group: "Rugs", label: "Braided rag rug", mount: "floor", w: 66, h: 36, ax: 33, ay: 36 }, (B, s, M) => {
    const order = [1, 0, 2, 4, 3, 5, 1, 2, 0, 4];
    B.mark();
    B.ell(33, 18, 32, 17, (x, y, X, Y, u, v) => {
      const r = Math.hypot(u, v), ring = Math.min(order.length - 1, Math.floor((1 - r) * 14)), R = M.rug[order[ring]];
      const st = B.three ? ((Math.floor(Math.atan2(v, u) * 22 + r * 40) % 2) ? 0 : 1) : 0;
      const edge = ((1 - r) * 14) % 1 < (B.three ? 0.18 : 0.12);
      return edge ? R[2] : R[st];
    });
    B.out(M.rug[3][2]);
  });
  // the runner (front hall): a woven strip with bands and a fringe at each end, running front to back
  def("rug_runner", { group: "Rugs", label: "Hall runner", mount: "floor", w: 22, h: 66, ax: 11, ay: 66 }, (B, s, M) => {
    const bands = [3, 1, 4, 1, 3, 0, 2, 0];
    B.mark();
    B.rect(2, 3, 20, 63, (x, y, X, Y, u, v) => {
      if (u < 0.12 || u > 0.88) return M.rug[3][B.three && (Math.floor(y) % 2) ? 1 : 0];
      const b = bands[Math.max(0, Math.floor((y - 3) / 5)) % bands.length], R = M.rug[b];
      return B.three && (Math.floor(x) + Math.floor(y)) % 3 === 0 ? R[1] : R[0];
    });
    B.out();
    for (const y of [0, 63]) for (let x = 3; x < 20; x += 2) B.rect(x, y, x + 1, y + 3, M.cream[1]);
  });
  // Pip's little rag rug (the storm scene's: rings of rust, mustard and blue, the braid's segments)
  def("rug_pip", { group: "Rugs", label: "Pip's rug", mount: "floor", w: 48, h: 26, ax: 24, ay: 26 }, (B, s, M) => {
    B.mark();
    B.ell(24, 13, 23, 12, (x, y, X, Y, u, v) => { const r = Math.hypot(u, v), ring = Math.floor(r * 6), seg = Math.floor(Math.atan2(v, u) * 8 / Math.PI); const R = M.rug[[0, 1, 2, 3, 4, 2][ring % 6]]; return B.three ? R[(seg + ring) % 2] : R[ring % 2 ? 1 : 0]; });
    B.out(M.rug[3][2]);
  });

  // ================================================================================================ upstairs: Mom's room
  // Mom's big bed: a tall headboard with a heart cut out between turned posts, the wedding quilt (a double wedding ring:
  // pastel rings on cream, the scalloped edge), two plump pillows, a lower footboard. unmade: the quilt pushed down to
  // the foot in folds, the sheet rumpled, a pillow askew
  // the double wedding ring: pastel rings, each in coloured arcs, on cream (the quilt's own coordinates; a: the light)
  function weddingRing(B, M, x, y, X, Y, a) {
    const cx = 9, gx = ((x % cx) + cx) % cx, gy = ((y % cx) + cx) % cx, d = Math.hypot(gx - cx / 2, gy - cx / 2), n = Math.floor(x / cx) + Math.floor(y / cx);
    if (Math.abs(d - 3.6) < (B.three ? 0.9 : 1.1)) { const c = M.ring[(((n + Math.floor(Math.atan2(gy - cx / 2, gx - cx / 2) * 2 / Math.PI + 4)) % M.ring.length) + M.ring.length) % M.ring.length]; return a < 0.45 && B.three ? B.tone(M.cream, a - 0.1, X, Y) : c; }
    return B.tone(M.cream, a - (B.three && (Math.floor(x) + Math.floor(y)) % 4 === 0 ? 0.08 : 0), X, Y);
  }
  def("bed_mom", { group: "Mom's room", label: "Mom's bed (the wedding quilt)", mount: "floor", states: ["made", "unmade"], interact: { label: "Make the bed" }, w: 50, h: 90, ax: 25, ay: 90, solid: { x0: -23, y0: -48, x1: 23, y1: 0 } }, (B, s, M) => {
    const F = 90, D = 48, top = 14, x0 = 2, x1 = 48, back = F - D, R = M.walnut;
    // the headboard
    B.mark();
    B.rect(x0 + 4, back - 32, x1 - 4, back, (x, y, X, Y, u, v) => { const arch = 4 * Math.sin(u * Math.PI); if (y < back - 28 - arch) return null; const hx = Math.abs(x - 25), hy = y - (back - 22); if ((hx * 0.8) ** 2 + (hy - Math.sqrt(hx) * 1.3) ** 2 < 9) return null; return B.tone(R, (y < back - 26 - arch ? 0.85 : 0.5) + (B.three && Math.floor(x) % 9 === 0 ? -0.12 : 0), X, Y); });
    for (const x of [x0, x1 - 4]) { post(B, x, back - 34, x + 4, back + 2, R, 0.55); ball(B, x + 2, back - 36.5, 2.8, R, 0.6); }
    B.out();
    // the mattress and quilt (the top), the drape down the front
    B.mark();
    const q0 = back - top, q1 = F - top;
    if (s === "made") {
      B.rect(x0 + 2, q0, x1 - 2, q1 + 5, (x, y, X, Y) => weddingRing(B, M, x - x0 - 2, y - q0 + 6, X, Y, y >= q1 ? 0.4 : 0.7));
      for (let x = x0 + 2; x < x1 - 2; x += 1 / B.k) { const sc = 1.2 * Math.abs(Math.sin((x - x0) * Math.PI / 9)); B.rect(x, q1 + 4 + sc, x + 1, q1 + 6, 0); }
      B.rect(x0 + 2, q0, x1 - 2, q0 + 4, (x, y, X, Y, u, v) => B.tone(M.sheet, v < 0.5 ? 0.92 : 0.6, X, Y));       // the sheet turned down over it
    } else {
      B.rect(x0 + 2, q0, x1 - 2, q1 - 10, (x, y, X, Y) => B.tone(M.sheet, 0.7 + (Math.sin(x * 0.7 + y * 0.35) > 0.85 ? -0.35 : 0) + (Math.sin(x * 0.3 - y * 0.6) > 0.9 ? 0.2 : 0), X, Y));
      B.rect(x0 + 1, q1 - 26, x1 - 1, q1 + 6, (x, y, X, Y, u, v) => { const fold = Math.sin(x * 0.45 + v * 3) * 0.5 + Math.sin(x * 0.17); if (y < q1 - 26 + 2 + fold * 1.5 - u * 3) return null; return weddingRing(B, M, x - x0 + fold * 2, y - q0, X, Y, (v < 0.15 ? 0.85 : y > q1 ? 0.4 : 0.66) + fold * 0.16); });
    }
    B.out();
    // the pillows
    for (const [cx, tilt] of [[x0 + 13, 0], [x1 - 13, s === "unmade" ? 2.5 : 0]]) { B.mark(); B.ell(cx, q0 + 1 + tilt, 9.5, 5.2, B.sh(M.pillow, 0.66, 0.35)); B.out(); }
    // the footboard
    B.mark();
    B.board(x0 + 4, F - 20, x1 - 4, F - 3, R, { a: 0.5, seed: 21 });
    B.rect(x0 + 4, F - 22, x1 - 4, F - 19, (x, y, X, Y, u, v) => B.tone(R, v < 0.4 ? 0.88 : 0.5, X, Y));
    for (const x of [x0, x1 - 4]) { post(B, x, F - 24, x + 4, F, R, 0.55); ball(B, x + 2, F - 26, 2.6, R, 0.6); }
    B.out();
  });
  // the wardrobe: a tall walnut press with a cornice, two panelled doors and bracket feet. open: the doors swung out, her
  // dresses on the rail (blue calico, rose, green gingham, her white Sunday dress), a bonnet and folded linens on the shelf
  // above, her button boots below
  def("wardrobe", { group: "Mom's room", label: "Mom's wardrobe", mount: "floor", states: ["closed", "open"], interact: { label: "Change clothes" }, w: 58, h: 80, ax: 29, ay: 80, solid: { x0: -17, y0: -14, x1: 17, y1: 0 } }, (B, s, M) => {
    const F = 80, x0 = 12, w = 34, d = 14, h = 62, R = M.walnut, yf = F - h;
    B.mark();
    box(B, x0, F, w, d, h, R, { seed: 4, vertFront: true });
    B.rect(x0 - 2, yf - 1, x0 + w + 2, yf + 4, (x, y, X, Y, u, v) => B.tone(R, v < 0.3 ? 0.9 : v > 0.75 ? 0.2 : 0.55, X, Y));    // the cornice
    B.rect(x0, F - 6, x0 + w, F - 3, (x, y, X, Y, u, v) => B.tone(R, v < 0.4 ? 0.8 : 0.4, X, Y));
    for (const x of [x0, x0 + w - 4]) B.rect(x, F - 3, x + 4, F, B.T(R, 0.3));                        // the feet
    B.rect(x0 + 4, F - 3, x0 + w - 4, F, 0);
    if (s === "open") {
      const iy0 = yf + 6, iy1 = F - 7;
      B.rect(x0 + 2, iy0, x0 + w - 2, iy1, (x, y, X, Y, u, v) => B.tone(R, 0.12 + v * 0.1, X, Y));
      B.rect(x0 + 2, iy0 + 9, x0 + w - 2, iy0 + 11, B.T(R, 0.6));                                      // the shelf
      [[x0 + 4, M.linen], [x0 + 12, M.rose], [x0 + 20, M.sage]].forEach(([x, Rl], i) => { for (let j = 0; j < 2 + (i % 2); j++) B.rect(x, iy0 + 8 - j * 2.5, x + 7, iy0 + 9.5 - j * 2.5, (wx, y, X, Y, u, v) => B.tone(Rl, v < 0.4 ? 0.85 : 0.5, X, Y)); });
      B.ell(x0 + 29, iy0 + 6, 3.4, 2.6, B.sh(M.cream, 0.6)); B.rect(x0 + 26, iy0 + 7.5, x0 + 33, iy0 + 8.5, M.cap[1]);     // her bonnet
      B.rect(x0 + 2, iy0 + 13, x0 + w - 2, iy0 + 14, B.T(M.brass, 0.6));                                // the rail
      const dresses = [M.dress.calico, M.dress.rose, M.dress.green, M.dress.sunday];
      dresses.forEach((Rd, i) => {
        const cx = x0 + 6 + i * 7.5, top = iy0 + 15, len = 26 - (i % 2) * 2;
        B.line(cx, top - 1, cx, top, M.blackIron[1]);
        B.poly([[cx - 2, top], [cx + 2, top], [cx + 3.6, top + 7], [cx + 4.4, top + len], [cx - 4.4, top + len], [cx - 3.6, top + 7]], (x, y, X, Y) => {
          const t = (x - cx) / 4.4; let a = 0.58 - t * 0.25 + Math.sin(x * 2.2) * 0.08;
          if (i === 0 && B.three && (Math.floor(x) * 2 + Math.floor(y) * 3) % 5 === 0) return Rd[0];
          if (i === 2 && (Math.floor(x / 1.5) + Math.floor(y / 1.5)) % 2 === 0) a += 0.3;
          if (Math.abs(y - top - 7) < 0.8) a -= 0.25;
          return B.tone(Rd, a, X, Y);
        });
        if (i === 3) B.rect(cx - 2, top, cx + 2, top + 2, M.lace[0]);
      });
      for (const x of [x0 + 18, x0 + 23]) { B.rect(x, iy1 - 5, x + 3, iy1, B.T(M.walnut, 0.25)); B.rect(x, iy1 - 1.5, x + 5, iy1, B.T(M.walnut, 0.2)); }   // her boots
      B.out(); B.mark();
      // the doors, swung out toward us (seen edge-on-ish: their inside faces, narrow)
      B.poly([[x0 - 10, yf + 8], [x0, yf + 5], [x0, F - 7], [x0 - 10, F - 5]], (x, y, X, Y) => B.tone(R, 0.55 + (x < x0 - 8 ? 0.25 : 0), X, Y));
      B.poly([[x0 + w, yf + 5], [x0 + w + 10, yf + 8], [x0 + w + 10, F - 5], [x0 + w, F - 7]], (x, y, X, Y) => B.tone(R, 0.32 - (x > x0 + w + 8 ? 0.12 : 0), X, Y));
      B.rect(x0 - 6, yf + 14, x0 - 5, F - 14, B.T(R, 0.3)); B.rect(x0 + w + 5, yf + 14, x0 + w + 6, F - 14, B.T(R, 0.15));
    } else {
      for (const dx of [2, 18]) {
        const xa = x0 + dx, xb = xa + 14;
        B.rect(xa, yf + 6, xb, F - 7, (x, y, X, Y, u, v) => B.tone(R, u < 0.06 || v < 0.03 ? 0.78 : u > 0.94 || v > 0.97 ? 0.2 : 0.5, X, Y));
        for (const [pa, pb] of [[yf + 9, yf + 30], [yf + 33, F - 10]]) B.rect(xa + 2.5, pa, xb - 2.5, pb, (x, y, X, Y, u, v) => B.tone(R, u < 0.1 || v < 0.05 ? 0.25 : u > 0.9 || v > 0.95 ? 0.75 : 0.56 + (B.three && Math.sin(y * 0.4 + x) > 0.9 ? 0.2 : 0), X, Y));
      }
      ball(B, x0 + 15, yf + 32, 1.3, M.brass, 0.7); ball(B, x0 + 19, yf + 32, 1.3, M.brass, 0.7);
      B.rect(x0 + 16.5, yf + 34, x0 + 17.5, yf + 36, M.ink);                                            // the keyhole
    }
    B.out();
  });
  // the dresser: three drawers (two small over two long), turned knobs, a lace runner on top, the swing mirror on its
  // posts against the wall (the jewellery box stands on its right end: jewellery_box)
  def("dresser", { group: "Mom's room", label: "Dresser and mirror", mount: "floor", w: 40, h: 74, ax: 20, ay: 74, solid: { x0: -18, y0: -14, x1: 18, y1: 0 } }, (B, s, M) => {
    const F = 74, x0 = 2, w = 36, d = 14, h = 28, R = M.walnut, yf = F - h, yt = yf - d;
    // the mirror (behind)
    B.mark();
    for (const x of [x0 + 5, x0 + w - 7]) post(B, x, yt - 20, x + 2, yt + 2, R, 0.5);
    B.ell(x0 + w / 2, yt - 15, 11, 13, (x, y, X, Y, u, v) => { const r = Math.hypot(u, v); if (r > 0.83) return B.tone(R, 0.6 - u * 0.3 - v * 0.3, X, Y); return B.tone(M.sky.rain, 0.82 - v * 0.3 + (B.three && Math.abs(u + v * 0.6 + 0.2) < 0.1 ? 0.3 : 0) - (v > 0.4 ? 0.25 : 0), X, Y); });
    B.rect(x0 + w / 2 - 2, yt - 30, x0 + w / 2 + 2, yt - 27, B.T(R, 0.75));
    for (const x of [x0 + 4, x0 + w - 6]) ball(B, x + 1.5, yt - 15, 1.4, M.brass, 0.6);
    B.out();
    // the chest of drawers
    B.mark();
    box(B, x0, F, w, d, h, R, { seed: 9 });
    B.rect(x0 + 8, yt + 3, x0 + w - 8, yf - 2, (x, y, X, Y) => ((Math.floor(x) + Math.floor(y)) % 3 === 0 && B.three ? M.lace[2] : M.lace[0]));   // the lace runner
    for (let x = x0 + 8; x < x0 + w - 8; x += 2) B.set(x, yf - 2, M.lace[1]);
    const drawer = (xa, ya, xb, yb, knobs) => { B.rect(xa, ya, xb, yb, (x, y, X, Y, u, v) => B.tone(R, u < 0.05 || v < 0.12 ? 0.8 : v > 0.85 ? 0.18 : 0.52, X, Y)); for (const kx of knobs) ball(B, kx, (ya + yb) / 2, 1.4, M.woodL, 0.65); };
    drawer(x0 + 2, yf + 2, x0 + 17.5, yf + 8, [x0 + 9.5]); drawer(x0 + 18.5, yf + 2, x0 + w - 2, yf + 8, [x0 + 26.5]);
    drawer(x0 + 2, yf + 9, x0 + w - 2, yf + 16, [x0 + 9, x0 + w - 9]); drawer(x0 + 2, yf + 17, x0 + w - 2, yf + 24, [x0 + 9, x0 + w - 9]);
    B.rect(x0, F - 3, x0 + w, F, B.T(R, 0.3)); B.rect(x0 + 4, F - 1.5, x0 + w - 4, F, 0);
    B.out();
  });
  // Grandma's jewellery box (on the dresser): red lacquer, brass corners and clasp; open: blue velvet, the locket
  def("jewellery_box", { group: "Mom's room", label: "Jewellery box (Grandma's locket)", mount: "floor", on: { name: "dresser", dx: 10, dy: -8 }, states: ["closed", "open"], interact: { label: "Look" }, w: 16, h: 20, ax: 8, ay: 20 }, (B, s, M) => {
    const F = 20, x0 = 2, w = 12;
    B.mark();
    if (s === "open") {
      B.rect(x0, F - 18, x0 + w, F - 9, (x, y, X, Y, u, v) => (u < 0.12 || u > 0.88 || v < 0.15 ? B.tone(M.lacquer, 0.5, X, Y) : B.tone(M.blue, 0.4 - v * 0.15, X, Y)));   // the lid, up
      box(B, x0, F, w, 4, 6, M.lacquer, { seed: 2, knots: false });
      B.rect(x0 + 1.5, F - 9.5, x0 + w - 1.5, F - 6.5, B.T(M.blue, 0.35));
      B.ell(x0 + 6, F - 8.2, 1.8, 1.4, B.sh(M.brass, 0.7)); B.line(x0 + 4, F - 9, x0 + 9, F - 7.5, M.brass[1]);
    } else {
      box(B, x0, F, w, 5, 7, M.lacquer, { seed: 2, knots: false });
      B.rect(x0, F - 12, x0 + w, F - 10.5, B.T(M.lacquer, 0.9));
      for (const x of [x0, x0 + w - 1.5]) B.rect(x, F - 7, x + 1.5, F, B.T(M.brass, 0.6));
      B.rect(x0 + 5, F - 7.5, x0 + 7, F - 4.5, B.T(M.brass, 0.75));
    }
    B.out();
  });
  // the cedar chest: warm red cedar, a moulded lid, two sunk panels, brass corners and an escutcheon, bun feet
  def("cedar_chest", { group: "Mom's room", label: "Cedar chest", mount: "floor", interact: { label: "Open the chest" }, w: 36, h: 34, ax: 18, ay: 34, solid: { x0: -16, y0: -14, x1: 16, y1: 0 } }, (B, s, M) => {
    const F = 34, x0 = 2, w = 32, R = M.cedar;
    B.mark();
    box(B, x0, F - 2, w, 13, 16, R, { seed: 6 });
    B.rect(x0 - 1, F - 19, x0 + w + 1, F - 16, (x, y, X, Y, u, v) => B.tone(R, v < 0.35 ? 0.9 : 0.42, X, Y));
    for (const xa of [x0 + 3, x0 + 18]) B.rect(xa, F - 14, xa + 11, F - 5, (x, y, X, Y, u, v) => B.tone(R, u < 0.08 || v < 0.1 ? 0.22 : u > 0.92 || v > 0.9 ? 0.8 : 0.5, X, Y));
    for (const x of [x0, x0 + w - 2]) B.rect(x, F - 16, x + 2, F - 2, B.T(M.brass, 0.6));
    B.rect(x0 + 14.5, F - 13, x0 + 17.5, F - 9, B.T(M.brass, 0.75)); B.set(x0 + 16, F - 11, M.ink);
    for (const x of [x0 + 2, x0 + w - 4]) B.ell(x + 1, F - 1, 2, 1.5, B.sh(R, 0.4));
    B.out();
  });
  // Pip's old rocking cradle, now Mom's blanket box: spindle sides, a taller head with a heart, the rockers, folded
  // blankets inside
  def("cradle", { group: "Mom's room", label: "Pip's old cradle (blanket box)", mount: "floor", interact: { label: "Look" }, w: 38, h: 40, ax: 19, ay: 40, solid: { x0: -14, y0: -14, x1: 14, y1: 0 } }, (B, s, M) => {
    const F = 37, x0 = 5, w = 28, d = 13, h = 14, R = M.pine, yf = F - h, yt = yf - d;
    B.mark();
    // the blankets inside (seen over the far rail and between the spindles)
    [[M.cream, 0], [M.blue, 3], [M.rose, 6]].forEach(([Rb, o]) => B.rect(x0 + 3, yt + 2 + o, x0 + w - 3, yt + 5 + o, (x, y, X, Y, u, v) => B.tone(Rb, v < 0.4 ? 0.85 : 0.5, X, Y)));
    B.rect(x0 + 2, yf + 2, x0 + w - 2, F - 3, (x, y, X, Y) => B.tone(M.blue, 0.4, X, Y));
    B.rect(x0, yt, x0 + w, yt + 2, B.T(R, 0.6));                                          // the far rail
    B.rect(x0, yf, x0 + w, yf + 2, (x, y, X, Y, u, v) => B.tone(R, v < 0.5 ? 0.9 : 0.55, X, Y)); B.rect(x0, F - 3, x0 + w, F - 1, B.T(R, 0.45));   // the near rails
    for (let x = x0 + 3; x < x0 + w - 2; x += 3) B.rect(x, yf + 2, x + 1.3, F - 3, (wx, y, X, Y, u) => B.tone(R, u < 0.5 ? 0.75 : 0.45, X, Y));     // the spindles
    // the head (left) and the foot (right), and the rockers
    B.rect(x0 - 2, yt - 8, x0 + 2, F, (x, y, X, Y, u, v) => { if (y < yt - 8 + 3 * (1 - Math.sin(u * Math.PI))) return null; const hx = x - x0, hy = y - (yt - 1); if ((hx * 1.5) ** 2 + (hy - Math.sqrt(Math.abs(hx)) * 0.8) ** 2 < 2.5) return M.cap[1]; return B.tone(R, u < 0.4 ? 0.8 : 0.5, X, Y); });
    post(B, x0 + w - 2, yt - 2, x0 + w + 2, F, R, 0.5); ball(B, x0 + w, yt - 3.5, 2, R, 0.6);
    for (let x = x0 - 6; x <= x0 + w + 6; x += 0.5 / B.k) { const t = (x - (x0 + w / 2)) / (w / 2 + 6), y = F - 1 + 3.5 * t * t - 1; B.rect(x, y, x + 1, y + 2, (wx, yy, X, Y, u, v) => B.tone(R, v < 0.5 ? 0.82 : 0.38, X, Y)); }
    B.out();
  });
  // a vase of flowers (a blue-glazed jug of wildflowers: daisies, black-eyed susans, cornflowers, a rose)
  def("vase_flowers", { group: "Mom's room", label: "Vase of flowers", mount: "floor", w: 18, h: 24, ax: 9, ay: 24 }, (B, s, M) => {
    B.mark();
    for (const [x, y] of [[4, 3], [9, 1], [14, 4], [6, 6], [12, 7], [2, 8], [16, 9]]) B.line(9, 15, x, y + 1, M.leaf[2]);
    B.ell(4, 4, 1.4, 1.4, M.leaf[1]); B.ell(14, 8, 1.6, 1.2, M.leaf[1]);
    const fl = [[4, 3, M.white, "#ffd24a"], [9, 1, "#ffc840", "#5a3a20"], [14, 4, "#7a9ae8", "#4a62b8"], [6, 6, "#f6a8bc", "#d8708c"], [12, 7, M.white, "#ffd24a"], [2, 8, "#7a9ae8", "#4a62b8"], [16, 9, "#ffc840", "#5a3a20"]];
    for (const [x, y, c, cc] of fl) { B.ell(x, y, 2, 1.7, c); B.set(x, y, cc); }
    B.out(); B.mark();
    B.ell(9, 19.5, 5.2, 4.8, B.sh(M.blue, 0.55, 0.35)); B.rect(6.5, 13, 11.5, 16, (x, y, X, Y, u) => B.tone(M.blue, u < 0.35 ? 0.8 : 0.45, X, Y)); B.rect(5.5, 12, 12.5, 13.5, B.T(M.blue, 0.85));
    B.line(12.5, 14, 14.5, 17, M.blue[2]); B.rect(4, 19, 14, 20, M.cream[1]);
    B.out();
  });

  // Mom's nightstand: a little walnut stand, her Bible, the brass chamberstick she carries up to bed (lit / out)
  def("nightstand_mom", { group: "Mom's room", label: "Mom's nightstand (chamberstick)", mount: "floor", states: ["lit", "out"], interact: { label: "Blow out the candle" }, w: 22, h: 44, ax: 11, ay: 44, solid: { x0: -9, y0: -12, x1: 9, y1: 0 } }, (B, s, M) => {
    const F = 44, x0 = 2, w = 18, d = 12, h = 20, R = M.walnut, yf = F - h, yt = yf - d;
    B.mark();
    for (const x of [x0 + 1, x0 + w - 3]) post(B, x, yf + 6, x + 2, F, R, 0.5);
    box(B, x0, yf + 7, w, d, 7, R, { seed: 21 });
    B.rect(x0 + 4, yf + 1.5, x0 + w - 4, yf + 5.5, (x, y, X, Y, u, v) => B.tone(R, u < 0.06 || v < 0.15 ? 0.82 : v > 0.85 ? 0.2 : 0.48, X, Y)); ball(B, x0 + w / 2, yf + 3.5, 1.2, M.brass, 0.7);
    B.rect(x0 + 1, F - 6, x0 + w - 1, F - 5, B.T(R, 0.35));                                             // a shelf below
    B.out();
    B.mark(); B.rect(x0 + 9, yt + 3, x0 + 16, yt + 8, (x, y, X, Y, u, v) => (v > 0.7 ? M.paper[1] : B.tone(M.walnut, 0.35 + (u < 0.15 ? 0.3 : 0), X, Y))); B.rect(x0 + 12, yt + 3.5, x0 + 13, yt + 6.5, M.brass[1]); B.out();   // her Bible
    B.mark();
    B.ell(x0 + 5, yt + 6, 4, 1.7, (x, y, X, Y, u, v) => B.tone(M.brass, v < 0 ? 0.92 : 0.5, X, Y)); B.ell(x0 + 9.5, yt + 5.2, 1.3, 1, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.5 ? M.brass[2] : null));   // the chamberstick's dish and ring handle
    B.rect(x0 + 3.8, yt + 3.5, x0 + 6.2, yt + 6, B.T(M.brass, 0.7));
    B.rect(x0 + 4, yt - 2, x0 + 6, yt + 3.5, (x, y, X, Y, u) => (u < 0.5 ? "#fffaf0" : M.cream[1]));
    B.out();
    B.rect(x0 + 4.6, yt - 4, x0 + 5.4, yt - 2, M.ink);
    if (s === "lit") B.ell(x0 + 5, yt - 6, 1.5, 2.6, (x, y, X, Y, u, v) => (Math.hypot(u, v * 0.8) < 0.45 ? M.fire[0] : v < -0.3 ? M.fire[2] : M.fire[1]));
    return { flame: { x: B.P(x0 + 5), y: B.P(yt - 6) } };
  });

  // ================================================================================================ upstairs: the landing
  // the night-light (§12): a stub of candle in a glass chimney on a little tin wall sconce, lit by Mom at bedtime
  def("night_light", { group: "Landing", label: "Night-light (candle in a glass)", mount: "wall", z: 30, states: ["lit", "out"], interact: { label: "Blow it out" }, w: 14, h: 24, ax: 7, ay: 24 }, (B, s, M) => {
    B.mark();
    B.rect(3, 1, 11, 21, (x, y, X, Y, u, v) => { const r = Math.abs(u - 0.5); if (v < 0.25 && r > 0.5 - v * 1.5) return null; return B.tone(M.iron, (s === "lit" ? 0.7 : 0.55) - u * 0.3 + (B.three && (Math.floor(x) + Math.floor(y)) % 4 === 0 ? 0.12 : 0), X, Y); });   // the tin backplate (pierced)
    B.rect(2, 19, 12, 22, (x, y, X, Y, u, v) => B.tone(M.iron, v < 0.4 ? 0.8 : 0.35, X, Y));          // the drip tray
    B.out(); B.mark();
    B.rect(4.5, 9, 9.5, 19, (x, y, X, Y, u, v) => (s === "lit" ? (u < 0.3 ? "#fff6d0" : u > 0.75 ? "#ffc860" : "#ffe8a8") : (u < 0.3 ? "#f8fbff" : u > 0.75 ? "#9aa8b8" : "#d0dae4")));   // the glass
    B.out();
    B.rect(6, 15, 8, 19, (x, y, X, Y, u) => (u < 0.5 ? "#fffaf0" : M.cream[2])); B.rect(6.6, 14, 7.4, 15, M.ink);
    if (s === "lit") B.ell(7, 12.5, 1, 2, (x, y, X, Y, u, v) => (v < -0.2 ? M.fire[1] : M.fire[0]));
    return { flame: { x: B.P(7), y: B.P(12.5) } };
  });
  // the linen chest: a painted chest (milk-paint blue worn to the wood at the edges), stencilled tulips, iron handles
  def("linen_chest", { group: "Landing", label: "Linen chest", mount: "floor", interact: { label: "Open the chest" }, w: 38, h: 34, ax: 19, ay: 34, solid: { x0: -17, y0: -14, x1: 17, y1: 0 } }, (B, s, M) => {
    const F = 34, x0 = 2, w = 34, R = M.milkBlue;
    B.mark();
    box(B, x0, F - 1, w, 13, 16, R, { seed: 2, front: (x, y, X, Y, u, v) => B.tone(R, 0.5 + (B.three && hash(Math.floor(x / 2), Math.floor(y)) > 0.9 ? -0.25 : 0), X, Y) });
    B.board(x0, F - 30, x0 + w, F - 17, R, { a: 0.6, seed: 2, bevel: false, knots: false });
    B.rect(x0 + w - 1, F - 30, x0 + w, F - 1, B.T(R, 0.25));
    B.rect(x0, F - 17, x0 + w, F - 16, B.T(M.pine, 0.8));                                    // worn to the wood on the lid's edge
    for (const cx of [x0 + 9, x0 + 25]) {                                                     // the tulips
      B.line(cx, F - 4, cx, F - 9, M.leaf[2]); B.ell(cx - 2, F - 6, 1.6, 0.9, M.leaf[1]); B.ell(cx + 2, F - 7, 1.6, 0.9, M.leaf[1]);
      B.ell(cx, F - 11, 2, 2, B.sh(M.cap, 0.6)); B.set(cx, F - 13, M.cap[1]); B.set(cx - 1.5, F - 13, M.cap[1]); B.set(cx + 1.5, F - 13, M.cap[1]);
    }
    for (let x = x0 + 14; x < x0 + 20; x += 2) B.set(x, F - 10, M.brass[1]);
    for (const x of [x0 + 1, x0 + w - 4]) B.rect(x, F - 13, x + 3, F - 11, B.T(M.blackIron, 0.5));
    B.rect(x0 + 1, F - 1, x0 + 4, F, B.T(M.walnut, 0.3)); B.rect(x0 + w - 4, F - 1, x0 + w - 1, F, B.T(M.walnut, 0.3));
    B.out();
  });
  // Grandma's sampler, "Home Sweet Home": cross stitch on linen in a walnut frame, a vine border, hearts, a little house
  def("sampler", { group: "Landing", label: "\"Home Sweet Home\" sampler", mount: "wall", z: 30, interact: { label: "Look" }, w: 32, h: 44, ax: 16, ay: 44 }, (B, s, M) => {
    const y0 = 6, F = 44;
    B.mark(); B.line(16, 0, 4, y0 + 1, M.cream[2]); B.line(16, 0, 28, y0 + 1, M.cream[2]); B.ell(16, 0.5, 1, 1, M.brass[1]); B.out();
    B.mark();
    B.rect(1, y0, 31, F, (x, y, X, Y, u, v) => { const fr = Math.min(x - 1, 31 - x, y - y0, F - y); if (fr < 3) return B.tone(M.walnut, (x - 1 < 3 || y - y0 < 3) && !(31 - x < 3 || F - y < 3) ? 0.75 : 0.35, X, Y); return B.tone(M.linen, 0.7 + (B.three && (Math.floor(x) + Math.floor(y)) % 2 ? 0.08 : -0.04), X, Y); });
    for (let x = 5; x < 28; x += 2) { B.set(x, y0 + 4, M.leaf[2]); B.set(x, F - 5, M.leaf[2]); } for (let y = y0 + 4; y < F - 4; y += 2) { B.set(5, y, M.leaf[2]); B.set(26.5, y, M.leaf[2]); }
    text(B, "HOME", 8.5, y0 + 6, M.cap[2]); text(B, "SWEET", 6.5, y0 + 12, M.blue[2]); text(B, "HOME", 8.5, y0 + 18, M.cap[2]);
    const hy = F - 13;                                                                               // the house
    B.poly([[11, hy + 3], [16, hy - 1], [21, hy + 3]], M.cap[2]); B.rect(12, hy + 3, 20, hy + 8, M.cream[2]); B.rect(15, hy + 5, 17, hy + 8, M.walnut[1]); B.set(13, hy + 4.5, M.blue[1]); B.set(19, hy + 4.5, M.blue[1]);
    for (const x of [7.5, 24.5]) { B.set(x - 0.6, hy + 2, M.cap[1]); B.set(x + 0.6, hy + 2, M.cap[1]); B.set(x, hy + 3, M.cap[1]); }
    B.out();
  });
  // a little bench (on the landing): a plank seat on splayed stick legs
  def("bench", { group: "Landing", label: "Little bench", mount: "floor", interact: { label: "Sit" }, w: 30, h: 24, ax: 15, ay: 24, solid: { x0: -13, y0: -8, x1: 13, y1: 0 } }, (B, s, M) => {
    const F = 24, R = M.pine;
    B.mark();
    for (const [xa, xb] of [[5, 3], [25, 27]]) B.line(xa, F - 11, xb, F - 1, R[2]), B.line(xa + 1, F - 11, xb + 1, F - 1, R[1]);
    box(B, 2, F - 9, 26, 8, 3, R, { seed: 5 });
    B.rect(5, F - 9, 25, F - 7, B.T(R, 0.3));
    B.out();
  });

  // ================================================================================================ upstairs: Pip's room
  // (matching the storm scene's room, cutscene.js, and the owner's sketch: the bed with round knob posts and a patchwork
  // quilt, the candle table at its head, the domed chest at its foot, the desk and chair, the drawings pinned up)
  function patchwork(B, M, x, y, X, Y, a) {   // a patch of the quilt (6 px squares of six colours, a stitch line, a shade)
    const i = Math.floor(x / 6), j = Math.floor(y / 6), q = M.quilt[(((i + j * 2) % 6) + 6) % 6];
    const edge = Math.floor(x) % 6 === 5 || Math.floor(y) % 6 === 5;
    if (edge) return q[2];
    if (B.three && Math.floor(y) % 6 === 0 && Math.floor(x) % 2 === 0) return "#fff4dc";
    return a > 0.62 ? q[0] : a > 0.32 ? q[1] : q[2];
  }
  def("bed_pip", { group: "Pip's room", label: "Pip's bed (the patchwork quilt)", mount: "floor", states: ["made", "slept"], interact: { label: "Sleep" }, w: 34, h: 82, ax: 17, ay: 82, solid: { x0: -14, y0: -44, x1: 14, y1: 0 } }, (B, s, M) => {
    const F = 82, D = 44, top = 12, x0 = 2, x1 = 32, back = F - D, R = M.pine, q0 = back - top, q1 = F - top;
    // the headboard: curved, between posts with round knobs (as the sketch)
    B.mark();
    B.rect(x0 + 3, back - 26, x1 - 3, back, (x, y, X, Y, u, v) => { const arch = 5 * Math.sin(u * Math.PI); if (y < back - 21 - arch) return null; return B.tone(R, y < back - 19 - arch ? 0.88 : 0.52 + (B.three && Math.floor(x) % 7 === 0 ? -0.15 : 0), X, Y); });
    for (const x of [x0, x1 - 4]) { post(B, x, back - 26, x + 4, back + 2, R, 0.52); B.rect(x - 0.5, back - 27, x + 4.5, back - 25.5, B.T(R, 0.4)); ball(B, x + 2, back - 30, 3.2, R, 0.62); }
    B.out();
    // the mattress top: the quilt (made: smooth, the sheet turned over its top; slept: thrown back in a rumple, the sheet
    // creased, the pillow dented)
    B.mark();
    if (s === "made") {
      B.rect(x0 + 2, q0 + 6, x1 - 2, q1 + 6, (x, y, X, Y, u, v) => patchwork(B, M, x - x0, y, X, Y, y > q1 ? 0.38 : 0.7 - (B.three && Math.sin(x * 0.9 + y * 0.2) > 0.92 ? 0.3 : 0)));
      B.rect(x0 + 2, q0 + 6, x1 - 2, q0 + 9, (x, y, X, Y, u, v) => B.tone(M.sheet, v < 0.5 ? 0.92 : 0.58, X, Y));
    } else {
      B.rect(x0 + 2, q0 + 4, x1 - 2, q0 + 22, (x, y, X, Y) => B.tone(M.sheet, 0.72 + (Math.sin(x * 0.8 + y * 0.4) > 0.8 ? -0.35 : 0) + (Math.sin(x * 0.35 - y * 0.7) > 0.9 ? 0.2 : 0), X, Y));
      B.rect(x0 + 1, q0 + 12, x1 - 1, q1 + 6, (x, y, X, Y, u, v) => { const fold = Math.sin(x * 0.5 + v * 2.5) * 0.6 + Math.sin(x * 0.21); if (y < q0 + 12 + 3 + fold * 2 + u * 6) return null; return patchwork(B, M, x - x0, y, X, Y, (v < 0.2 ? 0.85 : 0.6) + fold * 0.2 - (y > q1 ? 0.3 : 0)); });
    }
    B.out();
    B.mark(); B.ell(17, q0 + 1.5, 9, 4, (x, y, X, Y, u, v) => B.tone(M.pillow, 0.7 - u * 0.25 - v * 0.3 - (s === "slept" && Math.hypot(u - 0.15, v + 0.1) < 0.5 ? 0.3 : 0), X, Y)); B.out();
    // the footboard: a lower curved board between knob posts
    B.mark();
    B.rect(x0 + 3, F - 19, x1 - 3, F - 4, (x, y, X, Y, u, v) => { const arch = 2.5 * Math.sin(u * Math.PI); if (y < F - 16.5 - arch) return null; return B.tone(R, y < F - 15 - arch ? 0.88 : 0.5, X, Y); });
    for (const x of [x0, x1 - 4]) { post(B, x, F - 20, x + 4, F, R, 0.52); ball(B, x + 2, F - 23, 3, R, 0.62); }
    B.out();
  });
  // the bedside table (at the head of his bed): a drawer, slim legs; on it the candle in its brass dish (lit / out), the
  // Emberheart Pendant on its coiled chain, the sealed letter
  def("bedside_table", { group: "Pip's room", label: "Bedside table (candle, pendant, letter)", mount: "floor", states: ["lit", "out"], interact: { label: "Blow out the candle" }, w: 22, h: 46, ax: 11, ay: 46, solid: { x0: -9, y0: -12, x1: 9, y1: 0 } }, (B, s, M) => {
    const F = 46, x0 = 2, w = 18, d = 12, h = 20, R = M.pine, yf = F - h, yt = yf - d;
    B.mark();
    for (const x of [x0 + 1, x0 + w - 3]) post(B, x, yf + 6, x + 2, F, R, 0.5);
    box(B, x0, yf + 7, w, d, 7, R, { seed: 14 });
    B.rect(x0 + 4, yf + 1.5, x0 + w - 4, yf + 5.5, (x, y, X, Y, u, v) => B.tone(R, u < 0.06 || v < 0.15 ? 0.82 : v > 0.85 ? 0.2 : 0.48, X, Y)); ball(B, x0 + w / 2, yf + 3.5, 1.2, M.brass, 0.7);
    B.out();
    // the letter: cream paper, the red wax seal
    B.mark(); B.poly([[x0 + 9, yt + 3], [x0 + 16, yt + 2], [x0 + 16.5, yt + 6.5], [x0 + 9.5, yt + 7.5]], (x, y, X, Y) => B.tone(M.paper, 0.75 - (y - yt - 2) * 0.05, X, Y)); B.line(x0 + 9.5, yt + 3, x0 + 13, yt + 5, M.paper[2]); B.line(x0 + 13, yt + 5, x0 + 16, yt + 2.5, M.paper[2]); B.ell(x0 + 13, yt + 5, 1.3, 1.1, B.sh(M.cap, 0.5)); B.out();
    // the pendant: the amber ember in its gold setting, the chain coiled
    for (let a = 0; a < 14; a++) { const r = 1.6 + a * 0.1, an = a * 0.9; B.set(x0 + 11 + Math.cos(an) * r, yt + 9.5 + Math.sin(an) * r * 0.4, a % 2 ? M.brass[1] : M.brass[2]); }
    B.mark(); B.ell(x0 + 15, yt + 9.5, 1.8, 2, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.7 ? M.brass[1] : u + v < -0.3 ? "#ffe08a" : "#ff9a3c")); B.out();
    // the candle in its dish (and its flame when lit)
    B.mark();
    B.ell(x0 + 5, yt + 6, 4, 1.6, (x, y, X, Y, u, v) => B.tone(M.brass, v < 0 ? 0.9 : 0.5, X, Y)); B.rect(x0 + 8.5, yt + 5, x0 + 10, yt + 6, B.T(M.brass, 0.5));
    B.rect(x0 + 3.5, yt - 4, x0 + 6.5, yt + 6, (x, y, X, Y, u) => (u < 0.34 ? "#fffaf0" : u > 0.67 ? M.cream[2] : M.cream[1])); B.rect(x0 + 3.5, yt - 4, x0 + 6.5, yt - 3, M.cream[0]);
    B.out();
    B.rect(x0 + 4.6, yt - 6, x0 + 5.4, yt - 4, M.ink);
    if (s === "lit") { B.ell(x0 + 5, yt - 8, 1.6, 2.8, (x, y, X, Y, u, v) => (Math.hypot(u, v * 0.8) < 0.45 ? M.fire[0] : v < -0.3 ? M.fire[2] : M.fire[1])); B.rect(x0 + 3.5, yt - 4, x0 + 6.5, yt - 3, M.fire[0]); }
    return { flame: { x: B.P(x0 + 5), y: B.P(yt - 8) } };
  });
  // the desk: books stacked, the map spread out, the inkpot and quill, the oil lamp (lit / out); a little shelf on the wall
  // above it (more books, a jar with a pinecone in it)
  def("desk", { group: "Pip's room", label: "Pip's desk (books, map, ink, lamp)", mount: "floor", states: ["lit", "out"], interact: { label: "Open the journal" }, w: 50, h: 78, ax: 25, ay: 78, solid: { x0: -22, y0: -16, x1: 22, y1: 0 } }, (B, s, M) => {
    const F = 78, x0 = 3, w = 44, d = 16, h = 22, R = M.pine, yf = F - h, yt = yf - d;
    // the shelf on the wall
    B.mark();
    B.board(x0 + 6, yt - 26, x0 + 38, yt - 23, M.wood, { a: 0.65, seed: 3 });
    for (const x of [x0 + 9, x0 + 33]) B.poly([[x, yt - 23], [x + 2, yt - 23], [x + 2, yt - 17]], B.T(M.wood, 0.35));
    let bx = x0 + 8; [[8, 0], [9, 1], [7, 3], [10, 2], [8, 4]].forEach(([hh, i]) => { const R2 = M.book[i]; B.rect(bx, yt - 26 - hh, bx + 2.5, yt - 26, (x, y, X, Y, u) => (u < 0.4 ? R2[0] : R2[1])); B.rect(bx, yt - 26 - hh + 2, bx + 2.5, yt - 26 - hh + 3, M.brass[1]); bx += 2.8; });
    B.ell(x0 + 31, yt - 30, 3.2, 4, (x, y, X, Y, u, v) => (v < -0.75 ? M.cream[2] : B.tone(M.sky.day, 0.85 - u * 0.4, X, Y))); B.ell(x0 + 31, yt - 29, 1.6, 2.2, B.sh(M.walnut, 0.5));   // the jar with a pinecone
    B.out();
    // the desk
    B.mark();
    for (const x of [x0, x0 + w - 4]) post(B, x, yf + 6, x + 4, F, R, 0.5);
    box(B, x0, yf + 7, w, d, 7, R, { seed: 17 });
    B.rect(x0 + 14, yf + 1.5, x0 + 30, yf + 5.5, (x, y, X, Y, u, v) => B.tone(R, u < 0.04 || v < 0.15 ? 0.82 : v > 0.85 ? 0.2 : 0.48, X, Y)); ball(B, x0 + 22, yf + 3.5, 1.2, M.brass, 0.7);
    B.rect(x0 + 4, F - 6, x0 + w - 4, F - 4.5, B.T(R, 0.4));                                    // the stretcher
    B.out();
    // on the desk: the books, the map, the inkpot and quill, the lamp
    B.mark();
    [[0, 9, 0], [1, 8, 1], [2, 10, 3]].forEach(([j, ww, i]) => { const R2 = M.book[i], y = yt + 9 - j * 2.6; B.rect(x0 + 2, y, x0 + 2 + ww + 2, y + 2.6, (x, yy, X, Y, u, v) => (u > 0.82 ? M.paper[1] : v < 0.4 ? R2[0] : R2[1])); });
    B.out(); B.mark();
    B.poly([[x0 + 15, yt + 4], [x0 + 30, yt + 3], [x0 + 31, yt + 12], [x0 + 16, yt + 13]], (x, y, X, Y) => B.tone(M.paper, 0.78, X, Y));
    B.line(x0 + 17, yt + 6, x0 + 21, yt + 8, "#6a9ad0"); B.line(x0 + 21, yt + 8, x0 + 24, yt + 6, "#6a9ad0"); B.line(x0 + 24, yt + 6, x0 + 28, yt + 9, "#6a9ad0");   // a coast
    B.line(x0 + 18, yt + 11, x0 + 22, yt + 10, M.leaf[2]); for (const [x, y] of [[x0 + 20, yt + 9], [x0 + 26, yt + 10]]) B.set(x, y, M.leaf[3]);
    B.set(x0 + 27, yt + 11, M.cap[2]); B.set(x0 + 28, yt + 12, M.cap[2]); B.set(x0 + 28, yt + 11, M.cap[2]); B.set(x0 + 27, yt + 12, M.cap[2]);   // X marks the spot
    B.out(); B.mark();
    B.ell(x0 + 33, yt + 8, 2.4, 2.2, B.sh(M.soot, 0.5, 0.4)); B.rect(x0 + 32.2, yt + 5, x0 + 33.8, yt + 6.2, M.walnut[1]);
    B.out();
    B.line(x0 + 33, yt + 6, x0 + 37, yt - 4, M.white); B.line(x0 + 34, yt + 5, x0 + 38, yt - 3, M.lace[2]); B.line(x0 + 35, yt + 1, x0 + 36, yt + 1, M.lace[1]);   // the quill
    // the lamp: brass foot, the glass oil bowl, the tall chimney
    B.mark();
    const lx = x0 + 41;
    B.rect(lx - 3.5, yt + 7, lx + 3.5, yt + 9, (x, y, X, Y, u) => B.tone(M.brass, u < 0.35 ? 0.9 : 0.5, X, Y));
    B.ell(lx, yt + 4, 3.4, 2.6, (x, y, X, Y, u, v) => (v < -0.25 ? (s === "lit" ? "#ffe8a0" : "#f0d8a0") : B.tone(M.brass, 0.55 - u * 0.3, X, Y)));
    B.rect(lx - 1.6, yt - 7, lx + 1.8, yt + 1.5, (x, y, X, Y, u) => (s === "lit" ? (u < 0.35 ? "#fff6d0" : u > 0.7 ? "#ffc860" : "#ffe08a") : (u < 0.35 ? "#f8fbff" : u > 0.7 ? "#9aa8b8" : "#c8d4e0")));
    B.out();
    if (s === "lit") B.ell(lx, yt - 2, 0.9, 2, (x, y, X, Y, u, v) => (v < -0.2 ? M.fire[1] : M.fire[0]));
    return { flame: { x: B.P(lx), y: B.P(yt - 2) } };
  });
  // the desk chair, from behind (he sits facing the desk and the wall): the arched top rail (as the sketch), three spindles,
  // the seat behind them, the legs
  def("desk_chair", { group: "Pip's room", label: "Desk chair", mount: "floor", interact: { label: "Sit" }, w: 20, h: 38, ax: 10, ay: 38, solid: { x0: -7, y0: -12, x1: 7, y1: 0 } }, (B, s, M) => {
    const F = 38, R = M.pine, x0 = 3, w = 14;
    B.mark();
    box(B, x0, F - 12, w, 12, 2, R, { seed: 4 });
    for (const x of [x0, x0 + w - 2]) post(B, x, F - 12, x + 2, F, R, 0.45);
    B.out(); B.mark();
    for (const x of [x0, x0 + w - 2]) post(B, x, F - 32, x + 2, F - 11, R, 0.55);
    B.rect(x0, F - 33, x0 + w, F - 28, (x, y, X, Y, u, v) => { const arch = 2.2 * Math.sin(u * Math.PI); if (y < F - 31 - arch) return null; return B.tone(R, y < F - 30 - arch ? 0.9 : 0.5, X, Y); });
    for (const x of [x0 + 4, x0 + 6.5, x0 + 9]) B.rect(x, F - 28, x + 1.2, F - 13, (wx, y, X, Y, u) => B.tone(R, u < 0.5 ? 0.7 : 0.42, X, Y));
    B.out();
  });
  // his chest at the foot of the bed: a domed lid with iron bands, a brass hasp; his club leaning on it (the knobbly head
  // up, the wrapped grip down). open: the lid thrown back, his treasures inside
  def("chest_pip", { group: "Pip's room", label: "Pip's chest (and his club)", mount: "floor", states: ["closed", "open"], interact: { label: "Open the chest" }, w: 44, h: 46, ax: 18, ay: 46, solid: { x0: -15, y0: -14, x1: 15, y1: 0 } }, (B, s, M) => {
    const F = 46, x0 = 3, w = 30, d = 14, h = 15, R = M.wood, yf = F - h;
    B.mark();
    if (s === "open") {
      B.rect(x0 + 1, yf - d - 16, x0 + w - 1, yf - d + 1, (x, y, X, Y, u, v) => (u < 0.06 || u > 0.94 || v < 0.1 ? B.tone(R, 0.5, X, Y) : B.tone(M.cap, 0.42 - v * 0.2, X, Y)));   // the lid up (red lining)
      B.rect(x0, yf - d, x0 + w, yf, (x, y, X, Y, u, v) => (u < 0.05 || u > 0.95 || v < 0.12 ? B.tone(R, 0.6, X, Y) : B.tone(R, 0.12, X, Y)));
      B.rect(x0 + 4, yf - d + 4, x0 + 13, yf - 2, (x, y, X, Y, u, v) => B.tone(M.cap, 0.6 + (Math.floor(x) % 3 === 0 ? -0.25 : 0), X, Y));       // a red scarf
      B.ell(x0 + 19, yf - 5, 3.5, 2.6, B.sh(M.iron, 0.6)); B.rect(x0 + 23, yf - 9, x0 + 27, yf - 2, (x, y, X, Y, u) => B.tone(M.pine, u < 0.4 ? 0.8 : 0.45, X, Y));   // a tin, a wooden sword
      box(B, x0, F, w, 0, h, R, { seed: 8 });
    } else {
      box(B, x0, F, w, 0, h, R, { seed: 8 });
      B.rect(x0, yf - d - 5, x0 + w, yf + 1, (x, y, X, Y, u, v) => { const t = (y - (yf - d - 5)) / (d + 6); if (t < 0.18 && (u < 0.05 || u > 0.95)) return null; return B.tone(M.woodL, 0.9 - Math.pow(t, 1.4) * 0.65 + (Math.floor(y) % 4 === 0 ? -0.1 : 0), X, Y); });
    }
    for (const x of [x0 + 5, x0 + w - 7]) B.rect(x, s === "open" ? yf : yf - d - 5, x + 2, F, (wx, y, X, Y, u) => B.tone(M.blackIron, u < 0.5 ? 0.7 : 0.35, X, Y));   // the iron bands
    B.rect(x0 + w / 2 - 2.5, yf - 3, x0 + w / 2 + 2.5, yf + 4, (x, y, X, Y, u, v) => B.tone(M.brass, u < 0.3 ? 0.9 : 0.55, X, Y)); B.rect(x0 + w / 2 - 0.5, yf + 1, x0 + w / 2 + 0.5, yf + 2.5, M.ink);
    B.out();
    // the club, leaning on its right end
    B.mark();
    for (let i = 0; i <= 1; i += 0.5 / 34) { const x = x0 + w + 9 - i * 7, y = F - 1 - i * 31, wd = 1.3 + i * 1.8; B.rect(x - wd, y, x + wd, y + 1, (wx, yy, X, Y, u) => (i < 0.28 ? B.tone(M.clubGrip, (u < 0.4 ? 0.8 : 0.4) - (Math.floor(yy) % 3 === 0 ? 0.25 : 0), X, Y) : B.tone(M.club, u < 0.35 ? 0.8 : u > 0.75 ? 0.25 : 0.5, X, Y))); }
    B.ell(x0 + w + 2, F - 33, 4, 4.6, B.sh(M.club, 0.55, 0.35)); for (const [x, y] of [[x0 + w + 1, F - 35], [x0 + w + 4, F - 31], [x0 + w, F - 30]]) B.set(x, y, M.club[3]);
    B.out();
  });
  // clothes pegs on a rail: his spare green tunic (belted), his lavender bandana, the red knitted cap
  def("clothes_pegs", { group: "Pip's room", label: "Clothes pegs (his clothes)", mount: "wall", z: 30, interact: { label: "Change clothes" }, w: 46, h: 40, ax: 23, ay: 40 }, (B, s, M) => {
    B.mark(); B.board(2, 2, 44, 6, M.wood, { a: 0.62, seed: 5 }); for (const x of [10, 23, 36]) ball(B, x, 7, 1.6, M.woodL, 0.6); B.out();
    B.mark();
    B.poly([[6, 8], [14, 8], [17.5, 13], [15.5, 15], [14.5, 14], [15.5, 33], [4.5, 33], [5.5, 14], [4.5, 15], [2.5, 13]], (x, y, X, Y) => (Math.abs(x - 10) < 0.6 && y < 19 ? M.tunic[3] : B.tone(M.tunic, 0.62 - 0.3 * Math.max(0, (x - 6) / 10) - (y > 29 ? 0.2 : 0), X, Y)));
    B.rect(4.5, 22, 15.5, 24, (x, y, X, Y, u) => B.tone(M.brass, u < 0.3 ? 0.8 : 0.45, X, Y));
    B.out(); B.mark();
    B.poly([[19, 8], [27, 8], [23, 19]], (x, y, X, Y) => B.tone(M.bandana, 0.62 - (x - 19) * 0.04, X, Y)); for (const [x, y] of [[21, 10], [24, 11], [23, 14]]) B.set(x, y, M.bandana[0]);
    B.out(); B.mark();
    B.ell(36, 13, 5.2, 4.8, (x, y, X, Y, u, v) => (Math.abs(v - 0.35) < 0.22 ? B.tone(M.cream, 0.7, X, Y) : B.tone(M.cap, 0.62 - u * 0.35 - (B.three && Math.floor(x) % 2 ? 0.08 : 0), X, Y))); ball(B, 36, 7.5, 2, M.cream, 0.7);
    B.out();
  });
  // the trophy shelf: empty, or with a few of his finds (a pinecone, a feather in a jar, a shiny blue pebble, a snail
  // shell, the blue prize ribbon hanging off the edge)
  def("trophy_shelf", { group: "Pip's room", label: "Trophy shelf", mount: "wall", z: 36, states: ["empty", "some"], interact: { label: "Look at the shelf" }, w: 48, h: 34, ax: 24, ay: 26 }, (B, s, M) => {
    if (s === "some") {
      B.mark(); B.ell(7.5, 14.5, 2.8, 4, (x, y, X, Y, u, v) => B.tone(M.walnut, 0.6 - u * 0.3 + (Math.floor(y * 1.5 + Math.abs(x - 7.5)) % 2 ? -0.25 : 0), X, Y)); B.out();
      B.mark(); B.line(17, 17, 15, 3, M.cap[1]); B.line(16, 10, 14, 7, M.cap[0]); B.line(16, 13, 18, 9, M.cap[2]); B.rect(14, 12, 20, 18, (x, y, X, Y, u) => B.tone(M.sky.day, u < 0.3 ? 0.95 : 0.65, X, Y)); B.rect(14, 11, 20, 12, M.cream[2]); B.out();
      B.mark(); B.ell(25, 16.5, 2.6, 1.8, B.sh(M.blue, 0.55, 0.45)); B.out(); B.set(24, 15.5, M.white);
      B.mark(); B.ell(39, 15, 3.2, 3, (x, y, X, Y, u, v) => B.tone(M.cream, 0.7 - (Math.floor(Math.hypot(u, v) * 4 + Math.atan2(v, u)) % 2) * 0.35, X, Y)); B.out();
    }
    B.mark(); B.board(2, 18, 46, 22, M.wood, { a: 0.62, seed: 9 }); B.rect(2, 18, 46, 19, B.T(M.wood, 0.9));
    for (const x of [7, 39]) B.poly([[x, 22], [x + 3, 22], [x + 3, 26]], B.T(M.wood, 0.35));
    B.out();
    if (s === "some") { B.mark(); B.ell(32, 23, 2.6, 2.6, (x, y, X, Y, u, v) => (Math.hypot(u, v) < 0.45 ? M.brass[1] : B.tone(M.blue, 0.6 - v * 0.2, X, Y))); B.poly([[30.5, 25], [32, 25], [31, 31]], M.blue[1]); B.poly([[32, 25], [33.5, 25], [33, 31]], M.blue[2]); B.out(); }
  });
  // his crayon drawings, pinned up: the adventurer (as the storm scene: sword up, red bandana, the sun, the mountains),
  // Biscuit (tongue out, his ball), a dragon (breathing fire at a tiny hero)
  function paperArt(B, M, draw) {
    B.mark();
    B.rect(1, 2, 23, 24, (x, y, X, Y, u, v) => (x > 20 && y > 21 && x - 20 + y - 21 > 2.5 ? (x - 20 + y - 21 < 4 ? M.paper[2] : null) : B.tone(M.paper, 0.78 + (B.three && hash(Math.floor(x), Math.floor(y)) > 0.92 ? -0.12 : 0), X, Y)));
    B.out();
    draw((pts, c) => { for (let i = 0; i + 1 < pts.length; i++) B.line(1 + pts[i][0], 2 + pts[i][1], 1 + pts[i + 1][0], 2 + pts[i + 1][1], c); }, (x, y, rx, ry, c) => B.ell(1 + x, 2 + y, rx, ry, c));
    B.mark(); B.ell(12, 2.5, 1.3, 1.3, B.sh(M.cap, 0.65)); B.out();
  }
  def("drawing_adventurer", { group: "Pip's room", label: "Crayon drawing: the adventurer", mount: "wall", z: 30, w: 24, h: 26, ax: 12, ay: 26 }, (B, s, M) => paperArt(B, M, (ink, dot) => {
    ink([[1, 19], [8, 13], [12, 16], [16, 10], [21, 19]], "#5a9a4a");
    dot(17.5, 4.5, 2.6, 2.6, "#f0c030"); ink([[17.5, 0.8], [17.5, 1.5]], "#f0c030"); ink([[21, 4.5], [21.6, 4.5]], "#f0c030");
    dot(7, 6, 2, 2, "#e8a070"); ink([[7, 8], [7, 14]], "#3a5ad0"); ink([[7, 14], [5, 18]], "#3a5ad0"); ink([[7, 14], [9, 18]], "#3a5ad0");
    ink([[7, 10], [11, 7]], "#3a5ad0"); ink([[11, 7], [13, 2]], "#b8c0d0"); ink([[10, 6], [12, 8]], "#e0b030"); ink([[7, 10], [4, 12]], "#3a5ad0"); ink([[5, 4], [9, 4]], "#d84a4a");
  }));
  def("drawing_biscuit", { group: "Pip's room", label: "Crayon drawing: Biscuit", mount: "wall", z: 30, w: 24, h: 26, ax: 12, ay: 26 }, (B, s, M) => paperArt(B, M, (ink, dot) => {
    ink([[0, 19], [21, 19]], "#5a9a4a");
    dot(10, 12, 6, 3.2, "#c8884a"); dot(9, 11, 3, 1.6, "#3a2c26"); dot(16.5, 8.5, 2.8, 2.6, "#c8884a"); dot(15, 9.5, 1.2, 2.4, "#8a5426");
    ink([[6, 14], [6, 18]], "#c8884a"); ink([[9, 15], [9, 18]], "#c8884a"); ink([[12, 15], [12, 18]], "#c8884a"); ink([[15, 14], [15, 18]], "#c8884a");
    ink([[4, 11], [2, 7]], "#c8884a"); ink([[1, 8], [0, 9]], "#c8884a");                                // the wagging tail (and its swish)
    ink([[19, 9], [19.5, 9]], "#2a1c24"); ink([[17, 7.5], [17, 7.5]], "#2a1c24"); ink([[19, 10], [19, 12]], "#ff7a9a");
    dot(3, 17, 1.6, 1.6, "#d84a4a"); ink([[14, 2], [16, 4], [18, 2]], "#d84a4a");                  // his ball, a heart
  }));
  def("drawing_dragon", { group: "Pip's room", label: "Crayon drawing: a dragon", mount: "wall", z: 30, w: 24, h: 26, ax: 12, ay: 26 }, (B, s, M) => paperArt(B, M, (ink, dot) => {
    dot(13, 12, 5.5, 3.4, "#5aa850"); dot(6.5, 8, 2.6, 2.2, "#5aa850"); ink([[18, 12], [21, 9], [22, 11]], "#5aa850");
    ink([[11, 9], [14, 3], [17, 9]], "#3e8a3a"); ink([[14, 3], [14, 9]], "#3e8a3a");                  // a wing
    for (const x of [10, 13, 16]) ink([[x, 8.5], [x + 1, 7]], "#e0b030");                          // spikes
    ink([[10, 15], [10, 18]], "#5aa850"); ink([[16, 15], [16, 18]], "#5aa850"); ink([[5.5, 7.5], [5.5, 7.5]], "#2a1c24");
    ink([[4, 9], [1, 8]], "#ff8a2a"); ink([[4, 10], [0, 11]], "#ffc040"); ink([[3, 9.5], [1, 10]], "#d84a4a");   // fire!
    ink([[0, 19], [21, 19]], "#8a6a40"); dot(2, 15, 1, 1, "#e8a070"); ink([[2, 16], [2, 18]], "#3a5ad0"); ink([[2, 16], [4, 14]], "#b8c0d0");   // the tiny hero
  }));
  // the wooden horse: a toy rocking horse (dappled, a red saddle, a yarn mane) on red rockers
  def("wooden_horse", { group: "Pip's room", label: "Wooden rocking horse", mount: "floor", interact: { label: "Rock it" }, w: 28, h: 24, ax: 14, ay: 24, solid: { x0: -10, y0: -6, x1: 10, y1: 0 } }, (B, s, M) => {
    const F = 24, W = ["#f6f0e4", "#e2d6c2", "#bcae96", "#8a7c66"];
    B.mark();
    for (let x = 2; x <= 26; x += 0.5 / B.k) { const t = (x - 14) / 12, y = F - 3 + 2.4 * t * t - 0.6; B.rect(x, y, x + 1, y + 2, (wx, yy, X, Y, u, v) => B.tone(M.cap, v < 0.5 ? 0.8 : 0.4, X, Y)); }
    for (const [xa, xb] of [[8, 7], [10, 11], [18, 17], [20, 21]]) B.line(xa, F - 9, xb, F - 3, W[2]);
    B.ell(14, F - 11, 7.5, 3.6, (x, y, X, Y, u, v) => (B.three && hash(Math.floor(x), Math.floor(y)) > 0.8 ? W[2] : B.tone(W, 0.65 - v * 0.3 - u * 0.1, X, Y)));
    B.poly([[19, F - 13], [22, F - 20], [26, F - 18], [25.5, F - 16], [22.5, F - 16.5], [21, F - 11]], (x, y, X, Y) => B.tone(W, 0.6 - (x - 19) * 0.03, X, Y));
    B.rect(11, F - 15, 16, F - 12, (x, y, X, Y, u, v) => B.tone(M.cap, v < 0.4 ? 0.8 : 0.45, X, Y));
    B.line(4, F - 13, 7, F - 11, M.walnut[1]); B.line(4, F - 12, 6.5, F - 10, M.walnut[2]);
    B.out();
    for (let i = 0; i < 4; i++) B.rect(19.5 + i * 0.8, F - 20 + i * 1.6, 21 + i * 0.8, F - 18.5 + i * 1.6, M.walnut[1]);
    B.set(24, F - 18, M.ink);
  });
  // his pennant: red felt with a cream trim and a star, on a dowel, hung from a nail by a string
  def("pennant", { group: "Pip's room", label: "Pennant", mount: "wall", z: 44, w: 32, h: 20, ax: 16, ay: 20 }, (B, s, M) => {
    B.mark(); B.line(4, 6, 14, 1, M.cream[2]); B.line(14, 1, 24, 6, M.cream[2]); B.ell(14, 1, 1, 1, M.brass[1]); B.out();
    B.mark();
    B.poly([[4, 6], [30, 11.5], [4, 17]], (x, y, X, Y) => B.tone(M.cap, 0.6 - Math.abs(y - 11.5) * 0.03 - (x - 4) * 0.008, X, Y));
    B.rect(4, 6, 6.5, 17, M.cream[1]);
    for (const [x, y] of [[13, 10], [14, 11], [12, 11], [13, 11], [13, 12], [12, 13], [14, 13]]) B.set(x, y, M.cream[0]);
    B.rect(2.5, 4, 4.5, 19, (x, y, X, Y, u) => B.tone(M.wood, u < 0.5 ? 0.8 : 0.4, X, Y));
    B.out();
  });

  // ---------------------------------------------------------------------------------------------- register (3D)
  I.recipes = RECIPES;
  I.recipe = (name) => RECIPES[name] || null;
  // (registry v2) a look at another scale and / or with some ramps swapped (paint time: outlines, dither and grain stay)
  function lookWith(look, po) {
    if (!po || ((po.scale || 1) === 1 && !(po.ramps && Object.keys(po.ramps).length))) return look;
    return Object.assign({}, look, { k: look.k * (po.scale || 1), pal: po.ramps && Object.keys(po.ramps).length ? Object.assign({}, look.pal, po.ramps) : look.pal });
  }
  // a recipe's painter and meta for the registry: re-renders at any scale (look.k), recolours by its ramps (M), S only
  // until it's remodelled (tools/map-editor/CATALOGUE.md: REMODEL)
  const recipePainter = (name, lookFn) => (st, sty, rot, po) => { const L = lookFn(); return L ? paintRecipe(name, st, lookWith(L, po)) : null; };
  function recipeMeta(name) {
    const r = RECIPES[name], m = Object.assign(publicMeta(r.meta), { caps: { scale: "model", pal: true } });
    if (I.defineRegions) I.defineRegions(m, () => { const rec = {}; for (const st of r.meta.states || ["default"]) paintRecipe(name, st, Object.assign({}, LOOK3, { k: 0.5, pal: I.recorder(LOOK3.pal, rec) })); return rec; });
    return m;
  }
  I.kit = { buf, hash, rng, col, MAT, LOOK3, paintRecipe, publicMeta, box, ball, post, stones, lookWith, recipePainter, recipeMeta };
  if (I.addPalette) I.addPalette(MAT);
  for (const name of Object.keys(RECIPES)) I.register("3d", name, recipePainter(name, () => LOOK3), recipeMeta(name));
  // (art2d/interior2d.js waits for the recipes if it loaded first)
  if (I._later) { const fns = I._later.splice(0); for (const f of fns) f(); }
})(typeof window !== "undefined" ? window : globalThis);
