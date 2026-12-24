// Asset wave W4, batch new-docs — DOCUMENTS as items (CATALOGUE B.10 "Documents", B.11): the farmhouse's books as real
// books you can read (A Tale of Highmere, The Hollow King, Pip's Big Book of Knights, Moonsteel: A Smith's Notes) and the
// new document items (a recipe card, the seed catalogue, a postcard, a telegram, sheet music, Pip's journal, the farm
// ledger, a hymnal, a primer, a field guide to the birds, a WANTED poster, a train ticket). Each one points at a document
// (def.doc: assets/docs/<id>.json, authored in the map editor's Docs workspace and bundled into shared/village-docs.js)
// and Use opens it in the building runtime's reader (shared/village-building-run.js openDoc: books as a two-page spread,
// letters and notes as one sheet). The world library's own books open too now: the almanac, the family Bible and the
// storybook (their texts were the house's BOOKS lines). The story letter (letter.js) is untouched.
// Pen ground / icon / held in both styles; models lying closed, open (a spread) and in a stack. Dev console / editor only.
(function (root) {
  "use strict";
  const V = root.Village || {}, IK = V.ItemKit, WL = V.WorldLib;
  if (!IK || !IK.D || !WL || !WL.kit) { console.warn("items-new-docs3d: needs art3d/items-new-food3d.js (IK.D)"); return; }
  const { slab } = WL.kit, ST = IK.ST;
  const PAPER = ["#fffaf0", "#f4ecd4", "#d8ccae", "#a8987a"], INK = "#4a4a6a", LINE = "#9aa0b8", GILT = "#e0aa4a";
  const COVER = {
    highmere: ["#6a6aa8", "#3a3a6a", "#2a2a4c", "#18182e"], hollow: ["#6a5a8a", "#3a2e52", "#281e3a", "#160f22"], knights: ["#f08a7a", "#a83a32", "#7a2626", "#4e1616"],
    moon: ["#a8b8e0", "#4e6290", "#36466a", "#222c48"], green: ["#8cc084", "#5e9a5e", "#437444", "#2c4e30"], brown: ["#a8906a", "#7a6248", "#5a4632", "#3a2c1e"],
    navy: ["#6a7aa8", "#2c3a5a", "#1e2840", "#121a2a"], tan: ["#f0d8a0", "#c8a060", "#9a7a44", "#6a5230"], seed: ["#d8f0a8", "#86c056", "#5c9a44", "#3a6c38"],
  };
  // a book lying closed (cover up, the page block's edge at the front and the right) and standing (the icon)
  function bookFlat(p, x, y, B, w = 12, d = 5.4, deco) {
    p.rect(x, y + d, w, 1, B[2]); p.rect(x + 1, y + d - 1, w - 1, 1, PAPER[1]); for (let i = x + 2; i < x + w; i += 2) p.set(i, y + d - 1, PAPER[2]);
    p.rect(x, y, w, d - 1, B[1]); p.rect(x, y, w, 1, B[0]); p.rect(x, y, 2, d - 1, B[2]); p.set(x, y, B[1]); p.rect(x + w - 1, y + 1, 1, d - 2, B[2]);
    if (deco) deco(p, x, y, w, d);
  }
  function bookUp(p, x, y, B, w = 9, h = 12, deco) {
    p.rect(x + w - 1, y + 1, 1, h - 2, PAPER[1]);
    p.rect(x, y, w - 1, h, B[1]); p.rect(x, y, w - 1, 1, B[0]); p.rect(x + 2, y + 1, 1, h - 2, B[0]); p.rect(x, y, 2, h, B[2]); p.rect(x, y + h - 1, w - 1, 1, B[2]);
    for (const yy of [y + 2, y + h - 3]) p.rect(x, yy, 2, 1, GILT);
    if (deco) deco(p, x + 1, y, w - 2, h, true);
  }
  const emblem = (kind) => (p, x, y, w, d, up) => {
    const cx = x + w / 2 + (up ? 0.5 : 1), cy = y + (up ? d * 0.45 : d * 0.45);
    if (kind === "tower") { p.rect(cx - 0.5, cy - (up ? 2.5 : 1.2), 1.4, up ? 5 : 2.4, GILT); p.set(cx, cy - (up ? 3.4 : 1.8), "#a0c8ff"); }
    else if (kind === "crown") { p.rect(cx - 1.5, cy, 3.4, 1, GILT); for (const dx of [-1.5, 0, 1.5]) p.set(cx + dx, cy - 1, GILT); }
    else if (kind === "moon") { p.ell(cx, cy, 1.4, 1.4, (dx) => (dx < 0.2 ? "#e8f0ff" : null)); }
    else if (kind === "leaf") { p.ell(cx, cy, 1.4, up ? 2 : 1, "#d8f0a8"); }
    else { p.rect(x + 2, y + 1, w - 3, 1, GILT); }
  };
  const pages = (kind) => ({ states: ["open", "stack"], own: ["open"], build(S, st, C, K, pc, H) {
    if (st === "open") {   // a spread, lying open: the boards and two curved page blocks
      const cov = K.matAt(1, -3, null) || "leather";
      S.box(-8.5, 8.5, -7, 0, 0, 0.7, cov, { part: "boards" });
      S.fn([-8, -6.6, 0.6, -0.2, -0.4, 2.4], (x, y, z) => Math.max(-6.6 - y, y + 0.4, -8 - x, x + 0.2, 0.6 - z, z - (1.4 + 0.8 * Math.sin(Math.min(1, (x + 8) / 7.8) * Math.PI * 0.9))), "paper", { part: "pageL", tex: (x, y, z, n) => (n[2] > 0.6 && Math.floor(-y) % 2 === 1 && x < -1.4 && x > -7 ? -0.3 : null) });
      S.fn([0.2, -6.6, 0.6, 8, -0.4, 2.4], (x, y, z) => Math.max(-6.6 - y, y + 0.4, 0.2 - x, x - 8, 0.6 - z, z - (1.4 + 0.8 * Math.sin(Math.min(1, (8 - x) / 7.8) * Math.PI * 0.9))), "paper", { part: "pageR", tex: (x, y, z, n) => (n[2] > 0.6 && Math.floor(-y) % 2 === 1 && x > 1.4 && x < 7 ? -0.3 : null) });
      return;
    }
    IK.SHAPES.flat(S, st, C, K, pc, { t: 2.6 });
  }, regionMap: { paper: "paper", leather: "fabric" } });
  const docItem = (kind, name, cat, w3, h3, draw, icon, def, model) => IK.add({ kind, name, cat, w3, h3, draw, icon: icon || null,
    def: Object.assign({ stack: 1, lines: ["Let's see what it says…"], hint: "" }, ST({ value: 1 }), def), model });
  const book = (kind, name, B, emb, doc, def, w = 12, d = 5.4) => docItem(kind, name, "item/book", w + 1, d + 2, (p) => bookFlat(p, 0, 0.5, B, w, d, emblem(emb)), { w3: 10, h3: 13, draw: (p) => bookUp(p, 0, 0, B, 9, 12, emblem(emb)) },
    Object.assign({ doc, stack: 5 }, def), pages(kind));

  // ---- the four books from the farmhouse's shelf (village-house.js BOOKS), now readable
  book("bookHighmere", "A Tale of Highmere", COVER.highmere, "tower", "book_highmere", { lines: ["\"Far to the north, past the grey hills…\"", "The tower where the snow never melts."], hint: "An old blue book with a gilt tower on the cover. Use it to read it.", rarity: "uncommon", value: 4, classAffinity: ["mage"] });
  book("bookHollowKing", "The Hollow King", COVER.hollow, "crown", "book_hollowking", { lines: ["A scary one. Brr.", "Bar the door and keep the fire lit."], hint: "A thin purple book of an old, scary story. Use it to read it.", value: 2, classAffinity: ["cleric"] });
  book("bookKnights", "Pip's Big Book of Knights", COVER.knights, "crown", "book_knights", { lines: ["Sir Bramble!", "A good knight always eats his vegetables."], hint: "Pip's favourite picture book about knights. Use it to read it.", value: 2, classAffinity: ["warrior"] }, 13, 6);
  book("bookMoonsteel", "Moonsteel: A Smith's Notes", COVER.moon, "moon", "book_moonsteel", { lines: ["A smith's notebook. About MOONSTEEL.", "\"Silver-blue and light as frost.\""], hint: "A smith's leather notebook about Moonsteel. Use it to read it.", rarity: "uncommon", value: 6, classAffinity: ["warrior", "mage"] });
  // ---- the new document items
  const flatDoc = (t = 0.5, more = []) => ({ shape: "flat", t, states: ["open", "stack"].concat(more) });
  docItem("recipeCard", "Recipe card", "item/paper", 10, 7, (p) => { slab(p, 0.5, 0.5, 9, 6, PAPER); p.rect(1.5, 1.5, 7, 0.8, "#c84a4a"); for (const y of [3, 4.4]) p.rect(1.5, y, 6, 0.6, INK); }, null,
    { doc: "doc_recipe_cornbread", stack: 10, lines: ["Mom's cornbread recipe!", "\"…eleven times.\" Hey!"], hint: "A recipe card in Mom's handwriting. Use it to read it." }, flatDoc(0.4));
  docItem("seedCatalogue", "Seed catalogue", "item/book", 11, 8, (p) => { bookFlat(p, 0, 0.5, COVER.seed, 10, 5, (q, x, y, w) => { q.ell(x + w / 2 + 1, y + 2.4, 1.6, 1.2, "#e04a2a"); q.rect(x + 2, y + 1, w - 4, 0.6, "#ffffff"); }); }, null,
    { doc: "doc_seed_catalogue", stack: 3, lines: ["A seed catalogue! Mammoth pumpkins!", "Two hundred pounds?!"], hint: "Burpee's Farm Annual, all the seeds a farm could want. Use it to read it." }, pages("seedCatalogue"));
  docItem("postcard", "Postcard", "item/paper", 11, 8, (p) => { slab(p, 0.5, 0.5, 10, 7, PAPER); p.rect(1.5, 1.5, 4, 4.5, "#a8c8e8"); p.rect(1.5, 4.5, 4, 1.5, "#d8b45e"); p.rect(7.5, 1.5, 2, 2, "#c84a4a"); p.set(7.5, 1.5, "#6a8ac8"); for (const y of [4, 5.4]) p.rect(6.5, y, 3, 0.6, INK); }, null,
    { doc: "doc_postcard", stack: 10, lines: ["A postcard from Aunt Hattie!", "Wheat as tall as a fence!"], hint: "A picture postcard from Kansas. Use it to read it." }, flatDoc(0.4));
  docItem("telegram", "Telegram", "item/paper", 11, 8, (p) => { slab(p, 0.5, 0.5, 10, 7, ["#fff6d0", "#f4e4a8", "#d8c480", "#a8945a"]); p.rect(1.5, 1.4, 8, 0.8, "#4a4a4a"); for (const y of [3.2, 4.6]) p.rect(1.5, y, 8, 0.8, "#ffffff"); }, null,
    { doc: "doc_telegram", stack: 5, lines: ["A telegram! STOP! …STOP what?", "\"Do not let GrandPip cook.\""], hint: "A Western Union telegram, the words pasted on in strips. Use it to read it." }, flatDoc(0.4));
  docItem("sheetMusic", "Sheet music", "item/paper", 10, 12, (p) => { slab(p, 0.5, 0.5, 9, 11, ["#fbf0d0", "#ecd8a8", "#c8b07a", "#8a7448"]); for (let r = 0; r < 3; r++) for (let l = 0; l < 3; l++) p.rect(1.5, 2 + r * 3 + l * 0.8, 7, 0.4, "#8a7448"); for (const [x, y] of [[3, 2.5], [5, 3.2], [7, 5.4], [4, 8.6]]) p.set(x, y, "#2a1c24"); }, null,
    { doc: "doc_sheet_music", stack: 10, lines: ["Homestead Hoedown! In GrandPip's writing.", "FAST! FAST!"], hint: "GrandPip's tune written out for the fiddle. Use it to read it.", tune: "theme" }, flatDoc(0.4, ["hung"]));
  book("diary", "Pip's journal", COVER.green, "star", "doc_diary", { lines: ["MY JURNAL. Keep out, Biscuit.", "Today I found a shiny pebble…"], hint: "Pip's own journal. PRIVIT. Use it to read it.", stack: 1, value: 0 }, 9, 4.6);
  book("ledger", "Farm ledger", COVER.brown, "none", "doc_ledger", { lines: ["Mom's accounts. Eggs, butter, peppermints…", "Hey, that's my peppermints!"], hint: "Mom's farm account book. Use it to read it.", stack: 1, value: 1 }, 12, 5);
  book("hymnal", "Hymnal", COVER.navy, "none", "doc_hymnal", { lines: ["Shall we gather at the river…", "There's a pressed violet in it."], hint: "A pocket hymnal from the church. Use it to read it.", value: 1, classAffinity: ["cleric"] }, 9, 4.6);
  book("primer", "McGuffey's primer", COVER.tan, "none", "doc_primer", { lines: ["A cat. A rat.", "Somebody wrote \"Biscuit\" in it."], hint: "A school primer for learning to read. Use it to read it.", value: 1 }, 10, 4.8);
  book("fieldGuide", "Field guide to the birds", COVER.green, "leaf", "doc_field_guide", { lines: ["Birds! With coloured plates!", "The barn owl: a white heart of a face."], hint: "A pocket guide to the birds of the prairie. Use it to read it.", value: 3, classAffinity: ["ranger"] }, 10, 5);
  docItem("wantedPoster", "WANTED poster", "item/paper", 12, 14, (p) => { slab(p, 0.5, 0.5, 11, 13, ["#fbf0d0", "#ecd8a8", "#c8b07a", "#8a7448"]); p.rect(2, 1.5, 8, 1.4, "#2a1c24"); p.ell(6, 7, 3, 2.6, "#8a7a6a"); p.rect(4.6, 6.4, 2.8, 0.8, "#2a1c24"); for (const y of [10.6, 12]) p.rect(2, y, 8, 0.6, INK); }, null,
    { doc: "doc_wanted", stack: 5, lines: ["WANTED: for the theft of eleven pies!", "That's… definitely a raccoon."], hint: "A WANTED poster from town. Use it to read it." }, flatDoc(0.4, ["hung"]));
  docItem("trainTicket", "Train ticket", "item/paper", 9, 6, (p) => { slab(p, 0.5, 0.5, 8, 5, ["#f0f4d8", "#d8e4b0", "#b0c088", "#808c5c"]); p.rect(1.5, 1.4, 6, 0.8, "#4a6a3a"); p.rect(1.5, 3, 4, 0.6, INK); p.ell(7, 3.6, 0.6, 0.6, null); }, null,
    { doc: "doc_train_ticket", stack: 5, lines: ["A train ticket! \"To see the sea.\"", "Someday!"], hint: "A railway ticket, punched twice. Use it to read it.", value: 1 }, flatDoc(0.3));
  IK.batch("new-docs", ["bookHighmere", "bookHollowKing", "bookKnights", "bookMoonsteel", "recipeCard", "seedCatalogue", "postcard", "telegram", "sheetMusic", "diary", "ledger", "hymnal", "primer", "fieldGuide", "wantedPoster", "trainTicket"]);

  // ---- the world library's books: the almanac, the family Bible and the storybook open as documents too
  IK.linkDoc("almanac", "book_almanac"); IK.linkDoc("familyBible", "book_bible"); IK.linkDoc("storybook", "book_storybook");
})(typeof window !== "undefined" ? window : globalThis);
