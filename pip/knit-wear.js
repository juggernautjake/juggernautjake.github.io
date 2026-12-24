// Mom's knitting as THINGS: how every knitted piece (in its collectible colors, shared/knit-colors.js) looks lying on the
// ground, in the satchel, and in the old 2D style, plus Pip's satchel. One set of little pixel maps for all of them, so
// a dropped "red two-tone hat" is the same hat in the pocket icon, on the grass in 3D and on the grass in 2D.
//   Pip.Props.sprite("hat:hat~red~twotone") / Pip.Props.key({ kind: "hat", variant: "hat~red~twotone" }) → the ground sprite
//     (render3d draws world things by Props.key, render2d by Village.KnitArt.small2d)
//   Village.Inventory.iconURL("hat~red~twotone") → its pocket icon · Village.KnitArt.small2d(key) → { rows, pal } (2D)
//   Pip.Interact.nameOf({ kind: "hat", variant }) → "Red two-tone hat"
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, KN = V.Knit;
  if (!KN || !P?.Props) return;
  const BASES = Object.keys(KN.GARMENTS);
  // ---- the maps. Letters: H highlight, M main, m main shade, d main deep, T trim, t trim shade, S a stripe (the trim on a
  // cream-trim or two-tone piece, the main color on a solid one; s its shade), P/p the pom-pom. "." is empty.
  // big: lying on the ground in 3D, and the pocket icon (outlined by the painter); small: the old 2D style (outlined there)
  const MAP = {
    hat: { ax: 6, ay: 9, big: ["..............", ".........MM...", "........Mm....", ".....MMMMM....", "...MHHMMMMMm..", "..MHMMMMMMMMm.", "..SSSSSSSSSSs.", "..MMMMMMMMMMm.", "..TtTtTtTtTtT.", "..tTtTtTtTtTt.", ".............."],
      pom: ["..............", "......pPPp....", "......PPPPp...", ".....MPPpMM...", "...MHHMMMMMm..", "..MHMMMMMMMMm.", "..MMMMMMMMMMm.", "..MMMMMMMMMMm.", "..TtTtTtTtTtT.", "..tTtTtTtTtTt.", ".............."],
      small: ["...M..", ".MMMM.", "MSSSSM", "TTTTTT"], smallPom: ["..PP..", ".MMMM.", "MMMMMM", "TTTTTT"] },
    scarf: { ax: 8, ay: 8, big: ["................", ".MMSSMMSSMMSSMM.", ".HMSSHMSSHMSSMm.", ".mmssmmssmmssMm.", "............SSs.", "............MMm.", "............SSs.", "............MMm.", "............T.T.", "................"],
      small: ["MSMSMSM", ".....SM", ".....MS", ".....T."] },
    sweater: { ax: 8, ay: 9, big: ["................", "......TTTT......", "...MMMTttTMMm...", "..MHMMMMMMMMMm..", ".MHMMMMMMMMMMMm.", ".MHmSSSSSSSSmMm.", ".MMmMMMMMMMMmMm.", ".TT.MMMMMMMMm.Tt", "....MMMMMMMMm...", "....TtTtTtTtT...", "................"],
      small: ["..TTT..", "MMMMMMM", "MMSSSMM", "M.MMM.M", "..TTT.."] },
    pants: { ax: 6, ay: 10, big: ["............", ".TtTtTtTtTt.", ".MHMMMMMMMm.", ".MHMMMMMMMm.", ".MHMm..MHMm.", ".MHMm..MHMm.", ".MSSs..MSSs.", ".MHMm..MHMm.", ".MMMm..MMMm.", ".TTTt..TTTt.", "............"],
      small: ["TTTTT", "MMMMM", "MM.MM", "SS.SS", "TT.TT"] },
    mittens: { ax: 7, ay: 8, big: ["..............", "..MMM....MMM..", ".MHMMm..MHMMm.", "MMHMMm..MHMMmM", "MMMMMm..MMMMmM", ".MMMMm..MMMMm.", ".TtTtT..TtTtT.", ".tTtTt..tTtTt.", ".............."],
      small: ["MM...MM", "MMM.MMM", "TT...TT"] },
    cardigan: { ax: 8, ay: 9, big: ["................", "......TTTT......", "...MMMMTTMMMm...", "..MHMMMTPMMMMm..", ".MHMMMMTTMMMMMm.", ".MHmMMMTPMMMmMm.", ".MMmMMMTTMMMmMm.", ".TT.MMMTPMMMm.Tt", "....MMMTTMMMm...", "....TtTtTtTtT...", "................"],
      small: ["..TTT..", "MMMTMMM", "MMMPMMM", "M.MTM.M", "..TTT.."] },
    vest: { ax: 8, ay: 9, big: ["................", "....TT....TT....", "....MMT..TMM....", "...MHMMTTMMMm...", "...MHMMMMMMMm...", "...MMMSSSSMMm...", "...MMMMMMMMMm...", "...MMMMMMMMMm...", "...TtTtTtTtTt...", "................"],
      small: [".T...T.", ".MT.TM.", ".MMMMM.", ".MSSSM.", ".TTTTT."] },
    boots: { ax: 7, ay: 8, big: ["..............", ".TTTt...TTTt..", ".MHMm...MHMm..", ".MHMm...MHMm..", ".MHMm...MHMm..", ".MHMMMm.MHMMMm", ".MMMMMm.MMMMMm", ".ddddd..ddddd.", ".............."],
      small: ["TT..TT.", "MM..MM.", "MMM.MMM"] },
  };
  // Pip's leather satchel (always on him, but it has a look of its own too)
  const SATCHEL = { ax: 7, ay: 9, pal: { s: "#643e22", f: "#8a5a30", k: "#f2d27a", b: "#b07a46", B: "#82542e", h: "#d8a06a" },
    big: ["..............", "....ssssss....", "...s......s...", "..s........s..", ".ffffffffffff.", ".ffffffkffff..", ".hbbbbbbbbbbB.", ".hbbbbbbbbbbB.", ".BBBBBBBBBBBB.", ".............."], small: [".sss.", "fffff", "bbkbb", "bbbbb"] };
  const palOf = (L) => {
    const solid = L.style === "solid";
    return { H: L.mainR[0], M: L.mainR[1], m: L.mainR[2], d: L.mainR[3], T: L.trimR[1], t: L.trimR[2], S: solid ? L.mainR[1] : L.trimR[1], s: solid ? L.mainR[2] : L.trimR[2], P: L.pomR[1], p: L.pomR[2] };
  };
  // "hat:hat~red~twotone", "hat~red~twotone" or a plain "hat" (its old look) → { base, look } | the satchel
  function parseKey(key) {
    const s = String(key); if (s === "satchel") return { satchel: true };
    const i = s.indexOf(":"), base = i >= 0 ? s.slice(0, i) : s.split("~")[0], v = i >= 0 ? s.slice(i + 1) : s;
    if (!MAP[base]) return null;
    const L = KN.look(v) ?? KN.look(base); return L && L.base === base ? { base, look: L } : null;
  }
  // ---- the ground sprite (3D) and the pocket icon: drawn with the engine's painter, outlined like everything else
  const big = {};
  function bigSprite(key) {
    if (key in big) return big[key];
    const q = parseKey(key); if (!q) return (big[key] = null);
    const m = q.satchel ? SATCHEL : MAP[q.base], rows = q.satchel ? SATCHEL.big : q.look.style === "pompom" && m.pom ? m.pom : m.big, pal = q.satchel ? SATCHEL.pal : palOf(q.look);
    const C = P.Props.canvas(rows[0].length, rows.length); C.map(rows, 0, 0, pal); C.outline();
    return (big[key] = { w: C.w, h: C.h, px: C.px, ax: m.ax, ay: m.ay });
  }
  const _sprite = P.Props.sprite.bind(P.Props);
  P.Props.sprite = (kind, state) => (parseKey(kind) ? bigSprite(String(kind)) : _sprite(kind, state));
  // a dropped piece shows its own colors: the key carries the variant ("hat:hat~red~twotone")
  const _key = P.Props.key;
  P.Props.key = (o) => (o && MAP[o.kind] && o.variant && KN.canon(o.variant) ? o.kind + ":" + KN.canon(o.variant) : _key(o));
  // ---- the old 2D style's little version (render2d outlines it like its apples and pebbles)
  const small = {};
  V.KnitArt = {
    small2d(key) {
      if (key in small) return small[key];
      const q = parseKey(key); if (!q) return (small[key] = null);
      if (q.satchel) return (small[key] = { rows: SATCHEL.small, pal: SATCHEL.pal });
      const m = MAP[q.base];
      return (small[key] = { rows: q.look.style === "pompom" && m.smallPom ? m.smallPom : m.small, pal: palOf(q.look) });
    },
    sprite: bigSprite, has: (kind) => Boolean(MAP[kind] || kind === "satchel"), MAP, palOf,
  };
  // ---- pocket icons for every variant (the plain kinds keep their hand-made icons)
  const INV = V.Inventory, _icon = INV.iconURL, icons = {};
  INV.iconURL = (kind) => {
    const s = String(kind);
    if (!s.includes("~") || !KN.parse(s)) return _icon(kind);
    if (icons[s]) return icons[s];
    const sp = bigSprite(s); if (!sp || !root.document) return _icon(s.split("~")[0]);
    return (icons[s] = P.Props.toCanvas(sp).toDataURL());
  };
  // ---- lying in the yard: things he can pick up (F pockets them, colour and all) and what they're called
  const I = P.Interact;
  for (const b of BASES) if (!I.KINDS[b]) I.KINDS[b] = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true };
  Object.assign(I.NAMES, { hat: "Knitted hat", scarf: "Knitted scarf", sweater: "Knitted sweater", pants: "Knitted pants", mittens: "Mittens", boots: "Felted boots", cardigan: "Knitted cardigan", vest: "Knitted vest", satchel: "Leather satchel" });
  const _name = I.nameOf;
  I.nameOf = (o) => {
    if (typeof o === "string") { const c = o.includes("~") ? o : o.includes(":") ? o.split(":")[1] : null; return c && KN.parse(c) ? KN.name(c) : _name(o); }
    return o && !o.title && o.variant && KN.canon(o.variant) ? KN.name(o.variant) : _name(o);
  };
})(typeof window !== "undefined" ? window : globalThis);
