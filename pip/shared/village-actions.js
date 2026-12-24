// The Action Studio's actions in the game (creator PLAN §17.3, phase C17). Every action saved in the studio
// (assets/actions/<id>.json, its compiled `game` block bundled into shared/village-actions-data.js as Village.ActionsData)
// becomes an act anyone can play, by its id, in both styles:
//   - Pip: a Pip.Anims entry (game.doSpecial(id), the scene step "act", the dev console "action play <id>"); 3D draws
//     the frames' poses; 2D shows the action's 2D pose family (map2d.pip, by progress, or a frame's own m2d pick)
//   - Mom, GrandPip (and any rig character the family's act code draws): setAct(n, id) plays it; 3D wraps
//     Pip.FamilyAnim.pose (the action's pose over the act's own extras), 2D wraps OldNPC.frame (map2d.npc)
//   - events: "step" (a footstep), "hit", "contact", "sfx:<name>" (a sound), "fx:<name>" (dust, sparkle, notes…)
//   - the 2D track (creator C13): an action whose track2d is "derived" draws every 2D frame from its own rig frame (the
//     look transform, Village.GroupScenes.flat2d: the same pixels as the studio), for whoever plays it; a frame with its
//     own hand-drawn 2D drawing (frames[i].d2[front | back | side], the west side mirrored) shows that drawing instead,
//     when the one playing it is the one it was drawn for. Pip: render2d asks pip2d(); the family and the cast: OldNPC.frame
//   Village.Actions = { list(), get(id), has(id), dur(id) → s, frameAt(id, t) → { i, f }, register(block), install(),
//                       onPipFrame(anim, i, game, pc) (game.js calls it on each new frame of a special), play(id, who),
//                       pip2d(anim, fi, dir, game) → a 2D canvas (anchored for render2d) | null, frame2d(id, i, dir, o) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip;
  const REG = new Map();
  const total = (a) => a.frames.reduce((s, f) => s + f.d, 0) || 1;
  // the frame showing t seconds in (looping actions wrap; one-shots hold the last frame)
  function frameAt(id, t) {
    const a = REG.get(id); if (!a) return null;
    const T = total(a); let ms = Math.max(0, t * 1000); ms = a.loop ? ms % T : Math.min(ms, T - 1);
    let s = 0; for (let i = 0; i < a.frames.length; i++) { s += a.frames[i].d; if (ms < s) return { i, f: a.frames[i] }; }
    return { i: a.frames.length - 1, f: a.frames[a.frames.length - 1] };
  }
  function register(a) {
    if (!a?.id || !Array.isArray(a.frames) || !a.frames.length) return false;
    REG.set(a.id, a);
    if (typeof C2 !== "undefined") for (const k of [...C2.keys()]) if (k.split("|")[1] === a.id) C2.delete(k);   // (C13: a re-registered action draws its new 2D frames)
    const An = P?.Anims, R = P?.Rig; if (!An?.all || !R?.pose) return true;
    const m2d = a.frames.map((f) => f.m2d ?? null);
    An.all[a.id] = { name: a.id, group: "Actions", label: a.name, loop: Boolean(a.loop), ...(a.face ? { face: a.face } : {}), custom: true, action: a.id,
      frames: a.frames.map((f) => ({ p: R.pose(f.p), d: f.d, ...(f.ev ? { ev: f.ev } : {}) })), map2d: a.map2d?.pip || "", ...(m2d.some(Boolean) ? { map2dFrames: m2d } : {}) };
    return true;
  }
  function install() { for (const a of Object.values(V.ActionsData ?? {})) register(a); wrap3d(); wrap2d(); return REG.size; }

  // ---- the family's 3D: their act's own extras (the dress, a held thing), the action's pose
  let w3 = false;
  function wrap3d() {
    const FA = P?.FamilyAnim; if (w3 || !FA?.pose) return; w3 = true;
    const orig = FA.pose;
    FA.pose = function (n, c) {
      const a = n && REG.get(n.act); if (!a) return orig.call(this, n, c);
      const base = orig.call(this, { ...n, act: "stand" }, c), fr = frameAt(a.id, n.actT ?? 0);
      return { ...base, pose: { ...base.pose, ...P.Rig.pose(fr.f.p) }, ...(a.face ? { dir: a.face } : {}) };
    };
  }
  // ---- the 2D track (C13): hand-drawn frames by view, or frames derived from the rig frame
  const VIEW_PIP = { S: "front", N: "back", E: "side", SE: "side", NE: "side", W: "side", SW: "side", NW: "side" };
  const VIEW_NPC = { S: "front", N: "back", E: "side", SE: "front", NE: "back", W: "side", SW: "front", NW: "back" };
  const C2 = new Map(), C2MAX = 600;
  const keep2 = (k, v) => { C2.set(k, v); if (C2.size > C2MAX) C2.delete(C2.keys().next().value); return v; };
  const doc0 = () => root.document;
  // a drawing's rows → { c, ax, ay } (mirrored for the west side: the anchor stays on its pixel column)
  function drawnCanvas(dr, mirror) {
    const w = Math.max(...dr.rows.map((r) => r.length)), h = dr.rows.length, c = doc0()?.createElement("canvas"); if (!c) return null;
    c.width = w; c.height = h; const g = c.getContext("2d");
    dr.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const hex = dr.pal[row[x]]; if (row[x] === "." || !hex) continue; g.fillStyle = hex; g.fillRect(mirror ? w - 1 - x : x, y, 1, 1); } });
    const ax = -dr.dx; return { c, ax: mirror ? w - 1 - ax : ax, ay: -dr.dy, w, h, drawn: true };
  }
  // whose drawing it is: the action's own body (a stand-in's drawings are anyone's)
  const drawnFor = (a, who) => !a.who || a.who === who || String(a.who).startsWith("stand-in:");
  // o: { who (pip | an npc id), pose (the full pose, for a derived frame), outfit } → { c, ax, ay } | null
  function frame2d(id, i, dir, o = {}) {
    const a = REG.get(id), f = a?.frames[i]; if (!f) return null;
    const pip = o.who === "pip", view = (pip ? VIEW_PIP : VIEW_NPC)[dir] ?? "front", mirror = view === "side" && /W/.test(dir);
    const dr = f.d2?.[view];
    if (dr && drawnFor(a, o.who)) { const k = "d|" + id + "|" + i + "|" + view + "|" + (mirror ? 1 : 0); return C2.get(k) ?? keep2(k, drawnCanvas(dr, mirror)); }
    if (a.track2d !== "derived") return null;
    const R = P?.Rig, GS = V.GroupScenes; if (!R?.render || !GS?.flat2d || !o.pose) return null;
    const ok = typeof o.outfit === "string" ? o.outfit : o.outfitKey ?? (o.outfit ? "o" : "");
    const k = "r|" + id + "|" + i + "|" + dir + "|" + (o.who ?? "") + "|" + ok;
    let hit = C2.get(k); if (hit) return hit;
    try { const fr = R.render(o.pose, { dir, outfit: o.outfit }); hit = GS.flat2d(fr); hit.derived = true; } catch (e) { console.warn("action 2D frame", id, e); return null; }
    return keep2(k, hit);
  }
  // Pip in 2D (render2d's pipSprite): a canvas lined up for its fixed anchor (16, 29): padLeft / padTop say how much more room it has
  function pip2d(anim, fi, dir, game) {
    const a = REG.get(anim); if (!a || (a.track2d !== "derived" && !a.frames.some((f) => f.d2))) return null;
    const f = a.frames[fi]; if (!f) return null;
    const outfit = game?.wardrobe?.rigOutfit?.(game?.pc?.trying) ?? "peasant";
    const fr = frame2d(anim, fi, dir, { who: "pip", pose: P.Rig.pose(f.p), outfit, outfitKey: typeof outfit === "string" ? outfit : JSON.stringify(outfit).length + "|" + (game?.pc?.trying ?? "") });
    if (!fr) return null;
    if (fr._pip) return fr._pip;
    const pl = Math.max(0, fr.ax - 16), pt = Math.max(0, fr.ay - 29), c = doc0().createElement("canvas");
    c.width = Math.max(32 + pl, 16 + pl - fr.ax + fr.c.width); c.height = Math.max(32 + pt, 29 + pt - fr.ay + fr.c.height);
    c.getContext("2d").drawImage(fr.c, 16 + pl - fr.ax, 29 + pt - fr.ay);
    if (pl) c.padLeft = pl; if (pt) c.padTop = pt;
    fr._pip = c; return c;
  }
  // an npc's 2D frame of an action (the family and the cast; a cast member reaches here as its borrowed set: n.key)
  function npc2d(a, n) {
    if (a.track2d !== "derived" && !a.frames.some((f) => f.d2)) return null;
    const fa = frameAt(a.id, n.actT ?? 0); if (!fa) return null;
    const castId = n.cast ? n.id : n.key && V.CastLook?.get?.(n.key) ? n.key : null, who = castId ?? n.id, dir = n.look ?? n.dir ?? "S";
    let pose = null, outfit = null;
    if (a.track2d === "derived") {
      try { const r = P.FamilyAnim.pose(castId ? { ...n, id: castId, cast: true } : n, { t: 0, rock: 0, rock2: 0, beat: -1, wind: 0.3 }); pose = r.pose; outfit = r.outfit; } catch (e) { return null; }
    }
    return frame2d(a.id, fa.i, a.face ?? dir, { who, pose, outfit, outfitKey: who });
  }

  // ---- the family's 2D: the action's 2D pose family (OldNPC knows the family's acts), by progress
  let w2 = false, tries = 0;
  function wrap2d() {
    const O = root.OldNPC; if (w2) return;
    if (!O?.frame) { if (root.setTimeout && tries++ < 240) root.setTimeout(wrap2d, 250); return; }
    w2 = true; const orig = O.frame;
    O.frame = function (n) {
      const a = n && REG.get(n.act); if (!a) return orig.call(this, n);
      { const x = npc2d(a, n); if (x) return x; }   // (C13: the 2D track)
      const T = total(a) / 1000, t = n.actT ?? 0, k = a.loop ? (t % T) / T : Math.min(0.999, t / T);
      return orig.call(this, { ...n, act: a.map2d?.npc || "stand", actT: t, k, ...(a.face ? { dir: a.face } : {}) });
    };
  }

  // ---- events (Pip: game.js calls this for every new frame of a special; the family: their act's frame changes)
  function fire(ev, at, game) {
    if (!ev) return;
    const sfx = (name) => { try { game?.audio?.sfx?.(name, at); } catch { /* no sound */ } };
    if (ev === "step") sfx(game?.house?.inside ? "stepWood" : "stepGrass");
    else if (ev === "hit") sfx("whack");
    else if (ev.startsWith("sfx:")) sfx(ev.slice(4));
    else if (ev.startsWith("fx:")) { try { game?.renderer?.fx?.(ev.slice(3), { n: 3 }); } catch { /* no effect */ } }
  }
  function onPipFrame(anim, i, game, pc) {
    const a = REG.get(anim); if (!a) return;
    const f = a.frames[i]; if (!f) return;
    for (const ev of f.evs ?? (f.ev ? [f.ev] : [])) fire(ev, pc ? { x: pc.x, y: pc.y } : {}, game);
  }
  // the dev console's "action play <id> [pip|mom|grandpip]": Pip through doSpecial, the family through their act
  function play(id, who = "pip", game = root.pipGame) {
    const a = REG.get(id); if (!a) return { ok: false, msg: `no action "${id}"` };
    if (who === "pip") { const s = game?.doSpecial?.(id, { force: true }); return { ok: s != null && s !== 0 || Boolean(game?.special), msg: `Pip plays "${a.name}" (${(total(a) / 1000).toFixed(2)} s)` }; }
    const n = game?.vil?.npcs?.[who];
    if (!n) return { ok: false, msg: `nobody called "${who}" here` };
    n.act = id; n.actT = 0; n.actDur = a.loop ? 0 : total(a) / 1000; n.k = 0;
    return { ok: true, msg: `${who} plays "${a.name}"` };
  }
  V.Actions = { list: () => [...REG.values()].map((a) => ({ id: a.id, name: a.name, who: a.who, loop: a.loop, ms: total(a), frames: a.frames.length })), get: (id) => REG.get(id) ?? null, has: (id) => REG.has(id), dur: (id) => (REG.has(id) ? total(REG.get(id)) / 1000 : null), frameAt, register, install, onPipFrame, fire, play, frame2d, pip2d, unregister: (id) => { REG.delete(id); if (P?.Anims?.all?.[id]?.custom) delete P.Anims.all[id]; for (const k of [...C2.keys()]) if (k.split("|")[1] === id) C2.delete(k); } };
  install();
})(typeof window !== "undefined" ? window : globalThis);
