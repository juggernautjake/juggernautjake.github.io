// The face kit (creator PLAN C7.4, §7.3): heads, ears, noses, eye and mouth stamps, brows, marks (freckles, scars, moles,
// blush), facial hair and face accessories for the parametric humanoid, in the rig's own terms. All data: a character's
// face compiles (Village.Humanoid.compile) into fields of its rig outfit that engine/rig.js reads while it draws:
//   of.head      { shape, size, jaw, ears, nose }   → Pip.Rig.hooks.head (the skull, the ears, the nose: drawn here)
//   of.eyeSet    eye stamps over the rig's EYES (the letter i is the iris, coloured of.eyeColour)
//   of.mouthSet  the resting mouth (smirk / smile / closed → the character's own)   of.brows / of.browSet  standing brows
//   of.marks     [{ u, rows, c }] small stamps on the skin                        of.face = "fkFace" (facial hair, accessories)
// Worker-safe (no DOM): art3d/rig-worker.js imports it so the game's workers can draw any character.
//   Village.FaceKit.{ HEADS, EARS, NOSES, EYES, MOUTHS, BROWS, FACIAL_HAIR, ACCESSORIES, SCARS }   (the menus, with labels)
//   Village.FaceKit.build(face, hair) → the outfit fields above
(function (root) {
  "use strict";
  const Pip = root.Pip, R = Pip?.Rig; if (!R?.KIT || !R.hooks || !R.addMat) return;   // (needs the C7 rig: engine/rig.js hooks, addMat)
  const V = root.Village = root.Village || {};
  const K = R.KIT, MAT = K.MAT, G = K.G, { blob, capsule, add, mulS, mv, mm, Rx, Rz, I3, smooth } = K;

  // ---------------------------------------------------------------------------------------------- the head
  // shape(u) multiplies the skull's radius at the unit point u (x right, y up, z to the face); "round" is the family's
  // own skull (engine/rig.js drawHead), so a round head with round ears and a button nose draws exactly like Pip's
  const jawK = (u) => { let k = 1; if (u[1] < 0) { const d = -u[1]; k *= 1 - 0.13 * Math.pow(d, 1.6) * (1 - 0.55 * Math.max(0, u[2])); if (u[2] > 0.3) k *= 1 + 0.035 * Math.max(0, u[2]) * d; } if (u[1] > 0.2) k *= 1 + 0.02 * u[1]; return k; };
  const HEADS = {
    round: { label: "Round", r: [1, 1, 1], shape: jawK },
    oval: { label: "Oval", r: [0.95, 1.05, 0.98], shape: (u) => jawK(u) * (u[1] < 0 ? 1 - 0.06 * u[1] * u[1] : 1) },
    square: { label: "Square", r: [1.03, 0.98, 1], shape: (u) => (u[1] < 0 ? 1 - 0.04 * Math.pow(-u[1], 1.6) : 1 + 0.02 * u[1]) * (1 + 0.05 * Math.pow(Math.abs(u[0]), 4)) },
    long: { label: "Long", r: [0.93, 1.1, 0.97], shape: (u) => jawK(u) * (u[1] < -0.3 ? 0.97 : 1) },
    heart: { label: "Heart", r: [1.02, 1, 0.99], shape: (u) => (u[1] < 0 ? 1 - 0.2 * Math.pow(-u[1], 1.4) * (1 - 0.5 * Math.max(0, u[2])) : 1 + 0.03 * u[1]) },
  };
  const EARS = {
    round: { label: "Round", r: [1.2, 1.9, 1.2], at: [-0.4, -0.9, -0.3] },
    small: { label: "Small", r: [0.95, 1.45, 0.95], at: [-0.5, -0.9, -0.3] },
    big: { label: "Big", r: [1.45, 2.3, 1.35], at: [-0.3, -0.8, -0.3] },
    pointy: { label: "Pointy (storybook)", r: [1.1, 1.8, 1.1], at: [-0.35, -0.6, -0.4], tip: true },
  };
  const NOSES = {
    button: { label: "Button", at: [0, -1.6, -0.2], r: [0.8, 0.75, 0.8] },
    round: { label: "Round", at: [0, -1.7, -0.1], r: [1.05, 0.95, 1.0] },
    long: { label: "Long", at: [0, -1.5, 0.1], r: [0.75, 1.05, 1.15] },
    hooked: { label: "Hooked", at: [0, -1.4, 0.15], r: [0.75, 1.1, 1.05], hook: true },
    upturned: { label: "Upturned", at: [0, -1.75, -0.25], r: [0.8, 0.7, 0.85], up: true },
  };
  R.hooks.head = (ctx, Hd, h) => {
    const { B, cam } = ctx, r = R.BODY.head, S = HEADS[h.shape] ?? HEADS.round;
    const rr = [r[0] * S.r[0], r[1] * S.r[1], r[2] * S.r[2]];
    blob(B, cam, Hd.c, rr, Hd.M, () => ctx.skin, G.head, { hi: 0.5, shape: S.shape });
    const E = EARS[h.ears] ?? EARS.round;
    for (const s of [-1, 1]) {
      const c = add(Hd.c, mv(Hd.M, [s * (rr[0] + E.at[0]), E.at[1], E.at[2]]));
      blob(B, cam, c, E.r, Hd.M, () => ctx.skin, G.head, { bias: -0.15, shape: E.tip ? (u) => (u[1] > 0.3 ? 1 + 0.7 * (u[1] - 0.3) * Math.max(0, -u[2] * 0.5 + 0.5) : 1) : undefined });
      if (E.tip) capsule(B, cam, add(c, mv(Hd.M, [s * 0.3, 1.2, -0.3])), add(c, mv(Hd.M, [s * 1.1, 3.1, -0.9])), 0.8, 0.25, () => ctx.skin, G.head, [0, 0, 1], { bias: -0.15 });
    }
    const N = NOSES[h.nose] ?? NOSES.button, nc = add(Hd.c, mv(Hd.M, [N.at[0], N.at[1], rr[2] + N.at[2]]));
    blob(B, cam, nc, N.r, Hd.M, () => ctx.skin, G.head, { bias: -0.05 });
    if (N.hook) blob(B, cam, add(nc, mv(Hd.M, [0, 0.55, 0.35])), [0.55, 0.5, 0.55], Hd.M, () => ctx.skin, G.head, { bias: -0.05 });
    if (N.up) blob(B, cam, add(nc, mv(Hd.M, [0, 0.25, 0.5])), [0.5, 0.45, 0.45], Hd.M, () => ctx.skin, G.head, { bias: 0.05 });
  };

  // ---------------------------------------------------------------------------------------------- the stamps
  // eyes: d dark · w white (the catch light) · i the iris (eye colour) · s lid (skin shadow). The family's own eye is
  // "pip" (no override). N: the narrow (side) version. Light comes from the upper left: the catch light sits there.
  const EYES = {
    pip: { label: "Bright (the family's)", set: null },
    kind: { label: "Kind", set: { open: ["..", "wd", "id"], openN: [".", "d", "i"], look: ["..", "dw", "di"], excited: ["..", "wd", "dw"] } },
    round: { label: "Round", set: { open: [".d.", "wid", "did", ".d."], openN: ["d", "i", "d"], look: [".d.", "diw", "did", ".d."] } },
    big: { label: "Big", set: { open: ["dd.", "wdd", "idd", "iid"], openN: ["d", "w", "i", "d"], look: [".dd", "ddw", "ddi", "dii"], excited: ["dd.", "wdd", "dwd", "iid"] } },
    sharp: { label: "Sharp", set: { open: ["dd", "wi"], openN: ["d", "i"], look: ["dd", "iw"] } },
    tired: { label: "Heavy-lidded", set: { open: ["ss", "dd", "wi"], openN: ["s", "d", "i"], look: ["ss", "dd", "iw"] } },
    sleepy: { label: "Sleepy", set: { open: ["..", "ss", "di"], openN: [".", "s", "d"], look: ["..", "ss", "id"] } },
    happy: { label: "Smiling", set: { open: ["..", "dd", "wi"], openN: [".", "d", "i"] } },
  };
  // the resting mouth (the face the acts use when nothing else is going on)
  const MOUTHS = {
    smirk: { label: "Smirk", rows: ["...m", "mmm."], n: [".m", "m."] },
    smile: { label: "Smile", rows: ["m..m", ".mm."], n: ["m.", ".m"] },
    neutral: { label: "Neutral", rows: [".mm."], n: ["m"] },
    frown: { label: "Frown", rows: [".mm.", "m..m"], n: [".m", "m."] },
    grin: { label: "Big smile", rows: ["mmmm", ".mm."], n: ["mm", "m."] },
  };
  const BROWS = {   // standing brows (for the eye on the screen's left; the rig mirrors them)
    none: { label: "None (as Pip)", rows: null },
    soft: { label: "Soft", rows: [".bb"] },
    straight: { label: "Straight", rows: ["bbb"] },
    thick: { label: "Thick", rows: ["bbb", "bb."] },
    arched: { label: "Arched", rows: [".b.", "b.b"] },
    stern: { label: "Stern", rows: ["b..", ".bb"] },
  };
  // marks: freckles (density 0..1 → how many), scars, moles, birthmarks; u is a unit point on the skull
  const FRECKLES = [[[-0.5, -0.32, 0.82], ["x.x"]], [[0.5, -0.32, 0.82], ["x.x"]], [[-0.38, -0.42, 0.85], ["x"]], [[0.38, -0.42, 0.85], ["x"]], [[-0.15, -0.28, 0.95], ["x"]], [[0.15, -0.28, 0.95], ["x"]], [[-0.62, -0.22, 0.75], ["x"]], [[0.62, -0.22, 0.75], ["x"]]];
  const SCARS = {
    brow: { label: "Across the brow", u: [-0.42, 0.18, 0.88], rows: ["x..", ".x.", "..x"] },
    cheek: { label: "On the cheek", u: [0.55, -0.35, 0.78], rows: ["x.", "x.", ".x"] },
    lip: { label: "Over the lip", u: [0.18, -0.48, 0.9], rows: ["x", "x"] },
    nose: { label: "Across the nose", u: [0, -0.2, 0.98], rows: ["xxx"] },
  };
  const FACIAL_HAIR = {
    none: { label: "None" }, stubble: { label: "Stubble" }, moustache: { label: "Moustache" }, beard: { label: "Full beard" },
    chops: { label: "Mutton chops" }, goatee: { label: "Goatee" }, grandpip: { label: "Big white beard (GrandPip's)" },
  };
  const ACCESSORIES = { specs: { label: "Spectacles" }, earrings: { label: "Earrings" }, pipe: { label: "A pipe" }, flower: { label: "A flower behind the ear" } };
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k)); return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join(""); };

  // the face's part of the outfit: everything engine/rig.js reads (pure data, so it can go to the workers)
  function build(face = {}, hair = {}, skinTones = null) {
    const o = { kit: 1 };
    o.head = { shape: HEADS[face.head] ? face.head : "round", ears: EARS[face.ears] ? face.ears : "round", nose: NOSES[face.nose] ? face.nose : "button" };
    const ey = EYES[face.eyes]?.set; if (ey) o.eyeSet = ey;
    o.eyeColour = face.eyeColour ?? "#5a3a2a";
    const m = MOUTHS[face.mouth] ?? MOUTHS.smirk;
    if (face.mouth && face.mouth !== "smirk") o.mouthSet = { smirk: m.rows, smirkN: m.n, closed: m.rows, closedN: m.n };
    const br = BROWS[face.brows ?? "none"];
    if (br?.rows) { o.brows = "kit"; o.browSet = { kit: br.rows }; o.browUp = br.rows.length > 1 ? 4 : 3; }
    o.browColour = face.browColour ?? (hair.colour ? shade(hair.colour, 0.7) : "#5a3122");
    const marks = [];
    const fr = Math.round(Math.max(0, Math.min(1, face.freckles ?? 0)) * FRECKLES.length);
    const frC = skinTones ? skinTones[2] : "#d98d74";
    for (let i = 0; i < fr; i++) marks.push({ u: FRECKLES[i][0], rows: FRECKLES[i][1], c: frC, vis: 0.5 });
    for (const s of face.scars ?? []) { const sc = SCARS[typeof s === "string" ? s : s.at]; if (sc) marks.push({ u: sc.u, rows: sc.rows, c: skinTones ? skinTones[3] : "#9c5560", vis: 0.45 }); }
    if (face.mole) marks.push({ u: [0.42, -0.5, 0.8], rows: ["x"], c: "#5a3a3a", vis: 0.4 });
    if (face.blush) for (const s of [-1, 1]) marks.push({ u: [s * 0.52, -0.38, 0.8], rows: ["xx"], c: "#ffa2ad", vis: 0.45 });
    if (marks.length) o.marks = marks;
    const fh = FACIAL_HAIR[face.facialHair] ? face.facialHair : "none", acc = (face.accessories ?? []).filter((a) => ACCESSORIES[a]);
    if (fh === "grandpip") o.face = "beard";
    else if (fh !== "none" || acc.length) { o.face = "fkFace"; o.fk = { hair: fh, acc }; }
    return o;
  }

  // ---------------------------------------------------------------------------------------------- facial hair and accessories
  // drawn on the head like GrandPip's beard (G.hair, the hair material: the outfit's swap colours it like the hair)
  R.Gear.register("face", "fkFace", {
    draw(ctx, Hd) {
      const { B, cam, pose: p, of } = ctx, r = R.BODY.head, f = of?.fk ?? {};
      const P = (u) => add(Hd.c, mv(Hd.M, [u[0] * r[0], u[1] * r[1], u[2] * r[2]]));
      const HM = () => MAT.hair, o = { hi: 0.45 };
      const fh = f.hair;
      if (fh === "stubble") blob(B, cam, P([0, -0.55, 0.12]), [r[0] + 0.25, r[1] * 0.55, r[2] + 0.25], Hd.M, (u) => (u[1] < 0.15 && u[2] > -0.2 && !(u[2] > 0.75 && u[1] > -0.75 && Math.abs(u[0]) < 0.38) ? MAT.hairStub : null), G.head, { hi: 0.5 });
      if (fh === "moustache" || fh === "beard" || fh === "goatee") {
        for (const s of [-1, 1]) capsule(B, cam, P([s * 0.08, -0.36, 0.97]), P([s * 0.45, -0.52, 0.84]), 1.0, 0.6, HM, G.hair, [0, 0, 1], { ...o, dbias: 0.6 });
      }
      if (fh === "beard") {
        blob(B, cam, add(P([0, -0.82, 0.55]), mulS(p.hair, 0.12)), [4.6, 3.4, 3.0], Hd.M, (u) => (u[1] > 0.5 && u[2] > 0.25 ? null : MAT.hair), G.hair, { ...o, shape: (u) => 1 + 0.05 * Math.sin(u[0] * 11 + u[1] * 7) });
        for (const s of [-1, 1]) blob(B, cam, P([s * 0.86, -0.4, 0.36]), [1.4, 2.4, 1.8], Hd.M, HM, G.hair, o);
      }
      if (fh === "goatee") blob(B, cam, add(P([0, -0.95, 0.72]), mulS(p.hair, 0.1)), [1.5, 1.9, 1.3], Hd.M, HM, G.hair, o);
      if (fh === "chops") for (const s of [-1, 1]) blob(B, cam, P([s * 0.85, -0.45, 0.4]), [1.5, 2.9, 2.1], Hd.M, HM, G.hair, o);
      // accessories
      const acc = f.acc ?? [];
      if (acc.includes("specs") && R.PropShapes.specs) R.PropShapes.specs(ctx, { kind: "specs" }, { head: Hd });
      if (acc.includes("pipe") && R.PropShapes.pipe) R.PropShapes.pipe(ctx, { kind: "pipe", mouth: true }, { head: Hd });
      if (acc.includes("earrings")) for (const s of [-1, 1]) blob(B, cam, add(Hd.c, mv(Hd.M, [s * (r[0] - 0.1), -2.9, -0.2])), [0.55, 0.65, 0.55], I3, () => MAT.swGold, G.gear, { hi: 0.4, dbias: 0.8 });
      if (acc.includes("flower")) {
        const c = add(Hd.c, mv(Hd.M, [-(r[0] + 0.3), 1.2, -0.6]));
        for (let i = 0; i < 5; i++) { const a = i * 1.256; blob(B, cam, add(c, mv(Hd.M, [-0.3, Math.sin(a) * 0.9, Math.cos(a) * 0.9])), [0.75, 0.75, 0.75], I3, () => MAT.candy, G.gear, { hi: 0.4, dbias: 1 }); }
        blob(B, cam, add(c, mv(Hd.M, [-0.5, 0, 0])), [0.5, 0.5, 0.5], I3, () => MAT.swGold, G.gear, { dbias: 1.2 });
      }
    },
  });
  // (stubble: a dusting of the hair colour, flat and low-contrast)
  if (MAT.hairStub == null) { R.PAL.hairStub = ["#e2b494", "#d4a080", "#b98066", "#8c5a50"]; R.addMat("hairStub", R.PAL.hairStub); }

  V.FaceKit = { HEADS, EARS, NOSES, EYES, MOUTHS, BROWS, FACIAL_HAIR, ACCESSORIES, SCARS, FRECKLES, build, shade };
})(typeof window !== "undefined" ? window : globalThis);
