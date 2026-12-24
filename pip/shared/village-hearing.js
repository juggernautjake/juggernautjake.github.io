// Where we hear things from (the owner: "think about the sound design from the perspective of where we are in relation
// to the noises"). Every sound source knows where it is: OUTDOORS (the yard, x/y) or INDOORS (a floor, a room, a spot on
// that floor); Pip is the listener (outdoors, or inside on a floor in a room). village-audio.js asks hear(x, y, o) at the
// moment a sound plays (one-shots, the chirpy voices) or a few times a second while it lasts (the recorded voices, the
// banjo), and this file sets the beds' mix (setSpace) a few times a second. Nothing is scheduled per frame: every level
// goes through village-audio's ramp(), which only touches an AudioParam when its target really changes.
//
//   same space, by distance (as before; indoors measured on the floor's own map)
//   same floor, another room     −6 dB (an open doorway between) … −10 dB, a little dull (3.2 / 1.7 kHz)
//   another floor                −18 dB, muffled (600 Hz); feet and creaks come through the ceiling as soft thuds
//   outdoors ↔ indoors           the walls: dull (650 Hz) and quiet. Small soft sounds (the dog panting, shaking, lapping,
//                                chewing, steps, bird hops, rustles: SOFT, and every "detail") don't come through at all;
//                                loud ones (thunder, a bark or a howl, the banjo, Mom calling) come through muffled
//                                (−9 … −18 dB); the rest barely (−24 … −30 dB). Near an open door or a window: louder, brighter.
//   beds (setSpace): inside, the wind, rain and crickets drop ~23 dB and go dull; the rain becomes a soft patter on the
//   roof and windows (louder upstairs, under the roof); the hearth's crackle by how near the fire Pip is; a grandfather
//   clock ticking in the front hall. The banjo: wherever GrandPip is playing it (porch or fireside) vs where Pip is.
//
//   Village.Hearing.install(game) → { hear(x, y, o), heardBy(src, db, o), tick(dt), listener(), locate(x, y, src), log, state() }
//   (heardBy, creator C40.3: the other way round, someone hearing Pip: hiding from Mom, shared/village-acts.js)
//   (o: { name, tier, src (npc id), out (outdoor ambience: no place), kind: "voice" | "song", loud })
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dB = (d) => Math.pow(10, d / 20);
  // small, soft sounds that never make it through a wall (the dog above all: the owner doesn't want to hear him panting
  // or shaking from inside); every "detail" tier sound counts as soft too
  const SOFT = new Set(["pant", "dogShake", "dogScratch", "scritch", "lick", "petLap", "petMunch", "gnaw", "sniff", "flop", "tailThump", "kibble",
    "crunch", "chomp", "bigChomp", "nom", "gulp", "chew", "whine", "yip", "birdHop", "flutter", "leaves", "bushRustle", "stepWood", "stepGrass", "step",
    "caneTap", "cane", "dig", "squish", "wormSqueak", "wormRasp", "wormYoink", "purr", "trill", "catLand", "catJump", "cloth", "knit", "swish", "chairCreak",
    "creak", "creakBack", "pipeSuck", "puff", "match", "crumbs", "tap", "pat", "snore", "sigh", "sighGp", "sighMom", "lantern", "blow", "trickle", "steam"]);
  // loud enough to carry through a wall, muffled
  const LOUD = { thunder: dB(-9), arf: dB(-18), howl: dB(-16), rooster: dB(-18), door: dB(-20), catfight: dB(-20), whack: dB(-22), treeShake: dB(-22), owl: dB(-22), gust: dB(-20), bell: dB(-16) };
  const STEPS = new Set(["stepWood", "stepGrass", "step", "creak", "creakBack", "chairCreak", "thump", "tap", "caneTap", "cane", "flop"]);

  function install(game) {
    const { vil, pc } = game, house = game.house, audio = game.audio, L = vil?.L, I = L?.indoor;
    if (!audio?.setHearing || !house || !L || !I) return null;
    const host = game.host ?? {};
    const F = house.FLOORS, OX = house.OX, OYS = house.OYS, W = F[0].W ?? 320, GROUND = F[0], SPLIT = V.House?.SPLIT ?? 112;
    const roomAt = (f, x, y) => house.roomAt(f, x, y)?.id ?? null;
    // which rooms open into each other (a door, or a gap in the wall): probed from the plan (doors) and its openings
    const links = new Set(), link = (f, a, b) => { if (a && b && a !== b) { links.add(f + ":" + a + "|" + b); links.add(f + ":" + b + "|" + a); } };
    F.forEach((Fl, f) => {
      for (const d of Fl.doors ?? []) { const y = (d.y0 + d.y1) / 2; link(f, roomAt(f, d.x - 6, y), roomAt(f, d.x + 6, y)); }
      // (the doorways — gaps in the walls — name the two rooms they join: the plan's own data, as the map editor will)
      for (const d of Fl.doorways ?? []) link(f, d.a, d.b);
    });
    const linked = (f, a, b) => links.has(f + ":" + a + "|" + b);
    // (the house's own outside ↔ inside mapping: village-house.js toIx / toWx)
    const toIx = house.toIx ?? ((wx) => clamp((wx - L.house.x0) * W / (L.house.x1 - L.house.x0), 6, W - 6));
    const toWx = house.toWx ?? ((ix) => L.house.x0 + ix * (L.house.x1 - L.house.x0) / W);
    // an indoor spot (floor, x, y on that floor's map) as a point in the yard (for a listener outdoors): behind the front wall
    const yardOf = (f, ix, iy) => ({ x: toWx(ix), y: f === 0 && iy >= SPLIT ? I.yAt(1 - (iy - SPLIT) / (GROUND.D - SPLIT)) : I.yAt(1) - 2 });
    const UP = new Set(["upstairs", "candle", "bed"]);
    const npcFloor = (n) => (vil.house?.inside?.[n.id] === "cellar" ? 2 : UP.has(vil.house?.inside?.[n.id]) || (n.id === "mom" && vil.house?.inside?.mom === "asleep") ? 1 : 0);

    // ---- the listener: Pip
    function listener() {
      if (house.inside) { const q = house.pipIn(), f = house.floor; const y = yardOf(f, q.x, q.y); return { inside: true, floor: f, x: q.x, y: q.y, room: roomAt(f, q.x, q.y), wx: y.x, wy: y.y }; }
      return { inside: false, x: pc.x, y: pc.y, wx: pc.x, wy: pc.y };
    }
    // ---- a source: { inside, floor, x, y (on that floor), room, wx, wy (in the yard) }
    function indoorSrc(f, x, y) { const w = yardOf(f, x, y); return { inside: true, floor: f, x, y, room: roomAt(f, x, y), wx: w.x, wy: w.y }; }
    function fromNpc(n) {
      const fo = house.followers?.[n.id];
      if (fo && house.inside && !fo.hide) return indoorSrc(fo.floor, fo.x, fo.y);
      const f = npcFloor(n), ix = toIx(n.x), iy = f === 0 ? SPLIT + 4 + (1 - I.dOf(n.y)) * (GROUND.D - SPLIT - 12) : 60;
      return { ...indoorSrc(f, ix, iy), wx: n.x, wy: Math.min(n.y, L.house.front - 1) };
    }
    function locate(x, y, src = null) {
      if (src) { const n = vil.npcs?.[src]; if (n?.inside) return fromNpc(n); }
      if (x == null) return null;
      if (x > OX - 300) { const f = OYS[2] != null && y >= OYS[2] - 60 ? 2 : y >= OYS[1] - 60 ? 1 : 0; return indoorSrc(f, x - OX, y - OYS[f]); }   // (the interior's own map; floor 2: the cellar)
      if (x >= L.house.x0 && x <= L.house.x1 && y < L.house.front - 0.5 && y > L.house.back - 2) {
        for (const id of ["mom", "grandpip", "patches"]) { const n = vil.npcs?.[id]; if (n?.inside && Math.abs(n.x - x) < 4 && Math.abs(n.y - y) < 40) return fromNpc(n); }
        return { ...indoorSrc(0, toIx(x), SPLIT + 4 + (1 - I.dOf(y)) * (GROUND.D - SPLIT - 12)), wx: x, wy: y };
      }
      return { inside: false, x, y, wx: x, wy: y };
    }
    // how open the walls are right there (0 … 1): Pip by the open door or a window
    function opening(Ls, S) {
      const doorOpen = (vil.house?.door ?? 0) > 0.5;
      if (Ls.inside) {
        if (Ls.floor !== 0) { const Fu = F[1], pw = (Fu.ghosts ?? []).find((g) => g.n === "win_pip"); return pw ? Math.max(0, 1 - Math.hypot(Ls.x - pw.x, Ls.y - Fu.D) / 40) * 0.3 : 0; }   // (his bedroom window)
        const D = GROUND.D, fd = GROUND.frontDoor?.x ?? 130.5;
        const dDoor = Math.max(0, 1 - Math.hypot(Ls.x - fd, Ls.y - D) / 50) * (doorOpen ? 1 : 0.45);
        let dWin = 0; for (const g of GROUND.ghosts ?? []) dWin = Math.max(dWin, Math.max(0, 1 - Math.hypot(Ls.x - g.x, Ls.y - D) / 40) * 0.5);
        return Math.max(dDoor, dWin);
      }
      const front = L.house.front, P = L.doorPt;
      const dDoor = P ? Math.max(0, 1 - Math.hypot(Ls.x - P.x, (Ls.y - P.y) * 1.3) / 45) * (doorOpen ? 1 : 0.45) : 0;
      let dWin = 0;
      for (const Wn of S?.floor === 1 ? [L.upWindow] : [L.window, L.gpWindow]) if (Wn) dWin = Math.max(dWin, Math.max(0, 1 - Math.hypot(Ls.x - Wn.x, (Ls.y - front) * 1.3) / 40) * (S?.floor === 1 ? 0.3 : 0.6));
      return Math.max(dDoor, dWin);
    }
    const fallD = (d) => Math.max(0.15, 1 - d / 320);
    const log = [];
    const note = (o, r) => { if (!o.name && !o.kind) return; const z = log[log.length - 1]; if (z && z.name === (o.name ?? o.kind) && z.path === r.path && Math.abs(z.k - r.k) < 1e-3) return; log.push({ name: o.name ?? o.kind, who: o.who, path: r.path, k: +r.k.toFixed(4), occ: +r.occ.toFixed(4), lp: Math.round(r.lp), wet: +r.wet.toFixed(3), d: Math.round(r.d) }); if (log.length > 40) log.shift(); };

    // ---- the heart of it
    function hear(x, y, o = {}) {
      const Ls = listener();
      if (x == null && !o.out && !o.src) { const r = { k: 1, occ: 1, lp: 0, wet: Ls.inside ? 0.06 : 0, d: 0, dx: 0, drop: Ls.inside, path: "self" }; return r; }
      const S = o.out ? { inside: false, x: Ls.wx, y: Ls.wy + 30, wx: Ls.wx, wy: Ls.wy + 30, ambient: true } : locate(x, y, o.src);
      if (!S) return null;
      const name = V.Sfx?.hearAs?.(o.name ?? "") ?? o.name ?? "", tier = o.tier ?? "middle", voice = o.kind === "voice", song = o.kind === "song";   // (creator C72: step.<surface> hears as a step)
      let d, dx, occ = 1, lp = 0, wet = 0, path;
      if (!S.inside && !Ls.inside) {                                   // both in the yard
        dx = S.wx - Ls.wx; d = S.ambient ? 0 : Math.hypot(dx, (S.wy - Ls.wy) * 1.3); path = "out";
      } else if (S.inside && Ls.inside && S.floor === Ls.floor) {      // the same floor
        dx = S.x - Ls.x; d = Math.hypot(dx, (S.y - Ls.y) * 1.3);
        if (S.room === Ls.room) { path = "room"; wet = S.floor === 2 ? 0.16 : 0.07; }   // (the cellar echoes)
        else if (linked(S.floor, S.room, Ls.room)) { path = "nextRoom"; occ = dB(-6); lp = 3200; wet = 0.12; }
        else { path = "farRoom"; occ = dB(-10); lp = 1700; wet = 0.12; }
      } else if (S.inside && Ls.inside) {                              // up or down a floor
        dx = S.x - Ls.x; d = Math.hypot(dx, S.y - Ls.y) * 0.8; path = "floor"; wet = 0.08;
        if (STEPS.has(name)) { occ = dB(-14); lp = 320; }             // (feet and creaks: soft thuds through the ceiling)
        else if (voice) { occ = o.loud ? dB(-15) : dB(-22); lp = 600; }
        else if (song) { occ = dB(-18); lp = 600; }
        else if (tier === "detail" || SOFT.has(name)) occ = 0;
        else { occ = tier === "front" ? dB(-18) : dB(-22); lp = 600; }
        if (Math.abs(S.floor - Ls.floor) >= 2 || (S.floor === 2 || Ls.floor === 2) && (S.floor === 1 || Ls.floor === 1)) { occ *= dB(-9); lp = Math.min(lp || 400, 380); }   // (the cellar and upstairs: two floors apart)
        else if (S.floor === 2 || Ls.floor === 2) { occ *= dB(-3); lp = Math.min(lp || 500, 500); }                                         // (through the hall floor over the cellar)
      } else {                                                         // through the outside walls (either way round)
        dx = S.wx - Ls.wx; d = S.ambient ? 0 : Math.hypot(dx, (S.wy - Ls.wy) * 1.3); path = Ls.inside ? "outToIn" : "inToOut";
        const op = opening(Ls, S);
        if (voice) occ = o.loud ? dB(-17) : dB(-27);
        else if (song) occ = dB(-17);
        else if (LOUD[name] != null) occ = LOUD[name];
        else if (SOFT.has(name) || tier === "detail") occ = 0;
        else occ = tier === "front" ? dB(-24) : dB(-30);
        if (SOFT.has(name) && op > 0.5 && !/^(pant|dogShake|dogScratch|lick|petLap|petMunch|gnaw|sniff|kibble|scritch)$/.test(name)) occ = dB(-30) * op;   // (right at an open door: a little; never the dog's)
        else if (occ > 0) occ *= 1 + 1.6 * op;                         // (an open door or a window: up to +8 dB)
        if ((Ls.inside && Ls.floor === 1) || (S.inside && S.floor === 1)) occ *= dB(-3);
        if ((Ls.inside && Ls.floor === 2) || (S.inside && S.floor === 2)) { occ *= name === "thunder" ? dB(-4) : dB(-12); }   // (the cellar: under the earth; thunder still rumbles through)
        lp = 650 + 1000 * op; wet = Ls.inside ? 0.05 : 0;
      }
      const k = (S.ambient ? 1 : fallD(d)) * occ;
      const r = { k, occ, lp, wet, d, dx, drop: Ls.inside && S.inside, path };
      note(o, r);
      return r;
    }

    // ---- a few times a second: the beds, the banjo, the room tone (the clock), feet overhead
    let acc = 0, nextTick = 0, tickTock = 0;
    const stepT = {};
    // (the grandfather clock and the hearth: where the plan stands them)
    const at = (id, dy) => { const it = house.itemById?.(0, id); return it ? { x: it.x, y: it.y + dy } : null; };
    const CLOCK = at("clock", -4) ?? { x: 166, y: 130 };
    const HEARTH = at("hearth", -12) ?? { x: 215, y: SPLIT + 8 };
    function tick(dt) {
      acc += dt; if (acc < 0.2) return; const step = acc; acc = 0;
      const Ls = listener();
      // the beds
      if (!Ls.inside) audio.setSpace({ outG: 1, outLp: 20000, roof: 0, fire: null, fireLp: 2600 });
      else {
        const op = opening(Ls), up = Ls.floor === 1;
        let fire = 0.03, fireLp = 500;
        if (!up) {
          const hr = roomAt(0, HEARTH.x, HEARTH.y), dd = Math.hypot(Ls.x - HEARTH.x, (Ls.y - HEARTH.y) * 1.3), near = clamp(1 - dd / 170, 0.12, 1);
          if (Ls.room === hr) { fire = 0.9 * near + 0.1; fireLp = 20000; } else if (linked(0, Ls.room, hr)) { fire = 0.35 * near; fireLp = 2400; } else { fire = 0.12; fireLp = 1200; }
        }
        if (Ls.floor === 2) audio.setSpace({ outG: dB(-36), outLp: 280, roof: 0.05, fire: 0.02, fireLp: 300 });   // (the cellar: the world far off overhead)
        else audio.setSpace({ outG: (up ? dB(-21) : dB(-23)) * (1 + 1.6 * op), outLp: 600 + 900 * op, roof: up ? 0.85 : 0.5, fire, fireLp });
      }
      // the banjo: wherever GrandPip plays it (porch or fireside) vs Pip; the music box, the whistle, the theme: everywhere
      const S0 = audio.song;
      if (S0?.playing && S0.setSpace) {
        if (S0.box || S0.whistle || S0.phono || vil.flags?.theme) S0.setSpace(1, 20000);
        else if (vil.flags?.banjoIn) { const gp = vil.npcs?.grandpip; const h = hear(gp?.x ?? L.window.x, gp?.y ?? I.y, { kind: "song", src: "grandpip" }); S0.setSpace(h.k * 1.15, h.lp); }
        else { const at = L.chair ?? L.porch; const h = hear(at.x, at.y, { kind: "song" }); S0.setSpace(h.occ, h.lp); }   // (the porch: core sets the distance)
      } else S0?.setSpace?.(1, 20000);
      if (!Ls.inside) return;
      // the grandfather clock in the front hall: tick … tock, once a second (scheduled a moment ahead, never per frame)
      const raw = audio.raw?.(), c = raw?.ctx;
      if (c && Ls.floor === 0 && !game.muted && !audio.focused && !house.clockStopped) {   // (stopped or broken: no tick)   // (not while a cutscene has the stage: raw() is its bus then)
        if (nextTick < c.currentTime) nextTick = c.currentTime + 0.05;
        const h = hear(OX + CLOCK.x, OYS[0] + CLOCK.y, { name: "clockTick", tier: "detail" });
        const v = 0.016 * h.k * (h.path === "room" ? 1 : h.path === "nextRoom" ? 0.8 : 0.5);
        while (nextTick < c.currentTime + 0.3) {
          if (v > 0.0015) { const tk = (tickTock++ & 1) === 0; audio.tone({ type: "triangle", f0: tk ? 2350 : 1900, f1: tk ? 2100 : 1700, dur: 0.03, vol: v, delay: nextTick - c.currentTime, lp: h.lp > 0 ? h.lp : 5200, bus: raw.amb, attack: 0.002 }); }
          nextTick += 1.0;
        }
      }
      // footsteps overhead / below: the family walking about on the other floor (soft thuds)
      for (const id of ["mom", "grandpip"]) {
        const f = house.followers?.[id]; if (!f || f.hide || f.floor === Ls.floor || !(f.moving || f.climb)) { stepT[id] = 0; continue; }
        stepT[id] = (stepT[id] ?? 0) - step;
        if (stepT[id] <= 0) { stepT[id] = id === "grandpip" ? 0.6 : 0.42; audio.sfx("stepWood", { x: OX + f.x, y: OYS[f.floor] + f.y, k: id === "grandpip" ? 1.2 : 1 }); }
      }
    }

    // ---- the other way round (creator C40.3, hiding from Mom): does SOMEONE hear PIP? The walls, rooms and floors muffle
    // both ways alike, so it's the same path from them to him (src: an npc id indoors, or a point { x, y } in the world);
    // then the scales' rule for the distance (Village.Scales.dbAt: −6 dB a doubling past 32 px) and their ears (o.hearing,
    // normal −22 dB). → { heard, at (dB at their ears), path, d } | null (they're not anywhere to hear from)
    function heardBy(src, db, o = {}) {
      const q = { name: o.name ?? "stepWood", tier: o.tier ?? "middle" };
      const r = typeof src === "string" ? hear(null, null, { ...q, src }) : src ? hear(src.x, src.y, q) : null;
      if (!r || r.path === "self") return null;
      const occDb = r.occ > 0 ? 20 * Math.log10(r.occ) : -Infinity, base = +db + occDb;
      const at = V.Scales?.dbAt ? V.Scales.dbAt(base, r.d) : base - (r.d > 32 ? 6 * Math.log2(r.d / 32) : 0);
      return { heard: at >= (o.hearing ?? -22), at: Math.round(at * 10) / 10, path: r.path, d: Math.round(r.d) };
    }
    const api = { hear, heardBy, tick, listener, locate, log, links: () => [...links], state: () => ({ listener: listener(), beds: audio.bedState?.(), space: audio.space?.() }) };
    audio.setHearing(api);
    return api;
  }
  V.Hearing = { install, SOFT, LOUD };
})(typeof window !== "undefined" ? window : globalThis);
