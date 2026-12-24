// The morning after the storm (letter.js starts it once per save, when Pip wakes up after the bedroom cutscene): puddles
// here and there on the grass and the path (they hold the sky, shimmer, ripple and splash when Pip or the animals step
// in them), a big branch torn off a tree or two (a jagged stub left on the trunk, the branch lying in the grass: E breaks
// it up into sticks), leaves and twigs strewn about, the trees dripping for the first little while, and the holes Pip
// dug full of water. Every puddle and water-filled hole REFLECTS whoever passes by it: a mirrored, darker, gently
// wobbling copy of their current sprite (the renderers note each character's last-drawn frame: note()), clipped to the
// water, tinted with the sky. It all dries up over the next while of play (bounded, saved), and a story clock brings
// the sky from that morning back round to the real time of day.
// Shared by both styles: all the state is here, on the shared clock (game.t); the renderers only call
//   game.after.drawGround(c, sx, sy, k, style)     puddles + their reflections, strewn leaves (on the ground, under all)
//   game.after.ents(ents, c, sx, sy, k, style)      the fallen branches, the broken stubs on the trunks
//   game.after.note(style, id, img, ax, ay)         "this is the frame I just drew for id, its foot at (ax, ay)"
//   game.after.holeWater(c, h, sx, sy, k, style)    (treasure.js, for a hole with h.water > 0)
// (k: world px → screen px, 1 in 3D, 0.6 in 2D.)
//   Village.Aftermath.install(game) → game.after { on, age, start(), wet(), tick(dt), prompts(), press(), debug }
// Save: localStorage "pip-village-after" { on, age, seed, puddles, branches, hour, h0, done }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-after";
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const R = Math.round;
  // seconds of play: the puddles stay full, then shrink and dry; the leaves blow away; the branches lie until broken up
  const FULL = 300, DRY = 1500, LEAVES = [600, 1800], DRIP = 150, BRANCH_LIFE = 2700;
  const CLOCK_RATE = 1 / 180;      // the story clock: one hour of sky every 3 minutes, until it meets the real time
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const toArr = (c) => (Array.isArray(c) ? c : [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const css = (c, a = 1) => `rgba(${R(c[0])},${R(c[1])},${R(c[2])},${a})`;

  function install(game) {
    const vil = game.vil, pc = game.pc, L = vil.L, s = L.s ?? 1, world = game.world;
    let st = store.get(KEY, null) ?? {};
    if (typeof st !== "object") st = {};
    const A = { get on() { return Boolean(st.on); }, get age() { return st.on ? st.age : 0; }, get state() { return st; } };
    let dirty = false, saveT = 0;
    const save = () => { dirty = false; saveT = 0; store.set(KEY, st); };
    addEventListener("pagehide", () => { if (st.on || st.done) save(); });

    // ---- how wet everything still is
    A.wet = () => (!st.on ? 0 : st.age < FULL ? 1 : clamp(1 - (st.age - FULL) / (DRY - FULL), 0, 1));
    const leafK = () => (!st.on ? 0 : st.age < LEAVES[0] ? 1 : clamp(1 - (st.age - LEAVES[0]) / (LEAVES[1] - LEAVES[0]), 0, 1));

    // ---- the place: where the puddles lie, which trees lost a branch (made once, at the start; saved)
    const navFree = (x, y) => !vil.nav || vil.nav.free(x, y, { id: "pip" });
    const spots = () => Object.values(game.treasure?.spots ?? {});
    function okSpot(x, y, r, list) {
      if (x < L.bounds.x0 + 30 * s || x > L.bounds.x1 - 30 * s || y < L.porch.y1 + 16 * s || y > L.bounds.y1 - 14 * s) return false;
      if (!navFree(x, y) || !navFree(x - r, y) || !navFree(x + r, y)) return false;
      if (vil.zAt?.(x, y) > 0.3) return false;
      for (const d of L.dummies) if (Math.hypot(x - d.x, (y - d.y) * 1.4) < r + 22 * s) return false;
      for (const t of L.trees) if (Math.hypot(x - t.x, (y - t.y) * 1.4) < r + 16 * s) return false;
      for (const b of L.bushes) if (Math.hypot(x - b.x, (y - b.y) * 1.4) < r + 12 * s) return false;
      for (const sp of spots()) if (Math.hypot(x - sp.x, (y - sp.y) * 1.4) < r + 18 * s) return false;
      if (L.dogHouse && Math.abs(x - L.dogHouse.x) < 40 * s && y < L.dogHouse.front + 20 * s) return false;
      if (L.line && x > L.line.x0 - 8 * s && x < L.line.x1 + 8 * s && Math.abs(y - L.line.y) < 12 * s) return false;
      for (const p of list) if (Math.hypot(x - p.x, (y - p.y) * 1.6) < (r + p.r) * 1.25 + 6 * s) return false;
      return true;
    }
    function makePuddle(r, x, y, big) {
      const rx = (big ? 15 + r() * 7 : 10 + r() * 8) * s, ry = rx * 0.42;
      const lobes = [[0, 0, rx, ry]];
      const n = 1 + (r() < 0.6 ? 1 : 0);
      for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = rx * (0.35 + r() * 0.3); lobes.push([R(Math.cos(a) * d), R(Math.sin(a) * d * 0.4), rx * (0.45 + r() * 0.25), ry * (0.5 + r() * 0.3)]); }
      return { x: R(x), y: R(y), r: rx, lobes: lobes.map((l) => l.map((v) => +v.toFixed(2))), seed: Math.floor(r() * 1000) };
    }
    function layout(seed) {
      const r = rng(seed), list = [];
      // on the path (its low places): from the steps toward the dummies
      for (const [x, y] of [[-112, -28], [-22, 0], [64, 36]]) { const p = makePuddle(r, x * s + (r() - 0.5) * 6 * s, y * s + (r() - 0.5) * 3 * s, false); if (okSpot(p.x, p.y, p.r * 0.6, list)) list.push(p); }
      // and here and there in the grass
      for (let tries = 0; tries < 400 && list.length < 10; tries++) {
        const x = (-280 + r() * 505) * s, y = (-78 + r() * 222) * s, p = makePuddle(r, x, y, r() < 0.4);
        if (okSpot(p.x, p.y, p.r, list)) list.push(p);
      }
      // the broken trees: two in the back row, their branches fallen forward into the yard (where no other tree's crown
      // hides them): [tree, which way, length, slope, how far in front of the trunk it starts]
      const branches = [];
      for (const [ti, dir, len, slope, dy] of [[3, -1, 42, 0.36, 6], [4, -1, 38, 0.4, 6]]) {
        const t = L.trees[ti]; if (!t) continue;
        const x0 = t.x + dir * 8 * s, y0 = t.y + dy * s, x1 = x0 + dir * len * s, y1 = y0 + slope * len * s;
        branches.push({ tree: ti, dir, x0: R(x0), y0: R(y0), x1: R(x1), y1: R(y1), len, slope, seed: Math.floor(r() * 1e6), gone: false });
      }
      // (no puddle under a fallen branch)
      const clear = (p) => branches.every((b) => Math.hypot(p.x - (b.x0 + b.x1) / 2, (p.y - (b.y0 + b.y1) / 2) * 1.4) > p.r + b.len * 0.6 * s);
      return { puddles: list.filter(clear), branches };
    }
    // the strewn leaves and twigs (from the seed: the same both styles, the same after a reload)
    let debris = null;
    function makeDebris() {
      const r = rng((st.seed ?? 1) ^ 0x5eed), out = [];
      const GREEN = ["#6aa84a", "#86c056", "#5c9a44", "#b6c85a", "#c8a850", "#a07a3a"];
      for (let i = 0; i < 70; i++) {
        let x, y;
        if (i < 34) { const t = L.trees[Math.floor(r() * L.trees.length)]; x = t.x + (r() - 0.5) * 70 * s; y = t.y + (r() - 0.3) * 26 * s; }
        else { x = (-290 + r() * 540) * s; y = (-84 + r() * 236) * s; }
        if (y < L.porch.y1 + 2 * s && x < L.house.x1 + 4 * s) continue;
        if (y < L.backY || y > L.bounds.y1 - 4 * s) continue;
        out.push({ x, y, twig: r() < 0.28, c: GREEN[Math.floor(r() * GREEN.length)], f: r() < 0.5 ? 1 : -1, ph: r() * 6 });
      }
      return out;
    }

    // ---- the start (once per save: letter.js, the morning after)
    A.start = () => {
      const seed = 1 + Math.floor(Math.random() * 1e6);
      st = { on: true, age: 0, seed, ...layout(seed), hour: null, h0: null, sticks: true, done: false };
      debris = null; rowC.clear(); artC.clear();
      // the holes he dug: full of rain (the treasure spots too, wherever one was dug up)
      const T = game.treasure;
      if (T?.state) {
        const H = T.state.holes;
        for (const sp of spots()) if (T.state.dug?.[sp.id] && !H.some((h) => Math.hypot(h.x - sp.x, h.y - (sp.y + 4)) < 8)) {
          while (H.length >= 6) { const i = H.findIndex((h) => !h.water); H.splice(i >= 0 ? i : 0, 1); }
          H.push({ x: R(sp.x), y: R(sp.y + 4), size: 1, age: 0, water: 1 });
        }
        for (const h of H) { h.water = 1; h.age = 0; h.worm = 0; }
      }
      // a few sticks the wind brought down (never a pile)
      const loose = world.all().filter((o) => o.kind === "stick" && !o.held).length;
      const r = rng(seed ^ 0x51c);
      for (let i = 0; i < 3 - Math.max(0, loose - 3); i++) {
        const t = L.trees[[6, 7, 1, 3, 9][i % 5]] ?? L.trees[0], x = t.x + (r() - 0.5) * 40 * s + 14 * s * Math.sign(-t.x || 1), y = t.y + (6 + r() * 14) * s;
        if (navFree(x, y)) world.add({ kind: "stick", x, y });
      }
      save();
      return st;
    };
    // the story clock: the sky that morning (a morning hour at the player's place), creeping on until the real time
    A.morningHour = () => {
      const Sky = V.Sky, c = vil.clock?.st; if (!Sky?.sun || !c) return 8;
      if (vil.clock?.isGame?.()) return 7.5;   // (game days: the storybook sun is well up by half past seven)
      for (let h = 5; h <= 10.5; h += 0.25) { const d = new Date(); d.setHours(Math.floor(h), R((h % 1) * 60), 0, 0); if (Sky.sun(d, c.lat, c.lon).el >= 9) return Math.min(10.5, h + 0.25); }
      return 8;
    };
    let lastMode = null;
    A.setClock = (hour) => {
      const c = vil.clock?.st; if (!c) return;
      if (hour == null) { st.hour = null; vil.setSky("auto"); lastMode = "auto"; dirty = true; return; }
      st.hour = hour; st.h0 = hour; const m = R((hour % 24) * 100) / 100; vil.setSky(m); lastMode = m; dirty = true;
      // (no gliding over from the night: it IS morning when the picture fades in)
      const d = new Date(); d.setHours(Math.floor(m), R((m % 1) * 60), 0, 0); const tg = vil.clock?.isGame?.() ? V.Sky?.gameSun?.(m) : V.Sky?.sun?.(d, c.lat, c.lon);
      if (tg) { c.el = tg.el; c.ha = tg.ha; }
    };
    function tickClock(dt) {
      if (st.hour == null) return;
      const c = vil.clock?.st; if (!c) return;
      if (lastMode != null && c.mode !== lastMode) { st.hour = null; dirty = true; return; }   // (someone set the sky by hand: theirs now)
      st.hour += dt * CLOCK_RATE;
      const real = vil.clock.hourNow?.() ?? new Date().getHours(), realCum = real + (real < st.h0 ? 24 : 0);
      if (st.hour >= realCum) { A.setClock(null); return; }
      const m = R((st.hour % 24) * 100) / 100;
      if (m !== lastMode) { vil.setSky(m); lastMode = m; }
    }
    // (a reload part-way through the story clock: carry on from where it was)
    if (st.hour != null && vil.clock?.st) { const m = R((st.hour % 24) * 100) / 100; vil.setSky(m); lastMode = m; }

    // ---- what each style last drew for each character (the reflections use it on the next frame)
    const reg = { "2d": Object.create(null), "3d": Object.create(null) };
    A.note = (style, id, img, ax, ay) => { if (!st.on && !holesWet) return; const e = reg[style]?.[id] ?? (reg[style][id] = { img: null, ax: 0, ay: 0 }); e.img = img; e.ax = ax; e.ay = ay; };
    let holesWet = false;

    // ---- the water: the sky in it, the reflections, ripples, a shimmer
    let skyKey = null, sky = null;
    function skyNow() {
      const el = R(vil.clock?.st?.el ?? 30); if (el === skyKey && sky) return sky;
      skyKey = el;
      const cols = (V.Sky?.skyColors?.(el) ?? ["#5aa0e0", "#8cc4f0", "#cfe8ff"]).map(toArr);
      const deep = mix(cols[0], [40, 52, 70], 0.3);
      sky = { deep: css(deep), light: css(mix(deep, cols[1], 0.55)), tint: css(mix(cols[0], [24, 34, 56], 0.35)), glint: css(mix(cols[2], [255, 255, 255], 0.6), 0.8) };
      return sky;
    }
    const ripples = [];      // { x, y, t, life, big } (at most 16)
    function ripple(x, y, big) { ripples.push({ x, y, t: 0, life: big ? 1.1 : 0.8, big }); if (ripples.length > 16) ripples.shift(); }
    // who's about to be mirrored (a small pool of reused records: nothing allocated per frame)
    const actors = []; let nAct = 0;
    const addActor = (id, x, y, z) => { const a = actors[nAct] ?? (actors[nAct] = { id: "", x: 0, y: 0, z: 0 }); a.id = id; a.x = x; a.y = y; a.z = z; nAct++; };
    function gatherActors() {
      nAct = 0;
      if (!(pc.ground > 0.5)) addActor("pip", pc.x, pc.y, pc.z ?? 0);
      for (const id in vil.npcs) { const n = vil.npcs[id]; if (n.visible && !n.inside && !n.den && !n.perch && !(n.z > 3)) addActor(n.id, n.x, n.y, n.z ?? 0); }
    }
    // rows: [[dy, x0, x1], ...] (screen px from X, Y), bb: { x0, x1, y0, y1 }
    function water(c, X, Y, rows, bb, k, sx, sy, style, seed) {
      if (!rows.length) return;
      X = R(X); Y = R(Y);
      const sk = skyNow(), t = game.t ?? 0, w = bb.x1 - bb.x0, h = bb.y1 - bb.y0 + 1;
      // the wet, dark edge
      c.fillStyle = "rgba(36,44,26,0.26)";
      for (const r of rows) c.fillRect(X + r[1] - 1, Y + r[0] + 1, r[2] - r[1] + 2, 1);
      c.save(); c.beginPath(); for (const r of rows) c.rect(X + r[1], Y + r[0], r[2] - r[1], 1); c.clip();
      // the sky in it (lighter toward the far edge)
      c.fillStyle = sk.deep; c.fillRect(X + bb.x0, Y + bb.y0, w, h);
      c.fillStyle = sk.light; c.fillRect(X + bb.x0, Y + bb.y0, w, Math.max(1, R(h * 0.3)));
      // whoever's close enough to be mirrored in it: their sprite upside down, hanging from their feet, wobbling a little
      const g = reg[style];
      for (let i = 0; i < nAct; i++) {
        const a = actors[i], e = g[a.id]; if (!e?.img) continue;
        const img = e.img, iw = img.width, ih = img.height, fx = R(sx(a.x)), fy = R(sy(a.y) + a.z * k);
        if (fx - e.ax + iw < X + bb.x0 || fx - e.ax > X + bb.x1) continue;
        const y0 = Math.max(Y + bb.y0, fy - (ih - e.ay)), y1 = Math.min(Y + bb.y1, fy + e.ay);
        if (y1 < y0) continue;
        c.globalAlpha = 0.66;
        for (let yy = y0; yy <= y1; yy++) {
          const r = e.ay - (yy - fy); if (r < 0 || r >= ih) continue;
          const dx = R(Math.sin(t * 2.4 + yy * 0.8 + seed) * 0.75 * Math.max(1, k * 1.4));
          c.drawImage(img, 0, r, iw, 1, fx - e.ax + dx, yy, iw, 1);
        }
        c.globalAlpha = 1;
      }
      // darker, tinted with the sky
      c.globalAlpha = 0.3; c.fillStyle = sk.tint; c.fillRect(X + bb.x0, Y + bb.y0, w, h); c.globalAlpha = 1;
      // ripples
      for (const rp of ripples) {
        const q = rp.t / rp.life, rx = (1.5 + q * (rp.big ? 11 : 7)) * k * s, X0 = sx(rp.x), Y0 = sy(rp.y);
        if (X0 + rx < X + bb.x0 || X0 - rx > X + bb.x1 || Y0 + rx < Y + bb.y0 || Y0 - rx > Y + bb.y1) continue;
        c.fillStyle = `rgba(255,255,255,${(0.75 * (1 - q)).toFixed(2)})`;
        const n = rx > 6 ? 18 : 12;
        for (let i = 0; i < n; i++) { const an = i / n * Math.PI * 2; c.fillRect(R(X0 + Math.cos(an) * rx), R(Y0 + Math.sin(an) * rx * 0.42), 1, 1); }
      }
      // a soft shimmer: two little glints drifting across
      c.fillStyle = sk.glint;
      const gl = Math.max(2, R(4 * k)), span = Math.max(1, w - gl);
      c.fillRect(X + bb.x0 + R((t * 5 * k + seed * 7) % span), Y + bb.y0 + R(h * 0.32), gl, 1);
      c.fillRect(X + bb.x0 + R((span - ((t * 3.4 * k + seed * 13) % span))), Y + bb.y0 + R(h * 0.66), Math.max(1, gl - 1), 1);
      c.restore();
    }
    // the shape of a puddle at scale f (screen px rows, cached: a few puddles × 2 zooms × 12 sizes at most)
    const rowC = new Map();
    function puddleRows(p, i, k, f) {
      const key = i + "|" + k + "|" + f; let v = rowC.get(key); if (v) return v;
      const rows = [], bb = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
      const ls = p.lobes.map(([dx, dy, rx, ry]) => [dx * k * f, dy * k * f, rx * k * f, ry * k * f]);
      let ymin = 1e9, ymax = -1e9; for (const l of ls) { ymin = Math.min(ymin, l[1] - l[3]); ymax = Math.max(ymax, l[1] + l[3]); }
      for (let y = Math.floor(ymin); y <= Math.ceil(ymax); y++) {
        let a = 1e9, b = -1e9;
        for (const [cx, cy, rx, ry] of ls) { const q = (y + 0.5 - cy) / ry; if (Math.abs(q) >= 1) continue; const hw = rx * Math.sqrt(1 - q * q); a = Math.min(a, cx - hw); b = Math.max(b, cx + hw); }
        if (b - a < 1) continue;
        const x0 = R(a), x1 = R(b); rows.push([y, x0, x1]);
        bb.x0 = Math.min(bb.x0, x0); bb.x1 = Math.max(bb.x1, x1); bb.y0 = Math.min(bb.y0, y); bb.y1 = Math.max(bb.y1, y);
      }
      v = { rows, bb }; rowC.set(key, v);
      if (rowC.size > 400) rowC.clear();
      return v;
    }
    const pscale = () => { const w = A.wet(); return w <= 0 ? 0 : R((0.3 + 0.7 * w) * 12) / 12; };
    // a hole full of rain: a muddy pool over it (a bit wider than the hole itself)
    A.holeWater = (c, h, sx, sy, k, style) => {
      const lv = clamp(h.water ?? 0, 0, 1); if (lv <= 0) return;
      const f = R((0.45 + 0.55 * lv) * 8) / 8, rx = Math.max(2, R((5 + 7 * (h.size ?? 0.5)) * k * f)), ry = Math.max(1.5, R(rx * 0.45 * 2) / 2);
      const key = "h|" + rx + "|" + ry; let v = rowC.get(key);
      if (!v) { const rows = [], bb = { x0: -rx, x1: rx, y0: 1e9, y1: -1e9 }; for (let y = Math.floor(-ry); y <= Math.ceil(ry); y++) { const q = (y + 0.5) / ry; if (Math.abs(q) >= 1) continue; const hw = R(rx * Math.sqrt(1 - q * q)); if (hw < 1) continue; rows.push([y, -hw, hw]); bb.y0 = Math.min(bb.y0, y); bb.y1 = Math.max(bb.y1, y); } v = { rows, bb }; rowC.set(key, v); }
      const X = sx(h.x), Y = sy(h.y);
      c.fillStyle = "#6a4a2e"; for (const r of v.rows) c.fillRect(R(X) + r[1] - 1, R(Y) + r[0], r[2] - r[1] + 2, 1);   // (the muddy brim)
      gatherActors();
      water(c, X, Y, v.rows, v.bb, k, sx, sy, style, (h.x * 7 + h.y * 3) % 17);
    };

    // ---- on the ground: the puddles, the strewn leaves
    A.drawGround = (c, sx, sy, k, style) => {
      if (!st.on) return;
      const f = pscale(), lk = leafK();
      if (lk > 0) {
        debris ??= makeDebris();
        const u = Math.max(1, R(2 * k));
        for (const d of debris) {
          if (lk < 1 && ((d.ph * 1000) % 1) > lk) continue;   // (blown away, one by one)
          const X = R(sx(d.x)), Y = R(sy(d.y));
          c.fillStyle = d.c;
          if (d.twig) { c.fillStyle = "#7a5432"; c.fillRect(X, Y, Math.max(2, R(5 * k)), 1); c.fillRect(X + (d.f > 0 ? Math.max(2, R(5 * k)) : -1), Y - 1, 1, 1); }
          else { c.fillRect(X, Y, u, 1); c.fillRect(X + (d.f > 0 ? u : -1), Y - 1, 1, 1); }
        }
      }
      if (f <= 0) return;
      gatherActors();
      st.puddles.forEach((p, i) => { const v = puddleRows(p, i, k, f); water(c, sx(p.x), sy(p.y), v.rows, v.bb, k, sx, sy, style, p.seed % 17); });
    };

    // ---- standing things: the fallen branches, the jagged stubs left on the trunks
    const artC = new Map();
    function branchArt(b, k) {
      const key = b.seed + "|" + k; let a = artC.get(key); if (a) return a;
      const r = rng(b.seed), len = b.len * s * k, W = Math.ceil(len) + Math.ceil(14 * k) + 6, H = Math.ceil(Math.abs(b.slope) * len + 34 * k) + 6;
      const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
      const ox = 3, oy = R(H / 2 - b.slope * len / 2 + 2 * k);
      const P = (x, y, w, h, col) => { g.fillStyle = col; const X = b.dir > 0 ? x : W - x - w; g.fillRect(R(X), R(y), Math.max(1, R(w)), Math.max(1, R(h))); };
      const th = Math.max(2, R(4.2 * k));
      // the shadow under it
      for (let x = 0; x <= len; x += 1) P(ox + x, oy + b.slope * x + th, 1, 1, "rgba(20,30,20,0.28)");
      // the limb: dark underside, bark, a light top edge; thinner toward the tip
      for (let x = 0; x <= len; x += 1) {
        const y = oy + b.slope * x, tt = Math.max(1, R(th * (1 - 0.45 * x / len)));
        P(ox + x, y, 1, tt, "#6a4426"); P(ox + x, y, 1, 1, "#9a6a40"); if (tt > 2) P(ox + x, y + tt - 1, 1, 1, "#4a2e1a");
      }
      // the twigs off it, and the leaves still on them
      const LEAF = ["#5c9a44", "#6aa84a", "#86c056", "#4c8a3c", "#b6c85a"];
      const tw = [];
      for (const q of [0.3, 0.5, 0.66, 0.84, 1]) {
        const x = len * q, y = oy + b.slope * x, up = r() < 0.6 ? -1 : 1, tl = (6 + r() * 7) * k;
        if (q < 1) for (let i = 0; i < tl; i++) P(ox + x + i * 0.8, y + up * i * 0.7, 1, 1, "#7a5232");
        tw.push([ox + x + (q < 1 ? tl * 0.8 : 1), y + (q < 1 ? up * tl * 0.7 : 0)]);
      }
      for (const [x, y] of tw) for (let i = 0; i < 26; i++) { const a2 = r() * 6.28, d = Math.sqrt(r()) * 4.6 * k; P(x + Math.cos(a2) * d, y + Math.sin(a2) * d * 0.7 - 1, Math.max(1, 2 * k), Math.max(1, 1.4 * k), LEAF[Math.floor(r() * LEAF.length)]); }
      // the broken end: pale splinters
      for (let i = 0; i < th + 1; i++) { const l = 1 + Math.floor(r() * 3 * k); P(ox - l + 1, oy + i - 0.5, l, 1, i % 2 ? "#e8d4a0" : "#d4b67c"); }
      a = { c, ax: b.dir > 0 ? ox : W - ox, ay: oy }; artC.set(key, a);
      return a;
    }
    A.ents = (ents, c, sx, sy, k, style) => {
      if (!st.on) return;
      for (const b of st.branches ?? []) {
        // the stub on the trunk (always, until the aftermath is over), the branch on the ground (until broken up)
        const t = L.trees[b.tree]; if (!t) continue;
        ents.push({ y: t.y + 0.05, d: () => {
          const X = R(sx(t.x) + b.dir * 4 * k * s), Y = R(sy(t.y) - (style === "2d" ? 40 : 42) * k * s), u = Math.max(1, R(k * 1.2)), L0 = Math.max(3, R(7 * k));
          for (let i = 0; i < L0; i++) { const x = X + b.dir * i, y = Y - R(i * 0.5); c.fillStyle = "#6a4426"; c.fillRect(x, y, 1, u * 2 + 1); c.fillStyle = "#9a6a40"; c.fillRect(x, y, 1, 1); }
          c.fillStyle = "#e8d4a0"; c.fillRect(X + b.dir * L0, Y - R(L0 * 0.5) - 1, 1, u * 2 + 1); c.fillStyle = "#d4b67c"; c.fillRect(X + b.dir * (L0 + 1), Y - R(L0 * 0.5), 1, u);
          c.fillStyle = "#e0c890"; c.fillRect(X - b.dir * u, Y + 1, u, u + 1);     // (the raw wood where it tore off)
        } });
        if (b.gone) continue;
        ents.push({ y: Math.max(b.y0, b.y1), d: () => { const a = branchArt(b, k); c.drawImage(a.c, R(sx(b.x0) - a.ax), R(sy(b.y0) - a.ay)); } });
      }
    };

    // ---- breaking up a fallen branch (E): sticks!
    const nearBranch = () => {
      if (!st.on) return null;
      for (const b of st.branches ?? []) {
        if (b.gone) continue;
        const ex = b.x1 - b.x0, ey = b.y1 - b.y0, q = clamp(((pc.x - b.x0) * ex + (pc.y - b.y0) * ey) / (ex * ex + ey * ey || 1), 0, 1);
        if (Math.hypot(pc.x - (b.x0 + ex * q), (pc.y - (b.y0 + ey * q)) * 1.3) < 20 * s) return b;
      }
      return null;
    };
    A.prompts = () => { const b = nearBranch(); return b && !game.special && !pc.carrying ? [{ id: "branch", key: "E", label: "Break up the branch", x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: 18 * s }] : []; };
    A.press = () => {
      const b = nearBranch(); if (!b || pc.carrying) return false;
      const ok = game.doSpecial?.("craft", { onDone: () => {
        if (b.gone) return;
        b.gone = true; dirty = true;
        game.audio?.sfx?.("crack", { x: pc.x, y: pc.y, k: 1 });
        for (let i = 0; i < 3; i++) { const q = (i + 0.5) / 3, o = world.add({ kind: "stick", x: b.x0 + (b.x1 - b.x0) * q, y: b.y0 + (b.y1 - b.y0) * q + 3 * s }); o.z = 10; o.vz = 40; o.vx = (Math.random() - 0.5) * 30; o.vy = 4 + Math.random() * 6; o.falling = true; o.spin = (Math.random() - 0.5) * 12; }
        for (let i = 0; i < 14; i++) vil.parts.push({ type: "leaf", x: (b.x0 + b.x1) / 2 + (Math.random() - 0.5) * 30 * s, y: (b.y0 + b.y1) / 2, z: 4 + Math.random() * 10, vx: (Math.random() - 0.5) * 40, vy: 0, vz: 20 + Math.random() * 30, t: 0, life: 1.6, c: ["#5c9a44", "#86c056", "#b6c85a"][i % 3], s: Math.random() * 6, drag: 1.2, grav: 40 });
        pc.say(["Three good sticks!", "Snap, snap, snap! Sticks!", "That'll make good arrows."][Math.floor(Math.random() * 3)], "happy");
        save();
      } });
      if (!ok) { b.gone = true; dirty = true; }
      return true;
    };

    // ---- every frame
    const inWater = Object.create(null);
    let dripT = 0;
    function puddleAt(x, y) {
      const f = pscale(); if (f <= 0) return false;
      for (const p of st.puddles) { if (Math.abs(x - p.x) > p.r * 2 || Math.abs(y - p.y) > p.r) continue; for (const [dx, dy, rx, ry] of p.lobes) { const qx = (x - p.x - dx * f) / (rx * f), qy = (y - p.y - dy * f) / (ry * f); if (qx * qx + qy * qy < 1) return true; } }
      return false;
    }
    function holeAt(x, y) { for (const h of game.treasure?.state?.holes ?? []) if (h.water > 0 && Math.hypot(x - h.x, (y - h.y) * 2) < (4 + 6 * (h.size ?? 0.5)) * Math.max(0.5, h.water)) return true; return false; }
    function splash(x, y, k, big) {
      ripple(x, y, big);
      if (big) for (let i = 0; i < 4; i++) vil.parts.push({ type: "drop", x: x + (Math.random() - 0.5) * 6, y: y + 1, z: 1, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 6, vz: 30 + Math.random() * 30, t: 0, life: 0.45, grav: 200, c: "#bfe4ff" });
      const Au = game.audio; if (!Au?.ready || game.muted || k < 0.05) return;
      try {
        Au.noise({ dur: big ? 0.16 : 0.1, vol: (big ? 0.05 : 0.025) * k, type: "bandpass", f0: 2400, f1: 700, q: 1.6 });
        Au.tone({ type: "sine", f0: 700 + Math.random() * 300, f1: 1500, dur: 0.06, vol: (big ? 0.018 : 0.01) * k, delay: 0.02 });
      } catch { /* not unlocked */ }
    }
    A.tick = (dt) => {
      if (!dt) return;
      // the water in the dug holes: kept open while there's water in them, then they close as usual
      const T = game.treasure; holesWet = false;
      if (T?.state?.holes) { const w = A.wet(); for (const h of T.state.holes) if (h.water > 0) { if (st.on && w > 0) { h.water = w; h.age = 0; holesWet = true; } else { h.water = 0; h.age = 0; } } }
      tickClock(dt);
      if (!st.on) return;
      st.age += dt;
      for (const rp of ripples) rp.t += dt;
      for (let i = ripples.length - 1; i >= 0; i--) if (ripples[i].t > ripples[i].life) ripples.splice(i, 1);
      // stepping in: a splash and a ripple (Pip, the family, the animals)
      const wet = A.wet();
      if (wet > 0 || holesWet) {
        const check = (id, x, y, moving, k) => {
          const inn = puddleAt(x, y) || holeAt(x, y), m = inWater[id] ?? (inWater[id] = { in: false, t: 0 });
          if (inn && !m.in) splash(x, y, k, true);
          else if (inn && moving && (m.t -= dt) <= 0) { m.t = 0.32; splash(x, y, k * 0.6, false); }
          m.in = inn;
        };
        check("pip", pc.x, pc.y, Math.hypot(pc.vx ?? 0, pc.vy ?? 0) > 8 && !(pc.z > 1), pc.z > 1 ? 0 : 1);
        for (const id in vil.npcs) { const n = vil.npcs[id]; if (n.visible && !n.inside && !n.den && !(n.z > 2)) check(n.id, n.x, n.y, n.moving, Math.max(0, 1 - Math.hypot(n.x - pc.x, n.y - pc.y) / 240) * 0.7); }
      }
      // the trees still dripping, the first little while
      if (st.age < DRIP && (dripT -= dt) <= 0) {
        dripT = 0.06 + 0.25 * st.age / DRIP;
        const near = L.trees.filter((t) => Math.abs(t.x - pc.x) < 260 * s && Math.abs(t.y - pc.y) < 200 * s);
        const t = near[Math.floor(Math.random() * near.length)];
        if (t && vil.parts.length < 420) { const z = (60 + Math.random() * 40) * s, g = 260; vil.parts.push({ type: "drop", x: t.x + (Math.random() - 0.5) * 60 * s, y: t.y + (Math.random() - 0.5) * 8 * s, z, vx: 0, vy: 0, vz: -10, t: 0, life: (-10 + Math.sqrt(100 + 2 * g * z)) / g, grav: g, c: "#a8d8ff" }); }
      }
      // the branches: cleared away in the end (when he's not looking)
      if (st.age > BRANCH_LIFE) for (const b of st.branches ?? []) if (!b.gone && Math.hypot(pc.x - b.x0, pc.y - b.y0) > 220 * s) { b.gone = true; dirty = true; }
      // all dried up, all tidied: over
      if (st.age > BRANCH_LIFE && wet <= 0 && (st.branches ?? []).every((b) => b.gone)) { st.on = false; st.done = true; debris = null; rowC.clear(); artC.clear(); save(); return; }
      saveT += dt; if (saveT > 5 || (dirty && saveT > 1)) save();
    };

    // the Cutscenes player (replays.js): the yard back the way it was before a replay (JSON of A.state)
    A.replayRestore = (json) => { try { st = JSON.parse(json) ?? {}; } catch { st = {}; } debris = null; rowC.clear(); artC.clear(); dirty = false; return true; };
    A.debug = {
      age: (sec) => { st.age = Math.max(0, +sec || 0); dirty = true; return st.age; },
      dry: () => { st.age = DRY + 1; return A.wet(); },
      reset: () => { st = {}; try { localStorage.removeItem(KEY); } catch { /* */ } },
      ripple: (x = pc.x, y = pc.y) => ripple(x, y, true),
      FULL, DRY, BRANCH_LIFE,
    };
    return A;
  }
  V.Aftermath = { install };
})(typeof window !== "undefined" ? window : globalThis);
