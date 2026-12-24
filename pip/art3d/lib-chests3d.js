// Asset wave W3, family 3: CHESTS AND LOCKABLE BOXES, as ONE family (tools/map-editor/CATALOGUE.md B.0 "Chests and lockable
// boxes (one big family)", C.4 containers; PLAN §9.8 containers, §9.10 locks, keys and lockpicking), and THE KEY FAMILY.
// One chest build with parameters — the size, the lid (flat / domed / camelback), bands (iron, brass, leather, oak slats),
// corner caps, feet (bun, bracket, plinth), handles (rope beckets, iron drop handles, leather), the lock (a hasp for a
// padlock, a warded escutcheon, a brass lever lock plate, a padlock, a small box lock, a combination dial) — and its types as
// pieces with their own defaults: the blanket chest, cedar chest, sea trunk (tapered, rope beckets), flat-top steamer trunk
// (canvas, oak slats, brass corners), camelback trunk (embossed tin), strongbox, document box (japanned tin), toy chest,
// tool chest (a till of tools), treasure chest, and the small ones (the locks pass): small chest, lockbox, coffer, jewellery
// box. States: closed, opening (2 frames), open (what's inside: quilts, linens,
// a rope and spyglass, clothes, coins and papers, deeds, toys, tools, gold), locked (the padlock snapped shut through the
// hasp, or the keyhole's cover dropped); meta.anim opening / closing (one-shots), meta.sound.
// THE CONTAINER META (plugs into shared/village-building-run.js and storage.js as the editor writes it): meta.container
// { title, slots, cols, quest } — the defaults for an instance's `container` — and meta.lock { type, types, key (the key
// kind it takes), pick: { difficulty 1–10 } | "unpickable", combo, sound } for its `lock`; Village.LibChests.containerFor(
// name, params, { id, locked, keyItems }) builds the whole { id, title, slots, cols, quest, lock } block (PLAN §9.8 / §9.10).
// THE KEYS: key_skeleton, a key whose look comes from a seed (the map editor's Generate key: tools/map-editor/src/panels/
// keys.js keyLook(seed) — the same generator, so the lock panel's little key and the key in the world match): bow shape
// (round, oval, trefoil, heart, square, clover, ring), the shaft (plain, twisted, collared, hollow), the bit (its steps)
// and the metal (iron, black iron, brass, silver, copper); params seed or each part by hand; size skeleton / box / door.
// key_ring: a ring of keys from one seed. Village.Keys = { look(seed), BOWS, METALS, SHAFTS, params(look) }.
// 8 rotations, free scale, recolour by region with presets, both styles (art2d/lib-chests2d.js). Scale (house-interior.md
// §2): Pip's chest is 26 × 14 and knee-high to him; period (§14): pine, cedar, oak, canvas, japanned and embossed tin, iron
// strapping, brass, rope beckets.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, F = V.FamKit, K = V.LibKit, FH = V.FurnHome;
  if (!F || !K) { console.warn("lib-chests3d: needs art3d/lib-famkit3d.js"); return; }
  const { sin, cos, abs, sqrt, floor, round, min, max, PI, hypot, atan2 } = Math, { Box, Cyl, Fn, Rod, Torus, Ell } = K.shapes, L = "chests", TAU = PI * 2;

  // ---- the key metals (the map editor's METALS, as ramps) and chest materials
  const KM = { keyIron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"], keyBlackIron: ["#6e6c7c", "#4c4a58", "#34323e", "#211f2a"], keyBrass: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"], keySilver: ["#f4f4f8", "#c8cad6", "#9a9caa", "#6a6c7a"], keyCopper: ["#f0a878", "#c07040", "#8a4a2a", "#5a2e1a"] };
  Object.assign(K.PAL, KM, { tinEmboss: ["#e8eef2", "#bcc6d0", "#8c98a6", "#5c6674"], lining: ["#f6e6d2", "#e2c8ac", "#bea084", "#8c705a"], coin: ["#fff2a0", "#f6cc48", "#c89a2c", "#86601a"], jewelRed: ["#ff9aa6", "#e0324a", "#a01c34", "#600e22"], jewelGreen: ["#a6f0b8", "#3cbc68", "#22844a", "#10502c"], rope: ["#f4dca6", "#d8b47a", "#ae8a52", "#7a5e34"] });
  for (const [k, r] of Object.entries(K.PAL)) if (!FH.PAL3[k]) FH.PAL3[k] = r;
  const METAL_KEYS = { iron: "keyIron", blackIron: "keyBlackIron", brass: "keyBrass", silver: "keySilver", copper: "keyCopper" };
  const BOWS = ["round", "oval", "trefoil", "heart", "square", "clover", "ring"], METALS = Object.keys(METAL_KEYS), SHAFTS = ["plain", "twisted", "collared", "hollow"];
  // the map editor's keyLook(seed) (tools/map-editor/src/panels/keys.js), the same numbers; + the shaft from the next draw
  function look(seed) {
    let s = (abs(parseInt(String(seed).split("").reduce((a, c) => a + c.charCodeAt(0) * 31, 7), 10)) % 9973) + 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const o = { bow: BOWS[floor(r() * BOWS.length)], bit: Array.from({ length: 3 + floor(r() * 2) }, () => 1 + floor(r() * 3)), metal: METALS[floor(r() * 4)], len: 10 + floor(r() * 6) };
    o.shaft = SHAFTS[floor(r() * SHAFTS.length)];
    return o;
  }
  const params = (lk) => ({ bow: lk.bow, bit: lk.bit.join("-"), metal: lk.metal, len: lk.len, shaft: lk.shaft || "plain" });
  V.Keys = { look, BOWS, METALS, SHAFTS, params, ramps: KM };

  // ---- the lock types: what each looks like, the key it takes, how hard it is to pick (PLAN §9.10)
  const LOCKS = {
    none: { key: null, pick: null, label: "no lock" },
    hasp: { key: "padlock", pick: { difficulty: 3 }, label: "a hasp and padlock" },
    warded: { key: "skeleton", pick: { difficulty: 2 }, label: "a warded lock (skeleton key)" },
    lever: { key: "skeleton", pick: { difficulty: 5 }, label: "a brass lever lock" },
    padlock: { key: "padlock", pick: { difficulty: 6 }, label: "a heavy padlock" },
    box: { key: "box", pick: { difficulty: 1 }, label: "a little box lock" },
    combination: { key: null, pick: "unpickable", combo: true, label: "a combination dial" },
  };
  const SOUND = { open: "creak", close: "thud", latch: "latch", locked: "rattle", unlock: "click" };
  const OPEN = ["closed", "opening1", "opening2", "open", "locked"];
  const ANIM = { opening: { frames: ["closed", "opening1", "opening2", "open"], fps: 8, loop: false, then: "open" }, closing: { frames: ["open", "opening2", "opening1", "closed"], fps: 8, loop: false, then: "closed" } };
  const ANG = { closed: 0, locked: 0, opening1: 0.55, opening2: 1.15, open: 1.85 };
  const REG = { pine: "wood", oak: "wood", cedar: "wood", walnut: "wood", paintBarn: "paint", paintMilk: "paint", paintYellow: "paint", paintGreen: "paint", japanBlack: "paint", canvas: "fabric", tinEmboss: "paint",
    iron: "metal", brass: "metal2", leather: "fabric2", leatherDk: "fabric2", rope: "fabric2", lining: "fabric", linen: "contents", coin: "contents", jewelRed: "contents", jewelGreen: "contents", paper: "contents", velvet: "fabric3" };
  const PARAMS = (d) => ({
    w: { def: d.w, min: d.wmin ?? round(d.w * 0.6), max: d.wmax ?? round(d.w * 1.6), step: 2 },
    lid: { def: d.lid || "flat", of: ["flat", "domed", "camel"] }, bands: { def: d.bands || "none", of: ["none", "iron", "brass", "leather", "slats"] },
    corners: { def: d.corners || "none", of: ["none", "iron", "brass"] }, feet: { def: d.feet || "none", of: ["none", "bun", "bracket", "plinth"] },
    handles: { def: d.handles || "none", of: ["none", "rope", "iron", "leather"] }, lock: { def: d.lock || "none", of: Object.keys(LOCKS) },
  });

  // ---- the build
  function chest(S, st, C, P, T) {
    const hw = P.w / 2, d = T.d, ft = P.feet === "none" ? 0 : P.feet === "plinth" ? 1.6 : 2.2, top = ft + T.h, body = T.mat, open = ANG[st] || 0;
    const metal = (k) => (k === "brass" ? "brass" : "iron"), taper = T.taper || 0;
    const tp = (z) => 1 - taper * F.clamp((z - ft) / T.h, 0, 1);     // (the sea trunk narrows toward the lid)
    const front = (n) => n[1] > 0.5, top_ = (n) => n[2] > 0.55;
    // the box (hollow when the lid is up)
    const inner = Fn([-hw + 1.1, -d + 1.1, ft + 1.2, hw - 1.1, -1.1, top + 4], (x, y, z) => max(abs(x) - (hw - 1.1) * tp(z), abs(y + d / 2) - (d / 2 - 1.1) * tp(z), ft + 1.2 - z));
    const shell = Fn([-hw, -d, ft, hw, 0, top], (x, y, z, k) => max(abs(x) - hw * tp(z), abs(y + d / 2) - (d / 2) * tp(z), ft - z, z - top));
    const bandAt = (x) => P.bands !== "none" && P.bands !== "leather" && [-hw * 0.55, hw * 0.55].some((b) => abs(x - b) < (P.bands === "slats" ? 1.1 : 0.8));
    S.add(shell, body, { part: "box", grain: T.grain ?? "x", cut: open ? [inner] : null, tex: (x, y, z, n) => {
      if (open && inner.g(x, y, z, 0) < 0.9) return { m: T.lining || "lining" };
      if (P.bands === "slats" && (abs(z - ft - 0.9) < 0.9 || abs(z - top + 0.9) < 0.9)) return { m: "oak", a: 0.05 };
      if (bandAt(x)) return P.bands === "slats" ? { m: "oak" } : { m: metal(P.bands), a: abs(x - Math.sign(x) * hw * 0.55) > 0.4 ? -0.1 : 0.1 };
      if (P.corners !== "none" && (hw * tp(z) - abs(x) < 2.2) && (z - ft < 2.2 || top - z < 2.2)) return { m: metal(P.corners), a: 0.05 };
      if (T.tex) return T.tex(x, y, z, n);
      return null; } });
    if (P.bands === "leather") for (const b of [-hw * 0.55, hw * 0.55]) S.box(b - 1, b + 1, -d - 0.35, 0.35, ft + 1, top - 0.4, "leather", { part: "strap" + b, tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - top + 3) < 1.2 ? { m: "brass" } : null) });
    // feet
    if (P.feet === "bun") for (const sx of [-1, 1]) for (const y of [-d + 2, -2]) S.ell(sx * (hw - 2), y, 1.2, 1.9, 1.9, 1.4, T.footMat || body, { part: "foot" + sx + y });
    else if (P.feet === "bracket") for (const sx of [-1, 1]) S.fn([sx * hw - (sx > 0 ? 5 : 0), -d, 0, sx * hw + (sx < 0 ? 5 : 0), 0.4, ft + 0.2], (x, y, z) => max(Box(sx > 0 ? hw - 5 : -hw, sx > 0 ? hw : -hw + 5, -d, 0.4, 0, ft + 0.2).g(x, y, z, 0), (z < ft * 0.7 ? -(abs(x - sx * hw) - 3.4 + z * 0.8) : -9)), T.footMat || body, { part: "bracket" + sx, grain: "x" });
    else if (P.feet === "plinth") S.box(-hw - 0.5, hw + 0.5, -d - 0.5, 0.5, 0, ft, T.footMat || body, { part: "plinth", grain: "x", tex: (x, y, z, n) => (n[1] > 0.5 && z > ft - 0.6 ? 0.2 : null) });
    // the lid (hinged at the back top edge): flat, domed or camelback
    const lw = hw * tp(top) + 0.4, ld = (d / 2) * tp(top) + 0.4, lcy = -d / 2;
    const domeH = P.lid === "flat" ? 1.6 : P.lid === "domed" ? min(d * 0.42, 6) : min(d * 0.5, 7.5);
    const lidShape = P.lid === "flat" ? Box(-lw, lw, lcy - ld, lcy + ld, top, top + 1.6, 0.2)
      : Fn([-lw, lcy - ld, top, lw, lcy + ld, top + domeH + 2.2], (x, y, z) => {
        const hz = P.lid === "camel" ? domeH * (0.7 + 0.3 * cos(F.clamp(x / lw, -1, 1) * PI / 2)) + (abs(x) < lw * 0.35 ? 1.2 * cos(x / lw / 0.35 * PI / 2) : 0) : domeH;
        const e = hypot((y - lcy) / ld, (z - top) / hz) - 1; return max(e * min(ld, hz), abs(x) - lw, top - z);
      });
    const lidT = (sh) => (open ? S.turned(sh, "x", [0, lcy - ld, top], open) : sh);
    S.add(lidT(lidShape), T.lidMat || body, { part: "lid", grain: "x", tex: (x, y, z, n) => {
      if (P.bands === "slats" && abs(z - top - 0.4) < 0.6) return { m: "oak" };
      if (bandAt(x)) return P.bands === "slats" ? { m: "oak" } : { m: metal(P.bands), a: 0.1 };
      if (P.bands === "leather" && [-hw * 0.55, hw * 0.55].some((b) => abs(x - b) < 1)) return { m: "leather" };
      if (P.corners !== "none" && lw - abs(x) < 2.2) return { m: metal(P.corners) };
      if (open && z < top + 0.9 && n[2] < -0.5) return { m: T.lining || "lining" };
      return T.lidTex ? T.lidTex(x, y, z, n) : null; } });
    // handles (on the ends)
    for (const sx of [-1, 1]) {
      const hx = sx * (hw * tp(ft + T.h * 0.7) + 0.2), hz = ft + T.h * 0.66;
      if (P.handles === "rope") { S.box(hx - (sx > 0 ? 0 : 1.2), hx + (sx > 0 ? 1.2 : 0), -d / 2 - 3.4, -d / 2 + 3.4, hz - 0.8, hz + 0.8, "oak", { part: "cleat" + sx }); S.torus(hx + sx * 1.2, -d / 2, hz - 1.6, 2.6, 0.55, "x", "rope", { R2: 2.2, part: "becket" + sx, clip: [Box(-99, 99, -d, 0, hz - 6, hz - 1)], tex: (x, y, z) => (floor(y * 2 + z * 2) % 2 ? -0.2 : 0.05) }); }
      else if (P.handles === "iron") { S.box(hx - 0.4, hx + 0.4, -d / 2 - 1.4, -d / 2 + 1.4, hz - 0.5, hz + 0.9, "iron", { part: "hp" + sx, d: 2 }); S.torus(hx + sx * 0.6, -d / 2, hz - 1.2, 1.8, 0.4, "x", "iron", { R2: 1.4, part: "hring" + sx, clip: [Box(-99, 99, -d, 0, hz - 5, hz - 1.1)] }); }
      else if (P.handles === "leather") S.box(hx - (sx > 0 ? 0 : 0.6), hx + (sx > 0 ? 0.6 : 0), -d / 2 - 2.6, -d / 2 + 2.6, hz - 0.6, hz + 0.6, "leather", { part: "hl" + sx, tex: (x, y) => (abs(abs(y + d / 2) - 2.2) < 0.4 ? { m: "brass" } : null) });
    }
    // the lock on the front, under the lid's seam
    const lk = P.lock, lz = top - 1.6, locked = st === "locked";
    if (lk === "warded" || lk === "box" || lk === "lever") {
      const r = lk === "box" ? 1.1 : lk === "lever" ? 1.6 : 1.7, m = lk === "warded" ? "iron" : "brass";
      if (lk === "lever") S.box(-2.2, 2.2, -0.3, 0.7, lz - 2.8, lz + 0.8, m, { part: "lock", tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 0.4 && z > lz - 1.4 && z < lz - 0.2 ? (locked ? { m } : "#1d1630") : null) });
      else S.cylY(0, lz - 0.8, r, -0.3, 0.75, m, { part: "lock", tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 0.35 && z < lz - 0.2 && z > lz - 1.4 ? (locked ? { m, a: -0.2 } : "#1d1630") : null) });
    }
    if (lk === "hasp" || lk === "padlock") {
      // the hasp hangs from the lid onto a staple; the padlock through it (shut when locked, hanging open otherwise)
      if (!open) S.box(-1.2, 1.2, 0, 0.8, lz - 2.6, top + 0.8, "iron", { part: "hasp" });
      S.box(-0.5, 0.5, -0.1, 0.9, lz - 2, lz - 1.2, "iron", { part: "staple", d: 2 });
      const big = lk === "padlock" ? 1.5 : 1.25;
      if (locked || !open) { const pz = lz - 4.2 * big; S.box(-1.4 * big, 1.4 * big, 0.4, 1.4, pz - 1.6 * big, pz + 0.4, lk === "padlock" ? "iron" : "brass", { part: "padlock", r: 0.4, tex: (x, y, z, n) => (n[1] > 0.5 && abs(x) < 0.3 && z < pz - 0.3 && z > pz - 1.1 ? "#1d1630" : null) }); S.torus(0, 0.9, pz + 0.6 + (locked ? 0 : 0.8), 0.9 * big, 0.3, "y", "iron", { part: "shackle", d: 2, clip: [Box(-3, 3, -1, 3, pz + 0.4, pz + 6)] }); }
    }
    if (lk === "combination") { S.cylY(0, lz - 2.4, 1.9, -0.2, 0.6, "nickel", { part: "dial", tex: (x, y, z, n) => (n[1] > 0.5 ? (hypot(x, z - lz + 2.4) > 1.4 && floor(atan2(z - lz + 2.4, x) * 4) % 2 ? -0.3 : abs(x) < 0.3 && z > lz - 2.4 ? "#1d1630" : null) : null) }); S.box(2.6, 4.2, -0.2, 0.5, lz - 3.4, lz - 1.4, "brass", { part: "handle" }); }
    // what's inside (open, or nearly)
    if (open >= 1) T.inside && T.inside(S, hw - 1.6, d, ft + 1.2, top, P);
    return { top, ft };
  }
  const def = (name, label, T, meta) => {
    const lockDef = (P) => Object.assign({ type: P.lock }, LOCKS[P.lock]);
    F.def(L, name, Object.assign({ label, cat: "Storage/Chests", set: "chests", h: T.h + 4, states: OPEN, anim: ANIM, interact: { label: T.verb || "Open the chest" }, mount: T.mount || "floor", against: T.against || "free",
      params: PARAMS(T), footOf: (P) => ({ w: P.w + (P.handles === "rope" ? 3 : P.handles === "iron" ? 1.6 : 0) + (P.feet === "plinth" ? 1 : 0), d: T.d + (P.feet === "plinth" ? 1 : 0) }), surfaceOf: (P) => (P.feet === "none" ? 0 : P.feet === "plinth" ? 1.6 : 2.2) + T.h + (T.lid === "flat" || !T.lid ? 1.6 : 0),
      regionMap: Object.assign({}, REG, T.regionMap || {}), palettes: T.palettes, tags: ["chest", "trunk", "box", "container", "lock"].concat(T.tags || []),
      extra: { container: { title: T.title || label, slots: T.slots, cols: T.cols || min(10, T.slots), quest: Boolean(T.quest) }, lock: { type: T.lock || "none", types: Object.keys(LOCKS), key: (LOCKS[T.lock || "none"] || {}).key, pick: (LOCKS[T.lock || "none"] || {}).pick, combo: Boolean((LOCKS[T.lock || "none"] || {}).combo), difficulty: (LOCKS[T.lock || "none"] || {}).pick?.difficulty ?? null, sound: SOUND, byType: LOCKS }, sound: SOUND, presetOf: T.presetOf || null } }, meta || {}),
      (S, st, C, P) => chest(S, st, C, P, T));
  };

  // ---- what's inside each kind
  const quilts = (S, hw, d, z0, top) => { const cols = ["madder", "indigo", "mustard"]; for (let i = 0; i < 3; i++) S.box(-hw + 0.5, hw - 0.5, -d + 1.8, -1.8, z0 + i * 2, z0 + i * 2 + 1.9, cols[i], { part: "q" + i, r: 0.6, flat: true, tex: (x, y, z, n) => (n[2] > 0.5 ? ((floor((x + 40) / 2.5) + floor((y + 40) / 2.5)) % 2 ? { m: cols[(i + 1) % 3] } : null) : null) }); };
  const linens = (S, hw, d, z0) => { for (let i = 0; i < 3; i++) S.box(-hw + 1 + i * (hw * 2 - 2) / 3, -hw + (i + 1) * (hw * 2 - 2) / 3, -d + 2, -2, z0, z0 + 4 + (i % 2), "linen", { part: "ln" + i, r: 0.5, flat: true, tex: (x, y, z) => (abs(z - z0 - 2.4) < 0.5 ? { m: "rose" } : null) }); };
  const seaThings = (S, hw, d, z0) => { S.torus(-hw / 2, -d / 2, z0 + 1.2, 3, 0.9, "z", "rope", { part: "coil", tex: (x, y) => (floor(atan2(y + d / 2, x + hw / 2) * 5) % 2 ? -0.15 : 0.05) }); S.torus(-hw / 2, -d / 2, z0 + 2.6, 2.2, 0.8, "z", "rope", { part: "coil" }); S.cylX(-d / 2 + 1, z0 + 1.5, 1.1, hw / 4 - 4, hw / 4 + 5, "brass", { part: "glass", prof: (t) => 0.75 + 0.25 * t }); S.cyl(hw - 4, -d / 2 - 1.5, 1.8, z0, z0 + 1.2, "walnut", { part: "compass", tex: (x, y, z, n) => (n[2] > 0.5 ? { m: "dial" } : null) }); };
  const clothes = (S, hw, d, z0) => { S.box(-hw + 0.5, hw - 0.5, -d + 1.2, -1.2, z0 + 4, z0 + 5, "lining", { part: "tray" }); S.box(-hw + 2, -1, -d + 2.4, -2.4, z0 + 5, z0 + 6.6, "navy", { part: "coat", r: 0.6 }); S.box(1, hw - 2, -d + 2.4, -2.4, z0 + 5, z0 + 6.2, "calico", { part: "dress", r: 0.6 }); S.ell(hw / 2, -d / 2, z0 + 7, 2.8, 2.2, 1.1, "straw", { part: "hat" }); };
  const coins = (S, hw, d, z0) => { for (let i = 0; i < 9; i++) S.cyl(-hw + 2 + (i % 3) * (hw - 1), -d + 2.5 + floor(i / 3) * 2.2, 1, z0, z0 + 0.5 + (i % 2) * 0.5, "coin", { part: "c" + i }); S.box(-hw + 1, 0, -d + 1.5, -1.5, z0 + 1, z0 + 1.4, "paper", { part: "papers" }); };
  const deeds = (S, hw, d, z0) => { for (let i = 0; i < 3; i++) S.add(S.turned(Box(-hw + 0.8, hw - 0.8, -d + 1.2, -1.2, z0 + i * 0.6, z0 + i * 0.6 + 0.5), "z", [0, -d / 2, 0], (i - 1) * 0.08), i === 1 ? "parchment" : "paper", { part: "deed" + i }); S.cylX(-d / 2, z0 + 2.4, 0.7, -hw + 2, hw - 2, "paper", { part: "roll", tex: (x) => (abs(x) < 0.6 ? { m: "red" } : null) }); };
  const toys = (S, hw, d, z0) => { S.ell(-hw / 2, -d / 2, z0 + 2.2, 2.2, 2.2, 2.2, "red", { part: "ball", tex: (x, y, z) => (abs(z - z0 - 2.2) < 0.5 ? { m: "paintCream" } : null) }); for (let i = 0; i < 3; i++) S.box(1 + i * 2.6, 3.4 + i * 2.6, -d / 2 - 1, -d / 2 + 1.4, z0, z0 + 2.4, ["paintBlue", "paintYellow", "paintGreen"][i], { part: "blk" + i }); S.ell(hw - 3, -d + 3, z0 + 3, 1.5, 1.2, 2.6, "linen", { part: "doll" }); S.ell(hw - 3, -d + 3, z0 + 6, 1.2, 1.2, 1.2, "skin", { part: "doll" }); };
  const tools = (S, hw, d, z0, top) => { const tz = top - 3; S.box(-hw + 0.4, hw - 0.4, -d + 1.2, -1.2, tz, tz + 0.6, "pine", { part: "till" }); S.box(-hw + 2, hw * 0.3, -d + 2, -d + 5, tz + 0.6, tz + 1.2, "steel", { part: "saw", tex: (x) => (floor(x * 2) % 2 ? -0.2 : null) }); S.box(hw * 0.3, hw * 0.3 + 3, -d + 2, -d + 5, tz + 0.6, tz + 2, "walnut", { part: "sawh" }); S.rod([-hw + 3, -3, tz + 1.2], [hw / 2, -3, tz + 1.2], 0.6, "oak", { part: "hammer" }); S.box(hw / 2, hw / 2 + 1.4, -4.6, -1.4, tz + 0.6, tz + 2, "iron", { part: "hammer" }); S.box(hw - 6, hw - 1.4, -d / 2 - 1, -d / 2 + 1.6, tz + 0.6, tz + 2.6, "maple", { part: "plane" }); };
  const treasure = (S, hw, d, z0, top) => { S.fn([-hw + 0.6, -d + 1.2, z0, hw - 0.6, -1.2, top + 2.5], (x, y, z) => max(abs(x) - hw + 0.8, abs(y + d / 2) - d / 2 + 1.4, z0 - z, z - (top - 1 + 3 * (1 - (x / hw) ** 2) * (1 - ((y + d / 2) / (d / 2)) ** 2))), "coin", { part: "gold", tex: (x, y) => { const h = K.hash(floor(x * 1.2), floor(y * 1.2)); return h > 0.93 ? { m: "jewelRed" } : h > 0.88 ? { m: "jewelGreen" } : h > 0.6 ? 0.25 : -0.05; } }); };
  Object.assign(K.PAL, { parchment: ["#fbecc8", "#ead2a0", "#c8ac74", "#94784a"], dial: K.PAL.dial || ["#fffbf0", "#f6efdc", "#ddd2b6", "#ada084"], straw: K.PAL.straw || ["#fbe8a6", "#e8cc78", "#c4a454", "#8e7638"] });
  for (const k of ["parchment", "dial", "straw"]) if (!FH.PAL3[k]) FH.PAL3[k] = K.PAL[k];

  // ---- the types (each a preset of the one family: change any part with params)
  def("cx_blanket", "Blanket chest (barn-red, bracket feet)", { w: 34, d: 15, h: 14, mat: "paintBarn", grain: "x", feet: "bracket", handles: "iron", lock: "warded", slots: 24, cols: 8, inside: quilts, tags: ["blanket chest", "quilts", "bedroom"],
    tex: (x, y, z, n) => (n[1] > 0.5 && z > 4 && z < 14 && abs(x) < 9 && abs(hypot(x, z - 9) - 3.6) < 0.5 ? { m: "paintCream", a: -0.1 } : null),
    palettes: { "milk-paint blue": { paint: "#7e98c4" }, "mustard": { paint: "#e2a854" }, "sage": { paint: "#94b676" }, "plain pine": { paint: "#d4a670" } }, presetOf: "chest_blanket" });
  def("cx_cedar", "Cedar chest (brass lever lock)", { w: 32, d: 14, h: 13, mat: "cedar", feet: "plinth", corners: "brass", handles: "iron", lock: "lever", lining: "cedar", slots: 24, cols: 8, inside: linens, tags: ["cedar chest", "hope chest", "linens", "bedroom"],
    palettes: { "walnut": { wood: "#84502e" }, "honey oak": { wood: "#b47c46" }, "nickel trim": { metal2: "#c8d0dc" } }, presetOf: "chest_cedar" });
  def("cx_sea_trunk", "Sea trunk (tapered, rope beckets)", { w: 36, d: 16, h: 15, taper: 0.1, mat: "paintMilk", handles: "rope", lock: "hasp", slots: 30, cols: 10, inside: seaThings, title: "Sea trunk", tags: ["sea chest", "sea trunk", "GrandPip", "sailor", "rope"],
    tex: (x, y, z, n) => (n[1] > 0.5 && z > 4 && z < 12 && abs(x - 6) < 4 && abs(z - 8) < 3 ? (abs(hypot(x - 6, z - 8) - 2.2) < 0.45 || abs(x - 6) < 0.3 ? { m: "paintCream" } : null) : null),
    palettes: { "tarred black": { paint: "#3a3036" }, "green": { paint: "#5a8a7c" }, "bare pine": { paint: "#d4a670" } }, presetOf: "trunk_sea" });
  def("cx_steamer", "Steamer trunk (flat top, canvas and oak slats)", { w: 36, d: 18, h: 18, mat: "canvas", lidMat: "canvas", bands: "slats", corners: "brass", handles: "leather", lock: "lever", lining: "lining", slots: 36, cols: 12, inside: clothes, tags: ["steamer trunk", "travel", "flat top", "luggage"],
    palettes: { "brown canvas": { fabric: "#a8764e" }, "black": { fabric: "#403a4a" }, "red": { fabric: "#b05a46" } } });
  def("cx_camelback", "Camelback trunk (embossed tin)", { w: 34, d: 18, h: 16, lid: "camel", mat: "tinEmboss", lidMat: "tinEmboss", bands: "slats", corners: "iron", handles: "leather", lock: "lever", slots: 32, cols: 8, inside: clothes, tags: ["camelback", "humpback", "trunk", "tin", "attic"],
    tex: (x, y, z) => ((floor(x / 2) + floor(z / 2)) % 2 ? 0.08 : -0.06), lidTex: (x, y) => ((floor(x / 2) + floor(y / 2)) % 2 ? 0.08 : -0.06), palettes: { "green paint": { paint: "#5a8a7c" }, "red": { paint: "#b05a46" }, "brass trim": { metal: "#f2c14a" } } });
  def("cx_strongbox", "Strongbox (iron, padlocked)", { w: 16, d: 10, h: 9, mat: "iron", bands: "iron", corners: "iron", handles: "iron", lock: "padlock", lining: "velvet", slots: 8, cols: 4, inside: coins, verb: "Open the strongbox", tags: ["strongbox", "cash box", "iron", "money"],
    palettes: { "black": { metal: "#3a3036" }, "green-black": { metal: "#2e4038" }, "brass bound": { metal: "#f2c14a" } }, presetOf: "strongbox" });
  def("cx_document_box", "Document box (japanned tin, deeds)", { w: 12, d: 8, h: 5, lid: "domed", mat: "japanBlack", lock: "box", lining: "paper", slots: 6, cols: 6, inside: deeds, mount: "table", verb: "Open the box", tags: ["document box", "deed box", "japanned", "papers", "deeds", "will"],
    tex: (x, y, z, n) => (n[1] > 0.5 && abs(z - 3) < 0.4 ? { m: "brass", a: -0.1 } : null), palettes: { "green tin": { paint: "#5a8a7c" }, "red tin": { paint: "#b05a46" } } });
  def("cx_toy_chest", "Toy chest (ABC stencils)", { w: 30, d: 14, h: 13, mat: "paintYellow", handles: "rope", feet: "bun", footMat: "paintRed", slots: 20, cols: 10, inside: toys, tags: ["toy chest", "toy box", "Pip", "nursery"],
    tex: (x, y, z, n) => { if (n[1] < 0.5) return null; const ch = "ABC"; for (let i = 0; i < 3; i++) if (FH.textInk(ch[i], (x + 9 - i * 7) * 0.7, (12 - z) * 0.7)) return { m: ["paintRed", "paintBlue", "paintGreen"][i], d: 3 }; return null; },
    palettes: { "blue": { paint: "#8aa4c8" }, "red": { paint: "#b85a46" }, "white": { paint: "#efe0bc" } } });
  def("cx_tool_chest", "Tool chest (a till of tools)", { w: 30, d: 14, h: 12, mat: "oak", corners: "iron", handles: "iron", lock: "hasp", slots: 16, cols: 8, inside: tools, tags: ["tool chest", "carpenter", "tools", "saw", "plane", "GrandPip"],
    palettes: { "green paint": { wood: "#5a8a7c" }, "pine": { wood: "#d4a670" }, "red paint": { wood: "#b05a46" } } });
  def("cx_treasure", "Treasure chest (domed, iron bound)", { w: 24, d: 14, h: 11, lid: "domed", mat: "walnut", bands: "iron", corners: "iron", handles: "iron", lock: "padlock", slots: 12, cols: 6, inside: treasure, quest: true, tags: ["treasure", "pirate", "gold", "domed", "storybook"],
    palettes: { "oak": { wood: "#b47c46" }, "black": { wood: "#443c4a" }, "gold bound": { metal: "#ffd86a" } } });
  // (the locks pass, 2026-10-06: the small ones — a small chest, a lockbox, a coffer, a jewellery box)
  const jewels = (S, hw, d, z0) => { S.box(-hw + 0.4, hw - 0.4, -d + 0.8, -0.8, z0, z0 + 0.6, "velvet", { part: "bed", flat: true }); for (let i = 0; i < 3; i++) S.ell(-hw / 2 + i * hw / 2, -d / 2, z0 + 1, 0.9, 0.9, 0.7, ["jewelRed", "jewelGreen", "coin"][i], { part: "gem" + i }); S.torus(hw / 2, -d / 2 - 1, z0 + 0.8, 1.2, 0.3, "z", "coin", { part: "ring" }); };
  def("cx_small_chest", "Small chest (pine, box lock)", { w: 18, d: 10, h: 9, mat: "pine", corners: "iron", handles: "iron", lock: "box", slots: 8, cols: 4, inside: toys, mount: "floor", verb: "Open the little chest", tags: ["small chest", "little chest", "box", "pine"],
    palettes: { "red paint": { wood: "#b05a46" }, "blue paint": { wood: "#6a84a8" }, "oak": { wood: "#b47c46" } } });
  def("cx_lockbox", "Lockbox (steel cash box, lever lock)", { w: 12, d: 8, h: 5, mat: "steel", handles: "iron", lock: "lever", lining: "velvet", slots: 6, cols: 6, inside: coins, mount: "table", verb: "Open the lockbox", tags: ["lockbox", "cash box", "money box", "steel"],
    palettes: { "black": { metal: "#3a3036" }, "green": { metal: "#4e6a58" }, "red": { metal: "#8a3a30" } } });
  def("cx_coffer", "Coffer (domed, iron bound, padlock)", { w: 16, d: 10, h: 8, lid: "domed", mat: "walnut", bands: "iron", corners: "brass", handles: "iron", lock: "padlock", lining: "velvet", slots: 8, cols: 4, inside: coins, mount: "table", verb: "Open the coffer", tags: ["coffer", "casket", "domed", "iron bound", "treasure"],
    palettes: { "oak": { wood: "#b47c46" }, "black": { wood: "#443c4a" }, "red leather": { wood: "#8a3a30" } } });
  def("cx_jewel_box", "Jewellery box (rosewood, velvet, a little lock)", { w: 10, d: 7, h: 4, mat: "rosewood", corners: "brass", lock: "box", lining: "velvet", slots: 4, cols: 4, inside: jewels, mount: "table", verb: "Open the jewellery box", tags: ["jewellery box", "jewelry box", "trinket box", "velvet", "rings", "Mom"],
    palettes: { "walnut": { wood: "#84502e" }, "ebony": { wood: "#443c4a" }, "painted rose": { wood: "#c87a8a" } } });

  // ---- THE KEYS
  // a key lying flat on its side (a table, the floor, a hand): the bow (left), the shaft (along x), the bit (right end,
  // hanging toward the front); size: box (tiny), skeleton, door (big)
  function key(S, lk, ox, oy, oz, sc, part, yaw = 0) {
    const m = METAL_KEYS[lk.metal] || "keyIron", R = 2.2 * sc, th = 0.45 * sc, shaftL = lk.len * 0.62 * sc, bx = -shaftL / 2 - R + ox, cy = oy;
    const T = (sh) => (yaw ? S.turned(sh, "z", [ox, oy, oz], yaw) : sh), o = { part };
    const ring = (cx, cy2, rx, ry, tube) => S.add(T(Torus(cx, cy2, oz + th, rx, ry, tube, "z")), m, o);
    switch (lk.bow) {
      case "oval": ring(bx, cy, R * 0.8, R * 1.15, 0.6 * sc); break;
      case "trefoil": for (const [a, b] of [[-0.6, 0], [0.4, -0.9], [0.4, 0.9]]) ring(bx + a * R, cy + b * R, R * 0.48, R * 0.48, 0.45 * sc); break;
      case "clover": for (const [a, b] of [[-0.7, 0], [0, -0.7], [0, 0.7], [0.55, 0]]) ring(bx + a * R, cy + b * R, R * 0.42, R * 0.42, 0.42 * sc); break;
      case "heart": S.add(T(Fn([bx - R * 1.2, cy - R * 1.2, oz, bx + R * 1.2, cy + R * 1.2, oz + th * 2], (x, y, z) => { const u = (y - cy) / (R * 1.1), v = -(x - bx) / (R * 1.1) + 0.15; const hv = (u * u + v * v - 1) ** 3 - u * u * v * v * v; return max(hv * 3 * sc, -(hypot(x - bx - 0.2 * sc, y - cy) - 0.75 * sc), oz - z, z - oz - th * 2); })), m, o); break;
      case "square": S.add(T(Fn([bx - R, cy - R, oz, bx + R, cy + R, oz + th * 2], (x, y, z) => max(max(abs(x - bx), abs(y - cy)) - R * 0.95, -(max(abs(x - bx), abs(y - cy)) - R * 0.45), oz - z, z - oz - th * 2))), m, o); break;
      case "ring": ring(bx, cy, R * 1.1, R * 1.1, 0.4 * sc); break;
      default: ring(bx, cy, R, R, 0.62 * sc);
    }
    // the shaft
    const s0 = bx + R * 0.9, s1 = ox + shaftL / 2, sr = 0.55 * sc;
    S.add(T(Rod([s0, cy, oz + sr], [s1, cy, oz + sr], sr)), m, Object.assign({}, o, { tex: lk.shaft === "twisted" ? (x) => (floor(x * 1.6 / sc) % 2 ? -0.25 : 0.15) : null }));
    if (lk.shaft === "collared") for (const t of [0.12, 0.3]) S.add(T(Rod([s0 + (s1 - s0) * t - 0.3 * sc, cy, oz + sr], [s0 + (s1 - s0) * t + 0.3 * sc, cy, oz + sr], sr * 1.6)), m, o);
    if (lk.shaft === "hollow") S.add(T(Rod([s1 - 0.2 * sc, cy, oz + sr], [s1 + 0.2 * sc, cy, oz + sr], sr * 1.3)), m, o);
    // the bit: its steps hang toward the front (+y), one per 0.9 px along the shaft's end
    let x = s1 - 0.4 * sc;
    for (const b of lk.bit) { S.add(T(Box(x - 0.45 * sc, x + 0.45 * sc, cy, cy + (0.6 + b * 0.75) * sc, oz, oz + sr * 1.6)), m, o); x -= 0.9 * sc; if (x < s0 + 1) break; }
  }
  const resolveKey = (P) => (P.seed ? look(P.seed) : { bow: P.bow, bit: String(P.bit).split(/[^0-9]+/).filter(Boolean).map((v) => F.clamp(+v, 1, 3)).slice(0, 5), metal: P.metal, len: P.len, shaft: P.shaft });
  const SIZE = { box: 0.55, skeleton: 1, door: 1.6 };
  const KEYREG = { keyIron: "metal", keyBlackIron: "metal", keyBrass: "metal", keySilver: "metal", keyCopper: "metal" };
  F.def(L, "key_skeleton", { label: "Key (generated look: bow, shaft, bit, metal)", cat: "Items/Keys", set: "keys", mount: "table", solid: false, h: 1, states: ["default"], tags: ["key", "skeleton key", "lock", "item"], regionMap: KEYREG,
    params: { seed: { def: "", kind: "text" }, bow: { def: "round", of: BOWS }, shaft: { def: "plain", of: SHAFTS }, bit: { def: "2-1-3", kind: "text" }, metal: { def: "iron", of: METALS }, len: { def: 12, min: 10, max: 15, step: 1 }, size: { def: "skeleton", of: Object.keys(SIZE) } },
    footOf: (P) => { const lk = resolveKey(P), s = SIZE[P.size] || 1; return { w: (lk.len * 0.62 + 5) * s + 2, d: 6 * s }; },
    palettes: { "brass": { metal: "#e0aa4a" }, "silver": { metal: "#c8cad6" }, "black iron": { metal: "#4c4a58" }, "copper": { metal: "#c07040" } },
    extra: { item: { kind: "key", stack: 1, quest: true, note: "a key item: the lock panel's Generate key makes one (buildings/*.json keys[] { id, name, look }); draw it with params = Village.Keys.params(look)" }, keyLook: "Village.Keys.look(seed)" } }, (S, st, C, P) => {
    const s = SIZE[P.size] || 1, lk = resolveKey(P);
    key(S, lk, 0, -3 * s, 0, s, "key");
  });
  // a ring of keys: an iron ring with 3–5 keys from one seed (each key its own look, the seed + its number)
  F.def(L, "key_ring", { label: "Key ring", cat: "Items/Keys", set: "keys", mount: "table", solid: false, h: 1, states: ["default"], tags: ["key ring", "keys", "jailer", "item"], regionMap: KEYREG,
    params: { seed: { def: "ring", kind: "text" }, n: { def: 4, min: 2, max: 6, step: 1 } }, footOf: () => ({ w: 22, d: 22 }), palettes: { "brass ring": { metal: "#e0aa4a" } },
    extra: { item: { kind: "keyring", stack: 1, quest: true } } }, (S, st, C, P) => {
    const cx = 0, cy = -11;
    S.torus(cx, cy, 0.6, 3.2, 0.5, "z", "keyIron", { part: "ring" });
    for (let i = 0; i < P.n; i++) { const a = -PI / 2 + (i - (P.n - 1) / 2) * 0.7, lk = look(P.seed + "#" + i), s = 0.7; key(S, lk, cx + cos(a) * (3.2 + lk.len * 0.31 * s + 2.2 * s), cy + sin(a) * (3.2 + lk.len * 0.31 * s + 2.2 * s), i * 0.15, s, "k" + i, a); }
  });

  // ---- the whole container block for an instance (PLAN §9.8 / §9.10): the editor and building data use it
  function containerFor(name, p, o = {}) {
    const e = (V.Interior.sprites["3d"] || {})[name]; if (!e || !e.meta.container) return null;
    // (a piece without the lock parameter — the locks library's safe, letter box, shed — takes its meta.lock's type)
    const m = e.meta, P = F.resolve(name, p), ltype = P.lock ?? (m.lock && m.lock.type) ?? "none", lt = LOCKS[ltype] || LOCKS.none, id = o.id || "c_" + name;
    const lock = ltype === "none" || !LOCKS[ltype] ? null : { id: "lock_" + id.replace(/^c_/, ""), type: ltype, locked: o.locked ?? true, key: lt.key && o.keyItems ? { items: o.keyItems.slice() } : null, pick: lt.pick, combo: lt.combo ? o.combo || "3-1-4" : null, story: null, who: o.who || ["pip"], relock: "never", fail: { line: "Locked tight.", anim: "jiggle", sound: SOUND.locked } };
    return { id, title: o.title || m.container.title, slots: m.container.slots, cols: m.container.cols, quest: m.container.quest, filter: null, lock, contents: { fixed: [], loot: null }, respawn: "never", owner: o.owner || null };
  }
  V.LibChests = { LOCKS, SOUND, containerFor, look, key };
  if (root.document) F.register(L, "3d");
})(typeof window !== "undefined" ? window : globalThis);
