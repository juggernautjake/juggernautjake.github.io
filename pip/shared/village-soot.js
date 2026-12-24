// Soot, the stray black cat: one persistent character with a continuous life. He is ALWAYS somewhere, and he only ever
// gets anywhere by visibly going there:
//   "yard"  out in the open (sitting, washing, loafing, napping in the sun, watching birds, wandering; shy of Pip)
//   "bush"  hidden in a bush (vil.stray { bush, eyes, peek, side }: his eyes glint in the leaves, the bush rustles)
//   "tree"  up an oak: he climbs the trunk (act "climb"), walks out along its low limb and lies on it (act "branch" /
//           "branchNap": the styles draw his tail hanging down off the limb, flicking: Soot.drawTail), climbs back down
//   "roof"  up on the cottage: up the oak by the cottage's right end, a leap onto the thatch, up to the ridge; walks it,
//           naps by the chimney; back down the same way
//   "sill"  sitting on a window sill outside, looking in (soot.sill: "window" | "gpWindow" up from the porch,
//           "upWindow" | "loftWindow" down from the roof's eave; soot.coord "sill", sortY in front of the cottage). If
//           Patches comes to the inside of that glass they have a staring match (vil.catStandoff: shared/village-patches.js)
//   "off"   off the map: only by walking out past the map's left, right or bottom edge (or along the road off either
//           end), where the camera never looks; later he walks back in from an edge
// He's never made invisible anywhere the viewer could see, except tucked in a bush. The stray scene (village-core:
// "stray", Patches' pounce / ambush) borrows him: goHide() takes him from wherever he is into its bush, bolt() sends him
// off after the scrap to one of the places above (a bush, an oak, the roof or off the edge), always running there.
// The aloft geometry (the limbs, the roof) comes from the shared layout L: Village.Soot.trees(L), .roof(L). While he's
// up (soot.coord "tree" | "roof") soot.sortY says where he sorts (just in front of his tree, or of the cottage) and
// soot.zOver his height; both renderers read those.
//   const S = Village.Soot.create(api)  (village-core passes its helpers)  S.life() · S.goHide(b, side) · S.plan(at, away)
//   S.bolt(x, y, plan) · S.debug(where, now) · S.state()
//   Village.Soot.drawBranch(g, X, Y, side, k) (a renderer, after each oak in Soot.trees: X, Y = the trunk's foot on screen)
//   Village.Soot.drawTail(g, X, Y, n, k, t) (before his sprite while he lies on a limb: X, Y = his feet on screen)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const BR = 56;                       // the limb's height (world px at scale 1): just under the leaves, so he shows
  const LIMB = [3, 23];                // the limb runs out from the trunk this far (world px), toward `side`
  const LIE = 13;                      // where along it he lies

  // ---- the shared geometry (pure functions of the layout; cached per layout object)
  const cache = new WeakMap();
  function geo(L) {
    let G = cache.get(L); if (G) return G;
    const s = L.s ?? 1, H = L.house, B = L.bounds, mid = (B.x0 + B.x1) / 2;
    // the oaks he climbs: not one the cottage hides (its trunk behind the house), the limb toward the middle of the map
    // (the one just right of the cottage: toward the cottage, it's his way up onto the roof)
    const trees = [];
    let roofTree = -1, best = Infinity;
    L.trees.forEach((tr, i) => {
      if (tr.y < H.front && tr.x > H.x0 - 20 * s && tr.x < H.x1 + 6 * s) return;
      const nearHouse = tr.y < H.front + 10 * s && tr.x > H.x1 && tr.x - H.x1 < 60 * s;
      const side = nearHouse ? -1 : tr.x < mid ? 1 : -1;
      // (tip: where he waits to leap; on the cottage oak it stays clear of the cottage wall, which is drawn in front)
      trees.push({ i, x: tr.x, y: tr.y, side, z: BR * s, lie: tr.x + side * LIE * s, tip: tr.x + side * (nearHouse ? 9 : LIMB[1] - 4) * s, trunk: tr.x + side * 1 * s, base: { x: tr.x + side * 2 * s, y: tr.y + 5 * s } });
      if (nearHouse && tr.x - H.x1 < best) { best = tr.x - H.x1; roofTree = i; }
    });
    // the cottage's roof (in front of it: y = its front, z = the height as drawn): the eave, the ridge, the run along the
    // ridge (clear of the chimney), the spot by the chimney he naps at, where he lands from the oak and where he walks up
    const eave = H.wall1 + H.wall2, ridge = eave + H.roof + 12 * s;
    // (the chimney stands up through the ridge, over the living room's hearth: he strolls only the stretch between it and
    // the oak's end of the roof, the side he comes up on)
    const roof = { y: H.front + 0.6 * s, sortY: H.front + 0.45 * s, eave, ridge: ridge + 1 * s, run: [Math.max(H.x0 + 32 * s, L.chimney.x + 12 * s), H.x1 - 16 * s],
      nap: { x: L.chimney.x + 18 * s, z: ridge - 3 * s }, land: { x: H.x1 - 12 * s, z: eave + 13 * s }, up: { x: H.x1 - 24 * s, z: ridge + 1 * s }, tree: roofTree };
    // the window sills he sits on, looking in (on the outside, over the flower boxes): the two downstairs ones (up from
    // the porch) and the two upstairs ones (down from the roof's eave). x = where he sits (off to one side of the glazing
    // bar, so whoever comes to the inside of the glass shows beside him), z = the sill's top, y = just out from the wall;
    // sortY: in front of the cottage (and its flower boxes), behind anyone out on the porch
    const sills = [];
    for (const [id, up] of [["window", false], ["gpWindow", false], ["upWindow", true], ["loftWindow", true]]) {
      const W = L[id]; if (!W) continue;
      const side = id === "gpWindow" ? -1 : 1, x = W.x + side * Math.max(5 * s, W.w * 0.3);
      sills.push({ id, up, x, w: W, y: H.front + 1 * s, z: W.z0 - 1 * s, sortY: H.front + 0.5 * s, porchY: H.front + 7 * s, railIn: L.porch.y1 - 5 * s, railOut: L.porch.y1 + 9 * s });
    }
    G = { trees, roof, sills };
    cache.set(L, G); return G;
  }

  // ---- drawing (both styles, the same pixels in world terms: k = screen px per world px)
  function px(g, x, y, w, h, c) { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); }
  // the low limb on one of his oaks (always there, whether he's on it or not): X, Y = the trunk's foot on screen
  function drawBranch(g, X, Y, side, k) {
    const y0 = Y - BR * k, n = Math.max(2, Math.round((LIMB[1] - LIMB[0]) * k));
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = X + side * (LIMB[0] * k + i), th = Math.max(1, Math.round((3.2 - 1.6 * u) * k)), sag = Math.round(u * u * 1.5 * k), yy = y0 + sag;
      px(g, x, yy - 1, 1, th + 2, "#1d1630");                                       // outline
      px(g, x, yy, 1, th, i % 5 === 2 ? "#4c2f1a" : "#6b4426");                       // bark
      if (th > 1) px(g, x, yy, 1, 1, "#8a5e3a");                                     // the light along its top
    }
    // a twig and a few leaves at its end
    const ex = X + side * (LIMB[1] * k), ey = y0 + Math.round(1.5 * k);
    px(g, ex, ey - 2 * k, 1, 2 * k, "#4c2f1a");
    for (const [dx, dy, c] of [[0, -3, "#367540"], [1, -3, "#5aa84e"], [-1, -2, "#5aa84e"], [2, -2, "#8ccf72"], [1, 1, "#367540"], [2, 0, "#5aa84e"]]) px(g, ex + side * dx * k, ey + dy * k, Math.max(1, k * 1.2), Math.max(1, k), c);
  }
  // his tail hanging down off the limb, swaying, the tip flicking now and then (X, Y = his feet on screen)
  function drawTail(g, X, Y, n, k, t) {
    if (n.act !== "branch" && n.act !== "branchNap") return;
    const d = /E/.test(n.look ?? n.dir ?? "E") ? 1 : -1, T = Math.floor(t * 12) / 12;
    const rx = X - d * 5 * k, ry = Y - 1.5 * k, N = 9, w = Math.max(1, Math.round(1.6 * k));
    const flick = (T % 4.3) < 0.7 ? Math.sin(T * 18) : 0, sway = Math.sin(T * 1.6 + (n.ph ?? 0) * 0) * (n.act === "branchNap" ? 0.5 : 1);
    const pts = [];
    for (let i = 0; i <= N; i++) { const u = i / N; pts.push([rx - d * u * 1.5 * k + (sway * 1.6 * u * u + flick * 2.2 * Math.pow(u, 3)) * k, ry + u * 11 * k - Math.max(0, u - 0.8) * flick * 2 * k]); }
    for (const [x, y] of pts) px(g, x - 1, y - 1, w + 2, w + 2, "#1d1630");
    pts.forEach(([x, y], i) => px(g, x, y, w, w, i > N - 2 ? "#4a4458" : "#2e2a3a"));
  }

  // ---------------------------------------------------------------------------------------------- his life
  function create(api) {
    const { vil, L, s, soot, patches, host, moveTo, setAct, sfx, fx, voice, log, day, wet, inHouse, comeOut, dirOf, stage } = api;
    const B = L.bounds, G = geo(L), R = G.roof;
    const nav = () => vil.nav;
    const free = (x, y) => (nav() ? nav().free(x, y, soot) : true) && !inHouse(x, y);
    const pip = () => host.pip();
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const ME = 26 * s, MB = 30 * s;   // how far past the left/right and the bottom edge he goes to be out of sight
    // off-map = out past an edge, where the camera (it stops at the map's edges) never shows; he's only ever made
    // invisible out there (or in a bush)
    const offMap = (q) => q.x < B.x0 - 14 * s || q.x > B.x1 + 14 * s || q.y > B.y1 + 20 * s;
    // the ways off the map: the left and right edges (clear of the fence, the trees, the back meadow), the bottom edge
    // between the bushes, and the road off either end. in = just inside, out = out of sight
    let exitsC = null;
    function exits() {
      if (exitsC) return exitsC;
      const out = [], Rd = L.road, ry = Rd ? (Rd.y0 + Rd.y1) / 2 : null;
      for (const y of [-18, 30, 100, 134]) out.push({ in: { x: B.x0 + 8 * s, y: y * s }, out: { x: B.x0 - ME, y: y * s } });
      for (const y of [-112, -40, 80, 130]) out.push({ in: { x: B.x1 - 8 * s, y: y * s }, out: { x: B.x1 + ME, y: y * s } });
      for (const x of [-200, -120, 120, 160]) out.push({ in: { x: x * s, y: B.y1 - 6 * s }, out: { x: x * s, y: B.y1 + MB } });
      if (ry != null) { out.push({ in: { x: B.x0 + 8 * s, y: ry }, out: { x: B.x0 - ME, y: ry }, road: true }); out.push({ in: { x: B.x1 - 8 * s, y: ry }, out: { x: B.x1 + ME, y: ry }, road: true }); }
      exitsC = out.filter((e) => free(e.in.x, e.in.y));
      return exitsC;
    }
    // the way off nearest `at` (not past Pip if it can help it)
    function nearestExit(at, away = null) {
      const p = pip();
      const score = (e) => dist(e.in, at) + (away ? Math.max(0, 80 * s - dist(e.in, away)) * 2 : 0) + (dist(e.in, p) < 40 * s ? 200 * s : 0) + Math.random() * 30 * s;
      return exits().slice().sort((a, b) => score(a) - score(b))[0];
    }
    const bushList = () => L.bushes.map((b, i) => ({ x: b.x, y: b.y, i })).filter((b) => b.x > B.x0 + 20 * s && b.x < B.x1 - 20 * s && [1, -1].some((sd) => free(b.x + sd * 16 * s, b.y + 7 * s)));
    const bushSide = (b, from) => { const pref = Math.sign(from.x - b.x) || 1; return free(b.x + pref * 16 * s, b.y + 7 * s) ? pref : -pref; };
    const treeOf = (i) => G.trees.find((t) => t.i === i);
    const usableTrees = () => G.trees.filter((t) => free(t.base.x, t.base.y));

    // ---- moving about
    // a straight, scripted move (aloft: along a limb, up a trunk, over the thatch; or out past the edge), at `speed`
    // screen px per second; z null = on the ground. climb: the legs keep going though he only moves up or down
    function* glide(x, y, z, { speed = 20 * s, act = "walk", dir = null, climb = false } = {}) {
      const n = soot; setAct(n, act); if (dir) n.dir = dir;
      yield (dt) => {
        const z0 = n.zOver ?? 0, dx = x - n.x, dy = y - n.y, dz = (z ?? 0) - z0, d = Math.hypot(dx, dy - dz);
        if (climb) n.gait = ((n.actT + dt) * 2) % 1;
        if (d <= speed * dt + 1e-3) { n.x = x; n.y = y; n.zOver = z; return true; }
        const u = speed * dt / d; n.x += dx * u; n.y += dy * u; if (z != null || n.zOver != null) n.zOver = z0 + dz * u;
        if (!dir && Math.hypot(dx, dy) > 0.05 * s) n.dir = dirOf(dx, dy);
        return false;
      };
    }
    // a leap with an arc (crouch, the flight, the landing), between a limb, the roof, the ground (z 0 = lands on it)
    function* arc(x, y, z, { dur = 0.75, height = 8 * s, dir = null } = {}) {
      const n = soot, x0 = n.x, y0 = n.y, z0 = n.zOver ?? n.z ?? 0;
      n.dir = dir ?? dirOf(x - x0, y - y0); setAct(n, "leap", dur); n.tail = 0.8;
      let t = 0, landed = false;
      yield (dt) => {
        t += dt; const k = t / dur;
        if (k < 0.3) { n.zOver = z0; return false; }
        if (k < 0.82) { const u = (k - 0.3) / 0.52; n.x = x0 + (x - x0) * u; n.y = y0 + (y - y0) * u; n.zOver = z0 + (z - z0) * u + Math.sin(u * Math.PI) * height; return false; }
        if (!landed) { landed = true; n.x = x; n.y = y; sfx("tap", n); }
        n.zOver = z; return k >= 1;
      };
    }
    // a walk on the ground (round things: shared/village-nav.js). → true if he got there
    function* go(x, y, o = {}) {
      for (let i = 0; i < 3; i++) {
        yield* moveTo(soot, x, y, o);
        if (Math.hypot(soot.x - x, soot.y - y) < 3 * s) return true;
        yield 0.2;
      }
      return Math.hypot(soot.x - x, soot.y - y) < 8 * s;
    }
    const ground = () => { soot.zOver = null; soot.coord = null; soot.sortY = null; soot.tree = null; };
    const show = () => { soot.visible = true; soot.inside = false; };

    // ---- into a bush and out of it
    function hideIn(b, side) {
      soot.visible = false; soot.where = "bush"; soot.bush = b.i;
      vil.stray = { bush: b.i, eyes: 0, peek: 0, side, eyesT: 0 };
      vil.bushShake[b.i] = 0.8; sfx("bushRustle", { x: b.x, y: b.y, k: 0.6 });
    }
    function* intoBush(b, { speed = 30 * s, act = "trot", side = null } = {}) {
      const sd = side ?? bushSide(b, soot);
      if (!(yield* go(b.x + sd * 15 * s, b.y + 6 * s, { act, speed }))) return false;
      yield* moveTo(soot, b.x - sd * 2 * s, b.y - 3 * s, { act: act === "run" ? "run" : "stalk", speed: Math.min(speed, 40 * s), allow: "bush" + b.i });
      if (Math.hypot(soot.x - b.x, soot.y - b.y) > 9 * s) return false;
      hideIn(b, sd); return true;
    }
    function* outOfBush() {
      const b = L.bushes[soot.bush] ? { ...L.bushes[soot.bush], i: soot.bush } : null;
      const sd = vil.stray?.side ?? 1;
      vil.stray = null; show(); soot.where = "yard";
      if (!b) return;
      vil.bushShake[b.i] = 0.6; sfx("bushRustle", { x: b.x, y: b.y, k: 0.5 });
      const side = free(b.x + sd * 16 * s, b.y + 7 * s) ? sd : -sd;
      yield* moveTo(soot, b.x + side * 16 * s, b.y + 7 * s, { act: "stalk", speed: 16 * s, allow: "bush" + b.i });
      soot.bush = null;
    }

    // ---- up an oak and down again
    function* upTree(T, { fast = false, toTip = false } = {}) {
      if (!(yield* go(T.base.x, T.base.y, { act: fast ? "run" : "trot", speed: fast ? 70 * s : 32 * s }))) return false;
      const side = T.side, face = side > 0 ? "E" : "W";
      soot.coord = "tree"; soot.tree = T.i; soot.sortY = T.y + 0.5 * s; soot.where = "climb";
      // a crouch, a spring onto the trunk (the same spot on screen: his feet go from the ground in front onto the bark)
      soot.dir = face; if (!fast) { setAct(soot, "watch"); yield 0.5; }
      yield* glide(T.trunk, T.y, 5 * s + 5 * s, { speed: 40 * s, act: "climb", dir: face, climb: true }); sfx("tap", soot);
      // up the trunk, claws in, in little pulls
      yield* glide(T.trunk, T.y, T.z + 3 * s, { speed: (fast ? 46 : 24) * s, act: "climb", dir: face, climb: true });
      sfx("leaves", { x: T.x, y: T.y, k: 0.4 });
      // out along the limb
      yield* glide(toTip ? T.tip : T.lie, T.y, T.z, { speed: 14 * s, act: "walk", dir: face });
      soot.where = "tree"; return true;
    }
    function* downTree() {
      const T = treeOf(soot.tree) ?? G.trees[0], side = T.side, face = side > 0 ? "E" : "W";
      soot.where = "climb"; soot.coord = "tree"; soot.sortY = T.y + 0.5 * s;
      // back along the limb to the trunk, turn round, and down backwards, then a hop to the grass
      if (Math.abs(soot.x - T.trunk) > 0.5 * s) yield* glide(T.trunk, T.y, Math.max(soot.zOver ?? T.z, T.z), { speed: 14 * s, act: "walk", dir: side > 0 ? "W" : "E" });
      setAct(soot, "stand"); soot.dir = face; yield 0.3;
      yield* glide(T.trunk, T.y, 12 * s, { speed: 20 * s, act: "climb", dir: face, climb: true });
      yield* arc(T.base.x + side * 9 * s, T.base.y + 3 * s, 0, { dur: 0.6, height: 3 * s, dir: face });
      ground(); setAct(soot, "stand"); soot.where = "yard";
    }
    // ---- the roof, by the oak at the cottage's right end
    function* upRoof({ fast = false } = {}) {
      const T = treeOf(R.tree); if (!T) return false;
      if (!(yield* upTree(T, { fast, toTip: true }))) return false;
      soot.where = "climb";
      if (!fast) { setAct(soot, "watch"); soot.dir = "W"; yield 0.8; }
      // the leap up onto the thatch (from now on he sorts in front of the cottage)
      soot.coord = "roof"; soot.sortY = R.sortY; soot.tree = null;
      yield* arc(R.land.x, R.y, R.land.z, { dur: 0.8, height: 9 * s, dir: "W" });
      sfx("leaves", { x: R.land.x, y: R.y, k: 0.3 });
      // up the slope to the ridge
      yield* glide(R.up.x, R.y, R.up.z, { speed: 12 * s, act: "walk", dir: "NW" });
      soot.where = "roof"; return true;
    }
    function* downRoof() {
      const T = treeOf(R.tree); soot.where = "climb"; soot.coord = "roof"; soot.sortY = R.sortY;
      // along the ridge to its right end, down the slope, and the leap back to the oak's limb, then down the trunk
      if (Math.abs(soot.x - R.up.x) > 0.5 * s || Math.abs((soot.zOver ?? 0) - R.up.z) > 0.5 * s) yield* glide(R.up.x, R.y, R.up.z, { speed: 16 * s, act: "walk", dir: soot.x < R.up.x ? "E" : "W" });
      yield* glide(R.land.x, R.y, R.land.z, { speed: 12 * s, act: "walk", dir: "SE" });
      setAct(soot, "watch"); soot.dir = "E"; yield 0.6;
      soot.coord = "tree"; soot.tree = T.i; soot.sortY = T.y + 0.5 * s;
      yield* arc(T.tip, T.y, T.z, { dur: 0.75, height: 5 * s, dir: "E" });
      yield* downTree();
    }
    // ---- off the map and back
    function* leave(fast = false, ex = null) {
      const e = ex ?? nearestExit(soot, pip());
      if (!e) { yield 2; return false; }
      soot.where = "leaving";
      if (!(yield* go(e.in.x, e.in.y, { act: fast ? "run" : "walk", speed: fast ? 80 * s : 22 * s }))) { soot.where = "yard"; return false; }
      yield* glide(e.out.x, e.out.y, null, { speed: fast ? 80 * s : 22 * s, act: fast ? "run" : "walk" });
      soot.visible = false; soot.where = "off"; ground();
      return true;
    }
    function* enter(e = null) {
      const ex = e ?? pick(exits());
      soot.x = ex.out.x; soot.y = ex.out.y; ground(); show(); soot.where = "entering"; soot.face = "neutral";
      yield* glide(ex.in.x, ex.in.y, null, { speed: 18 * s, act: "walk" });
      soot.where = "yard";
    }

    // ---- wherever he is, down on the ground in the yard (the stray scene starts from here; and after a stay)
    // ---- the window sills: up from the porch (downstairs) or down from the eave (upstairs); he sits looking in
    const sillOf = (id) => G.sills.find((q) => q.id === id) ?? null;
    const standoffHere = () => { const st = vil.catStandoff; return st && soot.where === "sill" && st.win === soot.sill ? st : null; };
    // somebody close to a downstairs sill (Pip, or one of the family out on the porch beside it): not now / time to go
    function crowded(S, r = 34 * s) {
      const at = { x: S.x, y: S.porchY }, p = pip();
      if (dist(p, at) < (p.running ? 56 : r) && p.y < L.porch.y1 + 24 * s) return true;
      for (const id of ["grandpip", "mom", "biscuit"]) { const n = vil.npcs[id]; if (n && n.visible && !n.inside && dist(n, at) < r * 0.55) return true; }   // (the family he minds less than Pip)
      return false;
    }
    function* upSill(S, { fast = false } = {}) {
      if (!(yield* go(S.x, S.railOut, { act: fast ? "run" : "trot", speed: fast ? 60 * s : 30 * s }))) return false;
      soot.where = "climb"; soot.dir = "N";
      if (!fast) { setAct(soot, "watch"); yield 0.5; }
      yield* arc(S.x, S.railIn, L.porch.z, { dur: 0.8, height: 9 * s, dir: "N" });          // over the porch rail
      yield* glide(S.x, S.porchY, L.porch.z, { speed: 18 * s, act: "walk", dir: "N" });       // across the boards to the wall
      setAct(soot, "watch"); yield 0.4;
      soot.coord = "sill"; soot.sill = S.id; soot.sortY = S.sortY;
      yield* arc(S.x, S.y, S.z, { dur: 0.75, height: 6 * s, dir: "N" });                      // and up onto the sill
      setAct(soot, "sit"); soot.dir = "N"; soot.where = "sill";
      return true;
    }
    function* downSill(fast = false) {
      const S = sillOf(soot.sill); soot.where = "climb";
      if (!S) { soot.coord = null; soot.sortY = null; soot.sill = null; return; }
      if (!fast) { soot.dir = "S"; setAct(soot, "watch"); yield 0.3; }
      yield* arc(S.x + rnd(-2, 2) * s, S.porchY, L.porch.z, { dur: 0.6, height: 2 * s, dir: "S" });
      soot.coord = null; soot.sortY = null; soot.sill = null;
      yield* glide(soot.x, S.railIn, L.porch.z, { speed: (fast ? 50 : 18) * s, act: fast ? "run" : "walk", dir: "S" });
      yield* arc(soot.x, S.railOut, 0, { dur: 0.7, height: 5 * s, dir: "S" });
      ground(); setAct(soot, "stand"); soot.where = "yard";
    }
    // upstairs: from the ridge along to above the window, down the thatch to the eave, and a drop onto the sill
    function* roofToSill(S) {
      soot.where = "climb";
      yield* glide(S.x, R.y, R.ridge, { speed: 12 * s, act: "walk", dir: S.x < soot.x ? "W" : "E" });
      yield* glide(S.x, R.y, R.eave + 3 * s, { speed: 10 * s, act: "walk", dir: "S" });
      setAct(soot, "watch"); soot.dir = "S"; yield 0.7;
      soot.coord = "sill"; soot.sill = S.id; soot.sortY = S.sortY;
      yield* arc(S.x, S.y, S.z, { dur: 0.7, height: 2 * s, dir: "S" });
      setAct(soot, "sit"); soot.dir = "N"; soot.where = "sill";
    }
    function* sillToRoof() {
      const S = sillOf(soot.sill); soot.where = "climb"; soot.dir = "N"; setAct(soot, "watch"); yield 0.5;
      soot.coord = "roof"; soot.sortY = R.sortY; soot.sill = null;
      yield* arc(S ? S.x : soot.x, R.y, R.eave + 3 * s, { dur: 0.8, height: 6 * s, dir: "N" });
      yield* glide(soot.x, R.y, R.ridge, { speed: 12 * s, act: "walk", dir: "N" });
      soot.where = "roof";
    }
    function* offSill(fast = false) { const S = sillOf(soot.sill); if (S?.up) yield* sillToRoof(); else yield* downSill(fast); }
    // sitting on the sill: looking in (the tail curled round, the tip flicking), something inside catching his eye (a
    // stare, the tail swishing), a wash, a loaf. While Patches is at the inside of this window (vil.catStandoff, run by
    // shared/village-patches.js) he holds her stare, his tail going as hers does, until one of them breaks it off.
    // → "fright" (someone came too close), "down" (he broke off the standoff), "startled" (a paw-tap on the glass), or null
    function* sillStay(d) {
      const S = sillOf(soot.sill); let t = 0; soot.face = "neutral";
      while (!soot.forced && (t < d || standoffHere())) {
        const st = standoffHere();
        if (st) {
          if (st.end === "sootDown") { st.sootGone = true; soot.dir = "S"; return "down"; }
          if (st.end === "tap" && st.tapped) { st.sootGone = true; soot.face = "surprised"; setAct(soot, "startle", 0.4); yield 0.45; soot.face = "neutral"; return "startled"; }
          soot.dir = st.sootDir ?? "N"; if (soot.act !== "stare") setAct(soot, "stare"); soot.tail = st.tail ?? 0.5;
          yield 0.1; t += 0.1; continue;
        }
        if (!S.up && crowded(S)) return "fright";
        const r = Math.random(); let seg;
        if (r < 0.45) { soot.dir = pick(["N", "N", "NW", "NE"]); setAct(soot, "sit"); soot.tail = 0.5; seg = rnd(3, 7); }
        else if (r < 0.65) { soot.dir = "N"; setAct(soot, "stare"); soot.tail = 0.35; seg = rnd(3, 6); }      // something inside caught his eye
        else if (r < 0.82) { soot.dir = pick(["S", "SE", "SW"]); setAct(soot, "washFace", 4.8); seg = 4.8; }
        else { soot.dir = pick(["S", "SW", "SE"]); setAct(soot, "loaf"); seg = rnd(5, 10); }
        let w = 0, fright = false;
        yield (dt) => { w += dt; if (!S.up && crowded(S)) fright = true; return w > seg || fright || Boolean(standoffHere()) || Boolean(soot.forced); };
        t += w; if (fright) return "fright";
      }
      return null;
    }
    // which sill to go to (null: none free just now). Downstairs only with nobody about; the upstairs ones from the roof
    function sillPick(upOk = true) {
      const opts = G.sills.filter((S) => (S.up ? upOk : !crowded(S, 46 * s)));
      if (!opts.length) return null;
      // (Patches indoors: he'd rather the downstairs ones, where she might come to the glass)
      const w = opts.map((S) => (S.up ? 1 : patches.inside ? 3 : 1.4));
      let r = Math.random() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < opts.length; i++) { r -= w[i]; if (r <= 0) return opts[i]; }
      return opts[0];
    }

    function* toGround(near = null) {
      const w = soot.where;
      if (soot.inside) { yield* comeOut(soot); soot.where = "yard"; return; }
      if (soot.coord === "sill") { const S = sillOf(soot.sill); if (S?.up) { yield* sillToRoof(); yield* downRoof(); } else yield* downSill(); return; }
      if (w === "off" || (!soot.visible && w !== "bush" && offMap(soot))) { yield* enter(near ? nearestExit(near) : null); return; }
      if (w === "bush" || (!soot.visible && vil.stray)) { yield* outOfBush(); return; }
      if (soot.coord === "roof") { yield* downRoof(); return; }
      if (soot.coord === "tree") { yield* downTree(); return; }
      if ((soot.zOver ?? 0) > 0.5 * s) yield* arc(soot.x, soot.y + 2 * s, 0, { dur: 0.5, height: 2 * s });
      ground(); show(); soot.where = "yard";
    }
    // (a job restarted mid-way: put the bookkeeping straight without moving him)
    function settle() {
      if (soot.where === "brawl" && !vil.brawl) { show(); soot.where = "yard"; }
      if (!soot.where) { const e = pick(exits()); soot.x = e.out.x; soot.y = e.out.y; soot.visible = false; soot.where = "off"; ground(); }
      if (soot.where === "bush" && !vil.stray) { const b = L.bushes[soot.bush]; if (b) vil.stray = { bush: soot.bush, eyes: 0, peek: 0, side: 1, eyesT: 0 }; else { show(); soot.where = "yard"; } }
      if (soot.where === "leaving" || soot.where === "entering") soot.where = offMap(soot) ? "off" : "yard";
      if (soot.where === "off" && !offMap(soot)) { show(); soot.where = "yard"; }
      if (soot.where === "off") soot.visible = false;
      if (soot.where === "climb") soot.where = soot.coord === "roof" ? "roof" : soot.coord === "tree" ? "tree" : soot.coord === "sill" ? "sill" : "yard";
      if (soot.where === "sill" && !sillOf(soot.sill)) { ground(); soot.where = "yard"; }
      if (soot.where === "yard" && !soot.inside) show();
      soot.face = soot.face === "angry" || soot.face === "surprised" ? "neutral" : soot.face;
    }

    // ---- the stays
    const scaredOf = () => {
      const p = pip(), d = dist(p, soot);
      if (d < (p.running ? 56 : 32) * s) return "pip";
      if (patches.visible && !patches.inside && !patches.sceneBy && dist(patches, soot) < 24 * s) return "patches";
      return null;
    };
    // wait up to `d` seconds; stops early if he's frightened (on the ground) or the stray scene wants him
    function* wait(d, every = null, shy = true) {
      let t = 0, fright = null;
      yield (dt) => { t += dt; every?.(dt); if (shy && soot.where === "yard") fright = scaredOf(); return t > d || Boolean(fright) || soot.forced; };
      return fright;
    }
    const night = () => vil.house.night || vil.flags.bed || !day();
    function yardSpot() {
      const p = pip(), road = p.y < L.backY;
      for (let i = 0; i < 24; i++) {
        const q = road && Math.random() < 0.5 ? { x: rnd(B.x0 + 24 * s, B.x1 - 24 * s), y: rnd(L.road.y0 - 6 * s, L.backY + 20 * s) }
          : { x: clamp(soot.x + rnd(-130, 130) * s, B.x0 + 24 * s, B.x1 - 24 * s), y: clamp(soot.y + rnd(-90, 90) * s, L.backY + 24 * s, B.y1 - 14 * s) };
        if (!free(q.x, q.y) || dist(q, p) < 70 * s || (patches.visible && dist(q, patches) < 40 * s)) continue;
        if (q.y < L.porch.y1 + 6 * s && q.x > L.porch.x0 - 6 * s && q.x < L.porch.x1 + 6 * s) continue;   // (never up on the porch)
        return q;
      }
      return null;
    }
    function* yardStay(d) {
      let left = d;
      while (left > 0 && !soot.forced) {
        const r = Math.random(), t0 = vil.t;
        let fright = null;
        if (r < 0.3) {                                       // a wander: low and wary, a few steps at a time
          const q = yardSpot(); if (q) { yield* moveTo(soot, q.x, q.y, { act: Math.random() < 0.5 ? "stalk" : "walk", speed: 16 * s }); fright = scaredOf(); }
          else yield 1;
        } else if (r < 0.5) { setAct(soot, "sit"); soot.dir = pick(["S", "SE", "SW"]); fright = yield* wait(rnd(3, 6)); if (!fright) { setAct(soot, "washFace", 4.8); fright = yield* wait(4.8); } }
        else if (r < 0.65) { setAct(soot, "loaf"); fright = yield* wait(rnd(6, 12)); }
        else if (r < 0.78 && !wet()) { setAct(soot, "curl"); soot.face = "sleep"; fright = yield* wait(rnd(10, 20), (dt) => { if (Math.random() < dt * 0.2) fx("zzz", { x: soot.x + 3 * s, y: soot.y, z: 10 * s, vz: 6 * s, vx: 4 * s, life: 1.4 }); }); soot.face = "neutral"; if (!fright) { setAct(soot, "stretch", 1.4); yield 1.4; } }
        else if (r < 0.9) {                                  // watching a bird, the tail tip twitching
          const b = vil.critters.find((q) => q.kind === "bird" && !q.flying && dist(q, soot) < 90 * s);
          if (b) soot.dir = dirOf(b.x - soot.x, b.y - soot.y);
          setAct(soot, "watch"); soot.tail = 1; fright = yield* wait(rnd(3, 7));
        } else { setAct(soot, "groom", 2.4); fright = yield* wait(2.4); }
        if (fright) return fright;
        left -= Math.max(0.5, vil.t - t0);
      }
      return null;
    }
    function* bushStay(d) {
      let rT = rnd(3, 6);
      yield* wait(d, (dt) => {
        const st = vil.stray; if (!st || stage.name === "stray") return;
        rT -= dt; st.eyesT = Math.max(0, (st.eyesT ?? 0) - dt);
        if (rT <= 0) { rT = rnd(4, 9); const b = L.bushes[st.bush]; vil.bushShake[st.bush] = Math.max(vil.bushShake[st.bush] ?? 0, 0.45); sfx("bushRustle", { x: b.x, y: b.y, k: 0.4 }); if (Math.random() < 0.6) st.eyesT = 1.1; }
        if (!vil.groove?.amt) st.eyes = st.eyesT > 0 ? 1 : 0;
      }, false);
    }
    function* treeStay(d) {
      const T = treeOf(soot.tree); let t = 0;
      setAct(soot, "branch"); soot.face = "neutral";
      while (t < d && !soot.forced) {
        const r = Math.random(), p = pip(), seg = rnd(5, 10);
        // facing out along the limb or back toward the trunk; watching Pip if he's about below; dozing off
        if (dist(p, soot) < 80 * s && r < 0.6) soot.dir = p.x < soot.x ? "W" : "E";
        else if (r < 0.3) soot.dir = pick(["E", "W"]);
        setAct(soot, r > 0.55 && dist(p, soot) > 60 * s ? "branchNap" : "branch");
        if (soot.act === "branchNap") soot.face = "sleep"; else soot.face = "neutral";
        yield* wait(seg, null, false); t += seg;
      }
      soot.face = "neutral"; void T;
    }
    function* roofStay(d) {
      let t = 0;
      while (t < d && !soot.forced) {
        const r = Math.random();
        if (r < 0.35) {                                       // a stroll along the ridge
          const x = rnd(R.run[0], R.run[1]); yield* glide(x, R.y, R.ridge, { speed: 12 * s, act: "walk", dir: x < soot.x ? "W" : "E" }); t += 3;
        } else if (r < 0.75 || night()) {                    // a nap curled up by the warm chimney
          yield* glide(R.nap.x, R.y, R.nap.z, { speed: 12 * s, act: "walk", dir: R.nap.x < soot.x ? "W" : "E" });
          setAct(soot, "curl"); soot.face = "sleep"; const n = rnd(20, 45); yield* wait(n, (dt) => { if (Math.random() < dt * 0.15) fx("zzz", { x: soot.x + 3 * s, y: R.y, z: soot.z + 10 * s, vz: 6 * s, vx: 4 * s, life: 1.4 }); }, false); t += n;
          soot.face = "neutral"; setAct(soot, "stretch", 1.4); yield 1.4;
        } else { setAct(soot, "sit"); soot.dir = pick(["S", "SE", "SW"]); const n = rnd(5, 10); yield* wait(n, null, false); t += n; }
      }
      // (back to the ridge, ready to go)
      if (Math.abs((soot.zOver ?? 0) - R.ridge) > 0.5 * s) yield* glide(soot.x, R.y, R.ridge, { speed: 10 * s, act: "walk" });
    }

    // ---- where next (from the yard)
    function* goSomewhere(where, fast = false) {
      if (where === "bush") {
        const bs = bushList().filter((b) => dist(b, pip()) > 50 * s).sort((a, b) => dist(a, soot) - dist(b, soot));
        const b = bs.length ? bs[Math.min(bs.length - 1, Math.floor(Math.random() * Math.min(3, bs.length)))] : null;
        if (b && (yield* intoBush(b, { act: fast ? "run" : "trot", speed: fast ? 70 * s : 30 * s }))) return true;
      } else if (where === "tree") {
        const ts = usableTrees().filter((t) => t.i !== R.tree || Math.random() < 0.5).sort((a, b) => dist(a.base, soot) - dist(b.base, soot));
        const T = ts[Math.floor(Math.random() * Math.min(2, ts.length))];
        if (T && (yield* upTree(T, { fast }))) return true;
        if (soot.coord) { yield* toGround(); return false; }
      } else if (where === "roof") {
        if (yield* upRoof({ fast })) return true;
        if (soot.coord) { yield* toGround(); return false; }
      } else if (where === "sill") {
        const S = sillPick(!fast);
        if (S && !S.up && (yield* upSill(S, { fast }))) return true;
        if (S && S.up && (yield* upRoof({ fast }))) { yield* roofToSill(S); return true; }
        if (soot.coord) { yield* toGround(); return false; }
      } else if (where === "off") {
        if (yield* leave(fast)) return true;
      } else if (where === "yard") { return true; }
      return false;
    }
    function nextWhere() {
      if (soot.forced) { const f = soot.forced; soot.forced = null; return f; }
      const W = night() ? { roof: 3, off: 3, tree: 1, bush: 0.5, yard: 0.3, sill: 0.4 } : wet() ? { bush: 3, off: 2, tree: 0.3, roof: 0, yard: 0, sill: 0.3 } : { bush: 2.5, tree: 3, roof: 1.2, off: 2.5, yard: 1, sill: patches.inside ? 3.5 : 2 };
      let sum = 0; for (const k in W) sum += W[k];
      let r = Math.random() * sum; for (const k in W) { r -= W[k]; if (r <= 0) return k; }
      return "yard";
    }
    // frightened on the ground: away to the nearest refuge, quick
    function* flee(from) {
      const p = from === "patches" ? patches : pip();
      soot.dir = dirOf(soot.x - p.x, soot.y - p.y); soot.face = "surprised"; setAct(soot, "startle", 0.35); if (Math.random() < 0.6) sfx("hiss", soot); yield 0.35;
      soot.face = "neutral";
      const plan = planRefuge(soot, p, true);
      yield* runTo(plan);
    }
    function* life() {
      settle();
      while (true) {
        soot.safe = true;
        const w = soot.where;
        if (soot.forced && w !== "yard") { yield* toGround(); continue; }
        if (w === "off") { yield* wait(night() ? rnd(120, 300) : rnd(60, 200), null, false); if (!soot.forced && (wet() && Math.random() < 0.7)) continue; yield* enter(); continue; }
        if (w === "bush") { yield* bushStay(rnd(25, 70)); yield* toGround(); continue; }
        if (w === "tree") { yield* treeStay(night() ? rnd(60, 160) : rnd(30, 90)); yield* toGround(); continue; }
        if (w === "roof") { yield* roofStay(night() ? rnd(90, 240) : rnd(40, 120)); const S = !soot.forced && Math.random() < 0.3 ? pick(G.sills.filter((q) => q.up)) : null; if (S) { yield* roofToSill(S); continue; } yield* toGround(); continue; }
        if (w === "sill") {
          const r = yield* sillStay(night() ? rnd(20, 50) : rnd(15, 45));
          if (r === "fright") { soot.face = "surprised"; setAct(soot, "startle", 0.35); if (Math.random() < 0.5) sfx("hiss", soot); yield 0.35; soot.face = "neutral"; yield* downSill(true); yield* runTo(planRefuge(soot, pip(), true)); continue; }
          if (r === "startled") { yield* offSill(true); if (soot.where === "yard") yield* runTo(planRefuge(soot, pip(), true)); continue; }
          yield* offSill(); continue;
        }
        if (soot.zOver != null || soot.coord) { yield* toGround(); continue; }
        // in the yard
        const fright = soot.forced ? null : yield* yardStay(rnd(15, 50));
        if (fright) { yield* flee(fright); continue; }
        const nx = nextWhere();
        if (!(yield* goSomewhere(nx))) yield 1;
      }
    }

    // ---- the stray scene's parts
    // from wherever he is into bush b (side: which side of it Patches will be), creeping the last of the way
    function* goHide(b, side) {
      soot.forced = null;
      if (soot.where === "bush" && soot.bush === b.i && vil.stray) { vil.stray.side = side; return; }
      yield* toGround(b);
      // (a long way off: an easy trot to within sight of it first)
      const far = dist(soot, b);
      if (far > 110 * s) { const k = 1 - 90 * s / far; yield* go(soot.x + (b.x - soot.x) * k, soot.y + (b.y - soot.y) * k, { act: "trot", speed: 30 * s }); }
      const legs = 3, x0 = soot.x, y0 = soot.y, gx = b.x - side * 7 * s, gy = b.y + 4 * s;
      for (let i = 1; i <= legs; i++) {
        const k = i / legs, tx = x0 + (gx - x0) * k, ty = y0 + (gy - y0) * k + (i < legs ? rnd(-5, 5) * s : 0);
        yield* moveTo(soot, tx, ty, { act: "stalk", speed: 15 * s });
        if (i < legs) { setAct(soot, "watch"); const d0 = soot.dir; yield 0.6; soot.dir = d0.includes("W") ? "SW" : "SE"; yield 0.5; soot.dir = d0.includes("W") ? "NW" : "NE"; yield 0.4; soot.dir = d0; }
      }
      yield* moveTo(soot, b.x - side * 2 * s, b.y - 3 * s, { act: "stalk", speed: 11 * s, allow: "bush" + b.i });
      hideIn(b, side);
    }
    // where to run to from `at` (away from `away`): a bush, an oak, the roof, or off the edge. → { kind, at: the point he
    // runs for, ... }
    function planRefuge(at, away, nearOnly = false) {
      const opts = [], from = { x: at.x, y: at.y };
      const awayOk = (q) => !away || dist(q, away) > dist(from, away) * 0.8 || dist(q, from) < 30 * s;
      for (const b of bushList()) { const d = dist(b, from); if (d > 45 * s && d < 170 * s && b.i !== vil.brawl?.bush && awayOk(b)) opts.push({ kind: "bush", b, at: { x: b.x, y: b.y + 6 * s }, d, w: 1 }); }
      for (const T of usableTrees()) { const d = dist(T.base, from); if (d > 25 * s && d < 180 * s && awayOk(T.base)) opts.push({ kind: T.i === R.tree ? (Math.random() < 0.5 ? "roof" : "tree") : "tree", T, at: T.base, d, w: 1 }); }
      const e = nearestExit(from, away); if (e) opts.push({ kind: "off", e, at: e.in, d: dist(e.in, from), w: 1 });
      if (!opts.length) return { kind: "yard", at: yardSpot() ?? from };
      if (nearOnly) { opts.sort((a, b) => a.d - b.d); return opts[Math.floor(Math.random() * Math.min(2, opts.length))]; }
      // (one of each kind, the nearest of it, then a fair pick between the kinds)
      const byKind = {}; for (const o of opts.sort((a, b) => a.d - b.d)) byKind[o.kind] ??= o;
      return pick(Object.values(byKind));
    }
    function* runTo(plan) {
      soot.where = "yard";
      let ok = false;
      if (plan.kind === "bush") ok = yield* intoBush(plan.b, { act: "run", speed: 80 * s });
      else if (plan.kind === "tree") ok = yield* upTree(plan.T, { fast: true });
      else if (plan.kind === "roof") ok = yield* upRoof({ fast: true });
      else if (plan.kind === "off") ok = yield* leave(true, plan.e);
      else ok = yield* go(plan.at.x, plan.at.y, { act: "run", speed: 60 * s });
      if (!ok && soot.coord) yield* toGround();
      soot.face = "neutral";
      return ok;
    }
    // out of the scrap (he's in the ball of dust at x, y): a startled jump and away to the plan's refuge, visibly
    function* bolt(x, y, plan) {
      soot.x = x; soot.y = y; ground(); show(); soot.where = "yard";
      soot.dir = dirOf(plan.at.x - x, plan.at.y - y); soot.look = soot.dir; soot.face = "surprised";
      setAct(soot, "startle", 0.35); sfx("hiss", soot); yield 0.35;
      log("Soot bolts for " + ({ bush: "a bush", tree: "a tree", roof: "the roof", off: "the edge of the map", yard: "the yard" }[plan.kind]));
      const ok = yield* runTo(plan);
      if (!ok) { const p2 = planRefuge(soot, patches, true); yield* runTo(p2); }
    }

    // ---- debugging: vil.debugSoot(where[, now]) sends him there (walking, climbing, the lot); now = put him straight
    // there (for screenshots). where: "bush" | "tree" | "roof" | "off" | "yard" | "sill" (or a window's id: "window",
    // "gpWindow", "upWindow", "loftWindow")
    function debug(where, now = false) {
      const p = pip();
      if (!now) { soot.forced = where; if (soot.jobName !== "life") api.assign(soot, life(), "life"); return state(); }
      vil.stray = null; ground(); soot.forced = null; soot.face = "neutral";
      if (where === "bush") { const b = bushList().sort((a, c) => dist(a, p) - dist(c, p))[0]; soot.x = b.x; soot.y = b.y - 3 * s; hideIn(b, bushSide(b, p)); }
      else if (where === "tree") { const T = usableTrees().sort((a, c) => dist(a, p) - dist(c, p))[0]; show(); soot.coord = "tree"; soot.tree = T.i; soot.sortY = T.y + 0.5 * s; soot.x = T.lie; soot.y = T.y; soot.zOver = T.z; soot.where = "tree"; soot.dir = T.side > 0 ? "W" : "E"; setAct(soot, "branch"); }
      else if (where === "roof") { show(); soot.coord = "roof"; soot.sortY = R.sortY; soot.x = R.nap.x; soot.y = R.y; soot.zOver = R.nap.z; soot.where = "roof"; soot.dir = "E"; setAct(soot, "curl"); soot.face = "sleep"; }
      else if (where === "off") { const e = nearestExit(p); soot.x = e.out.x; soot.y = e.out.y; soot.visible = false; soot.where = "off"; }
      else if (where === "sill" || G.sills.some((q) => q.id === where)) { const S = sillOf(where) ?? G.sills[0]; show(); soot.coord = "sill"; soot.sill = S.id; soot.sortY = S.sortY; soot.x = S.x; soot.y = S.y; soot.zOver = S.z; soot.where = "sill"; soot.dir = "N"; setAct(soot, "sit"); }
      else { const q = yardSpot() ?? { x: p.x + 60 * s, y: p.y }; show(); soot.x = q.x; soot.y = q.y; soot.where = "yard"; setAct(soot, "sit"); }
      api.assign(soot, life(), "life");
      return state();
    }
    function state() {
      return { where: soot.where, visible: soot.visible, x: Math.round(soot.x * 10) / 10, y: Math.round(soot.y * 10) / 10, z: Math.round((soot.z ?? 0) * 10) / 10, act: soot.act, coord: soot.coord ?? null,
        tree: soot.tree ?? null, sill: soot.where === "sill" ? soot.sill : null, bush: soot.where === "bush" ? soot.bush : null, job: soot.jobName, scene: soot.sceneBy ?? null, offMap: offMap(soot) };
    }
    return { life, goHide, plan: planRefuge, bolt, debug, state, offMap, toGround, geo: G, sillOf };
  }

  V.Soot = { create, geo, trees: (L) => geo(L).trees, roof: (L) => geo(L).roof, sills: (L) => geo(L).sills, drawBranch, drawTail, BR };
})(typeof window !== "undefined" ? window : globalThis);
