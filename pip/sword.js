// Dawnbringer, the sword from the relic chest (tools/treasure-spec.md "The sword"): the satchel thing, how it looks on the
// ground and in the satchel (both styles), its 3-hit combo (the controller's attacks: quick slash, rising backhand, then
// a spin and an ENCHANTED overhead strike), its stamina cost and power (game.swordStats), its effects (swing trails, the
// glowing blade, sparks, a burst ring and a flash on the enchanted hit) and sounds, and the moment he first holds it
// (game.swordMoment: the world dims, he lifts it to the sky in wonder, a fanfare). arms.js holds it in his hand or on his
// back like the club (equip / H / the hotbar / the weapon card).
// The effects live in shared state (game.sword.fx, game.sword.moment, all timed by game.t) and are drawn by ONE painter,
// Village.SwordFx.paint, called by both renderers with their own projection, so the two styles match exactly.
//   Village.Sword.install(game) → game.sword { fx, moment, onEvent, tick, drawn, sheathed } · game.swordStats(skill)
//   game.swordMoment() · game.debugGive("sword") (into the satchel and into his hand)
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, INV = V?.Inventory, An = P?.Anims;
  if (!V || !P || !INV) return;
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const MOVES = ["swordSlash1", "swordSlash2", "swordSlash3", "swordAir"];
  const isSwordAnim = (a) => MOVES.includes(a) || a === "swordRaise";

  // ---- the satchel thing, the thing in the yard, its name
  INV.ITEMS.sword = { name: "Dawnbringer", stack: 1, equip: true, weapon: "sword", lines: ["It hums when I hold it…", "Dawnbringer!"], hint: "Slash with J: three in a row, and the third one glows! Takes a lot of puff." };
  INV.STACK && (INV.STACK.sword = 1);
  if (P.Interact) {
    P.Interact.KINDS.sword = { actions: ["pickUp"], label: { pickUp: "Pick up Dawnbringer" }, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, weapon: true, glint: true };
    P.Interact.NAMES.sword = "Dawnbringer";
  }
  const PAL = { o: "#1d1630", s: "#eef3fb", S: "#9aa6c0", f: "#7d8aa8", G: "#f2c14a", g: "#b8862c", l: "#8a5a30", m: "#ff9a3c", w: "#ffffff" };
  // the satchel icon: tip up and to the right, the gold guard and the amber pommel at the bottom left
  const ICON = [".........o.", "........oso", ".......osSo", "......osSo.", ".o...osSo..", "oGo.osSo...", ".oGGsSo....", "..oGGo.....", ".olGoGo....", "omo..o....."];
  const _icon = INV.iconURL; let iconURL = "";
  INV.iconURL = (kind) => {
    if (kind !== "sword") return _icon(kind);
    if (iconURL || !root.document) return iconURL;
    const c = document.createElement("canvas"); c.width = 11; c.height = 10; const g = c.getContext("2d");
    ICON.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } }));
    return (iconURL = c.toDataURL());
  };
  // lying in the grass (the 3D style's sprite): blade to the right, a glint along the steel
  const GROUND = ["......G.................", ".....gGg................", "..G..gGg.sssssssssssss..", ".mGllGmGsffffffffffssssw", "..G..gGg.SSSSSSSSSSSSS..", ".....gGg................", "......G................."];
  if (P.Props) {
    let spr = null;
    const _sprite = P.Props.sprite.bind(P.Props);
    P.Props.sprite = (kind, state) => {
      if (kind !== "sword") return _sprite(kind, state);
      if (spr) return spr;
      const C = P.Props.canvas(26, 9); C.map(GROUND, 1, 1, PAL); C.outline();
      return (spr = { w: C.w, h: C.h, px: C.px, ax: 12, ay: 6 });
    };
  }
  // …and the old 2D style's little one (render2d outlines it like its apples and pebbles)
  const SMALL = { rows: ["...G.........", "mlGGssssssssw", "...GSSSSSSSS."], pal: PAL };
  if (V.KnitArt) { const h = V.KnitArt.has, s2 = V.KnitArt.small2d; V.KnitArt.has = (k) => k === "sword" || h(k); V.KnitArt.small2d = (k) => (k === "sword" ? SMALL : s2(k)); }

  // ---- the controller's weapon and its attacks (power: the club's swings are 1.6–2.8; the sword ≈3×, its finisher ≈5×)
  const C = P.Controller;
  C.ATK.swordSlash1 = { reach: 17, rad: 12, pow: 5, sfx: "hitM", words: ["Shing!", "Slash!", "Swish!"], voice: ["hya!", "hup!"], weapon: "sword" };
  C.ATK.swordSlash2 = { reach: 17, rad: 12, pow: 5.4, sfx: "hitM", words: ["Shaang!", "Slash!", "Whoosh!"], voice: ["ha!", "hyup!"], weapon: "sword" };
  C.ATK.swordSlash3 = { reach: 21, rad: 15, pow: 8.5, fin: true, sfx: "hitH", words: ["KA-SHING!", "SHAZAM!", "FWOOSH!"], voice: ["hi-YAH!", "hyaaa!"], weapon: "sword" };
  C.ATK.swordAir = { reach: 15, rad: 12, pow: 4.5, sfx: "hitM", words: ["Shing!", "Swish!"], voice: ["hup!"], air: true, weapon: "sword" };
  C.ITEMS.sword = { id: "sword", kind: "sword", name: "Dawnbringer", tier: 3, type: "weapon",
    stats: { power: { swordSlash1: 5, swordSlash2: 5.4, swordSlash3: 8.5, swordAir: 4.5 }, wobble: { swordSlash1: 7.5, swordSlash2: 8, swordSlash3: 12.5, swordAir: 6.5 } },
    moves: { stand: ["swordSlash1", "swordSlash2", "swordSlash3"], walk: ["swordSlash1", "swordSlash2", "swordSlash3"], run: "swordSlash1", air: "swordAir" },
    hold: { dir: [0.25, -0.75, 0.6] } };

  // ---- the painter (both styles): proj(x, y, z) → [canvas x, y]; k = canvas px per world px; tip2d: this style's own
  // drawn tip for the moment he lifts it (else the shared rig geometry)
  const PHI = { S: 0, SE: 45, E: 90, NE: 135, N: 180 }, MIRROR = { SW: "SE", W: "E", NW: "NE" };
  const PITCH = 16 * Math.PI / 180, CP = Math.cos(PITCH), SP = Math.sin(PITCH);
  // body space (rig units: x his right, y up, z forward) → screen offsets from his feet, as the rig's camera draws him
  function scr(q, dir) {
    const mir = MIRROR[dir], phi = (PHI[mir ?? dir] ?? 0) * Math.PI / 180, cf = Math.cos(phi), sf = Math.sin(phi);
    const wx = -q[0] * cf + q[2] * sf, wz = q[0] * sf + q[2] * cf;
    return [mir ? -wx : wx, -q[1] * CP + wz * SP];
  }
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const PIVOT = [0, 17, 0];
  function slerpPts(a, b, n) {
    const da = [a[0] - PIVOT[0], a[1] - PIVOT[1], a[2] - PIVOT[2]], db = [b[0] - PIVOT[0], b[1] - PIVOT[1], b[2] - PIVOT[2]];
    const la = Math.hypot(...da) || 1, lb = Math.hypot(...db) || 1, ua = da.map((v) => v / la), ub = db.map((v) => v / lb);
    const dot = Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2])), om = Math.acos(dot), so = Math.sin(om);
    const out = [];
    for (let i = 1; i <= n; i++) {
      const t = i / n, ka = so > 1e-3 ? Math.sin((1 - t) * om) / so : 1 - t, kb = so > 1e-3 ? Math.sin(t * om) / so : t, L = la + (lb - la) * t;
      out.push([PIVOT[0] + (ua[0] * ka + ub[0] * kb) * L, PIVOT[1] + (ua[1] * ka + ub[1] * kb) * L, PIVOT[2] + (ua[2] * ka + ub[2] * kb) * L]);
    }
    return out;
  }
  // the swing trail now: body-space points from tail to head, its glow and how faded it is (null: no trail)
  function trailNow(pc) {
    const an = An.get(pc.anim); if (!an || !MOVES.includes(pc.anim)) return null;
    const fr = an.frames, fi = Math.min(pc.fi, fr.length - 1);
    let s = -1; for (let j = fi; j >= 0; j--) if ((fr[j].p.sw ?? 0) >= 0.5) { s = j; break; }
    if (s < 0) return null;
    let b = s; while (b > 0 && (fr[b - 1].p.sw ?? 0) >= 0.3) b--;
    let e = s; while (e < fi && (fr[e + 1].p.sw ?? 0) >= 0.3) e++;
    let fade = 1;
    if (fi > e) { let ms = pc.at ?? 0; for (let j = e + 1; j < fi; j++) ms += fr[j].d; fade = 1 - ms / 150; if (fade <= 0) return null; }
    // (only the last moment of the swing: the keys that began within ~200 ms of now)
    const T = []; let acc = 0; for (let j = 0; j <= fi; j++) { T.push(acc); acc += fr[j].d; }
    const now = T[fi] + (pc.at ?? 0);
    const keys = []; for (let j = Math.max(0, b - 1); j <= e; j++) { if (now - T[j] > 210 && j < e) continue; const tp = An.swordTip(pc.anim, j); if (tp) keys.push(tp); }
    if (keys.length < 2) return null;
    const pts = [keys[0].tip];
    for (let j = 1; j < keys.length; j++) pts.push(...slerpPts(keys[j - 1].tip, keys[j].tip, 6));
    return { pts, glow: Math.max(...keys.map((k) => k.glow)), fade };
  }
  function paint(ctx, proj, k, game, W, H, tip2d = null) {
    const sw = game.sword; if (!sw) return;
    const pc = game.pc, t = game.t, gz = pc.z + (pc.ground ?? 0), feet = proj(pc.x, pc.y, gz);
    const dir = An.get(pc.anim)?.face ?? pc.dir;
    const at = (q) => { const o = scr(q, dir); return [feet[0] + o[0] * k, feet[1] + o[1] * k]; };
    const dot = (x, y, s, c, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = c; ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), Math.max(1, Math.round(s)), Math.max(1, Math.round(s))); };
    ctx.save();
    const m = sw.moment, me = m ? t - m.t0 : 0;
    // ---- the moment: the world dims round him (a soft dark vignette, clear around him)
    if (m) {
      const dim = 0.66 * smooth(0, 1.1, me) * (1 - smooth(4.5, 5.6, me));
      if (dim > 0.01) {
        const cx = feet[0], cy = feet[1] - 18 * k, R = Math.max(W, H);
        const g = ctx.createRadialGradient(cx, cy, 10 * k, cx, cy, R * 0.75);
        g.addColorStop(0, "rgba(14,10,36,0)"); g.addColorStop(0.12, `rgba(14,10,36,${dim * 0.55})`); g.addColorStop(1, `rgba(8,6,24,${dim})`);
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }
    }
    ctx.globalCompositeOperation = "lighter";
    // ---- the moment: the aura round him, rings rising off the ground, slow rays, motes drifting up
    if (m) {
      const aura = smooth(0.4, 2.2, me) * (1 - smooth(4.6, 5.6, me)), peak = Math.exp(-((me - 2.95) ** 2) / 0.08);
      if (aura > 0.01) {
        const cx = feet[0], cy = feet[1] - 16 * k, r = (24 + 2 * Math.sin(me * 5) + 14 * peak) * k;
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        g.addColorStop(0, `rgba(255,246,210,${0.2 * aura})`); g.addColorStop(0.35, `rgba(255,214,120,${0.16 * aura})`); g.addColorStop(0.7, `rgba(255,170,70,${0.12 * aura})`); g.addColorStop(1, "rgba(255,140,40,0)");
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
        for (let i = 0; i < 8; i++) {   // rays
          const a = i * Math.PI / 4 + me * 0.35, L = (26 + 10 * peak) * k * aura;
          for (let s = 6; s < L; s += 1.5 * Math.max(0.6, k)) dot(cx + Math.cos(a) * s, cy + Math.sin(a) * s * 0.8, Math.max(1, k), "#ffd27a", 0.22 * aura * (1 - s / L));
        }
        for (let j = 0; j < 8; j++) {   // rings off the ground
          const s0 = 0.5 + j * 0.62, e = me - s0; if (e < 0 || e > 1.3) continue;
          const rr = (6 + 26 * e) * k; ctx.globalAlpha = 0.5 * aura * (1 - e / 1.3); ctx.strokeStyle = j % 2 ? "#fff1b8" : "#ffc060"; ctx.lineWidth = Math.max(1, k * 1.2);
          ctx.beginPath(); ctx.ellipse(feet[0], feet[1] - e * 6 * k, rr, rr * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
        }
        for (let i = 0; i < 16; i++) {   // motes
          const ph = (hash(i) + me * (0.25 + 0.2 * hash(i + 9))) % 1, x = feet[0] + (Math.sin(i * 2.3 + me * 1.3) * 12 + (hash(i + 3) - 0.5) * 14) * k, y = feet[1] - ph * 56 * k;
          dot(x, y, Math.max(1, 1.6 * k), i % 3 ? "#ffe8a0" : "#ffffff", aura * Math.sin(ph * Math.PI));
        }
      }
    }
    // ---- the swing trail
    const tr = trailNow(pc);
    if (tr) {
      const ps = tr.pts.map(at), n = ps.length, hot = tr.glow > 0.5;
      const layers = hot ? [[3.6, "#ff7a2a", 0.5], [2.4, "#ffc860", 0.7], [1.2, "#fffbe8", 0.95]] : [[3.0, "#9cc8ff", 0.35], [1.4, "#ffffff", 0.85]];
      for (const [wd, col, al] of layers) for (let i = 1; i < n; i++) {
        const [x0, y0] = ps[i - 1], [x1, y1] = ps[i], u = i / (n - 1), steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.8));
        for (let s = 0; s < steps; s++) { const q = s / steps, uu = u - (1 - q) / (n - 1); dot(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, Math.max(1, wd * k * (0.25 + 0.75 * uu)), col, al * tr.fade * Math.max(0, uu) ** 1.3); }
      }
    }
    // ---- the enchanted blade: a warm aura along it (the blade itself is drawn glowing by the sprite)
    const fp = An.get(pc.anim)?.frames?.[pc.fi], glow = pc.weapon?.kind === "sword" && !pc.holstered ? fp?.p?.weapon?.glow ?? 0 : 0;
    if (glow > 0.15) {
      const tp = An.swordTip(pc.anim, pc.fi);
      if (tp) {
        const tS = at(tp.tip), bS = at(tp.base), b = tip2d ?? tS, a = [b[0] - tS[0] + bS[0], b[1] - tS[1] + bS[1]];
        for (let i = 0; i <= 4; i++) {
          const x = a[0] + (b[0] - a[0]) * i / 4, y = a[1] + (b[1] - a[1]) * i / 4, r = (4 + 1.5 * Math.sin(t * 20 + i)) * k * (0.6 + 0.4 * glow) * (m ? 0.8 : 1);
          const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,236,170,${(m ? 0.22 : 0.36) * glow})`); g.addColorStop(1, "rgba(255,120,30,0)");
          ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
        // the moment: a star at the tip and, from the peak, a beam of light up into the sky
        if (m) {
          const beam = smooth(2.75, 2.95, me) * (1 - smooth(4.3, 5.2, me)), star = (0.4 + 0.6 * glow) * (1 + 0.3 * Math.sin(t * 14));
          if (beam > 0.01) { const w = (3 + 2 * Math.exp(-((me - 2.95) ** 2) / 0.05)) * k * beam; const g = ctx.createLinearGradient(0, b[1], 0, 0); g.addColorStop(0, `rgba(255,250,225,${0.75 * beam})`); g.addColorStop(1, "rgba(255,210,120,0)"); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(b[0] - w / 2, 0, w, b[1]); }
          const L = 7 * k * star; for (let s = 0; s < L; s += Math.max(0.6, k * 0.8)) { const al = 0.9 * (1 - s / L); dot(b[0] + s, b[1], Math.max(1, k), "#fffbe8", al); dot(b[0] - s, b[1], Math.max(1, k), "#fffbe8", al); dot(b[0], b[1] + s, Math.max(1, k), "#fffbe8", al); dot(b[0], b[1] - s * 1.4, Math.max(1, k), "#fffbe8", al); }
          if (me > 2.9) for (let i = 0; i < 34; i++) {   // the shower of sparkles from the tip
            const e = me - 2.9 - hash(i + 40) * 0.25; if (e < 0 || e > 1.7) continue;
            const ang = -Math.PI / 2 + (hash(i) - 0.5) * 2.6, sp = (40 + 50 * hash(i + 7)) * k;
            const x = b[0] + Math.cos(ang) * sp * e, y = b[1] + Math.sin(ang) * sp * e + 60 * k * e * e;
            dot(x, y, Math.max(1, (i % 4 ? 1.2 : 2) * k), i % 3 ? "#ffe08a" : "#ffffff", 1 - e / 1.7);
          }
        }
      }
    }
    // ---- sparks, bursts, glints (game.sword.fx: world points, timed by game.t)
    for (const f of sw.fx) {
      const e = t - f.t0; if (e < 0 || e > f.life) continue; const q = 1 - e / f.life;
      if (f.type === "spark") { const p = proj(f.x + f.vx * e, f.y, f.z + f.vz * e - 70 * e * e); dot(p[0], p[1], Math.max(1, (f.big ? 2 : 1.2) * k), q > 0.5 ? "#fff1b0" : "#ff9a3c", q); }
      else if (f.type === "burst" || f.type === "ring") {
        const p = proj(f.x, f.y, f.z), big = f.type === "burst", rr = (big ? 5 + 38 * Math.sqrt(e / f.life) : 3 + 18 * e / f.life) * k;
        ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = q; ctx.strokeStyle = big ? "#ffe9a0" : "#ffa040"; ctx.lineWidth = Math.max(1, (big ? 2.2 : 1.2) * k);
        ctx.beginPath(); ctx.ellipse(p[0], p[1], rr, rr * (big ? 0.7 : 0.38), 0, 0, Math.PI * 2); ctx.stroke();
        if (big) { for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.2, r0 = rr * 0.5, r1 = rr * 1.15; for (let s = r0; s < r1; s += Math.max(0.6, k)) dot(p[0] + Math.cos(a) * s, p[1] + Math.sin(a) * s * 0.7, Math.max(1, k), "#ffd27a", q * (1 - (s - r0) / (r1 - r0))); }
          ctx.globalCompositeOperation = "lighter"; const g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], rr * 0.8); g.addColorStop(0, `rgba(255,250,220,${0.8 * q})`); g.addColorStop(1, "rgba(255,150,40,0)"); ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(p[0] - rr, p[1] - rr, rr * 2, rr * 2); }
        ctx.globalCompositeOperation = "lighter";
      } else if (f.type === "glint") {
        const p = proj(f.x, f.y, f.z), L = (3 + 7 * Math.sin(Math.min(1, e / f.life) * Math.PI)) * k;
        for (let s = 0; s < L; s += Math.max(0.6, k * 0.8)) { const al = q * (1 - s / L); dot(p[0] + s, p[1] - s * 0.3, Math.max(1, k), "#ffffff", al); dot(p[0] - s, p[1] + s * 0.3, Math.max(1, k), "#ffffff", al); dot(p[0] + s * 0.3, p[1] + s, Math.max(1, k), "#cfe6ff", al); dot(p[0] - s * 0.3, p[1] - s, Math.max(1, k), "#cfe6ff", al); }
      }
    }
    ctx.globalCompositeOperation = "source-over";
    // ---- flashes: the enchanted hit's, the moment's at its peak
    let fl = 0;
    for (const f of sw.fx) if (f.type === "flash") { const e = t - f.t0; if (e >= 0 && e < f.life) fl = Math.max(fl, f.a * (1 - e / f.life)); }
    if (m && me > 2.9 && me < 3.3) fl = Math.max(fl, 0.75 * (1 - (me - 2.9) / 0.4));
    if (fl > 0.01) { ctx.globalAlpha = fl; ctx.fillStyle = "#fff4d6"; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }

  // ---- the game side
  function install(game) {
    const { pc, world, inv, vil } = game;
    const vA = game.audio;
    const saved = store.get("pip-village-sword", null) ?? {};
    const sword = { fx: [], moment: null, met: Boolean(saved.met), pending: false, last: { anim: null, fi: -1 }, sparkT: 0 };
    game.sword = sword;
    const sfx = (n, at = pc, k = 1) => vA.sfx(n, { x: at.x, y: at.y, k });
    // how much puff a swing takes and how hard it hits: three swings empty the bar now; with practice (skill 0..10) a
    // swing costs down to half that. (game.swordSkill can grow later.)
    game.swordStats = (skill = game.swordSkill ?? 0) => {
      const s = Math.max(0, Math.min(1, (+skill || 0) / 10)), max = pc.stats.staminaMax;
      return { cost: max / 3 * (1 - 0.5 * s) + 1e-6, power: { ...C.ITEMS.sword.stats.power }, wobble: { ...C.ITEMS.sword.stats.wobble } };
    };
    C.ITEMS.sword.cost = () => game.swordStats().cost;
    const push = (f) => { sword.fx.push(f); if (sword.fx.length > 140) sword.fx.shift(); };
    // where the blade's tip is in the world now (its screen offset as a world point: 3D px are world px)
    const tipWorld = () => { const tp = An.swordTip(pc.anim, pc.fi); if (!tp) return null; const o = scr(tp.tip, An.get(pc.anim)?.face ?? pc.dir); return { x: pc.x + o[0], y: pc.y + 0.5, z: pc.z + (pc.ground ?? 0) - o[1] }; };
    sword.drawn = () => sfx("swordDraw");
    sword.sheathed = () => sfx("swordSheathe");
    // the controller's news: swings, hits
    sword.onEvent = (type, d) => {
      if (type === "pip.attack" && MOVES.includes(d?.move)) { if (d.move === "swordSlash3") sfx("swordHum"); else sfx("swordSwoosh", pc, d.move === "swordSlash2" ? 1.1 : 1); }
      if (type === "pip.hit" && d?.weapon === "sword") {
        const o = world.get(d.target); if (!o) return;
        const z = o.kind === "dummy" ? 16 : 30, v = pc.DV[pc.dir] ?? [0, 1];
        if (d.move === "swordSlash3") {
          push({ type: "burst", x: o.x - v[0] * 3, y: o.y + 0.5, z, t0: game.t, life: 0.5 }); push({ type: "flash", t0: game.t, life: 0.22, a: 0.42 });
          for (let i = 0; i < 18; i++) push({ type: "spark", x: o.x, y: o.y + 0.5, z, vx: (Math.random() - 0.5) * 120, vz: 20 + Math.random() * 70, t0: game.t, life: 0.5 + Math.random() * 0.4, big: i % 3 === 0 });
          sfx("swordShingH", o, 1.1);
        } else { push({ type: "glint", x: o.x - v[0] * 3, y: o.y + 0.5, z: z + 4, t0: game.t, life: 0.28 }); for (let i = 0; i < 5; i++) push({ type: "spark", x: o.x, y: o.y + 0.5, z, vx: (Math.random() - 0.5) * 80, vz: 20 + Math.random() * 40, t0: game.t, life: 0.35 }); sfx("swordShing", o); }
      }
    };
    // every frame: the moments inside the moves (the charge, the spin, the strike, the slam), sparks off the glowing
    // blade, old effects cleared, and the first-time moment when it's due
    sword.tick = (dt) => {
      const a = pc.anim, fi = pc.fi;
      if (isSwordAnim(a) && (a !== sword.last.anim || fi !== sword.last.fi)) {
        const from = a === sword.last.anim ? sword.last.fi + 1 : 0;
        for (let j = from; j <= fi; j++) {
          const ev = An.get(a)?.frames?.[j]?.ev;
          if (ev === "spin") sfx("swordSwoosh", pc, 1.3);
          else if (ev === "active" && a === "swordSlash3") sfx("swordWhoosh3");
          else if (ev === "slam") {
            const v = pc.DV[pc.dir] ?? [0, 1], x = pc.x + v[0] * 16, y = pc.y + v[1] * 11;
            push({ type: "ring", x, y, z: 0, t0: game.t, life: 0.45 });
            for (let i = 0; i < 10; i++) push({ type: "spark", x, y, z: 2, vx: (Math.random() - 0.5) * 90, vz: 30 + Math.random() * 50, t0: game.t, life: 0.45 + Math.random() * 0.3 });
            game.renderer?.fx("dust", { n: 7, x, y }); game.renderer?.fx("shake", { k: 1.3 });
          }
        }
      }
      sword.last.anim = a; sword.last.fi = fi;
      // sparks trailing off the enchanted blade
      const gl = isSwordAnim(a) && pc.weapon?.kind === "sword" ? An.get(a)?.frames?.[fi]?.p?.weapon?.glow ?? 0 : 0;
      if (gl > 0.5) { sword.sparkT -= dt; if (sword.sparkT <= 0) { sword.sparkT = a === "swordRaise" ? 0.07 : 0.03; const w = tipWorld(); if (w) push({ type: "spark", ...w, vx: (Math.random() - 0.5) * 50, vz: 10 + Math.random() * 35, t0: game.t, life: 0.4 + Math.random() * 0.3, big: Math.random() < 0.25 }); } }
      for (let i = sword.fx.length - 1; i >= 0; i--) if (game.t - sword.fx[i].t0 > sword.fx[i].life) sword.fx.splice(i, 1);
      if (sword.pending && !sword.moment && canStartMoment()) startMoment();
      if (sword.moment && game.t - sword.moment.t0 > 7) endMoment();   // (a safety net)
    };

    // ---- the first time he holds it: everything dims, he lifts it to the sky in wonder, a fanfare (≈5.5 s)
    const stageBusy = () => ["bedtime", "morning"].includes(vil.stage?.name);
    const canStartMoment = () => !stageBusy() && !game.busyMove() && !inv.isOpen && !game.story?.isOpen && !pc.carrying && ["idle", "walk", "run", "fidget", "village"].includes(pc.state) && pc.z < 0.5;
    function startMoment() {
      sword.pending = false;
      if (!game.arms?.has("sword")) return false;
      if (game.arms.hand !== "sword") game.arms.equip("sword", true);
      if (pc.weapon?.kind !== "sword") return false;
      vil.reserved = { id: "sword", until: (vil.rt ?? 0) + 8 };   // (no everyday showpiece starts meanwhile; bedtime and morning still win)
      const t0 = game.t;
      sword.moment = { kind: "sword", t0 }; game.moment = sword.moment;
      pc.dir = "S"; pc.vx = pc.vy = 0;
      vA.hush?.(0.9); vA.sfx("swordMoment", { k: 1.2, cut: true });   // (a cutscene-style moment: its fanfare on the cutscene bus, the world faded out: game.js focus)
      game.doSpecial("swordRaise", { force: true, onEvent: (ev) => {
        if (ev === "behold") pc.say("…whoa.", "excited");
        if (ev === "peak") { game.renderer?.fx("shake", { k: 0.8 }); }
        if (ev === "shine") pc.say(pick(["Whoa… Dawnbringer…", "Dawnbringer… it's beautiful…"]), "excited");
      }, onDone: () => { endMoment(); pc.mood = "excited"; pc.moodT = 3; } });
      return true;
    }
    function endMoment() {
      if (!sword.moment) return;
      sword.moment = null; if (game.moment?.kind === "sword") game.moment = null;
      if (!game.story?.storm && !game.story?.isOpen) vA.hush?.(0);
      if (vil.reserved?.id === "sword") vil.reserved = null;
      autoLetter();
    }
    // (the owner: after the sword moment Pip picks up the letter from the relic chest by himself and starts reading it —
    // the real first time only, never in a cutscene replay, and only if it's lying close by and hasn't been read yet)
    function autoLetter() {
      if (game.replays?.playing || game.story?.saved?.letterRead || game.story?.isOpen) return;
      const W = game.world, inv = game.inv; if (!W || !inv) return;
      const L = W.all().filter((o) => o.kind === "letter" && !o.held).map((o) => ({ o, d: Math.hypot(o.x - pc.x, o.y - pc.y) })).sort((p, q) => p.d - q.d)[0];
      const read = () => setTimeout(() => { if (!game.story?.isOpen) game.story?.readLetter?.(); }, 700);
      if (!L) { if (inv.slots?.some((sl) => sl?.kind === "letter")) read(); return; }
      if (L.d > 90) return;
      setTimeout(() => {
        pc.say?.(pick(["A letter…?", "What's this… a letter?", "There's a letter too!"]), "excited");
        game.doSpecial?.("pocket", { x: L.o.x, y: L.o.y, onEvent: (ev) => { if (ev === "grab" && W.get(L.o.id)) { W.remove(L.o.id); inv.add("letter", 1); read(); } } });
      }, 600);
    }
    game.swordMoment = () => { if (sword.moment) return false; sword.met = true; store.set("pip-village-sword", { met: true }); sword.pending = true; return true; };
    // the first time it comes into the satchel (dug up, picked up, given): the moment, as soon as he's free
    const _add = inv.add;
    inv.add = (kind, n = 1, meta = null) => {
      const got = _add(kind, n, meta);
      if (kind === "sword" && got > 0 && !sword.met) game.swordMoment();
      return got;
    };
    // a test: the sword into the satchel and into his hand (the first time, with its moment)
    const _give = game.debugGive;
    game.debugGive = (kind = "sword", n = 1) => {
      if (kind !== "sword") return _give ? _give(kind, n) : inv.add(kind, n);
      if (!game.arms?.has("sword")) inv.add("sword", 1);
      if (!sword.pending) game.arms?.equip("sword", true);
      return true;
    };
    return sword;
  }

  V.SwordFx = { paint, trailNow };
  V.Sword = { install };
})(typeof window !== "undefined" ? window : globalThis);
