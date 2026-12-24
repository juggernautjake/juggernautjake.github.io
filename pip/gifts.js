// Gifts for the family, and the character sheet. Owner's words: "in one of the chests we can find a really nice pipe to
// give to GrandPip … GrandPip is happy to get new cool pipes and might give you something in return. Maybe just xp."
//   The Captain's Briar Pipe (pipeBriar) lies in the gold spot's box (treasure.js LOOT). With it picked in the hotbar (or
// carried in his hands) next to someone in GIFTS who'd like it, the dock says "E  Give … to GrandPip": Pip holds it out
// (the shared anim give_<kind>, both styles), GrandPip takes it, turns it over, sniffs the bowl, "Hrmph… now THAT'S a
// pipe.", lights it and puffs big round smoke rings (vil.parts "bigRing"); from then on his pipe is the briar
// (gp.pipeKind: art3d/family-rig.js briarPipe, art2d/npc-art.js PROP.pipeBriar + drawMouthPipe). He keeps the old one.
// His thanks: a butterscotch (Pip eats it: the shared anim eat_butterscotch) and XP.
//   GIFTS  { npcId: { itemKind: { reaction, reward: { xp, treat }, pipe?, once?, future? } } }: a table for later; the
//          pipe collection lists future pipes as data only (no items yet).
//   game.progress  the seed of the character sheet (tools/treasure-spec.md "Stats standard"): { xp, level,
//          xpToNext(level), levelInfo(), stats { str, dex, int, wis, con, cha }, class (null: warrior | ranger | mage |
//          cleric | rogue | bard later), skillPoints, abilities [], add(n, why), on(event, fn) → off }. Events: "xp",
//          "level". Saved in localStorage "pip-village-progress". A level-up gives a skill point and a little moment.
//   Village.Gifts.install(game) → game.gifts { GIFTS, prompts(out), press(), wantsE(), tick(dt), give(id),
//          debug: { pipe(), here(), reset() } }
// Save: localStorage "pip-village-gifts" { given: { npc: { kind: n } }, gp: { pipe, pipes: [] } }
(function (root) {
  "use strict";
  const V = root.Village, P = root.Pip, INV = V?.Inventory;
  if (!V || !INV || !P?.Props || !P?.Anims) return;
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  const KEY = "pip-village-gifts", PKEY = "pip-village-progress";

  // ---------------------------------------------------------------------------------------------- the gift table
  // (future: true — data only, the item doesn't exist yet)
  const GIFTS = {
    grandpip: {
      pipeBriar: { reaction: "newPipe", pipe: "briar", once: true, reward: { xp: 25, treat: "butterscotch" } },
      pipeCorncob: { future: true, name: "Corncob pipe", reaction: "newPipe", pipe: "corncob", once: true, reward: { xp: 15, treat: "butterscotch" } },
      pipeMeerschaum: { future: true, name: "Meerschaum pipe", reaction: "newPipe", pipe: "meerschaum", once: true, reward: { xp: 40, treat: "butterscotch" } },
      pipeChurchwarden: { future: true, name: "Churchwarden pipe", reaction: "newPipe", pipe: "churchwarden", once: true, reward: { xp: 30, treat: "butterscotch" } },
      pipeDragon: { future: true, name: "Dragon-carved pipe", reaction: "newPipe", pipe: "dragon", once: true, reward: { xp: 75, treat: "butterscotch" } },
    },
    mom: { /* later: wildflowers, a rare yarn, a silver thimble… */ },
  };
  const WHO = { grandpip: "GrandPip", mom: "Mom" };

  // ---------------------------------------------------------------------------------------------- the pipe (an item)
  Object.assign(INV.ITEMS, {
    pipeBriar: { name: "Captain's Briar Pipe", stack: 1, gift: true, rarity: "rare", value: 40, slot: null, stats: null,
      lines: ["Ooh, fancy! GrandPip would love this.", "It smells like old adventures.", "Silver band and everything!"],
      hint: "★★★ Rare · a handsome curved briar pipe: dark polished bowl, a silver band, an amber stem. GrandPip would love it (pick it in the hotbar and press E next to him).",
      use: (g) => { g.pc.say(pick(INV.ITEMS.pipeBriar.lines), "happy"); return true; } },
  });
  const I = P.Interact;
  if (I) { I.NAMES.pipeBriar = "Captain's Briar Pipe"; if (!I.KINDS.pipeBriar) I.KINDS.pipeBriar = { actions: ["pickUp"], label: {}, footprint: null, anchor: { x: 0, y: 0 }, facing: null, radius: 15, carry: true, glint: true }; }
  // its pictures: k bowl inside, h shine, B briar, b deep briar, d shade, S silver, s silver shade, A amber, a amber shade
  const PAL = { k: "#2a1418", h: "#e0a070", B: "#a8582e", b: "#7a3a22", d: "#4a2014", S: "#f2f4fa", s: "#9aa0b4", A: "#ffd88a", a: "#e09a30" };
  const BIG = { ax: 8, ay: 6, rows: [
    "...........kkkk.",
    "..........dhBBbd",
    "AA........dhBbbd",
    ".aA.......dBbbbd",
    "..aa......dbbbbd",
    "...aSs...dbbbbd.",
    "....sSbbbbbbbd..",
    ".....dbbbbbddd..",
    "......dddd......"] };
  const SMALL = { rows: ["......kk.", "Aa....hbd", ".aS..dbbd", "..sbbbbd.", "...ddd..."], pal: PAL };
  let big = null;
  function bigSprite() { if (big) return big; const C = P.Props.canvas(BIG.rows[0].length + 2, BIG.rows.length + 2); C.map(BIG.rows, 1, 1, PAL); C.outline(); return (big = { w: C.w, h: C.h, px: C.px, ax: BIG.ax + 1, ay: BIG.ay + 1 }); }
  const _sprite = P.Props.sprite.bind(P.Props);
  P.Props.sprite = (kind, state) => (kind === "pipeBriar" ? bigSprite() : _sprite(kind, state));
  V.Small2D = V.Small2D || {}; V.Small2D.pipeBriar = SMALL;
  const _icon = INV.iconURL; let iconU = null;
  INV.iconURL = (kind) => (kind !== "pipeBriar" || !root.document ? _icon(kind) : (iconU ??= P.Props.toCanvas(bigSprite()).toDataURL()));

  // ---------------------------------------------------------------------------------------------- Pip's moves
  // the shared anims (both styles): hold the gift out with both hands, then hand it over; and eating GrandPip's butterscotch
  // (the candy fidget with a golden sweet). 3D: Pip.Anims; 2D: Art2D.POSES (registered once the old art has loaded)
  const An = P.Anims, Rg = P.Rig, STAND = An.STAND, over = An.over;
  function defAnim(name, keys) {
    const frames = [];
    keys.forEach(([p, d, ev, n = 0], i) => {
      frames.push({ p: Rg.pose(p), d, ev });
      const nx = keys[i + 1];
      if (nx && n) for (let k = 1; k <= n; k++) { const m = An.mix(p, nx[0], k / (n + 1)); if (p.prop && nx[0].prop) m.prop = p.prop; frames.push({ p: m, d: Math.round(d * 0.8) }); }
    });
    An.all[name] = { name, group: "Homestead", label: name, loop: false, face: "S", frames };
  }
  const PIPE3 = { kind: "pipe", hand: "R", briar: true };
  defAnim("give_pipeBriar", [
    [over(STAND, { face: "smile" }), 100, null, 1],
    [over(STAND, { armR: { hand: [-1.6, -2.4, 5.4], fist: 1 }, armL: { hand: [-1.2, -2.6, 5.2], fist: 1 }, prop: PIPE3, face: "excited", head: [0.1, 0, 0] }), 260, "offer"],
    [over(STAND, { armR: { hand: [-1.6, -1.6, 6.2], fist: 1 }, armL: { hand: [-1.2, -1.8, 6.0], fist: 1 }, prop: PIPE3, face: "smile", y: 0.2, head: [0.05, 0, 0.05] }), 700],
    [over(STAND, { armR: { hand: [-1.6, -1.4, 6.4], fist: 1 }, armL: { hand: [-1.2, -1.6, 6.2], fist: 1 }, prop: PIPE3, face: "excited", head: [0.08, 0, -0.05] }), 700],
    [over(STAND, { armR: { hand: [-0.8, -4.0, 4.0] }, armL: { hand: [-0.6, -4.2, 3.8] }, face: "happy" }), 260, "give", 1],
    [over(STAND, { face: "happy" }), 300],
  ]);
  if (An.all.f_candy) An.all.eat_butterscotch = { ...An.all.f_candy, name: "eat_butterscotch", fidget: false, frames: An.all.f_candy.frames.map((f) => (f.p?.prop?.kind === "candy" ? { ...f, p: { ...f.p, prop: { ...f.p.prop, kind: "butterscotch" } } } : f)) };
  const FB = (o) => Object.assign({ y: 0, crouch: 0, lean: 0, hx: 0, hy: 0, stretch: 0, legL: [0, 0, 0], legR: [0, 0, 0], armL: [0, 5], armR: [0, 5], air: false, armsFront: false, face: null }, o);
  let art2dDone = false;
  function ensure2D() {
    const A2 = root.Art2D; if (art2dDone || !A2?.POSES || !A2.PROPS) return;
    art2dDone = true;
    Object.assign(A2.PROP_PAL, { K: "#2a1418", Q: "#8a4228", q: "#5c2818", Z: "#f2f4fa", U: "#f6b448", u: "#c87e20", O: "#f8c440", N: "#fff0b0" });
    A2.PROPS.pipeBriar = ["KK....", "QQ....", "qQZUu.", ".qq..u"];
    A2.PROPS.bscotch = ["WONOW", "WOOOW"]; A2.PROPS.bscotchOpen = ["ON", "OO"];
    const hold = (face, y = 0) => FB({ armL: [3, 3], armR: [-3, 3], armsFront: 1, face, y, props: [{ t: "pipeBriar", x: 13, y: 18 + y }] });
    A2.POSES.give_pipeBriar = { n: 6, dur: [180, 260, 700, 700, 260, 300], emote: 1, front: (i) => [FB({ face: "happy" }), hold("excited"), hold("happy"), hold("excited", -1), FB({ armL: [2, 4], armR: [-2, 4], armsFront: 1, face: "happy" }), FB({ face: "happy" })][i] };
    const C = A2.POSES.f_candy;
    if (C) A2.POSES.eat_butterscotch = { ...C, front: (i) => { const f = C.front(i); if (f.props) f.props = f.props.map((q) => ({ ...q, t: q.t === "candy" ? "bscotch" : q.t === "candyOpen" ? "bscotchOpen" : q.t })); return f; } };
  }

  // ---------------------------------------------------------------------------------------------- the character sheet
  function makeProgress(game) {
    const d = store.get(PKEY, {}) ?? {};
    const pr = {
      xp: Math.max(0, +d.xp || 0), level: 1, skillPoints: Math.max(0, d.skillPoints | 0), class: d.class ?? null,
      stats: { str: 5, dex: 5, int: 5, wis: 5, con: 5, cha: 5, ...(d.stats ?? {}) },
      abilities: Array.isArray(d.abilities) ? d.abilities.slice(0, 64) : [], log: Array.isArray(d.log) ? d.log.slice(-12) : [],
    };
    pr.xpToNext = (lv) => 100 + 50 * (Math.max(1, lv) - 1);          // xp from level lv to lv + 1: 100, 150, 200…
    pr.levelInfo = (xp = pr.xp) => { let lv = 1, into = xp; while (into >= pr.xpToNext(lv) && lv < 99) { into -= pr.xpToNext(lv); lv++; } const need = pr.xpToNext(lv); return { level: lv, into, need, frac: into / need }; };
    pr.level = pr.levelInfo().level;
    const subs = { xp: new Set(), level: new Set() };
    pr.on = (ev, fn) => { (subs[ev] ??= new Set()).add(fn); return () => subs[ev].delete(fn); };
    const emit = (ev, o) => { for (const fn of subs[ev] ?? []) { try { fn(o); } catch (e) { console.warn(e); } } };
    const save = () => store.set(PKEY, { xp: pr.xp, skillPoints: pr.skillPoints, class: pr.class, stats: pr.stats, abilities: pr.abilities, log: pr.log });
    pr.save = save;
    pr.add = (n, why = "") => {
      n = Math.round(+n || 0); if (n <= 0) return 0;
      pr.xp += n; pr.log.push({ n, why, at: Date.now() }); while (pr.log.length > 12) pr.log.shift();
      const { pc, vil } = game;
      vil.parts.push({ type: "plus", text: `+${n} XP`, x: pc.x, y: pc.y, z: (pc.ground ?? 0) + 54, vx: 0, vy: 0, vz: 11, t: 0, life: 2.4, c: "#ffd34a", s: 1 });
      const lv = pr.levelInfo().level;
      while (pr.level < lv) { pr.level++; pr.skillPoints++; emit("level", { level: pr.level, skillPoints: pr.skillPoints }); }
      emit("xp", { n, why, xp: pr.xp, level: pr.level });
      save(); return n;
    };
    return pr;
  }

  // ---------------------------------------------------------------------------------------------- the game side
  function install(game) {
    const { pc, vil, inv, world } = game;
    const st = store.get(KEY, null) ?? {}; st.given ??= {}; st.gp ??= {}; st.gp.pipes = Array.isArray(st.gp.pipes) ? st.gp.pipes.slice(0, 12) : ["old"];
    const saveG = () => store.set(KEY, st);
    const gp = vil.npcs.grandpip;
    if (gp && st.gp.pipe && st.gp.pipe !== "old") gp.pipeKind = st.gp.pipe;
    const sfx = (n, at = pc) => game.audio?.sfx?.(n, { x: at.x, y: at.y });
    function tones(list) { const A = game.audio; if (!A?.ready || game.muted) return; try { list.forEach(([f, d, dl, vol, type]) => A.tone({ type: type ?? "triangle", f0: f, dur: d, vol: vol ?? 0.035, delay: dl })); } catch { /* not unlocked */ } }

    // ---- the character sheet, and its little HUD chip under the health and stamina bars (the same DOM in both styles)
    const pr = game.progress = makeProgress(game);
    const chip = document.createElement("div"); chip.className = "gx-xp"; chip.setAttribute("aria-live", "polite");
    chip.innerHTML = `<b></b><i><s></s></i><em></em>`; game.overlay.appendChild(chip);
    const [cb, cs, ce] = [chip.querySelector("b"), chip.querySelector("s"), chip.querySelector("em")];
    let chipKey = "", posKey = "";
    function syncChip() {
      const L = pr.levelInfo(), k = L.level + "|" + L.into;
      if (k !== chipKey) { chipKey = k; cb.textContent = "Lv " + L.level; cs.style.width = Math.round(L.frac * 100) + "%"; chip.title = `Level ${L.level} · ${L.into} / ${L.need} XP to the next level${pr.skillPoints ? " · " + pr.skillPoints + " skill point" + (pr.skillPoints > 1 ? "s" : "") : ""}`; }
      // under the bars: their bottom edge in canvas pixels (2D: 17, 3D: 28, a bit more with the sugar rush) × the canvas scale
      const cv = game.overlay.parentElement?.querySelector("canvas"); if (!cv?.width) return;
      const sc = cv.clientWidth / cv.width, bottom = game.style === "2d" ? 18 : 29 + (game.sugar > 0 ? 9 : 0), left = game.style === "2d" ? 2 : 3;
      const top = Math.round(cv.offsetTop + bottom * sc + 3), x = Math.round(cv.offsetLeft + left * sc), pk = top + "|" + x;
      if (pk !== posKey) { posKey = pk; chip.style.top = top + "px"; chip.style.left = x + "px"; }
    }
    let flashT = 0;
    pr.on("xp", ({ n }) => { ce.textContent = `+${n} XP`; chip.classList.remove("up"); void chip.offsetWidth; chip.classList.add("up"); flashT = 2.2; tones([[1047, 0.1, 0, 0.03], [1568, 0.2, 0.08, 0.03]]); syncChip(); });
    // a level-up: a skill point (for the abilities to come) and a little moment
    pr.on("level", ({ level }) => {
      vil.parts.push({ type: "word", text: "LEVEL UP!", x: pc.x, y: pc.y, z: (pc.ground ?? 0) + 74, vx: 0, vy: 0, vz: 8, t: 0, life: 3, c: "#ffd34a", s: 1 });
      for (let i = 0; i < 10; i++) vil.parts.push({ type: "sparkle", x: pc.x + rnd(-10, 10), y: pc.y + rnd(-3, 3), z: rnd(6, 40), vx: 0, vy: 0, vz: rnd(8, 22), t: 0, life: rnd(0.7, 1.3), c: pick(["#fff1a8", "#ffd34a", "#ffffff"]) });
      tones([[523, 0.12, 0.3, 0.04], [659, 0.12, 0.38, 0.04], [784, 0.12, 0.46, 0.04], [1047, 0.5, 0.56, 0.045], [1568, 0.6, 0.6, 0.02, "sine"]]);
      setTimeout(() => { pc.say(pick([`Level ${level}! I feel stronger!`, `Level ${level}! Woo-hoo!`]), "excited"); if (!game.special && !game.busyMove?.()) game.doSpecial("e_excited"); }, 2600);
    });
    syncChip();

    // ---- what's in his hand that someone would like, and who's right here
    const isGift = (k) => Object.values(GIFTS).some((t) => t[k] && !t[k].future);
    function inHand() {
      if (pc.carrying) { const k = inv.kindOfObj?.(pc.carrying) ?? pc.carrying.kind; return isGift(k) ? { kind: k, carried: pc.carrying } : null; }
      const s = inv.slots[inv.hot]; return s && isGift(s.kind) ? { kind: s.kind, slot: inv.hot } : null;
    }
    const night = () => Boolean(vil.house?.night || vil.flags?.bed || /^(bed|morning)$/.test(vil.stage?.name ?? "") || vil.flags?.scene === "morning");
    // (shared/village-attention.js: GrandPip can be given it whenever he's out and about: rocking, walking, the banjo,
    // dozing; only a true cutscene, bedtime / morning or night make it wait, and then it's queued, never "later")
    const free = (n) => (vil.attn ? n.visible && !n.inside && !G.active && vil.attn.can(n) === "ok"
      : n.visible && !n.inside && !n.sceneBy && !vil.stage?.name && !n.interrupt && n.jobName !== "interrupt" && !vil.flags?.scene && !night() && !["getUp", "sitDown", "cough", "totter", "catch"].includes(n.act));
    const owns = (k) => Boolean((pc.carrying && (inv.kindOfObj?.(pc.carrying) ?? pc.carrying.kind) === k) || inv.slots.some((q) => q?.kind === k));
    // a gift for someone that Pip has on him (in hand, or anywhere in the satchel), not given yet
    function giftOn(id) {
      const t = GIFTS[id]; if (!t) return null;
      const h = inHand();
      if (h && t[h.kind] && !t[h.kind].future && !(t[h.kind].once && st.given[id]?.[h.kind])) return { id, n: vil.npcs[id], e: t[h.kind], h };
      for (const [k, e] of Object.entries(t)) if (!e.future && !(e.once && st.given[id]?.[k]) && owns(k)) return { id, n: vil.npcs[id], e, h: { kind: k, slot: inv.slots.findIndex((q) => q?.kind === k) } };
      return null;
    }
    function target() {
      if (G.active || pc.inside) return null;
      const h = inHand(); if (!h) return null;
      for (const [id, t] of Object.entries(GIFTS)) {
        const e = t[h.kind], n = vil.npcs[id]; if (!e || e.future || !n || !n.visible || n.inside) continue;
        if (e.once && st.given[id]?.[h.kind]) continue;
        if (Math.hypot(n.x - pc.x, (n.y - pc.y) * 1.3) > 30) continue;
        return { id, n, e, h, free: free(n) };
      }
      return null;
    }
    const G = { active: null, busySaid: -99 };
    const T = game.gifts = { GIFTS, get active() { return G.active; } };
    T.wantsE = () => !game.special && Boolean(target());
    T.prompts = (out) => {
      if (game.special) return;
      const t = target(); if (!t) return;
      if (!t.free && !vil.attn) { if (game.t - G.busySaid > 40 && !game.busyMove?.()) { G.busySaid = game.t; pc.say(`${WHO[t.id]}'s busy… I'll give it to him in a bit.`, "neutral"); } return; }
      if (!t.free && vil.attn.queued.has(t.id)) return;   // (on its way: the marker's over his head)
      for (let i = out.length - 1; i >= 0; i--) if (out[i].key === "E") out.splice(i, 1);
      out.push({ id: "gift", key: "E", label: `Give ${INV.ITEMS[t.h.kind]?.name ?? t.h.kind} to ${WHO[t.id] ?? t.id}`, x: t.n.x, y: t.n.y, z: 58, onClick: () => game.press("E") });
    };
    T.press = () => {
      const t = target(); if (!t) return false;
      if (t.free) return start(t);
      if (!vil.attn || G.active) return false;
      return vil.attn.request(t.n, giftOpts(t)) !== "no";   // ("In a minute, sprout." and a gift marker over his head: it happens by itself)
    };
    // GrandPip indoors: Pip calls at the door (village-attention's "Call GrandPip") and he comes out for it
    vil.giftFor = (id) => Boolean(!G.active && giftOn(id));
    vil.giftCall = () => { const t = giftOn("grandpip"); if (!t || !vil.attn) return false; return vil.attn.request(t.n, { ...giftOpts(t), call: "GrandPip! I've got something for you!", arrive: pick(["Hrmph. What've you got there, sprout?", "All right, all right. What is it?"]) }); };

    // ---- the hand-over
    function takeItem(h) {
      if (h.carried) { if (pc.carrying === h.carried) { pc.carrying = null; world.remove(h.carried.id); return true; } }
      let i = inv.slots[inv.hot]?.kind === h.kind ? inv.hot : inv.slots.findIndex((q) => q?.kind === h.kind);
      if (i < 0) return false; inv.take(i); return true;
    }
    // the hand-over as an attention moment (his own job waits right where it is, and carries on after)
    function giftOpts(t) {
      let C = null;
      return {
        mark: "🎁", persist: true,
        valid: () => !G.active && Boolean(giftOn(t.id)),
        onStart: () => { const g = giftOn(t.id); C = g ? begin(g) : null; },
        script: () => (function* () {
          if (!C) return;
          try { yield* prelude(C.n); yield* REACT[C.e.reaction](C); }
          finally { if (C.given && !C.rewarded) reward(C, true); if (G.active === C) G.active = null; }
        })(),
      };
    }
    // GrandPip, roused for it: the banjo set down (the song stops), a doze broken (a bit grumpy, then pleased)
    function* prelude(n) {
      const K = vil.kit;
      if (n.held === "banjo") { vil.flags.stopBanjo = true; game.audio?.song?.stop?.(); if (vil.attn?.setBanjo) yield* vil.attn.setBanjo(); else n.held = null; K.setAct(n, n.seated ? "sit" : "stand"); if (n.attention) n.attention.saved.act = n.seated ? "sit" : "stand"; }
      if (vil.attn?.wake) yield* vil.attn.wake(n);
    }
    function start(t) {
      if (!vil.attn) return startOld(t);
      return vil.attn.request(t.n, giftOpts(t)) === "now";
    }
    function begin(t) {
      ensure2D();
      if (!REACT[t.e.reaction]) return null;
      const anim = An.all["give_" + t.h.kind] ? "give_" + t.h.kind : "give_pipeBriar";
      const C = { id: t.id, n: t.n, e: t.e, h: t.h, kind: t.h.kind, given: false, started: false, rewarded: false, t: 0 };
      G.active = C;
      C.reward = () => reward(C);
      const hand = () => {
        if (C.given) return;
        if (!takeItem(C.h)) { pc.say(pick(["Hm. Maybe later.", "Oh — later, then."]), "neutral"); return; }
        C.given = true; sfx("pop", C.n);
        (st.given[C.id] ??= {})[C.kind] = (st.given[C.id][C.kind] ?? 0) + 1; saveG();
      };
      // (he takes it once he's ready for it: Pip holds it out; on the anim's "give" if GrandPip's reaching for it by
      // then, else the moment he reaches for it, newPipe: after his wake-up or the banjo set down)
      C.hand = hand;
      { const dx = C.n.x - pc.x, dy = C.n.y - pc.y; if (Math.hypot(dx, dy) > 1 && pc.dirOf) pc.dir = pc.dirOf(dx, dy); }
      game.doSpecial(anim, { force: true, onEvent: (ev) => { if (ev === "offer") sfx("swish"); if (ev === "give" && C.started) { hand(); if (C.given) pc.say(pick(["For you, GrandPip!", "It's for you!"]), "excited"); } }, onDone: () => { if (C.started) hand(); } });
      return C;
    }
    function startOld(t) {
      ensure2D();
      const anim = An.all["give_" + t.h.kind] ? "give_" + t.h.kind : "give_pipeBriar";
      const C = { id: t.id, n: t.n, e: t.e, h: t.h, kind: t.h.kind, given: false, started: false, rewarded: false, t: 0 };
      G.active = C;
      const R = REACT[t.e.reaction]; if (!R) { G.active = null; return false; }
      C.reward = () => reward(C);
      t.n.interrupt = vil.kit.scene("gift", [t.id], () => (function* () { try { yield* R(C); } finally { if (C.given && !C.rewarded) reward(C, true); if (G.active === C) G.active = null; } })(), { prio: 2 });
      const hand = () => {
        if (C.given) return;
        if (!C.started || !takeItem(C.h)) { pc.say(pick(["Hm. Maybe later.", "Oh — later, then."]), "neutral"); if (G.active === C && !C.started) G.active = null; return; }
        C.given = true; sfx("pop", C.n);
        (st.given[C.id] ??= {})[C.kind] = (st.given[C.id][C.kind] ?? 0) + 1; saveG();
      };
      game.doSpecial(anim, { force: true, onEvent: (ev) => { if (ev === "offer") sfx("swish"); if (ev === "give") { hand(); if (C.given) pc.say(pick(["For you, GrandPip!", "It's for you!"]), "excited"); } }, onDone: hand });
      return true;
    }
    function reward(C, quiet = false) {
      if (C.rewarded) return; C.rewarded = true;
      const r = C.e.reward ?? {};
      if (r.treat === "butterscotch" && !quiet) {
        setTimeout(() => { pc.say("Thanks, GrandPip!", "happy"); ensure2D(); game.doSpecial(An.all.eat_butterscotch ? "eat_butterscotch" : "e_happy", { force: true, onEvent: (ev) => { if (ev === "yum") pc.say("Mmm, butterscotch!", "happy"); } }); }, 300);
      }
      if (r.xp) setTimeout(() => pr.add(r.xp, `Gave ${WHO[C.id] ?? C.id} the ${INV.ITEMS[C.kind]?.name ?? C.kind}`), quiet ? 0 : 900);
    }

    // ---- the reactions (scenes on the shared stage, written with the village's own kit)
    const REACT = {
      // a new pipe for GrandPip's collection: delighted, in his content, slightly aloof old-man way
      *newPipe(C) {
        const K = vil.kit, n = C.n, seated = n.seated, held0 = n.held === "pipe" ? null : n.held, dir0 = n.dir, s = 1;
        C.started = true;
        const say = (t, m = "happy", d) => K.say("grandpip", t, m, d);
        if (!seated) n.dir = K.dirOf(pc.x - n.x, pc.y - n.y);
        n.held = null; n.face = "curious"; K.setAct(n, seated ? "sit" : "stand");
        yield 0.2;
        say(pick(["Hm? What've you got there, sprout?", "Eh? What's all this now?"]), "neutral", 1.8);
        yield 0.9;
        K.setAct(n, "giftTake", 1.0);
        yield* K.waitUntil(() => C.given, 1.2);
        if (!C.given && C.hand) C.hand();   // (Pip's been holding it out all the while: his now)
        yield* K.waitUntil(() => C.given, 3);
        if (!C.given) { n.held = held0; K.setAct(n, seated ? "sit" : "stand"); n.face = "neutral"; say("Hmph. Suit yourself.", "neutral", 1.6); return; }
        // it's his: held, and from now on the pipe he smokes (the old one goes on the shelf)
        n.held = "pipe"; n.pipeKind = C.e.pipe; st.gp.pipe = C.e.pipe; if (!st.gp.pipes.includes(C.e.pipe)) st.gp.pipes.push(C.e.pipe); saveG();
        K.sfx("pat", n); yield 0.5;
        K.setAct(n, "pipeTurn", 2.4); n.face = "curious"; yield 1.4; say("Hrmph…", "neutral", 1.2); yield 1.0;
        K.setAct(n, "pipeSniff", 1.8); K.sfx("sniff", n); yield 0.9; K.sfx("sniff", n); yield 0.9;
        K.setAct(n, "giftTake", 1.0); n.face = "proud";   // (holding it up to admire it)
        say("Hrmph… now THAT'S a pipe.", "happy", 2.4); yield 2.3;
        say("Where'd you dig this up, sprout?", "happy", 2.2); yield 1.6;
        pc.say(pick(["In a treasure chest! Under a big X!", "I dug it up! From a real treasure chest!"]), "excited"); yield 2.0;
        say("Heh. 'Course you did.", "happy", 1.6); yield 1.2;
        // fill it, light it, a long contented draw… and the rings
        K.setAct(n, "pipeLight", 1.2); yield 0.3; K.sfx("match", n); setTimeout(() => K.sfx("pipeSuck", n), 450);
        K.fx("flame", { x: n.x + 4 * s, y: n.y, z: (seated ? 26 : 32) * s, life: 0.9 }); yield 0.9;
        K.setAct(n, "puff"); n.face = "proud"; yield 1.3;
        for (let i = 0; i < 4; i++) {
          K.sfx("puff", n);
          K.fx("bigRing", { x: n.x + 5 * s, y: n.y, z: (seated ? 30 : 36) * s, vz: 11 * s, vx: (2 + i * 0.6) * s, life: 2.8, s: i, grow: 7 + i * 1.5 });
          if (i === 0) K.fx("smoke", { x: n.x + 5 * s, y: n.y, z: (seated ? 30 : 36) * s, vz: 7 * s, vx: 2 * s, life: 1.4, s: 1 });
          yield 0.8;
        }
        yield 0.6;
        K.setAct(n, "breathe", 1.6); n.face = "happy"; K.sfx("ahh", n); say("Ahhh… smooth as butter.", "happy", 2.2); yield 1.8;
        // his thanks: a butterscotch from his vest pocket (and the XP)
        K.setAct(n, "giftHand", 2.6); say("Here, sprout — have a butterscotch.", "happy", 2.4); yield 1.1;
        C.reward(); yield 1.6;
        K.setAct(n, "puff"); n.face = "proud"; yield 1.2;
        say(pick(["I'll keep the old one for rainy days, mind.", "Old one can go on the mantel. Retired, like me."]), "neutral", 2.6); yield 2.4;
        K.setAct(n, "pipeAway", 1.0); yield 0.6; n.held = held0 ?? null; yield 0.4;
        K.setAct(n, seated ? "sit" : "stand"); n.face = "smile"; if (!seated) n.dir = dir0;
      },
    };

    // the gold spot's box: Pip spots the pipe among the coins
    game.treasure?.onFound?.("gold", (id, items) => { if (items.some((it) => it.kind === "pipeBriar")) setTimeout(() => pc.say("Ooh, and a fancy pipe! GrandPip would love that!", "excited"), 5600); });

    // ---- every frame
    let chipT = 0;
    T.tick = (dt) => {
      if (!art2dDone) ensure2D();
      if (G.active) { G.active.t += dt; if (G.active.t > 60) G.active = null; }
      if (flashT > 0) { flashT -= dt; if (flashT <= 0) chip.classList.remove("up"); }
      chipT -= dt; if (chipT <= 0) { chipT = 0.5; syncChip(); }
    };
    T.give = (id) => { const t = target(); return t && t.id === id ? T.press() : false; };
    T.debug = {
      pipe: () => { INV.ensure?.("pipeBriar"); return inv.add("pipeBriar", 1); },
      here: () => { if (!gp) return; pc.x = gp.x + 4; pc.y = gp.y + 14; },
      reset: () => { try { localStorage.removeItem(KEY); localStorage.removeItem(PKEY); } catch { /* */ } },
    };
    return T;
  }

  // ---- the look (the XP chip under the bars)
  const css = `.gx-xp{position:absolute;top:40px;left:4px;z-index:6;display:flex;align-items:center;gap:4px;pointer-events:none;padding:1px 6px 1px 4px;background:#11161bcc;border:1px solid #2a1c24;border-radius:6px;color:#ffe9a0;font:600 .64rem "Pixelify Sans",monospace;text-shadow:1px 1px 0 #000;line-height:1.2}
.gx-xp i{position:relative;display:block;width:clamp(30px,4vw,48px);height:4px;background:#3a2a34;border:1px solid #000;border-radius:2px;overflow:hidden}
.gx-xp s{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(#ffe680,#e0a830);transition:width .5s ease-out}
.gx-xp em{position:absolute;left:100%;margin-left:6px;font-style:normal;color:#ffd34a;opacity:0;white-space:nowrap}
.gx-xp.up{animation:gxbump .45s ease-out}.gx-xp.up em{animation:gxpop 2s ease-out}
@keyframes gxbump{40%{transform:scale(1.15)}}@keyframes gxpop{0%{opacity:0;transform:translateY(4px)}15%{opacity:1;transform:none}75%{opacity:1}100%{opacity:0;transform:translateY(-6px)}}
@media (prefers-reduced-motion:reduce){.gx-xp.up,.gx-xp.up em{animation:none}.gx-xp.up em{opacity:1}}
[data-style="3d"] .gx-xp{background:#141838e0}`;
  if (root.document && !document.getElementById("gx-css")) { const s = document.createElement("style"); s.id = "gx-css"; s.textContent = css; document.head.appendChild(s); }
  V.Gifts = { install, GIFTS };
})(typeof window !== "undefined" ? window : globalThis);
