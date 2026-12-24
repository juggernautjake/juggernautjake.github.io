// Paint on a character's body (creator PLAN §7.5, step C8.3): tattoos, patches, dirt, birthmarks, freckles by hand,
// in both styles. The paint lives on the BODY, not on a picture: each body part has a small texture in its own
// coordinates (Village.Humanoid.partAt: the head and hair u around from the face and v up; the torso u around and v up
// the rings; each limb segment u around and v along the bone), so a patch on the left sleeve follows every act and
// every direction. Saved in the character document as "decals": one entry per painted part, palette-letter rows like
// the game's own art (a diff shows the texels that changed):
//   { "part": "torso", "w": 32, "h": 24, "rows": ["....aa..", …], "letters": { "a": "#7a4a2a" } }
// rows[0] is the top of the part (v = 1: the crown, the collar, a limb's far end) and x runs once round it (u 0 → 1,
// u = 0 the front of the head and torso).
//   Village.HumanoidPaint.apply3d(frame, doc)   paint a rig frame (it needs the pick buffer: Humanoid.render asks for it)
//   Village.HumanoidPaint.bake2d(spec, doc)     the 2D twin's head and torso rows with the paint (front, side, back; the
//                                               2D style has no room for paint on its 1–2 px limbs)
//   .hitAt(frame, x, y) → { part, u, v } (the character's own sides: a mirrored view's arms swap back) · .texel(part, u, v)
//   .get(doc, part, ix, iy) · .set(doc, part, ix, iy, hex | null) · .stamp(doc, part, ix, iy, name, hex) · .clear(doc, part)
//   .tidy(doc) · .count(doc) · PARTS · RES · LABELS · STAMPS
// Worker-safe (no DOM). Loaded by the creator suite; the game draws paint once it loads this file (C11).
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // texture sizes (u around × v up), close to the part's size in 3D pixels so a brush pixel is about one texel
  const RES = { head: [36, 14], hair: [36, 14], neck: [12, 4], torso: [32, 24],
    upperArmL: [10, 6], upperArmR: [10, 6], foreArmL: [10, 6], foreArmR: [10, 6], thighL: [12, 8], thighR: [12, 8], shinL: [12, 8], shinR: [12, 8] };
  const PARTS = Object.keys(RES);
  const LABELS = { head: "Head and face", hair: "Hair", neck: "Neck", torso: "Body (chest, back, belly)", upperArmL: "Left upper arm", upperArmR: "Right upper arm", foreArmL: "Left forearm and hand", foreArmR: "Right forearm and hand",
    thighL: "Left thigh", thighR: "Right thigh", shinL: "Left shin and foot", shinR: "Right shin and foot" };
  const LETTERS = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const SKIP = new Set([9, 10, 11]);   // gear (C9 dresses it), a tail, motion smears: no body paint

  // ---------------------------------------------------------------------------------------------- where on the body
  const swapLR = (p) => (p.endsWith("L") ? p.slice(0, -1) + "R" : p.endsWith("R") ? p.slice(0, -1) + "L" : p);
  // a mirrored view (SW, W, NW) is the other side's picture flipped: the arm drawn as "R" is the character's left
  function canonical(hit, mirror) { if (!hit) return null; return mirror ? { part: swapLR(hit.part), u: (1 - hit.u + 1) % 1, v: hit.v } : hit; }
  function hitAt(fr, x, y) {
    const pk = fr?.pick, H = V.Humanoid; if (!pk || !H) return null;
    const X = pk.mirror ? pk.w - 1 - x : x; if (X < 0 || y < 0 || X >= pk.w || y >= pk.h) return null;
    const i = y * pk.w + X; if (pk.mat[i] < 0 || SKIP.has(pk.grp[i])) return null;
    const h = H.partAt(fr, x, y); if (!h || !RES[h.part]) return null;
    return canonical(h, pk.mirror);
  }
  function texel(part, u, v) { const [w, h] = RES[part] ?? [8, 8]; return { ix: ((Math.floor(u * w) % w) + w) % w, iy: clamp(Math.floor((1 - v) * h), 0, h - 1) }; }

  // ---------------------------------------------------------------------------------------------- the data
  const layerOf = (doc, part) => (doc.decals ?? []).find((d) => d && d.part === part && Array.isArray(d.rows)) ?? null;
  function layer(doc, part, make) {
    let L = layerOf(doc, part); if (L || !make) return L;
    const [w, h] = RES[part]; L = { part, w, h, rows: Array.from({ length: h }, () => ".".repeat(w)), letters: {} };
    (doc.decals ??= []).push(L); return L;
  }
  function get(doc, part, ix, iy) { const L = layerOf(doc, part); if (!L) return null; const ch = L.rows[iy]?.[ix]; return ch && ch !== "." ? L.letters[ch] ?? null : null; }
  function letterFor(L, hex) {
    hex = String(hex).toLowerCase();
    for (const [k, v] of Object.entries(L.letters)) if (String(v).toLowerCase() === hex) return k;
    const used = new Set(L.rows.join("")); for (const k of Object.keys(L.letters)) if (!used.has(k)) delete L.letters[k];   // (free letters no pixel uses)
    const k = [...LETTERS].find((c) => !(c in L.letters)); if (!k) return null;
    L.letters[k] = hex; return k;
  }
  function set(doc, part, ix, iy, hex) {
    if (!RES[part]) return false;
    const L = layer(doc, part, hex != null); if (!L) return false;
    const ch = hex == null ? "." : letterFor(L, hex); if (!ch) return false;
    const r = L.rows[iy]; if (r == null || ix < 0 || ix >= r.length || r[ix] === ch) return false;
    L.rows[iy] = r.slice(0, ix) + ch + r.slice(ix + 1); return true;
  }
  // stamps: little ready-made decals in texels ("x" the colour, "y" its shadow, "w" a light, "k" dark stitches)
  const STAMPS = {
    patch: { label: "A sewn patch", hex: "#b0875a", rows: ["kxkxk", "xxxxx", "kxxyk", "xxxyx", "kxkxk"] },
    heart: { label: "A heart tattoo", hex: "#a8344a", rows: [".x.x.", "xxxxx", "xxxxx", ".xxx.", "..x.."] },
    anchor: { label: "An anchor tattoo", hex: "#3a4a7a", rows: ["..x..", ".xxx.", "..x..", "x.x.x", ".xxx."] },
    star: { label: "A star", hex: "#d8a83a", rows: ["..x..", "xxxxx", ".xxx.", ".x.x."] },
    dirt: { label: "Dirt and mud", hex: "#6a5034", rows: ["x..y.", ".xy.x", "y.xx.", ".x..y"] },
    birthmark: { label: "A birthmark", hex: "#b8705a", rows: [".xx", "xxx", "xx."] },
    scar: { label: "A scar line", hex: "#d89a8a", rows: ["x...", ".x..", "..x.", "...x"] },
    soot: { label: "A smudge of soot", hex: "#3a3038", rows: [".yx.", "xxyx", ".xy."] },
    flower: { label: "A little flower", hex: "#e8a0c0", rows: [".x.", "xwx", ".x."] },
  };
  const mixHex = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  function stamp(doc, part, ix, iy, name, hex) {
    const S = STAMPS[name]; if (!S || !RES[part]) return 0;
    const [w, h] = RES[part], c = hex ?? S.hex, cols = { x: c, y: mixHex(c, "#2a1c3a", 0.35), w: mixHex(c, "#fff4e0", 0.5), k: mixHex(c, "#1d1630", 0.55) };
    const oy = iy - Math.floor(S.rows.length / 2), ox = ix - Math.floor(S.rows[0].length / 2); let n = 0;
    S.rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) { const ch = r[x]; if (ch === ".") continue; const Y = oy + y; if (Y < 0 || Y >= h) continue; if (set(doc, part, ((ox + x) % w + w) % w, Y, cols[ch] ?? c)) n++; } });
    return n;
  }
  function clear(doc, part) { const n = (doc.decals ?? []).length; doc.decals = (doc.decals ?? []).filter((d) => d.part !== part); return n !== doc.decals.length; }
  // drop empty layers and unused letters (before saving)
  function tidy(doc) {
    if (!Array.isArray(doc.decals)) return doc;
    doc.decals = doc.decals.filter((L) => { if (!Array.isArray(L?.rows)) return true; const used = new Set(L.rows.join("").replace(/\./g, "")); for (const k of Object.keys(L.letters ?? {})) if (!used.has(k)) delete L.letters[k]; return used.size > 0; });
    return doc;
  }
  const count = (doc) => (doc.decals ?? []).reduce((a, L) => a + (Array.isArray(L?.rows) ? L.rows.join("").replace(/\./g, "").length : 0), 0);
  const painted = (doc) => (doc?.decals ?? []).some((L) => Array.isArray(L?.rows) && L.rows.some((r) => /[^.]/.test(r)));

  // ---------------------------------------------------------------------------------------------- 3D: paint a frame
  const pack = (h) => { const n = parseInt(h.slice(1, 7), 16); return ((255 << 24) | ((n & 255) << 16) | (((n >> 8) & 255) << 8) | ((n >> 16) & 255)) >>> 0; };
  const rampCache = new Map();
  const rampOf = (hex) => { let r = rampCache.get(hex); if (!r) { r = (V.Humanoid?.ramp(hex) ?? [hex, hex, hex, hex]).map(pack); rampCache.set(hex, r); if (rampCache.size > 400) rampCache.delete(rampCache.keys().next().value); } return r; };
  let names = null, nameN = 0;
  function tonesOf(mat) {
    const R = root.Pip?.Rig, M = R?.KIT?.MAT; if (!M) return null;
    const n = Object.keys(M).length; if (!names || n !== nameN) { names = []; for (const [k, i] of Object.entries(M)) names[i] = k; nameN = n; }
    const t = R.PAL[names[mat]]; return Array.isArray(t) ? t.map(pack) : null;
  }
  function apply3d(fr, doc) {
    if (!painted(doc) || !fr?.pick) return fr;
    const pk = fr.pick, W = fr.w, Hh = fr.h, tex = {};
    for (const L of doc.decals) if (RES[L.part] && Array.isArray(L.rows)) tex[L.part] = L;
    const tcache = new Map();
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      const X = pk.mirror ? W - 1 - x : x, i0 = y * W + X, m = pk.mat[i0]; if (m < 0 || SKIP.has(pk.grp[i0])) continue;
      const hit = hitAt(fr, x, y); if (!hit) continue; const L = tex[hit.part]; if (!L) continue;
      const { ix, iy } = texel(hit.part, hit.u, hit.v), ch = L.rows[iy]?.[ix]; if (!ch || ch === ".") continue;
      const hex = L.letters[ch]; if (!hex) continue;
      let T = tcache.get(m); if (T === undefined) { T = tonesOf(m); tcache.set(m, T); }
      const i = y * W + x, now = fr.px[i]; if (!T) continue;
      const tone = T.indexOf(now); if (tone < 0) continue;   // (eyes, mouths, brows and the face's marks stay on top)
      fr.px[i] = rampOf(hex)[tone];
    }
    return fr;
  }

  // ---------------------------------------------------------------------------------------------- 2D: bake into the rows
  // the 2D views see the body from the front (u 0 in the middle, the body's right on the viewer's left), the back
  // (u ½) and the side (the right side, u ¼; the other side is the same picture mirrored, as the 2D style draws it)
  const U0 = { front: 0.25, back: 0.75, side: 0.5 };
  const lower = (ch) => ch !== ch.toUpperCase();
  function bake2d(spec, doc) {
    if (!spec || !painted(doc)) return spec;
    const out = { ...spec, pal: { ...spec.pal } }, used = new Set(Object.keys(out.pal)), free = [..."acdegjkmnoprvxACDJUVXYZ0123456789"].filter((c) => !used.has(c));
    const H = V.Humanoid, letter = new Map();
    const lettersFor = (hex) => { let L = letter.get(hex); if (L) return L; if (free.length < 2) return null; const r = H?.ramp(hex) ?? [hex, hex, hex, hex]; L = [free.shift(), free.shift()]; out.pal[L[0]] = mixHex(r[1], r[0], 0.25); out.pal[L[1]] = r[2]; letter.set(hex, L); return L; };
    const tex = {}; for (const L of doc.decals) if (RES[L.part] && Array.isArray(L.rows)) tex[L.part] = L;
    const paintRows = (rows, view, part, vTop, vBot, letters) => {
      const L = tex[part]; if (!L || !rows) return rows;
      const n = rows.length, w = Math.max(...rows.map((r) => r.length));
      return rows.map((r, j) => {
        const v = vTop - (vTop - vBot) * (j + 0.5) / n; if (v < 0 || v > 1) return r;
        let s = "";
        for (let x = 0; x < r.length; x++) {
          const ch = r[x]; if (ch === "." || !letters.includes(ch)) { s += ch; continue; }
          const u = ((U0[view] - 0.5 * (x + 0.5) / w) % 1 + 1) % 1, { ix, iy } = texel(part, u, v), c = L.rows[iy]?.[ix];
          const hex = c && c !== "." ? L.letters[c] : null, pair = hex ? lettersFor(hex) : null;
          s += pair ? pair[lower(ch) ? 1 : 0] : ch;
        }
        return s;
      });
    };
    const fam = Boolean(doc.twin2d?.spec);
    for (const [k, view] of [["F", "front"], ["S", "side"], ["B", "back"]]) {
      out["torso" + k] = paintRows(out["torso" + k], view, "torso", 0.95, out.dress ? 0.5 : 0.36, "TtKLlSs");
      if (fam) continue;
      const head = out["head" + k]; if (!head) continue;
      out["head" + k] = paintRows(paintRows(head, view, "head", 1, 0, "Ssz"), view, "hair", 1, 0, "Hh");
      if (out.skirtF && k !== "S") out["skirt" + k] = paintRows(out["skirt" + k], view, "torso", 0.36, 0.0, "Tt");
    }
    return out;
  }

  V.HumanoidPaint = { RES, PARTS, LABELS, STAMPS, LETTERS, hitAt, canonical, texel, layer, get, set, stamp, clear, tidy, count, painted, apply3d, bake2d };
})(typeof window !== "undefined" ? window : globalThis);
