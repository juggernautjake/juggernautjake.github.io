// The display dummy in Pip's room: an old tailor's dress form in the corner (opposite the bed, by the desk) that Pip
// can dress in his clothes and armor to show them off. Whatever is on it is drawn on it just as on Pip, in both styles
// (3D: art3d/mannequin-rig.js, the rig's own gear layers on a "mannequin" body; 2D: art2d/mannequin2d.js, pip-art's
// wear overlays on a dress-form frame).
//   game.mannequin = { slots, isOpen, place(slot, kind), take(slot), swapWithPip(), open(), close(), onKey(e), sprite(style) }
//     place(slot, kind)  puts a wearable on the dummy: from the satchel (it leaves the satchel) or off Pip (if he wears
//                        it); what was on that slot goes back where the new piece came from. kind omitted: the first
//                        piece for that slot in the satchel.
//     take(slot)         back into the satchel (a full satchel: Pip says so, nothing moves)
//     swapWithPip()      every slot: what's on the dummy goes on Pip, what Pip wears goes on the dummy
//   Saved in localStorage "pip-village-mannequin" ({ slot: kind }). Displayed pieces stay Pip's (wardrobe.owned): they
//   just aren't in the satchel or on him (inv.settleClothes leaves them on the dummy).
//   Rules: only wearables (Wardrobe.ITEMS with a slot the dummy has: head, neck, body, legs, hands, feet, back), one per
//   slot, never the satchel (it's always on him), never a quest thing.
//   The interior kit (Village.Interior, tools/house-interior.md): registered as "mannequin" (3D and 2D), meta.place says
//   where it stands, meta.interact { label, open: "mannequin" } → game.mannequin.open(); meta.draw(style, slots) gives
//   the dressed sprite (the registry's own state is the bare dummy). Until the walkable room exists, the satchel panel
//   has a "Display dummy" button that opens the same panel.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip;
  const SLOTS = ["head", "neck", "body", "legs", "hands", "feet", "back", "face", "armor", "waist", "offhand"];   // (the last four: creator C12)
  const SLOT_NAMES = { head: "Head", neck: "Neck", body: "Body", legs: "Legs", hands: "Hands", feet: "Feet", back: "Back", face: "Face", armor: "Armour", waist: "Waist", offhand: "Off hand" };
  const KEY = "pip-village-mannequin";
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const WI = () => V.Wardrobe?.ITEMS ?? {};
  const INV = () => V.Inventory;
  const iconOf = (k) => INV()?.iconURL?.(k) || (String(k).includes("~") ? INV()?.iconURL?.(String(k).split("~")[0]) : "") || "";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // can it go on the dummy at all? (and on which slot)
  function slotFor(kind) {
    if (!kind) return null;
    if (INV()?.ITEMS?.[kind]?.quest) return null;
    const it = WI()[kind]; if (!it || it.fixed || !SLOTS.includes(it.slot)) return null;
    return it.slot;
  }
  // ---- the saved slots, read early: the satchel's start-up tidy (inventory.js settleClothes puts owned clothes that
  // are nowhere into the satchel) must leave the dummy's pieces on the dummy
  // (a piece that has moved slot since the save keeps its place on the dummy: the Moonsteel mail is armour now, creator C12)
  const loadSlots = () => { const s = store.get(KEY, {}) ?? {}; const o = {}; for (const k of SLOTS) if (typeof s[k] === "string") { const to = slotFor(s[k]); if (to && !o[to]) o[to] = s[k]; } return o; };
  if (V.Inventory?.create && !V.Inventory.create.__mq) {
    const _create = V.Inventory.create;
    V.Inventory.create = Object.assign((opts) => {
      const inv = _create(opts), _settle = inv.settleClothes;
      if (_settle) inv.settleClothes = (...a) => {
        const wr = opts.game?.wardrobe, on = Object.values(opts.game?.mannequin?.slots ?? loadSlots()).filter((k) => wr?.owned?.has(k));
        for (const k of on) wr.owned.delete(k);
        try { return _settle(...a); } finally { for (const k of on) wr.owned.add(k); }
      };
      return inv;
    }, { __mq: true });
  }

  // ---- the interior kit: the dummy's sprite + where it stands + how you use it
  const PLACE = { room: "pipRoom", floor: "upper", corner: "back-right", by: "desk", facing: "SW", note: "the back-right corner of Pip's room, opposite the bed (back-left), just behind the desk; it faces into the room (toward the front-left)" };
  const META = { states: ["bare"], label: "Display dummy", group: "Pip's room", room: "pipRoom", mount: "floor", z: 0, size: { w: 14, h: 32 },
    solid: { x0: -6, y0: -9, x1: 6, y1: 0 }, interact: { label: "Dress the dummy", open: "mannequin" }, place: PLACE, owner: "mannequin",
    draw: (style, slots) => sprite(style, slots) };
  function sprite(style, slots = {}) {
    const A = V.MannequinArt; if (!A) return null;
    return style === "2d" ? A.render2d?.(slots) ?? null : A.render3d?.(slots, "SW") ?? null;
  }
  function ensureRegistry() {
    const I = V.Interior = V.Interior || {};
    I.sprites = I.sprites || {}; I.sprites["3d"] = I.sprites["3d"] || {}; I.sprites["2d"] = I.sprites["2d"] || {};
    I._cache = I._cache || new Map();
    if (!I.register) I.register = function (style, name, painter, meta) {
      (I.sprites[style] = I.sprites[style] || {})[name] = { painter, meta: meta || {} };
      const pre = style + "|" + name + "|"; for (const k of [...I._cache.keys()]) if (k.startsWith(pre)) I._cache.delete(k);
    };
    // get(style, name, state, rot): rot = the way the piece's front faces, "S" (to the camera) | "E" | "N" | "W"
    // (tools/furniture-library.md); painters are called painter(state, style, rot); pieces without rotations ignore rot
    if (!I.get || !I._rotV) { I._rotV = 1; I.get = function (style, name, state, rot) {
      const e = I.sprites[style] && I.sprites[style][name]; if (!e) return null;
      const m = e.meta, states = m.states && m.states.length ? m.states : ["default"];
      const st = states.includes(state) ? state : states[0];
      const rots = m.rots && m.rots.length ? m.rots : ["S"], rt = rots.includes(rot) ? rot : rots[0];
      const key = style + "|" + name + "|" + st + "|" + rt;
      let r = I._cache.get(key);
      if (!r) {
        const out = e.painter(st, style, rt) || {};
        r = Object.assign({ solid: null, interact: null }, m, out, { states, state: st, rots, rot: rt, name, style });
        if (r.c) { r.w = r.c.width; r.h = r.c.height; }
        I._cache.set(key, r);
      }
      return r;
    }; }
    if (!I.names) I.names = (style) => Object.keys(I.sprites[style] || {});
    return I;
  }
  if (root.document) {
    const I = ensureRegistry();
    for (const style of ["3d", "2d"]) I.register(style, "mannequin", () => { const f = sprite(style, {}); return f ? { c: f.c, ax: f.ax, ay: f.ay, w: f.w, h: f.h, ...META, k: style === "2d" ? 0.6 : 1 } : null; }, { ...META });
  }

  // ---- in the game
  function install(game) {
    const { pc, overlay } = game, inv = game.inv, wr = game.wardrobe;
    if (!inv || !wr || !overlay || !root.document) return null;
    const slots = loadSlots();
    const sfx = (n) => game.audio?.sfx?.(n, { x: pc.x, y: pc.y });
    const save = () => store.set(KEY, slots);
    // (a piece on the dummy is still his: thrown-away duplicates mustn't un-own it)
    const _disown = wr.disown; wr.disown = (kind) => (Object.values(slots).includes(wr.canon?.(kind) ?? kind) ? false : _disown(kind));
    let line = "", lineT = 0, puff = 0;
    const say = (text, mood = "happy") => { line = text; lineT = 3.5; pc.say?.(text, mood); };
    const PLACE_LINES = ["Looking sharp!", "*dusts it off* There!", "Very dapper, dummy.", "Ooh, fancy!", "Perfect fit!", "*smooths it out* Just right."];
    const changed = () => { save(); game.onWear?.(); inv.render?.(); render(); };
    const freeSpace = () => inv.slots.findIndex((q) => !q);
    const M = { slots, SLOTS, SLOT_NAMES, isOpen: false, slotFor };
    // put a piece on: from a satchel space (i ≥ 0), or off Pip ("pip"), or found by kind
    M.place = (slot, kind, from) => {
      if (kind == null) { const i = inv.slots.findIndex((q) => q && slotFor(q.kind) === slot); if (i < 0) { say("I don't have anything for that.", "neutral"); return false; } kind = inv.slots[i].kind; from = i; }
      const s = slotFor(kind);
      if (!s) { say(INV()?.ITEMS?.[kind]?.quest ? "That's too important to leave on a dummy!" : WI()[kind]?.fixed ? "Never without my satchel!" : "That doesn't go on the dummy.", "neutral"); return false; }
      if (slot && slot !== s) { say("That doesn't go there.", "neutral"); return false; }
      slot = s;
      if (from == null) { from = inv.slots.findIndex((q) => q?.kind === kind); if (from < 0 && wr.worn[slot] === kind) from = "pip"; }
      if (from === "pip") {
        if (wr.worn[slot] !== kind) return false;
        const old = slots[slot];
        wr.takeOff(slot); if (old) wr.wear(old);
      } else {
        if (!(from >= 0) || inv.slots[from]?.kind !== kind) return false;
        const old = slots[slot];
        inv.slots[from] = old ? (INV()?.ensure?.(old), { kind: old, n: 1 }) : null;
        store.set("pip-village-pockets", inv.slots);
      }
      slots[slot] = kind; puff = 0.6;
      say(pick(PLACE_LINES)); sfx("pop");
      changed(); return true;
    };
    // back into the satchel (to space "to", or the first free one)
    M.take = (slot, to = -1) => {
      const kind = slots[slot]; if (!kind) return false;
      if (to >= 0 && inv.slots[to]) {   // onto a piece for the same slot: swap them
        if (slotFor(inv.slots[to].kind) === slot) return M.place(slot, inv.slots[to].kind, to);
        to = -1;
      }
      if (to < 0) to = freeSpace();
      if (to < 0) { say(pick(["My satchel's full!", "No room in my satchel!", "Pockets: stuffed. It stays on the dummy."]), "sad"); return false; }
      INV()?.ensure?.(kind); inv.slots[to] = { kind, n: 1 }; delete slots[slot];
      store.set("pip-village-pockets", inv.slots);
      say(pick(["Back in the satchel.", "I'll take that back.", "Into the satchel it goes."])); sfx("pat");
      changed(); return true;
    };
    // straight from the dummy onto Pip (what he had on that slot goes on the dummy)
    M.wearFromDummy = (slot) => {
      const kind = slots[slot]; if (!kind) return false;
      const old = wr.worn[slot]; if (WI()[old]?.fixed) return false;
      if (old) slots[slot] = old; else delete slots[slot];
      wr.wear(kind); say(pick(["How do I look?", "Cozy!", "Fancy!"])); sfx("pop"); puff = old ? 0.6 : 0;
      changed(); return true;
    };
    M.swapWithPip = () => {
      let n = 0;
      for (const s of SLOTS) {
        const a = slots[s], b = wr.worn[s];
        if (WI()[b]?.fixed || (!a && !b)) continue;
        if (b) { wr.takeOff(s); slots[s] = b; } else delete slots[s];
        if (a) wr.wear(a);
        n++;
      }
      if (!n) { say("Nothing to swap!", "neutral"); return false; }
      puff = 0.6; say(pick(["Switcheroo!", "Your turn, dummy!", "*dusts it off* Looking sharp!"])); sfx("pop");
      changed(); return true;
    };
    M.sprite = (style = game.style) => sprite(style, slots);
    // a whole outfit for testing: M.debugDress({ head: "hat~red~twotone", ... }) (the pieces are added to what he owns)
    M.debugDress = (o = {}) => { for (const [s, k] of Object.entries(o)) { if (!k) { delete slots[s]; continue; } if (slotFor(k) === s) { wr.own(k); slots[s] = k; } } changed(); return { ...slots }; };

    // ---- the panel: the dummy (a live preview, its slots round it) on the left; Pip's satchel and what he's wearing on
    // the right. Click or drag to move things between them.
    const panel = document.createElement("div"); panel.className = "mq-panel"; panel.hidden = true;
    panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "The display dummy");
    panel.innerHTML = `<div class="mq-head"><b>The display dummy</b><small>Dress it up to show off your clothes and armor</small><button type="button" class="mq-x" data-a="close" aria-label="Close">✕</button></div>
      <div class="mq-body">
        <div class="mq-left" data-zone="dummy">
          <div class="mq-col mq-colL"></div>
          <div class="mq-stage"><canvas class="mq-cv" width="200" height="240" aria-label="The dummy"></canvas></div>
          <div class="mq-col mq-colR"></div>
        </div>
        <div class="mq-right">
          <div class="mq-h">Pip's satchel</div><div class="mq-grid" data-zone="satchel"></div>
          <div class="mq-h">Pip is wearing</div><div class="mq-worn" data-zone="pip"></div>
        </div>
      </div>
      <div class="mq-info" aria-live="polite"></div>
      <div class="mq-acts"><button type="button" data-a="swap">⇄ Swap with what Pip wears</button><button type="button" data-a="close">Done</button></div>
      <p class="mq-hint">Click a piece to put it on the dummy · click the dummy's piece to take it back · drag works too · Esc closes</p>`;
    overlay.appendChild(panel);
    const cv = panel.querySelector(".mq-cv"), g2 = cv.getContext("2d"), info = panel.querySelector(".mq-info");
    const colL = panel.querySelector(".mq-colL"), colR = panel.querySelector(".mq-colR"), grid = panel.querySelector(".mq-grid"), worn = panel.querySelector(".mq-worn");
    let sel = null, sig = "", drawnKey = "";
    const nameOf = (k) => WI()[k]?.name ?? INV()?.ITEMS?.[k]?.name ?? k;
    function cell(attrs, kind, label, extra = "", tag = "") {
      const ok = !kind || slotFor(kind);
      return `<button type="button" class="mq-slot${kind ? "" : " empty"}${ok ? "" : " no"}${extra}" ${attrs} title="${esc(label)}" aria-label="${esc(label)}">${kind ? `<img src="${iconOf(kind)}" alt="">` : tag ? `<i>${tag}</i>` : ""}</button>`;
    }
    function render() {
      if (!M.isOpen) return;
      const s = JSON.stringify([slots, inv.slots.map((q) => q && q.kind + q.n), wr.worn, sel]);
      if (s !== sig) {
        sig = s;
        const sc = (slot) => `<div class="mq-dslot"><span>${SLOT_NAMES[slot]}</span>${cell(`data-d="${slot}"`, slots[slot], slots[slot] ? `${SLOT_NAMES[slot]}: ${nameOf(slots[slot])} · click to take it back` : `${SLOT_NAMES[slot]}: empty`, sel === "d:" + slot ? " sel" : "")}</div>`;
        colL.innerHTML = ["head", "neck", "body", "back"].map(sc).join("");
        colR.innerHTML = ["hands", "legs", "feet"].map(sc).join("");
        grid.innerHTML = inv.slots.map((q, i) => cell(`data-i="${i}"${q?.n > 1 ? ` data-n="${q.n}"` : ""}`, q?.kind, q ? `${nameOf(q.kind)}${q.n > 1 ? " ×" + q.n : ""}${slotFor(q.kind) ? " · click to put it on the dummy" : " · can't go on the dummy"}` : "Empty", sel === "i:" + i ? " sel" : "")).join("");
        worn.innerHTML = SLOTS.map((slot) => cell(`data-w="${slot}"`, wr.worn[slot], wr.worn[slot] ? `${SLOT_NAMES[slot]}: ${nameOf(wr.worn[slot])} · click to put it on the dummy` : `${SLOT_NAMES[slot]}: nothing on`, sel === "w:" + slot ? " sel" : "", SLOT_NAMES[slot].slice(0, 4))).join("");
      }
      info.textContent = lineT > 0 ? `Pip: “${line}”` : "";
      draw();
    }
    // the live preview: the dummy in the style being played, on a little patch of floorboards
    function draw(force) {
      const style = game.style === "2d" ? "2d" : "3d", f = sprite(style, slots), k = style + (f?.key ?? "") + (puff > 0 ? "p" + Math.ceil(puff * 8) : "");
      if (!force && k === drawnKey) return; drawnKey = k;
      const W = cv.width, H = cv.height;
      g2.imageSmoothingEnabled = false; g2.clearRect(0, 0, W, H);
      g2.fillStyle = style === "2d" ? "#ead9b8" : "#e3d0aa"; g2.fillRect(0, 0, W, H * 0.8);
      g2.fillStyle = style === "2d" ? "#a8764a" : "#9a6a42"; g2.fillRect(0, H * 0.8, W, H * 0.2);
      g2.fillStyle = style === "2d" ? "#8e6038" : "#80552f"; for (let y = Math.ceil(H * 0.8) + 6; y < H; y += 10) g2.fillRect(0, y, W, 2);
      if (!f) { g2.fillStyle = "#3a2418"; g2.font = "12px sans-serif"; g2.fillText("…", W / 2 - 4, H / 2); return; }
      const b = f.bounds ?? { x0: 0, y0: 0, x1: f.w - 1, y1: f.h - 1 };
      const bw = b.x1 - b.x0 + 3, bh = Math.max(f.ay, b.y1) - b.y0 + 3, Z = Math.max(1, Math.min(Math.floor((W - 12) / bw), Math.floor((H - 14) / bh)));
      const X = Math.round(W / 2 - f.ax * Z), Y = Math.round(H - 8 - f.ay * Z);
      g2.fillStyle = "rgba(40,20,10,.25)"; g2.beginPath(); g2.ellipse(W / 2, Y + f.ay * Z, 7 * Z, 2 * Z, 0, 0, Math.PI * 2); g2.fill();
      g2.drawImage(f.c, X, Y, f.w * Z, f.h * Z);
      if (puff > 0) { g2.fillStyle = "rgba(255,248,230,.85)"; const n = 7; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + puff * 3, r = (1 - puff / 0.6) * 22 * Z / 3 + 10; g2.fillRect(Math.round(W / 2 + Math.cos(a) * r), Math.round(H * 0.45 + Math.sin(a) * r * 0.7), Z + 1, Z + 1); } }
    }
    // clicks: a satchel or worn piece → onto the dummy; the dummy's piece → back into the satchel
    function act(el) {
      if (el.dataset.d) { if (slots[el.dataset.d]) M.take(el.dataset.d); else { sel = "d:" + el.dataset.d; M.place(el.dataset.d); } return; }
      if (el.dataset.i != null) { const q = inv.slots[+el.dataset.i]; if (!q) return; M.place(null, q.kind, +el.dataset.i); return; }
      if (el.dataset.w) { const k = wr.worn[el.dataset.w]; if (k) M.place(el.dataset.w, k, "pip"); }
    }
    panel.addEventListener("click", (e) => {
      const a = e.target.closest("[data-a]")?.dataset.a;
      if (a === "close") { M.close(); return; }
      if (a === "swap") { M.swapWithPip(); return; }
      const el = e.target.closest(".mq-slot"); if (el && e.detail === 0) act(el);   // (the keyboard's Enter; the mouse goes through the pointer)
    });
    // drag (or click) with the pointer
    let drag = null;
    const ghost = document.createElement("div"); ghost.className = "mq-ghost"; ghost.hidden = true; overlay.appendChild(ghost);
    const endDrag = () => { drag = null; ghost.hidden = true; for (const el of panel.querySelectorAll(".over")) el.classList.remove("over"); };
    // (also when the focus is on something in this box: the box is closing and hiding it would drop the focus out of the game)
    const focusHome = () => { const h = overlay.closest("[tabindex]"), a = document.activeElement; if (h && (!h.contains(a) || panel.contains(a))) h.focus({ preventScroll: true }); };
    panel.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); focusHome();
      const el = e.target.closest(".mq-slot"); if (!el || e.button !== 0) return;
      e.preventDefault();
      const kind = el.dataset.d ? slots[el.dataset.d] : el.dataset.i != null ? inv.slots[+el.dataset.i]?.kind : el.dataset.w ? wr.worn[el.dataset.w] : null;
      drag = { el, kind, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
    });
    panel.addEventListener("contextmenu", (e) => e.preventDefault());
    const zoneAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".mq-panel [data-zone], .mq-panel .mq-slot");
    addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      if (!drag.kind) { endDrag(); return; }
      if (!drag.on) { drag.on = true; ghost.innerHTML = `<img src="${iconOf(drag.kind)}" alt="">`; ghost.hidden = false; }
      const r = overlay.getBoundingClientRect(); ghost.style.transform = `translate3d(${Math.round(e.clientX - r.left)}px,${Math.round(e.clientY - r.top)}px,0)`;
      const z = zoneAt(e)?.closest("[data-zone]"); for (const el of panel.querySelectorAll(".over")) if (el !== z) el.classList.remove("over"); z?.classList.add("over");
    });
    addEventListener("pointerup", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; endDrag();
      if (!d.on) { act(d.el); return; }
      const t = zoneAt(e), zone = t?.closest("[data-zone]")?.dataset.zone, to = t?.dataset?.i != null ? +t.dataset.i : -1;
      if (d.el.dataset.d) {   // from the dummy
        if (zone === "satchel") M.take(d.el.dataset.d, to);
        else if (zone === "pip") M.wearFromDummy(d.el.dataset.d);
      } else if (zone === "dummy") act(d.el);
      else if (d.el.dataset.i != null && zone === "satchel" && to >= 0) { inv.move?.(+d.el.dataset.i, to); render(); }
    });
    addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.id) endDrag(); });
    // the keys while it's open: Esc / E closes, arrows move the cursor over every cell, Enter acts, X swaps with Pip
    const cells = () => [...panel.querySelectorAll(".mq-slot")];
    M.onKey = (e) => {
      if (!M.isOpen) return false;
      if (e.code === "KeyT" || e.code === "KeyM") return false;   // (the style switch and mute still work)
      e.preventDefault(); if (e.type !== "keydown") return true;
      const c = e.code, list = cells(); let i = list.indexOf(document.activeElement);
      if (c === "Escape" || (c === "KeyE" && !e.repeat) || c === "KeyI") M.close();
      else if (c === "KeyX") M.swapWithPip();
      else if (/^(Arrow(Right|Down)|Key[DS])$/.test(c)) { i = (i + 1) % list.length; list[i]?.focus(); }
      else if (/^(Arrow(Left|Up)|Key[AW])$/.test(c)) { i = (i - 1 + list.length) % list.length; list[i]?.focus(); }
      else if ((c === "Enter" || c === "Space") && i >= 0) act(list[i]);
      return true;
    };
    // while it's open: the line fades, the puff plays, the preview follows the style (T) and anything that changes
    let raf = 0, last = 0;
    function loop(t) {
      if (!M.isOpen) { raf = 0; return; }
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (t - (last || t)) / 1000); last = t;
      if (lineT > 0) lineT -= dt; if (puff > 0) puff = Math.max(0, puff - dt);
      render();
    }
    M.open = () => {
      if (M.isOpen) return true;
      if (inv.isOpen) inv.close();
      M.isOpen = true; panel.hidden = false; sig = ""; drawnKey = ""; line = ""; lineT = 0; sel = null;
      render(); sfx("pop");
      if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
      return true;
    };
    M.close = () => { if (!M.isOpen) return; M.isOpen = false; panel.hidden = true; endDrag(); focusHome(); };
    M.toggle = () => (M.isOpen ? M.close() : M.open());
    // ---- for now (no walkable room yet): a "Display dummy" button in the satchel's header
    const head = overlay.querySelector(".inv-panel .inv-head");
    if (head && !head.querySelector(".mq-open")) {
      const b = document.createElement("button"); b.type = "button"; b.className = "mq-open"; b.textContent = "🧍 Display dummy"; b.title = "Dress up the display dummy in your room";
      b.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); });
      b.addEventListener("click", (e) => { e.stopPropagation(); M.open(); });
      head.insertBefore(b, head.querySelector(".inv-x"));
    }
    return M;
  }

  const css = `.mq-panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:8;pointer-events:auto;width:min(96%,600px);max-height:calc(100% - 12px);overflow:auto;background:#f5e9cf;color:#3a2418;border:3px solid #6b4226;border-radius:12px;box-shadow:0 0 0 2px #2a1a10,0 6px 0 #0008;padding:10px 12px;font:13px/1.35 "Rubik",system-ui,sans-serif}
.mq-panel[hidden]{display:none}
.mq-head{display:flex;align-items:baseline;gap:8px;margin-bottom:8px;border-bottom:2px dashed #c9a87a;padding-bottom:6px}.mq-head b{font:700 1.08rem "Pixelify Sans",monospace;color:#5a2f18}.mq-head small{flex:1;color:#7a5a40;font-size:.78rem}
.mq-x{background:none;border:0;color:#6b4226;font-size:1rem;cursor:pointer}
.mq-body{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:12px}
@media (max-width:520px){.mq-body{grid-template-columns:1fr}}
.mq-left{display:grid;grid-template-columns:auto 1fr auto;gap:6px;align-items:center;background:#ead6b0;border:2px solid #b08458;border-radius:10px;padding:6px}
.mq-left.over{outline:3px solid #7ac06a}
.mq-col{display:flex;flex-direction:column;gap:6px}.mq-dslot{display:flex;flex-direction:column;align-items:center;gap:1px}.mq-dslot span{font:600 .62rem "Pixelify Sans",monospace;color:#7a5236}
.mq-stage{display:grid;place-items:center;min-width:0}.mq-panel canvas.mq-cv{position:static;inset:auto;display:block;width:100%;max-width:200px;height:auto;aspect-ratio:200/240;image-rendering:pixelated;border:2px solid #8a5a34;border-radius:8px;background:#e3d0aa}
.mq-h{font:700 .8rem "Pixelify Sans",monospace;color:#6b3a1e;margin:2px 0 4px}
.mq-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:4px}.mq-worn{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}
.mq-grid.over,.mq-worn.over{outline:3px solid #7ac06a;border-radius:6px}
.mq-slot{position:relative;width:40px;height:40px;padding:0;border:2px solid #a07a52;border-radius:7px;background:#fff8e8;cursor:pointer;display:grid;place-items:center}
.mq-grid .mq-slot,.mq-worn .mq-slot{width:auto;height:auto;aspect-ratio:1}
.mq-slot img{width:78%;image-rendering:pixelated;pointer-events:none}.mq-slot.empty{background:#f0e2c4;border-style:dashed}
.mq-slot i{font:normal .5rem "Silkscreen",monospace;color:#a08060}.mq-slot.no img{opacity:.35;filter:grayscale(.8)}.mq-slot.sel,.mq-slot:focus-visible{border-color:#e0708c;box-shadow:0 0 0 2px #e0708c inset;outline:none}
.mq-slot:hover:not(.empty):not(.no){border-color:#5a8a3a}
.mq-slot[data-n]::after{content:attr(data-n);position:absolute;right:2px;bottom:0;font:.6rem "Silkscreen",monospace;color:#3a2418}
.mq-info{min-height:1.4em;margin:8px 0 4px;font:italic .86rem "Rubik",system-ui,sans-serif;color:#6b3a1e}
.mq-acts{display:flex;gap:8px}.mq-acts button{flex:1;font:600 .82rem "Pixelify Sans",monospace;background:#8a5a34;color:#fff4dc;border:2px solid #5a3420;border-radius:8px;padding:6px;cursor:pointer}.mq-acts button:hover{background:#9c6a40}
.mq-hint{margin:6px 0 0;font-size:.72rem;color:#8a6a50}
.mq-ghost{position:absolute;left:0;top:0;z-index:9;pointer-events:none;width:36px;height:36px;display:grid;place-items:center;background:#fff8e8d0;border:2px solid #e0708c;border-radius:7px;translate:-50% -50%}.mq-ghost[hidden]{display:none}.mq-ghost img{width:78%;image-rendering:pixelated}
.mq-open{margin-left:auto;margin-right:6px;font:600 .72rem "Pixelify Sans",monospace;background:#3a2f48;color:#f1ead9;border:1px solid #5a4e70;border-radius:6px;padding:2px 7px;cursor:pointer}.mq-open:hover{background:#4a3e5c}
[data-style="2d"] .mq-panel{background:#f3e4c4;border-color:#5e3a20}`;
  if (root.document && !document.getElementById("mq-css")) { const s = document.createElement("style"); s.id = "mq-css"; s.textContent = css; document.head.appendChild(s); }
  V.Mannequin = { install, SLOTS, SLOT_NAMES, slotFor, sprite, META, PLACE, KEY };
})(typeof window !== "undefined" ? window : globalThis);
