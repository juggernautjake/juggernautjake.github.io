// The sealed letter and the storm (tools/treasure-spec.md, part D). The letter from the relic chest opens on screen:
// old parchment, the purple wax seal broken, the words in a hurried hand. Pip reads it aloud line by line (each line
// lights up as he reads it): in Dayspring in his own real voice (game.voice.speakLine, Pip's TTS), here with his
// chirpy voice and speech bubbles. As he reads, the homestead darkens step by step (a story weather: the sky bruises
// grey-violet, heavy clouds roll in, the music fades away, the birds go quiet and leave, the animals look up); on "The
// Hollow King is stirring" LIGHTNING strikes (the flash and a bolt, both styles, from shared state) with a big thunder
// clap, then the wind rises (trees and grass sway hard, leaves blow), a little rain comes. Mom bursts out on the porch
// calling Pip in (and keeps calling; in the night the thunder wakes her), GrandPip goes in, Biscuit to his dog house,
// Patches to the lantern corner. Pip says a little storm doesn't scare him and tries the sword on the dummy: about three
// whacks in, "Oof — it's HEAVY… but it feels AMAZING!"; a few more and the dummy breaks ("Wow!"), the lightning strikes
// again and startles him, and a little scared he decides maybe he does need some rest after all. Mom comes down off the
// porch to meet him, arms out, and they walk in together; the scene dims into the bedroom cutscene (cutscene.js), and
// after it (or Esc, or a reload part-way) comes the next morning outside: puddles, a broken tree, the holes he dug full
// of rain and reflecting him (aftermath.js); GrandPip fixes the dummy later that day. (Going in at the door himself, or
// the storm going on too long, leads the same way.) Once per save (localStorage "pip-village-story": { letterRead,
// morning, broken }).
//   game.story = Village.Letter.install(game)        (it installs game.after = Village.Aftermath too, and ticks it)
//   story.readLetter()   (the letter item's use)   story.debugRead({ speed, voice })   (the scene without the treasure)
//   story.debugStrike() · story.debugBreak() · story.debugMorningAfter() · story.afterBedroom() (cutscene.js calls it)
//   story.storm          the shared state both styles read (also vil.clock.st.storm and vil.weather.st.storm):
//                        { phase, gloom, k, clouds, rain, wind, fog, flash, bolt { x, age, seed }, roll, line }
//   story.isOpen · story.onKey(e) · story.tick(dt) · story.prompts() · story.press(key) · story.state()
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-story";
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // the letter, line by line. html: as written on the paper; say: how Pip reads it (the pauses in the punctuation);
  // gloom: how dark the world is by this line; pause: the breath after it; gulp: a gulp before it; strike: the lightning
  // clip: his pre-rendered reading of the line (tools/gen-voices.mjs: Liam, directed line by line: breathless and excited
  // at the start, wonder at the names, gravity on the fate of the world, hushed on the warnings, whispered and ominous at
  // the end); rateK: × his boy's pitch (a touch slower and lower as it darkens); dark: the page's darker treatment (a
  // low-pass and a dark hall reverb, shared/village-voices.js / Dayspring's playVoice) for the ominous last lines
  // (the owner, Oct 2026: shorter, no Hollow King: just find the wizard, tell no one, the fate of the world rests on it
  //  (the lightning comes on that line); and read a bit quicker)
  const LINES = [
    { html: "To whoever finds this chest —", say: "To whoever finds this chest…", gloom: 0.1, pause: 0.35, clip: "pip.letter_0" },
    { html: "Take the pendant and this sword, and find the wizard <b>Orrin Vael</b>, far to the north.", say: "Take the pendant and this sword, and find the wizard Orrin Vael, far to the north.", gloom: 0.3, pause: 0.4, clip: "pip.letter_b1", rateK: 1.04 },
    { html: "Tell no one.", say: "Tell no one.", gloom: 0.5, pause: 0.45, cls: "low", clip: "pip.letter_b2", rateK: 1.02, dark: 0.25 },
    { html: "<u>The fate of the whole world rests on your success.</u>", say: "The fate of the whole world… rests on your success.", gloom: 0.85, pause: 1.1, strike: true, cls: "dread", clip: "pip.letter_b3", rateK: 1, dark: 0.6 },
    { html: "— S.", say: "Signed… S.", gloom: 0.9, pause: 0.35, cls: "sign", clip: "pip.letter_9", rateK: 1, dark: 0.5 },
  ];
  const plain = (h) => h.replace(/<[^>]+>/g, "");
  const QUEST = "Take the Emberheart Pendant and Dawnbringer to Orrin Vael in Highmere.";
  const STORM_LEN = 150;          // seconds of the storm itself (Pip free to roam and try the sword)
  const RAIN_LEN = 80;            // then a plain rain (after he goes in, or the storm passes), then it clears away
  const MOM_CALLS = ["Pip! Inside, now, sweetie!", "Pip! Come in, it's not safe out there!", "Pip! Hear that thunder? In you come!", "Pip! Pip, come inside! A storm's rolling in!"];
  // Pip answering her (he's thirteen, he has a brand new sword, and it's only a little storm)
  const PIP_TOUGH = ["It's just a little storm, Mom!", "I'm not scared of some thunder!", "I just wanna try my new sword on the dummy first!", "Five more minutes!", "Almost done, Mom! Just a few more swings!", "A real hero isn't scared of rain!"];
  const BREAK_PTS = 7;            // sword hits on one dummy in the storm before it breaks (the enchanted 3rd hit counts 2)
  const HEAVY_AT = 3;             // the sword hit on which Pip finds out how heavy (and how awesome) Dawnbringer is
  const FIX_AT = 600;             // seconds into the morning after: GrandPip fixes the broken dummy (later that day)
  // (creator C27: the Scenes workspace's tuning of this hand-made scene: handmade.tune in assets/cutscenes/hm_letter.json
  // and hm_morning.json, read through Village.SceneLegacy.tuned. Nothing set (the default): every number and line above
  // is used just as it is)
  const TN = (k, d, scene = "letter") => V.SceneLegacy?.tuned?.(scene, k, d) ?? d;
  const TUNABLE = { letter: { pauses: LINES.map((l) => l.pause), strikeLine: LINES.findIndex((l) => l.strike), stormLen: STORM_LEN, rainLen: RAIN_LEN, momCalls: MOM_CALLS, pipTough: PIP_TOUGH, breakPts: BREAK_PTS, heavyAt: HEAVY_AT }, morning: { fixAt: FIX_AT } };

  function install(game) {
    const vil = game.vil, pc = game.pc, L = vil.L, s = L.s ?? 1, K = vil.kit, au = game.audio;
    const saved = store.get(KEY, {}) ?? {};
    // the shared storm state: both styles read it through the sky and the weather
    const S = { phase: "idle", gloom: 0, k: 0, clouds: 0.4, rain: 0, wind: 0.2, fog: 0.04, rate: 0.7, flash: 0, bolt: null, roll: 0, line: -1, label: "Thunderstorm" };
    const T = { gloom: 0, k: 0, clouds: 0.4, rain: 0, wind: 0.2, hush: 0 };   // where each is heading
    let hush = 0, hushSent = -1, phaseT = 0, nextCall = 0, nextRumble = 0, leafT = 0, lit = false, active = false;
    const story = { storm: S, isOpen: false, get saved() { return { ...saved }; } };
    // the morning after the storm: puddles, a broken tree, the holes full of rain, the reflections (aftermath.js)
    const after = V.Aftermath?.install(game) ?? null; game.after = after;
    const attach = (on) => { vil.clock.st.storm = on ? S : null; if (vil.weather) vil.weather.st.storm = on ? S : null; active = on; };

    // ---- little coroutines (yield n: wait n seconds; yield fn: wait until fn(dt) is true), ticked with the game
    const jobs = [];
    function run(gen, tag) { jobs.push({ gen, wait: null, tag }); if (jobs.length > 10) { const j = jobs.shift(); try { j.gen.return?.(); } catch { /* */ } } }
    function stopJobs(tag) { for (let i = jobs.length - 1; i >= 0; i--) if (!tag || jobs[i].tag === tag) { try { jobs[i].gen.return?.(); } catch { /* */ } jobs.splice(i, 1); } }
    function tickJobs(dt) {
      for (let i = jobs.length - 1; i >= 0; i--) {
        const j = jobs[i];
        if (j.wait != null) { if (typeof j.wait === "number") { j.wait -= dt; if (j.wait > 0) continue; } else if (!j.wait(dt)) continue; j.wait = null; }
        let r; try { r = j.gen.next(); } catch (e) { console.warn("pip letter:", e); r = { done: true }; }
        if (r.done) { const k = jobs.indexOf(j); if (k >= 0) jobs.splice(k, 1); continue; }
        if (r.value != null) j.wait = r.value;
      }
    }

    // ---- the letter on screen (one DOM, made once, reused)
    let ui = null;
    function css() {
      if (document.getElementById("pip-letter-css")) return;
      const st = document.createElement("style"); st.id = "pip-letter-css";
      st.textContent = `
.lt-wrap{position:absolute;inset:0;z-index:9;pointer-events:auto;display:flex;align-items:center;justify-content:flex-start;padding:2% 3%;box-sizing:border-box;background:radial-gradient(ellipse at 28% 50%,rgba(10,6,16,.55),rgba(10,6,16,.18) 55%,rgba(10,6,16,0) 75%);opacity:0;transition:opacity .45s;cursor:pointer}
.lt-wrap.on{opacity:1}.lt-wrap[hidden]{display:none}
.lt-paper{position:relative;width:min(41%,400px);max-height:94%;overflow:auto;scrollbar-width:none;box-sizing:border-box;padding:2.4em 1.7em 1.4em;transform:rotate(-1.2deg) translateY(10px);transition:transform .5s,filter 1.2s;color:#3a2716;font:var(--lt-fs,16px)/1.45 "Segoe Print","Bradley Hand","Lucida Handwriting","Comic Sans MS",cursive;
  background:radial-gradient(circle at 82% 14%,rgba(150,96,40,.16),transparent 22%),radial-gradient(circle at 12% 78%,rgba(140,90,40,.14),transparent 26%),radial-gradient(ellipse at 50% 40%,#f4e6c2,#ead6a4 62%,#d9bd84);
  border-radius:3px 6px 4px 7px;box-shadow:inset 0 0 28px rgba(120,76,30,.45),inset 0 0 3px rgba(90,56,20,.6),0 10px 26px rgba(0,0,0,.55);filter:brightness(var(--lt-b,1)) sepia(var(--lt-sep,0))}
.lt-wrap.on .lt-paper{transform:rotate(-1.2deg) translateY(0)}
.lt-paper::-webkit-scrollbar{display:none}
.lt-paper:before{content:"";position:absolute;inset:6px;border:1px solid rgba(110,70,30,.18);border-radius:2px;pointer-events:none}
.lt-x{position:absolute;right:6px;top:4px;border:0;background:none;color:#6a4a2a;font:700 16px system-ui,sans-serif;cursor:pointer;padding:4px 7px;border-radius:6px}.lt-x:hover{background:rgba(110,70,30,.15)}
.lt-seal{position:absolute;left:50%;top:-2px;width:46px;height:40px;margin-left:-23px;pointer-events:none}
.lt-seal i{position:absolute;top:4px;width:22px;height:34px;background:radial-gradient(circle at 70% 40%,#a46ad8,#6a2c9c 55%,#47186e);box-shadow:0 2px 3px rgba(0,0,0,.35),inset 0 0 4px rgba(255,220,255,.25);transition:transform .45s cubic-bezier(.3,1.6,.5,1)}
.lt-seal i:first-child{left:2px;border-radius:22px 3px 4px 22px}.lt-seal i:last-child{right:2px;border-radius:3px 22px 22px 6px}
.lt-seal b{position:absolute;left:50%;top:12px;margin-left:-6px;color:rgba(255,230,255,.55);font:700 15px Georgia,serif;transition:opacity .3s}
.lt-wrap.broken .lt-seal i:first-child{transform:translate(-7px,3px) rotate(-16deg)}.lt-wrap.broken .lt-seal i:last-child{transform:translate(8px,5px) rotate(19deg)}.lt-wrap.broken .lt-seal b{opacity:0}
.lt-l{margin:0 0 .5em;padding:.05em .35em;border-radius:4px;opacity:.82;transition:opacity .5s,background-color .5s,text-shadow .5s,color .5s}
.lt-l b{font-weight:700;color:#2a1608}.lt-l u{text-decoration-color:rgba(120,40,20,.55)}.lt-l em{font-style:normal;font-weight:700;letter-spacing:.02em}
.lt-l.read{opacity:.6}
.lt-l.now{opacity:1;color:#1c0f06;background-color:rgba(255,212,120,.38);text-shadow:0 0 5px rgba(255,214,140,.9)}
.lt-l.big.now{font-weight:700}.lt-l.dread.now{color:#3a0c0c;background-color:rgba(160,120,200,.28)}
.lt-l.sign{text-align:right;margin-top:.8em;font-size:1.15em}
.lt-hint{margin-top:.9em;text-align:center;font:600 11px system-ui,sans-serif;color:rgba(80,52,24,.6)}
.lt-wrap.narrow{align-items:flex-end;justify-content:center;padding:2%}.lt-wrap.narrow .lt-paper{width:94%;max-height:62%}
.lt-fade{position:absolute;inset:0;z-index:9;background:#07050c;opacity:0;transition:opacity .7s;display:flex;align-items:center;justify-content:center;pointer-events:none}
.lt-fade.on{opacity:1;pointer-events:auto}.lt-fade[hidden]{display:none}
.lt-fade p{color:#f1e2bd;font:clamp(14px,2.2vw,22px)/1.4 "Segoe Print","Bradley Hand","Comic Sans MS",cursive;text-align:center;max-width:80%;margin:0}
.inv-quest{margin:2px 0 8px;padding:6px 8px 6px 28px;position:relative;border-radius:6px;background:linear-gradient(#efe0b8,#e0c890);color:#3a2716;font:12px/1.35 "Segoe Print","Comic Sans MS",cursive;box-shadow:inset 0 0 8px rgba(120,76,30,.35)}
.inv-quest:before{content:"📜";position:absolute;left:7px;top:5px;font-size:14px}.inv-quest b{font-family:system-ui,sans-serif;font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#7a3a9a}.inv-quest[hidden]{display:none}`;
      document.head.appendChild(st);
    }
    function build() {
      if (ui) return ui;
      css();
      const wrap = document.createElement("div"); wrap.className = "lt-wrap"; wrap.hidden = true;
      wrap.innerHTML = `<div class="lt-paper" role="dialog" aria-label="The sealed letter"><button type="button" class="lt-x" aria-label="Close">✕</button><div class="lt-seal" aria-hidden="true"><i></i><i></i><b>S</b></div><div class="lt-body">${LINES.map((l, i) => `<p class="lt-l ${l.cls ?? ""}" data-i="${i}">${l.html}</p>`).join("")}</div><div class="lt-hint">Esc or click to close</div></div>`;
      wrap.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); close(); });
      const fade = document.createElement("div"); fade.className = "lt-fade"; fade.hidden = true; fade.innerHTML = "<p></p>";
      fade.addEventListener("pointerdown", (e) => { if (S.asleep) { e.preventDefault(); e.stopPropagation(); wake(); } });
      game.overlay.appendChild(wrap); game.overlay.appendChild(fade);
      ui = { wrap, fade, paper: wrap.querySelector(".lt-paper"), lines: [...wrap.querySelectorAll(".lt-l")], b: -1 };
      return ui;
    }
    function open(mode) {
      const u = build();
      const w = game.overlay.clientWidth || 800;
      u.wrap.classList.toggle("narrow", w < 600);
      u.paper.style.setProperty("--lt-fs", Math.round(Math.max(11, Math.min(17, w < 600 ? w / 34 : w / 60))) + "px");
      u.wrap.classList.toggle("broken", mode === "again");
      u.lines.forEach((e) => { e.classList.remove("now"); e.classList.toggle("read", false); });
      u.paper.scrollTop = 0; u.wrap.hidden = false; void u.wrap.offsetWidth; u.wrap.classList.add("on");
      story.isOpen = true; game.inv?.close?.();
      au?.sfx("cloth", { x: pc.x, y: pc.y, k: 0.8 });
    }
    function highlight(i) {
      if (!ui) return;
      ui.lines.forEach((e, k) => { e.classList.toggle("now", k === i); e.classList.toggle("read", k < i); });
      const e = ui.lines[i]; if (e) { const p = ui.paper, top = e.offsetTop - p.clientHeight * 0.35; if (Math.abs(p.scrollTop - top) > 4) p.scrollTop = Math.max(0, top); }
    }
    function close() {
      if (!story.isOpen || S.goingIn) return;
      story.isOpen = false;
      if (ui) { ui.wrap.classList.remove("on"); setTimeout(() => { if (!story.isOpen && ui) ui.wrap.hidden = true; }, 460); }
      // closing during the reading skips it: the voice stops, the storm still comes
      if (reading) { reading = false; stopJobs("read"); try { game.voice?.stop?.(); au?.clips?.stopLine?.(); } catch { /* */ } if (S.phase === "reading") run(skipToStrike(), "read"); }
    }
    story.onKey = (e) => {
      if (e.type !== "keydown") return;
      if (S.asleep) { if (!e.repeat) { e.preventDefault(); wake(); } return; }
      if (["Escape", "Enter", "Space", "KeyE", "KeyX", "KeyI"].includes(e.code)) { e.preventDefault(); close(); }
    };

    // ---- Pip's voice: his real one in Dayspring (each line's audio to the end), else chirps + bubbles, phrase by phrase
    const voiceOn = () => opts.voice !== false && typeof game.voice?.speakLine === "function";
    function* speak(text, mood = "neutral", bubble = false, clip = null) {
      const cl = clip?.clip && au?.clips?.has?.(clip.clip) ? clip : null;
      if (cl && opts.voice !== false) {
        // his pre-rendered reading: in Dayspring through his own voice chain (its voice level, his mouth), here through
        // the game's voice bus (shared/village-voices.js)
        let done = null, t = 0;
        const fx = { rateK: cl.rateK ?? 1, dark: cl.dark ?? 0 };
        const p = voiceOn() ? game.voice.speakLine(text, mood, { bubble, clip: au.clips.url(cl.clip), ...fx }) : au.clips.line(cl.clip, { ...fx, onLevel: (v) => { pc.voiceLevel = v; } });
        Promise.resolve(p).then((ok) => { done = ok ? 1 : -1; }, () => { done = -1; });
        yield (dt) => (t += dt) > 30 || done != null;
        if (done === 1) return;
      } else if (voiceOn()) {
        let done = null, t = 0;
        Promise.resolve(game.voice.speakLine(text, mood, { bubble })).then((ok) => { done = ok ? 1 : -1; }, () => { done = -1; });
        yield (dt) => (t += dt) > 30 || done != null;
        if (done === 1) return;
      }
      const parts = text.match(/[^,.;!?…]+[,.;!?…]*/g)?.map((p) => p.trim()).filter(Boolean) ?? [text];
      for (const p of parts) { pc.say(p, mood); yield Math.max(0.8, 0.45 + p.length * 0.058) / opts.speed; }
    }
    const prefetch = (i) => { const l = LINES[i] ?? (i === LINES.length ? END : null); if (!l) return; try { if (l.clip && au?.clips?.has?.(l.clip)) { if (voiceOn()) game.voice.prefetch?.(l.say, { clip: au.clips.url(l.clip) }); else au.clips.prefetch(l.clip); } else if (voiceOn()) game.voice.prefetch?.(l.say ?? plain(l.html)); } catch { /* */ } };
    // the last words, after the letter: stunned and hushed (the reading ends ominous, not cheerful)
    const END = { say: "The fate of… the whole world…?", clip: "pip.letter_end", rateK: 1, dark: 0.35 };

    // ---- the reading
    let reading = false, opts = { speed: 1, voice: true };
    function* read() {
      reading = true;
      yield 0.6 / opts.speed;
      ui?.wrap.classList.add("broken"); au?.sfx("crack", { x: pc.x, y: pc.y, k: 0.35 });
      yield 0.5 / opts.speed;
      prefetch(0); prefetch(1);
      for (let i = 0; i < LINES.length; i++) {
        const l = LINES[i];
        S.line = i; highlight(i); T.gloom = l.gloom; T.clouds = 0.35 + 0.65 * l.gloom; T.hush = Math.min(1, l.gloom * 1.6);
        if (l.gloom > 0.3 && !S.looked) { S.looked = true; lookUp(); }
        if (l.gloom > 0.4 && !S.birdsGone) { S.birdsGone = true; birdsLeave(); }
        prefetch(i + 1); prefetch(i + 2);
        if (l.gulp) { yield 0.5 / opts.speed; au?.sfx("gulp", { x: pc.x, y: pc.y, k: 0.9 }); pc.setMood?.("sad", 3); yield 1.0 / opts.speed; }
        yield* speak(l.say ?? plain(l.html), l.mood ?? (l.gloom > 0.6 ? "sad" : "neutral"), false, l);
        if (i === TN("strikeLine", TUNABLE.letter.strikeLine)) strike();
        yield (TN("pauses", TUNABLE.letter.pauses)[i] ?? l.pause) / opts.speed;
      }
      reading = false;
      S.line = -1; highlight(-1);
      pc.setMood?.("sad", 4);
      yield* speak(END.say, "sad", false, END);
      yield 1.2 / opts.speed;
      close();
    }
    // closed early: the dark gathers quickly and the lightning comes anyway
    function* skipToStrike() {
      T.gloom = Math.max(T.gloom, 0.8); T.clouds = 1; T.hush = 1;
      if (!S.birdsGone) { S.birdsGone = true; birdsLeave(); }
      yield 2.6;
      if (S.phase === "reading") strike();
    }

    // ---- the lightning, the thunder, the storm
    function strike() {
      if (S.phase !== "reading") return;
      S.phase = "storm"; phaseT = 0;
      S.flash = 1; S.bolt = { x: rnd(0.32, 0.68), age: 0, seed: 1 + Math.floor(Math.random() * 1e6) };
      T.gloom = 0.95; T.clouds = 1; T.wind = 1; T.hush = 1; S.rate = 1.1;
      setTimeout(() => au?.thunder?.(1, 1), 140);
      game.renderer?.fx("shake", { k: 2.2 });
      saved.letterRead = true; saved.at = Date.now(); store.set(KEY, saved); syncQuest();
      nextRumble = rnd(22, 30); nextCall = 0; leafT = 0;
      vil.startle?.(pc.x, pc.y, 9999);
      if (!S.birdsGone) { S.birdsGone = true; birdsLeave(); }
      if (!S.looked) { S.looked = true; lookUp(); }
      if (!reading) pc.say(pick(["WHOA!", "Eep!", "Yikes!"]), "excited");
      S.castTry = 2.6; S.cast = false;
    }
    function farFlash() { S.flash = Math.max(S.flash, 0.38); setTimeout(() => au?.thunder?.(0.5, 0), 900 + Math.random() * 900); }

    // ---- the family and the animals (one scene on the stage: bedtime and morning still win)
    const npc = (id) => vil.npcs[id];
    function lookUp() {
      for (const id of ["patches", "biscuit", "grandpip"]) {
        const n = npc(id); if (!n || !n.visible || n.inside || n.sceneBy || n.interrupt || !n.safe) continue;
        n.interrupt = (function* () {
          if (id === "grandpip") { if (n.seated) { K.setAct(n, "squint", 2.4); n.face = "neutral"; yield 2.4; K.setAct(n, "sit"); } return; }
          if (id === "patches") { if (!n.perch) { n.dir = "N"; K.setAct(n, "alert", 2.2); n.tail = 0.9; yield 2.2; K.setAct(n, "sit"); } return; }
          if (n.den) { n.face = "surprised"; yield 2; n.face = "neutral"; return; }
          n.dir = "N"; K.setAct(n, "stand"); n.face = "surprised"; yield 1.2; K.voice(n, "whine"); yield 1.2; n.face = "neutral";
        })();
      }
    }
    function birdsLeave() {
      vil.birdTune.capWas ??= vil.birdTune.cap; vil.birdTune.cap = 0;
      let i = 0;
      for (const c of vil.critters) if (c.kind === "bird" && c.v2 && !c.scripted && !c.carry && !c.delivering) {
        const d = i++ * 0.35;
        setTimeout(() => { if (c.dead || c.leaving) return; c.state = "fly"; c.leaving = true; c.sortY = null; c.pose = "sit"; c.burst = 0; c.face = c.x < pc.x ? -1 : 1; c.vx = c.face * rnd(55, 80) * s; c.vz = rnd(40, 60) * s; if (vil.headBird === c) vil.headBird = null; }, d * 1000);
      }
      if (i) au?.sfx("flutter", { x: pc.x, y: pc.y - 40, k: 0.6 });
    }
    function startCast() {
      if (S.phase !== "storm" || !K) return;
      const busy = K.stage.name === "bedtime" || K.stage.name === "morning";
      if (vil.flags.bed || busy) return;          // (on the way to bed, or getting up: wait)
      // (in the night the thunder wakes Mom, and out she comes to call him in; the others sleep on)
      const cast = (vil.house.night ? ["mom"] : ["mom", "grandpip", "biscuit", "patches"]).filter((id) => npc(id));
      S.cast = true;
      K.startScene(K.scene("storm", cast, castScene, { prio: 3 }), "storm");
    }
    function* castScene() {
      vil.flags.scene = "storm";
      try {
        if (game.audio?.song?.playing) game.audio.song.stop();
        vil.flags.stopBanjo = true;
        const mom = npc("mom"), gp = npc("grandpip"), dog = npc("biscuit");
        S.gather = 0; S.night = Boolean(vil.house.night);
        K.assign(mom, momStorm(mom), "storm");
        if (S.night) { yield () => S.phase !== "storm"; return; }   // (the night: just Mom)
        K.assign(gp, gpStorm(gp), "storm");
        if (dog) K.assign(dog, dogStorm(dog), "storm");
        // the cats: Patches, and Soot too if the stray's about in the yard just now
        for (const c of [npc("patches"), npc("soot")]) if (c && c.visible && !c.inside && (!c.stray || !c.sceneBy || c.sceneBy === "storm") && (c.id !== "soot" || c.where === "yard")) K.assign(c, catStorm(c), "storm");   // (Soot up an oak or on the roof stays put)
        yield () => S.phase !== "storm";
        yield 4;
      } finally { if (vil.flags.scene === "storm") vil.flags.scene = null; vil.flags.stopBanjo = false; }
    }
    const momSpot = () => ({ x: L.stepTop.x + 12 * s, y: L.porch.y1 - 3 * s });
    // Mom: out on the porch calling Pip, gathering everyone else in (GrandPip, Biscuit, the cats), the lantern lit
    // against the gloom, and on calling him every ~20 s; he answers like a tough kid (pipAnswer) until he's had enough
    function* momStorm(mom) {
      mom.pending = null; mom.held = null; mom.bubble = null;
      if (mom.inside || !mom.visible) yield* K.comeOut(mom);
      const sp = momSpot();
      yield* K.moveTo(mom, sp.x, sp.y, { speed: 40 * s });
      { let w = 0; yield (dt) => !(reading || story.isOpen) || (w += dt) > 12; }   // (not over the last of his reading: it ends hushed and ominous)
      momCall("Pip! Pip, come inside! A storm's rolling in!", "surprised", 3.2); pipAnswer(1.8); yield 3.2;
      // everyone in: GrandPip first, then the animals
      const gp = npc("grandpip");
      if (gp?.visible && !gp.inside) { mom.dir = K.dirOf(gp.x - mom.x, gp.y - mom.y); K.setAct(mom, "call"); K.say("mom", "GrandPip! Inside, before your knees start complaining!", "neutral", 2.6); yield 2.4; }
      S.gather = 1; yield 1.2;
      if (!S.night) { mom.dir = "SE"; K.setAct(mom, "call"); mom.face = "neutral"; K.say("mom", "Patches! In you come, quick now! Biscuit, to your house, boy!", "neutral", 2.8); S.gather = 2; yield 2.6; }
      // the lantern, against the gloom
      if (!(vil.house.lantern > 0.5)) {
        yield* K.moveTo(mom, L.lanternPt.x, L.lanternPt.y, { speed: 34 * s }); mom.dir = "N";
        K.setAct(mom, "lightLantern", 1.5); yield 0.9; vil.house.lantern = 1; lit = true; K.sfx("lantern", L.lantern); yield 0.6;
        yield* K.moveTo(mom, sp.x, sp.y, { speed: 34 * s });
      }
      nextCall = 6;
      while (S.phase === "storm") {
        const p = vil.pipPos(); mom.dir = K.dirOf(p.x - mom.x, p.y - mom.y);
        if (mom.act !== "call") K.setAct(mom, "stand");
        mom.face = S.tired ? "smile" : "neutral";
        if (nextCall <= 0 && !S.goingIn) {
          const near = Math.hypot(p.x - L.doorPt.x, p.y - L.doorPt.y) < 50 * s;
          momCall(S.tired ? pick(["Come on, sleepyhead. In you come.", "That's my boy. Inside, sweetie."]) : near ? "That's it, in you come! Quick now!" : pick(TN("momCalls", MOM_CALLS)), "neutral", 2.6);
          if (!S.tired && !near) pipAnswer(2.2);
          nextCall = S.tired ? rnd(12, 15) : near ? rnd(12, 16) : rnd(18, 23);
          yield 2.6; K.setAct(mom, "stand");
        }
        yield 0.5;
      }
      if (S.phase === "rain" && !S.wentIn) {
        mom.face = "smile"; K.setAct(mom, "stand");
        K.say("mom", "Well, would you look at that… it's easing up. Just a good soaking rain now.", "smile", 3.4); yield 3.4;
        yield* K.goIn(mom);
      }
    }
    function momCall(text, face, dur) { const mom = npc("mom"); K.setAct(mom, "call"); mom.face = face; K.say("mom", text, face === "surprised" ? "surprised" : "neutral", dur); }
    // Pip's answer (a speech bubble and his voice), a moment after she calls; not while he's reading or worn out
    let toughI = 0;
    function pipAnswer(delay) {
      if (S.tired || reading) return;
      const PT = TN("pipTough", PIP_TOUGH), text = PT[toughI++ % PT.length];
      run((function* () { yield delay; if (S.tired || S.goingIn || S.phase !== "storm") return; pc.setMood?.("excited", 2); yield* speak(text, "excited", true); })(), "answer");
    }
    // (into the house: GrandPip to his armchair by the fire, the animals just inside the door; out again after the storm)
    function* gpStorm(gp) {
      gp.pending = null;
      if (gp.inside || !gp.visible) { yield () => S.phase !== "storm"; yield rnd(15, 30); return; }
      if (gp.seated) { K.setAct(gp, "squint", 1.6); gp.face = "neutral"; yield 1.6; }
      yield (dt) => S.gather >= 1 || S.phase !== "storm";
      K.say("grandpip", "Hoo. That's a big one. I'm goin'.", "neutral", 2.6); yield 1.4;
      if (gp.seated) yield* K.gpGetUp();
      yield* K.goIn(gp);
      yield* K.moveIn(gp, L.indoor.armchair); gp.dir = "SE"; gp.seated = true; K.setAct(gp, "sit"); vil.house.inside.grandpip = "armchair";
      yield () => S.phase !== "storm";
      yield rnd(20, 40);               // (a good warm by the fire, then back out to his rocker: his day takes it from here)
    }
    function* dogStorm(dog) {
      dog.pending = null; dog.follow = 0;
      if (dog.inside || !dog.visible) { yield () => S.phase !== "storm"; return; }
      dog.face = "surprised"; K.voice(dog, "whine");
      yield (dt) => S.gather >= 2 || S.phase !== "storm";
      // (no dogs in the house — tools/house-interior.md §7: he goes to his own dog house, right inside, out of the rain)
      if (S.phase === "storm") { dog.face = "neutral"; dog.wag = 0.6; if (!dog.den && K.denGoIn) yield* K.denGoIn({ deep: true }); }
      yield () => S.phase !== "storm";
      // (his own day brings him back out of the door when it's over)
    }
    function* catStorm(c) {
      c.pending = null;
      if (c.perch) c.perch = false; c.zOver = null;
      c.dir = "N"; K.setAct(c, "alert", 1.5); c.tail = 0.9;
      yield (dt) => S.gather >= 2 || S.phase !== "storm";
      if (S.phase === "storm") { yield rnd(0.3, 1.2); yield* K.moveTo(c, L.doorPt.x + rnd(-4, 4) * s, L.doorPt.y + 6 * s, { act: "trot", speed: 50 * s }); yield* K.goIn(c, "hearth"); }
      yield () => S.phase !== "storm";
      if (c.inside) { yield rnd(6, 16); yield* K.comeOut(c); }
    }

    // ---- going in at the door (the prompt): in with Mom, the same as after the dummy breaks (walkIn)
    const atDoor = () => { const p = vil.pipPos(); return Math.hypot(p.x - L.doorPt.x, (p.y - L.doorPt.y) * 1.3) < 20 * s; };
    story.prompts = () => {
      if (S.phase === "storm") return !story.isOpen && !S.goingIn && atDoor() ? [{ id: "stormIn", key: "E", label: "Go inside", x: L.doorPt.x, y: L.doorPt.y, z: 34 * s }] : [];
      return !story.isOpen && after ? after.prompts() : [];   // (a fallen branch after the storm: break it up)
    };
    story.press = (key) => {
      if (key !== "E") return false;
      const q = story.prompts()[0]; if (!q) return false;
      if (q.id === "stormIn") { run(doorIn(), "break"); return true; }   // (in with Mom, the same as after the dummy)
      return after ? after.press() : false;
    };
    // ---- the sword and the dummy: enough good hits in the storm and the old straw dummy gives way, the storm strikes
    // again (closer), and Pip, a little shaken and very tired, thinks Mom might be right
    story.onEvent = (type, d) => {
      if (type !== "pip.hit" || S.phase !== "storm" || S.broke || !d) return;
      const o = game.world.get(d.target); if (o?.kind !== "dummy" || o.broken) return;
      const sword = /sword/i.test(String(d.weapon ?? "")) || /sword/i.test(String(d.move ?? "")) || game.arms?.hand === "sword" || /sword|dawnbringer/i.test(String(pc.weapon?.kind ?? pc.weapon?.name ?? ""));
      if (!sword) return;
      const big = /3$/.test(String(d.move ?? "")) || d.finisher;
      o.stormHits = (o.stormHits ?? 0) + (big ? 2 : 1); o.stormN = (o.stormN ?? 0) + 1;
      if (o.stormHits >= TN("breakPts", BREAK_PTS)) { breakDummy(o); return; }
      // about three whacks in: oof, it's heavy… but it feels amazing (his voice and a bubble)
      if (o.stormN >= TN("heavyAt", HEAVY_AT) && !S.heavySaid) {
        S.heavySaid = true;
        run((function* () { yield 0.3; if (S.broke || S.goingIn) return; pc.setMood?.("excited", 3); yield* speak("Oof — it's HEAVY… but it feels AMAZING!", "excited", true); })(), "heavy");
      }
    };
    function breakDummy(o, quiet = false) {
      // (it topples away from the other dummy, so it lands on open grass)
      const other = game.world.all().find((q) => q.kind === "dummy" && q !== o), dir = Math.sign(o.x - (other?.x ?? pc.x)) || 1;
      o.broken = { t0: quiet ? -99 : game.t, dir }; o.hittable = false; o.wobble = 0; o.wv = 0;
      saved.broken = { id: o.id, dir, day: new Date().toDateString(), night: false }; store.set(KEY, saved);
      if (quiet) return;
      S.broke = true;
      // straw and splinters everywhere
      for (let i = 0; i < 26; i++) vil.parts.push({ type: i % 3 ? "leaf" : "crumb", x: o.x + rnd(-5, 5) * s, y: o.y + rnd(-2, 3) * s, z: rnd(14, 34) * s, vx: (rnd(-40, 40) + dir * 25) * s, vy: rnd(-8, 12) * s, vz: rnd(20, 70) * s, t: 0, life: rnd(1.2, 2.2), c: pick(["#e8cf7a", "#d8b85a", "#f2e2a0", "#a07a3a", "#7a5a2a"]), s: rnd(0, 6), drag: 0.6, grav: 160 });
      for (let i = 0; i < 6; i++) vil.parts.push({ type: "dust", x: o.x + rnd(-8, 8) * s, y: o.y + 2 * s, z: rnd(0, 6) * s, vx: rnd(-20, 20) * s, vy: rnd(-4, 4) * s, vz: rnd(4, 12) * s, t: 0, life: rnd(0.8, 1.3), c: "#c8b890", s: 1.8 });
      K.sfx("crack", { x: o.x, y: o.y, k: 1 }); K.sfx("whack", { x: o.x, y: o.y, k: 1 }); setTimeout(() => K.sfx("thump", { x: o.x, y: o.y, k: 1 }), 650);
      game.renderer?.fx("shake", { k: 1.2 });
      stopJobs("heavy"); stopJobs("answer");
      story.isOpen = true; S.goingIn = true; pc.vx = pc.vy = 0;   // (the scene plays out from here: he's going in)
      run((function* () {
        yield 0.35;
        // "Wow!" first
        pc.setMood?.("excited", 2.5);
        yield* speak("Wow!", "excited", true);
        yield 0.6;
        // then the second strike: closer, brighter, and it makes him jump
        S.flash = 1.15; S.bolt = { x: rnd(0.44, 0.56), age: 0, seed: 1 + Math.floor(Math.random() * 1e6), big: true };
        setTimeout(() => au?.thunder?.(1.35, 1), 60);
        game.renderer?.fx("shake", { k: 3 }); vil.startle?.(pc.x, pc.y, 9999);
        S.minLeft = Math.max(S.minLeft ?? 0, 70);
        yield 0.3; pc.say("EEP!", "surprised"); pc.setMood?.("sad", 6);
        yield 1.7;
        // a little scared now
        S.tired = true;
        yield* speak("…Okay. Maybe I do need some rest after all.", "sad", true);
        yield 0.5;
        yield* walkIn();
      })(), "break");
    }
    // ---- Pip walks himself home (input locked): Mom comes down off the porch to meet him, arms out; side by side they
    // go up the steps and along the porch to the door; he goes in first, she follows; the scene dims into the bedroom
    // cutscene (or straight to the morning after, if there isn't one)
    let walk = null, companion = null;
    story.steer = (it) => {
      if (!walk) return;
      it.attack = false; it.jump = false; it.interact = false; it.run = false; it.any = true;
      const p = walk.pts[walk.i]; if (!p) { it.mx = it.my = 0; return; }
      const dx = p.x - pc.x, dy = p.y - pc.y, d = Math.hypot(dx, dy);
      if (d < 2.5 * s) { walk.i++; return; }
      it.mx = dx / d; it.my = dy / d;
    };
    // walk him along a few points (nav-routed to the first one); gives up on a point he can't reach, never hangs
    function* steerTo(pts, max = 16) {
      const first = pts[0], r = vil.nav?.route ? vil.nav.route({ id: "pip", x: pc.x, y: pc.y }, first.x, first.y) : null;
      walk = { pts: [...(r?.length ? r : [first]), ...pts.slice(1)], i: 0 };
      let t = 0, best = 1e9, stuck = 0;
      yield (dt) => {
        t += dt; const p = walk.pts[walk.i]; if (!p) return true;
        const d = Math.hypot(p.x - pc.x, p.y - pc.y); if (d < best - 0.3) { best = d; stuck = 0; } else if ((stuck += dt) > 1.6) { walk.i++; best = 1e9; stuck = 0; }
        return walk.i >= walk.pts.length || t > max;
      };
      walk = null; pc.vx = pc.vy = 0;
    }
    // Mom walking beside him (on his right, half a step behind; or right behind him into the doorway)
    function tickCompanion(dt) {
      const m = companion?.n; if (!m || !m.visible || m.inside) { companion = null; return; }
      const tx = pc.x + companion.dx, ty = pc.y + companion.dy, dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy), step = 64 * s * dt;
      if (d > 0.8) { const k = Math.min(1, step / d); m.x += dx * k; m.y += dy * k; m.dir = K.dirOf(dx, dy); if (m.act !== "walk") K.setAct(m, "walk"); }
      else { m.dir = pc.dir; if (m.act !== "stand") K.setAct(m, "stand"); }
    }
    function* walkIn() {
      story.isOpen = true; S.goingIn = true;   // (no prompts, no other keys: he's going in)
      stopJobs("answer"); stopJobs("heavy");
      const mom = npc("mom"), withMom = Boolean(mom) && ((mom.visible && !mom.inside) || (!vil.house.night && !vil.flags.bed) || S.cast);
      const onPorch = () => pc.y <= L.porch.y1 + 0.5 && pc.x >= L.porch.x0 && pc.x <= L.porch.x1;
      const meet = { x: L.stepBot.x + 2 * s, y: L.stepBot.y + 15 * s };
      let momAt = false, together = false;
      S.momFree = false;
      if (withMom) K.assign(mom, (function* () {
        mom.pending = null; mom.held = null; mom.bubble = null;
        // (she's been watching for him from just inside the door: straight out)
        if (mom.inside) { mom.x = L.indoor.door; mom.y = L.indoor.yAt(0.05); vil.house.inside.mom = null; vil.house.momWindow = null; }
        mom.seated = false;
        if (mom.inside || !mom.visible) yield* K.comeOut(mom);
        mom.face = "neutral"; K.setAct(mom, "stand");
        K.say("mom", onPorch() ? "Oh, sweetie… come here." : "Oh, sweetie… come here. I've got you.", "neutral", 2.6);
        if (!onPorch()) yield* K.moveTo(mom, meet.x + 9 * s, meet.y - 1 * s, { speed: 50 * s });
        momAt = true;
        // her arms out for him, until he's with her
        while (!together) { mom.dir = K.dirOf(pc.x - mom.x, pc.y - mom.y); if (mom.act !== "give") K.setAct(mom, "give", 0.9); mom.face = "smile"; yield 0.2; }
        yield () => S.momFree;               // (from here the story walks her: beside him, up the steps, to the door)
      })(), "storm");
      // to her (at the bottom of the steps)
      if (!onPorch()) yield* steerTo([withMom ? { x: meet.x - 3 * s, y: meet.y + 2 * s } : L.stepBot], 16);
      if (withMom) {
        let t = 0; yield (dt) => (t += dt) > 14 || momAt;
        if (!momAt && !mom.inside) { mom.x = pc.x + 10 * s; mom.y = pc.y - 1 * s; momAt = true; }
        if (mom.visible && !mom.inside) {
          pc.dir = K.dirOf(mom.x - pc.x, mom.y - pc.y);
          mom.dir = K.dirOf(pc.x - mom.x, pc.y - mom.y); K.setAct(mom, "give", 0.8); mom.face = "happy";
          vil.parts.push({ type: "heart", x: (pc.x + mom.x) / 2, y: pc.y, z: 46 * s, vx: 0, vy: 0, vz: 10 * s, t: 0, life: 1.6, c: "#ff8fb0", s: 1.6 });
          K.say("mom", "There, there. You're all right. Let's get you inside, nice and dry.", "smile", 3.2);
          yield 1.6;
          pc.say("Okay, Mom…", "sad");
          yield 1.4;
          together = true;
          companion = { n: mom, dx: 11 * s, dy: -1 * s };   // (side by side: he's on the left of the steps, she's on his right)
        }
      }
      // up the steps and along the porch to the door, together
      const to = { x: L.doorPt.x, y: L.doorPt.y + 3 * s };
      const side = companion ? -5 * s : 0;
      yield* steerTo(onPorch() ? [to] : [{ x: L.stepBot.x + side, y: L.stepBot.y }, { x: L.stepTop.x + side, y: L.stepTop.y }, to], 16);
      if (Math.hypot(pc.x - to.x, pc.y - to.y) > 6 * s) { pc.x = to.x; pc.y = to.y; }   // (held up somewhere: he gets there all the same)
      pc.vx = pc.vy = 0; pc.dir = "N";
      if (companion) { yield 0.5; K.say("mom", "In you go, sweetie.", "smile", 2); }
      else if (mom?.visible && !mom.inside) { mom.dir = K.dirOf(pc.x - mom.x, pc.y - mom.y); mom.face = "happy"; K.setAct(mom, "stand"); K.say("mom", "There you are! Come get warm, sweetie.", "happy", 2.4); yield 1.2; }
      vil.house.door = 1; K.sfx("door", L.doorPt);
      yield 0.4;
      // he steps in first, she follows him in, and the scene dims
      if (companion) { companion.dx = 0; companion.dy = 5 * s; }
      walk = { pts: [{ x: L.doorPt.x, y: L.doorPt.y - 1 * s }], i: 0 };
      build(); const f = ui.fade, cap = f.querySelector("p"); cap.textContent = ""; f.hidden = false; void f.offsetWidth; f.classList.add("on");
      yield 0.9;
      walk = null; companion = null;
      vil.house.door = 0; K.sfx("latch", L.doorPt);
      toRain(true); S.wentIn = true; S.momFree = true;
      // everyone's in for the night (the family asleep indoors, the same as any night)
      if (mom && !mom.inside) { mom.visible = false; mom.inside = true; mom.seated = false; mom.held = null; mom.x = L.indoor.hearth; mom.y = L.indoor.yAt(0.6); vil.house.inside.mom = null; vil.house.momWindow = null; K.assign(mom, mom.life(), "life"); }
      pc.x = L.doorPt.x + 6 * s; pc.y = L.doorPt.y + 9 * s; pc.dir = "S";
      S.goingIn = false;
      if (typeof game.cutscene?.play === "function") {
        let ok = false;
        game.episodes?.beat?.("bedroom");   // (the episode's night: shared/village-episodes.js)
        try { ok = game.cutscene.play("bedroomStorm") !== false; } catch (e) { console.warn("pip letter: the cutscene", e); }
        if (!ok) { story.afterBedroom(); return; }
        yield 1.2;                              // (its own scene is in by now: ours steps back)
        if (S.morningRun) return;               // (skipped already: the morning's under way)
        f.classList.remove("on"); setTimeout(() => { if (!f.classList.contains("on")) f.hidden = true; }, 800);
        story.isOpen = false; S.inCutscene = true;
        return;
      }
      cap.textContent = "Mom tucks Pip into bed. The storm rattles the shutters… and Pip is fast asleep before the thunder rolls away.";
      yield 4.5;
      story.afterBedroom();
    }
    // he goes in at the door on his own (the prompt), or the storm's gone on long enough and Mom comes to fetch him
    function* doorIn() {
      story.isOpen = true; S.goingIn = true; pc.vx = pc.vy = 0;
      S.tired = true;
      yield* speak(pick(["Okay, okay… I'm coming in, Mom.", "Brr… okay, Mom. I'm coming."]), "sad", true);
      yield 0.3;
      yield* walkIn();
    }
    function* fetchPip() {
      story.isOpen = true; S.goingIn = true; pc.vx = pc.vy = 0;
      S.tired = true;
      const mom = npc("mom");
      if (mom?.visible && !mom.inside) { momCall("Pip! That's enough now, young man. Inside!", "neutral", 2.6); yield 2.4; }
      yield* speak("Okay, okay… maybe I do need some rest after all.", "sad", true);
      yield 0.3;
      yield* walkIn();
    }

    // ---- the morning after: the bedroom cutscene is over (or skipped, or there isn't one, or the page was reloaded
    // part-way): a fade from black to the next morning outside. The storm's gone, the sky's a fresh morning, the family's
    // morning starts, and Pip comes out of the door with Dawnbringer on his back to a yard full of puddles, a branch
    // torn off a tree, the holes he dug full of rain (aftermath.js). Once per save (saved.morning)
    function swordOnBack() {
      const A = game.arms; if (!A?.has?.("sword")) return;
      try { if (A.hand === "sword") A.putAway(true); else if (A.back !== "sword") { if (A.equip("sword", true)) A.putAway(true); } } catch (e) { console.warn(e); }
    }
    function beginMorning() {
      S.morningRun = true; S.inCutscene = false; S.asleep = false; story.isOpen = true; walk = null; companion = null;
      for (const tag of ["break", "inside", "answer", "heavy", "read", "morning"]) stopJobs(tag);
      reading = false;
      if (ui && !ui.wrap.hidden) { ui.wrap.classList.remove("on"); ui.wrap.hidden = true; }
      // black at once (the cutscene's picture has just gone: no glimpse of the stormy yard in between)
      build(); const f = ui.fade; f.style.transition = "none"; f.querySelector("p").textContent = ""; f.hidden = false; f.classList.add("on"); void f.offsetWidth;
      saved.letterRead = true; saved.bedroom = true; saved.morning = { at: Date.now() }; store.set(KEY, saved); syncQuest();
      // the storm's over
      if (S.phase !== "idle" || active) end();
      Object.assign(S, { goingIn: false, tired: false, wentIn: false, momFree: true, castTry: 0 });
      if (vil.reserved?.id === "storm") vil.reserved = null;
      try { K.nightNow(); } catch (e) { console.warn(e); }
      // (the story episode is over at the morning after: shared/village-episodes.js; game days carry on from dawn)
      game.episodes?.beat?.("morning");
      // the yard after the storm, and the sky: a fresh morning (the story clock brings it round to the real time)
      after?.start();
      const c = vil.clock.st, ph0 = c.phase, Sky = V.Sky;
      const nowSun = vil.clock.sunNow?.() ?? Sky?.sun?.(new Date(), c.lat, c.lon), realPh = nowSun ? Sky.phaseOf(nowSun.el, nowSun.ha) : "day", realH = vil.clock.hourNow?.() ?? 12;
      if (after && (realPh === "day" || realPh === "dawn") && realH < 11.5) { after.setClock(null); if (nowSun) { c.el = nowSun.el; c.ha = nowSun.ha; } }   // (it really is morning out there)
      else if (after) after.setClock(after.morningHour());
      else vil.setSky("day");
      const ph1 = Sky?.phaseOf ? Sky.phaseOf(c.el, c.ha) : "day";
      if (ph1 === ph0) { try { vil.trigger("morning"); } catch (e) { console.warn(e); } }   // (otherwise the change of phase starts it)
      // Pip: rested, just inside the door, Dawnbringer on his back
      pc.x = L.doorPt.x; pc.y = L.doorPt.y - 1 * s; pc.vx = pc.vy = 0; pc.dir = "S";
      pc.heal?.(999); pc.stam = pc.stats.staminaMax; pc.exhausted = false; pc.setMood?.("happy", 2);
      swordOnBack();
    }
    function* morningAfter() {
      const f = ui.fade, cap = f.querySelector("p");
      yield 0.35;
      f.style.transition = ""; cap.textContent = "The next morning…";
      yield 2.4;
      if (K.stage.name !== "morning" && vil.house.night) { try { vil.trigger("morning"); } catch (e) { console.warn(e); } }
      f.classList.remove("on"); setTimeout(() => { if (!f.classList.contains("on")) f.hidden = true; }, 800);
      yield 0.6;
      // out of the door he comes
      vil.house.door = 1; K.sfx("door", L.doorPt);
      yield 0.35;
      walk = { pts: [{ x: L.doorPt.x + 2 * s, y: L.doorPt.y + 13 * s }], i: 0 };
      let t = 0; yield (dt) => (t += dt) > 3 || walk.i >= walk.pts.length;
      walk = null; pc.vx = pc.vy = 0; pc.dir = "S";
      vil.house.door = 0; K.sfx("latch", L.doorPt);
      S.morningRun = false; story.isOpen = false;
      yield 0.4;
      pc.setMood?.("excited", 3);
      yield* speak("Whoa… look at the yard!", "excited", true);
      yield 0.5;
      yield* speak("Puddles everywhere… and the storm tore a branch right off that tree!", "excited", true);
      yield 1.2;
      if (game.arms?.has?.("sword")) pc.say("Morning, Dawnbringer. Highmere's a long way… better have breakfast first.", "happy");
    }
    story.afterBedroom = () => {
      if (S.morningRun) return true;
      beginMorning();
      run(morningAfter(), "morning");
      return true;
    };
    // (the old "fast asleep, press a key" card is gone: kept harmless in case anything still calls it)
    function wake() { S.asleep = false; }
    // the broken dummy: the morning after the storm it's still lying there; later that day GrandPip gets up and fixes it
    // (FIX_AT into the morning after). (A save from before the morning after: fixed by the next morning, as before.)
    let fixTry = 0;
    function tickDummy(dt) {
      const b = saved.broken; if (!b) return;
      if (saved.morning) {
        if (S.morningRun || S.phase !== "idle" || (fixTry -= dt) > 0) return;
        fixTry = 4;
        const age = after?.on ? after.age : 1e9;
        const fixAt = TN("fixAt", FIX_AT, "morning");
        if (age < fixAt || vil.house.night || vil.flags.bed) return;
        const gp = npc("grandpip");
        if (!gp?.visible || gp.inside || !gp.safe || gp.pending || K.stage.name) { if (age > fixAt * 4 && !after?.on) restoreDummy(); return; }
        K.assign(gp, K.scene("fixDummy", ["grandpip"], gpFix), "fixDummy");
        return;
      }
      if (vil.house.night) { if (!b.night) { b.night = true; store.set(KEY, saved); } return; }
      const ph = vil.clock.st.phase;
      if (b.night && (ph === "dawn" || ph === "day") && !vil.flags.bed) restoreDummy();
    }
    function restoreDummy() {
      const b = saved.broken; saved.broken = null; store.set(KEY, saved);
      const o = b && game.world.get(b.id); if (!o) return;
      o.broken = null; o.hittable = true; o.stormHits = 0; o.wobble = 0;
      for (let i = 0; i < 6; i++) vil.parts.push({ type: "sparkle", x: o.x + rnd(-6, 6) * s, y: o.y, z: rnd(8, 34) * s, vx: 0, vy: 0, vz: 8 * s, t: 0, life: 1.2, c: "#fff1a8" });
    }
    function* gpFix() {
      const gp = npc("grandpip"), o = saved.broken && game.world.get(saved.broken.id);
      if (!o) { restoreDummy(); return; }
      if (gp.seated) yield* K.gpGetUp();
      K.say("grandpip", "Hm. Best see to that poor dummy.", "neutral", 2.4);
      yield* K.moveTo(gp, o.x - 13 * s, o.y + 3 * s, { wander: 0.2 });
      gp.dir = "E";
      K.say("grandpip", "Let's get you back on your feet, old fella.", "neutral", 2.6);
      for (let i = 0; i < 4; i++) { K.setAct(gp, "reach", 0.7); yield 0.45; K.sfx("whack", { x: o.x, y: o.y, k: 0.4 }); yield 0.35; }
      restoreDummy();
      K.setAct(gp, "stand"); gp.face = "smile"; K.say("grandpip", "There. Good as new… near enough.", "happy", 2.6); yield 2.6;
      yield* K.gpToChair();
    }
    // (after a reload: still broken the same day, or any day while the morning after's going on)
    if (saved.broken) { const o = game.world.get(saved.broken.id); if (!o || (!saved.morning && saved.broken.day !== new Date().toDateString())) { saved.broken = null; store.set(KEY, saved); } else breakDummy(o, true); }
    // (a reload mid-way through the storm, the walk in or the cutscene: the morning after comes as soon as the game's up)
    let pendingMorning = saved.letterRead && !saved.morning ? 1.2 : 0;
    function toRain(now) {
      S.phase = "rain"; phaseT = 0;
      T.gloom = 0.32; T.clouds = 0.95; T.rain = 0.55; T.wind = 0.42; T.hush = 0.5; S.rate = now ? 3 : 0.5;
      if (now) { S.gloom = T.gloom; S.rain = T.rain; S.wind = T.wind; }
    }

    // ---- the story's clock
    function ease(cur, to, rate, dt) { return cur + (to - cur) * (1 - Math.exp(-dt * rate)); }
    story.tick = (dt) => {
      if (!dt) return;
      // (the letter item, whoever made it: its use reads it)
      const it = V.Inventory?.ITEMS?.letter; if (it && !it.use) it.use = () => story.readLetter();
      tickJobs(dt); tickDummy(dt);
      if (companion) tickCompanion(dt);
      after?.tick(dt);
      if (pendingMorning > 0 && (pendingMorning -= dt) <= 0) { if (game.cutscene?.playing || saved.morning) pendingMorning = 0; else story.afterBedroom(); }
      if (S.phase === "idle" && !active) return;
      phaseT += dt;
      if (S.phase === "storm") {
        // the wind's up at once; the rain comes in spits after a bit, then steadier
        T.rain = phaseT < 22 ? 0 : phaseT < 45 ? 0.16 : 0.32;
        nextCall -= dt; nextRumble -= dt;
        if (!S.cast && (S.castTry -= dt) <= 0) { S.castTry = 2; startCast(); }   // (the family's part: as soon as the stage allows)
        if (nextRumble <= 0) { nextRumble = rnd(26, 40); farFlash(); }
        // leaves torn off and blowing across
        leafT -= dt;
        if (leafT <= 0) {
          leafT = rnd(0.12, 0.3) / Math.max(0.3, S.wind);
          const p = vil.pipPos(), d = 1;
          if (vil.parts.length < 420) vil.parts.push({ type: "leaf", x: p.x - d * rnd(140, 220) * s + rnd(-40, 160) * s, y: p.y + rnd(-110, 70) * s, z: rnd(30, 110) * s, vx: d * rnd(70, 130) * s, vy: rnd(-6, 10) * s, vz: rnd(-10, 6) * s, t: 0, life: rnd(2.4, 3.8), c: pick(["#86c056", "#5c9a44", "#b6e07a", "#c8b050", "#a07a3a"]), s: rnd(0, 6), drag: 0.25, grav: 14 });
        }
        if (S.minLeft > 0) S.minLeft -= dt;
        if (phaseT > TN("stormLen", STORM_LEN) && !(S.minLeft > 0) && !S.goingIn && !S.broke) { S.goingIn = true; run(fetchPip(), "break"); }   // (enough: Mom fetches him in)
      } else if (S.phase === "rain") {
        if (phaseT > TN("rainLen", RAIN_LEN)) { S.phase = "clearing"; phaseT = 0; T.gloom = 0; T.k = 0; T.hush = 0; S.rate = 0.4; }
      } else if (S.phase === "clearing") {
        if (S.k < 0.01 && S.gloom < 0.01) end();
      }
      // easing everything toward where it's heading (step by step as he reads)
      S.gloom = ease(S.gloom, T.gloom, S.phase === "reading" ? 0.9 : S.phase === "clearing" ? 0.15 : 0.6, dt);
      S.k = ease(S.k, T.k, S.phase === "clearing" ? 0.12 : 1.5, dt);
      S.clouds = ease(S.clouds, T.clouds, 0.8, dt); S.rain = ease(S.rain, T.rain, 0.5, dt);
      S.wind = ease(S.wind, S.phase === "reading" ? 0.12 + 0.25 * S.gloom : T.wind, S.phase === "storm" ? 0.7 : 0.4, dt);
      S.roll += dt * (4 + 26 * S.gloom);
      if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 3.2);
      if (S.bolt) { S.bolt.age += dt; if (S.bolt.age > 0.2 && !S.bolt.re) { S.bolt.re = true; S.flash = Math.max(S.flash, 0.7); } if (S.bolt.age > 0.7) S.bolt = null; }
      hush = ease(hush, T.hush, 0.8, dt);
      if (Math.abs(hush - hushSent) > 0.02) { hushSent = hush; au?.hush?.(hush); }
      // the letter's paper darkens with the world
      if (ui && story.isOpen) { const b = Math.round((1 - 0.32 * S.gloom) * 50) / 50; if (b !== ui.b) { ui.b = b; ui.paper.style.setProperty("--lt-b", b); ui.paper.style.setProperty("--lt-sep", (S.gloom * 0.3).toFixed(2)); } }
    };
    function end() {
      S.phase = "idle"; S.gloom = 0; S.k = 0; S.flash = 0; S.bolt = null; attach(false);
      hush = 0; hushSent = 0; au?.hush?.(0);
      if (vil.birdTune.capWas != null) { vil.birdTune.cap = vil.birdTune.capWas; vil.birdTune.capWas = null; }
      if (lit && !vil.house.night && !vil.flags.bed && vil.clock.st.phase === "day") vil.house.lantern = 0;
      lit = false; S.looked = false; S.birdsGone = false; S.wentIn = false;
    }

    // ---- reading it
    function begin(o = {}) {
      opts = { speed: 1, voice: true, ...o };
      if (reading || S.phase !== "idle") { if (!story.isOpen) open("again"); return true; }
      // (dancing along: stop; anything else he's doing waits)
      if (game.special && !game.busyMove()) { game.special = null; pc.state = "idle"; pc.anim = "idle"; }
      pc.vx = pc.vy = 0; pc.dir = "S";
      Object.assign(S, { phase: "reading", gloom: 0, k: 0, clouds: Math.max(0.2, vil.weather?.st.clouds ?? 0.3), rain: vil.weather?.st.rain ?? 0, wind: vil.weather?.st.wind ?? 0.2, flash: 0, bolt: null, line: -1, rate: 0.7, looked: false, birdsGone: false, goingIn: false, wentIn: false, broke: false, tired: false, minLeft: 0, gather: 0 });
      Object.assign(T, { gloom: 0.03, k: 1, clouds: S.clouds, rain: 0, wind: 0.2, hush: 0.2 });
      attach(true); phaseT = 0;
      // the stage: kept clear for the storm (no everyday showpiece starts while he reads)
      vil.reserved = { id: "storm", until: vil.rt + 150 };
      open("first");
      run(read(), "read");
      return true;
    }
    story.readLetter = () => {
      if (saved.letterRead && S.phase === "idle") {
        open("again"); highlight(-1);
        pc.say(pick(["Orrin Vael, in Highmere… far to the north.", "The fate of the whole world… I won't let you down.", "Keep the sword close. Got it."]), "neutral");
        return true;
      }
      return begin();
    };
    story.debugRead = (o = {}) => { if (S.phase !== "idle") end(); stopJobs(); return begin(o); };
    story.debugStrike = () => { if (S.phase !== "reading") story.debugRead({ voice: false, speed: 6 }); stopJobs("read"); reading = false; close(); strike(); return S.phase; };
    story.debugBreak = () => { const o = game.world.get("dummy1"); if (!o || o.broken) return false; if (S.phase !== "storm") story.debugStrike(); breakDummy(o); return true; };
    story.debugFix = () => { restoreDummy(); return true; };
    story.debugRain = () => { toRain(true); return S.phase; };
    // the morning after, right now (the dummy broken, a couple of holes to fill if he hasn't dug any)
    story.debugMorningAfter = () => {
      const d = game.world.get("dummy1"); if (d && !d.broken) breakDummy(d, true);
      const H = game.treasure?.state?.holes;
      if (H && !H.length) { H.push({ x: Math.round(L.stepBot.x + 22 * s), y: Math.round(L.stepBot.y + 24 * s), size: 1, age: 0 }); H.push({ x: Math.round(L.stepBot.x + 58 * s), y: Math.round(L.stepBot.y + 34 * s), size: 0.5, age: 0 }); }
      saved.morning = null; pendingMorning = 0;
      return story.afterBedroom();
    };
    // the Cutscenes player (replays.js): when a replay ends, the story goes back to just what the save says (the save
    // itself was never written during the replay): everything the scene had going is stopped, the letter and the fade
    // put away, the storm ended
    story.replayReset = () => {
      stopJobs(); reading = false; walk = null; companion = null;
      try { game.voice?.stop?.(); au?.clips?.stopLine?.(); } catch { /* */ }
      if (S.phase !== "idle" || active) end();
      Object.assign(S, { goingIn: false, tired: false, wentIn: false, morningRun: false, inCutscene: false, asleep: false, broke: false, minLeft: 0 });
      story.isOpen = false;
      if (ui) { ui.wrap.classList.remove("on"); ui.wrap.hidden = true; if (ui.fade) { ui.fade.classList.remove("on"); ui.fade.hidden = true; ui.fade.style.transition = ""; } }
      const s0 = store.get(KEY, {}) ?? {}; for (const k of Object.keys(saved)) delete saved[k]; Object.assign(saved, s0);
      pendingMorning = 0; syncQuest();
      if (vil.reserved?.id === "storm") vil.reserved = null;
      return true;
    };
    story.state = () => ({ phase: S.phase, line: S.line, gloom: +S.gloom.toFixed(3), k: +S.k.toFixed(3), wind: +S.wind.toFixed(2), rain: +S.rain.toFixed(2), flash: +S.flash.toFixed(2), bolt: Boolean(S.bolt), open: story.isOpen, letterRead: Boolean(saved.letterRead), stage: K?.stage.name ?? null, mom: npc("mom") ? { act: npc("mom").act, visible: npc("mom").visible, bubble: npc("mom").bubble?.text ?? null } : null });

    // ---- the satchel's quest note
    let questEl = null;
    function syncQuest() {
      if (!questEl) {
        const panel = game.overlay.querySelector(".inv-panel"); if (!panel) return;
        css(); questEl = document.createElement("div"); questEl.className = "inv-quest"; questEl.innerHTML = `<b>Quest</b><br>${esc(QUEST)}`; const head = panel.querySelector(".inv-head"); if (head) head.after(questEl); else panel.appendChild(questEl);
      }
      questEl.hidden = !saved.letterRead;
    }
    syncQuest();

    // the "come here" arrow: during the storm, the way home (only shows when the door is off the screen)
    const arrow0 = vil.arrow;
    vil.arrow = () => arrow0() ?? (S.phase === "storm" && phaseT > 6 ? { x: L.doorPt.x, y: L.doorPt.y, z: 30 * s, label: "🏠" } : null);
    return story;
  }

  // the straw dummy, broken in the storm (both styles draw it with this, from their own upright dummy picture `img`,
  // whose foot (ax, ay) stands at screen (X, Y)): the post snaps a little above the ground, a jagged stump stays, and the
  // top (head, body and the rest of the post) topples over away from Pip (o.broken.dir) onto the grass, a little bounce
  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  function drawBrokenDummy(ctx, img, X, Y, ax, ay, t, o) {
    const B = o.broken, w = img.width, h = img.height, snap = Math.round(h * 0.82), k = clamp01((t - B.t0) / 0.75), e = k * k;
    const bounce = k >= 1 ? Math.max(0, Math.sin(clamp01((t - B.t0 - 0.75) / 0.3) * Math.PI)) * 0.06 : 0;
    const ang = B.dir * (Math.PI / 2) * (e - bounce), lift = ay - snap, drop = Math.max(0, lift - (w - ax) * 0.55) * e;
    ctx.save(); ctx.imageSmoothingEnabled = false;
    // the stump, and its splintered top
    ctx.drawImage(img, 0, snap, w, h - snap, Math.round(X - ax), Math.round(Y - ay + snap), w, h - snap);
    const sw = Math.max(2, Math.round(w * 0.17)), x0 = Math.round(X - sw / 2), y0 = Math.round(Y - lift);
    ctx.fillStyle = "#f0dca8"; ctx.fillRect(x0, y0 - 1, 1, 2); ctx.fillRect(x0 + sw - 1, y0 - 2, 1, 3); if (sw > 2) ctx.fillRect(x0 + 1, y0, sw - 2, 1);
    // the toppled top
    ctx.translate(Math.round(X + B.dir * e * 1.5), Math.round(Y - lift + drop)); ctx.rotate(Math.abs(ang - B.dir * Math.PI / 2) < 0.02 ? B.dir * Math.PI / 2 : ang);
    ctx.drawImage(img, 0, 0, w, snap, -ax, -snap, w, snap);
    ctx.restore();
  }
  V.Letter = { install, LINES, QUEST, KEY, drawBrokenDummy, TUNABLE };
})(typeof window !== "undefined" ? window : globalThis);
