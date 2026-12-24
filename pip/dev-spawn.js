// Spawned characters for testing (the dev console's "spawn <character>"): extra copies of the family and the animals
// (a second Biscuit, more Patches, Soot even while he's off somewhere) with their usual art and a simple life of their
// own: wander about the yard, stop, sit or stand a while, wander again. They never run the family's story or stage
// logic (they aren't in vil.npcs), so no scene is ever disturbed. Both renderers draw them with the family
// (game.extraNpcs). Birds, butterflies and worms go to the real critter systems (a flock lands, a butterfly flits, a worm
// moves into an apple at Pip's feet).
//   const S = Village.DevSpawn.install(game) → game.devSpawn
//   S.spawn(key, n, { variant, keep }) → [spawned] | string (why not) · S.despawn(sid | "all") · S.list() · S.tick(dt)
//   Ids: 6900–6999 (the registry's spawned range), the lowest free one, so they stay few. At most CAP at once.
//   Not saved, unless spawned with keep (then localStorage "pip-dev-extras" brings them back next time).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const CAP = 30, KEY = "pip-dev-extras";
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const FAMILY = new Set(["mom", "grandpip", "biscuit", "patches", "soot"]);
  const ANIMAL = new Set(["biscuit", "patches", "soot"]);
  const IDLE = { mom: ["stand"], grandpip: ["stand"], biscuit: ["stand", "sit", "sit"], patches: ["sit", "loaf", "stand"], soot: ["sit", "loaf", "stand"] };
  const SPEED = { mom: 26, grandpip: 12, biscuit: 30, patches: 20, soot: 22 };
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } } };

  function install(game) {
    const { vil, pc } = game;
    const list = [];             // (the live extras; the renderers read game.extraNpcs)
    game.extraNpcs = list;
    const L = game.L, B = L.bounds;
    // where they may wander: the open yard in front of the house, inside the yard's edges
    const area = { x0: B.x0 + 30, x1: B.x1 - 30, y0: (L.porch?.y1 ?? -100) + 12, y1: B.y1 - 20 };
    const freeId = () => { for (let id = 6900; id <= 6999; id++) if (!list.some((n) => n.sid === id)) return id; return null; };
    const STRIDE = () => vil.STRIDE ?? {};

    function make(key, x, y, keep) {
      const real = vil.npcs[key], sid = freeId(); if (sid == null) return null;
      const n = {
        id: key, key: "x" + sid, sid, extra: true, keep: Boolean(keep), x, y, z: 0, dir: "S", look: "S", act: pick(IDLE[key] ?? ["stand"]), actT: 0, actDur: 0, k: 0, ph: real?.ph ?? 0,
        face: ANIMAL.has(key) ? "neutral" : "smile", held: null, seated: false, visible: true, inside: false, bubble: null, talk: null, mouth: 0, blink: false, blinkT: rnd(1, 4),
        gesture: null, head: real?.head ?? 30, speed: SPEED[key] ?? 20, hat: key === "grandpip" ? real?.hat ?? null : undefined, wag: 0.5, tail: 0.4, perch: false, sortY: null,
        gait: 0, spd: 0, moving: false, gaitKind: null, goal: null, wait: rnd(1, 4),
      };
      if (n.hat === undefined) delete n.hat;
      list.push(n);
      return n;
    }
    // a little life: stand / sit a while, walk somewhere nearby, again
    function tickOne(n, dt) {
      n.ph += dt; n.actT += dt;
      n.blinkT -= dt; if (n.blinkT <= 0) { n.blink = !n.blink; n.blinkT = n.blink ? 0.12 : rnd(2, 5); }
      if (ANIMAL.has(n.id)) { n.wag = 0.5 + 0.5 * Math.sin(n.ph * 6); n.tail = 0.4 + 0.3 * Math.sin(n.ph * 1.3); }
      if (!n.goal) {
        n.wait -= dt;
        if (n.wait <= 0) { const r = 50 + Math.random() * 90, a = Math.random() * Math.PI * 2; n.goal = { x: Math.max(area.x0, Math.min(area.x1, n.x + Math.cos(a) * r)), y: Math.max(area.y0, Math.min(area.y1, n.y + Math.sin(a) * r * 0.6)), t: 12 }; n.act = "walk"; n.actT = 0; }
        n.moving = false; n.spd = 0; n.gaitKind = null;
        return;
      }
      const dx = n.goal.x - n.x, dy = n.goal.y - n.y, d = Math.hypot(dx, dy), step = n.speed * dt;
      n.goal.t -= dt;
      if (d < 2 || n.goal.t <= 0) { n.goal = null; n.act = pick(IDLE[n.id] ?? ["stand"]); n.actT = 0; n.wait = rnd(2, 7); return; }
      const ox = n.x, oy = n.y;
      n.x += dx / d * Math.min(step, d); n.y += dy / d * Math.min(step, d);
      try { vil.collide?.(n, ANIMAL.has(n.id) ? 4 : 5); } catch { /* */ }
      const moved = Math.hypot(n.x - ox, n.y - oy);
      if (moved < step * 0.2) n.goal.t = Math.min(n.goal.t, 0.4);   // (stuck on a wall: give up and pick somewhere else soon)
      n.dir = n.look = vil.dirOf?.(dx, dy) ?? V.dirOf?.(dx, dy) ?? (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : dy > 0 ? "S" : "N");
      const st = (STRIDE()[n.id] ?? STRIDE().cat ?? { walk: 14 }).walk ?? 14;
      n.gait = (n.gait + moved / st) % 1; n.spd = moved / Math.max(1e-3, dt); n.moving = true; n.gaitKind = "walk";
    }
    const S = {
      CAP, list: () => list,
      spawn(key, count = 1, { variant = null, keep = false, x = null, y = null } = {}) {
        count = Math.max(1, Math.min(CAP, count | 0 || 1));
        const v = V.Props ?? null; void v;
        const fx = x ?? pc.x, fy = y ?? pc.y;
        if (key === "bird") {
          if (!vil.spawnFlock) return "birds can't be spawned in this build";
          const before = vil.critters.length; let k = 0;
          while (vil.critters.filter((c) => c.kind === "bird").length < 24 && k < Math.ceil(count / 2)) { vil.spawnFlock(Math.min(4, count)); k++; }
          return `a flock of ${vil.critters.length - before} bird(s) is on its way` + (variant ? " (their kind is up to them)" : "");
        }
        if (key === "butterfly" || key === "firefly") {
          let k = 0;
          for (; k < count && vil.critters.length < 60; k++) {
            if (key === "butterfly") vil.critters.push({ kind: "butterfly", x: fx + rnd(-30, 30), y: fy + rnd(-10, 10), z: rnd(8, 18), tx: fx, ty: fy, ph: rnd(0, 6), col: pick(["#ffd84a", "#ffffff", "#ff9ecb", "#9fd8ff"]), col2: "#5a3a2a", life: 60, t: 0 });
            else vil.critters.push({ kind: "firefly", x: fx + rnd(-40, 40), y: fy + rnd(-20, 20), z: rnd(6, 30), ph: rnd(0, 6), sp: rnd(0.6, 1.2), vx: 0, vy: 0, t: 0, life: 60 });
          }
          return `${k} ${key}${k === 1 ? "" : key === "butterfly" ? "s" : "s"} (they flutter off in a minute)`;
        }
        if (key === "worm") {
          const W = game.worms; if (!W?.homeIn) return "worms can't be spawned in this build";
          let k = 0;
          for (; k < Math.min(count, 4); k++) { const o = game.world.add({ kind: "apple", x: fx + 14 + k * 12, y: fy + 8 }); W.homeIn(o); }
          return `${k} apple(s) at Pip's feet, each with a worm moving in`;
        }
        if (!FAMILY.has(key)) return `${key} can't be spawned (not a character the game can draw yet)`;
        const out = [];
        for (let i = 0; i < count; i++) {
          if (list.length >= CAP) break;
          const a = (i / Math.max(1, count)) * Math.PI * 2, r = count > 1 ? 24 + 6 * i : 26;
          const n = make(key, Math.max(area.x0, Math.min(area.x1, fx + Math.cos(a) * r)), Math.max(area.y0, Math.min(area.y1, fy + 14 + Math.sin(a) * r * 0.5)), keep);
          if (n) out.push(n);
        }
        if (keep) S.save();
        return out.length ? out : `no room: at most ${CAP} spawned characters (despawn some)`;
      },
      despawn(what = "all") {
        let n = 0;
        for (let i = list.length - 1; i >= 0; i--) if (what === "all" || list[i].sid === Number(what) || list[i].id === what) { list.splice(i, 1); n++; }
        S.save(); return n;
      },
      save() { const k = list.filter((n) => n.keep).map((n) => ({ key: n.id, x: Math.round(n.x), y: Math.round(n.y) })); store.set(KEY, k.length ? k : null); },
      tick(dt) { if (dt > 0) for (const n of list) tickOne(n, Math.min(dt, 0.1)); },
    };
    // (the kept ones, back from last time)
    for (const k of store.get(KEY, []) ?? []) if (FAMILY.has(k?.key)) make(k.key, +k.x || 0, +k.y || 0, true);
    return (game.devSpawn = S);
  }
  V.DevSpawn = { install, CAP };
})(typeof window !== "undefined" ? window : globalThis);
