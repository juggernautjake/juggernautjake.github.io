// Gathering and crafting, shared by both styles. Materials come from the homestead: feathers the birds drop, sticks
// shaken out of whacked trees, a ball of yarn a cat drags out to play with. Pip combines them in his pockets' Craft
// section: a little kneeling, whittling, tying animation; the first time he ever makes something he leaps up holding
// it over his head and a notification says what he made.
//   Village.Crafting.install(game)  → game.craft (recipes, can(id), make(id), made) · adds materials to the pockets
(function (root) {
  "use strict";
  const V = root.Village, INV = V.Inventory;
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // ---- the new pocket things
  Object.assign(INV.ITEMS, {
    feather: { name: "Feather", stack: 5, lines: ["So soft!", "A bird feather!"], hint: "For arrows (2 feathers + 1 stick). Birds drop them when they're startled or preening." },
    stick: { name: "Stick", stack: 5, lines: ["A good, sturdy stick."], hint: "For a bow (3), arrows (1) or Mom's needles (2). Whack the big trees, or look under them after a breeze." },
    yarn: { name: "Ball of yarn", stack: 5, lines: ["Kitty's yarn!"], hint: "For a bow's string, or for Mom to knit with. The cats drag balls out to play; Mom's basket drops a spare now and then." },
    arrow: { name: "Arrow", stack: 30, lines: ["Pointy end goes that way."], hint: "Shoot them with the bow." },
    bow: { name: "Bow", stack: 1, equip: true, lines: ["My very own bow!"] },
    // clothes (their slot and looks are in wardrobe.js)
    hat: { name: "Knitted hat", stack: 1, wear: "hat", lines: ["Mom made it."] },
    scarf: { name: "Knitted scarf", stack: 1, wear: "scarf", lines: ["So cozy."] },
    sweater: { name: "Knitted sweater", stack: 1, wear: "sweater", lines: ["A little itchy. I like it."] },
    pants: { name: "Knitted pants", stack: 1, wear: "pants", lines: ["Snug!"] },
  });
  const ICONS = {
    stick: { pal: { w: "#b47c46", d: "#7a4a2a", o: "#1d1630", g: "#7fc86d" }, rows: ["........oo.", ".......owo.", "......owdo.", ".....owdo..", "..g.owdo...", "..gowdo....", "..owdo.....", ".owdo......", "owdo.......", "ooo........"] },
    // (yarn: the shared yarn ball painter, shared/yarn-ball.js, via inventory.js)
    arrow: { pal: { w: "#b47c46", m: "#c8ccd8", f: "#ff7a7a", o: "#1d1630" }, rows: ["........oo.", ".......omo.", "......omo..", ".....owo...", "....owo....", "...owo.....", "..owo......", ".ffo.......", "fff........", ".f........."] },
    bow: { pal: { w: "#c08048", d: "#8a5a30", s: "#f6f2e8", o: "#1d1630" }, rows: ["..oo.......", ".owdo......", ".ow.so.....", "ow...so....", "ow....so...", "ow....so...", "ow...so....", ".ow.so.....", ".owdo......", "..oo......."] },
    hat: { pal: { r: "#e65f5f", R: "#b8424a", w: "#ffffff", o: "#1d1630" }, rows: ["....ooo....", "...owwwo...", "....ooo....", "...orrro...", "..orRrRro..", ".orrRrRrro.", ".orRrRrRro.", ".owwwwwwwo.", ".ooooooooo."] },
    scarf: { pal: { b: "#7f9ad6", B: "#5c74b2", w: "#ffffff", o: "#1d1630" }, rows: ["...........", ".ooooooooo.", ".obwbwbwbo.", ".oBBBBBBBo.", ".ooooobBo..", ".....obwo..", ".....oBBo..", ".....owbo..", ".....oooo.."] },
    sweater: { pal: { g: "#7ec88a", G: "#4c9a5a", w: "#ffffff", o: "#1d1630" }, rows: ["..oo...oo..", ".oggo.oggo.", "ogggwwwgggo", "ogGgggggGgo", "oo.ogGgo.oo", "...oggggo..", "...owgwgo..", "...ooooo..."] },
    pants: { pal: { b: "#9a8ad8", B: "#6a5ab0", o: "#1d1630" }, rows: ["..ooooooo..", "..obbbbbo..", "..obbBbbo..", "..obbobbo..", "..obbobbo..", "..oBbobBo..", "..oooooo..."] },
    bundle: { pal: { w: "#b47c46", m: "#c8ccd8", f: "#ff7a7a", o: "#1d1630" }, rows: ["......omom.", ".....owowo.", "....owowo..", "...owowo...", "..owowo....", ".ffoffo....", "fffff......", ".f.f......."] },
  };
  const _icon = INV.iconURL, cache = {};
  INV.iconURL = (kind) => {
    if (!ICONS[kind]) return _icon(kind);
    if (cache[kind]) return cache[kind];
    const ic = ICONS[kind], c = document.createElement("canvas"); c.width = 11; c.height = 10; const g = c.getContext("2d");
    ic.rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== "." && ic.pal[ch]) { g.fillStyle = ic.pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return (cache[kind] = c.toDataURL());
  };
  const RECIPES = [
    { id: "bow", name: "Bow", makes: { kind: "bow", n: 1 }, needs: { stick: 3, yarn: 1 }, icon: "bow", hint: "3 sticks + a ball of yarn" },
    { id: "arrows", name: "Arrows ×3", makes: { kind: "arrow", n: 3 }, needs: { stick: 1, feather: 2 }, icon: "bundle", hint: "1 stick + 2 feathers" },
  ];

  function install(game) {
    const { inv, pc, vil } = game;
    const count = (kind) => inv.slots.reduce((n, s) => n + (s && s.kind === kind ? s.n : 0), 0);
    const made = new Set(store.get("pip-village-crafted", []));
    const craft = { recipes: RECIPES, made, count };
    craft.can = (id) => { const r = RECIPES.find((q) => q.id === id); return Boolean(r) && Object.entries(r.needs).every(([k, n]) => count(k) >= n); };
    function removeAll(kind, n) { for (let i = inv.slots.length - 1; i >= 0 && n > 0; i--) { const s = inv.slots[i]; if (s && s.kind === kind) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (s.sp) s.sp.length = Math.max(0, Math.min(s.sp.length, s.n)); if (!s.n) inv.slots[i] = null; } } }
    craft.make = (id) => {
      const r = RECIPES.find((q) => q.id === id); if (!r || game.busyMove()) return false;
      if (!craft.can(id)) { pc.say(pick(["I need more stuff for that.", "Not enough yet!"]), "sad"); return false; }
      // room for the result? (materials leave first, so there usually is)
      for (const [k, n] of Object.entries(r.needs)) removeAll(k, n);
      inv.close();
      const first = !made.has(id);
      pc.say(first ? pick(["Let's see… a bit of this…", "Ooh, I've got an idea!"]) : pick(["Easy peasy!", "Another one, comin' up!"]), "happy");
      game.doSpecial("craft", { onEvent: (ev) => { if (ev === "whittle") game.audio.sfx("craft", pc); else if (ev === "tie") game.audio.sfx("tsk", pc); else if (ev === "twang") game.audio.sfx("twang", pc); }, onDone: () => {
        const got = inv.add(r.makes.kind, r.makes.n);
        if (got < r.makes.n) { const v = Pip.Controller.DV[pc.dir] ?? [0, 1]; for (let i = got; i < r.makes.n; i++) game.world.add({ kind: r.makes.kind, x: pc.x + v[0] * 12 + i * 3, y: pc.y + v[1] * 8 + 2 }); pc.say("My pockets are full… I'll put it down here.", "neutral"); }
        if (first) {
          made.add(id); store.set("pip-village-crafted", [...made]);
          pc.crafted = r.makes.kind === "arrow" ? "bundle" : r.makes.kind;
          game.doSpecial("celebrate", { onEvent: (ev) => { if (ev === "jump") game.audio.sfx("flex", pc); if (ev === "yay") { game.audio.sfx("sugar", pc); for (let i = 0; i < 12; i++) vil.parts.push({ type: "sparkle", x: pc.x + (Math.random() - 0.5) * 30, y: pc.y, z: 30 + Math.random() * 30, vx: 0, vy: 0, vz: 10, t: 0, life: 0.9, c: pick(["#fff1a8", "#ffd27a", "#c3b4ff"]) }); } }, onDone: () => { pc.crafted = null; } });
          const what = r.id === "bow" ? "a bow" : "arrows";
          pc.say(pick(["I MADE " + what.toUpperCase() + "!", "Look what I made!!", "Woo-hoo! " + what[0].toUpperCase() + what.slice(1) + "!"]), "excited");
          // Mom saw that (out in the yard, not too far off): proud of him (her recorded line, shared/village-voices.js)
          { const mom = vil.npcs?.mom; if (mom?.visible && !mom.inside && Math.hypot(mom.x - pc.x, mom.y - pc.y) < 170) setTimeout(() => { if (mom.visible && !mom.inside) vil.say?.("mom", "I'm so proud of you, sweetie!", "happy"); }, 2400); }
          toast(`✨ New item crafted!`, `${r.name} — added to your pockets`, r.icon);
        } else { game.audio.sfx("pop", pc); toast("Crafted", `${r.name} — into your pockets`, r.icon, true); }
        render();
      } });
      return true;
    };
    // ---- the notification (top of the stage)
    function toast(title, text, icon, quiet = false) {
      const el = document.createElement("div"); el.className = "craft-toast" + (quiet ? " quiet" : "");
      el.innerHTML = `<img src="${INV.iconURL(icon)}" alt=""><div><b>${title}</b><span>${text}</span></div>`;
      game.overlay.appendChild(el); setTimeout(() => el.classList.add("out"), quiet ? 1800 : 3400); setTimeout(() => el.remove(), quiet ? 2300 : 4000);
    }
    // ---- the Craft section in the pockets panel
    const panel = game.overlay.querySelector(".inv-panel");
    const sec = document.createElement("div"); sec.className = "craft"; panel.insertBefore(sec, panel.querySelector(".inv-hint"));
    function render() {
      sec.innerHTML = `<b class="craft-h">Craft</b>` + RECIPES.map((r) => {
        const ok = craft.can(r.id);
        const need = Object.entries(r.needs).map(([k, n]) => `<span class="${count(k) >= n ? "have" : ""}" title="${INV.ITEMS[k]?.name ?? k}: ${count(k)} of ${n}${count(k) < n && WHERE[k] ? " · " + WHERE[k] : ""}"><img src="${INV.iconURL(k)}" alt="">${SHORT[k] ?? k} ${Math.min(count(k), n)}/${n}</span>`).join("");
        const says = `${r.name}: ` + Object.entries(r.needs).map(([k, n]) => `${n} ${n > 1 ? PLURAL[k] ?? k + "s" : (INV.ITEMS[k]?.name ?? k).toLowerCase()} (${Math.min(count(k), n)}/${n})`).join(" + ");
        return `<button type="button" class="craft-r${ok ? " ok" : ""}" data-r="${r.id}" ${ok ? "" : 'aria-disabled="true"'} title="${says}" aria-label="${says}"><img class="craft-i" src="${INV.iconURL(r.icon)}" alt=""><span class="craft-n">${r.name}${made.has(r.id) ? "" : " <em>new</em>"}</span><span class="craft-need">${need}</span></button>`;
      }).join("") + (RECIPES.some((r) => !craft.can(r.id)) ? `<small class="craft-find">Sticks: whack the big trees (or look under them after a breeze) · Feathers: where the birds land · Yarn: the cats, or Mom's basket · Pebbles: glinting in the yard</small>` : "");
    }
    sec.addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (b) craft.make(b.dataset.r); });
    inv.onRender.push(render); render();
    // C in the open pockets crafts the first thing you can make
    const _onKey = inv.onKey;
    inv.onKey = (e) => { if (inv.isOpen && e.type === "keydown" && e.code === "KeyC") { const r = RECIPES.find((q) => craft.can(q.id)); if (r) craft.make(r.id); else pc.say("Nothing I can make yet.", "neutral"); e.preventDefault(); return true; } return _onKey(e); };
    // ---- the supply: everything for a bow and arrows turns up again over time (gently, with caps, so the yard never
    // clutters): a stick blown down under a big tree, a shiny pebble glinting in the yard, a feather from a bird that's
    // landed, and if Pip has no yarn at all for a good while, a cat drags a ball out to play with (vil.trigger("yarn")).
    // All on village time (vil.speed). craft.stats counts what the supply brought.
    const rnd = (a, b) => a + Math.random() * (b - a);
    const ground = (kind) => game.world.all().filter((o) => o.kind === kind && !o.held);
    const sup = { stick: rnd(60, 120), pebble: rnd(150, 260), feather: rnd(90, 150), yarnWait: 0 };
    craft.stats = { stick: 0, pebble: 0, feather: 0, yarn: 0 };
    craft.tick = (dt) => {
      const vdt = dt * (vil.speed ?? 1), L = vil.L, night = vil.house?.night;
      if ((sup.stick -= vdt) <= 0) {
        sup.stick = rnd(90, 170);
        const trees = game.world.all().filter((o) => o.kind === "bigTree");
        if (trees.length && ground("stick").length < 2) {
          const t = pick(trees), st = game.world.add({ kind: "stick", x: t.x + rnd(-16, 16), y: t.y + rnd(4, 14) });
          st.z = rnd(55, 80); st.vz = 0; st.vx = rnd(-8, 8); st.vy = rnd(2, 6); st.falling = true; st.spin = rnd(-6, 6); t.wv = (t.wv ?? 0) + rnd(-1.5, 1.5);
          game.audio.sfx("flutter", t); craft.stats.stick++;
        }
      }
      if ((sup.pebble -= vdt) <= 0) {
        sup.pebble = rnd(200, 340);
        if (ground("pebble").length < 2 && L?.yard) { game.world.add({ kind: "pebble", x: rnd(L.yard.x0 + 20, L.yard.x1 + 100), y: rnd(L.yard.y0 + 10, L.yard.y1 + 50) }); craft.stats.pebble++; }
      }
      if ((sup.feather -= vdt) <= 0) {
        sup.feather = rnd(110, 190);
        if (!ground("feather").length && count("feather") < 4 && !night) {
          const b = pick((vil.critters ?? []).filter((q) => q.kind === "bird" && q.v2 && !q.scripted && (q.state === "ground" || q.state === "perch")));
          if (b && vil.dropFeather) { const n0 = ground("feather").length; vil.dropFeather(b, 1); if (ground("feather").length > n0) craft.stats.feather++; }
        }
      }
      if (ground("yarn").length || count("yarn") || night) sup.yarnWait = 0;
      else if ((sup.yarnWait += vdt) > 360) { sup.yarnWait = 0; if (vil.trigger) { vil.trigger("yarn"); craft.stats.yarn++; } }
    };
    game.craft = craft;
    return craft;
  }
  // what the materials are called on the recipe chips, and where to find them (the chip's tooltip)
  const SHORT = { stick: "sticks", yarn: "yarn", feather: "feathers", pebble: "pebble" };
  const PLURAL = { stick: "sticks", feather: "feathers", yarn: "balls of yarn", pebble: "pebbles" };
  const WHERE = { stick: "whack the big trees, or look under them after a breeze", feather: "birds drop them when startled or preening", yarn: "the cats drag balls out; Mom's basket drops a spare", pebble: "they glint around the yard" };
  const css = `.craft-find{display:block;font:.68rem/1.3 "Rubik",sans-serif;color:#9a90b0;margin-top:2px}
.craft{margin-top:8px;border-top:1px solid #3a3048;padding-top:6px;display:grid;gap:5px}.craft-h{font:700 .9rem "Pixelify Sans",monospace}
.craft-r{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:7px;align-items:center;text-align:left;background:#241c2a;color:#b9b0c8;border:1px solid #3a3048;border-radius:8px;padding:5px 7px;cursor:pointer;font:600 .8rem "Pixelify Sans",monospace}
.craft-r.ok{color:#f1ead9;border-color:#f2b443}.craft-r[aria-disabled]{cursor:default;opacity:.75}
.craft-i{grid-row:span 2;width:24px;image-rendering:pixelated}.craft-n em{font:normal .6rem "Silkscreen",monospace;color:#ffd27a;margin-left:4px}
.craft-need{display:flex;gap:7px;font:.62rem "Silkscreen",monospace}.craft-need span{display:flex;align-items:center;gap:2px;color:#ff9a9a}.craft-need span.have{color:#7ee38b}.craft-need img{width:12px;image-rendering:pixelated}
.craft-toast{position:absolute;left:50%;top:10px;transform:translate(-50%,0);z-index:9;display:flex;gap:9px;align-items:center;background:#fff7e0;color:#2a1c24;border:2px solid #2a1c24;border-radius:10px;padding:7px 12px;box-shadow:0 3px 0 #2a1c24;animation:toastin .5s cubic-bezier(.2,1.6,.4,1);pointer-events:none}
.craft-toast img{width:30px;image-rendering:pixelated}.craft-toast b{display:block;font:700 1rem "Pixelify Sans",monospace}.craft-toast span{font:.8rem "Rubik",sans-serif}
.craft-toast.quiet{padding:4px 10px}.craft-toast.quiet b{font-size:.8rem}.craft-toast.out{opacity:0;transition:opacity .5s}
@keyframes toastin{from{transform:translate(-50%,-30px) scale(.6);opacity:0}}
@media (prefers-reduced-motion:reduce){.craft-toast{animation:none}}`;
  if (root.document && !document.getElementById("craft-css")) { const s = document.createElement("style"); s.id = "craft-css"; s.textContent = css; document.head.appendChild(s); }
  V.Crafting = { install, RECIPES, ICONS };
})(typeof window !== "undefined" ? window : globalThis);
