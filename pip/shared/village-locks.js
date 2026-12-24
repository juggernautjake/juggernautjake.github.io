// Pip's Homestead: LOCKS ON EVERYTHING (the owner, 2026-10-06: "We should be able to lock chests, doors, small chests,
// windows, prison cells, etc. We should have lock picking for all of the possible different lockable items, and we should
// be able to set their difficulty." tools/map-editor/PLAN.md §9.10, 11.6; tools/creator/docs/items-locks-loot.md).
// Two halves, both pure data + one overlay, loaded before shared/village-contents.js (which runs locks in a building):
//
//   Village.Locks — THE LOCK COMPONENT any lockable thing carries (a container's `lock`, a door / hatch / window
//     opening's `lock`, any object's `lock`), and what is lockable:
//       lock = { id, type (pin | warded | lever | padlock | hasp | box | combination | bar | latch), locked,
//                difficulty 1–10 | null (key only), pick: { difficulty } | "unpickable" (kept in step: older readers use it),
//                picking: true | false, key: { items: [...] } | null, combo: "12-30-5" | null, relock: never | onClose | daily,
//                owner: null | "mom" | "grandpip" | <cast id>, seen: "word" | "scold" | "none" (if the owner sees him at it),
//                noise: quiet | normal | loud, force: true | false (bars bent, a window smashed: where it fits), story,
//                who, fail: { line } }
//     PRESETS (Trivial 1, Easy 3, Normal 5, Hard 7, Master 9, Unpickable / key only), TYPES (each lock type: its
//     minigame, its key size, its label), normalize(L, def), difficulty(L), presetOf(d), setDifficulty(L, d | "unpickable"),
//     lockableOf(name | meta) → { kind, type, states, at, force } (from meta.lockable, or worked out once from the piece's
//     meta and stamped on it: chests, wardrobes, cabinets, desks, drawers, doors of every family, windows, gates, hatches,
//     the prison library's cells, cages, stocks and shackles, safes, mailboxes, sheds), tagAll() (stamps every registered
//     piece), stateOf(meta, want) (the art state a piece has for locked / open / closed), GAMES.
//
//   Village.Lockpick — THE MINIGAME, one overlay in both styles (flat in the 2D look), a variant for each mechanism:
//       pins     pin tumblers (doors, chests, box locks): each pin bobs on its spring; set it in the gold line
//       warded   find the right shape: turn through the bit shapes (← →) until one fits the ward, then try it
//       lever    tension and lift: hold to lift each lever, let go with its belly in the gate (past the top it drops)
//       padlock  the shackle's quick sweet spot: the pick swings fast; catch it in the little gold arc
//       dial     a combination: turn until it clicks, set the number (the P11 dial)
//       bar      a heavy rotary (cell and bar locks): push to turn it, keeping the pressure in the green; too hard binds
//       latch    a window latch: slide the blade along the gap (← →) and flick the catch where it sits
//     Each is scaled by the difficulty (how many, how fast, how narrow, how long), the pick's tier and Pip's skill widen
//     it, a failed try can snap the pick, the C24 QTE setting applies (Relaxed: wider, slower, longer, half the breaks;
//     Auto: the quick try, in shared/village-contents.js). Keyboard (Space / E / Enter set, hold to lift / push, ← →
//     turn, Esc stops), controller (Ⓐ, hold Ⓐ, the d-pad / stick / LB RB, Ⓑ stops), mouse (click, hold, the wheel, drag).
//     open(o) · close() · isOpen() · tune(lock, pick, skill, mode) · TYPES · GAMES · act() · state()
//     o: { lock, pick ({ tier, bonus, breaks } or null), pickName, skill, mode ("normal" | "relaxed"), title, host,
//          style ("3d" | "2d"), game, rng, onDone(result: "open" | "fail" | "broke" | "stop") }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Locks && V.Lockpick?.GAMES) return;
  const { abs, sin, cos, min, max, floor, round, PI, hypot } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pickOf = (a, r = Math.random) => a[floor(r() * a.length)];

  // ============================================================================================== the lock component
  const PRESETS = [
    { id: "trivial", label: "Trivial", d: 1 }, { id: "easy", label: "Easy", d: 3 }, { id: "normal", label: "Normal", d: 5 },
    { id: "hard", label: "Hard", d: 7 }, { id: "master", label: "Master", d: 9 }, { id: "unpickable", label: "Unpickable (key only)", d: null },
  ];
  // the lock types (the W3 chests' hasp / warded / lever / padlock / box / combination, plus the pin tumbler, the cell bar
  // and the window latch): the minigame, the key it takes, how it's spoken of, its default difficulty
  const TYPES = {
    pin: { game: "pins", key: "door", label: "pin-tumbler lock", d: 4, pins: 0, speed: 1, band: 1, word: "pin" },
    box: { game: "pins", key: "box", label: "little box lock", d: 1, pins: -1, speed: 0.85, band: 1.2, word: "pin" },
    warded: { game: "warded", key: "skeleton", label: "warded lock", d: 2, word: "ward" },
    lever: { game: "lever", key: "skeleton", label: "brass lever lock", d: 5, word: "lever" },
    hasp: { game: "padlock", key: "box", label: "hasp and padlock", d: 3, band: 1.1, speed: 0.9, word: "pin" },
    padlock: { game: "padlock", key: "box", label: "heavy padlock", d: 6, band: 0.95, speed: 1.1, word: "pin" },
    combination: { game: "dial", key: null, label: "combination dial", d: 5, word: "number" },
    bar: { game: "bar", key: "door", label: "cell bar lock", d: 6, word: "turn" },
    latch: { game: "latch", key: null, label: "window latch", d: 2, word: "latch" },
  };
  const GAMES = ["pins", "warded", "lever", "padlock", "dial", "bar", "latch"];
  const NOISE = { quiet: 0.5, normal: 1, loud: 2 };
  const presetOf = (d) => (d == null ? "unpickable" : (PRESETS.filter((p) => p.d != null).reduce((b, p) => (abs(p.d - d) < abs(b.d - d) ? p : b), PRESETS[0]).id));
  // the lock's difficulty: 1–10, or null when it can't be picked (key only)
  // (a combination lock's difficulty tunes its dial; "unpickable" there is the W3 default and means no lock pick helps)
  function difficulty(L) {
    if (!L || L.picking === false || L.difficulty === "unpickable") return null;
    if (L.type !== "combination" && L.pick === "unpickable") return null;
    const d = L.difficulty !== undefined ? L.difficulty : L.pick?.difficulty;
    return d == null || d === "" ? null : clamp(round(+d) || 1, 1, 10);
  }
  // set it (the slider, a preset, the bulk tool): the old pick field kept in step
  function setDifficulty(L, d) {
    if (d === "unpickable" || d == null) { L.difficulty = null; L.pick = "unpickable"; L.picking = false; return L; }
    const v = clamp(round(+d) || 1, 1, 10); L.difficulty = v; L.pick = { difficulty: v }; L.picking = true; return L;
  }
  // a full lock (missing fields filled in; never changes what's set)
  function normalize(L0, def = {}) {
    const L = Object.assign({ id: def.id ?? "lock", locked: true, key: null, combo: null, story: null, who: ["pip"], relock: "never", owner: null, seen: "word", noise: "normal", force: def.force ?? false, fail: { line: "Locked tight." } }, L0 ?? {});
    if (!TYPES[L.type]) L.type = L.combo ? "combination" : TYPES[def.type] ? def.type : "pin";
    const combo = L.type === "combination";
    if (L.difficulty === undefined) {
      // (P11 locks: pick { difficulty } | "unpickable" | null = key only)
      if (combo) L.difficulty = L.pick?.difficulty != null ? clamp(round(+L.pick.difficulty) || 5, 1, 10) : def.difficulty ?? 5;
      else if (L.pick === "unpickable" || (L0 && "pick" in L0 && L0.pick == null)) L.difficulty = null;
      else L.difficulty = clamp(round(+(L.pick?.difficulty ?? def.difficulty ?? TYPES[L.type].d)) || 1, 1, 10);
    }
    if (L.picking === undefined) L.picking = combo ? true : L.difficulty != null;
    if (!combo) L.pick = L.difficulty != null && L.picking ? { difficulty: L.difficulty } : "unpickable";
    if (combo && !L.combo) L.combo = "3-1-4";
    return L;
  }

  // ---- what's lockable, and how (a flag on the piece's meta: meta.lockable)
  //   kind: container (a chest, a wardrobe, a desk, a safe, a mailbox: its storage opens) · door (an opening's swinging
  //   door) · hatch · window · gate · cell (a cell door) · cage · fixture (stocks, shackles: they open and shut) ·
  //   passage (a shed door, any door-like piece: it blocks the way while shut)
  //   type: the lock it comes with · at: where the lock sits ("front", "latch", "hasp", "keyhole") · force: bars that bend
  //   or glass that breaks ("bend" | "smash" | null)
  const NAMED = [
    [/^pr_safe|(^|_)safe$|wall_safe/, { kind: "container", type: "combination", at: "dial" }],
    [/mailbox|post_box|letterbox/, { kind: "container", type: "box", at: "front" }],
    [/jewel/, { kind: "container", type: "box", at: "front" }],
    [/strongbox|lockbox|coffer|cash_box|document_box|deed_box/, { kind: "container", type: "padlock", at: "front" }],
    [/sea_trunk|trunk_sea|sea_chest/, { kind: "container", type: "hasp", at: "hasp" }],
    [/wardrobe|armoire|press$|linen_press|cupboard|cabinet|secretary|bureau|dresser|drawers|desk(?!_chair)|commode|chiffonier|highboy|lowboy|sideboard|hutch/, { kind: "container", type: "warded", at: "keyhole" }],
    [/chest|trunk|box$|_box_|casket|crate/, { kind: "container", type: "warded", at: "front" }],
    [/gate(?!leg)/, { kind: "gate", type: "padlock", at: "latch", force: null }],
    [/cell_door|jail_door|cell_bars|jail_cell/, { kind: "cell", type: "bar", at: "lock", force: "bend" }],
    [/cage/, { kind: "cage", type: "padlock", at: "door", force: "bend" }],
    [/stocks|pillory/, { kind: "fixture", type: "padlock", at: "hasp" }],
    [/shackle|manacle/, { kind: "fixture", type: "warded", at: "cuff" }],
    [/shed/, { kind: "container", type: "hasp", at: "hasp" }],
    [/hatch|trapdoor|bulkhead/, { kind: "hatch", type: "padlock", at: "hasp" }],
  ];
  const NOT = /desk_chair|gateleg|pie_safe|meat_safe|salt_cellar|safe_pin|chestnut|cellar_(?!door)|_broken$/;
  const metaOf = (x) => (typeof x === "string" ? (V.Interior?.sprites?.["3d"]?.[x]?.meta ?? null) : x ?? null);
  const nameOfMeta = (m, name) => String(name ?? m?.key ?? m?.name ?? m?.id ?? "");
  function derive(name, m) {
    if (!m) return null;
    if (m.lockable === false) return null;
    if (m.lockable && typeof m.lockable === "object") return m.lockable;
    const n = name.toLowerCase(), sts = m.states ?? [], cat = String(m.cat ?? m.group ?? ""), kind = m.kind ?? null;
    if (/^cx_/.test(n) || (m.lock && m.lock.types)) return { kind: "container", type: m.lock?.type && m.lock.type !== "none" ? (TYPES[m.lock.type] ? m.lock.type : "warded") : "warded", at: m.lock?.type === "hasp" || m.lock?.type === "padlock" ? "hasp" : "front" };
    if (/^key_|^item_|lockpick/.test(n)) return null;
    if (NOT.test(n)) return null;
    if (kind === "window" || /^win_/.test(n)) return sts.includes("open") ? { kind: "window", type: "latch", at: "latch", force: m.brokenOf ? null : "smash" } : null;
    if (kind === "hatch" || /hatch|trapdoor|bulkhead/.test(n)) return { kind: "hatch", type: "padlock", at: "hasp" };
    if (kind === "door" || m.swing || m.door || /^dr_|^door_|front_door|iron_door/.test(n)) {
      const type = /barn|shed/.test(n) ? "hasp" : /iron/.test(n) ? "warded" : /french|glass|glazed/.test(n) ? "lever" : "pin";
      return { kind: "door", type, at: "keyhole", force: /screen/.test(n) ? null : null };
    }
    for (const [re, v] of NAMED) if (re.test(n)) return Object.assign({}, v);
    if (m.container) return { kind: "container", type: "warded", at: "front" };
    if (/Storage|Chests|Cabinets|Cupboards|Drawers/.test(cat)) return { kind: "container", type: "warded", at: "front" };
    return null;
  }
  // lockableOf(name or meta[, name]) → the flag (cached on the meta)
  function lockableOf(x, name0) {
    const m = metaOf(x); if (!m) return null;
    if (m.lockable !== undefined) return m.lockable || null;
    const name = nameOfMeta(m, typeof x === "string" ? x : name0);
    const v = derive(name, m);
    if (v) { v.states = v.states ?? statesOf(m); }
    try { Object.defineProperty(m, "lockable", { value: v ?? null, enumerable: true, configurable: true, writable: true }); } catch { /* frozen */ }
    return v;
  }
  // the art states a piece has for its lock (null where it hasn't one: the game then keeps its usual state)
  function statesOf(m) {
    const sts = m?.states ?? [], has = (s) => sts.includes(s);
    return { locked: has("locked") ? "locked" : null, open: has("open") ? "open" : has("ajar") ? "ajar" : null, closed: has("closed") ? "closed" : has("day") ? "day" : has("default") ? "default" : sts[0] ?? null, bent: has("bent") ? "bent" : null, swing: ["swing1", "ajar", "swing2"].filter(has) };
  }
  const stateOf = (m, want) => statesOf(metaOf(m))[want] ?? null;
  // stamp every registered piece (the editor's "lockable" flag): cheap, once per library load
  function tagAll() {
    const S = V.Interior?.sprites?.["3d"] ?? {}; let n = 0;
    for (const [name, e] of Object.entries(S)) { const m = e?.meta; if (!m || m.lockable !== undefined) { if (m?.lockable) n++; continue; } if (lockableOf(m, name)) n++; }
    return n;
  }

  // ============================================================================================== the minigame
  const LP = { el: null, st: null };
  // the tuning (the lock's type and difficulty; the pick's tier and bonus; Pip's skill; the QTE mode)
  function tune(L, p, skill = 0, mode = "normal") {
    const T0 = TYPES[L?.type] ?? (L?.combo && !(L?.pick?.difficulty) ? TYPES.combination : TYPES.pin), relaxed = mode === "relaxed";
    const game = L?.game && GAMES.includes(L.game) ? L.game : T0.game;
    const d0 = difficulty(L), d = clamp(d0 ?? (game === "dial" ? 5 : T0.d ?? 3), 1, 10);
    const dial = game === "dial";
    const count = {
      pins: () => clamp(round(1 + d * 0.45) + (T0.pins ?? 0), 1, 6), warded: () => clamp(1 + floor(d / 3), 1, 4), lever: () => clamp(1 + round(d * 0.35), 1, 5),
      padlock: () => clamp(1 + floor(d / 3), 1, 4), bar: () => clamp(2 + floor(d / 3), 2, 5), latch: () => clamp(1 + floor(d / 4), 1, 3),
      dial: () => clamp(String(L?.combo ?? "3-1-4").split(/[^0-9]+/).filter(Boolean).length, 1, 6),
    }[game]();
    const band = clamp((0.3 - d * 0.02) * (T0.band ?? 1) + (p?.bonus ?? 0) + min(skill, 25) * 0.004, 0.07, 0.5) * (relaxed ? 1.5 : 1);
    const speed = (0.55 + d * 0.08) * (T0.speed ?? 1) * (relaxed ? 0.6 : 1);
    const per = { pins: 2.2, warded: 2.6, lever: 2.8, padlock: 1.8, dial: 2.8, bar: 2.6, latch: 2.0 }[game];
    const time = (4 + count * per + (p?.tier ?? 1) * 0.8) * (relaxed ? 1.6 : 1) * (game === "latch" ? 0.8 : 1);
    const breaks = (p?.breaks ?? 0) * (relaxed ? 0.5 : 1);
    const combo = dial ? String(L?.combo ?? "3-1-4").split(/[^0-9]+/).filter(Boolean).map((x) => clamp(+x, 0, 39)) : null;
    // (how many shapes a warded lock offers: more, and nearer each other, as it gets harder)
    const shapes = game === "warded" ? clamp(3 + floor(d / 2) - (relaxed ? 1 : 0), 3, 7) : 0;
    return { d, game, dial, pins: count, band, speed, time, breaks, misses: relaxed ? 4 : 3, combo, shapes, word: T0.word ?? "pin", type: L?.type ?? null, relaxed };
  }
  const CSS = `.lp-wrap{position:absolute;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;background:rgba(12,10,20,.6);pointer-events:auto;font:13px/1.35 "Rubik",system-ui,sans-serif}
.lp-wrap[hidden]{display:none}
.lp-box{position:relative;background:#f5e9cf;color:#3a2418;border:3px solid #6b4226;border-radius:12px;box-shadow:0 0 0 2px #2a1a10,0 6px 0 #0008;padding:8px 12px 10px;width:min(94%,520px);text-align:center;user-select:none}
.lp-box b{font:700 1.05rem "Pixelify Sans",monospace;color:#5a2f18}.lp-box canvas{position:static !important;inset:auto !important;display:block;margin:6px auto;width:100% !important;height:auto !important;max-width:480px;image-rendering:pixelated;border:2px solid #8a5a34;border-radius:6px;background:#2a1c24;touch-action:none;cursor:pointer}
.lp-msg{min-height:1.4em;font:600 .92rem "Pixelify Sans",monospace;color:#5a2f18}.lp-hint{font-size:.74rem;color:#7a5a40}
.lp-hint kbd{font:.8em "Silkscreen",monospace;background:#fff1a8;color:#231a08;border-radius:3px;padding:0 3px}
.lp-x{position:absolute;top:4px;right:6px;background:none;border:0;color:#6b4226;font-size:1rem;cursor:pointer}
.lp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.lp-wrap[data-style="2d"] .lp-box{background:#f3e4c4;border-color:#5e3a20}`;
  const ACT_KEYS = new Set([" ", "Enter", "e", "E", "ArrowUp", "w", "W"]);
  function el(host) {
    if (LP.el || !root.document) return LP.el;
    if (!document.getElementById("lp-css")) { const s = document.createElement("style"); s.id = "lp-css"; s.textContent = CSS; document.head.appendChild(s); }
    const e = document.createElement("div"); e.className = "lp-wrap"; e.hidden = true;
    e.innerHTML = `<div class="lp-box" role="dialog" aria-label="Pick the lock"><button type="button" class="lp-x" aria-label="Stop">✕</button><b class="lp-t"></b><canvas width="240" height="140"></canvas><div class="lp-msg"></div><div class="lp-hint"></div><div class="lp-sr" role="status" aria-live="assertive"></div></div>`;
    (host ?? document.body).appendChild(e);
    LP.el = e; LP.cv = e.querySelector("canvas"); LP.g = LP.cv.getContext("2d"); LP.g.imageSmoothingEnabled = false; LP.msg = e.querySelector(".lp-msg"); LP.hint = e.querySelector(".lp-hint"); LP.sr = e.querySelector(".lp-sr"); LP.t = e.querySelector(".lp-t");
    e.querySelector(".lp-x").addEventListener("click", (ev) => { ev.stopPropagation(); finish("stop"); });
    e.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation(); const s = LP.st; if (!s || ev.target !== LP.cv) return;
      s.drag = { x: ev.clientX, a: s.dial, k: s.v.x ?? 0 }; s.downAt = performance.now();
      if (s.T.game === "dial") return;
      if (s.T.game === "latch") return;   // (a drag slides the blade; a click flicks: on the way up)
      s.hold = true; act();
    });
    e.addEventListener("pointermove", (ev) => {
      const s = LP.st; if (!s?.drag) return; const r = LP.cv.getBoundingClientRect();
      if (s.T.game === "dial") s.dial = (s.drag.a + ((ev.clientX - s.drag.x) / r.width) * 40 + 400) % 40;
      else if (s.T.game === "latch") s.v.x = clamp(s.drag.k + (ev.clientX - s.drag.x) / r.width * 1.4, 0, 1);
    });
    e.addEventListener("pointerup", () => {
      const s = LP.st; if (!s) return;
      const click = s.drag && performance.now() - s.downAt < 400;
      if (s.T.game === "dial" && click && abs(s.dial - s.drag.a) < 0.3) act();
      else if (s.T.game === "latch" && click && abs((s.v.x ?? 0) - s.drag.k) < 0.02) act();
      else if (s.hold) { s.hold = false; release(); }
      s.drag = null;
    });
    e.addEventListener("wheel", (ev) => { const s = LP.st; if (!s) return; ev.preventDefault(); const d = ev.deltaY > 0 ? 1 : -1; if (s.T.game === "dial") s.dial = (s.dial + d * 0.5 + 40) % 40; else step(d); }, { passive: false });
    // (every key goes to the minigame while it's open, the releases too: the key that closed it never reaches the game)
    addEventListener("keydown", (ev) => {
      const s = LP.st; if (!s || LP.el.hidden) return;
      const k = ev.key;
      if (k === "Escape" || k === "b" || k === "B" || k === "Backspace") { s.up = ev.code; finish("stop"); }
      else if (ACT_KEYS.has(k)) { if (!ev.repeat) { s.hold = true; act(); } }
      else if (k === "ArrowLeft" || k === "a" || k === "A") { s.turn = -1; if (!ev.repeat) step(-1); }
      else if (k === "ArrowRight" || k === "d" || k === "D") { s.turn = 1; if (!ev.repeat) step(1); }
      ev.preventDefault(); ev.stopImmediatePropagation();
    }, true);
    addEventListener("keyup", (ev) => {
      const s = LP.st; if (!s && LP.up !== ev.code) return;
      if (s && (ev.key === "ArrowLeft" || ev.key === "ArrowRight" || /^[aAdD]$/.test(ev.key))) s.turn = 0;
      if (s && ACT_KEYS.has(ev.key) && s.hold) { s.hold = false; release(); }
      if (LP.up === ev.code) LP.up = null;
      if (s || LP.up === null) { ev.preventDefault(); ev.stopImmediatePropagation(); }
    }, true);
    return e;
  }
  const say = (t) => { if (LP.msg) LP.msg.textContent = t; if (LP.sr) LP.sr.textContent = t; };
  const HINTS = {
    pins: (T, o) => "<kbd>Space</kbd> / <kbd>E</kbd> / click / Ⓐ: set the " + T.word + " in the gold · <kbd>Esc</kbd> / Ⓑ: stop" + (o.pickName ? " · with the " + o.pickName.toLowerCase() : ""),
    warded: () => "<kbd>←</kbd> <kbd>→</kbd> / wheel / d-pad / LB RB: turn the bit · <kbd>Space</kbd> / click / Ⓐ: try that shape · <kbd>Esc</kbd> / Ⓑ: stop",
    lever: () => "hold <kbd>Space</kbd> / the mouse / Ⓐ: lift the lever · let go in the gate · too high and it drops · <kbd>Esc</kbd> / Ⓑ: stop",
    padlock: () => "<kbd>Space</kbd> / click / Ⓐ: when the pick's in the gold · quick! · <kbd>Esc</kbd> / Ⓑ: stop",
    dial: () => "<kbd>←</kbd> <kbd>→</kbd> / wheel / drag / stick: turn · <kbd>Space</kbd> / click / Ⓐ: set the number · <kbd>Esc</kbd> / Ⓑ: stop",
    bar: () => "hold <kbd>Space</kbd> / <kbd>→</kbd> / the mouse / Ⓐ: push it round · keep the pressure in the green · <kbd>Esc</kbd> / Ⓑ: stop",
    latch: () => "<kbd>←</kbd> <kbd>→</kbd> / drag / stick: slide the blade · <kbd>Space</kbd> / click / Ⓐ: flick the catch · <kbd>Esc</kbd> / Ⓑ: stop",
  };
  const TITLES = { pins: "Picking the lock", warded: "The warded lock", lever: "The lever lock", padlock: "The padlock", dial: "The dial", bar: "The cell lock", latch: "The window latch" };
  const INTRO = {
    pins: (T) => `${T.pins} ${T.word}${T.pins > 1 ? "s" : ""}. Easy does it…`,
    warded: (T) => `${T.pins} ward${T.pins > 1 ? "s" : ""}. Find the shape that fits.`,
    lever: (T) => `${T.pins} lever${T.pins > 1 ? "s" : ""}. Lift each one into its gate.`,
    padlock: (T) => `${T.pins} pin${T.pins > 1 ? "s" : ""}. Quick hands!`,
    dial: (T) => `Turn the dial until it clicks. ${T.pins} numbers.`,
    bar: (T) => `${T.pins} heavy turns. Steady pressure…`,
    latch: (T) => `${T.pins} catch${T.pins > 1 ? "es" : ""}. Slide the blade along…`,
  };
  function open(o = {}) {
    if (!el(o.host)) return false;
    if (o.host && LP.el.parentNode !== o.host) o.host.appendChild(LP.el);
    const T = tune(o.lock, o.pick, o.skill ?? 0, o.mode ?? "normal"), rnd = o.rng ?? Math.random;
    const pins = Array.from({ length: T.game === "pins" ? T.pins : 0 }, (_, i) => ({ ph: rnd() * PI * 2, sp: T.speed * (0.85 + rnd() * 0.35) * (1 + i * 0.06), set: false, h: 0, line: 0.42 + (rnd() - 0.5) * 0.18 }));
    LP.st = { o, T, pins, at: 0, t: 0, tension: T.time, misses: 0, done: null, doneT: 0, dial: rnd() * 40, turn: 0, hold: false, flash: 0, shake: 0, set: [], last: performance.now(), pad: {}, padArmed: false, clickAt: -1, rnd, v: {} };
    VAR[T.game]?.init?.(LP.st, rnd);
    LP.el.dataset.style = o.style === "2d" ? "2d" : "3d";
    LP.el.dataset.game = T.game;
    { const fixed = !(o.host && o.host !== document.body); LP.el.style.position = fixed ? "fixed" : "absolute"; LP.el.style.zIndex = fixed ? "10000" : "9"; }   // (the editor's Test: over the whole page)
    LP.t.textContent = `${TITLES[T.game]}: ${o.title ?? "a lock"}`;
    LP.hint.innerHTML = HINTS[T.game](T, o);
    say(INTRO[T.game](T));
    LP.el.hidden = false; LP.el.style.display = "flex";
    cancelAnimationFrame(LP.raf); LP.raf = requestAnimationFrame(loop);
    return true;
  }
  const isOpen = () => Boolean(LP.st && LP.el && !LP.el.hidden);
  function close() { if (!LP.el) return; LP.el.hidden = true; LP.el.style.display = "none"; cancelAnimationFrame(LP.raf); LP.st = null; }
  function finish(r) {
    const s = LP.st; if (!s || s.done) return;
    if (r === "fail" && (s.o.rng ?? Math.random)() < s.T.breaks) r = "broke";
    s.done = r; s.doneT = r === "stop" ? 0.01 : 1.1; if (s.up) LP.up = s.up;
    say(r === "open" ? (s.T.game === "latch" ? "Flick! The latch is up!" : s.T.game === "bar" ? "CLUNK! The bolt's back!" : "Click! It's open!") : r === "broke" ? "Snap! The pick broke." : r === "fail" ? (s.T.game === "bar" ? "It's jammed solid. Whoops!" : s.T.game === "latch" ? "The catch slipped back. Whoops!" : "The " + s.T.word + "s dropped. Whoops!") : "");
    const sfx = s.o.game?.audio; if (r === "open") sfx?.sfx?.("latch", { k: 0.6 }); else if (r === "broke") sfx?.sfx?.("clunk", { k: 0.5 });
  }
  const tone = (s, f, dur = 0.03) => s.o.game?.audio?.tone?.({ type: "square", f0: f, f1: f * 0.8, dur, vol: 0.03, lp: 3500 });
  function miss(s, line) {
    s.misses++; s.shake = 1; s.tension -= 1.2; say(line); s.o.game?.audio?.sfx?.("tsk", { k: 0.3 });
    if (s.misses >= s.T.misses) finish("fail");
  }
  function good(s, line) { s.at++; s.flash = 1; tone(s, 1300 + s.at * 120); if (s.at >= s.T.pins) finish("open"); else say(line); }
  function tick(s, dt) {
    if (s.done) { if ((s.doneT -= dt) <= 0) { const r = s.done, cb = s.o.onDone; close(); try { cb?.(r); } catch (e) { console.warn("lockpick:", e); } } return; }
    s.t += dt; s.flash = max(0, s.flash - dt * 2.5); s.shake = max(0, s.shake - dt * 4);
    s.tension -= dt * (VAR[s.T.game].drain?.(s) ?? 1); if (s.tension <= 0) { finish("fail"); return; }
    VAR[s.T.game].tick(s, dt);
  }
  function act() { const s = LP.st; if (!s || s.done) return; VAR[s.T.game].press?.(s); }
  function release() { const s = LP.st; if (!s || s.done) return; VAR[s.T.game].release?.(s); }
  function step(dir) { const s = LP.st; if (!s || s.done) return; VAR[s.T.game].step?.(s, dir); }
  // the controller (polled each frame; a button already down when it opened does nothing until it's let go)
  function pad(s, dt) {
    let gp = null; try { gp = [...(navigator.getGamepads?.() ?? [])].find(Boolean) ?? null; } catch { gp = null; }
    if (!gp) return;
    const b = (i) => Boolean(gp.buttons?.[i]?.pressed), ax = gp.axes?.[0] ?? 0;
    if (!s.padArmed) { if (![0, 1, 2, 4, 5, 14, 15].some(b) && abs(ax) < 0.4) s.padArmed = true; return; }
    const down = b(0) || b(2);
    if (b(1) && !s.pad.b) { s.pad.b = true; finish("stop"); return; }
    s.pad.b = b(1);
    if (down && !s.pad.a) { s.hold = true; act(); }
    else if (!down && s.pad.a && s.hold) { s.hold = false; release(); }
    s.pad.a = down;
    const L = b(14) || b(4) || ax < -0.4, R = b(15) || b(5) || ax > 0.4, t = (L ? -1 : 0) + (R ? 1 : 0);
    if (t && t !== s.padTurn) step(t);
    s.padTurn = t;
    if (s.T.game === "dial") { if (t) s.dial = (s.dial + t * dt * 9 + 40) % 40; }
    else s.padTurnHeld = t;
  }
  function loop(now) {
    const s = LP.st; if (!s) return;
    const dt = min(0.1, (now - s.last) / 1000); s.last = now;
    try { pad(s, dt); tick(s, dt); if (LP.st) draw(s); } catch (e) { console.warn("lockpick:", e); close(); return; }
    if (LP.st) LP.raf = requestAnimationFrame(loop);
  }
  const turnOf = (s) => s.turn || s.padTurnHeld || 0;

  // ---- the variants: init(s, rnd), tick(s, dt), press(s), release(s), step(s, dir), drain(s) → the tension's rate, and
  // what the tests read (s.v)
  const VAR = {
    pins: {
      tick(s, dt) { for (const p of s.pins) if (!p.set) { const h0 = p.h; p.h = 0.5 + 0.48 * sin(s.t * p.sp * PI * 2 + p.ph) * (0.8 + 0.2 * sin(s.t * 3.1 + p.ph)); p.vel = dt > 0 ? (p.h - h0) / dt : 0; } },
      press(s) {
        const p = s.pins[s.at]; if (!p) return;
        if (abs(p.h - p.line) <= s.T.band / 2) { p.set = true; p.h = p.line; good(s, pickOf(["A " + s.T.word + " sets…", "Click…", "One more…", "Steady…"])); }
        else miss(s, pickOf(["Too " + (p.h > p.line ? "high" : "low") + "!", "Whoops, missed it.", "Jiggle…"]));
      },
    },
    // find the right shape: each ward is a notch profile (4 columns, 0–3 deep); the bit shapes offered are the right one
    // and others (one step off each other when it's hard); ← → turns through them, set tries the one in the keyhole
    warded: {
      init(s, rnd) { s.v = { cur: 0, want: 0, cands: [], ward: null }; this.deal(s, rnd); },
      deal(s, rnd = s.rnd) {
        const ward = Array.from({ length: 4 }, () => floor(rnd() * 4)), k = s.T.shapes, near = s.T.d >= 6, out = [ward.join("")], cands = [ward];
        let guard = 0;
        while (cands.length < k && guard++ < 200) {
          const c = near ? ward.slice() : Array.from({ length: 4 }, () => floor(rnd() * 4));
          if (near) { const i = floor(rnd() * 4); c[i] = (c[i] + 1 + floor(rnd() * 3)) % 4; if (s.T.d >= 9 && rnd() < 0.5) { const j = (i + 1 + floor(rnd() * 3)) % 4; c[j] = (c[j] + 1) % 4; } }
          if (!out.includes(c.join(""))) { out.push(c.join("")); cands.push(c); }
        }
        // (shuffled; the one shown first is never the right one)
        for (let i = cands.length - 1; i > 0; i--) { const j = floor(rnd() * (i + 1)); [cands[i], cands[j]] = [cands[j], cands[i]]; }
        let want = cands.findIndex((c) => c.join("") === ward.join(""));
        if (want === 0 && cands.length > 1) { [cands[0], cands[1]] = [cands[1], cands[0]]; want = 1; }
        Object.assign(s.v, { ward, cands, want, cur: 0 });
      },
      tick() {},
      step(s, dir) { const n = s.v.cands.length; s.v.cur = (s.v.cur + dir + n) % n; tone(s, 900 + s.v.cur * 60, 0.02); },
      press(s) {
        if (s.v.cur === s.v.want) { good(s, pickOf(["It turns past the ward…", "That shape fits!", "Click… one more ward."])); if (!s.done) this.deal(s); }
        else miss(s, pickOf(["It catches on the ward.", "Wrong shape…", "Nope, it won't turn."]));
      },
    },
    // tension and lift: hold to lift the lever (the tension drains faster while he holds it), let go with its belly in
    // the gate; past the top it drops back
    lever: {
      init(s, rnd) { s.v = { h: 0, levers: Array.from({ length: s.T.pins }, () => ({ gate: 0.4 + rnd() * 0.35, set: false })), lifted: false }; },
      drain(s) { return s.hold ? 1.6 : 1; },
      tick(s, dt) {
        const v = s.v, L = v.levers[s.at]; if (!L) return;
        if (s.hold && !v.wait) { v.h += s.T.speed * 0.55 * dt; v.lifted = true; if (v.h > 1) { v.h = 0; v.wait = true; miss(s, pickOf(["Too far! It dropped.", "Over the top… it fell back."])); } }
        else v.h = max(0, v.h - dt * 0.35);
        // (a little wobble on the spring, more when it's hard)
        v.wob = sin(s.t * 9) * 0.008 * s.T.d;
      },
      press(s) { s.v.wait = false; },
      release(s) {
        const v = s.v, L = v.levers[s.at]; if (!L || !v.lifted) return; v.lifted = false;
        if (abs(v.h + (v.wob ?? 0) - L.gate) <= s.T.band / 2) { L.set = true; v.h = 0; good(s, pickOf(["The lever's in its gate…", "Clack! Next lever.", "Holding…"])); }
        else if (v.h > 0.08) { miss(s, v.h > L.gate ? "Too high! It slipped." : "Not high enough…"); v.h = 0; }
      },
    },
    // the shackle's quick sweet spot: the pick swings fast across the arc; set it in the little gold
    padlock: {
      init(s, rnd) { s.v = { a: -1, c: (rnd() - 0.5) * 1.4, w: s.T.band * 1.6, ph: rnd() * 6 }; },
      tick(s, dt) { const v = s.v, a0 = v.a; v.a = sin(s.t * s.T.speed * 1.1 * PI + v.ph); v.vel = dt > 0 ? (v.a - a0) / dt : 0; },
      press(s) {
        const v = s.v; (v.log ??= []).push([+v.a.toFixed(3), +v.c.toFixed(3), +v.w.toFixed(3)]);
        if (abs(v.a - v.c) <= v.w / 2) { good(s, pickOf(["Ting! A pin pops.", "Got one!", "Quick, again!"])); v.c = (s.rnd() - 0.5) * 1.4; v.w = max(0.08, v.w * 0.95); v.ph += 1.3; }
        else miss(s, pickOf(["Missed it!", "Too " + (v.a > v.c ? "far" : "soon") + "!", "Whoops…"]));
      },
    },
    dial: {
      tick(s, dt) {
        if (s.turn) s.dial = (s.dial + s.turn * dt * 9 + 40) % 40;
        const want = s.T.combo[s.at], dd = min(abs(s.dial - want), 40 - abs(s.dial - want)), near = dd < 0.5 + s.T.band * 2.4;
        if (near && s.clickAt !== s.at) { s.clickAt = s.at; s.o.game?.audio?.tone?.({ type: "square", f0: 2200, f1: 1800, dur: 0.02, vol: 0.03, lp: 4000 }); say("…click!"); }
        if (!near && s.clickAt === s.at) s.clickAt = -1;
      },
      press(s) {
        const want = s.T.combo[s.at], dd = min(abs(s.dial - want), 40 - abs(s.dial - want));
        if (dd < 0.5 + s.T.band * 2.4) { s.set.push(round(s.dial) % 40); s.at++; s.flash = 1; tone(s, 1500); if (s.at >= s.T.pins) finish("open"); else say(`${s.at} of ${s.T.pins}. Now the next number…`); }
        else miss(s, "Not that one…");
      },
    },
    // the heavy rotary: push (hold set, or →) and the pressure climbs; in the green the cylinder turns; past it, it binds
    bar: {
      init(s, rnd) { s.v = { p: 0, r: 0, c: 0.5 + rnd() * 0.18, w: clamp(s.T.band * 1.25, 0.12, 0.5), jam: 0 }; },
      tick(s, dt) {
        const v = s.v, push = (s.hold || turnOf(s) > 0) && v.jam <= 0;
        v.jam = max(0, v.jam - dt);
        v.p = clamp(v.p + (push ? (0.7 + s.T.d * 0.05) * (s.T.relaxed ? 0.7 : 1) : -1.0) * dt, 0, 1.15);
        const cc = (v.cc = v.c + sin(s.t * 1.7) * 0.03 * (s.T.d / 5));
        if (v.p > cc + v.w / 2) { v.p = 0.12; v.jam = 0.45; miss(s, pickOf(["Too hard! It binds.", "Ugh, it's stuck… ease off!"])); return; }
        if (v.p >= cc - v.w / 2) {
          v.r += dt * 0.9 / (1 + s.T.d * 0.06);
          if ((s.t * 8 | 0) % 2 === 0) tone(s, 120 + v.r * 60, 0.02);
          if (v.r >= 1) { v.r = 0; v.c = 0.45 + s.rnd() * 0.25; good(s, pickOf(["Clunk. A quarter turn…", "It's moving!", "Clunk!"])); }
        }
      },
    },
    // the window latch: slide the blade (← →, a drag, the stick) under the catch and flick it; the sash rattles
    latch: {
      init(s, rnd) { s.v = { x: 0.06, at: 0.45 + rnd() * 0.45, w: clamp(s.T.band * 0.55, 0.05, 0.3) }; },
      tick(s, dt) {
        const v = s.v, t = turnOf(s);
        if (t) v.x = clamp(v.x + t * dt * 0.55 * (s.T.relaxed ? 0.8 : 1), 0, 1);
        v.rattle = sin(s.t * (2 + s.T.d * 0.5)) * 0.012 * s.T.d;
      },
      step(s, dir) { if (s.turn || s.padTurnHeld) return; s.v.x = clamp(s.v.x + dir * 0.03, 0, 1); },
      press(s) {
        const v = s.v;
        if (abs(v.x - (v.at + v.rattle)) <= v.w / 2) { good(s, pickOf(["Flick! One catch up.", "It lifted!", "Next one…"])); v.at = clamp(v.at + (s.rnd() - 0.5) * 0.6, 0.15, 0.95); }
        else miss(s, pickOf(["The blade slipped.", v.x < v.at ? "Further along…" : "Too far!", "Rattle rattle…"]));
      },
    },
  };

  // ---- the pictures (240 × 140 px, whole pixels)
  const PAL3 = { bg: "#2a1c24", plate: ["#ffe08a", "#e0aa4a", "#a8762c", "#6a4a1c"], iron: ["#a6a8b6", "#7e8090", "#5a5c6a", "#3c3d48"], dark: ["#6e6c7c", "#4c4a58", "#34323e", "#211f2a"], wood: ["#e2b47c", "#c08e56", "#966838", "#664422"], gold: "#f2c23a", ink: "#1d1630", pin: ["#f0b888", "#c8804a", "#8a5030"], drv: ["#8a8ea0", "#5a5c6a"], spring: "#c8cad6", meter: "#7ac06a", bad: "#e05a4a", paper: "#f5e9cf", glass: ["#e6f4ff", "#b8d8ec", "#8ab0c8"] };
  function draw(s) {
    const g = LP.g, W = 240, H = 140, flat = LP.el.dataset.style === "2d", P = PAL3, gm = s.T.game;
    const metal = gm === "bar" ? P.dark : s.T.type === "warded" || gm === "padlock" ? P.iron : gm === "latch" ? P.wood : P.plate;
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(round(x), round(y), round(w), round(h)); };
    const sx = s.shake ? round(sin(s.t * 70) * 2 * s.shake) : 0;
    R(0, 0, W, H, P.bg);
    if (!flat) for (let y = 0; y < H; y += 6) R(0, y, W, 1, "#33232c");
    const X0 = 22 + sx, Y0 = 12, PW = 196, PH = 98;
    if (gm !== "latch") {
      R(X0 - 2, Y0 - 2, PW + 4, PH + 4, P.ink); R(X0, Y0, PW, PH, metal[1]);
      if (!flat) { R(X0, Y0, PW, 3, metal[0]); R(X0, Y0 + PH - 4, PW, 4, metal[2]); R(X0 + PW - 3, Y0, 3, PH, metal[2]); }
      for (const [x, y] of [[X0 + 6, Y0 + 6], [X0 + PW - 10, Y0 + 6], [X0 + 6, Y0 + PH - 10], [X0 + PW - 10, Y0 + PH - 10]]) { R(x, y, 4, 4, metal[3]); if (!flat) R(x, y, 2, 2, metal[0]); }
    }
    DRAW[gm](s, g, R, X0, Y0, PW, PH, metal, flat);
    // the tension (a row of stitches that run out)
    const frac = clamp(s.tension / s.T.time, 0, 1), n = 24;
    for (let i = 0; i < n; i++) R(24 + i * 8, 122, 5, 3, i / n < frac ? (frac < 0.25 ? P.bad : P.meter) : "#4a3a44");
    g.fillStyle = "#cbbfae"; g.font = "8px monospace"; g.fillText(gm === "dial" ? `${s.at}/${s.T.pins}` : `${s.at}/${s.T.pins}  misses ${s.misses}/${s.T.misses}`, 24, 136);
    if (s.flash && !flat) { g.globalAlpha = s.flash * 0.35; R(0, 0, W, H, "#fff4dc"); g.globalAlpha = 1; }
    if (s.done === "open") { g.fillStyle = P.gold; g.font = "bold 14px monospace"; g.fillText(gm === "bar" ? "CLUNK!" : gm === "latch" ? "FLICK!" : "CLICK!", 96, 70); }
    if (s.done === "broke") { g.fillStyle = P.bad; g.font = "bold 14px monospace"; g.fillText("SNAP!", 100, 70); }
  }
  const pickCol = (s) => (s.o.pick?.tier >= 3 ? "#c8cad6" : s.o.pick?.tier === 2 ? "#4a4458" : "#a6a8b6");
  const DRAW = {
    pins(s, g, R, X0, Y0, PW, PH, metal, flat) {
      const P = PAL3, n = s.pins.length, gap = min(30, floor((PW - 40) / n)), x00 = X0 + (PW - gap * n) / 2, top = Y0 + 12, bot = Y0 + 70, travel = bot - top - 18;
      for (let i = 0; i < n; i++) {
        const p = s.pins[i], x = x00 + i * gap + 4, w = gap - 10, cur = i === s.at && !s.done;
        R(x - 2, top - 2, w + 4, bot - top + 4, P.ink); R(x, top, w, bot - top, "#1a1220");
        const lineY = bot - 10 - p.line * travel, bandH = max(2, s.T.band * travel);
        R(x, lineY - bandH / 2, w, bandH, p.set ? "#8a6a2a" : cur ? P.gold : "#a8862a");
        const kp = bot - 10 - p.h * travel;
        for (let y = top + 1; y < kp - 12; y += 3) R(x + (y % 6 < 3 ? 1 : w - 3), y, 2, 2, P.spring);
        R(x + 1, kp - 12, w - 2, 7, P.drv[0]); if (!flat) R(x + 1, kp - 6, w - 2, 1, P.drv[1]);
        R(x + 1, kp - 5, w - 2, 8, p.set ? P.pin[1] : P.pin[0]); if (!flat) R(x + w - 3, kp - 5, 2, 8, P.pin[2]);
        if (cur && !flat) { g.globalAlpha = 0.25 + 0.15 * sin(s.t * 8); R(x - 1, top, w + 2, bot - top, "#fff4dc"); g.globalAlpha = 1; }
      }
      const kx = X0 + PW / 2, ky = Y0 + 84;
      R(kx - 4, ky - 6, 8, 8, P.ink); R(kx - 2, ky + 2, 4, 9, P.ink);
      const cx = x00 + min(s.at, n - 1) * gap + gap / 2 - 1, wob = s.done ? 0 : round(sin(s.t * 14) * 0.8);
      g.strokeStyle = pickCol(s); g.lineWidth = 2;
      g.beginPath(); g.moveTo(X0 - 10, ky + 18); g.lineTo(kx, ky); g.lineTo(cx, bot - 4 + wob); g.lineTo(cx, bot - 8 + wob); g.stroke();
      R(kx + 3, ky + 6, 26, 2, "#7e8090"); R(kx + 27, ky + 6, 2, 10, "#7e8090");
    },
    warded(s, g, R, X0, Y0, PW, PH, metal, flat) {
      const P = PAL3, v = s.v, cx = X0 + PW / 2, top = Y0 + 10;
      // the big keyhole: a dark slot with the ward's notches (each column cut 0–3 deep from the bottom)
      const kw = 44, kh = 46, kx = cx - kw / 2;
      R(kx - 2, top - 2, kw + 4, kh + 4, P.ink); R(kx, top, kw, kh, "#140e1a");
      const col = kw / 4;
      for (let i = 0; i < 4; i++) { const d = v.ward?.[i] ?? 0; R(kx + i * col + 1, top + kh - 6 - d * 8, col - 2, d * 8 + 6, flat ? "#3a2c40" : "#2a2034"); if (!flat) R(kx + i * col + 1, top + kh - 6 - d * 8, col - 2, 1, "#4a3c50"); }
      // (the ward plate's iron shown in the hole)
      for (let i = 0; i < 4; i++) { const d = v.ward?.[i] ?? 0; R(kx + i * col + 1, top + 4, col - 2, kh - 10 - d * 8, metal[2]); }
      // the bit in the keyhole: the current shape (raised teeth)
      const cur = v.cands?.[v.cur] ?? [0, 0, 0, 0], wob = s.done ? 0 : round(sin(s.t * 10) * 0.7);
      for (let i = 0; i < 4; i++) { const y = top + kh - 6 - cur[i] * 8 + wob; R(kx + i * col + 2, y - 1, col - 4, cur[i] * 8 + 6, P.ink); R(kx + i * col + 3, y, col - 6, cur[i] * 8 + 4, flat ? "#c8cad6" : "#e8eaf2"); if (!flat) R(kx + i * col + col - 5, y, 2, cur[i] * 8 + 4, "#9a9caa"); }
      // the shapes on offer, the current one gold-framed
      const n = v.cands?.length ?? 0, bw = 18, gap = 4, bx0 = cx - (n * (bw + gap) - gap) / 2, by = Y0 + 66;
      for (let k = 0; k < n; k++) {
        const c = v.cands[k], x = bx0 + k * (bw + gap), on = k === v.cur;
        R(x - 1, by - 1, bw + 2, 22, on ? P.gold : P.ink); R(x, by, bw, 20, "#2a2034");
        for (let i = 0; i < 4; i++) R(x + 1 + i * 4, by + 18 - c[i] * 4 - 2, 3, c[i] * 4 + 2, on ? "#e0e2ea" : "#8a8c9a");
      }
      g.fillStyle = "#3a2418"; g.font = "8px monospace"; g.fillText("shape " + (v.cur + 1) + "/" + n, X0 + 8, Y0 + PH - 6);
    },
    lever(s, g, R, X0, Y0, PW, PH, metal, flat) {
      const P = PAL3, v = s.v, n = v.levers.length, gap = min(34, floor((PW - 30) / n)), x00 = X0 + (PW - gap * n) / 2, top = Y0 + 10, bot = Y0 + 76, travel = bot - top - 14;
      for (let i = 0; i < n; i++) {
        const L = v.levers[i], x = x00 + i * gap + 3, w = gap - 6, cur = i === s.at && !s.done;
        R(x - 2, top - 2, w + 4, bot - top + 4, P.ink); R(x, top, w, bot - top, "#1a1220");
        // the gate: a gold slot at its height
        const gy = bot - 6 - L.gate * travel, bh = max(3, s.T.band * travel);
        R(x, gy - bh / 2, w, bh, L.set ? "#8a6a2a" : cur ? P.gold : "#a8862a");
        // the lever: a brass plate with a belly notch, lifted by h
        const h = L.set ? L.gate : cur ? v.h + (v.wob ?? 0) : 0, ly = bot - 6 - h * travel;
        R(x + 1, ly - 3, w - 2, 6, L.set ? P.plate[2] : P.plate[1]); if (!flat) R(x + 1, ly - 3, w - 2, 1, P.plate[0]);
        R(x + w / 2 - 2, ly - 1, 4, 2, P.ink);
        // the spring above it
        for (let y = top + 1; y < ly - 4; y += 3) R(x + (y % 6 < 3 ? 2 : w - 4), y, 2, 2, P.spring);
        if (cur && !flat) { g.globalAlpha = 0.2 + 0.12 * sin(s.t * 8); R(x - 1, top, w + 2, bot - top, "#fff4dc"); g.globalAlpha = 1; }
      }
      // the pick lifting from below, the wrench
      const at = min(s.at, n - 1), cx = x00 + at * gap + gap / 2, lift = v.levers[at] && !s.done ? v.h : 0;
      g.strokeStyle = pickCol(s); g.lineWidth = 2; g.beginPath(); g.moveTo(X0 - 10, Y0 + PH + 6); g.lineTo(cx, bot + 6); g.lineTo(cx, bot - 4 - lift * travel); g.stroke();
      R(X0 + PW / 2 + 20, Y0 + 84, 30, 2, "#7e8090");
      if (s.hold && !flat) { g.fillStyle = "#3a2418"; g.font = "8px monospace"; g.fillText("lifting…", X0 + 8, Y0 + PH - 6); }
    },
    padlock(s, g, R, X0, Y0, PW, PH, metal, flat) {
      const P = PAL3, v = s.v, cx = X0 + PW / 2, cy = Y0 + 62;
      // the shackle and the body
      g.strokeStyle = P.ink; g.lineWidth = 9; g.beginPath(); g.arc(cx, cy - 28, 22, PI, 0); g.stroke();
      g.strokeStyle = flat ? P.iron[1] : P.iron[0]; g.lineWidth = 5; g.beginPath(); g.arc(cx, cy - 28, 22, PI, 0); g.stroke();
      R(cx - 32, cy - 30, 64, 44, P.ink); R(cx - 30, cy - 28, 60, 40, P.iron[1]); if (!flat) { R(cx - 30, cy - 28, 60, 3, P.iron[0]); R(cx - 30, cy + 9, 60, 3, P.iron[2]); }
      R(cx - 3, cy - 10, 6, 6, P.ink); R(cx - 1, cy - 4, 2, 8, P.ink);
      // the arc gauge: the sweet spot (gold) and the pick's swing (a needle)
      const A = (u) => -PI / 2 + u * 1.1, rr = 48;
      g.lineWidth = 4; g.strokeStyle = "#3a2c40"; g.beginPath(); g.arc(cx, cy - 4, rr, A(-1), A(1)); g.stroke();
      g.strokeStyle = P.gold; g.beginPath(); g.arc(cx, cy - 4, rr, A(v.c - v.w / 2), A(v.c + v.w / 2)); g.stroke();
      const a = A(v.a); g.strokeStyle = pickCol(s); g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy - 4); g.lineTo(cx + cos(a) * (rr + 4), cy - 4 + sin(a) * (rr + 4)); g.stroke();
      R(cx + cos(a) * (rr + 4) - 1, cy - 4 + sin(a) * (rr + 4) - 1, 3, 3, "#ffffff");
    },
    dial(s, g, R, X0, Y0, PW, PH, metal, flat) {
      const P = PAL3, cx = X0 + PW / 2, cy = Y0 + PH / 2 + 2, r = 38;
      g.fillStyle = P.ink; g.beginPath(); g.arc(cx, cy, r + 3, 0, PI * 2); g.fill();
      g.fillStyle = flat ? "#c8cad6" : "#d8dae4"; g.beginPath(); g.arc(cx, cy, r, 0, PI * 2); g.fill();
      if (!flat) { g.fillStyle = "#9a9caa"; g.beginPath(); g.arc(cx + 2, cy + 2, r - 8, 0, PI * 2); g.fill(); }
      g.fillStyle = "#b4b6c4"; g.beginPath(); g.arc(cx, cy, r - 9, 0, PI * 2); g.fill();
      for (let i = 0; i < 40; i++) {
        const a = ((i - s.dial) / 40) * PI * 2 - PI / 2, long = i % 5 === 0;
        const x0 = cx + cos(a) * (r - (long ? 7 : 4)), y0 = cy + sin(a) * (r - (long ? 7 : 4));
        R(x0 - 1, y0 - 1, 2, 2, P.ink);
        if (i % 10 === 0) { g.fillStyle = P.ink; g.font = "7px monospace"; g.fillText(String(i), cx + cos(a) * (r - 15) - 4, cy + sin(a) * (r - 15) + 3); }
      }
      R(cx - 1, cy - r - 8, 3, 7, P.gold);
      g.fillStyle = "#5a5c6a"; g.beginPath(); g.arc(cx, cy, 8, 0, PI * 2); g.fill();
      g.fillStyle = "#3a2418"; g.font = "9px monospace";
      g.fillText(s.set.map((v) => String(v).padStart(2, "0")).join(" - ") + (s.at < s.T.pins ? (s.set.length ? " - " : "") + "??" : ""), X0 + 8, Y0 + PH - 8);
      if (s.clickAt === s.at && !s.done) { g.fillStyle = "#7a2418"; g.font = "bold 9px monospace"; g.fillText("click!", cx + r + 6, cy - r + 12); }
    },
    bar(s, g, R, X0, Y0, PW, PH, metal, flat) {
      const P = PAL3, v = s.v, cx = X0 + 78, cy = Y0 + PH / 2, r = 34, ang = ((s.at + v.r) * PI) / 2;
      // the heavy cylinder (dark iron, rivets), the big key across it turning
      g.fillStyle = P.ink; g.beginPath(); g.arc(cx, cy, r + 3, 0, PI * 2); g.fill();
      g.fillStyle = flat ? P.dark[1] : P.dark[0]; g.beginPath(); g.arc(cx, cy, r, 0, PI * 2); g.fill();
      if (!flat) { g.fillStyle = P.dark[2]; g.beginPath(); g.arc(cx + 3, cy + 3, r - 6, 0, PI * 2); g.fill(); g.fillStyle = P.dark[1]; g.beginPath(); g.arc(cx, cy, r - 8, 0, PI * 2); g.fill(); }
      for (let i = 0; i < 8; i++) { const a = i * PI / 4; R(cx + cos(a) * (r - 4) - 1, cy + sin(a) * (r - 4) - 1, 3, 3, P.iron[0]); }
      g.save(); g.translate(cx, cy); g.rotate(ang);
      g.fillStyle = P.ink; g.fillRect(-r + 6, -5, (r - 6) * 2, 10); g.fillStyle = P.iron[1]; g.fillRect(-r + 7, -4, (r - 7) * 2, 8); if (!flat) { g.fillStyle = P.iron[0]; g.fillRect(-r + 7, -4, (r - 7) * 2, 2); }
      g.fillStyle = P.ink; g.fillRect(-3, -3, 6, 6); g.restore();
      // the quarter marks done
      for (let i = 0; i < s.T.pins; i++) R(X0 + 14 + i * 9, Y0 + 8, 6, 6, i < s.at ? P.gold : "#4a3a44");
      // the pressure gauge: the green band, the needle
      const gx = X0 + PW - 40, gy0 = Y0 + 12, gh = PH - 24, cc = v.c + sin(s.t * 1.7) * 0.03 * (s.T.d / 5);
      R(gx - 2, gy0 - 2, 16, gh + 4, P.ink); R(gx, gy0, 12, gh, "#2a2034");
      R(gx, gy0 + gh * (1 - (cc + v.w / 2) / 1.15), 12, gh * v.w / 1.15, P.meter);
      R(gx, gy0, 12, gh * (1 - (cc + v.w / 2) / 1.15), "#5a2a34");
      const ny = gy0 + gh * (1 - v.p / 1.15); R(gx - 4, ny - 1, 20, 3, v.jam > 0 ? P.bad : "#ffffff");
      g.fillStyle = "#cbbfae"; g.font = "8px monospace"; g.fillText(v.jam > 0 ? "binds!" : "push", gx - 6, gy0 + gh + 12 > Y0 + PH ? Y0 + PH - 2 : gy0 + gh + 10);
    },
    latch(s, g, R, X0, Y0, PW, PH, metal, flat) {
      const P = PAL3, v = s.v, W0 = X0, ww = PW, my = Y0 + 50;
      // two sashes meeting: the glass above and below, the meeting rail, the brass catch on it
      R(W0 - 2, Y0 - 2, ww + 4, PH + 4, P.ink);
      for (const [y, h] of [[Y0, 42], [my + 8, PH - 58]]) { R(W0, y, ww, h, P.glass[1]); if (!flat) { R(W0, y, ww, 2, P.glass[0]); for (let i = 0; i < 4; i++) R(W0 + 20 + i * 44, y + 6, 2, h - 12, P.glass[0]); } }
      R(W0, my - 8, ww, 8, P.wood[1]); R(W0, my, ww, 8, P.wood[2]); if (!flat) { R(W0, my - 8, ww, 1, P.wood[0]); R(W0, my + 7, ww, 1, P.wood[3]); }
      R(W0, my - 1, ww, 2, P.ink);   // (the gap the blade slides along)
      const lx = W0 + ww * (v.at + (v.rattle ?? 0)), lw = max(4, ww * v.w);
      R(lx - lw / 2, my - 4, lw, 3, P.gold);
      R(lx - 6, my - 14, 12, 7, P.ink); R(lx - 5, my - 13, 10, 5, P.plate[1]); if (!flat) R(lx - 5, my - 13, 10, 1, P.plate[0]);
      R(lx - 2, my - 8, 4, 6, P.plate[2]);
      // the blade, slid in from the left
      const bx = W0 + ww * v.x;
      R(W0 - 14, my - 1, bx - W0 + 14, 2, "#e8eaf2"); R(bx - 2, my - 2, 3, 4, "#ffffff");
      R(W0 - 20, my - 3, 8, 6, "#6a4a1c");
    },
  };

  V.Locks = { PRESETS, TYPES, GAMES, NOISE, difficulty, setDifficulty, presetOf, normalize, lockableOf, statesOf, stateOf, tagAll };
  V.Lockpick = { open, close, isOpen, tune, TYPES, GAMES, act: () => act(), release: () => release(), step: (d) => step(d),
    state: () => (LP.st ? { at: LP.st.at, pins: LP.st.T.pins, tension: LP.st.tension, misses: LP.st.misses, done: LP.st.done, dial: LP.st.dial, T: LP.st.T, game: LP.st.T.game, hold: LP.st.hold, v: LP.st.v, h: LP.st.pins.map((p) => p.h), vel: LP.st.pins.map((p) => p.vel ?? 0), line: LP.st.pins.map((p) => p.line), t: LP.st.t, pp: LP.st.pins.map((p) => [p.sp, p.ph]) } : null) };
  // (the lockable flags on every piece, once the libraries are in)
  if (root.document) { const go = () => { try { tagAll(); } catch (e) { console.warn("locks: tagAll", e); } }; if (document.readyState === "complete") setTimeout(go, 0); else addEventListener("load", go, { once: true }); }
})(typeof window !== "undefined" ? window : globalThis);
