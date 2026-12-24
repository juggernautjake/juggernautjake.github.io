// Asset wave W3, family 1: the COUNTERTOP AND CABINET KIT (tools/map-editor/CATALOGUE.md B.0 "Countertops and cabinets (a
// modular kit that snaps along walls)", B.4 "Kitchen"): base cabinets (one or two doors, a drawer rail), a drawer bank, a
// sink cabinet (cast iron or soapstone with the pitcher pump, or an enamel basin), corner pieces (inside: a blind corner;
// outside: quarter-round open shelves), an open shelf base (or a gingham curtain front), upper cabinets (panel or glass doors),
// open upper shelves, a plate rack, an end panel, a filler strip, a zinc stove board for the range gap, a free countertop and
// a backsplash for a run, the Hoosier cabinet (flour bin and sifter, tambour, porcelain work top that pulls out), a dry sink
// and a butcher block. One build per module with a WIDTH parameter in 8-px grid steps: doors, drawers and knobs are
// added and spaced as it grows (nothing turned is stretched). Modules share one depth (16), one top height (17.6, as the
// kitchen work table) and one upper height (30), so a run snaps edge to edge: meta.snap { kit: "counter", unit: 8, depth,
// topZ, upperZ, edges }. The top is a parameter of every base module (pine, butcher block, marble, slate, tile, zinc or
// none, when one ck_counter_top spans the run) and so is the backsplash (none, tile, delft, beadboard).
// Regions (CATALOGUE standard): wood (the cabinets; paint them by recolouring), top (every top material), metal (pulls,
// hinges), glass, ceramic, contents; presets: farmhouse pine run, painted step-back, Hoosier oak, town kitchen.
// 8 rotations, free scale, both styles (art2d/lib-cabinets2d.js). Scale: house-interior.md §2 (a table top 16; Pip 30; Mom
// 42); period §14 (pine and oak, milk paint, zinc, soapstone, a red pitcher pump, enamel, ironstone).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome;
  if (!F || !K) { console.warn("lib-cabinets3d: needs art3d/lib-famkit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, round, min, max, PI, hypot, atan2 } = Math, { Box, Cyl, Fn, Rod } = K.shapes, L = "cabinets";
  const TOPZ = 17.6, BZ = 16, DEP = 16, UPZ = 30, BODY = "oak";   // (honey oak cabinets under a scrubbed pine top)
  Object.assign(K.PAL, { topPine: ["#f2d4a2", "#dab47c", "#b08a56", "#7e5e36"], tileGrout: ["#d4cec2", "#b4ac9e", "#928a7c", "#6a6254"], gingham: ["#f4b4b0", "#d8706c", "#ac4c4c", "#783034"] });
  for (const k of ["topPine", "tileGrout", "gingham"]) if (!FH.PAL3[k]) FH.PAL3[k] = K.PAL[k];
  const REG = { pine: "wood", oak: "wood", topPine: "top", maple: "top", marble: "top", slate: "top", tileWhite: "top", zinc: "top", enamel: "top2", tileGrout: "fixed", brass: "metal", iron: "metal", nickel: "metal", tileDelft: "ceramic", paintCream: "paint",
    glass: "glass", china: "contents", crock: "contents", slip: "contents", gw: "contents", cobalt: "contents", flour: "contents", water: "contents", gingham: "fabric", paintRed: "paint2", galv: "metal2", wicker: "contents", tin: "metal2", apple: "contents", butter: "contents", dough: "contents", red: "contents", ham: "contents", steel: "metal2" };
  const PRESETS = { "farmhouse pine": { wood: "#d4a670", top: "#dab47c" }, "painted step-back": { wood: "#80b0a0", top: "#dab47c" }, "Hoosier oak": { wood: "#b47c46", top: "#e4c08a" }, "town kitchen": { wood: "#84502e", top: "#ecebf0" }, "barn red": { wood: "#b05a46" }, "buttermilk": { wood: "#efe0bc" } };
  const TOPS = ["pine", "butcher", "marble", "slate", "tile", "zinc", "none"], SPLASH = ["none", "tile", "delft", "beadboard"];
  const W = (def, a = 16, b = 64) => ({ def, min: a, max: b, step: 8 });
  const SNAP = (o = {}) => Object.assign({ kit: "counter", unit: 8, along: "wall", depth: DEP, topZ: TOPZ, upperZ: UPZ, edges: ["left", "right"], run: "the countertop and toe kick regenerate across the run (ck_counter_top spans it)" }, o);
  const def = (name, meta, build) => F.def(L, name, Object.assign({ cat: "Kitchen", set: "counter kit", against: "wall", regionMap: REG, palettes: PRESETS }, meta, { tags: ["kitchen", "counter", "cabinet", "kit"].concat(meta.tags || []) }), build);
  const { front, top, panel } = F;

  // ------------------------------------------------------------------------------------------------ shared parts
  // the countertop slab across x0…x1 (the module's width + a hair of overhang), from the wall to a little past the front
  function counterTop(S, x0, x1, d, kind, z = BZ, o = {}) {
    if (!kind || kind === "none") return;
    const t = kind === "butcher" ? 2.2 : 1.6, ov = o.ov ?? 0.8, m = { pine: "topPine", butcher: "maple", marble: "marble", slate: "slate", tile: "tileWhite", zinc: "zinc" }[kind] || "topPine";
    const tex = (x, y, zz, n) => {
      if (kind === "pine") return top(n) && abs(((y % 4) + 4) % 4 - 0.2) < 0.35 ? -0.3 : null;
      if (kind === "butcher") { const s = ((y % 1.6) + 1.6) % 1.6; return top(n) || front(n) ? (s < 0.3 ? -0.28 : floor(y / 1.6) % 2 ? 0.08 : -0.04) : null; }
      if (kind === "marble") { const v = sin(x * 0.35 + y * 0.9 + sin(y * 0.5) * 2); return abs(v) < 0.08 ? -0.32 : K.hash(floor(x * 0.7 + y), floor(y * 1.3 - x * 0.4)) > 0.95 ? -0.2 : null; }
      if (kind === "slate") return K.hash(floor(x * 1.5), floor(y * 1.5)) > 0.92 ? 0.18 : null;
      if (kind === "tile") { if (!top(n)) return front(n) ? { m: "tileGrout", a: 0.1 } : null; const fu = ((x % 4) + 4) % 4, fv = ((y % 4) + 4) % 4; return fu < 1 || fv < 1 ? { m: "tileGrout" } : fu < 2 && fv < 2 ? 0.2 : null; }
      if (kind === "zinc") return front(n) && abs(zz - z - t / 2) < 0.35 ? 0.3 : top(n) && (abs(y - (o.ov ?? 0.8) + 1) < 0.4 || abs(x - x0 - 1) < 0.4 || abs(x1 - x - 1) < 0.4) && floor(x + y) % 3 === 0 ? -0.3 : null;
      return null;
    };
    S.box(x0 - (o.ovL ?? 0), x1 + (o.ovR ?? 0), -d, ov, z, z + t, m, { part: "top", grain: kind === "pine" || kind === "butcher" ? "x" : undefined, r: kind === "marble" || o.bull ? 0.6 : 0, tex });
    return z + t;
  }
  // the backsplash against the wall, z0 up
  function splashBoard(S, x0, x1, d, kind, z0, h = 7) {
    if (!kind || kind === "none") return;
    const y0 = -d, y1 = -d + 1.8, fr = (n) => n[1] > 0.3;
    if (kind === "beadboard") { S.box(x0, x1, y0, y1, z0, z0 + h, "paintCream", { part: "splash", tex: (x, y, z, n) => (fr(n) ? (abs(((x % 2) + 2) % 2 - 0.2) < 0.32 ? -0.32 : null) : null) }); S.box(x0 - 0.2, x1 + 0.2, y0, y1 + 0.5, z0 + h, z0 + h + 0.9, "paintCream", { part: "splash" }); return; }
    const m = kind === "delft" ? "tileDelft" : "tileWhite";
    S.box(x0, x1, y0, y1, z0, z0 + h, m, { part: "splash", tex: (x, y, z, n) => {
      if (!fr(n)) return null; const fu = ((x % 4) + 4) % 4, fv = (((z - z0) % 4) + 4) % 4;
      if (fu < 1 || fv < 1) return { m: "tileGrout" };
      if (kind === "delft") { const cu = fu - 2.5, cv = fv - 2.5, r = hypot(cu, cv); return r < 0.6 ? { m: "tileDelft", a: -0.3 } : r > 1.1 && r < 1.5 && floor(atan2(cv, cu) * 2) % 2 ? { m: "tileDelft", a: -0.2 } : { m: "tileWhite" }; }
      return fu < 2 && fv > 3 ? 0.22 : null; } });
  }
  // the carcass: sides, back, the face frame (front at y −0.8), the toe kick under it
  function carcass(S, x0, x1, d, z0, z1, wood, o = {}) {
    S.box(x0, x1, -d, -0.8, z0, z1, wood, { part: o.part || "body", grain: "z", cut: o.cut, tex: o.tex });
    if (o.kick !== false) S.box(x0 + 0.4, x1 - 0.4, -d, -2, 0, z0, wood, { part: "kick", a: 0.35 });
  }
  // a knob (brass, wood or china) poking out of a front at (x, z)
  const knob = (S, x, z, mat = "brass", y = -0.2) => S.ell(x, y + 0.3, z, 0.8, 0.6, 0.8, mat, { part: "k" + round(x * 10) + "_" + round(z * 10), d: 3 });
  // a bin pull (a cup handle) for drawers
  const cupPull = (S, x, z, mat = "brass") => { S.box(x - 1.5, x + 1.5, -0.4, 0.1, z - 0.6, z + 0.5, mat, { part: "p" + round(x * 10) + "_" + round(z * 10), d: 3, tex: (xx, yy, zz) => (zz < z - 0.1 ? -0.25 : 0.15) }); };
  // the dark reveal round a door or drawer front (the gap to the face frame reads at game size)
  const reveal = (x, z, x0, x1, z0, z1) => (min(x - x0, x1 - x, z - z0, z1 - z) < 0.5 ? -0.5 : null);
  // a door x0…x1 × z0…z1 on the face (y −0.8 … −0.15), raised panel or glass; open: swung on its hinge side by ~100°
  function door(S, x0, x1, z0, z1, wood, o = {}) {
    const hingeL = o.hinge !== "right", ang = o.open ? (hingeL ? 1.75 : -1.75) : 0, piv = [hingeL ? x0 : x1, -0.5, 0];
    const tw = (sh) => (o.open ? S.turned(sh, "z", piv, ang) : sh), part = o.part || "door" + round(x0 * 10);
    const glass = o.glass, rail = 1.4;
    if (glass) {
      const fr = Fn([x0, -0.8, z0, x1, -0.15, z1], (x, y, z, k) => max(Box(x0, x1, -0.8, -0.15, z0, z1).g(x, y, z, k), -Box(x0 + rail, x1 - rail, -2, 1, z0 + rail, z1 - rail).g(x, y, z, 0)));
      S.add(tw(fr), wood, { part, grain: "z" });
      // (the panes are clear: what's behind shows; a glint of light across each pane and the putty line round it)
      const gw = x1 - x0 - 2 * rail, gh = z1 - z0 - 2 * rail;
      S.add(tw(Fn([x0 + rail, -0.62, z0 + rail, x1 - rail, -0.42, z1 - rail], (x, y, z) => max(abs(y + 0.52) - 0.12, Box(x0 + rail, x1 - rail, -0.7, -0.35, z0 + rail, z1 - rail).g(x, y, z, 0), abs((x - x0 - rail) / gw * 0.8 + (z - z0 - rail) / gh - 0.9) * min(gw, gh) - 0.45))), "glass", { part: part + "g", flat: true, a: 0.75, noCast: true, ink: false });
      // a muntin across the middle (two panes)
      if (z1 - z0 > 9) S.add(tw(Box(x0 + rail, x1 - rail, -0.75, -0.25, (z0 + z1) / 2 - 0.4, (z0 + z1) / 2 + 0.4)), wood, { part });
    } else S.add(tw(Box(x0, x1, -0.8, -0.15, z0, z1)), wood, { part, grain: "z", tex: (x, y, z, n) => (!o.open && front(n) ? reveal(x, z, x0, x1, z0, z1) ?? panel(x, z, x0 + rail, x1 - rail, z0 + rail, z1 - rail, false) : null) });
    if (!o.open) knob(S, hingeL ? x1 - 1.4 : x0 + 1.4, o.kz ?? (z0 + z1) / 2, o.km || "brass", -0.15);
    // the hinges (two little leaves on the hinge stile)
    if (!o.open) for (const hz of [z0 + 1.4, z1 - 2.2]) S.box(hingeL ? x0 - 0.2 : x1 - 0.6, hingeL ? x0 + 0.6 : x1 + 0.2, -0.3, 0, hz, hz + 0.9, o.hm || "iron", { part: part + "h", d: 2 });
  }
  // a drawer front x0…x1 × z0…z1; out: pulled forward by out px (its box shows, with what's in it)
  function drawer(S, x0, x1, z0, z1, wood, o = {}) {
    const out = o.out || 0, part = o.part || "dr" + round(x0 * 10) + "_" + round(z0 * 10);
    if (out) {
      S.box(x0 + 0.5, x1 - 0.5, -6 + out - 0.8, out - 0.8, z0 + 0.3, z1 - 0.6, wood, { part, cut: [Box(x0 + 1.1, x1 - 1.1, -5.4 + out - 0.8, out - 1.3, z0 + 0.9, z1 + 1)] });
      if (o.fill) o.fill(x0 + 1.1, x1 - 1.1, -5.4 + out - 0.8, out - 1.3, z0 + 0.9);
    }
    S.box(x0, x1, -0.8 + out, -0.15 + out, z0, z1, wood, { part: part + "f", grain: "x", tex: (x, y, z, n) => (front(n) ? reveal(x, z, x0, x1, z0, z1) ?? panel(x, z, x0 + 0.8, x1 - 0.8, z0 + 0.6, z1 - 0.6, false) : null) });
    if (o.pull === "cup") cupPull(S, (x0 + x1) / 2, (z0 + z1) / 2 + out * 0, o.pm || "brass"); else for (const kx of (x1 - x0 > 12 ? [x0 + (x1 - x0) * 0.25, x1 - (x1 - x0) * 0.25] : [(x0 + x1) / 2])) knob(S, kx, (z0 + z1) / 2, o.pm || "brass", -0.15 + out);
  }
  // contents: a crock, a jar, a pot, plates standing on edge, a cup
  const crock = (S, x, y, z, r, h, m = "crock", band = true) => { S.cyl(x, y, r, z, z + h, m, { part: "cr" + round(x * 10) + round(z), prof: (t) => 0.9 + 0.1 * sin(PI * t), tex: (xx, yy, zz) => (band && abs(zz - z - h * 0.75) < 0.4 ? { m: "cobalt" } : null) }); S.cyl(x, y, r * 0.75, z + h, z + h + 0.6, m, { part: "cr" + round(x * 10) + round(z) }); };
  const jar = (S, x, y, z, r, h, fill = "apple") => { S.cyl(x, y, r, z, z + h, "glass", { part: "jar" + round(x * 10) + round(z), tex: (xx, yy, zz) => (zz < z + h * 0.72 ? { m: fill, a: -0.05 } : null) }); S.cyl(x, y, r * 0.82, z + h, z + h + 0.8, "tin", { part: "jar" + round(x * 10) + round(z) }); };
  const plate = (S, x, y, z, r, m = "china", tilt = 0.25) => S.add(S.turned(Cyl(x, y, r, r, z, z + 0.6), "x", [x, y, z], -PI / 2 + tilt), m, { part: "pl" + round(x * 10) + round(z), tex: (xx, yy, zz) => { const d = hypot(xx - x, zz - z - r); return abs(d - r * 0.72) < 0.35 ? { m: "cobalt" } : d < r * 0.3 ? -0.08 : null; } });
  const cup = (S, x, y, z) => { S.cyl(x, y, 1.1, z, z + 1.8, "china", { part: "cup" + round(x * 10) + round(z), prof: (t) => 0.8 + 0.2 * t }); S.torus(x + 1.3, y, z + 1, 0.6, 0.25, "y", "china", { part: "cup" + round(x * 10) + round(z), d: 2 }); };
  // door layout for a width: how many and where
  const doorsFor = (w, choice) => (choice === "one" ? 1 : choice === "two" ? 2 : w >= 32 ? 2 : 1);
  function doorRow(S, x0, x1, z0, z1, n, wood, o = {}) {
    const gap = 0.5, dw = (x1 - x0 - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) { const a = x0 + i * (dw + gap); door(S, a, a + dw, z0, z1, wood, Object.assign({}, o, { hinge: n === 1 ? (o.hinge || "left") : i % 2 ? "right" : "left", part: "door" + i + (o.tag || "") })); }
  }
  const baseParams = (w, more) => Object.assign({ w: W(w), top: { def: "pine", of: TOPS }, splash: { def: "none", of: SPLASH } }, more || {});
  const shelfInside = (S, x0, x1, d, z, wood) => S.box(x0 + 0.6, x1 - 0.6, -d + 0.6, -1.4, z, z + 0.7, wood, { part: "shelf" + z, grain: "x" });

  // ------------------------------------------------------------------------------------------------ BASE MODULES
  // a base cabinet: a drawer rail over one or two panelled doors; open: the doors swung wide, a shelf of crocks and pans
  def("ck_base", { label: "Base cabinet (one or two doors, a drawer rail)", h: TOPZ, params: baseParams(24, { doors: { def: "auto", of: ["auto", "one", "two"] } }), states: ["closed", "open"], interact: { label: "Open the cupboard" },
    tags: ["base cabinet", "cupboard", "doors"], surfaceOf: (P) => (P.top === "none" ? BZ : TOPZ + (P.top === "butcher" ? 0.6 : 0)), extra: { snap: SNAP({ module: "base" }), container: { title: "Kitchen cupboard", slots: 16, cols: 8 } } }, (S, st, C, P) => {
    const hw = P.w / 2, open = st === "open", n = doorsFor(P.w, P.doors);
    carcass(S, -hw, hw, DEP, 1.8, BZ, "oak", { cut: open ? [Box(-hw + 1, hw - 1, -DEP + 1, 0, 2.8, 11.6)] : null });
    if (open) { shelfInside(S, -hw, hw, DEP, 6.8, BODY); crock(S, -hw + 4, -9, 2.8, 2.2, 3.4); S.cyl(-hw + 9, -9, 2.4, 2.8, 4.6, "iron", { part: "pot" }); crock(S, hw - 4.5, -9, 7.5, 1.8, 3, "slip", false); jar(S, hw - 9, -9, 7.5, 1.4, 3); }
    doorRow(S, -hw + 0.8, hw - 0.8, 2.8, 11.8, n, BODY, { open });
    drawer(S, -hw + 0.8, hw - 0.8, 12.4, 15.4, BODY, { pull: P.w >= 24 ? "cup" : "knob" });
    counterTop(S, -hw, hw, DEP, P.top); splashBoard(S, -hw, hw, DEP, P.splash, P.top === "none" ? BZ : TOPZ);
  });

  // the drawer bank: three or four graduated drawers; open: the top one out (the cutlery and a ball of string)
  def("ck_drawers", { label: "Drawer bank (base)", h: TOPZ, params: baseParams(16, { w: W(16, 16, 40), drawers: { def: 4, of: [3, 4, 5] } }), states: ["closed", "open"], interact: { label: "Open the drawers" },
    tags: ["drawers", "drawer bank", "cutlery"], surfaceOf: (P) => (P.top === "none" ? BZ : TOPZ), extra: { snap: SNAP({ module: "drawers" }), container: { title: "Kitchen drawers", slots: 12, cols: 6 } } }, (S, st, C, P) => {
    const hw = P.w / 2, n = P.drawers, z0 = 2.4, z1 = 15.4, gap = 0.4;
    carcass(S, -hw, hw, DEP, 1.8, BZ, BODY);
    // graduated: deeper at the bottom
    const wts = Array.from({ length: n }, (_, i) => 1 + (n - 1 - i) * 0.22), tot = wts.reduce((a, b) => a + b, 0);
    let z = z0;
    wts.forEach((wt, i) => {
      const h = (z1 - z0 - gap * (n - 1)) * wt / tot, isTop = i === n - 1;
      drawer(S, -hw + 0.8, hw - 0.8, z, z + h, BODY, { pull: "cup", out: isTop && st === "open" ? 5.5 : 0, fill: (x0, x1, y0, y1, zb) => { for (let k = 0; k < 3; k++) S.rod([x0 + 1 + k * 1.6, y0 + 1, zb + 0.5], [x0 + 1.4 + k * 1.6, y1 - 0.6, zb + 0.5], 0.3, "steel", { part: "fork" + k, d: 2 }); S.ell(x1 - 2, (y0 + y1) / 2, zb + 1, 1.3, 1.3, 1.1, "flax", { part: "string", d: 2 }); } });
      z += h + gap;
    });
    counterTop(S, -hw, hw, DEP, P.top); splashBoard(S, -hw, hw, DEP, P.splash, P.top === "none" ? BZ : TOPZ);
  });

  // the sink cabinet: a cast-iron (or soapstone) sink let into the top with the red pitcher pump at its back, or a white enamel
  // basin set in; two doors under. full: water standing in the sink; pumping (2 frames): the handle up / down and water
  // running from the spout
  def("ck_sink", { label: "Sink cabinet (with a pitcher pump)", h: TOPZ, params: baseParams(32, { w: W(32, 24, 56), sink: { def: "iron", of: ["iron", "soapstone", "basin"] }, pump: { def: "yes", of: ["yes", "no"] } }),
    states: ["idle", "full", "pumping", "pumping1"], anim: { pumping: { frames: ["pumping", "pumping1"], fps: 4 } }, interact: { label: "Pump some water" },
    tags: ["sink", "pump", "pitcher pump", "wash up", "dishes"], surfaceOf: (P) => TOPZ, extra: { snap: SNAP({ module: "sink" }) } }, (S, st, C, P) => {
    const hw = P.w / 2, run = st === "pumping" || st === "pumping1", up = st !== "pumping1", wet = st !== "idle";
    carcass(S, -hw, hw, DEP, 1.8, BZ, BODY);
    doorRow(S, -hw + 0.8, hw - 0.8, 2.8, 14.6, 2, BODY, {});
    const sx0 = -min(9, hw - 3), sx1 = min(9, hw - 3) - (P.pump === "yes" ? 0 : 0), sy0 = -DEP + 3, sy1 = -2.2;
    const topKind = P.top === "none" ? "pine" : P.top;
    if (P.sink === "basin") {
      counterTop(S, -hw, hw, DEP, topKind);
      K.vessel(S, 1.5, -8.5, 6, TOPZ - 0.6, TOPZ + 2.2, "enamel", { ry: 4.8, t: 0.7, f: 0.6, prof: (t) => 0.75 + 0.25 * t, part: "basin", tex: (x, y, z) => (z > TOPZ + 1.6 ? { m: "cobalt" } : null) });
      if (wet) S.cyl(1.5, -8.5, 4.6, TOPZ, TOPZ + 1.3, "water", { ry: 3.6, flat: true, a: 0.6, part: "water" });
    } else {
      // the top with the sink's opening; the sink box (rolled rim) dropped in
      const cut = [Box(sx0, sx1, sy0, sy1, BZ - 1, TOPZ + 2)];
      S.box(-hw, hw, -DEP, 0.8, BZ, TOPZ, topKind === "butcher" ? "maple" : topKind === "marble" ? "marble" : topKind === "slate" ? "slate" : topKind === "zinc" ? "zinc" : topKind === "tile" ? "tileWhite" : "topPine", { part: "top", grain: "x", cut });
      const sm = P.sink === "soapstone" ? "slate" : "iron";
      S.box(sx0 - 0.6, sx1 + 0.6, sy0 - 0.6, sy1 + 0.6, BZ - 3, TOPZ + 0.4, sm, { part: "sink", cut: [Box(sx0 + 0.2, sx1 - 0.2, sy0 + 0.2, sy1 - 0.2, BZ - 2.3, TOPZ + 2)], tex: (x, y, z, n) => (top(n) && z > TOPZ ? 0.18 : null) });
      if (wet) S.box(sx0 + 0.2, sx1 - 0.2, sy0 + 0.2, sy1 - 0.2, BZ - 2.3, BZ - 0.4, "water", { part: "water", flat: true, a: 0.6, tex: (x, y) => (abs(x + y + 3) < 0.5 ? "#ffffff" : null) });
      if (P.sink === "soapstone") S.box(sx1 + 0.6, hw - 1, sy0, sy1, TOPZ, TOPZ + 0.4, "slate", { part: "drain", tex: (x) => (floor(x * 1.2) % 2 ? -0.25 : null) });
    }
    splashBoard(S, -hw, hw, DEP, P.splash === "none" && P.pump === "yes" ? "none" : P.splash, TOPZ);
    if (P.pump === "yes") {
      const px = P.sink === "basin" ? -hw + 4.5 : sx0 + 2.5, py = -DEP + 2.6, pz = P.sink === "basin" ? TOPZ : TOPZ, R = "paintRed";
      S.box(px - 2.2, px + 2.2, py - 1.4, py + 1.6, pz, pz + 0.8, R, { part: "pump" });
      S.cyl(px, py, 1.7, pz + 0.8, pz + 9.6, R, { part: "pump", tex: (x, y, z) => (abs(z - pz - 2.6) < 0.45 || abs(z - pz - 8) < 0.45 ? 0.3 : null) });
      S.cyl(px, py, 2.1, pz + 9.6, pz + 11, R, { part: "pump" });
      S.rod([px, py + 1.4, pz + 8.2], [px, py + 4.6, pz + 7.6], 0.85, R, { part: "spout", r1: 0.65 }); S.rod([px, py + 4.6, pz + 7.6], [px, py + 4.9, pz + 6.4], 0.7, R, { part: "spout" });
      const hz = up ? pz + 17 : pz + 8.6;
      S.rod([px, py, pz + 11.4], [px, py - 6, hz], 0.7, R, { part: "handle", d: 2 }); S.ell(px, py, pz + 11.6, 0.9, 0.9, 0.9, R, { part: "handle", d: 2 });
      if (run) S.bill(px, py + 4.9, pz - (P.sink === "basin" ? -0.6 : 2.2), 2, 9, (u, v) => (u === 0 && v < (P.sink === "basin" ? 6 : 8) ? (v % 2 ? "#a6d8f0" : "#e4f6ff") : null), { glow: false, bias: 3, d: 2.6 });
    }
  });

  // the corner: inside, a blind corner cabinet (one door at the open side, the blind side against the meeting run); outside,
  // the end of a run turned into quarter-round open shelves (crocks, a jug, a basket)
  def("ck_corner", { label: "Corner piece (inside blind corner / outside quarter-round shelves)", h: TOPZ, params: { kind: { def: "inside", of: ["inside", "outside"] }, side: { def: "left", of: ["left", "right"] }, top: { def: "pine", of: TOPS }, splash: { def: "none", of: SPLASH } },
    footOf: () => ({ w: DEP, d: DEP }), states: ["closed", "open"], tags: ["corner", "blind corner", "quarter round", "end of run"], surfaceOf: (P) => (P.top === "none" ? BZ : TOPZ), extra: { snap: SNAP({ module: "corner", corner: true }) } }, (S, st, C, P) => {
    const hw = DEP / 2, sx = P.side === "right" ? -1 : 1;   // (sx: which way the open side lies: left blind → the door on the right)
    if (P.kind === "inside") {
      carcass(S, -hw, hw, DEP, 1.8, BZ, BODY, { cut: st === "open" ? [Box(-hw + 1, hw - 1, -DEP + 1, 0, 2.8, 14)] : null });
      if (st === "open") { crock(S, 0, -10, 2.8, 2.6, 4); jar(S, sx * -3, -6, 2.8, 1.3, 3, "berry"); }
      const dx0 = sx > 0 ? -hw + 6.2 : -hw + 0.8, dx1 = sx > 0 ? hw - 0.8 : hw - 6.2;
      door(S, dx0, dx1, 2.8, 14.6, BODY, { open: st === "open", hinge: sx > 0 ? "right" : "left" });
      // the blind panel (a plain board where the next run butts in)
      S.box(sx > 0 ? -hw + 0.2 : hw - 6, sx > 0 ? -hw + 6 : hw - 0.2, -1.2, -0.6, 2.4, 15, BODY, { part: "blind", grain: "z" });
      counterTop(S, -hw, hw, DEP, P.top); splashBoard(S, -hw, hw, DEP, P.splash, TOPZ);
      return;
    }
    // outside: a quarter disc of radius DEP round the back corner on the run's side
    const cx = -sx * hw, cy = -DEP, R = DEP - 0.4;
    const q = (r, z0, z1) => Fn([-hw - 1, -DEP - 1, z0, hw + 1, 1, z1], (x, y, z, k) => max(hypot(x - cx, y - cy) - r, -(sx * (x - cx)), cy - y, Box(-hw - 1, hw + 1, -DEP, 1, z0, z1).g(x, y, z, k)));
    for (const [z, t] of [[1.8, 0.9], [6.8, 0.8], [11.4, 0.8]]) S.add(q(R, z, z + t), BODY, { part: "sh" + z, grain: "x" });
    S.add(q(R - 0.6, 0, 1.8), BODY, { part: "kick", a: 0.35 });
    // the side board on the run side and a post at the curve's end
    S.box(cx - (sx > 0 ? 0 : 0.9), cx + (sx > 0 ? 0.9 : 0), -DEP, -0.2, 0, BZ, BODY, { part: "side", grain: "z" });
    S.cyl(cx + sx * (R - 0.6), cy + 0.6, 0.6, 0, BZ, BODY, { part: "post" });
    if (st !== "open") { crock(S, cx + sx * 6, -8, 2.7, 2.2, 3.4); S.cyl(cx + sx * 3, -4, 1.7, 7.6, 11.2, "slip", { part: "jug", prof: (t) => (t > 0.7 ? 0.55 : 1) }); S.vessel(cx + sx * 8, -10, 2.6, 12.2, 14.6, "wicker", { t: 0.5, part: "bask" }); }
    if (P.top !== "none") S.add(q(R + 0.6, BZ, TOPZ), P.top === "butcher" ? "maple" : P.top === "marble" ? "marble" : P.top === "slate" ? "slate" : P.top === "tile" ? "tileWhite" : P.top === "zinc" ? "zinc" : "topPine", { part: "top", grain: "x" });
  });

  // the open shelf base: two open shelves (crocks, the iron pot, a basket of potatoes), or a gingham curtain on a rod in front
  def("ck_open_base", { label: "Open shelf base (or a curtain front)", h: TOPZ, params: baseParams(24, { w: W(24, 16, 64), front: { def: "open", of: ["open", "curtain"] } }), states: ["dressed", "bare"],
    tags: ["open shelves", "curtain", "skirt", "gingham", "crocks"], surfaceOf: (P) => (P.top === "none" ? BZ : TOPZ), extra: { snap: SNAP({ module: "open base" }) } }, (S, st, C, P) => {
    const hw = P.w / 2;
    S.box(-hw, -hw + 0.9, -DEP, -0.6, 0, BZ, BODY, { part: "sideL", grain: "z" }); S.box(hw - 0.9, hw, -DEP, -0.6, 0, BZ, BODY, { part: "sideR", grain: "z" });
    S.box(-hw, hw, -DEP, -DEP + 0.8, 0, BZ, BODY, { part: "back", grain: "x", a: 0.3 });
    S.box(-hw + 0.9, hw - 0.9, -DEP, -0.8, 1.2, 2, BODY, { part: "sh1", grain: "x" }); S.box(-hw + 0.9, hw - 0.9, -DEP, -9, 8.2, 9, BODY, { part: "sh2", grain: "x" });
    S.box(-hw, hw, -1.4, -0.6, 14.6, BZ, BODY, { part: "rail", grain: "x" });
    if (st === "dressed" && P.front === "open") {
      const n = max(2, floor(P.w / 8));
      for (let i = 0; i < n; i++) { const x = -hw + (i + 0.5) * P.w / n, k = i % 3; if (k === 0) crock(S, x, -4.4, 2, min(2.6, P.w / n / 2 - 0.6), 4.2); else if (k === 1) { S.cyl(x, -4.4, min(2.8, P.w / n / 2 - 0.4), 2, 4.6, "iron", { part: "pot" + i }); S.rod([x - 2.6, -4.4, 4.2], [x - 4, -3.4, 4.6], 0.4, "iron", { part: "pot" + i }); } else { S.vessel(x, -4.6, min(3, P.w / n / 2 - 0.4), 2, 5.4, "wicker", { t: 0.5, part: "bk" + i }); for (let j = 0; j < 3; j++) S.ell(x - 1 + j, -4.6 + (j % 2), 5.4, 1, 0.9, 0.8, "potato", { part: "po" + i + j, d: 2 }); } }
      for (let i = 0; i < n; i++) { const x = -hw + (i + 0.5) * P.w / n; if (i % 2) jar(S, x, -10.6, 9, 1.4, 3.6, ["apple", "berry", "peach", "pickle"][i % 4]); else crock(S, x, -10.6, 9, 1.6, 3, "slip", false); }
    }
    if (P.front === "curtain") {
      S.cylX(-0.3, 14.1, 0.35, -hw + 0.4, hw - 0.4, "iron", { part: "rod" });
      const gap = st === "dressed" ? 0 : 0, half = hw - 0.6;
      for (const s of [-1, 1]) S.fn([s < 0 ? -hw + 0.6 : 0.3 + gap, -1.2, 1.2, s < 0 ? -0.3 - gap : hw - 0.6, 0.4, 14], (x, y, z) => max(abs(y + 0.75 - 0.4 * sin(x * 1.3)) - 0.5, 1.2 - z, z - 14, s < 0 ? x - (-0.3) : 0.3 - x, s < 0 ? -half - x : x - half), "gingham", { part: "cur" + s, flat: false,
        tex: (x, y, z) => { const a = floor((x + 40) / 1.4) % 2, b = floor(z / 1.4) % 2; return a && b ? { m: "gingham", a: -0.3 } : a || b ? { m: "gingham", a: 0.05 } : { m: "linen", a: 0.2 }; } });
    }
    counterTop(S, -hw, hw, DEP, P.top); splashBoard(S, -hw, hw, DEP, P.splash, P.top === "none" ? BZ : TOPZ);
  });

  // ------------------------------------------------------------------------------------------------ WALL MODULES (z 30)
  // the upper cabinet: a moulded cornice, one or two doors (raised panels, or glass showing the ironstone and the cups on
  // the shelf); open: the doors swung out
  def("ck_upper", { label: "Upper cabinet (panel or glass doors)", wall: true, z: UPZ, h: 16, params: { w: W(24, 16, 56), doors: { def: "glass", of: ["glass", "panel"] }, count: { def: "auto", of: ["auto", "one", "two"] } },
    footOf: () => ({ w: undefined, d: 8 }), states: ["closed", "open"], interact: { label: "Open the cupboard" }, tags: ["upper cabinet", "wall cupboard", "glass doors", "dishes"], extra: { snap: SNAP({ module: "upper", z: UPZ }), container: { title: "Wall cupboard", slots: 12, cols: 6 } } }, (S, st, C, P) => {
    const hw = P.w / 2, d = 8, open = st === "open", n = doorsFor(P.w, P.count);
    S.box(-hw, hw, -d, -0.8, 0, 14.4, BODY, { part: "body", grain: "z", cut: [Box(-hw + 0.9, hw - 0.9, -d + 0.8, 0, 0.9, 13.5)] });
    S.box(-hw + 0.9, hw - 0.9, -d + 0.8, -1.2, 6.6, 7.3, BODY, { part: "shelf", grain: "x" });
    // what's inside: plates on edge (top shelf), cups and a pitcher (bottom)
    const np = max(2, floor((P.w - 4) / 4.5));
    for (let i = 0; i < np; i++) plate(S, -hw + 2.8 + i * (P.w - 5.6) / max(1, np - 1), -d + 2.2, 7.3, 2.6);
    const nc = max(1, floor((P.w - 8) / 5));
    for (let i = 0; i < nc; i++) cup(S, -hw + 3 + i * 5, -4, 0.9);
    S.cyl(hw - 3.4, -4.5, 1.6, 0.9, 5.2, "china", { part: "pitcher", prof: (t) => (t < 0.6 ? 1 : 1 - (t - 0.6) * 0.8) });
    doorRow(S, -hw + 0.6, hw - 0.6, 0.6, 13.8, n, BODY, { open, glass: P.doors === "glass", kz: 2.6 });
    // the cornice
    S.box(-hw - 0.6, hw + 0.6, -d, 0.5, 14.4, 15.2, BODY, { part: "cornice", grain: "x" }); S.box(-hw - 1, hw + 1, -d, 1, 15.2, 16, BODY, { part: "cornice", grain: "x" });
  });

  // the open upper shelf: one or two shelves on shaped end brackets; plates leaning back on a plate rail, cups on hooks,
  // jars and a tin; bare: just the boards
  def("ck_upper_shelf", { label: "Open upper shelf (plates and cups)", wall: true, z: UPZ, h: 15, params: { w: W(32, 16, 64), shelves: { def: 2, of: [1, 2] } }, footOf: () => ({ w: undefined, d: 6 }),
    states: ["dressed", "bare"], tags: ["open shelf", "plate rail", "cups", "hooks", "wall shelf"], extra: { snap: SNAP({ module: "upper shelf", z: UPZ }) } }, (S, st, C, P) => {
    const hw = P.w / 2, d = 6, zs = P.shelves === 2 ? [0, 8] : [4];
    for (const s of [-1, 1]) S.fn([s * hw - 0.5, -d, 0, s * hw + 0.5, -0.2, 15], (x, y, z) => max(abs(x - s * hw) - 0.45, -d - y, y + 0.2 - (z < 2 ? (d - 0.2) * (z / 2) * 0.6 : d - 0.2), -z, z - 14.6), BODY, { part: "end" + s, grain: "z" });
    for (const z of zs) {
      S.box(-hw, hw, -d, -0.2, z + 1, z + 1.8, BODY, { part: "sh" + z, grain: "x" });
      S.box(-hw + 0.5, hw - 0.5, -2, -1.4, z + 1.8, z + 2.6, BODY, { part: "rail" + z });   // the plate rail
      if (st !== "dressed") continue;
      const np = max(2, floor((P.w - 4) / 5));
      for (let i = 0; i < np; i++) { const x = -hw + 3 + i * (P.w - 6) / max(1, np - 1); if (z === zs[zs.length - 1] || i % 2 === 0) plate(S, x, -d + 1.4, z + 1.8, 2.6, i % 3 === 1 ? "gw" : "china", 0.3); else jar(S, x, -3.4, z + 1.8, 1.3, 3.4, ["apple", "berry", "peach"][i % 3]); }
      // cups hung under the shelf on hooks
      for (let i = 0; i < floor(P.w / 7); i++) { const x = -hw + 3.5 + i * 7; S.rod([x, -2, z + 1], [x, -2, z + 0.1], 0.2, "brass", { part: "hook" + z + i, d: 2 }); S.add(S.turned(Cyl(x, -2, 1, 1, z - 2.4, z - 0.6, (t) => 0.8 + 0.2 * t), "x", [x, -2, z - 1.5], PI), "china", { part: "hc" + z + i }); }
    }
  });

  // the plate rack: a slatted rack on the wall, dowels holding plates on edge (ironstone and blue willow); full / empty
  def("ck_plate_rack", { label: "Plate rack (wall)", wall: true, z: UPZ + 2, h: 14, params: { w: W(24, 16, 48) }, footOf: () => ({ w: undefined, d: 6 }), states: ["full", "empty"], tags: ["plate rack", "plates", "drainer", "wall"], extra: { snap: SNAP({ module: "plate rack", z: UPZ + 2 }) } }, (S, st, C, P) => {
    const hw = P.w / 2, d = 6;
    for (const s of [-1, 1]) S.box(s * hw - (s > 0 ? 0.9 : 0), s * hw + (s < 0 ? 0.9 : 0), -d, -0.4, 0, 14, BODY, { part: "end" + s, grain: "z" });
    S.box(-hw, hw, -d, -0.4, 0, 0.9, BODY, { part: "base", grain: "x" }); S.box(-hw - 0.4, hw + 0.4, -d, 0, 13.2, 14.2, BODY, { part: "cap", grain: "x" });
    for (const y of [-d + 1, -1.4]) for (const z of [1.6, 10]) S.cylX(y, z, 0.35, -hw + 0.6, hw - 0.6, BODY, { part: "rail" + y + z });
    const n = floor((P.w - 2) / 1.6);
    for (let i = 0; i < n; i++) { const x = -hw + 1.4 + i * 1.6; S.rod([x, -d + 1, 1.2], [x, -d + 1, 12.8], 0.22, BODY, { part: "dw" + i }); S.rod([x, -1.4, 1.2], [x, -1.4, 10.4], 0.22, BODY, { part: "dwf" + i }); }
    if (st === "full") { const np = max(2, floor((P.w - 4) / 2.6)); for (let i = 0; i < np; i++) plate(S, -hw + 2.4 + i * 2.6, -3.2, 1.1, 4.4, i % 2 ? "gw" : "china", 0.08); }
  });

  // ------------------------------------------------------------------------------------------------ RUN PIECES
  // the end panel: a beadboard panel that finishes a run (a towel bar on its outside, if you like)
  def("ck_end_panel", { label: "End panel (beadboard)", h: TOPZ, params: { side: { def: "right", of: ["left", "right"] }, towel: { def: "no", of: ["no", "yes"] } }, footOf: () => ({ w: 2, d: DEP }), states: ["default"],
    tags: ["end panel", "beadboard", "finish", "towel bar"], extra: { snap: SNAP({ module: "end panel" }) } }, (S, st, C, P) => {
    const s = P.side === "left" ? -1 : 1;
    S.box(-1, 1, -DEP, 0.6, 0, TOPZ, BODY, { part: "panel", tex: (x, y, z, n) => (abs(n[0]) > 0.6 ? (abs(((y % 2) + 2) % 2 - 0.2) < 0.3 ? -0.3 : null) : null) });
    S.box(-1.2, 1.2, -DEP, 0.8, 0, 1.4, BODY, { part: "plinth" }); S.box(-1.3, 1.3, -DEP, 1, TOPZ - 0.8, TOPZ - 0.1, BODY, { part: "cap" }); S.box(-1.4, 1.4, -DEP - 0.2, 1.2, TOPZ - 0.1, TOPZ + 0.6, "topPine", { part: "top", grain: "y" });   // (the run's countertop returns over the panel: the presets' top colour shows from the front)
    if (P.towel === "yes") { for (const y of [-12, -3]) S.rod([s * 1, y, 12], [s * 2.4, y, 12], 0.4, "brass", { part: "tb" }); S.cylY(s * 2.4, 12, 0.4, -12.4, -2.6, "brass", { part: "tb" }); S.box(s * 2.4 - 0.5, s * 2.4 + 0.5, -10.6, -4.4, 4.6, 12.4, "linen", { part: "towel", flat: true, tex: (x, y, z) => (abs(z - 6) < 0.5 ? { m: "red" } : null) }); }
  });

  // a filler strip: a plain board between modules (or against a wall that isn't square), with its bit of top and toe kick
  def("ck_filler", { label: "Filler strip", h: TOPZ, params: { w: { def: 4, min: 2, max: 8, step: 2 }, top: { def: "pine", of: TOPS } }, states: ["default"], tags: ["filler", "strip", "spacer"], surfaceOf: (P) => (P.top === "none" ? BZ : TOPZ), extra: { snap: SNAP({ module: "filler" }) } }, (S, st, C, P) => {
    const hw = P.w / 2;
    carcass(S, -hw, hw, DEP, 1.8, BZ, BODY);
    S.box(-hw + 0.3, hw - 0.3, -0.9, -0.5, 2.4, 15.2, BODY, { part: "face", grain: "z" });
    counterTop(S, -hw, hw, DEP, P.top, BZ, { ovL: 0, ovR: 0 });
  });

  // the stove board (the range gap): a zinc mat with a rolled, stamped border the cookstove stands on, floor to wall
  def("ck_stove_board", { label: "Zinc stove board (the range gap)", palettes: { "galvanised": { top: "#b4bec6" }, "bright tin": { top: "#eef2f6" }, "copper": { top: "#e08a4a" }, "black japanned": { top: "#403a4a" } }, mount: "flat", solid: false, h: 1, params: { w: W(40, 32, 72), d: { def: 28, min: 20, max: 40, step: 2 } }, states: ["default"], tags: ["stove board", "range gap", "zinc", "stove mat", "hearth"],
    extra: { snap: SNAP({ module: "range gap" }), layer: "floor-decal", collide: [{ layer: "floor-decal", box: "foot" }] } }, (S, st, C, P) => {
    const hw = P.w / 2, d = P.d;
    S.box(-hw, hw, -d, 0, 0, 1, "zinc", { part: "board", flat: true, tex: (x, y) => { const e = min(x + hw, hw - x, y + d, -y); if (e < 0.9) return 0.25; if (e < 2.4 && abs(e - 1.8) < 0.4) return -0.25; if (e > 3 && e < 4 && (floor(x + y) % 3 === 0)) return -0.18; return K.hash(floor(x / 3), floor(y / 3)) > 0.85 ? 0.1 : null; } });
  });

  // the free countertop for a run: one slab across the modules (any length), its edge square or bullnosed
  def("ck_counter_top", { label: "Countertop (spans a run of modules)", mount: "floor", solid: false, h: TOPZ, params: { w: { def: 48, min: 16, max: 192, step: 8 }, d: { def: DEP, min: 12, max: 26, step: 2 }, top: { def: "butcher", of: TOPS.slice(0, 6) }, edge: { def: "square", of: ["square", "bullnose"] } },
    states: ["default"], tags: ["countertop", "worktop", "run", "butcher block", "marble"], palettes: { "scrubbed pine": { top: "#dab47c" }, "dark oil": { top: "#a07040" }, "pale maple": { top: "#f0d6a4" } }, surfaceOf: (P) => TOPZ + (P.top === "butcher" ? 0.6 : 0), extra: { snap: SNAP({ module: "countertop", spans: true }), layer: "furniture", collide: [{ layer: "small-object", box: "foot", z0: BZ, h: 2 }] } }, (S, st, C, P) => {
    counterTop(S, -P.w / 2, P.w / 2, P.d, P.top, BZ, { ov: 0, ovL: 0, ovR: 0, bull: P.edge === "bullnose" });
  });

  // the backsplash for a run: white tile, blue delft, beadboard or zinc, any length, any height
  def("ck_backsplash", { label: "Backsplash (tile, delft, beadboard)", wall: true, z: TOPZ, h: 8, params: { w: { def: 48, min: 8, max: 192, step: 8 }, h: { def: 8, min: 4, max: 16, step: 1 }, kind: { def: "tile", of: ["tile", "delft", "beadboard"] } },
    footOf: () => ({ w: undefined, d: 2 }), states: ["default"], tags: ["backsplash", "tile", "delft", "beadboard"], palettes: { "cream tile": { top: "#f2ead2" }, "sage tile": { top: "#a8c49a" }, "blue tile": { top: "#9ab4d8" } }, extra: { snap: SNAP({ module: "backsplash", z: TOPZ }) } }, (S, st, C, P) => {
    // (the splash board sits on the wall plane: model y −2 … −1.1)
    splashBoard(S, -P.w / 2, P.w / 2, 2, P.kind, 0, P.h);
  });

  // ------------------------------------------------------------------------------------------------ THE BIG ONES
  // the Hoosier cabinet: the base (a cupboard left, three drawers right) under a porcelain-enamel work top that pulls out;
  // the upper set back on the work space: the flour bin (a tilting bin with a glass window, its sifter under), the tambour
  // (a roll door over the spice jars), glass doors over the dishes, a little cornice. open: doors open, the tambour up;
  // working: the top pulled out, a bowl, the rolling pin and a dusting of flour
  def("ck_hoosier", { label: "Hoosier kitchen cabinet", w: 32, d: 16, h: 46, params: { w: { def: 32, min: 32, max: 48, step: 8 } }, states: ["closed", "open", "working"], interact: { label: "Bake something" },
    tags: ["hoosier", "baker's cabinet", "flour bin", "sifter", "kitchen cabinet", "tambour"], surfaceOf: (P) => 17, palettes: Object.assign({ "Hoosier oak": { wood: "#b47c46" }, "painted white": { wood: "#efe0bc" }, "green enamel top": { top2: "#a8d0c0" } }, PRESETS),
    extra: { snap: SNAP({ module: "hoosier", standalone: true }), container: { title: "Hoosier cabinet", slots: 20, cols: 10 } } }, (S, st, C, P) => {
    const hw = P.w / 2, W0 = "oak", open = st !== "closed", work = st === "working";
    // the base on little legs
    S.box(-hw, hw, -16, -0.8, 2, 15.6, W0, { part: "base", grain: "z", cut: open ? [Box(-hw + 1, -1, -15, 0, 3, 14.2)] : null });
    for (const x of [-hw + 0.4, hw - 1.8]) for (const y of [-15.6, -2.2]) S.box(x, x + 1.4, y, y + 1.4, 0, 2, W0, { part: "leg" });
    door(S, -hw + 0.8, -0.8, 3, 14.6, W0, { open, hinge: "left", km: "nickel" });
    if (open) { crock(S, -hw + 4, -9, 3, 2.4, 4); S.cyl(-hw + 9.5, -9, 2.2, 3, 7.5, "tin", { part: "can", tex: (x, y, z) => (abs(z - 5) < 1 ? { m: "paper" } : null) }); }
    for (let i = 0; i < 3; i++) drawer(S, 0.6, hw - 0.8, 3 + i * 3.9, 6.5 + i * 3.9, W0, { pull: "cup", pm: "nickel" });
    // the work top (porcelain enamel), pulled out when working
    const pull = work ? 6 : 0;
    S.box(-hw - 0.6, hw + 0.6, -16, 0.6 + pull, 15.6, 17, "enamel", { part: "worktop", r: 0.3, tex: (x, y, z, n) => (work && top(n) && y > -10 && K.hash(floor(x * 1.5), floor(y * 1.5)) > 0.8 ? "#fffaf0" : null) });
    if (work) { K.vessel(S, -6, -1, 4.4, 17, 20.4, "gw", { t: 0.6, prof: (t) => 0.6 + 0.4 * t, part: "bowl", tex: (x, y, z) => (K.hash(floor(x * 2), floor(z * 2)) > 0.86 ? "#ffffff" : null) }); S.ell(-6, -1, 19.6, 3.2, 3.2, 1.4, "dough", { part: "dough" }); S.cylX(2.6, 18, 0.9, 1, 10, "maple", { part: "pin" }); S.cylX(2.6, 18, 0.45, -0.6, 11.6, "maple", { part: "pin" }); }
    // the back of the work space and the side posts
    S.box(-hw, hw, -16, -15.2, 17, 25, W0, { part: "wsback", grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, -hw + 1.5, hw - 1.5, 18, 24, true) : null) });
    // the upper
    const u0 = 25, u1 = 44;
    S.box(-hw, hw, -16, -8.8, u0, u1, W0, { part: "upper", grain: "z", cut: open ? [Box(-5.4, 5.4, -15, -8, u0 + 1, u0 + 9), Box(6.6, hw - 1, -15, -8, u0 + 1, u1 - 1)] : null });
    // the flour bin: a tilting door with a glass window (the flour behind it); open: tipped forward
    const binTilt = open ? 0.45 : 0;
    S.add(S.turned(Box(-hw + 0.8, -6.2, -8.8, -8.1, u0 + 0.8, u1 - 1.2), "x", [0, -8.4, u0 + 0.8], binTilt), W0, { part: "bin", grain: "z", tex: (x, y, z, n) => (n[1] > 0.3 ? (abs(x + hw / 2 + 3.1) < 2.6 && z > u0 + 9 && z < u0 + 15 ? { m: "flour", a: 0.1 } : panel(x, z, -hw + 1.8, -7.2, u0 + 2, u1 - 2.2, false)) : null) });
    if (open) S.add(S.turned(Box(-hw + 1.4, -6.8, -12, -8.8, u0 + 1.2, u0 + 12), "x", [0, -8.4, u0 + 0.8], binTilt), "flour", { part: "binflour", a: 0.2 });
    S.cyl(-hw / 2 - 3.5, -12, 1.7, u0 - 2.6, u0, "tin", { part: "sifter", prof: (t) => 0.7 + 0.3 * t, tex: (x, y, z) => (z < u0 - 2 ? -0.3 : null) });
    S.rod([-hw / 2 - 1.8, -12, u0 - 1.2], [-hw / 2 - 0.4, -11, u0 - 1.6], 0.35, "tin", { part: "sifter", d: 2 });
    // the tambour (a roll of slats over the spice jars); open: rolled up, the jars showing
    if (open) { for (let i = 0; i < 4; i++) jar(S, -4 + i * 2.7, -11, u0 + 1, 1, 2.8, ["mustard", "brown", "madder", "moss"][i]); S.box(-5.4, 5.4, -9, -8.2, u0 + 7.6, u0 + 9, W0, { part: "tamb" }); }
    else S.box(-5.4, 5.4, -9, -8.2, u0 + 0.8, u0 + 9, W0, { part: "tamb", tex: (x, y, z, n) => (front(n) && floor((z - u0) * 1.25) % 2 === 0 ? -0.22 : null) });
    // the two small glass doors over the tambour, and the tall glass door right (dishes behind)
    doorRow(S, -5.4, 5.4, u0 + 9.6, u1 - 1, 2, W0, { glass: true, km: "nickel", tag: "s" });
    for (let i = 0; i < 2; i++) jar(S, -2.6 + i * 5.2, -12, u0 + 10, 1.1, 3, ["butter", "apple"][i]);
    if (!open) door(S, 6.4, hw - 0.8, u0 + 0.8, u1 - 1.2, W0, { hinge: "right", glass: true, km: "nickel", part: "dglass" });
    else door(S, 6.4, hw - 0.8, u0 + 0.8, u1 - 1.2, W0, { hinge: "right", glass: true, open: true, part: "dglass" });
    for (let i = 0; i < 2; i++) plate(S, 9 + i * 3.2, -14, u0 + 9, 2.6);
    S.box(6.8, hw - 1, -15, -9, u0 + 8.4, u0 + 9, W0, { part: "ushelf" }); cup(S, 9.5, -12, u0 + 1); cup(S, 12.5, -12, u0 + 1);
    // the cornice
    S.box(-hw - 0.5, hw + 0.5, -16.4, -8.2, u1, u1 + 1, W0, { part: "cornice", grain: "x" }); S.box(-hw - 0.9, hw + 0.9, -16.6, -7.8, u1 + 1, u1 + 1.8, W0, { part: "cornice", grain: "x" });
  });

  // the dry sink: a low cupboard with a zinc-lined trough on top, a raised work shelf with a little drawer at one end; basin:
  // an enamel dishpan and a pitcher; washing: water in the pan, plates waiting
  def("ck_dry_sink", { label: "Dry sink (zinc-lined trough)", h: 22, params: { w: W(32, 24, 48), lining: { def: "zinc", of: ["zinc", "wood"] } }, states: ["empty", "basin", "washing"], interact: { label: "Wash the dishes" },
    tags: ["dry sink", "trough", "wash up", "dishpan"], surfaceOf: (P) => 15, extra: { snap: SNAP({ module: "dry sink", standalone: true }) } }, (S, st, C, P) => {
    const hw = P.w / 2, R = BODY, sx1 = hw - 9;
    S.box(-hw, hw, -15, -0.8, 1.4, 14.4, R, { part: "case", grain: "z" });
    for (const x of [-hw, hw - 1.4]) for (const y of [-15, -2.2]) S.box(x, x + 1.4, y, y + 1.4, 0, 1.4, R, { part: "case" });
    doorRow(S, -hw + 0.8, hw - 0.8, 2.4, 13.6, 2, R, { km: BODY });
    // the trough (left / middle) and the step-up work shelf with its drawer (right)
    const cut = [Box(-hw + 1.4, sx1, -13.6, -2, 15.2, 22)];
    S.box(-hw, sx1 + 1.2, -15.4, 0.4, 14.4, 19.4, R, { part: "trough", grain: "x", cut, tex: (x, y, z) => (P.lining === "zinc" && x > -hw + 1.3 && x < sx1 + 0.1 && y > -13.7 && y < -1.9 && z < 19.5 && z > 15 ? { m: "zinc" } : null) });
    S.box(sx1 + 1.2, hw, -15.4, 0.4, 14.4, 22, R, { part: "step", grain: "x", tex: (x, y, z, n) => (front(n) ? panel(x, z, sx1 + 2.2, hw - 1, 15.4, 21, false) : null) });
    knob(S, (sx1 + 1.2 + hw) / 2, 18.2, BODY, 0.4);
    S.box(-hw, hw, -16, -15.2, 14.4, 25, R, { part: "back", grain: "x" });
    if (st !== "empty") {
      K.vessel(S, -hw + 9, -7.6, 6.2, 15.2, 18.6, "gw", { ry: 4.6, t: 0.6, prof: (t) => 0.78 + 0.22 * t, part: "pan", tex: (x, y, z) => (K.hash(floor(x * 2), floor(z * 2 + y)) > 0.86 ? "#ffffff" : null) });
      if (st === "washing") { S.cyl(-hw + 9, -7.6, 5, 16, 17.6, "water", { ry: 3.6, flat: true, a: 0.6, part: "water", tex: (x, y) => (K.hash(floor(x * 1.5), floor(y * 1.5)) > 0.88 ? "#ffffff" : null) }); for (let i = 0; i < 3; i++) plate(S, sx1 - 3.4, -10 + i * 2.4, 15.2, 2.8, "china", 0.5); }
      else S.cyl(sx1 - 3, -9, 2, 15.2, 21.5, "china", { part: "pitcher", prof: (t) => (t < 0.55 ? 0.8 + 0.3 * sin(t / 0.55 * PI * 0.75) : 1 - (t - 0.55) * 1.1), tex: (x, y, z) => (abs(z - 17.4) < 0.45 ? { m: "cobalt" } : null) });
    }
  });

  // the butcher block: a thick end-grain maple block on four square legs with a stretcher shelf; in use: a joint of ham, the
  // cleaver standing in the block, a knife
  def("ck_butcher_block", { label: "Butcher block", h: TOPZ, params: { w: { def: 20, min: 16, max: 40, step: 4 }, d: { def: 16, min: 14, max: 24, step: 2 } }, states: ["clean", "in use"], interact: { label: "Chop something" },
    tags: ["butcher block", "chopping block", "maple", "cleaver"], surfaceOf: () => TOPZ, against: "free", palettes: { "scrubbed maple": { wood: "#e4c08a" }, "dark oak": { wood: "#8a5a30" } }, regionMap: { maple: "wood", pine: "wood2", steel: "metal", ham: "contents", hamskin: "contents", walnut: "wood3" } }, (S, st, C, P) => {
    const hw = P.w / 2, d = P.d;
    S.box(-hw, hw, -d, 0, 11, TOPZ, "maple", { part: "block", tex: (x, y, z, n) => {
      if (top(n)) { const a = floor((x + 40) / 2.4), b = floor((y + 40) / 2.4), fu = ((x + 40) % 2.4), fv = ((y + 40) % 2.4); if (fu < 0.35 || fv < 0.35) return -0.3; return (a + b) % 2 ? 0.1 : -0.06 + (K.hash(a, b) - 0.5) * 0.1; }
      return abs(((z % 2.2) + 2.2) % 2.2 - 0.2) < 0.3 ? -0.26 : abs(n[0]) > 0.5 ? (floor(y / 2.4) % 2 ? 0.06 : -0.06) : (floor(x / 2.4) % 2 ? 0.06 : -0.06); } });
    for (const sx of [-1, 1]) for (const y of [-d + 0.6, -2.6]) S.box(sx * hw - (sx > 0 ? 2.6 : -0.6), sx * hw - (sx > 0 ? 0.6 : -2.6), y, y + 2, 0, 11, BODY, { part: "leg" + sx + y, grain: "z" });
    S.box(-hw + 1, hw - 1, -d + 1, -1, 3, 3.8, BODY, { part: "shelf", grain: "x" });
    if (st === "in use") {
      S.ell(-hw / 3, -d / 2, TOPZ + 2, 4, 3, 2.4, "ham", { part: "ham", tex: (x, y, z, n) => (n[1] > 0.3 && x > -hw / 3 + 1.5 ? null : { m: "hamskin" }) }); S.rod([-hw / 3 - 3.4, -d / 2, TOPZ + 2], [-hw / 3 - 6, -d / 2 - 0.6, TOPZ + 2.2], 0.7, "milk", { part: "bone" });
      S.box(hw / 3, hw / 3 + 5, -d / 2 - 0.25, -d / 2 + 0.25, TOPZ - 1.5, TOPZ + 3, "steel", { part: "cleaver", tex: (x, y, z, n, c) => K.gloss(c, n, 0.3) }); S.rod([hw / 3 + 5, -d / 2, TOPZ + 2], [hw / 3 + 9, -d / 2, TOPZ + 2.8], 0.6, "walnut", { part: "cleaver" });
      S.box(hw / 3 - 1, hw / 3 + 5, -3.6, -2.8, TOPZ, TOPZ + 0.4, "steel", { part: "knife" }); S.box(hw / 3 + 5, hw / 3 + 8, -3.8, -2.6, TOPZ, TOPZ + 0.8, "walnut", { part: "knife" });
    }
  });

  if (root.document) F.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
