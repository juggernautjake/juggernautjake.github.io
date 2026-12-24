// Pip's Homestead: THE SYNTH WORKSHOP's renderer (creator PLAN §38.3, phase C72.2). A sound PATCH is tiny data
// (`assets/sounds/patches.json`, format "pip-sound-patch") that this renders, the same in the game, the creator's Sounds
// room and Node (tests, baking), to a buffer of samples: deterministic for a seed, licence-free, on-style.
//
//   A PATCH: { about, dur (s), pitch (× every frequency), gain, room: { mix, decay }?, layers: [layer] }
//   LAYERS (every one: t (start, s), dur (s), vol (0..1), attack (s), and the envelope's curve "exp" | "lin"):
//     noise   { color: "white" | "pink" | "brown", filter: { type: "lp" | "hp" | "bp", f, f1?, q } }   a burst: a strike,
//             a splinter, a rustle, a puff of dust (f → f1 sweeps over the layer)
//     tone    { wave: "sine" | "tri" | "square" | "saw", f, f1? }   a thump (a falling sine), a knock
//     modal   { modes: [[f, decay s, amp], ...] | { n, f: [lo, hi], decay: [lo, hi], amp: [lo, hi] }, strike (s)? }
//             MODAL RESONATORS: struck glass, china, a crock, tin and iron ring as a handful of decaying sines; random
//             modes (n of them, from the seed) make a china "smash" or a glass "tink"
//     grains  { n, spread (s), shape: "decay" | "bounce", grain: { kind: "noise" | "modal", dur: [lo, hi], f: [lo, hi],
//             q?, decay?: [lo, hi], modes? }, fall (how much later grains fade, 0..1) }   GRANULAR layers: debris tails
//             (shards skittering, stone crumbling, straw crunching, gravel, snow)
//   The room (`room`): a small Schroeder reverb for the patch's tail (mix 0..1, decay s).
//
//   Village.Synth = { SR, render(patch, { sr, seed, pitch }) → Float32Array, loudness(buf, sr) → LUFS (BS.1770, gated;
//     a sound shorter than 0.4 s is one block), peak(buf), normalize(buf, sr, lufs) → gain applied, centroid(buf, sr) →
//     Hz (the spectral "brightness", for the tests' "three different breaks"), validate(patch) → [problem], wav(buf, sr)
//     → Uint8Array (16-bit mono, for baking to sounds/sfx/), LAYERS }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const SR = 44100, TAU = Math.PI * 2;
  const LAYERS = ["noise", "tone", "modal", "grains"];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const range = (r, d) => (Array.isArray(r) ? [num(r[0], d[0]), num(r[1] ?? r[0], d[1])] : Number.isFinite(Number(r)) ? [Number(r), Number(r)] : d);
  // a seeded random (mulberry32): the same patch and seed always make the same sound
  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---- a biquad (RBJ), coefficients updated per block so a filter can sweep
  function biquad(type, f, q, sr) {
    const w = TAU * clamp(f, 10, sr * 0.45) / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * Math.max(0.05, q));
    let b0, b1, b2, a0, a1, a2;
    if (type === "hp") { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; }
    else if (type === "bp") { b0 = al; b1 = 0; b2 = -al; }
    else { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al;
    return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  }
  function shelf(f, gainDb, q, sr) {   // (a high shelf, for the loudness meter's K-weighting)
    const A = Math.pow(10, gainDb / 40), w = TAU * f / sr, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q), r = 2 * Math.sqrt(A) * al;
    const a0 = (A + 1) - (A - 1) * cs + r;
    return [A * ((A + 1) + (A - 1) * cs + r) / a0, -2 * A * ((A - 1) + (A + 1) * cs) / a0, A * ((A + 1) + (A - 1) * cs - r) / a0, 2 * ((A - 1) - (A + 1) * cs) / a0, ((A + 1) - (A - 1) * cs - r) / a0];
  }
  function runFilter(x, c) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }

  // the envelope: a quick attack, then down to -60 dB at the end (exponential), or a straight line
  function env(i, n, att, curve) {
    if (i < att) return att > 0 ? i / att : 1;
    const t = (i - att) / Math.max(1, n - att);
    return curve === "lin" ? 1 - t : Math.pow(0.001, t) * (1 - t * 0.02);
  }

  // ---- the layers (each adds into out from sample s0)
  function noiseLayer(out, L, sr, R, P, s0, n) {
    const fl = L.filter ?? { type: "lp", f: 2000 }, type = fl.type ?? "lp", f0 = num(fl.f, 2000) * P, f1 = num(fl.f1, num(fl.f, 2000)) * P, q = num(fl.q, 0.8);
    const att = Math.round(num(L.attack, 0.003) * sr), vol = num(L.vol, 0.5), color = L.color ?? "white";
    let b0 = 0, b1 = 0, b2 = 0, br = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0, c = null;
    for (let i = 0; i < n && s0 + i < out.length; i++) {
      if (i % 64 === 0) c = biquad(type, f0 * Math.pow(f1 / f0, i / n), q, sr);
      let w = R() * 2 - 1;
      if (color === "pink") { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; w = (b0 + b1 + b2 + w * 0.1848) * 0.25; }
      else if (color === "brown") { br = (br + 0.02 * w) / 1.02; w = br * 3.5; }
      const v = c[0] * w + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = w; y2 = y1; y1 = v;
      out[s0 + i] += v * vol * env(i, n, att, L.curve);
    }
  }
  function toneLayer(out, L, sr, R, P, s0, n) {
    const f0 = num(L.f, 200) * P, f1 = num(L.f1, num(L.f, 200)) * P, wave = L.wave ?? "sine", vol = num(L.vol, 0.5), att = Math.round(num(L.attack, 0.004) * sr);
    let ph = R();
    for (let i = 0; i < n && s0 + i < out.length; i++) {
      const f = f0 * Math.pow(f1 / f0, i / n); ph += f / sr; ph -= Math.floor(ph);
      const v = wave === "square" ? (ph < 0.5 ? 1 : -1) * 0.6 : wave === "saw" ? (ph * 2 - 1) * 0.6 : wave === "tri" ? (ph < 0.5 ? ph * 4 - 1 : 3 - ph * 4) : Math.sin(ph * TAU);
      out[s0 + i] += v * vol * env(i, n, att, L.curve);
    }
  }
  // modal: each mode a decaying sine (its own decay); a short strike of noise excites it
  function modesOf(spec, R, P) {
    if (Array.isArray(spec)) return spec.map(([f, d, a]) => [num(f, 1000) * P, Math.max(0.005, num(d, 0.2)), num(a, 0.5)]);
    const n = clamp(Math.round(num(spec?.n, 6)), 1, 80), fr = range(spec?.f, [800, 4000]), dr = range(spec?.decay, [0.05, 0.3]), ar = range(spec?.amp, [0.3, 1]);
    const out = []; for (let k = 0; k < n; k++) out.push([fr[0] * Math.pow(fr[1] / fr[0], R()) * P, dr[0] + (dr[1] - dr[0]) * R(), ar[0] + (ar[1] - ar[0]) * R()]);
    return out;
  }
  function addModes(out, modes, sr, R, s0, n, vol, strike) {
    const sum = modes.reduce((s, m) => s + m[2], 0) || 1, k = vol / Math.sqrt(sum * modes.length) * 1.6;
    for (const [f, d, a] of modes) {
      if (f >= sr * 0.45) continue;
      const w = TAU * f / sr, dec = Math.exp(-1 / (d * sr * 0.145)); let amp = a * k, ph = R() * TAU;
      const m = Math.min(n, Math.ceil(d * sr * 1.2));
      for (let i = 0; i < m && s0 + i < out.length; i++) { out[s0 + i] += Math.sin(ph + w * i) * amp; amp *= dec; }
    }
    if (strike > 0) { const sn = Math.round(strike * sr); for (let i = 0; i < sn && s0 + i < out.length; i++) out[s0 + i] += (R() * 2 - 1) * vol * 0.35 * (1 - i / sn); }
  }
  function modalLayer(out, L, sr, R, P, s0, n) { addModes(out, modesOf(L.modes, R, P), sr, R, s0, n, num(L.vol, 0.5), num(L.strike, 0.002)); }
  // grains: many tiny events over a spread; "decay" crowds them early, "bounce" spaces them like things settling
  function grainsLayer(out, L, sr, R, P, s0) {
    const n = clamp(Math.round(num(L.n, 12)), 1, 400), spread = Math.max(0.01, num(L.spread, 0.4)), g = L.grain ?? {}, vol = num(L.vol, 0.3), fall = clamp(num(L.fall, 0.7), 0, 1);
    const dr = range(g.dur, [0.01, 0.04]), fr = range(g.f, [800, 3000]), q = num(g.q, 2), decr = range(g.decay, [0.02, 0.08]);
    const times = [];
    if (L.shape === "bounce") { let t = 0, gap = spread * 0.32; for (let k = 0; k < n; k++) { times.push(t + (R() - 0.5) * gap * 0.3); t += gap; gap *= 0.72 + R() * 0.1; } }
    else for (let k = 0; k < n; k++) times.push(spread * Math.pow(R(), 1.8));
    for (const t of times) {
      const st = s0 + Math.round(Math.max(0, t) * sr), d = dr[0] + (dr[1] - dr[0]) * R(), len = Math.round(d * sr), a = vol * (1 - fall * clamp(t / spread, 0, 1)) * (0.5 + R() * 0.5);
      const f = fr[0] * Math.pow(fr[1] / fr[0], R()) * P;
      if (g.kind === "modal") { const modes = g.modes ? modesOf(g.modes, R, P * f / 1000) : [[f, decr[0] + (decr[1] - decr[0]) * R(), 1], [f * (1.5 + R() * 1.2), (decr[0] + (decr[1] - decr[0]) * R()) * 0.6, 0.5]]; addModes(out, modes, sr, R, st, Math.round(Math.max(d, decr[1]) * sr * 1.2), a, 0.0008); }
      else { const c = biquad("bp", f, q, sr); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const att = Math.max(1, Math.round(len * 0.1)); for (let i = 0; i < len && st + i < out.length; i++) { const w = R() * 2 - 1, v = c[0] * w + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = w; y2 = y1; y1 = v; out[st + i] += v * a * 1.8 * env(i, len, att, "exp"); } }
    }
  }
  // the room: four combs into two allpasses (Schroeder), the delays scaled to the sample rate
  function room(buf, sr, mix, decay) {
    if (!(mix > 0)) return buf;
    const D = [1557, 1617, 1491, 1422].map((d) => Math.round(d * sr / 44100)), A = [225, 556].map((d) => Math.round(d * sr / 44100));
    const wet = new Float32Array(buf.length);
    for (const d of D) { const g = Math.pow(0.001, d / sr / Math.max(0.05, decay)), line = new Float32Array(d); let p = 0, lp = 0; for (let i = 0; i < buf.length; i++) { const y = line[p]; lp = y * 0.6 + lp * 0.4; line[p] = buf[i] + lp * g; p = (p + 1) % d; wet[i] += y * 0.25; } }
    for (const d of A) { const line = new Float32Array(d); let p = 0; for (let i = 0; i < wet.length; i++) { const y = line[p], x = wet[i]; line[p] = x + y * 0.5; wet[i] = y - x * 0.5; p = (p + 1) % d; } }
    for (let i = 0; i < buf.length; i++) buf[i] = buf[i] * (1 - mix * 0.5) + wet[i] * mix;
    return buf;
  }

  function render(patch, o = {}) {
    const sr = o.sr ?? SR, R = rng(o.seed ?? 1), P = num(patch?.pitch, 1) * num(o.pitch, 1);
    const dur = clamp(num(patch?.dur, 0.5), 0.01, 6), out = new Float32Array(Math.ceil(dur * sr));
    for (const L of patch?.layers ?? []) {
      const s0 = Math.round(num(L.t, 0) * sr), n = Math.round(clamp(num(L.dur, dur - num(L.t, 0)), 0.001, dur) * sr);
      if (L.kind === "noise") noiseLayer(out, L, sr, R, P, s0, n);
      else if (L.kind === "tone") toneLayer(out, L, sr, R, P, s0, n);
      else if (L.kind === "modal") modalLayer(out, L, sr, R, P, s0, n);
      else if (L.kind === "grains") grainsLayer(out, L, sr, R, P, s0);
    }
    if (patch?.room) room(out, sr, num(patch.room.mix, 0.2), num(patch.room.decay, 0.6));
    const g = num(patch?.gain, 1), fade = Math.min(out.length, Math.round(0.006 * sr));
    for (let i = 0; i < out.length; i++) out[i] *= g;
    for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
    return out;
  }

  // ---- measuring
  function loudness(buf, sr = SR) {
    const k = runFilter(runFilter(buf, shelf(1681.97, 4, 0.7071, sr)), biquad("hp", 38.13, 0.5003, sr));
    const blk = Math.round(0.4 * sr), hop = Math.round(0.1 * sr), ms = [];
    if (k.length <= blk) { let s = 0; for (let i = 0; i < k.length; i++) s += k[i] * k[i]; ms.push(s / Math.max(1, k.length)); }
    else for (let a = 0; a + blk <= k.length; a += hop) { let s = 0; for (let i = a; i < a + blk; i++) s += k[i] * k[i]; ms.push(s / blk); }
    const L = (m) => -0.691 + 10 * Math.log10(Math.max(1e-12, m));
    const abs = ms.filter((m) => L(m) > -70); if (!abs.length) return -70;
    const mean = abs.reduce((s, m) => s + m, 0) / abs.length, rel = abs.filter((m) => L(m) > L(mean) - 10);
    return L((rel.length ? rel : abs).reduce((s, m) => s + m, 0) / (rel.length || abs.length));
  }
  const peak = (buf) => { let p = 0; for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > p) p = a; } return p; };
  // scale to a loudness (never past a peak of 0.95): the gain used
  function normalize(buf, sr, lufs) {
    const now = loudness(buf, sr); if (now <= -69) return 1;
    let g = Math.pow(10, (lufs - now) / 20); const p = peak(buf); if (p * g > 0.95) g = 0.95 / p;
    for (let i = 0; i < buf.length; i++) buf[i] *= g;
    return g;
  }
  // the spectral centroid (a 1024-point DFT every 512 samples where the sound is loud; plenty for a test)
  // the spectral centroid: a Hann-windowed 1024-point FFT every 512 samples where the sound is loud (its "brightness")
  function fft(re, im) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= n; len <<= 1) { const ang = -TAU / len, wr = Math.cos(ang), wi = Math.sin(ang); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
  }
  function centroid(buf, sr = SR) {
    const N = 1024, re = new Float64Array(N), im = new Float64Array(N); let num0 = 0, den = 0; const pk = peak(buf);
    for (let a = 0; a + N <= buf.length || (a === 0 && buf.length); a += 512) {
      let e = 0; for (let i = 0; i < N; i++) { const x = buf[a + i] ?? 0; re[i] = x * (0.5 - 0.5 * Math.cos(TAU * i / N)); im[i] = 0; e += x * x; }
      if (Math.sqrt(e / N) >= pk * 0.05) { fft(re, im); for (let k = 1; k < N / 2; k++) { const m = Math.hypot(re[k], im[k]); num0 += m * k * sr / N; den += m; } }
      if (a + N > buf.length) break;
    }
    return den ? num0 / den : 0;
  }
  function validate(p) {
    const out = [];
    if (!p || typeof p !== "object") return ["not a patch"];
    if (!(num(p.dur, 0) > 0 && num(p.dur, 0) <= 6)) out.push("dur should be 0..6 s");
    if (!Array.isArray(p.layers) || !p.layers.length) out.push("layers: at least one");
    (p.layers ?? []).forEach((L, i) => {
      if (!LAYERS.includes(L?.kind)) out.push(`layers.${i}.kind should be one of ${LAYERS.join(", ")}`);
      if (L?.vol != null && !(num(L.vol, -1) >= 0 && num(L.vol, 9) <= 2)) out.push(`layers.${i}.vol should be 0..2`);
      if (L?.t != null && !(num(L.t, -1) >= 0)) out.push(`layers.${i}.t should be ≥ 0`);
    });
    return out;
  }
  function wav(buf, sr = SR) {
    const n = buf.length, b = new ArrayBuffer(44 + n * 2), d = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, "data"); d.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.round(clamp(buf[i], -1, 1) * 32767), true);
    return new Uint8Array(b);
  }

  V.Synth = { SR, LAYERS, render, loudness, peak, normalize, centroid, validate, wav, rng };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Synth;
})(typeof window !== "undefined" ? window : globalThis);
