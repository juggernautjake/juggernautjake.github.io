// Storage containers: Pip's chest at the foot of his bed (50 spaces), and later the linen chest upstairs and others.
// One big two-panel window (the container's grid on the left, Pip's satchel with the hotbar on the right), the same DOM
// over the stage in both styles. Owner: "We will be able to go up to our room upstairs and store things in our chest. The
// chest should have about 50 slots." (tools/house-interior.md §8)
//   Village.Storage.install(game) → game.storage {
//     open(id = "pipChest") · close() · toggle(id) · isOpen · openId · onKey(e)
//     get(id) → { id, name, size, slots } (slots: the live array of { kind, n, sp? } | null)
//     put(id, kind, n) → moved (from the satchel) · take(id, kind, n) → moved (into the satchel) · count(id, kind)
//     sort(id) · storeJunk(id) → moved · CONTAINERS }
//   Containers are data (CONTAINERS below): { name, slots, cols, quest (quest things allowed?), room, note }.
//   Saved in localStorage "pip-village-storage" ({ v: 1, c: { pipChest: [...] } }). Stacking follows the satchel's item
//   table (Village.Inventory.ITEMS[kind].stack); a feather stack keeps which bird each feather came from (s.sp).
//   Clothes in a chest stay Pip's (wardrobe.owned): the satchel's start-up tidy leaves them in the chest.
//   Mouse: click moves one to the other side, shift-click (or right-click) the whole stack, drag places it (onto a space:
//   stacks or swaps; onto the other panel: anywhere it fits). Keys: arrows / WASD move, Tab swaps sides, Enter moves one,
//   Shift+Enter or X the stack, Q sorts, R stores all junk, Esc / E / I close. Gamepad: d-pad/stick, A one, X stack,
//   Y junk, LB/RB sides, B closes.
//   The interior (tools/house-interior.md): E on the chest → game.storage.open("pipChest"). Until the room exists the
//   satchel's header has a "Pip's chest" button.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-storage";
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CONTAINERS = {
    pipChest: { name: "Pip's chest", slots: 50, cols: 10, quest: true, room: "pipRoom", icon: "🧰", note: "At the foot of his bed · his own, so anything can go in" },
    linenChest: { name: "The linen chest", slots: 24, cols: 8, quest: false, room: "upstairs", icon: "🧺", note: "Spare quilts and odds and ends" },
  };
  const INV = () => V.Inventory;
  const ITEMS = () => INV()?.ITEMS ?? {};
  const baseOf = (k) => String(k).split("~")[0];
  const defOf = (k) => { INV()?.ensure?.(k); return ITEMS()[k] ?? null; };
  const stackOf = (k) => Math.max(1, defOf(k)?.stack ?? 1);
  const isQuest = (k) => Boolean(defOf(k)?.quest);
  const isWeapon = (k) => Boolean(defOf(k)?.weapon) || V.ItemStats?.of?.(k)?.slot === "weapon";
  const isTool = (k) => ["shovel", "tmap"].includes(baseOf(k)) || Boolean(defOf(k)?.tool);
  const isWear = (k) => Boolean(defOf(k)?.wear) || Boolean(V.Wardrobe?.ITEMS?.[k]?.slot);
  const isJunk = (k) => !isQuest(k) && !isWeapon(k) && !isTool(k) && !isWear(k);

  // ---- the save, read early (the satchel's start-up tidy must leave clothes in a chest where they are)
  function loadAll() {
    const raw = store.get(KEY, {}) ?? {}, c = raw.c ?? {}, out = {};
    for (const [id, def] of Object.entries(CONTAINERS)) {
      // (never saved yet: a container set up in the map editor starts with its contents, def.fill: shared/village-building-run.js)
      const a = Array.isArray(c[id]) ? c[id].map((s) => (s && typeof s.kind === "string" && s.n > 0 ? { kind: s.kind, n: s.n | 0, ...(Array.isArray(s.sp) ? { sp: s.sp.slice(-s.n) } : {}) } : null)) : (def.fill ?? []).map((s) => ({ kind: s.kind, n: s.n }));
      // (fewer spaces than saved things: the extra ones move up into free spaces; nothing is ever lost)
      const extra = a.slice(def.slots).filter(Boolean); a.length = Math.min(a.length, def.slots);
      while (a.length < def.slots) a.push(null);
      for (const s of extra) { const i = a.indexOf(null); if (i >= 0) a[i] = s; else a.push(s); }
      out[id] = a;
    }
    return out;
  }
  const keptKinds = (all) => Object.values(all).flatMap((a) => a.filter(Boolean).map((s) => s.kind));
  if (V.Inventory?.create && !V.Inventory.create.__st) {
    const _create = V.Inventory.create;
    V.Inventory.create = Object.assign((opts) => {
      const inv = _create(opts), _settle = inv.settleClothes;
      if (_settle) inv.settleClothes = (...a) => {
        const wr = opts.game?.wardrobe, on = [...new Set(keptKinds(opts.game?.storage?.data ?? loadAll()).map((k) => wr?.canon?.(k) ?? k))].filter((k) => wr?.owned?.has(k));
        for (const k of on) wr.owned.delete(k);
        try { return _settle(...a); } finally { for (const k of on) wr.owned.add(k); }
      };
      return inv;
    }, { __st: true });
  }

  // ---- slot helpers (shared with knit-station.js: the basket panel's satchel side)
  const iconOf = (s) => { const k = INV()?.slotKey?.(s) ?? s.kind; return INV()?.iconURL?.(k) || (String(k).includes("~") ? INV()?.iconURL?.(baseOf(k)) : "") || ""; };
  const nameOf = (s) => (s ? INV()?.slotName?.(s) ?? defOf(s.kind)?.name ?? s.kind : "Empty");
  const RAR = { common: "#b8b2a6", uncommon: "#6cc07a", rare: "#5aa0e8", epic: "#a57ae0", legendary: "#f0a030", mythic: "#ff6ad5" };
  function cellHTML(s, attrs, { sel = false, hot = -1, dim = false, extra = "" } = {}) {
    const nm = s ? nameOf(s) + (s.n > 1 ? " ×" + s.n : "") : "Empty", r = s ? V.ItemStats?.of?.(s.kind)?.rarity : null;
    return `<button type="button" class="st-slot${s ? "" : " empty"}${sel ? " sel" : ""}${hot >= 0 ? " hot" : ""}${dim ? " dim" : ""}${extra}" ${attrs} ${r && r !== "common" ? `style="--rc:${RAR[r] ?? "#b8b2a6"}" ` : ""}title="${esc(nm)}" aria-label="${esc((hot >= 0 ? hot + 1 + ": " : "") + nm)}">${hot >= 0 ? `<i>${hot + 1}</i>` : ""}${s ? `<img src="${iconOf(s)}" alt="">${s.n > 1 ? `<span>${s.n}</span>` : ""}` : ""}</button>`;
  }
  // what the info line says about a thing (name, rarity, value, what it's for)
  function infoHTML(s, where) {
    if (!s) return `<small>${where === "c" ? "An empty space in the chest." : "An empty satchel space."}</small>`;
    const d = defOf(s.kind) ?? {}, st = V.ItemStats?.of?.(s.kind) ?? {}, r = st.rarity ?? "common";
    const tags = [isQuest(s.kind) ? "Quest" : isWeapon(s.kind) ? "Weapon" : isTool(s.kind) ? "Tool" : isWear(s.kind) ? "Clothes" : d.food ? "Food" : null, r[0].toUpperCase() + r.slice(1), st.value ? st.value + " gold" : null, "stacks to " + stackOf(s.kind)].filter(Boolean);
    return `<b>${esc(nameOf(s))}</b>${s.n > 1 ? ` ×${s.n}` : ""} <small class="st-tags" style="--rc:${RAR[r] ?? "#b8b2a6"}">${tags.join(" · ")}</small>${d.hint ? `<br><small>${esc(d.hint)}</small>` : ""}`;
  }

  // ---- moving things between two arrays of slots (feathers keep their birds: s.sp)
  const spOf = (s) => { if (!s.sp) return null; const a = s.sp.slice(-s.n); while (a.length < s.n) a.unshift(null); return a; };
  function split(s, k) {   // k off the top of s → a new slot; s keeps the rest (the caller clears an emptied s)
    const sp = spOf(s), out = { kind: s.kind, n: k };
    if (sp) { out.sp = sp.slice(sp.length - k); s.sp = sp.slice(0, sp.length - k); }
    s.n -= k; return out;
  }
  function merge(into, from) { const sp = spOf(into), fp = spOf(from); if (sp || fp) into.sp = [...(sp ?? Array(into.n).fill(null)), ...(fp ?? Array(from.n).fill(null))]; into.n += from.n; }
  // put a slot's things into an array: onto stacks of the same kind first, then empty spaces. Returns what didn't fit.
  function pour(arr, s, size = arr.length) {
    const cap = stackOf(s.kind);
    for (let i = 0; i < size && s.n > 0; i++) { const t = arr[i]; if (t && t.kind === s.kind && t.n < cap) merge(t, split(s, Math.min(s.n, cap - t.n))); }
    for (let i = 0; i < size && s.n > 0; i++) if (!arr[i]) arr[i] = split(s, Math.min(s.n, cap));
    return s.n > 0 ? s : null;
  }
  // a sorting order: quest things, weapons, tools, clothes, food, yarn, materials, the rest; then by name
  const rank = (k) => (isQuest(k) ? 0 : isWeapon(k) ? 1 : isTool(k) ? 2 : isWear(k) ? 3 : defOf(k)?.food ? 4 : V.YarnBall?.is?.(k) ? 5 : ["stick", "feather", "pebble", "bone", "arrow", "page"].includes(baseOf(k)) ? 6 : k === "gold" ? 8 : 7);

  function install(game) {
    const { pc, overlay } = game, inv = game.inv, vil = game.vil;
    if (!inv || !overlay || !root.document) return null;
    const data = loadAll();
    const sfx = (n) => game.audio?.sfx?.(n, { x: pc.x, y: pc.y });
    const save = () => store.set(KEY, { v: 1, c: data });
    const saveInv = () => { store.set("pip-village-pockets", inv.slots); inv.render?.(); };
    const say = (t, m = "neutral") => { line = t; lineT = 3.2; pc.say?.(t, m); };
    let line = "", lineT = 0;
    const S = { CONTAINERS, data, isOpen: false, openId: null, isJunk };
    S.get = (id = "pipChest") => (CONTAINERS[id] ? { id, name: CONTAINERS[id].name, size: CONTAINERS[id].slots, slots: data[id] } : null);
    S.count = (id, kind) => (data[id] ?? []).reduce((n, s) => n + (s && s.kind === kind ? s.n : 0), 0);
    // (a piece of clothing in a chest is still his: throwing away a duplicate mustn't un-own it)
    const wr = game.wardrobe;
    if (wr?.disown) { const _d = wr.disown; wr.disown = (kind) => (keptKinds(data).some((k) => (wr.canon?.(k) ?? k) === (wr.canon?.(kind) ?? kind)) ? false : _d(kind)); }

    // the two sides: "c" the open container, "s" the satchel
    const arr = (z) => (z === "s" ? inv.slots : data[S.openId]);
    const allowed = (z, kind) => z !== "c" || ((!isQuest(kind) || CONTAINERS[S.openId]?.quest) && (!CONTAINERS[S.openId]?.filter || S.fits?.(S.openId, kind) !== false));   // (a building container's filter: shared/village-contents.js sets S.fits)
    const refuse = (kind) => say(isQuest(kind) ? pick(["That stays with me.", "Too important to leave here!"]) : "That doesn't go in there.");
    // (a weapon leaving the satchel: if it was the last one, out of his hand and off his back first)
    const leaving = (z, kind, k) => { if (z === "s") for (let j = 0; j < k; j++) game.arms?.release?.(kind); };
    const changed = () => { save(); saveInv(); render(); };
    // move k of the stack in side z, space i: to space "to" on side tz (stack, or swap whole stacks), or anywhere on tz
    S.move = (z, i, tz, k = Infinity, to = -1) => {
      const A = arr(z), B = arr(tz), s = A?.[i]; if (!s || !B) return 0;
      if (!allowed(tz, s.kind)) { refuse(s.kind); return 0; }
      k = Math.max(1, Math.min(k, s.n));
      if (to >= 0) {
        if (z === tz && to === i) return 0;
        const t = B[to];
        if (t && (t.kind !== s.kind || t.n >= stackOf(t.kind))) {
          if (k < s.n) return S.move(z, i, tz, k, -1);   // (part of a stack onto something else: anywhere it fits)
          if (!allowed(z, t.kind)) { refuse(t.kind); return 0; }
          if (z !== tz) { leaving(z, s.kind, s.n); leaving(tz, t.kind, t.n); }
          A[i] = t; B[to] = s; sfx("pat"); changed(); return s.n;
        }
        if (z !== tz) leaving(z, s.kind, k);
        const part = split(s, k); if (!s.n) A[i] = null;
        if (t) { const room = stackOf(t.kind) - t.n, m = Math.min(room, part.n); merge(t, split(part, m)); if (part.n) pour(A, part); }
        else B[to] = part;
        sfx("pat"); changed(); return k;
      }
      // anywhere: what fits (on stacks first), the rest stays
      const fits = Math.min(k, room(tz, s.kind)); if (!fits) { say(tz === "s" ? pick(["My satchel's full!", "No room in my satchel!"]) : "The chest's full!", "sad"); return 0; }
      if (z !== tz) leaving(z, s.kind, fits);
      const part = split(s, fits); if (!s.n) A[i] = null;
      pour(B, part); sfx("pop"); changed(); return fits;
    };
    function room(z, kind) { const cap = stackOf(kind); return arr(z).reduce((n, t) => n + (!t ? cap : t.kind === kind ? Math.max(0, cap - t.n) : 0), 0); }
    // by kind (the interior or voice): put n of a kind from the satchel into a container, or take them out
    S.put = (id, kind, n = 1) => { const was = S.openId; S.openId = id; let moved = 0; for (let i = 0; i < inv.slots.length && moved < n; i++) if (inv.slots[i]?.kind === kind) moved += S.move("s", i, "c", n - moved); S.openId = was ?? (S.isOpen ? id : null); return moved; };
    S.take = (id, kind, n = 1) => { const was = S.openId; S.openId = id; let moved = 0; const A = data[id] ?? []; for (let i = 0; i < A.length && moved < n; i++) if (A[i]?.kind === kind) moved += S.move("c", i, "s", n - moved); S.openId = was ?? (S.isOpen ? id : null); return moved; };
    // sort: every kind into as few stacks as it takes, in a sensible order (quest, weapons, tools, clothes, food, yarn, …)
    S.sort = (id = S.openId ?? "pipChest") => {
      const A = data[id]; if (!A) return false;
      const all = A.filter(Boolean), out = [];
      all.sort((a, b) => rank(a.kind) - rank(b.kind) || nameOf(a).localeCompare(nameOf(b)) || a.kind.localeCompare(b.kind));
      for (const s of all) { const left = pour(out, s, Math.max(out.length + 1, A.length)); if (left) out.push(left); }
      for (let i = 0; i < A.length; i++) A[i] = out[i] ?? null;
      for (let i = A.length; i < out.length; i++) A.push(out[i]);
      sfx("pat"); say(pick(["All tidy!", "Neat as a pin!", "Mom would be proud."]), "happy"); if (S.openId === id) changed(); else save();
      return true;
    };
    // everything that isn't a weapon, a tool, clothes or a quest thing goes in the chest; the hotbar (slots 1–6) is left
    // alone: what he keeps at hand (a snack, a pebble) stays at hand
    S.storeJunk = (id = S.openId ?? "pipChest") => {
      const was = S.openId; S.openId = id; let moved = 0, left = 0;
      for (let i = 6; i < inv.slots.length; i++) { const s = inv.slots[i]; if (!s || !isJunk(s.kind)) continue; const n = s.n, m = S.move("s", i, "c", n); moved += m; left += n - m; }
      S.openId = was ?? (S.isOpen ? id : null);
      if (!moved) say(left ? "The chest's full!" : "No junk to put away!", left ? "sad" : "neutral");
      else say(left ? "Most of it fits…" : pick(["Stashed!", "Into the chest!", "Pockets lighter already."]), "happy");
      return moved;
    };

    // ---- the window
    const panel = document.createElement("div"); panel.className = "st-panel"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Storage");
    panel.innerHTML = `<div class="st-head"><span class="st-ico" aria-hidden="true"></span><b class="st-title"></b><small class="st-sub"></small><button type="button" class="st-x" data-a="close" aria-label="Close">✕</button></div>
      <div class="st-body">
        <section class="st-side st-box" data-zone="c" data-drop="chest"><div class="st-h"><span class="st-cname"></span><span class="st-count"></span></div><div class="st-grid st-cgrid" role="listbox"></div></section>
        <section class="st-side st-bag" data-zone="s"><div class="st-h"><span>Pip's satchel</span><span class="st-scount"></span></div><div class="st-grid st-sgrid" role="listbox" aria-label="Pip's satchel (1–6: the hotbar)"></div></section>
      </div>
      <div class="st-info" aria-live="polite"></div>
      <div class="st-acts"><button type="button" data-a="sort">⇅ Sort <kbd>Q</kbd></button><button type="button" data-a="junk">📦 Store all junk <kbd>R</kbd></button><button type="button" data-a="close">Done</button></div>
      <p class="st-hint">Click moves one · Shift-click or right-click moves the stack · drag to place it · Tab swaps sides · Esc closes</p>`;
    overlay.appendChild(panel);
    const $ = (q) => panel.querySelector(q);
    const cgrid = $(".st-cgrid"), sgrid = $(".st-sgrid"), info = $(".st-info");
    let cur = { z: "c", i: 0 }, sig = "", hover = null;
    function render() {
      if (!S.isOpen) return;
      const def = CONTAINERS[S.openId], A = data[S.openId];
      const s = JSON.stringify([S.openId, A, inv.slots.map((q) => q && [q.kind, q.n]), cur, hover]);
      if (s !== sig) {
        sig = s;
        $(".st-ico").textContent = def.icon ?? "🧰"; $(".st-title").textContent = def.name; $(".st-sub").textContent = def.note ?? "";
        $(".st-cname").textContent = def.name; $(".st-count").textContent = `${A.filter(Boolean).length} / ${A.length} spaces`;
        $(".st-scount").textContent = `${inv.slots.filter(Boolean).length} / ${inv.slots.length}`;
        cgrid.style.setProperty("--cols", def.cols);
        cgrid.innerHTML = A.map((q, i) => cellHTML(q, `data-z="c" data-j="${i}" role="option"`, { sel: cur.z === "c" && cur.i === i, dim: q && !allowed("c", q.kind) })).join("");
        sgrid.innerHTML = inv.slots.map((q, i) => cellHTML(q, `data-z="s" data-j="${i}" role="option"`, { sel: cur.z === "s" && cur.i === i, hot: i < (INV()?.HOT ?? 6) ? i : -1, dim: q && !allowed("c", q.kind) })).join("");
        const f = hover ?? cur, q = arr(f.z)?.[f.i];
        info.innerHTML = lineT > 0 ? `<i>Pip: “${esc(line)}”</i>` : infoHTML(q, f.z);
      }
    }
    // ---- the mouse: click / shift-click / right-click / drag
    const ghost = document.createElement("div"); ghost.className = "st-ghost"; ghost.hidden = true; overlay.appendChild(ghost);
    let drag = null;
    const endDrag = () => { drag = null; ghost.hidden = true; panel.classList.remove("dragging"); for (const el of panel.querySelectorAll(".over")) el.classList.remove("over"); };
    // (also when the focus is on something in this box: the box is closing and hiding it would drop the focus out of the game)
    const focusHome = () => { const h = overlay.closest("[tabindex]"), a = document.activeElement; if (h && (!h.contains(a) || panel.contains(a))) h.focus({ preventScroll: true }); };
    const other = (z) => (z === "c" ? "s" : "c");
    function act(z, i, whole) { cur = { z, i }; const s = arr(z)[i]; if (!s) { render(); return; } S.move(z, i, other(z), whole ? s.n : 1); }
    panel.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); focusHome(); game.unlock?.();
      const el = e.target.closest(".st-slot");
      if (!el) { if (!e.target.closest("button")) e.preventDefault(); return; }
      e.preventDefault();
      const z = el.dataset.z, i = +el.dataset.j;
      if (e.button === 2) { act(z, i, true); return; }
      if (e.button !== 0) return;
      drag = { z, i, x: e.clientX, y: e.clientY, on: false, id: e.pointerId, shift: e.shiftKey };
    });
    panel.addEventListener("contextmenu", (e) => e.preventDefault());
    const targetAt = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); return { cell: el?.closest?.(".st-panel .st-slot"), zone: el?.closest?.(".st-panel [data-zone]") }; };
    addEventListener("pointermove", (e) => {
      if (!S.isOpen) return;
      if (!drag) { const c = e.target?.closest?.(".st-panel .st-slot"); const h = c ? { z: c.dataset.z, i: +c.dataset.j } : null; if (JSON.stringify(h) !== JSON.stringify(hover)) { hover = h; render(); } return; }
      if (e.pointerId !== drag.id) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      const s = arr(drag.z)[drag.i]; if (!s) { endDrag(); return; }
      if (!drag.on) { drag.on = true; ghost.innerHTML = `<img src="${iconOf(s)}" alt="">${s.n > 1 ? `<span>${s.n}</span>` : ""}`; ghost.hidden = false; panel.classList.add("dragging"); }
      const r = overlay.getBoundingClientRect(); ghost.style.transform = `translate3d(${Math.round(e.clientX - r.left)}px,${Math.round(e.clientY - r.top)}px,0)`;
      const t = targetAt(e), hl = t.cell ?? t.zone; for (const el of panel.querySelectorAll(".over")) if (el !== hl) el.classList.remove("over"); hl?.classList.add("over");
    });
    addEventListener("pointerup", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; endDrag();
      if (!d.on) { act(d.z, d.i, d.shift || e.shiftKey); return; }
      const t = targetAt(e), s = arr(d.z)[d.i]; if (!s) return;
      if (t.cell) { const tz = t.cell.dataset.z, to = +t.cell.dataset.j; S.move(d.z, d.i, tz, s.n, to); cur = { z: tz, i: to }; render(); }
      else if (t.zone && t.zone.dataset.zone !== d.z) S.move(d.z, d.i, t.zone.dataset.zone, s.n);
    });
    addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.id) endDrag(); });
    panel.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "close") S.close(); else if (a === "sort") S.sort(); else if (a === "junk") S.storeJunk();
    });
    // (dragging from the hotbar at the bottom onto the chest: inventory.js calls inv.onDrop for a [data-drop] zone)
    const _drop = inv.onDrop;
    inv.onDrop = (zone, i) => { if (zone === "chest" && S.isOpen) return S.move("s", i, "c", inv.slots[i]?.n ?? 1) > 0; return _drop?.(zone, i) ?? false; };

    // ---- keys and the gamepad: a cursor over both grids (the stage keeps the focus)
    const cols = (z) => (z === "c" ? CONTAINERS[S.openId].cols : 4);
    function step(dx, dy) {
      const z = cur.z, n = arr(z).length, c = cols(z);
      let i = cur.i, col = i % c, row = Math.floor(i / c);
      if (dx) {
        col += dx;
        if (col < 0 || col >= c || (z === "s" && row * c + col >= n)) {   // off the edge: over to the other side, the same height
          const oz = other(z), oc = cols(oz), on = arr(oz).length, orows = Math.ceil(on / oc), rows = Math.ceil(n / c);
          const orow = Math.min(orows - 1, Math.round(row * (orows - 1) / Math.max(1, rows - 1)));
          cur = { z: oz, i: Math.min(on - 1, orow * oc + (dx > 0 ? 0 : oc - 1)) }; render(); return;
        }
        i = row * c + col;
      }
      if (dy) { i += dy * c; if (i < 0) i += Math.ceil(n / c) * c; if (i >= n) i = col; while (i >= n) i -= c; }
      cur = { z, i: Math.max(0, Math.min(n - 1, i)) }; hover = null; render();
    }
    const swapSide = () => { const oz = other(cur.z); cur = { z: oz, i: Math.min(cur.i, arr(oz).length - 1) }; hover = null; render(); };
    S.onKey = (e) => {
      if (!S.isOpen) return false;
      if (e.code === "KeyT" || e.code === "KeyM") return false;   // (the style switch and mute still work)
      e.preventDefault(); if (e.type !== "keydown") return true;
      const c = e.code;
      if (c === "Escape" || c === "KeyI" || (c === "KeyE" && !e.repeat)) S.close();
      else if (c === "ArrowRight" || c === "KeyD") step(1, 0);
      else if (c === "ArrowLeft" || c === "KeyA") step(-1, 0);
      else if (c === "ArrowDown" || c === "KeyS") step(0, 1);
      else if (c === "ArrowUp" || c === "KeyW") step(0, -1);
      else if (c === "Tab") swapSide();
      else if ((c === "Enter" || c === "NumpadEnter" || c === "Space") && !e.repeat) act(cur.z, cur.i, e.shiftKey);
      else if (c === "KeyX" && !e.repeat) act(cur.z, cur.i, true);
      else if (c === "KeyQ" && !e.repeat) S.sort();
      else if (c === "KeyR" && !e.repeat) S.storeJunk();
      return true;
    };
    const padDown = {}; let padDir = null, padRep = 0, raf = 0, last = 0;
    function loop(t) {
      if (!S.isOpen) { raf = 0; return; }
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t;
      if (lineT > 0 && (lineT -= dt) <= 0) { sig = ""; render(); }
      const gp = [...(root.navigator?.getGamepads?.() ?? [])].find(Boolean); if (!gp) return;
      const b = (i) => Boolean(gp.buttons[i]?.pressed), ax = gp.axes[0] ?? 0, ay = gp.axes[1] ?? 0;
      const dir = b(12) || ay < -0.5 ? "u" : b(13) || ay > 0.5 ? "d" : b(14) || ax < -0.5 ? "l" : b(15) || ax > 0.5 ? "r" : "";
      const go = (d) => (d === "u" ? step(0, -1) : d === "d" ? step(0, 1) : d === "l" ? step(-1, 0) : step(1, 0));
      if (padDir === null) { padDir = dir; padRep = Infinity; }   // (a stick already held when it opened does nothing until let go)
      else if (dir !== padDir) { padDir = dir; if (dir) { go(dir); padRep = 0.32; } }
      else if (dir && (padRep -= dt) <= 0) { go(dir); padRep = 0.13; }
      for (const i of [0, 1, 2, 3, 4, 5]) {
        const p = b(i);
        if (p && padDown[i] === false) padDown[i] = true;
        else if (!p && padDown[i] === true) { padDown[i] = false; game.input?.clear?.(); if (i === 0) act(cur.z, cur.i, false); else if (i === 1) S.close(); else if (i === 2) act(cur.z, cur.i, true); else if (i === 3) S.storeJunk(); else swapSide(); }
        else if (!p) padDown[i] = false;
      }
    }
    S.open = (id = "pipChest") => {
      if (!CONTAINERS[id]) return false;
      if (inv.isOpen) inv.close(); if (game.tailor?.isOpen) game.tailor.close(); if (game.mannequin?.isOpen) game.mannequin.close(); if (game.knitStation?.isOpen) game.knitStation.close();
      S.openId = id; S.isOpen = true; panel.hidden = false; panel.dataset.box = id; sig = ""; cur = { z: "c", i: 0 }; hover = null; line = ""; lineT = 0;
      render(); sfx("pop");
      for (const k of Object.keys(padDown)) padDown[k] = null; padDir = null; last = 0; if (!raf) raf = requestAnimationFrame(loop);
      return true;
    };
    S.close = () => { if (!S.isOpen) return; S.isOpen = false; panel.hidden = true; endDrag(); hover = null; focusHome(); sfx("pat"); };
    S.toggle = (id = "pipChest") => (S.isOpen ? S.close() : S.open(id));
    S.render = render;
    // ---- for now (no walkable room yet): a "Pip's chest" button in the satchel's header (next to the display dummy's)
    const head = overlay.querySelector(".inv-panel .inv-head");
    if (head && !head.querySelector(".st-open")) {
      const b = document.createElement("button"); b.type = "button"; b.className = "st-open"; b.textContent = "🧰 Chest"; b.title = "Open Pip's chest (in his room upstairs)";
      b.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); });
      b.addEventListener("click", (e) => { e.stopPropagation(); S.open("pipChest"); });
      head.insertBefore(b, head.querySelector(".mq-open") ?? head.querySelector(".inv-x"));
    }
    // testing: fill(id, { kind: n, … }) straight into a container
    S.debugFill = (id = "pipChest", o = {}) => { for (const [k, n] of Object.entries(o)) { INV()?.ensure?.(k); pour(data[id], { kind: k, n }); } save(); sig = ""; render(); return data[id].filter(Boolean).length; };
    void vil;
    game.storage = S;
    return S;
  }

  // the look: the display dummy's (parchment in a wooden frame), shared by the knitting station's panels (knit-station.js)
  const css = `.st-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:8;pointer-events:auto;width:min(97%,880px);max-height:calc(100% - 10px);overflow:auto;background:#f5e9cf;color:#3a2418;border:3px solid #6b4226;border-radius:12px;box-shadow:0 0 0 2px #2a1a10,0 6px 0 #0008;padding:8px 12px 8px;font:13px/1.35 "Rubik",system-ui,sans-serif;user-select:none;box-sizing:border-box}
.st-panel *{box-sizing:border-box}.st-panel[hidden]{display:none}
.st-head{display:flex;align-items:baseline;gap:8px;margin-bottom:6px;border-bottom:2px dashed #c9a87a;padding-bottom:5px}.st-head b{font:700 1.08rem "Pixelify Sans",monospace;color:#5a2f18;white-space:nowrap}.st-head small{flex:1;min-width:0;color:#7a5a40;font-size:.76rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.st-ico{font-size:1.05rem}.st-x{background:none;border:0;color:#6b4226;font-size:1rem;cursor:pointer;margin-left:auto}
.st-body{display:grid;grid-template-columns:minmax(0,10fr) minmax(0,4.2fr);gap:12px;align-items:start}
.st-panel[data-box="linenChest"] .st-body{grid-template-columns:minmax(0,8fr) minmax(0,4.2fr)}
@media (max-width:540px){.st-body{grid-template-columns:1fr}}
.st-side{border:2px solid #b08458;border-radius:10px;padding:6px;background:#ead6b0}.st-box{background:linear-gradient(#d9b98a,#c9a272);border-color:#8a5a34;box-shadow:inset 0 0 0 2px #e8cfa2}
.st-side.over{outline:3px solid #7ac06a}
.st-h{display:flex;justify-content:space-between;gap:6px;font:700 .8rem "Pixelify Sans",monospace;color:#5a2f18;margin:0 0 5px}.st-h span:last-child{font:600 .7rem "Rubik",sans-serif;color:#7a5236}
.st-grid{display:grid;grid-template-columns:repeat(var(--cols,4),minmax(0,1fr));gap:4px}
.st-slot{position:relative;width:100%;aspect-ratio:1;max-height:56px;padding:0;border:2px solid #a07a52;border-radius:7px;background:#fff8e8;cursor:pointer;display:grid;place-items:center;box-shadow:inset 0 -2px 0 #0000000d}
.st-slot img{width:74%;image-rendering:pixelated;pointer-events:none}.st-slot.empty{background:#f0e2c4;border-style:dashed}
.st-box .st-slot.empty{background:#e9d3a8}
.st-slot span{position:absolute;right:2px;bottom:0;font:.6rem "Silkscreen",monospace;color:#3a2418;text-shadow:1px 1px 0 #fff8}
.st-slot i{position:absolute;left:2px;top:0;font:normal .5rem "Silkscreen",monospace;color:#a07a52}
.st-slot.hot{border-color:#c8963a;background:#fff3d4}.st-slot.hot.empty{background:#f6e6c0}
.st-slot[style*="--rc"]:not(.empty){box-shadow:inset 0 0 0 1px var(--rc),0 0 4px color-mix(in srgb,var(--rc) 55%,transparent)}
.st-slot.dim img{opacity:.45}
.st-slot:hover:not(.empty){border-color:#5a8a3a}
.st-slot.sel{border-color:#e0708c;box-shadow:0 0 0 2px #e0708c inset;outline:none}
.st-slot.over{border-color:#7ac06a;box-shadow:0 0 0 2px #7ac06a inset}
.st-panel.dragging,.st-panel.dragging *{cursor:grabbing !important}
.st-info{min-height:2.5em;margin:6px 0 4px;font-size:.84rem;color:#3a2418}.st-info small{color:#7a5a40}.st-info i{color:#6b3a1e}.st-tags{color:color-mix(in srgb,var(--rc) 55%,#5a3a22) !important;font-weight:600}
.st-acts{display:flex;gap:8px;flex-wrap:wrap}.st-acts button{flex:1;min-width:max-content;font:600 .82rem "Pixelify Sans",monospace;background:#8a5a34;color:#fff4dc;border:2px solid #5a3420;border-radius:8px;padding:5px 8px;cursor:pointer}.st-acts button:hover{background:#9c6a40}.st-acts button:disabled{opacity:.45;cursor:default}
.st-acts kbd{font:.8em "Silkscreen",monospace;background:#fff1a8;color:#231a08;border-radius:3px;padding:0 3px;margin-left:3px}
.st-hint{margin:5px 0 0;font-size:.7rem;color:#8a6a50}
.st-ghost{position:absolute;left:0;top:0;z-index:9;pointer-events:none;width:38px;height:38px;display:grid;place-items:center;background:#fff8e8d8;border:2px solid #e0708c;border-radius:7px;translate:-50% -50%}.st-ghost[hidden]{display:none}.st-ghost img{width:76%;image-rendering:pixelated}.st-ghost span{position:absolute;right:2px;bottom:0;font:.6rem "Silkscreen",monospace;color:#3a2418}
.st-open{margin-left:auto;margin-right:4px;font:600 .72rem "Pixelify Sans",monospace;background:#5a3e24;color:#f1ead9;border:1px solid #8a6a40;border-radius:6px;padding:2px 7px;cursor:pointer}.st-open:hover{background:#6c4c2e}.st-open+.mq-open{margin-left:0}
@media (max-height:470px){.st-panel{padding:6px 10px}.st-hint{display:none}.st-head{margin-bottom:4px;padding-bottom:3px}.st-head small{display:none}.st-info{min-height:2.2em;margin:4px 0 3px;font-size:.78rem}.st-slot{max-height:44px}.st-grid{gap:3px}}
[data-style="2d"] .st-panel{background:#f3e4c4;border-color:#5e3a20}`;
  if (root.document && !document.getElementById("st-css")) { const s = document.createElement("style"); s.id = "st-css"; s.textContent = css; document.head.appendChild(s); }
  V.Storage = { install, CONTAINERS, KEY, isJunk, cellHTML, infoHTML, iconOf, nameOf, loadAll };
})(typeof window !== "undefined" ? window : globalThis);
