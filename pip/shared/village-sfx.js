// Pip's Homestead: SOUND EVENTS (creator PLAN §38.2–§38.4, phase C72). Everything that makes a sound can name an
// EVENT ("break.glass", "step.stone", "hit.tin"): this plays it. An event (assets/sounds/events.json, bundled into
// shared/village-sfx-data.js as Village.SfxData) lists its variations (synth patches rendered by shared/village-synth.js,
// the game's recorded sets, library files, the made-up sounds), how it plays (random pitch and volume, a gap between
// repeats, how many at once, its tier), how loud it is to the hearing model and its caption.
// It rides on village-audio.js (the mixer, the walls and floors, the buses): three anchored hooks there ask this file
// for an event's tier, gap and voices and let it play one; the breakables (village-damage.js) ask forMaterial() for
// their hit, deflect and break; footsteps get their SURFACE (O109): the floor's material (a floor's id, then its
// family, then the kit's tiles), a rug or mat on the floor, outdoors grass (the porch boards, the footpath's earth), snow
// and puddles from the weather; footwear changes the voice (GrandPip's boots clomp, paws tick).
//   Village.Sfx = { data(), use(data) (the Sounds room's own copy), has(name), event(name), tier(name), gap(name),
//     voices(name), caption(name), hearAs(name) (step.* → "step" for the hearing model), forMaterial(mat, kind),
//     takes(name), render(name, i, sr) → Float32Array (normalised to the event's loudness), playOn(ctx, bus, name, o)
//     → { dur, stop } | null, surfaceOfMat(mat), stepFor(name, x, y, src), install(game) → S, log, LUFS }
//   S (game.sfx) = { surfaceAt(x, y) → surface, here() → { surface, why }, warm(), log }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const LUFS = { front: -24, middle: -29, detail: -37 };   // (tools/creator/shared/audio/sound-format.mjs TIER_LUFS)
  const BASE = (() => { try { const src = root.document?.currentScript?.src; return src ? new URL("../sounds/", src).href : "sounds/"; } catch { return "sounds/"; } })();
  let D = null, game = null;
  const data = () => D ?? V.SfxData ?? { events: {}, patches: {}, surfaces: {}, footwear: {} };
  const log = [];
  const rnd = (r, d = 1) => (Array.isArray(r) ? r[0] + Math.random() * (r[1] - r[0]) : d);
  const RUN = /\.run$/;
  const base = (name) => String(name ?? "").replace(RUN, "");
  const event = (name) => data().events?.[base(name)] ?? null;
  const has = (name) => Boolean(event(name)?.vars?.length);
  const RENDER = new Map(), BUF = new WeakMap(), FILES = new Map(), lastTake = {};
  function use(d) { D = d; RENDER.clear(); }

  // every playable take of an event: a patch gives one per seed
  function takes(name) {
    const e = event(name); if (!e) return [];
    return (e.vars ?? []).flatMap((v, vi) => (v.patch ? Array.from({ length: Math.max(1, v.seeds ?? 1) }, (_, s) => ({ vi, patch: v.patch, seed: s + 1 })) : [{ vi, ...v }]));
  }
  // a patch take's samples, normalised to the event's loudness (cached)
  function render(name, i = 0, sr = 44100) {
    const S = V.Synth, e = event(name), t = takes(name)[i]; if (!S || !e || !t?.patch) return null;
    const key = `${base(name)}|${i}|${sr}`; if (RENDER.has(key)) return RENDER.get(key);
    const p = data().patches?.[t.patch]; if (!p) return null;
    const b = S.render(p, { sr, seed: t.seed }); S.normalize(b, sr, e.lufs ?? LUFS[e.tier] ?? LUFS.middle);
    if (RENDER.size > 400) RENDER.delete(RENDER.keys().next().value);
    RENDER.set(key, b); return b;
  }
  function bufferOf(ctx, name, i) {
    let m = BUF.get(ctx); if (!m) BUF.set(ctx, (m = new Map()));
    const key = `${base(name)}|${i}`; if (m.has(key)) return m.get(key);
    const s = render(name, i, ctx.sampleRate); if (!s) return null;
    const b = ctx.createBuffer(1, s.length, ctx.sampleRate); b.copyToChannel ? b.copyToChannel(s, 0) : b.getChannelData(0).set(s);
    m.set(key, b); return b;
  }
  function fileBuffer(ctx, file) {
    const k = file; const f = FILES.get(k);
    if (f?.buf) return f.buf; if (f) return null;
    FILES.set(k, { loading: true });
    try { root.fetch(BASE + file).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))).then((ab) => ctx.decodeAudioData(ab)).then((buf) => FILES.set(k, { buf })).catch(() => FILES.set(k, { failed: true })); } catch { FILES.set(k, { failed: true }); }
    return null;
  }
  // the footwear (who → shoes, boots, bare, paws) and a run's extra weight
  function feet(name, src) {
    const F = data().footwear ?? {}, who = typeof src === "string" ? src : src?.id ?? src?.who ?? null;
    const kind = (who && F.who?.[who]) || null, K = (kind && F.kinds?.[kind]) || { rate: 1, k: 1 };
    const R = RUN.test(String(name)) ? F.run ?? { rate: 1.06, k: 1.3 } : { rate: 1, k: 1 };
    return /^step\./.test(String(name)) ? { rate: (K.rate ?? 1) * (R.rate ?? 1), k: (K.k ?? 1) * (R.k ?? 1), lp: K.lp ?? 0 } : { rate: 1, k: 1, lp: 0 };
  }
  // play one take of an event into a bus. o: { k, rate, src, sample(slot, { k, rate }) → handle | null,
  // synth(fn, k) → handle | null } (village-audio.js passes its recorded sets and made-up sounds)
  function playOn(ctx, bus, name, o = {}) {
    const e = event(name); if (!e || !ctx) return null;
    const T = takes(name); if (!T.length) return null;
    const fw = feet(name, o.src), rate = (o.rate ?? 1) * rnd(e.pitch) * fw.rate, k = (o.k ?? 1) * rnd(e.vol) * (e.gain ?? 1) * fw.k;
    // a random take, never the same one twice running (when there's a choice); one that can't play yet falls to the next
    let start = Math.floor(Math.random() * T.length); if (T.length > 1 && start === lastTake[name]) start = (start + 1) % T.length;
    for (let n = 0; n < T.length; n++) {
      const i = (start + n) % T.length, t = T[i]; let h = null;
      if (t.slot) h = o.sample?.(t.slot, { k, rate }) ?? null;
      else if (t.synth) h = o.synth?.(t.synth, k) ?? null;
      else {
        const buf = t.patch ? bufferOf(ctx, name, i) : t.file ? fileBuffer(ctx, t.file) : null; if (!buf) continue;
        const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = k * (t.gain ?? 1);
        let node = s; if (fw.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = fw.lp; s.connect(f); node = f; }
        node.connect(g); g.connect(bus);
        const off = t.file ? Math.max(0, t.start ?? 0) : 0, len = t.file && t.end != null ? Math.max(0.01, t.end - off) : undefined;
        s.start(ctx.currentTime, off, len);
        const dur = (len ?? buf.duration - off) / rate;
        h = { dur, stop: () => { try { g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03); s.stop(ctx.currentTime + 0.15); } catch { /* done */ } } };
      }
      if (h) { lastTake[name] = i; note(name, o); return h; }
    }
    return null;
  }
  function note(name, o) { log.push({ name, t: Date.now(), src: typeof o.src === "string" ? o.src : o.src?.id ?? null, surface: o.surface ?? (/^step.([a-z]+)/.exec(String(name))?.[1] ?? null) }); if (log.length > 80) log.shift(); }

  // ---- the breakables: an event per material and kind ("break.glass"); null keeps the material's own sound
  const forMaterial = (mat, kind) => { const n = `${kind}.${mat}`; return mat && has(n) ? n : null; };

  // ---- surfaces (O109)
  function surfaceOfMat(mat) {
    const S = data().surfaces ?? {}; if (!mat) return null;
    if (S.ids?.[mat]) return S.ids[mat];
    if (S.tiles?.[mat]) return S.tiles[mat];
    const fam = V.Materials?.BY_ID?.[mat]?.fam ?? V.Materials?.LIST?.find?.((m) => m.id === mat)?.fam;
    if (fam && S.families?.[fam]) return S.families[fam];
    if (/^tile:/.test(mat)) return S.inside ?? "wood";
    return null;
  }
  const segDist = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L)); return Math.hypot(px - a[0] - u * dx, py - a[1] - u * dy); };
  function surfaceAt(x, y) { return where(x, y).surface; }
  function where(x, y) {
    const S = data().surfaces ?? {}, g = game; if (!g || !Number.isFinite(x) || !Number.isFinite(y)) return { surface: S.outside ?? "grass", why: "no place" };
    const H = g.house;
    if (H?.FLOORS) for (let f = 0; f < H.FLOORS.length; f++) {
      const F = H.FLOORS[f], oy = H.OYS?.[f]; if (oy == null || F == null) continue;
      const lx = x - H.OX, ly = y - oy, W = F.W ?? F._src?.W ?? 0, Dp = F.D ?? F._src?.D ?? 0;
      if (lx < 0 || ly < 0 || lx >= W || ly >= Dp) continue;
      // a rug or mat on the floor first
      for (const it of F.items ?? []) {
        const nm = String(it.n ?? it.a ?? ""); const dec = (S.decals ?? []).find((d) => new RegExp(d.match).test(nm)); if (!dec) continue;
        const b = it.id != null ? H.footOf?.(f, it.id) : null; const inB = b && Number.isFinite(b.x0) ? lx >= b.x0 && lx <= b.x1 && ly >= b.y0 && ly <= b.y1 : Math.hypot(lx - (it.x ?? 0), ly - (it.y ?? 0)) <= (dec.r ?? 14);
        if (inB) return { surface: dec.surface, why: `on ${nm}` };
      }
      const src = F._src, grid = 8, row = Math.floor(ly / grid), col = Math.floor(lx / grid);
      let mat = src?.cells?.base?.mat ?? (F.floor ? "tile:" + F.floor : null);
      for (const Lr of src?.cells?.layers ?? []) if ((Lr.area ?? []).some(([r, c0, c1]) => r === row && col >= c0 && col <= c1)) mat = Lr.mat ?? mat;
      return { surface: surfaceOfMat(mat) ?? S.inside ?? "wood", why: `the floor's ${mat ?? "boards"}` };
    }
    // outdoors: snow and puddles by the weather, the porch boards, the footpath's earth, else grass
    const L = g.vil?.L, w = g.vil?.weather?.st, Wt = S.weather ?? {};
    if (L?.porch && y <= L.porch.y1 + 0.5 && x >= L.porch.x0 && x <= L.porch.x1 && y >= (L.porch.y0 ?? L.porch.y1 - 40)) return { surface: S.porch ?? "wood", why: "the porch" };
    if (w && w.snow > (Wt.snow ?? 0.35)) return { surface: "snow", why: "snow on the ground" };
    if (w && w.rain > (Wt.rain ?? 0.35) && Math.random() < (Wt.puddle ?? 0.3)) return { surface: "water", why: "a puddle (rain)" };
    { const gt = V.Terrain?.groundAt?.(L, x, y); if (gt?.surface) return { surface: gt.surface, why: gt.why }; }   // (C65: the map's footbridge, water's bank, painted ground)
    const fp = L?.footpath; if (Array.isArray(fp)) for (let i = 1; i < fp.length; i++) { const a = fp[i - 1], b = fp[i], A = Array.isArray(a) ? a : [a.x, a.y], B = Array.isArray(b) ? b : [b.x, b.y]; if (segDist(x, y, A, B) < 7) return { surface: "dirt", why: "the footpath" }; }
    return { surface: S.outside ?? "grass", why: "the grass" };
  }
  // the family's steps (village-audio.js asks): a recorded "stepWood" / "stepGrass" stays itself on its own surface;
  // anywhere else it becomes that surface's event
  function stepFor(name, x, y, src) {
    if (!game || x == null || (name !== "stepWood" && name !== "stepGrass" && name !== "step")) return null;
    const s = surfaceAt(x, y), own = name === "stepWood" ? "wood" : name === "stepGrass" ? "grass" : null;
    if (!s || s === own || !has("step." + s)) return null;
    void src; return "step." + s;
  }

  // ---- in the game
  function install(g) {
    game = g;
    const S = { log, surfaceAt, here: () => where(g.pc?.x, g.pc?.y), warm };
    // Pip's own steps (engine/audio.js, from the controller): on grass and boards his own little step as always;
    // anywhere else the surface's event (through the farm's audio, as his own sound: no falloff)
    const pa = g.pipAudio;
    if (pa?.sfx && !pa.__sfxSteps) {
      const sfx0 = pa.sfx.bind(pa); pa.__sfxSteps = true;
      pa.sfx = (name, k) => {
        if ((name === "step" || name === "stepRun") && g.audio?.sfx && !g.cutscene?.playing) {
          const w = where(g.pc?.x, g.pc?.y), ev = "step." + w.surface + (name === "stepRun" ? ".run" : "");
          if (w.surface !== "grass" && w.surface !== "wood" && has(ev)) { S.last = w; g.audio.sfx(ev, { k: (k ?? 1) * 0.9 }); return; }
          S.last = w;
        }
        return sfx0(name, k);
      };
    }
    // the takes rendered ahead, a little at a time, so the first break doesn't wait for its synth
    function warm() {
      const names = Object.keys(data().events ?? {}), q = names.flatMap((n) => takes(n).map((t, i) => (t.patch ? [n, i] : null)).filter(Boolean));
      let i = 0; const step = () => { const t0 = Date.now(); while (i < q.length && Date.now() - t0 < 12) { render(q[i][0], q[i][1], 44100); i++; } if (i < q.length) setTimeout(step, 30); };
      setTimeout(step, 1500);
    }
    warm();
    return S;
  }

  // ---- the dev console (devconsole.js reads Village.DevCommands)
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("sfx", { help: "sfx [list [word] | play <event> | here | log] — the sound events (creator C72): list them, play one, the surface under Pip, the last ones played", run(a) {
      const sub = a[0] ?? "list";
      if (sub === "play") { const n = a[1]; if (!has(n)) return [err(`no sound event "${n ?? ""}" (sfx list)`)]; G?.audio?.sfx?.(n, {}); return [ok("played " + n)]; }
      if (sub === "here") { const w = G?.sfx?.here?.() ?? where(G?.pc?.x, G?.pc?.y); return [ok(`Pip stands on ${w.surface} (${w.why})`)]; }
      if (sub === "log") return log.length ? log.slice(-12).map((l) => dim(`${new Date(l.t).toLocaleTimeString()} ${l.name}${l.surface ? " · " + l.surface : ""}${l.src ? " · " + l.src : ""}`)) : [dim("nothing played yet")];
      const q = sub === "list" ? a[1] ?? "" : sub, L = Object.entries(data().events ?? {}).filter(([n]) => n.includes(q));
      return L.length ? L.slice(0, 40).map(([n, e]) => dim(`${n} · ${e.tier ?? "middle"} · ${(e.vars ?? []).length} variation(s)`)).concat(L.length > 40 ? [dim(`… ${L.length - 40} more`)] : []) : [dim("no events match")];
    } });
  });

  V.Sfx = { LUFS, data, use, has, event, takes, render, playOn, forMaterial, surfaceOfMat, stepFor, install, log,
    tier: (n) => event(n)?.tier ?? null, gap: (n) => event(n)?.gap ?? null, voices: (n) => event(n)?.voices ?? null,
    caption: (n) => event(n)?.caption ?? null, hearAs: (n) => (/^step\./.test(String(n)) ? "step" : n), where: (x, y) => where(x, y) };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Sfx;
})(typeof window !== "undefined" ? window : globalThis);
