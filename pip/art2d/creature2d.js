// The creature rig's 2D twin (creator PLAN §29.2, phase C48.2): the same part graph and pose, drawn in the 2D style's
// look. Four views (front, back, right, and left mirrored) like every 2D sprite; the 3D frame of that view is shrunk to
// 0.6× by an area-weighted majority vote, each 4-tone ramp folded to the 2D style's two tones (light and base → base,
// shadow and deep → shadow), the 3D outline voted to the 2D inner line, and a fresh one-pixel 2D ink outline round the
// smaller silhouette: the same rules as the game's look transform (shared/village-group-scenes.js flat2d, creator
// shared/post/look.mjs to2D), so a creature sits beside the family in 2D as it does in 3D. The eyes are stamped again
// after the shrink (a one-pixel eye must not be voted away).
//   Pip.Creature2D.render(rig, pose, { dir }) → { w, h, px (Uint32 ABGR), ax, ay, view, mirror }
//   Pip.Creature2D.frame(rig, pose, dir)      the same through a small cache
//   Pip.Creature2D.look2d(fr, ramps?)         any rig frame in the 2D look (ramps: [[4 packed tones]]; the rig's palette by default)
//   Pip.Creature2D.VIEW                       8 directions → the 4 views ({ view, mirror })
// Works in Node and the browser (no DOM). Needs engine/creature-rig.js.
(function (root) {
  "use strict";
  const Pip = root.Pip = root.Pip || {};
  if (Pip.Creature2D) return;
  const K2 = 0.6, INK2 = [0x2a, 0x1c, 0x24], INNER2 = [0x5c, 0x3b, 0x3b];
  const pk = (c) => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  const hx = (h) => { const n = parseInt(String(h).slice(1), 16); return (0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  const OUT = hx("#1d1630");
  // the 4 views of the 2D style: S front, N back, E right; W is E mirrored (the diagonals take their side)
  const VIEW = { S: { dir: "S", mirror: false }, N: { dir: "N", mirror: false }, E: { dir: "E", mirror: false }, SE: { dir: "E", mirror: false }, NE: { dir: "E", mirror: false }, W: { dir: "W", mirror: true }, SW: { dir: "W", mirror: true }, NW: { dir: "W", mirror: true } };
  let rigFold = null;
  function foldOf(ramps) {
    const m = new Map();
    for (const t of ramps) { if (!t || t.length < 4) continue; m.set(t[0], t[1]); m.set(t[1], t[1]); m.set(t[2], t[2]); m.set(t[3], t[2]); }
    m.set(OUT, -1); return m;
  }
  function defaultRamps() {
    if (rigFold) return rigFold;
    const out = [], PAL = Pip.Rig?.PAL ?? {}, STOCK = Pip.CreatureRig?.STOCK ?? {};
    for (const v of [...Object.values(PAL), ...Object.values(STOCK)]) if (Array.isArray(v) && v.length >= 4) out.push(v.map(hx));
    return (rigFold = out);
  }
  function look2d(fr, ramps) {
    const F = foldOf(ramps ?? defaultRamps());
    const w = fr.w, h = fr.h, W = Math.max(1, Math.round(w * K2)), H = Math.max(1, Math.round(h * K2)), px = fr.px;
    const cover = new Float32Array(W * H), win = new Uint32Array(W * H), inner = new Uint8Array(W * H);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const sx0 = X / K2, sx1 = (X + 1) / K2, sy0 = Y / K2, sy1 = (Y + 1) / K2, votes = new Map(); let cov = 0, ink = 0, area = 0;
      for (let sy = Math.floor(sy0); sy < Math.min(h, Math.ceil(sy1)); sy++) {
        const wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0); if (wy <= 0) continue;
        for (let sx = Math.floor(sx0); sx < Math.min(w, Math.ceil(sx1)); sx++) {
          const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0); if (wx <= 0) continue;
          const wg = wx * wy, v = px[sy * w + sx]; area += wg; if (!(v >>> 24)) continue;
          cov += wg; const c = F.has(v) ? F.get(v) : (v | 0xff000000) >>> 0; if (c === -1) { ink += wg; continue; }
          votes.set(c, (votes.get(c) ?? 0) + wg);
        }
      }
      const j = Y * W + X; cover[j] = area ? cov / area : 0;
      let best = 0, bw = 0; for (const [c, wg] of votes) if (wg > bw + 1e-9) { bw = wg; best = c; }
      if (best && !(ink > 0.5 * area && bw < ink * 0.6)) win[j] = best; else if (ink > 0) inner[j] = 1;
    }
    const S = new Uint8Array(W * H); for (let j = 0; j < S.length; j++) S[j] = cover[j] >= 0.42 ? 1 : 0;
    for (let pass = 0; pass < 2; pass++) for (let j = 0; j < S.length; j++) { if (!S[j] || win[j]) continue; for (const d of [-1, 1, -W, W]) { const q = j + d; if (q >= 0 && q < S.length && win[q]) { win[j] = win[q]; inner[j] = 0; break; } } }
    const out = new Uint32Array(W * H), ink2 = pk(INK2), in2 = pk(INNER2);
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const j = Y * W + X; if (!S[j]) continue;
      const edge = X === 0 || Y === 0 || X === W - 1 || Y === H - 1 || !S[j - 1] || !S[j + 1] || !S[j - W] || !S[j + W];
      out[j] = edge ? ink2 : win[j] || in2;
    }
    return { w: W, h: H, px: out, ax: Math.min(W - 1, Math.floor((fr.ax + 0.5) * K2)), ay: Math.min(H - 1, Math.max(0, Math.round((fr.ay + 1) * K2) - 1)) };
  }
  function render(rig0, pose, o = {}) {
    const CR = Pip.CreatureRig, rig = CR.compile(rig0), v = VIEW[o.dir ?? "S"] ?? VIEW.S;
    // (the west views: the east view's 2D frame flipped, so the two are exact mirrors after the 0.6× vote)
    const fr = CR.render(rig, pose, { dir: v.mirror ? "E" : v.dir, face: false });   // (the face's places only: it's drawn after the shrink)
    let out = look2d(fr, rig.mats.map((m) => m.tones));
    // the face again after the shrink (a small eye or mouth must not be voted away): the eyes a size smaller than the
    // 3D stamp (a big eye keeps its glint), the mouth and the blush in their small forms
    face2d(out, fr, rig);
    if (v.mirror) { const W = out.w, H = out.h, px = new Uint32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px[y * W + x] = out.px[y * W + (W - 1 - x)]; out = { ...out, px, ax: W - 1 - out.ax }; }
    return { ...out, view: v.dir, mirror: v.mirror, cls: fr.cls };
  }
  const EYE2 = [[2.6, ["d"], ["d"]], [3.4, ["d", "d"], ["d", "d"]], [4.4, ["wd", "dd"], ["d", "d"]], [99, ["wd", "dd", "dd"], ["w", "d", "d"]]];
  const MOUTH2 = { smile: [["m.m", ".m."], ["m"]], grin: [["mmm", ".m."], ["mm"]], fang: [["mmm", "T.T"], ["mT"]], o: [["m"], ["m"]], flat: [["mm"], ["m"]], cat: [["m.m"], ["m"]] };
  function face2d(out, fr, rig) {
    const CR = Pip.CreatureRig, FC = CR.FACE_COLOURS ?? {}, ink = pk(INK2), W = out.w, H = out.h;
    const at = (v) => Math.floor((v + 0.5) * K2);
    const stamp = (rows, x0, y0, col) => { for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) { const ch = rows[y][x]; if (ch === "." || !col[ch]) continue; const X = x0 + x, Y = y0 + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (out.px[j] && out.px[j] !== ink) out.px[j] = col[ch]; } };
    const lum = (h) => { const n = parseInt(String(h).slice(1), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
    const eyeHex = (rig.doc.parts ?? []).find((p) => p.shape?.kind === "eye" && p.shape.color)?.shape.color ?? "#1d1630";
    const col = { d: hx(eyeHex), w: hx(lum(eyeHex) > 0.72 ? "#1d1630" : "#ffffff") };
    const ys = [];
    for (const e of fr.eyes ?? []) {
      const st = EYE2.find((q) => e.r < q[0]) ?? EYE2[EYE2.length - 1]; let rows = e.side ? st[2] : st[1];
      if (e.side && e.fx < 0) rows = rows.map((s) => [...s].reverse().join(""));
      let x = Math.min(W - 1, at(e.x)); const y = Math.min(H - 1, at(e.y));
      // (in profile the eye sits on the face's very edge: after the shrink that can be the outline, so step it inward)
      const solid = (X) => out.px[y * W + X] && out.px[y * W + X] !== ink, f1 = e.fx >= 0 ? 1 : -1;
      for (let k = 0; k < 3 && e.side && !(solid(x) && solid(x + f1)); k++) x -= f1;   // (a pixel of face in front of it)
      const x0 = x - ((rows[0].length - 1) >> 1), y0 = y - ((rows.length - 1) >> 1);
      stamp(rows, x0, y0, e.d ? { d: e.d, w: e.g } : col); ys.push(y0 + rows.length);   // (the 3D eye's own colours)
    }
    if (fr.mouth && MOUTH2[fr.mouth.kind]) {
      let rows = MOUTH2[fr.mouth.kind][fr.mouth.side ? 1 : 0]; if (fr.mouth.side && fr.mouth.fx < 0) rows = rows.map((s) => [...s].reverse().join(""));
      const x = at(fr.mouth.x), y = Math.max(...ys, at(fr.mouth.y));
      stamp(rows, x - ((rows[0].length - 1) >> 1), y, { m: hx(FC.mouth ?? "#7c2d3c"), T: hx(FC.teeth ?? "#fffaf0"), t: hx(FC.tongue ?? "#ff8fa3") });
    }
    for (const b of fr.blush ?? []) stamp(["k"], at(b.x), at(b.y), { k: hx(FC.blush ?? "#ffa2ad") });
  }
  const cache = new Map();
  function frame(rig0, pose, dir = "S") {
    const CR = Pip.CreatureRig, rig = CR.compile(rig0), v = VIEW[dir] ?? VIEW.S;
    const k = rig.key + "|" + v.dir + "|" + JSON.stringify(CR.pose(rig, pose));
    let f = cache.get(k); if (f) { cache.delete(k); cache.set(k, f); return f; }
    f = render(rig, pose, { dir }); cache.set(k, f); if (cache.size > 800) cache.delete(cache.keys().next().value);
    return f;
  }
  Pip.Creature2D = { render, frame, look2d, VIEW, K2, clearCache: () => cache.clear() };
})(typeof window !== "undefined" ? window : globalThis);
