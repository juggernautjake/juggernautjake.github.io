// Pip's Homestead: what the map editor's interaction panel asks of a placed piece (tools/map-editor/PLAN.md §9.4, P10.5),
// in the game: an action's REQUIREMENTS, its RESULTS, and NPCs using interactables from their schedules.
// The first action of a piece decides E (as before: shared/village-building-run.js routes it); this file only gates it
// and adds what happens after, through two small hooks in shared/village-house.js (labelOf / use: "Village.Interact").
//
//   needs:  { item: "<kind>", take: true (used up), flag: "<name>" | "!<name>", time: "day" | "night" | "morning" |
//             "afternoon" | "evening" | "HH:MM-HH:MM", state: "<the piece's state>", line: "what Pip says when it isn't
//             met", hide: true (no prompt at all until it's met) }
//   result: { state: "<state>" (the piece shows it from now on), give: "<kind>" | { kind, n } (item: the same), take:
//             "<kind>", flag: "<name>" (set), unflag: "<name>", line: "Pip says", sound: "<sfx>", scene: "<cutscene id>" }
//   Flags: the building's own (localStorage "pip-building-flags", as the documents and locks use), and the story's
//   (game.vil.flags) are both read; results set the building's.
//   NPC use (interact.npc: { use: true, who: ["mom", "ch_…"] (empty: anyone), as: "chore:fire" | "sit" | … }) and the
//   instance's npcUse ≠ false: a cast member's schedule block with `use: "<object id>"` (shared/village-cast.js: target /
//   activity) walks to the piece's use spot and uses it: a chair → sits in it (its seat), a stove or hearth → lights or
//   tends its fire (Village.Fire), anything else → its action's results run (a state, a sound, a flag) with "who".
//   Village.Interact = { install(game, house), gate(it, house, game) → null | { ok, label?, line?, hide }, after(it, ok),
//     check(needs, ctx), run(result, ctx), npcSpot(who, objectId) → { floor, x, y, face, it, seat, run(who) } | null,
//     list(), log }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const ls = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const FLAGS = "pip-building-flags";
  const S = { game: null, house: null, acts: new Map(), npc: new Map(), log: [] };   // (acts: item → its first action with needs / result)
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const note = (m) => { S.log.push(m); if (S.log.length > 40) S.log.shift(); };

  // ---- the flags, the clock, the satchel
  const flagOn = (name) => { const f = ls.get(FLAGS, {}) ?? {}; return Boolean(f[name]) || Boolean(S.game?.vil?.flags?.[name]); };
  const setFlag = (name, on = true) => { const f = ls.get(FLAGS, {}) ?? {}; if (on) f[name] = f[name] ?? Date.now(); else delete f[name]; ls.set(FLAGS, f); };
  const hour = () => { try { return S.game.vil.clock.hourNow(); } catch { return 12; } };
  function timeOk(spec) {
    if (!spec) return true;
    const h = hour(), dark = S.game?.vil?.clock?.st?.dark ?? (h < 6 || h >= 20 ? 0.8 : 0);
    switch (String(spec).toLowerCase()) {
      case "day": return dark < 0.4; case "night": return dark >= 0.4;
      case "morning": return h >= 5 && h < 12; case "afternoon": return h >= 12 && h < 17; case "evening": return h >= 17 && h < 21;
    }
    const m = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(String(spec).trim()); if (!m) return true;
    const a = +m[1] + m[2] / 60, b = +m[3] + m[4] / 60;
    return a <= b ? h >= a && h < b : h >= a || h < b;
  }
  const slots = () => S.game?.inv?.slots ?? [];
  const hasItem = (k) => slots().some((s) => s && s.kind === k);
  function takeItem(k) { const i = slots().findIndex((s) => s && s.kind === k); if (i < 0) return false; S.game.inv.take(i); return true; }
  const itemName = (k) => V.Inventory?.ITEMS?.[k]?.name ?? String(k).replace(/_/g, " ");
  const stateNow = (it, house) => (typeof it.st === "function" ? it.st(house.ctx()) : it.st ?? null);

  // ---- requirements: null (met) or what's missing
  function check(needs, ctx = {}) {
    if (!needs) return null;
    if (needs.item && !hasItem(needs.item)) return { why: "item", line: needs.line || pick([`I need ${/^[aeiou]/i.test(itemName(needs.item)) ? "an" : "a"} ${itemName(needs.item)}.`, `Hmm… I'll need ${itemName(needs.item)} for that.`]) };
    if (needs.flag) { const neg = String(needs.flag).startsWith("!"), n = String(needs.flag).replace(/^!/, ""); if (flagOn(n) === neg) return { why: "flag", line: needs.line || "Not yet…" }; }
    if (needs.time && !timeOk(needs.time)) return { why: "time", line: needs.line || (/night/.test(needs.time) ? "Not till it's dark." : /day|morning/.test(needs.time) ? "Not now. In the daytime." : "Not now… later.") };
    if (needs.state && ctx.it && ctx.house) { const st = stateNow(ctx.it, ctx.house); if (st !== needs.state) return { why: "state", line: needs.line || "Not like this…" }; }
    return null;
  }
  // ---- results
  function run(result, ctx = {}) {
    if (!result) return;
    const game = S.game, who = ctx.who ?? "pip", it = ctx.it, at = ctx.at ?? (game ? { x: game.pc.x, y: game.pc.y } : null);
    if (result.state && it) it.st = result.state;
    const give = result.give ?? result.item;
    if (give && who === "pip" && game?.inv) { const g = typeof give === "object" ? give : { kind: give, n: 1 }; const got = game.inv.add(g.kind, Math.max(1, g.n ?? 1)); if (got) game.audio?.sfx?.("pocket", { ...at, k: 0.5 }); }
    if (result.take && who === "pip") takeItem(result.take);
    if (result.flag) setFlag(result.flag, true);
    if (result.unflag) setFlag(result.unflag, false);
    if (result.sound && at) game?.audio?.sfx?.(result.sound, { ...at, k: 0.5 });
    if (result.line) { if (who === "pip") game?.pc?.say?.(result.line, "happy"); else game?.vil?.say?.(who, result.line, "happy", 2); }
    if (result.scene && who === "pip") setTimeout(() => { try { game?.scenes?.play?.(result.scene); } catch (e) { console.warn("interact: scene", e); } }, 300);
    note({ t: game?.t ?? 0, who, it: it?.id, result });
  }

  // ---- the hooks (village-house.js labelOf / use)
  // gate: called before the piece's own label / use. null = nothing to do here (no needs); { ok: false, label, line, hide }
  function gate(it, house, game) {
    const A = S.acts.get(it); if (!A?.needs) return null;
    const miss = check(A.needs, { it, house, game });
    return miss ? { ok: false, hide: Boolean(A.needs.hide), line: miss.line, why: miss.why } : { ok: true };
  }
  // the label: what the piece would say anyway; hidden while unmet when needs.hide
  function label(it, house, game, base) { const g = gate(it, house, game); if (g && !g.ok && g.hide) return null; return base; }
  // use: unmet → Pip says why (and E is used up); met → the piece's own use, then the results (and the item used up)
  function use(it, house, game, base) {
    const A = S.acts.get(it);
    if (!A) return base();
    const g = gate(it, house, game);
    if (g && !g.ok) { game.pc?.say?.(g.line, "neutral"); note({ t: game.t, who: "pip", it: it.id, refused: g.why }); return true; }
    const r = base();
    if (r !== false) { if (A.needs?.take && A.needs.item) takeItem(A.needs.item); run(A.result, { it, who: "pip", house }); }
    return r;
  }

  // ---- NPC use from the schedule (shared/village-cast.js)
  function npcSpot(who, id) {
    const house = S.house; if (!house) return null;
    const q = S.npc.get(id) ?? [...S.npc.values()].find((x) => x.label && x.label.toLowerCase() === String(id).toLowerCase());
    if (!q) return null;
    const N = q.npc ?? {};
    if (N.who?.length && !N.who.includes(who)) return null;
    const it = house.itemById?.(q.floor, q.id); if (!it) return null;
    const sp = house.useSpot?.(q.id, q.floor) ?? { x: it.x, y: (it.y ?? 0) + 8, face: "N" };
    const F = house.FLOORS[q.floor], seat = (F.seats ?? []).find((s) => s.item === q.id) ?? null;
    return { floor: q.floor, x: sp.x, y: sp.y, face: sp.face ?? "N", it, seat, as: N.as ?? null, id: q.id,
      run: (w = who) => {
        const fire = it._fire && V.Fire?.get?.(it._fire);
        let did = null;
        if (fire) { const st = V.Fire.state(it._fire); did = V.Fire.act(it._fire, st === "cold" || st === "ash" ? "light" : "tend", w); }
        if (q.result) run(q.result, { it, who: w, house, at: { x: house.origin(q.floor).x + sp.x, y: house.origin(q.floor).y + sp.y } });
        note({ t: S.game?.t ?? 0, who: w, it: q.id, npc: true, did }); return did ?? true;
      } };
  }

  // ---- install: every placed piece's first action with needs or results; every piece NPCs may use
  function install(game, house) {
    S.game = game; S.house = house; S.acts = new Map(); S.npc = new Map();
    const doc = V.BuildingRun?.doc;
    house.FLOORS.forEach((F, fi) => {
      const src = F?._src; if (!src) return;
      for (const o of src.objects ?? []) {
        const it = house.itemById?.(fi, o.id); if (!it) continue;
        const a = (o.interact?.actions ?? []).find(Boolean);
        if (a && (a.needs || a.result) && o.interactable !== false) S.acts.set(it, { needs: clean(a.needs), result: clean(a.result), id: o.id });
        if (o.interact?.npc?.use && o.npcUse !== false) S.npc.set(o.id, { id: o.id, floor: fi, npc: o.interact.npc, result: clean(a?.result), label: o.label ?? null });
      }
    });
    void doc;
    return S;
  }
  const clean = (o) => { if (!o || typeof o !== "object") return null; const q = {}; for (const [k, v] of Object.entries(o)) if (v != null && v !== "") q[k] = v; return Object.keys(q).length ? q : null; };
  // (installed with the building's runtime, as shared/village-effects.js is)
  const BR = V.BuildingRun;
  if (BR?.install && !BR.install._ia) { const i0 = BR.install; BR.install = Object.assign(function (game, house) { const r = i0.call(this, game, house); try { install(game, house); } catch (e) { console.warn("interact: not running", e); } return r; }, { _ia: true, _fx: i0._fx }); }

  V.Interact = { install, gate, label, use, check, run, npcSpot, timeOk, flagOn, setFlag,
    list: () => ({ acts: [...S.acts.values()].map((a) => ({ id: a.id, needs: a.needs, result: a.result })), npc: [...S.npc.values()].map((q) => ({ id: q.id, floor: q.floor, who: q.npc?.who ?? [], as: q.npc?.as ?? null })) }), get log() { return S.log; } };
})(typeof window !== "undefined" ? window : globalThis);
