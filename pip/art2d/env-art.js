// The homestead in the old (prototype-v0) style: flat colours with one shade and a dark outline. The ground (painted
// once), swaying grass, big leafy trees that move in the wind (with an occasional gust), the timber-and-plaster cottage
// with its thatched roof and stone chimney, a crackling fire seen through the window, the porch, the rocking chair,
// the garden, the fence, Pip's stool and hay bed.
//   const env = OldEnv.create(vil)
//   env.tick(dt) · env.ground (canvas) · env.drawGrass(ctx, sx, sy, t) · env.entities(t, ctx, sx, sy, o) → [{ y, d() }]
(function () {
  "use strict";
  const R = Math.round, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const OUT = "#2a1c24";
  const V0 = window.Village ?? {};
  function create(vil, LK, K) {
    const KZ0 = K ?? 0.6;
    const L = LK, s = L.s, B = L.bounds;
    const env = { gust: 0 };
    const G = () => vil.groove ?? V0.groove ?? null;
    // ---- the wind: a gentle sway everywhere, and now and then a stronger gust rolling across
    env.tick = () => {
      env.gust = clamp(vil.weather?.st?.gust ?? 0, 0, 1);
    };
    env.wind = (t, x, k = 1) => (0.45 + (vil.wind ?? 0.3) * 1.3) * (Math.sin(t * 0.9 + x * 0.031) * 0.6 + Math.sin(t * 1.9 + x * 0.071) * 0.3) * k * (1 + env.gust * 1.3) + env.gust * 1.4 * k * (0.7 + 0.3 * Math.sin(t * 6 + x));
    env.gsw = (k = 1) => (G()?.amt ? G().sway * k * KZ0 : 0);
    env.pulse = () => (G()?.amt ? G().pulse : 0);

    // ---- the ground, painted once (world → canvas: x - B.x0, y - B.y0)
    const GW = R(B.x1 - B.x0) + 2, GH = R(B.y1 - B.y0) + 2;
    const ground = document.createElement("canvas"); ground.width = GW; ground.height = GH;
    {
      const g = ground.getContext("2d"), gx = (x) => R(x - B.x0), gy = (y) => R(y - B.y0);
      const greens = ["#7cbf5a", "#76b856", "#82c55e", "#6fb152"];   // the same meadow as the 3D style
      for (let y = 0; y < GH; y += 2) for (let x = 0; x < GW; x += 2) { g.fillStyle = greens[(x * 7 + y * 13 + ((x * y) % 11)) % 4]; g.fillRect(x, y, 2, 2); }
      // the far edge recedes: a little darker
      const fade = g.createLinearGradient(0, 0, 0, 60); fade.addColorStop(0, "rgba(20,40,30,.35)"); fade.addColorStop(1, "rgba(20,40,30,0)"); g.fillStyle = fade; g.fillRect(0, 0, GW, 60);
      // a soft hedge along the far edge (as 3D)
      for (let x = 0; x < GW; x++) { const wx = x / KZ0, h = R((7 + 2 * Math.sin(wx * 0.21) + 1.5 * Math.sin(wx * 0.07)) * KZ0); g.fillStyle = "#4c8a3c"; g.fillRect(x, 0, 1, h); g.fillStyle = "#5ea84a"; g.fillRect(x, 0, 1, h - 1); if (x % 3 === 0) { g.fillStyle = "#7cc06a"; g.fillRect(x, h - 3, 1, 1); } }
      // the dirt path: from the porch steps, curving down into the yard
      // the same path as the 3D style (world px, ×K): from the steps out to the yard and on toward the dummies
      // (as 3D: a walk as wide as the steps where it leaves the bottom one, straight out from them, narrowing into the path)
      const St = L.steps, stepHw = (St.x1 - St.x0) / 2 + 0.5;
      const pathHw = (wy) => 4.2 + (stepHw - 4.2) * clamp(1 - (wy - St.y1 - 6 * s) / (18 * s), 0, 1);
      const path = [[St.x, St.y1 - 3 * s], [St.x, St.y1 + 12 * s], [L.stepBot.x + 4 * s, L.stepBot.y + 24 * s], [L.stepBot.x + 40 * s, L.stepBot.y + 50 * s], ...(L.yardWalk?.map((p) => [p.x, p.y]) ?? [[-60 * s, -20 * s], [20 * s, 20 * s], [100 * s, 50 * s], [150 * s, 72 * s]])];   // (the walk's yard end: the map's, P16)
      for (let i = 0; i < path.length - 1; i++) for (let k = 0; k <= 20; k++) {
        const a = path[i], b = path[i + 1], x = a[0] + (b[0] - a[0]) * k / 20, y = a[1] + (b[1] - a[1]) * k / 20, w = pathHw(y);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -w; dx <= w; dx++) { if (Math.abs(dx) > w - 1 && (dx + dy + k) % 3 === 0) continue; g.fillStyle = Math.abs(dx) > w - 1.5 || Math.abs(dy) === 2 ? "#b49a6a" : (dx * 3 + dy * 5 + k) % 5 === 0 ? "#c8ae7c" : "#d4bc8a"; g.fillRect(gx(x + dx), gy(y + dy), 1, 1); }   // (the 3D path's colours)
      }
      // the practice ground (as in 3D): an irregular patch of trampled dirt round each dummy, barest where Pip stands
      // to swing, a scuffed path between them, a few footprints, straw knocked off the dummies, a couple of pebbles
      const dc = { x: (L.dummies[0].x + L.dummies[1].x) / 2, y: (L.dummies[0].y + L.dummies[1].y) / 2 };
      {
        const Dw = vil.L.dummies, DIRT = ['#b89870', '#a8865e', '#c4a67c', '#94754f'];
        const worn = (x, y) => { let k = 0; for (const d of Dw) { const dx = (x - d.x) / 20, dy = (y - d.y) / 9, an = Math.atan2(dy, dx); const rr = 1 + 0.22 * Math.sin(an * 3 + d.x) + 0.14 * Math.sin(an * 5 + d.y); k = Math.max(k, 1 - Math.hypot(dx, dy) / rr); }
          const a2 = Dw[0], b2 = Dw[1]; const u = Math.max(0, Math.min(1, ((x - a2.x) * (b2.x - a2.x) + (y - a2.y) * (b2.y - a2.y)) / ((b2.x - a2.x) ** 2 + (b2.y - a2.y) ** 2))); const px2 = a2.x + (b2.x - a2.x) * u, py2 = a2.y + (b2.y - a2.y) * u; return Math.max(k, 0.55 - Math.hypot((x - px2) / 6, (y - py2) / 3) * 0.55); };
        let sd = 77; const rr2 = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
        const ys = Dw.map((d) => d.y * s), xs = Dw.map((d) => d.x * s);
        for (let y = Math.floor(Math.min(...ys) - 10); y < Math.max(...ys) + 10; y++) for (let x = Math.floor(Math.min(...xs) - 21); x < Math.max(...xs) + 21; x++) {
          const k = worn(x / s, y / s) + (rr2() - 0.5) * 0.25; if (k <= 0.05) continue;
          if (k < 0.25 && rr2() < 0.55) continue;
          g.fillStyle = k > 0.7 ? DIRT[(x * 3 + y * 7) % 5 === 0 ? 3 : 1] : k > 0.4 ? DIRT[(x + y) % 4 === 0 ? 2 : 0] : DIRT[2]; g.fillRect(gx(x), gy(y), 1, 1);
        }
        for (const d of Dw) {
          for (const [fx, fy] of [[-12, 2], [-9, -1], [-14, -2], [10, 3]]) { g.fillStyle = '#8a6c48'; g.fillRect(gx((d.x + fx) * s), gy((d.y + fy) * s), 1, 1); }
          for (let i = 0; i < 7; i++) { g.fillStyle = rr2() < 0.5 ? '#f6dd92' : '#e2c070'; g.fillRect(gx((d.x + (rr2() - 0.5) * 30) * s), gy((d.y + (rr2() - 0.5) * 12) * s), 1, 1); }
          for (let i = 0; i < 3; i++) { g.fillStyle = '#9aa0ad'; g.fillRect(gx((d.x + (rr2() - 0.5) * 26) * s), gy((d.y + (rr2() - 0.5) * 10) * s), 1, 1); }
        }
      }
      // little things: flowers, pebbles, clover (not on the path, the porch or the ring)
      let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let i = 0, n = R(260 * (B.y1 - B.y0) / (340 * s)); i < n; i++) {      // (as dense as ever over the bigger map)
        const x = r() * GW, y = r() * GH, wx = x + B.x0, wy = y + B.y0;
        if (wy < L.porch.y1 + 2 && wy > L.house.back - 2 * s && wx < L.house.x1 + 4) continue;

        const k = r();
        if (k < 0.25) { g.fillStyle = "#fff3c4"; g.fillRect(x, y, 2, 2); g.fillStyle = "#f2b443"; g.fillRect(x, y, 1, 1); }
        else if (k < 0.45) { g.fillStyle = "#f08aa4"; g.fillRect(x, y, 2, 2); g.fillStyle = "#fff"; g.fillRect(x + 1, y, 1, 1); }
        else if (k < 0.55) { g.fillStyle = "#b4d9f0"; g.fillRect(x, y, 2, 2); }
        else if (k < 0.7) { g.fillStyle = "#8a8f86"; g.fillRect(x, y, 3, 2); g.fillStyle = "#a9ada3"; g.fillRect(x, y, 2, 1); }
        else { g.fillStyle = "#58a058"; g.fillRect(x, y, 1, 1); g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x - 1, y + 1, 1, 1); }
      }
      // the country road across the top and the footpath up to it (the shared painter, as 3D, at this layout's scale)
      window.Village.paintRoad(g, L);
    }
    env.ground = ground; env.groundAt = { x: B.x0, y: B.y0 };
    window.Village.Seasons?.adopt?.("2d", ground);   // (creator C66.2: graded to the season's look, only when one is set up)

    // ---- grass tufts that sway (drawn every frame, cheap)
    let sd2 = 5; const r2 = () => ((sd2 = (sd2 * 16807) % 2147483647) / 2147483647);
    const tufts = [];
    for (let i = 0; i < 260; i++) {
      const x = B.x0 + r2() * (B.x1 - B.x0), y = B.y0 + 8 + r2() * (B.y1 - B.y0 - 8);
      if (y < L.porch.y1 + 3 && x < L.house.x1 + 4) continue;
      if (x > L.garden.x0 - 2 && x < L.garden.x1 + 2 && y > L.garden.y0 - 2 && y < L.garden.y1 + 2) continue;
      tufts.push({ x, y, h: 2 + Math.floor(r2() * 2), c: r2() < 0.5 ? "#5ea84a" : "#9ad670" });
    }
    // (the shared plant set is drawn with everything else, sorted by depth: see drawTuft / drawFlower)
    env.drawGrass = () => {};

    // ---- trees: big and leafy (about 2.5–3× Pip), clusters of leaves that sway, the top more than the bottom
    function blobCanvas(r, shades, seed) {
      const c = document.createElement("canvas"), D = r * 2 + 3; c.width = D; c.height = D; const g = c.getContext("2d");
      let sd = seed; const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
        const d = (x * x + y * y) / (r * r); if (d > 1 + (rr() - 0.5) * 0.25) continue;
        const lit = -x * 0.5 - y * 0.85 + (rr() - 0.5) * 3.2;
        g.fillStyle = lit > r * 0.55 ? shades[0] : lit > -r * 0.25 ? shades[1] : shades[2];
        g.fillRect(x + r + 1, y + r + 1, 1, 1);
      }
      // outline
      const id = g.getImageData(0, 0, D, D), d = id.data, o = new Uint8ClampedArray(d);
      for (let y = 0; y < D; y++) for (let x = 0; x < D; x++) { const i = (y * D + x) * 4; if (d[i + 3]) continue; const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const X = x + a, Y = y + b; return X >= 0 && Y >= 0 && X < D && Y < D && d[(Y * D + X) * 4 + 3]; }); if (nb) { o[i] = 42; o[i + 1] = 28; o[i + 2] = 36; o[i + 3] = 255; } }
      g.putImageData(new ImageData(o, D, D), 0, 0);
      return c;
    }
    // fit a cluster layout into the 3D tree's silhouette box (screen px: half width hw, canopy from zb to zt above the base)
    function fitClusters(list, hw, zb, zt, sh, seed) {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [x, z, r] of list) { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); z0 = Math.min(z0, z - r); z1 = Math.max(z1, z + r); }
      const sxk = (2 * hw) / (x1 - x0), szk = (zt - zb) / (z1 - z0), rk = (sxk + szk) / 2;
      const cl = list.map(([x, z, r], j) => { const rr = Math.max(3, R(r * rk)); const cz = zb + (z - z0) * szk; return { x: (x - (x0 + x1) / 2) * sxk, z: cz, r: rr, c: blobCanvas(rr, sh, seed + j * 5), ph: j * 0.7, hk: (cz - zb) / Math.max(1, zt - zb) }; });
      cl.sort((a, b) => a.z - b.z); return cl;
    }
    // the 3D style's tree boxes (world px), so both styles' trees cover the same ground and sky
    const OAK = { w: 86, h: 128, zb: 66, zt: 120 }, FRUITBOX = { w: 72, h: 104, zb: 64, zt: 90 }, KZ = s;   // fitted to the 3D silhouettes (overlay-checked)
    env.FRUITBOX = FRUITBOX;
    const TREE_SH = [["#7cc06a", "#4f9a4a", "#2f6a3a"], ["#8ccf72", "#5aa84e", "#367540"], ["#a8c860", "#6a9a40", "#43682e"]];
    const trees = L.trees.map((p, i) => {
      const sh = TREE_SH[i % 3];
      const clusters = fitClusters([[0, 44, 13], [-11, 38, 10], [11, 38, 10], [-6, 52, 10], [7, 51, 10], [0, 30, 11], [-13, 28, 7], [13, 29, 7], [0, 58, 7]], OAK.w / 2 * KZ, OAK.zb * KZ, OAK.zt * KZ, sh, 7 + i * 13);
      clusters.forEach((c) => { c.ph += i; });
      return { ...p, i, k: 1, clusters, trunkH: R(OAK.zb * KZ + 8), ph: i * 1.3 };
    });
    // ---- (2026-10-10) the seasons' trees, bushes and garden (the calendar's season, Village.Seasons.trees(): null while no
    // look is set up, and then nothing here is used: as painted). The colours are the 3D style's (art3d/scenery3d.js
    // SEASON_C: keep them the same): spring fresh green and blossom, autumn gold, orange and red with a few leaves
    // falling, winter bare branches with snow on the boughs, the bushes bare twigs under snow, the garden under snow
    const SEASON_C = {
      spring: { sh: ["#9ed672", "#70b450", "#4a8c40"], bloom: { oak: ["#f6f8d4", "#e6eea6"], apple: ["#ffffff", "#ffd4e2", "#f6a6c6"], pear: ["#ffffff", "#f6f4e6"], bush: ["#ffffff", "#ffd4e2", "#f6a6c6", "#fff0a0"] } },
      autumn: { sets: [["#f0b23a", "#c8862a", "#8a5a22"], ["#e8823a", "#b8582a", "#7a3a20"], ["#d4523a", "#a23630", "#6a2628"]] },
      winter: { twig: ["#a08a6c", "#7e6a52", "#5e4e3e"], snow: ["#f6f9fc", "#dce6ee"] },
      garden: { spring: ["#ffd4e2", "#fff4c0", "#e0f4b8", "#d8ccff"], autumn: ["#c8843a", "#a85a2a", "#d8b060", "#8a4a2a"] },
    };
    const treeSeason = () => { const se = window.Village?.Seasons?.trees?.() ?? null; return se === "spring" || se === "autumn" || se === "winter" ? se : null; };
    // a crown's clusters in a season: the same places, new leaves (spring, autumn); winter: one bare crown of branches
    function seasonClusters(base, se, kind, seed, box) {
      if (se === "winter") return [bareCrown2(box, seed, kind !== "oak")];
      return base.map((c, j) => {
        const sh = se === "autumn" ? SEASON_C.autumn.sets[(j + seed) % 3] : SEASON_C.spring.sh, cv = blobCanvas(c.r, sh, seed * 7 + j * 5);
        if (se === "spring") { const B = SEASON_C.spring.bloom[kind] ?? SEASON_C.spring.bloom.oak, g = cv.getContext("2d"), d = g.getImageData(0, 0, cv.width, cv.height).data, n = kind === "oak" ? 4 : 18;
          for (let i = 0; i < n * c.r / 4; i++) { const x = 2 + Math.floor(((seed * 31 + j * 17 + i * 53) % 97) / 97 * (cv.width - 4)), y = 2 + Math.floor(((seed * 13 + j * 29 + i * 37) % 89) / 89 * (cv.height - 4)); const q = (y * cv.width + x) * 4; if (d[q + 3] && !(d[q] === 42 && d[q + 1] === 28)) { g.fillStyle = B[i % B.length]; g.fillRect(x, y, kind === "oak" ? 1 : 2, 1); } } }
        return { ...c, c: cv };
      });
    }
    // (winter) branches forking up and out from the trunk's top, snow along their tops: one "cluster" (its canvas centred
    // on the crown) so the sway, the see-through and where a bird perches all work as they do for the leaves
    function bareCrown2(box, seed, fruit) {
      const { hw, zb, zt, z0 } = box, r = Math.ceil(Math.max(hw, (zt + 2 - z0) / 2)), D = r * 2 + 3, zc = (zt + 2 + z0) / 2;
      const c = document.createElement("canvas"); c.width = D; c.height = D; const g = c.getContext("2d");
      const at = (x, z) => [Math.round(r + 1 + x), Math.round(r + 1 - (z - zc))];
      let k = 0; const rr = () => { k++; const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      const limb = (x, z, a, len, w, depth) => {
        for (let i = 0; i < len; i++) { const [X, Y] = at(x + Math.cos(a) * i, z + Math.sin(a) * i); if (X < 1 || X >= D - 1 || Y < 1 || Y >= D - 1) return; g.fillStyle = "#6b4426"; g.fillRect(X, Y, Math.max(1, Math.round(w * (1 - i / len * 0.5))), 1); }
        if (depth <= 0) return;
        const ex = x + Math.cos(a) * len, ez = z + Math.sin(a) * len, kids = depth > 1 && rr() > 0.6 ? 3 : 2;
        for (let j = 0; j < kids; j++) limb(ex, ez, a + (j - (kids - 1) / 2) * (0.55 + rr() * 0.35), len * (0.62 + rr() * 0.18), Math.max(1, w - 1), depth - 1);
      };
      const L0 = (zt - z0) * (fruit ? 0.36 : 0.4);
      for (const [a, f] of [[Math.PI / 2, 1], [Math.PI / 2 + 0.75, 0.8], [Math.PI / 2 - 0.7, 0.85]]) limb(0, z0 + 2, a + (rr() - 0.5) * 0.2, L0 * f, fruit ? 2 : 3, 3);
      outlineCanvas(c);
      // snow on the boughs: the outline pixel over a branch, most of them
      const im = g.getImageData(0, 0, D, D), d = im.data, Sn = SEASON_C.winter.snow.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
      for (let y = 1; y < D - 1; y++) for (let x = 0; x < D; x++) { const q = (y * D + x) * 4, b = q + D * 4; if (d[q] === 42 && d[q + 1] === 28 && d[q + 3] && d[b] === 107 && d[b + 1] === 68 && ((x * 7 + y * 3 + seed) % 5)) { const S0 = Sn[(x + y) % 4 ? 0 : 1]; d[q] = S0[0]; d[q + 1] = S0[1]; d[q + 2] = S0[2]; } }
      g.putImageData(im, 0, 0);
      return { x: 0, z: zc, r, c, ph: seed * 0.7, hk: 0.35 };
    }
    // a few leaves falling from a crown in autumn (X, Y: its base on screen; top: the crown's bottom above it)
    function fallingLeaves(ctx, X, Y, top, w, ph, t) {
      const LC = ["#f0b23a", "#e8823a", "#d4523a"];
      for (let k = 0; k < 3; k++) { const q = ((t * 0.18 + ph * 0.37 + k * 0.33) % 1 + 1) % 1, lx = X + R((((ph * 7 + k * 13) % 10) / 10 - 0.5) * w + Math.sin(t * 1.7 + k * 2 + ph) * 3 * q), ly = R(Y - top + q * top); const f = Math.sin(t * 3 + k) > 0; ctx.fillStyle = LC[k]; ctx.fillRect(lx, ly, f ? 2 : 1, f ? 1 : 2); }
    }
    const clustersOf = (tr) => { const se = treeSeason(); if (!se) return tr.clusters; tr.bySeason ??= {}; return (tr.bySeason[se] ??= seasonClusters(tr.clusters, se, "oak", 7 + tr.i * 13, { hw: OAK.w / 2 * KZ, zb: OAK.zb * KZ, zt: OAK.zt * KZ, z0: tr.trunkH - 6 })); };
    function drawTree(ctx, tr, sx, sy, t) {
      const X = sx(tr.x), Y = sy(tr.y);
      ctx.fillStyle = "rgba(20,30,20,.3)"; ctx.beginPath(); ctx.ellipse(X, Y, 20, 5, 0, 0, Math.PI * 2); ctx.fill();
      // the trunk with a slight lean in the wind, and two roots
      const wob = env.treeWobble?.(tr.i) ?? 0, lean = env.wind(t, tr.x, 0.35) + wob * 1.2;
      for (let j = 0; j < tr.trunkH; j++) { const off = R(lean * j / tr.trunkH); ctx.fillStyle = OUT; ctx.fillRect(X - 3 + off, Y - j, 6, 1); ctx.fillStyle = "#8a5e3a"; ctx.fillRect(X - 2 + off, Y - j, 2, 1); ctx.fillStyle = "#6b4426"; ctx.fillRect(X + off, Y - j, 2, 1); if (j % 5 === 2) { ctx.fillStyle = "#4c2f1a"; ctx.fillRect(X + off, Y - j, 1, 1); } }
      ctx.fillStyle = "#6b4426"; ctx.fillRect(X - 4, Y - 1, 2, 2); ctx.fillRect(X + 2, Y - 1, 2, 2); ctx.fillStyle = OUT; ctx.fillRect(X - 5, Y, 1, 1); ctx.fillRect(X + 4, Y, 1, 1);
      // someone behind the leaves: the canopy goes see-through (as in 3D)
      if (env.treeFade?.(tr.i, { x: tr.x / KZ, y: tr.y / KZ })) ctx.globalAlpha = 0.42;
      for (const c of clustersOf(tr)) {
        const sw = env.wind(t + c.ph * 0.15, tr.x + c.ph * 9, 0.6 + c.hk * 1.6) + wob * (2 + c.hk * 3) + env.gsw(0.6 + c.hk * 1.4);
        const bob = R(Math.sin(t * 1.3 + c.ph) * 0.6 * (0.5 + env.gust) - env.pulse() * c.hk * 1.5 * KZ0);
        ctx.drawImage(c.c, R(X + c.x + sw - c.r - 1), R(Y - c.z + bob - c.r - 1));
      }
      ctx.globalAlpha = 1;
      if (treeSeason() === "autumn") fallingLeaves(ctx, X, Y, R(OAK.zb * KZ), OAK.w * KZ * 0.6, tr.ph, t);
      env.treeGhost?.(tr.i, { x: tr.x / KZ, y: tr.y / KZ }, ctx);
      env.afterTree?.(tr.i, ctx);
    }
    const bushes = L.bushes.map((p, i) => ({ ...p, i }));
    let bushArt = null;
    function drawBush(ctx, b, sx, sy, t) {
      // the 3D bush (30 × 20 world px, three leafy mounds) ×K; the shared plant sway (k 0.7) plus a jiggle while someone's
      // in it (vil.bushJiggle: the stray hiding, the cats' scuffle, his bush shaking on each beat), and the beat's bop
      bushArt ??= spr3(30, 20, 15, 18, (P) => { for (const [x, y, r] of [[9, 12, 7.5], [20, 12, 7.5], [15, 8, 7]]) P.ell(x, y, r, r * 0.82, sh3(["#8ccf72", "#5aa84e", "#367540"])); for (const [x, y, c] of [[11, 6, "#ffffff"], [19, 9, "#ffd27a"], [8, 11, "#f08aa4"], [23, 13, "#ffffff"]]) P.set(x, y, c); });
      const bx = b.x / KZ0, sway = R(((vil.plantSway ? vil.plantSway({ x: bx, ph: bx }, 0.7) : env.wind(t, b.x, 0.5)) + (vil.bushJiggle ? vil.bushJiggle(b.i) : 0)) * KZ0), bop = R((vil.plantBop ? vil.plantBop() : env.pulse() * 1.2) * KZ0);
      const X = sx(b.x), Y = sy(b.y), BA = bushFor(treeSeason());
      ctx.drawImage(BA.c, X - BA.ax + sway, Y - BA.ay - bop);
      // the stray hiding in it: two yellow-green eyes peeking out of the leaves now and then
      if (vil.stray?.bush === b.i && vil.stray.eyes > 0.5) { const ex = X + sway - 2, ey = Y - q(9) - bop; px(ctx, ex - 1, ey - 1, 6, 3, "#24482c"); for (const d of [0, 3]) { px(ctx, ex + d, ey, 2, 1, "#e6ff8a"); px(ctx, ex + d + 1, ey, 1, 1, "#1d1630"); } }
      // …or his head popping right out of the top of it (shared/village-core.js drawStrayPeek, as 3D)
      if (vil.stray?.bush === b.i && vil.stray.peek > 0) window.Village?.drawStrayPeek?.(ctx, X + sway, Y - bop, vil.stray, KZ0);
    }

    // (2026-10-10) the bush in a season (the 3D style's makeBush, ×K)
    const bushBy = {};
    function bushFor(se) {
      if (!se) return bushArt;
      return (bushBy[se] ??= spr3(30, 20, 15, 18, (P) => {
        const S = SEASON_C[se], mounds = [[9, 12, 7.5], [20, 12, 7.5], [15, 8, 7]];
        if (se === "winter") for (const [x, y, r] of mounds) P.ell(x, y, r, r * 0.82, (dx, dy) => (dy < -0.38 ? ((Math.round(x + dx * r) * 3 + Math.round(y + dy * r)) % 4 ? S.snow[0] : S.snow[1]) : (Math.round(x + dx * r) + Math.round((y + dy * r) * 1.3)) % 2 ? (dx > 0.3 ? S.twig[2] : S.twig[1]) : "rgba(0,0,0,0)"));
        else { mounds.forEach(([x, y, r], i) => P.ell(x, y, r, r * 0.82, sh3(se === "autumn" ? S.sets[i % 3] : S.sh)));
          if (se === "spring") [[11, 6], [19, 9], [8, 11], [23, 13], [14, 4], [17, 13], [6, 13], [25, 10]].forEach(([x, y], i) => P.set(x, y, S.bloom.bush[i % 4]));
          else { P.set(12, 7, "#8a4a2a"); P.set(22, 12, "#c8843a"); } }
      }));
    }
    // ---- the fruit trees (apple: red apples; pear: golden-green pears): big like the others, they shake when whacked
    const FRUIT_SH = { apple: ["#8ad070", "#58a84a", "#33703a"], pear: ["#a8d878", "#6fb050", "#3f7a3a"] };
    const fruitTrees = new Map();
    function fruitTreeOf(o, se = treeSeason()) {
      if (se) { const b = fruitTreeOf(o, null); b.bySeason ??= {}; return (b.bySeason[se] ??= { ...b, clusters: seasonClusters(b.clusters, se, o.fruitKind === "pear" ? "pear" : "apple", 301 + (o.fruitKind === "pear" ? 50 : 0), { hw: FRUITBOX.w / 2 * KZ, zb: FRUITBOX.zb * KZ, zt: FRUITBOX.zt * KZ, z0: b.trunkH - 6 }) }); }
      let tr = fruitTrees.get(o.id); if (tr) return tr;
      const sh = FRUIT_SH[o.fruitKind] ?? FRUIT_SH.apple;
      const clusters = fitClusters([[0, 42, 14], [-12, 36, 11], [12, 36, 11], [-6, 51, 10], [8, 50, 10], [0, 29, 11], [-15, 27, 7], [15, 28, 7], [0, 58, 8]], FRUITBOX.w / 2 * KZ, FRUITBOX.zb * KZ, FRUITBOX.zt * KZ, sh, 301 + (o.fruitKind === "pear" ? 50 : 0));
      tr = { k: 1, clusters, trunkH: R(FRUITBOX.zb * KZ + 7) }; fruitTrees.set(o.id, tr); return tr;
    }
    env.drawFruitTree = (ctx, X, Y, o, t, fade = false) => {
      const tr = fruitTreeOf(o), shakeX = R((o.wobble ?? 0) * 3), flash = (o.flash ?? 0) > 0;
      ctx.fillStyle = "rgba(20,30,20,.3)"; ctx.beginPath(); ctx.ellipse(X, Y, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
      for (let j = 0; j < tr.trunkH; j++) { const off = R(shakeX * j / tr.trunkH * 0.5); ctx.fillStyle = OUT; ctx.fillRect(X - 2 + off, Y - j, 5, 1); ctx.fillStyle = flash ? "#c09068" : "#8a5e3a"; ctx.fillRect(X - 1 + off, Y - j, 1, 1); ctx.fillStyle = flash ? "#a07850" : "#6b4426"; ctx.fillRect(X + off, Y - j, 2, 1); }
      ctx.fillStyle = "#6b4426"; ctx.fillRect(X - 3, Y - 1, 1, 2); ctx.fillRect(X + 3, Y - 1, 1, 2);
      if (fade) ctx.globalAlpha = 0.42;
      for (const c of tr.clusters) {
        const sw = env.wind(t + c.ph * 0.15, (o.x ?? 0) + c.ph * 9, 0.6 + c.hk * 1.6) + shakeX * (0.5 + c.hk) + env.gsw(0.6 + c.hk * 1.4);
        ctx.drawImage(c.c, R(X + c.x + sw - c.r - 1), R(Y - c.z - c.r - 1));
      }
      ctx.globalAlpha = 1;
      if (treeSeason() === "autumn") fallingLeaves(ctx, X, Y, R(FRUITBOX.zb * KZ), FRUITBOX.w * KZ * 0.6, (o.x ?? 0) * 0.13, t);
      // the fruit, hanging in the leaves (growing back ones swell in)
      for (const f of o.fruit ?? []) {
        if (!(f.grow > 0.05)) continue;
        // the 3D style's spot for this fruit (world px), ×K
        const fx = R(X + f.u * FRUITBOX.w * 0.3 * KZ + env.wind(t, (o.x ?? 0) + f.u * 30, 0.8) + shakeX + env.gsw(1.8)), fy = R(Y - (FRUITBOX.h * 0.5 - 3 + f.v * FRUITBOX.h * 0.32) * KZ);
        const big = f.grow >= 0.5;
        if (o.fruitKind === "pear") { ctx.fillStyle = OUT; ctx.fillRect(fx - 2, fy - 2, 4, 6); ctx.fillStyle = "#d8c860"; ctx.fillRect(fx - 1, fy, 2, big ? 3 : 2); ctx.fillRect(fx - 1 + (big ? 0 : 0), fy - 1, big ? 2 : 1, 1); ctx.fillStyle = "#fff0a0"; ctx.fillRect(fx - 1, fy, 1, 1); ctx.fillStyle = "#5a3a22"; ctx.fillRect(fx, fy - 2, 1, 1); }
        else { ctx.fillStyle = OUT; ctx.fillRect(fx - 2, fy - 1, big ? 5 : 4, big ? 5 : 4); ctx.fillStyle = "#e0343a"; ctx.fillRect(fx - 1, fy, big ? 3 : 2, big ? 3 : 2); ctx.fillStyle = "#ff9a9a"; ctx.fillRect(fx - 1, fy, 1, 1); ctx.fillStyle = "#4a7a2a"; ctx.fillRect(fx, fy - 2, 1, 1); }
      }
    };
    // where a bird perched in a tree's crown stands (shared/village-core.js PERCHES): the top of the leaves over screen
    // column X (and its neighbours: the feet), as drawn this frame, each cluster with its own sway and bob (as drawTree /
    // drawFruitTree). which: an oak's index in L.trees, or a fruit tree object; (X0, Y0) the tree's base on screen
    const blobTops = new WeakMap();
    const blobTop = (cv) => { let a = blobTops.get(cv); if (a) return a; const d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data; a = new Int16Array(cv.width).fill(9999); for (let x = 0; x < cv.width; x++) for (let y = 0; y < cv.height; y++) if (d[(y * cv.width + x) * 4 + 3]) { a[x] = y; break; } blobTops.set(cv, a); return a; };
    env.canopyTop = (which, X, X0, Y0, t) => {
      const oak = typeof which === "number", tr = oak ? trees[which] : fruitTreeOf(which); if (!tr) return null;
      const wob = oak ? env.treeWobble?.(tr.i) ?? 0 : 0, shakeX = oak ? 0 : R((which.wobble ?? 0) * 3), wx = oak ? tr.x : (which.x ?? 0);
      let top = 9999;
      for (const c of oak ? clustersOf(tr) : tr.clusters) {
        const sw = env.wind(t + c.ph * 0.15, wx + c.ph * 9, 0.6 + c.hk * 1.6) + (oak ? wob * (2 + c.hk * 3) : shakeX * (0.5 + c.hk)) + env.gsw(0.6 + c.hk * 1.4);
        const bob = oak ? R(Math.sin(t * 1.3 + c.ph) * 0.6 * (0.5 + env.gust) - env.pulse() * c.hk * 1.5 * KZ0) : 0;
        const left = R(X0 + c.x + sw - c.r - 1), tops = blobTop(c.c);
        // (never an endless loop: a column that isn't a sensible number skips this cluster: with a bird 10^17 px away the
        // k++ below added nothing and the 2D picture hung the page: the move fuzz)
        if (!Number.isFinite(left) || !Number.isFinite(X) || Math.abs(X - left) > 4096) { if (!env._ctSaid) { env._ctSaid = true; console.warn("2d: a tree crown's edge isn't a number", { which: oak ? which : which?.id, X, X0, sw, wob, shakeX, t }); } continue; }
        for (let k = X - left - 1; k <= X - left + 1; k++) if (k >= 0 && k < tops.length && tops[k] < 9999) top = Math.min(top, R(Y0 - c.z + bob - c.r - 1) + tops[k]);
      }
      return top < 9999 ? top : null;
    };
    // ---------------------------------------------------------------------------------------------- shared helpers
    // Scale pass (Oct 2026): the cottage, its rooms, the rail, the rockers and the props are built from the same geometry
    // as the 3D style (art3d/scenery3d.js), in 3D world px, mapped ×K onto the 2D grid, then painted in the old style
    // (flat colours, one shade, a dark outline). So both styles put every board, window and prop in the same place.
    const k = KZ0, q = (v) => R(v * k);                    // a 3D world length → 2D px
    const W3 = vil.L;                                       // the world layout (scale 1): the 3D numbers
    const fk = (v) => Math.floor(v * k + 1e-6);
    function px(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(R(x), R(y), R(w), R(h)); }
    // a painter in 3D px onto a 2D context at (X, Y): every rect lands on the 2D cells it covers (at least one)
    const p3 = (ctx, X, Y) => (x, y, w, h, c) => { const a = fk(x), b = fk(y); ctx.fillStyle = c; ctx.fillRect(X + a, Y + b, Math.max(1, fk(x + w) - a), Math.max(1, fk(y + h) - b)); };
    // the dark outline round everything opaque (also inside holes, as the 3D painter's outline does)
    function outlineCanvas(c) {
      const g = c.getContext("2d"), D = g.getImageData(0, 0, c.width, c.height), d = D.data, o = new Uint8ClampedArray(d), W = c.width, Hh = c.height;
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (d[i + 3]) continue; const nb = (x > 0 && d[i - 1]) || (x < W - 1 && d[i + 7]) || (y > 0 && d[i - W * 4 + 3]) || (y < Hh - 1 && d[i + W * 4 + 3]); if (nb) { o[i] = 42; o[i + 1] = 28; o[i + 2] = 36; o[i + 3] = 255; } }
      g.putImageData(new ImageData(o, W, Hh), 0, 0); return c;
    }
    // a little sprite painted in 3D px (w3 × h3, anchor ax3, ay3) at 2D size, with a 1px outline margin
    function spr3(w3, h3, ax3, ay3, paint) {
      const c = document.createElement("canvas"); c.width = fk(w3) + 3; c.height = fk(h3) + 3; const g = c.getContext("2d");
      const P = p3(g, 1, 1);
      const S = { rect: P, set: (x, y, col) => P(x, y, 1, 1, col), ell: (cx, cy, rx, ry, fn) => { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy <= 1) P(x, y, 1, 1, fn(dx, dy)); } } };
      paint(S); outlineCanvas(c);
      return { c, ax: fk(ax3) + 1, ay: fk(ay3) + 1, w: c.width, h: c.height };
    }
    const sh3 = (pal) => (dx, dy) => (dx < -0.3 && dy < -0.15 ? pal[0] : dx > 0.45 || dy > 0.5 ? pal[2] : pal[1]);
    // Biscuit's dog house (L.dogHouse), painted in 3D px by BOTH styles from this same painter and palette (a copy lives in
    // art2d/env-art.js and art3d/scenery3d.js: keep them the same). A front-gabled wooden kennel 40 wide, 22 to the eaves,
    // 32 to the ridge, its red shingled roof seen running back from the gable under a cream bargeboard; plank walls between
    // corner posts; the arched doorway (18 × 20, the top a half-circle) dark inside, his red-checked blanket and straw on the
    // floor; a white bone painted on the gable. 50 × 44, anchored at the middle of the front wall's foot (25, 42). set(x, y, c)
    const DOGHOUSE_PAL = { wallL: "#dcb27e", wall: "#c49762", wallD: "#9c7044", seam: "#7a5232", post: "#a8763f", postD: "#80562c", sill: "#6a4428",
      gable: "#d2a26c", gableSeam: "#a87a4a", roofL: "#c8604a", roofLs: "#a04434", roofHi: "#dc7a62", roofR: "#a84836", roofRs: "#7e3024", ridge: "#ecdcbc",
      trimL: "#fff4dc", trim: "#f0e0c0", trimD: "#c0a87c", doorTrim: "#8a5a30", doorTrimL: "#a87444",
      inside: "#2a1820", insideL: "#36222c", insideD: "#1c1016", blanket: "#c84a4a", cream: "#f2e2c8", blanketDk: "#7a3036", creamDk: "#8e7c68", straw: "#e6c870", strawDk: "#a88a48",
      bone: "#fffaf0", boneD: "#d8ccb0" };
    function paintDogHouse(set, C = DOGHOUSE_PAL) {
      const B = 42, cx = 25, hh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
      const edge = (dx) => 10 + 12 * Math.abs(dx) / 22.5;                                  // the bargeboard's lower edge (row)
      const inDoor = (dx, z, r) => Math.abs(dx) < r && (z < 11 || dx * dx + (z - 11) * (z - 11) < r * r);
      for (let y = 0; y < 44; y++) for (let x = 0; x < 50; x++) {
        const dx = x + 0.5 - cx, ax = Math.abs(dx), z = B - y + 0.5, e = edge(dx), left = dx < 0;
        let c = null;
        if (ax <= 22.5 && y >= e - 9 && y < e - 2) {                                        // the roof: shingle courses, the ridge cap
          const j = e - y - 2, course = Math.floor(j / 2.5), seam = j - course * 2.5 < 1 || (x + course * 2) % 5 === 0;
          c = ax < 1.5 ? C.ridge : left ? (seam ? C.roofLs : course >= 2 ? C.roofHi : C.roofL) : (seam ? C.roofRs : C.roofR);
        } else if (ax <= 22.5 && y >= e - 2 && y <= e + 0.5) c = y < e - 1 ? C.trimL : y < e ? C.trim : C.trimD;   // the bargeboard
        else if (ax <= 20 && y > e + 0.5 && z >= 21.5) {                                    // the gable: upright boards, the bone
          const bone = (ax < 4.5 && (y === 15 || y === 16)) || (ax >= 4.5 && ax < 6.5 && y >= 14 && y <= 17 && !(ax >= 5.5 && (y === 15 || y === 16)));
          c = bone ? (y >= 16 ? C.boneD : C.bone) : x % 4 === 0 ? C.gableSeam : C.gable;
        } else if (ax <= 20 && z > 0 && z < 21.5) {                                         // the front wall
          if (inDoor(dx, z, 9)) {                                                           // the doorway: his blanket, straw, the dark inside
            const chk = (Math.floor((dx + 9) / 3) + Math.floor(z / 2)) % 2 === 1, n = hh(x, y);
            if (z < 2.5) c = chk ? C.blanket : C.cream;
            else if (z < 9) c = n < 0.22 ? C.straw : n < 0.4 ? C.strawDk : z < 5 ? (chk ? C.blanketDk : C.creamDk) : (n < 0.6 ? C.strawDk : C.insideL);
            else c = z > 16 ? C.insideD : Math.floor(z) % 4 === 0 ? C.insideL : C.inside;
          } else if (inDoor(dx, z, 10.5)) c = left ? C.doorTrimL : C.doorTrim;   // its frame
          else if (ax > 18) c = (ax > 19 ? C.postD : C.post);                               // the corner posts
          else if (z < 1.5) c = C.sill;
          else if (z > 20.5) c = C.wallD;                                                   // (the shade under the eaves)
          else { const fz = Math.floor(z); c = fz % 4 === 3 ? C.seam : hh(Math.floor(x / 6), fz >> 2) > 0.8 && x % 6 === 0 ? C.seam : fz % 4 === 2 ? C.wallL : hh(x, fz) > 0.93 ? C.wallD : C.wall; }
        }
        if (c) set(x, y, c);
      }
      for (const [px, py] of [[6, 24], [6, 33], [43, 24], [43, 33]]) set(px, py, C.seam);    // nail heads on the posts
    }

    // ---- the props (3D sizes ×K): the broom, the watering can, the banjo, the pie, the dog's blanket, the bowls, the basket
    const SPR = {
      broom: spr3(12, 38, 5, 37, (P) => { P.rect(5, 0, 1, 26, "#b47c46"); P.rect(6, 0, 1, 26, "#8a5a30"); P.rect(3, 25, 6, 2, "#a03c3c"); for (let y = 27; y < 37; y++) for (let x = 1; x < 11; x++) if (x > (36 - y) * 0.25 && x < 11 - (36 - y) * 0.25) P.set(x, y, (x + (y >> 1)) % 3 ? "#e6c870" : "#b8984a"); }),
      can: spr3(19, 14, 8, 13, (P) => { P.ell(8, 8, 6, 5, sh3(["#d8e8f0", "#a2bccb", "#76909f"])); for (let i = 0; i < 6; i++) P.set(13 + i, 6 - i * 0.7, "#a2bccb"); P.rect(17, 1, 2, 2, "#76909f"); P.rect(4, 2, 8, 1, "#76909f"); P.set(4, 3, "#76909f"); P.set(12, 3, "#76909f"); }),
      banjo: spr3(12, 26, 6, 25, (P) => { P.ell(6, 19, 5.5, 5.5, (dx, dy) => (Math.hypot(dx, dy) < 0.72 ? (dx < -0.2 && dy < -0.2 ? "#fffbea" : "#efe2c2") : "#c08048")); P.rect(5, 1, 2, 13, "#6b4426"); P.rect(4, 0, 4, 2, "#6b4426"); }),
      pie: spr3(18, 9, 9, 8, (P) => { P.ell(9, 4.5, 8.5, 3.8, (dx, dy) => (Math.hypot(dx, dy) < 0.7 ? ((Math.round(dx * 11) + Math.round(dy * 6)) % 3 === 0 ? "#c63a52" : "#e8b060") : "#b97c3a")); P.rect(1, 7, 16, 1, "#cfd4e2"); }),
      blanket: spr3(36, 16, 18, 11, (P) => { for (let y = 2; y < 15; y++) for (let x = 1; x < 35; x++) P.set(x, y, ((Math.floor(x / 5) + Math.floor(y / 4)) % 2) ? "#c25a5a" : "#e8c8a0"); P.rect(1, 14, 34, 1, "#8a3a3a"); }),
      // Biscuit's dog house (paintDogHouse above, the same as 3D's) and his water bowl beside it
      dogHouse: spr3(50, 44, 25, 42, (P) => paintDogHouse(P.set)),
      waterBowl: spr3(14, 8, 7, 7, (P) => { P.ell(7, 4, 6.5, 3.2, sh3(["#e8eef4", "#b8c6d4", "#8a9aac"])); P.ell(7, 3.4, 4.6, 1.6, (dx, dy) => (dx < -0.2 && dy < 0 ? "#bfe4fa" : "#6aaee0")); P.set(5, 3, "#ffffff"); }),
      bowl: spr3(14, 8, 7, 7, (P) => { P.ell(7, 4, 6.5, 3.2, sh3(["#9cc0e8", "#6a90c8", "#4a6aa0"])); P.rect(2, 3, 10, 1, "#2f4a78"); }),
      bone: spr3(11, 5, 5, 3, (P) => { P.rect(2, 1, 7, 3, "#f4ecd8"); for (const [x, y] of [[1, 0], [1, 4], [9, 0], [9, 4]]) P.ell(x, y, 1.6, 1.6, () => "#fffaf0"); P.rect(2, 3, 7, 1, "#c9bc9c"); }),
      basket: spr3(20, 14, 10, 13, (P) => { P.ell(10, 8, 9, 5.5, (dx, dy) => (dy < -0.4 ? "#f6f1e6" : (Math.round(dx * 9) + Math.round(dy * 7)) % 2 ? "#c8a060" : "#a07a3a")); P.rect(3, 4, 14, 2, "#ffffff"); P.rect(6, 3, 6, 1, "#9cc0e8"); }),
    };
    env.SPR = SPR;

    // ---------------------------------------------------------------------------------------------- the cottage
    // A timber-and-plaster cottage under thatch, lit from the upper left. The still parts (walls, timbers, thatch,
    // chimney, window and door frames, the porch boards, the steps, the woodpile) are painted once with the window and
    // door holes left open; the rooms behind, the door, the shutters, the lantern and the pie go on each frame.
    const H = L.house, Pz = L.porch.z;
    const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const WD = { hi: "#c08a56", lt: "#a87442", md: "#8a5a32", gr: "#76492a", dk: "#5e3d22", kn: "#43291a", end: "#d6aa78" };
    const PK = { hi: "#d8ae7c", md: "#b88a58", gr: "#a47a4c", dk: "#93683e", kn: "#5e3f24" };   // the porch boards
    const PO = { hi: "#c8945e", md: "#a2703e", dk: "#7a5028" };                                     // the rail and its posts
    const PL = { hi: "#faf2de", md: "#efe4c8", mo: "#e5d7b6", sh: "#d2c09a", dsh: "#bba684" };
    const TH = { hi: "#f2cf80", lt: "#deb062", md: "#c79a4c", dk: "#a87c38", dd: "#86602a", moss: "#7f9e4c", moss2: "#5f8040" };
    const ST = { hi: "#bdb8c2", md: "#9a96a2", dk: "#7c7884", dd: "#5e5a66", mo: "#8e8a94" };
    const SHUT = ["#8cc0d8", "#5a90ac", "#406e88", "#2a4a60"];                                      // the shutters (as 3D)
    function beam(g, x, y, w, h, vertical, seed = 0) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const along = vertical ? j : i, across = vertical ? i : j, span = vertical ? w : h;
        let c = WD.md;
        if (across === 0) c = WD.hi; else if (across === span - 1 && span > 1) c = WD.dk;
        else if ((along * 3 + across * 7 + seed) % 11 === 0 || hash(along + seed * 31, across * 5) < 0.12) c = WD.gr;
        else if (hash(along * 2 + seed, across) > 0.9) c = WD.lt;
        g.fillStyle = c; g.fillRect(x + i, y + j, 1, 1);
      }
      if ((vertical ? h : w) > 8 && (vertical ? w : h) > 1) { const kk = 3 + Math.floor(hash(seed, x + y) * ((vertical ? h : w) - 6)); g.fillStyle = WD.kn; if (vertical) g.fillRect(x, y + kk, 1, 1); else g.fillRect(x + kk, y, 1, 1); }
    }
    function stones(g, x, y, w, h, seed = 0) {
      g.fillStyle = ST.mo; g.fillRect(x, y, w, h);
      for (let j = 0; j < h; j += 3) { let i = -((j / 3) % 2) * 2; while (i < w) { const sw = 3 + Math.floor(hash(i + seed, j) * 3); const x0 = Math.max(x, x + i), x1 = Math.min(x + w, x + i + sw - 1);
        for (let yy = y + j; yy < Math.min(y + h, y + j + 2); yy++) for (let xx = x0; xx < x1; xx++) { g.fillStyle = yy === y + j && xx < x0 + 2 ? ST.hi : xx === x1 - 1 || yy === y + j + 1 ? ST.dk : ST.md; g.fillRect(xx, yy, 1, 1); }
        i += sw; } }
    }
    // the openings in K space, relative to the house's left end (x) and the front-wall line at the ground (y, up < 0)
    const lx = (wx) => R(wx - H.x0), fy = (wy, z) => R(wy - H.front) - R(z);
    const winL = (Wn) => (Wn ? { x: lx(Wn.x - Wn.w / 2), y: -R(Wn.z1), w: R(Wn.w), h: R(Wn.z1 - Wn.z0 + k), win: Wn } : null);
    const WINS = [["window", L.window], ["gpWindow", L.gpWindow], ["upWindow", L.upWindow], ["loftWindow", L.loftWindow]].filter(([, w]) => w).map(([id, w]) => ({ id, ...winL(w) }));
    const doorL = { x: lx(L.door.x - L.door.w / 2), y: -R(L.door.z1), w: R(L.door.w), h: R(L.door.z1 - L.door.z0) };
    let houseCache = null;
    function paintHouse() {
      const w = R(H.x1 - H.x0), W1 = R(H.wall1), W2 = R(H.wall2), y1 = -W1, y2 = -W1 - W2;
      const ov = q(11), ridge = -R(H.wall1 + H.wall2 + H.roof + 12 * k), eave = y2 - 1;
      const chW = q(16), chX = R(L.chimney.x - H.x0 - chW / 2), chTop = fy(L.chimney.y, L.chimney.z);
      const xMin = -ov - 8, xMax = w + ov + 8, yMin = Math.min(chTop, ridge) - 5, yMax = R(L.steps.y1 - H.front) + 4;
      const cv = document.createElement("canvas"); cv.width = xMax - xMin; cv.height = yMax - yMin;
      const g = cv.getContext("2d"); g.translate(-xMin, -yMin);
      const P = (x, y, ww, hh, c) => { g.fillStyle = c; g.fillRect(R(x), R(y), ww, hh); };
      // ---- plaster: the ground floor, and the jettied upper floor (it sticks out a little each side); shade under the
      // jetty and the eaves, light from the upper left
      const plaster = (xa, xb, ya, yb) => { for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const n = hash(x >> 1, y >> 1), d = y - ya; let c = n > 0.82 ? PL.mo : n < 0.06 ? PL.hi : PL.md; if (d < 2) c = d < 1 ? PL.dsh : PL.sh; else if (x < xa + 3 && (x + y) % 3 === 0) c = PL.hi; g.fillStyle = c; g.fillRect(x, y, 1, 1); } };
      plaster(0, w - 1, y1 + 1, -1); plaster(-2, w + 1, y2 + 1, y1);
      for (const [x, y, n] of [[q(16), y1 + q(16), 4], [w - q(24), y2 + q(10), 3], [R(w * 0.55), y1 + q(30), 3]]) for (let i = 0; i < n; i++) P(x + (i % 2), y + i, 1, 1, PL.dsh);   // hairline cracks
      // ---- the stone footing
      stones(g, 0, -q(8), w, q(8), 3);
      // ---- the timber frame: corner posts, studs by the openings, a mid rail on the bare stretches, the jetty beam with
      // its joist ends, the wall plate, braces upstairs
      const vb = (x, ya, yb, ww = 2, sd = 0) => beam(g, x, ya, ww, yb - ya + 1, true, sd + x);
      vb(0, y1, -q(8)); vb(w - 2, y1, -q(8));
      vb(-2, y2, y1); vb(w, y2, y1);
      const low = [L.door, L.window, L.gpWindow].filter(Boolean), up = [L.upWindow, L.loftWindow].filter(Boolean);
      for (const o of low) for (const wx of [o.x - o.w / 2 - 4 * k, o.x + o.w / 2 + k]) vb(lx(wx), y1 + 2, -q(8), 2, 5);
      for (const o of up) for (const wx of [o.x - o.w / 2 - 4 * k, o.x + o.w / 2 + k]) vb(lx(wx), y2 + 2, y1 - 1, 2, 7);
      { let a0 = H.x0 + 4 * k; const segs = []; for (const o of low.slice().sort((a, b) => a.x - b.x)) { segs.push([a0, o.x - o.w / 2 - 4 * k]); a0 = o.x + o.w / 2 + 4 * k; } segs.push([a0, H.x1 - 4 * k]);
        for (const [a, b] of segs) if (b - a > 14 * k) { beam(g, lx(a), -R(H.wall1 * 0.5), lx(b) - lx(a) + 1, 2, false, 13); if (b - a > 26 * k) vb(lx((a + b) / 2) - 1, y1 + 2, -q(8), 2, 9); } }
      const brace = (xa, ya, xb, yb) => { const n = Math.max(Math.abs(xb - xa), Math.abs(yb - ya)); for (let i = 0; i <= n; i++) { const x = R(xa + (xb - xa) * i / n), y = R(ya + (yb - ya) * i / n); P(x, y, 1, 1, i % 4 === 0 ? WD.hi : WD.md); P(x + 1, y, 1, 1, WD.dk); } };
      if (L.upWindow && L.loftWindow) {
        const upL = L.upWindow.x + L.upWindow.w / 2 + 6 * k, upR = L.loftWindow.x - L.loftWindow.w / 2 - 8 * k, mid = (upL + upR) / 2;
        brace(lx(upL), y1 - 2, lx(mid - 2 * k), y2 + 2); brace(lx(mid + 2 * k), y2 + 2, lx(upR), y1 - 2);
        brace(lx(L.loftWindow.x + L.loftWindow.w / 2 + 6 * k), y1 - 2, lx(H.x1 - 6 * k), y2 + 2);
        brace(lx(H.x0 + 6 * k), y2 + 2, lx(L.upWindow.x - L.upWindow.w / 2 - 7 * k), y1 - 2);
      }
      beam(g, -2, y1 - 1, w + 4, 3, false, 4);                                                             // the jetty beam
      for (let x = -2; x <= w + 2; x += q(11)) { P(x, y1 + 2, 1, 1, WD.kn); P(x + 1, y1 + 2, 1, 1, WD.dk); }   // joist ends under it
      beam(g, -2, y2, w + 4, 2, false, 3);                                                                 // the wall plate
      // ---- the kitchen cookstove's stovepipe (L.stovepipe, as 3D): up from the back slope, painted before the thatch so the
      // ridge hides its foot; a thin iron pipe, a joint ring, soot at the mouth, a little conical cap
      if (L.stovepipe) {
        const SP = L.stovepipe, pw = Math.max(2, q(4)), p0 = lx(SP.x) - (pw >> 1), top = fy(SP.y, SP.z);
        for (let y = top + 2; y <= ridge + 2; y++) for (let i = 0; i < pw; i++) P(p0 + i, y, 1, 1, i === 0 ? "#8a8692" : i === pw - 1 ? "#2e2a34" : "#4a4652");
        P(p0 - 1, top + q(14), pw + 2, 1, "#2e2a34"); P(p0, top + 2, pw, 1, "#3a3238");
        P(p0 - 1, top + 1, pw + 2, 1, "#4a4652"); P(p0 - 1, top + 1, 1, 1, "#6a6672"); P(p0, top, pw, 1, "#8a8692");
      }
      // ---- the thatch: layered bundles, each row lapping the one below, a lit left edge, ragged drooping eaves, a woven
      // ridge cap and a bit of moss (the 3D roof's outline: 11 px of overhang, 22 px of slope inset at the ridge)
      for (let y = ridge; y <= eave + 3; y++) {
        const kk = (y - ridge) / (eave + 2 - ridge), inset = R((1 - Math.min(1, kk)) * q(22)), xa = -ov + inset, xb = w + ov - inset;
        for (let x = xa; x <= xb; x++) {
          const edge = R(Math.sin(x * 0.9 + Math.floor((y - ridge) / 4) * 2.1) * 0.7), row = Math.floor((y - ridge + edge) / 4), ry = (y - ridge + edge) - row * 4, n = hash(x * 3 + row * 17, y);
          let c = ry >= 3 ? TH.dk : n > 0.85 ? TH.hi : n > 0.55 ? TH.lt : TH.md;
          if (ry === 0 && n > 0.4) c = TH.hi;
          if ((x + row * 3) % 9 === 0 && ry < 3) c = TH.dd;
          if (x < xa + 2) c = n > 0.5 ? TH.hi : TH.lt; if (x > xb - 2) c = TH.dk;
          if (y > eave + 1) c = n > 0.5 ? TH.dd : TH.dk;
          g.fillStyle = c; g.fillRect(x, y, 1, 1);
        }
      }
      for (let x = -ov; x <= w + ov; x++) { const n = hash(x, 5) > 0.55 ? 1 : 0; if (n) P(x, eave + 4, 1, 1, TH.dd); }
      for (let x = -ov + q(22); x <= w + ov - q(22); x++) { P(x, ridge - 1, 1, 1, TH.dd); P(x, ridge, 1, 1, x % 4 < 2 ? TH.hi : TH.dk); P(x, ridge + 1, 1, 1, x % 4 >= 2 ? TH.lt : TH.dd); }
      for (const [u, row] of [[0.18, 2], [0.62, 4], [0.4, 6], [0.82, 3]]) { const x = R(w * u), y = ridge + R(row * 7 * k) + 1; for (let i = -2; i <= 2; i++) P(x + i, y, 1, 1, (x + i) % 2 ? TH.moss : TH.moss2); P(x - 1, y - 1, 3, 1, TH.moss); }
      // ---- the stone chimney (in front of the thatch), its cap, soot at the flue
      // (a stack up through the roof just in front of the ridge, over the living room's hearth, as 3D: sitting in the thatch
      // a little way down the front slope, a shadow under it)
      const chBot = ridge + q(16);
      stones(g, chX, chTop + 2, chW, Math.max(3, chBot - chTop - 2), 11);
      P(chX - 1, chBot, chW + 2, 1, TH.dd); P(chX + 1, chBot + 1, chW - 2, 1, TH.dk);
      P(chX - 1, chTop, chW + 2, 1, ST.hi); P(chX - 1, chTop + 1, chW + 2, 1, ST.dk); P(chX + 2, chTop - 1, chW - 4, 1, "#3a3238");
      // ---- the landing's little window upstairs (L.landingWindow, as 3D): painted glass, the dim landing behind with
      // Grandma's sampler on its wall, a glint, the cross bars, a frame and a sill (the night-light's glow is drawn live)
      if (L.landingWindow) {
        const LW = L.landingWindow, a = lx(LW.x - LW.w / 2), b = lx(LW.x + LW.w / 2) - 1, t = -R(LW.z1), u = -R(LW.z0);
        P(a, t, b - a + 1, u - t + 1, "#5c4436"); P(a, u - 1, b - a + 1, 2, "#3e2a26");
        P(a + 1, t + 1, 3, 3, "#f2e6c8"); P(a + 1, t + 1, 3, 1, "#a87442"); P(a + 2, t + 2, 1, 1, "#d8505a");
        P(b - 1, t + 1, 1, 1, "#e8f4fa");
        const mx = R((a + b) / 2), my = R((t + u) / 2); P(mx, t, 1, u - t + 1, WD.dk); P(a, my, b - a + 1, 1, WD.dk);
        beam(g, a - 1, t - 2, b - a + 3, 2, false, 31); P(a - 1, t, 1, u - t + 1, WD.lt); P(b + 1, t, 1, u - t + 1, WD.dk);
        g.fillStyle = PK.hi; g.fillRect(a - 2, u + 1, b - a + 5, 1); g.fillStyle = PK.dk; g.fillRect(a - 2, u + 2, b - a + 5, 1);
      }
      // ---- the windows: holes (the rooms are drawn live behind), a head beam, jambs, a cross of glazing bars, a sill; a
      // flower box under the kitchen and GrandPip's windows
      for (const o of WINS) {
        g.clearRect(o.x, o.y, o.w, o.h);
        const a = o.x - 1, b = o.x + o.w, t = o.y - 1, u = o.y + o.h;
        beam(g, a - 1, t - 2, b - a + 3, 2, false, a);
        P(a, t, 1, u - t, WD.lt); P(b, t, 1, u - t, WD.dk);
        const mx = R((a + b) / 2), my = R(t + (u - t) * (o.id === "window" ? 0.3 : 0.42));   // (the kitchen window's bar higher, as 3D)
        P(mx, t + 1, 1, u - t - 1, WD.dk); P(a + 1, my, b - a - 1, 1, WD.dk);
        g.fillStyle = PK.hi; g.fillRect(a - 2, u, b - a + 5, 1); g.fillStyle = PK.dk; g.fillRect(a - 2, u + 1, b - a + 5, 1);   // the sill
        if (o.id === "window" || o.id === "gpWindow") {
          beam(g, a - 1, u + 2, b - a + 3, 3, false, u);
          const cols = ["#f08aa4", "#ffd24a", "#ffffff", "#b49aff", "#ff9a4a"];
          for (let x = a; x <= b; x += 2) { const c = cols[Math.floor(hash(x, 3) * 5)]; P(x, u + 1, 1, 1, "#4e9450"); P(x, u, 1, 1, c); if (hash(x, 7) > 0.5) P(x + 1, u + 1, 1, 1, "#3e7a40"); }
        }
      }
      // ---- the door: the opening, a frame (head beam, posts), a horseshoe over it, a stone threshold
      g.clearRect(doorL.x, doorL.y, doorL.w, doorL.h);
      { const a = doorL.x - q(4), b = doorL.x + doorL.w + q(3) - 1, t = -R(L.door.z1 + 2 * k), bot = doorL.y + doorL.h;
        beam(g, a - 1, t - 1, b - a + 3, 2, false, 23); vb(a, t + 1, bot - 1, 2, 24); vb(b - 1, t + 1, bot - 1, 2, 25);
        const hx = R((a + b) / 2), hy = t - 5;
        for (const [dx, dy] of [[-2, 0], [-2, 1], [-1, 2], [0, 2], [1, 2], [2, 1], [2, 0]]) P(hx + dx, hy + dy, 1, 1, dy >= 2 ? "#7c7884" : "#a29ea8");
        P(hx - 2, hy - 1, 1, 1, "#d0ccd6"); P(hx + 2, hy - 1, 1, 1, "#d0ccd6"); P(hx, hy - 2, 1, 1, WD.kn);
        stones(g, a + 1, bot, b - a - 1, 2, 5); }
      // ---- the porch: boards running along it (lit nosing, dark gaps, nail heads, worn pale toward the door, a shadow
      // along the wall), the fascia board; the steps (treads with a lit nosing, dark risers)
      const py0 = fy(L.porch.y0, Pz), py1 = fy(L.porch.y1, Pz), xa = lx(L.porch.x0), xb = lx(L.porch.x1), dX = lx(L.door.x);
      for (let y = py0; y <= py1; y++) {
        const board = Math.floor((y - py0) / 3), ry = (y - py0) % 3;
        for (let x = xa; x <= xb; x++) {
          const wave = Math.sin(x * 0.32 + board * 3.1) + Math.sin(x * 0.08 + board);
          let c = ry === 2 ? PK.kn : ry === 0 ? PK.hi : Math.abs(wave) < 0.25 ? PK.dk : PK.md;
          if (Math.abs(x - dX) < q(9) && ry === 1 && (x + y) % 2) c = PK.hi;
          if ((x - xa + board * 7) % 18 === 0 && ry === 1) c = "#5a5660";
          if (y === py0) c = PK.kn;
          g.fillStyle = c; g.fillRect(x, y, 1, 1);
        }
      }
      for (let r = 1; r <= Pz; r++) for (let x = xa; x <= xb; x++) P(x, py1 + r, 1, 1, r === 1 ? WD.hi : r === R(Pz) ? WD.dk : x % 8 === 0 ? WD.dk : WD.md);
      // (as 3D: two even steps, each the same rows: a shaded back, grain along the board, a lit nosing, a dark riser;
      // stringers down both sides, and any spare row at the top the shadow under the porch's nosing)
      { const Sp = L.steps, s0 = lx(Sp.x0), s1 = lx(Sp.x1), top = fy(Sp.y0, Pz) + 1, bot = fy(Sp.y1, 0);
        const n = 2, per = Math.floor((bot - top + 1) / n), y0 = bot + 1 - per * n;
        const rise = Pz / (n + 1), dep = (Sp.y1 - Sp.y0) / n, rr = Math.max(1, R(per * rise / (rise + dep))), tr = per - rr;
        if (y0 > top) P(s0, top, s1 - s0 + 1, y0 - top, PK.kn);
        for (let i = 0; i < n; i++) for (let r = 0; r < per; r++) for (let x = s0; x <= s1; x++) {
          const wave = Math.sin(x * 0.32 + i * 3.1) + Math.sin(x * 0.08 + i);
          let c = r >= tr ? (r === per - 1 ? PK.kn : PK.dk) : r === tr - 1 ? PK.hi : r === 0 ? PK.dk : Math.abs(wave) < 0.25 ? PK.dk : PK.md;
          if (r === 1 && tr > 3 && (x === s0 + 2 || x === s1 - 2)) c = "#5a5660";              // the nail heads
          if (x === s0 || x === s1) c = PK.kn;                                                     // the stringers
          P(x, y0 + i * per + r, 1, 1, c);
        } }
      // ---- the woodpile at the porch's left end: split logs stacked, end grain out
      { const wx0 = -q(2), wy0 = fy(L.porch.y1 + 3 * k, 0);
        for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) { const cx = wx0 + R(i * 7 * k + r * 3.5 * k), cy = wy0 - R(r * 6 * k);
          P(cx - 1, cy - 2, 3, 5, "#7a5028"); P(cx - 2, cy - 1, 5, 3, "#7a5028"); P(cx - 1, cy - 1, 3, 3, "#d8b47c"); P(cx - 1, cy - 1, 1, 1, "#e8c894"); P(cx, cy, 1, 1, "#9a6c3e"); } }
      // the lantern's iron bracket
      { const bx = lx(L.lantern.x), by = -R(L.lantern.z + 10 * k); P(bx - 3, by, 4, 1, "#4a4652"); P(bx, by + 1, 1, 1, "#4a4652"); P(bx - 3, by + 1, 1, 2, "#4a4652"); }
      outlineCanvas(cv);
      return { c: cv, xMin, yMin };
    }
    // the door: planks, two rails and a Z-brace, iron strap hinges, a ring pull, a little window (the glass is drawn under)
    const doorArt = (() => {
      const w = doorL.w, h = doorL.h, c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
      const P = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { const pl = R(x / (4 * k)), e = x === R(pl * 4 * k); P(x, y, 1, 1, e && x ? WD.kn : pl % 2 ? WD.lt : hash(x, y + 50) > 0.9 ? WD.gr : WD.md); }
      const r1 = R(h * 0.18), r2 = R(h * 0.78);
      P(0, r1, w, 1, WD.dk); P(0, r2, w, 1, WD.dk);
      for (let i = 0; i < r2 - r1 - 1; i++) P(R((w - 2) * i / (r2 - r1 - 2)), r2 - 1 - i, 1, 1, WD.hi);     // the Z
      for (const y of [r1 - 1, r2 - 1]) { P(0, y, R(w * 0.55), 1, "#3a3640"); P(R(w * 0.55) - 1, y, 1, 1, "#8a8692"); }
      P(w - 3, R(h * 0.5), 1, 2, "#c8a040"); P(w - 4, R(h * 0.5) + 1, 1, 1, "#e8c060");
      const gw = R(w * 0.42), gx = R((w - gw) / 2), gy = R(h * 0.26), gh = R(h * 0.16);
      P(gx - 1, gy - 1, gw + 2, gh + 2, WD.kn); g.clearRect(gx, gy, gw, gh); P(gx + (gw >> 1), gy, 1, gh, WD.kn);
      return { c, glass: { x: gx, y: gy, w: gw, h: gh } };
    })();
    // the shutters: plank boards with battens and a heart cut-out (one pair per window; squeezed as they swing)
    const shutterArt = new Map(WINS.map((o) => {
      const w = Math.max(3, R(o.w / 2)), h = o.h, c = document.createElement("canvas"); c.width = w + 2; c.height = h + 2; const g = c.getContext("2d");
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { g.fillStyle = x % 2 === 0 ? SHUT[0] : (x + 1) % 4 === 0 ? SHUT[2] : SHUT[1]; if (x === w - 1) g.fillStyle = SHUT[2]; g.fillRect(1 + x, 1 + y, 1, 1); }
      g.fillStyle = SHUT[3]; for (const y of [1, h - 2, R(h / 2) + 2]) g.fillRect(1, 1 + y, w, 1);
      const hx = 1 + Math.floor(w / 2), hy = 1 + Math.floor(h / 2) - 2;
      for (const [dx, dy] of [[-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 2]]) g.clearRect(hx + dx, hy + dy, 1, 1);
      outlineCanvas(c); return [o.id, c];
    }));
    // the lantern by the door (9 × 19 world px): the cap and ring, the glass, a flickering flame
    function lantern(ctx, x, y, lit, t) {
      const P = p3(ctx, x, y);
      P(-4, -14, 9, 1, OUT); P(-3, -15, 7, 1, "#4a4652"); P(0, -18, 1, 3, "#4a4652"); P(-1, -19, 3, 1, "#4a4652");
      P(-4, -13, 1, 11, OUT); P(4, -13, 1, 11, OUT); P(-4, -2, 9, 2, "#4a4652"); P(-4, 0, 9, 1, OUT);
      P(-3, -13, 7, 11, lit > 0.05 ? "#ffe8a0" : "#8a96a8"); P(0, -13, 1, 11, "#4a4652");
      if (lit > 0.05) { const f = Math.floor(t * 12) % 3; P(-2 - (f === 1 ? 1 : 0), -10 - (f === 2 ? 1 : 0), 3, 5, "#ff9a30"); P(-1, -9, 1, 3, "#fff6c0"); }
    }

    // ---------------------------------------------------------------------------------------------- the rooms behind the windows
    // (tools/scale-spec.md "The inside of the house"): the 3D style's rooms, laid out in 3D px and mapped ×K. Each painter
    // gets the window's 2D opening and its 3D size, and hands back where people go (in 3D px from the opening's corner).
    const sin = Math.sin;
    const flameAt = (P, x, y, f, t, n = 4) => { for (let i = 0; i < n; i++) { const fh = R(2 + 4 * f * (0.6 + 0.4 * sin(t * (9 + i * 3) + i * 1.7))); P(x + i * 2, y - fh, 2, fh, i % 2 ? "#ff8a30" : "#ffc040"); P(x + i * 2, y - Math.max(1, fh - 2), 1, Math.max(1, fh - 2), "#fff0a0"); } };
    // the big window (as 3D) (layout pass, Oct 2026): the DINING ROOM behind it (the table with its linen cloth, the ladder-back
    // chairs behind it, a jug of wildflowers), and through the wide doorway in its back wall (3D px 24..41) the kitchen:
    // its back window, Mom's work counter with the crocks, the bread bowl and the rolling pin. Whoever's at the back (the
    // counter, the chairs) is drawn before the table, whoever's nearer the glass after it.
    function room(ctx, P, w, h, t, Hs, drawWho) {
      const fl = h - 5, F = fl, X0 = 0, Q = P, dk = Hs.night, lit = (Hs.stove ?? 0) > 0.1;
      Q(0, 0, w, h, dk ? "#3a2832" : "#7a5040"); for (let x = 3; x < w; x += 6) Q(x, 0, 1, h, dk ? "#30222c" : "#6a4436");   // the back wall
      Q(0, F - 9, 34, 1, "#8a5a3a"); Q(0, F - 8, 34, 8, dk ? "#3a2420" : "#6a4030");                                                 // the wainscot
      Q(0, F, w, 5, "#4a2e2a"); for (let x = 0; x < w; x += 7) Q(x, F + 2, 5, 1, "#5a3a32");                                          // the floor
      Q(5, 4, 8, 6, "#c8a040"); Q(6, 5, 6, 4, "#9ac0e8"); Q(7, 7, 4, 1, "#5a8a4a");                                                   // a little framed picture
      // (the redesign, Oct 2026: the sideboard and its candlesticks against the back wall; the door into the kitchen at the
      // back wall's right end, 3D px 34..41, Mom's work counter seen through it)
      Q(13, F - 10, 13, 1, "#c68e58"); Q(13, F - 9, 13, 6, "#7a4c30"); Q(14, F - 7, 11, 1, "#5e3a22"); Q(14, F - 3, 1, 3, "#5e3a22"); Q(24, F - 3, 1, 3, "#5e3a22");   // the sideboard
      Q(15, F - 14, 1, 4, "#f2ecd8"); Q(23, F - 14, 1, 4, "#f2ecd8"); Q(15, F - 15, 1, 1, dk ? "#ffc860" : "#3a3238"); Q(23, F - 15, 1, 1, dk ? "#ffc860" : "#3a3238");   // its candlesticks
      const dx0 = 34, dx1 = w - 1, dt = F - 25, kf = F - 5;
      Q(dx0, dt, dx1 - dx0 + 1, F - dt, "#a88260"); for (let x = dx0 + 2; x <= dx1; x += 5) Q(x, dt, 1, kf - dt, "#987456");
      Q(dx0, kf, dx1 - dx0 + 1, F - kf, "#6a4a38");
      Q(dx0, kf - 6, dx1 - dx0 + 1, 6, "#a87e52"); Q(dx0, kf - 7, dx1 - dx0 + 1, 1, "#e8d8b8"); Q(dx0 + 1, kf - 4, dx1 - dx0 - 1, 1, "#7a5a40");
      Q(dx0 + 1, kf - 10, 3, 3, "#d8c8a8"); Q(dx0 + 4, kf - 9, 3, 2, "#e8e0d0");                                                          // a crock, the bread bowl
      if (lit) Q(dx1 - 1, kf - 12, 1, 4, "#ff9a40");                                                                                  // (the stove's glow at the edge)
      Q(dx0 - 1, dt - 1, 1, F - dt + 1, "#4a2e22"); Q(dx0 - 1, dt - 1, dx1 - dx0 + 2, 1, "#4a2e22");                                   // the doorway's frame
      const sp = { floor: fl, table: { x: X0 + 22 }, counter: { x: X0 + 38 }, mid: { x: X0 + w / 2 }, hearth: { x: X0 - 99 }, armchair: { x: X0 - 99, seat: fl - 6 }, rocker: { x: X0 - 99 } };
      drawWho?.(sp, "far");
      // the ladder-back chairs behind the table, the table and its linen cloth, a jug of wildflowers
      for (const cx of [8, 19, 30]) { Q(cx, F - 14, 1, 10, "#8a5a30"); Q(cx + 5, F - 14, 1, 10, "#8a5a30"); for (const y of [F - 13, F - 11, F - 9]) Q(cx, y, 6, 1, "#b47c46"); }
      Q(3, F - 6, 38, 3, "#f2e2c8"); for (let x = 3; x < 41; x += 3) Q(x, F - 4, 2, 1, "#fffaf0"); Q(3, F - 3, 38, 1, "#c8b8a0");   // (the linen cloth, a lace hem: the furniture library's table_dining)
      Q(5, F - 2, 1, 4, "#6a4028"); Q(39, F - 2, 1, 4, "#6a4028");
      Q(21, F - 9, 2, 3, "#9ac0e8"); Q(21, F - 11, 1, 2, "#f2d24a"); Q(22, F - 11, 1, 1, "#e85a8a");
      drawWho?.(sp, "near");
      return sp;
    }
    // GrandPip's little window (as 3D, layout pass Oct 2026): the LIVING ROOM is behind it now: the stone hearth on its back
    // wall (the fire, the mantel, the family portrait), Mom's sewing corner by the glass; his own room is behind the hearth wall
    function gpRoom(ctx, P, w, h, t, Hs, drawWho) {
      const fl = h - 4, F = fl, X0 = 0, Q = P, dk = Hs.night, fire = 0.35 + 0.65 * (Hs.hearth ?? 0.4), FLAME = (x, y) => flameAt(P, x, y, fire, t, 4);
      Q(0, 0, w, h, dk ? "#3a2832" : "#6e4a3a"); for (let x = 2; x < w; x += 6) Q(x, 0, 1, h, dk ? "#30222c" : "#5e4032");
      Q(0, F, w, 4, dk ? "#2a1e26" : "#4a2e2a");
      const hx = 2, hw = 11, hy = F - 16;                                                                                             // the corner hearth, on the left
      Q(hx - 3, hy - 3, hw + 6, F - hy + 3, "#8a8692"); Q(hx - 2, hy - 2, hw + 4, 1, "#b4b0ba"); Q(hx - 4, hy - 5, hw + 8, 2, "#6a4026");
      Q(hx + 1, hy + 1, hw - 2, F - hy - 1, "#1e1418"); Q(hx + 2, F - 3, hw - 4, 2, "#6a4028");
      FLAME(hx + 3, F - 3);
      Q(hx + 6, hy - 8, 3, 3, "#c8a040"); Q(hx + 7, hy - 7, 1, 1, "#fff6e0"); Q(hx, hy - 8, 1, 3, "#f2ecd8"); Q(hx + hw - 1, hy - 8, 1, 3, "#f2ecd8");   // the clock, the candlesticks
      Q(hx + 1, 1, 9, 5, "#7a4c30"); Q(hx + 2, 2, 7, 3, "#e8d8b0"); Q(hx + 3, 3, 1, 2, "#d85a5a"); Q(hx + 5, 3, 1, 2, "#5a7ac8"); Q(hx + 7, 3, 1, 1, "#7aa860");   // the family portrait
      const sp = { floor: fl, hearth: { x: X0 + hx + hw / 2 }, armchair: { x: X0 + 40 }, rocker: { x: X0 + 16 }, bed: { x: X0 - 99, y: fl }, rug: { x: X0 + 10 } };
      drawWho?.(sp, "far");
      // Mom's sewing corner by the glass: her rocker and her knitting, the yarn basket beside it (the sewing table just out
      // of sight to the right)
      Q(14, F - 10, 6, 1, "#d8a066"); Q(14, F - 9, 1, 14, "#8a5a30"); Q(19, F - 9, 1, 14, "#5e3a1e"); Q(16, F - 9, 1, 8, "#b47c46"); Q(14, F - 1, 7, 2, "#e2c27a"); Q(20, F - 5, 3, 2, "#b49aff");
      Q(20, F - 3, 4, 5, "#c89a5a"); Q(20, F - 5, 2, 2, "#f29a9a"); Q(22, F - 5, 2, 2, "#9ac0f2"); Q(21, F - 6, 2, 1, "#f2e29a");
      drawWho?.(sp, "near");
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.16 * fire * (0.85 + 0.15 * sin(t * 13)); P(0, 0, w, h, "#ff9040"); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      return sp;
    }
    function bedroom(ctx, P, w, h, t, Hs) {
      const fl = h - 4, lit = Hs.candle > 0.1;
      P(0, 0, w, h, lit ? "#6a4636" : Hs.night ? "#2e2436" : "#6e5040"); P(0, fl, w, 4, "#3a2430");
      P(w - 10, fl - 6, 10, 6, "#a8583a"); P(w - 10, fl - 7, 10, 1, "#c87850"); P(w - 8, fl - 7, 1, 7, "#c8a040"); P(w - 3, fl - 7, 1, 7, "#c8a040");   // the cedar chest at the bed's foot (as 3D)
      P(2, fl - 9, 3, 9, "#6b4426"); P(3, fl - 6, w - 13, 3, "#d8cfc0"); P(4, fl - 8, 4, 2, "#ffffff");      // the bed
      if (Hs.candle > 0.05) { P(0, fl - 10, 2, 4, "#fffbe8"); const f = Math.floor(t * 10) % 2; P(0, fl - 12 - f, 2, 2, "#ffc860"); }
      // (her wedding quilt, the little mirror, a jug of flowers on the wardrobe: as 3D)
      for (let x = 8; x < w - 11; x++) P(x, fl - 6, 1, 3, x % 4 === 0 ? "#e8a0a8" : x % 4 === 2 ? "#b8d098" : "#f2e2d0");
      P(w - 12, fl - 8, 1, 8, "#6b4426");                                                                   // the footboard
      P(11, 2, 5, 6, "#c8a040"); P(12, 3, 3, 4, Hs.night && !lit ? "#5a6a78" : "#cfe4ee"); P(12, 3, 1, 1, "#ffffff");
      return { floor: fl, bed: { x: 4, y: fl - 6 }, w };
    }
    // Pip's room, through the front window (as 3D): the storm scene's room as it stands inside, along the far wall
    function loft(ctx, P, w, h, t, Hs) {
      const F = h - 4, dk = Hs.night, Q = P;
      // (layout pass, Oct 2026: the room seen across, through the front window, as the storm scene has it and as it
      // really stands inside: everything along the far wall, the bedside table on the left, the bed with its knobbed
      // headboard on the left under his own window, the chest at its foot, the desk on the right under the lake painting)
      Q(0, 0, w, h, dk ? "#2a2234" : "#7a5644"); for (let x = 2; x < w; x += 5) Q(x, 0, 1, F, dk ? "#241c2e" : "#6a4a3a"); Q(0, F, w, 4, "#3a2430");
      Q(12, 2, 8, 6, "#a87344"); Q(13, 3, 6, 4, dk ? "#3a4a7a" : "#bfe0f4"); Q(15, 3, 1, 4, "#a87344"); Q(13, 5, 6, 1, "#a87344"); Q(11, 2, 1, 6, "#6a8ac8"); Q(20, 2, 1, 6, "#6a8ac8");   // his window, blue curtains
      Q(1, 1, 1, 4, "#6a4028"); Q(2, 1, 4, 2, "#d25a5a"); Q(2, 3, 2, 1, "#d25a5a");                                                // the pennant
      Q(26, 4, 2, 2, "#d25a5a"); Q(26, 5, 2, 1, "#f2e2c0");                                                                        // his cap on its peg
      Q(0, F - 6, 4, 1, "#c68e58"); Q(0, F - 5, 1, 5, "#6c4527"); Q(3, F - 5, 1, 5, "#6c4527");                                      // the bedside table
      Q(0, F - 9, 1, 3, "#fffbe8"); Q(0, F - 10, 1, 1, "#3a3238"); Q(1, F - 8, 1, 2, "#f2ecd8"); Q(2, F - 7, 1, 1, (Math.floor(t * 1.5) % 3) ? "#e88a2a" : "#ffd27a");   // the candle, the letter, the pendant
      Q(4, F - 10, 2, 10, "#8f5f36"); Q(4, F - 11, 2, 1, "#c68e58");                                                                // the headboard and its knob
      Q(5, F - 6, 21, 3, "#ece2cc"); Q(6, F - 7, 3, 2, "#fffbf2");                                                                  // the sheet, the pillow
      { const QC = ["#d46a64", "#f0c878", "#7a9ad8", "#88b870", "#e09a58", "#a87ac0"]; for (let x = 10; x < 26; x++) Q(x, F - 6, 1, 4, QC[Math.floor((x - 10) / 2) % 6]); Q(10, F - 6, 1, 4, "#fff4dc"); }   // the patchwork quilt
      Q(25, F - 7, 2, 7, "#8f5f36"); Q(25, F - 8, 2, 1, "#c68e58");                                                                 // the footboard
      Q(28, F - 4, 2, 4, "#ad6a3c"); Q(28, F - 5, 2, 1, "#d08a54"); Q(29, F - 5, 1, 5, "#7e8090");                                  // the end of his chest, at the bed's foot
      Q(1, F + 1, 4, 1, "#d25a5a"); Q(1, F, 3, 1, "#e2d6c2"); Q(4, F - 1, 1, 2, "#e2d6c2");                                         // the rocking horse, by the glass
    }
    // someone in a room: their 2D frame with the feet at (x, y) in 3D px from the opening's corner (as 3D's put())
    const npcF = (n) => (n.id === "biscuit" ? Quad.frame(n) : n.id === "patches" || n.id === "soot" ? (Quad.frame(n) ?? OldCat.frame(n)) : OldNPC.frame(n));   // (Patches indoors: shared/village-patches.js)
    // (Mom passing behind the panes, side on: down by her sprite's neck, so her head still sits in the upper pane as 3D)
    // (sc: drawn bigger or smaller for their depth in the room; shade: dimmer at the back, as 3D)
    function putIn(ctx, X0, Y0, fake, x, y, sc = 1, shade = 0) {
      const f = npcF(fake), dn = fake.id === "mom" && fake.look !== "S" ? (OldNPC.MOM.neck ?? 0) : 0; if (!f) return;
      if (sc === 1 && !shade) { ctx.drawImage(f.c, X0 + fk(x) - f.ax, Y0 + fk(y) - f.ay + dn); return; }
      ctx.save(); ctx.imageSmoothingEnabled = false; if (shade) ctx.filter = `brightness(${(1 - shade).toFixed(2)})`;
      ctx.drawImage(f.c, Math.round(X0 + fk(x) - f.ax * sc), Math.round(Y0 + fk(y) - (f.ay - dn) * sc), Math.round(f.c.width * sc), Math.round(f.c.height * sc)); ctx.restore();
    }
    function drawRooms(ctx, ox, oy, t) {
      const Hs = vil.house, inside = Hs.inside ?? {}, N = vil.npcs;
      for (const o of WINS) {
        const W0 = W3[o.id], X0 = ox + o.x, Y0 = oy + o.y, w3 = Math.round(W0.w), h3 = Math.round(W0.z1 - W0.z0) + 1;
        ctx.save(); ctx.beginPath(); ctx.rect(X0, Y0, o.w, o.h); ctx.clip();
        const P = p3(ctx, X0, Y0);
        if (o.id === "window") {
          const d = N.biscuit, view = vil.indoorView("window");
          // whoever is really in the kitchen (vil.indoorView: the same list, the same spots, depths and sizes as 3D)
          room(ctx, P, w3, h3, t, Hs, (sp, layer) => {
            const fl = sp.floor + 3;
            if (layer === "far" && inside.biscuit === "feet" && inside.grandpip !== "asleep") putIn(ctx, X0, Y0, { ...d, act: "nap", actT: t, dir: "W", look: "W", face: "sleep", visible: true }, sp.armchair.x + 12, fl + 2, 0.7);
            for (const q of view) if ((layer === "far") === q.far) { if (q.yarn) window.Village?.Patches?.drawYarn(ctx, X0 + fk(q.dx), Y0 + fk(fl + q.fy), q.sc, q.sc * k, q.yarn, "small"); else putIn(ctx, X0, Y0, q.n, q.dx, fl + (q.fy ?? q.dy), q.sc, q.shade); }   // (q.yarn: Patches' ball, as 3D)
          });
        } else if (o.id === "gpWindow") {
          // (the living room now, layout pass Oct 2026: whoever's by the hearth or in Mom's rocker, far then near, as 3D)
          gpRoom(ctx, P, w3, h3, t, Hs, (sp, layer) => { const fl = sp.floor + 3; for (const q of vil.indoorView("gpWindow")) if ((layer === "far") === q.far) { if (q.yarn) window.Village?.Patches?.drawYarn(ctx, X0 + fk(q.dx), Y0 + fk(fl + q.fy), q.sc, q.sc * k, q.yarn, "small"); else putIn(ctx, X0, Y0, q.n, q.dx, fl + (q.fy ?? q.dy), q.sc, q.shade); } });
        } else if (o.id === "upWindow") {
          const sp = bedroom(ctx, P, w3, h3, t, Hs);
          if (inside.mom === "bed" || inside.mom === "asleep") {
            const br = Math.round((sin(t * 1.8) + 1) / 2), bx = sp.bed.x, by = sp.bed.y;
            P(bx, by - 3, 5, 4, "#f2c3a0"); P(bx, by - 4, 5, 2, "#d85a5a");
            P(bx + 4, by - 1 - br, sp.w - 17, 3 + br, "#6a8ac8"); for (let i = 4; i < sp.w - 13; i += 3) P(bx + i, by - 1 - br, 1, 3 + br, "#c25a5a");
          }
        } else loft(ctx, P, w3, h3, t, Hs);
        ctx.restore();
      }
    }
    function drawHouse(ctx, sx, sy, t) {
      const ox = sx(H.x0), oy = sy(H.front), Hs = vil.house;
      houseCache ??= paintHouse();
      // behind the holes: the rooms (whoever's in), the doorway (dark, warm) and the door's glass
      drawRooms(ctx, ox, oy, t);
      const dx = ox + doorL.x, dy = oy + doorL.y, dw = doorL.w, dh = doorL.h;
      px(ctx, dx, dy, dw, dh, Hs.night ? "#2a1a24" : "#4a2e30"); px(ctx, dx, dy + dh - q(4), dw, q(4), Hs.night ? "#22161e" : "#3a2428");
      const gl = doorArt.glass; px(ctx, dx + gl.x, dy + gl.y, gl.w, gl.h, Hs.hearth > 0.5 || Hs.lantern > 0.5 ? "#ffcf7a" : "#9aa6b8");
      ctx.drawImage(houseCache.c, ox + houseCache.xMin, oy + houseCache.yMin);
      window.Village?.Seasons?.drawCap?.(ctx, houseCache.c, ox + houseCache.xMin, oy + houseCache.yMin, { fill: SNOW_FILL.thatch, out: OUT, key: "house" });
      // the door swings in on its hinge (left): the planks squeeze toward the hinge
      const dwid = Math.max(2, R(dw * (1 - (Hs.door ?? 0) * 0.8)));
      ctx.drawImage(doorArt.c, 0, 0, dw, dh, dx, dy, dwid, dh); px(ctx, dx + dwid, dy, 1, dh, OUT);
      // the shutters, open against the wall (the kitchen ones swing shut and open again when Mom's at the window)
      for (const o of WINS) {
        const sh = o.id === "window" ? Hs.shutters ?? 1 : 1, art = shutterArt.get(o.id), sw0 = art.width - 2, hh = o.h;
        const ww = Math.max(2, R(sw0 * (0.35 + 0.65 * sh))), X0 = ox + o.x, X1 = X0 + o.w, Y = oy + o.y;
        for (const side of [-1, 1]) { const xx = sh > 0.5 ? (side < 0 ? X0 - ww - 2 : X1 + 2) : (side < 0 ? X0 : X1 - ww); ctx.drawImage(art, 0, 0, art.width, art.height, xx - 1, Y - 1, ww + 2, hh + 2); }
      }
      // the pie cooling on the sill
      if (Hs.pie) { const p = SPR.pie; ctx.drawImage(p.c, sx(L.sill.x) - p.ax, oy - R(L.window.z0) + q(2) - p.ay); }
      // the lantern by the door
      lantern(ctx, sx(L.lantern.x), oy - R(L.lantern.z) + q(8), Hs.lantern ?? 0, t);
      // the landing's night-light glowing in the little upstairs window after bedtime (as render3d's drawCottage)
      if (L.landingWindow && (Hs.nightLight ?? 0) > 0.05) {
        const LW = L.landingWindow, gx = sx(LW.x) - q(4), gy = oy - R(LW.z0) - q(5), d = Math.max(1, q(2)), f = Math.sin(t * 7.3) + Math.sin(t * 11.1) > 1.2;
        ctx.globalAlpha = 0.55 * Hs.nightLight; px(ctx, gx - 1, gy - 1, d + 2, d + 2, "#c8803a"); ctx.globalAlpha = 1;
        px(ctx, gx, gy, d, d, f ? "#ffe08a" : "#ffc860");
      }
    }
    // the porch rail (in front of whoever's on the porch): a top rail, turned balusters, posts at the ends and the steps;
    // knee-high (13 world px) as in 3D, low enough that laps, hands, the banjo and the knitting show above it
    const railArt = (() => {
      // laid out on the cottage's own pixel grid (canvas x = house-local x − RX0) so it sits exactly on the porch boards
      // and steps: end posts flush with the porch's two ends, a post either side of the steps (hugging their outer
      // edges), a top and a bottom rail post to post, and balusters 1 px wide spaced evenly (2 px gaps, the same at the
      // posts), alike on both sides
      const xa = lx(L.porch.x0), xb = lx(L.porch.x1), s0 = lx(L.steps.x0), s1 = lx(L.steps.x1), RX0 = xa - 2;
      const w = xb - xa + 5, h = q(13), c = document.createElement("canvas"); c.width = w + 2; c.height = h + 2; const g = c.getContext("2d");
      const P = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(1 + x - RX0, 1 + y, ww, hh); };
      const posts = [[xa, xa + 1], [s0 - 2, s0], [s1, s1 + 2], [xb - 1, xb]];
      for (const [pa, pb] of [[posts[0], posts[1]], [posts[2], posts[3]]]) {
        const i0 = pa[1] + 1, span = pb[0] - i0, n = Math.max(1, R((span - 2) / 3)), gap = (span - n) / (n + 1);
        for (let i = 0; i < n; i++) { const x = i0 + R(gap * (i + 1) + i); P(x, 3, 1, h - 4, PO.md); P(x, R(8 * k), 1, 1, PO.hi); }
        const ra = pa[0], rw = pb[1] - pa[0] + 1; P(ra, 1, rw, 1, PO.hi); P(ra, 2, rw, 1, PO.dk); P(ra, h - 2, rw, 1, PO.md);
      }
      for (const [pa, pb] of posts) { P(pa, 0, pb - pa + 1, h - 1, PO.md); P(pa, 0, 1, h - 1, PO.hi); if (pb - pa > 1) P(pb, 1, 1, h - 2, PO.dk); P(pa, 0, pb - pa + 1, 1, PO.hi); }
      return outlineCanvas(c);
    })();
    function drawRail(ctx, sx, sy) { const X = sx(H.x0) + lx(L.porch.x0) - 2 - 1, Y = sy(H.front) + fy(L.porch.y1, Pz) - q(13) + q(4) - 1; ctx.drawImage(railArt, X, Y); window.Village?.Seasons?.drawCap?.(ctx, railArt, X, Y, { out: OUT, key: "rail" }); }
    // (2026-10-10) winter's snow on the roofs, posts and rails (Village.Seasons.roofs(): 0–1, eased at the season's change;
    // 0 with no look set up, and then nothing here draws). The thatch and the dog house's shingles are covered whole
    const SNOW_FILL = { thatch: Object.values(TH), dog: [DOGHOUSE_PAL.roofL, DOGHOUSE_PAL.roofLs, DOGHOUSE_PAL.roofHi, DOGHOUSE_PAL.roofR, DOGHOUSE_PAL.roofRs, DOGHOUSE_PAL.ridge] };
    env.SNOW_FILL = SNOW_FILL;
    function snowy(ctx, paint) { const k = window.Village?.Seasons?.roofs?.() ?? 0; if (!(k > 0.01)) return; const S = window.Village.Seasons.SNOW_C, a = ctx.globalAlpha; ctx.globalAlpha = a * Math.min(1, k); paint(S[0], S[1]); ctx.globalAlpha = a; }
    env.snowy = snowy;
    // the rocking chairs: built once for both styles (Village.Rocker in village-core.js: a real rocker that rolls on its
    // runners about the point they touch the boards), here at the 2D scale and palette; one picture per step, −4..4.
    // GrandPip's straw hat hangs on his rocker's left back post (vil.strawHat.at "chair"), rocking with it
    const rockers = new Map();
    const ROCK_PAL = { wood: ["#c08048", "#a06a3a", "#8a5a32", "#5e3d22"], seat: ["#e8cc8a", "#d4b06a", "#b8944e", "#8a6a3a"], out: OUT };
    const HAT_PAL = { straw: ["#fff2b0", "#f2d27a", "#dcb25e", "#ad823a"], band: ["#8a4a3c", "#683428"], out: OUT };
    const hangHat = {};
    const hatArt = (how) => (hangHat[how] ??= window.Village.Rocker.hatCanvas(k, HAT_PAL, how));   // ("peg" | "post": how it hangs)
    function rocker(step, hat = false, who = "gp") {
      const key = step + (hat ? "h" : "") + who;
      if (rockers.has(key)) return rockers.get(key);
      const RkV = window.Village.Rocker, yaw = RkV.yaw(who), ch = RkV.canvas(step, k, ROCK_PAL, yaw);
      let r = { c: ch.c, ax: ch.ax, ay: ch.ay };
      if (hat) {
        // (on the left back post, a little askew: the canvas grows to the left for it)
        const PAD = q(16), h = hatArt("post"), p = RkV.xf(step, RkV.PTS.postTop, yaw), X = PAD + ch.ax + (p[0] - 3) * k, Y = ch.ay + (p[1] - p[2]) * k;
        const c = document.createElement("canvas"); c.width = ch.c.width + PAD; c.height = ch.c.height; const g = c.getContext("2d");
        g.drawImage(ch.c, PAD, 0); g.drawImage(h.c, Math.round(X - h.ax), Math.round(Y - h.ay));
        r = { c, ax: ch.ax + PAD, ay: ch.ay };
      }
      rockers.set(key, r); return r;
    }
    function drawChair(ctx, sx, sy, at = L.chair, rk = vil.chair.rock) {
      const r = rocker(Math.max(-4, Math.min(4, R(rk * 4))), at === L.chair && vil.strawHat?.at === "chair", at === L.chair ? "gp" : "mom");
      ctx.drawImage(r.c, sx(at.x) - r.ax, sy(at.y) - R(Pz) - r.ay);
    }
    // GrandPip's straw-hat peg on the porch wall (L.hatPeg, left of the door): a little turned peg, his hat hanging on it
    // (or the peg bare while he's wearing it, or the hat's on his rocker)
    function drawHatPeg(ctx, sx, sy) {
      const P = L.hatPeg; if (!P) return;
      const X = R(sx(P.x)), Y = R(sy(P.y) - P.z);
      px(ctx, X - 2, Y - 1, 4, 4, OUT); px(ctx, X - 1, Y, 2, 2, "#a06a3a"); px(ctx, X - 1, Y, 1, 1, "#c08048"); px(ctx, X - 1, Y + 3, 2, 1, "#c4ad86");
      if (vil.strawHat?.at === "peg") { const h = hatArt("peg"); ctx.drawImage(h.c, X - h.ax, Y + 1 - h.ay); }
    }
    function drawGarden(ctx, sx, sy, t) {
      const G = L.garden, x0 = sx(G.x0), x1 = sx(G.x1), y0 = sy(G.y0), y1 = sy(G.y1);
      // (every pattern here is laid out in the bed's own pixels, never the screen's: keyed to the screen, the furrows,
      // the rows of flowers and their sway reshuffled every time the camera moved a pixel, and the bed flickered)
      px(ctx, x0, y0, x1 - x0, y1 - y0, "#5a3a26"); for (let x = 0; x < x1 - x0; x += 2) px(ctx, x0 + x, y0 + ((x >> 1) % 2), 1, 1, "#6e4a30");
      px(ctx, x0 - 1, y1, x1 - x0 + 2, 2, "#8a6a45"); px(ctx, x0 - 1, y1 + 2, x1 - x0 + 2, 1, OUT);
      const se = treeSeason();
      if (se === "winter") {   // (2026-10-10: the bed resting under snow, a few dry stalks poking through)
        const Sn = SEASON_C.winter.snow; px(ctx, x0, y0 - 1, x1 - x0, y1 - y0 + 1, Sn[0]);
        for (let x = 0; x < x1 - x0; x += 2) px(ctx, x0 + x, y1 - 1 - ((x >> 1) % 2), 1, 1, Sn[1]);
        for (let ly = 2; ly < y1 - y0; ly += 3) for (let lx = 2 + (ly % 2); lx < x1 - x0 - 1; lx += 4) if ((lx * 7 + ly * 3) % 5 < 2) px(ctx, x0 + lx, y0 + ly - 2, 1, 2, "#7e6a52");
        return;
      }
      const perk = vil.house.flowers, cols = SEASON_C.garden[se] ?? ["#f08aa4", "#fff3c4", "#e86a6a", "#b48ae8", "#f2b443"], stem = se === "autumn" ? "#8a7a3c" : "#4e9450";
      let i = 0;
      for (let ly = 1; ly < y1 - y0; ly += 2) for (let lxx = 1 + ((ly >> 1) % 2); lxx < x1 - x0 - 1; lxx += 3) {
        const x = x0 + lxx, y = y0 + ly;
        i++; const sw = R(env.wind(t, G.x0 + lxx * 2 + i, 0.5) + env.gsw(1.4)), h = 3 + (i % 2) + R(perk) + R(env.pulse() * 1.2 * KZ0) - (se === "spring" ? 1 : 0), droop = perk < 0.3 ? 1 : 0;
        for (let j = 1; j <= h; j++) px(ctx, x + (j > 2 ? sw : 0) + (j === h ? droop : 0), y - j, 1, 1, stem);
        const fx = x + sw + droop, fy = y - h - 1;
        px(ctx, fx, fy, 1, 1, cols[i % cols.length]); px(ctx, fx - 1, fy + 1, 1, 1, cols[i % cols.length]); px(ctx, fx + 1, fy + 1, 1, 1, cols[i % cols.length]); px(ctx, fx, fy + 1, 1, 1, "#ffe070");
      }
    }
    function drawFencePost(ctx, sx, sy, x, y, next) {
      const X = sx(x), Y = sy(y);
      if (next) { const nX = sx(next.x), nY = sy(next.y); for (const h of [5, 10]) { const n = Math.max(Math.abs(nX - X), Math.abs(nY - Y)); for (let i = 0; i <= n; i++) { const xx = R(X + (nX - X) * i / n), yy = R(Y + (nY - Y) * i / n) - h; px(ctx, xx, yy, 1, 2, "#8a5e36"); px(ctx, xx, yy - 1, 1, 1, OUT); px(ctx, xx, yy + 2, 1, 1, OUT); } } }
      px(ctx, X - 1, Y - 13, 2, 13, "#b47c46"); px(ctx, X, Y - 13, 1, 13, "#8a5a30"); px(ctx, X - 2, Y - 14, 4, 1, OUT); px(ctx, X - 2, Y - 13, 1, 13, OUT); px(ctx, X + 1, Y - 13, 1, 13, OUT);
      snowy(ctx, (S0) => { px(ctx, X - 2, Y - 16, 4, 1, OUT); px(ctx, X - 2, Y - 15, 4, 2, S0);
        if (next) { const nX = sx(next.x), nY = sy(next.y); for (const h of [5, 10]) { const n = Math.max(Math.abs(nX - X), Math.abs(nY - Y)); for (let i = 2; i <= n - 2; i++) { const xx = R(X + (nX - X) * i / n), yy = R(Y + (nY - Y) * i / n) - h; px(ctx, xx, yy - 2, 1, 1, OUT); px(ctx, xx, yy - 1, 1, 1, S0); } } } });
    }
    const fencePts = [];
    { const F = L.fence; for (let y = F.y0; y <= F.y1; y += 14 * s) fencePts.push({ x: F.x, y }); for (let x = F.x + 18 * s; x <= F.x1; x += 18 * s) fencePts.push({ x, y: F.yB }); }
    // Pip's little chair (3D: 18 × 23 world px, ×K): a slatted back, a seat lit from the upper left, four legs
    function drawStool(ctx, X, Y) {
      const W0 = "#b47c46", W1 = "#8a5a30", W2 = "#5e3d22";
      px(ctx, X - 4, Y - 14, 9, 1, OUT); px(ctx, X - 4, Y - 13, 9, 1, W0); px(ctx, X - 4, Y - 12, 9, 1, W1);
      for (const x of [X - 4, X + 4]) { px(ctx, x, Y - 13, 1, 7, W1); px(ctx, x - 1, Y - 13, 1, 7, OUT); }
      px(ctx, X + 5, Y - 13, 1, 7, OUT); px(ctx, X - 1, Y - 11, 1, 4, W1); px(ctx, X + 1, Y - 11, 1, 4, W1);
      px(ctx, X - 6, Y - 7, 12, 1, OUT); px(ctx, X - 5, Y - 6, 10, 1, W0); px(ctx, X - 5, Y - 5, 10, 1, W1); px(ctx, X - 6, Y - 6, 1, 2, OUT); px(ctx, X + 5, Y - 6, 1, 2, OUT);
      for (const x of [X - 5, X + 4]) px(ctx, x, Y - 4, 1, 4, W2);
      px(ctx, X - 3, Y - 4, 1, 3, W1); px(ctx, X + 2, Y - 4, 1, 3, W1);
    }
    // Pip's hay bed (3D: 54 × 30 world px, anchored at its middle front; head at the left) ×K
    function drawBed(ctx, X, Y, t, occupied) {
      const W0 = "#b47c46", W1 = "#8a5a30", W2 = "#5e3d22";
      px(ctx, X - 16, Y - 15, 5, 14, OUT); px(ctx, X - 15, Y - 14, 3, 13, W1); px(ctx, X - 15, Y - 14, 1, 13, W0); px(ctx, X - 15, Y - 14, 3, 1, W0);
      px(ctx, X + 11, Y - 11, 5, 10, OUT); px(ctx, X + 12, Y - 10, 3, 9, W1); px(ctx, X + 12, Y - 10, 1, 9, W0); px(ctx, X + 12, Y - 10, 3, 1, W0);
      for (let y = Y - 10; y < Y - 4; y++) for (let x = X - 11; x < X + 12; x++) px(ctx, x, y, 1, 1, (x * 3 + y * 5) % 7 === 0 ? "#c8a050" : y < Y - 8 ? "#f2d888" : "#e2c070");
      px(ctx, X - 11, Y - 11, 23, 1, OUT);
      px(ctx, X - 11, Y - 4, 23, 3, W1); px(ctx, X - 11, Y - 4, 23, 1, W0); px(ctx, X - 11, Y - 1, 23, 1, OUT);
      px(ctx, X - 10, Y, 2, 1, W2); px(ctx, X + 9, Y, 2, 1, W2);
      for (let y = -2; y <= 2; y++) for (let x = -3; x <= 3; x++) if ((x / 3.4) ** 2 + (y / 2.4) ** 2 <= 1) px(ctx, X - 8 + x, Y - 8 + y, 1, 1, y < 0 && x < 1 ? "#fffaf0" : y > 0 ? "#d9cdb6" : "#f1e8d6");
      if (!occupied) { const QC = ["#c25a5a", "#e8c070", "#6a8ac8", "#7aa860"]; for (let y = Y - 10; y < Y - 3; y++) for (let x = X - 1; x < X + 11; x++) px(ctx, x, y, 1, 1, x === X - 1 ? "#f4ecd8" : y === Y - 4 ? "#8a3a3a" : QC[(((x - X + 12) >> 2) + ((y - Y + 20) >> 2)) % 4]); }
    }
    env.drawStool = drawStool; env.drawBed = drawBed;

    // ---- by the road (as 3D, ×K): a split-rail fence along the far verge, the signpost at the footpath, a few stones
    const roadThings = [];
    {
      const Rd = L.road, F = Rd.fence, posts = [];
      for (let x = F.x0; x <= F.x1 + 0.5; x += F.step) posts.push(x);
      posts.forEach((x, i) => roadThings.push({ y: F.y, d: (ctx, sx, sy) => {
        const X = sx(x), Y = sy(F.y), ph = q(16);
        if (i < posts.length - 1) { const X2 = sx(posts[i + 1]); for (const hh of [q(6), q(12)]) for (let xx = X + 1; xx < X2 - 1; xx++) { px(ctx, xx, Y - hh - 1, 1, 1, OUT); px(ctx, xx, Y - hh, 1, 1, (xx - X) % 6 === 3 ? "#8a5e36" : "#b47c46"); px(ctx, xx, Y - hh + 1, 1, 1, OUT); } }
        px(ctx, X - 2, Y - ph - 1, 4, ph + 1, OUT); px(ctx, X - 1, Y - ph, 2, ph, "#b47c46"); px(ctx, X, Y - ph, 1, ph, "#8a5a30");
        snowy(ctx, (S0) => { px(ctx, X - 2, Y - ph - 3, 4, 1, OUT); px(ctx, X - 2, Y - ph - 2, 4, 2, S0);
          if (i < posts.length - 1) { const X2 = sx(posts[i + 1]); for (const hh of [q(6), q(12)]) for (let xx = X + 2; xx < X2 - 2; xx++) { px(ctx, xx, Y - hh - 2, 1, 1, OUT); px(ctx, xx, Y - hh - 1, 1, 1, S0); } } });
      } }));
      roadThings.push({ y: Rd.sign.y, d: (ctx, sx, sy) => {
        const X = sx(Rd.sign.x), Y = sy(Rd.sign.y), ph = q(26), bw = q(13), bh = q(5);
        ctx.fillStyle = "rgba(20,30,20,.25)"; ctx.beginPath(); ctx.ellipse(X, Y, 3, 1.2, 0, 0, Math.PI * 2); ctx.fill();
        px(ctx, X - 2, Y - ph - 1, 4, ph + 1, OUT); px(ctx, X - 1, Y - ph, 2, ph, "#b47c46"); px(ctx, X, Y - ph, 1, ph, "#8a5a30");
        const board = (x0, y0, dir) => {
          px(ctx, x0 - 1, y0 - 1, bw + 2, bh + 2, OUT); px(ctx, x0, y0, bw, bh, "#d8ae7c"); px(ctx, x0, y0 + bh - 1, bw, 1, "#93683e");
          const tx = dir < 0 ? x0 - 2 : x0 + bw + 1; px(ctx, tx, y0, 1, bh, OUT); px(ctx, dir < 0 ? x0 - 1 : x0 + bw, y0, 1, bh - 1, "#d8ae7c");   // the arrow's point
          for (let i = 1; i < bw - 1; i++) if (i % 3 !== 0) px(ctx, x0 + i, y0 + 1, 1, 1, "#5e3f24");
        };
        board(X - bw - 1, Y - q(25), -1); board(X + 2, Y - q(18), 1);
        snowy(ctx, (S0) => { px(ctx, X - 2, Y - ph - 3, 4, 1, OUT); px(ctx, X - 2, Y - ph - 2, 4, 2, S0); for (const [x0, y0] of [[X - bw - 1, Y - q(25)], [X + 2, Y - q(18)]]) { px(ctx, x0 - 1, y0 - 2, bw + 2, 1, OUT); px(ctx, x0 - 1, y0 - 1, bw + 2, 1, S0); } });
      } });
      for (const r of Rd.rocks) roadThings.push({ y: r.y, d: (ctx, sx, sy) => {
        const X = sx(r.x), Y = sy(r.y), w = Math.max(2, R(r.r));
        px(ctx, X - w, Y - q(3) - 1, w * 2, q(3) + 2, OUT); px(ctx, X - w - 1, Y - q(3), w * 2 + 2, q(3), OUT); px(ctx, X - w, Y - q(3), w * 2, q(3), "#a9adb3");   // (corners cut: a round stone) px(ctx, X, Y - q(3) + 1, w, q(3) - 1, "#8a8f96"); px(ctx, X - w + 1, Y - q(3), w, 1, "#c8ccd2");
      } });
    }

    // ---- the shared plant set (vil.plants): tufts and wildflowers on their stems, swaying in the wind and bopping to the
    // beat, sorted with everything else (as 3D)
    function drawTuft(ctx, sx, sy, tf) {
      const X = sx(tf.x * k), Y = sy(tf.y * k), sw = (vil.plantSway ? vil.plantSway(tf) : 0) * k, s2 = R(sw), s1 = R(sw * 0.5), bp = R((vil.plantBop ? vil.plantBop() : 0) * k), h = Math.max(2, q(tf.h));
const c1 = tf.c ?? "#4e9450"; px(ctx, X + s1, Y - h - bp, 1, h + bp, c1); px(ctx, X + 1 + s2, Y - h - 1 - bp, 1, h + 1 + bp, tf.c2 ?? "#5ea84a"); px(ctx, X + 2 + s2, Y - h + 1 - bp, 1, h - 1 + bp, c1);
      if (tf.head) px(ctx, X + 1 + s2, Y - h - 2 - bp, 1, 2, tf.head);   // (C65: the scatter's own colours, a cattail's head)
    }
    function drawFlower(ctx, sx, sy, fl) {
      const X = sx(fl.x * k), Y = sy(fl.y * k), s2 = R((vil.plantSway ? vil.plantSway(fl) : 0) * k), bp = R((vil.plantBop ? vil.plantBop() : 0) * k), h = Math.max(3, q(fl.h)) + bp;
      px(ctx, X, Y - h + 1, 1, h, "#4e9450"); px(ctx, X - 1 + s2, Y - h - 1, 3, 1, fl.c); px(ctx, X + s2, Y - h - 2, 1, 3, fl.c); px(ctx, X + s2, Y - h - 1, 1, 1, "#ffe070");
    }
    // ---- everything that stands on the ground, by depth
    env.entities = (t, ctx, sx, sy, o = {}) => {
      const out = [];
      // (occ: it can hide Pip; d(g) can paint it on another canvas: shared/village-seethrough.js, via render2d)
      out.push({ y: H.front - 0.6, occ: "house", d: (g = ctx) => drawHouse(g, sx, sy, t) });
      out.push({ y: L.chair.y - 0.2, d: () => drawChair(ctx, sx, sy) });
      out.push({ y: H.front - 0.5, d: () => drawHatPeg(ctx, sx, sy) });
      if (L.momChair) out.push({ y: L.momChair.y - 0.2, d: () => drawChair(ctx, sx, sy, L.momChair, vil.chair2?.rock ?? 0) });
      out.push({ y: L.porch.y1 + 0.2 * k, d: () => drawRail(ctx, sx, sy) });
      // Biscuit's dog house (him inside it: render2d draws him through its doorway, just after it) and his water bowl
      { const D = L.dogHouse; out.push({ y: D.front - 0.5 * k, occ: "dogHouse", d: (g = ctx) => { const b = SPR.dogHouse; g.drawImage(b.c, sx(D.x) - b.ax, sy(D.front) - b.ay); window.Village?.Seasons?.drawCap?.(g, b.c, sx(D.x) - b.ax, sy(D.front) - b.ay, { fill: SNOW_FILL.dog, out: OUT, key: "dog" }); } });
        out.push({ y: D.bowl.y, d: () => { const b = SPR.waterBowl; ctx.drawImage(b.c, sx(D.bowl.x) - b.ax, sy(D.bowl.y) - b.ay); } }); }
      out.push({ y: L.garden.y0, d: () => drawGarden(ctx, sx, sy, t) });
      for (const tr of trees) out.push({ y: tr.y, occ: "tree" + tr.i, d: (g = ctx) => drawTree(g, tr, sx, sy, t) });
      for (const b of bushes) out.push({ y: b.y, d: () => drawBush(ctx, b, sx, sy, t) });
      for (const rt of roadThings) out.push({ y: rt.y, d: () => rt.d(ctx, sx, sy) });
      fencePts.forEach((p, i) => out.push({ y: p.y, d: () => drawFencePost(ctx, sx, sy, p.x, p.y, fencePts[i + 1] && (fencePts[i + 1].x === p.x || fencePts[i + 1].y === p.y) ? fencePts[i + 1] : null) }));
      const PLS = vil.plants;
      if (PLS) { for (const tf of PLS.tufts) out.push({ y: tf.y * k, d: () => drawTuft(ctx, sx, sy, tf) }); for (const fl of PLS.flowers) out.push({ y: fl.y * k, d: () => drawFlower(ctx, sx, sy, fl) }); }
      for (const it of vil.items) {
        if (!it.visible) continue;
        out.push({ y: it.y * k, d: () => {
          const sp = SPR[it.kind]; if (!sp) return;
          ctx.drawImage(sp.c, R(sx(it.x * k)) - sp.ax, R(sy(it.y * k) - (it.z ?? 0) * k) - sp.ay);
        } });
      }
      return out;
    };
    return env;
  }
  window.OldEnv = { create };
})();
