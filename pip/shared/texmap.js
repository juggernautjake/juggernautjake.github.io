// Texture mapping on any asset (TEX: the owner, 2026-10-06 "apply those textures to any solid colour on an asset"): a colour
// REGION of any model or piece can be filled with a material, texture or pattern from the materials libraries
// (shared/materials-lib.js, materials-lib2.js, materials-lib3.js; Village.Materials) instead of a flat colour, in both styles,
// all 8 views, at any scale.
//
// How it works (no per-frame pixel reads, nothing new in the frame loop):
//   - a region's value in the registry opts' pal may be a TEXTURE SPEC instead of "#hex" / a ramp:
//       { tex: "fab_gingham", p: { params }, pal: { materialRegion: "#hex" }, scale: 1, rot: 0, ox: 0, oy: 0,
//         anchor: "object" | "world", blend: 1, wx: 0, wy: 0 }
//     Interior.rampsFor turns it into a TEXTURED RAMP: a normal 4-tone ramp (the material's own main ramp, so outlines, deep
//     inner lines and anything that reads R[i] directly still work) carrying the spec on a hidden `.tex`.
//   - while a piece PAINTS (once per variant; the variant LRU caches the result), every pixel that would take a tone t of that
//     ramp (0 lit … 3 deep, after the renderer's own light from the upper left, dither and bevels) takes the texture's texel
//     instead, shifted by the same amount within the texel's own ramp (blend 1: a base-lit texel stays as painted, a lit face
//     one tone lighter, a shadowed face one darker, a deep line goes deep). So the light, the outline and the inner lines are
//     the piece's; the pattern is the material's; the colours stay in the look's palettes (both styles).
//   - the model renderers (FurnHome, FurnBig, FurnSeat) map by the surface's own model coordinates and normal (box mapping:
//     tops take x / y, fronts x / z, sides y / z), so the texture sticks to the piece in every one of the 8 views and at every
//     scale; painters that paint with the kit's buffer (Interior.kit.buf: recipes, structure pieces, materials) map in their
//     picture's own pixels (object-anchored by construction).
//   - anchor "world": the runtime (shared/village-building-run.js) adds the instance's position (wx, wy, world px) and the
//     model renderers turn the surface by the view, so planks run on from one placed piece to the next.
//   - the material tiles are painted into the kit's pixel buffers (never a canvas, never getImageData) and cached here (an LRU
//     of samplers, by material, params, colours, size).
//
//   Village.TexMap = {
//     isSpec(v), norm(v) → spec | null, key(v)
//     ramp(spec[, base]) → a textured ramp (base: the region's ramp, for the fallbacks)
//     idx(a, X, Y, three) → the kit's tone index for a light amount (3D: the checker dither where tones meet)
//     texel(R, t, u, v, k, three) → the colour (uint32, the kit's ABGR) of a textured ramp's tone t at the surface point
//                                   (u, v) (model px), k = canvas px per model px
//     uv(R, x, y, z, nx, ny, nz, rot) → [u, v] box-mapped (and turned to the world for anchor "world")
//     list(kind) → [{ id, label, fam, surf ("material" | "pattern"), kind }] what can be mapped
//     stats(), clear()
//   }
// Loaded after the interior kit (art3d/interior3d.js) and the materials libraries; it looks them up lazily, so order beyond
// that doesn't matter.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.TexMap && V.TexMap.ver >= 1) return;
  const floor = Math.floor, abs = Math.abs, round = Math.round;
  const SCALES = [0.25, 0.375, 0.5, 0.625, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];
  const snapScale = (s) => { s = +s || 1; let b = 1; for (const q of SCALES) if (abs(q - s) < abs(b - s)) b = q; return b; };
  const isSpec = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v) && typeof v.tex === "string" && v.tex.length > 0;
  const stable = (v) => (v == null || typeof v !== "object" ? JSON.stringify(v) : Array.isArray(v) ? "[" + v.map(stable).join(",") + "]" : "{" + Object.keys(v).sort().filter((k) => v[k] != null).map((k) => JSON.stringify(k) + ":" + stable(v[k])).join(",") + "}");
  function norm(v) {
    if (typeof v === "string" && v.startsWith("tex:")) v = { tex: v.slice(4) };
    if (!isSpec(v)) return null;
    const s = { tex: v.tex, p: v.p && typeof v.p === "object" && Object.keys(v.p).length ? v.p : null, pal: v.pal && typeof v.pal === "object" && Object.keys(v.pal).length ? v.pal : null,
      scale: snapScale(v.scale ?? 1), rot: ((round(+v.rot || 0) % 360) + 360) % 360, ox: +v.ox || 0, oy: +v.oy || 0, anchor: v.anchor === "world" ? "world" : "object",
      blend: Math.max(0, Math.min(1, v.blend == null ? 1 : +v.blend)), wx: +v.wx || 0, wy: +v.wy || 0 };
    return s;
  }
  const key = (v) => { const s = norm(v); return s ? stable(s) : ""; };

  // ---- the materials (any of the libraries: they all extend Village.Materials)
  const MT = () => V.Materials;
  const K = () => V.Interior && V.Interior.kit;
  function matOf(id) { const M = MT(); return M && M.BY_ID ? M.BY_ID.get(id) || null : null; }
  // the map editor's own materials ("mat:<id>", Village.BuildingArt.CUSTOM_MATS): a recipe with its saved params and colours,
  // or a hand-painted pixel pattern { w, h, pal, rle }
  const customOf = (id) => (typeof id === "string" && id.startsWith("mat:") && V.BuildingArt && V.BuildingArt.CUSTOM_MATS ? V.BuildingArt.CUSTOM_MATS.get(id) || null : null);
  function resolve(sp) {
    const cm = customOf(sp.tex);
    if (cm && cm.pixel) return { pixel: cm.pixel };
    if (cm && cm.gen) { const m = matOf(cm.gen); return m ? { m, p: Object.assign({}, cm.params, sp.p || {}), pal: Object.assign({}, cm.pal, sp.pal || {}) } : null; }
    const m = matOf(sp.tex); return m ? { m, p: sp.p, pal: sp.pal } : null;
  }
  const PATTERN_FAM = /paper|stencil|gingham|calico|tick|plaid|check|stripe|paisley|quilt|lace|damask|toile|tile|parquet|carpet|floorcloth|rug|pattern|print|weave/i;
  const surfOf = (m) => m.surf || (PATTERN_FAM.test((m.fam || "") + " " + m.id) ? "pattern" : "material");
  function list(kind) {
    const M = MT(); if (!M || !M.LIST) return [];
    const out = M.LIST.filter((m) => !m.overlay && (!kind || surfOf(m) === kind)).map((m) => ({ id: m.id, label: m.label, fam: m.fam || "", surf: surfOf(m), kind: m.kind, regions: Object.keys(m.regions || {}), presets: m.presets || {} }));
    const C = V.BuildingArt && V.BuildingArt.CUSTOM_MATS;
    if (C) for (const cm of C.values()) { const g = cm.gen ? matOf(cm.gen) : null, surf = cm.pixel ? "pattern" : g ? surfOf(g) : "material"; if (!kind || surf === kind) out.push({ id: cm.id, label: "★ " + (cm.name || cm.id), fam: "My materials", surf, kind: cm.kind, regions: g ? Object.keys(g.regions || {}) : [], presets: {} }); }
    return out;
  }

  // ---- colours
  const hexCache = new Map();
  function col(c) {
    if (typeof c === "number") return c;
    let v = hexCache.get(c);
    if (v === undefined) { const h = String(c).replace("#", ""); v = ((255 << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0; hexCache.set(c, v); }
    return v;
  }
  const isRamp = (v) => Array.isArray(v) && v.length === 4 && v.every((q) => typeof q === "string" && /^#[0-9a-f]{6}$/i.test(q));
  // a colour that's in none of the material's ramps: lit / dimmed by multiplying (literal colours in a recipe)
  const MUL = [1.14, 1, 0.8, 0.62];
  function mulCol(c, t, b) { const f = 1 + (MUL[t] - 1) * b, ch = (sh) => Math.min(255, round(((c >>> sh) & 255) * f)) << sh; return ((c & 0xff000000) | ch(16) | ch(8) | ch(0)) >>> 0; }

  // ---- the samplers: a material's tile painted at k (canvas px per material px) in a look, its texels and their ramps;
  // shaded[t] = the tile as it reads on a surface lit to tone t (blend applied)
  const SAMP = new Map(); let built = 0, hits = 0, bytes = 0;
  const KMAX = 4;
  function sampler(sp, three, kReq) {
    const kq = Math.max(0.15, Math.min(KMAX, round(kReq * 20) / 20));
    const skey = (three ? "3|" : "2|") + sp.tex + "|" + stable(sp.p) + "|" + stable(sp.pal) + "|" + kq + "|" + sp.blend + (customOf(sp.tex) ? "|" + stable(customOf(sp.tex)) : "");
    let S = SAMP.get(skey);
    if (S) { SAMP.delete(skey); SAMP.set(skey, S); hits++; return S; }
    const rs = resolve(sp), k = K(), M = MT(); if (!rs || !k) return null;
    let W, H, src, R = {}, m = rs.m;
    if (rs.pixel) {   // a pixel pattern: its own pixels (1 per material px), nearest-sampled to kq
      const P = rs.pixel, BA = V.BuildingArt, idx = BA.decodeRLE(P.rle, P.w * P.h), cols = (P.pal || []).map((q) => (typeof q === "string" ? col(q) : 0));
      W = Math.max(1, round(P.w * kq)); H = Math.max(1, round(P.h * kq)); src = new Uint32Array(W * H);
      for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { const v = idx[floor(Y / kq) * P.w + floor(X / kq)]; src[Y * W + X] = v ? cols[v - 1] || 0 : 0; }
    } else {
      if (!M) return null;
      if (M.installRamps) M.installRamps();
      const L0 = three ? k.LOOK3 : k.LOOK2 || k.LOOK3; if (!L0) return null;
      const look = Object.assign({}, L0, { k: kq });
      const B = k.buf(look, 80, 80, { tile: true });
      R = M.rampsOf ? M.rampsOf(m, rs.pal, look) : {};
      try { m.paint(B, R, Object.assign({}, m.params, rs.p || {})); } catch (e) { console.warn("texmap: material", sp.tex, e); return null; }
      W = B.W; H = B.H; src = B.px;
    }
    const n = W * H;
    // colour → [its ramp (uint32 ×4), tone]
    const rev = new Map();
    for (const r of Object.values(R)) if (isRamp(r)) { const ru = r.map(col); for (let i = 0; i < 4; i++) if (!rev.has(ru[i])) rev.set(ru[i], [ru, i]); }
    const shaded = [0, 1, 2, 3].map((t) => {
      const out = new Uint32Array(n), d = Math.round((t - 1) * sp.blend);
      for (let j = 0; j < n; j++) {
        const c = src[j]; if (!c) { out[j] = 0; continue; }
        const e = rev.get(c);
        out[j] = e ? e[0][Math.max(0, Math.min(3, e[1] + d))] : mulCol(c, t, sp.blend);
      }
      return out;
    });
    S = { W, H, k: kq, shaded, ramp: m ? R[Object.keys(m.regions || {})[0]] || null : null };
    SAMP.set(skey, S); built++; bytes += n * 16;
    while (SAMP.size > 48) { const [k0, v0] = SAMP.entries().next().value; SAMP.delete(k0); bytes -= v0.W * v0.H * 16; }
    return S;
  }

  // ---- the textured ramp
  function ramp(v, base) {
    const sp = norm(v); if (!sp) return null;
    const rs = resolve(sp), m = rs && rs.m, M = MT();
    let R = null;
    if (rs && rs.pixel && V.Ramp) { const c0 = (rs.pixel.pal || []).find((q) => typeof q === "string"); if (c0) R = V.Ramp.from(c0).slice(); }
    if (m && M) { const k = K(); const look = k ? k.LOOK3 : null; const rr = M.rampsOf && look ? M.rampsOf(m, rs.pal, look) : null; const first = rr && rr[Object.keys(m.regions || {})[0]]; if (isRamp(first)) R = first.slice(); }
    if (!R) R = isRamp(base) ? base.slice() : ["#c8a070", "#a88050", "#806040", "#584030"];
    Object.defineProperty(R, "tex", { value: sp, enumerable: false });
    Object.defineProperty(R, "texKey", { value: stable(sp), enumerable: false });
    return R;
  }

  // ---- the kit's tone index (art3d/interior3d.js buf.tone)
  const idx = (a, X, Y, three) => { if (three) a += ((X + Y) & 1) ? 0.035 : -0.035; return a > 0.72 ? 0 : a > 0.4 ? 1 : a > 0.13 ? 2 : 3; };

  // ---- a texel: (u, v) in model px on the surface, k canvas px per model px, t the tone the surface takes there
  function texel(R, t, u, v, k, three) {
    const sp = R.tex; if (!sp) return col(R[Math.max(0, Math.min(3, t))]);
    // (1 material px = scale model px = scale × k canvas px: the tile is painted at that k, so a texel is a canvas pixel;
    // the sampler is remembered on the spec, so a piece's thousands of texels look it up once)
    const want = (k || 1) * sp.scale, ck = (three ? "3|" : "2|") + want;
    let memo = sp.__s; if (!memo) { memo = {}; Object.defineProperty(sp, "__s", { value: memo, enumerable: false }); }
    const S = memo[ck] !== undefined ? memo[ck] : (memo[ck] = sampler(sp, three, want));
    if (!S) return col(R[Math.max(0, Math.min(3, t))]);
    let x = u + sp.ox, y = v + sp.oy;
    if (sp.rot) { const a = (sp.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), x2 = x * c + y * s; y = -x * s + y * c; x = x2; }
    const f = S.k / sp.scale;   // model px → tile px
    let X = floor(x * f + 1e-6) % S.W, Y = floor(y * f + 1e-6) % S.H; if (X < 0) X += S.W; if (Y < 0) Y += S.H;
    const c = S.shaded[Math.max(0, Math.min(3, t))][Y * S.W + X];
    return c || col(R[Math.max(0, Math.min(3, t))]);
  }
  // the texture's (u, v) on a surface point: box mapping by the normal; anchor "world" turns it to the view first
  function uv(R, x, y, z, nx, ny, nz, rot) {
    const sp = R.tex;
    if (sp && sp.anchor === "world" && rot && rot !== "S" && V.Interior && V.Interior.turn) {
      const T = V.Interior.turn(rot), p = T.f(x, y), q = T.f(nx, ny); x = p[0]; y = p[1]; nx = q[0]; ny = q[1];
    }
    if (sp && sp.anchor === "world") { x += sp.wx; y += sp.wy; }
    const ax = abs(nx), ay = abs(ny), az = abs(nz);
    if (az >= ax && az >= ay) return [x, y];      // a top (or an underside)
    if (ay >= ax) return [x, -z];                  // a front / back
    return [y, -z];                                // a side
  }
  // a picture painted with the kit's buffer: its pixel (X, Y) → texel
  function screen(R, a, X, Y, B) { return texel(R, idx(a, X, Y, B.three), X / B.k, Y / B.k, B.k, B.three); }

  // ---- the runtime: a placed instance's pal with its world anchors resolved (only specs with anchor "world" change)
  function place(pal, x, y) {
    if (!pal || typeof pal !== "object") return pal;
    let out = null;
    for (const [k, v] of Object.entries(pal)) if (isSpec(v) && v.anchor === "world") { (out = out || Object.assign({}, pal))[k] = Object.assign({}, v, { wx: round((+x || 0) % (80 * snapScale(v.scale ?? 1))), wy: round((+y || 0) % (80 * snapScale(v.scale ?? 1))) }); }
    return out || pal;
  }
  // anything that needs a flat colour for a spec (a swatch, a legacy path): the textured ramp's base
  const flat = (v) => { const R = ramp(v); return R ? R[1] : null; };

  V.TexMap = { ver: 1, isSpec, norm, key, ramp, idx, texel, uv, screen, place, flat, list, surfOf, snapScale, SCALES,
    stats: () => ({ samplers: SAMP.size, built, hits, mb: Math.round((bytes / 1048576) * 10) / 10 }), clear: () => { SAMP.clear(); bytes = 0; } };
})(typeof window !== "undefined" ? window : globalThis);
