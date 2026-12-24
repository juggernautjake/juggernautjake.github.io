// Story episodes (Oct 2026, the owner: "if there is an episode we are going through, then it will just be whatever time of
// day or night is associated for that whole episode"). An episode is data: its beats in order, each with the hour the sky
// shows while it lasts. While an episode is on it HOLDS the farm's clock (both "real time" and "game days": the game day
// doesn't move) and no bedtime / morning scene starts on its own (st.noScenes); the time only changes when a beat says so.
// When the last beat ("end") comes, the episode is over and the chosen time setting runs again (game days pick up at that
// beat's hour; real time hands over to the aftermath's story clock, which creeps on to the real time, as before).
//
// Beats move forward only. They come from the story code as events (game.episodes.beat(id): letter.js at the bedroom and
// the morning after) and from a light look at the story's own saved state twice a second (the treasure maps and digs,
// the sword, the letter, the storm), so a reload part-way picks up at the right beat.
// Save: localStorage "pip-village-episode" { id, beat, done: [ids] }.
// game.episodes.list() · .start(id) · .beat(id) · .end() · .state()   (dev console: episode list|start <id>|beat <id>|end)
// As an episode starts, the game is kept as "The start of this episode" (Village.Save.snapEpisode): "Restart this episode".
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-episode";
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const ls = (k) => store.get(k, null) ?? {};

  // ---- the episodes. when(game): this beat has been reached (by the story's own state); the latest one true wins.
  const EPISODES = [
    {
      id: "hollowKing", n: 1, name: "The Chest and the Storm",
      about: "A bright day on the farm: the tutorial, the treasure maps and the digs, Dawnbringer, until Pip reads the letter. The storm brings the dark, the bedroom is night, and the next morning starts at dawn.",
      // (new game: it's on; a save already past the morning after: it's done)
      already: () => Boolean(ls("pip-village-story").morning),
      beats: [
        { id: "start", hour: 13, label: "A bright day (it stays just like this until the storm)" },
        { id: "map", hour: 13, label: "A bird brings a map", when: (g) => Boolean(g.treasure?.state?.delivered?.gold) },
        { id: "gold", hour: 13, label: "The first dig", when: (g) => Boolean(g.treasure?.state?.dug?.gold) },
        { id: "steel", hour: 13, label: "Moonsteel", when: (g) => Boolean(g.treasure?.state?.dug?.steel) },
        { id: "sword", hour: 13, label: "Dawnbringer", when: (g) => Boolean(g.treasure?.state?.dug?.relic || g.sword?.met || ls("pip-village-sword").met) },
        { id: "letter", hour: 13, label: "The letter", when: (g) => { const s = g.story?.state?.(); return Boolean(s && (s.letterRead || s.phase === "reading")); } },
        { id: "storm", hour: 18.25, label: "The storm", when: (g) => ["storm", "rain", "clearing"].includes(g.story?.state?.()?.phase) },
        { id: "bedroom", hour: 22.5, label: "Tucked in (night)", when: (g) => Boolean(g.cutscene?.playing && g.cutscene.id === "bedroomStorm") },
        { id: "morning", hour: 6.5, end: true, label: "The next morning", when: () => Boolean(ls("pip-village-story").morning) },
      ],
    },
  ];
  const byId = (id) => EPISODES.find((e) => e.id === id || String(e.n) === String(id)) ?? null;

  function install(game) {
    const vil = game.vil, C = vil?.clock; if (!C?.episode) return null;
    let sv = store.get(KEY, null);
    if (!sv || typeof sv !== "object") sv = { id: null, beat: null, done: [] };
    sv.done = Array.isArray(sv.done) ? sv.done.slice(0, 50) : [];
    const save = () => store.set(KEY, sv);
    const ep = () => (sv.id ? byId(sv.id) : null);
    const beatOf = (e, id) => e?.beats.find((b) => b.id === id) ?? null;
    const idx = (e, id) => e ? e.beats.findIndex((b) => b.id === id) : -1;

    function apply() {
      const e = ep(), b = beatOf(e, sv.beat);
      if (!e || !b) { C.episode(null); return; }
      C.episode({ hour: b.hour, noScenes: true });
    }
    function start(id) {
      const e = byId(id); if (!e) return false;
      sv.id = e.id; sv.beat = e.beats[0].id; sv.done = sv.done.filter((d) => d !== e.id); save(); apply(); C.snap?.();
      // the game as it is now: "The start of this episode", for "Restart this episode" (shared/village-save.js)
      if (!replaying()) { try { Promise.resolve(V.Save?.snapEpisode?.(e, { game })).catch(() => {}); } catch { /* */ } }
      return true;
    }
    function end(reason = "end") {
      const e = ep(); if (!e) return false;
      const last = e.beats[e.beats.length - 1];
      if (!sv.done.includes(e.id)) sv.done.push(e.id);
      sv.id = null; sv.beat = null; save();
      C.episode(null);
      // game days carry on from the episode's last hour (the morning after: the next day); real time hands back to the
      // real sky (the aftermath's story clock eases it there)
      if (C.isGame?.() && reason !== "dev" && last?.end) { C.setHour(last.hour, true); C.snap?.(); }
      return true;
    }
    // a beat: forward only (a beat from an earlier part of the story never winds it back)
    const replaying = () => Boolean(game.replays?.playing);   // (a replay from the Cutscenes card never moves the story on)
    function beat(id, { force = false } = {}) {
      const e = ep(); if (!e || (replaying() && !force)) return false;
      const i = idx(e, id); if (i < 0) return false;
      if (!force && i <= idx(e, sv.beat)) return false;
      sv.beat = id; save();
      if (e.beats[i].end) { end("beat"); return true; }
      apply();
      return true;
    }
    // ---- the story's own state, twice a second
    let lookT = 0;
    function look() {
      const e = ep(); if (!e || replaying()) return;
      let at = -1;
      for (let i = 0; i < e.beats.length; i++) { const b = e.beats[i]; try { if (b.when && b.when(game)) at = i; } catch { /* */ } }
      if (at > idx(e, sv.beat)) beat(e.beats[at].id);
    }
    // ---- on first run: a new game starts Episode 1; a save already past it is marked done
    if (!sv.id && !sv.done.length && !sv.started) {
      const e1 = EPISODES[0];
      sv.started = true;
      if (e1.already()) { sv.done.push(e1.id); save(); } else start(e1.id);
    }
    apply();
    look();
    const upd = vil.update;
    vil.update = (rdt) => { if ((lookT -= rdt) <= 0) { lookT = 0.5; look(); } return upd(rdt); };

    const api = {
      EPISODES,
      list: () => EPISODES.map((e) => ({ id: e.id, n: e.n, name: e.name, about: e.about, beats: e.beats.map((b) => b.id), active: sv.id === e.id, done: sv.done.includes(e.id) })),
      state: () => ({ id: sv.id, name: ep()?.name ?? null, beat: sv.beat, hour: beatOf(ep(), sv.beat)?.hour ?? null, done: [...sv.done] }),
      active: () => Boolean(ep()),
      start, end: (r) => end(r), beat,
    };
    game.episodes = api;
    return api;
  }
  V.Episodes = { install, EPISODES };
})(typeof window !== "undefined" ? window : globalThis);
