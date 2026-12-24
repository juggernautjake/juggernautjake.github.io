// Pip's Homestead: ATTENTION (Oct 2026). Owner: "I should pretty much be able to interrupt whatever she is doing at any
// time to talk to her … She needs to stay in front of my character and give him her attention until the interaction is
// complete. This is the same for the grandpip."
//   Whenever Pip is next to Mom or GrandPip (outdoors), E is always there: Mom (her talk + knitting basket), GrandPip (a
// word, or the gift in Pip's hand: gifts.js). Interacting PAUSES their own job in place: npc.attention = { by: "pip", t0 }
//   - standing / walking: their job generator is frozen exactly where it is (village-core tickJob asks A.hold(n)); a walk
//     stops (moveTo's step waits too, whoever drives it), they turn to face Pip and stay put
//   - seated (knitting, rocking, the banjo…): they carry on with it (the job keeps ticking, only walking off waits) and
//     smile at him
//   - when it's over (the panel closed, the gift scene done, Pip walked off ~40 px, or a long safety cap) the job resumes
//     right where it was: a door-bound walk carries on to the door
//   The stage: an attention pause never cancels a scene. Scenes don't claim someone being attended (canTake), and the
// director's story beats wait for it (A.holdsStage(), at most 60 s).
//   Only the true cutscenes block it (vil.attnBlock(): the bedroom cutscene, the letter, the sword moment; the storm),
// and bedtime/morning (the stage at prio 3) and night: then "In a moment, sweetie!" and the ask is QUEUED (a marker over
// their head, A.marks()) and fires by itself once they're free (an ask to talk lapses after a minute; a gift waits until
// it's given).
//   Indoors (daytime): Pip calls at the door ("Call Mom" / "Call GrandPip"): they come out through the door, walk up to
// him, give him their attention, then go back in and carry on with what they were doing inside.
//   Village.Attention.install(vil, internals) → vil.attn { can(n), start(n, o), summon(n, o), request(n, o), end(n),
//   hold(n), tick(dt), holdsStage(), marks(), queued, prompts(out), press(q) }
//   o: { script: () => generator (a scripted interaction: the job is frozen while it runs), hold: () => bool (keep the
//   attention while true, e.g. a panel open), linger (s after hold ends), say: [who, text], mark: "🎁", valid: () => bool
//   (a queued ask still wanted?), persist (a queued ask that never lapses), onStart(n), onEnd(n) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const MOVING = new Set(["walk", "trot", "run", "tiptoe", "grumbleWalk", "chase", "sniffWalk", "stalk"]);

  function install(vil, K) {
    const { host, L, s, NPCS, stage, setAct, dirOf, say, moveTo, comeOut, goIn } = K;
    const npc = (id) => vil.npcs[id];
    const PEOPLE = ["mom", "grandpip"];
    const near = (a, b, r) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3) < r;
    const night = () => Boolean(vil.house.night || vil.flags.bed);
    // a true cutscene, or bedtime / morning holding the stage
    const hardBlock = () => Boolean(vil.attnBlock?.() || vil.flags.scene === "storm" || vil.flags.scene === "morning" || (stage.name && stage.prio >= 3));
    const A = { queued: new Map() };

    // "ok": right now (in place if out, summoned if indoors) · "wait": a moment (queued) · "no": not at all (night)
    A.can = (n) => {
      if (!n || n.id !== "mom" && n.id !== "grandpip") return "no";
      if (vil.house.night) return "wait";
      if (hardBlock() || vil.flags.bed) return "wait";
      if (n.attention?.script) return "wait";
      if (n.inside || !n.visible) {
        if (n.interrupt || n.jobName === "interrupt" || (n.sceneBy && stage.prio >= 2) || n.attention) return "wait";
        return "ok";
      }
      return "ok";
    };

    // ---- start (in place): pause their job, face Pip
    A.start = (n, o = {}) => {
      const p = host.pip(), a0 = n.attention;
      const a = a0 ?? { by: "pip", t0: vil.t, rt0: vil.rt, saved: { act: n.act, actDur: n.actDur, face: n.face }, far: 0, stood: false, age: 0 };
      a.indoor = Boolean(o.indoor);   // (inside the cottage, Pip and them both: shared/village-house.js)
      a.hold = o.hold ?? null; a.linger = o.linger ?? 1.2; a.onEnd = o.onEnd ?? a.onEnd ?? null; a.age = 0; a.far = 0;
      if (o.script) { a.script = o.script(a); a.wait = null; }
      n.attention = a;
      A.queued.delete(n.id);
      if (!n.seated) n.dir = dirOf(p.x - n.x, p.y - n.y);
      if (o.say) say(n.id, o.say, "happy", 1.8);
      o.onStart?.(n, a);
      return a;
    };
    // ---- indoors: out through the door, up to Pip, the attention, then back in (their indoor job carries on after)
    A.summon = (n, o = {}) => {
      if (n.interrupt) return false;
      n.interrupt = (function* () {
        n.attention = null;
        yield 0.5;
        yield* comeOut(n);
        const p = host.pip(), dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy) || 1;
        // (to an arm's length in front of him, from where she is: Pip's own spot never, nor right up against him)
        if (d > 26 * s) yield* moveTo(n, p.x + dx / d * 22 * s, p.y + dy / d * 14 * s, { speed: Math.max(n.speed, 16 * s) });
        A.start(n, { hold: o.hold ?? ((a) => a.age < 12), linger: 0.6, ...o, say: o.arrive ?? o.say });
        yield () => !n.attention;
        if (!vil.house.night && !vil.flags.bed) { yield 0.6; yield* goIn(n); }
      })();
      return true;
    };
    // ---- ask: now (in place / summoned), or queued with a marker and a "just a moment"
    A.request = (n, o = {}) => {
      const c = A.can(n);
      if (c === "ok") {
        if (n.visible && !n.inside) { A.start(n, o); return "now"; }
        if (o.call) host.pipSay?.(o.call, "happy");
        A.summon(n, o); return "coming";
      }
      if (c === "wait") {
        if (o.call) host.pipSay?.(o.call, "happy");
        if (!vil.house.night) say(n.id, n.id === "mom" ? pick(["In a moment, sweetie!", "Just a moment, sweetie!", "Coming, sweetie — one moment!"]) : pick(["Hold your horses, sprout.", "In a minute, sprout.", "Hm? In a moment."]), "happy", 1.8);
        A.queued.set(n.id, { o, t0: vil.rt, mark: o.mark ?? "💬" });
        return "queued";
      }
      return "no";
    };
    A.end = (n) => {
      const a = n.attention; if (!a) return;
      n.attention = null;
      if (a.scripted) { setAct(n, a.saved.act, a.saved.actDur); n.face = a.saved.face; }
      else if (a.stood && n.act === "stand") setAct(n, a.saved.act, a.saved.actDur);
      try { a.onEnd?.(n); } catch (e) { console.warn(e); }
    };
    // tickJob: freeze their job? (standing / walking, or a scripted interaction; seated ones carry on)
    A.hold = (n) => { const a = n.attention; return Boolean(a && (a.script || !n.seated)); };
    // the director's story beats wait for them (bounded)
    A.holdsStage = () => PEOPLE.some((id) => { const a = npc(id)?.attention; return a && vil.rt - a.rt0 < 60; });

    function run(n, a, dt) {
      try {
        for (let g = 0; g < 20; g++) {
          if (a.wait != null) { if (typeof a.wait === "number") { a.wait -= dt; if (a.wait > 0) return; } else if (!a.wait(dt)) return; a.wait = null; dt = 0; }
          const r = a.script.next();
          if (r.done) { a.script = null; a.hold = null; a.linger = 0.4; return; }
          if (r.value == null) return;
          a.wait = r.value;
        }
      } catch (e) { console.warn(e); a.script = null; a.hold = null; a.linger = 0; }
    }

    A.tick = (dt) => {
      const p = host.pip();
      for (const id of PEOPLE) {
        const n = npc(id), a = n?.attention; if (!a) continue;
        a.age += dt;
        // gone indoors somehow, night, bedtime taking them: let go (a scripted moment finishes first)
        if (!a.script && ((!a.indoor && (!n.visible || n.inside)) || (a.indoor && !host.pipInside?.()) || night() || (stage.name && stage.prio >= 3) || vil.rt - a.rt0 > 300)) { A.end(n); continue; }
        if (a.script) { a.scripted = true; run(n, a, dt); }
        if (!n.seated) {
          if (!a.indoor) n.dir = dirOf(p.x - n.x, p.y - n.y);
          if (!a.script && MOVING.has(n.act)) { setAct(n, "stand"); a.stood = true; }
        } else if (!a.script && n.face !== "sleep") n.face = n.face === "grumpy" ? "grumpy" : "smile";
        if (a.script) continue;
        // walked off: let go
        if (!(a.indoor ? host.nearIn?.(n, 70) : near(p, n, 44 * s))) { if ((a.far += dt) > 0.5) { A.end(n); continue; } } else a.far = 0;
        if (a.hold && a.hold(a)) continue;
        if ((a.linger -= dt) <= 0) A.end(n);
      }
      // the queue: fire as soon as they're free
      for (const [id, q] of A.queued) {
        const n = npc(id);
        if (!n || (q.o.valid && !q.o.valid()) || (!q.o.persist && vil.rt - q.t0 > 60)) { A.queued.delete(id); continue; }
        if (A.can(n) !== "ok" || n.attention) continue;
        if (n.visible && !n.inside) { if (near(p, n, 40 * s) && !p.busy && !vil.attnBlock?.()) { A.queued.delete(id); A.start(n, q.o); } }
        else if (!p.busy && !host.pipInside?.() && !vil.attnBlock?.()) { A.queued.delete(id); A.summon(n, { ...q.o, arrive: q.o.arrive ?? (id === "mom" ? "Now then, sweetie, what is it?" : "All right, sprout. What is it?") }); }
      }
    };
    // a little marker over whoever has an ask waiting (or at the door, if they're inside)
    A.marks = () => {
      const out = [];
      for (const [id, q] of A.queued) {
        const n = npc(id); if (!n) continue;
        const inn = !n.visible || n.inside;
        out.push({ id: "attn-" + id, text: q.mark, x: inn ? L.doorPt.x : n.x, y: inn ? L.house.front : n.y, z: inn ? L.window.z1 + 10 * s : n.z + (n.seated ? n.head * 0.85 : n.head) + 16 * s });
      }
      return out;
    };

    // ---- what the family says when Pip just wants a word
    const wake = function* (n) {
      if (!["doze", "snort", "nap"].includes(n.act) && n.face !== "sleep") return;
      setAct(n, "startle", 1.2); n.face = "surprised"; say(n.id, pick(["Hm?! Wha—", "Wha—?! Who's there?!", "Hrmph?!"]), "surprised", 1.4); yield 1.3;
      setAct(n, n.seated ? "sit" : "stand"); n.face = "grumpy"; say(n.id, pick(["Oh. It's you, sprout.", "Can't an old man rest his eyes…", "Hrmph. Sprout."]), "grumpy", 1.8); yield 1.6;
      n.face = "smile"; if (n.attention) n.attention.saved.act = n.seated ? "sit" : "stand";
    };
    A.wake = wake;
    A.gpChat = (a) => gpChat(a);   // (the house's E indoors: shared/village-house.js)
    A.setBanjo = K.gpSetBanjo;   // (GrandPip sets the banjo down against the rocker)
    function* gpChat(a) {
      const n = npc("grandpip");
      yield* wake(n);
      n.face = "smile"; setAct(n, n.seated ? "sit" : "talk", 2.2);
      say("grandpip", pick(["Hm? Well, hello there, sprout.", "Fine day for sittin', ain't it?", "You keepin' out of trouble?", "Heh. When I was your age…", "Mind your mother, now.", "Look at that sky, sprout. Finest kind."]), "happy", 2.4);
      yield 2.4;
      host.pipSay?.(pick(["Hi, GrandPip!", "Yep!", "Love you, GrandPip!", "Tell me a story sometime!"]), "happy");
      yield 1.6;
      if (Math.random() < 0.5) { setAct(n, n.seated ? "sit" : "chuckle", 1.6); say("grandpip", pick(["Heh heh.", "Hrmph. Good.", "Off with you, then."]), "happy", 1.4); yield 1.4; }
      n.face = "smile";
    }
    // ---- the prompts: always there next to them; at the door when they're inside
    A.prompts = (out, p) => {
      if (p.busy || vil.attnBlock?.() || vil.flags.scene === "storm") return;   // (a true cutscene: nothing to press)
      const mom = npc("mom"), gp = npc("grandpip"), offer = vil.arrow?.();
      if (host.askMom && mom.visible && !mom.inside && !offer && near(p, mom, 26 * s) && !mom.attention?.script) out.push({ id: "askMom", key: "E", label: "Talk to Mom", x: mom.x, y: mom.y, z: 50 * s, act: "attn:mom" });
      if (gp.visible && !gp.inside && near(p, gp, 24 * s) && !gp.attention?.script) out.push({ id: "talkGp", key: "E", label: "Talk to GrandPip", x: gp.x, y: gp.y, z: 46 * s, act: "attn:gp" });
      // at the door: call whoever's in (not at night: they're asleep)
      if (!vil.house.night && !vil.flags.bed && near(p, L.doorPt, 34 * s)) {
        const want = vil.giftFor?.("grandpip");
        const who = want && (gp.inside || !gp.visible) ? gp : (mom.inside || !mom.visible) ? mom : (gp.inside || !gp.visible) ? gp : null;
        if (who && !A.queued.has(who.id)) out.push({ id: "callIn", key: "E", label: who === mom ? "Call Mom" : "Call GrandPip", x: L.doorPt.x, y: L.doorPt.y, z: 40 * s, act: who === mom ? "call:mom" : "call:gp" });
      }
      // nearest first among the E's (Mom or GrandPip vs. Biscuit and the cats at their feet); an offer of food stays first
      const idx = [], es = [];
      out.forEach((q, i) => { if (q.key === "E" && q.id !== "offer") { idx.push(i); es.push(q); } });
      // (the family by a good step: Biscuit and the cats are forever underfoot, and E there was a pat instead of a word)
      const dist = (q) => Math.hypot(q.x - p.x, q.y - p.y) - (/^(askMom|talkGp|callIn)$/.test(q.id) ? 20 * s : 0);
      es.sort((a, b) => dist(a) - dist(b));
      idx.forEach((i, k) => { out[i] = es[k]; });
    };
    A.press = (q) => {
      const mom = npc("mom"), gp = npc("grandpip");
      if (q.act === "attn:mom") {
        // (her basket opens as she turns to him: now, or when she's come out / is free a moment later)
        A.request(mom, { hold: () => Boolean(host.knitOpen?.()), linger: 1.2, say: pick(["Yes, sweetie?", "What is it, sweetie?", "Hi, sweetie! Need something?"]), onStart: () => { if (!host.knitOpen?.()) host.askMom(); } });
        return true;
      }
      if (q.act === "attn:gp") { A.request(gp, { script: gpChat }); return true; }
      if (q.act === "call:mom") { A.request(mom, { call: pick(["Mom! Can you come out?", "Mooom!", "Mom! Come here, please!"]), arrive: pick(["Yes, sweetie? Here I am!", "What is it, sweetie?"]) }); return true; }
      if (q.act === "call:gp") {
        if (vil.giftFor?.("grandpip")) { vil.giftCall?.(); return true; }
        A.request(gp, { call: pick(["GrandPip! Come outside!", "GrandPiiip!"]), arrive: "Hrmph. What is it, sprout?" }); return true;
      }
      return false;
    };
    return A;
  }
  V.Attention = { install };
})(typeof window !== "undefined" ? window : globalThis);
