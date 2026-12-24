// Pip's Homestead: the MUSIC DIRECTOR (creator PLAN §38.5, §38.8, phase C73.1 / C73.3). The soundscape's cues
// (assets/sounds/soundscape.json, bundled as Village.SoundscapeData; "pip-soundscape") say which music fits now: by the
// time of day, the season the farm shows, the weather and the calendar's events (C66). The highest priority that fits
// wins (a tie: the one that asks more). village-audio.js plays it on its music box and pad (its chords, the box's melody,
// the bells) and crossfades on a change with the pads' own swell and tail. Stingers (a short phrase on the music box)
// play when a calendar event starts (by its id or kind) or the season shown changes. The owner's rules hold: the banjo
// theme ("Homestead Hoedown") is the star, so the music box and its stingers step out of the way (silent) while the
// banjo or Pip's whistle plays; a cutscene hushes the farm (village-audio.js focus()); the music ducks under voices.
// It also gives the audio the mix (bus levels, the indoor and night snapshots, ducking, the limiter) and installs the
// ambience zones (shared/village-ambience.js). Nothing here uses the game's Math.random.
//   Village.Music = { data(), use(doc) (the Mix room's or test play's own copy), fits(when, now), pick(cues, now),
//     stingerFor(doc, ev), install(game) → M }
//   M (game.soundscape) = { now(), cue(phase), stinger(drop), state(), log, zones (the ambience's), refresh() }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  let D = null;
  const data = () => D ?? V.SoundscapeData ?? null;
  // (the same rules as tools/creator/shared/audio/soundscape-format.mjs fits / pick: keep them the same)
  function fits(w, now) {
    if (!w) return true;
    if (w.phases?.length && !w.phases.includes(now.phase)) return false;
    if (w.seasons?.length && !w.seasons.includes(now.season)) return false;
    if (w.weather?.length && !w.weather.includes(now.weather)) return false;
    if (w.events?.length && !w.events.some((e) => (now.events ?? []).includes(e))) return false;
    if (w.indoors != null && Boolean(now.indoors) !== w.indoors) return false;
    return true;
  }
  function pick(cues, now) {
    let best = null, bs = -1;
    (cues ?? []).forEach((q, i) => { if (!q || !fits(q.when, now)) return; const spec = Object.values(q.when ?? {}).filter((v) => v != null && (!Array.isArray(v) || v.length)).length, s = (q.priority ?? 0) * 100 + spec * 10 - i * 0.001; if (s > bs) { bs = s; best = q; } });
    return best;
  }
  // the stinger for something that happened: ev = { event: id, kind } | { season: true }
  function stingerFor(doc, ev) {
    const L = doc?.music?.stingers ?? [];
    if (ev.season) return L.find((s) => s?.on?.season === true) ?? null;
    return L.find((s) => s?.on?.event && s.on.event === ev.event) ?? (ev.kind ? L.find((s) => s?.on?.kind === ev.kind && !s.on.event) : null) ?? null;
  }

  function install(game) {
    const audio = game?.audio, vil = game?.vil; if (!audio?.setSoundscape || !vil) return null;
    const log = [], note = (m) => { log.push({ t: Math.round((vil.t ?? 0) * 10) / 10, m }); if (log.length > 40) log.shift(); };
    const S = { now: null, at: -1, phase: null, cue: null, queue: [], seenEvents: null, season: null, played: [] };
    const clockMs = () => root.performance?.now?.() ?? Date.now();
    function nowCtx(phase) {
      const st = vil.clock?.st, ph = phase ?? st?.phase ?? "day";
      return { phase: ph, season: V.Seasons?.season ?? V.Calendar?.seasonNow?.() ?? null, weather: vil.weather?.st?.kind ?? "clear", events: game.calendar?.active?.() ?? [], indoors: Boolean(game.pc?.inside) };
    }
    // a look round twice a second (never every frame): the cue, the snapshots, events that began, the season shown
    function refresh(phase) {
      const doc = data(), n = nowCtx(phase); S.now = n; S.at = clockMs(); S.phase = n.phase;
      const cue = doc ? pick(doc.music?.cues, n) : null;
      if ((cue?.id ?? null) !== (S.cue?.id ?? null)) note(`the music: ${cue?.label ?? cue?.id ?? "none"}`);
      S.cue = cue;
      audio.snapshot?.({ indoors: n.indoors, night: n.phase === "night" });
      // stingers: an event that began since the last look, the season shown changing (not the first look: arriving isn't news)
      const evs = new Set(n.events);
      if (S.seenEvents) for (const id of evs) if (!S.seenEvents.has(id)) { const e = (V.Calendar?.doc?.()?.events ?? []).find((q) => q.id === id), st = stingerFor(doc, { event: id, kind: e?.kind }); if (st) queue(st, id); }
      S.seenEvents = evs;
      if (S.season && n.season && n.season !== S.season) { const st = stingerFor(doc, { season: true }); if (st) queue(st, "the season: " + n.season); }
      S.season = n.season ?? S.season;
    }
    function queue(st, why) { if (S.queue.length < 2 && !S.queue.some((q) => q.id === st.id)) { S.queue.push(st); note(`a stinger: ${st.label ?? st.id} (${why})`); } }
    const M = {
      log,
      now: () => S.now,
      refresh: () => refresh(S.phase),
      // the cue for now (called by the music every frame; looks round at most twice a second)
      cue(phase) { if (phase !== S.phase || clockMs() - S.at > 500) refresh(phase); return S.cue; },
      // the next stinger to play (drop: the banjo or the whistle is playing: forget them); never while a cutscene has the stage
      stinger(drop = false) {
        if (drop) { if (S.queue.length) { note(`a stinger dropped: ${S.queue.map((q) => q.id).join(", ")} (the theme is playing)`); S.queue.length = 0; } return null; }
        if (game.cutscene?.playing || game.scenes?.hush?.() || audio.focused) return null;
        const st = S.queue.shift() ?? null; if (st) { S.played.push(st.id); if (S.played.length > 20) S.played.shift(); }
        return st;
      },
      state: () => ({ cue: S.cue?.id ?? null, label: S.cue?.label ?? null, now: S.now, queue: S.queue.map((q) => q.id), played: S.played.slice(), zones: M.zones?.state?.() ?? null }),
      zones: null,
    };
    const doc = data();
    audio.setSoundscape({ director: M, mix: doc?.mix ?? null });
    M.zones = V.Ambience?.install?.(game) ?? null;
    note(doc ? `the soundscape: ${(doc.music?.cues ?? []).length} cue(s), ${(doc.music?.stingers ?? []).length} stinger(s), ${(doc.ambience?.zones ?? []).length} zone(s)` : "no soundscape: the music as it always was");
    return M;
  }

  // the dev console: mix — the music's cue, the zones here, the buses (a little mix view in the corner: mix show / hide)
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("mix", { help: "mix [show | hide] — the music's cue, the ambience zones here, the buses and what's playing (C73)", run(a) {
      const M = G?.soundscape, au = G?.audio; if (!M || !au) return [err("no soundscape in this game")];
      const sub = (a[0] ?? "").toLowerCase();
      if (sub === "show" || sub === "hide") { V.Music.view?.(G, sub === "show"); return [ok("the mix view is " + (sub === "show" ? "on (top right)" : "off"))]; }
      const s = M.state(), L = au.mixLevels?.(), z = s.zones;
      return [ok(`music: ${s.label ?? "none"}${s.queue.length ? " · waiting: " + s.queue.join(", ") : ""}`), dim(`now: ${s.now?.phase} · ${s.now?.season ?? "?"} · ${s.now?.weather} · events ${s.now?.events?.join(", ") || "none"}${s.now?.indoors ? " · indoors" : ""}`),
        dim(`zones: ${z ? Object.entries(z.w).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(" · ") : "none"}`),
        dim(L ? `buses: music ${L.music} · beds ${L.amb} · sfx ${L.sfx} · banjo ${L.song} · voices ${L.voice} · world ${L.world} · snapshots ${Object.entries(L.snapshots).filter(([, v]) => v).map(([k]) => k).join(", ") || "none"}` : "the sound isn't on yet"),
        dim(L ? `playing (${L.live.length} of ${L.total}): ${L.live.join(", ") || "nothing"}` : ""), ...M.log.slice(-4).map((q) => dim(q.m))];
    } });
  });
  // the mix view (dev): meters per bus, the cue, the zones, what's playing; four times a second, a fixed little panel
  let VIEW = null;
  function view(game, on) {
    if (!root.document) return;
    if (!on) { if (VIEW) { clearInterval(VIEW.t); VIEW.el.remove(); VIEW = null; } return; }
    if (VIEW) return;
    const el = root.document.createElement("div"); el.className = "pip-mixview"; el.setAttribute("aria-live", "off");
    el.style.cssText = "position:fixed;top:8px;right:8px;z-index:9999;background:rgba(20,16,28,.88);color:#f4ecd8;font:11px/1.35 ui-monospace,monospace;padding:6px 8px;border-radius:6px;min-width:190px;pointer-events:none";
    root.document.body.append(el);
    const bar = (k, v) => `<div>${k.padEnd(7)} <span style="display:inline-block;width:90px;height:6px;background:#3a3448;vertical-align:middle"><span style="display:block;height:6px;width:${Math.round(Math.min(1, v) * 90)}px;background:#f2b443"></span></span> ${v.toFixed(2)}</div>`;
    const draw = () => { const L = game.audio?.mixLevels?.(), s = game.soundscape?.state?.(); if (!L || !s) { el.textContent = "mix: the sound isn't on yet"; return; }
      el.innerHTML = `<b>${s.label ?? "no music"}</b><br>` + ["music", "amb", "sfx", "song", "voice", "world"].map((k) => bar(k === "amb" ? "beds" : k === "song" ? "banjo" : k, L[k])).join("") + (s.zones ? `<div>zones: ${Object.entries(s.zones.w).filter(([, v]) => v > 0.01).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(" · ") || "none"}</div>` : "") + `<div>playing ${L.live.length}/${L.total}: ${L.live.slice(0, 5).join(", ")}</div>`; };
    VIEW = { el, t: setInterval(draw, 250) }; draw();
  }

  V.Music = { data, use(d) { D = d ?? null; }, fits, pick, stingerFor, install, view };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Music;
})(typeof window !== "undefined" ? window : globalThis);
