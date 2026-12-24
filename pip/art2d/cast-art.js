// The cast's 2D bodies (creator PLAN §15.1, phase C11): a character made in the creator suite drawn in the old style
// by OldNPC (art2d/npc-art.js) from its 2D twin, the spec art2d/humanoid2d.js builds from the same document (C7.7), with
// the acts of the set it borrows (Mom's or GrandPip's; sitting is GrandPip's one seated stance for everyone, as
// Village.Humanoid2D.frame does). Painted decals are baked into the spec when art3d/humanoid-paint.js is loaded.
//   OldNPC.frame hands every cast member (n.cast, with a look in Village.CastLook) to Village.CastArt.frame, so render2d's
//   draw, the house's indoor draw and every other caller draw them unchanged. OldNPC may load after this file (render2d
//   loads the old art itself when the page didn't): the hook goes in as soon as it's there.
//   Village.CastArt = { frame(n) → { c, ax, ay } | null, spec(id) → the 2D spec (cached), forget(id) }
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const look = (id) => V.CastLook?.get(id) ?? null;
  function spec(id) {
    const Lk = look(id); if (!Lk) return null;
    if (!Lk.spec && V.Humanoid2D) { try { Lk.spec = V.Humanoid2D.specFor(Lk.doc); } catch (e) { console.warn("cast 2D twin:", id, e); } }
    return Lk.spec;
  }
  function flat(n) { const q = {}; for (const k in n) q[k] = n[k]; return q; }
  let orig = null;
  function frame(n) {
    const S = spec(n.id); if (!S || !orig) return null;
    const q = flat(n);
    q.id = S.like === "grandpip" ? "grandpip" : "mom"; q.spec = S; q.cast = false; q.hat = null; q.pipeKind = null; q.key = n.id;
    if (q.act === "idle") q.act = "stand";
    if (q.act === "sit" || q.seated) { q.id = "grandpip"; q.act = "sit"; q.seated = true; }
    if (n._lod) q.actT = Math.floor((q.actT ?? 0) * 4) / 4;
    return orig.call(root.OldNPC, q);
  }
  let tries = 0;
  function hook() {
    const O = root.OldNPC;
    if (!O?.frame) { if (root.setTimeout && tries++ < 400) root.setTimeout(hook, 250); return; }
    if (O._castOrig) return;
    orig = O.frame; O._castOrig = orig;
    O.frame = function (n) { if (n?.cast && look(n.id)) { const f = frame(n); if (f) return f; } return orig.call(this, n); };
  }
  hook();
  V.CastArt = { frame, spec, forget: (id) => { const Lk = look(id); if (Lk) Lk.spec = null; }, hooked: () => Boolean(orig) };
})(typeof window !== "undefined" ? window : globalThis);
