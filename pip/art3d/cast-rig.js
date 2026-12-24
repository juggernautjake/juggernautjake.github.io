// The cast's 3D bodies (creator PLAN §15.1, phase C11): characters made in the creator suite drawn by the family's own
// rig, through the family's own frame path, in every act and all 8 directions. Two halves:
//   · worker-safe (the rig workers import this after humanoid-paint.js, art3d/rig-worker.js): Pip.Rig.render draws a
//     cast outfit's painted decals (outfit.decals, C8.3 paint on the body: Village.HumanoidPaint) on the main thread and
//     in the workers alike. An outfit without decals renders exactly as before (the family's never have any).
//   · the main thread (the game): Pip.CastAnim.pose(n, ctx) plays any of Mom's or GrandPip's acts on a cast member's own
//     body (Village.Humanoid: its act set borrowed, its outfit its own), and Pip.FamilyAnim.pose hands every cast member
//     (n.cast) to it, so render3d's npcFrame, the house's indoor draw and every other caller draw them unchanged.
//   Village.CastLook = { set(id, doc), get(id) → { doc, like, outfit, spec? }, del(id), ids() }: who's in the cast and how
//     they look (shared/village-cast.js keeps it; art2d/cast-art.js adds the 2D spec).
//   n._lod (set by the cast runtime for the members past the drawing budget): their loops step at a coarser rate, so
//     fewer distinct frames are asked of the workers (PLAN §14.11: ≤ 8 cast members drawn at full rate at once).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip, R = P?.Rig;
  if (!R?.render) return;

  // ---------------------------------------------------------------------------------------------- paint (worker-safe)
  if (!R._castPaint) {
    const r0 = R.render;
    R.render = function (p, o) {
      const of = o && typeof o.outfit === "object" ? o.outfit : null, HP = V.HumanoidPaint;
      if (!of?.decals?.length || !HP) return r0.call(this, p, o);
      const fr = r0.call(this, p, { ...o, pick: true });
      HP.apply3d(fr, { decals: of.decals });
      if (!o.pick) delete fr.pick;
      return fr;
    };
    R._castPaint = true;
  }

  // ---------------------------------------------------------------------------------------------- the looks
  const LOOKS = new Map();
  const H = () => V.Humanoid;
  const CastLook = {
    set(id, doc) {
      const Hm = H(); if (!Hm || !doc) return null;
      const like = Hm.likeOf(doc) === "grandpip" ? "grandpip" : "mom";
      let outfit = Hm.compile(doc);
      if (V.HumanoidPaint?.painted(doc)) outfit = { ...outfit, decals: JSON.parse(JSON.stringify(doc.decals)) };
      const L = { doc, like, outfit, spec: null, side: {} };
      LOOKS.set(id, L); return L;
    },
    get: (id) => LOOKS.get(id) ?? null,
    del: (id) => LOOKS.delete(id),
    ids: () => [...LOOKS.keys()],
  };
  V.CastLook = CastLook;

  // ---------------------------------------------------------------------------------------------- the acts (main thread)
  // the suite's plain act names → each borrowed set's own (as Village.Humanoid.pose: Mom sits by sitting down)
  function flat(n) { const q = {}; for (const k in n) q[k] = n[k]; return q; }
  function pose(n, c, orig) {
    const Lk = CastLook.get(n.id), FA = P.FamilyAnim;
    const q = flat(n), like = Lk?.like ?? "mom";
    q.id = like; q.cast = false; q.hat = null; q.pipeKind = null; q.key = n.id;
    if (q.act === "idle") q.act = "stand";
    if (q.act === "sit") { q.seated = true; if (like === "mom") { q.act = "sitDown"; q.k = 0.99; q.actDur = 1; } }
    if (q.seated) q.inside = true;   // (never rocking with the family's porch rockers)
    if (n._lod) { q.actT = Math.floor((q.actT ?? 0) * 4) / 4; q.gait = Math.floor((q.gait ?? 0) * 6) / 6; }
    // (the borrowed set's own side memory stays the family's: the cast member keeps its own)
    const ls = FA?.lastSide, had = ls ? Object.prototype.hasOwnProperty.call(ls, like) : false, keep = ls?.[like];
    if (ls && Lk) { if (Lk.side.v == null) delete ls[like]; else ls[like] = Lk.side.v; }
    let r;
    try { r = orig.call(FA, q, c); }
    finally { if (ls && Lk) { Lk.side.v = ls[like]; if (had) ls[like] = keep; else delete ls[like]; } }
    const p = { ...r.pose }; delete p.strawHat;
    return { outfit: Lk?.outfit ?? r.outfit, pose: p, dir: r.dir };
  }
  const CastAnim = { pose: (n, c) => pose(n, c, P.FamilyAnim?._castOrig ?? P.FamilyAnim?.pose) };
  P.CastAnim = CastAnim;
  // every caller of FamilyAnim.pose (render3d's npcFrame, the house indoors, the window views) gets cast members drawn
  const FA = P.FamilyAnim;
  if (FA?.pose && !FA._castOrig) {
    const orig = FA.pose; FA._castOrig = orig;
    FA.pose = function (n, c) { return n?.cast && CastLook.get(n.id) ? pose(n, c, orig) : orig.call(this, n, c); };
  }
})(typeof window !== "undefined" ? window : globalThis);
