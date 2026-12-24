// Pip's Homestead: SAVES v2 (creator PLAN §37, phase C61). ONE save model over the game's ~45 localStorage keys: the
// save envelope ("pip-save"), its save parts (one per system, each with its own version and migrate chain), three slots,
// the autosave and the safety copies, atomic writes, export / import of a save file (.pipsave) and the newer-save
// refusal. Every system keeps reading and writing its own key exactly as before (that's the LIVE game); a save is a
// snapshot of those keys, grouped into parts; loading one writes them back and starts the game again from them.
//
//   THE ENVELOPE (format "pip-save", v 1):
//     { format, v, game, data, slot, name, created, saved, played, where: { zone, building, floor, x, y }, summary,
//       thumb (a small JPEG data URL), parts: { <part>: { v, keys: { "<localStorage key>": "<its raw text>" } } } }
//     The keys are kept as their raw text, so a save written back is byte for byte what the game wrote.
//   THE PARTS (PARTS below): settings · pockets · skills · story · world · buildings · other. A key belongs to the first
//     part whose pattern matches it; "other" catches any pip-village-* key nobody listed yet, so nothing is ever left out.
//     Test play's copies (":test") and the developer switches are never part of a save. The settings part goes back
//     only where this browser has no setting of its own (a load never changes your look or volume).
//   A SAVE FROM BEFORE C61 is just the keys: the adapter groups them into parts (v 1 each); a captured file of them is
//     format "pip-save-keys" ({ format, v: 1, captured, keys }). The first time this build runs, the keys as they are
//     become the "Before the update" copy, so the old save is always kept once as it was.
//   COMPATIBILITY (§37.4): ENV_MIGRATE (the envelope) and each part's migrate chain run on load, oldest first; removed
//     content resolves through ALIASES (an item kind → its replacement, or coins with a line). A save from a NEWER
//     build (the envelope or any part) is refused kindly and never overwritten.
//   WHERE (storage): "pip-save:<slot>" in localStorage, written atomically (to "pip-save:tmp", read back, then the slot:
//     one setItem, so a tab killed mid-write leaves the last good save). When a save outgrows localStorage it goes to
//     IndexedDB ("pip-saves"), with a small stub in localStorage that points at it.
//   SLOTS: "1" "2" "3" (yours) · "auto" (the autosave) · "update" (before the update) · "undo" (before the last load) ·
//     "newgame" (before a new game: "Reset the game", newGame below) · "episode" (the start of the
//     episode, taken as it begins) · "restart" (before "Restart this episode") · "import" (the last save file brought in) · "deleted" (the
//     last slot you deleted, kept once: deleting never loses a save on the first press).
//   NAMES (D-C61-1): a slot of yours can have a name (up to 30 letters; "" goes back to "Slot 1"); saving over the
//     slot keeps it. Delete asks twice, like Load, and copies the slot to "deleted" first.
//   WHEN (§37.3): on waking up after sleeping, on going in or out of a building, after a scene ends and every 4 minutes,
//     NEVER mid-scene, mid-QTE, mid-moment, mid-replay or mid-walk; a small quill shows while it saves.
//
//   Village.Save = { FORMAT, V, GAME, PARTS, SLOTS, ALIASES, install(game, { canvas, stage }) → S, partOf(key),
//     capture(store?) → parts, envelope(slot, o), adapt(keysDoc) → env, migrate(env) → { env, steps, notes, newer, why },
//     check(env) → { ok, newer, why }, read(slot) → info (sync), list() → [info], label(slot), store (the adapter) }
//   S (the installed one, game.saves) = { saveTo(slot, o) → Promise<{ ok, why }>, load(slot) → Promise<{ ok, why }>,
//     exportFile(slot), exportText(slot) → Promise<string>, importText(text) → { ok, why, info }, importFile(file),
//     rename(slot, name) → Promise<{ ok, why, name }>, remove(slot) → Promise<{ ok, why }>,
//     newGame({ clearSaves, clearSettings, before, reload }) → Promise<{ ok, why }> ("Reset the game"; fresh after it),
//     episode() → { id, n, name, beats, active } | null, restartPlan() → Promise<plan>, restartEpisode({ before, reload })
//     → Promise<{ ok, why, plan }> ("Restart this episode"; restarted after it), snapEpisode(e) (as an episode begins),
//     busy() → why | null, list(), autosave(why), onChange(fn), hooks: { beforeReload: [async fn] }, last }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const FORMAT = "pip-save", KEYS_FORMAT = "pip-save-keys", REF_FORMAT = "pip-save-ref", ENV_V = 1;
  const GAME = "0.4.0";   // (the game's version: bump it with a release; a change makes the "Before the update" copy)
  const P = "pip-save:", EXT = ".pipsave", AUTO_MS = 4 * 60e3, EDGE_MS = 20e3;
  const SLOTS = ["1", "2", "3"];
  const LABEL = { 1: "Slot 1", 2: "Slot 2", 3: "Slot 3", auto: "Autosave", update: "Before the update", undo: "Before the last load", newgame: "Before the new game", episode: "The start of this episode", restart: "Before the episode restart", import: "Imported save file", deleted: "The last deleted save", test: "Test save" };
  const TEXT = {
    newer: "This save is from a newer Pip. Update the game to play it.",
    damaged: "This save is damaged and can't be read.",
    empty: "Empty",
    busy: (w) => `Pip can save once ${w} is over.`,
    replay: "Not during a replay: replays never touch your game.",
    full: "There isn't room to keep this save in this browser.",
    loadArm: "Press Load again to load it. Your game as it is now is kept as “Before the last load”.",
    saveArm: "Press again to save over it.",
    delArm: "Press Delete again to delete it. A copy is kept as “The last deleted save”, under Autosave and safety copies.",
    // ("Reset the game": the menus' words, the same on the test page and in Dayspring)
    reset: {
      title: "Reset the game", button: "Reset the game…", go: "Yes, start a new game", cancel: "Keep playing",
      about: "Start Pip's story again from the very beginning.",
      lost: "Everything from this game goes: what's in Pip's pockets, his clothes and crafts, the treasure he's found, the story so far, and the house just as he left it.",
      kept: "Your game as it is now is kept first, as “Before the new game” under Autosave and safety copies, so you can always come back to it.",
      stay: "Your save slots and your settings stay, unless you tick them below.",
      saves: "Also clear my save slots (1, 2, 3 and the autosave)", settings: "Also reset my settings (the look, the sounds, where Pip lives)",
      arm: "Sure? Press “Yes, start a new game” to begin again, or “Keep playing” to go back.",
      busy: "Starting a new game…", noCopy: "Couldn't keep a copy of your game first, so nothing was reset. ",
    },
    // ("Restart this episode", the main option: the same menus)
    restart: {
      title: "Restart this episode", button: "Restart this episode…", go: "Yes, restart the episode", cancel: "Keep playing",
      about: (name) => `Go back to the start of ${name}: the story, the farm and Pip's pockets just as they were when it began.`,
      lost: "What Pip has done since the episode began goes.",
      kept: "Your game as it is now is kept first, as “Before the episode restart” under Autosave and safety copies, so you can always come back to it.",
      stay: "Your save slots and your settings stay.",
      near: (when) => `There's no copy from the very start of this episode, so Pip goes back to the nearest safe point instead: ${when}.`,
      none: "There's no episode to restart yet.", nothing: "There's no safe point from this episode to go back to yet. Your save slots are under Saves.",
      arm: "Sure? Press “Yes, restart the episode”, or “Keep playing” to go back.", busy: "Going back to the start of the episode…",
      noCopy: "Couldn't keep a copy of your game first, so nothing changed. ",
    },
    nameMax: 30,
    moved: "A save file moves your game between Dayspring, the creator's test page and another computer.",
  };

  // ---- the parts: which keys each system's part holds (the first match wins), its version and its migrate chain
  const vk = (...names) => new RegExp(`^pip-village-(${names.join("|")})$`);
  const PARTS = {
    settings: { v: 2, about: "the player's settings: the look, the sounds, where Pip lives", match: [vk("style", "volume", "muted", "music", "settings", "location"), /^pip-(muted|silhouettes|see-objects)$/],
      migrate: [{ from: 1, to: 2, about: "the old \"Behind a tree\" setting becomes the peek window once (its old default, outline)", run(p) {
        const k = "pip-village-settings", raw = p.keys[k]; if (raw == null) return p;
        let s; try { s = JSON.parse(raw); } catch { return p; }
        if (s && typeof s === "object" && s.seeV !== 1) { if (s.treeView == null || s.treeView === "outline") s.treeView = "peek"; s.seeV = 1; p.keys[k] = JSON.stringify(s); }
        return p;
      } }] },
    pockets: { v: 1, about: "what Pip has: his pockets, the hotbar, clothes, arms, the mannequin, his chest, Mom's basket", match: [vk("pockets", "hot", "owned", "crafted", "wear", "outfit", "arms", "sword", "mannequin", "storage", "basket")], migrate: [] },
    skills: { v: 1, about: "what Pip can do: his moves, levels, knitting and tailoring, lock-picking", match: [vk("abilities", "progress", "knit", "knit-found", "tailor"), /^pip-(lockpicking|lock-caught)$/], migrate: [] },
    story: { v: 1, about: "the story: the letter and the storm, episodes, scenes seen, quests, talks, gifts, treasure, tips", match: [vk("story", "episode", "after", "scenes", "quests", "talk", "met", "gifts", "treasure", "tips", "cellar", "gates", "falsewalls")], migrate: [] },
    world: { v: 1, about: "the world: the time, sleeping, where Pip is, the house's things, the cast", match: [vk("time", "sleep", "house", "house-items", "cast", "played")], migrate: [] },
    buildings: { v: 1, about: "every building's own: flags, unlocked doors, picked and broken things, mechanisms, moved crates", match: [/^pip-building-[a-z][a-z-]*(:[^:]+)?$/], migrate: [] },
    other: { v: 1, about: "any other part of Pip's game this list doesn't name yet (kept, so nothing is lost)", match: [/^pip-village-[\w-]+$/], migrate: [] },
  };
  const NEVER = /:test$/;
  function partOf(k) {
    if (typeof k !== "string" || NEVER.test(k) || k.startsWith(P)) return null;
    for (const [name, p] of Object.entries(PARTS)) if (p.match.some((re) => re.test(k))) return name;
    return null;
  }
  // the envelope's own chain (v → v + 1); none yet
  const ENV_MIGRATE = [];
  // removed content (§37.4, the map editor's §5.12): { item: { oldKind: { to: "newKind" } | { coins: n, line: "…" } } }
  const ALIASES = { item: {} };

  // ---- the storage adapter (localStorage; IndexedDB when a save outgrows it)
  const store = {
    ls() { try { return root.localStorage ?? null; } catch { return null; } },
    get(k) { try { return this.ls()?.getItem(k) ?? null; } catch { return null; } },
    set(k, v) { const s = this.ls(); if (!s) throw new Error("no storage"); s.setItem(k, v); },
    del(k) { try { this.ls()?.removeItem(k); } catch { /* */ } },
    keys() { try { const s = this.ls(); if (!s) return []; const out = []; for (let i = 0; i < s.length; i++) out.push(s.key(i)); return out; } catch { return []; } },
  };
  const idb = {
    open() { return new Promise((ok, no) => { const r = root.indexedDB?.open("pip-saves", 1); if (!r) return no(new Error("no IndexedDB")); r.onupgradeneeded = () => r.result.createObjectStore("env"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); },
    async put(k, v) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction("env", "readwrite"); t.objectStore("env").put(v, k); t.oncomplete = () => ok(true); t.onerror = () => no(t.error); }); },
    async get(k) { const db = await this.open(); return new Promise((ok, no) => { const r = db.transaction("env").objectStore("env").get(k); r.onsuccess = () => ok(r.result ?? null); r.onerror = () => no(r.error); }); },
    async del(k) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction("env", "readwrite"); t.objectStore("env").delete(k); t.oncomplete = () => ok(true); t.onerror = () => no(t.error); }); },
  };

  // ---- capture, adapt, migrate
  const parse = (s) => { try { return JSON.parse(s); } catch { return undefined; } };
  function capture(st = store) {
    const parts = {};
    for (const k of st.keys()) { const p = partOf(k); if (!p) continue; const raw = st.get(k); if (raw == null) continue; (parts[p] ??= { v: PARTS[p].v, keys: {} }).keys[k] = raw; }
    return parts;
  }
  const hasProgress = (parts) => Object.entries(parts ?? {}).some(([n, p]) => n !== "settings" && Object.keys(p?.keys ?? {}).length);
  // a "pip-save-keys" capture (a save from before C61) → an envelope: every part at v 1 (today's shapes before C61)
  function adapt(doc) {
    const parts = {};
    for (const [k, raw] of Object.entries(doc?.keys ?? {})) { const p = partOf(k); if (!p || raw == null) continue; (parts[p] ??= { v: 1, keys: {} }).keys[k] = typeof raw === "string" ? raw : JSON.stringify(raw); }
    return { format: FORMAT, v: ENV_V, game: doc?.game ?? "before C61", data: null, slot: null, name: doc?.name ?? null, created: doc?.captured ?? null, saved: doc?.captured ?? null, played: 0, where: whereOf(parts), summary: summaryOf(parts), thumb: null, parts, adapted: true };
  }
  function check(env) {
    if (!env || typeof env !== "object") return { ok: false, why: TEXT.damaged };
    if (env.format === KEYS_FORMAT) return env.v > 1 ? { ok: false, newer: true, why: TEXT.newer } : { ok: true };
    if (env.format !== FORMAT || !Number.isInteger(env.v) || typeof env.parts !== "object" || !env.parts) return { ok: false, why: TEXT.damaged };
    if (env.v > ENV_V) return { ok: false, newer: true, why: TEXT.newer };
    for (const [n, p] of Object.entries(env.parts)) if (PARTS[n] && Number(p?.v) > PARTS[n].v) return { ok: false, newer: true, why: TEXT.newer, part: n };
    return { ok: true };
  }
  // migrate (a copy): the envelope's chain, each part's chain, then the aliases. Pure.
  function migrate(env0) {
    const c = check(env0); if (!c.ok) return { env: null, steps: [], notes: [], newer: Boolean(c.newer), why: c.why };
    let env = JSON.parse(JSON.stringify(env0)); const steps = [], notes = [];
    if (env.format === KEYS_FORMAT) { env = adapt(env); steps.push("a save from before C61: its keys grouped into parts"); }
    for (const s of ENV_MIGRATE) if (env.v === s.from) { env = s.run(env); env.v = s.to; steps.push(`envelope v${s.from} → v${s.to}: ${s.about}`); }
    for (const [n, p] of Object.entries(env.parts)) {
      const def = PARTS[n]; if (!def || !p) continue;
      p.v = Number(p.v) || 1; p.keys ??= {};
      for (const s of def.migrate) if (p.v === s.from) { env.parts[n] = s.run(p) ?? p; env.parts[n].v = s.to; steps.push(`${n} v${s.from} → v${s.to}: ${s.about}`); }
    }
    const a = aliasItems(env); notes.push(...a);
    return { env, steps, notes, newer: false, why: null };
  }
  function aliasItems(env) {
    const notes = [], A = ALIASES.item ?? {}; if (!Object.keys(A).length) return notes;
    const fix = (q) => {
      const kind = q?.kind ?? q?.k, al = kind != null ? A[kind] : null; if (!al) return q;
      if (al.to) { notes.push(`${kind} → ${al.to}`); return { ...q, ...(q.kind != null ? { kind: al.to } : { k: al.to }) }; }
      const coin = al.coinKind ?? "coin";
      notes.push(al.line ?? `${kind} → ${al.coins ?? 0} coins`);
      return al.coins ? { ...q, ...(q.kind != null ? { kind: coin } : { k: coin }), n: (al.coins | 0) * (q.n ?? 1) } : null;
    };
    const pk = env.parts.pockets?.keys; if (!pk) return notes;
    const slots = parse(pk["pip-village-pockets"]); if (Array.isArray(slots)) pk["pip-village-pockets"] = JSON.stringify(slots.map((q) => (q ? fix(q) : q)));
    const ch = parse(pk["pip-village-storage"]); if (ch?.c) { for (const id of Object.keys(ch.c)) if (Array.isArray(ch.c[id])) ch.c[id] = ch.c[id].map((q) => (q ? fix(q) : q)); pk["pip-village-storage"] = JSON.stringify(ch); }
    return notes;
  }

  // ---- what the save says about itself (for the slot list)
  function whereOf(parts, game) {
    const h = parse(parts?.world?.keys?.["pip-village-house"] ?? "null") ?? null, pc = game?.pc;
    const inside = pc ? Boolean(pc.inside) : Boolean(h?.inside);
    return { zone: "farm", building: inside ? (game?.house?.id ?? h?.building ?? "cottage") : null, floor: inside ? (h?.floor ?? null) : null, x: Math.round(pc?.x ?? h?.x ?? 0), y: Math.round(pc?.y ?? h?.y ?? 0) };
  }
  function summaryOf(parts) {
    const k = (p, key) => parse(parts?.[p]?.keys?.[key] ?? "null");
    const pockets = k("pockets", "pip-village-pockets"), ep = k("story", "pip-village-episode"), st = k("story", "pip-village-story"), tr = k("story", "pip-village-treasure");
    const items = Array.isArray(pockets) ? pockets.reduce((n, q) => n + (q ? (q.n ?? 1) : 0), 0) : 0;
    const dug = tr?.dug ? Object.keys(tr.dug).length : 0;
    const story = ep?.done?.length ? `${ep.done.length} episode${ep.done.length > 1 ? "s" : ""} done` : st?.morning || st?.stormDone ? "after the storm" : st?.letterRead ? "the letter read" : dug ? `${dug} treasure${dug > 1 ? "s" : ""} found` : "the start";
    return { items, story, episode: ep?.id ?? null };
  }
  const label = (slot) => LABEL[slot] ?? `Slot ${slot}`;
  // the words for one slot, the same in every menu (index.html's Saves card, Dayspring's menu): { title, line, when, badge }
  function describe(r) {
    // (a name stands in for "Slot 1" in your own slots; the slot then leads the line. A safety copy keeps its own title
    // and shows the name it had in the line, so "The last deleted save" always says what it is)
    const named = Boolean(r.name), mine = SLOTS.includes(r.slot), base = r.label ?? label(r.slot), title = named && mine ? r.name : base;
    if (r.state === "empty") return { title, line: TEXT.empty, when: "", badge: null };
    if (r.state === "newer") return { title, line: TEXT.newer, when: r.game ? `Made by Pip ${r.game}` : "", badge: "Newer" };
    if (r.state === "damaged") return { title, line: TEXT.damaged, when: "", badge: "Damaged" };
    const m = Math.round((r.played ?? 0) / 60), pl = m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min played` : m ? `${m} min played` : "just started";
    let when = ""; try { when = r.saved ? new Date(r.saved).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""; } catch { /* */ }
    return { title, line: [named ? (mine ? base : `“${r.name}”`) : null, r.summary?.story, r.where?.building ? "indoors" : "on the farm", pl].filter(Boolean).join(" · "), when: when ? `Saved ${when}${r.old ? " (an older save)" : ""}` : r.old ? "An older save" : "", badge: r.old ? "Older" : null };
  }
  // one slot as the list shows it: { slot, label, state: "empty" | "ok" | "newer" | "damaged", saved, played, where, summary, thumb, why }
  function read(slot) {
    const raw = store.get(P + slot), base = { slot, label: label(slot) };
    if (raw == null) return { ...base, state: "empty" };
    const env = parse(raw);
    if (env?.format === REF_FORMAT) return { ...base, state: "ok", idb: true, name: env.name ?? null, saved: env.saved, played: env.played, where: env.where, summary: env.summary, thumb: null, game: env.game };
    const c = check(env);
    if (!c.ok) return { ...base, state: c.newer ? "newer" : "damaged", why: c.why, saved: env?.saved ?? env?.captured ?? null, game: env?.game ?? null };
    const e = env.format === KEYS_FORMAT ? adapt(env) : env;
    return { ...base, state: "ok", name: typeof e.name === "string" && e.name ? e.name : null, saved: e.saved, played: e.played ?? 0, where: e.where, summary: e.summary ?? summaryOf(e.parts), thumb: e.thumb ?? null, game: e.game, old: env.format === KEYS_FORMAT };
  }
  async function readEnv(slot) {
    const env = parse(store.get(P + slot) ?? "null");
    if (env?.format === REF_FORMAT) { try { return parse(await idb.get(slot)) ?? null; } catch { return null; } }
    return env ?? null;
  }
  const list = (extra = true) => [...SLOTS, ...(extra ? ["auto", "episode", "restart", "update", "undo", "newgame", "import", "deleted"] : [])].map(read).filter((r) => SLOTS.includes(r.slot) || r.state !== "empty");

  // the atomic write: the spare key, read back, then the slot in one setItem; IndexedDB when it doesn't fit
  async function writeEnv(slot, env, o = {}) {
    const cur = parse(store.get(P + slot) ?? "null");
    if (cur && !o.over && check(cur).newer) return { ok: false, why: "That slot holds a save from a newer Pip: it's kept as it is." };
    let s = JSON.stringify(env);
    const put = (text) => { store.set(P + "tmp", text); if (store.get(P + "tmp") !== text) throw new Error("read back"); store.set(P + slot, text); store.del(P + "tmp"); };
    try { put(s); return { ok: true }; } catch { store.del(P + "tmp"); }
    if (env.thumb) { s = JSON.stringify({ ...env, thumb: null }); try { put(s); return { ok: true, note: "no picture" }; } catch { store.del(P + "tmp"); } }
    try {
      await idb.put(slot, JSON.stringify(env));
      put(JSON.stringify({ format: REF_FORMAT, v: 1, slot, name: env.name ?? null, where: env.where, saved: env.saved, played: env.played, summary: env.summary, game: env.game }));
      return { ok: true, idb: true };
    } catch { return { ok: false, why: TEXT.full }; }
  }

  // ---- names and deleting (D-C61-1)
  const cleanName = (n) => String(n ?? "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, TEXT.nameMax);
  async function rename(slot, name) {
    slot = String(slot); if (!SLOTS.includes(slot)) return { ok: false, why: "Only your own slots can have a name." };
    const r = read(slot);
    if (r.state === "empty") return { ok: false, why: "Save into this slot first, then give it a name." };
    if (r.state !== "ok") return { ok: false, why: r.state === "newer" ? "That slot holds a save from a newer Pip: it's kept as it is." : TEXT.damaged };
    const env = await readEnv(slot); if (!env) return { ok: false, why: TEXT.damaged };
    const n = cleanName(name) || null;
    const w = await writeEnv(slot, { ...env, name: n });
    return w.ok ? { ok: true, name: n } : w;
  }
  async function remove(slot) {
    slot = String(slot); if (!SLOTS.includes(slot)) return { ok: false, why: "Only your own slots can be deleted." };
    const raw = store.get(P + slot); if (raw == null) return { ok: false, why: "That slot is already empty." };
    const head = parse(raw), ref = head?.format === REF_FORMAT;
    const env = ref ? await readEnv(slot) : head;
    // the safety copy first: an envelope (any version, even a newer one) goes in whole; a damaged one as its raw text
    let kept;
    if (env && typeof env === "object") kept = await writeEnv("deleted", { ...env, slot: "deleted", from: slot }, { over: true });
    else if (!ref) { try { store.set(P + "deleted", raw); kept = { ok: store.get(P + "deleted") === raw }; } catch { kept = { ok: false, why: TEXT.full }; } }
    else kept = { ok: false, why: TEXT.damaged };
    if (!kept.ok) return { ok: false, why: "Couldn't keep a copy of it first, so nothing was deleted. " + (kept.why ?? "") };
    store.del(P + slot);
    if (ref) { try { await idb.del(slot); } catch { /* (the stub is gone, so the slot reads empty either way) */ } }
    return { ok: true };
  }

  // ---- a new game ("Reset the game": the test page's card, Dayspring's menu and Settings, and Dayspring's boot.js after a
  // new game started elsewhere — ONE path). The safety copy ALWAYS comes first: the whole game as it is (its settings
  // too) becomes "Before the new game"; no room for it, nothing is reset. o.before (async) runs once the copy is kept and
  // before anything goes (Dayspring resets data/pip.json there; if it throws, nothing is reset). Then every progress
  // key goes. The save slots and the player's settings stay unless o.clearSaves / o.clearSettings (the "Before the new
  // game" copy always stays). Test play's ":test" copies and the developer switches are never touched.
  //   newGame({ clearSaves, clearSettings, before, game, thumb }) → Promise<{ ok, why, kept }>
  async function newGame(o = {}) {
    const parts = capture(), kept = Object.keys(parts).length > 0;
    if (kept) {
      const cs = o.copySlot ?? "newgame";
      const w = await writeEnv(cs, { ...envelope(cs, { parts, game: o.game, thumb: o.thumb ?? null }), name: null }, { over: true });
      if (!w.ok) return { ok: false, why: (o.copySlot ? TEXT.restart : TEXT.reset).noCopy + (w.why ?? "") };
    }
    if (o.before) { try { await o.before(); } catch (e) { return { ok: false, why: e?.message || "That didn't work, so nothing was reset. Try again.", kept }; } }
    for (const k of store.keys()) { const p = partOf(k); if (p && (p !== "settings" || o.clearSettings)) store.del(k); }
    store.del(P + "loaded");
    if (!o.copySlot) store.del(P + "episode");   // (a whole new game: the old game's episode start goes; the new one takes its own)
    if (o.clearSaves) for (const s of [...SLOTS, "auto", "undo", "import", "deleted"]) {
      const ref = parse(store.get(P + s) ?? "null")?.format === REF_FORMAT; store.del(P + s);
      if (ref) { try { await idb.del(s); } catch { /* (the stub is gone: the slot reads empty either way) */ } }
    }
    return { ok: true, kept };
  }

  // ---- episodes ("Restart this episode", the owner, Oct 2026: "we should just be able to restart episodes"). Whenever an
  // episode begins (shared/village-episodes.js start), the game as it is becomes "The start of this episode" (slot
  // "episode", with episode: { id, n, name } in the envelope). restartPlan(ep) says where a restart goes:
  //   "snapshot"  that copy (its episode is this one): exactly the start
  //   "fresh"     Episode 1 without that copy: its start IS a new game (the save slots and settings kept)
  //   "save"      a later episode without that copy (a game from before snapshots): the nearest safe point instead —
  //               the save of this episode at its earliest beat (the oldest one at that beat), and the menus say so
  //   null        nothing to go back to (why)
  const EP_KEY = "pip-village-episode";
  function snapEpisode(e, o = {}) {
    if (!e?.id) return { ok: false };
    const env = { ...envelope("episode", { parts: capture(), game: o.game }), name: null, episode: { id: e.id, n: e.n ?? null, name: e.name ?? null } };
    return writeEnv("episode", env, { over: true });
  }
  function epOf(env) { const raw = env?.parts?.story?.keys?.[EP_KEY]; const v = raw ? parse(raw) : null; return v && typeof v === "object" ? v : null; }
  async function restartPlan(ep, o = {}) {
    if (!ep?.id) return { ok: false, why: TEXT.restart.none };
    const snap = await readEnv("episode");
    if (snap && check(snap).ok && snap.episode?.id === ep.id) return { ok: true, kind: "snapshot", slot: "episode", episode: ep };
    if (ep.n === 1 && !o.noFresh) return { ok: true, kind: "fresh", episode: ep };   // (Episode 1 begins with a new game: that IS its start)
    const beats = Array.isArray(ep.beats) ? ep.beats : [];
    let best = null;
    for (const slot of [...SLOTS, "auto", "undo", "update", "import", "deleted"]) {
      const r = read(slot); if (r.state !== "ok") continue;
      const env = await readEnv(slot), m = env ? migrate(env) : null; if (!m?.env) continue;
      const e = epOf(m.env); if (e?.id !== ep.id) continue;
      const i = Math.max(0, beats.indexOf(e.beat)), at = Date.parse(m.env.saved ?? "") || 0;
      if (!best || i < best.i || (i === best.i && at < best.at)) best = { slot, i, at, beat: e.beat };
    }
    if (best) { const r = read(best.slot), d = describe(r); return { ok: true, kind: "save", slot: best.slot, episode: ep, beat: best.beat, note: TEXT.restart.near(`${d.title}${d.when ? ` (${d.when.replace(/^Saved /, "saved ")})` : ""}`) }; }
    return { ok: false, why: TEXT.restart.nothing, episode: ep };
  }

  // write a (migrated) envelope back as the live game: every progress key of today's game goes, the save's come back;
  // the settings part only fills what this browser hasn't set
  function apply(env, st = store) {
    for (const k of st.keys()) { const p = partOf(k); if (p && p !== "settings") st.del(k); }
    for (const [n, p] of Object.entries(env.parts ?? {})) for (const [k, raw] of Object.entries(p?.keys ?? {})) {
      if (raw == null || NEVER.test(k) || k.startsWith(P)) continue;
      if (n === "settings" && st.get(k) != null) continue;
      st.set(k, String(raw));
    }
  }

  function freeze() {
    const Pr = root.Storage?.prototype, ls = store.ls(); if (!Pr || !ls || Pr.__pipFrozen) return;
    const set = Pr.setItem, rem = Pr.removeItem;
    Pr.setItem = function (k, v) { if (this === ls && partOf(k)) return; return set.call(this, k, v); };
    Pr.removeItem = function (k) { if (this === ls && partOf(k)) return; return rem.call(this, k); };
    Pr.__pipFrozen = true;
  }

  function envelope(slot, o = {}) {
    const parts = o.parts ?? capture(), prev = parse(store.get(P + slot) ?? "null"), now = new Date().toISOString();
    return { format: FORMAT, v: ENV_V, game: GAME, data: V.BUNDLE_HASH ?? null, slot, name: o.name !== undefined ? o.name : prev?.format === FORMAT || prev?.format === REF_FORMAT ? prev.name ?? null : null, created: prev?.format === FORMAT ? prev.created ?? now : now, saved: now,
      played: Number(parse(store.get("pip-village-played") ?? "0")) || 0, where: whereOf(parts, o.game), summary: summaryOf(parts), thumb: o.thumb ?? null, parts };
  }

  // ---- in the game
  function install(game, { canvas = null, stage = null } = {}) {
    const S = { game, hooks: { beforeReload: [] }, last: null, listeners: new Set(), lastAuto: Date.now(), pending: null, edgeAt: 0 };
    const changed = () => { for (const f of S.listeners) { try { f(); } catch (e) { console.warn(e); } } };
    S.onChange = (f) => { S.listeners.add(f); return () => S.listeners.delete(f); };
    S.list = list; S.read = read; S.label = label; S.describe = describe; S.TEXT = TEXT;
    // never mid-scene, mid-QTE, mid-moment, mid-replay or mid-walk
    S.busy = () => {
      const g = game;
      if (g.replays?.playing) return "the replay";
      if (g.cutscene?.playing || g.scenes?.playing || g.scenes?.locked?.()) return "this scene";
      if (g.story?.isOpen || g.story?.storm?.goingIn) return "this part of the story";
      if (g.moment || g.sword?.moment || g.special?.anim === "sleep") return "this moment";
      if (V.SceneQte?.active?.()) return "the quick-time event";
      if (g.pc?.state === "goto") return "his walk";
      return null;
    };
    // the picture: the stage, small
    const thumb = () => {
      try {
        const src = canvas ?? stage?.querySelector?.("canvas"); if (!src || !src.width || !root.document) return null;
        const c = root.document.createElement("canvas"); c.width = 160; c.height = 90;
        c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
        const u = c.toDataURL("image/jpeg", 0.7); return u.length > 40 && u.length < 30000 ? u : null;
      } catch { return null; }
    };
    // the quill: a small "Saving…" in the corner while it saves
    let quill = null;
    const showQuill = () => {
      const host = stage ?? game.overlay; if (!host || !root.document) return;
      if (!quill) {
        if (!root.document.getElementById("vsave-css")) { const st = root.document.createElement("style"); st.id = "vsave-css"; st.textContent = ".vsave-quill{position:absolute;right:10px;bottom:10px;z-index:30;pointer-events:none;display:flex;gap:6px;align-items:center;background:rgba(20,26,31,.82);color:#f1ead9;border:1px solid rgba(242,180,67,.55);border-radius:999px;padding:3px 10px 3px 8px;font:600 12px/1.2 'Pixelify Sans',system-ui,sans-serif;opacity:0;transform:translateY(4px);transition:opacity .25s,transform .25s}.vsave-quill.on{opacity:1;transform:none}.vsave-quill svg{width:14px;height:14px}@media (prefers-reduced-motion:reduce){.vsave-quill{transition:none}}"; root.document.head.appendChild(st); }
        quill = root.document.createElement("div"); quill.className = "vsave-quill"; quill.setAttribute("role", "status"); quill.setAttribute("aria-live", "polite");
        quill.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M14 1C8 2 4 6 3 12l-1 3 1 .3 1-2.3c4-1 7-4 8-7l-3 1 4-3.5z" fill="#f2b443"/></svg><span>Saving…</span>';
        host.appendChild(quill);
      }
      quill.classList.add("on"); clearTimeout(showQuill.t); showQuill.t = setTimeout(() => quill?.classList.remove("on"), 1100);
    };
    S.saveTo = async (slot, o = {}) => {
      slot = String(slot);
      if (game.replays?.playing) return { ok: false, why: TEXT.replay };
      const b = S.busy(); if (b && !o.force) return { ok: false, why: TEXT.busy(b) };
      const parts = capture();
      if (o.onlyProgress && !hasProgress(parts)) return { ok: false, why: "nothing to save yet" };
      if (!o.quiet) showQuill();
      const env = envelope(slot, { game, parts, thumb: o.thumb === false ? null : thumb(), name: o.name });
      const r = await writeEnv(slot, env);
      if (r.ok) { S.last = { slot, at: env.saved }; changed(); }
      return r;
    };
    S.autosave = (why = "now") => { S.pending = why; return tick(true); };
    // load: check and migrate, a safety copy of the game as it is now, the keys written back, the game starts again
    S.load = async (slot, o = {}) => {
      slot = String(slot);
      if (game.replays?.playing) return { ok: false, why: TEXT.replay };
      const env0 = o.env ?? await readEnv(slot); if (!env0) return { ok: false, why: TEXT.empty };
      const m = migrate(env0); if (!m.env) return { ok: false, newer: m.newer, why: m.why };
      if (slot !== "undo" && hasProgress(capture())) { const u = await writeEnv("undo", envelope("undo", { game, thumb: thumb() })); if (!u.ok) return { ok: false, why: "Couldn't keep a copy of your game as it is now, so nothing was loaded. " + (u.why ?? "") }; }
      apply(m.env);
      try { store.set(P + "loaded", JSON.stringify({ slot, at: new Date().toISOString(), steps: m.steps, notes: m.notes })); } catch { /* */ }
      // (from here until the page goes, the running game can't write its old state over the loaded one: the pagehide
      // saves of the time, the treasure, the cast… are ignored)
      freeze(); try { game.stop?.(); } catch { /* */ }
      if (o.reload !== false) await S.reload();
      return { ok: true, steps: m.steps, notes: m.notes };
    };
    S.reload = async () => {
      for (const f of S.hooks.beforeReload) { try { await Promise.race([f(), new Promise((r) => setTimeout(r, 3000))]); } catch (e) { console.warn(e); } }
      try { root.sessionStorage?.setItem(P + "reopen", "1"); } catch { /* */ }
      root.location?.reload();
    };
    // a name for one of your slots (D-C61-1): kept in the save itself, so it travels with an exported file
    S.rename = (slot, name) => rename(slot, name).then((r) => { if (r.ok) changed(); return r; });
    // delete one of your slots (D-C61-1; the menus ask twice): the save goes to "deleted" first, then the slot is emptied
    S.remove = (slot) => remove(slot).then((r) => { if (r.ok) changed(); return r; });
    // "Reset the game" (the menus ask twice): newGame above, then the running game can't write its old state back (as
    // after a load) and the page starts again at the beginning of the story. o.reload false: the caller reloads.
    S.newGame = async (o = {}) => {
      if (game.replays?.playing) return { ok: false, why: TEXT.replay };
      const r = await newGame({ ...o, game, thumb: thumb() });
      if (!r.ok) return r;
      try { store.set(P + "fresh", new Date().toISOString()); } catch { /* */ }
      freeze(); try { game.stop?.(); } catch { /* */ }
      changed();
      if (o.reload !== false) await S.reload();
      return r;
    };
    // "Restart this episode" (the main option; the menus ask twice): the episode Pip is in (or, between episodes, the last
    // one played), where it goes (restartPlan), then ALWAYS the safety copy "Before the episode restart" first, then that
    // point loaded (or, Episode 1 with nothing saved, a new game: the save slots and settings kept)
    S.episode = () => {
      const E = game.episodes; if (!E) return null;
      const st = E.state(), id = st.id ?? st.done?.[st.done.length - 1] ?? null, e = id ? E.EPISODES?.find((x) => x.id === id) : null;
      return e ? { id: e.id, n: e.n, name: e.name ?? `Episode ${e.n}`, beats: e.beats.map((b) => b.id), active: Boolean(st.id) } : null;
    };
    S.restartPlan = () => restartPlan(S.episode());
    S.restartEpisode = async (o = {}) => {
      if (game.replays?.playing) return { ok: false, why: TEXT.replay };
      const plan = await S.restartPlan(); if (!plan.ok) return plan;
      if (plan.kind === "fresh") {
        const r = await newGame({ copySlot: "restart", before: o.before, game, thumb: thumb() }); if (!r.ok) return r;
        try { store.set(P + "fresh", new Date().toISOString()); store.set(P + "restarted", JSON.stringify({ name: plan.episode.name, kind: plan.kind })); } catch { /* */ }
        freeze(); try { game.stop?.(); } catch { /* */ }
        if (o.reload !== false) await S.reload();
        return { ok: true, plan };
      }
      const env0 = await readEnv(plan.slot), m = env0 ? migrate(env0) : null;
      if (!m?.env) return { ok: false, why: TEXT.damaged };
      const w = await writeEnv("restart", { ...envelope("restart", { game, thumb: thumb() }), name: null }, { over: true });
      if (!w.ok) return { ok: false, why: TEXT.restart.noCopy + (w.why ?? "") };
      if (o.before) { try { await o.before(); } catch (e) { return { ok: false, why: e?.message || "That didn't work, so nothing changed. Try again." }; } }
      apply(m.env);
      try { store.set(P + "restarted", JSON.stringify({ name: plan.episode.name, kind: plan.kind })); } catch { /* */ }
      freeze(); try { game.stop?.(); } catch { /* */ }
      changed();
      if (o.reload !== false) await S.reload();
      return { ok: true, plan };
    };
    // (shared/village-episodes.js calls this as an episode begins: its start, kept)
    S.snapEpisode = (e) => snapEpisode(e, { game });
    S.exportText = async (slot) => { const env = await readEnv(String(slot)); return env ? JSON.stringify(env, null, 1) : null; };
    S.exportFile = async (slot) => {
      const t = await S.exportText(slot); if (!t || !root.document) return { ok: false, why: TEXT.empty };
      const a = root.document.createElement("a"), url = URL.createObjectURL(new Blob([t], { type: "application/json" }));
      a.href = url; a.download = `pip-${slot === "auto" ? "autosave" : "slot" + slot}-${new Date().toISOString().slice(0, 10)}${EXT}`; root.document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true, name: a.download };
    };
    // import: a .pipsave (or a pre-C61 keys capture) into the "import" slot; a newer one is refused, nothing changes
    S.importText = async (text) => {
      const env = parse(text); const c = check(env);
      if (!c.ok) return { ok: false, newer: Boolean(c.newer), why: c.newer ? TEXT.newer : "That file isn't a Pip save." };
      const r = await writeEnv("import", env.format === KEYS_FORMAT ? env : { ...env, slot: "import" });
      if (r.ok) changed();
      return r.ok ? { ok: true, info: read("import") } : r;
    };
    S.importFile = (file) => new Promise((ok) => { const fr = new FileReader(); fr.onload = () => S.importText(String(fr.result)).then(ok); fr.onerror = () => ok({ ok: false, why: "That file couldn't be read." }); fr.readAsText(file); });
    // ---- when the game saves on its own
    let inside = Boolean(game.pc?.inside), wasBusy = false, sleeping = false, playedAt = Date.now();
    function tick(now) {
      if (game.replays?.playing) return Promise.resolve({ ok: false, why: TEXT.replay });
      const b = S.busy(), t = Date.now();
      // the edges: in or out of a building, a scene ending, waking up
      const ins = Boolean(game.pc?.inside); if (ins !== inside) { inside = ins; S.pending ??= ins ? "went inside" : "went outside"; }
      if (wasBusy && !b) S.pending ??= "after the scene"; wasBusy = Boolean(b);
      const sl = game.pc?.state === "sleep" || game.special?.anim === "sleep"; if (sleeping && !sl) S.pending ??= "woke up"; sleeping = sl;
      if (!b && t - S.lastAuto > AUTO_MS) S.pending ??= "every few minutes";
      if (b || !S.pending || (!now && t - S.edgeAt < EDGE_MS && S.pending !== "every few minutes")) return Promise.resolve({ ok: false, why: b ? TEXT.busy(b) : "not now" });
      const why = S.pending; S.pending = null; S.lastAuto = t; S.edgeAt = t;
      return S.saveTo("auto", { onlyProgress: true }).then((r) => ({ ...r, why: r.why ?? why }));
    }
    // played time (seconds, while the page is in view), a part of the save like the rest
    const played = () => { const t = Date.now(), d = Math.min(5, (t - playedAt) / 1000); playedAt = t; if (root.document?.hidden) return; const p = (Number(parse(store.get("pip-village-played") ?? "0")) || 0) + d; S._played = p; try { if (!game.replays?.playing) store.set("pip-village-played", String(Math.round(p))); } catch { /* */ } };
    // the first run of this build: the game as it is becomes "Before the update" (before C61: the old save, kept once)
    try {
      if (store.get(P + "game") !== GAME) {
        const parts = BOOT_PARTS ?? capture();
        if (hasProgress(parts)) writeEnv("update", { ...envelope("update", { game, parts }), game: store.get(P + "game") ?? "before C61" });
        store.set(P + "game", GAME);
      }
    } catch { /* private window */ }
    // after "Reset the game": S.fresh, once (the page started again at the beginning of the story)
    try { const f = store.get(P + "fresh"); if (f) { store.del(P + "fresh"); S.fresh = f; } } catch { /* */ }
    // after "Restart this episode": S.restarted { name, kind } and a line, once
    try { const x = parse(store.get(P + "restarted") ?? "null"); if (x) { store.del(P + "restarted"); S.restarted = x; setTimeout(() => game.pc?.say?.(`Back to the start of ${x.name}!`, "happy"), 1500); } } catch { /* */ }
    // after a load: a line, once
    try { const l = parse(store.get(P + "loaded") ?? "null"); if (l) { store.del(P + "loaded"); S.loaded = l; setTimeout(() => game.pc?.say?.(`${label(l.slot)} loaded!`, "happy"), 1500); } } catch { /* */ }
    if (typeof setInterval === "function") { S.timer = setInterval(() => { played(); tick(false); }, 1000); }
    S.tick = tick;
    // ---- test saves (§37.5): named fixtures in tools/creator/tests/saves/ that test play starts from (?save=<name>), and
    // "save state here" (the dev console's `save test <name>`, or S.testSave): on the dev server the file is written
    // there, anywhere else it downloads
    S.testSave = async (name) => {
      const id = String(name ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
      if (!id) return { ok: false, why: "give it a name" };
      const env = { ...envelope("test", { game, thumb: thumb() }), slot: null, name: String(name) }, text = JSON.stringify(env, null, 1) + "\n", path = `tools/creator/tests/saves/${id}.json`;
      try { const r = await fetch("/api/file?path=" + encodeURIComponent(path), { method: "PUT", body: text, headers: { "content-type": "application/json" } }); if (r.ok) return { ok: true, path }; } catch { /* not the dev server */ }
      if (!root.document) return { ok: false, why: "no dev server" };
      const a = root.document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.href = url; a.download = id + ".json"; root.document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true, downloaded: a.download };
    };
    try {
      const want = new URLSearchParams(root.location?.search ?? "").get("save");
      if (want && /^[\w-]{1,40}$/.test(want) && !root.sessionStorage?.getItem(P + "started:" + want)) {
        root.sessionStorage?.setItem(P + "started:" + want, "1");
        fetch(`tools/creator/tests/saves/${want}.json`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((env) => { if (env) S.load("test", { env }); else console.warn(`pip: no test save "${want}"`); }).catch(() => {});
      }
    } catch { /* */ }
    return S;
  }

  // (the game's keys as this page found them, before any system's install wrote its first state: what the last build
  // left, so "Before the update" is the old save itself and a brand-new game makes none)
  const BOOT_PARTS = root.document ? capture() : null;
  V.Save = { FORMAT, KEYS_FORMAT, V: ENV_V, GAME, EXT, PARTS, SLOTS, LABEL, TEXT, ALIASES, ENV_MIGRATE, P, partOf, capture, adapt, check, migrate, apply, envelope, read, readEnv, writeEnv, list, label, describe, rename, remove, newGame, snapEpisode, restartPlan, cleanName, store, summaryOf, install };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Save;
})(typeof window !== "undefined" ? window : globalThis);
