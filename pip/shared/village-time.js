// The farm's time setting (Oct 2026): "Real time (your sky)" — the sky follows the real clock where the player lives (the
// default, as it always was) — or "Game days": a full day and night every 15, 18 or 20 real minutes (18 by default), like a
// normal game. The clock itself is in shared/village-sky.js (createClock: st.time, the storybook game sun); this file
// wires it into the game:
//   · the save: localStorage "pip-village-time" { kind, len, ms } (ms = the farm's own date; written every few seconds
//     and when the page is hidden or closed). The game day only moves while the game runs: paused, in a hidden tab or
//     closed, it waits, and picks up where it left off.
//   · game.time.set({ kind: "real"|"game", len: 15|18|20 }) · game.time.get() · game.time.speed(n) (testing: ×n)
//   · sleeping in Pip's bed at night (village-house.js house.sleep): game days jump to the next morning (06:30)
//   · the HUD: a little clock pill (top middle) with the farm's time and a sun / moon while game days are on
// Everything that keys off the time of day reads the one clock, so it all follows: the sky, sun, moon, stars and the
// lighting (st.el / st.amb / st.dark), bedtime at dusk and the morning at dawn (village-core onPhase), the family's
// part of the day (homelife / kitchen: the sun's hour angle st.ha → morning < 10, midday, afternoon ≥ 14, evening ≥ 17),
// the flame lights (§12: st.dark + bedtime), the treasure / gift waiting rules (bedtime / night flags), the house clock's
// words (clock.now()). What stays in REAL seconds on purpose (they're "how often", not "what time"): Mom's meal and snack
// rounds (every 10–15 min), the fruit growing, the theme cycle, the treasure map gaps, the lamp you lit yourself holding,
// the story's storm and the aftermath's story clock, daily allowances (the pantry, the cellar: by the real day).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-time";
  const LENS = [15, 18, 20];
  // (the owner, Oct 2026: "for now, just episode days and nights": the story episode sets the time while it runs and game
  //  days carry on between episodes; the real-time choice is put away until it's wanted again: set this false)
  const EPISODE_ONLY = true;
  const MORNING = 6.5;   // (Pip's bed at night: up at half past six)
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const fmt = (h) => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.floor((h - H) * 60); return `${((H + 11) % 12) + 1}:${String(M).padStart(2, "0")} ${H < 12 ? "am" : "pm"}`; };

  function install(game) {
    const vil = game.vil, C = vil?.clock; if (!C?.setTime) return null;
    // ---- the save
    const sv = store.get(KEY, null);
    if (sv && typeof sv === "object") { if (Number.isFinite(sv.ms)) C.st.time.ms = sv.ms; C.setTime({ kind: EPISODE_ONLY ? "game" : sv.kind, len: sv.len }); }
    else if (EPISODE_ONLY) C.setTime({ kind: "game" });
    const save = () => store.set(KEY, { kind: C.st.time.kind, len: C.st.time.len, ms: Number.isFinite(C.st.time.ms) ? Math.round(C.st.time.ms) : null });
    let saveT = 0;
    if (root.addEventListener) {
      root.addEventListener("pagehide", save);
      root.document?.addEventListener("visibilitychange", () => { if (root.document.hidden) save(); });
    }
    const T = {
      KEY, LENS,
      get: () => ({ kind: C.st.time.kind, len: C.st.time.len, speed: C.st.time.speed, hour: C.hourNow(), shown: C.hourShown(), episode: C.st.ep ? { ...C.st.ep } : null }),
      // the setting (the standalone page's buttons, Dayspring's Pip settings)
      set({ kind, len } = {}) {
        const was = C.st.time.kind;
        C.setTime({ kind: EPISODE_ONLY ? "game" : kind, len: LENS.includes(Number(len)) ? Number(len) : undefined });
        if (was !== C.st.time.kind) C.snap?.();   // (no slow swing of the sun across the sky: the new time is simply there)
        save(); sync(true);
        return T.get();
      },
      speed(n) { C.setTime({ speed: Math.max(0.01, Number(n) || 1) }); return C.st.time.speed; },
      isGame: () => C.isGame(),
      fmt, episodeOnly: EPISODE_ONLY,
    };
    game.time = T;

    // ---- per frame (riding on vil.update, so it runs exactly when the farm does: never while paused)
    const upd = vil.update;
    vil.update = (rdt) => {
      const p = upd(rdt);
      if (C.isGame() && (saveT += rdt) > 5) { saveT = 0; save(); }
      if ((hudT -= rdt) <= 0) { hudT = 0.5; sync(); }
      return p;
    };

    // ---- Pip's bed: at night, game days skip to the next morning (the real-time mode keeps the house's own offset)
    const H = game.house;
    if (H?.sleep && !H._timeWrapped) {
      const sleep0 = H.sleep; H._timeWrapped = true;
      H.sleep = (...a) => {
        const night = (C.st.dark ?? 0) > 0.45 || vil.house.night || vil.flags.bed;
        const ok = sleep0(...a);
        if (ok && night && C.isGame() && !C.st.ep) {
          // (the house's fade-out takes ~0.9 s: the morning's there behind the black, not swinging in before it)
          setTimeout(() => { C.setHour(MORNING, true); C.snap(); try { localStorage.removeItem("pip-village-sleep"); } catch { /* */ } save(); }, 950);
        }
        return ok;
      };
    }

    // ---- the HUD clock (only with game days on; one small element, its text changed only when the minute does)
    let hud = null, hudT = 0, lastTxt = "";
    function sync(force) {
      const on = C.isGame();
      if (!on) { if (hud) hud.hidden = true; return; }
      if (!hud && game.overlay && root.document) {
        hud = document.createElement("div"); hud.className = "v-clock"; hud.setAttribute("aria-live", "off"); hud.title = "The farm's time (game days)";
        if (!document.getElementById("v-clock-css")) { const s = document.createElement("style"); s.id = "v-clock-css"; s.textContent = CSS; document.head.appendChild(s); }
        game.overlay.appendChild(hud);
      }
      if (!hud) return;
      hud.hidden = false;
      const h = C.hourShown(), ph = C.st.phase, ico = ph === "night" ? "🌙" : ph === "dawn" ? "🌅" : ph === "dusk" ? "🌇" : "☀️";
      const txt = `${ico} ${fmt(h)}`;
      if (txt !== lastTxt || force) { lastTxt = txt; hud.textContent = txt; hud.dataset.phase = ph; }
    }
    const CSS = `.v-clock{position:absolute;left:50%;top:6px;transform:translateX(-50%);z-index:6;pointer-events:none;font:600 clamp(.62rem,1.2vw,.82rem)/1 "Pixelify Sans","Silkscreen",monospace;color:#fff1c8;background:#11161bc8;border:2px solid #2a1c24;border-radius:9px;padding:3px 9px 4px;letter-spacing:.02em;text-shadow:0 1px 0 #000;white-space:nowrap}
.v-clock[data-phase="night"]{color:#cfd6ff}.v-clock[hidden]{display:none}`;
    sync(true);
    return T;
  }
  V.Time = { install, fmt, LENS };
})(typeof window !== "undefined" ? window : globalThis);
