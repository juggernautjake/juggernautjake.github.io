// Mom's knitting station (tools/house-interior.md §6): two doors into one system, tailoring.js's (game.tailor).
//   - The yarn basket, used directly: a two-panel window, the basket's yarn on the left, Pip's satchel on the right:
//     click (one) / shift-click (all) / drag to put yarn IN or take it back OUT (Mom, if she's about: "Taking some back?
//     That's fine, sweetie.").
//   - The needle case: her needle tiers (wooden → fine → bone → steel → moonsteel → enchanted), what each one opens and
//     how much faster she knits, the next tier's materials (have / need) and an Upgrade button.
//   - Through Mom: her knitting panel's Ask / Basket / Needles pages (tailoring.js); its Needles page is drawn here too
//     (needlesHTML), so both doors show the very same thing.
//   Village.KnitStation.install(game) → game.knitStation { openBasket(), openNeedles(), openMom(tab = "ask"),
//     close(), isOpen, which ("basket" | "needles" | null), onKey(e), needleIcon(key) }
//   Village.KnitStation.needlesHTML(game, { sel, i }) → the needle page's HTML (one [data-i] Upgrade button).
//   Also: the "oldBone" item (Biscuit's old bone, for bone needles): once Mom has fine needles, one turns up by his dog
//   house (his stash) whenever Pip has none; drawn on the ground in both styles and as a satchel icon.
//   Needle icons: the interior kit's (Village.Interior "needles" sprite, art3d/interior3d-props.js) when it's loaded,
//   else the same crossed pair painted here in the same colours.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip, INV = V.Inventory, TL = V.Tailoring;
  if (!INV || !TL) return;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---- the new thing: Biscuit's old bone (stats standard: tools/treasure-spec.md)
  INV.ITEMS.oldBone = { name: "Biscuit's old bone", stack: 5, lines: ["Eww, slobbery. But strong!", "Sorry, Biscuit. It's for Mom."], hint: "From Biscuit's stash by his dog house. Mom can have bone needles made from it (+ 2 sticks): the needle case.",
    rarity: "uncommon", value: 2, slot: null, stats: null, classAffinity: [], abilities: [] };
  // (the crafted fine needles get the standard fields too)
  if (INV.ITEMS.needles) Object.assign(INV.ITEMS.needles, { rarity: INV.ITEMS.needles.rarity ?? "uncommon", value: INV.ITEMS.needles.value ?? 4, slot: INV.ITEMS.needles.slot ?? null, stats: INV.ITEMS.needles.stats ?? null });
  if (V.ItemStats?.STATS) { V.ItemStats.STATS.oldBone = { rarity: "uncommon", value: 2, slot: null, stats: null }; V.ItemStats.STATS.needles ??= { rarity: "uncommon", value: 4, slot: null, stats: null }; }
  const BONE = { pal: { w: "#fffaf0", b: "#ece2c8", s: "#c9bc9c", d: "#9a8a6a" },
    big: ["ww.......ww", "wbw.....wbw", ".wbbbbbbbs.", "sbs.....sbs", "ss.......ss"], small: ["w...w", ".bbs.", "s...s"],
    icon: ["...........", "ww......ww.", "wbw....wbw.", ".wbbbbbbs..", ".sbbbbbbs..", "sbs....sbs.", "ss......ss.", "..........."] };
  if (P?.Props?.sprite) {
    let big = null;
    const _sprite = P.Props.sprite.bind(P.Props);
    P.Props.sprite = (kind, state) => {
      if (kind !== "oldBone") return _sprite(kind, state);
      if (!big) { const C = P.Props.canvas(BONE.big[0].length + 2, BONE.big.length + 2); C.map(BONE.big, 1, 1, BONE.pal); C.outline(); big = { w: C.w, h: C.h, px: C.px, ax: 6, ay: 6 }; }
      return big;
    };
  }
  V.Small2D = V.Small2D || {}; V.Small2D.oldBone = { rows: BONE.small, pal: BONE.pal };
  const I = P?.Interact;
  if (I?.KINDS && !I.KINDS.oldBone) I.KINDS.oldBone = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 14, carry: true, glint: true };
  if (I?.NAMES) I.NAMES.oldBone = "Biscuit's old bone";
  const iconCache = {};
  const _icon = INV.iconURL;
  INV.iconURL = (kind) => {
    if (kind !== "oldBone" || !root.document) return _icon(kind);
    if (iconCache.bone) return iconCache.bone;
    const c = document.createElement("canvas"); c.width = 11; c.height = 10; const g = c.getContext("2d");
    BONE.icon.forEach((r, y) => [...r].forEach((ch, x) => { if (BONE.pal[ch]) { g.fillStyle = BONE.pal[ch]; g.fillRect(x, y + 1, 1, 1); } }));
    return (iconCache.bone = c.toDataURL());
  };

  // ---- the needle icons: one crossed pair per tier
  const NCOL = {
    wooden: { shaft: ["#e0a868", "#b47c46", "#7a4c26"], knob: ["#e06a6a", "#a83a3a"] },
    fine: { shaft: ["#f6dcaa", "#d4ac70", "#9a7444"], knob: ["#7ac0a0", "#3a8068"] },
    bone: { shaft: ["#fffcf0", "#ece2c8", "#b8a684"], knob: ["#d8ccb0", "#8e7c68"] },
    steel: { shaft: ["#ffffff", "#c8d0dc", "#7a8498"], knob: ["#f2c14a", "#9a6a24"] },
    moonsteel: { shaft: ["#f4f8ff", "#a8c0e8", "#5a6ea8"], knob: ["#e8f0ff", "#7a8ac8"], glint: "#ffffff" },
    enchanted: { shaft: ["#fff2ff", "#e0a8f8", "#9a58d0"], knob: ["#ffd27a", "#ff8a3c"], glint: "#fff6c0" },
  };
  function needleIcon(key) {
    if (!root.document) return "";
    if (iconCache["n:" + key]) return iconCache["n:" + key];
    const kit = V.Interior?.get?.("3d", "needles", key);
    if (kit?.c) return (iconCache["n:" + key] = kit.c.toDataURL());
    const N = NCOL[key] ?? NCOL.wooden, c = document.createElement("canvas"); c.width = 14; c.height = 14; const g = c.getContext("2d");
    const px = (x, y, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    const needle = (x0, y0, x1, y1) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; px(x, y, i > n - 2 ? N.shaft[2] : N.shaft[1]); if (i > 1 && i < n - 2) px(x + 1, y, N.shaft[0]); }
      px(x0, y0, N.knob[0]); px(x0 + 1, y0, N.knob[1]); px(x0, y0 + 1, N.knob[1]); px(x0 + 1, y0 + 1, N.knob[1]);
    };
    needle(1, 1, 11, 12); needle(11, 1, 1, 12);
    for (const [x, y] of [[5, 8], [7, 8], [6, 9], [7, 9]]) px(x, y, "#e2707a");
    if (N.glint) { px(6, 5, N.glint); px(12, 9, N.glint); if (key === "enchanted") { px(3, 10, "#ffb0e0"); px(10, 0, "#ffd27a"); } }
    return (iconCache["n:" + key] = c.toDataURL());
  }

  // ---- the needle page (the case and Mom's Needles page draw the same thing)
  const WHERE = { stick: "whack the big trees", pebble: "they glint around the yard", needles: "craft them: 2 sticks + a shiny pebble (C in the satchel)", oldBone: "Biscuit's stash, by his dog house", steelYarn: "the treasure map's bundle", emberthread: "the old chest's treasure", feather: "where the birds land", gold: "buried treasure" };
  const MAT_NAME = (k, n) => { const nm = INV.ITEMS[k]?.name ?? TL.YARNS[k]?.name ?? k; return n > 1 && !/s$/.test(nm) && !["gold", "steelYarn", "emberthread"].includes(k) ? nm+ "s" : nm; };
  function needlesHTML(game, { sel = false, i = 0 } = {}) {
    const T = game?.tailor; if (!T) return "";
    const N = TL.NEEDLES, cur = T.needleTier(), nx = T.nextNeedles();
    const opens = (tier) => Object.entries(TL.BLUEPRINTS).filter(([id, b]) => b.needles === tier && (T.shown?.(id) ?? true)).map(([, b]) => b.name);
    const ladder = N.map((n) => { const st = n.tier < cur.tier ? "had" : n.tier === cur.tier ? "now" : n.tier === cur.tier + 1 ? "next" : "later";
      return `<span class="ns-step ${st}" title="${esc(n.name)}${st === "now" ? " (hers now)" : ""}"><img src="${needleIcon(n.key)}" alt=""><small>${esc(n.name.split(" ")[0])}</small></span>`; }).join('<i class="ns-arrow" aria-hidden="true">›</i>');
    const speed = (n) => (n.speed > 1 ? `knits ${Math.round((n.speed - 1) * 100)}% faster` : "her usual pace");
    const now = `<div class="ns-now"><img src="${needleIcon(cur.key)}" alt=""><div><b>${esc(cur.name)}</b><span>${speed(cur)}</span><small>${esc(cur.text ?? "")}</small></div></div>`;
    if (!nx) return `<div class="ns">${`<div class="ns-ladder">${ladder}</div>`}${now}<p class="ns-done">✨ The finest needles there are. Mom knits like the wind.</p><button type="button" class="ns-up done${sel ? " sel" : ""}" data-i="${i}" data-a="upgrade" disabled>All upgraded!</button></div>`;
    const op = opens(nx.tier), have = (k) => T.matHave(k);
    const opts = nx.options.map((o, j) => `<div class="ns-cost${o.ok ? " ok" : ""}">${j ? '<em>or</em>' : ""}${Object.entries(o.needs).map(([k, c]) => `<span class="ns-mat${have(k) >= c ? " have" : ""}" title="${esc(MAT_NAME(k, c))}: ${have(k)} of ${c}${have(k) < c && WHERE[k] ? " · " + WHERE[k] : ""}"><img src="${INV.iconURL(k)}" alt="">${c > 1 ? c + "× " : ""}${esc(MAT_NAME(k, c))} <b>${Math.min(have(k), c)}/${c}</b></span>`).join("")}</div>`).join("");
    const miss = nx.ok ? "" : nx.options[0].missing.map(([k]) => WHERE[k] ? `${MAT_NAME(k, 2)}: ${WHERE[k]}` : "").filter(Boolean).join(" · ");
    return `<div class="ns"><div class="ns-ladder">${ladder}</div>${now}
      <div class="ns-next"><div class="ns-nh"><img src="${needleIcon(nx.key)}" alt=""><div><b>Next: ${esc(nx.name)}</b><span>${speed(nx)}${op.length ? " · opens " + esc(op.join(", ")) : ""}</span><small>${esc(nx.text ?? "")}</small></div></div>
      <div class="ns-costs">${opts}</div>${miss ? `<small class="ns-where">Find: ${esc(miss)}</small>` : ""}</div>
      <button type="button" class="ns-up${nx.ok ? " ok" : ""}${sel ? " sel" : ""}" data-i="${i}" data-a="upgrade" ${nx.ok ? "" : 'aria-disabled="true"'}>🪡 Upgrade to ${esc(nx.name.toLowerCase())}</button></div>`;
  }

  function install(game) {
    const { pc, overlay, vil, world } = game, inv = game.inv, T = game.tailor, S = V.Storage;
    if (!inv || !T || !overlay || !root.document) return null;
    const sfx = (n) => game.audio?.sfx?.(n, { x: pc.x, y: pc.y });
    const K = { isOpen: false, which: null, needleIcon, needlesHTML: (o) => needlesHTML(game, o) };
    const isYarn = (k) => Boolean(TL.YARNS[k]);

    // ---- Biscuit's stash: with fine needles (and not yet bone ones) an old bone lies by his dog house whenever Pip has none
    let boneT = 5;
    const boneAnywhere = () => T.count("oldBone") > 0 || world.all().some((o) => o.kind === "oldBone") || Object.values(game.storage?.data ?? {}).some((a) => a.some((s) => s?.kind === "oldBone"));
    const _tick = T.tick;
    T.tick = (dt) => {
      _tick(dt);
      if ((boneT -= dt) > 0) return; boneT = 6;
      const D = vil.L?.dogHouse;
      if (D && T.st.needles === 2 && !boneAnywhere()) { const o = world.add({ kind: "oldBone", x: D.x + 26, y: D.front + 6 }); o.title = "Biscuit's old bone"; }
    };

    // ---- one window, two faces: the basket (two grids) and the needle case
    const panel = document.createElement("div"); panel.className = "st-panel ks-panel"; panel.hidden = true; panel.setAttribute("role", "dialog");
    overlay.appendChild(panel);
    let cur = { z: "b", i: 0 }, sig = "", hover = null, line = "", lineT = 0;
    const say = (t) => { line = t; lineT = 3; };
    const basketKinds = () => Object.keys(T.bk.yarn).filter((k) => T.bk.yarn[k] > 0);
    const BCELLS = () => Math.max(12, Math.ceil(basketKinds().length / 4) * 4);
    function basketView() {
      const kinds = basketKinds(), tot = T.basketTotal(), j = T.job();
      const mood = tot ? Math.min(5, 1 + Math.floor(tot / 2) + Math.max(0, kinds.length - 1)) : 0;
      const cells = Array.from({ length: BCELLS() }, (_, i) => { const k = kinds[i]; return S.cellHTML(k ? { kind: k, n: T.bk.yarn[k] } : null, `data-z="b" data-j="${i}" ${k ? `data-k="${k}"` : ""} role="option"`, { sel: cur.z === "b" && cur.i === i }); }).join("");
      const sat = inv.slots.map((q, i) => S.cellHTML(q, `data-z="s" data-j="${i}" role="option"`, { sel: cur.z === "s" && cur.i === i, hot: i < (INV.HOT ?? 6) ? i : -1, dim: q && !isYarn(q.kind) })).join("");
      const f = hover ?? cur, q = f.z === "b" ? (kinds[f.i] ? { kind: kinds[f.i], n: T.bk.yarn[kinds[f.i]] } : null) : inv.slots[f.i];
      const info = lineT > 0 ? `<i>${esc(line)}</i>` : q ? `${S.infoHTML(q, f.z === "b" ? "c" : "s")}<br><small>${f.z === "b" ? "Click takes one back · shift-click takes them all" : isYarn(q.kind) ? "Click puts one in · shift-click the whole stack" : "Only yarn goes in Mom's basket."}</small>` : `<small>${f.z === "b" ? "Room in the basket for any yarn." : "An empty satchel space."}</small>`;
      return `<div class="st-head"><span class="st-ico" aria-hidden="true">🧺</span><b>Mom's yarn basket</b><small>Everything she knits draws from here first · her surprises use only this yarn</small><button type="button" class="st-x" data-a="close" aria-label="Close">✕</button></div>
        <div class="st-body ks-body">
          <section class="st-side st-box ks-basket" data-zone="b" data-drop="kbasket"><div class="st-h"><span>In the basket</span><span>${tot} ball${tot === 1 ? "" : "s"}</span></div><div class="st-grid" style="--cols:4">${cells}</div>
            <div class="ks-mood" title="How much she's itching to knit something of her own">Itching to knit: ${"●".repeat(mood)}${"○".repeat(5 - mood)}</div>
            <div class="ks-job">${j ? `🧶 On her needles: ${esc(j.sid ? "something special…" : TL.BLUEPRINTS[j.bp]?.name ?? j.makes)} · ${Math.round(j.progress * 100)}%` : T.ready().length ? `🎁 ${T.ready().length} finished, waiting here <button type="button" class="ks-pick" data-a="pickup">Pick up</button>` : "Her needles are free."}</div></section>
          <section class="st-side st-bag" data-zone="s"><div class="st-h"><span>Pip's satchel</span><span>yarn: ${inv.slots.reduce((n, s) => n + (s && isYarn(s.kind) ? s.n : 0), 0)}</span></div><div class="st-grid" style="--cols:4">${sat}</div></section>
        </div>
        <div class="st-info" aria-live="polite">${info}</div>
        <div class="st-acts"><button type="button" data-a="giveAll">⬅ Put in all my yarn</button><button type="button" data-a="needles">🪡 Needle case</button><button type="button" data-a="close">Done</button></div>
        <p class="st-hint">Click moves one · shift-click or right-click moves them all · drag works too · Tab swaps sides · Esc closes</p>`;
    }
    function needlesView() {
      return `<div class="st-head"><span class="st-ico" aria-hidden="true"><img class="ks-hic" src="${needleIcon(T.needleTier().key)}" alt=""></span><b>Mom's needle case</b><small>Better needles: harder patterns, quicker knitting</small><button type="button" class="st-x" data-a="close" aria-label="Close">✕</button></div>
        ${needlesHTML(game, { sel: true, i: 0 })}
        <div class="st-info" aria-live="polite">${lineT > 0 ? `<i>${esc(line)}</i>` : ""}</div>
        <div class="st-acts"><button type="button" data-a="basket">🧺 Yarn basket</button><button type="button" data-a="close">Done</button></div>
        <p class="st-hint">Enter upgrades · Esc closes</p>`;
    }
    function render(force) {
      if (!K.isOpen) return;
      const s = JSON.stringify([K.which, T.bk.yarn, inv.slots.map((q) => q && [q.kind, q.n]), T.st.needles, cur, hover, lineT > 0 ? line : "", T.job()?.bp, Math.round((T.job()?.progress ?? 0) * 100), T.ready().length]);
      if (!force && s === sig) return; sig = s;
      panel.innerHTML = K.which === "needles" ? needlesView() : basketView();
    }
    // ---- doing things
    const give = (i, whole) => { const q = inv.slots[i]; if (!q) return; if (!isYarn(q.kind)) { pc.say("Only yarn goes in Mom's basket.", "neutral"); say("Pip: “Only yarn goes in Mom's basket.”"); sfx("tap"); return; } T.give(q.kind, whole ? q.n : 1); };
    const take = (i, whole) => { const k = basketKinds()[i]; if (!k) return; T.take(k, whole ? T.basket(k) : 1); };
    const act = (z, i, whole) => { cur = { z, i }; if (z === "b") take(i, whole); else give(i, whole); render(); };
    const upgrade = () => { const ok = T.upgradeNeedles(); if (!ok) { const b = panel.querySelector(".ns-up"); b?.classList.remove("nope"); void b?.offsetWidth; b?.classList.add("nope"); } render(true); };
    panel.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "close") K.close(); else if (a === "needles") K.openNeedles(); else if (a === "basket") K.openBasket(); else if (a === "upgrade") upgrade();
      else if (a === "pickup") { T.pickUp(0); render(true); }
      else if (a === "giveAll") { let n = 0; for (const k of Object.keys(TL.YARNS)) { const c = T.count(k); if (c) n += T.give(k, c); } if (!n) { pc.say("I don't have any yarn.", "neutral"); sfx("tap"); } render(); }
    });
    // the mouse: click / shift-click / right-click / drag (onto the other side)
    const ghost = document.createElement("div"); ghost.className = "st-ghost"; ghost.hidden = true; overlay.appendChild(ghost);
    let drag = null;
    const endDrag = () => { drag = null; ghost.hidden = true; panel.classList.remove("dragging"); for (const el of panel.querySelectorAll(".over")) el.classList.remove("over"); };
    // (also when the focus is on something in this box: the box is closing and hiding it would drop the focus out of the game)
    const focusHome = () => { const h = overlay.closest("[tabindex]"), a = document.activeElement; if (h && (!h.contains(a) || panel.contains(a))) h.focus({ preventScroll: true }); };
    panel.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); focusHome(); game.unlock?.();
      const el = e.target.closest(".st-slot"); if (!el) { if (!e.target.closest("button")) e.preventDefault(); return; }
      e.preventDefault();
      const z = el.dataset.z, i = +el.dataset.j;
      if (e.button === 2) { act(z, i, true); return; }
      if (e.button === 0) drag = { z, i, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, shift: e.shiftKey };
    });
    panel.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("pointermove", (e) => {
      if (!K.isOpen || K.which !== "basket") return;
      if (!drag) { const c = e.target?.closest?.(".ks-panel .st-slot"), h = c ? { z: c.dataset.z, i: +c.dataset.j } : null; if (JSON.stringify(h) !== JSON.stringify(hover)) { hover = h; render(); } return; }
      if (e.pointerId !== drag.id) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      const q = drag.z === "b" ? (basketKinds()[drag.i] ? { kind: basketKinds()[drag.i], n: T.basket(basketKinds()[drag.i]) } : null) : inv.slots[drag.i];
      if (!q) { endDrag(); return; }
      if (!drag.on) { drag.on = true; ghost.innerHTML = `<img src="${S.iconOf(q)}" alt="">${q.n > 1 ? `<span>${q.n}</span>` : ""}`; ghost.hidden = false; panel.classList.add("dragging"); }
      const r = overlay.getBoundingClientRect(); ghost.style.transform = `translate3d(${Math.round(e.clientX - r.left)}px,${Math.round(e.clientY - r.top)}px,0)`;
      const z = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".ks-panel [data-zone]"); for (const el of panel.querySelectorAll(".over")) if (el !== z) el.classList.remove("over"); if (z && z.dataset.zone !== drag.z) z.classList.add("over");
    });
    addEventListener("pointerup", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; endDrag();
      if (!d.on) { act(d.z, d.i, d.shift || e.shiftKey); return; }
      const el = document.elementFromPoint(e.clientX, e.clientY), z = el?.closest?.(".ks-panel [data-zone]")?.dataset.zone;
      if (z && z !== d.z) act(d.z, d.i, true);
      else if (z === "s" && d.z === "s") { const t = el.closest(".st-slot"); if (t) { inv.move?.(d.i, +t.dataset.j); render(); } }
    });
    addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.id) endDrag(); });
    // (dragging from the hotbar at the bottom onto the basket)
    const _drop = inv.onDrop;
    inv.onDrop = (zone, i) => { if (zone === "kbasket" && K.isOpen) { give(i, true); return true; } return _drop?.(zone, i) ?? false; };

    // ---- keys and the gamepad
    const len = (z) => (z === "b" ? BCELLS() : inv.slots.length);
    function step(dx, dy) {
      if (K.which !== "basket") return;
      const z = cur.z, n = len(z); let i = cur.i, col = i % 4, row = Math.floor(i / 4);
      if (dx) { col += dx; if (col < 0 || col > 3) { const oz = z === "b" ? "s" : "b", on = len(oz); cur = { z: oz, i: Math.min(on - 1, Math.min(Math.ceil(on / 4) - 1, row) * 4 + (dx > 0 ? 0 : 3)) }; hover = null; render(); return; } i = row * 4 + col; }
      if (dy) { i += dy * 4; if (i < 0) i += Math.ceil(n / 4) * 4; if (i >= n) i = col; while (i >= n) i -= 4; }
      cur = { z, i: Math.max(0, Math.min(n - 1, i)) }; hover = null; render();
    }
    K.onKey = (e) => {
      if (!K.isOpen) return false;
      if (e.code === "KeyT" || e.code === "KeyM") return false;
      e.preventDefault(); if (e.type !== "keydown") return true;
      const c = e.code;
      if (c === "Escape" || c === "KeyI" || (c === "KeyE" && !e.repeat)) K.close();
      else if (K.which === "needles") { if ((c === "Enter" || c === "Space" || c === "KeyU") && !e.repeat) upgrade(); else if (c === "KeyB") K.openBasket(); }
      else if (c === "ArrowRight" || c === "KeyD") step(1, 0);
      else if (c === "ArrowLeft" || c === "KeyA") step(-1, 0);
      else if (c === "ArrowDown" || c === "KeyS") step(0, 1);
      else if (c === "ArrowUp" || c === "KeyW") step(0, -1);
      else if (c === "Tab") { const oz = cur.z === "b" ? "s" : "b"; cur = { z: oz, i: Math.min(cur.i, len(oz) - 1) }; render(); }
      else if ((c === "Enter" || c === "NumpadEnter" || c === "Space") && !e.repeat) act(cur.z, cur.i, e.shiftKey);
      else if (c === "KeyX" && !e.repeat) act(cur.z, cur.i, true);
      else if (c === "KeyN") K.openNeedles();
      return true;
    };
    const padDown = {}; let padDir = null, padRep = 0, raf = 0, last = 0, poll = 0;
    function loop(t) {
      if (!K.isOpen) { raf = 0; return; }
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t;
      if (lineT > 0) lineT -= dt;
      if ((poll -= dt) <= 0) { poll = 0.25; render(); }   // (yarn pocketed, Mom's progress, a line fading: only redrawn when it changed)
      const gp = [...(root.navigator?.getGamepads?.() ?? [])].find(Boolean); if (!gp) return;
      const b = (i) => Boolean(gp.buttons[i]?.pressed), ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
      const dir = b(12) || ay < -0.5 ? "u" : b(13) || ay > 0.5 ? "d" : b(14) || ax < -0.5 ? "l" : b(15) || ax > 0.5 ? "r" : "";
      const go = (d) => (d === "u" ? step(0, -1) : d === "d" ? step(0, 1) : d === "l" ? step(-1, 0) : step(1, 0));
      if (padDir === null) { padDir = dir; padRep = Infinity; }
      else if (dir !== padDir) { padDir = dir; if (dir) { go(dir); padRep = 0.32; } }
      else if (dir && (padRep -= dt) <= 0) { go(dir); padRep = 0.13; }
      for (const i of [0, 1, 2, 4, 5]) {
        const p = b(i);
        if (p && padDown[i] === false) padDown[i] = true;
        else if (!p && padDown[i] === true) { padDown[i] = false; game.input?.clear?.(); if (i === 1) K.close(); else if (K.which === "needles") { if (i === 0) upgrade(); else if (i === 4 || i === 5) K.openBasket(); } else if (i === 0) act(cur.z, cur.i, false); else if (i === 2) act(cur.z, cur.i, true); else K.openNeedles(); }
        else if (!p) padDown[i] = false;
      }
    }
    function open(which) {
      if (inv.isOpen) inv.close(); if (T.isOpen) T.close(); if (game.storage?.isOpen) game.storage.close(); if (game.mannequin?.isOpen) game.mannequin.close();
      const was = K.isOpen;
      K.isOpen = true; K.which = which; panel.hidden = false; panel.dataset.face = which; panel.setAttribute("aria-label", which === "needles" ? "Mom's needle case" : "Mom's yarn basket");
      cur = { z: basketKinds().length ? "b" : "s", i: basketKinds().length ? 0 : Math.max(0, inv.slots.findIndex((q) => q && isYarn(q.kind))) }; hover = null; lineT = 0; render(true);
      if (!was) { sfx("pop"); for (const k of Object.keys(padDown)) padDown[k] = null; padDir = null; last = 0; if (!raf) raf = requestAnimationFrame(loop); }
      return true;
    }
    K.openBasket = () => open("basket");
    K.openNeedles = () => open("needles");
    K.openMom = (tab = "ask") => { if (K.isOpen) K.close(); T.open(tab === "ask" ? "knit" : tab); return true; };
    K.close = () => { if (!K.isOpen) return; K.isOpen = false; K.which = null; panel.hidden = true; endDrag(); hover = null; focusHome(); };
    K.render = render;
    void pick;
    game.knitStation = K;
    return K;
  }

  const css = `.ks-panel{width:min(97%,640px)}.ks-panel[data-face="needles"]{width:min(96%,470px)}
.ks-body{grid-template-columns:minmax(0,1fr) minmax(0,1fr) !important}
@media (max-width:440px){.ks-body{grid-template-columns:1fr !important}}
.ks-basket{background:radial-gradient(120% 90% at 50% 0%,#e8c992,#c99a5e) !important}.ks-basket .st-slot.empty{background:#dcbb84;border-color:#a87a4a}
.ks-mood{margin-top:5px;font:600 .72rem "Rubik",sans-serif;color:#9a2a52;letter-spacing:.5px}.ks-job{margin-top:3px;font:500 .72rem/1.3 "Rubik",sans-serif;color:#5a3418}
.ks-pick{font:600 .7rem "Pixelify Sans",monospace;background:#6aa05a;color:#fff;border:1px solid #3a6a30;border-radius:5px;padding:1px 6px;cursor:pointer}
.ks-hic{width:18px;image-rendering:pixelated;vertical-align:-3px}
.ns{display:flex;flex-direction:column;gap:7px;color:#3a2418;font:13px/1.3 "Rubik",system-ui,sans-serif}
.ns-ladder{display:flex;align-items:center;justify-content:space-between;gap:2px;padding:5px 4px;background:#ead6b0;border:2px solid #b08458;border-radius:10px}
.ns-step{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:0;flex:1;opacity:.45;filter:grayscale(.7)}.ns-step img{width:clamp(22px,7vw,32px);image-rendering:pixelated}
.ns-step small{font:600 .6rem "Pixelify Sans",monospace;color:#6b4226;white-space:nowrap}
.ns-step.had{opacity:.8;filter:none}.ns-step.now{opacity:1;filter:none;transform:scale(1.12)}.ns-step.now small{color:#b23a62}.ns-step.next{opacity:.85;filter:none}.ns-step.next img{animation:nsbob 1.6s ease-in-out infinite}
.ns-arrow{font-style:normal;color:#a07a52;font-weight:700}
@keyframes nsbob{50%{transform:translateY(-2px) rotate(-6deg)}}
.ns-now,.ns-nh{display:flex;gap:8px;align-items:center}.ns-now img,.ns-nh img{width:40px;image-rendering:pixelated;flex:none;background:#fff8e8;border:2px solid #d9bf94;border-radius:50%;padding:4px}
.ns-now div,.ns-nh div{display:flex;flex-direction:column;min-width:0}.ns-now b,.ns-nh b{font:700 .95rem "Pixelify Sans",monospace;color:#5a2e1c}.ns-now span,.ns-nh span{font:600 .74rem "Rubik",sans-serif;color:#2f6f3a}.ns-now small,.ns-nh small{font-size:.72rem;color:#7a5a40}
.ns-next{padding:7px;border:2px dashed #cfa877;border-radius:10px;background:#fffaf0;display:flex;flex-direction:column;gap:6px}
.ns-costs{display:flex;flex-direction:column;gap:4px}.ns-cost{display:flex;flex-wrap:wrap;gap:4px;align-items:center}.ns-cost em{font:italic .72rem "Rubik",sans-serif;color:#9a6a50;margin-right:2px}
.ns-mat{display:inline-flex;align-items:center;gap:3px;font:600 .72rem/1 "Rubik",sans-serif;padding:3px 6px 3px 3px;border-radius:7px;background:#fde9c4;color:#8a5a10;border:1px dashed #d4b48c}.ns-mat img{width:16px;image-rendering:pixelated}
.ns-mat.have{background:#e6f3df;color:#3c7a45;border-style:solid;border-color:#b7d8ac}.ns-mat b{font-weight:700}
.ns-where{font-size:.7rem;color:#8a6a50}.ns-done{margin:0;font:600 .85rem "Rubik",sans-serif;color:#7a3a9a}
.ns-up{font:700 .9rem "Pixelify Sans",monospace;padding:7px;border-radius:9px;border:2px solid #8a7a6a;background:#d8cdbd;color:#6a5a4a;cursor:pointer}
.ns-up.ok{background:#6aa05a;border-color:#3a6a30;color:#fff;box-shadow:0 3px 0 #3a6a30;animation:nsglow 1.6s ease-in-out infinite}.ns-up.ok:hover{background:#78b066}
.ns-up.sel{outline:3px solid #e0708c;outline-offset:1px}.ns-up.done{opacity:.6;cursor:default}
.ns-up.nope{animation:knitnope .35s}
@keyframes nsglow{50%{box-shadow:0 3px 0 #3a6a30,0 0 10px #b7e8a8}}
.knit-panel .ns{padding:2px 0}.knit-panel .ns-ladder{background:#f3e4c6}
@media (max-height:470px){.ns{gap:5px}.ns-now img,.ns-nh img{width:32px}.ns-up{padding:5px}}
@media (prefers-reduced-motion:reduce){.ns-step.next img,.ns-up.ok{animation:none}}`;
  if (root.document && !document.getElementById("ks-css")) { const s = document.createElement("style"); s.id = "ks-css"; s.textContent = css; document.head.appendChild(s); }
  V.KnitStation = { install, needlesHTML, needleIcon, NCOL };
})(typeof window !== "undefined" ? window : globalThis);
