// Home life indoors (installed by village-core.js: vil.homeLife). GrandPip goes in for a spell now and then (more on a
// wet or cold day, and of an evening) and sits in his armchair by the hearth (seen through the big window) or in his
// own room (his window): he READS (the book from the side table, his spectacles out of his shirt pocket and on with a
// push up the nose, a page turned every few seconds, a chuckle or a "hm", sometimes dozing off over it with the
// spectacles slid down his nose, then off and back in the pocket), plays the BANJO in his armchair (one of his three
// tunes: shared/village-tunes.js; heard muffled through the walls), naps, or just sits and warms his bones.
// Built on GrandPip's real indoor position (L.indoor x along the house, y into it), so it carries straight over to
// the walkable interior later (tools/house-interior.md: his armchair by the hearth, his room).
//
// What the styles draw (both read the same npc state):
//   gp.act  "takeBook" | "setBook" (seated, a reach to the side table; the book is in his hand from k 0.5 / until k 0.5)
//           "specsOn"  (k 0–0.35 hand to his shirt pocket, 0.35–0.7 the spectacles up to his face, 0.7–1 a push up
//                       the nose; gp.specs turns "on" at k 0.7)
//           "specsOff" (k 0–0.3 hand to the spectacles, 0.3–0.65 down to the pocket, 0.65–1 the hand back; gp.specs
//                       is null from k 0.3, in his hand until k 0.65)
//           "specsPush" (a quick finger push up the nose after a doze)
//           "read"     (the open book held up in both hands, head bowed; gp.pageTurn 0..1 while a page turns, else null)
//           "readDoze" (asleep over it: the open book sagging onto his lap, chin down, the spectacles slid down)
//           "banjo" / "pickBanjo" / "setBanjo" / "doze" / "snort" / "sit" / "gaze" / "chuckle" (as on the porch)
//   gp.held "book"     gp.specs  null | "on" | "low" (slid down his nose)     gp.spot "armchair" | "room"
// Testing: vil.debugBanjo(songId, indoors?) · vil.debugRead(where?) · vil.homeLife.stats
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const choose = (W) => { const e = Object.entries(W).filter(([, w]) => w > 0), tot = e.reduce((a, [, w]) => a + w, 0); let r = Math.random() * tot; for (const [k, w] of e) { r -= w; if (r <= 0) return k; } return e[0]?.[0] ?? null; };

  function install(vil, K) {
    const { L, s, audio, setAct, moveIn, goIn, comeOut, gpGetUp, gpToChair, gpPickBanjo, gpSetBanjo, say, sfx, fx, banjo, pendingFor, log, wet, canBanjo, sigh } = K;
    const gp = vil.npcs.grandpip, mom = vil.npcs.mom, H = vil.house, I = L.indoor;
    const stats = { spells: 0, read: 0, banjo: 0, doze: 0, sit: 0, dozeOverBook: 0, pages: 0, tunes: {} };
    // the part of the day (the same split as Mom's chores: the sun's hour angle)
    const part = () => { const ha = vil.clock?.st?.ha ?? 0; return ha < -45 ? "morning" : ha < 15 ? "midday" : ha < 60 ? "afternoon" : "evening"; };
    const cold = () => { const T = vil.weather?.st?.temp; return T != null && T < 45; };
    const stop = () => pendingFor(gp) || Boolean(vil.flags.bed) || Boolean(vil.flags.stopBanjo && gp.act === "banjo");
    // the window he's seen through, and a point on its glass (for his notes, Z's and sounds)
    const win = () => (gp.spot === "room" && L.gpWindow ? L.gpWindow : L.window);
    const atWin = () => { const W = win(); return { x: clamp(gp.x, W.x - W.w / 2 + 4 * s, W.x + W.w / 2 - 4 * s), y: L.house.front + 1, z: W.z1 - 6 * s }; };
    const soft = (name, k = 0.3) => { const p = atWin(); audio?.sfx(name, { x: p.x, y: L.house.front, k, lp: 1300, src: "grandpip" }); };   // (src: heard from where he really is: village-hearing.js)

    // ---- which tune: outdoors mostly the theme (it's the Hoedown's); indoors any of the three, the waltz by the fire of an evening
    let lastTune = null;
    function pickTune(where = "porch") {
      const T = V.Audio?.TUNES ?? { theme: 1 }, ev = part() === "evening";
      const W = where === "porch" ? { theme: 8, waltz: 1, breakdown: 1 } : { theme: 3, waltz: ev ? 4.5 : 2.5, breakdown: ev ? 2.5 : 3 };
      for (const k of Object.keys(W)) if (!T[k]) delete W[k];
      if (lastTune && Object.keys(W).length > 1 && where !== "porch") W[lastTune] *= 0.25;
      return (lastTune = choose(W) ?? "theme");
    }
    // after one of his other tunes (or any tune indoors): Mom's "Yay! Bravo, Pa!" if she's about (the recorded line)
    function bravo() {
      if (vil.house.night || vil.flags.bed || Math.random() > 0.6) return;
      const upstairs = ["upstairs", "candle", "bed", "asleep"].includes(H.inside.mom);
      const near = mom.visible ? Math.hypot(mom.x - gp.x, mom.y - gp.y) < 120 * s : mom.inside && !upstairs;
      if (!near || mom.sceneBy || mom.bubble) return;
      say("mom", "Yay! Bravo, Pa!", "happy", 2.2);
      if (mom.visible && mom.safe && !mom.seated && ["stand", "walk"].includes(mom.act)) { setAct(mom, "clap", 1.6); mom.face = "laugh"; }
    }

    // ---- going in, sitting, coming back out
    function* enter(spot) {
      if (!gp.inside) {
        const carry = banjo.visible || gp.held === "banjo";
        if (gp.seated) yield* gpGetUp();                         // (sets the banjo down by the rocker if he had it)
        if (carry || banjo.visible) { banjo.visible = false; gp.held = "banjo"; } else if (gp.held && gp.held !== "banjo") gp.held = null;
        yield* goIn(gp);
      }
      const x = spot === "room" ? I.gpRoom : I.armchair;
      if (gp.seated && gp.spot === spot && Math.abs(gp.x - x) < 2 * s) return;
      if (gp.seated) { setAct(gp, "getUp", 1.2); yield 1.2; gp.seated = false; }
      yield* moveIn(gp, x);
      if (gp.held === "banjo") { gp.held = null; H.banjoIn = true; soft("tap", 0.25); }   // (leaned against the armchair / his bedpost)
      gp.spot = spot; gp.dir = spot === "room" ? "S" : "SE";
      setAct(gp, "sitDown", 1.4); yield 1.4;
      gp.seated = true; setAct(gp, "sit"); gp.face = "smile";
      if (Math.random() < 0.5) yield* sigh(gp, "smile");
    }
    function* leave() {
      yield* comeOut(gp);
      if (H.banjoIn && !banjo.visible) gp.held = "banjo"; H.banjoIn = false;
      yield* gpToChair();
      if (gp.held === "banjo") yield* gpSetBanjo();
    }
    // whatever was cut short: the book back on the table, the spectacles in his pocket, the indoor tune stopped
    // (at bedtime the book and spectacles stay for windDown: he puts them away properly before he gets up for bed)
    function tidy() {
      gp.pageTurn = null;
      if (!vil.flags.bed) { if (gp.held === "book") gp.held = null; gp.specs = null; }
      if (vil.flags.banjoIn) { vil.flags.banjoIn = false; vil.tune = null; audio?.song.stop(); audio?.song?.setMuffle?.(20000); }
    }

    // bedtime caught him at it (village-core's bedtime, GrandPip already indoors): the spectacles off and pocketed, the
    // book back on the table, the banjo leaned by the chair, a yawn
    function* windDown() {
      gp.pageTurn = null;
      if (gp.act === "readDoze" || gp.act === "doze") { setAct(gp, "snort", 0.8); soft("snort", 0.4); gp.face = "surprised"; yield 1.0; gp.face = "tired"; }
      if (gp.specs) yield* specsOff();
      if (gp.held === "book") { setAct(gp, "setBook", 1.0); yield 0.5; gp.held = null; yield 0.5; }
      if (gp.held === "banjo") { setAct(gp, "setBanjo", 1.0); yield 0.6; gp.held = null; H.banjoIn = true; yield 0.4; }
      gp.specs = null; setAct(gp, "sit");
    }
    // ---- the spectacles
    function* specsOn() { setAct(gp, "specsOn", 1.8); gp.face = "neutral"; yield 0.63; soft("cloth", 0.15); yield 0.63; gp.specs = "on"; yield 0.54; }
    function* specsOff() { setAct(gp, "specsOff", 1.6); yield 0.48; gp.specs = null; yield 0.56; soft("cloth", 0.15); yield 0.56; }

    // ---- reading
    const MUSE = ["Heh heh…", "Hm.", "Well, I'll be…", "Ha! The old rascal.", "Hm-hm.", "Fancy that.", "Hmph. Never.", "Now that's a yarn."];
    function* readFor(dur) {
      setAct(gp, "read"); gp.face = "neutral"; gp.pageTurn = null;
      let t = 0, turnAt = rnd(3, 5.5), museAt = rnd(5, 10), faceT = 0;
      const dozeAt = Math.random() < (part() === "evening" || part() === "midday" ? 0.45 : 0.3) ? rnd(Math.min(10, dur * 0.5), Math.max(11, dur - 4)) : 1e9;
      yield (dt) => {
        t += dt;
        if (gp.pageTurn != null) { gp.pageTurn += dt / 0.7; if (gp.pageTurn >= 1) gp.pageTurn = null; }
        else if (t > turnAt && gp.act === "read") { gp.pageTurn = 0; stats.pages++; soft("cloth", 0.18); turnAt = t + rnd(4, 7); }
        if (faceT > 0) { faceT -= dt; if (faceT <= 0) gp.face = "neutral"; }
        if (t > museAt && gp.pageTurn == null) {
          museAt = t + rnd(8, 15);
          const line = pick(MUSE);
          if (/Heh|Ha!/.test(line)) { gp.face = "happy"; audio?.laugh("grandpip", { ...atWin(), n: 2 }); } else gp.face = /never|Hmph/i.test(line) ? "grumpy" : "curious";
          if (Math.random() < 0.7) say("grandpip", line, gp.face === "happy" ? "happy" : "neutral", 1.6);
          faceT = 1.8;
        }
        return t > dur || t > dozeAt || stop();
      };
      gp.pageTurn = null;
      return t > dozeAt && !stop();
    }
    function* gpRead() {
      stats.read++; log("GrandPip reads" + (gp.spot === "room" ? " in his room" : " by the fire"));
      setAct(gp, "takeBook", 1.2); yield 0.6; gp.held = "book"; soft("cloth", 0.15); yield 0.6;
      if (stop()) return;
      yield* specsOn();
      if (stop()) return;
      let dozed = yield* readFor(rnd(25, 50));
      if (dozed) {
        // nodding off over the book: the spectacles slide down his nose, the book sags into his lap
        stats.dozeOverBook++; log("GrandPip dozes off over his book");
        gp.specs = "low"; setAct(gp, "readDoze"); gp.face = "sleep";
        let d = 0, sn = 1.2; const dd = rnd(10, 18);
        yield (dt) => { d += dt; sn -= dt; if (sn <= 0) { soft("snore", 0.5); sn = 2.6; } if (Math.random() < dt * 0.8) fx("zzz", { ...atWin(), vx: 5 * s, vz: 7 * s, life: 1.6 }); return d > dd || stop(); };
        if (stop()) return;
        setAct(gp, "snort", 0.8); soft("snort", 0.5); gp.face = "surprised";
        say("grandpip", pick(["Hm? Wha— oh.", "Hrmph. Must've dozed…", "…where was I?", "Wasn't sleepin'. Restin' my eyes."]), "surprised", 1.8); yield 1.0;
        gp.face = "neutral"; setAct(gp, "specsPush", 0.6); yield 0.3; gp.specs = "on"; yield 0.3;
        if (Math.random() < 0.55 && !stop()) dozed = yield* readFor(rnd(8, 16));
      }
      if (stop()) return;
      yield* specsOff();
      setAct(gp, "setBook", 1.0); yield 0.5; gp.held = null; soft("tap", 0.15); yield 0.5;
      setAct(gp, "sit"); gp.face = "smile";
    }

    // ---- the banjo by the fire (only in his armchair)
    function* gpBanjoIn(tune) {
      if (!H.banjoIn && gp.held !== "banjo") return yield* gpSit(rnd(6, 10));
      tune = tune ?? pickTune("in");
      gp.songsIn = (gp.songsIn ?? 0) + 1; vil.banjoInAt = [...(vil.banjoInAt ?? []).filter((t) => vil.rt - t < 300), vil.rt];   // (his indoor allowance, not the porch's)
      stats.banjo++; stats.tunes[tune] = (stats.tunes[tune] ?? 0) + 1;
      if (gp.held !== "banjo") yield* gpPickBanjo();
      if (stop()) return;
      const T = V.Audio?.TUNES?.[tune];
      log("GrandPip plays " + (T?.name ?? tune) + " by the fire");
      vil.flags.banjoIn = true; vil.tune = tune; gp.face = "happy"; setAct(gp, "banjo");
      let ended = false; const rt0 = vil.rt;
      songMix(vil.pipPos?.() ?? { x: L.doorPt.x, y: L.doorPt.y + 200 * s });
      audio?.song.start({ tune, onEnd: () => { ended = true; } });
      let nt = 0;
      try {
        yield (dt) => { nt -= dt; if (nt <= 0) { fx("note", { ...atWin(), vz: 10 * s, vx: rnd(-5, 5) * s, life: 1.4, c: pick(["#fff1a8", "#c3b4ff", "#9fdcff", "#ffb0c8"]) }); nt = rnd(0.5, 0.9) * ((T?.bpm ?? 132) > 120 ? 0.7 : 1.3); } return ended || vil.rt - rt0 > (T?.len ?? 20) + 1.5 || stop(); };
      } finally {
        if (!ended) audio?.song.stop();
        vil.flags.banjoIn = false; vil.tune = null; audio?.song?.setMuffle?.(20000);
      }
      if (ended && !stop()) {
        bravo();
        if (Math.random() < 0.5) { setAct(gp, "chuckle", 2.2); gp.face = "happy"; audio?.laugh("grandpip", { ...atWin(), n: 2 }); yield 2.2; }
      }
      // (leaned back against the armchair: not the porch's banjo spot)
      setAct(gp, "setBanjo", 1.0); yield 0.6; gp.held = null; soft("tap", 0.2); yield 0.4; setAct(gp, "sit"); gp.face = "smile";
    }
    // through the walls: quieter and low-passed from outside, by Pip's distance to the house; clear by the open door or
    // the window he's playing behind (called every frame by village-core while he plays indoors)
    function songMix(p) {
      if (!audio?.song) return;
      if (audio.hearing) { audio.song.setGain(1); audio.song.setMuffle?.(20000); return; }   // (village-hearing.js places the banjo: walls, floors, rooms)
      const W = win(), dW = Math.hypot(p.x - W.x, (p.y - L.house.front) * 1.3), dD = Math.hypot(p.x - L.doorPt.x, (p.y - L.doorPt.y) * 1.3) + ((H.door ?? 0) > 0.5 ? 0 : 6 * s);
      const d = Math.min(dW, dD), near = clamp(1 - d / (48 * s), 0, 1), far = clamp(d / (360 * s), 0, 0.85);
      audio.song.setGain(Math.max(0.05, (0.3 + 0.55 * near) * (1 - far)));
      audio.song.setMuffle?.(650 + near * near * 9000);
    }

    // ---- napping, sitting
    function* gpDozeIn() {
      stats.doze++; setAct(gp, "doze"); gp.face = "sleep";
      let d = 0, sn = 1.5; const dd = rnd(12, 22);
      yield (dt) => { d += dt; sn -= dt; if (sn <= 0) { soft("snore", 0.45); sn = 2.6; } if (Math.random() < dt * 0.8) fx("zzz", { ...atWin(), vx: 5 * s, vz: 7 * s, life: 1.6 }); return d > dd || stop(); };
      if (stop()) return;
      setAct(gp, "snort", 0.8); soft("snort", 0.45); gp.face = "surprised"; yield 1.0; gp.face = "neutral"; setAct(gp, "sit");
    }
    function* gpSit(dur) {
      stats.sit++; setAct(gp, "sit"); gp.face = "smile";
      let t = 0, next = rnd(2, 5);
      const IDLE = { gaze: 3.6, chuckle: 2.2 };
      yield (dt) => {
        t += dt; next -= dt;
        if (gp.act === "sit" && next <= 0) { const a = pick(["gaze", "gaze", "chuckle"]); setAct(gp, a, IDLE[a]); gp.face = a === "chuckle" ? "happy" : "smile"; if (a === "chuckle") audio?.laugh("grandpip", { ...atWin(), n: 2 }); next = rnd(6, 12); }
        else if (gp.act !== "sit" && gp.actDur && gp.actT > gp.actDur) { setAct(gp, "sit"); gp.face = "smile"; }
        return t > dur || stop();
      };
      if (gp.act !== "sit") setAct(gp, "sit");
    }

    // ---- the spell
    function weights(spot, last) {
      const p = part(), canPlay = spot === "armchair" && (H.banjoIn || gp.held === "banjo") && canBanjoIn() && !audio?.song.playing;
      const W = spot === "room"
        ? { read: p === "afternoon" || p === "evening" ? 4 : 2, doze: p === "midday" ? 3 : 1.5, sit: 1 }
        : { read: { morning: 1, midday: 1.5, afternoon: 4, evening: 3.5 }[p], banjo: canPlay ? { morning: 0.3, midday: 0.6, afternoon: 1.2, evening: 5 }[p] : 0, doze: p === "midday" ? 2.5 : 1, sit: 1 };
      if (last && W[last]) W[last] *= last === "sit" ? 0.5 : 0.2;
      return W;
    }
    // the banjo by the fire has its own allowance (separate from the porch's two-songs rule, vil.canBanjo): two tunes a
    // spell indoors, at most three in any 5 minutes, so of an evening he really does play by the hearth
    const canBanjoIn = () => (gp.songsIn ?? 0) < 2 && (vil.banjoInAt ?? []).filter((t) => vil.rt - t < 300).length < 3;
    vil.canBanjoIn = canBanjoIn;
    const ACT = { read: gpRead, banjo: gpBanjoIn, doze: gpDozeIn, sit: () => gpSit(rnd(8, 16)) };
    function* gpIndoors(o = {}) {
      stats.spells++; vil.lastIndoors = vil.rt;
      gp.songsIn = 0;
      const spot = o.where ?? (o.first === "banjo" ? "armchair" : Math.random() < 0.3 ? "room" : "armchair");
      log("GrandPip goes in for a spell (" + spot + ")");
      try {
        yield* enter(spot);
        const t0 = vil.rt, dur = o.dur ?? rnd(80, 160);
        let first = o.first ?? null, last = null, tune = o.tune ?? null;
        while (!stop() && (first || vil.rt - t0 < dur)) {
          const k = first ?? choose(weights(gp.spot, last)); first = null; last = k;
          yield* (k === "banjo" ? gpBanjoIn(tune) : ACT[k]()); tune = null;
          if (!stop()) yield* gpSit(rnd(3, 7));
        }
      } finally { tidy(); }
      if (!stop() && !vil.house.night) yield* leave();
    }
    // whether he fancies a spell indoors now (asked each time his porch routine picks what's next)
    function wantIndoors() {
      if (vil.house.night || vil.flags.bed || vil.flags.scene || vil.flags.walk || gp.pending || gp.sceneBy || vil.stage?.name) return false;
      if (vil.rt - (vil.lastIndoors ?? -1e9) < 90) return false;
      const p = part();
      let k = 0.1 + (p === "evening" ? 0.45 : p === "afternoon" ? 0.1 : 0);
      if (wet()) k += 0.4; if (cold()) k += 0.2;
      return Math.random() < Math.min(0.8, k);
    }

    // ---- the old man's tummy (the owner: "every now and then, like every ten minutes or so"): wherever he is, a rumble,
    // a clutch of the belly, a worried "Ooh… that chili…", a funny hurried shuffle into the house and to the washroom
    // (the back of the hall: out of sight), a while later a muffled chain-pull and FLUSH, the door, and out he comes
    // relieved: a long "Ahhhh…", a pat of the belly, then back to what he was doing. A small scene on the stage.
    //   gp.act "tummy" (k 0..1: a hunch, both hands clutching his belly, a wobble) · "hurry" (the quick shuffle, hands
    //   still on his belly; moves like a walk, faster steps) · "relief" (standing tall, eyes shut, a long exhale, a belly pat)
    let tummyNext = 300 + rnd(0, 180);   // (the first one comes 5–8 minutes in; then every 8–12)
    const WASH = () => ({ x: L.door.x + 6 * s, d: 1 });
    function gurgle(k = 1) {
      if (!audio) return; const p = vil.pipPos?.() ?? { x: gp.x, y: gp.y }, d = Math.hypot(p.x - gp.x, (p.y - gp.y) * 1.3), v = clamp(1 - d / (220 * s), 0.15, 1) * (gp.inside ? 0.5 : 1) * k;
      for (let i = 0; i < 4; i++) audio.tone({ type: "sine", f0: rnd(70, 110), f1: rnd(150, 260), dur: rnd(0.12, 0.22), vol: 0.09 * v, delay: i * rnd(0.12, 0.2), lp: 500 });
      audio.noise({ dur: 0.7, vol: 0.03 * v, type: "lowpass", f0: 260, q: 2 });
    }
    // the flush: the chain pulled (a clank), the cistern's whoosh down the pipe, gurgling away, the tank refilling
    function flush() {
      if (!audio) return; const p = vil.pipPos?.() ?? { x: 0, y: 1e4 }, d = Math.hypot(p.x - L.doorPt.x, (p.y - L.doorPt.y) * 1.3), open = (H.door ?? 0) > 0.5;
      const v = clamp(1 - d / (320 * s), 0.12, 1) * (open ? 1 : 0.7), lp = open || d < 40 * s ? 2600 : 900;
      for (let i = 0; i < 3; i++) audio.tone({ type: "square", f0: 1700 + i * 150, dur: 0.035, vol: 0.025 * v, delay: i * 0.07, lp: lp * 2 });
      audio.noise({ dur: 0.12, vol: 0.05 * v, type: "bandpass", f0: Math.min(1400, lp), q: 3, delay: 0.25 });
      audio.noise({ dur: 2.4, vol: 0.14 * v, type: "lowpass", f0: lp, f1: 260, q: 0.7, delay: 0.4, attack: 0.08 });
      audio.noise({ dur: 1.6, vol: 0.06 * v, type: "bandpass", f0: Math.min(1100, lp), f1: 300, q: 1.5, delay: 0.7, attack: 0.1 });
      for (let i = 0; i < 5; i++) audio.tone({ type: "sine", f0: rnd(160, 260), f1: rnd(80, 120), dur: 0.12, vol: 0.05 * v, delay: 1.6 + i * rnd(0.15, 0.3), lp });
      audio.noise({ dur: 2.2, vol: 0.025 * v, type: "bandpass", f0: Math.min(1800, lp), q: 2, delay: 2.8, attack: 0.3 });
    }
    function* tummy() {
      stats.tummy = (stats.tummy ?? 0) + 1; log("GrandPip's tummy rumbles");
      const wasIn = gp.inside, spot = gp.spot, seated = gp.seated;
      tidy(); if (gp.held === "book") gp.held = null; gp.specs = null;
      if (gp.seated && gp.held === "banjo") { /* (it stays in his lap: he sets it down as he gets up) */ }
      gurgle(); gp.face = "sad"; setAct(gp, "tummy", 2.0);
      yield 0.8; say("grandpip", pick(["Ooh… that chili…", "Uh-oh.", "Oh dear… oh my…", "Hoo boy. Not now…", "That second helpin'…"]), "sad", 1.8);
      yield 1.2; gurgle(0.8);
      if (!gp.inside) {
        if (gp.seated) { yield* gpGetUp(); gp.face = "sad"; }
        if (gp.held && gp.held !== "banjo") gp.held = null;
        if (gp.held === "banjo") { gp.held = null; banjo.visible = true; }
        // the hurried shuffle to the front door (his hat stays on: no time)
        yield* K.moveTo(gp, L.doorPt.x, L.doorPt.y, { act: "hurry", speed: gp.speed * 1.9 });
        gp.dir = "N"; H.door = 1; sfx("door", L.doorPt); yield 0.3;
        gp.visible = false; gp.inside = true; gp.x = I.door; gp.y = I.yAt(0.05); gp.seated = false; H.inside.grandpip = null;
        yield 0.2; H.door = 0; sfx("latch", L.doorPt);
      } else if (gp.seated) { setAct(gp, "getUp", 0.9); yield 0.9; gp.seated = false; }
      if (gp.held === "banjo") { gp.held = null; H.banjoIn = true; }
      const W = WASH();
      yield* moveIn(gp, W.x, { d: W.d, speed: gp.speed * 1.9 });
      H.inside.grandpip = "washroom"; gp.face = "neutral"; setAct(gp, "stand");
      // in there a while (nothing to see), then the flush
      yield rnd(20, 40);
      flush(); yield 3.2;
      sfx("latch", { x: W.x, y: L.house.front }); H.inside.grandpip = null;
      gp.face = "happy";
      const relief = function* () {
        setAct(gp, "relief", 3.2);
        say("grandpip", "Ahh.", "happy", 2.2);   // (his recorded "Ahh." line: sounds/voices.json grandpip.ahh)
        yield 3.2; gp.face = "happy";
        yield 0.3; say("grandpip", pick(["Much better.", "Heh. Good as new.", "Mm. Light as a feather.", "Where was I?"]), "happy", 1.8);
        yield 0.6; setAct(gp, "stand");
      };
      if (wasIn) {
        // out of the washroom and back toward his chair (seen through the window), relieved
        yield* moveIn(gp, spot === "room" ? I.gpRoom : I.armchair);
        yield* relief();
        stats.tummyDone = (stats.tummyDone ?? 0) + 1;
        return { back: "in", spot, seated };
      }
      // out of the front door onto the porch, relieved
      yield* moveIn(gp, I.door, { d: 0.05 });
      H.door = 1; sfx("door", L.doorPt); yield 0.3;
      gp.visible = true; gp.inside = false; gp.x = L.doorPt.x; gp.y = L.doorPt.y - 2 * s; gp.dir = "S";
      yield* K.moveTo(gp, L.doorPt.x, L.doorPt.y + 6 * s); H.door = 0; sfx("latch", L.doorPt);
      gp.dir = "S"; yield* relief();
      stats.tummyDone = (stats.tummyDone ?? 0) + 1;
      return { back: "out" };
    }
    const tummyScene = function* () {
      let r = null;
      const ok = yield* K.scene("tummy", ["grandpip"], function* () { r = yield* tummy(); });
      if (!ok) { tummyNext = vil.rt + 20; return; }
      if (r?.back === "in" && !vil.house.night && !vil.flags.bed) yield* gpIndoors({ where: r.spot, dur: rnd(30, 70) });
      else if (r?.back === "out") yield* gpToChair();
    };
    function tick() {
      if (vil.rt < tummyNext) return;
      if (vil.house.night || vil.flags.bed || vil.flags.scene || vil.stage?.name || gp.pending || gp.sceneBy || vil.flags.walk || vil.flags.banjo || vil.flags.banjoIn || (!gp.visible && !gp.inside) || H.inside.grandpip === "asleep") { tummyNext = vil.rt + 15; return; }
      tummyNext = vil.rt + rnd(480, 720);
      gp.pending = tummyScene;
    }

    // ---- testing
    vil.debugTummy = () => { tummyNext = 0; return "GrandPip's tummy is about to rumble"; };
    vil.debugBanjo = (songId = "theme", indoors = false) => {
      gp.songs = 0; vil.banjoAt = []; audio?.song.stop(); vil.flags.stopBanjo = false;
      if (indoors) { if (!banjo.visible && gp.held !== "banjo") H.banjoIn = true; gp.pending = () => gpIndoors({ first: "banjo", tune: songId, where: "armchair", dur: 5 }); return "GrandPip will play " + songId + " indoors"; }
      vil.tuneNext = songId; return vil.trigger?.("banjo") ?? "queued";
    };
    vil.debugRead = (where = "armchair") => { gp.pending = () => gpIndoors({ first: "read", where, dur: 5 }); return "GrandPip will read (" + where + ")"; };
    vil.debugIndoors = (o = {}) => { gp.pending = () => gpIndoors(o); return "GrandPip goes in"; };

    return { gpIndoors, wantIndoors, pickTune, bravo, songMix, tidy, windDown, tick, stats, get tummyIn() { return Math.max(0, tummyNext - vil.rt); } };
  }
  V.HomeLife = { install };
})(typeof window !== "undefined" ? window : globalThis);
