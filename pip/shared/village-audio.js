// The homestead's sounds: GrandPip's banjo song (a Karplus-Strong plucked string, properly twangy), the whistled
// version of the tune, the family's gibberish voices, the porch, the chores, the dog, and the day/night ambience
// (birds and a breeze, crickets, an owl, the hearth). Everything is soft, positive and major-key (Dayspring's sound
// rules), with a little random pitch and volume on every sound. Style-agnostic: both the new and old villages use it.
//   const va = Village.Audio.create({ volume: () => 0..1, muted: () => bool })
//   va.sfx(name, { x, y, k, lp })  va.voice(who, text, mood) → syllable timings  va.song.start()/stop()/playing
//   va.whistle()  va.ambience(phase, dt)  va.listener(x, y)  (distance falloff from Pip)
//   Background music (soft, ambient; its own volume, create({ music: () => 0..1 })): a slow warm pad in G with a few
//   music-box notes drifting over it, and now and then the theme (GrandPip's banjo tune) hummed slowly on the music box.
//   It steps right out of the way (fades to silence) whenever the banjo or Pip's whistle plays: the theme is the star.
//   (creator C73) The soundscape (assets/sounds/soundscape.json): setSoundscape({ director, zones, mix }) lets
//   shared/village-music.js pick the music's cue (its chords, the music box's melody, the bells; stingers on events) and
//   shared/village-ambience.js run the ambience zones (their beds on buses(), their one-shots through oneShot(): the
//   same mixer, tiers and caps); the mix's bus levels and snapshots (snapshot({ indoors, night })) multiply the player's
//   own mix; the music ducks under voices; a limiter on the master. With no soundscape set, everything is as before.
//   (creator C73.5) heard(fn) → off(): fn(name, { x, y, src, k, lp, tier }) for every sound that really plays (the
//   captions, shared/village-captions.js; a listener that throws is dropped quietly) · setMono(on): the game's sound
//   folded to one channel (the same in both ears), on the volume node itself, so whatever it's routed into gets mono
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
  // the sound's own random numbers (seeded by the clock, never drawing on Math.random): when the sounds are ready depends
  // on the machine (fetches, decoding), and drawing on the game's Math.random then would shift everything after it (the
  // critters, the golden pictures' start frame); the game's own sequence stays the game's
  const arnd = (() => { let s = (Date.now() ^ 0x5bd1e995) >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
  const rnd = (a, b) => a + arnd() * (b - a);
  // recorded sounds live in ../sounds/ next to this file's folder (sounds.json lists them; CREDITS.md says where they're from)
  const SOUND_BASE = (() => { try { const src = root.document?.currentScript?.src; return src ? new URL("../sounds/", src).href : "sounds/"; } catch { return "sounds/"; } })();
  const pick = (a) => a[Math.floor(arnd() * a.length)];
  const vary = (f, k = 0.04) => f * (1 + rnd(-k, k));

  // ---- note names → Hz
  const NOTE = {}; { const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]; for (let o = 1; o <= 7; o++) names.forEach((n, i) => { NOTE[n + o] = 440 * Math.pow(2, (o - 4) + (i - 9) / 12); }); }

  // ---- the banjo song (the game's theme): G major, 132 BPM, 10 bars (about 18 s). A punchy, video-game-style hook:
  //      "da-DUM, da-DAAH-da-da" with a skip on the third eighth, answered and lifted to C, left hanging on A over D; the
  //      hook again, a climbing run up to a high-D climax, a turn on D, and a bright little arpeggio "ta-da" to finish.
  //      Melody over a forward roll, bass on 1 and 3
  const BPM = 132, EIGHTH = 60 / BPM / 2;
  // melody bars: [note, eighths] ("R" = rest)
  const MEL = [
    [["D5", 1], ["G5", 1], ["R", 1], ["G5", 1], ["B5", 2], ["A5", 1], ["G5", 1]],
    [["E5", 1], ["D5", 1], ["R", 1], ["B4", 1], ["D5", 4]],
    [["E5", 1], ["G5", 1], ["R", 1], ["G5", 1], ["C6", 2], ["B5", 1], ["A5", 1]],
    [["G5", 1], ["F#5", 1], ["R", 1], ["D5", 1], ["A5", 4]],
    [["D5", 1], ["G5", 1], ["R", 1], ["G5", 1], ["B5", 2], ["A5", 1], ["G5", 1]],
    [["E5", 1], ["D5", 1], ["R", 1], ["C5", 1], ["E5", 2], ["G5", 2]],
    [["F#5", 1], ["G5", 1], ["A5", 1], ["B5", 1], ["A5", 1], ["G5", 1], ["F#5", 1], ["D5", 1]],
    [["G5", 2], ["R", 1], ["G5", 1], ["D6", 4]],
    [["A5", 1], ["B5", 1], ["A5", 1], ["F#5", 1], ["D5", 1], ["F#5", 1], ["A5", 2]],
    [["G5", 1], ["D5", 1], ["B4", 1], ["D5", 1], ["G5", 2], ["R", 2]],
  ];
  const CHORDS = ["G", "G", "C", "D", "G", "C", "D", "G", "D", "G"];
  // a forward roll (thumb, index, middle) on each chord, with the banjo's high G drone string
  const ROLL = { G: ["G3", "D4", "G4", "B3", "D4", "G4", "G3", "D4"], C: ["C4", "E4", "G4", "C4", "E4", "G4", "C4", "E4"], D: ["D4", "F#4", "A4", "D4", "F#4", "A4", "D4", "F#4"] };
  const BASS = { G: ["G2", "D2"], C: ["C3", "G2"], D: ["D2", "A2"] };
  const SONG_LEN = MEL.length * 8 * EIGHTH;
  // ---- GrandPip's other two banjo tunes (shared/village-tunes.js: the same banjo voice, each its own melody, harmony,
  // meter and speed); "theme" is always the one above. song.start({ tune }) picks one; the box and the whistle are theme-only.
  const TUNES = { theme: { id: "theme", name: "Homestead Hoedown", meter: "4/4", bpm: BPM, key: "G major", style: "roll", epb: 8, eighth: EIGHTH, mel: MEL, chords: CHORDS, roll: ROLL, bass: BASS, drone: "G4", melVol: 0.24, melLen: 1.2 } };
  for (const t of (V.Tunes?.list ?? [])) TUNES[t.id] = { epb: 8, melVol: 0.24, melLen: 1.2, ...t, eighth: 60 / t.bpm / 2 };
  for (const t of Object.values(TUNES)) t.len = t.mel.length * t.epb * t.eighth;

  function create({ volume = () => 0.7, muted = () => false, music: musicLevel = () => 0.5 } = {}) {
    const AU = { ctx: null, master: null, noise: null, songBus: null, ambBus: null, musicBus: null, ks: root.Pip?.LRU ? new root.Pip.LRU("audio.pluck", 48) : new Map(), lx: 0, ly: 0 };   // (ks: the plucked strings' buffers, ~0.2 MB each, keyed by pitch: a capped LRU — every banjo note varies its pitch a hair, so an open Map grew by a buffer a few notes all day long: the map editor's P13 soak found ~10 MB in 12 minutes)
    // the player's own mix (a settings menu): sound effects (the tiers), the ambience beds, the theme song; 0..1 each
    const UMIX = { sfx: 1, amb: 1, song: 1, voice: 1 }, mixG = {};
    // (creator C73) the designer's mix (soundscape.json mix): bus levels x the snapshots that hold now (indoors, night),
    // over the player's own (UMIX); ducking (the music under voices; the music box under the banjo: 0); the limiter
    const MIXD = { buses: {}, snaps: {}, on: {}, duck: { voice: 1, song: 0 }, limiter: null };
    const mixK = (k) => { let v = MIXD.buses[k] ?? 1; for (const [s, on] of Object.entries(MIXD.on)) if (on) v *= MIXD.snaps[s]?.[k] ?? 1; return v; };
    function applyLimiter() { const L = MIXD.limiter, c = AU.ctx; if (!AU.lim || !c) return; const on = Boolean(L?.on); AU.lim.threshold.setValueAtTime(on ? Math.max(-12, Math.min(0, L.threshold ?? -3)) : 0, c.currentTime); AU.lim.ratio.setValueAtTime(on ? 20 : 1, c.currentTime); }
    const mixNode = (k) => { const g = AU.ctx.createGain(); g.gain.value = UMIX[k]; g.connect(AU.master); mixG[k] = g; return g; };
    function ac() {
      if (!AU.ctx) {
        const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return null;
        // AU.vol: the game's volume and mute (everything) · AU.master: the WORLD (every bus below; faded to silence while a
        // cutscene has the stage: focus()) · AU.cutBus: the cutscene's own sounds (cutscene.js via raw(), sfx/thunder { cut })
        AU.ctx = new AC(); AU.vol = AU.ctx.createGain(); AU.vol.connect(AU.ctx.destination);
        // (creator C73: the limiter, in front of the volume (the line above stays as it is: Dayspring routes AU.vol into its
        // own sound chain there), transparent until the mix turns it on: setSoundscape)
        AU.lim = AU.ctx.createDynamicsCompressor ? AU.ctx.createDynamicsCompressor() : null;
        if (AU.mono) { AU.vol.channelCount = 1; AU.vol.channelCountMode = "explicit"; AU.vol.channelInterpretation = "speakers"; }   // (C73.5: mono, chosen before the sound woke)
        if (AU.lim) { AU.lim.threshold.value = 0; AU.lim.ratio.value = 1; AU.lim.knee.value = 0; AU.lim.attack.value = 0.003; AU.lim.release.value = 0.12; AU.lim.connect(AU.vol); applyLimiter(); }
        AU.master = AU.ctx.createGain(); AU.master.connect(AU.lim ?? AU.vol); AU.cutBus = AU.ctx.createGain(); AU.cutBus.connect(AU.lim ?? AU.vol);
        // (the song goes through a low-pass: wide open on the porch, muffled when GrandPip plays indoors: song.setMuffle)
        AU.songBus = AU.ctx.createGain(); AU.songLP = AU.ctx.createBiquadFilter(); AU.songLP.type = "lowpass"; AU.songLP.frequency.value = 20000; AU.songLP.Q.value = 0.5;
        // (then where the banjo is from Pip, through walls and floors: song.setSpace, set by shared/village-hearing.js)
        AU.songOcc = AU.ctx.createGain(); AU.songOccLP = AU.ctx.createBiquadFilter(); AU.songOccLP.type = "lowpass"; AU.songOccLP.frequency.value = 20000; AU.songOccLP.Q.value = 0.5;
        AU.songBus.connect(AU.songLP); AU.songLP.connect(AU.songOcc); AU.songOcc.connect(AU.songOccLP); AU.songOccLP.connect(mixNode("song"));
        AU.ambBus = AU.ctx.createGain(); AU.ambBus.gain.value = 0.8; AU.ambBus.connect(mixNode("amb"));
        // the beds by where they are: outdoors (wind, rain, crickets, the breeze: quiet and dull from inside), indoors
        // (the hearth: by the fire it's clear, outside only through the glass), and the rain on the roof and windows (a
        // softer, filtered patter heard only from inside). Levels: setSpace() (village-hearing.js), ramped only on change.
        { const c = AU.ctx;
          AU.bedOut = c.createGain(); AU.bedOutLP = c.createBiquadFilter(); AU.bedOutLP.type = "lowpass"; AU.bedOutLP.frequency.value = 20000; AU.bedOutLP.Q.value = 0.5;
          AU.bedOut.connect(AU.bedOutLP); AU.bedOutLP.connect(AU.ambBus);
          AU.bedIn = c.createGain(); AU.bedInLP = c.createBiquadFilter(); AU.bedInLP.type = "lowpass"; AU.bedInLP.frequency.value = 20000; AU.bedInLP.Q.value = 0.5;
          AU.bedIn.connect(AU.bedInLP); AU.bedInLP.connect(AU.ambBus);
          AU.bedRoof = c.createGain(); AU.bedRoof.gain.value = 0.0001; const hp = c.createBiquadFilter(), lp = c.createBiquadFilter();
          hp.type = "highpass"; hp.frequency.value = 900; lp.type = "lowpass"; lp.frequency.value = 3800; lp.Q.value = 0.4;
          AU.bedRoof.connect(hp); hp.connect(lp); lp.connect(AU.ambBus); }
        // the music: its own bus (starts silent, fades in), with a soft echo for a bit of space
        AU.musicBus = AU.ctx.createGain(); AU.musicBus.gain.value = 0.0001; AU.musicBus.connect(AU.master);
        // the mixer's tier channels: up-front sounds, the middle (family and pets), soft details (the beds use ambBus)
        AU.voiceBus = mixNode("voice");   // (the family's recorded lines and Pip's letter: shared/village-voices.js)
        AU.tier = {}; mixNode("sfx"); for (const t of ["front", "middle", "detail"]) { const g = AU.ctx.createGain(); g.gain.value = 1; g.connect(mixG.sfx); AU.tier[t] = g; }
        loadSamples();
        { const d = AU.ctx.createDelay(1.5), fb = AU.ctx.createGain(), lp = AU.ctx.createBiquadFilter(), wet = AU.ctx.createGain();
          d.delayTime.value = 0.46; fb.gain.value = 0.32; lp.type = "lowpass"; lp.frequency.value = 1800; wet.gain.value = 0.35;
          AU.musicBus.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(AU.master); }
        const b = AU.ctx.createBuffer(1, AU.ctx.sampleRate, AU.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = arnd() * 2 - 1; AU.noise = b;
      }
      if (AU.ctx.state === "suspended" && !AU.held) AU.ctx.resume().catch(() => {});
      AU.vol.gain.value = muted() ? 0 : Math.max(0, Math.min(1.3, volume()));
      if (AU.held) AU.vol.gain.value = 0;
      return AU.ctx;
    }
    const unlock = () => ac();
    // distance falloff from where Pip is (things far away are quieter; never silent)
    const fall = (x, y) => (x == null ? 1 : Math.max(0.15, 1 - Math.hypot(x - AU.lx, (y - AU.ly) * 1.3) / 320));
    // where a sound is heard from: with shared/village-hearing.js installed (setHearing), every source knows whether it's
    // outdoors or indoors (which floor, which room) and Pip is the listener: { k (distance × walls), occ (the walls
    // alone), lp (Hz, 0 = open), wet (a little room), d, dx, drop (ignore the caller's own "behind the wall" lp) }.
    // Without it: the plain distance falloff, as before. o: { name, tier, src (an npc id), out (an outdoor ambience
    // sound: no place, just outside), kind ("voice" | "song"), loud }
    const hear = (x, y, o = {}) => {
      const h = AU.hearing?.hear ? AU.hearing.hear(x, y, o) : null;
      return h ?? { k: o.out ? 1 : fall(x, y), occ: 1, lp: 0, wet: 0, d: 0, dx: 0, drop: false };
    };
    // a small, soft room (indoors): one shared convolver the occluded/indoor one-shots send a little to (made once)
    function roomIn() {
      if (AU.room) return AU.room;
      const c = AU.ctx, n = Math.floor(c.sampleRate * 0.55), b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { lp += 0.35 * ((arnd() * 2 - 1) - lp); d[i] = lp * Math.pow(1 - i / n, 3) * 0.9; } }
      const cv = c.createConvolver(), g = c.createGain(); cv.buffer = b; g.gain.value = 0.6; cv.connect(g); g.connect(mixG.sfx ?? AU.master);
      return (AU.room = cv);
    }
    // a one-shot through the walls: its own low-pass (and a send to the room), disconnected when it's long done (bounded)
    function via(bus, H) {
      const muff = H.lp > 0 && H.lp < 15000, wet = H.wet > 0.005;
      if (!muff && !wet) return bus;
      const c = AU.ctx, f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = muff ? H.lp : 20000; f.Q.value = 0.6; f.connect(bus);
      let w = null; if (wet) { w = c.createGain(); w.gain.value = H.wet; f.connect(w); w.connect(roomIn()); }
      setTimeout(() => { try { f.disconnect(); w?.disconnect(); } catch { /* */ } }, 9000);
      return f;
    }
    // the family's recorded lines (shared/village-voices.js, sounds/voices.json): a line with a clip plays it (positional:
    // near/far by the speaker's distance to Pip, and through the walls by hear()) instead of the chirps; Pip's letter too
    const clips = V.VoiceClips ? V.VoiceClips.create({ ctx: () => ac(), bus: () => (AU.voiceBus ?? AU.master), base: SOUND_BASE, listener: () => [AU.lx, AU.ly], hear: (x, y, o) => (AU.hearing?.hear ? AU.hearing.hear(x, y, o) : null), talk: (u) => { AU.talkUntil = Math.max(AU.talkUntil ?? 0, u); } }) : null;

    function tone({ type = "triangle", f0 = 440, f1 = null, dur = 0.1, vol = 0.1, delay = 0, lp = null, bp = null, q = 4, vib = 0, vibD = 0.04, bus = null, attack = 0.012 }) {
      const c = ac(); if (!c) return; const t = c.currentTime + delay;
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * vibD; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let n = o; if (bp) { const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = bp; f.Q.value = q; n.connect(f); n = f; } if (lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; n.connect(f); n = f; }
      n.connect(g); g.connect(bus ?? AU.route ?? AU.master); o.start(t); o.stop(t + dur + 0.05);
    }
    function noise({ dur = 0.08, vol = 0.1, type = "bandpass", f0 = 1000, f1 = null, q = 1, delay = 0, bus = null, attack = 0.006 }) {
      const c = ac(); if (!c) return; const t = c.currentTime + delay;
      const s = c.createBufferSource(); s.buffer = AU.noise; s.loop = dur > 0.9; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(bus ?? AU.route ?? AU.master); s.start(t, arnd() * 0.3); s.stop(t + dur + 0.05);
    }
    // Karplus-Strong: a burst of noise through a short, slightly lossy delay line (computed once per pitch, then cached)
    function ksBuffer(freq, bright = 0.5, len = 1.3) {
      const c = ac(); if (!c) return null;
      const key = Math.round(freq * 10) + "|" + bright + "|" + len; if (AU.ks.has(key)) return AU.ks.get(key);
      const sr = c.sampleRate, n = Math.floor(sr * len), b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
      const P = Math.max(2, Math.round(sr / freq)), line = new Float32Array(P);
      for (let i = 0; i < P; i++) line[i] = (arnd() * 2 - 1) * (i < P * bright ? 1 : 0.4);
      // the pluck position (a comb notch) gives the banjo its nasal twang
      for (let i = P - 1; i > 0; i--) line[i] = line[i] - 0.55 * line[Math.max(0, i - Math.floor(P / 7))];
      let idx = 0; const damp = 0.4985 + Math.min(0.0012, freq / 2e6);
      for (let i = 0; i < n; i++) {
        const nx = (idx + 1) % P, v = line[idx];
        line[idx] = damp * (v + line[nx]); d[i] = v; idx = nx;
      }
      // a quick "head" ring (the banjo's drum skin): a short high band burst mixed into the attack
      for (let i = 0; i < Math.min(n, sr * 0.025); i++) d[i] += (arnd() * 2 - 1) * 0.25 * (1 - i / (sr * 0.025));
      AU.ks.set(key, b); return b;
    }
    function pluck(freq, { vol = 0.2, delay = 0, bright = 0.55, bus = null, len = 1.2 } = {}) {
      const c = ac(); if (!c) return; const buf = ksBuffer(freq, bright, len); if (!buf) return;
      const t = c.currentTime + delay, s = c.createBufferSource(), g = c.createGain(), hp = c.createBiquadFilter(), pk = c.createBiquadFilter();
      s.buffer = buf; hp.type = "highpass"; hp.frequency.value = 140; pk.type = "peaking"; pk.frequency.value = 2400; pk.gain.value = 5; pk.Q.value = 1.2;
      g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0.0001, t + len * 0.6, len * 0.25);
      s.connect(hp); hp.connect(pk); pk.connect(g); g.connect(bus ?? AU.route ?? AU.master); s.start(t); s.stop(t + len);
    }

    // ---- the song (scheduled a little ahead, bar by bar)
    const song = { playing: false, t0: 0, nextBar: 0, timer: 0, onBeat: null, onEnd: null, gain: 1, whistle: false, bars: MEL.length };
    song.T = TUNES.theme;
    // (testing: song.logOn = true keeps the last notes scheduled, { at: s from the song's start, bar, n, part }; bounded)
    song.log = []; song.logOn = false;
    const logNote = (at, bar, n, part) => { if (!song.logOn) return; song.log.push({ at: +(at - song.t0).toFixed(3), bar, n, part }); if (song.log.length > 600) song.log.splice(0, song.log.length - 600); };
    function scheduleBar(i, at) {
      const c = AU.ctx, bus = AU.songBus, T = song.T, E = T.eighth, ch = T.chords[i];
      const tOff = at - c.currentTime;
      // melody: brighter and louder; the roll sits underneath ("^A5": a hammer-on, a quick grace a whole step below)
      let e = 0;
      for (const [n0, len] of T.mel[i]) {
        if (n0 !== "R") {
          const grace = n0[0] === "^", n = grace ? n0.slice(1) : n0, d = tOff + e * E;
          if (grace) pluck(NOTE[n] * Math.pow(2, -2 / 12), { vol: T.melVol * 0.6, delay: d, bright: 0.6, bus, len: 0.12 });
          pluck(vary(NOTE[n], 0.002), { vol: T.melVol, delay: d + (grace ? 0.05 : 0), bright: 0.7, bus, len: T.melLen }); logNote(at + e * E, i, n0, "mel");
          // (the slow waltz: a long note is kept ringing with a soft re-pluck halfway, the banjo player's tremolo)
          if (T.style === "waltz" && len >= 3) pluck(NOTE[n], { vol: T.melVol * 0.42, delay: d + Math.floor(len / 2) * E, bright: 0.55, bus, len: T.melLen });
        }
        e += len;
      }
      const R = T.roll[ch], bass = T.bass[ch];
      if (T.style === "waltz") {
        // oom-pah-pah: the bass on 1, the chord brushed on 2 and 3, a soft arpeggio rippling between
        tone({ type: "sine", f0: NOTE[bass[i % 2]], dur: 0.7, vol: 0.18, delay: tOff, lp: 380, bus, attack: 0.008 });
        for (const k of [2, 4]) R.slice(0, 3).forEach((n, j) => pluck(NOTE[n], { vol: 0.05, delay: tOff + k * E + j * 0.018, bright: 0.4, bus, len: 1.0 }));
        for (const k of [1, 3, 5]) pluck(NOTE[R[(k + 1) / 2 + 2] ?? R[0]], { vol: 0.04, delay: tOff + k * E + 0.004, bright: 0.45, bus, len: 1.1 });
        for (const k of [0, 2, 4]) noise({ dur: 0.03, vol: k ? 0.014 : 0.026, type: "lowpass", f0: 500, delay: tOff + k * E, bus });
        logNote(at, i, ch, "chord");
        return;
      }
      const reel = T.style === "reel";
      R.forEach((n, k) => { if (reel || k % 2 === 1 || arnd() < 0.8) pluck(NOTE[n], { vol: (reel ? 0.068 : 0.075) + (k === 0 ? 0.03 : 0), delay: tOff + k * E + 0.004, bright: reel ? 0.55 : 0.45, bus, len: reel ? 0.5 : 0.8 }); });
      if (i % 2 === 0 || reel) pluck(NOTE[T.drone], { vol: 0.04, delay: tOff + 7 * E, bright: 0.4, bus, len: 0.5 });   // the 5th string drone
      // the upright bass on 1 and 3, a foot-tap tick on every beat
      for (const [k, n] of [[0, bass[0]], [4, bass[1]]]) tone({ type: "sine", f0: NOTE[n], dur: reel ? 0.22 : 0.32, vol: 0.2, delay: tOff + k * E, lp: 400, bus, attack: 0.006 });
      for (let b = 0; b < 4; b++) noise({ dur: 0.03, vol: 0.035, type: "lowpass", f0: 600, delay: tOff + b * 2 * E, bus });
      // the breakdown's chop: a damped chord "chk" on the off-beats (2 and 4), the driving bluegrass backbeat
      if (reel) for (const k of [2, 6]) { noise({ dur: 0.05, vol: 0.05, type: "bandpass", f0: 1800, q: 1.2, delay: tOff + k * E, bus }); R.slice(0, 3).forEach((n) => pluck(NOTE[n], { vol: 0.03, delay: tOff + k * E, bright: 0.3, bus, len: 0.09 })); }
      logNote(at, i, ch, "chord");
    }
    function songTick() {
      if (!song.playing || !AU.ctx) return;
      const c = AU.ctx;
      const BAR = song.T.epb * song.T.eighth;
      while (song.nextBar < song.bars && song.t0 + song.nextBar * BAR < c.currentTime + 0.6) {
        const at = song.t0 + song.nextBar * BAR;
        if (song.whistle) scheduleWhistleBar(song.nextBar, at);
        else {
          if (song.box) scheduleBoxBar(song.nextBar, at); else scheduleBar(song.nextBar, at);
          // Pip dancing along: he whistles the tune with it (straight to the speakers, soft, not GrandPip's distance)
          if (song.pipAlong) scheduleWhistleBar(song.nextBar, at, AU.master, 0.7);
        }
        song.nextBar++;
      }
      if (song.nextBar >= song.bars && c.currentTime > song.t0 + song.bars * BAR + 0.3) { song.playing = false; const f = song.onEnd; song.onEnd = null; f?.(); return; }
      song.timer = setTimeout(songTick, 120);
    }
    song.start = ({ whistle = false, box = false, onEnd = null, tune = "theme" } = {}) => {
      song.box = box;
      // (the music box and Pip's whistle only know the theme; GrandPip's banjo can play any of the three)
      song.T = (!box && !whistle && TUNES[tune]) || TUNES.theme; song.tune = song.T.id;
      if (!whistle) song.bars = song.T.mel.length; else song.bars = Math.min(song.bars, MEL.length);
      if (song.logOn) song.log.length = 0;
      const c = ac(); if (!c) { song.playing = true; song.whistle = whistle; song.t0 = performance.now() / 1000; song.onEnd = onEnd; song.fake = true; setTimeout(() => { if (song.fake) { song.playing = false; song.fake = false; onEnd?.(); } }, song.bars * song.T.epb * song.T.eighth * 1000); return; }
      clearTimeout(song.timer); song.playing = true; song.whistle = whistle; song.t0 = c.currentTime + 0.12; song.nextBar = 0; song.onEnd = onEnd;
      if (AU.musicBus) { AU.musicBus.gain.cancelScheduledValues(c.currentTime); AU.musicBus.gain.setTargetAtTime(0.0001, c.currentTime, 0.12); mus.level = 0; }
      AU.songBus.gain.cancelScheduledValues(c.currentTime); AU.songBus.gain.setValueAtTime(song.gain, c.currentTime); AU.songBus.gain._rampTo = null; songTick();
    };
    song.stop = () => { clearTimeout(song.timer); song.fake = false; if (song.playing && AU.ctx) { AU.songBus.gain.cancelScheduledValues(AU.ctx.currentTime); AU.songBus.gain.setTargetAtTime(0.0001, AU.ctx.currentTime, 0.08); AU.songBus.gain._rampTo = null; setTimeout(() => AU.songBus && AU.songBus.gain.setValueAtTime(song.gain, AU.ctx.currentTime), 400); } song.playing = false; song.onEnd = null; };
    // where in the song we are (for the head bob, the foot tap and the music notes): beats since the start
    song.beat = () => { if (!song.playing) return -1; const now = AU.ctx && !song.fake ? AU.ctx.currentTime : performance.now() / 1000; return Math.max(0, (now - song.t0) / (2 * song.T.eighth)); };
    song.length = SONG_LEN; song.setGain = (g) => { song.gain = g; if (AU.songBus && AU.ctx && song.playing) ramp(AU.songBus.gain, g, 0.1, AU.ctx); };   // (per frame: ramp() schedules only on a change)
    // indoors: the song through the walls (a low cutoff, Hz); 20000 = the open porch
    song.setMuffle = (hz) => { if (AU.songLP && AU.ctx) ramp(AU.songLP.frequency, Math.max(200, Math.min(20000, hz)), 0.15, AU.ctx); };
    // where the banjo is from Pip (village-hearing.js, a few times a second): g = level, hz = through-the-wall low-pass
    song.setSpace = (g, hz = 20000) => { if (!AU.songOcc || !AU.ctx) return; ramp(AU.songOcc.gain, Math.max(0.0001, Math.min(1.2, g)), 0.13, AU.ctx); ramp(AU.songOccLP.frequency, Math.max(200, Math.min(20000, hz || 20000)), 0.13, AU.ctx); };
    song.tunes = TUNES;
    // the theme as the background music plays it: the melody on the music box, a soft chord pad, a warm bass, a little
    // arpeggio on the off-beats (same tune, same tempo, same beat as GrandPip's banjo, so everyone dances the same)
    const TRIAD = { G: ["G3", "B3", "D4"], C: ["C3", "E3", "G3"], D: ["D3", "F#3", "A3"] };
    function scheduleBoxBar(i, at) {
      const c = AU.ctx, tOff = at - c.currentTime, bus = AU.songBus, ch = CHORDS[i]; let e = 0;
      for (const [n, len] of MEL[i]) { if (n !== "R") bell(NOTE[n], at + e * EIGHTH, 0.075, bus); e += len; }
      TRIAD[ch].forEach((n, k) => pad(NOTE[n], at, 8 * EIGHTH, 0.022 - k * 0.004, bus));
      for (const [k, n] of [[0, BASS[ch][0]], [4, BASS[ch][1]]]) tone({ type: "sine", f0: NOTE[n] * 2, dur: 0.6, vol: 0.08, delay: tOff + k * EIGHTH, lp: 500, bus, attack: 0.01 });
      ROLL[ch].forEach((n, k) => { if (k % 2 === 1) bell(NOTE[n] * 2, at + k * EIGHTH, 0.016, bus); });
    }
    // whistled: the melody only, an octave up, a pure tone with a gentle vibrato and the notes sliding up into place
    function scheduleWhistleBar(i, at, wbus = AU.songBus, wk = 1) {
      const c = AU.ctx, tOff = at - c.currentTime; let e = 0;
      for (const [n, len] of MEL[i]) {
        if (n !== "R") { const f = NOTE[n]; tone({ type: "sine", f0: f * 0.94, f1: f, dur: len * EIGHTH * 0.95, vol: 0.06 * wk, delay: tOff + e * EIGHTH, vib: 5.5, vibD: 0.012, bus: wbus, attack: 0.03 }); noise({ dur: len * EIGHTH * 0.9, vol: 0.006 * wk, type: "bandpass", f0: f, q: 8, delay: tOff + e * EIGHTH, bus: wbus }); }
        e += len;
      }
    }
    // Pip whistles just the A section (8 bars, about 15 s)
    const whistle = (onEnd, bars = MEL.length) => { song.bars = bars; song.start({ whistle: true, onEnd: () => { song.bars = MEL.length; onEnd?.(); } }); };

    // ---- voices: gibberish blips (like Pip's), one sound per character
    const VOICES = {
      grandpip: { type: "square", p: 175, len: 0.13, lp: 1300, vib: 7, vibD: 0.05, crackle: true, gap: 0.16 },
      mom: { type: "triangle", p: 340, len: 0.095, lp: 2600, sing: true, gap: 0.11 },
      pip: { type: "square", p: 430, len: 0.085, lp: 2400, gap: 0.1 },
    };
    const MOOD_SHIFT = { happy: 1.08, excited: 1.18, angry: 0.92, sad: 0.9, tired: 0.85, laugh: 1.12, grumpy: 0.88, dreamy: 1.02, scold: 1.0 };
    function voice(who, text, mood = "neutral", { x = null, y = null, src = null } = {}) {
      if (who !== "pip" && clips && ac()) { const cl = clips.say(who, text, { x, y, src }); if (cl) return cl; }
      const H = who === "pip" ? null : hear(x, y, { kind: "voice", src: src?.id ?? null, who, loud: who === "mom" && /!\s*$/.test(String(text)) });
      const v = VOICES[who] ?? VOICES.pip, k = H ? H.k : fall(x, y), vbus = H && ac() ? via(AU.voiceBus ?? AU.master, H) : null;
      if (H && k < 0.01) return (String(text).toLowerCase().match(/[aeiouy]+/g) || ["a"]).slice(0, 8).map((g, i) => ({ t: i * 0.18, dur: 0.13 }));   // (too far through the walls to hear: the mouth still moves)
      const groups = (String(text).toLowerCase().match(/[aeiouy]+/g) || ["a"]).slice(0, who === "grandpip" ? 8 : 10);
      const out = []; let t = 0; const base = v.p * (MOOD_SHIFT[mood] ?? 1);
      groups.forEach((g, i) => {
        const contour = v.sing ? 1 + 0.12 * Math.sin(i * 1.3) : 1 + rnd(-0.05, 0.05);
        const end = i === groups.length - 1 && /\?$/.test(text) ? 1.25 : i === groups.length - 1 && /!$/.test(text) ? 1.1 : 1;
        const f = vary(base * contour, 0.05), d = v.len * (g.length > 1 ? 1.4 : 1) * (mood === "tired" ? 1.3 : 1);
        tone({ type: v.type, f0: f, f1: f * (end > 1 ? end : 0.94), dur: d, vol: 0.05 * k, delay: t, lp: v.lp, vib: v.vib ?? 0, vibD: v.vibD ?? 0.04, bus: vbus });
        if (v.crackle) noise({ dur: d * 0.8, vol: 0.012 * k, type: "bandpass", f0: 1800, q: 3, delay: t, bus: vbus });
        out.push({ t, dur: d }); t += d + v.gap * rnd(0.85, 1.15); if (AU.ctx) AU.talkUntil = Math.max(AU.talkUntil ?? 0, AU.ctx.currentTime + t + 0.2);
      });
      return out;
    }
    // laughs: "ha-ha-ha" in the character's voice
    function laugh(who, { x, y, n = 4 } = {}) {
      if (clips && ac()) { const cl = clips.vocal(who, "laugh", { x, y }); if (cl) return cl; }
      const H = who === "pip" ? null : hear(x, y, { kind: "voice", who }), v = VOICES[who] ?? VOICES.pip, k = H ? H.k : fall(x, y), out = [], vbus = H && ac() ? via(AU.voiceBus ?? AU.master, H) : null;
      for (let i = 0; i < n; i++) { const f = v.p * (1.15 - i * 0.04) * rnd(0.97, 1.03), t = i * 0.15; if (k >= 0.01) { tone({ type: v.type, f0: f, f1: f * 0.85, dur: 0.1, vol: 0.05 * k, delay: t, lp: v.lp, bus: vbus }); noise({ dur: 0.07, vol: 0.02 * k, f0: 1400, delay: t, bus: vbus }); } out.push({ t, dur: 0.1 }); }
      return out;
    }

    // ---- sound effects (x, y: where it happens, for the falloff)
    const SFX = {
      chairCreak: (k) => { const f = rnd(110, 135); tone({ type: "triangle", f0: f, f1: f * 0.9, dur: 0.35, vol: 0.014 * k, lp: 420, attack: 0.06 }); noise({ dur: 0.25, vol: 0.006 * k, type: "lowpass", f0: 500, attack: 0.05 }); },
      creak: (k) => { const f = rnd(300, 360); tone({ type: "sawtooth", f0: f, f1: f * 1.18, dur: 0.22, vol: 0.022 * k, bp: 900, q: 6 }); },
      creakBack: (k) => { const f = rnd(330, 380); tone({ type: "sawtooth", f0: f, f1: f * 0.86, dur: 0.2, vol: 0.018 * k, bp: 850, q: 6 }); },
      step: (k) => { noise({ dur: 0.04, vol: 0.03 * k, type: "lowpass", f0: rnd(700, 1000) }); tone({ type: "triangle", f0: rnd(120, 150), f1: 80, dur: 0.035, vol: 0.025 * k }); },
      clunk: (k) => { tone({ type: "sine", f0: rnd(150, 170), f1: 95, dur: 0.14, vol: 0.12 * k }); noise({ dur: 0.05, vol: 0.05 * k, type: "lowpass", f0: 900 }); tone({ type: "triangle", f0: rnd(392, 420), dur: 0.06, vol: 0.02 * k, delay: 0.01 }); },
      cane: (k) => { tone({ type: "triangle", f0: rnd(780, 860), f1: 600, dur: 0.04, vol: 0.03 * k }); noise({ dur: 0.02, vol: 0.02 * k, f0: 2400 }); },
      door: (k) => { tone({ type: "sawtooth", f0: 260, f1: 410, dur: 0.45, vol: 0.02 * k, bp: 800, q: 7 }); tone({ type: "sawtooth", f0: 410, f1: 330, dur: 0.25, vol: 0.015 * k, bp: 900, q: 7, delay: 0.42 }); },
      latch: (k) => { tone({ type: "square", f0: 1200, f1: 900, dur: 0.03, vol: 0.03 * k, lp: 3000 }); noise({ dur: 0.04, vol: 0.04 * k, f0: 3000, q: 2, delay: 0.02 }); },
      shutter: (k) => { tone({ type: "triangle", f0: 330, f1: 220, dur: 0.06, vol: 0.06 * k }); noise({ dur: 0.05, vol: 0.05 * k, f0: 1500, q: 2 }); tone({ type: "triangle", f0: 294, f1: 196, dur: 0.06, vol: 0.05 * k, delay: 0.12 }); },
      swish: (k) => noise({ dur: 0.2, vol: 0.035 * k, type: "bandpass", f0: 2600, f1: 1400, q: 1.2, attack: 0.05 }),
      trickle: (k) => { for (let i = 0; i < 5; i++) tone({ type: "sine", f0: rnd(1400, 2600), f1: rnd(900, 1400), dur: 0.05, vol: 0.012 * k, delay: i * rnd(0.05, 0.09) }); noise({ dur: 0.5, vol: 0.012 * k, f0: 3200, q: 1.5 }); },
      steam: (k) => tone({ type: "sine", f0: 1568, f1: 2093, dur: 0.5, vol: 0.012 * k, vib: 6, attack: 0.15 }),
      tsk: (k) => { noise({ dur: 0.03, vol: 0.06 * k, type: "highpass", f0: 3800 }); noise({ dur: 0.03, vol: 0.06 * k, type: "highpass", f0: 3800, delay: 0.14 }); },
      match: (k) => { noise({ dur: 0.18, vol: 0.06 * k, type: "highpass", f0: 2400, f1: 5000 }); noise({ dur: 0.35, vol: 0.02 * k, type: "bandpass", f0: 700, delay: 0.15 }); },
      puff: (k) => { noise({ dur: 0.18, vol: 0.03 * k, type: "lowpass", f0: 600, f1: 300 }); tone({ type: "sine", f0: 220, f1: 180, dur: 0.1, vol: 0.02 * k }); },
      cough: (k) => { noise({ dur: 0.12, vol: 0.07 * k, type: "bandpass", f0: rnd(500, 700), q: 2 }); tone({ type: "square", f0: rnd(150, 175), f1: 120, dur: 0.1, vol: 0.03 * k, lp: 900 }); },
      wheeze: (k) => tone({ type: "sawtooth", f0: 520, f1: 660, dur: 0.4, vol: 0.012 * k, bp: 1200, q: 5, attack: 0.1 }),
      grumble: (k) => { for (let i = 0; i < 4; i++) tone({ type: "square", f0: rnd(118, 135), f1: 110, dur: 0.11, vol: 0.03 * k, lp: 700, delay: i * 0.12 }); },
      chomp: (k) => { noise({ dur: 0.06, vol: 0.08 * k, type: "lowpass", f0: 1100 }); tone({ type: "triangle", f0: 196, f1: 130, dur: 0.06, vol: 0.06 * k }); },
      bigChomp: (k) => { noise({ dur: 0.12, vol: 0.14 * k, type: "lowpass", f0: 1300, f1: 500 }); tone({ type: "sine", f0: 165, f1: 82, dur: 0.16, vol: 0.18 * k }); tone({ type: "triangle", f0: 784, f1: 1047, dur: 0.1, vol: 0.03 * k, delay: 0.15 }); },
      crunch: (k) => { for (let i = 0; i < 3; i++) noise({ dur: 0.03, vol: 0.05 * k, f0: rnd(1500, 3000), q: 2, delay: i * 0.04 }); },
      whoosh: (k) => noise({ dur: 0.3, vol: 0.05 * k, f0: 500, f1: 2400, q: 2, attack: 0.08 }),
      arf: (k) => { tone({ type: "square", f0: vary(560), f1: 420, dur: 0.09, vol: 0.05 * k, lp: 2200 }); noise({ dur: 0.06, vol: 0.03 * k, f0: 1200, q: 2 }); },
      // a hound's howl: a long, rising-then-falling wail with a little vibrato (two voices)
      howl: (k) => { const f = vary(420); tone({ type: "triangle", f0: f * 0.8, f1: f * 1.25, dur: 0.5, vol: 0.045 * k, lp: 1800, attack: 0.08 }); tone({ type: "triangle", f0: f * 1.25, f1: f * 0.9, dur: 1.1, vol: 0.04 * k, lp: 1600, delay: 0.45 }); tone({ type: "sine", f0: f * 2.5, f1: f * 1.8, dur: 1.2, vol: 0.012 * k, lp: 3000, delay: 0.4 }); },
      yip: (k) => tone({ type: "square", f0: vary(880), f1: 1175, dur: 0.07, vol: 0.04 * k, lp: 3000 }),
      pant: (k) => { for (let i = 0; i < 4; i++) noise({ dur: 0.07, vol: 0.025 * k, type: "bandpass", f0: i % 2 ? 1600 : 1100, q: 2, delay: i * 0.13 }); },
      sigh: (k) => noise({ dur: 0.6, vol: 0.025 * k, type: "lowpass", f0: 900, f1: 300, attack: 0.15 }),
      whine: (k) => tone({ type: "sine", f0: 880, f1: 1175, dur: 0.35, vol: 0.025 * k, vib: 7 }),
      gnaw: (k) => { noise({ dur: 0.04, vol: 0.035 * k, f0: rnd(1800, 3200), q: 3 }); },
      lick: (k) => noise({ dur: 0.08, vol: 0.025 * k, f0: 2200, q: 4 }),
      heart: (k) => { tone({ type: "sine", f0: 784, f1: 1175, dur: 0.12, vol: 0.05 * k }); tone({ type: "sine", f0: 1175, f1: 1568, dur: 0.12, vol: 0.04 * k, delay: 0.08 }); },
      ooh: (k) => { tone({ type: "triangle", f0: 330, f1: 440, dur: 0.6, vol: 0.05 * k, vib: 5, attack: 0.1 }); },
      aah: (k) => { tone({ type: "triangle", f0: 440, f1: 523, dur: 0.7, vol: 0.05 * k, vib: 5, attack: 0.1 }); },
      clap: (k) => noise({ dur: 0.04, vol: 0.07 * k, f0: 1600, q: 1.5 }),
      flex: (k) => { tone({ type: "square", f0: 262, f1: 523, dur: 0.18, vol: 0.04 * k, lp: 2400 }); [1047, 1319, 1568, 2093].forEach((f, i) => tone({ type: "triangle", f0: f, dur: 0.1, vol: 0.03 * k, delay: 0.15 + i * 0.05 })); },
      crumbs: (k) => { for (let i = 0; i < 4; i++) tone({ type: "triangle", f0: rnd(1500, 2400), dur: 0.04, vol: 0.02 * k, delay: i * 0.04 }); },
      sugar: (k) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ type: "triangle", f0: f, dur: 0.12, vol: 0.04 * k, delay: i * 0.06 })),
      heal: (k) => [392, 523, 659, 784].forEach((f, i) => tone({ type: "sine", f0: f, dur: 0.16, vol: 0.05 * k, delay: i * 0.07 })),
      oof: (k) => tone({ type: "square", f0: 160, f1: 120, dur: 0.16, vol: 0.04 * k, lp: 900 }),
      crack: (k) => { for (let i = 0; i < 3; i++) noise({ dur: 0.015, vol: 0.06 * k, type: "highpass", f0: 3000, delay: i * 0.035 }); },
      ahh: (k) => tone({ type: "triangle", f0: 196, f1: 165, dur: 0.6, vol: 0.04 * k, vib: 6, lp: 1200, attack: 0.08 }),
      groan: (k) => tone({ type: "square", f0: 147, f1: 123, dur: 0.5, vol: 0.03 * k, lp: 800, vib: 5 }),
      snore: (k) => { noise({ dur: 0.9, vol: 0.022 * k, type: "lowpass", f0: 320, attack: 0.4 }); tone({ type: "sine", f0: 1175, f1: 1568, dur: 0.6, vol: 0.006 * k, delay: 0.9, attack: 0.2 }); },
      snort: (k) => { noise({ dur: 0.14, vol: 0.08 * k, type: "lowpass", f0: 500 }); tone({ type: "square", f0: 130, f1: 220, dur: 0.12, vol: 0.03 * k, lp: 800 }); },
      yawn: (k) => tone({ type: "triangle", f0: 330, f1: 220, dur: 0.8, vol: 0.035 * k, vib: 4, attack: 0.2 }),
      spark: (k) => { noise({ dur: 0.2, vol: 0.05 * k, type: "highpass", f0: 2600 }); for (let i = 0; i < 4; i++) tone({ type: "triangle", f0: rnd(1800, 2600), dur: 0.03, vol: 0.015 * k, delay: rnd(0, 0.25) }); },
      lantern: (k) => { tone({ type: "sine", f0: 523, f1: 784, dur: 0.3, vol: 0.03 * k, attack: 0.1 }); noise({ dur: 0.25, vol: 0.02 * k, f0: 900, q: 1 }); },
      blow: (k) => noise({ dur: 0.3, vol: 0.03 * k, type: "lowpass", f0: 900, f1: 300 }),
      rooster: (k) => { const s = [[392, 523, 0.14], [523, 659, 0.12], [659, 784, 0.18], [784, 659, 0.55]]; let t = 0; for (const [a, b, d] of s) { tone({ type: "sawtooth", f0: a, f1: b, dur: d, vol: 0.035 * k, lp: 2200, vib: 9, delay: t }); t += d * 0.9; } },
      owl: (k) => { tone({ type: "sine", f0: 392, f1: 370, dur: 0.35, vol: 0.04 * k, attack: 0.06 }); tone({ type: "sine", f0: 392, f1: 349, dur: 0.6, vol: 0.04 * k, attack: 0.08, delay: 0.5 }); },
      bird: (k) => { const b = rnd(2100, 3000); for (let i = 0; i < (arnd() < 0.5 ? 2 : 3); i++) tone({ type: "sine", f0: b * (1 + i * 0.12), f1: b * (1.25 + i * 0.1), dur: 0.07, vol: 0.016 * k, delay: i * 0.11 }); },
      flutter: (k) => { for (let i = 0; i < 6; i++) noise({ dur: 0.025, vol: 0.02 * k, f0: 1400, q: 2, delay: i * 0.04 }); },
      pop: (k) => tone({ type: "sine", f0: 660, f1: 990, dur: 0.06, vol: 0.04 * k }),
      tap: (k) => noise({ dur: 0.025, vol: 0.03 * k, type: "lowpass", f0: 700 }),
      pat: (k) => { tone({ type: "triangle", f0: rnd(260, 300), f1: 200, dur: 0.05, vol: 0.04 * k }); noise({ dur: 0.03, vol: 0.02 * k, type: "lowpass", f0: 800 }); },
      scritch: (k) => { for (let i = 0; i < 3; i++) noise({ dur: 0.03, vol: 0.025 * k, f0: 2400, q: 2, delay: i * 0.05 }); },
      bloop: (k) => tone({ type: "sine", f0: 523, f1: 784, dur: 0.1, vol: 0.04 * k }),
      thump: (k) => tone({ type: "sine", f0: 110, f1: 70, dur: 0.12, vol: 0.08 * k }),
      log: (k) => { tone({ type: "sine", f0: 120, f1: 80, dur: 0.15, vol: 0.08 * k }); noise({ dur: 0.08, vol: 0.05 * k, type: "lowpass", f0: 900 }); },
      call: (k) => {},
      twang: (k) => { pluck(rnd(160, 180), { vol: 0.16 * k, bright: 0.8, len: 0.5 }); noise({ dur: 0.05, vol: 0.05 * k, type: "highpass", f0: 2600 }); },
      ding: (k) => { tone({ type: "sine", f0: 1568, dur: 0.35, vol: 0.05 * k }); tone({ type: "sine", f0: 2093, dur: 0.3, vol: 0.03 * k, delay: 0.04 }); },
      thunk: (k) => { tone({ type: "sine", f0: 190, f1: 90, dur: 0.12, vol: 0.14 * k }); noise({ dur: 0.05, vol: 0.08 * k, type: "lowpass", f0: 1200 }); tone({ type: "triangle", f0: 523, f1: 440, dur: 0.18, vol: 0.02 * k, vib: 18, delay: 0.02 }); },
      // content sighs: a breath in, then a long, soft, falling exhale with a little voice in it
      sighGp: (k) => { noise({ dur: 0.5, vol: 0.02 * k, type: "lowpass", f0: 700, f1: 1100, attack: 0.3 }); noise({ dur: 1.3, vol: 0.035 * k, type: "lowpass", f0: 1000, f1: 280, attack: 0.15, delay: 0.55 }); tone({ type: "square", f0: 165, f1: 123, dur: 1.0, vol: 0.022 * k, lp: 700, vib: 5, attack: 0.2, delay: 0.6 }); },
      sighMom: (k) => { noise({ dur: 0.4, vol: 0.016 * k, type: "lowpass", f0: 900, f1: 1400, attack: 0.25 }); noise({ dur: 1.0, vol: 0.028 * k, type: "lowpass", f0: 1400, f1: 420, attack: 0.12, delay: 0.45 }); tone({ type: "triangle", f0: 392, f1: 294, dur: 0.8, vol: 0.022 * k, lp: 1600, attack: 0.15, delay: 0.5 }); },
      meow: (k) => { const f = vary(700); tone({ type: "triangle", f0: f * 0.8, f1: f * 1.15, dur: 0.16, vol: 0.035 * k, lp: 2600, attack: 0.03 }); tone({ type: "triangle", f0: f * 1.15, f1: f * 0.85, dur: 0.22, vol: 0.03 * k, lp: 2400, delay: 0.15 }); },
      purr: (k) => { for (let i = 0; i < 14; i++) noise({ dur: 0.07, vol: 0.02 * k, type: "lowpass", f0: 260, delay: i * 0.09 }); tone({ type: "sine", f0: 55, dur: 1.3, vol: 0.03 * k, vib: 22, vibD: 0.3, attack: 0.2 }); },
      chatter: (k) => { for (let i = 0; i < 5; i++) tone({ type: "square", f0: rnd(900, 1100), dur: 0.035, vol: 0.012 * k, lp: 2400, delay: i * 0.06 }); },
    };
    Object.assign(SFX, {
      hiss: (k) => noise({ dur: 0.35, vol: 0.03 * k, type: "highpass", f0: 3000, attack: 0.02 }),
      catfight: (k) => { for (let i = 0; i < 7; i++) noise({ dur: 0.06, vol: 0.03 * k, type: "bandpass", f0: rnd(800, 2200), q: 1.5, delay: i * 0.13 + rnd(0, 0.05) }); tone({ type: "triangle", f0: 600, f1: 950, dur: 0.3, vol: 0.03 * k, lp: 2600, delay: 0.1, vib: 9, vibD: 0.05 }); tone({ type: "triangle", f0: 900, f1: 520, dur: 0.35, vol: 0.028 * k, lp: 2600, delay: 0.55, vib: 9, vibD: 0.05 }); noise({ dur: 0.3, vol: 0.02 * k, type: "highpass", f0: 3000, delay: 0.95 }); },
      leaves: (k) => { noise({ dur: rnd(0.6, 1.2), vol: 0.018 * k, type: "bandpass", f0: rnd(2200, 3000), f1: 1700, q: 0.6, attack: 0.2 }); for (let i = 0; i < 4; i++) noise({ dur: 0.03, vol: 0.01 * k, type: "highpass", f0: 3500, delay: rnd(0.05, 0.8) }); },
      gust: (k) => noise({ dur: 2.6, vol: 0.02 * k, type: "bandpass", f0: 450, f1: 900, q: 0.7, attack: 1.1 }),
      dig: (k) => { for (let i = 0; i < 5; i++) noise({ dur: 0.04, vol: 0.02 * k, type: "lowpass", f0: 1500, delay: i * 0.09 }); },
      squish: (k) => { tone({ type: "sine", f0: 300, f1: 120, dur: 0.12, vol: 0.03 * k }); noise({ dur: 0.08, vol: 0.015 * k, type: "lowpass", f0: 800 }); },
      whack: (k) => { noise({ dur: 0.08, vol: 0.07 * k, type: "bandpass", f0: 900, q: 0.8 }); tone({ type: "sine", f0: 140, f1: 90, dur: 0.1, vol: 0.08 * k }); },
      chew: (k) => { for (let i = 0; i < 6; i++) noise({ dur: 0.05, vol: 0.025 * k, type: "lowpass", f0: 1100, delay: i * 0.18 + rnd(0, 0.04) }); },
      gulp: (k) => tone({ type: "sine", f0: 260, f1: 420, dur: 0.12, vol: 0.04 * k }),
      stepWood: (k) => { tone({ type: "triangle", f0: 180, f1: 140, dur: 0.05, vol: 0.03 * k }); noise({ dur: 0.03, vol: 0.02 * k, type: "lowpass", f0: 1200 }); },
      stepGrass: (k) => noise({ dur: 0.05, vol: 0.02 * k, type: "lowpass", f0: 900 }),
      cloth: (k) => noise({ dur: 0.25, vol: 0.015 * k, type: "bandpass", f0: 1400, attack: 0.05 }),
      // (creator C36: the breakables' materials, made up until recorded takes land in their slots: sounds.json slot_<name>)
      tink: (k) => { tone({ type: "sine", f0: rnd(2500, 2800), f1: 2350, dur: 0.12, vol: 0.03 * k }); tone({ type: "sine", f0: rnd(3800, 4100), dur: 0.07, vol: 0.014 * k, delay: 0.008 }); },
      clonk: (k) => { tone({ type: "triangle", f0: rnd(290, 320), f1: 190, dur: 0.1, vol: 0.08 * k }); noise({ dur: 0.04, vol: 0.04 * k, f0: 1200, q: 2 }); },
      clonkStone: (k) => { tone({ type: "sine", f0: rnd(230, 255), f1: 140, dur: 0.09, vol: 0.08 * k }); noise({ dur: 0.03, vol: 0.05 * k, f0: 2200, q: 3 }); },
      rustle: (k) => noise({ dur: 0.2, vol: 0.015 * k, type: "bandpass", f0: 3000, q: 1.2, attack: 0.04 }),
      rip: (k) => { noise({ dur: 0.28, vol: 0.04 * k, type: "bandpass", f0: 1800, f1: 3600, q: 2, attack: 0.02 }); noise({ dur: 0.05, vol: 0.02 * k, type: "highpass", f0: 4000, delay: 0.22 }); },
      shatter: (k) => { noise({ dur: 0.26, vol: 0.06 * k, type: "highpass", f0: 4200, attack: 0.003 }); tone({ type: "sine", f0: 190, f1: 90, dur: 0.08, vol: 0.04 * k }); for (let i = 0; i < 7; i++) tone({ type: "sine", f0: rnd(2400, 5400), dur: rnd(0.05, 0.12), vol: rnd(0.012, 0.024) * k, delay: rnd(0.0, 0.3), attack: 0.003 }); },
      smash: (k) => { noise({ dur: 0.12, vol: 0.07 * k, f0: 2200, q: 1.5, attack: 0.003 }); noise({ dur: 0.2, vol: 0.03 * k, type: "highpass", f0: 3000, delay: 0.03 }); for (let i = 0; i < 4; i++) tone({ type: "triangle", f0: rnd(1300, 2300), dur: 0.05, vol: 0.02 * k, delay: rnd(0.01, 0.22), attack: 0.003 }); },
      woodCrash: (k) => { tone({ type: "triangle", f0: 160, f1: 70, dur: 0.22, vol: 0.1 * k }); noise({ dur: 0.26, vol: 0.07 * k, type: "lowpass", f0: 1400 }); for (let i = 0; i < 4; i++) noise({ dur: 0.03, vol: 0.05 * k, f0: rnd(900, 1800), q: 2, delay: 0.02 + i * rnd(0.04, 0.06) }); },
      clang: (k) => { tone({ type: "sine", f0: 520, dur: 0.6, vol: 0.05 * k, attack: 0.003 }); tone({ type: "sine", f0: 1310, dur: 0.5, vol: 0.03 * k, attack: 0.003 }); tone({ type: "sine", f0: 2170, dur: 0.35, vol: 0.02 * k, attack: 0.003 }); noise({ dur: 0.05, vol: 0.05 * k, f0: 3000, q: 2 }); },
      crumble: (k) => { noise({ dur: 0.6, vol: 0.08 * k, type: "lowpass", f0: 600, attack: 0.02 }); tone({ type: "sine", f0: 90, f1: 50, dur: 0.3, vol: 0.06 * k }); for (let i = 0; i < 5; i++) noise({ dur: 0.05, vol: 0.04 * k, f0: rnd(400, 900), q: 1.5, delay: rnd(0, 0.4) }); },
      knit: (k) => { tone({ type: "square", f0: 2600, dur: 0.015, vol: 0.01 * k }); tone({ type: "square", f0: 2900, dur: 0.015, vol: 0.008 * k, delay: 0.09 }); },
      punch: (k) => SFX.whack(k),
      fruitDrop: (k) => SFX.thump(k), thunkWood: (k) => SFX.thunk(k), stickSnap: (k) => SFX.crack(k),
    });
    // Dawnbringer (sword.js): swooshes, the metal "shing" on a hit, the enchanted third hit (a deeper shing and a magic
    // hum), drawing it out, and the moment he first lifts it to the sky (a rising choir and shimmer into a fanfare chord)
    Object.assign(SFX, {
      swordSwoosh: (k) => { noise({ dur: 0.16, vol: 0.06 * k, type: "bandpass", f0: 900, f1: 3800, q: 1.4, attack: 0.03 }); noise({ dur: 0.1, vol: 0.02 * k, type: "highpass", f0: 5000, delay: 0.04 }); },
      swordWhoosh3: (k) => { noise({ dur: 0.3, vol: 0.08 * k, type: "bandpass", f0: 400, f1: 2600, q: 1.2, attack: 0.08 }); tone({ type: "sine", f0: 330, f1: 660, dur: 0.3, vol: 0.025 * k, vib: 9, attack: 0.08 }); },
      swordShing: (k) => {
        noise({ dur: 0.05, vol: 0.06 * k, type: "highpass", f0: 3000 });
        for (const [f, v] of [[1568, 0.03], [2349, 0.022], [3136, 0.014], [4186, 0.008]]) tone({ type: "sine", f0: f, f1: f * 0.995, dur: 0.55, vol: v * k, attack: 0.004 });
      },
      swordShingH: (k) => {
        noise({ dur: 0.09, vol: 0.09 * k, type: "highpass", f0: 2200 }); tone({ type: "sine", f0: 140, f1: 55, dur: 0.3, vol: 0.12 * k });
        for (const [f, v] of [[784, 0.035], [1175, 0.03], [1568, 0.022], [2349, 0.014], [3136, 0.008]]) tone({ type: "sine", f0: f, f1: f * 0.99, dur: 1.1, vol: v * k, attack: 0.004, vib: 5, vibD: 0.006 });
        // the magic in it: a warm hum and a little rising sparkle
        tone({ type: "triangle", f0: 262, dur: 1.2, vol: 0.03 * k, vib: 6, vibD: 0.01, attack: 0.05, lp: 1400 }); tone({ type: "triangle", f0: 392, dur: 1.0, vol: 0.02 * k, vib: 6, vibD: 0.01, attack: 0.05, lp: 1600 });
        [1047, 1319, 1568, 2093].forEach((f, i) => tone({ type: "sine", f0: f, dur: 0.25, vol: 0.02 * k, delay: 0.08 + i * 0.06 }));
      },
      swordHum: (k) => { tone({ type: "sawtooth", f0: 131, f1: 196, dur: 0.6, vol: 0.02 * k, lp: 900, vib: 7, vibD: 0.02, attack: 0.2 }); tone({ type: "triangle", f0: 523, f1: 784, dur: 0.6, vol: 0.02 * k, vib: 8, attack: 0.2 }); noise({ dur: 0.5, vol: 0.02 * k, type: "highpass", f0: 4000, attack: 0.3 }); },
      swordDraw: (k) => { noise({ dur: 0.28, vol: 0.04 * k, type: "bandpass", f0: 2500, f1: 5200, q: 3, attack: 0.05 }); tone({ type: "sine", f0: 2093, f1: 2637, dur: 0.4, vol: 0.015 * k, delay: 0.2 }); },
      swordSheathe: (k) => { noise({ dur: 0.22, vol: 0.035 * k, type: "bandpass", f0: 4000, f1: 1800, q: 2.5, attack: 0.02 }); tone({ type: "triangle", f0: 330, f1: 220, dur: 0.06, vol: 0.03 * k, delay: 0.2 }); },
      // the moment (about 5.5 s): a choir-and-strings swell rising under him (C major, slow attack), a cymbal swell,
      // a bell arpeggio climbing, then at the peak (2.9 s) the shing and a bright fanfare chord, and a shower of chimes
      swordMoment: (k) => {
        for (const [f, d] of [[131, 0], [196, 0.1], [262, 0.2], [330, 0.5], [392, 0.8]]) tone({ type: "sawtooth", f0: f, dur: 3.2 - d, vol: 0.022 * k, lp: 900 + f, attack: 1.6, delay: d, vib: 5, vibD: 0.004 });
        for (const [f, d] of [[523, 0.4], [659, 0.9], [784, 1.4]]) tone({ type: "triangle", f0: f, dur: 2.6 - d * 0.5, vol: 0.028 * k, attack: 1.2, delay: d, vib: 5.5, vibD: 0.012 });   // "aah"
        noise({ dur: 2.9, vol: 0.05 * k, type: "highpass", f0: 5000, f1: 9000, attack: 2.6 });   // the cymbal swell
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone({ type: "sine", f0: f, dur: 0.9, vol: 0.02 * k, delay: 1.2 + i * 0.27 }));
        const P = 2.9;   // the peak
        noise({ dur: 0.12, vol: 0.1 * k, type: "highpass", f0: 2500, delay: P });
        for (const [f, v] of [[1568, 0.03], [2349, 0.022], [3136, 0.014]]) tone({ type: "sine", f0: f, dur: 1.4, vol: v * k, delay: P, attack: 0.004 });
        for (const f of [262, 330, 392, 523, 659, 784]) tone({ type: "sawtooth", f0: f, dur: 1.9, vol: 0.022 * k, lp: 2600, delay: P + 0.02, attack: 0.03, vib: 5, vibD: 0.004 });   // the brass-like chord
        for (const f of [131, 196]) tone({ type: "square", f0: f, dur: 1.6, vol: 0.02 * k, lp: 700, delay: P + 0.02, attack: 0.03 });
        noise({ dur: 1.6, vol: 0.06 * k, type: "highpass", f0: 3500, f1: 7000, delay: P, attack: 0.01 });   // a crash
        [2093, 2637, 3136, 2637, 3136, 4186, 3520, 4186].forEach((f, i) => tone({ type: "sine", f0: f, dur: 0.3, vol: 0.014 * k, delay: P + 0.25 + i * 0.11 }));
      },
    });
    // which recordings stand in for which sounds (when the recording is there; otherwise the made-up one plays)
    // which recordings play for which moment: the owner's picks from the sound board (sounds.json "slot_<moment>": the kept
    // takes, mixed for variety). Moments not listed here play the game's made-up sound (the owner kept those: the match,
    // pipe puffs, knitting clicks, yip, chattering at birds, arrow hits, fist punches, and the rest).
    const SLOT = (k) => "slot_" + k;
    const SAMPLE_FOR = Object.fromEntries([
      "snore", "pipeSuck", "cough", "caneTap", "swish", "trickle", "cloth", "basket", "kibble", "pieSet", "clink", "stepWood", "stepGrass",
      "arf", "howl", "pant", "whine", "sniff", "dogShake", "dogScratch", "flop", "gnaw", "lick", "meow", "purr", "trill", "hiss", "catfight",
      "catJump", "catLand", "crunch", "bigChomp", "tailThump", "nom", "gulp", "pickup", "pocket", "craft", "bowDraw", "twang", "whack", "crack", "dig",
      "squish", "wormSqueak", "wormYoink", "wormRasp", "bird", "owl", "flutter", "birdHop", "leaves", "bushRustle", "treeShake", "fruitDrop",
      "gust", "door", "latch", "petMunch", "petLap",
    ].map((k) => [k, SLOT(k)]).concat([["chomp", SLOT("crunch")], ["stickSnap", SLOT("crack")], ["creak", SLOT("chairCreak")], ["creakBack", SLOT("chairCreak")]])
      // (creator C36: the breakables' sounds: slots ready for recorded takes; until a slot has files, the made-up one plays)
      .concat(["shatter", "smash", "woodCrash", "clang", "crumble", "rip", "tink", "clonk", "rustle", "clonkStone"].map((k) => [k, SLOT(k)])));
    const SAMPLES = { manifest: null, buf: new Map(), loading: false };
    function loadSamples() {
      if (SAMPLES.loading || !AU.ctx || !root.fetch) return; SAMPLES.loading = true;
      fetch(SOUND_BASE + "sounds.json").then((r) => (r.ok ? r.json() : null)).then((m) => {
        if (!m) return; SAMPLES.manifest = m;
        for (const [name, e] of Object.entries(m)) for (const ent of e.files ?? []) { const file = typeof ent === "string" ? ent : ent.file, v = typeof ent === "string" ? null : ent.vol ?? null; fetch(SOUND_BASE + file).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject())).then((a) => AU.ctx.decodeAudioData(a)).then((b) => { const l = SAMPLES.buf.get(name) ?? []; l.push({ b, vol: v }); SAMPLES.buf.set(name, l); }).catch(() => {}); }
      }).catch(() => {});
    }
    // play a recording: a random take, a touch of pitch variety, at the suggested level
    function sample(name, { k = 1, rate = 1, delay = 0, bus = null, vary = 0.06, lp = 0, len = 0 } = {}) {
      const list = SAMPLES.buf.get(name); if (!list?.length || !AU.ctx) return false;
      const c = AU.ctx, s = c.createBufferSource(), g = c.createGain();
      const take = pick(list); s.buffer = take.b; s.playbackRate.value = rate * (1 + (arnd() * 2 - 1) * vary);
      g.gain.value = (take.vol ?? SAMPLES.manifest?.[name]?.vol ?? 0.6) * k;
      if (lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; f.Q.value = 0.5; s.connect(f); f.connect(g); } else s.connect(g);
      g.connect(bus ?? AU.route ?? AU.master); s.start(c.currentTime + delay);
      if (len) { const t1 = c.currentTime + delay + len; g.gain.setValueAtTime(g.gain.value, t1 - 0.25); g.gain.linearRampToValueAtTime(0.0001, t1); s.stop(t1 + 0.05); }
      return { dur: len || take.b.duration / (s.playbackRate.value || 1), stop: () => { try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0.0001, c.currentTime, 0.04); s.stop(c.currentTime + 0.2); } catch { /* done */ } } };
    }
    // ---- the mixer: priorities, how many sounds at once, spacing between repeats, ducking
    // Every one-shot belongs to a tier. "front" = what Pip does and the story beats (always heard); "middle" = the family
    // and pets going about their day; "detail" = the little things you notice when you listen (steps, leaves, birdsong, a
    // creak). At most MIX.total one-shots at once and MIX.cap per tier. A front sound fades out the oldest detail (then
    // middle) sound to make room; a detail that doesn't fit is simply skipped. Each sound also waits a moment before it
    // can play again (MIX.gap), so nothing machine-guns.
    const MIX = {
      total: 7, cap: { front: 3, middle: 3, detail: 2 },
      gap: { birdHop: 1.5, bird: 2.2, owl: 8, flutter: 1, leaves: 3, bushRustle: 0.35, gust: 4, chairCreak: 6, creak: 6, creakBack: 6, stepWood: 0.12, stepGrass: 0.12, caneTap: 0.25,
        sniff: 0.9, knit: 0.5, meow: 0.7, arf: 0.25, yip: 0.3, purr: 2, pant: 1.5, whine: 1, howl: 3, trill: 1, catLand: 0.3, catJump: 0.3, tailThump: 0.5, gnaw: 1.5, petMunch: 0.18, petLap: 0.9,
        crunch: 0.15, chomp: 0.15, nom: 0.3, cough: 0.35, snore: 1.8, puff: 0.6, swish: 0.25, trickle: 0.6, cloth: 0.5, dig: 0.4, squish: 0.4, wormSqueak: 0.4,
        thump: 0.08, tap: 0.08, pop: 0.05, whack: 0.06, punch: 0.06 },
    };
    // made-up sounds' tiers (the recorded ones carry their tier in sounds.json)
    const SYNTH_TIER = { punch: "front", whack: "front", thunk: "front", heal: "front", sugar: "front", ding: "front", flex: "front", twang: "front", crack: "front", match: "middle",
      puff: "middle", knit: "detail", yip: "middle", chatter: "middle", steam: "detail", lantern: "middle", blow: "middle", rooster: "middle", shutter: "middle", log: "detail",
      pop: "middle", bloop: "middle", heart: "middle", clap: "middle", crumbs: "detail", pat: "middle", scritch: "middle", tap: "detail", thump: "middle", spark: "detail",
      clunk: "middle", step: "detail", cane: "detail", whoosh: "middle", tsk: "middle", wheeze: "middle", grumble: "middle", sighGp: "middle", sighMom: "middle", ooh: "middle",
      aah: "middle", ahh: "middle", oof: "middle", groan: "middle", snort: "middle", yawn: "middle", lick: "middle", owl: "detail", bird: "detail", leaves: "detail", gust: "detail",
      stepWood: "detail", stepGrass: "detail", chairCreak: "detail", creak: "detail", creakBack: "detail" };
    const RANK = { detail: 0, middle: 1, front: 2 };
    Object.assign(SYNTH_TIER, { shatter: "front", smash: "front", woodCrash: "front", clang: "front", crumble: "front", tink: "middle", clonk: "middle", clonkStone: "middle", rip: "middle", rustle: "detail" });   // (creator C36)
    Object.assign(SYNTH_TIER, { swordSwoosh: "front", swordWhoosh3: "front", swordShing: "front", swordShingH: "front", swordHum: "front", swordDraw: "front", swordSheathe: "front", swordMoment: "front" });
    const live = [], lastAt = {};
    let frontAt = -9;
    function tierOf(name) {
      const g = name === "chairCreak" ? "slot_chairCreak" : name === "purr" ? "slot_purr" : SAMPLE_FOR[name];
      return (g && SAMPLES.manifest?.[g]?.tier) || SYNTH_TIER[name] || V.Sfx?.tier?.(name) || "middle";   // (creator C72: a sound event's own tier)
    }
    function admit(name, tier, now) {
      if (now - (lastAt[name] ?? -99) < (MIX.gap[name] ?? V.Sfx?.gap?.(name) ?? 0.05)) return false;
      for (let i = live.length - 1; i >= 0; i--) if (live[i].until <= now) live.splice(i, 1);
      { const vo = V.Sfx?.voices?.(name); if (vo && live.filter((l) => l.name === name).length >= vo) return false; }   // (creator C72: an event's voices at once)
      const inTier = live.filter((l) => l.tier === tier).length;
      if (live.length < MIX.total && inTier < MIX.cap[tier]) return true;
      // full: a more important sound makes room by fading out the oldest less important one (detail first, then middle)
      const victim = live.filter((l) => RANK[l.tier] < RANK[tier] && l.stop).sort((p, q) => RANK[p.tier] - RANK[q.tier] || p.at - q.at)[0];
      if (victim && inTier < MIX.cap[tier]) { victim.stop(); live.splice(live.indexOf(victim), 1); return true; }
      return tier === "front" && inTier < MIX.cap.front;   // up-front sounds always get through within their own cap
    }
    // (src: who makes it, an npc id, so an indoor sound knows its floor and room; out: an outdoor ambience sound, no place)
    // (cut: a cutscene's own sound: straight to the cutscene bus, heard while the world is faded out; no walls, no place)
    function sfx(name, { x = null, y = null, k = 1, rate = 1, lp = 0, src = null, out = false, cut = false } = {}) {   // (lp: muffled, e.g. Mom's chores behind the wall)
      if (!ac()) return;
      { const st = V.Sfx?.stepFor?.(name, x, y, src); if (st) name = st; }   // (creator C72: the family's steps on stone, a rug, straw…: that surface's event)
      const tier = tierOf(name), H = cut ? { k: 1, lp: 0, wet: 0, drop: false } : hear(x, y, { name, tier, src, out }), kk = k * H.k;
      if (H.drop) lp = 0;                                       // (Pip's indoors with it: no "behind the wall" muffle)
      if (H.lp > 0) lp = lp > 0 ? Math.min(lp, H.lp) : H.lp;
      if (name === "sighGp" && H.k >= 0.02 && clips?.vocal("grandpip", "sigh", { x, y })) return;   // (his recorded sigh)
      if (kk < 0.02) return;                                    // too far away (or behind too many walls) to matter
      const c = AU.ctx, now = c.currentTime;
      if (!admit(name, tier, now)) return;
      lastAt[name] = now; if (tier === "front") frontAt = now;
      const bus = cut ? AU.cutBus : via(AU.tier?.[tier] ?? AU.master, { lp, wet: H.wet });
      let h = null;
      if (name === "chairCreak") h = sample("slot_chairCreak", { k: kk * 0.5, rate, lp: 900, vary: 0.04, bus });
      else if (name === "purr") h = sample("slot_purr", { k: kk, len: 2.6, bus });   // (the purr recording is a long loop: only as long as the purr shows)
      else { const sm = SAMPLE_FOR[name]; if (sm) h = sample(sm, { k: kk, rate, bus }); }   // (the low-pass, if any, is already on bus: via())
      // (creator C72: a sound event, shared/village-sfx.js: its synth patches, recorded sets, library files or made-up sounds)
      if (!h && V.Sfx?.has?.(name)) h = V.Sfx.playOn(c, bus, name, { k: kk, rate, src, sample: (slot, o) => sample(SAMPLE_FOR[slot] ?? SLOT(slot), { k: o.k, rate: o.rate, bus }) || null, synth: (fn, k2) => { const f = SFX[fn]; if (!f) return null; AU.route = bus; try { f(k2); } finally { AU.route = null; } return { dur: 0.5 }; } });
      if (!h) { const fn = SFX[name]; if (fn) { AU.route = bus; try { fn(name === "chairCreak" ? kk * 0.7 : kk); } finally { AU.route = null; } h = { dur: 0.5 }; } }
      if (h) live.push({ name, tier, at: now, until: now + Math.min(4, h.dur ?? 0.5), stop: h.stop ?? null });
      if (h) tell(name, { x, y, src, k: kk, lp, tier });   // (C73.5: the captions)
    }
    // (C73.5) who's told of each sound that plays (the captions); a listener that throws is dropped
    const heardBy = new Set();
    function tell(name, o) { for (const f of heardBy) { try { f(name, o); } catch { heardBy.delete(f); } } }
    // (C73) a one-shot that brings its own player (an ambience zone's library file): heard (hear()), admitted by the mixer
    // (its tier's cap, MIX.total, the gap), routed through the walls, counted live. play(ctx, bus, k) -> { dur, stop } | null
    function oneShot(name, play, { tier = "detail", k = 1, x = null, y = null, out = true } = {}) {
      if (!ac() || AU.focus) return false;
      const H = hear(x, y, { name, tier, out }), kk = k * H.k; if (kk < 0.02) return false;
      const c = AU.ctx, now = c.currentTime; if (!admit(name, tier, now)) return false;
      lastAt[name] = now;
      let h = null; try { h = play(c, via(AU.tier?.[tier] ?? AU.master, { lp: H.lp, wet: H.wet }), kk); } catch { h = null; }
      if (h) live.push({ name, tier, at: now, until: now + Math.min(4, h.dur ?? 0.5), stop: h.stop ?? null });
      if (h) tell(name, { x, y, k: kk, lp: H.lp, tier, out });
      return Boolean(h);
    }
    // ducking, every frame: the theme song makes room (details halve, the beds dip); a voice dips the details and beds a
    // little; a big up-front sound briefly dips the details
    function duck() {
      if (!AU.tier) return;
      const c = AU.ctx, now = c.currentTime, songOn = song.playing, talk = now < (AU.talkUntil ?? 0), hit = now - frontAt < 0.35;
      const det = (songOn ? 0.5 : 1) * (talk ? 0.7 : 1) * (hit ? 0.75 : 1), mid = (songOn ? 0.85 : 1) * (talk ? 0.85 : 1), bed = (songOn ? 0.6 : 1) * (talk ? 0.8 : 1);
      ramp(AU.tier.detail.gain, det, 0.12, c); ramp(AU.tier.middle.gain, mid, 0.12, c); ramp(AU.ambBus.gain, 0.8 * bed, 0.25, c);
      if (AU.director || AU.zones) for (const k of ["sfx", "amb", "song", "voice"]) if (mixG[k]) ramp(mixG[k].gain, UMIX[k] * mixK(k), 0.3, c);   // (C73: the player's mix x the designer's and the snapshots; scheduled only on change)
    }
    function mixState() { const now = AU.ctx?.currentTime ?? 0; return { live: live.filter((l) => l.until > now).map((l) => l.name + ":" + l.tier), detail: AU.tier?.detail.gain.value, middle: AU.tier?.middle.gain.value, beds: AU.ambBus?.gain.value }; }
    // the steady beds: the breeze (louder with the wind and its gusts) and the rain
    const bed = {};
    // (to: which bed bus it plays into; key: a second copy of the same loop, e.g. the rain heard on the roof from inside)
    function loopTo(name, level, to = AU.ambBus, key = name) {
      const list = SAMPLES.buf.get(name); if (!list?.length) return false;
      if (!bed[key]) { const c = AU.ctx, s = c.createBufferSource(), g = c.createGain(); const take = pick(list); s.buffer = take.b; s.loop = true; g.gain.value = 0.0001; s.connect(g); g.connect(to ?? AU.ambBus); s.start(key === name ? 0 : arnd() * Math.max(0, take.b.duration - 0.1)); bed[key] = g; bed[key]._vol = take.vol; }
      // (C73: the level moves only when it has moved by 0.06 or more, or to silence: the breeze follows the gusts, and the
      // level changed a hair every frame, so ramp() rescheduled the bed every frame; the 1.5 s glide hides the steps)
      { const b = bed[key]; if (b._q == null || Math.abs(level - b._q) >= 0.06 || (level <= 0.001) !== (b._q <= 0.001)) b._q = level; }
      ramp(bed[key].gain, Math.max(0.0001, bed[key]._q * (bed[key]._vol ?? SAMPLES.manifest?.[name]?.vol ?? 0.5)), 1.5, AU.ctx);
      return true;
    }
    // where Pip is, for the beds (setSpace, from village-hearing.js a few times a second): outdoors everything open;
    // indoors the outdoor beds quiet and dull, the rain on the roof, the fire by how near the hearth he is
    const SP0 = { outG: 1, outLp: 20000, roof: 0, fire: null, fireLp: 20000 };
    function bedSpace() {
      const S = AU.sp ?? SP0, c = AU.ctx;
      ramp(AU.bedOut.gain, Math.max(0.0001, S.outG), 0.13, c); ramp(AU.bedOutLP.frequency, S.outLp, 0.13, c);
      ramp(AU.bedRoof.gain, Math.max(0.0001, S.roof), 0.13, c); ramp(AU.bedInLP.frequency, S.fireLp, 0.13, c);
      return S;
    }

    // ---- the background music
    // chord progressions (one chord every 7 s by day, 9 s at night), all in G like the theme so nothing ever clashes
    const PROG = {
      day: [["G3", "B3", "D4"], ["E3", "G3", "B3"], ["C3", "E3", "G3"], ["D3", "F#3", "A3"]],
      edge: [["C3", "E3", "G3"], ["G3", "B3", "D4"], ["A3", "C4", "E4"], ["D3", "F#3", "A3"]],
      night: [["E3", "G3", "B3"], ["C3", "E3", "G3"], ["G3", "B3", "D4"], ["D3", "F#3", "A3"]],
    };
    const SPARKLE = ["G5", "A5", "B5", "D6", "E6", "D5", "B4"];
    const mus = { next: 0, i: 0, level: 0, quiet: 0, themeIn: 3, cue: null, stingers: 0 };
    // a soft pad voice: two slightly detuned oscillators, a slow swell, a long tail
    function pad(f, at, dur, vol, bus = AU.musicBus) {
      const c = AU.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
      o.type = "triangle"; o2.type = "sine"; o.frequency.value = f; o2.frequency.value = f * 1.004; lp.type = "lowpass"; lp.frequency.value = 850;
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + dur * 0.35); g.gain.setValueAtTime(vol, at + dur * 0.6); g.gain.linearRampToValueAtTime(0.0001, at + dur * 1.15);
      o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(bus); o.start(at); o2.start(at); o.stop(at + dur * 1.2); o2.stop(at + dur * 1.2);
    }
    // a music-box note: a bell-ish sine with a faint octave shimmer
    function bell(f, at, vol, bus = AU.musicBus) {
      const d = at - AU.ctx.currentTime;
      tone({ type: "sine", f0: f, dur: 2.4, vol, delay: d, attack: 0.008, bus });
      tone({ type: "sine", f0: f * 2, dur: 0.7, vol: vol * 0.22, delay: d, attack: 0.005, bus });
    }
    // (C73) a stinger: a short phrase on the music box (the director's queue; never over the banjo or the whistle)
    function playStinger(st, at) {
      let e = 0; const step = st.step ?? 0.18, k = st.level ?? 0.8;
      for (const [n0, l] of st.notes ?? []) { const n = String(n0).replace("^", ""); if (n !== "R" && NOTE[n]) bell(NOTE[n], at + e * step, 0.03 * k); e += l; }
      mus.stingers++; AU.lastStinger = { id: st.id, at: +at.toFixed(2) };
    }
    function music(phase, dt) {
      const c = AU.ctx, busy = song.playing;
      // ducking: silent while the theme plays, then a slow, gentle return a few seconds after it ends
      if (busy) mus.quiet = 4; else mus.quiet = Math.max(0, mus.quiet - dt);
      // (C73: the soundscape's cue for now, from shared/village-music.js: its chords, level, bells and the box's melody)
      const cue = AU.director?.cue?.(phase) ?? null, talk = c.currentTime < (AU.talkUntil ?? 0);
      if ((cue?.id ?? null) !== mus.cue) { mus.cue = cue?.id ?? null; mus.i = 0; mus.themeIn = 1; }   // (a new cue: its first chord next, its melody soon: the crossfade is the pads' own swell and tail)
      const want = busy || mus.quiet > 0 ? 0 : Math.max(0, Math.min(1, musicLevel())) * (cue ? cue.level : phase === "night" ? 0.7 : 1) * 0.9 * (1 - (AU.hush ?? 0)) * (AU.director ? mixK("music") * (talk ? MIXD.duck.voice ?? 1 : 1) : 1);   // (AU.hush: a story moment fades it out)
      if (Math.abs(want - mus.level) > 0.002) { AU.musicBus.gain.cancelScheduledValues(c.currentTime); AU.musicBus.gain.setTargetAtTime(Math.max(0.0001, want), c.currentTime, want < mus.level ? 0.15 : 2.2); mus.level = want; }
      if (busy) AU.director?.stinger?.(true);   // (a stinger while the banjo or the whistle plays: dropped, the theme is the star)
      if (want <= 0) { mus.next = Math.max(mus.next, c.currentTime + 0.5); return; }
      { const st = AU.director?.stinger?.(); if (st) playStinger(st, c.currentTime + 0.05); }
      if (c.currentTime < mus.next - 0.4) return;
      const key = phase === "night" ? "night" : phase === "day" ? "day" : "edge", len = cue ? cue.chord : key === "night" ? 9 : 7;
      const prog = cue?.prog?.length ? cue.prog : PROG[key], at = Math.max(c.currentTime + 0.05, mus.next), ch = prog[mus.i % prog.length];
      ch.forEach((n, k) => { if (NOTE[n]) pad(NOTE[n], at, len, 0.02 - k * 0.004); });
      if (NOTE[ch[0]]) pad(NOTE[ch[0]] / 2, at, len, 0.016);
      // every so often (at the top of the progression) the music box hums the theme's opening, slow and dreamy (C73: or
      // the cue's own melody; a cue with no box: just the bells)
      const box = cue ? cue.box : { melody: "theme", every: [2, 3], slow: key === "night" ? 2.6 : 2.1 };
      if (box && mus.i % prog.length === 0 && --mus.themeIn <= 0) {
        mus.themeIn = box.every[0] + Math.floor(arnd() * (box.every[1] - box.every[0] + 1));
        const slow = EIGHTH * box.slow, notes = box.melody === "theme" ? MEL.slice(0, 2).flat() : box.melody, room = box.melody === "theme" ? len * 2 - 1 : len * 3 - 1; let e = 0;
        for (const [n0, l] of notes) { const n = String(n0).replace("^", ""); if (n !== "R" && NOTE[n] && e * slow < room) bell(NOTE[n], at + 0.4 + e * slow, 0.016); e += l; }
        mus.melodies = (mus.melodies ?? 0) + 1;
      } else {
        const B = cue?.bells ?? (key === "night" ? [1, 2] : [2, 4]), sp = cue?.sparkle?.length ? cue.sparkle : SPARKLE, nb = B[0] + Math.floor(arnd() * (B[1] - B[0] + 1));
        for (let k = 0; k < nb; k++) { const n = pick(sp); if (NOTE[n]) bell(NOTE[n], at + rnd(0.6, len - 1.2), rnd(0.012, 0.02)); }
      }
      mus.i++; mus.next = at + len;
    }

    // ---- ambience: called every frame with the time of day; random little sounds at a gentle rate
    const amb = { breeze: null, crickets: 0, hearth: 0, nextBird: 2, nextOwl: 25, nextCricket: 0, nextCrackle: 0 };
    let lastGust = 0;
    function ambience(phase, dt, { hearth = 0, nearHouse = 1, wind = 0.3, gust = 0, rain = 0 } = {}) {
      if (!AU.ctx || muted()) return;
      music(phase, dt); duck();
      AU.hearing?.tick?.(dt);                                     // (where Pip is: the beds, the banjo, the room tone; throttled there)
      const S = bedSpace();
      try { AU.zones?.tick?.(phase, dt); } catch (e) { if (!AU.zoneErr) { AU.zoneErr = true; console.warn("ambience zones", e); } }   // (C73: shared/village-ambience.js)
      ramp(AU.bedIn.gain, Math.max(0.0001, S.fire ?? nearHouse), 0.13, AU.ctx);
      const breeze = loopTo("slot_bed_wind", Math.min(1.2, 0.3 + wind * 0.8 + gust * 0.5) * (phase === "night" ? 0.7 : 1), AU.bedOut);
      loopTo("slot_bed_rain", Math.min(1, rain * 1.4), AU.bedOut);
      if (rain > 0.02 || bed.roof) loopTo("slot_bed_rain", Math.min(1, rain * 1.6), AU.bedRoof, "roof");   // (the patter on the roof and windows: bedRoof, inside only)
      const crickets = loopTo("slot_bed_crickets", phase === "night" ? 0.9 : phase === "dusk" ? 0.5 : 0, AU.bedOut);
      loopTo("slot_bed_fire", Math.min(1, hearth * 1.2), AU.bedIn);
      if (gust > 0.5 && lastGust <= 0.5) sfx("gust", { k: 0.8, out: true }); lastGust = gust;
      const day = phase === "day", night = phase === "night", edge = phase === "dawn" || phase === "dusk";
      amb.nextBird -= dt; amb.nextOwl -= dt; amb.nextCricket -= dt; amb.nextCrackle -= dt;
      if ((day || edge) && amb.nextBird <= 0 && (AU.hush ?? 0) > 0.5) amb.nextBird = 2;   // (a hush: the birds have gone quiet)
      if ((day || edge) && amb.nextBird <= 0) { sfx("bird", { k: rnd(0.5, 1) * (edge ? 0.8 : 1), out: true }); amb.nextBird = day ? rnd(1.5, 5) : rnd(3, 8); }
      if (!crickets && (night || phase === "dusk") && amb.nextCricket <= 0) {
        const f = rnd(3900, 4500), n = 3 + Math.floor(arnd() * 3);
        for (let i = 0; i < n; i++) tone({ type: "sine", f0: f, dur: 0.025, vol: 0.006, delay: i * 0.05, bus: AU.bedOut });
        amb.nextCricket = rnd(0.25, 0.9);
      }
      if (night && amb.nextOwl <= 0) { sfx("owl", { k: 0.5, out: true }); amb.nextOwl = rnd(30, 60); }
      if (hearth > 0.2 && amb.nextCrackle <= 0) { noise({ dur: 0.02, vol: 0.02 * hearth, type: "highpass", f0: rnd(2000, 4000), bus: AU.bedIn }); amb.nextCrackle = rnd(0.1, 0.6); }
      // the breeze: a slow, very quiet filtered noise swell during the day
      if (!breeze && day && arnd() < dt * 0.06) noise({ dur: rnd(2.5, 4), vol: 0.008, type: "bandpass", f0: rnd(500, 900), q: 0.7, attack: 1.2, bus: AU.bedOut });
    }

    // the story's thunder (letter.js): the recorded clap (sounds.json "thunder") over a deep made-up rumble that rolls on;
    // near = 1 a close strike (a sharp crack first), less for a far-off grumble
    function thunder(k = 1, near = 1, { cut = false } = {}) {   // (cut: a cutscene's thunder, on its own bus)
      const c = ac(); if (!c) return;
      const H = cut ? { k: 1, lp: 0, wet: 0 } : hear(null, null, { name: "thunder", tier: "front", out: true }); k *= H.k; if (k < 0.005) return;
      const bus = cut ? AU.cutBus : via(AU.tier?.front ?? AU.master, H); frontAt = c.currentTime;   // (inside: through the walls, dull and lower)
      const rec = sample("thunder", { k: 1.6 * k, bus, vary: 0.05 }); tell("thunder", { k, near, tier: "front" });
      if (near > 0.5) noise({ dur: 0.35, vol: 0.12 * k * near, type: "highpass", f0: 1800, f1: 600, bus, attack: 0.003 });
      noise({ dur: 4.2, vol: (rec ? 0.12 : 0.22) * k, type: "lowpass", f0: 180, f1: 60, q: 0.8, delay: rec ? 0.15 : 0.05, bus, attack: 0.08 });
      noise({ dur: 2.6, vol: (rec ? 0.05 : 0.12) * k, type: "bandpass", f0: 320, f1: 110, q: 0.7, delay: 0.5, bus, attack: 0.2 });
      if (!rec) for (let i = 0; i < 3; i++) noise({ dur: 1.4, vol: 0.08 * k, type: "lowpass", f0: 140, q: 1, delay: 0.9 + i * 0.7 + rnd(0, 0.3), bus, attack: 0.15 });
    }
    return {
      heard(fn) { heardBy.add(fn); return () => heardBy.delete(fn); },
      setMono(on) { AU.mono = Boolean(on); const v = AU.vol; if (!v) return AU.mono; try { v.channelCount = AU.mono ? 1 : 2; v.channelCountMode = AU.mono ? "explicit" : "max"; v.channelInterpretation = "speakers"; } catch { /* */ } return AU.mono; },
      get mono() { return Boolean(AU.mono); },
      thunder, hush(k) { AU.hush = Math.max(0, Math.min(1, +k || 0)); },
      // (creator C73) the soundscape: { director (cue(phase), stinger(drop)), zones (tick(phase, dt)), mix } (any left out
      // stay as they are; null clears) · snapshot({ indoors, night }) · buses() -> the context and the bed buses ·
      // oneShot(name, play, o) · mixLevels() -> the mix view's numbers
      setSoundscape(o = {}) {
        if ("director" in o) AU.director = o.director ?? null; if ("zones" in o) AU.zones = o.zones ?? null;
        if ("mix" in o) { const m = o.mix ?? {}; MIXD.buses = { ...(m.buses ?? {}) }; MIXD.snaps = { ...(m.snapshots ?? {}) }; MIXD.duck = { voice: 1, song: 0, ...(m.duck ?? {}) }; MIXD.limiter = m.limiter ?? null; applyLimiter(); }
      },
      snapshot(on = {}) { for (const k of Object.keys(on)) MIXD.on[k] = Boolean(on[k]); return { ...MIXD.on }; },
      buses: () => (ac() ? { ctx: AU.ctx, out: AU.bedOut, amb: AU.ambBus, music: AU.musicBus } : null),
      oneShot,
      mixLevels: () => (AU.ctx ? { music: +AU.musicBus.gain.value.toFixed(4), amb: +AU.ambBus.gain.value.toFixed(4), sfx: +(mixG.sfx?.gain.value ?? 0).toFixed(4), song: +(mixG.song?.gain.value ?? 0).toFixed(4), voice: +(mixG.voice?.gain.value ?? 0).toFixed(4), world: +AU.master.gain.value.toFixed(4), detail: +AU.tier.detail.gain.value.toFixed(4), middle: +AU.tier.middle.gain.value.toFixed(4), limiter: AU.lim ? { threshold: AU.lim.threshold.value, ratio: AU.lim.ratio.value, reduction: +(typeof AU.lim.reduction === "number" ? AU.lim.reduction : AU.lim.reduction?.value ?? 0) } : null, cue: mus.cue, melodies: mus.melodies ?? 0, stingers: mus.stingers, lastStinger: AU.lastStinger ?? null, snapshots: { ...MIXD.on }, live: live.filter((l) => l.until > AU.ctx.currentTime).map((l) => l.name + ":" + l.tier), total: MIX.total, caps: { ...MIX.cap } } : null),
      unlock, sfx, voice, laugh, clips, song, whistle, ambience, pluck, tone, noise, NOTE,
      listener(x, y) { AU.lx = x; AU.ly = y; },
      // the walls and floors (shared/village-hearing.js): h = { hear(x, y, o) → see hear() above, tick(dt) }; setSpace(beds)
      setHearing(h) { AU.hearing = h ?? null; }, get hearing() { return Boolean(AU.hearing); },
      setSpace(sp) { AU.sp = sp ? { ...SP0, ...sp } : null; }, space: () => ({ ...(AU.sp ?? SP0) }),
      hear: (x, y, o) => hear(x, y, o),
      bedState: () => (AU.bedOut ? { out: +AU.bedOut.gain.value.toFixed(4), outLp: Math.round(AU.bedOutLP.frequency.value), roof: +AU.bedRoof.gain.value.toFixed(4), fire: +AU.bedIn.gain.value.toFixed(4), fireLp: Math.round(AU.bedInLP.frequency.value), songOcc: +AU.songOcc.gain.value.toFixed(4), songLp: Math.round(AU.songOccLP.frequency.value) } : null),
      setSongDistance(k) { song.setGain(Math.max(0.12, Math.min(1, k))); },
      get ready() { return Boolean(AU.ctx); },
      samplesLoaded: () => [...SAMPLES.buf.keys()],
      synth: (name, k = 1) => { if (ac() && SFX[name]) SFX[name](k); },
      // for a scene that builds its own sounds (cutscene.js): the context and the buses (so mute, volume and the mix all
      // still apply) and a loaded recording's buffer; null before the sound is unlocked
      raw: () => (ac() ? { ctx: AU.ctx, front: AU.focus ? AU.cutBus : AU.tier?.front ?? AU.master, amb: AU.focus ? AU.cutBus : AU.ambBus ?? AU.master, cut: AU.cutBus, buffer: (n) => { const l = SAMPLES.buf.get(n); return l?.length ? l[0].b : null; } } : null),   // the made-up version of a sound, even when a recording exists (the sound review page)
      mixState,
      // the game closed or hidden: every sound stops right away (the beds, the music, the song); resume() picks up again
      // (sharing a page's own audio context, out: only this game's sound goes quiet; the page's context is never suspended)
      pause: () => { AU.held = true; song.stop?.(); if (AU.routed) { if (AU.vol) AU.vol.gain.value = 0; } else if (AU.ctx && AU.ctx.state === "running") AU.ctx.suspend().catch(() => {}); },
      resume: () => { if (!AU.held) return; AU.held = false; if (AU.routed) { if (AU.vol) AU.vol.gain.value = muted() ? 0 : Math.max(0, Math.min(1.3, volume())); } else if (AU.ctx && AU.ctx.state === "suspended") AU.ctx.resume().catch(() => {}); },
      // the player's mix: setMix({ sfx, amb, song }) (0..1 each; any left out stay as they are) · mix() → the levels now
      setMix(m = {}) { for (const k of Object.keys(UMIX)) if (Number.isFinite(Number(m[k])) && m[k] !== null) { UMIX[k] = Math.max(0, Math.min(1.5, Number(m[k]))); if (mixG[k] && AU.ctx) ramp(mixG[k].gain, UMIX[k] * mixK(k), 0.05, AU.ctx); } return { ...UMIX }; },
      mix: () => ({ ...UMIX }),
      get paused() { return Boolean(AU.held); },
      musicState: () => ({ level: mus.level, quiet: mus.quiet, chord: mus.i, gain: AU.musicBus ? AU.musicBus.gain.value : 0 }),
      refresh() { if (AU.vol) AU.vol.gain.value = muted() ? 0 : Math.max(0, Math.min(1.3, volume())); if (AU.held && AU.vol) AU.vol.gain.value = 0; },
      // a cutscene has the stage (the owner: "only the cutscene sounds should be heard until it ends"): every world bus
      // (sfx, beds, music, the banjo, voices, chirps) fades to silence over ~0.4 s, and back over ~0.8 s after. Call it
      // every frame (game.js): ramp() only touches the param when it really changes.
      focus(on) { on = Boolean(on); if (!AU.ctx || !AU.master) { AU.focus = on; return; } if (AU.focus !== on) AU.focus = on; ramp(AU.master.gain, on ? 0.0001 : 1, on ? 0.13 : 0.27, AU.ctx); },
      get focused() { return Boolean(AU.focus); },
      // a cutscene in the live world (shared/village-scene-player.js): while the world is focused away, the family's voices
      // (the voice mix: their lines, recorded or chirped) go to the cutscene bus, so the actors are still heard; on change only
      sceneVoices(on) { on = Boolean(on); if (!AU.ctx || !mixG.voice || AU.sceneV === on) return; AU.sceneV = on; try { mixG.voice.disconnect(); mixG.voice.connect(on ? AU.cutBus : AU.master); } catch { /* */ } },
      busState: () => (AU.ctx ? { world: +AU.master.gain.value.toFixed(4), cut: +AU.cutBus.gain.value.toFixed(4), vol: +AU.vol.gain.value.toFixed(3), focus: Boolean(AU.focus) } : null),
    };
  }
  V.Audio = { create, SONG_LEN, BPM, MEL, CHORDS, TUNES, ramp, NOTE };
})(typeof window !== "undefined" ? window : globalThis);
