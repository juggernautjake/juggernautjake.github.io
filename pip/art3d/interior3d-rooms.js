// The farm cottage, inside: the furniture layout pass (Oct 2026). The pieces whose shape follows the layout, painted
// with the interior kit (art3d/interior3d.js: Village.Interior.kit) in BOTH styles (the 3D look and the 2D look, the
// same recipe), registered over the older versions of the same names (this file loads after every other interior file):
//   · the beds LANDSCAPE (long side to the camera, the headboard on the left, as the bedroom cutscene has Pip's): bed_pip,
//     bed_mom, gpBed. Each returns meta.lie = { headDx, feetDx, quiltDx, z, dy } (world px from the anchor: where a
//     sleeper's head lies on the pillow, where the quilt starts, the mattress's height) for shared/village-house(-draw).js
//   · ONE chest design for every chest in the house (the storm scene's chest: a low domed lid with two seams, an iron rim,
//     two upright bands with rivets, a brass lock plate, little feet), each in its own wood, metal and trim: chest_pip
//     (the cutscene's red-brown wood, iron, brass), cedar_chest (red cedar, brass bands, two sunk panels), linen_chest
//     (milk-paint blue, iron, stencilled tulips), seaTrunk (sea green, leather straps, brass, an anchor, rope handles)
//   · the stairs: a straight run in the FRONT HALL along its left wall, rising away from the front door (the riser of
//     every step facing us), the banister and newel post on the open right side; and upstairs the stairwell opening on
//     the left of the landing with its railing (the steps dropping away toward us)
//   · Pip's room as cutscene.js paints it: the bedside table (candle in its brass dish, the sealed letter stood up with
//     its purple seal, the Emberheart Pendant on its little stand), the desk (books, the standing book, the rolled and the
//     spread maps, the inkpot and quill, the tall oil lamp), the little lake painting in its gold frame, his red cap on a peg
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const I = V.Interior;
  if (!I?.kit || !I.recipes) return;
  const K = I.kit, { box, ball, post } = K;
  const hash = K.hash;
  const NAMES = [];
  function def(name, meta, paint) { I.recipes[name] = { name, meta, paint }; NAMES.push(name); }

  // ---- the cutscene's own colours (cutscene.js PAL), so the house's Pip's room is the storm scene's
  const CS = {
    wood: ["#b07a48", "#8f5f36", "#6c4527", "#4a2e1a"], woodL: ["#c68e58", "#a87344", "#82552f", "#5c3a20"], woodR: ["#d08a54", "#ad6a3c", "#844c2a", "#5a321c"],
    wax: ["#b070d0", "#8a4aa8", "#62307a"], parch: ["#f4e2b0", "#e2c88a", "#c4a468", "#94784a"],
    book: [["#c25a5a", "#8e3a3a"], ["#5a7ac8", "#3a508e"], ["#6aa860", "#47783e"], ["#d8a84a", "#9a7430"], ["#9a6ab0", "#6a4a80"]],
  };
  const SEA = ["#7aa8a8", "#5a8a8c", "#406a6e", "#284a50"], LEATHER = ["#c08458", "#9a6038", "#704024", "#4a2816"];

  // ================================================================================================ the chest family
  // One shape for all: 30 wide, a 14-tall body, 11 deep, a low dome of 5; anchor the middle of the front edge on the floor.
  // o: { R (wood/paint ramp), band (the straps' ramp), lock (the lock plate's ramp), planks (board lines across the front),
  //      front(x, y, X, Y, u, v) → colour (a painted front instead), deco(B, M, x0, yf, F) (on the front), handles
  //      ("iron" | "rope"), lining (open: the lid's inside), contents(B, M, x0, w, yf, d) }
  const CW = 30, CH = 14, CD = 11, DOME = 5;
  function chestArt(B, M, s, o) {
    const F = 38, x0 = 3, w = CW, h = CH, d = CD, yf = F - h, R = o.R, cx = x0 + w / 2;
    const lidTop = (x) => yf - d - DOME * Math.sqrt(Math.max(0, 1 - ((x - cx) / (w / 2)) ** 2));
    B.mark();
    if (s === "open") {
      // the lid thrown back against the wall (its lining), the dark inside, the contents
      B.rect(x0 + 1, yf - d - 15, x0 + w - 1, yf - d + 1, (x, y, X, Y, u, v) => (u < 0.07 || u > 0.93 || v < 0.12 ? B.tone(R, 0.55, X, Y) : B.tone(o.lining ?? M.cap, 0.45 - v * 0.2, X, Y)));
      B.rect(x0, yf - d, x0 + w, yf, (x, y, X, Y, u, v) => (u < 0.05 || u > 0.95 || v < 0.14 ? B.tone(R, 0.62, X, Y) : B.tone(R, 0.1, X, Y)));
      o.contents?.(B, M, x0, w, yf, d);
    } else {
      // the domed lid: lit on top, two seams across it
      B.rect(x0, yf - d - DOME - 1, x0 + w, yf, (x, y, X, Y, u) => {
        const t = lidTop(x); if (y < t) return null;
        const v = (y - t) / (yf - t); if (Math.abs(v - 0.34) < 0.06 || Math.abs(v - 0.68) < 0.06) return R[3];
        return B.tone(R, 0.92 - v * 0.42 - u * 0.12 + (B.three && hash(Math.floor(x), Math.floor(y / 2)) > 0.93 ? -0.18 : 0), X, Y);
      });
    }
    // the body
    if (o.front) B.rect(x0, yf, x0 + w, F - 2, o.front);
    else B.rect(x0, yf, x0 + w, F - 2, (x, y, X, Y, u) => { const f = (y - yf) % 4.5; if (o.planks !== false && f < 0.7 && y > yf + 1) return R[3]; return B.tone(R, 0.55 - 0.08 * (Math.floor((y - yf) / 4.5) % 2) - 0.16 * u + (B.three && hash(Math.floor(x / 3), Math.floor(y)) > 0.95 ? -0.2 : 0), X, Y); });
    B.rect(x0 + w - 1, yf - (s === "open" ? 0 : d), x0 + w, F - 2, B.T(R, 0.2));
    B.out();
    o.deco?.(B, M, x0, yf, F);
    B.mark();
    // the iron rim where the lid meets the body
    B.rect(x0, yf - 1, x0 + w, yf + 1, (x, y, X, Y, u, v) => B.tone(o.band, v < 0.5 ? 0.88 : 0.4, X, Y));
    // the two upright bands (over the lid too when it's shut), rivets top and bottom
    for (const bx of [x0 + 5, x0 + w - 7]) {
      B.rect(bx, s === "open" ? yf : lidTop(bx + 1), bx + 2, F - 2, (x, y, X, Y, u) => B.tone(o.band, u < 0.5 ? 0.82 : 0.38, X, Y));
      for (const by of [yf + 3, F - 5]) B.set(bx + 0.5, by, o.band[0]);
    }
    // the lock plate and its keyhole
    B.rect(cx - 2.5, yf - 1, cx + 2.5, yf + 5, (x, y, X, Y, u) => B.tone(o.lock, u < 0.3 ? 0.95 : 0.55, X, Y));
    // the feet
    for (const fx of [x0, x0 + w - 3]) B.rect(fx, F - 2, fx + 3, F, B.T(o.band === LEATHER ? M.walnut : o.band, 0.3));
    // the handles at the ends
    if (o.handles === "rope") for (const hx of [x0 - 1.5, x0 + w + 0.5]) for (let y = yf + 3; y < yf + 8; y++) B.set(hx, y, M.cream[(y % 2) + 1]);
    else for (const hx of [x0 - 1.5, x0 + w]) B.rect(hx, yf + 3, hx + 1.5, yf + 6, B.T(M.blackIron, 0.45));
    B.out();
    B.rect(cx - 0.5, yf + 1.4, cx + 0.5, yf + 3.4, M.ink);
  }
  const CHEST = { w: 36, h: 40, ax: 18, ay: 38, solid: { x0: -15, y0: -12, x1: 15, y1: 0 } };
  def("chest_pip", Object.assign({ group: "Pip's room", label: "Pip's chest (the storm scene's)", mount: "floor", states: ["closed", "open"], interact: { label: "Open the chest" } }, CHEST), (B, s, M) => chestArt(B, M, s, {
    R: CS.woodR, band: M.iron, lock: M.brass, lining: M.cap,
    contents: (B, M, x0, w, yf, d) => {
      B.rect(x0 + 4, yf - d + 3, x0 + 13, yf - 2, (x, y, X, Y) => B.tone(M.cap, 0.6 + (Math.floor(x) % 3 === 0 ? -0.25 : 0), X, Y));        // a red scarf
      B.ell(x0 + 18, yf - 5, 3.2, 2.4, B.sh(M.iron, 0.6)); B.rect(x0 + 22, yf - 9, x0 + 26, yf - 2, (x, y, X, Y, u) => B.tone(M.pine, u < 0.4 ? 0.8 : 0.45, X, Y));   // a tin, a toy sword
    },
  }));
  def("cedar_chest", Object.assign({ group: "Mom's room", label: "Cedar chest", mount: "floor", interact: { label: "Open the chest" } }, CHEST), (B, s, M) => chestArt(B, M, s, {
    R: M.cedar, band: M.brass, lock: M.brass, planks: false,
    deco: (B, M, x0, yf, F) => { B.mark(); for (const xa of [x0 + 8, x0 + 18]) B.rect(xa, yf + 3, xa + 5, F - 5, (x, y, X, Y, u, v) => B.tone(M.cedar, u < 0.12 || v < 0.1 ? 0.2 : u > 0.88 || v > 0.9 ? 0.8 : 0.5, X, Y)); B.out(M.cedar[3]); },
  }));
  def("linen_chest", Object.assign({ group: "Landing", label: "Linen chest", mount: "floor", interact: { label: "Open the chest" } }, CHEST), (B, s, M) => chestArt(B, M, s, {
    R: M.milkBlue, band: M.blackIron, lock: M.brass, planks: false, lining: M.linen,
    front: (x, y, X, Y, u) => B.tone(M.milkBlue, 0.52 - u * 0.12 + (B.three && hash(Math.floor(x / 2), Math.floor(y)) > 0.9 ? -0.25 : 0) + (y > 34 ? 0.3 : 0), X, Y),
    deco: (B, M, x0, yf, F) => {   // the stencilled tulips, either side of the lock
      for (const cx of [x0 + 10.5, x0 + 19.5]) { B.line(cx, F - 4, cx, F - 8, M.leaf[2]); B.set(cx - 1.4, F - 6, M.leaf[1]); B.set(cx + 1.4, F - 7, M.leaf[1]); B.ell(cx, F - 9.5, 1.5, 1.4, B.sh(M.cap, 0.6)); }
    },
    contents: (B, M, x0, w, yf, d) => [[M.cream, 0], [M.blue, 3], [M.rose, 6]].forEach(([Rb, o]) => B.rect(x0 + 3, yf - d + 2 + o, x0 + w - 3, yf - d + 5 + o, (x, y, X, Y, u, v) => B.tone(Rb, v < 0.4 ? 0.85 : 0.5, X, Y))),
  }));
  def("seaTrunk", Object.assign({ group: "GrandPip's room", label: "His sea trunk", mount: "floor", states: ["closed", "open"], interact: { label: "His sea trunk" } }, CHEST), (B, s, M) => chestArt(B, M, s, {
    R: SEA, band: LEATHER, lock: M.brass, handles: "rope", lining: M.paper,
    deco: (B, M, x0, yf, F) => {   // the painted anchor (left of the lock), brass corners
      const ax = x0 + 10; B.line(ax, yf + 3, ax, F - 5, M.cream[0]); B.line(ax - 2, yf + 4, ax + 2, yf + 4, M.cream[0]); B.line(ax - 3, F - 7, ax, F - 5, M.cream[0]); B.line(ax + 3, F - 7, ax, F - 5, M.cream[0]);
      for (const [x, y] of [[x0, yf], [x0 + 28, yf], [x0, F - 4.5], [x0 + 28, F - 4.5]]) B.rect(x, y, x + 2, y + 2.5, B.T(M.brass, 0.7));
    },
    contents: (B, M, x0, w, yf, d) => { B.rect(x0 + 3, yf - d + 3, x0 + 16, yf - 3, B.T(M.paper, 0.75)); B.ell(x0 + 22, yf - 5, 3, 2, B.sh(M.brass, 0.6)); },
  }));

  // ================================================================================================ the beds, landscape
  // The long side to the camera, the headboard at the left end (a tall end with two knobbed posts: the back one higher in
  // the picture, the front one nearer), the mattress top with the quilt, its drape down the front, the footboard at the
  // right end (lower). L long, D deep, mz the mattress's top, hH / fH the head- and footboard heights.
  // q(x, y, X, Y, a, top) → the quilt's colour; qx: where the quilt starts (the turned-down sheet) when made.
  function patchwork(B, M, x, y, X, Y, a) {   // the storm scene's quilt: 6 px squares of six colours, a stitch line
    const i = Math.floor(x / 6), j = Math.floor(y / 6), q = M.quilt[(((i + j * 2) % 6) + 6) % 6];
    if (Math.floor(x) % 6 === 5 || Math.floor(y) % 6 === 5) return q[2];
    if (B.three && Math.floor(y) % 6 === 0 && Math.floor(x) % 2 === 0) return "#fff4dc";
    return a > 0.75 ? q[0] : a > 0.3 ? q[1] : q[2];
  }
  function weddingRing(B, M, x, y, X, Y, a) {
    const cx = 9, gx = ((x % cx) + cx) % cx, gy = ((y % cx) + cx) % cx, d = Math.hypot(gx - cx / 2, gy - cx / 2), n = Math.floor(x / cx) + Math.floor(y / cx);
    if (Math.abs(d - 3.6) < (B.three ? 0.9 : 1.1)) { const c = M.ring[(((n + Math.floor(Math.atan2(gy - cx / 2, gx - cx / 2) * 2 / Math.PI + 4)) % M.ring.length) + M.ring.length) % M.ring.length]; return a < 0.45 && B.three ? B.tone(M.cream, a - 0.1, X, Y) : c; }
    return B.tone(M.cream, a - (B.three && (Math.floor(x) + Math.floor(y)) % 4 === 0 ? 0.08 : 0), X, Y);
  }
  const CALICO = ["#c0604e", "#7a8ab8", "#e0bc60", "#90a878", "#b88aa8", "#d08a50"];
  function calico(B, M, x, y, X, Y, a) {
    const i = Math.floor(x / 5), j = Math.floor(y / 5);
    if (Math.floor(x) % 5 === 4 || Math.floor(y) % 5 === 4) return a < 0.4 ? "#e8dcc8" : "#fffaf0";
    const c = CALICO[(((i + j * 2) % 6) + 6) % 6]; return a < 0.4 && B.three ? M.dark[1] === c ? c : shadeHex(c) : c;
  }
  const shadeC = new Map();
  function shadeHex(h) { let v = shadeC.get(h); if (!v) { const s = h.replace("#", ""), f = (i) => Math.round(parseInt(s.slice(i, i + 2), 16) * 0.78).toString(16).padStart(2, "0"); v = "#" + f(0) + f(2) + f(4); shadeC.set(h, v); } return v; }
  function bedSpec(L, D, mz, hH, fH) { const w = L + 8, h = D + hH + 10; return { w, h, ax: w / 2, ay: h - 2, solid: { x0: -L / 2, y0: -D, x1: L / 2, y1: 0 } }; }
  function landscapeBed(B, M, s, o) {
    const { L, D, mz, hH, fH, R } = o, spec = bedSpec(L, D, mz, hH, fH), F = spec.ay, x0 = (spec.w - L) / 2, x1 = x0 + L;
    const top0 = F - mz - D, top1 = F - mz;            // the mattress top, back edge … front edge (screen rows)
    const made = s === "made";
    const px0 = x0 + 5, qx = made ? x0 + (o.qStart ?? 17) : x0 + L * 0.58;   // where the quilt starts
    // ---- the headboard end: its top (a board seen from above, running back), the slats between its posts, the posts
    const end = (xa, hh, knob, back) => {
      B.mark();
      B.rect(xa, F - hh - D, xa + 4, F - hh + 1, (x, y, X, Y, u, v) => B.tone(R, (u < 0.45 ? 0.85 : 0.55) - v * 0.15, X, Y));            // the top rail, seen from above
      B.rect(xa, F - hh, xa + 4, F - 3, (x, y, X, Y, u, v) => (Math.floor((y - (F - hh)) / 3) % 2 && v > 0.1 && v < 0.85 ? B.tone(R, 0.18, X, Y) : B.tone(R, u < 0.45 ? 0.72 : 0.42, X, Y)));   // its end, slatted
      if (back) post(B, xa, F - hh - D - 1, xa + 4, F - D - 2, R, 0.55);                                                                // the back post, rising above the mattress
      post(B, xa - 0.5, F - hh - 1, xa + 4.5, F, R, 0.5);                                                                                 // the front post, to the floor
      if (back) ball(B, xa + 2, F - hh - D - 2.5, knob, R, 0.66);
      ball(B, xa + 2, F - hh - 2, knob + 0.3, R, 0.66);
      B.out();
    };
    end(x0, hH, o.knob ?? 3, true);
    // ---- the mattress top: the sheet, the quilt from qx on; the pillow(s) at the head
    B.mark();
    B.rect(x0 + 4, top0, x1 - 4, top1, (x, y, X, Y, u, v) => {
      if (x < qx) return B.tone(M.sheet, 0.72 - v * 0.2 + (!made && Math.sin(x * 0.8 + y * 0.5) > 0.82 ? -0.3 : 0), X, Y);
      if (x < qx + 2.5) return B.tone(M.sheet, x < qx + 1.2 ? 0.95 : 0.6, X, Y);                                                       // the sheet turned down over the quilt
      return o.q(B, M, x - x0, y - top0 + 2, X, Y, 0.86 - v * 0.14 + (made ? 0 : Math.sin(x * 0.5 + v * 3) * 0.15));
    });
    // the front: the quilt's drape down to a wavy hem (the sheet where there's no quilt), the dark under the bed
    B.rect(x0 + 4, top1, x1 - 4, F - 3, (x, y, X, Y, u, v) => {
      const hem = F - 4 + 0.8 * Math.sin(x * 0.55) ;
      if (y > hem) return x < qx ? B.tone(R, 0.2, X, Y) : B.tone(M.dark, 0.1, X, Y);
      if (x < qx) return B.tone(M.sheet, 0.42, X, Y);
      return o.q(B, M, x - x0, y - top0 + 2, X, Y, y < top1 + 1.2 ? 0.7 : 0.26);
    });
    B.out();
    const pil = o.pillows ?? 1;
    // the pillow(s): plump, lying across the bed at its head (a dent in the middle; rumpled when slept in)
    for (let i = 0; i < pil; i++) {
      const cy = top0 + D * (pil === 1 ? 0.5 : i === 0 ? 0.29 : 0.71), hy = pil === 1 ? D * 0.36 : D * 0.21, cx = px0 + 5;
      B.mark(); B.rect(cx - 5, cy - hy, cx + 5, cy + hy, (x, y, X, Y, u, v) => { const ex = Math.abs(u - 0.5) * 2, ey = Math.abs(v - 0.5) * 2; if (ex > 0.82 && ey > 0.8) return null; return B.tone(M.pillow, 0.9 - u * 0.3 - v * 0.2 - (Math.abs(v - 0.5) < 0.12 && ex < 0.6 ? 0.22 : 0) - (!made && Math.hypot(u - 0.55, v - 0.45) < 0.25 ? 0.25 : 0), X, Y); }); B.out();
    }
    // ---- the front rail and the footboard end
    B.mark(); B.rect(x0 + 2, F - 4, x1 - 2, F - 2, (x, y, X, Y, u, v) => B.tone(R, v < 0.5 ? 0.85 : 0.4, X, Y)); B.out();
    end(x1 - 4, fH, (o.knob ?? 3) - 0.6, true);
  }
  // where a sleeper lies (world px from the bed's anchor): the head on the pillow, the feet toward the footboard
  const lieOf = (L, D, mz, qStart) => ({ headDx: -L / 2 + 12.5, quiltDx: -L / 2 + qStart, z: mz, dy: -D / 2 });
  const PIP_BED = { L: 50, D: 24, mz: 12, hH: 26, fH: 17, knob: 3.2, qStart: 15 };
  const MOM_BED = { L: 52, D: 32, mz: 14, hH: 30, fH: 18, knob: 3, qStart: 17, pillows: 2 };
  const GP_BED = { L: 50, D: 26, mz: 12, hH: 22, fH: 14, knob: 2.4, qStart: 16 };
  def("bed_pip", Object.assign({ group: "Pip's room", label: "Pip's bed (landscape, as the storm scene)", mount: "floor", states: ["made", "slept"], interact: { label: "Sleep" }, lie: lieOf(50, 24, 12, 15) }, bedSpec(50, 24, 12, 26, 17)),
    (B, s, M) => landscapeBed(B, M, s, Object.assign({ R: CS.wood, q: patchwork }, PIP_BED)));
  def("bed_mom", Object.assign({ group: "Mom's room", label: "Mom's bed (the wedding quilt, landscape)", mount: "floor", states: ["made", "unmade"], interact: { label: "Make the bed" }, lie: lieOf(52, 32, 14, 17) }, bedSpec(52, 32, 14, 30, 18)),
    (B, s, M) => landscapeBed(B, M, s, Object.assign({ R: M.walnut, q: weddingRing }, MOM_BED)));
  def("gpBed", Object.assign({ group: "GrandPip's room", label: "His bed (landscape, Grandma's calico quilt)", mount: "floor", states: ["made", "unmade"], interact: { label: "His bed" }, lie: lieOf(50, 26, 12, 16) }, bedSpec(50, 26, 12, 22, 14)),
    (B, s, M) => landscapeBed(B, M, s, Object.assign({ R: M.walnut, q: calico }, GP_BED)));

  // ================================================================================================ the stairs
  // In the front hall, along its left wall (the redesign, Oct 2026): ten steps rising straight away from the front door
  // (each 8 deep, 6.4 up), 30 wide. Every step shows its light pine tread (the bright rounded nosing at its front) and its
  // darker riser below, facing us; on the open right side the closed string panel (its top edge stepping up with the
  // stairs, upright boards, the little cupboard door under the high end), the banister on it (a turned baluster on every
  // tread, the handrail climbing with them) and the newel post with its ball at the bottom; at the top the edge of the
  // floor above (its trimmer beam), where the stairs meet the upstairs. Anchor: the middle of the bottom step's front edge.
  // (the numbers — steps, tread, rise — are the building's: buildings/farmhouse.json "mainStairs", handed in by sync(s)
  // from village-house.js and the map editor's game view; a change repaints both sprites. Shortened Oct 2026, the owner:
  // its foot sat by the front door — now 8 steps, each 6 deep and 7.8 up)
  const ST = { n: 10, T: 8, RZ: 6.4, W: 30, SIDE: 8 };
  V.HouseStairs = { zAt: (dy) => (dy <= 0 ? 0 : Math.min(ST.n, Math.floor(dy / ST.T) + 1) * ST.RZ) };   // (the height of the step dy in from the bottom edge)
  for (const k of ["n", "T", "RZ", "W", "SIDE"]) Object.defineProperty(V.HouseStairs, k, { get: () => ST[k], enumerable: true });
  V.HouseStairs.sync = (s) => {
    if (!s) return false;
    const n = Math.max(1, Math.round(s.steps ?? ST.n)), T = s.tread ?? ST.T, RZ = s.rise ?? ST.RZ;
    if (n === ST.n && T === ST.T && RZ === ST.RZ) return false;
    Object.assign(ST, { n, T, RZ });
    for (const key of [...(I._cache?.keys?.() ?? [])]) if (/\|stairs(_top)?\|/.test(key)) I._cache.delete(key);
    return true;
  };
  // (the sprite's floor line: as tall as the handrail's top end needs, 180 for the ten-step run — no empty canvas above
  // a shorter one, so nothing beyond the hall counts it as in front of him)
  const SF = () => Math.max(120, Math.ceil(ST.n * ST.T + 28 + ST.n * ST.RZ + 8));
  def("stairs", { group: "Building", label: "Stairs up (front hall, rising away)", mount: "floor", w: ST.W + ST.SIDE + 8, get h() { return SF() + 4; }, ax: 3 + ST.W / 2, get ay() { return SF(); }, get solid() { return { x0: -ST.W / 2, y0: -ST.n * ST.T, x1: ST.W / 2 + ST.SIDE, y1: 0 }; }, interact: { label: "Go upstairs" } }, (B, s, M) => {
    const F = SF(), x0 = 3, x1 = x0 + ST.W, x2 = x1 + ST.SIDE, RUN = ST.n * ST.T, FH = (ST.n + 1) * ST.RZ;
    const zOfDy = (dy) => Math.min(ST.n, Math.floor(dy / ST.T) + 1) * ST.RZ, dim = (z) => Math.max(0, (z - 46) / 70);
    // ---- the steps, back to front: the tread (pine boards, the bright nosing at its front, a shadow at its back where the
    // next riser rises), then the riser under its nosing (darker upright boards, the nosing's shadow along its top)
    B.mark();
    for (let i = ST.n - 1; i >= 0; i--) {
      const zt = (i + 1) * ST.RZ, yF = F - i * ST.T - zt, k = dim(zt);
      B.board(x0, yF - ST.T, x1, yF, M.pine, { a: 0.86 - k * 0.35, seed: i + 30, bevel: false, knots: false });
      B.rect(x0, yF - ST.T, x1, yF - ST.T + 1, B.T(M.pine, 0.3 - k * 0.1));
      B.rect(x0, yF - 1.4, x1, yF + 0.2, (x, y, X, Y, u) => B.tone(M.pine, (u < 0.9 ? 1 : 0.7) - k * 0.3, X, Y));
      B.rect(x0, yF + 0.2, x1, yF + ST.RZ, (x, y, X, Y, u, v) => (v < 0.22 ? B.tone(M.wood, 0.12, X, Y) : B.tone(M.wood, 0.52 - k * 0.3 - (Math.floor(x - x0) % 7 === 6 ? 0.18 : 0) - u * 0.08, X, Y)));
    }
    // the wall stringer up the left side, and the edge of the floor above at the top (its trimmer beam)
    B.rect(x0 - 2, F - RUN - ST.n * ST.RZ - 2, x0, F, (x, y, X, Y, u, v) => B.tone(M.beam, 0.5 - (1 - v) * 0.2, X, Y));
    B.rect(x0 - 2, F - RUN - FH - 1, x2 + 1, F - RUN - FH + 3, (x, y, X, Y, u, v) => B.tone(M.beam, v < 0.35 ? 0.8 : 0.35, X, Y));
    B.out();
    // ---- the open side: the closed string panel (seen a little from the right), its top edge stepping up with the stairs,
    // upright boards; the cupboard door under the high end, its brass knob
    B.mark();
    for (let dy = 0; dy <= RUN; dy += 0.5 / B.k) { const top = F - dy - zOfDy(dy) - 1; B.rect(x1, top, x2, F - dy, (x, y, X, Y, u) => B.tone(M.wood, (y < top + 1.4 ? 0.95 : 0.48) - (Math.floor(x - x1) % 4 === 3 ? 0.14 : 0) - u * 0.12, X, Y)); }
    const cu = (a) => Math.round(a * RUN / 80);   // (the cupboard door's place by the run's length: the ten-step run's numbers of 80)
    B.rect(x1 + 1.2, F - cu(92), x2 - 1, F - cu(56), (x, y, X, Y, u, v) => B.tone(M.door, u < 0.18 || v < 0.05 ? 0.85 : u > 0.82 || v > 0.95 ? 0.12 : 0.45, X, Y));
    B.rect(x1 + 2.4, F - cu(88), x2 - 2.2, F - cu(76), (x, y, X, Y, u, v) => B.tone(M.door, u < 0.2 || v < 0.1 ? 0.25 : 0.55, X, Y));
    ball(B, x2 - 2.2, F - cu(72), 0.9, M.brass, 0.7);
    B.out();
    // ---- the banister along the open edge of the treads: a turned baluster on each tread, the handrail climbing with them, the newel
    // post at the bottom with its ball
    B.mark();
    for (let i = 0; i < ST.n; i++) { const dy = i * ST.T + ST.T / 2, yb = F - dy - zOfDy(dy) - 1, k = dim((i + 1) * ST.RZ); B.rect(x1 - 1.4, yb - 24, x1 + 0.4, yb, (x, y, X, Y, u, v) => B.tone(M.woodL, (u < 0.5 ? 0.88 : 0.42) - (Math.abs(v - 0.3) < 0.06 ? 0.2 : 0) - k * 0.3, X, Y)); }
    for (let dy = 0; dy <= RUN; dy += 0.5) { const z = 28 + ST.RZ * dy / ST.T, y = F - dy - z; B.rect(x1 - 2.4, y, x1 + 1.8, y + 2.8, (x, yy, X, Y, u, v) => B.tone(M.woodL, (v < 0.4 ? 0.98 : 0.5) - dim(z - 20) * 0.3, X, Y)); }
    post(B, x1 - 3, F - 35, x1 + 3, F + 1, M.woodL, 0.55); B.rect(x1 - 4, F - 37, x1 + 4, F - 35, B.T(M.woodL, 0.88)); ball(B, x1, F - 39.6, 3.1, M.woodL, 0.62);
    B.out();
  });
  // upstairs: the stairwell — a clean rectangular hole in the landing floor along its left wall, the top steps dropping away
  // toward us into the dark (the topmost one by the back edge: that's where you step on and off), the trimmers round it,
  // and a railing on three sides (the left, the right, the front end); the back edge is open, the way on and off
  const HOLE = { get w() { return ST.W; }, get d() { return ST.n * ST.T; } }, HF = () => HOLE.d + 32;   // (112 for the ten-step hole)
  def("stairs_top", { group: "Building", label: "Top of the stairs (upstairs, the stairwell)", mount: "floor", w: HOLE.w + 14, get h() { return HF() + 4; }, ax: 7 + HOLE.w / 2, get ay() { return HF(); }, get solid() { return { x0: -HOLE.w / 2, y0: -HOLE.d, x1: HOLE.w / 2, y1: 0 }; }, interact: { label: "Go downstairs" } }, (B, s, M) => {
    const F = HF(), x0 = 7, x1 = x0 + HOLE.w, y0 = F - HOLE.d;
    B.mark();
    B.rect(x0, y0, x1, F, (x, y, X, Y, u, v) => B.tone(M.soot, 0.28 - v * 0.2, X, Y));
    for (let j = 0; j < ST.n; j++) {
      // (as downstairs: the pine treads with their bright nosings, the risers' darker boards facing us; deeper = darker)
      const yb = y0 + j * ST.T, zd = (j + 1) * ST.RZ, k = Math.min(0.55, j * 0.1);
      const ta = yb + zd, tb = Math.min(F, yb + zd + ST.T), ra = tb, rb = Math.min(F, tb + ST.RZ);
      if (ta >= F) break;
      if (tb > ta) { B.board(x0, ta, x1, tb, M.pine, { a: 0.8 - k, seed: j + 4, bevel: false, knots: false }); B.rect(x0, Math.max(ta, tb - 1.2), x1, tb, B.T(M.pine, 0.98 - k)); }
      if (rb > ra) B.rect(x0, ra, x1, rb, (x, y, X, Y, u, v) => B.tone(M.wood, 0.46 - k - (Math.floor(x - x0) % 7 === 6 ? 0.18 : 0), X, Y));
    }
    B.rect(x0, y0, x0 + 1.5, F, B.T(M.soot, 0.12));                                                                          // (the wall's shadow down its left side)
    B.rect(x0 - 1.5, y0 - 1.5, x1 + 1.5, y0 + 0.5, B.T(M.beam, 0.7)); B.rect(x0 - 1.5, F - 1, x1 + 1.5, F + 1.5, B.T(M.beam, 0.85));   // the trimmers
    B.rect(x0 - 1.5, y0, x0, F, B.T(M.beam, 0.6)); B.rect(x1, y0, x1 + 1.5, F, B.T(M.beam, 0.7));
    B.out();
    // the railing: balusters down both sides and across the front end, the handrails, a post with a ball at each corner
    B.mark();
    const bal = (x, yb) => B.rect(x - 0.7, yb - 25, x + 0.7, yb, (xx, y, X, Y, u) => B.tone(M.woodL, u < 0.5 ? 0.8 : 0.42, X, Y));
    for (let y = y0 + 9; y < F - 3; y += 9) { bal(x0 - 3, y); bal(x1 + 2.2, y); }
    for (let x = x0 + 3; x < x1 - 1; x += 5.5) bal(x, F + 0.5);
    B.rect(x0 - 4, y0 - 27, x0 - 1.5, F - 26, (x, y, X, Y, u) => B.tone(M.woodL, u < 0.5 ? 0.88 : 0.5, X, Y));
    B.rect(x1 + 1, y0 - 27, x1 + 3.6, F - 26, (x, y, X, Y, u) => B.tone(M.woodL, u < 0.5 ? 0.88 : 0.5, X, Y));
    B.board(x0 - 4, F - 28.5, x1 + 3.6, F - 25.5, M.woodL, { a: 0.75, seed: 5 });
    for (const [px, py] of [[x1 + 0.4, y0], [x1 + 0.4, F + 1.5], [x0 - 4.6, F + 1.5], [x0 - 4.6, y0]]) { post(B, px, py - 31, px + 4, py, M.woodL, 0.55); ball(B, px + 2, py - 33, 2.4, M.woodL, 0.62); }
    B.out();
  });

  // ================================================================================================ Pip's room, as the storm scene
  // the bedside table: a drawer with a brass knob, slim legs; on it the candle in its brass dish with a ring handle (lit /
  // out), the sealed letter stood up with its purple seal, the Emberheart Pendant hung on its little stand
  def("bedside_table", { group: "Pip's room", label: "Bedside table (candle, letter, pendant)", mount: "floor", states: ["lit", "out"], interact: { label: "Blow out the candle" }, w: 22, h: 46, ax: 11, ay: 46, solid: { x0: -9, y0: -12, x1: 9, y1: 0 } }, (B, s, M) => {
    const F = 46, x0 = 2, w = 18, d = 12, h = 20, R = CS.wood, yf = F - h, yt = yf - d;
    B.mark();
    for (const x of [x0 + 1, x0 + w - 3]) post(B, x, yf + 6, x + 2, F, R, 0.45);
    box(B, x0, yf + 7, w, d, 7, CS.woodL, { seed: 14 });
    B.rect(x0 + 4, yf + 1.5, x0 + w - 4, yf + 5.5, (x, y, X, Y, u, v) => B.tone(R, u < 0.06 || v < 0.15 ? 0.7 : v > 0.85 ? 0.15 : 0.32, X, Y)); ball(B, x0 + w / 2 + 1, yf + 3.5, 1.1, M.brass, 0.7);
    B.out();
    // the letter, stood up: its fold, a line of his name, the purple wax seal
    B.mark(); B.rect(x0 + 7.5, yt + 1, x0 + 12.5, yt + 7, (x, y, X, Y, u, v) => (Math.abs(v - 0.3) < 0.08 ? M.paper[3] : B.tone(M.paper, 0.9 - u * 0.3 - (v > 0.3 ? 0.12 : 0), X, Y))); B.out();
    B.line(x0 + 8.5, yt + 5.5, x0 + 11.5, yt + 5.4, "#5a4a6a");
    B.mark(); B.ell(x0 + 10, yt + 2.8, 1.3, 1.1, (x, y, X, Y, u, v) => (u + v < -0.4 ? CS.wax[0] : Math.hypot(u, v) < 0.5 ? CS.wax[2] : CS.wax[1])); B.out();
    // the pendant's stand (a post on a block) and the pendant: an amber ember in its gold setting
    B.mark(); B.rect(x0 + 14.5, yt - 2, x0 + 15.7, yt + 7, B.T(R, 0.3)); B.rect(x0 + 12.5, yt - 2.6, x0 + 17.5, yt - 1.6, B.T(R, 0.5)); B.rect(x0 + 12.5, yt + 6.4, x0 + 17.8, yt + 8, B.T(R, 0.6)); B.out();
    B.mark(); B.ell(x0 + 15, yt + 2.5, 1.7, 2, (x, y, X, Y, u, v) => (Math.hypot(u, v) > 0.72 ? M.brass[1] : u + v < -0.3 ? "#ffe08a" : "#ff9a3c")); B.out();
    B.line(x0 + 14, yt - 1.4, x0 + 15, yt + 0.6, M.brass[2]); B.line(x0 + 16, yt - 1.4, x0 + 15, yt + 0.6, M.brass[2]);
    // the candle in its brass dish, the ring handle, wax run down its side
    B.mark();
    B.ell(x0 + 4.5, yt + 7, 3.8, 1.4, (x, y, X, Y, u, v) => B.tone(M.brass, v < 0 ? 0.95 : 0.5, X, Y)); B.ell(x0 + 0.6, yt + 6.5, 1.1, 1, (x, y, X, Y, u, v) => (Math.hypot(u, v) < 0.5 ? null : M.brass[2]));
    B.rect(x0 + 3, yt - 3, x0 + 6, yt + 6.6, (x, y, X, Y, u) => (u < 0.34 ? "#fffaf0" : u > 0.67 ? "#d8ccb0" : "#f2ead6")); B.rect(x0 + 2.5, yt - 1.6, x0 + 3, yt + 1.4, "#f2ead6");
    B.out();
    B.rect(x0 + 4.1, yt - 5, x0 + 4.9, yt - 3, M.ink);
    if (s === "lit") { B.ell(x0 + 4.5, yt - 7, 1.6, 2.8, (x, y, X, Y, u, v) => (Math.hypot(u, v * 0.8) < 0.45 ? M.fire[0] : v < -0.3 ? M.fire[2] : M.fire[1])); B.rect(x0 + 3, yt - 3, x0 + 6, yt - 2, M.fire[0]); }
    return { flame: { x: B.P(x0 + 4.5), y: B.P(yt - 7) } };
  });
  // the desk: three books lying in a stack and one standing, a map rolled up behind and one spread with a coast, a dotted
  // path and an X, the inkpot and the quill, the tall oil lamp (lit / out); its drawer, its legs
  def("desk", { group: "Pip's room", label: "Pip's desk (as the storm scene)", mount: "floor", states: ["lit", "out"], interact: { label: "Open the journal" }, w: 50, h: 56, ax: 25, ay: 56, solid: { x0: -22, y0: -16, x1: 22, y1: 0 } }, (B, s, M) => {
    const F = 56, x0 = 3, w = 44, d = 16, h = 22, R = CS.wood, yf = F - h, yt = yf - d;
    B.mark();
    for (const x of [x0, x0 + w - 4]) post(B, x, yf + 6, x + 4, F, R, 0.42);
    box(B, x0, yf + 7, w, d, 7, CS.woodL, { seed: 17 });
    B.rect(x0 + 13, yf + 1.5, x0 + 31, yf + 5.5, (x, y, X, Y, u, v) => B.tone(R, u < 0.04 || v < 0.15 ? 0.7 : v > 0.85 ? 0.15 : 0.32, X, Y)); ball(B, x0 + 22, yf + 3.5, 1.1, M.brass, 0.7);
    B.rect(x0 + 4, F - 6, x0 + w - 4, F - 4.5, B.T(R, 0.35));
    B.out();
    // the books: three lying in a stack, one standing at the end
    B.mark();
    [[0, 10, 0], [1, 9, 1], [2, 8.5, 2]].forEach(([j, ww, i]) => { const y = yt + 10 - j * 2.4; B.rect(x0 + 2, y, x0 + 2 + ww, y + 2.4, (x, yy, X, Y, u, v) => (u > 0.86 ? M.paper[1] : v < 0.4 ? CS.book[i][0] : CS.book[i][1])); });
    B.rect(x0 + 12.5, yt + 1, x0 + 14.8, yt + 12.4, (x, y, X, Y, u, v) => (v < 0.1 ? CS.book[3][0] : u < 0.4 ? CS.book[3][0] : CS.book[3][1]));
    B.out();
    // the maps: one rolled up behind, one spread out
    B.mark(); B.rect(x0 + 16, yt + 1, x0 + 28, yt + 3.4, (x, y, X, Y, u, v) => B.tone(CS.parch, v < 0.4 ? 0.95 : 0.45, X, Y)); B.ell(x0 + 28, yt + 2.2, 1, 1.2, CS.parch[2]); B.out();
    B.mark(); B.poly([[x0 + 16, yt + 5], [x0 + 30, yt + 4.4], [x0 + 31, yt + 13], [x0 + 17, yt + 13.5]], (x, y, X, Y) => B.tone(CS.parch, 0.82, X, Y)); B.out();
    B.line(x0 + 18, yt + 7, x0 + 21, yt + 6, "#6a8ac0"); B.line(x0 + 21, yt + 6, x0 + 24, yt + 7, "#6a8ac0"); B.line(x0 + 24, yt + 7, x0 + 27, yt + 6, "#6a8ac0");
    for (const [x, y] of [[x0 + 20, yt + 10], [x0 + 22, yt + 11], [x0 + 24, yt + 10.5]]) B.set(x, y, "#8a6a40");
    for (const [x, y] of [[0, 0], [1, 1], [1, 0], [0, 1]]) B.set(x0 + 27 + x, yt + 10 + y, "#d04040");
    // the inkpot and the quill
    B.mark(); B.rect(x0 + 32, yt + 6, x0 + 35, yt + 10, "#2e2a3a"); B.rect(x0 + 32.6, yt + 5, x0 + 34.4, yt + 6, "#4a4458"); B.out();
    B.line(x0 + 33.6, yt + 5.6, x0 + 37, yt - 3, M.white); B.line(x0 + 34.4, yt + 5.6, x0 + 37.8, yt - 2.4, M.lace[2]);
    // the lamp: a brass foot, the glass oil bowl, the tall chimney
    B.mark();
    const lx = x0 + 40;
    B.rect(lx - 3, yt + 8, lx + 3, yt + 10, (x, y, X, Y, u) => B.tone(M.brass, u < 0.35 ? 0.95 : 0.5, X, Y));
    B.ell(lx, yt + 6, 2.8, 2.2, (x, y, X, Y, u, v) => (v < -0.3 ? (s === "lit" ? "#ffe8a0" : "#e8d8b0") : B.tone(M.brass, 0.55 - u * 0.3, X, Y)));
    B.poly([[lx - 1.8, yt + 4], [lx + 1.8, yt + 4], [lx + 1.4, yt - 4], [lx - 1.4, yt - 4]], (x, y, X, Y) => (s === "lit" ? (x < lx - 0.6 ? "#fff6d0" : x > lx + 0.8 ? "#ffc860" : "#ffe08a") : (x < lx - 0.6 ? "#f0f4fa" : x > lx + 0.8 ? "#8a98a8" : "#b8c4d0")));
    B.out();
    if (s === "lit") B.ell(lx, yt + 1, 0.9, 2, (x, y, X, Y, u, v) => (v < -0.2 ? M.fire[1] : M.fire[0])); else B.rect(lx - 0.3, yt + 1.5, lx + 0.3, yt + 2.6, "#3a3038");
    return { flame: { x: B.P(lx), y: B.P(yt + 1) } };
  });
  // the little painting over his desk: a lake under the mountains at sunset, a sailboat, in a gold frame
  def("painting_lake", { group: "Pip's room", label: "The lake painting (gold frame)", mount: "wall", z: 38, w: 22, h: 17, ax: 11, ay: 17 }, (B, s, M) => {
    const fx0 = 1.5, fy0 = 1.5, fw = 19, fh = 14;
    B.mark();
    B.rect(fx0, fy0, fx0 + fw, fy0 + fh, (x, y, X, Y) => { const xx = x - fx0, yy = y - fy0, e = Math.min(xx, fw - xx, yy, fh - yy); if (e < 1.6) return B.tone(M.brass, e < 0.7 ? 0.95 : 0.45, X, Y);
      const mtn = 7.2 - 2.6 * Math.abs(Math.sin((xx - 3) * 0.42)) - (xx > 9 && xx < 14 ? 1.6 * (1 - Math.abs(xx - 11.5) / 2.5) : 0);
      if (yy > 8.6) return B.three && (Math.floor(x) + Math.floor(y)) % 3 === 0 ? "#7aa0c8" : "#5a80b0";
      if (yy > mtn) return yy > 7.6 ? "#4a7048" : "#6a7a9a";
      return yy < 4 ? "#f0b070" : "#f6d090"; });
    B.out();
    B.ell(fx0 + 13.5, fy0 + 4.4, 1.3, 1.3, "#fff0b0");
    B.poly([[fx0 + 6, fy0 + 9.6], [fx0 + 10, fy0 + 9.6], [fx0 + 9.2, fy0 + 10.6], [fx0 + 6.8, fy0 + 10.6]], "#6a4028"); B.poly([[fx0 + 8, fy0 + 5.6], [fx0 + 8, fy0 + 9.4], [fx0 + 10.2, fy0 + 9.4]], "#fffaf0");
  });
  // his red knitted cap on a peg by the window
  def("cap_peg", { group: "Pip's room", label: "His red cap on its peg", mount: "wall", z: 30, w: 12, h: 14, ax: 6, ay: 14 }, (B, s, M) => {
    B.mark(); B.rect(4.8, 1, 7.2, 3.2, B.T(CS.woodL, 0.7)); B.out();
    B.mark(); B.ell(6, 8, 4, 3.8, (x, y, X, Y, u, v) => (Math.abs(v - 0.35) < 0.22 ? B.tone(M.cream, 0.75, X, Y) : B.tone(M.cap, 0.65 - 0.4 * u, X, Y))); B.ell(6, 3.8, 1.3, 1.3, B.sh(M.cream, 0.7)); B.out();
  });

  // ---------------------------------------------------------------------------------------------- register (both styles)
  const LOOK2 = () => K.LOOK2;
  for (const name of NAMES) {
    const meta = K.recipeMeta ? K.recipeMeta(name) : K.publicMeta(I.recipes[name].meta);
    I.register("3d", name, K.recipePainter ? K.recipePainter(name, () => K.LOOK3) : (st) => K.paintRecipe(name, st, K.LOOK3), meta);
    I.register("2d", name, K.recipePainter ? K.recipePainter(name, LOOK2) : (st) => (LOOK2() ? K.paintRecipe(name, st, LOOK2()) : null), meta);
  }
  // (if the 2D look wasn't ready yet: art2d/interior2d.js re-registers every recipe when it arrives, these included)
})(typeof window !== "undefined" ? window : globalThis);
