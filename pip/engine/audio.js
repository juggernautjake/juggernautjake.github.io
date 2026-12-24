// Pip's sounds: little synth effects (footsteps, jumps, landings, whiffs, hits, pick-ups…) and his gibberish voice, all
// made on the fly with WebAudio. Every pitch comes from a major (pentatonic) scale: Dayspring's sounds stay positive and
// major-key, never minor or eerie. The level follows Dayspring's own "Sounds & chimes" volume, and only the Dayspring page
// that's allowed to make sound (the speaker) makes any.
//   const au = Pip.Audio.create({ volume: () => 0..1 })
//   au.sfx(name, k?) · au.speak(text, mood) → [{ t, dur }] (syllable timings, for the mouth) · au.mute(bool) · au.muted
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // C major pentatonic, several octaves (Hz)
  const PENTA = []; for (let o = 2; o <= 6; o++) for (const n of [0, 2, 4, 7, 9]) PENTA.push(16.352 * Math.pow(2, o + n / 12));
  const near = (f) => PENTA.reduce((b, x) => (Math.abs(Math.log(x / f)) < Math.abs(Math.log(b / f)) ? x : b), PENTA[0]);

  function create({ volume = () => 0.7, allowed = () => true } = {}) {
    const AU = { ctx: null, master: null, noise: null, muted: false };
    try { AU.muted = root.localStorage?.getItem("pip-muted") === "1"; } catch { /* private */ }
    function ac() {
      if (!allowed()) return null;
      if (!AU.ctx) {
        // on the Dayspring screen: into Dayspring's own sound chain (so it follows the output Dayspring uses and its level)
        const ds = root.dsCore?.audioOut?.();
        const AC = root.AudioContext || root.webkitAudioContext; if (!ds && !AC) return null;
        AU.ctx = ds?.ctx ?? new AC(); AU.routed = Boolean(ds); AU.master = AU.ctx.createGain(); AU.master.connect(ds?.node ?? AU.ctx.destination);
        const b = AU.ctx.createBuffer(1, AU.ctx.sampleRate, AU.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; AU.noise = b;
      }
      if (AU.ctx.state === "suspended") AU.ctx.resume().catch(() => {});
      AU.master.gain.value = AU.muted || AU.hushed ? 0 : AU.routed ? 0.9 : Math.max(0, Math.min(1.3, volume())) * 0.9;
      return AU.ctx;
    }
    function tone({ type = "square", f0 = 440, f1 = null, dur = 0.1, vol = 0.15, delay = 0, lp = null, bp = null, q = 4, vib = 0 }) {
      const c = ac(); if (!c) return; const t = c.currentTime + delay;
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * 0.04; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let n = o; if (bp) { const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = bp; f.Q.value = q; n.connect(f); n = f; } if (lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; n.connect(f); n = f; }
      n.connect(g); g.connect(AU.master); o.start(t); o.stop(t + dur + 0.03);
    }
    function noise({ dur = 0.08, vol = 0.15, type = "bandpass", f0 = 1000, f1 = null, q = 1, delay = 0 }) {
      const c = ac(); if (!c) return; const t = c.currentTime + delay;
      const s = c.createBufferSource(); s.buffer = AU.noise; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(g); g.connect(AU.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
    }
    const arp = (notes, gap = 0.06, o = {}) => notes.forEach((f, i) => tone({ type: "triangle", f0: f, dur: 0.12, vol: 0.04, delay: i * gap, ...o }));
    const SFX = {
      step: (k = 1) => { noise({ dur: 0.04, vol: 0.05 * k, type: "lowpass", f0: rnd(700, 1100) }); tone({ type: "triangle", f0: rnd(120, 150), f1: 75, dur: 0.035, vol: 0.04 * k }); },
      stepRun: () => { SFX.step(1.4); noise({ dur: 0.025, vol: 0.03, type: "highpass", f0: 3200 }); },
      jump: () => { tone({ type: "square", f0: 262, f1: 523, dur: 0.12, vol: 0.05, lp: 2200 }); noise({ dur: 0.1, vol: 0.035, f0: 900, f1: 2400 }); },
      land: (k = 1) => { tone({ type: "sine", f0: 150 * k, f1: 60, dur: 0.11, vol: 0.18 * k }); noise({ dur: 0.07, vol: 0.06 * k, type: "lowpass", f0: 700 }); },
      dash: () => { noise({ dur: 0.18, vol: 0.12, f0: 500, f1: 3000, q: 2 }); },
      skid: () => noise({ dur: 0.12, vol: 0.06, f0: 1800, q: 3 }),
      whiff: (k = 1) => noise({ dur: 0.075 * k, vol: 0.07, type: "highpass", f0: 1500, f1: 4200 }),
      huff: () => { noise({ dur: 0.16, vol: 0.05, type: "lowpass", f0: 900, f1: 400 }); tone({ type: "triangle", f0: 392, f1: 330, dur: 0.14, vol: 0.03 }); },
      hitL: () => { tone({ type: "sine", f0: 196, f1: 80, dur: 0.08, vol: 0.28 }); noise({ dur: 0.035, vol: 0.18, f0: 2600 }); },
      hitM: () => { tone({ type: "sine", f0: 175, f1: 65, dur: 0.1, vol: 0.32 }); noise({ dur: 0.045, vol: 0.2, f0: 2200 }); },
      hitH: () => { tone({ type: "sine", f0: 147, f1: 50, dur: 0.16, vol: 0.4 }); noise({ dur: 0.08, vol: 0.24, f0: 1600, f1: 500 }); arp([1047, 1319, 1568], 0.05, { vol: 0.035 }); },
      thock: () => { tone({ type: "triangle", f0: 220, f1: 147, dur: 0.07, vol: 0.18 }); noise({ dur: 0.04, vol: 0.12, f0: 1200, q: 3 }); },
      thockH: () => { tone({ type: "triangle", f0: 196, f1: 110, dur: 0.12, vol: 0.24 }); noise({ dur: 0.07, vol: 0.16, f0: 900, q: 2 }); arp([784, 988, 1175], 0.05, { vol: 0.03 }); },
      swish: () => noise({ dur: 0.11, vol: 0.08, type: "bandpass", f0: 700, f1: 2600, q: 1.5 }),
      squeak: () => tone({ type: "square", f0: near(rnd(800, 1000)), f1: near(rnd(1150, 1400)), dur: 0.045, vol: 0.02 }),
      stomp: () => { tone({ type: "sine", f0: 110, f1: 50, dur: 0.14, vol: 0.24 }); noise({ dur: 0.09, vol: 0.06, type: "lowpass", f0: 500 }); },
      pop: () => tone({ type: "triangle", f0: 659, f1: 988, dur: 0.07, vol: 0.05 }),
      boop: () => { tone({ type: "triangle", f0: 523, f1: 784, dur: 0.09, vol: 0.06 }); },
      thup: () => { tone({ type: "sine", f0: 196, f1: 110, dur: 0.08, vol: 0.12 }); noise({ dur: 0.05, vol: 0.04, type: "lowpass", f0: 800 }); },
      creak: () => { tone({ type: "triangle", f0: 294, f1: 262, dur: 0.12, vol: 0.03 }); noise({ dur: 0.08, vol: 0.02, f0: 1400, q: 6 }); },
      flop: () => { noise({ dur: 0.14, vol: 0.06, type: "lowpass", f0: 600, f1: 300 }); tone({ type: "sine", f0: 130, f1: 98, dur: 0.12, vol: 0.08 }); },
      hum: () => [523, 587, 659, 784, 659, 523].forEach((f, i) => tone({ type: "triangle", f0: f, dur: 0.17, vol: 0.04, delay: i * 0.19 })),
      sparkle: () => arp([1568, 2093, 2637]),
      ding: () => { arp([784, 988, 1175, 1568], 0.07, { vol: 0.06, dur: 0.3 }); },
      done: () => { arp([523, 659, 784, 1047, 1319], 0.06, { vol: 0.05, dur: 0.26 }); },
      tick: () => tone({ type: "triangle", f0: 1319, dur: 0.03, vol: 0.02 }),
      locked: () => { tone({ type: "triangle", f0: 659, dur: 0.08, vol: 0.04 }); tone({ type: "triangle", f0: 523, dur: 0.12, vol: 0.04, delay: 0.09 }); },
    };
    // the voice: one squeaky syllable per vowel group, each on a note of the major scale, tinted by the mood
    const VOICE = { neutral: { p: 440, type: "square", len: 0.085 }, happy: { p: 523, type: "square", len: 0.08, up: 1 }, excited: { p: 659, type: "square", len: 0.07, up: 1 },
      sad: { p: 330, type: "triangle", len: 0.13, down: 1 }, angry: { p: 262, type: "sawtooth", len: 0.08 }, cry: { p: 392, type: "triangle", len: 0.12, vib: 7, down: 1 }, tired: { p: 294, type: "triangle", len: 0.16, down: 1 } };
    function speak(text, mood = "neutral") {
      const v = VOICE[mood] ?? VOICE.neutral, groups = (String(text).toLowerCase().match(/[aeiouy]+/g) ?? ["a"]).slice(0, 10), out = []; let t = 0;
      groups.forEach((g, i) => {
        const last = i === groups.length - 1;
        const f = near(v.p * rnd(0.88, 1.14) * (/[ou]/.test(g) ? 0.89 : 1) * (/[ie]/.test(g) ? 1.12 : 1));
        const f1 = v.up && last ? near(f * 1.5) : v.down && last ? near(f * 0.75) : f;
        const dur = v.len * (last ? 1.6 : 1) * rnd(0.85, 1.15);
        tone({ type: v.type, f0: f, f1, dur, vol: 0.055, delay: t, bp: rnd(900, 1700), q: 2.5, lp: 3200, vib: v.vib || 0 });
        out.push({ t, dur }); t += dur + 0.028;
      });
      if (/!/.test(text) && mood !== "sad") tone({ type: "triangle", f0: 1047, f1: 1568, dur: 0.06, vol: 0.025, delay: t });
      return out;
    }
    return {
      sfx(name, k) { try { SFX[name]?.(k); } catch { /* audio not ready */ } },
      speak(text, mood) { try { return speak(text, mood); } catch { return []; } },
      tone, noise, unlock: () => ac(), get out() { ac(); return AU.master; }, get routed() { return Boolean(AU.routed); },
      mute(on) { AU.muted = on ?? !AU.muted; try { root.localStorage?.setItem("pip-muted", AU.muted ? "1" : "0"); } catch { /* private */ } if (AU.master) AU.master.gain.value = AU.muted || AU.hushed ? 0 : AU.routed ? 0.9 : volume(); return AU.muted; },
      close() { try { if (!AU.routed) AU.ctx?.close(); else AU.master?.disconnect(); } catch { /* gone */ } AU.ctx = null; },
      // (a cutscene has the stage: Pip's own sounds (steps, hits, his babble) go quiet with the rest of the farm)
      hush(on) { on = Boolean(on); if (AU.hushed === on) return; AU.hushed = on; if (AU.master) AU.master.gain.value = AU.muted || on ? 0 : AU.routed ? 0.9 : Math.max(0, Math.min(1.3, volume())) * 0.9; },
      get muted() { return AU.muted; }, SFX: Object.keys(SFX),
    };
  }
  Pip.Audio = { create, PENTA, pick };
})(typeof window !== "undefined" ? window : globalThis);
