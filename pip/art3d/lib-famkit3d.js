// Asset wave W3 (tools/map-editor/PLAN.md P14; CATALOGUE.md B.0 "the big parametric families"): the FAMILY KIT, the few
// things the W3 libraries (art3d/lib-cabinets3d.js, lib-bath3d.js, lib-chests3d.js, lib-hearths3d.js, lib-music3d.js,
// lib-wallart3d.js and their art2d twins) add to the W2 wave kit (art3d/lib-kit3d.js, Village.LibKit) for parametric pieces:
//   Village.FamKit.def(lib, name, meta, build)     a piece: LibKit's def() + public PARAMETERS. build(S, state, C, P): P = the
//     piece's parameters resolved (clamped numbers, valid choices, defaults filled in), so a family is ONE model whose parts
//     MOVE with the size (legs and doors go to the edges and are added as it grows; nothing turned is stretched).
//     meta.params: { key: { def, min, max, step } (numbers) | { def, of: [choices] } | { def, kind: "text" } }.
//     meta.footOf(P) → { w, d } the footprint for those parameters (default: P.w / P.d or the piece's own w / d).
//     meta.surfaceOf(P) → z of the top things stand on (a counter's height); meta.wall: true = a wall piece (strip collision
//     along the wall, wall attach, as art3d/lib-walldecor3d.js); meta.extra: anything else copied into the meta (container,
//     lock, chimney, snap, play, keyLook …); meta.outOf(P, scale) → fields for the record and the meta at those parameters
//     (a picture frame's picFace at its size).
//   Village.FamKit.register(lib, style), wire2d(lib)   registration in a style (the 2D twins call wire2d).
//   The painter takes the registry v2's popts (scale, ramps, params): get(style, name, state, rot, { params: { w: 48 } }).
//   Regions are found over every choice of every choice parameter (a lock plate that only the "padlock" choice paints is
//   still a region), named by the CATALOGUE standard with the piece's regionMap.
//   Shared bits for the W3 families: the extra ramps (PAL), masonry textures (stone / brick / river rock / cut stone /
//   tile), the FIRE (fire states, flames per state and frame, ember glow, the per-state light: CATALOGUE C.1) and steam.
// Needs art3d/lib-kit3d.js (and so art3d/furn-home3d.js) first.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, K = V.LibKit, FH = V.FurnHome, I = V.Interior;
  if (!K || !FH || !I) { console.warn("lib-famkit3d: needs art3d/lib-kit3d.js first"); return; }
  if (V.FamKit) return;
  const { sin, cos, abs, sqrt, floor, round, min, max, PI, hypot } = Math, TAU = PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---- the W3 ramps (added only where the name is new; region names come from the registry's standard or each piece's
  // regionMap)
  const PAL = {
    maple: ["#f6dcae", "#e4c08a", "#be9862", "#886a40"], cedar: ["#e8a47a", "#c87c56", "#9c5a3c", "#6a3a26"],
    rosewood: ["#b0604a", "#8a3e30", "#622a22", "#3e1a16"], woodEbony: ["#6a6070", "#443c4a", "#2e2834", "#1c1820"],
    mahogany: ["#c06c4c", "#9a4a32", "#6e3022", "#461c14"], slate: ["#9aa0ac", "#707686", "#525868", "#383c4a"],
    zinc: ["#dce2e6", "#b0b8be", "#848e96", "#5a626a"], tileWhite: ["#ffffff", "#eef1f4", "#c8ced8", "#8e96a6"],
    tileGreen: ["#b4dcbc", "#76a888", "#548466", "#385a46"], tileDelft: ["#c8dcf4", "#7aa0d8", "#4a6aa8", "#2f4a78"],
    japanBlack: ["#605a6a", "#403a4a", "#2c2834", "#1c1822"], canvas: ["#f2e8cc", "#dccca4", "#b4a47c", "#827456"],
    stoneCut: ["#dcd4c8", "#bcb2a2", "#968c7c", "#6c6458"], stoneRiver: ["#ccc0aa", "#a49886", "#7e7262", "#564c42"],
    micaGlow: ["#fff4b8", "#ffcc66", "#ff8e3c", "#c84c2a"], mica: ["#c8b090", "#9a8064", "#76604a", "#4e3e30"],
    varnish: ["#e8a060", "#c06c30", "#8e4a1e", "#5c2c12"], spruce: ["#fbe2b0", "#ecc888", "#c8a060", "#94743e"],
    ivory: ["#fffef6", "#f6f0dc", "#d8ceb0", "#a49a7c"], vellum: ["#fcf6e4", "#eee2c2", "#cdbc94", "#9c8c66"],
    paintBarn: ["#e08a72", "#b85a46", "#8a3e30", "#5a241c"], paintSage: ["#c4d6b0", "#98b088", "#728a66", "#4e6248"],
    paintMilk: ["#b8cce4", "#8aa4c8", "#64809e", "#445a74"], paintYellow: ["#fae6a4", "#ecc874", "#c49e4e", "#8c7034"],
    velvet: ["#d0607a", "#a8384e", "#7a2236", "#4e1222"], baize: ["#7ab47a", "#4a8a52", "#34683e", "#22462a"],
    leatherDk: ["#8e6048", "#6a4230", "#4a2c20", "#2e1a14"], steel: ["#e4e8f0", "#b4bcc8", "#848e9e", "#5a6272"],
  };
  for (const [k, r] of Object.entries(PAL)) { if (!K.PAL[k]) K.PAL[k] = r; if (!FH.PAL3[k]) FH.PAL3[k] = r; }
  // material → standard region (beyond the registry's own naming)
  const MAP = { maple: "wood", cedar: "wood", rosewood: "wood", woodEbony: "wood", mahogany: "wood", japanBlack: "paint", canvas: "fabric", varnish: "wood", spruce: "wood2",
    ivory: "detail", vellum: "fabric2", micaGlow: "flame", mica: "glass", slate: "stone", zinc: "metal", steel: "metal", stoneCut: "stone", stoneRiver: "stone",
    tileWhite: "ceramic", tileGreen: "ceramic", tileDelft: "ceramic", paintBarn: "paint", paintSage: "paint", paintMilk: "paint", paintYellow: "paint",
    paintRed: "paint", paintGreen: "paint", paintBlue: "paint", paintCream: "paint", velvet: "fabric", baize: "fabric", leatherDk: "fabric2" };

  // ---- parameters
  const SPEC = {};   // name → { lib, pub, footOf, surfaceOf, wall, extra, base: { w, d } }
  let CUR = null;
  function resolve(name, p) {
    const sp = SPEC[name], out = {};
    for (const [k, r] of Object.entries(sp.pub)) {
      const v = p ? p[k] : undefined;
      if (r.of) { const hit = v == null ? undefined : r.of.find((o) => String(o) === String(v)); out[k] = hit !== undefined ? hit : r.def; }
      else if (r.kind === "text") out[k] = v != null && v !== "" ? String(v) : r.def;
      else { const n = +v; if (v == null || v === "" || !isFinite(n)) out[k] = r.def; else { const s = r.step || 1; out[k] = clamp(round((n - r.min) / s) * s + r.min, r.min, r.max); } }
    }
    return out;
  }
  const evenUp = (v) => max(2, round(v / 2) * 2);
  function footOf(name, P) { const sp = SPEC[name], f = (sp.footOf && sp.footOf(P)) || {}; return { w: evenUp(f.w ?? P.w ?? sp.base0.w), d: evenUp(f.d ?? P.d ?? sp.base0.d) }; }

  function def(lib, name, meta, build) {
    const pub = meta.params || {};
    SPEC[name] = { lib, pub, footOf: meta.footOf || null, surfaceOf: meta.surfaceOf || null, outOf: meta.outOf || null, wall: Boolean(meta.wall), extra: meta.extra || null, h: meta.h, base0: { w: meta.w ?? 16, d: meta.d ?? 16 } };
    const m2 = Object.assign({}, meta); delete m2.params; delete m2.footOf; delete m2.surfaceOf; delete m2.outOf; delete m2.wall; delete m2.extra;
    if (meta.wall) Object.assign(m2, { mount: "wall", against: "wall", solid: false });
    else if (m2.mount == null) m2.mount = "floor";
    if (m2.mount === "floor" && m2.solid == null) m2.solid = true;
    // the footprint at the defaults
    const f0 = footOf(name, resolve(name, null));
    m2.w = f0.w; m2.d = f0.d;
    if (meta.regionMap) m2.regionMap = Object.assign({}, MAP, meta.regionMap); else m2.regionMap = Object.assign({}, MAP);
    K.def(lib, name, m2, (S, st, C) => build(S, st, C, CUR || resolve(name, null)));
    const pc = FH.PIECES[name];
    if (Object.keys(pub).length) { pc.params = { w: { def: pc.w, min: 1, max: 4000 }, d: { def: pc.d, min: 1, max: 4000 } }; pc.remake = () => pc.build; }
    return pc;
  }
  // the regions over every choice: the defaults, then each choice of each choice parameter, every state (≤ 8), front and back
  function discoverAll(name) {
    const pc = FH.PIECES[name], sp = SPEC[name], rec = {}, L = Object.assign({}, FH.LOOK3, { pal: I.recorder(Object.assign({}, FH.PAL3), rec) });
    const sets = [resolve(name, null)];
    for (const [k, r] of Object.entries(sp.pub)) if (r.of) for (const o of r.of) if (String(o) !== String(r.def)) sets.push(Object.assign(resolve(name, null), { [k]: o }));
    const was = CUR;
    try { for (const P of sets) { CUR = P; for (const st of pc.states.slice(0, sets.length > 6 ? 3 : 8)) for (const r of ["S", "N"]) FH.render(pc, st, r, L, 0.5); } } finally { CUR = was; }
    // (then the defaults at full size, for parts too thin to show at half: they join after, so earlier numbering stays)
    const more = {}, L1 = Object.assign({}, FH.LOOK3, { pal: I.recorder(Object.assign({}, FH.PAL3), more) });
    try { CUR = sets[0]; for (const st of pc.states.slice(0, 3)) FH.render(pc, st, "S", L1, 1); } catch (e) { /* */ } finally { CUR = was; }
    for (const [k, v] of Object.entries(more)) if (!rec[k]) rec[k] = { n: v.n / 4, ramp: v.ramp };
    return rec;
  }
  function metaOf(name) {
    const sp = SPEC[name], pc = FH.PIECES[name], m = K.metaOf(name), has = Object.keys(sp.pub).length > 0;
    delete m.params; if (has) m.params = sp.pub;
    m.caps = Object.assign({}, m.caps, { params: has });
    if (I.defineRegions) I.defineRegions(m, () => discoverAll(name), { map: Object.assign({}, K.MAP, MAP, (pc.extra && pc.extra.regionMap) || {}) });
    if (sp.surfaceOf && sp.surfaceOf(resolve(name, null)) != null) { const z = round(sp.surfaceOf(resolve(name, null)) * 100) / 100; m.surface = { z }; m.attach = Object.assign({}, m.attach, { surfaces: [{ z, rect: "foot" }] }); }
    if (sp.wall) {
      const h = sp.h || 10, z0 = pc.z || 0;
      m.layer = "wall-mount"; m.collide = [{ layer: "wall-mount", strip: { u0: -pc.w / 2, u1: pc.w / 2 }, z0, z1: z0 + h, box: "foot" }];
      m.attach = Object.assign({}, m.attach, { wall: { back: -pc.d, z0, z1: z0 + h } });
    } else if (pc.mount === "floor") m.collide = [{ layer: "furniture", box: "foot", h: sp.h || m.collide?.[0]?.h || 10 }];
    if (sp.extra) for (const [k, v] of Object.entries(sp.extra)) m[k] = v;
    if (sp.outOf) Object.assign(m, sp.outOf(resolve(name, null), 1));
    m.w3 = true;
    return m;
  }
  function painter(name, look, fin) {
    const sp = SPEC[name], has = Object.keys(sp.pub).length > 0;
    return (st, sty, rot, po) => {
      const P = resolve(name, po && po.params), f = footOf(name, P), sc = (po && po.scale) || 1;
      const lk = po && po.ramps && Object.keys(po.ramps).length ? Object.assign({}, look, { pal: Object.assign({}, look.pal, po.ramps) }) : look;
      const was = CUR; CUR = P;
      try {
        const out = FH.paint(name, st, rot || "S", lk, fin, sc, has ? { w: f.w, d: f.d } : null);
        if (out && sp.surfaceOf && sp.surfaceOf(P) != null) out.surface = { z: round(sp.surfaceOf(P) * sc * 100) / 100 };
        if (out && has) out.size = Object.assign({}, P);
        if (out && sp.outOf) Object.assign(out, sp.outOf(P, sc));
        return out;
      } finally { CUR = was; }
    };
  }
  function register(lib, style) {
    const look = style === "2d" ? FH.LOOK2 : FH.LOOK3, fin = style === "2d" ? FH.finish2 : FH.finish3;
    if (!look || !fin) return false;
    if (style === "2d") for (const [k, r] of Object.entries(K.PAL)) if (!look.pal[k]) look.pal[k] = r;
    for (const name of K.LIBS[lib] || []) I.register(style, name, painter(name, look, fin), metaOf(name));
    return true;
  }
  function wire2d(lib) {
    if (!root.document || register(lib, "2d")) return;
    let n = 0; const t = setInterval(() => { if (register(lib, "2d") || ++n > 400) clearInterval(t); }, 50);
  }

  // ---- shared texture bits
  const front = (n) => n[1] > 0.55, top = (n) => n[2] > 0.55, side = (n) => abs(n[0]) > 0.55;
  const panel = FH.panel;
  // masonry on a face, (u, v) across / up in model px → a light bias or { m } (the mortar)
  function masonry(kind, u, v, seed = 7) {
    if (kind === "brick") {
      const row = floor(v / 3), fv = v - row * 3, off = (row % 2) * 3.5, fu = (((u + off) % 7) + 7) % 7;
      if (fv < 1 || fu < 1) return { m: "mortar" };
      const t = K.hash(floor((u + off) / 7), row + seed);
      return (fv > 2.3 ? -0.15 : fv < 1.2 ? 0.14 : 0) + (t - 0.5) * 0.34;
    }
    if (kind === "cut") {
      const row = floor(v / 6), fv = v - row * 6, off = (row % 2) * 6, fu = (((u + off) % 12) + 12) % 12;
      if (fv < 1 || fu < 1) return { m: "mortar", a: 0.15 };
      return (fv > 5 ? -0.16 : fv < 1.5 ? 0.15 : 0) + (fu < 1.4 ? 0.1 : fu > 11 ? -0.12 : 0) + (K.hash(floor((u + off) / 12), row + seed) - 0.5) * 0.18;
    }
    if (kind === "river") {
      // round cobbles in mortar: a jittered cell grid, each cell one rounded stone
      const cs = 4.6, a = floor(u / cs), b = floor(v / cs);
      let best = 9, bi = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const cx = (a + i + 0.25 + K.hash(a + i, b + j + seed) * 0.5) * cs, cy = (b + j + 0.25 + K.hash(b + j + 3, a + i) * 0.5) * cs, d = hypot(u - cx, (v - cy) * 1.15); if (d < best) { best = d; bi = K.hash(a + i + 7, b + j); } }
      if (best > 2.3) return { m: "mortar" };
      return (best < 1 ? 0.18 : best > 1.8 ? -0.2 : 0) + (bi - 0.5) * 0.3;
    }
    if (kind === "tile") {
      const fu = ((u % 4) + 4) % 4, fv = ((v % 4) + 4) % 4;
      if (fu < 1 || fv < 1) return { m: "mortar", a: 0.25 };
      return fu < 2 && fv > 3 ? 0.25 : null;
    }
    // fieldstone (furn-home3d's): irregular courses
    const course = 5, row = floor(v / course), fv = v - row * course;
    const off = K.hash(row, seed) * 9, cu = (((u + off) % 8) + 8) % 8, k = floor((u + off) / 8 + K.hash(row + 3, seed) * 0.5);
    if (fv < 1 || cu < 1) return { m: "mortar" };
    return (fv > course - 1.6 ? -0.18 : fv < 1.9 ? 0.2 : 0) + (cu < 1.9 ? 0.15 : cu > 6.6 ? -0.15 : 0) + (K.hash(k * 3 + 1, row * 7 + seed) - 0.5) * 0.3;
  }

  // ---- the fire (CATALOGUE C.1): the states, frames, how much fire each shows, the light per state
  const seq = (b, n) => [b].concat(Array.from({ length: n - 1 }, (_, i) => b + (i + 1)));
  const FIRE = { states: ["cold", "kindling"].concat(seq("lit", 6), seq("roaring", 6), seq("embers", 4), ["ash"]) };
  FIRE.anim = { lit: { frames: seq("lit", 6), fps: 8 }, roaring: { frames: seq("roaring", 6), fps: 10 }, embers: { frames: seq("embers", 4), fps: 3 } };
  FIRE.kind = (st) => String(st).replace(/\d+$/, "");
  // per state: flames (0 none … 1 roaring), glow (the coals and the firebox walls), logs ("laid" | "burning" | "charred" | null)
  FIRE.look = (st) => ({ cold: { fl: 0, glow: 0, logs: "laid", ash: 0.3 }, kindling: { fl: 0, glow: 0, logs: "laid", kindling: true, ash: 0.2 }, lit: { fl: 0.62, glow: 0.7, logs: "burning", ash: 0.4 },
    roaring: { fl: 1, glow: 1, logs: "burning", ash: 0.5 }, embers: { fl: 0, glow: 0.55, logs: "charred", ash: 0.7 }, ash: { fl: 0, glow: 0, logs: null, ash: 1 } }[FIRE.kind(st)] || { fl: 0, glow: 0, logs: "laid", ash: 0.3 });
  // the light, with the C.1 numbers per state (reach, intensity, colour, flicker); at = the firebox (model px)
  FIRE.light = (at, o = {}) => K.light({ at, reach: o.reach ?? 64, intensity: 0.9, color: [1.3, 0.92, 0.55], flicker: { amount: 0.14, speed: 1, jitter: 1 }, rule: "fire", flame: { colors: FH.PAL3.flame.slice(0, 3), size: o.size ?? 2, frames: "auto" },
    state: { cold: { emits: false, intensity: 0 }, kindling: { emits: false, intensity: 0 }, ash: { emits: false, intensity: 0 },
      lit: { reach: o.reach ?? 64, intensity: 0.85, flicker: { amount: 0.14, speed: 1, jitter: 1 } },
      roaring: { reach: round((o.reach ?? 64) * 1.25), intensity: 1.0, color: [1.35, 0.95, 0.55], flicker: { amount: 0.18, speed: 1.3, jitter: 1.2 } },
      embers: { reach: round((o.reach ?? 64) * 0.53), intensity: 0.5, color: [1.25, 0.5, 0.3], flicker: { amount: 0.05, speed: 0.4, jitter: 0.5 } } } });
  // what the chimney outside shows per state (PLAN §9.3 outputs: none / a wisp / thick grey)
  FIRE.smoke = { cold: "none", kindling: "none", lit: "steady", roaring: "thick", embers: "wisp", ash: "none" };
  FIRE.sim = { fuel: { max: 10 }, burn: { lit: 12, roaring: 6, banked: 40 }, actions: ["addLog", "stoke", "light", "putOut", "bank", "warm"], sound: { lit: "crackle", roaring: "crackle-loud", embers: "tick" } };
  // the flames: a billboard of licking tongues over a bed w wide, height h, frame f (0–5), in the look's flame ramp
  function fireFn(C, f, w, h, power) {
    const R = K.rampOf(C, "flame"), core = R[0], mid = R[1], out = R[2], edge = R[3];
    const n = max(3, round(w / 4.2)), ph = (f % 6) / 6 * TAU, tongues = [];
    for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1), cx = (t - 0.5) * w * 0.82, mid0 = 1 - abs(t - 0.5) * 1.1; tongues.push([cx, h * (0.55 + 0.45 * mid0) * (0.85 + 0.25 * K.hash(i, 3)), i * 1.7, 1 + (i % 3)]); }
    return (u, v) => {
      let I0 = 0;
      for (const [cx, hh, p, sp] of tongues) {
        const H = hh * (0.8 + 0.22 * sin(ph * sp + p)), sway = sin(ph * sp + p + v * 0.35) * v * 0.09, t = v / H;
        if (t < 0 || t > 1) continue;
        const wd = (w / n) * 0.62 * Math.pow(1 - t, 0.75) + 0.4, d = abs(u - cx - sway) / wd;
        if (d < 1) I0 = max(I0, (1 - d) * (1 - t * 0.55));
      }
      I0 = max(I0, max(0, 1 - abs(u) / (w * 0.5)) * max(0, 1 - v / 3.5) * 0.9);
      if (I0 <= 0.06) { const sr = K.hash(f * 7 + u, v); return power > 0.8 && v > h * 0.5 && sr > 0.992 ? mid : null; }
      return I0 > 0.72 ? core : I0 > 0.46 ? mid : I0 > 0.22 ? out : edge;
    };
  }
  // the fire in a firebox: the logs (laid / burning / charred), kindling, the coal bed glowing, the flames (lit / roaring)
  // bed: { x0, x1, y0, y1, z } (model px); o.small (a stove's firebox), o.rots (the views that see the flames: a stove's door)
  function fire(S, C, st, bed, o = {}) {
    const L = FIRE.look(st), f = C.frame || 0, w = bed.x1 - bed.x0, cx = (bed.x0 + bed.x1) / 2, cy = (bed.y0 + bed.y1) / 2, dd = bed.y1 - bed.y0;
    const glowC = (x, y, thr) => (K.hash(floor(x * 1.3 + f * 0.7), floor(y * 2)) > thr ? { c: K.hash(floor(x) + 3, floor(y) + f) > 0.5 ? "#ffc860" : "#ff8a3a", glow: true, d: 2 } : null);
    // the ash / coal bed
    S.box(bed.x0, bed.x1, bed.y0, bed.y1, bed.z, bed.z + 0.8, L.glow ? "ember" : "ash", { part: "ashbed", flat: true, tex: (x, y) => (L.glow ? glowC(x, y, L.glow > 0.8 ? 0.35 : 0.55 - (f % 4) * 0.05) || { m: "char" } : K.hash(floor(x), floor(y)) > 0.7 ? 0.2 : null) });
    // the logs
    const lr = o.small ? 1.1 : 1.8, len = w * 0.8;
    if (L.logs) {
      const m = L.logs === "laid" ? "wood" : "char";
      const tex = (x, y, z, n) => { if (L.logs === "laid") return abs(n[0]) > 0.7 ? { m: "pine" } : null; return glowC(x, z, L.logs === "charred" ? 0.7 + (f % 4) * 0.04 : L.fl > 0.8 ? 0.42 : 0.5); };
      S.cylX(cy + dd * 0.15, bed.z + lr + 0.8, lr, cx - len / 2, cx + len / 2, m, { part: "log1", tex });
      S.cylX(cy - dd * 0.2, bed.z + lr * 1.9 + 0.8, lr * 0.9, cx - len * 0.42, cx + len * 0.4, m, { part: "log2", tex });
      if (!o.small) S.add(S.turned(K.shapes.Rod([cx - len * 0.36, cy, bed.z + lr * 2.6 + 1], [cx + len * 0.36, cy, bed.z + lr * 2.6 + 1], lr * 0.85), "z", [cx, cy, bed.z + 2], 0.4), m, { part: "log3", tex });
    }
    if (L.kindling) for (let i = 0; i < 6; i++) { const a = i / 6 * PI; S.rod([cx + cos(a) * w * 0.18, cy + sin(a) * dd * 0.2, bed.z + 0.8], [cx + cos(a) * 0.6, cy + sin(a) * 0.4, bed.z + w * 0.16 + 2], 0.35, "pine", { part: "kin" + i, d: 2 }); }
    if (L.kindling) S.ell(cx, cy + dd * 0.3, bed.z + 1.2, w * 0.12, 0.8, 0.9, "paper", { part: "paper", d: 2 });
    // the flames
    if (L.fl > 0) {
      const fw = w * (0.72 + 0.2 * L.fl), fh = (o.h ?? w * 0.75) * L.fl;
      S.bill(cx, cy + dd * 0.2, bed.z + 1, fw + 2, fh + 3, fireFn(C, f, fw, fh, L.fl), { bias: o.bias ?? 2, d: 2.6, rots: o.rots });
    }
    return L;
  }
  // a glowing window / slit (stove doors, mica): the fire seen through it, per state → a tex result or null
  function glowWin(C, st, u, v) {
    const L = FIRE.look(st), f = C.frame || 0; if (!L.glow && !L.fl) return null;
    const R = K.rampOf(C, "micaGlow"), t = K.hash(floor(u * 1.3 + f), floor(v * 1.5)) + (L.fl > 0.8 ? 0.25 : L.fl ? 0.1 : -0.15);
    return { c: t > 0.85 ? R[0] : t > 0.5 ? R[1] : t > 0.25 ? R[2] : R[3], glow: true, d: 2.4 };
  }

  V.FamKit = { def, register, wire2d, resolve, footOf, metaOf, SPEC, PAL, MAP, front, top, side, panel, masonry, FIRE, fire, fireFn, glowWin, seq, clamp, evenUp };
})(typeof window !== "undefined" ? window : globalThis);
