// Pip's Homestead: DOCUMENT PAGE LAYOUT (tools/map-editor/PLAN.md step 11.3, the last of it: "automatic page breaks when
// a page is full"). One pure function both the game's reader (shared/village-building-run.js) and the Docs room's preview
// (tools/map-editor/src/docs.js) lay pages out with, so a book breaks at the same words in both.
//
//   Village.DocLayout.layout(doc) → { pages: [{ blocks, src, cont }], from: [first laid-out page of each written page],
//                                     written: n, page: PAGE }
//     - every written page starts a new page, and a `break` block starts one too (it draws nothing);
//     - a page that is full runs onto the next: a paragraph is split between two words (the rest carries on without its
//       indent: `cont: true` on the block), a heading never sits alone at the bottom of a page (it moves with the next
//       block), a picture that doesn't fit goes to the next page whole;
//     - keep with previous: a short closing line (the written page's last block, one or two lines: "The End") is never
//       left alone on a page: blank spacer lines before it give way, else the paragraph before lends it two lines;
//     - the measure is an estimate in characters (no fonts are measured), so it is the same in the browser, the editor
//       and in Node, and it errs on the safe side: a page can end a line early, never spill.
//   Village.DocLayout.PAGE[kind] — the page box both draw with (width, height, padding, font size, line height).
//   Village.DocLayout.style(kind) — that box as inline CSS for a page element.
//   Village.DocLayout.plain(text) — the text as it is read (no ** / * marks), what is counted.
//
// Nothing is saved: a document's own pages stay as written (format "pip-doc" v1 is unchanged); the layout is worked out
// whenever the document is shown.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};

  // the page boxes (px): a book's page is half a 680 px spread; a letter or note one 420 px sheet
  const BOOK = { w: 340, h: 340, padX: 24, padTop: 22, padBottom: 30, font: 15, line: 1.5 };
  const SHEET = { w: 420, h: 400, padX: 24, padTop: 22, padBottom: 30, font: 15, line: 1.5 };
  const PAGE = { book: BOOK, recipe: BOOK, music: BOOK, letter: SHEET, note: SHEET, newspaper: SHEET, map: SHEET };
  const boxOf = (kind) => PAGE[kind] ?? SHEET;
  // (an average Georgia lowercase character is about 0.47 em; capitals count 1.4 characters, see wrap)
  const CH = 0.49, CH_BOLD = 0.55, BORDER = 2, GAP = 8;
  const KIND = {
    h1: { size: 19, bold: true, gap: 8 },
    h2: { size: 16, bold: true, gap: 6 },
    p: { size: null, bold: false, gap: GAP, indent: 1 },
    center: { size: null, bold: false, gap: GAP },
  };

  const plain = (s) => String(s ?? "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/\*(.+?)\*/g, "$1");
  const inner = (B) => ({ w: B.w - 2 * B.padX - 2 * BORDER, h: B.h - B.padTop - B.padBottom - 2 * BORDER });

  // the words of a text block, wrapped greedily into lines of at most `cpl` characters; the first line is shorter by the
  // indent. Each line remembers where its words are in the original text, so a split keeps the ** / * marks of each half.
  function wrap(text, cpl, indent) {
    const src = String(text ?? ""), words = [], re = /\S+/g; let m;
    const wide = (s) => s.length + 0.4 * (s.match(/[A-Z0-9MW@%&]/g) ?? []).length;
    while ((m = re.exec(src))) words.push({ at: m.index, end: m.index + m[0].length, n: wide(plain(m[0])) });
    const lines = []; let cur = null, room = cpl - indent;
    for (const w of words) {
      if (cur && cur.n + 1 + w.n <= room) { cur.n += 1 + w.n; cur.end = w.end; continue; }
      if (cur) { lines.push(cur); room = cpl; }
      // (a word longer than a line takes as many lines as it needs)
      let n = w.n; while (n > room && room > 0) { lines.push({ at: w.at, end: w.end, n: room }); n -= room; room = cpl; }
      cur = { at: w.at, end: w.end, n };
    }
    if (cur) lines.push(cur);
    return lines;
  }
  // a text block's measure in this box: its line height, its lines, the gap below
  function measure(b, B) {
    const K = KIND[b.t] ?? KIND.p, size = K.size ?? B.font, lineH = size * B.line, W = inner(B).w;
    const cpl = Math.max(8, Math.floor(W / (size * (K.bold ? CH_BOLD : CH))));
    const lines = wrap(b.text, cpl, K.indent && !b.cont ? 1 : 0);
    return { lineH, lines, gap: K.gap, h: Math.max(1, lines.length) * lineH + K.gap };
  }
  function imgH(b, B) {
    const P = b.paint ?? {}, W = inner(B).w, w = (P.w ?? 64) * 2, h = (P.h ?? 40) * 2;
    return (w > W ? Math.ceil(h * W / w) : h) + 12;   // (×2, scaled down to the page's width; 4 px above, 8 below)
  }
  // the text of a split block's lines [i, j) as a new block (it keeps its kind and marks; a later part is `cont`)
  function part(b, lines, i, j, cont) {
    const src = String(b.text ?? ""), from = i === 0 ? 0 : lines[i].at, to = j >= lines.length ? src.length : lines[j].at;
    let text = src.slice(from, to).trim();
    // (an emphasis cut in two is closed on the first half and reopened on the second)
    const open = (s) => { const bold = (s.match(/\*\*/g) ?? []).length % 2 === 1, it = ((s.replace(/\*\*/g, "").match(/\*/g) ?? []).length) % 2 === 1; return { bold, it }; };
    const before = open(src.slice(0, from)), inside = open(src.slice(0, to));
    if (before.bold) text = "**" + text; if (before.it) text = "*" + text;
    if (inside.it) text += "*"; if (inside.bold) text += "**";
    const o = Object.assign({}, b, { text }); if (cont) o.cont = true; else delete o.cont;
    return o;
  }

  // (keep with previous: a blank spacer block, and "is this the written page's last block?")
  const blank = (b) => (b?.t === "p" || b?.t === "center") && !plain(b.text).trim();
  const closing = (q, k) => q.slice(k + 1).every((x) => !x || x.t === "break");
  function layout(doc) {
    const d = doc ?? {}, B = boxOf(d.kind), H = inner(B).h, written = d.pages?.length ? d.pages : [{ blocks: [] }];
    const pages = [], from = [];
    for (let s = 0; s < written.length; s++) {
      let page = { blocks: [], src: s, cont: false }, used = 0;
      from.push(pages.length);
      const next = () => { pages.push(page); page = { blocks: [], src: s, cont: true }; used = 0; };
      const queue = (written[s]?.blocks ?? []).slice();
      for (let k = 0; k < queue.length; k++) {
        const b = queue[k];
        if (!b) continue;
        if (b.t === "break") { if (page.blocks.length) next(); continue; }
        if (b.t === "img") {
          const h = imgH(b, B);
          if (used + h > H && page.blocks.length) next();
          page.blocks.push(b); used += h; continue;
        }
        const M = measure(b, B), room = H - used;
        if (M.h <= room) {
          // (a heading at the foot of a page goes over with the block after it, when that block wouldn't start here)
          if ((b.t === "h1" || b.t === "h2") && page.blocks.length) {
            const nb = queue[k + 1];
            if (nb && nb.t !== "break") {
              const nh = nb.t === "img" ? imgH(nb, B) : Math.min(measure(nb, B).h, 2 * M.lineH + GAP);
              if (M.h + nh > room) { next(); }
            }
          }
          page.blocks.push(b); used += M.h; continue;
        }
        if (M.h - M.gap <= room) { page.blocks.push(b); used = H; continue; }   // (only its gap below doesn't fit)
        // KEEP WITH PREVIOUS: a short closing (the written page's last block, one or two lines: "The End", a signature)
        // never sits alone on a page of its own. The blank spacer lines just before it give way first (the space at a
        // page's foot collapses, as type does); if it still doesn't fit, the paragraph before it gives it its last two
        // lines to go over with
        if (page.blocks.length && closing(queue, k) && (b.t === "p" || b.t === "center") && M.lines.length <= 2) {
          let i = page.blocks.length, freed = 0;
          while (i > 0 && blank(page.blocks[i - 1])) { i--; freed += measure(page.blocks[i], B).h; }
          if (i > 0 && i < page.blocks.length && M.h - M.gap <= room + freed) { page.blocks.length = i; page.blocks.push(b); used = Math.min(H, used - freed + M.h); continue; }
          const pb = page.blocks[page.blocks.length - 1], PM = pb && (pb.t === "p" || pb.t === "center") ? measure(pb, B) : null;
          if (PM && PM.lines.length >= 4) {
            page.blocks.pop(); const n = PM.lines.length - 2;
            page.blocks.push(part(pb, PM.lines, 0, n, Boolean(pb.cont)));
            queue.splice(k, 0, part(pb, PM.lines, n, PM.lines.length, true));
            next(); k--; continue;
          }
        }
        // it doesn't fit: split a paragraph between lines (at least two lines on each side where it can); a heading or
        // a short block goes to the next page whole
        const fit = Math.floor((room - M.gap) / M.lineH);
        const splittable = (b.t === "p" || b.t === "center") && M.lines.length > 1;
        if (!splittable || fit < 2 || M.lines.length - fit < 1) {
          if (page.blocks.length) { next(); k--; continue; }
          // (alone on a page and still too tall: it's split anyway, a page at a time)
          if (!splittable) { page.blocks.push(b); used += M.h; continue; }
        }
        const n = Math.max(1, Math.min(fit, M.lines.length - 1));
        page.blocks.push(part(b, M.lines, 0, n, Boolean(b.cont))); used = H;
        queue.splice(k + 1, 0, part(b, M.lines, n, M.lines.length, true));
        next();
      }
      pages.push(page);
    }
    return { pages, from, written: written.length, page: B };
  }

  // a page element's box as inline CSS (the game's reader and the editor's preview draw the same box)
  function style(kind) {
    const B = boxOf(kind);
    return `box-sizing:border-box;width:${B.w}px;min-height:${B.h}px;padding:${B.padTop}px ${B.padX}px ${B.padBottom}px;font:${B.font}px/${B.line} Georgia,serif;border:${BORDER}px solid #8a6a44;position:relative`;
  }

  V.DocLayout = { layout, style, plain, PAGE, measure, wrap };
  if (typeof module !== "undefined" && module.exports) module.exports = V.DocLayout;
})(typeof window !== "undefined" ? window : globalThis);
