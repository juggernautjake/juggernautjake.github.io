// Dialogue conditions, branching chats and their effects (creator PLAN §14.8 / §14.9, phase C14). One file shared by the
// game and the creator suite's Story workspace (it imports this same file), so a line's conditions mean exactly the same
// thing in the editor's simulator as in the game.
//
//   A line in a "pip-dialogue" bank may carry  if: { … }  (no if: it can always play). The cast (shared/village-cast.js,
//   C11) asks allows(line, cx) while it picks a line, so a conditional line plays when (and only when) its conditions
//   hold, and wins over the plain lines of its category then.
//   Conditions (every key given must hold; a list means any of them, except flag / item / quest: all of them):
//     tod: morning | afternoon | evening | night       weather: sun | rain | snow | wind | wet | dry
//     flag: name (or [names]; with value: that value)  not: name (none of these flags)
//     episode: id (it's on) | id:beat (that beat reached) | done:id
//     rel: n (at least) | [min, max]                   (the relationship level with Pip, -3 … 5)
//     where: indoors | outdoors | words of the place they're at ("kitchen", "the porch", "Highmere")
//     item: kind (Pip has it: satchel, hands)          noItem: kind
//     mood: the speaker's mood today (happy, cross, tired, content, … : set by a chat's mood effect or a gift)
//     quest: id (active) | id:<step id> | id:done | id:none
//     talks: n (they've talked at least n times)       chance: 0…1
//     all: [cond] · any: [cond] · none: [cond]
//   A bank's chats (branching conversations): chats: [{ id, title, if, once, chance, priority, start, nodes: { id: {
//     who: "npc" | "pip", text, mood, if, else, effects: [effect], next, choices: [{ text, if, effects, to }] } } }]
//     Pip's replies (choices) show as a little menu: 1–4, ↑ ↓ and Enter, or a click. A chat runs inside the cast's talk
//     (their attention): walking away ends it and closes the menu.
//   Effects: { do: flag, flag, value = true, saved = true } · { do: give | take, item, n = 1 } · { do: rel, n } ·
//     { do: mood, mood } · { do: scene, id } (after the chat) · { do: quest, quest, op: start | advance | finish | step, step }
//     · { do: xp, n } · { do: blueprint, id } · { do: say, text } (Pip says it)
//   Saved flags: localStorage "pip-village-talk" { flags, chats: { "who:chat": times }, mood: { who: { m, day } } },
//   mirrored into vil.flags (so the scenes' conditions see them); a new game wipes it with every pip-* key.
//
//   Village.Dialogue = { test(cond, cx), allows(line, cx), describe(cond), ctx(game, C, o), chatFor(game, C, cx, bank),
//     runChat(game, C, chat, H), apply(game, effects, C, H), choose(game, texts, C), flag(game, k), setFlag(game, k, v,
//     saved), boot(game), state(), reset(), COND, EFFECTS, todOf }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-talk";
  const store = { get(k, d = null) { try { return JSON.parse(root.localStorage?.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { root.localStorage?.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const words = (s) => String(s ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const arr = (v) => (v == null || v === "" ? [] : Array.isArray(v) ? v : [v]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const todOf = (h) => (h >= 21 || h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : "evening");
  // (the creator suite's quest test play, a dev tool: the game in a frame of the suite's own page with ?storytest=1 gets
  // the suite's test cast and quests, window.parent.__STORY_TEST, before the cast and the quests start; never otherwise)
  try { if (root.location && /[?&]storytest=1(&|$)/.test(root.location.search) && root.parent && root.parent !== root && root.parent.__STORY_TEST) { const T = root.parent.__STORY_TEST; if (T.cast) root.__TEST_CAST = T.cast; if (T.quests) root.__TEST_QUESTS = T.quests; } } catch { /* another origin: nothing */ }

  // what each condition key is, for the editor (label, the kind of value, the choices) and describe()
  const COND = {
    tod: { label: "Time of day", type: "multi", of: ["morning", "afternoon", "evening", "night"], say: (v) => "in the " + arr(v).join(" or ") },
    weather: { label: "Weather", type: "multi", of: ["sun", "rain", "snow", "wind", "wet", "dry"], say: (v) => "when it's " + arr(v).map((w) => ({ sun: "sunny", rain: "raining", snow: "snowing", wind: "windy", wet: "wet", dry: "dry" })[w] ?? w).join(" or ") },
    flag: { label: "Flag is set", type: "text", say: (v, c) => (c.value !== undefined ? `once ${arr(v).join(", ")} is ${JSON.stringify(c.value)}` : "once " + arr(v).join(" and ") + (arr(v).length > 1 ? " are" : " is") + " set") },
    not: { label: "Flag is NOT set", type: "text", say: (v) => "unless " + arr(v).join(" or ") + " is set" },
    episode: { label: "Episode / beat", type: "text", say: (v) => arr(v).map((e) => (String(e).startsWith("done:") ? "after the episode " + String(e).slice(5) : String(e).includes(":") ? "once the episode reaches " + String(e).split(":")[1] : "during the episode " + e)).join(" or ") },
    rel: { label: "Relationship level", type: "range", min: -3, max: 5, say: (v) => { const [a, b] = Array.isArray(v) ? v : [v, null]; return a != null && b != null ? `at friendship ${a} to ${b}` : a != null ? `at friendship ${a} or more` : `at friendship ${b} or less`; } },
    where: { label: "Location", type: "multi-text", of: ["indoors", "outdoors"], say: (v) => arr(v).map((w) => (w === "indoors" ? "indoors" : w === "outdoors" ? "outdoors" : "at " + w)).join(" or ") },
    item: { label: "Pip has an item", type: "item", say: (v) => "when Pip has " + arr(v).join(" and ") },
    noItem: { label: "Pip hasn't got an item", type: "item", say: (v) => "unless Pip has " + arr(v).join(" or ") },
    mood: { label: "Their mood", type: "multi", of: ["content", "happy", "excited", "cross", "sad", "tired", "worried"], say: (v) => "when they're " + arr(v).join(" or ") },
    quest: { label: "Quest state", type: "text", say: (v) => arr(v).map((q) => { const [id, s] = String(q).split(":"); return s === "done" ? `after the quest ${id}` : s === "none" ? `before the quest ${id}` : s ? `on the quest ${id}'s step “${s}”` : `while the quest ${id} is on`; }).join(" and ") },
    talks: { label: "Talked at least", type: "number", say: (v) => `after ${v} talk${v === 1 ? "" : "s"}` },
    chance: { label: "Chance", type: "number", say: (v) => `${Math.round(v * 100)}% of the time` },
  };
  const EFFECTS = {
    flag: { label: "Set a flag", fields: ["flag", "value"] }, give: { label: "Give Pip an item", fields: ["item", "n"] }, take: { label: "Take an item from Pip", fields: ["item", "n"] },
    rel: { label: "Friendship +/-", fields: ["n"] }, mood: { label: "Their mood", fields: ["mood"] }, scene: { label: "Play a scene", fields: ["id"] },
    quest: { label: "A quest", fields: ["quest", "op", "step"] }, xp: { label: "Pip's XP", fields: ["n"] }, blueprint: { label: "Mom learns a blueprint", fields: ["id"] }, say: { label: "Pip says", fields: ["text"] },
  };

  // ---------------------------------------------------------------------------------------------- the saved bits
  let S = null;
  const sv = () => { if (!S) { const v = store.get(KEY, null); S = v && v.v === 1 ? v : { v: 1, flags: {}, chats: {}, mood: {} }; S.flags ??= {}; S.chats ??= {}; S.mood ??= {}; } return S; };
  const save = () => store.set(KEY, sv());
  const dayOf = (game) => { try { const d = new Date(game.vil.clock.now()); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; } catch { return "day"; } };
  function flag(game, k) {
    const s = sv().flags, sc = game?.scenes?.flags;
    if (sc && k in sc) return sc[k];
    if (k in s) return s[k];
    return game?.vil?.flags?.[k];
  }
  function setFlag(game, k, v = true, saved = true) {
    if (!k) return;
    const f = game?.vil?.flags;
    if (v === false || v == null) { delete sv().flags[k]; if (f) delete f[k]; } else { if (saved) sv().flags[k] = v; if (f) f[k] = v; }
    if (saved) save();
    try { game?.scenes?.triggers?.event?.("flag", { flag: k, value: v }); } catch { /* */ }
  }
  // (at the start: the saved flags back into vil.flags, where the family's and the scenes' code look)
  function boot(game) { const f = game?.vil?.flags; if (f) for (const [k, v] of Object.entries(sv().flags)) f[k] = v; }

  // ---------------------------------------------------------------------------------------------- the context
  const baseOf = (k) => String(k ?? "").split("~")[0];
  function hasItem(game, k) {
    if (!k || !game) return false;
    const pc = game.pc, kk = String(k);
    if (pc?.carrying && (pc.carrying.kind === kk || pc.carrying.variant === kk || baseOf(pc.carrying.kind) === kk)) return true;
    return Boolean(game.inv?.slots?.some((s) => s && (s.kind === kk || baseOf(s.kind) === kk)));
  }
  function weatherOf(vil) {
    const w = vil?.weather?.st; if (!w) return "sun";
    if ((w.snow ?? 0) > 0.3) return "snow";
    if ((w.rain ?? 0) + (w.snow ?? 0) > 0.35) return "rain";
    return (w.wind ?? 0) > 0.6 ? "wind" : "sun";
  }
  function moodOf(game, C) {
    const id = C?.id; if (!id) return "content";
    const m = sv().mood[id]; if (m && m.day === dayOf(game)) return m.m;
    const g = C.lastGift; if (g && game.vil && game.vil.rt - (g.t ?? 0) < 600) return g.when === "love" || g.when === "like" ? "happy" : g.when === "dislike" ? "cross" : "content";
    if (C.n?.face === "sleep") return "tired";
    return "content";
  }
  // the context a condition is tested in: for one speaker (C: a cast member; null for the world), o: { level, talks,
  // hour, weather, … } from the caller or the editor's simulator (anything given wins)
  function ctx(game, C = null, o = {}) {
    const vil = game?.vil, h = o.hour ?? vil?.clock?.hourNow?.() ?? 12;
    let rel = o.level; if (rel == null && C && game?.cast?.rel) { try { rel = game.cast.rel(C.id)?.level; } catch { /* */ } }
    const placeWords = o.where ?? [C?.f ? "indoors" : C?.away ? "away" : "outdoors", C?.block?.where ?? "", C?.f?.floor ?? "", C?.f?.room ?? ""].filter(Boolean).map(words);
    return {
      game, who: C?.id ?? null, hour: h, tod: o.tod ?? todOf(h), weather: o.weather ?? weatherOf(vil), rel: rel ?? 0, talks: o.talks ?? 0,
      where: placeWords, mood: o.mood ?? moodOf(game, C),
      flag: o.flag ?? ((k) => flag(game, k)), item: o.item ?? ((k) => hasItem(game, k)),
      episode: o.episode ?? (() => { try { return game?.episodes?.state?.() ?? null; } catch { return null; } }),
      quest: o.quest ?? ((id) => game?.quests?.status?.(id) ?? { st: "none", step: null }),
    };
  }
  function epIs(cx, e) {
    const st = cx.episode?.() ?? null, s = String(e);
    if (s.startsWith("done:")) return Boolean(st?.done?.includes(s.slice(5)));
    if (!st?.id) return false;
    const [id, beat] = s.split(":");
    if (id !== st.id) return false;
    if (!beat) return true;
    const eps = cx.game?.episodes?.list?.() ?? [], ep = eps.find?.((q) => q.id === id), order = (ep?.beats ?? []).map((b) => b.id ?? b);
    return order.length ? order.indexOf(st.beat) >= order.indexOf(beat) && order.indexOf(beat) >= 0 : st.beat === beat;
  }
  function questIs(cx, q) {
    const [id, want] = String(q).split(":"), s = cx.quest(id) ?? { st: "none" };
    if (!want || want === "active") return s.st === "active";
    if (want === "done") return s.st === "done";
    if (want === "none") return s.st === "none" || !s.st;
    return s.st === "active" && s.step === want;
  }
  const whereIs = (cx, w) => { const k = words(w); return k === "indoors" || k === "outdoors" || k === "away" ? cx.where[0] === k : cx.where.some((p) => p && (p === k || p.includes(k))); };

  // ---------------------------------------------------------------------------------------------- testing a condition
  function test(c, cx) {
    if (!c || typeof c !== "object") return true;
    if (Array.isArray(c)) return c.every((q) => test(q, cx));
    for (const [k, v] of Object.entries(c)) {
      switch (k) {
        case "tod": if (arr(v).length && !arr(v).includes(cx.tod)) return false; break;
        case "weather": if (arr(v).length && !arr(v).some((x) => x === cx.weather || (x === "wet" && (cx.weather === "rain" || cx.weather === "snow")) || (x === "dry" && cx.weather !== "rain" && cx.weather !== "snow"))) return false; break;
        case "flag": if (c.value !== undefined && !Array.isArray(v)) { if (cx.flag(v) !== c.value) return false; } else if (!arr(v).every((f) => Boolean(cx.flag(f)))) return false; break;
        case "not": if (arr(v).some((f) => Boolean(cx.flag(f)))) return false; break;
        case "episode": if (arr(v).length && !arr(v).some((e) => epIs(cx, e))) return false; break;
        case "rel": { const [a, b] = Array.isArray(v) ? v : v && typeof v === "object" ? [v.min, v.max] : [v, null]; if (a != null && cx.rel < a) return false; if (b != null && cx.rel > b) return false; break; }
        case "where": if (arr(v).length && !arr(v).some((w) => whereIs(cx, w))) return false; break;
        case "item": if (!arr(v).every((x) => cx.item(x))) return false; break;
        case "noItem": if (arr(v).some((x) => cx.item(x))) return false; break;
        case "mood": if (arr(v).length && !arr(v).includes(cx.mood)) return false; break;
        case "quest": if (!arr(v).every((q) => questIs(cx, q))) return false; break;
        case "talks": if ((cx.talks ?? 0) < Number(v)) return false; break;
        case "chance": if (cx.noChance ? Number(v) <= 0 : Math.random() > Number(v)) return false; break;
        case "all": if (!arr(v).every((q) => test(q, cx))) return false; break;
        case "any": if (arr(v).length && !arr(v).some((q) => test(q, cx))) return false; break;
        case "none": if (arr(v).some((q) => test(q, cx))) return false; break;
        default: break;   // (value goes with flag; unknown keys are the editor's lint's business)
      }
    }
    return true;
  }
  const condOf = (line) => (line?.if && typeof line.if === "object" && Object.keys(line.if).length ? line.if : null);
  const allows = (line, cx) => test(condOf(line), cx);
  function describe(c) {
    if (!c || typeof c !== "object" || !Object.keys(c).length) return "any time";
    const out = [];
    for (const [k, v] of Object.entries(c)) {
      if (k === "value") continue;
      if (k === "all" || k === "any" || k === "none") { out.push((k === "any" ? "either " : k === "none" ? "never " : "") + arr(v).map(describe).join(k === "any" ? " or " : " and ")); continue; }
      out.push(COND[k]?.say ? COND[k].say(v, c) : `${k} ${JSON.stringify(v)}`);
    }
    return out.join(" · ");
  }

  // ---------------------------------------------------------------------------------------------- chats
  const chatKey = (who, id) => who + ":" + id;
  const timesDone = (who, id) => sv().chats[chatKey(who, id)] ?? 0;
  // the chat to run now, if any: the bank's own and the quests' (game.quests.chats(who)); the highest priority whose
  // conditions hold; a chat with no conditions plays now and then (chance 0.35) so small talk still comes round
  function chatFor(game, C, cx, bank) {
    const who = C?.id; if (!who) return null;
    const list = [...(bank?.chats ?? []), ...(game?.quests?.chats?.(who) ?? [])].filter((ch) => ch && ch.nodes && Object.keys(ch.nodes).length);
    list.sort((a, b) => (b.priority ?? (condOf(b) ? 1 : 0)) - (a.priority ?? (condOf(a) ? 1 : 0)));
    for (const ch of list) {
      if (ch.once && timesDone(who, ch.id)) continue;
      if (!test(condOf(ch), cx)) continue;
      const p = ch.chance ?? (condOf(ch) ? 1 : 0.35);
      if (Math.random() >= p) continue;
      return ch;
    }
    return null;
  }
  const readT = (t) => clamp(1.2 + String(t ?? "").length * 0.05, 1.4, 4.2);
  // runs inside the cast's talk script (a generator: numbers are seconds to wait, a function waits until it's true).
  // H (from the cast): { speak(q) → generator, pipSay(text, mood), rel(n), setAct(act), name }
  function* runChat(game, C, chat, H = {}) {
    const nodes = chat.nodes ?? {}, ids = Object.keys(nodes);
    let id = chat.start && nodes[chat.start] ? chat.start : ids[0], guard = 0, after = [];
    const cxNow = () => ctx(game, C, H.ctx ?? {});
    while (id && guard++ < 60) {
      const nd = nodes[id]; if (!nd) break;
      if (condOf(nd) && !test(nd.if, cxNow())) { id = nd.else ?? null; continue; }
      if (nd.text) {
        if (nd.who === "pip") { H.pipSay?.(nd.text, nd.mood ?? "happy"); yield readT(nd.text); }
        else if (H.speak) yield* H.speak({ text: nd.text, mood: nd.mood ?? "warm", id: nd.id ?? id });
      }
      after = after.concat(apply(game, nd.effects, C, H));
      const cx = cxNow(), ch = (nd.choices ?? []).filter((q) => q && q.text && test(condOf(q), cx));
      if (ch.length) {
        const res = { i: -1 };
        const ui = choose(game, ch.map((q) => q.text), C, (i) => { res.i = i; });
        yield () => res.i >= 0 || !C?.n?.attention || ui.closed;
        ui.close();
        if (res.i < 0) return;
        const q = ch[res.i];
        H.pipSay?.(q.text, q.mood ?? "happy"); yield readT(q.text);
        after = after.concat(apply(game, q.effects, C, H));
        id = q.to ?? null; continue;
      }
      id = nd.next ?? null;
    }
    sv().chats[chatKey(C?.id ?? "?", chat.id ?? "chat")] = timesDone(C?.id ?? "?", chat.id ?? "chat") + 1; save();
    // (a scene asked for by the chat: once the talk has wound down)
    for (const f of after) setTimeout(f, 1600);
  }

  // ---------------------------------------------------------------------------------------------- effects
  function giveItem(game, kind, n = 1) {
    V.Inventory?.ensure?.(kind);
    for (let i = 0; i < n; i++) if (!game.inv?.add?.(kind, 1)) game.inv?.spawn?.(kind, (game.pc?.x ?? 0) + 8, (game.pc?.y ?? 0) + 4);
    game.inv?.render?.();
  }
  function takeItem(game, kind, n = 1) {
    let took = 0; const inv = game.inv, pc = game.pc;
    for (let i = 0; i < n; i++) {
      if (pc?.carrying && (pc.carrying.kind === kind || baseOf(pc.carrying.kind) === kind)) { const o = pc.carrying; pc.carrying = null; try { game.world?.remove?.(o.id); } catch { /* */ } took++; continue; }
      const j = inv?.slots?.findIndex((s) => s && (s.kind === kind || baseOf(s.kind) === kind)) ?? -1;
      if (j < 0) break; inv.take(j); took++;
    }
    inv?.render?.(); return took;
  }
  // → a list of things to do once the talk is over (scenes)
  function apply(game, effects, C = null, H = {}) {
    const later = [];
    for (const e of arr(effects)) {
      if (!e || typeof e !== "object") continue;
      try {
        switch (e.do) {
          case "flag": setFlag(game, e.flag, e.value === undefined ? true : e.value, e.saved !== false); break;
          case "give": if (e.item) giveItem(game, e.item, Math.max(1, e.n ?? 1)); break;
          case "take": if (e.item) takeItem(game, e.item, Math.max(1, e.n ?? 1)); break;
          case "rel": if (H.rel) H.rel(Number(e.n ?? 1)); else game.quests?.relLater?.(e.who ?? C?.id, Number(e.n ?? 1)); break;
          case "mood": if (C?.id || e.who) { sv().mood[e.who ?? C.id] = { m: e.mood ?? "happy", day: dayOf(game) }; save(); } break;
          case "scene": if (e.id) later.push(() => { try { game.scenes?.play?.(e.id); } catch (er) { console.warn("dialogue scene", er); } }); break;
          case "quest": game.quests?.op?.(e.quest, e.op ?? "start", e.step, { C, H }); break;
          case "xp": game.progress?.add?.(Number(e.n ?? 1), e.why ?? "a kind deed"); break;
          case "blueprint": if (e.id) game.tailor?.learn?.(e.id); break;
          case "say": if (e.text) (H.pipSay ?? ((t, m) => game.pc?.say?.(t, m)))(e.text, e.mood ?? "happy"); break;
          default: break;
        }
      } catch (er) { console.warn("dialogue effect", e, er); }
    }
    return later;
  }

  // ---------------------------------------------------------------------------------------------- Pip's replies (the menu)
  const CSS = `.vd-choices{position:absolute;left:50%;bottom:7%;transform:translateX(-50%);z-index:40;min-width:240px;max-width:min(78%,520px);background:#fbf3dc;border:2px solid #1d1630;border-radius:12px;box-shadow:0 4px 0 #1d1630;padding:8px 10px 9px;font:600 14px/1.3 system-ui,"Segoe UI",sans-serif;color:#1d1630;animation:vdIn .18s ease-out}
.vd-choices .vd-h{display:flex;align-items:center;gap:6px;font-size:12px;color:#7a5a3a;margin:0 2px 5px;letter-spacing:.02em}
.vd-choices .vd-h i{display:inline-block;width:14px;height:14px;border-radius:50%;background:#f2c88a;border:2px solid #1d1630;box-shadow:inset -2px -2px 0 #e0a35e}
.vd-choices button{display:flex;gap:8px;align-items:baseline;width:100%;text-align:left;background:#fffaf0;border:1.5px solid #c9b48a;border-radius:8px;padding:6px 9px;margin:3px 0;font:inherit;color:inherit;cursor:pointer}
.vd-choices button b{display:inline-block;min-width:18px;height:18px;border-radius:5px;background:#1d1630;color:#fbf3dc;font-size:11px;text-align:center;line-height:18px}
.vd-choices button.on,.vd-choices button:hover{background:#ffe9b8;border-color:#1d1630}
@keyframes vdIn{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}
@media (prefers-reduced-motion:reduce){.vd-choices{animation:none}}`;
  function choose(game, texts, C, onPick) {
    const doc = root.document, host = game?.overlay ?? doc?.getElementById?.("ov") ?? doc?.body;
    const ui = { closed: false, close() { if (ui.closed) return; ui.closed = true; clearInterval(ui.timer); root.removeEventListener?.("keydown", key, true); box?.remove(); } };
    if (!doc || !host) { onPick(0); ui.closed = true; return ui; }
    if (!doc.getElementById("vd-css")) { const s = doc.createElement("style"); s.id = "vd-css"; s.textContent = CSS; doc.head.appendChild(s); }
    doc.querySelectorAll(".vd-choices").forEach((x) => x.remove());   // (one menu at a time)
    const box = doc.createElement("div"); box.className = "vd-choices"; box.setAttribute("role", "menu"); box.setAttribute("aria-label", "What does Pip say?");
    const head = doc.createElement("div"); head.className = "vd-h"; head.innerHTML = "<i></i>"; head.append("What does Pip say?"); box.appendChild(head);
    let sel = 0;
    const btns = texts.slice(0, 4).map((t, i) => { const b = doc.createElement("button"); b.type = "button"; b.setAttribute("role", "menuitem"); const k = doc.createElement("b"); k.textContent = String(i + 1); b.append(k, String(t)); b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); pick(i); }); b.addEventListener("pointerenter", () => mark(i)); box.appendChild(b); return b; });
    const mark = (i) => { sel = i; btns.forEach((b, j) => b.classList.toggle("on", j === i)); };
    const pick = (i) => { if (ui.closed) return; ui.close(); onPick(i); };
    function key(e) {
      if (ui.closed || e.type !== "keydown") return;
      const d = /^(Digit|Numpad)([1-9])$/.exec(e.code ?? "");
      let hit = true;
      if (d && +d[2] <= btns.length) pick(+d[2] - 1);
      else if (e.code === "ArrowUp" || e.code === "KeyW") mark((sel + btns.length - 1) % btns.length);
      else if (e.code === "ArrowDown" || e.code === "KeyS") mark((sel + 1) % btns.length);
      else if (e.code === "Enter" || e.code === "Space" || e.code === "KeyE") pick(sel);
      else hit = false;
      if (hit) { e.preventDefault(); e.stopImmediatePropagation(); }
    }
    root.addEventListener?.("keydown", key, true);
    mark(0); host.appendChild(box);
    // (the talk ended some other way: Pip walked off, a scene took the stage): the menu goes with it
    ui.timer = setInterval(() => { if (C?.n && !C.n.attention) { ui.close(); } }, 250);
    ui.box = box; ui.pick = pick;
    return ui;
  }

  V.Dialogue = { test, allows, describe, ctx, chatFor, runChat, apply, choose, flag, setFlag, boot, hasItem, giveItem, takeItem, todOf, COND, EFFECTS, condOf,
    state: () => JSON.parse(JSON.stringify(sv())), reset: () => { S = { v: 1, flags: {}, chats: {}, mood: {} }; save(); }, KEY };
})(typeof window !== "undefined" ? window : globalThis);
