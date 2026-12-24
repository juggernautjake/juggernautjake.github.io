// The farm's year (creator PLAN §32.2–§32.7, phase C66): the calendar, each zone's weather and light curve, and the
// timed events, from assets/calendar/homestead.json ("pip-calendar", bundled in shared/village-calendar-data.js; the
// Yard room's test play hands in its draft as window.__TEST_CALENDAR). The seasonal looks are shared/village-seasons.js.
//   THE DATE     the ONE place the farm's date becomes a season: mode "date" (the default, as the game always had it):
//                the farm's own date (vil.clock.now(): with EPISODE_ONLY, the game days' date) → March to May spring,
//                June to August summer, September to November autumn, December to February winter; mode "count": seasons
//                of seasonDays game days from start. Ambient life, the land (C65), the loot's and the documents'
//                {season} all ask here. Sunday the rest day; a year count
//   WEATHER      per zone: source "live" (the real weather where the player lives: the owner's rule, untouched) or
//                "table" (a kind rolled each day from the zone's odds for the season, seeded by the day: the same day
//                rolls the same weather); an event can force a weather while it's on (snow on the first snow day)
//   LIGHT        per zone: a light curve (stops over 24 hours, how strongly) tints the day's light (village-sky.js asks
//                lightNow each frame); none set: the light as it always was. Never while a story episode holds the time
//   EVENTS       festivals and timed events: once, weekly, the nth of each season, yearly, after n days of a weather, n
//                days before another event; each between its hours, setting flags (cal:<id> and its own), saying a
//                line, forcing a weather, putting out decorations (yard pieces) and calling ambient life. Checked once a
//                game hour. Never while the story, a scene or a cutscene runs: they wait. One that needs Pip while he's
//                asleep, indoors or busy waits for the next morning (cosy, never lost), unless it's "only today"
//   QUIET        nothing here changes the farm until a calendar sets something up: the shipped one has no looks, no
//                light curve, no events, and the farm's weather is live, so the story and the golden pictures are as
//                they were
//   Village.Calendar.{ doc, quiet, dateOf, seasonAt, seasonNow, occurs, events, rollDay, rollWeek, week, lightAt, lightNow,
//     fits, hours, install }     game.calendar = { today, week, skipTo, active, log, stats, on }
//   dev console: calendar [today | week | events | skip <season> [day] | day <+n> | on | off]
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const SEASONS = ["spring", "summer", "autumn", "winter"], WD = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"], DAY = 864e5;
  const START_MONTH = { spring: 2, summer: 5, autumn: 8, winter: 11 };
  const WET = { rain: ["rain", "drizzle", "storm"], snow: ["snow"], fog: ["fog"], clear: ["clear", "partly"], cloudy: ["cloudy", "partly"] };
  const KEY = "pip-village-calendar", MORNING = 6.5;
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  const isObj = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  const hhmm = (s, d) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s ?? "")); return m ? Math.min(24, +m[1] + +m[2] / 60) : d; };
  const fmtH = (h) => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.round((h - H) * 60); return String(H).padStart(2, "0") + ":" + String(M % 60).padStart(2, "0"); };

  // ---------------------------------------------------------------------------------------------- the document
  function doc() { const t = root.__TEST_CALENDAR; if (isObj(t) && t.format === "pip-calendar") return t; const d = V.CalendarData; return isObj(d?.homestead) ? d.homestead : null; }
  const zoneOf = (cal, z = "homestead") => cal?.zones?.[z] ?? null;
  // (2026-10-10) a quiet calendar sets nothing up (the shipped one): no looks, no light curve, no events, the farm's date,
  // live weather. Things that follow the season only when a calendar is set up (the fruit trees' year) ask here
  function quiet(cal = doc()) {
    if (!cal) return true;
    const looks = Object.values(cal.looks ?? {}).some((L) => isObj(L) && Object.keys(L).some((k) => k !== "label"));
    const z = zoneOf(cal);
    return !looks && !(cal.events ?? []).length && !z?.light && (z?.weather?.source ?? "live") === "live" && (cal.mode ?? "date") === "date";
  }

  // ---------------------------------------------------------------------------------------------- dates
  const dayNum = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);   // (local calendar days)
  function dateOf(ms, cal = doc()) {
    if (!Number.isFinite(ms)) return null;
    const d = new Date(ms), di = dayNum(d), hour = d.getHours() + d.getMinutes() / 60, weekday = WD[d.getDay()], m = d.getMonth();
    let season, dayOfSeason, seasonDays, year;
    if ((cal?.mode ?? "date") === "count") {
      const len = Math.max(7, Math.min(90, cal.seasonDays ?? 28)), sd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cal.start ?? "") ;
      const e = sd ? Math.floor(Date.UTC(+sd[1], +sd[2] - 1, +sd[3]) / DAY) : di, i = di - e, s0 = Math.max(0, SEASONS.indexOf(cal.startSeason ?? "spring"));
      const n = Math.floor(i / len), k = ((s0 + n) % 4 + 4) % 4;
      season = SEASONS[k]; dayOfSeason = ((i % len) + len) % len + 1; seasonDays = len; year = (cal.startYear ?? 1) + Math.floor((s0 + n) / 4);
    } else {
      season = m >= 2 && m <= 4 ? "spring" : m >= 5 && m <= 7 ? "summer" : m >= 8 && m <= 10 ? "autumn" : "winter";
      const y0 = season === "winter" && m < 2 ? d.getFullYear() - 1 : d.getFullYear(), s = new Date(y0, START_MONTH[season], 1), e = new Date(y0, START_MONTH[season] + 3, 1);
      dayOfSeason = di - dayNum(s) + 1; seasonDays = dayNum(e) - dayNum(s); year = y0;
    }
    const restDay = cal?.restDay ?? "sun";
    return { ms, dayIndex: di, hour, weekday, rest: weekday === restDay, season, dayOfSeason, seasonDays, year,
      label: `${season[0].toUpperCase() + season.slice(1)} ${dayOfSeason}, ${(cal?.mode ?? "date") === "count" ? "year " + year : year}` };
  }
  // the season at a date: the room's or a test's picture season (window.__PIP_SEASON) first, then a forced one, then the date
  function seasonAt(ms, cal = doc()) {
    const o = root.__PIP_SEASON; if (SEASONS.includes(o)) return o;
    if (SEASONS.includes(C.forced)) return C.forced;
    return dateOf(ms, cal)?.season ?? null;
  }
  // the season the farm shows now (switched behind the dark: see install), else the clock's own
  function seasonNow() {
    const o = root.__PIP_SEASON; if (SEASONS.includes(o)) return o;
    if (SEASONS.includes(C.shown)) return C.shown;
    const ms = C.clock?.now?.(); return Number.isFinite(ms) ? seasonAt(ms) : null;
  }

  // ---------------------------------------------------------------------------------------------- weather per zone
  // a day's weather from a zone's table (odds by season), seeded by the zone and the day: the same day, the same weather
  function rollDay(zone, season, dayIndex, zid = "homestead") {
    const T = zone?.weather?.table?.[season]; if (!isObj(T)) return "clear";
    const rows = Object.entries(T).filter(([, w]) => w > 0), tot = rows.reduce((s, [, w]) => s + w, 0); if (!tot) return "clear";
    let h = hash(zid + ":" + dayIndex); h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) >>> 0;   // (well mixed: day after day)
    let r = (h / 4294967296) * tot;
    for (const [k, w] of rows) { r -= w; if (r < 0) return k; }
    return rows[rows.length - 1][0];
  }
  function rollWeek(cal, ms, zid = "homestead") {
    const z = zoneOf(cal, zid), out = [];
    for (let i = 0; i < 7; i++) { const D = dateOf(ms + i * DAY, cal); out.push({ date: D, weather: rollDay(z, D.season, D.dayIndex, zid) }); }
    return out;
  }

  // ---------------------------------------------------------------------------------------------- light curves
  const rgb = (hex) => { const n = parseInt(String(hex).slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  // a light curve at an hour → [r, g, b] multipliers (1 = no change), or null with none
  function lightAt(light, hour) {
    if (!isObj(light) || !Array.isArray(light.stops) || !light.stops.length) return null;
    const k = Math.max(0, Math.min(1, light.k ?? 0.6)); if (!k) return null;
    const S = light.stops.map((p) => ({ h: hhmm(p.at, 0), c: rgb(p.c) })).sort((a, b) => a.h - b.h), h = ((hour % 24) + 24) % 24;
    let a = S[S.length - 1], b = S[0];
    for (let i = 0; i < S.length; i++) { if (S[i].h > h) { b = S[i]; a = S[(i - 1 + S.length) % S.length]; break; } if (i === S.length - 1) { a = S[i]; b = S[0]; } }
    const span = ((b.h - a.h) + 24) % 24 || 24, t = (((h - a.h) + 24) % 24) / span;
    return [0, 1, 2].map((i) => 1 - k + k * (a.c[i] + (b.c[i] - a.c[i]) * t));
  }
  // the light now for the farm (village-sky.js's clock): null when no curve is set (the light as it always was)
  function lightNow(hour) { const z = zoneOf(doc()); return z?.light ? lightAt(z.light, hour) : null; }

  // ---------------------------------------------------------------------------------------------- events
  const window_ = (e) => [hhmm(e.from, 0), hhmm(e.to, 24)];
  const inHours = (e, h) => { const [a, b] = window_(e); return a <= b ? h >= a && h < b : h >= a || h < b; };
  const matches = (want, kind) => (WET[want] ?? [want]).includes(kind);
  // does event e fall on date D? history: [{ dayIndex, kind }] the farm's weather by day (for "after")
  function occurs(e, D, cal = doc(), history = [], depth = 0) {
    if (!e || e.off || !D) return false;
    if (Array.isArray(e.seasons) && e.seasons.length && !e.seasons.includes(D.season)) return false;
    const rep = e.repeat ?? "once";
    if (rep === "once") return e.season === D.season && e.day === D.dayOfSeason && (e.year == null || e.year === D.year);
    if (rep === "weekly") return e.weekday === D.weekday && (e.season == null || e.season === D.season);
    if (rep === "seasonal") return e.day === D.dayOfSeason;
    if (rep === "yearly") return e.season === D.season && e.day === D.dayOfSeason;
    if (rep === "after") {
      const n = Math.max(1, e.after?.days ?? 3), by = new Map(history.map((q) => [q.dayIndex, q.kind]));
      for (let i = 1; i <= n; i++) if (!matches(e.after?.weather, by.get(D.dayIndex - i))) return false;
      return !matches(e.after?.weather, by.get(D.dayIndex - n - 1));   // (once a spell: on the day after the n-th)
    }
    if (rep === "before") {
      if (depth > 3) return false;
      const t = (cal?.events ?? []).find((q) => q.id === e.before?.event), n = Math.max(1, e.before?.days ?? 7); if (!t) return false;
      return occurs(t, dateOf(D.ms + n * DAY, cal), cal, history, depth + 1);
    }
    return false;
  }
  // the events on a date (for the editor's week and the runner)
  const events = (D, cal = doc(), history = []) => (cal?.events ?? []).filter((e) => occurs(e, D, cal, history));
  // "what happens this week": seven days from ms, each with its events and (a table zone's) weather
  function week(cal, ms, zid = "homestead") {
    const z = zoneOf(cal, zid), live = (z?.weather?.source ?? "live") === "live";
    return Array.from({ length: 7 }, (_, i) => { const D = dateOf(ms + i * DAY, cal); return { date: D, events: events(D, cal).map((e) => e.id), weather: live ? null : rollDay(z, D.season, D.dayIndex, zid) }; });
  }
  // a route's (or anything's) "when": { from, to ("HH:MM"), season: [] } against { hour, season }
  function fits(when, ctx = null) {
    if (!isObj(when)) return true;
    const c = ctx ?? { hour: C.clock?.hourShown?.() ?? 12, season: seasonNow() };
    if (Array.isArray(when.season) && when.season.length && c.season && !when.season.includes(c.season)) return false;
    if ((when.from != null || when.to != null) && !inHours(when, c.hour)) return false;
    return true;
  }

  // ---------------------------------------------------------------------------------------------- the runner
  function install(game) {
    const vil = game?.vil, Ck = vil?.clock; if (!Ck?.now) return null;
    C.clock = Ck;
    const pc = game.pc;
    const store = { get() { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private */ } } };
    const sv = store.get() ?? {};
    const S = { on: true, last: null, active: new Map(), missed: Array.isArray(sv.missed) ? sv.missed : [], done: isObj(sv.done) ? sv.done : {}, history: Array.isArray(sv.history) ? sv.history.slice(-30) : [], log: [], stats: { hours: 0, started: 0, ended: 0, missed: 0, switches: 0 }, pending: null, wx: null };
    const note = (m) => { S.log.push({ t: Math.round((vil.t ?? 0) * 10) / 10, m }); if (S.log.length > 60) S.log.shift(); };
    // (an episode holding the time counts as the story, except in the Yard room's test play: api.testing, the designer's own look)
    const busy = () => { const st = game.story?.state?.(); return Boolean((Ck.st.ep && !api.testing) || game.cutscene?.playing || game.scenes?.playing || game.story?.isOpen || (st?.phase && st.phase !== "idle")); };
    const away = () => Boolean(pc?.inside || vil.flags?.bed || vil.house?.night || pc?.state === "sleep");
    const wanted = () => { const cal = doc(); return Boolean(cal && ((cal.events ?? []).length || (zoneOf(cal)?.weather?.source === "table"))); };
    const save = () => { if (wanted()) store.set({ missed: S.missed, done: S.done, history: S.history.slice(-30) }); };

    // ---- the season shown: switched while it's dark (behind the night, before the morning), at once the first time
    // and after a skip; the looks (village-seasons.js) repaint then
    function showSeason(se, why) {
      if (C.shown === se) return;
      C.shown = se; S.stats.switches++;
      try { V.Seasons?.apply?.(se, vil, { ease: why === "behind the dark" }); } catch (e) { console.warn("calendar: seasons", e); }   // (eased: the snow on the roofs, 2026-10-10; a skip is at once)
      note(`the season shows ${se}${why ? " (" + why + ")" : ""}`);
    }
    // ---- an event on and off
    function start(e, why) {
      if (S.active.has(e.id)) return;
      const A = { e, decor: [], flags: [] };
      for (const f of ["cal:" + e.id, ...(e.flags ?? [])]) { if (!vil.flags[f]) { vil.flags[f] = true; A.flags.push(f); } }
      const BY = vil.L.backYard ?? (vil.L.backYard = []);
      for (const d of e.decor ?? []) { const q = { n: d.n, st: d.st ?? null, x: d.x * (vil.L.s ?? 1), y: d.y * (vil.L.s ?? 1), w: 12, d: 4, decor: e.id }; BY.push(q); A.decor.push(q); }
      for (const s of e.spawns ?? []) try { game.ambient?.spawn?.(s.entry, Math.max(1, s.n ?? 1)); } catch { /* */ }
      if (e.say?.line && !away()) try { vil.say?.(e.say.who ?? "mom", e.say.line, "happy"); } catch { /* */ }
      S.active.set(e.id, A); S.stats.started++; if ((e.repeat ?? "once") === "once") S.done[e.id] = S.last ?? 0;
      note(`${e.label ?? e.id} begins${why ? " (" + why + ")" : ""}`); weather(); save();
    }
    function end(id, why) {
      const A = S.active.get(id); if (!A) return;
      for (const f of A.flags) delete vil.flags[f];
      const BY = vil.L.backYard ?? []; for (const q of A.decor) { const i = BY.indexOf(q); if (i >= 0) BY.splice(i, 1); }
      S.active.delete(id); S.stats.ended++; note(`${A.e.label ?? id} is over${why ? " (" + why + ")" : ""}`); weather();
    }
    // ---- the zone's weather: a table zone's roll, an event's forced weather (the live weather otherwise, untouched)
    function weather(D = null) {
      const wx = vil.weather?.st; if (!wx) return;
      let f = null; for (const A of S.active.values()) if (A.e.weather) f = A.e.weather;
      const z = zoneOf(doc());
      if (!f && z?.weather?.source === "table") { D = D ?? dateOf(Ck.now()); f = rollDay(z, seasonAt(D.ms), D.dayIndex); }
      if ((wx.force ?? null) !== f) { if (f) wx.force = f; else delete wx.force; }
    }
    // ---- once a game hour
    function hourly(D0) {
      let D = D0;
      S.stats.hours++;
      const cal = doc(); if (!cal) return;
      // the farm's weather by day (for "after three days of rain"): what it was at noon
      if (Math.floor(D.hour) === 12) { const k = vil.weather?.st?.kind ?? "clear"; S.history = S.history.filter((q) => q.dayIndex !== D.dayIndex).concat({ dayIndex: D.dayIndex, kind: vil.weather?.st?.force ?? k }).slice(-30); save(); }
      weather(D);
      const evs = cal.events ?? []; if (!evs.length) return;
      const on = new Set(), D2 = { ...D, season: seasonAt(D.ms, cal), hour: Ck.hourShown?.() ?? D.hour };   // (the hour the sky shows: an episode's, or the time)
      D = D2;
      for (const e of evs) if (occurs(e, D2, cal, S.history) && inHours(e, D.hour) && !((e.repeat ?? "once") === "once" && S.done[e.id] != null && !S.active.has(e.id))) on.add(e.id);
      for (const id of [...S.active.keys()]) if (!on.has(id) && !S.missed.includes(id) && !S.active.get(id).late) end(id);
      for (const e of evs) if (on.has(e.id) && !S.active.has(e.id)) {
        if (busy()) { if (!S.missed.includes(e.id) && !e.onlyToday) { S.missed.push(e.id); S.stats.missed++; note(`${e.label ?? e.id} waits (the story)`); } continue; }
        if (e.needsPip && away()) { if (e.onlyToday) { note(`${e.label ?? e.id} came and went (only today)`); continue; } if (!S.missed.includes(e.id)) { S.missed.push(e.id); S.stats.missed++; note(`${e.label ?? e.id} waits for the morning`); save(); } continue; }
        start(e);
      }
      // the missed ones, in the morning: on till noon
      if (S.missed.length && D.hour >= MORNING && D.hour < 12 && !busy() && !away()) for (const id of S.missed.splice(0)) { const e = evs.find((q) => q.id === id); if (e && !S.active.has(id)) { start(e, "a missed one, this morning"); S.active.get(id).late = 12; } }
      for (const [id, A] of S.active) if (A.late && D.hour >= A.late) end(id, "the missed one's morning is over");
      save();
    }
    function tick() {
      if (!S.on) return;
      const ms = Ck.now(); if (!Number.isFinite(ms)) return;
      const D = dateOf(ms), se = seasonAt(ms);
      if (se !== C.shown && (C.shown == null || S.pending === "now" || (Ck.st.dark ?? 0) > 0.4 || away())) { showSeason(se, C.shown == null ? "the farm's date" : S.pending === "now" ? "a skip" : "behind the dark"); S.pending = null; }
      const key = D.dayIndex * 24 + Math.floor(D.hour);
      if (key !== S.last) { S.last = key; try { hourly(D); } catch (e) { if (!tick.warned) { tick.warned = true; console.warn("calendar:", e); } } }
    }
    const upd = vil.update;
    vil.update = (rdt) => { const r = upd(rdt); tick(); return r; };

    const api = {
      get on() { return S.on; }, set on(v) { S.on = Boolean(v); },
      doc, log: S.log, stats: S.stats,
      today: () => dateOf(Ck.now()),
      week: () => week(doc(), Ck.now()),
      active: () => [...S.active.keys()], missed: () => S.missed.slice(), history: () => S.history.slice(),
      // jump the farm's date (game days only; never in an episode, except in test play: then the date moves and the
      // episode keeps its hour): to a season's day (and hour), or by days
      testing: false,
      skipTo({ season, day = 1, hour = 9, days } = {}) {
        if (!Ck.isGame?.() || (Ck.st.ep && !api.testing)) return null;
        const now = Ck.now(), D = dateOf(now); let target = now;
        if (Number.isFinite(days)) target = now + days * DAY;
        else if (SEASONS.includes(season)) { for (let i = 0; i < 800; i++) { const q = dateOf(now + i * DAY); if (q.season === season && q.dayOfSeason === Math.max(1, day | 0) && (i > 0 || D.hour < hour)) { target = now + i * DAY; break; } } }
        const d = new Date(target); d.setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0); if (!Number.isFinite(days)) target = d.getTime();
        Ck.st.time.ms = target; Ck.snap?.(); S.pending = "now"; S.last = null; tick();
        return dateOf(target);
      },
      tick, hourly: () => { S.last = null; tick(); },
    };
    game.calendar = api;
    tick();
    return api;
  }

  // ---- the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err, dim, game: G }) => {
    cmd("calendar", { help: "calendar [today | week | events | skip <season> [day] | day <+n> | on | off] — the farm's year (C66)", run(a) {
      const K = G?.calendar; if (!K) return [err("no calendar in this game")];
      const sub = (a[0] ?? "today").toLowerCase();
      if (sub === "on" || sub === "off") { K.on = sub === "on"; return [ok("the calendar is " + sub)]; }
      if (sub === "skip") { const D = K.skipTo({ season: a[1], day: +a[2] || 1 }); return [D ? ok("now " + D.label) : err("only with game days, and not during an episode")]; }
      if (sub === "day") { const D = K.skipTo({ days: parseInt(a[1] ?? "1", 10) || 1, hour: G.vil.clock.hourNow() }); return [D ? ok("now " + D.label) : err("only with game days, and not during an episode")]; }
      if (sub === "week") return K.week().map((d) => dim(`${d.date.weekday} ${d.date.label}${d.weather ? " · " + d.weather : ""}${d.events.length ? " · " + d.events.join(", ") : ""}`));
      if (sub === "events") { const cal = K.doc(); return (cal?.events ?? []).length ? cal.events.map((e) => dim(`${e.id}: ${e.label ?? ""} (${e.repeat ?? "once"})${K.active().includes(e.id) ? " · on now" : ""}`)) : [dim("no events set up (the Yard room's Time and seasons tool)")]; }
      const D = K.today(); return [ok(`${D.label} · ${D.weekday}${D.rest ? " (the rest day)" : ""} · ${fmtH(D.hour)} · shows ${seasonNow()}`), dim(`on now: ${K.active().join(", ") || "nothing"} · waiting: ${K.missed().join(", ") || "nothing"}`), ...K.log.slice(-5).map((q) => dim(q.m))];
    } });
  });

  const C = { clock: null, shown: null, forced: null };
  V.Calendar = Object.assign(C, { doc, quiet, zoneOf, dateOf, seasonAt, seasonNow, rollDay, rollWeek, lightAt, lightNow, occurs, events, week, fits, hours: window_, inHours, install, fmtH, SEASONS, WEEKDAYS: WD });
  if (typeof module !== "undefined" && module.exports) module.exports = V.Calendar;
})(typeof window !== "undefined" ? window : globalThis);
