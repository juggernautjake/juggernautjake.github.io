// Bubblegum: while Pip wears anything knitted from bubblegum yarn (a wardrobe piece with gum: true; shared/basket-knits.js
// sets it on every wearable that needs bubblegum yarn, basket-art.js carries it onto the wardrobe item), every so often
// he chews (the jaw working ~2 s, a soft squishy chomp) and sometimes blows a big pink bubble from his lips (~1.5 s,
// bigger than his head at the end, shiny, wobbling), which then POPS (a pink splat on his face, a blink, maybe a giggle)
// or gets sucked back in. Only while he's idle or walking about (never mid-attack, talking, eating, sleeping, in a
// special move or a cutscene).
// Everything is shared state timed by game.t, so the style switch is clean at any moment:
//   pc.gum = { phase: "chew" | "blow" | "pop" | "suck", t0, dur, size (bubble radius in head radii), s0, blow, pops, giggle }
//   the mouth: pc.frame().over.mouth = chew1 | chew2 | gumBlow | gumSplat (3D rig MOUTHS in engine/rig.js; the 2D face
//   suffix +g1/+g2/+gb/+gs in art2d/pip-art.js, via Gum.face2d) · the bubble: Gum.draw3d / Gum.draw2d at the mouth anchor
//   (3D: the rig frame's anchors.mouth; 2D: the sprite canvas's .mouth).
//   Village.Gum.install(game) → game.gum { tick(dt), wearing(), debug(end) } · pipGame.debugGum("pop" | "suck" | "chew")
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const CHEW = 2.0, CHOMP = 0.18, BLOW = 1.5, POP = 0.9, SUCK = 0.45, MAX = 1.35;   // seconds; MAX: the bubble's radius in head radii
  const FREE_STATES = new Set(["idle", "walk", "run", "goto"]), FREE_ANIMS = new Set(["idle", "walk", "run", "tiptoe"]);
  const MOUTH_2D = { chew1: "+g1", chew2: "+g2", gumBlow: "+gb", gumSplat: "+gs" };
  const SIDE = { E: 1, SE: 0.6, S: 0, SW: -0.6, W: -1, NE: 1, NW: -1, N: 0 };
  let G = null;   // the game (for the draw helpers)

  function install(game) {
    const pc = game.pc; if (!pc || game.gum) return game.gum;
    G = game;
    let nextAt = null;
    const wearing = () => { const w = game.wardrobe; if (!w) return false; for (const k of Object.values(w.worn)) if (V.Wardrobe.ITEMS[k]?.gum) return true; return false; };
    // free to chew: idle or walking about, nothing else going on
    const free = () => FREE_STATES.has(pc.state) && FREE_ANIMS.has(pc.anim) && !game.special && !pc.eating && !pc.trying && !game.cutscene?.playing && !(game.bow?.state && game.bow.state !== "idle");
    const quiet = () => !pc.talk && pc.voiceLevel == null;
    const facingAway = () => String(pc.dir).includes("N");
    const A = () => game.audio;
    const at = () => ({ x: pc.x, y: pc.y });
    const snd = {
      chomp() { const a = A(); if (!a) return; a.sfx?.("nom", { ...at(), k: 0.28, rate: rnd(1.1, 1.3) }); a.noise?.({ dur: 0.09, vol: 0.012, type: "lowpass", f0: 700, f1: 260, q: 3 }); },
      blow() { A()?.noise?.({ dur: BLOW * 0.9, vol: 0.008, type: "bandpass", f0: 900, f1: 500, q: 1.5, attack: 0.3 }); },
      pop() { const a = A(); if (!a) return; a.tone?.({ type: "sine", f0: 380, f1: 1500, dur: 0.05, vol: 0.06 }); a.noise?.({ dur: 0.06, vol: 0.05, type: "highpass", f0: 1800, q: 0.7 }); a.sfx?.("pop", { ...at(), k: 0.8 }); },
      slurp() { A()?.noise?.({ dur: SUCK, vol: 0.012, type: "bandpass", f0: 500, f1: 1400, q: 4, attack: 0.05 }); },
      giggle() { A()?.laugh?.("pip", { ...at(), n: 3 }); },
    };
    const end = () => { pc.gum = null; nextAt = game.t + rnd(12, 28); };
    function start(o = {}) {
      pc.gum = { phase: "chew", t0: game.t, dur: o.dur ?? CHEW, size: 0, s0: 0, blow: o.blow ?? Math.random() < 0.5, pops: o.pops ?? Math.random() < 0.7, giggle: Math.random() < 0.55, n: -1 };
    }
    function phase(p) { const g = pc.gum; g.phase = p; g.t0 = game.t; g.n = -1; if (p === "pop") { g.s0 = Math.max(g.size, 0.25); g.size = 0; snd.pop(); } else if (p === "suck") { g.s0 = g.size; snd.slurp(); } else if (p === "blow") snd.blow(); }
    function tick() {
      const t = game.t, g = pc.gum;
      if (!wearing()) { if (g) pc.gum = null; nextAt = null; return; }
      if (nextAt == null) nextAt = t + rnd(4, 9);
      if (!g) { if (t >= nextAt && free() && quiet() && !facingAway()) start(); return; }
      const k = t - g.t0;
      // (chewing is his fidget for now: the next idle fidget waits until the gum's done)
      if (pc.state === "idle" && typeof pc.fidgetAt === "number" && pc.fidgetAt - pc.idleT < 1) pc.fidgetAt = pc.idleT + 1;
      // busy now (an attack, a jump, eating, a special…): a bubble pops, chewing just stops
      if (!free()) { if (g.phase === "blow" && g.size > 0.3) phase("pop"); else if (!(g.phase === "pop" && k < 0.32)) end(); return; }
      if ((g.phase === "chew" || g.phase === "blow") && !quiet()) return end();   // (he talks: the gum goes in his cheek)
      if (g.phase === "chew") {
        const n = Math.floor(k / CHOMP); if (n !== g.n) { g.n = n; if (n % 2 === 1) snd.chomp(); }
        if (k >= g.dur) { if (g.blow && !facingAway()) phase("blow"); else end(); }
      } else if (g.phase === "blow") {
        g.size = MAX * ease(Math.min(1, k / BLOW)) * (0.9 + 0.1 * Math.min(1, k / BLOW));
        if (facingAway()) phase("pop");
        else if (k >= BLOW + 0.15) phase(g.pops ? "pop" : "suck");
      } else if (g.phase === "pop") {
        if (g.giggle && g.n < 0 && k > 0.35) { g.n = 1; snd.giggle(); }
        if (k >= POP) end();
      } else if (g.phase === "suck") {
        g.size = g.s0 * (1 - ease(k / SUCK));
        if (k >= SUCK) { g.size = 0; end(); }
      }
    }
    // the face of the moment: the jaw working, lips round on the gum, the splat (with a blink just after the pop)
    function mouthNow() {
      const g = pc.gum; if (!g || !quiet() || !free()) return null;
      const k = game.t - g.t0;
      if (g.phase === "chew") return { mouth: Math.floor(k / CHOMP) % 2 ? "chew2" : "chew1" };
      if (g.phase === "blow") return { mouth: k < 0.12 ? "chew1" : "gumBlow" };
      if (g.phase === "suck") return { mouth: k < SUCK * 0.7 ? "gumBlow" : "chew2" };
      if (g.phase === "pop") return { mouth: "gumSplat", blink: k > 0.04 && k < 0.24 };
      return null;
    }
    const _frame = pc.frame;
    pc.frame = () => {
      const f = _frame(), m = pc.gum ? mouthNow() : null;
      if (m) { f.over.mouth = m.mouth; if (m.blink) f.over.eyes = "blink"; f.key += "|g" + m.mouth + (m.blink ? "b" : ""); }
      return f;
    };
    // debugging: blow one now (end: "pop" | "suck"; "chew" just chews)
    function debug(how = "pop") {
      if (!wearing()) { const w = game.wardrobe; const id = "bubbleBeanie"; if (w && V.Wardrobe.ITEMS[id]) { w.wear(id); } }
      start({ dur: how === "chew" ? CHEW : 0.6, blow: how !== "chew", pops: how !== "suck" });
      return pc.gum;
    }
    game.debugGum = debug;
    return (game.gum = { tick, wearing, debug, mouthNow });
  }

  // ---- the bubble (both styles): drawn at the mouth anchor, radius in canvas px from the head's size in that style
  function bubble(ctx, mx, my, headR) {
    const g = G?.pc?.gum; if (!g) return;
    const t = G.t, side = SIDE[G.pc.dir] ?? 0;
    if (g.phase === "blow" || g.phase === "suck") {
      const r = g.size * headR; if (r < 0.6) { ctx.fillStyle = "#ff8ac8"; ctx.fillRect(Math.round(mx + side), Math.round(my), 1, 1); return; }
      const w = Math.sin(t * 11 + 1.3) * 0.06 * Math.min(1, r / 3), rx = r * (1 + w), ry = r * (1 - w);
      const cx = mx + side * r * 0.85, cy = my - r * 0.1;
      const X0 = Math.round(cx), Y0 = Math.round(cy), RY = Math.max(1, Math.round(ry));
      ctx.globalAlpha = 0.86;
      for (let yy = -RY; yy <= RY; yy++) {
        const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy / (ry + 0.35)) ** 2))); if (half <= 0 && Math.abs(yy) === RY) continue;
        ctx.fillStyle = "#ff8ac8"; ctx.fillRect(X0 - half, Y0 + yy, half * 2 + 1, 1);
        ctx.fillStyle = "#e2609e"; ctx.fillRect(X0 - half, Y0 + yy, 1, 1); ctx.fillRect(X0 + half, Y0 + yy, 1, 1);   // the rim
        if (yy > RY * 0.35) { ctx.fillStyle = "#f474b4"; ctx.fillRect(X0 - half + 1, Y0 + yy, half * 2 - 1 > 0 ? half * 2 - 1 : 0, 1); }   // a little shade underneath
      }
      ctx.fillStyle = "#e2609e"; { const hT = Math.max(0, Math.round(rx * 0.45)); ctx.fillRect(X0 - hT, Y0 - RY, hT * 2 + 1, 1); ctx.fillRect(X0 - hT, Y0 + RY, hT * 2 + 1, 1); }
      ctx.globalAlpha = 1;
      // the shine: a bright spot up and to the left, and a soft streak
      if (r >= 2) {
        const hx = Math.round(cx - rx * 0.42), hy = Math.round(cy - ry * 0.48), s = r >= 6 ? 2 : 1;
        ctx.fillStyle = "#ffffff"; ctx.fillRect(hx, hy, s, s);
        ctx.globalAlpha = 0.65; ctx.fillStyle = "#ffe0f0";
        if (r >= 4) { ctx.fillRect(hx + s + 1, hy - 1, Math.max(1, Math.round(r * 0.25)), 1); ctx.fillRect(hx - 1, hy + s + 1, 1, Math.max(1, Math.round(r * 0.2))); }
        if (r >= 6) ctx.fillRect(Math.round(cx + rx * 0.4), Math.round(cy + ry * 0.35), 1, 1);
        ctx.globalAlpha = 1;
      }
    } else if (g.phase === "pop") {
      const k = t - g.t0; if (k > 0.32) return;
      const r0 = g.s0 * headR, q = k / 0.32, cx = mx + side * r0 * 0.85, cy = my - r0 * 0.1;
      ctx.globalAlpha = 1 - q * 0.8;
      if (k < 0.06) { ctx.fillStyle = "#ffe0f0"; for (let a = 0; a < 16; a++) { const an = a / 16 * Math.PI * 2; ctx.fillRect(Math.round(cx + Math.cos(an) * r0), Math.round(cy + Math.sin(an) * r0), 1, 1); } }
      for (let i = 0; i < 8; i++) {
        const an = i / 8 * Math.PI * 2 + 0.4, d = r0 * (0.75 + q * 0.9), s = q < 0.5 && i % 2 === 0 ? 2 : 1;
        ctx.fillStyle = i % 3 === 0 ? "#e2609e" : "#ff8ac8";
        ctx.fillRect(Math.round(cx + Math.cos(an) * d), Math.round(cy + Math.sin(an) * d + q * q * r0 * 0.5), s, s);
      }
      ctx.globalAlpha = 1;
    }
  }
  // 3D: the rig frame's mouth anchor (fr drawn at x, y); head radius from the head and top anchors
  function draw3d(ctx, x, y, fr) {
    if (!G?.pc?.gum) return;
    const a = fr?.anchors; if (!a?.head) return;
    const m = a.mouth ?? { x: a.head.x, y: a.head.y + 4 };
    const headR = a.top ? Math.max(5, (a.head.y - a.top.y) * 0.8) : 9;
    bubble(ctx, x + m.x, y + m.y, headR);
  }
  // 2D: the sprite's mouth (art2d/pip-art.js keeps it on the canvas); the old-style head is 10 px wide
  function draw2d(ctx, X, Y, img) {
    if (!G?.pc?.gum) return;
    const m = img?.mouth ?? { x: 16 + Math.round((SIDE[G.pc.dir] ?? 0) * 4), y: 14 };
    bubble(ctx, X + m.x, Y + m.y, 5);
  }
  const face2d = (face, over) => (over && MOUTH_2D[over.mouth] ? face.replace(/\+t$/, "") + MOUTH_2D[over.mouth] : face);
  V.Gum = { install, draw3d, draw2d, face2d, bubble };
})(typeof window !== "undefined" ? window : globalThis);
