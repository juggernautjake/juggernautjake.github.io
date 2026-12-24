// Captions and audio accessibility (creator PLAN §38.9, O110, phase C73.5). Voiced lines always show their text (the
// speech bubbles, as they always have); this adds, when the player turns it on (OFF by default: Settings → Captions):
//   SOUND CAPTIONS  a line for each meaningful sound, in brackets: "[a door creaks]", "[Biscuit barks]", "[thunder
//                   rumbles]", "[♪ GrandPip plays the banjo]". From the sound event's own caption (assets/sounds/
//                   events.json, Village.Sfx.caption) first, then this file's table for the game's older sound names;
//                   a sound with no caption shows none (the breeze, Pip's own steps). Footsteps only when they're heard
//                   through a wall. The same caption again within a moment just stays up longer
//   SPEECH          who's speaking and what they say ("Mom: Pip! Supper's ready!"), from the same bubbles: always, only
//                   when the speaker is off-screen or on the other side of a wall, or never
//   WHERE FROM      a sound whose source is off to one side of the screen gets an arrow (◀ [Biscuit barks]) : the visual
//                   cue for a sound the player might only hear
//   HOW IT LOOKS    the size (small, medium, large, extra large), the background (none: an outline round the letters;
//                   soft: a dim band; solid: black), speaker names on or off. Names are bold and coloured, never colour alone
//   MONO            the game's sound folded to one channel (Village.Audio's setMono), for one ear or one speaker
// Settings (game.settings, saved with the others; the village page's Settings and Dayspring's game menu both set them):
//   captions (false) · captionSpeech ("always" | "offscreen" | "off") · captionNames (true) · captionSize ("s" | "m" |
//   "l" | "xl") · captionBg ("none" | "soft" | "solid") · captionDir (true) · mono (false)
// Nothing is drawn, made or listened for until captions are first turned on: the shipped game is as it was.
//   Village.Captions = { TABLE, SPEAKERS, DEFAULTS, captionFor(name, o), settingsOf(settings), createQueue(), install(game, { canvas }) }
//   game.captions = { push(text, o), clear(), lines(), settings(), on (getter), el, stats, log }
//   dev console: captions [on | off | test]
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  // the game's sound names → their captions; {who}: the one making it (a family member or a cast villager), else the
  // fallback after the bar. Only sounds that mean something to the player (a door, a bark, a crash), not every rustle
  const TABLE = {
    door: "a door creaks", latch: "a latch clicks", shutter: "shutters rattle", creak: "a floorboard creaks",
    arf: "Biscuit barks", yip: "Biscuit yips", howl: "Biscuit howls", whine: "Biscuit whines", pant: null,
    meow: "a cat meows", hiss: "a cat hisses", catfight: "cats squabble", purr: "purring",
    rooster: "a rooster crows", owl: "an owl hoots", thunder: "thunder rumbles", gust: "the wind gusts",
    snore: "{who|someone} snores", cough: "{who|someone} coughs", grumble: "{who|someone} grumbles", sighGp: "GrandPip sighs", sighMom: "Mom sighs",
    shatter: "glass shatters", smash: "something smashes", woodCrash: "wood splinters", clang: "metal clangs", crumble: "stone crumbles", rip: "cloth tears",
    crack: "a stick snaps", stickSnap: "a stick snaps", fruitDrop: "fruit thuds to the ground", treeShake: "branches shake",
    twang: "a bowstring twangs", swordMoment: "a bright chime rings out", wormSqueak: "a worm squeaks", clap: "clapping",
    steam: "the kettle hisses", pieSet: "a pie is set down",
  };
  // the ambience's one-shots (soundscape zones, by their library file)
  const FILES = [[/cowbell/, "distant cowbells"], [/horse_carriage|carriage/, "a horse and carriage passes"], [/frog/, "a frog croaks"], [/grasshopper|cricket/, "grasshoppers"]];
  const SPEAKERS = { mom: { name: "Mom", c: "#ffb3c8" }, grandpip: { name: "GrandPip", c: "#ffd27a" }, pip: { name: "Pip", c: "#9fd8ff" } };
  const DEFAULTS = { captions: false, captionSpeech: "always", captionNames: true, captionSize: "m", captionBg: "soft", captionDir: true, mono: false };
  const SIZES = { s: 0.026, m: 0.034, l: 0.044, xl: 0.056 }, MIN_PX = { s: 12, m: 14, l: 17, xl: 21 };
  const settingsOf = (st) => { const o = { ...DEFAULTS }; for (const k of Object.keys(DEFAULTS)) if (st?.[k] != null) o[k] = st[k]; if (!SIZES[o.captionSize]) o.captionSize = "m"; if (!["none", "soft", "solid"].includes(o.captionBg)) o.captionBg = "soft"; if (!["always", "offscreen", "off"].includes(o.captionSpeech)) o.captionSpeech = "always"; return o; };
  const nameOf = (who, game) => SPEAKERS[who]?.name ?? game?.vil?.npcs?.[who]?.name ?? game?.vil?.npcs?.[who]?.label ?? (who ? String(who)[0].toUpperCase() + String(who).slice(1) : null);

  // a sound's caption, or null. o = { src (who makes it), lp (muffled: heard through a wall), file (a one-shot's file) }
  function captionFor(name, o = {}, game = null) {
    name = String(name ?? "");
    if (/^step\.|^step(Wood|Grass)?$/.test(name)) return o.src && o.src !== "pip" && o.lp > 0 ? "muffled footsteps" : null;
    const ev = V.Sfx?.caption?.(name); if (ev) return String(ev).replace(/^\[|\]$/g, "");
    if (/^amb\./.test(name)) { const f = o.file ?? fileOf(name); for (const [re, t] of FILES) if (f && re.test(f)) return t; return null; }
    const t = TABLE[name]; if (!t) return null;
    return t.replace(/\{who\|([^}]*)\}/, (_, d) => (o.src && o.src !== "pip" ? nameOf(o.src, game) ?? d : d));
  }
  function fileOf(name) { const m = /^amb\.([^:]+):(\d+)$/.exec(name); if (!m) return null; const z = (V.SoundscapeData?.ambience?.zones ?? []).find((q) => q.id === m[1]); return z?.oneshots?.[+m[2]]?.file ?? null; }

  // the lines on screen: the same text again while it's up just stays longer; at most 3, the oldest goes first
  function createQueue({ max = 3, now = () => (root.performance?.now?.() ?? Date.now()) / 1000 } = {}) {
    const L = [];
    return {
      push(text, o = {}) {
        const t = now(), life = o.life ?? (o.kind === "speech" ? Math.min(6, 2 + String(text).length * 0.06) : 2.8);
        const same = L.find((q) => q.text === text && q.who === (o.who ?? null));
        if (same) { same.until = Math.max(same.until, t + life); same.n++; same.dir = o.dir ?? same.dir; return same; }
        const q = { text, who: o.who ?? null, kind: o.kind ?? "sound", dir: o.dir ?? null, at: t, until: t + life, n: 1 };
        L.push(q); while (L.length > max) L.shift(); return q;
      },
      prune() { const t = now(); for (let i = L.length - 1; i >= 0; i--) if (L[i].until <= t) L.splice(i, 1); return L; },
      lines: () => L.slice(), clear: () => { L.length = 0; },
    };
  }

  const CSS = `.vcap{position:absolute;left:50%;bottom:9%;transform:translateX(-50%);width:max-content;max-width:82%;display:flex;flex-direction:column;align-items:center;gap:.25em;pointer-events:none;z-index:40;font-family:"Atkinson Hyperlegible",system-ui,"Segoe UI",sans-serif;line-height:1.3;text-align:center}
.vcap[hidden]{display:none}
.vcap .vl{padding:.12em .55em;border-radius:.3em;color:#fbf8ff;font-weight:500;letter-spacing:.01em}
.vcap.bg-soft .vl{background:rgba(14,10,26,.66)}
.vcap.bg-solid .vl{background:#000;color:#fff}
.vcap.bg-none .vl{text-shadow:0 0 2px #000,0 0 3px #000,1px 1px 0 #000,-1px -1px 0 #000,1px -1px 0 #000,-1px 1px 0 #000}
.vcap .vl.snd{font-style:italic;color:#ece6ff}
.vcap.bg-solid .vl.snd{color:#fff}
.vcap .vn{font-weight:800;margin-right:.35em}
.vcap .va{font-style:normal;font-weight:800;color:#ffd27a;margin:0 .35em}`;

  function install(game, { canvas = null } = {}) {
    if (!game?.vil) return null;
    const vil = game.vil, Q = createQueue(), seen = new Map(), stats = { sounds: 0, speech: 0, shown: 0 }, log = [];
    let el = null, off = null, songWas = false, stingers = 0, hooked = false, pipSay0 = null, lastAt = new Map();
    const S = () => settingsOf(game.settings);
    const note = (m) => { log.push(m); if (log.length > 40) log.shift(); };
    // where a world point is on the screen: -1 off to the left, 1 off to the right, 0 on it (or unknown)
    function side(x, y, z = 0) {
      if (!Number.isFinite(x)) return 0;
      const R = game.renderer, cv = canvas ?? game.canvas ?? null;
      try { const p = R?.toScreen?.(x, y, z); const w = cv?.getBoundingClientRect?.().width || cv?.clientWidth || 0; if (p && w) return p.x < 0 ? -1 : p.x > w ? 1 : 0; } catch { /* */ }
      const dx = x - (game.pc?.x ?? x); return dx < -150 ? -1 : dx > 150 ? 1 : 0;
    }
    function ensureEl() {
      if (el) return el;
      const doc = root.document; if (!doc) return null;
      if (!doc.getElementById("vcap-css")) { const st = doc.createElement("style"); st.id = "vcap-css"; st.textContent = CSS; doc.head.appendChild(st); }
      el = doc.createElement("div"); el.className = "vcap"; el.setAttribute("role", "log"); el.setAttribute("aria-live", "polite"); el.setAttribute("aria-label", "Captions");
      (game.overlay ?? doc.body).appendChild(el); api.el = el; return el;
    }
    function push(text, o = {}) {
      const st = S(); if (!st.captions || !text) return null;
      const key = (o.who ?? "") + "|" + text, t = (root.performance?.now?.() ?? Date.now()) / 1000;
      if (o.kind !== "speech" && t - (lastAt.get(key) ?? -99) < 0.6) return null; lastAt.set(key, t);
      const q = Q.push(text, o); if (q.n === 1) { stats.shown++; note(`${o.kind === "speech" ? (o.who ?? "?") + ": " : "["}${text}${o.kind === "speech" ? "" : "]"}`); }
      draw(); return q;
    }
    function onSound(name, o) {
      const st = S(); if (!st.captions) return;
      if (o?.src === "pip" && !/^(thunder|shatter|smash|woodCrash|clang|crumble)$/.test(name)) return;   // (his own doings are seen)
      const t = captionFor(name, o ?? {}, game); if (!t) return;
      stats.sounds++; push(t, { kind: "sound", dir: st.captionDir ? side(o?.x, o?.y) : 0 });
    }
    function speech(who, text, n) {
      const st = S(); if (!st.captions || st.captionSpeech === "off" || !text || who === "biscuit" || who === "patches" || who === "soot") return;
      if (st.captionSpeech === "offscreen") { const pc = game.pc, behind = n && Boolean(n.inside) !== Boolean(pc?.inside); if (!behind && !(n && side(n.x, n.y, 30) !== 0)) return; }
      stats.speech++; push(String(text), { kind: "speech", who: nameOf(who, game), sp: who, dir: st.captionDir && n ? side(n.x, n.y, 30) : 0 });
    }
    function hook() {
      if (hooked) return; hooked = true;
      off = game.audio?.heard?.(onSound) ?? null;
      const pc = game.pc; if (pc?.say) { pipSay0 = pc.say; pc.say = function (text, mood) { const r = pipSay0.apply(this, arguments); try { speech("pip", text, pc); } catch { /* */ } return r; }; }
      for (const [id, n] of Object.entries(vil.npcs ?? {})) seen.set(id, n.bubble ?? null);   // (what's up already isn't new)
    }
    let acc = 0;
    function tick(dt) {
      const st = S();
      if (game.audio?.setMono && Boolean(st.mono) !== Boolean(game.audio.mono)) game.audio.setMono(Boolean(st.mono));
      if (!st.captions) { if (el && !el.hidden) { el.hidden = true; Q.clear(); el.textContent = ""; } return; }
      hook(); ensureEl(); if (el.hidden) el.hidden = false;
      for (const [id, n] of Object.entries(vil.npcs ?? {})) { const b = n.bubble ?? null; if (b !== seen.get(id)) { seen.set(id, b); if (b?.text) speech(id, b.text, n); } }
      acc += dt; if (acc < 0.2) { if (Q.lines().some((q) => q.until <= (root.performance?.now?.() ?? Date.now()) / 1000)) draw(); return; } acc = 0;
      const song = game.audio?.song;
      if (song && song.playing !== songWas) { songWas = song.playing; if (song.playing) push(song.whistle ? "♪ Pip whistles the tune" : song.box ? "♪ the music box plays the tune" : `♪ GrandPip plays the banjo${song.T?.name ? ": " + song.T.name : ""}`, { kind: "sound", life: 4 }); }
      const sc = game.soundscape?.state?.(); if (sc?.played) { if (sc.played.length > stingers) { const id = sc.played[sc.played.length - 1], s = (V.SoundscapeData?.music?.stingers ?? []).find((q) => q.id === id); push(`♪ the music box: ${String(s?.label ?? id).toLowerCase()}`, { kind: "sound", life: 3.5 }); } stingers = sc.played.length; }
      draw();
    }
    function draw() {
      if (!el) return; const st = S(), L = Q.prune();
      const h = (game.overlay ?? el.parentElement)?.clientHeight || 600;
      el.style.fontSize = Math.max(MIN_PX[st.captionSize], Math.round(h * SIZES[st.captionSize])) + "px";
      el.className = "vcap bg-" + st.captionBg;
      const want = L.map((q) => q.kind + "|" + q.who + "|" + q.text + "|" + q.dir + "|" + st.captionNames).join("\n");
      if (el.dataset.k === want) return; el.dataset.k = want;
      el.textContent = "";
      const doc = root.document;
      for (const q of L) {
        const d = doc.createElement("div"); d.className = "vl " + (q.kind === "speech" ? "sp" : "snd");
        if (q.dir < 0) { const a = doc.createElement("span"); a.className = "va"; a.textContent = "◀"; a.setAttribute("aria-label", "from the left"); d.appendChild(a); }
        if (q.kind === "speech" && st.captionNames && q.who) { const nm = doc.createElement("span"); nm.className = "vn"; nm.textContent = q.who + ":"; const c = Object.values(SPEAKERS).find((p) => p.name === q.who)?.c ?? "#c8f0b0"; nm.style.color = st.captionBg === "solid" ? c : c; d.appendChild(nm); }
        d.appendChild(doc.createTextNode(q.kind === "speech" ? q.text : `[${q.text}]`));
        if (q.dir > 0) { const a = doc.createElement("span"); a.className = "va"; a.textContent = "▶"; a.setAttribute("aria-label", "from the right"); d.appendChild(a); }
        el.appendChild(d);
      }
    }
    const upd = vil.update;
    vil.update = (rdt) => { const r = upd(rdt); try { tick(rdt ?? 0.016); } catch (e) { if (!tick.warned) { tick.warned = true; console.warn("captions:", e); } } return r; };
    const api = { push, clear: () => { Q.clear(); draw(); }, lines: () => Q.lines(), settings: S, get on() { return S().captions; }, el: null, stats, log, tick, captionFor: (n, o) => captionFor(n, o, game) };
    game.captions = api;
    return api;
  }

  // ---- the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("captions", { help: "captions [on | off | test] — sound captions and who's speaking (C73.5)", run(a) {
      const C = G?.captions; if (!C) return [err("no captions in this game")];
      const sub = (a[0] ?? "").toLowerCase();
      if (sub === "on" || sub === "off") { G.setSetting?.("captions", sub === "on"); return [ok("captions " + sub)]; }
      if (sub === "test") { G.setSetting?.("captions", true); C.push("a door creaks", { kind: "sound" }); C.push("Pip! Supper's ready!", { kind: "speech", who: "Mom" }); return [ok("two test captions")]; }
      return [ok(`captions ${C.on ? "on" : "off"} · ${C.stats.shown} shown`), ...C.log.slice(-6).map((m) => dim(m))];
    } });
  });

  V.Captions = { TABLE, FILES, SPEAKERS, DEFAULTS, captionFor, settingsOf, createQueue, install };
})(typeof window !== "undefined" ? window : globalThis);
