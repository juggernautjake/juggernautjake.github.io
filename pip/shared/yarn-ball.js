// The yarn ball painter: ONE shape for every kind of yarn (the owner: "the same general shape and size, they just vary
// in coloration, and sometimes in texture"). A round wound ball with its wrap lines and a loose tail end, painted as pixel
// art from a look spec, at two sizes: "big" (the 3D style's world scale: ground sprite, held prop, satchel icon) and
// "small" (the 2D style's ground sprite; render2d outlines it in its own ink). Cached per kind + size (bounded: one entry
// per yarn kind there is).
//   look spec { base, light, dark, strand (the wrap-line colour), texture: "plain" | "fuzzy" | "metallic" (a sheen
//     band) | "sparkle" (glints) | "glow" (a glowing core; the sparks are game particles, not the sprite) | "speckled" |
//     "striped" | "marbled" | "glossy" | "knobbly" | "rainbow" (or a list of them), accent, accent2, accent3, hi, glow,
//     colors: [..] (rainbow bands) }
//   Village.YarnBall.lookOf(kind) → its spec (the yarn catalogue's look.ball, or one guessed from its look's colours
//     and finish words, so a yarn added to the catalogue later just works; unknown kinds look like wool)
//   .grid(kind | spec, size) → { rows, pal } (char map, no outline: the Small2D / icon-map format)
//   .sprite(kind, size) → { w, h, px, ax, ay, cx, cy } (outlined like every prop: Pip.Props.canvas)
//   .canvas(kind, size) → <canvas> · .iconURL(kind) → data URL · .is(kind) → is it a yarn
// It wires itself into Pip.Props.sprite (3D ground / held) and Village.Small2D (2D ground) for every catalogue yarn;
// inventory.js asks it for the satchel icons.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // ---- the one silhouette, at two sizes (X = ball, S = a wrap line of the wound strand, T = the loose tail end)
  const SHAPE = {
    big: { r: 4, rows: ["..SSXX....", ".XXXSXX...", "SSXXXSXX..", "XXSXXXSX..", "XXXSXXXS..", "SSXXSXXS..", ".SSXXSXT..", "..SXXS..TT"] },
    small: { r: 2.5, rows: [".XSX..", "SXXSX.", "XSXXS.", "XXSXX.", ".XXS.T"] },
  };

  // ---- colour helpers
  const HEX = /^#[0-9a-f]{6}$/i;
  const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const hx = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hx(A.map((v, i) => v + (B[i] - v) * t)); };
  const ok = (h) => typeof h === "string" && HEX.test(h);
  const firstHex = (s) => (typeof s === "string" ? s.match(/#[0-9a-f]{6}/gi) ?? [] : []);
  const hashS = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
  const hash = (x, y, s) => { let h = Math.imul(x * 374761393 + y * 668265263 + s * 2246822519, 3266489917) >>> 0; h = Math.imul(h ^ (h >>> 15), 2654435761) >>> 0; return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

  // ---- the looks of the yarns that are things today (the catalogue's look.ball carries all of them; these are the
  // fallback if the catalogue isn't loaded)
  const WOOL = { base: "#e9dcc0", light: "#fbf4e4", dark: "#c2aa82", strand: "#a88e64", texture: "fuzzy", accent: "#fffaf0" };
  const CORE = {
    yarn: WOOL,
    steelYarn: { base: "#a9b8d4", light: "#dbe6f6", dark: "#5f6e90", strand: "#5a78b4", texture: "metallic", accent: "#86b6ec", hi: "#ffffff" },
    bubblegum: { base: "#ff6fb8", light: "#ffa8d8", dark: "#d23e8c", strand: "#e2559e", texture: ["glossy", "speckled"], accent: "#ffd6ec", accent2: "#f08ac0", hi: "#ffffff" },
    emberthread: { base: "#e8642a", light: "#ff9a4a", dark: "#9a3414", strand: "#b8461a", texture: ["marbled", "glow"], accent: "#ffb03a", accent2: "#c24a1a", glow: "#fff0b0" },
  };

  // ---- a spec from the catalogue's look (for yarns without a hand-picked look.ball)
  const WORDS = [["glow", /glow|ember|pulse|blink|lava|hearth/], ["metallic", /metal|shine|sheen|mirror|brass|steel|scaly/], ["sparkle", /sparkl|glint|twinkl|facet|star|crystal|prism|glitter/],
    ["glossy", /gloss|glassy|shiny|slick|lustr|rubbery/], ["marbled", /swirl|marbl|cloud|ribbon|ripple|wave|shift/], ["speckled", /speck|fleck|dots|spots|rust/],
    ["striped", /stripe|lines|streak/], ["knobbly", /knobb|nubb|lump|bump|slub/], ["fuzzy", /fuzz|soft|plush|halo|fluff|velvet|down/]];
  function derive(look) {
    const m = ok(look?.main) ? look.main : firstHex(look?.main)[0] ?? "#e9dcc0", sh = ok(look?.shade) ? look.shade : mix(m, "#1d1630", 0.35);
    const ac = ok(look?.accent) ? look.accent : firstHex(look?.accent)[0] ?? mix(m, "#ffffff", 0.6), fin = String(look?.finish ?? "");
    const tex = WORDS.filter(([, re]) => re.test(fin)).map(([t]) => t).slice(0, 2);
    const cols = firstHex(look?.accent).length > 1 ? firstHex(look.accent) : null;
    return { base: m, light: mix(m, "#ffffff", 0.45), dark: sh, strand: mix(m, sh, 0.85), accent: ac, texture: cols ? ["rainbow"] : tex.length ? tex : ["plain"], colors: cols ?? undefined };
  }
  const specCache = {};
  function lookOf(kind) {
    if (specCache[kind]) return specCache[kind];
    const Y = V.YarnCatalogue?.YARNS?.[kind];
    const s = Y?.look?.ball ?? CORE[kind] ?? (Y ? derive(Y.look) : WOOL);
    return (specCache[kind] = s);
  }
  const isYarn = (kind) => typeof kind === "string" && (Boolean(V.YarnCatalogue?.YARNS?.[kind]) || Boolean(CORE[kind]) || Boolean(V.Tailoring?.YARNS?.[kind]));

  // ---- the painter: per pixel of the silhouette, a palette letter
  //   L light · B base · D dark · K deep rim · S wrap line · s line in the light · d line in the dark · W highlight ·
  //   A accent · a accent2 · c accent3 · G glow core · T the tail · 1..8 rainbow / confetti colours (u..| in the shade)
  const LIGHTS = "12345678", DARKS = "uvwxyz{|", UP = { K: "D", D: "B", B: "L", L: "L" };
  function grid(what, size = "big") {
    const sp = typeof what === "string" ? lookOf(what) : what, SH = SHAPE[size] ?? SHAPE.big, r = SH.r, seed = hashS(sp.seed ?? sp.base + sp.strand);
    const tex = new Set([].concat(sp.texture ?? "plain")), big = size !== "small";
    // the wraps: the lines in SHAPE; the bands between them (for stripes and rainbows) counted along the diagonal
    const isLine = (x, y) => SH.rows[y]?.[x] === "S";
    const rows = SH.rows.map((row, y) => [...row].map((ch, x) => {
      if (ch === ".") return ".";
      if (ch === "T") return "T";
      const nx = (x + 0.5 - r) / r, ny = (y + 0.5 - r) / r, d = Math.hypot(nx, ny), lit = -(nx * 0.55 + ny * 0.85), h = hash(x, y, seed);
      // shading: lit from the upper left, a deep rim at the lower right
      let tone = lit > 0.42 ? "L" : lit < -0.7 && d > 0.75 ? "K" : lit < -0.3 ? "D" : "B";
      const line = ch === "S", band = Math.floor(Math.hypot(x + 0.5 - r * 2.25, y + 0.5 - r * 2.25) / (r * 0.66));
      // each wrap is a rounded strand: the groove (the line) dark, the strand's near side just past it catching the light
      if (!line && tone !== "K" && (isLine(x + 1, y) || isLine(x, y - 1))) tone = UP[tone];
      let c = line ? (tone === "L" ? "s" : tone === "B" ? "S" : "d") : tone;
      const body = !line;
      if (tex.has("striped") && body && band % 2) c = tone === "L" || tone === "B" ? "A" : "a";
      const nC = sp.colors?.length || 1;
      if (tex.has("rainbow") && body) c = (tone === "D" || tone === "K" ? DARKS : LIGHTS)[(band + (y > r * 1.4 ? 1 : 0)) % nC];
      if (tex.has("marbled") && body) { const m = Math.sin(nx * 4.2 + ny * 2.3 + 1.8 * Math.sin(ny * 3.4 - nx * 1.6 + (seed % 7))); if (m > 0.6) c = tone === "K" ? "a" : "A"; else if (m < -0.8 && tone !== "L") c = "a"; }
      if (tex.has("glow")) { if (d < (big ? 0.3 : 0.42)) c = "G"; else if (d < (big ? 0.58 : 0.5) && !line) c = "A"; }
      if (tex.has("metallic")) { const b = Math.abs(nx * 0.75 - ny * 0.66 + 0.12); if (b < 0.16) c = "W"; else if (b < 0.34 && tone !== "K") c = line ? "s" : "L"; }
      if (tex.has("glossy")) { if (Math.hypot(nx + 0.42, ny + 0.48) < (big ? 0.3 : 0.45)) c = "W"; }
      if (tex.has("fuzzy") && big) { if (line && h < 0.15) c = tone; else if (!line && h > 0.8) c = tone === "D" ? "B" : tone === "B" ? "L" : tone === "K" ? "D" : "A"; }
      if (tex.has("knobbly") && body) { if (hash(x, y, seed + 3) > 0.74) c = "L"; else if (hash(x - 1, y - 1, seed + 3) > 0.74) c = "D"; }
      if (tex.has("speckled") && body && hash(x, y, seed + 11) > (big ? 0.76 : 0.8) && c !== "W" && c !== "G") c = tone === "D" || tone === "K" ? "a" : "A";
      if (tex.has("confetti") && body && hash(x, y, seed + 31) > (big ? 0.72 : 0.72) && c !== "W") c = LIGHTS[Math.floor(hash(y, x, seed + 37) * nC)];
      if (tex.has("sparkle")) { const g = hash(x, y, seed + 23); if (g > (big ? 0.88 : 0.84)) c = "W"; else if (g > 0.8 && big) c = "c"; }
      return c;
    }).join(""));
    const acc = sp.accent ?? mix(sp.base, "#ffffff", 0.5);
    const pal = { L: sp.light, B: sp.base, D: sp.dark, K: sp.deep ?? mix(sp.dark, "#1d1630", 0.3), S: sp.strand, s: mix(sp.strand, sp.light, 0.15), d: mix(sp.strand, mix(sp.dark, "#1d1630", 0.3), 0.6),
      W: sp.hi ?? mix(sp.light, "#ffffff", 0.7), A: acc, a: sp.accent2 ?? mix(acc, sp.dark, 0.45), c: sp.accent3 ?? acc, G: sp.glow ?? mix(acc, "#ffffff", 0.6), T: sp.tail ?? (tex.has("glow") ? acc : sp.base) };
    (sp.colors?.length ? sp.colors : [sp.base]).forEach((col, i) => { pal[LIGHTS[i]] = col; pal[DARKS[i]] = mix(col, sp.dark, 0.5); });
    return { rows, pal };
  }

  // ---- outlined sprites, canvases and icons (cached per kind + size; one entry per yarn kind)
  const sprC = {}, canC = {}, urlC = {};
  function sprite(kind, size = "big") {
    const key = kind + "|" + size; if (sprC[key]) return sprC[key];
    const Pr = root.Pip?.Props; if (!Pr?.canvas) return null;
    const g = grid(kind, size), C = Pr.canvas(g.rows[0].length + 2, g.rows.length + 2); C.map(g.rows, 1, 1, g.pal); C.outline();
    const r = SHAPE[size]?.r ?? 4;
    return (sprC[key] = { w: C.w, h: C.h, px: C.px, ax: 1 + Math.round(r), ay: 1 + Math.round(r * 2), cx: 1 + r, cy: 1 + r });
  }
  function canvas(kind, size = "big") {
    const key = kind + "|" + size; if (canC[key]) return canC[key];
    const sp = sprite(kind, size); if (!sp || !root.document) return null;
    return (canC[key] = root.Pip.Props.toCanvas(sp));
  }
  const iconURL = (kind) => urlC[kind] ?? (urlC[kind] = canvas(kind, "big")?.toDataURL() ?? "");

  V.YarnBall = { SHAPE, lookOf, grid, sprite, canvas, iconURL, is: isYarn, mix, WOOL };

  // ---- wire it in: the 3D style's props (ground, held) and the 2D style's little ground sprites, for every yarn
  const Pr = root.Pip?.Props;
  if (Pr?.sprite) { const _sprite = Pr.sprite.bind(Pr); Pr.sprite = (kind, state) => (isYarn(kind) ? sprite(kind, "big") : _sprite(kind, state)); }
  V.Small2D = V.Small2D || {};
  for (const k of new Set([...Object.keys(CORE), ...Object.keys(V.YarnCatalogue?.YARNS ?? {})])) {
    let s2 = null;
    Object.defineProperty(V.Small2D, k, { configurable: true, enumerable: true, get: () => (s2 ??= grid(k, "small")), set: () => {} });   // (lazy; a later "set" can't swap the look back)
  }
})(typeof window !== "undefined" ? window : globalThis);
