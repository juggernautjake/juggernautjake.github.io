// Things in Pip's world he can use: sit in a chair, lie in a bed, pick something up and put it down, smack a practice
// dummy. Data-driven so more furniture and items can be added later:
//   { id, kind, x, y, footprint: { w, h } (ground box he can't walk through), anchor: { x, y } (where he stands / sits /
//     lies, relative to the thing), facing ("S", "E"…), actions: ["sit" | "lieDown" | "pickUp" | "hit" …], label }
//   const world = Pip.Interact.create([...things])
//   world.nearest(pip, radius) → { obj, action, label } | null     world.add(o) · remove(id) · get(id) · all()
//   Pip.Props.sprite(kind, state) → { w, h, px, ax, ay }  (the pixel art, same outline and shading style as Pip)
//   Pip.Interact.starter() → a chair, a bed, an apple and a sack (and the practice dummy)
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  const hex = (h) => { h = h.replace("#", ""); return ((255 << 24) | (parseInt(h.slice(4, 6), 16) << 16) | (parseInt(h.slice(2, 4), 16) << 8) | parseInt(h.slice(0, 2), 16)) >>> 0; };
  const OUT = hex("#1d1630");

  // ---- a tiny painter: rectangles, ellipses, character maps, then the 1px outline
  function canvas(w, h) {
    const px = new Uint32Array(w * h);
    const P = {
      w, h, px,
      set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < w && y < h && c) px[y * w + x] = typeof c === "string" ? hex(c) : c; },
      rect(x, y, ww, hh, c) { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) P.set(x + i, y + j, c); },
      ell(cx, cy, rx, ry, c, shade) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy; if (d <= 1) P.set(x, y, shade ? shade(dx, dy, d) : c); } },
      map(rows, x0, y0, pal) { rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && pal[ch]) P.set(x0 + x, y0 + y, pal[ch]); })); },
      outline() { const o = px.slice(); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (px[i]) continue; if ((x > 0 && px[i - 1]) || (x < w - 1 && px[i + 1]) || (y > 0 && px[i - w]) || (y < h - 1 && px[i + w])) o[i] = OUT; } px.set(o); return P; },
    };
    return P;
  }
  const WOOD = { W: "#c98a52", w: "#a76b3c", d: "#7a4a2a", D: "#57331f" };
  const STRAW = ["#f6dd92", "#e2c070", "#c09a52", "#8f6f3c"];
  const SPR = {};
  // a wooden chair, seen from the front and a little above (Pip sits facing the camera)
  SPR.chair = () => {
    const P = canvas(18, 26);
    P.map([
      "....DWWWWWWWWD....",
      "...DWwwwwwwwwwD...",
      "...Dw.d....d.wD...",
      "...Dw.d....d.wD...",
      "...Dw.d....d.wD...",
      "...Dw.d....d.wD...",
      "...DwwwwwwwwwwD...",
      "...Dd........dD...",
      "...Dd........dD...",
      "..WWWWWWWWWWWWWW..",
      ".WWWWWWWWWWWWWWWW.",
      ".wWWWWWWWWWWWWWWw.",
      ".wWWWWWWWWWWWWWWw.",
      ".wwwwwwwwwwwwwwww.",
      ".ddddddddddddddd d",
      ".dD.d........d.Dd.",
      ".dD.d........d.Dd.",
      ".dD.D........D.Dd.",
      ".dD............Dd.",
      ".dD............Dd.",
      ".DD............DD.",
    ].map((r) => r.slice(0, 18)), 0, 2, WOOD);
    for (let x = 3; x < 15; x += 3) P.set(x, 11, "#d89d63");
    P.outline();
    return { w: P.w, h: P.h, px: P.px, ax: 9, ay: 23 };
  };
  // a straw-mattress bed with a pillow; the blanket is its own layer (it goes over Pip when he's in bed)
  SPR.bed = () => {
    const P = canvas(54, 30);
    P.rect(2, 3, 6, 22, WOOD.w); P.rect(3, 2, 4, 1, WOOD.w); P.rect(2, 3, 1, 22, WOOD.d); P.rect(7, 3, 1, 22, WOOD.D); P.rect(3, 4, 3, 1, WOOD.W);   // the headboard
    P.rect(46, 9, 6, 16, WOOD.w); P.rect(47, 8, 4, 1, WOOD.w); P.rect(51, 9, 1, 16, WOOD.D); P.rect(47, 10, 3, 1, WOOD.W);                        // the footboard
    for (let y = 9; y < 20; y++) for (let x = 7; x < 47; x++) P.set(x, y, STRAW[(x * 3 + y * 5) % 7 === 0 ? 2 : y < 11 ? 0 : 1]);              // the mattress top
    P.rect(7, 20, 40, 4, WOOD.w); P.rect(7, 20, 40, 1, WOOD.W); P.rect(7, 23, 40, 1, WOOD.d);                                                  // the side rail
    P.rect(8, 24, 3, 3, WOOD.D); P.rect(43, 24, 3, 3, WOOD.D);                                                                                // legs
    P.ell(13, 13, 5.5, 3.6, null, (dx, dy) => (dy < -0.3 && dx < 0.3 ? "#fffaf0" : dy > 0.4 ? "#d9cdb6" : "#f1e8d6"));                        // the pillow
    P.outline();
    return { w: P.w, h: P.h, px: P.px, ax: 27, ay: 26 };
  };
  SPR.blanket = () => {
    const P = canvas(54, 30);
    const B = ["#b7a6ff", "#9886ec", "#6857bd", "#433685"];
    for (let y = 8; y < 21; y++) for (let x = 25; x < 46; x++) { const edge = y >= 19; const stripe = ((x - 25) % 7) < 2; P.set(x, y, edge ? B[2] : stripe ? B[0] : y < 10 ? B[0] : B[1]); }
    P.rect(23, 8, 3, 13, "#f1e8d6"); P.rect(23, 8, 1, 13, "#fffaf0"); P.rect(25, 8, 1, 13, "#d9cdb6");                                         // the folded top
    P.rect(25, 21, 21, 1, B[3]);
    P.outline();
    return { w: P.w, h: P.h, px: P.px, ax: 27, ay: 26 };
  };
  SPR.apple = () => {
    const P = canvas(11, 11);
    P.ell(5.5, 6.2, 3.6, 3.4, null, (dx, dy) => (dx < -0.25 && dy < -0.2 ? "#ff8a8a" : dx > 0.35 || dy > 0.55 ? "#b8303e" : "#e2475a"));
    P.set(4, 4, "#ffd0d0"); P.rect(5, 1, 1, 3, "#6b4426"); P.rect(6, 1, 2, 1, "#7fc86d"); P.set(7, 2, "#5aa35a");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 5, ay: 9 };
  };
  SPR.pear = () => {
    const P = canvas(11, 13);
    P.ell(5.5, 8.4, 3.7, 3.4, null, (dx, dy) => (dx < -0.25 && dy < -0.2 ? "#f2f29a" : dx > 0.35 || dy > 0.55 ? "#9aa83a" : "#cfd65a"));
    P.ell(5.5, 4.6, 2.3, 2.4, null, (dx, dy) => (dx < -0.2 ? "#f2f29a" : dx > 0.4 ? "#9aa83a" : "#cfd65a"));
    P.set(4, 4, "#fffbd0"); P.rect(5, 1, 1, 2, "#6b4426"); P.rect(6, 1, 2, 1, "#7fc86d");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 5, ay: 11 };
  };
  SPR.pieSlice = () => {
    const P = canvas(13, 9);
    P.rect(1, 6, 11, 2, "#e9ecf4"); P.rect(1, 7, 11, 1, "#c4c9d8");
    for (let y = 0; y < 5; y++) for (let x = 3 + (4 - y); x < 11; x++) P.set(x, y + 2, y === 0 ? "#ffd890" : x < 5 + (4 - y) ? "#e0506a" : y < 2 ? "#eab460" : "#d79a50");
    P.set(7, 3, "#ff8aa0"); P.set(9, 4, "#ff8aa0");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 6, ay: 8 };
  };
  SPR.leg = () => {
    const P = canvas(13, 9);
    P.ell(8, 4, 4.2, 3, null, (dx, dy) => (dx < -0.2 && dy < -0.2 ? "#f0b45a" : dy > 0.4 || dx > 0.5 ? "#985828" : "#c8823a"));
    P.rect(1, 6, 4, 1, "#fffaf0"); P.set(1, 5, "#fffaf0"); P.set(1, 7, "#fffaf0"); P.set(0, 5, "#f0e6d0"); P.set(0, 7, "#f0e6d0");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 6, ay: 8 };
  };
  SPR.pebble = () => {
    const P = canvas(8, 6);
    P.ell(4, 3.2, 3.2, 2.2, null, (dx, dy) => (dx < -0.2 && dy < -0.2 ? "#e8e6f0" : dy > 0.4 || dx > 0.5 ? "#7c7884" : "#a8b4d8"));
    P.set(3, 2, "#ffffff");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 4, ay: 5 };
  };
  SPR.page = () => {
    const P = canvas(10, 9);
    P.rect(1, 1, 8, 7, "#fbf6e6"); P.rect(7, 1, 2, 7, "#e6dcc0"); for (const y of [2, 4, 6]) P.rect(2, y, 4, 1, "#7f9ad6"); P.set(8, 1, "#d8ccae");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 5, ay: 8 };
  };
  SPR.needles = () => {
    const P = canvas(12, 6);
    for (let x = 1; x < 11; x++) { P.set(x, 2, "#e8ecf4"); P.set(x, 4, "#c8ccd8"); } P.set(0, 2, "#e65f5f"); P.set(0, 4, "#e65f5f");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 6, ay: 5 };
  };
  // feathers: each one from a bird flying about (village-core's flocks, the worm game's hunters), coloured to match it.
  //   q quill/shaft · a light vane · b vane · c shaded vane · e the edge (robin's rusty edge, bluebird's pale one…) · s streaks
  const FEATHERS = {
    plain: { name: "Feather", q: "#f4f2ec", a: "#ffffff", b: "#dfe4f0", c: "#aab2cc", e: "#ffffff" },
    robin: { name: "Robin feather", q: "#e2d6ca", a: "#8a7a72", b: "#6a5a54", c: "#4a3e3a", e: "#e87a3a" },
    sparrow: { name: "Sparrow feather", q: "#f2e6d0", a: "#d2b284", b: "#9a7650", c: "#4a3222", e: "#e8d8c0" },
    bluebird: { name: "Bluebird feather", q: "#eef2fa", a: "#7aa4ea", b: "#4f7fd0", c: "#3a5ea8", e: "#c4dafa" },
    cardinal: { name: "Cardinal feather", q: "#f8d8d0", a: "#f06a5c", b: "#d8423a", c: "#a82e2e", e: "#ff9e8e" },
    finch: { name: "Finch feather", q: "#fff6c8", a: "#f8e890", b: "#f2d24a", c: "#c8a830", e: "#3a3a3a" },
    crow: { name: "Crow feather", q: "#5a5a6a", a: "#3a3a4c", b: "#24242e", c: "#16161e", e: "#5a6aa8" },
  };
  // hand-pixelled in three sizes (lying on the ground / floating / in hand, the old style's smaller one, and the pocket
  // icon, diagonal): a bare quill at the base, the shaft curving up to a soft tip, the top vane wider than the bottom (as
  // on a real flight feather), barbs angled toward the tip (the darker pairs), and a little split in the top vane
  //   q shaft · a light vane · b vane · c shaded vane / barbs (a sparrow's streaks) · e the edge (robin's rusty edge…)
  const FEATHER_MAPS = {
    world: { ax: 8, ay: 5, rows: [".................", ".........eeee....", "....aaa.abcbbc...", "...bbcbbcqqqqqqa.", ".qqqqqqqqccbcc...", "...ccbccc........", "................."] },
    small: { ax: 6, ay: 4, rows: [".............", ".......eee...", "...ba.aqqqqa.", ".qqqqqqccc...", "...cccc......", "............."] },
    icon: { ax: 5, ay: 8, rows: ["...........", ".......eba.", "......ecqc.", "....a.bqc..", "...aacqc...", "..aabqc....", "..abqc.....", "...qc......", "..q........", "..........."] },
  };
  function featherSprite(sp, size = "world") {
    const m = FEATHER_MAPS[size] ?? FEATHER_MAPS.world, pal = FEATHERS[sp] ?? FEATHERS.plain;
    const P = canvas(m.rows[0].length, m.rows.length); P.map(m.rows, 0, 0, pal); P.outline();
    return { w: P.w, h: P.h, px: P.px, ax: m.ax, ay: m.ay };
  }
  SPR.feather = (sp) => featherSprite(sp || "plain");
  SPR.stick = () => {
    const P = canvas(16, 6);
    for (let x = 1; x < 15; x++) { const y = 3 + Math.round(Math.sin(x * 0.7) * 0.6); P.set(x, y, "#b47c46"); P.set(x, y + 1, "#7a4a2a"); }
    P.set(6, 2, "#7fc86d"); P.set(7, 1, "#7fc86d"); P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 8, ay: 5 };
  };
  SPR.yarn = () => {
    const P = canvas(10, 9);
    P.ell(5, 4.5, 3.6, 3.4, null, (dx, dy) => ((Math.round(dx * 4 + dy * 3) % 2) ? "#ff7aa8" : dx < -0.2 && dy < -0.2 ? "#ffc4d8" : "#d8507e"));
    P.set(8, 7, "#ff7aa8"); P.set(9, 8, "#ff7aa8"); P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 5, ay: 8 };
  };
  SPR.arrow = () => {
    const P = canvas(18, 5);
    for (let x = 3; x < 15; x++) P.set(x, 2, "#b47c46");
    P.set(15, 1, "#c8ccd8"); P.set(15, 2, "#e8ecf4"); P.set(15, 3, "#c8ccd8"); P.set(16, 2, "#c8ccd8");
    for (const [x, y] of [[1, 0], [2, 1], [1, 4], [2, 3], [3, 1], [3, 3]]) P.set(x, y, "#ff7a7a");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 9, ay: 4 };
  };
  SPR.bow = () => {
    const P = canvas(8, 20);
    for (let y = 1; y < 19; y++) { const x = 2 + Math.round(Math.sin((y / 19) * Math.PI) * 3); P.set(x, y, "#c08048"); P.set(x + 1, y, "#8a5a30"); P.set(1, y, "#f6f2e8"); }
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 4, ay: 19 };
  };
  SPR.sack = () => {
    const P = canvas(15, 17);
    P.ell(7.5, 10.5, 5.4, 5.2, null, (dx, dy) => (dx < -0.3 && dy < 0.2 ? "#e8c88e" : dx > 0.45 || dy > 0.6 ? "#8f6b4f" : "#c69c62"));
    P.rect(5, 3, 5, 3, "#c69c62"); P.rect(5, 3, 1, 3, "#e8c88e"); P.rect(4, 2, 7, 1, "#b48f5a"); P.rect(5, 5, 5, 1, "#a08353");                 // the gathered neck and the tie
    P.set(6, 10, "#a08353"); P.set(9, 12, "#a08353"); P.set(7, 13, "#a08353");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 7, ay: 15 };
  };
  // the straw practice dummy: a post, a stuffed sack body with rope bands, a burlap head with stitched eyes
  SPR.dummy = () => {
    const P = canvas(22, 40);
    P.rect(10, 22, 2, 16, WOOD.w); P.rect(11, 22, 1, 16, WOOD.d); P.rect(7, 37, 8, 2, WOOD.D);
    P.ell(11, 21, 6.6, 8, null, (dx, dy) => (dx < -0.35 && dy < 0 ? STRAW[0] : dx > 0.5 || dy > 0.6 ? STRAW[2] : STRAW[1]));
    for (const y of [16, 26]) P.rect(5, y, 13, 1, "#a07a48");
    P.rect(3, 17, 3, 2, STRAW[1]); P.rect(16, 17, 3, 2, STRAW[1]); P.set(2, 18, STRAW[0]); P.set(19, 18, STRAW[0]);              // stubby arms
    P.ell(11, 8, 5.2, 5.2, null, (dx, dy) => (dx < -0.3 && dy < -0.2 ? "#e8c88e" : dx > 0.45 || dy > 0.5 ? "#9c7a56" : "#c9a46a"));
    for (const [x, y] of [[8, 7], [9, 8], [8, 8], [9, 7], [13, 7], [14, 8], [13, 8], [14, 7]]) P.set(x, y, (x + y) % 2 ? "#2a1c24" : "#5a3a2a");
    P.rect(9, 11, 4, 1, "#7c2d3c"); P.set(12, 10, "#7c2d3c");
    for (const [x, y] of [[7, 2], [10, 1], [14, 2], [15, 4]]) P.set(x, y, STRAW[0]);
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 11, ay: 38 };
  };
  // the wooden club, lying on the ground: a cartoon caveman club (as the rig's): butt knob, twine grip with dark bands,
  // a shaft flaring into a big round knobbly head
  SPR.club = () => {
    const P = canvas(22, 12);
    const C = ["#bd8250", "#8f5a33", "#663d24"], G = ["#e2c48e", "#c09a64"], D = "#5e3820";
    P.set(1, 6, C[1]); P.set(1, 7, C[1]); P.set(1, 8, C[2]);                                                  // the butt knob
    for (let x = 2; x < 7; x++) { const band = x === 3 || x === 5; P.set(x, 7, band ? D : G[0]); P.set(x, 8, band ? D : G[1]); }
    for (let x = 7; x < 10; x++) { P.set(x, 6 - (x > 8 ? 1 : 0), C[0]); P.set(x, 7, C[1]); P.set(x, 8, C[2]); }  // the flare
    P.set(9, 6, C[1]);
    P.ell(14.5, 5.5, 5.2, 3.7, null, (dx, dy) => (dy < -0.35 && dx < 0.45 ? C[0] : dy > 0.4 || dx > 0.7 ? C[2] : C[1]));
    P.set(12, 1, C[0]); P.set(17, 1, C[1]); P.set(20, 5, C[2]); P.set(15, 10, C[2]);                            // knobs
    P.set(13, 4, D); P.set(17, 7, D); P.set(16, 6, C[2]); P.set(11, 3, C[0]);                                   // knots, grain, a glint
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 10, ay: 9 };
  };
  // scenery: a round leafy tree and a bush, in the night meadow's blue-greens
  SPR.tree = () => {
    const P = canvas(36, 50);
    P.rect(16, 30, 5, 18, WOOD.w); P.rect(16, 30, 1, 18, WOOD.W); P.rect(20, 30, 1, 18, WOOD.D); P.rect(14, 46, 9, 2, WOOD.d);
    const L = ["#6fa58f", "#4f8574", "#3a6a5f", "#2b5050"];
    for (const [cx, cy, r] of [[18, 20, 13], [10, 24, 8], [26, 24, 8], [18, 11, 9]]) P.ell(cx, cy, r, r * 0.9, null, (dx, dy) => (dy < -0.35 && dx < 0.2 ? L[0] : dy > 0.45 || dx > 0.6 ? L[2] : L[1]));
    for (const [x, y] of [[12, 14], [22, 18], [16, 26], [26, 12], [9, 22]]) P.set(x, y, L[0]);
    for (const [x, y] of [[14, 30], [24, 29], [19, 31]]) P.set(x, y, L[3]);
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 18, ay: 47 };
  };
  SPR.bush = () => {
    const P = canvas(22, 14);
    const L = ["#7cb39b", "#558c79", "#3d6d61"];
    for (const [cx, cy, r] of [[7, 8, 5.5], [14, 8, 5.5], [11, 5.5, 5]]) P.ell(cx, cy, r, r * 0.85, null, (dx, dy) => (dy < -0.3 && dx < 0.3 ? L[0] : dy > 0.5 ? L[2] : L[1]));
    P.set(9, 4, "#c3b4ff"); P.set(15, 6, "#ffd27a");
    P.outline(); return { w: P.w, h: P.h, px: P.px, ax: 11, ay: 12 };
  };
  const cache = {};
  // (a variant rides on the kind after a colon: "feather:robin")
  const Props = { sprite(kind) { if (kind in cache) return cache[kind]; const [k, v] = String(kind).split(":"); return (cache[kind] = SPR[k] ? SPR[k](v) : null); }, kinds: () => Object.keys(SPR), canvas,
    FEATHERS, featherSprite,
    // which picture a world thing (or a pocket slot) uses: a feather carries the bird it came from
    key: (o) => (o?.kind === "feather" && o.species && FEATHERS[o.species] ? "feather:" + o.species : o?.kind),
    // a sprite's pixels onto a <canvas> (the pocket icons and the old style use this)
    toCanvas(sp) { const c = document.createElement("canvas"); c.width = sp.w; c.height = sp.h; c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(sp.px.buffer.slice(0)), sp.w, sp.h), 0, 0); return c; } };

  // ---- the things
  const KINDS = {
    chair: { actions: ["sit"], label: { sit: "Sit" }, footprint: { w: 14, h: 6 }, anchor: { x: 0, y: 2 }, facing: "S", radius: 20 },
    bed: { actions: ["lieDown"], label: { lieDown: "Nap" }, footprint: { w: 46, h: 12 }, anchor: { x: 0, y: 4 }, facing: "E", radius: 30 },
    apple: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, carry: true },
    sack: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, carry: true },
    club: { actions: ["pickUp"], label: { pickUp: "Pick up Wooden Club" }, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, weapon: true, glint: true },
    tree: { actions: [], label: {}, footprint: { w: 10, h: 5 }, anchor: { x: 0, y: 0 }, facing: null, radius: 0 },
    bush: { actions: [], label: {}, footprint: { w: 16, h: 5 }, anchor: { x: 0, y: 0 }, facing: null, radius: 0 },
    dummy: { actions: [], label: {}, footprint: { w: 8, h: 4 }, anchor: { x: 0, y: 0 }, facing: null, radius: 0, hittable: true },
    // the homestead: fruit trees Pip can whack until the fruit falls; pears to pick up like apples
    fruitTree: { actions: [], label: {}, footprint: { w: 12, h: 6 }, anchor: { x: 0, y: 0 }, facing: null, radius: 0, hittable: true },
    pear: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, carry: true },
    pieSlice: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, carry: true },
    leg: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, carry: true },
    feather: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 14, carry: true },
    stick: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 16, carry: true },
    yarn: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true },
    arrow: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true },
    bow: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true },
    page: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true, glint: true },
    needles: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 14, carry: true },
    bigTree: { actions: [], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 0, hittable: true },
    pebble: { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 14, carry: true, glint: true },
  };
  // what everything is called (the prompts, the pockets, what he is holding): o.title wins (a spawner can say exactly
  // what it is), then the bird a feather came from, then the kind's name
  const NAMES = { chair: "Chair", bed: "Bed", apple: "Apple", pear: "Pear", pieSlice: "Slice of pie", leg: "Chicken leg", sack: "Sack", club: "Wooden club",
    dummy: "Practice dummy", fruitTree: "Fruit tree", bigTree: "Big tree", feather: "Feather", stick: "Stick", yarn: "Ball of yarn", arrow: "Arrow", bow: "Bow",
    page: "Pattern page", needles: "Fine needles", pebble: "Shiny pebble", rocker: "Rocking chair" };
  const nameOf = (o) => (typeof o === "string" ? (o.startsWith("feather:") ? FEATHERS[o.slice(8)]?.name : NAMES[o]) ?? o : o?.title ?? (o?.kind === "feather" && FEATHERS[o.species] ? FEATHERS[o.species].name : NAMES[o?.kind] ?? o?.kind ?? ""));
  function make(o) {
    const k = KINDS[o.kind] ?? {};
    return { id: o.id ?? o.kind + Math.random().toString(36).slice(2, 6), kind: o.kind, x: o.x, y: o.y, z: 0, footprint: o.footprint ?? k.footprint ?? null, anchor: o.anchor ?? k.anchor ?? { x: 0, y: 0 },
      facing: o.facing ?? k.facing ?? null, actions: o.actions ?? k.actions ?? [], labels: { ...(k.label ?? {}), ...(o.labels ?? {}) }, radius: o.radius ?? k.radius ?? 16, carry: Boolean(k.carry), hittable: Boolean(o.hittable ?? k.hittable), weapon: Boolean(k.weapon), glint: Boolean(k.glint),
      held: false, busy: false, wobble: 0, wv: 0, flash: 0 };
  }
  function create(list = []) {
    const objs = list.map(make);
    return {
      all: () => objs, get: (id) => objs.find((o) => o.id === id) ?? null,
      add(o) { const m = make(o); objs.push(m); return m; },
      remove(id) { const i = objs.findIndex((o) => o.id === id); if (i >= 0) objs.splice(i, 1); },
      // the nearest thing Pip can use right now (the one carried is never offered; carrying, only "put down" is)
      nearest(pip, extra = 0) {
        let best = null;
        for (const o of objs) {
          if (o.held || !o.actions.length) continue;
          if (pip.carrying && (o.carry || o.weapon)) continue;
          if (pip.weapon && o.weapon) continue;
          const ax = o.x + o.anchor.x, ay = o.y + o.anchor.y;
          const d = Math.hypot((pip.x - ax), (pip.y - ay) * 1.3);
          if (d <= o.radius + extra && (!best || d < best.d)) best = { obj: o, action: o.actions[0], label: o.labels[o.actions[0]] ?? (o.actions[0] === "pickUp" ? "Pick up " + nameOf(o) : o.actions[0]), d };
        }
        return best;
      },
      // stop Pip walking through furniture (the thing he's using doesn't count)
      collide(pip, except = null) {
        for (const o of objs) {
          if (!o.footprint || o === except || o.held) continue;
          const hw = o.footprint.w / 2 + 3, hh = o.footprint.h / 2 + 2, dx = pip.x - o.x, dy = pip.y - (o.y - o.footprint.h / 2);
          if (Math.abs(dx) < hw && Math.abs(dy) < hh) { const px = hw - Math.abs(dx), py = hh - Math.abs(dy); if (px < py) pip.x += Math.sign(dx || 1) * px; else pip.y += Math.sign(dy || 1) * py; }
        }
      },
    };
  }
  const starter = (cx = 0, cy = 0) => [
    { id: "dummy", kind: "dummy", x: cx + 70, y: cy + 10 },
    { id: "chair", kind: "chair", x: cx - 78, y: cy - 22 },
    { id: "apple", kind: "apple", x: cx + 22, y: cy + 56 },
    { id: "sack", kind: "sack", x: cx - 14, y: cy + 70 },
    { id: "club", kind: "club", x: cx + 40, y: cy - 30 },
    // scenery around the meadow (outside the practice patch)
    ...[[-330, -230, "tree"], [-190, -250, "tree"], [210, -240, "tree"], [380, -200, "tree"], [-420, -60, "tree"], [420, 30, "tree"], [-360, 170, "tree"], [-170, 250, "tree"], [150, 270, "tree"], [330, 230, "tree"],
      [-250, -140, "bush"], [270, -120, "bush"], [-230, 120, "bush"], [240, 140, "bush"], [60, -200, "bush"], [-60, 210, "bush"], [400, -60, "bush"], [-400, 280, "bush"]]
      .map(([x, y, kind], i) => ({ id: kind + i, kind, x: cx + x, y: cy + y })),
  ];
  Pip.Props = Props;
  Pip.Interact = { create, make, starter, KINDS, NAMES, nameOf };
})(typeof window !== "undefined" ? window : globalThis);
