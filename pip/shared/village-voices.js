// The family's recorded voices: a small fixed set of lines for Mom and GrandPip (and Pip reading the sealed letter),
// pre-rendered once with ElevenLabs (tools/gen-voices.mjs → sounds/voices/<who>/*.mp3, manifest sounds/voices.json).
// The same clip every time a line comes round: consistent and reused, not live AI. Any line without a clip keeps the
// chirpy syllable voice (village-audio.js voice()).
//   Mom/GrandPip (village-audio.js asks first, before chirping):
//     clips.say(who, text, { x, y, src })   → syllable timings (the mouth) when a clip plays for that line, else null.
//                                             Found by the bubble's text (normalized: case, punctuation, … and dashes
//                                             don't matter). src = the speaker (followed while the clip plays).
//     clips.vocal(who, kind, at)             → the same for a wordless one: "laugh" (Mom), "chuckle"/"sigh" (GrandPip)
//   Where the speaker is, from Pip (the listener), every 50 ms while a clip plays: near (≤ 40) clear and full; far
//   (≥ 220) quieter, low-passed, with a little slapback room; a smooth equal-power crossfade in between, a touch of pan.
//   A line with a FAR recording (her calls across the yard: shouted) plays that one when she's far, the near one close.
//   Never more than one clip per speaker (a new line cuts the old one short). The voice bus is the player's "voice"
//   mix level (setMix), under the game's master (mute, volume); a playing clip ducks the details and beds (talkUntil).
//   Pip's letter (letter.js): clips.line(id, { rateK, dark, onLevel }) → Promise<boolean> (played to the end), not
//     positional; rate = his boy's pitch (1.15) × rateK; dark 0..1 = a low-pass and a dark hall reverb for the ominous end.
//   Through the walls (shared/village-hearing.js, via hear(x, y, o)): the speaker indoors or out, which floor and room,
//   vs Pip: the level drops and an extra low-pass (occLP) closes for walls and floors (GrandPip upstairs or outside
//   while Pip's in: barely there); a shout (Mom's calls) carries further. Ramped only when it changes.
//   clips.url(id) · clips.has(id) · clips.prefetch(id) · clips.stop(who) · clips.state() (tests: what's playing, the
//   distance, the gains and filters now) · clips.log (the last plays, bounded) · clips.ready
(function (root) {
  "use strict";
  // A smooth glide of an AudioParam toward v, scheduled ONLY when the target changes (and the old glide cleared first).
  // Called every frame, a bare setTargetAtTime piles automation events onto the param without end: each frame then
  // costs more than the last, and the whole game got slower the longer it ran.
  const ramp = (param, v, tc, ctx) => {
    if (!param || !Number.isFinite(v)) return;
    if (param._rampTo != null && Math.abs(param._rampTo - v) <= Math.max(1e-4, Math.abs(v) * 0.002) && param._rampTc === tc) return;
    param._rampTo = v; param._rampTc = tc;
    const now = ctx.currentTime;
    try { if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now); else param.cancelScheduledValues(now); } catch { /* */ }
    param.setTargetAtTime(v, now, tc);
  };
  const V = root.Village = root.Village || {};
  const NEAR = 40, FAR = 220, GONE = 460;            // world units from Pip (the yard is ~600 wide)
  // each speaker's playback rate: Mom a touch higher and brighter (the owner: "a little higher, cheerier voice")
  const NPC_RATE = { mom: 1.05 };   // (GrandPip: his own older voice since Oct 2026, played as recorded)
  const PIP_RATE = 1.15;                              // Pip's boy voice (Dayspring's VOICE_AGES.boy)
  const MAX_BUF = 20;                                 // decoded clips kept (a small LRU: memory stays bounded)
  const norm = (t) => String(t ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function create({ ctx, bus, base = "sounds/", listener = () => [0, 0], talk = () => {}, hear = null } = {}) {
    const M = { lines: null, byText: {}, loading: null };
    const buf = new Map(), pend = new Map();          // url → AudioBuffer (LRU) · url → Promise
    const playing = {};                                // who → { src, nodes, at, src npc, ... }
    const log = [];
    function load() {
      if (M.loading || !root.fetch) return M.loading;
      M.loading = fetch(base + "voices.json").then((r) => (r.ok ? r.json() : null)).then((m) => {
        if (!m?.lines) return;
        M.lines = m.lines;
        for (const [id, e] of Object.entries(m.lines)) {
          if (!e.text && !e.match) continue;
          const by = (M.byText[e.who] ??= {});
          for (const t of [e.text, ...(e.match ?? [])]) if (t) by[norm(t)] = id;
        }
      }).catch(() => {});
      return M.loading;
    }
    load();
    function get(url) {
      if (buf.has(url)) { const b = buf.get(url); buf.delete(url); buf.set(url, b); return Promise.resolve(b); }
      if (pend.has(url)) return pend.get(url);
      const c = ctx(); if (!c) return Promise.resolve(null);
      const p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((a) => (a ? c.decodeAudioData(a) : null)).then((b) => {
        pend.delete(url); if (!b) return null;
        buf.set(url, b); while (buf.size > MAX_BUF) buf.delete(buf.keys().next().value);
        return b;
      }).catch(() => { pend.delete(url); return null; });
      pend.set(url, p); return p;
    }
    const url = (id, far = false) => { const e = M.lines?.[id]; const f = e && (far && e.far ? e.far : e.file); return f ? base + f : null; };
    // how far, and what that means for the sound: f 0 (near) .. 1 (far), level, the far side's low-pass, the room, the pan
    // (o: { src (npc id), who, loud }: for hear(), the walls; H.d / H.dx are the distance in the speaker's own space)
    function place(x, y, o = {}) {
      const [lx, ly] = listener(); if (x == null) return { d: 0, f: 0, level: 1, lp: 16000, wet: 0, pan: 0, occ: 1, occLp: 20000 };
      const H = hear ? hear(x, y, { kind: "voice", ...o }) : null;
      const d = H ? H.d : Math.hypot(x - lx, (y - ly) * 1.3), f = smooth(NEAR, FAR, d), occ = H ? H.occ : 1;
      const level = (1 - 0.62 * f) * (1 - 0.45 * smooth(FAR, GONE, d)) * occ;    // 1 → 0.38 at FAR → ~0.21 far away (× the walls)
      return { d, f, level, occ, occLp: H?.lp > 0 ? H.lp : 20000, lp: 5200 - 3600 * f - 500 * smooth(FAR, GONE, d), wet: 0.32 * f + (H?.wet ?? 0), pan: Math.max(-0.55, Math.min(0.55, (H ? H.dx : x - lx) / 320)) };
    }
    // syllable timings for the mouth: about one every 0.17 s across the clip
    function syl(dur, text) {
      const n = Math.max(1, Math.min(40, Math.round((dur - 0.15) / 0.17), (String(text).match(/[aeiouy]+/gi)?.length ?? 4) + 3));
      const step = Math.max(0.12, (dur - 0.1) / n), out = [];
      for (let i = 0; i < n; i++) out.push({ t: i * step, dur: step * 0.75 });
      return out;
    }
    function stop(who, fade = 0.06) {
      const p = playing[who]; if (!p) return;
      playing[who] = null; clearInterval(p.timer);
      try { const c = p.c; p.out.gain.cancelScheduledValues(c.currentTime); p.out.gain.setTargetAtTime(0.0001, c.currentTime, fade / 3); p.node.stop(c.currentTime + fade + 0.05); } catch { /* ended */ }
    }
    function apply(p, now = false) {
      const at = p.npc && p.npc.visible !== false ? { x: p.npc.x, y: p.npc.y } : p.at;
      const P = place(at.x, at.y, p.o), c = p.c, t = c.currentTime, tc = now ? 0.005 : 0.08;
      const a = Math.cos(P.f * Math.PI / 2), b = Math.sin(P.f * Math.PI / 2);   // equal-power crossfade, near ↔ far
      ramp(p.near.gain, a * P.level, tc, c); ramp(p.far.gain, b * P.level, tc, c);
      ramp(p.lp.frequency, Math.max(700, P.lp), tc, c); ramp(p.wet.gain, P.wet * P.level, tc, c);
      if (p.pan) ramp(p.pan.pan, P.pan, tc, c);
      if (p.occLP) ramp(p.occLP.frequency, P.occLp, now ? 0.005 : 0.13, c);   // (walls and floors: Pip going in/out glides over ~0.4 s)
      p.P = P;
    }
    // a family member's clip: positional, one per speaker
    function play(who, id, at = {}, text = "") {
      const e = M.lines?.[id], c = ctx(), out0 = bus(); if (!e || !c || !out0) return null;
      const o = { src: at.src?.id ?? null, who, loud: who === "mom" && (Boolean(e.far) || /!s*$/.test(String(text || e.text))) };
      const P = place(at.x, at.y, o), far = Boolean(e.far) && (P.f > 0.5 || P.occ < 0.5);   // (calling him from another room / outside: the shouted take)
      const rate = e.rate ?? NPC_RATE[who] ?? 1, u = url(id, far), dur = ((far ? e.farDur : e.fileDur) || 1.5) / rate;
      stop(who);
      const p = { who, id, far, c, at: { x: at.x, y: at.y }, npc: at.src ?? null, t0: c.currentTime, dur, o };
      playing[who] = p;
      talk(c.currentTime + dur + 0.2);
      get(u).then((b) => {
        if (playing[who] !== p || !b) { if (playing[who] === p) playing[who] = null; return; }
        if (c.currentTime - p.t0 > 1.2) { playing[who] = null; return; }      // (too late to still match the bubble)
        const src = c.createBufferSource(); src.buffer = b; src.playbackRate.value = rate;
        const out = c.createGain(), near = c.createGain(), farG = c.createGain(), lp = c.createBiquadFilter(), hp = c.createBiquadFilter();
        const dl = c.createDelay(0.5), fb = c.createGain(), wet = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : null;
        lp.type = "lowpass"; lp.Q.value = 0.4; hp.type = "highpass"; hp.frequency.value = 220;   // (far: thinner and duller)
        dl.delayTime.value = 0.085; fb.gain.value = 0.28;
        src.connect(near); src.connect(hp); hp.connect(lp); lp.connect(farG);
        lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet);                          // the slapback room
        for (const n of [near, farG, wet]) n.connect(out);
        const occLP = c.createBiquadFilter(); occLP.type = "lowpass"; occLP.Q.value = 0.5; occLP.frequency.value = 20000; out.connect(occLP);
        if (pan) { occLP.connect(pan); pan.connect(out0); } else occLP.connect(out0);
        Object.assign(p, { node: src, out, near, far: farG, lp, wet, pan, occLP, farRec: far });
        apply(p, true);
        p.timer = setInterval(() => { if (playing[who] !== p) { clearInterval(p.timer); return; } apply(p); }, 50);
        src.onended = () => { clearInterval(p.timer); if (playing[who] === p) playing[who] = null; setTimeout(() => { try { out.disconnect(); dl.disconnect(); fb.disconnect(); } catch { /* */ } }, 600); };
        src.start();
        log.push({ who, id, far, d: Math.round(P.d), level: +P.level.toFixed(3), occ: +(P.occ ?? 1).toFixed(3), occLp: Math.round(P.occLp ?? 20000), lp: Math.round(P.lp), at: +c.currentTime.toFixed(2) }); if (log.length > 20) log.shift();
      });
      return syl(dur, text || e.text);
    }
    function say(who, text, at = {}) {
      const id = M.byText[who]?.[norm(text)];
      return id ? play(who, id, at, text) : null;
    }
    const VOCAL = { mom: { laugh: "mom.laugh" }, grandpip: { laugh: "grandpip.chuckle", chuckle: "grandpip.chuckle", sigh: "grandpip.sigh" } };
    function vocal(who, kind, at = {}) {
      const id = VOCAL[who]?.[kind]; if (!id || !M.lines?.[id]) return null;
      if (playing[who]) return [];                         // (talking already: no laugh over the line, and no chirp either)
      return play(who, id, at);
    }

    // ---- Pip's letter: one line at a time, to the end; his pitch, and the dark treatment for the ominous end
    let room = null, letter = null;
    function hall(c) {   // a dark, short hall: decaying noise, low-passed (made once)
      if (room) return room;
      const n = Math.floor(c.sampleRate * 2.2), b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { lp += 0.18 * ((Math.random() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / n, 2.6) * 1.8; } }
      return (room = b);
    }
    function line(id, { rateK = 1, dark = 0, onLevel = null, rate = PIP_RATE } = {}) {
      const c = ctx(), out0 = bus(), u = url(id); if (!c || !out0 || !u) return Promise.resolve(false);
      stopLine();
      const me = (letter = { id });
      return get(u).then((b) => new Promise((ok) => {
        if (letter !== me || !b) return ok(Boolean(b) && letter !== me);
        const src = c.createBufferSource(), g = c.createGain(), an = c.createAnalyser();
        src.buffer = b; src.playbackRate.value = Math.max(0.8, Math.min(1.4, rate * rateK));
        an.fftSize = 512; g.gain.value = 1;
        let n = src;
        if (dark > 0) {
          const lp = c.createBiquadFilter(), cv = c.createConvolver(), wet = c.createGain(), dry = c.createGain(), sh = c.createBiquadFilter();
          lp.type = "lowpass"; lp.frequency.value = 9000 - 5200 * dark; lp.Q.value = 0.5;
          sh.type = "lowshelf"; sh.frequency.value = 220; sh.gain.value = 4 * dark;           // a little more chest, lower and heavier
          cv.buffer = hall(c); wet.gain.value = 0.42 * dark; dry.gain.value = 1;
          src.connect(sh); sh.connect(lp); lp.connect(dry); lp.connect(cv); cv.connect(wet); dry.connect(g); wet.connect(g);
          me.wet = wet; me.lp = lp;
        } else n.connect(g);
        g.connect(an); an.connect(out0);
        const data = new Uint8Array(an.fftSize);
        const lvl = () => { an.getByteTimeDomainData(data); let s = 0; for (const v of data) s += ((v - 128) / 128) ** 2; return Math.min(1, Math.sqrt(s / data.length) * 4.5); };
        Object.assign(me, { src, g, level: lvl, rate: src.playbackRate.value, dark, dur: b.duration / src.playbackRate.value, t0: c.currentTime });
        const tick = onLevel ? setInterval(() => onLevel(lvl()), 40) : 0;
        talk(c.currentTime + me.dur + 0.2);
        src.onended = () => { clearInterval(tick); onLevel?.(null); if (letter === me) letter = null; setTimeout(() => { try { g.disconnect(); } catch { /* */ } }, 2500); ok(true); };
        me.end = () => { clearInterval(tick); onLevel?.(null); try { g.gain.setTargetAtTime(0.0001, c.currentTime, 0.03); src.stop(c.currentTime + 0.15); } catch { /* */ } };
        src.start();
        log.push({ who: "pip", id, rate: +me.rate.toFixed(3), dark, at: +c.currentTime.toFixed(2) }); if (log.length > 20) log.shift();
      }));
    }
    function stopLine() { const l = letter; letter = null; l?.end?.(); }

    return {
      say, vocal, line, stopLine, stop, url: (id, far) => url(id, far), has: (id) => Boolean(M.lines?.[id]),
      prefetch: (id) => { const u = url(id); if (u && ctx()) get(u); },
      get ready() { return Boolean(M.lines); }, load, log,
      state: () => ({
        playing: Object.values(playing).filter(Boolean).map((p) => ({ who: p.who, id: p.id, far: p.farRec ?? p.far, d: Math.round(p.P?.d ?? 0), f: +(p.P?.f ?? 0).toFixed(2), near: +(p.near?.gain?.value ?? 0).toFixed(3), farG: +(p.far?.gain?.value ?? 0).toFixed(3), lp: Math.round(p.lp?.frequency?.value ?? 0), wet: +(p.wet?.gain?.value ?? 0).toFixed(3), occ: +(p.P?.occ ?? 1).toFixed(3), occLp: Math.round(p.occLP?.frequency?.value ?? 0) })),
        letter: letter ? { id: letter.id, rate: letter.rate, dark: letter.dark } : null, buffers: buf.size,
      }),
      place,
    };
  }
  V.VoiceClips = { create, norm };
})(typeof window !== "undefined" ? window : globalThis);
