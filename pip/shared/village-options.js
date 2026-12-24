// Pip's Homestead: the optional ways the house is drawn ("Rooms & lighting", 2026-10-07). Four switches that were built
// but only reachable by code or localStorage, given ONE home: each has a plain label, a one-line explanation, a default,
// a small live before/after picture, the building's own default (the map editor: Building → Rooms & lighting, saved as
// the building's `display` block) and the player's choice (the game's settings, saved with them). Both styles read the
// same switches, so 2D and 3D always agree.
//   roomDim      dim the other rooms while Pip is in one          (shared/village-house-occlude.js: HouseOcclude.dimMode)
//   splitTall    draw tall furniture in two parts                  (shared/village-house-draw.js: HouseDraw.split)
//   silhouettes  outlines of anyone behind tall furniture          (HouseDraw.silhouettes; how Pip HIMSELF is shown behind
//                things is the see-through's Behind a tree / peek window: shared/village-seethrough.js)
//   lightClip    keep lamplight in its room, spilling at doorways  (shared/village-building-run.js: BuildingRun.setClip)
// Which wins: the player's choice > the building's default > the switch's own default.
//   Village.Options = { GROUP, LIST, value(id, game), source(id, game), houseDefault(id), set(id, v, game), reset(game),
//     apply(game), sync(game), preview(id, canvas, on, t), mount(canvas, id, on) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const GROUP = { id: "rooms", label: "Rooms & lighting", about: "How the inside of the house is drawn. Each house sets its own defaults; your choice here wins." };
  const LIST = [
    { id: "roomDim", label: "Dim the other rooms", about: "While Pip is in a room, the rooms around it go a little darker, so it's easy to see where he is.", def: false },
    { id: "splitTall", label: "Tall furniture in two parts", about: "Pip can stand in front of a tall cupboard's base and behind its top, so tall things overlap him the right way.", def: false },
    { id: "silhouettes", label: "Outlines behind tall furniture", about: "When a tall cupboard or shelf hides someone (the family, a visitor, or Pip), a soft outline shows where they are.", def: true },
    { id: "lightClip", label: "Keep lamplight in its room", about: "A lamp lights only its own room, with a little glow through open doorways, instead of shining through walls.", def: false },
  ];
  const BY = new Map(LIST.map((o) => [o.id, o]));
  const DIM_STRENGTH = 0.3;   // (a house with dimming on but no strength of its own)
  const ls = (k) => { try { return root.localStorage?.getItem(k); } catch { return null; } };
  // (the building in play; the map editor points docOverride at the building being edited, so its game view agrees)
  const doc = () => V.Options?.docOverride?.() ?? V.BuildingRun?.doc ?? null;
  const settingsOf = (game) => (game ?? root.pipGame ?? root.dsPip?.village)?.settings ?? null;

  // the building's default (its display block; older fields: a floor's or room's dim, lights.shadows)
  function houseDefault(id) {
    const d = doc(), disp = d?.display ?? {};
    if (typeof disp[id] === "boolean") return disp[id];
    if (id === "roomDim" && d) { for (const f of d.floors ?? []) { if ((+f.occlusion?.dim || 0) > 0) return true; for (const r of f.rooms ?? []) if ((+r.occlusion?.dim || 0) > 0) return true; } }
    if (id === "lightClip" && d?.lights?.shadows === true) return true;
    return null;
  }
  // (the old developer switches still count when nothing else is set)
  function legacy(id) {
    if (id === "silhouettes") { const v = ls("pip-silhouettes"); return v === "off" ? false : v === "on" ? true : null; }
    if (id === "lightClip") { const v = ls("pip-light-clip"); return v === "1" || v === "true" ? true : v === "0" || v === "false" ? false : null; }
    return null;
  }
  function source(id, game) {
    const s = settingsOf(game)?.[id];
    if (typeof s === "boolean") return "you";
    if (houseDefault(id) != null) return "house";
    if (legacy(id) != null) return "dev";
    return "default";
  }
  function value(id, game) {
    const o = BY.get(id); if (!o) return null;
    const s = settingsOf(game)?.[id]; if (typeof s === "boolean") return s;
    const h = houseDefault(id); if (h != null) return h;
    const l = legacy(id); if (l != null) return l;
    return o.def;
  }
  const strength = () => { const v = +doc()?.display?.dimStrength; return v > 0 ? Math.min(0.6, v) : DIM_STRENGTH; };
  // push the effective values into the drawing code (cheap; also called by sync() when anything changed)
  let lastSig = null;
  function apply(game) {
    const O = V.HouseOcclude, D = V.HouseDraw, R = V.BuildingRun;
    if (O) O.dimMode = { on: value("roomDim", game), strength: strength() };
    D?.split?.(value("splitTall", game));
    D?.silhouettes?.(value("silhouettes", game), true);
    R?.setClip?.(value("lightClip", game));
    lastSig = sig(game);
    return { roomDim: value("roomDim", game), splitTall: value("splitTall", game), silhouettes: value("silhouettes", game), lightClip: value("lightClip", game) };
  }
  let docId = 0; const docIds = new WeakMap();
  const idOf = (d) => { if (!d) return 0; if (!docIds.has(d)) docIds.set(d, ++docId); return docIds.get(d); };
  // (the house defaults too: a room's or floor's occlusion.dim edited in place — the map editor — changes houseDefault
  // without changing the doc or its display block)
  function sig(game) { const s = settingsOf(game) ?? {}, d = doc(); return idOf(d) + "|" + JSON.stringify(d?.display ?? null) + "|" + LIST.map((o) => String(s[o.id]) + ":" + String(houseDefault(o.id))).join("|"); }
  // once a frame (village-house-occlude.js's begin): apply only when a setting or the building changed
  function sync(game) { const k = sig(game); if (k !== lastSig) apply(game); }
  function set(id, v, game) {
    const g = game ?? root.pipGame ?? root.dsPip?.village; if (!g || !BY.has(id)) return false;
    if (g.setSetting) g.setSetting(id, v == null ? undefined : Boolean(v)); else if (g.settings) g.settings[id] = v == null ? undefined : Boolean(v);
    apply(g); return true;
  }
  function reset(game) { for (const o of LIST) set(o.id, null, game); }

  // ---------------------------------------------------------------------------------------------- the little pictures
  // One painter for every place the switches show (the game's settings, Dayspring's menu, the map editor): a tiny
  // dollhouse in the farm's colours, Pip walking about, drawn "off" or "on". Live: mount() keeps it moving.
  const C = { wall: "#c99a62", wallDark: "#8a6238", floor: "#a8784a", floor2: "#946a40", line: "#4a3020", night: "#20243a", lamp: "#ffd27a", wood: "#7a4a26", wood2: "#5e381c", pip: "#e0884a", cap: "#d8443a", skin: "#f2c89a", mom: "#7a6ab0" };
  function pip(g, x, y, s = 1, a = 1) {
    g.save(); g.globalAlpha *= a; g.fillStyle = C.pip; g.fillRect(x - 3 * s, y - 9 * s, 6 * s, 7 * s);
    g.fillStyle = C.skin; g.fillRect(x - 3 * s, y - 14 * s, 6 * s, 5 * s); g.fillStyle = C.cap; g.fillRect(x - 3.5 * s, y - 16 * s, 7 * s, 3 * s);
    g.fillStyle = C.line; g.fillRect(x - 2 * s, y - 2 * s, 1.6 * s, 2 * s); g.fillRect(x + 0.4 * s, y - 2 * s, 1.6 * s, 2 * s); g.restore();
  }
  function outline(g, x, y, s = 1) { g.save(); g.strokeStyle = "rgba(255,244,214,.85)"; g.setLineDash([2, 1.5]); g.lineWidth = 1; g.strokeRect(x - 3.5 * s, y - 16.5 * s, 7 * s, 16.5 * s); g.fillStyle = "rgba(255,244,214,.25)"; g.fillRect(x - 3 * s, y - 16 * s, 6 * s, 16 * s); g.restore(); }
  function rooms(g, W, H, night = false) {
    g.fillStyle = night ? "#2a2436" : C.wall; g.fillRect(0, 0, W, H * 0.45);
    g.fillStyle = night ? "#3a2e2a" : C.floor; g.fillRect(0, H * 0.45, W, H * 0.55);
    g.fillStyle = night ? "#30262a" : C.floor2; for (let y = H * 0.45 + 6; y < H; y += 7) g.fillRect(0, y, W, 1);
    g.fillStyle = night ? "#1a1420" : C.wallDark; g.fillRect(W / 2 - 2, 0, 4, H * 0.6); g.fillRect(0, H * 0.43, W, 2);
  }
  function paint(id, cv, on, t = 0) {
    const g = cv.getContext("2d"), W = cv.width, H = cv.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false;
    const walk = (Math.sin(t * 1.3) + 1) / 2, s = H / 64;
    if (id === "roomDim") {
      rooms(g, W, H); const px = W * 0.12 + walk * W * 0.26; pip(g, px, H * 0.86, s);
      pip(g, W * 0.78, H * 0.86, s * 0.95); g.fillStyle = C.mom; g.fillRect(W * 0.78 - 3 * s, H * 0.86 - 9 * s, 6 * s, 7 * s);
      if (on) { g.fillStyle = "rgba(20,14,30,.42)"; g.fillRect(W / 2 + 2, 0, W / 2, H); }
    } else if (id === "splitTall") {
      rooms(g, W, H); g.fillStyle = C.wallDark; g.fillRect(W / 2 - 2, 0, 4, H * 0.6);
      const cx = W * 0.5, top = H * 0.12, base = H * 0.58, bot = H * 0.9, cw = W * 0.26;
      const drawTop = () => { g.fillStyle = C.wood; g.fillRect(cx - cw / 2, top, cw, base - top); g.fillStyle = C.wood2; g.fillRect(cx - cw / 2 + 3, top + 3, cw / 2 - 4, base - top - 6); g.fillRect(cx + 1, top + 3, cw / 2 - 4, base - top - 6); };
      const drawBase = () => { g.fillStyle = C.wood; g.fillRect(cx - cw / 2, base, cw, bot - base); g.fillStyle = C.wood2; g.fillRect(cx - cw / 2 + 3, base + 3, cw - 6, bot - base - 6); };
      const px = cx - cw * 0.2 + walk * cw * 0.4, py = H * 0.97;   // (Pip just in front of the base: his feet are nearer than the cupboard's)
      if (on) { drawBase(); pip(g, px, py, s * 1.2); drawTop(); g.fillStyle = "rgba(255,240,200,.5)"; g.fillRect(cx - cw / 2 - 3, base - 1, cw + 6, 1); }
      else { pip(g, px, py, s * 1.2); drawTop(); drawBase(); }
    } else if (id === "silhouettes") {
      rooms(g, W, H); const px = W * 0.38 + walk * W * 0.24; pip(g, px, H * 0.8, s * 1.1);
      g.fillStyle = C.wood; g.fillRect(W * 0.36, H * 0.15, W * 0.3, H * 0.75); g.fillStyle = C.wood2; for (let i = 1; i < 4; i++) g.fillRect(W * 0.36, H * 0.15 + i * H * 0.18, W * 0.3, 2);
      g.fillStyle = "#c8a070"; for (let i = 0; i < 4; i++) g.fillRect(W * 0.38 + i * 5, H * 0.2, 3, 8);
      if (on && px > W * 0.36 && px < W * 0.66) outline(g, px, H * 0.8, s * 1.1);
    } else if (id === "lightClip") {
      rooms(g, W, H, true); const lx = W * 0.22, ly = H * 0.38;
      const glow = (x0, x1) => { g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, H); g.clip(); const gr = g.createRadialGradient(lx, ly, 2, lx, ly, W * 0.62); gr.addColorStop(0, "rgba(255,210,122,.75)"); gr.addColorStop(0.5, "rgba(255,180,90,.28)"); gr.addColorStop(1, "rgba(255,180,90,0)"); g.globalCompositeOperation = "lighter"; g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, H); g.restore(); };
      if (on) { glow(0, W / 2 - 2); g.save(); g.beginPath(); g.moveTo(W / 2 + 2, H * 0.6); g.lineTo(W * 0.7, H); g.lineTo(W / 2 + 2, H); g.closePath(); g.clip(); const gr = g.createLinearGradient(W / 2, 0, W * 0.72, 0); gr.addColorStop(0, "rgba(255,200,110,.38)"); gr.addColorStop(1, "rgba(255,200,110,0)"); g.globalCompositeOperation = "lighter"; g.fillStyle = gr; g.fillRect(W / 2, H * 0.6, W * 0.3, H * 0.4); g.restore(); }
      else glow(0, W);
      g.fillStyle = C.night; g.fillRect(W / 2 - 2, H * 0.6, 4, H * 0.4); g.fillStyle = "#1a1420"; g.fillRect(W / 2 - 2, 0, 4, H * 0.6);
      g.fillStyle = C.lamp; g.fillRect(lx - 2, ly - 4, 4, 5); g.fillStyle = C.wood2; g.fillRect(lx - 3, ly + 1, 6, 3);
      pip(g, W * 0.3 + walk * W * 0.1, H * 0.88, s);
    }
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 1; g.strokeRect(0.5, 0.5, W - 1, H - 1);
  }
  // a live picture: keeps moving while it's on the page (one shared timer; stops when the canvas leaves)
  const live = new Set(); let timer = 0;
  function mount(cv, id, on) {
    if (!cv) return cv; cv.dataset.option = id; cv.dataset.on = String(Boolean(on)); live.add(cv); paint(id, cv, on, 0);
    if (!timer && root.requestAnimationFrame) { const t0 = (root.performance?.now?.() ?? Date.now()); const tick = () => { const t = ((root.performance?.now?.() ?? Date.now()) - t0) / 1000; for (const c of live) { if (!c.isConnected) { live.delete(c); continue; } paint(c.dataset.option, c, c.dataset.on === "true", t); } timer = live.size ? root.requestAnimationFrame(tick) : 0; }; timer = root.requestAnimationFrame(tick); }
    return cv;
  }
  V.Options = { GROUP, LIST, DIM_STRENGTH, value, source, houseDefault, set, reset, apply, sync, preview: paint, mount, _sig: sig };
})(typeof window !== "undefined" ? window : globalThis);
