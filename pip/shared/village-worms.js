// The worm: a tiny character with a big personality, for anyone paying attention. Shared logic and a shared drawing
// (both styles draw the same worm at the same place and moment, scaled by the style's zoom K).
//
// Fruit left on the ground long enough may get a worm. It pokes up out of the soil, looks left… right… and inches over
// (a real inchworm: it bunches up and stretches out) to the fruit, and bores into its side, leaving a little hole. It's
// gone a second (crumbs, digging), then POP: its head comes up out of the top with a little bounce, "Hello world!" (or
// "Home sweet home!", "Ahh, cozy!", "Mmm, apple-y!"). It lives there now: now and then it ducks in, and pops out again
// from the top hole or the side hole, and while it's out it looks around, yawns, munches (crumbs), waves. Little things:
//   - Pip comes close while it's out: it freezes stiff, eyes shut, playing twig… peeks with one eye… if he stays, it
//     ducks in. If he runs right past, it ducks in at once. It won't come out while he's right there.
//   - A bird comes for it. If the worm is out and doesn't notice, the bird hops up and grabs it; if it's inside (or it
//     sees the bird and ducks), the bird pokes around in the hole: head cocked, listening… peck-peck… and either gets it
//     (the worm flinches out, snap!) or gives up and wanders off (a peek, a "phew"). Once the bird has hold, the
//     tug-of-war, frame by frame, from whichever hole it's in (out of the top, the worm arcs up over the fruit's shoulder
//     to the beak): the bird heaves back in jerks and hops backward (its beak stays on the tail tip, so how far it stands
//     from the fruit IS how much worm is out), braces with its feet skidding and its wings flapping; the worm clings on,
//     stretches thin, wriggles, and yanks itself back in, dragging the bird forward. A few rounds, then POP! (the
//     bird flies off with it) or the tail slips the beak (the bird tumbles, the worm blows a raspberry). Pip or anyone
//     else comes close mid-tug (or mid-poke): the bird flies off, the worm snaps back, "Phew!", and ducks back inside.
//   - Pip carries the fruit: the worm rides inside and now and then peeks out to look around, ducking when Pip turns.
//   - Pip pockets it: the worm hops out first ("Hey!"), lands, shakes itself off, and burrows away in a huff.
//   - Pip bites into it: the worm pops out of the bite, nose to nose with him. They both freeze. He holds it at arm's
//     length… and either the worm gives a tiny wave, slides out, plops down, dusts off, gives him a "hmph!" and burrows
//     away (Pip shrugs and finishes it), or it blows a tiny raspberry and ducks back in (Pip sets the apple down for it,
//     and later it pokes out of the top, humming, and lives there).
//   - When the theme plays, it wiggles along to the beat.
// It's always little (the owner): a thin pink worm with, at most, a tiny dot of an eye. No faces; what it feels shows
// in how it moves and in its word bubbles and sounds.
// The holes stay in the fruit (f.holes = { side: ±1, top: ±1 (left or right of the stem) }) after the worm has gone.
//
//   const W = Village.Worms.create({ vil, fruits: () => [ground fruit objects], sfx, pip: () => ({ x, y, dir, running }) })
//   W.update(dt) · W.list · W.wormIn(fruit) → the worm inside, if any · W.onEat(fruit) (no worm: nothing)
//   W.biteScene(fruit, variant "out"|"keep") · W.cue(ev) (Pip's wormBite / wormGiveBack events) · W.homeIn(newFruit)
//   Village.Worms.draw(ctx, w, sx, sy, K) · Village.Worms.drawHoles(ctx, fruit, sx, sy, K) (right after the fruit)
//   Village.Worms.anchor(bird, sx, sy, K) → { X, Y, lift } (where a pinned bird's beak tip goes; lift = longer legs)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const SZ = 1.4;   // small next to the (bigger) fruit, you have to be paying attention, but its little faces read
  // ---- the holes in the fruit, per style, in screen px from the fruit's ground point (sx(f.x), sy(f.y)): each style's
  // fruit sprite is a little different (3D: render3d's prop, 7 px across; 2D: the 3 px "old style" one), so each has its
  // own spots, on the same places of the fruit: the left / right side (low, 2 px up) and the top (beside the stem). The
  // core is the dark pixel (a pixel in from the outline, so it reads as a hole, not a notch); the rim pixels (fruit
  // flesh) are offsets from it.
  const SPOTS = {
    "3d": { apple: { L: [-2, -2, [[1, 0], [0, -1], [-1, -1]]], R: [2, -2, [[-1, 0], [0, -1], [1, -1]]], topL: [-2, -5, [[1, 0], [0, 1], [-1, 0]]], topR: [2, -5, [[-1, 0], [0, 1], [1, 0]]] },
      pear: { L: [-2, -2, [[1, 0], [0, -1], [-1, -1]]], R: [2, -2, [[-1, 0], [0, -1], [1, -1]]], topL: [-1, -8, [[1, 0], [0, 1]]], topR: [1, -8, [[-1, 0], [0, 1]]] } },
    "2d": { apple: { L: [-2, -2, [[1, 0]]], R: [0, -2, [[-1, 0]]], topL: [-2, -3, [[1, 0]]], topR: [0, -3, [[-1, 0]]] },
      pear: { L: [-2, -2, [[1, 0]]], R: [0, -2, [[-1, 0]]], topL: [-1, -4, [[0, 1]]], topR: [-1, -4, [[0, 1]]] } },
  };
  // (the top hole is just left or right of the stem: f.holes.top = -1 | 1)
  const topSide = (f) => (f.holes?.top > 0 ? 1 : -1);
  const spotOf = (f, hole, K) => SPOTS[K >= 1 ? "3d" : "2d"][f.kind === "pear" ? "pear" : "apple"][hole === "top" ? (topSide(f) > 0 ? "topR" : "topL") : hole < 0 ? "L" : "R"];
  const holeXY = (f, hole, sx, sy, K) => { const s = spotOf(f, hole, K); return [sx(f.x) + s[0], sy(f.y) - Math.round((f.z ?? 0) * K) + s[1]]; };
  // the same holes in world px (for crumbs, words, sounds)
  const holeW = (f, hole) => (hole === "top" ? { x: f.x + topSide(f) * 1.5, y: f.y, z: f.kind === "pear" ? 8 : 5 } : { x: f.x + hole * 3, y: f.y, z: 2 });
  // the tug-of-war geometry, in world px (both styles draw from these): out of the hole runs tugLen(w) of worm (w.pull
  // 0..1 = how much is out, w.ten 0..1 = the strain, which stretches it; the head clinging at the hole covers the first
  // few px) toward w.td (the bird's side); the tail tip is in the bird's beak (TUG_Z up from a side hole, TOP_Z from the
  // top one: the worm arcs up out of the top and over the fruit's shoulder); the bird's body stands BEAK further out.
  const TUG_Z = 2, TOP_Z = 4, BEAK = 7, TUGGY = ["tug", "letgo", "snap"];
  const tugLen = (w) => Math.max(1, 6 + (w.pull ?? 0) * 11 + (w.ten ?? 0) * 4);   // (pull -0.3: just the tail tip out)
  const tipW = (w) => (w.th === "top" ? { x: w.fruit.x + w.td * (3 + tugLen(w) * 0.8), z: TOP_Z } : { x: w.fruit.x + w.td * (2 + tugLen(w)), z: TUG_Z });
  // where the worm lives in its fruit: phases that count as "in the fruit" (for Pip's bite, pockets, carrying)
  const HOME = ["live", "enter", "inside", "stalk", "probe", "giveup", "letgo", "snap", "home"];
  const GREET = (f) => ["Hello world!", "Home sweet home!", "Ahh, cozy!", f.kind === "pear" ? "Mmm, pear-y!" : "Mmm, apple-y!"];
  const CRIES = ["Help me!", "Not like this!", "Put me down!", "I'm too young!", "Tell my apple I loved it!", "Nooo!", "Mommy!"];
  const juice = (f) => (f.kind === "pear" ? "#f2f2b0" : "#fff4d8");

  function create({ vil, fruits, sfx = () => {}, pip = () => vil.pipPos?.() ?? { x: 1e9, y: 1e9 } }) {
    const list = [], age = new Map();
    let nextCheck = 5, bite = null;
    const fx = (o) => vil.parts.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: Math.random() * 6, ...o });
    const word = (w, text, life = 0.9, c = "#ffffff") => fx({ type: "word", text, x: w.x, y: w.y, z: (w.z ?? 0) + 9, vz: 8, life, c, s: 1 });
    const wordSmall = (w, text) => word(w, text, 1.1, "#ffe8f0");
    const wordLong = (w, text) => word(w, text, 1.8, "#ffe8f0");
    const crumbs = (f, hole, n, dirt = false) => { const h = holeW(f, hole); for (let i = 0; i < n; i++) fx({ type: "crumb", x: h.x + rnd(-1, 1), y: h.y, z: h.z, vx: (hole === "top" ? rnd(-12, 12) : hole * rnd(6, 22)), vz: rnd(10, 24), grav: 200, life: 0.5, c: dirt && Math.random() < 0.5 ? "#8a6448" : juice(f) }); };
    function startWorm(f) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const w = { fruit: f, x: f.x + side * 14, y: f.y + rnd(1, 4), z: 0, face: -side, ts: side, phase: "emerge", t: 0, len: 1, out: 0, head: 0, bites: 0, bird: null, dead: false, eye: "open", quirkT: rnd(1, 2), look: 0, at: "in", peek: 0, ev: {}, topS: Math.random() < 0.5 ? -1 : 1 };
      list.push(w); f.worm = w;
      for (let i = 0; i < 5; i++) fx({ type: "crumb", x: w.x + rnd(-2, 2), y: w.y, z: 0, vx: rnd(-14, 14), vz: rnd(14, 30), grav: 200, life: 0.6, c: "#8a6448" });
      sfx("dig", w);
      return w;
    }
    function hunter(w) {
      // a bird glides in and lands a hop away from the fruit (a scripted bird: the worm game moves it)
      const side = Math.random() < 0.5 ? -1 : 1;
      const sp = pick([{ col: "#6a5a54", col2: "#e87a3a", wing: "#4a3e3a", id: "robin" }, { col: "#8a6a4e", col2: "#e8d8c0", wing: "#5e4636", id: "sparrow" }, { col: "#4f7fd0", col2: "#f0a868", wing: "#3a5ea8", id: "bluebird" }]);
      const land = { x: w.fruit.x + side * 18, y: w.fruit.y + rnd(-2, 3), z: 0, where: "ground" };
      const b = { kind: "bird", v2: true, scripted: true, species: sp.id, col: sp.col, col2: sp.col2, wing: sp.wing, x: land.x + side * 140, y: land.y - 10, z: 80, land, state: "fly", pose: "sit", face: -side, flap: 0, ph: rnd(0, 6), t: 0, life: 999 };
      vil.critters.push(b); return b;
    }
    // ---- where Pip's apple is during the bite (measured from the rig's hand for the wormBite poses, facing the camera):
    // up by his mouth, then held straight out to his side. The worm pokes out of the top of it.
    const mouthAt = (p) => ({ x: p.x - 4.3, y: p.y + 0.5, z: 22.5 });
    const armAt = (p) => ({ x: p.x - 11.5, y: p.y + 0.5, z: 22.5 });

    // ---- the tug-of-war. A plan of moves, rolled once when the bird gets hold (both styles just read the result):
    //   grab · heave (two jerks back, a hop back after each) · strain (both hold, trembling; the worm stretched thin) ·
    //   wriggle (the worm thrashes) · fight (the worm coils… and yanks itself back in, dragging the bird) … ×2–3 rounds,
    //   then the last heave and POP!, or one last mighty yank and the tail slips the beak.
    function planTug(w) {
      const win = Math.random() < 0.5, rounds = 2 + (Math.random() < 0.5 ? 1 : 0), M = [{ m: "grab", d: 0.5, p: 0.08, ten: 0.25 }];
      let p = 0.08;
      for (let i = 0; i < rounds; i++) {
        p = Math.min(0.78, p + rnd(0.2, 0.3)); M.push({ m: "heave", d: 0.74, p, ten: 0.7 }, { m: "strain", d: rnd(0.6, 1), p, ten: 1 });
        if (Math.random() < 0.55) M.push({ m: "wriggle", d: 0.6, p, ten: 0.5 });
        p = Math.max(0.06, p - rnd(0.12, 0.22)); M.push({ m: "fight", d: 0.52, p, ten: 0.35 });
      }
      if (win) M.push({ m: "heave", d: 0.74, p: 0.9, ten: 0.9 }, { m: "strain", d: 0.55, p: 0.94, ten: 1 }, { m: "pop", d: 0 });
      else M.push({ m: "strain", d: 0.7, p, ten: 1 }, { m: "fight", d: 0.4, p: Math.max(0.02, p - 0.08), ten: 1 }, { m: "slip", d: 0 });
      w.plan = M; w.mi = 0; w.mt = 0; w.p0 = w.pull = -0.3; w.ten0 = w.ten = 0; w.ev = {};
    }
    // the bird has hold: from the hole it's at ("top" or "side"), toward the bird
    function startTug(w, b, hole) {
      w.th = hole; w.td = hole === "top" ? topSide(w.fruit) : w.ts;   // (the bird pulls from the hole's own side)
      w.phase = "tug"; w.t = 0; w.eye = "wide"; w.at = "in"; w.peek = 0; w.quirk = null; b.poke = null;
      w.x = holeW(w.fruit, hole === "top" ? "top" : w.ts).x; w.z = hole === "top" ? 3 : 0;
      planTug(w); hold(w, b); b.tf = "gather";
    }
    // Pip (or anyone in the family) close by scares the bird off
    function intruder(w, b) {
      const near = (o, r) => o && Math.min(Math.hypot(o.x - b.x, o.y - b.y), Math.hypot(o.x - w.fruit.x, o.y - w.fruit.y)) < r;
      const p = pip(); if (near(p, p.running ? 48 : 34)) return p;
      for (const n of Object.values(vil.npcs ?? {})) if (n?.visible && !n.inside && !n.perch && near(n, 30)) return n;
      return null;
    }
    const feather = (b, n = 1) => { for (let i = 0; i < n; i++) fx({ type: "leaf", x: b.x + rnd(-3, 3), y: b.y, z: rnd(3, 7), vx: rnd(-12, 12), vz: rnd(6, 16), grav: 14, drag: 2, life: rnd(0.9, 1.4), c: Math.random() < 0.5 ? b.wing : b.col }); if (n >= 2) vil.dropFeather?.(b, 0.3); };   // (a scuffle: sometimes a real feather, to pick up)
    const skid = (w, b) => { fx({ type: "dust", x: b.x + w.td * 1, y: b.y, z: 0, vx: w.td * rnd(6, 14), vz: rnd(3, 7), life: 0.45, s: 0.8, c: "#c8b48e" }); fx({ type: "crumb", x: b.x, y: b.y, z: 0, vx: w.td * rnd(10, 24), vz: rnd(10, 22), grav: 200, life: 0.45, c: "#8a6448" }); };
    // the bird holds the tail tip: its beak sits exactly on it, its body BEAK further out (renderers draw it from b.grip)
    function hold(w, b) {
      const tp = tipW(w); b.grip = { x: tp.x, y: w.fruit.y, z: tp.z }; b.poke = null;
      b.x = tp.x + w.td * BEAK; b.y = w.fruit.y + 0.5; b.z = 0; b.face = -w.td; b.pose = "tug";
    }
    function scareOff(w, b, vx = 70) { const d = w.td ?? (Math.sign(b.x - (w.fruit?.x ?? b.x)) || 1); b.state = "fly"; b.leaving = true; b.vx = d * vx; b.vz = 50; b.face = d; b.pose = "sit"; b.grip = null; b.poke = null; b.tf = null; sfx("flutter", b); feather(b, 2); w.bird = null; w.calm = rnd(25, 40); }
    const ease = (a) => 1 - (1 - Math.max(0, Math.min(1, a))) ** 3, lerp = (a, b, k) => a + (b - a) * k;
    function tugStep(w, b, dt) {
      if (intruder(w, b)) { w.p0 = w.pull; w.phase = "letgo"; w.t = 0; scareOff(w, b); w.mood = "wide"; return; }
      let mv = w.plan[w.mi];
      w.mt += dt;
      while (mv.d && w.mt >= mv.d) { w.mt -= mv.d; w.p0 = w.pull = mv.p; w.ten0 = w.ten = mv.ten; w.mi++; w.ev = {}; mv = w.plan[w.mi]; }
      const t = w.mt, once = (k) => (w.ev[k] ? false : (w.ev[k] = true)), f = w.fruit, hw = holeW(f, w.th === "top" ? "top" : w.ts);
      w.coil = 0; w.thrash = 0; b.wingUp = 0;
      switch (mv.m) {
        case "grab": {   // the head darts down… snap! it has the tail tip
          const k = ease((t - 0.18) / 0.3); w.pull = lerp(w.p0, mv.p, k); w.ten = lerp(w.ten0, mv.ten, k);
          b.tf = t < 0.18 ? "gather" : "grip"; w.mood = t < 0.18 ? "shut" : "wide";
          if (t >= 0.18 && once("snap")) { sfx("tap", b); sfx("wormSqueak", { x: w.x, y: w.y, k: 0.7 }); word(w, "!", 0.7); }
          break;
        }
        case "heave": {  // two jerks back, each a head-yank and a hop backward, then the feet dig in
          const j = t < 0.12 ? 0 : t < 0.24 ? ease((t - 0.12) / 0.12) * 0.5 : t < 0.46 ? 0.5 : t < 0.58 ? 0.5 + ease((t - 0.46) / 0.12) * 0.5 : 1;
          w.pull = lerp(w.p0, mv.p, j); w.ten = lerp(w.ten0, mv.ten, j);
          b.tf = t < 0.12 ? "gather" : t < 0.24 ? "yank" : t < 0.36 ? "hop" : t < 0.46 ? "brace" : t < 0.58 ? "yank" : t < 0.68 ? "hop" : "brace";
          b.wingUp = b.tf === "yank" ? 1 : b.tf === "hop" ? (Math.floor(t / 0.05) % 2) : 0;
          w.mood = "grit";
          if (t >= 0.12 && once("j1")) { sfx("birdHop", b); sfx("squish", { x: w.x, y: w.y, k: 0.5 }); }
          if (t >= 0.46 && once("j2")) { sfx("flutter", b); feather(b); }
          if ((t >= 0.36 && once("l1")) || (t >= 0.68 && once("l2"))) skid(w, b);
          break;
        }
        case "strain": { // both hold on, trembling; wings flapping for balance; the worm stretched thin, eyes squeezed shut
          w.ten = lerp(w.ten0, mv.ten, ease(t / 0.15)); w.pull = mv.p + 0.012 * Math.sin(w.t * 55);
          b.tf = "brace"; b.wingUp = Math.floor(t / 0.09) % 2; w.mood = "strain";
          if (once("s")) { sfx("wormSqueak", { x: w.x, y: w.y, k: 0.5 }); if (Math.random() < 0.5) fx({ type: "drop", x: hw.x + w.td * 2, y: w.y, z: hw.z + 4, vx: -w.td * 10, vz: 18, grav: 120, life: 0.5, c: "#bfe6ff" }); }
          if (Math.random() < dt * 1.4) feather(b);
          break;
        }
        case "wriggle": { // the worm thrashes; the bird's head is shaken about
          w.thrash = Math.sin(t * 24); w.pull = mv.p + 0.02 * Math.sin(t * 24); w.ten = lerp(w.ten0, mv.ten, ease(t / 0.2));
          b.tf = Math.floor(t / 0.1) % 2 ? "gather" : "brace"; b.wingUp = Math.floor(t / 0.1) % 2; w.mood = "angry";
          if (once("w")) sfx("squish", { x: w.x, y: w.y, k: 0.6 });
          if (Math.random() < dt * 6) fx({ type: "crumb", x: hw.x + w.td * 2, y: w.y, z: hw.z, vx: rnd(-12, 12), vz: rnd(10, 20), grav: 200, life: 0.4, c: juice(f) });
          break;
        }
        case "fight": {  // the worm coils up at the hole… and YANKS: the bird is dragged forward, feet skidding
          if (t < 0.14) { w.coil = ease(t / 0.14); w.ten = lerp(w.ten0, 1, ease(t / 0.14)); b.tf = "brace"; w.mood = "angry"; }
          else if (t < 0.3) {
            const k = ease((t - 0.14) / 0.16); w.pull = lerp(w.p0, mv.p, k); w.coil = 1 - k; w.ten = 1;
            b.tf = "drag"; b.wingUp = Math.floor(t / 0.05) % 2; w.mood = "grit";
            if (once("y")) { sfx("wormSqueak", { x: w.x, y: w.y, k: 0.8 }); sfx("tap", b); feather(b); }
            if (Math.floor(t / 0.05) !== w.ev.sk) { w.ev.sk = Math.floor(t / 0.05); skid(w, b); }
          } else { w.pull = mv.p; w.ten = lerp(1, mv.ten, ease((t - 0.3) / 0.15)); b.tf = "brace"; b.wingUp = Math.floor(t / 0.08) % 2; w.mood = "angry"; }
          break;
        }
        case "pop": {    // out it comes! the bird flies off with it dangling
          w.pull = 1; w.ten = 0; hold(w, b);
          w.phase = "carried"; w.t = 0; sfx("pop", b); sfx("wormYoink", { x: f.x, y: f.y, k: 0.8 });
          fx({ type: "word", text: "POP!", x: f.x, y: f.y, z: 10, vz: 12, life: 0.9, c: "#ffd27a", s: 1 });
          for (let i = 0; i < 5; i++) fx({ type: "crumb", x: hw.x, y: f.y, z: hw.z + 1, vx: w.td * rnd(6, 26), vz: rnd(10, 24), grav: 180, life: 0.5, c: juice(f) });
          b.state = "fly"; b.leaving = true; b.vx = w.td * 60; b.vz = 45; b.face = w.td; b.pose = "sit"; b.grip = null; b.tf = null; sfx("flutter", b); feather(b, 2);
          w.in = 0; w.len = 1.4;
          // its cries on the way up (none now and then; one; or two), each word bubble riding along with it
          const r = Math.random(), lines = [...CRIES].sort(() => Math.random() - 0.5);
          // (early on: it's out of sight in a second or two)
          w.cries = (r < 0.15 ? [] : r < 0.65 ? [[rnd(0.25, 0.55), 1.4]] : [[rnd(0.2, 0.35), 0.75], [rnd(1.0, 1.25), 1.2]]).map(([at, life], i) => ({ at, life, text: lines[i] }));
          return;
        }
        case "slip": {   // the tail slips the beak: the worm snaps home, the bird goes over backward
          w.p0 = w.pull; w.phase = "snap"; w.t = 0; b.grip = null; b.tf = null; b.pose = "tumble"; w.bx0 = b.x; w.mood = "wide";
          sfx("squish", { x: w.x, y: w.y, k: 0.8 }); feather(b, 3); return;
        }
      }
      hold(w, b);
    }

    function update(dt) {
      // fruit sitting on the ground ages; now and then one gets a visitor (daytime, not while Pip's right there)
      const fr = fruits().filter((f) => !f.held && !(f.z > 0.5));
      for (const f of fr) age.set(f.id, (age.get(f.id) ?? 0) + dt);
      for (const id of [...age.keys()]) if (!fr.some((f) => f.id === id)) age.delete(id);
      nextCheck -= dt;
      if (nextCheck <= 0) {
        nextCheck = rnd(6, 12);
        const ph = vil.clock.st.phase, p = pip();
        // (one worm per fruit tree at most: a fruit belongs to the tree it fell from, or its own kind's tree)
        const treeOf = (f) => f.tree ?? (f.kind === "pear" ? "pearTree" : "appleTree");
        const taken = new Set(list.filter((w) => !w.dead && w.fruit).map((w) => treeOf(w.fruit)));
        const ripe = fr.filter((f) => !f.worm && !taken.has(treeOf(f)) && (age.get(f.id) ?? 0) > 25 && Math.hypot(p.x - f.x, p.y - f.y) > 50);
        if ((ph === "day" || ph === "dawn") && ripe.length && list.length < 2 && Math.random() < 0.55) startWorm(pick(ripe));
      }
      for (const w of list) step(w, dt);
      for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) { if (list[i].fruit?.worm === list[i]) list[i].fruit.worm = null; list.splice(i, 1); }
    }

    // ---- little personality bits while its head is out (one at a time, with pauses between)
    function quirks(w, dt) {
      const f = w.fruit;
      if (w.quirk) {
        w.qt += dt;
        if (w.qt > w.qlen) { w.quirk = null; w.eye = "open"; w.look = 0; w.head = 0; }
        else if (w.quirk === "look") w.look = Math.sin(w.qt * 4.2) > 0 ? 1 : -1;
        else if (w.quirk === "yawn") w.eye = w.qt > 0.3 && w.qt < 1.1 ? "shut" : "open";
        else if (w.quirk === "munch") {   // bob down into the fruit and back: crumbs fly, a little nom
          w.head = Math.sin(w.qt * 16); w.eye = "shut";
          if (Math.floor(w.qt / 0.39) > w.bites) { w.bites++; f.bitten = Math.min(1, (f.bitten ?? 0) + 0.05); crumbs(f, w.at === "top" ? "top" : w.ts, 2); if (w.bites === 1) sfx("nom", { x: w.x, y: w.y, k: 0.25 }); }
        } else if (w.quirk === "wave") w.head = Math.sin(w.qt * 13);
        return;
      }
      w.quirkT -= dt;
      if (w.quirkT > 0) return;
      w.quirkT = rnd(0.8, 2.2);
      const q = pick(["look", "look", "yawn", "munch", "munch", "wave", "stretch", "burp"]);
      w.quirk = q; w.qt = 0; w.bites = 0; w.qlen = { look: 1.5, stretch: 1.1, yawn: 1.3, burp: 0.5, munch: 1.2, wave: 1.0 }[q];
      if (q === "burp") { fx({ type: "word", text: "o", x: w.x, y: w.y, z: w.z + 7, vz: 7, life: 0.7, c: "#ffffff", s: 1 }); sfx("pop", { x: w.x, y: w.y, k: 0.25 }); }
      if (q === "wave" && Math.random() < 0.3) wordSmall(w, pick(["hi!", "hey!"]));
    }
    // the worm's head pops out (from the top hole or the side hole): where it is for words and Pip's distance
    function placeAt(w, at) {
      const f = w.fruit, h = holeW(f, at === "top" ? "top" : w.ts); w.at = at; w.x = h.x; w.y = f.y; w.z = h.z;
    }
    function rise(w, at, say = null) { placeAt(w, at); w.act = "rise"; w.at2 = 0; w.say = say; w.face = at === "side" ? w.ts : pick([-1, 1]); w.eye = "open"; w.quirk = null; w.look = 0; w.head = 0; }
    function duck(w, inFor = rnd(1.8, 4.5)) { w.act = "duck"; w.at2 = 0; w.inFor = inFor; w.quirk = null; w.look = 0; w.head = 0; }
    function goLive(w, inFor = rnd(1.5, 3.5), say = null) { w.phase = "live"; w.t = 0; w.act = "in"; w.at2 = 0; w.inFor = inFor; w.peek = 0; w.at = "in"; w.say = say; w.eye = "open"; w.mood = null; w.frozen = 0; w.quirk = null; w.pull = 0; w.ten = 0; w.slide = 0; w.y = w.fruit.y; }
    // ---- living in the fruit: in… pop out (the top, or the side)… look about… duck back in… now and then
    function live(w, dt) {
      const f = w.fruit, b = w.bird, p = pip(), dP = Math.hypot(p.x - f.x, p.y - f.y);
      w.y = f.y; w.home = (w.home ?? 0) + dt; w.at2 += dt;
      if (w.calm > 0) w.calm -= dt;
      const out = w.act === "rise" || w.act === "out";
      // a bird? one comes now and then (not with Pip right there); once it lands, it goes for the worm
      if (!b && w.home > 9 && !(w.calm > 0) && dP > 60 && Math.random() < dt / 12) w.bird = hunter(w);
      if (b && b.state === "ground" && !b.leaving) {
        if (intruder(w, b)) { scareOff(w, b); if (out) wordSmall(w, "Phew!"); return; }
        // out and it sees the bird coming: "!" and in it goes (the bird pokes about in the hole); or it doesn't notice…
        if (out && Math.random() < 0.4) { word(w, "!", 0.8); sfx("wormSqueak", { x: w.x, y: w.y, k: 0.6 }); duck(w, 99); w.stalk = { hole: w.at === "top" ? "top" : "side", grab: false }; }
        else if (out) w.stalk = { hole: w.at === "top" ? "top" : "side", grab: true };
        else w.stalk = { hole: w.lastAt === "side" || (!w.lastAt && Math.random() < 0.4) ? "side" : "top", grab: false };
        w.phase = "stalk"; w.st = 0; return;
      }
      // Pip close while it's out: freeze, play twig (a peek with one eye)… and duck in; running past: in at once
      if (out && w.act === "out") {
        if (p.running && dP < 34) { w.frozen = 0; duck(w, rnd(3, 5)); return; }
        if (dP < 26) {
          w.frozen = (w.frozen ?? 0) + dt; w.quirk = null; w.look = 0; w.head = 0;
          w.eye = w.frozen > 2.4 && w.frozen < 3.4 ? "peek" : "shut";
          if (w.frozen > 5) { w.frozen = 0; duck(w, rnd(3, 5)); }
          return;
        }
        if (w.frozen) { w.frozen = 0; w.eye = "open"; if (Math.random() < 0.35) wordSmall(w, "phew"); }
      }
      switch (w.act) {
        case "rise": {   // up it pops, with a little bounce (one segment over, and back)
          const k = w.at2 / 0.42; w.peek = ease(k / 0.55); w.bounce = k > 0.55 && k < 0.8 ? 1 : 0;
          if (w.at2 < dt * 1.5) { sfx("pop", { x: w.x, y: w.y, k: 0.25 }); crumbs(f, w.at === "top" ? "top" : w.ts, 3); }
          if (w.say && w.at2 > 0.22) { wordLong(w, w.say); sfx("wormSqueak", { x: w.x, y: w.y, k: 0.35 }); w.say = null; }
          if (k >= 1) { w.act = "out"; w.at2 = 0; w.outFor = rnd(3.5, 7.5); w.peek = 1; w.bounce = 0; w.quirkT = rnd(0.5, 1.2); w.lastAt = w.at; }
          break;
        }
        case "out": {
          quirks(w, dt);
          if (w.at2 > w.outFor && !w.quirk) duck(w);
          break;
        }
        case "duck": {   // back in, quick
          w.peek = Math.max(0, 1 - w.at2 / 0.25); w.eye = "shut";
          if (w.at2 < dt * 1.5) sfx("squish", { x: w.x, y: w.y, k: 0.25 });
          if (w.peek <= 0) { w.act = "in"; w.at2 = 0; w.at = "in"; w.eye = "open"; }
          break;
        }
        case "in": {     // inside a while (a crumb now and then: it's munching in there); then out again
          w.peek = 0;
          if (Math.random() < dt * 0.5) crumbs(f, Math.random() < 0.5 && f.holes?.top ? "top" : w.ts, 1);
          if (w.at2 > w.inFor && dP > 30 && !b) rise(w, f.holes?.side && Math.random() < 0.4 ? "side" : "top", w.say);
          break;
        }
      }
    }
    // ---- the bird hops up to the hole: grabs the worm (if it's out and hasn't noticed), or pokes about in the hole
    function stalk(w, dt) {
      const f = w.fruit, b = w.bird; w.st += dt; w.at2 += dt;
      if (!b) { goLive(w); return; }
      if (intruder(w, b)) { const wasOut = w.act === "rise" || w.act === "out"; scareOff(w, b); if (wasOut) { w.phase = "live"; wordSmall(w, "Phew!"); } else { w.phase = "giveup"; w.t = 1.6; w.gu = { hole: w.stalk.hole }; } return; }
      // the worm: out and oblivious (looking the other way), or ducking in
      if (w.stalk.grab) { w.look = Math.sign(f.x - b.x) || 1; if (w.act === "rise") { w.peek = 1; w.bounce = 0; w.act = "out"; } }
      else if (w.act === "duck" || w.act === "rise" || w.act === "out") { w.act = "duck"; w.peek = Math.max(0, w.peek - dt * 4); if (w.peek <= 0) { w.act = "in"; w.at = "in"; } }
      const hole = w.stalk.hole, td = hole === "top" ? topSide(f) : w.ts, hw = holeW(f, hole === "top" ? "top" : w.ts);
      // stand so the beak reaches the hole: body BEAK out from it (round the front of the fruit if it's on the far side)
      const ax = hw.x + td * (hole === "top" ? BEAK - 1 : BEAK), ay = f.y + 0.5;
      const T = Math.sign(b.x - f.x) !== td && Math.abs(b.x - f.x) > 1 ? { x: f.x + td * 2, y: f.y + 9 } : { x: ax, y: ay };
      const dx = T.x - b.x, dy = T.y - b.y, d = Math.hypot(dx, dy);
      if (d > 0.6) { b.pose = "hop"; b.hopT = 0.18; const st = Math.min(d, 20 * dt); b.x += dx / d * st; b.y += dy / d * st; b.face = Math.sign(dx) || b.face; if (Math.random() < dt * 2) sfx("birdHop", b); return; }
      b.x = ax; b.y = ay; b.face = -td; b.hopT = 0;
      if (w.stalk.grab) { startTug(w, b, hole); return; }
      // poke about in the hole: head cocked, listening… peck-peck… (rolled now: does it get the worm?)
      w.phase = "probe"; w.t = 0; w.pr = { hole, td, plan: planProbe(), i: 0, mt: 0, ev: {} }; w.at = "in"; w.peek = 0;
      b.pose = "poke"; b.poke = { f, hole: hole === "top" ? "top" : w.ts, td, out: 1 }; b.tf = "cock";
    }
    function planProbe() {
      const P = [], n = 2 + (Math.random() < 0.45 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        P.push({ m: "tilt", d: rnd(0.6, 1.0) }, { m: "listen", d: rnd(0.45, 0.8) }, { m: "peck", d: 0.24 }, { m: "peck", d: 0.24 });
        if (Math.random() < 0.5) P.push({ m: "peck", d: 0.24 });
      }
      if (Math.random() < 0.6) P.push({ m: "listen", d: 0.35 }, { m: "peck", d: 0.24 }, { m: "flinch", d: 0.45 });
      else P.push({ m: "tilt", d: 0.7 }, { m: "shrug", d: 0.5 });
      return P;
    }
    function probe(w, dt) {
      const f = w.fruit, b = w.bird, pr = w.pr;
      if (!b) { goLive(w); return; }
      if (intruder(w, b)) { scareOff(w, b); w.phase = "giveup"; w.t = 1.6; w.gu = { hole: pr.hole }; return; }
      pr.mt += dt;
      let mv = pr.plan[pr.i];
      while (mv && mv.d && pr.mt >= mv.d) { pr.mt -= mv.d; pr.i++; pr.ev = {}; mv = pr.plan[pr.i]; }
      const t = pr.mt, once = (k) => (pr.ev[k] ? false : (pr.ev[k] = true)), hole = pr.hole === "top" ? "top" : w.ts;
      const P = b.poke;
      w.peek = 0; w.at = "in";
      switch (mv?.m) {
        case "tilt": P.out = 1; b.tf = Math.floor(t / 0.3) % 2 ? "cockB" : "cock"; break;   // head cocked this way, that way
        case "listen": P.out = 0.4; b.tf = "peer"; break;                                  // head down at the hole, still
        case "peck": {
          const k = t / mv.d; P.out = k < 0.35 ? 1 - k / 0.35 : k < 0.55 ? 0 : (k - 0.55) / 0.45; b.tf = P.out < 0.3 ? "grip" : "gather";
          if (k >= 0.35 && once("tap")) { sfx("tap", b); crumbs(f, hole, 2, true); if (Math.random() < 0.35) sfx("wormSqueak", { x: f.x, y: f.y, k: 0.3 }); }
          break;
        }
        case "flinch": { // got it: the worm jerks half out of the hole, wide-eyed… and the beak has it
          P.out = 0; b.tf = "grip"; w.at = pr.hole === "top" ? "top" : "side"; w.peek = 0.35; w.eye = "wide"; w.bounce = 0;
          if (once("eek")) { placeAt(w, w.at); word(w, "!", 0.8); sfx("wormSqueak", { x: w.x, y: w.y, k: 0.7 }); }
          break;
        }
        case "shrug": P.out = 1; b.tf = "cock"; break;
        default: {       // the end: snap into the tug, or give up and wander off
          if (pr.plan[pr.plan.length - 1].m === "flinch") { startTug(w, b, pr.hole); return; }
          w.phase = "giveup"; w.t = 0; w.gu = { hole: pr.hole, dir: pr.td }; b.poke = null; b.pose = "look"; b.face = pr.td; return;
        }
      }
    }

    function step(w, dt) {
      w.t += dt;
      const f = w.fruit, b = w.bird;
      // the fruit got picked up (Pip carries it) with the worm inside: it rides along
      if (f && f.held && HOME.includes(w.phase)) { if (w.bird && !w.bird.leaving) scareOff(w, w.bird); w.phase = "riding"; w.t = 0; w.peekT = rnd(3, 6); w.peek = 0; w.slide = 0; }
      // the fruit's gone without being eaten (Pip pocketed it): out it hops first
      if (f && !fruits().includes(f) && !f.eaten && !["flee", "gone", "carried", "faceoff", "drop", "huff", "burrow", "evicted", "rasp"].includes(w.phase)) {
        if (w.bird && !w.bird.leaving) scareOff(w, w.bird);
        if (w.phase === "riding" || HOME.includes(w.phase) || w.phase === "tug") {
          const p = pip(); w.phase = "evicted"; w.t = 0; w.x = p.x + 3; w.y = p.y + 3; w.z = 18; w.vz = 22; w.vx = 14; w.face = 1; w.out = 1; w.in = 0; w.eye = "wide";
          wordSmall(w, "Hey!"); sfx("wormSqueak", { x: w.x, y: w.y, k: 0.6 });
        } else { w.phase = "flee"; w.t = 0; }
      }
      switch (w.phase) {
        case "emerge": {
          // up out of the soil… a look left… a look right… off it goes
          w.out = Math.min(1, w.t / 1.0);
          w.look = w.t > 1.1 && w.t < 1.5 ? -1 : w.t >= 1.5 && w.t < 1.9 ? 1 : 0;
          if (w.t > 2.1) { w.phase = "crawl"; w.t = 0; w.look = 0; w.gait = 0; }
          break;
        }
        case "crawl": {
          if (crawlShy(w, dt)) break;
          // an inchworm: bunch up (the back catches up), stretch out (the front reaches), only the front moves forward;
          // up to the side of the fruit, its nose at the spot where it'll bore in
          const tx = f.x + w.ts * 4.5, dx = tx - w.x, dy = f.y - w.y, d = Math.hypot(dx, dy);
          w.gait = (w.gait + dt * 1.6) % 1; const reach = w.gait < 0.5;
          if (d < 0.8) { w.x = tx; w.y = f.y; w.phase = "enter"; w.t = 0; w.gait = 0; sfx("squish", w); f.holes = { ...(f.holes ?? {}), side: w.ts }; crumbs(f, w.ts, 3, true); }
          else if (reach) { const st = Math.min(d, 13 * dt); w.x += dx / d * st; w.y += dy / d * st; }
          break;
        }
        case "enter": {
          // it bores into the side: shorter and shorter, crumbs of dirt and juice, a dig
          w.in = Math.min(1, w.t / 0.75);
          if (Math.random() < dt * 10) crumbs(f, w.ts, 1, true);
          if (w.t > 0.25 && !w.ev?.dig) { w.ev = { dig: true }; sfx("dig", w); }
          if (w.t > 0.8) { w.phase = "inside"; w.t = 0; w.ev = {}; w.in = 1; }
          break;
        }
        case "inside": {
          // gone a second: digging through (crumbs from the side hole, a squish), up to the top
          w.ev ??= {};
          if (Math.random() < dt * 5) crumbs(f, w.ts, 1, true);
          if (w.t > 0.35 && !w.ev.d) { w.ev.d = true; sfx("dig", { x: f.x, y: f.y, k: 0.6 }); }
          if (w.t > 0.8 && !w.ev.s) { w.ev.s = true; sfx("squish", { x: f.x, y: f.y, k: 0.4 }); }
          if (w.t > 1.1) { f.holes = { ...(f.holes ?? {}), top: f.holes?.top || w.topS }; goLive(w, 0); w.home = 0; rise(w, "top", pick(GREET(f))); }
          break;
        }
        case "live": live(w, dt); break;
        case "stalk": stalk(w, dt); break;
        case "probe": probe(w, dt); break;
        case "giveup": {
          // the bird gives up: a look, a few hops away… off it flies; the worm peeks out… phew, and back in
          const g = w.gu;
          if (b && !b.leaving) {
            if (w.t > 0.5 && w.t < 1.4) { b.pose = "hop"; b.hopT = 0.18; b.x += g.dir * 14 * dt; b.face = g.dir; if (Math.random() < dt * 3) sfx("birdHop", b); }
            else b.pose = "look";
            if (w.t > 1.6) scareOff(w, b, 55);
          }
          w.at = g.hole === "top" ? "top" : "side";
          if (w.t > 2.4 && w.t < 3.9) { if (w.t - dt <= 2.4) placeAt(w, w.at); w.peek = Math.min(0.5, (w.t - 2.4) * 2); w.eye = w.t < 2.9 ? "peek" : "open"; w.bounce = 0; } else if (w.t >= 3.9) w.peek = Math.max(0, w.peek - dt * 4); else w.peek = 0;
          if (w.t > 2.9 && !w.sighed) { w.sighed = true; sfx("sigh", { x: w.x, y: w.y, k: 0.5 }); wordSmall(w, pick(["phew", "Phew!"])); }
          if (w.t > 4.2) { w.sighed = false; goLive(w, rnd(2, 4)); }
          break;
        }
        case "tug": tugStep(w, b, dt); break;
        case "letgo": {
          // scared off mid-tug: the worm snaps back like a rubber band (a wobble), "Phew!", and ducks back in
          w.pull = lerp(w.p0, -0.3, ease(w.t / 0.2)); w.ten = w.t < 0.2 ? 0 : -0.35 * Math.sin((w.t - 0.2) * 26) * Math.exp(-(w.t - 0.2) * 5);
          w.mood = w.t < 0.55 ? "wide" : w.t < 1.15 ? "shut" : "open";
          if (w.t > 0.55 && !w.sighed) { w.sighed = true; sfx("sigh", { x: w.x, y: w.y, k: 0.5 }); wordSmall(w, "Phew!"); }
          w.slide = Math.max(0, (w.t - 1) / 0.3);   // (the head ducks back into the hole)
          if (w.t > 1.3) { w.sighed = false; goLive(w, rnd(2.5, 4.5)); }
          break;
        }
        case "snap": {
          // the worm won: home it snaps; the bird goes over backward, lies there a moment, picks itself up, and leaves
          w.pull = lerp(w.p0, -0.3, ease(w.t / 0.18)); w.ten = w.t < 0.18 ? 0 : -0.35 * Math.sin((w.t - 0.18) * 26) * Math.exp(-(w.t - 0.18) * 5);
          if (b && !b.leaving) {
            const u = Math.min(1, w.t / 0.35);
            if (w.t < 1.3) { b.pose = "tumble"; b.x = w.bx0 + w.td * 5 * ease(u); b.z = 4 * Math.sin(Math.PI * u); }
            else { b.z = 0; b.pose = w.t > 1.6 && w.t < 2 ? (Math.floor(w.t / 0.08) % 2 ? "look" : "sit") : "look"; b.face = -w.td; }
            if (u >= 1 && !w.ev.thud) { w.ev.thud = true; sfx("thump", b); fx({ type: "dust", x: b.x, y: b.y, z: 0, vz: 6, life: 0.6, s: 1 }); feather(b, 2); }
            if (w.t > 2.2) { scareOff(w, b, 60); }
          }
          w.mood = w.t < 0.45 ? "wide" : w.t < 1.1 ? "rasp" : "angry";
          if (w.t > 0.45 && !w.rasp) { w.rasp = true; wordSmall(w, "pbbt!"); sfx("wormRasp", { x: w.x, y: w.y, k: 0.6 }); }
          if (w.t > 2.6 && !w.said) { w.said = true; wordSmall(w, pick(["hmph!", "ha!", "hmph"])); }
          if (w.t > 3.2) { w.rasp = false; w.said = false; goLive(w, rnd(1.5, 3)); w.calm = rnd(25, 40); }
          break;
        }
        case "carried": {
          if (b) { w.x = b.x + b.face * 6; w.y = b.y; w.z = b.z - 3; }
          // "Help me!"… the bubble follows it through the air (both styles draw vil.parts words the same)
          const c = w.cries?.[0];
          if (c && w.t >= c.at) { w.cries.shift(); w.cry = { type: "word", text: c.text, x: w.x, y: w.y, z: w.z + 7, vx: 0, vy: 0, vz: 0, t: 0, life: c.life ?? 1.2, c: "#ffe8f0", s: 1 }; vil.parts.push(w.cry); if (Math.random() < 0.6) sfx("wormSqueak", { x: w.x, y: w.y, k: 0.6 }); }
          if (w.cry && w.cry.t < w.cry.life) { w.cry.x = w.x; w.cry.y = w.y; w.cry.z = w.z + 7 + w.cry.t * 3; w.cry.vx = w.cry.vy = w.cry.vz = 0; }
          if (w.t > 4) { w.dead = true; if (b) b.dead = true; }
          break;
        }
        case "flee": { w.in = 0; w.out = Math.max(0, 1 - w.t / 0.9); w.x += w.face * -8 * dt; if (w.t > 1) { w.dead = true; if (b) { b.state = "fly"; b.leaving = true; b.vx = 60; b.vz = 40; } } break; }

        // ---- riding inside the fruit Pip's carrying: now and then a peek out, ducking when he turns or runs
        case "riding": {
          // set back down on the ground: home again
          if (f && !f.held && fruits().includes(f)) { goLive(w, rnd(2, 4)); w.x = f.x; break; }
          const p = pip(); w.x = p.x + (p.dir?.includes("E") ? 4 : p.dir?.includes("W") ? -4 : 1); w.y = p.y + 2; w.z = 15; w.face = p.dir?.includes("W") ? -1 : 1;
          if (p.running || w.lastDir !== p.dir) { w.peek = Math.max(0, w.peek - dt * 6); w.lastDir = p.dir; w.peekT = Math.max(w.peekT, rnd(1.5, 3)); }
          w.peekT -= dt;
          if (w.peekT <= 0 && !p.running) { w.peek = Math.min(1, w.peek + dt * 3); w.look = Math.sin(w.t * 3) > 0 ? 1 : -1; w.eye = "open"; if (w.peekT < -1.4) { w.peekT = rnd(4, 9); } }
          else w.peek = Math.max(0, w.peek - dt * 4);
          break;
        }
        // ---- out of a pocketed fruit: a hop, a plop, a huff, and away underground
        case "evicted": {
          w.vz -= 160 * dt; w.z = Math.max(0, w.z + w.vz * dt); w.x += w.vx * dt;
          if (w.z <= 0 && w.t > 0.15) { w.phase = "huff"; w.t = 0; w.z = 0; sfx("pop", { x: w.x, y: w.y, k: 0.3 }); fx({ type: "dust", x: w.x, y: w.y, z: 0, vz: 4, life: 0.4, s: 1 }); }
          break;
        }
        case "huff": {
          // shake off the dust, a head wag at Pip, then burrow
          w.shiver = w.t < 0.6 ? Math.sin(w.t * 50) : 0; w.eye = w.t < 0.6 ? "shut" : "open";
          const p = pip(); w.face = Math.sign(p.x - w.x) || 1; w.out = 1;
          if (w.t > 0.7 && !w.said) { w.said = true; wordSmall(w, pick(["hmph!", "rude!", "hmph"])); }
          w.head = w.t > 0.7 && w.t < 1.5 ? Math.sin(w.t * 16) : 0;
          if (w.t > 1.7) { w.phase = "burrow"; w.t = 0; sfx("dig", w); }
          break;
        }
        case "burrow": { w.out = Math.max(0, 1 - w.t / 0.8); w.shiver = Math.sin(w.t * 30) * 0.6; if (Math.random() < dt * 8) fx({ type: "crumb", x: w.x + rnd(-2, 2), y: w.y, z: 0, vx: rnd(-10, 10), vz: rnd(8, 18), grav: 200, life: 0.5, c: "#8a6448" }); if (w.t > 0.9) w.dead = true; break; }

        // ---- the bite: nose to nose with Pip, at his mouth, then held out at arm's length
        case "faceoff": {
          const p = pip(), at = w.arm ? armAt(p) : mouthAt(p);
          w.x = at.x; w.y = at.y; w.z = at.z; w.face = 1;   // (facing Pip)
          w.peek = Math.min(1, w.peek + dt * 4);
          w.eye = w.t < 0.35 ? "open" : w.t < 0.45 ? "shut" : "wide";
          if (!w.surprised && w.t > 0.4) { w.surprised = true; word(w, "!", 0.8); }
          if (w.arm) {
            w.at = (w.at ?? 0) + dt;
            if (bite?.variant === "out") {
              // a tiny wave… then it slides out and drops
              w.head = w.at > 0.45 && w.at < 0.9 ? Math.sin(w.at * 18) : 0; w.eye = w.at > 0.45 ? "open" : "wide";
              if (w.at > 0.95) { w.phase = "drop"; w.t = 0; w.vz = 6; w.vx = 6; w.out = 1; w.peek = 1; }
            } else if (bite?.variant === "keep") {
              if (w.at > 0.6 && !w.rasp) { w.rasp = true; wordSmall(w, "pbbt!"); sfx("wormRasp", { x: w.x, y: w.y, k: 0.6 }); w.eye = "shut"; }
              if (w.at > 1.0) { w.peek = Math.max(0, w.peek - dt * 5); if (w.peek <= 0) { w.phase = "inPip"; w.t = 0; } }
            }
          }
          break;
        }
        case "drop": {
          w.vz -= 170 * dt; w.z = Math.max(0, w.z + w.vz * dt); w.x += w.vx * dt;
          if (w.z <= 0) { w.phase = "huff"; w.t = 0; w.said = false; sfx("pop", { x: w.x, y: w.y, k: 0.3 }); fx({ type: "dust", x: w.x, y: w.y, z: 0, vz: 4, life: 0.4, s: 1 }); }
          break;
        }
        case "inPip": { const p = pip(), at = armAt(p); w.x = at.x; w.y = at.y; w.z = at.z; w.peek = 0; break; }   // tucked away in the apple he's holding
        // ---- back home in the apple Pip set down: a moment, then it pokes out of the top, humming, and lives there
        case "home": {
          w.in = 1; w.peek = 0;
          if (w.t > 2.6) { goLive(w, 0, "♪"); w.home = 0; }
          break;
        }
      }
      // the theme: a little wiggle-dance (head bops on the beat)
      const G = V.groove;
      if (G?.amt > 0.3 && (w.phase === "crawl" || (w.phase === "live" && w.act === "out")) && !w.frozen && !w.quirk) { w.dance = G.pulse; w.head = Math.sin(Math.PI * G.beat) * 1.2; } else w.dance = 0;
      // (a bird that has left is flown off by the village, which moves leaving birds)
    }
    // crawling over and Pip comes close: freeze stiff (play twig), peek; he runs right past: it dives back underground
    function crawlShy(w, dt) {
      const p = pip(), d = Math.hypot(p.x - w.x, p.y - w.y);
      if (d < 26) { w.frozen = (w.frozen ?? 0) + dt; w.eye = w.frozen > 2.4 && w.frozen < 3.4 ? "peek" : "shut"; if (w.frozen > 6 || (p.running && d < 20)) { w.phase = "flee"; w.t = 0; } return true; }
      if (w.frozen) { w.frozen = 0; w.eye = "open"; if (Math.random() < 0.35) wordSmall(w, "phew"); }
      return false;
    }

    // ---- the game's hooks
    const wormIn = (f) => (f?.worm && [...HOME, "riding"].includes(f.worm.phase) && f.worm.phase !== "snap" ? f.worm : null);
    // Pip eats a fruit with no worm (or one that's already gone): nothing to do
    function onEat(f) { f.eaten = true; }
    // Pip bites a fruit with a worm in it: the worm comes along with him for the scene
    function biteScene(f, variant) {
      const w = wormIn(f); if (!w) return false;
      f.eaten = true; f.worm = null;
      if (w.bird) { const b = w.bird; b.state = "fly"; b.leaving = true; b.vx = 60; b.vz = 40; b.grip = null; b.poke = null; b.pose = "sit"; w.bird = null; }
      w.fruit = null; w.phase = "waiting"; w.t = 0; w.peek = 0; w.in = 0; w.out = 1; w.len = 1; w.arm = false; w.at = 0; w.surprised = false; w.rasp = false; w.said = false; w.quirk = null; w.look = 0; w.head = 0;
      bite = { w, variant };
      return true;
    }
    // Pip's animation events drive the scene's timing (so it's the same in both styles)
    function cue(ev) {
      const w = bite?.w; if (!w) return;
      if (ev === "worm") { w.phase = "faceoff"; w.t = 0; sfx("wormSqueak", { x: w.x, y: w.y, k: 0.5 }); }
      if (ev === "eek") { w.arm = true; w.at = 0; }
      if (ev === "shrug" && bite.variant === "out") bite = null;
    }
    // the apple Pip set down: the worm moves back in (through the bite: a hole in the top)
    function homeIn(f) {
      const w = bite?.w; bite = null; if (!w) return;
      w.fruit = f; f.worm = w; w.phase = "home"; w.t = 0; w.x = f.x; w.y = f.y; w.z = 0; w.face = -1; w.in = 1; w.peek = 0; w.at = "in"; w.ts = Math.random() < 0.5 ? -1 : 1;
      f.holes = { ...(f.holes ?? {}), top: f.holes?.top || (Math.random() < 0.5 ? -1 : 1) };
      age.set(f.id, 0);
    }
    // (start(fruit): a worm right now; hunt(worm): a bird for it right now; for tools and tests)
    return { update, list, onEat, wormIn, biteScene, cue, homeIn, start: startWorm, hunt: (w) => (w.bird ??= hunter(w)) };
  }

  // ---- the drawing (both styles): a little pink segmented worm, at most a dot of an eye. K = the style's zoom
  const PINK = "#f57a8e", PINK2 = "#ff9aa8", INK = "#1d1630", DIRT = "#5a3a2a";
  // the holes in a fruit (drawn by the renderers right after the fruit itself): a dark core, a rim of fruit flesh
  function drawHoles(ctx, f, sx, sy, K = 1) {
    const H = f.holes; if (!H || f.held) return;
    const flesh = f.kind === "pear" ? "#f6f2c0" : "#fff0d6";
    for (const hole of [H.side, H.top ? "top" : null]) {
      if (!hole) continue;
      const [X, Y] = holeXY(f, hole, sx, sy, K), rim = spotOf(f, hole, K)[2];
      ctx.fillStyle = flesh; for (const [dx, dy] of rim) ctx.fillRect(X + dx, Y + dy, 1, 1);
      ctx.fillStyle = "#2a1418"; ctx.fillRect(X, Y, 1, 1);
    }
  }
  // where a scripted bird's beak tip goes when it's pinned (the tug: on the tail tip; the poke: in a hole), in screen px,
  // and how much longer its legs are than the usual tug stance (reaching up to the top of the fruit)
  function anchor(b, sx, sy, K = 1) {
    if (b.poke?.f) {
      // in the hole (out 0), or drawn back out of it a little (out 1: a few px out toward the bird, and up)
      const P = b.poke, f = P.f, [hx, hy] = holeXY(f, P.hole, sx, sy, K), o = P.out ?? 0, big = K >= 1;
      const X = hx + Math.round(P.td * o * (big ? 3 : 2)), Y = hy - Math.round(o * (P.hole === "top" || !big ? 1 : 2));
      return { X, Y, lift: Math.max(0, (sy(f.y) - Y) - Math.round(TUG_Z * K)) };
    }
    const A = b.grip, Zp = Math.round(A.z * K);
    return { X: sx(A.x), Y: sy(A.y) - Zp, lift: Math.max(0, Zp - Math.round(TUG_Z * K)) };
  }
  function draw(ctx, w, sx, sy, K = 1) {
    const px = (X, Y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X), Math.round(Y), Math.max(1, Math.round(ww)), Math.max(1, Math.round(hh))); };
    const k = K * SZ, th = Math.max(1, Math.round(1.5 * k)), seg = Math.max(1, Math.round(1.1 * k));
    const segs = Math.max(3, Math.round(5 * k));
    const G = V.groove, gx = G?.amt && w.phase !== "carried" && !TUGGY.includes(w.phase) ? Math.round(G.sway * 1.5 * K) : 0, bop = Math.round((w.dance ?? 0) * K);
    const x0 = sx(w.x) + gx, y0 = sy(w.y) - Math.round((w.z ?? 0) * K) - bop;
    // the face: just a tiny dot of an eye, on the head segment, toward where it's looking (the owner: always little, no
    // face). None while its eyes are shut (a blink, playing twig, a yawn), and none in 2D, where the worm is 1 px thin.
    // Everything else it feels shows in how it moves (stretching, wiggling, coiling, shaking) and in its words.
    function face(hx, hy, dir) {
      if (K < 1 || th < 2 || (w.eye ?? "open") === "shut") return;
      px(hx + (dir > 0 ? th - 1 : 0), hy, 1, 1, INK);
    }
    // standing up (out of the ground, out of a fruit, riding, on Pip's apple): a little column that sways
    function column(bx, by, h, lean, dir, faceAlways = false) {
      for (let i = 0; i < h; i++) {
        const sway = Math.round(Math.sin((w.t ?? 0) * 6 + i * 0.8) * 0.5 + lean * (i / Math.max(1, h)) + (w.shiver ?? 0) * 0.6);
        px(bx + sway, by - (i + 1) * seg, th, seg, i === h - 1 ? PINK2 : (i % 2 ? PINK2 : PINK));
      }
      const top = Math.round(Math.sin((w.t ?? 0) * 6 + (h - 1) * 0.8) * 0.5 + lean + (w.shiver ?? 0) * 0.6);
      if (h > 1 || (faceAlways && h > 0)) face(bx + top, by - h * seg, dir);
    }
    if (w.phase === "carried") {   // dangling by its tail from the bird's beak, wriggling
      const b = w.bird, d = (b?.face ?? 1) < 0 ? -1 : 1;
      const bx = b ? sx(b.x) + (K >= 1 ? (d > 0 ? 6 : -7) : (d > 0 ? 5 : -5)) : x0, byy = b ? sy(b.y) - Math.round(b.z * K) + (K >= 1 ? -5 : -1) : y0;   // (the bird flies at z×K in this style, as the renderers draw it)
      for (let i = 0; i < segs; i++) px(bx - (th > 1 ? (d > 0 ? 1 : 0) : 0) + Math.round(Math.sin(w.t * 9 - i * 0.9) * K * (i / segs) * 1.5), byy + i * seg, th, seg, i % 2 ? PINK2 : PINK);
      return;
    }
    if (w.phase === "waiting" || w.phase === "inPip" || w.phase === "home" || w.phase === "inside") return;   // tucked inside the fruit
    if (w.phase === "emerge" || w.phase === "flee" || w.phase === "burrow") {   // up out of (or back into) a little hole
      const h = Math.round(Math.round(segs * 0.7) * (w.out ?? 1));
      px(x0 - th, y0, th * 3, 1, DIRT);
      if (h > 0) column(x0, y0, h, (w.look ?? 0) * 1.2, w.look ? Math.sign(w.look) : w.face);
      return;
    }
    if (w.phase === "riding" || w.phase === "faceoff") {   // poking out of the apple in Pip's hands
      const h = Math.round(Math.max(2, Math.round(segs * 0.6)) * (w.peek ?? 0));
      if (h > 0) column(x0, y0, h, (w.look ?? 0) + (w.head ?? 0) * 0.8 + (w.phase === "faceoff" && !w.arm ? 0.8 : 0), w.phase === "faceoff" ? 1 : (w.look ? Math.sign(w.look) : w.face));
      return;
    }
    if (w.phase === "evicted" || w.phase === "drop") {   // tumbling through the air: a little curl
      for (let i = 0; i < segs; i++) { const a = (w.t ?? 0) * 9 + i * 1.1; px(x0 + Math.round(Math.cos(a) * 1.4 * k), y0 - Math.round(Math.sin(a) * 1.2 * k), th, th, i % 2 ? PINK2 : PINK); }
      return;
    }
    if (w.phase === "huff") {   // on the ground, upright, facing Pip
      column(x0, y0, Math.max(2, Math.round(segs * 0.7)), (w.head ?? 0) * 0.9, w.face);
      return;
    }
    if (TUGGY.includes(w.phase) && w.fruit && w.td) { tugShape(ctx, w, sx, sy, K, px, th, seg); return; }
    const f = w.fruit;
    // ---- at home in the fruit: its head out of the top hole (or out of the side hole, turning up), or nothing (inside)
    if (f && ["live", "stalk", "probe", "giveup"].includes(w.phase)) {
      const p = w.peek ?? 0; if (p <= 0.05 || w.at === "in" || !w.at) return;
      const side = w.at === "side", [X, Y] = holeXY(f, side ? w.ts : "top", sx, sy, K);
      let h = Math.max(1, Math.round(Math.max(2, Math.round(segs * 0.6)) * Math.min(1, p))) + (w.bounce ?? 0);   // (just its head and a bit: shorter than the fruit is tall)
      if (w.quirk === "munch") h -= Math.sin(w.qt * 16) > 0 ? 1 : 0;
      if (w.quirk === "stretch") h += Math.round(Math.sin(Math.PI * Math.min(1, w.qt / w.qlen)) * 1.5);
      const lean = (w.look ?? 0) * 1.2 + (w.quirk === "wave" ? (w.head ?? 0) * 1.8 : 0) + (side ? w.ts * 0.8 : 0) + gx * 0.5;
      const dir = w.look ? Math.sign(w.look) : side ? w.ts : (w.face ?? 1), by = Y + 1 - Math.round((w.dance ?? 0) * K);
      if (side) {   // out of the side: a neck over the hole, turning up just outside the fruit
        const ins = K >= 1 ? 1 : 0, bx = w.ts > 0 ? X + 1 + ins : X - th - ins;   // (ins: the 3D hole sits a px in from the edge)
        px(Math.min(X, bx), Y - th + 1, Math.abs(bx - X) + th, th, PINK);
        column(bx, by, Math.max(1, h - 1), lean, dir, true);
      } else column(X, by, h, lean, dir, true);
      return;
    }
    // ---- boring into the side of the fruit: the front end in the hole, the rest lying on the ground, shorter and shorter
    if (f && w.phase === "enter") {
      const [X, Y] = holeXY(f, w.ts, sx, sy, K), n = Math.round(segs * (1 - (w.in ?? 0))), gY = sy(f.y) - th + 1;
      for (let i = 0; i < n; i++) {
        const x = X + w.ts * i * seg - (w.ts < 0 ? seg - 1 : 0), y = i === 0 ? Y - th + 1 : gY + Math.round(Math.sin(w.t * 14 + i) * 0.5);
        px(x, y, seg, th, i % 2 ? PINK2 : PINK);
      }
      return;
    }
    // lying along the ground: crawling over to its fruit (an inchworm hump), its head leading
    const stretch = w.len ?? 1, n = Math.max(1, Math.round(segs * stretch));
    const fxs = f ? sx(f.x) + gx : x0;
    const dir = x0 < fxs ? -1 : 1;   // (the body trails away from the fruit; the head, at x0, leads)
    const stiff = w.frozen > 0;
    const hump = w.phase === "crawl" && !stiff ? Math.sin(Math.PI * Math.min(1, (w.gait ?? 0) * 2)) * 2.2 * k : 0;
    let hx = x0, hy = y0;
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0;
      const wig = stiff ? 0 : Math.round(Math.sin(w.t * 8 + i * 0.9) * 0.7);
      const lift = Math.round(Math.sin(Math.PI * u) * hump);
      const x = x0 + dir * i * seg, y = y0 - Math.round(1 * K) + wig - lift + (w.shiver ? Math.round(w.shiver * 0.5) : 0);
      px(x, y, seg, th, i % 2 ? PINK2 : PINK);
      if (i === 0) { hx = x; hy = y; }
    }
    face(hx + (w.look ? w.look : 0), hy, w.look ? Math.sign(w.look) : -dir);
  }
  // ---- the tug (and the snap home, the letting go): the head end clings in the hole in the fruit, and the
  // body runs out to the tail tip (in the beak, or loose). Out of a side hole it runs along low to the beak; out of the
  // top it arcs up and over the fruit's shoulder. Stretched, its pink bands spread and it goes thin and pale in the
  // middle, trembling; slack, it sags; wriggling, it waves; coiling to yank, it humps up by the hole.
  function tugShape(ctx, w, sx, sy, K, px, th, seg) {
    const td = w.td, top = w.th === "top", L = tugLen(w), held = w.phase === "tug", ten = Math.max(0, w.ten ?? 0), tt = w.t ?? 0;
    const f = w.fruit, [X0, Y0] = holeXY(f, top ? "top" : w.ts, sx, sy, K), tp = tipW(w);
    const X1 = sx(tp.x), Y1 = sy(f.y) - Math.round((held ? tp.z : top ? 3 : 1) * K);
    const thin = ten > 0.85 && th > 1 ? th - 1 : th;
    const band = Math.max(1, Math.round(seg * (1 + ten * 0.9))), quiv = ten > 0.9 ? Math.floor(tt * 40) % 2 : 0;
    const colAt = (i, mid) => (ten > 0.8 && mid ? (Math.floor(i / band) % 2 ? "#ffc4cc" : "#ffaab6") : Math.floor(i / band) % 2 ? PINK2 : PINK);
    if (!top) {
      const span = Math.abs(X1 - X0);
      for (let i = 0; i <= span; i++) {
        const u = span ? i / span : 1, mid = u > 0.2 && u < 0.8;
        const sag = (1 - ten) * 1.2 * K * Math.sin(Math.PI * u) * (held ? 1 : 0.4);
        const wave = (w.thrash ?? 0) * 1.6 * K * Math.sin(Math.PI * u) * Math.sin(u * 9 + tt * 6);
        const lift = (w.coil ?? 0) * 2.4 * K * (u < 0.34 ? Math.sin(Math.PI * u * 3) : 0);
        const y = Math.round(Y0 + (Y1 - Y0) * u + sag - wave - lift - (mid ? quiv : 0));
        px(X0 + td * i, y - thin + 1, 1, thin, colAt(i, mid));
      }
    } else {
      // up out of the top and over: a curve from the hole, up, round to the beak (higher when slack, flatter when taut)
      const cx = X0 + td * (1.5 + Math.abs(X1 - X0) * 0.2) * Math.min(1, K + 0.2), cy = Math.min(Y0, Y1) - K * (1 + Math.min(1, L / 8) * (1.5 + (1 - ten) * 1.6) + (w.coil ?? 0) * 2);   // (a short stub: a low hump)
      const n = Math.max(2, Math.ceil((Math.abs(X1 - X0) + Math.abs(Y0 - cy) * 2) * 1.6));
      for (let i = 0; i <= n; i++) {
        const u = i / n, mid = u > 0.25 && u < 0.85, a = (1 - u) * (1 - u), bq = 2 * u * (1 - u), c = u * u;
        const wave = (w.thrash ?? 0) * 1.4 * K * Math.sin(Math.PI * u) * Math.sin(u * 9 + tt * 6);
        const x = a * X0 + bq * cx + c * X1, y = a * (Y0 - 1) + bq * cy + c * Y1 - wave - (mid ? quiv : 0);
        px(Math.round(x), Math.round(y) - thin + 1, thin, thin, colAt(Math.round(u * n / 1.6), mid));
      }
    }
    // the head end at the hole: the same size as the body (gone once it ducks back in), its tiny eye toward the bird
    if ((w.slide ?? 0) > 0.5) return;
    const lift0 = Math.round((w.coil ?? 0) * 1.2 * K), hx = td > 0 ? X0 : X0 - th + 1, hy = Y0 - th + 1 - lift0;
    px(hx, hy, th, th, PINK2);
    if (K >= 1 && th >= 2 && !["shut", "strain"].includes(w.mood)) px(td > 0 ? hx + th - 1 : hx, hy, 1, 1, INK);   // (the same tiny eye as ever; shut when it strains)
  }
  V.Worms = { create, draw, drawHoles, anchor, TUG_Z };
})(typeof window !== "undefined" ? window : globalThis);
