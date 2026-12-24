// The cast in the game (creator PLAN §15.1, phase C11): characters made in the creator suite ("pip-character",
// assets/characters/<id>.json, bundled into shared/village-cast-data.js as Village.CastData) living on the farm with the
// family's own brain primitives. The family's code is untouched: every cast member joins through ONE hook in
// shared/village-core.js (vil.addNpc(n, life)), so it's an npc() like Mom, its life a generator run by tickJob, its walks
// vil.kit.moveTo (the yard's nav, personal space, waiting while Pip talks), its words vil.kit.say (the bubble, the mouth,
// the voice), Pip's attention through vil.attn (its job freezes, it faces him). Indoors (the farmhouse from data, any
// floor) it walks the house's own nav grids (game.house.nav), opens the doors it passes (house.doorHold) and climbs the
// stairs on the same two paths the family takes (house.STAIR); the house draws it (house.drawList), and its bubbles and
// E's work there too (house.bubbles / promptsIn / press, wrapped as shared/village-building-run.js wraps the house).
//
//   Nobody new is in normal play until the owner places them: a character comes in only when
//     · the building being played has a cast spot for it (the map editor's Spots tool, kind "cast": who = the character,
//       tags home | start | work), or
//     · the dev console spawns it ("npc spawn <id>"), or a cutscene's spawn step names it (C22), and then it's kept in
//       the save until despawned.
//   The day: each character's schedule (info.schedule: { blocks, variants: { rest, rain } }, times HH:MM → where,
//     doing, act; C10 writes them) on the game clock (game days, a story episode holding the time): the rest day is
//     Sunday, the rain day when it's wet. Places: "home" / "work" (their cast spots), a building spot or room by name
//     ("the kitchen", "hearth"), the yard's places ("the yard", "the porch", "the garden", "the clothesline", "the road",
//     "the orchard", "the dog house"); anywhere else is off the farm: they walk off along the road and come back later.
//     Activities from doing / act: sleep (eyes shut, Zzz), sit (a free seat indoors), work (their role action if the
//     Action Studio made one, C17, else their set's chores), eat, talk, idle; a fidget now and then, a step about.
//   Talking: E (or a click on the prompt): their attention, lines from their dialogue bank (assets/dialogue/<id>.json,
//     "pip-dialogue": greeting / smalltalk / weather / bark / reaction / farewell / gift / family / story, ~150 lines in
//     their own speech style, C10) chosen by the time of day, the weather, who's near and how well they know Pip (the
//     relationship: their file's level for Pip plus what Pip has earned by talking and giving); a recorded clip when one
//     exists for the line (sounds/voices.json, who = their id: shared/village-voices.js), else the chirpy voice of the
//     set they borrow. Barks as Pip passes. Gifts: with something in his hands (or the hotbar), E gives it: they react by
//     their likes, dislikes and favourite gifts (love / like / neutral / dislike), once a day each.
//   Saved: localStorage "pip-village-cast" (where everyone is, indoors or out, the relationship points); a new game wipes
//     it with every pip-* key. Bounded: at most CAP cast members at once; past the drawing budget (DRAW) the farther ones
//     draw at a coarser step (n._lod: fewer frames for the workers).
//
//   game.cast = Village.Cast.install(game) → { spawn(id, o), despawn(id | "all"), list(), get(id), known(), find(q),
//     schedule(id), blockNow(id), where(id), talk(id), give(id, kind), rel(id), stats(), save(), tick(dt), cmd(args, out),
//     handles(args), debug: { place(id, sp, x, y), time(h) } }
//   window.__TEST_CAST = { characters: [doc…], dialogue: { id: bank } } (tests hand theirs in before the game starts)
//   Life in a generated building (creator C30, the Builder's cast): the building's own hours for each person
//     (meta.gen.cast[].day, by character: a library character keeps their document and still keeps this building's day);
//     beds (a home cast spot attached to a bed: they lie in it, any floor); seats on any floor and a block's own seat
//     (b.seat: the patron's chair, the desk chair); rounds (b.round: a walk past every guard spot, a pause at each);
//     confined days (b.confine: a cell's room, never left; pacing inside it; "I'd best stay put" when its door stands
//     open); work moves at the work spot (b.acts, cycled) and the work piece used (b.at: its NPC use, a stove tended);
//     the keys they carry (the building's keys whose start names them): keys(id), handKey(id, key?) / takeKey(id, key?)
//     with their own lines (bank.hooks), a story flag "give:<key>" hands it over on the next talk, on("key", fn);
//     bodies(floor) for the push / pull and the weight plates (C40, C38): people indoors are in the way and weigh.
//     Someone cast in two buildings (cast review 1: the shopkeeper who sleeps in her cottage, the pupil from the store) has
//     one day across them: a block naming another building (b.bld) keeps them off the map here, so they're in one place
//     at a time; their saved spot is the building's they were saved in. A child sharing a grown-up's bed (a spot tagged
//     "share") lies beside them.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const KEY = "pip-village-cast", CAP = 24, DRAW = 8;
  const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const words = (s) => String(s ?? "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const minutes = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t ?? "").trim()); return m ? ((+m[1] * 60 + +m[2]) % 1440) : null; };
  const store = { get(k, d = null) { try { return JSON.parse(localStorage.getItem(k) ?? "null") ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private */ } } };
  // (creator C30: the rig's work moves a role cycles through at its work spot: shared/buildgen/days.json "acts")
  const RIG_ACTS = new Set(["wipe", "wash", "sip", "dust", "sweep", "stir", "taste", "reach", "give", "scold", "call", "clap", "lightLantern", "foldQuilt", "admire", "gaze", "sniff", "chuckle", "squint", "sigh", "yawn", "wipeBrow", "dustHands", "stand", "sit", "talk"]);
  const ONE_SHOT = { wipe: 2.4, wash: 2.4, sip: 1.8, dust: 1.6, lightLantern: 2.4, foldQuilt: 2.6, wave: 1.2, clap: 1.4, laugh: 1.6, yawn: 1.8, wipeBrow: 1.4, dustHands: 1.4, give: 1.2, proud: 1.6, gaze: 3, chuckle: 1.6, squint: 1.8, sigh: 2.2, reach: 1.4, sniff: 1.6, nod: 1, cough: 1.2, admire: 2, scold: 1.4, call: 1.6, hold: 2, taste: 1.6 };
  // what each borrowed set does for an activity (the family's own acts; a role action from the Action Studio wins)
  const ACTS = {
    mom: { work: ["sweep", "dustHands", "wipeBrow"], workOut: ["water", "sweep"], cook: ["stir", "taste"], eat: ["taste"], talk: ["talk"], idle: ["stand"], fidget: ["wipeBrow", "dustHands", "yawn", "wave"], love: "clap", like: "proud", neutral: "stand", dislike: "wipeBrow", greet: "wave", laugh: "laugh" },
    grandpip: { work: ["reach", "sniff", "gaze"], workOut: ["reach", "gaze", "squint"], cook: ["sniff"], eat: ["eat"], talk: ["talk"], idle: ["stand"], fidget: ["gaze", "chuckle", "squint", "sigh"], love: "laugh", like: "chuckle", neutral: "stand", dislike: "cough", greet: "nod", laugh: "laugh" },
  };
  const MOOD = { neutral: ["neutral", "neutral"], happy: ["happy", "happy"], warm: ["smile", "happy"], excited: ["happy", "excited"], surprised: ["surprised", "excited"], thoughtful: ["dreamy", "dreamy"], sad: ["tired", "sad"], cross: ["grumpy", "grumpy"], scared: ["surprised", "excited"], tired: ["tired", "tired"], sly: ["smile", "happy"], laughing: ["laugh", "laugh"] };
  const YARD_WORDS = { yard: "yard", farm: "yard", outside: "yard", outdoors: "yard", porch: "porch", garden: "garden", vegetable: "garden", clothesline: "line", laundry: "line", washing: "line", line: "line", road: "road", lane: "road", orchard: "orchard", apple: "orchard", tree: "orchard", trees: "orchard", dog: "dogHouse", kennel: "dogHouse", fence: "fence", field: "fence", meadow: "meadow", path: "meadow" };
  const HOME_WORDS = new Set(["home", "house", "farmhouse", "cottage", "indoors", "inside", "bed", "bedroom"]);
  const WORK_WORDS = new Set(["work", "job", "workshop", "shop"]);

  // ---------------------------------------------------------------------------------------------- the data
  function sources() {
    const D = V.CastData ?? {}, out = { characters: { ...(D.characters ?? {}) }, dialogue: { ...(D.dialogue ?? {}) } };
    const T = root.__TEST_CAST;
    if (T) { for (const d of T.characters ?? []) if (d?.id) out.characters[d.id] = d; Object.assign(out.dialogue, T.dialogue ?? {}); }
    return out;
  }
  // a small stand-in bank from the file itself (no bank written yet): their catchphrases, topics and likes
  function standIn(doc) {
    const I = doc.info ?? {}, cp = I.speech?.catchphrases ?? [], tp = I.topics?.length ? I.topics : ["the weather"], lk = I.likes ?? [], first = (doc.name ?? "").split(" ")[0];
    const L = (cat, text, o = {}) => ({ cat, text, mood: o.mood ?? "warm", when: o.when ?? "", with: o.with ?? "", topic: o.topic ?? "" });
    return { lines: [
      L("greeting", "Morning, Pip!", { when: "morning" }), L("greeting", "Afternoon, Pip!", { when: "afternoon" }), L("greeting", "Evening, Pip!", { when: "evening" }), L("greeting", `Hello there! I'm ${first}.`, { with: "stranger" }), ...cp.map((c) => L("greeting", c)),
      ...tp.map((t) => L("smalltalk", `Have you ever thought much about ${t}?`, { topic: t })), L("smalltalk", "Fine day, isn't it?"),
      L("bark", cp[0] ?? "Hm-hm-hm…", { mood: "neutral" }), L("bark", "Busy, busy!", { mood: "neutral" }),
      L("farewell", "Off you go, then!"), L("reaction", "Well, I never!", { mood: "surprised" }),
      L("gift", lk[0] ? `${lk[0]}? You remembered!` : "For me? Thank you!", { when: "love" }), L("gift", "Why, thank you kindly.", { when: "like" }), L("gift", "Oh. Thank you.", { when: "neutral" }), L("gift", "Oh… thank you, I suppose.", { when: "dislike", mood: "sad" }),
    ] };
  }
  const DEFAULT_DAY = [
    { from: "06:30", to: "09:00", where: "home", doing: "up and about", act: "idle" }, { from: "09:00", to: "12:00", where: "the yard", doing: "out in the sun", act: "" },
    { from: "12:00", to: "13:00", where: "home", doing: "dinner", act: "sit" }, { from: "13:00", to: "17:30", where: "the yard", doing: "pottering", act: "" },
    { from: "17:30", to: "21:30", where: "home", doing: "supper and the evening", act: "sit" }, { from: "21:30", to: "06:30", where: "home", doing: "asleep", act: "" },
  ];
  // (creator C30: a generated building keeps each person's day on its own spots: meta.gen.cast[].day, by character)
  const buildingDay = (id) => { const c = (V.BuildingRun?.doc?.meta?.gen?.cast ?? []).find((q) => q.character === id); return c?.day?.length ? c.day : null; };
  const daysOf = (doc) => {
    const bd = buildingDay(doc.id); if (bd) return { blocks: bd, rest: [], rain: [], building: true };
    const S = doc.info?.schedule ?? doc.schedule ?? null;
    const blocks = S?.blocks?.length ? S.blocks : (doc.info?.day?.length && typeof doc.info.day[0] === "object" ? doc.info.day : DEFAULT_DAY);
    return { blocks, rest: S?.variants?.rest ?? S?.rest ?? [], rain: S?.variants?.rain ?? S?.rain ?? [] };
  };

  // ---------------------------------------------------------------------------------------------- install
  function install(game) {
    const { vil, pc } = game, K = vil?.kit, L = vil?.L, s = L?.s ?? 1;
    if (!vil?.addNpc || !K || !L) return null;
    const audio = game.audio, host = game.host ?? {};
    const SRC = sources();
    const live = new Map();
    const sv = (() => { const v = store.get(KEY, null); return v && typeof v === "object" && v.v === 1 ? v : { v: 1, npcs: {}, rel: {} }; })();
    sv.npcs ??= {}; sv.rel ??= {};
    const H = () => game.house ?? null;
    const Hm = () => V.Humanoid ?? null;
    const known = () => Object.keys(SRC.characters);
    const docOf = (id) => SRC.characters[id] ?? null;
    const regOf = (id) => { try { return V.Registry?.byKey?.("npc", id)?.id ?? (V.RegistryIds?.rows ?? []).find((r) => r[1] === "npc" && r[2] === id)?.[0] ?? null; } catch { return null; } };
    function find(q) {
      q = String(q ?? "").trim(); if (!q) return null;
      if (SRC.characters[q]) return q;
      const n = Number(q.replace(/^#/, "")); if (Number.isFinite(n)) { const hit = known().find((id) => regOf(id) === n); if (hit) return hit; }
      const w = words(q);
      return known().find((id) => words(docOf(id).name) === w) ?? known().find((id) => words(docOf(id).name).split(" ")[0] === w) ?? known().find((id) => words(id).includes(w) || words(docOf(id).name).includes(w)) ?? null;
    }
    // (what Pip calls them: their nickname, else their name without the trade: "Bram the smith" → "Bram", "Granny Mae" stays)
    const firstName = (C) => String(C.doc.nickname || String(C.doc.name ?? C.id).split(/ the /i)[0]).trim();
    const hourNow = () => vil.clock.hourNow();
    const dayNow = () => { try { return new Date(vil.clock.now()); } catch { return new Date(); } };
    const dayKey = () => { const d = dayNow(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
    const wet = () => { const w = vil.weather?.st; return Boolean(w && (w.rain ?? 0) + (w.snow ?? 0) > 0.35); };
    const tod = () => { const h = hourNow(); return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening"; };

    // ---------------------------------------------------------------------------------------------- places
    const FL = () => H()?.FLOORS ?? [];
    // the cast spots of the building being played (the map editor's Spots tool, kind "cast"), by character
    function castSpots() {
      const doc = V.BuildingRun?.doc ?? null, out = [];
      (doc?.floors ?? []).forEach((f, i) => {
        const fl = f.gameIndex ?? (f.level === 0 ? 0 : f.level === 1 ? 1 : f.level === -1 ? 2 : i);
        for (const sp of f.spots ?? []) if (sp.kind === "cast" && sp.who?.length) {
          const tag = (k) => sp.tags?.find((t) => t.startsWith(k + ":"))?.slice(k.length + 1) ?? null, obj = tag("obj"), o = obj ? (f.objects ?? []).find((q) => q.id === obj) : null;
          // (creator C30: the bed they lie in, the cell they're kept in, the piece they work at, faced)
          const face = sp.face ?? (o && o.y != null ? (Math.abs(o.x - sp.x) > Math.abs(o.y - sp.y) ? (o.x > sp.x ? "E" : "W") : (o.y > sp.y ? "S" : "N")) : null);
          out.push({ id: sp.id, who: sp.who[0], role: ["home", "start", "work"].find((t) => sp.tags?.includes(t)) ?? "home", floor: fl, x: sp.x, y: sp.y, face, label: sp.label ?? null, bed: sp.attach?.obj ?? tag("bed"), cell: tag("cell"), obj, share: Boolean(sp.tags?.includes("share")) });
        }
      });
      return out;
    }
    // the yard's own places (world px, from the layout)
    const P = (x, y) => ({ x: x * s, y: y * s });
    const YARD = {
      yard: () => P(rnd(-70, 150), rnd(-60, 90)), porch: () => P(rnd(-170, -130), -112), garden: () => ({ x: L.gardenFront.x + rnd(-10, 10) * s, y: L.gardenFront.y + 2 * s }),
      line: () => ({ x: rnd(L.line.x0 + 10 * s, L.line.x1 - 10 * s), y: L.line.y + 8 * s }), road: () => P(rnd(-60, 120), -343), orchard: () => ({ x: L.appleTree.x + rnd(-8, 8) * s, y: L.appleTree.y + 16 * s }),
      dogHouse: () => ({ x: L.dogHouse.x + 26 * s, y: L.dogHouse.front + 10 * s }), fence: () => P(rnd(-300, -270), rnd(-80, -45)), meadow: () => P(rnd(-40, 20), rnd(-260, -200)),
    };
    const ROAD_OUT = () => ({ x: L.road.x1 - 6 * s, y: (L.road.y0 + L.road.y1) / 2 });
    const DOOR_IN = () => { const F = FL()[0]; const d = F?.spots?.start_door ?? F?.spots?.door ?? { x: 204, y: 254 }; return { x: d.x, y: d.y - 6 }; };   // (C30: a generated building's own "just inside the front door")
    // a spot by name on any floor (the building's own spots, then its rooms by id or label)
    function spotByName(w) {
      const F0 = FL();
      for (const F of F0) for (const [id, sp] of Object.entries(F.spots ?? {})) if (words(id) === w || w.split(" ").includes(words(id))) return { space: F.id, x: sp.x, y: sp.y, face: sp.face ?? null };
      // (creator C30: a seat by its id — a patron's chair — at the side it's sat from)
      for (const F of F0) for (const st of F.seats ?? []) if (st.item && words(st.id) === w) { const a = H()?.seatApp?.(F.id, st.item, 9); if (a) return { space: F.id, x: a.x, y: a.y, face: null, seat: st.id }; }
      for (const F of F0) for (const r of F.rooms ?? []) if (words(r.id) === w || words(r.label) === w || words(r.label).replace(/^the /, "") === w.replace(/^the /, "")) return { space: F.id, x: (r.x0 + r.x1) / 2, y: r.y0 + (r.y1 - r.y0) * 0.6, face: null, room: r.id };
      return null;
    }
    function freeIn(floor, x, y) {
      const N = H()?.nav?.[floor]; if (!N?.free) return { x, y };
      const me = { id: "castProbe", navR: { rx: 4, ry: 2 } };
      if (N.free(x, y, me)) return { x, y };
      for (let r = 4; r < 40; r += 4) for (let a = 0; a < 8; a++) { const px = x + Math.cos(a * Math.PI / 4) * r, py = y + Math.sin(a * Math.PI / 4) * r * 0.7; if (N.free(px, py, me)) return { x: px, y: py }; }
      return { x, y };
    }
    // (creator C30, cast review 1: someone cast in two buildings has ONE day across them, each block naming the building
    // it happens in (b.bld): in any other building they're off the map, down the road — one place at a time)
    const hereId = () => V.BuildingRun?.doc?.id ?? null;
    const elsewhere = (b) => Boolean(b?.bld && hereId() && b.bld !== hereId());
    // where a block happens: { space: "out" | floor | "away", x, y, face, seat? }
    function target(C, b) {
      if (elsewhere(b)) return { space: "away", where: b.doing || b.where, bld: b.bld };
      const w = words(b.where), first = w.split(" ").filter((t) => t !== "the" && t !== "a")[0] ?? "";
      const sleep = kindOf(C, b) === "sleep";
      const spot = (role) => C.spots[role] ?? null;
      const asSpot = (sp) => (sp ? { space: sp.floor, x: sp.x, y: sp.y, face: sp.face } : null);
      if (!w || HOME_WORDS.has(first) || w.split(" ").some((t) => HOME_WORDS.has(t)) || words(C.doc.info?.home) === w) return asSpot(spot("home") ?? spot("start")) ?? (FL().length ? { space: 0, ...freeIn(0, 200, 150), face: null } : { space: "out", ...YARD.porch() });
      if (WORK_WORDS.has(first) || (C.doc.info?.location && words(C.doc.info.location) === w)) { const sp = asSpot(spot("work")); if (sp) return sp; }
      // (a placed piece the block uses — b.use: an object id the map editor let NPCs use — its use spot: shared/village-interact.js)
      if (b.use && V.Interact?.npcSpot) { const u = V.Interact.npcSpot(C.id, b.use); if (u) return { space: u.floor, x: u.x, y: u.y, face: u.face, use: u }; }
      // (a seat to sit on, indoors)
      const named = spotByName(w); if (named) return named;
      for (const t of w.split(" ")) if (YARD_WORDS[t]) { const p = YARD[YARD_WORDS[t]](); return { space: "out", x: p.x, y: p.y, face: null, yard: YARD_WORDS[t] }; }
      // (C30: a generated building's people with no bed here sleep off the map, down the road, never in its chairs)
      if (sleep && C.days.building && !spot("home")) return { space: "away", where: b.where };
      if (sleep) return asSpot(spot("home") ?? spot("start")) ?? { space: 0, ...freeIn(0, 200, 150) };
      return { space: "away", where: b.where };
    }

    // ---------------------------------------------------------------------------------------------- the schedule
    function blocksToday(C) {
      const D = C.days, rest = dayNow().getDay() === 0 && D.rest.length >= 2, rain = wet() && D.rain.length >= 2;
      return { list: rain ? D.rain : rest ? D.rest : D.blocks, variant: rain ? "rain" : rest ? "rest" : "weekday" };
    }
    function blockNow(C) {
      const { list, variant } = blocksToday(C), m = Math.floor(hourNow() * 60) % 1440;
      let hit = null;
      for (const b of list) { const a = minutes(b.from), z = minutes(b.to); if (a == null || z == null) continue; if (a <= z ? m >= a && m < z : m >= a || m < z) { hit = b; break; } }
      hit ??= list[list.length - 1] ?? DEFAULT_DAY[0];
      return { ...hit, variant, key: variant + "|" + hit.from + "|" + hit.where + "|" + (hit.doing ?? "") };
    }
    function kindOf(C, b) {
      const t = words((b.act ?? "") + " " + (b.doing ?? ""));
      if (/\b(asleep|sleep|sleeping|bed|bedtime|night)\b/.test(t)) return "sleep";
      if (/\b(eat|eating|dinner|supper|breakfast|lunch|meal|tea)\b/.test(t)) return "eat";
      if (/\b(cook|cooking|bake|baking|bread|oven)\b/.test(t)) return "cook";
      if (/\b(talk|chat|gossip|visit|visiting|errands|news)\b/.test(t)) return "talk";
      if (/\b(sit|sitting|rest|resting|read|reading|mending|knit|sew|porch)\b/.test(t)) return "sit";
      if (/\b(work|working|chores|forge|smith|teach|lessons|garden|gardening|water|sweep|mend|fix|shop|tend|feed)\b/.test(t)) return "work";
      if (/\b(walk|wander|stroll|play|playing|explore)\b/.test(t)) return "wander";
      return "idle";
    }

    // ---------------------------------------------------------------------------------------------- spawning
    function headOf(doc) { const a = doc.body?.age ?? "adult", h = clamp(doc.body?.height ?? 1, 0.85, 1.15); return Math.round(({ child: 34, teen: 40, adult: 44, elder: 41 }[a] ?? 44) * h * s); }
    function spawn(id0, o = {}) {
      const id = find(id0) ?? id0, doc = docOf(id);
      if (!doc) return `no character "${id0}" (known: ${known().map((k) => docOf(k).name).join(", ") || "none"})`;
      if (live.has(id)) return live.get(id);
      if (live.size >= CAP) return `at most ${CAP} cast members at once (despawn some)`;
      if (vil.npcs[id] && !vil.npcs[id].cast) return `"${id}" is one of the family`;
      const Lk = V.CastLook?.set(id, doc); if (!Lk) return "the humanoid isn't loaded (art3d/humanoid-rig.js, art3d/cast-rig.js)";
      const spots = {}; for (const sp of castSpots()) if (sp.who === id) spots[sp.role] ??= sp;
      const C = { id, doc, like: Lk.like, by: o.by ?? (Object.keys(spots).length ? "place" : "console"), spots, days: daysOf(doc), bank: SRC.dialogue[id] ?? (doc.dialogue?.lines ? doc.dialogue : null) ?? standIn(doc),
        f: null, away: false, hold: 0, recent: [], bed: null, confine: null, trips: { doors: 0, up: 0, down: 0, outs: 0, ins: 0, aways: 0, backs: 0, beds: 0, rounds: 0, uses: 0 }, lastDoor: null, barkAt: vil.rt + rnd(4, 12), greeted: null, seat: null, block: null, goal: null, chirp: voiceOf(doc), lastSeen: 0 };
      if (vil.STRIDE && !vil.STRIDE[id]) vil.STRIDE[id] = { ...(vil.STRIDE[C.like] ?? vil.STRIDE.mom), walk: (vil.STRIDE[C.like] ?? vil.STRIDE.mom).walk * clamp(doc.body?.height ?? 1, 0.85, 1.15) * (doc.body?.age === "child" ? 0.85 : 1) };
      const speed = (C.like === "grandpip" ? 13 : doc.body?.age === "child" ? 24 : 22) * s;
      const n = vil.addNpc({ id, cast: true, name: doc.name ?? id, about: [doc.info?.role, doc.info?.summary ?? doc.info?.personality?.summary].filter(Boolean).join(": "), x: 0, y: 0, speed, head: headOf(doc), face: "smile", visible: false, inside: false, dir: "S" },
        function* () { try { yield* brain(C); } catch (e) { console.warn("cast " + id + ":", e); yield 2; } });
      if (!n) { V.CastLook.del(id); return `couldn't add "${id}"`; }
      C.n = n; live.set(id, C);
      // where they start: asked for, else where they were saved, else their start spot / home, else beside Pip
      const saved = sv.npcs[id], at = o.at ?? (elsewhere(blockNow(C)) ? { space: "away" } : null) ?? (saved && saved.sp != null && (!saved.bld || !hereId() || saved.bld === hereId()) ? { space: saved.sp, x: saved.x, y: saved.y, dir: saved.dir, seat: saved.seat ?? null } : null) ?? (spots.start ?? spots.home ? { space: (spots.start ?? spots.home).floor, x: (spots.start ?? spots.home).x, y: (spots.start ?? spots.home).y, dir: (spots.start ?? spots.home).face } : null) ?? nearPip();
      putAt(C, at);
      if (o.by && o.by !== "place") C.by = o.by;
      save();
      return C;
    }
    function nearPip() {
      const h = H();
      if (pc.inside && h?.inside) { const q = h.pipIn(), p = freeIn(h.floor, q.x + 18, q.y + 6); return { space: h.floor, x: p.x, y: p.y, dir: "W" }; }
      return { space: "out", x: pc.x + 22 * s, y: pc.y + 8 * s, dir: "W" };
    }
    function putAt(C, at) {
      const n = C.n; C.away = false; C.seat = null; n.seated = false;
      if (at.space === "away") { C.f = null; C.away = true; n.visible = false; n.inside = false; const r = ROAD_OUT(); n.x = r.x; n.y = r.y; }
      else if (at.space === "out" || !H()) { C.f = null; n.inside = false; n.visible = true; n.x = at.x; n.y = at.y; n._g = null; }
      else { const fl = Number(at.space) || 0, p = freeIn(fl, at.x, at.y); C.f = { id: C.id, floor: fl, x: p.x, y: p.y, z: 0, dir: at.dir ?? "S", gait: 0, moving: false, navR: { rx: 4, ry: 2 } }; n.inside = true; n.visible = false; syncIn(C); }
      if (at.dir) { n.dir = at.dir; n.look = at.dir; }
      K.setAct(n, "stand");
      // (saved sitting down: back in that seat)
      if (at.seat && C.f) { C.seat = { item: at.seat.item, id: at.seat.id, from: { x: at.seat.fx ?? C.f.x, y: at.seat.fy ?? C.f.y } }; C.f.x = at.x; C.f.y = at.y; syncIn(C); n.seated = true; K.setAct(n, "sit"); }
    }
    function syncIn(C) { const h = H(); if (!C.f || !h) return; const o = h.origin(C.f.floor); C.n.x = o.x + C.f.x; C.n.y = o.y + C.f.y; }
    function despawn(what = "all") {
      let k = 0;
      for (const id of [...live.keys()]) if (what === "all" || id === what || find(what) === id) {
        const C = live.get(id); if (C.n.attention) { try { vil.attn?.end?.(C.n); } catch { /* */ } }
        vil.removeNpc(id); V.CastLook?.del(id); live.delete(id); delete sv.npcs[id]; k++;
      }
      save(); return k;
    }
    function voiceOf(doc) { const a = doc.body?.age, t = doc.body?.type; return a === "child" ? "pip" : t === "feminine" ? "mom" : "grandpip"; }

    // ---------------------------------------------------------------------------------------------- moving about
    const spaceOf = (C) => (C.away ? "away" : C.f ? C.f.floor : "out");
    // a generator that gives up when stop() says so (each wait is cut short too)
    function* until(gen, stop) {
      for (;;) {
        if (stop()) { try { gen.return?.(); } catch { /* */ } return false; }
        const r = gen.next(); if (r.done) return true;
        const v = r.value;
        if (typeof v === "function") yield (dt) => stop() || v(dt);
        else if (typeof v === "number") { let t = v; yield (dt) => stop() || (t -= dt) <= 0; }
        else yield v;
      }
    }
    // indoors on one floor: the floor's nav grid, the doors it passes held open, waiting while Pip has their attention
    function* walkIn(C, x, y, stop, o = {}) {
      const h = H(), f = C.f, n = C.n; if (!h || !f) return false;
      const N = h.nav?.[f.floor];
      const pts = N?.route ? N.route(f, x, y) : [{ x, y }];
      const speed = (n.speed ?? 22) * 1.2 * (o.fast ? 1.4 : 1), st = (vil.STRIDE?.[C.id]?.walk ?? 22);
      K.setAct(n, "walk");
      for (const p of pts) {
        let stuck = 0, best = Infinity;
        const ok = yield (dt) => {
          if (stop()) return true;
          if (n.attention || C.hold > 0) { f.moving = false; return false; }
          const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy), sp = speed * dt;
          if (d <= sp + 0.01) { f.x = p.x; f.y = p.y; return true; }
          f.x += dx / d * sp; f.y += dy / d * sp; f.dir = V.dirOf ? V.dirOf(dx, dy) : f.dir; f.gait = (f.gait + sp / st) % 1; f.moving = true; n.dir = f.dir;
          if (d < best - 0.05) { best = d; stuck = 0; } else if ((stuck += dt) > 3) { f.x = p.x; f.y = p.y; return true; }   // (never stuck for good: on to the next point)
          if (N?.watch) { f.navWatch = true; N.watch(f, dt, sp); }   // (the unstick net: walked into a piece, it glides out to the nearest free spot: shared/village-nav.js)
          holdDoors(C); syncIn(C);
          return false;
        };
        void ok;
        if (stop()) break;
      }
      f.moving = false; syncIn(C); K.setAct(n, "stand");
      return !stop();
    }
    function holdDoors(C) {
      const h = H(), f = C.f; if (!h || !f) return;
      const F = FL()[f.floor]; if (!F?.doors?.length) return;
      h.doorHold ??= {};
      for (const d of F.doors) { const cy = d.y0 != null ? (d.y0 + d.y1) / 2 : d.cy ?? d.y; if (Math.abs(f.x - (d.x ?? d.cx)) < 16 && Math.abs(f.y - cy) < 18 && !d.lock?.locked) { const hd = h.doorHold[d.id]; if (!hd || hd.cast || hd.until <= game.t) { h.doorHold[d.id] = { until: game.t + 0.35, open: true, cast: true }; if (C.lastDoor !== d.id) { C.lastDoor = d.id; C.trips.doors++; } } } }
    }
    // up or down the stairs, step by step, on the family's own paths (house.STAIR; another stair of the building: its own
    // path, house.stairHop's climb — map editor P13)
    function* climb(C, up, c = null) {
      const h = H(), f = C.f, n = C.n, S = h?.STAIR; if ((!S && !c?.path) || !f) return;
      const Pth = c?.path ?? (up ? S.upPath : S.downPath), dur = c?.dur ?? (up ? 3.4 : 3); let t = 0; C.trips[up ? "up" : "down"]++; C.lastDoor = null;
      K.setAct(n, "walk");
      yield (dt) => {
        if (n.attention) return false;
        t += dt / dur; const k = Math.min(1, t);
        let i = 0; while (i < Pth.length - 2 && k > Pth[i + 1].k) i++;
        const a = Pth[i], b = Pth[i + 1], u = clamp((k - a.k) / (b.k - a.k), 0, 1);
        f.floor = b.f === a.f ? a.f : (u < 1 ? a.f : b.f); f.x = a.x + (b.x - a.x) * u; f.y = a.y + (b.y - a.y) * u; f.z = h.zAt?.(f.floor, f.x, f.y) ?? 0;
        f.moving = true; f.dir = up ? "N" : "S"; n.dir = f.dir; f.gait = (f.gait + dt * 1.5) % 1; syncIn(C);
        return k >= 1;
      };
      const e = Pth[Pth.length - 1]; f.floor = e.f; f.x = e.x; f.y = e.y; f.z = 0; f.moving = false; syncIn(C);
    }
    // out through the front door into the yard (and back in)
    function* goOut(C, stop) {
      const n = C.n;
      for (let g = 0; g < 4 && C.f && C.f.floor !== 0; g++) {   // (down to the ground floor by the building's stairs)
        const hop = H().stairHop?.(C.f.floor, 0, C.id, false, C.f);
        if (hop) { if (!(yield* walkIn(C, hop.x, hop.y, stop))) return false; yield* climb(C, hop.up, hop.climb(C.f)); }
        else { if (!(yield* walkIn(C, H().STAIR.downPath[0].x, H().STAIR.downPath[0].y, stop))) return false; yield* climb(C, false); }
      }
      if (C.f) { const d = DOOR_IN(); if (!(yield* walkIn(C, d.x, d.y + 4, stop))) return false; }
      vil.house.door = 1; K.sfx("door", L.doorPt); yield 0.35;
      C.f = null; n.inside = false; n.visible = true; n.x = L.doorPt.x; n.y = L.doorPt.y - 2 * s; n.dir = "S"; n.seated = false; n._g = null; C.trips.outs++; C.lastDoor = null;
      yield* K.moveTo(n, L.doorPt.x, L.doorPt.y + 6 * s);
      vil.house.door = 0; K.sfx("latch", L.doorPt);
      return true;
    }
    function* goIn(C, stop) {
      const n = C.n;
      if (!(yield* until(K.moveTo(n, L.doorPt.x, L.doorPt.y), stop))) return false;
      n.dir = "N"; vil.house.door = 1; K.sfx("door", L.doorPt); yield 0.45;
      const d = DOOR_IN(); C.f = { id: C.id, floor: 0, x: d.x, y: d.y, z: 0, dir: "N", gait: 0, moving: false, navR: { rx: 4, ry: 2 } };
      n.visible = false; n.inside = true; n.seated = false; syncIn(C); C.trips.ins++;
      yield 0.3; vil.house.door = 0; K.sfx("latch", L.doorPt);
      return true;
    }
    function* leave(C, stop) {
      const n = C.n, r = ROAD_OUT();
      if (!(yield* until(K.moveTo(n, r.x, r.y), stop))) return false;
      n.visible = false; C.away = true; C.trips.aways++; return true;
    }
    function* comeBack(C) {
      const n = C.n, r = ROAD_OUT(); C.away = false; C.trips.backs++; n.x = r.x; n.y = r.y; n.visible = true; n.inside = false; n._g = null; n.dir = "W"; yield 0;
    }
    // anywhere from anywhere: the yard, any floor of the house, off the farm
    function* goTo(C, T, stop) {
      const n = C.n;
      if (C.bed) getUp(C);
      if (C.seat) yield* standUp(C);
      for (let guard = 0; guard < 8 && !stop(); guard++) {
        const sp = spaceOf(C);
        if (T.space === "away") { if (sp === "away") return true; if (sp !== "out") { if (!(yield* goOut(C, stop))) return false; continue; } return yield* leave(C, stop); }
        if (sp === "away") { yield* comeBack(C); continue; }
        if (T.space === "out") { if (sp !== "out") { if (!(yield* goOut(C, stop))) return false; continue; } return yield* until(K.moveTo(n, T.x, T.y, { face: T.face ?? null }), stop); }
        // indoors
        if (sp === "out") { if (!H()) { n.x = L.doorPt.x; return true; } if (!(yield* goIn(C, stop))) return false; continue; }
        const want = Number(T.space) || 0;
        if (want === 2 || sp === 2) { /* (the cellar: they never go down; its things stay the family's) */ if (sp === 2) { putAt(C, { space: 0, ...DOOR_IN() }); continue; } return yield* walkIn(C, DOOR_IN().x, DOOR_IN().y - 40, stop); }
        if (sp !== want) {
          // (the first stair on the way: house.stairHop, any stair of the building; the hall stair's own paths else)
          const hop = H().stairHop?.(sp, want, C.id, false, C.f);
          if (hop) { if (!(yield* walkIn(C, hop.x, hop.y, stop))) return false; yield* climb(C, hop.up, hop.climb(C.f)); continue; }
          const S = H().STAIR;
          if (sp === 0) { if (!(yield* walkIn(C, S.upPath[0].x, S.upPath[0].y, stop))) return false; yield* climb(C, true); }
          else { if (!(yield* walkIn(C, S.downPath[0].x, S.downPath[0].y, stop))) return false; yield* climb(C, false); }
          continue;
        }
        const p = keepIn(C, freeIn(want, T.x, T.y));
        const ok = yield* walkIn(C, p.x, p.y, stop);
        if (ok && T.face) { n.dir = T.face; n.look = T.face; if (C.f) C.f.dir = T.face; }
        return ok;
      }
      return false;
    }

    // ---------------------------------------------------------------------------------------------- seats indoors
    function freeSeat(C, prefer = null, roomId = null) {
      const h = H(), fl = C.f?.floor ?? 0, F = FL()[fl]; if (!h?.seatApp || !F?.seats) return null;   // (C30: any floor; the block's own seat first)
      const used = new Set([...live.values()].filter((q) => q !== C && (q.seat || q.seatWant)).map((q) => q.seat?.item ?? q.seatWant));
      const cands = F.seats.filter((q) => q.item && !q.who && !q.play && !used.has(q.item) && !(pc.using?.id && String(pc.using.id).endsWith(q.id.replace(/^s_/, ""))));
      // (a prisoner only sits inside the cell: never at the sheriff's desk)
      // (and anyone eating in a room by name sits in THAT room, or eats standing: never off to the next room's chairs)
      const Rm = C.confine ?? (roomId != null ? (F.rooms ?? []).find((r) => r.id === roomId && r.x1 != null) ?? null : null);
      if (Rm) { const R = Rm; for (let i = cands.length - 1; i >= 0; i--) { const a = h.seatApp(fl, cands[i].item, 0); if (!a || a.x < R.x0 || a.x > R.x1 || a.y < R.y0 || a.y > R.y1) cands.splice(i, 1); } }
      if (!cands.length) return null;
      if (prefer) { const own = cands.find((q) => q.id === prefer || q.item === prefer); if (own) return own; }
      const near = C.f ? cands.sort((a, b) => dist(h.seatApp(fl, a.item, 0), C.f) - dist(h.seatApp(fl, b.item, 0), C.f)) : cands;
      return near[0];
    }
    const dist = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 1e9);
    function* sitDown(C, seat) {
      const h = H(), n = C.n, fl = C.f?.floor ?? 0, ap = h.seatApp(fl, seat.item, 9), at = h.seatApp(fl, seat.item, 0); if (!ap || !at) return false;
      C.seatWant = seat.item;
      const walked = yield* walkIn(C, ap.x, ap.y, () => false); C.seatWant = null;
      if (!walked) return false;
      const BACK = { N: "S", S: "N", E: "W", W: "E", NE: "SW", SW: "NE", NW: "SE", SE: "NW" };
      C.seat = { item: seat.item, id: seat.id, from: { x: C.f.x, y: C.f.y } }; C.f.x = at.x; C.f.y = at.y; syncIn(C);
      n.dir = n.look = C.f.dir = BACK[ap.face] ?? "S"; n.seated = true; K.setAct(n, "sit");
      return true;
    }
    function* standUp(C) {
      const n = C.n; if (!C.seat) return;
      const fr = C.seat.from; C.seat = null; n.seated = false; K.setAct(n, "stand");
      if (C.f && fr) { C.f.x = fr.x; C.f.y = fr.y; syncIn(C); }
      yield 0.3;
    }

    // ---------------------------------------------------------------------------------------------- the day (the brain)
    const actsOf = (C) => ACTS[C.like] ?? ACTS.mom;
    const known1 = (C, a) => a && (V.Actions?.has?.(a) || ["stand", "walk", "sit", "talk", "idle", ...Object.keys(ONE_SHOT), ...Object.values(ACTS[C.like] ?? {}).flat()].includes(a));
    function roleAction(C) {
      const slug = String(C.id).replace(/^ch_/, ""), A = V.Actions;
      if (!A?.list) return null;
      const mine = A.list().filter((a) => a.who === C.id || a.id.startsWith("ac_" + slug + "_"));
      return (mine.find((a) => /work/.test(a.id)) ?? mine[0])?.id ?? null;
    }
    function setAct(C, a) { const n = C.n; K.setAct(n, a, ONE_SHOT[a] ?? (V.Actions?.has?.(a) && !V.Actions.get(a)?.loop ? V.Actions.dur(a) : 0)); }
    function* doFor(C, a, sec, stop) { setAct(C, a); let t = 0; yield (dt) => stop() || C.hold > 0 || (C.n.attention ? false : (t += dt) >= sec); }
    function* activity(C, b, T, stop) {
      const n = C.n, kind = kindOf(C, b), A = actsOf(C);
      if (T.space === "away") { yield stop; return; }
      if (kind === "sleep") { yield* sleepFor(C, stop); return; }
      // (using a placed piece: its chair → sit in it; else face it and use it — a stove lit or tended — then go on as usual)
      if (T.use && C.f && !C.seat) {
        if (T.use.seat && C.f.floor === 0) yield* sitDown(C, T.use.seat);
        else { n.dir = n.look = C.f.dir = T.use.face ?? n.dir; setAct(C, "reach"); yield 0.6; T.use.run(C.id); C.used = (C.used ?? 0) + 1; }
      }
      if ((kind === "sit" || kind === "eat") && C.f && !C.seat && (C.f.floor === 0 || b.seat)) { const seat = freeSeat(C, b.seat ?? null, b.seat ? null : T.room ?? null); if (seat) yield* sitDown(C, seat); }
      // (creator C30: a round past the cells; pacing a cell; the work piece used at the start of the block)
      if (b.round?.length && C.f) { yield* rounds(C, b, stop); return; }
      if (b.act === "pace" && C.f) { yield* pace(C, T, stop); return; }
      if (b.at && C.f) yield* useWork(C, b);
      const explicit = known1(C, b.act) && !["idle", "sit", ""].includes(b.act) ? b.act : null;
      const role = kind === "work" ? roleAction(C) : null;
      const cyc = (b.acts ?? []).filter((a) => known1(C, a) || RIG_ACTS.has(a));
      let k = 0;
      while (!stop()) {
        if (C.hold > 0) { still(C); yield 0.25; continue; }
        if (b.at && k > 0 && k % 4 === 0) yield* useWork(C, b);
        const main = explicit ?? role ?? (cyc.length && !C.seat ? cyc[k % cyc.length] : null) ?? (C.seat ? "sit" : kind === "work" ? pick(spaceOf(C) === "out" ? A.workOut : A.work) : kind === "cook" ? pick(A.cook) : kind === "eat" ? (C.seat ? "sit" : pick(A.eat)) : kind === "talk" ? pick(A.talk) : "stand");
        yield* doFor(C, main, rnd(5, 10), stop);
        if (stop()) break;
        // a fidget now and then; a step about (never off their spot for long); a word with another cast member
        k++;
        if (!C.seat && Math.random() < 0.45) yield* doFor(C, pick(A.fidget), ONE_SHOT[A.fidget[0]] ?? 1.6, stop);
        else if (C.seat && Math.random() < 0.3) { n.face = pick(["smile", "dreamy", "happy"]); yield 1.5; }
        if (!C.seat && kind !== "work" && Math.random() < (kind === "wander" ? 0.8 : 0.3)) yield* stepAbout(C, T, stop, kind === "wander" ? 60 : 18);
        if (!C.seat && Math.random() < 0.25) yield* chatWithNeighbour(C, stop);
        void k;
      }
      if (C.seat && kindOf(C, blockNow(C)) !== kind) yield* standUp(C);
    }
    function* stepAbout(C, T, stop, r) {
      const sp = spaceOf(C), a = Math.random() * Math.PI * 2, d = rnd(6, r) * s;
      if (sp === "out") { const x = clamp((T.x ?? C.n.x) + Math.cos(a) * d, L.bounds.x0 + 20 * s, L.bounds.x1 - 20 * s), y = clamp((T.y ?? C.n.y) + Math.sin(a) * d * 0.6, L.bounds.y0 + 20 * s, L.bounds.y1 - 12 * s); yield* until(K.moveTo(C.n, x, y), stop); }
      else if (C.f) { const p = keepIn(C, freeIn(C.f.floor, (T.x ?? C.f.x) + Math.cos(a) * d * 0.6, (T.y ?? C.f.y) + Math.sin(a) * d * 0.4)); yield* walkIn(C, p.x, p.y, stop); }
    }
    // ---- creator C30: life in a generated building
    // (a cell keeps its prisoner: every point they walk to is inside its room, 6 px off the walls and bars)
    function keepIn(C, p) { const R = C.confine; if (!R || !C.f || C.f.floor !== R.floor) return p; return { x: clamp(p.x, R.x0 + 6, R.x1 - 6), y: clamp(p.y, R.y0 + 8, R.y1 - 4) }; }
    function confineOf(C, b) {
      if (!b?.confine) return null;
      const doc = V.BuildingRun?.doc; let out = null;
      (doc?.floors ?? []).forEach((f, i) => { const r = (f.rooms ?? []).find((q) => q.id === b.confine); const q = r?.area?.rects?.[0]; if (q) { const fl = f.gameIndex ?? (f.level === 0 ? 0 : f.level === 1 ? 1 : f.level === -1 ? 2 : i); const door = (f.objects ?? []).find((o) => o.a === "pr_cell_door" && String(o.id).startsWith(b.confine + "_")); out = { floor: fl, x0: q[0], y0: q[1], x1: q[2], y1: q[3], room: r.id, door: door ? f.id + "/" + door.id : null }; } });
      return out;
    }
    // a walk past every guard spot (the cells' doors), a pause at each, looking in; a word through the bars now and then
    function* rounds(C, b, stop) {
      const n = C.n;
      while (!stop()) {
        for (const id of b.round) {
          if (stop()) return;
          const T2 = spotByName(words(id)); if (!T2 || T2.space !== C.f?.floor) continue;
          // (a colleague already standing watch there: a step to the side of them, never on top)
          const busy = [...live.values()].some((q) => q !== C && q.f && q.f.floor === T2.space && Math.hypot(q.f.x - T2.x, q.f.y - T2.y) < 12);
          const p2 = busy ? freeIn(T2.space, T2.x + 16, T2.y + 2) : T2;
          if (!(yield* walkIn(C, p2.x, p2.y, stop))) return;
          n.dir = n.look = C.f.dir = T2.face ?? "N"; C.trips.rounds++;
          yield* doFor(C, pick(["stand", "gaze", "stand"]), rnd(2.5, 5), stop);
          if (!n.bubble && Math.random() < 0.3) { const q = pickLine(C, "bark"); if (q) K.say(C.id, q.text, (MOOD[q.mood] ?? MOOD.neutral)[1], 2.2); }
        }
        yield 0;
      }
    }
    // a prisoner pacing the cell: a few steps, a pause, back again (never out of it)
    function* pace(C, T, stop) {
      while (!stop()) {
        const R = C.confine, f = C.f; if (!f) return;
        const p0 = R ? { x: rnd(R.x0 + 8, R.x1 - 8), y: rnd(R.y0 + 14, R.y1 - 6) } : { x: (T.x ?? f.x) + rnd(-14, 14), y: (T.y ?? f.y) + rnd(-6, 6) };
        const p = keepIn(C, freeIn(f.floor, p0.x, p0.y));
        yield* walkIn(C, p.x, p.y, stop);
        yield* doFor(C, pick(["stand", "sigh", "stand", "yawn"]), rnd(1.5, 3.5), stop);
      }
    }
    // the work piece used (its NPC use: shared/village-interact.js, a stove lit or tended), facing it
    function* useWork(C, b) {
      const u = V.Interact?.npcSpot?.(C.id, b.at); if (!u || !C.f || u.floor !== C.f.floor) return;
      const n = C.n, it = u.it; if (it) { const dx = it.x - C.f.x, dy = (it.y ?? C.f.y) - C.f.y; n.dir = n.look = C.f.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "E" : "W") : (dy > 0 ? "S" : "N"); }
      setAct(C, (it && !C.n.sceneBy && V.ActSets?.npcAct?.(it)) || "reach"); yield 0.6; try { u.run(C.id); C.trips.uses++; } catch (e) { console.warn("cast use:", e); }   // (creator C40.4: the piece's family's act, once one's made for anyone)
    }
    // a bed: their home spot's, on the floor they're on and near enough (a prisoner's cot, the deputies' rope beds)
    function bedOf(C) {
      const sp = C.spots.home; if (!sp?.bed || !C.f || C.f.floor !== sp.floor) return null;
      const it = H()?.itemById?.(sp.floor, sp.bed); if (!it) return null;
      return Math.hypot(sp.x - C.f.x, sp.y - C.f.y) < 120 ? { floor: sp.floor, item: sp.bed, x: sp.x, y: sp.y } : null;
    }
    function getUp(C) { const b = C.bed; if (!b) return; C.bed = null; if (C.f) { C.f.x = b.x; C.f.y = b.y; syncIn(C); } C.n.face = "smile"; }
    // ---- the keys they carry (the building's keys whose start names them); Pip may be handed one (a story's flag, or
    // the API a quest or a scene calls) and give it back; their own lines for it (bank.hooks: keyGive / keyTake / keyNo)
    sv.keys ??= {};
    const keyFns = new Set();
    function keysOf(C) {
      const doc = V.BuildingRun?.doc, mine = (doc?.keys ?? []).filter((k) => k.start?.kind === "carried" && k.start.who === C.id).map((k) => k.id);
      return [...new Set([...mine, ...(C.doc.info?.carries ?? []).filter((k) => (doc?.keys ?? []).some((q) => q.id === k))])].filter((k) => sv.keys[k] !== "pip");
    }
    const hookLine = (C, cat, d) => { const L0 = C.bank?.hooks?.[cat] ?? []; return L0.length ? pick(L0) : { text: d, mood: "warm" }; };
    function keySay(C, q) { if (!startTalk(C, (function* () { yield* speak(C, q); })())) K.say(C.id, q.text, (MOOD[q.mood] ?? MOOD.neutral)[1], 2.6); }
    function handKey(id, keyId = null, o = {}) {
      const C = live.get(find(id) ?? id); if (!C) return false;
      const ks = keysOf(C), k = keyId ?? ks[0]; if (!k || !ks.includes(k)) return false;
      if (!game.inv?.add?.(k, 1)) return false;
      sv.keys[k] = "pip"; save();
      if (o.quiet !== true) keySay(C, hookLine(C, "keyGive", "Here. Mind you bring it back."));
      for (const fn of keyFns) { try { fn({ who: C.id, key: k, to: "pip" }); } catch { /* */ } }
      return true;
    }
    function takeKey(id, keyId = null, o = {}) {
      const C = live.get(find(id) ?? id); if (!C) return false;
      const k = keyId ?? Object.keys(sv.keys).find((q) => sv.keys[q] === "pip" && (V.BuildingRun?.doc?.keys ?? []).some((z) => z.id === q && z.start?.who === C.id)); if (!k || sv.keys[k] !== "pip") return false;
      const i = game.inv?.slots?.findIndex((q) => q?.kind === k) ?? -1; if (i >= 0) { game.inv.take(i); game.inv.render?.(); }
      delete sv.keys[k]; save();
      if (o.quiet !== true) keySay(C, hookLine(C, "keyTake", "Thank you kindly. Back on my belt."));
      for (const fn of keyFns) { try { fn({ who: C.id, key: k, to: C.id }); } catch { /* */ } }
      return true;
    }
    // (people indoors on a floor: in the way of a pushed crate, their weight on a plate)
    const bodies = (floor) => [...live.values()].filter((C) => C.f && C.f.floor === floor && !C.away && !C.n.hidden).map((C) => ({ id: C.id, x: C.f.x, y: C.f.y, bed: Boolean(C.bed), seated: Boolean(C.seat) }));
    function* sleepFor(C, stop) {
      const n = C.n;
      // (creator C30: their own bed, lain in, the quilt over them; else a free seat as before)
      const bed = !C.seat && !C.bed ? bedOf(C) : null;
      if (bed && (yield* walkIn(C, bed.x, bed.y, stop))) { C.bed = bed; C.trips.beds++; }
      else if (C.f && C.f.floor === 0 && !C.seat && !C.bed) { const seat = freeSeat(C); if (seat) yield* sitDown(C, seat); }
      setAct(C, C.seat ? "sit" : "stand"); n.face = "sleep";
      let z = 0;
      yield (dt) => {
        if (stop()) return true;
        if (n.attention) return false;
        n.face = "sleep";
        if ((z += dt) > 2.2) { z = 0; const q = spaceOf(C) === "out" ? { x: n.x, y: n.y } : { x: n.x, y: n.y }; vil.parts.push({ type: "zzz", x: q.x + 3 * s, y: q.y, z: (n.head ?? 40) * (C.seat ? 0.8 : 1), vx: 5 * s, vy: 0, vz: 7 * s, t: 0, life: 1.6, s: 0 }); }
        return false;
      };
      getUp(C);
      n.face = "smile"; setAct(C, actsOf(C).fidget.includes("yawn") ? "yawn" : "stand");
      yield 1.2;
    }
    // two cast members side by side, both idle: a word or two (a little scene on the stage, so it never cuts across one)
    function* chatWithNeighbour(C, stop) {
      const n = C.n, sp = spaceOf(C); if (sp !== "out" || n.attention) return;
      const o = [...live.values()].find((q) => q !== C && spaceOf(q) === "out" && !q.n.attention && !q.hold && !q.n.sceneBy && Math.hypot(q.n.x - n.x, q.n.y - n.y) < 40 * s && !q.n.bubble);
      if (!o || !K.scene) return;
      const ok = yield* K.scene("castChat", [C.id, o.id], function* () {
        o.hold = 6; n.dir = n.look = K.dirOf(o.n.x - n.x, o.n.y - n.y); o.n.dir = o.n.look = K.dirOf(n.x - o.n.x, n.y - o.n.y);
        yield* speak(C, pickLine(C, "smalltalk") ?? pickLine(C, "greeting")); yield 0.4;
        yield* speak(o, pickLine(o, "reaction") ?? pickLine(o, "smalltalk")); o.hold = 0;
      }, { prio: 1 });
      void ok; void stop;
    }
    const MOVING = new Set(["walk", "trot", "run", "hurry", "tiptoe", "strut"]);
    function still(C) { const n = C.n; if (MOVING.has(n.act)) K.setAct(n, "stand"); if (C.f) C.f.moving = false; }
    function* brain(C) {
      const n = C.n;
      for (;;) {
        if (C.hold > 0) { still(C); yield 0.25; continue; }
        const b = blockNow(C), key = b.key; C.block = b;
        const stop = () => blockNow(C).key !== key || C.hold > 0 || C.redo;
        C.redo = false;
        C.confine = confineOf(C, b);
        const T = target(C, b); C.goal = T;
        if (n.face === "sleep" && kindOf(C, b) !== "sleep") n.face = "smile";
        // (already sitting where this block wants them, e.g. back from a reload in their seat: they stay put)
        const sitting = (C.seat || C.bed) && ["sit", "eat", "sleep"].includes(kindOf(C, b)) && spaceOf(C) === T.space && (!C.bed || kindOf(C, b) === "sleep");
        if (!sitting) yield* goTo(C, T, stop);
        if (stop()) { still(C); yield 0; continue; }
        yield* activity(C, b, T, stop);
        still(C);
        yield 0;
      }
    }

    // ---------------------------------------------------------------------------------------------- talking
    const relOf = (id) => (sv.rel[id] ??= { pts: 0, talks: 0, day: null, giftDay: null, gifts: {} });
    function level(C) {
      const base = (C.doc.info?.relationships ?? []).find((r) => /\bpip\b/i.test(r.who ?? ""))?.level ?? 0;
      return clamp(Math.round(base + relOf(C.id).pts / 10), -3, 5);
    }
    // a line from their bank: the category, then the time of day / weather / who / topic / level that fit; the relationship
    // nudges it (friends get the warm lines, strangers the polite ones); the last dozen said aren't repeated
    function pickLine(C, cat, o = {}) {
      const cx = V.Dialogue ? V.Dialogue.ctx(game, C, { level: level(C), talks: relOf(C.id).talks }) : null;   // (creator C14: a line's conditions, shared/village-dialogue.js)
      const all = (C.bank?.lines ?? []).filter((q) => q.cat === cat && q.text && (!cx || V.Dialogue.allows(q, cx))); if (!all.length) return null;
      const lv = level(C), w = wet() ? (vil.weather?.st?.snow > 0.3 ? "snow" : "rain") : (vil.weather?.st?.wind ?? 0) > 0.6 ? "wind" : "sun", t = tod();
      const score = (q) => {
        let sc = Math.random() * 0.6;
        const when = words(q.when), wth = words(q.with);
        if (cat === "greeting" || cat === "farewell") { if (when === t) sc += 3; else if (when && when !== "any") sc -= 4; }
        if (cat === "weather") { if (when === w) sc += 3; else if (when) sc -= 1.5; }
        if (cat === "story") { const need = Number(q.when); if (Number.isFinite(need) && need > lv) sc -= 99; else sc += 1; }
        if (cat === "gift" && o.when) { if (when === o.when) sc += 5; else sc -= 8; if (o.topic && words(q.topic) && words(o.topic).includes(words(q.topic))) sc += 2; }
        if (cat === "smalltalk" && o.topic) { if (words(q.topic) === words(o.topic)) sc += 3; }
        if (cat === "family") { if (o.with && wth === o.with) sc += 4; else if (o.with) sc -= 2; }
        if (wth === "stranger") sc += lv <= 0 && relOf(C.id).talks < 2 ? 2 : -2;
        if (wth === "friend" || wth === "pip") sc += lv >= 2 ? 1.5 : wth === "pip" ? 0.3 : -1;
        if (q.mood === "cross" || q.mood === "sad") sc += lv < 0 ? 0.8 : -0.6;
        if (cx && V.Dialogue.condOf(q)) sc += 6;   // (C14: a line whose conditions hold wins over the plain ones, even a topic match for a friend)
        if (C.recent.includes(q.text)) sc -= 6;
        return sc;
      };
      let best = null, bs = -Infinity; for (const q of all) { const v = score(q); if (v > bs) { bs = v; best = q; } }
      if (bs < -50) return null;
      C.recent.push(best.text); if (C.recent.length > 12) C.recent.shift();
      return best;
    }
    function* speak(C, q, o = {}) {
      if (!q) return;
      const n = C.n, [face, vm] = MOOD[q.mood] ?? MOOD.neutral;
      n.face = face === "neutral" ? "smile" : face;
      K.say(C.id, q.text, vm, o.dur);
      const len = clamp(1.4 + q.text.length * 0.06, 1.6, 4.5), syl = n.talk?.syl, end = Array.isArray(syl) && syl.length ? (syl[syl.length - 1].t ?? 0) + (syl[syl.length - 1].dur ?? 0) + 0.3 : 0;
      yield Math.max(len, end);
    }
    const pipSay = (t, m = "happy") => (host.pipSay ? host.pipSay(t, m) : pc.say?.(t, m));
    const isAsleep = (C) => C.n.face === "sleep" && kindOf(C, blockNow(C)) === "sleep";
    function* talkScript(C) {
      const n = C.n, r = relOf(C.id), A = actsOf(C);
      if (isAsleep(C)) { yield* speak(C, { text: pick(["Mm… five more minutes…", "Zzz… hm? Not now, Pip…", "Mmph… g'night, Pip."]), mood: "tired" }); n.face = "sleep"; return; }
      setAct(C, n.seated ? "sit" : A.greet);
      const first = r.day !== dayKey();
      if (first) {
        yield* speak(C, pickLine(C, "greeting", {}));
        r.day = dayKey(); r.pts += 2; r.talks++; C.greeted = dayKey();
        yield 0.2; pipSay(pick(level(C) >= 2 ? ["Hi! It's me again!", "Hello, friend!", `Hi, ${firstName(C)}!`] : ["Hi!", "Hello!", `Hi, ${firstName(C)}! I'm Pip!`]));
        yield 1.4;
      }
      setAct(C, n.seated ? "sit" : pick(A.talk));
      // (creator C30: a story's flag "give:<key>" (a quest, a scene) and they hand Pip that key, once)
      { const k = keysOf(C).find((q) => V.Interact?.flagOn?.("give:" + q)); if (k && game.inv?.add?.(k, 1)) { sv.keys[k] = "pip"; V.Interact?.setFlag?.("give:" + k, false); yield* speak(C, hookLine(C, "keyGive", "Here. Mind you bring it back.")); for (const fn of keyFns) { try { fn({ who: C.id, key: k, to: "pip" }); } catch { /* */ } } save(); return; } }
      // (who's around: the family nearby gets a mention; the weather when it's doing something; a story line once they
      // know him well enough; else small talk by their topics, one after another)
      // (creator C14: a branching chat from their bank or a quest, when its conditions hold: shared/village-dialogue.js)
      const chat = V.Dialogue?.chatFor(game, C, V.Dialogue.ctx(game, C, { level: level(C), talks: r.talks }), C.bank);
      if (chat) { r.pts += game.quests?.relPending?.(C.id) ?? 0; yield* V.Dialogue.runChat(game, C, chat, { speak: (q) => speak(C, q), pipSay, rel: (k) => { r.pts += k; }, ctx: { level: level(C), talks: r.talks } }); save(); return; }
      const famNear = ["mom", "grandpip", "biscuit"].find((id) => { const m = vil.npcs[id]; return m?.visible && !n.inside && Math.hypot(m.x - n.x, m.y - n.y) < 90 * s; });
      const topics = C.doc.info?.topics ?? [];
      const roll = Math.random();
      let q = null;
      if (famNear && roll < 0.35) q = pickLine(C, "family", { with: famNear });
      if (!q && wet() && roll < 0.5) q = pickLine(C, "weather");
      if (!q && r.talks > 2 && roll > 0.8) q = pickLine(C, "story");
      if (!q) { const tp = topics.length ? topics[(r.topic = ((r.topic ?? -1) + 1) % topics.length)] : null; q = pickLine(C, "smalltalk", { topic: tp }); }
      yield* speak(C, q);
      if (!first && Math.random() < 0.4) { yield 0.3; pipSay(pick(["Neat!", "Wow!", "Really?", "Heh!", "Uh-huh!"])); yield 1.1; if (Math.random() < 0.6) yield* speak(C, pickLine(C, "reaction")); }
      if (Math.random() < 0.35 && !n.seated) setAct(C, A.laugh);
      save();
    }
    function* farewell(C) { yield* speak(C, pickLine(C, "farewell")); }

    // ---- gifts: what Pip has in his hands (or the hotbar), if it's something one can give
    const INV = () => V.Inventory;
    function inHand() {
      const it = (k) => INV()?.ITEMS?.[k];
      const ok = (k) => { const d = it(k); return Boolean(d && !d.wear && !d.weapon && !d.equip && !d.tool && !d.held && !/^key:/.test(k)); };
      if (pc.carrying) { const k = game.inv?.kindOfObj?.(pc.carrying) ?? pc.carrying.kind; return ok(k) ? { kind: k, carried: pc.carrying } : null; }
      const inv = game.inv, sl = inv?.slots?.[inv?.hot]; return sl && ok(sl.kind) ? { kind: sl.kind, slot: inv.hot } : null;
    }
    const nameOf = (k) => INV()?.ITEMS?.[k]?.name ?? k;
    function reactTo(C, kind) {
      const I = C.doc.info ?? {}, w = words(kind.replace(/([A-Z])/g, " $1") + " " + nameOf(kind)), has = (list) => (list ?? []).find((x) => { const t = words(x).split(" ").filter((q) => q.length > 2 && !["the", "and", "jar", "bit", "some"].includes(q)); return t.some((q) => w.split(" ").some((v) => v === q || v === q + "s" || q === v + "s" || (q.length > 3 && v.startsWith(q.slice(0, 4))))); });
      if (has(I.gifts)) return { when: "love", topic: has(I.gifts) };
      if (has(I.dislikes)) return { when: "dislike", topic: has(I.dislikes) };
      if (has(I.likes)) return { when: "like", topic: has(I.likes) };
      return { when: "neutral", topic: "" };
    }
    function takeItem(h) {
      if (h.carried && pc.carrying === h.carried) { pc.carrying = null; try { game.world.remove(h.carried.id); } catch { /* */ } return true; }   // (else: the hotbar's thing in hand, from its slot, as gifts.js)
      const inv = game.inv; let i = inv.slots[inv.hot]?.kind === h.kind ? inv.hot : inv.slots.findIndex((q) => q?.kind === h.kind);
      if (i < 0) return false; inv.take(i); inv.render?.(); return true;
    }
    function* giftScript(C, h) {
      const n = C.n, r = relOf(C.id), A = actsOf(C);
      // (creator C14: a chat that asks for what Pip's holding (a quest's "bring me an egg") takes the gift's place)
      { const ch = V.Dialogue?.chatFor(game, C, V.Dialogue.ctx(game, C, { level: level(C), talks: r.talks }), C.bank); const want = ch?.if?.item; if (ch && (Array.isArray(want) ? want : [want]).includes(h.kind)) { yield* V.Dialogue.runChat(game, C, ch, { speak: (q) => speak(C, q), pipSay, rel: (k) => { r.pts += k; }, ctx: { level: level(C), talks: r.talks } }); save(); return; } }
      if (r.giftDay === dayKey()) { yield* speak(C, { text: pick(["You're too kind, Pip! One's plenty for today.", "Another? Save it for tomorrow, sweet pea.", "Bless you, but one a day is plenty!"]), mood: "warm" }); return; }
      pipSay(pick([`This is for you, ${firstName(C)}!`, "I brought you something!", "Here, it's for you!"]));
      yield 1.2;
      if (!takeItem(h)) return;
      const R0 = reactTo(C, h.kind);
      r.giftDay = dayKey(); r.gifts[h.kind] = (r.gifts[h.kind] ?? 0) + 1;
      r.pts += { love: 8, like: 4, neutral: 1, dislike: -3 }[R0.when];
      C.lastGift = { kind: h.kind, when: R0.when, t: vil.rt };
      setAct(C, A[R0.when] ?? "stand");
      if (R0.when === "love" || R0.when === "like") { K.love(n, (n.head ?? 40) * (n.seated ? 0.85 : 1)); }
      yield* speak(C, pickLine(C, "gift", { when: R0.when, topic: R0.topic }) ?? { text: R0.when === "dislike" ? "Oh… thank you, I suppose." : "Why, thank you!", mood: R0.when === "dislike" ? "sad" : "happy" });
      if (R0.when === "love") game.progress?.add?.(5, `a gift ${firstName(C)} loved`);
      save();
    }

    // ---- the attention: their job freezes (village-core tickJob), they face Pip, the script plays, then they carry on
    function startTalk(C, script) {
      const n = C.n; if (n.attention || C.away) return false;
      if (C.f && !(pc.inside && H()?.inside && H().floor === C.f.floor)) return false;
      const a = vil.attn?.start ? vil.attn.start(n, { script: () => script, linger: 1.2 }) : (n.attention = { by: "pip", t0: vil.t, rt0: vil.rt, saved: { act: n.act, actDur: n.actDur, face: n.face }, age: 0, far: 0, script });
      a.cast = true; a.linger = 1.2;
      host.pipFace?.(n.x, n.y);
      return true;
    }
    function endTalk(C, gone) {
      const n = C.n, a = n.attention; if (!a) return;
      if (vil.attn?.end) vil.attn.end(n); else { n.attention = null; K.setAct(n, a.saved?.act ?? "stand"); n.face = a.saved?.face ?? "smile"; }
      if (gone && !isAsleep(C)) { C.fare = farewell(C); }
    }
    function tickTalk(C, dt) {
      const n = C.n, a = n.attention; if (!a?.cast) { if (C.fare) { runGen(C, "fare", dt); } return; }
      a.age += dt;
      // (facing him while it lasts: indoors on their floor, outdoors in the yard)
      const p = pipPoint(C);
      if (!n.seated && p) { n.dir = K.dirOf(p.x - (C.f ? C.f.x : n.x), p.y - (C.f ? C.f.y : n.y)); if (C.f) C.f.dir = n.dir; }
      if (a.script) {
        try {
          for (let g = 0; g < 20; g++) {
            if (a.wait != null) { if (typeof a.wait === "number") { a.wait -= dt; if (a.wait > 0) break; } else if (!a.wait(dt)) break; a.wait = null; dt = 0; }
            const r = a.script.next(); if (r.done) { a.script = null; break; }
            if (r.value == null) break; a.wait = r.value;
          }
        } catch (e) { console.warn("cast talk:", e); a.script = null; }
      }
      const far = !p || Math.hypot(p.x - (C.f ? C.f.x : n.x), (p.y - (C.f ? C.f.y : n.y)) * 1.3) > 48 * s;
      if (far) { if ((a.far = (a.far ?? 0) + dt) > 0.5) { endTalk(C, true); return; } } else a.far = 0;
      if (!a.script && (a.linger -= dt) <= 0) endTalk(C, false);
      if (a.age > 90) endTalk(C, false);
    }
    function runGen(C, k, dt) { const g = C[k]; if (!g) return; C[k + "W"] = (C[k + "W"] ?? 0) - dt; if (C[k + "W"] > 0) return; const r = g.next(); if (r.done) { C[k] = null; C[k + "W"] = 0; } else C[k + "W"] = typeof r.value === "number" ? r.value : 0.1; }
    // where Pip is, in the cast member's own terms (the yard's world px, or their floor's)
    function pipPoint(C) {
      const h = H();
      if (C.f) return pc.inside && h?.inside && h.floor === C.f.floor ? h.pipIn() : null;
      if (C.away || pc.inside) return null;
      return { x: pc.x, y: pc.y };
    }
    function near(C, r) { const p = pipPoint(C); if (!p) return false; const x = C.f ? C.f.x : C.n.x, y = C.f ? C.f.y : C.n.y; return Math.hypot(p.x - x, (p.y - y) * 1.3) < r * s; }
    function talk(id) { const C = live.get(find(id) ?? id); if (!C) return false; return startTalk(C, talkScript(C)); }
    function give(id, kind) {
      const C = live.get(find(id) ?? id); if (!C) return false;
      const h = kind ? (pc.carrying && pc.carrying.kind === kind ? { kind, carried: pc.carrying } : (() => { const i = game.inv?.slots?.findIndex((q) => q?.kind === kind) ?? -1; return i >= 0 ? { kind, slot: i } : null; })()) : inHand();
      if (!h) return false;
      return startTalk(C, giftScript(C, h));
    }
    // the E's: next to one of the cast (talk, or give what's in his hands)
    function promptFor(C) {
      const h = inHand(), r = relOf(C.id), nm = firstName(C);
      const label = h && r.giftDay !== dayKey() ? `Give ${nameOf(h.kind)} to ${nm}` : isAsleep(C) ? `Wake ${nm}?` : `Talk to ${nm}`;
      const n = C.n, o = H()?.origin?.(C.f?.floor ?? 0);
      return { id: "cast-" + C.id, key: "E", label, x: C.f ? o.x + C.f.x : n.x, y: C.f ? o.y + C.f.y : n.y, z: (C.f?.z ?? 0) + (n.head ?? 40) + 8 * s, act: h && r.giftDay !== dayKey() ? "cast:give" : "cast:talk", who: C.id };
    }
    function nearestCast(r = 26) {
      let best = null, bd = Infinity;
      for (const C of live.values()) {
        const n = C.n; if (n.attention || C.away || n.hidden || n.jobName?.startsWith?.("cutscene:")) continue;
        if (!near(C, r)) continue;
        const p = pipPoint(C), d = Math.hypot(p.x - (C.f ? C.f.x : n.x), p.y - (C.f ? C.f.y : n.y));
        if (d < bd) { bd = d; best = C; }
      }
      return best;
    }
    function press(q) {
      const C = live.get(q.who); if (!C) return false;
      if (q.act === "cast:give") { const h = inHand(); if (h) return startTalk(C, giftScript(C, h)); }
      return startTalk(C, talkScript(C));
    }
    // (the yard: vil.prompts / vil.press; inside: house.promptsIn / house.press)
    const vp0 = vil.prompts, vpr0 = vil.press;
    vil.prompts = () => {
      const out = vp0();
      if (!live.size || pc.inside || host.pip?.()?.busy) return out;
      const C = nearestCast(26); if (!C) return out;
      const q = promptFor(C), d = Math.hypot(q.x - pc.x, q.y - pc.y), i = out.findIndex((x) => x.key === "E");
      if (i < 0 || Math.hypot(out[i].x - pc.x, out[i].y - pc.y) > d - 4 * s) out.splice(Math.max(0, i), 0, q); else out.push(q);
      return out;
    };
    vil.press = (key) => {
      if (live.size && key === "E" && !pc.inside) { const q = vil.prompts().find((x) => x.key === "E"); if (q && /^cast:/.test(q.act ?? "")) return press(q); }
      return vpr0(key);
    };
    let wrappedHouse = false;
    function wrapHouse() {
      const h = H(); if (!h || wrappedHouse) return; wrappedHouse = true;
      const dl0 = h.drawList, bu0 = h.bubbles, pi0 = h.promptsIn, pr0 = h.press, we0 = h.wantsE;
      h.wantsE = () => Boolean(we0?.()) || Boolean(live.size && h.inside && nearestCast(26));   // (E reaches the house: game.js asks first)
      h.drawList = () => { const out = dl0(); if (live.size && h.inside) for (const C of live.values()) if (C.f && C.f.floor === h.floor && !C.n.hidden) out.push(proxy(C)); return out; };
      h.bubbles = (list) => {
        const out = bu0(list);
        if (live.size && h.inside) for (const C of live.values()) if (C.f && C.f.floor === h.floor && C.n.bubble) { const o = h.origin(C.f.floor); out.push({ id: C.id, text: C.n.bubble.text, x: o.x + C.f.x, y: o.y + C.f.y, z: (C.f.z ?? 0) + (C.n.seated ? C.n.head * 0.85 : C.n.head) + 6 * s }); }
        return out;
      };
      h.promptsIn = () => { const out = pi0(); if (!live.size || !out || h.t || h.pageOpen || ["sitting", "lying", "sitGround"].includes(pc.state)) return out; const C = nearestCast(26); if (C) out.unshift(promptFor(C)); return out; };
      h.press = (key) => { if (live.size && key === "E" && h.inside && !h.t && !h.pageOpen && !["sitting", "lying", "sitGround", "sleep"].includes(pc.state)) { const C = nearestCast(26); if (C) return press(promptFor(C)); } return pr0(key); };
    }
    function proxy(C) {
      const n = C.n, f = C.f, o = H().origin(f.floor), q = {}; for (const k in n) q[k] = n[k];
      // (in a seat: drawn just in front of the chair itself, as the house draws the family: its item's y)
      const seatIt = C.seat ? H().itemById?.(f.floor, C.seat.item) : null;
      Object.assign(q, { x: o.x + f.x, y: o.y + f.y, z: f.z ?? 0, visible: true, inside: true, perch: false, zOver: null, den: null, sortY: C.seat ? o.y + (seatIt?.y ?? f.y) + 0.5 : null });
      // (creator C30: asleep in their bed, lying under the quilt, as the house draws the family: house.lieIn)
      // (a child sharing a grown-up's bed — a one-bed cottage — lies beside them, not on top of them)
      if (C.bed) { const at = H().lieIn?.(C.bed.floor, C.bed.item, n.head ?? 40); if (at) return Object.assign(q, { x: at.x + (C.spots.home?.share ? 6 : 0), y: at.y, z: at.z, sortY: at.sortY, act: "stand", face: "sleep", dir: "S", look: "S", moving: false, gait: 0, gaitKind: null, seated: false, held: null, gesture: null, actDur: 0, inBed: at.inBed }); }
      if (f.moving) Object.assign(q, { act: "walk", dir: f.dir, look: f.dir, gait: f.gait, moving: true, gaitKind: "walk", seated: false, actDur: 0, k: 0 });
      else if (q.act === "walk") Object.assign(q, { act: "stand", moving: false, gait: 0, gaitKind: null });
      return q;
    }

    // ---------------------------------------------------------------------------------------------- per frame
    let saveT = 0, lodT = 0;
    const T0 = { ms: 0, n: 0 };
    function tick(dt) {
      if (!live.size) return;
      const t0 = performance.now();
      wrapHouse();
      for (const C of live.values()) {
        const n = C.n;
        // (a cutscene moved them: out of the house, or in)
        if (C.f && !n.inside) C.f = null;
        if (!C.f && n.inside && !n.visible && H() && !C.away) { C.f = { id: C.id, floor: 0, ...DOOR_IN(), z: 0, dir: "S", gait: 0, moving: false, navR: { rx: 4, ry: 2 } }; }
        if (C.f) { syncIn(C); n.visible = false; }
        if (C.hold > 0) C.hold -= dt;
        tickTalk(C, dt);
        // (creator C30: their cell door stands open: they stay put, and say so once while Pip's near)
        if (C.confine?.door) { const e = V.Contents?.locks?.get?.(C.confine.door), open = Boolean(e?.open || e?.broken); if (open && !C.doorSaid && !n.attention && near(C, 60) && !isAsleep(C)) { C.doorSaid = true; const q = hookLine(C, "doorOpen", "Oh! I'd best stay put till the sheriff says so."); K.say(C.id, q.text, (MOOD[q.mood] ?? MOOD.neutral)[1], 3); } if (!open) C.doorSaid = false; }
        // barks as Pip passes (and the first hello of the day)
        if (!n.attention && !n.bubble && !C.away && vil.rt > C.barkAt && near(C, 70) && !isAsleep(C) && !game.cutscene?.playing && !game.scenes?.playing && !V.Hide?.unseenBy?.(C.id)) {   // (creator C40.3: not at a hidden Pip)
          const r = relOf(C.id), hello = C.greeted !== dayKey();
          const q = hello ? pickLine(C, "greeting") : wet() && Math.random() < 0.4 ? pickLine(C, "weather") : pickLine(C, "bark");
          if (q) { C.greeted = dayKey(); K.say(C.id, q.text, (MOOD[q.mood] ?? MOOD.neutral)[1], clamp(1.2 + q.text.length * 0.05, 1.4, 3)); if (hello && !n.seated) n.gesture = { name: actsOf(C).greet === "wave" ? "wave" : "nod", t: 0, dur: 1.2 }; }
          C.barkAt = vil.rt + rnd(35, 70) * (r.pts > 20 ? 0.8 : 1);
        }
      }
      // the drawing budget: the DRAW nearest to Pip draw at full rate, the rest at a coarser step
      if ((lodT -= dt) <= 0) {
        lodT = 0.5;
        const p = { x: pc.x, y: pc.y }, list = [...live.values()].sort((a, b) => Math.hypot(a.n.x - p.x, a.n.y - p.y) - Math.hypot(b.n.x - p.x, b.n.y - p.y));
        list.forEach((C, i) => { C.n._lod = i >= DRAW; });
      }
      if ((saveT += dt) > 4) { saveT = 0; save(); }
      T0.ms += performance.now() - t0; T0.n++;
    }
    const up0 = vil.update;
    vil.update = (rdt) => { up0(rdt); try { tick(rdt * (vil.speed ?? 1)); } catch (e) { if (!tick.warned) { tick.warned = true; console.warn("cast:", e); } } };

    // ---- the save
    function snap(C) { const n = C.n; return { by: C.by, bld: hereId() ?? undefined, sp: C.away ? "away" : C.f ? C.f.floor : "out", x: Math.round((C.f ? C.f.x : n.x) * 10) / 10, y: Math.round((C.f ? C.f.y : n.y) * 10) / 10, dir: n.dir, act: n.act, face: n.face, seated: Boolean(n.seated), seat: C.seat && C.f ? { item: C.seat.item, id: C.seat.id, fx: Math.round(C.seat.from.x * 10) / 10, fy: Math.round(C.seat.from.y * 10) / 10 } : null }; }
    function save() { for (const [id, C] of live) sv.npcs[id] = snap(C); store.set(KEY, sv); }
    if (root.addEventListener) root.addEventListener("pagehide", () => { try { save(); } catch { /* */ } });

    // ---- the voices: a recorded clip for the line if there is one (sounds/voices.json, who = their id), else the chirpy
    // voice of their set (a child Pip's, a woman Mom's, a man GrandPip's)
    if (audio?.voice && !audio._castVoice) {
      const v0 = audio.voice; audio._castVoice = true;
      audio.voice = (who, text, mood, o = {}) => {
        const C = live.get(who); if (!C) return v0(who, text, mood, o);
        try { const cl = audio.clips?.say?.(who, text, o); if (cl) return cl; } catch { /* no clip */ }
        return v0(C.chirp, text, mood, o);
      };
    }

    // ---------------------------------------------------------------------------------------------- the console
    const SUBS = ["spawn", "despawn", "list", "cast", "tp", "schedule", "talk", "gift", "rel", "where", "stats", "keys", "key"];
    function handles(a) { const w = (a?.[0] ?? "").toLowerCase(); return SUBS.includes(w) || Boolean(live.get(find(w)) && ["talk", "gift", "schedule", "rel", "tp", "where", "keys", "key"].includes((a[1] ?? "").toLowerCase())); }
    const fmtWhere = (C) => C.away ? `off the farm (${C.goal?.where ?? "away"})` : C.f ? `indoors, ${["the ground floor", "upstairs", "the cellar"][C.f.floor] ?? "floor " + C.f.floor} (${Math.round(C.f.x)}, ${Math.round(C.f.y)})${C.seat ? " sitting" : ""}` : `in the yard (${Math.round(C.n.x)}, ${Math.round(C.n.y)})`;
    function cmd(a, { ok, err, dim, sv: saves }) {
      let w = (a[0] ?? "").toLowerCase(), rest = a.slice(1);
      if (!SUBS.includes(w)) { rest = [a[0], ...a.slice(2)]; w = (a[1] ?? "").toLowerCase(); }
      const who = () => { const id = find(rest[0]); return id ? live.get(id) ?? null : null; };
      if (w === "list" || w === "cast") {
        const out = [ok(`The cast: ${live.size} in the game (at most ${CAP}), ${known().length} known`)];
        for (const id of known()) { const C = live.get(id), d = docOf(id), r = regOf(id); out.push(dim(`  ${r ? "#" + r + " " : ""}${id} · ${d.name}${d.info?.role ? " (" + d.info.role + ")" : ""}: ${C ? `${C.by === "place" ? "placed" : "spawned"} · ${fmtWhere(C)} · ${C.n.act} · ${C.block ? C.block.from + "–" + C.block.to + " " + (C.block.doing || C.block.where) : ""}` : "not in the game"}`)); }
        return out;
      }
      if (w === "spawn") {
        if (!rest[0]) return [err("npc spawn <id|name> [here]")];
        const r = spawn(rest[0], { by: "console" });
        return typeof r === "string" ? [err(r)] : [saves(`${r.doc.name} is here: ${fmtWhere(r)}`)];
      }
      if (w === "despawn") { const k = despawn(rest[0] ?? "all"); return [saves(`${k} gone`)]; }
      if (w === "stats") { const st = stats(); return [dim(JSON.stringify(st))]; }
      const C = who(); if (!C) return [err(`npc ${w} <id|name> — ${live.size ? "in the game: " + [...live.values()].map((q) => firstName(q)).join(", ") : "nobody from the cast is in the game (npc spawn <id>)"}`)];
      if (w === "tp") {
        if ((rest[1] ?? "").toLowerCase() === "here") { putAt(C, nearPip()); C.redo = true; return [ok(`${firstName(C)} is beside Pip`)]; }
        const h = H();
        if (C.away) return [err(`${firstName(C)} is off the farm (${C.goal?.where ?? "away"})`)];
        if (C.f) { h?.debug?.go?.(C.f.floor, C.f.x + 16, C.f.y + 6); return [ok(`Pip is beside ${firstName(C)}: ${fmtWhere(C)}`)]; }
        if (pc.inside) h?.debug?.out?.();
        pc.x = C.n.x + 16 * s; pc.y = C.n.y + 6 * s; pc.vx = pc.vy = 0; pc.ground = vil.zAt?.(pc.x, pc.y) ?? 0;
        return [ok(`Pip is beside ${firstName(C)}: ${fmtWhere(C)}`)];
      }
      if (w === "schedule" || w === "where") {
        const { list, variant } = blocksToday(C), b = blockNow(C);
        return [ok(`${C.doc.name}: ${fmtWhere(C)} · ${C.n.act}${C.n.attention ? " (talking to Pip)" : ""} · now ${b.from}–${b.to} ${b.where} (${b.doing || kindOf(C, b)}) · the ${variant} day`), ...list.map((q) => dim(`  ${q === list.find((x) => x.from === b.from && x.where === b.where) ? "▶" : " "} ${q.from}–${q.to}  ${q.where}${q.doing ? " · " + q.doing : ""}${q.act ? " [" + q.act + "]" : ""}`))];
      }
      if (w === "talk") return talk(C.id) ? [ok(`${firstName(C)} turns to Pip`)] : [err(`${firstName(C)} can't talk just now (Pip has to be with them)`)];
      if (w === "gift") return give(C.id, rest[1]) ? [ok(`Pip gives it to ${firstName(C)}`)] : [err("nothing to give (hold something, or name an item Pip has)")];
      if (w === "keys") { const ks = keysOf(C), lent = Object.keys(sv.keys).filter((k) => sv.keys[k] === "pip" && (V.BuildingRun?.doc?.keys ?? []).some((z) => z.id === k && z.start?.who === C.id)); return [ok(`${firstName(C)} carries ${ks.length ? ks.join(", ") : "no keys"}${lent.length ? " · lent to Pip: " + lent.join(", ") : ""}`)]; }
      if (w === "key") { const how = (rest[1] ?? "give").toLowerCase(), k = rest[2] ?? null; const r = how === "take" ? takeKey(C.id, k) : handKey(C.id, k); return r ? [saves(`${firstName(C)} ${how === "take" ? "takes back" : "hands Pip"} ${k ?? "the key"}`)] : [err(`npc key <who> give|take [key] — ${firstName(C)} has ${keysOf(C).join(", ") || "no key to give"}`)]; }
      if (w === "rel") { const r = relOf(C.id); return [ok(`${firstName(C)} and Pip: level ${level(C)} (${r.pts} points, ${r.talks} talks${r.giftDay ? ", a gift on " + r.giftDay : ""})`)]; }
      return [err("npc spawn|despawn|list|tp|schedule|talk|gift|rel|keys|key <id>")];
    }
    function stats() {
      const r3 = V.r3stats ?? {}, mine = {}; for (const id of live.keys()) if (r3[id]) mine[id] = r3[id];
      return { trips: Object.fromEntries([...live.values()].map((C) => [C.id, { ...C.trips }])), live: live.size, lod: [...live.values()].filter((C) => C.n._lod).length, tickMs: T0.n ? +(T0.ms / T0.n).toFixed(3) : 0, npcs: Object.keys(vil.npcs).length, parts: vil.parts.length, frames: mine };
    }

    // ---------------------------------------------------------------------------------------------- start
    const api = {
      CAP, DRAW, KEY, spawn, despawn, find, known, handles, cmd, stats, save, tick,
      list: () => [...live.values()].map((C) => ({ id: C.id, name: C.doc.name, by: C.by, where: spaceOf(C), floor: C.f?.floor ?? null, x: C.f ? C.f.x : C.n.x, y: C.f ? C.f.y : C.n.y, act: C.n.act, seated: Boolean(C.n.seated), bed: Boolean(C.bed), seat: C.seat?.id ?? null, block: C.block ? { from: C.block.from, to: C.block.to, where: C.block.where, doing: C.block.doing, variant: C.block.variant } : null, goal: C.goal ? { ...C.goal } : null, talking: Boolean(C.n.attention), lod: Boolean(C.n._lod) })),
      get: (id) => live.get(find(id) ?? id) ?? null,
      schedule: (id) => { const C = live.get(find(id) ?? id); return C ? blocksToday(C) : null; }, blockNow: (id) => { const C = live.get(find(id) ?? id); return C ? blockNow(C) : null; },
      where: (id) => { const C = live.get(find(id) ?? id); return C ? fmtWhere(C) : null; },
      talk, give, rel: (id) => { const C = live.get(find(id) ?? id); return C ? { ...relOf(C.id), level: level(C) } : null; },
      nudge: (id, k) => { const C = live.get(find(id) ?? id); if (!C || !Number.isFinite(+k)) return null; relOf(C.id).pts += +k; save(); return relOf(C.id).pts; },   // (map editor P11: taking someone's things with them right there; shared/village-contents.js)
      placed: castSpots, prompt: () => { const C = nearestCast(26); return C ? promptFor(C) : null; },
      keys: (id) => { const C = live.get(find(id) ?? id); return C ? keysOf(C) : null; }, handKey, takeKey, lent: () => ({ ...sv.keys }), on: (ev, fn) => { if (ev === "key") { keyFns.add(fn); return () => keyFns.delete(fn); } return () => {}; }, bodies,
      inBed: (id) => { const C = live.get(find(id) ?? id); return C?.bed ? { ...C.bed } : null; }, confine: (id) => { const C = live.get(find(id) ?? id); return C?.confine ? { ...C.confine } : null; },
      debug: { inHand: () => inHand(), target: (id) => { const C = live.get(find(id) ?? id); return C ? target(C, blockNow(C)) : null; }, kindOf: (id) => { const C = live.get(find(id) ?? id); return C ? kindOf(C, blockNow(C)) : null; } },
    };
    game.cast = api;
    // (everyone placed in the building being played, and everyone spawned before and kept in the save)
    const placedIds = new Set(castSpots().map((q) => q.who));
    for (const id of placedIds) if (docOf(id)) spawn(id, { by: "place" });
    for (const [id, q] of Object.entries(sv.npcs)) if (!live.has(id) && q && q.by !== "place" && docOf(id)) spawn(id, { by: q.by });
    for (const id of Object.keys(sv.npcs)) if (!live.has(id)) delete sv.npcs[id];   // (placed once, the spot gone since: out of the save)
    return api;
  }
  V.Cast = { install, sources, CAP: 24 };
})(typeof window !== "undefined" ? window : globalThis);
