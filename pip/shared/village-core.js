// Pip's homestead: the shared brain behind both art styles. GrandPip, Mom and Biscuit live here with their own daily
// rhythm (village-design.md), an event director paces the story moments, and the real sky (where the player lives)
// decides dawn, day, dusk and night. Nothing here draws a character: each style reads the state and draws it.
//
//   const vil = Village.create({ host, audio, scale })
//     host: { pip() → { x, y, z, dir, moving, running, busy }, pipDo(kind, o) → seconds, pipFace(x, y), heal(n),
//             sugarRush(sec), pipSay(text, mood) }
//     scale: world size (1 = the new style's ~40 px Pip; the old style uses a smaller one)
//   vil.update(dt) · vil.npcs.{grandpip, mom, biscuit} · vil.house · vil.items · vil.parts · vil.critters
//   vil.lights() · vil.prompts() · vil.press(key) · vil.bubbles() · vil.arrow() · vil.collide(p, r)
//   vil.moments / vil.trigger(id) · vil.setSky(mode) · vil.speed · vil.pipEvent(kind) · vil.canWhistle() · vil.whistle()
//   vil.indoorView("window" | "gpWindow") → who to draw through that window (Mom and GrandPip indoors keep a real x along
//   L.indoor; the windows only ever show that, so nobody is seen inside and outside at once). vil.house.momPass is retired.
//
// What a style must draw, per character (npc.act; one-shots also have npc.k = 0..1 through the act):
//   GrandPip  stand walk tiptoe | seated: sit banjo pickBanjo setBanjo doze snort overjoyed | getUp sitDown pet admire
//             pipePat pipeLight puff cough pipeAway breathe sniff reach flinch eat toss laugh yawn talk
//   Mom       stand walk sweep water scold jig laugh wave call clap give talk lightLantern yawn
//   Biscuit   stand sit trot run sniff hop scratch nap lie patted belly rollOver shake catch gnaw lick tilt bark
//   Cats (patches, soot)  stand walk trot sit loaf groom stretch nap roll rub swat pounce hop perch meow purr yawn watch knead
//             (npc.perch: up on the porch rail; npc.tail 0..1 how busy the tail is; Soot is the black cat)
//   New: GrandPip "grumbleWalk" (hunched, waving a hand, muttering), "love" (hands to his heart, hearts), "startle"
//   (jolted awake in the chair); Biscuit "love" (a happy wiggle with hearts). fx "love" = a little burst of hearts.
//   Birds (critters, kind "bird"): c.species, c.state ("fly" | "ground" | "perch"), c.pose ("peck" | "hop" | "look" |
//   "preen" | "chirp" | "sit"), c.face (−1 / 1), c.flap; perched birds have z (fence, roof, rail, a dummy, GrandPip's head)
//   GrandPip cheering Pip on at the dummy: "cheer" (wobbly shadow-punches, waving his cane, whooping), "totter" (out of
//   steam: wobbles, arms windmilling, nearly tips over), "catch" (steadies himself on the cane, a hand on his knee, phew)
//   Cats also: "carryYarn" (trotting with a ball of yarn in the mouth: npc.held "yarn") and "bat" (batting it about);
//   the yarn itself is a world object (host.spawn) that rolls when batted (o.vx, o.vy) and unspools a little (o.string 0..1)
//   Mom knitting: "knit" (in her own little rocker, L.momChair: needles clicking, a blanket growing on her lap:
//   vil.knit { progress 0..1, item }), "hold" (holding up something she made: npc.held "hat"|"scarf"|"sweater"|"pants"),
//   "proud" (hands clasped, beaming), "chase" (a few steps after a cat that stole her yarn). vil.chair2 = her rocker's rock.
//   Cats: "stalk" (low, slow, a butt-wiggle), "tag" (racing each other), "tumble" (a playful roll-around), "sheepish"
//   (missed the bird: "I meant to do that").
//   THE STAGE (one scene at a time): every showpiece (story moments, the banjo + jig, GrandPip's walk, the pipe,
//   chats, the quilt, feeding, the knitted gift, cat tag / yarn / stalking / the thief, the startled bark, bedtime and
//   morning) claims the stage and its cast (vil.stage { name, cast }; npc.sceneBy). Nobody is pulled into a second scene;
//   another showpiece waits or the character picks something else. Background routines (rocking, chores, knitting,
//   naps, wandering, grooming) carry on but step aside for a scene. Bedtime and morning take over (they always win).
//   Personality acts: GrandPip (old, content, a little aloof) "gaze" (off into the distance, a soft smile), "chuckle"
//   (to himself), "squint" (up at the sky); Mom (hard-working, lively, warm) "hang" (pinning laundry on the line),
//   "pour" (filling the animals' bowls), "tuck" (a quilt over GrandPip's lap), "wipeBrow", "dustHands" (on her apron).
//   Biscuit and the cats "eat" (at their bowls). npc.held also "basket" (laundry), "scoop" (food).
//   World state for the art: vil.laundry [{ x, kind: "sheet"|"shirt"|"apron"|"socks", col, hung 0..1 }] on the line
//   between L.line.x0 and L.line.x1 at L.line.y (posts L.line.h tall), vil.bowls [{ x, y, who, food 0..1 }],
//   vil.house.quilt (GrandPip has the quilt over his lap; it stays until he gets up), vil.basket { x, y, visible }
//   GrandPip & Mom also: sigh (a slow, content sigh: shoulders rise, chest swells, a long exhale)
//   GrandPip also: eatPie (a slice on a plate, with a fork)   Mom also: gesture "petCat"
//   npc.face  neutral smile happy laugh angry red grumpy dreamy sleep surprised proud tired
//   npc.held  banjo pipe leg bone broom can pie slices slice candle    npc.seated · npc.dir (8-way) · npc.mouth 0..2
//   npc.blink · npc.gesture ({ name: "wave"|"nod"|"tap", k })
//   SCALE PASS (Oct 2026, tools/scale-spec.md + tools/animal-acts.md): the cottage, porch and yard things are sized to the
//   people; Biscuit is a hound; Soot is a stray (always somewhere: the yard, a bush, an oak, the roof, or off past the map's edge: shared/village-soot.js; scene "stray": he hides in a bush, Patches pounces it).
//   Every NPC: n.gait (0..1, advanced by distance moved / stride), n.gaitKind (walk|trot|run|stalk|null), n.moving, n.spd,
//   n.look (the facing to DRAW: it turns toward n.dir a 45° step at a time), n.zOver (a cat's leap height), n.leaf (s).
//   New acts: Biscuit sniffWalk circle flop shake(1 s, head→tail) playBow howl dance · Patches/Soot leap(k) stretch
//   stretchBack yawn circle knead loaf curl washFace groom alert proud slowBlink roll dance · GrandPip sitGroove standGroove
//   vil.stray { bush, eyes } · vil.canBanjo() (≤ 2 songs a sitting) · vil.eatLog / vil.eatGap (600 s between eating scenes)
(function (root) {
  "use strict";
  const V = root.Village = root.Village || {};
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DIR8 = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
  const dirOf = (dx, dy) => DIR8[((Math.round(Math.atan2(dy * 1.25, dx) / (Math.PI / 4)) % 8) + 8) % 8];

  // ---------------------------------------------------------------------------------------------- the layout
  // Base numbers are for scale 1 (Pip about 40 px tall); everything scales together.
  // (map editor P16: the yard's fields come from the farm's map, shared/village-maps.js, when there is one; o.builtin:
  // these numbers as they are, the map's source when it was exported)
  function makeLayout(s, o) {
    const S = (v) => v * s, P = (x, y) => ({ x: x * s, y: y * s });
    const L = {
      s,
      // (scale pass, Oct 2026: the people set the scale (Mom ≈ 42 px tall); the cottage, the porch, the animals and the
      // yard things were made proportionate to them. See tools/scale-spec.md for every number, before and after.)
      // (the map runs north past the back tree line to a country road: y0 was −180, the old far edge, now L.backY)
      // (Oct 2026: x0 was −322, the cottage's left end almost at the edge; 30 more to the west so Pip can walk round that end
      // of the house to the back yard. yardX0 = the old edge: the shared plant set keeps its places)
      bounds: { x0: S(-352), x1: S(262), y0: S(-380), y1: S(160), sky: S(150) },
      yardX0: S(-322),
      backY: S(-180),
      // the dirt road across the top, edge to edge, clear of the roof's top (−132 − 156 = −288 on screen) and the
      // chimney's (−328), so Pip is never hidden by the cottage up there: two wheel ruts, a grassy crown; bushes on both verges (in L.bushes), a
      // signpost where the footpath meets it, a split-rail fence along the far side, a few stones
      road: { x0: S(-322), x1: S(262), y0: S(-356), y1: S(-330), ruts: [S(-349), S(-337)], sign: P(-22, -324),
        fence: { x0: S(40), x1: S(250), y: S(-371), step: S(21) },
        rocks: [[-236, -327, 4], [-196, -362, 3], [-126, -326, 3], [-6, -361, 4], [58, -327, 5], [126, -326, 3], [236, -327, 4]].map(([x, y, r]) => ({ x: S(x), y: S(y), r: S(r) })) },
      // a little footpath from the yard path, up between the apple tree and the garden, through the back row (between the
      // oak at −84 and the bush at −20) and across the back meadow to the road
      footpath: [[-60, -20], [-44, -56], [-38, -100], [-48, -140], [-54, -182], [-50, -240], [-46, -290], [-44, -334]].map(([x, y]) => P(x, y)),
      // the back yard (Oct 2026: the owner, "Pip should be able to walk behind the farmhouse"): a worn trail off the footpath
      // along behind the cottage and down round its left end to the yard, and a few everyday things against the back wall
      // (registry yard pieces, both styles): the woodpile, the chopping block with the axe in it, the rain barrel under the
      // eaves. w × d = the footprint (y its front edge). Hidden behind the house, seen through the peek window
      backPath: [[-54, -194], [-112, -203], [-200, -214], [-290, -210], [-328, -192], [-337, -150], [-336, -96], [-331, -44]].map(([x, y]) => P(x, y)),
      backYard: [{ n: "yard_woodpile", st: "half", x: S(-200), y: S(-186), w: S(34), d: S(9) }, { n: "yard_chopBlock", st: "axe", x: S(-238), y: S(-192), w: S(16), d: S(10) },
        { n: "hh_rain_barrel", st: "full", x: S(-123), y: S(-184), w: S(16), d: S(12) }],
      // a wide two-storey cottage: the door ≈ 1.3× Mom, the ground floor 70 tall, the jettied upper floor 34, the roof 40 (+12 ridge)
      house: { x0: S(-306), x1: S(-110), front: S(-132), back: S(-180), wall1: S(70), wall2: S(34), roof: S(40) },
      porch: { x0: S(-302), x1: S(-114), y0: S(-132), y1: S(-102), z: S(5) },
      steps: { x0: S(-208), x1: S(-184), x: S(-196), y0: S(-102), y1: S(-90), z: [S(3.4), S(1.7)] },
      door: { x: S(-226), w: S(24), y: S(-131), z0: S(5), z1: S(60) },
      window: { x: S(-162), w: S(42), z0: S(19), z1: S(53) },              // the big window: the living room behind it (the kitchen through its back doorway)
      gpWindow: { x: S(-286), w: S(24), z0: S(22), z1: S(52) },            // GrandPip's little bedroom, left of the door
      upWindow: { x: S(-252), w: S(30), z0: S(78), z1: S(98) },            // Mom's room upstairs
      loftWindow: { x: S(-162), w: S(30), z0: S(78), z1: S(98) },          // Pip's loft upstairs (his own bed)
      lantern: { x: S(-206), y: S(-131), z: S(58) },
      // the stone chimney: a stack up through the middle of the roof, just in front of the ridge, right over the living
      // room's hearth (on the wall between the living room and the kitchen: the hearth painted on the left of the big
      // window's room, 3D px 1..18 from its left edge = world −182..−165). The one source for its smoke, the birds on its
      // cap, Soot's warm napping spot. (tools/house-interior.md "Outside ↔ inside")
      // (the redesign, Oct 2026: the hearth is a corner fireplace in the living room's back-left corner, on the house's
      // outer left wall: the chimney stands right over it, at the left end of the roof — interior x ≈ 24)
      chimney: { x: S(-296), y: S(-152), z: S(176) },
      // the kitchen cookstove's stovepipe: a thin iron pipe with a little cap, poking up behind the ridge from the back slope
      // over the kitchen (back right); it smokes while Mom cooks (vil.house.stove)
      stovepipe: { x: S(-123), y: S(-168), z: S(150) },   // (over the kitchen's cookstove, back right: interior x ≈ 299)
      // the landing's little window upstairs, between Mom's and Pip's (painted glass: too small to see anyone through)
      landingWindow: { x: S(-208), w: S(10), z0: S(80), z1: S(92) },
      chair: P(-260, -119),
      banjoSpot: P(-243, -124),
      sill: P(-162, -126),
      porchEdge: P(-162, -106),          // where Mom stands to hand Pip his food
      offer: P(-142, -88),               // where Pip stands to take it (a step off to her side, not right under her: review Oct 2026)
      stepTop: P(-196, -105), stepBot: P(-196, -86),
      garden: { x0: S(-100), x1: S(-64), y0: S(-100), y1: S(-89) },
      gardenFront: P(-82, -80),
      canSpot: P(-52, -95),
      broomSpot: P(-190, -127),
      // Biscuit's dog house (was his blanket): a front-gabled wooden kennel in the nook between the cottage's right end and
      // the garden bed, its arched door facing the yard. x = its middle; front/back = its footprint's near and far edges
      // (w × d, sized so the hound lies in it with his head out of the door); wall = the eaves' height, ridge = the roof's
      // top (z); the door is w × h from the ground, its top a half-circle. More (lieAt, inAt, doorPt, peak, bowl) below
      dogHouse: { x: S(-84), y: S(-130), front: S(-115), back: S(-145), w: S(40), d: S(30), wall: S(22), ridge: S(32), eave: S(3), door: { w: S(18), h: S(20) } },
      gnawSpot: P(-150, -82),
      fence: { x: S(-314), y0: S(-92), y1: S(-36), x1: S(-256), yB: S(-36) },
      // Pip's own things: a stool by the yard and a hay bed beside the house
      pipChair: P(-40, -112), pipBed: P(-60, -150),
      appleTree: P(-10, -96), pearTree: P(46, -118),
      momChair: P(-128, -119),
      line: { x0: S(-302), x1: S(-236), y: S(-62), h: S(44) },
      bowls: [P(-224, -93), P(-240, -90)],                               // Biscuit's and Patches' (Soot is a stray: no bowl)
      basketSpot: P(-246, -54),
      // trees ring the yard: a row along the back, a few down the sides, two in the far front corners (the middle stays open)
      trees: [[-318, -172], [-84, -168], [40, -164], [150, -160], [244, -150], [256, 30], [-312, 66], [-316, 4], [-300, 156], [246, 156]].map(([x, y]) => P(x, y)),
      // (the first nine ring the yard; the next fifteen line the road: its near verge, a gap for the footpath, then the far
      // verge; the last one is the shrub at the porch's front-right corner, just right of the house, where Pip starts out:
      // the stray's favourite, in plain view)
      bushes: [[-96, -152], [-20, -160], [96, -160], [200, -100], [-262, 128], [196, 132], [-40, 150], [70, 150], [10, 154],
        [-268, -319], [-206, -320], [-150, -319], [-102, -320], [14, -319], [84, -320], [152, -319], [224, -320],
        [-300, -365], [-232, -366], [-160, -365], [-88, -366], [-20, -365], [60, -363], [180, -363],
        [-122, -86]].map(([x, y]) => P(x, y)),
      dummies: [P(150, 70), P(188, 96)],
      club: P(-30, -40),
      pipStart: P(-100, -70),
      yard: { x0: S(-290), x1: S(-30), y0: S(-86), y1: S(-20) },
    };
    if (!o?.builtin) V.Maps?.apply?.(L, s);
    L.chairSeat = { x: L.chair.x, y: L.chair.y + S(1) };
    L.chairFront = { x: L.chair.x + S(2), y: L.chair.y + S(6) };
    L.doorPt = { x: L.door.x, y: L.porch.y0 + S(3) };
    L.lanternPt = { x: L.lantern.x - S(2), y: L.porch.y0 + S(5) };
    // the dog house's spots: lieAt = lying in the doorway (head and front paws out, the rest of him inside), inAt = right
    // inside (seen only through the door), doorPt = just outside it (where he sniffs before going in), peak = the top of the
    // roof's front gable (a perch: z = L.dogHouse.ridge), bowl = his water bowl beside it. L.blanket (his old bed's name) = lieAt
    {
      const D = L.dogHouse;
      D.lieAt = { x: D.x, y: D.front + S(2) }; D.inAt = { x: D.x, y: D.front - S(9) }; D.doorPt = { x: D.x, y: D.front + S(10) };
      D.peak = { x: D.x, y: D.front, z: D.ridge }; D.bowl = { x: D.x + D.w / 2 + S(7), y: D.front + S(5) };
      L.blanket = D.lieAt;
    }
    // GrandPip's straw-hat peg on the porch wall, between his rocker's back and the door (z: the peg's height), and where he
    // stands to reach it (just in front of the banjo's spot)
    L.hatPeg = { x: S(-244), y: L.house.front, z: S(45) };
    L.hatSpot = { x: L.hatPeg.x, y: L.porch.y0 + S(11) };
    // INSIDE the cottage: a real floor with depth. An indoor person keeps a real x (along the house) and y (into it): y =
    // L.indoor.front is right inside the front wall at the windows (depth d 0), y = front − deep the back wall with the
    // hearth (d 1); L.indoor.yAt(d) / dOf(y). Each ground-floor window shows whoever's x is inside its opening, nearer =
    // bigger and lower (vil.indoorView). The spots are where the room painters put the furniture (3D px from the kitchen
    // window's left edge, = world px at scale 1, at its depth): the hearth (fire and pot) at ~10 on the back wall, GrandPip's
    // armchair at ~24; the kitchen through the wide doorway in the back wall (3D px 29..41): its table at ~31 and Mom's
    // counter at ~36 (d 0.95, the wash basin at its end), seen over Mom's sewing corner (her rocker at ~34, d 0.45, the
    // sewing table with the yarn basket); the hall just inside the door; the pantry off to the right of the window (the
    // kitchen's far end, out of sight); the stairs in the back hall behind the front hall (out of sight); GrandPip's bed in
    // his room. (tools/house-interior.md "Outside ↔ inside")
    {
      // (layout pass, Oct 2026: the ground floor is the hall in the middle, the living room (front-left, behind GrandPip's
      // little window: the hearth, his armchair, Mom's sewing corner by the glass) and his small room behind it (back-left),
      // the dining room (front-right, behind the big window) and the kitchen behind it (back-right). Each spot is the
      // world x of its real furniture inside (shared/village-house.js): ix = the interior x, 0 … 320 across the house)
      // (the redesign, Oct 2026: the interior is 416 wide and maps piecewise — the house's left end … the front door ↔
      // interior 0 … 204, the door … the right end ↔ 204 … 416 — so the front door outside is the front door inside;
      // shared/village-house.js toIx / toWx is the same mapping)
      const wl = L.window.x - L.window.w / 2, front = L.house.front - S(5), deep = S(24), DIX = 204, IW = 416, hd = L.door.x;
      const ix = (v) => (v <= DIX ? L.house.x0 + v / DIX * (hd - L.house.x0) : hd + (v - DIX) / (IW - DIX) * (L.house.x1 - hd));
      L.indoor = { front, deep, yAt: (d) => front - clamp(d, 0, 1) * deep, dOf: (y) => clamp((front - y) / deep, 0, 1), y: front - deep * 0.5, wl, ix,
        door: L.door.x, hall: ix(196), hearth: ix(46), mantel: ix(35), poke: ix(57), armchair: ix(84), window: L.window.x,
        table: ix(324), counter: ix(357), rocker: ix(62), pantry: ix(251), stairs: ix(161), gpBed: ix(32), gpRoom: ix(126) };
      // how deep each spot is (moveIn walks to it unless told otherwise)
      const I = L.indoor;
      I.depth = new Map([[I.door, 0.05], [I.hall, 0.3], [I.hearth, 0.85], [I.mantel, 0.9], [I.poke, 0.88], [I.armchair, 0.9], [I.window, 0],
        [I.table, 0.55], [I.counter, 0.95], [I.rocker, 0.15], [I.pantry, 0.5], [I.stairs, 0.9], [I.gpBed, 1]]);
    }
    return L;
  }
  // the country road and the footpath up to it, painted into a renderer's ground canvas (both styles call this, so the
  // two match pixel for pixel in world terms). L is that renderer's layout (scale k = L.s; canvas px = layout − bounds
  // origin). The look is fixed (a hash, no Math.random): dirt with a darker worn edge, two wheel ruts, a grassy crown,
  // pebbles, grass blades poking over the verges
  function paintRoad(g, L) {
    const k = L.s, B = L.bounds, Rd = L.road, FP = L.footpath, u = Math.max(1, 0.75 / k), sin = Math.sin, fl = Math.floor;
    V.Maps?.paintTerrain?.(g, L);   // (P16: the map's painted ground first: dirt, soil, gravel… under the paths)
    const h = (a, b) => { const v = sin(a * 127.1 + b * 311.7) * 43758.5453; return v - fl(v); };
    const W = Math.ceil(B.x1 - B.x0) + 2, put = (X, Y, c) => { g.fillStyle = c; g.fillRect(X, Y, 1, 1); };
    // the footpath (world units: about 7 wide, ragged at the sides)
    const xs = FP.map((p) => p.x), ys = FP.map((p) => p.y);
    for (let Y = fl(Math.min(...ys) - B.y0 - 6 * k); Y <= Math.max(...ys) - B.y0 + 6 * k; Y++) for (let X = fl(Math.min(...xs) - B.x0 - 7 * k); X <= Math.max(...xs) - B.x0 + 7 * k; X++) {
      const wx = (X + B.x0 + 0.5) / k, wy = (Y + B.y0 + 0.5) / k; let d = 1e9;
      for (let i = 0; i < FP.length - 1; i++) { const ax = FP[i].x / k, ay = FP[i].y / k, bx = FP[i + 1].x / k - ax, by = FP[i + 1].y / k - ay, t = Math.max(0, Math.min(1, ((wx - ax) * bx + (wy - ay) * by) / (bx * bx + by * by))); d = Math.min(d, Math.hypot(wx - ax - bx * t, wy - ay - by * t)); }
      const n = h(fl(wx), fl(wy)), w = 3.6 + 0.5 * sin(wy * 0.31);
      if (d > w || (d > w - 1.2 * u && n < 0.4)) continue;
      put(X, Y, d > w - 1.4 * u ? "#b49a6a" : n < 0.18 ? "#c8ae7c" : "#d4bc8a");   // (the yard path's colours)
    }
    // the back yard's trail (L.backPath): narrower and fainter than the footpath, grass growing through it, a worn line
    // trodden round behind the cottage and down its left end (Oct 2026)
    const BP = L.backPath ?? [];
    if (BP.length > 1) {
      const bx = BP.map((p) => p.x), by = BP.map((p) => p.y);
      for (let Y = fl(Math.min(...by) - B.y0 - 5 * k); Y <= Math.max(...by) - B.y0 + 5 * k; Y++) for (let X = fl(Math.min(...bx) - B.x0 - 5 * k); X <= Math.max(...bx) - B.x0 + 5 * k; X++) {
        const wx = (X + B.x0 + 0.5) / k, wy = (Y + B.y0 + 0.5) / k; let d = 1e9;
        for (let i = 0; i < BP.length - 1; i++) { const ax = BP[i].x / k, ay = BP[i].y / k, ex = BP[i + 1].x / k - ax, ey = BP[i + 1].y / k - ay, t = Math.max(0, Math.min(1, ((wx - ax) * ex + (wy - ay) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(wx - ax - ex * t, wy - ay - ey * t)); }
        const n = h(fl(wx) + 7, fl(wy) - 3), w = 2.4 + 0.5 * sin(wx * 0.23 + wy * 0.17);
        if (d > w || n < (d > w - 1.2 * u ? 0.55 : 0.22)) continue;
        put(X, Y, d > w - 1.2 * u ? "#a8a06a" : n < 0.4 ? "#bfa878" : "#c8b282");
      }
    }
    // the road
    const top = (x) => Rd.y0 / k + 1.2 * sin(x * 0.045) + 0.8 * sin(x * 0.13 + 1), bot = (x) => Rd.y1 / k + 1.2 * sin(x * 0.05 + 2) + 0.8 * sin(x * 0.11), mid = (Rd.y0 + Rd.y1) / 2 / k;
    for (let Y = fl(Rd.y0 - B.y0 - 4 * k); Y <= Rd.y1 - B.y0 + 4 * k; Y++) for (let X = 0; X < W; X++) {
      const wx = (X + B.x0 + 0.5) / k, wy = (Y + B.y0 + 0.5) / k, t0 = top(wx), t1 = bot(wx);
      if (wy < t0 || wy > t1) continue;
      const n = h(fl(wx), fl(wy)), e = Math.min(wy - t0, t1 - wy);
      let c = n < 0.2 ? "#c8ae7c" : n > 0.94 ? "#dcc698" : "#d4bc8a";
      if (e < 1.2 * u) c = n < 0.35 ? "#94754f" : "#a8865e"; else if (e < 2.6 * u) c = n < 0.5 ? "#b49a6a" : "#bea47a";   // the darker worn edge
      for (const ry of Rd.ruts) { const d = Math.abs(wy - ry / k - 0.6 * sin(wx * 0.07)); if (d < 0.8 * u) c = n < 0.3 ? "#94754f" : "#a8865e"; else if (d < 1.9 * u) c = n < 0.5 ? "#b49a6a" : "#bfa272"; }   // wheel ruts
      const dm = Math.abs(wy - mid - 0.5 * sin(wx * 0.09));
      if (dm < 2 * u && h(fl(wx / 3), fl(wy / 2)) < 0.5 + 0.25 * sin(wx * 0.05)) c = n < 0.5 ? "#6aa84a" : "#7cb052";      // grass down the crown
      if (e > 2.6 * u && dm > 2 * u && n > 0.975) c = n > 0.99 ? "#d0ccd6" : "#9aa0ad";                                     // pebbles
      if (e < 1.8 * u && h(fl(wx), 3) < 0.22) c = h(fl(wx), 4) < 0.5 ? "#5c9a44" : "#6aa84a";                              // grass blades over the verge
      put(X, Y, c);
    }
    V.Terrain?.paintOver?.(g, L);   // (C65: the map's water, footbridges, banks and cliffs, over the paths)
  }

  // ---- the stray's scrap with Patches, drawn the same in both styles: render2d and render3d call these with X, Y = the
  // ground point on screen and k = screen px per world px (3D 1, 2D its zoom). Pure functions of the state's clock,
  // stepped 12 times a second, so a style switch mid-scrap shows the very same frame.
  const CATC = { pw: "#f8f2e6", ps: "#d8cfc0", po: "#e8964a", pk: "#3a3038", pad: "#f08aa0", sb: "#2e2a3a", sl: "#4a4458", sd: "#1f1c28", se: "#d8f070", ink: "#1d1630" };
  const hsh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  function brush(g) {
    const S = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); };
    const ell = (x, y, rx, ry, c) => { const n = Math.ceil(ry); for (let j = -n; j <= n; j++) { const w = rx * Math.sqrt(Math.max(0, 1 - (j / (ry + 0.35)) ** 2)); if (w > 0.25) S(x - w, y + j, w * 2, 1, c); } };
    const line = (x0, y0, x1, y1, w, c) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0))); for (let i = 0; i <= n; i++) { const u = i / n; S(x0 + (x1 - x0) * u - w / 2, y0 + (y1 - y0) * u - w / 2, w, w, c); } };
    return { S, ell, line };
  }
  // a cat's head (Patches calico or Soot black), facing d (−1 left, 1 right), r = its radius in screen px
  function catHead(B, x, y, r, who, d, mood) {
    const p = who === "patches", fur = p ? CATC.pw : CATC.sb, ink = CATC.ink;
    for (const e of [-1, 1]) { B.line(x + e * r * 0.75, y - r * 0.4, x + e * r * 0.85, y - r * 1.45, Math.max(1, r * 0.7), ink); B.line(x + e * r * 0.72, y - r * 0.45, x + e * r * 0.8, y - r * 1.25, Math.max(1, r * 0.4), p && e < 0 ? CATC.po : fur); }
    B.ell(x, y, r + 1, r * 0.9 + 1, ink); B.ell(x, y, r, r * 0.9, fur);
    if (p) { B.ell(x - r * 0.45, y - r * 0.35, r * 0.45, r * 0.35, CATC.po); B.S(x + r * 0.3, y - r * 0.8, r * 0.5, r * 0.4, CATC.pk); }
    const ey = y - r * 0.05, ew = Math.max(2, Math.round(r * 0.5)), eh = Math.max(1, Math.round(mood ? r * 0.25 : r * 0.42));
    for (const e of [-1, 1]) { const ex = Math.round(x + e * r * 0.45 + d * r * 0.15 - ew / 2), ey0 = Math.round(ey - eh / 2); B.S(ex, ey0, ew, eh, p ? "#3c8a3a" : CATC.se); B.S(d > 0 ? ex + ew - 1 : ex, ey0, 1, eh, ink); }
    if (mood === "mad") for (const e of [-1, 1]) B.line(x + e * r * 0.15, y - r * 0.38, x + e * r * 0.7, y - r * 0.55, 1, ink);   // cross brows
    B.S(x + d * r * 0.18 - 0.5, y + r * 0.35, Math.max(1, r * 0.22), Math.max(1, r * 0.18), p ? CATC.pad : CATC.sl);
  }
  // the ball of cat and dust and fury (vil.brawl): a rolling, hopping cloud of dust with paws, tails and the odd furious
  // face poking out of it, both cats' colours, motion marks and little stars
  function drawCatBrawl(g, X, Y, br, k) {
    const B = brush(g), t = br.t ?? 0, f = Math.floor(t * 12), T = f / 12, f2 = Math.floor(f / 2), sd = br.seed ?? 0;
    const grow = Math.min(1, t / 0.2), fade = Math.max(0, Math.min(1, ((br.dur ?? 3) - t) / 0.25));
    const R0 = 11.5 * k * (0.45 + 0.55 * grow) * (0.7 + 0.3 * fade), hop = Math.abs(Math.sin(T * 8.5 + sd)) * 3.2 * k;
    const cx = X + Math.round(Math.sin(T * 6.3 + sd) * 1.5 * k), cy = Y - R0 * 0.85 - 2 * k - hop;
    g.save();
    B.ell(X, Y, R0 * 1.15, Math.max(1.5, R0 * 0.3), "rgba(20,20,30,.28)");                                     // its shadow
    // paws and tails poking out every which way (behind the cloud: only their ends show)
    for (let i = 0; i < 6; i++) {
      const kind = Math.floor(hsh(f2 + sd, i) * 4), who = (i + f2) % 2 ? "patches" : "soot", p = who === "patches";
      const a = (i / 6) * Math.PI * 2 + hsh(f2, i + 7) * 0.9 + f2 * 0.37, ca = Math.cos(a), sa = Math.sin(a) * 0.8;
      const r1 = R0 * 0.5, r2 = R0 * (1.4 + 0.25 * hsh(i, f2 + 3));
      const x1 = cx + ca * r1, y1 = cy + sa * r1, x2 = cx + ca * r2, y2 = cy + sa * r2, w = Math.max(1, 2.2 * k);
      if (kind < 2) {   // a leg and paw, claws out
        B.line(x1, y1, x2, y2, w + 2, CATC.ink); B.line(x1, y1, x2, y2, w, p ? CATC.pw : CATC.sb);
        B.ell(x2, y2, w * 0.9 + 1, w * 0.8 + 1, CATC.ink); B.ell(x2, y2, w * 0.9, w * 0.8, p ? CATC.pw : CATC.sl); B.S(x2 - 0.5, y2, 1, 1, p ? CATC.pad : CATC.sd);
        if (p && i % 2) B.S(x1 + (x2 - x1) * 0.5, y1 + (y2 - y1) * 0.5, w, w, CATC.po);
      } else {          // a tail, lashing
        const n = 6, wv = Math.sin(T * 20 + i) * 2.4 * k;
        let lx = x1, ly = y1;
        for (let j = 1; j <= n; j++) { const u = j / n, bx = x1 + (x2 + ca * 3 * k - x1) * u - sa * wv * Math.sin(u * Math.PI), by = y1 + (y2 + sa * 3 * k - y1) * u + ca * wv * Math.sin(u * Math.PI);
          B.line(lx, ly, bx, by, w + 2, CATC.ink); lx = bx; ly = by; }
        lx = x1; ly = y1;
        for (let j = 1; j <= n; j++) { const u = j / n, bx = x1 + (x2 + ca * 3 * k - x1) * u - sa * wv * Math.sin(u * Math.PI), by = y1 + (y2 + sa * 3 * k - y1) * u + ca * wv * Math.sin(u * Math.PI);
          B.line(lx, ly, bx, by, w, p ? (j > 4 ? CATC.po : j === 3 ? CATC.pk : CATC.pw) : (j > 4 ? CATC.sl : CATC.sb)); lx = bx; ly = by; }
      }
    }
    // the cloud: puffs round a middle one, turning each frame; outline, shade, body, a light rim
    const puffs = [[cx, cy, R0 * 0.72]];
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + f * 0.6 + sd, rr = R0 * (0.5 + 0.18 * hsh(f, i)); puffs.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.72, R0 * (0.4 + 0.16 * hsh(i, f + 3))]); }
    for (const [x, y, r] of puffs) B.ell(x, y, r + 1, r * 0.92 + 1, CATC.ink);
    for (const [x, y, r] of puffs) B.ell(x + r * 0.15, y + r * 0.18, r, r * 0.92, "#a89a80");
    for (const [x, y, r] of puffs) B.ell(x - r * 0.08, y - r * 0.08, r * 0.86, r * 0.8, "#d6cbb2");
    for (const [x, y, r] of puffs) B.ell(x - r * 0.3, y - r * 0.32, r * 0.36, r * 0.28, "#f2ead6");
    // the dust swirling round (darker arcs turning with the frames)
    for (let i = 0; i < 2; i++) { const a0 = f * 0.8 + i * Math.PI, rr = R0 * (0.42 + 0.2 * i); for (let j = 0; j < 7; j++) { const b = a0 + j * 0.22; B.S(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.7, Math.max(1, k * 1.2), 1, "#8c7e66"); } }
    // glimpses of the two cats inside the dust (fur flashing past), and a furious face or two at the rim
    for (let i = 0; i < 3; i++) { const a = hsh(f, i + 11) * Math.PI * 2, rr = R0 * 0.35 * hsh(i + 5, f), p = (i + f) % 2 === 0;
      B.ell(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.7, R0 * 0.26, R0 * 0.19, p ? (i === 1 ? CATC.po : CATC.pw) : CATC.sb); }
    for (let i = 0; i < 2; i++) { if (hsh(f2 + 31, i) < 0.2) continue; const who = (f2 + i) % 2 ? "patches" : "soot", a = -Math.PI / 2 + (i ? 1 : -1) * (0.7 + 0.5 * hsh(f2, i + 2));
      catHead(B, cx + Math.cos(a) * R0 * 0.8, cy + Math.sin(a) * R0 * 0.62, Math.max(2, 3.6 * k), who, Math.cos(a) > 0 ? -1 : 1, "mad"); }
    // motion marks round it, and little stars where the blows land
    g.fillStyle = "#ffffff";
    for (let i = 0; i < 3; i++) { const a = f * 0.9 + i * 2.1 + sd, rr = R0 * 1.25; for (let j = 0; j < 4; j++) { const b = a + j * 0.13; B.S(cx + Math.cos(b) * rr, cy + Math.sin(b) * rr * 0.72, 1, 1, "#ffffff"); } }
    for (let i = 0; i < 2; i++) { if (hsh(f, i + 40) < 0.45) continue; const sx = cx + (hsh(f, i + 41) - 0.5) * R0 * 2.4, sy = cy - R0 * (0.6 + 0.6 * hsh(f, i + 42)), L = Math.max(1, Math.round(2 * k));
      B.S(sx - L, sy, L * 2 + 1, 1, "#fff1a8"); B.S(sx, sy - L, 1, L * 2 + 1, "#fff1a8"); B.S(sx, sy, 1, 1, "#ffffff"); }
    g.restore();
  }
  // his head popping out of the top of the leaves (vil.stray.peek 0..1), eyes on Patches (st.side), a few leaves
  // still over his chin. X, Y = the bush's ground point on screen (with its sway and bop)
  function drawStrayPeek(g, X, Y, st, k) {
    const B = brush(g), up = Math.max(0, Math.min(1, st.peek ?? 0)), d = st.side ?? 1;
    if (up <= 0.02) return;
    const r = Math.max(2.4, 4 * k), x = X + d * 6 * k, y = Y - (11 + 8 * up) * k;
    g.save();
    catHead(B, x, y, r, "soot", d, null);
    // leaves over the bottom of his head (he's still in the bush)
    const ly = Math.max(y + r * 0.8, Y - 13 * k);
    for (let i = -3; i <= 3; i++) { const lx = x + i * r * 0.55; B.ell(lx, ly + Math.abs(i) * 0.4 * k, r * 0.55, r * 0.45, i % 2 ? "#5aa84e" : "#8ccf72"); }
    g.restore();
  }
  // dazed: little stars circling over her head (X, Y = the top of her head on screen)
  function drawDaze(g, X, Y, t, k) {
    const B = brush(g), T = Math.floor(t * 12) / 12;
    for (let i = 0; i < 3; i++) {
      const a = T * 4.2 + i * Math.PI * 2 / 3, front = Math.sin(a) > 0, x = X + Math.cos(a) * 7.5 * k, y = Y - 3 * k + Math.sin(a) * 2.4 * k, L = Math.max(1, Math.round((front ? 2 : 1.4) * k));
      g.globalAlpha = front ? 1 : 0.6;
      B.S(x - L, y - 1, L * 2 + 1, 1, "#ffe060"); B.S(x, y - 1 - L, 1, L * 2 + 1, "#ffe060"); B.S(x, y - 1, 1, 1, "#ffffff");
    }
    g.globalAlpha = 1;
  }

  // ---------------------------------------------------------------------------------------------- the village
  function create({ host, audio, scale = 1, location = null } = {}) {
    const L = makeLayout(scale), s = scale;
    const clock = V.Sky.createClock(location ?? {});
    const weather = V.Weather ? V.Weather.create({ location }) : null;
    const wet = () => (weather ? weather.st.rain + weather.st.snow > 0.35 : false);
    const vil = {
      L, s, t: 0, rt: 0, speed: 1, parts: [], critters: [], items: [], flags: {}, log: [], clock, weather,
      house: { door: 0, doorT: 0, shutters: 1, pie: null, lantern: 0, hearth: 0.35, candle: 0, candleAt: null, flowers: 0,
        inside: { grandpip: null, mom: null, biscuit: null }, momPass: null, momWindow: null, night: false, smoke: 1 },
      chair: { rock: 0, amp: 0, ph: 0, lastSide: 0 },
      thrown: null,
    };
    const say = (who, text, mood = "neutral", dur) => {
      const n = vil.npcs[who]; if (!n) return;
      n.bubble = { text, life: dur ?? clamp(1.4 + text.length * 0.06, 1.6, 4) };
      const syl = who === "biscuit" ? [] : audio?.voice(who, text, mood, { x: n.x, y: n.y, src: n }) ?? [];
      n.talk = { syl, t: 0 };
    };
    // (a plain { x, y, k, rate } can also set the loudness and pitch; a character passed in only gives its place)
    const sfx = (name, at) => (birdNoise(name, at), audio?.sfx(name, at ? { x: at.x, y: at.y, ...(at.id != null ? { src: at.id } : {}), ...(at.id == null && at.k != null ? { k: at.k } : {}), ...(at.id == null && at.rate != null ? { rate: at.rate } : {}) } : {}));
    // an animal's voice is always SEEN as well as heard: the sound plays together with a short overlay on the animal
    // (n.voc { kind, t, dur }), which both renderers draw on top of whatever it's doing: "bark" (mouth snaps open, a head
    // jerk), "meow" (mouth open, chin up), "purr" (eyes shut, a gentle body thrum: only when content), "pant" (tongue
    // out, chest heaving: only after running), "whine", "howl"
    const VOC = { arf: ["bark", 0.35], yip: ["bark", 0.25], meow: ["meow", 0.6], purr: ["purr", 2.4], pant: ["pant", 1.8], whine: ["whine", 0.9], howl: ["howl", 2.4] };
    function voice(n, name, o = {}) { const v = VOC[name]; if (v && n) n.voc = { kind: v[0], t: 0, dur: o.dur ?? v[1] }; sfx(name, n); }
    vil.voice = voice;
    const fx = (type, o) => vil.parts.push({ type, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s: Math.random() * 6, ...o });
    const love = (n, z) => { for (let i = 0; i < 5; i++) fx("heart", { x: n.x + rnd(-8, 8) * s, y: n.y, z: (z ?? n.head) * 1 + rnd(0, 6) * s, vx: rnd(-8, 8) * s, vz: rnd(10, 18) * s, life: rnd(1.1, 1.6), s: i === 0 ? 2 : 1 }); sfx("heart", n); };
    const log = (m) => { vil.log.push({ t: vil.t, m }); if (vil.log.length > 40) vil.log.shift(); };

    // ---- characters
    function npc(id, o) {
      return { id, x: 0, y: 0, z: 0, dir: "S", act: "stand", actT: 0, actDur: 0, k: 0, ph: 0, face: "neutral", held: null, seated: false,
        visible: true, inside: false, bubble: null, talk: null, mouth: 0, blink: false, blinkT: rnd(1, 4), gesture: null, job: null, wait: null,
        jobName: "", safe: false, speed: 20 * s, life: null, ...o };
    }
    const gp = npc("grandpip", { x: L.chairSeat.x, y: L.chairSeat.y, seated: true, act: "sit", speed: 10 * s, head: 40 * s });
    // his straw hat: gp.hat is "straw" (on his head), "hand" (in his left hand, going on or off) or null; vil.strawHat.at
    // says where it is otherwise: "peg" (on its peg by the door), "chair" (hung on his rocker's back post) or "gp" (with him)
    gp.hat = null; vil.strawHat = { at: "peg" };
    const mom = npc("mom", { x: L.indoor.counter, y: L.indoor.y, dir: "E", visible: false, inside: true, speed: 26 * s, head: 44 * s });
    // (he starts the day napping in his dog house, head on his paws in the doorway: dog.den, see "Biscuit's dog house")
    const dog = npc("biscuit", { x: L.dogHouse.lieAt.x, y: L.dogHouse.lieAt.y, act: "denNap", face: "sleep", den: "door", speed: 30 * s, head: 26 * s, wag: 0, boneLeft: 0, patCD: 0, pats: [] });
    const patches = npc("patches", { x: L.blanket.x - 14 * s, y: L.blanket.y + 6 * s, act: "loaf", speed: 22 * s, head: 16 * s, tail: 0.3, patCD: 0, perch: false, shy: false });
    // Soot: a stray black cat (not family). He lives his own life (shared/village-soot.js): in and out of the yard, the bushes, the
    // oaks, the roof; off the map only past its edges. Now and then he sneaks into a bush near Pip and Patches finds him
    const soot = npc("soot", { x: L.bounds.x1 + 40 * s, y: 40 * s, act: "stand", visible: false, speed: 24 * s, head: 16 * s, tail: 0.2, patCD: 0, perch: false, shy: true, stray: true });
    vil.npcs = { grandpip: gp, mom, biscuit: dog, patches, soot };
    const NPCS = [gp, mom, dog, patches, soot];
    const CATS = [patches, soot];

    // items set down in the world (the banjo against the chair, the broom, the can, a bone)
    const item = (kind, x, y, o = {}) => { const it = { kind, x, y, z: 0, visible: true, ...o }; vil.items.push(it); return it; };
    const banjo = item("banjo", L.banjoSpot.x, L.banjoSpot.y, { z: L.porch.z });
    vil.laundry = []; vil.bowls = L.bowls.map((b, i) => ({ ...b, who: ["biscuit", "patches"][i], food: 0.2 }));
    vil.basket = { x: L.basketSpot.x, y: L.basketSpot.y, visible: false };
    vil.house.quilt = false;
    vil.chair2 = { rock: 0, amp: 0, ph: 0 };
    const KNIT_KEY = "pip-village-knit";
    const kn = (() => { try { return JSON.parse(localStorage.getItem(KNIT_KEY) ?? "null") ?? { sessions: 0, made: [] }; } catch { return { sessions: 0, made: [] }; } })();
    const saveKnit = () => { try { localStorage.setItem(KNIT_KEY, JSON.stringify(kn)); } catch { /* private */ } };
    vil.knit = { progress: 0, item: null, sessions: kn.sessions, made: kn.made };
    const GARMENTS = ["hat", "scarf", "sweater", "pants"];
    vil.tailorId = "mom";          // who does the knitting (Mom for now; later perhaps a Grandma)
    // a knitting request from Pip (tailoring.js): she knits exactly that, next time she sits down
    vil.requestKnit = (kind, line) => { kn.request = kind; saveKnit(); say("mom", line ?? pick(["Ooh, I can do that! Give me a little while.", "For you? Of course, sweetie!", "I'll start on it right away!"]), "happy", line ? 3.6 : 2.4); if (mom.safe && !mom.pending && !vil.flags.scene) mom.pending = momKnit; };
    // Mom's commissions and surprise knits (tailoring.js owns them and their timing: host.knitJob() → { makes, variant,
    // progress, left } | null). knitSoon: she says so and comes to her rocker to work on it. presentKnit: something she
    // finished is waiting in her basket and Pip is near: she comes out and holds it up (opts.line, opts.thing: not
    // wearable, so no try-on; opts.onTaken / opts.onKept: what happens to it). Returns false if she can't just now.
    vil.knitSoon = (line) => { say("mom", line ?? pick(["Ooh, I can do that! Give me a little while.", "For you? Of course, sweetie!", "I'll start on it right away!"]), "happy", line ? 3.6 : 2.4); if (mom.safe && !mom.pending && !vil.flags.scene) mom.pending = momKnit; };
    vil.presentKnit = (kind, variant, opts = {}) => {
      if (vil.house.night || vil.flags.bed || vil.flags.scene || mom.pending || mom.sceneBy || stageS.prio >= 2 && stageS.name) return false;   // (knitGift waits a while for the stage)
      if (mom.inside && !mom.safe) return false;   // (outdoors she finishes what she's doing first: pending waits for it)
      mom.pending = function* () { yield* comeOut(mom); yield* knitGift(kind, variant, opts); };
      return true;
    };
    vil.say = (who, text, mood) => say(who, text, mood);
    const can = item("can", L.canSpot.x, L.canSpot.y);
    const broom = item("broom", L.broomSpot.x, L.broomSpot.y, { z: L.porch.z });

    // ---- the ground: the porch is raised, the two steps between
    function zAt(x, y) {
      const P = L.porch, St = L.steps;
      if (x >= P.x0 && x <= P.x1 && y >= P.y0 - 20 * s && y <= P.y1) return P.z;
      if (x >= St.x0 && x <= St.x1 && y > St.y0 && y <= St.y1) return y < (St.y0 + St.y1) / 2 ? St.z[0] : St.z[1];
      return 0;
    }
    const onPorch = (p) => p.y <= L.porch.y1 + 0.5 && p.x >= L.porch.x0 && p.x <= L.porch.x1;

    // ---- jobs: each character runs a generator. yield n = wait n seconds; yield fn = wait until fn(dt) is true
    function assign(n, gen, name) { const old = n.job; n.job = gen; n.jobName = name; n.wait = null; n.safe = false; if (old && old !== gen) { try { old.return?.(); } catch { /* already done */ } } for (const st of n.stack ?? []) { try { st.job?.return?.(); } catch { /* */ } } n.stack = []; }
    function tickJob(n, dt) {
      if (n.attention && vil.attn?.hold(n)) return;   // (Pip has their attention: the job waits right where it is, shared/village-attention.js)
      if (n.interrupt) { (n.stack ??= []).push({ job: n.job, wait: n.wait, name: n.jobName, act: n.act }); n.job = n.interrupt; n.jobName = "interrupt"; n.wait = null; n.interrupt = null; }
      if (!n.job && n.stack?.length) { const r = n.stack.pop(); n.job = r.job; n.wait = r.wait; n.jobName = r.name; setAct(n, r.act === "stand" ? "stand" : r.act); }
      if (!n.job) { n.job = n.life(); n.jobName = "life"; }
      if (n.wait != null) {
        if (typeof n.wait === "number") { n.wait -= dt; if (n.wait > 0) return; }
        else if (!n.wait(dt)) return;
        n.wait = null;
      }
      for (let guard = 0; guard < 30; guard++) {
        const r = n.job.next();
        if (r.done) { n.job = null; return; }
        if (r.value == null) return;               // one frame
        n.wait = r.value; return;
      }
    }
    // (Biscuit in his dog house only does dog-house things: anything else called on him there, he's out in the doorway first;
    // a walk takes him out properly, see moveTo and denLeave)
    const DEN_OK = new Set(["denLie", "denNap", "denPatted", "denStretch", "walk", "trot", "circle", "flop", "sniff", "stand"]);
    function setAct(n, act, dur = 0) { if (n.den && !DEN_OK.has(act)) { n.den = null; n.y = Math.max(n.y, L.dogHouse.front + 4 * s); } n.act = act; n.actT = 0; n.actDur = dur; n.k = 0; }
    function* act(n, a, dur) { setAct(n, a, dur); yield dur; }
    function* sigh(n, f = "smile") {
      const prev = n.act; setAct(n, "sigh", 2.2); n.face = f;
      sfx(n.id === "grandpip" ? "sighGp" : n.id === "mom" ? "sighMom" : "sigh", n); yield 2.2;
      setAct(n, prev === "sigh" ? "stand" : prev);
    }
    function* face(n, f, dur) { n.face = f; if (dur) { yield dur; } }
    // walking along the porch, the steps and the yard (the route goes by the steps between levels)
    function route(n, x, y) {
      const from = onPorch(n), to = y <= L.porch.y1 + 0.5 && x >= L.porch.x0 && x <= L.porch.x1;
      const pts = [];
      if (from && !to) pts.push(L.stepTop, L.stepBot);
      else if (!from && to) pts.push(L.stepBot, L.stepTop);
      if (!to) {   // round the garden bed
        const G = L.garden, last = pts[pts.length - 1] ?? n;
        const cross = (a, b) => { for (let k = 0; k <= 10; k++) { const px = a.x + (b.x - a.x) * k / 10, py = a.y + (b.y - a.y) * k / 10; if (px > G.x0 - 4 * s && px < G.x1 + 4 * s && py > G.y0 - 4 * s && py < G.y1 + 4 * s) return true; } return false; };
        if (cross(last, { x, y })) {
          // (by its nearer end: past its front corner, and its back corner too for a spot behind it, e.g. the dog house)
          const ex = (last.x + x) / 2 < (G.x0 + G.x1) / 2 ? G.x0 - 8 * s : G.x1 + 8 * s, back = { x: ex, y: G.y0 - 6 * s }, front = { x: ex, y: G.y1 + 8 * s };
          const fromBack = last.y < G.y0, toBack = y < G.y0;
          if (fromBack) pts.push(back);
          if (!(fromBack && toBack)) pts.push(front);
          if (toBack && !fromBack) pts.push(back);
        }
      }
      pts.push({ x, y });
      return pts;
    }
    // (vil.nav, shared/village-nav.js: a path round every solid thing, string-pulled; re-planned if the walker gets stuck.
    // allow: a scripted move INTO something solid, e.g. a cat into a bush: allow "bush3"; the safety net lets it be there)
    // personal space on the way somewhere (review, Oct 2026: "nobody walking through each other"): someone standing
    // (or slower) right in the path ahead is walked round, a little to the side, never through; the last stretch to where
    // they're going is left alone (a scene's hand-over spot, a lap, a bowl is meant to be close)
    const BODY_W = { mom: 7, grandpip: 7, pip: 6, biscuit: 8, patches: 4, soot: 4 };
    function aheadOf(n, mx, my) {
      const rn = (BODY_W[n.id] ?? 6) * s; let best = null, bd = Infinity;
      const p = host.pip(), list = NPCS.concat(p && !p.inside === !n.inside ? [{ id: "pip", x: p.x, y: p.y, visible: true }] : []);
      for (const c of list) {
        if (c === n || !c.visible || c.inside !== n.inside && c.id !== "pip" || c.lap || c.perch || c.den === "in" || (c.z ?? 0) > 3 * s || c.zOver) continue;
        const rx = c.x - n.x, ry = (c.y - n.y) * 1.6, along = rx * mx + ry * my, perp = Math.abs(rx * my - ry * mx), rr = rn + (BODY_W[c.id] ?? 6) * s;
        if (along > 0 && along < rr + 10 * s && perp < rr && along < bd) { bd = along; best = c; }
      }
      return best;
    }
    function* moveTo(n, x, y, { speed = n.speed, act: a = "walk", wander = 0, face: endFace = null, allow = null } = {}) {
      n.seated = false;
      if (n.den) yield* denLeave(true);          // (Biscuit called away from his dog house: out of the door first)
      const nav = vil.nav; n.navAllow = allow;
      let pts = nav ? (nav.walk ?? nav.route)(n, x, y, { allow }) : route(n, x, y), replans = 0;   // (C11.4: a route drawn on the map, when one fits the trip; held up on it → nav.route from where they are)
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        setAct(n, a); let lastZ = n.z, wob = rnd(0, 6), best = Infinity, stuck = 0, replan = false, held = false;
        yield (dt) => {
          if (n.attention) { if (!held) { held = true; setAct(n, "stand"); } best = Infinity; return false; }   // (talking to Pip: the walk waits, then carries on)
          if (held) { held = false; setAct(n, a); }
          const dx = p.x - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy);
          const sp = speed * (n.id === "grandpip" && n.z !== zAt(n.x, n.y) ? 0.7 : 1);
          if (d <= sp * dt + 0.01) { n.x = p.x; n.y = p.y; return true; }
          // (held up: something's in the way that the path didn't know about: a new path from here)
          if (nav) { if (d < best - sp * dt * 0.25) { best = d; stuck = 0; } else if ((stuck += dt) > 0.7) { replan = replans < 3; return true; } }
          let mx = dx / d, my = dy / d;
          if (d > 18 * s && !n.inside) { const ob = aheadOf(n, mx, my); if (ob) { const side = (ob.x - n.x) * -my + (ob.y - n.y) * mx > 0 ? -1 : 1, px = -my * side, py = mx * side; mx = mx * 0.45 + px * 0.9; my = my * 0.45 + py * 0.9; const l = Math.hypot(mx, my) || 1; mx /= l; my /= l; } }
          if (wander) { wob += dt * 1.7; mx += Math.cos(wob) * wander * 0.3; my += Math.sin(wob * 1.3) * wander * 0.2; const l = Math.hypot(mx, my); mx /= l; my /= l; }
          n.x += mx * sp * dt; n.y += my * sp * dt; n.dir = dirOf(mx, my);
          const z = zAt(n.x, n.y);
          if (z !== lastZ) { sfx(n.id === "biscuit" ? "tap" : "clunk", n); lastZ = z; }
          return false;
        };
        if (replan) { replans++; pts = nav.route(n, x, y, { allow }); i = -1; }
      }
      if (endFace) n.dir = endFace;
      setAct(n, "stand");
    }
    function* waitUntil(fn, max = 1e9) { let t = 0; yield (dt) => (t += dt) > max || fn(); }
    // walking about INSIDE the cottage, across its floor (L.indoor: x along the house, y into it), at the same walking
    // pace as outdoors: the windows show it (vil.indoorView: she comes up toward the glass, she goes back toward the
    // fire). d: the depth to walk to (default: the spot's own depth, else where she is). until() cuts the walk short
    // (she's wanted outside: she heads for the door from there)
    const UPSTAIRS = new Set(["upstairs", "candle", "bed", "asleep"]);
    function* moveIn(n, x, { d = null, speed = n.speed, until = null, face: endFace = null } = {}) {
      const I = L.indoor;
      n.seated = false;
      if (!(n.x >= L.house.x0 && n.x <= L.house.x1) || n.y > I.front + 1 * s || n.y < I.front - I.deep - 1 * s) { n.x = I.hall; n.y = I.yAt(I.depth.get(I.hall)); }   // (never inside yet: from the hall)
      const y = I.yAt(d ?? I.depth.get(x) ?? I.dOf(n.y));
      if (Math.hypot(x - n.x, y - n.y) > 0.5) {
        setAct(n, "walk"); n.dir = dirOf(x - n.x, y - n.y);
        yield (dt) => {
          if (until?.()) return true;
          const dx = x - n.x, dy = y - n.y, dd = Math.hypot(dx, dy);
          if (dd <= speed * dt + 0.01) { n.x = x; n.y = y; return true; }
          n.x += dx / dd * speed * dt; n.y += dy / dd * speed * dt; n.dir = dirOf(dx, dy);
          return false;
        };
      }
      if (endFace) n.dir = endFace;
      setAct(n, "stand");
    }

    // ---------------------------------------------------------------------------------------------- GrandPip
    function* gpToChair() {
      if (gp.seated && !gp.inside) return;
      if (gp.inside) { yield* comeOut(gp); }
      yield* moveTo(gp, L.chairFront.x, L.chairFront.y, { wander: 0.4 });
      if (gp.hat) yield* gpHatOff("chair");          // (his straw hat: onto the back post of the rocker before he sits)
      gp.dir = "S"; gp.navAllow = "chair"; gp.x = L.chairSeat.x; gp.y = L.chairSeat.y;
      setAct(gp, "sitDown", 1.4); sfx("groan", gp); yield 1.4;
      gp.seated = true; setAct(gp, "sit"); sfx("chairCreak", { x: gp.x, y: gp.y, k: 0.7 });
      if (Math.random() < 0.6) yield* sigh(gp, "smile");
    }
    // the banjo: never more than two songs in one sitting; getting up or doing something else (pipe, doze, gaze, a walk, a
    // chat) starts a new sitting. vil.canBanjo() says whether he may play now (else the music box plays the theme)
    gp.songs = 0;
    // (and never more than twice in any 4 minutes, however many sittings that spans)
    vil.banjoAt = [];
    const canBanjo = () => (gp.songs ?? 0) < 2 && vil.banjoAt.filter((t) => vil.rt - t < 240).length < 2;
    vil.canBanjo = canBanjo;
    function* gpGetUp() {
      gp.songs = 0;
      if (!gp.seated) return;
      if (vil.house.quilt) { vil.house.quilt = false; vil.house.quiltFold = 0; }
      if (gp.held === "banjo") yield* gpSetBanjo();
      setAct(gp, "getUp", 1.8); gp.face = "neutral";
      yield 0.45; sfx("oof", gp); say("grandpip", "Oof…", "tired", 1.2);
      yield 0.8; sfx("crack", gp);
      yield 0.3; sfx("ahh", gp); say("grandpip", "Ahh.", "happy", 1.2);
      yield 0.25;
      gp.seated = false; gp.x = L.chairFront.x; gp.y = L.chairFront.y; setAct(gp, "stand");
    }
    function* gpSetBanjo() { setAct(gp, "setBanjo", 1.0); yield 0.6; gp.held = null; banjo.visible = true; sfx("tap", gp); yield 0.4; setAct(gp, "sit"); }
    function* gpPickBanjo() { setAct(gp, "pickBanjo", 1.0); yield 0.5; gp.held = "banjo"; banjo.visible = false; yield 0.5; }
    function* gpRock(dur) {
      setAct(gp, "sit"); gp.face = gp.face === "grumpy" ? "grumpy" : "neutral"; vil.chair.amp = 1;
      let t = 0, nextSigh = rnd(6, 14), nextIdle = rnd(3, 7); gp.safe = true;
      const MUSE = ["Hm-hm-hm…", "Lovely day…", "Now where was I…", "…when I was a boy…", "Mm. Finest kind.", "Heh heh…", "Look at that sky.", "Hm? Oh… nothin'."];
      const DOG = ["Ain't that right, Biscuit?", "Good boy, Biscuit.", "You and me, Biscuit…"];
      const IDLE = { gaze: 3.6, chuckle: 2.2, squint: 2.8 };
      yield (dt) => {
        t += dt; nextSigh -= dt; nextIdle -= dt;
        if (gp.act === "sit") {
          if (nextSigh <= 0) { setAct(gp, "sigh", 2.2); sfx("sighGp", gp); nextSigh = rnd(16, 34); }
          else if (nextIdle <= 0) {
            const a = pick(["gaze", "gaze", "chuckle", "squint"]); setAct(gp, a, IDLE[a]); nextIdle = rnd(6, 14); if (a === "gaze") gp.songs = 0;
            if (a === "chuckle") { audio?.laugh("grandpip", { x: gp.x, y: gp.y, n: 3 }); gp.face = "happy"; }
            if (a === "gaze") gp.face = "smile";
            if (Math.random() < 0.45) say("grandpip", dog.visible && Math.hypot(dog.x - gp.x, dog.y - gp.y) < 40 * s && Math.random() < 0.5 ? pick(DOG) : pick(MUSE), "happy", 2);
          }
        } else if (gp.actDur && gp.actT > gp.actDur) { setAct(gp, "sit"); gp.face = "neutral"; }
        return t > dur || pendingFor(gp);
      };
      if (gp.act !== "sit") setAct(gp, "sit");
      gp.safe = false;
    }
    // waking under Mom's quilt: he folds it up on his lap (vil.house.quiltFold 0..1 squares it up in both styles), and
    // it's put away (a little puff, and it's gone)
    function* gpFoldQuilt() {
      if (!vil.house.quilt) return;
      setAct(gp, "foldQuilt", 1.6); gp.face = "smile"; sfx("cloth", gp);
      let t = 0; yield (dt) => { t += dt; vil.house.quiltFold = Math.min(1, t / 1.5); return t >= 1.6; };
      sfx("cloth", gp); yield 0.25;
      vil.house.quilt = false; vil.house.quiltFold = 0;
      fx("sparkle", { x: gp.x + 2 * s, y: gp.y + 1, z: 14 * s, n: 3 });
      setAct(gp, "sit"); if (Math.random() < 0.6) say("grandpip", pick(["Mm. Sweet girl.", "Nice an' toasty.", "Heh… she spoils me."]), "happy", 1.8);
    }
    function* gpDoze() {
      gp.songs = 0; setAct(gp, "sit"); vil.chair.amp = 0.6; yield 2; vil.chair.amp = 0.3;
      setAct(gp, "doze"); gp.face = "sleep"; vil.chair.amp = 0.12; gp.safe = true;
      if (!vil.house.quilt && mom.safe && !mom.pending && day() && Math.random() < 0.55) mom.pending = momQuilt;
      let t = 0, sn = 0; const dur = rnd(12, 20);
      // now and then something startles him awake: Biscuit barking at a bird, or a bird landing on his head
      const startleAt = Math.random() < 0.45 ? rnd(4, dur - 2) : 1e9, cause = Math.random() < 0.55 ? "bark" : "bird";
      let startled = false;
      yield (dt) => {
        t += dt; sn -= dt; if (sn <= 0) { sfx("snore", gp); sn = 2.6; } if (Math.random() < dt * 0.9) fx("zzz", { x: gp.x + 4 * s, y: gp.y, z: 30 * s, vx: 6 * s, vz: 9 * s, life: 1.6 });
        if (!startled && t > startleAt) {
          if (cause === "bark" && dog.visible && dog.safe && canTake(["biscuit"])) { startled = "bark"; assign(dog, scene("startle", ["biscuit"], function* () { yield* moveTo(dog, L.stepBot.x + 10 * s, L.stepBot.y + 8 * s, { act: "trot" }); dog.dir = "E"; for (let i = 0; i < 3; i++) { setAct(dog, "bark", 0.5); voice(dog, "arf"); yield 0.5; } setAct(dog, "sit"); dog.face = "happy"; yield 1; }), "bark"); }
          else if (cause === "bird" && vil.day()) { startled = "bird"; landOnHead(); }
          else startled = "none";
        }
        if (startled === "bark" && dog.act === "bark") return true;
        if (startled === "bird" && vil.headBird?.state === "perch" && vil.headBird.t > 2.5) return true;
        return t > dur || pendingFor(gp);
      };
      gp.safe = false;
      if (startled === "bark" || startled === "bird") {
        setAct(gp, "startle", 1.2); gp.face = "surprised"; sfx("snort", gp); vil.chair.ph += 1.2; say("grandpip", startled === "bird" ? "Wha—?! Get off my noggin!" : pick(["Wha—?! Who's there?!", "Huh?! Burglars?!", "Wha—?!"]), "surprised", 1.8);
        if (startled === "bird" && vil.headBird) scare(vil.headBird);
        yield 1.4; gp.face = "grumpy"; setAct(gp, "sit"); gp.dir = startled === "bark" ? "SE" : "S";
        yield 0.6; sfx("grumble", gp); say("grandpip", startled === "bird" ? "Dang birds…" : pick(["Dang dog…", "Biscuit! Hush!", "…can't get a wink…"]), "grumpy", 1.8); yield 2;
        gp.dir = "S"; gp.face = "neutral";
        if (Math.random() < 0.5) return yield* gpDoze();
        yield* gpFoldQuilt();
        setAct(gp, "sit"); vil.chair.amp = 1; return;
      }
      setAct(gp, "snort", 0.8); sfx("snort", gp); gp.face = "surprised"; say("grandpip", "Hm? Wha—", "surprised", 1.6); yield 1.1;
      gp.face = "neutral"; setAct(gp, "sit"); yield* gpFoldQuilt(); vil.chair.amp = 1;
    }
    function* gpBanjo() {
      if (!canBanjo()) { log("GrandPip rests his fingers (two songs is plenty)"); yield* gpRock(rnd(6, 10)); if (Math.random() < 0.5) yield* gpPipe(true); else yield* gpDoze(); return; }
      yield* gpToChair();
      gp.songs = (gp.songs ?? 0) + 1; vil.banjoAt = [...vil.banjoAt.filter((t) => vil.rt - t < 240), vil.rt];
      if (gp.held !== "banjo") yield* gpPickBanjo();
      // which tune (shared/village-tunes.js): mostly the theme out here, now and then one of his other two (no Hoedown for those)
      const tune = vil.tuneNext ?? vil.homeLife?.pickTune?.("porch") ?? "theme"; vil.tuneNext = null; vil.tune = tune;
      vil.flags.banjo = true; vil.flags.jig = false; gp.face = "happy"; setAct(gp, "banjo"); vil.chair.amp = 1;
      let ended = false; const rt0 = vil.rt; groove.t0 = vil.rt; audio?.song.start({ tune, onEnd: () => { ended = true; } });
      const songLen = (V.Audio?.TUNES?.[tune]?.len ?? V.Audio?.SONG_LEN ?? 29) + 1.5;
      log("GrandPip plays " + (V.Audio?.TUNES?.[tune]?.name ?? tune));
      log("GrandPip plays the banjo");
      let nt = 0;
      yield (dt) => { nt -= dt; if (nt <= 0) { fx("note", { x: gp.x + rnd(-4, 8) * s, y: gp.y, z: 34 * s, vz: 12 * s, vx: rnd(-6, 6) * s, life: 1.5, c: pick(["#fff1a8", "#c3b4ff", "#9fdcff", "#ffb0c8"]) }); nt = rnd(0.35, 0.6); } return ended || vil.rt - rt0 > songLen || vil.flags.stopBanjo; };
      if (!ended) audio?.song.stop();
      vil.flags.stopBanjo = false;
      vil.flags.banjo = false; vil.tune = null;
      if (tune !== "theme" && ended) vil.homeLife?.bravo?.();   // (his other tunes: Mom's "Yay! Bravo, Pa!" if she's about)
      if (vil.flags.jig) {
        // the song's over and Mom was dancing: they laugh together
        setAct(gp, "laugh"); gp.face = "laugh"; audio?.laugh("grandpip", { ...gp, n: 5 }); vil.flags.laughNow = true;
        yield 2.4; vil.flags.laughNow = false;
      }
      gp.face = "smile";
      if (Math.random() < 0.7) yield* gpSetBanjo();
      setAct(gp, "sit");
    }
    function* gpPipe(seated) {
      gp.songs = 0; setAct(gp, "pipePat", 1.2); gp.face = "neutral"; yield 0.8; gp.held = "pipe"; yield 0.4;
      setAct(gp, "pipeLight", 1.2); yield 0.3; sfx("match", gp); setTimeout?.(() => sfx("pipeSuck", gp), 450); fx("flame", { x: gp.x + 4 * s, y: gp.y, z: (seated ? 26 : 32) * s, life: 0.9 }); yield 0.9;
      setAct(gp, "puff"); gp.face = "proud";
      const briar = gp.pipeKind === "briar";   // (the Captain's Briar Pipe from Pip, gifts.js: bigger, rounder rings, and it rarely makes him cough)
      for (let i = 0; i < 3; i++) { yield 0.9; sfx("puff", gp); fx(briar ? "bigRing" : "ring", { x: gp.x + 5 * s, y: gp.y, z: (seated ? 30 : 36) * s, vz: 10 * s, vx: 3 * s, life: briar ? 2.4 : 1.8, s: 0 }); fx("smoke", { x: gp.x + 5 * s, y: gp.y, z: (seated ? 30 : 36) * s, vz: 8 * s, vx: 2 * s, life: 1.4, s: 1 }); }
      yield 0.6;
      if (briar && Math.random() < 0.75) {
        setAct(gp, "breathe", 1.5); gp.face = "happy"; say("grandpip", pick(["Ahh… smooth as butter.", "Hrmph. Now that's a smoke.", "Mm. Fine pipe, this."]), "happy", 2); yield 1.5;
        setAct(gp, "pipeAway", 1.0); yield 0.6; gp.held = null; yield 0.4; gp.face = "neutral"; return;
      }
      // …then he chokes on it (the owner: "make it more obvious that the old man is choking on smoke"): one puff too deep,
      // a big grey cloud swallows his face, his eyes bulge, then a real hacking fit with smoke out of every cough
      setAct(gp, "puff"); gp.face = "surprised"; sfx("pipeSuck", gp);
      for (let k = 0; k < 7; k++) fx("smoke", { x: gp.x + rnd(-3, 7) * s, y: gp.y, z: (seated ? 28 : 34) * s + rnd(-2, 4) * s, vz: rnd(2, 6) * s, vx: rnd(-5, 5) * s, life: rnd(1.4, 2.2), s: 2 });
      say("grandpip", "Hrk—?!", "surprised", 0.9); yield 0.7;
      setAct(gp, "cough"); gp.face = "red"; say("grandpip", "*HACK* *HACK*!", "surprised", 1.4);
      if (!seated && dog.visible && !dog.den && Math.hypot(dog.x - gp.x, dog.y - gp.y) < 50 * s && dog.safe) { setAct(dog, "tilt"); dog.dir = dirOf(gp.x - dog.x, gp.y - dog.y); }
      // a proper fit: five to seven hard coughs, a cloud of smoke out with each one, a "*cough*" bubble halfway, a long wheeze
      let t = 0, c = 0, left = 5 + Math.floor(Math.random() * 3), n0 = left; gp.coughHard = 1;
      yield (dt) => { t += dt; c -= dt; if (c <= 0 && left > 0) { left--; sfx("cough", gp); for (let k = 0; k < 3; k++) fx("smoke", { x: gp.x + rnd(2, 8) * s, y: gp.y, z: (seated ? 28 : 32) * s + rnd(-2, 2) * s, vz: rnd(4, 8) * s, vx: rnd(-3, 8) * s, life: rnd(0.9, 1.4), s: k ? 1 : 2 }); if (left === Math.floor(n0 / 2)) say("grandpip", pick(["*cough* *cough* —hkk!", "*HACK*… *wheeze*…", "Hkk— *cough*!"]), "surprised", 1.2); c = rnd(0.32, 0.5); if (!left) t = Math.max(t, 0); } if (!left && c <= -0.35 && !gp._wheezed) { gp._wheezed = true; sfx("wheeze", gp); } return !left && c <= -1.1; };
      gp.coughHard = 0;
      gp._wheezed = false;
      setAct(gp, "pipeAway", 1.0); gp.face = "tired"; say("grandpip", pick(["*wheeze*… too strong…", "Whoo… *cough*… too strong.", "…went down the wrong pipe."]), "tired", 2.2); yield 0.6; gp.held = null; yield 0.4;
      setAct(gp, "breathe", 1.5); sfx("ahh", gp); yield 1.5; gp.face = "neutral";
      if (dog.act === "tilt") setAct(dog, "sit");
    }
    // ---- the straw hat: on from the peg (or the back of his rocker), off again at the house (never out in the yard)
    const sunny = () => !wet() && day() && (weather?.st.clouds ?? 0) < 0.5;
    const HAT_ON = 1.6, HAT_OFF = 1.5;
    function* gpHatOn() {
      const H = vil.strawHat;
      if (gp.hat || H.at === "gp") return;
      if (H.at === "chair") { if (Math.hypot(gp.x - L.chairFront.x, gp.y - L.chairFront.y) > 3 * s) yield* moveTo(gp, L.chairFront.x, L.chairFront.y); }
      else yield* moveTo(gp, L.hatSpot.x, L.hatSpot.y);
      gp.dir = "N"; setAct(gp, "stand"); yield 0.3;
      // (hatOn: k 0..0.3 the reach to it, 0.3..0.72 up and over his head, then a pat on the crown)
      setAct(gp, "hatOn", HAT_ON); yield HAT_ON * 0.3;
      H.at = "gp"; gp.hat = "hand"; sfx("cloth", gp); yield HAT_ON * 0.42;
      gp.hat = "straw"; yield HAT_ON * 0.28;
      gp.dir = "S"; setAct(gp, "stand"); gp.face = "proud";
      if (Math.random() < 0.6) say("grandpip", pick(["There we go.", "A man needs his hat.", "Sun's a-shinin'.", "Now I'm dressed."]), "proud", 1.8);
      yield 0.6; gp.face = "neutral";
    }
    // where: "chair" (hung on his rocker's back post, as he sits down) or "peg" (by the door, going in)
    function* gpHatOff(where) {
      if (gp.hat !== "straw" && gp.hat !== "hand") return;
      const at = where === "chair" ? L.chairFront : L.hatSpot;
      if (Math.hypot(gp.x - at.x, gp.y - at.y) > 3 * s) yield* moveTo(gp, at.x, at.y);
      gp.dir = "N"; setAct(gp, "stand"); yield 0.25;
      // (hatOff: k 0..0.25 the hand up to the brim, 0.25..0.7 off and over to the peg / post, then the hand back down)
      setAct(gp, "hatOff", HAT_OFF); gp.hatTo = where; yield HAT_OFF * 0.25;
      gp.hat = "hand"; sfx("cloth", gp); yield HAT_OFF * 0.45;
      gp.hat = null; vil.strawHat.at = where; gp.hatTo = null; yield HAT_OFF * 0.3;
      setAct(gp, "stand");
    }
    // the hat never stays on (or in his hand) in his rocker or indoors: whatever cut his walk short, it goes where it belongs
    function tickHat() {
      const H = vil.strawHat, busy = gp.act === "hatOn" || gp.act === "hatOff";
      if (gp.hat === "hand" && !busy) gp.hat = gp.inside || gp.seated || !gp.visible ? null : "straw";
      if (gp.hat && (gp.inside || !gp.visible || (gp.seated && !busy))) { gp.hat = null; gp.hatTo = null; H.at = gp.seated && !gp.inside && Math.hypot(gp.x - L.chairSeat.x, gp.y - L.chairSeat.y) < 4 * s ? "chair" : "peg"; }
      if (!gp.hat && H.at === "gp" && !busy) H.at = "peg";
    }
    vil.hatOn = () => { gp.pending = function* () { yield* gpGetUp(); yield* gpHatOn(); yield* gpToChair(); }; };
    const PET_GAP = 16, PET_DOG = ["S", "S"], PET_DOG_ACT = "patted";   // how far beside Biscuit he stands; which way he turns (toward him)
    function* gpWalkabout() {
      log("GrandPip's walk"); vil.flags.walk = true; gp.songs = 0;
      yield* gpGetUp();
      // about half his walks he wears his straw hat (more on a sunny day): from the back of his rocker or its peg
      // (vil.hatNext: true / false forces the next walk's choice: for testing)
      const wear = vil.hatNext ?? Math.random() < (sunny() ? 0.72 : 0.42); vil.hatNext = null;
      if (wear && !gp.hat && vil.strawHat.at !== "gp") yield* gpHatOn();
      yield* moveTo(gp, L.stepTop.x, L.stepTop.y);
      yield* moveTo(gp, L.stepBot.x, L.stepBot.y);
      // to Biscuit: he perks up and trots over and sits, and GrandPip comes up BESIDE him (at his flank, level with her or a
      // touch nearer the camera, so he's drawn in front of her, never behind), faces her, bends and strokes her head and
      // back while she leans into it; then he straightens up and has his pipe right there, Biscuit sitting by him
      const meet = { x: clamp(dog.visible ? dog.x : L.gardenFront.x, L.yard.x0, L.yard.x1), y: clamp(dog.visible ? dog.y : L.gardenFront.y, L.yard.y0, L.yard.y1) };
      // (a clear patch of yard just down the path from the steps: nothing in front of them, the washing-line posts, the
      // bowls and the garden all well away)
      const spotD = { x: L.stepBot.x + rnd(22, 34) * s, y: L.stepBot.y + rnd(20, 26) * s };
      const side = gp.x <= spotD.x ? -1 : 1;                    // he comes at her from this side (−1: her west)
      const spotG = { x: spotD.x + side * PET_GAP * s, y: spotD.y + 2 * s };
      if (dog.visible && !dog.inside) {
        callDog(function* () { setAct(dog, "stand"); dog.face = "happy"; voice(dog, "yip"); dog.wag = 1; yield 0.4; yield* moveTo(dog, spotD.x, spotD.y, { act: "trot" }); dog.dir = side < 0 ? "SW" : "SE"; setAct(dog, "sit"); yield (dt) => !vil.flags.walk; });
      }
      yield* moveTo(gp, spotG.x, spotG.y, { wander: 0.3 });
      let petted = false;
      if (dog.jobName === "called") {
        yield* waitUntil(() => dog.act === "sit" && Math.hypot(dog.x - spotD.x, dog.y - spotD.y) < 1.5 * s, 6);
        if (dog.jobName === "called" && Math.hypot(dog.x - spotD.x, dog.y - spotD.y) < 3 * s) {
          petted = true;
          gp.dir = side < 0 ? "E" : "W"; dog.dir = side < 0 ? PET_DOG[0] : PET_DOG[1]; dog.wag = 1.6; dog.face = "happy";   // face to face: she turns to him
          yield 0.5;
          // he bends and reaches out (pet: k 0..0.18 down, strokes, k 0.86..1 back up), she leans into his hand
          const PET = 3.6; setAct(gp, "pet", PET); gp.face = "smile";
          say("grandpip", pick(["Who's a good boy?", "There's my boy.", "Good boy, Biscuit.", "Heh. Yes, yes, I see you."]), "happy", 1.8);
          yield PET * 0.18; setAct(dog, PET_DOG_ACT); dog.wag = 2.2; dog.face = "happy";
          for (let i = 0; i < 4; i++) { yield (PET * 0.68) / 4; sfx("pat", dog); }
          fx("heart", { x: dog.x, y: dog.y, z: 20 * s, vz: 10 * s, life: 1.2 }); sfx("heart", dog); voice(dog, "arf");
          yield PET * 0.14; setAct(dog, "sit"); dog.wag = 1.4;
          setAct(gp, "stand"); gp.face = "happy"; yield 0.6;   // straightened up
        }
      }
      // the pipe, standing, right there (Biscuit sits by him through it)
      if (petted) yield* gpPipe(false);
      // appreciate the day
      setAct(gp, "admire", 4.5); gp.face = "happy"; gp.dir = "S";
      spawnButterfly(gp.x - 30 * s, gp.y - 10 * s, true); sfx("bird", gp);
      yield 2; sfx("ahh", gp); yield 2.5;
      yield* sigh(gp, "happy");
      if (!petted) yield* gpPipe(false);
      // meander back up, and sit
      yield* moveTo(gp, gp.x + rnd(-14, 14) * s, gp.y + rnd(-4, 6) * s, { wander: 0.6 });
      vil.flags.walk = false;
      yield* gpToChair();
      yield* gpDoze();
    }
    // Pip's whacking the dummy and GrandPip's out in the yard: he stops to cheer him on… and nearly topples over
    let lastCheer = -99;
    function* gpCheer() {
      const p = host.pip();
      gp.dir = dirOf(p.x - gp.x, p.y - gp.y); gp.face = "happy"; gp.held = null;
      say("grandpip", pick(["Give 'em what for, sprout!", "Hoo-hoo! That's my boy!", "Put your back into it!", "Atta boy, Pip!"]), "happy", 2.4);
      setAct(gp, "cheer", 3.2); let t = 0, w = 0;
      yield (dt) => { t += dt; w -= dt; if (w <= 0) { sfx(Math.random() < 0.5 ? "cane" : "whoosh", gp); w = rnd(0.3, 0.5); } if (Math.abs(t - 1.6) < dt) say("grandpip", pick(["Jab! Jab! Hup!", "Like this! Hyah!", "One-two!"]), "happy", 1.5); return t > 3.2; };
      // out of steam: a wobble, the arms go round, nearly over…
      setAct(gp, "totter", 1.8); gp.face = "surprised"; say("grandpip", "Whoa— whoa—!", "surprised", 1.6); sfx("oof", gp); yield 1.8;
      setAct(gp, "catch", 1.8); gp.face = "tired"; sfx("ahh", gp); say("grandpip", pick(["…phew.", "…I'm alright! I'm alright.", "…the old ticker…"]), "tired", 1.8); yield 1.8;
      gp.face = "smile"; setAct(gp, "stand");
      if (Math.random() < 0.5) {
        // that's enough excitement: back to the rocking chair
        gp.stack = []; vil.flags.walk = false;
        say("grandpip", pick(["Think I'll sit a spell.", "Rocking chair's callin'."]), "tired", 2);
        yield* gpToChair(); yield* gpRock(rnd(6, 10)); if (Math.random() < 0.6) yield* gpDoze();
      }
    }
    vil.gpCheer = () => {
      if (gp.seated || gp.inside || !gp.visible || vil.t - lastCheer < 40 || gp.jobName === "interrupt" || vil.flags.scene) return false;
      if (!["walk", "stand", "admire"].includes(gp.act) || onPorch(gp)) return false;
      lastCheer = vil.t; gp.interrupt = gpCheer(); return true;
    };
    function* gpLife() {
      while (vil.house.night || vil.flags.bed) { gp.safe = true; yield 1; }
      yield* gpToChair();
      while (true) {
        if (vil.house.night) { gp.safe = true; yield 1; continue; }
        if (gp.pending) { const p = gp.pending; gp.pending = null; yield* p(); continue; }
        // a spell indoors now and then (more on a wet day and of an evening): reading, the banjo by the fire, a nap
        // (shared/village-homelife.js)
        if (vil.homeLife?.wantIndoors?.()) { yield* vil.homeLife.gpIndoors(); continue; }
        const r = Math.random();
        if (r < 0.4 && !audio?.song.playing && canBanjo()) yield* gpBanjo();
        else if (r < 0.6) yield* gpPipe(true);
        else if (r < 0.8) { yield* gpRock(rnd(15, 25)); if (Math.random() < 0.35) yield* gpDoze(); }
        else if (!wet()) yield* gpWalkabout();
        else yield* gpRock(rnd(10, 18));
        yield* gpRock(rnd(4, 9));
      }
    }
    gp.life = gpLife;
    const pendingFor = (n) => Boolean(n.pending) || vil.house.night;

    // ---------------------------------------------------------------------------------------------- Mom
    // ONE PERSON, ONE PLACE (Mom and GrandPip): indoors they keep a real x along the floor line (L.indoor), so the way
    // out starts where they are: down the stairs if they're up, through the kitchen (seen in the window) to the door,
    // which only then opens; outdoors nothing of them is drawn inside (vil.indoorView reads n.inside). Biscuit keeps
    // his simple "at GrandPip's feet" spot.
    const person = (n) => n === mom || n === gp;
    function* comeOut(n) {
      if (!n.inside && n.visible) return;                     // (already out: never back to the door)
      if (person(n) && n.inside) {
        if (n === mom) vil.house.momWindow = null;
        const tag = vil.house.inside[n.id];
        if (UPSTAIRS.has(tag) && !(n === gp && tag === "asleep")) { n.x = L.indoor.stairs; n.y = L.indoor.yAt(0.9); }   // down the stairs, at the back of the kitchen
        if (n.seated) { setAct(n, "getUp", 1.2); yield 1.2; n.seated = false; }
        vil.house.inside[n.id] = null;
        yield* moveIn(n, L.indoor.door);
        n.dir = "S";
      }
      vil.house.door = 1; sfx("door", L.doorPt); yield 0.35;
      n.visible = true; n.inside = false; n.x = L.doorPt.x; n.y = L.doorPt.y - 2 * s; n.dir = "S"; n.seated = false;
      vil.house.inside[n.id] = null;
      yield* moveTo(n, L.doorPt.x, L.doorPt.y + 4 * s);
      vil.house.door = 0; sfx("latch", L.doorPt);
    }
    // in through the door, then a step or two into the hall (out of sight); the caller walks them on to wherever
    function* goIn(n, where = null) {
      if (n === gp && gp.hat) yield* gpHatOff("peg");   // (his straw hat: back on its peg by the door)
      yield* moveTo(n, L.doorPt.x, L.doorPt.y);
      n.dir = "N"; vil.house.door = 1; sfx("door", L.doorPt); yield 0.5;
      n.visible = false; n.inside = true;
      if (person(n)) { n.x = L.indoor.door; n.y = L.indoor.yAt(0.05); n.seated = false; vil.house.inside[n.id] = null; }
      else vil.house.inside[n.id] = where;
      yield 0.3;
      vil.house.door = 0; sfx("latch", L.doorPt);
      if (person(n)) { yield* moveIn(n, L.indoor.hall); if (where) vil.house.inside[n.id] = where; }
    }
    // ---- Mom's kitchen: the house's chores, each a little scene at its place on the floor (L.indoor), seen through the
    // kitchen window as she does it. Her sounds are quiet and muffled (behind the wall: a low k and a low-pass); the
    // steam, flour, sparks and dust show in the window (only when it's there, short-lived)
    const inWin = (x) => Math.abs(x - L.window.x) < L.window.w / 2 - 2 * s;
    const sfxIn = (name, k = 0.35) => audio?.sfx(name, { x: mom.x, y: L.house.front, k, lp: 1100, src: "mom" });   // (src: from where she really is, shared/village-hearing.js)
    // a point in the room (depth d, hz px above the floor there) as a world z at the window's plane: the same mapping as
    // vil.indoorView's (nearer the window: lower feet, bigger)
    // (inFy: the feet's drop below the room's floor line; at the back she stands a little up, so her face shows above
    // the window's glazing bar and over the counter, not behind them)
    const IN_FY = 19, IN_UP = 2, inSc = (d) => 0.55 + 0.4 * (1 - d), inFy = (d) => (1 - d) * IN_FY - IN_UP * d;
    const zIn = (d, hz) => L.window.z0 + 2 * s - inFy(d) * s + hz * s * inSc(d);
    const fxIn = (type, x, d, hz, o = {}) => { if (inWin(x)) fx(type, { x, y: L.house.front + 1, z: zIn(d, hz), ...o }); };
    function momChore(stop) {
      const I = L.indoor, here = () => I.dOf(mom.y);
      const busy = (dur, tick) => { let w = 0; return (dt) => { w += dt; tick?.(dt, w); return w > dur || stop(); }; };
      const go = function* (x, o = {}) { yield* moveIn(mom, x, { ...o, until: stop }); return !stop(); };
      const hum = (lines, p = 0.35) => { if (Math.random() < p) say("mom", pick(lines), "happy", 1.6); };
      return {
        _ctx: { go, busy, stop, hum },
        // cooking: a dish, step by step (shared/village-kitchen.js: pancakes, stew, fried chicken, bread…); the old stew
        // pot below if that file isn't loaded
        *cook() {
          if (vil.kitchen) return yield* vil.kitchen.cook({ go, busy, stop, hum });
          if (!(yield* go(I.hearth, { face: "W" }))) return; mom.held = "spoon"; mom.face = "smile";
          for (let r = 0; r < 3 && !stop(); r++) {
            setAct(mom, "stir"); let b = 0;
            yield busy(rnd(2.6, 3.6), (dt) => { b -= dt; if (b <= 0) { sfxIn(Math.random() < 0.5 ? "trickle" : "tap", 0.22); b = rnd(0.6, 1.0); } if (Math.random() < dt * 5) fxIn("steam", I.mantel - 1 * s + rnd(-2, 2) * s, 0.95, 16, { vz: 7 * s, life: 0.9 }); });
            if (stop()) break;
            if (r === 0) { setAct(mom, "taste", 1.8); yield 0.8; sfxIn("lick", 0.25); mom.face = "happy"; hum(["Mm!", "Just right.", "Needs a pinch…"], 0.6); yield 1.0; }
            if (r === 1) { setAct(mom, "pinch", 1.4); yield busy(1.4, (dt) => { if (Math.random() < dt * 8) fxIn("crumb", I.mantel, 0.95, 22, { vz: -6 * s, life: 0.5, c: "#ffffff" }); }); }
          }
        },
        // baking at the counter: rolling the dough (flour puffs), then the pie into the oven by the fire
        *bake() {
          if (!(yield* go(I.counter, { face: "S" }))) return; mom.held = "rollingPin"; mom.face = "smile"; hum(["Hm-hm-hmm…", "A pie for supper…"]);
          setAct(mom, "roll"); let r = 0;
          yield busy(rnd(4.5, 6), (dt) => { r -= dt; if (r <= 0) { sfxIn("cloth", 0.25); fxIn("dust", mom.x + rnd(-3, 3) * s, here() - 0.1, 14, { vz: rnd(3, 7) * s, vx: rnd(-6, 6) * s, life: 0.6, s: 0.6 }); r = rnd(0.5, 0.8); } });
          if (stop()) return;
          setAct(mom, "dustHands", 1.2); mom.held = null; fxIn("dust", mom.x, here(), 16, { vz: 6 * s, life: 0.7 }); yield 1.2;
          mom.held = "pie"; yield 0.5;
          if (!(yield* go(I.hearth - 4 * s, { d: 0.9, face: "W" }))) return;
          setAct(mom, "give", 1.0); yield 0.6; mom.held = null; sfxIn("clink", 0.3); yield 0.6;
          setAct(mom, "dustHands", 1.2); yield 1.2;
        },
        // sweeping the floor: front to back and across, the broom swishing, a little dust
        *sweep() {
          mom.held = "broom";
          const pts = [[I.wl + 10 * s, 0.35], [I.wl + 26 * s, 0.2], [I.wl + 34 * s, 0.5], [I.wl + 16 * s, 0.6], [I.wl + 24 * s, 0.4]];
          for (const [x, d] of pts) {
            if (!(yield* go(x, { d }))) return;
            mom.dir = pick(["SW", "SE", "W", "E"]); setAct(mom, "sweep"); let w = 0;
            yield busy(rnd(1.6, 2.4), (dt) => { w -= dt; if (w <= 0) { sfxIn("swish", 0.3); fxIn("dust", mom.x + rnd(-4, 6) * s, here(), 2, { vz: rnd(2, 6) * s, vx: rnd(-8, 8) * s, life: 0.5, s: 0.5 }); w = 0.45; } });
          }
        },
        // dusting the mantel with a cloth
        *dust() {
          if (!(yield* go(I.mantel, { face: "NW" }))) return; mom.held = "cloth"; setAct(mom, "dust");
          yield busy(rnd(3, 4.5), (dt) => { if (Math.random() < dt * 3) { sfxIn("cloth", 0.2); fxIn("dust", mom.x - 3 * s, here(), 30, { vz: 2 * s, vx: rnd(-6, 6) * s, life: 0.8, s: 0.5 }); } });
        },
        // wiping the table, then setting it (a clink of plates)
        *wipe() {
          if (!(yield* go(I.table, { face: "S" }))) return; mom.held = "cloth"; setAct(mom, "wipe");
          yield busy(rnd(3, 4), (dt) => { if (Math.random() < dt * 1.5) sfxIn("cloth", 0.2); });
          if (stop()) return; mom.held = null; setAct(mom, "give", 1.2); yield 0.6; sfxIn("clink", 0.3); yield 0.6;
          hum(["There.", "Table's set."], 0.3);
        },
        // tending the fire: the poker, sparks, the hearth flaring up
        *poke() {
          if (!(yield* go(I.poke, { face: "W" }))) return; mom.held = "poker";
          for (let i = 0; i < 3 && !stop(); i++) {
            setAct(mom, "poke", 1.1); yield 0.5; sfxIn("spark", 0.35); if (i === 1) sfxIn("log", 0.3);
            vil.house.hearth = Math.min(1, (vil.house.hearth ?? 0.35) + 0.25); vil.house.hearthFlare = 2;
            for (let j = 0; j < 5; j++) fxIn("spark", I.mantel - 2 * s + rnd(-3, 3) * s, 0.98, 6, { vz: rnd(8, 18) * s, vx: rnd(-4, 4) * s, life: 0.5 });
            yield 0.6;
          }
        },
        // the dishes in the basin at the end of the counter (clink, splash)
        *wash() {
          if (!(yield* go(I.counter, { face: "S" }))) return; mom.held = null; setAct(mom, "wash"); hum(["La-la-laa…", "Hm-hmm…"]);
          yield busy(rnd(4, 5.5), (dt) => { if (Math.random() < dt * 1.4) sfxIn(Math.random() < 0.5 ? "clink" : "trickle", 0.22); if (Math.random() < dt * 4) fxIn("drop", mom.x + rnd(-3, 3) * s, here() - 0.1, 12, { vz: rnd(4, 10) * s, vx: rnd(-6, 6) * s, grav: 120 * s, life: 0.4, c: "#a8d8f0" }); });
        },
        // up to the window for a look out, hands on the sill (a wave and a hello if Pip's near)
        *window() {
          // (in one pane or the other, not behind the glazing bar)
          if (!(yield* go(I.wl + pick([11, 31]) * s, { d: 0, face: "S" }))) return; mom.held = null;
          const p = host.pip(), near = Math.hypot(p.x - L.window.x, p.y - L.house.front) < 90 * s;
          if (near) { setAct(mom, "wave", 2.0); mom.face = "happy"; say("mom", pick(["Hi, sweetie!", "Yoo-hoo, Pip!", "Having fun out there?"]), "happy", 1.8); yield busy(2.0); }
          setAct(mom, "sill"); mom.face = "smile"; hum(["What a day!", "Look at that sky…"], 0.3);
          yield busy(rnd(2.5, 4));
        },
        // off in the pantry (out of sight)
        *pantry() { if (!(yield* go(I.pantry))) return; yield busy(rnd(2, 3.5)); },
      };
    }
    const CHORE_TOOLS = ["spoon", "rollingPin", "broom", "cloth", "poker"];
    // which chore next: by the time of day and what's coming (vil.serveNext, the director's next story beat). She cooks
    // before a meal, bakes before a pie (the pie caper, pie for everyone), washes up after a round; breakfast and a sweep
    // in the morning, baking toward midday, wiping and dusting in the afternoon, the stew on and the fire built up toward
    // supper. (Weights, never certainties: she still mixes it up, and never the same chore twice running.)
    function choreWeights() {
      const W = { cook: 2, bake: 2, sweep: 2, wash: 1.5, wipe: 1.5, dust: 1.2, poke: 1, window: 0.8, pantry: 0.3, knit: 1.2 };
      const ha = vil.clock?.st?.ha ?? 0, k = dir.stage, soon = vil.serveNext - vil.t, last = lastServe();
      if (ha < -45) { W.cook += 3; W.sweep += 2; }
      else if (ha < 15) { W.bake += 2.5; W.wash += 1; }
      else if (ha < 60) { W.wipe += 1.5; W.dust += 1; W.window += 1; }
      else { W.cook += 3; W.poke += 2; }
      W.poke += vil.fireNeed?.() ?? 0;   // (the fire wants tending: out, embers, low on logs — shared/village-building-run.js)
      if (soon < 180) { if (k === 3) W.bake += 8; else if (MEAL[k]) W.cook += 8; else { W.wipe += 2; W.wash += 1; } }
      if (k === 0 && !dir.job && dir.next < 150 && !vil.house.pie) W.bake += 6;
      if (last && vil.t - last.t < 150) W.wash += 5;
      // her knitting by the window: of an evening, on a wet or cold day, and whenever there's a commission on her needles
      { const T = weather?.st?.temp; if (ha >= 60) W.knit += 2.5; if (wet()) W.knit += 2; if (T != null && T < 50) W.knit += 1.5; if (host.knitJob?.() || kn.request) W.knit += 4; if (vil.rt - (vil.knitAt ?? -1e9) < 60) W.knit = 0; }
      return W;
    }
    vil.choreWeights = choreWeights;
    function* momInside(dur) {
      // busy indoors, and seen to be: a rotation of real chores at their places in the kitchen (momChore), walking between
      // them across the floor. All of it is her real position, so the kitchen window shows her exactly where she is, and
      // when she's wanted outside she puts down what she has and walks to the door from there.
      if (!mom.inside) yield* goIn(mom);
      const H = vil.house, I = L.indoor;
      if (UPSTAIRS.has(H.inside.mom)) { mom.x = I.stairs; mom.y = I.yAt(0.9); }
      H.inside.mom = null; H.momWindow = null;
      mom.safe = true; mom.held = null;
      const t0 = vil.t, stop = () => vil.t - t0 > dur || pendingFor(mom);
      const C = momChore(stop);
      let last = null;
      try {
        while (!stop()) {
          const opts = Object.entries(choreWeights()).filter(([k]) => k !== last), tot = opts.reduce((a, [, w]) => a + w, 0); let r = Math.random() * tot, k = opts[0][0];
          for (const [kk, w] of opts) { r -= w; if (r <= 0) { k = kk; break; } }
          last = k;
          if (k === "knit") { vil.knitAt = vil.rt; vil.knitGap = rnd(150, 240); yield* momKnit({ inside: true }); if (!mom.inside) break; continue; }   // (a finished gift takes her out to Pip)
          yield* C[k](); mom.held = null; if (!stop()) { setAct(mom, "stand"); yield 0.4; }
        }
      } finally { if (CHORE_TOOLS.includes(mom.held) || mom.held === "pie") mom.held = null; }
      mom.safe = false;
    }
    vil.debugKnit = (inside = true) => { mom.pending = () => momKnit({ inside }); return "Mom will knit " + (inside ? "by the window" : "on the porch"); };   // (testing)
    vil.momChores = (k) => { if (!mom.inside) return false; const st = () => false; mom.pending = null; assign(mom, (function* () { mom.safe = true; yield* momChore(st)[k](); mom.held = null; setAct(mom, "stand"); })(), "life"); return true; };   // (testing: one chore now)
    const themeOn = () => (vil.flags.banjo && stageS.name === "banjo" && (vil.tune ?? "theme") === "theme") || (vil.flags.theme && stageS.name === "theme");
    function* momJigIfBanjo(holding) {
      if (!themeOn() || vil.flags.jig || !mom.visible || (mom.sceneBy && mom.sceneBy !== stageS.name)) return;
      const sc = stageS.name; vil.flags.jig = true; mom.sceneBy = sc; stageS.cast.add("mom");
      try {
      // she dances with whatever's in her hands (the broom, the can, the basket, her knitting…), then laughs with GrandPip
      mom.dir = dirOf(gp.x - mom.x, gp.y - mom.y);
      say("mom", sc === "theme" ? pick(["Ooh, our tune!", "Hm-hm-hmm, la-la!"]) : pick(["Ooh, I love this one!", "Play it, Pa!"]), "happy");
      setAct(mom, "jig"); mom.face = "happy"; mom.danceBase = "S";
      yield () => !themeOn();
      yield (dt) => vil.flags.laughNow || !vil.flags.jig || true;
      if (sc === "banjo") { setAct(mom, "clap"); mom.face = "laugh"; say("mom", "Yay! Bravo, Pa!", "happy", 2.2); yield 2.1; }
      setAct(mom, "laugh"); mom.face = "laugh"; audio?.laugh("mom", { ...mom, n: 5 }); yield 2.4;
      mom.face = "smile";
      } finally { if (mom.sceneBy === sc) mom.sceneBy = null; }
    }
    function* momSweep() {
      log("Mom sweeps the porch");
      yield* comeOut(mom);
      yield* moveTo(mom, broom.x - 4 * s, broom.y + 2 * s); broom.visible = false; mom.held = "broom"; yield 0.4;
      const spots = [[L.porch.x0 + 14 * s, L.porch.y1 - 9 * s], [L.chair.x + 28 * s, L.porch.y1 - 6 * s], [L.door.x + 4 * s, L.porch.y0 + 12 * s], [L.window.x - 10 * s, L.porch.y1 - 8 * s], [L.window.x + 16 * s, L.porch.y1 - 6 * s]].map(([x, y]) => ({ x, y }));
      for (const p of spots) {
        if (vil.flags.banjo) yield* momJigIfBanjo("broom");
        yield* moveTo(mom, p.x, p.y);
        mom.dir = pick(["SE", "SW", "S"]); setAct(mom, "sweep"); mom.face = "smile";
        let t = 0, sw = 0; const d = rnd(2.4, 3.6);
        if (Math.random() < 0.4) say("mom", pick(["La-la-laa…", "Hm-hmm-hmm…", "Dum-di-dum…"]), "happy", 2);
        yield (dt) => { t += dt; sw -= dt; if (sw <= 0) { sfx("swish", mom); fx("dust", { x: mom.x + rnd(-4, 8) * s, y: mom.y + 4 * s, z: mom.z, vx: rnd(-10, 25) * s, vy: rnd(4, 14) * s, vz: rnd(4, 12) * s, life: 0.7, s: 1, drag: 2 }); sw = 0.45; } return t > d || vil.flags.banjo && !vil.flags.jig; };
      }
      mom.dir = "S"; yield* sigh(mom, "happy"); yield* momMannerism();
      yield* moveTo(mom, L.broomSpot.x - 4 * s, L.broomSpot.y + 2 * s); mom.held = null; broom.visible = true;
      if (vil.flags.banjo) yield* momJigIfBanjo(null);
      yield* goIn(mom);
    }
    function* momWater() {
      log("Mom waters the flowers");
      if (mom.inside) yield* comeOut(mom);
      yield* moveTo(mom, can.x - 6 * s, can.y + 1 * s); mom.dir = "E"; yield 0.4; can.visible = false; mom.held = "can";
      yield* moveTo(mom, L.gardenFront.x - 8 * s, L.gardenFront.y);
      if (vil.flags.banjo) yield* momJigIfBanjo("can");
      mom.dir = "NE"; setAct(mom, "water"); mom.face = "smile";
      let t = 0, tr = 0;
      yield (dt) => {
        t += dt; tr -= dt;
        if (tr <= 0) { sfx("trickle", mom); tr = 0.8; }
        if (Math.random() < dt * 14) fx("drop", { x: mom.x + rnd(9, 14) * s, y: mom.y - rnd(2, 8) * s, z: 14 * s, vx: rnd(4, 16) * s, vz: rnd(0, 10) * s, grav: 220 * s, life: 0.6 });
        vil.house.flowers = Math.min(1, vil.house.flowers + dt * 0.3);
        if (Math.random() < dt * 2) fx("sparkle", { x: rnd(L.garden.x0, L.garden.x1), y: rnd(L.garden.y0, L.garden.y1), z: rnd(4, 10) * s, vz: 6 * s, life: 0.6 });
        return t > 5;
      };
      if (vil.flags.banjo) yield* momJigIfBanjo("can");
      yield* sigh(mom, "happy");
      yield* moveTo(mom, L.canSpot.x - 6 * s, L.canSpot.y + 1 * s); mom.held = null; can.visible = true; yield 0.3;
      yield* goIn(mom);
    }
    // hands on her apron, a wipe of the brow, a hum: little bits of a busy, happy worker
    function* momMannerism() {
      const a = pick(["wipeBrow", "dustHands", "dustHands"]); setAct(mom, a, 1.4); mom.face = "smile";
      if (a === "wipeBrow") { sfx("sighMom", mom); if (Math.random() < 0.4) say("mom", pick(["Whew!", "There we go.", "That's done!"]), "happy", 1.4); }
      yield 1.4; setAct(mom, "stand");
    }
    // (creator C27: the quilt and the laundry can also be played from their data versions, assets/cutscenes/mg_quilt.json
    // and mg_laundry.json, behind the dev switch localStorage "pip-dev-scenes" (code, the default · data · shadow):
    // shared/village-scene-moments.js. With it on code (or that file not loaded) the code below is all that runs)
    function* momQuilt() { const M = V.SceneMoments; if (M?.active?.("quilt")) return yield* M.run(vil, "quilt", momQuiltCode); yield* momQuiltCode(); }
    function* momQuiltCode() {
      // she tiptoes out with the quilt and tucks it over GrandPip's lap, then gives his shoulder a pat
      log("Mom tucks a quilt over GrandPip");
      { let w = 0; yield (dt) => (w += dt) > 4 || (gp.seated && gp.act === "doze"); }
      if (!gp.seated || gp.act !== "doze") return;
      yield* comeOut(mom); mom.held = "quilt";
      yield* moveTo(mom, L.chairSeat.x + 19 * s, L.chairSeat.y + 4 * s, { act: "tiptoe", speed: 14 * s }); mom.dir = "W";
      setAct(mom, "tuck", 2.0); yield 1.0; mom.held = null; vil.house.quilt = true; yield 1.0;
      fx("heart", { x: mom.x, y: mom.y, z: 48 * s, vz: 8 * s, life: 1.4, s: 2 }); sfx("heart", mom); mom.face = "happy";
      say("mom", pick(["Sleep tight, Pa.", "There you go.", "Sweet dreams, old man."]), "happy", 2); yield 2;
      yield* goIn(mom);
    }
    function* momLaundry() { const M = V.SceneMoments; if (M?.active?.("laundry")) return yield* M.run(vil, "laundry", momLaundryCode); yield* momLaundryCode(); }
    // a fresh wash on the line (if it's empty, or all hung and a coin comes up heads): a few things, pinned one by one
    function laundryFresh() {
      if (!vil.laundry.length || vil.laundry.every((l) => l.hung >= 1) && Math.random() < 0.5) {
        vil.laundry = []; const kinds = ["sheet", "shirt", "apron", "sheet", "socks"]; const cols = ["#f6f2e8", "#9cc0e8", "#ffffff", "#f2d2dc", "#e8c88a"];
        const n = 4 + Math.floor(Math.random() * 2);
        for (let i = 0; i < n; i++) vil.laundry.push({ x: L.line.x0 + (i + 0.6) * (L.line.x1 - L.line.x0) / (n + 0.2), kind: kinds[i % kinds.length], col: cols[i % cols.length], hung: 0 });
      }
    }
    function* momLaundryCode() {
      log("Mom hangs the laundry");
      yield* comeOut(mom); mom.held = "basket"; sfx("basket", mom);
      yield* moveTo(mom, L.line.x0 + 8 * s, L.line.y + 6 * s);
      laundryFresh();
      vil.basket.x = mom.x - 6 * s; vil.basket.y = mom.y + 2 * s; vil.basket.visible = true; mom.held = null;
      for (const l of vil.laundry) {
        if (l.hung >= 1) continue;
        yield* moveTo(mom, l.x, L.line.y + 5 * s); mom.dir = "N";
        setAct(mom, "hang", 1.6); if (Math.random() < 0.35) say("mom", pick(["La-la-laa…", "Hm-hmm…", "Smells like sunshine!"]), "happy", 1.6);
        let t = 0; yield (dt) => { t += dt; l.hung = Math.min(1, t / 1.4); return t > 1.6; };
        if (vil.flags.banjo) yield* momJigIfBanjo(null);
      }
      yield* momMannerism();
      mom.dir = "S"; yield* sigh(mom, "happy");
      yield* moveTo(mom, vil.basket.x + 6 * s, vil.basket.y - 2 * s); vil.basket.visible = false; mom.held = "basket"; sfx("basket", mom);
      yield* goIn(mom); mom.held = null;
    }
    function* momFeed() {
      log("Mom feeds the animals");
      yield* comeOut(mom); mom.held = "scoop";
      // everybody comes running at the sound of the scoop
      const call = say("mom", pick(["Suppertime, babies!", "Here, kitties! Biscuit!", "Who's hungry?"]), "happy", 2);
      for (const [a, i] of [[dog, 0], [patches, 1]]) if (a.visible && a.safe && !a.pending) a.pending = function* () {
        // (they come running and sit a little way back, a bit to the side, till she's poured and stepped away; then in)
        const b = vil.bowls[i], side = b.x >= vil.bowls.reduce((q, w) => q + w.x, 0) / vil.bowls.length ? 1 : -1;
        yield 0.4 + i * 0.5; yield* moveTo(a, b.x + side * 6 * s, b.y + 14 * s, { act: a === dog ? "run" : "trot", speed: (a === dog ? 60 : 44) * s });
        a.dir = "N"; setAct(a, "sit"); a.face = "happy"; a.wag = 2; if (a !== dog) voice(a, "meow");
        yield* waitUntil(() => b.food > 0.5 && Math.hypot(mom.x - b.x, (mom.y - b.y) * 1.5) > 15 * s, 15);
        yield* moveTo(a, b.x, b.y + 5 * s, { act: "walk", speed: 20 * s }); a.dir = "N";
        setAct(a, "eat"); let t = 0, c = 0; yield (dt) => { t += dt; c -= dt; if (c <= 0) { if (a === dog) { sfx("petMunch", a); c = rnd(0.3, 0.5); } else { sfx("petMunch", { x: a.x, y: a.y, k: 0.55, rate: 1.35 }); c = rnd(0.45, 0.8); } } b.food = Math.max(0, b.food - dt * 0.12); return t > rnd(5, 7); };
        setAct(a, "lick", 1); sfx("petLap", a === dog ? a : { x: a.x, y: a.y, k: 0.55, rate: 1.3 }); yield 1;   // (a lap of water to finish)
        if (a === dog) { setAct(dog, "love", 1.4); love(dog, 26 * s); yield 1.4; } else yield* catWash(a);
      };
      for (const b of vil.bowls) {
        yield* moveTo(mom, b.x + 9 * s, b.y + 2 * s); mom.dir = "W";
        setAct(mom, "pour", 1.2); yield 0.5; b.food = 1; yield 0.7;   // (the pour's own kibble rattle plays with the act)
      }
      // (then a step back to watch them eat: not standing over the bowls, right on top of them)
      { const bx = vil.bowls.reduce((a, b) => a + b.x, 0) / vil.bowls.length, by = Math.max(...vil.bowls.map((b) => b.y)); yield* moveTo(mom, bx, by + 20 * s, { face: "N" }); }
      setAct(mom, "watch"); mom.face = "happy"; yield 2.5;
      say("mom", pick(["Eat up, now.", "Good babies.", "There's plenty!"]), "happy", 1.8);
      yield* momMannerism();
      mom.held = null; yield* goIn(mom);
    }
    // where she knits: indoors in her rocker by the big window (her sewing corner, L.indoor.rocker) more often when it's
    // wet, cold or evening, or when she has a commission on her needles; else out on the porch (o.inside forces it)
    const momKnitInside = () => { const ha = vil.clock?.st?.ha ?? 0, T = weather?.st?.temp; let k = 0.3; if (wet()) k += 0.55; if (T != null && T < 50) k += 0.3; if (ha > 60) k += 0.35; if (host.knitJob?.() || kn.request) k += 0.25; if (vil.pipInRocker) k = 1; return Math.random() < Math.min(0.95, k); };
    const backIn = function* () { if (!mom.inside) yield* goIn(mom); };
    function* momKnit(o = {}) {
      const inside = o.inside ?? momKnitInside();
      log(inside ? "Mom knits by the window" : "Mom knits on the porch");
      if (inside) {
        // in to her sewing corner: her rocker by the big window, the yarn basket on the sewing table beside it
        if (!mom.inside) yield* goIn(mom);
        if (UPSTAIRS.has(vil.house.inside.mom)) { mom.x = L.indoor.stairs; mom.y = L.indoor.yAt(0.9); }
        vil.house.inside.mom = null; vil.house.momWindow = null;
        yield* moveIn(mom, L.indoor.rocker, { face: "S" });
      } else { yield* comeOut(mom); mom.held = "basket"; sfx("basket", mom); }
      if (!inside && vil.pipInRocker) {
        yield* moveTo(mom, L.momChair.x - 20 * s, L.momChair.y + 9 * s); mom.dir = "E";
        say("mom", pick(["Well, look who's in my rocker!", "Comfy, sweetie? Mama needs her chair in a bit.", "Ooh, warming it up for me?"]), "happy", 2.4);
        let waited = 0; yield (dt) => { waited += dt; return !vil.pipInRocker || waited > 20; };
        if (vil.pipInRocker) { say("mom", pick(["All right, you keep it. I'll knit later.", "It suits you! I'll knit after a while."]), "smile", 2.2); mom.held = null; yield* goIn(mom); return; }
      }
      if (!inside) {
        vil.momWantsChair = true;
        yield* moveTo(mom, L.momChair.x - 2 * s, L.momChair.y + 6 * s); mom.dir = "S"; mom.navAllow = "chair"; mom.x = L.momChair.x; mom.y = L.momChair.y + 1 * s;
      }
      setAct(mom, "sitDown", 1.2); yield 1.2; mom.seated = true; mom.held = "knitting"; vil.knit.item = "blanket"; vil.knit.yarnInBasket = true; vil.knit.inside = inside;
      say("mom", pick(["Now, where was I…", "Knit one, purl two…", "Hm-hmm-hmm…"]), "happy", 2);
      setAct(mom, "knit"); mom.face = "smile"; vil.chair2.amp = 0.5;
      let t = 0, click = 0, thief = !inside && Math.random() < 0.65 ? rnd(5, 12) : 1e9, stolen = false;
      // a commission or a surprise of her own (tailoring.js): she works on it a good while (it keeps going in the background
      // when she gets up, at a slower pace), and stops early if it's finished
      const job0 = host.knitJob?.() ?? null;
      const dur = job0 ? Math.min(Math.max(8, job0.left / 1.6 + 2), rnd(45, 75)) : kn.request ? rnd(14, 18) : rnd(20, 30);
      if (job0) say("mom", job0.line ?? "Now, where was I…", "happy", 2.2);
      else if (kn.request) say("mom", "Now, for Pip's " + (root.Village?.Knit?.FIXED?.[kn.request]?.name.toLowerCase() ?? kn.request) + "…", "happy", 2);
      // a piece for Pip comes in a collectible color and style (shared/knit-colors.js), on her needles from the start
      const knitRoll = (b) => root.Village?.Knit?.roll?.(b, host.knitHave?.()) ?? null;
      // (her unasked gift's kind: fair turns across every garment she knits, host.knitPick / tailoring.js; decided here, once)
      const giftBase = !job0 && !kn.request && (kn.sessions + 1) % 3 === 0 ? host.knitPick?.() ?? GARMENTS.find((g) => !kn.made.includes(g)) ?? pick(GARMENTS) : null;
      { const gb = kn.request ?? giftBase; vil.knit.variant = gb ? knitRoll(gb) : null; }
      if (job0) vil.knit.variant = job0.variant ?? null;
      yield (dt) => {
        t += dt; click -= dt; if (click <= 0 && !stolen) { if (inside) sfxIn("tap", 0.18); else sfx("tap", mom); click = rnd(0.28, 0.4); }
        if (job0) vil.knit.progress = host.knitJob?.()?.progress ?? 1;
        else if (!stolen) vil.knit.progress = Math.min(1, vil.knit.progress + dt / 90);
        if (Math.random() < dt * 0.05 && !stolen) say("mom", pick(["La-la-laa…", "This'll be so cozy.", "Hm-hm-hmm…"]), "happy", 1.6);
        // a cat sneaks up and steals the ball of yarn right out of her basket (about two knitting sessions in three)
        if (t > thief && !stolen) { const c = pick(CATS.filter((k) => k !== soot && k.safe && k.visible && !k.perch)); if (c) { stolen = true; c.interrupt = catThief(c); } else thief = t + 3; }   // (no cat free just now: try again in a moment)
        return t > dur || pendingFor(mom) || vil.flags.yarnBack || Boolean(job0 && host.knitJob?.() !== job0);
      };
      vil.flags.yarnBack = false;
      setAct(mom, "standUp", 1.0); yield 1.0; mom.seated = false; vil.knit.inside = false;
      if (inside) mom.held = null; else { vil.chair2.amp = 0; mom.held = "basket"; sfx("basket", mom); vil.momWantsChair = false; }
      // now and then a spare ball tumbles out of her basket and down the steps: that one's Pip's (o.spare: never fetched back)
      if (!inside && vil.knit.yarnInBasket !== false && host.spawn && Math.random() < 0.45 && !(host.find?.("yarn") ?? []).length) {
        const y = host.spawn("yarn", L.stepBot.x + rnd(-3, 3) * s, L.stepBot.y + 3 * s, { z: 0, string: 0.25, spare: true, title: "Ball of yarn" });
        y.vx = rnd(-12, 12) * s; y.vy = rnd(26, 36) * s; y.rolling = true; sfx("tap", y);
        say("mom", pick(["Oops! Pip, you can have that one.", "Oh! There goes a spare. Keep it, sweetie!", "That one's yours, Pip, if you want it."]), "happy", 2.2); yield 1.2;
      }
      kn.sessions += 1; vil.knit.sessions = kn.sessions;
      // (a commission: done or not, it's tailoring's; when it's finished she holds it up as soon as Pip's near)
      if (job0) { saveKnit(); vil.knit.progress = 0; vil.knit.variant = null; vil.knit.item = null; if (host.knitJob?.() === job0) say("mom", pick(["I'll keep at it, sweetie. It's a big one!", "Not done yet… my hands need a rest.", "A little more later, sweetie!"]), "happy", 2.2); if (!mom.pending) yield* backIn(); return; }
      // something Pip asked for, or every third time she sits down to knit, something for Pip
      if (kn.request || kn.sessions % 3 === 0) {
        const next = kn.request ?? giftBase ?? host.knitPick?.() ?? GARMENTS.find((g) => !kn.made.includes(g)) ?? pick(GARMENTS);
        const vv = vil.knit.variant && root.Village?.Knit?.parse?.(vil.knit.variant)?.base === next ? vil.knit.variant : knitRoll(next);
        kn.request = null; vil.knit.variant = null; host.knitDone?.(next, vv);
        if (!kn.made.includes(next)) kn.made.push(next); saveKnit();
        vil.knit.progress = 0; vil.knit.item = null;
        if (mom.inside && !host.pipInside?.()) yield* comeOut(mom);   // (out to the porch's edge to hold it up; he's indoors: the kitchen table)
        yield* knitGift(next, vv);
      } else { saveKnit(); yield* backIn(); }
    }
    // the gift: to the porch's edge, holding it up, "Pip! Come try this on!" — then the try-on
    // opts (tailoring.js, a finished commission or surprise waiting in her basket): name, calls (what she calls out),
    // thing (not wearable: no try-on), onTaken() (before he gets it), onKept() (he didn't come: it stays in her basket)
    const HELD_AS = { cardigan: "sweater", vest: "sweater" };   // (held up like a sweater, in its own colours)
    function* knitGift(kind, variant = null, opts = {}) {
      const piece = variant ?? kind, what = opts.name ?? (variant ? (root.Village?.Knit?.name?.(variant) ?? kind).toLowerCase() : kind);
      log("Mom made Pip a " + kind); vil.flags.scene = "gift";
      mom.held = HELD_AS[kind] ?? root.Village?.Equip?.heldAs?.(kind) ?? kind; mom.heldVariant = variant;   // (a piece from data: held up like the knit of its shape, creator C12)
      const giftLabel = opts.name ? (opts.thing ? `Take the ${opts.name}` : `Try on the ${opts.name}`) : `Try on the ${what}`;
      if (host.pipInside?.()) {
        // (he's indoors: she brings it to the kitchen table and holds it up there, beside his place)
        const lines = opts.calls ?? [`Pip! I made you a ${what}! Come and see, sweetie!`, `Pip, sweetie! A ${what}, just for you! I'm in the kitchen!`];
        const keep = { held: mom.held, v: variant };
        if (!(yield* serveAtTable("clothes", kind, lines, giftLabel))) {
          mom.held = null; mom.heldVariant = null;
          if (opts.onKept) { say("mom", pick(["I'll keep it in my basket for you, sweetie.", "It'll be in my basket when you want it!"]), "happy"); opts.onKept(); yield 1.4; vil.flags.scene = null; return; }
          say("mom", "I'll save it for you, sweetie.", "happy"); host.giveClothes?.(piece, false); yield 1.4; vil.flags.scene = null; return;
        }
        mom.held = keep.held; mom.heldVariant = keep.v; setAct(mom, "hold"); yield 0.4;
      } else {
      yield* moveTo(mom, L.porchEdge.x, L.porchEdge.y); mom.dir = "S";
      offer = { kind: "clothes", item: kind, variant, taken: false, label: opts.name ? (opts.thing ? `Take the ${opts.name}` : `Try on the ${opts.name}`) : null }; vil.flags.offerTaken = null;
      let t = 0, c = 0, nCall = 0; setAct(mom, "hold");
      yield (dt) => { t += dt; c -= dt; if (c <= 0) { say("mom", opts.calls?.[nCall] ?? pick(opts.calls ?? [`Piiip! I made you a ${what}!`, "Pip! Come try this on!", `Pip, sweetie! A ${what}, just for you!`]), "happy", 2.6); nCall++; c = 6; } return vil.flags.offerTaken || t > (opts.onKept ? 30 : 120); };
      if (!vil.flags.offerTaken && opts.onKept) { offer = null; say("mom", pick(["I'll keep it in my basket for you, sweetie.", "It'll be in my basket when you want it!"]), "happy"); opts.onKept(); yield 1.4; mom.held = null; mom.heldVariant = null; yield* goIn(mom); vil.flags.scene = null; return; }
      if (!vil.flags.offerTaken) { offer = null; say("mom", "I'll save it for you, sweetie.", "happy"); host.giveClothes?.(piece, false); yield 1.4; mom.held = null; mom.heldVariant = null; yield* goIn(mom); vil.flags.scene = null; return; }
      }
      // the try-on: Pip looks at it, puts it on, looks himself over (not so sure…), Mom beams, he gives in with a grin
      setAct(mom, "give", 0.6); yield 0.5; mom.held = null;
      const p = host.pipWorld?.() ?? host.pip();   // (where he really is: indoors, at the table)
      mom.heldVariant = null;
      opts.onTaken?.();
      if (opts.thing) {   // (a keepsake, a toy, a gift for someone: into his satchel, no try-on)
        host.pipSay?.(pick(["Whoa! Thanks, Mom!", "For me?! Wow!", "Hee hee! I love it!"]), "excited");
        fx("heart", { x: mom.x, y: mom.y, z: 48 * s, vz: 10 * s, life: 1.4, s: 2 }); sfx("heart", mom);
        yield 1.6; setAct(mom, "laugh"); audio?.laugh("mom", mom); yield 1.6;
        offer = null; vil.flags.scene = null; setAct(mom, "stand"); yield* goIn(mom); return;
      }
      host.pipDo("tryOn", { item: piece });
      host.giveClothes?.(piece, true);
      yield 1.6; setAct(mom, "proud"); mom.face = "happy"; say("mom", pick(["Oh, look at you! It fits perfectly!", "Ohh, you look so handsome!", "I'm so proud of you, sweetie!"]), "happy", 2.6);
      fx("heart", { x: mom.x, y: mom.y, z: 48 * s, vz: 10 * s, life: 1.4, s: 2 }); sfx("heart", mom);
      // (a Moonsteel piece, shared/knit-colors.js FIXED: no grumbling, he's a knight now)
      const steel = Boolean(root.Village?.Knit?.FIXED?.[kind]);
      yield 1.6; host.pipSay?.(steel ? pick(["Whoa… it's so SHINY!", "It's light as a feather!", "Is this… real armor?!"]) : pick(["Do I have to…?", "It's… a little itchy.", "Mo-om…"]), steel ? "excited" : "sad");
      yield 1.6; say("mom", steel ? pick(["Strong as a castle wall, soft as a lamb.", "Moonsteel never rusts, sweetie.", "My brave little knight!"]) : pick(["Just for me? Please?", "It'll keep you warm!", "For your mama?"]), "happy", 2);
      yield 1.6; host.pipSay?.(steel ? pick(["I'm a real knight! Thanks, Mom!", "Sir Pip of the Homestead!", "Best. Mom. EVER!"]) : pick(["…Okay. I kinda like it.", "Fine… it IS cozy.", "Okay, okay! Thanks, Mom!"]), "happy");
      yield 0.8; for (let i = 0; i < 4; i++) fx("heart", { x: p.x + rnd(-6, 6) * s, y: p.y, z: 44 * s, vz: 12 * s, life: 1.2 });
      setAct(mom, "laugh"); audio?.laugh("mom", mom); yield 1.8;
      offer = null; vil.flags.scene = null; setAct(mom, "stand"); yield* goIn(mom);
    }
    function* momChat() {
      if (!gp.seated || gp.act === "doze" || gp.act === "banjo") return yield* momWave();
      log("Mom and GrandPip chat"); gp.songs = 0;
      yield* comeOut(mom);
      yield* moveTo(mom, L.chairSeat.x + 26 * s, L.chairSeat.y + 2 * s); mom.dir = "W";
      const lines = [["mom", "Lovely day, Pa."], ["grandpip", "Mm. Finest kind."], ["mom", "Supper's chicken tonight."], ["grandpip", "Heh heh! Good."], ["mom", "Don't you go sneakin' any!"], ["grandpip", "Who, me?"]];
      for (const [w, l] of lines.slice(0, Math.random() < 0.5 ? 4 : 6)) { const n = vil.npcs[w]; setAct(n, n === gp ? "talk" : "talk"); if (n === gp) gp.seated = true; say(w, l, "happy"); yield 2.2; }
      setAct(mom, "laugh"); mom.face = "laugh"; setAct(gp, "laugh"); gp.face = "laugh"; audio?.laugh("mom", mom); audio?.laugh("grandpip", gp); yield 2;
      mom.face = "smile"; gp.face = "smile"; setAct(gp, "sit");
      yield* goIn(mom);
    }
    function* momWave() {
      yield* comeOut(mom);
      setAct(mom, "wave"); mom.face = "smile"; say("mom", pick(["Hi, sweetie!", "Having fun, Pip?", "Don't get too muddy!"]), "happy"); yield 2.2;
      yield* goIn(mom);
    }
    // the runaway ball of yarn: a cat stole it out of her basket (catThief: o.fromMom) and it has lain out in the yard
    // about 3 minutes with nobody picking it up, so Mom comes out for it: a puzzled look round, a bend, into her apron
    // pocket (its trailing string wound up first), and back inside; it's back in her basket. (A spare she let Pip have,
    // o.spare, is never fetched.) If Pip grabs it first, she's glad and goes back in.
    const strayYarn = () => (host.find?.("yarn") ?? []).find((o) => o.fromMom && !o.spare && !o.held);
    function* momFetchYarn() {
      const y = strayYarn(); if (!y || vil.house.night || vil.flags.bed) return;
      log("Mom fetches her runaway yarn");
      const gone = () => y.held || !(host.find?.("yarn") ?? []).includes(y);
      const glad = function* () {
        setAct(mom, "stand"); const p = host.pip(); mom.dir = dirOf(p.x - mom.x, p.y - mom.y); mom.face = "happy";
        say("mom", pick(["Oh! You found it, sweetie.", "Oh, you've got it! Thank you, Pip.", "There it is! Good eyes, sweetie."]), "happy", 2.2); yield 2;
        yield* goIn(mom);
      };
      yield* comeOut(mom); mom.held = null;
      if (gone()) { yield* glad(); return; }
      // out into the yard (a leg at a time, so she notices if Pip picks it up)
      yield* moveTo(mom, L.stepBot.x, L.stepBot.y + 4 * s);
      for (let i = 0; i < 30 && !gone(); i++) {
        const dx = y.x + 7 * s - mom.x, dy = y.y + 2 * s - mom.y, d = Math.hypot(dx, dy); if (d < 3 * s) break;
        const k = Math.min(1, 22 * s / d); yield* moveTo(mom, mom.x + dx * k, mom.y + dy * k);
      }
      if (gone()) { yield* glad(); return; }
      // a puzzled look round: hands on hips, a head shake, this way, that way
      mom.dir = "W"; setAct(mom, "watch"); mom.face = "surprised";
      say("mom", pick(["Now how did you get all the way out here?", "My yarn?! What in the world…", "Those cats, I swear…"]), "surprised", 2.4);
      for (const d of ["W", "SW", "E", "W"]) { mom.dir = d; yield 0.7; if (gone()) { yield* glad(); return; } }
      // bend, wind up the string, pick it up, into the apron pocket
      setAct(mom, "pour", 1.4); mom.held = null; mom.face = "smile";
      let t = 0; yield (dt) => { t += dt; y.string = Math.max(0, (y.string ?? 0) - dt * 1.2); return t > 0.8 || gone(); };
      if (gone()) { yield* glad(); return; }
      host.remove?.(y); sfx("pop", mom); yield 0.6;
      setAct(mom, "dustHands", 1.4); sfx("pat", mom); yield 1.4;   // (patting it into her apron pocket)
      vil.knit.yarnInBasket = true; vil.flags.yarnBack = true;
      if (Math.random() < 0.6) say("mom", pick(["Back in the basket with you.", "Hm-hm. Silly kitties.", "There we are."]), "happy", 1.8);
      yield* goIn(mom);
      vil.flags.yarnBack = false;
    }
    vil.strayYarn = strayYarn;
    // (every frame: how long the stolen ball has lain still out there; at ~3 minutes, Mom comes for it)
    function tickStrayYarn() {
      const y = strayYarn();
      if (!y) return;
      if (y.rolling) { y.restAt = null; return; }
      y.restAt ??= vil.t;
      if (vil.t - y.restAt < 180 || mom.fetching || mom.pending || vil.house.night || vil.flags.bed) return;
      mom.fetching = true;
      mom.pending = function* () { try { yield* momFetchYarn(); } finally { mom.fetching = false; const z = strayYarn(); if (z) z.restAt = vil.t - 150; } };
    }
    function* momLife() {
      while (vil.flags.bed) yield 1;
      while (true) {
        if (vil.house.night) { mom.safe = true; yield 1; continue; }
        if (mom.pending) { const p = mom.pending; mom.pending = null; yield* p(); continue; }
        yield* momInside(rnd(10, 20));
        if (mom.pending || vil.house.night) continue;
        const r = Math.random();
        // knitting: whenever Pip has asked for something, and otherwise at least every few minutes (never forgotten)
        const knitDue = Boolean(kn.request) || Boolean(host.knitJob?.()) || vil.rt - (vil.knitAt ?? 0) > (vil.knitGap ??= rnd(150, 240));
        if ((r > 0.82 || knitDue) && !vil.flags.scene) { vil.knitAt = vil.rt; vil.knitGap = rnd(150, 240); yield* momKnit(); continue; }
        if (wet()) { if (r < 0.4) yield* momSweep(); else if (r < 0.6) yield* momFeed(); else if (r < 0.75) yield* momKnit(); else yield* momChat(); }
        else if (r < 0.22) yield* momSweep(); else if (r < 0.44) yield* momWater(); else if (r < 0.64) yield* momLaundry(); else if (r < 0.82) yield* momFeed(); else yield* momChat();
      }
    }
    mom.life = momLife;

    // ---------------------------------------------------------------------------------------------- Biscuit
    const yardPt = () => ({ x: rnd(L.yard.x0 + 10 * s, L.yard.x1), y: rnd(L.yard.y0 + 6 * s, L.yard.y1) });
    function callDog(gen) { if (dog.inside || !dog.visible || (dog.sceneBy && dog.sceneBy !== stageS.name)) return false; dog.pending = null; assign(dog, gen(), "called"); return true; }
    function* dogLife() {
      while (true) {
        dog.safe = true; dog.face = dog.act === "denNap" ? "sleep" : "neutral"; dog.wag = 0.4;
        if (vil.house.night || vil.flags.bed) { if (dog.den && dog.act !== "denNap") { setAct(dog, "denNap"); dog.face = "sleep"; } yield 1; continue; }   // (the night in his dog house)
        if (dog.inside || !dog.visible) { yield* comeOut(dog); continue; }     // (a routine cut short indoors: out the door properly)
        if (dog.pending) { const p = dog.pending; dog.pending = null; yield* p(); continue; }
        if (dog.follow > 0) { yield* denLeave(true); yield* dogFollow(); continue; }
        if (dog.den) {                                    // in his dog house: a rest, a nap, then out with a big stretch (on a wet day he mostly stays in)
          yield* denRest(wet() ? rnd(25, 40) : rnd(16, 28));
          if (!dog.pending && !(dog.follow > 0) && !vil.house.night && !vil.flags.bed && !(wet() && Math.random() < 0.6)) yield* denLeave();
          continue;
        }
        const r = Math.random();
        if (wet()) {   // rainy day: snug in his dog house (deep inside more often than not), or on the porch by GrandPip
          if (r < 0.7) { yield* denGoIn({ deep: Math.random() < 0.55 }); continue; }
          yield* moveTo(dog, L.chairSeat.x + 22 * s, L.chairSeat.y + 10 * s, { act: "trot" }); dog.dir = "SW"; yield* dogFlop(); yield* idleFor(rnd(10, 20)); if (Math.random() < 0.5) { sfx("sigh", dog); setAct(dog, "nap"); dog.face = "sleep"; yield* idleFor(rnd(15, 25)); dog.face = "neutral"; }
          continue;
        }
        if (gp.seated && !gp.inside && r < 0.18) {        // sit by GrandPip on the porch
          yield* moveTo(dog, L.chairSeat.x + 22 * s, L.chairSeat.y + 10 * s, { act: "trot" }); dog.dir = "SW"; setAct(dog, "sit"); dog.wag = 0.6;
          yield* idleFor(rnd(10, 20), () => gp.seated && gp.act !== "doze" && Math.random() < 0.01 ? (setAct(dog, "lie"), false) : false);
        } else if (r < 0.34) { const p = yardPt(); yield* moveTo(dog, p.x, p.y, { act: "trot" }); setAct(dog, pick(["sit", "stand", "sniff"])); yield* idleFor(rnd(2, 5)); if (Math.random() < 0.25) yield* act(dog, "playBow", 1.4); }
        else if (r < 0.46) yield* dogScent();
        else if (r < 0.54) { yield* moveTo(dog, L.garden.x0 + rnd(0, 30) * s, L.garden.y1 + 6 * s, { act: "trot" }); dog.dir = "N"; setAct(dog, "sniff"); yield* idleFor(rnd(2.5, 4)); if (Math.random() < 0.3) { setAct(dog, "bark", 0.5); voice(dog, "arf"); yield 0.5; } }
        else if (r < 0.64) yield* dogChase();
        else if (r < 0.72) { setAct(dog, "scratch"); let t = 0, sc = 0; yield (dt) => { t += dt; sc -= dt; if (sc <= 0) { sfx("scritch", dog); sc = 0.25; } return t > 2.2 || dog.pending; }; yield* dogShake(); }
        else if (r < 0.84) {                                  // flop down in the shade by the porch steps
          yield* moveTo(dog, L.stepBot.x + rnd(16, 30) * s, L.porch.y1 + rnd(8, 14) * s, { act: "trot" }); dog.dir = pick(["SW", "SE", "S"]);
          yield* dogFlop(); yield* idleFor(rnd(8, 16)); if (Math.random() < 0.5) { setAct(dog, "nap"); dog.face = "sleep"; yield* idleFor(rnd(10, 20)); dog.face = "neutral"; } yield* dogShake();
        }
        else yield* denGoIn();                            // a nap in his dog house (the loop above takes it from there)
      }
    }
    // ---- Biscuit's dog house (L.dogHouse). dog.den: null, "door" (lying in the doorway: head and front paws out, the rest
    // of him inside; drawn in front of the house) or "in" (right inside: both styles draw him only through the doorway, in
    // its shade). His acts in there: denLie (chin on his paws, watching), denNap (asleep: snores, an ear twitch now and then, a
    // sleepy tail thump: core plays the sounds and both styles show them on the same clock, actT: see tickSounds),
    // denPatted (head up for a pat), denStretch (the big front stretch out of the door)
    const DH = L.dogHouse;
    // walking straight in or out of the doorway (dog.den follows how far in he is)
    function* denWalk(y, dir, speed = 12 * s) {
      setAct(dog, "walk"); dog.dir = dir; dog.x = DH.x;
      yield (dt) => { const d = y - dog.y; if (Math.abs(d) <= speed * dt) dog.y = y; else dog.y += Math.sign(d) * speed * dt; dog.den = dog.y < DH.front - 1 * s ? "in" : dog.y < DH.front + 4 * s ? "door" : null; return dog.y === y; };
    }
    // in: over to the door (round the garden bed), a sniff at the doorway, in, a turn or two round on the blanket, and down
    // with a flop: mostly turned round in the doorway, head and paws out, chin on his paws; now and then (deep) right inside,
    // only his nose (or his tail) showing at the door
    function* denGoIn({ deep = Math.random() < 0.3 } = {}) {
      if (dog.den) return;
      log("Biscuit goes to his dog house");
      yield* moveTo(dog, DH.doorPt.x, DH.doorPt.y, { act: "trot" });
      dog.dir = "N"; setAct(dog, "sniff"); yield* idleFor(rnd(1.2, 2));
      if (dog.pending || dog.follow > 0) return;
      yield* denWalk(DH.inAt.y, "N", 14 * s);
      yield* circleAround(dog, 3 * s, 1 + (Math.random() < 0.5 ? 1 : 0), 1.1); dog.x = DH.x;
      if (deep) { dog.dir = Math.random() < 0.65 ? "S" : "N"; setAct(dog, "flop", 0.9); yield 0.9; }
      else { yield* denWalk(DH.lieAt.y, "S", 9 * s); setAct(dog, "flop", 0.9); yield 0.9; }
      setAct(dog, "denLie"); dog.face = "neutral";
    }
    // resting in it: awhile with his chin on his paws, then asleep
    function* denRest(nap = rnd(16, 28)) {
      if (dog.act !== "denNap") { setAct(dog, "denLie"); dog.face = "neutral"; yield* idleFor(rnd(3, 6)); if (dog.pending || dog.follow > 0 || vil.house.night) return; }
      setAct(dog, "denNap"); dog.face = "sleep"; yield* idleFor(nap);
    }
    // out: up into the doorway, the big front stretch, out, a good shake (quick: just out, when he's wanted elsewhere)
    function* denLeave(quick = false) {
      if (!dog.den) return;
      dog.face = "neutral";
      if (dog.den === "in" || Math.abs(dog.y - DH.lieAt.y) > 0.5 * s || dog.dir !== "S") yield* denWalk(DH.lieAt.y, "S", (quick ? 20 : 10) * s);
      if (!quick) { setAct(dog, "denStretch", 2.2); dog.face = "sleepy"; yield 2.2; dog.face = "neutral"; }
      yield* denWalk(DH.doorPt.y, "S", (quick ? 24 : 14) * s);
      dog.den = null;
      if (!quick) yield* dogShake();
    }
    // straight into it for the night (nightNow): asleep in the doorway or right inside
    function denPlace(where = Math.random() < 0.5 ? "door" : "in") {
      Object.assign(dog, { visible: true, inside: false, seated: false, x: DH.x, y: where === "door" ? DH.lieAt.y : DH.inAt.y, dir: "S", look: "S", den: where, face: "sleep" });
      setAct(dog, "denNap");
    }
    // (testing: send him to his dog house now, or out of it)
    vil.dogHouse = { goIn: (deep) => callDog(() => denGoIn({ deep: deep ?? Math.random() < 0.3 })), leave: () => callDog(() => denLeave()) };
    // turn round two or three times, then flop down with a big sigh
    function* dogFlop() {
      yield* circleAround(dog, 5 * s, 2 + (Math.random() < 0.5 ? 1 : 0), 1.0);
      setAct(dog, "flop", 0.9); yield 0.6; sfx("sigh", dog); yield 0.3; setAct(dog, "lie");
    }
    // the full-body shake: it starts at his head and rolls down to his tail, ears flapping
    function* dogShake() { setAct(dog, "shake", 1.0); sfx("shake", dog); yield 1.0; setAct(dog, "stand"); }
    // nose to the ground, following a scent along the fence (the hound in him)
    function* dogScent() {
      log("Biscuit follows a scent");
      const F = L.fence, pts = [{ x: F.x1 + 6 * s, y: F.yB + 6 * s }, { x: (F.x + F.x1) / 2, y: F.yB + 7 * s }, { x: F.x + 8 * s, y: F.yB + 7 * s }, { x: F.x + 8 * s, y: (F.y0 + F.y1) / 2 + 10 * s }];   // (clear of the rails and the clothesline post, for a hound's width)
      if (Math.random() < 0.5) pts.reverse();
      yield* moveTo(dog, pts[0].x, pts[0].y, { act: "trot" });
      for (const p of pts.slice(1)) {
        yield* moveTo(dog, p.x + rnd(-3, 3) * s, p.y + rnd(-2, 2) * s, { act: "sniffWalk", speed: 13 * s, wander: 0.6 });
        if (Math.random() < 0.5) { setAct(dog, "sniff"); sfx("sniff", dog); yield* idleFor(rnd(1.2, 2.4)); }
        if (dog.pending || dog.follow > 0) return;
      }
      if (Math.random() < 0.3) { dog.dir = "N"; setAct(dog, "howl", 2); voice(dog, "howl"); yield 2; } else { setAct(dog, "tilt"); yield 1.2; }
    }
    // walking a small circle on the spot (a cat or the dog before lying down)
    function* circleAround(n, r, laps, perLap) {
      const cx = n.x - r, cy = n.y; let a = 0; setAct(n, "circle");
      yield (dt) => { a += dt * Math.PI * 2 / perLap; const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.55; n.dir = dirOf(x - n.x, y - n.y); n.x = x; n.y = y; return a >= laps * Math.PI * 2 || Boolean(n.pending); };
    }
    // one frame's step toward something that moves (Pip, a butterfly, the other cat), round whatever's in the way
    // (vil.nav.toward: straight at it while the line is clear, else along a kept route). → how far off the next point was (0: there)
    function stepToward(n, x, y, sp, dt) {
      const w = vil.nav ? vil.nav.toward(n, x, y, vil.t) : { x, y }, dx = w.x - n.x, dy = w.y - n.y, d = Math.hypot(dx, dy);
      if (d < 0.05 * s) return 0;
      const st = Math.min(d, sp * dt); n.x += dx / d * st; n.y += dy / d * st; n.dir = dirOf(dx, dy);
      return d;
    }
    function* idleFor(d, every) { let t = 0; yield (dt) => { t += dt; every?.(); return t > d || Boolean(dog.pending) || dog.follow > 0 || vil.house.night; }; }
    function* dogChase() {
      const b = vil.critters.find((c) => c.kind === "butterfly");
      if (!b) return;
      log("Biscuit chases a butterfly"); dog.face = "happy"; dog.wag = 1.5;
      let t = 0, hop = 0;
      setAct(dog, "trot");
      yield (dt) => {
        t += dt; hop -= dt; const dx = b.x - dog.x, dy = b.y - dog.y, d = Math.hypot(dx, dy);
        if (hop > 0) return false;                                              // (a leap up at it: stays put)
        if (d > 6 * s) { const sp = d > 30 * s ? 46 : 30; stepToward(dog, clamp(b.x, L.yard.x0, L.yard.x1), clamp(b.y, L.yard.y0, L.yard.y1 + 30 * s), sp * s, dt); const a = sp > 40 ? "run" : "trot"; if (dog.act !== a) setAct(dog, a); }
        else { setAct(dog, "hop", 0.6); hop = 0.6; voice(dog, "yip"); }
        if (Math.random() < dt * 0.8) voice(dog, "yip");   // (the yard bounds the butterfly he heads for, above: no snapping him into it)
        return t > 5 || dog.pending;
      };
      setAct(dog, "sit"); voice(dog, "pant"); yield 1.5;
    }
    function* dogFollow() {
      dog.face = "happy"; dog.wag = 1.2;
      yield (dt) => {
        dog.follow -= dt; const p = host.pip(); const dx = p.x - dog.x, dy = p.y - dog.y, d = Math.hypot(dx, dy);
        const B = vil.L.bounds;
        // (to Pip, round things; never up on the porch after him: he waits below the rail, and from the porch he takes the steps)
        if (d > 18 * s && stepToward(dog, clamp(p.x, B.x0 + 8 * s, B.x1 - 8 * s), clamp(p.y, L.porch.y1 + 4 * s, B.y1 - 6 * s), (d > 50 * s ? 60 : 32) * s, dt)) { if (dog.act !== (d > 50 * s ? "run" : "trot")) setAct(dog, d > 50 * s ? "run" : "trot"); }
        else if (dog.act !== "sit") { setAct(dog, "sit"); dog.dir = dirOf(dx, dy); }
        dog.x = clamp(dog.x, B.x0 + 8 * s, B.x1 - 8 * s); dog.y = Math.min(dog.y, B.y1 - 6 * s);
        return dog.follow <= 0 || dog.pending || vil.house.night;
      };
      dog.follow = 0;
    }
    dog.life = dogLife;
    // ---- Biscuit and the wild rabbits (shared/village-wildlife.js decides WHEN, through the C52 behaviour rules on what
    // he perceives; this is HOW, in his own acts on his own job, so his look and the rest of his day stay as they were):
    // a happy dash at the rabbit (never catching it: it's quicker, and he pulls up short), a sniff where it vanished, a
    // puzzled tilt, then back to Pip. And Pip out past the yard (the back meadow, the back trail, the road): he trots
    // along to stay near him. Only from his everyday routine (awake, outdoors, out of his dog house, in no scene).
    const WILD_REST = new Set(["nap", "gnaw", "eat", "catch", "lick", "patted", "belly", "rollOver"]);   // (asleep, busy with a treat or a fuss: he stays put; lying awake, he's up)
    const dogFree = () => dog.visible && !dog.inside && !dog.den && !dog.sceneBy && !dog.held && !dog.attention && !vil.house.night && !vil.flags.bed && (dog.wild === "along" || (dog.jobName === "life" && dog.safe && !WILD_REST.has(dog.act)));
    function towardPip(dt, near, fast) {
      const p = host.pip(), B = L.bounds, d = Math.hypot(p.x - dog.x, p.y - dog.y);
      if (d <= near) return d;
      const ty = onPorch(p) ? L.porch.y1 + 4 * s : p.y;   // (never up on the porch after him, as when he follows)
      stepToward(dog, clamp(p.x + 10 * s, B.x0 + 8 * s, B.x1 - 8 * s), clamp(ty + 5 * s, B.y0 + 8 * s, B.y1 - 6 * s), (d > fast ? 46 : 30) * s, dt);
      const a = d > fast ? "run" : "trot"; if (dog.act !== a) setAct(dog, a);
      return d;
    }
    function* dogRabbit(get) {
      dog.wild = "chase";
      try {
        log("Biscuit chases a rabbit"); dog.face = "happy"; dog.wag = 1.6; voice(dog, "arf");
        const B = L.bounds; let t = 0, yip = 0.8;
        yield (dt) => {
          t += dt; yip -= dt; const r = get(), p = host.pip();
          if (!r || p.inside) return true;
          if (Math.hypot(r.x - dog.x, r.y - dog.y) < 14 * s || Math.hypot(p.x - dog.x, p.y - dog.y) > 130 * s) return true;   // (pulled up short; never far from Pip)
          stepToward(dog, clamp(r.x, B.x0 + 8 * s, B.x1 - 8 * s), clamp(r.y, L.road.y0 + 4 * s, B.y1 - 6 * s), 40 * s, dt);   // (not past the road: the rabbit goes on alone)
          if (dog.act !== "run") setAct(dog, "run");
          if (yip <= 0) { voice(dog, "yip"); yip = 1.1; }
          return t > 4.5 || Boolean(dog.pending);
        };
        if (dog.pending) return;
        dog.wild = "back";
        setAct(dog, "sniff"); sfx("sniff", dog); yield* idleFor(rnd(1.2, 2));
        setAct(dog, "tilt"); yield 1;
        let t2 = 0; yield (dt) => { t2 += dt; return host.pip().inside || towardPip(dt, 22 * s, 60 * s) <= 22 * s || t2 > 10 || Boolean(dog.pending); };
        if (dog.pending || host.pip().inside || Math.hypot(host.pip().x - dog.x, host.pip().y - dog.y) > 30 * s) return;   // (wanted elsewhere, or Pip's gone in: his day carries on)
        dog.wild = "home"; dog.dir = dirOf(host.pip().x - dog.x, host.pip().y - dog.y); setAct(dog, "sit"); voice(dog, "pant"); yield 1.5;
      } finally { dog.wild = null; }
    }
    function* dogTagAlong(far) {
      dog.wild = "along";
      try {
        log("Biscuit tags along with Pip"); dog.face = "happy"; dog.wag = 1.2;
        let t = 0, still = 0;
        yield (dt) => {
          t += dt; const p = host.pip(); if (p.inside) return true;
          if (towardPip(dt, 28 * s, 70 * s) > 28 * s) still = 0;
          else if ((still += dt) > 0.4 && (dog.act === "run" || dog.act === "trot")) { setAct(dog, still > 0 && Math.random() < 0.5 ? "sniff" : "sit"); dog.dir = dirOf(p.x - dog.x, p.y - dog.y); }
          return !far() || t > 120 || Boolean(dog.pending) || vil.house.night;
        };
        setAct(dog, "stand");
      } finally { dog.wild = null; }
    }
    vil.dogWild = { free: dogFree, chase: (get) => dogFree() && callDog(() => dogRabbit(get)), tagAlong: (far) => dogFree() && !dog.wild && !(dog.follow > 0) && callDog(() => dogTagAlong(far)) };

    // ---------------------------------------------------------------------------------------------- the cats
    // Patches (calico, friendly, likes Biscuit). Every move is a real sequence (see tools/animal-acts.md for the timings)
    const railSpots = [L.porch.x0 + 12 * s, L.chair.x + 22 * s, L.steps.x1 + 16 * s, L.window.x + 4 * s, L.porch.x1 - 12 * s].map((x) => ({ x, y: L.porch.y1 }));
    const sunSpots = () => [{ x: L.gardenFront.x + rnd(10, 40) * s, y: L.gardenFront.y + rnd(0, 20) * s }, { x: L.blanket.x - 14 * s, y: L.blanket.y + 4 * s }];
    const porchSunSpot = () => ({ x: rnd(L.chair.x + 26 * s, L.chair.x + 40 * s), y: rnd(L.porch.y0 + 12 * s, L.porch.y1 - 7 * s) });
    // a leap with a real arc: crouch and wiggle (0..0.3), the flight (0.3..0.82: body stretched out, z on a curve), the
    // landing squash (0.82..1). n.zOver carries the height while she's in the air
    function* leap(c, tx, ty, toZ, { dur = 0.8, height = 9 * s, perch = false } = {}) {
      const x0 = c.x, y0 = c.y, z0 = c.z, top = Math.max(z0, toZ) + height;
      c.dir = dirOf(tx - x0, ty - y0); setAct(c, "leap", dur); c.tail = 0.8;
      let t = 0, landed = false;
      yield (dt) => {
        t += dt; const k = t / dur;
        if (k < 0.3) { c.zOver = z0; return false; }
        if (k < 0.82) {
          const u = (k - 0.3) / 0.52, base = z0 + (toZ - z0) * u;
          c.x = x0 + (tx - x0) * u; c.y = y0 + (ty - y0) * u; c.zOver = base + Math.sin(u * Math.PI) * (top - (z0 + toZ) / 2 - Math.abs(toZ - z0) * 0) - 0; return false;
        }
        if (!landed) { landed = true; c.x = tx; c.y = ty; sfx("tap", c); }
        c.zOver = toZ; return k >= 1;
      };
      c.perch = perch; c.zOver = null;
    }
    // up onto the porch rail (from the yard) and back down (a reach, then a soft landing)
    function* catHop(c, up) {
      if (up) { yield* leap(c, c.x, L.porch.y1, L.porch.z + PERCH_Z, { dur: 0.85, height: 8 * s, perch: true }); setAct(c, "perch"); }
      else { c.dir = "S"; yield* leap(c, c.x + rnd(-3, 3) * s, L.porch.y1 + 7 * s, 0, { dur: 0.75, height: 4 * s, perch: false }); setAct(c, "stand"); }
    }
    // the cats go between the yard and the porch with a jump over the rail (never up the steps, never teleporting)
    function* catLevel(c, x, y) {
      const fromP = onPorch(c), toP = y <= L.porch.y1 + 0.5 && x >= L.porch.x0 && x <= L.porch.x1;
      if (fromP === toP) return;
      const lx = clamp(x, L.porch.x0 + 10 * s, L.porch.x1 - 10 * s), gx = Math.abs(lx - L.chair.x) < 16 * s ? L.chair.x + 18 * s : Math.abs(lx - L.momChair.x) < 16 * s ? L.momChair.x - 18 * s : lx;
      if (!fromP) { yield* moveTo(c, gx, L.porch.y1 + 8 * s, { act: "walk" }); yield* leap(c, gx, L.porch.y1 - 6 * s, L.porch.z, { height: 10 * s }); }
      else { yield* moveTo(c, gx, L.porch.y1 - 5 * s, { act: "walk" }); yield* leap(c, gx, L.porch.y1 + 9 * s, 0, { dur: 0.7, height: 5 * s }); }
    }
    function* catGo(c, x, y, o = {}) { if (c.perch) yield* catHop(c, false); yield* catLevel(c, x, y); yield* moveTo(c, x, y, { act: "walk", ...o }); }
    // the full stretch: front (chest down, rear up, toes spread), then the back legs one at a time, then a yawn
    function* catStretch(c) { setAct(c, "stretch", 1.4); yield 1.4; setAct(c, "stretchBack", 1.2); yield 1.2; setAct(c, "yawn", 1.0); sfx("yawn", c); yield 1.0; setAct(c, "sit"); }
    // curling up: round and round, a knead, down into a loaf, then a donut with her tail over her nose
    function* catCurl(c, d) {
      yield* circleAround(c, 3 * s, 2 + (Math.random() < 0.5 ? 1 : 0), 0.9);
      setAct(c, "knead", 1.6); voice(c, "purr"); yield 1.6;
      setAct(c, "loaf"); yield rnd(1.5, 3);
      setAct(c, "curl"); c.face = "sleep";
      let t = 0; yield (dt) => { t += dt; if (Math.random() < dt * 0.2) fx("zzz", { x: c.x + 3 * s, y: c.y, z: 10 * s, vz: 6 * s, vx: 4 * s, life: 1.4 }); return t > d || Boolean(c.pending) || vil.house.night; };
      c.face = "neutral"; if (!vil.house.night) yield* catStretch(c);
    }
    // washing up: a paw licked 3–4 times, wiped over the ear and face, again; then the flank
    function* catWash(c) { setAct(c, "washFace", 4.8); yield 4.8; if (Math.random() < 0.6) { setAct(c, "groom", 2.4); yield 2.4; } setAct(c, "sit"); }
    vil.catWash = catWash;
    function* catLife(c) {
      while (true) {
        c.safe = true; c.tail = 0.3;
        if (c === patches && c.inside && PAT) { yield* PAT.resume(); continue; }   // (indoors: shared/village-patches.js; out the door properly first)
        if (c.pending) { const p = c.pending; c.pending = null; yield* p(); continue; }
        if (vil.house.night || vil.flags.bed) {
          // nights: Patches curls up on the porch by the lantern
          const spot = { x: L.lanternPt.x + 2 * s, y: L.porch.y0 + 9 * s };
          if (Math.hypot(c.x - spot.x, c.y - spot.y) > 2) { yield* catGo(c, spot.x, spot.y); c.dir = "E"; yield* circleAround(c, 3 * s, 2, 0.9); }
          setAct(c, "curl"); c.face = "sleep"; yield 2; continue;
        }
        c.face = "neutral";
        // Patches and the house (shared/village-patches.js): into Mom's lap when she sits, a visit indoors (the window
        // standoff with Soot, yarn on the kitchen floor, a nap by the hearth)
        if (c === patches && PAT && !c.sceneBy && !vil.flags.scene) { const g = PAT.pick(); if (g) { yield* g; yield 0.5; continue; } }
        // the yarn caper comes around about every 7 minutes (Patches only; Soot is a stray and never goes indoors)
        if (c === patches && host.spawn && !wet() && day() && !c.sceneBy && !vil.flags.scene && (host.find?.("yarn") ?? []).length === 0 && vil.t - (vil.lastYarn ?? 0) > (vil.yarnGap ??= rnd(380, 460))) { vil.yarnGap = rnd(380, 460); if (!(yield* catYarn(c))) yield 1; continue; }   // (the stage busy: catYarn returns at once, so a beat before trying again, else this loop never yields and the page hangs)
        const r = Math.random(), p = host.pip(), pipNear = Math.hypot(p.x - c.x, p.y - c.y) < 50 * s;
        const afternoon = (vil.clock.st.hour ?? 14) >= 12;
        if (mom.visible && !mom.inside && r < 0.12) {        // say hello to Mom: rub her legs, meow
          yield* catGo(c, mom.x + 7 * s, mom.y + 2 * s, { act: "trot" }); setAct(c, "rub"); c.tail = 1; voice(c, "purr");
          if (!mom.pending && mom.act !== "jig") { mom.gesture = { name: "petCat", t: 0, dur: 2 }; if (Math.random() < 0.5) say("mom", pick(["Hello, kitty!", "Patches, you silly thing.", "Out from underfoot, now!"]), "happy"); }
          let t = 0; yield (dt) => (t += dt) > 2.4 || !mom.visible; setAct(c, "sit");
          if (Math.random() < 0.6) { c.dir = "S"; yield* catWash(c); }
        } else if (r < 0.2 && pipNear && !c.perch) {                   // a slow blink at Pip (cat for "I love you")
          c.dir = dirOf(p.x - c.x, p.y - c.y); setAct(c, "slowBlink", 3); yield 3; if (Math.random() < 0.4) { setAct(c, "meow", 0.8); voice(c, "meow"); yield 0.8; }
        } else if (r < 0.27 && vil.critters.some((q) => q.kind === "bird" && q.state === "ground")) {
          yield* catStalk(c);
        } else if (r < 0.29 && host.spawn && !wet() && (host.find?.("yarn") ?? []).length === 0 && vil.t - (vil.lastYarn ?? -200) > 150) {
          yield* catYarn(c);
        } else if (r < 0.42) {                                         // up on the porch rail to watch the birds
          const sp = pick(railSpots); yield* catGo(c, sp.x, sp.y + 7 * s); c.dir = "N"; setAct(c, "watch"); yield 0.5; yield* catHop(c, true);
          let t = 0; const d = rnd(10, 20);
          yield (dt) => { t += dt; const b = vil.critters.find((q) => q.kind === "bird" && !q.flying); c.tail = b ? 1 : 0.4; if (b) { c.dir = dirOf(b.x - c.x, b.y - c.y); if (c.act !== "watch") setAct(c, "watch"); if (Math.random() < dt * 0.4) sfx("chatter", c); } else if (c.act === "watch") setAct(c, Math.random() < 0.5 ? "perch" : "loaf"); return t > d || Boolean(c.pending) || vil.house.night; };
          if (Math.random() < 0.5) yield* catWash(c);
          yield* catHop(c, false);
        } else if (r < 0.6 || wet()) {                                 // a nap: in the afternoon, the sunny porch by GrandPip
          const sp = wet() || (afternoon && Math.random() < 0.7) ? porchSunSpot() : pick(sunSpots());
          yield* catGo(c, sp.x, sp.y); yield* catCurl(c, rnd(18, 34));
        } else if (r < 0.66 && dog.visible && (dog.act === "nap" || dog.act === "lie")) {   // curl up with Biscuit
          yield* catGo(c, dog.x - 12 * s, dog.y + 2 * s); c.dir = "E"; yield* catCurl(c, rnd(14, 24));
        } else if (r < 0.74) {                                         // stalk a butterfly: wiggle, pounce, swat
          const b = vil.critters.find((q) => q.kind === "butterfly"); if (!b) { yield 1; continue; }
          yield* catGo(c, b.x - 24 * s, b.y + 2 * s);
          yield* moveTo(c, b.x - 12 * s, b.y + 2 * s, { act: "stalk", speed: 8 * s }); c.dir = dirOf(b.x - c.x, b.y - c.y);
          setAct(c, "watch"); c.tail = 1; yield 1.2; setAct(c, "pounce", 0.6); sfx("tap", c); yield 0.6;
          setAct(c, "swat", 0.8); yield 0.8; yield* act(c, "sit", 0.8);
          if (Math.random() < 0.5) yield* act(c, "roll", 2);
        } else if (r < 0.8) {                                          // a roll in a warm patch of sun
          const sp = pick(sunSpots()); yield* catGo(c, sp.x, sp.y); yield* act(c, "roll", rnd(2.5, 4)); yield* catWash(c);
        } else if (r < 0.86 && gp.seated) {                            // under GrandPip's rocking chair
          yield* catGo(c, L.chairSeat.x - 14 * s, L.chairSeat.y + 4 * s); c.dir = "S"; yield* act(c, "loaf", rnd(8, 16));
        } else {                                                       // wander the yard: sit, alert at a sound, wash, stretch
          const q = { x: rnd(L.yard.x0 + 10 * s, L.yard.x1 + 20 * s), y: rnd(L.porch.y1 + 8 * s, L.yard.y1) };
          yield* catGo(c, q.x, q.y); setAct(c, "sit"); yield rnd(1.5, 3);
          const a = pick(["alert", "wash", "stretch", "groom", "loaf"]);
          if (a === "alert") yield* act(c, "alert", 2.4); else if (a === "wash") yield* catWash(c); else if (a === "stretch") yield* catStretch(c); else yield* act(c, a, rnd(2, 3.5));
          if (Math.random() < 0.3) { setAct(c, "meow", 0.8); voice(c, "meow"); yield 0.8; }
        }
      }
    }
    // a ball of yarn: in through the door, out again with it in her mouth, then batting it around the yard
    function* catYarn(c) {
      vil.lastYarn = vil.t; log((c === soot ? "Soot" : "Patches") + " brings out the yarn");
      if (c.perch) yield* catHop(c, false);
      yield* moveTo(c, L.doorPt.x, L.doorPt.y + 2 * s, { act: "trot" });
      c.dir = "N"; vil.house.door = 1; sfx("door", L.doorPt); yield 0.3; c.visible = false; yield 1.6;
      c.visible = true; c.held = "yarn"; c.dir = "S"; voice(c, "meow"); yield 0.3; vil.house.door = 0; sfx("latch", L.doorPt);
      const spot = { x: rnd(L.yard.x0 + 30 * s, L.yard.x1), y: rnd(L.yard.y0 + 10 * s, L.yard.y1) };
      yield* moveTo(c, spot.x, spot.y, { act: "carryYarn", speed: 26 * s });
      c.held = null; const y = host.spawn("yarn", c.x + 5 * s, c.y + 2 * s, { z: 0, string: 0 }); sfx("tap", c);
      // bat it, pounce on it, chase it (the ball rolls and unspools a little)
      let t = 0; const play = rnd(12, 18);
      while (t < play && !c.pending && !vil.house.night) {
        if (y.held || !(host.find?.("yarn") ?? []).includes(y)) { setAct(c, "sit"); c.dir = dirOf((host.pip().x - c.x), (host.pip().y - c.y)); voice(c, "meow"); say(c.id, "?", "neutral", 1); yield 1.5; break; }
        c.dir = dirOf(y.x - c.x, y.y - c.y);
        if (Math.hypot(y.x - c.x, y.y - c.y) > 9 * s) { yield* moveTo(c, y.x - Math.sign(y.x - c.x || 1) * 7 * s, y.y + 1 * s, { act: "trot", speed: 34 * s }); t += 0.6; continue; }
        const move = Math.random() < 0.3 ? "pounce" : "bat";
        setAct(c, move, move === "pounce" ? 0.6 : 0.5); c.tail = 1; yield move === "pounce" ? 0.35 : 0.2;
        const dx = Math.sign(y.x - c.x || 1);
        y.vx = dx * rnd(18, 40) * s; y.vy = rnd(-14, 14) * s; y.rolling = true; y.string = Math.min(1, (y.string ?? 0) + 0.08); sfx("tap", y);
        yield move === "pounce" ? 0.3 : 0.35; t += 0.9;
        if (Math.random() < 0.15) { setAct(c, "roll", 1.2); yield 1.2; t += 1.2; }
      }
      setAct(c, "sit"); yield 1; yield* act(c, "groom", 2);
    }
    // the thief: sneaks up to Mom's basket, grabs the ball of yarn, and bolts for the yard (Mom: "Hey!")
    function* catThief(c) {
      log((c === soot ? "Soot" : "Patches") + " steals Mom's yarn");
      if (c.perch) yield* catHop(c, false);
      yield* moveTo(c, mom.x + 9 * s, mom.y + 4 * s, { act: "stalk", speed: 9 * s }); c.dir = dirOf(mom.x - c.x, mom.y - c.y);
      setAct(c, "watch"); yield 0.6; setAct(c, "swat", 0.5); yield 0.3;
      vil.knit.yarnInBasket = false; c.held = "yarn"; sfx("pop", c);
      setAct(mom, "knit"); mom.face = "surprised"; say("mom", c === soot ? "Hey! Soot!" : "Patches! You little—!", "surprised", 1.8); vil.flags.knitStop = true;
      const away = { x: rnd(L.yard.x0 + 20 * s, L.yard.x1), y: rnd(L.yard.y0 + 20 * s, L.yard.y1 + 20 * s) };
      yield* moveTo(c, away.x, away.y, { act: "carryYarn", speed: 52 * s });
      c.held = null; const y = host.spawn?.("yarn", c.x + 4 * s, c.y + 2 * s, { z: 0, string: 0.6, fromMom: true }); sfx("tap", c);
      setAct(c, "bat", 0.5); if (y) { y.vx = 30 * s; y.vy = rnd(-10, 10) * s; y.rolling = true; } yield 0.6;
      setAct(c, "sheepish"); yield 1.5; yield* act(c, "groom", 2);
      say("mom", pick(["Oh, that cat…", "Hm-hm. Silly kitty."]), "happy", 1.6); mom.face = "smile";
    }
    // tag: one sneaks up and pounces at the other; off they race around the yard, then a tumble and a groom
    function* catTag(c, o) {
      log("The cats play tag");
      o.pending = null; o.interrupt = (function* () { yield (dt) => !vil.flags.tag; })();
      vil.flags.tag = true;
      yield* moveTo(c, o.x - 10 * s, o.y + 2 * s, { act: "stalk", speed: 10 * s }); setAct(c, "pounce", 0.6); yield 0.6;
      let chaser = c, runner = o, t = 0, flips = 0;
      setAct(o, "startle", 0.4); voice(o, "meow"); yield 0.4;
      while (t < 9) {
        let tgt; for (let k = 0; k < 8; k++) { tgt = { x: rnd(L.yard.x0 + 10 * s, L.yard.x1 + 50 * s), y: rnd(L.yard.y0, L.yard.y1 + 30 * s) }; if (!vil.nav || vil.nav.free(tgt.x, tgt.y, runner)) break; }   // (open ground to run to)
        setAct(runner, "tag"); setAct(chaser, "tag");
        yield (dt) => {
          t += dt;
          const dx = tgt.x - runner.x, dy = tgt.y - runner.y, d = Math.hypot(dx, dy);
          if (d > 2) stepToward(runner, tgt.x, tgt.y, 58 * s, dt);
          const ex = runner.x - chaser.x, ey = runner.y - chaser.y, e = Math.hypot(ex, ey);
          if (e > 6 * s) stepToward(chaser, runner.x, runner.y, 54 * s, dt);
          return d < 3 || t >= 9;
        };
        // tagged! now the other one's it
        if (Math.random() < 0.6 && flips < 3) { flips++; [chaser, runner] = [runner, chaser]; voice(runner, "meow"); }
      }
      const bi = L.bushes.reduce((best, b, i) => { const d = Math.hypot(b.x - runner.x, b.y - runner.y); return d < 110 * s && b.y > L.backY - 20 * s && (!vil.nav || (vil.nav.free(b.x - 13 * s, b.y + 6 * s, runner) && vil.nav.free(b.x + 13 * s, b.y + 6 * s, runner))) && (best < 0 || d < Math.hypot(L.bushes[best].x - runner.x, L.bushes[best].y - runner.y)) ? i : best; }, -1);
      if (bi >= 0 && Math.random() < 0.45) {
        const b = L.bushes[bi];
        try {
          setAct(runner, "tag"); setAct(chaser, "tag"); let inR = false, inC = false;
          runner.navAllow = chaser.navAllow = "bush" + bi;   // (into the bush on purpose: shared/village-nav.js lets them)
          yield (dt) => {
            for (const [q, sp] of [[runner, 60], [chaser, 56]]) { if ((q === runner && inR) || (q === chaser && inC)) continue; const dx = b.x - q.x, dy = b.y + 2 * s - q.y, d = Math.hypot(dx, dy); if (d > 3 * s) stepToward(q, b.x, b.y + 2 * s, sp * s, dt); else { q.visible = false; if (q === runner) inR = true; else inC = true; sfx("bushRustle", { x: b.x, y: b.y }); vil.bushShake[bi] = Math.max(vil.bushShake[bi] ?? 0, 0.6); } }
            return inR && inC;
          };
          log("A cat fight in the bushes!");
          sfx("catfight", { x: b.x, y: b.y }); vil.bushShake[bi] = 2.6;
          let tt = 0, nl = 0;
          yield (dt) => {
            tt += dt; nl -= dt;
            if (nl <= 0) { nl = rnd(0.2, 0.4); sfx("bushRustle", { x: b.x, y: b.y, k: 0.7 }); fx("leaf", { x: b.x + rnd(-10, 10) * s, y: b.y, z: rnd(6, 14) * s, vx: rnd(-20, 20) * s, vz: rnd(10, 30) * s, life: 1.6 }); if (Math.random() < 0.5) fx("word", { text: pick(["!", "#", "*", "?!"]), x: b.x + rnd(-8, 8) * s, y: b.y, z: 18 * s, vz: 14 * s, life: 0.7, c: "#ffffff" }); }
            if (tt > 1.3 && tt - dt <= 1.3) sfx(Math.random() < 0.5 ? "hiss" : "catfight", { x: b.x, y: b.y, k: 0.8 });
            return tt > 2.6;
          };
          runner.x = b.x - 13 * s; chaser.x = b.x + 13 * s; runner.y = chaser.y = b.y + 6 * s;
          runner.visible = chaser.visible = true; runner.dir = "SW"; chaser.dir = "SE";
          sfx("bushRustle", { x: b.x, y: b.y }); setAct(runner, "hop", 0.45); setAct(chaser, "hop", 0.45); yield 0.45;
          setAct(runner, "sheepish", 1.6); setAct(chaser, "groom", 2.4); voice(runner, "meow"); yield 1.6;
        } finally { runner.visible = true; chaser.visible = true; }
        vil.flags.tag = false; setAct(c, "groom", 2.4); setAct(o, "sit"); yield 2.4;
        return;
      }
      setAct(c, "tumble", 1.6); setAct(o, "tumble", 1.6); o.x = c.x + 5 * s; o.y = c.y; sfx("catfight", { x: c.x, y: c.y, k: 0.5 }); yield 1.6;
      vil.flags.tag = false; setAct(c, "groom", 2.4); setAct(o, "sit"); yield 2.4;
    }
    // a bird on the ground: low and slow, a butt-wiggle… a pounce… and a miss. "I meant to do that."
    function* catStalk(c) {
      const b = vil.critters.find((q) => q.kind === "bird" && q.state === "ground" && !q.scripted);
      if (!b) return;
      log((c === soot ? "Soot" : "Patches") + " stalks a bird");
      yield* moveTo(c, b.x - Math.sign(b.x - c.x || 1) * 22 * s, b.y + 2 * s, { act: "walk", speed: 16 * s });
      c.dir = dirOf(b.x - c.x, b.y - c.y);
      let t = 0; setAct(c, "stalk");
      yield (dt) => { t += dt; const dx = b.x - c.x, dy = b.y - c.y, d = Math.hypot(dx, dy); if (d > 12 * s) stepToward(c, b.x, b.y, 6 * s, dt); return d <= 12 * s || t > 5 || b.dead || b.state !== "ground"; };
      setAct(c, "watch"); c.tail = 1; yield 0.9;   // the wiggle
      setAct(c, "pounce", 0.6); c.x += Math.sign(b.x - c.x || 1) * 9 * s; sfx("tap", c); yield 0.25;
      for (const q of vil.critters) if (q.kind === "bird" && q.v2 && !q.scripted && Math.hypot(q.x - c.x, q.y - c.y) < 40 * s) scare(q);
      yield 0.4; setAct(c, "sheepish"); c.dir = "S"; yield 1.4; yield* act(c, "groom", 2.2);
    }
    // ---- Soot, the stray: off the map most of the time. Now and then he slinks in, low, from just off screen and hides in
    // a bush the viewer can see (just right of the house, or near Pip; the road's bushes only when Pip's up at the road),
    // and the bush rustles every few seconds (a glint of eyes in the dark now and then). Then one of two things:
    //   "pounce": Patches notices (ears up, a "?"), stalks over belly to the ground, freezes, wiggles her rump and leaps in:
    //     a ball of cat and dust and fury (vil.brawl) shakes the bush; Soot bolts off out of sight; she chases a few
    //     bounds, then struts home proud (tail straight up, chin up, a bouncy step), trills, and washes up;
    //   "ambush": Patches strolls by unaware, sits and licks her paw; his head pops out of the leaves (vil.stray.peek),
    //     sees her, ducks back; a beat; he leaps out onto her: the same ball for a few seconds; he runs off; she's left
    //     dazed (wobbly, stars round her head, fur ruffled), shakes it off, and goes back to her day.
    // Cartoon scrapping: nobody is ever hurt. Soot's a stray: never friendly, never one of the family.
    // vil.stray { bush, eyes, peek 0..1, side } while he's in a bush · vil.brawl { x, y, t, dur, seed, bush } (both styles
    // draw it with Village.drawCatBrawl) · vil.trigger("stray" | "strayPounce" | "strayAmbush")
    // (Oct 2026: Soot is one persistent character now, always somewhere: in the yard, in a bush, up an oak, on the roof, or
    // off the map past an edge, and only ever going anywhere visibly; never popping in or out of sight. His life and his
    // moves are in shared/village-soot.js; the scene below borrows him: SOOT.goHide (into its bush from wherever he is),
    // SOOT.plan + SOOT.bolt (away after the scrap to a bush, an oak, the roof or off the edge, running all the way))
    const SOOT = V.Soot.create({ vil, L, s, soot, patches, host, moveTo, setAct, sfx, fx, voice, log, assign, comeOut, dirOf,
      day: () => day(), wet: () => wet(), inHouse: (x, y) => inHouse(x, y), stage: { get name() { return stageS.name; } } });
    vil.debugSoot = (where, now) => SOOT.debug(where, now);
    vil.sootState = () => SOOT.state();
    // Patches indoors (seen through the windows), the window standoff with Soot, Patches in Mom's lap: shared/village-patches.js
    const PAT = V.Patches?.create({ vil, L, s, patches, soot, mom, host, moveIn, setAct, sfx, voice, say, log, comeOut, goIn, dirOf, assign, catGo,
      day: () => day(), wet: () => wet(), inSc, inFy, upstairs: (n) => UPSTAIRS.has(vil.house.inside[n.id]), sootDebug: (w, now) => SOOT.debug(w, now) }) ?? null;
    vil.debugCats = (kind, arg) => PAT?.debug(kind, arg);
    vil.catsState = () => PAT?.state();
    vil.sootOffMap = (q) => SOOT.offMap(q ?? soot);
    let strayNext = rnd(150, 260), strayForce = null;
    vil.stray = null;          // { bush (index into L.bushes), eyes (0..1: his eyes peeking out of the leaves), peek (his head out) } while he's hidden
    vil.brawl = null;
    // the cottage and its porch, which nobody walks through (a cat's straight line is checked against these)
    const houseBoxes = () => [{ x0: L.house.x0 - 6 * s, x1: L.house.x1 + 5 * s, y0: L.house.back - 4 * s, y1: L.house.front + 2 * s }, { x0: L.porch.x0, x1: L.porch.x1 + 3 * s, y0: L.porch.y0, y1: L.porch.y1 + 3 * s }];
    const inHouse = (x, y) => houseBoxes().some((r) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
    const clearLine = (a, b) => { for (let i = 0; i <= 20; i++) { const u = i / 20; if (inHouse(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u)) return false; } return true; };
    // what the viewer sees: the camera follows Pip (Pip's window shows about ±157 × −104..+81 world px of him; the
    // standalone page a little more). STRAY_VIEW keeps the whole scene inside that; off: well out of sight
    const STRAY_VIEW = { x: 140, up: 72, down: 60, off: 205 };
    const inView = (q, p, m = 0) => Math.abs(q.x - p.x) < (STRAY_VIEW.x - m) * s && q.y - p.y > -(STRAY_VIEW.up - m) * s && q.y - p.y < (STRAY_VIEW.down - m) * s;
    // the bushes he may hide in, best first: on screen, the one just right of the house first, then the nearest to Pip
    function strayBushes(any = false) {
      const p = host.pip(), road = p.y < L.backY;
      const ok = L.bushes.map((b, i) => ({ ...b, i })).filter((b) => (road || b.y > L.backY - 20 * s) && b.x > L.bounds.x0 + 20 * s && b.x < L.bounds.x1 - 20 * s && (!vil.nav || [1, -1].some((sd) => vil.nav.free(b.x + sd * 18 * s, b.y + 7 * s, patches))));
      const seen = ok.filter((b) => inView(b, p));
      const houseSide = (b) => b.x > L.house.x1 - 20 * s && b.x - L.house.x1 < 34 * s && b.y > L.house.back && b.y < L.porch.y1 + 40 * s;
      const score = (b) => Math.hypot(b.x - p.x, b.y - p.y) - (houseSide(b) ? 70 * s : 0);
      return (seen.length || !any ? seen : ok).sort((a, b) => score(a) - score(b));
    }
    // which side of the bush a cat stands on (pref first), so she's never in the cottage's wall or off the map
    function straySide(b, pref) {
      // (and not where Pip's standing: he'd hide the whole thing)
      const p = host.pip(), ok = (sd, pipOk) => { const q = { x: b.x + sd * 18 * s, y: b.y + 7 * s }, q2 = { x: b.x + sd * 44 * s, y: b.y + 10 * s }; return !inHouse(q.x, q.y) && !inHouse(q2.x, q2.y) && q2.x > L.bounds.x0 + 6 * s && q2.x < L.bounds.x1 - 6 * s && (pipOk || Math.abs(q.x - p.x) > 16 * s || q.y - p.y > 6 * s || p.y - q.y > 30 * s); };
      for (const pipOk of [false, true]) for (const sd of [pref, -pref]) if (ok(sd, pipOk)) return sd;
      return pref;
    }
    // Soot slinks in from wherever he is (down from his oak or the roof, out of another bush, in from off the map), the
    // last of the way crouched low, a few steps at a time, freezing to look about, then in behind the leaves; and he
    // stays put in there (the scene takes it from here)
    function* sootSneakIn(b, side) {
      yield* SOOT.goHide(b, side);
      yield () => !vil.stray || vil.stray.bush !== b.i;
    }
    // out of the scrap and away as fast as he can go, to a bush, an oak, the roof or off the edge of the map (plan:
    // SOOT.plan), and on with his day from there
    function* sootBolt(x, y, plan) {
      yield* SOOT.bolt(x, y, plan);
    }
    // the ball of cat and dust and fury: the two cats are in it (both hidden), it hops and rolls about a little, fur and
    // dust and leaves fly, hisses and yowls; vil.brawl.t runs 0..dur (the styles draw the frame from it)
    function* catBrawl(x, y, bi, dur, drift = 0) {
      const br = vil.brawl = { x, y, t: 0, dur, seed: rnd(0, 6), bush: bi };
      log("A cat fight!"); sfx("catfight", { x, y }); sfx("hiss", { x, y, k: 0.6 });
      const FUR = ["#f8f2e6", "#e8964a", "#3a3038", "#2e2a3a", "#4a4458", "#f8f2e6"];
      for (let i = 0; i < 6; i++) fx("dust", { x: x + rnd(-8, 8) * s, y: y + rnd(-2, 3) * s, z: rnd(0, 6) * s, vx: rnd(-30, 30) * s, vz: rnd(4, 14) * s, life: rnd(0.5, 0.9), s: rnd(1.6, 2.4), c: pick(["#e8dcc0", "#d8c8a0"]), drag: 1.5 });
      let nl = 0, nw = 0.3; const hs = rnd(0.9, 1.3), cf = rnd(1.9, 2.3), y0 = y;
      yield (dt) => {
        br.t += dt; nl -= dt; nw -= dt;
        br.y = y0 + drift * Math.min(1, br.t / dur);                 // rolling out of the leaves onto the grass
        br.x = x + Math.sin(br.t * 2.3 + br.seed) * 2 * s;
        if (bi >= 0) vil.bushShake[bi] = Math.max(vil.bushShake[bi] ?? 0, br.y - y0 < 5 * s ? 1 : 0.4);
        if (nl <= 0) {
          nl = rnd(0.1, 0.2);
          fx("dust", { x: br.x + rnd(-11, 11) * s, y: br.y + rnd(-2, 3) * s, z: rnd(0, 16) * s, vx: rnd(-26, 26) * s, vz: rnd(4, 18) * s, life: rnd(0.5, 0.9), s: rnd(1.4, 2.4), c: pick(["#e8dcc0", "#d8c8a0", "#f0e6cc"]), drag: 1.5 });
          if (Math.random() < 0.6) fx("leaf", { x: br.x + rnd(-8, 8) * s, y: br.y, z: rnd(6, 18) * s, vx: rnd(-26, 26) * s, vz: rnd(14, 34) * s, grav: 70 * s, life: rnd(1.0, 1.6), c: pick(FUR) });   // tufts of fur
          if (bi >= 0 && br.y - y0 < 6 * s && Math.random() < 0.5) fx("leaf", { x: br.x + rnd(-10, 10) * s, y: br.y - 2 * s, z: rnd(8, 16) * s, vx: rnd(-20, 20) * s, vz: rnd(10, 26) * s, grav: 40 * s, life: 1.6, c: pick(["#5aa84e", "#8ccf72", "#367540"]) });
          if (bi >= 0 && Math.random() < 0.35) sfx("bushRustle", { x: br.x, y: br.y, k: 0.6 });
        }
        if (nw <= 0) { nw = rnd(0.35, 0.6); fx("word", { text: pick(["!", "#", "*", "?!", "!"]), x: br.x + rnd(-12, 12) * s, y: br.y, z: rnd(22, 28) * s, vz: 12 * s, vx: rnd(-6, 6) * s, life: 0.7, c: "#ffffff", s: 1 }); }
        if (br.t > hs && br.t - dt <= hs) sfx("hiss", { x: br.x, y: br.y, k: 0.8 });
        if (br.t > cf && br.t - dt <= cf) sfx("catfight", { x: br.x, y: br.y, k: 0.8 });
        return br.t >= dur;
      };
      vil.brawl = null;
      return { x: br.x, y: br.y };
    }
    // ---- "pounce": Patches' part
    function* patchesPounce(b, side, sc) {
      const c = patches; c.held = null; c.face = "neutral"; c.leaf = 0;
      if (c.perch) yield* catHop(c, false);
      // over within sight of the bush (from wherever she is: off the porch with a jump, never through a wall)
      const near = { x: b.x + side * 46 * s, y: b.y + 10 * s };
      if (Math.hypot(c.x - near.x, c.y - near.y) > 26 * s) yield* catGo(c, near.x, near.y, { act: "trot", speed: 40 * s });
      sc.near = true;
      // a rustle… she notices: ears up, the head turns, "?"
      yield 0.5; vil.bushShake[b.i] = 0.7; sfx("bushRustle", { x: b.x, y: b.y, k: 0.6 }); if (vil.stray) vil.stray.eyesT = 0.9;
      c.dir = dirOf(b.x - c.x, b.y - c.y); setAct(c, "alert", 1.5); c.tail = 0.8;
      fx("word", { text: "?", x: c.x + 2 * s, y: c.y, z: 24 * s, vz: 5 * s, life: 1.4, c: "#ffffff", s: 1 }); yield 1.5;
      c.dir = side < 0 ? "E" : "W"; setAct(c, "watch"); c.tail = 1; yield 0.9;
      // the stalk: belly to the ground, slow steps, a freeze halfway (another rustle), on again
      yield* moveTo(c, b.x + side * 31 * s, b.y + 8 * s, { act: "stalk", speed: 7 * s });
      c.dir = side < 0 ? "E" : "W"; setAct(c, "watch"); c.tail = 1; vil.bushShake[b.i] = 0.6; sfx("bushRustle", { x: b.x, y: b.y, k: 0.45 }); yield 1.0;
      yield* moveTo(c, b.x + side * 18 * s, b.y + 6 * s, { act: "stalk", speed: 6 * s });
      c.dir = side < 0 ? "E" : "W";
      // the butt-wiggle… and in!
      setAct(c, "wiggle", 1.2); c.tail = 1; yield 1.2;
      yield* leap(c, b.x + side * 4 * s, b.y + 3 * s, 0, { dur: 0.55, height: 9 * s });
      c.visible = false; sc.landed = true;
      yield () => sc.out;
      // out of the bush after him: a few bounds of a chase…
      const ex = sc.out.exit, at = sc.out.at;
      c.visible = true; c.x = at.x + side * 6 * s; c.y = at.y + 2 * s; c.zOver = null; c.dir = dirOf(ex.x - c.x, ex.y - c.y); c.face = "angry";
      if (Math.random() < 0.45) c.leaf = 6;
      setAct(c, "hop", 0.35); yield 0.35;
      const dx = ex.x - c.x, dy = ex.y - c.y, d = Math.hypot(dx, dy) || 1, pp = host.pip();
      let run = Math.min(40 * s, d * 0.4), tx = c.x + dx / d * run, ty = c.y + dy / d * run;
      // (a short way: she stays in sight, and clear of the cottage)
      while (run > 10 * s && (!clearLine(c, { x: tx, y: ty }) || !inView({ x: tx, y: ty }, pp, 22))) { run -= 6 * s; tx = c.x + dx / d * run; ty = c.y + dy / d * run; }
      yield* moveTo(c, clamp(tx, L.bounds.x0 + 8 * s, L.bounds.x1 - 8 * s), clamp(ty, L.backY - 20 * s, L.bounds.y1 - 8 * s), { act: "run", speed: 62 * s });
      c.dir = dirOf(dx, dy); setAct(c, "stand"); c.tail = 1; yield 0.6;
      // …then proud: chin up, a satisfied "mrrp"
      c.face = "happy"; c.dir = c.dir.includes("W") ? "SW" : "SE"; setAct(c, "proud", 1.8); sfx("trill", c); yield 1.8;
      // and home with a strut: tail straight up, chin up, a jaunty bouncy step (a long way home: the last bit at a walk)
      const home = { x: L.blanket.x - 14 * s, y: L.blanket.y + 6 * s }, hd = Math.hypot(home.x - c.x, home.y - c.y), far = 120 * s;
      if (hd > far) { const k = far / hd; yield* moveTo(c, c.x + (home.x - c.x) * k, c.y + (home.y - c.y) * k, { act: "strut", speed: 20 * s }); yield* catGo(c, home.x, home.y); }
      else yield* moveTo(c, home.x, home.y, { act: "strut", speed: 20 * s });
      c.dir = "S"; setAct(c, "sit"); sfx("trill", c); yield 0.9;
      yield* catWash(c); c.face = "neutral"; c.leaf = 0;
      sc.done = true;
    }
    // ---- "ambush": Patches strolls by, sits, washes her paw… and gets jumped
    function* patchesStroll(b, side, sc) {
      const c = patches; c.held = null; c.face = "neutral"; c.leaf = 0;
      if (c.perch) yield* catHop(c, false);
      const spot = { x: b.x + side * 19 * s, y: b.y + 8 * s }, from = { x: b.x + side * 48 * s, y: b.y + 12 * s };
      if (Math.hypot(c.x - from.x, c.y - from.y) > 30 * s) yield* catGo(c, from.x, from.y, { act: "trot", speed: 40 * s });
      yield* moveTo(c, spot.x, spot.y, { act: "walk", speed: 16 * s });        // an easy stroll past, unaware
      sc.near = true;
      c.dir = side > 0 ? "SE" : "SW"; setAct(c, "sit"); yield 0.7;
      setAct(c, "washFace"); sc.washing = true;                                   // licking her paw, wiping her face
      yield () => sc.out;
      // the scrap's over and he's gone: she's left dazed (wobbly, stars round her head, fur on end), then shakes it off
      c.visible = true; c.x = sc.out.at.x; c.y = sc.out.at.y; c.zOver = null; c.dir = "S"; c.face = "sad";
      setAct(c, "dazed", 3.6); yield 3.6;
      setAct(c, "shakeOff", 1.0); sfx("leaves", { x: c.x, y: c.y, k: 0.3 });
      for (let i = 0; i < 5; i++) fx("leaf", { x: c.x + rnd(-5, 5) * s, y: c.y, z: rnd(6, 12) * s, vx: rnd(-24, 24) * s, vz: rnd(10, 24) * s, grav: 60 * s, life: 1.2, c: pick(["#f8f2e6", "#e8964a", "#3a3038"]) });
      yield 1.0;
      c.face = "neutral"; setAct(c, "sit"); yield 0.8;
      sc.done = true;
    }
    function* sootPounceOut(b, side, c, sc) {
      soot.visible = true; soot.where = "yard"; soot.x = b.x + side * 7 * s; soot.y = b.y + 2 * s; soot.face = "angry"; soot.zOver = null;
      soot.dir = dirOf(c.x - soot.x, c.y - soot.y); soot.look = soot.dir;
      vil.bushShake[b.i] = 0.9; sfx("bushRustle", { x: b.x, y: b.y, k: 0.8 }); sfx("hiss", soot);
      yield* leap(soot, c.x - side * 3 * s, c.y, 0, { dur: 0.5, height: 8 * s });
      sc.landed = true;
      yield () => false;          // (the scene takes it from here)
    }
    function* strayScene() {
      const forced = strayForce; strayForce = null;
      const list = strayBushes(Boolean(forced));
      const b = list.length > 1 && Math.random() < 0.25 ? list[1] : list[0];
      if (!b) { strayNext = 20; return; }
      const variant = forced === "pounce" || forced === "ambush" ? forced : Math.random() < 0.5 ? "pounce" : "ambush";
      log("A stray black cat sneaks into the yard");
      const p0 = host.pip(), side = straySide(b, Math.sign((patches.visible && !patches.inside ? patches.x : p0.x) - b.x) || 1);
      const sc = { landed: false, out: null, done: false, near: false, washing: false };
      // the rustling while he's hidden: every few seconds (quiet once she's close by), a glint of his eyes now and then
      let rT = rnd(0.8, 1.4);
      const rustle = (dt, quiet = false) => {
        const st = vil.stray; if (!st || st.bush !== b.i) return;
        rT -= dt; st.eyesT = Math.max(0, (st.eyesT ?? 0) - dt);
        if (rT <= 0 && !quiet) {
          rT = rnd(2.2, 3.4); vil.bushShake[b.i] = Math.max(vil.bushShake[b.i] ?? 0, 0.6); sfx("bushRustle", { x: b.x, y: b.y, k: 0.55 });
          if (Math.random() < 0.6) fx("leaf", { x: b.x + rnd(-8, 8) * s, y: b.y - 2 * s, z: rnd(10, 16) * s, vx: rnd(-12, 12) * s, vz: rnd(6, 14) * s, grav: 30 * s, life: 1.4, c: pick(["#5aa84e", "#8ccf72"]) });
          if (Math.random() < 0.55) st.eyesT = 1.1;
        }
        st.eyes = st.eyesT > 0 ? 1 : 0;
      };
      const free = () => patches.safe && patches.visible && !patches.inside && !patches.held && !vil.house.night && (!patches.sceneBy || patches.sceneBy === stageS.name);
      try {
        assign(soot, sootSneakIn(b, side), "stray"); soot.sceneBy = stageS.name;
        // (from wherever he is: it may be a walk; not forever)
        { let t = 0; yield (dt) => (t += dt) > 75 || (vil.stray && vil.stray.bush === b.i) || soot.jobName !== "stray"; }
        if (!vil.stray || vil.stray.bush !== b.i) return;
        // hidden: the bush rustles a few times before anyone notices
        { let t = 0; const w = variant === "pounce" ? rnd(5, 7) : rnd(3.5, 5); yield (dt) => { t += dt; rustle(dt); return t > w; }; }
        { let t = 0; yield (dt) => { t += dt; rustle(dt); return free() || t > 25; }; }
        if (!free()) return;          // (no Patches about: he stays a while, then slinks off again: his own life, village-soot.js)
        if (variant === "pounce") {
          assign(patches, patchesPounce(b, side, sc), "stray"); patches.sceneBy = stageS.name;
          yield (dt) => { rustle(dt, sc.near); return sc.landed || patches.jobName !== "stray"; };
          if (!sc.landed) return;
          vil.stray = null; soot.where = "brawl";
          const at = yield* catBrawl(b.x, b.y + 3 * s, b.i, rnd(3.0, 3.6), 7 * s);
          const plan = SOOT.plan({ x: at.x - side * 9 * s, y: at.y }, { x: b.x + side * 40 * s, y: b.y }), exit = plan.at;
          assign(soot, sootBolt(at.x - side * 9 * s, at.y + 1 * s, plan), "stray"); sc.bolting = true;
          sc.out = { exit, at };
        } else {
          assign(patches, patchesStroll(b, side, sc), "stray"); patches.sceneBy = stageS.name;
          yield (dt) => { rustle(dt, sc.near || Math.hypot(patches.x - b.x, patches.y - b.y) < 70 * s); return sc.washing || patches.jobName !== "stray"; };
          if (!sc.washing) return;
          const st = vil.stray; st.eyes = 0; st.eyesT = 0; st.side = side;
          yield 1.7;                                                       // she washes a moment
          // his head pops out of the leaves, eyes on her… and back in
          { let t = 0; sfx("bushRustle", { x: b.x, y: b.y, k: 0.3 }); yield (dt) => { t += dt; st.peek = t < 0.18 ? t / 0.18 : t < 1.3 ? 1 : Math.max(0, 1 - (t - 1.3) / 0.15); return t > 1.45; }; }
          st.peek = 0; vil.bushShake[b.i] = 0.35; sfx("bushRustle", { x: b.x, y: b.y, k: 0.3 });
          yield 1.1;                                                       // a beat…
          vil.stray = null;
          assign(soot, sootPounceOut(b, side, patches, sc), "stray");
          yield () => sc.landed || soot.jobName !== "stray";
          patches.visible = false; soot.visible = false; soot.where = "brawl";
          const at = yield* catBrawl(patches.x, patches.y, -1, rnd(2.8, 3.4), 3 * s);
          const plan = SOOT.plan({ x: at.x, y: at.y }, { x: at.x + side * 30 * s, y: at.y }), exit = plan.at;
          assign(soot, sootBolt(at.x - side * 8 * s, at.y, plan), "stray"); sc.bolting = true;
          sc.out = { exit, at };
        }
        yield* waitUntil(() => sc.done || patches.jobName !== "stray", 40);
      } finally {
        vil.brawl = null;
        // (Soot is never made to vanish: cut off mid-scrap, he's out of the ball right where it was and runs for it; still
        // hidden in the bush, he stays there; mid-sneak, he carries on with his day from where he is. His bolt runs on
        // to the end by itself, and then his own life takes over)
        if (soot.where === "brawl") { soot.where = "yard"; soot.visible = true; soot.zOver = null; }
        if (soot.jobName === "stray" && !sc.bolting) assign(soot, soot.life(), "life");
        if (!patches.visible && !vil.house.night) { patches.visible = true; patches.zOver = null; patches.x = b.x + side * 14 * s; patches.y = b.y + 7 * s; }
        if (patches.jobName === "stray" && !sc.done) { assign(patches, patches.life(), "life"); patches.face = "neutral"; }
      }
    }
    function tickStray(dt) {
      if (soot.jobName === "stray" || soot.sceneBy) return;
      if (!day() || wet() || vil.house.night || vil.flags.bed) return;
      strayNext -= dt;
      if (strayNext > 0) return;
      if (stageS.name || dir.job || audio?.song.playing) { strayNext = 12; return; }
      // (only when it can be seen: a bush on screen, and Patches out and about)
      if (!strayForce && (!strayBushes().length || !patches.visible || patches.inside || patches.sceneBy)) { strayNext = 20; return; }
      strayNext = rnd(180, 320);
      startScene(scene("stray", ["soot", "patches"], strayScene), "stray");
    }
    patches.life = () => catLife(patches); soot.life = () => SOOT.life();
    function petCat(c) {
      if (c.sceneBy) return;
      const p = host.pip(); c.patCD = 4; c.sceneBy = "pat";
      host.pipFace(c.x, c.y);
      const dur = host.pipDo("pat", { x: c.x, y: c.y, small: true }) || 1.6;
      assign(c, (function* () {
        if (c.perch) { c.perch = false; }
        c.dir = dirOf(p.x - c.x, p.y - c.y); setAct(c, "purr"); c.face = "happy"; c.tail = 0.6; voice(c, "purr");
        let t = 0, h = 0; yield (dt) => { t += dt; h -= dt; if (h <= 0) { fx("heart", { x: c.x, y: c.y, z: 14 * s, vz: 10 * s, life: 1.1 }); h = 0.9; } return t > dur + 0.6; };
        if (Math.random() < 0.5) { setAct(c, "roll"); voice(c, "meow"); yield 1.6; }
        setAct(c, "sit"); c.face = "neutral";
        if (c.sceneBy === "pat") c.sceneBy = null;
      })(), "pat");
      setTimeout(() => { if (c.sceneBy === "pat" && c.jobName !== "pat") c.sceneBy = null; }, 8000);
    }

    // ---------------------------------------------------------------------------------------------- Pip and the family
    const near = (a, b, r) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.3) < r;
    let offer = null;        // { kind: "leg" | "pie", taken }
    vil.prompts = () => {
      const p = host.pip(); if (p.busy) return [];
      const out = [];
      if (offer && !offer.taken && near(p, L.offer, 26 * s)) {
        if (offer.kind === "clothes") { out.push({ id: "offer", key: "E", label: offer.label ?? `Try on the ${offer.item}`, x: L.offer.x, y: L.offer.y, z: 30 * s, act: "take" }); return out; }
        // (Mom's rounds: a glass of something, a plate of a snack; nothing to pocket there)
        if (offer.kind === "drink" || offer.kind === "snack") { out.push({ id: "offer", key: "E", label: offer.kind === "drink" ? `Drink the ${DRINKS[offer.what] ?? "milk"}` : `Have some ${SNACKS[offer.what]?.name ?? "snack"}`, x: L.offer.x, y: L.offer.y, z: 30 * s, act: "take" }); return out; }
        out.push({ id: "offer", key: "E", label: offer.kind === "leg" ? "Eat the chicken leg" : "Eat the pie", x: L.offer.x, y: L.offer.y, z: 30 * s, act: "take" });
        if (host.pocket) out.push({ id: "offerF", key: "F", label: "Save it for later", x: L.offer.x, y: L.offer.y, z: 42 * s, act: "pocket" });
      }
      // (Biscuit's a big hound: in reach a bit farther out than the cats, and any time he's just about his own day)
      if (dog.visible && !dog.inside && (dog.safe || dog.jobName === "life") && !dog.sceneBy && dog.patCD <= 0 && near(p, dog.den ? DH.lieAt : dog, 34 * s) && !["gnaw", "catch", "eat", "lick"].includes(dog.act) && !dog.held) {
        out.push({ id: "pat", key: "E", label: "Pat Biscuit", x: dog.den ? DH.lieAt.x : dog.x, y: dog.den ? DH.lieAt.y : dog.y, z: (dog.den ? 18 : 26) * s, act: "pat" });   // (in his dog house: at its doorway)
        if (!dog.den) out.push({ id: "rub", key: "R", label: "Belly rub", x: dog.x, y: dog.y, z: 36 * s, act: "rub" });   // (no belly rubs in his dog house)
      }
      if (!vil.attn && host.askMom && mom.visible && !mom.inside && !vil.flags.scene && !mom.sceneBy && !offer && near(p, mom, 24 * s) && !["jig", "scold", "call", "hold"].includes(mom.act)) out.push({ id: "askMom", key: "E", label: "Ask Mom to knit", x: mom.x, y: mom.y, z: 50 * s, act: "askMom" });
      for (const c of CATS) if (c.visible && c.safe && !c.stray && !c.sceneBy && c.patCD <= 0 && near(p, c, 20 * s)) out.push({ id: "cat-" + c.id, key: "E", label: c === soot ? "Pet Soot" : "Pet Patches", x: c.x, y: c.y, z: (c.perch ? 30 : 20) * s, act: "cat", who: c });
      vil.attn?.prompts(out, p);   // (talk to Mom / GrandPip any time; call them at the door)
      return out;
    };
    vil.press = (key) => {
      const q = vil.prompts().find((x) => x.key === key); if (!q) return false;
      if (q.act === "take") {
        // (he steps up to where she's holding it out, an arm's length in front of her, and faces her: then it's his)
        const p = host.pip(); if (Math.hypot(p.x - L.offer.x, p.y - L.offer.y) > 3 * s && !(zAt(p.x, p.y) > 1) && host.pipGoTo?.(L.offer.x, L.offer.y, () => { host.pipFace(mom.x, mom.y); takeOffer(); })) return true;
        takeOffer(); return true;
      }
      if (q.act === "pocket") { takeOffer(true); return true; }
      if (q.act === "pat") { stepUp(dog.den ? DH.lieAt : dog, 15, () => patDog(false)); return true; }
      if (q.act === "rub") { stepUp(dog, 15, () => patDog(true)); return true; }
      if (q.act === "cat") { const c = q.who; stepUp(c, 11, () => petCat(c)); return true; }
      if (/^(attn|call):/.test(q.act ?? "") && vil.attn) {
        // (talking to someone he's right up against: a little step back to an arm's length first, facing them)
        const who = q.act === "attn:mom" ? mom : q.act === "attn:gp" ? gp : null, p = host.pip();
        if (who && !who.seated && Math.hypot(p.x - who.x, (p.y - who.y) * 1.6) < 14 * s) { stepUp(who, 21, () => vil.attn.press(q)); return true; }
        return vil.attn.press(q);
      }
      if (q.act === "askMom") { host.askMom(); mom.dir = dirOf(host.pip().x - mom.x, host.pip().y - mom.y); mom.gesture = { name: "wave", t: 0, dur: 1 }; return true; }
      return false;
    };
    // (Pip steps up beside an animal first, an arm's length off on his own side, not on top of it or reaching from afar)
    function stepUp(t, gap, then) {
      const p = host.pip(), dx = p.x - t.x, dy = (p.y - t.y) * 1.6, d = Math.hypot(dx, dy) || 1;
      if (Math.abs(d - gap * s) < 5 * s || t.perch || (t.z ?? 0) > 4 * s || zAt(p.x, p.y) !== zAt(t.x, t.y)) { then(); return; }   // (not across the porch rail)
      const ux = dx / d, uy = dy / d / 1.6, x = t.x + ux * gap * s, y = t.y + uy * gap * s;
      if (vil.nav && !vil.nav.free(x, y, { id: "pip" })) { then(); return; }
      if (!host.pipGoTo?.(x, y, () => { host.pipFace(t.x, t.y); then(); })) then();
    }
    function patDog(belly) {
      if (dog.sceneBy) return;
      const p = host.pip(); dog.patCD = belly ? 5 : 3.2; dog.sceneBy = "pat";
      const at = dog.den ? DH.lieAt : dog;              // (in his dog house: his head in the doorway)
      host.pipFace(at.x, at.y);
      const dur = host.pipDo(belly ? "rub" : "pat", { x: at.x, y: at.y }) || (belly ? 3 : 1.6);
      dog.pats = dog.pats.filter((t) => vil.t - t < 60); dog.pats.push(vil.t);
      const follow = dog.pats.length >= 3;
      assign(dog, (function* () {
        if (dog.den) {   // in his dog house: up to the doorway if he's right inside, then his head up for it, his tail thumping the floor
          if (dog.den === "in" || dog.dir !== "S") yield* denWalk(DH.lieAt.y, "S", 18 * s);
          dog.face = "love"; dog.wag = 2.2; setAct(dog, "denPatted");
          for (let i = 0; i < 3; i++) { yield dur / 4; sfx("pat", dog); if (i === 1) sfx("tailThump", { x: dog.x, y: dog.y, k: 0.5 }); }
          love(dog, 18 * s); yield dur / 4;
          setAct(dog, "denLie"); dog.face = "happy"; yield 1.2;
          if (follow) { yield* denLeave(true); dog.follow = 20; say("biscuit", "♥", "happy", 1.2); }
          if (dog.sceneBy === "pat") dog.sceneBy = null;
          return;
        }
        dog.dir = dirOf(p.x - dog.x, p.y - dog.y); dog.face = "happy"; dog.wag = 2.2;
        if (!belly) {
          setAct(dog, "patted"); for (let i = 0; i < 3; i++) { yield dur / 4; sfx("pat", dog); }
          fx("heart", { x: dog.x, y: dog.y, z: 20 * s, vz: 10 * s, life: 1.2 }); sfx("heart", dog); voice(dog, "arf"); yield dur / 4;
        } else {
          setAct(dog, "rollOver", 0.5); yield 0.5; setAct(dog, "belly");
          let t = 0, h = 0, pa = 0;
          yield (dt) => { t += dt; h -= dt; pa -= dt; if (h <= 0) { fx("heart", { x: dog.x + rnd(-4, 4) * s, y: dog.y, z: 12 * s, vz: 12 * s, life: 1.2 }); sfx("bloop", dog); h = 0.6; } if (pa <= 0) { voice(dog, "pant"); pa = 0.7; } return t > dur - 1.1; };
          setAct(dog, "rollOver", 0.5); yield 0.5; setAct(dog, "shake", 0.8); voice(dog, "arf"); yield 0.8;
        }
        setAct(dog, "love", 1.5); love(dog, 26 * s); yield 1.5;
        setAct(dog, "sit"); dog.face = "happy";
        if (follow) { dog.follow = 20; say("biscuit", "♥", "happy", 1.2); }
        if (dog.sceneBy === "pat") dog.sceneBy = null;
      })(), "pat");
      setTimeout(() => { if (dog.sceneBy === "pat" && dog.jobName !== "pat") dog.sceneBy = null; }, 8000);
    }
    vil.takeOffer = () => takeOffer(false); vil.petCat = (c) => petCat(c);   // (indoors: shared/village-house.js)
    function takeOffer(pocket = false) {
      const o = offer; if (!o || o.taken) return; o.taken = true;
      host.pipFace(mom.x, mom.y);
      vil.flags.offerPocket = pocket;
      vil.flags.offerTaken = o.kind;
    }
    vil.pipEvent = (kind) => {
      const p = host.pip();
      if (kind === "jig" || kind === "hit") startle(p.x, p.y, 70 * s);   // (a dance, a whack: the birds round him go)
      if ((kind === "emote" || kind === "jig") && dog.visible && !dog.den && dog.safe && !dog.sceneBy && near(p, dog, 70 * s) && dog.jobName !== "pat") {
        assign(dog, (function* () { dog.dir = dirOf(p.x - dog.x, p.y - dog.y); setAct(dog, "bark", 0.5); voice(dog, "arf"); yield 0.3; voice(dog, "arf"); yield 0.3; setAct(dog, "hop"); dog.wag = 2; yield 1.2; setAct(dog, "sit"); })(), "bark");
      }
      if (kind === "run") for (const c of CATS) if (c.visible && !c.stray && c.safe && !c.sceneBy && !c.perch && near(p, c, 26 * s) && c.act !== "nap") assign(c, (function* () { c.dir = dirOf(c.x - p.x, c.y - p.y); setAct(c, "hop", 0.4); yield 0.4; yield* moveTo(c, c.x + Math.sign(c.x - p.x || 1) * 24 * s, c.y + rnd(-6, 6) * s, { act: "trot", speed: 50 * s }); setAct(c, "sit"); yield 1; yield* act(c, "groom", 2); })(), "startle");
      if (kind === "hit") { const q = host.pip(); if (Math.hypot(q.x - gp.x, q.y - gp.y) < 150 * s) vil.gpCheer(); }
      if (kind === "run" && dog.visible && dog.safe && !dog.sceneBy && dog.follow <= 0 && near(p, dog, 34 * s) && Math.random() < 0.6) dog.follow = 4;
    };
    // NPCs notice Pip: Mom smiles and waves, GrandPip tips his head, Biscuit wags
    const noticed = { mom: -99, grandpip: -99, biscuit: -99 };
    function notice() {
      const p = host.pip();
      for (const n of NPCS) if (n.visible && !met[n.id] && near(p, n, 34 * s)) meet(n.id);
      if (mom.visible && !offer && near(p, mom, 46 * s) && vil.t - noticed.mom > 25 && ["walk", "stand", "sweep", "water"].includes(mom.act)) { noticed.mom = vil.t; mom.gesture = { name: "wave", t: 0, dur: 1.4 }; mom.face = "smile"; if (Math.random() < 0.5) say("mom", pick(["Hi, Pip!", "There's my boy!", "Hello, dear!"]), "happy"); }
      if (gp.visible && near(p, gp, 44 * s) && vil.t - noticed.grandpip > 25 && ["sit", "stand", "walk"].includes(gp.act)) { noticed.grandpip = vil.t; gp.gesture = { name: "nod", t: 0, dur: 1.0 }; if (Math.random() < 0.45) say("grandpip", pick(["Hm? Oh, it's you, sprout.", "Heh. Pip.", "Mind the flowers, now.", "Off on an adventure, are ya?", "Mornin'… or is it afternoon?"]), "happy"); }
      if (dog.visible && near(p, dog, 40 * s) && vil.t - noticed.biscuit > 8) { noticed.biscuit = vil.t; dog.wag = Math.max(dog.wag, 1.4); }
    }

    // ---------------------------------------------------------------------------------------------- story moments
    function* sceneWaitFree(...ns) { yield* waitUntil(() => ns.every((n) => n.safe && !n.pending), 40); }
    function* pieCaper() {
      log("The pie caper"); vil.flags.scene = "pie";
      yield* sceneWaitFree(gp, mom);
      // Mom (inside) opens the shutters and sets a pie on the sill
      let momDone = false, caught = false;
      mom.pending = function* () {
        if (!mom.inside) yield* goIn(mom);
        // from the counter with the pie, to the window (seen walking there), up to the glass, then back to her baking
        yield* moveIn(mom, L.indoor.counter, { face: "S" }); mom.held = "pie"; yield 0.6;
        yield* moveIn(mom, L.indoor.window, { face: "S" });
        vil.house.momWindow = "pie"; vil.house.shutters = 0; sfx("shutter", L.sill); yield 0.5; vil.house.shutters = 1; yield 1.1;
        vil.house.pie = { fresh: 1, t: 0, due: rnd(300, 600) }; mom.held = null; sfx("pieSet", L.sill); sfx("steam", L.sill); yield 0.8; vil.house.momWindow = null;
        yield* moveIn(mom, L.indoor.counter, { face: "E" });
        yield* waitUntil(() => vil.flags.reach, 60);
        // caught!
        yield* comeOut(mom);
        // (she stops a proper arm's length from him — on his left, the side she comes from — never in him)
        yield* moveTo(mom, Math.min(gp.x, L.sill.x - 7 * s) - 28 * s, Math.max(gp.y, L.sill.y) + 2 * s); mom.dir = "E";
        setAct(mom, "scold"); mom.face = "angry"; sfx("tsk", mom); say("mom", "Oh no you don't, Pa! Not 'til supper!", "angry", 3); caught = true;
        yield 2.4; setAct(mom, "scold"); mom.face = "smile";
        // she watches him shuffle off, hands on hips, shaking her head with a little smile
        yield* waitUntil(() => vil.flags.grumbling, 3);
        let wt = 0; yield (dt) => { wt += dt; mom.dir = dirOf(gp.x - mom.x, gp.y - mom.y); if (mom.act !== "watch") setAct(mom, "watch"); return !vil.flags.grumbling || wt > 14; };
        setAct(mom, "stand"); say("mom", pick(["That man…", "Silly old goose.", "Hm-hm-hm."]), "happy", 1.6); yield 1.4;
        yield* goIn(mom); momDone = true;
      };
      gp.pending = function* () {
        yield* waitUntil(() => vil.house.pie, 20);
        yield 2.5; gp.face = "dreamy"; say("grandpip", "Mmm? Is that…", "happy", 2); fx("smell", { x: L.sill.x, y: L.sill.y, z: 22 * s, vx: (gp.x - L.sill.x) / 2.4, life: 2.4 }); yield 2.4;
        yield* gpGetUp();
        yield* moveTo(gp, L.sill.x - 7 * s, L.sill.y, { act: "tiptoe", speed: 7 * s }); gp.dir = "NE";
        setAct(gp, "sniff"); gp.face = "dreamy"; say("grandpip", "mmmm…", "dreamy", 2.4);
        for (let i = 0; i < 3; i++) { fx("smell", { x: L.sill.x, y: L.sill.y, z: 22 * s, vx: -3 * s, vz: 4 * s, life: 1 }); yield 0.8; }
        setAct(gp, "reach", 0.8); vil.flags.reach = true; yield* waitUntil(() => caught, 10);   // (she walks from her counter to the door, then round)
        setAct(gp, "flinch", 0.5); gp.face = "surprised"; yield 0.6;
        gp.face = "grumpy"; sfx("grumble", gp); say("grandpip", "Hmph… back in my day…", "grumpy", 2.6); fx("cloud", { x: gp.x, y: gp.y, z: 46 * s, vz: 3 * s, life: 2.5 });
        yield 1.2;
        // shuffle back to the rocker, grumbling the whole way
        vil.flags.grumbling = true;
        const mutters = ["Can't a fella…", "In MY day…", "…just one little taste…", "Hmph!", "…bossy…", "Grumble grumble…"];
        let mt = 0.8;
        const walkBack = moveTo(gp, L.chairFront.x, L.chairFront.y, { act: "grumbleWalk", speed: 10 * s });
        for (let r = walkBack.next(); !r.done; r = walkBack.next()) {
          const w = r.value;
          if (typeof w === "function") yield (dt) => { mt -= dt; if (mt <= 0) { mt = rnd(1.4, 2.2); sfx("grumble", gp); say("grandpip", pick(mutters), "grumpy", 1.6); if (Math.random() < 0.5) fx("cloud", { x: gp.x, y: gp.y, z: 46 * s, vz: 3 * s, life: 1.8 }); } return w(dt); };
          else yield w;
        }
        vil.flags.grumbling = false;
        gp.face = "grumpy"; yield* gpToChair(); vil.chair.amp = 0.7;
        sfx("grumble", gp); say("grandpip", "Hmph.", "grumpy", 1.2);
        yield* gpRock(10); gp.face = "neutral";
      };
      yield* waitUntil(() => momDone && !gp.pending && gp.jobName === "life" && gp.safe, 90);
      vil.flags.reach = false; vil.flags.scene = null;
    }
    function* gpLeg() {
      log("GrandPip's chicken leg"); vil.flags.scene = "leg";
      yield* sceneWaitFree(gp, mom);
      let given = false, tossed = false, done = false;
      mom.pending = function* () {
        yield* comeOut(mom); mom.held = "leg";
        yield* moveTo(mom, L.chairSeat.x + 23 * s, L.chairSeat.y + 1 * s); mom.dir = "W";
        setAct(mom, "give", 0.7); say("mom", "Here you go, Pa.", "happy"); yield 0.7; mom.held = null; given = true;
        setAct(mom, "stand"); mom.face = "smile"; yield 1.4;
        fx("heart", { x: mom.x, y: mom.y, z: 48 * s, vz: 8 * s, life: 1.4, s: 2 }); sfx("heart", mom);
        yield* waitUntil(() => tossed, 12); yield 1.5;
        yield* goIn(mom);
      };
      gp.pending = function* () {
        yield* waitUntil(() => given, 30); gp.held = null; setAct(gp, "love", 1.8); gp.face = "happy"; love(gp, 34 * s); say("grandpip", "Ohh, bless you, dear!", "happy"); yield 1.8; gp.held = "leg";
        setAct(gp, "eat");
        for (let i = 0; i < 6; i++) { yield 0.45; sfx("chomp", gp); }
        gp.face = "happy"; yield 0.5;
        // the bone, for Biscuit
        if (dog.visible && !dog.inside) {
          say("grandpip", "Biscuit!", "happy", 1.4);
          callDog(function* () { dog.face = "happy"; dog.wag = 2; yield* moveTo(dog, L.gnawSpot.x, L.gnawSpot.y, { act: "run" }); dog.dir = "NW"; setAct(dog, "sit"); yield* waitUntil(() => vil.thrown?.landed, 10); setAct(dog, "catch", 0.5); yield 0.5; vil.thrown = null; dog.held = "bone"; dog.boneLeft = 1; setAct(dog, "gnaw"); let t = 0, g = 0; yield (dt) => { t += dt; g -= dt; dog.boneLeft = Math.max(0, 1 - t / 8); if (g <= 0) { sfx(Math.random() < 0.4 ? "petMunch" : "gnaw", dog); g = rnd(0.2, 0.4); } return t > 8; }; dog.held = null; setAct(dog, "lick", 1); sfx("petLap", dog); yield 1; setAct(dog, "love", 1.6); love(dog, 26 * s); yield 1.6; setAct(dog, "lick", 1); sfx("petLap", dog); yield 0.5; sfx("lick", dog); yield 0.5; setAct(dog, "sit"); });
          yield* waitUntil(() => dog.act === "sit" && Math.hypot(dog.x - L.gnawSpot.x, dog.y - L.gnawSpot.y) < 2, 6);
          setAct(gp, "toss", 0.8); yield 0.4; gp.held = null; sfx("whoosh", gp);
          vil.thrown = { from: { x: gp.x + 4 * s, y: gp.y, z: 30 * s }, to: { x: dog.x, y: dog.y, z: 12 * s }, t: 0, dur: 0.9 };
          tossed = true; yield 0.4;
        } else { gp.held = null; tossed = true; }
        setAct(gp, "sit"); gp.face = "smile"; done = true;
      };
      yield* waitUntil(() => done && !mom.pending && mom.inside && mom.jobName === "life", 60);
      vil.flags.scene = null;
    }
    function* pipFood(kind) {
      // Mom at the porch's edge: "Piiip! Supper!" until he comes (or she gives up for now)
      log(kind === "leg" ? "Pip's supper" : "Pie for Pip"); vil.flags.scene = kind === "leg" ? "supper" : "piePip";
      let finished = false, success = false;
      mom.pending = function* () {
        if (host.pipInside?.()) {
          // (he's indoors: at the kitchen table, at his place)
          mom.held = kind === "leg" ? "leg" : "slice";
          if (!(yield* serveAtTable(kind, null))) { mom.held = null; yield* goIn(mom); finished = true; return; }
        } else {
        if (mom.inside) yield* comeOut(mom);
        mom.held = kind === "leg" ? "leg" : "slice";
        yield* moveTo(mom, L.porchEdge.x, L.porchEdge.y); mom.dir = "S";
        offer = { kind, taken: false }; vil.flags.offerTaken = null;
        let t = 0, c = 0;
        setAct(mom, "call"); mom.face = "happy";
        yield (dt) => { t += dt; c -= dt; if (c <= 0) { say("mom", kind === "leg" ? "Pip! Supper's ready!" : "Piiip! Pie time!", "happy", 2.2); c = 5.5; } return vil.flags.offerTaken || t > 90; };
        if (!vil.flags.offerTaken) { offer = null; mom.held = null; say("mom", "I'll keep it warm!", "happy"); yield 1.6; yield* goIn(mom); finished = true; return; }
        }
        // he takes it
        setAct(mom, "give", 0.6); yield 0.5; mom.held = null; mom.face = "happy";
        const p = host.pipWorld?.() ?? host.pip();   // (where he really is: indoors, at the table)
        if (vil.flags.offerPocket) {
          // saved for later: into his pocket it goes
          vil.flags.offerPocket = false;
          host.pocket(kind === "leg" ? "leg" : "pieSlice");
          say("mom", pick(["Saving it for later? Good thinking!", "Don't let it get squished, now!", "For later? You're a smart one."]), "happy");
          setAct(mom, "laugh"); mom.face = "happy"; yield 1.8;
        } else if (kind === "leg") {
          const d1 = host.pipDo("eatLeg", {}) || 1.3; yield d1 * 0.4; sfx("bigChomp", p); fx("bone", { x: p.x, y: p.y, z: 20 * s, vx: rnd(-40, 40) * s, vz: 60 * s, grav: 260 * s, life: 2.2 }); yield d1 * 0.6;
          const d2 = host.pipDo("flex", {}) || 1.6; sfx("flex", p); fx("sparkle", { x: p.x + 8 * s, y: p.y, z: 26 * s, vz: 6 * s, life: 0.7 });
          setAct(mom, "clap"); sfx("ooh", mom); say("mom", "Ooooh! Aaaah!", "happy", 2.2);
          let cl = 0, tt = 0; yield (dt) => { tt += dt; cl -= dt; if (cl <= 0) { sfx("clap", mom); cl = 0.25; } if (Math.abs(tt - 0.7) < dt) sfx("aah", mom); if (Math.random() < dt * 3) fx("heart", { x: mom.x + rnd(-6, 6) * s, y: mom.y, z: 46 * s, vz: 12 * s, life: 1.2 }); return tt > d2; };
          host.heal(30); sfx("heal", p); fx("plus", { text: "+30", x: p.x, y: p.y, z: 44 * s, vz: 14 * s, life: 1.4, c: "#7ee38b", s: 1 });
        } else {
          const d = host.pipDo("eatPie", {}) || 1.1; sfx("clink", p); yield d * 0.5; sfx("bigChomp", p); sfx("crumbs", p);
          for (let i = 0; i < 10; i++) fx("crumb", { x: p.x, y: p.y, z: 26 * s, vx: rnd(-40, 40) * s, vz: rnd(20, 60) * s, grav: 240 * s, life: 0.9, c: pick(["#e8b870", "#c9853e", "#ff7a7a"]) });
          yield d * 0.5;
          host.sugarRush(30); sfx("sugar", p); fx("word", { text: "SUGAR RUSH!", x: p.x, y: p.y, z: 50 * s, vz: 12 * s, life: 1.6, c: "#ffd27a", s: 1 });
          setAct(mom, "clap"); mom.face = "laugh"; audio?.laugh("mom", mom); yield 1.6;
        }
        offer = null; success = true; setAct(mom, "stand"); mom.face = "smile"; yield 0.8;
        yield* goIn(mom); finished = true;
      };
      yield* waitUntil(() => finished, 200);
      vil.flags.scene = null;
      // (supper nobody came for: Mom's round didn't feed anyone, so the director tries again sooner: see "Mom's rounds")
      if (!success && kind === "leg") { const e = vil.serveLog.at(-1); if (e && e.kind === "meal") e.ok = false; }
      return success;
    }
    function* pieForAll() {
      log("Pie for everyone"); vil.flags.scene = "pieAll";
      yield* sceneWaitFree(gp, mom);
      let given = false, gpDone = false;
      mom.pending = function* () {
        if (vil.house.pie && !mom.inside) yield* goIn(mom);   // (the pie's on the sill: in for it first, so it doesn't just vanish)
        if (vil.house.pie && mom.inside) { yield* moveIn(mom, L.indoor.window, { face: "S" }); vil.house.momWindow = "take"; yield 0.8; vil.house.pie = null; mom.held = "pie"; vil.house.momWindow = null; yield 0.4; yield* moveIn(mom, L.indoor.counter, { face: "E" }); setAct(mom, "dustHands", 1.2); yield 1.2; mom.held = null; }
        yield* comeOut(mom); mom.held = "slices";
        yield* moveTo(mom, L.chairSeat.x + 23 * s, L.chairSeat.y + 1 * s); mom.dir = "W";
        setAct(mom, "give", 0.7); say("mom", "Pie for everyone!", "happy"); yield 0.7; given = true; mom.held = "slice";
        yield* waitUntil(() => gpDone, 10);
      };
      gp.pending = function* () {
        yield* waitUntil(() => given, 30); gp.held = null; setAct(gp, "love", 1.6); love(gp, 34 * s); say("grandpip", "For me?!", "happy"); yield 1.6; gp.held = "slice";
        setAct(gp, "overjoyed"); gp.face = "laugh"; say("grandpip", "Hoo-hoo! Pie!", "happy"); audio?.laugh("grandpip", { ...gp, n: 6 });
        let t = 0; yield (dt) => { t += dt; if (Math.random() < dt * 4) fx("heart", { x: gp.x + rnd(-6, 6) * s, y: gp.y, z: 36 * s, vz: 12 * s, life: 1.2 }); return t > 2.6; };
        setAct(gp, "eatPie"); gp.face = "happy"; sfx("clink", gp); for (let i = 0; i < 4; i++) { yield 0.55; sfx("chomp", gp); if (i === 1) say("grandpip", "Mmm-mm!", "happy", 1.2); } yield 0.4; gp.held = null; gp.face = "happy"; sfx("ahh", gp); setAct(gp, "sit"); gpDone = true;
      };
      yield* waitUntil(() => gpDone && !mom.pending, 40);
      // then Pip's slice (Mom keeps holding hers out at the porch edge)
      return yield* pipFood("pie");
    }

    // ---------------------------------------------------------------------------------------------- Mom's rounds
    // (the owner, Oct 2026: "make sure Mom actually feeds people every 10–15 minutes or so, or gives a glass of milk or
    // water or something.") Every 10–13 minutes of village time (never more than 15, never two within 5) Mom brings
    // someone something: a meal from the story (the chicken leg, Pip's supper, pie for everyone) or one of these rounds:
    // a glass of milk, water, lemonade or sweet tea (now and then a snack: apple slices, cookies, bread and jam) for Pip
    // (most often), GrandPip in his rocker, or both. The director (below) keeps meals and rounds on that one rhythm.
    // Drinks aren't meals (no vil.eatGap); snacks are (they go in vil.eatLog). Daytime only; in the rain GrandPip on the
    // porch still gets his, Pip only if he's up under the porch roof (otherwise she waits).
    //   vil.serveLog [{ t, kind: "meal"|"drink"|"snack", what, who: "pip"|"gp"|"both", ok }] · vil.serveNext (village s)
    //   What the styles draw: npc.held "glass" with npc.glass { kind: "milk"|"water"|"lemonade"|"tea", level 0..1, n }
    //   (n 2: two glasses on a little tray); npc.held "snack" with npc.snack "apples"|"cookies"|"jam" (a plate of them);
    //   GrandPip eating his holds the piece: npc.held "appleSlice"|"cookie"|"jamBread" (act "eat"); GrandPip act "sip"
    //   (seated: the glass up to his mouth and tipped, k 0..1: up 0–0.3, drinking 0.3–0.75, down). Pip: game.js's
    //   host.pipDrink(kind, onBack) (the shared "drink" anim) and host.pipSnack(piece) (eatFruit with that piece).
    const DRINKS = { milk: "milk", water: "water", lemonade: "lemonade", tea: "sweet tea" };
    const SNACKS = { apples: { piece: "appleSlice", name: "apple slices" }, cookies: { piece: "cookie", name: "cookies" }, jam: { piece: "jamBread", name: "bread and jam" } };
    vil.DRINKS = DRINKS; vil.SNACKS = SNACKS;
    vil.serveLog = []; vil.serveGap = [600, 780]; vil.serveMin = 300;
    vil.serveNext = rnd(150, 300);                 // (the first round comes early on)
    const lastServe = () => vil.serveLog.at(-1) ?? null;
    function served(kind, what, who) {
      const e = { t: vil.t, kind, what, who, ok: true };
      vil.serveLog.push(e); if (vil.serveLog.length > 60) vil.serveLog.shift();
      vil.serveNext = vil.t + rnd(vil.serveGap[0], vil.serveGap[1]);
      return e;
    }
    const DRINK_FOR = { pip: [["milk", 45], ["lemonade", 25], ["water", 20], ["tea", 10]], gp: [["tea", 45], ["lemonade", 20], ["water", 20], ["milk", 15]], both: [["lemonade", 35], ["tea", 30], ["milk", 20], ["water", 15]] };
    const weighted = (list) => { let r = Math.random() * list.reduce((a, q) => a + q[1], 0); for (const [v, w] of list) { if ((r -= w) <= 0) return v; } return list[0][0]; };
    const PIP_CALL = {
      milk: ["Have a glass of milk, sweetie!", "Pip! A nice cold glass of milk!", "Piiip! Milk!"],
      water: ["Pip! A nice cold glass of water!", "Piiip! Come have some water, sweetie!"],
      lemonade: ["Piiip! Fresh lemonade!", "Pip! I made lemonade, sweetie!"],
      tea: ["Pip! Sweet tea, sweetie!", "Piiip! A glass of sweet tea!"],
    };
    const GP_GIVE = { milk: "Brought you some milk, Pa.", water: "A cold glass of water, Pa. Drink up!", lemonade: "Fresh lemonade, Pa!", tea: "Here, Pa: a nice glass of sweet tea." };
    // who it's for, and what: Pip if he's about (not in his hay bed; in the rain only up on the porch), GrandPip if he's
    // in his rocker on the porch (not off on a walk, not inside). force: { kind, who, what } (a moment button, a test)
    function planRound(force = {}) {
      const p = host.pip(), rain = wet();
      const pipOk = !["lying", "lieDown"].includes(p.state) && (!rain || onPorch(p) || host.pipInside?.());
      const gpOk = gp.visible && !gp.inside && gp.seated && !gp.sceneBy && !vil.flags.walk && Math.hypot(gp.x - L.chairSeat.x, gp.y - L.chairSeat.y) < 6 * s;
      const r = Math.random();
      const who = force.who ?? (pipOk && gpOk ? (r < 0.55 ? "pip" : r < 0.78 ? "gp" : "both") : pipOk ? "pip" : gpOk ? "gp" : null);
      if (!who) return null;
      const kind = force.kind ?? (eatWait() <= 0 && Math.random() < 0.3 ? "snack" : "drink");
      const what = force.what && (DRINKS[force.what] || SNACKS[force.what]) ? force.what : kind === "snack" ? (SNACKS[vil.cookedSnack] ? vil.cookedSnack : pick(Object.keys(SNACKS))) : weighted(DRINK_FOR[who]);
      if (kind === "snack" && what === vil.cookedSnack) vil.cookedSnack = null;   // (what she baked: shared/village-kitchen.js)
      return { kind, what, who, pip: who !== "gp", gp: who !== "pip" };
    }
    // an empty glass back into Mom's hands (two make a little tray)
    function glassBack(kind) { const n = mom.held === "glass" && mom.glass ? Math.min(2, mom.glass.n + 1) : 1; mom.held = "glass"; mom.glass = { kind, level: 0, n }; }
    // the round itself, on the stage (Mom, and GrandPip if it's for him too)
    function roundScene(plan) { return scene(plan.kind, plan.gp ? ["mom", "grandpip"] : ["mom"], () => momRound(plan), { wait: 120, prio: 2 }); }
    function* momRound(plan) {
      const D = plan.kind === "drink", name = D ? DRINKS[plan.what] : SNACKS[plan.what].name;
      log(`Mom brings ${name} for ${plan.who === "both" ? "Pip and GrandPip" : plan.who === "pip" ? "Pip" : "GrandPip"}`); vil.flags.scene = plan.kind;
      yield* sceneWaitFree(...(plan.gp ? [gp, mom] : [mom]));
      if (!D) { vil.eatLog.push({ t: vil.t, k: "snack" }); if (vil.eatLog.length > 40) vil.eatLog.shift(); }
      const entry = served(plan.kind, plan.what, plan.who);
      let given = false, gpDone = !plan.gp, collected = !(plan.gp && D), finished = false, pipOk = false;
      const toChair = () => moveTo(mom, L.chairSeat.x + 23 * s, L.chairSeat.y + 1 * s, { face: "W" });
      mom.pending = function* () {
        // into the kitchen for it (seen through the window): poured at the counter, then out of the door with it
        if (!mom.inside) yield* goIn(mom);
        yield* moveIn(mom, L.indoor.counter, { face: "E" }); setAct(mom, "stand"); yield 0.4;
        if (D) { mom.held = "glass"; mom.glass = { kind: plan.what, level: 1, n: plan.who === "both" ? 2 : 1 }; sfx("trickle", L.sill); yield 1.0; sfx("clink", L.sill); }
        else { mom.held = "snack"; mom.snack = plan.what; sfx("clink", L.sill); yield 0.8; }
        yield 0.3;
        if (plan.gp || !host.pipInside?.()) yield* comeOut(mom);   // (just for Pip, and he's indoors: she serves him at the table)
        if (plan.gp) {
          yield* toChair();
          setAct(mom, "give", 0.7); say("mom", D ? GP_GIVE[plan.what] : `Some ${name} for you, Pa.`, "happy", 2.2); yield 0.7;
          given = true; sfx("clink", mom);
          if (D) { if (mom.glass.n > 1) mom.glass = { ...mom.glass, n: mom.glass.n - 1 }; else { mom.held = null; mom.glass = null; } }
          setAct(mom, "stand"); mom.face = "smile"; yield 1.2;
          if (!D) yield* waitUntil(() => gpDone, 12);          // (the plate stays with her while he has his)
        }
        if (plan.pip) pipOk = yield* offerPip(plan);
        // GrandPip's glass: back for it when he's done (indoors in the meantime, if he's still sipping)
        if (!collected) {
          if (!gpDone) {
            if (!mom.held) say("mom", pick(["I'll be back for that glass, Pa.", "Enjoy it, Pa."]), "happy", 1.8);
            yield* goIn(mom); if (mom.held) { yield* moveIn(mom, L.indoor.counter, { face: "E" }); mom.held = null; mom.glass = null; sfx("clink", L.sill); }
            yield* waitUntil(() => gpDone, 90); yield rnd(4, 8);
            yield* comeOut(mom);
          }
          yield* toChair();
          setAct(mom, "give", 0.6); say("mom", pick(["All done, Pa?", "I'll take that, Pa.", "Finished? I'll take that."]), "happy", 1.8); yield 0.5;
          collected = true; sfx("clink", mom); glassBack(plan.what); setAct(mom, "stand"); yield 1.4;
        }
        yield* goIn(mom);
        mom.held = null; mom.glass = null; mom.snack = null;
        finished = true;
      };
      if (plan.gp) gp.pending = function* () {
        if (!gp.seated || gp.inside) yield* gpToChair();
        yield* waitUntil(() => given, 50);
        if (!given) { gpDone = true; collected = true; return; }
        gp.face = "happy"; gp.gesture = { name: "nod", t: 0, dur: 1 };
        if (D) {
          gp.held = "glass"; gp.glass = { kind: plan.what, level: 1, n: 1 };
          say("grandpip", pick(["Ohh, thank you, dear.", "Well, aren't you a peach.", "Bless you, dear."]), "happy", 2); yield 1.8;
          // three slow sips, rocking in between, a little "Mm." each time; the glass gets emptier
          for (let i = 0; i < 3; i++) {
            setAct(gp, "sip", 2.0); gp.face = "content";
            const from = gp.glass.level, to = Math.max(0, 1 - (i + 1) / 3); let t = 0, g = 0;
            yield (dt) => { t += dt; if (t > 0.6) gp.glass.level = from + (to - from) * clamp((t - 0.6) / 0.9, 0, 1); if ((g === 0 && t > 0.8) || (g === 1 && t > 1.25)) { g++; sfx("gulp", gp); } return t >= 2.0; };
            gp.glass.level = to; setAct(gp, "sit"); gp.face = "happy";
            say("grandpip", i < 2 ? pick(["Mm.", "Mmm.", "Mm-hm."]) : pick(["Ahh. Hits the spot.", "Mm-mm. Just right.", "That's the stuff."]), "happy", 1.4);
            if (i === 2) sfx("ahh", gp);
            yield i < 2 ? rnd(2.5, 4) : 1.5;
          }
          gpDone = true; vil.chair.amp = 0.6;
          // the empty glass in his hand, rocking, till she comes for it
          yield* waitUntil(() => collected, 150);
          gp.held = null; gp.glass = null; gp.gesture = { name: "nod", t: 0, dur: 1 };
          yield 0.6; say("grandpip", pick(["Thank you, dear.", "Much obliged.", "You spoil me."]), "happy", 1.6); yield 1.2;
        } else {
          gp.held = SNACKS[plan.what].piece; say("grandpip", pick(["Ooh, don't mind if I do.", "Well, now! Thank you, dear."]), "happy", 1.8); yield 1.2;
          setAct(gp, "eat"); for (let i = 0; i < 4; i++) { yield 0.45; sfx(plan.what === "apples" ? "crunch" : "chomp", gp); }
          gp.held = null; setAct(gp, "sit"); gp.face = "happy"; say("grandpip", pick(["Mm! Delicious.", "Mm-mm-mm.", "Finest kind."]), "happy", 1.4); yield 1.0;
          gpDone = true;
        }
        setAct(gp, "sit");
      };
      yield* waitUntil(() => finished && gpDone && collected && !gp.pending, 300);
      if (gp.held === "glass") { gp.held = null; gp.glass = null; }
      offer = null; vil.flags.scene = null;
      entry.ok = pipOk || (plan.gp && given);
      return entry.ok;
    }
    // Pip's indoors (the walkable cottage, shared/village-house.js): she takes it to the kitchen table, sets it at his
    // place and calls him to it ("Drink the milk" there: he comes, stands at his place, has it; she's right beside him).
    // Returns whether he came. vil.offerIn { kind, what, at: "table", taken } is what the house shows and asks for.
    function* serveAtTable(kind, what, calls = null, label = null) {
      vil.serving = vil.rt + 100;   // (until: the house walks her round to beside his place at the table)
      let came = false;
      try {
      if (!mom.inside) yield* goIn(mom);
      yield* moveIn(mom, L.indoor.table, { face: "N" });
      const held = mom.held, glass = mom.glass;
      if (kind !== "clothes") { mom.held = null; mom.glass = null; sfx("clink", L.sill); }
      offer = { kind, what, taken: false, inside: true }; vil.flags.offerTaken = null;
      vil.offerIn = { kind, what, at: "table", taken: false, until: vil.rt + 85, label };   // (until: never left lying there if the scene's dropped)
      const nm = kind === "drink" ? DRINKS[what] ?? "milk" : kind === "snack" ? SNACKS[what]?.name ?? "snack" : null;
      const lines = calls ?? (kind === "drink" ? [`Pip! Your ${nm}'s on the table, sweetie!`, `Come sit, sweetie! ${nm[0].toUpperCase() + nm.slice(1)} at your place!`]
        : kind === "snack" ? [`Pip! Some ${nm} for you, on the table!`, "Snack's on the table, sweetie!"]
        : kind === "leg" ? ["Pip! Supper's on the table!", "Come and eat, sweetie! Supper!"] : ["Piiip! Pie's on the table!", "Pie at your place, sweetie!"]);
      let t = 0, c = 0; setAct(mom, kind === "clothes" ? "hold" : "call"); mom.face = "happy";
      yield (dt) => { t += dt; c -= dt; if (c <= 0) { say("mom", pick(lines), "happy", 2.4); c = 7; if (t > 1 && kind !== "clothes") setAct(mom, "stand"); } return vil.flags.offerTaken || t > 75 || !host.pipInside?.(); };
      vil.offerIn = null;
      if (!vil.flags.offerTaken) {
        offer = null; setAct(mom, "stand"); mom.face = "smile";
        say("mom", pick(["I'll keep it for later, sweetie.", "Never mind. I'll save it for later."]), "happy", 2.2); yield 1.6;
        return false;
      }
      if (kind === "drink" && glass?.n > 1) { mom.held = held; mom.glass = { ...glass, n: glass.n - 1 }; }
      came = true;
      return true;
      } finally { vil.serving = came ? vil.rt + 9 : 0; }   // (he came: she stays right beside him while he has it, and for her "milk mustache!")
    }
    // Pip's part: at the porch's edge with it held out (the offer flow: an arrow over her, "Drink the milk" on E). He
    // drinks it right there and hands her back the glass; if he doesn't come, she takes it back in for later
    function* offerPip(plan) {
      const D = plan.kind === "drink";
      if (host.pipInside?.()) { if (!(yield* serveAtTable(plan.kind, plan.what))) return false; }
      else {
      yield* moveTo(mom, L.porchEdge.x, L.porchEdge.y); mom.dir = "S";
      offer = { kind: plan.kind, what: plan.what, taken: false }; vil.flags.offerTaken = null;
      const lines = D ? PIP_CALL[plan.what] : [`Pip! I brought you some ${SNACKS[plan.what].name}!`, "Piiip! Snack time!", `Pip, sweetie! ${SNACKS[plan.what].name[0].toUpperCase() + SNACKS[plan.what].name.slice(1)}!`];
      let t = 0, c = 0; setAct(mom, "call"); mom.face = "happy";
      yield (dt) => { t += dt; c -= dt; if (c <= 0) { const p = host.pip(); say("mom", wet() && !onPorch(p) ? pick(["Come up on the porch, sweetie, out of the rain!", "Pip! Up here, out of the wet!"]) : pick(lines), "happy", 2.4); c = 6; } return vil.flags.offerTaken || t > 75; };
      if (!vil.flags.offerTaken) {
        offer = null; setAct(mom, "stand"); mom.face = "smile";
        say("mom", pick(["I'll leave it for later, then.", "Never mind, sweetie. I'll save it for later.", "Off adventuring, is he? Later, then."]), "happy", 2.4); yield 2;
        return false;
      }
      }
      vil.flags.offerTaken = null; vil.flags.offerPocket = false;
      setAct(mom, "give", 0.6); yield 0.5; sfx("clink", mom); mom.face = "happy";
      if (D) {
        if ((mom.glass?.n ?? 1) > 1) mom.glass = { ...mom.glass, n: mom.glass.n - 1 }; else { mom.held = null; mom.glass = null; }
        setAct(mom, "stand");
        let back = false;
        const d = host.pipDrink ? host.pipDrink(plan.what, () => { back = true; }) : 0;
        if (!d) back = true;
        yield* waitUntil(() => back, (d || 0) + 2);
        // the empty glass, back into her hands
        setAct(mom, "give", 0.5); yield 0.35; sfx("clink", mom); glassBack(plan.what);
        if (plan.what === "milk") { say("mom", pick(["Ha! Look at that milk mustache!", "Oh, you've got a milk mustache!"]), "happy", 2.2); setAct(mom, "laugh"); audio?.laugh("mom", mom); }
        else { say("mom", pick(["Good boy!", "That's my boy!", "There we go!"]), "happy", 1.8); setAct(mom, "clap"); }
        yield 1.8;
      } else {
        setAct(mom, "stand");
        const d = host.pipSnack ? host.pipSnack(SNACKS[plan.what].piece) : 0;
        yield Math.max(1, d || 1);
        say("mom", pick(["Good, aren't they?", "Not too many, now!", "Yummy?"]), "happy", 1.8); yield 1.2;
      }
      offer = null; setAct(mom, "stand"); mom.face = "smile"; yield 0.6;
      return true;
    }

    // ---------------------------------------------------------------------------------------------- night and morning
    function* bedtime(fast) {
      log("Bedtime"); vil.flags.scene = "bed"; vil.flags.bed = true;
      const sp = fast ? 3 : 1;
      vil.speedBoost = sp;
      audio?.song.stop(); vil.flags.stopBanjo = true; offer = null;
      for (const n of [gp, mom, dog]) { n.pending = null; n.held = n.held === "banjo" ? "banjo" : null; n.bubble = null; }
      broom.visible = true; can.visible = true; vil.items = vil.items.filter((i) => !i.tmp);
      let momReady = false, gpIn = false, dogIn = false;
      assign(mom, (function* () {
        if (mom.inside) yield* comeOut(mom);
        yield* moveTo(mom, L.lanternPt.x, L.lanternPt.y); mom.dir = "N";
        setAct(mom, "lightLantern", 1.5); yield 0.9; vil.house.lantern = 1; sfx("lantern", L.lantern); yield 0.6;
        mom.dir = "S"; setAct(mom, "call"); say("mom", "Time for bed!", "happy", 2.2); yield 2.2;
        momReady = true;
        yield* waitUntil(() => gpIn && dogIn, 30);
        // in, across to the hearth (seen in the window) to bank the fire, then the candle and across the kitchen to the
        // stairs at the back, and up to her room
        yield* goIn(mom);
        yield* moveIn(mom, L.indoor.hearth, { face: "W" });
        sfx("log", L.sill); for (let i = 0; i < 14; i++) fx("spark", { x: L.indoor.hearth + 2 * s + rnd(-4, 4) * s, y: L.house.front, z: (L.gpWindow ?? L.window).z0 + 4 * s, vx: rnd(-8, 8) * s, vz: rnd(10, 30) * s, life: 0.8 }); sfx("spark", L.sill);
        vil.house.hearth = 1; setAct(mom, "dustHands", 1.4); yield 2;
        mom.held = "candle"; vil.house.candleAt = 0; yield 0.4;
        { const x0 = mom.x, x1 = L.indoor.stairs; yield* moveIn(mom, x1, { until: () => { vil.house.candleAt = clamp((mom.x - x0) / (x1 - x0), 0, 1); return false; } }); }
        mom.held = null; vil.house.inside.mom = "bed"; vil.house.candle = 1; vil.house.candleAt = null; yield 4;
        sfx("blow", { x: L.upWindow.x, y: L.house.front }); vil.house.candle = 0; vil.house.inside.mom = "asleep";
        vil.house.night = true; vil.flags.scene = null; vil.flags.bed = false; vil.speedBoost = 1;
        log("Everyone's asleep");
      })(), "bed");
      assign(gp, (function* () {
        yield* waitUntil(() => momReady, 20);
        // (already indoors, in his armchair or his room: shared/village-homelife.js puts his book and spectacles away)
        if (gp.inside) { vil.homeLife?.tidy?.(); if (gp.seated && vil.homeLife?.windDown) yield* vil.homeLife.windDown(); if (gp.seated) { gp.face = "tired"; setAct(gp, "yawn", 1.6); sfx("yawn", gp); yield 1.6; setAct(gp, "getUp", 1.2); yield 1.2; gp.seated = false; } gpIn = true; gp.held = null; }
        else {
        if (gp.seated) { gp.face = "tired"; setAct(gp, "yawn", 1.6); sfx("yawn", gp); yield 1.6; if (gp.held !== "banjo") yield* gpPickBanjo(); yield* gpGetUp(); gp.held = "banjo"; }
        else { gp.held = null; banjo.visible = false; gp.held = "banjo"; }
        // in, to his armchair by the fire (seen in the kitchen window) for a little warm, then off to his room (seen in his
        // own window) and into bed
        yield* goIn(gp); gpIn = true; gp.held = null;
        }
        yield* moveIn(gp, L.indoor.armchair); gp.dir = "SE"; gp.seated = true; setAct(gp, "sit"); vil.house.inside.grandpip = "armchair";
        yield 6;
        vil.house.inside.grandpip = null; gp.seated = false; setAct(gp, "stand"); gp.face = "tired"; yield 0.5;
        yield* moveIn(gp, L.indoor.gpBed, { face: "S" }); setAct(gp, "yawn", 1.6); yield 1.6;
        vil.house.inside.grandpip = "asleep"; setAct(gp, "stand");
      })(), "bed");
      assign(dog, (function* () {
        yield* waitUntil(() => momReady, 20);
        // off to his own dog house for the night (in the doorway or right inside), asleep before Mom goes in
        if (dog.inside || !dog.visible) yield* comeOut(dog);
        dog.follow = 0; if (!dog.den) yield* denGoIn({ deep: Math.random() < 0.5 });
        setAct(dog, "denNap"); dog.face = "sleep"; dogIn = true;
      })(), "bed");
      yield* waitUntil(() => vil.house.night, 120);
    }
    function nightNow() {
      // straight to the resting state (opening the page at night, or a fast-forward)
      audio?.song.stop();
      for (const n of [gp, mom, dog]) { n.job = null; n.pending = null; n.held = null; n.bubble = null; n.visible = false; n.inside = true; n.seated = false; n.interrupt = null; n.stack = []; n.attention = null; }
      mom.x = L.indoor.stairs; gp.x = L.indoor.gpBed; mom.y = gp.y = L.indoor.y;   // (upstairs in her bed; in his)
      { const c = patches; c.job = null; c.perch = false; c.visible = true; c.inside = false; c.zOver = null; c.sortY = null; c.lap = false; c.inZ = 0; c.inSill = null; c.held = null; vil.catStandoff = null; if (vil.cats) vil.cats.yarnIn = null; c.x = L.lanternPt.x + 2 * s; c.y = L.porch.y0 + 9 * s; c.act = "nap"; c.face = "sleep"; }
      // (Soot carries on wherever he is: he's never whisked away; his own life sends him to the roof or off for the night)
      denPlace();                                       // (Biscuit sleeps in his dog house)
      vil.house.inside = { grandpip: "asleep", mom: "asleep", biscuit: null };
      Object.assign(vil.house, { lantern: 1, hearth: 1, candle: 0, candleAt: null, night: true, door: 0, momPass: null, momWindow: null });
      banjo.visible = false; broom.visible = true; can.visible = true; offer = null; vil.flags = {}; vil.speedBoost = 1;
      log("Night: everyone's asleep");
    }
    function* morning(fast) {
      log("Morning"); vil.flags.scene = "morning"; vil.speedBoost = fast ? 2.5 : 1;
      sfx("rooster");
      // up: Mom comes down the stairs at the back of the kitchen (and on through it to the door), GrandPip gets out of bed
      // in his little room (and walks round to the door)
      vil.house.night = false; vil.house.inside.mom = null; vil.house.inside.grandpip = null;
      if (mom.inside) { mom.x = L.indoor.stairs; mom.y = L.indoor.y; mom.dir = "W"; setAct(mom, "stand"); }
      if (gp.inside) { gp.x = L.indoor.gpBed; gp.y = L.indoor.y; gp.dir = "S"; gp.seated = false; setAct(gp, "stand"); }
      let t = 0; yield (dt) => { t += dt; vil.house.lantern = Math.max(0, 1 - t / 3); vil.house.hearth = Math.max(0.35, 1 - t / 4); return t > 3; };
      vil.house.shutters = 0; sfx("shutter", L.sill); yield 0.4; vil.house.shutters = 1;
      let momOut = false, gpOut = false;
      assign(mom, (function* () { yield* momWater(); momOut = true; })(), "morning");
      yield 3;
      assign(gp, (function* () {
        yield* comeOut(gp); gp.held = "banjo"; gp.face = "tired"; setAct(gp, "yawn", 1.6); sfx("yawn", gp); say("grandpip", "Hoo… mornin'.", "tired"); yield 1.8;
        gp.face = "neutral"; yield* moveTo(gp, L.chairFront.x, L.chairFront.y, { wander: 0.3 }); gp.dir = "S"; gp.navAllow = "chair"; gp.x = L.chairSeat.x; gp.y = L.chairSeat.y;
        setAct(gp, "sitDown", 1.4); sfx("groan", gp); yield 1.4; gp.seated = true; setAct(gp, "sit"); gpOut = true;
      })(), "morning");
      yield 1.5;
      assign(dog, (function* () {
        // out of his dog house: awake, the big stretch out of the door, a shake (or out of the cottage, if he slept in there)
        if (dog.den) { setAct(dog, "denLie"); dog.face = "neutral"; yield 1.2; yield* denLeave(); } else yield* comeOut(dog);
        dog.face = "happy"; dog.wag = 2.5; voice(dog, "arf");
        yield* moveTo(dog, L.stepBot.x, L.stepBot.y + 6 * s, { act: "run", speed: 70 * s });
        // zoomies
        const c = { x: (L.yard.x0 + L.yard.x1) / 2, y: (L.yard.y0 + L.yard.y1) / 2 + 10 * s }; let a = 0, tt = 0;
        setAct(dog, "run");
        yield (dt) => { tt += dt; a += dt * 3.2; const nx = c.x + Math.cos(a) * 55 * s, ny = c.y + Math.sin(a) * 22 * s; dog.dir = dirOf(nx - dog.x, ny - dog.y); dog.x = nx; dog.y = ny; if (Math.random() < dt * 2) voice(dog, "yip"); if (Math.random() < dt * 8) fx("dust", { x: dog.x, y: dog.y, life: 0.5, vz: 6 * s }); return tt > 5; };
        setAct(dog, "sit"); voice(dog, "pant"); yield 1.2;
      })(), "morning");
      yield* waitUntil(() => momOut && gpOut, 60);
      vil.flags.scene = null; vil.speedBoost = 1;
    }

    // ---------------------------------------------------------------------------------------------- the stage
    const stageS = { name: null, prio: 0, cast: new Set(), since: 0 };
    vil.stage = stageS;
    // which scenes may run inside another (the same character carrying on: his pipe and his cheering are part of his walk)
    const NEST = { pipe: ["walk"], cheer: ["walk"] };
    const castOf = (ids) => ids.map((id) => vil.npcs[id]).filter(Boolean);
    // (a moment that's been asked for, or a round of Mom's that's due, holds the stage for itself (vil.reserved) while it waits
    // for the scene before it to finish: the everyday showpieces (prio 1) don't jump in ahead of it)
    function canTake(ids, prio = 1, name = null) { if (stageS.name && prio < 3) return false; if (prio < 2 && vil.reserved && vil.rt < vil.reserved.until && vil.reserved.id !== name) return false; return castOf(ids).every((n) => (!n.sceneBy && !n.attention) || prio >= 3); }   // (the moment that holds the reservation may take it)
    function takeStage(name, ids, prio, join = []) {
      if (stageS.name) endScene();
      vil.reserved = null;
      stageS.name = name; stageS.prio = prio; stageS.since = vil.t; stageS.cast = new Set();
      for (const n of castOf(ids)) { n.sceneBy = name; stageS.cast.add(n.id); }
      for (const n of castOf(join)) if (!n.sceneBy && n.visible) { n.sceneBy = name; stageS.cast.add(n.id); }
    }
    function endScene(name) {
      if (name && stageS.name !== name) return;
      for (const n of NPCS) if (n.sceneBy === stageS.name) n.sceneBy = null;
      stageS.name = null; stageS.prio = 0; stageS.cast = new Set();
    }
    vil.endScene = endScene;
    // run a scene on the stage: wait for it (if asked), claim it and the cast, play the body, always release
    function* scene(name, ids, body, { prio = 1, wait = 0, join = [] } = {}) {
      if (stageS.name && (NEST[name] ?? []).includes(stageS.name) && ids.every((id) => stageS.cast.has(id))) { yield* body(); return true; }
      if (wait) { let t = 0; yield (dt) => (t += dt) > wait || canTake(ids, prio, name); }
      if (!canTake(ids, prio, name)) return false;
      takeStage(name, ids, prio, join);
      try { yield* body(); } finally { endScene(name); }
      return true;
    }
    function staged(name, ids, fn, opts = {}) { return function* (...args) { const r = yield* scene(name, typeof ids === "function" ? ids(...args) : ids, () => fn(...args), opts); return r; }; }
    // the showpieces, each on the stage (the plain ones carry on in the background)
    gpBanjo = staged("banjo", ["grandpip"], gpBanjo);
    gpWalkabout = staged("walk", ["grandpip"], gpWalkabout, { join: ["biscuit"] });
    gpPipe = staged("pipe", ["grandpip"], gpPipe);
    momChat = staged("chat", ["mom", "grandpip"], momChat);
    momQuilt = staged("quilt", ["mom", "grandpip"], momQuilt);
    momFeed = staged("feed", ["mom"], momFeed, { join: ["biscuit", "patches"] });
    knitGift = staged("gift", ["mom"], knitGift, { wait: 60, prio: 2 });
    catTag = staged("tag", (c, o) => [c.id, o.id], catTag);
    catThief = staged("thief", (c) => [c.id], catThief);
    catYarn = staged("yarn", (c) => [c.id], catYarn);
    catStalk = staged("stalk", (c) => [c.id], catStalk);
    momFetchYarn = staged("fetchYarn", ["mom"], momFetchYarn, { wait: 30 });
    const _cheer = gpCheer; gpCheer = staged("cheer", ["grandpip"], _cheer);
    // a moment asked for while the stage is busy waits its turn
    vil.queued = [];
    function tickQueue() { if (vil.queued.length && !stageS.name && !dir.job && !(vil.reserved && vil.rt < vil.reserved.until)) vil.trigger(vil.queued.shift()); }
    vil.tickQueue = tickQueue;
    // the scene-making tools, for a story told from its own file (letter.js: the storm): the same stage, the same moves
    vil.attn = V.Attention?.install(vil, { host, L, s, NPCS, stage: stageS, setAct, dirOf, say, moveTo, comeOut, goIn, gpSetBanjo }) ?? null;   // (Pip can always talk to Mom and GrandPip: shared/village-attention.js)
    vil.kit = { nightNow, scene, startScene, assign, setAct, moveTo, moveIn, waitUntil, comeOut, goIn, gpGetUp, gpToChair, gpPickBanjo, denGoIn, denLeave, say, voice, sfx, fx, love, dirOf, stage: stageS, npcs: NPCS, banjo, dir: () => dir,
      // (creator C27: the family's little habits and props, for the moments written as data (shared/village-scene-moments.js),
      // and the two moments themselves as they're called from here (with the dev switch), for its tests)
      habits: { sigh, mannerism: momMannerism, jig: momJigIfBanjo, laundryFresh, log }, moments: { laundry: () => momLaundry(), quilt: () => momQuilt() } };
    // GrandPip's indoor life (reading, the banjo by the fire, his three tunes; shared/village-homelife.js)
    if (V.Kitchen) { V.Kitchen.install(vil, { ...vil.kit, host, audio, L, s, log }); vil.kitchen._chore = () => momChore(() => false)._ctx; }   // (Mom's recipes)
    vil.homeLife = V.HomeLife?.install(vil, { ...vil.kit, host, audio, L, s, gpSetBanjo, gpPipe: (seated) => gpPipe(seated), sigh, staged, pendingFor, log, wet, canBanjo, inSc, inFy }) ?? null;

    // ---------------------------------------------------------------------------------------------- the groove
    // while GrandPip plays and all is well, just about everything keeps time with the banjo: Pip dances (game.js),
    // Biscuit and the cats bop along, and the trees, the dummy and the worms sway (both renderers read these numbers)
    const BPM = V.Audio?.BPM ?? 132;
    const groove = { on: false, amt: 0, beat: 0, pulse: 0, sway: 0, bar: 0, t0: 0 };
    vil.groove = groove; V.groove = groove;
    {
      let sd = 4242; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const B = L.bounds, G = L.garden, inGarden = (q) => G && q.x > G.x0 - 6 && q.x < G.x1 + 6 && q.y > G.y0 - 6 && q.y < G.y1 + 6;
      const X0 = L.yardX0 ?? B.x0, spot = () => ({ x: X0 + 10 + r() * (B.x1 - X0 - 20), y: L.porch.y1 + 6 + r() * (B.y1 - L.porch.y1 - 12), ph: r() * 6.28 });
      vil.plants = {
        tufts: Array.from({ length: 80 }, () => ({ ...spot(), h: 3 + Math.floor(r() * 3) })).filter((q) => !inGarden(q)),
        flowers: Array.from({ length: 34 }, () => ({ ...spot(), h: 3 + Math.floor(r() * 3), c: ["#ffffff", "#ffe070", "#ff9ecb", "#b49aff", "#ff9a4a"][Math.floor(r() * 5)] })).filter((q) => !inGarden(q)),
      };
      // the road's verges: tall grass and wildflowers along both sides, a few low tufts on its grassy crown, and a scatter
      // across the back meadow (not behind the cottage, nor on the footpath). Their own seed: the yard's plants stay put
      const Rd = L.road, FP = L.footpath, r2 = (() => { let q = 977; return () => ((q = (q * 16807) % 2147483647) / 2147483647); })();
      const offPath = (q) => FP.every((p) => Math.hypot(q.x - p.x, (q.y - p.y) * 0.5) > 9 * s) && !(Math.abs(q.x - Rd.sign.x) < 5 * s && Math.abs(q.y - Rd.sign.y) < 4 * s);
      const along = (n, y0, y1, h0, h1, x0 = Rd.x0 + 4 * s, x1 = Rd.x1 - 4 * s) => Array.from({ length: n }, () => ({ x: x0 + r2() * (x1 - x0), y: y0 + r2() * (y1 - y0), ph: r2() * 6.28, h: h0 + Math.floor(r2() * (h1 - h0 + 1)) })).filter(offPath);
      const FC = ["#ffffff", "#ffe070", "#ff9ecb", "#b49aff", "#ff9a4a", "#7ab8ff"], col = (q) => ({ ...q, c: FC[Math.floor(r2() * FC.length)] });
      vil.plants.tufts.push(...along(44, Rd.y1 + 1 * s, Rd.y1 + 9 * s, 4, 7), ...along(44, Rd.y0 - 13 * s, Rd.y0 - 1 * s, 4, 7), ...along(16, (Rd.y0 + Rd.y1) / 2 - 1 * s, (Rd.y0 + Rd.y1) / 2 + 1 * s, 2, 3),
        ...along(34, Rd.y1 + 12 * s, L.backY - 16 * s, 3, 5, L.house.x1 + 6 * s));
      vil.plants.flowers.push(...along(22, Rd.y1 + 1 * s, Rd.y1 + 8 * s, 4, 6).map(col), ...along(22, Rd.y0 - 12 * s, Rd.y0 - 1 * s, 4, 6).map(col), ...along(12, Rd.y1 + 12 * s, L.backY - 16 * s, 3, 5, L.house.x1 + 6 * s).map(col));
      // (the back yard behind the cottage: a little grass, off its trail and its things; drawn last from the seed, so
      // every plant above stays where it was)
      const BP = L.backPath ?? [], offBack = (q) => BP.every((p) => Math.hypot(q.x - p.x, (q.y - p.y) * 0.6) > 8 * s) && (L.backYard ?? []).every((b) => Math.abs(q.x - b.x) > b.w / 2 + 4 * s || q.y < b.y - b.d - 4 * s || q.y > b.y + 3 * s);
      if (BP.length) vil.plants.tufts.push(...along(16, L.house.back - 70 * s, L.house.back - 5 * s, 3, 5, L.house.x0 + 8 * s, L.house.x1 - 8 * s).filter(offBack));
      // (C65: off the map's water and cliffs, and the scatter's tufts, flowers and reeds in the farm's season; nothing without them)
      if (V.Terrain && L.land) { V.Terrain.season = V.Calendar?.seasonAt?.(vil.clock?.now?.()) ?? V.Ambient?.seasonOf?.(vil.clock?.now?.()) ?? V.Terrain.season; V.Terrain.plantsFor(L, vil.plants); }
    }
    // how far a plant leans (world px): a breeze, a gust rolling across the yard, and the banjo's beat
    vil.plantSway = (q, k = 1) => {
      const w = vil.wind ?? 0.3, gust = weather?.st.gust ?? 0;
      return (Math.sin(vil.t * 2.2 + q.ph) * (0.4 + w * 1.2) + Math.sin(vil.t * 1.3 - q.x * 0.035) * (w * 1.4 + gust * 2.2) + groove.sway * 1.4) * k;
    };
    vil.plantBop = (k = 1) => groove.pulse * 1.2 * k;
    // ---- the Homestead Hoedown: the theme's dance, the same routine every time (tools/theme-dance.md). 40 beats:
    // grapevine right/left, heel-toe right/left, a spin right, a spin left, a sway with rainbow arms, rolling hands and a
    // point, a square-dance shuffle, and a stomp-stomp-clap-clap ta-da. Pip and Mom (both styles) draw it from this.
    const CHOREO = [["vineR", 0, 4], ["vineL", 4, 8], ["heelToeR", 8, 12], ["heelToeL", 12, 16], ["spinR", 16, 20], ["spinL", 20, 24], ["sway", 24, 28], ["rollPoint", 28, 32], ["shuffle", 32, 36], ["finale", 36, 40]];
    vil.CHOREO = CHOREO;
    vil.dance = (beat) => {
      const b = Math.min(Math.max(0, beat), 39.999), m = CHOREO.find((c) => b >= c[1] && b < c[2]) ?? CHOREO[CHOREO.length - 1];
      const t = b - m[1], u = t / (m[2] - m[1]);
      const side = /R$/.test(m[0]) ? 1 : /L$/.test(m[0]) ? -1 : 0;
      // spins: a full turn over the move's first 3 beats, in eighths of a turn (+ = to the dancer's right)
      const turn = m[0] === "spinR" ? Math.min(1, t / 3) * 8 : m[0] === "spinL" ? -Math.min(1, t / 3) * 8 : 0;
      return { move: m[0], t, u, side, turn };
    };
    // facing while dancing: front (toward the camera) except while spinning, stepping round the 8 directions on the eighths
    const CW = ["S", "SW", "W", "NW", "N", "NE", "E", "SE"];   // clockwise seen from above, from facing the camera
    vil.danceDir = (base, beat) => { const d = vil.dance(beat); if (!d.turn) return base; const i = CW.indexOf(base) < 0 ? 0 : CW.indexOf(base); const st = Math.round(d.turn); return CW[(((i + st) % 8) + 8) % 8]; };
    function* grooveJob(n) {
      const sc = stageS.name ?? "banjo";
      n.grooving = true; n.sceneBy = sc; stageS.cast.add(n.id);
      try {
        if (/nap|sleep|lie|loaf|curl/.test(n.act)) { setAct(n, n === dog ? "shake" : "stretch", 0.9); yield 0.9; }
        if (n.perch) { yield* catHop(n, false); }
        n.dir = dirOf(gp.x - n.x, gp.y - n.y); n.look = n.dir;
        // the dance (tools/dance-spec.md): every pose is a pure function of groove.beat; core only turns the dog in his spin
        // bars (n.dir through all 8 ways, 2 a beat) and sets his prance phase (n.gait = (beat % 4) / 4)
        setAct(n, "dance");
        n.face = "happy"; if (n === dog) dog.wag = 1;
        const home = n.dir; let howled = -1;
        yield () => {
          if (!groove.on) return true;
          if (n.act !== "dance") setAct(n, "dance");
          const b = groove.beat, bar = Math.floor(b / 4);
          if (n === dog) {
            if (bar % 4 === 3 && bar < 9) { const i0 = DIR8.indexOf(home); n.dir = n.look = DIR8[(i0 + Math.floor((b % 4) * 2)) % 8]; n.gait = (b % 4) / 4; n.gaitKind = "trot"; }
            else { n.dir = n.look = home; n.gaitKind = null; }
            if (bar === 9 && howled !== bar) { howled = bar; voice(n, "howl"); }
          }
          return false;
        };
        n.dir = n.look = home; n.gaitKind = null;
        if (!n.perch) setAct(n, "sit");
        if (n === dog) say("biscuit", "♥", "happy", 1.2);
      } finally { n.grooving = false; if (n.sceneBy === sc) n.sceneBy = null; stageS.cast.delete(n.id); }
    }
    // Mom's out while he plays: she drops what she's doing (gets up from her knitting, if she's in the rocker) and dances,
    // cutting in right where the song is (her steps come from the song's beat, the same as Pip's), then carries on
    function* momGroove() {
      const was = { held: mom.held, seated: mom.seated, x: mom.x, y: mom.y, dir: mom.dir, act: mom.act, amp: vil.chair2?.amp ?? 0 };
      if (was.seated) { setAct(mom, "standUp", 1.0); yield 1.0; mom.seated = false; if (vil.chair2) vil.chair2.amp = 0; yield* moveTo(mom, was.x, was.y + 8 * s); }
      yield* momJigIfBanjo(was.held);   // (still holding it: she dances with it)
      if (was.seated) { yield* moveTo(mom, was.x, was.y + 2 * s); mom.navAllow = "chair"; mom.x = was.x; mom.y = was.y; mom.dir = was.dir; setAct(mom, "sitDown", 1.2); yield 1.2; mom.seated = true; if (vil.chair2) vil.chair2.amp = was.amp; }
      mom.held = was.held; mom.dir = was.dir; setAct(mom, was.act);
    }
    let momGrooveAt = -99;
    function* momGrooveOut() {
      yield* comeOut(mom);
      const at = gp.seated && !gp.inside ? { x: L.chair.x + 30 * s, y: L.chair.y + 9 * s } : { x: L.stepBot.x - 16 * s, y: L.stepBot.y + 10 * s };
      if (themeOn()) yield* moveTo(mom, at.x, at.y);
      yield* momJigIfBanjo(null);
      yield* goIn(mom);
    }
    vil.bushShake = {};
    // how far a bush jiggles (world px), e.g. with cats scuffling inside: both styles add this to the bush's sway
    vil.bushJiggle = (i) => { const k = Math.min(1, vil.bushShake[i] ?? 0); return k > 0 ? Math.sin(vil.t * 38 + i) * 2.2 * k : 0; };
    const lastPos = new Map();
    let leafT = 2;
    function tickSounds(dt) {
      for (const k of Object.keys(vil.bushShake)) { vil.bushShake[k] -= dt; if (vil.bushShake[k] <= 0) delete vil.bushShake[k]; }
      for (const n of NPCS) if (n.voc) { n.voc.t += dt; if (n.voc.t >= n.voc.dur) n.voc = null; }
      // Mom dancing the Hoedown: she faces front and spins with the routine (the same facing in both styles)
      if (mom.act === "jig" && groove.amt > 0) mom.dir = vil.danceDir(mom.danceBase ?? "S", groove.beat);
      // Biscuit pants only after he's been running about (a few seconds of running, then he stops): seen and heard
      {
        const lp = lastPos.get("biscuit"), moved = lp ? Math.hypot(dog.x - lp.x, dog.y - lp.y) > 0.05 : false;
        if (moved && ["run", "trot", "gallop"].includes(dog.act)) dog._runT = (dog._runT ?? 0) + dt;
        else if (!moved && (dog._runT ?? 0) > 4 && ["sit", "stand", "lie", "idle"].includes(dog.act) && !dog.voc && dog.visible && !dog.inside) { voice(dog, "pant", { dur: rnd(1.5, 2.2) }); dog._runT = 0; }
        else if (!moved) dog._runT = Math.max(0, (dog._runT ?? 0) - dt * 0.3);
      }
      for (const n of NPCS) {
        if (!n.visible || n.inside) { lastPos.delete(n.id); continue; }
        const lp = lastPos.get(n.id) ?? { x: n.x, y: n.y, d: 0, t: 0 }, d = Math.hypot(n.x - lp.x, n.y - lp.y);
        lp.x = n.x; lp.y = n.y; lp.t -= dt;
        if (d > 0 && d < 20 * s && (n === gp || n === mom)) { lp.d += d; if (lp.d > (n === gp ? 9 : 8) * s) { lp.d = 0; lp.st = (lp.st ?? 0) + 1; sfx(onPorch(n) ? "stepWood" : "stepGrass", { x: n.x, y: n.y, k: n === gp ? 0.45 : 0.35 }); if (n === gp && lp.st % 2 === 0) sfx(onPorch(n) ? "caneTap" : "stepGrass", { x: n.x, y: n.y, k: 0.4 }); } }
        // a sound for what an animal starts doing (heard exactly as it's seen)
        if (n.act !== lp.act) {
          const was = lp.act; lp.act = n.act;
          // the animals' faces follow what they're doing (the renderers draw these moods on the head, ears and tail)
          if (n === dog || CATS.includes(n)) {
            const MOOD = { sniff: "curious", sniffWalk: "curious", watch: "curious", tilt: "curious", alert: "curious", stalk: "curious", wiggle: "curious", dazed: "sad", shakeOff: "sad",
              startle: "surprised", flinch: "surprised", tumble: "surprised", puff: "surprised",
              yawn: "sleepy", stretch: "sleepy", stretchBack: "sleepy", nap: "sleep", curl: "sleep", denNap: "sleep", denStretch: "sleepy",
              patted: "love", denPatted: "love", belly: "love", rub: "love", knead: "love", purr: "love", slowBlink: "love", love: "love",
              whine: "sad", sheepish: "sad" };
            if (MOOD[n.act]) n.face = MOOD[n.act];
            else if (["surprised", "sad", "sleepy", "curious", "love"].includes(n.face)) n.face = "happy";
          }
          const A = n === dog ? { shake: "dogShake", scratch: "dogScratch", flop: "flop" } : CATS.includes(n) ? { leap: "catJump", rub: "trill" } : {};
          if (A[n.act]) sfx(A[n.act], { x: n.x, y: n.y, k: 0.6 });
          if (CATS.includes(n) && was === "leap") sfx("catLand", { x: n.x, y: n.y, k: 0.5 });
          if (n === mom && n.act === "pour") sfx("kibble", { x: n.x, y: n.y, k: 0.6 });
          if (n === mom && n.act === "hang") sfx("cloth", { x: n.x, y: n.y, k: 0.6 });
        }
        // nose to the ground: little sniffs; a happy hound's tail thumping the porch boards
        if (n === dog && (n.act === "sniff" || n.act === "sniffWalk")) { lp.sn = (lp.sn ?? 0) - dt; if (lp.sn <= 0) { lp.sn = rnd(1.0, 1.8); sfx("sniff", { x: n.x, y: n.y, k: 0.5 }); } }
        if (n === dog && ["lie", "sit"].includes(n.act) && (dog.wag ?? 0) > 1 && onPorch(n)) { lp.tt = (lp.tt ?? rnd(3, 6)) - dt; if (lp.tt <= 0) { lp.tt = rnd(5, 9); sfx("tailThump", { x: n.x, y: n.y, k: 0.4 }); } }
        // asleep in his dog house: soft snores with a Z drifting out of the door, and a sleepy tail thump on the floor every
        // 7.3 s of the nap (the thump at actT % 7.3 ≥ 6.9: both styles swing his tail then; the ear twitch is theirs alone)
        if (n === dog && n.act === "denNap") {
          lp.zz = (lp.zz ?? 1.2) - dt; if (lp.zz <= 0) { lp.zz = rnd(2.6, 3.4); sfx("snore", { x: n.x, y: n.y, k: 0.55, rate: 1.25 }); fx("zzz", { x: n.x + 4 * s, y: n.y, z: (n.den === "in" ? 16 : 12) * s, vx: 6 * s, vz: 9 * s, life: 1.6 }); }
          const th = Math.floor(((n.actT ?? 0) + 0.4) / 7.3); if (lp.th != null && th > lp.th) sfx("tailThump", { x: n.x, y: n.y, k: 0.45 }); lp.th = th;
        } else lp.th = null;
        if (lp.t <= 0) {
          if (n === dog && n.act === "gnaw") { sfx("gnaw", { x: n.x, y: n.y, k: 0.6 }); lp.t = rnd(2.2, 3.2); }
          else if (n === mom && n.act === "knit" && Math.random() < 0.3) { sfx("knit", { x: n.x, y: n.y, k: 0.5 }); lp.t = rnd(1.5, 3); }
          else lp.t = 0.5;
        }
        lastPos.set(n.id, lp);
      }
      // the trees rustle now and then (more often in a wind), the nearest ones to Pip loudest
      leafT -= dt;
      if (leafT <= 0 && day()) {
        const w = vil.wind ?? 0.3, p = host.pip(); leafT = rnd(3, 9) / (0.5 + w * 1.5);
        const tr = pick(L.trees ?? []); if (tr) sfx("leaves", { x: tr.x ?? tr[0], y: tr.y ?? tr[1], k: 0.4 + w * 0.6 });
      }
    }
    let themeNext = rnd(150, 240);
    function* musicTheme() {
      vil.flags.theme = true; log("The theme comes around in the music");
      let ended = false; const rt0 = vil.rt; groove.t0 = vil.rt;
      audio?.song.start({ box: true, onEnd: () => { ended = true; } });
      const len = (V.Audio?.SONG_LEN ?? 18) + 1.5;
      try { yield () => ended || vil.rt - rt0 > len; } finally { vil.flags.theme = false; if (!ended) audio?.song.stop(); }
    }
    function tickTheme() {
      if (audio?.song.playing || vil.flags.banjo || vil.flags.theme) { themeNext = Math.max(themeNext, vil.rt + rnd(150, 240)); return; }
      if (vil.rt < themeNext) return;
      if (stageS.name || dir.job || vil.house.night || vil.flags.bed || !day()) { themeNext = vil.rt + 10; return; }
      themeNext = vil.rt + rnd(180, 300);
      if (gp.visible && !gp.inside && !gp.sceneBy && !vil.flags.walk && !wet() && canBanjo() && Math.random() < 0.55) { gp.pending = gpBanjo; return; }
      startScene(scene("theme", [], musicTheme), "theme");
    }
    vil.playTheme = () => { themeNext = 0; };
    function tickGroove(dt) {
      const w = weather?.st;
      const playing = (vil.flags.banjo && gp.act === "banjo" && stageS.name === "banjo" && !vil.flags.stopBanjo) || (vil.flags.theme && stageS.name === "theme");
      const on = Boolean(playing && !vil.house.night && !vil.flags.bed);   // (rain or shine: dancing in the rain is joyful too)
      if (on && !groove.on) groove.t0 = vil.rt;
      groove.on = on;
      // which tune: the Hoedown (Pip's dance, Mom's jig) belongs to the theme; his other tunes get a simple bob along
      if (on) groove.tune = vil.flags.theme && stageS.name === "theme" ? "theme" : vil.tune ?? "theme";
      const hoe = groove.tune === "theme";
      groove.amt = on ? Math.min(1, groove.amt + dt * 1.2) : Math.max(0, groove.amt - dt * 2);
      if (groove.amt <= 0) { groove.pulse = 0; groove.sway = 0; return; }
      // (on the Test Arena's clock the beat is the game's own time, never the sound card's: the sound card's clock runs in
      // real time, so a replay danced Pip's banjo frames a frame early or late (D-C55-2, the sneaky gremlin's golden))
      const ab = root.__ARENA ? -1 : audio?.song?.beat?.() ?? -1;
      if (on || ab >= 0) groove.beat = ab >= 0 ? ab : Math.max(0, (vil.rt - groove.t0) * (V.Audio?.TUNES?.[groove.tune]?.bpm ?? BPM) / 60);
      const f = groove.beat % 1;
      groove.pulse = groove.amt * Math.pow(1 - f, 3);               // a kick right on the beat, easing off
      groove.sway = groove.amt * Math.cos(Math.PI * groove.beat);   // leaning one way, then the other, landing on each beat
      groove.bar = Math.floor(groove.beat / 4);
      if (on && hoe && mom.visible && !mom.inside && !mom.sceneBy && !vil.flags.jig && !mom.interrupt && mom.jobName !== "interrupt" && vil.t - momGrooveAt > 3 && Math.hypot(mom.x - L.doorPt.x, mom.y - L.doorPt.y) > 12 * s) { momGrooveAt = vil.t; mom.interrupt = momGroove(); }
      // Mom's indoors when the music starts: out she comes to dance (then back in, so her indoor routine carries on)
      if (on && hoe && mom.inside && !mom.visible && !vil.house.night && !vil.flags.bed && !vil.flags.scene && !mom.sceneBy && !mom.pending && !vil.flags.jig && !mom.interrupt && mom.jobName !== "interrupt" && vil.t - momGrooveAt > 3 && groove.beat < 30) { momGrooveAt = vil.t; mom.interrupt = momGrooveOut(); }
      // GrandPip, out and not playing, keeps time with the music-box theme (sitGroove in his rocker, standGroove on his feet)
      if (on && vil.flags.theme && gp.visible && !gp.inside) {
        if (gp.seated && ["sit", "doze"].includes(gp.act)) { gp._grooveFrom = gp.act; setAct(gp, "sitGroove"); gp.face = "happy"; }
        else if (!gp.seated && gp.act === "stand") { gp._grooveFrom = "stand"; setAct(gp, "standGroove"); gp.face = "happy"; }
      }
      if (!on && (gp.act === "sitGroove" || gp.act === "standGroove")) { setAct(gp, gp._grooveFrom ?? (gp.seated ? "sit" : "stand")); gp._grooveFrom = null; }
      // the stray, hidden in a bush, can't help it either: the bush pulses on each beat, his eyes peek out on beats 2 and 4
      if (on && vil.stray) { const f = groove.beat % 1; if (f < 0.12) vil.bushShake[vil.stray.bush] = Math.max(vil.bushShake[vil.stray.bush] ?? 0, 0.35); vil.stray.eyes = Math.floor(groove.beat) % 2 === 1 ? 1 : 0; }
      // birds: a ground bird turns round on beat 1 of every other bar; now and then one chirps on a downbeat
      if (on && groove.amt > 0.5) {
        const bt = Math.floor(groove.beat);
        if (bt !== groove._lastBeat) {
          groove._lastBeat = bt;
          if (bt % 8 === 0) for (const c of vil.critters) if (c.kind === "bird" && c.v2 && c.state === "ground" && !c.scripted) c.face = -(c.face || 1);
          if (bt % 4 === 0 && Math.random() < 0.3) { const c = pick(vil.critters.filter((q) => q.kind === "bird" && q.v2 && q.state !== "fly")); if (c) { c.pose = "chirp"; c.next = 0.4; sfx("bird", c); } }
        }
      }
      if (on && groove.amt > 0.3) for (const n of [dog, patches]) if (n.visible && !n.inside && !n.den && !n.sceneBy && n.safe && n.jobName !== "groove") assign(n, grooveJob(n), "groove");   // (not Biscuit snug in his dog house)
    }

    // ---------------------------------------------------------------------------------------------- the director
    const dir = { next: rnd(25, 40), stage: 0, job: null, wait: null, name: "" };
    const STORY = [pieCaper, gpLeg, () => pipFood("leg"), pieForAll];
    function startScene(gen, name) { if (dir.job && dir.job !== gen) { try { dir.job.return?.(); } catch { /* */ } } dir.job = gen; dir.name = name; dir.wait = null; }
    // a story moment holds the stage (and its cast) from start to finish
    const STORY_CAST = [["grandpip", "mom"], ["grandpip", "mom", "biscuit"], ["mom"], ["grandpip", "mom"]];
    // every story beat is an eating scene (the pie caper, the chicken leg, Pip's supper, pie for everyone): at least
    // vil.eatGap (600 s of village time) between the start of one and the next. vil.eatLog: when each one started
    vil.eatGap = 600; vil.eatLog = [];
    const eatWait = () => (vil.eatLog.length ? Math.max(0, vil.eatLog.at(-1).t + vil.eatGap - vil.t) : 0);
    // the meals among them (Mom feeding someone: one of her rounds, see "Mom's rounds"): what, and who for
    const MEAL = [null, ["leg", "gp"], ["supper", "pip"], ["pieAll", "both"]];
    // the meal that's coming next, if one is (her cooking makes it: shared/village-kitchen.js)
    vil.mealNext = () => (MEAL[dir.stage] && (vil.serveNext - vil.t < 300 || dir.next < 120) ? MEAL[dir.stage][0] : null);
    function storyScene(k) { return scene("story", STORY_CAST[k], function* () { vil.eatLog.push({ t: vil.t, k }); if (vil.eatLog.length > 40) vil.eatLog.shift(); if (MEAL[k]) served("meal", MEAL[k][0], MEAL[k][1]); return yield* STORY[k](); }, { wait: 90, prio: 2 }); }
    // Mom's round, due now (vil.serveNext): the next story beat if it's a meal (now and then a drink or a snack comes
    // first instead), else a drink (the pie caper is GrandPip's mischief, not a round). A meal that's only a little way
    // off (vil.eatGap) is waited for, if that still lands inside 15 minutes of the last round; otherwise a drink now.
    function startRound() {
      const k = dir.stage, last = lastServe(), since = last ? vil.t - last.t : 1e9, ew = eatWait();
      let force = { kind: "drink" };
      if (MEAL[k]) {
        // (not after a round nobody came for: that's a retry, and a drink can go out now, meal gap or not)
        if (ew > 0 && since + ew < 840 && last?.ok !== false) { vil.serveNext = vil.t + ew; return; }
        if (ew <= 0 && (last?.kind !== "meal" || Math.random() < 0.55)) { vil.reserved = { id: "round", until: vil.rt + 40 }; startScene(storyScene(k), "story" + k); return; }
        if (ew <= 0 && Math.random() < 0.35) force = { kind: "snack" };
      }
      const plan = planRound(force);
      if (!plan) { vil.serveNext = vil.t + 30; return; }          // nobody to bring it to just now (Pip out in the rain, GrandPip away): she waits
      vil.reserved = { id: "round", until: vil.rt + 40 }; startScene(roundScene(plan), plan.kind);
    }
    vil.serveStatus = () => ({ next: Math.max(0, vil.serveNext - vil.t), last: lastServe(), eatWait: eatWait(), stage: dir.stage });
    function tickDirector(dt) {
      if (dir.job && vil.attn?.holdsStage()) return;   // (a story beat waits while Pip has Mom's or GrandPip's attention, at most a minute)
      if (dir.job) {
        if (dir.wait != null) { if (typeof dir.wait === "number") { dir.wait -= dt; if (dir.wait > 0) return; } else if (!dir.wait(dt)) return; dir.wait = null; }
        const r = dir.job.next();
        if (r.done) { if (dir.queued) { const q = dir.queued; dir.queued = null; setTimeout(() => vil.trigger(q), 0); } const ok = r.value !== false; if (/^story/.test(dir.name) && ok) dir.stage = (dir.stage + 1) % STORY.length; dir.job = null; dir.next = dir.stage === 0 ? rnd(90, 150) : rnd(45, 90);
          // (a round nobody was fed in: Pip never came for his supper or his drink. Another try in 5 minutes)
          const e = lastServe(); if (e && e.ok === false && !e.retry) { e.retry = true; vil.serveNext = Math.max(vil.t + 60, e.t + vil.serveMin); }
          return; }
        if (r.value != null) dir.wait = r.value;
        return;
      }
      if (vil.house.night || vil.clock.st.phase === "night" || vil.clock.st.phase === "dusk") { vil.serveNext = Math.max(vil.serveNext, vil.t + 150); return; }
      dir.next -= dt;
      const free = !audio?.song.playing && !vil.flags.walk && !stageS.name && !(vil.reserved && vil.rt < vil.reserved.until);
      // Mom's rounds first (every 10–13 min); nothing else from the director starts while one is due
      if (vil.t >= vil.serveNext) { if (free) startRound(); return; }
      if (dir.next > 0) return;
      if (eatWait() > 0) { dir.next = Math.min(60, eatWait()); return; }
      // the meals come with Mom's rounds; the pie caper on its own, but never crowding a round that's nearly due
      if (MEAL[dir.stage] || vil.serveNext - vil.t < 150) { dir.next = 30; return; }
      if (free) startScene(storyScene(dir.stage), "story" + dir.stage);
    }
    // the time of day changing: dusk → bedtime; night → (if not in bed yet) fast bedtime; dawn/day after night → morning
    let firstPhase = true;
    function onPhase(ph) {
      if (firstPhase) { firstPhase = false; if (ph === "night") nightNow(); return; }
      if ((ph === "dusk" || ph === "night") && !vil.house.night && !vil.flags.bed) startScene(scene("bedtime", NPCS.map((n) => n.id), () => bedtime(ph === "night"), { prio: 3 }), "bedtime");
      if ((ph === "dawn" || ph === "day") && (vil.house.night || vil.flags.bed)) { if (!vil.house.night) nightNow(); startScene(scene("morning", NPCS.map((n) => n.id), () => morning(ph === "day"), { prio: 3 }), "morning"); }
    }

    // ---------------------------------------------------------------------------------------------- critters
    function spawnButterfly(x, y, pass) { vil.critters.push({ kind: "butterfly", x, y, z: rnd(8, 18) * s, tx: x, ty: y, ph: rnd(0, 6), col: pick(["#ffd84a", "#ffffff", "#ff9ecb", "#9fd8ff"]), col2: "#5a3a2a", life: pass ? 14 : 1e9, t: 0 }); }
    // ---- birds: little flocks that land together and go about their business, tastefully and at random
    const SPECIES = [
      { id: "sparrow", col: "#8a6a4e", col2: "#e8d8c0", wing: "#5e4636", w: 3 }, { id: "bluebird", col: "#4f7fd0", col2: "#f0a868", wing: "#3a5ea8", w: 1.5 },
      { id: "cardinal", col: "#d8423a", col2: "#d8423a", wing: "#a82e2e", w: 1 }, { id: "robin", col: "#6a5a54", col2: "#e87a3a", wing: "#4a3e3a", w: 1.5 },
      { id: "finch", col: "#f2d24a", col2: "#f8e890", wing: "#3a3a3a", w: 1 },
    ];
    let flockT = rnd(3, 8);
    const day = () => { const ph = clock.st.phase; return ph === "day" || ph === "dawn"; };
    vil.day = day;
    // ---- where birds sit (Oct 2026). Each perch is put on the thing exactly as it's drawn: z = the 3D style's height (the
    // feet on the row just above its top), z2 = the 2D style's (its own art rounds a little differently), y = the depth a
    // perched bird sorts at (just in front of the roof, the tree it's in, the rail…). A run [x0, x1] is a ridge, a rail,
    // a rope or a branch it can hop along. The tree crowns and the clothesline rope are finished off by each renderer (the
    // top of the leaves and the rope's sag as drawn that frame, so the bird rides them).
    //   where: roof chimney sill rail fence roadFence linePost line sign dummy rocker tree (the ground: ground worms
    //   crumbs; GrandPip's head: head)
    const PERCHES = (() => {
      const out = [], add = (o) => out.push({ w: 1, face: 0, ...o, id: out.length });
      const H = L.house, Hy = H.front + 0.4 * s, ridge = H.wall1 + H.wall2 + H.roof + 12 * s;
      // the cottage: along the ridge (clear of the chimney), up on the thatch, the chimney's cap, the upstairs sills
      // (the chimney stands up through the ridge, so the ridge is two runs, one each side of it)
      const ch = L.chimney, chZ = ch.z + (H.front - ch.y);
      add({ where: "roof", x: H.x0 + 40 * s, run: [H.x0 + 30 * s, ch.x - 12 * s], y: Hy, z: ridge + 2 * s, z2: ridge + 2 * s, w: 1.5 });
      add({ where: "roof", x: ch.x + 20 * s, run: [ch.x + 12 * s, H.x1 - 14 * s], y: Hy, z: ridge + 2 * s, z2: ridge + 2 * s, w: 0.7 });
      add({ where: "roof", x: H.x0 + 40 * s, run: [H.x0 + 30 * s, H.x1 - 18 * s], y: Hy, z: ridge - 24 * s, z2: ridge - 24 * s, w: 0.7 });
      add({ where: "chimney", x: ch.x - 8 * s, y: Hy, z: chZ + 1 * s, z2: chZ + 1 * s, face: -1, w: 0.5 });
      add({ where: "chimney", x: ch.x + 7 * s, y: Hy, z: chZ + 1 * s, z2: chZ + 1 * s, face: 1, w: 0.3 });
      for (const Wn of [L.upWindow, L.loftWindow]) if (Wn) add({ where: "sill", x: Wn.x, run: [Wn.x - Wn.w / 2 + 2 * s, Wn.x + Wn.w / 2 - 2 * s], y: Hy, z: Wn.z0, z2: Wn.z0 - 1 * s, w: 0.5 });
      // the porch rail, either side of the steps
      for (const run of [[L.porch.x0 + 3 * s, L.steps.x0 - 4 * s], [L.steps.x1 + 4 * s, L.porch.x1 + 1 * s]]) add({ where: "rail", x: (run[0] + run[1]) / 2, run, y: L.porch.y1 + 0.5 * s, z: 13 * s, z2: 13.3 * s, w: 0.9 });
      // the yard fence: every post top, and the top rail along the front between them (the side rails run away from you)
      const F = L.fence, fp = [];
      for (let y = F.y0; y <= F.y1 + 0.5; y += 14 * s) fp.push([F.x, y]);
      for (let x = F.x + 18 * s; x <= F.x1 + 0.5; x += 18 * s) fp.push([x, F.yB]);
      for (const [x, y] of fp) add({ where: "fence", x, y: y + 0.3 * s, z: 25 * s, z2: 21.7 * s, w: 0.3 });
      for (let i = 0; i < fp.length - 1; i++) if (fp[i][1] === F.yB && fp[i + 1][1] === F.yB) add({ where: "fence", x: (fp[i][0] + fp[i + 1][0]) / 2, run: [fp[i][0] + 4 * s, fp[i + 1][0] - 4 * s], y: F.yB + 0.3 * s, z: 17 * s, z2: 16.7 * s, w: 0.5 });
      // the split-rail fence along the road: post tops and the top rail
      const RF = L.road.fence, rp = [];
      for (let x = RF.x0; x <= RF.x1 + 0.5; x += RF.step) rp.push(x);
      rp.forEach((x, i) => { add({ where: "roadFence", x, y: RF.y + 0.3 * s, z: 18 * s, z2: 16.7 * s, w: 0.12 }); if (i < rp.length - 1) add({ where: "roadFence", x: (x + rp[i + 1]) / 2, run: [x + 4 * s, rp[i + 1] - 4 * s], y: RF.y + 0.3 * s, z: 13 * s, z2: 11.7 * s, w: 0.15 }); });
      // the signpost: its top and both boards
      const Sg = L.road.sign;
      add({ where: "sign", x: Sg.x, y: Sg.y + 0.3 * s, z: 27 * s, z2: 26.7 * s, w: 0.4 });
      add({ where: "sign", x: Sg.x - 8 * s, run: [Sg.x - 11 * s, Sg.x - 4 * s], y: Sg.y + 0.3 * s, z: 26 * s, z2: 25 * s, face: -1, w: 0.3 });
      add({ where: "sign", x: Sg.x + 8 * s, run: [Sg.x + 4 * s, Sg.x + 11 * s], y: Sg.y + 0.3 * s, z: 19 * s, z2: 18.3 * s, face: 1, w: 0.3 });
      // the clothesline: the post tops, and the rope (it sags a little more and bobs when a bird lands: vil.lineDip)
      const Ln = L.line;
      for (const x of [Ln.x0, Ln.x1]) add({ where: "linePost", x, y: Ln.y + 0.3 * s, z: Ln.h + 2 * s, z2: Ln.h - 0.7 * s, w: 0.4 });
      add({ where: "line", x: (Ln.x0 + Ln.x1) / 2, run: [Ln.x0 + 6 * s, Ln.x1 - 6 * s], y: Ln.y + 0.3 * s, z: Ln.h - 3 * s, rope: true, w: 1.6 });
      // the practice dummies' heads, the rocking chairs' backs (only when empty)
      for (const d of L.dummies) add({ where: "dummy", x: d.x, run: [d.x - 1 * s, d.x + 1 * s], y: d.y + 0.3 * s, z: 36 * s, z2: 35 * s, w: 0.5 });
      // (the rockers' backs come from the chair itself, Village.Rocker: its top rail, turned as that chair is: perchZ)
      for (const [who, at] of [["gp", L.chair], ["mom", L.momChair]]) if (at) { const xs = [-5, 5].map((u) => at.x + rockerRail(who, u).x); add({ where: "rocker", chair: who, rocker: true, x: (xs[0] + xs[1]) / 2, run: [Math.min(...xs), Math.max(...xs)], y: at.y - 0.1 * s, z: 0, w: 0.5 }); }
      // Biscuit's dog house: on its ridge cap, just behind the gable's peak (the same painter both styles; one bird: the
      // ridge runs away from you, so a second would only stand on the first's head)
      const DH = L.dogHouse;
      if (DH) add({ where: "dogHouse", x: DH.x, y: DH.front + 0.3 * s, z: DH.ridge + 3 * s, z2: DH.ridge + 3 * s, w: 0.6 });
      // the trees' crowns (a few spots round the top of each; not where the cottage hides it), the fruit trees too
      L.trees.forEach((tr, i) => { for (const dx of [-26, -11, 4, 19]) { const x = tr.x + dx * s; if (tr.y < H.front && x > H.x0 - 16 * s && x < H.x1 + 16 * s) continue; add({ where: "tree", tree: i, x, run: [x - 4 * s, x + 4 * s], y: tr.y + 0.3 * s, z: (116 - Math.abs(dx) * 0.3) * s, w: 0.22 }); } });
      for (const [id, at] of [["appleTree", L.appleTree], ["pearTree", L.pearTree]]) if (at) for (const dx of [-20, -7, 7, 20]) add({ where: "tree", tree: id, x: at.x + dx * s, run: [at.x + (dx - 3) * s, at.x + (dx + 3) * s], y: at.y + 0.3 * s, z: (94 - Math.abs(dx) * 0.3) * s, w: 0.35 });
      // (not where a tree in front hides it: the fence's side posts behind the corner oaks, say)
      const crowns = [...L.trees.map((t) => ({ ...t, hw: 38 * s, z0: 52 * s, z1: 125 * s })), ...[L.appleTree, L.pearTree].filter(Boolean).map((t) => ({ ...t, hw: 31 * s, z0: 50 * s, z1: 100 * s }))];
      return out.filter((q) => !crowns.some((t) => t.y > q.y && Math.abs(q.x - t.x) < t.hw && q.y - q.z > t.y - t.z1 && q.y - q.z < t.y - t.z0)).map((q, i) => ({ ...q, id: i }));
    })();
    vil.perches = PERCHES; vil.perchZ = (q, x) => perchZ(q, x);
    // a rocker's top rail at u (chair px across its back, at rest, turned as that chair is: Village.Rocker): world x
    // offset and the height a bird's feet stand at over the porch (both styles draw the chair from the same canvas)
    function rockerRail(who, u, step = 0) {
      const R = V.Rocker; if (!R) return { x: 0, z: 32 * s };
      const pt = R.PTS.postTop, zl = pt[2] - 0.3 - 0.9 * (1 - Math.cos(clamp(u / 9, -1, 1) * Math.PI / 2)), q = R.xf(step, [u, pt[1] + (pt[2] - zl) * 0.13, zl], R.yaw(who));
      return { x: q[0] * s, z: (q[2] - q[1]) * s, pt: [u, pt[1] + (pt[2] - zl) * 0.13, zl] };
    }
    // where along its back x is (u), and how far the bird there moves as the chair rocks (world px: dx, dy on screen)
    const rockerU = (who, x) => { const at = who === "mom" ? L.momChair : L.chair, yaw = V.Rocker?.yaw(who) ?? 0, yl = rockerRail(who, 0).pt?.[1] ?? 0; return clamp(((x - at.x) / s + yl * Math.sin(yaw)) / Math.cos(yaw), -8, 8); };
    vil.perchRock = (land, x = land.x) => {
      const R = V.Rocker; if (!R || land?.where !== "rocker") return { dx: 0, dy: 0 };
      const who = land.chair === "mom" ? "mom" : "gp", rk = who === "mom" ? vil.chair2?.rock ?? 0 : vil.chair.rock, o = R.off(V.rockStep(rk), rockerRail(who, rockerU(who, x)).pt, R.yaw(who));
      return { dx: o.x * s, dy: o.y * s };
    };
    // the 3D style's height at x along a perch (the rope sags toward the middle; a rocker's back follows its top rail;
    // everything else is level)
    function perchZ(q, x) {
      if (q?.rocker) { const at = q.chair === "mom" ? L.momChair : L.chair; return L.porch.z + rockerRail(q.chair, rockerU(q.chair, x)).z + (q.y - at.y) + 0.5 * s; }
      if (!q?.rope) return q?.z ?? 0;
      const Ln = L.line, k = clamp((x - Ln.x0) / (Ln.x1 - Ln.x0), 0, 1);
      return Ln.h - Math.round(4 * Math.sin(k * Math.PI)) * s;
    }
    // how far the clothesline rope dips at x under the birds on it (world px; each bird pulls it down a pixel, with a
    // springy bob as it lands): both styles add this to the rope's sag and stand the bird on it
    vil.lineDip = (x) => {
      const Ln = L.line; let d = 0;
      for (const c of vil.critters) {
        if (c.kind !== "bird" || c.state === "fly" || c.land?.where !== "line") continue;
        const bx = clamp(c.x, Ln.x0 + 1, Ln.x1 - 1), f = x < bx ? (x - Ln.x0) / (bx - Ln.x0) : (Ln.x1 - x) / (Ln.x1 - bx), lt = c.lineT ?? 9;
        d += Math.max(0, f) * (1 + 1.6 * Math.exp(-4 * lt) * Math.cos(15 * lt));
      }
      return d * s;
    };
    // ---- wariness: a bird won't come down near anyone who isn't settled, and flushes if someone near it gets going.
    // Settled = Pip idle, asleep or sitting still; GrandPip dozing or sitting quietly in his rocker; Mom knitting in hers;
    // Biscuit napping or lying down; a cat napping or loafing (or creeping up on one: low and slow is the whole trick)
    const GP_CALM = new Set(["sit", "doze", "snort", "breathe", "sniff", "puff", "pipePat", "eat", "eatPie", "yawn", "sigh", "gaze", "smile", "chuckle"]);
    const MOM_CALM = new Set(["knit", "sit"]), DOG_CALM = new Set(["nap", "lie", "sleep"]), CAT_CALM = new Set(["nap", "loaf", "sleep", "lie", "stalk", "watch"]);
    const PIP_CALM = new Set(["idle", "fidget", "sleep", "sitting", "sitGround", "lying", "chat"]);   // (fidget: his little idles; a jig startles them: vil.pipEvent)
    const COMFORT = 46 * s, LOUD_R = 76 * s;
    function beings() {
      const p = host.pip(), st = p.state ?? (p.busy ? "busy" : "idle");
      const out = [{ id: "pip", x: p.x, y: p.y, calm: !p.moving && (p.z ?? 0) < 1 && PIP_CALM.has(st), loud: /atk|Atk|air|jump|land|huff|run/.test(st) }];
      for (const n of NPCS) {
        if (!n.visible || n.inside) continue;
        const cat = n === patches || n === soot, barking = n.voc && n.voc.kind === "bark" && n.voc.t < n.voc.dur;
        const calm = !barking && (n === gp ? n.seated && !n.moving && GP_CALM.has(n.act) : n === mom ? n.seated && !n.moving && MOM_CALM.has(n.act)
          : n === dog ? !n.moving && DOG_CALM.has(n.act) : CAT_CALM.has(n.act) || (cat && n.act === "walk" && (n.spd ?? 99) < 18 * s));
        out.push({ id: n.id, x: n.x, y: n.y, calm, loud: barking || n.act === "bark" || n.act === "run" || n.act === "pounce" || n.act === "chase" });
      }
      return out;
    }
    let bFrame = -1, bList = [];
    const beingsNow = () => { if (bFrame !== vil.t) { bFrame = vil.t; bList = beings(); } return bList; };
    // the distance a bird feels (high up, people below matter less: the roof and the treetops are safe-ish)
    function wary(x, y, z, b) { return Math.hypot(x - b.x, (y - b.y) * 1.15, Math.max(0, z - 40 * s) * 0.5); }
    // someone unsettled close enough to put a bird off this spot (landing: and nobody, settled or not, right on top of it)
    function threatAt(x, y, z, landing = false) {
      for (const b of beingsNow()) { const d = wary(x, y, z, b); if ((!b.calm && d < (b.loud ? LOUD_R : COMFORT)) || (landing && d < 16 * s)) return b; }
      return null;
    }
    vil.birdThreat = (x, y, z) => threatAt(x, y, z, true);
    const perchOk = (q) => q.where === "chimney" ? true
      : q.where === "rocker" ? (q.chair === "gp" ? !(gp.visible && (gp.seated || Math.hypot(gp.x - L.chairSeat.x, gp.y - L.chairSeat.y) < 12 * s)) && vil.strawHat?.at !== "chair" : !(mom.visible && mom.seated)) && !vil.house.quilt
      : true;
    // is x free on this perch (no other bird there or on its way), and clear of the laundry on the line?
    function perchFree(q, x, self = null) {
      if (q.id == null) return true;
      for (const o of vil.critters) if (o !== self && o.kind === "bird" && o.v2 && !o.dead && !o.leaving && o.land?.pid === q.id && Math.abs(o.land.x - x) < 6 * s) return false;
      if (q.rope) for (const l of vil.laundry ?? []) if ((l.hung ?? 0) > 0.02 && Math.abs(l.x - x) < 11 * s) return false;
      return true;
    }
    const landAt = (q, x = q.x, y = q.y) => ({ where: q.where, pid: q.id ?? null, x, y, z: perchZ(q, x), z2: q.z2 ?? null, run: q.run ? [...q.run] : null, sy: y, tree: q.tree ?? null, chair: q.chair ?? null, face: q.face ?? 0 });
    // the yard and the odd place where something interesting is happening (worms while Mom waters, GrandPip's crumbs)
    function groundSpots() {
      const out = [];
      for (let i = 0; i < 4; i++) out.push({ x: rnd(L.yard.x0, L.yard.x1 + 80 * s), y: rnd(L.yard.y0 + 6 * s, L.yard.y1 + 40 * s), z: 0, w: 3, where: "ground" });
      if (mom.act === "water" && mom.visible) out.push({ x: L.gardenFront.x + rnd(-20, 30) * s, y: L.gardenFront.y + rnd(2, 14) * s, z: 0, w: 6, where: "worms" });
      if ((gp.act === "eatPie" || gp.act === "eat") && gp.seated) out.push({ x: L.chairSeat.x + rnd(10, 24) * s, y: L.chairSeat.y + rnd(3, 8) * s, z: L.porch.z, w: 6, where: "crumbs" });
      return out;
    }
    // a safe place to land: weighted by kind, nearer Pip more often (so you see them), never by someone unsettled.
    // o: { near: {x, y}, maxD } (a hop to somewhere close), { awayFrom: {x, y}, minD } (flushed: somewhere well clear),
    // { ground: true } (the ground only), self (the bird asking: its own place doesn't count as taken)
    function pickSpot(o = {}) {
      const p = host.pip(), cands = [];
      const consider = (q, x, y, w) => {
        const z = perchZ(q, x);
        if (o.near && Math.hypot(x - o.near.x, y - o.near.y) > o.maxD) return;
        if (o.awayFrom && Math.hypot(x - o.awayFrom.x, y - o.awayFrom.y) < o.minD) return;
        if (!perchFree(q, x, o.self) || threatAt(x, y, z, true)) return;
        cands.push({ q, x, y, w: w * (Math.hypot(x - p.x, y - p.y) > 260 * s ? 0.3 : 1) });
      };
      for (const q of groundSpots()) consider(q, q.x, q.y, q.w);
      if (!o.ground) for (const q of PERCHES) {
        if (!perchOk(q)) continue;
        const x = q.run ? rnd(q.run[0], q.run[1]) : q.x;
        consider(q, x, q.y, q.w);
      }
      let tot = cands.reduce((a, c) => a + c.w, 0), r = Math.random() * tot;
      for (const c of cands) { r -= c.w; if (r <= 0) return c; }
      return cands[0] ?? null;
    }
    // how many: a new flock only while fewer than cap birds are about, never more than max at once, gap s between flocks
    // (owner, Oct 2026: "a few too many birds flying around, reduce them by 20%": was cap 7, max 10 (7 + a flock of 3),
    // gap 14–40 s; a settable object, not a list, so a test can compare)
    vil.birdTune = { cap: 6, max: 8, gap: [17, 50] };
    vil.spawnFlock = (room = 4) => spawnFlock(room);   // (the dev console's "spawn bird": devconsole.js)
    function spawnFlock(room = 9) {
      const sp = pick(SPECIES.flatMap((q) => Array(Math.round(q.w * 2)).fill(q)));
      const pk = pickSpot(); if (!pk) return;
      const { q } = pk, ground = !(perchZ(q, pk.x) > 0.5), n = Math.min(room, ground ? 2 + Math.floor(Math.random() * 3) : q.run && q.run[1] - q.run[0] > 10 * s ? 1 + Math.floor(Math.random() * 3) : 1);
      const from = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < n; i++) {
        let x = pk.x, y = pk.y;
        if (ground) { x += rnd(-12, 12) * s; y += rnd(-6, 6) * s; }
        else if (i > 0) { x = clamp(pk.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 6 * s, q.run[0], q.run[1]); if (!perchFree(q, x)) continue; }
        const land = landAt(q, x, y);
        vil.critters.push({ kind: "bird", v2: true, species: sp.id, col: sp.col, col2: sp.col2, wing: sp.wing, x: land.x + from * rnd(110, 160) * s, y: land.y - rnd(0, 20) * s, z: land.z + rnd(60, 90) * s, land, state: "fly", pose: "sit", face: -from, flap: 0, ph: rnd(0, 6), t: 0, life: 1e9, next: rnd(0.3, 1), stay: rnd(14, 40), delay: i * rnd(0.15, 0.4) });
      }
    }
    function dropFeather(c, chance) {
      if (!host.spawn || Math.random() > chance || c.z > 140 * s) return;
      if ((host.find?.("feather") ?? []).length >= 4) return;   // (never more than 4 lying about)
      // (it carries the bird it came from: both styles colour it to match, the pockets keep it, the prompts name it)
      host.spawn("feather", c.x, c.y + rnd(2, 8) * s, { z: Math.max(6, c.z + 6), floating: true, tint: c.col, species: c.species ?? null });
    }
    vil.dropFeather = dropFeather;   // (the worm game's birds, and the supply in crafting.js, drop them too)
    // flushed: up with a flutter and an alarm chirp (once for the whole flock: the mixer has a gap for them anyway), maybe
    // a feather, then off to a perch well clear of whatever did it, or away altogether
    let lastFlush = -9;
    function scare(c, from) {
      if (c.state === "fly" && (c.leaving || c.burst > 0)) return;
      dropFeather(c, 0.12);
      const dir = from && Math.abs(c.x - from.x) > 1 ? Math.sign(c.x - from.x) : Math.random() < 0.5 ? -1 : 1;
      const far = !c.scripted && c.land?.where !== "head" && day() && Math.random() < 0.6 ? pickSpot({ awayFrom: from ?? c, minD: 110 * s, self: c }) : null;
      c.state = "fly"; c.sortY = null; c.flare = 0; c.pose = "sit"; c.vx = dir * rnd(60, 90) * s; c.vz = rnd(40, 60) * s; c.face = dir;
      if (far) { c.land = landAt(far.q, far.x, far.y); c.leaving = false; c.burst = rnd(0.35, 0.55); c.stay = rnd(14, 40); } else c.leaving = true;
      if (vil.t - lastFlush > 0.8) { lastFlush = vil.t; sfx("flutter", c); sfx("bird", { x: c.x, y: c.y, k: 0.7, rate: 1.35 }); }
      if (vil.headBird === c) vil.headBird = null;
    }
    // something loud nearby (a bark, the door, a hiss, a clap, a tree whacked…): the birds near it go
    function startle(x, y, r = 70 * s) {
      const at = { x, y };
      for (const c of vil.critters) if (c.kind === "bird" && c.v2 && !c.scripted && c.state !== "fly" && c.land?.where !== "head" && wary(c.x, c.y, c.z, at) < r) scare(c, at);
    }
    vil.startle = startle;
    // (every sound the village makes passes here first: the loud ones startle the birds round where they happen)
    function birdNoise(name, at) {
      if (!vil.birdsLive || !at || !/^(arf|yip|howl|door|latch|shutter|catfight|hiss|crack|clap|oof|shake|log|pop|treeShake|whack|punch)$/.test(name)) return;
      startle(at.x, at.y, (name === "door" || name === "latch" || name === "catfight" || name === "howl" ? 80 : 64) * s);
    }
    function landOnHead() {
      const sp = pick(SPECIES), land = { x: gp.x + 1 * s, y: gp.y + 0.5 * s, z: gp.z + 39 * s, where: "head" };
      const c = { kind: "bird", v2: true, species: sp.id, col: sp.col, col2: sp.col2, wing: sp.wing, x: land.x - 120 * s, y: land.y, z: land.z + 70 * s, land, state: "fly", pose: "sit", face: 1, flap: 0, ph: rnd(0, 6), t: 0, life: 1e9, next: 1, stay: 30, delay: 0 };
      vil.critters.push(c); vil.headBird = c;
    }
    function flyTo(c, pk) { c.land = landAt(pk.q, pk.x, pk.y); c.final = false; c.state = "fly"; c.sortY = null; c.flare = 0; c.pose = "sit"; c.z += 1 * s; c.stay = rnd(14, 40); }
    function tickBird(c, dt, p) {
      c.t += dt; c.flap += dt;
      if (c.delay > 0) { c.delay -= dt; return; }
      if (c.flare > 0) c.flare -= dt;
      if (c.hopT > 0) c.hopT -= dt;
      if (c.lineT != null) c.lineT += dt;
      if (c.state === "fly") {
        if (c.leaving) { c.x += c.vx * dt; c.z += c.vz * dt; c.vz = Math.max(25 * s, c.vz - 8 * dt); if (c.z > 170 * s || Math.abs(c.x - p.x) > 400 * s) c.dead = true; return; }
        // flushed: a burst straight up and away first, then round to the new perch
        if (c.burst > 0) { c.burst -= dt; c.x += c.vx * dt; c.z += c.vz * dt; return; }
        const head = c.land.where === "head";
        // on the way in: if someone near the spot has got going since, think better of it (somewhere else, or off)
        // (and once more right before touching down, so it never lands on someone who only just got going)
        if (!c.scripted && !head && ((c.chk = (c.chk ?? 0) - dt) <= 0 || (!c.final && Math.hypot(c.land.x - c.x, c.land.y - c.y, c.land.z - c.z) < 6 * s && (c.final = true)))) {
          c.chk = 0.4;
          if (threatAt(c.land.x, c.land.y, c.land.z)) {
            const q = day() ? pickSpot({ awayFrom: c.land, minD: 70 * s, self: c }) : null;
            if (q) { c.land = landAt(q.q, q.x, q.y); c.final = false; }
            else { c.leaving = true; c.vx = (Math.sign(c.vx || c.face || 1)) * rnd(60, 80) * s; c.vz = rnd(30, 45) * s; return; }
          }
        }
        // glide in on an arc and flare to land
        const T = head ? { x: gp.x + 1 * s, y: gp.y + 0.5 * s, z: gp.z + 39 * s } : c.land;
        const dx = T.x - c.x, dz = T.z - c.z, dy = T.y - c.y, d = Math.hypot(dx, dz, dy);
        c.face = Math.sign(dx) || c.face;
        if (d < 2 * s) {
          c.x = T.x; c.y = T.y; c.z = T.z; c.final = false; c.state = T.z > 0.5 ? "perch" : "ground"; c.pose = "sit"; c.next = rnd(0.3, 0.9); c.t = 0; sfx("tap", c);
          if (!c.scripted) { c.sortY = c.land.sy ?? null; c.flare = T.z > 0.5 ? 0.3 : 0.15; if (c.land.face) c.face = c.land.face; c.lineT = c.land.where === "line" ? 0 : null; }
          return;
        }
        const sp = Math.min(70 * s, 30 * s + d * 0.8);
        c.x += dx / d * sp * dt; c.y += dy / d * sp * dt; c.z += dz / d * sp * dt + Math.sin(c.t * 3) * 3 * s * dt;
        return;
      }
      if (c.scripted) return;      // (the worm game moves this one)
      const head = c.land.where === "head";
      // wary: anyone unsettled inside its comfort zone (or anything loud a bit further) flushes it, and its flock with it
      const threat = head ? null : threatAt(c.x, c.y, c.z);
      const flee = threat
        || [patches, soot].some((k) => (k.act === "pounce" || k.act === "swat") && Math.hypot(k.x - c.x, k.y - c.y) < 30 * s)
        || (head && (gp.act !== "doze" || gp.inside || c.t > c.stay))
        || !day();
      if (flee) {
        const from = threat ?? (head ? gp : null);
        for (const o of vil.critters) if (o !== c && o.kind === "bird" && o.v2 && !o.scripted && o.state !== "fly" && o.land?.where !== "head" && Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z) < 30 * s) scare(o, from ?? c);
        scare(c, from); return;
      }
      // had its fill here: on to somewhere nearby, or away (no fuss)
      if (c.t > c.stay) {
        const q = Math.random() < 0.5 ? pickSpot({ near: c, maxD: 180 * s, awayFrom: c, minD: 20 * s, self: c }) : null;
        if (q) flyTo(c, q); else { c.state = "fly"; c.leaving = true; c.sortY = null; c.vx = (Math.random() < 0.5 ? -1 : 1) * rnd(50, 70) * s; c.vz = rnd(35, 50) * s; c.face = Math.sign(c.vx); }
        return;
      }
      if (head) { c.x = gp.x + 1 * s; c.y = gp.y + 0.5 * s; c.z = gp.z + 39 * s + (gp.seated ? -5 * s : 0); }
      c.next -= dt;
      if (c.next <= 0) {
        const r = Math.random(), ground = c.state === "ground", run = !ground && !head ? c.land.run : null;
        if (ground && r < 0.32) { c.pose = "peck"; c.next = rnd(0.2, 0.4); }
        else if (ground && r < 0.5) { c.pose = "hop"; c.hopT = 0.18; if (Math.random() < 0.35) sfx("birdHop", c); c.x += (Math.random() < 0.5 ? -1 : 1) * rnd(2, 5) * s; c.y += rnd(-2, 2) * s; c.face = Math.random() < 0.6 ? c.face : -c.face; c.next = rnd(0.25, 0.5); }
        else if (run && r < 0.24) {
          // a hop or two along the rail, the ridge, the rope, the branch
          const dir = Math.random() < 0.6 ? c.face || 1 : -(c.face || 1), nx = clamp(c.x + dir * rnd(3, 6) * s, run[0], run[1]), q = PERCHES[c.land.pid];
          if (Math.abs(nx - c.x) > 1 * s && q && perchFree(q, nx, c)) { c.face = dir; c.x = nx; c.land.x = nx; c.z = c.land.z = perchZ(q, nx); c.pose = "hop"; c.hopT = 0.18; if (Math.random() < 0.25) sfx("birdHop", c); }
          else { c.pose = "look"; c.face = -c.face; }
          c.next = rnd(0.35, 0.7);
        }
        else if (r < 0.68) { c.pose = "look"; c.face = -c.face; c.next = rnd(0.5, 1.2); }
        else if (r < 0.8) { c.pose = "preen"; c.next = rnd(0.8, 1.6); dropFeather(c, 0.05); }
        else if (r < 0.9) { c.pose = "chirp"; c.next = rnd(0.4, 0.8); sfx("bird", c); fx("note", { x: c.x, y: c.y, z: c.z + 6 * s, vz: 8 * s, vx: c.face * 4 * s, life: 0.9, c: "#fff1a8" }); }
        else { c.pose = "sit"; c.next = rnd(0.6, 1.4); }
        // the odd hop over to a friend, or a short flight to a new spot (down to the ground, up onto something)
        if (!head && Math.random() < (ground ? 0.06 : 0.03)) { const q = pickSpot({ near: c, maxD: (ground && Math.random() < 0.6 ? 60 : 150) * s, awayFrom: c, minD: 8 * s, self: c, ground: ground && Math.random() < 0.6 }); if (q) flyTo(c, q); }
      }
    }
    vil.birdsLive = true;
    function critters(dt) {
      const ph = vil.clock.st.phase, day = (ph === "day" || ph === "dawn") && !((vil.clock.st.storm?.gloom ?? 0) > 0.35);   // (no butterflies in a storm)
      const nB = vil.critters.filter((c) => c.kind === "butterfly").length, nF = vil.critters.filter((c) => c.kind === "firefly").length, nBd = vil.critters.filter((c) => c.kind === "bird").length;
      if (day && nB < 3) spawnButterfly(rnd(L.garden.x0, L.garden.x1 + 40 * s), rnd(L.garden.y0, L.yard.y1));
      if (!day && nF < 14 && ph !== "day") vil.critters.push({ kind: "firefly", x: rnd(L.bounds.x0, L.bounds.x1 * 0.5), y: rnd(L.house.front + 10 * s, L.bounds.y1 * 0.4), z: rnd(3, 22) * s, ph: rnd(0, 6), sp: rnd(1.5, 3), vx: 0, vy: 0, t: 0, life: 1e9 });
      flockT -= dt;
      if ((ph === "day" || ph === "dawn") && nBd < vil.birdTune.cap && flockT <= 0) { spawnFlock(vil.birdTune.max - nBd); flockT = rnd(vil.birdTune.gap[0], vil.birdTune.gap[1]); }
      const p = host.pip();
      for (const c of vil.critters) {
        c.t += dt;
        if (c.kind === "butterfly") {
          if (Math.hypot(c.tx - c.x, c.ty - c.y) < 3 * s) { c.tx = clamp(c.x + rnd(-40, 40) * s, L.bounds.x0, L.yard.x1 + 60 * s); c.ty = clamp(c.y + rnd(-20, 20) * s, L.porch.y1, L.yard.y1 + 30 * s); }
          const dx = c.tx - c.x, dy = c.ty - c.y, d = Math.hypot(dx, dy) || 1; c.x += dx / d * 14 * s * dt + Math.sin(c.t * 7 + c.ph) * 6 * s * dt; c.y += dy / d * 9 * s * dt; c.z = (12 + 5 * Math.sin(c.t * 2.3 + c.ph)) * s;
          if (!day || c.t > c.life) c.dead = true;
        } else if (c.kind === "firefly") {
          c.vx += rnd(-1, 1) * 20 * s * dt; c.vy += rnd(-1, 1) * 12 * s * dt; c.vx *= 0.96; c.vy *= 0.96; c.x += c.vx * dt; c.y += c.vy * dt; c.z = clamp(c.z + rnd(-1, 1) * 6 * s * dt, 2 * s, 26 * s);
          if (ph === "day") c.dead = true;
        } else if (c.kind === "bird" && c.v2) { tickBird(c, dt, p);
        } else if (c.kind === "bird") {
          if (c.landing) {   // gliding in to its perch
            const dx = c.land.x - c.x, dz = c.land.z - c.z, d = Math.hypot(dx, dz); c.face = Math.sign(dx) || 1;
            if (d < 2 * s) { c.x = c.land.x; c.z = c.land.z; c.landing = false; c.flying = false; c.hopT = 0.5; }
            else { c.x += dx / d * 60 * s * dt; c.z += dz / d * 60 * s * dt; }
          } else if (!c.flying) {
            c.hopT -= dt; c.peck -= dt; c.look -= dt;
            if (c.hopT <= 0) { const r2 = Math.random(); if (r2 < 0.4 && c.z < 1) c.peck = 0.25; else if (r2 < 0.65) { c.look = 0.5; c.face = -c.face; } else if (c.z < 1) { c.x += rnd(-5, 5) * s; c.hop = 0.18; c.face = Math.random() < 0.5 ? -1 : 1; } c.hopT = rnd(0.4, 1.4); }
            c.hop = Math.max(0, (c.hop ?? 0) - dt);
            const scared = Math.hypot(p.x - c.x, p.y - c.y) < 28 * s || (dog.visible && Math.hypot(dog.x - c.x, dog.y - c.y) < 26 * s);
            if (scared) { c.flying = true; c.vx = (c.x > p.x ? 1 : -1) * 70 * s; c.vz = 50 * s; sfx("flutter", c); }
          } else { c.x += c.vx * dt; c.z += c.vz * dt; c.vz = Math.max(20 * s, c.vz - 10 * dt); if (c.z > 160 * s) c.dead = true; }
        }
      }
      vil.critters = vil.critters.filter((c) => !c.dead);
      if (vil.headBird?.dead) vil.headBird = null;
    }

    // ---------------------------------------------------------------------------------------------- the gait (shared)
    // n.gait 0..1: the walk cycle's phase, advanced by the distance actually moved / the stride (both styles read it, so the
    // legs match and never slide). n.gaitKind: walk | trot | run | stalk (null standing still). n.moving, n.spd (px/s).
    // n.look: the facing actually drawn: it turns toward n.dir a 45° step at a time (no snapping round). See tools/scale-spec.md.
    const STRIDE = { biscuit: { walk: 16, trot: 22, run: 34, stalk: 12 }, cat: { walk: 11, trot: 14, run: 24, stalk: 8 }, mom: { walk: 22, trot: 28, run: 34, stalk: 18 }, grandpip: { walk: 16, trot: 16, run: 18, stalk: 14 } };
    const MOVING = { walk: "walk", trot: "trot", run: "run", stalk: "stalk", tag: "run", carryYarn: "trot", carry: "trot", chase: "run", tiptoe: "stalk", grumbleWalk: "walk", sniffWalk: "walk", circle: "walk", sneak: "stalk", strut: "walk" };
    const AUTO_FROM = new Set(["stand", "sit", "watch", "lie", "loaf", "perch", "hop"]);
    vil.STRIDE = STRIDE; vil.MOVING_ACTS = MOVING;
    const turnStep = (a, b) => { const i = DIR8.indexOf(a), j = DIR8.indexOf(b); if (i < 0 || j < 0) return b; let d = ((j - i) % 8 + 8) % 8; if (d === 0) return a; const dirn = d < 4 ? 1 : d > 4 ? -1 : (i >= 0 && i <= 3 ? 1 : -1); return DIR8[(i + dirn + 8) % 8]; };
    vil.turnStep = turnStep;
    function tickGait(n, dt) {
      const g = n._g ??= { x: n.x, y: n.y, still: 1, lt: 0 };
      const d = Math.hypot(n.x - g.x, n.y - g.y); g.x = n.x; g.y = n.y;
      n.gait ??= 0; n.spd ??= 0;
      if ((!n.visible && !(n.inside && (person(n) || n === patches))) || d > 12 * s || dt <= 0) { n.spd = 0; n.moving = false; n.gaitKind = MOVING[n.act] ?? null; n.look = n.dir; g.still = 1; return; }
      n.spd += (d / dt - n.spd) * Math.min(1, dt * 10);
      g.still = d > 0.001 ? 0 : g.still + dt;
      n.moving = g.still < 0.15;
      if (n.act === "dance") { n.look = n.dir; return; }        // (the dance sets its own gait and facing from the beat)
      const animal = n === dog || n.id === "patches" || n.id === "soot";
      // an animal never slides in a still pose: if something nudges it along while it sits or stands, it walks (and stops after)
      if (animal && n.moving && n.spd > 5 * s && AUTO_FROM.has(n.act) && !n.actDur) { n._autoFrom = n.act; n.act = n.spd > 42 * s ? "run" : n.spd > 26 * s ? "trot" : "walk"; }
      else if (n._autoFrom && !n.moving && g.still > 0.2) { if (["run", "trot", "walk"].includes(n.act)) n.act = n._autoFrom; n._autoFrom = null; }
      else if (n._autoFrom && !["run", "trot", "walk"].includes(n.act)) n._autoFrom = null;
      const kind = MOVING[n.act] ?? (n.moving ? (n.spd > 42 * s ? "run" : n.spd > 26 * s ? "trot" : "walk") : null);
      n.gaitKind = kind;
      const st = (STRIDE[n.id] ?? STRIDE.cat)[kind ?? "walk"] * s;
      if (d > 0) n.gait = (n.gait + d / st) % 1;
      // turning: one 45° step at a time toward n.dir
      n.look ??= n.dir;
      if (n.look !== n.dir) { g.lt += dt; const step = animal ? 0.06 : 0.08; while (g.lt >= step && n.look !== n.dir) { n.look = turnStep(n.look, n.dir); g.lt -= step; } }
      else g.lt = 0;
    }
    const PERCH_Z = 6 * s;

    // ---------------------------------------------------------------------------------------------- per frame
    vil.update = (rdt) => {
      const st = clock.update(rdt);
      if (weather) { weather.update(rdt); st.weather = weather.st; vil.wind = 0.15 + weather.st.wind * 0.85 + weather.st.gust * 0.5; } else vil.wind = 0.3;
      if (st.changed || firstPhase) { if (!st.noScenes) onPhase(st.phase); else firstPhase = false; }   // (st.noScenes: a story episode holds the time and its own scenes: village-episodes.js)
      const dt = rdt * vil.speed * (vil.speedBoost ?? 1);
      vil.t += dt; vil.rt = (vil.rt ?? 0) + rdt;
      const p = host.pip(); audio?.listener(p.x, p.y);
      tickDirector(dt); tickQueue(); tickTheme(); tickGroove(rdt); tickSounds(dt); tickStrayYarn(); vil.homeLife?.tick?.(rdt);   // (GrandPip's tummy: shared/village-homelife.js)
      tickStray(dt); PAT?.tick();
      tickHat();
      vil.attn?.tick(dt);
      for (const n of NPCS) {
        tickJob(n, dt);
        vil.nav?.tick(n, dt);          // (the safety net: nobody's feet in anything solid, see shared/village-nav.js)
        n.actT += dt; n.ph += dt; if (n.actDur) n.k = clamp(n.actT / n.actDur, 0, 1);
        n.z = n.inside ? 0 : n.seated ? L.porch.z : n.zOver != null ? n.zOver : zAt(n.x, n.y) + (n.perch ? PERCH_Z : 0);
        tickGait(n, dt);
        if (n.leaf > 0) n.leaf -= dt;
        n.blinkT -= dt; if (n.blinkT <= 0) { n.blink = !n.blink; n.blinkT = n.blink ? 0.12 : rnd(2, 5); }
        if (n.bubble) { n.bubble.life -= rdt; if (n.bubble.life <= 0) n.bubble = null; }
        if (n.talk) { n.talk.t += rdt; const k = n.talk.syl.findIndex((q) => n.talk.t >= q.t && n.talk.t < q.t + q.dur * 0.85); n.mouth = k >= 0 ? 1 + (k % 2) : 0; if (n.talk.t > (n.talk.syl.at(-1)?.t ?? 0) + 0.4) { n.talk = null; n.mouth = 0; } }
        if (n.gesture) { n.gesture.t += dt; n.gesture.k = n.gesture.t / n.gesture.dur; if (n.gesture.t > n.gesture.dur) n.gesture = null; }
      }
      dog.patCD -= dt; for (const c of CATS) c.patCD -= dt; dog.wag = Math.max(0.3, dog.wag - dt * 0.1);
      // the rocking chairs: they rock in spells, not all the time (a while rocking, then a good long sit still). A soft
      // wooden groan as a spell starts, and only now and then during it; never over a song. While GrandPip plays the banjo,
      // his chair sways gently with the beat.
      const ch = vil.chair, c2 = vil.chair2;
      for (const [cc, who] of [[ch, gp], [c2, mom]]) {
        // (Pip settling into Mom's rocker: its soft creak as he starts rocking, once per sit)
        if (who === mom) { if (vil.pipInRocker && !cc._pip) cc.startCreak = true; cc._pip = Boolean(vil.pipInRocker); }
        if (!who.seated || who.inside) { cc.bout = 0; cc.still = rnd(3, 8); continue; }
        if ((cc.bout ?? 0) > 0) { cc.bout -= dt; if (cc.bout <= 0) cc.still = rnd(20, 45); }
        else { cc.still = (cc.still ?? rnd(3, 8)) - dt; if (cc.still <= 0) { cc.bout = rnd(5, 10); cc.startCreak = true; } }
      }
      const gpRock = !gp.seated || gp.inside ? 0 : gp.act === "banjo" ? 0.8 : gp.act === "doze" ? 0 : (ch.bout ?? 0) > 0 ? (gp.act === "sit" ? 1 : 0.35) : 0;
      ch.amp += (gpRock * (ch.ampMul ?? 1) - ch.amp) * Math.min(1, dt * 1.5);
      ch.ph += dt * (gp.act === "banjo" ? Math.PI * 2 * ((V.Audio?.TUNES?.[vil.tune ?? "theme"]?.bpm ?? 132) / 60) / 4 : 2.1);
      ch.rock = Math.sin(ch.ph) * ch.amp;
      if (vil.momWantsChair && mom.inside) vil.momWantsChair = false;   // (momKnit lets go of it when she gets up for good)
      // (Pip in her rocker: a gentle, easy rock while he sits)
      const momRock = vil.pipInRocker ? 0.35 : mom.seated && !mom.inside && !patches.lap && (c2.bout ?? 0) > 0 ? (mom.act === "knit" ? 0.45 : 0.6) : 0;
      c2.ph += dt * 1.8; c2.amp += (momRock - c2.amp) * Math.min(1, dt * 1.5); c2.rock = Math.sin(c2.ph) * c2.amp;
      const songOn = Boolean(audio?.song.playing);
      for (const [cc, at] of [[ch, L.chair], [c2, L.momChair]]) {
        if (!at) continue;
        if (cc.startCreak && cc.amp > 0.25) { cc.startCreak = false; if (!songOn) sfx("chairCreak", { x: at.x, y: at.y, k: 0.35 }); cc._next = vil.t + rnd(8, 16); }
        const end = Math.floor(cc.ph / Math.PI - 0.5);
        if (cc._end !== end) { if (cc._end != null && cc.amp > 0.3 && !songOn && vil.t >= (cc._next ?? 0) && Math.random() < 0.35) { sfx("chairCreak", { x: at.x, y: at.y, k: 0.3 * cc.amp }); cc._next = vil.t + rnd(8, 16); } cc._end = end; }
      }
      // the house
      const H = vil.house;
      H.momPass = null;   // (retired: Mom indoors is her real self now, see vil.indoorView)
      // the fire flares when she pokes it, then settles back to its daytime glow
      if (H.hearthFlare != null) { H.hearthFlare -= dt; if (H.hearthFlare <= 0) { if (H.night || vil.flags.bed) H.hearthFlare = null; else { H.hearth = Math.max(0.35, H.hearth - dt * 0.25); if (H.hearth <= 0.35) H.hearthFlare = null; } } }
      if (H.momWindow && !mom.inside) H.momWindow = null;
      // (the owner: the pie mustn't sit on the sill forever: 5–10 minutes after it goes out, Mom takes it in, cuts it and
      // brings slices to GrandPip and Pip; it waits for a free stage, never at night or bedtime)
      if (H.pie && !H.pie.served && H.pie.t >= (H.pie.due ?? 450) && !dir.job && !stageS.name && !H.night && !vil.flags.bed && !vil.flags.scene) { H.pie.served = true; dir.stage = 3; startScene(storyScene(3), "story3"); }
      if (H.pie) { H.pie.t += dt; H.pie.fresh = Math.max(0.25, 1 - H.pie.t / 120); if (Math.random() < dt * 3 * H.pie.fresh) fx("steam", { x: L.sill.x + rnd(-3, 3) * s, y: L.house.front + 1, z: L.window.z0 + 3 * s, vz: 10 * s, life: 1.2 }); if (Math.random() < dt * 0.5 * H.pie.fresh) fx("smell", { x: L.sill.x, y: L.house.front + 1, z: L.window.z0 + 8 * s, vx: rnd(-10, 10) * s, vz: 4 * s, life: 1.6 }); }
      H.flowers = Math.max(0, H.flowers - dt * 0.01);
      // (the chimney's smoke follows the fire inside, vil.fireOut from shared/village-building-run.js: none when it's out, a wisp
      // for embers, thick grey when it roars; always the old steady smoke if there's no fire sim)
      { const ck = vil.fireOut?.chimney ?? 1, cs = vil.fireOut ? 1.5 * Math.min(1.4, 0.6 + 0.4 * ck) : 1.5;
        if (Math.random() < dt * (H.night ? 1.6 : 2.4) * ck) fx("smoke", { x: L.chimney.x + rnd(-1, 1) * s, y: L.chimney.y, z: L.chimney.z, vx: rnd(2, 9) * s, vz: rnd(9, 14) * s, life: rnd(2.5, 3.5), s: cs, c: ck > 1.3 ? (H.night ? "#8e8aa6" : "#c4c0cc") : H.night ? "#a8a4c0" : "#e4e0e8" }); }
      // the kitchen cookstove (back right): fired up while Mom cooks or bakes (stirring, tasting, rolling the dough), its
      // stovepipe puffing thin grey smoke; it cools off slowly after (H.stove 1 → 0 over ~40 s)
      { const cooking = mom.inside && !mom.visible && (mom.act === "stir" || mom.act === "taste" || mom.act === "pinch" || mom.act === "roll" || mom.held === "spoon" || mom.held === "rollingPin" || Boolean(vil.kitchen?.busy));   // (busy: a dish on the go, shared/village-kitchen.js)
        H.cooking = cooking;   // (the cookstove's fire sim lights it for her and keeps it fed: vil.fireOut.stove, its heat)
        H.stove = vil.fireOut?.stove != null ? vil.fireOut.stove : cooking ? 1 : Math.max(0, (H.stove ?? 0) - dt / 40);
        // the landing's night-light (tools/house-interior.md §12): Mom lights it as she goes up to bed, it burns all night,
        // she puts it out when she's up at dawn (it glows in the little upstairs window, L.landingWindow)
        const nl = mom.inside && (H.inside.mom === "asleep" || H.inside.mom === "bed") ? 1 : 0; H.nightLight = (H.nightLight ?? 0) + (nl - (H.nightLight ?? 0)) * Math.min(1, dt * 1.5);
        const SP = L.stovepipe; if (SP && H.stove > 0.05 && Math.random() < dt * 2.6 * H.stove) fx("smoke", { x: SP.x + rnd(-0.5, 0.5) * s, y: SP.y, z: SP.z, vx: rnd(2, 7) * s, vz: rnd(10, 15) * s, life: rnd(1.6, 2.4), s: 0.8, c: H.night ? "#9c98b0" : "#d2ced8" }); }
      // asleep at night: Z's from the window and upstairs, snoring if Pip's close
      if (H.night || H.inside.grandpip === "asleep") {
        if (Math.random() < dt * 0.7) { const W = H.inside.grandpip === "asleep" && L.gpWindow ? L.gpWindow : L.window; fx("zzz", { x: W.x + 2 * s, y: L.house.front + 1, z: W.z1 - 2 * s, vx: 5 * s, vz: 7 * s, life: 1.8 }); }
        if (H.inside.mom === "asleep" && Math.random() < dt * 0.4) fx("zzz", { x: L.upWindow.x + 2 * s, y: L.house.front + 1, z: L.upWindow.z1, vx: 4 * s, vz: 6 * s, life: 1.6 });
        vil.snoreT = (vil.snoreT ?? 0) - rdt; if (vil.snoreT <= 0) { const SW = L.gpWindow ?? L.window; if (Math.hypot(p.x - SW.x, p.y - L.house.front) < 90 * s) sfx("snore", { x: SW.x, y: L.house.front }); vil.snoreT = 2.8; }
      }
      // the bone in flight
      if (vil.thrown) { const T = vil.thrown; T.t += dt; const k = Math.min(1, T.t / T.dur); T.x = T.from.x + (T.to.x - T.from.x) * k; T.y = T.from.y + (T.to.y - T.from.y) * k; T.z = T.from.z + (T.to.z - T.from.z) * k + Math.sin(k * Math.PI) * 26 * s; T.spin = k * 9; if (k >= 1) T.landed = true; }
      V.Sky.tickParticles(vil.parts, dt);
      critters(dt);
      notice();
      audio?.ambience(st.phase, rdt, { wind: vil.wind ?? 0.3, gust: weather?.st.gust ?? 0, rain: weather?.st.rain ?? 0, hearth: H.hearth * (H.night ? 1 : 0.3), nearHouse: Math.max(0.2, 1 - Math.hypot(p.x - L.window.x, p.y - L.house.front) / (120 * s)) });
      // the banjo's loudness falls off with Pip's distance from the porch
      if (vil.flags.banjoIn && vil.homeLife) vil.homeLife.songMix(p);   // (GrandPip playing indoors: through the walls, shared/village-homelife.js)
      else if (vil.flags.theme || audio?.song?.box || audio?.song?.phono) { audio?.setSongDistance?.(1); audio?.song?.setMuffle?.(20000); }   // (the music box, the phonograph: right there) else { audio?.setSongDistance?.(1.15 - Math.hypot(p.x - L.chair.x, (p.y - L.chair.y) * 1.3) / (260 * s)); audio?.song?.setMuffle?.(20000); }
    };

    // ---------------------------------------------------------------------------------------------- what the styles and the page read
    vil.lights = () => {
      const H = vil.house, f = (k) => k * (0.88 + 0.12 * Math.sin(vil.t * 13) * Math.sin(vil.t * 7.3));
      const out = [];
      if (H.lantern > 0.02) out.push({ x: L.lantern.x, y: L.lantern.y + 2 * s, z: L.lantern.z, r: 58 * s, k: f(H.lantern), squash: 0.7, flame: true });
      if (H.hearth > 0.05) out.push({ x: L.window.x, y: L.house.front + 2 * s, z: (L.window.z0 + L.window.z1) / 2, r: (22 + 18 * H.hearth) * s, k: f(0.35 + 0.55 * H.hearth) * (H.night || vil.clock.st.dark > 0.3 ? 1 : 0.4), squash: 0.75, color: [1.3, 0.85, 0.5] });
      if ((H.nightLight ?? 0) > 0.05 && L.landingWindow) out.push({ x: L.landingWindow.x, y: L.house.front + 2 * s, z: L.landingWindow.z0 + 4 * s, r: 14 * s, k: f(H.nightLight * 0.8), squash: 0.8 });
      if (H.candle > 0.02) out.push({ x: L.upWindow.x, y: L.house.front + 2 * s, z: (L.upWindow.z0 + L.upWindow.z1) / 2, r: 26 * s, k: f(H.candle * 0.8), squash: 0.8 });
      if (H.candleAt != null) { const k = H.candleAt; out.push({ x: L.window.x + (L.upWindow.x - L.window.x) * k, y: L.house.front + 2 * s, z: L.window.z0 + (L.upWindow.z0 - L.window.z0) * k + 8 * s, r: 18 * s, k: 0.6, squash: 0.8 }); }
      for (const c of vil.critters) if (c.kind === "firefly") out.push({ x: c.x, y: c.y, z: c.z, r: 7 * s, k: 0.45 * Math.max(0, Math.sin(vil.t * c.sp + c.ph)), squash: 1, color: [1.1, 1.25, 0.6], steps: 3 });
      return out;
    };
    // who's seen through a ground-floor window ("window", "gpWindow"): each person indoors downstairs whose real x is in
    // (or just past the edge of) the opening, drawn as themselves (act, facing, gait, what they hold), at their depth in
    // the room. Nothing else draws a person indoors, so nobody is ever seen inside and outside at once. Each entry:
    //   n      a copy to draw            dx  3D px from the opening's left edge
    //   d      depth 0 (at the glass) .. 1 (the back wall, by the hearth)
    //   sc     how big to draw them (bigger the nearer: 0.95 at the glass, 0.55 at the back wall, matching the furniture)
    //   fy     3D px of their feet below the room's floor line (the back wall's): nearer = lower, so at the glass you
    //          see her from the waist up, hands on the sill; at the back, all of her (small), behind the table/counter
    //   far    true: behind the table and counter (d ≥ 0.62): draw before them, so they hide her lower half
    //   shade  0..1 how much to dim them (the back of the room is darker, away from the window's light)
    //   glass  (Mom right up at the window with the pie)
    // Both renderers draw exactly this list, in this order (far to near).
    vil.indoorView = (id) => {
      const out = [], win = L[id]; if (!win || (id !== "window" && id !== "gpWindow")) return out;
      const x0 = win.x - win.w / 2, x1 = win.x + win.w / 2, H = vil.house, I = L.indoor;
      for (const n of [gp, mom]) {
        if (!n.inside || n.visible) continue;
        const tag = H.inside[n.id];
        if (UPSTAIRS.has(tag)) continue;                       // (upstairs, or GrandPip asleep: the room paints that)
        if (n.x < x0 - 12 * s || n.x > x1 + 12 * s) continue;
        // (GrandPip in his own little room: behind the living room's hearth wall, out of the window's sight)
        if (n === gp && I.dOf(n.y) > 0.97 && (Math.abs(n.x - I.gpBed) < 3 * s || Math.abs(n.x - I.gpRoom) < 3 * s)) continue;
        const glass = n === mom && win === L.window && Boolean(H.momWindow);
        const q = { ...n, visible: true, look: n.look ?? n.dir };
        if (glass) Object.assign(q, { act: "sill", dir: "S", look: "S", held: H.momWindow === "pie" ? "pie" : null, moving: false, gaitKind: null });
        if (tag === "armchair") Object.assign(q, { act: "sit", seated: true, dir: "SE", look: "SE", held: null });
        const d = glass ? 0 : I.dOf(n.y), sc = inSc(d);
        out.push({ n: q, dx: (n.x - x0) / s, d, sc, fy: inFy(d) + (q.seated ? (n === mom && Math.abs(n.x - L.indoor.rocker) < 2 * s ? -6 : 3) : 0), far: d >= 0.62, shade: 0.22 * d, glass, dy: inFy(d) });
      }
      PAT?.view(id, win, out);   // (Patches indoors, on a window's inside ledge or in Mom's lap; her yarn ball: entries with .yarn)
      return out.sort((a, b) => b.d - a.d);
    };
    vil.bubbles = () => {
      const out = [];
      // (Mom indoors talks from where she is: over her spot along the house, or upstairs)
      for (const n of NPCS) if (n.bubble && (n.visible || n.id === "mom" || (n.id === "grandpip" && n.inside))) { const up = !n.visible && UPSTAIRS.has(vil.house.inside[n.id]); out.push({ id: n.id, text: n.bubble.text, x: n.visible ? n.x : up ? L.upWindow.x : clamp(n.x, L.house.x0 + 16 * s, L.house.x1 - 16 * s), y: n.visible ? n.y : L.house.front, z: n.visible ? n.z + (n.seated ? n.head * 0.85 : n.head) + 6 * s : (up ? L.upWindow.z1 : L.window.z1) + 8 * s }); }
      return out;
    };
    vil.arrow = () => (offer && !offer.taken ? { x: L.porchEdge.x, y: L.porchEdge.y, z: 30 * s, label: offer.kind === "leg" ? "🍗" : offer.kind === "clothes" ? "🧶" : offer.kind === "drink" ? (offer.what === "milk" ? "🥛" : offer.what === "tea" ? "🧋" : offer.what === "lemonade" ? "🍋" : "💧") : offer.kind === "snack" ? (offer.what === "apples" ? "🍎" : offer.what === "jam" ? "🍞" : "🍪") : "🥧" } : null);
    // Pip can't walk into the house or through the garden bed, fence or trees. The porch is his too: up the steps (the
    // rail runs along its front edge, open only at the steps), and its two ends close against the house's corners
    vil.blockers = [
      // (the cottage, back wall to front; the back yard behind it is walkable since Oct 2026: round both ends of the house,
      // seen through the peek window, shared/village-seethrough.js. Its things are added from the nav map below)
      { x0: L.house.x0, x1: L.house.x1, y0: L.house.back, y1: L.porch.y0 + 2 * s },
      { x0: L.porch.x0 - 4 * s, x1: L.steps.x0, y0: L.porch.y1 - 1 * s, y1: L.porch.y1 + 1 * s },
      { x0: L.steps.x1, x1: L.porch.x1 + 4 * s, y0: L.porch.y1 - 1 * s, y1: L.porch.y1 + 1 * s },
      { x0: L.house.x0 - 2 * s, x1: L.porch.x0, y0: L.porch.y0, y1: L.porch.y1 + 1 * s },
      { x0: L.porch.x1, x1: L.house.x1 + 2 * s, y0: L.porch.y0, y1: L.porch.y1 + 1 * s },
      { x0: L.chair.x - 9 * s, x1: L.chair.x + 9 * s, y0: L.chair.y - 3 * s, y1: L.chair.y + 3 * s },     // GrandPip's rocker
      { x0: L.garden.x0, x1: L.garden.x1, y0: L.garden.y0, y1: L.garden.y1 },
      { x0: L.dogHouse.x - L.dogHouse.w / 2, x1: L.dogHouse.x + L.dogHouse.w / 2, y0: L.dogHouse.back, y1: L.dogHouse.front - 1 * s },   // Biscuit's dog house
      ...L.trees.map((t) => ({ x0: t.x - 5 * s, x1: t.x + 5 * s, y0: t.y - 3 * s, y1: t.y + 2 * s })),
      ...L.bushes.map((b) => ({ x0: b.x - 11 * s, x1: b.x + 11 * s, y0: b.y - 4 * s, y1: b.y + 1 * s })),
      // by the road: the signpost, the split-rail fence along its far side
      { x0: L.road.sign.x - 2 * s, x1: L.road.sign.x + 2 * s, y0: L.road.sign.y - 2 * s, y1: L.road.sign.y + 1 * s },
      { x0: L.road.fence.x0 - 2 * s, x1: L.road.fence.x1 + 2 * s, y0: L.road.fence.y - 2 * s, y1: L.road.fence.y + 1 * s },
    ];
    // the family's and the animals' map of the same solid things (every footprint derived from L, rebuilt whenever the
    // layout changes: shared/village-nav.js): moveTo walks round them, and vil.update keeps everyone's feet out of them.
    // Pip gets its yard fence, the clothesline posts and the woodpile too.
    vil.nav = V.Nav ? V.Nav.create({ L, s, bowls: () => vil.bowls }) : null;
    vil.nav?.warm?.();   // (the walking grids built now, at load: no hitch the first time someone plans a walk)
    // (the fence's rails as thick as its posts for Pip: a post stood 0.5 px proud of the rail, so running down along the
    // fence with ← held he caught on every post and stopped dead: the move fuzz. The family's nav keeps the real shapes.)
    if (vil.nav) for (const o of vil.nav.obstacles()) if ((o.kind === "fence" && o.id !== "roadFence") || o.kind === "linePost" || o.kind === "woodpile" || o.kind === "backYard" || o.kind === "water" || o.kind === "cliff") { const rail = o.kind === "fence" && /^fence\d/.test(o.id ?? ""), up = o.x1 - o.x0 < o.y1 - o.y0; vil.blockers.push(rail ? (up ? { ...o, x0: o.x0 - 0.5 * s, x1: o.x1 + 0.5 * s } : { ...o, y0: o.y0 - 0.5 * s, y1: o.y1 + 0.5 * s }) : o); }
    // (out of a blocker by the side it came in from, when it was clear of it last frame: the shortest way out of a thin
    // fence post or a strip of hedge at a run could be its FAR side, so he went through it; one by the yard's edge could
    // push him into the edge's clamp and back in, so he stood inside it. The move fuzz found both. A NaN goes back to the
    // last good spot.)
    vil.collide = (p, r = 3 * s) => {
      const px = p._colX, py = p._colY, had = Number.isFinite(px) && Number.isFinite(py) && Math.hypot(p.x - px, p.y - py) < 16 * s, ix = p.x, iy = p.y;
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { p.x = Number.isFinite(px) ? px : L.pipStart?.x ?? 0; p.y = Number.isFinite(py) ? py : L.pipStart?.y ?? 0; }
      for (const b of vil.blockers) {
        const x0 = b.x0 - r, x1 = b.x1 + r, y0 = b.y0 - r, y1 = b.y1 + r;
        if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) {
          if (had && !(px > x0 && px < x1 && py > y0 && py < y1)) {
            const vert = py <= y0 || py >= y1; if (py <= y0) p.y = y0; else if (py >= y1) p.y = y1; else if (px <= x0) p.x = x0; else p.x = x1;
            // (p.navSlide, Pip: caught on a corner by a pixel or two, he slides round it: shared/village-nav.js does the same indoors)
            if (p.navSlide) { const lo = vert ? p.x - x0 : p.y - y0, hi = vert ? x1 - p.x : y1 - p.y, m = Math.min(lo, hi), mv = Math.hypot(ix - px, iy - py);
              if (m > 0 && m <= (vert ? 2.5 : 1.5) * s && mv > 0.05 * s && Math.abs(vert ? ix - px : iy - py) < Math.abs(vert ? iy - py : ix - px) * 0.5) {   // (pushing into the face, not along it)
                const k = Math.min(m + 0.02 * s, Math.max(0.3 * s, mv)), nx = p.x + (vert ? (lo < hi ? -k : k) : 0), ny = p.y + (vert ? 0 : (lo < hi ? -k : k));
                if (!vil.blockers.some((q) => q !== b && nx > q.x0 - r && nx < q.x1 + r && ny > q.y0 - r && ny < q.y1 + r)) { p.x = nx; p.y = ny; } } }
          }
          else { const dl = p.x - x0, dr = x1 - p.x, du = p.y - y0, dd = y1 - p.y, m = Math.min(dl, dr, du, dd); if (m === dl) p.x = x0; else if (m === dr) p.x = x1; else if (m === du) p.y = y0; else p.y = y1; }
        }
      }
      const B = L.bounds; p.x = clamp(p.x, B.x0 + 6 * s, B.x1 - 6 * s); p.y = clamp(p.y, B.y0 + 8 * s, B.y1 - 4 * s);
      p._colX = p.x; p._colY = p.y;
      return p;
    };
    // the Pip whistle idle: only when GrandPip isn't playing; he taps his foot along if he's awake on the porch
    vil.canWhistle = () => !audio?.song.playing && !vil.flags.banjo;
    vil.whistle = (bars = 8) => {
      if (!vil.canWhistle()) return 0;
      vil.flags.whistle = true;
      audio?.whistle(() => { vil.flags.whistle = false; gp.tapping = false; }, bars);
      if (bars < 8) return bars * 4 * 60 / 132 + 0.5;
      if (gp.seated && gp.act === "sit" && !gp.inside) { gp.tapping = true; gp.gesture = { name: "tap", t: 0, dur: 14 }; }
      return 14.5;
    };
    vil.stopWhistle = () => { if (vil.flags.whistle) { audio?.song.stop(); vil.flags.whistle = false; gp.tapping = false; gp.gesture = null; } };
    // testing: the sky and the "village moments"
    vil.setSky = (mode) => clock.set(mode);
    vil.setLocation = (loc) => { clock.setLocation(loc.lat, loc.lon); weather?.setLocation(loc); };
    vil.moments = [
      { id: "banjo", label: "Banjo song" }, { id: "theme", label: "The theme (music)" }, { id: "walk", label: "GrandPip's walk" }, { id: "pipe", label: "Pipe in the chair" },
      { id: "pie", label: "Pie caper" }, { id: "leg", label: "Chicken leg + bone" }, { id: "supper", label: "Pip's supper" }, { id: "pieAll", label: "Pie for everyone" }, { id: "drink", label: "Mom brings a drink" }, { id: "snack", label: "Mom brings a snack" },
      { id: "chat", label: "Mom & GrandPip chat" }, { id: "laundry", label: "Laundry day" }, { id: "feed", label: "Feed the animals" }, { id: "quilt", label: "Quilt for GrandPip" }, { id: "doze", label: "GrandPip dozes" }, { id: "cheer", label: "GrandPip cheers Pip on" }, { id: "yarn", label: "Kitty's yarn" }, { id: "knit", label: "Mom knits" }, { id: "gift", label: "Mom's knitted gift" }, { id: "stray", label: "The stray in the bush" }, { id: "stalk", label: "Cat stalks a bird" }, { id: "bed", label: "Bedtime" }, { id: "morning", label: "Morning" },
    ];
    vil.trigger = (id) => {
      if (id === "bed") { if (!vil.house.night) startScene(scene("bedtime", NPCS.map((n) => n.id), () => bedtime(false), { prio: 3 }), "bedtime"); return; }
      if (id === "morning") { if (!vil.house.night) nightNow(); startScene(scene("morning", NPCS.map((n) => n.id), () => morning(false), { prio: 3 }), "morning"); return; }
      if (stageS.name || dir.job || (vil.reserved && vil.rt < vil.reserved.until)) { if (!vil.queued.includes(id)) { vil.queued.push(id); if (vil.queued.length > 3) vil.queued.shift(); } return `Coming up after "${(stageS.name ?? dir.name).replace(/^story\d/, "this moment")}"…`; }
      vil.reserved = { id, until: vil.rt + 40 };   // (cleared as soon as the moment takes the stage)
      if (vil.house.night) return "Everyone's asleep: switch the sky to Day, or press Morning.";

      if (id === "banjo") { if (!canBanjo()) { startScene(scene("theme", [], musicTheme), "theme"); return "GrandPip's had two songs: the music box plays it instead."; } audio?.song.stop(); gp.pending = gpBanjo; return; }
      if (id === "theme") { startScene(scene("theme", [], musicTheme), "theme"); return; }
      if (id === "walk") { gp.pending = gpWalkabout; return; }
      if (id === "pipe") { gp.pending = function* () { yield* gpToChair(); yield* gpPipe(true); }; return; }
      if (id === "chat") { mom.pending = momChat; return; }
      if (id === "laundry") { mom.pending = momLaundry; return; }
      if (id === "knit") { mom.pending = momKnit; return; }
      if (id === "gift") { mom.pending = function* () { yield* comeOut(mom); kn.sessions = Math.ceil((kn.sessions + 1) / 3) * 3 - 1; yield* momKnit(); }; return; }
      if (id === "stray" || id === "strayPounce" || id === "strayAmbush") { strayForce = id === "strayPounce" ? "pounce" : id === "strayAmbush" ? "ambush" : "any"; strayNext = 0; vil.reserved = null; return; }   // (tickStray starts it next frame: a reservation here would only block its own scene)
      if (id === "tag") { strayNext = 0; vil.reserved = null; return; }
      if (id === "stalk") { patches.interrupt = catStalk(patches); return; }
      if (id === "yarn") { vil.lastYarn = -999; (host.find?.("yarn") ?? []).forEach((o) => host.remove?.(o)); patches.pending = function* () { yield* catYarn(patches); }; return; }
      if (id === "cheer") { gp.pending = function* () { yield* gpGetUp(); yield* moveTo(gp, L.stepTop.x, L.stepTop.y); yield* moveTo(gp, L.stepBot.x, L.stepBot.y); yield* moveTo(gp, L.stepBot.x + 30 * s, L.stepBot.y + 26 * s, { wander: 0.4 }); vil.flags.walk = true; lastCheer = -99; gp.interrupt = gpCheer(); yield 0.1; vil.flags.walk = false; yield* gpToChair(); }; return; }
      if (id === "feed") { mom.pending = momFeed; return; }
      if (id === "doze") { gp.pending = function* () { yield* gpToChair(); yield* gpDoze(); }; return; }
      if (id === "quilt") { gp.pending = function* () { yield* gpToChair(); mom.pending = momQuilt; yield* gpDoze(); }; return; }
      // (Mom's rounds: a drink, or a snack, right now; a snack is a meal, so it keeps vil.eatGap)
      if (/^(drink|snack)(:|$)/.test(id)) {          // ("drink", or "drink:pip:milk", "snack:gp:cookies", "drink:both")
        const [kind, who, what] = id.split(":"); id = kind;
        if (id === "snack" && eatWait() > 0) { vil.reserved = null; return `Coming up later (in about ${Math.ceil(eatWait() / 60)} min): they've only just eaten. Try a drink!`; }
        const plan = planRound({ kind: id, who: ["pip", "gp", "both"].includes(who) ? who : undefined, what });
        if (!plan) { vil.reserved = null; return "Nobody about to bring it to just now."; }
        startScene(roundScene(plan), plan.kind); return;
      }
      const k = { pie: 0, leg: 1, supper: 2, pieAll: 3 }[id];
      if (k != null) {
        const wait = eatWait();
        if (wait > 0) { dir.stage = k; dir.next = Math.max(dir.next, wait); return `Coming up later (in about ${Math.ceil(wait / 60)} min): they've only just eaten.`; }
        dir.stage = k; startScene(storyScene(k), "story" + k);
      }
    };
    vil.status = () => ({ phase: clock.st.phase, sun: clock.st.el, moon: clock.st.moon, scene: stageS.name ?? (dir.job ? dir.name : null), stage: stageS.name, cast: [...stageS.cast], next: Math.max(0, dir.next), stage: dir.stage, log: vil.log.slice(-6) });
    vil.zAt = zAt;
    // ---- what Pip knows about his surroundings (for his AI: "what's around you?")
    const PEOPLE = {
      grandpip: { name: "GrandPip", kind: "person", who: "Pip's grandpa: plays the banjo on the porch, has a sweet tooth, grumbles but means none of it" },
      mom: { name: "Mom", kind: "person", who: "Pip's mom: busy, kind, bakes the best pie, keeps the house running" },
      biscuit: { name: "Biscuit", kind: "dog", who: "the family dog: a big, gentle tri-colour hound with long droopy ears and a nose that never stops sniffing; loves pats, belly rubs and a good howl" },
      patches: { name: "Patches", kind: "cat", who: "the calico cat: friendly, naps in the sun, best friends with Biscuit" },
      soot: { name: "Soot", kind: "cat", family: false, who: "a stray black cat who sneaks around the yard (not one of the family): he hides in the bushes, and Patches hunts him out" },
    };
    const THINGS = { banjo: "GrandPip's banjo", can: "the watering can", broom: "Mom's broom", bone: "a bone" };
    const met = (() => { try { return JSON.parse(localStorage.getItem("pip-village-met") ?? "{}"); } catch { return {}; } })();
    const meet = (id) => { if (met[id]) return; met[id] = Date.now(); try { localStorage.setItem("pip-village-met", JSON.stringify(met)); } catch { /* private */ } log(`Pip says hi to ${PEOPLE[id]?.name ?? id}`); };
    // (creator C11: a character made in the creator suite joins the village, shared/village-cast.js: an npc() like the
    // family's with its own life (a generator, run by tickJob), ticked, drawn and talked to with the rest; the family's code
    // never names it. Only cast members (o.cast) come and go: the family's own entries can't be replaced or removed)
    vil.addNpc = (o, life) => { if (!o?.cast || !o.id || (vil.npcs[o.id] && !vil.npcs[o.id].cast)) return null; vil.removeNpc(o.id); const n = npc(o.id, o); n.life = life; vil.npcs[n.id] = n; NPCS.push(n); PEOPLE[n.id] ??= { name: o.name ?? n.id, kind: "person", family: false, who: o.about ?? "" }; return n; };
    vil.removeNpc = (id) => { const n = vil.npcs[id]; if (!n?.cast) return false; try { n.job?.return?.(); } catch { /* */ } delete vil.npcs[id]; const i = NPCS.indexOf(n); if (i >= 0) NPCS.splice(i, 1); if (stageS.cast.has(id)) stageS.cast.delete(id); return true; };
    const where = (p, q) => {
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) / s;
      const side = Math.abs(dx) > Math.abs(dy) * 1.2 ? (dx < 0 ? "to the left" : "to the right") : dy < 0 ? "up ahead" : "behind, toward the camera";
      return { dist: Math.round(d), near: d < 40 ? "right here" : d < 110 ? "nearby" : "farther off", side };
    };
    vil.awareness = () => {
      const p = host.pip(), st = clock.st, w = weather?.st;
      const npcs = NPCS.map((n) => ({ id: n.id, family: true, ...PEOPLE[n.id], met: Boolean(met[n.id]), knowsOf: n !== soot || Boolean(met[n.id]), around: n.visible || n.inside, doing: !n.visible && !n.inside ? "away (not in the yard)" : n.inside ? (vil.house.inside[n.id] ?? "inside the house") : n.act, mood: n.face, outside: !n.inside, ...(n.inside ? { where: "inside the house" } : where(p, n)) }));
      const items = vil.items.filter((i) => i.visible).map((i) => ({ kind: i.kind, name: THINGS[i.kind] ?? i.kind, ...where(p, i) }));
      const scenery = [
        { name: "the cottage (home)", ...where(p, { x: (L.house.x0 + L.house.x1) / 2, y: L.house.front }) },
        { name: "GrandPip's rocking chair", ...where(p, L.chair) }, { name: "Mom's flower garden", ...where(p, { x: (L.garden.x0 + L.garden.x1) / 2, y: L.garden.y1 }) },

        ...L.dummies.map((d) => ({ name: "a straw practice dummy", ...where(p, d) })),
      ].sort((a, b) => a.dist - b.dist);
      return {
        time: { phase: st.phase, sunHeight: Math.round(st.el), moon: st.moon?.name, clock: new Date(clock.now?.() ?? Date.now()).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) },
        weather: w ? { kind: w.kind, label: w.label, tempF: w.temp == null ? null : Math.round(w.temp), windy: w.wind > 0.6 } : null,
        happening: dir.job ? dir.name : vil.flags.banjo ? "GrandPip is playing the banjo" : null,
        npcs: npcs.sort((a, b) => (a.dist ?? 999) - (b.dist ?? 999)), items, scenery: scenery.slice(0, 8), enemies: [],
      };
    };
    vil.meet = meet; vil.PEOPLE = PEOPLE;
    vil.setWeather = (m) => weather?.set(m);
    return vil;
  }

  // ---------------------------------------------------------------------------------------------- the rocking chairs
  // ONE rocking chair, built in world px (x to the right, y toward the camera, z up; the origin on the floor under the
  // middle of the seat) and drawn by BOTH styles from this same geometry (at their own scale and palette), so the two
  // match: the same silhouette, the same tilt per step, the same pivot. The camera looks down at it from the front
  // (screen y = y - z), so its curved rockers are the two long runners under its sides, their tips curling up.
  // Rocking: step -4..4 (V.rockStep of chair.rock) tips it forward (+) or back (-) by RK.A a step (forward with the
  // sitter's lean, family-anim's seat(): lean + rock). It ROLLS: the
  // rockers' arc turns about its centre while that centre moves along the floor, so the rockers always touch the
  // boards at one point and the chair pivots about that contact (never about its middle, never floating).
  // yaw: each chair is turned a little on the porch (GrandPip's toward the yard on his right, Mom's toward it on her
  // left: RK.YAW), which also lets the curve of its rockers show from the camera
  const RK = { R: 30, A: 0.034, YAW: { gp: -0.32, mom: 0.32 } };
  function rockXf(step, p, yaw = 0) {
    const a = -step * RK.A, ca = Math.cos(a), sa = Math.sin(a), vy = p[1], vz = p[2] - RK.R;
    const y = -RK.R * a + vy * ca - vz * sa, z = RK.R + vy * sa + vz * ca, cy = Math.cos(yaw), sy = Math.sin(yaw);
    return [p[0] * cy - y * sy, p[0] * sy + y * cy, z];
  }
  // the screen offset (world px) of a chair point, rocked, from where it is at rest
  function rockOff(step, p, yaw = 0) { const q = rockXf(step, p, yaw), q0 = rockXf(0, p, yaw); return { x: q[0] - q0[0], y: (q[1] - q[2]) - (q0[1] - q0[2]) }; }
  const ROCKER_PTS = { seat: [0, -0.5, 11], head: [0, -2.5, 33], postTop: [-9, -7.4, 32.4] };
  // whoever sits in it moves with it: the body with the seat, the head a little further (with the back); push: the
  // feet come up off the boards as it tips back (and press down again as it comes forward)
  function rockSit(step, yaw = 0) { const s0 = rockOff(step, ROCKER_PTS.seat, yaw), h = rockOff(step, ROCKER_PTS.head, yaw); return { a: -step * RK.A, dx: s0.x, dy: s0.y, dyHead: h.y - s0.y, push: Math.max(0, -step) / 4 }; }
  const hexCol = (h) => { const n = parseInt(h.slice(1), 16); return (0xff000000 | ((n & 0xff) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; };
  function outline1(px, W, H, out) {
    const o = hexCol(out), solid = px.slice();
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) { if (solid[Y * W + X]) continue; if ((X > 0 && solid[Y * W + X - 1]) || (X < W - 1 && solid[Y * W + X + 1]) || (Y > 0 && solid[(Y - 1) * W + X]) || (Y < H - 1 && solid[(Y + 1) * W + X])) px[Y * W + X] = o; }
  }
  // the rocker on a canvas: k = px per world px, pal = { wood: [hi, mid, dk, deep], seat: [hi, mid, dk, deep], out }
  // -> { c, ax, ay } (ax, ay: the floor point under the seat at rest, in the canvas)
  function rockerCanvas(step, k, pal, yaw = 0) {
    const W = Math.ceil(32 * k) + 4, H = Math.ceil(54 * k) + 4, ax = Math.floor(W / 2), ay = H - Math.ceil(12 * k) - 2;
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const img = g.createImageData(W, H), px = new Uint32Array(img.data.buffer);
    const put = (X, Y, h) => { X = Math.round(X); Y = Math.round(Y); if (X >= 0 && Y >= 0 && X < W && Y < H) px[Y * W + X] = hexCol(h); };
    const P = (p) => { const q = rockXf(step, p, yaw); return [ax + q[0] * k, ay + (q[1] - q[2]) * k]; };
    const Wd = pal.wood, Sd = pal.seat;
    // a wooden bar from a to b, w world px thick: lit on its left (or top), shaded on its right (or underside)
    function bar(a, b, w, tones = Wd) {
      const A = P(a), B = P(b), n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) * 2)), t = Math.max(1, Math.round(w * k));
      const vert = Math.abs(B[1] - A[1]) >= Math.abs(B[0] - A[0]);
      for (let i = 0; i <= n; i++) {
        const X = A[0] + (B[0] - A[0]) * i / n, Y = A[1] + (B[1] - A[1]) * i / n;
        for (let j = 0; j < t; j++) { const tone = t === 1 ? tones[1] : j === 0 ? tones[0] : j === t - 1 ? tones[2] : tones[1]; if (vert) put(Math.round(X - (t - 1) / 2) + j, Y, tone); else put(X, Math.round(Y - (t - 1) / 2) + j, tone); }
      }
    }
    // a flat face: corners in world px, painted by fn(u, v, X, Y) over its two directions
    function face(p00, p10, p01, fn) {
      const nu = Math.ceil(Math.hypot(p10[0] - p00[0], p10[1] - p00[1], p10[2] - p00[2]) * k * 2) + 1, nv = Math.ceil(Math.hypot(p01[0] - p00[0], p01[1] - p00[1], p01[2] - p00[2]) * k * 2) + 1;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = i / nu, v = j / nv, p = [0, 1, 2].map((d) => p00[d] + (p10[d] - p00[d]) * u + (p01[d] - p00[d]) * v), q = P(p); put(q[0], q[1], fn(u, v, Math.round(q[0]), Math.round(q[1]))); }
    }
    const SX = 9.5, SY0 = -5, SY1 = 4, SZ = 11;
    const rz = (y) => RK.R - Math.sqrt(RK.R * RK.R - y * y) + (y > 8 ? (y - 8) * (y - 8) * 0.5 : 0) + (y < -9 ? (-9 - y) * (-9 - y) * 0.45 : 0);
    // the rockers: two runners under the sides (wider than the legs), curved, their tips curling up, on the boards at one point
    // (a darker, wider strip than the legs, so the legs read as set into it; its top face lit, the curled tips lighter)
    const rt = Math.max(2, Math.round(3 * k));
    for (const s of [-1, 1]) for (let y = -12; y <= 12; y += 0.25) {
      const top = P([s * SX, y, rz(y) + 1.9]), bot = P([s * SX, y, rz(y)]), Yt = Math.round(top[1]), Yb = Math.round(bot[1]), tip = y > 10.6 || y < -11.2;
      for (let Y = Yt; Y <= Yb; Y++) for (let j = 0; j < rt; j++) put(Math.round(bot[0] - (rt - 1) / 2) + j, Y, Y === Yb && y > 11.7 ? Wd[3] : tip ? (j === rt - 1 ? Wd[1] : Wd[0]) : j === 0 ? Wd[0] : j === rt - 1 ? Wd[2] : Wd[1]);
    }
    // the back legs; the back: two raked posts with finials, a curved top rail, a lower rail, four spindles
    for (const s of [-1, 1]) bar([s * (SX - 0.4), -4, SZ - 1.5], [s * (SX - 0.4), -4, rz(-4) + 1.9], 2);
    const post = (s, z) => [s * 9, -4.6 - (z - SZ) * 0.13, z];
    for (let i = 0; i < 3; i++) { const x = -4.5 + i * 4.5; bar([x, -4.7, SZ + 0.5], [x, -4.7 - 17 * 0.13, SZ + 17.5], 1.6, [Wd[0], Wd[1], Wd[2]]); }
    bar(post(-1, SZ + 5.5), post(1, SZ + 5.5), 1.3);
    for (let x = -9; x <= 9; x += 0.5) { const z = SZ + 18.4 + 0.9 * Math.cos(x / 9 * Math.PI / 2), y = -4.6 - (z - SZ) * 0.13; bar([x, y, z - 1.7], [x, y, z + 1.7], 0.6, [Wd[0], Wd[1], Wd[2]]); const q = P([x, y, z + 1.7]); put(q[0], q[1], Wd[0]); const q2 = P([x, y, z - 1.7]); put(q2[0], q2[1], Wd[2]); }
    for (const s of [-1, 1]) { bar(post(s, SZ - 1), post(s, 31), 2.2); bar(post(s, 31), post(s, 32.4), 1.6, [Wd[0], Wd[0], Wd[1]]); }
    // the seat: woven rush (a checker of two straws), a wooden rail round its edge
    face([-SX - 0.5, SY0, SZ], [SX + 0.5, SY0, SZ], [-SX - 0.5, SY1, SZ], (u, v, X, Y) => (v > 0.88 ? Wd[1] : u < 0.06 || u > 0.94 ? Wd[2] : v < 0.14 ? Sd[2] : (X + Y) & 1 ? Sd[1] : Sd[0]));
    face([-SX - 0.5, SY1, SZ], [SX + 0.5, SY1, SZ], [-SX - 0.5, SY1, SZ - 1.6], (u, v) => (v < 0.4 ? Wd[1] : Wd[2]));
    // the front legs (set into the rockers), the arm supports, the armrests (a rounded knob at the front)
    for (const s of [-1, 1]) {
      bar([s * (SX - 0.4), 3, SZ - 1.5], [s * (SX - 0.4), 3, rz(3) + 1.9], 2);
      bar([s * (SX + 1.6), 3.2, SZ - 0.5], [s * (SX + 2.0), 3.4, SZ + 8], 1.6);
      bar([s * (SX + 0.6), -4.6 - 8.5 * 0.13, SZ + 8.5], [s * (SX + 2.2), 4.6, SZ + 8.6], 2.4);
      bar([s * (SX + 2.2), 4.2, SZ + 9.5], [s * (SX + 2.2), 5.0, SZ + 7.8], 2.6, [Wd[0], Wd[1], Wd[2]]);
    }
    outline1(px, W, H, pal.out);
    g.putImageData(img, 0, 0);
    // under each runner, a soft shadow where it touches the boards (that point rolls back and forth as it rocks)
    g.globalCompositeOperation = "destination-over"; g.fillStyle = "rgba(40,22,12,0.35)";
    const yc = -RK.R * (-step * RK.A);
    for (const s of [-1, 1]) { const X = Math.round(ax + (s * SX * Math.cos(yaw) - yc * Math.sin(yaw)) * k), Y = Math.round(ay + (s * SX * Math.sin(yaw) + yc * Math.cos(yaw)) * k); g.fillRect(X - Math.max(2, Math.round(2.5 * k)), Y, Math.max(4, Math.round(5 * k)) + 1, Math.max(1, Math.round(1.5 * k))); }
    g.globalCompositeOperation = "source-over";
    return { c, ax, ay };
  }
  // GrandPip's straw hat, hanging. A little 3D hat (a wide woven brim that droops a touch at the edge, a short crown
  // wall wrapped in the dark ribbon band, a rounded dome on top), turned to how a hat really hangs and splatted into
  // pixels with a depth buffer, lit from the upper left, the straw woven light and dark, the brim's rim frayed:
  //   how "peg"  hung by its brim on the wall peg by the door: tipped right up, so the crown faces you and the whole
  //              round brim shows against the wall, a little askew; it hangs from the brim's top edge
  //   how "post" hooked over his rocker's back post by its crown: leaning off to one side, the brim drooping down at a
  //              slant; it hangs from inside the top of the crown
  // pal = { straw: [4 tones], band: [2 tones], out } -> { c, ax, ay } (ax, ay: the point it hangs from)
  const HAT_HANG = { peg: { pitch: 1.22, roll: 0.16, hang: "brim" }, post: { pitch: 0.95, roll: -0.5, hang: "crown" } };
  function hangingHatCanvas(k, pal, how = "peg") {
    const V0 = HAT_HANG[how] ?? HAT_HANG.peg, R = 11.5 * k, crx = 6.6 * k, wallH = 1.7 * k, domeH = 4.4 * k, droop = 0.9 * k;
    const ca = Math.cos(V0.pitch), sa = Math.sin(V0.pitch), cb = Math.cos(V0.roll), sb = Math.sin(V0.roll);
    // local (x right, y up the crown, z toward you before turning) -> view (x right, y up, z toward you)
    const rot = (x, y, z) => { const y1 = y * ca - z * sa, z1 = y * sa + z * ca; return [x * cb - y1 * sb, x * sb + y1 * cb, z1]; };
    const Lx = -0.5, Ly = 0.62, Lz = 0.6, Ln = Math.hypot(Lx, Ly, Lz);
    const hsh = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
    const pts = [], st = 0.32;
    const put = (x, y, z, nx, ny, nz, part, ring) => { const p = rot(x, y, z), nl = Math.hypot(nx, ny, nz) || 1; let n = rot(nx / nl, ny / nl, nz / nl); if (n[2] < 0) n = [-n[0], -n[1], -n[2]]; pts.push(p[0], p[1], p[2], (n[0] * Lx + n[1] * Ly + n[2] * Lz) / Ln, part, ring); };
    // the brim (both faces: whichever shows is lit; its underside reads darker through the normal flip and the shade)
    for (let r = 0; r <= R; r += st) {
      const dth = st / Math.max(r, st), y = -droop * (r / R) * (r / R), ring = Math.round(r / (1.25 * k));
      for (let th = 0; th < Math.PI * 2; th += dth) {
        if (r > R * 0.88 && hsh(Math.round(th * 14), 5) < 0.22) continue;   // (the frayed rim)
        const x = r * Math.cos(th), z = r * Math.sin(th), sl = 2 * droop * r / (R * R);
        put(x, y, z, -sl * Math.cos(th), 1, -sl * Math.sin(th), r > R * 0.8 ? 1 : 0, ring);
      }
    }
    // the crown wall, the ribbon band
    for (let y = 0; y <= wallH; y += st) for (let th = 0; th < Math.PI * 2; th += st / crx) put(crx * Math.cos(th), y, crx * Math.sin(th), Math.cos(th), 0, Math.sin(th), 2, 0);
    // the dome
    for (let ph = 0; ph <= Math.PI / 2; ph += st / Math.max(crx, domeH)) {
      const rr = crx * Math.sin(ph), y = wallH + domeH * Math.cos(ph);
      for (let th = 0; th < Math.PI * 2; th += st / Math.max(rr, st)) { const x = rr * Math.cos(th), z = rr * Math.sin(th); put(x, y, z, x / (crx * crx), (y - wallH) / (domeH * domeH), z / (crx * crx), 3, 0); }
    }
    // the hanging point, in view space
    const hp = V0.hang === "brim" ? rot(0, -droop * 0.9, -R * 0.9) : rot(0, wallH + domeH * 0.72, 0);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 6) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
    const W = Math.ceil(x1 - x0) + 5, H = Math.ceil(y1 - y0) + 5, ox = 2 - x0, oy = 2 + y1;
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d");
    const img = g.createImageData(W, H), px = new Uint32Array(img.data.buffer), zb = new Float32Array(W * H).fill(-1e9);
    const S = pal.straw;
    for (let i = 0; i < pts.length; i += 6) {
      const X = Math.floor(pts[i] + ox), Y = Math.floor(oy - pts[i + 1]); if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const j = Y * W + X; if (pts[i + 2] <= zb[j]) continue; zb[j] = pts[i + 2];
      const part = pts[i + 4], w = (X + Y) & 1 ? 0.045 : -0.045;
      let l = pts[i + 3] + w;
      if (part === 0 || part === 1) { if (pts[i + 5] % 3 === 0) l -= 0.12; if (part === 1) l -= 0.1; }   // (woven rings; the rim a shade darker)
      let col;
      if (part === 2) col = l > 0.45 ? pal.band[0] : pal.band[1];
      else col = l > 0.72 ? S[0] : l > 0.46 ? S[1] : l > 0.18 ? S[2] : S[3];
      px[j] = hexCol(col);
    }
    outline1(px, W, H, pal.out);
    g.putImageData(img, 0, 0);
    return { c, ax: Math.round(hp[0] + ox), ay: Math.round(oy - hp[1]) };
  }
  V.Rocker = { RK, yaw: (who) => RK.YAW[who] ?? 0, xf: rockXf, off: rockOff, PTS: ROCKER_PTS, sit: rockSit, canvas: rockerCanvas, hatCanvas: hangingHatCanvas };
  V.create = create; V.makeLayout = makeLayout; V.paintRoad = paintRoad; V.drawCatBrawl = drawCatBrawl; V.drawStrayPeek = drawStrayPeek; V.drawDaze = drawDaze; V.dirOf = dirOf;
  // the rocking chairs, shared by both styles: the tilt step (−4..4) the chair art is drawn at (see V.Rocker)
  V.rockStep = (r) => Math.max(-4, Math.min(4, Math.round((r ?? 0) * 4)));
})(typeof window !== "undefined" ? window : globalThis);
