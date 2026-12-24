// The universal tags and types (creator PLAN §30.1, §24.3.1, phase C35): ONE vocabulary for everything in the game —
// assets, items, gear, characters, creatures, effects, areas, actions, attacks and damage — so the later systems
// (breakables, triggers, combat, creatures, perception, behaviour rules) can all ask the same questions:
//   "is this shiny?", "is it a creature that isn't a bird or a bug?", "which levers are in this room?".
// Plain script for the game and Dayspring; the creator suite and the Node tests load the very same file
// (tools/creator/shared/tags/core.mjs imports it), so there is one parser and one matcher.
//
// THE REGISTRY (assets/tags/tags.json "pip-tags", bundled into Village.TagsData by tools/map-editor/build-bundles.mjs):
//   tag  { id: "material:brass", label, kind: "type" | "tag" | "damage" | "delivery" | "live", parents: [ids], aliases: [words],
//          color, icon, about, deprecated: { by, why } }
//   ids are namespaced ("type:dog", "material:glass", "trait:shiny", "edible:seed", "role:predator"); a bare word
//   ("dog", "shiny", "lit") finds its tag by alias or by its own short name (namespaces in `prefer` order break a tie).
//   PARENTS make hierarchies, and a parent is also "what it implies": dog ⊂ canine ⊂ predator ⊂ creature, and brass ⊂
//   metal + shiny. A thing tagged type:dog matches canine, predator and creature.
//   param namespaces (held-by, owned-by, act, item, cat, x, set, who) take any value: "held-by:pip", "x:holy-water".
// WHAT A THING'S TAGS ARE (of(thing)), merged, then closed over the parents, then the removals ("-trait:shiny") win:
//   its category (assets/tags/categories.json: Library Top and Top/Sub → tags), the library pass (assets/tags/pass.json:
//   the reviewed first tagging), its own document's tags (gear, characters), its item fields (food, weapon, slot,
//   rarity…), a gear variant's material ("helmNasal@iron"), its class and body plan (C43 / C48: hooks), the Library
//   override's meta.tags (canonical ids and "-x" only: the art's own meta words stay search words), the placed
//   instance's tags (words resolve by alias; "-x" removes) and the LIVE tags the game sets (lit, open, held-by:pip…).
// THING KEYS: "asset:<name>" (furniture, world pieces), "item:<kind>", "gear:<id>[@<material>]", "char:<id>" (the family,
//   the cast), "creature:<id>", "effect:<kind>", "place:<id>" (an area), "action:<id>", "mat:<id>" (a paint material).
//   of() also takes a placed object ({ a, tags }), a cast / npc object ({ who } or { id }), a { tags } object or a key.
// EXPRESSIONS: "creature AND NOT (bird OR bug)", "shiny AND NOT held-by:pip", "lever OR button", "material:*",
//   "@char:biscuit" (that one thing). Operators AND / & / OR / | / , / NOT / ! / - (prefix), brackets; two atoms side by
//   side mean AND. compile(expr) parses once (cached) into a matcher; matching a thing is a few Set lookups.
//   compile(expr) → m (m(thing) → bool; m.test(tagSet); m.canonical; m.need; m.ids) · parse · validate · format
// QUERIES: query(expr, things?) over a list or every known thing, through an inverted index (tag → things), cached
//   per expression and budgeted per frame (BUDGET tests a frame; over it a query answers from its last result).
//   Village.Tags.{ install(data), get, resolve, list, namespaces, parents, ancestors, descendants, isA, closure, of, placed(o, bid),
//   has, match, query, index, keyOf, live: { set, clear, of, all }, hooks, stats(), BUDGET }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const PARAM_NS = ["held-by", "owned-by", "act", "item", "cat", "class-of", "x", "set", "who"];
  const THING_NS = ["asset", "item", "gear", "char", "creature", "effect", "place", "action", "mat", "doc"];
  let DATA = null, TAGS = new Map(), ALIAS = new Map(), SHORT = new Map(), KIDS = new Map(), NS = {}, PREFER = [], PARAMS = new Set(PARAM_NS);
  let VER = 0;
  const ANC = new Map(), DESC = new Map();
  const lc = (s) => String(s ?? "").trim().toLowerCase();
  const slugW = (s) => lc(s).replace(/['’]/g, "").replace(/[^a-z0-9:*@.~_-]+/g, "-").replace(/^-+|-+$/g, "");

  // ---------------------------------------------------------------------------------------------- the registry
  function install(data) {
    DATA = data ?? DATA ?? V.TagsData ?? null;
    TAGS = new Map(); ALIAS = new Map(); SHORT = new Map(); KIDS = new Map(); ANC.clear(); DESC.clear(); CACHE.clear(); OF.clear(); IX = null; QC.clear();
    const R = DATA?.registry ?? DATA ?? {};
    NS = {}; for (const [k, v] of Object.entries(R.namespaces ?? {})) NS[k] = v;
    PARAMS = new Set([...PARAM_NS, ...Object.entries(NS).filter(([, v]) => v?.param).map(([k]) => k)]);
    PREFER = R.prefer ?? Object.keys(NS);
    for (const t of R.tags ?? []) { if (!t?.id) continue; TAGS.set(t.id, { ...t, parents: (t.parents ?? []).slice(), aliases: (t.aliases ?? []).slice() }); }
    for (const t of TAGS.values()) {
      for (const p of t.parents) { if (!KIDS.has(p)) KIDS.set(p, []); KIDS.get(p).push(t.id); }
      const short = t.id.includes(":") ? t.id.slice(t.id.indexOf(":") + 1) : t.id;
      if (!SHORT.has(short)) SHORT.set(short, []); SHORT.get(short).push(t.id);
      for (const a of t.aliases) { const k = slugW(a); if (k && !ALIAS.has(k)) ALIAS.set(k, t.id); }
    }
    for (const [from, to] of Object.entries(R.renamed ?? {})) { const k = slugW(from); if (!ALIAS.has(k) || !TAGS.has(k)) ALIAS.set(k, to); }   // (a rename / merge keeps the old id finding the new one)
    for (const [k, list] of SHORT) list.sort((a, b) => rankNs(a) - rankNs(b));
    VER++;
    return T;
  }
  const nsOf = (id) => (String(id).includes(":") ? String(id).slice(0, String(id).indexOf(":")) : "");
  const rankNs = (id) => { const i = PREFER.indexOf(nsOf(id)); return i < 0 ? 99 : i; };
  const ready = () => { if (!DATA && V.TagsData) install(V.TagsData); return true; };
  function get(id) { ready(); return TAGS.get(id) ?? TAGS.get(resolve(id)) ?? null; }
  // a word or an id → the canonical id (or null): exact id · a rename / alias · the short name (namespace preference) ·
  // a param namespace's value ("held-by:pip") · a deprecated tag → its replacement
  function resolve(word, opt = {}) {
    ready();
    let s = slugW(word); if (!s) return null;
    if (s.startsWith("#")) s = s.slice(1);
    let id = TAGS.has(s) ? s : ALIAS.get(s) ?? null;
    if (!id && !s.includes(":")) { const L = SHORT.get(s); if (L?.length) id = L[0]; }
    if (!id && s.includes(":")) { const ns = nsOf(s); if (PARAMS.has(ns) && s.length > ns.length + 1) return s; }
    if (id && !opt.keepDeprecated) { let hop = 0; while (TAGS.get(id)?.deprecated?.by && hop++ < 5) id = TAGS.get(id).deprecated.by; }
    return id;
  }
  // every tag whose short name or alias is this word (for "did you mean" and ambiguity warnings)
  function candidates(word) { ready(); const s = slugW(word); const out = new Set(SHORT.get(s) ?? []); if (ALIAS.has(s)) out.add(ALIAS.get(s)); if (TAGS.has(s)) out.add(s); return [...out]; }
  const list = (ns) => { ready(); return [...TAGS.values()].filter((t) => !ns || nsOf(t.id) === ns); };
  const parents = (id) => get(id)?.parents ?? [];
  const children = (id) => { ready(); return KIDS.get(resolve(id) ?? id) ?? []; };
  // the tag and everything it is (all parents, transitively), cycles ignored
  function ancestors(id) {
    ready(); const k = resolve(id) ?? id; let s = ANC.get(k); if (s) return s;
    s = new Set(); const st = [k];
    while (st.length) { const x = st.pop(); if (s.has(x)) continue; s.add(x); for (const p of TAGS.get(x)?.parents ?? []) st.push(p); }
    ANC.set(k, s); return s;
  }
  function descendants(id) {
    ready(); const k = resolve(id) ?? id; let s = DESC.get(k); if (s) return s;
    s = new Set(); const st = [k];
    while (st.length) { const x = st.pop(); if (s.has(x)) continue; s.add(x); for (const c of KIDS.get(x) ?? []) st.push(c); }
    DESC.set(k, s); return s;
  }
  const isA = (a, b) => ancestors(a).has(resolve(b) ?? b);
  // a list of tags (ids or words, "-x" removals) → the closed Set: adds closed over the parents, then the removals and
  // everything under them taken out (removal wins: "-trait:shiny" on brass)
  function closure(listIn, opt = {}) {
    const add = [], rem = [];
    for (const raw of listIn ?? []) {
      if (raw == null) continue; let s = String(raw).trim(); if (!s) continue;
      const neg = s.startsWith("-"); if (neg) s = s.slice(1);
      const id = opt.strict && !s.includes(":") ? null : resolve(s); if (!id) continue;
      (neg ? rem : add).push(id);
    }
    const out = new Set();
    for (const id of add) for (const a of ancestors(id)) out.add(a);
    for (const id of rem) for (const d of descendants(id)) out.delete(d);
    return out;
  }

  // ---------------------------------------------------------------------------------------------- expressions
  class TagSyntax extends Error { constructor(msg, at) { super(msg); this.at = at; } }
  function lex(src) {
    const s = String(src ?? ""), out = []; let i = 0;
    while (i < s.length) {
      const c = s[i];
      if (/\s/.test(c)) { i++; continue; }
      if (c === "(" || c === ")") { out.push({ t: c, at: i }); i++; continue; }
      if (c === "&") { out.push({ t: "AND", at: i }); i += s[i + 1] === "&" ? 2 : 1; continue; }
      if (c === "|") { out.push({ t: "OR", at: i }); i += s[i + 1] === "|" ? 2 : 1; continue; }
      if (c === ",") { out.push({ t: "OR", at: i }); i++; continue; }
      if (c === "!" || (c === "-" && /[A-Za-z@#(*]/.test(s[i + 1] ?? ""))) { out.push({ t: "NOT", at: i }); i++; continue; }
      const m = /^[@#A-Za-z0-9_:*.~\-]+/.exec(s.slice(i));
      if (!m) throw new TagSyntax(`"${c}" can't be in a tag expression`, i);
      const w = m[0], u = w.toUpperCase();
      out.push(u === "AND" || u === "OR" || u === "NOT" ? { t: u, at: i } : u === "ANY" || w === "*" ? { t: "ANY", at: i } : { t: "W", w, at: i });
      i += w.length;
    }
    return out;
  }
  // grammar: or := and (OR and)* · and := not ((AND)? not)* · not := NOT not | atom · atom := ( or ) | word | ANY
  function parse(src) {
    const tk = lex(src); let p = 0;
    if (!tk.length) throw new TagSyntax("The expression is empty", 0);
    const peek = () => tk[p], eat = (t) => (tk[p]?.t === t ? tk[p++] : null);
    function or() { let a = and(); while (eat("OR")) a = { op: "or", a: [...(a.op === "or" ? a.a : [a]), and()] }; return a; }
    function and() {
      let a = not();
      for (;;) {
        if (eat("AND")) { a = { op: "and", a: [...(a.op === "and" ? a.a : [a]), not()] }; continue; }
        const n = peek(); if (n && (n.t === "W" || n.t === "(" || n.t === "NOT" || n.t === "ANY")) { a = { op: "and", a: [...(a.op === "and" ? a.a : [a]), not()] }; continue; }
        return a;
      }
    }
    function not() { if (eat("NOT")) return { op: "not", a: [not()] }; return atom(); }
    function atom() {
      const n = tk[p];
      if (!n) throw new TagSyntax("The expression ends too soon (a tag is missing)", String(src).length);
      if (n.t === "(") { p++; const e = or(); if (!eat(")")) throw new TagSyntax("A bracket isn't closed", n.at); return e; }
      if (n.t === "ANY") { p++; return { op: "any" }; }
      if (n.t === "W") { p++; return word(n.w, n.at); }
      throw new TagSyntax(n.t === ")" ? "A closing bracket has no opening one" : `"${n.t}" needs a tag ${n.t === "NOT" ? "after" : "on each side"}`, n.at);
    }
    const e = or();
    if (p < tk.length) throw new TagSyntax(tk[p].t === ")" ? "A closing bracket has no opening one" : "Something is left over", tk[p].at);
    return e;
  }
  function word(w, at) {
    if (w.startsWith("@")) return { op: "thing", key: w.slice(1), at, raw: w };
    const s = slugW(w.replace(/^#/, ""));
    if (s.endsWith(":*")) return { op: "wild", ns: s.slice(0, -2), at, raw: w };
    if (s.endsWith("*")) return { op: "prefix", pre: s.slice(0, -1), at, raw: w };
    const id = resolve(s);
    return { op: "tag", id: id ?? s, known: Boolean(id), at, raw: w };
  }
  const fmt = (e, top = true) => {
    switch (e.op) {
      case "any": return "ANY";
      case "tag": return e.id;
      case "wild": return e.ns + ":*";
      case "prefix": return e.pre + "*";
      case "thing": return "@" + e.key;
      case "not": return "NOT " + fmt(e.a[0], false);
      case "and": { const s = e.a.map((x) => fmt(x, false)).join(" AND "); return top ? s : "(" + s + ")"; }
      case "or": { const s = e.a.map((x) => fmt(x, false)).join(" OR "); return top ? s : "(" + s + ")"; }
    }
    return "";
  };
  const format = (src) => fmt(typeof src === "string" ? parse(src) : src);
  // the tags every match must have (the AND chain's plain tags): the index starts from the rarest of them
  function needOf(e) { if (e.op === "tag") return [e.id]; if (e.op === "and") return e.a.flatMap(needOf); return []; }
  function idsOf(e, out = new Set()) { if (e.op === "tag") out.add(e.id); for (const x of e.a ?? []) idsOf(x, out); return out; }
  // the checks: syntax, unknown tags, deprecated ones, a short name more than one namespace has, an impossible AND
  function validate(src) {
    ready();
    const r = { ok: true, errors: [], warnings: [], canonical: "", tags: [] };
    let e; try { e = parse(src); } catch (x) { r.ok = false; r.errors.push({ at: x.at ?? 0, msg: x.message }); return r; }
    const walk = (n) => {
      if (n.op === "tag") {
        if (!n.known) { const near = suggest(n.raw, 3).map((t) => t.id); r.warnings.push({ at: n.at, tag: n.raw, msg: `"${n.raw}" isn't a tag yet` + (near.length ? ` (did you mean ${near.join(", ")}?)` : ""), near }); }
        else {
          const def = TAGS.get(resolve(n.raw, { keepDeprecated: true })); if (def?.deprecated) r.warnings.push({ at: n.at, tag: n.raw, msg: `"${def.id}" is deprecated: ${def.deprecated.by ? "it means " + def.deprecated.by : def.deprecated.why ?? ""}` });
          if (!String(n.raw).includes(":")) { const c = candidates(n.raw); if (c.length > 1) r.warnings.push({ at: n.at, tag: n.raw, msg: `"${n.raw}" is ${n.id} here (it could also be ${c.filter((x) => x !== n.id).join(", ")}: write the namespace to be sure)` }); }
        }
      }
      if (n.op === "thing" && !String(n.key).includes(":")) r.warnings.push({ at: n.at, msg: `"@${n.key}": a thing is written with its kind, e.g. @char:${n.key}` });
      if (n.op === "and") { const pos = n.a.filter((x) => x.op === "tag").map((x) => x.id), neg = n.a.filter((x) => x.op === "not" && x.a[0].op === "tag").map((x) => x.a[0].id); for (const q of neg) for (const p2 of pos) if (isA(p2, q)) r.warnings.push({ at: n.at ?? 0, msg: `${p2} is always ${q}, so "${p2} AND NOT ${q}" can never match` }); }
      for (const x of n.a ?? []) walk(x);
    };
    walk(e);
    r.canonical = fmt(e); r.tags = [...idsOf(e)];
    return r;
  }
  // the vocabulary as you type: ids, short names and aliases that start with (then contain) the text
  function suggest(text, max = 12, opt = {}) {
    ready(); const q = slugW(text).replace(/^[-#]/, ""); if (!q) return [];
    const out = [];
    for (const t of TAGS.values()) {
      if (opt.ns && nsOf(t.id) !== opt.ns) continue; if (t.deprecated && !opt.deprecated) continue;
      const short = t.id.slice(t.id.indexOf(":") + 1), lab = lc(t.label);
      let s = t.id === q || short === q ? 0 : short.startsWith(q) || t.id.startsWith(q) ? 1 : t.aliases.some((a) => slugW(a) === q) ? 1.5 : lab.startsWith(q) || t.aliases.some((a) => slugW(a).startsWith(q)) ? 2 : short.includes(q) || lab.includes(q) ? 3 : t.aliases.some((a) => slugW(a).includes(q)) ? 4 : -1;
      if (s < 0) { if (q.length >= 4 && lev(q, short) <= 1) s = 5; else continue; }
      out.push({ t, s: s + rankNs(t.id) / 100 });
    }
    return out.sort((a, b) => a.s - b.s || a.t.id.length - b.t.id.length || (a.t.id < b.t.id ? -1 : 1)).slice(0, max).map((x) => x.t);
  }
  function lev(a, b) { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }

  // compiled matchers, cached by their text (an LRU of 600)
  const CACHE = new Map();
  function build(e) {
    switch (e.op) {
      case "any": return () => true;
      case "tag": { const id = e.id; return (s) => s.has(id); }
      case "wild": { const pre = e.ns + ":"; return (s) => { for (const x of s) if (x.startsWith(pre)) return true; return false; }; }
      case "prefix": { const pre = e.pre; return (s) => { for (const x of s) if (x.startsWith(pre) || x.slice(x.indexOf(":") + 1).startsWith(pre)) return true; return false; }; }
      case "thing": { const k = e.key; return (s, key) => key === k; }
      case "not": { const f = build(e.a[0]); return (s, k) => !f(s, k); }
      case "and": { const fs = e.a.map(build), n = fs.length; return (s, k) => { for (let i = 0; i < n; i++) if (!fs[i](s, k)) return false; return true; }; }
      case "or": { const fs = e.a.map(build), n = fs.length; return (s, k) => { for (let i = 0; i < n; i++) if (fs[i](s, k)) return true; return false; }; }
    }
    return () => false;
  }
  function compile(src) {
    ready();
    if (typeof src === "function" && src.test) return src;
    const key = String(src ?? "") + "\u0001" + VER;
    let m = CACHE.get(key); if (m) { CACHE.delete(key); CACHE.set(key, m); return m; }
    const e = parse(src), f = build(e);
    m = (thing) => { const k = keyOf(thing); return f(of(thing), k); };
    m.test = (set, k = null) => f(set instanceof Set ? set : closure(set), k);
    m.ast = e; m.canonical = fmt(e); m.need = needOf(e); m.ids = [...idsOf(e)]; m.src = String(src);
    CACHE.set(key, m); if (CACHE.size > 600) CACHE.delete(CACHE.keys().next().value);
    return m;
  }

  // ---------------------------------------------------------------------------------------------- things and their tags
  const hooks = { catOf: null, classOf: null, bodyOf: null, extra: [] };   // (the editor's library categories; C43 classes; C48 body plans; anything else: fn(key, thing) → [tags])
  // a thing → its key ("asset:chair_dining", "item:apple", "char:biscuit"…), or null for a bare { tags } object
  function keyOf(thing) {
    if (thing == null) return null;
    if (typeof thing === "string") {
      const s = thing.trim(), ns = s.includes(":") ? s.slice(0, s.indexOf(":")) : "";
      if (THING_NS.includes(ns)) return ns === "asset" && /^asset:item_/.test(s) ? "item:" + s.slice(11) : s;
      const I = V.Interior?.sprites?.["3d"];
      if (V.Inventory?.ITEMS?.[s] || V.Inventory?.ITEMS?.[s.split("~")[0]]) return "item:" + s;
      if (/^item_/.test(s)) return "item:" + s.slice(5);
      if (I?.[s]) return "asset:" + s;
      if (V.GearData?.[s.split("@")[0]]) return "gear:" + s;
      if (DATA?.pass?.things?.["char:" + s]) return "char:" + s;
      return "asset:" + s;
    }
    if (typeof thing === "object") {
      if (thing.tagKey) return thing.tagKey;
      if (typeof thing.a === "string") return keyOf(thing.a);   // (a placed object)
      if (thing.kind && typeof thing.kind === "string" && thing.n != null) return "item:" + thing.kind;   // (an item stack)
      const who = thing.who ?? thing.charId ?? (thing.format === "pip-character" ? thing.id : null); if (typeof who === "string") return "char:" + who;
      if (thing.format === "pip-gear" && thing.id) return "gear:" + thing.id;
    }
    return null;
  }
  const OF = new Map();   // key → { v, set }
  const LIVE = new Map();   // key → Set of live tags
  function words(list) { return Array.isArray(list) ? list.map(String) : typeof list === "string" ? list.split(/[,\s]+/).filter(Boolean) : []; }
  function catTags(cat) {
    const C = DATA?.categories?.map ?? {}; if (!cat) return [];
    const [top] = String(cat).split("/"); return [...(C[top] ?? []), ...(C[cat] ?? [])];
  }
  // the tags a key brings with it before closure (everything but the instance's own and the live ones)
  function baseOf(key) {
    const out = [], ns = key.slice(0, key.indexOf(":")), id = key.slice(key.indexOf(":") + 1);
    const P = DATA?.pass?.things ?? {};
    const pass = P[key];
    if (pass) { out.push(...catTags(pass.cat), ...(pass.tags ?? []), ...(pass.add ?? [])); for (const r of pass.remove ?? []) out.push("-" + r); }
    if (ns === "asset") {
      const m = V.Interior?.sprites?.["3d"]?.[id]?.meta ?? V.Interior?.sprites?.["2d"]?.[id]?.meta;
      if (!pass) { const c = hooks.catOf?.(id) ?? (m?.libCat ?? null); if (c) out.push(...catTags(c)); else if (m?.cat) out.push(...((DATA?.categories?.metaCat ?? {})[String(m.cat).split("/")[0]] ?? [])); }
      for (const w of words(m?.tags)) if (w.includes(":") || w.startsWith("-")) out.push(w);   // (canonical ids only: the art's own words stay search words)
    }
    if (ns === "item") {
      const base = id.split("~")[0], d = V.Inventory?.ITEMS?.[id] ?? V.Inventory?.ITEMS?.[base] ?? {};
      if (!pass && P["item:" + base]) { const b = P["item:" + base]; out.push(...catTags(b.cat), ...(b.tags ?? []), ...(b.add ?? [])); }
      out.push("kind:item");
      if (d.food) out.push("kind:food"); if (d.weapon) out.push("kind:weapon"); if (d.key) out.push("kind:key"); if (d.tool || d.pick) out.push("kind:tool"); if (d.doc) out.push("kind:document"); if (d.quest) out.push("trait:quest");
      const st = V.ItemStats?.of?.(id); if (st) { if (st.slot && st.slot !== "weapon") out.push("slot:" + st.slot); if (st.rarity) out.push("rarity:" + st.rarity); for (const c of st.classAffinity ?? []) out.push("affinity:" + c); }
      for (const w of words(d.tags)) out.push(w.includes(":") ? w : (resolve(w) ?? ""));
    }
    if (ns === "gear") {
      const [gid, mat] = id.split("@"), g = V.GearData?.[gid];
      if (!pass && P["gear:" + gid]) { const b = P["gear:" + gid]; out.push(...(b.tags ?? []), ...(b.add ?? [])); }
      if (g) { out.push("kind:gear"); if (g.slot) out.push("slot:" + g.slot); if (g.material && !mat) out.push("material:" + g.material); if (g.band) out.push("tier:" + String(g.band).toLowerCase()); if (g.rarity) out.push("rarity:" + g.rarity); for (const c of g.classAffinity ?? []) out.push("affinity:" + c); if (g.set) out.push("set:" + g.set); out.push(...words(g.tags)); }
      if (mat) { out.push("material:" + mat); const tb = g?.tiers?.[mat]; if (tb?.band) out.push("tier:" + String(tb.band).toLowerCase()); }
    }
    if (ns === "char") {
      const doc = V.CastData?.characters?.[id]; if (doc) { out.push(...words(doc.tags)); if (doc.info?.role) out.push("role:" + slugW(doc.info.role)); if (!pass) out.push("type:person"); }
      const cl = hooks.classOf?.(id); if (cl) out.push(...[].concat(cl).map((c) => "class:" + c));
      const bp = hooks.bodyOf?.(id); if (bp) out.push(...[].concat(bp));
    }
    for (const f of hooks.extra) { try { out.push(...(f(key) ?? [])); } catch { /* a hook's own problem */ } }
    return out;
  }
  // a thing's closed tag Set (cached per key until the registry, the pass or its live tags change)
  function of(thing) {
    ready();
    if (thing instanceof Set) return thing;
    if (Array.isArray(thing)) return closure(thing);
    const key = keyOf(thing);
    const own = thing && typeof thing === "object" && !Array.isArray(thing) ? words(thing.tags) : [];
    if (thing && typeof thing === "object" && thing.id && (thing.bid ?? thing.building)) { const inst = DATA?.pass?.instances?.[(thing.bid ?? thing.building) + "/" + thing.id]; if (inst) own.unshift(...inst); }   // (a placed piece: its room's owner)
    if (!key) return closure(own);
    let base = OF.get(key);
    if (!base || base.v !== VER) { base = { v: VER, list: baseOf(key), set: null }; base.set = closure(base.list); OF.set(key, base); if (OF.size > 4000) OF.delete(OF.keys().next().value); }
    const live = LIVE.get(key);
    if (!own.length && !live?.size) return base.set;
    return closure([...base.list, ...own, ...(live ?? [])]);
  }
  // a placed object of a building ({ id, a, tags }) with the building's id: its asset's tags + the pass's instance tags
  // (owned-by from the rooms) + its own
  const placed = (o, bid) => ({ tagKey: keyOf(o?.a ?? o), id: o?.id, bid, tags: o?.tags ?? [] });
  const has = (thing, tag) => { const id = resolve(tag); return id ? of(thing).has(id) : false; };
  const match = (thing, expr) => compile(expr)(thing);

  // ---------------------------------------------------------------------------------------------- live tags (set by the game)
  const live = {
    set(thing, tag, on = true) { const k = keyOf(thing) ?? String(thing); const id = resolve(tag) ?? String(tag); let s = LIVE.get(k); if (!s) LIVE.set(k, (s = new Set())); const had = s.has(id); if (on) s.add(id); else s.delete(id); if (had !== Boolean(on)) { QC.clear(); if (IX) IX.dirty.add(k); } return T; },
    clear(thing) { const k = keyOf(thing) ?? String(thing); if (LIVE.delete(k)) { QC.clear(); if (IX) IX.dirty.add(k); } return T; },
    of: (thing) => [...(LIVE.get(keyOf(thing) ?? String(thing)) ?? [])],
    all: () => Object.fromEntries([...LIVE].map(([k, s]) => [k, [...s]])),
  };

  // ---------------------------------------------------------------------------------------------- indexes and queries
  // an inverted index over things (tag → Set of keys); index(list) for a list of things, or the pass's every thing
  function index(things, opt = {}) {
    const post = new Map(), byKey = new Map();
    const put = (k, x) => { byKey.set(k, x); for (const t of of(x)) { let p = post.get(t); if (!p) post.set(t, (p = new Set())); p.add(k); } };
    for (const x of things ?? []) { const k = opt.key ? opt.key(x) : keyOf(x) ?? x?.id; if (k != null) put(k, x); }
    const X = {
      v: VER, post, byKey, dirty: new Set(), size: () => byKey.size,
      refresh() { for (const k of X.dirty) { const x = byKey.get(k); if (x == null) continue; for (const p of post.values()) p.delete(k); put(k, x); } X.dirty.clear(); },
      query(expr, max = Infinity) {
        if (X.v !== VER) { const all = [...byKey.values()]; const N = index(all, opt); Object.assign(X, { v: N.v, post: N.post, byKey: N.byKey }); }
        if (X.dirty.size) X.refresh();
        const m = compile(expr); let cand = null;
        for (const t of m.need) { const p = X.post.get(t); if (!p) return []; if (!cand || p.size < cand.size) cand = p; }
        const out = []; const keys = cand ?? X.byKey.keys();
        for (const k of keys) { const x = X.byKey.get(k); STATS.tests++; if (m(x)) { out.push(x); if (out.length >= max) break; } }
        return out;
      },
      count: (tag) => X.post.get(resolve(tag) ?? tag)?.size ?? 0,
    };
    return X;
  }
  let IX = null; const QC = new Map(); const STATS = { queries: 0, cached: 0, tests: 0, overBudget: 0, frame: 0, frameTests: 0 };
  const BUDGET = { testsPerFrame: 4000, frameMs: 16 };
  const now = () => (root.performance?.now ? root.performance.now() : Date.now());
  // query(expr, things?): the matches among a list (or every thing the pass knows); budgeted per frame
  function query(expr, things = null, opt = {}) {
    ready(); STATS.queries++;
    const t = now(); if (t - STATS.frame > BUDGET.frameMs) { STATS.frame = t; STATS.frameTests = 0; }
    const ck = String(expr) + "\u0001" + (things ? "" : "all");
    if (things) { const m = compile(expr), out = []; for (const x of things) { STATS.tests++; STATS.frameTests++; if (m(x)) out.push(x); } return out; }
    const hit = QC.get(ck);
    if (hit && (hit.v === VER || STATS.frameTests > BUDGET.testsPerFrame)) { STATS.cached++; if (hit.v !== VER) STATS.overBudget++; return hit.r; }
    if (!IX || IX.v !== VER) IX = index(allThings());
    const before = STATS.tests, r = IX.query(expr, opt.max ?? Infinity); STATS.frameTests += STATS.tests - before;
    QC.set(ck, { v: VER, r }); if (QC.size > 200) QC.delete(QC.keys().next().value);
    return r;
  }
  const allThings = () => [...new Set([...Object.keys(DATA?.pass?.things ?? {}), ...LIVE.keys()])];
  const stats = () => (ready(), { ...STATS, tags: TAGS.size, aliases: ALIAS.size, cached: CACHE.size, things: OF.size, live: LIVE.size, version: VER });
  const namespaces = () => { ready(); return NS; };
  const colorOf = (id) => { const t = TAGS.get(resolve(id) ?? id); return t?.color ?? NS[nsOf(resolve(id) ?? id)]?.color ?? "#8a8a8a"; };
  const iconOf = (id) => { const t = TAGS.get(resolve(id) ?? id); return t?.icon ?? NS[nsOf(resolve(id) ?? id)]?.icon ?? "•"; };
  const labelOf = (id) => { const r = resolve(id) ?? id, t = TAGS.get(r); return t?.label ?? r.slice(r.indexOf(":") + 1).replace(/-/g, " "); };
  // (the editor and the tests: a pass or a registry changed in place)
  const touch = () => { VER++; OF.clear(); QC.clear(); IX = null; };

  const T = {
    install, touch, get, resolve, candidates, list, namespaces, parents, children, ancestors, descendants, isA, closure, suggest,
    parse, validate, format, compile, TagSyntax, of, has, match, query, index, keyOf, placed, live, hooks, stats, BUDGET,
    colorOf, iconOf, labelOf, nsOf, PARAM_NS, THING_NS, baseOf: (k) => baseOf(keyOf(k) ?? k),
    get data() { ready(); return DATA; }, get version() { return VER; },
  };
  V.Tags = T;
  if (typeof module === "object" && module && module.exports) module.exports = T;
})(typeof window !== "undefined" ? window : globalThis);
