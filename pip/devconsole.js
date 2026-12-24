// The developer console: press ~ (the backtick key) in the game, type "dev on", and test anything: spawn any item by its
// id or name, characters too, set the time and the weather, HP / stamina / mana, XP and levels, teleport, make the
// family do things, play any cutscene. Every command: tools/dev-console.md (or type "help").
//   game.dev = Village.DevConsole.install(game) → { open(), close(), toggle(), isOpen, on (dev mode), run(line) → lines }
// The rules it keeps:
//   · Only "help" and "dev on" work until dev mode is on ("dev on" / "dev off", remembered per browser: "pip-dev").
//   · While it's open every key is the console's (the game gets none); while it's closed it takes no key but ~.
//     Esc closes it (it never closes the game). In Dayspring it's also in the Esc menu ("Developer console") in dev mode.
//   · A command that changes the saved game says so. Cutscenes play through the save-safe replays.js.
//   · Everything it keeps is bounded: 300 output lines, 60 history lines, 30 spawned characters, one fps overlay.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {}, P = root.Pip;
  const DEV_KEY = "pip-dev", HIST_KEY = "pip-dev-history", MAX_OUT = 300, MAX_HIST = 60;
  const ls = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* */ } } };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const SAVES = "  (changes your saved game)";

  const CSS = `.dc{position:absolute;left:8px;right:8px;top:8px;z-index:40;display:flex;flex-direction:column;max-height:min(70%,420px);background:#0d1116f2;border:2px solid #f2b443;border-radius:10px;box-shadow:0 6px 0 #0008;color:#e9e4d6;font:13px/1.35 ui-monospace,Consolas,"Courier New",monospace;pointer-events:auto}
.dc[hidden]{display:none}
.dc-head{display:flex;align-items:center;gap:8px;padding:4px 10px;border-bottom:1px solid #33424e;font:600 12px "Pixelify Sans",ui-monospace,monospace;color:#f2b443}
.dc-head b{flex:1}.dc-head .dc-mode{padding:1px 7px;border-radius:9px;background:#33424e;color:#c2c8c4}.dc-head .dc-mode.on{background:#7fc8a9;color:#0d1116}
.dc-x{background:none;border:0;color:#c2c8c4;font:inherit;cursor:pointer;padding:0 4px}
.dc-out{flex:1;overflow:auto;padding:6px 10px;white-space:pre-wrap;word-break:break-word;overscroll-behavior:contain;scrollbar-width:thin;min-height:90px}
.dc-out div{margin:0}.dc-out .cmd{color:#f2b443}.dc-out .err{color:#ff8a7a}.dc-out .ok{color:#9be0b8}.dc-out .dim{color:#8a9792}.dc-out .save{color:#ffd27a}
.dc-hint{padding:2px 10px;color:#8a9792;min-height:1.35em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-top:1px solid #1e2a33}
.dc-line{display:flex;align-items:center;gap:6px;padding:5px 10px;border-top:1px solid #33424e}
.dc-line span{color:#f2b443}.dc-line input{flex:1;background:#141a1f;border:1px solid #33424e;border-radius:6px;color:#fff;font:inherit;padding:4px 6px;outline:none}
.dc-line input:focus{border-color:#7fc8a9}
.dc-fps{position:absolute;right:8px;top:48px;z-index:39;pointer-events:none;background:#0d1116d8;color:#9be0b8;font:11px/1.3 ui-monospace,Consolas,monospace;padding:3px 7px;border-radius:6px;white-space:pre}
.dc-tag{position:absolute;left:0;top:0;z-index:6;pointer-events:none;transform:translate(-50%,-100%);background:#0d1116d0;color:#fff1a8;font:600 10px ui-monospace,Consolas,monospace;padding:0 4px;border-radius:4px;white-space:nowrap}
.dc-tag[hidden]{display:none}`;

  // ~ must reach the console before anyone else's key handler: one capture listener on window, added as this file loads
  // (Dayspring's Pip window and the page's own handlers are added later); it hands each key to the newest console
  let current = null;
  if (root.addEventListener) { root.addEventListener("keydown", (e) => current?.onKey(e), true); root.addEventListener("keyup", (e) => current?.onKey(e), true); }

  function install(game) {
    const { pc, vil, world, inv } = game;
    const R = V.Registry?.attach(game) ?? null;
    const SP = V.DevSpawn?.install(game) ?? null;
    const D = { isOpen: false, on: Boolean(ls.get(DEV_KEY, false)), god: false, fpsOn: false, wx: null, manaShown: false, hist: (ls.get(HIST_KEY, []) ?? []).slice(-MAX_HIST), hi: -1, tab: null, armReset: 0 };
    const overlay = game.overlay, host = overlay?.closest?.("[tabindex]") ?? overlay?.parentElement ?? null;

    // ---- the box
    if (root.document && !document.getElementById("dc-css")) { const s = document.createElement("style"); s.id = "dc-css"; s.textContent = CSS; document.head.appendChild(s); }
    const el = document.createElement("div"); el.className = "dc"; el.hidden = true;
    el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Developer console");
    el.innerHTML = `<div class="dc-head"><b>Developer console</b><span class="dc-mode"></span><button type="button" class="dc-x" aria-label="Close (Esc)" title="Close (Esc or ~)">✕</button></div>
      <div class="dc-out" role="log" aria-live="polite"></div><div class="dc-hint"></div>
      <div class="dc-line"><span aria-hidden="true">&gt;</span><input type="text" spellcheck="false" autocomplete="off" aria-label="Command" placeholder="help · dev on · find … · spawn …"></div>`;
    overlay?.appendChild(el);
    const out = el.querySelector(".dc-out"), input = el.querySelector("input"), hint = el.querySelector(".dc-hint"), modeEl = el.querySelector(".dc-mode");
    el.querySelector(".dc-x").addEventListener("click", () => close());
    const syncMode = () => { modeEl.textContent = D.on ? "dev mode ON" : "dev mode off"; modeEl.classList.toggle("on", D.on); };
    syncMode();
    function print(text, cls = "") {
      for (const line of String(text).split("\n")) { const d = document.createElement("div"); if (cls) d.className = cls; d.textContent = line; out.appendChild(d); }
      while (out.childElementCount > MAX_OUT) out.firstElementChild.remove();
      out.scrollTop = out.scrollHeight;
    }

    // ---- open / close
    function open() {
      if (D.isOpen) return;
      D.isOpen = true; el.hidden = false; game.input?.clear?.(); game.devOpen = true;
      if (!out.childElementCount) print(`Pip's farm: developer console. Type "help".${D.on ? "" : ' Dev mode is off: type "dev on".'}`, "dim");
      input.focus({ preventScroll: true });   // (right away: the next key typed is the console's)
      setTimeout(() => { if (D.isOpen && document.activeElement !== input) input.focus({ preventScroll: true }); }, 0);
    }
    function close() {
      if (!D.isOpen) return;
      D.isOpen = false; el.hidden = true; game.devOpen = false; hint.textContent = ""; D.tab = null;
      game.input?.clear?.();
      try { host?.focus?.({ preventScroll: true }); } catch { /* */ }
    }
    const isOurs = (t) => el.contains(t);
    // (a capture listener on window, added before the game's and Dayspring's: ~ opens it; while it's open nothing reaches the game)
    function onKey(e) {
      if (D.isOpen) {
        if (isOurs(e.target)) return;   // (the input handles its own keys)
        if (e.code === "Escape" || e.code === "Backquote") { e.preventDefault(); e.stopImmediatePropagation(); if (e.type === "keydown") close(); return; }
        e.preventDefault(); e.stopImmediatePropagation(); if (e.type === "keydown") input.focus({ preventScroll: true }); return;
      }
      if (e.code !== "Backquote" || e.type !== "keydown" || e.ctrlKey || e.altKey || e.metaKey) return;
      if (!game.focused && !(host && host.contains(document.activeElement))) return;
      if (e.target?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (root.dsPip?.menu?.isOpen) return;
      e.preventDefault(); e.stopImmediatePropagation(); open();
    }
    current = { onKey };   // (the window listener below, added when this file loads: before the game's and Dayspring's own)
    // (clicks on the picture while it's open: back to the command line, the game doesn't get them)
    host?.addEventListener("pointerdown", (e) => { if (D.isOpen && !isOurs(e.target)) { e.preventDefault(); e.stopPropagation(); input.focus({ preventScroll: true }); } }, true);
    input.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.code === "Escape" || (e.code === "Backquote" && !input.value)) { e.preventDefault(); close(); return; }
      if (e.code === "Backquote") { e.preventDefault(); close(); return; }
      if (e.key === "Enter") { e.preventDefault(); const line = input.value; input.value = ""; D.tab = null; hint.textContent = ""; submit(line); return; }
      if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault(); if (!D.hist.length) return;
        D.hi = e.key === "ArrowUp" ? (D.hi < 0 ? D.hist.length - 1 : Math.max(0, D.hi - 1)) : D.hi < 0 ? -1 : D.hi + 1;
        if (D.hi >= D.hist.length) D.hi = -1;
        input.value = D.hi < 0 ? "" : D.hist[D.hi]; input.setSelectionRange(input.value.length, input.value.length); return;
      }
      if (e.key === "Tab") { e.preventDefault(); complete(e.shiftKey ? -1 : 1); return; }
      D.tab = null;
    });
    input.addEventListener("keyup", (e) => e.stopPropagation());
    input.addEventListener("input", () => { D.tab = null; showHint(); });

    function submit(line) {
      const s = line.trim(); if (!s) return;
      if (D.hist[D.hist.length - 1] !== s) { D.hist.push(s); while (D.hist.length > MAX_HIST) D.hist.shift(); ls.set(HIST_KEY, D.hist); }
      D.hi = -1;
      print("> " + s, "cmd");
      for (const r of run(s)) print(r.t, r.c);
    }

    // ---- the commands
    const C = {};
    const cmd = (names, o) => { for (const n of names.split(" ")) C[n] = { ...o, name: names.split(" ")[0] }; };
    const ok = (t) => ({ t, c: "ok" }), err = (t) => ({ t, c: "err" }), dim = (t) => ({ t, c: "dim" }), sv = (t) => ({ t: t + SAVES, c: "save" });
    const num = (s) => (s != null && s !== "" && Number.isFinite(Number(s)) ? Number(s) : null);
    const feet = () => { const v = P?.Controller?.DV?.[pc.dir] ?? [0, 1]; return { x: pc.x + v[0] * 14, y: pc.y + v[1] * 8 + 6 }; };
    const nameOf = (e) => `#${e.id} ${e.name}`;
    const fmtE = (e) => `${String(e.id).padStart(5)}  ${e.name}  [${e.typeName}${e.key !== e.name ? " · " + e.key : ""}${e.spawn ? "" : e.type === "yarn" && !e.obtainable ? " · not yet obtainable" : ""}${e.note && !(e.type === "yarn") ? " · " + e.note : ""}${e.live === false ? " · not loaded" : ""}${e.unsynced ? " · id not synced yet" : ""}]`;
    const INV = () => V.Inventory?.ITEMS ?? {};

    // "50 arrows", "arrows 50", "moonsteel yarn 5", "hat 1 red~twotone", "#1003 4"
    function parseThing(args, { types = null } = {}) {
      let a = [...args], count = null;
      if (a.length > 1 && num(a[0]) != null && !/^#/.test(a[0])) { const e0 = R?.resolve(a.slice(1).join(" ")); if (e0 && (!types || types.includes(e0.type))) { count = num(a[0]); a = a.slice(1); } }
      if (!a.length) return { err: "which one? (an id or a name: try find)" };
      for (let n = a.length; n >= 1; n--) {
        const e = R?.resolve(a.slice(0, n).join(" "));
        if (!e || (types && !types.includes(e.type))) continue;
        const rest = a.slice(n); let variant = null;
        for (const r of rest) { if (count == null && num(r) != null) count = num(r); else if (r === "--keep") continue; else variant = variant ? variant + "~" + r : r; }
        return { e, count: count ?? 1, variant, keep: rest.includes("--keep") };
      }
      const hits = R?.search(a.join(" "), 5) ?? [];
      return { err: `nothing called "${a.join(" ")}"` + (hits.length ? `. Did you mean: ${hits.map((h) => `${h.key} (#${h.id})`).join(", ")}?` : "") };
    }
    // the satchel's kind for an entry + a variant ("red twotone" → "hat~red~twotone"; feathers keep the bird as meta)
    function kindFor(e, variant) {
      if (!variant) return { kind: e.key };
      const v = String(variant).replace(/[\s/-]+/g, "~").toLowerCase();
      if (e.key === "feather") return { kind: "feather", meta: { species: v } };
      const vs = R.variants(e) ?? [];
      const hit = vs.find((x) => x.toLowerCase() === v) ?? vs.find((x) => x.toLowerCase().startsWith(v + "~")) ?? vs.find((x) => x.toLowerCase().startsWith(v));
      if (!hit) return { err: `${e.name} has no variant "${variant}"` + (vs.length ? ` (try: ${vs.slice(0, 8).join(", ")}${vs.length > 8 ? ", …" : ""})` : " (it has none)") };
      return { kind: e.key + "~" + hit };
    }
    function drop(kind, n, meta) {
      const at = feet(); let made = 0;
      if (kind === "gold") { const o = game.dropItem ? game.dropItem("gold", at.x, at.y, { amount: n }) : inv.spawn("gold", at.x, at.y); if (n > 1 && o) { o.amount = n; o.title = `Gold coins ×${n}`; } return 1; }
      const k = Math.min(n, 20);
      for (let i = 0; i < k; i++) {
        const x = at.x + (i % 5) * 7 - 14, y = at.y + Math.floor(i / 5) * 6;
        const o = game.dropItem ? game.dropItem(kind, x, y) : inv.spawn(kind, x, y);
        if (o && meta?.species) o.species = meta.species;
        if (o) made++;
      }
      return made;
    }
    const needDev = (c) => !["help", "dev", "clear"].includes(c.name);

    cmd("help ?", { help: "help [command] — every command, or one in detail", run(a) {
      if (a[0] && C[a[0]]) { const c = C[a[0]]; return [ok(c.help), ...(c.more ? c.more.split("\n").map(dim) : [])]; }
      const seen = new Set(), lines = [];
      for (const c of Object.values(C)) if (!seen.has(c.name)) { seen.add(c.name); lines.push(dim("  " + c.help)); }
      return [ok(`Commands (dev mode ${D.on ? "is on" : "is OFF: only help and dev on work"}). ~ or Esc closes. Tab completes, ↑↓ history.`), ...lines, dim("Ids: items 1000s · wearables 2000s · weapons 3000s · yarns 4000s · furniture 5000s · characters 6000s (spawned 6900s) · world 7000s · scenes 8000s · sounds 9000s · voices 10000s")];
    } });
    cmd("dev", { help: "dev on | off — dev mode (saved in this browser)", run(a) {
      if (a[0] === "on" || a[0] === "off") { D.on = a[0] === "on"; ls.set(DEV_KEY, D.on); syncMode(); if (!D.on) { D.god = false; } return [ok(`Dev mode ${D.on ? "ON: every command works; ids show in the tooltips and over spawned characters" : "off"}.`)]; }
      return [dim(`dev mode is ${D.on ? "on" : "off"} (dev on / dev off)`)];
    } });
    cmd("clear cls", { help: "clear — empty this window  ·  clear satchel — empty Pip's satchel", run(a) {
      if (a[0] === "satchel" || a[0] === "pockets" || a[0] === "inventory") {
        if (!D.on) return [err('dev mode is off: type "dev on" first')];
        for (const s of inv.slots) if (s && (INV()[s.kind]?.weapon || INV()[s.kind]?.equip)) game.arms?.release?.(s.kind);
        inv.slots.fill(null); ls.set("pip-village-pockets", inv.slots); inv.render?.();
        return [sv("The satchel is empty.")];
      }
      out.textContent = ""; return [];
    } });
    cmd("find search", { help: "find <text> — search everything: id, name, type", run(a) {
      if (!a.length) return [err("find what?")];
      const hits = R.search(a.join(" "), 40);
      return hits.length ? [ok(`${hits.length}${hits.length === 40 ? "+" : ""} found:`), ...hits.map((e) => dim(fmtE(e)))] : [err("nothing found")];
    } });
    cmd("list", { help: "list <item|wearable|weapon|yarn|furniture|npc|world|scene|sound|voice> — the whole catalogue of a type", run(a) {
      const t = { items: "item", wearables: "wearable", weapons: "weapon", yarns: "yarn", npcs: "npc", characters: "npc", character: "npc", scenes: "scene", cutscenes: "scene", sounds: "sound", voices: "voice" }[a[0]] ?? a[0];
      if (!R.RANGES[t]) return [err("list which type? " + Object.keys(R.RANGES).join(" | "))];
      const l = R.list(t); return [ok(`${l.length} ${t}:`), ...l.map((e) => dim(fmtE(e)))];
    } });
    cmd("spawn", { help: "spawn <id|name> [count] [variant] [--keep] — an item at Pip's feet, or a character (a 2nd Biscuit, birds, worms…)", more: "spawn 1007 · spawn moonsteel yarn 3 · spawn hat red twotone · spawn feather 5 robin · spawn biscuit 2 · spawn patches --keep (kept next time)", run(a) {
      const p = parseThing(a); if (p.err) return [err(p.err)];
      const { e } = p;
      if (e.spawn === "npc") {
        if (!SP) return [err("spawning characters isn't loaded (dev-spawn.js)")];
        const r = SP.spawn(e.key, p.count, { variant: p.variant, keep: p.keep });
        if (typeof r === "string") return [r.startsWith("no ") || r.includes("can't") ? err(r) : ok(r)];
        return [ok(`Spawned ${r.length} × ${e.name}: ${r.map((n) => "#" + n.sid).join(" ")}${p.keep ? " (kept: they'll be back next time)" : " (gone on reload; --keep keeps them)"}`)];
      }
      if (e.spawn === "world") {
        const at = feet(), o = world.add({ kind: e.key === "dummy" ? "dummy" : e.key, x: at.x, y: at.y + 10 });
        return [ok(`${e.name} at Pip's feet (${o.id}; it goes away on reload)`)];
      }
      if (e.spawn !== "item") return [err(`${nameOf(e)} can't be spawned${e.type === "scene" ? ` (play it: scene ${e.key})` : e.type === "sound" || e.type === "voice" ? ` (play ${e.id})` : e.type === "world" ? ` (go there: tp ${e.key})` : e.note ? ` (${e.note})` : ""}`)];
      const k = kindFor(e, p.variant); if (k.err) return [err(k.err)];
      V.Inventory.ensure?.(k.kind);
      const n = Math.max(1, Math.min(999, p.count | 0)), made = drop(k.kind, n, k.meta);
      return [ok(`${made === n || k.kind === "gold" ? n : made + " (of " + n + ")"} × ${nameOf(e)}${k.kind !== e.key ? " (" + k.kind.split("~").slice(1).join(" ") + ")" : k.meta?.species ? " (" + k.meta.species + ")" : ""} at Pip's feet`)];
    } });
    cmd("give", { help: "give <id|name> [count] [variant] — straight into the satchel (what doesn't fit lands at his feet)", more: "give 50 arrows · give gold 100 · give 2002", run(a) {
      const p = parseThing(a, { types: ["item", "wearable", "weapon", "yarn"] }); if (p.err) return [err(p.err)];
      const { e } = p; if (e.spawn !== "item") return [err(`${nameOf(e)} can't be given${e.note ? " (" + e.note + ")" : ""}`)];
      const k = kindFor(e, p.variant); if (k.err) return [err(k.err)];
      V.Inventory.ensure?.(k.kind);
      const n = Math.max(1, Math.min(9999, p.count | 0)), got = inv.add(k.kind, n, k.meta ?? null), left = n - got;
      const dropped = left > 0 ? drop(k.kind, left, k.meta) : 0;
      return [sv(`${got} × ${nameOf(e)} into the satchel${left > 0 ? `; ${left} didn't fit (${dropped === left || k.kind === "gold" ? "at his feet" : dropped + " dropped at his feet"})` : ""}`)];
    } });
    cmd("wear equip", { help: "wear <id|name> [variant] — put it on Pip (clothes, armor) or into his hand (a weapon)", run(a) {
      const p = parseThing(a, { types: ["wearable", "weapon", "item"] }); if (p.err) return [err(p.err)];
      const { e } = p;
      if (e.type === "weapon") { if (!game.arms?.has?.(e.key)) inv.add(e.key, 1); game.arms?.equip?.(e.key, true); return [sv(`${e.name} in his hand`)]; }
      const k = kindFor(e, p.variant); if (k.err) return [err(k.err)];
      if (!V.Wardrobe?.ITEMS?.[k.kind] && !INV()[k.kind]?.wear) return [err(`${nameOf(e)} isn't something to wear`)];
      V.Inventory.ensure?.(k.kind);
      if (game.wardrobe?.isWorn?.(k.kind)) return [dim("he's wearing it already")];
      inv.add(k.kind, 1); const i = inv.slots.findIndex((s) => s?.kind === k.kind);
      if (!(i >= 0 && inv.wearFrom?.(i))) { game.wardrobe?.own?.(k.kind); game.wardrobe?.wear?.(k.kind); game.onWear?.(); inv.render?.(); }
      return [sv(`Pip is wearing ${e.name}${k.kind !== e.key ? " (" + k.kind.split("~").slice(1).join(" ") + ")" : ""}`)];
    } });
    // ---- Pip's bars
    const bar = (stat, field, label) => (a) => {
      const max = pc.stats[stat]; const v = a[0] === "max" || a[0] == null ? max : num(a[0]);
      if (v == null) return [err(`${label} <n|max>`)];
      pc[field] = clamp(v, 0, max); if (field === "stam") pc.exhausted = false; if (field === "mp") D.manaShown = true;
      return [ok(`${label}: ${Math.round(pc[field])} / ${max}`)];
    };
    const barMax = (stat, field, label) => (a) => { const v = num(a[0]); if (v == null || v <= 0) return [err(`max${label.toLowerCase()} <n>`)]; pc.stats[stat] = v; pc[field] = Math.min(pc[field], v); if (field === "mp") D.manaShown = true; return [ok(`max ${label}: ${v} (until reload)`)]; };
    cmd("heal", { help: "heal — full HP and stamina", run() { pc.heal?.(1e6); pc.stam = pc.stats.staminaMax; pc.exhausted = false; return [ok("All better!")]; } });
    cmd("hp", { help: "hp <n|max>", run: bar("hpMax", "hp", "HP") });
    cmd("maxhp", { help: "maxhp <n>", run: barMax("hpMax", "hp", "HP") });
    cmd("stamina stam", { help: "stamina [n|max] — refill (or set) stamina", run: bar("staminaMax", "stam", "Stamina") });
    cmd("maxstamina", { help: "maxstamina <n>", run: barMax("staminaMax", "stam", "Stamina") });
    cmd("mana mp", { help: "mana <n|max> — Pip's mana (no mana bar in the HUD for now: showmana)", run: bar("mpMax", "mp", "Mana") });
    cmd("showmana", { help: "showmana on|off — the HUD's mana bar (off until later in the game: game.showMana)", run(a) { game.showMana = a[0] ? a[0] === "on" : !game.showMana; return [ok(`Mana bar ${game.showMana ? "shown (in dev mode, or once mana is used)" : "hidden"}`)]; } });
    cmd("maxmana", { help: "maxmana <n>", run: barMax("mpMax", "mp", "Mana") });
    cmd("tip tips", { help: "tip [id|next|list|reset|on|off] — a tip banner now (tips.js, game.tips)", run(a) {
      const T = game.tips; if (!T) return [err("tips.js isn't loaded")];
      const s = (a[0] ?? "next").toLowerCase();
      if (s === "list") return T.list().map((x) => (x.seen ? dim : ok)(`${x.id}${x.ok ? "" : " (not yet)"}: ${x.text}`));
      if (s === "reset") { T.reset(); return [ok("Every tip is new again")]; }
      if (s === "on" || s === "off") { T.setOn(s === "on"); return [ok(`Tips ${s}`)]; }
      close(); const shown = T.show(s === "next" ? null : a[0], { force: true });
      return shown ? [ok(`Tip: ${shown.text}`)] : [err("no such tip (tip list)")];
    } });
    cmd("god", { help: "god on|off — no stamina drain, no damage", run(a) { D.god = a[0] ? a[0] === "on" : !D.god; return [ok(`God mode ${D.god ? "on" : "off"}`)]; } });
    // ---- seeing Pip behind things (shared/village-seethrough.js): the mode, the peek window's options, per-object overrides
    cmd("see", { help: "see [peek|fade|outline|off] · see size|soft|who <v> · see obj <id> <auto|peek|fade|outline|never> · see stats — seeing Pip behind things", more: "see peek · see size large · see soft hazy · see who all · see obj house never · see obj tree2 auto", run(a) {
      const ST = V.SeeThrough; if (!ST) return [err("the see-through system isn't loaded")];
      const K = { size: "peekSize", soft: "peekSoft", who: "peekWho" };
      if (ST.MODES.includes(a[0])) { game.setSetting("treeView", a[0]); return [ok(`Behind things: ${a[0]}`)]; }
      if (K[a[0]] && a[1]) { game.setSetting(K[a[0]], a[1]); return [ok(`${a[0]}: ${ST.settings(game)[a[0]]}`)]; }
      if (a[0] === "obj" && a[1]) return [ok(`${a[1]}: ${ST.override(a[1], a[2] ?? undefined) ?? "auto"}`)];
      if (a[0] === "stats") return [dim(JSON.stringify({ ...ST.stats, open: ST.peek() }))];
      const S = ST.settings(game); return [ok(`mode ${S.mode} · size ${S.size} · soft ${S.soft} · who ${S.who} · reveal ${S.reveal}`)];
    } });
    // ---- the character sheet (game.progress, gifts.js)
    const PR = () => game.progress;
    const ATTRS = ["str", "dex", "int", "wis", "con", "cha"], CLASSES = ["warrior", "mage", "cleric", "ranger", "rogue", "bard"];
    cmd("xp", { help: "xp <n> — add XP (level-ups and all)", run(a) { const n = num(a[0]); if (!PR()) return [err("no character sheet")]; if (!n || n <= 0) return [err("xp <n> (n > 0)")]; PR().add(n, "dev console"); return [sv(`+${n} XP: level ${PR().level}, ${PR().xp} XP`)]; } });
    cmd("level lvl", { help: "level <n> — set Pip's level (1–99)", run(a) {
      const pr = PR(), n = num(a[0]); if (!pr) return [err("no character sheet")]; if (!n || n < 1) return [err("level <1–99>")];
      const lv = clamp(Math.round(n), 1, 99); let xp = 0; for (let l = 1; l < lv; l++) xp += pr.xpToNext(l);
      if (xp > pr.xp) pr.add(xp - pr.xp, "dev console"); else { pr.xp = xp; pr.level = pr.levelInfo().level; pr.save?.(); }
      return [sv(`Level ${pr.level} (${pr.xp} XP)`)];
    } });
    cmd("stat attr", { help: "stat <str|dex|int|wis|con|cha> <n>", run(a) { const pr = PR(), k = (a[0] ?? "").slice(0, 3).toLowerCase(), n = num(a[1]); if (!pr || !ATTRS.includes(k) || n == null) return [err("stat <" + ATTRS.join("|") + "> <n>")]; pr.stats[k] = Math.round(n); pr.save?.(); return [sv(`${k.toUpperCase()} ${pr.stats[k]}`)]; } });
    cmd("class", { help: "class <warrior|mage|cleric|ranger|rogue|bard|none>", run(a) { const pr = PR(), c = (a[0] ?? "").toLowerCase(); if (!pr || !(CLASSES.includes(c) || c === "none")) return [err("class <" + CLASSES.join("|") + "|none>")]; pr.class = c === "none" ? null : c; pr.save?.(); return [sv(`Class: ${pr.class ?? "none"}`)]; } });
    cmd("skillpoints sp", { help: "skillpoints <n>", run(a) { const pr = PR(), n = num(a[0]); if (!pr || n == null) return [err("skillpoints <n>")]; pr.skillPoints = Math.max(0, Math.round(n)); pr.save?.(); return [sv(`Skill points: ${pr.skillPoints}`)]; } });
    const setSkill = (what, n) => {
      if (what === "sword") { game.swordSkill = clamp(n, 0, 10); const st = game.swordStats?.(); return ok(`Sword skill ${game.swordSkill}/10: a swing costs ${st ? Math.round(st.cost) : "?"} stamina (until reload)`); }
      if (what === "bow") { if (!game.bow) return err("no bow"); game.bow.skill = clamp(n, 0, 10); game.bow.refreshStats?.(); const s = game.bow.stats; return ok(`Bow skill ${game.bow.skill}/10: range ${Math.round(s.range)}, speed ${Math.round(s.speed)}, spread ${s.spread.toFixed(1)} (until reload)`); }
      const k = what.slice(0, 3); if (ATTRS.includes(k) && PR()) { PR().stats[k] = Math.round(n); PR().save?.(); return { t: `${k.toUpperCase()} ${PR().stats[k]}` + SAVES, c: "save" }; }
      return err("skill <sword|bow|" + ATTRS.join("|") + "> <level>");
    };
    cmd("skill", { help: "skill <sword|bow|str…cha> <level> — sword and bow 0–10", run(a) { const n = num(a[1]); if (n == null) return [err("skill <name> <level>")]; return [setSkill((a[0] ?? "").toLowerCase(), n)]; } });
    cmd("swordskill", { help: "swordskill <0–10> — game.swordStats(skill)", run(a) { const n = num(a[0]); return n == null ? [err("swordskill <0–10>")] : [setSkill("sword", n)]; } });
    cmd("bowskill", { help: "bowskill <0–10> — bow.stats", run(a) { const n = num(a[0]); return n == null ? [err("bowskill <0–10>")] : [setSkill("bow", n)]; } });
    cmd("skills sheet", { help: "skills — Pip's character sheet", run() {
      const pr = PR(); if (!pr) return [err("no character sheet")];
      const li = pr.levelInfo(); const sw = game.swordStats?.();
      return [ok(`Level ${pr.level} · ${pr.xp} XP (${li.into}/${li.need} to the next) · skill points ${pr.skillPoints} · class ${pr.class ?? "none"}`),
        dim(ATTRS.map((k) => `${k.toUpperCase()} ${pr.stats[k]}`).join("  ")),
        dim(`HP ${Math.round(pc.hp)}/${pc.stats.hpMax} · stamina ${Math.round(pc.stam)}/${pc.stats.staminaMax} · mana ${Math.round(pc.mp ?? 0)}/${pc.stats.mpMax}`),
        dim(`sword skill ${game.swordSkill ?? 0} (swing ${sw ? Math.round(sw.cost) : "?"} stamina) · bow skill ${game.bow?.skill ?? 0}`)];
    } });
    cmd("gold", { help: "gold <n> — set the gold coins in the satchel", run(a) {
      const n = num(a[0]); if (n == null || n < 0) return [err("gold <n>")];
      for (let i = 0; i < inv.slots.length; i++) if (inv.slots[i]?.kind === "gold") inv.slots[i] = null;
      const got = n ? inv.add("gold", Math.round(n)) : (inv.render?.(), ls.set("pip-village-pockets", inv.slots), 0);
      return [sv(`${got} gold coins in the satchel`)];
    } });
    // ---- the sky
    const NAMED = { dawn: 6.5, day: 12, dusk: 19.25, night: 23 };
    const hourNow = () => vil.clock?.hourShown?.() ?? (() => { const m = vil.clock?.st?.mode; return typeof m === "number" ? m : NAMED[m] ?? vil.clock?.hourNow?.() ?? 12; })();
    const fmtH = (h) => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.round((h - H) * 60) % 60; return `${String(H).padStart(2, "0")}:${String(M).padStart(2, "0")}`; };
    // (game days, shared/village-time.js: a time you give MOVES the game day there and it carries on; "hold" keeps it still.
    // Real time: a time you give holds still until time auto, as before)
    const CK = () => vil.clock, gameOn = () => Boolean(CK()?.isGame?.());
    const setH = (h, word = "") => { if (gameOn()) { vil.setSky("auto"); CK().setHour(h); CK().snap?.(); return [ok(`It's ${fmtH(h)}${word} (game day goes on)`)]; } vil.setSky(h); return [ok(`It's ${fmtH(h)}${word} (held until time auto)`)]; };
    cmd("time", { help: "time <dawn|day|dusk|night|HH:MM|+2h|-30m|auto|freeze|hold HH:MM|mode real|game|len 15|18|20|speed n>", more: "Real time: a time you set holds still until time auto; freeze holds it where it is now. Game days: a time you set moves the game day there and it runs on (hold HH:MM keeps it still); len = minutes per game day; speed n runs game days n× faster (testing; not saved). A story episode holds the time while it runs (episode end lets it go).", run(a) {
      const s = (a[0] ?? "").toLowerCase(), T = game.time;
      const what = () => { const t = T?.get?.(); return `${t?.kind === "game" ? `game days (${t.len} min${t.speed !== 1 ? `, ×${t.speed}` : ""})` : "real time"}${t?.episode ? `, held by an episode at ${fmtH(t.episode.hour)}` : ""}`; };
      if (!s) return [dim(`It's ${fmtH(hourNow())} (${vil.clock?.st?.phase ?? "?"}, sky: ${vil.clock?.st?.mode ?? "?"}; ${what()})`)];
      if (s === "mode") { const k = (a[1] ?? "").toLowerCase(); if (!["real", "game"].includes(k) || !T) return [err("time mode real|game")]; T.set({ kind: k }); return [sv(`Time: ${what()}`)]; }
      if (s === "len" || s === "length") { const n = num(a[1]); if (!T || ![15, 18, 20].includes(n)) return [err("time len 15|18|20")]; T.set({ len: n }); return [sv(`A game day is ${n} minutes`)]; }
      if (s === "speed") { const n = num(a[1]); if (!T || !(n > 0)) return [err("time speed <n> (1 = normal)")]; T.speed(n); return [ok(`Game days ×${T.speed(n)}${gameOn() ? "" : " (on when game days are)"}: a day takes ${(T.get().len / n * 60).toFixed(0)} s`)]; }
      if (s === "auto" || s === "unfreeze" || s === "real") { vil.setSky("auto"); return [ok(gameOn() ? "The game day runs" : "The real time and sky")]; }
      if (s === "freeze") { vil.setSky(Math.round(hourNow() * 4) / 4); return [ok(`Frozen at ${fmtH(hourNow())}`)]; }
      if (s === "hold") { const m2 = (a[1] ?? "").match(/^(\d{1,2})(?::(\d{2}))?$/); if (!m2) return [err("time hold HH:MM")]; const h = (+m2[1] % 24) + (+(m2[2] ?? 0)) / 60; vil.setSky(h); return [ok(`Held at ${fmtH(h)} until time auto`)]; }
      if (NAMED[s] != null) { if (gameOn()) return setH(NAMED[s], ` (${s})`); vil.setSky(s); return [ok(`It's ${s}`)]; }
      let m = s.match(/^([+-])(\d+(?:\.\d+)?)(h|m)?$/);
      if (m) { const d = (+m[2]) * (m[3] === "m" ? 1 / 60 : 1) * (m[1] === "-" ? -1 : 1); const h = (((hourNow() + d) % 24) + 24) % 24; if (gameOn()) { vil.setSky("auto"); CK().setHour(h, d > 0); CK().snap?.(); return [ok(`It's ${fmtH(h)} (game day goes on)`)]; } vil.setSky(h); return [ok(`It's ${fmtH(h)}`)]; }
      m = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
      if (m) { let H = +m[1]; if (m[3] === "pm" && H < 12) H += 12; if (m[3] === "am" && H === 12) H = 0; const h = (H % 24) + (+(m[2] ?? 0)) / 60; return setH(h); }
      return [err("time <dawn|day|dusk|night|HH:MM|auto|+2h|freeze|hold HH:MM|mode real|game|len n|speed n>")];
    } });
    // story episodes (shared/village-episodes.js): an episode holds the time of day for its whole length
    cmd("episode ep", { help: "episode <list|start <id>|beat <id>|end>", more: "While an episode runs it holds the time (both time settings) and no bedtime/morning starts on its own; its beats move it.", run(a) {
      const E = game.episodes; if (!E) return [err("no episodes here")];
      const s = (a[0] ?? "").toLowerCase();
      if (!s) { const st = E.state(); return [dim(st.id ? `Episode: ${st.name} · beat ${st.beat} (${fmtH(st.hour ?? 0)})` : `No episode running (done: ${st.done.join(", ") || "none"})`)]; }
      if (s === "list") return E.list().map((e) => dim(`${e.n}. ${e.id} — ${e.name}${e.active ? " (running)" : e.done ? " (done)" : ""}: ${e.beats.join(" → ")}`));
      if (s === "start") { const id = a[1] ?? "1"; return E.start(id) ? [sv(`Episode ${E.state().name} started`)] : [err("episode start <id> (try episode list)")]; }
      if (s === "beat") { if (!a[1]) return [err("episode beat <id>")]; return E.beat(a[1], { force: true }) ? [sv(E.active() ? `Beat ${a[1]}` : "That was the last beat: the episode is over")] : [err("no such beat in the running episode (episode list)")]; }
      if (s === "end") return E.end("dev") ? [sv("Episode over: the time setting runs again")] : [err("no episode running")];
      return [err("episode <list|start <id>|beat <id>|end>")];
    } });
    // the weather: any kind, and how strong (an override the weather system eases to)
    const WK = () => Object.keys(vil.weather?.KINDS ?? V.Weather?.KINDS ?? {});
    const wx = vil.weather;
    if (wx && !wx._dev) {
      const upd = wx.update; wx._dev = true;
      wx.update = function (dt) { const st = upd.call(this, dt); const o = D.wx; if (o && st) { const k = 1 - Math.exp(-dt * 3); for (const f of ["clouds", "rain", "snow", "wind", "fog"]) if (o[f] != null) st[f] += (o[f] - st[f]) * k; } return st; };
    }
    cmd("weather wx", { help: "weather <clear|cloudy|rain|drizzle|storm|snow|windy|fog|auto> [0–1 how strong]", run(a) {
      const k = (a[0] ?? "").toLowerCase(), n = num(a[1]);
      if (!k) return [dim(`Weather: ${wx?.st?.label} (rain ${wx?.st?.rain?.toFixed(2)}, wind ${wx?.st?.wind?.toFixed(2)}, mode ${wx?.st?.mode})`)];
      if (k === "auto" || k === "live") { vil.setWeather("auto"); D.wx = null; return [ok("The real weather")]; }
      const kind = k === "heavy" ? "storm" : k;
      if (!WK().includes(kind)) return [err("weather <" + WK().join("|") + "|auto> [0–1]")];
      vil.setWeather(kind);
      const f = { rain: "rain", drizzle: "rain", storm: "rain", snow: "snow", fog: "fog", windy: "wind", cloudy: "clouds", partly: "clouds", clear: "clouds" }[kind];
      D.wx = n != null ? { ...(D.wx?.wind != null ? { wind: D.wx.wind } : {}), [f]: clamp(n, 0, 1) } : D.wx?.wind != null ? { wind: D.wx.wind } : null;
      return [ok(`${wx?.KINDS?.[kind]?.label ?? kind}${n != null ? ` at ${clamp(n, 0, 1)}` : ""}`)];
    } });
    cmd("wind", { help: "wind <0–1|auto> — how windy", run(a) { const s = a[0], n = num(s); if (s === "auto") { if (D.wx) delete D.wx.wind; return [ok("The wind is its own again")]; } if (n == null) return [err("wind <0–1|auto>")]; D.wx = { ...(D.wx ?? {}), wind: clamp(n, 0, 1) }; return [ok(`Wind ${clamp(n, 0, 1)}`)]; } });
    cmd("speed", { help: "speed <n> — how fast the family's day goes (1 = normal)", run(a) { const n = num(a[0]); if (n == null || n <= 0) return [dim(`speed ${vil.speed}`)]; vil.speed = clamp(n, 0.1, 50); return [ok(`World speed ×${vil.speed}`)]; } });
    // ---- teleport
    cmd("tp teleport goto", { help: "tp <x> <y> | tp <place|character|id> — porch, door, garden, spotGold, mom, cellar, #6901…", run(a) {
      if (num(a[0]) != null && num(a[1]) != null) { pc.x = num(a[0]); pc.y = num(a[1]); pc.vx = pc.vy = 0; return [ok(`Pip at ${pc.x}, ${pc.y}`)]; }
      const q = a.join(" "); if (!q) return [err("tp <x> <y> | tp <place>")];
      const sid = num(q.replace(/^#/, ""));
      const ex = sid != null && SP?.list().find((n) => n.sid === sid); if (ex) return go(ex.x, ex.y + 10, `#${sid}`);
      // the house (shared/village-house.js): inside, upstairs, any room by its id or name; outside
      const H = game.house;
      if (/^(out|outside|outdoors)$/i.test(q)) { if (!H?.inside) return [dim("Pip's outside already")]; H.debug?.out?.(); return [ok("Pip is outside, by the door")]; }
      if (H?.FLOORS && H.debug?.go) {
        const ql = q.toLowerCase().replace(/^the /, ""), want = /^(in|inside|indoors|downstairs)$/.test(ql) ? [0, null] : /^(up|upstairs)$/.test(ql) ? [1, null] : /^(cellar|basement|down cellar|root cellar)$/.test(ql) && H.FLOORS[2] ? [2, null] : null;
        let room = null, floor = want?.[0] ?? null;
        if (!want) for (const [fi, F] of H.FLOORS.entries?.() ?? Object.entries(H.FLOORS)) { const r = (F.rooms ?? []).find((r) => r.id.toLowerCase() === ql || r.label?.toLowerCase().replace(/^the /, "") === ql); if (r) { room = r; floor = +fi; break; } }
        if (floor != null) {
          const F = H.FLOORS[floor], foot = floor === 2 && !room ? F.spots?.foot : null, r = room ?? (floor === 1 ? F.rooms.find((x) => x.id === "landing") : floor === 2 ? F.rooms[0] : F.rooms.find((x) => x.id === "frontHall")) ?? F.rooms[0];
          if (foot) H.debug.go(2, foot.x, foot.y); else H.debug.go(floor, Math.round((r.x0 + r.x1) / 2), Math.round((r.y0 + r.y1) / 2));
          return [ok(`Pip is in ${r.label ?? r.id}${floor === 1 ? " (upstairs)" : floor === 2 ? " (down the cellar steps)" : ""}`)];
        }
      } else if (/^(in|inside|indoors|upstairs|up)$/i.test(q)) return [err("the inside of the house isn't in the game yet")];
      const e = R.resolve(q) ?? R.resolve("spot " + q) ?? R.search(q, 1)[0];
      if (!e) return [err(`no place called "${q}"`)];
      if (e.type === "npc") { const n = vil.npcs[e.key]; if (!n) return [err(`${e.name} isn't here`)]; if (!n.visible || n.inside) return [err(`${e.name} is ${n.inside ? "indoors" : "out of sight"} right now`)]; return go(n.x + 14, n.y + 6, e.name); }
      const p = e.at?.(game); if (!p) return [err(`${e.name}: nowhere to go${e.note ? " (" + e.note + ")" : ""}`)];
      return go(p.x, p.y + (e.key.startsWith("spot") ? 0 : 6), e.name);
    } });
    function go(x, y, what) { if (game.special) game.endSpecial?.(); if (game.house?.inside) game.house.debug?.out?.(); pc.x = x; pc.y = y; pc.vx = pc.vy = 0; pc.state = "idle"; pc.anim = "idle"; vil.collide?.(pc, 3); return [ok(`Pip at ${what} (${Math.round(pc.x)}, ${Math.round(pc.y)})`)]; }
    // ---- the family
    const said = (r, fallback) => [r == null || r === true ? ok(fallback) : typeof r === "string" ? ok(r) : r === false ? err("couldn't (busy, or not now)") : ok(fallback)];
    cmd("quest quests", { help: "quest list | journal | start|advance|finish|reset|state <id> | step <id> <step id>  (quests and Pip's journal, L: creator C14)", run(a) { return game.quests ? game.quests.cmd(a, { ok, err, dim }) : [err("the quests aren't running")]; } });
    cmd("npc", { help: "npc <name> <action> — npc grandpip banjo waltz · npc spawn|list|tp|schedule <cast member> · npc mom knit · npc grandpip tummy · npc patches lap · npc soot roof · npc mom say Hi!", more: "grandpip: banjo [theme|waltz|breakdown] [in] · tummy · read · indoors · walk · pipe · doze · quilt · cheer\nmom: knit [porch] · drink · snack · chat · laundry · feed · gift · supper · pie\npatches: standoff · lap · lapIn · yarnIn · sootSill · in · out · yarn · stalk\nsoot: <where> [now] (vil.debugSoot) · stray\nany: say <text> · any moment id (scene list)", run(a) {
      if (game.cast?.handles?.(a)) return game.cast.cmd(a, { ok, err, dim, sv });   // (the cast, creator C11: npc spawn|despawn|list|tp|schedule|talk|gift|rel <id>)
      const who = (a[0] ?? "").toLowerCase().replace(/^grand ?pip$/, "grandpip"), act = (a[1] ?? "").toLowerCase(), rest = a.slice(2);
      if (!vil.npcs[who]) return [err("npc <" + Object.keys(vil.npcs).join("|") + "> <action>")];
      if (!act) { const n = vil.npcs[who]; return [dim(`${who}: ${n.act} at ${Math.round(n.x)}, ${Math.round(n.y)}${n.inside ? " (inside)" : ""}${n.visible ? "" : " (out of sight)"} · job ${n.jobName ?? "?"}${n.sceneBy ? " · scene " + n.sceneBy : ""}`)]; }
      if (act === "say") { vil.say?.(who, a.slice(2).join(" ") || "Hello!", "happy"); return [ok(`${who} says it`)]; }
      if (who === "grandpip") {
        if (act === "banjo" || act === "play" || act === "song") { const song = ["theme", "waltz", "breakdown"].includes(rest[0]) ? rest[0] : "theme"; return said(vil.debugBanjo?.(song, rest.includes("in") || rest.includes("inside")), `GrandPip plays the ${song}`); }
        if (act === "tummy") return said(vil.debugTummy?.(), "GrandPip's tummy is about to rumble");
        if (act === "read") return said(vil.debugRead?.(rest[0]), "GrandPip will read");
        if (act === "indoors" || act === "in") return said(vil.debugIndoors?.(), "GrandPip goes in");
      }
      if (who === "mom" && act === "knit") return said(vil.debugKnit?.(!rest.includes("porch")), "Mom will knit");
      if (who === "patches" && ["standoff", "lap", "lapin", "yarnin", "sootsill", "in", "out"].includes(act)) return said(vil.debugCats?.({ lapin: "lapIn", yarnin: "yarnIn", sootsill: "sootSill" }[act] ?? act, rest[0]), `Patches: ${act}`);
      if (who === "soot" && act !== "stray") return said(vil.debugSoot?.(act, rest.includes("now")), `Soot: ${act}`);
      const mid = { stray: "stray", yarn: "yarn", stalk: "stalk", pie: "pie", supper: "supper", feed: "feed", bone: "leg", leg: "leg" }[act] ?? act;
      if (vil.moments?.some((m) => m.id === mid)) return said(vil.trigger(mid), `▶ ${vil.moments.find((m) => m.id === mid).label}`);
      return [err(`${who} doesn't know "${act}" (help npc)`)];
    } });
    // data cutscenes (creator C22, shared/village-scene-player.js): scene list | play <id> [from <step>] | stop | skip |
    // step [<id>] | state | freeze on|off | validate [<id>|all] | log
    const SCENE_SUBS = ["play", "stop", "skip", "step", "state", "freeze", "validate", "log"];
    function sceneCmd(a) {
      const S = game.scenes, sub = (a[0] ?? "").toLowerCase();
      if (!S) return [err("the scene player isn't loaded")];
      const pickId = (s) => { const q = String(s ?? "").toLowerCase(); return S.list().find((d) => d.id === q || d.id === "cs_" + q || d.name.toLowerCase() === q)?.id ?? null; };
      switch (sub) {
        case "play": { const id = pickId(a[1]); if (!id) return [err("scene play <id> [from <step>] (scene list)")]; const from = a[2] === "from" ? a[3] : null; close(); const okp = S.play(id, { from, prio: 3 }); return okp ? [ok(`▶ ${id}${from ? " from " + from : ""} (Esc skips)`)] : [err(`${id} can't play: ${S.busy ?? "busy"}`)]; }
        case "stop": return S.stop() ? [ok("Stopped (no outcomes)")] : [dim("No cutscene playing")];
        case "skip": return S.skip() ? [ok("Skipped (its outcomes applied)")] : [dim("No cutscene playing (or it can't be skipped)")];
        case "step": { if (S.playing) { const at = S.step(); return [ok(`One step on (from ${at}): scene step again for the next, scene freeze off to run on`)]; } const id = pickId(a[1]); if (!id) return [err("scene step <id> (plays it one step at a time)")]; close(); return S.play(id, { step: true, prio: 3 }) ? [ok(`▶ ${id}, one step at a time: scene step for the next`)] : [err(`${id} can't play: ${S.busy ?? "busy"}`)]; }
        case "state": { const st = S.state(); return st ? [ok(JSON.stringify(st))] : [dim("No cutscene playing" + (S.lastResult ? " · last: " + JSON.stringify(S.lastResult) : ""))]; }
        case "freeze": return [ok(`Frozen: ${S.freeze(a[1] !== "off")}`)];
        case "log": return S.log.slice(-15).map((l) => (l.lvl === "warn" ? err : dim)(`${l.t}s ${l.m}`));
        case "validate": {
          const ids = !a[1] || a[1] === "all" ? S.list().map((d) => d.id) : [pickId(a[1])].filter(Boolean);
          if (!ids.length) return [err("scene validate [<id>|all]")];
          const out = [];
          for (const id of ids) { const r = S.validate(id), e = r.filter((q) => q.level === "error"); out.push((e.length ? err : ok)(`${id}: ${e.length} error(s), ${r.length - e.length} warning(s)`)); for (const q of r.slice(0, 12)) out.push((q.level === "error" ? err : dim)(`   ${q.path}: ${q.msg}`)); }
          return out;
        }
      }
      return null;
    }
    cmd("action actions", { help: "action [list | play <id> [pip|mom|grandpip] | info <id>] — the Action Studio's actions (creator C17)", more: "Actions are made in the creator suite's Actions workspace (Alt+0) and saved to assets/actions/. play: Pip plays it like any of his moves (T switches the style while it plays); Mom or GrandPip play it as their act.", run(a) {
      const A = V.Actions; if (!A) return [err("shared/village-actions.js isn't loaded")];
      const sub = (a[0] ?? "list").toLowerCase(), L = A.list();
      if (sub === "list") return L.length ? L.map((x) => dim(`${x.id}  ${x.name}  [${x.who} · ${x.frames} frames · ${(x.ms / 1000).toFixed(2)} s${x.loop ? " · loops" : ""}]`)) : [dim("no actions yet: make one in the creator suite's Actions workspace (Alt+0)")];
      const q = (sub === "play" || sub === "info" ? a[1] : a[0]) ?? "", who = ((sub === "play" ? a[2] : a[1]) ?? "pip").toLowerCase();
      const hit = L.find((x) => x.id === q) ?? L.find((x) => x.name.toLowerCase() === q.toLowerCase()) ?? L.find((x) => x.id.includes(q.toLowerCase()) && q);
      if (!hit) return [err(`no action "${q}"` + (L.length ? ` (try: ${L.slice(0, 6).map((x) => x.id).join(", ")})` : ""))];
      if (sub === "info") { const x = A.get(hit.id); return [ok(`${x.name} (${x.id})`), dim(`${x.frames.length} frames · ${(hit.ms / 1000).toFixed(2)} s · ${x.loop ? "loops" : "once"} · made for ${x.who} · 2D: ${x.map2d?.pip || "idle"} / ${x.map2d?.npc || "stand"}`), dim("events: " + (x.frames.map((f, i) => (f.ev ? `${i + 1}:${f.ev}` : "")).filter(Boolean).join(" ") || "none"))]; }
      const r = A.play(hit.id, who, game); return [r.ok ? ok(r.msg) : err(r.msg)];
    } });
    cmd("group groups", { help: "group [list | play <id> [role=who …] [heading=E] [now] | info <id> | stop] — group actions, 2–6 actors together (creator C18)", more: "Made in the creator suite's Action Studio (Alt+0 → Group), saved to assets/scenes/. play: the actors walk to their spots round Pip, play it together (both styles: T switches mid-play) and are let go; stand-ins appear just for it. Cast real actors with role=who (pip, mom, grandpip, stand-in:child|adult|elder); heading turns the whole group (S as made); now: everyone put on their spot at once instead of walking there. It plays as a one-step cutscene, so bedtime and the morning win.", run(a) {
      const GS = V.GroupScenes; if (!GS) return [err("shared/village-group-scenes.js isn't loaded")];
      const sub = (a[0] ?? "list").toLowerCase(), L = GS.list();
      if (sub === "list") return L.length ? L.map((x) => dim(`${x.id}  ${x.name}  [${x.roles.join(", ")} · ${x.frames} frames · ${(x.ms / 1000).toFixed(2)} s${x.loop ? " · loops" : ""}]`)) : [dim("no group actions yet: make one in the creator suite's Action Studio (Alt+0 → Group)")];
      if (sub === "stop") { game.scenes?.skip?.(); return [ok("stopped (skipped to its end)")]; }
      const q = (sub === "play" || sub === "info" ? a[1] : a[0]) ?? "";
      const hit = L.find((x) => x.id === q) ?? L.find((x) => x.name.toLowerCase() === q.toLowerCase()) ?? L.find((x) => q && x.id.includes(q.toLowerCase()));
      if (!hit) return [err(`no group action "${q}"` + (L.length ? ` (try: ${L.slice(0, 6).map((x) => x.id).join(", ")})` : ""))];
      const x = GS.get(hit.id);
      if (sub === "info") return [ok(`${x.name} (${x.id})`), dim(`${x.frames.length} frames · ${(hit.ms / 1000).toFixed(2)} s · ${x.loop ? "loops" : "once"} · roles: ${x.roles.map((r) => r.role + " (" + r.who + ")").join(", ")}`), dim("contacts: " + (x.contacts.map((k) => `${k.name} f${k.from + 1}-${k.to + 1}`).join(", ") || "none"))];
      const cast = {}; let heading = "S";
      let walk = true; for (const w of (sub === "play" ? a.slice(2) : a.slice(1))) { if (w === "now" || w === "cut") { walk = false; continue; } const [k, v] = String(w).split("="); if (!v) continue; if (k === "heading") heading = v.toUpperCase(); else cast[k] = v.toLowerCase(); }
      if (!game.scenes?.add) return [err("the scene player isn't running")];
      const doc = { format: "pip-cutscene", v: 1, id: "cs_group_" + x.id, name: "Group action: " + x.name, cast: [], steps: [{ id: "s1", do: "group", anim: x.id, cast, heading, walk, timeout: 10 }] };
      game.scenes.add(doc);
      const r = game.scenes.play(doc.id, { replay: true });
      return r === false ? [err("can't play it now: " + (game.scenes.busy ?? "the stage is busy"))] : [ok(`playing “${x.name}”${Object.keys(cast).length ? " with " + Object.entries(cast).map(([k, v]) => k + "=" + v).join(" ") : ""} (heading ${heading})`)];
    } });
    cmd("interact interactions ix", { help: "interact [list | play <use> [pip|mom|grandpip] | info <use> | give <object>] — character + object interactions (creator C19)", more: "Made in the creator suite's Action Studio (Alt+0 → Objects…), saved to assets/interactions/. play: Pip (or Mom, GrandPip) plays it with the object in hand, drawn with it in both styles (T switches mid-play); give: the object into Pip's hand (the yo-yo: give yoyo), then its idle fidgets come up while he holds it, X plays its use and J / click its combat moves.", run(a) {
      const IX = V.Interactions; if (!IX) return [err("shared/village-interactions.js isn't loaded")];
      const sub = (a[0] ?? "list").toLowerCase(), L = IX.list();
      if (sub === "list") return L.length ? L.map((x) => dim(`${x.id}  ${x.name}  [${x.object} · ${x.context} · ${x.frames} frames · ${(x.ms / 1000).toFixed(2)} s${x.loop ? " · loops" : ""}]`)) : [dim("no interactions yet: make some in the creator suite's Action Studio (Alt+0 → Objects…)")];
      if (sub === "give") { const k = a[1] ?? "yoyo", inv = game.inv; if (!V.Inventory?.ITEMS?.[k]) return [err(`no item "${k}"`)]; if (!inv.slots.some((s) => s?.kind === k)) inv.add(k, 1); const j = inv.slots.findIndex((s) => s?.kind === k); if (j >= 0 && j < (V.Inventory.HOT ?? 6)) inv.setHot(j); return [ok(`the ${k} is in Pip's hand (${IX.usesFor(k).length} interaction(s): ${IX.usesFor(k).map((u) => u.context).join(", ") || "none"})`)]; }
      const q = (sub === "play" || sub === "info" ? a[1] : a[0]) ?? "", who = ((sub === "play" ? a[2] : a[1]) ?? "pip").toLowerCase();
      const hit = L.find((x) => x.id === q) ?? L.find((x) => x.name.toLowerCase() === q.toLowerCase()) ?? L.find((x) => q && x.id.includes(q.toLowerCase()));
      if (!hit) return [err(`no interaction "${q}"` + (L.length ? ` (try: ${L.slice(0, 6).map((x) => x.id).join(", ")})` : ""))];
      if (sub === "info") { const x = IX.use(hit.id), u = x.use; return [ok(`${u.name} (${u.id}) · the ${x.set.object}, ${u.context}`), dim(`${u.frames.length} frames · ${(hit.ms / 1000).toFixed(2)} s · ${u.loop ? "loops" : "once"} · made for ${x.set.who}`), dim("events: " + (u.frames.map((f, i) => (f.ev?.length ? `${i + 1}:${f.ev.join("+")}` : "")).filter(Boolean).join(" ") || "none")), ...(u.context === "combat" ? [dim("as an attack: " + JSON.stringify(IX.combatOf(x.set.object, u)))] : [])]; }
      const r = IX.play(hit.id, who, game); return [r.ok ? ok(r.msg) : err(r.msg)];
    } });
    cmd("scene moment", { help: "scene <id|name> — any moment (pie, banjo, laundry…), cutscene or GrandPip song: scene list · data cutscenes: scene play|stop|skip|step|state|validate", more: "scene list · scene play cs_demo_mom_lamp [from s5] · scene stop (no outcomes) · scene skip (outcomes applied) · scene step <id> (one step at a time; scene step again for the next) · scene state · scene freeze on|off · scene validate [<id>|all] · scene log", run(a) {
      if (SCENE_SUBS.includes((a[0] ?? "").toLowerCase())) return sceneCmd(a);
      if (!a.length || a[0] === "list") return [ok("Cutscenes (data: assets/cutscenes, scene play <id>):"), ...(game.scenes?.list?.() ?? []).map((d) => dim(`  ${d.id} — ${d.name}${d.test ? " (test)" : ""} · ${d.steps} steps${d.replay ? " · replayable" : ""}`)), ok("Scenes:"), ...R.list("scene").map((e) => dim(fmtE(e)))];
      if (game.scenes?.get?.(a[0])) return sceneCmd(["play", a[0], ...a.slice(1)]);
      return playScene(a.join(" "));
    } });
    cmd("cutscene cs", { help: "cutscene <sword|letter|bedroomStorm|morning> — through the save-safe replays player", run(a) {
      if (!a.length) return [ok("Cutscenes:"), ...(game.replays?.list?.() ?? []).map((c) => dim(`  ${c.id} — ${c.name}`))];
      const id = a.join(" "), c = (game.replays?.list?.() ?? []).find((x) => x.id.toLowerCase() === id.toLowerCase().replace(/^cutscene:/, ""));
      if (c) return playCut(c.id);
      return playScene(id);
    } });
    function playCut(id) {
      if (!game.replays) return [err("the replays player isn't loaded")];
      close();
      const okk = game.replays.play(id);
      return okk ? [ok(`▶ ${id} (a replay: your game isn't changed; Esc or Stop ends it)`)] : [err(game.replays.busy ?? "that one can't play right now")];
    }
    function playScene(q) {
      let e = R.resolve(q); if (!e || e.type !== "scene") e = R.byKey("scene", "moment:" + q) ?? R.byKey("scene", "cutscene:" + q) ?? R.byKey("scene", "song:" + q) ?? R.search(q, 5).find((x) => x.type === "scene");
      if (!e || e.type !== "scene") return [err(`no scene "${q}" (scene list)`)];
      const [kind, id] = e.key.split(":");
      if (kind === "cutscene") return playCut(id);
      if (kind === "song") return said(vil.debugBanjo?.(id), `GrandPip plays the ${id}`);
      const r = vil.trigger(id); return [typeof r === "string" ? dim(r) : ok(`▶ ${e.name}`)];
    }
    // ---- the story and its things
    cmd("treasure", { help: "treasure deliver <gold|steel|relic> · treasure reset · treasure dig · treasure reveal <id>", run(a) {
      const T = game.treasure?.debug; if (!T) return [err("treasure.js isn't loaded")];
      const s = a[0], id = a[1];
      if (s === "deliver" && ["gold", "steel", "relic"].includes(id)) { T.deliver(id); return [sv(`A bird is bringing the ${id} map`)]; }
      if (s === "reveal" && ["gold", "steel", "relic"].includes(id)) { T.reveal(id); return [sv(`The ${id} chest pops up at Pip's feet`)]; }
      if (s === "dig") { T.dig(); return [ok("Digging")]; }
      if (s === "reset") { T.reset(); return [sv("Treasure progress cleared: reload the page for it to start over (reload)")]; }
      return [err("treasure deliver <gold|steel|relic> | reveal <id> | dig | reset")];
    } });
    cmd("story", { help: "story reset · story letter · story strike · story break · story fix · story morning", run(a) {
      const S = game.story; if (!S) return [err("letter.js isn't loaded")];
      const s = a[0];
      if (s === "reset") { try { S.replayReset?.(); S.debugFix?.(); } catch (e) { console.warn(e); } ls.del("pip-village-story"); try { game.after?.debug?.reset?.(); } catch { /* */ } return [sv("The letter, the storm and the morning after can happen again (reload for a clean start)")]; }
      const f = { letter: S.debugRead, read: S.debugRead, strike: S.debugStrike, break: S.debugBreak, fix: S.debugFix, rain: S.debugRain, morning: S.debugMorningAfter }[s];
      if (!f) return [err("story reset|letter|strike|break|fix|rain|morning")];
      close(); const r = f.call(S, {}); return [r === false ? err("not now") : sv(`story ${s}`)];
    } });
    const TL = () => game.tailor;
    cmd("basket", { help: "basket add <yarn> <n> — yarn into Mom's basket · basket — what's in it", run(a) {
      const T = TL(); if (!T?.bk) return [err("tailoring.js isn't loaded")];
      if (a[0] !== "add") return [dim("Mom's basket: " + (Object.entries(T.bk.yarn ?? {}).filter(([, n]) => n > 0).map(([k, n]) => `${k} ×${n}`).join(", ") || "empty"))];
      const p = parseThing(a.slice(1), { types: ["yarn", "item"] }); if (p.err) return [err(p.err)];
      if (!T.YARNS?.[p.e.key]) return [err(`${p.e.name} isn't a yarn Mom can use${p.e.type === "yarn" && !p.e.obtainable ? " (not yet obtainable)" : ""}`)];
      const n = Math.max(1, Math.min(999, p.count | 0)); T.bk.yarn[p.e.key] = (T.bk.yarn[p.e.key] ?? 0) + n; ls.set("pip-village-basket", T.bk);
      return [sv(`${n} × ${p.e.name} in Mom's basket (${T.bk.yarn[p.e.key]})`)];
    } });
    cmd("needles", { help: "needles <1–6|wooden|fine|bone|steel|moonsteel|enchanted> — Mom's needles", run(a) {
      const T = TL(), N = V.Tailoring?.NEEDLES ?? []; if (!T?.st) return [err("tailoring.js isn't loaded")];
      const q = (a[0] ?? "").toLowerCase(); const t = num(q) ?? N.find((x) => x.key === q)?.tier;
      if (!t || t < 1 || t > N.length) return [dim(`Mom has ${T.needleTier?.()?.name ?? "?"} (tier ${T.st.needles}). needles <1–${N.length}|${N.map((x) => x.key).join("|")}>`)];
      T.st.needles = t; ls.set("pip-village-tailor", T.st); return [sv(`Mom has ${N[t - 1].name}`)];
    } });
    cmd("mannequin", { help: "mannequin open", run() { if (!game.mannequin?.open) return [err("mannequin.js isn't loaded")]; close(); game.mannequin.open(); return [ok("The mannequin")]; } });
    cmd("chest", { help: "chest open [id] — Pip's chest (storage.js)", run(a) { const S = game.storage; if (!S?.open) return [err("the chest isn't in this build yet (storage.js)")]; close(); S.open(a[1] ?? "pipChest"); return [ok("Pip's chest")]; } });
    cmd("reset", { help: "reset game — erase this browser's saved game (type it twice, or reset game yes)", run(a) {
      if (a[0] !== "game") return [err("reset game")];
      if (a[1] !== "yes" && performance.now() > D.armReset) { D.armReset = performance.now() + 10000; return [err("This erases Pip's saved game in this browser (pockets, story, treasure, Mom's basket…). Type it again within 10 s to do it.")]; }
      D.armReset = 0;
      const keep = /^pip-village-(style|volume|muted|music|settings|location)$/;
      try { for (const k of Object.keys(localStorage)) if (k.startsWith("pip-village-") && !keep.test(k)) localStorage.removeItem(k); } catch { /* */ }
      setTimeout(() => location.reload(), 400);
      return [sv("Erased. Starting over…")];
    } });
    cmd("save", { help: "save [1|2|3|auto] · save load <slot> · save list · save test <name> — saves v2 (shared/village-save.js): a slot, the save list, or a named test save from here", run(a) {
      const S = game.saves; if (!S) return [err("village-save.js isn't loaded")];
      if (!a[0] || a[0] === "list") return [ok("Saves:"), ...S.list().map((r) => { const d = S.describe(r); return dim(`  ${r.slot}: ${d.title} · ${d.line}${d.when ? " · " + d.when : ""}`); })];
      if (a[0] === "test") { S.testSave(a.slice(1).join(" ")).then((r) => console.info("pip: test save", r)); return [sv(`Making the test save "${a.slice(1).join(" ")}"… (tools/creator/tests/saves/)`)]; }
      if (a[0] === "load") { if (!a[1]) return [err("save load <1|2|3|auto|update|undo|newgame|import>")]; close(); S.load(a[1]).then((r) => { if (!r.ok) console.warn("pip:", r.why); }); return [sv(`Loading ${S.label(a[1])}…`)]; }
      S.saveTo(a[0], { force: a[1] === "force" }).then((r) => console.info("pip: save", r)); return [sv(`Saving to ${S.label(a[0])}…`)];
    } });
    cmd("reload", { help: "reload — reload the page", run() { setTimeout(() => location.reload(), 200); return [ok("Reloading…")]; } });
    // ---- spawned characters
    cmd("despawn", { help: "despawn <id|name|all> — remove spawned characters", run(a) { if (!SP) return [err("no spawned characters")]; const w = a[0] ?? "all"; const e = num(w.replace(/^#/, "")) ?? (R.resolve(w)?.key ?? w); const n = SP.despawn(e); return [ok(`${n} gone`)]; } });
    cmd("npcs", { help: "npcs — the family, and every spawned character, and where they are", run() {
      const L = Object.values(vil.npcs).map((n) => dim(`  ${(R.byKey("npc", n.id)?.id ?? "")} ${n.id}: ${n.act} at ${Math.round(n.x)}, ${Math.round(n.y)}${n.inside ? " (inside)" : n.visible ? "" : " (away)"}`));
      const X = (SP?.list() ?? []).map((n) => dim(`  #${n.sid} ${n.id} (spawned${n.keep ? ", kept" : ""}): ${n.act} at ${Math.round(n.x)}, ${Math.round(n.y)}`));
      return [ok("The family:"), ...L, ok(`Spawned: ${X.length}/${SP?.CAP ?? 0}`), ...X];
    } });
    // ---- sounds
    cmd("play", { help: "play <sound|voice id or name> — hear it", run(a) {
      const p = parseThing(a, { types: ["sound", "voice"] }); if (p.err) return [err(p.err)];
      const A = game.audio; A?.unlock?.();
      if (p.e.type === "voice") {
        const v = p.e.name.match(/^(\w+): "(.*)"$/); const who = p.e.key.split(".")[0];
        const r = A?.clips?.say?.(who, v?.[2] ?? "", { x: pc.x, y: pc.y }); return [r ? ok(`▶ ${p.e.name}`) : err("couldn't play it (sound not unlocked yet, or no clip)")];
      }
      const raw = A?.raw?.(), b = raw?.buffer?.(p.e.key);
      if (!b) return [err("not loaded yet (click the game once, or it has no recording)")];
      const s = raw.ctx.createBufferSource(); s.buffer = b; s.connect(raw.front); s.start(); return [ok(`▶ ${p.e.name}`)];
    } });
    // ---- the frame time, the caches, the log
    const FT = new Float32Array(240); let fi = 0, fN = 0, lastNow = 0;
    let fpsEl = null, fpsT = 0;
    cmd("fps", { help: "fps — toggle a frame-time overlay", run() { D.fpsOn = !D.fpsOn; if (D.fpsOn && !fpsEl) { fpsEl = document.createElement("div"); fpsEl.className = "dc-fps"; overlay.appendChild(fpsEl); } if (fpsEl) fpsEl.hidden = !D.fpsOn; return [ok(`fps overlay ${D.fpsOn ? "on" : "off"}`)]; } });
    const frameStats = () => { const n = Math.min(fN, FT.length); if (!n) return null; let s = 0, mx = 0, slow = 0; for (let i = 0; i < n; i++) { s += FT[i]; mx = Math.max(mx, FT[i]); if (FT[i] > 33) slow++; } const avg = s / n; return { fps: 1000 / avg, avg, max: mx, slow, n }; };
    cmd("perf", { help: "perf — the sprite caches (Pip.Caches.stats()) and frame stats", run() {
      const f = frameStats(), lines = [ok(f ? `frames: ${f.fps.toFixed(1)} fps · avg ${f.avg.toFixed(1)} ms · worst ${f.max.toFixed(1)} ms · ${f.slow} slow (>33 ms) of the last ${f.n}` : "frames: measuring…")];
      try { const s = P?.Caches?.stats?.(); if (s) lines.push(dim("caches: " + JSON.stringify(s))); } catch (e) { lines.push(err(String(e))); }
      lines.push(dim(`world things ${world.all().length} · particles ${vil.parts?.length ?? 0} · critters ${vil.critters?.length ?? 0} · spawned ${SP?.list().length ?? 0} · style ${game.style}`));
      if (performance.memory) lines.push(dim(`JS heap ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)} MB`));
      return lines;
    } });
    cmd("log", { help: "log [n] — the farm's recent log lines", run(a) { const n = clamp(num(a[0]) ?? 15, 1, 100); const l = (vil.log ?? []).slice(-n); return l.length ? l.map((x) => dim(`  ${typeof x.t === "number" ? x.t.toFixed(0).padStart(5) + "s " : ""}${x.m ?? x}`)) : [dim("(nothing yet)")]; } });
    // the map editor (a dev tool: tools/map-editor/, its own server on :4797; nothing of it is in the game)
    cmd("editor", { help: "editor — open the map editor on this building and floor (needs: node tools/map-editor/serve.mjs)", run() {
      const base = "http://localhost:4797", fl = game.house?.inside ? game.house.floor : 0;
      fetch(base + "/api/ping").then((r) => r.json()).then((j) => { if (j?.name !== "pip-map-editor") throw new Error("not the editor"); window.open(base + "/tools/map-editor/?building=farmhouse&floor=" + fl, "pip-map-editor"); print("The map editor is open in a new window.", "ok"); })
        .catch(() => print("The map editor's server isn't running. Start it: node tools/map-editor/serve.mjs (or double-click tools/map-editor/Pip Map Editor.cmd)", "err"));
      return [dim("Looking for the map editor on :4797…")];
    } });
    // the farmhouse from its data file (tools/map-editor/PLAN.md P1 / P13: the only path; shared/village-building-run.js)
    cmd("building", { help: "building — the house's building data: its floors, stairs, containers, lamps, the painted variants", run() {
      const BR = V.BuildingRun; if (!BR) return [err("shared/village-building-run.js isn't loaded")];
      const s = BR.stats(), out = [s.mode === "data" ? ok(`Playing: ${s.test ? "test play (the editor's draft)" : "buildings/farmhouse.json"} · compiled in ${s.ms} ms`) : err(`No building: ${s.why ?? "the data didn't compile"}`)];
      out.push(dim(`floors ${s.floors.join(", ") || "—"} · stairs ${s.stairs.join(", ") || "none"} · containers ${s.containers.join(", ") || "none"} · lamps ${s.lamps.join(", ") || "none"} · variants ${s.caches.variants.names} (${s.caches.variants.n} painted, ${s.caches.variants.mb} MB)`));
      if (s.kept) out.push(dim(`from the shipped farmhouse (test play): ${s.keptWhat.join(", ")}`));
      if (s.skipped.length) out.push(dim(`skipped: ${s.skipped.join(", ")}`));
      return out;
    } });
    cmd("where pos", { help: "where — Pip's position", run() { return [ok(`Pip at ${Math.round(pc.x)}, ${Math.round(pc.y)} facing ${pc.dir}${pc.inside ? " (inside)" : ""}`)]; } });

    // (commands other files add: Village.DevCommands = [fn(cmd, { ok, err, dim, game })]; creator C36's hit / breakables / repair)
    for (const ext of V.DevCommands ?? []) { try { ext(cmd, { ok, err, dim, game }); } catch (e) { console.warn("dev console: a command set didn't load", e); } }
    function run(line) {
      const parts = line.trim().split(/\s+/), name = (parts.shift() ?? "").toLowerCase(), c = C[name];
      if (!c) { const near = Object.keys(C).filter((k) => k.startsWith(name.slice(0, 2))).slice(0, 5); return [err(`unknown command "${name}"${near.length ? ` (${near.join(", ")}?)` : ""} — help lists them`)]; }
      if (needDev(c) && !D.on && !(c.name === "clear" && !parts[0])) return [err('Dev mode is off: type "dev on" first.')];
      try { return c.run(parts, line) ?? []; } catch (e) { console.error(e); return [err("that went wrong: " + (e?.message ?? e))]; }
    }

    // ---- Tab: command names, then names / ids of things
    const ENTITY = new Set(["spawn", "give", "wear", "equip", "find", "search", "tp", "teleport", "goto", "scene", "moment", "cutscene", "cs", "play", "despawn"]);
    function candidates(text) {
      const m = text.match(/^(\S*)$/);
      if (m) return Object.keys(C).filter((k) => k.startsWith(m[1].toLowerCase())).sort().map((k) => k + " ");
      const [c0, ...rest] = text.split(/\s+/), c = c0.toLowerCase(), tail = rest.join(" "), head = text.slice(0, text.length - tail.length);
      const SUB = { dev: ["on", "off"], god: ["on", "off"], time: ["dawn", "day", "dusk", "night", "auto", "freeze", "unfreeze", "+1h", "+2h"], weather: WK().concat("auto"), wx: WK().concat("auto"), npc: Object.keys(vil.npcs), treasure: ["deliver", "reset", "dig", "reveal"], story: ["reset", "letter", "strike", "break", "fix", "morning"], basket: ["add"], clear: ["satchel"], class: [...CLASSES, "none"], stat: ATTRS, skill: ["sword", "bow", ...ATTRS], list: Object.keys(R.RANGES), mannequin: ["open"], chest: ["open"], reset: ["game"], needles: (V.Tailoring?.NEEDLES ?? []).map((n) => n.key) };
      if (c === "npc" && rest.length >= 2) { const acts = { grandpip: ["banjo", "tummy", "read", "indoors", "walk", "pipe", "doze", "quilt", "cheer", "say"], mom: ["knit", "drink", "snack", "chat", "laundry", "feed", "gift", "supper", "say"], patches: ["standoff", "lap", "lapIn", "yarnIn", "sootSill", "in", "out", "yarn", "stalk"], soot: ["stray"], biscuit: ["feed", "bone", "say"] }[rest[0].toLowerCase()] ?? []; const last = rest[rest.length - 1].toLowerCase(), pre = text.slice(0, text.length - last.length); if (rest.length === 2) return acts.filter((x) => x.toLowerCase().startsWith(last)).map((x) => pre + x + " "); if (rest[1] === "banjo") return ["theme", "waltz", "breakdown"].filter((x) => x.startsWith(last)).map((x) => pre + x); return []; }
      if (SUB[c] && rest.length === 1) return SUB[c].filter((x) => x.toLowerCase().startsWith(tail.toLowerCase())).map((x) => head + x + " ");
      if (c === "basket" && rest[0] === "add" && rest.length >= 2) { const t2 = rest.slice(1).join(" "), h2 = text.slice(0, text.length - t2.length); return R.list("yarn").filter((e) => e.obtainable && (e.key.toLowerCase().startsWith(t2.toLowerCase()) || String(e.id).startsWith(t2))).slice(0, 30).map((e) => h2 + e.key + " "); }
      if (!ENTITY.has(c) || !tail) return [];
      const q = tail.replace(/^\d+\s+/, ""), h = text.slice(0, text.length - q.length), ql = q.toLowerCase();
      const want = c === "play" ? ["sound", "voice"] : ["scene", "moment", "cutscene", "cs"].includes(c) ? ["scene"] : null;
      const pool = R.all().filter((e) => (!want || want.includes(e.type)) && (c === "find" || c === "search" || c === "tp" || c === "teleport" || c === "goto" || want || e.spawn));
      const hits = pool.filter((e) => e.key.toLowerCase().startsWith(ql) || String(e.id).startsWith(ql) || e.name.toLowerCase().startsWith(ql));
      return hits.slice(0, 40).map((e) => h + (String(e.id).startsWith(ql) && /^\d/.test(ql) ? e.id : e.key) + " ");
    }
    function complete(dir) {
      if (!D.tab) { const list = candidates(input.value); if (!list.length) { hint.textContent = "(nothing to complete)"; return; } D.tab = { list, i: dir > 0 ? 0 : list.length - 1 }; }
      else D.tab.i = (D.tab.i + dir + D.tab.list.length) % D.tab.list.length;
      input.value = D.tab.list[D.tab.i]; input.setSelectionRange(input.value.length, input.value.length);
      const L = D.tab.list; hint.textContent = L.length > 1 ? `${D.tab.i + 1}/${L.length}: ` + L.map((s) => s.trim().split(/\s+/).pop()).slice(Math.max(0, D.tab.i - 2), D.tab.i + 8).join("  ") : "";
      if (L.length === 1) D.tab = null;
    }
    function showHint() {
      const v = input.value.trim(); if (!v) { hint.textContent = ""; return; }
      const [c, ...rest] = v.split(/\s+/), cm = C[c.toLowerCase()];
      if (!cm) { const l = Object.keys(C).filter((k) => k.startsWith(c.toLowerCase())); hint.textContent = l.length ? l.slice(0, 12).join("  ") : "unknown command"; return; }
      if (ENTITY.has(c.toLowerCase()) && rest.length) { const p = parseThing(rest); hint.textContent = p.e ? `→ ${fmtE(p.e).trim()}` : cm.help; return; }
      hint.textContent = cm.help;
    }

    // ---- per frame: god mode, the fps meter, the spawned characters (their life and their id tags), the dev tooltips
    const dmg0 = pc.damage;
    pc.damage = (n) => (D.god && D.on ? pc.hp : dmg0.call(pc, n));
    const tags = []; let lastT = game.t, raf = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (lastNow) { FT[fi] = now - lastNow; fi = (fi + 1) % FT.length; fN++; } lastNow = now;
      const dt = Math.max(0, Math.min(0.1, game.t - lastT)); lastT = game.t;
      if (D.god && D.on) { pc.stam = pc.stats.staminaMax; pc.exhausted = false; if (pc.hp < pc.stats.hpMax) pc.hp = pc.stats.hpMax; }
      SP?.tick(dt);
      if (D.fpsOn && fpsEl && now - fpsT > 250) { fpsT = now; const f = frameStats(); fpsEl.textContent = f ? `${f.fps.toFixed(0)} fps\n${f.avg.toFixed(1)} ms avg\n${f.max.toFixed(0)} ms worst` : "…"; }
      // the ids over spawned characters (dev mode)
      const L = SP?.list() ?? [], show = D.on && L.length;
      for (let i = 0; i < Math.max(tags.length, show ? L.length : 0); i++) {
        if (!show || i >= L.length) { if (tags[i]) tags[i].hidden = true; continue; }
        let t = tags[i]; if (!t) { t = tags[i] = document.createElement("b"); t.className = "dc-tag"; overlay.appendChild(t); }
        const n = L[i], s = game.renderer?.toScreen?.(n.x, n.y, Math.round((n.head ?? 30) * 0.8) + 2);
        if (!s) { t.hidden = true; continue; }
        const txt = "#" + n.sid; if (t.textContent !== txt) t.textContent = txt;
        t.hidden = false; t.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px) translate(-50%, -100%)`;
      }
    }
    raf = requestAnimationFrame(frame);
    // the HUD's mana bar: hidden for now (only health and stamina until later in the game: game.showMana, set in game.js);
    // when it's back, in dev mode or once mana has been set or used (render3d / render2d read game.manaOn)
    game.manaOn = () => (Boolean(game.showMana) && (D.on || D.manaShown || (pc.mp != null && pc.mp < pc.stats.mpMax))) || game.settings?.showMana === true;   // (C43: Settings → Mana bar (testing), off by default: O73)
    // tooltips: in dev mode, a thing's id and name are added to its tooltip (the satchel, the hotbar, chests, Mom's basket)
    overlay?.addEventListener("pointerover", (e) => {
      if (!D.on || !R) return;
      const b = e.target.closest?.("[data-i], [data-kind]"); if (!b || b.dataset.dcTip === b.title) return;
      let kind = b.dataset.kind ?? null;
      if (!kind && b.classList.contains("inv-slot") && b.closest(".inv-panel .inv-grid, .inv-bar")) kind = inv.slots[+b.dataset.i]?.kind ?? null;
      const hit = kind ? R.ofKind(kind) : null; if (!hit) return;
      const base = (b.title || "").replace(/^#\d+ [^·]*· /, "");
      b.title = `#${hit.e.id} ${hit.e.name}${hit.variant ? " (" + hit.variant.replace(/~/g, " ") + ")" : ""} · ${base}`; b.dataset.dcTip = b.title;
    });

    const api = { open, close, toggle: () => (D.isOpen ? close() : open()), get isOpen() { return D.isOpen; }, get on() { return D.on; }, run: (line) => run(line).map((r) => r.t), print, el, commands: () => [...new Set(Object.values(C).map((c) => c.name))], stop: () => cancelAnimationFrame(raf) };
    return api;
  }
  V.DevConsole = { install };
})(typeof window !== "undefined" ? window : globalThis);
