// Quests, light (creator PLAN §14.9, phase C14.4): a small quest format and its runtime, a journal Pip keeps, and the
// treasure maps' chain shown as a quest (read only: treasure.js runs it exactly as before).
//   A quest is data ("pip-quest", assets/quests/<id>.json, bundled into shared/village-quests-data.js as
//   Village.QuestsData; tests hand theirs in as window.__TEST_QUESTS = [doc…]):
//     { id, name, giver (a cast id), summary, test, start: { auto, if }, steps: [{ id, text, hint, done: cond, onStart:
//       [effect], onDone: [effect] }], rewards: [effect], chats: [{ who, …chat }], items: { kind: { name, hint, lines,
//       icon: { pal, rows } } } }
//   Conditions and effects are shared/village-dialogue.js's (Village.Dialogue: the same in the Story workspace).
//   A quest starts by an effect ({ do: "quest", quest, op: "start" }: a chat's reply, a scene's flag…) or by itself
//   (start.auto: when start.if holds). Each step ends when its done condition holds (checked twice a second: flags,
//   items in the satchel, quest states, the episode, the time…) or by an effect ({ op: "advance" }: a chat with the giver);
//   after the last step the rewards are given (items, flags, friendship, XP, a blueprint for Mom). A test quest (test:
//   true) never starts itself in normal play.
//   Quest states are flags too, for the scenes and anyone else: vil.flags["quest:<id>"] = <step id> | "done".
//   The journal: L (or the dev console's "quest journal") opens Pip's journal: the quests on, the ones done, and the
//   stories so far (the treasure maps). Nothing new shows in normal play until a quest exists.
//   Save: localStorage "pip-village-quests" { v: 1, q: { id: { st, i, step, t0, at, log } }, rel: { who: pts } }.
//   game.quests = Village.Quests.install(game) → { list(), get(id), status(id), op(id, op, step, o), chats(who),
//     journal: { open(), close(), toggle(), isOpen }, treasure(), tick(), cmd(args, out), relLater(who, n), relPending(who),
//     reset(id | "all"), save() }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-quests";
  const store = { get(k, d = null) { try { return JSON.parse(root.localStorage?.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { root.localStorage?.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  function sources() {
    const out = {};
    for (const [id, q] of Object.entries(V.QuestsData ?? {})) if (q?.id) out[id] = q;
    for (const q of arr(root.__TEST_QUESTS)) if (q?.id) out[q.id] = { ...q, test: true, testRun: true };
    return out;
  }

  // the treasure maps, read from treasure.js's own save (never changed here)
  function treasureView(game) {
    const st = game.treasure?.state ?? {}, d = st.delivered ?? {}, g = st.dug ?? {};
    const shovel = Boolean(game.inv?.slots?.some((s) => s?.kind === "shovel") || game.pc?.carrying?.kind === "shovel" || d.gold);
    const steps = [
      { id: "shovel", text: "Find a shovel", hint: "Half-hidden in the grass by the garden.", done: shovel },
      { id: "map1", text: "A bird brings a treasure map", hint: "Keep playing outside: a bird flies one in.", done: Boolean(d.gold) },
      { id: "dig1", text: "Dig where the X is", hint: "Open the map in the satchel and follow it.", done: Boolean(g.gold) },
      { id: "map2", text: "Another map arrives", hint: "Not long after the first dig.", done: Boolean(d.steel) },
      { id: "dig2", text: "Dig up the second treasure", hint: "Something for Mom's knitting?", done: Boolean(g.steel) },
      { id: "map3", text: "An old, scorched map", hint: "The last one looks very old…", done: Boolean(d.relic) },
      { id: "dig3", text: "Dig up the old chest", hint: "What's inside?", done: Boolean(g.relic) },
    ];
    const on = steps.some((s) => s.done);
    return { id: "story_treasure", name: "The treasure maps", readOnly: true, story: true, summary: "Maps tied with purple string keep turning up. Where do they lead?", on, done: steps.every((s) => s.done), steps, i: steps.findIndex((s) => !s.done) };
  }

  // ---------------------------------------------------------------------------------------------- install
  function install(game) {
    const D = V.Dialogue; if (!game?.vil || !D) return null;
    const vil = game.vil, Q = sources();
    const sv = (() => { const v = store.get(KEY, null); return v && v.v === 1 ? v : { v: 1, q: {}, rel: {} }; })();
    sv.q ??= {}; sv.rel ??= {};
    for (const id of Object.keys(sv.q)) if (!Q[id]) delete sv.q[id];   // (a quest that's gone: out of the save)
    const save = () => store.set(KEY, sv);
    D.boot(game);
    // the quests' own items (an egg, a lost button…), when the game hasn't got one by that name
    const INV = V.Inventory, ICONS = {};
    for (const q of Object.values(Q)) for (const [k, it] of Object.entries(q.items ?? {})) {
      if (!INV?.ITEMS || INV.ITEMS[k]) continue;
      INV.ITEMS[k] = { name: it.name ?? k, stack: it.stack ?? 5, lines: arr(it.lines).length ? arr(it.lines) : ["For " + (q.giverName ?? "someone") + "!"], hint: it.hint ?? "", quest: Boolean(it.keep) };
      if (it.icon?.rows) ICONS[k] = it.icon;
    }
    if (INV && Object.keys(ICONS).length && !INV._questIcons) {
      INV._questIcons = ICONS; const i0 = INV.iconURL, cache = {};
      INV.iconURL = (k) => {
        const ic = INV._questIcons[k]; if (!ic || !root.document) return i0 ? i0(k) : "";
        if (cache[k]) return cache[k];
        const c = document.createElement("canvas"); c.width = Math.max(...ic.rows.map((r) => r.length)); c.height = ic.rows.length; const g = c.getContext("2d");
        ic.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && ic.pal?.[ch]) { g.fillStyle = ic.pal[ch]; g.fillRect(x, y, 1, 1); } }));
        return (cache[k] = c.toDataURL());
      };
    }
    const stOf = (id) => sv.q[id] ?? null;
    const stepOf = (q, s) => (s && q?.steps?.[s.i]) ?? null;
    function status(id) { const q = Q[id], s = stOf(id); if (!q || !s) return { st: "none", step: null, i: -1 }; return { st: s.st, step: s.st === "active" ? stepOf(q, s)?.id ?? null : null, i: s.i, name: q.name }; }
    const mirror = (id) => { const s = stOf(id), q = Q[id]; if (!s) { delete vil.flags["quest:" + id]; return; } vil.flags["quest:" + id] = s.st === "done" ? "done" : stepOf(q, s)?.id ?? "active"; };
    for (const id of Object.keys(sv.q)) mirror(id);
    const cx0 = (o = {}) => D.ctx(game, o.C ?? (Q[o.id]?.giver ? game.cast?.get?.(Q[o.id].giver) : null) ?? null, {});
    const log = (s, t) => { (s.log ??= []).push(t); if (s.log.length > 12) s.log.shift(); };

    function begin(q, s, o) {
      const st = stepOf(q, s); if (!st) return;
      s.at = Date.now();
      D.apply(game, st.onStart, o?.C ?? null, o?.H ?? {});
    }
    function finish(q, s, o) {
      s.st = "done"; s.done = Date.now(); log(s, "done");
      D.apply(game, q.rewards, o?.C ?? game.cast?.get?.(q.giver) ?? null, o?.H ?? {});
      banner("Quest complete!", q.name, rewardsText(q));
      mirror(q.id); save(); render();
    }
    function advance(q, s, o) {
      const st = stepOf(q, s); if (st) { D.apply(game, st.onDone, o?.C ?? null, o?.H ?? {}); log(s, "step " + st.id); }
      s.i++;
      if (s.i >= (q.steps?.length ?? 0)) return finish(q, s, o);
      begin(q, s, o); mirror(q.id); save(); render();
      const nx = stepOf(q, s); if (nx?.text) banner("Next", q.name, nx.text, true);
    }
    // op: start | advance | finish | step (jump to a step id) | reset
    function op(id, what = "start", step = null, o = {}) {
      const q = Q[id]; if (!q) return false;
      let s = stOf(id);
      if (what === "reset") { delete sv.q[id]; mirror(id); save(); render(); return true; }
      if (what === "start") {
        if (s) return false;
        s = sv.q[id] = { st: "active", i: 0, t0: Date.now(), log: [] };
        begin(q, s, o); mirror(id); save(); render();
        banner("New quest", q.name, stepOf(q, s)?.text ?? q.summary ?? "");
        return true;
      }
      if (!s || s.st !== "active") return false;
      if (what === "advance") { if (step && stepOf(q, s)?.id !== step) return false; advance(q, s, o); return true; }
      if (what === "finish") { finish(q, s, o); return true; }
      if (what === "step") { const i = (q.steps ?? []).findIndex((x) => x.id === step); if (i < 0) return false; s.i = i; begin(q, s, o); mirror(id); save(); render(); return true; }
      return false;
    }
    // twice a second: auto starts, and each active quest's step done condition
    let T = 0;
    function tick() {
      for (const q of Object.values(Q)) {
        const s = stOf(q.id);
        if (!s) { if (q.start?.auto && (!q.test || q.testRun) && D.test(q.start.if, cx0({ id: q.id }))) op(q.id, "start"); continue; }
        if (s.st !== "active") continue;
        const st = stepOf(q, s); if (!st || !st.done || !Object.keys(st.done).length) continue;
        if (D.test(st.done, { ...cx0({ id: q.id }), noChance: true })) advance(q, s, {});
      }
    }
    const timer = setInterval(() => { try { if (!root.document?.hidden) { T++; tick(); if (J.isOpen && T % 2 === 0) render(); } } catch (e) { console.warn("quests", e); } }, 500);

    // ---------------------------------------------------------------------------------------------- the journal
    const CSS = `.vq-journal{position:absolute;right:3%;top:17%;z-index:45;width:min(46%,380px);max-height:84%;overflow:auto;background:#fbf3dc;border:2px solid #1d1630;border-radius:12px;box-shadow:0 4px 0 #1d1630;padding:10px 12px 12px;font:500 13px/1.35 system-ui,"Segoe UI",sans-serif;color:#1d1630}
.vq-journal h3{margin:0 0 6px;font:700 16px/1.2 Georgia,serif;display:flex;align-items:center;gap:8px}
.vq-journal h3 .vq-x{margin-left:auto;background:#fffaf0;border:1.5px solid #c9b48a;border-radius:7px;cursor:pointer;font:600 12px system-ui;padding:2px 8px}
.vq-journal h4{margin:10px 0 4px;font:700 11px/1 system-ui;letter-spacing:.08em;text-transform:uppercase;color:#7a5a3a}
.vq-journal .vq-q{background:#fffaf0;border:1.5px solid #e2cf9f;border-radius:9px;padding:6px 8px;margin:5px 0}
.vq-journal .vq-q b{font-size:14px}.vq-journal .vq-q small{display:block;color:#7a5a3a}
.vq-journal ol{margin:4px 0 0;padding-left:20px}.vq-journal li{margin:2px 0}.vq-journal li.ok{color:#5f8a4a;text-decoration:line-through}.vq-journal li.now{font-weight:700}
.vq-journal li.now small{font-weight:400}.vq-journal .vq-ro{font-size:11px;color:#9a8460}
.vq-journal .vq-none{color:#9a8460;font-style:italic}
.vq-banner{position:absolute;left:50%;top:5%;transform:translateX(-50%);z-index:46;background:#fbf3dc;border:2px solid #1d1630;border-radius:12px;box-shadow:0 4px 0 #1d1630;padding:7px 14px;text-align:center;font:600 13px/1.3 system-ui,"Segoe UI",sans-serif;color:#1d1630;animation:vqIn .3s ease-out;pointer-events:none;max-width:70%}
.vq-banner small{display:block;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#b0603a}.vq-banner b{font:700 16px Georgia,serif}.vq-banner span{display:block;font-weight:500;color:#5a4a3a}
.vq-banner.soft{top:auto;bottom:22%}
@keyframes vqIn{from{opacity:0;transform:translate(-50%,-10px)}to{opacity:1;transform:translate(-50%,0)}}
@media (prefers-reduced-motion:reduce){.vq-banner{animation:none}}`;
    const doc = root.document, host = () => game.overlay ?? doc?.getElementById?.("ov") ?? doc?.body;
    if (doc && !doc.getElementById("vq-css")) { const s = doc.createElement("style"); s.id = "vq-css"; s.textContent = CSS; doc.head.appendChild(s); }
    let bannerEl = null, bannerT = 0;
    function banner(kind, name, line = "", soft = false) {
      if (!doc || !host()) return;
      bannerEl?.remove(); clearTimeout(bannerT);
      const b = doc.createElement("div"); b.className = "vq-banner" + (soft ? " soft" : ""); b.setAttribute("role", "status");
      b.innerHTML = `<small>${esc(kind)}</small><b>${esc(name)}</b>${line ? `<span>${esc(line)}</span>` : ""}`;
      host().appendChild(b); bannerEl = b; bannerT = setTimeout(() => { b.remove(); if (bannerEl === b) bannerEl = null; }, soft ? 2600 : 3800);
      try { game.audio?.sfx?.(kind === "Quest complete!" ? "chime" : "pop", game.pc); } catch { /* */ }
    }
    const itemName = (k) => INV?.ITEMS?.[k]?.name ?? k;
    function rewardsText(q) { const r = arr(q.rewards).map((e) => (e.do === "give" ? `${e.n > 1 ? e.n + " × " : ""}${itemName(e.item)}` : e.do === "xp" ? `${e.n} XP` : e.do === "blueprint" ? "a blueprint for Mom" : e.do === "rel" ? "a closer friend" : null)).filter(Boolean); return r.length ? "You got " + r.join(", ") : ""; }
    const J = { isOpen: false, el: null };
    function questHtml(q, s, ro = false) {
      const steps = q.steps ?? [], cur = ro ? q.i : s?.st === "done" ? steps.length : s?.i ?? 0;
      const giver = q.giver ? game.cast?.get?.(q.giver)?.doc?.name ?? q.giverName ?? "" : "";
      const li = steps.map((st, i) => (i < cur || st.done === true ? `<li class="ok">${esc(st.text)}</li>` : i === cur ? `<li class="now">${esc(st.text)}${st.hint ? `<small> · ${esc(st.hint)}</small>` : ""}</li>` : "")).join("");
      return `<div class="vq-q" data-q="${esc(q.id)}"><b>${esc(q.name)}</b>${giver ? `<small>for ${esc(giver)}</small>` : ""}${q.summary && cur === 0 ? `<small>${esc(q.summary)}</small>` : ""}<ol>${li}</ol>${ro ? '<div class="vq-ro">from the story itself</div>' : ""}</div>`;
    }
    function render() {
      if (!J.isOpen || !J.el) return;
      const act = [], done = [];
      for (const q of Object.values(Q)) { const s = stOf(q.id); if (!s) continue; (s.st === "done" ? done : act).push(questHtml(q, s)); }
      const tv = treasureView(game);
      J.el.innerHTML = `<h3>📖 Pip's journal <button type="button" class="vq-x" aria-label="Close the journal">L · close</button></h3>
        <h4>On the go</h4>${act.join("") || '<div class="vq-none">Nothing just now. Somebody might need a hand…</div>'}
        ${done.length ? `<h4>Done</h4>${done.join("")}` : ""}
        ${tv.on ? `<h4>The story so far</h4>${questHtml(tv, null, true)}` : ""}`;
      J.el.querySelector(".vq-x")?.addEventListener("click", () => close());
    }
    function open() { if (!doc || !host()) return false; if (!J.el) { J.el = doc.createElement("div"); J.el.className = "vq-journal"; J.el.setAttribute("role", "dialog"); J.el.setAttribute("aria-label", "Pip's journal"); } host().appendChild(J.el); J.isOpen = true; render(); try { game.audio?.sfx?.("page", game.pc); } catch { /* */ } return true; }
    function close() { J.isOpen = false; J.el?.remove(); }
    const toggle = () => (J.isOpen ? (close(), false) : open());
    const onKey = (e) => {
      if (e.type !== "keydown" || e.repeat) return;
      if (e.target?.closest?.("input,textarea,select,[contenteditable]")) return;
      if (game.dev?.isOpen || game.modal?.() && !J.isOpen) return;
      if (e.code === "KeyL" && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); toggle(); }
      else if (e.code === "Escape" && J.isOpen) { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    };
    root.addEventListener?.("keydown", onKey, true);

    // ---------------------------------------------------------------------------------------------- the dev console
    function cmd(a, { ok, err, dim }) {
      const w = (a[0] ?? "list").toLowerCase(), id = a[1], q = id ? Q[id] ?? Object.values(Q).find((x) => x.name?.toLowerCase().includes(String(id).toLowerCase())) : null;
      if (w === "list") { const rows = Object.values(Q).map((x) => { const s = status(x.id); return dim(`  ${x.id}  ${x.name}${x.test ? " (test)" : ""} · ${s.st}${s.step ? " · " + s.step : ""}`); }); const tv = treasureView(game); return [ok(`${rows.length} quest(s)`), ...rows, dim(`  (story) ${tv.name} · ${tv.done ? "done" : tv.on ? "step " + (tv.i + 1) + " of " + tv.steps.length : "not yet"}`)]; }
      if (w === "journal") { toggle(); return [ok("the journal " + (J.isOpen ? "is open (L)" : "is closed"))]; }
      if (!q) return [err("quest list | journal | start|advance|finish|reset|state <id> | step <id> <step id>")];
      if (w === "state") { const s = status(q.id); return [ok(`${q.name}: ${s.st}${s.step ? " · step " + s.step : ""}`), ...(stOf(q.id)?.log ?? []).map((t) => dim("  " + t))]; }
      if (["start", "advance", "finish", "reset", "step"].includes(w)) { const r = op(q.id, w, a[2] ?? null); return r ? [ok(`${q.name}: ${w}${a[2] ? " " + a[2] : ""} → ${status(q.id).st}${status(q.id).step ? " · " + status(q.id).step : ""}`)] : [err(`${q.name}: can't ${w} now (${status(q.id).st})`)]; }
      return [err("quest list | journal | start|advance|finish|reset|state <id> | step <id> <step id>")];
    }

    const api = {
      KEY, list: () => Object.values(Q).map((q) => ({ id: q.id, name: q.name, giver: q.giver ?? null, test: Boolean(q.test), ...status(q.id) })),
      get: (id) => Q[id] ?? null, status, op, tick, cmd, save,
      chats: (who) => { const out = []; for (const q of Object.values(Q)) for (const ch of arr(q.chats)) if (ch && (ch.who ?? q.giver) === who) out.push(ch); return out; },
      journal: { open, close, toggle, get isOpen() { return J.isOpen; }, render },
      treasure: () => treasureView(game),
      relLater: (who, n) => { if (!who) return; sv.rel[who] = (sv.rel[who] ?? 0) + n; save(); },
      relPending: (who) => { const n = sv.rel[who] ?? 0; if (n) { delete sv.rel[who]; save(); } return n; },
      reset: (id = "all") => { if (id === "all") { for (const k of Object.keys(sv.q)) { delete sv.q[k]; mirror(k); } } else { delete sv.q[id]; mirror(id); } save(); render(); },
      stop: () => { clearInterval(timer); root.removeEventListener?.("keydown", onKey, true); close(); },
      banner,
    };
    return api;
  }
  V.Quests = { install, sources, treasureView, KEY };
})(typeof window !== "undefined" ? window : globalThis);
