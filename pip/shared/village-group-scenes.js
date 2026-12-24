// Group actions in the game: "scene animations" for two to six actors (creator PLAN §17.4, phase C18). Made in the
// creator suite's Action Studio (Alt+0 → Group), saved as "pip-scene" files (assets/scenes/<id>.json), their compiled
// `game` blocks bundled into shared/village-group-scenes-data.js as Village.GroupScenesData. Each one is a shared
// timeline: every actor's poses (the rig's own format) on the same frames, where they stand round an anchor (the
// stage), contact points (hand to hand, hands under a body) and a root offset per frame (a body lifted, carried, tossed).
//
// One geometry for the studio and the game (isomorphic, plain script):
//   world space: X east, Z south (toward the camera), H up, in rig pixels. The rig's camera looks down 16°, so a point
//   lands on the screen at (X, Z·sin16 − H·cos16) and its depth is Z·cos16 + H·sin16 (bigger = nearer). A body's own
//   points (its skeleton: hands, feet, chest, hips…) go to world by its facing: [−x·cos φ + z·sin φ, y, x·sin φ + z·cos φ]
//   (φ: S 0, SE 45, E 90 … SW 315), as the rig draws them. The mirrored facings (W, SW, NW) are drawn by the rig as the
//   east side flipped: the pose is mirrored first (mirrorPose), so the left hand stays the left hand in 3D and a contact
//   made facing east still meets facing west. Turning the whole group (the heading) is a rigid turn about the anchor, so
//   contacts solved once hold in all 8 directions.
//   GroupScenes.{ D8, FACE, turnDir, turnXZ, mirrorPose, isMirrored, attach(outfit, pose, face) → { handL, …: [X, H, Z] },
//     solve(scene, outfits, o) → { poses, report } (the contact solver: hands moved by IK to their contact points; arms
//     stretched a little past their reach only when they must), screen(P), depth(P), outfitOf(who, game), standIn(kind),
//     flat2d(rigFrame) → { c, ax, ay } (the flat 2D look of a rig frame, ×0.6: majority vote, tones folded, 2D ink) }
// The game side (puppets: the actors are drawn from the scene's own frames while it plays, exactly as the studio shows):
//   GroupScenes.{ list(), get(id), has(id), register(block), dur(id), frameAt(id, t),
//     prepare(id, { cast: { role: who }, at: { x, y }, heading, game }) → { ok, spots: { role: { x, y, face } }, show }
//     begin(show) · tick(dt) → done · end() → where everyone stands · active · hides(id) · ents(o) (the renderers' hook:
//     pushes one entity per actor into the depth-sorted list, in either style) }
// The scene player (shared/village-scene-player.js, step "group") walks the actors to their spots, plays it and lets
// them go; the dev console's "group play <id>" does the same through a one-step cutscene.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const P = () => root.Pip;
  const D8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  const FACE = { S: 0, SE: 45, E: 90, NE: 135, N: 180, NW: 225, W: 270, SW: 315 };
  const MIRRORED = { W: 1, SW: 1, NW: 1 };
  const PITCH = 16 * Math.PI / 180, CP = Math.cos(PITCH), SP = Math.sin(PITCH);
  const K2 = 0.6, INK2 = [0x2a, 0x1c, 0x24], INNER2 = [0x5c, 0x3b, 0x3b];
  const ATTACH = ["handL", "handR", "head", "top", "chest", "back", "hips", "shoulderL", "shoulderR", "footL", "footR", "elbowL", "elbowR", "kneeL", "kneeR"];
  const HANDS = { handL: "armL", handR: "armR" };
  const cp = (v) => (v == null || typeof v !== "object" ? v : JSON.parse(JSON.stringify(v)));
  const r3 = (v) => Math.round(v * 1000) / 1000;

  // ---------------------------------------------------------------------------------------------- directions
  const turnDir = (dir, heading = "S") => D8[(D8.indexOf(dir) + D8.indexOf(heading) + 8) % 8] ?? dir;
  // a stage point (x east, y south) turned with the group: S is as authored, E a quarter turn (what faced S faces E)
  function turnXZ(x, z, heading = "S") { const h = FACE[heading] * Math.PI / 180, c = Math.cos(h), s = Math.sin(h); return [r3(x * c + z * s), r3(-x * s + z * c)]; }
  const isMirrored = (dir) => Boolean(MIRRORED[dir]);
  // the same pose seen in a mirror (left ⇄ right): the rig draws W as E flipped, so a pose facing W is mirrored first
  function mirrorPose(p0) {
    const p = cp(p0) ?? {};
    const neg = (v, i = 0) => { if (!Array.isArray(v)) return v; const o = v.slice(); o[i] = -o[i]; return o; };
    const L = { armL: p.armR, armR: p.armL, legL: p.legR, legR: p.legL };
    for (const [k, v] of Object.entries(L)) { if (v === undefined) delete p[k]; else p[k] = v; }
    if (typeof p.x === "number") p.x = -p.x;
    if (typeof p.twist === "number") p.twist = -p.twist;
    if (typeof p.side === "number") p.side = -p.side;
    if (Array.isArray(p.head)) p.head = [p.head[0], -(p.head[1] ?? 0), -(p.head[2] ?? 0)];
    if (Array.isArray(p.rot)) p.rot = [p.rot[0], -(p.rot[1] ?? 0), -(p.rot[2] ?? 0)];
    for (const k of ["hair", "tail", "hem", "look", "off"]) if (Array.isArray(p[k])) p[k] = neg(p[k]);
    if (Array.isArray(p.smear)) p.smear = p.smear.map(([a, b, r]) => [neg(a), neg(b), r]);
    return p;
  }

  // ---------------------------------------------------------------------------------------------- bodies
  const mv = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const mtv = (M, v) => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a) => Math.hypot(a[0], a[1], a[2]);
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const mm = (A, B) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c]; return o; };
  const outfitObj = (o) => (typeof o === "string" ? P()?.Rig?.OUTFITS?.[o] ?? null : o ?? null);
  // the rig's skeleton for a body (its measures and posture, as Pip.Rig.render uses them for one frame)
  function skeletonOf(outfit, pose) {
    const R = P().Rig, of = outfitObj(outfit), p = R.pose(pose ?? {});
    if (of?.posture) { const ps = of.posture, h = ps.head; p.lean += ps.lean ?? 0; if (h) p.head = [p.head[0] + (h[0] ?? 0), p.head[1] + (h[1] ?? 0), p.head[2] + (h[2] ?? 0)]; }
    const save = { ...R.BODY, head: R.BODY.head };
    if (of?.measures) for (const [k, v] of Object.entries(of.measures)) if (k in R.BODY) R.BODY[k] = Array.isArray(v) ? v.slice() : v;
    try { return { sk: R._skeleton(p), p, body: { ...R.BODY, head: R.BODY.head.slice() } }; } finally { Object.assign(R.BODY, save); }
  }
  // body space → the body's own frame turned to world (the rig camera's world(), without the facing)
  function bodyXf(p) {
    const rot = p.rot ?? [0, 0, 0], any = rot[0] || rot[1] || rot[2], RM = any ? mm(Ry(rot[1]), mm(Rx(rot[0]), Rz(rot[2]))) : null, rotY = p.rotY ?? 7, off = p.off ?? [0, 0, 0];
    const fwd = (q) => { if (any) q = add(mv(RM, [q[0], q[1] - rotY, q[2]]), [off[0], rotY + off[1], off[2]]); return [q[0] * p.sx, q[1] * p.sy, q[2] * p.sx]; };
    const back = (q) => { q = [q[0] / p.sx, q[1] / p.sy, q[2] / p.sx]; if (any) { const t = mtv(RM, [q[0] - off[0], q[1] - rotY - off[1], q[2] - off[2]]); q = [t[0], t[1] + rotY, t[2]]; } return q; };
    return { fwd, back };
  }
  const toWorld = (q, face) => { const f = FACE[face] * Math.PI / 180, c = Math.cos(f), s = Math.sin(f); return [-q[0] * c + q[2] * s, q[1], q[0] * s + q[2] * c]; };
  const fromWorld = (w, face) => { const f = FACE[face] * Math.PI / 180, c = Math.cos(f), s = Math.sin(f); return [-w[0] * c + w[2] * s, w[1], w[0] * s + w[2] * c]; };   // (the turn is its own inverse here)
  // where a body's points are, in world space relative to its feet ([X, H, Z]), facing `face`
  function attach(outfit, pose, face = "S") {
    const { sk, p, body } = skeletonOf(outfit, pose), X = bodyXf(p), T = sk.T, w = (q) => toWorld(X.fwd(q), face);
    const out = { handL: sk.sides.L.wr, handR: sk.sides.R.wr, footL: sk.sides.L.ankle, footR: sk.sides.R.ankle, shoulderL: sk.sides.L.sh, shoulderR: sk.sides.R.sh, elbowL: sk.sides.L.el, elbowR: sk.sides.R.el, kneeL: sk.sides.L.knee, kneeR: sk.sides.R.knee,
      head: sk.head.c, top: add(sk.head.c, [0, body.head[1] + 2, 0]), chest: add(T.o, mv(T.M, [0, 6, 3])), back: add(T.o, mv(T.M, [0, 6, -3.5])), hips: T.o };
    const res = {}; for (const [k, q] of Object.entries(out)) res[k] = w(q);
    return res;
  }
  // move one hand (IK target) so its wrist reaches world point W (relative to the body's feet); → { pose, short } (px it
  // can't reach even with the arm stretched to `stretch`)
  function reach(outfit, pose, face, hand, W, stretch = 1.25) {
    const { sk, p, body } = skeletonOf(outfit, pose), X = bodyXf(p), side = hand === "handL" ? "L" : "R", s = sk.sides[side], sgn = side === "L" ? -1 : 1;
    const B = X.back(fromWorld(W, face)), loc = mtv(sk.T.M, sub(B, s.sh)), tgt = [r3(sgn * loc[0]), r3(loc[1]), r3(loc[2])];
    const arm = HANDS[hand], q = cp(pose) ?? {}, A = { ...(q[arm] ?? {}) };
    A.hand = tgt;
    const d = len(sub(B, s.sh)), max0 = body.upperArm + body.foreArm - 0.05;
    let short = 0;
    if (d > max0) { const k = Math.min(stretch, (d + 0.06) / (body.upperArm + body.foreArm)); if (k > 1.001) A.reach = r3(k); short = Math.max(0, d - ((body.upperArm + body.foreArm) * Math.max(1, k) - 0.05)); }
    else if (A.reach) delete A.reach;
    q[arm] = A;
    return { pose: q, short };
  }

  // ---------------------------------------------------------------------------------------------- the stage
  // an actor's feet in world space on frame i: its spot on the stage plus that frame's root offset ([x east, y south, z up])
  const feetOf = (st, off) => [(st?.x ?? 0) + (off?.[0] ?? 0), (off?.[2] ?? 0), (st?.y ?? 0) + (off?.[1] ?? 0)];
  const screen = (P3) => [P3[0], P3[2] * SP - P3[1] * CP];
  const depth = (P3) => P3[2] * CP + P3[1] * SP;
  // the contact solver. scene: { stage: { role: { x, y, face } }, tracks: { role: [{ p, off }] }, contacts: [{ name, from, to,
  // a: { role, at, off? }, b: { role, at, off? } }] }; outfits: { role: outfit } → { poses: { role: [pose] }, report: [{ contact,
  // i, gap (px, before), err (px, after), short }] }. Hands move (IK targets; feet stay planted); a hand meets a hand
  // half way; a hand meets a body point where it is; past the stretched arms' reach the movers lean in (o.lean: false
  // never). Frames without a contact are left exactly as they were.
  function solve(scene, outfits, o = {}) {
    const roles = Object.keys(scene.tracks ?? {}), n = Math.max(0, ...roles.map((r) => scene.tracks[r].length));
    const poses = {}; for (const r of roles) poses[r] = scene.tracks[r].map((f) => cp(f.p) ?? {});
    const report = [];
    const pt = (role, at, i, off) => {
      const st = scene.stage?.[role] ?? {}, f = scene.tracks[role]?.[i]; if (!f) return null;
      const A = attach(outfits[role], poses[role][i], st.face ?? "S")[at]; if (!A) return null;
      const F = feetOf(st, f.off);
      return [F[0] + A[0] + (off?.[0] ?? 0), F[1] + A[1] + (off?.[2] ?? 0), F[2] + A[2] + (off?.[1] ?? 0)];
    };
    const dist = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) : NaN);
    // where two hands meet: half way, when both arms reach it. Else (actors stood a little far apart) the point that leaves
    // the least gap: inside both arms' reach if there is one, or on the line between the shoulders, each arm short by the
    // same; half way off that line both arms fall short of it at an angle and leave more (C16: "F fits the hands again")
    const stretch = o.stretch ?? 1.25;
    const armOf = (side, i) => { const { body } = skeletonOf(outfits[side.role], poses[side.role][i]); return { s: pt(side.role, side.at === "handL" ? "shoulderL" : "shoulderR", i, side.off), L: (body.upperArm + body.foreArm) * stretch - 0.06 }; };
    const toward = (s, q, L) => { const d = dist(s, q); return d <= L ? q : [s[0] + (q[0] - s[0]) * L / d, s[1] + (q[1] - s[1]) * L / d, s[2] + (q[2] - s[2]) * L / d]; };
    function meet(k, i, A, B) {
      let M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2];
      const a = armOf(k.a, i), b = armOf(k.b, i); if (!a.s || !b.s) return M;
      if (dist(a.s, M) <= a.L && dist(b.s, M) <= b.L) return M;
      const D = dist(a.s, b.s);
      if (D >= a.L + b.L) { const t = (a.L + (D - a.L - b.L) / 2) / D; return [a.s[0] + (b.s[0] - a.s[0]) * t, a.s[1] + (b.s[1] - a.s[1]) * t, a.s[2] + (b.s[2] - a.s[2]) * t]; }
      for (let j = 0; j < 32 && (dist(a.s, M) > a.L + 1e-4 || dist(b.s, M) > b.L + 1e-4); j++) M = toward(b.s, toward(a.s, M, a.L), b.L);   // (into both reaches: the nearest such point to half way, near enough)
      return M;
    }
    // past the arms' reach even stretched (actors stood a little too far apart): the movers lean in, just as far as it
    // takes. Their torsos (lean, twist, side: the feet stay planted) turn in small steps, each step kept only when it brings
    // the shoulders nearer, within the pose's ranges and a modest turn from the pose as drawn. Contacts in reach: untouched
    const TORSO = { lean: [-0.6, 0.7, 0.4], twist: [-0.6, 0.6, 0.45], side: [-0.4, 0.4, 0.25] };
    function leanIn(k, i, ha, hb) {
      if (o.lean === false) return;
      const movers = [[k.a, ha], [k.b, hb]].filter(([, m]) => m).map(([s]) => s);
      const short = () => { const a = ha ? armOf(k.a, i) : null, b = hb ? armOf(k.b, i) : null;
        if (a && b) return dist(a.s, b.s) - a.L - b.L;
        return a ? dist(a.s, pt(k.b.role, k.b.at, i, k.b.off)) - a.L : dist(b.s, pt(k.a.role, k.a.at, i, k.a.off)) - b.L; };
      let now = short(); if (!(now > 0)) return;
      for (let step = 0.04; step > 0.003 && now > -0.03; step /= 2) for (let better = true; better && now > -0.03;) {
        better = false;
        for (const s of movers) for (const [key, [lo, hi, most]] of Object.entries(TORSO)) for (const dir of [1, -1]) {
          const p = poses[s.role][i], v0 = p[key] ?? 0, base = scene.tracks[s.role][i].p?.[key] ?? 0;
          const v = r3(Math.min(hi, base + most, Math.max(lo, base - most, v0 + dir * step))); if (v === v0) continue;
          p[key] = v; const t = short();
          if (t < now - 1e-4) { now = t; better = true; } else p[key] = v0;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const here = (scene.contacts ?? []).filter((k) => i >= (k.from ?? k.t ?? 0) && i <= (k.to ?? k.from ?? k.t ?? 0) && poses[k.a?.role] && poses[k.b?.role]);
      if (!here.length) continue;
      const gaps = here.map((k) => dist(pt(k.a.role, k.a.at, i, k.a.off), pt(k.b.role, k.b.at, i, k.b.off)));
      const shorts = here.map(() => 0);
      for (let pass = 0; pass < (o.passes ?? 3); pass++) {
        here.forEach((k, j) => {
          if (!pt(k.a.role, k.a.at, i, k.a.off) || !pt(k.b.role, k.b.at, i, k.b.off)) return;
          const ha = HANDS[k.a.at] && !scene.tracks[k.a.role][i].lockHands, hb = HANDS[k.b.at] && !scene.tracks[k.b.role][i].lockHands;
          if (!ha && !hb) return;
          leanIn(k, i, ha, hb);
          const A = pt(k.a.role, k.a.at, i, k.a.off), B = pt(k.b.role, k.b.at, i, k.b.off);
          const M = ha && hb ? meet(k, i, A, B) : ha ? B : A;
          let sh = 0;
          for (const [side, moves] of [[k.a, ha], [k.b, hb]]) {
            if (!moves) continue;
            const st = scene.stage?.[side.role] ?? {}, F = feetOf(st, scene.tracks[side.role][i].off);
            const W = [M[0] - F[0] - (side.off?.[0] ?? 0), M[1] - F[1] - (side.off?.[2] ?? 0), M[2] - F[2] - (side.off?.[1] ?? 0)];
            const r = reach(outfits[side.role], poses[side.role][i], st.face ?? "S", side.at, W, o.stretch ?? 1.25);
            poses[side.role][i] = r.pose; sh = Math.max(sh, r.short);
          }
          shorts[j] = sh;
        });
      }
      here.forEach((k, j) => report.push({ contact: k.name ?? k.id ?? "contact", i, gap: r3(gaps[j]), err: r3(dist(pt(k.a.role, k.a.at, i, k.a.off), pt(k.b.role, k.b.at, i, k.b.off))), short: r3(shorts[j]) }));
    }
    return { poses, report };
  }
  // who stands in front on frame i (the painter's order, back to front): by depth, a contact's `front` wins on its frames
  function order(scene, i, heading = "S") {
    const roles = Object.keys(scene.tracks ?? {});
    const key = (r) => { const st = scene.stage?.[r] ?? {}, f = scene.tracks[r][i] ?? {}, F = feetOf(st, f.off), [x, z] = turnXZ(F[0], F[2], heading); return depth([x, F[1], z]) + (f.z ?? 0); };
    const nudge = {}; for (const k of scene.contacts ?? []) { if (i < (k.from ?? 0) || i > (k.to ?? k.from ?? 0) || !k.front) continue; const fr = k.front === "a" ? k.a.role : k.front === "b" ? k.b.role : k.front; nudge[fr] = (nudge[fr] ?? 0) + 0.5; }
    return roles.map((r) => ({ r, d: key(r) + (nudge[r] ?? 0) })).sort((a, b) => a.d - b.d || (a.r < b.r ? -1 : 1)).map((q) => q.r);
  }

  // ---------------------------------------------------------------------------------------------- who is who
  // stand-ins (decision O25): the base humanoid in plain clothes, child / adult / elder
  function standIn(kind) {
    const H = V.Humanoid; if (!H) return null;
    if (kind === "child") return { ...H.sample.child, id: "stand_child", name: "A child" };
    if (kind === "elder") return { ...H.sample.elder, id: "stand_elder", name: "An elder" };
    return { ...H.sample.teen, id: "stand_adult", name: "An adult", body: { ...H.sample.teen.body, age: "adult" } };
  }
  const compiled = new Map();
  const compileDoc = (doc) => { const k = doc?.id + "|" + JSON.stringify(doc).length; let o = compiled.get(k); if (!o) { o = V.Humanoid.compile(doc); compiled.set(k, o); } return o; };
  // the rig outfit for a "who": pip (the game: what he wears now), mom, grandpip, stand-in:<kind>, ch_<id> (a saved character
  // the game knows: Village.Cast, C11), anything else → a stand-in adult
  function outfitOf(who, game) {
    if (who === "pip") return game?.wardrobe?.rigOutfit?.() ?? (V.Humanoid ? compileDoc(V.Humanoid.FAMILY.pip) : "peasant");
    if (who === "mom" || who === "grandpip") return game ? who : V.Humanoid ? compileDoc(V.Humanoid.FAMILY[who]) : who;
    if (String(who).startsWith("stand-in:")) { const d = standIn(String(who).slice(9)); return d ? compileDoc(d) : "peasant"; }
    const doc = V.Cast?.doc?.(who) ?? V.CharactersData?.[who] ?? null;
    if (doc && V.Humanoid) return compileDoc(doc);
    const d = standIn("adult"); return d ? compileDoc(d) : "peasant";
  }

  // ---------------------------------------------------------------------------------------------- the flat 2D look
  // a rig frame ({ w, h, px: Uint32 RGBA, ax, ay }) as the 2D style draws: 0.6×, an area-weighted majority vote, each 3D
  // ramp folded to two tones (light and base → base, shadow and deep → shadow), the 3D outline voted to the 2D inner
  // line, a fresh one-pixel 2D ink outline round the shrunk silhouette (creator shared/post/look.mjs to2D's rules)
  let fold = null;
  function foldMap() {
    if (fold) return fold;
    const R = P().Rig, m = new Map(), hx = (h) => { const n = parseInt(String(h).slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
    for (const [k, v] of Object.entries(R.PAL)) { if (!Array.isArray(v) || v.length < 4) continue; const t = v.map(hx); m.set(t[0], t[1]); m.set(t[1], t[1]); m.set(t[2], t[2]); m.set(t[3], t[2]); }
    m.set(hx(R.PAL.outline), -1);
    fold = m; return m;
  }
  function flat2d(fr, doc = root.document) {
    const w = fr.w, h = fr.h, W = Math.max(1, Math.round(w * K2)), H = Math.max(1, Math.round(h * K2)), F = foldMap(), px = fr.px;
    const cover = new Float32Array(W * H), win = new Uint32Array(W * H), inner = new Uint8Array(W * H);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const sx0 = X / K2, sx1 = (X + 1) / K2, sy0 = Y / K2, sy1 = (Y + 1) / K2, votes = new Map(); let cov = 0, ink = 0, area = 0;
      for (let sy = Math.floor(sy0); sy < Math.min(h, Math.ceil(sy1)); sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0); if (wy <= 0) continue;
        for (let sx = Math.floor(sx0); sx < Math.min(w, Math.ceil(sx1)); sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0); if (wx <= 0) continue;
          const wg = wx * wy, v = px[sy * w + sx]; area += wg; if (!(v >>> 24)) continue;
          cov += wg; const c = F.has(v) ? F.get(v) : (v | 0xff000000) >>> 0; if (c === -1) { ink += wg; continue; }
          votes.set(c, (votes.get(c) ?? 0) + wg);
        }
      }
      const j = Y * W + X; cover[j] = area ? cov / area : 0;
      let best = 0, bw = 0; for (const [c, wg] of votes) if (wg > bw + 1e-9) { bw = wg; best = c; }
      if (best && !(ink > 0.5 * area && bw < ink * 0.6)) win[j] = best; else if (ink > 0) inner[j] = 1;
    }
    const S = new Uint8Array(W * H); for (let j = 0; j < S.length; j++) S[j] = cover[j] >= 0.42 ? 1 : 0;
    for (let pass = 0; pass < 2; pass++) for (let j = 0; j < S.length; j++) { if (!S[j] || win[j]) continue; for (const d of [-1, 1, -W, W]) { const q = j + d; if (q >= 0 && q < S.length && win[q]) { win[j] = win[q]; inner[j] = 0; break; } } }
    const c = doc.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), id = g.createImageData(W, H), d = id.data;
    const put = (j, r, gg, b) => { d[j * 4] = r; d[j * 4 + 1] = gg; d[j * 4 + 2] = b; d[j * 4 + 3] = 255; };
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const j = Y * W + X; if (!S[j]) continue;
      const edge = X === 0 || Y === 0 || X === W - 1 || Y === H - 1 || !S[j - 1] || !S[j + 1] || !S[j - W] || !S[j + W];
      if (edge) put(j, ...INK2); else if (win[j]) put(j, win[j] & 255, (win[j] >> 8) & 255, (win[j] >> 16) & 255); else put(j, ...INNER2);
    }
    g.putImageData(id, 0, 0);
    return { c, ax: Math.min(W - 1, Math.floor((fr.ax + 0.5) * K2)), ay: Math.min(H - 1, Math.max(0, Math.round((fr.ay + 1) * K2) - 1)), w: W, h: H };
  }

  // ---------------------------------------------------------------------------------------------- the scenes the game knows
  const REG = new Map();
  const total = (a) => a.frames.reduce((s, f) => s + f.d, 0) || 1;
  function register(a) { if (!a?.id || !Array.isArray(a.frames) || !a.frames.length || !a.tracks) return false; REG.set(a.id, a); return true; }
  function frameAt(id, t) {
    const a = typeof id === "string" ? REG.get(id) : id; if (!a) return null;
    const T = total(a); let ms = Math.max(0, t * 1000); ms = a.loop ? ms % T : Math.min(ms, T - 1);
    let s = 0; for (let i = 0; i < a.frames.length; i++) { s += a.frames[i].d; if (ms < s) return i; }
    return a.frames.length - 1;
  }
  for (const a of Object.values(V.GroupScenesData ?? {})) register(a);

  // ---------------------------------------------------------------------------------------------- puppets
  // a scene being played: the actors are drawn from its frames (exactly the studio's pictures) and the real ones hidden
  let show = null;
  const DRAWN = new Map();   // (pictures: scene | role | frame | dir | style | outfit key)
  const keyOfOutfit = (o) => (typeof o === "string" ? o : (o?.id ?? "") + ":" + JSON.stringify(o).length);
  function picture(sh, role, i, style) {
    const a = sh.a, st = sh.stage[role], dir = st.face, p0 = sh.poses[role][i] ?? {}, k = [a.id, sh.salt, role, i, dir, style, keyOfOutfit(sh.outfits[role])].join("|");
    let hit = DRAWN.get(k); if (hit) return hit;
    const R = P().Rig, fr = R.render(R.pose(isMirrored(dir) ? mirrorPose(p0) : p0), { dir, outfit: sh.outfits[role] });
    hit = style === "2d" ? flat2d(fr) : { c: R.toCanvas(fr), ax: fr.ax, ay: fr.ay };
    DRAWN.set(k, hit); if (DRAWN.size > 1600) DRAWN.delete(DRAWN.keys().next().value);
    return hit;
  }
  // where everyone goes for this scene: the anchor (game coordinates), the heading → each role's spot and facing
  function placeOf(a, role, heading, at, i = 0) {
    const st = a.stage[role] ?? {}, off = a.tracks[role]?.[i]?.off, F = feetOf(st, off), [X, Z] = turnXZ(F[0], F[2], heading);
    return { x: at.x + X, y: at.y + Z * SP, z: F[1] * CP, face: turnDir(st.face ?? "S", heading), d: depth([X, F[1], Z]) };
  }
  function prepare(id, o = {}) {
    const a = typeof id === "string" ? REG.get(id) : id; if (!a) return { ok: false, msg: `no group action "${id}"` };
    const heading = D8.includes(o.heading) ? o.heading : "S", at = o.at ?? { x: 0, y: 0 }, game = o.game ?? root.pipGame;
    const cast = {}, outfits = {}, stage = {};
    for (const r of a.roles) {
      const want = o.cast?.[r.role] ?? r.who;
      const real = want === "pip" ? "pip" : game?.vil?.npcs?.[want] ? want : null;
      cast[r.role] = { who: want, real, standIn: !real };
      outfits[r.role] = outfitOf(want, game);
      stage[r.role] = { ...a.stage[r.role], face: turnDir(a.stage[r.role]?.face ?? "S", heading) };
    }
    // re-cast: bodies other than the ones it was made with → the hands re-fitted to the contacts (the studio's solver)
    let poses = {}; for (const r of a.roles) poses[r.role] = a.tracks[r.role].map((f) => f.p);
    const recast = a.roles.some((r) => cast[r.role].who !== r.who);
    if (recast && a.contacts?.length) { try { const S = solve({ stage: a.stage, tracks: a.tracks, contacts: a.contacts }, Object.fromEntries(a.roles.map((r) => [r.role, outfitOf(cast[r.role].who, game)]))); poses = S.poses; } catch (e) { console.warn("group re-fit", e); } }
    const spots = {}; for (const r of a.roles) spots[r.role] = placeOf(a, r.role, heading, at, 0);
    const sh = { a, id: a.id, heading, at, cast, outfits, stage, poses, spots, t: 0, i: -1, phase: "gather", salt: heading + (recast ? "|re:" + JSON.stringify(cast) : ""), game, fired: -1, sfx: o.sfx ?? null };
    return { ok: true, spots, show: sh };
  }
  // pictures made a few at a time (the rig draws on the main thread here): warm(sh, ms) → true when every one is ready
  function warm(sh, ms = 6) {
    const t0 = (root.performance ?? Date).now(), styles = ["3d", root.pipGame?.renderer?.style === "2d" ? "2d" : null].filter(Boolean);
    sh.warmAt = sh.warmAt ?? 0; const N = sh.a.frames.length, roles = sh.a.roles.map((r) => r.role), total0 = N * roles.length;
    while (sh.warmAt < total0) { const i = Math.floor(sh.warmAt / roles.length), r = roles[sh.warmAt % roles.length]; for (const s of styles) picture(sh, r, i, s); sh.warmAt++; if ((root.performance ?? Date).now() - t0 > ms) break; }
    return sh.warmAt >= total0;
  }
  function begin(sh) { show = sh; sh.phase = "play"; sh.t = 0; sh.i = 0; fireFrame(sh, 0); return true; }
  function gather(sh) { show = sh; sh.phase = "gather"; return true; }
  function fireFrame(sh, i) {
    const f = sh.a.frames[i]; if (!f?.ev) return;
    for (const e of f.ev) {
      const ev = typeof e === "string" ? { ev: e } : e, role = ev.who ?? sh.a.roles[0].role, sp = placeOf(sh.a, role, sh.heading, sh.at, i), at = { x: sp.x, y: sp.y };
      const name = ev.ev ?? ev.name ?? "";
      if (sh.sfx && (name === "step" || name === "hit" || name.startsWith("sfx:"))) { try { sh.sfx(name === "step" ? "stepGrass" : name === "hit" ? "whack" : name.slice(4), at); } catch { /* no sound */ } continue; }
      try { V.Actions?.fire?.(name, at, sh.game); } catch { /* no effect */ }
    }
  }
  function tick(dt) {
    const sh = show; if (!sh || sh.phase !== "play") return false;
    sh.t += dt; const T = total(sh.a) / 1000;
    const i = frameAt(sh.a, sh.t);
    if (i !== sh.i) { const from = sh.i; sh.i = i; if (i > from || sh.a.loop) for (let k = (i > from ? from + 1 : 0); k <= i; k++) fireFrame(sh, k); }
    if (!sh.a.loop && sh.t >= T) { sh.phase = "done"; return true; }
    return false;
  }
  // the scene is over: where everyone ends (the last frame's spot, the root offset folded in) and the puppets go
  function end() {
    const sh = show; show = null; if (!sh) return null;
    const out = {}; for (const r of sh.a.roles) out[r.role] = { ...placeOf(sh.a, r.role, sh.heading, sh.at, sh.a.frames.length - 1), who: sh.cast[r.role].who, real: sh.cast[r.role].real };
    return out;
  }
  const hides = (id) => Boolean(show && show.phase !== "gather" && Object.values(show.cast).some((c) => c.real === id));
  // the renderers' hook: one entity per actor, sorted with everything else by its feet (the forced order nudges a hair)
  function ents(o) {
    const sh = show; if (!sh) return;
    const style = o.style === "2d" ? "2d" : "3d", Kz = style === "2d" ? K2 : 1, R = o.R ?? Math.round, i = Math.max(0, sh.i), ord = order({ stage: sh.a.stage, tracks: sh.a.tracks, contacts: sh.a.contacts }, i, sh.heading);
    for (const r of sh.a.roles) {
      const c = sh.cast[r.role]; if (sh.phase === "gather" && c.real) continue;   // (while the others walk to their spots, only the stand-ins wait there)
      const sp = placeOf(sh.a, r.role, sh.heading, sh.at, sh.phase === "gather" ? 0 : i), k = ord.indexOf(r.role);
      o.ents.push({ y: sp.y + (k - ord.length / 2) * 0.004, d: () => {
        const pic = picture(sh, r.role, sh.phase === "gather" ? 0 : i, style), g = o.ctx, X = o.sx(sp.x), Yg = o.sy(sp.y), lift = R(sp.z * Kz);
        g.save(); g.globalAlpha = Math.max(0.12, 0.3 - sp.z * 0.004); g.fillStyle = "#000"; g.beginPath(); g.ellipse(X, Yg, Math.max(2, 7 * Kz - sp.z * 0.03), Math.max(1, 2.6 * Kz), 0, 0, Math.PI * 2); g.fill(); g.restore();
        g.drawImage(pic.c, X - pic.ax, Yg - lift - pic.ay);
      } });
    }
  }

  V.GroupScenes = {
    D8, FACE, K2, CP, SP, ATTACH, turnDir, turnXZ, mirrorPose, isMirrored, attach, reach, solve, order, screen, depth, feetOf, standIn, outfitOf, flat2d, skeletonOf,
    list: () => [...REG.values()].map((a) => ({ id: a.id, name: a.name, roles: a.roles.map((r) => r.role + "=" + r.who), frames: a.frames.length, ms: total(a), loop: Boolean(a.loop) })),
    get: (id) => REG.get(id) ?? null, has: (id) => REG.has(id), dur: (id) => (REG.has(id) ? total(REG.get(id)) / 1000 : null), register, frameAt, placeOf,
    prepare, warm, gather, begin, tick, end, hides, ents, picture,
    get active() { return show; }, clear: () => { DRAWN.clear(); fold = null; },
  };
})(typeof window !== "undefined" ? window : globalThis);
