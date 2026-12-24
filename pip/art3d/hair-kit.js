// The hair kit (creator PLAN C7.5, §7.4): hair styles as data on the rig's `hair` slot. A style is a cap (a shell over
// the skull down to a hairline: high at the forehead, lower at the sides and the nape, with a fringe, a parting, volume
// and curl) plus parts (tufts, buns, a ponytail, braids, long locks) whose tips lag behind the head's motion (p.hair).
// Every style has three forms: full, "~tucked" (under a hat: the band under the brim and what hangs below it) and
// "~short" (under a helm: the band only), registered as rig gear "hk_<style>", "hk_<style>~tucked", "hk_<style>~short".
// The family's own styles stay their own gear (messy, bun, elder, tucked) and are listed here so the editor offers them.
// New styles draw in the `hair` material; the character's colour is a material swap (Village.Humanoid.compile).
// Worker-safe (no DOM).
//   Village.HairKit.STYLES  { id: { label, kind: period|fantasy|family, ... } }   Village.HairKit.gearFor(style, form)
(function (root) {
  "use strict";
  const Pip = root.Pip, R = Pip?.Rig; if (!R?.KIT) return;
  const V = root.Village = root.Village || {};
  const K = R.KIT, MAT = K.MAT, G = K.G, { blob, capsule, add, mulS, norm, mv, lerp, smooth } = K;

  // cap: { front, side, back } hairline heights (unit y) at the forehead, over the ears and at the nape; fringe: how far
  // it comes down the forehead (0 none … 0.3 bangs); part: a side parting (−1 its right … 1 its left); vol: the shell's
  // offset (px); curl: lumpiness; sweep: the fringe swept to one side; sideburns
  // parts: tufts [[u, dir, len, rb]…] · buns [{ at, r }] · tail { from, dir, len, r } · braids [{ from, len }] ·
  //        locks { len, width, sides } (long hair falling down the back / to the shoulders) · hang: shown under a hat
  const STYLES = {
    // ---- the family's own (their gear as it is; colours swap like any style)
    messy: { label: "Messy cowlick (Pip's)", kind: "family", gear: "messy", mat: "hair", tuck: "tucked" },
    bun: { label: "Parted, low bun (Mom's)", kind: "family", gear: "bun", mat: "momHair" },
    elder: { label: "White tufts (GrandPip's)", kind: "family", gear: "elder", mat: "beard" },
    tucked: { label: "Tucked under a cap", kind: "family", gear: "tucked", mat: "hair" },
    // ---- period (1890s prairie)
    cropped: { label: "Cropped", kind: "period", cap: { front: 0.6, side: 0.2, back: -0.35, vol: 0.45, curl: 0.03, sideburns: 1 } },
    bowl: { label: "Bowl cut", kind: "period", cap: { front: 0.22, side: 0.05, back: -0.4, vol: 0.75, curl: 0.0, flatHem: 1 } },
    sidePart: { label: "Side part", kind: "period", cap: { front: 0.5, side: 0.15, back: -0.45, vol: 0.6, part: 1, sweep: 0.18, sideburns: 1 } },
    curly: { label: "Curly", kind: "period", cap: { front: 0.45, side: 0.0, back: -0.5, vol: 1.1, curl: 0.16 }, parts: { tufts: [[[0.1, 0.95, 0.2], [0.2, 1, 0.3], 1.6, 1.6], [[-0.5, 0.8, 0.3], [-0.6, 0.8, 0.2], 1.4, 1.5], [[0.55, 0.75, 0.2], [0.7, 0.7, 0], 1.4, 1.5]] } },
    wavy: { label: "Wavy, to the shoulders", kind: "period", cap: { front: 0.5, side: -0.2, back: -0.6, vol: 0.8, curl: 0.06, part: 0 }, parts: { locks: { len: 7, width: 0.95, sides: 1, wave: 0.5, hang: 1 } } },
    long: { label: "Long and straight", kind: "period", cap: { front: 0.5, side: -0.3, back: -0.6, vol: 0.65, part: 0 }, parts: { locks: { len: 11, width: 1.0, sides: 1, hang: 1 } } },
    braid: { label: "A single braid", kind: "period", cap: { front: 0.5, side: 0.1, back: -0.3, vol: 0.55, part: 0 }, parts: { braids: [{ from: [0, -0.35, -0.95], len: 9, hang: 1 }] } },
    braids: { label: "Two braids", kind: "period", cap: { front: 0.48, side: 0.05, back: -0.3, vol: 0.55, part: 0 }, parts: { braids: [{ from: [-0.75, -0.45, -0.45], len: 8, hang: 1 }, { from: [0.75, -0.45, -0.45], len: 8, hang: 1 }] } },
    ponytail: { label: "Ponytail", kind: "period", cap: { front: 0.55, side: 0.15, back: -0.2, vol: 0.5 }, parts: { tail: { from: [0, 0.35, -0.95], dir: [0, -0.55, -0.75], len: 7.5, r: 1.6, hang: 1 } } },
    highBun: { label: "High bun", kind: "period", cap: { front: 0.52, side: 0.15, back: -0.25, vol: 0.5, part: 0 }, parts: { buns: [{ at: [0, 1.02, -0.35], r: [2.5, 2.2, 2.4] }] } },
    pigtails: { label: "Pigtails", kind: "period", cap: { front: 0.4, side: 0.05, back: -0.35, vol: 0.55, part: 0, fringe: 0.1 }, parts: { tails: [{ from: [-0.92, 0.1, -0.3], dir: [-0.6, -0.8, -0.1], len: 4.8, r: 1.4, hang: 1 }, { from: [0.92, 0.1, -0.3], dir: [0.6, -0.8, -0.1], len: 4.8, r: 1.4, hang: 1 }] } },
    bald: { label: "Bald", kind: "period", cap: null },
    balding: { label: "Balding (a fringe round the back)", kind: "period", cap: { front: 0.3, side: 0.25, back: -0.45, vol: 0.4, crown: 0.55, curl: 0.04 } },
    queue: { label: "Tied-back queue", kind: "period", cap: { front: 0.58, side: 0.12, back: -0.2, vol: 0.5, sideburns: 1 }, parts: { tail: { from: [0, -0.15, -0.98], dir: [0, -0.95, -0.25], len: 6, r: 1.0, ribbon: 1, hang: 1 } } },
    // ---- storybook fantasy (from outside the home)
    topknot: { label: "Warrior's topknot", kind: "fantasy", cap: { front: 0.55, side: 0.25, back: -0.2, vol: 0.4 }, parts: { buns: [{ at: [0, 1.08, -0.15], r: [1.6, 1.5, 1.6] }], tufts: [[[0, 1.25, -0.15], [0, 0.4, -1], 4.5, 1.3]] } },
    mane: { label: "Wild mane", kind: "fantasy", cap: { front: 0.45, side: -0.2, back: -0.7, vol: 1.5, curl: 0.2 }, parts: { tufts: [[[0, 0.95, -0.3], [0, 0.8, -0.6], 3.5, 2.2], [[-0.7, 0.6, -0.4], [-0.9, 0.2, -0.4], 3.2, 2.0], [[0.7, 0.6, -0.4], [0.9, 0.2, -0.4], 3.2, 2.0], [[-0.4, 0.1, -0.9], [-0.4, -0.7, -0.6], 3.6, 2.0], [[0.4, 0.1, -0.9], [0.4, -0.7, -0.6], 3.6, 2.0]], locks: { len: 5, width: 1.25, sides: 1, wave: 0.8, hang: 1 } } },
    spiky: { label: "Spiky", kind: "fantasy", cap: { front: 0.5, side: 0.15, back: -0.35, vol: 0.6 }, parts: { tufts: [[[0, 0.95, 0.25], [0, 1, 0.35], 3.6, 1.4], [[-0.45, 0.8, 0.1], [-0.6, 0.9, 0], 3.4, 1.4], [[0.45, 0.8, 0.1], [0.6, 0.9, 0], 3.4, 1.4], [[0, 0.8, -0.55], [0, 0.6, -0.9], 3.6, 1.5], [[-0.6, 0.5, -0.45], [-0.8, 0.3, -0.6], 3.0, 1.3], [[0.6, 0.5, -0.45], [0.8, 0.3, -0.6], 3.0, 1.3]] } },
    wizard: { label: "Wizard's long silver", kind: "fantasy", cap: { front: 0.62, side: -0.35, back: -0.7, vol: 0.7, part: 0 }, parts: { locks: { len: 13, width: 1.05, sides: 1, wave: 0.3, hang: 1 } } },
  };

  const az = (u) => Math.atan2(u[0], u[2]);
  // the cap's hairline at a unit point (null where there is no hair)
  function capLine(c, u, form) {
    const A = Math.abs(az(u));
    let line = A < 1.05 ? c.front : A < 1.75 ? lerp(c.front, c.side, smooth(1.05, 1.6, A)) : lerp(c.side, c.back, smooth(1.75, 2.6, A));
    if (c.fringe && A < 1.0) line -= c.fringe * (1 - A);
    if (c.part != null && A < 1.3) line += 0.08 * Math.max(0, 1 - Math.abs(u[0] - 0.3 * c.part) * 3);
    if (c.sweep && Math.cos(az(u)) > 0.3) line -= c.sweep * smooth(0.1, -0.7, u[0]);
    if (c.sideburns && A > 1.2 && A < 1.75 && u[2] > -0.1 && Math.abs(u[0]) > 0.86) line = Math.min(line, -0.05);
    if (!c.flatHem) line += 0.05 * Math.sin(az(u) * 9 + 0.6);
    if (c.crown && u[1] > c.crown && A < 2.2) return null;               // balding: the crown is bare
    if (form === "tucked" && u[1] > 0.42) return null;                   // under a hat: only the band below the brim
    if (form === "short" && (u[1] > 0.3 || A < 1.0)) return null;        // under a helm: a little at the sides and back
    return u[1] > line ? line : null;
  }
  function drawStyle(ctx, Hd, S, form) {
    const { B, cam, pose: p } = ctx, r = R.BODY.head, HM = () => MAT.hair, o = { hi: 0.42 };
    const c = S.cap;
    if (c) {
      const vol = form === "full" ? c.vol : Math.min(c.vol, 0.6);
      blob(B, cam, Hd.c, [r[0] + vol, r[1] + vol + 0.1, r[2] + vol], Hd.M, (u) => (capLine(c, u, form) == null ? null : MAT.hair), G.hair,
        { ...o, shape: c.curl ? (u) => 1 + c.curl * Math.sin(u[0] * 11 + u[2] * 7) * Math.sin(u[1] * 9 + 1) : undefined });
    }
    const P = S.parts ?? {}, at = (u, k = 0.3) => add(Hd.c, mv(Hd.M, [u[0] * (r[0] + k), u[1] * (r[1] + k), u[2] * (r[2] + k)]));
    const show = (part) => form === "full" || (form === "tucked" && part.hang);
    if (form === "full") for (const [u0, d0, l, rb] of P.tufts ?? []) {
      const base = at(u0), dir = norm(mv(Hd.M, d0));
      capsule(B, cam, base, add(add(base, mulS(dir, l)), mulS(p.hair, 1 + l * 0.15)), rb, 0.35, HM, G.hair, [0, 1, 0], o);
    }
    if (form === "full") for (const b of P.buns ?? []) blob(B, cam, add(at(b.at, 0.6), mulS(p.hair, 0.3)), b.r, Hd.M, HM, G.hair, o);
    for (const t of [P.tail, ...(P.tails ?? [])].filter(Boolean)) {
      if (!show(t)) continue;
      const base = at(t.from), dir = norm(mv(Hd.M, t.dir)), mid = add(add(base, mulS(dir, t.len * 0.5)), mulS(p.hair, 0.6)), tip = add(add(base, mulS(dir, t.len)), mulS(p.hair, 1.4));
      blob(B, cam, base, [t.r * 0.9, t.r * 0.9, t.r * 0.9], Hd.M, () => (t.ribbon ? MAT.bandana : MAT.hair), G.hair, o);
      capsule(B, cam, base, mid, t.r, t.r * 0.95, HM, G.hair, [0, 0, 1], o);
      capsule(B, cam, mid, tip, t.r * 0.95, 0.45, HM, G.hair, [0, 0, 1], o);
    }
    for (const br of P.braids ?? []) {
      if (!show(br)) continue;
      let q = at(br.from); const down = norm(mv(Hd.M, [br.from[0] * 0.15, -1, br.from[2] * 0.2])), n = Math.round(br.len / 1.35);
      for (let i = 0; i <= n; i++) {
        const k = i / n, side = (i % 2 ? 1 : -1) * 0.35, rr = 1.25 - 0.35 * k;
        const c2 = add(add(q, mulS(down, i * 1.35)), add(mulS(p.hair, 0.4 + 1.4 * k), mv(Hd.M, [side, 0, 0])));
        blob(B, cam, c2, [rr, rr * 0.85, rr], Hd.M, () => (i === n ? MAT.bandana : MAT.hair), G.hair, o);
      }
    }
    if (P.locks && show(P.locks)) {
      const L = P.locks, n = Math.ceil(L.len / 1.2);
      for (const sx of [-1, -0.45, 0, 0.45, 1]) {
        if (!L.sides && Math.abs(sx) > 0.6) continue;
        const z0 = Math.abs(sx) > 0.9 ? -0.25 : -0.85, start = at([sx * 0.88, -0.25, z0 * (Math.abs(sx) > 0.9 ? 1 : 1)], 0.2);
        for (let i = 0; i <= n; i++) {
          const k = i / n, wv = L.wave ? Math.sin(i * 1.3 + sx * 2) * 0.45 * L.wave : 0;
          const c2 = add(add(start, mv(Hd.M, [sx * (0.6 * k) + wv, -i * 1.2, -0.35 * k * (Math.abs(sx) > 0.9 ? 0.2 : 1)])), mulS(p.hair, 0.3 + 1.2 * k));
          const w = (1.6 - 0.45 * k) * L.width;
          blob(B, cam, c2, [w, 1.1, w * 0.85], Hd.M, HM, G.hair, o);
        }
      }
    }
  }
  const FORMS = ["full", "tucked", "short"];
  for (const [id, S] of Object.entries(STYLES)) {
    if (S.gear) continue;
    for (const form of FORMS) R.Gear.register("hair", "hk_" + id + (form === "full" ? "" : "~" + form), { draw(ctx, Hd) { drawStyle(ctx, Hd, S, form); } });
  }
  // the gear id for a style in a form ("full" | "tucked" | "short") and the material it's drawn in (for the colour swap)
  function gearFor(style, form = "full") {
    const S = STYLES[style] ?? STYLES.cropped;
    if (S.gear) return { gear: form === "full" ? S.gear : S.tuck ?? (S.gear === "elder" ? "elder" : "tucked"), mat: form === "full" ? S.mat : S.gear === "elder" ? "beard" : "hair" };
    if (!S.cap && !S.parts) return { gear: null, mat: "hair" };
    return { gear: "hk_" + (STYLES[style] ? style : "cropped") + (form === "full" ? "" : "~" + form), mat: "hair" };
  }
  V.HairKit = { STYLES, FORMS, gearFor };
})(typeof window !== "undefined" ? window : globalThis);
