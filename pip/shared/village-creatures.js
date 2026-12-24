// Creatures in a running game (creator PLAN §29 / §30.4, phase C52.4): a body for each "pip-creature" (assets/creatures)
// that the behaviour runtime (Village.Behave) moves, drawn by the creature rig (engine/creature-rig.js) in 3D and its
// 2D twin (art2d/creature2d.js) in 2D, sorted with everything else by its feet through the renderers' entity hook
// (Village.Creatures.ents, one line in render2d.js and render3d.js, as the group scenes and interactions do).
//   Village.Creatures.spawn(doc, { id, x, y, dir, scale }) → a body { id, ref, name, x, y, dir, tags, moving, running,
//       anim, rig, speed: { walk, run } (px/s at the game's scale) } · list() · get(id) · remove(id) · clear() ·
//       tick(dt) (the gait clock) · bodyOf(c) (the behaviour runtime's adapter: get, place, face, act, speed) ·
//       ents(o) (the renderers' hook) · pictureOf(c, style) (the frame drawn now, for tests)
// (CW1) doc.play: { anim: { loop, frames: [{ d (ms), p: a creature pose's root / j / look }] } } (the creature's own
// actions, compiled by the data generators: tools/creator/waves/cw1-critters.mjs ANIM_OF names which plays for which anim:
// its idle for "stand", its peck for "eat", its startle for "freeze", its wriggle for "held"…) played over the gait;
// a flyer that lands (rig gait.perch) hops about with its wings folded and flies when it runs; c.lift raises a body off
// the ground (a rabbit in Pip's arms)
// The game loads it for its wildlife (shared/village-wildlife.js: the meadow's rabbits, Biscuit's chase); the plan: the creatures come into the game with
// C58's waves and C66.5's ambient life. The Test Arena's game loads it (the dev server puts it in ?arena=1 pages), with
// the creature rig and its 2D twin.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const Pip = root.Pip = root.Pip || {};
  const BODIES = new Map(), PROPS = new Map();   // (C53: test props, a lever in the yard; perception lists them as things)
  const ANIMS = { walk: 1, run: 1, sneak: 1, stand: 0, graze: 0, eat: 0, freeze: 0, bark: 0, wait: 0, pounce: 1, held: 0 };
  function tagsOf(doc) {
    const t = new Set([...(doc.tags ?? []), "creature"]); const p = doc.profile ?? {};
    if (p.nature) t.add(p.nature === "beast" ? "animal" : p.nature);
    if (p.diet && p.diet !== "nothing") t.add("diet:" + p.diet.split(" ")[0]);
    return [...t];
  }
  function spawn(doc, o = {}) {
    const CR = Pip.CreatureRig; if (!CR || !doc?.rig) return null;
    const rig = CR.compile(doc.rig), s = o.scale ?? 1, sp = rig.gait?.speed ?? {};
    const k = 0.44 * s;   // (the scales' px/s to the game's: an arena character walks at 22 px/s a scale step, the scales' walk is 50)
    const c = { id: o.id ?? "cr_" + (BODIES.size + 1), ref: doc.id, name: doc.name ?? doc.id, doc, rig, x: o.x ?? 0, y: o.y ?? 0, dir: o.dir ?? "S", tags: tagsOf(doc),
      moving: false, running: false, anim: "stand", t: (BODIES.size * 0.37) % 2, visible: true, scale: s, speed: { walk: (CR.speedOf(sp.walk ?? "walk") || 50) * k, run: (CR.speedOf(sp.run ?? "run") || 100) * k }, emote: null };
    BODIES.set(c.id, c); return c;
  }
  const list = () => [...BODIES.values()];
  const get = (id) => BODIES.get(id) ?? null;
  const remove = (id) => BODIES.delete(id);
  const clear = () => { BODIES.clear(); PROPS.clear(); };
  // (C53) a prop: { id, kind: "lever", x, y, on } with its tags (the activator perceives "lever"); use() flips a lever.
  // (C54) a silver spoon: a shiny thing to try a hoarder's rules with (takeable: a hoarder carries it off, and it's put
  // down again at its hoard, where Pip can always take it back)
  const PROP_TAGS = { lever: ["lever", "kind:lever", "kind:mechanism", "prop"], spoon: ["spoon", "material:silver", "trait:shiny", "shiny", "kind:tableware", "prop"] };
  const PROP_WHAT = { lever: "a lever", spoon: "a silver spoon" };
  function prop(o = {}) { const kind = o.kind ?? "lever", p = { id: o.id ?? "pr_" + (PROPS.size + 1), kind, x: o.x ?? 0, y: o.y ?? 0, area: o.area ?? "yard", on: false, flips: 0, what: o.what ?? PROP_WHAT[kind] ?? kind, tags: [...(PROP_TAGS[kind] ?? [kind])], takeable: kind === "spoon", t: 0 }; PROPS.set(p.id, p); return p; }
  const props = () => [...PROPS.values()];
  const removeProp = (id) => PROPS.delete(id);
  function use(id) { const p = PROPS.get(id); if (!p) return false; p.on = !p.on; p.flips++; p.t = 0; return true; }
  function tick(dt) { for (const p of PROPS.values()) p.t += dt; for (const c of BODIES.values()) { if (c.anim !== c._anim) { c._anim = c.anim; c.at = 0; } else c.at = (c.at ?? 0) + dt; if (c.anim !== "freeze" || c.doc?.play?.freeze) c.t += dt; if (c.emote && (c.emote.life -= dt) <= 0) c.emote = null; } }
  // (CW1) a compiled action's pose at time at (s): its frames eased into each other, held on its last unless it loops
  function actPose(A, at) {
    const F = A?.frames; if (!F?.length) return null;
    const tot = F.reduce((q, f) => q + (f.d || 0), 0) / 1000; let u = A.loop && tot > 0 ? at % tot : Math.min(at, tot), i = 0;
    while (i < F.length - 1 && u > (F[i].d || 0) / 1000) { u -= (F[i].d || 0) / 1000; i++; }
    const a = F[i].p ?? {}, b = (i < F.length - 1 ? F[i + 1] : A.loop ? F[0] : F[i]).p ?? {}, k = Math.max(0, Math.min(1, u / Math.max(0.001, (F[i].d || 1) / 1000))), e = k * k * (3 - 2 * k);
    const L = (x, y) => (x ?? 0) + ((y ?? 0) - (x ?? 0)) * e, root = {}, j = {};
    for (const key of new Set([...Object.keys(a.root ?? {}), ...Object.keys(b.root ?? {})])) root[key] = key === "sx" || key === "sy" ? (a.root?.[key] ?? 1) + ((b.root?.[key] ?? 1) - (a.root?.[key] ?? 1)) * e : L(a.root?.[key], b.root?.[key]);
    for (const key of new Set([...Object.keys(a.j ?? {}), ...Object.keys(b.j ?? {})])) { const p = a.j?.[key] ?? [0, 0, 0], q = b.j?.[key] ?? [0, 0, 0]; j[key] = [L(p[0], q[0]), L(p[1], q[1]), L(p[2], q[2])]; }
    return { root, j, look: a.look || b.look ? [L(a.look?.[0], b.look?.[0]), L(a.look?.[1], b.look?.[1])] : null };
  }
  function withAct(pose, ap) {
    if (!ap) return pose;
    const root = { ...pose.root }, j = { ...pose.j };
    for (const [k, v] of Object.entries(ap.root)) root[k] = k === "sx" || k === "sy" ? (root[k] ?? 1) * v : (root[k] ?? 0) + v;
    for (const [k, v] of Object.entries(ap.j)) { const w = j[k] ?? [0, 0, 0]; j[k] = [w[0] + v[0], w[1] + v[1], w[2] + v[2]]; }
    return { ...pose, root, j, look: ap.look ?? pose.look };
  }
  // the behaviour runtime's adapter
  function bodyOf(c) {
    return {
      get: () => ({ x: c.x, y: c.y, area: c.area ?? "yard", dir: c.dir }),
      place: (x, y, dir) => { c.x = x; c.y = y; if (dir) c.dir = dir; },
      face: (dir) => { c.dir = dir; },
      act: (anim, speed = 0) => { c.anim = anim; c.moving = speed > 0.5; c.running = speed > c.speed.walk * 1.2; c.v = speed; },
      speed: c.speed,
    };
  }
  // the frame: the gait at its speed (quantised so the rig's cache holds a cycle), grazing heads down, a frozen one still
  const canv = new WeakMap();
  function pictureOf(c, style) {
    const CR = Pip.CreatureRig; if (!CR) return null;
    const moving = c.moving && ANIMS[c.anim] !== 0, spd = moving ? (c.running ? c.speed.run : c.speed.walk) / (0.44 * c.scale) : 0;
    const t = Math.round((c.t % 4) * 12) / 12;
    let pose = CR.gait(c.rig, { t, speed: Math.round(spd / 10) * 10, air: c.running || c.anim === "fly" });
    const A = c.doc?.play?.[c.anim] ?? (c.anim === "walk" || c.anim === "run" ? null : c.doc?.play?.[c.anim === "graze" ? "eat" : c.anim === "eat" ? "graze" : c.anim === "wait" || c.anim === "idle" ? "stand" : ""]);
    if (A) pose = withAct(pose, actPose(A, Math.round((c.at ?? 0) * 12) / 12));   // (CW1: its own action, quantised so the cache holds it)
    else if (c.anim === "graze" || c.anim === "eat") pose = { ...pose, look: [0, -28] };
    else if (c.anim === "freeze" || c.anim === "bark") pose = { ...pose, look: [0, 12] };
    const fr = style === "2d" && Pip.Creature2D ? Pip.Creature2D.frame(c.rig, pose, c.dir) : CR.frame(c.rig, pose, c.dir);
    if (!fr) return null;
    let cv = canv.get(fr); if (!cv && typeof document !== "undefined") { cv = CR.toCanvas(fr); canv.set(fr, cv); }
    return { fr, c: cv, ax: fr.ax ?? Math.round(fr.w / 2), ay: fr.ay ?? fr.h };
  }
  // the renderers' hook: one entity per creature, sorted by its feet; a soft shadow; an emote word above it
  function ents(o) {
    if (!BODIES.size && !PROPS.size) return;
    const style = o.style === "2d" ? "2d" : "3d", R = o.R ?? Math.round, Kz = style === "2d" ? 0.6 : 1;
    for (const p of PROPS.values()) o.ents.push({ y: p.y, d: () => (p.kind === "spoon" ? drawSpoon : drawLever)(o.ctx, R(o.sx(p.x)), R(o.sy(p.y)), p, style) });
    for (const c of BODIES.values()) {
      if (!c.visible) continue;
      o.ents.push({ y: c.y, d: () => {
        const g = o.ctx, X = o.sx(c.x), Y = o.sy(c.y) - (c.lift ?? 0) * Kz, pic = pictureOf(c, style);   // (CW1: lift, held up off the ground)
        g.save(); g.globalAlpha = 0.22; g.fillStyle = "#000"; g.beginPath(); g.ellipse(X, Y + (c.lift ?? 0) * Kz, Math.max(2, 6 * Kz * (c.drawK || 1)), Math.max(1, 2.2 * Kz * (c.drawK || 1)), 0, 0, Math.PI * 2); g.fill(); g.restore();
        if (!pic?.c) return;
        const k = c.drawK; if (k > 0 && k !== 1) { const w = Math.max(1, Math.round(pic.c.width * k)), h = Math.max(1, Math.round(pic.c.height * k)), sm = g.imageSmoothingEnabled; g.imageSmoothingEnabled = false; g.drawImage(pic.c, R(X) - Math.round(pic.ax * k), R(Y) - Math.round(pic.ay * k), w, h); g.imageSmoothingEnabled = sm; return; }   // (C66.5: an ambient critter drawn smaller than its rig's size class, a garden beetle at ½)
        g.drawImage(pic.c, R(X) - pic.ax, R(Y) - pic.ay);   // (a mirrored view comes flipped already)
      } });
    }
  }
  // a lever on a post, in whole pixels: up when off, down (and a little shake) when pulled; the 2D look flatter
  function drawLever(g, X, Y, p, style) {
    const flat = style === "2d", f = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(X + x, Y + y, w, h); };
    g.save(); g.globalAlpha = 0.22; g.fillStyle = "#000"; g.fillRect(X - 6, Y - 1, 12, 2); g.restore();
    f(flat ? "#7a5a36" : "#6a4a2a", -5, -3, 10, 3); f(flat ? "#7a5a36" : "#8a6a42", -5, -3, 10, 1);   // (the base plank)
    f(flat ? "#8d8d96" : "#7b7b86", -2, -9, 4, 6); f("#b9b9c4", -2, -9, 1, 6);   // (the iron box)
    const down = p.on, shake = p.t < 0.25 ? (Math.floor(p.t * 24) % 2 ? 1 : 0) : 0, len = 9;
    for (let i = 0; i < len; i++) { const k = i / len, x = Math.round((down ? 1 : -1) * k * 6) + shake, y = -9 - Math.round(k * (down ? 2 : 8)); f(flat ? "#5a3a20" : "#4a2e18", x, y, 1, 1); f(flat ? "#5a3a20" : "#6a4426", x + 1, y, 1, 1); }
    const kx = Math.round((down ? 1 : -1) * 6) + shake, ky = -9 - (down ? 2 : 8);
    f(flat ? "#d24a3a" : "#c43a2c", kx - 1, ky - 2, 3, 3); if (!flat) f("#ff8a7a", kx - 1, ky - 2, 1, 1);   // (the red knob)
  }
  // a silver spoon lying on the ground, in whole pixels: its bowl and handle, a glint that comes and goes
  function drawSpoon(g, X, Y, p, style) {
    const flat = style === "2d", f = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(X + x, Y + y, w, h); };
    g.save(); g.globalAlpha = 0.22; g.fillStyle = "#000"; g.fillRect(X - 5, Y, 10, 1); g.restore();
    f(flat ? "#b8bcc8" : "#a4a8b6", -5, -2, 3, 2); f(flat ? "#d8dce6" : "#c8ccd8", -5, -2, 2, 1);   // (the bowl)
    f(flat ? "#9a9eac" : "#8a8e9c", -2, -1, 7, 1); f(flat ? "#c8ccd8" : "#b4b8c6", 2, -2, 3, 1);   // (the handle)
    if (Math.floor(p.t * 2) % 3 === 0) f("#ffffff", -4, -3, 1, 1);   // (the glint)
  }
  V.Creatures = { spawn, list, get, remove, clear, tick, bodyOf, ents, pictureOf, tagsOf, prop, props, removeProp, use, actPose, withAct };
  if (typeof module !== "undefined" && module.exports) module.exports = V.Creatures;
})(typeof window !== "undefined" ? window : globalThis);
