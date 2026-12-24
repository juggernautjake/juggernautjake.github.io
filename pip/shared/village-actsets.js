// Pip's Homestead: the ANIMATION SETS BY FAMILY at runtime (creator PLAN §26.3, phase C40 step 40.4). The catalogue's 22
// asset families ("pip-actset", assets/actions/sets/<family>.json, bundled as Village.ActSetsData by
// tools/map-editor/build-bundles.mjs) say each family's verbs: the animation each one needs, the placeholder played until
// it exists, where the hands go (a meta point and a height) and when the verb applies (a size, tags, a movable piece, a
// lock). An asset joins its family by its registry meta (its cat, its tags, its name; meta.actset overrides), so a new
// asset (a generated chest, a Builder's crate, a painted table) gets every verb of its family with nothing to set.
//   Village.ActSets.verbs(piece) → [verb …] (piece: a house item { n | a, … } or a name; the verbs whose `when` it passes):
//     E's menu (shared/village-acts.js), the cast's work use (shared/village-cast.js) and the scenes' "use" step
//     (shared/village-scene-player.js) all ask it. playable(piece) → only the verbs the game plays today (`does`).
//   familyOf(name | meta) → the set · size(name) → { w, d, h } (the footprint and height from the meta) · anim(verb) →
//   the animation to play (the verb's own once it exists, else its placeholder) · useAnim(objId, game) → Pip's animation
//   for a scene's "use" on that piece · npcAct(it) → an act the NPCs can play at it (an Action Studio action) or null ·
//   label(verb, piece) ("Hide under the table") · sets() · install()
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  if (V.ActSets) return;
  const meta = (n) => V.Interior?.sprites?.["3d"]?.[n]?.meta ?? null;
  const SETS = () => Object.values(V.ActSetsData ?? {});
  const famCache = new Map();
  const rx = new Map(), re = (s) => rx.get(s) ?? rx.set(s, new RegExp(s)).get(s);
  // how well an asset belongs to a set (the format's own rule: tools/creator/shared/formats/actset.mjs matches())
  function score(set, name, m) {
    const M = set.match ?? {}, tags = (m?.tags ?? []).map((t) => String(t).toLowerCase()), cat = String(m?.cat ?? m?.category ?? "").toLowerCase();
    if (m?.actset) return m.actset === set.id ? 100 : 0;
    if ((M.not?.tags ?? []).some((t) => tags.includes(t)) || (M.not?.names ?? []).some((r) => re(r).test(name))) return 0;
    let s = 0;
    if ((M.names ?? []).some((r) => re(r).test(name))) s = 3; else if ((M.tags ?? []).some((t) => tags.includes(t))) s = 2; else if ((M.cats ?? []).includes(cat)) s = 1;
    return s ? s * 10 + (set.priority ?? 0) : 0;
  }
  function familyOf(q) {
    const name = typeof q === "string" ? q : q?.n ?? q?.a ?? q?.name ?? "";
    if (famCache.has(name)) return famCache.get(name);
    const m = typeof q === "object" && q?.cat ? q : meta(name);
    let best = null, bs = 0; for (const s of SETS()) { const k = score(s, name, m); if (k > bs) { bs = k; best = s; } }
    if (SETS().length) famCache.set(name, best);
    return best;
  }
  // the footprint and height (registry meta: foot { w, d }; the height from its collision box, its surface or its size)
  function size(name, it = null) {
    const m = meta(name) ?? {}, sc = it?._sc ?? it?.scale ?? 1;
    const w = (m.foot?.w ?? m.size?.w ?? 12) * sc, d = (m.foot?.d ?? 10) * sc;
    const h = Math.max(...(m.collide ?? []).map((c) => +c.h || 0), +m.surface?.z || 0, +m.h || 0, m.foot ? 0 : (m.size?.h ?? 0) * 0.5) * sc || 10;
    return { w, d, h };
  }
  const nameOf = (p) => (typeof p === "string" ? p : p?.n ?? p?.a ?? "");
  const said = (name) => (meta(name)?.label ?? meta(name)?.name ?? name).replace(/\s*\(.*\)\s*$/, "").toLowerCase();
  // the conditions a verb has (the piece must pass them all): its size, tags, name, states, a lock, a container, movable
  function passes(v, p, name, ctx) {
    const w = v.when; if (!w) return true;
    const m = meta(name) ?? {}, s = size(name, p), tags = (m.tags ?? []).map((t) => String(t).toLowerCase());
    if (w.minW && Math.max(s.w, s.d) < w.minW) return false; if (w.minD && Math.min(s.w, s.d) < w.minD) return false;
    if (w.minH && s.h < w.minH) return false; if (w.maxH && s.h > w.maxH) return false;
    if (w.names && !w.names.some((r) => re(r).test(name))) return false;
    if (w.notNames && w.notNames.some((r) => re(r).test(name))) return false;
    if (w.tags && !w.tags.some((t) => tags.includes(t))) return false;
    if (w.notTags && w.notTags.some((t) => tags.includes(t))) return false;
    if (w.states && !w.states.some((st) => (m.states ?? []).includes(st))) return false;
    const mv = ctx?.movable ?? null;
    if (w.movable && !mv) return false;
    if (w.lift && !mv?.lift) return false;
    if (w.drag && !mv?.drag) return false;
    if (w.maxMass && mv && mv.mass > w.maxMass) return false;
    if (w.container === false && ctx?.container) return false;
    if (w.container === true && !ctx?.container) return false;
    if (w.lockable && !ctx?.lock) return false;
    return true;
  }
  function verbs(p, ctx = {}) {
    const name = nameOf(p), set = familyOf(p); if (!set) return [];
    return set.verbs.filter((v) => passes(v, p, name, ctx)).map((v) => ({ ...v, family: set.id }));
  }
  const playable = (p, ctx) => verbs(p, ctx).filter((v) => v.does);
  const has = (id) => Boolean(root.Pip?.Anims?.get?.(id));
  const anim = (v) => (v && has(v.anim) ? v.anim : v?.now && has(v.now) ? v.now : null);
  function label(v, p, it = null) { const t = it?.label ?? (typeof p === "object" ? p.label : null) ?? "the " + said(nameOf(p)); return String(v.label ?? v.id).replace("{it}", t); }
  // a scene's "use" on a piece (by its id in the house): Pip plays his family's first verb's animation (once it exists)
  function useAnim(obj, game) {
    const H = game?.house; if (!H) return null;
    for (let f = 0; f < (H.FLOORS?.length ?? 0); f++) { const it = H.itemById?.(f, obj); if (!it) continue; return verbs(it).find((v) => v.who !== "N" && has(v.anim))?.anim ?? null; }   // (only a made animation: never a placeholder in a scene)
    return null;
  }
  // an act the NPCs can play at a piece: an Action Studio action (the A1 waves are made for anyone), else null (their "reach")
  function npcAct(it) { try { for (const v of verbs(it)) { if (v.who === "P" || v.does === "hide" || v.does === "climb") continue; const A = V.ActionsData?.[v.anim]; if (A && !A.loop && V.Actions?.has?.(v.anim)) return v.anim; } } catch { /* */ } return null; }   // (a one-shot only: their work move plays once and they carry on)
  // the A1 actions' footsteps (an action's "step" frames, the way the old placeholders' steps sounded), and a weapon in
  // hand slung on his back for the verbs (hiding, climbing, rummaging: both hands busy; the controller's holster rule)
  function install() {
    const A = root.Pip?.Anims?.all; if (!A) return 0; let n = 0;
    for (const [id, a] of Object.entries(V.ActionsData ?? {})) {
      if (!/^(vb|sm)_/.test(id) || !A[id]) continue;
      if (/^vb_/.test(id)) A[id].fidget = true;
      if (A[id].steps) continue; const st = a.frames.map((f, i) => (f.ev === "step" ? i : -1)).filter((i) => i >= 0); if (st.length) { A[id].steps = st; n++; }
    }
    return n;
  }
  (V.DevCommands ??= []).push((cmd, { ok, err }) => {
    cmd("actset", { help: "actset [<piece name> | list] — the animation set a piece belongs to and its verbs (creator C40.4)", run(a) {
      if (!a[0] || a[0] === "list") return SETS().map((s) => ok(`${s.id} (${s.family}) · ${s.verbs.length} verbs, ${s.verbs.filter((v) => v.does).length} played`));
      const s = familyOf(a[0]); if (!s) return [err(`"${a[0]}" isn't in a family (actset list)`)];
      return [ok(`${a[0]} → ${s.id} (${s.name})`), ...verbs(a[0]).map((v) => ok(`  ${v.does ? "▶" : "·"} ${label(v, a[0])} · ${v.anim}${anim(v) && anim(v) !== v.anim ? " (now " + anim(v) + ")" : ""}`))];
    } });
  });
  V.ActSets = { sets: SETS, familyOf, verbs, playable, size, anim, label, useAnim, npcAct, install, _score: score };
})(typeof window !== "undefined" ? window : globalThis);
