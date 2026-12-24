// Crash and error records (creator PLAN §40.6, phase C77.3, O125): the game's own error catcher. Loaded FIRST, so it
// hears everything from the first script on.
//   · The last 200 console lines are kept in memory (a ring), with the time.
//   · An uncaught error or rejected promise from the game's own scripts becomes a crash record: the error, where Pip
//     was, the build, the console's tail. The last 10 are kept in this browser ("pip-crash-records"); the same error
//     within a minute is counted, not kept twice.
//   · The player sees a small card: "Something went wrong. Your game is saved." (the game saves first, and the card
//     says honestly when it couldn't), with Copy the report and Keep playing.
//   · NOTHING is ever sent anywhere: the report goes where the player pastes it. Production → Bugs reads the records
//     on this computer and makes a bug note from one.
//   Village.Crash = { FORMAT, KEY, records(), clear(), log(), report(rec) → text, attach(game, { stage }), record(err,
//     kind) → rec (the tests), showing(), TEXT }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Crash) return;
  const FORMAT = "pip-crash", VER = 1, KEY = "pip-crash-records", RING = 10, LOG = 200, SAME_MS = 60000;
  const TEXT = {
    title: "Something went wrong.", saving: "Saving your game…", saved: "Your game is saved.",
    last: (when) => `Your game was last saved ${when}.`, unsaved: "The game couldn't save just now, so keep playing and save from the menu.",
    about: "Pip's game hit a problem it didn't expect. You can keep playing. If it happens again, the report helps fix it: nothing is sent anywhere, it's copied for you to paste.",
    copy: "Copy the report", copied: "Copied: paste it wherever you like.", keep: "Keep playing", more: (n) => `(${n} times)`,
  };
  const log = [];
  const nowIso = () => { try { return new Date().toISOString(); } catch { return ""; } };
  const show1 = (x) => { if (typeof x === "string") return x; if (x instanceof Error) return x.stack || x.message; try { return JSON.stringify(x); } catch { return String(x); } };
  function push(level, args) { log.push(`${nowIso().slice(11, 19)} ${level} ${Array.prototype.map.call(args, show1).join(" ").slice(0, 500)}`); if (log.length > LOG) log.splice(0, log.length - LOG); }
  const con = root.console;
  if (con) for (const level of ["log", "info", "warn", "error"]) { const orig = con[level]; if (typeof orig !== "function") continue; con[level] = function () { try { push(level, arguments); } catch { /* */ } return orig.apply(this, arguments); }; }

  const store = {
    get() { try { const v = JSON.parse(root.localStorage?.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } },
    set(list) { try { root.localStorage?.setItem(KEY, JSON.stringify(list.slice(-RING))); return true; } catch { try { root.localStorage?.setItem(KEY, JSON.stringify(list.slice(-RING).map((r) => ({ ...r, log: r.log.slice(-40) })))); return true; } catch { return false; } } },
  };
  // the game's own scripts (in Dayspring the page has other code too: its errors aren't the game's)
  const GAME_SRC = /(shared\/village-|\/game\.js|village-game\.js|\/engine\/|\/art2d\/|\/art3d\/|devconsole\.js|tips\.js|dev-spawn\.js|\/index\.html|village\/(?:[\w-]+\.js))/;
  const IGNORE = /ResizeObserver loop|The play\(\) request was interrupted|NotAllowedError|AbortError|^Script error\.?$/;
  function isGame(msg, file, stack) {
    if (IGNORE.test(String(msg ?? ""))) return false;
    const here = String(root.location?.href ?? "").split(/[?#]/)[0];
    return GAME_SRC.test(String(file ?? "")) || GAME_SRC.test(String(stack ?? "")) || (file && String(file).split(/[?#]/)[0] === here && Boolean(root.document?.getElementById("stage")));
  }
  let game = null, host = null, card = null, lastShown = 0;
  function whereNow() {
    try {
      const g = game ?? root.pipGame; if (!g?.pc) return {};
      const H = g.house, inside = Boolean(g.pc.inside), F = inside && H?.FLOORS ? H.FLOORS[H.floor] : null;
      return { zone: "farm", building: inside ? (H?.id ?? "cottage") : null, floor: F?.name ?? null, x: Math.round(g.pc.x ?? 0), y: Math.round(g.pc.y ?? 0), style: g.style ?? g.renderer?.style ?? null };
    } catch { return {}; }
  }
  function record(err, kind = "error", info = {}) {
    const message = String(err?.message ?? err ?? "unknown error").slice(0, 500), stack = String(err?.stack ?? "").slice(0, 4000), at = nowIso();
    const list = store.get(), last = list[list.length - 1];
    if (last && last.message === message && Date.parse(at) - Date.parse(last.last ?? last.at) < SAME_MS) { last.count = (last.count ?? 1) + 1; last.last = at; store.set(list); return last; }
    const rec = { format: FORMAT, v: VER, id: "crash_" + at.replace(/[^0-9]/g, "").slice(0, 14) + "_" + Math.floor(Math.random() * 1296).toString(36), at, last: at, count: 1, kind, message, stack, file: info.file ?? null, line: info.line ?? null,
      build: { game: V.Save?.GAME ?? null, data: V.BUNDLE_HASH ?? null }, where: whereNow(), url: String(root.location?.pathname ?? "") + String(root.location?.search ?? ""), agent: String(root.navigator?.userAgent ?? "").slice(0, 160), log: log.slice() };
    list.push(rec); store.set(list);
    return rec;
  }
  function report(rec) {
    if (!rec) return "";
    const w = rec.where ?? {};
    return [`Pip's Homestead: a crash report (${rec.at}${rec.count > 1 ? `, ${rec.count} times` : ""})`, `Build: ${rec.build?.game ?? "?"} · data ${rec.build?.data ?? "?"}`,
      `Where: ${w.building ? `inside ${w.building}${w.floor ? ` (${w.floor})` : ""}` : "outside"} at ${w.x ?? "?"}, ${w.y ?? "?"} · ${rec.url ?? ""}`, `What: ${rec.message}`, "", rec.stack || "(no stack)", "", "The console's last lines:", ...(rec.log ?? [])].join("\n");
  }
  // ---- the card the player sees
  const CSS = `.vcrash{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:60;width:min(92%,380px);background:#0d1116f2;border:2px solid #f2b443;border-radius:10px;box-shadow:0 6px 0 #0008;padding:12px 14px;color:#e8ece9;font:13px/1.45 "Pixelify Sans",ui-sans-serif,system-ui,sans-serif;display:grid;gap:8px}
.vcrash[hidden]{display:none}.vcrash b{font-size:15px;color:#f2b443}.vcrash p{margin:0}.vcrash .dim{color:#a9b4ae;font-size:12px}
.vcrash .row{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}.vcrash button{font:inherit;padding:5px 12px;border-radius:7px;border:1px solid #33424e;background:#1b252d;color:#e8ece9;cursor:pointer}
.vcrash button.main{background:#f2b443;border-color:#f2b443;color:#1a1408}.vcrash button:focus-visible{outline:2px solid #7fc8a9;outline-offset:2px}`;
  const ago = (iso) => { const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000); return s < 90 ? "a minute ago" : s < 3600 ? `${Math.round(s / 60)} minutes ago` : `at ${String(iso).slice(11, 16)}`; };
  function showCard(rec) {
    const doc = root.document; if (!doc?.body) return;
    const t = Date.now(); if (card && !card.hidden) { const m = card.querySelector(".vcrash-n"); if (m) m.textContent = TEXT.more(rec.count ?? 1); return; }
    if (t - lastShown < 30000) return;
    lastShown = t;
    if (!doc.getElementById("vcrash-css")) { const s = doc.createElement("style"); s.id = "vcrash-css"; s.textContent = CSS; doc.head.appendChild(s); }
    const box = host ?? doc.getElementById("stage") ?? doc.body;
    card?.remove(); card = doc.createElement("div"); card.className = "vcrash"; card.setAttribute("role", "alertdialog"); card.setAttribute("aria-label", TEXT.title);
    if (box === doc.body) Object.assign(card.style, { position: "fixed" });
    card.innerHTML = `<b>${TEXT.title} <span class="vcrash-n dim"></span></b><p class="vcrash-save">${TEXT.saving}</p><p class="dim">${TEXT.about}</p><p class="dim vcrash-msg" role="status" aria-live="polite"></p><div class="row"><button type="button" class="vcrash-copy">${TEXT.copy}</button><button type="button" class="main vcrash-keep">${TEXT.keep}</button></div>`;
    const close = () => { card.hidden = true; try { game?.input?.clear?.(); } catch { /* */ } };
    card.querySelector(".vcrash-keep").onclick = close;
    card.querySelector(".vcrash-copy").onclick = () => copy(report(store.get().find((r) => r.id === rec.id) ?? rec)).then((ok) => { card.querySelector(".vcrash-msg").textContent = ok ? TEXT.copied : "Select the report below and copy it."; if (!ok) { const ta = doc.createElement("textarea"); ta.value = report(rec); ta.rows = 5; ta.style.width = "100%"; card.insertBefore(ta, card.querySelector(".row")); ta.select(); } });
    card.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); close(); } });
    box.appendChild(card); setTimeout(() => card?.querySelector(".vcrash-keep")?.focus({ preventScroll: true }), 0);
    // the game saves first (never mid-scene: then the last autosave is what's kept, and the card says when it was)
    const said = (s) => { const p = card?.querySelector(".vcrash-save"); if (p) p.textContent = s; };
    const S = game?.saves;
    if (!S?.saveTo) { said(TEXT.unsaved); return; }
    Promise.resolve().then(() => S.saveTo("auto", { quiet: true, onlyProgress: true })).then((r) => {
      if (r?.ok) return said(TEXT.saved);
      const a = (() => { try { return S.read?.("auto"); } catch { return null; } })();
      said(a?.saved ? TEXT.last(ago(a.saved)) : r?.why === "nothing to save yet" ? TEXT.saved : TEXT.unsaved);
    }).catch(() => said(TEXT.unsaved));
  }
  function copy(text) {
    try { if (root.navigator?.clipboard?.writeText) return root.navigator.clipboard.writeText(text).then(() => true, () => fallback(text)); } catch { /* */ }
    return Promise.resolve(fallback(text));
  }
  function fallback(text) { try { const d = root.document, ta = d.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0"; d.body.appendChild(ta); ta.select(); const ok = d.execCommand("copy"); ta.remove(); return ok; } catch { return false; } }
  function onError(e) {
    try {
      const err = e?.error ?? e?.reason ?? e, msg = err?.message ?? e?.message ?? String(err ?? "");
      if (!isGame(msg, e?.filename ?? null, err?.stack ?? "")) return;
      const rec = record(err && typeof err === "object" ? err : { message: msg }, e?.type === "unhandledrejection" ? "promise" : "error", { file: e?.filename ?? null, line: e?.lineno ?? null });
      if (!root.navigator?.webdriver || root.__PIP_CRASH_CARD) showCard(rec);   // (a test browser records but shows no card unless it asks: the suites click the stage)
    } catch { /* the catcher never throws */ }
  }
  if (root.addEventListener) { root.addEventListener("error", (e) => { if (e?.target && e.target !== root && e.target.tagName) return; onError(e); }, true); root.addEventListener("unhandledrejection", onError); }
  V.Crash = {
    FORMAT, V: VER, KEY, TEXT, records: () => store.get(), clear: () => { try { root.localStorage?.removeItem(KEY); } catch { /* */ } }, log: () => log.slice(), report,
    attach(g, o = {}) { game = g; host = o.stage ?? null; return V.Crash; }, record: (err, kind = "error") => record(err, kind), showing: () => Boolean(card && !card.hidden), _show: (rec) => { lastShown = 0; showCard(rec); },
  };
})(typeof window !== "undefined" ? window : globalThis);
