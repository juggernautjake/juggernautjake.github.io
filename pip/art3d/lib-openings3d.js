// Asset gaps, CATALOGUE B.3 (2026-10-05): more openings for the structure library (art3d/lib-structure3d.js, Village.StructLib),
// drawn with its own painter parts (SL.kit: the leaves, the casing, the glass with its live view, the room or the yard beyond)
// so they sit beside the W2 doors and windows: the CLOSET door (board-and-batten, a wooden turn-button; open: the shelf and the
// coats inside), FRENCH doors (a pair of glazed leaves), the POCKET door (it slides into the wall: closed / half / open), the
// HALF-GLASS back door, the SIX-PANEL door, the sliding BARN door (outside), a TRANSOM over a door, the BAY window (three sashes
// round a window seat), a STAINED-GLASS window (leaded, square or arched), an ARCHED-TOP sash and a SIDELIGHT, four CASED
// OPENINGS (square, wood arch, the cellar's stone arch, a wide doorway with plinths) and the WELCOME doormat (coir, the word
// woven in). Both styles (the 3D look and the 2D look through the same painters), any scale (re-rendered), colour regions by
// the standard names, presets, states. Doors and openings: S (face-on in a back wall) and E / W (from above in a side wall),
// as the W2 doors; windows face the room (S); the doormat is a floor decal at any of the 8 yaws.
// Scale (tools/house-interior.md §2): a door 24 × 55, Pip ≈ 30. Period (§14): pine and oak, milk paint, wavy old glass.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const SL = V.StructLib, I = V.Interior;
  if (!SL || !SL.kit || !I) { console.warn("lib-openings3d: needs art3d/lib-structure3d.js"); return; }
  const { abs, min, max, floor, round, sin, cos, hypot, atan2, sqrt, PI } = Math;
  const P8 = ["S", "SE", "E", "NE", "N", "NW", "W", "SW"];
  const X = SL.kit, { LEAF, glass, beyond, rail, muntins, casing, post2, knob, strapHinge, winBox, WIN_REG, WIN_PAL, DOOR_REG, DOOR_PAL, DOOR_PARAMS, hash, md } = X;
  const NAMES = [];
  const piece = (name, d) => { SL.piece(name, d); NAMES.push(name); };
  // the library's extra ramps (installed into the kit's MAT and the 2D look's palette where the name is new)
  const WIN_REG_NOLOCK = { wood: "sashWood", trim: "frameWhite" };   // (windows with no sash lock: no metal region)
  const RAMPS = {
    leadCame: ["#8e8c9a", "#626070", "#46444f", "#2c2a34"], stainRed: ["#f29a8a", "#d4584c", "#a03a36", "#6a2226"], stainGold: ["#ffe9a0", "#f4c650", "#c89430", "#8a6420"],
    stainBlue: ["#a8c4f4", "#6a8ed8", "#4a66a8", "#2e4274"], stainGreen: ["#b2e09a", "#74b45e", "#4e8a44", "#30602e"], stainPurple: ["#d4b0ec", "#a07cc8", "#74569a", "#4c386a"],
    coirMat: ["#e8c48a", "#c9a064", "#9c7844", "#6c522c"], matInk: ["#7a5032", "#583822", "#3e2616", "#28180e"], matBorder: ["#7c5234", "#5a3a24", "#402818", "#2a1a10"], archStone: ["#c4bec4", "#a09aa2", "#7a7480", "#56505c"],
    barnRed: ["#c8705a", "#a24e40", "#783630", "#4e2222"], railIron: ["#8a8896", "#5e5c6a", "#42404c", "#2a2832"], closetShade: ["#7a6656", "#56463c", "#3c302a", "#261e1a"],
  };
  function installRamps() {
    const K = I.kit; if (!K || !K.MAT) return false;
    for (const [k, r] of Object.entries(RAMPS)) { if (!(k in K.MAT)) K.MAT[k] = r; if (K.LOOK2 && K.LOOK2.pal && !(k in K.LOOK2.pal)) K.LOOK2.pal[k] = r; if (SL.RAMPS && !(k in SL.RAMPS)) SL.RAMPS[k] = r; }
    return true;
  }
  const Kit = () => X.K() || I.kit;

  // ================================================================================================ DOORS
  // a door face-on in a back wall, as the W2 doorFace, with hooks: leaf(B, R, x0, y0, w, h, P, o) the closed leaf, beyondFn the
  // view through the open doorway (default: the next room / the yard), openFn(B, …) the leaf when open / ajar (default: its
  // edge by the hinges), extraTop (a transom bar, a barn door's track)
  function face(look, M, R, st, P, o) {
    const K = Kit(), w = P.w, h = P.h, x0 = 5 + (o.padX || 0), y0 = 6 + (o.padY || 0), W = w + 10 + 2 * (o.padX || 0), H = h + 6 + (o.padY || 0), B = K.buf(look, W, H), L = P.hinge !== "right";
    const s = st === "night" ? "night" : "day", open = st === "open" || st === "ajar" || st === "half";
    B.mark();
    if (open || o.alwaysBeyond) (o.beyond || ((B2) => beyond(B2, M, x0, y0, w, h, o.outside, s)))(B, x0, y0, w, h, s);
    if (open && o.open) o.open(B, R, x0, y0, w, h, P, st, L);
    else if (open) {
      if (st === "open") { B.rect(L ? x0 : x0 + w - 4, y0, L ? x0 + 4 : x0 + w, y0 + h, (x, y, XX, Y, u) => B.tone(R.wood, u < 0.5 === L ? 0.62 : 0.32, XX, Y)); B.rect(L ? x0 + 4 : x0 + w - 5, y0 + 1, L ? x0 + 5 : x0 + w - 4, y0 + h, B.T(M.dark, 0.05)); }
      else { const lw = w * 0.5; B.poly(L ? [[x0, y0], [x0 + lw, y0 + 2], [x0 + lw, y0 + h - 1], [x0, y0 + h]] : [[x0 + w, y0], [x0 + w - lw, y0 + 2], [x0 + w - lw, y0 + h - 1], [x0 + w, y0 + h]], (x, y, XX, Y) => { const u = L ? (x - x0) / lw : (x0 + w - x) / lw; return B.tone(R.wood, 0.32 + (md(u * 4, 1) < 0.15 ? -0.18 : 0), XX, Y); }); B.rect(L ? x0 + lw - 1 : x0 + w - lw, y0 + 2, L ? x0 + lw : x0 + w - lw + 1, y0 + h - 1, B.T(R.wood, 0.8)); }
    } else o.leaf(B, R, x0, y0, w, h, P, { s, st });
    if (o.casing !== false) {
      post2(B, R.trim, x0 - 4, y0 - 4, x0, y0 + h); post2(B, R.trim, x0 + w, y0 - 4, x0 + w + 4, y0 + h);
      B.board(x0 - 5, y0 - 6, x0 + w + 5, y0, R.trim, { a: 0.58, seed: 17, knots: false }); B.rect(x0 - 5, y0 - 6, x0 + w + 5, y0 - 5, B.T(R.trim, 0.86));
    }
    if (o.after) o.after(B, R, x0, y0, w, h, P, st, s);
    B.out();
    return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), opening: { w, h } };
  }
  // from above in a side wall (E: the room to the east of the wall; W: to the west): the threshold and the jambs (as the W2
  // doorSide), and what the door does there: lean (a leaf swung square into the room, face-on), slide (a pocket / barn door
  // drawn along the wall line, `frac` of it across the opening)
  function side(look, M, R, st, P, rot, o) {
    const K = Kit(), w = P.w, E = rot !== "W", swing = o.swing && st !== "closed", Wd = 8 + w, H = Wd + (swing ? P.h + 4 : 4), cx = E ? 3 : Wd - 3, B = K.buf(look, Wd, H), yb = H, y0 = yb - w - 8;
    B.mark();
    B.board(cx - 3, y0 + 4, cx + 3, yb - 4, M.floorG, { vert: true, a: 0.45, seed: 2, bevel: false });
    for (const y of [y0, yb - 4]) B.rect(cx - 3, y, cx + 3, y + 4, (x, yy, XX, Y, u, v) => B.tone(o.stone ? R.stone || R.trim : R.trim, v < 0.4 ? 0.86 : 0.56, XX, Y));
    const frac = o.frac ? o.frac(st) : st === "closed" ? 1 : 0;
    if (frac > 0) { const ya = o.fromEnd ? yb - 4 - (w) * frac : y0 + 4; B.rect(cx - 1, ya, cx + 1, ya + w * frac, (x, y, XX, Y, u) => B.tone(R.wood, u < 0.5 ? 0.84 : 0.44, XX, Y)); }
    B.out();
    if (swing) {
      B.mark();
      const leaves = o.pair ? [[0, w / 2], [w / 2, w / 2]] : [[0, w]];
      for (const [off, lw0] of leaves) {
        const lw = st === "ajar" ? lw0 * 0.6 : lw0, lx = E ? cx + 1 : cx - 1 - lw, ly = y0 + 4 + off - P.h * 0 - P.h;
        const sub = K.buf(look, lw0, P.h); o.swing(sub, R, 0, 0, lw0, P.h, P, { s: "day" });
        for (let Y = 0; Y < sub.H; Y++) for (let XX = 0; XX < B.P(lx + lw) - B.P(lx); XX++) { const sx = floor(XX * sub.W / max(1, B.P(lx + lw) - B.P(lx))), v = sub.px[Y * sub.W + sx]; if (v) B.put(B.P(lx) + XX, B.P(ly) + Y, v); }
      }
      B.out();
    }
    return { c: B.canvas(), ax: B.P(cx), ay: B.P(yb), opening: { w, h: P.h } };
  }
  // panels: a raised panel (lit top / left bevel, shaded bottom / right)
  function panel(B, R, px, py, pw, ph) {
    B.rect(px, py, px + pw, py + ph, (x, y, XX, Y, u, v) => { const e = min(u * pw, v * ph, (1 - u) * pw, (1 - v) * ph); if (e < 0.9) return B.tone(R.wood, u * pw < 1 || v * ph < 1 ? 0.14 : 0.84, XX, Y); if (e < 2.2) { const lit = (u * pw < 2.2 && u * pw <= v * ph) || (v * ph < 2.2 && v * ph < u * pw); return B.tone(R.wood, lit ? 0.8 : 0.3, XX, Y); } return B.tone(R.wood, 0.58, XX, Y); });
  }
  const stiles = (B, R, x0, y0, w, h) => B.rect(x0, y0, x0 + w, y0 + h, (x, y, XX, Y, u) => B.tone(R.wood, u < 0.05 ? 0.82 : 0.56 + (B.three && sin(y * 0.3 + x * 0.1) > 0.94 ? -0.26 : 0), XX, Y));
  // the new leaves
  Object.assign(LEAF, {
    // the closet door: three wide boards and two battens, a wooden turn-button to keep it shut, small butt hinges
    closet: (B, R, x0, y0, w, h, P) => {
      const nb = 3;
      for (let i = 0; i < nb; i++) B.board(x0 + i * w / nb, y0, x0 + (i + 1) * w / nb, y0 + h, R.wood, { vert: true, a: 0.56, seed: i * 7 + 2 });
      for (const r of [y0 + round(h * 0.12), y0 + round(h * 0.82)]) B.board(x0 + 1, r, x0 + w - 1, r + 3, R.wood, { a: 0.66, seed: r });
      const L = P.hinge !== "right", bx = L ? x0 + w + 0.4 : x0 - 0.4, by = y0 + h * 0.5;
      B.rect(bx - 1, by - 3, bx + 1, by + 3, (x, y, XX, Y, u, v) => B.tone(R.trim, v < 0.25 ? 0.84 : 0.5, XX, Y)); B.set(bx, by, R.metal[1]);   // the turn-button on the casing
      B.ell(L ? x0 + w - 3.5 : x0 + 3.5, by + 2, 1.1, 1.1, B.sh(R.wood, 0.5, 0.4));   // a little wooden knob
      for (const yy of [y0 + 6, y0 + h - 9]) B.rect(L ? x0 : x0 + w - 1.5, yy, L ? x0 + 1.5 : x0 + w, yy + 3, B.T(R.metal, 0.5));
    },
    // the six-panel door: two small panels on top, two tall in the middle, two at the bottom
    six: (B, R, x0, y0, w, h, P) => {
      stiles(B, R, x0, y0, w, h);
      const st = 3.2, pw = (w - st * 3) / 2, ph = [h * 0.16, h * 0.38, h * 0.22], gap = (h - ph[0] - ph[1] - ph[2] - st * 2) / 2;
      let py = y0 + st; for (let r = 0; r < 3; r++) { for (let i = 0; i < 2; i++) panel(B, R, x0 + st + i * (pw + st), py, pw, ph[r]); py += ph[r] + gap; }
      const L = P.hinge !== "right"; knob(B, R, L ? x0 + w - 3.5 : x0 + 3.5, y0 + h * 0.52);
      for (const yy of [y0 + 5, y0 + h - 8]) B.rect(L ? x0 : x0 + w - 1.5, yy, L ? x0 + 1.5 : x0 + w, yy + 3, B.T(R.metal, 0.5));
    },
    // the half-glass back door: four lights over a lock rail, one raised panel below
    halfglass: (B, R, x0, y0, w, h, P, o) => {
      const M = B.M, gx = x0 + 4, gy = y0 + 4, gw = w - 8, gh = h * 0.42;
      stiles(B, R, x0, y0, w, h);
      glass(B, M, o.s === "night" ? "night" : "day", gx, gy, gw, gh, {});
      muntins(B, R.wood, gx, gy, gw, gh, 2, 2);
      B.rect(gx - 1, gy - 1, gx + gw + 1, gy, B.T(R.wood, 0.2)); B.rect(gx - 1, gy + gh, gx + gw + 1, gy + gh + 1, B.T(R.wood, 0.86));
      panel(B, R, x0 + 4, gy + gh + 5, w - 8, h - gh - 13);
      const L = P.hinge !== "right", kx = L ? x0 + w - 3.5 : x0 + 3.5; knob(B, R, kx, y0 + h * 0.56); B.rect(kx - 1, y0 + h * 0.56 + 4, kx + 1, y0 + h * 0.56 + 7, B.T(R.metal, 0.6));
    },
    // French doors: a pair of glazed leaves (lights 2 × 5 each), meeting in the middle, a brass knob on each
    french: (B, R, x0, y0, w, h, P, o) => {
      const M = B.M, lw = w / 2;
      for (let i = 0; i < 2; i++) {
        const lx = x0 + i * lw, gx = lx + 3, gy = y0 + 3, gw = lw - 6, gh = h - 13;
        stiles(B, R, lx, y0, lw, h);
        glass(B, M, o.s === "night" ? "night" : "day", gx, gy, gw, gh, { seed: i * 3 });
        muntins(B, R.wood, gx, gy, gw, gh, 2, 5);
        B.rect(gx - 1, gy - 1, gx + gw + 1, gy, B.T(R.wood, 0.2)); B.rect(gx - 1, gy + gh, gx + gw + 1, gy + gh + 1, B.T(R.wood, 0.86));
        knob(B, R, i ? lx + 2.5 : lx + lw - 2.5, y0 + h * 0.52);
      }
      B.rect(x0 + lw - 0.5, y0, x0 + lw + 0.5, y0 + h, B.T(R.wood, 0.14));   // the meeting stiles' seam
    },
    // the sliding barn door: vertical boards, a Z of battens, an iron pull
    barn: (B, R, x0, y0, w, h, P) => {
      const nb = max(4, round(w / 6));
      for (let i = 0; i < nb; i++) B.board(x0 + i * w / nb, y0, x0 + (i + 1) * w / nb, y0 + h, R.wood, { vert: true, a: 0.55, seed: i * 3 + 11 });
      const r1 = y0 + 3, r2 = y0 + h - 7;
      for (const r of [r1, r2]) B.board(x0, r, x0 + w, r + 4, R.wood, { a: 0.66, seed: r });
      for (let i = 0; i <= 30; i++) { const t = i / 30, x = x0 + 2 + (w - 7) * t, y = r2 - 1 - (r2 - r1 - 5) * t; B.rect(x, y - 1, x + 3, y + 2, B.T(R.wood, i % 7 === 0 ? 0.86 : 0.64)); B.set(x + 1, y + 2, R.wood[2]); }
      B.rect(x0 + w - 6, y0 + h * 0.48, x0 + w - 4.5, y0 + h * 0.62, (x, y, XX, Y, u) => B.tone(R.metal, u < 0.5 ? 0.7 : 0.3, XX, Y));   // the pull
    },
  });
  // the closet beyond its door: a shelf with a folded quilt and a hat box, two coats on pegs, a pair of boots, in shadow
  function closetInside(B, M, R, x0, y0, w, h) {
    const sh = R.shade || RAMPS.closetShade;
    B.rect(x0, y0, x0 + w, y0 + h, (x, y, XX, Y, u, v) => (v > 0.9 ? B.tone(M.floorG, 0.2, XX, Y) : B.tone(sh, 0.3 + v * 0.25, XX, Y)));
    const sy = y0 + h * 0.2;
    B.rect(x0, sy, x0 + w, sy + 1.5, (x, y, XX, Y, u, v) => B.tone(R.trim, v < 0.5 ? 0.7 : 0.3, XX, Y));                         // the shelf
    B.rect(x0 + 2, sy - 4, x0 + w * 0.55, sy, (x, y, XX, Y, u, v) => B.tone(M.quiltRed || R.trim, md(floor(x / 2) + floor(y / 1.5), 2) ? 0.6 : 0.45, XX, Y));   // a folded quilt
    B.rect(x0 + w * 0.62, sy - 5, x0 + w - 2, sy, (x, y, XX, Y, u) => B.tone(M.rose || R.wood, u < 0.3 ? 0.7 : 0.45, XX, Y));          // a hat box
    B.rect(x0 + 1, sy + 4, x0 + w - 1, sy + 5, B.T(R.trim, 0.5));                                                                 // the peg rail
    for (const [cx, Rc] of [[x0 + w * 0.3, M.navy || R.wood], [x0 + w * 0.7, M.brown || R.wood]]) B.poly([[cx - 2, sy + 5], [cx + 2, sy + 5], [cx + 4, y0 + h * 0.72], [cx - 4, y0 + h * 0.72]], (x, y, XX, Y) => B.tone(Rc, x < cx ? 0.5 : 0.32, XX, Y));
    for (const bx of [x0 + w * 0.32, x0 + w * 0.56]) B.rect(bx, y0 + h - 5, bx + 3, y0 + h - 1, (x, y, XX, Y, u, v) => B.tone(M.brown || R.wood, v < 0.3 ? 0.6 : 0.3, XX, Y));
  }
  const DOORS2 = [
    // name, label, leaf, states, w0, regions, extra
    ["door_closet", "Closet door (board-and-batten)", "closet", ["closed", "ajar", "open"], 20, { trim: "trimWood" }, { closet: true, palettes: { "milk white": { wood: "#ece2cc" } } }],
    ["door_six_panel", "Six-panel door", "six", ["closed", "ajar", "open"], 26, { wood: "doorPaint" }, {}],
    ["door_half_glass", "Half-glass back door", "halfglass", ["closed", "night", "ajar", "open"], 26, { metal: "rodBrass" }, { outside: true }],
    ["door_french", "French doors (a glazed pair)", "french", ["closed", "night", "ajar", "open"], 40, { wood: "frameWhite", metal: "rodBrass" }, { outside: true, pair: true, wmin: 32, wmax: 56 }],
  ];
  for (const [name, label, type, states, w0, reg, ex] of DOORS2) {
    const params = DOOR_PARAMS(w0); if (ex.wmin) Object.assign(params.w, { min: ex.wmin, max: ex.wmax }); if (ex.pair) delete params.hinge;
    piece(name, { label, cat: "Structure/Doors", group: "Doors", mount: "wall", kind: "door", rots: ["S", "E", "W"], states, regions: Object.assign({}, DOOR_REG, reg), palettes: Object.assign({}, DOOR_PAL, ex.palettes || {}), params, z: 0, against: "wall",
      opening: { w: w0, h: 55 }, interact: { label: ex.pair ? "Open the doors" : "Open the door", states: ["closed", "open"], lock: true }, tags: ["door", type].concat(ex.closet ? ["closet", "cupboard"] : []),
      paint(ctx) {
        const { look, M, R, st, P, rot } = ctx;
        if (rot === "E" || rot === "W") return side(look, M, R, st === "night" ? "closed" : st, P, rot, { swing: LEAF[type], pair: ex.pair });
        if (ex.pair && (st === "open" || st === "ajar")) return face(look, M, R, st, P, { leaf: LEAF[type], outside: ex.outside, open: (B, R2, x0, y0, w, h) => {
          // both leaves swung in: their edges by the jambs (open) or turned half-way, foreshortened (ajar)
          for (const sgn of [-1, 1]) { const lw = st === "ajar" ? w * 0.26 : 3.5, xa = sgn < 0 ? x0 : x0 + w - lw; B.poly(sgn < 0 ? [[xa, y0], [xa + lw, y0 + 2], [xa + lw, y0 + h - 1], [xa, y0 + h]] : [[xa + lw, y0], [xa, y0 + 2], [xa, y0 + h - 1], [xa + lw, y0 + h]], (x, y, XX, Y) => B.tone(R2.wood, st === "ajar" ? (md(y, 6) < 1 ? 0.62 : 0.36) : 0.5, XX, Y)); }
        } });
        return face(look, M, R, st, P, { leaf: LEAF[type], outside: ex.outside, beyond: ex.closet ? (B, x0, y0, w, h) => closetInside(B, M, R, x0, y0, w, h) : null });
      } });
  }
  // the pocket door (town): a four-panel leaf that slides into the wall: closed / half / open (only its edge and pull show)
  piece("door_pocket", { label: "Pocket door (slides into the wall)", cat: "Structure/Doors", group: "Doors", mount: "wall", kind: "door", rots: ["S", "E", "W"], states: ["closed", "half", "open"],
    regions: Object.assign({}, DOOR_REG, { wood: "railWalnut", metal: "rodBrass" }), palettes: DOOR_PAL, params: Object.assign(DOOR_PARAMS(32), { hinge: { def: "left", of: ["left", "right"] } }), z: 0, against: "wall",
    opening: { w: 32, h: 55 }, interact: { label: "Slide the door", states: ["closed", "open"], lock: false }, tags: ["door", "pocket door", "sliding", "town", "parlour"],
    paint(ctx) {
      const { look, M, R, st, P, rot } = ctx;
      if (rot === "E" || rot === "W") return side(look, M, R, st, P, rot, { frac: (s) => (s === "closed" ? 1 : s === "half" ? 0.5 : 0), fromEnd: P.hinge === "right" });
      return face(look, M, R, st, P, { leaf: LEAF.panel, outside: false, open: (B, R2, x0, y0, w, h, P2, s2, L) => {
        // slid into the wall toward the "hinge" side (the pocket): half shows its leading half and its recessed pull; open, only its edge
        const into = L ? -1 : 1, shown = s2 === "half" ? w * 0.5 : 2, lx = into < 0 ? x0 : x0 + w - shown;
        const sub = Kit().buf(B.look, w, h); LEAF.panel(sub, R2, 0, 0, w, h, Object.assign({}, P2, { hinge: L ? "right" : "left" }));
        const off = into < 0 ? w - shown : 0;
        const o0 = B.P(off) - B.P(0); for (let Y = 0; Y < sub.H; Y++) for (let XX = 0; XX < B.P(lx + shown) - B.P(lx); XX++) { const sx = XX + o0; if (sx < 0 || sx >= sub.W) continue; const v = sub.px[Y * sub.W + sx]; if (v) B.put(B.P(lx) + XX, B.P(y0) + Y - 1, v); }
        const ex = into < 0 ? lx + shown : lx; B.rect(ex - 0.5, y0, ex + 0.5, y0 + h, B.T(R2.wood, into < 0 ? 0.3 : 0.84));
        B.rect(into < 0 ? lx + shown - 2.5 : lx + 1.5, y0 + h * 0.5, into < 0 ? lx + shown - 1.5 : lx + 2.5, y0 + h * 0.5 + 3, B.T(R2.metal, 0.6));   // the flush pull
      } });
    } });
  // the sliding barn door (outside, a shed or a barn): hung from a track over the opening on rollers; open: slid aside
  piece("door_barn", { label: "Sliding barn door (outside)", cat: "Structure/Doors", group: "Doors", mount: "wall", kind: "door", rots: ["S", "E", "W"], states: ["closed", "open"], outside: true,
    regions: { wood: "barnRed", trim: "trimWood", metal: "railIron" }, palettes: { "barn red": { wood: "#a24e40" }, weathered: { wood: "#968e86" }, "scrubbed pine": { wood: "#c49058" }, green: { wood: "#6e925e" } },
    params: { w: { def: 40, min: 28, max: 72, step: 1 }, h: { def: 58, min: 44, max: 72, step: 1 }, hinge: { def: "left", of: ["left", "right"] } }, z: 0, against: "wall",
    opening: { w: 40, h: 58 }, interact: { label: "Slide the barn door", states: ["closed", "open"], lock: true }, tags: ["door", "barn", "sliding", "outside", "shed", "track"],
    paint(ctx) {
      const { look, M, R, st, P, rot } = ctx;
      if (rot === "E" || rot === "W") return side(look, M, R, st, P, rot, { frac: (s) => (s === "closed" ? 1 : 0) });
      const L = P.hinge !== "right";
      return face(look, M, R, st, P, { padX: P.w * 0.5 + 4, padY: 4, casing: true, leaf: LEAF.barn, outside: false, beyond: (B, x0, y0, w, h) => beyond(B, M, x0, y0, w, h, false, "day"),
        open: (B, R2, x0, y0, w, h) => { const sub = Kit().buf(B.look, w, h); LEAF.barn(sub, R2, 0, 0, w, h, P); const lx = L ? x0 - w * 0.5 - 3 : x0 + w * 0.5 + 3; for (let Y = 0; Y < sub.H; Y++) for (let XX = 0; XX < sub.W; XX++) { const v = sub.px[Y * sub.W + XX]; if (v) B.put(B.P(lx) + XX, B.P(y0) + Y - 1, v); } },
        after: (B, R2, x0, y0, w) => {   // the track over it and the two roller hangers
          B.rect(x0 - w * 0.5 - 6, y0 - 9, x0 + w + w * 0.5 + 6, y0 - 7, (x, y, XX, Y, u, v) => B.tone(R2.metal, v < 0.5 ? 0.7 : 0.3, XX, Y));
          const lx = st === "open" ? (L ? x0 - w * 0.5 - 3 : x0 + w * 0.5 + 3) : x0;
          for (const hx of [lx + 4, lx + w - 4]) { B.ell(hx, y0 - 8, 1.6, 1.6, B.sh(R2.metal, 0.55, 0.4)); B.rect(hx - 0.5, y0 - 7, hx + 0.5, y0 + 1, B.T(R2.metal, 0.4)); }
        } });
    } });

  // ================================================================================================ WINDOWS
  // like the W2 windows: the casing (trim) and stool, the sash frame and muntins, the outside through the glass (`glass` in the
  // record: the house painter lays the live view there), states day / night / rain (+ open where it opens)
  const winOut = (B, W, H, gx, gy, gw, gh, extra) => Object.assign({ c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), glass: { x: B.P(gx), y: B.P(gy), w: B.P(gx + gw) - B.P(gx), h: B.P(gy + gh) - B.P(gy) }, fit: { w: W, h: H } }, extra || {});
  // the transom: a wide short light over a door (hinged at its bottom: open, it tips in toward the room)
  piece("win_transom", { label: "Transom (over a door)", cat: "Structure/Windows", group: "Windows", mount: "wall", kind: "window", rots: ["S"], states: ["day", "night", "rain", "open"], regions: WIN_REG, palettes: WIN_PAL,
    params: { w: { def: 24, min: 16, max: 56, step: 1 }, h: { def: 8, min: 5, max: 14, step: 1 }, lights: { def: 3, of: [1, 2, 3, 4, 5] } }, z: 56, against: "wall", fit: { w: 34, h: 15 }, interact: { label: "Open the transom", states: ["day", "open"] }, tags: ["window", "transom", "over the door"],
    paint(ctx) {
      const { look, M, R, st, P } = ctx, K = Kit(), gw = P.w, gh = P.h, W = gw + 10, H = gh + 8, gx = 5, gy = 3, open = st === "open", s = open ? "day" : st, B = K.buf(look, W, H);
      B.mark();
      B.board(0, 0, W, gy, R.trim, { a: 0.6, seed: 3, knots: false }); B.rect(0, 0, W, 1, B.T(R.trim, 0.86));
      post2(B, R.trim, 1, gy, gx - 1, gy + gh + 2); post2(B, R.trim, W - gx + 1, gy, W - 1, gy + gh + 2);
      B.board(0, gy + gh + 2, W, H, R.trim, { a: 0.5, seed: 5, knots: false });   // the door head below it
      B.rect(gx - 1, gy - 1, gx + gw + 1, gy + gh + 1, (x, y, XX, Y, u, v) => B.tone(R.wood, u < 0.06 || v < 0.1 ? 0.8 : 0.48, XX, Y));
      glass(B, M, s, gx, gy, gw, gh, { bare: open ? (x, y) => y < gy + gh * 0.45 : null });
      if (open) { const ty = gy + gh * 0.45; B.rect(gx, ty, gx + gw, gy + gh, (x, y, XX, Y, u, v) => B.tone(R.wood, 0.62 - v * 0.2, XX, Y)); muntins(B, R.wood, gx, ty, gw, gy + gh - ty, P.lights, 1); B.line(gx + 1, gy, gx + 1, ty, R.metal[1]); B.line(gx + gw - 1, gy, gx + gw - 1, ty, R.metal[1]); }
      else muntins(B, R.wood, gx, gy, gw, gh, P.lights, 1);
      B.out();
      return winOut(B, W, H, gx, gy, gw, gh, { fit: { w: W, h: H } });
    } });
  // a sidelight: the tall narrow lights beside a front door (one column of four panes, a panel under them)
  piece("win_sidelight", { label: "Sidelight (by the front door)", cat: "Structure/Windows", group: "Windows", mount: "wall", kind: "window", rots: ["S"], states: ["day", "night", "rain"], regions: WIN_REG_NOLOCK, palettes: WIN_PAL,
    params: { w: { def: 8, min: 5, max: 14, step: 1 }, h: { def: 34, min: 20, max: 48, step: 1 } }, z: 12, against: "wall", fit: { w: 18, h: 56 }, tags: ["window", "sidelight", "front door", "narrow"],
    paint(ctx) {
      const { look, M, R, st, P } = ctx, K = Kit(), gw = P.w, gh = P.h, cw = 3, W = gw + 2 * (cw + 2), H = gh + 12 + 12, gx = cw + 2, gy = cw + 1, B = K.buf(look, W, H);
      B.mark();
      post2(B, R.trim, 0, 0, cw, H); post2(B, R.trim, W - cw, 0, W, H); B.board(0, 0, W, cw, R.trim, { a: 0.6, seed: 2, knots: false });
      B.rect(cw, cw, W - cw, H, (x, y, XX, Y, u, v) => B.tone(R.wood, u < 0.08 ? 0.8 : 0.5, XX, Y));
      glass(B, M, st, gx, gy, gw, gh, { seed: 5 });
      muntins(B, R.wood, gx, gy, gw, gh, 1, 4);
      panel(B, R, gx - 0.5, gy + gh + 3, gw + 1, H - gy - gh - 6);
      B.out();
      return winOut(B, W, H, gx, gy, gw, gh);
    } });
  // the arched-top sash (a 4-over-4 under a half-round head with its fan of muntins)
  piece("win_arched", { label: "Arched-top window", cat: "Structure/Windows", group: "Windows", mount: "wall", kind: "window", rots: ["S"], states: ["day", "night", "rain", "open"], regions: WIN_REG_NOLOCK, palettes: WIN_PAL,
    params: { w: { def: 22, min: 12, max: 48, step: 1 }, h: { def: 36, min: 20, max: 60, step: 1 } }, z: 16, against: "wall", fit: { w: 36, h: 56 }, interact: { label: "Open the window", states: ["day", "open"] }, tags: ["window", "arched", "round top", "sash"],
    paint(ctx) {
      const { look, M, R, st, P } = ctx, K = Kit(), gw = P.w, gh = P.h, r = gw / 2, b = winBox("sash", { w: gw, h: gh }), W = b.W, H = b.H + 0, gx = b.gx, gy = b.gy, open = st === "open", s = open ? "day" : st, B = K.buf(look, W, H);
      const cx = gx + r, ay = gy + r;   // the arch's centre
      B.mark();
      // the casing up and round the arch; the stool
      B.rect(2, ay, 5, H - 3, (x, y, XX, Y, u) => B.tone(R.trim, u < 0.35 ? 0.8 : 0.4, XX, Y)); B.rect(W - 5, ay, W - 2, H - 3, (x, y, XX, Y, u) => B.tone(R.trim, u < 0.35 ? 0.8 : 0.3, XX, Y));
      B.ell(cx, ay, r + 4.5, r + 4.5, (x, y, XX, Y, u, v) => (y > ay ? null : B.tone(R.trim, 0.56 - u * 0.2 - v * 0.2, XX, Y)));
      B.board(0, H - 3, W, H - 2, R.trim, { a: 0.84, seed: 5, bevel: false, knots: false }); B.board(0, H - 2, W, H, R.trim, { a: 0.44, seed: 7, knots: false });
      B.ell(cx, ay, r + 2, r + 2, (x, y, XX, Y, u, v) => (y > ay ? null : B.tone(R.wood, 0.5 + u * 0.15 + v * 0.2, XX, Y)));
      B.rect(gx - 2, ay, gx + gw + 2, H - 3, (x, y, XX, Y, u) => B.tone(R.wood, u < 0.06 ? 0.8 : 0.48, XX, Y));
      glass(B, M, s, gx, gy, gw, gh, { clip: (x, y) => y >= ay || hypot(x - cx, y - ay) <= r - 0.2, bare: open ? (x, y) => y > ay + (gh - r) / 2 + 1 : null });
      // the fan in the head, the sashes below it
      for (const a of [PI * 0.25, PI * 0.5, PI * 0.75]) B.line(cx, ay, cx - cos(a) * (r - 0.5), ay - sin(a) * (r - 0.5), R.wood[1]);
      B.rect(gx - 1, ay - 0.5, gx + gw + 1, ay + 1, B.T(R.wood, 0.8));
      const lh = (gy + gh - ay) / 2;
      muntins(B, R.wood, gx, ay, gw, lh, 2, 2); if (!open) muntins(B, R.wood, gx, ay + lh, gw, lh, 2, 2); else rail(B, R.wood, gx - 1, ay + lh * 2 - 2, gx + gw + 1, ay + lh * 2);
      rail(B, R.wood, gx - 1, ay + lh - 1, gx + gw + 1, ay + lh + 1);
      B.out();
      return winOut(B, W, H, gx, gy, gw, gh, { sill: { z: 3, w: W } });
    } });
  // the stained-glass window (the landing's: CATALOGUE B.3 "painted / stained glass"): leaded panes in reds, golds, blues and
  // greens round a star; square or arched; by day it glows, by night it's dark jewel tones. Its glass is its own (no view)
  const STAIN = ["stainRed", "stainGold", "stainBlue", "stainGreen", "stainPurple"];
  piece("win_stained", { label: "Stained-glass window (leaded)", cat: "Structure/Windows", group: "Windows", mount: "wall", kind: "window", rots: ["S"], states: ["day", "night"],
    regions: Object.assign({}, WIN_REG, { glass: "stainBlue", glass2: "stainRed", glass3: "stainGold", glass4: "stainGreen", metal: "leadCame" }),
    palettes: Object.assign({}, WIN_PAL, { "church colours": { glass: "#4a66a8", glass2: "#a03a36", glass3: "#f4c650" }, "garden": { glass: "#74b45e", glass2: "#d4b0ec", glass3: "#ffe9a0" }, "amber": { glass: "#f4c650", glass2: "#c89430", glass3: "#ffe9a0" } }),
    params: { w: { def: 20, min: 10, max: 40, step: 1 }, h: { def: 30, min: 14, max: 56, step: 1 }, top: { def: "arched", of: ["arched", "square"] } }, z: 18, against: "wall", fit: { w: 34, h: 50 }, tags: ["window", "stained glass", "leaded", "landing", "church", "coloured glass"],
    paint(ctx) {
      const { look, R, st, P } = ctx, K = Kit(), gw = P.w, gh = P.h, cw = 3, W = gw + 2 * (cw + 2) + 4, H = gh + 2 * (cw + 2) + 3, gx = 2 + cw + 2, gy = cw + 2, B = K.buf(look, W, H), arched = P.top === "arched", r = gw / 2, cx = gx + r, ay = gy + (arched ? r : 0);
      const inside = (x, y) => (arched ? y >= ay || hypot(x - cx, y - ay) <= r - 0.2 : true);
      const lit = st === "day" ? 0.12 : -0.22;
      B.mark();
      casing(B, R, W, H, cw);
      if (arched) { B.ell(cx, ay, r + cw + 2, r + cw + 2, (x, y, XX, Y, u, v) => (y > ay ? null : B.tone(R.trim, 0.56 - u * 0.2 - v * 0.2, XX, Y))); }
      B.rect(gx - 2, ay, gx + gw + 2, gy + gh + 2, (x, y, XX, Y, u) => B.tone(R.wood, u < 0.06 ? 0.8 : 0.48, XX, Y));
      if (arched) B.ell(cx, ay, r + 2, r + 2, (x, y, XX, Y, u, v) => (y > ay ? null : B.tone(R.wood, 0.5 + u * 0.15 + v * 0.2, XX, Y)));
      // the panes: a border of small squares, a diamond lattice in the field, a star in the middle
      const sx = cx, sy = gy + gh * 0.5;
      B.rect(gx, gy, gx + gw, gy + gh, (x, y, XX, Y) => {
        if (!inside(x, y)) return null;
        const bu = min(x - gx, gx + gw - x, y - gy, gy + gh - y) < 2.6 || (arched && y < ay && hypot(x - cx, y - ay) > r - 2.8);
        let reg, a = 0.55 + lit;
        const du = x - sx, dv = y - sy, ang = atan2(dv, du), rad = hypot(du, dv), star = rad < min(gw, gh) * 0.3 * (0.62 + 0.38 * abs(cos(ang * 2.5)));
        if (bu) { reg = ((floor((x - gx) / 2.6) + floor((y - gy) / 2.6)) % 2) ? R.glass2 : R.glass3; }
        else if (star) { reg = R.glass3; a += rad < 1.4 ? 0.3 : 0; }
        else { const p = floor((du + dv) / 6.5) + 100, q = floor((du - dv) / 6.5) + 100; reg = (p + q) % 3 === 0 ? R.glass4 : (p + q) % 3 === 1 ? R.glass : R.glass2; a += ((p * 7 + q * 3) % 4) * 0.05 - 0.05; }
        // the lead cames between the pieces
        const cam = (bu && (md(x - gx, 2.6) < 0.5 || md(y - gy, 2.6) < 0.5)) || (!bu && !star && (md(du + dv, 6.5) < 0.6 || md(du - dv, 6.5) < 0.6)) || abs(rad - min(gw, gh) * 0.3 * (0.62 + 0.38 * abs(cos(ang * 2.5)))) < 0.5;
        if (cam) return B.tone(R.metal, 0.42, XX, Y);
        if (st === "day" && abs((x - gx) / gw - (y - gy) / gh * 0.7 - 0.25) < 0.03) a += 0.25;
        return B.tone(reg, a, XX, Y);
      });
      B.out();
      // (no `glass`: the stained glass is the picture itself, no view through it)
      return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), fit: { w: W, h: H }, sill: { z: 3, w: W } };
    } });
  // the bay window: three sashes round a window seat — the middle one face-on, the two sides angled back into the bay
  // (foreshortened, their panes narrowing), a deep seat with a cushion; the bay itself stands out beyond the wall
  piece("win_bay", { label: "Bay window (three sashes, a window seat)", cat: "Structure/Windows", group: "Windows", mount: "wall", kind: "window", rots: ["S"], states: ["day", "night", "rain"],
    regions: Object.assign({}, WIN_REG_NOLOCK, { fabric: "curtainRose" }), palettes: Object.assign({}, WIN_PAL, { "green cushion": { fabric: "#6e925e" }, "blue cushion": { fabric: "#687eac" } }),
    params: { w: { def: 26, min: 16, max: 40, step: 1 }, h: { def: 32, min: 20, max: 48, step: 1 }, seat: { def: "cushion", of: ["cushion", "bare", "none"] } }, z: 12, against: "wall", fit: { w: 64, h: 52 },
    surface: { z: 12 }, seat: { S: { x: 0, y: -6, z: 12 } }, tags: ["window", "bay window", "window seat", "parlour", "town"],
    paint(ctx) {
      const { look, M, R, st, P } = ctx, K = Kit(), gw = P.w, gh = P.h, sw = round(gw * 0.42), cw = 3, W = gw + 2 * sw + 2 * cw + 10, seatH = P.seat === "none" ? 0 : 6, H = gh + cw + 8 + seatH, B = K.buf(look, W, H);
      const mx = cw + 5 + sw, gy = cw + 3, ys = gy + gh + 2;
      B.mark();
      // the opening's casing and the wall's thickness round the bay
      post2(B, R.trim, 0, 0, cw, H - seatH); post2(B, R.trim, W - cw, 0, W, H - seatH); B.board(0, 0, W, cw, R.trim, { a: 0.6, seed: 4, knots: false }); B.rect(0, 0, W, 1, B.T(R.trim, 0.86));
      // the side sashes: trapezoids (their far edge nearer the middle and a little higher), narrower panes
      for (const sg of [-1, 1]) {
        const xa = sg < 0 ? cw + 1 : W - cw - 1, xb = sg < 0 ? mx - 1 : mx + gw + 1, top = (x) => gy + 2 - 2 * abs(x - xa) / abs(xb - xa), bot = (x) => ys - 1 - 1 * abs(x - xa) / abs(xb - xa);
        B.poly([[xa, gy - 1], [xb, gy + 1], [xb, ys + 1], [xa, ys]], (x, y, XX, Y) => B.tone(R.wood, 0.42, XX, Y));
        B.rect(min(xa, xb) + 1, gy + 1, max(xa, xb) - 1, ys - 1, (x, y, XX, Y, u, v) => {
          if (y < top(x) + 1 || y > bot(x) - 1) return null;
          const t = abs(x - xa) / abs(xb - xa), vv = (y - top(x)) / (bot(x) - top(x)), col = B.M.glassPane || ["#eaf6fa", "#c4e0ea", "#94bccc", "#6a90a2"];
          if (abs(vv - 0.5) < 0.04 || md(t * 2, 1) < 0.08) return B.tone(R.wood, 0.6, XX, Y);
          const c = X.view(B, M, st, x, y, sg < 0 ? t * 0.3 : 0.7 + t * 0.3, vv, XX, Y, false, 7 + sg);
          return c || B.tone(col, 0.6, XX, Y);
        });
      }
      // the middle sash, face-on
      B.rect(mx - 2, gy - 2, mx + gw + 2, ys + 1, (x, y, XX, Y, u, v) => B.tone(R.wood, u < 0.06 || v < 0.06 ? 0.8 : 0.48, XX, Y));
      glass(B, M, st, mx, gy, gw, gh, { seed: 2 });
      muntins(B, R.wood, mx, gy, gw, gh / 2, 2, 2); muntins(B, R.wood, mx, gy + gh / 2, gw, gh / 2, 2, 2); rail(B, R.wood, mx - 1, gy + gh / 2 - 1, mx + gw + 1, gy + gh / 2 + 1);
      // the window seat: its top (the stool run round the bay), its front boards, a cushion
      if (seatH) {
        B.board(cw, ys + 1, W - cw, ys + 3, R.trim, { a: 0.82, seed: 9, knots: false, bevel: false });
        for (let i = 0; i < 3; i++) B.board(cw + 1 + i * (W - 2 * cw - 2) / 3, ys + 3, cw + 1 + (i + 1) * (W - 2 * cw - 2) / 3, H, R.trim, { vert: false, a: 0.48, seed: 12 + i, knots: false });
        if (P.seat === "cushion") B.rect(cw + 3, ys - 1, W - cw - 3, ys + 2, (x, y, XX, Y, u, v) => B.tone(R.fabric, v < 0.35 ? 0.8 : md(floor(x / 3), 2) ? 0.55 : 0.5, XX, Y));
      } else { B.board(0, H - 3, W, H - 2, R.trim, { a: 0.84, seed: 5, bevel: false, knots: false }); B.board(0, H - 2, W, H, R.trim, { a: 0.44, seed: 7, knots: false }); }
      B.out();
      return winOut(B, W, H, mx, gy, gw, gh, { sill: { z: seatH ? seatH + 1 : 3, w: W } });
    } });

  // ================================================================================================ CASED OPENINGS
  // a doorway without a door (CATALOGUE B.3): the casing round it, the next room beyond (or, for the cellar arch, the dark);
  // S face-on, E / W from above (the jambs and the threshold). params w, h
  const OPENINGS = [
    ["op_cased_square", "Cased opening (square)", "square", 28, 56, { trim: "trimWood" }],
    ["op_cased_arch", "Cased opening (wood arch)", "arch", 30, 58, { trim: "trimWood" }],
    ["op_stone_arch", "Stone arch (the cellar's)", "stone", 26, 50, { trim: "archStone", stone: "archStone" }],
    ["op_wide", "Wide doorway (plinths and a header)", "wide", 44, 56, { trim: "trimWood" }],
  ];
  for (const [name, label, kind, w0, h0, reg] of OPENINGS) {
    piece(name, { label, cat: "Structure/Doors", group: "Cased openings", mount: "wall", kind: "opening", rots: ["S", "E", "W"], states: ["default"], regions: Object.assign({}, reg),   // (no door, no hardware: only the casing / the stones)
      palettes: kind === "stone" ? { grey: { trim: "#a09aa2" }, warm: { trim: "#b0a08c" }, "red brick": { trim: "#965444" } } : { "dark oak": { trim: "#6e4628" }, "white paint": { trim: "#ece2cc" }, "milk blue": { trim: "#7a948e" }, walnut: { trim: "#805436" } },
      params: { w: { def: w0, min: 16, max: 72, step: 1 }, h: { def: h0, min: 40, max: 72, step: 1 } }, z: 0, against: "wall", opening: { w: w0, h: h0 }, tags: ["opening", "doorway", "cased opening", kind],
      paint(ctx) {
        const { look, M, R, P, rot } = ctx;
        if (rot === "E" || rot === "W") return side(look, M, R, "open", P, rot, { stone: kind === "stone" });
        const K = Kit(), w = P.w, h = P.h, cw = kind === "wide" ? 5 : kind === "stone" ? 5 : 4, x0 = cw + 1, y0 = cw + 2 + (kind === "wide" ? 2 : 0), W = w + 2 * x0, H = h + y0, B = K.buf(look, W, H);
        const archR = kind === "arch" || kind === "stone" ? w / 2 : 0, ay = y0 + archR;
        const inOpen = (x, y) => x >= x0 && x <= x0 + w && y >= y0 && (archR === 0 || y >= ay || hypot(x - x0 - w / 2, y - ay) <= archR);
        B.mark();
        // the room beyond (or the cellar's dark), clipped to the opening
        const sub = K.buf(look, w, h); beyond(sub, M, 0, 0, w, h, false, "day");
        for (let Y = 0; Y < sub.H; Y++) for (let XX = 0; XX < sub.W; XX++) { const v = sub.px[Y * sub.W + XX], x = x0 + (XX + 0.5) / B.k, y = y0 + (Y + 0.5) / B.k; if (v && inOpen(x, y)) B.put(B.P(x0) + XX, B.P(y0) + Y - 1, kind === "stone" ? v : v); }
        if (kind === "stone") B.rect(x0, y0, x0 + w, y0 + h, (x, y, XX, Y, u, v) => (inOpen(x, y) ? B.tone(M.dark, 0.08 + v * 0.18, XX, Y) : null));
        // the casing / the stones
        if (kind === "stone") {
          const st = (x, y, XX, Y) => { const k = floor((y - (hypot(x - x0 - w / 2, y - ay) > 0 ? 0 : 0)) / 5), off = (k % 2) * 3; const mort = md(y, 5) < 0.8 || md(x + off, 6) < 0.8; return mort ? B.tone(M.mortar || R.trim, 0.4, XX, Y) : B.tone(R.trim, 0.56 + (hash(floor((x + off) / 6), k) - 0.5) * 0.3, XX, Y); };
          B.rect(0, 0, W, H, (x, y, XX, Y) => (inOpen(x, y) ? null : y >= ay || hypot(x - x0 - w / 2, y - ay) <= archR + cw ? st(x, y, XX, Y) : null));
          for (let i = 0; i <= 8; i++) { const a = PI + (i / 8) * PI, r0 = archR, r1 = archR + cw; B.line(x0 + w / 2 + cos(a) * r0, ay + sin(a) * r0, x0 + w / 2 + cos(a) * r1, ay + sin(a) * r1, (M.mortar || R.trim)[2]); }   // the voussoirs' joints
          B.rect(x0 + w / 2 - 1.5, ay - archR - cw, x0 + w / 2 + 1.5, ay - archR + 0.5, B.T(R.trim, 0.78));   // the keystone
        } else if (archR) {
          post2(B, R.trim, 1, ay, x0, H); post2(B, R.trim, x0 + w, ay, W - 1, H);
          B.ell(x0 + w / 2, ay, archR + cw, archR + cw, (x, y, XX, Y, u, v) => (y > ay || hypot(x - x0 - w / 2, y - ay) <= archR ? null : B.tone(R.trim, 0.6 - u * 0.15 - v * 0.2, XX, Y)));
          B.ell(x0 + w / 2, ay, archR + 0.8, archR + 0.8, (x, y, XX, Y, u, v) => (y > ay || hypot(x - x0 - w / 2, y - ay) <= archR ? null : B.tone(R.trim, 0.3, XX, Y)));
        } else {
          post2(B, R.trim, 1, y0 - 1, x0, H); post2(B, R.trim, x0 + w, y0 - 1, W - 1, H);
          B.board(0, 0, W, y0, R.trim, { a: 0.6, seed: 21, knots: false }); B.rect(0, 0, W, 1, B.T(R.trim, 0.86)); B.rect(0, y0 - 1, W, y0, B.T(R.trim, 0.3));
          if (kind === "wide") { for (const xa of [1, x0 + w]) B.rect(xa, H - 7, xa + cw, H, (x, y, XX, Y, u, v) => B.tone(R.trim, u < 0.2 || v < 0.15 ? 0.84 : u > 0.8 ? 0.3 : 0.62, XX, Y)); B.rect(0, 1, W, 3, (x, y, XX, Y, u, v) => B.tone(R.trim, md(floor(x / 2), 2) ? 0.78 : 0.5, XX, Y)); }
        }
        B.out();
        return { c: B.canvas(), ax: B.P(W / 2), ay: B.P(H), opening: { w, h } };
      } });
  }

  // ================================================================================================ THE WELCOME DOORMAT
  // a coir mat with WELCOME woven in, a border band; new / worn (the middle trodden pale, the letters fading); any of the 8 yaws
  piece("rug_doormat_welcome", { label: "Doormat (coir, WELCOME)", cat: "Rugs", group: "Rugs", mount: "flat", rots: P8.slice(), states: ["new", "worn"], regions: { field: "coirMat", pattern: "matInk", border: "matBorder" },
    palettes: { natural: { field: "#c9a064", pattern: "#583822" }, "red letters": { pattern: "#a24e40", border: "#a24e40" }, "green letters": { pattern: "#4e8a44", border: "#4e8a44" }, "dark coir": { field: "#9c7844" } },
    params: { w: { def: 34, min: 30, max: 48, step: 1 }, d: { def: 15, min: 12, max: 24, step: 1 } }, against: "free", solid: false, layer: "floor-decal", rugType: "doormat", tags: ["doormat", "welcome", "coir", "mat", "front door", "porch"],
    paint(ctx) {
      const { look, R, st, P, rot } = ctx, w = P.w, d = P.d, worn = st === "worn", ink = V.FurnHome && V.FurnHome.textInk;
      return X.flat(look, w, d, rot, (u, v, XX, Y, q, B) => {
        const e = min(u + w / 2, w / 2 - u, v + d, -v); if (e < 0) return null;
        if (e < 1.6) return B.tone(R.border, e < 0.6 ? 0.3 : 0.5, XX, Y);
        const tu = u + 13.5, tv = v + d / 2 + 2.5;   // (the word, 27 px wide, in the middle)
        if (B.three && ink && ink("WELCOME", tu, tv)) return B.tone(R.pattern, worn && hash(floor(tu), floor(tv)) > 0.6 ? 0.62 : 0.4, XX, Y);
        // (2D, ×0.6: the 3 × 5 letters can't fit, so the word is a woven line of stitches where it would be)
        if (!B.three && tu >= -0.5 && tu < 27.5 && tv >= 0.5 && tv < 4.5 && ((XX + (floor(tv) > 2 ? 1 : 0)) & 1) === 0) return B.tone(R.pattern, worn ? 0.55 : 0.4, XX, Y);
        const fib = (md(floor(u * 1.5) + floor(v * 1.5), 2) ? 0.6 : 0.5) + (B.three && hash(floor(u * 2), floor(v * 2)) > 0.85 ? -0.2 : 0);
        return B.tone(R.field, fib + (worn ? 0.18 * max(0, 1 - hypot(u / (w * 0.4), (v + d / 2) / (d * 0.45))) : 0), XX, Y);
      }, {});
    } });

  // ================================================================================================ register (both styles)
  SL.OPENINGS = NAMES;
  function reg(style) {
    const K = I.kit, look = style === "2d" ? K && K.LOOK2 : K && K.LOOK3; if (!look || !SL.ready || !installRamps()) return false;
    for (const name of NAMES) I.register(style, name, (st, sty, rot, po) => SL.paint(name, st, rot || "S", look, po), SL.metaOf(name, look));
    if (I.recipes) for (const name of NAMES) if (!I.recipes[name]) I.recipes[name] = { name, meta: { w: 1, h: 1, ax: 0, ay: 0, states: SL.PIECES[name].states, group: "Library: " + SL.PIECES[name].cat, label: SL.PIECES[name].label, lib: "w2b" }, paint: (B, st) => SL.paint(name, st, "S", B.look, null) || {} };
    return true;
  }
  if (root.document) { const go = () => reg("3d") && reg("2d"); if (!go()) { let n = 0; const t = setInterval(() => { if (go() || ++n > 400) clearInterval(t); }, 50); } }
})(typeof window !== "undefined" ? window : globalThis);
