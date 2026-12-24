// Pip's Homestead: classes and traits in the game (creator PLAN §27.6–§27.8, phase C43.5). A character's classes and
// traits ("pip-class", "pip-trait": assets/classes, assets/traits, bundled in Village.CombatMoves by the combat bundler)
// stacked by ONE set of rules (the code between BEGIN TWIN and END TWIN is tools/creator/shared/classes/stack.mjs,
// copied here by tools/creator/shared/combat/bundle.mjs: the suite and the game can't disagree), then put to work:
//   WHO HAS WHAT: a cast member's own file (classes, traits, resolutions, overrides: C11's cast loads them by id), the
//     family's file (assets/classes/_family.json: Pip, Mom and GrandPip have none of their own; empty until the owner
//     gives one), the actor itself (an arena or test target: A.classes / A.traits), and assign(who, …) (the dev console,
//     the tests; dev mode keeps the suite's edits in localStorage "pip-classes-live" like the move sets').
//   THE ACT LOOKUP: a trait's locomotion (a limp: walk → tr_limp_walk at the walker's own gait phase, so the feet never
//     slide; × 0.8 speed) and any animation override (act → action), in both styles: 3D wraps Pip.FamilyAnim.pose (after
//     the Action Studio's own wrap), 2D wraps OldNPC.frame. Speed: n.speed = their own × the gait's × the buffs (a song),
//     × 0.7 while chilled. Fears (afraid of fire: a cower and a word near a flame), auras (glowing: a soft light).
//   RESISTANCES AND STATS: coreFor(actor, core) for the combat runtime's hits and burns (fire-weak: −1 level, fire burns
//     harder); null for anyone with no class or trait, so every hit is exactly as before.
//   MOVE SETS: a class's own ({ when: "type:staff", set }) become binding rules scoped to the class (rulesFor).
//   THE SPECIAL KEY: a class's keys.special ability on K (Pip.Controller.hooks.special), when he has one.
//   Mana stays hidden in the HUD (O73): the Settings switch "Mana bar (testing)" shows it.
//   CONFLICTS (C45): the detector's twin (tools/creator/shared/classes/conflicts.mjs) for the load check: a blocking one
//     nobody resolved falls back to the first class's value and is logged once; conflicts(who); `class conflicts <who>`.
//   Village.Classes = { install, tick, lib(), assignOf(who), assign(who, a, persist), resolved(who, ctx), classesOf(who),
//     traitsOf(who), viewOf(who), why(who, path), coreFor(actor, core), rulesFor(classes), overrideFor(n), specialKey(pc, it),
//     walkTo(who, place), liveAbilities(), setLive(o), stats(), RULES, CAPS, resolve, flatten, effective }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.Classes) return;
  const Pip = () => root.Pip;

  // (generated: tools/creator/shared/classes/stack.mjs; run node tools/creator/shared/combat/bundle.mjs after editing it)
  // ---- BEGIN TWIN
  const RULES = {
    "stats.add": { rule: "add", words: "added together, then kept within the band" },
    "stats.mult": { rule: "multiply", words: "multiplied together, then kept within × 0.5 … × 1.5" },
    "stats.min": { rule: "max", words: "the highest of the minimums" },
    "stats.max": { rule: "min", words: "the lowest of the maximums" },
    resist: { rule: "add", words: "levels added (−2 … +3); immune wins" },
    abilities: { rule: "union", words: "all of them" },
    itemActions: { rule: "union", words: "all of them; one per thing in hand and role" },
    "equipment.allow": { rule: "union", words: "all of them (deny beats allow)" },
    "equipment.deny": { rule: "union", words: "all of them, and deny beats allow" },
    "equipment.require": { rule: "union", words: "all of them" },
    "equipment.proficient": { rule: "union", words: "all of them" },
    movesets: { rule: "exclusive", words: "one per thing in hand" },
    anims: { rule: "exclusive", words: "one per act" },
    locomotion: { rule: "exclusive", words: "one way of walking" },
    fears: { rule: "union", words: "all of them" },
    auras: { rule: "exclusive", words: "all of them, one per slot" },
    behaviour: { rule: "exclusive", words: "one" },
    "speech.style": { rule: "exclusive", words: "one" },
    faction: { rule: "exclusive", words: "one" },
    traits: { rule: "union", words: "all of them, minus the ones that exclude each other" },
    keys: { rule: "exclusive", words: "one per key" },
    affinity: { rule: "union", words: "all of them" },
    fumble: { rule: "max", words: "the highest" },
  };
  const CAPS = { add: { hp: [-40, 60], stamina: [-40, 60], mana: [-30, 120], armour: [-3, 4], speed: [-20, 20], strength: [-2, 3], perception: [-6, 8] }, mult: [0.5, 1.5], resist: [-2, 3],
    range: { hp: [1, 5000], stamina: [0, 300], mana: [0, 300], armour: [0, 10], speed: [0, 300], strength: [1, 10], perception: [0, 30] } };
  const STAT_ALIAS2 = { hpMax: "hp", mpMax: "mana", staminaMax: "stamina", armor: "armour" };
  const TWIN_KIND = { movesets: "K1", itemActions: "K2", traits: "K3", resist: "K4", locomotion: "K5", equipment: "K6", stats: "K7", keys: "K8", anims: "K9", behaviour: "K10", auras: "K11", speech: "K12", faction: "K13" };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const clampTo = (v, [a, b]) => Math.max(a, Math.min(b, v));
  const isO = (v) => v != null && typeof v === "object" && !Array.isArray(v);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const tagHas = (tags, v) => { const s = String(v ?? ""); return (tags ?? []).some((t) => t === s || String(t).slice(String(t).indexOf(":") + 1) === s); };
  // is a trait's condition true now? ctx = { night, rain, hp (0…1), holding: { tags } }
  function activeWhen(when, ctx = {}) {
    const w = when ?? "always";
    if (w === "always") return true;
    if (w === "night") return Boolean(ctx.night);
    if (w === "day") return !ctx.night;
    if (w === "wounded") return (ctx.hp ?? 1) < 0.3;
    if (w === "rain") return Boolean(ctx.rain);
    if (String(w).startsWith("holding:")) return tagHas(ctx.holding?.tags ?? [], String(w).slice(8)) || ctx.holding?.cat === String(w).slice(8);
    return false;
  }
  // the classes in order, nested ones flattened: a class first, then the ones it includes (each once; a loop is cut)
  function flatten(ids, classes = {}) {
    const out = [], seen = new Set();
    const walk = (id, path) => {
      if (seen.has(id) || path.includes(id)) return; const doc = classes[id]; if (!doc) { out.push({ id, doc: null, path: [...path, id], missing: true }); seen.add(id); return; }
      seen.add(id); out.push({ id, doc, path: [...path, id] });
      for (const k of doc.includes ?? []) walk(k, [...path, id]);
    };
    for (const id of ids ?? []) walk(id, []);
    return out;
  }
  const nameOf = (doc, id) => doc?.name ?? id;
  // the resolved view of a character: character = { id, classes: [], traits: [], resolutions: [], overrides: {} };
  // lib = { classes: {id: doc}, traits: {id: doc}, pairs: { rules: [{ classes: [a, b], path, choice }] } }
  function resolve(character = {}, lib = {}, ctx = {}) {
    const CL = lib.classes ?? {}, TR = lib.traits ?? {}, F = {}, conflicts = [], sources = [];
    const flat = flatten(character.classes ?? [], CL);
    for (const q of flat) sources.push({ layer: "classes", kind: "class", id: q.id, label: nameOf(q.doc, q.id), via: q.path.map((k) => nameOf(CL[k], k)).join(" → "), doc: q.doc, active: Boolean(q.doc), missing: Boolean(q.missing) });
    // (C45) the resolutions, in their layers: a class's own (a "Battle-mage" made from one), the pairs', the character's
    const has0 = new Set(flat.map((q) => q.id));
    const RES = [
      ...flat.flatMap((q) => (q.doc?.resolutions ?? []).map((p) => ({ ...p, layer: "pairs", label: "the " + nameOf(q.doc, q.id) + " class's choice", by: "class" }))),
      ...(lib.pairs?.rules ?? []).filter((p) => (p.classes ?? []).length && p.classes.every((k) => has0.has(k))).map((p) => ({ ...p, layer: "pairs", label: "the pair's resolution", by: "pair" })),
      ...(character.resolutions ?? []).map((p) => ({ ...p, layer: "resolutions", label: "their resolution", by: "character" })),
    ].map((p) => ({ ...p, path: p.path ?? p.conflict, choice: String(p.choice ?? "").replace(/^pick:/, "") }));
    const resFor = (path) => { let r = null; for (const p of RES) if (p.path === path) r = p; return r; };   // (the last layer's word)
    // the traits: the classes' own (in class order), then the character's own; minus exclusions (a resolution may take
    // some away and add a new one: an AI's "scorched" in place of fire-weak and fire-immune)
    const drop = new Set(RES.flatMap((p) => p.traits?.remove ?? [])), want = [];
    for (const q of flat) for (const t of q.doc?.traits ?? []) want.push({ id: t, from: "class " + nameOf(q.doc, q.id), fromId: q.id });
    for (const t of character.traits ?? []) want.push({ id: t, from: "their own", fromId: character.id ?? null });
    for (const p of RES) for (const t of p.traits?.add ?? []) want.push({ id: t, from: p.label, fromId: p.by });
    const kept = [];
    for (const w of want) {
      if (kept.some((k) => k.id === w.id) || drop.has(w.id)) continue;
      const doc = TR[w.id];
      const clash = doc ? kept.find((k) => (doc.excludes ?? []).includes(k.id) || (TR[k.id]?.excludes ?? []).includes(w.id)) : null;
      if (clash) {
        const path = `traits[${clash.id}+${w.id}]`, rs = resFor(path) ?? resFor(`traits[${w.id}+${clash.id}]`), a = nameOf(TR[clash.id], clash.id), b = nameOf(doc, w.id);
        const c = { kind: "K3", path, text: `${a} and ${b} can't go together: ${a} is kept`, sources: [clash.id, w.id], kept: clash.id, blocking: true };
        if (rs) { c.resolved = rs.by; if (rs.choice === w.id) { kept.splice(kept.indexOf(clash), 1, w); c.kept = w.id; } else if (rs.choice === "disable") { kept.splice(kept.indexOf(clash), 1); c.kept = null; } }
        conflicts.push(c); continue;
      }
      kept.push(w);
    }
    for (const w of kept) { const doc = TR[w.id]; const on = doc ? activeWhen(doc.when, ctx) : false; sources.push({ layer: "traits", kind: "trait", id: w.id, label: nameOf(doc, w.id), via: w.from, doc: doc ?? null, active: Boolean(doc) && on, when: doc?.when ?? "always", missing: !doc }); }
    // ---- each field by its rule
    const rec = (path, rule) => (F[path] ??= { path, rule: rule.rule, words: rule.words, value: undefined, sources: [], won: null, layer: null });
    const note = (path, rule, s, value, verdict) => { const r = rec(path, rule); r.sources.push({ layer: s.layer, id: s.id, label: s.label, via: s.via, value, verdict }); return r; };
    const live = sources.filter((s) => s.doc);
    for (const s of live) {
      const d = s.doc;
      if (!s.active) { note("traits", RULES.traits, s, s.id, "only when"); continue; }
      // stats
      for (const part of ["add", "mult", "min", "max"]) for (const [k0, v] of Object.entries(d.stats?.[part] ?? {})) {
        const k = STAT_ALIAS2[k0] ?? k0, path = `stats.${part}.${k}`, R = RULES["stats." + part], r = rec(path, R);
        if (part === "add") r.value = (r.value ?? 0) + v; else if (part === "mult") r.value = (r.value ?? 1) * v; else if (part === "min") r.value = Math.max(r.value ?? -Infinity, v); else r.value = Math.min(r.value ?? Infinity, v);
        note(path, R, s, v, r.sources.length ? "stacks" : "stacks");
      }
      // resistances: resist (+), weak (−), immune
      for (const [t, lv] of Object.entries(d.resist ?? {})) { const r = note("resist." + t, RULES.resist, s, +lv, "stacks"); if (r.value !== "immune") r.value = (r.value ?? 0) + lv; }
      for (const [t, lv] of Object.entries(d.weak ?? {})) { const r = note("resist." + t, RULES.resist, s, -lv, "stacks"); if (r.value !== "immune") r.value = (r.value ?? 0) - lv; else conflicts.push({ kind: "K4", path: "resist." + t, text: `${s.label} is weak to ${t}, but another source is immune: immune wins`, sources: [r.won, s.id], kept: r.won, blocking: true }); }
      for (const t of d.immune ?? []) { const r = rec("resist." + t, RULES.resist); const weakFrom = r.sources.find((q) => q.value < 0); r.value = "immune"; r.won = s.id; note("resist." + t, RULES.resist, s, "immune", "won"); if (weakFrom) conflicts.push({ kind: "K4", path: "resist." + t, text: `${s.label} is immune to ${t} and ${weakFrom.label} is weak to it: immune wins`, sources: [s.id, weakFrom.id], kept: s.id, blocking: true }); }
      // unions
      const union = (path, list) => { if (!list?.length) return; const r = rec(path, RULES[path]); r.value = [...(r.value ?? [])]; for (const x of list) if (!r.value.some((y) => same(y, x))) r.value.push(x); note(path, RULES[path], s, list, "stacks"); };
      union("abilities", d.abilities); union("affinity", typeof d.affinity === "string" ? [d.affinity] : d.affinity);
      for (const k of ["allow", "deny", "require", "proficient"]) union("equipment." + k, d.equipment?.[k]);
      if (d.fears?.length) union("fears", d.fears.map((f) => ({ ...f, from: s.id })));
      // exclusive fields: the first source wins; a different later value is a conflict
      const excl = (path, value, kindKey, text) => {
        if (value == null || value === "" || (isO(value) && !Object.keys(value).length)) return;
        const r = rec(path, RULES[path.split(/[.[]/)[0]] ?? RULES[path] ?? { rule: "exclusive", words: "one" });
        if (r.value === undefined) { r.value = value; r.won = s.id; r.layer = s.layer; note(path, r, s, value, "won"); return; }
        if (same(r.value, value)) { note(path, r, s, value, "agrees"); return; }
        note(path, r, s, value, "shadowed");
        const first = r.sources.find((q) => q.verdict === "won");
        conflicts.push({ kind: TWIN_KIND[kindKey] ?? "K", path, text: text(first?.label ?? "?", s.label), sources: [r.won, s.id], kept: r.won, blocking: kindKey !== "auras" && kindKey !== "speech" });
      };
      for (const m of d.movesets ?? []) excl(`movesets[${m.when}]`, m.set, "movesets", (a, b) => `${a} and ${b} both say which move set goes with ${m.when.replace(/^[a-z]+:/, "")} in hand`);
      for (const m of d.itemActions ?? []) excl(`itemActions[${m.when}/${m.role ?? "use"}]`, m.actions, "itemActions", (a, b) => `${a} and ${b} both give an action for ${m.when.replace(/^[a-z]+:/, "")} (${m.role ?? "use"})`);
      for (const [act, a] of Object.entries(d.anims ?? {})) excl(`anims.${act}`, a, "anims", (x, y) => `${x} and ${y} both change what plays for "${act}"`);
      if (d.locomotion) excl("locomotion", d.locomotion, "locomotion", (x, y) => `${x} and ${y} both change how they walk`);
      for (const a of d.auras ?? []) excl(`auras[${a.slot}]`, { ...a, from: s.id }, "auras", (x, y) => `${x} and ${y} both put a ${a.slot} aura on them`);
      if (d.behaviour) excl("behaviour", d.behaviour, "behaviour", (x, y) => `${x} and ${y} want them to behave differently`);
      if (d.speech?.style) excl("speech.style", d.speech.style, "speech", (x, y) => `${x} and ${y} each have their own way of talking`);
      if (d.faction) excl("faction", d.faction, "faction", (x, y) => `${x} and ${y} put them in different factions`);
      for (const [k, a] of Object.entries(d.keys ?? {})) excl(`keys.${k}`, a, "keys", (x, y) => `${x} and ${y} both put an ability on the ${k} key`);
      if (d.fumble) { const r = rec("fumble", RULES.fumble); r.value = Math.max(r.value ?? 0, d.fumble); note("fumble", RULES.fumble, s, d.fumble, "stacks"); }
    }
    // the traits that count
    { const r = rec("traits", RULES.traits); r.value = sources.filter((s) => s.layer === "traits" && s.active).map((s) => s.id); }
    // clamps (the scales: "good, not crazy") and deny beats allow
    for (const r of Object.values(F)) {
      const m = /^stats\.(add|mult)\.(.+)$/.exec(r.path);
      if (m) { const raw = r3(r.value), cap = m[1] === "add" ? CAPS.add[m[2]] ?? [-50, 50] : CAPS.mult, v = clampTo(raw, cap); if (v !== raw) { r.clamped = { from: raw, to: v }; conflicts.push({ kind: "K7", path: r.path, text: `${r.path.replace("stats.", "")} stacks to ${raw}: kept at ${v} (the band's limit)`, sources: r.sources.map((q) => q.id), blocking: false }); } r.value = v; }
      if (/^resist\./.test(r.path) && r.value !== "immune") { const raw = r.value, v = clampTo(raw, CAPS.resist); if (v !== raw) r.clamped = { from: raw, to: v }; r.value = v; }
      if (r.won == null && r.sources.length) { r.won = "stack"; r.layer = "stack"; }
    }
    // (K8: two abilities in one cooldown group from different sources; lib.abilities tells the groups)
    { const AB = lib.abilities ?? {}, byG = {};
      for (const s of F.abilities?.sources ?? []) for (const a of Array.isArray(s.value) ? s.value : []) { const g = AB[a]?.group; if (g) (byG[g] ??= []).push({ a, src: s.id, label: s.label }); }
      for (const [g, L] of Object.entries(byG)) { const abil = [...new Set(L.map((x) => x.a))], srcs = [...new Set(L.map((x) => x.src))]; if (abil.length < 2 || srcs.length < 2) continue;
        conflicts.push({ kind: "K8", path: `abilityGroup[${g}]`, text: `${abil.map((a) => nameOf(AB[a], a)).join(" and ")} share one cooldown (“${g}”): ${L.map((x) => x.label).filter((v, i, A) => A.indexOf(v) === i).join(" and ")} each bring one`, sources: srcs, abilities: abil, bySource: Object.fromEntries(L.map((x) => [x.src, x.a])), blocking: true }); } }
    // (K6: what one source requires and another never wears, per thing: "equipment[armor:heavy]")
    for (const k of F["equipment.require"]?.value ?? []) if ((F["equipment.deny"]?.value ?? []).includes(k)) {
      const by = (part) => (F["equipment." + part]?.sources ?? []).filter((q) => (q.value ?? []).includes(k)).map((q) => q.id);
      conflicts.push({ kind: "K6", path: `equipment[${k}]`, text: `${(F["equipment.require"].sources.find((q) => (q.value ?? []).includes(k)) ?? {}).label ?? "one class"} must wear ${k} and ${(F["equipment.deny"].sources.find((q) => (q.value ?? []).includes(k)) ?? {}).label ?? "another"} never does`, sources: [...by("require"), ...by("deny")], require: by("require"), deny: by("deny"), item: k, blocking: true });
    }
    // ---- the later layers: a class's own and the pairs' resolutions, the character's resolutions, their order, their own overrides
    const mark = (path, by) => { for (const c of conflicts) if (c.path === path) c.resolved = by; };
    const setv = (r, value, p, verdict) => { r.value = value; r.won = p.by === "order" ? r.won : p.layer; r.layer = p.layer; r.sources.push({ layer: p.layer, id: p.layer, label: p.label, value, verdict }); };
    const apply = (p) => {
      const path = p.path, ch = p.choice;
      let m;
      if ((m = /^equipment\[(.+)\]$/.exec(path))) {   // (K6: wear it, never wear it, or neither rule)
        const k = m[1], c = conflicts.find((q) => q.path === path); if (!c) return false;
        const rq = F["equipment.require"], dn = F["equipment.deny"], keepReq = p.value !== undefined ? p.value === "require" : c.require.includes(ch), keepDeny = p.value !== undefined ? p.value === "deny" : c.deny.includes(ch);
        if (ch !== "disable" && p.value === undefined && !keepReq && !keepDeny) return false;
        if (rq && !keepReq) rq.value = rq.value.filter((x) => x !== k); if (dn && !keepDeny) dn.value = dn.value.filter((x) => x !== k);
        (rq ?? dn).sources.push({ layer: p.layer, id: p.layer, label: p.label, value: !keepReq && !keepDeny ? "neither" : keepReq ? "must wear " + k : "never wears " + k, verdict: "chose" });
        return true;
      }
      if ((m = /^abilityGroup\[(.+)\]$/.exec(path))) {   // (K8: two abilities sharing one cooldown group: one kept)
        const r = F.abilities; if (!r) return false; const c = conflicts.find((q) => q.path === path) ?? { abilities: [] }, keep = ch === "disable" ? null : c.bySource?.[ch] ?? ch;
        r.value = (r.value ?? []).filter((a) => !(c.abilities ?? []).includes(a) || a === keep); r.sources.push({ layer: p.layer, id: p.layer, label: p.label, value: keep ?? "neither", verdict: "chose" }); return true;
      }
      const r = F[path] ?? (p.value !== undefined ? (F[path] = { path, rule: "exclusive", words: "one (a resolution)", value: undefined, sources: [], won: null, layer: null }) : null); if (!r) return false;
      if (p.value !== undefined) { setv(r, p.value, p, ch && ch !== "value" ? ch : "chose"); return true; }   // (a merge, an AI option, a value of their own)
      if (ch === "disable") { setv(r, /^resist\./.test(path) ? 0 : null, p, "neither"); return true; }
      const s = r.sources.find((q) => q.id === ch && q.layer !== p.layer && q.layer !== "pairs" && q.layer !== "resolutions"); if (!s) return false;
      r.value = s.value; r.won = ch; r.layer = p.layer; r.sources.push({ layer: p.layer, id: p.layer, label: p.label, value: s.value, verdict: "chose " + s.label }); return true;
    };
    for (const p of RES) if (!/^traits\[/.test(p.path) && apply(p)) mark(p.path, p.by);
    // their priority order (character.priority: class ids, first is strongest) settles what's still open, SHOWN as such
    const order = character.priority ?? [];
    if (order.length) for (const c of conflicts) {
      if (c.resolved || !c.blocking || /^traits\[/.test(c.path)) continue;
      const rank = (id) => { const i = order.indexOf(id); return i < 0 ? Infinity : i; }, best = [...(c.sources ?? [])].filter(Boolean).sort((a, b) => rank(a) - rank(b))[0];
      if (best == null || rank(best) === Infinity) continue;
      if (apply({ path: c.path, choice: best, layer: "resolutions", label: "your order", by: "order" })) { c.resolved = "order"; c.byOrder = best; }
    }
    for (const [path, v] of Object.entries(character.overrides ?? {})) { const r = F[path] ?? (F[path] = { path, rule: "own", words: "set on the character", value: undefined, sources: [] }); r.sources.push({ layer: "own", id: "own", label: "their own setting", value: v, verdict: "won" }); r.value = v; r.won = "own"; r.layer = "own"; }
    if (F["equipment.allow"] && F["equipment.deny"]) F["equipment.allow"].value = F["equipment.allow"].value.filter((x) => !F["equipment.deny"].value.includes(x));
    // ---- the view the runtime reads
    const V = (p, d) => (F[p]?.value ?? d);
    const view = { classes: flat.filter((q) => q.doc).map((q) => q.id), traits: V("traits", []), inactiveTraits: sources.filter((s) => s.layer === "traits" && s.doc && !s.active).map((s) => ({ id: s.id, when: s.when })),
      abilities: V("abilities", []), affinity: V("affinity", []), fears: V("fears", []),
      equipment: { allow: V("equipment.allow", []), deny: V("equipment.deny", []), require: V("equipment.require", []), proficient: V("equipment.proficient", []) },
      movesets: [], itemActions: [], anims: {}, auras: [], keys: {}, locomotion: V("locomotion", null), behaviour: V("behaviour", null), speech: { style: V("speech.style", null) }, faction: V("faction", null), fumble: V("fumble", 0),
      stats: { add: {}, mult: {}, min: {}, max: {} }, resist: {} };
    for (const [p, r] of Object.entries(F)) {
      let m;
      if (r.value === null && /^(movesets|itemActions|anims|auras|keys)[.[]/.test(p)) continue;   // (C45: "neither", for this character)
      if ((m = /^movesets\[(.+)\]$/.exec(p))) view.movesets.push({ when: m[1], set: r.value, from: r.won });
      else if ((m = /^itemActions\[(.+)\/(.+)\]$/.exec(p))) view.itemActions.push({ when: m[1], role: m[2], actions: r.value, from: r.won });
      else if ((m = /^anims\.(.+)$/.exec(p))) view.anims[m[1]] = r.value;
      else if ((m = /^auras\[(.+)\]$/.exec(p))) view.auras.push(r.value);
      else if ((m = /^keys\.(.+)$/.exec(p))) view.keys[m[1]] = r.value;
      else if ((m = /^stats\.(add|mult|min|max)\.(.+)$/.exec(p))) view.stats[m[1]][m[2]] = r.value;
      else if ((m = /^resist\.(.+)$/.exec(p))) { if (r.value !== 0) view.resist[m[1]] = r.value; }
    }
    return { who: character.id ?? null, view, fields: F, sources: sources.map(({ doc, ...s }) => s), conflicts, layers: ["classes", "traits", "pairs", "resolutions", "own"] };
  }
  // "Why does this character have X?": a field's (or every field under a prefix's) value, rule and sources
  function why(R, path) {
    const F = R?.fields ?? {}, list = F[path] ? [F[path]] : Object.values(F).filter((r) => r.path.startsWith(path + ".") || r.path.startsWith(path + "["));
    return list.map((r) => ({ path: r.path, rule: r.rule, words: r.words, value: r.value, won: r.won, layer: r.layer, clamped: r.clamped ?? null, sources: r.sources.slice(), conflict: (R.conflicts ?? []).find((c) => c.path === r.path) ?? null }));
  }
  // a core (the profile's: hp, stamina, mana, armour, speed, strength, perception) with the view's stats applied
  function effective(view, core = {}) {
    const out = { ...core }, S = view?.stats ?? {};
    for (const k of Object.keys(CAPS.range)) {
      if (out[k] == null && S.add?.[k] == null) continue;
      let v = ((out[k] ?? 0) + (S.add?.[k] ?? 0)) * (S.mult?.[k] ?? 1);
      if (S.min?.[k] != null) v = Math.max(v, S.min[k]); if (S.max?.[k] != null) v = Math.min(v, S.max[k]);
      out[k] = r3(clampTo(v, CAPS.range[k]));
    }
    out.resist = { ...(core.resist ?? {}) };
    for (const [t, lv] of Object.entries(view?.resist ?? {})) out.resist[t] = lv === "immune" || out.resist[t] === "immune" ? "immune" : clampTo((+out.resist[t] || 0) + lv, CAPS.resist);
    return out;
  }
  // is this gear one of theirs? its classAffinity names their affinity, or its kind / category is proficient
  function proficient(view, gear = {}) {
    const aff = view?.affinity ?? [], prof = view?.equipment?.proficient ?? [];
    return (gear.classAffinity ?? []).some((a) => aff.includes(a)) || [gear.kind, gear.category, gear.set].filter(Boolean).some((k) => prof.includes(k));
  }
  // may they use it? deny beats allow ("armor:heavy" matches a heavy armour piece; a kind or category by name)
  function equipOk(view, gear = {}) {
    const E = view?.equipment ?? {}, keys = [gear.kind, gear.category, gear.slot, gear.set, gear.weight ? `${gear.slot === "armor" || gear.slot === "body" ? "armor" : gear.slot}:${gear.weight}` : null].filter(Boolean);
    const denied = (E.deny ?? []).find((k) => keys.includes(k)); if (denied) return { ok: false, why: `their class won't use ${denied}` };
    return { ok: true, why: (E.allow ?? []).some((k) => keys.includes(k)) ? "allowed by their class" : "nothing says no" };
  }
  // ---- END TWIN

  // (generated: tools/creator/shared/classes/conflicts.mjs, C45: the conflict detector, for the load check)
  // ---- BEGIN CONFLICTS TWIN
  const KIND = {
    K1: { name: "move set", words: "a move set for one thing in hand", severity: "blocking" },
    K2: { name: "item action", words: "an action with a thing in hand", severity: "blocking" },
    K3: { name: "exclusive traits", words: "traits that can't go together", severity: "blocking" },
    K4: { name: "resistance", words: "resistant or immune vs weak", severity: "blocking" },
    K5: { name: "walk", words: "two ways of walking", severity: "blocking" },
    K6: { name: "equipment", words: "must wear vs never wears", severity: "blocking" },
    K7: { name: "stat cap", words: "stats stacked past the band", severity: "warning" },
    K8: { name: "ability slot", words: "one key or one cooldown, two abilities", severity: "blocking" },
    K9: { name: "animation", words: "two animations for one act", severity: "blocking" },
    K10: { name: "behaviour", words: "two behaviours or schedule roles", severity: "blocking" },
    K11: { name: "visuals", words: "two auras in one slot, two tints", severity: "warning" },
    K12: { name: "speech", words: "two ways of talking", severity: "warning" },
    K13: { name: "faction", words: "two factions", severity: "blocking" },
    K14: { name: "only sometimes", words: "a clash only with something in hand, at night, when hurt or in the rain", severity: "as its kind" },
  };
  const KIND_ORDER = ["K1", "K2", "K3", "K4", "K5", "K6", "K8", "K9", "K10", "K13", "K7", "K11", "K12"];
  // what changed, in a stale badge ("Mage's staff move set changed since you chose")
  const FIELD_WORDS = { K1: "move set", K2: "item action", K3: "traits", K4: "resistance", K5: "walk", K6: "gear rule", K7: "stats", K8: "ability", K9: "animation", K10: "behaviour", K11: "look", K12: "way of talking", K13: "faction" };
  const CF_TYPE = { sweep: "a staff", sweep1h: "a rod", thrust: "a spear", slash: "a sword", slash2h: "a greatsword", overhead: "an axe", overhead2h: "a great axe", stab: "a dagger", flail: "a flail", punch: "knuckles", fists: "bare hands", sword: "Dawnbringer", bow: "a bow", crossbow: "a crossbow", sling: "a sling", thrown: "something to throw" };
  const CF_WHEN = { night: "only at night", day: "only by day", wounded: "only when hurt", rain: "only in the rain" };
  const cfName = (doc, id) => doc?.name ?? id;
  const cfStable = (v) => (v === undefined ? "null" : JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((q) => [q, x[q]])) : x)));
  function cfHash(s) { const t = String(s); let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
  const cfAn = (w) => (/^[aeiou]/i.test(w) ? "an " : "a ") + w;
  // "type:sweep" → "a staff", "cat:instrument" → "an instrument", "tag:holy" → "something holy", "item:oak_staff" → its name
  function thingWords(when, items = []) {
    const [k, v0] = String(when ?? "").includes(":") ? [String(when).slice(0, String(when).indexOf(":")), String(when).slice(String(when).indexOf(":") + 1)] : ["", String(when ?? "")], v = v0.replace(/_/g, " ");
    if (k === "type") return CF_TYPE[v0] ?? cfAn(v);
    if (k === "cat") return cfAn(v);
    if (k === "tag") return "something " + v;
    if (k === "item") return (items.find?.((it) => it.id === v0)?.name) ?? v;
    return v || "it";
  }
  const cfGear = (k) => ({ "armor:heavy": "heavy armour", "armor:light": "light armour", "armor:medium": "medium armour" })[k] ?? String(k).replace(/[:_]/g, " ");
  const cfWhenWords = (w) => (!w || w === "always" ? null : CF_WHEN[w] ?? (String(w).startsWith("holding:") ? "only while holding " + thingWords("tag:" + String(w).slice(8)).replace(/^something /, "something ") : "only " + w));
  // a value in a few words (an option's, a source's)
  function describe(c, v, lib = {}) {
    if (v === undefined || v === null) return "neither";
    if (c.kind === "K1") return lib.movesets?.[v]?.name ? `${lib.movesets[v].name} (${v})` : String(v);
    if (c.kind === "K5" && typeof v === "object") return `${v.walk ? "walks with " + v.walk : "their own walk"}${v.speed && v.speed !== 1 ? " × " + v.speed : ""}`;
    if (c.kind === "K4") return v === "immune" ? "immune" : v > 0 ? "resists +" + v : v < 0 ? "weak " + v : "plain";
    if (c.kind === "K6") return v === "require" ? "must wear " + cfGear(c.item) : v === "deny" ? "never wears " + cfGear(c.item) : String(v);
    if (c.kind === "K7") return (v > 0 ? "+" : "") + v;
    if (c.kind === "K8" && typeof v === "string" && lib.abilities?.[v]?.name) return lib.abilities[v].name;
    if (Array.isArray(v)) return v.join(", ");
    if (typeof v === "object") return Object.entries(v).filter(([k]) => k !== "from").map(([k, x]) => `${k} ${x}`).join(", ");
    return String(v);
  }
  // every source with what it brings: the classes (in order, nested ones flattened, with their path) and the traits (the
  // classes' own, the character's own and any a resolution adds; conditional ones too, with their "when")
  function cfSources(ch, lib) {
    const CLs = lib.classes ?? {}, TRs = lib.traits ?? {}, out = [], flat = flatten(ch.classes ?? [], CLs);
    for (const q of flat) if (q.doc) out.push({ id: q.id, kind: "class", label: cfName(q.doc, q.id), via: q.path.map((k) => cfName(CLs[k], k)).join(" → "), doc: q.doc, when: "always", cls: q.id });
    const seen = new Set(), add = (t, from, cls) => { if (seen.has(t)) return; seen.add(t); const d = TRs[t]; if (d) out.push({ id: t, kind: "trait", label: cfName(d, t), via: from, doc: d, when: d.when ?? "always", cls }); };
    for (const q of flat) for (const t of q.doc?.traits ?? []) add(t, "class " + cfName(q.doc, q.id), q.id);
    for (const t of ch.traits ?? []) add(t, "their own", null);
    for (const p of [...flat.flatMap((q) => q.doc?.resolutions ?? []), ...(ch.resolutions ?? [])]) for (const t of p.traits?.add ?? []) add(t, "a resolution", null);
    return { list: out, flat };
  }
  // the exclusive fields one source sets: [[path, value, kind, extra]]
  function cfExcl(d) {
    const out = [];
    for (const m of d.movesets ?? []) if (m?.when && m.set) out.push([`movesets[${m.when}]`, m.set, "K1", { when: m.when }]);
    for (const m of d.itemActions ?? []) if (m?.when) out.push([`itemActions[${m.when}/${m.role ?? "use"}]`, m.actions ?? [], "K2", { when: m.when, role: m.role ?? "use" }]);
    for (const [act, a] of Object.entries(d.anims ?? {})) if (a) out.push([`anims.${act}`, a, "K9", { act }]);
    if (d.locomotion && typeof d.locomotion === "object" && Object.keys(d.locomotion).length) out.push(["locomotion", d.locomotion, "K5", {}]);
    for (const a of d.auras ?? []) if (a?.slot) out.push([`auras[${a.slot}]`, Object.fromEntries(Object.entries(a).filter(([k]) => k !== "from")), "K11", { slot: a.slot }]);
    if (d.tint) out.push(["tint", d.tint, "K11", {}]);
    if (d.behaviour) out.push(["behaviour", d.behaviour, "K10", {}]);
    if (d.schedule?.role) out.push(["schedule.role", d.schedule.role, "K10", {}]);
    if (d.speech?.style) out.push(["speech.style", d.speech.style, "K12", {}]);
    if (d.faction) out.push(["faction", d.faction, "K13", {}]);
    for (const [k, a] of Object.entries(d.keys ?? {})) if (a) out.push([`keys.${k}`, a, "K8", { key: k }]);
    return out;
  }
  function cfText(kind, path, S, x, items) {
    const names = [...new Set(S.map((s) => s.label))], who = names.length > 2 ? names.slice(0, -1).join(", ") + " and " + names.at(-1) : names.join(" and ");
    const both = names.length > 2 ? "all" : "both";
    if (kind === "K1") return `${who} ${both} say what ${thingWords(x.when, items).replace(/^an? /, "a ").replace(/^a (?=[aeiou])/, "an ")} does in your hands`;
    if (kind === "K2") return `${who} ${both} give an action for ${thingWords(x.when, items)} (${x.role})`;
    if (kind === "K5") return `${who} ${both} change how they walk`;
    if (kind === "K9") return x.act === "idle" ? `${who} ${both} change their idle stance` : `${who} ${both} change what plays for “${x.act}”`;
    if (kind === "K10") return path === "behaviour" ? `${who} want them to behave differently (${S.map((s) => s.value).filter((v, i, A) => A.indexOf(v) === i).join(", ")})` : `${who} give them different jobs to do (${S.map((s) => s.value).join(", ")})`;
    if (kind === "K11") return path === "tint" ? `${who} ${both} tint their body` : `${who} ${both} put ${cfAn(x.slot)} aura on them`;
    if (kind === "K12") return `${who} each have their own way of talking (${S.map((s) => s.value).filter((v, i, A) => A.indexOf(v) === i).join(", ")})`;
    if (kind === "K13") return `${who} put them in different factions (${S.map((s) => s.value).filter((v, i, A) => A.indexOf(v) === i).join(", ")})`;
    if (kind === "K8") return `${who} ${both} put an ability on the ${x.key === "special" ? "special key (K)" : x.key + " key"}`;
    return `${who} clash over ${path}`;
  }
  // the options for a conflict: pick each side, merge where the field allows, neither (AI is the sheet's own button)
  function cfOptions(c, lib) {
    const opts = [], vals = [];
    for (const s of c.sources) { const k = cfStable(s.value); if (vals.some((v) => v.k === k)) { vals.find((v) => v.k === k).who.push(s); continue; } vals.push({ k, value: s.value, who: [s] }); }
    if (c.kind === "K6") { for (const s of c.sources) opts.push({ id: "pick:" + s.id, label: s.label + "'s", words: describe(c, s.value) }); }
    else if (c.kind === "K7") { for (const s of c.sources) opts.push({ id: "pick:" + s.id, label: "Only " + s.label + "'s", words: describe(c, s.value) }); }
    else if (c.kind === "K3") { for (const s of c.sources) opts.push({ id: "pick:" + s.id, label: "Keep " + s.label, words: s.doc?.desc ?? "" }); }
    else for (const v of vals) opts.push({ id: "pick:" + v.who[0].id, label: v.who.map((s) => s.label).join(" and ") + "'s", words: describe(c, v.value, lib), ...(c.itemLevel ? { value: v.value } : {}) });
    // merges (§27.8.3: stats, resistances, a gait in between, a blended animation, both actions)
    const V = vals.map((v) => v.value);
    if (c.kind === "K5" && V.every((v) => v && typeof v === "object")) {
      const walk = V.map((v) => v.walk).filter(Boolean), run = V.map((v) => v.run).filter(Boolean), sp = V.map((v) => v.speed ?? 1), speed = Math.round((sp.reduce((a, b) => a + b, 0) / sp.length) * 100) / 100;
      const value = { ...(walk[0] ? { walk: walk[0] } : {}), ...(run[0] ? { run: run[0] } : {}), speed };
      const anim = new Set(walk).size > 1 ? { from: [walk[0], walk[1]], t: 0.5, id: cfBlendId(walk[0], walk[1]), name: "A walk between the two" } : null; if (anim) value.walk = anim.id;
      opts.push({ id: "merge", label: "A gait in between", words: describe(c, value) + (anim ? " (a blended walk, made after you approve)" : ""), value, ...(anim ? { anim } : {}) });
    }
    if (c.kind === "K9" && V.length === 2 && V.every((v) => typeof v === "string")) { const id = cfBlendId(V[0], V[1]); opts.push({ id: "merge", label: "A blend of the two", words: `a new animation between ${V[0]} and ${V[1]} (blended here, free; made after you approve)`, value: id, anim: { from: [V[0], V[1]], t: 0.5, id, name: (c.act === "idle" ? "Idle stance: " : "") + "a blend" } }); }
    if (c.kind === "K2") { const all = [...new Set(V.flat())]; opts.push({ id: "merge", label: "Both", words: all.join(" then "), value: all }); }
    if (c.kind === "K4" && !V.includes("immune")) { const sum = Math.max(CAPS.resist[0], Math.min(CAPS.resist[1], V.reduce((a, b) => a + (+b || 0), 0))); opts.push({ id: "merge", label: "Add them up", words: describe(c, sum), value: sum }); }
    if (c.kind === "K7") opts.push({ id: "merge", label: "Keep it at the band's edge", words: describe(c, c.clamped?.to), value: c.clamped?.to });
    opts.push({ id: "disable", label: "Neither", words: c.kind === "K6" ? "no rule about " + cfGear(c.item) : c.kind === "K3" ? "drop both traits" : c.kind === "K7" ? "no change to this stat" : "neither applies to this character" });
    return opts;
  }
  const gearWords = (k) => cfGear(k);
  const cfBlendId = (a, b) => ("bl_" + String(a).replace(/^(atk|tr|cb|ab|bl)_/, "") + "_" + String(b).replace(/^(atk|tr|cb|ab|bl)_/, "")).replace(/[^a-z0-9_]/g, "_").slice(0, 40);
  // THE DETECTOR
  function detect(ch = {}, lib = {}, opt = {}) {
    const { list: S, flat } = cfSources(ch, lib), TRs = lib.traits ?? {}, ABs = lib.abilities ?? {}, items = lib.items ?? [], out = [];
    const push = (kind, path, src, x = {}) => {
      const sources = src.map((s) => ({ id: s.id, label: s.label, via: s.via, kind: s.kind, value: s.value, when: s.when ?? "always", cls: s.cls ?? null, doc: s.doc }));
      const onlies = [...new Set(sources.map((s) => cfWhenWords(s.when)).filter(Boolean))], hand = x.when ? "only while holding " + thingWords(x.when, items) : null;
      const only = [hand, ...onlies].filter(Boolean).join(", ") || null;
      const severity = x.severity ?? KIND[kind].severity, c = { id: "cf_" + cfHash(kind + "|" + path + "|" + sources.map((s) => s.id).sort().join("+")), kind, tags: only ? ["K14"] : [], path, field: path.split(/[.[]/)[0], sources, severity, blocking: severity === "blocking", only, text: x.text ?? cfText(kind, path, sources, x, items), hash: cfHash(cfStable(sources.map((s) => [s.id, s.value]).sort((a, b) => (a[0] < b[0] ? -1 : 1)))), ...x };
      out.push(c); return c;
    };
    // the exclusive fields (K1, K2, K5, K8 keys, K9, K10, K11, K12, K13): every path two sources set differently
    const by = new Map();
    for (const s of S) for (const [path, value, kind, x] of cfExcl(s.doc)) { if (!by.has(path)) by.set(path, { kind, x, list: [] }); by.get(path).list.push({ ...s, value }); }
    for (const [path, g] of by) { const distinct = new Set(g.list.map((s) => cfStable(s.value))); if (distinct.size > 1) push(g.kind, path, g.list, g.x); }
    // K1 across a thing they might hold: two sources' best bindings at the same level (two tags on one staff)
    const LV = ["item", "cat", "tag", "type"];
    for (const it of items) {
      const hits = [];
      for (const s of S) { let best = null; for (const m of s.doc.movesets ?? []) { const [k, v] = [m.when.slice(0, m.when.indexOf(":")), m.when.slice(m.when.indexOf(":") + 1)]; const ok = (k === "item" && v === it.id) || (k === "cat" && v === it.cat) || (k === "tag" && (it.tags ?? []).some((t) => t === v || String(t).endsWith(":" + v))) || (k === "type" && v === it.type); if (ok && (!best || LV.indexOf(k) < LV.indexOf(best.k))) best = { k, when: m.when, set: m.set }; } if (best) hits.push({ ...s, value: best.set, best }); }
      const top = Math.min(...hits.map((q) => LV.indexOf(q.best.k))), at = hits.filter((q) => LV.indexOf(q.best.k) === top);
      if (at.length > 1 && new Set(at.map((q) => q.best.when)).size > 1 && new Set(at.map((q) => q.value)).size > 1) push("K1", `movesets[item:${it.id}]`, at, { when: "item:" + it.id, itemLevel: true, item: it.id });
    }
    // K3: traits that exclude each other (in the stacking rules' order: the classes' own, then their own)
    const tr = S.filter((s) => s.kind === "trait");
    for (let i = 0; i < tr.length; i++) for (let j = 0; j < i; j++) { const a = tr[j], b = tr[i]; if ((a.doc.excludes ?? []).includes(b.id) || (b.doc.excludes ?? []).includes(a.id)) push("K3", `traits[${a.id}+${b.id}]`, [{ ...a, value: a.id }, { ...b, value: b.id }], { text: `${a.label} and ${b.label} can't go together` }); }
    // K4: immune vs weak (blocking), resistant vs weak (a warning: they add up)
    const types = new Set(S.flatMap((s) => [...Object.keys(s.doc.resist ?? {}), ...Object.keys(s.doc.weak ?? {}), ...(s.doc.immune ?? [])]));
    for (const t of types) {
      const im = S.filter((s) => (s.doc.immune ?? []).includes(t)).map((s) => ({ ...s, value: "immune" })), wk = S.filter((s) => s.doc.weak?.[t]).map((s) => ({ ...s, value: -s.doc.weak[t] })), rs = S.filter((s) => s.doc.resist?.[t]).map((s) => ({ ...s, value: +s.doc.resist[t] }));
      if (im.length && wk.length) push("K4", "resist." + t, [...im, ...wk], { type: t, text: `${im.map((s) => s.label).join(" and ")} ${im.length > 1 ? "are" : "is"} immune to ${t}, and ${wk.map((s) => s.label).join(" and ")} ${wk.length > 1 ? "are" : "is"} weak to it` });
      else if (rs.length && wk.length) { const sum = [...rs, ...wk].reduce((a, s) => a + s.value, 0); push("K4", "resist." + t, [...rs, ...wk], { type: t, severity: "warning", text: `${rs.map((s) => s.label).join(" and ")} resist${rs.length > 1 ? "" : "s"} ${t} and ${wk.map((s) => s.label).join(" and ")} ${wk.length > 1 ? "are" : "is"} weak to it: they add up (${sum > 0 ? "+" : ""}${sum})` }); }
    }
    // K6: one source must wear what another never wears
    const req = new Map(), den = new Map();
    for (const s of S) { for (const k of s.doc.equipment?.require ?? []) { if (!req.has(k)) req.set(k, []); req.get(k).push(s); } for (const k of s.doc.equipment?.deny ?? []) { if (!den.has(k)) den.set(k, []); den.get(k).push(s); } }
    for (const [k, R0] of req) if (den.has(k)) { const D0 = den.get(k); push("K6", `equipment[${k}]`, [...R0.map((s) => ({ ...s, value: "require" })), ...D0.map((s) => ({ ...s, value: "deny" }))], { item: k, text: `${R0.map((s) => s.label).join(" and ")} must wear ${cfGear(k)}, and ${D0.map((s) => s.label).join(" and ")} never ${D0.length > 1 ? "do" : "does"}` }); }
    // K7: stats added or multiplied past the band (a warning; blocking when a source says strict)
    for (const part of ["add", "mult"]) {
      const sums = {};
      for (const s of S) for (const [k0, v] of Object.entries(s.doc.stats?.[part] ?? {})) { const k = { hpMax: "hp", mpMax: "mana", staminaMax: "stamina", armor: "armour" }[k0] ?? k0; (sums[k] ??= []).push({ ...s, value: v }); }
      for (const [k, L] of Object.entries(sums)) {
        if (L.length < 2) continue; const raw = Math.round((part === "add" ? L.reduce((a, s) => a + s.value, 0) : L.reduce((a, s) => a * s.value, 1)) * 1000) / 1000, cap = part === "add" ? CAPS.add[k] ?? [-50, 50] : CAPS.mult, to = Math.max(cap[0], Math.min(cap[1], raw));
        if (to !== raw) push("K7", `stats.${part}.${k}`, L, { stat: k, part, clamped: { from: raw, to }, severity: L.some((s) => s.doc.strict) ? "blocking" : "warning", text: `Their ${k} ${part === "add" ? "adds up to " + (raw > 0 ? "+" : "") + raw : "multiplies to × " + raw}: kept at ${part === "add" ? (to > 0 ? "+" : "") + to : "× " + to}, the band's edge` });
      }
    }
    // K8: two abilities in one cooldown group (or needing one unique thing), from different sources
    for (const field of ["group", "unique"]) {
      const g = new Map();
      for (const s of S) for (const a of s.doc.abilities ?? []) { const v = ABs[a]?.[field]; if (!v) continue; if (!g.has(v)) g.set(v, []); g.get(v).push({ ...s, value: a }); }
      for (const [v, L] of g) if (new Set(L.map((q) => q.value)).size > 1 && new Set(L.map((q) => q.id)).size > 1) push("K8", field === "group" ? `abilityGroup[${v}]` : `abilityUnique[${v}]`, L, { group: v, abilities: [...new Set(L.map((q) => q.value))], text: `${[...new Set(L.map((q) => cfName(ABs[q.value], q.value)))].join(" and ")} ${field === "group" ? "share one cooldown" : "both need the one " + v}: ${[...new Set(L.map((q) => q.label))].join(" and ")} each bring one` });
    }
    // ---- what's been decided: the character's own, a class's own (a Battle-mage), the pairs', the priority order
    const has = new Set(flat.map((q) => q.id)), order = ch.priority ?? [];
    const layers = [
      ...(ch.resolutions ?? []).map((r) => ({ r, by: "character" })),
      ...flat.flatMap((q) => (q.doc?.resolutions ?? []).map((r) => ({ r, by: "class", cls: q.id, label: cfName(q.doc, q.id) }))),
      ...(lib.pairs?.rules ?? []).filter((p) => (p.classes ?? []).length && p.classes.every((k) => has.has(k))).map((r) => ({ r, by: "pair" })),
    ];
    for (const c of out) {
      c.options = cfOptions(c, lib);
      const hit = layers.find((L) => L.r.conflict === c.id || (L.r.path ?? L.r.conflict) === c.path);
      if (hit) {
        const ch0 = String(hit.r.choice ?? ""); c.resolution = { ...hit.r, choice: /^(pick:|merge$|disable$|ai)/.test(ch0) ? ch0 : "pick:" + ch0 };
        c.resolvedBy = hit.by; if (hit.label) c.resolvedVia = hit.label;
        if (hit.r.hash && hit.r.hash !== c.hash) {
          c.stale = true; const seen = hit.r.seen ?? {}, moved = c.sources.filter((s) => seen[s.id] !== undefined && seen[s.id] !== cfHash(cfStable(s.value))), fresh = c.sources.filter((s) => seen[s.id] === undefined && Object.keys(seen).length);
          const what = c.kind === "K1" ? thingWords(c.when ?? c.path.slice(9, -1), items).replace(/^an? /, "") + " move set" : FIELD_WORDS[c.kind] ?? "part";
          c.staleText = moved.length ? `stale: ${moved.map((s) => s.label + "'s " + what).join(" and ")} changed since you chose` : fresh.length ? `stale: ${fresh.map((s) => s.label).join(" and ")} joined since you chose` : "stale: something changed since you chose";
        }
        c.suggested = c.resolution.choice;
      } else if (order.length && c.blocking && c.kind !== "K3") {
        const rank = (s) => { const i = order.indexOf(s.id); return i < 0 ? Infinity : i; };   // (the stacking rules rank the same way)
        const best = [...c.sources].sort((a, b) => rank(a) - rank(b))[0];
        if (best && rank(best) !== Infinity) { c.resolvedBy = "order"; c.byOrder = best.id; c.suggested = "pick:" + best.id; const rest = c.sources.filter((s) => s.id !== best.id).map((s) => s.label); c.orderText = `resolved by your order (${best.label} over ${[...new Set(rest)].join(" and ")})`; }
      }
      if (!c.suggested) c.suggested = c.options[0]?.id ?? null;   // (the first class's: what plays until you choose)
      for (const s of c.sources) delete s.doc;
    }
    out.sort((a, b) => (a.blocking === b.blocking ? KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) : a.blocking ? -1 : 1));
    if (opt.only === "open") return out.filter((c) => !c.resolvedBy || c.stale);
    return out;
  }
  // the resolution stored on the character ("never in the classes"): what it resolved (its hash), what each side was
  function record(c, o, x = {}) {
    const r = { conflict: c.id, path: c.path, kind: c.kind, choice: o.id, hash: c.hash, seen: Object.fromEntries(c.sources.map((s) => [s.id, cfHash(cfStable(s.value))])), by: x.by ?? "owner", at: x.at ?? new Date().toISOString() };
    if (o.value !== undefined) r.value = o.value;
    if (o.traits) r.traits = o.traits;
    if (o.label) r.label = o.label;
    if (x.ai) r.ai = x.ai;
    return r;
  }
  // "apply to all with this pair": the classes on each side (a trait given by a class counts as that class)
  function pairRule(c, o, x = {}) {
    const classes = [...new Set(c.sources.map((s) => s.cls ?? (s.kind === "class" ? s.id : null)).filter(Boolean))].sort();
    if (classes.length < 2) return null;
    return { classes, ...record(c, o, x) };
  }
  // the badge (§27.8.5): red for an unresolved blocking conflict, amber for a warning or a stale one
  function summary(list = []) {
    const open = list.filter((c) => !c.resolvedBy), blocking = open.filter((c) => c.blocking).length, warnings = open.filter((c) => !c.blocking).length, stale = list.filter((c) => c.stale).length;
    return { total: list.length, blocking, warnings, stale, resolved: list.length - open.length, open: open.length, badge: blocking ? "red" : warnings || stale ? "amber" : null };
  }
  // who changed when a class, a trait or a pair resolution was edited: chars = [{ id, name, classes, traits, resolutions,
  // priority }]; before / after = the two libraries. Only the characters whose conflicts changed (new, gone, stale).
  function affected(chars = [], before = {}, after = {}) {
    const out = [];
    for (const ch of chars) {
      if (!(ch.classes?.length || ch.traits?.length)) continue;
      const a = detect(ch, before), b = detect(ch, after), ka = new Set(a.map((c) => c.id + (c.stale ? "!" : "") + c.hash)), kb = new Set(b.map((c) => c.id + (c.stale ? "!" : "") + c.hash));
      if (ka.size === kb.size && [...ka].every((k) => kb.has(k))) continue;
      const ia = new Set(a.map((c) => c.id)), ib = new Set(b.map((c) => c.id));
      out.push({ id: ch.id, name: ch.name ?? ch.id, added: b.filter((c) => !ia.has(c.id)).map((c) => c.text), gone: a.filter((c) => !ib.has(c.id)).map((c) => c.text), stale: b.filter((c) => c.stale && !a.find((q) => q.id === c.id && q.stale)).map((c) => c.staleText), summary: summary(b) });
    }
    return out;
  }
  // ---- END CONFLICTS TWIN

  const LIVE_KEY = "pip-classes-live";
  const ls = { get(k) { try { return root.localStorage?.getItem(k) ?? null; } catch { return null; } }, set(k, v) { try { if (v == null) root.localStorage?.removeItem(k); else root.localStorage?.setItem(k, v); } catch { /* private */ } } };
  const S = { game: null, live: undefined, assign: new Map(), cache: new Map(), ver: 0, t: 0, base: new WeakMap(), fearT: new Map(), auraT: 0, wrapped: false, walks: new Map(), logged: new Set() };
  const CM = () => V.CombatMoves ?? {};
  function live() {
    if (S.live !== undefined) return S.live;
    let L = null; try { if (ls.get("pip-dev") === "true") { const j = JSON.parse(ls.get(LIVE_KEY) ?? "null"); if (j && typeof j === "object") L = j; } } catch { L = null; }
    return (S.live = L);
  }
  // (the suite's editor: its classes, traits, abilities and the family's file, for this page and, persisted, the game)
  function setLive(o, persist = true) { S.live = o && Object.keys(o).length ? { ...o, t: Date.now() } : null; S.ver++; S.cache.clear(); if (persist) ls.set(LIVE_KEY, S.live ? JSON.stringify(S.live) : null); return S.live; }
  const lib = () => { const L = live(); return { classes: { ...(CM().classes ?? {}), ...(L?.classes ?? {}) }, traits: { ...(CM().traits ?? {}), ...(L?.traits ?? {}) }, abilities: { ...(CM().abilities ?? {}), ...(L?.abilities ?? {}) }, pairs: L?.pairs ?? CM().pairs ?? { rules: [] } }; };
  const liveAbilities = () => live()?.abilities ?? {};
  const family = () => live()?.family ?? CM().family ?? { who: {} };
  // the cast's own files (C11: Village.CastData, or the tests' __TEST_CAST)
  function castDoc(id) { const T = root.__TEST_CAST; const t = T?.characters?.find?.((d) => d?.id === id); return t ?? V.CastData?.characters?.[id] ?? null; }
  const keyOf = (who) => (who == null ? null : typeof who === "object" ? (who.kind === "pip" ? "pip" : who.ref?.id ?? who.id) : String(who));
  // who has what: the runtime's assignment, else the family's file, else their own character file
  function assignOf(who) {
    const k = keyOf(who); if (!k) return null;
    if (S.assign.has(k)) return { id: k, ...S.assign.get(k) };
    const F = family().who?.[k]; if (F && (F.classes?.length || F.traits?.length)) return { id: k, classes: F.classes ?? [], traits: F.traits ?? [], resolutions: F.resolutions ?? [], overrides: F.overrides ?? {}, ...(F.priority?.length ? { priority: F.priority } : {}) };
    const d = castDoc(k); if (d && (d.classes?.length || d.traits?.length)) return { id: k, classes: d.classes ?? [], traits: d.traits ?? [], resolutions: d.resolutions ?? [], overrides: d.overrides ?? {}, ...(d.priority?.length ? { priority: d.priority } : {}) };
    if (typeof who === "object" && (who.classes?.length || who.traits?.length)) return { id: k, classes: who.classes ?? [], traits: who.traits ?? [], resolutions: [], overrides: {} };
    return null;
  }
  function assign(who, a, persist = false) {
    const k = keyOf(who); if (!k) return null;
    if (!a || (!a.classes?.length && !a.traits?.length)) S.assign.delete(k); else S.assign.set(k, { classes: [...(a.classes ?? [])], traits: [...(a.traits ?? [])], resolutions: a.resolutions ?? [], overrides: a.overrides ?? {}, ...(a.priority?.length ? { priority: [...a.priority] } : {}) });
    S.ver++; S.cache.clear();
    if (persist && (k === "pip" || k === "mom" || k === "grandpip")) { const L = { ...(live() ?? {}) }, F = JSON.parse(JSON.stringify(family())); F.who = { ...(F.who ?? {}) }; if (S.assign.has(k)) F.who[k] = { classes: S.assign.get(k).classes, traits: S.assign.get(k).traits }; else delete F.who[k]; L.family = F; setLive(L, true); }
    return assignOf(k);
  }
  // the moment's conditions for a trait's "only when…": the clock, the weather, their HP, what's in hand
  function ctxOf(k) {
    const g = S.game, vil = g?.vil, A = V.Combat?.actors?.().find?.((q) => (q.kind === "pip" ? "pip" : q.ref?.id ?? q.id) === k) ?? null;
    const night = Boolean(vil?.house?.night);   // (the house's own night flag: kit.nightNow() is an ACTION that puts everyone to bed, never call it here)
    const rain = Boolean(vil?.weather?.rain ?? vil?.weather?.kind === "rain");
    const hp = k === "pip" ? (g?.pc ? g.pc.hp / (g.pc.stats?.hpMax ?? 100) : 1) : A ? A.hp / (A.hpMax || 100) : 1;
    let holding = null; try { const w = k === "pip" ? (g?.pc?.holstered ? null : g?.pc?.weapon ?? null) : null; holding = w ? V.Combat?.itemCtxOf?.(w.id ?? w.kind, w) : null; } catch { holding = null; }
    return { night, rain, hp, holding };
  }
  // the resolved view (cached a quarter second: the conditions can change)
  function resolved(who, ctx = null) {
    const a = assignOf(who); if (!a) return null;
    const c = ctx ?? ctxOf(a.id), key = a.id + "|" + S.ver + "|" + JSON.stringify(a) + "|" + JSON.stringify(c);
    const hit = S.cache.get(a.id); if (hit && hit.key === key) return hit.R;
    const R = resolve(a, lib(), c); S.cache.set(a.id, { key, R }); loadCheck(a); return R;
  }
  // (C45) the load check: a blocking conflict nobody resolved falls back to the first class's value (never a crash) and
  // is logged once per character and version; the suite's review sheet resolves it
  function conflictsOf(who) { const a = assignOf(who); return a ? detect(a, lib()) : []; }
  function loadCheck(a) {
    const key = a.id + "|" + S.ver; if (S.logged.has(key)) return; S.logged.add(key);
    try { const open = detect(a, lib()).filter((c) => c.blocking && !c.resolvedBy); if (open.length) console.info(`classes: ${a.id} has ${open.length} unresolved conflict${open.length === 1 ? "" : "s"} (the first class's value is used): ` + open.map((c) => c.kind + " " + c.text).join("; ")); } catch (e) { console.warn("classes: the load check", e); }
  }
  const viewOf = (who) => resolved(who)?.view ?? null;
  const classesOf = (who) => viewOf(who)?.classes ?? [];
  const traitsOf = (who) => viewOf(who)?.traits ?? [];
  const whyOf = (who, path) => { const R = resolved(who); return R ? why(R, path) : []; };
  // the combat runtime's core for a hit or a burn (null: no class or trait, the core as it was)
  function coreFor(A, core) { const v = viewOf(A); if (!v) return null; return effective(v, core ?? {}); }
  // a class's own move sets as binding rules, scoped to the class (the resolver's own levels: item, cat, tag, type)
  function rulesFor(classes) {
    const out = [], L = lib();
    for (const q of flatten(classes ?? [], L.classes)) for (const m of q.doc?.movesets ?? []) out.push({ match: m.when, class: q.id, set: m.set, note: "the " + (q.doc.name ?? q.id) + " class's" });
    return out;
  }

  // ============================================================================================== the act lookup
  const GAITS = { walk: "walk", grumbleWalk: "walk", totter: "walk", run: "run", trot: "run" };
  // what plays for this npc's act now: { act, t } (t: the action's time, from the gait phase for a gait) or null
  function overrideFor(n) {
    if (!n?.act) return null; const v = viewOf(n.cast ? n.id : n.id); if (!v) return null;
    const g = GAITS[n.act], L = v.locomotion, A = V.Actions;
    let act = v.anims?.[n.act] ?? null;
    if (!act && g && L?.[g]) act = L[g];
    if (!act || !A?.has?.(act)) return null;
    const ms = A.dur ? A.dur(act) * 1000 : 0;
    const t = g && L?.[g] === act && n.gait != null ? (n.gait % 1) * ms / 1000 : n.actT ?? 0;
    return { act, t, gait: Boolean(g) };
  }
  function wrap() {
    if (S.wrapped) return; const P = Pip(), FA = P?.FamilyAnim; if (!FA?.pose) return; S.wrapped = true;
    const prev = FA.pose;
    FA.pose = function (n, c) {
      // (a studio action with a tool in its hands, the rally's lute: GrandPip leaves his cane out of it, as he does to admire)
      if (n && !n.__clsIn && n.id === "grandpip" && !n.seated) { const a0 = V.Actions?.get?.(n.act); if (a0?.frames?.some((f) => f.p?.weapon)) { const fr0 = V.Actions.frameAt(n.act, n.actT ?? 0), b0 = prev.call(this, { ...n, act: "admire", __clsIn: true }, c); return { ...b0, pose: { ...b0.pose, ...P.Rig.pose(fr0.f.p) }, ...(a0.face ? { dir: a0.face } : {}) }; } }
      const o = n && !n.__clsIn ? overrideFor(n) : null; if (!o) return prev.call(this, n, c);
      const a = V.Actions?.get?.(o.act), fr = a ? V.Actions.frameAt(o.act, o.t) : null; if (!fr) return prev.call(this, n, c);
      const base = prev.call(this, { ...n, act: "stand", __clsIn: true }, c);
      return { ...base, pose: { ...base.pose, ...P.Rig.pose(fr.f.p) } };
    };
    const tryO = (k = 0) => { const O = root.OldNPC; if (!O?.frame) { if (root.setTimeout && k < 120) root.setTimeout(() => tryO(k + 1), 250); return; } if (O.__cls) return; O.__cls = true; const p2 = O.frame; O.frame = function (n) {
      const o = n && !n.__clsIn ? overrideFor(n) : null; if (!o) return p2.call(this, n);
      // (2D: the override's own 2D act (its map2d.npc: the limp walks with the 2D walk's legs), and its body's dip on the
      // frames it sinks (the limp's short step on the bad leg: a pixel down), so the hobble shows in both styles)
      const a = V.Actions?.get?.(o.act), fr0 = a ? V.Actions.frameAt(o.act, o.t) : null, fr = p2.call(this, Object.assign(Object.create(n), { act: a?.map2d?.npc || n.act, __clsIn: true }));   // (n may itself be a turned copy, Object.create: its own fields are on the prototype)
      return fr && fr0 && (fr0.f.p?.y ?? 0) <= -1 ? { ...fr, ay: fr.ay - 1 } : fr;
    }; };
    tryO();
  }

  // ============================================================================================== the tick
  const speedMult = (n, v = viewOf(n.id)) => (v?.locomotion?.speed ?? 1) * (V.Combat?.modMult?.(n.id, "speed") ?? 1);
  function people() { const g = S.game, out = []; for (const n of Object.values(g?.vil?.npcs ?? {})) if (n && n.id) out.push(n); return out; }
  function tick(dt) {
    const g = S.game; if (!g) return;
    S.t += dt; if (S.t < 0.25) return; const step = S.t; S.t = 0;
    const Cb = V.Combat;
    for (const n of people()) {
      const v = viewOf(n.id), mult = speedMult(n, v);
      let B = S.base.get(n);
      if (mult !== 1 || B) {
        if (!B) S.base.set(n, B = { speed: n.speed, applied: null });
        else if (B.applied != null && Math.abs(n.speed - B.applied) > 1e-6) B.speed = n.speed;   // (someone else set their speed since: that's their own now)
        if (mult === 1) { n.speed = B.speed; S.base.delete(n); } else { n.speed = B.speed * mult; B.applied = n.speed; }
      }
      if (!v) continue;
      // fears: a flame near (a fire in the house, a burning neighbour): a cower and a word, now and then
      for (const f of v.fears ?? []) {
        if (f.type !== "fire") continue;
        const near = (V.Damage?.debug?.fires?.() ?? []).some((q) => Math.hypot((q.wx ?? q.x) - n.x, (q.wy ?? q.y) - n.y) < f.radius) || (Cb?.actors?.() ?? []).some((A) => Cb.statusOf?.(A.kind === "pip" ? "pip" : A.ref?.id ?? A.id)?.burn && A.ref && Math.hypot(A.ref.x - n.x, A.ref.y - n.y) < f.radius);
        const last = S.fearT.get(n.id) ?? -99;
        if (near && g.vil.t - last > 6) { S.fearT.set(n.id, g.vil.t); try { g.vil.say?.(n.id, f.react === "flee" ? "Fire! I'm off!" : "Eek! Fire!", "surprised"); } catch { /* */ } if (!n.attention && !n.__combatHold?.on) { n.act = "startle"; n.actT = 0; n.actDur = 0.8; } }
      }
      // auras: a soft light (glowing)
      for (const a of v.auras ?? []) if (a.effect === "light" && g.vil.parts && Math.random() < step * 3) g.vil.parts.push({ type: "sparkle", x: n.x + (Math.random() - 0.5) * a.radius * 0.5, y: n.y + (Math.random() - 0.5) * 6, z: 10 + Math.random() * 30, vx: 0, vy: 0, vz: 6, t: 0, life: 0.9, c: "#fff1a8" });
    }
  }
  // ============================================================================================== the special key (Pip)
  function specialKey(pc, it) {
    const v = viewOf("pip"), id = v?.keys?.special; if (!id || !V.Combat?.cast) return false;
    const mv = Math.hypot(it?.mx ?? 0, it?.my ?? 0) > 0.1; if (mv) return false;   // (moving: K's own moves, the roll and the slide)
    const r = V.Combat.cast("pip", id); if (!r.ok) { if (r.msg !== "already casting") pc.say?.(r.msg === "not enough mana" ? "I'm all out of puff…" : r.msg === "too tired" ? "Phew… too tired." : "Hmm, not now.", "tired"); return true; }
    return true;
  }
  // ============================================================================================== walking somewhere (the checkpoint, the dev console)
  function placeOf(where) {
    const L = S.game?.vil?.L; if (!L) return null; const s = L.s ?? 1;
    const P = { porch: L.porchEdge, garden: L.garden ? { x: L.garden.x ?? L.garden.x0, y: L.garden.y ?? L.garden.y0 } : null, yard: L.practice ?? { x: L.porchEdge.x + 60 * s, y: L.porchEdge.y + 50 * s }, chair: L.chairFront, door: L.doorPt };
    return P[where] ?? null;
  }
  // walk them there (held from their routine while they go; their life carries on after `then` finishes)
  function walkTo(who, where, then = null) {
    const g = S.game, n = g?.vil?.npcs?.[who] ?? Object.values(g?.vil?.npcs ?? {}).find((q) => q.id === who); if (!n) return { ok: false, msg: `nobody called "${who}"` };
    const p = typeof where === "object" ? where : placeOf(where); if (!p) return { ok: false, msg: `no place "${where}" (porch, yard, chair, door)` };
    const K = g.vil.kit, H = { on: true, done: false };
    if (n.__combatHold) n.__combatHold.on = false;
    n.__combatHold = H; n.seated = false; n.visible = true; n.inside = false; n.sceneBy = "classes";   // (the village's scenes leave them be while they're held: canTake)
    const B = S.base.get(n), sp = (B?.speed ?? n.speed) * speedMult(n);
    n.interrupt = (function* () { try { yield* K.moveTo(n, p.x, p.y, { speed: sp }); } catch (e) { console.warn("classes: walk", e); } H.done = true; K.setAct(n, "stand"); if (then) yield* then(n, K); while (H.on) yield; })();
    S.walks.set(n.id, H);
    return { ok: true, to: p, hold: H };
  }
  const release = (who) => { const H = S.walks.get(who), n = S.game?.vil?.npcs?.[who]; if (H) { H.on = false; S.walks.delete(who); } if (n?.sceneBy === "classes") n.sceneBy = null; return Boolean(H); };

  // ============================================================================================== install
  function install(game) {
    S.game = game; wrap();
    const H = Pip()?.Controller?.hooks; if (H) H.special = (pc, it) => (pc === game.pc ? specialKey(pc, it) : false);
    game.classes = API;
    return API;
  }
  const stats = () => ({ classes: Object.keys(lib().classes).length, traits: Object.keys(lib().traits).length, abilities: Object.keys({ ...(CM().abilities ?? {}), ...liveAbilities() }).length, assigned: [...S.assign.keys()], family: Object.keys(family().who ?? {}), live: Boolean(live()) });

  // ============================================================================================== the dev console
  (V.DevCommands ??= []).push((cmd, { ok, err, dim }) => {
    cmd("class", { help: "class [who] · class <who> <class…> [+trait…] · class clear <who> · class why <who> [field] · class conflicts <who> · class walk <who> <porch|yard|chair|door> — classes and traits (C43, C45)",
      more: "class grandpip bard +tr_limp: GrandPip becomes a limping bard (this session) · class why grandpip locomotion · class walk grandpip porch · cast ab_rally grandpip",
      run(a) {
        const sub = a[0];
        if (!sub) { const st = stats(); return [ok(`${st.classes} classes, ${st.traits} traits, ${st.abilities} abilities · assigned: ${st.assigned.join(", ") || "nobody"} · the family's file: ${st.family.join(", ") || "nobody"}`)]; }
        if (sub === "clear") { assign(a[1] ?? "pip", null, a.includes("--keep")); return [ok("cleared: " + (a[1] ?? "pip"))]; }
        if (sub === "conflicts") { const L = conflictsOf(a[1] ?? "pip"); if (!L.length) return [ok("no conflicts: " + (a[1] ?? "pip"))]; const sm = summary(L); return [ok(`${a[1] ?? "pip"}: ${L.length} conflict${L.length === 1 ? "" : "s"} · ${sm.blocking} blocking open · ${sm.stale} stale · ${sm.resolved} resolved`), ...L.map((c) => dim(`  ${c.kind}${c.only ? " (" + c.only + ")" : ""} ${c.blocking ? "blocking" : "warning"}: ${c.text}${c.resolvedBy ? " · resolved (" + c.resolvedBy + ")" : ""}${c.stale ? " · " + c.staleText : ""}`))]; }
        if (sub === "why") { const L = whyOf(a[1] ?? "pip", a[2] ?? ""); if (!L.length) return [err("nothing to say: " + (a[1] ?? "pip") + " has no class or trait" + (a[2] ? " that sets " + a[2] : ""))]; return L.slice(0, 12).map((r) => dim(`${r.path} = ${JSON.stringify(r.value)} (${r.words}) ← ${r.sources.map((q) => q.label + (q.verdict && q.verdict !== "stacks" ? " [" + q.verdict + "]" : "")).join(", ")}`)); }
        if (sub === "walk") { const r = walkTo(a[1] ?? "grandpip", a[2] ?? "porch"); return [r.ok ? ok(`${a[1] ?? "grandpip"} heads for the ${a[2] ?? "porch"}`) : err(r.msg)]; }
        if (sub === "free") { return [ok(release(a[1] ?? "grandpip") ? "back to their day" : "nobody was held")]; }
        const who = sub, cls = a.slice(1).filter((x) => !x.startsWith("+")), tr = a.slice(1).filter((x) => x.startsWith("+")).map((x) => x.slice(1));
        if (!cls.length && !tr.length) { const v = viewOf(who); return [v ? ok(`${who}: ${v.classes.join(" + ") || "(no class)"} · traits ${v.traits.join(", ") || "none"} · abilities ${v.abilities.join(", ") || "none"}${v.locomotion ? " · walks " + JSON.stringify(v.locomotion) : ""}`) : dim(`${who} has no class or trait`)]; }
        const L = lib(), bad = [...cls.filter((c) => !L.classes[c]), ...tr.filter((t) => !L.traits[t])]; if (bad.length) return [err("unknown: " + bad.join(", "))];
        assign(who, { classes: cls, traits: tr }, a.includes("--keep")); const R = resolved(who);
        return [ok(`${who}: ${R.view.classes.join(" + ") || "(no class)"} · traits ${R.view.traits.join(", ") || "none"}`), ...R.conflicts.map((c) => dim("  conflict " + c.kind + ": " + c.text))];
      } });
    cmd("cast", { help: "cast <ability id> [who] [free] — cast an ability (ab_fire_bolt, ab_rally…) as anyone; free: ignore what's in hand", run(a) { const id = a[0]; if (!id) return [ok("cast <id> [who]: " + Object.keys({ ...(CM().abilities ?? {}), ...liveAbilities() }).join(", "))]; const r = V.Combat?.cast?.(a[1] ?? "pip", id, { free: a.includes("free") }); return [r?.ok ? ok(`${a[1] ?? "pip"} casts ${r.ability} (release ${r.release} s${r.channel ? ", plays " + r.channel + " s" : ""})`) : err(r?.msg ?? "no combat runtime")]; } });
  });

  const API = { install, tick, lib, assignOf, assign, resolved, viewOf, classesOf, traitsOf, why: whyOf, coreFor, rulesFor, overrideFor, specialKey, walkTo, release, placeOf, liveAbilities, setLive, live, stats,
    conflicts: conflictsOf, detect, summary, KIND,   // (C45)
    RULES, CAPS, resolve, flatten, effective, proficient, equipOk, activeWhen, whyOfR: why, _S: S };
  V.Classes = API;
})(typeof window !== "undefined" ? window : globalThis);
