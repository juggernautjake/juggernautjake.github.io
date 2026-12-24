// The homestead's scenery in the new (3D-rig) style: shaded 3-tone pixel art with a 1px dark outline, matching the
// rig's characters. Painted once into canvases where it can be (the cottage, the trees' layers, the props) and drawn
// with a little life every frame (the rocking chair, swaying trees and flowers, the fire, the laundry, the lantern).
//   const sc = Pip.Scenery3D.create(L)   → painters keyed by what they draw; see render3d.js for how they're placed
// Scale pass (Oct 2026): everything is built from the layout (L.door.z0/z1, the windows, the walls), sized to the people
// (Mom ≈ 42 px): a 55 px door, a 70 px ground floor, big windows you can see into. The rooms behind the windows are
// painted here too (room / gpRoom / bedroom / loft): see tools/scale-spec.md, "The inside of the house".
(function (root) {
  "use strict";
  const Pip = root.Pip;
  const canvasOf = Pip.Props.canvas;
  const toC = (P) => { const c = document.createElement("canvas"); c.width = P.w; c.height = P.h; const x = c.getContext("2d"), id = x.createImageData(P.w, P.h); new Uint32Array(id.data.buffer).set(P.px); x.putImageData(id, 0, 0); return c; };
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const sin = Math.sin;
  const C = {
    plaster: ["#fff6e2", "#f0e0bf", "#d4bf98", "#a8916c"], timber: ["#9a6644", "#7a4c30", "#583420", "#3a2016"], stone: ["#c8c4cc", "#a29ea8", "#7c7884", "#56525e"],
    thatch: ["#f4d88c", "#ddb866", "#b48a46", "#7e5c2e"], thatchDk: ["#c49a52", "#a07a3c", "#7a5a2c", "#4e3a1e"],
    wood: ["#d8a066", "#b47c46", "#8a5a30", "#5e3a1e"], plank: ["#caa070", "#a87e52", "#80603c", "#563e26"], roomDk: "#3a2430", room: "#5a3a3a",
    leaf: ["#b6e07a", "#86c056", "#5c9a44", "#3a6c38"], leafDk: ["#6aa84a", "#4c8a3c", "#356a34", "#24482c"], bark: ["#9a7454", "#7a5a40", "#5a402e", "#3c2a20"],
    appleLeaf: ["#a8dc78", "#78b852", "#549440", "#386836"], pearLeaf: ["#bce088", "#8ec460", "#649e48", "#40703a"],
    soil: ["#8a6448", "#6e4c36", "#523828"], shutter: ["#7cb0c8", "#5a90ac", "#406e88", "#2a4a60"], door: ["#a8744a", "#8a5a36", "#6a4026", "#462818"],
    glow: "#ffd27a", out: "#1d1630",
  };
  // (2026-10-10) the seasons' trees, bushes and garden (the calendar's season, Village.Seasons.trees(): null while no
  // look is set up, and then nothing here is used). A copy of these colours lives in art2d/env-art.js: keep them the same.
  //   spring  fresh green, blossom (heavy on the fruit trees and the bushes, a few pale catkins on the oaks)
  //   autumn  gold, orange and red blobs; a few leaves falling (the renderers draw those)
  //   winter  bare branches with snow along their tops; the bushes bare twigs under a cap of snow; the garden under snow
  const SEASON_C = {
    spring: { leaf: ["#caee98", "#9ed672", "#70b450", "#4a8c40"], leafDk: ["#88c262", "#66a44c", "#4a843e", "#305e30"], bloom: { oak: ["#f6f8d4", "#e6eea6"], apple: ["#ffffff", "#ffd4e2", "#f6a6c6"], pear: ["#ffffff", "#f6f4e6", "#e8f0d0"], bush: ["#ffffff", "#ffd4e2", "#f6a6c6", "#fff0a0"] } },
    autumn: { sets: [["#ffd86a", "#f0b23a", "#c8862a", "#8a5a22"], ["#ffb262", "#e8823a", "#b8582a", "#7a3a20"], ["#f48c6a", "#d4523a", "#a23630", "#6a2628"]], leafDk: ["#c8862a", "#a0622a", "#784424", "#4c2c1e"] },
    winter: { twig: ["#a08a6c", "#7e6a52", "#5e4e3e", "#3e3428"], snow: ["#f6f9fc", "#dce6ee"] },
    garden: { spring: ["#ffd4e2", "#fff4c0", "#e0f4b8", "#d8ccff"], autumn: ["#c8843a", "#a85a2a", "#d8b060", "#8a4a2a"] },
  };
  const SEASONS3 = ["spring", "autumn", "winter"];
  // (2026-10-10) winter's snow on the roofs (Village.Seasons.capLayer's fill): the thatch's straw and moss (the cottage's
  // TH and MOSS below) and the dog house's shingles and ridge, covered whole; every other top edge gets a cap
  const SNOW_FILL = { thatch: ["#f6dc96", "#e2bc6a", "#bf954c", "#86622e", "#9ab85a", "#78964a"], dog: ["#c8604a", "#a04434", "#dc7a62", "#a84836", "#7e3024", "#ecdcbc"] };
  // shade helper for a painter ellipse: light from the upper left
  const sh3 = (pal) => (dx, dy) => (dx < -0.3 && dy < -0.15 ? pal[0] : dx > 0.45 || dy > 0.5 ? pal[2] : pal[1]);
  // Biscuit's dog house (L.dogHouse), painted in 3D px by BOTH styles from this same painter and palette (a copy lives in
  // art2d/env-art.js and art3d/scenery3d.js: keep them the same). A front-gabled wooden kennel 40 wide, 22 to the eaves,
  // 32 to the ridge, its red shingled roof seen running back from the gable under a cream bargeboard; plank walls between
  // corner posts; the arched doorway (18 × 20, the top a half-circle) dark inside, his red-checked blanket and straw on the
  // floor; a white bone painted on the gable. 50 × 44, anchored at the middle of the front wall's foot (25, 42). set(x, y, c)
  const DOGHOUSE_PAL = { wallL: "#dcb27e", wall: "#c49762", wallD: "#9c7044", seam: "#7a5232", post: "#a8763f", postD: "#80562c", sill: "#6a4428",
    gable: "#d2a26c", gableSeam: "#a87a4a", roofL: "#c8604a", roofLs: "#a04434", roofHi: "#dc7a62", roofR: "#a84836", roofRs: "#7e3024", ridge: "#ecdcbc",
    trimL: "#fff4dc", trim: "#f0e0c0", trimD: "#c0a87c", doorTrim: "#8a5a30", doorTrimL: "#a87444",
    inside: "#2a1820", insideL: "#36222c", insideD: "#1c1016", blanket: "#c84a4a", cream: "#f2e2c8", blanketDk: "#7a3036", creamDk: "#8e7c68", straw: "#e6c870", strawDk: "#a88a48",
    bone: "#fffaf0", boneD: "#d8ccb0" };
  function paintDogHouse(set, C = DOGHOUSE_PAL) {
    const B = 42, cx = 25, hh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    const edge = (dx) => 10 + 12 * Math.abs(dx) / 22.5;                                  // the bargeboard's lower edge (row)
    const inDoor = (dx, z, r) => Math.abs(dx) < r && (z < 11 || dx * dx + (z - 11) * (z - 11) < r * r);
    for (let y = 0; y < 44; y++) for (let x = 0; x < 50; x++) {
      const dx = x + 0.5 - cx, ax = Math.abs(dx), z = B - y + 0.5, e = edge(dx), left = dx < 0;
      let c = null;
      if (ax <= 22.5 && y >= e - 9 && y < e - 2) {                                        // the roof: shingle courses, the ridge cap
        const j = e - y - 2, course = Math.floor(j / 2.5), seam = j - course * 2.5 < 1 || (x + course * 2) % 5 === 0;
        c = ax < 1.5 ? C.ridge : left ? (seam ? C.roofLs : course >= 2 ? C.roofHi : C.roofL) : (seam ? C.roofRs : C.roofR);
      } else if (ax <= 22.5 && y >= e - 2 && y <= e + 0.5) c = y < e - 1 ? C.trimL : y < e ? C.trim : C.trimD;   // the bargeboard
      else if (ax <= 20 && y > e + 0.5 && z >= 21.5) {                                    // the gable: upright boards, the bone
        const bone = (ax < 4.5 && (y === 15 || y === 16)) || (ax >= 4.5 && ax < 6.5 && y >= 14 && y <= 17 && !(ax >= 5.5 && (y === 15 || y === 16)));
        c = bone ? (y >= 16 ? C.boneD : C.bone) : x % 4 === 0 ? C.gableSeam : C.gable;
      } else if (ax <= 20 && z > 0 && z < 21.5) {                                         // the front wall
        if (inDoor(dx, z, 9)) {                                                           // the doorway: his blanket, straw, the dark inside
          const chk = (Math.floor((dx + 9) / 3) + Math.floor(z / 2)) % 2 === 1, n = hh(x, y);
          if (z < 2.5) c = chk ? C.blanket : C.cream;
          else if (z < 9) c = n < 0.22 ? C.straw : n < 0.4 ? C.strawDk : z < 5 ? (chk ? C.blanketDk : C.creamDk) : (n < 0.6 ? C.strawDk : C.insideL);
          else c = z > 16 ? C.insideD : Math.floor(z) % 4 === 0 ? C.insideL : C.inside;
        } else if (inDoor(dx, z, 10.5)) c = left ? C.doorTrimL : C.doorTrim;   // its frame
        else if (ax > 18) c = (ax > 19 ? C.postD : C.post);                               // the corner posts
        else if (z < 1.5) c = C.sill;
        else if (z > 20.5) c = C.wallD;                                                   // (the shade under the eaves)
        else { const fz = Math.floor(z); c = fz % 4 === 3 ? C.seam : hh(Math.floor(x / 6), fz >> 2) > 0.8 && x % 6 === 0 ? C.seam : fz % 4 === 2 ? C.wallL : hh(x, fz) > 0.93 ? C.wallD : C.wall; }
      }
      if (c) set(x, y, c);
    }
    for (const [px, py] of [[6, 24], [6, 33], [43, 24], [43, 33]]) set(px, py, C.seam);    // nail heads on the posts
  }

  function create(L) {
    const H0 = L.house, X0 = H0.x0 - 8;           // the cottage canvas: its left edge in world x
    const BELOW = Math.ceil(L.steps.y1 - H0.front) + 2;   // rows under the front-wall line (porch + steps)
    const roofTop = H0.wall1 + H0.wall2 + H0.roof + 12;
    const TOP = Math.ceil(Math.max(roofTop + 8, L.chimney.z + (H0.front - L.chimney.y) + 4));   // rows above it (to the chimney top)
    const HW = Math.ceil(H0.x1 - H0.x0) + 16, HH = TOP + BELOW;
    const base = TOP;                              // canvas row of the front-wall line at ground level
    const cx = (wx) => Math.round(wx - X0), cyAt = (wy, z) => Math.round(base + (wy - H0.front) - z);
    const W0 = H0.x1 - H0.x0, at = (u) => H0.x0 + W0 * u;      // a point along the front wall (0 = left end, 1 = right)
    const D0 = L.door.z0 ?? 5, D1 = L.door.z1 ?? 31;

    // ---------------------------------------------------------------------------------------------- the cottage
    // a little seeded random for the painting (the cottage looks the same every time)
    let seed = 7; const R0 = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const WOOD = { beam: ["#b07a52", "#8a5a38", "#6a4228", "#45281a"], plank: ["#d8ae7c", "#b88a58", "#93683e", "#5e3f24"], door: ["#b47e4e", "#94603a", "#724628", "#4a2c1a"], post: ["#c8945e", "#a2703e", "#7a5028", "#4e3218"] };
    // a beam or board with real grain: a lit top/left bevel, a dark bottom/right edge, wavy grain streaks, now and then a knot
    function grain(P, x0, y0, w, h, pal, vertical = false, knots = true) {
      const sd = R0() * 100;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const a = vertical ? x : y, b = vertical ? y : x, A = vertical ? w : h;
        let col = pal[1];
        const wave = Math.sin(b * 0.23 + a * 1.7 + sd) + Math.sin(b * 0.071 + sd * 2);
        if (Math.abs(wave) < 0.18) col = pal[2]; else if (wave > 1.35) col = pal[0];
        if (a === 0) col = pal[0]; if (a === A - 1) col = pal[3]; if (a === A - 2 && A > 3) col = col === pal[0] ? pal[1] : pal[2];
        P.set(x0 + x, y0 + y, col);
      }
      if (knots && (vertical ? h : w) > 14) for (let k = 0; k < Math.floor((vertical ? h : w) / 22) + (R0() < 0.5 ? 1 : 0); k++) {
        const kx = vertical ? x0 + Math.floor(w / 2) : x0 + 4 + Math.floor(R0() * (w - 8)), ky = vertical ? y0 + 4 + Math.floor(R0() * (h - 8)) : y0 + Math.floor(h / 2);
        P.set(kx, ky, pal[3]); P.set(kx + (vertical ? 0 : 1), ky + (vertical ? 1 : 0), pal[2]); P.set(kx - (vertical ? 0 : 1), ky - (vertical ? 1 : 0), pal[0]);
      }
    }
    // fieldstone: irregular stones, each shaded from the upper left, set in pale mortar
    function stones(P, x0, y0, w, h, row = 4) {
      const MOR = "#8e8a94";
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) P.set(x0 + x, y0 + y, MOR);
      for (let y = 0; y < h; y += row) {
        let x = -Math.floor(R0() * 4);
        while (x < w) {
          const sw = 5 + Math.floor(R0() * 6), sh = row - 1, tone = Math.floor(R0() * 3);
          for (let j = 0; j < sh; j++) for (let i = 0; i < sw - 1; i++) {
            const X = x0 + x + i, Y = y0 + y + j; if (X < x0 || X >= x0 + w || Y >= y0 + h) continue;
            if ((i === 0 && j === 0) || (i === sw - 2 && j === sh - 1)) continue;        // rounded corners
            P.set(X, Y, j === 0 || i === 0 ? C.stone[0] : j === sh - 1 || i === sw - 2 ? C.stone[2] : [C.stone[1], "#b4b0ba", "#98949e"][tone]);
          }
          x += sw;
        }
      }
    }
    const WINDOWS = [L.window, L.gpWindow, L.upWindow, L.loftWindow].filter(Boolean);
    const cottage = (() => {
      const P = canvasOf(HW, HH);
      const xL = cx(H0.x0), xR = cx(H0.x1);
      const z1 = H0.wall1, z2 = H0.wall1 + H0.wall2;
      const y1 = cyAt(H0.front, z1), y2 = cyAt(H0.front, z2), yG = cyAt(H0.front, 0);
      // ---- plaster: warm, softly mottled, with shade under the jetty and the eaves
      const PL = ["#fff4dc", "#f2e2c0", "#dcc7a0", "#b9a27c"];
      const plaster = (xa, xb, ya, yb) => { for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const n = Math.sin(x * 0.9 + y * 1.7) + Math.sin(x * 0.31 - y * 0.53) * 1.3, d = y - ya; let col = n > 1.6 ? PL[0] : n < -1.7 ? PL[2] : PL[1]; if (d < 4) col = d < 1 ? PL[3] : PL[2]; if ((x * 13 + y * 7) % 97 === 0) col = PL[2]; P.set(x, y, col); } };
      plaster(xL, xR, y1 + 1, yG);
      plaster(xL - 3, xR + 3, y2 + 1, y1);
      // a few hairline cracks (old houses settle)
      for (const [x, y, n] of [[xL + 16, y1 + 16, 6], [xR - 24, y2 + 10, 5], [cx(at(0.55)), y1 + 30, 5]]) for (let i = 0; i < n; i++) P.set(x + i % 2, y + i, PL[3]);
      // ---- the stone footing
      stones(P, xL, yG - 8, xR - xL + 1, 9, 4);
      // ---- the timber frame (grained beams): corner posts, studs by the openings, the jetty beam (end grain showing), braces
      const vbeam = (wx0, ya, yb, w = 4) => grain(P, wx0, ya, w, yb - ya + 1, WOOD.beam, true);
      const hbeam = (xa, xb, y, h = 4) => grain(P, xa, y, xb - xa + 1, h, WOOD.beam, false);
      vbeam(xL, y1, yG - 8, 4); vbeam(xR - 3, y1, yG - 8, 4);
      vbeam(xL - 3, y2, y1, 4); vbeam(xR, y2, y1, 4);
      const lowOpen = [L.door, L.window, L.gpWindow].filter(Boolean), upOpen = [L.upWindow, L.loftWindow].filter(Boolean);
      for (const o of lowOpen) for (const wx of [o.x - o.w / 2 - 4, o.x + o.w / 2 + 1]) vbeam(cx(wx), y1 + 3, yG - 8, 3);
      for (const o of upOpen) for (const wx of [o.x - o.w / 2 - 4, o.x + o.w / 2 + 1]) vbeam(cx(wx), y2 + 3, y1 - 1, 3);
      // a mid rail on the ground floor between the openings (a half-timbered look) and studs on the bare stretches
      const gaps = [[H0.x0 + 4, ...lowOpen.map((o) => [o.x - o.w / 2 - 4, o.x + o.w / 2 + 4]).flat(), H0.x1 - 4]].flat();
      const segs = []; const sortedOpen = lowOpen.slice().sort((a, b) => a.x - b.x); let px0 = H0.x0 + 4;
      for (const o of sortedOpen) { segs.push([px0, o.x - o.w / 2 - 4]); px0 = o.x + o.w / 2 + 4; } segs.push([px0, H0.x1 - 4]); void gaps;
      for (const [a, b] of segs) if (b - a > 14) { hbeam(cx(a), cx(b), cyAt(H0.front, z1 * 0.5), 3); if (b - a > 26) vbeam(cx((a + b) / 2) - 1, y1 + 3, yG - 8, 3); }
      hbeam(xL - 4, xR + 4, y1 - 2, 5);                          // the jetty beam
      for (let x = xL - 4; x <= xR + 4; x += 11) { P.set(x, y1 + 4, WOOD.beam[3]); P.set(x + 1, y1 + 4, WOOD.beam[2]); P.set(x, y1 + 5, WOOD.beam[3]); P.set(x + 1, y1 + 5, WOOD.beam[3]); }   // joist ends under it
      hbeam(xL - 4, xR + 4, y2, 4);
      // braces (diagonal, grained) on the upper floor between the windows, and one by the left corner downstairs
      const brace = (xa, ya, xb, yb) => { const n = Math.max(Math.abs(xb - xa), Math.abs(yb - ya)); for (let i = 0; i <= n; i++) { const x = Math.round(xa + (xb - xa) * i / n), y = Math.round(ya + (yb - ya) * i / n); P.set(x, y, i % 5 === 0 ? WOOD.beam[0] : WOOD.beam[1]); P.set(x + 1, y, WOOD.beam[2]); P.set(x + 2, y, WOOD.beam[3]); } };
      const upL = L.upWindow ? L.upWindow.x + L.upWindow.w / 2 + 6 : at(0.3), upR = L.loftWindow ? L.loftWindow.x - L.loftWindow.w / 2 - 8 : at(0.7), mid = (upL + upR) / 2;
      brace(cx(upL), y1 - 4, cx(mid - 2), y2 + 4); brace(cx(mid + 2), y2 + 4, cx(upR), y1 - 4);
      if (L.loftWindow) brace(cx(L.loftWindow.x + L.loftWindow.w / 2 + 6), y1 - 4, cx(H0.x1 - 6), y2 + 4);
      if (L.upWindow) brace(cx(H0.x0 + 6), y2 + 4, cx(L.upWindow.x - L.upWindow.w / 2 - 7), y1 - 4);
      // ---- the thatched roof: rows of straw bundles, each row lapping the one below, drooping edges, a woven ridge, moss
      const eaveY = y2 - 1, ridgeY = cyAt(H0.front, z2 + H0.roof + 12);
      // ---- the kitchen cookstove's stovepipe (L.stovepipe): up from the back slope, so painted before the thatch (the
      // ridge hides its foot); a thin iron pipe with a joint ring, sooty at the top, a little conical cap on two legs
      if (L.stovepipe) {
        const SP = L.stovepipe, px0 = cx(SP.x) - 2, top = cyAt(SP.y, SP.z), IRON = ["#9a96a2", "#6a6672", "#4a4652", "#2e2a34"];
        for (let y = top + 3; y <= ridgeY + 3; y++) { P.set(px0, y, IRON[0]); P.set(px0 + 1, y, IRON[1]); P.set(px0 + 2, y, IRON[2]); P.set(px0 + 3, y, IRON[3]); }
        for (let x = px0 - 1; x <= px0 + 4; x++) { const j = top + 14; P.set(x, j, x < px0 + 1 ? IRON[0] : IRON[2]); P.set(x, j + 1, IRON[3]); }   // the joint ring
        for (let x = px0; x <= px0 + 3; x++) { P.set(x, top + 3, "#3a3238"); P.set(x, top + 4, x < px0 + 2 ? IRON[2] : IRON[3]); }   // soot round the mouth
        P.set(px0, top + 2, IRON[2]); P.set(px0 + 3, top + 2, IRON[3]);                                                        // the cap's legs
        for (let x = px0 - 2; x <= px0 + 5; x++) P.set(x, top + 1, x < px0 + 1 ? IRON[1] : IRON[2]);                            // the cap
        for (let x = px0 - 1; x <= px0 + 4; x++) P.set(x, top, x < px0 + 2 ? IRON[0] : IRON[1]);
        P.set(px0 + 1, top - 1, IRON[1]); P.set(px0 + 2, top - 1, IRON[2]);
      }
      const TH =["#f6dc96", "#e2bc6a", "#bf954c", "#86622e"], MOSS = ["#9ab85a", "#78964a"];
      const roofW = (y) => { const k = (y - ridgeY) / (eaveY + 4 - ridgeY); return Math.round((1 - k) * 22); };
      const LAYER = 7, edge = (x, row) => Math.round(Math.sin(x * 0.55 + row * 2.1) * 0.9 + Math.sin(x * 0.17 + row) * 0.8 + (hash(x, row) > 0.8 ? 1 : 0));
      const mossAt = [[0.18, 2], [0.62, 4], [0.4, 6], [0.82, 3]].map(([u, row]) => ({ x: Math.round(xL + (xR - xL) * u), row, r: 3 }));
      for (let y = ridgeY; y <= eaveY + 6; y++) {
        const inset = roofW(y), xa = xL - 11 + inset, xb = xR + 11 - inset;
        for (let x = xa; x <= xb; x++) {
          const row = Math.floor((y - ridgeY + edge(x, Math.floor((y - ridgeY) / LAYER))) / LAYER), ry = (y - ridgeY + edge(x, row)) - row * LAYER;
          const strand = hash(x, row * 7 + 3), streak = Math.sin(x * 2.3 + row) > 0.55;
          let col = strand > 0.78 ? TH[0] : strand < 0.18 ? TH[2] : TH[1];
          if (streak && ry < LAYER - 2) col = strand > 0.5 ? TH[0] : TH[2];
          if (ry >= LAYER - 2) col = ry === LAYER - 1 ? TH[3] : TH[2];                // the overhang's shadow at the bottom of a layer
          if (ry === 0 && strand > 0.4) col = TH[0];                                  // a sunlit lip
          if (x - xa < 2) col = TH[0]; if (xb - x < 3) col = ry >= LAYER - 2 ? TH[3] : TH[2];
          for (const m of mossAt) if (m.row === row && (x - m.x) ** 2 + ((ry - 2) * 1.6) ** 2 < m.r * m.r * 2.2 && ry < LAYER - 1) col = (x + y) % 3 ? MOSS[0] : MOSS[1];
          if (y > eaveY + 2) col = hash(x, y) > 0.5 ? TH[3] : TH[2];
          P.set(x, y, col);
        }
      }
      // ragged straw ends hanging off the eaves
      for (let x = xL - 11; x <= xR + 11; x++) { const n = hash(x, 5) > 0.55 ? 1 + (hash(x, 9) > 0.7 ? 1 : 0) : 0; for (let i = 1; i <= n; i++) P.set(x, eaveY + 6 + i, i === n ? TH[3] : TH[2]); }
      // the woven ridge cap
      for (let x = xL + 11; x <= xR - 11; x++) { P.set(x, ridgeY - 1, TH[3]); P.set(x, ridgeY, (x % 4 < 2) ? TH[0] : TH[2]); P.set(x, ridgeY + 1, (x % 4 >= 2) ? TH[1] : TH[3]); P.set(x, ridgeY + 2, TH[3]); }
      // ---- the stone chimney (with a cap and soot): a stack up through the roof just in front of the ridge, over the living
      // room's hearth (L.chimney; tools/house-interior.md "Outside ↔ inside"), sitting in the thatch a little way down the
      // front slope, a shadow under it
      const chW = 16, chX = cx(L.chimney.x) - chW / 2, chTop = cyAt(L.chimney.y, L.chimney.z), chBot = ridgeY + 16;
      stones(P, chX, chTop + 3, chW, Math.max(4, chBot - chTop - 3), 4);
      for (let x = chX - 1; x <= chX + chW; x++) { P.set(x, chBot, TH[3]); if (x > chX && x < chX + chW - 1) P.set(x, chBot + 1, TH[2]); }
      for (let x = chX - 2; x < chX + chW + 2; x++) { P.set(x, chTop, C.stone[0]); P.set(x, chTop + 1, C.stone[1]); P.set(x, chTop + 2, C.stone[2]); }
      for (let x = chX + 3; x < chX + chW - 3; x++) P.set(x, chTop - 1, "#3a3238");          // soot at the flue
      // ---- the landing's little window upstairs (L.landingWindow), under the braces' peak: painted glass (too small to see
      // anyone through): the dim landing behind, Grandma's "Home Sweet Home" sampler on its wall, a glint, a frame and a sill
      if (L.landingWindow) {
        const LW = L.landingWindow, a = cx(LW.x - LW.w / 2), b = cx(LW.x + LW.w / 2) - 1, t = cyAt(H0.front, LW.z1), u = cyAt(H0.front, LW.z0);
        for (let y = t; y <= u; y++) for (let x = a; x <= b; x++) P.set(x, y, y > u - 2 ? "#3e2a26" : x % 3 === 0 ? "#4e3830" : "#5c4436");
        for (let y = t + 2; y <= t + 5; y++) for (let x = a + 1; x <= a + 4; x++) P.set(x, y, y === t + 2 || x === a + 1 ? "#a87442" : "#f2e6c8");   // the sampler
        P.set(a + 3, t + 4, "#d8505a"); P.set(b - 1, t + 1, "#e8f4fa"); P.set(b - 2, t + 2, "#cfe4ee"); P.set(b - 1, t + 3, "#cfe4ee");
        const mx = Math.round((a + b) / 2), my = Math.round((t + u) / 2);
        for (let y = t; y <= u; y++) P.set(mx, y, WOOD.beam[2]); for (let x = a; x <= b; x++) P.set(x, my, WOOD.beam[2]);
        grain(P, a - 2, t - 3, b - a + 5, 3, WOOD.beam, false, false);
        for (let y = t; y <= u; y++) { P.set(a - 1, y, WOOD.beam[0]); P.set(b + 1, y, WOOD.beam[3]); }
        grain(P, a - 3, u + 1, b - a + 7, 2, WOOD.plank, false, false);
      }
      // ---- windows and the door: holes (the rooms behind are drawn live), with frames, mullions, sills, flower boxes
      const hole = (wx, w, za, zb) => { for (let y = cyAt(H0.front, zb); y <= cyAt(H0.front, za); y++) for (let x = cx(wx - w / 2); x < cx(wx + w / 2); x++) P.px[y * P.w + x] = 0; };
      const frame = (wx, w, za, zb, box) => {
        const a = cx(wx - w / 2) - 1, b = cx(wx + w / 2), t = cyAt(H0.front, zb) - 1, u = cyAt(H0.front, za) + 1;
        grain(P, a - 2, t - 3, b - a + 5, 4, WOOD.beam, false, false);                          // the head
        for (let y = t; y <= u; y++) { P.set(a, y, WOOD.beam[1]); P.set(a - 1, y, WOOD.beam[0]); P.set(b, y, WOOD.beam[2]); P.set(b + 1, y, WOOD.beam[3]); }
        // the glazing bars: a single cross (big clear panes, so you can see into the room)
        // (the kitchen window's bar sits higher, so Mom's face shows clear in the big lower panes wherever she is in the room)
        const mx = Math.round((a + b) / 2), my = Math.round(t + (u - t) * (wx === L.window.x ? 0.3 : 0.42));
        for (let y = t + 1; y < u; y++) P.set(mx, y, WOOD.beam[2]);
        for (let x = a + 1; x < b; x++) P.set(x, my, WOOD.beam[2]);
        grain(P, a - 3, u, b - a + 7, 3, WOOD.plank, false, false);                            // the sill
        if (box) {
          grain(P, a - 2, u + 3, b - a + 5, 5, WOOD.beam, false, false);                        // the flower box
          for (let x = a - 1; x <= b + 1; x += 2) { const c = ["#ff7a9a", "#ffd24a", "#ffffff", "#b49aff", "#ff9a4a"][Math.floor(hash(x, 3) * 5)]; P.set(x, u + 2, "#5c9a44"); P.set(x + 1, u + 2, "#78b052"); P.set(x, u + 1, c); if (hash(x, 7) > 0.5) { P.set(x, u, c); P.set(x + 1, u + 1, "#4c8a3c"); } }
        }
      };
      for (const w of WINDOWS) { hole(w.x, w.w, w.z0, w.z1); frame(w.x, w.w, w.z0, w.z1, w === L.window || w === L.gpWindow); }
      hole(L.door.x, L.door.w, D0, D1);
      { const a = cx(L.door.x - L.door.w / 2) - 4, b = cx(L.door.x + L.door.w / 2) + 3, t = cyAt(H0.front, D1 + 2);
        grain(P, a - 1, t - 2, b - a + 3, 4, WOOD.beam, false, false);
        grain(P, a, t + 2, 3, cyAt(H0.front, D0) - t - 1, WOOD.beam, true, false); grain(P, b - 2, t + 2, 3, cyAt(H0.front, D0) - t - 1, WOOD.beam, true, false);
        // a horseshoe over the door, for luck
        const hx = Math.round((a + b) / 2), hy = t - 8;
        for (const [dx, dy] of [[-3, 0], [-3, 1], [-3, 2], [-2, 3], [-1, 4], [0, 4], [1, 4], [2, 3], [3, 2], [3, 1], [3, 0]]) P.set(hx + dx, hy + dy, dy >= 3 ? "#7c7884" : "#a29ea8");
        P.set(hx - 3, hy - 1, "#d0ccd6"); P.set(hx + 3, hy - 1, "#d0ccd6"); P.set(hx, hy - 3, "#45281a"); P.set(hx, hy - 2, "#45281a");
        stones(P, a + 2, cyAt(H0.front, D0), b - a - 3, 3, 3);                   // the stone threshold
      }
      // ---- the porch: floorboards (grain, gaps, nail heads, worn lighter toward the door), a fascia board
      const py0 = cyAt(L.porch.y0, L.porch.z), py1 = cyAt(L.porch.y1, L.porch.z), xa = cx(L.porch.x0), xb = cx(L.porch.x1);
      for (let y = py0; y <= py1; y++) {
        const board = Math.floor((y - py0) / 5), ry = (y - py0) % 5;
        for (let x = xa; x <= xb; x++) {
          const wave = Math.sin(x * 0.19 + board * 3.1) + Math.sin(x * 0.05 + board);
          let col = ry === 4 ? WOOD.plank[3] : ry === 0 ? WOOD.plank[0] : Math.abs(wave) < 0.2 ? WOOD.plank[2] : WOOD.plank[1];
          const toDoor = Math.abs(x - cx(L.door.x)) < 9 && ry > 0 && ry < 4; if (toDoor && (x + y) % 2) col = WOOD.plank[0];   // worn
          if ((x - xa + board * 11) % 30 === 0 && ry === 2) col = "#5a5660";                                                          // a nail head
          if (y === py0 || y === py0 + 1) col = WOOD.plank[3];                                                                        // the shadow along the wall
          P.set(x, y, col);
        }
      }
      for (let z = 0; z < L.porch.z; z++) for (let x = xa; x <= xb; x++) { const y = cyAt(L.porch.y1, z); P.set(x, y, z === L.porch.z - 1 ? WOOD.beam[0] : z === 0 ? WOOD.beam[3] : (x % 13 === 0 ? WOOD.beam[3] : Math.sin(x * 0.3 + z) > 0.6 ? WOOD.beam[2] : WOOD.beam[1])); }
      // the steps: two even steps filling the rail's opening (the same rows each: a tread board with a shaded back, grain
      // running along it like the porch boards, a nail at each end and a lit nosing, over a dark riser), stringers down
      // both sides; a spare row at the top is the shadow under the porch's nosing
      {
        const St = L.steps, sx0 = cx(St.x0), sx1 = cx(St.x1), top = cyAt(St.y0, L.porch.z) + 1, bot = cyAt(St.y1, 0);
        const n = 2, per = Math.floor((bot - top + 1) / n), y0 = bot + 1 - per * n;
        const rise = L.porch.z / (n + 1), dep = (St.y1 - St.y0) / n, rr = Math.max(1, Math.round(per * rise / (rise + dep))), tr = per - rr;
        for (let y = top; y < y0; y++) for (let x = sx0; x <= sx1; x++) P.set(x, y, WOOD.plank[3]);
        for (let i = 0; i < n; i++) for (let r = 0; r < per; r++) for (let x = sx0; x <= sx1; x++) {
          const wave = Math.sin(x * 0.19 + i * 3.1) + Math.sin(x * 0.05 + i);
          let col = r >= tr ? (r === per - 1 ? WOOD.plank[3] : WOOD.plank[2]) : r === tr - 1 ? WOOD.plank[0] : r === 0 ? WOOD.plank[2] : Math.abs(wave) < 0.2 ? WOOD.plank[2] : WOOD.plank[1];
          if (r === (tr >> 1) && (x === sx0 + 2 || x === sx1 - 2)) col = "#5a5660";                // the nail heads
          if (x === sx0 || x === sx1) col = WOOD.plank[3];                                         // the stringers
          P.set(x, y0 + i * per + r, col);
        }
      }
      // ---- the woodpile at the porch's left end: split logs stacked, end grain showing rings
      const wpx = cx(H0.x0) - 2, wpy = cyAt(L.porch.y1 + 3, 0);
      for (let r = 0; r < 4; r++) for (let i = 0; i < 4 - r; i++) {
        const lx = wpx + i * 7 + r * 3.5, ly = wpy - r * 6;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const d = dx * dx + dy * dy; if (d > 11) continue; P.set(Math.round(lx + dx), Math.round(ly + dy), d > 7 ? "#7a5028" : d > 3 ? "#d8b47c" : (dx + dy) % 2 ? "#b88a58" : "#e8c894"); }
        P.set(Math.round(lx), Math.round(ly), "#9a6c3e");
      }
      // the lantern's iron bracket
      const lx = cx(L.lantern.x), ly = cyAt(H0.front, L.lantern.z + 10); for (let i = 0; i < 6; i++) P.set(lx - 5 + i, ly, "#4a4652"); P.set(lx, ly + 1, "#4a4652"); P.set(lx - 5, ly + 1, "#4a4652"); P.set(lx - 5, ly + 2, "#4a4652");
      P.outline();
      return { c: toC(P), x0: X0, base };
    })();
    // the door (planks, a Z-brace, iron strap hinges, a ring pull) and the shutters (planks, a heart cut-out): drawn
    // live over the doorway / beside the windows so they can open
    const doorH = Math.round(D1 - D0);
    const doorArt = (() => {
      const w = Math.round(L.door.w), h = doorH, P = canvasOf(w, h);
      for (let x = 0; x < w; x += 4) grain(P, x, 0, Math.min(4, w - x), h, WOOD.door, true, x === 4);
      const r1 = Math.round(h * 0.18), r2 = Math.round(h * 0.78);
      for (let x = 0; x < w; x++) { P.set(x, r1, WOOD.door[3]); P.set(x, r1 + 1, WOOD.door[2]); P.set(x, r2, WOOD.door[3]); P.set(x, r2 + 1, WOOD.door[2]); }
      const nb = 22; for (let i = 0; i < nb; i++) { const x = Math.round(1 + i * (w - 3) / (nb - 1)), y = Math.round(r2 - i * (r2 - r1 - 2) / (nb - 1)); P.set(x, y, WOOD.door[0]); P.set(x, y + 1, WOOD.door[2]); P.set(x + 1, y, WOOD.door[1]); }   // the Z-brace
      for (const y of [r1 - 1, r2 - 1]) for (let x = 0; x < Math.round(w * 0.55); x++) { P.set(x, y, "#3a3640"); P.set(x, y + 1, x % 3 ? "#5a5660" : "#8a8692"); }                   // strap hinges
      const ry = Math.round(h * 0.5); for (const [dx, dy] of [[0, 0], [1, 1], [0, 2], [-1, 1], [0, -1]]) P.set(w - 4 + dx, ry + dy, dx === -1 ? "#e8c060" : "#c8a040");          // the ring pull
      // a little window in the door (glass, glowing when the hearth is lit: drawn live under it)
      const gw = Math.round(w * 0.42), gx = Math.round((w - gw) / 2), gy = Math.round(h * 0.26), gh = Math.round(h * 0.16);
      for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) P.px[y * w + x] = 0;
      for (let x = gx - 1; x <= gx + gw; x++) { P.set(x, gy - 1, WOOD.door[3]); P.set(x, gy + gh, WOOD.door[3]); } for (let y = gy; y < gy + gh; y++) { P.set(gx - 1, y, WOOD.door[3]); P.set(gx + gw, y, WOOD.door[3]); P.set(gx + (gw >> 1), y, WOOD.door[2]); }
      return { c: toC(P), glass: { x: gx, y: gy, w: gw, h: gh } };
    })();
    function shutterArt(w, h) {
      const P = canvasOf(w, h), S = ["#8cc0d8", "#5a90ac", "#406e88", "#2a4a60"];
      for (let x = 0; x < w; x += 3) grain(P, x, 0, Math.min(3, w - x), h, S, true, false);
      for (let x = 0; x < w; x++) { P.set(x, 1, S[3]); P.set(x, h - 2, S[3]); P.set(x, Math.round(h / 2) + 3, S[2]); }
      const hx = Math.floor(w / 2), hy = Math.floor(h / 2) - 2;                                     // the heart cut-out
      for (const [dx, dy] of [[-1, 0], [1, 0], [-2, 0], [2, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [0, 3]]) P.px[(hy + dy) * w + hx + dx] = 0;
      P.outline(); return toC(P);
    }
    const shutters = new Map(WINDOWS.map((win) => [win, shutterArt(Math.round(win.w / 2), Math.round(win.z1 - win.z0) + 1)]));
    shutters.low = shutters.get(L.window); shutters.up = shutters.get(L.upWindow);

    // the porch rail (drawn in front of whoever is on the porch): a grained top rail, turned balusters, posts with caps
    const rail = (() => {
      // a cozy, knee-high rail (low enough that laps, hands, the banjo and the knitting show above it)
      const w = Math.ceil(L.porch.x1 - L.porch.x0) + 4, h = 13, P = canvasOf(w, h);
      // (canvas x = world x − porch.x0 + 2: render3d draws it 2 px left of the porch.) Posts 3 px wide: flush with the
      // porch's two ends, and centred on the steps' two edges (flanking the opening); between each pair a top and a bottom
      // rail, post to post, and balusters 2 px wide spaced evenly (2 px gaps, the same at the posts), alike on both sides
      const X = (wx) => Math.round(wx - L.porch.x0) + 2;
      const posts = [X(L.porch.x0) + 1, X(L.steps.x0), X(L.steps.x1), X(L.porch.x1) - 1];
      for (const [pa, pb] of [[posts[0], posts[1]], [posts[2], posts[3]]]) {
        const i0 = pa + 2, span = pb - 2 - i0 + 1, n = Math.max(1, Math.round((span - 2) / 4)), gap = (span - 2 * n) / (n + 1);
        for (let i = 0; i < n; i++) { const x = i0 + Math.round(gap * (i + 1) + 2 * i); for (let y = 5; y < h - 2; y++) { const lit = y === 7 || y === 8; P.set(x, y, lit ? WOOD.post[0] : WOOD.post[1]); P.set(x + 1, y, lit ? WOOD.post[1] : WOOD.post[2]); } }
        grain(P, pa, 2, pb - pa + 1, 3, WOOD.post, false, false); grain(P, pa, h - 3, pb - pa + 1, 2, WOOD.post, false, false);
      }
      for (const x of posts) { grain(P, x - 1, 0, 3, h - 1, WOOD.post, true, false); P.set(x - 1, 0, WOOD.post[0]); P.set(x, 0, WOOD.post[0]); P.set(x + 1, 0, WOOD.post[1]); }
      P.outline();
      return { c: toC(P), w, h };
    })();

    // ---------------------------------------------------------------------------------------------- the rocking chair
    // (the chair itself is built once for both styles: Village.Rocker in village-core.js, a real rocker that rolls on its
    // runners about the point they touch the boards). hat: GrandPip's straw hat hung on its left back post, rocking with it.
    // (ay: +2 for the draw in render3d, which places the old art 2 px low)
    const rockers = new Map();
    const ROCK_PAL = { wood: C.wood, seat: ["#f4dc98", "#e2c27a", "#c4a05a", "#8a6a3a"], out: C.out };
    const HAT_PAL = { straw: ["#fff2b0", "#f2d27a", "#cfa452", "#8c6a2e"], band: ["#8a4a3c", "#5a2c22"], out: C.out };
    const hangHat = {};
    const hatArt = (how) => (hangHat[how] ??= root.Village.Rocker.hatCanvas(1, HAT_PAL, how));   // ("peg" | "post": how it hangs)
    function rocker(step, hat = false, who = "gp") {    // step −4..4: tipped forward (+) / back (−); who: whose chair ("gp" | "mom": how it's turned)
      const key = step + (hat ? "h" : "") + who;
      if (rockers.has(key)) return rockers.get(key);
      const RkV = root.Village.Rocker, yaw = RkV.yaw(who), ch = RkV.canvas(step, 1, ROCK_PAL, yaw);
      let r = { c: ch.c, ax: ch.ax, ay: ch.ay + 2 };
      if (hat) {
        // (on the left back post, a little askew: the canvas grows to the left for it)
        const PAD = 16, h = hatArt("post"), q = RkV.xf(step, RkV.PTS.postTop, yaw), X = PAD + ch.ax + q[0] - 3, Y = ch.ay + q[1] - q[2];
        const c = document.createElement("canvas"); c.width = ch.c.width + PAD; c.height = ch.c.height; const g = c.getContext("2d");
        g.drawImage(ch.c, PAD, 0); g.drawImage(h.c, Math.round(X - h.ax), Math.round(Y - h.ay));
        r = { c, ax: ch.ax + PAD, ay: ch.ay + 2 };
      }
      rockers.set(key, r); return r;
    }
    // GrandPip's straw-hat peg on the porch wall (L.hatPeg): a turned wooden peg; with the hat hanging on it, or empty
    // while he's wearing it. → { c, ax, ay } (ax, ay: the peg's tip)
    const pegs = {};
    function hatPeg(hat) {
      if (pegs[hat ? 1 : 0]) return pegs[hat ? 1 : 0];
      const P = canvasOf(7, 7), W = C.wood;
      for (const [x, y, c] of [[2, 4, W[3]], [3, 4, W[3]], [4, 4, W[3]], [2, 2, W[1]], [3, 2, W[1]], [2, 3, W[2]], [3, 3, W[1]], [4, 3, W[2]], [3, 1, W[0]], [4, 1, W[0]], [2, 1, W[1]], [4, 2, W[1]], [5, 2, W[2]], [5, 1, W[1]], [3, 5, "#c4ad86"], [4, 5, "#c4ad86"]]) P.set(x, y, c);
      P.outline();
      let r = { c: toC(P), ax: 4, ay: 1 };
      if (hat) {
        // (the hat over the peg, hung by the back of its crown)
        const h = hatArt("peg"), py = Math.max(h.ay, 1) + 1, cx = h.ax + 2, c = document.createElement("canvas"); c.width = h.c.width + 4; c.height = py + h.c.height; const g = c.getContext("2d");
        g.drawImage(r.c, cx - 4, py - 1); g.drawImage(h.c, cx - h.ax, py - h.ay);
        r = { c, ax: cx, ay: py };
      }
      return (pegs[hat ? 1 : 0] = r);
    }

    // ---------------------------------------------------------------------------------------------- trees
    // big trees (≈2.5–3× Pip): a trunk and three canopy layers that sway separately in the wind
    function makeTree(seed, kind = "oak", season = null) {
      const fruit = kind === "apple" || kind === "pear";
      const W = fruit ? 72 : 92, Hh = fruit ? 104 : 128;
      const leaves = kind === "apple" ? C.appleLeaf : kind === "pear" ? C.pearLeaf : C.leaf;
      const r = (k) => hash(seed * 13.1 + k, seed * 7.7 + k * 3.1);
      // the trunk with a root flare and a couple of branches
      const T = canvasOf(W, Hh), tx = W / 2, tw = fruit ? 5 : 7;
      for (let y = Hh * 0.38; y < Hh - 2; y++) { const flare = y > Hh - 10 ? (y - (Hh - 10)) * 0.6 : 0; for (let x = Math.round(tx - tw / 2 - flare); x <= Math.round(tx + tw / 2 + flare); x++) { const k = (x - (tx - tw / 2 - flare)) / (tw + 2 * flare); T.set(x, Math.round(y), k < 0.3 ? C.bark[0] : k > 0.75 ? C.bark[2] : (y * 3 + x) % 7 === 0 ? C.bark[3] : C.bark[1]); } }
      for (const [dx, h] of [[-1, 0.5], [1, 0.45]]) for (let i = 0; i < 16; i++) { const x = Math.round(tx + dx * i * 0.9), y = Math.round(Hh * h - i * 0.9); T.set(x, y, C.bark[1]); T.set(x, y + 1, C.bark[2]); }
      T.outline();
      if (season === "winter") return { trunk: toC(T), layers: [bareCrown(seed, W, Hh, fruit)], w: W, h: Hh, ax: Math.round(W / 2), ay: Hh - 3, fruit, canopyZ: Hh * (fruit ? 0.68 : 0.7), seed, kind, season };
      const SP = SEASON_C[season] ?? null;
      // the canopy: clusters of round leafy blobs in three layers (back = darker, front = lit)
      const layers = [0, 1, 2].map((layer) => {
        const P = canvasOf(W, Hh);
        const n = fruit ? 7 : 10;
        for (let i = 0; i < n; i++) {
          const a = r(i + layer * 20) * Math.PI * 2, d = r(i + 40 + layer) * (fruit ? 0.62 : 0.7);
          const cxp = W / 2 + Math.cos(a) * d * W * 0.36, cyp = Hh * (fruit ? 0.32 : 0.3) + Math.sin(a) * d * Hh * 0.2 - layer * 3 + (layer === 0 ? -4 : 0);
          const rr = (fruit ? 13 : 17) * (0.75 + r(i * 3 + layer) * 0.5) * (layer === 2 ? 0.8 : 1);
          const pal = !SP ? (layer === 0 ? C.leafDk : leaves) : layer === 0 ? SP.leafDk : season === "autumn" ? SP.sets[(i + layer + seed) % 3] : SP.leaf;
          P.ell(cxp, cyp, rr, rr * 0.85, null, (dx, dy) => { const bump = hash(Math.round((cxp + dx * rr) / 3), Math.round((cyp + dy * rr) / 3)); return dy < -0.35 && dx < 0.35 ? (bump > 0.6 ? pal[0] : pal[1]) : dy > 0.45 || dx > 0.55 ? (bump > 0.7 ? pal[3] : pal[2]) : bump > 0.85 ? pal[0] : pal[1]; });
        }
        // leafy clumps poking out of the silhouette, and highlights
        for (let i = 0; i < 40; i++) { const x = Math.round(r(i + 90 + layer) * W), y = Math.round(r(i + 140 + layer) * Hh * 0.62); if (P.px[y * W + x]) { P.set(x, y, leaves[0]); if (layer === 2) P.set(x + 1, y, leaves[0]); } }
        if (kind === "pear" && layer === 2 && season !== "autumn") for (let i = 0; i < 14; i++) { const x = Math.round(r(i + 300) * W), y = Math.round(r(i + 320) * Hh * 0.55); if (P.px[y * W + x]) P.set(x, y, "#ffffff"); }   // a few blossoms
        if (season === "spring" && layer > 0) { const B = SP.bloom[kind] ?? SP.bloom.oak, n = fruit ? 170 : 40; for (let i = 0; i < n; i++) { const x = Math.round(r(i + 500 + layer * 90) * W), y = Math.round(r(i + 620 + layer * 90) * Hh * 0.62); if (P.px[y * W + x]) { const c = B[i % B.length]; P.set(x, y, c); if (fruit && P.px[y * W + x + 1]) P.set(x + 1, y, i % 2 ? B[0] : c); if (fruit && i % 2 === 0 && P.px[(y + 1) * W + x]) P.set(x, y + 1, c); } } }   // (spring: blossom)
        P.outline();
        return toC(P);
      });
      return { trunk: toC(T), layers, w: W, h: Hh, ax: Math.round(W / 2), ay: Hh - 3, fruit, canopyZ: Hh * (fruit ? 0.68 : 0.7), seed, kind, season };
    }
    // (winter) the crown bare: branches forking up and out from the trunk's top, thinning as they go, snow along their tops
    function bareCrown(seed, W, Hh, fruit) {
      const P = canvasOf(W, Hh), r = (k) => hash(seed * 5.3 + k, seed * 2.9 + k * 1.7), B = C.bark, Sn = SEASON_C.winter.snow;
      let k = 0;
      const limb = (x, y, a, len, w, depth) => {
        for (let i = 0; i < len; i++) {
          const X = Math.round(x + Math.cos(a) * i), Y = Math.round(y - Math.sin(a) * i);
          if (X < 1 || X >= W - 1 || Y < 1) return;
          for (let d = 0; d < Math.max(1, Math.round(w * (1 - i / len * 0.5))); d++) P.set(X + d, Y, d === 0 ? B[1] : B[2]);
        }
        if (depth <= 0) return;
        const ex = x + Math.cos(a) * len, ey = y - Math.sin(a) * len, kids = depth > 1 ? 2 + (r(++k) > 0.6 ? 1 : 0) : 2;
        for (let j = 0; j < kids; j++) { const da = (j - (kids - 1) / 2) * (0.55 + r(++k) * 0.35); limb(ex, ey, a + da, len * (0.62 + r(++k) * 0.18), Math.max(1, w - 1), depth - 1); }
      };
      const tx = W / 2, ty = Hh * 0.42, L0 = (fruit ? 14 : 18);
      for (const [a, f] of [[Math.PI / 2, 1], [Math.PI / 2 + 0.75, 0.8], [Math.PI / 2 - 0.7, 0.85]]) limb(tx, ty, a + (r(++k) - 0.5) * 0.2, L0 * f, fruit ? 3 : 4, 3);
      // snow along the tops: an empty pixel over a branch, most of them (the twigs' tips stay dark)
      const lit = [];
      for (let y = 1; y < Hh - 1; y++) for (let x = 0; x < W; x++) if (P.px[y * W + x] && !P.px[(y - 1) * W + x] && hash(x * 3 + seed, y * 7) > 0.22) lit.push([x, y - 1]);
      for (const [x, y] of lit) P.set(x, y, hash(x, y + seed) > 0.3 ? Sn[0] : Sn[1]);
      P.outline();
      return toC(P);
    }
    const trees = L.trees.map((t, i) => ({ ...t, art: makeTree(i + 1, "oak"), ph: hash(i, 9) * 6 }));
    const fruitTreeArt = { apple: makeTree(31, "apple"), pear: makeTree(47, "pear") };
    const bush = (() => {
      const P = canvasOf(30, 20);
      for (const [x, y, r] of [[9, 12, 7.5], [20, 12, 7.5], [15, 8, 7]]) P.ell(x, y, r, r * 0.82, null, sh3(C.leaf));
      for (const [x, y, c] of [[11, 6, "#ffffff"], [19, 9, "#ffd27a"], [8, 11, "#ff9ecb"], [23, 13, "#ffffff"]]) P.set(x, y, c);
      P.outline(); return { c: toC(P), ax: 15, ay: 18 };
    })();
    // (2026-10-10) the seasons' looks of a tree's art and of the bush, made the first time a season asks (null: as painted)
    const seasonCache = new Map();
    function seasonal(art, season) {
      if (!art || !season || !SEASONS3.includes(season) || art.seed == null) return art;
      const key = art.seed + ":" + art.kind + ":" + season; let a = seasonCache.get(key);
      if (!a) { a = makeTree(art.seed, art.kind, season); seasonCache.set(key, a); }
      return a;
    }
    function makeBush(season) {
      const P = canvasOf(30, 20), S = SEASON_C[season], mounds = [[9, 12, 7.5], [20, 12, 7.5], [15, 8, 7]];
      if (season === "winter") {
        // bare twigs in their mounds' shape, a cap of snow over the top
        for (const [x, y, rr] of mounds) P.ell(x, y, rr, rr * 0.82, null, (dx, dy) => (dy < -0.38 ? (hash(Math.round((x + dx * rr) * 3), Math.round((y + dy * rr) * 3)) > 0.25 ? S.snow[0] : S.snow[1]) : hash(Math.round(x + dx * rr), Math.round(y + dy * rr * 1.3)) > 0.45 ? (dx > 0.3 ? S.twig[2] : S.twig[1]) : null));
      } else {
        mounds.forEach(([x, y, rr], i) => P.ell(x, y, rr, rr * 0.82, null, sh3(season === "autumn" ? S.sets[i % 3] : S.leaf)));
        if (season === "spring") { const B = S.bloom.bush; for (let i = 0; i < 26; i++) { const x = Math.round(hash(i, 41) * 30), y = Math.round(hash(i, 77) * 18); if (P.px[y * 30 + x]) P.set(x, y, B[i % B.length]); } }
        else for (const [x, y, c] of [[12, 7, "#8a4a2a"], [22, 12, "#c8843a"]]) P.set(x, y, c);   // (autumn: a few seed heads)
      }
      P.outline(); return { c: toC(P), ax: 15, ay: 18, season };
    }
    const bushBy = {};
    const seasonalBush = (season) => (!season || !SEASONS3.includes(season) ? bush : (bushBy[season] ??= makeBush(season)));

    // ---------------------------------------------------------------------------------------------- small props (sized to the people)
    function spr(w, h, ax, ay, paint) { const P = canvasOf(w, h); paint(P); P.outline(); return { c: toC(P), ax, ay, w, h }; }
    const props = {
      banjo: spr(12, 26, 6, 25, (P) => { P.ell(6, 19, 5.5, 5.5, null, (dx, dy) => (Math.hypot(dx, dy) < 0.72 ? (dx < -0.2 && dy < -0.2 ? "#fffbea" : "#f0e4c4") : "#c08048")); for (let y = 1; y < 14; y++) { P.set(6, y, "#6a4028"); P.set(5, y, "#8a5a3a"); } P.rect(4, 0, 4, 2, "#6a4028"); }),
      broom: spr(12, 38, 5, 37, (P) => { for (let y = 0; y < 26; y++) { P.set(5, y, "#b47c46"); P.set(6, y, "#8a5a30"); } P.rect(3, 25, 6, 2, "#a03c3c"); for (let y = 27; y < 37; y++) for (let x = 1; x < 11; x++) if (x > (36 - y) * 0.25 && x < 11 - (36 - y) * 0.25) P.set(x, y, (x + y) % 3 ? "#e6c870" : "#b8984a"); }),
      can: spr(19, 14, 8, 13, (P) => { P.ell(8, 8, 6, 5, null, sh3(["#d8e8f0", "#a2bccb", "#76909f"])); for (let i = 0; i < 6; i++) P.set(13 + i, 6 - i * 0.7, "#a2bccb"); P.rect(17, 1, 2, 2, "#76909f"); for (let x = 4; x < 12; x++) P.set(x, 2, "#76909f"); P.set(4, 3, "#76909f"); P.set(12, 3, "#76909f"); }),
      blanket: spr(36, 16, 18, 11, (P) => { for (let y = 2; y < 15; y++) for (let x = 1; x < 35; x++) P.set(x, y, ((Math.floor(x / 5) + Math.floor(y / 4)) % 2) ? "#c84a4a" : "#f2e2c8"); for (let x = 1; x < 35; x++) P.set(x, 14, "#8a2e34"); }),
      // Biscuit's dog house (paintDogHouse above; 2D paints the same) and his water bowl beside it (enamel, water in it)
      dogHouse: spr(50, 44, 25, 42, (P) => paintDogHouse((x, y, c) => P.set(x, y, c))),
      waterBowl: spr(14, 8, 7, 7, (P) => { P.ell(7, 4, 6.5, 3.2, null, sh3(["#e8eef4", "#b8c6d4", "#8a9aac"])); P.ell(7, 3.4, 4.6, 1.6, null, (dx, dy) => (dx < -0.2 && dy < 0 ? "#bfe4fa" : "#6aaee0")); P.set(5, 3, "#ffffff"); }),
      basket: spr(20, 14, 10, 13, (P) => { P.ell(10, 8, 9, 5.5, null, (dx, dy) => (dy < -0.4 ? "#f6f2e8" : (Math.round(dx * 9) + Math.round(dy * 7)) % 2 ? "#c89a5a" : "#a87a40")); P.rect(3, 4, 14, 2, "#ffffff"); P.rect(6, 3, 6, 1, "#9cc0e8"); }),
      bowl: spr(14, 8, 7, 7, (P) => { P.ell(7, 4, 6.5, 3.2, null, sh3(["#9cc0e8", "#6a90c8", "#4a6aa0"])); for (let x = 2; x < 12; x++) P.set(x, 3, "#2f4a78"); }),
      pie: spr(18, 9, 9, 8, (P) => { P.ell(9, 4.5, 8.5, 3.8, null, (dx, dy) => (Math.hypot(dx, dy) < 0.7 ? ((Math.round(dx * 11) + Math.round(dy * 6)) % 3 === 0 ? "#e0506a" : "#eab460") : "#c08440")); P.rect(1, 7, 16, 1, "#cfd4e2"); }),
      quilt: spr(20, 11, 10, 9, (P) => { const Q = ["#f29a9a", "#9ac0f2", "#f2e29a", "#a8e0a8", "#d8b0f2"]; for (let y = 1; y < 10; y++) for (let x = 1; x < 19; x++) P.set(x, y, Q[(Math.floor(x / 4) + Math.floor(y / 3) * 2) % 5]); for (let x = 1; x < 19; x++) { P.set(x, 1, "#ffffff"); P.set(x, 9, "#c87a7a"); } }),
      bone: spr(11, 5, 5, 3, (P) => { P.rect(2, 1, 7, 3, "#f0e6d0"); for (const [x, y] of [[1, 0], [1, 4], [9, 0], [9, 4]]) P.ell(x, y, 1.6, 1.6, null, () => "#fffaf0"); P.rect(2, 3, 7, 1, "#c9bc9c"); }),
      leaf: spr(5, 4, 2, 2, (P) => { P.rect(1, 1, 3, 2, "#6aa84a"); P.set(2, 0, "#86c056"); P.set(0, 2, "#4c8a3c"); }),
      stool: null,
    };
    // the lantern: the lit/unlit glass and a flickering flame (a bit bigger: about a hand and a half tall)
    function lantern(ctx, x, y, lit, t) {
      const px = (X, Y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X), Math.round(Y), w, h); };
      px(x - 4, y - 14, 9, 1, C.out); px(x - 3, y - 15, 7, 1, "#4a4652"); px(x, y - 18, 1, 3, "#4a4652"); px(x - 1, y - 19, 3, 1, "#4a4652");
      px(x - 4, y - 13, 1, 11, C.out); px(x + 4, y - 13, 1, 11, C.out); px(x - 4, y - 2, 9, 2, "#4a4652"); px(x - 4, y, 9, 1, C.out);
      px(x - 3, y - 13, 7, 11, lit > 0.05 ? "#ffe8a0" : "#8a96a8"); px(x, y - 13, 1, 11, "#4a4652");
      if (lit > 0.05) { const f = Math.floor(t * 12) % 3; px(x - 1 - (f === 1 ? 1 : 0), y - 9 - (f === 2 ? 1 : 0), 3, 4, "#ff9a30"); px(x, y - 8, 1, 3, "#fff6c0"); }
    }
    // ---------------------------------------------------------------------------------------------- the rooms behind the windows
    // (tools/scale-spec.md "The inside of the house"). Each painter fills the window's opening (x0, y0, w, h in screen px)
    // and calls drawWho(spots) so the renderer can put whoever is there on the right piece of furniture.
    const pxr = (ctx) => (X, Y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X), Math.round(Y), ww, hh); };
    const flameAt = (px, x, y, k, t, n = 4) => { for (let i = 0; i < n; i++) { const fh = Math.round(2 + 4 * k * (0.6 + 0.4 * sin(t * (9 + i * 3) + i * 1.7))); px(x + i * 2, y - fh, 2, fh, i % 2 ? "#ff8a2a" : "#ffb03a"); px(x + i * 2, y - Math.max(1, fh - 2), 1, Math.max(1, fh - 2), "#fff2a0"); } };
    // the big window (the redesign, Oct 2026): the DINING ROOM behind it (the table with its linen cloth, the ladder-back
    // chairs behind it, a jug of wildflowers, the sideboard and its candlesticks against the back wall), and through the
    // door at the back wall's right end (3D px 34..41) the kitchen: Mom's work counter with a crock and the bread bowl. Whoever's at the back (the
    // counter, the chairs) is drawn before the table, whoever's nearer the glass after it.
    function room(ctx, x0, y0, w, h, t, H, drawWho) {
      const px = pxr(ctx), fl = y0 + h - 5, F = fl - y0, X0 = x0, Q = (x, y, ww, hh, c) => px(x0 + x, y0 + y, ww, hh, c), dk = H.night, lit = (H.stove ?? 0) > 0.1;
      Q(0, 0, w, h, dk ? "#3a2832" : "#7a5040"); for (let x = 3; x < w; x += 6) Q(x, 0, 1, h, dk ? "#30222c" : "#6a4436");   // the back wall
      Q(0, F - 9, 34, 1, "#8a5a3a"); Q(0, F - 8, 34, 8, dk ? "#3a2420" : "#6a4030");                                                 // the wainscot
      Q(0, F, w, 5, "#4a2e2a"); for (let x = 0; x < w; x += 7) Q(x, F + 2, 5, 1, "#5a3a32");                                          // the floor
      Q(5, 4, 8, 6, "#c8a040"); Q(6, 5, 6, 4, "#9ac0e8"); Q(7, 7, 4, 1, "#5a8a4a");                                                   // a little framed picture
      // (the redesign, Oct 2026: the sideboard and its candlesticks against the back wall; the door into the kitchen at the
      // back wall's right end, 3D px 34..41, Mom's work counter seen through it)
      Q(13, F - 10, 13, 1, "#c68e58"); Q(13, F - 9, 13, 6, "#7a4c30"); Q(14, F - 7, 11, 1, "#5e3a22"); Q(14, F - 3, 1, 3, "#5e3a22"); Q(24, F - 3, 1, 3, "#5e3a22");   // the sideboard
      Q(15, F - 14, 1, 4, "#f2ecd8"); Q(23, F - 14, 1, 4, "#f2ecd8"); Q(15, F - 15, 1, 1, dk ? "#ffc860" : "#3a3238"); Q(23, F - 15, 1, 1, dk ? "#ffc860" : "#3a3238");   // its candlesticks
      const dx0 = 34, dx1 = w - 1, dt = F - 25, kf = F - 5;
      Q(dx0, dt, dx1 - dx0 + 1, F - dt, "#a88260"); for (let x = dx0 + 2; x <= dx1; x += 5) Q(x, dt, 1, kf - dt, "#987456");
      Q(dx0, kf, dx1 - dx0 + 1, F - kf, "#6a4a38");
      Q(dx0, kf - 6, dx1 - dx0 + 1, 6, "#a87e52"); Q(dx0, kf - 7, dx1 - dx0 + 1, 1, "#e8d8b8"); Q(dx0 + 1, kf - 4, dx1 - dx0 - 1, 1, "#7a5a40");
      Q(dx0 + 1, kf - 10, 3, 3, "#d8c8a8"); Q(dx0 + 4, kf - 9, 3, 2, "#e8e0d0");                                                          // a crock, the bread bowl
      if (lit) Q(dx1 - 1, kf - 12, 1, 4, "#ff9a40");                                                                                  // (the stove's glow at the edge)
      Q(dx0 - 1, dt - 1, 1, F - dt + 1, "#4a2e22"); Q(dx0 - 1, dt - 1, dx1 - dx0 + 2, 1, "#4a2e22");                                   // the doorway's frame
      const sp = { floor: fl, table: { x: X0 + 22 }, counter: { x: X0 + 38 }, mid: { x: X0 + w / 2 }, hearth: { x: X0 - 99 }, armchair: { x: X0 - 99, seat: fl - 6 }, rocker: { x: X0 - 99 } };
      drawWho?.(sp, "far");
      // the ladder-back chairs behind the table, the table and its linen cloth, a jug of wildflowers
      for (const cx of [8, 19, 30]) { Q(cx, F - 14, 1, 10, "#8a5a30"); Q(cx + 5, F - 14, 1, 10, "#8a5a30"); for (const y of [F - 13, F - 11, F - 9]) Q(cx, y, 6, 1, "#b47c46"); }
      Q(3, F - 6, 38, 3, "#f2e2c8"); for (let x = 3; x < 41; x += 3) Q(x, F - 4, 2, 1, "#fffaf0"); Q(3, F - 3, 38, 1, "#c8b8a0");   // (the linen cloth, a lace hem: the furniture library's table_dining)
      Q(5, F - 2, 1, 4, "#6a4028"); Q(39, F - 2, 1, 4, "#6a4028");
      Q(21, F - 9, 2, 3, "#9ac0e8"); Q(21, F - 11, 1, 2, "#f2d24a"); Q(22, F - 11, 1, 1, "#e85a8a");
      drawWho?.(sp, "near");
    }
    // GrandPip's little window (the redesign, Oct 2026): the LIVING ROOM behind it: the stone corner hearth on the left (the
    // fire, the mantel with the clock and the candlesticks, the family portrait over it), Mom's rocker and her knitting by
    // the glass beside it, the yarn basket. GrandPip's armchair stands by the fire just out of sight to the right; his own
    // little room is behind the living room's back wall.
    function gpRoom(ctx, x0, y0, w, h, t, H, drawWho) {
      const px = pxr(ctx), fl = y0 + h - 4, F = fl - y0, X0 = x0, Q = (x, y, ww, hh, c) => px(x0 + x, y0 + y, ww, hh, c), dk = H.night, fire = 0.35 + 0.65 * (H.hearth ?? 0.4), FLAME = (x, y) => flameAt(px, x0 + x, y0 + y, fire, t, 4);
      Q(0, 0, w, h, dk ? "#3a2832" : "#6e4a3a"); for (let x = 2; x < w; x += 6) Q(x, 0, 1, h, dk ? "#30222c" : "#5e4032");
      Q(0, F, w, 4, dk ? "#2a1e26" : "#4a2e2a");
      const hx = 2, hw = 11, hy = F - 16;                                                                                             // the corner hearth, on the left
      Q(hx - 3, hy - 3, hw + 6, F - hy + 3, "#8a8692"); Q(hx - 2, hy - 2, hw + 4, 1, "#b4b0ba"); Q(hx - 4, hy - 5, hw + 8, 2, "#6a4026");
      Q(hx + 1, hy + 1, hw - 2, F - hy - 1, "#1e1418"); Q(hx + 2, F - 3, hw - 4, 2, "#6a4028");
      FLAME(hx + 3, F - 3);
      Q(hx + 6, hy - 8, 3, 3, "#c8a040"); Q(hx + 7, hy - 7, 1, 1, "#fff6e0"); Q(hx, hy - 8, 1, 3, "#f2ecd8"); Q(hx + hw - 1, hy - 8, 1, 3, "#f2ecd8");   // the clock, the candlesticks
      Q(hx + 1, 1, 9, 5, "#7a4c30"); Q(hx + 2, 2, 7, 3, "#e8d8b0"); Q(hx + 3, 3, 1, 2, "#d85a5a"); Q(hx + 5, 3, 1, 2, "#5a7ac8"); Q(hx + 7, 3, 1, 1, "#7aa860");   // the family portrait
      const sp = { floor: fl, hearth: { x: X0 + hx + hw / 2 }, armchair: { x: X0 + 40 }, rocker: { x: X0 + 16 }, bed: { x: X0 - 99, y: fl }, rug: { x: X0 + 10 } };
      drawWho?.(sp, "far");
      // Mom's sewing corner by the glass: her rocker and her knitting, the yarn basket beside it (the sewing table just out
      // of sight to the right)
      Q(14, F - 10, 6, 1, "#d8a066"); Q(14, F - 9, 1, 14, "#8a5a30"); Q(19, F - 9, 1, 14, "#5e3a1e"); Q(16, F - 9, 1, 8, "#b47c46"); Q(14, F - 1, 7, 2, "#e2c27a"); Q(20, F - 5, 3, 2, "#b49aff");
      Q(20, F - 3, 4, 5, "#c89a5a"); Q(20, F - 5, 2, 2, "#f29a9a"); Q(22, F - 5, 2, 2, "#9ac0f2"); Q(21, F - 6, 2, 1, "#f2e29a");
      drawWho?.(sp, "near");
      ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.16 * fire * (0.85 + 0.15 * sin(t * 13)); px(x0, y0, w, h, "#ff9040"); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
    // Mom's room upstairs (the redesign, Oct 2026): her bed along the back wall (headboard on the left, her candle at its
    // head), the cedar chest at its foot, a portrait over it; the candle she carries up
    function bedroom(ctx, x0, y0, w, h, t, H, drawWho) {
      const px = pxr(ctx), fl = y0 + h - 4, lit = H.candle > 0.1;
      px(x0, y0, w, h, lit ? "#6a4636" : H.night ? "#2e2436" : "#6e5040"); px(x0, fl, w, 4, "#3a2430");
      px(x0 + w - 10, fl - 6, 10, 6, "#a8583a"); px(x0 + w - 10, fl - 7, 10, 1, "#c87850"); px(x0 + w - 8, fl - 7, 1, 7, "#c8a040"); px(x0 + w - 3, fl - 7, 1, 7, "#c8a040");   // the cedar chest at the bed's foot
      px(x0 + 2, fl - 9, 3, 9, "#7a4c30"); px(x0 + 3, fl - 6, w - 13, 3, "#d8cfc0"); px(x0 + 4, fl - 8, 4, 2, "#ffffff");                                      // the bed
      if (H.candle > 0.05) { px(x0, fl - 10, 2, 4, "#fffbe8"); const f = Math.floor(t * 10) % 2; px(x0, fl - 12 - f, 2, 2, "#ffc860"); }
      // (her wedding quilt on the bed: cream with rose rings; a little mirror on the wall; a jug of flowers on the wardrobe)
      for (let x = x0 + 8; x < x0 + w - 11; x++) px(x, fl - 6, 1, 3, (x - x0) % 4 === 0 ? "#e8a8b4" : (x - x0) % 4 === 2 ? "#c8d8a8" : "#f2e2d0");
      px(x0 + w - 12, fl - 8, 1, 8, "#7a4c30");                                                                                                                       // the footboard
      px(x0 + 11, y0 + 2, 5, 6, "#c8a040"); px(x0 + 12, y0 + 3, 3, 4, H.night && !lit ? "#5a6a78" : "#cfe4ee"); px(x0 + 12, y0 + 3, 1, 1, "#ffffff");
      drawWho?.({ floor: fl, bed: { x: x0 + 4, y: fl - 6 }, w });
    }
    // Pip's room upstairs, through the front window: the storm scene's room (cutscene.js) as it stands inside (village-house.js):
    // along the far wall the bedside table (candle, letter, pendant), the bed with its knobbed headboard on the left under
    // his own window, the chest at its foot, the desk, lamp and chair on the right; the pennant, his cap, the crayon
    // adventurer, the lake painting; the rocking horse by the glass
    function loft(ctx, x0, y0, w, h, t, H) {
      const px = pxr(ctx), fl = y0 + h - 4, Q = (x, y, ww, hh, c) => px(x0 + x, y0 + y, ww, hh, c), F = fl - y0, dk = H.night;
      // (layout pass, Oct 2026: the room seen across, through the front window, as the storm scene has it and as it
      // really stands inside: everything along the far wall, the bedside table on the left, the bed with its knobbed
      // headboard on the left under his own window, the chest at its foot, the desk on the right under the lake painting)
      Q(0, 0, w, h, dk ? "#2a2234" : "#7a5644"); for (let x = 2; x < w; x += 5) Q(x, 0, 1, F, dk ? "#241c2e" : "#6a4a3a"); Q(0, F, w, 4, "#3a2430");
      Q(12, 2, 8, 6, "#a87344"); Q(13, 3, 6, 4, dk ? "#3a4a7a" : "#bfe0f4"); Q(15, 3, 1, 4, "#a87344"); Q(13, 5, 6, 1, "#a87344"); Q(11, 2, 1, 6, "#6a8ac8"); Q(20, 2, 1, 6, "#6a8ac8");   // his window, blue curtains
      Q(1, 1, 1, 4, "#6a4028"); Q(2, 1, 4, 2, "#d25a5a"); Q(2, 3, 2, 1, "#d25a5a");                                                // the pennant
      Q(26, 4, 2, 2, "#d25a5a"); Q(26, 5, 2, 1, "#f2e2c0");                                                                        // his cap on its peg
      Q(0, F - 6, 4, 1, "#c68e58"); Q(0, F - 5, 1, 5, "#6c4527"); Q(3, F - 5, 1, 5, "#6c4527");                                      // the bedside table
      Q(0, F - 9, 1, 3, "#fffbe8"); Q(0, F - 10, 1, 1, "#3a3238"); Q(1, F - 8, 1, 2, "#f2ecd8"); Q(2, F - 7, 1, 1, (Math.floor(t * 1.5) % 3) ? "#e88a2a" : "#ffd27a");   // the candle, the letter, the pendant
      Q(4, F - 10, 2, 10, "#8f5f36"); Q(4, F - 11, 2, 1, "#c68e58");                                                                // the headboard and its knob
      Q(5, F - 6, 21, 3, "#ece2cc"); Q(6, F - 7, 3, 2, "#fffbf2");                                                                  // the sheet, the pillow
      { const QC = ["#d46a64", "#f0c878", "#7a9ad8", "#88b870", "#e09a58", "#a87ac0"]; for (let x = 10; x < 26; x++) Q(x, F - 6, 1, 4, QC[Math.floor((x - 10) / 2) % 6]); Q(10, F - 6, 1, 4, "#fff4dc"); }   // the patchwork quilt
      Q(25, F - 7, 2, 7, "#8f5f36"); Q(25, F - 8, 2, 1, "#c68e58");                                                                 // the footboard
      Q(28, F - 4, 2, 4, "#ad6a3c"); Q(28, F - 5, 2, 1, "#d08a54"); Q(29, F - 5, 1, 5, "#7e8090");                                  // the end of his chest, at the bed's foot
      Q(1, F + 1, 4, 1, "#d25a5a"); Q(1, F, 3, 1, "#e2d6c2"); Q(4, F - 1, 1, 2, "#e2d6c2");                                         // the rocking horse, by the glass
    }
    // the garden bed and its flowers (they sway with the wind and perk up after watering)
    function garden(ctx, sx, sy, t, wind, perk, groove, season = null) {
      const gs = groove?.amt ? groove.sway * 1.4 : 0, gb = groove?.amt ? Math.round(groove.pulse * 1.2) : 0;
      const G = L.garden, px = (X, Y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X), Math.round(Y), w, h); };
      const x0 = sx(G.x0), x1 = sx(G.x1), y0 = sy(G.y0), y1 = sy(G.y1);
      px(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 3, "#5a4a44"); px(x0, y0, x1 - x0, y1 - y0, C.soil[1]);
      for (let x = x0; x < x1; x += 3) px(x, y1, 2, 2, "#a29ea8");
      if (season === "winter") {   // (2026-10-10: the bed resting under snow, a few dry stalks poking through)
        const Sn = SEASON_C.winter.snow;
        for (let y = y0 - 2; y < y1 + 1; y++) for (let x = x0 - 1; x < x1 + 1; x++) { const edge = y < y0 || x < x0 || x >= x1 || y >= y1; if (edge && hash(x - x0, y - y0) < 0.45) continue; px(x, y, 1, 1, (x - x0 + y - y0) % 7 === 0 || y >= y1 - 1 ? Sn[1] : Sn[0]); }
        let j = 0; for (let y = y0 + 3; y < y1; y += 4) for (let x = x0 + 3; x < x1 - 1; x += 5) { if (hash(x - x0, y - y0 + 9) > 0.55) px(x, y - 2 - (j % 2), 1, 2 + (j % 2), "#7e6a52"); j++; }
        return;
      }
      const cols = SEASON_C.garden[season] ?? ["#ff7a9a", "#ffd24a", "#ffffff", "#b49aff", "#ff9a4a", "#7ac8ff"], stem = season === "autumn" ? "#8a7a3c" : "#4c8a3c", leafc = season === "autumn" ? "#a08a44" : season === "spring" ? "#8cd060" : "#6aa84a";
      let i = 0;
      for (let y = y0 + 2; y < y1; y += 4) for (let x = x0 + 2; x < x1 - 1; x += 4) {
        const h = 4 + (i % 3) + Math.round(perk * 1.5) + gb - (season === "spring" ? 2 : 0), sway = Math.round(sin(t * 2.1 + i * 0.7) * (0.6 + wind * 1.4) + sin(t * 1.3 - x * 0.035) * wind * 1.2 + gs);
        px(x, y - h + 1, 1, h, stem); px(x + (sway > 0 ? 1 : -1), y - 2, 1, 1, leafc);
        const c = cols[i % cols.length]; px(x - 1 + sway, y - h - 1, 3, 2, c); px(x + sway, y - h - 2, 1, 1, c); px(x + sway, y - h, 1, 1, "#ffe070");
        i++;
      }
    }
    return { cottage, rail, doorArt: doorArt.c, doorGlass: doorArt.glass, doorH, shutters, rocker, hatPeg, trees, fruitTreeArt, bush, seasonal, seasonalBush, SEASON_C, SNOW_FILL, props, lantern, room, gpRoom, bedroom, loft, garden, HW, HH, X0, base, cyAt: (wy, z) => base + (wy - H0.front) - z, C };
  }
  Pip.Scenery3D = { create };
})(typeof window !== "undefined" ? window : globalThis);
