// Mom's cooking (installed by village-core.js: vil.kitchen): her "cook" chore is a recipe, a dish made step by step at
// its real places in the kitchen (L.indoor: the counter, the hearth with the stew pot, the cookstove, the table), each step
// its own act, props, sounds and little effects, all seen through the big window. Which dish: by the time of day and what's
// coming (the director's next meal: the chicken leg, Pip's supper, pie for everyone; a snack round gets what she baked).
// Built on the shared spots so it carries over to the walkable kitchen later (stove, counter, table).
//
// Dishes (DISHES below): pancakes · porridge · bread · stew · fried chicken · pie · soup · preserves · cornbread · cookies
// Mom's acts for them (both styles draw these; k 0..1 through one-shots):
//   whisk  (a mixing bowl in the crook of her left arm, the whisk going round: held "mixBowl")
//   pour   (tipping a bowl of batter or oats: held "bowl"; k 0..1 the tip)
//   flip   (the skillet: a flick and the pancake / chicken turns over in the air: held "skillet"; k 0..1)
//   fry    (the skillet on the stove, nudging with a fork: held "skillet")
//   knead  (both hands pushing the dough on the counter, folding it: held "dough")
//   chop   (the knife up and down on the board, vegetables: held "knife")
//   ladle  (the ladle from the pot: held "ladle"; k 0..1 a scoop and a pour)
//   fill   (ladling jam into a jar in her left hand: held "jar")
//   plus her existing stir, taste, pinch, roll, give, dustHands; carrying held "loaf" | "tray" | "pie" | "leg"
// Testing: vil.kitchen.cookNow(dish) (she's indoors) · vil.kitchen.fetchNow("jar" | "potatoes" | "apples") (down the cellar) · vil.kitchen.log (the last dishes) · vil.kitchen.DISHES
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // each step: [where, act, held, seconds, { sfx, every, fx, line, oneShot, face }]
  //   where: counter | hearth | stove | table | null (stay) | cellar (down the cellar for something: { what: "potatoes" |
  //   "apples" | "jar", chance } — she goes to the hatch in the hall, and the house walks her down and back up with her
  //   basket: shared/village-cellar.js, vil.cellarTrip)   sfx: kitchen sound (below)   fx: [type, hz above the floor, every]
  const DISHES = {
    pancakes: { name: "pancakes", when: { morning: 4 }, steps: [
      ["counter", "whisk", "mixBowl", 3.2, { sfx: "whisk", every: 0.22, line: ["Pancakes!", "Hm-hm-hmm…"] }],
      ["stove", "pour", "bowl", 1.4, { oneShot: true, sfx: "sizzle", every: 0.5 }],
      [null, "fry", "skillet", 2.0, { sfx: "sizzle", every: 0.35, fx: ["steam", 14, 0.25] }],
      [null, "flip", "skillet", 1.0, { oneShot: true, sfx: "sizzle", line: ["Hup!", "And… flip!"] }],
      [null, "fry", "skillet", 1.6, { sfx: "sizzle", every: 0.35, fx: ["steam", 14, 0.25] }],
      [null, "flip", "skillet", 1.0, { oneShot: true, sfx: "sizzle" }],
      ["table", "give", "stack", 1.2, { oneShot: true, sfx: "clink" }],
    ] },
    porridge: { name: "porridge", when: { morning: 3 }, steps: [
      ["hearth", "pour", "bowl", 1.4, { oneShot: true, sfx: "pourOats" }],
      [null, "stir", "spoon", 4.0, { sfx: "bubble", every: 0.6, fx: ["steam", 16, 0.2] }],
      [null, "taste", "spoon", 1.8, { oneShot: true, face: "happy", line: ["Mm, nice and creamy.", "Just right."] }],
    ] },
    bread: { name: "bread", when: { morning: 2, midday: 2, afternoon: 1.5 }, snack: "jam", steps: [
      ["counter", "knead", "dough", 4.2, { sfx: "knead", every: 0.55, fx: ["dust", 10, 0.5] }],
      [null, "pinch", null, 1.4, { oneShot: true, line: ["A nice round loaf…"] }],
      ["stove", "give", "dough", 1.2, { oneShot: true, sfx: "ovenDoor" }],
      [null, "dustHands", null, 1.2, { oneShot: true, fx: ["dust", 16, 0.3] }],
      ["counter", "wipe", "cloth", 3.0, { sfx: "cloth", every: 0.8 }],
      ["stove", "give", "loaf", 1.2, { oneShot: true, sfx: "ovenDoor", fx: ["smell", 20, 0.3], line: ["Ooh, smell that!", "Fresh bread!"] }],
      ["cellar", null, "basket", 0, { what: "jar", chance: 0.6, line: ["A jar of preserves for the bread!", "Strawberry, I think…"] }],
    ] },
    stew: { name: "stew", when: { evening: 4, midday: 1 }, meal: ["leg", "supper"], steps: [
      ["cellar", null, "basket", 0, { what: "potatoes", chance: 0.6, line: ["Taters and carrots from the cellar…", "Down to the cellar I go!"] }],
      ["counter", "chop", "knife", 3.6, { sfx: "chop", every: 0.32, line: ["Carrots, taters…", "Hm-hm-hmm…"] }],
      ["hearth", "give", "knife", 1.0, { oneShot: true, sfx: "splash" }],
      [null, "stir", "spoon", 3.6, { sfx: "bubble", every: 0.6, fx: ["steam", 16, 0.2] }],
      [null, "taste", "spoon", 1.8, { oneShot: true, face: "happy", line: ["Mm!", "Needs a pinch…"] }],
      [null, "pinch", "spoon", 1.4, { oneShot: true, fx: ["crumb", 22, 0.15] }],
    ] },
    chicken: { name: "fried chicken", when: { evening: 2.5, midday: 1 }, meal: ["leg", "supper"], steps: [
      ["counter", "pinch", "leg", 2.6, { fx: ["dust", 10, 0.35], line: ["A good dredge…", "Flour, salt, pepper…"] }],
      ["stove", "fry", "skillet", 3.2, { sfx: "sizzle", every: 0.25, fx: ["steam", 14, 0.18], line: ["Listen to it sizzle!"] }],
      [null, "flip", "skillet", 1.0, { oneShot: true, sfx: "sizzle" }],
      [null, "fry", "skillet", 2.6, { sfx: "sizzle", every: 0.25, fx: ["steam", 14, 0.18] }],
      [null, "flip", "skillet", 1.0, { oneShot: true, sfx: "sizzle", line: ["Golden brown!"] }],
      ["counter", "give", "leg", 1.0, { oneShot: true, sfx: "clink" }],
    ] },
    pie: { name: "pie", when: { midday: 1, afternoon: 1 }, meal: ["pieAll"], steps: [
      ["cellar", null, "basket", 0, { what: "apples", chance: 0.5, line: ["Apples from the barrel…", "Down to the cellar for apples!"] }],
      ["counter", "roll", "rollingPin", 3.4, { sfx: "knead", every: 0.6, fx: ["dust", 10, 0.6], line: ["A pie for supper…"] }],
      [null, "pour", "bowl", 1.4, { oneShot: true, line: ["Fresh apples…"] }],
      [null, "pinch", null, 2.0, { line: ["Crimp, crimp…"] }],
      ["hearth", "give", "pie", 1.2, { oneShot: true, sfx: "ovenDoor" }],
      [null, "dustHands", null, 1.2, { oneShot: true }],
    ] },
    soup: { name: "soup", when: { midday: 3, evening: 1 }, steps: [
      ["hearth", "stir", "spoon", 2.6, { sfx: "bubble", every: 0.6, fx: ["steam", 16, 0.2] }],
      [null, "ladle", "ladle", 1.4, { oneShot: true, sfx: "slosh" }],
      [null, "ladle", "ladle", 1.4, { oneShot: true, sfx: "slosh" }],
      ["table", "give", "bowl", 1.2, { oneShot: true, sfx: "clink", line: ["Soup's on!"] }],
    ] },
    preserves: { name: "preserves", when: { afternoon: 3, midday: 1 }, snack: "jam", steps: [
      ["hearth", "stir", "spoon", 3.2, { sfx: "bubble", every: 0.5, fx: ["steam", 16, 0.2], line: ["Strawberry jam…"] }],
      ["counter", "fill", "jar", 1.6, { oneShot: true, sfx: "slosh" }],
      [null, "fill", "jar", 1.6, { oneShot: true, sfx: "slosh" }],
      [null, "fill", "jar", 1.6, { oneShot: true, sfx: "slosh" }],
      [null, "pinch", "jar", 1.2, { oneShot: true, sfx: "lidPop", line: ["Pop! That's sealed."] }],
    ] },
    cornbread: { name: "cornbread", when: { evening: 2, midday: 1 }, meal: ["supper"], steps: [
      ["counter", "whisk", "mixBowl", 3.0, { sfx: "whisk", every: 0.24 }],
      ["stove", "pour", "skillet", 1.4, { oneShot: true, sfx: "sizzle" }],
      [null, "give", "skillet", 1.0, { oneShot: true, sfx: "ovenDoor" }],
      ["counter", "wash", null, 3.0, { sfx: "dish", every: 0.7 }],
      ["stove", "give", "skillet", 1.0, { oneShot: true, sfx: "ovenDoor", fx: ["smell", 20, 0.3], line: ["Golden!"] }],
    ] },
    cookies: { name: "cookies", when: { afternoon: 2.5, midday: 1 }, snack: "cookies", steps: [
      ["counter", "whisk", "mixBowl", 3.0, { sfx: "whisk", every: 0.24, line: ["Cookies for my boy…"] }],
      [null, "pinch", "tray", 2.4, { fx: ["dust", 12, 0.6] }],
      ["stove", "give", "tray", 1.2, { oneShot: true, sfx: "ovenDoor" }],
      [null, "dustHands", null, 1.2, { oneShot: true }],
      [null, "give", "tray", 1.2, { oneShot: true, sfx: "ovenDoor", fx: ["smell", 20, 0.3], line: ["Mm, warm cookies!"] }],
    ] },
  };

  function install(vil, K) {
    const { L, s, audio, setAct, say, fx, host } = K;
    const mom = vil.npcs.mom, I = L.indoor;
    // the kitchen's places (3D px from the big window's left edge, where the room painters put them)
    const X = { counter: I.counter, hearth: I.hearth, stove: I.counter + 3 * s, table: I.table };
    const FACE = { counter: "S", hearth: "W", stove: "E", table: "S" };
    const D = { counter: I.depth.get(I.counter) ?? 0.95, hearth: I.depth.get(I.hearth) ?? 0.85, stove: 0.97, table: I.depth.get(I.table) ?? 0.95 };
    const log = [];   // the last dishes (bounded)
    const part = () => { const ha = vil.clock?.st?.ha ?? 0; return ha < -45 ? "morning" : ha < 15 ? "midday" : ha < 60 ? "afternoon" : "evening"; };

    // ---- the kitchen's sounds (made up, small, muffled through the wall: quieter the farther Pip is from the window)
    const near = () => { const p = vil.pipPos?.() ?? { x: 0, y: 1e4 }; return clamp(1 - Math.hypot(p.x - L.window.x, (p.y - L.house.front) * 1.3) / (150 * s), 0, 1); };
    const SND = {
      sizzle: (k) => { audio.noise({ dur: 0.45, vol: 0.03 * k, type: "highpass", f0: 3200, q: 0.6 }); for (let i = 0; i < 3; i++) audio.noise({ dur: 0.02, vol: 0.05 * k, type: "bandpass", f0: rnd(2500, 5000), q: 3, delay: rnd(0, 0.4) }); },
      whisk: (k) => audio.noise({ dur: 0.07, vol: 0.04 * k, type: "bandpass", f0: rnd(2600, 3400), f1: 1800, q: 2 }),
      chop: (k) => { audio.noise({ dur: 0.04, vol: 0.08 * k, type: "bandpass", f0: 900, q: 1.5 }); audio.tone({ type: "triangle", f0: 220, f1: 140, dur: 0.06, vol: 0.05 * k, lp: 900 }); },
      bubble: (k) => { for (let i = 0; i < 2; i++) audio.tone({ type: "sine", f0: rnd(180, 320), f1: rnd(420, 620), dur: 0.08, vol: 0.04 * k, delay: rnd(0, 0.25), lp: 1200 }); },
      knead: (k) => audio.noise({ dur: 0.12, vol: 0.05 * k, type: "lowpass", f0: 500, q: 0.8 }),
      pourOats: (k) => audio.noise({ dur: 0.9, vol: 0.035 * k, type: "bandpass", f0: 2200, f1: 1400, q: 1 }),
      splash: (k) => { audio.noise({ dur: 0.3, vol: 0.06 * k, type: "bandpass", f0: 1200, f1: 500, q: 1 }); audio.tone({ type: "sine", f0: 300, f1: 700, dur: 0.1, vol: 0.04 * k, lp: 1200 }); },
      slosh: (k) => audio.noise({ dur: 0.35, vol: 0.05 * k, type: "bandpass", f0: 900, f1: 600, q: 1.2 }),
      lidPop: (k) => audio.tone({ type: "sine", f0: 900, f1: 400, dur: 0.06, vol: 0.07 * k }),
      ovenDoor: (k) => { audio.noise({ dur: 0.08, vol: 0.06 * k, type: "bandpass", f0: 700, q: 2 }); audio.tone({ type: "square", f0: 160, f1: 120, dur: 0.07, vol: 0.03 * k, lp: 700, delay: 0.25 }); },
      clink: (k) => audio.sfx?.("clink", { x: mom.x, y: L.house.front, k: 0.3 * k, lp: 1500 }),
      cloth: (k) => audio.sfx?.("cloth", { x: mom.x, y: L.house.front, k: 0.2 * k, lp: 1500 }),
      dish: (k) => audio.sfx?.(Math.random() < 0.5 ? "clink" : "trickle", { x: mom.x, y: L.house.front, k: 0.22 * k, lp: 1300 }),
    };
    const play = (name) => { const k = 0.25 + 0.75 * near(); if (audio && SND[name]) try { SND[name](k); } catch { /* not unlocked yet */ } };
    // effects in the window (only while she's inside its opening): at her spot, hz px above the floor there
    const inWin = (x) => Math.abs(x - L.window.x) < L.window.w / 2 - 2 * s;
    const zIn = (d, hz) => L.window.z0 + 2 * s - ((1 - d) * 19 - 2 * d) * s + hz * s * (0.55 + 0.4 * (1 - d));
    const fxAt = (type, d, hz) => {
      const x = mom.x + rnd(-2, 2) * s; if (!inWin(x)) return;
      const o = type === "dust" ? { vz: rnd(3, 7) * s, vx: rnd(-6, 6) * s, life: 0.6, s: 0.6 } : type === "steam" ? { vz: 7 * s, life: 0.9 } : type === "smell" ? { vx: rnd(-8, 8) * s, vz: 4 * s, life: 1.4 } : { vz: -6 * s, life: 0.5, c: "#ffffff" };
      fx(type, { x, y: L.house.front + 1, z: zIn(d, hz), ...o });
    };

    // ---- which dish: time of day, what's coming (the director's next meal), never the same twice running
    function choose() {
      const W = {}, p = part(), coming = vil.mealNext?.() ?? null;
      for (const [id, d] of Object.entries(DISHES)) W[id] = (d.when[p] ?? 0.3);
      if (coming) for (const [id, d] of Object.entries(DISHES)) if (d.meal?.includes(coming)) W[id] += 8;
      const last = log.at(-1)?.id; if (last && W[last]) W[last] *= 0.15;
      const e = Object.entries(W), tot = e.reduce((a, [, w]) => a + w, 0); let r = Math.random() * tot;
      for (const [id, w] of e) { r -= w; if (r <= 0) return id; }
      return e[0][0];
    }
    // cook one dish (called from Mom's "cook" chore: C = { go, busy, stop, hum })
    function* cook(C, id = null) {
      id = id && DISHES[id] ? id : choose();
      const dish = DISHES[id];
      log.push({ id, t: vil.t }); if (log.length > 12) log.shift();
      vil.cooked = { id, name: dish.name, t: vil.t };
      if (dish.snack) vil.cookedSnack = dish.snack;            // (her next snack round brings what she baked)
      K.log?.("Mom cooks " + dish.name);
      mom.face = "smile"; mom.dishFood = id === "chicken" ? "leg" : null;
      vil.kitchen.busy = true;   // (the kitchen stovepipe smokes while she cooks: village-core reads it)
      try {
      for (const [where, act, held, dur, o = {}] of dish.steps) {
        if (C.stop()) break;
        if (where === "cellar") { if (V.Cellar && Math.random() < (o.chance ?? 1) && !(yield* cellarTrip(C, o))) break; continue; }
        if (where && !(yield* C.go(X[where], { d: D[where], face: FACE[where] }))) break;
        if (where) mom.dir = FACE[where];
        mom.held = held; setAct(mom, act, o.oneShot ? dur : 0); if (o.face) mom.face = o.face;
        if (o.line) C.hum(o.line, 0.5);
        if (o.sfx && !o.every) play(o.sfx);
        const d = I.dOf(mom.y);
        let ts = 0, tf = 0;
        yield C.busy(dur, (dt) => {
          if (o.every) { ts -= dt; if (ts <= 0) { play(o.sfx); ts = o.every * rnd(0.85, 1.2); } }
          if (o.fx) { tf -= dt; if (tf <= 0) { fxAt(o.fx[0], d, o.fx[1]); tf = o.fx[2] * rnd(0.8, 1.3); } }
        });
        mom.face = "smile";
      }
      } finally { vil.kitchen.busy = false; mom.dishFood = null; }
      mom.held = null; setAct(mom, "stand");
    }
    // ---- down the cellar for something (a recipe step): to the hatch at the back of the hall; there the house walks her
    // down the steps (opening the hatch, lighting the lantern), to the bins / the barrel / the shelves, and back up with
    // her basket (shared/village-cellar.js reads vil.cellarTrip: reach, got, back). Out of sight of Pip, a few seconds.
    const cellarX = L.indoor?.ix ? L.indoor.ix(V.Cellar?.GEO?.hatch?.at?.x ?? 208) : L.house.x0 + (L.house.x1 - L.house.x0) * 128 / 320;   // (the hatch's interior x, through the house's outside ↔ inside mapping)
    function* cellarTrip(C, o = {}) {
      if (!(yield* C.go(cellarX, { d: 0.9, face: "N" }))) return false;
      const H = vil.house, tr = vil.cellarTrip = { what: o.what ?? "jar", t0: vil.t, got: false, back: false, reach: false };
      H.inside.mom = "cellar"; mom.held = "basket"; setAct(mom, "stand");
      if (o.line) C.hum(o.line, 0.6);
      let t = 0;
      try {
        yield (dt) => { t += dt; if (tr.reach && !tr.gave) { tr.gave = true; setAct(mom, "give", 1.2); } return tr.back || (!host.pipInside?.() && t > 9) || t > 45 || C.stop(); };
      } finally { if (H.inside.mom === "cellar") H.inside.mom = null; if (vil.cellarTrip === tr) vil.cellarTrip = null; }
      setAct(mom, "stand");
      return !C.stop();
    }
    vil.kitchen = { DISHES, log, cook, choose, play, cellarTrip,
      fetchNow: (what = "jar") => { if (!mom.inside) return "Mom's not indoors"; mom.pending = null; K.assign(mom, (function* () { mom.safe = true; yield* cellarTrip(vil.kitchen._chore(), { what }); mom.held = null; setAct(mom, "stand"); })(), "life"); return "Mom fetches " + what + " from the cellar"; },
      cookNow: (id) => { if (!mom.inside) return "Mom's not indoors"; mom.pending = null; K.assign(mom, (function* () { mom.safe = true; yield* cook(vil.kitchen._chore(), id); })(), "life"); return "Mom cooks " + (DISHES[id]?.name ?? "something"); } };
    return vil.kitchen;
  }
  V.Kitchen = { install, DISHES };
})(typeof window !== "undefined" ? window : globalThis);
