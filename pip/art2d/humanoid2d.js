// The 2D humanoid builder (creator PLAN C7.7, decision O7): a character's 2D twin, made from the same document as its
// 3D self ("pip-character": body, face, hair, palette), as an OldNPC spec, the very format Mom and GrandPip are drawn
// from (art2d/npc-art.js: headF / headS / headB, torsoF / S / B and skirt rows of palette letters, legLen, neck), so it
// draws in the old style's 4 views (front, back, side; the other side mirrored) and plays every act OldNPC knows.
//   Village.Humanoid2D.specFor(doc)      → the spec (the family's documents give back their own hand-drawn specs)
//   Village.Humanoid2D.register(id, spec) (OldNPC.register: OldNPC.frame({ id, … }) then draws it)
//   Village.Humanoid2D.frame(doc, { act, dir, t, k, seated, face, blink, mouth, tpose }) → { c, ax, ay } (cached by OldNPC)
//   Village.Humanoid2D.anchors(spec)     → per view: head, neck, shoulders, torso box, hip line, hands, feet (for gear, C9)
//   Village.Humanoid2D.pipGrid(spec, n)  → { c, ax, ay } (creator C13: a CHILD's 2D twin is drawn on Pip's own 32 × 32 grid:
//                                          his hand-drawn poses for the act, in the child's colours, with its hair added;
//                                          OldNPC.frame hands every spec with grid "pip" here)
//   Sitting (C13): a body that isn't GrandPip-like sits in its own upright stance (Mom's, hands in the lap), not his hunch
// Needs Grid / toCanvas (art2d/pip-art.js) and OldNPC (art2d/npc-art.js) only when drawing; building a spec is plain data.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const R = Math.round, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hx = (h) => { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };
  const toHex = (c) => "#" + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => toHex(hx(a).map((v, i) => v + (hx(b)[i] - v) * t));
  const PAD = 2;           // columns of room on each side of the head (buns, pigtails, big hair, ears): spec.headOx

  // ---------------------------------------------------------------------------------------------- a little letter grid
  // core coordinates: (0, 0) is the head's top-left corner; it grows up and down as parts need room
  function grid(w, h) {
    const g = { w: w + PAD * 2, top: 4, rows: [] };
    for (let y = 0; y < h + 22; y++) g.rows.push(new Array(g.w).fill("."));
    g.set = (x, y, c) => { const X = x + PAD, Y = y + g.top; if (X >= 0 && Y >= 0 && X < g.w && Y < g.rows.length) g.rows[Y][X] = c; };
    g.get = (x, y) => { const X = x + PAD, Y = y + g.top; return X >= 0 && Y >= 0 && X < g.w && Y < g.rows.length ? g.rows[Y][X] : "."; };
    g.out = () => { let a = 0, b = g.rows.length - 1; while (a < b && g.rows[a].every((c) => c === ".")) a++; while (b > a && g.rows[b].every((c) => c === ".")) b--; return { rows: g.rows.slice(a, b + 1).map((r) => r.join("")), dy: g.top - a }; };
    return g;
  }
  // skull masks (front 10 wide, side 11), by head shape
  const FRONT = {
    round: ["...XXXX...", "..XXXXXX..", ".XXXXXXXX.", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", ".XXXXXXXX.", "..XXXXXX.."],
    oval: ["...XXXX...", "..XXXXXX..", ".XXXXXXXX.", ".XXXXXXXX.", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", ".XXXXXXXX.", "..XXXXXX..", "...XXXX..."],
    square: ["..XXXXXX..", ".XXXXXXXX.", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", ".XXXXXXXX."],
    long: ["...XXXX...", "..XXXXXX..", ".XXXXXXXX.", ".XXXXXXXX.", ".XXXXXXXX.", "XXXXXXXXXX", "XXXXXXXXXX", ".XXXXXXXX.", "..XXXXXX..", "...XXXX..."],
    heart: ["..XXXXXX..", ".XXXXXXXX.", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", "XXXXXXXXXX", ".XXXXXXXX.", "..XXXXXX..", "...XXXX..."],
  };
  const SIDE = {
    round: ["...XXXX....", ".XXXXXXX...", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXXX", ".XXXXXXXXX.", "..XXXXXXX..", "...XXXXX..."],
    oval: ["...XXXX....", ".XXXXXXX...", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXXX", ".XXXXXXXXX.", "..XXXXXXX..", "...XXXXX...", "....XXX...."],
    square: ["..XXXXX....", "XXXXXXXXX..", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXXX", "XXXXXXXXXX.", ".XXXXXXXX..", "..XXXXXX..."],
    long: ["...XXXX....", ".XXXXXXX...", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXXX", "XXXXXXXXXX.", ".XXXXXXXXX.", "..XXXXXXX..", "....XXXX..."],
    heart: ["..XXXXX....", "XXXXXXXXX..", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXX.", "XXXXXXXXXXX", ".XXXXXXXXX.", "..XXXXXXX..", "....XXXX..."],
  };
  // hair in 2D, from the same style ids as the 3D kit: top rows covered at the forehead, how far the sides come down,
  // the nape (back view), a fringe, volume (a row above and a column out), long hair (rows below the chin) and parts
  const HAIR2 = {
    messy: { top: 3, side: 5, nape: 7, tuft: 1 }, bun: { top: 3, side: 6, nape: 7, bun: "low", part: 1 }, elder: { bald: 1, tufts: 1 }, tucked: { top: 3, side: 5, nape: 6 },
    cropped: { top: 3, side: 5, nape: 6 }, bowl: { top: 4, side: 6, nape: 7, flat: 1 }, sidePart: { top: 3, side: 5, nape: 7, part: 2 },
    curly: { top: 3, side: 6, nape: 8, vol: 1, bumps: 1 }, wavy: { top: 3, side: 8, nape: 8, long: 3, wave: 1 }, long: { top: 3, side: 8, nape: 8, long: 6 },
    braid: { top: 3, side: 5, nape: 7, braid: "back" }, braids: { top: 3, side: 5, nape: 7, braid: "two" }, ponytail: { top: 3, side: 5, nape: 6, tail: 1 },
    highBun: { top: 3, side: 5, nape: 6, bun: "high", part: 1 }, pigtails: { top: 4, side: 5, nape: 6, pigtails: 1 }, bald: { bald: 1 }, balding: { bald: 1, ring: 1 },
    queue: { top: 3, side: 5, nape: 6, queue: 1 }, topknot: { top: 3, side: 4, nape: 6, knot: 1 }, mane: { top: 3, side: 8, nape: 9, vol: 2, long: 3, bumps: 1 },
    spiky: { top: 3, side: 5, nape: 6, spikes: 1 }, wizard: { top: 2, side: 8, nape: 8, long: 9 },
  };
  const FAM = { mom: "MOM", grandpip: "GP" };

  // ---------------------------------------------------------------------------------------------- the head in 3 views
  function headRows(view, doc, L) {
    const f = doc.face ?? {}, h = doc.hair ?? {}, shape = FRONT[f.head] ? f.head : "round";
    const side = view === "side", back = view === "back";
    const mask = side ? SIDE[shape] : FRONT[shape], W = mask[0].length, N = mask.length;
    const g = grid(W, N), H2 = HAIR2[h.style] ?? HAIR2.cropped, hat = Boolean(doc.outfit?.head);
    // the skull
    for (let y = 0; y < N; y++) for (let x = 0; x < W; x++) if (mask[y][x] === "X") g.set(x, y, "S");
    // shade: the chin and the side away from the light (the right)
    for (let x = 0; x < W; x++) if (g.get(x, N - 1) === "S" && (g.get(x - 1, N - 1) !== "S" || g.get(x + 1, N - 1) !== "S")) g.set(x, N - 1, "s");
    if (!side) for (let y = 4; y < N - 1; y++) { let x = W - 1; while (x > 0 && g.get(x, y) !== "S") x--; if (x > W - 3) g.set(x, y, "s"); }
    // ears (front and back: out at the sides; side view: on the head, back of the cheek)
    const ears = f.ears ?? "round", ey = 5;
    if (!side) for (const x of [-1, W]) { const c = x < 0 ? "S" : "s"; if (ears !== "small") g.set(x, ey, c); g.set(x, ey + 1, c); if (ears === "big") g.set(x, ey - 1, c); if (ears === "pointy") { g.set(x, ey - 1, c); g.set(x + (x < 0 ? -1 : 1), ey - 2, c); } }
    else { g.set(3, ey, "z"); g.set(3, ey + 1, "z"); if (ears === "pointy") { g.set(2, ey - 2, "S"); g.set(3, ey - 1, "S"); } if (ears === "big") g.set(3, ey - 1, "z"); }
    // the hair
    const top = hat ? Math.min(H2.top ?? 3, 3) : H2.top ?? 3;
    const hair = (x, y, dark) => g.set(x, y, dark ? "h" : "H");
    if (!H2.bald) {
      if (back) {
        for (let y = 0; y <= (H2.nape ?? 7); y++) for (let x = -1; x <= W; x++) if (g.get(x, y) !== "." || (H2.vol && y > 0 && y < 7 && (x === -1 || x === W))) hair(x, y, x >= W - 2 || y >= (H2.nape ?? 7));
        for (let x = 1; x < W - 1; x++) if (g.get(x, (H2.nape ?? 7) + 1) === "S") g.set(x, (H2.nape ?? 7) + 1, "s");
      } else if (side) {
        // the top, and the back of the head down to the nape (facing right: the back is on the left)
        for (let y = 0; y < N; y++) for (let x = 0; x < W; x++) {
          if (g.get(x, y) === ".") continue;
          const back3 = x <= (y < 2 ? W : y <= (H2.nape ?? 7) ? 2 + (y < 4 ? 3 : 0) : -1);
          if (y < top - 1 || (y < top && x < W - 2) || back3) hair(x, y, x < 2 || y === 0 && x > 6);
        }
        if (H2.top >= 4) for (let x = 5; x < W - 1; x++) hair(x, 3, false);   // a fringe / bowl to the brow
        if (H2.vol) for (let y = 1; y < 7; y++) hair(-1, y, true);
      } else {
        for (let y = 0; y < N; y++) for (let x = 0; x < W; x++) {
          if (g.get(x, y) === ".") continue;
          const edge = Math.min(x, W - 1 - x);
          const inSide = edge < 1 && y < (H2.side ?? 5) + (H2.long ? 1 : 0);
          let line = top; if (H2.part && !H2.flat) line = top - (Math.abs(x - (W / 2 - 0.5 + (H2.part === 2 ? 2 : 0))) < 0.6 ? 1 : 0);
          if (y < line || inSide) hair(x, y, x >= W - 2 && y > 0);
        }
        if (H2.part === 2) g.set(6, 0, "H");
        if (H2.vol) for (let y = 1; y < 6 + (H2.long ? 3 : 0); y++) { hair(-1, y, false); hair(W, y, true); }
      }
      if (H2.vol && !side) for (let x = 2; x < W - 2; x++) hair(x, -1, x > W - 4);
      if (H2.bumps) for (let x = 1; x < W; x += 3) hair(x, -1 - (H2.vol > 1 ? 1 : 0), false);
      if (H2.tuft && !hat) { hair(side ? 4 : 5, -1, false); hair(side ? 5 : 6, -2, false); }
      if (H2.spikes && !hat) for (let x = 1; x < W - 1; x += 2) hair(x, -1, x > W - 4);
    } else {
      // bald: tufts at the sides (the elder's wisps) or a ring round the back
      if (H2.tufts || H2.ring) { if (!side) for (const x of [-1, 0, W - 1, W]) for (let y = 3; y < 6; y++) hair(x, y, x >= W - 1); else for (let y = 2; y < 7; y++) for (let x = 0; x < 3; x++) hair(x, y, x === 0); }
      if (back && (H2.tufts || H2.ring)) for (let y = 3; y < 7; y++) for (let x = 0; x < W; x++) if (g.get(x, y) !== ".") hair(x, y, x > W - 3);
    }
    // long hair, braids, tails, buns
    if (!H2.bald && H2.long) {
      const n = H2.long;
      if (back) for (let y = N - 1; y < N - 1 + n; y++) for (let x = 0; x < W; x++) if (!(y === N - 2 + n && (x === 0 || x === W - 1))) hair(x, y, x > W - 3 || y === N - 2 + n);
      else if (side) for (let y = 4; y < N - 1 + n; y++) for (let x = -1; x < 3; x++) if (y < N + n - 2 || x > -1) hair(x, y, x < 1);
      else for (let y = (H2.side ?? 5); y < N - 1 + n; y++) for (const x of [-1, 0, W - 1, W]) if (g.get(x, y) === "." || y > 5) { if (y > 6 && (x === 0 || x === W - 1) && y < N) continue; hair(x, y, x >= W - 1); }
    }
    if (!H2.bald && H2.braid === "back") { if (back) for (let y = N - 1; y < N + 6; y++) { hair(4, y, y % 2); hair(5, y, !(y % 2)); } if (back) { g.set(4, N + 6, "R"); g.set(5, N + 6, "R"); } if (side) for (let y = 7; y < N + 4; y++) hair(0, y, y % 2); }
    if (!H2.bald && H2.braid === "two" && !back) { const xs = side ? [1] : [-1, W]; for (const x of xs) { for (let y = 6; y < N + 4; y++) hair(x, y, y % 2); g.set(x, N + 4, "R"); } }
    if (!H2.bald && H2.braid === "two" && back) for (const x of [0, W - 1]) { for (let y = 6; y < N + 4; y++) hair(x, y, y % 2); g.set(x, N + 4, "R"); }
    if (!H2.bald && (H2.tail || H2.queue)) { if (back) { const n = H2.queue ? 4 : 6; for (let y = H2.queue ? 7 : 2; y < (H2.queue ? 7 : 2) + n; y++) { hair(4, y, false); hair(5, y, true); } if (H2.queue) { g.set(4, 7, "R"); g.set(5, 7, "R"); } } else if (side) { for (let y = H2.queue ? 6 : 2; y < (H2.queue ? 10 : 9); y++) hair(-1 - (y > 4 && !H2.queue ? 1 : 0), y, true); if (H2.queue) g.set(-1, 6, "R"); } }
    if (!H2.bald && H2.pigtails) { if (!side) for (const x of [-2, -1, W, W + 1]) for (let y = 3; y < 7; y++) if (!((x === -2 || x === W + 1) && (y === 3 || y === 6))) hair(x, y, x >= W); if (side) for (let y = 3; y < 7; y++) hair(-1, y, true); }
    if (!H2.bald && H2.bun === "high" && !hat) for (const [x, y] of side ? [[2, -2], [3, -2], [4, -2], [2, -1], [3, -1], [4, -1], [5, -1]] : [[3, -2], [4, -2], [5, -2], [6, -2], [3, -1], [4, -1], [5, -1], [6, -1]]) hair(x, y, x > 5);
    if (!H2.bald && H2.knot && !hat) for (const [x, y] of side ? [[3, -1], [4, -1], [3, -2], [4, -2], [2, -3], [3, -3]] : [[4, -1], [5, -1], [4, -2], [5, -2], [5, -3], [6, -4]]) hair(x, y, x > 4);
    if (!H2.bald && H2.bun === "low" && (back || side)) for (const [x, y] of back ? [[3, 3], [4, 3], [5, 3], [6, 3], [3, 4], [6, 4]] : [[-1, 3], [-1, 4], [-2, 4], [-1, 5]]) hair(x, y, true);
    // the face's marks: brows, freckles, nose, scars, facial hair, accessories (front and side; never the back)
    const eyeY = 5, eyes = side ? [[7, eyeY]] : [[2, eyeY], [7, eyeY]];
    let beard = false;
    if (!back) {
      const br = f.brows ?? "soft";
      if (br !== "none") for (const [x0, y0] of eyes) { const k = side ? 1 : x0 < 5 ? -1 : 1; if (g.get(x0, y0 - 1) === "S" || g.get(x0, y0 - 1) === "s") { g.set(x0, y0 - 1, "b"); if (br === "thick" || br === "straight") g.set(x0 - k * (side ? -1 : 1), y0 - 1, "b"); if (br === "stern") g.set(x0 + (side ? -1 : k), y0 - 2 >= top ? y0 - 1 : y0 - 1, "b"); } }
      if ((f.freckles ?? 0) > 0.2) for (const [x, y] of side ? [[6, 7], [8, 7]] : [[1, 7], [3, 7], [6, 7], [8, 7]].slice(0, (f.freckles ?? 0) > 0.6 ? 4 : 2)) if (g.get(x, y) === "S") g.set(x, y, "z");
      if (["round", "long", "hooked"].includes(f.nose) && !side) g.set(4, 6, "z");
      if (side && ["long", "hooked"].includes(f.nose)) g.set(W, 6, f.nose === "hooked" ? "s" : "S");
      for (const s of f.scars ?? []) { const id = typeof s === "string" ? s : s.at; if (id === "brow") { g.set(side ? 6 : 1, 4, "z"); g.set(side ? 7 : 2, 3, "z"); } else if (id === "cheek") { g.set(side ? 8 : 7, 7, "z"); g.set(side ? 8 : 7, 6, "z"); } else if (id === "lip") g.set(side ? 9 : 5, 8, "z"); else if (id === "nose" && !side) { g.set(4, 6, "z"); g.set(5, 6, "z"); } }
      const fh = f.facialHair;
      if (fh === "moustache" || fh === "beard" || fh === "goatee") for (const x of side ? [8, 9] : [3, 4, 5, 6]) g.set(x, 7, "W");
      if (fh === "chops") for (let y = 5; y < 9; y++) for (const x of side ? [3, 4] : [0, 1, W - 2, W - 1]) if (g.get(x, y) !== ".") g.set(x, y, x >= W - 2 ? "w" : "W");
      if (fh === "goatee") for (const [x, y] of side ? [[8, 9], [8, 10]] : [[4, 9], [5, 9], [4, 10], [5, 10]]) g.set(x, y, "W");
      if (fh === "beard" || fh === "grandpip") {
        beard = true;
        const big = fh === "grandpip";
        for (let y = 6; y < N + (big ? 4 : 3); y++) for (let x = side ? 3 : 0; x < W; x++) {
          const inHead = g.get(x, y) !== ".", k = y - (N - 1);
          const wedge = side ? x >= 4 + Math.max(0, k) && x <= W - 1 - (k > 0 ? 1 : 0) : x >= Math.max(0, k) && x <= W - 1 - Math.max(0, k);
          if ((y >= 7 || (side ? x < 6 : x < 2 || x > W - 3)) && (inHead || y >= N) && wedge && !(side ? x === 9 && y === 7 : (x === 4 || x === 5) && y === 7 + 0 && false)) g.set(x, y, x >= W - 2 - Math.max(0, k) && !side ? "w" : "W");
        }
        for (const x of side ? [8, 9] : [3, 4, 5, 6]) g.set(x, 7, "W");
      }
      if (fh === "stubble") for (let y = 7; y < N; y++) for (let x = side ? 4 : 1; x < W - (side ? 0 : 1); x++) if (g.get(x, y) === "S" && (x + y) % 2 === 0) g.set(x, y, "y");
      const acc = f.accessories ?? [];
      if (acc.includes("specs")) { if (side) { g.set(6, eyeY, "G"); g.set(8, eyeY, "G"); g.set(5, eyeY - 1, "G"); g.set(4, eyeY - 1, "G"); } else for (const [x0] of eyes) { g.set(x0 - 1, eyeY, "G"); g.set(x0 + 1, eyeY, "G"); } }
      if (acc.includes("earrings")) { if (side) g.set(3, ey + 2, "G"); else { g.set(-1, ey + 2, "G"); g.set(W, ey + 2, "G"); } }
      if (acc.includes("flower")) { const x = side ? 3 : -1; g.set(x, 2, "P"); g.set(x - 1, 2, "P"); g.set(x, 1, "P"); g.set(x - 1, 1, "G"); }
      if (acc.includes("pipe")) { if (side) { g.set(W, 8, "O"); g.set(W + 1, 8, "O"); g.set(W + 1, 7, "O"); } else { g.set(7, 8, "O"); g.set(8, 8, "O"); g.set(9, 7, "O"); } }
    }
    const { rows, dy } = g.out();
    // where the chin is (the face's last row), for the neck offset
    return { rows, dy, N, chin: dy + N - 1, eyes: eyes.map(([x, y]) => [x + PAD, y + dy]), mouth: side ? [9 + PAD, 7 + dy] : [4 + PAD, 7 + dy], beard };
  }

  // ---------------------------------------------------------------------------------------------- the torso and skirt
  function torsoRows(view, doc, dress, n, w) {
    const b = doc.body ?? {}, round = b.build === "round", broad = b.build === "broad", side = view === "side", back = view === "back";
    const out = [];
    if (side) {
      const sw = round ? 8 : 7;
      for (let y = 0; y < n; y++) {
        let r = "";
        for (let x = 0; x < 8; x++) {
          const edge = y === 0 ? x >= 1 && x <= sw - 2 : x < sw - (y > n - 3 && !dress ? 1 : 0) - (round && (y < 2 || y > n - 3) ? 1 : 0);
          if (!edge) { r += "."; continue; }
          if (!dress && y >= n - 2) r += x < 1 ? "l" : "L";
          else if (!dress && y === n - 3) r += "K";
          else if (y === 0 && x >= sw - 3) r += "S";
          else r += x === 0 ? "t" : "T";
        }
        out.push(r);
      }
      return out;
    }
    for (let y = 0; y < n; y++) {
      const wide = (broad && y < 3) || (round && y > 1 && y < n - 2) ? 1 : 0;
      const ww = y === 0 ? w - 2 : w + wide * 2;
      const pad = (w + 2 - ww) / 2;
      let r = ".".repeat(Math.max(0, pad));
      for (let x = 0; x < ww; x++) {
        let c = "T";
        if (!dress && y >= n - 2) c = x === ww - 1 ? "l" : "L";
        else if (!dress && y === n - 3) c = "K";
        else if (dress && y === n - 1) c = "K";
        else if (y === 0 && !back && Math.abs(x - (ww - 1) / 2) < 1) c = "S";
        else if (x === ww - 1) c = "t";
        else if (back && Math.abs(x - (ww - 1) / 2) < 0.6 && y > 0) c = "t";
        r += c;
      }
      r += ".".repeat(Math.max(0, pad));
      out.push(r);
    }
    return out;
  }
  function skirtRows(view, n, w) {
    const out = [];
    for (let y = 0; y < n; y++) {
      const ww = (view === "side" ? 8 : w) + Math.floor(y / 2), last = y === n - 1;
      let r = "";
      for (let x = 0; x < ww; x++) r += last ? (x % 2 ? "t" : "T") : x === ww - 1 || (view === "side" && x === 0) ? "t" : "T";
      out.push(r);
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------- the spec
  function specFor(doc0) {
    if (doc0?.wear && Object.keys(doc0.wear).length && V.GearKit) return V.GearKit.spec2d(doc0);   // (worn gear, creator C9: shared/village-gear.js)
    const H = V.Humanoid, doc = H ? H.normalise(doc0) : doc0;
    const fam = doc0.twin2d?.spec && FAM[doc0.twin2d.spec];
    if (fam) return root.OldNPC?.[fam] ?? null;
    const b = doc.body, m = H ? H.measures(b) : null, B0 = root.Pip?.Rig?.BODY0;
    const legK = m && B0 ? m.pelvisY / B0.pelvisY : 1, torK = m && B0 ? m.neckY / B0.neckY : 1, wK = m && B0 ? m.shoulderX / B0.shoulderX : 1;
    const dress = (doc.palette?.under ?? (b.type === "feminine" && b.age !== "child" ? "shift" : "tunic")) === "shift";
    const legLen = clamp(R((dress ? 7 : 6) * legK), 4, 9);
    const tn = clamp(R((dress ? 6 : 8) * torK), 5, 10);
    const w = clamp(2 * R(5 * wK), 8, 12);
    // colours: 3D ramps → 2D flat + shade (light and base → flat, shadow and deep → shade; plan §9.1)
    const skin = H?.SKINS[b.skin]?.tones ?? (/^#/.test(b.skin ?? "") ? H?.ramp(b.skin) : null) ?? ["#ffdcc0", "#f5bc93", "#d98d74", "#9c5560"];
    const hair = doc.hair?.colour ?? "#7a4a2a", cl = (k, d) => { const v = doc.palette?.[k] ?? d; return H?.CLOTH[v] ?? (/^#/.test(v) ? v : d); };
    const top = cl("top", "#e2d4b0"), bottom = cl("bottom", "#7c6a58"), shoes = cl("shoes", "#6a4430"), belt = cl("belt", "#6e4c34");
    const beardC = doc.face?.facialHair === "grandpip" ? doc.face.beardColour ?? "#f4f1ea" : hair;
    const pal = { S: mix(skin[1], skin[0], 0.25), s: skin[2], z: mix(skin[2], skin[3], 0.35), H: hair, h: mix(hair, "#2a1c3a", 0.32), W: beardC, w: mix(beardC, "#2a1c3a", 0.22), b: mix(hair, "#2a1c24", 0.35),
      T: top, t: mix(top, "#3a2440", 0.3), L: bottom, l: mix(bottom, "#2a1c3a", 0.32), K: belt, F: shoes, f: mix(shoes, "#1d1630", 0.35), Q: "#efe8d8", q: "#cfc4b0",
      E: "#2a1c24", M: "#7c2d3c", B: "#f08a8a", N: "#ee7a86", I: doc.face?.eyeColour ?? "#5a3a2a", y: mix(skin[1], hair, 0.4), R: "#c4524e", G: "#e8c45a", P: "#ff8ab0", O: "#764a2e" };
    // (regions recoloured by hand in the Character Editor, C8.3: the 3D material → its 2D letters, flat + shade)
    const R2 = { huTop: "Tt", huTopDk: "t", huBottom: "Ll", huBottomDk: "l", huShoes: "Ff", huBelt: "K", huStock: "Qq" };
    for (const [mat, hex] of Object.entries(doc.palette?.regions ?? {})) { const ls = R2[mat]; if (!ls || !/^#[0-9a-f]{6}$/i.test(hex)) continue; const r = H?.ramp(hex) ?? [hex, hex, hex, hex]; if (ls.length === 2) { pal[ls[0]] = mix(r[1], r[0], 0.2); pal[ls[1]] = r[2]; } else pal[ls] = ls === "t" ? r[2] : r[1]; }
    // (the 2D twin edited or rerolled on its own, creator C10 / §5.4: its own colours for some letters, over the derived ones)
    for (const [k, hex] of Object.entries(doc0.twin2d?.pal ?? {})) if (k in pal && /^#[0-9a-f]{6}$/i.test(hex)) pal[k] = hex;
    const hF = headRows("front", doc), hS = headRows("side", doc), hB = headRows("back", doc);
    const tall = ["big", "round", "kind"].includes(doc.face?.eyes) && !hF.beard;
    // the head sits so its chin is just above the collar (as Mom's: neck 3 for a 9-row face)
    const neck = (h) => h.chin + 4 - h.rows.length;
    const spec = {
      id: "h:" + (doc.id ?? "anon"), legLen, seatH: clamp(R(5 * legK), 4, 6), dress, neck: neck(hF), headOx: PAD, tallEyes: tall, beard: hF.beard, pal,
      headF: hF.rows, headS: hS.rows, headB: hB.rows,
      eyesF: hF.eyes, mouthF: hF.mouth, eyeS: hS.eyes[0], mouthS: hS.mouth,
      cheekF: doc.face?.blush ? [[1 + PAD, 7 + hF.dy], [8 + PAD, 7 + hF.dy]] : undefined, cheekS: doc.face?.blush ? [7 + PAD, 7 + hS.dy] : undefined,
      torsoF: torsoRows("front", doc, dress, tn, w), torsoS: torsoRows("side", doc, dress, tn, w), torsoB: torsoRows("back", doc, dress, tn, w),
      sleeve: ["T", "t"], hand: ["S", "s"], leg: dress ? ["Q", "q"] : ["L", "l"], shoe: ["F", "f"],
      like: H?.likeOf(doc) ?? "mom", src: doc.id ?? null,
      age: b.age ?? "adult", hairStyle: doc.hair?.style ?? null,   // (C13: children on Pip's grid; the seated stance by body)
    };
    if (b.age === "child") { spec.grid = "pip"; spec.pipPal = pipPalOf(pal); }
    // (the three views' heads differ in rows above the skull: keep their skulls level by padding them to one top)
    const dyMax = Math.max(hF.dy, hS.dy, hB.dy);
    for (const [k, h] of [["headF", hF], ["headS", hS], ["headB", hB]]) if (h.dy < dyMax) spec[k] = [...Array(dyMax - h.dy)].map(() => ".".repeat(h.rows[0].length)).concat(h.rows);
    const shift = (pt, h) => [pt[0], pt[1] + dyMax - h.dy];
    spec.eyesF = hF.eyes.map((e) => shift(e, hF)); spec.mouthF = shift(hF.mouth, hF); spec.eyeS = shift(hS.eyes[0], hS); spec.mouthS = shift(hS.mouth, hS);
    if (spec.cheekF) { spec.cheekF = spec.cheekF.map((c) => [c[0], c[1] + dyMax - hF.dy]); spec.cheekS = [spec.cheekS[0], spec.cheekS[1] + dyMax - hS.dy]; }
    spec.neck = hF.chin + (dyMax - hF.dy) + 4 - spec.headF.length;
    spec.skullDy = dyMax;   // (the skull's top row in the head rows: where 2D head gear sits, creator C9)
    if (dress) { const sn = 8; spec.skirtF = skirtRows("front", sn, w + 1); spec.skirtS = skirtRows("side", sn - 1, 8); spec.skirtB = skirtRows("back", sn, w + 1); }
    spec.anchors = anchors(spec);
    // (paint on the body, C8.3: art3d/humanoid-paint.js bakes it into the head and torso rows, when loaded)
    if (V.HumanoidPaint?.painted(doc0)) return V.HumanoidPaint.bake2d(spec, doc0);
    return spec;
  }
  // where things are on the standing body, per view, in the 32 × 40 cell (feet at 16, 37): for 2D gear overlays (C9)
  function anchors(S) {
    const FY = 37, cx = 16, hipY = FY - S.legLen, waistY = S.dress ? hipY - 1 : hipY;
    const out = {};
    for (const view of ["front", "side", "back"]) {
      const torso = view === "side" ? S.torsoS : view === "back" ? S.torsoB : S.torsoF, tH = torso.length, tW = torso[0].length;
      const top = S.dress ? waistY - tH + 1 : hipY - tH + 1, head = view === "side" ? S.headS : view === "back" ? S.headB : S.headF;
      const hx0 = (view === "side" ? cx - 6 : cx - 5) - (S.headOx ?? 0), hy0 = top - head.length + 3 - (S.neck ?? 0);
      const tx0 = view === "side" ? cx - 4 : cx - Math.floor(tW / 2);
      out[view] = { head: { x: hx0, y: hy0, w: head[0].length, h: head.length }, neck: { x: cx, y: top }, shoulders: view === "side" ? [[cx, top + 1]] : [[tx0 - 1, top + 1], [tx0 + tW, top + 1]],
        torso: { x: tx0, y: top, w: tW, h: tH }, hip: { y: hipY }, hands: view === "side" ? [[cx + 1, top + 8]] : [[tx0 - 1, top + 8], [tx0 + tW, top + 8]], feet: [[cx - 2, FY], [cx + 2, FY]] };
    }
    return out;
  }

  // ---------------------------------------------------------------------------------------------- a child on Pip's grid (C13)
  // Pip's own colours (art2d/pip-art.js BODY and the peasant outfit) → the child's: the skin, the hair, the tunic (the patch
  // goes: it's Pip's), the rope belt in the child's belt colour, the trousers and the shoes. The ink and the eyes stay.
  function pipPalOf(pal) {
    return { S: pal.S, s: pal.s, z: pal.z, H: pal.H, h: pal.h, g: mix(pal.H, "#ffffff", 0.22), T: pal.T, t: pal.t, u: mix(pal.t, "#2a1c24", 0.25), P: pal.T, p: pal.t,
      R: pal.K, K: mix(pal.K, "#2a1c24", 0.3), L: pal.L, l: pal.l, F: pal.F, f: pal.f };
  }
  // the family's act names → Pip's 2D poses (the closest of his drawings)
  const PIP_ACT = { stand: "idle", idle: "idle", walk: "walk", run: "run", trot: "run", hurry: "run", strut: "walk", tiptoe: "tiptoe", talk: "idle", listen: "idle", wave: "wave", call: "wave", laugh: "laugh", chuckle: "laugh",
    clap: "celebrate", cheer: "celebrate", proud: "proud", jig: "f_jig", yawn: "i_eyerub", sigh: "e_tired", tired: "e_tired", sad: "e_sad", cry: "e_cry", happy: "e_happy", angry: "e_angry", scold: "e_angry",
    surprised: "e_excited", startle: "e_excited", love: "shy", shy: "shy", think: "think", admire: "lookAround", gaze: "lookAround", cough: "pant", eat: "eatPie", taste: "eatFruit", sitDown: "sitDown", standUp: "standUp", sleep: "sleep", give: "pickup", reach: "pickup" };
  const FACE = { happy: "happy", smile: "happy", content: "happy", excited: "excited", surprised: "excited", sad: "sad", tired: "tired", sleepy: "tired", angry: "angry", grumpy: "angry", cry: "cry" };
  const PIP_DIR = { S: "down", N: "up", E: "right", SE: "right", NE: "right", W: "left", SW: "left", NW: "left" };
  const pgCache = new Map();
  const hexInt = (h) => parseInt(String(h).slice(1, 7), 16);
  function pipGrid(spec, n) {
    const A2 = root.Art2D; if (!A2?.POSES || !spec?.pipPal) return null;
    const seated = Boolean(n.seated) || n.act === "sit";
    let name = seated ? (n.act === "sitDown" ? "sitDown" : n.act === "standUp" ? "standUp" : "sitIdle") : PIP_ACT[n.act] ?? "idle";
    if (!A2.POSES[name]) name = "idle";
    const cnt = A2.frameCount(name); let T = 0; for (let k = 0; k < cnt; k++) T += A2.durOf(name, k);
    const gaitPose = name === "walk" || name === "run" || name === "tiptoe", oneShot = n.actDur > 0 && !gaitPose;
    const prog = gaitPose ? ((n.gait ?? n._gaitFb ?? (n.actT ?? 0) * 0.9) % 1 + 1) % 1 : oneShot ? Math.min(0.999, n.k ?? 0) : (((n.actT ?? 0) * 1000) % T) / T;
    let i = cnt - 1, acc = 0; for (let k = 0; k < cnt; k++) { acc += A2.durOf(name, k); if (prog * T < acc) { i = k; break; } }
    const dir = PIP_DIR[n.look ?? n.dir ?? "S"] ?? "down";
    const mood = FACE[n.face] ?? "neutral", talking = Boolean(n.mouth) && n.face !== "sleep";
    const face = A2.faceFor(name, i, mood, Boolean(n.blink), talking);
    // (worn gear on a child, wave G1: shared/village-gear.js gives the spec Pip's own wear map, so Pip's 2D overlays draw it)
    const wear = spec.pipWear && Object.keys(spec.pipWear).length ? spec.pipWear : null;
    const key = (spec.key ?? spec.id) + "|" + name + "|" + dir + "|" + i + "|" + face + (wear ? "|" + JSON.stringify(wear) : "");
    let hit = pgCache.get(key); if (hit) return hit;
    const src = A2.getFrameX(name, dir, i, face, "", wear ? { wear, sway: 0 } : {}); if (!src) return null;
    const c = root.document.createElement("canvas"); c.width = src.width; c.height = src.height; if (src.padTop) c.padTop = src.padTop;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(src, 0, 0);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data, map = new Map();
    for (const [k, hex] of Object.entries(spec.pipPal)) { const from = A2.C(k); if (typeof from === "string" && from[0] === "#" && hex) map.set(hexInt(from), hx(hex)); }
    for (let q = 0; q < d.length; q += 4) { if (!d[q + 3]) continue; const to = map.get((d[q] << 16) | (d[q + 1] << 8) | d[q + 2]); if (to) { d[q] = to[0]; d[q + 1] = to[1]; d[q + 2] = to[2]; } }
    hairExtras(im, spec, dir);
    g.putImageData(im, 0, 0);
    hit = { c, ax: 16, ay: 29 + (src.padTop || 0), pipGrid: true };
    pgCache.set(key, hit); if (pgCache.size > 1500) pgCache.delete(pgCache.keys().next().value);
    return hit;
  }
  // the child's own hairstyle on Pip's head: found by its hair pixels (wherever the pose put the head), drawn round them
  function hairExtras(im, spec, dir) {
    const st = spec.hairStyle, H2 = HAIR2[st]; if (!H2) return;
    const W = im.width, Hh = im.height, d = im.data, Hc = hx(spec.pal.H), hc = hx(spec.pal.h), ink = hx("#2a1c24");
    const isHair = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= Hh) return false; const q = (y * W + x) * 4; return d[q + 3] && ((d[q] === Hc[0] && d[q + 1] === Hc[1] && d[q + 2] === Hc[2]) || (d[q] === hc[0] && d[q + 1] === hc[1] && d[q + 2] === hc[2])); };
    let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (isHair(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return;
    const add = [], put = (x, y, dark) => add.push([x, y, dark]);
    const side = dir === "left" || dir === "right", back = dir === "up", nape = side ? (dir === "right" ? x0 : x1) : null, out = dir === "right" ? -1 : 1;
    if (H2.pigtails || H2.braid === "two") {
      const long = H2.braid ? 6 : 3;
      const tails = side ? [nape + out * 2] : [x0 - 2, x1 + 1];
      for (const tx of tails) for (let y = y0 + 3; y < y0 + 3 + long; y++) { put(tx, y, false); if (!H2.braid) put(tx + 1, y, true); }
    }
    if (H2.braid === "back" && (back || side)) for (let y = y1 + 1; y < y1 + 6; y++) put(back ? Math.round((x0 + x1) / 2) : nape + out, y, y % 2 === 0);
    if (H2.long) for (let y = y0 + 3; y < y0 + 3 + Math.min(8, H2.long + 2); y++) { if (side) put(nape + out, y, true); else { put(x0 - 1, y, false); put(x1 + 1, y, true); if (back) for (let x = x0; x <= x1; x++) if (y > y1) put(x, y, x > x1 - 2); } }
    if (H2.tail || H2.queue) { if (back) for (let y = y1 + 1; y < y1 + 5; y++) put(Math.round((x0 + x1) / 2), y, true); else if (side) for (let y = y0 + 2; y < y0 + 7; y++) put(nape + out * 2, y, y > y0 + 4); }
    if ((H2.bun && !(H2.bun === "low" && !back && !side)) || H2.knot) { const cx = side ? nape + out : Math.round((x0 + x1) / 2); for (const [dx, dy] of H2.bun === "low" ? [[0, 3], [1, 3], [0, 4], [1, 4]] : [[-1, -1], [0, -1], [1, -1], [0, -2], [-1, -2], [1, -2]]) put(cx + dx, y0 + dy, dx > 0); }
    if (H2.bumps || H2.vol) for (let x = x0 + 1; x < x1; x += 2) put(x, y0 - 1, x > x1 - 2);
    if (H2.spikes) for (let x = x0 + 1; x < x1; x += 2) { put(x, y0 - 1, false); put(x, y0 - 2, x > x1 - 3); }
    // draw them, with the 2D ink round what's new
    const filled = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= Hh) return true; return d[(y * W + x) * 4 + 3] > 0; };
    const set = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= Hh) return; const q = (y * W + x) * 4; d[q] = c[0]; d[q + 1] = c[1]; d[q + 2] = c[2]; d[q + 3] = 255; };
    const fresh = [];
    for (const [x, y, dark] of add) { if (x < 0 || y < 0 || x >= W || y >= Hh) continue; if (!filled(x, y)) { set(x, y, dark ? hc : Hc); fresh.push([x, y]); } }
    for (const [x, y] of fresh) for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!filled(x + ex, y + ey)) set(x + ex, y + ey, ink);
  }

  // ---------------------------------------------------------------------------------------------- drawing
  const register = (id, spec) => root.OldNPC?.register(id, spec);
  // one 2D frame: the character's spec with the acts of the set it borrows (Mom's or GrandPip's), as OldNPC draws them
  function frame(doc, o = {}) {
    const ON = root.OldNPC, H = V.Humanoid; if (!ON) return null;
    const spec = o.spec ?? specFor(doc);
    if (o.tpose || o.act === "tpose") {
      const dir = o.dir ?? "S", view = { S: "front", N: "back", E: "side", W: "side", SE: "front", SW: "front", NE: "back", NW: "back" }[dir], mirror = dir === "W" || dir === "SW" || dir === "NW";
      const g = ON.renderHuman(spec, view, { aR: [0, 0, 7], aL: [0, 0, 7], fR: [0, 0, -1], fL: [0, 0, 1] }, "neutral");
      return { c: root.toCanvas(g, mirror && view === "side"), ax: 16, ay: 37 };
    }
    const n = H ? H.npcFor(doc, o.act ?? "stand", o) : { id: spec.like, act: o.act ?? "stand", actT: o.t ?? 0, k: 0, dir: o.dir ?? "S", face: "neutral" };
    // (the same act names as 3D: Village.Humanoid.pose's aliases)
    // (sitting: through GrandPip's seated acts, as the cast does; OldNPC gives a body that isn't GrandPip-like its own
    // upright stance there, creator C13, and a child sits on Pip's grid)
    if (o.act === "sit") { n.id = "grandpip"; n.act = "sit"; n.seated = true; }
    if (o.act === "idle") n.act = "stand";
    return ON.frame({ ...n, spec });
  }
  V.Humanoid2D = { specFor, anchors, register, frame, pipGrid, pipPalOf, HAIR2, FRONT, SIDE, PAD };
})(typeof window !== "undefined" ? window : globalThis);
