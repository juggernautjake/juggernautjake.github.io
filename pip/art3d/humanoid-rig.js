// The parametric humanoid (creator PLAN C7.1–C7.3, C7.6, §7.2): a character described by data ("pip-character": body,
// face, hair, palette) drawn by the family's own rig, on the family's shared skeleton, in every existing act and all
// 8 directions. Nothing here changes how Pip, Mom or GrandPip draw: their documents (FAMILY) compile to their own
// outfits with today's measures, and tools/creator/tests/humanoid-hash.mjs --via-data proves the frames byte-identical.
//   Village.Humanoid.measures(body) → BODY-like measures (age preset × height × build × body type × fine overrides)
//   Village.Humanoid.compile(doc)   → a rig outfit (pure data: safe to post to the rig workers)
//   Village.Humanoid.pose(doc, act, { t, k, dir, seated, held, face, mouth, blink }) → { pose, dir, outfit }  (any family act)
//   Village.Humanoid.tpose(doc)     → the editing pose (arms out, feet apart, the face neutral)
//   Village.Humanoid.render(doc, { dir, act, t, k, pick, tpose }) → the rig frame (with a pick buffer when asked)
//   Village.Humanoid.partAt(frame, x, y) → { part, u, v } under a cell pixel (the pick buffer → part-local u, v)
//   Village.Humanoid.{ AGES, BUILDS, TYPES, POSTURES, SKINS, CLOTH, FAMILY, ramp, normalise, sample }
// Worker-safe (no DOM): art3d/rig-worker.js imports it after face-kit.js and hair-kit.js.
(function (root) {
  "use strict";
  const Pip = root.Pip, R = Pip?.Rig; if (!R?.KIT || !R.addMat || !R.BODY0) return;   // (needs the C7 rig)
  const V = root.Village = root.Village || {};
  const K = R.KIT, MAT = K.MAT, G = K.G, { blob, capsule, add, sub, mulS, norm, mv, smooth, lerp, I3, STEP } = K;
  const FK = () => V.FaceKit, HK = () => V.HairKit;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------------------------------------- colours
  // a 4-tone ramp (light, base, shadow, deep) from one colour, in the rig's manner: the light warm, the shade toward
  // the plum of the outline
  const hx = (h) => { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const toHex = (c) => "#" + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  function ramp(hex) {
    const c = hx(hex);
    const lum = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 255;   // (dark colours get a softer light, or they go grey)
    return [toHex(mix(c, [255, 246, 226], 0.14 + 0.18 * lum)), toHex(c), toHex(mix(c, [58, 30, 54], 0.34)), toHex(mix(c, [40, 22, 44], 0.62))];
  }
  const rampName = (hex) => "hx_" + hex.replace("#", "").toLowerCase();
  // skins: the family's three plus a range from fair to deep (each a 4-tone ramp like theirs)
  const SKINS = {
    skin: { label: "Pip's", tones: R.PAL.skin }, skinMom: { label: "Mom's", tones: R.PAL.skinMom }, skinOld: { label: "GrandPip's", tones: R.PAL.skinOld },
    skinFair: { label: "Fair", tones: ["#fff0e2", "#fad4b8", "#e0a48e", "#a46470"] },
    skinRose: { label: "Rosy", tones: ["#ffd8c8", "#f4b09a", "#d6827a", "#9a4e5c"] },
    skinOlive: { label: "Olive", tones: ["#f2d0a4", "#d8aa78", "#b07e58", "#704a48"] },
    skinTan: { label: "Tan", tones: ["#eabe8e", "#cc955e", "#a06c48", "#64403c"] },
    skinBrown: { label: "Brown", tones: ["#c88e62", "#a46a44", "#7c4c34", "#4e2e2c"] },
    skinDeep: { label: "Deep brown", tones: ["#a66e4c", "#7e4e34", "#5c3626", "#3a2020"] },
    skinUmber: { label: "Umber", tones: ["#8c5a40", "#66402c", "#4a2c20", "#2e1a18"] },
  };
  for (const [k, s] of Object.entries(SKINS)) if (MAT[k] == null) R.addMat(k, s.tones);
  // the underclothes (a character is never undressed; garments are gear on top, C9): period cloth colours
  const CLOTH = { linen: "#e2d4b0", oatmeal: "#cdb894", sage: "#9fb08a", madder: "#b8554a", indigo: "#56689a", butternut: "#c99a52", walnut: "#7a5a44", slate: "#6e7486", heather: "#9a86a4", cream: "#efe4c8", russet: "#9a5a3a", moss: "#6e7e4a" };

  // ---------------------------------------------------------------------------------------------- body measures
  const B0 = R.BODY0;   // today's BODY (Pip, Mom and GrandPip all stand on it)
  // ages: multipliers on the shared skeleton (legs: the pelvis height, thigh, shin; torso: shoulder and neck heights;
  // arms; head: the skull's radii and how high it sits). The family look stays chunky: an adult is a few pixels taller
  // than Mom, never realistic. norm: the height in the 3D cell at height 1 (px, to the top of the skull)
  const AGES = {
    child: { label: "Child", legs: 0.94, torso: 0.95, arms: 0.94, head: 1.0, posture: "upright", like: "mom", timing: 1 },
    teen: { label: "Teen", legs: 1.05, torso: 1.03, arms: 1.05, head: 0.97, posture: "relaxed", like: "mom", timing: 1 },
    adult: { label: "Adult", legs: 1.1, torso: 1.07, arms: 1.08, head: 0.95, posture: "upright", like: "mom", timing: 1 },
    elder: { label: "Elder", legs: 1.04, torso: 1.03, arms: 1.06, head: 0.96, posture: "stooped", like: "grandpip", timing: 1.15 },
  };
  const BUILDS = {
    slim: { label: "Slim", shoulder: 0.92, hip: 0.92, girth: 0.86, limb: 0.86, belly: 0 },
    average: { label: "Average", shoulder: 1, hip: 1, girth: 1, limb: 1, belly: 0 },
    broad: { label: "Broad", shoulder: 1.12, hip: 1.04, girth: 1.1, limb: 1.14, belly: 0.1 },
    round: { label: "Round", shoulder: 1.04, hip: 1.1, girth: 1.12, limb: 1.08, belly: 0.55 },
  };
  const TYPES = {
    feminine: { label: "Feminine", shoulder: 0.94, hip: 1.05, waist: 0.88, chest: 1.04 },
    masculine: { label: "Masculine", shoulder: 1.05, hip: 0.96, waist: 1, chest: 1.03 },
    neutral: { label: "Neutral", shoulder: 1, hip: 1, waist: 0.96, chest: 1 },
  };
  const POSTURES = { upright: { label: "Upright", lean: 0, head: [0, 0, 0] }, relaxed: { label: "Relaxed", lean: 0.04, head: [0.03, 0, 0] }, proud: { label: "Proud", lean: -0.05, head: [-0.05, 0, 0] }, stooped: { label: "Stooped", lean: 0.16, head: [-0.1, 0, 0] } };

  function measures(body = {}) {
    if (body.base === "family") return { ...JSON.parse(JSON.stringify(B0)), ...(body.measures ?? {}) };
    const A = AGES[body.age] ?? AGES.adult, Bd = BUILDS[body.build] ?? BUILDS.average, T = TYPES[body.type] ?? TYPES.neutral;
    const h = clamp(body.height ?? 1, 0.85, 1.15), pr = body.proportions ?? {};
    const legs = A.legs * h * (pr.legs ?? 1), torso = A.torso * h * (pr.torso ?? 1), arms = A.arms * h * (pr.arms ?? 1), head = A.head * (1 + (h - 1) * 0.3) * (pr.head ?? 1);
    const m = {
      pelvisY: B0.pelvisY * legs, hipX: B0.hipX * Bd.hip * T.hip, thigh: B0.thigh * legs, shin: B0.shin * legs, ankleH: B0.ankleH,
      shoulderY: B0.shoulderY * torso, shoulderX: B0.shoulderX * Bd.shoulder * T.shoulder * (pr.shoulders ?? 1), upperArm: B0.upperArm * arms, foreArm: B0.foreArm * arms,
      neckY: B0.neckY * torso, headUp: B0.headUp * head, head: B0.head.map((v) => v * head),
    };
    for (const [k, v] of Object.entries(body.measures ?? {})) if (k in m) m[k] = Array.isArray(v) ? v.slice() : v;
    return m;
  }

  // ---------------------------------------------------------------------------------------------- the humanoid body
  // the torso is a sweep of rings like the family's ([height above the pelvis, half width, half depth]), shaped by the
  // body type and build and stretched with the measures; the underclothes: a plain tunic over trousers, or a long shift
  const TUNIC = [[-3.4, 5.2, 4.1], [-2.3, 5.0, 3.9], [-1.0, 4.85, 3.7], [0.4, 4.7, 3.6], [1.8, 4.8, 3.7], [3.8, 5.1, 3.85], [5.8, 5.3, 3.85], [7.6, 5.25, 3.6], [8.8, 4.8, 3.3], [9.7, 3.7, 2.8], [10.4, 2.5, 2.1], [10.9, 1.3, 1.4]];
  const SKIRT = [[-11.6, 7.0, 6.0], [-10.6, 6.9, 5.9], [-7.5, 6.4, 5.4], [-4.2, 5.7, 4.7], [-1.6, 4.9, 3.9]];
  function rings(h, of) {
    const H0 = of.human, m = R.BODY, ky = (m.neckY - 0.7) / 10.9, kx = m.shoulderX / 5.0, kh = m.hipX / 2.5;
    const base = H0.skirt ? [...SKIRT.map(([y, x, z]) => [y * ((m.pelvisY - m.ankleH - 0.1) / 11.5), x * kh, z * kh]), ...TUNIC.slice(3)] : TUNIC;
    return base.map(([y, x, z]) => {
      const yy = y >= 0 ? y * ky : y * (H0.skirt ? 1 : ky);
      let sx = y > 6 ? kx : y > 2 ? lerp(kh, kx, (y - 2) / 4) : kh;
      if (y > 1 && y < 4.5) sx *= H0.waist; if (y >= 4.5 && y < 8) sx *= H0.chest;
      const belly = y > -1.5 && y < 5.5 ? 1 + H0.belly * Math.sin(Math.PI * (y + 1.5) / 7) : 1;
      return [yy, x * sx * H0.girth * (y < 9 ? 1 : 1) * (belly > 1 ? 1 + (belly - 1) * 0.5 : 1), z * H0.girth * belly * (y > 6 && H0.bust ? 1 + H0.bust : 1)];
    });
  }
  function sweep(ctx, T, R2, mat, opt = {}) {
    const { B, cam, pose: p } = ctx;
    const hemY = R2[0][0], top = R2[R2.length - 1][0];
    const at = (h) => { let i = 0; while (i < R2.length - 2 && R2[i + 1][0] < h) i++; const a = R2[i], b = R2[i + 1], t = (h - a[0]) / (b[0] - a[0]), k = smooth(0, 1, t) * 0.5 + 0.5 * t; return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), (b[1] - a[1]) / (b[0] - a[0]), (b[2] - a[2]) / (b[0] - a[0])]; };
    const n = Math.ceil((top - hemY) / STEP), sway = p.hem ?? [0, 0];
    // (sitting in a long shift: the skirt drapes forward over the knees instead of going through the floor)
    const sit = opt.skirt ? clamp(-(p.y ?? 0) / 5, 0, 1) : 0;
    for (let ir = 0; ir <= n; ir++) {
      const h0 = hemY + ir * STEP; let [rx, rz, slope, slopeZ] = at(h0);
      const below = Math.max(0, (0.6 - h0) / (opt.swayLen ?? 5.2));
      const h = h0 < 0 && sit ? h0 * (1 - 0.66 * sit) : h0;
      const ox = sway[0] * below * below * (opt.swayK ?? 1.4), oz = sway[1] * below * below * (opt.swayK ?? 1.4) + sit * Math.min(1, below * 2.2) * 4.2;
      if (opt.flareK && p.flare) { const fk = 1 + opt.flareK * p.flare * Math.min(1, below) ** 2; rx *= fk; rz *= fk; }
      const na = Math.max(10, Math.ceil(2 * Math.PI * Math.max(rx, rz) / STEP));
      for (let ia = 0; ia < na; ia++) {
        const a = 2 * Math.PI * ia / na, ca = Math.cos(a), sa = Math.sin(a);
        const m = mat(h0, a, ca, sa, p); if (m == null) continue;
        K.splat(B, cam, add(T.o, mv(T.M, [sa * rx + ox, h, ca * rz + oz])), mv(T.M, norm([sa / rx, (slope * sa * sa + slopeZ * ca * ca) * 0.45 + (h > 6 ? 0.15 : 0), ca / rz])), m, G.torso);
      }
    }
  }
  R.Gear.register("body", "humanoid", {
    legs(ctx, side, P) {
      const { B, cam, of } = ctx, H0 = of.human, g = side.front ? G.legF : G.legB, gf = side.front ? G.footF : G.footB, L = H0.limb;
      const leg = H0.skirt ? MAT.huStock : MAT.huBottom;
      const r0 = H0.skirt ? 1.6 : 2.1;
      capsule(B, cam, P.hip, P.knee, r0 * L, (r0 - 0.25) * L, () => leg, g, P.kneeFront);
      capsule(B, cam, P.knee, P.ankle, (r0 - 0.25) * L, (r0 - 0.55) * L, (t) => (!H0.skirt && t > 0.82 ? MAT.huBottomDk : leg), g, P.kneeFront);
      blob(B, cam, add(P.ankle, mv(P.footM, [0, -0.45, 1.05])), [1.6 * (0.9 + 0.1 * L), 1.15, 2.3], P.footM, () => MAT.huShoes, gf, { shape: (u) => (u[1] < -0.4 ? 0.92 : 1) });
    },
    torso(ctx, T) {
      const of = ctx.of, H0 = of.human, R2 = rings(0, of), hem = R2[0][0], ky = (R.BODY.neckY - 0.7) / 10.9;
      sweep(ctx, T, R2, (h, a, ca, sa, p) => {
        const lift = (p.hemLift ?? 0) * Math.max(0, ca) * 2.6 + (p.flare ?? 0) * (H0.skirt ? 1.8 : 0);
        if (h < hem + 0.25 * Math.max(0, Math.sin(a * 9)) + lift) return null;
        if (H0.skirt && h < hem + 0.6) return MAT.huTopDk;                                  // the shift's hem
        if (h > 9.0 * ky && ca > 0.55 && Math.abs(sa) < (h - 8.8 * ky) * 0.5) return ctx.skin;   // the neckline
        if (h > -0.1 && h < 0.75 && !H0.skirt) return MAT.huBelt;                         // a plain belt
        if (H0.skirt && h > 0.1 && h < 0.7) return MAT.huTopDk;                           // a waist tie
        if (!H0.skirt && h < -0.1 && Math.abs(sa) < 0.05 && ca > 0) return MAT.huTopDk;   // the tunic's front seam
        return MAT.huTop;
      }, H0.skirt ? { swayLen: 12, swayK: 2.2, flareK: 0.45, skirt: 1 } : {});
    },
    arm(ctx, side, P) {
      const { B, cam, of } = ctx, H0 = of.human, g = side.front ? G.armF : G.armB, L = H0.limb, cut = H0.sleeves === "long" ? 0.9 : 0.55;
      capsule(B, cam, P.sh, P.el, 1.7 * L, 1.45 * L, (t) => (t < cut ? MAT.huTop : ctx.skin), g, P.elbowFront);
      capsule(B, cam, P.el, P.wr, 1.4 * L, 1.15 * L, (t) => (H0.sleeves === "long" && t > 0.8 ? MAT.huTopDk : H0.sleeves === "long" ? MAT.huTop : ctx.skin), g, P.elbowFront);
      const r = (P.fist ? 1.7 : 1.45) * (0.92 + 0.08 * L);
      blob(B, cam, add(P.wr, mulS(norm(sub(P.wr, P.el)), r * 0.7)), [r, r * 0.95, r], I3, () => ctx.skin, g);
    },
  });
  // (the underclothes' default materials; a character's palette swaps them for its own ramps)
  for (const [k, hex] of [["huTop", CLOTH.linen], ["huTopDk", "#b8a882"], ["huBottom", "#7c6a58"], ["huBottomDk", "#5c4e44"], ["huBelt", "#6e4c34"], ["huShoes", "#6a4430"], ["huStock", "#e8e0d0"]]) if (MAT[k] == null) R.addMat(k, ramp(hex));

  // ---------------------------------------------------------------------------------------------- documents
  // defaults for a "pip-character" (tools/creator/shared/formats/character.mjs) plus the C7 additions
  const DEF = {
    body: { age: "adult", height: 1, build: "average", type: "neutral", skin: "skin", posture: null, proportions: {}, measures: {} },
    face: { head: "round", eyes: "kind", eyeColour: "#5a3a2a", brows: "soft", nose: "button", mouth: "smile", ears: "round", freckles: 0, scars: [], facialHair: null, blush: false, accessories: [] },
    hair: { style: "cropped", colour: "#7a4a2a", mode: null }, outfit: {}, palette: {}, acts: { like: null },
  };
  function normalise(doc = {}) {
    const d = { ...doc };
    for (const k of ["body", "face", "hair", "palette", "acts"]) d[k] = { ...DEF[k], ...(doc[k] ?? {}) };
    d.outfit = { ...(doc.outfit ?? {}) };
    return d;
  }
  // the character → a rig outfit (pure data)
  const SLOT = { head: "hat", neck: "neck", back: "back", hands: "hands", face: "face", body: "body" };
  function compile(doc0) {
    const doc = normalise(doc0), b = doc.body, fam = b.base === "family";
    const of = { body: "humanoid", hair: null, neck: null, hat: null, back: null, hands: null, held: null };
    for (const [k, slot] of Object.entries(SLOT)) if (doc.outfit[k]) of[slot] = doc.outfit[k];
    of.measures = measures(b);
    const skin = SKINS[b.skin] ? b.skin : b.skin && /^#/.test(b.skin) ? null : "skin";
    const ramps = {};
    if (skin) of.skin = skin; else { const n = rampName(b.skin); ramps[n] = ramp(b.skin); of.skin = n; }
    const swap = {};
    // hair: the style's gear in the form the hat asks for, the colour as a swap of the style's own material
    const hairMode = doc.hair.mode ?? (of.hat && !fam ? "tucked" : "full");
    const hk = HK()?.gearFor(doc.hair.style, hairMode) ?? { gear: doc.hair.style, mat: "hair" };
    of.hair = hk.gear;
    const native = R.PAL[hk.mat]?.[1];
    if (doc.hair.colour && native && doc.hair.colour.toLowerCase() !== native.toLowerCase()) { const n = rampName(doc.hair.colour); ramps[n] = ramp(doc.hair.colour); swap[hk.mat] = n; if (hk.mat !== "hair") swap.hair = n; }
    if (!fam) {
      const tones = R.PAL[of.skin] ?? ramps[of.skin];
      Object.assign(of, FK()?.build(doc.face, doc.hair, tones) ?? {});
      if (doc.face.facialHair && doc.face.facialHair !== "grandpip" && swap.hair == null && doc.hair.colour) { const n = rampName(doc.hair.colour); ramps[n] = ramp(doc.hair.colour); swap.hair = n; }
      if (doc.face.facialHair === "stubble") { const n = rampName(doc.hair.colour) + "s"; ramps[n] = ramp(toHex(mix(hx(doc.hair.colour), hx((tones ?? R.PAL.skin)[1]), 0.55))); swap.hairStub = n; }
      if (doc.face.facialHair === "grandpip" && doc.face.beardColour) { const n = rampName(doc.face.beardColour); ramps[n] = ramp(doc.face.beardColour); swap.beard = n; }
      // the body: proportions and the underclothes
      const Bd = BUILDS[b.build] ?? BUILDS.average, T = TYPES[b.type] ?? TYPES.neutral;
      const under = doc.palette.under ?? (b.type === "feminine" && b.age !== "child" ? "shift" : "tunic");
      of.human = { girth: Bd.girth, limb: Bd.limb, belly: Bd.belly, waist: T.waist, chest: T.chest, bust: b.type === "feminine" && b.age !== "child" ? 0.06 : 0, skirt: under === "shift", sleeves: doc.palette.sleeves ?? (b.age === "elder" ? "long" : "short") };
      const cl = (k, def) => { const v = doc.palette[k] ?? def; return CLOTH[v] ?? (/^#/.test(v) ? v : def); };
      const top = cl("top", CLOTH.linen), bottom = cl("bottom", "#7c6a58"), shoes = cl("shoes", "#6a4430");
      for (const [mat, hex] of [["huTop", top], ["huTopDk", toHex(mix(hx(top), [60, 40, 50], 0.25))], ["huBottom", bottom], ["huBottomDk", toHex(mix(hx(bottom), [40, 28, 40], 0.3))], ["huShoes", shoes], ["huBelt", cl("belt", "#6e4c34")]]) {
        const n = rampName(hex); ramps[n] = ramp(hex); swap[mat] = n;
      }
      const ps = POSTURES[b.posture ?? (AGES[b.age] ?? AGES.adult).posture] ?? POSTURES.upright;
      if (ps.lean || ps.head.some(Boolean)) of.posture = { lean: ps.lean, head: ps.head };
    } else if (doc.face.gear) of.face = doc.face.gear;
    // (any region recoloured by hand in the Character Editor, C8.3: { "<material>": "#colour" } → that material's own ramp)
    for (const [mat, hex] of Object.entries(doc.palette.regions ?? {})) if (/^#[0-9a-f]{6}$/i.test(hex) && MAT[mat] != null) { const n = rampName(hex); ramps[n] = ramp(hex); swap[mat] = n; }
    if (Object.keys(ramps).length) of.ramps = ramps;
    if (Object.keys(swap).length) of.swap = swap;
    // (worn gear, creator C9: { slot: gear key } dressed by shared/village-gear.js, fitted to this body)
    if (doc0.wear && V.GearKit) return V.GearKit.dress(of, doc0.wear, { doc: doc0 });
    return of;
  }

  // ---------------------------------------------------------------------------------------------- the family as data
  // Pip, Mom and GrandPip as character documents: today's measures (base: "family"), their own clothes and faces as
  // the gear they already wear. compile() of each draws exactly as the outfit by name (the hash test, --via-data).
  const FAMILY = {
    pip: { format: "pip-character", v: 1, id: "pip", name: "Pip", status: "in-game", body: { base: "family", age: "child", height: 1, build: "average", type: "masculine", skin: "skin" },
      face: { kit: "family" }, hair: { style: "messy", colour: R.PAL.hair[1] }, outfit: { body: "peasant", neck: "bandana" }, twin2d: { spec: "pip", art: "art2d/pip-art.js" }, acts: { like: "pip" } },
    mom: { format: "pip-character", v: 1, id: "mom", name: "Mom", status: "in-game", body: { base: "family", age: "adult", height: 1, build: "average", type: "feminine", skin: "skinMom" },
      face: { kit: "family", gear: "momFace" }, hair: { style: "bun", colour: R.PAL.momHair?.[1] ?? "#82492a" }, outfit: { body: "prairie", head: "kerchief" }, twin2d: { spec: "mom" }, acts: { like: "mom" } },
    grandpip: { format: "pip-character", v: 1, id: "grandpip", name: "GrandPip", status: "in-game", body: { base: "family", age: "elder", height: 1, build: "average", type: "masculine", skin: "skinOld" },
      face: { kit: "family", gear: "beard" }, hair: { style: "elder", colour: R.PAL.beard?.[1] ?? "#ecebf2" }, outfit: { body: "elder" }, twin2d: { spec: "grandpip" }, acts: { like: "grandpip" } },
  };

  // ---------------------------------------------------------------------------------------------- poses
  // every family act on the character: it borrows Mom's or GrandPip's act set (acts.like; elders GrandPip's), the
  // character's own outfit replaces theirs. t: seconds into the act (an elder's acts run 1.15× slower)
  const likeOf = (doc) => doc.acts?.like ?? (AGES[doc.body?.age] ?? AGES.adult).like;
  function npcFor(doc, act, o = {}) {
    const like = likeOf(doc) === "grandpip" ? "grandpip" : "mom", tk = (AGES[doc.body?.age] ?? AGES.adult).timing;
    const t = (o.t ?? 0) / tk, gaitKinds = { walk: 1, run: 1, hurry: 1, tiptoe: 1, strut: 1 };
    return { id: like, key: doc.id ?? like, act, actT: t, k: o.k ?? clamp(t / 2, 0, 0.999), actDur: gaitKinds[act] ? 0 : 2, dir: o.dir ?? "S", look: o.dir ?? "S", gait: o.gait ?? (t * 0.9) % 1, gaitKind: gaitKinds[act] ? act : null, moving: Boolean(gaitKinds[act]),
      face: o.face ?? "neutral", wag: 0, tail: 0, mouth: o.mouth ?? 0, blink: Boolean(o.blink), seated: Boolean(o.seated ?? act === "sit"), held: o.held ?? null, visible: true, x: 0, y: 0, z: 0, gesture: null, ph: t, _gaitFb: (t * 0.9) % 1, hat: null, pageTurn: -1 };
  }
  const CTX = { rock: 0, rock2: 0, beat: -1, dance: null, wind: 0.3, t: 0, knitProgress: 0.5, knitVariant: null, yarnInBasket: true, knitStop: false };
  // the suite's plain act names → each act set's own (Mom sits by sitting down; idle is standing)
  const ALIAS = { mom: { idle: { act: "stand" }, sit: { act: "sitDown", k: 0.99, seated: true } }, grandpip: { idle: { act: "stand" }, sit: { act: "sit", seated: true } } };
  function pose(doc, act = "stand", o = {}) {
    if (act === "tpose") return { pose: tpose(doc), dir: o.dir ?? "S", outfit: compile(doc) };
    const al = ALIAS[likeOf(doc) === "grandpip" ? "grandpip" : "mom"][act];
    if (al) { o = { ...o, ...(al.k != null ? { k: al.k } : {}), seated: al.seated ?? o.seated }; act = al.act; }
    const n = npcFor(doc, act, o), r = Pip.FamilyAnim.pose(n, { ...CTX, t: o.t ?? 0 });
    const p = { ...r.pose };
    // (no borrowed cane for a body that doesn't need one, unless asked; the family's own extras stay theirs)
    if (o.cane === false && p.props) p.props = p.props.filter((q) => q.kind !== "cane");
    delete p.strawHat;
    if (doc.wear && V.GearKit) V.GearKit.armPose(p, doc.wear);   // (a held weapon or tool, creator C9)
    return { pose: p, dir: r.dir, outfit: compile(doc), npc: n };
  }
  function tpose() {
    return R.pose({ armL: { hand: [7.6, 0.6, 0.2], fist: 0, elbow: 0 }, armR: { hand: [7.6, 0.6, 0.2], fist: 0, elbow: 0 }, legL: { foot: [1.0, 0, 0.1] }, legR: { foot: [1.0, 0, 0.1] }, face: "neutral" });
  }
  function render(doc, o = {}) {
    const r = o.tpose || o.act === "tpose" ? { pose: tpose(doc), dir: o.dir ?? "S", outfit: compile(doc) } : pose(doc, o.act ?? "stand", o);
    // (paint on the body, C8.3: art3d/humanoid-paint.js, when loaded, paints the frame through its pick buffer)
    const HPn = V.HumanoidPaint, paint = Boolean(HPn?.painted(doc));
    if (doc.wear && V.GearKit && (o.tpose || o.act === "tpose")) r.pose = V.GearKit.armPose({ ...r.pose }, doc.wear);   // (held gear in the T-pose too, C9)
    const fr = R.render(r.pose, { dir: o.dir ?? r.dir, outfit: r.outfit, pick: Boolean(o.pick) || paint });
    return paint ? HPn.apply3d(fr, doc) : fr;
  }

  // ---------------------------------------------------------------------------------------------- the pick buffer → part, u, v
  // (painting on the body, C8.3): which part a pixel shows and where on it, in coordinates that follow every pose:
  // the head (u around from the face, v up), the torso (u around, v up the rings), each limb segment (u around, v along)
  const PARTS = { 1: "legB", 2: "legF", 3: "torso", 4: "armB", 5: "armF", 6: "head", 7: "hair", 8: "neck", 9: "gear", 10: "tail", 12: "footB", 13: "footF" };
  const inv = (M, v) => [M[0] * v[0] + M[3] * v[1] + M[6] * v[2], M[1] * v[0] + M[4] * v[1] + M[7] * v[2], M[2] * v[0] + M[5] * v[1] + M[8] * v[2]];
  function partAt(fr, x, y) {
    const pk = fr?.pick; if (!pk) return null;
    const X = pk.mirror ? pk.w - 1 - x : x, i = y * pk.w + X;
    if (X < 0 || y < 0 || X >= pk.w || y >= pk.h || pk.mat[i] < 0) return null;
    const p = [pk.pos[i * 3], pk.pos[i * 3 + 1], pk.pos[i * 3 + 2]], g = pk.grp[i], sk = pk.sk, part = PARTS[g] ?? "gear";
    const around = (q) => (Math.atan2(q[0], q[2]) / (2 * Math.PI) + 1) % 1;
    if (g === 6 || g === 7) { const q = inv(sk.head.M, sub(p, sk.head.c)); return { part: g === 6 ? "head" : "hair", u: around(q), v: clamp(0.5 + q[1] / (2 * R.BODY.head[1]), 0, 1) }; }
    if (g === 3 || g === 8 || g === 10) { const q = inv(sk.T.M, sub(p, sk.T.o)); return { part: part, u: around(q), v: clamp((q[1] + 12) / 24, 0, 1) }; }
    // limbs: the nearest bone segment of that side
    let best = null;
    for (const s of Object.values(sk.sides)) for (const [a, b, nm] of [[s.sh, s.el, "upperArm"], [s.el, s.wr, "foreArm"], [s.hip, s.knee, "thigh"], [s.knee, s.ankle, "shin"]]) {
      const ab = sub(b, a), t = clamp(K.dot(sub(p, a), ab) / K.dot(ab, ab), 0, 1), d = K.len(sub(p, add(a, mulS(ab, t))));
      if (!best || d < best.d) best = { d, part: nm + (s.sgn < 0 ? "L" : "R"), u: around(sub(p, add(a, mulS(ab, t)))), v: t };
    }
    return best ? { part: best.part, u: best.u, v: best.v } : null;
  }

  // ---------------------------------------------------------------------------------------------- sample bodies
  // (the C7 checkpoint's five, plus a few more for the screenshots)
  const sample = {
    child: { id: "ch_sample_child", name: "Wren", body: { age: "child", height: 0.9, build: "average", type: "feminine", skin: "skinFair" }, face: { head: "round", eyes: "big", eyeColour: "#4a7aa8", brows: "soft", nose: "button", mouth: "grin", freckles: 0.75, blush: true }, hair: { style: "pigtails", colour: "#c8742c" }, palette: { top: "butternut", under: "tunic", bottom: "walnut" } },
    teen: { id: "ch_sample_teen", name: "Abel", body: { age: "teen", height: 1.04, build: "slim", type: "masculine", skin: "skinTan" }, face: { head: "oval", eyes: "kind", eyeColour: "#5a7a3a", brows: "straight", nose: "round", mouth: "smirk", ears: "big" }, hair: { style: "bowl", colour: "#3a2a22" }, palette: { top: "sage", bottom: "slate" } },
    broad: { id: "ch_sample_smith", name: "Bram the smith", body: { age: "adult", height: 1.1, build: "broad", type: "masculine", skin: "skinBrown" }, face: { head: "square", eyes: "sharp", eyeColour: "#3a2a1a", brows: "thick", nose: "round", mouth: "neutral", facialHair: "beard", scars: ["brow"] }, hair: { style: "cropped", colour: "#2a1e1c" }, palette: { top: "madder", bottom: "walnut", sleeves: "short" } },
    slim: { id: "ch_sample_teacher", name: "Miss Hollis", body: { age: "adult", height: 0.96, build: "slim", type: "feminine", skin: "skinRose" }, face: { head: "heart", eyes: "round", eyeColour: "#6a4a8a", brows: "arched", nose: "upturned", mouth: "smile", accessories: ["specs"] }, hair: { style: "highBun", colour: "#5a3420" }, palette: { top: "indigo", sleeves: "long" } },
    elder: { id: "ch_sample_elder", name: "Granny Mae", body: { age: "elder", height: 0.9, build: "round", type: "feminine", skin: "skinDeep" }, face: { head: "round", eyes: "tired", eyeColour: "#3a2a1a", brows: "soft", nose: "round", mouth: "smile", mole: true }, hair: { style: "braid", colour: "#e8e4dc" }, palette: { top: "heather", sleeves: "long" } },
    farmer: { id: "ch_sample_farmer", name: "Old Tobias", body: { age: "elder", height: 1.05, build: "slim", type: "masculine", skin: "skinOld" }, face: { head: "long", eyes: "sleepy", brows: "stern", nose: "hooked", mouth: "neutral", facialHair: "chops", ears: "big" }, hair: { style: "balding", colour: "#b8b4ac" }, palette: { top: "oatmeal", bottom: "slate" } },
    ranger: { id: "ch_sample_ranger", name: "Sel the ranger", body: { age: "adult", height: 1.08, build: "average", type: "neutral", skin: "skinOlive" }, face: { head: "oval", eyes: "sharp", eyeColour: "#3a8a5a", brows: "straight", nose: "long", mouth: "smirk", ears: "pointy", accessories: ["earrings"] }, hair: { style: "long", colour: "#d8c8a0" }, palette: { top: "moss", bottom: "walnut" } },
    lad: { id: "ch_sample_lad", name: "Jem", body: { age: "child", height: 1.05, build: "round", type: "masculine", skin: "skinUmber" }, face: { head: "round", eyes: "happy", brows: "soft", nose: "button", mouth: "grin" }, hair: { style: "curly", colour: "#1e1618" }, palette: { top: "russet", bottom: "slate" } },
  };

  V.Humanoid = { AGES, BUILDS, TYPES, POSTURES, SKINS, CLOTH, FAMILY, sample, measures, compile, normalise, pose, tpose, render, partAt, ramp, rampName, likeOf, npcFor, rings };
})(typeof window !== "undefined" ? window : globalThis);
