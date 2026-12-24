// Patches (Mom's calico) and the house. She's allowed in (Soot never is), so now and then she pops indoors for a while,
// and everything she does in there is seen through the windows (village-core's vil.indoorView lists her, at her real
// spot on the indoor floor, L.indoor: x along the house, y into it; both renderers draw that list):
//   - a look out of a window from the inside ledge (c.inSill = "window" | "gpWindow"), a nap by the hearth, a wander
//   - THE WINDOW STANDOFF: Soot is out on a downstairs sill (shared/village-soot.js) and she comes to the inside of that
//     glass: nose to nose, both tails swishing (slow, then faster: vil.catStandoff.tail), ears twitching, 10–20 s; it ends
//     with one of them breaking off (she yawns and turns away; or Soot hops down; or a paw-tap on the glass, "tink", and
//     he startles off). vil.catStandoff { win, t, tail, sootDir, end: null | "yawn" | "sootDown" | "tap", tapped }
//   - THE YARN CAPER, INDOORS: a ball from Mom's basket batted across the kitchen floor, chased, pounced on, a tangle
//     (vil.cats.yarnIn { x, y, vx, vy, rot, string, tangle }: drawn through the window, Village.Patches.drawYarn); if Mom's
//     about she catches her ("Patches! That's my good wool!") and takes it back
//   - IN MOM'S LAP: whenever Mom sits (her porch rocker, knitting; indoors in a chair), sometimes Patches hops up into
//     her lap, kneads, turns round and curls up purring (c.lap; Mom strokes her: Mom's act "lapCat"; a hum or "Hello,
//     kitty"); now and then she bats at the knitting yarn from there; she stays a while, then hops down. Outdoors she's
//     a real cat up on the lap (zOver = the porch + LAP, sortY just in front of Mom); indoors the window draws her on
//     Mom's lap (vil.indoorView: just after Mom, LAP px up from her feet, at her size)
// Both styles draw the same numbers. Bounded: one ball at most, no lists that grow.
//   const P = Village.Patches.create(api)   P.pick() → a job for her life now (or null) · P.resume() (restarted indoors)
//   P.view(id, win, out) (village-core's indoorView adds her and the ball) · P.debug(kind) · P.state()
//   Village.Patches.drawYarn(ctx, X, Y, sc, u, ball, size) (a renderer: the indoor ball with its strand; X, Y = its foot)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  // how high Mom's lap is above her feet when she sits (3D px at full size = world px; both styles, both places)
  const LAP = 6, LAP_DX = 0;
  // the inside ledge of each downstairs window: her feet's drop below the room's floor line there (3D px, as
  // vil.indoorView's fy: the rooms' floor lines sit 5 / 4 px above the opening's bottom)
  const SILL_FY = { window: -1, gpWindow: -2 };
  const SITS = new Set(["knit", "sit", "lapCat"]);

  function create(api) {
    const { vil, L, s, patches: c, soot, mom, host, moveIn, setAct, sfx, voice, say, log, comeOut, dirOf, day, wet, inSc, inFy, catGo, upstairs, assign } = api;
    const I = L.indoor, K = L.window;
    const st = vil.cats = { yarnIn: null, lapAt: -999, standAt: -999, yarnAt: -999, visitAt: -999 };
    c.inZ = 0; c.inSill = null; c.lap = false; c.lapK = 0;
    const sills = () => (V.Soot?.sills(L) ?? []).filter((q) => !q.up);
    // Soot out on a downstairs sill right now (→ that sill)
    const sootSill = () => (soot.where === "sill" ? sills().find((q) => q.id === soot.sill) ?? null : null);
    const leaveNow = () => vil.house.night || vil.flags.bed || Boolean(c.pending) || Boolean(c.interrupt);
    const momSitsOut = () => mom.visible && !mom.inside && mom.seated && !mom.sceneBy && !mom.pending && !vil.pipInRocker && SITS.has(mom.act);
    const momSitsIn = () => mom.inside && !mom.visible && mom.seated && !upstairs(mom) && !mom.sceneBy && !mom.pending && SITS.has(mom.act);
    const sillZ = (id) => inFy(0) - (SILL_FY[id] ?? 0);

    // ---------------------------------------------------------------------------------------------- moving about indoors
    function* walkIn(x, d, { act = "walk", speed = 22 * s, until = null } = {}) {
      const y = I.yAt(d);
      if (Math.hypot(x - c.x, y - c.y) < 0.3) return;
      setAct(c, act); c.dir = dirOf(x - c.x, y - c.y);
      yield (dt) => {
        if (until?.()) return true;
        const dx = x - c.x, dy = y - c.y, dd = Math.hypot(dx, dy);
        if (dd <= speed * dt + 0.01) { c.x = x; c.y = y; return true; }
        c.x += dx / dd * speed * dt; c.y += dy / dd * speed * dt; c.dir = dirOf(dx, dy);
        return false;
      };
      setAct(c, "stand");
    }
    // a hop indoors (up onto a window's inside ledge, or down): x, depth d, inZ (3D px up from the floor there)
    function* hopIn(x, d, z, { dur = 0.7, height = 5 } = {}) {
      const x0 = c.x, y0 = c.y, z0 = c.inZ ?? 0, y1 = I.yAt(d);
      if (Math.abs(x - x0) > 0.5 * s) c.dir = x > x0 ? "E" : "W";
      setAct(c, "leap", dur); c.tail = 0.8;
      let t = 0, landed = false;
      yield (dt) => {
        t += dt; const k = t / dur;
        if (k < 0.3) return false;
        if (k < 0.82) { const u = (k - 0.3) / 0.52; c.x = lerp(x0, x, u); c.y = lerp(y0, y1, u); c.inZ = lerp(z0, z, u) + Math.sin(u * Math.PI) * height; return false; }
        if (!landed) { landed = true; c.x = x; c.y = y1; c.inZ = z; sfx("tap", { x: c.x, y: L.house.front, k: 0.4 }); }
        return k >= 1;
      };
      c.inZ = z;
    }
    // a leap outdoors (onto Mom's lap, down off it): z = the world height to land at
    function* hop(x, y, z, { dur = 0.75, height = 6 * s } = {}) {
      const x0 = c.x, y0 = c.y, z0 = c.zOver ?? c.z ?? 0;
      c.dir = dirOf(x - x0, y - y0); setAct(c, "leap", dur); c.tail = 0.8;
      let t = 0, landed = false;
      yield (dt) => {
        t += dt; const k = t / dur;
        if (k < 0.3) { c.zOver = z0; return false; }
        if (k < 0.82) { const u = (k - 0.3) / 0.52; c.x = lerp(x0, x, u); c.y = lerp(y0, y, u); c.zOver = lerp(z0, z, u) + Math.sin(u * Math.PI) * height; return false; }
        if (!landed) { landed = true; c.x = x; c.y = y; sfx("tap", c); }
        c.zOver = z; return k >= 1;
      };
    }
    // in through the door (it opens, she slips in, it shuts) and out again
    function* goIn() {
      yield* catGo(c, L.doorPt.x, L.doorPt.y + 2 * s, { act: "trot" });
      c.dir = "N"; vil.house.door = 1; sfx("door", L.doorPt); yield 0.4;
      c.visible = false; c.inside = true; c.zOver = null; c.perch = false; c.inZ = 0; c.inSill = null; c.lap = false;
      c.x = I.door; c.y = I.yAt(0.1);
      yield 0.3; vil.house.door = 0; sfx("latch", L.doorPt);
      st.visitAt = vil.t; log("Patches goes indoors");
    }
    // back on the floor from wherever she is in there (the ledge, Mom's lap)
    function* toFloor() {
      if (c.lap) { yield* offLapIn(); }
      if (c.inSill || (c.inZ ?? 0) > 0.5) { c.dir = "N"; yield* hopIn(c.x + rnd(-2, 2) * s, 0.22, 0, { dur: 0.6, height: 2 }); c.inSill = null; }
      c.inZ = 0; c.lap = false; c.lapK = 0;
    }
    function* goOut() {
      yield* toFloor();
      if (c.held === "yarn") c.held = null;
      yield* walkIn(I.door, 0.1, { act: "trot", speed: 30 * s });
      yield* comeOut(c);
      c.inZ = 0; c.inSill = null;
    }

    // ---------------------------------------------------------------------------------------------- a visit indoors
    function* visit(dur = rnd(70, 160)) {
      c.safe = false;
      if (!c.inside) yield* goIn();
      const t0 = vil.t, done = () => vil.t - t0 > dur || leaveNow();
      let last = null;
      while (!done()) {
        c.safe = false;
        const S = sootSill();
        if (S && !vil.catStandoff && vil.t - st.standAt > 40 && Math.random() < 0.85) { yield* standoff(S); last = "standoff"; continue; }
        if (momSitsIn() && last !== "lap" && vil.t - st.lapAt > 50 && Math.random() < 0.6) { yield* lapIn(); last = "lap"; continue; }
        const r = Math.random();
        if (r < 0.28 && last !== "yarn" && day() && vil.t - st.yarnAt > 180) { yield* yarnIn(); last = "yarn"; }
        else if (r < 0.6 && last !== "sill") { yield* windowSit(Math.random() < 0.7 ? "window" : "gpWindow", done); last = "sill"; }
        else if (r < 0.82 && last !== "nap") { yield* hearthNap(done); last = "nap"; }
        else { yield* wander(); last = "wander"; }
        yield 0.2;
      }
      yield* goOut();
    }
    // (her life restarted while she was indoors: carry on in there a little, or out she comes, properly)
    function* resume() {
      c.safe = false; c.visible = false; c.held = c.held === "yarn" ? null : c.held;
      vil.catStandoff = null;                              // (only she runs one: it ended with her old job)
      if (!leaveNow() && Math.random() < 0.5) { yield* toFloor(); yield* visit(rnd(30, 80)); return; }
      yield* goOut();
    }
    function* wander() {
      const x = rnd(L.house.x0 + 14 * s, L.house.x1 - 14 * s), d = rnd(0.55, 0.95);
      yield* walkIn(x, d, { speed: 18 * s }); c.dir = pick(["S", "SE", "SW"]);
      const a = pick(["sit", "groom", "washFace", "loaf"]);
      setAct(c, a, a === "washFace" ? 4.8 : a === "groom" ? 2.4 : 0); yield a === "washFace" ? 4.8 : rnd(3, 7);
      setAct(c, "sit"); yield rnd(1, 3);
    }
    // the warm spot by the hearth: round and round, a knead, curled up, purring
    function* hearthNap(done) {
      yield* walkIn(I.hearth + rnd(-3, 3) * s, 0.86, { speed: 18 * s });
      setAct(c, "circle", 1.2); yield 1.2; setAct(c, "knead", 1.6); yield 1.6;
      setAct(c, "curl"); c.face = "sleep"; c.dir = pick(["E", "W"]);
      const d = rnd(20, 45); let t = 0;
      yield (dt) => { t += dt; return t > d || done() || (Boolean(sootSill()) && t > 6 && Math.random() < dt * 0.3); };
      c.face = "neutral"; setAct(c, "stretch", 1.4); yield 1.4; setAct(c, "sit");
    }
    // up on the inside ledge of a window, looking out (the birds, the yard); if Soot lands on that sill: the standoff
    function* toSill(id, x = null) {
      const W = L[id]; if (!W) return false;
      const tx = x ?? clamp(W.x + rnd(-0.25, 0.25) * W.w, W.x - W.w / 2 + 6 * s, W.x + W.w / 2 - 6 * s);
      if (c.inSill === id) { if (Math.abs(c.x - tx) > 1 * s) { setAct(c, "walk"); c.dir = tx > c.x ? "E" : "W"; const x0 = c.x; let t = 0; const dur = Math.abs(tx - x0) / (12 * s); yield (dt) => { t += dt; c.x = lerp(x0, tx, Math.min(1, t / dur)); return t >= dur; }; } return true; }
      if (c.inSill) yield* toFloor();
      yield* walkIn(tx, 0.24, { act: "trot", speed: 26 * s });
      c.dir = "S"; setAct(c, "watch"); yield 0.4;
      yield* hopIn(tx, 0, sillZ(id), { dur: 0.7, height: 4 });
      c.inSill = id; setAct(c, "sit"); c.dir = "S";
      return true;
    }
    function* windowSit(id, done) {
      if (!(yield* toSill(id))) return;
      const d = rnd(8, 20); let t = 0, seg = 0;
      while (t < d && !done()) {
        const S = sootSill();
        if (S && S.id === id && !vil.catStandoff) { yield* standoff(S); return; }
        if (seg <= 0) { seg = rnd(2.5, 5); const r = Math.random(); c.dir = pick(["S", "SE", "SW"]); setAct(c, r < 0.5 ? "sit" : r < 0.75 ? "watch" : r < 0.9 ? "loaf" : "washFace", r >= 0.9 ? 4.8 : 0); if (r >= 0.9) seg = 4.8; c.tail = c.act === "watch" ? 1 : 0.4; }
        yield 0.25; t += 0.25; seg -= 0.25;
      }
      yield* toFloor();
    }

    // ---------------------------------------------------------------------------------------------- the window standoff
    function* standoff(S) {
      const W = S.w, side = Math.sign(S.x - W.x) || 1, px = S.x - side * 14 * s;   // (just across from him: noses together at the glass)
      st.standAt = vil.t;
      if (!(yield* toSill(S.id, px))) return;
      if (soot.where !== "sill" || soot.sill !== S.id) { setAct(c, "watch"); yield 1.5; yield* toFloor(); return; }
      log("Patches and Soot: a staring match through the glass");
      const sd = { win: S.id, t: 0, tail: 0.3, sootDir: side > 0 ? "NW" : "NE", end: null, tapped: false, sootGone: false };
      vil.catStandoff = sd;
      try {
        c.dir = side > 0 ? "SE" : "SW"; setAct(c, "stare"); c.tail = 0.3;
        const dur = rnd(10, 20); let growl = rnd(3, 6);
        const here = () => soot.where === "sill" && soot.sill === S.id;
        yield (dt) => {
          sd.t += dt; sd.tail = 0.3 + 0.7 * clamp(sd.t / dur, 0, 1) ** 1.3; c.tail = sd.tail;
          growl -= dt; if (growl <= 0) { growl = rnd(4, 8); sfx("chatter", { x: S.x, y: L.house.front, k: 0.35 }); }
          return sd.t > dur || !here() || leaveNow();
        };
        if (here() && !leaveNow()) {
          const r = Math.random();
          if (r < 0.4) {                                    // she yawns, bored of him, and turns away
            sd.end = "yawn"; setAct(c, "yawn", 1.1); sfx("yawn", { x: c.x, y: L.house.front, k: 0.3 }); yield 1.1;
            c.dir = "N"; setAct(c, "sit"); c.tail = 0.3; vil.catStandoff = null; yield 0.8;
          } else if (r < 0.75) {                            // Soot breaks off first: down he hops; she watches him go
            sd.end = "sootDown"; let w = 0; yield (dt) => (w += dt) > 3 || sd.sootGone || !here();
            vil.catStandoff = null; setAct(c, "watch"); c.tail = 0.6; yield 1.6;
            setAct(c, "washFace", 4.8); yield 2.4; setAct(c, "sit");
          } else {                                          // a little paw-tap on the glass: "tink!" He startles off
            sd.end = "tap"; setAct(c, "swat", 0.6); yield 0.3;
            sfx("ding", { x: S.x, y: L.house.front, k: 0.22 }); sd.tapped = true; yield 0.4;
            let w = 0; yield (dt) => (w += dt) > 2 || sd.sootGone || !here();
            vil.catStandoff = null; setAct(c, "proud", 1.6); c.dir = "S"; yield 1.6; setAct(c, "sit");
          }
        }
      } finally { if (vil.catStandoff === sd) vil.catStandoff = null; c.tail = 0.3; }
      yield 0.5; yield* toFloor();
    }

    // ---------------------------------------------------------------------------------------------- Mom's lap
    let momWas = null;
    function stroke(on) {
      if (on && (mom.act === "knit" || mom.act === "sit")) { momWas = mom.act; setAct(mom, "lapCat"); }
      else if (!on && mom.act === "lapCat") { setAct(mom, momWas ?? "sit"); momWas = null; }
    }
    // up in her lap: a knead, round once, curled up purring; Mom strokes her now and then (and hums, or says hello); if
    // Mom's knitting, a bat at the yarn now and then. Until Mom gets up, or Patches has had enough
    function* lapStay(sits) {
      st.lapAt = vil.t; log("Patches curls up in Mom's lap");
      c.lap = true;
      setAct(c, "knead", 2); voice(c, "purr"); yield 2;
      if (!sits()) return;
      setAct(c, "circle", 1.2); yield 1.2;
      c.dir = pick(["E", "W"]); setAct(c, "curl"); c.face = "sleep";
      if (Math.random() < 0.75) say("mom", pick(["Hello, kitty.", "Well, hello there, Patches.", "There's my girl.", "Comfy, sweetheart?", "Hm-hm-hmm…"]), "happy", 2);
      const stay = rnd(25, 60); let t = 0, next = rnd(1.5, 4), strokeT = 0, purr = 1.5, bat = rnd(8, 16), batT = 0;
      yield (dt) => {
        t += dt; purr -= dt;
        if (!sits() && mom.act !== "lapCat") return true;
        if (purr <= 0 && c.act === "curl") { purr = rnd(2.5, 4); voice(c, "purr"); }
        if (strokeT > 0) { strokeT -= dt; if (strokeT <= 0) { stroke(false); next = rnd(4, 9); } }
        else if ((next -= dt) <= 0 && batT <= 0) { stroke(true); strokeT = rnd(2.5, 4.5); if (Math.random() < 0.25) say("mom", pick(["Hm-hm-hmm…", "Good kitty.", "Soft as a cloud, you are."]), "happy", 1.6); }
        // a bat at the knitting yarn from her lap (only while Mom knits, not while she strokes her)
        if (batT > 0) { batT -= dt; if (batT <= 0) { c.dir = pick(["E", "W"]); setAct(c, "curl"); c.face = "sleep"; } }
        else if (mom.act === "knit" && (bat -= dt) <= 0) {
          bat = rnd(10, 18); batT = 1.4; c.face = "neutral"; c.dir = "N"; setAct(c, "swat", 1.4); sfx("tap", c);
          if (Math.random() < 0.6) { mom.face = "laugh"; say("mom", pick(["Patches, you silly thing!", "That's not for you, kitty!", "Oh, you rascal."]), "happy", 1.8); }
        }
        return t > stay;
      };
      stroke(false); c.face = "neutral";
      if (sits()) { setAct(c, "stretch", 1.2); yield 1.2; }
    }
    function* lapOut() {
      c.safe = false;
      yield* catGo(c, mom.x + 9 * s, mom.y + 6 * s, { act: "trot" });
      if (!momSitsOut()) return;
      c.dir = dirOf(mom.x - c.x, mom.y - c.y); setAct(c, "meow", 0.8); voice(c, "meow"); yield 0.8;
      if (!momSitsOut()) return;
      const lapY = mom.y + 0.6 * s;
      c.sortY = lapY; c.navAllow = "chair";
      try {
        yield* hop(mom.x + LAP_DX * s, lapY, L.porch.z + LAP * s, { dur: 0.8, height: 6 * s });
        yield* lapStay(momSitsOut);
        // down again, onto the boards in front of her
        yield* hop(mom.x + 10 * s, mom.y + 9 * s, L.porch.z, { dur: 0.6, height: 3 * s });
      } finally { c.zOver = null; c.sortY = null; c.lap = false; c.navAllow = null; stroke(false); }
      setAct(c, "sit"); c.dir = "S";
      if (Math.random() < 0.5) { setAct(c, "washFace", 4.8); yield 4.8; }
    }
    // indoors: the same, drawn on her lap in the window (vil.indoorView puts her there: c.lap, c.lapK 0..1 the hop)
    function* lapIn() {
      yield* toFloor();
      yield* walkIn(mom.x + 8 * s, Math.max(0, I.dOf(mom.y) - 0.12), { act: "trot", speed: 26 * s });
      if (!momSitsIn()) return;
      c.dir = "W"; setAct(c, "meow", 0.8); voice(c, "meow"); yield 0.8;
      if (!momSitsIn()) return;
      c.lapFrom = { x: c.x, y: c.y }; c.lap = true; c.lapK = 0;
      try {
        setAct(c, "leap", 0.8); let t = 0;
        yield (dt) => { t += dt; c.lapK = clamp((t / 0.8 - 0.3) / 0.52, 0, 1); return t >= 0.8; };
        c.lapK = 1; c.x = mom.x; c.y = mom.y;
        yield* lapStay(momSitsIn);
      } finally { stroke(false); }
      yield* offLapIn();
    }
    function* offLapIn() {
      if (!c.lap) return;
      c.lapFrom = { x: mom.x + 9 * s, y: I.yAt(Math.max(0, I.dOf(mom.y) - 0.12)) };
      setAct(c, "leap", 0.6); let t = 0;
      yield (dt) => { t += dt; c.lapK = 1 - clamp((t / 0.6 - 0.3) / 0.52, 0, 1); return t >= 0.6; };
      c.x = c.lapFrom.x; c.y = c.lapFrom.y; c.lap = false; c.lapK = 0; setAct(c, "sit");
    }

    // ---------------------------------------------------------------------------------------------- yarn, indoors
    const yMin = () => I.yAt(0.97), yMax = () => I.yAt(0.66);
    const xMin = () => K.x - K.w / 2 - 4 * s, xMax = () => K.x + K.w / 2 + 4 * s;
    function roll(Y, dt) {
      if (!Y || Y.tangle) return;
      const f = Math.exp(-2.4 * dt);
      Y.x += Y.vx * dt; Y.y += Y.vy * dt; Y.vx *= f; Y.vy *= f; Y.rot += Y.vx * dt * 0.25;
      if (Y.x < xMin()) { Y.x = xMin(); Y.vx = Math.abs(Y.vx) * 0.5; }
      if (Y.x > xMax()) { Y.x = xMax(); Y.vx = -Math.abs(Y.vx) * 0.5; }
      if (Y.y < yMin()) { Y.y = yMin(); Y.vy = Math.abs(Y.vy) * 0.5; }
      if (Y.y > yMax()) { Y.y = yMax(); Y.vy = -Math.abs(Y.vy) * 0.5; }
      if (Math.abs(Y.vx) > 2 * s) Y.trail = Y.vx > 0 ? -1 : 1;
    }
    const momCanCatch = (Y) => mom.inside && !mom.visible && !upstairs(mom) && !mom.seated && mom.safe && mom.jobName === "life" && !mom.sceneBy && !mom.interrupt && !mom.pending && Math.abs(mom.x - Y.x) < 70 * s;
    function* momCatch(Y) {
      mom.face = "surprised"; say("mom", "Patches! That's my good wool!", "surprised", 2.2);
      mom.dir = Y.x < mom.x ? "W" : "E"; setAct(mom, "stand"); yield 0.7;
      yield* moveIn(mom, clamp(Y.x + (mom.x < Y.x ? -6 : 6) * s, I.wl - 30 * s, L.house.x1 - 12 * s), { d: clamp(I.dOf(Y.y) - 0.05, 0, 1) });
      mom.dir = "S"; setAct(mom, "stand"); mom.gesture = { name: "petCat", t: 0, dur: 1.4, k: 0 }; yield 0.7;
      if (st.yarnIn === Y) st.yarnIn = null;                // (up it comes, back into her basket)
      yield 0.7; mom.face = "smile";
      say("mom", pick(["Silly kitty. Back in the basket.", "You little rascal.", "Not my good wool, Patches!"]), "happy", 1.8);
      setAct(mom, "dustHands", 1.2); yield 1.2; setAct(mom, "stand");
    }
    function* yarnIn() {
      st.yarnAt = vil.t; log("Patches plays with yarn indoors");
      yield* toFloor();
      // to Mom's basket by the hall for a ball (out of sight), and back into view with it in her mouth
      yield* walkIn(I.hall + 4 * s, 0.6, { act: "trot", speed: 28 * s }); setAct(c, "sit"); yield 0.8;
      c.held = "yarn"; voice(c, "meow");
      yield* walkIn(rnd(K.x - K.w * 0.3, K.x + K.w * 0.3), rnd(0.75, 0.92), { act: "carryYarn", speed: 26 * s });
      c.held = null;
      const sd = /W/.test(c.dir) ? -1 : 1;
      const Y = st.yarnIn = { x: c.x + sd * 5 * s, y: c.y + 0.4 * s, vx: 0, vy: 0, rot: 0, string: 0.05, tangle: 0, trail: -sd };
      sfx("tap", { x: c.x, y: L.house.front, k: 0.3 });
      let t = 0, caught = false, tangled = false;
      const play = rnd(14, 24), tick = (dt) => { roll(Y, dt); };
      try {
        while (t < play && !leaveNow() && st.yarnIn === Y) {
          if (!caught && momCanCatch(Y) && t > 4 && Math.random() < 0.6) {
            caught = true; mom.interrupt = momCatch(Y);
            c.dir = "S"; setAct(c, "watch"); c.tail = 0.2; yield 1.2;
            let w = 0; yield (dt) => { w += dt; tick(dt); return st.yarnIn !== Y || w > 8; };
            setAct(c, "groom", 2.4); yield 2.4; break;
          }
          c.dir = dirOf(Y.x - c.x, Y.y - c.y);
          const far = Math.hypot(Y.x - c.x, Y.y - c.y);
          if (far > 8 * s) {                               // after it
            const gx = Y.x - Math.sign(Y.x - c.x || 1) * 6 * s;
            setAct(c, "trot"); let w = 0;
            yield (dt) => { w += dt; tick(dt); const dx = gx - c.x, dy = Y.y - c.y, dd = Math.hypot(dx, dy), sp = 34 * s; if (dd <= sp * dt) { c.x = gx; c.y = Y.y; return true; } c.x += dx / dd * sp * dt; c.y += dy / dd * sp * dt; c.dir = dirOf(dx, dy); return w > 3; };
            t += w; continue;
          }
          const r = Math.random();
          if (r < 0.12 && !tangled) {                      // tangled up in it: a roll, all four paws in the strand
            tangled = true; Y.tangle = 1; Y.x = c.x; Y.y = c.y + 0.3 * s; Y.string = 1;
            setAct(c, "roll", 2.6); voice(c, "meow"); let w = 0; yield (dt) => (w += dt) > 2.6;
            Y.tangle = 0; Y.vx = (Math.random() < 0.5 ? -1 : 1) * 14 * s; Y.vy = rnd(-6, 6) * s;
            setAct(c, "groom", 2.4); yield 2.4; t += 5; continue;
          }
          const move = r < 0.4 ? "pounce" : "swat";
          setAct(c, move, move === "pounce" ? 0.6 : 0.5); c.tail = 1;
          let w = 0; yield (dt) => { w += dt; tick(dt); return w > (move === "pounce" ? 0.35 : 0.2); };
          const dx = Math.sign(Y.x - c.x || 1);
          Y.vx = dx * rnd(18, 40) * s; Y.vy = rnd(-10, 10) * s; Y.string = Math.min(1, Y.string + 0.08);
          sfx("tap", { x: Y.x, y: L.house.front, k: 0.3 });
          w = 0; yield (dt) => { w += dt; tick(dt); return w > (move === "pounce" ? 0.3 : 0.35); };
          t += 0.9;
        }
        // done (if the ball's still hers): she picks it up and trots off with it, out of view toward the hall
        if (st.yarnIn === Y && !caught) {
          yield* walkIn(Y.x - Math.sign(Y.x - c.x || 1) * 3 * s, I.dOf(Y.y), { act: "trot", speed: 24 * s });
          st.yarnIn = null; c.held = "yarn";
          yield* walkIn(I.hall + 4 * s, 0.6, { act: "carryYarn", speed: 26 * s });
          c.held = null; setAct(c, "sit"); yield 0.6;
        }
      } finally { if (st.yarnIn === Y) st.yarnIn = null; if (c.held === "yarn") c.held = null; c.tail = 0.3; }
    }

    // ---------------------------------------------------------------------------------------------- her life's hook
    // called by village-core's catLife each round (she's outdoors, free): a job for now, or null (her usual round)
    function pick_() {
      if (c.inside) return resume();
      if (vil.house.night || vil.flags.bed) return null;
      if (momSitsOut() && vil.t - st.lapAt > 60 && Math.random() < 0.8) return lapOut();
      // Soot up on a downstairs sill: she's seen him, and goes in to stare him down from the inside
      if (sootSill() && vil.t - st.standAt > 40 && Math.random() < 0.45) return visit(rnd(30, 70));
      if (vil.t - st.visitAt > 100 && Math.random() < (wet() ? 0.35 : 0.13)) return visit();
      return null;
    }

    // (each frame, from village-core's update: the moments she notices, so she needn't be between two things to catch
    // them. Mom just sat down out on the porch → maybe up into her lap; Soot just landed on a downstairs sill → maybe
    // in she goes to stare him down from the inside. Through c.pending: her nap or wash breaks off for it)
    let momWasSat = false, sootWasSill = null;
    function tick() {
      const sat = momSitsOut(), sill = sootSill()?.id ?? null;
      const free = c.visible && !c.inside && !c.sceneBy && !c.pending && !c.interrupt && !c.lap && c.jobName === "life" && !vil.flags.scene && !vil.house.night && !vil.flags.bed;
      if (sat && !momWasSat && free && vil.t - st.lapAt > 45 && Math.random() < 0.6) c.pending = function* () { yield 0.5; if (momSitsOut()) yield* lapOut(); };
      else if (sill && sill !== sootWasSill && free && vil.t - st.standAt > 40 && Math.random() < 0.5) c.pending = function* () { yield* visit(rnd(30, 70)); };
      momWasSat = sat; sootWasSill = sill;
    }

    // ---------------------------------------------------------------------------------------------- the window view
    // (village-core's vil.indoorView calls this for each downstairs window, after Mom and GrandPip are in `out`)
    function view(id, win, out) {
      const x0 = win.x - win.w / 2, x1 = win.x + win.w / 2;
      const Y = st.yarnIn;
      if (Y && Y.x > x0 - 6 * s && Y.x < x1 + 6 * s) {
        const d = I.dOf(Y.y);
        out.push({ yarn: Y, dx: (Y.x - x0) / s, d: d - 0.004, sc: inSc(d), fy: inFy(d), far: d >= 0.62, shade: 0.22 * d });
      }
      if (!c.inside || c.visible) return;
      const q = { ...c, visible: true, look: c.look ?? c.dir, sortY: null, zOver: null, perch: false };
      if (c.lap && mom.inside) {
        const m = out.find((e) => e.n?.id === "mom"); if (!m) return;
        const k = c.lapK ?? 1, f = c.lapFrom ?? { x: c.x, y: c.y }, d0 = I.dOf(f.y);
        const fy0 = inFy(d0), fy1 = m.fy - LAP * m.sc, sc0 = inSc(d0);
        out.push({ n: q, dx: lerp((f.x - x0) / s, m.dx + LAP_DX, k), d: m.d - 0.002, sc: lerp(sc0, m.sc, k), fy: lerp(fy0, fy1, k) - Math.sin(k * Math.PI) * 4, far: m.far, shade: m.shade, cat: true });
        return;
      }
      if (c.x < x0 - 10 * s || c.x > x1 + 10 * s) return;
      const d = I.dOf(c.y), up = (c.inZ ?? 0) > 0.5;
      out.push({ n: q, dx: (c.x - x0) / s, d, sc: inSc(d), fy: inFy(d) - (c.inZ ?? 0), far: d >= 0.62 && !up, shade: up ? 0 : 0.22 * d, cat: true });
    }

    // ---------------------------------------------------------------------------------------------- debugging
    // vil.debugCats("standoff" | "lap" | "lapIn" | "yarnIn" | "sootSill" | "in" | "out")
    function inNow(x = I.hall, d = 0.6) {
      c.visible = false; c.inside = true; c.zOver = null; c.perch = false; c.sortY = null; c.inZ = 0; c.inSill = null; c.lap = false; c.lapK = 0; c.held = null;
      c.x = x; c.y = I.yAt(d); c.pending = null;
    }
    function debug(kind, arg) {
      const job = (g) => assign(c, (function* () { c.safe = false; yield* g; })(), "life");
      if (kind === "sootSill") { api.sootDebug(arg ?? "window", true); return state(); }
      if (kind === "standoff") {
        const id = arg ?? "window", S = sills().find((q) => q.id === id) ?? sills()[0];
        api.sootDebug(S.id, true); st.standAt = -999; vil.catStandoff = null;
        inNow(S.x - (Math.sign(S.x - S.w.x) || 1) * 14 * s, 0.3);
        job((function* () { yield* standoff(S); yield* visit(rnd(20, 40)); })());
        return state();
      }
      if (kind === "yarnIn") { inNow(); st.yarnAt = -999; job((function* () { yield* yarnIn(); yield* visit(rnd(20, 40)); })()); return state(); }
      if (kind === "lap") {
        // (testing: Mom comes out and sits down in her rocker with her knitting for a while, right now)
        if (!momSitsOut()) {
          const Kt = vil.kit; mom.pending = null;
          assign(mom, (function* () {
            yield* comeOut(mom);
            yield* Kt.moveTo(mom, L.momChair.x - 2 * s, L.momChair.y + 6 * s); mom.dir = "S"; mom.navAllow = "chair"; mom.x = L.momChair.x; mom.y = L.momChair.y + 1 * s;
            setAct(mom, "sitDown", 1.2); yield 1.2; mom.seated = true; mom.held = "knitting"; setAct(mom, "knit"); mom.face = "smile"; mom.safe = true;
            let w = 0; yield (dt) => (w += dt) > 80 || Boolean(mom.pending);
            setAct(mom, "standUp", 1.0); yield 1.0; mom.seated = false; mom.held = null; mom.navAllow = null; setAct(mom, "stand");
          })(), "life");
        }
        job((function* () { let w = 0; yield (dt) => { c.safe = false; return (w += dt) > 40 || momSitsOut(); }; yield 1.5; if (momSitsOut()) yield* lapOut(); })());
        return state();
      }
      if (kind === "lapIn") {
        // (testing: Mom sits down indoors by the kitchen window with her knitting for a while)
        inNow(K.x + 20 * s, 0.5);
        mom.pending = null;
        assign(mom, (function* () {
          if (!mom.inside) yield* api.goIn(mom);
          yield* moveIn(mom, K.x - 8 * s, { d: 0.8 }); mom.dir = "S"; setAct(mom, "sitDown", 1.2); yield 1.2;
          mom.seated = true; mom.held = "knitting"; setAct(mom, "knit"); mom.safe = true;
          let w = 0; yield (dt) => (w += dt) > 70 || Boolean(mom.pending);
          setAct(mom, "standUp", 1); yield 1; mom.seated = false; mom.held = null; setAct(mom, "stand");
        })(), "life");
        job((function* () { let w = 0; setAct(c, "sit"); yield (dt) => (w += dt) > 30 || momSitsIn(); yield 1; st.lapAt = -999; if (momSitsIn()) yield* lapIn(); yield* visit(rnd(20, 40)); })());
        return state();
      }
      if (kind === "in") { inNow(); job(visit(rnd(60, 120))); return state(); }
      if (kind === "out") { job(c.inside ? goOut() : (function* () { yield 0.1; })()); return state(); }
      return state();
    }
    function state() {
      const r = (v) => Math.round(v * 10) / 10;
      return { inside: c.inside, visible: c.visible, x: r(c.x), d: c.inside ? Math.round(I.dOf(c.y) * 100) / 100 : null, inZ: r(c.inZ ?? 0), inSill: c.inSill, lap: c.lap, act: c.act, job: c.jobName,
        standoff: vil.catStandoff ? { win: vil.catStandoff.win, t: r(vil.catStandoff.t), tail: r(vil.catStandoff.tail), end: vil.catStandoff.end } : null,
        yarn: st.yarnIn ? { x: r(st.yarnIn.x), d: Math.round(I.dOf(st.yarnIn.y) * 100) / 100, tangle: st.yarnIn.tangle } : null, soot: soot.where + (soot.sill ? ":" + soot.sill : ""), mom: mom.act + (mom.seated ? " (seated)" : "") + (mom.inside ? " in" : " out") };
    }
    return { pick: pick_, resume, view, tick, debug, state, LAP };
  }

  // ---- the indoor yarn ball (both renderers, through the window): X, Y = its foot on screen; sc = its depth's size;
  // u = screen px per 3D px at that size (3D: sc; 2D: sc × the 2D zoom); size = the ball sprite ("big" 3D, "small" 2D)
  function drawYarn(g, X, Y, sc, u, b, size = "big") {
    const YB = V.YarnBall, cv = YB?.canvas("yarn", size); if (!cv) return;
    const col = YB.lookOf?.("yarn")?.strand ?? "#a88e64", px = (x, y) => g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(u)), Math.max(1, Math.round(u * 0.8)));
    g.fillStyle = col;
    if (b.tangle) {
      // loops of strand all over her (she's rolling in it): three wobbly rings round her middle and legs
      for (let j = 0; j < 3; j++) {
        const cx = X + (j - 1) * 3 * u, cy = Y - (3 + j * 2) * u, r = (4 + j) * u;
        for (let a = 0; a < 14; a++) { const an = a / 14 * Math.PI * 2 + b.rot + j; px(cx + Math.cos(an) * r, cy + Math.sin(an) * r * 0.45); }
      }
    } else {
      // the loose strand trailing from it, back the way it rolled (longer the more it has unwound)
      const n = Math.round(4 + 12 * (b.string ?? 0)), dir = b.trail ?? -1;
      for (let i = 0; i < n; i++) px(X + dir * (3 + i) * u, Y - u * (0.6 + 0.8 * Math.sin(i * 0.9 + b.rot)));
    }
    const w = Math.max(1, Math.round(cv.width * sc)), h = Math.max(1, Math.round(cv.height * sc)), flip = Math.floor(b.rot ?? 0) % 2 !== 0;
    g.save(); g.imageSmoothingEnabled = false;
    if (flip) { g.translate(Math.round(X), 0); g.scale(-1, 1); g.drawImage(cv, -Math.round(w / 2), Math.round(Y - h), w, h); }
    else g.drawImage(cv, Math.round(X - w / 2), Math.round(Y - h), w, h);
    g.restore();
  }

  V.Patches = { create, drawYarn, LAP, SILL_FY };
})(typeof window !== "undefined" ? window : globalThis);
