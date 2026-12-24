// Pip's Homestead: workshop assets and library overrides at runtime (tools/map-editor/PLAN.md P15 and "library control").
// Small and data-only: it never changes the art files. Loaded right after shared/village-assets-custom.js (index.html and
// Dayspring's boot.js), so every library is registered before it runs.
//   · WORKSHOP ASSETS (assets/workshop/<id>.json, "pip-workshop", made in the map editor's Workshop from primitives): each
//     is turned into a model on the home library's voxel engine (art3d/furn-home3d.js, Village.FurnHome) and registered
//     in Village.Interior under its id (ws_<slug>) in both styles — so it gets the 8 rotations, the free scale, region
//     recolours, states and animation frames, its light, seat and surface exactly as the library pieces do.
//     Parts: box, plank, cylinder, cone, sphere, wedge, torus, lathe (a turned profile), extrude (an outline with a
//     thickness) and flame (a glowing billboard); each { pos (its centre), size (its box), rot [x, y, z]° (z, then y, then x
//     applied last-first: R = Rz·Ry·Rx), region, mat?, grain?, bevel?, pattern?, glow?, flat?, cut? (carves the parts it
//     overlaps), hollow?, mirror? ("x": a reflected twin), group? }; states override parts (hidden / pos / size / rot).
//   · OVERRIDES (assets/overrides/<name>.json, "pip-override"): the meta of ANY registered asset edited as data (label,
//     tags, category, era, against, light, seat, surface, footprint, collision, occluder / fade, interaction label,
//     presets, region labels, the default colours, states shown, hidden / deprecated / superseded by).
//   Data: Village.AssetsWorkshop / Village.AssetOverrides (the bundle) and, in test play, window.__TEST_WORKSHOP /
//   __TEST_OVERRIDES.
//   Village.Workshop = { register(def), unregister(name), registerAll(map), build(def), partsAt(def, state), shapeOf(part),
//     rampFor(def, part, look), regionsOf(def), setOverride(name, ov | null), overrides(), KINDS, ready }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Workshop) return;
  const I = () => V.Interior, FH = () => V.FurnHome;
  const { sqrt, abs, min, max, cos, sin, PI, floor } = Math, D2R = PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smax = (a, b, k) => (k > 0 ? (a + b + sqrt((a - b) * (a - b) + k * k)) / 2 : a > b ? a : b);
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const num = (v, d) => (Number.isFinite(+v) ? +v : d);
  const v3 = (a, d) => [num(a && a[0], d[0]), num(a && a[1], d[1]), num(a && a[2], d[2])];

  // ---------------------------------------------------------------------------------------------- the primitives
  const KINDS = {
    box: { label: "Box", size: [8, 8, 8] }, plank: { label: "Plank", size: [24, 6, 1.5] }, cylinder: { label: "Cylinder", size: [6, 6, 10] },
    cone: { label: "Cone", size: [8, 8, 10], taper: 0.2 }, sphere: { label: "Sphere / ellipsoid", size: [8, 8, 8] }, wedge: { label: "Wedge", size: [8, 8, 6] },
    torus: { label: "Torus / ring", size: [10, 10, 2] }, lathe: { label: "Lathe (turned)", size: [3, 3, 10], profile: [[0, 0.7], [0.1, 1], [0.25, 0.6], [0.5, 0.8], [0.75, 0.55], [0.9, 0.9], [1, 0.7]] },
    extrude: { label: "Extrude (outline)", size: [12, 1.5, 12], plane: "xz", outline: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.2], [0, 0.5], [-0.5, 0.2]] },
    flame: { label: "Flame (glow)", size: [3, 3, 6] },
  };
  // R = Rz·Ry·Rx (row-major 3×3)
  function rotM(r) {
    const [a, b, c] = v3(r, [0, 0, 0]).map((q) => q * D2R), ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b), cc = cos(c), sc = sin(c);
    return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
  }
  const mulV = (R, x, y, z) => [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
  const mulT = (R, x, y, z) => [R[0] * x + R[3] * y + R[6] * z, R[1] * x + R[4] * y + R[7] * z, R[2] * x + R[5] * y + R[8] * z];
  // the 2D distance to a closed polygon (negative inside)
  function polyD(P, u, v) {
    let d = Infinity, s = 1;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const ax = P[i][0], ay = P[i][1], ex = P[j][0] - ax, ey = P[j][1] - ay, wx = u - ax, wy = v - ay, ee = ex * ex + ey * ey || 1e-9;
      const t = clamp((wx * ex + wy * ey) / ee, 0, 1), bx = wx - ex * t, by = wy - ey * t; d = min(d, bx * bx + by * by);
      const c1 = v >= ay, c2 = v < P[j][1], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * sqrt(d);
  }
  function interp(prof, t) {
    if (!prof || !prof.length) return 1; if (t <= prof[0][0]) return prof[0][1];
    for (let i = 1; i < prof.length; i++) if (t <= prof[i][0]) { const a = prof[i - 1], b = prof[i], f = (t - a[0]) / ((b[0] - a[0]) || 1e-9); return a[1] + (b[1] - a[1]) * f; }
    return prof[prof.length - 1][1];
  }
  // a part's shape in its own space (centred on the origin, its box = size)
  function localShape(p) {
    const S = FH().shapes, [sx, sy, sz] = v3(p.size, KINDS[p.kind]?.size ?? [8, 8, 8]).map((q) => max(0.2, q)), hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const bev = num(p.bevel, p.kind === "plank" ? 0.4 : 0);
    switch (p.kind) {
      case "cylinder": case "cone": case "lathe": {
        const prof = p.kind === "cone" ? ((t) => 1 + (num(p.taper, 0.2) - 1) * t) : p.kind === "lathe" ? ((t) => interp(p.profile ?? KINDS.lathe.profile, t)) : null;
        const sc = p.kind === "lathe" ? max(1, ...(p.profile ?? KINDS.lathe.profile).map((q) => q[1])) : p.kind === "cone" ? max(1, num(p.taper, 0.2)) : 1;
        let sh = S.Cyl(0, 0, hx / sc, hy / sc, -hz, hz, prof ? (t) => max(0.04, prof(t)) : null);
        const t = num(p.hollow, 0);
        if (t > 0) { const inner = S.Cyl(0, 0, max(0.3, hx / sc - t), max(0.3, hy / sc - t), -hz + t, hz + 2, prof ? (q) => max(0.04, prof(q)) : null), g0 = sh.g; sh = { bb: sh.bb, g: (x, y, z, k) => smax(g0(x, y, z, k), -inner.g(x, y, z, k), k * 0.5) }; }
        return sh;
      }
      case "sphere": return S.Ell(0, 0, 0, hx, hy, hz);
      case "torus": { const r = max(0.2, min(hz, hx * 0.9, hy * 0.9)); return S.Torus(0, 0, 0, max(0.2, hx - r), max(0.2, hy - r), r, "z"); }
      case "wedge": { const b = S.Box(-hx, hx, -hy, hy, -hz, hz, bev), L = sqrt(sz * sz + sy * sy) || 1; return { bb: b.bb, g: (x, y, z, k) => smax(b.g(x, y, z, k), (sz * y + sy * z) / L, k * 0.6) }; }
      case "extrude": {
        const pl = p.plane ?? "xz", O = (p.outline && p.outline.length > 2 ? p.outline : KINDS.extrude.outline);
        const [su, sv, sa] = pl === "xy" ? [sx, sy, sz] : pl === "yz" ? [sy, sz, sx] : [sx, sz, sy], P = O.map((q) => [q[0] * su, q[1] * sv]);
        return { bb: [-hx, -hy, -hz, hx, hy, hz], g: (x, y, z, k) => { const [u, v, a] = pl === "xy" ? [x, y, z] : pl === "yz" ? [y, z, x] : [x, z, y]; return smax(polyD(P, u, v), abs(a) - sa / 2, k * 0.9); } };
      }
      default: return S.Box(-hx, hx, -hy, hy, -hz, hz, bev);   // box, plank
    }
  }
  // the part placed: turned (R = Rz·Ry·Rx), moved to pos, mirrored across x = 0 for the twin
  function shapeOf(p, mirror) {
    const L = localShape(p), R = rotM(p.rot), [px, py, pz] = v3(p.pos, [0, 0, 0]), m = mirror ? -1 : 1;
    const [x0, y0, z0, x1, y1, z1] = L.bb, bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) { const w = mulV(R, x, y, z), q = [(w[0] + px) * m, w[1] + py, w[2] + pz]; for (let i = 0; i < 3; i++) { bb[i] = min(bb[i], q[i]); bb[i + 3] = max(bb[i + 3], q[i]); } }
    return { bb, g: (x, y, z, k) => { const l = mulT(R, x * m - px, y - py, z - pz); return L.g(l[0], l[1], l[2], k); } };
  }

  // ---------------------------------------------------------------------------------------------- states, colours
  const stem = (s) => String(s).replace(/\d+$/, "");
  function partsAt(def, state) {
    const SD = def.stateDefs || {}, st = String(state ?? ""), ovs = [SD[stem(st)], st !== stem(st) ? SD[st] : null].filter(Boolean);
    return (def.parts || []).map((p0) => {
      const p = Object.assign({}, p0);
      for (const o of ovs) { const q = o.parts && o.parts[p.id]; if (q) for (const k of ["hidden", "pos", "size", "rot", "region", "mat"]) if (q[k] !== undefined) p[k] = clone(q[k]); }
      return p;
    }).filter((p) => !p.hidden);
  }
  const keyOf = (region) => "wsr_" + region;
  function regionRamp(def, region, look) {
    const R = (def.regions || {})[region] || {}, pal = (look && look.pal) || FH().PAL3, P3 = FH().PAL3;
    if (R.mat && (pal[R.mat] || P3[R.mat])) return pal[R.mat] || P3[R.mat];
    if (Array.isArray(R.ramp) && R.ramp.length === 4) return R.ramp;
    if (R.color && V.Ramp) return V.Ramp.from(R.color, { glow: Boolean(R.glow) });
    return P3.oak;
  }
  function rampFor(def, p, look) {
    const region = p.region || "wood", pal = (look && look.pal) || {};
    if (pal[keyOf(region)]) return pal[keyOf(region)];   // (a recolour: the registry's ramps for the region)
    if (p.mat && (pal[p.mat] || FH().PAL3[p.mat])) return pal[p.mat] || FH().PAL3[p.mat];
    return regionRamp(def, region, look);
  }
  // the colour regions as the registry v2 names them (Village.Interior.regions / rampsFor)
  function regionsOf(def) {
    const out = {}, used = new Set((def.parts || []).map((p) => p.region || "wood"));
    for (const st of Object.values(def.stateDefs || {})) for (const q of Object.values(st.parts || {})) if (q.region) used.add(q.region);
    for (const r of Object.keys(def.regions || {})) used.add(r);
    for (const r of used) { const R = (def.regions || {})[r] || {}, k = keyOf(r), ramp = regionRamp(def, r, FH().LOOK3); out[r] = { label: R.label || (r.charAt(0).toUpperCase() + r.slice(1)), std: R.std || r.replace(/\d+$/, ""), from: [k], primary: k, base: { [k]: ramp }, default: ramp, glow: Boolean(R.glow) }; }
    return out;
  }
  // light-bias patterns on a part's faces (u, v across the face, n the normal)
  function patternFn(p) {
    const kind = p.pattern; if (!kind || kind === "none") return null;
    const front = (n) => abs(n[1]) > 0.55, top = (n) => n[2] > 0.55;
    return (x, y, z, n) => {
      const u = front(n) ? x : top(n) ? x : y, v = top(n) ? y : z;
      switch (kind) {
        case "boards": { const a = p.grain === "y" ? (top(n) ? x : u) : top(n) ? y : v; return ((a % 3) + 3) % 3 < 0.5 ? -0.28 : null; }
        case "panel": { if (!front(n)) return null; const [px, , pz] = v3(p.pos, [0, 0, 0]), [sx, , sz] = v3(p.size, [8, 8, 8]), du = abs(x - px) - (sx / 2 - 1.6), dv = abs(z - pz) - (sz / 2 - 1.6); return du < 0 && dv < 0 ? (du > -0.6 || dv > -0.6 ? -0.32 : 0.06) : null; }
        case "stripes": return ((floor(v / 2) % 2) + 2) % 2 ? -0.16 : null;
        case "check": return (((floor(u / 2) + floor(v / 2)) % 2) + 2) % 2 ? -0.18 : 0.06;
        case "dots": return ((u % 3) + 3) % 3 < 1 && ((v % 3) + 3) % 3 < 1 ? -0.3 : null;
        case "speckle": { const h = sin(floor(x * 2) * 127.1 + floor(y * 2 + z * 1.7) * 311.7) * 43758.5453; return h - floor(h) > 0.9 ? 0.3 : null; }
        default: return null;
      }
    };
  }

  // ---------------------------------------------------------------------------------------------- the model
  // build(S, state, C): FurnHome's builder contract (S.add / S.bill), so the voxel engine paints it like any library piece
  function build(def) {
    return (S, st, C) => {
      const parts = partsAt(def, st), cuts = parts.filter((p) => p.cut && p.kind !== "flame"), look = C && C.look;
      const cutShapes = cuts.flatMap((p) => [shapeOf(p), p.mirror === "x" ? shapeOf(p, true) : null].filter(Boolean).map((sh) => ({ sh, group: p.group || null })));
      const hits = (bb, c) => !(c.bb[3] < bb[0] || c.bb[0] > bb[3] || c.bb[4] < bb[1] || c.bb[1] > bb[4] || c.bb[5] < bb[2] || c.bb[2] > bb[5]);   // (a cut in a group carves only that group)
      for (const p of parts) {
        if (p.cut) continue;
        const twins = p.mirror === "x" ? [false, true] : [false];
        if (p.kind === "flame") {
          const K = V.LibKit; if (!K) continue;
          for (const m of twins) { const [x, y, z] = v3(p.pos, [0, 0, 0]), sz = v3(p.size, KINDS.flame.size)[2]; S.bill(m ? -x : x, y, z - sz / 2, 5, sz > 7 ? 9 : 8, K.flame(C, (C.frame || 0) + (m ? 1 : 0), { big: sz > 7, low: sz < 4 }), { bias: 3 }); }
          continue;
        }
        const ramp = rampFor(def, p, look), tex = patternFn(p);
        for (const m of twins) {
          const sh = shapeOf(p, m), cut = cutShapes.filter((c) => hits(sh.bb, c.sh) && (!c.group || c.group === p.group)).map((c) => c.sh);
          const o = { part: p.group || p.id, grain: p.grain && p.grain !== "none" ? p.grain : p.kind === "plank" ? longest(p) : undefined, seed: num(p.seed, undefined) };
          if (cut.length) o.cut = cut; if (tex) o.tex = tex; if (p.glow) o.glow = true; if (p.flat) o.flat = true; if (p.noShadow) o.noShadow = true; if (p.light != null) o.a = 0.5 + num(p.light, 0);
          S.add(sh, ramp, o);
        }
      }
    };
  }
  function longest(p) { const s = v3(p.size, [8, 8, 8]); return s[0] >= s[1] && s[0] >= s[2] ? "x" : s[1] >= s[2] ? "y" : "z"; }

  // ---------------------------------------------------------------------------------------------- registering
  const DEFS = {};
  const MOUNT_LAYER = { table: "small-object", wall: "wall-mount", overhead: "overhead", flat: "floor-decal", floor: "furniture" };
  function metaOf(def) {
    const F = FH(), name = def.id, m = F.metaOf(name), x = def.meta || {};
    m.lib = "workshop"; m.workshop = true; m.name = def.name || name; m.label = def.label || def.name || name; m.era = def.era || "1890s";
    m.cat = def.cat || "Workshop/My pieces"; m.group = "Workshop"; m.set = def.set || "workshop"; m.tags = (def.tags || []).slice();
    m.against = def.against || "free"; m.anchor = { x: 0, y: 0, z: 0, at: "the middle of the footprint's front edge, on what it stands on" };
    m.layer = MOUNT_LAYER[def.mount || "floor"] || "furniture";
    m.collide = x.collide ? clone(x.collide) : def.mount === "flat" ? [] : [{ layer: m.layer, box: "foot", h: num(x.h, 10) }];
    m.scale = { min: 0.25, max: 8 };
    for (const k of ["light", "lie", "occluder", "fadeH", "fadeTo", "interact", "palettes", "container"]) if (x[k] != null) m[k] = clone(x[k]);
    if (def.anim) m.anim = clone(def.anim);
    if (def.registryId != null) m.id = def.registryId;
    m.wsVersion = def.version || 1;
    const regs = regionsOf(def);
    Object.defineProperty(m, "regions", { configurable: true, enumerable: false, get() { return regs; } });
    return m;
  }
  function register(def) {
    const F = FH(), Iv = I(); if (!F || !F.def || !Iv || !Iv.register || !def || !def.id) return false;
    const x = def.meta || {}, foot = def.foot || { w: 16, d: 16 }, states = def.states && def.states.length ? def.states.slice() : ["default"];
    const fm = { cat: def.cat, label: def.label || def.name, w: max(1, num(foot.w, 16)), d: max(1, num(foot.d, 16)), states, against: def.against || "free", mount: def.mount || "floor", solid: def.mount && def.mount !== "floor" ? false : undefined };
    if (def.mount === "wall" || def.mount === "overhead") fm.z = num(def.z, 30);
    if (x.surface && x.surface.z != null) fm.surface = { z: num(x.surface.z, 0) };
    if (x.seat) fm.seat = { S: { x: num(x.seat.x, 0), y: num(x.seat.y, -foot.d / 2), z: num(x.seat.z, 10) } };
    if (x.interact) fm.interact = clone(x.interact);
    if (def.anim) fm.anim = clone(def.anim);
    F.def(def.id, fm, build(def));
    const pc = F.PIECES[def.id]; pc.lib = "workshop"; pc.extra = x;
    DEFS[def.id] = def;
    const meta = metaOf(def);
    const painter = (style) => (st, sty, rot, po) => {
      const L0 = style === "2d" ? F.LOOK2 : F.LOOK3, fin = style === "2d" ? F.finish2 : F.finish3;
      const look = po && po.ramps && Object.keys(po.ramps).length ? Object.assign({}, L0, { pal: Object.assign({}, L0.pal, po.ramps) }) : L0;
      return shift(F.paint(def.id, st, rot || "S", look, fin, po && po.scale), def.anchor, style, po);
    };
    Iv.register("3d", def.id, painter("3d"), meta);
    const two = () => { if (!F.LOOK2 || !F.finish2) return false; Iv.register("2d", def.id, painter("2d"), meta); return true; };
    if (!two() && root.setInterval) { let n = 0; const t = root.setInterval(() => { if (two() || ++n > 400) root.clearInterval(t); }, 50); }
    return true;
  }
  function unregister(name) {
    const Iv = I(); delete DEFS[name]; if (FH() && FH().PIECES) delete FH().PIECES[name];
    if (!Iv) return;
    for (const s of ["3d", "2d"]) if (Iv.sprites[s]) delete Iv.sprites[s][name];
    for (const k of [...Iv._cache.keys()]) if (k.split("|")[1] === name) Iv._cache.delete(k);
    if (Iv._v2) for (const k of [...Iv._v2.map.keys()]) if (k.split("|")[1] === name) { Iv._v2.bytes -= Iv._v2.map.get(k)._bytes || 0; Iv._v2.map.delete(k); }
  }
  function registerAll(map) { let n = 0; for (const d of Object.values(map || {})) if (d && d.format === "pip-workshop" && !d.disabled) { try { if (register(d)) n++; } catch (e) { console.warn("workshop asset " + d.id + ":", e); } } return n; }

  // ---------------------------------------------------------------------------------------------- overrides (any asset)
  const OV = {};
  const META_KEYS = ["label", "name", "tags", "cat", "era", "set", "against", "light", "surface", "foot", "collide", "occluder", "fadeH", "fadeTo", "interact", "palettes", "statesShown", "lie", "hidden", "deprecated", "supersededBy", "note"];
  // the art drawn offset from its spot (world px: x right, y toward the front), both styles, any scale
  function shift(out, off, style, po) { if (!out || !off || (!off.dx && !off.dy)) return out; const kk = (style === "2d" ? 0.6 : 1) * ((po && po.scale) || 1); out.ax = (out.ax || 0) - Math.round(num(off.dx, 0) * kk); out.ay = (out.ay || 0) - Math.round(num(off.dy, 0) * kk); out.anchor = { x: out.ax, y: out.ay }; return out; }
  let applying = false;
  const ORIG = new Map();   // style|name → the art's own painter (registering makes a new entry, so it's kept here)
  function apply(style, name) {
    const Iv = I(), e = Iv && Iv.sprites[style] && Iv.sprites[style][name]; if (!e) return;
    const m = e.meta, o = OV[name], mm = (o && o.meta) || {}, key = style + "|" + name;
    if (!ORIG.has(key)) ORIG.set(key, e.painter);
    let painter = ORIG.get(key);
    if (m.__ovBase) { for (const [k, v] of Object.entries(m.__ovBase)) { if (v === undefined) delete m[k]; else m[k] = v; } delete m.__ovBase; }
    if (m.__regs0) { Object.defineProperty(m, "regions", m.__regs0); delete m.__regs0; }
    if (o) {
      const base = {};
      for (const k of META_KEYS) { const v = k === "hidden" || k === "deprecated" || k === "supersededBy" || k === "note" ? (o[k] ?? mm[k]) : mm[k]; if (v === undefined) continue; base[k] = Object.prototype.hasOwnProperty.call(m, k) ? m[k] : undefined; m[k] = clone(v); }
      if (mm.seat && Iv.toAnchor) { base.seat = m.seat; const f = (m.foot || { w: 16, d: 16 }), s = mm.seat, at = {}; for (const r of (Iv.ROTS8 || ["S"])) at[r] = Iv.toAnchor(f, r, num(s.x, 0), num(s.y, 0) + f.d / 2, num(s.z, 10)); m.seat = at; }
      // seat points (benches, settees): [[x, y, z], …] at S, turned with the piece
      if (Array.isArray(mm.seats) && Iv.toAnchor) { base.seats = Object.prototype.hasOwnProperty.call(m, "seats") ? m.seats : undefined; const f = (m.foot || { w: 16, d: 16 }), at = {}; for (const r of (Iv.ROTS8 || ["S"])) at[r] = mm.seats.map((q) => Iv.toAnchor(f, r, num(q[0], 0), num(q[1], 0) + f.d / 2, num(q[2], 10))); m.seats = at; }
      Object.defineProperty(m, "__ovBase", { value: base, configurable: true, enumerable: false, writable: true });
      if (mm.regionLabels || mm.regionDefaults) {
        const d0 = Object.getOwnPropertyDescriptor(m, "regions");
        if (d0) {
          Object.defineProperty(m, "__regs0", { value: d0, configurable: true, enumerable: false, writable: true });
          let cache = null;
          Object.defineProperty(m, "regions", { configurable: true, enumerable: false, get() { if (cache) return cache; const R = (d0.get ? d0.get.call(m) : d0.value) || {}; cache = {}; for (const [k, r] of Object.entries(R)) cache[k] = Object.assign({}, r, mm.regionLabels && mm.regionLabels[k] ? { label: mm.regionLabels[k] } : {}); return cache; } });
        }
      }
      // the painter: the footprint (its collision) and the default colours
      if (mm.foot || mm.anchor || (mm.regionDefaults && Object.keys(mm.regionDefaults).length)) {
        const p0 = painter;
        painter = function (st, sty, rot, po) {
          let q = po;
          if (mm.regionDefaults && m.caps && m.caps.pal && Iv.rampsFor) { const r = Iv.rampsFor(m, mm.regionDefaults); q = Object.assign({ scale: 1 }, po || {}, { ramps: Object.assign({}, r, (po && po.ramps) || {}) }); }
          const out = p0.call(this, st, sty, rot, q);
          if (out && mm.foot && Iv.footAt) {
            const sc = (po && po.scale) || 1, f = { w: num(mm.foot.w, 16) * sc, d: num(mm.foot.d, 16) * sc }, F2 = Iv.footAt(f, rot || "S");
            out.foot = F2; if (out.solid !== null && m.mount !== "wall" && m.mount !== "table") { out.solid = { x0: -F2.w / 2, y0: -F2.d, x1: F2.w / 2, y1: 0 }; if (Iv.turn && Iv.turn(rot || "S").diag && Iv.footPoly) out.solidPoly = Iv.footPoly(f, rot); else delete out.solidPoly; }
          }
          return mm.anchor ? shift(out, mm.anchor, sty || style, po) : out;
        };
      }
    }
    applying = true; try { Iv.register(style, name, painter, m); } finally { applying = false; }
    if (!o) ORIG.delete(key);
  }
  function setOverride(name, ov) { if (ov) OV[name] = clone(ov); else delete OV[name]; for (const s of ["3d", "2d"]) apply(s, name); }
  function hookRegister() {
    const Iv = I(); if (!Iv || !Iv.register || Iv.register.__ws) return;
    const r0 = Iv.register;
    Iv.register = function (style, name, painter, meta) { const out = r0.apply(this, arguments); if (!applying) { ORIG.delete(style + "|" + name); if (OV[name]) apply(style, name); } return out; };
    Iv.register.__ws = true;
  }

  V.Workshop = { register, unregister, registerAll, build, partsAt, shapeOf, localShape, rampFor, regionRamp, regionsOf, metaOf, setOverride, overrides: () => OV, DEFS, KINDS, rotM, mulV, mulT, polyD, ready: false };

  // ---------------------------------------------------------------------------------------------- at load
  try {
    hookRegister();
    const ovs = Object.assign({}, V.AssetOverrides || {}, root.__TEST_OVERRIDES || {});
    for (const [k, o] of Object.entries(ovs)) if (o && o.format === "pip-override") setOverride(o.id || k, o);
    if (FH() && FH().def) registerAll(Object.assign({}, V.AssetsWorkshop || {}, root.__TEST_WORKSHOP || {}));
    V.Workshop.ready = true;
  } catch (e) { console.warn("workshop: couldn't load the workshop assets / overrides", e); }
})(typeof window !== "undefined" ? window : globalThis);
