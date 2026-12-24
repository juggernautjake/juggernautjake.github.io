// Pip's Homestead: the scene camera and the on-screen effects layer (creator PLAN §21.3 "Camera" / "Look and sound",
// phase C22). Both styles share it: the renderers ask it where the camera is (one anchored line each in render3d.js and
// render2d.js, outdoors and indoors), and game.js paints the effects over the finished frame (one anchored line in its
// safeDraw), so the letterbox, fades, flashes, the lightning bolt, tints and the 2× zoom are pixel-for-pixel the same
// idea in 3D and 2D, on the shared state only. Text (titles, captions, chapter names), the choice box, the "press to
// continue" prompt and the skip hint are DOM over the stage (crisp at any size, readable by screen readers).
//   Village.SceneFx = { camAt(game, x, y) → { x, y } | null, post(game, canvas), tick(game, dtWall), reset(game),
//     text(game, kind, text, dur), choice(game, { prompt, choices, def }) → box, prompt(game, text) → box,
//     hint(game, on), reducedMotion() }
// game.cam (the camera hook, null = following Pip as always): { mode: "pan" | "hold" | "follow" | "frame" | "back",
//   from, to | target(), t0, dur, zoom: 1 | 2, shake: { s, until } } — set by the scene player; the camera always goes
//   back to Pip at the end of a scene and on a skip (decision O40).
// game.sceneFx: { box (letterbox 0..1), boxTo, fade { a, to, color, rate }, flash { a, color, rate }, tint { a, to, color,
//   vig, rate }, bolt { x, age, seed } } — eased on the wall clock by tick().
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));
  const now = () => (root.performance ?? Date).now() / 1000;
  const hexRGB = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h ?? "")); const n = m ? parseInt(m[1], 16) : 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  function reducedMotion(game) {
    if (game?.settings?.reduceMotion != null) return Boolean(game.settings.reduceMotion);
    try { return Boolean(root.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches); } catch { return false; }
  }
  const fxOf = (game) => (game.sceneFx ??= { box: 0, boxTo: 0, boxRate: 2, fade: { a: 0, to: 0, color: "#000000", rate: 1.25 }, flash: { a: 0, color: "#ffffff", rate: 3 }, tint: { a: 0, to: 0, color: "#1a2050", vig: 0, rate: 1.25 }, bolt: null });

  // ---------------------------------------------------------------------------------------------- the camera hook
  // called by both renderers once a frame with where they'd look (on Pip, before they clamp to the world's edges)
  function camAt(game, bx, by) {
    const c = game.cam;
    game._camBase = { x: bx, y: by };
    if (!c || !c.mode) { game._camLast = { x: bx, y: by }; return null; }
    const T = typeof c.target === "function" ? c.target() : c.mode === "back" ? { x: bx, y: by } : c.to;
    if (!T) { game._camLast = { x: bx, y: by }; return null; }
    const from = c.from ?? game._camLast ?? { x: bx, y: by };
    const k = c.dur > 0 ? ease(clamp((now() - c.t0) / c.dur, 0, 1)) : 1;
    const x = from.x + (T.x - from.x) * k, y = from.y + (T.y - from.y) * k;
    if (k >= 1 && c.mode === "back") { game.cam = c.zoom > 1 ? { mode: null, zoom: c.zoom } : null; }
    else if (k >= 1 && c.mode === "pan") { c.mode = "hold"; c.to = { x: T.x, y: T.y }; c.from = null; }
    game._camLast = { x, y };
    return { x: Math.round(x), y: Math.round(y) };
  }

  // ---------------------------------------------------------------------------------------------- the effects (wall clock)
  function tick(game, dt) {
    const F = fxOf(game);
    F.box += clamp(F.boxTo - F.box, -dt * F.boxRate, dt * F.boxRate);
    const f = F.fade; f.a += clamp(f.to - f.a, -dt * f.rate, dt * f.rate);
    const fl = F.flash; if (fl.a > 0) fl.a = Math.max(0, fl.a - dt * fl.rate);
    const tn = F.tint; tn.a += clamp(tn.to - tn.a, -dt * tn.rate, dt * tn.rate);
    if (F.bolt) { F.bolt.age += dt; if (F.bolt.age > 0.2 && !F.bolt.re) { F.bolt.re = true; fl.a = Math.max(fl.a, 0.6); } if (F.bolt.age > 0.7) F.bolt = null; }
    const sh = game.cam?.shake; if (sh && now() > sh.until) game.cam.shake = null;
  }
  function reset(game) {
    const F = fxOf(game);
    F.box = F.boxTo = 0; F.fade.a = F.fade.to = 0; F.flash.a = 0; F.tint.a = F.tint.to = 0; F.tint.vig = 0; F.bolt = null;
    game.cam = null;
    for (const el of game.overlay?.querySelectorAll?.(".scn-title, .scn-choice, .scn-prompt") ?? []) el.remove();
    hint(game, false);
  }
  let zc = null, sc = null;
  const canvasOf = (w, h, old) => { const c = old ?? root.document.createElement("canvas"); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };
  // over the finished frame (game.js safeDraw, both styles): zoom, shake, tint, bolt, flash, fade, letterbox
  function post(game, cv) {
    const F = game.sceneFx, cam = game.cam;
    const zoom = cam?.zoom === 2 ? 2 : 1, shake = cam?.shake && !reducedMotion(game) ? cam.shake.s : 0;
    if (!F && zoom === 1 && !shake) return;
    if (F && !F.box && !F.fade.a && !F.flash.a && !F.tint.a && !F.bolt && zoom === 1 && !shake) return;
    const g = cv.getContext("2d"), W = cv.width, H = cv.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.imageSmoothingEnabled = false;
    // the 2× zoom (whole pixels only, decision O40): the middle of the picture, around where the camera looks, doubled
    if (zoom === 2 || shake) {
      zc = canvasOf(W, H, zc); const z = zc.getContext("2d"); z.imageSmoothingEnabled = false; z.clearRect(0, 0, W, H); z.drawImage(cv, 0, 0);
      const ox = shake ? Math.round((Math.random() * 2 - 1) * shake) : 0, oy = shake ? Math.round((Math.random() * 2 - 1) * shake) : 0;
      g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
      if (zoom === 2) { const sw = Math.floor(W / 2), sh2 = Math.floor(H / 2), sx = clamp(Math.round(W / 2 - sw / 2), 0, W - sw), sy = clamp(Math.round(H * 0.56 - sh2 * 0.56), 0, H - sh2); g.drawImage(zc, sx, sy, sw, sh2, ox, oy, sw * 2, sh2 * 2); }
      else g.drawImage(zc, ox, oy);
    }
    if (!F) return;
    if (F.tint.a > 0.001) {
      const [r, gg, b] = hexRGB(F.tint.color); g.fillStyle = `rgba(${r},${gg},${b},${(F.tint.a).toFixed(3)})`; g.fillRect(0, 0, W, H);
      if (F.tint.vig > 0) { const rg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7); rg.addColorStop(0, "rgba(0,0,0,0)"); rg.addColorStop(1, `rgba(0,0,0,${(F.tint.vig * F.tint.a / Math.max(0.01, F.tint.to || F.tint.a)).toFixed(3)})`); g.fillStyle = rg; g.fillRect(0, 0, W, H); }
    }
    if (F.bolt) {   // a jagged bolt from the top of the sky (screen space; the same seed draws the same bolt in both styles)
      let s = F.bolt.seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
      const x0 = Math.round(F.bolt.x * W), y1 = Math.round(H * 0.45), a = clamp(1 - F.bolt.age / 0.7, 0, 1);
      const pts = [[x0, 0]]; let x = x0; for (let y = 0; y < y1; y += 3 + Math.floor(rnd() * 4)) { x += Math.round((rnd() - 0.5) * 6); pts.push([x, y]); }
      g.globalAlpha = a; g.strokeStyle = "#e8eeff"; g.lineWidth = Math.max(1, Math.round(W / 220));
      g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px + 0.5, py + 0.5) : g.moveTo(px + 0.5, py + 0.5))); g.stroke();
      g.strokeStyle = "#ffffff"; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1;
    }
    if (F.flash.a > 0.001) { const [r, gg, b] = hexRGB(F.flash.color); g.fillStyle = `rgba(${r},${gg},${b},${clamp(F.flash.a, 0, 1).toFixed(3)})`; g.fillRect(0, 0, W, H); }
    if (F.fade.a > 0.001) { const [r, gg, b] = hexRGB(F.fade.color); g.fillStyle = `rgba(${r},${gg},${b},${clamp(F.fade.a, 0, 1).toFixed(3)})`; g.fillRect(0, 0, W, H); }
    if (F.box > 0.001) { const h = Math.round(H * 0.11 * ease(clamp(F.box, 0, 1))); g.fillStyle = "#000"; g.fillRect(0, 0, W, h); g.fillRect(0, H - h, W, h); }
  }

  // ---------------------------------------------------------------------------------------------- the DOM bits
  const CSS = `.scn-title{position:absolute;left:50%;transform:translateX(-50%);z-index:26;pointer-events:none;text-align:center;color:#f7efd9;text-shadow:0 2px 0 #1d1630,0 0 12px #000a;font:600 clamp(18px,4.2vmin,40px)/1.15 "Pixelify Sans",ui-monospace,monospace;opacity:0;transition:opacity .45s ease;white-space:pre-line;max-width:86%}
.scn-title.on{opacity:1}.scn-title.title{top:38%}.scn-title.chapter{top:16%;font-size:clamp(14px,3vmin,28px);letter-spacing:.08em;color:#ffd27a}.scn-title.caption{bottom:15%;font:500 clamp(13px,2.4vmin,20px)/1.3 "Atkinson Hyperlegible",system-ui,sans-serif;background:#11161bcc;padding:4px 12px;border-radius:8px;text-shadow:none}
.scn-choice,.scn-prompt{position:absolute;left:50%;transform:translateX(-50%);z-index:27;pointer-events:auto;background:#f4e9cf;color:#3a2a1c;border:2px solid #7a5a36;border-radius:10px;box-shadow:0 4px 0 #0007;font:600 clamp(13px,2.2vmin,18px)/1.3 "Atkinson Hyperlegible",system-ui,sans-serif}
.scn-choice{bottom:16%;padding:10px 14px;min-width:min(320px,80%)}.scn-choice p{margin:0 0 6px}.scn-choice ol{margin:0;padding:0;list-style:none}
.scn-choice li{padding:3px 8px;border-radius:6px;cursor:pointer}.scn-choice li.on{background:#7a5a36;color:#fff6e0}.scn-choice li b{display:inline-block;min-width:1.4em;opacity:.7}
.scn-prompt{bottom:16%;padding:4px 14px}.scn-hint{position:absolute;right:10px;bottom:8px;z-index:26;pointer-events:none;color:#f4ecd8;opacity:.75;font:600 11px "Pixelify Sans",ui-monospace,monospace;text-shadow:0 1px 0 #000}
@media (prefers-reduced-motion:reduce){.scn-title{transition:none}}`;
  let styled = false;
  function el(game, cls, html) {
    const ov = game.overlay; if (!ov || !root.document) return null;
    if (!styled) { styled = true; const st = root.document.createElement("style"); st.textContent = CSS; root.document.head.appendChild(st); }
    const e = root.document.createElement("div"); e.className = cls; if (html != null) e.innerHTML = html; ov.appendChild(e); return e;
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // a title card, a caption at the bottom or a chapter name, for dur seconds (wall clock)
  function text(game, kind, t, dur = 2.5) {
    for (const o of game.overlay?.querySelectorAll?.(".scn-title." + kind) ?? []) o.remove();
    const e = el(game, "scn-title " + kind); if (!e) return null;
    e.textContent = t; e.setAttribute("role", "status"); e.setAttribute("aria-live", "polite");
    requestAnimationFrame?.(() => e.classList.add("on"));
    setTimeout(() => { e.classList.remove("on"); setTimeout(() => e.remove(), 500); }, Math.max(300, dur * 1000 - 450));
    return e;
  }
  // Pip's choice: a parchment box with the answers (keys: arrows / 1–4 move, Enter / E pick; Esc takes the default)
  function choice(game, { prompt, choices, def = 0 }) {
    const e = el(game, "scn-choice", `${prompt ? `<p>${esc(prompt)}</p>` : ""}<ol role="listbox">${choices.map((c, i) => `<li role="option" data-i="${i}"><b>${i + 1}</b>${esc(c.text)}</li>`).join("")}</ol>`);
    const box = { el: e, sel: clamp(def | 0, 0, choices.length - 1), picked: null };
    const show = () => { for (const li of e?.querySelectorAll("li") ?? []) { const on = +li.dataset.i === box.sel; li.classList.toggle("on", on); li.setAttribute("aria-selected", String(on)); } };
    e?.addEventListener("pointerdown", (ev) => { const li = ev.target.closest("li"); if (!li) return; ev.preventDefault(); ev.stopPropagation(); box.sel = +li.dataset.i; box.picked = box.sel; });
    box.key = (code) => {
      if (code === "ArrowUp" || code === "KeyW") box.sel = (box.sel + choices.length - 1) % choices.length;
      else if (code === "ArrowDown" || code === "KeyS") box.sel = (box.sel + 1) % choices.length;
      else if (/^Digit[1-4]$/.test(code) && +code.slice(5) <= choices.length) box.sel = +code.slice(5) - 1;
      else if (code === "Enter" || code === "Space" || code === "KeyE") box.picked = box.sel;
      else if (code === "Escape") box.picked = clamp(def | 0, 0, choices.length - 1);   // (closing the box never exits the game: it takes the default)
      else return false;
      show(); return true;
    };
    box.close = () => e?.remove();
    show(); return box;
  }
  function prompt(game, t) { const e = el(game, "scn-prompt"); if (e) { e.textContent = t; e.setAttribute("role", "status"); } return { el: e, close: () => e?.remove() }; }
  let hintEl = null;
  function hint(game, on, t = "Esc: skip") {
    if (!on) { hintEl?.remove(); hintEl = null; return; }
    if (!hintEl || !hintEl.isConnected) hintEl = el(game, "scn-hint");
    if (hintEl) hintEl.textContent = t;
  }
  // (a quick-time event's prompt is painted last, over the bars and fades: shared/village-scene-qte.js, creator C24)
  const postAll = (game, cv) => { post(game, cv); if (game?.sceneQte) V.SceneQte?.paint?.(game, cv); };
  V.SceneFx = { camAt, post: postAll, tick, reset, text, choice, prompt, hint, reducedMotion, fxOf };
})(typeof window !== "undefined" ? window : globalThis);
