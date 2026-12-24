// Pip's world on a canvas: a 3/4 view (Stardew Valley / Castle Crashers): upright sprites on a ground plane that recedes
// upward, everything sorted by where it stands, jumps as height with a shadow left on the ground, and a camera that keeps
// Pip in the middle (it glides a touch, with a little look-ahead). The sky is Dayspring's living night sky: blues and
// violets, stars, slow aurora ribbons. The practice patch glows. Particles, hit sparks, words, the HUD (HP, stamina, and
// a magic bar that's defined but off until it's unlocked).
//   const r = Pip.World.renderer(canvas, { pc, world, scale, scene })
//   scene (optional, for other places later: a village, a minigame): { bounds: { x0, x1, y0, y1 }, practice: { x, y, rx, ry },
//     paintGround(g, w, h, practiceXY) — paints the ground once; sky(ctx, W, H, horizon, t, camX) — the sky each frame }
//   r.draw(dt) · r.fx(kind, data) · r.toScreen(x, y, z) → css px · r.toWorld(clientX, clientY) · r.hud · r.frameOf(pc)
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const DEFAULT_BOUNDS = { x0: -480, x1: 480, y0: -300, y1: 330, sky: 64 };   // sky: the backdrop shown past the far edge
  const DEFAULT_PRACTICE = { x: 0, y: 14, rx: 140, ry: 70 };
  const FONT = {};
  ("A010101111101101B110101110101110C011100100100011D110101101101110E111100110100111F111100110100100G011100101101011H101101111101101I111010010010111J001001001101010K101101110101101L100100100100111M101111111101101N110101101101101O010101101101010P110101110100100Q010101101110011R110101110101101S011100010001110T111010010010010U101101101101111V101101101101010W101101111111101X101101010101101Y101101010010010Z111001010100111"
    + "0111101101101111101011001001011121100010101001113110001010001110410110111100100151111001100011106011100111101111711100101001001081111011111011119111101111001110 000000000000000-000000111000000/001001010100100!010010010000010?110001010000010.000000000000010:000010000010000'010010000000000").replace(/(.)([01]{15})/g, (_, c, b) => { FONT[c] = b; return ""; });
  function text(ctx, str, x, y, color, s = 1, shadow = "#1d1630") {
    const draw = (ox, oy, c) => { ctx.fillStyle = c; let cx = x + ox; for (const ch of String(str).toUpperCase()) { const g = FONT[ch] ?? FONT["?"]; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (g[j * 3 + i] === "1") ctx.fillRect(cx + i * s, y + oy + j * s, s, s); cx += 4 * s; } };
    if (shadow) { draw(1 * s, 0, shadow); draw(-1 * s, 0, shadow); draw(0, 1 * s, shadow); draw(0, -1 * s, shadow); draw(1 * s, 1 * s, shadow); }
    draw(0, 0, color);
  }
  const textW = (str, s = 1) => String(str).length * 4 * s - s;

  // ---- the HUD bars: a list, so the magic bar is already here (off until it's unlocked)
  const HUD_BARS = [
    { id: "hp", label: "HP", icon: "heart", color: "#ff5a6e", dark: "#9c2f4a", enabled: true, value: (pc) => pc.hp, max: (pc) => pc.stats.hpMax },
    { id: "stamina", label: "ST", icon: "bolt", color: "#7ee3b0", dark: "#2f8a68", low: "#ffb35c", out: "#ff5a6e", enabled: true, value: (pc) => pc.stam, max: (pc) => pc.stats.staminaMax },
    { id: "mp", label: "MP", icon: "drop", color: "#7cb8ff", dark: "#3557b0", enabled: false, value: (pc) => pc.mp, max: (pc) => pc.stats.mpMax },
  ];
  const ICONS = {
    heart: [".rr.rr.", "rwrrrrr", "rrrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."],
    bolt: ["...yy..", "..yy...", ".yyyyy.", "...yy..", "..yy...", ".yy....", "y......"],
    drop: ["...b...", "..bbb..", ".bbbbb.", "bwbbbbb", "bwbbbbb", ".bbbbb.", "..bbb.."],
  };

  function renderer(cv, { pc, world, scale = 0, scene = null } = {}) {
    const BOUNDS = scene?.bounds ?? DEFAULT_BOUNDS, PRACTICE = scene?.practice ?? DEFAULT_PRACTICE;
    const ctx = cv.getContext("2d");
    const R = Pip.Rig, A = Pip.Anims;
    let W = 320, H = 200, S = 3, camX = pc.x, camY = pc.y, shake = 0, t = 0, arena = false;
    const parts = [], words = [];
    const frames = new Map();
    // ---- sizes: about 200 game pixels tall, whole-number scaling (crisp pixels)
    function fit() {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, root.devicePixelRatio || 1);
      const cssW = Math.max(160, r.width || 640), cssH = Math.max(120, r.height || 400);
      S = scale || Math.max(1, Math.round(cssH * dpr / 210));
      W = Math.ceil(cssW * dpr / S); H = Math.ceil(cssH * dpr / S);
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      ctx.imageSmoothingEnabled = false;
    }
    // ---- the ground, painted once
    const ground = (() => {
      const gw = BOUNDS.x1 - BOUNDS.x0, gh = BOUNDS.y1 - BOUNDS.y0;
      const c = makeCanvas(gw, gh), g = c.getContext("2d");
      if (scene?.paintGround) { scene.paintGround(g, gw, gh, { x: PRACTICE.x - BOUNDS.x0, y: PRACTICE.y - BOUNDS.y0, rx: PRACTICE.rx, ry: PRACTICE.ry }); return c; }
      const greens = ["#33566a", "#375c70", "#2f5064", "#3b6175"];
      for (let y = 0; y < gh; y += 2) for (let x = 0; x < gw; x += 2) { g.fillStyle = greens[(x * 7 + y * 13 + ((x * y) % 11)) % 4]; g.fillRect(x, y, 2, 2); }
      // farther is darker and bluer (the ground recedes upward)
      const fade = g.createLinearGradient(0, 0, 0, gh); fade.addColorStop(0, "rgba(20,18,60,.55)"); fade.addColorStop(0.35, "rgba(20,18,60,.12)"); fade.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = fade; g.fillRect(0, 0, gw, gh);
      // the practice patch: soft, lighter, with a glowing rim
      const px = PRACTICE.x - BOUNDS.x0, py = PRACTICE.y - BOUNDS.y0;
      for (let y = -PRACTICE.ry - 4; y <= PRACTICE.ry + 4; y++) for (let x = -PRACTICE.rx - 4; x <= PRACTICE.rx + 4; x++) {
        const d = (x / PRACTICE.rx) ** 2 + (y / PRACTICE.ry) ** 2;
        if (d <= 1) { g.fillStyle = ["#57609a", "#5b64a0", "#535c95", "#5f68a6"][(x * 5 + y * 9 + ((x * y) & 3)) & 3]; g.fillRect(px + x, py + y, 1, 1); }
        else if (d <= 1.07) { g.fillStyle = "#8f9cf0"; g.fillRect(px + x, py + y, 1, 1); }
      }
      // tufts, flowers, pebbles
      let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < Math.round(gw * gh / 230); i++) {
        const x = Math.floor(r() * gw), y = Math.floor(r() * gh), k = r();
        const inPatch = ((x - px) / PRACTICE.rx) ** 2 + ((y - py) / PRACTICE.ry) ** 2 < 1.15;
        if (k < 0.62) { g.fillStyle = inPatch ? "#7079b8" : "#4f7f8a"; g.fillRect(x, y, 1, 2); g.fillRect(x + 2, y - 1, 1, 3); g.fillRect(x + 4, y, 1, 2); }
        else if (k < 0.72 && !inPatch) { g.fillStyle = "#c3b4ff"; g.fillRect(x, y, 2, 2); g.fillStyle = "#fff6dc"; g.fillRect(x, y, 1, 1); }
        else if (k < 0.8 && !inPatch) { g.fillStyle = "#ffd27a"; g.fillRect(x, y, 2, 2); g.fillStyle = "#fff"; g.fillRect(x + 1, y, 1, 1); }
        else if (k < 0.86) { g.fillStyle = "#6d7280"; g.fillRect(x, y, 3, 2); g.fillStyle = "#9aa0ad"; g.fillRect(x, y, 2, 1); }
      }
      // a low hedge along the far edge, so the ground ends somewhere
      for (let x = 0; x < gw; x++) { const h = 6 + Math.round(2 * Math.sin(x * 0.21) + 1.5 * Math.sin(x * 0.07)); g.fillStyle = "#24405a"; g.fillRect(x, 0, 1, h); g.fillStyle = "#2c4c68"; g.fillRect(x, 0, 1, h - 2); }
      return c;
    })();
    function makeCanvas(w, h) { const c = (root.document ?? {}).createElement ? root.document.createElement("canvas") : new OffscreenCanvas(w, h); c.width = w; c.height = h; return c; }
    // ---- the props as canvases
    const propC = {};
    const propCanvas = (kind) => propC[kind] ??= (() => { const sp = Pip.Props.sprite(kind); if (!sp) return null; return { c: R.toCanvas({ w: sp.w, h: sp.h, px: sp.px }), ...sp }; })();
    // ---- Pip's frames, drawn once each (the face of the moment is part of the key)
    function frameOf(pcx = pc) {
      const f = pcx.frame(), key = f.key + "|" + f.dir;
      let c = frames.get(key);
      if (!c) {
        const an = A.get(f.anim), fr = an?.frames[Math.min(f.fi, an.frames.length - 1)];
        const p = { ...(fr?.p ?? {}), ...f.over };
        const out = R.render(p, { dir: f.dir, key: null });
        c = { c: R.toCanvas(out), ax: out.ax, ay: out.ay, anchors: out.anchors };
        frames.set(key, c); if (frames.size > 1500) frames.delete(frames.keys().next().value);
      }
      return c;
    }
    // ---- world ↔ screen
    const sx = (x) => Math.round(x - camX + W / 2), sy = (y) => Math.round(y - camY + H * 0.56);
    function toScreen(x, y, z = 0) { const r = cv.getBoundingClientRect(); return { x: (sx(x)) / W * r.width, y: (sy(y) - z) / H * r.height }; }
    function toWorld(cx, cy) { const r = cv.getBoundingClientRect(); const X = (cx - r.left) / r.width * W, Y = (cy - r.top) / r.height * H; return { x: X + camX - W / 2, y: Y + camY - H * 0.56 }; }

    // ---- effects
    function spawn(o) { parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, t: 0, type: "dust", c: "#d8d0f0", s: 1, ...o }); if (parts.length > 400) parts.shift(); }
    function fx(kind, d = {}) {
      const x = d.x ?? pc.x, y = d.y ?? pc.y;
      switch (kind) {
        case "dust": for (let i = 0; i < (d.n ?? 3); i++) spawn({ x: x + rnd(-5, 5), y: y + rnd(-2, 2), z: rnd(0, 2), vx: rnd(-22, 22), vy: rnd(-6, 6), vz: rnd(5, 18), life: rnd(0.3, 0.5), type: "dust", s: rnd(1, 2.4) }); break;
        case "hit": {
          for (let i = 0; i < 5 + d.pow * 3; i++) spawn({ x: d.x, y: d.y, z: d.z, vx: rnd(-45, 45) - d.dir[0] * 25, vy: rnd(-18, 18), vz: rnd(10, 55), life: rnd(0.4, 0.75), type: "straw", c: pick(["#f6dd92", "#e2c070", "#fbe9b4"]) });
          spawn({ x: d.x, y: d.y, z: d.z, life: 0.16, type: "spark", s: d.pow });
          words.push({ text: d.word, x: d.x, y: d.y, z: d.z + 10, t: 0, big: d.fin, color: d.fin ? "#ffb35c" : "#fff1a8" });
          shake = Math.max(shake, d.shake ?? 1);
          if (d.combo > 1) combo = { n: d.combo, t: 1.4 };
          break;
        }
        case "shake": shake = Math.max(shake, d.k ?? 1); break;
        case "ring": spawn({ x, y, life: 0.35, type: "ring" }); break;
        case "sweat": for (let i = 0; i < (d.n ?? 2); i++) spawn({ x: x + rnd(-6, 6), y, z: pc.z + rnd(26, 34), vx: rnd(-30, 30), vz: rnd(15, 40), life: 0.6, type: "drop", c: "#9fdcff" }); break;
        case "sparkle": for (let i = 0; i < (d.n ?? 3); i++) spawn({ x: x + rnd(-12, 12), y, z: pc.z + rnd(14, 36), vz: 8, life: 0.6, type: "sparkle", c: "#fff1a8" }); break;
        case "notes": for (let i = 0; i < (d.n ?? 1); i++) spawn({ x: x + rnd(-6, 8), y, z: pc.z + 36, vz: 14, vx: rnd(-8, 8), life: 1.3, type: "note", c: pick(["#fff1a8", "#c3b4ff", "#9fdcff"]) }); break;
        case "song": for (let i = 0; i < 3; i++) setTimeout(() => fx("notes", {}), i * 400); break;
        case "speck": spawn({ x: x + (pc.dir.includes("W") ? -4 : 4), y, z: pc.z + 18, vx: (pc.dir.includes("W") ? -1 : 1) * 70, vz: 40, life: 0.8, type: "speck", c: "#9ad46a" }); break;
        case "word": words.push({ text: d.text, x, y, z: pc.z + 46, t: 0, small: d.small, color: "#ffffff" }); break;
        case "locked": words.push({ text: `${d.what ?? "That"}: later!`, x, y, z: pc.z + 46, t: 0, small: true, color: "#c3b4ff" }); break;
        default: break;
      }
    }
    let combo = null;
    // ---- the sky: Dayspring's night, with stars and slow aurora ribbons
    const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * 0.9, p: Math.random() * 6, s: Math.random() < 0.15 ? 2 : 1 }));
    function sky(horizon) {
      if (scene?.sky) return scene.sky(ctx, W, H, horizon, t, camX);
      const g = ctx.createLinearGradient(0, 0, 0, Math.max(10, horizon));
      g.addColorStop(0, "#090c22"); g.addColorStop(0.55, "#1b1d50"); g.addColorStop(1, "#4a3c8e");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, Math.max(0, horizon) + 2);
      for (const s of stars) { const a = 0.45 + 0.55 * Math.sin(t * 1.3 + s.p); if (s.y * horizon > horizon - 6) continue; ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = "#eef0ff"; ctx.fillRect(Math.round(s.x * W), Math.round(s.y * horizon), s.s, s.s); }
      ctx.globalAlpha = 1;
      for (const [k, col] of [[0, "rgba(124,140,255,0.16)"], [1, "rgba(167,139,250,0.14)"], [2, "rgba(103,232,249,0.08)"]]) {
        ctx.fillStyle = col;
        for (let x = 0; x < W; x += 2) { const y = horizon * (0.28 + k * 0.12) + Math.sin(x * 0.02 + t * 0.25 + k * 2) * 8 + Math.sin(x * 0.007 - t * 0.1) * 6; ctx.fillRect(x, Math.round(y), 2, 5 + k); }
      }
      // distant hills
      ctx.fillStyle = "#231f4e"; for (let x = 0; x < W; x++) { const wx = x + camX * 0.3; const h = 10 + 6 * Math.sin(wx * 0.013) + 4 * Math.sin(wx * 0.031); ctx.fillRect(x, Math.round(horizon - h), 1, Math.round(h) + 1); }
    }
    // ---- the HUD
    const hud = { ghost: {}, gT: {}, show: true, blink: 0 };
    function drawHud(dt) {
      if (!hud.show) return;
      let y = 5;
      const bars = HUD_BARS.filter((b) => b.enabled);
      const hands = pc.weapon ? `Hands: ${pc.weapon.name} T${pc.weapon.tier}` : "", hh = hands ? 8 : 0, bw0 = Math.max(88, hands ? textW(hands) + 8 : 0);
      ctx.fillStyle = "rgba(9,12,34,.72)"; ctx.fillRect(3, 3, bw0, bars.length * 11 + 3 + hh);
      ctx.fillStyle = "rgba(185,195,255,.35)"; ctx.fillRect(3, 3, bw0, 1); ctx.fillRect(3, 3 + bars.length * 11 + 2 + hh, bw0, 1);
      if (hands) text(ctx, hands, 6, 5 + bars.length * 11, "#ffd27a", 1);
      for (const b of bars) {
        const v = b.value(pc), m = b.max(pc), f = Math.max(0, Math.min(1, v / m));
        // the white "just lost" segment drains after a short pause
        if (hud.ghost[b.id] == null || f > hud.ghost[b.id]) hud.ghost[b.id] = f;
        if (f < hud.ghost[b.id]) { hud.gT[b.id] = (hud.gT[b.id] ?? 0) + dt; if (hud.gT[b.id] > 0.45) hud.ghost[b.id] = Math.max(f, hud.ghost[b.id] - dt * 0.6); } else hud.gT[b.id] = 0;
        const icon = ICONS[b.icon];
        icon.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === ".") return; ctx.fillStyle = ch === "w" ? "#ffffff" : b.id === "stamina" ? "#ffd27a" : b.color; ctx.fillRect(6 + i, y + j - 1, 1, 1); }));
        const bx = 15, bw = 44;
        ctx.fillStyle = "#1d1630"; ctx.fillRect(bx - 1, y - 1, bw + 2, 7);
        ctx.fillStyle = "#2a2650"; ctx.fillRect(bx, y, bw, 5);
        let col = b.color;
        if (b.id === "stamina") { col = pc.exhausted ? (Math.floor(t * 6) % 2 ? b.out : "#9c2f4a") : f < pc.stats.lowStamina / m ? b.low : b.color; }
        ctx.fillStyle = "#ffffff"; ctx.fillRect(bx, y, Math.round(bw * hud.ghost[b.id]), 5);
        ctx.fillStyle = col; ctx.fillRect(bx, y, Math.round(bw * f), 5);
        ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(bx, y, Math.round(bw * f), 1);
        text(ctx, `${Math.round(v)}/${m}`, bx + bw + 4, y, "#eef0ff", 1);
        y += 11;
      }
    }
    // ---- one frame
    let lookX = 0, lookY = 0;
    function draw(dt) {
      t += dt; fit();
      // the camera: Pip stays in the middle; a little look-ahead toward where he's heading, gently
      // the camera: locked on Pip, in whole pixels; at the world's edges it stops (Pip walks on to the edge, the view never
      // shows past the world). In the tutorial's sky arena it simply follows him.
      camX = Math.round(pc.x); camY = Math.round(pc.y);
      if (!arena) {
        const top = BOUNDS.y0 - (BOUNDS.sky ?? 0) + H * 0.56, bottom = BOUNDS.y1 - H * 0.44, left = BOUNDS.x0 + W / 2, right = BOUNDS.x1 - W / 2;
        camX = left > right ? Math.round((BOUNDS.x0 + BOUNDS.x1) / 2) : Math.round(Math.max(left, Math.min(right, camX)));
        camY = top > bottom ? Math.round((BOUNDS.y0 + BOUNDS.y1) / 2) : Math.round(Math.max(top, Math.min(bottom, camY)));
      }
      void lookX; void lookY;
      const ox = shake ? Math.round(rnd(-shake, shake)) : 0, oy = shake ? Math.round(rnd(-shake, shake)) : 0;
      shake = Math.max(0, shake - dt * 12);
      ctx.save(); ctx.translate(ox, oy);
      const horizon = sy(BOUNDS.y0);
      ctx.fillStyle = "#141638"; ctx.fillRect(-4, -4, W + 8, H + 8);
      if (arena) {
        // the tutorial: Dayspring's living sky all around, and just the glowing patch of ground he stands on
        sky(H + 60);
        const ex = sx(PRACTICE.x), ey = sy(PRACTICE.y);
        for (let k = 8; k >= 1; k--) { ctx.fillStyle = k > 4 ? "#1f1b4c" : "#2a2560"; ctx.beginPath(); ctx.ellipse(ex, ey + k, PRACTICE.rx + 3, PRACTICE.ry + 2, 0, 0, Math.PI * 2); ctx.fill(); }
        const glow = ctx.createRadialGradient(ex, ey + 10, PRACTICE.rx * 0.6, ex, ey + 10, PRACTICE.rx * 1.5);
        glow.addColorStop(0, `rgba(124,140,255,${0.12 + 0.05 * Math.sin(t * 1.5)})`); glow.addColorStop(1, "rgba(124,140,255,0)");
        ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
        ctx.save(); ctx.beginPath(); ctx.ellipse(ex, ey, PRACTICE.rx + 3, PRACTICE.ry + 2, 0, 0, Math.PI * 2); ctx.clip();
        ctx.drawImage(ground, sx(BOUNDS.x0), sy(BOUNDS.y0)); ctx.restore();
      } else {
        if (horizon > 0) sky(horizon);
        ctx.drawImage(ground, sx(BOUNDS.x0), sy(BOUNDS.y0));
      }
      // the practice patch's rim breathes
      ctx.strokeStyle = `rgba(185,195,255,${0.18 + 0.12 * Math.sin(t * 2)})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(sx(PRACTICE.x) + 0.5, sy(PRACTICE.y) + 0.5, PRACTICE.rx + 3, PRACTICE.ry + 2, 0, 0, Math.PI * 2); ctx.stroke();
      // shadows
      const shadow = (x, y, w) => { ctx.fillStyle = "rgba(10,8,30,.35)"; ctx.beginPath(); ctx.ellipse(sx(x), sy(y), w, Math.max(1.5, w * 0.36), 0, 0, Math.PI * 2); ctx.fill(); };
      for (const o of world.all()) if (!o.held && o.kind !== "bed") shadow(o.x, o.y, o.kind === "dummy" ? 8 : o.kind === "chair" ? 9 : o.kind === "tree" ? 13 : o.kind === "bush" ? 9 : 4);
      shadow(pc.x, pc.y, Math.max(4, 9 - pc.z * 0.12));
      for (const p of parts) if (p.type === "dust" && p.z < 1) drawPart(p);
      // everything standing, sorted by where it stands on the ground
      const lying = pc.state === "lying" || pc.state === "lieDown" || pc.state === "getUp";
      const tucked = lying && pc.using?.kind === "bed" && reclined();
      const ents = [];
      for (const o of world.all()) { if (o.held) continue; ents.push({ y: o.kind === "bed" ? o.y - 20 : o.kind === "chair" && pc.using === o ? pc.y - 0.5 : o.y, d: () => drawProp(o) }); }
      ents.push({ y: lying ? pc.y + 0.5 : pc.y, d: drawPip });
      if (tucked) ents.push({ y: pc.y + 1, d: () => drawBlanket(pc.using) });
      ents.sort((a, b) => a.y - b.y).forEach((e) => e.d());
      for (const p of parts) if (!(p.type === "dust" && p.z < 1)) drawPart(p);
      for (const w of words) { const k = w.t / 0.8, y = sy(w.y) - w.z - k * 12; ctx.globalAlpha = Math.max(0, 1 - k * k); text(ctx, w.text, Math.round(sx(w.x) - textW(w.text, w.big ? 2 : 1) / 2), Math.round(y), w.color, w.big ? 2 : 1); ctx.globalAlpha = 1; }
      ctx.restore();
      if (combo && combo.n > 1) { text(ctx, `${combo.n} hits`, W - textW(`${combo.n} hits`, 2) - 6, 6, "#ffd27a", 2); combo.t -= dt; if (combo.t <= 0) combo = null; }
      drawHud(dt);
      // the world ticking
      for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (["straw", "drop", "speck"].includes(p.type)) { p.vz -= 300 * dt; if (p.z < 0) { p.z = 0; p.vz = 0; p.vx *= 0.4; p.vy *= 0.4; } } if (p.type === "dust") { p.vx *= 0.9; p.vy *= 0.9; p.vz *= 0.9; } }
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].t > parts[i].life) parts.splice(i, 1);
      for (let i = words.length - 1; i >= 0; i--) { words[i].t += dt; if (words[i].t > 0.8) words.splice(i, 1); }
      for (const o of world.all()) { if (o.kind === "dummy") { o.wv = (o.wv ?? 0) + (-(o.wobble ?? 0) * 80 - (o.wv ?? 0) * 6) * dt; o.wobble = (o.wobble ?? 0) + o.wv * dt; if (o.flash > 0) o.flash -= dt; if (o.squish > 0) o.squish -= dt * 4; } }
      // Z's only while asleep; sweat while out of breath
      if ((pc.state === "sleep" || (pc.state === "lying" && pc.anim === "lieSleep")) && Math.random() < dt * 1.1) spawn({ x: pc.x + (pc.state === "lying" ? -14 : 4), y: pc.y, z: pc.z + (pc.state === "lying" ? 12 : 26), vz: 10, vx: 7, life: 1.6, type: "zzz", c: "#e8f0ff" });
      if ((pc.state === "pant" || (pc.exhausted && Math.random() < 0.3)) && Math.random() < dt * 3) fx("sweat", { n: 1 });
      if (pc.mood === "cry" && Math.random() < dt * 6) for (const s of [-1, 1]) spawn({ x: pc.x + s * 3, y: pc.y, z: pc.z + 30, vx: s * rnd(10, 22), vz: rnd(10, 25), life: 0.5, type: "drop", c: "#9fdcff" });
      if (pc.mood === "excited" && Math.random() < dt * 4) fx("sparkle", { n: 1 });
      if (pc.mood === "angry" && Math.random() < dt * 3) spawn({ x: pc.x + rnd(-6, 6), y: pc.y, z: pc.z + 44, vz: 16, vx: rnd(-8, 8), life: 0.45, type: "steam", c: "#f2eee8" });
    }
    function drawPip() {
      const fr = frameOf();
      const x = sx(pc.x) - fr.ax, y = sy(pc.y) - Math.round(pc.z) - fr.ay;
      ctx.drawImage(fr.c, x, y);
      pip.lastFrame = fr; pip.lastXY = [x, y];
      // a carried thing, held in front (or behind, facing away)
      if (pc.carrying) {
        const sp = propCanvas(pc.carrying.kind); if (sp) {
          const a = fr.anchors, hx = (a.handL.x + a.handR.x) / 2, hy = (a.handL.y + a.handR.y) / 2;
          if (pc.dir.includes("N")) { ctx.globalCompositeOperation = "destination-over"; }
          ctx.drawImage(sp.c, Math.round(x + hx - sp.ax), Math.round(y + hy - sp.ay + 3));
          ctx.globalCompositeOperation = "source-over";
        }
      }
    }
    const pip = {};
    function drawProp(o) {
      if (o.kind === "dummy") return drawDummy(o);
      const sp = propCanvas(o.kind); if (!sp) return;
      ctx.drawImage(sp.c, sx(o.x) - sp.ax, sy(o.y) - sp.ay);
      if (o.kind === "bed" && !(pc.using === o && (pc.state === "lying" || pc.state === "lieDown" || pc.state === "getUp") && reclined())) drawBlanket(o);
    }
    // is Pip's current frame lying back (more than halfway to flat)? the blanket covers him only then
    function reclined() { const f = pc.frame(), p = A.get(f.anim)?.frames[Math.min(f.fi, (A.get(f.anim)?.frames.length ?? 1) - 1)]?.p; return Boolean(p && p.rot && p.rot[0] < -0.9); }
    function drawBlanket(o) { const sp = propCanvas("blanket"); if (sp) ctx.drawImage(sp.c, sx(o.x) - sp.ax, sy(o.y) - sp.ay + (pc.using === o && pc.anim === "lieSleep" ? (Math.floor(t * 1.5) % 2) : 0)); }
    function drawDummy(o) {
      const sp = propCanvas("dummy"); if (!sp) return;
      const bx = sx(o.x) - sp.ax, by = sy(o.y) - sp.ay, sq = o.squish > 0 ? 1 : 0;
      for (let r = 0; r < sp.h; r++) {
        const fromBase = sp.ay - r, off = Math.round((o.wobble ?? 0) * Math.max(0, fromBase) * 0.5);
        ctx.drawImage(sp.c, 0, r, sp.w, 1, bx + off, by + r + (r < 24 ? sq : 0), sp.w, 1);
      }
      if (o.flash > 0) { ctx.globalCompositeOperation = "source-atop"; ctx.globalAlpha = 0.0; ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; }
    }
    function px(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); }
    function drawPart(p) {
      const k = 1 - p.t / p.life, x = sx(p.x), y = sy(p.y) - Math.round(p.z);
      switch (p.type) {
        case "dust": { const r = Math.round(p.s + (1 - k) * 2); ctx.globalAlpha = k * 0.8; px(x - r, y - r + 1, r * 2, r * 2 - 1, "#cfc8ec"); px(x - r + 1, y - r, r * 2 - 2, r * 2 + 1, "#cfc8ec"); ctx.globalAlpha = 1; break; }
        case "straw": px(x, y, 2, 1, p.c); px(x + 1, y - 1, 1, 1, p.c); break;
        case "spark": { const r = Math.round(4 + (1 - k) * 6 * (p.s || 1)); ctx.fillStyle = "#fff1a8"; for (let a = 0; a < 8; a++) { const ang = a * Math.PI / 4; ctx.fillRect(x + Math.round(Math.cos(ang) * r), y + Math.round(Math.sin(ang) * r), 2, 2); } px(x - 1, y - 3, 3, 7, "#ffb35c"); px(x - 3, y - 1, 7, 3, "#ffb35c"); px(x - 1, y - 1, 3, 3, "#ffffff"); break; }
        case "ring": { const rx = Math.round(6 + (1 - k) * 24); ctx.strokeStyle = "#e8e2ff"; ctx.globalAlpha = k; ctx.beginPath(); ctx.ellipse(x + 0.5, y + 0.5, rx, rx * 0.42, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; break; }
        case "drop": px(x, y, 1, 2, p.c); px(x, y - 1, 1, 1, "#ffffff"); break;
        case "speck": px(x, y, 2, 2, p.c); break;
        case "sparkle": ctx.globalAlpha = k; px(x, y - 2, 1, 5, p.c); px(x - 2, y, 5, 1, p.c); px(x, y, 1, 1, "#ffffff"); ctx.globalAlpha = 1; break;
        case "steam": ctx.globalAlpha = k * 0.8; px(x - 1, y - 1, 3, 3, p.c); ctx.globalAlpha = 1; break;
        case "zzz": { ctx.globalAlpha = Math.min(1, k * 2); const s = p.t > p.life * 0.5 ? 2 : 1; ctx.fillStyle = p.c; ctx.fillRect(x, y, 3 * s, 1); ctx.fillRect(x + 2 * s, y + 1, 1, s); ctx.fillRect(x + s, y + s + 1, 1, 1); ctx.fillRect(x, y + 2 * s + 1, 3 * s, 1); ctx.globalAlpha = 1; break; }
        case "note": ctx.globalAlpha = Math.min(1, k * 2); px(x, y, 1, 4, p.c); px(x - 2, y + 3, 2, 2, p.c); px(x + 1, y, 2, 1, p.c); ctx.globalAlpha = 1; break;
        default: break;
      }
    }
    return {
      draw, fx, toScreen, toWorld, hud, frameOf, fit, pip,
      get scale() { return S; }, get size() { return { W, H }; }, get cam() { return { x: camX, y: camY }; },
      snapCamera() { camX = Math.round(pc.x); camY = Math.round(pc.y); },
      get bounds() { return BOUNDS; }, get practice() { return PRACTICE; },
      get arena() { return arena; }, set arena(v) { arena = Boolean(v); },
      // keep Pip on the ground: the patch in the tutorial, the field otherwise
      keepIn(p) {
        if (arena) { const dx = (p.x - PRACTICE.x) / (PRACTICE.rx - 6), dy = (p.y - PRACTICE.y) / (PRACTICE.ry - 4), d = Math.hypot(dx, dy); if (d > 1) { p.x = PRACTICE.x + dx / d * (PRACTICE.rx - 6); p.y = PRACTICE.y + dy / d * (PRACTICE.ry - 4); } }
        else { p.x = Math.max(BOUNDS.x0 + 8, Math.min(BOUNDS.x1 - 8, p.x)); p.y = Math.max(BOUNDS.y0 + 12, Math.min(BOUNDS.y1 - 4, p.y)); }
      },
      parts, words, HUD_BARS,
    };
  }
  Pip.World = { renderer, BOUNDS: DEFAULT_BOUNDS, PRACTICE: DEFAULT_PRACTICE, HUD_BARS, text, textW, FONT };
})(typeof window !== "undefined" ? window : globalThis);
