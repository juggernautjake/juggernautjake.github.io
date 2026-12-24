// THE LOCKS LIBRARY (2026-10-06, the owner: "We should be able to lock chests, doors, small chests, windows, prison cells,
// etc."): the lockable pieces the house libraries didn't have, every one ONE parametric model (Village.FamKit) in both
// styles (art2d/lib-prison2d.js), any of the 8 rotations, free scale, recolour by region with presets, and each with its
// lock in the art: the states closed / open / locked (and the swing frames for the ones that swing, a "bent" state for
// iron bars forced apart). meta.lockable (shared/village-locks.js reads it): { kind, type (the lock it comes with), at
// (where the lock sits), force ("bend": bars a strong boy can bend), lineAt ("middle": the door line runs through the
// footprint's middle, so the swing fits both ways) }.
//   THE JAIL (period farm-country lockup / storybook dungeon): pr_cell_bars (an iron-bar cell wall, any width), pr_cell_door
//     (a barred cell door with its heavy box lock: the cell bar lock, the "bar" minigame), the jail-cell set: pr_cell_cot
//     (a plank bunk on chains), pr_cell_bucket, pr_cell_stool, pr_cell_window (a little barred window), and pr_stocks (the
//     village stocks, a hasp and padlock) and pr_shackles (wall shackles on a chain).
//   CAGES: pr_cage_bird (a domed brass bird cage, a budgie, a tiny padlock), pr_cage_animal (a wooden crate with wire sides).
//   GATES: pr_gate_yard (a picket yard gate between its posts, a thumb latch and a padlock), pr_gate_iron (a wrought-iron
//     gate between stone piers, spear tops, a lever lock).
//   SAFES AND BOXES: pr_safe (an iron safe on bun feet, gold pinstripes, a combination dial; a container), pr_mailbox (a
//     cast-iron letter box on the wall with a little box lock; a container), pr_shed (a small tool shed, padlocked; a
//     container).
// Scale (tools/house-interior.md §2): Pip ≈ 30 px tall, a door 24 × 55. Model space: x across the front (centred), y from
// the back (−d) to the front (0), z up from the floor.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome;
  if (!F || !K || !FH) { console.warn("lib-prison3d: needs art3d/lib-famkit3d.js"); return; }
  const { sin, cos, abs, floor, round, min, max, PI, hypot, atan2 } = Math, { Box, Cyl, Fn, Torus } = K.shapes, L = "prison";
  const RAMPS = {
    prIron: ["#8a8896", "#5e5c6a", "#403e4a", "#262430"], prRust: ["#d0906a", "#a2643e", "#744428", "#4a2a1a"],
    prPlank: ["#cfb08a", "#a8865e", "#80623e", "#56402a"], prStone: ["#d2cabe", "#aca498", "#847c72", "#5c564e"],
    prSafe: ["#6a8274", "#486054", "#30443a", "#1c2a24"], prGold: ["#fff2a0", "#f6cc48", "#c89a2c", "#86601a"],
    prWire: ["#d4d8e2", "#a4a8b4", "#787c88", "#50545e"], prCanary: ["#a8dcff", "#5aa8e8", "#3a74b8", "#24487a"],
    prStraw: ["#fbe8a6", "#e8cc78", "#c4a454", "#8e7638"], prMail: ["#e07a62", "#b84e3c", "#86342a", "#56201a"],
    prDark: ["#4a3e46", "#30282e", "#201a20", "#140f14"], prBlanket: ["#a8a07a", "#847c58", "#625a3e", "#423c28"],
  };
  for (const [k, r] of Object.entries(RAMPS)) { if (!K.PAL[k]) K.PAL[k] = r; if (!FH.PAL3[k]) FH.PAL3[k] = r; }
  const REG = { prIron: "metal", prRust: "metal2", prWire: "metal2", prPlank: "wood", oak: "wood", pine: "wood", prStone: "stone", prSafe: "paint", prMail: "paint", prGold: "detail", brass: "detail", prCanary: "contents", prStraw: "contents", prDark: "contents", prBlanket: "fabric", leather: "fabric2" };
  const SWING = ["closed", "swing1", "ajar", "swing2", "open"], ANG = { closed: 0, swing1: 0.42, ajar: 0.78, swing2: 1.18, open: 1.57, locked: 0, bent: 0 };
  const OPEN3 = ["closed", "open", "locked"];
  const yCyl = (cx, cz, r, y0, y1) => Fn([cx - r, y0, cz - r, cx + r, y1, cz + r], (x, y, z) => max(hypot(x - cx, z - cz) - r, y0 - y, y - y1));
  // a group of parts turned about z through pv (a swinging leaf): every S.add inside fn() goes through the turn
  function turnedZ(S, pv, ang, fn) {
    if (!ang) { fn(); return; }
    const a0 = S.add; S.add = (sh, m, o) => a0(S.turned(sh, "z", pv, ang), m, o);
    try { fn(); } finally { S.add = a0; }
  }
  function turnedAx(S, ax, pv, ang, fn) {
    if (!ang) { fn(); return; }
    const a0 = S.add; S.add = (sh, m, o) => a0(S.turned(sh, ax, pv, ang), m, o);
    try { fn(); } finally { S.add = a0; }
  }
  // a chain hanging down from (x, y, z), n links
  function chain(S, x, y, z, n, m = "prIron", part = "chain") { for (let i = 0; i < n; i++) S.torus(x, y, z - i * 1.5, 0.85, 0.28, i % 2 ? "x" : "y", m, { part: part + i, d: 2 }); }
  // a padlock hanging at (x, y, z) (its shackle up), scale k; open: the shackle up out of the body
  function padlock(S, x, y, z, k = 1, open = false, m = "prIron", part = "padlock") {
    S.box(x - 1.3 * k, x + 1.3 * k, y - 0.6 * k, y + 0.6 * k, z - 2.4 * k, z, m, { part, r: 0.3, tex: (px, py, pz, n) => (n[1] > 0.5 && abs(px - x) < 0.3 && pz < z - 0.8 * k && pz > z - 1.6 * k ? "#1d1630" : null) });
    S.torus(x, y, z + (open ? 1.1 : 0.6) * k, 0.85 * k, 0.26 * k, "y", "prIron", { part: part + "S", d: 2, clip: [Box(x - 3, x + 3, y - 2, y + 2, z, z + 4 * k)] });
  }
  const lockBox = (S, x, y0, y1, z, m = "prIron", part = "lockbox") => S.box(x - 2.4, x + 2.4, y0, y1, z - 3.6, z + 3.6, m, { part, r: 0.3, tex: (px, py, pz, n) => (abs(n[1]) > 0.5 && abs(px - x) < 0.45 && pz > z - 1.6 && pz < z + 0.6 ? "#1d1630" : abs(n[1]) > 0.5 && (abs(abs(px - x) - 1.8) < 0.35 && abs(abs(pz - z) - 2.9) < 0.35) ? 0.35 : null) });
  const def = (name, meta, build) => F.def(L, name, Object.assign({ set: "locks", regionMap: REG }, meta), build);

  // ---------------------------------------------------------------------------------------------- the jail
  // an iron-bar cell wall: top and bottom flat bars, round bars, a band across the middle; bent: two bars in the middle
  // bowed apart (a gap a boy could squeeze through)
  function barsRun(S, x0, x1, y, h, st, P, part = "bars") {
    const n = max(2, round((x1 - x0) / (P.spacing ?? 5))), dx = (x1 - x0) / n, mid = floor(n / 2);
    S.box(x0 - 0.8, x1 + 0.8, y - 0.9, y + 0.9, 0, 1.6, "prIron", { part: part + "B", grain: "x" });
    S.box(x0 - 0.8, x1 + 0.8, y - 0.9, y + 0.9, h - 1.8, h, "prIron", { part: part + "T", grain: "x" });
    S.box(x0 - 0.6, x1 + 0.6, y - 0.7, y + 0.7, h * 0.5 - 0.7, h * 0.5 + 0.7, "prIron", { part: part + "M", grain: "x" });
    for (let i = 1; i < n; i++) {
      const x = x0 + i * dx, bent = st === "bent" && (i === mid || i === mid + 1);
      if (!bent) { S.rod([x, y, 1.4], [x, y, h - 1.6], 0.55, "prIron", { part: part + i, d: 2 }); continue; }
      const s = i === mid ? -1 : 1, bx = x + s * dx * 0.55;
      S.rod([x, y, 1.4], [bx, y + 0.6, h * 0.3], 0.55, "prIron", { part: part + i + "a", d: 2 });
      S.rod([bx, y + 0.6, h * 0.3], [bx, y + 0.6, h * 0.48], 0.55, "prIron", { part: part + i + "b", d: 2 });
      S.rod([bx, y + 0.6, h * 0.48], [x, y, h * 0.62], 0.55, "prIron", { part: part + i + "c", d: 2 });
      S.rod([x, y, h * 0.62], [x, y, h - 1.6], 0.55, "prIron", { part: part + i + "d", d: 2 });
    }
  }
  const IRON_PAL = { "black iron": { metal: "#4a4856" }, "rusty": { metal: "#8a5a3e" }, "green paint": { metal: "#4e6a58" }, "storybook silver": { metal: "#b8bcc8" } };
  def("pr_cell_bars", { label: "Iron-bar cell wall", cat: "Jail/Cells", h: 58, states: ["default", "bent"], tags: ["jail", "cell", "bars", "prison", "dungeon", "iron", "lockup"],
    params: { w: { def: 48, min: 12, max: 128, step: 2 }, h: { def: 56, min: 30, max: 72, step: 1 }, spacing: { def: 5, min: 4, max: 8, step: 1 } },
    footOf: (P) => ({ w: P.w + 2, d: 4 }), palettes: IRON_PAL, extra: { lockable: false, note: "a wall of bars: put a pr_cell_door in a gap; its bent state is the bars forced apart" } },
  (S, st, C, P) => { barsRun(S, -P.w / 2, P.w / 2, -2, P.h, st, P); });

  // the cell door: posts and a head (the frame), the barred leaf with its heavy box lock on the latch side, the hinges;
  // the swing frames, locked (the bolt shot into the post, a ring), bent (two bars bowed apart)
  function cellDoor(S, st, P) {
    const hw = P.w / 2, h = P.h, d = P.w * 2 + 8, cy = -d / 2, hingeL = P.hinge !== "right", sg = hingeL ? 1 : -1;
    for (const s of [-1, 1]) S.box(s * (hw + 1.4) - 1.2, s * (hw + 1.4) + 1.2, cy - 1.2, cy + 1.2, 0, h + 2.4, "prIron", { part: "post" + s, grain: "z", tex: (x, y, z) => (abs(((z + 2) % 9) - 0.5) < 0.5 ? 0.3 : null) });
    S.box(-hw - 2.6, hw + 2.6, cy - 1.2, cy + 1.2, h + 0.6, h + 2.6, "prIron", { part: "head", grain: "x" });
    const hx = hingeL ? -hw : hw, ang = (ANG[st] ?? 0) * sg;
    turnedZ(S, [hx, cy, 0], ang, () => {
      // the leaf's frame and bars
      const x0 = -hw + 0.6, x1 = hw - 0.6;
      S.box(x0, x0 + 1.6, cy - 0.7, cy + 0.7, 0.6, h - 0.2, "prIron", { part: "stileL", grain: "z" }); S.box(x1 - 1.6, x1, cy - 0.7, cy + 0.7, 0.6, h - 0.2, "prIron", { part: "stileR", grain: "z" });
      barsRun(S, x0 + 1.6, x1 - 1.6, cy, h - 0.4, st, P, "leaf");
      // the lock box on the latch side, the hinges on the other
      const lx = hingeL ? x1 - 2.6 : x0 + 2.6;
      lockBox(S, lx, cy - 1.6, cy + 1.6, h * 0.48, "prIron", "lockbox");
      S.torus(lx, cy + 1.9, h * 0.38, 1.3, 0.3, "y", "prIron", { part: "pull", d: 2 });
      for (const z of [h * 0.18, h * 0.82]) S.cyl(hingeL ? x0 - 0.4 : x1 + 0.4, cy, 0.9, z - 2, z + 2, "prIron", { part: "hinge" + z });
    });
    if (st === "locked") { const bx = hingeL ? hw - 0.6 : -hw + 0.6; S.box(min(bx, bx + sg * 2.4), max(bx, bx + sg * 2.4), cy - 0.6, cy + 0.6, h * 0.48 - 0.7, h * 0.48 + 0.7, "brass", { part: "bolt" }); }
  }
  def("pr_cell_door", { label: "Cell door (iron bars, heavy box lock)", cat: "Jail/Cells", h: 60, states: SWING.concat(["locked", "bent"]), tags: ["jail", "cell", "door", "bars", "prison", "dungeon", "lock", "swing"],
    params: { w: { def: 26, min: 18, max: 40, step: 2 }, h: { def: 56, min: 40, max: 72, step: 1 }, hinge: { def: "left", of: ["left", "right"] }, spacing: { def: 5, min: 4, max: 8, step: 1 } },
    footOf: (P) => ({ w: P.w + 6, d: P.w * 2 + 8 }), palettes: IRON_PAL, interact: { label: "Open the cell door", states: ["closed", "open"] },
    extra: { lockable: { kind: "cell", type: "bar", at: "lockbox", force: "bend", lineAt: "middle" }, swing: { frames: SWING, angles: SWING.map((s) => ANG[s]), wallAt: "middle of the footprint" }, door: true, opening: { w: 26, h: 56 } } },
  (S, st, C, P) => cellDoor(S, st, P));

  // the jail-cell set
  def("pr_cell_cot", { label: "Cell cot (a plank bunk on chains)", cat: "Jail/Cell set", h: 30, states: ["default", "blanket"], against: "wall", tags: ["jail", "cell", "cot", "bunk", "bed", "chains", "prison"],
    params: { w: { def: 30, min: 22, max: 40, step: 2 } }, footOf: (P) => ({ w: P.w, d: 11 }), palettes: { "grey boards": { wood: "#9c928a" }, "pine": { wood: "#d4a670" } } },
  (S, st, C, P) => {
    const hw = P.w / 2, z = 12;
    S.box(-hw, hw, -11, 0, z, z + 1.6, "prPlank", { part: "bunk", grain: "x", tex: (x, y, z2, n) => (n[2] > 0.5 && abs(((x + 40) % 6) - 0.2) < 0.3 ? -0.3 : null) });
    for (const s of [-1, 1]) { S.box(s * (hw - 2) - 0.6, s * (hw - 2) + 0.6, -11, -10, 0, 28, "prIron", { part: "eye" + s }); S.rod([s * (hw - 2), -10.5, 27], [s * (hw - 2), -0.8, z + 1.6], 0.35, "prIron", { part: "ch" + s, tex: (x, y, zz) => (floor(zz * 1.2) % 2 ? -0.25 : 0.1) }); }
    if (st === "blanket") S.box(-hw + 2, hw * 0.3, -10, -0.6, z + 1.6, z + 2.8, "prBlanket", { part: "blanket", r: 0.5, flat: true });
  });
  def("pr_cell_bucket", { label: "Cell bucket (wooden, iron hoops)", cat: "Jail/Cell set", h: 10, states: ["default"], tags: ["jail", "cell", "bucket", "pail"], params: {}, footOf: () => ({ w: 8, d: 8 }) },
  (S) => { S.vessel(0, -4, 3.4, 0, 7, "prPlank", { t: 0.6, prof: (u) => 0.88 + u * 0.12, tex: (x, y, z) => (abs(z - 1.5) < 0.5 || abs(z - 5.6) < 0.5 ? { m: "prIron" } : floor((atan2(y + 4, x) + PI) * 3) % 2 ? -0.08 : null) }); S.torus(0, -4, 7.4, 3.6, 0.22, "x", "prIron", { part: "bail", clip: [Box(-5, 5, -9, 1, 7, 12)] }); });
  def("pr_cell_stool", { label: "Cell stool (three legs)", cat: "Jail/Cell set", h: 12, states: ["default"], tags: ["jail", "cell", "stool"], params: {}, footOf: () => ({ w: 10, d: 10 }) },
  (S) => { S.cyl(0, -5, 4, 9, 10.4, "prPlank", { part: "seat" }); for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + 0.4; S.rod([cos(a) * 2.4, -5 + sin(a) * 2.4, 9.2], [cos(a) * 4, -5 + sin(a) * 4, 0], 0.6, "prPlank", { part: "leg" + i }); } });
  def("pr_cell_window", { label: "Little barred window (cell)", cat: "Jail/Cell set", h: 14, states: ["day", "night"], wall: true, tags: ["jail", "cell", "window", "bars"],
    params: { w: { def: 14, min: 8, max: 24, step: 2 } }, footOf: (P) => ({ w: P.w + 4, d: 3 }) },
  (S, st, C, P) => {
    const hw = P.w / 2, z0 = 30, z1 = 42;
    S.box(-hw - 2, hw + 2, -3, -0.4, z0 - 2, z1 + 2, "prStone", { part: "surround", tex: (x, y, z, n) => (n[1] > 0.5 && (abs(z - z0 + 1) < 0.4 || abs(((x + 30) % 5)) < 0.4) ? -0.25 : null), cut: [Box(-hw, hw, -4, 1, z0, z1)] });
    S.box(-hw, hw, -2.6, -2.2, z0, z1, st === "night" ? "prDark" : "glass", { part: "sky", flat: true });
    for (let i = 1; i < 4; i++) S.rod([-hw + i * P.w / 4, -1.2, z0], [-hw + i * P.w / 4, -1.2, z1], 0.45, "prIron", { part: "bar" + i, d: 2 });
  });

  // the stocks: two posts, the fixed lower board and the hinged top board with the half holes (a head and two hands);
  // open: the top board swung up; locked: the hasp shut and padlocked
  def("pr_stocks", { label: "The stocks (village pillory)", cat: "Jail/Punishment", h: 36, states: OPEN3, tags: ["stocks", "pillory", "jail", "village", "punishment", "padlock"],
    params: { w: { def: 34, min: 26, max: 44, step: 2 } }, footOf: (P) => ({ w: P.w + 4, d: 8 }), palettes: { "weathered oak": { wood: "#a8865e" }, "dark": { wood: "#5e4a3a" } },
    interact: { label: "Open the stocks", states: ["closed", "open"] }, extra: { lockable: { kind: "fixture", type: "padlock", at: "hasp" } } },
  (S, st, C, P) => {
    const hw = P.w / 2, zb = 22, y0 = -5, y1 = -2;
    for (const s of [-1, 1]) S.box(s * hw - 1.6, s * hw + 1.6, -5.4, -1.6, 0, 34, "prPlank", { part: "post" + s, grain: "z" });
    S.box(-hw - 2, hw + 2, -6, -1, 0, 1.6, "prPlank", { part: "sill", grain: "x" });
    const holes = [[-hw * 0.55, 1.5], [0, 2.6], [hw * 0.55, 1.5]].map(([x, r]) => yCyl(x, zb, r, -8, 2));
    S.box(-hw + 1.6, hw - 1.6, y0, y1, zb - 5, zb, "prPlank", { part: "lower", grain: "x", cut: holes });
    const open = st === "open" ? 1.1 : 0;
    turnedAx(S, "y", [-hw + 1.6, (y0 + y1) / 2, zb], -open, () => {
      S.box(-hw + 1.6, hw - 1.6, y0, y1, zb, zb + 5, "prPlank", { part: "upper", grain: "x", cut: holes });
      S.box(hw - 4, hw - 2.2, y1, y1 + 0.5, zb - 0.5, zb + 3.6, "prIron", { part: "hasp" });
    });
    S.box(hw - 3.6, hw - 2.6, y1, y1 + 0.9, zb - 2.6, zb - 1.6, "prIron", { part: "staple", d: 2 });
    if (st === "locked") padlock(S, hw - 3.1, y1 + 1.2, zb - 2.2, 1.1, false);
  });
  // wall shackles: a plate with a ring bolt, a chain each side down to a cuff (open: the cuff hinged wide)
  def("pr_shackles", { label: "Wall shackles (chained cuffs)", cat: "Jail/Punishment", h: 18, states: OPEN3, wall: true, tags: ["shackles", "manacles", "chains", "jail", "dungeon", "cuffs"],
    params: { w: { def: 16, min: 10, max: 24, step: 2 } }, footOf: (P) => ({ w: P.w, d: 3 }), palettes: IRON_PAL,
    interact: { label: "Open the shackles", states: ["closed", "open"] }, extra: { lockable: { kind: "fixture", type: "warded", at: "cuff" } } },
  (S, st, C, P) => {
    const hw = P.w / 2, z = 34;
    S.box(-3, 3, -3, -2.2, z - 2, z + 2, "prIron", { part: "plate", tex: (x, y, zz, n) => (n[1] > 0.5 && hypot(abs(x) - 2.2, abs(zz - z) - 1.3) < 0.45 ? 0.35 : null) });
    S.torus(0, -1.6, z - 1, 1.2, 0.3, "y", "prIron", { part: "ring", d: 2 });
    for (const s of [-1, 1]) {
      const cx = s * hw * 0.8;
      S.rod([0, -1.4, z - 2], [cx, -1.4, z - 12], 0.32, "prIron", { part: "ch" + s, tex: (x, y, zz) => (floor((zz + abs(x)) * 1.3) % 2 ? -0.3 : 0.12) });
      const cz = z - 14, op = st === "open";
      S.torus(cx, -1.4, cz, 1.9, 0.5, "y", "prIron", { part: "cuff" + s, clip: op ? [Box(cx - (s > 0 ? 0 : 3), cx + (s > 0 ? 3 : 0), -3, 1, cz - 3, cz + 3)] : null });
      if (op) S.add(S.turned(Torus(cx, -1.4, cz, 1.9, 1.9, 0.5, "y"), "y", [cx, -1.4, cz + 1.9], s * 1.1), "prIron", { part: "cuffO" + s, clip: [Box(cx - 3, cx + 3, -3, 1, cz - 4, cz + 2)] });
      if (st === "locked") S.box(cx - 0.7, cx + 0.7, -2.2, -0.4, cz - 2.6, cz - 1.4, "brass", { part: "lk" + s });
    }
  });

  // ---------------------------------------------------------------------------------------------- cages
  def("pr_cage_bird", { label: "Bird cage (domed brass, a budgie)", cat: "Cages", h: 22, mount: "table", states: ["closed", "open", "locked", "empty"], tags: ["bird cage", "cage", "budgie", "canary", "brass", "pet", "padlock"],
    params: {}, footOf: () => ({ w: 14, d: 14 }), palettes: { "brass": { metal: "#e0aa4a" }, "white wire": { metal: "#ece2cc" }, "black": { metal: "#4a4856" } },
    interact: { label: "Open the cage", states: ["closed", "open"] }, extra: { lockable: { kind: "cage", type: "padlock", at: "door", force: null } } },
  (S, st) => {
    const cy = -7, r = 5.6, z0 = 1.6, z1 = 13;
    S.cyl(0, cy, r + 0.8, 0, z0, "brass", { part: "base", tex: (x, y, z, n) => (n[2] < 0.5 && abs(z - 0.8) < 0.3 ? -0.3 : null) });
    const n = 10, door = (a) => abs(((a + PI * 2.5) % (PI * 2)) - PI) < 0.42;   // (the door: the bars nearest the front)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * PI * 2, x = cos(a) * r, y = cy + sin(a) * r;
      if (door(a) && st !== "closed" && st !== "locked" && st !== "empty") continue;
      S.rod([x, y, z0], [x, y, z1], 0.25, "brass", { part: "w" + i, d: 2 });
      S.rod([x, y, z1], [x * 0.15, cy + (y - cy) * 0.15, z1 + 5], 0.25, "brass", { part: "d" + i, d: 2 });
    }
    S.torus(0, cy, z0 + 0.4, r, 0.3, "z", "brass", { part: "ringB" }); S.torus(0, cy, z1, r, 0.3, "z", "brass", { part: "ringT" }); S.torus(0, cy, 9, r, 0.22, "z", "brass", { part: "ringM" });
    S.torus(0, cy, z1 + 6.4, 1.3, 0.3, "x", "brass", { part: "hook" });
    // the little door (front): swung open on its left side
    if (st === "open") for (let i = 0; i < 3; i++) S.rod([-1.6 - i * 0.2, cy + r - 0.4 + i * 1.3, z0 + 0.4], [-1.6 - i * 0.2, cy + r - 0.4 + i * 1.3, z0 + 6], 0.25, "brass", { part: "dw" + i });
    if (st === "locked") padlock(S, 0, cy + r + 0.6, z0 + 4.6, 0.55, false, "brass", "lk");
    // the budgie on its perch
    S.rod([-r + 0.5, cy, 6.4], [r - 0.5, cy, 6.4], 0.3, "oak", { part: "perch" });
    if (st !== "empty") { S.ell(0.4, cy + 1.4, 8.4, 2, 1.5, 1.7, "prCanary", { part: "bird", tex: (x, y, z, n) => (n[2] < -0.2 ? { m: "paintCream" } : null) }); S.ell(2, cy + 1.4, 10, 1.2, 1.1, 1.1, "prCanary", { part: "head", tex: (x, y, z, n) => (n[0] > 0.6 && z > 9.4 ? "#1d1630" : null) }); S.box(-2.4, -1.2, cy + 1.1, cy + 1.7, 7.4, 8.4, "prCanary", { part: "tail" }); S.box(3, 3.8, cy + 1.2, cy + 1.6, 9.6, 10.1, "mustard", { part: "beak" }); }
  });
  def("pr_cage_animal", { label: "Animal cage (wooden crate, wire sides)", cat: "Cages", h: 20, states: ["closed", "open", "locked", "empty"], tags: ["cage", "crate", "hutch", "rabbit", "fox", "animal", "padlock"],
    params: { w: { def: 30, min: 20, max: 44, step: 2 } }, footOf: (P) => ({ w: P.w, d: 16 }), palettes: { "pine": { wood: "#d4a670" }, "grey": { wood: "#9c928a" }, "red": { wood: "#a24e40" } },
    interact: { label: "Open the cage", states: ["closed", "open"] }, extra: { lockable: { kind: "cage", type: "padlock", at: "door", force: "bend" } } },
  (S, st, C, P) => {
    const hw = P.w / 2, d = 16, h = 17, mesh = (x, y, z, n) => ((floor(x * 1.4) + floor(z * 1.4)) % 2 ? { m: "prWire", a: 0.1 } : "#2a2034");
    for (const sx of [-1, 1]) for (const y of [-d + 1, -1]) S.box(sx * hw - (sx > 0 ? 2 : 0), sx * hw + (sx < 0 ? 2 : 0), y - 1, y + 1, 0, h, "prPlank", { part: "post" + sx + y, grain: "z" });
    S.box(-hw, hw, -d, 0, 0, 1.6, "prPlank", { part: "floor", grain: "x" }); for (const y of [-d, -1.6]) S.box(-hw, hw, y, y + 1.6, h - 1.6, h, "prPlank", { part: "lid" + y, grain: "x" }); S.box(-1, 1, -d, 0, h - 1.6, h, "prPlank", { part: "lidM" });
    for (let i = 1; i < 8; i++) { const x = -hw + i * P.w / 8; if (abs(x) > 1.2) S.rod([x, -d + 1, h - 0.8], [x, -1, h - 0.8], 0.22, "prWire", { part: "lw" + i, d: 2 }); }
    S.box(-hw + 2, hw - 2, -d + 0.2, -d + 0.6, 1.6, h - 1.6, "prWire", { part: "back", tex: mesh });
    for (const sx of [-1, 1]) S.box(sx * hw - 0.4, sx * hw, -d + 2, -2, 1.6, h - 1.6, "prWire", { part: "side" + sx, tex: (x, y, z) => ((floor(y * 1.4) + floor(z * 1.4)) % 2 ? { m: "prWire", a: 0.1 } : "#2a2034") });
    for (let x = -hw + 3.4; x < -1.4; x += 1.8) S.rod([x, -0.4, 1.6], [x, -0.4, h - 1.6], 0.22, "prWire", { part: "fw" + x, d: 2 });   // (the front: wires you can see through)
    S.box(-1, -0.2, -1.6, 0, 1.6, h - 1.6, "prPlank", { part: "mid" });
    // the door (the right half of the front): a framed wire panel on its left hinge; open: swung out
    turnedZ(S, [-0.2, 0, 0], st === "open" ? 1.4 : 0, () => {
      S.box(-0.2, hw - 2, -0.4, 0.6, 1.6, 3, "prPlank", { part: "dB" }); S.box(-0.2, hw - 2, -0.4, 0.6, h - 3, h - 1.6, "prPlank", { part: "dT" }); S.box(hw - 3.4, hw - 2, -0.4, 0.6, 1.6, h - 1.6, "prPlank", { part: "dS" });
      for (let x = 1; x < hw - 3.6; x += 1.8) S.rod([x, 0.1, 3], [x, 0.1, h - 3], 0.22, "prWire", { part: "dw" + x, d: 2 });
    });
    if (st !== "open") { S.box(hw - 3, hw - 2, 0.6, 1.4, h * 0.5 - 0.5, h * 0.5 + 0.5, "prIron", { part: "staple" }); if (st === "locked") padlock(S, hw - 2.5, 1.6, h * 0.5 - 0.4, 0.9); }
    S.box(-hw + 2, hw - 2, -d + 2, -2, 1.6, 2.6, "prStraw", { part: "straw", tex: (x, y) => (K.hash(floor(x * 2), floor(y * 2)) > 0.6 ? 0.2 : -0.1) });
    if (st !== "empty") { S.ell(-hw * 0.45, -d / 2, 5, 3.4, 2.6, 3, "fleece", { part: "bunny" }); S.ell(-hw * 0.45 + 3, -d / 2, 7.4, 1.8, 1.6, 1.7, "fleece", { part: "bhead" }); for (const e of [-0.6, 0.6]) S.ell(-hw * 0.45 + 2.6, -d / 2 + e, 10.2, 0.5, 0.4, 1.8, "fleece", { part: "ear" + e }); }
  });

  // ---------------------------------------------------------------------------------------------- gates
  function gate(S, st, P, iron) {
    const hw = P.w / 2, h = P.h, d = P.w * 2 + 8, cy = -d / 2, hingeL = P.hinge !== "right", sg = hingeL ? 1 : -1, hx = hingeL ? -hw : hw;
    // the posts (oak with caps) / the stone piers (with caps)
    for (const s of [-1, 1]) {
      if (iron) { S.box(s * (hw + 3.4) - 3, s * (hw + 3.4) + 3, cy - 3, cy + 3, 0, h + 4, "prStone", { part: "pier" + s, tex: (x, y, z, n) => (abs(n[2]) < 0.5 && (abs(((z + 40) % 6) - 0.3) < 0.4) ? -0.25 : null) }); S.box(s * (hw + 3.4) - 3.8, s * (hw + 3.4) + 3.8, cy - 3.8, cy + 3.8, h + 4, h + 5.6, "prStone", { part: "cap" + s }); S.ell(s * (hw + 3.4), cy, h + 7, 2.2, 2.2, 1.8, "prStone", { part: "ball" + s }); }
      else { S.box(s * (hw + 1.6) - 1.6, s * (hw + 1.6) + 1.6, cy - 1.6, cy + 1.6, 0, h + 4, "oak", { part: "post" + s, grain: "z" }); S.box(s * (hw + 1.6) - 2.1, s * (hw + 1.6) + 2.1, cy - 2.1, cy + 2.1, h + 4, h + 5, "oak", { part: "cap" + s }); }
    }
    turnedZ(S, [hx, cy, 0], (ANG[st] ?? 0) * sg, () => {
      const x0 = -hw + 0.4, x1 = hw - 0.4;
      if (iron) {
        S.box(x0, x1, cy - 0.6, cy + 0.6, 1.2, 2.6, "prIron", { part: "rB" }); S.box(x0, x1, cy - 0.6, cy + 0.6, h - 6, h - 4.6, "prIron", { part: "rT" });
        S.box(x0, x0 + 1.4, cy - 0.6, cy + 0.6, 1.2, h - 2, "prIron", { part: "sL" }); S.box(x1 - 1.4, x1, cy - 0.6, cy + 0.6, 1.2, h - 2, "prIron", { part: "sR" });
        const n = max(3, round((x1 - x0) / 4));
        for (let i = 1; i < n; i++) { const x = x0 + i * (x1 - x0) / n, bent = st === "bent" && (i === floor(n / 2) || i === floor(n / 2) + 1), bx = x + (i === floor(n / 2) ? -1.6 : 1.6);
          if (bent) { S.rod([x, cy, 2], [bx, cy + 0.5, h * 0.45], 0.5, "prIron", { part: "b" + i + "a" }); S.rod([bx, cy + 0.5, h * 0.45], [x, cy, h - 5], 0.5, "prIron", { part: "b" + i + "b" }); }
          else S.rod([x, cy, 2], [x, cy, h - 1], 0.5, "prIron", { part: "b" + i, d: 2 });
          S.cyl(x, cy, 1, h - 1, h + 1.6, "prIron", { part: "tip" + i, prof: (u) => max(0.05, 1 - u) }); }
        for (const s of [-1, 1]) S.torus(s * hw * 0.4, cy, h - 9, 2.4, 0.4, "y", "prIron", { part: "scroll" + s, d: 2 });
        lockBox(S, hingeL ? x1 - 3 : x0 + 3, cy - 1.4, cy + 1.4, h * 0.46, "prIron", "lock");
      } else {
        const np = max(4, round((x1 - x0) / 3.6));
        for (let i = 0; i < np; i++) { const xa = x0 + i * (x1 - x0) / np + 0.3, xb = x0 + (i + 1) * (x1 - x0) / np - 0.3, top = h - 3 + (i % 2) * 1.2; S.box(xa, xb, cy - 0.5, cy + 0.5, 1.4, top, "paintCream", { part: "pk" + i, grain: "z" }); S.fn([xa, cy - 0.5, top, xb, cy + 0.5, top + 2], (x, y, z) => max(abs(x - (xa + xb) / 2) - (xb - xa) / 2 * (1 - (z - top) / 2), abs(y - cy) - 0.5, top - z, z - top - 2), "paintCream", { part: "pt" + i }); }
        for (const z of [h * 0.22, h * 0.72]) S.box(x0, x1, cy - 1.4, cy - 0.5, z - 1, z + 1, "paintCream", { part: "rail" + z, grain: "x" });
        S.rod([hingeL ? x0 + 1 : x1 - 1, cy - 1, h * 0.22 + 1], [hingeL ? x1 - 1 : x0 + 1, cy - 1, h * 0.72 - 1], 0.6, "paintCream", { part: "brace" });
        for (const z of [h * 0.22, h * 0.72]) S.box(hingeL ? x0 - 0.6 : x1 - 6, hingeL ? x0 + 6 : x1 + 0.6, cy + 0.5, cy + 0.9, z - 0.5, z + 0.5, "prIron", { part: "strap" + z });
        const lx = hingeL ? x1 - 1 : x0 + 1; S.box(lx - 0.5, lx + 0.5, cy + 0.5, cy + 1.2, h * 0.5 - 2, h * 0.5 + 1.4, "prIron", { part: "latch" });
      }
    });
    if (st === "locked") { const px = hingeL ? hw + (iron ? 0.4 : 0.2) : -hw - (iron ? 0.4 : 0.2); if (iron) S.box(min(px, px - sg * 2), max(px, px - sg * 2), cy - 0.5, cy + 0.5, h * 0.46 - 0.6, h * 0.46 + 0.6, "brass", { part: "bolt" }); else padlock(S, px - sg * 0.4, cy + 1.6, h * 0.5 - 1.2, 1); }
  }
  def("pr_gate_yard", { label: "Yard gate (white pickets, a latch and a padlock)", cat: "Gates", h: 36, states: SWING.concat(["locked"]), tags: ["gate", "yard gate", "picket", "garden", "fence", "padlock", "swing"],
    params: { w: { def: 30, min: 20, max: 48, step: 2 }, h: { def: 30, min: 20, max: 44, step: 1 }, hinge: { def: "left", of: ["left", "right"] } },
    footOf: (P) => ({ w: P.w + 8, d: P.w * 2 + 8 }), palettes: { "white": { paint: "#ece2cc" }, "green": { paint: "#6e925e" }, "barn red": { paint: "#a24e40" }, "bare oak": { paint: "#b47c46" } },
    regionMap: Object.assign({}, REG, { paintCream: "paint" }), interact: { label: "Open the gate", states: ["closed", "open"] },
    extra: { lockable: { kind: "gate", type: "padlock", at: "latch", lineAt: "middle" }, swing: { frames: SWING, angles: SWING.map((s) => ANG[s]), wallAt: "middle of the footprint" } } },
  (S, st, C, P) => gate(S, st, P, false));
  def("pr_gate_iron", { label: "Iron gate (spear tops, stone piers)", cat: "Gates", h: 54, states: SWING.concat(["locked", "bent"]), tags: ["gate", "iron gate", "wrought iron", "manor", "graveyard", "castle", "lock", "swing"],
    params: { w: { def: 30, min: 20, max: 48, step: 2 }, h: { def: 44, min: 30, max: 60, step: 1 }, hinge: { def: "left", of: ["left", "right"] } },
    footOf: (P) => ({ w: P.w + 14, d: P.w * 2 + 8 }), palettes: IRON_PAL, interact: { label: "Open the gate", states: ["closed", "open"] },
    extra: { lockable: { kind: "gate", type: "lever", at: "lock", force: "bend", lineAt: "middle" }, swing: { frames: SWING, angles: SWING.map((s) => ANG[s]), wallAt: "middle of the footprint" } } },
  (S, st, C, P) => gate(S, st, P, true));

  // ---------------------------------------------------------------------------------------------- safes and boxes
  // the safe: the body on bun feet, the door (gold pinstripe, the dial, the handle), open: the door swung on its left
  // hinges, shelves and a little money inside; locked: the handle turned down (bolts thrown)
  def("pr_safe", { label: "Iron safe (combination dial)", cat: "Storage/Safes", h: 30, states: OPEN3, tags: ["safe", "strongbox", "combination", "dial", "iron", "money", "bank", "lock"],
    params: { w: { def: 20, min: 14, max: 32, step: 2 } }, footOf: (P) => ({ w: P.w + 2, d: 16 }), palettes: { "green-black": { paint: "#486054" }, "black": { paint: "#3a3036" }, "red": { paint: "#8a3a30" }, "cream": { paint: "#d8ccb0" } },
    interact: { label: "Open the safe", states: ["closed", "open"] },
    extra: { container: { title: "the safe", slots: 12, cols: 6, quest: false }, lockable: { kind: "container", type: "combination", at: "dial" }, lock: { type: "combination", types: ["combination", "lever"], key: null, pick: "unpickable", combo: true } } },
  (S, st, C, P) => {
    const hw = P.w / 2, d = 15, z0 = 2, h = P.w * 1.25, open = st === "open";
    for (const sx of [-1, 1]) for (const y of [-d + 2, -2]) S.ell(sx * (hw - 2), y, 1, 1.6, 1.6, 1.2, "prIron", { part: "foot" + sx + y });
    const cav = Box(-hw + 2.4, hw - 2.4, -d + 2, 1, z0 + 2.4, z0 + h - 2.4);
    S.box(-hw, hw, -d, -1.6, z0, z0 + h, "prSafe", { part: "body", r: 0.8, cut: open ? [cav] : null, tex: (x, y, z, n) => (open && cav.g(x, y, z, 0) < 0.6 ? { m: "prDark" } : n[2] > 0.5 && (abs(abs(x) - hw + 1.6) < 0.3 || abs(abs(y + d / 2) - d / 2 + 1.6) < 0.3) ? { m: "prGold" } : null) });
    if (open) { S.box(-hw + 2.4, hw - 2.4, -d + 2, -1.6, z0 + h * 0.55, z0 + h * 0.55 + 0.8, "prSafe", { part: "shelf" }); for (let i = 0; i < 4; i++) S.cyl(-hw + 4 + i * 2.2, -6, 0.9, z0 + 2.4, z0 + 2.9 + (i % 2) * 0.5, "prGold", { part: "coin" + i }); S.box(2, hw - 3, -9, -3, z0 + h * 0.55 + 0.8, z0 + h * 0.55 + 2.4, "paper", { part: "notes" }); }
    // the door, hinged at its left front edge
    turnedZ(S, [-hw, -1.6, 0], open ? -1.75 : 0, () => {
      S.box(-hw + 0.3, hw - 0.3, -1.6, 0, z0 + 0.3, z0 + h - 0.3, "prSafe", { part: "door", r: 0.4, tex: (x, y, z, n) => (n[1] > 0.5 && (abs(abs(x) - hw + 2.2) < 0.28 && abs(z - z0 - h / 2) < h / 2 - 2.2 || abs(abs(z - z0 - h / 2) - h / 2 + 2.2) < 0.28 && abs(x) < hw - 2.2) ? { m: "prGold" } : n[1] > 0.5 && abs(z - z0 - h + 4.6) < 1.2 && abs(x) < hw * 0.55 && floor((x + 40) * 1.2) % 3 === 0 ? { m: "prGold", a: 0.1 } : null) });
      const dz = z0 + h * 0.56;
      S.cylY(0, dz, 2.6, 0, 0.8, "prIron", { part: "dial", tex: (x, y, z, n) => (n[1] > 0.5 ? (hypot(x, z - dz) > 1.9 && floor(atan2(z - dz, x) * 6) % 2 ? { m: "prGold" } : abs(x) < 0.3 && z > dz ? "#1d1630" : null) : null) });
      S.cylY(0, dz, 1.2, 0.8, 1.6, "prIron", { part: "knob" });
      const hz = z0 + h * 0.3, down = st === "locked";
      S.cylY(0, hz, 0.9, 0, 0.9, "brass", { part: "hub" });
      for (const a of down ? [PI * 0.5, PI * 1.17, PI * 1.83] : [PI * 0.25, PI * 0.92, PI * 1.58]) S.rod([0, 1.1, hz], [cos(a) * 3.2, 1.1, hz + sin(a) * 3.2], 0.4, "brass", { part: "spoke" + a });
    });
  });
  // the letter box: cast iron on the wall, a lid with a slot hinged at the bottom (open: dropped forward), a little lock
  def("pr_mailbox", { label: "Letter box (cast iron, wall)", cat: "Storage/Boxes", h: 16, states: OPEN3, wall: true, tags: ["mailbox", "letter box", "post", "letters", "lock", "porch"],
    params: { w: { def: 10, min: 8, max: 14, step: 1 } }, footOf: (P) => ({ w: P.w, d: 5 }), palettes: { "post red": { paint: "#b84e3c" }, "black": { paint: "#3a3036" }, "green": { paint: "#4e6a58" } },
    interact: { label: "Open the letter box", states: ["closed", "open"] },
    extra: { container: { title: "the letter box", slots: 4, cols: 4, quest: false }, lockable: { kind: "container", type: "box", at: "front" }, lock: { type: "box", types: ["box", "warded"], key: "box" } } },
  (S, st, C, P) => {
    const hw = P.w / 2, z0 = 26, h = 13, open = st === "open";
    S.box(-hw, hw, -5, -1.2, z0, z0 + h, "prMail", { part: "box", r: 0.4, cut: open ? [Box(-hw + 0.8, hw - 0.8, -4.2, 1, z0 + 0.8, z0 + h - 2.4)] : null, tex: (x, y, z, n) => (open && y > -4.4 && abs(x) < hw - 0.8 && z < z0 + h - 2.4 ? { m: "prDark" } : null) });
    S.box(-hw - 0.4, hw + 0.4, -5, -0.6, z0 + h, z0 + h + 1.2, "prMail", { part: "roof", r: 0.3 });
    turnedAx(S, "x", [0, -1.2, z0], open ? 1.35 : 0, () => {
      S.box(-hw + 0.3, hw - 0.3, -1.2, 0, z0 + 0.3, z0 + h - 0.6, "prMail", { part: "lid", tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - z0 - h + 3) < 0.5 && abs(x) < hw - 2 ? "#1d1630" : n[1] > 0.5 && abs(z - z0 - h * 0.45) < 1.4 && abs(x) < hw - 1.8 && floor((x + 40) * 1.5) % 2 ? { m: "prGold", a: -0.1 } : null) });
      S.box(-0.9, 0.9, 0, 0.5, z0 + 1.4, z0 + 3.2, st === "locked" ? "brass" : "prIron", { part: "lock", tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 0.25 && z < z0 + 2.6 ? "#1d1630" : null) });
    });
    if (open) S.box(-hw + 1.4, hw - 1.4, -3.6, -2.4, z0 + 1, z0 + 6, "paper", { part: "letter", r: 0.2 });
  });
  // the tool shed: plank walls, a pitched roof, a door on the front (a Z brace, strap hinges), a hasp and padlock;
  // open: the door swung out, the tools inside
  def("pr_shed", { label: "Tool shed (padlocked)", cat: "Storage/Sheds", h: 46, states: OPEN3, tags: ["shed", "tool shed", "garden", "padlock", "hasp", "tools", "yard"],
    params: { w: { def: 36, min: 28, max: 48, step: 2 } }, footOf: (P) => ({ w: P.w + 2, d: 28 }), palettes: { "weathered": { wood: "#a8865e" }, "barn red": { wood: "#a24e40" }, "green": { wood: "#6e925e" } },
    interact: { label: "Open the shed", states: ["closed", "open"] },
    extra: { container: { title: "the tool shed", slots: 16, cols: 8, quest: false }, lockable: { kind: "container", type: "hasp", at: "hasp" }, lock: { type: "hasp", types: ["hasp", "padlock"], key: "box" } } },
  (S, st, C, P) => {
    const hw = P.w / 2, d = 26, hw2 = 34, ridge = 44, open = st === "open", dw = 7, dz = 32;
    const planks = (x, y, z, n) => (abs(n[1]) > 0.5 && ((x + 60) % 4) < 0.4 ? -0.3 : abs(n[0]) > 0.5 && ((y + 60) % 4) < 0.4 ? -0.3 : null);
    const door = Box(-dw, dw, -3, 1, 0.5, dz);
    S.box(-hw, hw, -d, 0, 0, hw2, "prPlank", { part: "walls", grain: "z", cut: open ? [door] : null, tex: (x, y, z, n) => (open && door.g(x, y, z, 0) < 0.6 ? { m: "prDark" } : planks(x, y, z, n)) });
    S.fn([-hw - 2, -d - 2, hw2 - 0.5, hw + 2, 2, ridge + 1], (x, y, z) => { const t = hw2 + (ridge - hw2) * (1 - abs(x) / (hw + 2)); return max(z - t, t - 2.2 - z, abs(y + d / 2) - d / 2 - 2, abs(x) - hw - 2); }, "prRust", { part: "roof", tex: (x) => (floor((x + 60) / 3) % 2 ? -0.12 : 0.06) });
    if (open) { S.rod([-3, -6, 0.5], [-1, -5, 28], 0.5, "oak", { part: "rake" }); S.box(-4, 1.6, -5.6, -4.4, 26, 28, "prIron", { part: "rakeH" }); S.rod([3, -7, 6], [4, -5, 27], 0.5, "oak", { part: "spade" }); S.box(2, 5, -7.4, -6.4, 0.5, 7, "prIron", { part: "spadeB" }); }
    turnedZ(S, [-dw, 0, 0], open ? 1.5 : 0, () => {
      S.box(-dw, dw, -0.2, 1.2, 0.6, dz, "prPlank", { part: "door", grain: "z", tex: (x, y, z, n) => (abs(n[1]) > 0.5 && ((x + 60) % 3.5) < 0.4 ? -0.3 : null) });
      for (const z of [5, dz - 5]) S.box(-dw + 0.6, dw - 0.6, 1.2, 2, z - 1.2, z + 1.2, "prPlank", { part: "ledge" + z, grain: "x" });
      S.rod([-dw + 1.4, 1.6, 6.2], [dw - 1.4, 1.6, dz - 6.2], 0.7, "prPlank", { part: "brace" });
      for (const z of [5, dz - 5]) S.box(-dw - 0.4, -dw + 6, 2, 2.4, z - 0.5, z + 0.5, "prIron", { part: "strap" + z });
      S.box(dw - 3.6, dw - 1.6, 2, 2.6, dz * 0.5 - 0.6, dz * 0.5 + 3, "prIron", { part: "hasp" });
    });
    if (!open) { S.box(dw + 0.2, dw + 1.4, 0, 1, dz * 0.5 + 0.4, dz * 0.5 + 1.4, "prIron", { part: "staple" }); if (st === "locked") padlock(S, dw + 0.8, 1.6, dz * 0.5 + 0.6, 1.3); }
  });

  V.LibPrison = { names: () => K.LIBS[L].slice(), SWING, ANG };
  if (root.document) F.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
