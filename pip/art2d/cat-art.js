// The homestead's cats in the old style. Patches: a calico (white with orange and black patches), friendly.
// Soot: all black with yellow eyes, a bit shy. Side, front and back views in a 24×18 cell, feet at (12, 15).
//   OldCat.frame(npc) → { c, ax, ay }
(function () {
  "use strict";
  const R = Math.round, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const { oval } = window.OldNPC;
  const CAT = {
    patches: { B: "#f8f2e6", b: "#d8cfc0", O: "#e8964a", K: "#3a3038", e: "#3c8a3a", n: "#f08aa0", ear: "#f0a8a8", lid: "#2a1c24" },
    soot: { B: "#3a3442", b: "#28242e", O: "#4a4352", K: "#4a4352", e: "#f0d040", n: "#7a6a7a", ear: "#6a5a6a", lid: "#18141c" },
  };
  const G = () => new Grid(24, 18);
  function side(C, o, id) {
    const g = G(), FY = 15, cx = 11, y = R(o.y ?? 0);
    let l;
    const legs = o.legs ?? [[0, 0], [0, 0], [0, 0], [0, 0]];
    const low = o.loaf || o.nap || o.roll ? 3 : o.crouch ? 1 : 0;
    const bodyY = FY - 4 + y + low;
    if (!o.loaf && !o.nap && !o.roll) {
      l = G();
      [[cx + 3, true], [cx + 4, false], [cx - 3, true], [cx - 2, false]].forEach(([lx, near], i) => {
        if (o.sit && i >= 2) return;
        const [fx, lift] = legs[i], top = o.sit && i < 2 ? FY - 6 + y : bodyY + 1, bot = FY - R(lift);
        const sx = o.stretch && i < 2 ? 2 : 0;
        for (let yy = top; yy <= bot; yy++) l.set(lx + sx + R(fx * (yy - top) / Math.max(1, bot - top)), yy, near ? C.B : C.b);
      });
      comp(g, l, false);
    }
    // the tail: long, curving up, swishing (busier = faster and wider)
    l = G();
    const sw = o.tailSw ?? 0, tx = o.sit ? cx - 4 : cx - 6, ty = (o.sit ? FY - 1 : bodyY - 1) + (o.stretch ? -2 : 0);
    if (o.nap || o.loaf) { for (let i = 0; i < 6; i++) l.set(tx + 2 + i + R(sw * (i > 3 ? 0.5 : 0)), FY - 1 - (i > 4 && sw > 0.3 ? 1 : 0), i > 3 && id === "patches" ? C.O : C.B); }
    else if (o.roll) { for (let i = 0; i < 4; i++) l.set(tx + 1 - i, FY - 2 - (i > 1 ? 1 : 0), C.B); }
    else for (let i = 0; i < 7; i++) { const a = i / 6; l.set(R(tx - a * 2 + sw * a * a * 2), R(ty - a * (o.tailUp ? 7 : 5) + (o.sit ? a * 4 : 0)), i > 4 && id === "patches" ? C.O : C.B); }
    comp(g, l, false);
    // the body
    l = G();
    if (o.roll) { oval(l, cx, FY - 2, 5, 2, C.B, null); for (const lx of [cx - 3, cx - 1, cx + 2, cx + 4]) { const up = (o.kick ?? 0) % 2 && lx > cx ? 1 : 0; l.set(lx, FY - 4 - up, C.B); l.set(lx, FY - 5 - up, C.b); } }
    else if (o.sit) { oval(l, cx - 1, FY - 2, 3, 2, C.B, null); oval(l, cx + 1, FY - 5 + y, 2, 3, C.B, null); }
    else if (o.nap) { oval(l, cx, FY - 2, 5, 2 + (o.breathe ? 0 : 0), C.B, null); }
    else { oval(l, cx, bodyY + (o.stretch ? 1 : 0), 5, 2, C.B, null); if (o.stretch) { l.set(cx - 4, bodyY - 2, C.B); l.set(cx - 3, bodyY - 2, C.B); } }
    if (id === "patches") for (const [dx, dy, c] of [[-2, -1, "O"], [-3, 0, "O"], [-1, -1, "K"], [1, -2, "O"], [2, -1, "K"], [3, -1, "O"]]) { const yy = (o.sit ? FY - 3 : o.nap || o.loaf || o.roll ? FY - 2 : bodyY) + dy; if (l.get(cx + dx, yy)) l.set(cx + dx, yy, C[c]); }
    comp(g, l, true);
    // the head: round, two pointy ears, eyes, a little pink nose
    l = G();
    const hx = R(cx + (o.sit ? 2 : o.roll ? -6 : o.nap ? 4 : 5) + (o.hx ?? 0) + (o.stretch ? 2 : 0));
    const hy = R((o.sit ? FY - 10 + y : o.nap ? FY - 5 : o.loaf ? FY - 7 : o.roll ? FY - 5 : bodyY - 5) + (o.hy ?? 0) + (o.stretch ? 2 : 0));
    oval(l, hx, hy + 2, 2, 2, C.B, null); l.set(hx + 3, hy + 2, C.B);
    if (o.earsBack) { l.set(hx - 2, hy + 1, C.B); l.set(hx - 3, hy + 1, C.B); l.set(hx - 1, hy, C.B); l.set(hx, hy, C.B); l.set(hx + 1, hy, C.B); }   // (ears flat back: worried)
    else { l.set(hx - 2, hy - (o.earFlick ? 0 : 1), C.B); l.set(hx - 1, hy, C.B); l.set(hx + 1, hy - 1, C.B); l.set(hx + 1, hy, C.B); }
    l.set(hx - 1, hy, C.ear);
    if (id === "patches") { l.set(hx - 1, hy + 1, C.O); l.set(hx - 2, hy + 1, C.O); l.set(hx + 1, hy, C.K); }
    if (o.eyes === "closed") { l.set(hx + 1, hy + 2, C.lid); l.set(hx + 2, hy + 2, C.lid); }
    else if (o.eyes === "happy") { l.set(hx + 1, hy + 2, id === "soot" ? C.e : C.lid); l.set(hx + 2, hy + 1, id === "soot" ? C.e : C.lid); }
    else { l.set(hx + 2, hy + 1, C.e); l.set(hx + 2, hy + 2, id === "soot" ? C.e : "#2a1c24"); if (o.wide) l.set(hx + 1, hy + 1, C.e); }
    l.set(hx + 3, hy + 3, C.n);
    if (o.mouth) { l.set(hx + 2, hy + 4, "#a8323a"); l.set(hx + 3, hy + 4, o.mouth > 1 ? "#f08aa0" : "#a8323a"); }
    if (o.tongue) l.set(hx + 3, hy + 4, "#f08aa0");
    if (o.paw) { const [px2, py2] = o.paw; l.set(hx + px2, hy + py2, C.B); l.set(hx + px2, hy + py2 + 1, C.b); }
    if (o.yarn) for (const [dx, dy, c] of [[3,4,"#e9dcc0"],[4,4,"#a88e64"],[5,4,"#e9dcc0"],[3,5,"#a88e64"],[4,5,"#e9dcc0"],[5,5,"#a88e64"],[4,3,"#fbf4e4"],[4,6,"#e9dcc0"],[2,6,"#e9dcc0"],[1,7,"#e9dcc0"]]) l.set(hx + dx, hy + dy, c);
    comp(g, l, true);
    return outline(g);
  }
  function front(C, o, id) {
    const g = G(), FY = 15, cx = 12, y = R(o.y ?? 0);
    let l = G();
    const sw = o.tailSw ?? 0; for (let i = 0; i < 5; i++) l.set(cx + 3 + (i > 2 ? 1 : 0) + R(sw * i / 4), FY - 1 - i, id === "patches" && i > 2 ? C.O : C.B);
    comp(g, l, false);
    l = G();
    if (o.nap || o.loaf) oval(l, cx, FY - 2, 5, 2, C.B, null);
    else { oval(l, cx, FY - 3 + y, 3, 3, C.B, null); l.set(cx - 1, FY, C.B); l.set(cx + 1, FY, C.B); if (o.knead != null) { l.set(cx - 1 + (o.knead % 2 ? 2 : 0), FY - 1, C.b); } }
    if (id === "patches") { l.set(cx - 2, FY - 4 + y, C.O); l.set(cx + 2, FY - 3 + y, C.K); l.set(cx + 2, FY - 2 + y, C.O); }
    comp(g, l, true);
    l = G();
    const hx = cx + R(o.hx ?? 0), hy = (o.nap || o.loaf ? FY - 7 : FY - 10) + y + R(o.hy ?? 0), tilt = R(o.tilt ?? 0);
    oval(l, hx, hy + 2, 3, 2, C.B, null);
    if (o.earsBack) { l.set(hx - 4, hy + 1, C.B); l.set(hx - 3, hy, C.B); l.set(hx - 2, hy, C.B); l.set(hx + 4, hy + 1, C.B); l.set(hx + 3, hy, C.B); l.set(hx + 2, hy, C.B); }   // (ears flat out to the sides)
    else { l.set(hx - 3, hy - 1 + tilt, C.B); l.set(hx - 2, hy, C.B); l.set(hx - 3, hy, C.ear); l.set(hx + 3, hy - 1 - tilt, C.B); l.set(hx + 2, hy, C.B); l.set(hx + 3, hy, C.ear); }
    if (id === "patches") { l.set(hx - 2, hy + 1, C.O); l.set(hx - 1, hy + 1, C.O); l.set(hx + 2, hy + 1, C.K); }
    if (o.eyes === "happy" || o.eyes === "closed") { for (const x of [-2, -1, 1, 2]) l.set(hx + x, hy + 2, o.eyes === "happy" && id === "soot" ? C.e : C.lid); }
    else { l.set(hx - 1, hy + 2, id === "soot" ? C.e : "#2a1c24"); l.set(hx + 1, hy + 2, id === "soot" ? C.e : "#2a1c24"); l.set(hx - 2, hy + 2, C.e); l.set(hx + 2, hy + 2, C.e); }
    l.set(hx, hy + 3, C.n);
    if (o.mouth) { l.set(hx, hy + 4, "#a8323a"); if (o.mouth > 1) { l.set(hx - 1, hy + 4, "#f08aa0"); l.set(hx + 1, hy + 4, "#a8323a"); } }
    if (o.yarn) for (let dy = 4; dy <= 6; dy++) for (let dx = -1; dx <= 1; dx++) l.set(hx + dx, hy + dy, (dx + dy) % 2 ? "#e9dcc0" : "#a88e64");
    comp(g, l, true);
    return outline(g);
  }
  function back(C, o, id) {
    const g = G(), FY = 15, cx = 12, y = R(o.y ?? 0);
    let l = G();
    oval(l, cx, FY - 3 + y, 3, 3, C.B, null); oval(l, cx, FY - 8 + y, 2, 2, C.B, null); l.set(cx - 2, FY - 11 + y, C.B); l.set(cx + 2, FY - 11 + y, C.B);
    if (id === "patches") { l.set(cx - 1, FY - 4 + y, C.O); l.set(cx + 1, FY - 3 + y, C.K); l.set(cx, FY - 9 + y, C.O); }
    comp(g, l, true);
    l = G(); const sw = o.tailSw ?? 0; for (let i = 0; i < 6; i++) l.set(cx + R(sw * i / 3), FY - 1 - i, id === "patches" && i > 3 ? C.O : C.B);
    comp(g, l, true);
    return outline(g);
  }
  function pose(n) {
    const t = n.actT, k = n.k, ph = n.ph;
    const moving = ["walk", "trot", "run", "tag", "carryYarn", "stalk", "chaseTail"].includes(n.act);
    const busy = n.tail ?? 0.3, tailSw = Math.sin(t * (1.5 + busy * 7) - (moving ? 0.9 : 0)) * (0.6 + busy * 1.6) * (moving ? 1.4 : 1) - (n._trail ?? 0) * 0.5;
    const base = { tailSw, hx: n._tilt ?? 0, eyes: n.blink ? "closed" : n.face === "sleep" ? "closed" : "open", tailUp: false, earFlick: Math.sin(t * 0.9 + (n.id === "soot" ? 2 : 0)) > 0.96 };
    const gait = (rate, lift) => { const a = ph * rate * Math.PI * 2, sn = Math.sin(a); return { legs: [[R(sn), sn > 0 ? lift * sn : 0], [R(-sn), sn < 0 ? -lift * sn : 0], [R(-sn), sn < 0 ? -lift * sn : 0], [R(sn), sn > 0 ? lift * sn : 0]], y: Math.abs(Math.cos(a)) > 0.8 ? -1 : 0 }; };
    switch (n.act) {
      case "walk": return { ...base, ...gait(2, 1.5), tailUp: true };
      case "trot": return { ...base, ...gait(3.2, 2), tailUp: true };
      case "stand": return { ...base, tailUp: busy > 0.5 };
      case "sit": return { ...base, sit: true, eyes: n.face === "happy" ? "happy" : base.eyes };
      case "loaf": case "perch": return { ...base, loaf: true, eyes: Math.sin(t * 0.5) > 0.3 ? "happy" : base.eyes };
      case "tag": { const g2 = gait(5, 3); return { ...base, ...g2, y: g2.y - 1, tailUp: true, tailSw: Math.sin(t * 14) * 0.8, eyes: "happy", mouth: Math.floor(t * 3) % 4 === 0 ? 1 : 0 }; }
      case "tumble": { const r2 = Math.floor(t * 6) % 4; return r2 < 2 ? { ...base, roll: true, kick: Math.floor(t * 10), eyes: "happy" } : { ...base, crouch: true, hx: r2 === 2 ? 1 : -1, paw: [5, 2], wide: true, tailSw: Math.sin(t * 16) * 1.5 }; }
      case "sheepish": { const peek = Math.sin(t * 1.2) > 0.6; return { ...base, sit: true, hx: peek ? 0 : -3, hy: 1, eyes: peek ? "open" : "closed", tailSw: Math.sin(t * 2) * 0.4 }; }
      case "carryYarn": return { ...base, ...gait(3.2, 2), tailUp: true, yarn: true, eyes: "happy", hy: Math.floor(t * 6.4) % 2 };
      case "bat": { const p = Math.floor(t * 5) % 3; return { ...base, crouch: true, wide: true, paw: p === 0 ? [5, 1] : p === 1 ? [6, 4] : [4, 5], hy: p === 1 ? 1 : 0, tailSw: Math.sin(t * 10) * 1.4 }; }
      case "eat": { const c2 = Math.floor(t * 6) % 2; return { ...base, crouch: true, hy: 3 + c2, hx: 1, eyes: "happy", tailSw: Math.sin(t * 3) * 0.8 }; }
      case "run": return { ...base, ...gait(4.5, 2.5), tailUp: false, tailSw: 0.6 };
      case "lie": return { ...base, loaf: true, eyes: n.blink ? "closed" : "open" };
      case "slowBlink": return { ...base, loaf: true, eyes: Math.sin(t * 1.5) > 0 ? "closed" : "happy" };
      case "groomFlank": { const p = Math.floor(t * 4) % 2; return { ...base, sit: true, hx: -3, hy: 3 + p, tongue: p === 0, eyes: "closed" }; }
      case "arch": return { ...base, y: -1, tailUp: true, tailSw: 0, wide: true, legs: [[0, 0], [0, 0], [0, 0], [0, 0]], crouch: false };
      case "chaseTail": { const p = Math.floor(t * 8) % 4; return { ...base, ...gait(3, 1.5), hx: p < 2 ? -2 : 0, tailSw: Math.sin(t * 16) * 2, wide: true }; }
      case "startle": { const s2 = Math.sin(clamp(k, 0, 1) * Math.PI); return { ...base, y: -R(s2 * 6), tailUp: true, wide: true, legs: [[0, s2 * 2], [0, s2 * 2], [0, s2 * 2], [0, s2 * 2]] }; }
      case "stalk": return { ...base, ...gait(1, 0.5), crouch: true, wide: true, tailSw: Math.sin(t * 9) * 1.2 };
      case "groom": { const p = Math.floor(t * 5) % 2; return { ...base, sit: true, hy: 1 + p, paw: [2, 3 + p], tongue: p === 0, eyes: "closed" }; }
      case "stretch": return { ...base, stretch: true, tailUp: true, eyes: "closed", mouth: k > 0.4 && k < 0.8 ? 2 : 0 };
      case "nap": return { ...base, nap: true, eyes: "closed", tailSw: Math.sin(t * 0.8) * 0.5 };
      case "roll": return { ...base, roll: true, kick: Math.floor(t * 4), eyes: "happy" };
      case "rub": return { ...base, ...gait(1.2, 0.5), tailUp: true, eyes: "happy", hx: -1, hy: 1, tailSw: Math.sin(t * 12) * 0.6 };
      case "swat": { const p = Math.floor(t * 6) % 2; return { ...base, sit: true, paw: [4, p ? 1 : 3], wide: true }; }
      case "pounce": { const s2 = Math.sin(clamp(k, 0, 1) * Math.PI); return k < 0.3 ? { ...base, crouch: true, wide: true, tailSw: Math.sin(t * 20) } : { ...base, y: -R(s2 * 5), legs: [[2, 2], [2, 2], [-1, 1], [-1, 1]], wide: true }; }
      case "hop": { const s2 = Math.sin(clamp(k, 0, 1) * Math.PI); return { ...base, y: -R(s2 * 6), legs: [[1, s2 * 2], [1, s2 * 2], [-1, s2], [-1, s2]], tailUp: true }; }
      case "meow": { const m = (t % 1.2) < 0.4; return { ...base, sit: true, mouth: m ? 2 : 0, hy: m ? -1 : 0 }; }
      case "purr": return { ...base, sit: !n.perch, loaf: Boolean(n.perch), eyes: "happy", hx: Math.floor(t * 16) % 2 ? 0 : 0 };
      case "yawn": return { ...base, sit: true, mouth: k > 0.2 && k < 0.8 ? 2 : 0, eyes: "closed", hy: -1 };
      case "watch": return { ...base, crouch: true, wide: true, tailSw: Math.sin(t * 9) * 1.2 };
      case "knead": return { ...base, sit: true, eyes: "happy", knead: Math.floor(t * 4), paw: [2, 6 + (Math.floor(t * 4) % 2)] };
      default: return base;
    }
  }
  const VIEW_ = 0; const VIEW = { S: "front", N: "back", E: "side", SE: "side", NE: "side", W: "side", SW: "side", NW: "side" };
  const cache = (window.Pip?.LRU ? new window.Pip.LRU("2d.cat", 800) : new Map());
  const keyOf = (o) => JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v * 2) / 2 : typeof v === "boolean" ? (v ? 1 : 0) : v));
  function frame(n) {
    const dir = n.dir ?? "S", o = pose(n), C = CAT[n.id];
    let view = VIEW[dir] ?? "side";
    if (view === "front" && !["meow", "yawn", "knead", "sit", "purr", "groom", "loaf", "nap", "perch", "carryYarn", "sheepish"].includes(n.act)) view = "side";
    const mirror = ["W", "SW", "NW"].includes(dir);
    const key = n.id + "|" + view + "|" + (mirror ? 1 : 0) + "|" + keyOf(o);
    let c = cache.get(key);
    if (!c) { const g = view === "front" ? front(C, o, n.id) : view === "back" ? back(C, o, n.id) : side(C, o, n.id); c = { c: toCanvas(g, mirror && view === "side"), ax: 12, ay: 15 }; cache.set(key, c); if (cache.size > 2000) cache.delete(cache.keys().next().value); }
    return c;
  }
  // the bedroom cutscene (cutscene.js): Patches on Pip's bed, posed directly. o: { view 'side'|'front', mirror, nap | loaf,
  // eyes 'closed'|'open'|'happy', wide, earsBack, tailSw, hx, hy, y } → { c, ax, ay } (cached like the rest)
  function bed(o) {
    const view = o.view ?? 'side', mirror = Boolean(o.mirror), q = { ...o }; delete q.view; delete q.mirror;
    const key = 'bed|' + view + '|' + (mirror ? 1 : 0) + '|' + keyOf(q);
    let c = cache.get(key);
    if (!c) { const g = view === 'front' ? front(CAT.patches, q, 'patches') : side(CAT.patches, q, 'patches'); c = { c: toCanvas(g, mirror && view === 'side'), ax: 12, ay: 15 }; cache.set(key, c); }
    return c;
  }
  window.OldCat = { frame, bed, CAT };
})();
