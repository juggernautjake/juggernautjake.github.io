// Pip's homestead: a building's outside, generated from its own data (map editor PLAN §16, P16.4). A building placed on
// the farm's map (maps/homestead.json, the Yard room) stands in the yard as this picture: its walls from its kind and
// footprint, its front wall's door and windows where the building's own front wall has them, a roof of the kind's form
// and material, a chimney when it has a hearth or a forge. Painted in both styles from ONE recipe (3D: three tones lit
// from the upper left and a dark outline; 2D: the same boards at ×0.6, flat with one shade and the 2D ink), registered as
// a yard piece (Village.Interior "ext_<id>"), so both renderers draw it and the nav walks round it like the woodpile.
// The farmhouse keeps its hand-painted outside (art3d/scenery3d.js, art2d/env-art.js): this never replaces it.
//   Village.Exterior.plan(building, o) → spec   (o.label, o.type): what the map stores (placement.exterior.spec)
//   Village.Exterior.placed(placement) → { name, state, w, d } | null   (registers the spec's two pictures once)
//   Village.Exterior.paint(spec, style) → { c, ax, ay }   (a canvas; ax, ay = the middle of its front edge on the ground)
//   Village.Exterior.KINDS · FORMS · WALLS · ROOFS
// Late-1800s prairie: plank and log walls, fieldstone, whitewash, false fronts on the store and the sheriff's, a little
// red schoolhouse, canvas tents; shingle, thatch, sod, tin and slate roofs.
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const num = Number.isFinite;
  // the farmhouse's own ratio (its outside 196 × 48 over its ground floor's 416 × 264): a building is bigger inside
  const KX = 196 / 416, KY = 48 / 264;
  const WALLS = {
    plank: { label: "Planks", pal: ["#d8ae7c", "#b88a58", "#93683e", "#5e3f24"] },
    whitewash: { label: "Whitewashed planks", pal: ["#fff6e2", "#f0e0bf", "#d4bf98", "#a8916c"] },
    red: { label: "Red planks", pal: ["#d4685a", "#b04a3e", "#8a3430", "#5a2222"] },
    log: { label: "Logs", pal: ["#b07a52", "#8a5a38", "#6a4228", "#45281a"] },
    stone: { label: "Fieldstone", pal: ["#c8c4cc", "#a29ea8", "#7c7884", "#56525e"] },
    canvas: { label: "Canvas", pal: ["#f4ead2", "#e0d2b2", "#c0ae8a", "#8e7c5c"] },
  };
  const ROOFS = {
    shingle: { label: "Wood shingles", pal: ["#a8744a", "#8a5a36", "#6a4026", "#462818"] },
    redShingle: { label: "Red shingles", pal: ["#dc7a62", "#c8604a", "#a04434", "#7e3024"] },
    thatch: { label: "Thatch", pal: ["#f4d88c", "#ddb866", "#b48a46", "#7e5c2e"] },
    sod: { label: "Sod", pal: ["#86c056", "#5c9a44", "#4c7a3a", "#5e4a32"] },
    tin: { label: "Tin", pal: ["#c8ccd4", "#a8acb8", "#868a98", "#5a5e6c"] },
    slate: { label: "Slate", pal: ["#8a8aa0", "#6c6c84", "#52526a", "#38384c"] },
    canvas: { label: "Canvas", pal: ["#f4ead2", "#e0d2b2", "#c0ae8a", "#8e7c5c"] },
  };
  const FORMS = { gable: "Gable (side to the yard)", hip: "Hipped", front: "Front gable", falseFront: "False front", cone: "Cone", mound: "Mound (a way down)" };
  // (the polish pass, 2026-10-09) a roof's pitch by form: how steep it reads (its height over the building's depth)
  const PITCH = { gable: 0.62, hip: 0.5, front: 0.34, falseFront: 0.3, cone: 0.7, mound: 0 };
  // porches: a porch (a floor of boards, posts, a lean-to roof), an awning over a boardwalk, a stoop's hood over the door
  const PORCHES = { porch: "A porch", awning: "An awning over a boardwalk", stoop: "A hood over the door", none: "None" };
  // condition: how worn it looks (the Builder's own words and numbers, buildgen/materials.mjs's WEAR)
  const WEAR = { new: 0, tidy: 0.05, "lived-in": 0.18, worn: 0.38, shabby: 0.58, ruined: 0.85 };
  // a building's kind → its look (the Builder's types, and a few of the farm's own); cond: the kind's usual condition
  // (buildgen/types.json)
  const KINDS = {
    house: { walls: "plank", roof: "shingle", form: "gable", chimney: true, porch: "porch", shutters: true }, cottage: { walls: "plank", roof: "thatch", form: "gable", chimney: true, porch: "porch", shutters: true },
    farmhouse: { walls: "plank", roof: "thatch", form: "gable", chimney: true, porch: "porch", shutters: true }, hut: { walls: "log", roof: "sod", form: "gable", chimney: true, cond: "worn" },
    cabin: { walls: "log", roof: "shingle", form: "gable", chimney: true, porch: "porch", cond: "worn" }, tavern: { walls: "plank", roof: "shingle", form: "gable", chimney: true, porch: "porch" },
    inn: { walls: "plank", roof: "redShingle", form: "hip", chimney: true, porch: "porch", shutters: true, cond: "tidy" }, store: { walls: "plank", roof: "tin", form: "falseFront", porch: "awning", cond: "tidy" },
    sheriff: { walls: "plank", roof: "tin", form: "falseFront", porch: "awning" }, bank: { walls: "stone", roof: "tin", form: "falseFront", porch: "awning", cond: "tidy" },
    chapel: { walls: "whitewash", roof: "shingle", form: "front", belfry: true, porch: "stoop", cond: "tidy" }, church: { walls: "whitewash", roof: "shingle", form: "front", belfry: true, porch: "stoop", cond: "tidy" },
    school: { walls: "red", roof: "shingle", form: "front", belfry: true, porch: "stoop", cond: "tidy" }, barn: { walls: "red", roof: "shingle", form: "front", cond: "worn" },
    shed: { walls: "plank", roof: "tin", form: "gable", cond: "worn" }, forge: { walls: "stone", roof: "tin", form: "gable", chimney: true, cond: "worn" }, smithy: { walls: "stone", roof: "tin", form: "gable", chimney: true, cond: "worn" },
    tower: { walls: "stone", roof: "slate", form: "cone" }, palace: { walls: "stone", roof: "slate", form: "hip", chimney: true, cond: "tidy" },
    belltent: { walls: "canvas", roof: "canvas", form: "cone" }, tent: { walls: "canvas", roof: "canvas", form: "cone" },
    dungeon: { walls: "stone", roof: "sod", form: "mound", cond: "worn" }, cellar: { walls: "stone", roof: "sod", form: "mound", cond: "worn" },
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ALIAS = { tentbell: "belltent", tentfortune: "tent", fortunetent: "tent", schoolhouse: "school", shop: "store", generalstore: "store", jail: "sheriff", blacksmith: "smithy", church: "chapel", custom: "house", saloon: "tavern" };
  const typeOf = (B) => { const t = String(B?.exterior?.type ?? B?.meta?.gen?.type ?? B?.type ?? B?.kind ?? "house").toLowerCase().replace(/[^a-z]/g, ""); return ALIAS[t] ?? (KINDS[t] ? t : /^tent/.test(t) ? "tent" : t); };
  const condOf = (v) => { if (typeof v === "string" && v in WEAR) return v; if (Number.isFinite(v)) { let best = "lived-in", bd = Infinity; for (const [k, w] of Object.entries(WEAR)) if (Math.abs(w - v) < bd) { bd = Math.abs(w - v); best = k; } return best; } return null; };
  const winKind = (a) => (/arch|gothic|lancet/i.test(a) ? "arched" : /sash/i.test(a) ? "sash" : /casement|gable|small|slit/i.test(a) ? "casement" : "wide");

  // ---------------------------------------------------------------------------------------------- the plan (from the building)
  function plan(B, o = {}) {
    if (!B || !Array.isArray(B.floors)) return null;
    const ground = B.floors.find((f) => (f.level ?? 0) === 0) ?? B.floors[0], ups = B.floors.filter((f) => (f.level ?? 0) > 0).length;
    const fp = Array.isArray(B.exterior?.footprint) && B.exterior.footprint.length > 2 ? B.exterior.footprint : [[0, 0], [ground.W ?? 200, 0], [ground.W ?? 200, ground.D ?? 160], [0, ground.D ?? 160]];
    const xs = fp.map((p) => p[0]), ys = fp.map((p) => p[1]), IW = Math.max(...xs) - Math.min(...xs), ID = Math.max(...ys) - Math.min(...ys);
    const type = o.type ?? typeOf(B), look = { ...(KINDS[type] ?? KINDS.house), ...(o.look ?? {}) };
    const w = Math.round(clamp(IW * KX, 64, 260) / 2) * 2, d = Math.round(clamp(ID * KY, 14, 72));
    // the front wall's door and windows, as fractions along it (the building's own wFront, or the wall with the way out)
    const walls = ground.walls ?? [], front = walls.find((q) => q.role === "front") ?? walls.find((q) => q.id === "wFront");
    const len = front?.a && front?.b ? Math.hypot(front.b[0] - front.a[0], front.b[1] - front.a[1]) : IW;
    const on = (ground.openings ?? []).filter((q) => front && q.wall === front.id);
    const door = on.find((q) => q.link?.to === "outside" || /door/i.test(q.id + (q.asset ?? ""))) ?? null;
    const doorU = door ? clamp((door.u + (door.w ?? 32) / 2) / len, 0.1, 0.9) : 0.5;
    const windows = on.filter((q) => q.type === "window").map((q) => ({ u: clamp((q.u + (q.w ?? 32) / 2) / len, 0.05, 0.95), w: clamp((q.w ?? 32) * KX, 10, 18), h: Math.round(clamp((q.h ?? 30) * 0.6, 12, 22)), kind: winKind(String(q.asset ?? "")) }));
    const hearth = (B.floors ?? []).some((f) => (f.objects ?? []).some((q) => /hearth|fireplace|stove|forge|chimney|^fp_/i.test(String(q.a ?? q.asset ?? ""))));
    // the porch: the building's own say (exterior.porch: a kind, or false), else its kind's; the condition: the building's
    // (exterior.condition, or the Builder's request), else its kind's
    const ep = B.exterior?.porch, pk = ep === false ? null : typeof ep === "string" ? (ep === "none" ? null : ep) : look.porch ?? null;
    const condition = condOf(o.condition) ?? condOf(B.exterior?.condition) ?? condOf(B.meta?.gen?.condition) ?? look.cond ?? "lived-in";
    const form = look.form;
    return {
      v: 1, type, label: o.label ?? B.name ?? B.label ?? B.id, building: B.id, w, d,
      floors: 1 + ups, wallH: form === "mound" ? 14 : 54 + 30 * ups,   // (people-sized: the farmhouse's ground floor is 70, its door 55; Mom is 42)
      form, pitch: PITCH[form] ?? 0.5, walls: look.walls, roof: look.roof,
      door: { u: doorU, w: clamp((door?.w ?? 32) * KX * 1.3, 20, 26), kind: /front/i.test(String(door?.asset ?? door?.id ?? "")) ? "panel" : "boards" },
      windows: windows.filter((q) => Math.abs(q.u - doorU) > 0.12).slice(0, 6),
      chimney: Boolean(look.chimney && (hearth || look.chimney === true)), belfry: Boolean(look.belfry),
      porch: pk && PORCHES[pk] && form !== "cone" && form !== "mound" ? { kind: pk } : null,
      shutters: Boolean(look.shutters), condition,
    };
  }

  // ---------------------------------------------------------------------------------------------- the painting
  const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const SHUT = { plank: ["#4c6a44", "#3a5434", "#2a3e26"], whitewash: ["#3e5a72", "#30485c", "#223446"], red: ["#efe2c4", "#d4bf98", "#a8916c"], log: ["#5e3f24", "#4a301a", "#352212"], stone: ["#4c6a44", "#3a5434", "#2a3e26"], canvas: ["#8e7c5c", "#76664a", "#5e5038"] };   // (shutters: the face, the slats, the edge)
  const BRICK = ["#c86a52", "#a8503e", "#843a2e", "#5e2820"], STONE = ["#c8c4cc", "#a29ea8", "#7c7884", "#56525e"];
  function paint(spec, style = "3d") {
    const k = style === "2d" ? 0.6 : 1, flat = style === "2d", INK = flat ? "#2a1c24" : "#1d1630";
    const Wp = WALLS[spec.walls] ?? WALLS.plank, Rp = ROOFS[spec.roof] ?? ROOFS.shingle, wp = Wp.pal, rp = Rp.pal;
    const form = FORMS[spec.form] ? spec.form : "gable", pitch = Number.isFinite(spec.pitch) ? spec.pitch : PITCH[form] ?? 0.5;
    const w = spec.w, d = spec.d, wallH = spec.wallH, ov = form === "cone" || form === "mound" ? 0 : 5;
    const wear = WEAR[spec.condition] ?? WEAR["lived-in"], roofy = form === "gable" || form === "hip";
    // the roof's height: a side-on roof rises with the building's depth and its pitch; a front gable with its width
    const rise = form === "front" ? Math.round(w * pitch) : form === "cone" ? Math.round(w * pitch) : roofy ? Math.round(d * (0.5 + pitch * 0.6) + 12) : 0;
    const back = form === "front" ? Math.max(6, Math.round(d * 0.4)) : 0;   // (a front gable's slopes running back)
    const topExtra = (spec.chimney ? 16 : 0) + (spec.belfry ? 22 : 0) + back + 2;
    // world-px picture: x 0 … W across, y 0 … H down; the ground's front edge at row FY; SH rows below for the shadow
    const SHX = Math.round(Math.min(26, d * 0.5 + 6)), SHY = 4;
    const W = w + ov * 2 + 2 + SHX, roofRows = form === "falseFront" ? 14 : form === "mound" ? 0 : rise, H = wallH + roofRows + topExtra + 3 + SHY;
    const FY = H - 1 - SHY, X0 = ov + 1, X1 = X0 + w - 1;   // the front wall's columns
    const cw = Math.max(1, Math.round(W * k)), ch = Math.max(1, Math.round(H * k));
    const c = (typeof document !== "undefined" ? document.createElement("canvas") : null); if (!c) return null;
    c.width = cw; c.height = ch;
    const g = c.getContext("2d"); g.imageSmoothingEnabled = false;
    const grid = new Map(), set = (x, y, col) => { if (x >= 0 && y >= 0 && x < W && y < H) grid.set(x + "," + y, col); }, get = (x, y) => grid.get(x + "," + y);
    const tone = (pal, i) => (flat ? (i <= 1 ? pal[1] : pal[2]) : pal[i]);
    const meta = { form, porch: null, posts: 0, chimney: false, windows: 0, door: false, shadow: false, ink: false, wear: 0, eave: 0 };
    // wear: a pixel of grime, a missing shingle, moss, rust, a broken pane — fixed by the hash, more with the condition
    // (D-OUT-1, the coordinator 2026-10-09: in 3D at ×1 the marks read busy, so there they're fewer and larger: a 2 × 2
    // stain or a loose board where 2D has a pixel; the 2D look is as it was)
    let worn = 0; const wearAt = (x, y, p, salt = 0) => { if (wear <= 0) return false; const qx = flat ? x : x >> 1, qy = flat ? y : y >> 1, hit = hash(qx + salt * 17.3, qy - salt * 5.1) < p * wear * (flat ? 1 : 0.45); if (hit) worn++; return hit; };
    const cxB = (X0 + X1) / 2;
    // ---- the shadow on the ground: the sun at the upper left, so it falls back and to the right (semi-transparent, never inked)
    const shadow = () => {
      const col = flat ? "rgba(26,30,20,0.26)" : "rgba(20,14,30,0.3)", sx0 = X0 + 3, sx1 = X1 + SHX, top = FY - Math.round(d * 0.8);
      g.fillStyle = col;
      // (row by row in the canvas's own pixels, so the 2D look's ×0.6 never overlaps two rows into a darker stripe)
      for (let Y = Math.floor(top * k); Y <= Math.floor((FY + SHY) * k); Y++) {
        const y = Y / k, t = (y - top) / Math.max(1, FY + SHY - top), x0 = y > FY ? sx0 + (y - FY) * 2 : X1 - 1, x1 = sx1 - (1 - t) * 4 - (y > FY ? (y - FY) * 3 : 0);
        const X0c = Math.round(x0 * k), X1c = Math.round(x1 * k); if (X1c > X0c) g.fillRect(X0c, Y, X1c - X0c, 1);
      }
      meta.shadow = true;
    };
    // ---- the front wall
    const wallTop = FY - wallH, door = spec.door ?? { u: 0.5, w: 16 }, dx = Math.round(X0 + door.u * w), dw = Math.round(door.w), dh = Math.min(wallH - 8, 46);
    meta.wallTop = Math.round(wallTop * k);
    const wallPx = (x, y) => {
      const lx = x - X0, ly = FY - y;   // (ly: up from the ground)
      let col;
      if (spec.walls === "log") { const row = Math.floor(ly / 5), r = ly % 5; col = r === 0 ? tone(wp, 3) : r === 4 ? tone(wp, 0) : r === 1 ? tone(wp, 2) : hash(row, Math.floor(lx / 9)) > 0.85 && lx % 9 === 0 ? tone(wp, 2) : tone(wp, 1); if ((lx < 3 || lx > w - 4) && r !== 0) col = r === 4 || r === 3 ? tone(wp, 0) : tone(wp, 2); }   // (the log ends at the corners)
      else if (spec.walls === "stone") { const row = Math.floor(ly / 4), off = row % 2 ? 3 : 0, cx = Math.floor((lx + off) / 7); const edge = ly % 4 === 0 || (lx + off) % 7 === 0; col = edge ? "#8e8a94" : hash(cx, row) > 0.66 ? tone(wp, 0) : hash(cx, row) < 0.25 ? tone(wp, 2) : tone(wp, 1); }
      else if (spec.walls === "canvas") { col = lx % 12 === 0 ? tone(wp, 2) : (ly % 7 === 0 && hash(lx, 3) < 0.4) ? tone(wp, 1) : tone(wp, lx < w * 0.3 ? 0 : 1); }
      else { const row = Math.floor(ly / 4), r = ly % 4;   // planks: lapped boards, 4 high
        col = r === 0 ? tone(wp, 3) : r === 3 ? tone(wp, 0) : hash(row, Math.floor(lx / 23)) > 0.9 && (lx % 23 === 0) ? tone(wp, 2) : (flat ? tone(wp, 1) : (hash(lx >> 2, row) > 0.93 ? tone(wp, 2) : tone(wp, 1)));
        if (spec.walls === "whitewash" && wearAt(lx >> 1, row, 0.5, 3)) col = WALLS.plank.pal[flat ? 1 : 2];   // (whitewash peeling to the boards)
      }
      // grime up from the ground, a weathered board here and there
      if (ly < 8 && wearAt(lx, ly, 0.7 - ly * 0.08, 1)) col = flat ? tone(wp, 2) : tone(wp, 3);   // (splashed dirt up from the ground)
      else if (spec.walls !== "stone" && spec.walls !== "canvas" && wearAt(Math.floor(lx / 12), Math.floor(ly / 4), 0.16, 2) && ly % 4 !== 0) col = flat ? tone(wp, 2) : (ly % 4 === 3 ? tone(wp, 1) : tone(wp, 2));   // (a weathered board, darker)
      return col;
    };
    // ---- a roof pixel in its material: u along the roof (0 at the left eave), r the row up from the eave, t 0…1 up the slope
    const roofPx = (x, y, r, t, side = 0) => {
      let col = side < 0 ? tone(rp, 0) : side > 0 ? tone(rp, 2) : t > 0.62 ? tone(rp, 0) : t > 0.22 ? tone(rp, 1) : tone(rp, 2);   // (lit toward the ridge, darker toward the eave: it reads as a slope)
      const course = Math.floor(r / 3);
      if (spec.roof === "shingle" || spec.roof === "redShingle") { if (r % 3 === 0) col = t > 0.62 && !flat ? tone(rp, 2) : tone(rp, 3); else if ((x + (course % 2) * 3) % 6 === 0) col = t > 0.62 ? tone(rp, 1) : tone(rp, 3); }
      else if (spec.roof === "slate") { if (r % 3 === 0) col = tone(rp, 3); else if ((x + (course % 2) * 2) % 5 === 0) col = tone(rp, 2); else if (!flat && hash(Math.floor((x + (course % 2) * 2) / 5), course) > 0.8) col = tone(rp, 0); }
      else if (spec.roof === "tin") { const s = (x - X0) % 6; col = s === 0 ? tone(rp, 3) : s === 1 ? tone(rp, 0) : col; }
      else if (spec.roof === "thatch") { if (hash(x, Math.floor(y / 2)) > 0.78) col = tone(rp, 2); else if (hash(x * 3, y) > 0.9) col = tone(rp, 0); if (r < 3) col = r === 0 ? tone(rp, 3) : hash(x, 7) > 0.5 ? tone(rp, 2) : tone(rp, 1); }
      else if (spec.roof === "sod") { col = t > 0.6 || hash(x, y) > 0.35 + t * 0.4 ? (hash(x, y * 2) > 0.7 ? tone(rp, 0) : tone(rp, 1)) : tone(rp, 2); if (r < 2) col = tone(rp, 3); }
      else if (spec.roof === "canvas") { if ((x - X0) % 8 === 0) col = tone(rp, 2); }
      // wear: a missing shingle, moss low on the slope, rust on tin, a hole in the thatch
      if (spec.roof === "tin") { if (wearAt(x >> 2, y >> 1, 0.2, 4)) col = flat ? "#a0582e" : (hash(x, y) > 0.5 ? "#a0582e" : "#7e4428"); }
      else if (spec.roof !== "sod" && spec.roof !== "canvas") { if (t < 0.35 && wearAt(x >> 1, y >> 1, 0.22, 5)) col = flat ? "#6a8a3a" : (hash(x, y) > 0.5 ? "#6a8a3a" : "#4e6e2e"); else if (wearAt(Math.floor(x / 5), Math.floor(r / 3), 0.12, 6)) col = tone(rp, 3); }
      return col;
    };
    shadow();
    if (form === "mound") {
      // a way down: a low earth mound, stones round a dark doorway
      for (let y = FY - wallH - 6; y <= FY; y++) for (let x = X0 - 2; x <= X1 + 2; x++) {
        const u = (x - cxB) / (w / 2 + 2), v = (FY - y) / (wallH + 6); if (u * u + v * v > 1) continue;
        let col = v > 0.75 ? tone(rp, 0) : v > 0.45 ? tone(rp, 1) : hash(x, y) > 0.8 ? tone(rp, 3) : tone(rp, 2);
        if (v > 0.5 && hash(x, y * 3) > 0.86) col = "#e8d870";   // (a few prairie flowers on it)
        set(x, y, col);
      }
      for (let y = FY - 12; y <= FY; y++) for (let x = dx - 8; x <= dx + 8; x++) { const e = Math.abs(x - dx) >= 6 || y === FY - 12; set(x, y, e ? (hash(x, y) > 0.5 ? tone(wp, 0) : tone(wp, 2)) : y > FY - 10 && Math.abs(x - dx) < 5 && (FY - y) % 3 === 0 ? "#3a2c30" : "#241a24"); }
      meta.ridge = Math.round((FY - wallH - 6) * k); meta.eave = 0;
    } else if (form === "cone") {
      // a tent or a round tower: walls (a tower's) then the cone, with a little overhang
      const base = spec.walls === "canvas" ? 4 : wallH;
      meta.wallTop = Math.round((FY - base) * k);
      for (let y = FY - base; y <= FY; y++) for (let x = X0; x <= X1; x++) set(x, y, wallPx(x, y));
      if (spec.walls !== "canvas") for (let y = FY - base; y <= FY; y++) for (let x = X0; x <= X1; x++) { const s = (x - X0) / w, c0 = get(x, y); if (c0 === "#8e8a94") { if (s > 0.78) set(x, y, "#6e6a74"); } else if (s < 0.16) set(x, y, tone(wp, 0)); else if (s > 0.78) set(x, y, tone(wp, 2)); }   // (round: lit left, shaded right)
      const apexY = FY - base - rise;
      for (let y = apexY; y < FY - base + 2; y++) { const t = (y - apexY) / (FY - base + 2 - apexY), half = (w / 2 + 3) * t; for (let x = Math.ceil(cxB - half); x <= Math.floor(cxB + half); x++) { const s = (x - cxB) / (half || 1); let col = s < -0.35 ? tone(rp, 0) : s > 0.45 ? tone(rp, 2) : (Math.round(x - cxB) % 6 === 0 ? tone(rp, 2) : tone(rp, 1)); if (spec.roof === "slate" && (FY - base - y) % 3 === 0) col = tone(rp, 3); if (wearAt(x >> 1, y >> 1, 0.3, 7)) col = tone(rp, 3); set(x, y, col); } }
      for (let x = Math.round(cxB - w / 2 - 3); x <= Math.round(cxB + w / 2 + 3); x++) set(x, FY - base + 2, tone(rp, 3));   // (the eave's edge)
      if (spec.walls === "canvas") { for (let y = FY - 18; y <= FY; y++) { const half = Math.round((FY - y) * 0.35); for (let x = dx - 6 + half; x <= dx + 6 - half; x++) set(x, y, x === dx - 6 + half || x === dx + 6 - half ? tone(wp, 2) : "#3a2a2a"); } for (let y = apexY - 6; y < apexY; y++) set(Math.round(cxB), y, "#6a4026"); set(Math.round(cxB) + 1, apexY - 6, "#d4685a"); set(Math.round(cxB) + 2, apexY - 5, "#d4685a"); }   // (the door flap; the pole and its pennant)
      else { for (let y = FY - 30; y < FY - 1; y++) for (let x = dx - 5; x <= dx + 5; x++) { const top = FY - 30 + Math.round(5 - Math.sqrt(Math.max(0, 25 - (x - dx) ** 2))); if (y < top) continue; set(x, y, Math.abs(x - dx) === 5 || y === top ? "#efe2c4" : (x - dx) % 3 === 0 ? "#6a4026" : "#8a5a36"); } meta.door = true; }   // (an arched door)
      meta.ridge = Math.round(apexY * k); meta.eave = 3;
    } else {
      for (let y = wallTop; y <= FY; y++) for (let x = X0; x <= X1; x++) set(x, y, wallPx(x, y));
      // corner boards and a foundation of fieldstone at the foot
      if (spec.walls !== "stone" && spec.walls !== "log") for (let y = wallTop; y <= FY; y++) for (const x of [X0, X0 + 1, X1 - 1, X1]) set(x, y, x <= X0 + 1 ? (x === X0 ? tone(wp, 0) : "#efe2c4") : tone(wp, 2));
      for (let x = X0 - 1; x <= X1 + 1; x++) for (let y = FY - 2; y <= FY; y++) set(x, y, y === FY ? "#56525e" : hash(Math.floor((x + (y % 2) * 2) / 4), y) > 0.5 ? (flat ? "#8e8a94" : "#a29ea8") : "#7c7884");
      // ---- the roof
      if (roofy) {
        // a side-on roof: the front slope from the eave (overhanging the wall) up to the ridge, a strip of the back slope
        // beyond it. Gable: square ends under bargeboards. Hip: the ends slope in to a shorter ridge, the hips shaded
        const eaveY = wallTop + 3, ridge = eaveY - rise, lean = form === "hip" ? Math.min(Math.round(rise * 0.9), Math.round(w * 0.3)) : 0;
        for (let y = ridge - 3; y <= eaveY; y++) {
          const r = eaveY - y, t = clamp(r / Math.max(1, eaveY - ridge), 0, 1), inset = form === "hip" ? Math.round(t * lean) : Math.round(t * 3);   // (a gable's ends lean in a little: the roof runs back)
          const xl = X0 - ov + inset, xr = X1 + ov - inset;
          for (let x = xl; x <= xr; x++) {
            let col;
            if (y < ridge) col = y === ridge - 3 ? tone(rp, 3) : tone(rp, 2);   // (the back slope, beyond the ridge)
            else if (y === ridge) col = flat ? tone(rp, 0) : (x % 4 === 0 ? tone(rp, 1) : tone(rp, 0));   // (the ridge cap)
            else if (form === "hip" && x - xl < 3) col = x - xl === 0 ? tone(rp, 0) : roofPx(x, y, r, t, -1);   // (the lit hip)
            else if (form === "hip" && xr - x < 3) col = xr - x === 0 ? tone(rp, 3) : roofPx(x, y, r, t, 1);    // (the shaded hip)
            else if (form === "gable" && (x - xl < 2 || xr - x < 2)) col = x - xl === 0 || xr - x === 0 ? tone(wp, 3) : (x < cxB ? "#efe2c4" : tone(wp, 2));   // (the bargeboards)
            else col = roofPx(x, y, r, t, 0);
            set(x, y, col);
          }
        }
        // the eave: a fascia board along the front edge, its shadow on the wall under it
        for (let x = X0 - ov; x <= X1 + ov; x++) { set(x, eaveY, tone(wp, 3)); set(x, eaveY - 1, flat ? tone(wp, 2) : tone(wp, 1)); }
        for (let y = eaveY + 1; y <= eaveY + 3; y++) for (let x = X0; x <= X1; x++) { const c0 = get(x, y); if (c0) set(x, y, y === eaveY + 1 ? tone(wp, 3) : tone(wp, 2)); }
        meta.ridge = Math.round(ridge * k); meta.eave = ov;
        meta.roofTop = ridge - 3;
      } else if (form === "front") {
        // a front gable: the gable's triangle of wall, the two slopes running back from its rakes, bargeboards on the rakes
        const peak = wallTop - rise, eaveY = wallTop + 2, half0 = w / 2 + ov;
        const rakeY = (x) => peak + (Math.abs(x - cxB) / half0) * (eaveY - peak);
        for (let y = peak; y < wallTop; y++) { const half = (w / 2) * (y - peak) / (wallTop - peak); for (let x = Math.ceil(cxB - half); x <= Math.floor(cxB + half); x++) set(x, y, wallPx(x, y)); }
        for (let x = Math.round(cxB - half0); x <= Math.round(cxB + half0); x++) {
          const ry = Math.round(rakeY(x)), side = x < cxB ? -1 : 1;
          for (let y = ry - back; y < ry; y++) { const r = ry - y, t = r / back; set(x, y, y <= ry - back ? tone(rp, 3) : roofPx(x, y, r + (side < 0 ? 0 : 1), 1 - t, side)); }
          for (let j = 0; j < 3; j++) set(x, ry + j, j === 0 ? tone(wp, 3) : j === 1 ? "#efe2c4" : tone(wp, 2));   // (the bargeboard down the rake)
        }
        for (let y = peak - back; y < peak + 2; y++) set(Math.round(cxB), y, tone(rp, 3));   // (the ridge running back)
        // a round vent window high in the gable
        const vy = Math.round(peak + (wallTop - peak) * 0.55); for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 5) set(Math.round(cxB) + i, vy + j, i * i + j * j >= 4 ? "#efe2c4" : i === 0 || j === 0 ? tone(wp, 3) : "#5a90ac");
        meta.ridge = Math.round((peak - back) * k); meta.eave = ov; meta.peak = peak;
      } else {
        // a false front: the board rises square above the eaves, a cornice with brackets along its top, the roof behind it
        // unseen; the sign board
        const top = wallTop - 14;
        for (let y = top; y < wallTop; y++) for (let x = X0; x <= X1; x++) set(x, y, wallPx(x, y));
        for (let x = X0 - 3; x <= X1 + 3; x++) { set(x, top - 2, tone(wp, 3)); set(x, top - 1, "#efe2c4"); set(x, top, tone(wp, 2)); }
        for (let x = X0 + 2; x <= X1 - 2; x += 8) { set(x, top + 1, "#efe2c4"); set(x, top + 2, tone(wp, 2)); }   // (the cornice's brackets)
        for (let y = top + 4; y < wallTop - 2; y++) for (let x = Math.round(cxB - w * 0.3); x <= Math.round(cxB + w * 0.3); x++) { const e = y === top + 4 || y === wallTop - 3 || x === Math.round(cxB - w * 0.3) || x === Math.round(cxB + w * 0.3); set(x, y, e ? tone(wp, 3) : "#efe2c4"); }
        for (let x = Math.round(cxB - w * 0.22); x <= Math.round(cxB + w * 0.22); x += 2) set(x, Math.round((top + wallTop) / 2), hash(x, 9) > 0.3 ? "#3a2a2a" : "#efe2c4");   // (lettering, too small to read)
        // the roof behind it, glimpsed at its ends
        for (let y = top + 2; y < wallTop; y++) for (const x of [X0 - 3, X0 - 2, X1 + 2, X1 + 3]) if (y > top + 2 + (x < cxB ? X0 - x : x - X1) * 2) set(x, y, roofPx(x, y, wallTop - y, 0.5, x < cxB ? -1 : 1));
        meta.ridge = Math.round((top - 2) * k); meta.eave = 3;
      }
      // ---- windows: trim, a head board, sashes and panes, a sill, shutters on a house, a glint; a broken pane when shabby
      const wins = [];
      for (const q of spec.windows ?? []) {
        const ww = Math.max(7, Math.round(q.w)), wh = Math.round(q.h ?? ww * 1.3), wx = Math.round(X0 + q.u * w), wy0 = Math.max(wallTop + 6, FY - 16 - wh);
        wins.push([wx, wy0, ww, wh, q.kind ?? "wide"]);
        if (spec.floors > 1) { const uy = wy0 - 30; if (uy > wallTop + 6) wins.push([wx, uy, ww, Math.max(10, wh - 4), q.kind === "arched" ? "arched" : "sash"]); }
      }
      if (!wins.length && spec.floors > 1 && form !== "falseFront") wins.push([Math.round(cxB), Math.max(wallTop + 6, FY - 46 - 18), 10, 14, "sash"]);
      for (const [wx, wy0, ww, wh, kind] of wins) {
        const x0 = wx - (ww >> 1), x1 = x0 + ww - 1, y1 = wy0 + wh - 1, broken = wear >= 0.55 && hash(wx, wy0) < wear;
        for (let y = wy0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          if (kind === "arched") { const r = ww / 2, cy = wy0 + r; if (y < cy && (x - (x0 + r - 0.5)) ** 2 + (y - cy) ** 2 > r * r) continue; }
          const edge = x === x0 || x === x1 || y === y1 || (kind !== "arched" && y === wy0) || (kind === "arched" && (x - (x0 + ww / 2 - 0.5)) ** 2 + (y - (wy0 + ww / 2)) ** 2 > (ww / 2 - 1.2) ** 2 && y < wy0 + ww / 2);
          const mullion = x === wx || (kind === "sash" ? y === wy0 + (wh >> 1) || y === wy0 + (wh >> 1) + 1 : kind === "wide" ? y === wy0 + Math.round(wh * 0.4) : kind === "casement" ? y === wy0 + (wh >> 1) : false);
          const glass = flat ? "#5a90ac" : y < wy0 + 3 ? "#8ab8d0" : (x + y) % 9 === 0 ? "#b8dcec" : y > y1 - 4 && spec.condition !== "ruined" ? "#e8c070" : "#5a90ac";   // (a warm lamp low in the glass)
          set(x, y, edge ? "#efe2c4" : mullion ? "#d8cfb8" : broken && hash(x, y) < 0.5 ? "#2a2630" : glass);
        }
        if (!flat) for (let i = 1; i < Math.min(ww, wh) - 2; i++) { const gx = x0 + 1 + i, gy = y1 - 1 - i; if (gx < x1 && gy > wy0 && get(gx, gy) !== "#d8cfb8" && get(gx, gy) !== "#efe2c4" && i % 3 !== 0) set(gx, gy, "#b8dcec"); }   // (a glint)
        if (kind !== "arched") for (let x = x0 - 1; x <= x1 + 1; x++) { set(x, wy0 - 1, tone(wp, 3)); set(x, wy0 - 2, "#efe2c4"); }   // (the head board)
        for (let x = x0 - 2; x <= x1 + 2; x++) { set(x, y1 + 1, "#efe2c4"); set(x, y1 + 2, tone(wp, 3)); }   // (the sill)
        if (spec.shutters && kind !== "arched" && x0 - 5 > X0 + 1 && x1 + 5 < X1 - 1) for (const sx of [x0 - 5, x1 + 2]) for (let y = wy0; y <= y1; y++) for (let x = sx; x < sx + 4; x++) { const sc = SHUT[spec.walls] ?? SHUT.plank; set(x, y, x === sx || x === sx + 3 ? (flat ? sc[1] : sc[2]) : (y - wy0) % 3 === 0 && !flat ? sc[1] : sc[0]); }
        if (spec.condition === "ruined" && broken) for (let x = x0 - 1; x <= x1 + 1; x++) { const y = wy0 + Math.round((x - x0) * wh / ww * 0.6) + 2; set(x, y, "#8a5a36"); set(x, y + 1, "#6a4026"); }   // (boarded up)
        meta.windows++;
      }
      // ---- the door: trim, a head board, panels (or boards), a knob, a transom for a front door, a step
      const L = dx - (dw >> 1), R = L + dw - 1, T = FY - 2 - dh;
      for (let y = T; y < FY - 2; y++) for (let x = L; x <= R; x++) {
        const edge = x <= L + 1 || x >= R - 1 || y <= T + 1;
        let col = edge ? (x === L || x === R || y === T ? tone(wp, 3) : "#efe2c4") : "#8a5a36";
        if (!edge) {
          if (door.kind === "panel") { const py = y - T - 2, ph = dh - 4, inPanel = (x > L + 3 && x < R - 3) && ((py > 9 && py < ph * 0.5 - 1) || (py > ph * 0.5 + 2 && py < ph - 3)); col = py < 8 ? (py === 7 || x === dx ? "#d8cfb8" : flat ? "#5a90ac" : py < 3 ? "#8ab8d0" : "#5a90ac") : inPanel ? (x === L + 4 || py === 10 || py === Math.ceil(ph * 0.5 + 3) ? "#6a4026" : "#9a6a42") : x < dx ? "#a8744a" : "#8a5a36"; }
          else col = (x - dx) % 4 === 0 ? "#6a4026" : x < dx ? "#a8744a" : "#8a5a36";
          if (wearAt(x >> 1, y >> 2, 0.12, 8)) col = "#a08a6a";   // (worn paint)
        }
        set(x, y, col);
      }
      for (let x = L - 2; x <= R + 2; x++) { set(x, T - 1, "#efe2c4"); set(x, T - 2, tone(wp, 3)); }
      set(R - 3, FY - 2 - Math.round(dh * 0.45), "#ffd27a"); set(R - 3, FY - 1 - Math.round(dh * 0.45), "#a8744a");
      for (let x = L - 3; x <= R + 3; x++) { set(x, FY - 1, "#c8c4cc"); set(x, FY, "#7c7884"); }   // (the step)
      meta.door = true;
      // ---- the porch, the awning or the stoop's hood
      const P = spec.porch?.kind;
      if (P === "porch" || P === "awning") {
        const awning = P === "awning", py = T - (awning ? 4 : 6), ph = awning ? 5 : 6, px0 = X0 - 3, px1 = X1 + 3, mat = awning ? ROOFS.tin.pal : rp;
        // the roof: a lean-to, its top edge against the wall, its front edge a fascia
        for (let y = py; y < py + ph; y++) for (let x = px0; x <= px1; x++) { const r = py + ph - 1 - y; let col = y === py + ph - 1 ? tone(wp, 3) : y === py + ph - 2 ? "#efe2c4" : r === ph - 2 ? tone(mat, 0) : awning ? ((x - px0) % 6 === 0 ? tone(mat, 3) : tone(mat, 1)) : (r % 2 === 0 ? tone(mat, 2) : tone(mat, 1)); if (!awning && spec.roof === "thatch" && hash(x, y) > 0.8) col = tone(mat, 2); set(x, y, col); }
        for (let y = py + ph; y < py + ph + 3; y++) for (let x = X0; x <= X1; x++) { const c0 = get(x, y); if (c0 && c0 !== "#efe2c4" && c0 !== "#d8cfb8") set(x, y, flat ? tone(wp, 2) : tone(wp, y === py + ph ? 3 : 2)); }   // (its shade on the wall)
        // the posts, and a rail between them on a porch
        const span = Math.max(1, Math.round((px1 - px0 - 4) / 36)), posts = [];
        for (let i = 0; i <= span; i++) posts.push(Math.round(px0 + 2 + i * (px1 - px0 - 4) / span));
        const inWin = (x) => wins.some(([wx, , ww]) => Math.abs(x - wx) <= (ww >> 1) + 6);
        for (const x of posts) { if (Math.abs(x - dx) < (dw >> 1) + 3 || inWin(x)) continue; for (let y = py + ph; y < FY - 2; y++) { set(x, y, "#efe2c4"); set(x + 1, y, tone(wp, 2)); } meta.posts++; }
        if (!awning) for (let x = px0 + 2; x <= px1 - 2; x++) { if (x >= L - 3 && x <= R + 3) continue; if (wins.some(([wx, wy0, ww, wh]) => wy0 + wh > FY - 14 && Math.abs(x - wx) <= (ww >> 1) + 2)) continue; set(x, FY - 12, "#efe2c4"); set(x, FY - 11, tone(wp, 2)); if ((x - px0) % 4 === 0) for (let y = FY - 10; y < FY - 3; y++) set(x, y, "#d8cfb8"); }
        // the floor: a boardwalk's planks across the front
        for (let x = px0; x <= px1; x++) for (let y = FY - 3; y <= FY - 2; y++) set(x, y, y === FY - 3 ? (x % 7 === 0 ? tone(WALLS.plank.pal, 2) : tone(WALLS.plank.pal, 0)) : tone(WALLS.plank.pal, 2));
        meta.porch = P;
      } else if (P === "stoop") {
        // a little gabled hood over the door on two brackets
        const hy = T - 4, hw = (dw >> 1) + 5;
        for (let j = 0; j < 7; j++) for (let x = dx - hw + j; x <= dx + hw - j; x++) { const e = x === dx - hw + j || x === dx + hw - j; set(x, hy - j, j === 0 ? tone(wp, 3) : e ? "#efe2c4" : x < dx ? tone(rp, 0) : x === dx ? tone(rp, 3) : tone(rp, 2)); }
        for (const bx of [dx - hw + 1, dx + hw - 1]) for (let y = hy + 1; y < hy + 5; y++) set(bx, y, "#efe2c4");
        meta.porch = "stoop";
      }
    }
    // ---- the chimney (brick on wood, stone on stone and logs): through the slope, a corbelled cap, its flue dark, soot
    if (spec.chimney && form !== "cone" && form !== "mound") {
      const pal = spec.walls === "stone" || spec.walls === "log" ? STONE : BRICK, cx = X1 - Math.round(w * 0.2);
      const roofAt = form === "front" ? (meta.peak ?? wallTop) - back + 2 : form === "falseFront" ? wallTop - 16 : (meta.roofTop ?? wallTop) + 3;
      const top = roofAt - 12, bot = form === "front" || form === "falseFront" ? roofAt + 6 : roofAt + Math.round(rise * 0.35);
      for (let y = top; y < bot; y++) for (let x = cx - 3; x <= cx + 3; x++) { const brick = pal === BRICK ? ((y - top) % 3 === 0 || (x + Math.floor((y - top) / 3) * 2) % 4 === 0) : ((y - top) % 4 === 0 || (x + Math.floor((y - top) / 4) * 3) % 5 === 0); set(x, y, brick ? tone(pal, 3) : x === cx - 3 ? tone(pal, 0) : x === cx + 3 ? tone(pal, 2) : tone(pal, 1)); }
      for (let x = cx - 4; x <= cx + 4; x++) { set(x, top, tone(pal, 0)); set(x, top + 1, tone(pal, 2)); }
      for (let x = cx - 2; x <= cx + 2; x++) set(x, top - 1, wear > 0.3 ? "#2a2226" : "#3a3236");
      if (!flat && wear > 0.15) for (let x = cx - 3; x <= cx + 3; x++) if (hash(x, top) < wear * 2) set(x, top + 2, "#3a3236");   // (soot under the cap)
      meta.chimney = true;
    }
    if (spec.belfry && form === "front") {
      const cx = Math.round(cxB), base = (meta.peak ?? wallTop) - back + 1;
      for (let y = base - 14; y < base; y++) for (let x = cx - 4; x <= cx + 4; x++) set(x, y, y < base - 10 ? tone(rp, y === base - 14 ? 0 : 1) : (x === cx - 4 || x === cx + 4) ? "#efe2c4" : y > base - 8 && y < base - 2 && Math.abs(x - cx) < 3 ? "#3a2a2a" : tone(wp, 1));
      for (let y = base - 7; y < base - 4; y++) set(cx, y, "#e0aa4a");   // the bell
      for (let y = base - 20; y < base - 14; y++) for (let x = cx - Math.floor((y - base + 20) / 3); x <= cx + Math.floor((y - base + 20) / 3); x++) set(x, y, x < cx ? tone(rp, 0) : tone(rp, 2));   // a little spire
    }
    // the outline: every edge pixel next to empty gets the ink (both styles; the 2D look's ink is the same line at ×0.6)
    const out = [];
    for (const key of grid.keys()) { const [x, y] = key.split(",").map(Number); for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!grid.has((x + ax) + "," + (y + ay))) out.push([x + ax, y + ay]); }
    for (const [x, y] of out) if (y <= FY) set(x, y, INK);
    meta.ink = out.length > 0; meta.wear = worn;
    // onto the canvas at the style's scale (whole pixels: the 2D look rounds each world px to its art px)
    for (const [key, col] of grid) { const [x, y] = key.split(",").map(Number); g.fillStyle = col; g.fillRect(Math.floor(x * k), Math.floor(y * k), Math.max(1, Math.ceil((x + 1) * k) - Math.floor(x * k)), Math.max(1, Math.ceil((y + 1) * k) - Math.floor(y * k))); }
    return { c, ax: Math.round((X0 + w / 2) * k), ay: Math.round(FY * k), w: cw, h: ch, meta };
  }

  // ---------------------------------------------------------------------------------------------- placing
  const DONE = new Map();   // name → spec JSON (re-registered only when the spec changes)
  function nameOf(p) { return "ext_" + String(p.id ?? p.building ?? "b").replace(/[^A-Za-z0-9_]/g, "_"); }
  function placed(p) {
    const spec = p?.exterior?.spec; if (!spec || !num(spec.w) || !num(spec.d)) return null;
    const name = nameOf(p), key = JSON.stringify(spec), I = V.Interior;
    if (I?.register && DONE.get(name) !== key) {
      for (const style of ["3d", "2d"]) { try { I.register(style, name, () => paint(spec, style), { label: spec.label, group: "exterior", mount: "floor", solid: { x0: -spec.w / 2, x1: spec.w / 2, y0: -spec.d, y1: 0 }, size: { w: spec.w, h: spec.wallH } }); } catch (e) { console.warn("exterior: couldn't register " + name, e); } }
      DONE.set(name, key);   // (registering again drops the old pictures: a changed spec repaints)
    }
    return { name, state: "S", w: spec.w, d: spec.d };
  }
  V.Exterior = { plan, paint, placed, nameOf, KINDS, FORMS, WALLS, ROOFS, PORCHES, WEAR, PITCH };
})(typeof window !== "undefined" ? window : globalThis);
